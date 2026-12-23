/* ================================================================
   SPARK SIGN-IN WALL · fresh build · Dec 23, 2026
   Trevor, Dec 23, 2026: "Make a log in wall for the Spark application but restart it fresh."
   A new sign-in wall for Spark Professional, written from scratch for this upgrade. It does not use the old
   TG-LOGIN-WALL code (age-gate.js): that file stays on disk unchanged in its rules but its redirect is switched off,
   so only this wall decides entry.
   - Spark stays covered until the site's own member session (the Supabase session the sign-in page stores on this
     device) is present and unexpired. Otherwise the wall shows its own sign-in form.
   - Sign-in uses the site's own account service through the self-hosted library (/vendor/supabase-js). Accounts with
     two-step verification enter the 6-digit code here.
   - After sign-in, albums and songs saved on this device can be reopened from the Album panel.
   - Nothing is tracked. The password is sent only to the account service, as the sign-in page already does.
   - Controls are 44 px or larger. No animation.
   ================================================================ */
(function () {
  'use strict';
  if (window.sparkSignInWallFresh) return;
  var W = window.sparkSignInWallFresh = { version: '1.0.0', date: 'Dec 23, 2026', state: 'checking' };
  var SB_URL = 'https://ybfqhbbpntfsvzkixrmd.supabase.co';
  var SB_KEY = 'sb_publishable_eql-gimqJiKlIG7jFeb5ew_uw_QuQa1';
  var TOKEN_KEY = 'sb-ybfqhbbpntfsvzkixrmd-auth-token';
  var doc = document, html = doc.documentElement;

  var cover = doc.createElement('style');
  cover.id = 'sparkFreshWallCover';
  cover.textContent = 'html.spark-fresh-wall-locked body>*:not(#sparkFreshWall){visibility:hidden!important}' +
    '#sparkFreshWall{visibility:visible!important;position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:16px;background:#07080f;color:#e8e2cc;font-family:Barlow,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}' +
    '#sparkFreshWall .sfw-card{width:100%;max-width:420px;background:#10131c;border:1px solid #C9A227;border-radius:16px;padding:22px 20px}' +
    '#sparkFreshWall h1{font-size:22px;margin:0 0 6px;color:#FFD968}#sparkFreshWall p{font-size:15px;line-height:1.45;margin:0 0 12px}' +
    '#sparkFreshWall label{display:block;font-size:14px;margin:10px 0 4px}' +
    '#sparkFreshWall input{display:block;width:100%;box-sizing:border-box;min-height:44px;font-size:16px;padding:0 10px;border-radius:10px;border:1px solid rgba(57,213,232,.6);background:#070b14;color:#fff}' +
    '#sparkFreshWall button{display:block;width:100%;min-height:48px;margin-top:14px;border-radius:10px;border:0;background:#C9A227;color:#0b1026;font-size:16px;font-weight:700;cursor:pointer}' +
    '#sparkFreshWall .sfw-msg{min-height:1.4em;margin-top:10px;color:#ffb4a8}' +
    '#sparkFreshWall a{color:#7deefc;display:inline-block;min-height:44px;line-height:44px}';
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
      s.onerror = function () { rej(new Error('library failed to load')); };
      (doc.head || html).appendChild(s);
    });
    return libP;
  }
  var client = null;
  function sb() { return lib().then(function (l) { if (!client) client = l.createClient(SB_URL, SB_KEY); return client; }); }

  var root = null, mfaFactor = null;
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
  function show(mode, msg) {
    W.state = mode;
    if (!root) { root = el('div', { id: 'sparkFreshWall', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sfwTitle' }); (doc.body || html).appendChild(root); }
    root.innerHTML = '';
    var card = el('div', { class: 'sfw-card' }); root.appendChild(card);
    card.appendChild(el('h1', { id: 'sfwTitle' }, 'Sign in to Spark Professional'));
    if (mode === 'mfa') {
      card.appendChild(el('p', null, 'Two-step verification is on for this account. Enter the 6-digit code from your authenticator app.'));
      card.appendChild(el('label', { for: 'sfwCode' }, 'Two-step code'));
      var code = el('input', { id: 'sfwCode', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '8' }); card.appendChild(code);
      var vb = el('button', { type: 'button', id: 'sfwVerify' }, 'Verify and open Spark'); card.appendChild(vb);
      vb.addEventListener('click', function () { verify(code.value); });
      code.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); verify(code.value); } });
    } else {
      card.appendChild(el('p', null, 'Spark Professional opens after you sign in with your Trevor Galactic account. Your albums and songs are saved on this device and can be reopened here after you sign in.'));
      var f = el('form', { id: 'sfwForm', novalidate: 'novalidate' }); card.appendChild(f);
      f.appendChild(el('label', { for: 'sfwEmail' }, 'Email'));
      var em = el('input', { id: 'sfwEmail', type: 'email', autocomplete: 'username' }); f.appendChild(em);
      f.appendChild(el('label', { for: 'sfwPass' }, 'Password'));
      var pw = el('input', { id: 'sfwPass', type: 'password', autocomplete: 'current-password' }); f.appendChild(pw);
      var go = el('button', { type: 'submit', id: 'sfwGo' }, 'Sign in'); f.appendChild(go);
      f.addEventListener('submit', function (e) { e.preventDefault(); signIn(em.value, pw.value, go); });
      var p2 = el('p'); var a = el('a', { href: '/reset.html' }, 'Forgot password?'); p2.appendChild(a); card.appendChild(p2);
    }
    var m = el('p', { class: 'sfw-msg', id: 'sfwMsg', role: 'status', 'aria-live': 'polite' }, msg || ''); card.appendChild(m);
    doc.removeEventListener('keydown', trapKey, true);
    doc.addEventListener('keydown', trapKey, true);
    var first = focusables()[0]; if (first) { try { first.focus(); } catch (e) {} }
  }
  function msg(t) { var m = doc.getElementById('sfwMsg'); if (m) m.textContent = t || ''; }

  function needsMfa(c) {
    return c.auth.mfa.getAuthenticatorAssuranceLevel().then(function (a) { var d = a && a.data; return !!(d && d.currentLevel === 'aal1' && d.nextLevel === 'aal2'); }, function () { return false; });
  }
  function signIn(email, pw, btn) {
    email = String(email || '').trim();
    if (!email || !pw) { msg('Enter your email and password.'); return; }
    btn.disabled = true; msg('Signing in…');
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
    msg('Checking your code…');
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

  function decide() {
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
