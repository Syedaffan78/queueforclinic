(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var slug = (location.pathname.match(/^\/login\/([^/?#]+)\/?$/) || [])[1] || '';
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var busy = false;
  // Return to the page that sent us here (401 / middleware), app paths only.
  var callbackUrl = new URLSearchParams(location.search).get('callbackUrl') || '';
  if (!/^\/(app|superadmin)(\/|\?|$)/.test(callbackUrl) || callbackUrl.indexOf('//') === 0) callbackUrl = '';

  var el = {
    form: $('login-form'), email: $('login-email'), password: $('login-password'),
    toggle: $('pw-toggle'), eyeOn: $('eye-on'), eyeOff: $('eye-off'),
    submit: $('submit'), submitLabel: $('submit-label'), error: $('error'),
    title: $('title'), subtitle: $('subtitle'), mascot: $('mascot-wrap'), hint: $('clinic-email-hint'),
    clinicLogo: $('clinic-logo'), signinView: $('signin-view'), forgotView: $('forgot-view'),
    forgotBtn: $('forgot'), backBtn: $('back-to-signin'), forgotEmail: $('forgot-email'),
    sendCode: $('send-code'), resetFields: $('reset-fields'), resetCode: $('reset-code'),
    resetPassword: $('reset-password'), doReset: $('do-reset'),
    resetToggle: $('reset-pw-toggle'), resetEyeOn: $('reset-eye-on'), resetEyeOff: $('reset-eye-off'),
    forgotStatus: $('forgot-status'), forgotError: $('forgot-error'),
    overlay: $('overlay'), overlayName: $('overlay-name'), overlayLogo: $('overlay-logo')
  };

  function showError(message) {
    if (!message) { el.error.hidden = true; el.error.textContent = ''; return; }
    el.error.textContent = message;
    el.error.hidden = false;
  }

  function setBusy(on) {
    busy = on;
    el.submit.disabled = on;
    el.submit.dataset.loading = on ? 'true' : 'false';
    el.submitLabel.textContent = on ? 'Signing in…' : 'Continue';
  }

  function validEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim()); }

  // Clinic-specific sign-in: /login/<slug> shows the clinic's name and logo.
  if (slug) {
    el.title.textContent = 'Reception Desk Login';
    el.subtitle.textContent = 'Sign in to your hospital Reception Desk';
    el.hint.hidden = false;
    el.email.setAttribute('autocomplete', 'off');
    el.email.setAttribute('name', 'clinic-gmail');
    el.password.setAttribute('autocomplete', 'off');
    el.password.setAttribute('name', 'clinic-password');
    fetch('/api/public/clinics?q=' + encodeURIComponent(slug), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (body) {
        var clinic = (body.clinics || []).filter(function (c) { return c.slug === slug; })[0];
        if (!clinic) return;
        el.title.textContent = clinic.name + ' Reception Desk Login';
        el.subtitle.textContent = 'Sign in to ' + clinic.name + ' Reception Desk';
        document.title = clinic.name + ' · Sign In';
        el.overlayName.textContent = clinic.name + ' Reception Desk';
        if (clinic.logoUrl) {
          el.clinicLogo.src = clinic.logoUrl;
          el.clinicLogo.alt = clinic.name;
          el.clinicLogo.hidden = false;
          el.mascot.hidden = true;
          el.overlayLogo.src = clinic.logoUrl;
          el.overlayLogo.alt = clinic.name;
          el.overlayLogo.hidden = false;
        }
      })
      .catch(function () { /* the generic sign-in still works */ });
  }

  el.toggle.addEventListener('click', function () {
    var show = el.password.type === 'password';
    el.password.type = show ? 'text' : 'password';
    el.eyeOn.hidden = show;
    el.eyeOff.hidden = !show;
    el.toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  if (el.resetToggle) {
    el.resetToggle.addEventListener('click', function () {
      var show = el.resetPassword.type === 'password';
      el.resetPassword.type = show ? 'text' : 'password';
      el.resetEyeOn.hidden = show;
      el.resetEyeOff.hidden = !show;
      el.resetToggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    });
  }

  el.form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (busy) return;
    showError('');

    var email = el.email.value.trim().toLowerCase();
    if (!validEmail(email)) { showError('Enter a valid hospital staff email address.'); return; }
    if (el.password.value.length < 8) { showError('Password must be at least 8 characters.'); return; }

    setBusy(true);
    fetch('/api/auth/csrf', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (csrf) {
        return fetch('/api/auth/callback/credentials', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Auth-Return-Redirect': '1' },
          body: new URLSearchParams({
            email: email,
            password: el.password.value,
            csrfToken: csrf.csrfToken,
            callbackUrl: callbackUrl ? location.origin + callbackUrl : location.href
          }).toString()
        });
      })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var url = String((data && data.url) || '');
        if (url.indexOf('error=') !== -1 || url.indexOf('/api/auth/error') !== -1) {
          setBusy(false);
          showError(url.indexOf('error=Configuration') !== -1
            ? 'Server connection error. Ensure database is reachable.'
            : 'Invalid email or password.');
          return;
        }
        el.submitLabel.textContent = 'Opening workspace…';
        return fetch('/api/permissions/me', { headers: { Accept: 'application/json' } })
          .then(function (r) { return r.json().catch(function () { return null; }); })
          .catch(function () { return null; })
          .then(function (me) {
            var isSuper = me && me.user && me.user.role === 'SUPER_ADMIN';
            var target = callbackUrl && (isSuper ? callbackUrl.indexOf('/superadmin') === 0 : callbackUrl.indexOf('/app') === 0)
              ? callbackUrl
              : isSuper ? '/superadmin' : '/app/dashboard';
            el.overlay.hidden = false;
            window.setTimeout(function () { window.location.replace(target); }, reduced ? 0 : 420);
          });
      })
      .catch(function () {
        setBusy(false);
        showError('Unable to sign in right now. Please try again.');
      });
  });

  // Forgot password: same two steps as the in-app form, same API.
  var savedTitle = el.title.textContent;
  var savedSubtitle = el.subtitle.textContent;
  function showForgot(on) {
    showError('');
    if (on) {
      savedTitle = el.title.textContent;
      savedSubtitle = el.subtitle.textContent;
      el.title.textContent = 'Reset your password';
      el.subtitle.textContent = 'We will send a 6-digit code to your email';
    } else {
      el.title.textContent = savedTitle;
      el.subtitle.textContent = savedSubtitle;
      forgotMessage(el.forgotError, '');
      forgotMessage(el.forgotStatus, '');
    }
    el.signinView.hidden = on;
    el.forgotView.hidden = !on;
    if (on) { el.forgotEmail.value = el.email.value.trim(); syncSend(); el.forgotEmail.focus(); }
  }
  function syncSend() { el.sendCode.disabled = busy || el.forgotEmail.value.indexOf('@') === -1; }
  function syncReset() { el.doReset.disabled = busy || el.resetCode.value.length !== 6 || el.resetPassword.value.length < 8; }
  function forgotMessage(node, text) {
    node.textContent = text || '';
    node.hidden = !text;
  }

  el.forgotBtn.addEventListener('click', function () { showForgot(true); });
  el.backBtn.addEventListener('click', function () { showForgot(false); });
  el.forgotEmail.addEventListener('input', syncSend);
  el.resetCode.addEventListener('input', function () { el.resetCode.value = el.resetCode.value.replace(/\D/g, '').slice(0, 6); syncReset(); });
  el.resetPassword.addEventListener('input', syncReset);

  function postCode(payload) {
    return fetch('/api/auth/password-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) throw new Error((data && data.error) || 'Something went wrong. Try again.');
        return data;
      });
    });
  }

  el.sendCode.addEventListener('click', function () {
    if (busy) return;
    busy = true; syncSend();
    forgotMessage(el.forgotError, ''); forgotMessage(el.forgotStatus, '');
    var label = el.sendCode.textContent;
    el.sendCode.textContent = 'Sending code…';
    postCode({ action: 'request', email: el.forgotEmail.value.trim().toLowerCase() })
      .then(function (data) {
        el.resetFields.hidden = false;
        el.sendCode.textContent = 'Send a new code';
        forgotMessage(el.forgotStatus, (data && data.message) || 'Code sent. It expires in 10 minutes.');
        el.resetCode.focus();
      })
      .catch(function (e) {
        el.sendCode.textContent = label;
        forgotMessage(el.forgotError, e.message || 'Could not send code.');
      })
      .then(function () { busy = false; syncSend(); syncReset(); });
  });

  el.doReset.addEventListener('click', function () {
    if (busy) return;
    busy = true; syncReset();
    forgotMessage(el.forgotError, ''); forgotMessage(el.forgotStatus, '');
    el.doReset.textContent = 'Changing…';
    postCode({
      action: 'reset',
      email: el.forgotEmail.value.trim().toLowerCase(),
      code: el.resetCode.value.trim(),
      newPassword: el.resetPassword.value
    })
      .then(function (data) {
        forgotMessage(el.forgotStatus, (data && data.message) || 'Password changed.');
        el.resetCode.value = ''; el.resetPassword.value = '';
        el.resetFields.hidden = true;
        el.sendCode.textContent = 'Send code to my email';
        el.password.focus();
      })
      .catch(function (e) { forgotMessage(el.forgotError, e.message || 'Could not change password.'); })
      .then(function () { busy = false; el.doReset.textContent = 'Change password'; syncSend(); syncReset(); });
  });

  syncSend();
  window.__loginReady = true;
})();
