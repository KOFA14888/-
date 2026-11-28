/* =========================================================================
   Settings + account/profile page.
   ========================================================================= */
(function () {
  'use strict';
  const { el, avatar, money, toast } = UI;

  const tabState = { tab: 'account' };

  function switchRow(label, desc, value, onChange) {
    const btn = el('button', {
      class: 'switch' + (value ? ' on' : ''),
      onClick: () => {
        const on = !btn.classList.contains('on');
        btn.classList.toggle('on', on);
        onChange(on);
      },
    });
    return el('div', { class: 'setting-row' }, [
      el('div', {}, [
        el('div', { class: 'lbl', text: label }),
        desc ? el('div', { class: 'desc', text: desc }) : null,
      ]),
      btn,
    ]);
  }

  function selectRow(label, desc, options, value, onChange) {
    const sel = el('select', {
      style: { width: '190px', padding: '7px 10px', background: '#0e141b', color: 'var(--text)',
               border: '1px solid #2a3f55', borderRadius: '3px', outline: 'none' },
      onChange: (e) => onChange(e.target.value),
    }, options.map(([v, t]) => el('option', { value: v, selected: v === value, text: t })));
    return el('div', { class: 'setting-row' }, [
      el('div', {}, [
        el('div', { class: 'lbl', text: label }),
        desc ? el('div', { class: 'desc', text: desc }) : null,
      ]),
      sel,
    ]);
  }

  function accountTab(ctx) {
    const user = ctx.data.user;
    const nameInput = el('input', { value: user.displayName || user.accountName, maxlength: '32' });
    const colors = ['#66c0f4', '#4c6b22', '#beee11', '#f0a04b', '#c94f4f', '#8f6bd6', '#3f9e8f', '#d47bad'];
    let chosen = user.avatarColor || '#66c0f4';
    const swatches = el('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
      colors.map((c) => el('button', {
        style: {
          width: '26px', height: '26px', borderRadius: '4px', border: c === chosen ? '2px solid #fff' : '2px solid transparent',
          background: c,
        },
        onClick: (e) => {
          chosen = c;
          swatches.querySelectorAll('button').forEach((b) => b.style.border = '2px solid transparent');
          e.currentTarget.style.border = '2px solid #fff';
        },
      })));

    const oldPw = el('input', { type: 'password', placeholder: 'Current password' });
    const newPw = el('input', { type: 'password', placeholder: 'New password' });
    const confPw = el('input', { type: 'password', placeholder: 'Confirm new password' });

    return el('div', {}, [
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'Profile' }),
        el('div', { class: 'row', style: { gap: '18px', marginBottom: '18px' } }, [
          avatar({ displayName: nameInput.value, avatarColor: chosen }, 72),
          el('div', { class: 'grow' }, [
            el('div', { class: 'lbl', style: { fontWeight: 600, color: 'var(--white)' }, text: user.accountName }),
            el('div', { class: 'desc', text: 'SteamID64: ' + (user.steamId || '—') }),
            el('div', { class: 'desc', text: 'Member since ' + (user.createdAt || '—') }),
          ]),
        ]),
        el('div', { class: 'field' }, [el('label', { text: 'Profile name' }), nameInput]),
        el('div', { class: 'field' }, [el('label', { text: 'Avatar colour' }), swatches]),
        el('button', {
          class: 'btn primary',
          onClick: async () => {
            const res = await SteamBridge.call('updateProfile', { displayName: nameInput.value, avatarColor: chosen });
            if (res.ok) { toast('Profile updated', 'success'); ctx.onProfileUpdated(res.user); }
            else toast(res.error, 'error');
          },
          text: 'Save profile',
        }),
      ]),
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'Change password' }),
        el('div', { class: 'field' }, [oldPw]),
        el('div', { class: 'field' }, [newPw]),
        el('div', { class: 'field' }, [confPw]),
        el('div', { class: 'hint', style: { marginTop: '-8px', marginBottom: '14px', color: 'var(--text-muted)', fontSize: '11.5px' },
          text: 'At least 8 characters, must contain letters and numbers.' }),
        el('button', {
          class: 'btn primary',
          onClick: async () => {
            if (newPw.value !== confPw.value) { toast('Passwords do not match', 'error'); return; }
            const res = await SteamBridge.call('changePassword', {
              oldPassword: oldPw.value, newPassword: newPw.value, confirmPassword: confPw.value,
            });
            if (res.ok) { toast('Password changed', 'success'); oldPw.value = newPw.value = confPw.value = ''; }
            else toast(res.error, 'error');
          },
          text: 'Change password',
        }),
      ]),
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'Wallet' }),
        el('div', { class: 'setting-row' }, [
          el('div', {}, [
            el('div', { class: 'lbl', text: 'Steam Wallet balance' }),
            el('div', { class: 'desc', text: 'Used for purchases in the store' }),
          ]),
          el('div', { style: { color: 'var(--green-bright)', fontWeight: 700 }, text: money(ctx.data.walletCents) }),
        ]),
      ]),
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'Session' }),
        el('div', { class: 'setting-row' }, [
          el('div', {}, [
            el('div', { class: 'lbl', text: 'Sign out of this PC' }),
            el('div', { class: 'desc', text: 'Your library and wallet stay saved on this computer.' }),
          ]),
          el('button', { class: 'btn danger', text: 'Sign out', onClick: () => ctx.logout() }),
        ]),
      ]),
    ]);
  }

  function downloadsTab(ctx) {
    const s = ctx.data.settings;
    const save = () => {
      SteamBridge.call('saveSettings', { settings: ctx.data.settings }).then((res) => {
        if (res.ok) { ctx.data.settings = res.settings; toast('Settings saved', 'success'); }
      });
    };
    return el('div', {}, [
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'Downloads' }),
        switchRow('Allow downloads during gameplay', 'Keep downloads running while you play',
          s.downloadInBackground, (v) => { s.downloadInBackground = v; save(); }),
        switchRow('Enable Steam Cloud', 'Sync saves, settings and achievements',
          s.enableCloud, (v) => { s.enableCloud = v; save(); }),
        selectRow('Download region', 'Affects content server selection', [
          ['Belarus', 'Belarus'], ['Poland', 'Poland'], ['Germany', 'Germany'], ['Russia', 'Russia'],
          ['Netherlands', 'Netherlands'], ['United States', 'United States'],
        ], s.downloadRegion, (v) => { s.downloadRegion = v; save(); }),
        selectRow('Download rate limit', 'Throttle the download speed', [
          ['0', 'Unlimited'], ['10', '10 Mbps'], ['25', '25 Mbps'], ['50', '50 Mbps'],
        ], String(s.downloadLimitMbps), (v) => { s.downloadLimitMbps = +v; save(); }),
      ]),
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'Library' }),
        switchRow('Show offline friends', 'Display friends who are offline',
          s.showOffline, (v) => { s.showOffline = v; save(); }),
        selectRow('Client language', 'Interface language', [['english', 'English']],
          s.language, (v) => { s.language = v; save(); }),
      ]),
    ]);
  }

  function interfaceTab(ctx) {
    return el('div', {}, [
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'Interface' }),
        switchRow('Run Steam on startup', 'Not supported in this build', false, () => {}),
        switchRow('Enable animated avatars', 'Show animated profile pictures', true, () => {}),
        switchRow('Show Steam notifications', 'Toasts in the lower-right corner', true, () => {}),
      ]),
      el('div', { class: 'settings-block' }, [
        el('h3', { text: 'About' }),
        el('div', { class: 'setting-row' }, [
          el('div', {}, [
            el('div', { class: 'lbl', text: 'Client version' }),
            el('div', { class: 'desc', text: 'Built with C++17 · Win32 · WebView2 (Chromium)' }),
          ]),
          el('div', { class: 'small', text: ctx.data.clientVersion || '—' }),
        ]),
        el('div', { class: 'setting-row' }, [
          el('div', {}, [el('div', { class: 'lbl', text: 'Current user' })]),
          el('div', { class: 'small', text: (ctx.data.user && (ctx.data.user.displayName || ctx.data.user.accountName)) || '—' }),
        ]),
      ]),
    ]);
  }

  function renderSettings(ctx) {
    const tabs = [['account', 'Account'], ['downloads', 'Downloads'], ['interface', 'Interface']];
    const body = tabState.tab === 'account' ? accountTab(ctx)
      : tabState.tab === 'downloads' ? downloadsTab(ctx) : interfaceTab(ctx);
    return el('div', { class: 'page' }, [
      el('div', { class: 'settings-layout' }, [
        el('h1', { text: 'Settings' }),
        el('div', { class: 'tabs' }, tabs.map(([k, label]) =>
          el('button', {
            class: tabState.tab === k ? 'active' : '',
            onClick: () => { tabState.tab = k; ctx.refresh(); },
            text: label,
          }))),
        body,
      ]),
    ]);
  }

  window.SettingsScreen = { renderSettings };
})();
