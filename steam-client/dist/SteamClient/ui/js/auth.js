/* =========================================================================
   Login / Register screens — Steam account flow.
   Registration only asks for an account name and password — exactly like the
   real Steam client — and no third field (email, confirmation) is required.
   ========================================================================= */
(function () {
  'use strict';
  const { el, toast, logoMark } = UI;

  function steamLogoBlock() {
    return el('div', { class: 'steam-logo' }, [
      el('div', { class: 'wordmark' }, [
        logoMark(40),
        el('div', { class: 'text', html: 'STEAM<span>.</span>' }),
      ]),
    ]);
  }

  function alertBox() {
    return el('div', { class: 'auth-alert' });
  }

  function showAlert(box, message, success) {
    box.textContent = message;
    box.className = 'auth-alert show' + (success ? ' success' : '');
  }

  function clearErrors(form) {
    form.querySelectorAll('.field').forEach((f) => {
      f.classList.remove('has-error');
      const input = f.querySelector('input');
      if (input) input.classList.remove('invalid');
      const err = f.querySelector('.error');
      if (err) err.textContent = '';
    });
  }

  function fieldError(form, name, message) {
    const field = form.querySelector('[data-field="' + name + '"]');
    if (!field) return;
    field.classList.add('has-error');
    const input = field.querySelector('input');
    if (input) { input.classList.add('invalid'); input.focus(); }
    const err = field.querySelector('.error');
    if (err) err.textContent = message;
  }

  function field(label, name, type, placeholder, hint) {
    return el('div', { class: 'field', 'data-field': name }, [
      el('label', { text: label }),
      el('input', { type: type, name: name, placeholder: placeholder || '', autocomplete: 'off', spellcheck: 'false' }),
      hint ? el('div', { class: 'hint', text: hint }) : null,
      el('div', { class: 'error' }),
    ]);
  }

  function passwordStrength(input, meter) {
    input.addEventListener('input', () => {
      const v = input.value;
      let score = 0;
      if (v.length >= 8) score++;
      if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
      if (/[0-9]/.test(v)) score++;
      if (/[^A-Za-z0-9]/.test(v) && v.length >= 12) score++;
      meter.className = 'pw-meter s' + score;
    });
  }

  // ---------------------------------------------------------------------
  function renderLogin(ctx) {
    const alert = alertBox();
    const form = el('form', { class: 'auth-form' }, [
      alert,
      field('Sign in with account name', 'accountName', 'text', 'Account name'),
      field('Password', 'password', 'password', 'Password'),
      el('button', { type: 'submit', class: 'btn primary', text: 'Sign in' }),
      el('div', { class: 'steam-guard-note' }, [
        el('b', { text: 'Steam Guard' }),
        el('span', { text: ' — this computer will not need to be verified again. Credentials are checked locally by the C++ account service.' }),
      ]),
      el('div', { class: 'auth-switch' }, [
        'New to Steam? ',
        el('a', { onClick: (e) => { e.preventDefault(); ctx.go('register'); }, text: 'Create a free account' }),
      ]),
    ]);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(form);
      alert.className = 'auth-alert';
      const fd = new FormData(form);
      const params = {
        accountName: String(fd.get('accountName') || '').trim(),
        password: String(fd.get('password') || ''),
      };
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Signing in…';
      const res = await SteamBridge.call('login', params);
      btn.disabled = false;
      btn.textContent = 'Sign in';
      if (!res.ok) {
        if (res.field) fieldError(form, res.field, res.error);
        showAlert(alert, res.error);
        return;
      }
      ctx.onAuthenticated(res);
    });

    const card = el('div', { class: 'auth-card' }, [
      steamLogoBlock(),
      el('h1', { text: 'Sign in to Steam' }),
      el('div', { class: 'subtitle', text: 'Welcome back. Sign in to access your library and store.' }),
      form,
    ]);
    return el('div', { class: 'auth-screen' }, [
      card,
      el('div', { class: 'auth-footer', text: 'Steam client · built with C++ · Chromium UI · © 2026 SteamClone' }),
    ]);
  }

  // ---------------------------------------------------------------------
  function renderRegister(ctx) {
    const alert = alertBox();
    const pwMeter = el('div', { class: 'pw-meter' }, [
      el('span'), el('span'), el('span'), el('span'),
    ]);
    const pwInput = field('Choose your password', 'password', 'password', 'Password', null);
    pwInput.appendChild(pwMeter);
    passwordStrength(pwInput.querySelector('input'), pwMeter);

    const form = el('form', { class: 'auth-form' }, [
      alert,
      field('Choose your account name', 'accountName', 'text', 'e.g. xX_Kofa_Xx',
        'Letters, digits, dots, dashes. This is how friends find you.'),
      pwInput,
      el('button', { type: 'submit', class: 'btn primary', text: 'Create account' }),
      el('div', { class: 'steam-guard-note' }, [
        el('b', { text: 'Steam Subscriber Agreement' }),
        el('span', { text: ' — by creating an account you agree to the account rules. This client stores everything on your PC.' }),
      ]),
      el('div', { class: 'auth-switch' }, [
        'Already have an account? ',
        el('a', { onClick: (e) => { e.preventDefault(); ctx.go('login'); }, text: 'Sign in' }),
      ]),
    ]);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors(form);
      alert.className = 'auth-alert';
      const fd = new FormData(form);
      const params = {
        accountName: String(fd.get('accountName') || '').trim(),
        password: String(fd.get('password') || ''),
      };

      // Fast local validation for instant feedback (C++ validates again).
      const nameRe = /^[A-Za-z][A-Za-z0-9._-]{1,31}$/;
      if (!params.accountName) { fieldError(form, 'accountName', 'Please enter an account name.'); return; }
      if (!nameRe.test(params.accountName)) {
        fieldError(form, 'accountName', 'Account name must start with a letter and be 2–32 characters long.');
        return;
      }
      if (params.password.length < 8) { fieldError(form, 'password', 'Password must be at least 8 characters long.'); return; }
      if (!/[A-Za-z]/.test(params.password) || !/[0-9]/.test(params.password)) {
        fieldError(form, 'password', 'Password must contain both letters and numbers.');
        return;
      }

      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Creating account…';
      const res = await SteamBridge.call('register', params);
      btn.disabled = false;
      btn.textContent = 'Create account';
      if (!res.ok) {
        if (res.field) fieldError(form, res.field, res.error);
        showAlert(alert, res.error);
        return;
      }
      showAlert(alert, 'Account created. Signing you in…', true);
      setTimeout(() => ctx.onAuthenticated(res), 250);
    });

    const card = el('div', { class: 'auth-card', style: { width: '480px' } }, [
      steamLogoBlock(),
      el('h1', { text: 'Create your Steam account' }),
      el('div', { class: 'subtitle', text: 'Join Steam and start building your library in seconds.' }),
      form,
    ]);
    return el('div', { class: 'auth-screen' }, [
      card,
      el('div', { class: 'auth-footer', text: 'Steam client · built with C++ · Chromium UI · © 2026 SteamClone' }),
    ]);
  }

  window.AuthScreens = { renderLogin, renderRegister };
})();
