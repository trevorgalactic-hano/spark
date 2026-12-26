/* ================================================================
   SPARK SIGN-IN WALL · fresh build · Dec 23, 2026 · v2.0.0 uses Firebase Authentication
   Trevor, Dec 23, 2026: "Make a log in wall for the Spark application but restart it fresh."
   Trevor, Dec 23, 2026: "Can you make a sign up for Spark" / "And a database so it rembers the sign ups for login"
   Trevor, Dec 23, 2026: chose Firebase Auth for Spark's sign-up and login database.
   A new sign-in wall for Spark Professional, written from scratch for this upgrade. It does not use the old
   TG-LOGIN-WALL code (age-gate.js): that file stays on disk unchanged in its rules but its redirect is switched off,
   so only this wall decides entry.
   - Spark stays covered until a Firebase Auth session for the dedicated Spark Professional project
     (spark-trevor-galactic) is saved on this device. Otherwise the wall shows its own sign-in form.
   - v2.0.0: sign-in, Create account and Forgot password use Firebase Authentication (Email/Password) through
     Google's official Identity Toolkit REST API. No external script library is loaded. Accounts are stored in
     Firebase, so people can sign in again later from any device.
   - The site's Dec 3 sign-up age guard stays in force: an account is created only after the person confirms they
     are 13 or older (or have a parent or guardian's permission).
   - After sign-in, albums and songs saved on this device can be reopened from the Album panel.
   - Nothing is tracked. The password is sent only to Firebase Authentication over HTTPS.
   - Controls are 44 px or larger. No animation.
   - v2.1.0 (Dec 26, 2026): "Remember me" on the Sign in form. Spark signs in through the Firebase
     Authentication REST API (no SDK is loaded), so the Firebase Auth persistence choice is applied the same
     way the SDK does it: LOCAL keeps the Firebase session in localStorage (stays signed in across browser
     and desktop-app restarts); SESSION keeps it in sessionStorage (closing the browser or app ends it).
     Only the remember-me choice (spark_remember_me) and, when checked, the email (spark_remembered_email)
     are kept. The password is never written to localStorage or sessionStorage.
   ================================================================ */
