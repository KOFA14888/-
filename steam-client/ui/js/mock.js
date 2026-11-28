/* =========================================================================
   Mock backend for browser preview mode.
   Implements the same JSON protocol as the C++ SteamApp so the UI can be
   opened in any browser while developing (not used inside the .exe).
   ========================================================================= */
(function () {
  'use strict';

  const GAMES = [
    ['Starfall: Odyssey', 'Nova Forge Studios', 'RPG', 5999, 25, 'Very Positive', 91, 148213, 'starfall', '21 Oct, 2026'],
    ['Shadow Protocol', 'Blackline Interactive', 'Stealth', 3999, 40, 'Overwhelmingly Positive', 96, 492310, 'shadow', '3 Sep, 2026'],
    ['Neon Arena', 'Pulseworks', 'FPS', 0, 0, 'Very Positive', 88, 1204552, 'neon', '12 Jun, 2025'],
    ['Mystic Realms: Ascension', 'Silverleaf Games', 'RPG', 4499, 20, 'Very Positive', 89, 76432, 'mystic', '17 Nov, 2026'],
    ['Hyperdrive: Circuit', 'Velocity Nine', 'Racing', 2999, 30, 'Very Positive', 90, 218773, 'hyper', '29 Aug, 2026'],
    ['Crimson Lotus', 'Ashfall Studio', 'Souls-like', 4999, 15, 'Overwhelmingly Positive', 95, 233109, 'crimson', '2 Apr, 2026'],
    ['Deep Space Salvage', 'Driftlight', 'Simulation', 2499, 35, 'Very Positive', 92, 88554, 'starfall', '11 Mar, 2026'],
    ['Midnight Alley', 'Paper Fox', 'Adventure', 1999, 20, 'Very Positive', 94, 41230, 'shadow', '26 Oct, 2026'],
    ['Micro Racers', 'Bitcafe', 'Racing', 0, 0, 'Very Positive', 91, 33002, 'hyper', '9 May, 2026'],
    ['Elderwood Saga', 'Mossy Rock', 'RPG', 1499, 0, 'Overwhelmingly Positive', 97, 91234, 'mystic', '1 Jul, 2026'],
    ['Warfront Tactics', 'Iron Delta', 'Strategy', 3499, 25, 'Very Positive', 88, 55120, 'crimson', '13 Nov, 2026'],
    ['Static Noise', 'Ghost Loop', 'Horror', 999, 55, 'Very Positive', 86, 12880, 'shadow', '22 Aug, 2026'],
    ['Stardust Kitchen', 'Sunday Pixel', 'Cozy', 1199, 0, 'Very Positive', 93, 28733, 'starfall', '18 Apr, 2026'],
    ['Orbital Commander', 'Helios Works', 'Strategy', 3999, 30, 'Mixed', 72, 18744, 'starfall', '7 Dec, 2026'],
    ['Iron Harbor', 'Tideworks', 'Simulation', 2799, 0, 'Very Positive', 87, 9982, 'hyper', '25 Feb, 2027'],
    ['Chrome & Steel', 'Piston Labs', 'Mech', 0, 0, 'Very Positive', 85, 61120, 'neon', '16 Sep, 2026'],
    ['Fable of the Fifth Moon', 'Inklight', 'Puzzle', 999, 20, 'Overwhelmingly Positive', 98, 7761, 'mystic', '10 Jan, 2027'],
    ['Rogue Signal', 'Nullpoint', 'Roguelike', 1799, 40, 'Very Positive', 94, 35214, 'shadow', '4 Jun, 2026'],
    ['Titanfall: Deep Ocean', 'Abyss Nine', 'Horror', 2499, 0, 'Very Positive', 90, 20154, 'starfall', '23 Oct, 2026'],
  ];

  const covers = ['starfall', 'shadow', 'neon', 'mystic', 'hyper', 'crimson'];

  const catalog = GAMES.map((g, i) => ({
    appid: 100000 + i * 3,
    name: g[0], developer: g[1], publisher: g[1],
    releaseDate: g[9],
    genres: [g[2]],
    description: 'A handcrafted experience by ' + g[1] + '. ' +
      'Explore, master and lose yourself in ' + g[0] + '.',
    features: ['Single-player', 'Steam Achievements', 'Steam Cloud'],
    tags: [g[2], 'Atmospheric', 'Great Soundtrack'],
    priceCents: g[3], discountPercent: g[4],
    reviewSummary: g[5], reviewPercent: g[6], reviewCount: g[7],
    cover: 'assets/covers/' + g[8] + '.jpg',
    hero: 'assets/heroes/' + g[8] + '.jpg',
    featured: i < 6,
  }));

  const state = {
    loggedIn: false,
    user: {},
    owned: [],
    wishlist: [],
    cart: [],
    settings: {
      downloadInBackground: true, enableCloud: true, showOffline: false,
      downloadRegion: 'Belarus', language: 'english', downloadLimitMbps: 0,
    },
    friends: [
      { name: 'NeonRider', status: 'online', playing: '', color: '#66c0f4' },
      { name: 'Kitsune', status: 'in-game', playing: 'Crimson Lotus', color: '#d47bad' },
      { name: 'Volt', status: 'away', playing: '', color: '#beee11' },
      { name: 'Mira_88', status: 'online', playing: '', color: '#8f6bd6' },
      { name: 'Ghostbyte', status: 'offline', playing: '', color: '#a3a3a3' },
    ],
  };

  function ownedJson() {
    return state.owned.map((o) => {
      const g = catalog.find((c) => c.appid === o.appid);
      return {
        appid: o.appid, name: g.name, minutesPlayed: o.minutesPlayed,
        hoursPlayed: o.minutesPlayed / 60, lastPlayed: o.lastPlayed,
        installed: true, favorite: !!o.favorite,
        cover: g.cover, genre: g.genres[0],
      };
    });
  }

  function bootstrap() {
    return {
      ok: true,
      loggedIn: state.loggedIn,
      user: state.user,
      games: catalog,
      library: ownedJson(),
      wishlist: state.wishlist.slice(),
      cart: state.cart.slice(),
      cartTotalCents: state.cart.reduce((s, id) => s + UI.discountPrice(catalog.find((g) => g.appid === id)), 0),
      friends: state.friends,
      settings: state.settings,
      clientVersion: '26.11.28.01',
      walletCents: 128450,
    };
  }

  function err(message, field) {
    return { ok: false, error: message, field: field || '' };
  }

  // Persisted preview accounts (localStorage), mirroring the C++ account store.
  function accounts() {
    try { return JSON.parse(localStorage.getItem('steamPreview.accounts') || '[]'); }
    catch (e) { return []; }
  }
  function saveAccounts(list) {
    localStorage.setItem('steamPreview.accounts', JSON.stringify(list));
  }

  function newSteamId() {
    return '7656119' + Math.floor(1000000000 + Math.random() * 8999999999);
  }

  const handlers = {
    register(p) {
      if (!p.accountName || p.accountName.length < 2) return err('Account name must be at least 2 characters long.', 'accountName');
      if (!/^[A-Za-z][A-Za-z0-9._-]*$/.test(p.accountName)) return err('Only letters, digits, ".", "_" and "-" are allowed in your account name.', 'accountName');
      if (!p.password || p.password.length < 8) return err('Password must be at least 8 characters long.', 'password');
      if (!/[A-Za-z]/.test(p.password) || !/[0-9]/.test(p.password)) return err('Password must contain both letters and numbers.', 'password');
      // Steam's sign-up asks for a name and a password only.
      const list = accounts();
      if (list.some((a) => a.accountName.toLowerCase() === p.accountName.toLowerCase())) {
        return err('This account name is already taken. Try another one.');
      }
      const user = {
        accountName: p.accountName,
        displayName: p.displayName || p.accountName,
        email: '',
        steamId: newSteamId(),
        avatarColor: '#66c0f4',
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        lastLogin: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      list.push({ accountName: p.accountName, password: p.password, user });
      saveAccounts(list);
      state.loggedIn = true;
      state.user = user;
      state.owned = [206440, 601244, 131311].map((id) => ({ appid: id, minutesPlayed: 0, lastPlayed: 0 }))
        .filter((o) => catalog.some((g) => g.appid === o.appid));
      return { ok: true, user: user, steamId: user.steamId };
    },
    login(p) {
      if (!p.accountName) return err('Please enter your account name.', 'accountName');
      if (!p.password) return err('Please enter your password.', 'password');
      if (p.accountName === 'demo' && p.password === 'steam123') {
        state.loggedIn = true;
        state.user = {
          accountName: 'demo', displayName: 'SteamDemo', email: 'demo@steam.local',
          steamId: '76561198000000001', avatarColor: '#66c0f4',
          createdAt: '2026-01-01 12:00:00', lastLogin: '2026-11-28 12:00:00',
        };
        state.owned = [
          { appid: catalog[0].appid, minutesPlayed: 4380, lastPlayed: Date.now() / 1000 },
          { appid: catalog[1].appid, minutesPlayed: 12180, lastPlayed: Date.now() / 1000 - 86400 },
          { appid: catalog[2].appid, minutesPlayed: 6420, lastPlayed: Date.now() / 1000 - 172800 },
          { appid: catalog[5].appid, minutesPlayed: 1560, lastPlayed: Date.now() / 1000 - 302400 },
          { appid: catalog[9].appid, minutesPlayed: 240, lastPlayed: Date.now() / 1000 - 604800 },
        ];
        return { ok: true, user: state.user };
      }
      const found = accounts().find((a) => a.accountName.toLowerCase() === String(p.accountName).toLowerCase());
      if (!found) return err('No account found with that name. Please check your account name.');
      if (found.password !== p.password) return err('Invalid password. Please check your password and try again.');
      state.loggedIn = true;
      state.user = found.user;
      return { ok: true, user: found.user };
    },
    logout() {
      state.loggedIn = false;
      state.user = {};
      return { ok: true };
    },
    bootstrap,
    session() { return { ok: true, loggedIn: state.loggedIn, user: state.user }; },
    addCart(p) {
      if (!state.cart.includes(p.appid)) state.cart.push(p.appid);
      return bootstrap();
    },
    removeCart(p) {
      state.cart = state.cart.filter((id) => id !== p.appid);
      return bootstrap();
    },
    clearCart() { state.cart = []; return bootstrap(); },
    wishlistToggle(p) {
      if (state.wishlist.includes(p.appid)) state.wishlist = state.wishlist.filter((id) => id !== p.appid);
      else state.wishlist.push(p.appid);
      return bootstrap();
    },
    purchase() {
      if (!state.cart.length) return err('Your cart is empty.');
      const items = state.cart.slice();
      const lines = items.map((id) => catalog.find((g) => g.appid === id));
      let total = 0;
      const purchased = lines.map((g) => {
        const price = UI.discountPrice(g);
        total += price;
        if (!state.owned.some((o) => o.appid === g.appid)) {
          state.owned.push({ appid: g.appid, minutesPlayed: 0, lastPlayed: 0 });
        }
        return { appid: g.appid, name: g.name, priceCents: price };
      });
      state.cart = [];
      state.wishlist = state.wishlist.filter((id) => !items.includes(id));
      return {
        ok: true, orderId: 'STEAM-' + Math.random().toString(16).slice(2, 10).toUpperCase(),
        items: purchased, totalCents: total, date: '28 Nov, 2026',
        library: ownedJson(), wishlist: state.wishlist.slice(),
      };
    },
    play(p) {
      const o = state.owned.find((x) => x.appid === p.appid);
      if (o) { o.minutesPlayed += Math.max(1, p.minutes || 1); o.lastPlayed = Date.now() / 1000; }
      return { ok: true, library: ownedJson() };
    },
    favorite(p) {
      const o = state.owned.find((x) => x.appid === p.appid);
      if (o) o.favorite = !!p.value;
      return { ok: true, library: ownedJson() };
    },
    sendMessage(p) {
      const replies = ['lol true', "sure, let's play later", 'did you see the new sale?', 'gg', 'brb 5 min'];
      return { ok: true, reply: replies[Math.floor(Math.random() * replies.length)] };
    },
    chat() {
      const f = state.friends[0];
      return { ok: true, chat: [
        { from: f.name, text: 'yo, you got Shadow Protocol yet?', time: '20:14', mine: false },
      ] };
    },
    saveSettings(p) {
      Object.assign(state.settings, p.settings || {});
      return bootstrap();
    },
    updateProfile(p) {
      if (p.displayName) state.user.displayName = p.displayName;
      if (p.avatarColor) state.user.avatarColor = p.avatarColor;
      return { ok: true, user: state.user };
    },
    changePassword() { return { ok: true }; },
    quit() { return { ok: true }; },
    minimize() { return { ok: true }; },
  };

  window.MockBridge = {
    handle(cmd, params) {
      const fn = handlers[cmd];
      if (!fn) return { ok: false, error: 'Unknown command: ' + cmd };
      return fn(params || {});
    },
    catalog,
    state,
  };
})();
