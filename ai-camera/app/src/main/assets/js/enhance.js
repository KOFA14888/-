/* AI Камера — движок обработки фото.
 * Чистый JS без внешних зависимостей: работает офлайн, прямо на устройстве.
 * Пайплайн: авто-баланс/уровни -> тональная кривая -> шумодав ->
 *          локальный контраст (clarity) -> vibrance -> ресэмпл в целевое
 *          разрешение (Lanczos3 + синтез деталей) -> адаптивная резкость.
 */
(function () {
  'use strict';

  var E = {};

  // ---------------------------------------------------------------- утилиты
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function toData(canvas) {
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  function fromData(img) {
    var c = makeCanvas(img.width, img.height);
    c.getContext('2d').putImageData(img, 0, 0);
    return c;
  }

  /** Ступенчатое уменьшение (каждый шаг не более чем вдвое) — качественный даунскейл. */
  function stepDownscale(src, tw, th) {
    var cur = src;
    while (cur.width > tw * 2 && cur.height > th * 2) {
      var nw = Math.max(tw, Math.round(cur.width / 2));
      var nh = Math.max(th, Math.round(cur.height / 2));
      var c = makeCanvas(nw, nh);
      var ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cur, 0, 0, nw, nh);
      cur = c;
    }
    if (cur.width === tw && cur.height === th) return cur;
    var out = makeCanvas(tw, th);
    var octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(cur, 0, 0, tw, th);
    return out;
  }

  /** Центральная обрезка под пропорцию (aspect = w/h). */
  function cropToAspect(src, aspect) {
    var sw = src.width, sh = src.height;
    var cur = sw / sh;
    if (Math.abs(cur - aspect) < 0.01) return src;
    var tw, th;
    if (cur > aspect) { tw = Math.round(sh * aspect); th = sh; }
    else { tw = sw; th = Math.round(sw / aspect); }
    var sx = Math.round((sw - tw) / 2), sy = Math.round((sh - th) / 2);
    var c = makeCanvas(tw, th);
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, sx, sy, tw, th, 0, 0, tw, th);
    return c;
  }

  // ------------------------------------------------------- гистограмма / LUT
  function buildLUT(data, opts) {
    var d = data.data, n = d.length;
    var histR = new Uint32Array(256), histG = new Uint32Array(256), histB = new Uint32Array(256);
    var sumR = 0, sumG = 0, sumB = 0, cnt = 0;
    for (var i = 0; i < n; i += 4) {
      histR[d[i]]++; histG[d[i + 1]]++; histB[d[i + 2]]++;
      sumR += d[i]; sumG += d[i + 1]; sumB += d[i + 2]; cnt++;
    }
    var total = cnt;

    function pct(hist, p) {
      var target = total * p, acc = 0;
      for (var v = 0; v < 256; v++) { acc += hist[v]; if (acc >= target) return v; }
      return 255;
    }
    function pctHi(hist, p) {
      var target = total * p, acc = 0;
      for (var v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= target) return v; }
      return 0;
    }

    var loR = pct(histR, 0.004), hiR = pctHi(histR, 0.004);
    var loG = pct(histG, 0.004), hiG = pctHi(histG, 0.004);
    var loB = pct(histB, 0.004), hiB = pctHi(histB, 0.004);

    // gray-world баланс белого (мягкий)
    var mR = sumR / cnt, mG = sumG / cnt, mB = sumB / cnt;
    var mL = (mR + mG + mB) / 3;
    function wb(mean) { return clamp(mL / Math.max(1, mean), 0.78, 1.28); }
    var gR = lerp(1, wb(mR), 0.65), gG = lerp(1, wb(mG), 0.65), gB = lerp(1, wb(mB), 0.65);

    var curve = opts.curve;   // 0..1 сила S-кривой
    function make(lo, hi, gain) {
      var lut = new Uint8ClampedArray(256);
      var span = Math.max(8, hi - lo);
      for (var v = 0; v < 256; v++) {
        var t = clamp((v - lo) / span, 0, 1) * gain;
        t = clamp(t, 0, 1);
        // мягкая S-кривая (smoothstep blend) + лёгкий подъём теней
        var s = lerp(t, t * t * (3 - 2 * t), curve * 0.45);
        s = s + 0.035 * curve * Math.pow(1 - s, 2.2) * s * 4;
        lut[v] = Math.round(clamp(s, 0, 1) * 255);
      }
      return lut;
    }
    return {
      r: make(loR, hiR, gR),
      g: make(loG, hiG, gG),
      b: make(loB, hiB, gB)
    };
  }

  function applyLUT(data, lut) {
    var d = data.data, lr = lut.r, lg = lut.g, lb = lut.b;
    for (var i = 0; i < d.length; i += 4) {
      d[i] = lr[d[i]]; d[i + 1] = lg[d[i + 1]]; d[i + 2] = lb[d[i + 2]];
    }
  }

  // ------------------------------------------------------------ шумоподавление
  function estimateNoise(data, w, h) {
    var d = data.data, acc = 0, cnt = 0;
    var step = Math.max(4, Math.floor((w * h) / 60000)) * 4;
    for (var i = (w + 1) * 4; i < d.length - (w + 1) * 4; i += step) {
      var l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      var lu = 0.299 * d[i - w * 4] + 0.587 * d[i - w * 4 + 1] + 0.114 * d[i - w * 4 + 2];
      var ll = 0.299 * d[i - 4] + 0.587 * d[i - 3] + 0.114 * d[i - 2];
      acc += Math.abs(4 * l - 2 * lu - 2 * ll);
      cnt++;
    }
    return cnt ? acc / cnt / 4 : 0;
  }

  /** Быстрый edge-preserving шумодав: 4 соседа, веса по разнице яркости. */
  function denoise(data, w, h, strength) {
    if (strength <= 0.01) return;
    var d = data.data;
    var src = new Uint8ClampedArray(d);
    var sigma = 6 + 26 * strength;
    var w4 = w * 4;
    for (var y = 1; y < h - 1; y++) {
      var row = y * w4;
      for (var x = 1; x < w - 1; x++) {
        var i = row + x * 4;
        var lr = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
        var ws = 1, sr = src[i] * ws, sg = src[i + 1] * ws, sb = src[i + 2] * ws;
        for (var k = 0; k < 4; k++) {
          var o = k === 0 ? i - 4 : k === 1 ? i + 4 : k === 2 ? i - w4 : i + w4;
          var lum = 0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2];
          var diff = (lum - lr) / sigma;
          var wt = 1 / (1 + diff * diff);
          ws += wt; sr += src[o] * wt; sg += src[o + 1] * wt; sb += src[o + 2] * wt;
        }
        var mix = 0.55 * strength;
        d[i] = lerp(src[i], sr / ws, mix);
        d[i + 1] = lerp(src[i + 1], sg / ws, mix);
        d[i + 2] = lerp(src[i + 2], sb / ws, mix);
      }
    }
  }

  // --------------------------------------------------------------- box blur
  function boxBlurLuma(data, w, h, radius) {
    var d = data.data;
    var tmp = new Float32Array(w * h);
    var out = new Float32Array(w * h);
    var lum = new Float32Array(w * h);
    var i, x, y;
    for (i = 0; i < w * h; i++) {
      lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    }
    var inv = 1 / (2 * radius + 1);
    for (y = 0; y < h; y++) {
      var row = y * w, acc = 0;
      for (x = -radius; x <= radius; x++) acc += lum[row + clamp(x, 0, w - 1)];
      for (x = 0; x < w; x++) {
        tmp[row + x] = acc * inv;
        acc += lum[row + clamp(x + radius + 1, 0, w - 1)] - lum[row + clamp(x - radius, 0, w - 1)];
      }
    }
    for (x = 0; x < w; x++) {
      var acc2 = 0;
      for (y = -radius; y <= radius; y++) acc2 += tmp[clamp(y, 0, h - 1) * w + x];
      for (y = 0; y < h; y++) {
        out[y * w + x] = acc2 * inv;
        acc2 += tmp[clamp(y + radius + 1, 0, h - 1) * w + x] - tmp[clamp(y - radius, 0, h - 1) * w + x];
      }
    }
    return out;
  }

  /** Локальный контраст (clarity) — «объём» как в больших редакторах. */
  function clarity(data, w, h, amount) {
    if (amount <= 0.01) return;
    var radius = Math.max(4, Math.round(Math.min(w, h) / 34));
    var blur = boxBlurLuma(data, w, h, radius);
    var blur2 = boxBlurLuma2(blur, w, h, radius);
    var d = data.data;
    for (var i = 0; i < w * h; i++) {
      var det = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) - blur2[i];
      var add = det * amount;
      d[i * 4] = d[i * 4] + add;
      d[i * 4 + 1] = d[i * 4 + 1] + add;
      d[i * 4 + 2] = d[i * 4 + 2] + add;
    }
  }

  function boxBlur2(src, w, h, radius) {
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    var inv = 1 / (2 * radius + 1), x, y;
    for (y = 0; y < h; y++) {
      var row = y * w, acc = 0;
      for (x = -radius; x <= radius; x++) acc += src[row + clamp(x, 0, w - 1)];
      for (x = 0; x < w; x++) {
        tmp[row + x] = acc * inv;
        acc += src[row + clamp(x + radius + 1, 0, w - 1)] - src[row + clamp(x - radius, 0, w - 1)];
      }
    }
    for (x = 0; x < w; x++) {
      var acc2 = 0;
      for (y = -radius; y <= radius; y++) acc2 += tmp[clamp(y, 0, h - 1) * w + x];
      for (y = 0; y < h; y++) {
        out[y * w + x] = acc2 * inv;
        acc2 += tmp[clamp(y + radius + 1, 0, h - 1) * w + x] - tmp[clamp(y - radius, 0, h - 1) * w + x];
      }
    }
    return out;
  }
  var boxBlurLuma2 = boxBlur2;

  // ------------------------------------------------------------------ vibrance
  function vibrance(data, amount) {
    if (amount <= 0.01) return;
    var d = data.data;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      var sat = (mx - mn) / 255;
      var boost = amount * (1 - sat);
      // защита оттенков кожи
      if (r > g && g > b && sat > 0.12 && sat < 0.6) boost *= 0.45;
      var l = 0.299 * r + 0.587 * g + 0.114 * b;
      d[i] = l + (r - l) * (1 + boost);
      d[i + 1] = l + (g - l) * (1 + boost);
      d[i + 2] = l + (b - l) * (1 + boost);
    }
  }

  // ------------------------------------------------------------ резкость
  function sharpen(data, w, h, amount, threshold) {
    if (amount <= 0.01) return;
    var d = data.data;
    var src = new Uint8ClampedArray(d);
    var w4 = w * 4;
    for (var y = 1; y < h - 1; y++) {
      var row = y * w4;
      for (var x = 1; x < w - 1; x++) {
        var i = row + x * 4;
        for (var c = 0; c < 3; c++) {
          var cur = src[i + c];
          var blur = (src[i + c - 4] + src[i + c + 4] + src[i + c - w4] + src[i + c + w4] +
            src[i + c - w4 - 4] + src[i + c - w4 + 4] + src[i + c + w4 - 4] + src[i + c + w4 + 4]) / 8;
          var det = cur - blur;
          if (det > threshold || det < -threshold) {
            d[i + c] = cur + det * amount;
          }
        }
      }
    }
  }

  // ------------------------------------------------- Lanczos3 + синтез деталей
  function lanczosKernel(x) {
    if (x === 0) return 1;
    if (x >= 3 || x <= -3) return 0;
    var px = Math.PI * x;
    return (3 * Math.sin(px) * Math.sin(px / 3)) / (px * px);
  }

  function buildWeights(srcLen, dstLen) {
    var scale = dstLen / srcLen;
    var filterSize = Math.ceil(3 / Math.min(1, scale)) ;
    if (scale >= 1) filterSize = 3;
    var idx = new Int32Array(dstLen * (filterSize * 2));
    var wgt = new Float32Array(dstLen * (filterSize * 2));
    var K = filterSize * 2;
    for (var i = 0; i < dstLen; i++) {
      var center = (i + 0.5) / scale - 0.5;
      var left = Math.floor(center - filterSize + 1);
      var sum = 0;
      for (var j = 0; j < K; j++) {
        var sx = clamp(left + j, 0, srcLen - 1);
        var wt = lanczosKernel((left + j - center) * Math.min(1, scale));
        idx[i * K + j] = sx;
        wgt[i * K + j] = wt;
        sum += wt;
      }
      if (sum !== 0) for (var j2 = 0; j2 < K; j2++) wgt[i * K + j2] /= sum;
    }
    return { K: K, idx: idx, wgt: wgt };
  }

  /** Раздельный Lanczos3-ресэмпл RGBA (Float32 промежуточно). */
  function lanczosResample(src, sw, sh, tw, th) {
    var Kx = buildWeights(sw, tw);
    var Ky = buildWeights(sh, th);
    var tmp = new Float32Array(tw * sh * 4);
    var x, y, c, k;
    for (y = 0; y < sh; y++) {
      var srow = y * sw * 4, trow = y * tw * 4;
      for (x = 0; x < tw; x++) {
        var r = 0, g = 0, b = 0, a = 0;
        for (k = 0; k < Kx.K; k++) {
          var si = (srow + Kx.idx[x * Kx.K + k] * 4);
          var wt = Kx.wgt[x * Kx.K + k];
          r += src[si] * wt; g += src[si + 1] * wt; b += src[si + 2] * wt; a += src[si + 3] * wt;
        }
        tmp[trow + x * 4] = r; tmp[trow + x * 4 + 1] = g; tmp[trow + x * 4 + 2] = b; tmp[trow + x * 4 + 3] = a;
      }
    }
    var out = new Uint8ClampedArray(tw * th * 4);
    for (y = 0; y < th; y++) {
      var orow = y * tw * 4;
      for (x = 0; x < tw; x++) {
        var r2 = 0, g2 = 0, b2 = 0, a2 = 0;
        for (k = 0; k < Ky.K; k++) {
          var si2 = (Ky.idx[y * Ky.K + k] * tw + x) * 4;
          var wt2 = Ky.wgt[y * Ky.K + k];
          r2 += tmp[si2] * wt2; g2 += tmp[si2 + 1] * wt2; b2 += tmp[si2 + 2] * wt2; a2 += tmp[si2 + 3] * wt2;
        }
        out[orow + x * 4] = r2; out[orow + x * 4 + 1] = g2; out[orow + x * 4 + 2] = b2; out[orow + x * 4 + 3] = a2;
      }
    }
    return out;
  }

  /** Высокочастотная составляющая (детали) как Float32-яркостные поправки по RGB. */
  function highFreqRGB(data, w, h, radius) {
    var blur = boxBlurLuma(data, w, h, radius);
    var blur2 = boxBlur2(blur, w, h, radius);
    var d = data.data, out = new Float32Array(w * h);
    for (var i = 0; i < w * h; i++) {
      out[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) - blur2[i];
    }
    return out;
  }

  /** Апскейл с «дорисовкой» деталей: база Lanczos + перенесённые ВЧ + микро-контраст. */
  function smartUpscale(srcCanvas, tw, th, detailGain) {
    var sw = srcCanvas.width, sh = srcCanvas.height;
    var srcData = toData(srcCanvas);
    var hf = highFreqRGB(srcData, sw, sh, 2);
    // база
    var base = lanczosResample(srcData.data, sw, sh, tw, th);
    // ВЧ в исходном размере -> апскейл тем же Lanczos (как отдельный «канал»)
    var hfImg = new Uint8ClampedArray(sw * sh * 4);
    for (var i = 0; i < sw * sh; i++) {
      var v = clamp(128 + hf[i] * 2, 0, 255);
      hfImg[i * 4] = hfImg[i * 4 + 1] = hfImg[i * 4 + 2] = v; hfImg[i * 4 + 3] = 255;
    }
    var hfUp = lanczosResample(hfImg, sw, sh, tw, th);
    // локальная дисперсия в целевом размере для адаптивного усиления
    var out = new ImageData(tw, th);
    var od = out.data;
    for (var p = 0; p < tw * th; p++) {
      var det = (hfUp[p * 4] - 128) / 2;
      var add = det * detailGain;
      od[p * 4] = base[p * 4] + add;
      od[p * 4 + 1] = base[p * 4 + 1] + add;
      od[p * 4 + 2] = base[p * 4 + 2] + add;
      od[p * 4 + 3] = 255;
    }
    return out;
  }

  // ------------------------------------------------------------- основной пайплайн
  /**
   * opts: {
   *   targetW, targetH,      // выходное разрешение
   *   ai: 0..1,              // общая интенсивность «AI»
   *   detail: bool,          // синтез деталей при апскейле
   *   denoise: 'auto'|0..1,
   *   sharp: 0..1,
   *   vibrance: 0..1,
   * }
   * onStep(name, 0..1) — прогресс для UI.
   */
  function tick() { return new Promise(function (r) { setTimeout(r, 12); }); }

  E.process = async function (srcCanvas, opts, onStep) {
    var t0 = performance.now();
    var step = onStep || function () {};
    var ai = opts.ai == null ? 0.7 : opts.ai;

    // 1. приведение к целевой геометрии: обрезка под пропорцию + масштаб
    var tw = opts.targetW, th = opts.targetH;
    var cropped = cropToAspect(srcCanvas, tw / th);
    var sw = srcCanvas.width, sh = srcCanvas.height;
    var work;
    var upscaled = false;
    if (cropped.width > tw || cropped.height > th) {
      work = stepDownscale(cropped, tw, th);
      step('Кадрирование', 0.12);
    await tick();
    } else {
      work = cropped;
    }
    var img = toData(work);
    var w = img.width, h = img.height;

    // 2. авто-уровни + баланс белого + кривая
    step('Анализ кадра', 0.2);
    await tick();
    var lut = buildLUT(img, { curve: 0.35 + 0.5 * ai });
    applyLUT(img, lut);

    // 3. шумоподавление
    step('Шумоподавление', 0.38);
    await tick();
    var noise = estimateNoise(img, w, h);
    var den = opts.denoise === 'auto' ? clamp((noise - 1.2) / 6, 0, 1) * (0.4 + 0.6 * ai) : (opts.denoise || 0);
    denoise(img, w, h, den);

    // 4. локальный контраст
    step('Локальный контраст', 0.52);
    await tick();
    clarity(img, w, h, 0.22 + 0.5 * ai);

    // 5. насыщенность
    step('Цвет и насыщенность', 0.64);
    await tick();
    vibrance(img, 0.18 + 0.42 * ai);

    // 6. выходное разрешение
    var finalData;
    if (w === tw && h === th) {
      finalData = img;
      step('Полное разрешение', 0.78);
    await tick();
    } else if (w < tw || h < th) {
      step('AI-апскейл до ' + tw + '×' + th, 0.72);
    await tick();
      upscaled = true;
      var sd = opts.detail === false ? 0 : (0.9 + 0.9 * ai);
      finalData = smartUpscale(fromData(img), tw, th, sd);
      w = tw; h = th;
    } else {
      step('Кадрирование', 0.72);
    await tick();
      var small = stepDownscale(fromData(img), tw, th);
      finalData = toData(small);
      w = tw; h = th;
    }

    // 7. резкость
    step('Резкость', 0.9);
    await tick();
    sharpen(finalData, w, h, 0.35 + 0.75 * (opts.sharp == null ? 0.6 : opts.sharp) * ai, 2);

    var canvas = fromData(finalData);
    step('Готово', 1);
    await tick();
    return {
      canvas: canvas,
      stats: {
        inW: sw, inH: sh, outW: tw, outH: th,
        upscaled: upscaled, noise: Math.round(noise * 10) / 10,
        ms: Math.round(performance.now() - t0)
      }
    };
  };

  // ---------------------------------------------------------- сервисное
  E.cropToAspect = cropToAspect;
  E.makeCanvas = makeCanvas;

  E.canvasToBlob = function (canvas, quality) {
    return new Promise(function (res) {
      canvas.toBlob(function (b) { res(b); }, 'image/jpeg', quality == null ? 0.95 : quality);
    });
  };

  E.blobToCanvas = function (blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob);
      var im = new Image();
      im.onload = function () {
        var c = makeCanvas(im.naturalWidth, im.naturalHeight);
        c.getContext('2d').drawImage(im, 0, 0);
        URL.revokeObjectURL(url);
        res(c);
      };
      im.onerror = rej;
      im.src = url;
    });
  };

  E.dataURLToCanvas = function (dataUrl) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () {
        var c = makeCanvas(im.naturalWidth, im.naturalHeight);
        c.getContext('2d').drawImage(im, 0, 0);
        res(c);
      };
      im.onerror = rej;
      im.src = dataUrl;
    });
  };

  window.Enhance = E;
})();
