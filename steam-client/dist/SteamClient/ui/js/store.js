/* =========================================================================
   Store front page + game detail page.
   ========================================================================= */
(function () {
  'use strict';
  const { el, money, priceBlock, discountPrice, esc, toast } = UI;

  function coverStyle(game) {
    return { backgroundImage: 'url("' + (game.cover || '') + '")' };
  }

  function heroBanner(game, ctx) {
    const bg = el('div', { class: 'hero-bg', style: { backgroundImage: 'url("' + (game.hero || '') + '")' } });
    const owned = ctx.isOwned(game.appid);
    const cart = ctx.inCart(game.appid);
    return el('div', { class: 'hero' }, [
      bg,
      el('div', { class: 'hero-shade' }),
      el('div', { class: 'hero-inner' }, [
        el('div', { class: 'hero-copy' }, [
          el('div', { class: 'hero-label', text: 'Featured · ' + (game.genres[0] || 'Game') }),
          el('h1', { text: game.name }),
          el('div', { class: 'meta', html:
            '<b>' + esc(game.reviewSummary) + '</b> · ' + game.reviewPercent + '% of ' +
            game.reviewCount.toLocaleString() + ' reviews · <b>' + esc(game.developer) + '</b>' }),
          el('div', { class: 'hero-actions' }, [
            owned
              ? el('button', { class: 'btn primary large', onClick: () => ctx.playGame(game.appid), text: 'Play' })
              : cart
                ? el('button', { class: 'btn accent large', onClick: () => ctx.go('cart'), text: 'In cart →' })
                : el('button', { class: 'btn primary large', onClick: () => ctx.addToCart(game.appid), text: 'Add to cart' }),
            el('button', { class: 'btn ghost large', onClick: () => ctx.go('detail', { appid: game.appid }), text: 'View details' }),
            el('button', {
              class: 'btn ghost large',
              onClick: () => ctx.toggleWishlist(game.appid),
              text: ctx.inWishlist(game.appid) ? '♥ Wishlisted' : '♡ Wishlist',
            }),
          ]),
        ]),
        el('div', { class: 'hero-price' }, [priceBlock(game)]),
      ]),
    ]);
  }

  function gameCard(game, ctx) {
    return el('div', { class: 'game-card', onClick: () => ctx.go('detail', { appid: game.appid }) }, [
      el('div', { class: 'cover', style: coverStyle(game) }),
      el('div', { class: 'info' }, [
        el('div', { class: 'name', text: game.name }),
        el('div', { class: 'tags', text: game.genres.join(' · ') }),
        el('div', { class: 'foot' }, [
          priceBlock(game, { small: true }),
          ctx.isOwned(game.appid)
            ? el('span', { class: 'tag', text: 'In library' })
            : null,
        ]),
      ]),
    ]);
  }

  function saleCard(game, ctx) {
    return el('div', { class: 'sale-card', onClick: () => ctx.go('detail', { appid: game.appid }) }, [
      el('div', { class: 'thumb', style: coverStyle(game) }),
      el('div', { class: 'txt' }, [
        el('div', { class: 'name', text: game.name }),
        el('div', { class: 'sub', text: game.reviewSummary + ' · ' + (game.genres[0] || '') }),
        priceBlock(game, { small: true }),
      ]),
    ]);
  }

  function renderStore(ctx) {
    const games = ctx.data.games;
    const featured = games.filter((g) => g.featured);
    const current = ctx.storeHeroIndex || 0;
    const hero = featured[current % featured.length] || games[0];

    const topSellers = games.slice().sort((a, b) => b.reviewCount - a.reviewCount).slice(0, 8);
    const deals = games.filter((g) => g.discountPercent >= 25).slice(0, 6);
    const fresh = games.slice(0, 6);

    const page = el('div', { class: 'page' });
    page.appendChild(heroBanner(hero, ctx));

    page.appendChild(el('div', { class: 'section' }, [
      el('div', { class: 'section-title' }, [
        el('h2', { text: 'Special Offers' }),
        el('a', { onClick: () => ctx.go('store'), text: 'Browse all →' }),
      ]),
      el('div', { class: 'sale-row' }, deals.map((g) => saleCard(g, ctx))),

      el('div', { class: 'section-title' }, [
        el('h2', { text: 'Top Sellers' }),
        el('a', { text: 'See more' }),
      ]),
      el('div', { class: 'game-grid' }, topSellers.map((g) => gameCard(g, ctx))),

      el('div', { class: 'section-title' }, [
        el('h2', { text: 'New & Trending' }),
        el('a', { text: 'See more' }),
      ]),
      el('div', { class: 'game-grid' }, fresh.map((g) => gameCard(g, ctx))),

      el('div', { class: 'section-title' }, [el('h2', { text: 'Browse by genre' })]),
      el('div', { class: 'category-row' },
        [...new Set(games.flatMap((g) => g.genres))].slice(0, 12).map((genre) =>
          el('button', {
            class: 'category-pill',
            onClick: () => ctx.go('browse', { genre }),
            text: genre,
          }))),
    ]));

    // rotate the hero every few seconds, like Steam's carousel
    ctx.startHeroRotation(featured.length);
    return page;
  }

  function renderBrowse(ctx, params) {
    const genre = params.genre || null;
    const games = ctx.data.games.filter((g) => !genre || g.genres.includes(genre));
    const page = el('div', { class: 'page' }, [
      el('div', { class: 'section' }, [
        el('div', { class: 'section-title' }, [
          el('h2', { text: genre ? genre + ' games' : 'All games' }),
          el('a', { text: games.length + ' titles' }),
        ]),
        el('div', { class: 'category-row mt8' }, [
          el('button', { class: 'category-pill' + (genre ? '' : ' active'), onClick: () => ctx.go('browse'), text: 'All' }),
          ...['RPG', 'Action', 'Strategy', 'Racing', 'Simulation', 'Horror', 'Adventure'].map((g) =>
            el('button', {
              class: 'category-pill' + (genre === g ? ' active' : ''),
              onClick: () => ctx.go('browse', { genre: g }),
              text: g,
            })),
        ]),
        el('div', { class: 'game-grid mt24' }, games.map((g) => gameCard(g, ctx))),
      ]),
    ]);
    return page;
  }

  function renderDetail(ctx, params) {
    const game = ctx.data.games.find((g) => g.appid === params.appid);
    if (!game) return el('div', { class: 'empty-state' }, ['Game not found.']);
    const owned = ctx.isOwned(game.appid);
    const inCart = ctx.inCart(game.appid);
    const inWish = ctx.inWishlist(game.appid);

    const heroBlock = el('div', { class: 'detail-hero', style: { backgroundImage: 'url("' + game.hero + '")' } }, [
      el('div', { class: 'inner' }, [
        el('div', { class: 'cover-lg', style: coverStyle(game) }),
        el('div', { class: 'grow' }, [
          el('h1', { text: game.name }),
          el('div', { class: 'meta', html: '<b>' + esc(game.developer) + '</b> · Released ' + esc(game.releaseDate) }),
          el('div', { class: 'tag-list' }, game.genres.map((g) => el('span', { class: 'tag', text: g }))),
        ]),
      ]),
    ]);

    const actions = el('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, [
      owned
        ? el('button', { class: 'btn primary large', style: { width: '100%' }, onClick: () => ctx.playGame(game.appid), text: '▶  Play' })
        : inCart
          ? el('button', { class: 'btn accent large', style: { width: '100%' }, onClick: () => ctx.go('cart'), text: 'In cart →' })
          : el('button', { class: 'btn primary large', style: { width: '100%' }, onClick: () => ctx.addToCart(game.appid), text: 'Add to cart' }),
      el('div', { style: { display: 'flex', gap: '8px' } }, [
        el('button', {
          class: 'btn ghost', style: { flex: '1' },
          onClick: () => ctx.toggleWishlist(game.appid),
          text: inWish ? '♥ Wishlisted' : '♡ Add to wishlist',
        }),
        el('button', { class: 'btn ghost', style: { flex: '0 0 auto' }, onClick: () => ctx.back(), text: 'Back' }),
      ]),
    ]);

    const side = el('div', { class: 'detail-side' }, [
      priceBlock(game),
      el('div', { class: 'mt16' }, [actions]),
      el('div', { class: 'mt24' }, [
        el('div', { class: 'row' }, [el('span', { class: 'k muted small', text: 'All reviews' })]),
        el('div', { class: 'review-box' }, [
          el('span', { class: 'word ' + (game.reviewPercent >= 80 ? 'positive' : 'mixed'), text: game.reviewSummary }),
          el('span', { class: 'pct', text: game.reviewPercent + '%' }),
        ]),
        el('div', { class: 'review-bar' }, [el('div', { style: { width: game.reviewPercent + '%' } })]),
        el('div', { class: 'small muted mt8', text: game.reviewCount.toLocaleString() + ' reviews' }),
      ]),
      el('div', { class: 'mt24' }, [
        el('div', { class: 'row', style: { justifyContent: 'space-between' } }, [
          el('span', { class: 'k muted small', text: 'Release date' }),
          el('span', { class: 'small', text: game.releaseDate }),
        ]),
        el('div', { class: 'row mt8', style: { justifyContent: 'space-between' } }, [
          el('span', { class: 'k muted small', text: 'Developer' }),
          el('span', { class: 'small', text: game.developer }),
        ]),
        el('div', { class: 'row mt8', style: { justifyContent: 'space-between' } }, [
          el('span', { class: 'k muted small', text: 'Publisher' }),
          el('span', { class: 'small', text: game.publisher }),
        ]),
      ]),
      el('div', { class: 'mt24' }, [
        el('div', { class: 'k muted small', text: 'Popular user-defined tags' }),
        el('div', { class: 'tag-list' }, game.tags.map((t) => el('span', { class: 'tag', text: t }))),
      ]),
    ]);

    return el('div', { class: 'page' }, [
      heroBlock,
      el('div', { class: 'detail-layout' }, [
        el('div', { class: 'detail-main' }, [
          el('div', { class: 'desc', text: game.description }),
          el('div', { class: 'section-title' }, [el('h2', { text: 'About this game' })]),
          el('div', { class: 'desc', text: game.name + ' is a ' + game.genres.join(' / ').toLowerCase() +
            ' experience from ' + game.developer + '. ' + game.description + ' Includes full controller ' +
            'support, Steam Cloud and achievements.' }),
          el('div', { class: 'section-title' }, [el('h2', { text: 'Features' })]),
          el('div', { class: 'tag-list' }, game.features.map((f) => el('span', { class: 'tag', text: f }))),
        ]),
        side,
      ]),
    ]);
  }

  function renderCart(ctx) {
    const games = ctx.data.games;
    const items = ctx.data.cart.map((id) => games.find((g) => g.appid === id)).filter(Boolean);
    const total = items.reduce((s, g) => s + discountPrice(g), 0);
    const savings = items.reduce((s, g) => s + (g.priceCents - discountPrice(g)), 0);

    const list = items.length
      ? el('div', { class: 'panel' }, [
        el('div', { class: 'panel-head' }, [
          el('h3', { text: 'Shopping cart (' + items.length + ')' }),
          el('button', { class: 'btn small ghost', onClick: () => ctx.clearCart(), text: 'Remove all' }),
        ]),
        ...items.map((g) => el('div', { class: 'cart-item' }, [
          el('div', { class: 'thumb', style: coverStyle(g) }),
          el('div', { class: 'grow' }, [
            el('div', { class: 'name', text: g.name }),
            el('div', { class: 'sub', text: g.genres.join(' · ') + ' · ' + g.developer }),
          ]),
          priceBlock(g, { small: true }),
          el('button', { class: 'btn small ghost', onClick: () => ctx.removeFromCart(g.appid), text: '✕' }),
        ])),
      ])
      : el('div', { class: 'panel' }, [
        el('div', { class: 'empty-state' }, [
          el('div', { class: 'big', text: '🛒' }),
          el('h3', { text: 'Your cart is empty' }),
          el('p', { text: 'Browse the store and add something great to your library.' }),
          el('button', { class: 'btn primary', onClick: () => ctx.go('store'), text: 'Explore the store' }),
        ]),
      ]);

    const summary = el('div', { class: 'panel', style: { height: 'fit-content' } }, [
      el('div', { class: 'panel-head' }, [el('h3', { text: 'Order summary' })]),
      el('div', { style: { padding: '16px 20px' } }, [
        ...items.map((g) => el('div', { class: 'stat-row' }, [
          el('span', { class: 'k', text: g.name }),
          el('span', { class: 'v', text: discountPrice(g) ? money(discountPrice(g)) : 'Free' }),
        ])),
        el('div', { class: 'stat-row' }, [
          el('span', { class: 'k', text: 'Estimated tax' }),
          el('span', { class: 'v', text: 'Calculated by Steam' }),
        ]),
      ]),
      el('div', { class: 'summary-total' }, [
        el('span', { text: 'Estimated total' }),
        el('span', { text: money(total) }),
      ]),
      savings > 0 ? el('div', { class: 'summary-note', style: { color: 'var(--green-bright)' },
        text: 'You are saving ' + money(savings) + ' with current discounts.' }) : null,
      el('div', { class: 'summary-note', text:
        'Wallet balance: ' + money(ctx.data.walletCents) + '. Purchases are delivered to your library instantly.' }),
      el('div', { style: { padding: '0 20px 20px' } }, [
        el('button', {
          class: 'btn primary large', style: { width: '100%' },
          disabled: !items.length,
          onClick: () => ctx.checkout(),
          text: 'Continue to checkout — ' + money(total),
        }),
      ]),
    ]);

    return el('div', { class: 'page' }, [
      el('div', { class: 'cart-layout' }, [list, summary]),
    ]);
  }

  function renderWishlist(ctx) {
    const games = ctx.data.games;
    const items = ctx.data.wishlist.map((id) => games.find((g) => g.appid === id)).filter(Boolean);
    if (!items.length) {
      return el('div', { class: 'page' }, [
        el('div', { class: 'wish-empty' }, [
          el('div', { style: { fontSize: '42px', marginBottom: '12px' }, text: '♡' }),
          el('h3', { style: { color: 'var(--text)', margin: '0 0 8px' }, text: 'Your wishlist is empty' }),
          el('p', { text: 'Games you add to your wishlist show up here.' }),
          el('button', { class: 'btn primary mt16', onClick: () => ctx.go('store'), text: 'Browse the store' }),
        ]),
      ]);
    }
    return el('div', { class: 'page' }, [
      el('div', { class: 'section' }, [
        el('div', { class: 'section-title' }, [el('h2', { text: 'Wishlist · ' + items.length })]) ,
        el('div', { class: 'game-grid' }, items.map((g) => gameCard(g, ctx))),
      ]),
    ]);
  }

  function renderCommunity(ctx) {
    const posts = [
      { who: 'NeonRider', color: '#66c0f4', when: '2 hours ago', text:
        'finally beat Crimson Lotus after 40 hours. the last boss is pure cinema', likes: 128 },
      { who: 'Kitsune', color: '#d47bad', when: '5 hours ago', text:
        'Shadow Protocol co-op with friends is peak. stealth + panic = comedy', likes: 87 },
      { who: 'Mira_88', color: '#8f6bd6', when: 'yesterday', text:
        'Starfall Odyssey is on sale?! buying it tonight, see you in the nebula', likes: 61 },
      { who: 'Volt', color: '#beee11', when: '2 days ago', text:
        'Hyperdrive Circuit night tracks + synthwave = best arcade racer this year', likes: 203 },
    ];
    return el('div', { class: 'page' }, [
      el('div', { class: 'section' }, [
        el('div', { class: 'section-title' }, [el('h2', { text: 'Community activity' })]),
        el('div', { class: 'community-feed' }, posts.map((p) => el('div', { class: 'post' }, [
          el('div', { class: 'who' }, [
            UI.avatar({ displayName: p.who, avatarColor: p.color }, 32),
            el('div', {}, [
              el('div', { class: 'nm', text: p.who }),
              el('div', { class: 'when', text: p.when }),
            ]),
          ]),
          el('div', { class: 'body', text: p.text }),
          el('div', { class: 'foot' }, [
            el('span', { class: 'like', html: '<svg width="12" height="11" viewBox="0 0 12 11" fill="none"><path d="M6 10 L1.2 5.3 A2.7 2.7 0 0 1 6 1.6 A2.7 2.7 0 0 1 10.8 5.3 Z" fill="currentColor" opacity=".85"/></svg> ' + p.likes }),
            el('span', { class: 'reply', html: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" class=""><path d="M2 3.5h12v8H8.5L5 14.5v-3H2v-8z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg> Reply' }),
          ]),
        ]))),
      ]),
    ]);
  }

  window.StoreScreens = {
    renderStore, renderBrowse, renderDetail, renderCart, renderWishlist, renderCommunity,
    gameCard, saleCard, coverStyle,
  };
})();
