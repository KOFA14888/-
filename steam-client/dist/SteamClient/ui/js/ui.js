/* =========================================================================
   UI toolkit: DOM helpers, formatting, toasts, modals, shared widgets.
   ========================================================================= */
(function () {
  'use strict';

  // --- DOM builder -------------------------------------------------------
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, v);
      }
    }
    (children || []).forEach((c) => {
      if (c == null || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function $(sel, root) { return (root || document).querySelector(sel); }

  // --- Formatting --------------------------------------------------------
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function money(cents) {
    if (!cents) return 'Free';
    const d = cents / 100;
    return '$' + d.toFixed(2);
  }

  function played(hours) {
    if (!hours || hours < 0.02) return 'No playtime yet';
    if (hours < 1) return Math.max(1, Math.round(hours * 60)) + ' min';
    return (+hours.toFixed(1)) + ' h';
  }

  function lastPlayed(ts) {
    if (!ts) return 'Never';
    const d = new Date(ts * 1000);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    if (sameDay) {
      return 'Today, ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    }
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + d.getFullYear();
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function initials(name) {
    if (!name) return '?';
    return name.trim().slice(0, 2).toUpperCase();
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function discountPrice(g) {
    const base = g.priceCents || 0;
    const pct = g.discountPercent || 0;
    return Math.round(base - (base * pct) / 100);
  }

  // --- Avatar ------------------------------------------------------------
  function avatar(user, size) {
    const px = size || 32;
    const color = (user && user.avatarColor) || '#66c0f4';
    return el('div', {
      class: 'avatar',
      style: {
        width: px + 'px', height: px + 'px',
        background: 'linear-gradient(135deg,' + color + ',#1d5c85)',
        fontSize: Math.round(px * 0.38) + 'px',
      },
      text: initials(user && (user.displayName || user.accountName)),
    });
  }

  // --- Toasts ------------------------------------------------------------
  function toast(message, kind) {
    const host = document.getElementById('toasts');
    if (!host) return;
    const t = el('div', { class: 'toast ' + (kind || ''), text: message });
    host.appendChild(t);
    setTimeout(() => {
      t.style.transition = 'opacity .3s, transform .3s';
      t.style.opacity = '0';
      t.style.transform = 'translateY(8px)';
      setTimeout(() => t.remove(), 320);
    }, 3600);
  }

  // --- Modal dialog ------------------------------------------------------
  function modal(title, bodyNode, actions) {
    const root = document.getElementById('modal-root');
    const close = () => root.innerHTML = '';
    const btnRow = el('div', { class: 'actions' },
      (actions || [{ label: 'OK', kind: 'accent', onClick: close }]).map((a) =>
        el('button', {
          class: 'btn ' + (a.kind || ''),
          onClick: () => { if (a.onClick) a.onClick(close); else close(); },
        }, [a.label])));
    const box = el('div', { class: 'modal' }, [
      el('h2', { text: title }),
      typeof bodyNode === 'string' ? el('p', { html: bodyNode }) : bodyNode,
      btnRow,
    ]);
    const backdrop = el('div', { class: 'modal-backdrop', onClick: (e) => {
      if (e.target === backdrop) close();
    } }, [box]);
    root.innerHTML = '';
    root.appendChild(backdrop);
    return { close };
  }

  // --- Shared widgets ----------------------------------------------------
  function priceBlock(game, opts) {
    const o = opts || {};
    const final = discountPrice(game);
    const hasDiscount = (game.discountPercent || 0) > 0;
    const children = [];
    if (game.priceCents === 0) {
      children.push(el('span', { class: 'final free', text: 'Free to Play' }));
    } else {
      if (hasDiscount) children.push(el('span', { class: 'discount-badge', text: '-' + game.discountPercent + '%' }));
      if (hasDiscount) children.push(el('span', { class: 'old', text: money(game.priceCents) }));
      children.push(el('span', { class: 'final', text: money(final) }));
    }
    return el('div', { class: 'price' + (o.small ? ' small' : '') }, children);
  }

  function logoMark(size) {
    const s = size || 34;
    return el('div', { html:
      '<svg width="' + s + '" height="' + s + '" viewBox="0 0 64 64" fill="none">' +
      '<circle cx="32" cy="32" r="30" fill="#1b2838" stroke="#66c0f4" stroke-width="2"/>' +
      '<circle cx="41" cy="23" r="8" stroke="#f5f7fa" stroke-width="4"/>' +
      '<circle cx="23" cy="42" r="11" stroke="#f5f7fa" stroke-width="4"/>' +
      '<path d="M27 37 L36 30" stroke="#f5f7fa" stroke-width="4" stroke-linecap="round"/>' +
      '</svg>' });
  }

  window.UI = {
    el, $, money, played, lastPlayed, initials, esc, discountPrice,
    avatar, toast, modal, priceBlock, logoMark, pad,
  };
})();
