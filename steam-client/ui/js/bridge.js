/* =========================================================================
   Native bridge: JS side of the C++ <-> UI channel.

   In the Windows client the C++ layer calls window.__steamBoot(payload) once
   the page has loaded and answers every callNative() through
   window.__steamDeliver(envelope, response).

   When the UI is opened in a plain browser (design preview / screenshots) the
   bridge transparently falls back to a local mock that implements the same
   protocol, so every screen stays interactive.
   ========================================================================= */
(function () {
  'use strict';

  // "native" means the WebView2 host object really exists; a boot payload can
  // also be injected by the preview harness, which keeps the mock transport.
  const HAS_WEBVIEW = !!(window.chrome && window.chrome.webview);

  const STATE = {
    data: null,
    pending: new Map(),
    nextId: 1,
    native: HAS_WEBVIEW,
    bootWaiters: [],
    listeners: new Set(),
  };

  function emit(evt) {
    STATE.listeners.forEach((fn) => {
      try { fn(evt); } catch (e) { console.error(e); }
    });
  }

  function callNative(cmd, params) {
    return new Promise((resolve, reject) => {
      const id = 'c' + (STATE.nextId++);
      STATE.pending.set(id, { resolve, reject, cmd });
      if (STATE.native && window.chrome && window.chrome.webview) {
        window.chrome.webview.postMessage({ id, cmd, params: params || {} });
      } else {
        // Browser preview: emulate the native answer asynchronously.
        setTimeout(() => {
          try {
            const res = MockBridge.handle(cmd, params || {});
            resolve(res);
          } catch (e) {
            reject(e);
          } finally {
            STATE.pending.delete(id);
          }
        }, 40);
      }
    });
  }

  window.__steamDeliver = function (envelope, response) {
    const p = STATE.pending.get(envelope.id);
    if (!p) return;
    STATE.pending.delete(envelope.id);
    if (response && response.ok === false && response.error) {
      // Errors are delivered as resolved values so the UI can show messages.
      p.resolve(response);
    } else {
      p.resolve(response);
    }
  };

  // Used by the preview harness and by the native client on session change.
  window.SteamBridgeReset = function () { STATE.data = null; };

  window.__steamBoot = function (payload) {
    STATE.data = payload;
    STATE.bootWaiters.splice(0).forEach((fn) => fn(payload));
    emit({ type: 'boot', payload });
  };

  function onBoot(fn) {
    if (STATE.data) fn(STATE.data);
    else STATE.bootWaiters.push(fn);
  }

  function on(fn) {
    STATE.listeners.add(fn);
    return () => STATE.listeners.delete(fn);
  }

  function setBootstrap(payload) {
    STATE.data = payload;
  }

  window.SteamBridge = {
    call: callNative,
    onBoot,
    on,
    setBootstrap,
    getData: () => STATE.data,
    isNative: () => STATE.native,
  };
})();
