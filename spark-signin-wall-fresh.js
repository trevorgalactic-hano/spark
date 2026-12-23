/* ================================================================
   SPARK SIGN-IN WALL · fresh build · Dec 23, 2026 · v1.1.0 adds Create account
   Trevor, Dec 23, 2026: "Make a log in wall for the Spark application but restart it fresh."
   Trevor, Dec 23, 2026: "Can you make a sign up for Spark" / "And a database so it rembers the sign ups for login"
   A new sign-in wall for Spark Professional, written from scratch for this upgrade. It does not use the old
   TG-LOGIN-WALL code (age-gate.js): that file stays on disk unchanged in its rules but its redirect is switched off,
   so only this wall decides entry.
   - Spark stays covered until the site's own member session (the Supabase session the sign-in page stores on this
     device) is present and unexpired. Otherwise the wall shows its own sign-in form.
   - Sign-in uses the site's own account service through the self-hosted library (/vendor/supabase-js). Accounts with
     two-step verification enter the 6-digit code here.
   - v1.1.0: a "Create account" tab next to "Sign in". New accounts are created in the same Supabase Auth database,
     so they can sign in again later from any device. The site's Dec 3 sign-up age guard stays in force: an account is
     created only after the person confirms they are 13 or older (or have a parent or guardian's permission).
   - After sign-in, albums and songs saved on this device can be reopened from the Album panel.
   - Nothing is tracked. The password is sent only to the account service, as the sign-in page already does.
   - Controls are 44 px or larger. No animation.
   ================================================================ */
