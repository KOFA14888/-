/* =========================================================================
   Library screen: left game rail + game hero page with achievements.
   ========================================================================= */
(function () {
  'use strict';
  const { el, played, lastPlayed, esc } = UI;

  // [title, description, unlock rule(hours)]
  const ACHIEVEMENTS = [
    ['First Steps', 'Play the game for the first time', (h) => h > 0],
    ['Explorer', 'Discover 10 secret locations', (h) => h >= 0.75],
    ['Collector', 'Find every artifact', (h) => h >= 5],
    ['Untouchable', 'Finish a level without taking damage', (h) => h >= 8],
    ['Marathon', 'Play for 10 hours', (h) => h >= 10],
    ['Completionist', 'Unlock all achievements', (h) => h >= 25],
  ];

  const state = { selected: null, filter: 'all', query: '' };

  function libraryEmpty() {
    return el('div', { class: 'page' }, [
      el('div', { class: 'empty-state', style: { paddingTop: '120px' } }, [
        el('div', { class: 'big', html: '<svg width="64" height="64" viewBox="0 0 64 64" fill="none"><rect x="6" y="22" width="52" height="24" rx="12" stroke="currentColor" stroke-width="2.5"/><path d="M20 30v8M16 34h8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><circle cx="42" cy="31" r="2.5" fill="currentColor"/><circle cx="48" cy="37" r="2.5" fill="currentColor"/></svg>' }),
        el('h3', { text: 'Your library is empty' }),
        el('p', { text: 'Buy a game or play a free one to start your collection.' }),
        el('button', { class: 'btn primary', onClick: () => window.App.go('store'), text: 'Visit the store' }),
      ]),
    ]);
  }

  function sortLib(lib) {
    let items = lib.slice();
    if (state.filter === 'installed') items = items.filter((g) => g.installed);
    if (state.filter === 'favorites') items = items.filter((g) => g.favorite);
    if (state.query) {
      const q = state.query.toLowerCase();
      items = items.filter((g) => g.name.toLowerCase().includes(q));
    }
    items.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || a.name.localeCompare(b.name));
    return items;
  }

  function renderLibrary(ctx) {
    const lib = ctx.data.library || [];
    const allHours = lib.reduce((sum, g) => sum + (g.hoursPlayed || 0), 0);
    if (!lib.length) return libraryEmpty();

    if (!state.selected || !lib.some((g) => g.appid === state.selected)) {
      const fav = lib.find((g) => g.favorite) || lib[0];
      state.selected = fav.appid;
    }
    const selected = lib.find((g) => g.appid === state.selected) || lib[0];
    const game = ctx.data.games.find((g) => g.appid === selected.appid) || {};

    const items = sortLib(lib);

    const nav = el('div', { class: 'library-nav' }, [
      el('div', { class: 'lib-title', text: 'Library' }),
      el('div', { class: 'lib-search' }, [
        el('div', { html:
          '<svg viewBox="0 0 24 24" fill="none" stroke="#8f98a0" stroke-width="2">' +
          '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' }),
        el('input', {
          placeholder: 'Search your library',
          value: state.query,
          onInput: (e) => { state.query = e.target.value; ctx.refresh(); },
        }),
      ]),
      el('div', { class: 'lib-filters' },
        [['all', 'All'], ['installed', 'Installed'], ['favorites', 'Favorites']].map(([k, label]) =>
          el('button', {
            class: state.filter === k ? 'active' : '',
            onClick: () => { state.filter = k; ctx.refresh(); },
            text: label,
          }))),
      el('div', { class: 'lib-list' },
        items.length ? items.map((g) => el('div', {
          class: 'lib-item' + (g.appid === state.selected ? ' active' : ''),
          onClick: () => { state.selected = g.appid; ctx.refresh(); },
        }, [
          el('div', { class: 'ic', style: { backgroundImage: 'url("' + g.cover + '")' } }),
          el('div', { style: { minWidth: 0, flex: 1 } }, [
            el('div', { class: 'nm', text: g.name }),
            el('div', { class: 'hrs', text: played(g.hoursPlayed) }),
          ]),
          g.favorite ? el('span', { class: 'star', text: '★' }) : null,
        ])) : [el('div', { class: 'muted small', style: { padding: '12px' }, text: 'No games match.' })]),
    ]);

    const hours = selected.hoursPlayed || 0;
    const unlockedCount = ACHIEVEMENTS.filter((a) => a[2](hours)).length;
    const ach = ACHIEVEMENTS.map(([title, desc, rule], i) => {
      const unlocked = rule(hours);
      return el('div', { class: 'ach' + (unlocked ? ' unlocked' : '') }, [
        el('div', { class: 'medal', text: unlocked ? '✓' : (i + 1) }),
        el('div', {}, [
          el('div', { class: 't', text: title }),
          el('div', { class: 'd', text: desc }),
        ]),
      ]);
    });

    const content = el('div', { class: 'library-main' }, [
      el('div', { class: 'lib-hero' }, [
        el('div', { class: 'bg', style: { backgroundImage: 'url("' + (game.hero || selected.cover) + '")' } }),
        el('div', { class: 'shade' }),
        el('div', { class: 'content' }, [
          el('h1', { text: selected.name }),
          el('div', { class: 'meta', html:
            '<b>' + played(selected.hoursPlayed) + '</b> · last played ' + lastPlayed(selected.lastPlayed) +
            ' · <b>' + esc(selected.genre || (game.genres || []).join(', ')) + '</b>' }),
          el('div', { class: 'play-row' }, [
            el('button', { class: 'btn play', onClick: () => ctx.playGame(selected.appid), text: '▶  Play' }),
            el('button', {
              class: 'btn ghost',
              onClick: async () => { await ctx.favoriteGame(selected); },
              text: selected.favorite ? '★ Favorited' : '☆ Favorite',
            }),
            el('button', { class: 'btn ghost', onClick: () => ctx.go('store'), text: 'Store page' }),
          ]),
        ]),
      ]),
      el('div', { class: 'lib-info' }, [
        el('div', {}, [
          el('div', { class: 'section-title', style: { marginTop: '8px' } }, [
            el('h2', { text: 'Achievements · ' + unlockedCount + '/' + ACHIEVEMENTS.length }),
          ]),
          el('div', { class: 'achievements' }, ach),
        ]),
        el('div', {}, [
          el('div', { class: 'stat-card', style: { marginTop: '8px' } }, [
            el('h4', { text: 'Playtime' }),
            el('div', { class: 'stat-row' }, [el('span', { class: 'k', text: 'Total' }), el('span', { class: 'v', text: played(selected.hoursPlayed) })]),
            el('div', { class: 'stat-row' }, [el('span', { class: 'k', text: 'Last session' }), el('span', { class: 'v', text: lastPlayed(selected.lastPlayed) })]),
            el('div', { class: 'stat-row' }, [el('span', { class: 'k', text: 'Installed' }), el('span', { class: 'v', text: selected.installed ? 'Yes' : 'No' })]),
          ]),
          el('div', { class: 'stat-card mt16' }, [
            el('h4', { text: 'Cloud status' }),
            el('div', { class: 'stat-row' }, [el('span', { class: 'k', text: 'Steam Cloud' }), el('span', { class: 'v', text: 'Synced' })]),
            el('div', { class: 'stat-row' }, [el('span', { class: 'k', text: 'Saves' }), el('span', { class: 'v', text: '3 files' })]),
            el('div', { class: 'stat-row' }, [el('span', { class: 'k', text: 'Achievements' }), el('span', { class: 'v', text: 'Synced' })]),
          ]),
        ]),
      ]),
    ]);

    return el('div', { class: 'library', style: { display: 'flex' } }, [nav, content]);
  }

  window.LibraryScreen = { renderLibrary, reset: () => { state.selected = null; } };
})();
