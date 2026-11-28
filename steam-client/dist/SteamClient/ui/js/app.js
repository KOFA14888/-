/* =========================================================================
   App shell: routing, header, friends dock, boot sequence.
   ========================================================================= */
(function () {
  'use strict';
  const { el, avatar, toast, modal, money, esc } = UI;

  const App = {
    page: 'store',
    params: {},
    data: null,
    history: [],
    heroTimer: null,
    storeHeroIndex: 0,
    chatOpen: false,
    chatFriend: 0,
  };

  // Shown while the native host prepares the first state payload.
  function showSplash() {
    const screenEl = document.getElementById('screen');
    if (!screenEl) return;
    screenEl.className = 'page';
    screenEl.style.display = 'flex';
    screenEl.innerHTML = '';
    screenEl.appendChild(el('div', {
      style: {
        flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', gap: '18px', background: '#171a21',
      },
    }, [
      UI.logoMark(64),
      el('div', { style: { color: '#8f98a0', fontSize: '13px', letterSpacing: '1px' },
                  text: 'STARTING STEAM CLIENT…' }),
    ]));
  }

  // ---- boot ------------------------------------------------------------
  function start(payload) {
    App.data = payload;
    if (!payload.loggedIn) {
      renderAuth('login');
        } else {
      renderShell();
    }
  }

  function renderAuth(screen) {
    const ctx = {
      go: (name) => {
        if (name === 'login') renderAuth('login');
        else if (name === 'register') renderAuth('register');
      },
      onAuthenticated: async (res) => {
        // Pull the full state (library, cart, wishlist) for the new session.
        const boot = await SteamBridge.call('bootstrap', {});
        if (boot.ok) {
          App.data = boot;
          App.page = 'store';
          App.params = {};
          App.history = [];
          renderShell();
          toast('Signed in as ' + (res.user.displayName || res.user.accountName), 'success');
        }
      },
    };
    const screenEl = document.getElementById('screen');
    screenEl.className = 'page';
    screenEl.style.display = 'flex';
    screenEl.style.overflow = 'hidden';
    screenEl.innerHTML = '';
    screenEl.appendChild(screen === 'register'
      ? AuthScreens.renderRegister(ctx)
      : AuthScreens.renderLogin(ctx));
  }

  // ---- navigation ------------------------------------------------------
  function go(page, params) {
    if (page === 'login' || page === 'register') {
      App.page = page;
      renderAuth(page);
      return;
    }
    if (App.page !== page) App.history.push({ page: App.page, params: App.params });
    App.page = page;
    App.params = params || {};
    renderShell();
  }

  function back() {
    const prev = App.history.pop();
    if (prev) {
      App.page = prev.page;
      App.params = prev.params;
      renderShell();
    }
  }

  function refresh() {
    renderShell();
  }

  function startHeroRotation(count) {
    if (App.heroTimer) clearInterval(App.heroTimer);
    App.heroTimer = setInterval(() => {
      if (App.page !== 'store') return;
      App.storeHeroIndex = (App.storeHeroIndex + 1) % Math.max(1, count);
      renderRoute();
    }, 9000);
  }

  // ---- shell -----------------------------------------------------------
  const CONTEXT = {
    get data() { return App.data; },
    get storeHeroIndex() { return App.storeHeroIndex; },
    go, back, refresh, startHeroRotation,
    isOwned: (appid) => (App.data.library || []).some((g) => g.appid === appid),
    inCart: (appid) => (App.data.cart || []).includes(appid),
    inWishlist: (appid) => (App.data.wishlist || []).includes(appid),
    addToCart: (appid) => mutate('addCart', { appid }, () => toast('Added to cart', 'success')),
    removeFromCart: (appid) => mutate('removeCart', { appid }),
    clearCart: () => mutate('clearCart', {}),
    toggleWishlist: (appid) => mutate('wishlistToggle', { appid }, null, true),
    playGame: (appid) => {
      const g = App.data.games.find((x) => x.appid === appid);
      modal('Launching ' + (g ? g.name : 'game'),
        'Preparing to launch…<br><small class="muted">Synchronising Steam Cloud saves and achievements.</small>',
        [{ label: 'Cancel', onClick: (close) => close() }]);
      setTimeout(async () => {
        document.querySelectorAll('.modal-backdrop').forEach((n) => n.remove());
        const res = await SteamBridge.call('play', { appid, minutes: 45 });
        if (res.ok) {
          App.data.library = res.library;
          renderRoute();
          toast('Now playing: ' + (g ? g.name : 'game'), 'success');
        }
      }, 1600);
    },
    favoriteGame: async (game) => {
      const res = await SteamBridge.call('favorite', { appid: game.appid, value: !game.favorite });
      if (res.ok) { App.data.library = res.library; renderRoute(); }
    },
    onProfileUpdated: (user) => { App.data.user = user; renderShell(); },
    logout: async () => {
      await SteamBridge.call('logout', {});
      App.data.loggedIn = false;
      App.data.user = {};
      App.page = 'login';
      App.history = [];
      renderAuth('login');
    },
    checkout: async () => {
      const res = await SteamBridge.call('purchase', {});
      if (!res.ok) { toast(res.error || 'Purchase failed', 'error'); return; }
      App.data.library = res.library;
      App.data.wishlist = res.wishlist;
      App.data.cart = [];
      const total = money(res.totalCents);
      renderRoute();
      modal('Purchase complete',
        '<b>' + esc(res.orderId) + '</b><br>' +
        res.items.map((i) => esc(i.name) + ' — ' + (i.priceCents ? money(i.priceCents) : 'Free')).join('<br>') +
        '<br><br>Total charged to Steam Wallet: <b>' + total + '</b><br>' +
        '<small class="muted">' + res.items.length + ' item(s) added to your library.</small>',
        [{ label: 'View library', kind: 'primary',
           onClick: (close) => { close(); LibraryScreen.reset(); go('library'); } },
         { label: 'Keep shopping', onClick: (close) => close() }]);
      toast('Purchase complete · ' + res.orderId, 'success');
    },
  };

  async function mutate(cmd, params, after, quiet) {
    const res = await SteamBridge.call(cmd, params);
    if (res.ok) {
      // Several commands answer with a full bootstrap payload.
      if (Array.isArray(res.games)) {
        const keepUser = App.data.user;
        App.data = res;
        App.data.user = res.user && res.user.accountName ? res.user : keepUser;
      } else {
        if (res.wishlist) App.data.wishlist = res.wishlist;
        if (res.library) App.data.library = res.library;
        if (res.cart) App.data.cart = res.cart;
      }
      renderShell();
      if (!quiet && after) after(res);
      if (quiet) {
        const g = App.data.games.find((x) => x.appid === params.appid);
        if (g) {
          const on = App.data.wishlist.includes(params.appid);
          toast((on ? 'Added to wishlist: ' : 'Removed from wishlist: ') + g.name);
        }
      }
    } else {
      toast(res.error || 'Something went wrong', 'error');
    }
  }

  function header() {
    const day = new Date().getDate();
    const nav = [
      ['store', 'Store'], ['library', 'Library'], ['community', 'Community'],
      ['wishlist', 'Wishlist'], ['cart', 'Cart'],
    ];
    const cartCount = (App.data.cart || []).length;

    return el('div', { class: 'steam-header' }, [
      el('div', { class: 'wordmark', onClick: () => go('store'), style: { cursor: 'pointer' } }, [
        UI.logoMark(30),
        el('div', { class: 'text', html: 'STEAM<span>.</span>' }),
      ]),
      el('nav', { class: 'main-nav' }, nav.map(([page, label]) =>
        el('a', {
          class: App.page === page ? 'active' : '',
          onClick: () => go(page),
        }, [label, page === 'cart' && cartCount ? el('span', { class: 'badge', text: String(cartCount) }) : null]))),
      el('div', { class: 'header-right' }, [
        el('div', { class: 'wallet', html: '<span style="opacity:.7">Wallet</span> ' + money(App.data.walletCents) }),
        el('button', { class: 'icon-btn', title: 'Chat', onClick: () => toggleChat(0), html: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" class=""><path d="M2 3.5h12v8H8.5L5 14.5v-3H2v-8z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>' }),
        el('div', { class: 'header-user', onClick: () => go('settings') }, [
          avatar(App.data.user, 28),
          el('div', {}, [
            el('div', { class: 'name', text: App.data.user.displayName || App.data.user.accountName || 'Player' }),
            el('div', { class: 'steamid', text: 'SteamID ' + (App.data.user.steamId || '') }),
          ]),
        ]),
      ]),
    ]);
  }

  let friendsOpen = false;

  function friendsDock() {
    const friends = App.data.friends || [];
    const online = friends.filter((f) => f.status !== 'offline').length;
    const dock = el('div', { class: 'friends-dock', style: {
      position: 'fixed', right: '22px', top: 'calc(30px + 88px + 12px)', zIndex: '50',
      width: friendsOpen ? '236px' : 'auto',
      background: 'rgba(14,20,27,.94)', border: '1px solid #2a3f55',
      borderRadius: '5px', overflow: 'hidden', boxShadow: '0 10px 34px rgba(0,0,0,.5)',
    } }, [
      el('div', {
        style: {
          padding: '0 12px', height: '38px', background: 'rgba(27,40,56,.9)', color: 'var(--text-dim)',
          fontSize: '10.5px', fontWeight: '700', letterSpacing: '1.2px', textTransform: 'uppercase',
          cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px',
        },
        onClick: () => { friendsOpen = !friendsOpen; renderShell(); },
      }, [
        el('span', { style: { width: '7px', height: '7px', borderRadius: '50%', background: 'var(--green-bright)',
                              boxShadow: '0 0 6px rgba(190,238,17,.9)' } }),
        el('span', { text: 'Friends · ' + online }),
        el('span', { text: friendsOpen ? '▾' : '▸', style: { fontSize: '11px', marginLeft: '2px' } }),
      ]),
      el('div', {
        class: 'friends-list',
        style: { maxHeight: '300px', overflowY: 'auto', padding: '6px', display: friendsOpen ? 'block' : 'none' },
      },
        friends.map((f, i) => el('div', {
          style: { display: 'flex', alignItems: 'center', gap: '9px', padding: '7px 8px',
                   borderRadius: '3px', cursor: 'pointer', opacity: f.status === 'offline' ? '.5' : '1' },
          onClick: () => toggleChat(i),
          onMouseEnter: (e) => e.currentTarget.style.background = 'rgba(255,255,255,.05)',
          onMouseLeave: (e) => e.currentTarget.style.background = 'transparent',
        }, [
          avatar({ displayName: f.name, avatarColor: f.color }, 26),
          el('div', { style: { minWidth: 0 } }, [
            el('div', { style: { color: 'var(--text)', fontSize: '12.5px', fontWeight: '600' }, text: f.name }),
            el('div', { style: { fontSize: '10.5px', color: f.status === 'in-game' ? 'var(--accent)' : 'var(--text-muted)' },
                        text: f.status === 'in-game' ? 'In game: ' + f.playing
                          : f.status === 'online' ? 'Online' : f.status === 'away' ? 'Away' : 'Offline' }),
          ]),
        ]))),
    ]);
    return dock;
  }

  function chatPanel() {
    if (!App.chatOpen) return null;
    const f = (App.data.friends || [])[App.chatFriend];
    if (!f) return null;
    const body = el('div', { class: 'chat-body', id: 'chat-body' });
    const input = el('input', {
      placeholder: 'Message ' + f.name,
      onKeyDown: async (e) => {
        if (e.key !== 'Enter' || !e.target.value.trim()) return;
        const text = e.target.value.trim();
        e.target.value = '';
        body.appendChild(el('div', { class: 'msg mine', text }));
        body.scrollTop = body.scrollHeight;
        const res = await SteamBridge.call('sendMessage', { friendIndex: App.chatFriend, text });
        if (res.ok && res.reply) {
          setTimeout(() => {
            body.appendChild(el('div', { class: 'msg theirs', text: res.reply }));
            body.scrollTop = body.scrollHeight;
          }, 900);
        }
      },
    });

    SteamBridge.call('chat', { friendIndex: App.chatFriend }).then((res) => {
      if (!res.ok) return;
      (res.chat || []).forEach((m) => body.appendChild(
        el('div', { class: 'msg ' + (m.mine ? 'mine' : 'theirs'), text: m.text })));
      body.scrollTop = body.scrollHeight;
    });

    return el('div', { class: 'chat-panel' }, [
      el('div', { class: 'chat-head', onClick: () => { App.chatOpen = false; renderShell(); } }, [
        avatar({ displayName: f.name, avatarColor: f.color }, 26),
        el('div', { class: 'grow' }, [
          el('div', { class: 'nm', text: f.name }),
          el('div', { class: 'st ' + f.status, text:
            f.status === 'in-game' ? 'In game: ' + f.playing
              : f.status === 'online' ? 'Online' : f.status === 'away' ? 'Away' : 'Offline' }),
        ]),
        el('span', { class: 'icon-btn', text: '✕' }),
      ]),
      body,
      el('div', { class: 'chat-input' }, [input, el('button', { text: 'Send',
        onClick: () => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })) })]),
    ]);
  }

  function toggleChat(index) {
    if (App.chatOpen && App.chatFriend === index) App.chatOpen = false;
    else { App.chatOpen = true; App.chatFriend = index; }
    renderShell();
  }

  // ---- routing ---------------------------------------------------------
  function routeContent() {
    switch (App.page) {
      case 'store': return StoreScreens.renderStore(CONTEXT);
      case 'browse': return StoreScreens.renderBrowse(CONTEXT, App.params);
      case 'detail': return StoreScreens.renderDetail(CONTEXT, App.params);
      case 'cart': return StoreScreens.renderCart(CONTEXT);
      case 'wishlist': return StoreScreens.renderWishlist(CONTEXT);
      case 'community': return StoreScreens.renderCommunity(CONTEXT);
      case 'library': return LibraryScreen.renderLibrary(CONTEXT);
      case 'settings': return SettingsScreen.renderSettings(CONTEXT);
      default: return StoreScreens.renderStore(CONTEXT);
    }
  }

  function renderRoute(keepScroll) {
    const host = document.getElementById('screen');
    const prevScroll = host.scrollTop;
    host.innerHTML = '';
    const content = routeContent();
    const isLibrary = content.classList.contains('library');
    host.style.padding = '0';
    host.style.display = isLibrary ? 'flex' : 'block';
    host.style.overflowY = isLibrary ? 'hidden' : 'auto';
    host.style.flex = '1 1 auto';
    host.style.minHeight = '0';
    host.className = isLibrary ? '' : 'page';
    host.appendChild(content);
    if (keepScroll) host.scrollTop = prevScroll;
  }

  function renderShell() {
    if (!App.data) return;
    document.querySelectorAll('.friends-dock, .chat-panel').forEach((n) => n.remove());

    const app = document.getElementById('app');
    app.querySelectorAll('.steam-header, #main').forEach((n) => n.remove());

    let screen = document.getElementById('screen');
    if (!screen) {
      // Recreate the host if a previous render replaced it.
      screen = el('div', { id: 'screen' });
      document.body.insertBefore(screen, document.querySelector('.toasts'));
    }
    screen.innerHTML = '';
    screen.className = 'page';
    screen.style.display = 'flex';

    app.appendChild(header());
    const main = el('div', { id: 'main', style: {
      flex: '1 1 auto', minHeight: '0', display: 'flex', flexDirection: 'column', position: 'relative',
    } }, [screen]);
    app.appendChild(main);

    if (App.page !== 'library') document.body.appendChild(friendsDock());

    const chat = chatPanel();
    if (chat) document.body.appendChild(chat);

    renderRoute();
  }

  // ---- window controls -------------------------------------------------
  document.getElementById('win-min').addEventListener('click', () => {
    SteamBridge.call('minimize', {});
    if (!SteamBridge.isNative()) toast('Minimize is available in the desktop client');
  });
  document.getElementById('win-max').addEventListener('click', () => {
    if (SteamBridge.isNative()) SteamBridge.call('toggleMaximize', {});
  });
  document.getElementById('win-close').addEventListener('click', () => {
    SteamBridge.call('quit', {});
    if (!SteamBridge.isNative()) toast('Quit is available in the desktop client');
  });

  // ---- global helpers for other modules --------------------------------
  window.App = {
    go, back, refresh,
    get data() { return App.data; },
    renderShell, renderAuth,
    get page() { return App.page; },
  };

  // Shown while the native host prepares the first state payload.
  function showSplash() {
    const screenEl = document.getElementById('screen');
    if (!screenEl) return;
    screenEl.className = 'page';
    screenEl.style.display = 'flex';
    screenEl.innerHTML = '';
    screenEl.appendChild(el('div', {
      style: {
        flex: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexDirection: 'column', gap: '18px', background: '#171a21',
      },
    }, [
      UI.logoMark(64),
      el('div', { style: { color: '#8f98a0', fontSize: '13px', letterSpacing: '1px' },
                  text: 'STARTING STEAM CLIENT…' }),
    ]));
  }

  // ---- boot ------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', () => {
    // Native client injects __steamBoot. In a browser, use the mock backend.
    // Handle every boot payload: the native layer re-sends state on session
    // changes and the preview harness injects mocks through the same entry.
    SteamBridge.on((evt) => {
      if (evt.type === 'boot') start(evt.payload);
      else if (evt.type === 'state') { App.data = evt.payload; renderShell(); }
    });
    // Only auto-start from the mock when no native payload has been injected;
    // the native client sends __steamBoot right after navigation completes.
    setTimeout(async () => {
      if (SteamBridge.getData()) { start(SteamBridge.getData()); return; }
      // Inside the desktop client the boot payload is injected right after the
      // navigation completes; never fall back to the mock there.
      if (SteamBridge.isNative()) {
        showSplash();
        // Native host normally pushes the payload itself; if that races with the
        // page load, pull it through the same message channel.
        setTimeout(async () => {
          if (SteamBridge.getData()) return;
          const boot = await SteamBridge.call('bootstrap', {});
          if (boot && boot.ok) start(boot);
        }, 600);
        return;
      }
      const demo = /[?&]demo\b/.test(location.search);
      const guest = /[?&]guest\b/.test(location.search);
      if (demo) await SteamBridge.call('login', { accountName: 'demo', password: 'steam123' });
      const boot = await SteamBridge.call('bootstrap', {});
      start(boot);
      if (guest) go('library');
    }, 30);
  });
})();
