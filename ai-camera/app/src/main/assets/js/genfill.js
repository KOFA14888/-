/* AI Камера — генеративная дорисовка через OpenRouter Images API.
 *
 * Как работает:
 *   1) приложение шлёт фото (reference) + прозрачную PNG-маску (markup)
 *      или фото с подсвеченной магента-областью, если модель не понимает markup;
 *   2) модель «видит» объекты у границы маски (ручка, ветка, провод…)
 *      и достраивает их внутри области в том же стиле/свете/перспективе;
 *   3) ответ композитится обратно ТОЛЬКО в область маски с растушёвкой,
 *      поэтому остальной кадр остаётся пиксель-в-пиксель своим.
 *
 * Бесплатно ли: бесплатных image-моделей на OpenRouter сейчас нет
 * (free-тариф = текстовые/vision модели), дорисовка стоит ~1–5¢ за кадр.
 * Каталог подтягивается живой — если :free image-модель появится,
 * приложение само покажет её с бейджем FREE.
 * Поле «свой endpoint» позволяет указать бесплатный собственный сервер
 * (например, Stable Diffusion на своём ПК) с тем же API /api/v1/images.
 */
(function () {
  'use strict';

  var G = {};

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /** HTTP через нативный мост (в APK нет CORS-проблем) или fetch (в браузере). */
  function request(method, url, headers, body) {
    var nativeHttp = window.Native && window.Native.httpPost;
    if (nativeHttp) {
      return new Promise(function (res, rej) {
        var r;
        try {
          r = method === 'GET'
            ? window.Native.httpGet(url, JSON.stringify(headers || {}))
            : window.Native.httpPost(url, JSON.stringify(headers || {}), body || '');
        } catch (e) { return rej(e); }
        if (String(r).indexOf('error:') === 0) return rej(new Error(String(r).slice(6)));
        res(r);
      });
    }
    if (typeof fetch === 'undefined') {
      return Promise.reject(new Error('fetch недоступен в этом окружении'));
    }
    return fetch(url, {
      method: method,
      headers: headers || {},
      body: method === 'GET' ? undefined : body
    }).then(function (resp) {
      return resp.text().then(function (t) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status + ' ' + t.slice(0, 300));
        return t;
      });
    });
  }

  function authHeaders(key) {
    var h = { 'Content-Type': 'application/json' };
    if (key) h.Authorization = 'Bearer ' + key;
    h['X-Title'] = 'AI Camera';
    return h;
  }

  /** Живой каталог image-моделей: [{id, free, refs, markup, ratios}]. */
  G.listModels = function (baseUrl, key) {
    return request('GET', baseUrl.replace(/\/$/, '') + '/images/models', authHeaders(key))
      .then(function (text) {
        var j = JSON.parse(text);
        var out = [];
        (j.data || []).forEach(function (m) {
          var sp = m.supported_parameters || {};
          var refs = sp.input_references;
          out.push({
            id: m.id,
            name: m.name || m.id,
            free: /:free$/.test(m.id),
            refs: refs ? (refs.max || 1) : 0,
            markup: !!sp.markup,
            ratios: (sp.aspect_ratio && sp.aspect_ratio.values) || [],
            resolutions: (sp.resolution && sp.resolution.values) || []
          });
        });
        out.sort(function (a, b) {
          if (a.free !== b.free) return a.free ? -1 : 1;
          if (a.refs > 0 !== (b.refs > 0)) return a.refs > 0 ? -1 : 1;
          if (a.markup !== b.markup) return a.markup ? -1 : 1;
          return a.id < b.id ? -1 : 1;
        });
        return out;
      });
  };

  function nearestRatio(w, h, allowed) {
    var want = w / h;
    var table = {
      '16:9': 16 / 9, '9:16': 9 / 16, '4:3': 4 / 3, '3:4': 3 / 4,
      '1:1': 1, '3:2': 3 / 2, '2:3': 2 / 3, '21:9': 21 / 9, '9:21': 9 / 21
    };
    var best = 'auto', bd = 1e9;
    for (var k in table) {
      if (allowed && allowed.length && allowed.indexOf(k) < 0) continue;
      var d = Math.abs(Math.log(table[k] / want));
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  /** Прозрачная PNG-маска (markup): белым по прозрачному поверх области. */
  function markupPng(maskCanvas) {
    var c = document.createElement('canvas');
    c.width = maskCanvas.width; c.height = maskCanvas.height;
    var ctx = c.getContext('2d');
    var src = maskCanvas.getContext('2d').getImageData(0, 0, c.width, c.height);
    var out = ctx.createImageData(c.width, c.height);
    for (var i = 0; i < src.data.length; i += 4) {
      var a = src.data[i + 3];
      out.data[i] = 255; out.data[i + 1] = 255; out.data[i + 2] = 255;
      out.data[i + 3] = a > 60 ? 255 : 0;
    }
    ctx.putImageData(out, 0, 0);
    return c.toDataURL('image/png');
  }

  /** Фото с магента-подсветкой области (для моделей без markup). */
  function tintedRef(imageCanvas, maskCanvas) {
    var c = document.createElement('canvas');
    c.width = imageCanvas.width; c.height = imageCanvas.height;
    var ctx = c.getContext('2d');
    ctx.drawImage(imageCanvas, 0, 0);
    var m = document.createElement('canvas');
    m.width = maskCanvas.width; m.height = maskCanvas.height;
    var mctx = m.getContext('2d');
    mctx.drawImage(maskCanvas, 0, 0);
    var md = mctx.getImageData(0, 0, m.width, m.height);
    var t = mctx.createImageData(m.width, m.height);
    for (var i = 0; i < md.data.length; i += 4) {
      var a = md.data[i + 3] / 255;
      t.data[i] = 255; t.data[i + 1] = 0; t.data[i + 2] = 255;
      t.data[i + 3] = Math.round(140 * a);
    }
    mctx.putImageData(t, 0, 0);
    ctx.drawImage(m, 0, 0, c.width, c.height);
    return c;
  }

  function dataUrl(canvas, q) { return canvas.toDataURL('image/jpeg', q == null ? 0.92 : q); }

  /**
   * opts: {key, baseUrl, model, imageCanvas, maskCanvas, resolution, prompt, onStep}
   * -> Promise<canvas> полноразмерный ответ модели.
   */
  G.generate = function (opts) {
    var base = (opts.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
    var modelMeta = opts.modelMeta || {};
    var useMarkup = !!modelMeta.markup;
    var refCanvas = useMarkup ? opts.imageCanvas : tintedRef(opts.imageCanvas, opts.maskCanvas);
    var prompt = (opts.prompt && opts.prompt.trim()) ||
      'Edit the reference photo: completely fill the marked area. ' +
      'Look at the objects touching its border (a pen, handle, branch, cable, limb, edge of a table…) ' +
      'and continue/complete them naturally inside the marked area, matching the exact style, ' +
      'perspective, lighting, color and texture of the photo. ' +
      'Keep every pixel outside the marked area unchanged. Photorealistic, no seams.' +
      (useMarkup ? '' : ' The marked area is highlighted in magenta.');

    var body = {
      model: opts.model,
      prompt: prompt,
      input_references: [{ type: 'image_url', image_url: { url: dataUrl(refCanvas) } }],
      aspect_ratio: nearestRatio(opts.imageCanvas.width, opts.imageCanvas.height, modelMeta.ratios),
      response_format: 'b64_json'
    };
    if (opts.resolution) body.resolution = opts.resolution;
    if (useMarkup) {
      body.markup = { type: 'image_url', image_url: { url: markupPng(opts.maskCanvas) } };
    }
    if (opts.onStep) opts.onStep('От запрос к ' + opts.model + '…');
    return request('POST', base + '/images', authHeaders(opts.key), JSON.stringify(body))
      .then(function (text) {
        var j = JSON.parse(text);
        var item = j.data && j.data[0];
        if (!item) throw new Error('пустой ответ модели');
        G.lastCost = j.usage && j.usage.cost != null ? j.usage.cost : null;
        G.lastModel = j.model || opts.model;
        var src = item.b64_json
          ? 'data:' + (item.media_type || 'image/png') + ';base64,' + item.b64_json
          : item.url;
        if (opts.onStep) opts.onStep('Модель рисует…');
        if (!src) throw new Error('в ответе нет изображения');
        return loadUrl(src);
      });
  };

  function loadUrl(url) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = function () { res(toCanvas(im)); };
      im.onerror = function () {
        // повтор без CORS: отобразить сможем, но canvas станет tainted
        var im2 = new Image();
        im2.onload = function () { res(toCanvas(im2)); };
        im2.onerror = function () { rej(new Error('не удалось прочитать ответ модели')); };
        im2.src = url;
      };
      im.src = url;
    });
  }

  function toCanvas(im) {
    var c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    return c;
  }

  /** Композит ответа модели только в область маски (с растушёвкой). */
  G.composite = function (resultCanvas, genCanvas, maskCanvas) {
    var w = resultCanvas.width, h = resultCanvas.height;
    // маска в полном разрешении с растушёвкой
    var mc = document.createElement('canvas');
    mc.width = w; mc.height = h;
    var mctx = mc.getContext('2d');
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(maskCanvas, 0, 0, w, h);
    mctx.filter = 'blur(3px)';
    mctx.drawImage(mc, 0, 0);
    mctx.filter = 'none';

    // ответ модели масштабируем в кадр
    var gc = document.createElement('canvas');
    gc.width = w; gc.height = h;
    var gctx = gc.getContext('2d');
    gctx.imageSmoothingEnabled = true;
    gctx.imageSmoothingQuality = 'high';
    gctx.drawImage(genCanvas, 0, 0, w, h);

    // оставляем от ответа только маску
    gctx.globalCompositeOperation = 'destination-in';
    gctx.drawImage(mc, 0, 0);
    gctx.globalCompositeOperation = 'source-over';

    var out = document.createElement('canvas');
    out.width = w; out.height = h;
    var ctx = out.getContext('2d');
    ctx.drawImage(resultCanvas, 0, 0);
    ctx.drawImage(gc, 0, 0);
    return out;
  };

  window.GenFill = G;
})();
