/* AI Камера — заполнение выделенной области (inpainting), офлайн.
 *
 * Без нейросетей, три шага:
 *   1) маска слегка расширяется (feather), чтобы захватить край объекта;
 *   2) анизотропная диффузия затягивает в область цвет и тон окружения;
 *   3) перенос текстуры: высокочастотная деталь берётся из зеркально
 *      отражённого известного пикселя, чтобы заливка не была «пластиковой»;
 *   4) сглаживание шва по границе.
 *
 * Подходит, чтобы убрать лишний объект или дорисовать фон, небо, стену, дорогу.
 */
(function () {
  'use strict';

  var In = {};

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function dilate(mask, w, h, times) {
    var cur = mask;
    for (var t = 0; t < times; t++) {
      var next = new Uint8Array(cur);
      for (var y = 0; y < h; y++) {
        var row = y * w;
        for (var x = 0; x < w; x++) {
          var i = row + x;
          if (cur[i]) continue;
          if ((x > 0 && cur[i - 1]) || (x < w - 1 && cur[i + 1]) ||
            (y > 0 && cur[i - w]) || (y < h - 1 && cur[i + w])) {
            next[i] = 1;
          }
        }
      }
      cur = next;
    }
    return cur;
  }

  function bounds(mask, w, h) {
    var x0 = w, y0 = h, x1 = -1, y1 = -1, any = false;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (mask[y * w + x]) {
          any = true;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (!any) return null;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  /** ВЧ-составляющая по каждому каналу для известных пикселей. */
  function highFreq(data, w, h, mask, radius) {
    var n = w * h;
    var hfR = new Float32Array(n), hfG = new Float32Array(n), hfB = new Float32Array(n);
    // свёртка 3x3 (gauss-приближение) по известным пикселям
    var K = [1, 2, 1, 2, 4, 2, 1, 2, 1];
    var ks = 16;
    for (var y = 1; y < h - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x;
        if (mask[i]) continue;
        var sr = 0, sg = 0, sb = 0, k = 0;
        for (var dy = -1; dy <= 1; dy++) {
          for (var dx = -1; dx <= 1; dx++) {
            var j = i + dy * w + dx;
            if (mask[j]) continue;
            sr += data[j * 4] * K[k]; sg += data[j * 4 + 1] * K[k]; sb += data[j * 4 + 2] * K[k];
            k++;
          }
        }
        if (!k) continue;
        sr /= ks; sg /= ks; sb /= ks;
        hfR[i] = data[i * 4] - sr; hfG[i] = data[i * 4 + 1] - sg; hfB[i] = data[i * 4 + 2] - sb;
      }
    }
    return { r: hfR, g: hfG, b: hfB };
  }

  function smoothSeam(d, mask, w, h, passes) {
    for (var p = 0; p < passes; p++) {
      for (var y = 1; y < h - 1; y++) {
        for (var x = 1; x < w - 1; x++) {
          var i = y * w + x;
          if (mask[i] !== mask[i - 1] || mask[i] !== mask[i + 1] ||
            mask[i] !== mask[i - w] || mask[i] !== mask[i + w]) {
            var o = i * 4;
            for (var c = 0; c < 3; c++) {
              d[o + c] = (d[o + c] * 2 + d[o + c - 4] + d[o + c + 4] +
                d[o + c - w * 4] + d[o + c + w * 4]) / 6;
            }
          }
        }
      }
    }
  }

  /**
   * img  — ImageData
   * mask — Uint8Array(w*h), 1 = заполнять
   * opts — { feather: 0..8, texture: 0..1 }
   */
  In.fill = function (img, mask, opts) {
    opts = opts || {};
    var w = img.width, h = img.height;
    var d = img.data;
    var n = w * h;
    mask = dilate(mask, w, h, opts.feather == null ? 2 : opts.feather);

    // --- 1. диффузия цвета окружения внутрь маски
    var fr = new Float32Array(n), fg = new Float32Array(n), fb = new Float32Array(n);
    var known = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      if (mask[i]) continue;
      fr[i] = d[i * 4]; fg[i] = d[i * 4 + 1]; fb[i] = d[i * 4 + 2];
      known[i] = 1;
    }
    var iters = 80;
    for (var it = 0; it < iters; it++) {
      for (var y = 0; y < h; y++) {
        var row = y * w;
        for (var x = 0; x < w; x++) {
          var idx = row + x;
          if (known[idx]) continue;
          var sr = 0, sg = 0, sb = 0, cnt = 0;
          if (x > 0) { sr += fr[idx - 1]; sg += fg[idx - 1]; sb += fb[idx - 1]; cnt++; }
          if (x < w - 1) { sr += fr[idx + 1]; sg += fg[idx + 1]; sb += fb[idx + 1]; cnt++; }
          if (y > 0) { sr += fr[idx - w]; sg += fg[idx - w]; sb += fb[idx - w]; cnt++; }
          if (y < h - 1) { sr += fr[idx + w]; sg += fg[idx + w]; sb += fb[idx + w]; cnt++; }
          if (cnt) { fr[idx] = sr / cnt; fg[idx] = sg / cnt; sb[idx] = sb / cnt; }
        }
      }
    }

    // --- 2. перенос текстуры из зеркального отражения
    var tex = opts.texture == null ? 0.6 : opts.texture;
    var hf = highFreq(d, w, h, mask, 1);
    var bb = bounds(mask, w, h);
    if (bb && tex > 0) {
      var cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2;
      for (var yy = bb.y; yy < bb.y + bb.h; yy++) {
        for (var xx = bb.x; xx < bb.x + bb.w; xx++) {
          var ii = yy * w + xx;
          if (!mask[ii]) continue;
          var ri = Math.round(2 * cy - yy) * w + Math.round(2 * cx - xx);
          ri = clamp(ri, 0, n - 1);
          var gr = 0, gg = 0, gb = 0;
          if (known[ri]) {
            gr = hf.r[ri]; gg = hf.g[ri]; gb = hf.b[ri];
          } else {
            // ближайший известный по вертикали/горизонтали
            var found = nearestKnown(known, w, h, xx, yy);
            if (found >= 0) { gr = hf.r[found]; gg = hf.g[found]; gb = hf.b[found]; }
          }
          d[ii * 4] = fr[ii] + gr * tex;
          d[ii * 4 + 1] = fg[ii] + gg * tex;
          d[ii * 4 + 2] = fb[ii] + gb * tex;
        }
      }
    } else if (bb) {
      for (var y2 = 0; y2 < n; y2++) {
        if (mask[y2]) {
          d[y2 * 4] = fr[y2]; d[y2 * 4 + 1] = fg[y2]; d[y2 * 4 + 2] = fb[y2];
        }
      }
    }

    // --- 3. шов
    smoothSeam(d, mask, w, h, 2);
    return img;
  };

  function nearestKnown(known, w, h, x, y) {
    for (var r = 2; r < 40; r += 2) {
      var cands = [
        [x, y - r], [x, y + r], [x - r, y], [x + r, y],
        [x - r, y - r], [x + r, y + r], [x - r, y + r], [x + r, y - r]
      ];
      for (var k = 0; k < cands.length; k++) {
        var cx = cands[k][0], cy = cands[k][1];
        if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
        var i = cy * w + cx;
        if (known[i]) return i;
      }
    }
    return -1;
  }

  window.Inpaint = In;
})();