(function () {
  'use strict';
  if (window.sparkSignInWallFresh) return;
  var W = window.sparkSignInWallFresh = { version: '2.1.0', date: 'Dec 26, 2026', state: 'checking', provider: 'firebase' };
  var FB_KEY = 'AIzaSyBnchkq3cqneDmfQySIbAkTwOjYgs7Wqoo';
  var FB_PROJECT = 'spark-trevor-galactic';
  var IDT = 'https://identitytoolkit.googleapis.com/v1/accounts:';
  var SECURE_TOKEN = 'https://securetoken.googleapis.com/v1/token?key=';
  var SESSION_KEY = 'spark-firebase-auth-session-v1';
  var REMEMBER_KEY = 'spark_remember_me';
  var REMEMBERED_EMAIL_KEY = 'spark_remembered_email';
  /* Firebase Auth persistence names (same meaning as firebase.auth.Auth.Persistence.LOCAL / SESSION). */
  var PERSIST_LOCAL = 'LOCAL';
  var PERSIST_SESSION = 'SESSION';
  var AGE_KEY = 'galaAgeBandV1';
  var PW_MIN = 8;
  var doc = document, html = doc.documentElement;

  var cover = doc.createElement('style');
  cover.id = 'sparkFreshWallCover';
  cover.textContent = 'html.spark-fresh-wall-locked body>*:not(#sparkFreshWall){visibility:hidden!important}' +
    '#sparkFreshWall{visibility:visible!important;position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:16px;background:#07080f;color:#e8e2cc;font-family:Barlow,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}' +
    '#sparkFreshWall *,#sparkFreshWall *::before,#sparkFreshWall *::after{transition:none!important;animation:none!important}' +
    '#sparkFreshWall .sfw-card{width:100%;max-width:420px;max-height:92vh;max-height:92dvh;overflow-y:auto;-webkit-overflow-scrolling:touch;box-sizing:border-box;background:#10131c;border:1px solid #C9A227;border-radius:16px;padding:22px 20px}' +
    '#sparkFreshWall h1{font-size:22px;margin:0 0 6px;color:#FFD968}#sparkFreshWall p{font-size:15px;line-height:1.45;margin:0 0 12px}' +
    '#sparkFreshWall label{display:block;font-size:14px;margin:10px 0 4px}' +
    '#sparkFreshWall input:not([type=checkbox]){display:block;width:100%;box-sizing:border-box;min-height:44px;font-size:16px;padding:0 10px;border-radius:10px;border:1px solid rgba(57,213,232,.6);background:#070b14;color:#fff}' +
    '#sparkFreshWall button{display:block;width:100%;min-height:48px;margin-top:14px;border-radius:10px;border:0;background:#C9A227;color:#0b1026;font-size:16px;font-weight:700;cursor:pointer}' +
    '#sparkFreshWall .sfw-msg{min-height:1.4em;margin-top:10px;color:#ffb4a8}' +
    '#sparkFreshWall .sfw-msg.sfw-ok{color:#9fe8b0}' +
    '#sparkFreshWall a{color:#7deefc;display:inline-block;min-height:44px;line-height:44px}' +
    '#sparkFreshWall .sfw-tabs{display:flex;gap:8px;margin:0 0 14px}' +
    '#sparkFreshWall .sfw-tabs button{flex:1 1 0;width:auto;min-height:44px;margin:0;padding:0 8px;background:transparent;color:#e8e2cc;border:1px solid rgba(201,162,39,.7);font-weight:600}' +
    '#sparkFreshWall .sfw-tabs button[aria-pressed="true"]{background:#C9A227;color:#0b1026;border-color:#FFD968;font-weight:700}' +
    '#sparkFreshWall .sfw-hint{font-size:13px;margin:4px 0 0;color:#bfb89f}' +
    '#sparkFreshWall label.sfw-check{display:flex;align-items:center;gap:10px;min-height:44px;margin:12px 0 0;padding:6px 4px;font-size:14px;line-height:1.35;cursor:pointer;box-sizing:border-box}' +
    '#sparkFreshWall .sfw-check input[type=checkbox]{flex:0 0 auto;width:44px;height:44px;min-width:44px;min-height:44px;margin:0;accent-color:#C9A227}' +
    '#sparkFreshWall button.sfw-secondary{background:transparent;color:#FFD968;border:1px solid #C9A227}' +
    '#sparkFreshWall button.sfw-link{background:transparent;border:0;color:#7deefc;font-weight:500;text-align:left;min-height:44px;margin-top:6px;padding:0;width:auto;text-decoration:underline}' +
    '#sparkFreshWall :focus-visible{outline:3px solid #7deefc;outline-offset:2px}';
  (doc.head || html).appendChild(cover);
  html.classList.add('spark-fresh-wall-locked');

  /* ---------- Remember me (preference + email only; never the password) ---------- */
  function rememberMe() {
    var v = null;
    try { v = localStorage.getItem(REMEMBER_KEY); } catch (e) { v = null; }
    return v === null ? true : v !== 'false';
  }
  function setRememberMe(on) {
    try { localStorage.setItem(REMEMBER_KEY, on ? 'true' : 'false'); } catch (e) {}
    if (!on) { try { localStorage.removeItem(REMEMBERED_EMAIL_KEY); } catch (e) {} }
  }
  function rememberedEmail() {
    if (!rememberMe()) return '';
    try { return localStorage.getItem(REMEMBERED_EMAIL_KEY) || ''; } catch (e) { return ''; }
  }
  function saveRememberedEmail(email) {
    try {
      if (rememberMe() && email) localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
      else localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    } catch (e) {}
  }
  /* Firebase Auth setPersistence equivalent: chosen before each sign-in / account creation. */
  var persistence = rememberMe() ? PERSIST_LOCAL : PERSIST_SESSION;
  function setPersistence(mode) {
    persistence = mode === PERSIST_SESSION ? PERSIST_SESSION : PERSIST_LOCAL;
    W.persistence = persistence;
    return Promise.resolve(persistence);
  }
  function applyRememberPersistence() {
    return setPersistence(rememberMe() ? PERSIST_LOCAL : PERSIST_SESSION);
  }
  W.persistence = persistence;
  W.setPersistence = setPersistence;
  W.Auth = { Persistence: { LOCAL: PERSIST_LOCAL, SESSION: PERSIST_SESSION } };
  W.rememberMe = rememberMe;

  /* ---------- Session (stored only on this device) ---------- */
  function parseSession(raw) {
    if (!raw) return null;
    var s = null; try { s = JSON.parse(raw); } catch (e) { return null; }
    return s && s.idToken && s.refreshToken ? s : null;
  }
  function readSession() {
    var s = null;
    try { s = parseSession(sessionStorage.getItem(SESSION_KEY)); } catch (e) { s = null; }
    if (s) { s.__store = PERSIST_SESSION; return s; }
    try { s = parseSession(localStorage.getItem(SESSION_KEY)); } catch (e) { s = null; }
    if (s) { s.__store = PERSIST_LOCAL; return s; }
    return null;
  }
  function saveSession(s, store) {
    store = store || persistence;
    var clean = {};
    for (var k in s) { if (k !== '__store' && Object.prototype.hasOwnProperty.call(s, k)) clean[k] = s[k]; }
    var raw = JSON.stringify(clean);
    try {
      if (store === PERSIST_SESSION) {
        sessionStorage.setItem(SESSION_KEY, raw);
        localStorage.removeItem(SESSION_KEY);
      } else {
        localStorage.setItem(SESSION_KEY, raw);
        sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (e) {}
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e) {}
  }
  function unexpired(s) { return !!(s && typeof s.expiresAt === 'number' && s.expiresAt > Date.now() + 60000); }
  function sessionFrom(r, prev) {
    prev = prev || {};
    return {
      idToken: r.idToken || r.id_token,
      refreshToken: r.refreshToken || r.refresh_token || prev.refreshToken,
      expiresAt: Date.now() + (parseInt(r.expiresIn || r.expires_in, 10) || 3600) * 1000,
      email: r.email || prev.email || '',
      displayName: r.displayName || prev.displayName || '',
      localId: r.localId || r.user_id || prev.localId || ''
    };
  }

  /* ---------- Firebase Authentication REST ---------- */
  function post(url, body, form) {
    var opts = { method: 'POST', headers: {}, body: form ? body : JSON.stringify(body) };
    opts.headers['Content-Type'] = form ? 'application/x-www-form-urlencoded' : 'application/json';
    return fetch(url, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (!res.ok || (j && j.error)) {
          var e = new Error((j && j.error && j.error.message) || ('HTTP ' + res.status));
          e.code = String((j && j.error && j.error.message) || '');
          e.status = res.status;
          throw e;
        }
        return j;
      });
    }, function () { var e = new Error('NETWORK'); e.code = 'NETWORK'; throw e; });
  }
  function fb(method, body) { return post(IDT + method + '?key=' + FB_KEY, body, false); }
  function refresh(s) {
    return post(SECURE_TOKEN + FB_KEY, 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken), true).then(function (r) {
      var ns = sessionFrom(r, s); saveSession(ns, s.__store || persistence); return ns;
    });
  }
  function friendly(err, fallback) {
    var c = String((err && (err.code || err.message)) || '');
    if (/^NETWORK/.test(c)) return 'Spark could not reach the account service. Check your connection and try again.';
    if (/EMAIL_EXISTS/.test(c)) return 'An account with that email already exists. Switch to Sign in to log in.';
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL_PASSWORD/.test(c)) return 'That email or password did not match. Check them and try again.';
    if (/INVALID_EMAIL|MISSING_EMAIL/.test(c)) return 'That email address does not look right. Check it and try again.';
    if (/MISSING_PASSWORD/.test(c)) return 'Enter your password.';
    if (/WEAK_PASSWORD/.test(c)) return 'Your password is too short. Use at least ' + PW_MIN + ' characters.';
    if (/TOO_MANY_ATTEMPTS_TRY_LATER/.test(c)) return 'Too many attempts right now. Please wait a few minutes and try again.';
    if (/USER_DISABLED/.test(c)) return 'This account has been disabled.';
    if (/OPERATION_NOT_ALLOWED|ADMIN_ONLY_OPERATION|PASSWORD_LOGIN_DISABLED/.test(c)) return 'Email and password accounts are not available right now. Please try again later.';
    if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|INVALID_ID_TOKEN/.test(c)) return 'Your session has ended. Please sign in again.';
    if (/API_KEY|PROJECT_NOT_FOUND|CONFIGURATION_NOT_FOUND/.test(c)) return 'The account service is not set up correctly. Please try again later.';
    return fallback || 'Something went wrong. Please try again.';
  }
  function invalidToken(err) { return /TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED|INVALID_ID_TOKEN|INVALID_GRANT/.test(String((err && err.code) || '')); }

  /* ---------- Wall UI ---------- */
  var root = null;
  var lastEmail = '';
  function unlock() {
    W.state = 'open';
    html.classList.remove('spark-fresh-wall-locked');
    doc.removeEventListener('keydown', trapKey, true);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
  }
  function lock() {
    html.classList.add('spark-fresh-wall-locked');
    show('signin');
  }
  function focusables() {
    if (!root) return [];
    return Array.prototype.slice.call(root.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(function (n) { return n.offsetParent !== null; });
  }
  function trapKey(e) {
    if (!root || W.state === 'open') return;
    if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'Tab') {
      var list = focusables();
      if (!list.length) { e.preventDefault(); return; }
      var first = list[0], last = list[list.length - 1], active = doc.activeElement;
      if (e.shiftKey) {
        if (!root.contains(active) || active === first) { e.preventDefault(); last.focus(); }
      } else {
        if (!root.contains(active) || active === last) { e.preventDefault(); first.focus(); }
      }
    }
  }
  function el(tag, attrs, text) { var e = doc.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }

  function tabs(card, active) {
    var t = el('div', { class: 'sfw-tabs', role: 'group', 'aria-label': 'Sign in or create an account' });
    var a = el('button', { type: 'button', id: 'sfwTabIn', 'aria-pressed': active === 'signin' ? 'true' : 'false' }, 'Sign in');
    var b = el('button', { type: 'button', id: 'sfwTabUp', 'aria-pressed': active === 'signup' ? 'true' : 'false' }, 'Create account');
    a.addEventListener('click', function () { if (active !== 'signin') show('signin'); });
    b.addEventListener('click', function () { if (active !== 'signup') show('signup'); });
    t.appendChild(a); t.appendChild(b); card.appendChild(t);
  }

  /* mode: 'signin' | 'signup' | 'reset'. opts: { email, focus } */
  function show(mode, text, opts) {
    opts = opts || {};
    W.state = mode;
    html.classList.add('spark-fresh-wall-locked');
    if (!root) { root = el('div', { id: 'sparkFreshWall', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sfwTitle' }); (doc.body || html).appendChild(root); }
    root.innerHTML = '';
    var card = el('div', { class: 'sfw-card' }); root.appendChild(card);
    if (mode === 'signup') {
      tabs(card, 'signup');
      card.appendChild(el('h1', { id: 'sfwTitle' }, 'Create your Spark account'));
      card.appendChild(el('p', null, 'Create a free Spark account to open Spark Professional. Your account is saved securely, so you can sign in again later from any device.'));
      var g = el('form', { id: 'sfwUpForm', novalidate: 'novalidate' }); card.appendChild(g);
      g.appendChild(el('label', { for: 'sfwName' }, 'Artist / display name (optional)'));
      var nm = el('input', { id: 'sfwName', type: 'text', autocomplete: 'nickname', maxlength: '80' }); g.appendChild(nm);
      g.appendChild(el('label', { for: 'sfwUpEmail' }, 'Email'));
      var ue = el('input', { id: 'sfwUpEmail', type: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false' }); g.appendChild(ue);
      if (opts.email || lastEmail) ue.value = opts.email || lastEmail;
      g.appendChild(el('label', { for: 'sfwUpPass' }, 'Password'));
      var up = el('input', { id: 'sfwUpPass', type: 'password', autocomplete: 'new-password', 'aria-describedby': 'sfwPwHint' }); g.appendChild(up);
      g.appendChild(el('p', { class: 'sfw-hint', id: 'sfwPwHint' }, 'Use at least ' + PW_MIN + ' characters.'));
      g.appendChild(el('label', { for: 'sfwUpPass2' }, 'Confirm password'));
      var up2 = el('input', { id: 'sfwUpPass2', type: 'password', autocomplete: 'new-password' }); g.appendChild(up2);
      var lab = el('label', { class: 'sfw-check', for: 'sfwAge' });
      var age = el('input', { id: 'sfwAge', type: 'checkbox' }); lab.appendChild(age);
      lab.appendChild(el('span', null, 'I am 13 or older, or have a parent or guardian\u2019s permission to create an account'));
      g.appendChild(lab);
      var cb = el('button', { type: 'submit', id: 'sfwCreate' }, 'Create account'); g.appendChild(cb);
      g.addEventListener('submit', function (e) { e.preventDefault(); signUp(nm.value, ue.value, up.value, up2.value, age.checked, cb); });
    } else if (mode === 'reset') {
      card.appendChild(el('h1', { id: 'sfwTitle' }, 'Reset your password'));
      card.appendChild(el('p', null, 'Enter the email for your Spark account and we will send you a link to choose a new password.'));
      var rf = el('form', { id: 'sfwResetForm', novalidate: 'novalidate' }); card.appendChild(rf);
      rf.appendChild(el('label', { for: 'sfwResetEmail' }, 'Email'));
      var re = el('input', { id: 'sfwResetEmail', type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false' }); rf.appendChild(re);
      if (opts.email || lastEmail) re.value = opts.email || lastEmail;
      var rb = el('button', { type: 'submit', id: 'sfwResetSend' }, 'Send reset link'); rf.appendChild(rb);
      rf.addEventListener('submit', function (e) { e.preventDefault(); resetPassword(re.value, rb); });
      var back = el('button', { type: 'button', id: 'sfwResetBack', class: 'sfw-secondary' }, 'Back to Sign in'); card.appendChild(back);
      back.addEventListener('click', function () { show('signin', '', { email: re.value || lastEmail }); });
    } else {
      tabs(card, 'signin');
      card.appendChild(el('h1', { id: 'sfwTitle' }, 'Sign in to Spark Professional'));
      card.appendChild(el('p', null, 'Spark Professional opens after you sign in with your Spark account. Your albums and songs are saved on this device and can be reopened here after you sign in.'));
      var f = el('form', { id: 'sfwForm', novalidate: 'novalidate' }); card.appendChild(f);
      f.appendChild(el('label', { for: 'sfwEmail' }, 'Email'));
      var em = el('input', { id: 'sfwEmail', type: 'email', name: 'email', autocomplete: 'email', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false' }); f.appendChild(em);
      if (opts.email || lastEmail) em.value = opts.email || lastEmail;
      else if (rememberedEmail()) em.value = rememberedEmail();
      f.appendChild(el('label', { for: 'sfwPass' }, 'Password'));
      var pw = el('input', { id: 'sfwPass', type: 'password', name: 'password', autocomplete: 'current-password' }); f.appendChild(pw);
      var remLab = el('label', { class: 'sfw-check sfw-remember', for: 'sfwRemember' });
      var rem = el('input', { id: 'sfwRemember', type: 'checkbox', name: 'remember', 'aria-describedby': 'sfwRememberHint' });
      if (rememberMe()) rem.checked = true;
      remLab.appendChild(rem);
      var remText = el('span', null, 'Remember me');
      remText.appendChild(el('span', { class: 'sfw-hint', id: 'sfwRememberHint', style: 'display:block;margin:0' }, 'Stay signed in on this device'));
      remLab.appendChild(remText);
      f.appendChild(remLab);
      rem.addEventListener('change', function () {
        setRememberMe(rem.checked);
        applyRememberPersistence();
      });
      var go = el('button', { type: 'submit', id: 'sfwGo' }, 'Sign in'); f.appendChild(go);
      f.addEventListener('submit', function (e) { e.preventDefault(); signIn(em.value, pw.value, go); });
      var fp = el('button', { type: 'button', id: 'sfwForgot', class: 'sfw-link' }, 'Forgot password?'); card.appendChild(fp);
      fp.addEventListener('click', function () { lastEmail = em.value || lastEmail; show('reset', '', { email: em.value }); });
      em.addEventListener('input', function () { lastEmail = em.value; });
    }
    var m = el('p', { class: 'sfw-msg', id: 'sfwMsg', role: 'status', 'aria-live': 'polite' }, text || ''); card.appendChild(m);
    doc.removeEventListener('keydown', trapKey, true);
    doc.addEventListener('keydown', trapKey, true);
    var first = (opts.focus && doc.getElementById(opts.focus)) || focusables()[0];
    if (first) { try { first.focus(); } catch (e) {} }
  }
  function msg(t, good) { var m = doc.getElementById('sfwMsg'); if (m) { m.textContent = t || ''; m.className = 'sfw-msg' + (good ? ' sfw-ok' : ''); } }

  /* ---------- Sign in ---------- */
  function signIn(email, pw, btn) {
    email = String(email || '').trim();
    if (!email || !pw) { msg('Enter your email and password.'); return; }
    lastEmail = email;
    var remBox = doc.getElementById('sfwRemember');
    if (remBox) setRememberMe(remBox.checked);
    btn.disabled = true; msg('Signing in\u2026');
    applyRememberPersistence().then(function () {
      return fb('signInWithPassword', { email: email, password: String(pw), returnSecureToken: true });
    }).then(function (r) {
      btn.disabled = false;
      if (!r.idToken || !r.refreshToken) { msg('Sign-in failed. Check your email and password.'); return; }
      saveRememberedEmail(email);
      saveSession(sessionFrom(r), persistence);
      unlock();
    }, function (err) { btn.disabled = false; msg(friendly(err, 'Sign-in failed. Check your email and password.')); });
  }

  /* ---------- Forgot password ---------- */
  function resetPassword(email, btn) {
    email = String(email || '').trim();
    if (!email) { msg('Enter your email address.'); return; }
    if (!validEmail(email)) { msg('That email address does not look right. Check it and try again.'); return; }
    lastEmail = email;
    btn.disabled = true; msg('Sending\u2026');
    fb('sendOobCode', { requestType: 'PASSWORD_RESET', email: email }).then(function () {
      btn.disabled = false;
      msg('If an account exists for ' + email + ', a password reset email is on its way. Check your inbox and spam folder.', true);
    }, function (err) {
      btn.disabled = false;
      if (/EMAIL_NOT_FOUND/.test(String(err.code || ''))) { msg('If an account exists for ' + email + ', a password reset email is on its way. Check your inbox and spam folder.', true); return; }
      msg(friendly(err, 'The reset email could not be sent. Please try again.'));
    });
  }

  /* ---------- Create account ---------- */
  function ageBand() { try { return sessionStorage.getItem(AGE_KEY); } catch (e) { return null; } }
  function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s); }
  function signUp(name, email, pw, pw2, ageOk, btn) {
    name = String(name || '').trim();
    email = String(email || '').trim();
    pw = String(pw || ''); pw2 = String(pw2 || '');
    if (ageBand() === 'u13') { msg('New accounts are not available for this visit.'); return; }
    if (!email) { msg('Enter your email address.'); return; }
    if (!validEmail(email)) { msg('That email address does not look right. Check it and try again.'); return; }
    if (!pw) { msg('Choose a password.'); return; }
    if (pw.length < PW_MIN) { msg('Your password is too short. Use at least ' + PW_MIN + ' characters.'); return; }
    if (pw !== pw2) { msg('The two passwords do not match. Type the same password in both boxes.'); return; }
    if (!ageOk) { msg('Please tick the box to confirm you are 13 or older, or have a parent or guardian\u2019s permission.'); return; }
    lastEmail = email;
    /* The site's Dec 3 sign-up guard: the checkbox above is the 13-or-older answer.
       Only the age band is kept, for this tab only, and no birth date. */
    try { if (ageBand() !== '18plus') sessionStorage.setItem(AGE_KEY, '13to17'); } catch (e) {}
    btn.disabled = true; msg('Creating your account\u2026');
    applyRememberPersistence().then(function () {
      return fb('signUp', { email: email, password: pw, returnSecureToken: true });
    }).then(function (r) {
      if (!r.idToken || !r.refreshToken) { btn.disabled = false; msg('The account could not be created. Please try again.'); return; }
      saveRememberedEmail(email);
      var s = sessionFrom(r);
      if (!name) { saveSession(s, persistence); unlock(); return; }
      return fb('update', { idToken: s.idToken, displayName: name, returnSecureToken: true }).then(function (u) {
        s.displayName = u.displayName || name;
        if (u.idToken) { s.idToken = u.idToken; if (u.refreshToken) s.refreshToken = u.refreshToken; }
        saveSession(s, persistence); unlock();
      }, function () { s.displayName = name; saveSession(s, persistence); unlock(); });
    }, function (err) { btn.disabled = false; msg(friendly(err, 'The account could not be created. Please try again.')); });
  }

  /* ---------- Entry decision ---------- */
  function decide() {
    var s = readSession();
    if (!s) { show('signin'); return; }
    if (unexpired(s)) { unlock(); return; }
    refresh(s).then(function () { unlock(); }, function (err) {
      if (invalidToken(err)) { clearSession(); show('signin', 'Your session has ended. Please sign in again.'); return; }
      /* Offline or the service is briefly unreachable: keep the saved sign-in on this device. */
      unlock();
    });
  }
  function start() {
    if (!doc.body) { doc.addEventListener('DOMContentLoaded', start); return; }
    decide();
  }
  W.signOut = function () { clearSession(); lock(); };
  W.signOutCheck = function () { if (!readSession() && W.state === 'open') location.reload(); };
  W.session = function () { var s = readSession(); return s ? { email: s.email, displayName: s.displayName, localId: s.localId, expiresAt: s.expiresAt } : null; };
  setInterval(function () { if (W.state === 'open' && !readSession()) location.reload(); }, 5000);
  start();
})();