(function () {
  'use strict';
  if (window.sparkSignInWallFresh) return;
  var W = window.sparkSignInWallFresh = { version: '1.1.0', date: 'Dec 23, 2026', state: 'checking' };
  var SB_URL = 'https://ybfqhbbpntfsvzkixrmd.supabase.co';
  var SB_KEY = 'sb_publishable_eql-gimqJiKlIG7jFeb5ew_uw_QuQa1';
  var TOKEN_KEY = 'sb-ybfqhbbpntfsvzkixrmd-auth-token';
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
    '#sparkFreshWall :focus-visible{outline:3px solid #7deefc;outline-offset:2px}';
  (doc.head || html).appendChild(cover);
  html.classList.add('spark-fresh-wall-locked');

  function readSession() {
    var raw = null;
    try { raw = localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
    if (!raw) return null;
    var o = null; try { o = JSON.parse(raw); } catch (e) { return null; }
    var s = o && o.currentSession ? o.currentSession : o;
    if (s && typeof s.length === 'number' && s[0]) s = s[0];
    return s && s.access_token ? s : null;
  }
  function unexpired(s) { return !!(s && typeof s.expires_at === 'number' && s.expires_at * 1000 > Date.now() + 15000); }
  function aalOf(token) {
    try { var p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); var j = JSON.parse(decodeURIComponent(escape(atob(p)))); return j.aal || 'aal1'; } catch (e) { return 'aal1'; }
  }

  var libP = null;
  function lib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
    if (libP) return libP;
    libP = new Promise(function (res, rej) {
      var s = doc.createElement('script'); s.src = '/vendor/supabase-js-2.120.0.min.js';
      s.onload = function () { window.supabase && window.supabase.createClient ? res(window.supabase) : rej(new Error('library missing')); };
      s.onerror = function () { libP = null; rej(new Error('library failed to load')); };
      (doc.head || html).appendChild(s);
    });
    return libP;
  }
  var client = null;
  function sb() { return lib().then(function (l) { if (!client) client = l.createClient(SB_URL, SB_KEY); return client; }); }

  var root = null, mfaFactor = null;
  var lastEmail = '', signupDoneEmail = null;
  function unlock() {
    W.state = 'open';
    html.classList.remove('spark-fresh-wall-locked');
    doc.removeEventListener('keydown', trapKey, true);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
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

  /* mode: 'signin' | 'signup' | 'signupdone' | 'mfa'. opts: { email, focus } */
  function show(mode, text, opts) {
    opts = opts || {};
    W.state = mode;
    if (!root) { root = el('div', { id: 'sparkFreshWall', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sfwTitle' }); (doc.body || html).appendChild(root); }
    root.innerHTML = '';
    var card = el('div', { class: 'sfw-card' }); root.appendChild(card);
    var ok = false;
    if (mode === 'mfa') {
      card.appendChild(el('h1', { id: 'sfwTitle' }, 'Sign in to Spark Professional'));
      card.appendChild(el('p', null, 'Two-step verification is on for this account. Enter the 6-digit code from your authenticator app.'));
      card.appendChild(el('label', { for: 'sfwCode' }, 'Two-step code'));
      var code = el('input', { id: 'sfwCode', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '8' }); card.appendChild(code);
      var vb = el('button', { type: 'button', id: 'sfwVerify' }, 'Verify and open Spark'); card.appendChild(vb);
      vb.addEventListener('click', function () { verify(code.value); });
      code.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); verify(code.value); } });
    } else if (mode === 'signup') {
      tabs(card, 'signup');
      card.appendChild(el('h1', { id: 'sfwTitle' }, 'Create your Spark account'));
      card.appendChild(el('p', null, 'Create a free Trevor Galactic account to open Spark Professional. Your account is saved securely, so you can sign in again later from any device.'));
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
    } else if (mode === 'signupdone') {
      card.appendChild(el('h1', { id: 'sfwTitle' }, 'Check your email'));
      card.appendChild(el('p', null, 'Account created! Check your email for the confirmation link, then sign in here.'));
      var sb2 = el('button', { type: 'button', id: 'sfwToSignIn' }, 'Go to Sign in'); card.appendChild(sb2);
      sb2.addEventListener('click', function () { show('signin', '', { email: signupDoneEmail || lastEmail, focus: 'sfwPass' }); });
      ok = true;
    } else {
      tabs(card, 'signin');
      card.appendChild(el('h1', { id: 'sfwTitle' }, 'Sign in to Spark Professional'));
      card.appendChild(el('p', null, 'Spark Professional opens after you sign in with your Trevor Galactic account. Your albums and songs are saved on this device and can be reopened here after you sign in.'));
      var f = el('form', { id: 'sfwForm', novalidate: 'novalidate' }); card.appendChild(f);
      f.appendChild(el('label', { for: 'sfwEmail' }, 'Email'));
      var em = el('input', { id: 'sfwEmail', type: 'email', autocomplete: 'username' }); f.appendChild(em);
      if (opts.email) em.value = opts.email;
      f.appendChild(el('label', { for: 'sfwPass' }, 'Password'));
      var pw = el('input', { id: 'sfwPass', type: 'password', autocomplete: 'current-password' }); f.appendChild(pw);
      var go = el('button', { type: 'submit', id: 'sfwGo' }, 'Sign in'); f.appendChild(go);
      f.addEventListener('submit', function (e) { e.preventDefault(); signIn(em.value, pw.value, go); });
      var p2 = el('p'); var a = el('a', { href: '/reset.html' }, 'Forgot password?'); p2.appendChild(a); card.appendChild(p2);
      em.addEventListener('input', function () { lastEmail = em.value; });
    }
    var m = el('p', { class: 'sfw-msg' + (ok ? ' sfw-ok' : ''), id: 'sfwMsg', role: 'status', 'aria-live': 'polite' }, text || ''); card.appendChild(m);
    doc.removeEventListener('keydown', trapKey, true);
    doc.addEventListener('keydown', trapKey, true);
    var first = (opts.focus && doc.getElementById(opts.focus)) || focusables()[0];
    if (first) { try { first.focus(); } catch (e) {} }
  }
  function msg(t, good) { var m = doc.getElementById('sfwMsg'); if (m) { m.textContent = t || ''; m.className = 'sfw-msg' + (good ? ' sfw-ok' : ''); } }

  function needsMfa(c) {
    return c.auth.mfa.getAuthenticatorAssuranceLevel().then(function (a) { var d = a && a.data; return !!(d && d.currentLevel === 'aal1' && d.nextLevel === 'aal2'); }, function () { return false; });
  }
  function signIn(email, pw, btn) {
    email = String(email || '').trim();
    if (!email || !pw) { msg('Enter your email and password.'); return; }
    btn.disabled = true; msg('Signing in\u2026');
    sb().then(function (c) {
      return c.auth.signInWithPassword({ email: email, password: pw }).then(function (r) {
        btn.disabled = false;
        if (!r || r.error || !r.data || !r.data.session) { msg((r && r.error && r.error.message) ? r.error.message : 'Sign-in failed. Check your email and password.'); return; }
        return needsMfa(c).then(function (need) { if (need) show('mfa'); else unlock(); });
      });
    }).catch(function () { btn.disabled = false; msg('Sign-in could not reach the account service. Check your connection and try again.'); });
  }
  function verify(code) {
    code = String(code || '').replace(/\s+/g, '');
    if (code.length < 6) { msg('Enter the 6-digit code.'); return; }
    msg('Checking your code\u2026');
    sb().then(function (c) {
      return c.auth.mfa.listFactors().then(function (f) {
        var all = (f && f.data && (f.data.totp || f.data.all)) || [];
        mfaFactor = all.filter(function (x) { return x.status === 'verified'; })[0] || all[0];
        if (!mfaFactor) { msg('No two-step key was found on this account.'); return; }
        return c.auth.mfa.challenge({ factorId: mfaFactor.id }).then(function (ch) {
          if (ch.error) { msg(ch.error.message || 'Could not start the check.'); return; }
          return c.auth.mfa.verify({ factorId: mfaFactor.id, challengeId: ch.data.id, code: code }).then(function (v) {
            if (v && v.error) { msg('That code did not match. Try the current code.'); return; }
            unlock();
          });
        });
      });
    }).catch(function () { msg('The check could not reach the account service.'); });
  }

  /* ---------- Create account (v1.1.0) ---------- */
  function ageBand() { try { return sessionStorage.getItem(AGE_KEY); } catch (e) { return null; } }
  function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s); }
  function friendly(err) {
    var t = String((err && (err.message || err.msg)) || '');
    var code = String((err && err.code) || '');
    if (/already registered|already exists|user_already_exists|email_exists/i.test(t + ' ' + code)) return 'An account with that email already exists. Switch to Sign in to log in.';
    if (/rate limit|too many|over_email_send_rate_limit|over_request_rate_limit/i.test(t + ' ' + code)) return 'Too many attempts right now. Please wait a few minutes and try again.';
    if (/signup.*disabled|signups not allowed|signup_disabled/i.test(t + ' ' + code)) return 'New accounts cannot be created right now. Please try again later.';
    if (/password/i.test(t) && /short|least|weak|characters/i.test(t)) return t;
    if (/invalid.*email|email.*invalid|email_address_invalid/i.test(t + ' ' + code)) return 'That email address does not look right. Check it and try again.';
    return t || 'The account could not be created. Please try again.';
  }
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
    /* The site's Dec 3 sign-up guard (index.html) lets auth.signUp() run only after the 13-or-older answer.
       The checkbox above is that answer; only the age band is kept, for this tab only, and no birth date. */
    try { if (ageBand() !== '18plus') sessionStorage.setItem(AGE_KEY, '13to17'); } catch (e) {}
    btn.disabled = true; msg('Creating your account\u2026');
    sb().then(function (c) {
      return c.auth.signUp({ email: email, password: pw, options: { data: name ? { display_name: name } : {}, emailRedirectTo: location.origin + '/' } }).then(function (r) {
        btn.disabled = false;
        if (!r || r.error) { msg(friendly(r && r.error)); return; }
        var d = r.data || {};
        if (d.session) { return needsMfa(c).then(function (need) { if (need) show('mfa'); else unlock(); }); }
        if (d.user) {
          if (d.user.identities && d.user.identities.length === 0) { msg('An account with that email already exists. Switch to Sign in to log in.'); return; }
          signupDoneEmail = email;
          show('signupdone');
          return;
        }
        msg('The account could not be created. Please try again.');
      });
    }).catch(function () { btn.disabled = false; msg('Creating your account could not reach the account service. Check your connection and try again.'); });
  }

  /* ---------- Entry decision ---------- */
  function callbackInfo() {
    var h = String(location.hash || ''), q = String(location.search || '');
    var all = h + ' ' + q;
    var info = { pending: false, error: '' };
    if (h.indexOf('access_token=') !== -1 || /[?&#]code=/.test(q) || /[?&#]token_hash=/.test(all)) info.pending = true;
    if (/[?&#]error(_code|_description)?=/.test(all)) {
      info.pending = true;
      try {
        var p = new URLSearchParams(h.replace(/^#/, ''));
        var p2 = new URLSearchParams(q.replace(/^\?/, ''));
        info.error = p.get('error_description') || p2.get('error_description') || p.get('error') || p2.get('error') || '';
      } catch (e) {}
    }
    return info;
  }
  function cleanCallbackUrl() {
    try {
      var q = String(location.search || '').replace(/([?&])(code|token_hash|type|error|error_code|error_description)=[^&]*/g, '$1').replace(/[?&]+$/, '').replace(/\?&/, '?');
      if (q === '?') q = '';
      history.replaceState(null, '', location.pathname + q);
    } catch (e) {}
  }
  function afterSession(c, ns) {
    if (!ns) return false;
    return needsMfa(c).then(function (need) { if (need) show('mfa'); else unlock(); return true; });
  }
  function decide() {
    var cb = callbackInfo();
    if (cb.pending) {
      /* Email confirmation link or auth callback: let supabase-js read #access_token= / ?code= and save the session first. */
      return sb().then(function (c) { return c.auth.getSession(); }).then(function (r) {
        var ns = (r && r.data && r.data.session) || readSession();
        if (ns) { cleanCallbackUrl(); return afterSession(c, ns); }
        show('signin', cb.error ? 'That confirmation link did not work (' + cb.error + '). Sign in, or create your account again.' : (cb.error === '' && /error/.test(location.hash + location.search) ? 'That confirmation link did not work. Sign in, or create your account again.' : ''));
      }, function () { show('signin'); });
    }
    var s = readSession();
    if (unexpired(s)) {
      return sb().then(function (c) { return needsMfa(c); }).then(function (need) { if (need) show('mfa'); else unlock(); }, function () { unlock(); });
    }
    if (s && s.refresh_token) {
      return sb().then(function (c) { return c.auth.getSession(); }).then(function (r) {
        var ns = r && r.data && r.data.session;
        if (!ns) { show('signin'); return; }
        return needsMfa(c).then(function (need) { if (need) show('mfa'); else unlock(); });
      }, function () { show('signin'); });
    }
    show('signin');
    return Promise.resolve();
  }
  function start() {
    if (!doc.body) { doc.addEventListener('DOMContentLoaded', start); return; }
    decide();
  }
  W.signOutCheck = function () { if (!unexpired(readSession())) location.reload(); };
  setInterval(function () { if (W.state === 'open' && !readSession()) location.reload(); }, 5000);
  start();
})();
