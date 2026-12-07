/* AI Камера — логика приложения: камера, интерфейс, обработка, сохранение. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var DEFAULTS = {
    res: 'fhd', ai: 70, sharp: 60, denoise: 'auto', detail: true,
    grid: false, mirror: true, sound: true, keeporig: false,
    orKey: '', orModel: '', orBase: '', orRes: '1K', orPrompt: ''
  };

  var state = {
    facing: 'environment',
    zoom: 1,
    ratios: [{ w: 16, h: 9 }, { w: 4, h: 3 }, { w: 1, h: 1 }],
    ratioIdx: 0,
    flash: 'off',
    timer: 0,
    aiOn: true,
    mode: 'ai',
    settings: loadSettings(),
    stream: null,
    track: null,
    busy: false,
    lastResult: null,
    lastThumbUrl: null,
    maskStrokes: [],
    orModels: [],
    orById: {}
  };

  var video = $('preview');
  var audioCtx = null;

  // ------------------------------------------------------------ настройки
  function loadSettings() {
    var s = {};
    for (var k in DEFAULTS) s[k] = DEFAULTS[k];
    try {
      var raw = localStorage.getItem('aicam.settings.v1');
      if (raw) {
        var o = JSON.parse(raw);
        for (var k2 in o) if (k2 in s) s[k2] = o[k2];
      }
    } catch (e) { }
    return s;
  }
  function saveSettings() {
    try { localStorage.setItem('aicam.settings.v1', JSON.stringify(state.settings)); } catch (e) { }
  }

  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, ms || 2200);
  }

  function hasNative() { return typeof window.Native !== 'undefined' && window.Native; }

  // ------------------------------------------------------------ камера
  function stopCamera() {
    if (state.stream) {
      state.stream.getTracks().forEach(function (t) { t.stop(); });
      state.stream = null;
      state.track = null;
    }
  }

  function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      $('nocam').classList.remove('hidden');
      return Promise.resolve(false);
    }
    stopCamera();
    var cons = {
      audio: false,
      video: {
        facingMode: state.facing,
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    };
    return navigator.mediaDevices.getUserMedia(cons)
      .catch(function () {
        return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: state.facing } });
      })
      .then(function (stream) {
        state.stream = stream;
        state.track = stream.getVideoTracks()[0];
        video.srcObject = stream;
        return video.play().then(function () {
          $('nocam').classList.add('hidden');
          applyZoom();
          return true;
        });
      })
      .catch(function (err) {
        console.warn('camera error', err && err.name);
        $('nocam').classList.remove('hidden');
        return false;
      });
  }

  function flipCamera() {
    state.facing = state.facing === 'environment' ? 'user' : 'environment';
    state.zoom = 1;
    syncZoomChips();
    startCamera();
  }

  // ------------------------------------------------------------ зум / кадр
  function applyZoom() {
    video.style.transform = 'scale(' + state.zoom + ')';
    updateFrameGuide();
  }

  function syncZoomChips() {
    var chips = document.querySelectorAll('.zchip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].classList.toggle('on', parseFloat(chips[i].dataset.z) === state.zoom);
    }
    applyZoom();
  }

  function ratio() { return state.ratios[state.ratioIdx]; }

  function updateFrameGuide() {
    var g = $('frame-guide');
    var vw = video.videoWidth, vh = video.videoHeight;
    var W = window.innerWidth, H = window.innerHeight;
    if (!vw || !vh) { g.style.opacity = 0; return; }
    var r = ratio();
    var A = r.w / r.h;
    var zw = vw / state.zoom, zh = vh / state.zoom;
    var s = Math.max(W / zw, H / zh);      // cover-масштаб на экран
    var bw, bh;
    if (zw / zh > A) { bh = zh; bw = A * bh; } else { bw = zw; bh = bw / A; }
    var pw = Math.min(W, bw * s), ph = Math.min(H, bh * s);
    g.style.left = ((W - pw) / 2) + 'px';
    g.style.top = ((H - ph) / 2) + 'px';
    g.style.width = pw + 'px';
    g.style.height = ph + 'px';
    g.style.opacity = (Math.abs(pw - W) < 2 && Math.abs(ph - H) < 2) ? 0 : 1;
  }

  // ------------------------------------------------------------ съёмка
  function targetSize(srcW, srcH) {
    var s = state.settings;
    var r = ratio();
    var A = r.w / r.h;
    if (s.res === 'src') {
      var cw, ch;
      if (srcW / srcH > A) { ch = srcH; cw = Math.round(ch * A); } else { cw = srcW; ch = Math.round(cw / A); }
      return { w: cw - cw % 2, h: ch - ch % 2 };
    }
    var long = s.res === 'fhd' ? 1920 : s.res === '2k' ? 2560 : 3840;
    var w, h;
    if (A >= 1) { w = long; h = Math.round(long / A); } else { h = long; w = Math.round(long * A); }
    return { w: w - w % 2, h: h - h % 2 };
  }

  function grabFrame() {
    var vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return null;
    var zw = Math.round(vw / state.zoom), zh = Math.round(vh / state.zoom);
    var sx = Math.round((vw - zw) / 2), sy = Math.round((vh - zh) / 2);
    var c = Enhance.makeCanvas(zw, zh);
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    var mirror = state.facing === 'user' && state.settings.mirror;
    if (mirror) { ctx.translate(zw, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, sx, sy, zw, zh, 0, 0, zw, zh);
    return c;
  }

  function captureStill() {
    // пробуем полноразмерный кадр через ImageCapture, иначе — кадр превью
    if (state.track && 'ImageCapture' in window) {
      try {
        var ic = new ImageCapture(state.track);
        return ic.takePhoto().then(function (blob) {
          return Enhance.blobToCanvas(blob).then(function (full) {
            if (state.zoom <= 1.001) return mirrorIfNeed(full);
            var zw = Math.round(full.width / state.zoom), zh = Math.round(full.height / state.zoom);
            var sx = Math.round((full.width - zw) / 2), sy = Math.round((full.height - zh) / 2);
            var c = Enhance.makeCanvas(zw, zh);
            var ctx = c.getContext('2d');
            ctx.imageSmoothingQuality = 'high';
            if (state.facing === 'user' && state.settings.mirror) { ctx.translate(zw, 0); ctx.scale(-1, 1); }
            ctx.drawImage(full, sx, sy, zw, zh, 0, 0, zw, zh);
            return c;
          });
        });
      } catch (e) { /* fallthrough */ }
    }
    return Promise.resolve(grabFrame());
  }

  function mirrorIfNeed(full) {
    if (!(state.facing === 'user' && state.settings.mirror)) return full;
    var c = Enhance.makeCanvas(full.width, full.height);
    var ctx = c.getContext('2d');
    ctx.translate(full.width, 0); ctx.scale(-1, 1);
    ctx.drawImage(full, 0, 0);
    return c;
  }

  function luminanceOfPreview() {
    var c = Enhance.makeCanvas(48, 48);
    c.getContext('2d').drawImage(video, 0, 0, 48, 48);
    var d = c.getContext('2d').getImageData(0, 0, 48, 48).data;
    var sum = 0;
    for (var i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return sum / (d.length / 4) / 255;
  }

  function screenFlash() {
    var el = $('screen-flash');
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
  }

  function setTorch(on) {
    if (!state.track || !state.track.getCapabilities) return Promise.resolve(false);
    var caps = state.track.getCapabilities();
    if (!caps.torch) return Promise.resolve(false);
    return state.track.applyConstraints({ advanced: [{ torch: on }] })
      .then(function () { return true; })
      .catch(function () { return false; });
  }

  function clickSound() {
    if (!state.settings.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var t = audioCtx.currentTime;
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(2100, t);
      o.frequency.exponentialRampToValueAtTime(320, t + 0.07);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + 0.12);
    } catch (e) { }
  }

  function countdown(n) {
    return new Promise(function (res) {
      if (!n) return res();
      var el = $('countdown');
      el.classList.remove('hidden');
      var left = n;
      (function tick() {
        if (left <= 0) { el.classList.add('hidden'); return res(); }
        el.textContent = left;
        if (hasNative()) window.Native.vibrate(30);
        left--;
        setTimeout(tick, 1000);
      })();
    });
  }

  function shutter() {
    if (state.busy) return;
    if (state.mode === 'import') { $('filepick').click(); return; }
    state.busy = true;
    $('btn-shutter').classList.add('busy');
    countdown(state.timer).then(function () {
      var wantTorch = state.flash === 'on' || (state.flash === 'auto' && luminanceOfPreview() < 0.22);
      return (wantTorch ? setTorch(true) : Promise.resolve(false)).then(function (torchOn) {
        if (!torchOn && wantTorch) screenFlash();
        return new Promise(function (r) { setTimeout(r, wantTorch && !torchOn ? 180 : 60); })
          .then(function () { return captureStill(); })
          .then(function (canvas) {
            var el = $('shutter-flash');
            el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
            clickSound();
            if (hasNative()) window.Native.vibrate(24);
            setTorch(false);
            return canvas;
          });
      });
    }).then(function (canvas) {
      if (!canvas) throw new Error('no frame');
      return runPipeline(canvas);
    }).then(function (result) {
      state.busy = false;
      $('btn-shutter').classList.remove('busy');
      if (state.mode === 'fill') openMaskEditor(result);
      else showResult(result);
    }).catch(function (err) {
      state.busy = false;
      $('btn-shutter').classList.remove('busy');
      console.warn(err);
      toast('Не удалось снять кадр: ' + (err && err.message ? err.message : err));
    });
  }

  // ------------------------------------------------------------ обработка
  function runPipeline(srcCanvas) {
    var s = state.settings;
    var t = targetSize(srcCanvas.width, srcCanvas.height);
    $('processing').classList.remove('hidden');
    $('proc-bar').style.width = '4%';
    var opts = {
      targetW: t.w, targetH: t.h,
      ai: state.aiOn ? s.ai / 100 : 0.12,
      detail: s.detail,
      denoise: s.denoise === 'auto' ? 'auto' : s.denoise === 'hi' ? 0.9 : 0,
      sharp: s.sharp / 100
    };
    // даём UI отрисоваться перед тяжёлой работой
    return new Promise(function (res) { setTimeout(res, 30); }).then(function () {
      return Enhance.process(srcCanvas, opts, function (name, p) {
        $('proc-step').textContent = name + '…';
        $('proc-bar').style.width = Math.round(4 + p * 92) + '%';
      }).then(function (out) {
        var orig = Enhance.cropToAspect(srcCanvas, t.w / t.h);
        var oc = Enhance.makeCanvas(t.w, t.h);
        oc.getContext('2d').drawImage(orig, 0, 0, t.w, t.h);
        return {
          canvas: out.canvas,
          origCanvas: oc,
          stats: out.stats,
          srcCanvas: srcCanvas
        };
      });
    }).then(function (r) {
      $('processing').classList.add('hidden');
      return r;
    });
  }

  // ------------------------------------------------------------ результат
  function showResult(result) {
    state.lastResult = result;
    var rc = $('result-canvas'), oc = $('orig-canvas');
    rc.width = result.canvas.width; rc.height = result.canvas.height;
    rc.getContext('2d').drawImage(result.canvas, 0, 0);
    oc.width = result.origCanvas.width; oc.height = result.origCanvas.height;
    oc.getContext('2d').drawImage(result.origCanvas, 0, 0);
    $('cmp-slider').value = 0;
    syncCompare();
    $('result-badge').textContent = (state.aiOn ? 'AI · ' : '') + result.canvas.width + '×' + result.canvas.height;
    $('result-info').textContent = result.stats.inW + '×' + result.stats.inH + ' → ' +
      result.stats.outW + '×' + result.stats.outH + ' · ' + (result.stats.ms / 1000).toFixed(1) + ' c' +
      (result.stats.upscaled ? ' · апскейл' : '');
    $('result').classList.remove('hidden');
    updateThumb(result.canvas);
  }

  function syncCompare() {
    var v = parseFloat($('cmp-slider').value);
    $('orig-canvas').style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)';
    $('cmp-line').style.left = v + '%';
    $('cmp-line').style.opacity = v > 0 && v < 100 ? 1 : 0;
  }

  function closeResult() {
    $('result').classList.add('hidden');
    $('mask-editor').classList.add('hidden');
  }

  function updateThumb(canvas) {
    try {
      var small = Enhance.makeCanvas(96, 96);
      var c2 = small.getContext('2d');
      var s = Math.max(96 / canvas.width, 96 / canvas.height);
      var w = canvas.width * s, h = canvas.height * s;
      c2.drawImage(canvas, (96 - w) / 2, (96 - h) / 2, w, h);
      var url = small.toDataURL('image/jpeg', 0.8);
      var img = $('thumb-img');
      img.src = url;
      img.classList.remove('hidden');
      img.previousElementSibling && img.previousElementSibling.classList.add('hidden');
    } catch (e) { }
  }

  // ------------------------------------------------------------ сохранение
  function canvasToBase64(canvas, q) {
    return new Promise(function (res) {
      canvas.toBlob(function (blob) {
        var fr = new FileReader();
        fr.onload = function () { res(String(fr.result).split(',')[1]); };
        fr.readAsDataURL(blob);
      }, 'image/jpeg', q == null ? 0.95 : q);
    });
  }

  function nameFor(prefix) {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return prefix + '_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
      '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  function saveCurrent() {
    if (!state.lastResult) return;
    var res = state.lastResult;
    toast('Сохранение…', 1500);
    canvasToBase64(res.canvas).then(function (b64) {
      var name = nameFor('AI');
      if (hasNative()) {
        var r = window.Native.saveBase64(b64, name);
        if (String(r).indexOf('error:') === 0) { toast('Ошибка сохранения: ' + r.slice(6)); return; }
        toast('Сохранено в галерею: AI Камера');
        if (state.settings.keeporig) {
          canvasToBase64(res.origCanvas).then(function (b2) {
            window.Native.saveBase64(b2, name + '_orig');
          });
        }
      } else {
        downloadBlob(b64, name + '.jpg');
        toast('Фото сохранено в загрузки');
      }
    });
  }

  function shareCurrent() {
    if (!state.lastResult) return;
    canvasToBase64(state.lastResult.canvas).then(function (b64) {
      if (hasNative()) {
        window.Native.shareBase64(b64, nameFor('AI'));
      } else {
        downloadBlob(b64, nameFor('AI') + '.jpg');
        toast('В браузере: файл скачан');
      }
    });
  }

  function downloadBlob(b64, filename) {
    var a = document.createElement('a');
    a.href = 'data:image/jpeg;base64,' + b64;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // ------------------------------------------------------------ редактор маски
  function openMaskEditor(result) {
    state.lastResult = result;
    var base = $('mask-base'), layer = $('mask-layer');
    var maxW = window.innerWidth - 24, maxH = window.innerHeight - 160;
    var s = Math.min(maxW / result.canvas.width, maxH / result.canvas.height, 1);
    var w = Math.round(result.canvas.width * s), h = Math.round(result.canvas.height * s);
    [base, layer].forEach(function (c) { c.width = w; c.height = h; });
    base.getContext('2d').drawImage(result.canvas, 0, 0, w, h);
    layer.getContext('2d').clearRect(0, 0, w, h);
    state.maskStrokes = [];
    $('mask-editor').classList.remove('hidden');
    $('result').classList.add('hidden');
  }

  function maskPoint(e) {
    var layer = $('mask-layer');
    var r = layer.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (layer.width / r.width), y: (e.clientY - r.top) * (layer.height / r.height) };
  }

  function bindMaskPaint() {
    var layer = $('mask-layer');
    var ctx = layer.getContext('2d');
    var drawing = false, last = null;
    function stroke(a, b) {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = parseFloat($('mask-size').value);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    layer.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      drawing = true;
      layer.setPointerCapture(e.pointerId);
      state.maskStrokes.push(layer.toDataURL());
      if (state.maskStrokes.length > 12) state.maskStrokes.shift();
      last = maskPoint(e);
      stroke(last, { x: last.x + 0.01, y: last.y + 0.01 });
    });
    layer.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var p = maskPoint(e);
      stroke(last, p);
      last = p;
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) {
      layer.addEventListener(ev, function () { drawing = false; });
    });
  }

  function fullResMask() {
    var layer = $('mask-layer');
    var res = state.lastResult;
    var w = res.canvas.width, h = res.canvas.height;
    var fc = Enhance.makeCanvas(w, h);
    var fctx = fc.getContext('2d');
    fctx.imageSmoothingEnabled = true;
    fctx.drawImage(layer, 0, 0, w, h);
    var md = fctx.getImageData(0, 0, w, h).data;
    var mask = new Uint8Array(w * h);
    var any = false;
    for (var i = 0; i < w * h; i++) {
      if (md[i * 4 + 3] > 60) { mask[i] = 1; any = true; }
    }
    return any ? { canvas: fc, mask: mask, w: w, h: h } : null;
  }

  function applyMask() {
    var res = state.lastResult;
    var m = fullResMask();
    if (!m) { toast('Сначала закрасьте область'); return; }
    var w = m.w, h = m.h, mask = m.mask;
    toast('Заполняю область…', 1400);
    setTimeout(function () {
      var img = res.canvas.getContext('2d').getImageData(0, 0, w, h);
      Inpaint.fill(img, mask, { feather: 2, texture: 0.65 });
      var nc = Enhance.makeCanvas(w, h);
      nc.getContext('2d').putImageData(img, 0, 0);
      res.canvas = nc;
      $('mask-editor').classList.add('hidden');
      showResult(res);
      toast('Готово');
    }, 60);
  }

  function applyCloud() {
    var s = state.settings;
    if (!s.orKey || !s.orModel) {
      toast('Нужен ключ и модель: Настройки → Генеративная дорисовка', 2800);
      $('settings').classList.remove('hidden');
      return;
    }
    var m = fullResMask();
    if (!m) { toast('Сначала закрасьте область'); return; }
    var res = state.lastResult;
    $('mask-editor').classList.add('hidden');
    $('processing').classList.remove('hidden');
    $('proc-step').textContent = 'AI дорисовывает…';
    $('proc-bar').style.width = '30%';
    GenFill.generate({
      key: s.orKey, baseUrl: s.orBase, model: s.orModel,
      modelMeta: state.orById[s.orModel] || {},
      imageCanvas: res.canvas, maskCanvas: m.canvas,
      resolution: s.orRes, prompt: s.orPrompt,
      onStep: function (t) { $('proc-step').textContent = t; }
    }).then(function (gen) {
      $('proc-step').textContent = 'Склейка с кадром…';
      $('proc-bar').style.width = '90%';
      return new Promise(function (r) { setTimeout(function () { r(gen); }, 20); });
    }).then(function (gen) {
      res.canvas = GenFill.composite(res.canvas, gen, m.canvas);
      $('processing').classList.add('hidden');
      showResult(res);
      var cost = window.GenFill.lastCost;
      toast(cost != null ? ('Готово · списано $' + cost) : 'Готово', 2600);
    }).catch(function (e) {
      $('processing').classList.add('hidden');
      $('mask-editor').classList.remove('hidden');
      toast('Ошибка дорисовки: ' + e.message, 4200);
    });
  }

  function refreshModels(silent) {
    var s = state.settings;
    var sel = $('set-or-model');
    var info = $('set-or-info');
    if (!silent) info.textContent = 'Загружаю каталог…';
    GenFill.listModels(s.orBase || 'https://openrouter.ai/api/v1', s.orKey).then(function (list) {
      state.orModels = list;
      state.orById = {};
      var editors = list.filter(function (m) { return m.refs > 0; });
      sel.innerHTML = '';
      editors.forEach(function (m) {
        state.orById[m.id] = m;
        var o = document.createElement('option');
        o.value = m.id;
        o.textContent = (m.free ? 'FREE · ' : '') + m.name + (m.markup ? ' · markup' : '');
        sel.appendChild(o);
      });
      if (s.orModel && state.orById[s.orModel]) sel.value = s.orModel;
      else if (editors.length) { s.orModel = sel.value; saveSettings(); }
      var free = editors.filter(function (m) { return m.free; }).length;
      info.textContent = 'Моделей с редактированием: ' + editors.length +
        ', из них бесплатных: ' + free + '. Выбрана: ' + (s.orModel || '—');
    }).catch(function (e) {
      info.textContent = 'Каталог недоступен: ' + e.message;
    });
  }

  // ------------------------------------------------------------ импорт
  function onFileChosen(file) {
    if (!file) return;
    state.busy = true;
    Enhance.blobToCanvas(file).then(function (canvas) {
      return runPipeline(canvas);
    }).then(function (result) {
      state.busy = false;
      showResult(result);
    }).catch(function (e) {
      state.busy = false;
      toast('Не удалось открыть файл');
    });
  }

  // ------------------------------------------------------------ UI binding
  function bindUI() {
    $('btn-shutter').addEventListener('click', shutter);
    $('btn-flip').addEventListener('click', flipCamera);
    $('btn-thumb').addEventListener('click', function () {
      if (state.lastResult) showResult(state.lastResult);
      else toast('Пока нет снимков');
    });

    $('btn-flash').addEventListener('click', function () {
      state.flash = state.flash === 'off' ? 'auto' : state.flash === 'auto' ? 'on' : 'off';
      this.dataset.val = state.flash === 'off' ? 'off' : 'on';
      this.classList.toggle('on', state.flash !== 'off');
      this.title = 'Вспышка: ' + (state.flash === 'off' ? 'выкл' : state.flash === 'auto' ? 'авто' : 'вкл');
      toast('Вспышка: ' + (state.flash === 'off' ? 'выкл' : state.flash === 'auto' ? 'авто' : 'вкл'), 1200);
    });

    $('btn-ratio').addEventListener('click', function () {
      state.ratioIdx = (state.ratioIdx + 1) % state.ratios.length;
      var r = ratio();
      this.textContent = r.w + ':' + r.h;
      updateFrameGuide();
    });

    $('btn-timer').addEventListener('click', function () {
      state.timer = state.timer === 0 ? 3 : state.timer === 3 ? 10 : 0;
      this.dataset.val = state.timer;
      this.classList.toggle('on', state.timer !== 0);
      toast('Таймер: ' + (state.timer ? state.timer + ' c' : 'выкл'), 1200);
    });

    $('btn-ai').addEventListener('click', function () {
      state.aiOn = !state.aiOn;
      this.classList.toggle('on', state.aiOn);
      toast(state.aiOn ? 'AI-обработка включена' : 'AI-обработка выключена', 1400);
    });

    $('btn-settings').addEventListener('click', function () {
      $('settings').classList.remove('hidden');
      if (state.settings.orKey && !state.orModels.length) refreshModels(true);
    });
    $('set-close').addEventListener('click', function () {
      $('settings').classList.add('hidden');
    });
    $('settings').addEventListener('click', function (e) {
      if (e.target === this) this.classList.add('hidden');
    });

    var chips = document.querySelectorAll('.zchip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function () {
        state.zoom = parseFloat(this.dataset.z);
        syncZoomChips();
      });
    }

    var modes = document.querySelectorAll('#modes button');
    for (var m = 0; m < modes.length; m++) {
      modes[m].addEventListener('click', function () {
        state.mode = this.dataset.mode;
        for (var k = 0; k < modes.length; k++) modes[k].classList.toggle('on', modes[k] === this);
        if (state.mode === 'import') toast('Кнопка съёмки откроет выбор фото', 1800);
        if (state.mode === 'fill') toast('Снимите кадр и закрасьте область', 1800);
      });
    }

    // pinch-zoom
    var pinch = null;
    video.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) {
        pinch = { d: dist(e.touches), z: state.zoom };
      } else if (e.touches.length === 1) {
        focusAt(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });
    video.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2 && pinch) {
        e.preventDefault();
        var z = clamp(pinch.z * dist(e.touches) / pinch.d, 1, 16);
        state.zoom = Math.round(z * 10) / 10;
        applyZoom();
        syncZoomChips();
      }
    }, { passive: false });
    video.addEventListener('touchend', function () { pinch = null; }, { passive: true });

    // результат
    $('cmp-slider').addEventListener('input', syncCompare);
    $('res-compare').addEventListener('click', function () {
      var on = this.classList.toggle('on');
      $('cmp-wrap').style.display = on ? '' : 'none';
    });
    $('res-close').addEventListener('click', closeResult);
    $('res-save').addEventListener('click', saveCurrent);
    $('res-share').addEventListener('click', shareCurrent);
    $('res-fill').addEventListener('click', function () {
      if (state.lastResult) openMaskEditor(state.lastResult);
    });

    // маска
    bindMaskPaint();
    $('mask-cancel').addEventListener('click', function () {
      $('mask-editor').classList.add('hidden');
      if (state.lastResult) showResult(state.lastResult);
    });
    $('mask-clear').addEventListener('click', function () {
      var l = $('mask-layer');
      l.getContext('2d').clearRect(0, 0, l.width, l.height);
      state.maskStrokes = [];
    });
    $('mask-undo').addEventListener('click', function () {
      var l = $('mask-layer');
      var ctx = l.getContext('2d');
      ctx.clearRect(0, 0, l.width, l.height);
      var prev = state.maskStrokes.pop();
      if (prev) {
        var im = new Image();
        im.onload = function () { ctx.drawImage(im, 0, 0); };
        im.src = prev;
      }
    });
    $('mask-apply').addEventListener('click', applyMask);
    $('mask-cloud').addEventListener('click', applyCloud);

    // настройки
    bindSettings();

    $('filepick').addEventListener('change', function () {
      onFileChosen(this.files && this.files[0]);
      this.value = '';
    });

    $('nocam-retry').addEventListener('click', function () {
      $('nocam').classList.add('hidden');
      startCamera();
    });

    window.addEventListener('resize', updateFrameGuide);
    window.addEventListener('orientationchange', function () { setTimeout(updateFrameGuide, 250); });
  }

  function dist(t) {
    var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function focusAt(x, y) {
    var ring = $('focus-ring');
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    ring.classList.remove('show');
    void ring.offsetWidth;
    ring.classList.add('show');
    var badge = $('level-badge');
    badge.classList.add('show');
    clearTimeout(focusAt._t);
    focusAt._t = setTimeout(function () { badge.classList.remove('show'); }, 900);
  }

  function bindSettings() {
    var s = state.settings;
    var resChips = document.querySelectorAll('#set-res .chip');
    for (var i = 0; i < resChips.length; i++) {
      resChips[i].classList.toggle('on', resChips[i].dataset.res === s.res);
      resChips[i].addEventListener('click', function () {
        s.res = this.dataset.res;
        for (var k = 0; k < resChips.length; k++) resChips[k].classList.toggle('on', resChips[k] === this);
        saveSettings();
      });
    }
    var dChips = document.querySelectorAll('#set-denoise .chip');
    for (var j = 0; j < dChips.length; j++) {
      dChips[j].classList.toggle('on', dChips[j].dataset.d === s.denoise);
      dChips[j].addEventListener('click', function () {
        s.denoise = this.dataset.d;
        for (var k = 0; k < dChips.length; k++) dChips[k].classList.toggle('on', dChips[k] === this);
        saveSettings();
      });
    }
    function rng(id, key) {
      var el = $(id);
      el.value = s[key];
      el.addEventListener('input', function () { s[key] = parseFloat(this.value); saveSettings(); });
    }
    rng('set-ai', 'ai');
    rng('set-sharp', 'sharp');
    function chk(id, key) {
      var el = $(id);
      el.checked = !!s[key];
      el.addEventListener('change', function () {
        s[key] = this.checked;
        saveSettings();
        if (key === 'grid') $('grid').classList.toggle('hidden', !s.grid);
      });
    }
    chk('set-detail', 'detail');
    chk('set-grid', 'grid');
    chk('set-mirror', 'mirror');
    chk('set-sound', 'sound');
    chk('set-keeporig', 'keeporig');
    $('grid').classList.toggle('hidden', !s.grid);

    $('set-or-key').value = s.orKey || '';
    $('set-or-key').addEventListener('change', function () { s.orKey = this.value.trim(); saveSettings(); });
    $('set-or-base').value = s.orBase || '';
    $('set-or-base').addEventListener('change', function () { s.orBase = this.value.trim(); saveSettings(); });
    $('set-or-prompt').value = s.orPrompt || '';
    $('set-or-prompt').addEventListener('change', function () { s.orPrompt = this.value.trim(); saveSettings(); });
    var orResChips = document.querySelectorAll('#set-or-res .chip');
    for (var r2 = 0; r2 < orResChips.length; r2++) {
      orResChips[r2].classList.toggle('on', orResChips[r2].dataset.r === (s.orRes || '1K'));
      orResChips[r2].addEventListener('click', function () {
        s.orRes = this.dataset.r;
        for (var k2 = 0; k2 < orResChips.length; k2++) orResChips[k2].classList.toggle('on', orResChips[k2] === this);
        saveSettings();
      });
    }
    $('set-or-model').addEventListener('change', function () { s.orModel = this.value; saveSettings(); });
    $('set-or-refresh').addEventListener('click', function () { refreshModels(false); });
    if (s.orKey) refreshModels(true);

    var about = 'AI Камера 1.0 · обработка полностью на устройстве, без интернета.';
    try {
      if (hasNative()) {
        var info = JSON.parse(window.Native.deviceInfo());
        about += '\nУстройство: ' + info.manufacturer + ' ' + info.model + ' (Android ' + info.sdk + ')';
      } else {
        about += '\nРежим: браузер / PWA';
      }
    } catch (e) { }
    $('set-about').textContent = about;
  }

  // ------------------------------------------------------------ нативные колбэки
  window.nativeBack = function () {
    if (!$('mask-editor').classList.contains('hidden')) { $('mask-editor').classList.add('hidden'); showResult(state.lastResult); return; }
    if (!$('settings').classList.contains('hidden')) { $('settings').classList.add('hidden'); return; }
    if (!$('result').classList.contains('hidden')) { closeResult(); return; }
    if (hasNative()) window.Native.exit();
  };

  window.__onCameraPermission = function (ok) {
    if (ok) startCamera();
  };
  window.__onResume = function () { startCamera(); };
  window.__onPause = function () { stopCamera(); };
  window.__incomingPhoto = function (b64) {
    Enhance.dataURLToCanvas('data:image/jpeg;base64,' + b64).then(function (c) {
      return runPipeline(c);
    }).then(showResult).catch(function () { toast('Не удалось открыть фото'); });
  };

  // ------------------------------------------------------------ старт
  function boot() {
    bindUI();
    if (location.protocol === 'https:' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () { });
    }
    startCamera();
    setTimeout(updateFrameGuide, 400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
