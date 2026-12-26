/* Spark Professional — Mac & PC App Downloads + PWA Install v1.0.0 · Dec 25, 2026 */
(function () {
  'use strict';
  if (window.sparkDownloadsV1) return;

  var FOUNDER_EMAIL = 'trevorgalactic@gmail.com';
  var SESSION_KEY = 'spark-firebase-auth-session-v1';
  var RELEASES_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest';
  var DOWNLOADS = {
    macArm64: 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-macOS-arm64.zip',
    macX64: 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-macOS-x64.zip',
    winSetup: 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-Windows-Setup.exe',
    winPortable: 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-Windows-x64.zip',
    releases: RELEASES_URL
  };
  var PLANS = {
    monthly: {
      name: 'Monthly',
      price: '$10 / month',
      trial: 'First Month Free (30-Day Free Trial)',
      url: 'https://buy.stripe.com/00w3cwbl6drT77Bcswao802'
    },
    yearly: {
      name: 'Yearly',
      price: '$100 / year',
      savings: 'Save $20',
      trial: 'First Month Free (30-Day Free Trial)',
      url: 'https://buy.stripe.com/28E00k4WIcnPcrV8cgao803'
    }
  };

  var state = {
    open: false,
    deferredPrompt: null,
    pwaInstalled: false
  };

  function $(id) { return document.getElementById(id); }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] === undefined || attrs[k] === null) return;
        n.setAttribute(k, String(attrs[k]));
      });
    }
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function getUserEmail() {
    try {
      if (window.sparkSignInWallFresh && typeof window.sparkSignInWallFresh.session === 'function') {
        var s = window.sparkSignInWallFresh.session();
        if (s && s.email) return String(s.email).trim();
      }
    } catch (e) {}
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.email) return String(parsed.email).trim();
      }
    } catch (e2) {}
    return '';
  }

  function isFounder() {
    return getUserEmail().toLowerCase() === FOUNDER_EMAIL;
  }

  function isStandalone() {
    try {
      if (window.sparkDesktop && window.sparkDesktop.isDesktopApp) return true;
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.navigator && window.navigator.standalone === true) return true;
    } catch (e) {}
    return state.pwaInstalled;
  }

  function detectPlatformHint() {
    var ua = (navigator.userAgent || '').toLowerCase();
    if (ua.indexOf('mac') !== -1 && ua.indexOf('iphone') === -1 && ua.indexOf('ipad') === -1) return 'mac';
    if (ua.indexOf('win') !== -1) return 'win';
    if (ua.indexOf('iphone') !== -1 || ua.indexOf('ipad') !== -1) return 'ios';
    return 'other';
  }

  function openSignInModal() {
    closeModal();
    try {
      if (window.sparkSignInWallFresh && typeof window.sparkSignInWallFresh.signOut === 'function') {
        window.sparkSignInWallFresh.signOut();
        return true;
      }
    } catch (e) {}
    try {
      localStorage.removeItem(SESSION_KEY);
      location.reload();
    } catch (e2) {}
    return false;
  }

  function registerServiceWorker() {
    try {
      if (!('serviceWorker' in navigator)) return;
      var proto = location.protocol;
      if (proto !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
    } catch (e) {}
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    state.deferredPrompt = e;
    if (state.open) renderModalBody();
  });

  window.addEventListener('appinstalled', function () {
    state.pwaInstalled = true;
    state.deferredPrompt = null;
    if (state.open) renderModalBody();
  });

  function triggerPwaInstall() {
    if (!state.deferredPrompt) return Promise.resolve(false);
    var p = state.deferredPrompt;
    state.deferredPrompt = null;
    return Promise.resolve(p.prompt()).then(function () {
      return p.userChoice ? p.userChoice : { outcome: 'dismissed' };
    }).then(function (choice) {
      if (choice && choice.outcome === 'accepted') state.pwaInstalled = true;
      if (state.open) renderModalBody();
      return !!(choice && choice.outcome === 'accepted');
    }).catch(function () {
      if (state.open) renderModalBody();
      return false;
    });
  }

  /* =========================================================================
     STYLES — Deep-Space Obsidian + Gold + Cyan (>= 44px, user-select: none)
     ========================================================================= */
  function injectStyles() {
    if ($('sdlStyles')) return;
    var css = [
      '#sdlToolbarBtn,#sdlPhoneBtn{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(201,162,39,.55);background:linear-gradient(180deg,rgba(201,162,39,.22),rgba(16,24,44,.9));color:#fde68a;font:700 13px/1 system-ui,-apple-system,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;user-select:none;-webkit-user-select:none;flex:none}',
      '#sdlToolbarBtn:hover,#sdlPhoneBtn:hover{border-color:#22d3ee;color:#fff;background:linear-gradient(180deg,rgba(34,211,238,.22),rgba(16,24,44,.95))}',
      '#sdlBackdrop{position:fixed!important;inset:0!important;left:0!important;top:0!important;right:0!important;bottom:0!important;width:100vw!important;height:100vh!important;margin:0!important;transform:none!important;z-index:2147483645;background:rgba(4,7,14,.82);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:none;align-items:center!important;justify-content:center!important;padding:12px!important;box-sizing:border-box!important;user-select:none;-webkit-user-select:none}',
      '#sdlBackdrop.open{display:flex!important}',
      '#sdlModal{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;margin:0 auto!important;width:min(740px,calc(100vw - 24px))!important;max-width:calc(100vw - 24px)!important;max-height:calc(100vh - 24px)!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;border-radius:18px;background:linear-gradient(180deg,#0b1326 0%,#060a14 100%);border:1px solid rgba(201,162,39,.42);box-shadow:0 28px 80px rgba(0,0,0,.72),0 0 0 1px rgba(34,211,238,.12) inset;color:#e2e8f0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;box-sizing:border-box!important}',
      '.sdl-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.09);position:sticky;top:0;background:rgba(10,17,34,.96);backdrop-filter:blur(8px);z-index:2}',
      '.sdl-title-wrap{display:flex;align-items:center;gap:12px;min-width:0}',
      '.sdl-icon{width:40px;height:40px;border-radius:10px;border:1px solid rgba(201,162,39,.5);background:#060913;flex:none;object-fit:cover}',
      '.sdl-title{margin:0;font-size:18px;font-weight:800;color:#f8fafc;letter-spacing:-.01em}',
      '.sdl-sub{margin:2px 0 0;font-size:12px;color:#94a3b8}',
      '.sdl-close{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e2e8f0;font-size:18px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none;user-select:none}',
      '.sdl-close:hover{border-color:#f87171;color:#fff;background:rgba(239,68,68,.2)}',
      '.sdl-body{padding:14px 16px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box}',
      '.sdl-banner{border-radius:13px;padding:11px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;border:1px solid rgba(34,211,238,.28);background:rgba(14,26,48,.75)}',
      '.sdl-banner.founder{border-color:rgba(201,162,39,.65);background:linear-gradient(135deg,rgba(201,162,39,.18),rgba(16,185,129,.12) 60%,rgba(14,26,48,.85))}',
      '.sdl-badge{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}',
      '.sdl-badge.gold{background:rgba(201,162,39,.22);border:1px solid rgba(245,197,66,.6);color:#fde68a}',
      '.sdl-badge.cyan{background:rgba(34,211,238,.15);border:1px solid rgba(34,211,238,.45);color:#67e8f9}',
      '.sdl-badge.emerald{background:rgba(16,185,129,.18);border:1px solid rgba(52,211,153,.5);color:#6ee7b7}',
      '.sdl-banner-text{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1 1 260px}',
      '.sdl-banner-desc{font-size:13px;color:#cbd5e1;line-height:1.4}',
      '.sdl-sec-title{margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#94a3b8}',
      '.sdl-grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
      '.sdl-card{border-radius:13px;padding:12px 13px;border:1px solid rgba(255,255,255,.11);background:rgba(12,20,38,.86);display:flex;flex-direction:column;gap:8px;min-width:0;box-sizing:border-box}',
      '.sdl-card.highlight{border-color:rgba(201,162,39,.55);background:linear-gradient(180deg,rgba(201,162,39,.11),rgba(12,20,38,.92))}',
      '.sdl-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.sdl-card-name{font-size:16px;font-weight:800;color:#f8fafc}',
      '.sdl-price{font-size:22px;font-weight:800;color:#fde68a;letter-spacing:-.02em}',
      '.sdl-price span{font-size:13px;font-weight:600;color:#94a3b8}',
      '.sdl-meta{font-size:12.5px;color:#94a3b8;line-height:1.45}',
      '.sdl-btn{min-height:44px;min-width:44px;padding:0 14px;border-radius:11px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#f1f5f9;font:700 13.5px/1 system-ui,-apple-system,sans-serif;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box;user-select:none;-webkit-user-select:none;transition:border-color .15s,background .15s}',
      '.sdl-btn:hover{border-color:#22d3ee;color:#fff;background:rgba(34,211,238,.14)}',
      '.sdl-btn.gold{border-color:rgba(245,197,66,.68);background:linear-gradient(180deg,rgba(201,162,39,.34),rgba(140,108,20,.28));color:#fef3c7}',
      '.sdl-btn.gold:hover{border-color:#fde68a;background:linear-gradient(180deg,rgba(245,197,66,.44),rgba(161,124,22,.34));color:#fff}',
      '.sdl-btn.cyan{border-color:rgba(34,211,238,.55);background:linear-gradient(180deg,rgba(34,211,238,.22),rgba(8,145,178,.2));color:#cffafe}',
      '.sdl-btn.cyan:hover{border-color:#67e8f9;color:#fff}',
      '.sdl-btn.full{width:100%}',
      '.sdl-sublinks{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.sdl-link-chip{min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#cbd5e1;font:600 12.5px/1 system-ui,sans-serif;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;user-select:none}',
      '.sdl-link-chip:hover{border-color:#22d3ee;color:#fff}',
      '.sdl-pwa-box{border-radius:13px;padding:11px 14px;border:1px solid rgba(34,211,238,.32);background:linear-gradient(135deg,rgba(34,211,238,.1),rgba(10,17,34,.9));display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}',
      '.sdl-foot{font-size:12px;color:#64748b;text-align:center;padding-top:2px}',
      '@media (max-width:640px){.sdl-grid-2{grid-template-columns:1fr}.sdl-head{padding:14px}.sdl-body{padding:14px}.sdl-title{font-size:16px}}'
    ].join('\n');
    var st = el('style', { id: 'sdlStyles' }, css);
    document.head.appendChild(st);
  }

  /* =========================================================================
     MODAL DOM & RENDER
     ========================================================================= */
  function ensureModal() {
    if ($('sdlBackdrop')) return $('sdlBackdrop');
    injectStyles();

    var backdrop = el('div', {
      id: 'sdlBackdrop',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'sdlModalTitle'
    });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeModal();
    });

    var modal = el('div', { id: 'sdlModal' });
    var head = el('div', { class: 'sdl-head' });

    var tw = el('div', { class: 'sdl-title-wrap' });
    tw.appendChild(el('img', { class: 'sdl-icon', src: '/icons/spark-192.png', alt: 'Spark Professional icon' }));
    var titles = el('div');
    titles.appendChild(el('h2', { class: 'sdl-title', id: 'sdlModalTitle' }, 'Download Spark for Mac & PC'));
    titles.appendChild(el('p', { class: 'sdl-sub' }, 'Offline macOS (.zip) & Windows (.exe) Desktop Studio · 100 Tracks + ∞ Infinity Engine'));
    tw.appendChild(titles);

    var closeBtn = el('button', {
      type: 'button',
      class: 'sdl-close',
      id: 'sdlCloseBtn',
      title: 'Close Download Window (Esc)',
      'aria-label': 'Close Download Window'
    }, '✕');
    closeBtn.addEventListener('click', closeModal);

    head.appendChild(tw);
    head.appendChild(closeBtn);
    modal.appendChild(head);
    modal.appendChild(el('div', { class: 'sdl-body', id: 'sdlBody' }));
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);
    return backdrop;
  }

  function renderModalBody() {
    var body = $('sdlBody');
    if (!body) return;
    body.innerHTML = '';

    var email = getUserEmail();
    var founder = isFounder();
    var plat = detectPlatformHint();

    /* 1. Founder / Account Access Banner */
    var banner = el('div', { class: founder ? 'sdl-banner founder' : 'sdl-banner' });
    var bText = el('div', { class: 'sdl-banner-text' });

    if (founder) {
      bText.appendChild(el('span', { class: 'sdl-badge gold', id: 'sdlFounderBadge' }, '★ Founder Access Unlocked (' + FOUNDER_EMAIL + ')'));
      bText.appendChild(el('div', { class: 'sdl-banner-desc' }, 'Direct one-click macOS (.zip) and Windows (.exe) offline desktop apps are unlocked with zero checkout required.'));
      banner.appendChild(bText);
      banner.appendChild(el('a', {
        class: 'sdl-btn cyan',
        href: DOWNLOADS.releases,
        target: '_blank',
        rel: 'noopener noreferrer',
        id: 'sdlReleasesTopBtn'
      }, 'All GitHub Releases ↗'));
    } else {
      bText.appendChild(el('span', { class: 'sdl-badge cyan', id: 'sdlAccountBadge' }, email ? ('Signed in as ' + email) : 'Founder & Subscriber Access'));
      bText.appendChild(el('div', { class: 'sdl-banner-desc' }, 'Start your 30-day free trial below, or sign in with your Founder / Subscriber account to unlock direct Mac & PC installers.'));
      banner.appendChild(bText);

      var signBtn = el('button', {
        type: 'button',
        class: 'sdl-btn gold',
        id: 'sdlSignInBtn'
      }, email ? 'Switch Account / Sign in as Founder' : 'Sign in as Founder / Subscriber');
      signBtn.addEventListener('click', openSignInModal);
      banner.appendChild(signBtn);
    }
    body.appendChild(banner);

    /* 2. Native Desktop Installers (Mac & PC) */
    var dlSec = el('div');
    dlSec.appendChild(el('div', { class: 'sdl-sec-title' }, founder ? 'Direct Native Desktop Installers (Unlocked)' : 'Native Desktop App — macOS & Windows'));
    var dlGrid = el('div', { class: 'sdl-grid-2' });

    // macOS Card
    var macCard = el('div', { class: plat === 'mac' ? 'sdl-card highlight' : 'sdl-card' });
    var macHead = el('div', { class: 'sdl-card-head' });
    macHead.appendChild(el('div', { class: 'sdl-card-name' }, 'macOS Desktop App'));
    macHead.appendChild(el('span', { class: 'sdl-badge cyan' }, '.zip · Apple Silicon & Intel'));
    macCard.appendChild(macHead);
    macCard.appendChild(el('div', { class: 'sdl-meta' }, 'Native macOS window (1440×900) with dark titlebar, automatic audio/mic/MIDI permissions, and full Spark Professional studio.'));

    if (founder) {
      macCard.appendChild(el('a', {
        class: 'sdl-btn gold full',
        href: DOWNLOADS.macArm64,
        target: '_blank',
        rel: 'noopener noreferrer',
        id: 'sdlMacDownloadBtn'
      }, '⬇ Download for macOS Apple Silicon (.zip)'));
      var macSub = el('div', { class: 'sdl-sublinks' });
      macSub.appendChild(el('a', {
        class: 'sdl-link-chip',
        href: DOWNLOADS.macX64,
        target: '_blank',
        rel: 'noopener noreferrer'
      }, 'Intel Mac (.zip)'));
      macSub.appendChild(el('a', {
        class: 'sdl-link-chip',
        href: DOWNLOADS.releases,
        target: '_blank',
        rel: 'noopener noreferrer'
      }, 'Releases ↗'));
      macCard.appendChild(macSub);
    } else {
      var macLocked = el('button', {
        type: 'button',
        class: 'sdl-btn full',
        id: 'sdlMacLockedBtn'
      }, 'Sign in or Start Free Trial for macOS (.zip)');
      macLocked.addEventListener('click', openSignInModal);
      macCard.appendChild(macLocked);
    }

    // Windows Card
    var winCard = el('div', { class: plat === 'win' ? 'sdl-card highlight' : 'sdl-card' });
    var winHead = el('div', { class: 'sdl-card-head' });
    winHead.appendChild(el('div', { class: 'sdl-card-name' }, 'Windows Desktop App'));
    winHead.appendChild(el('span', { class: 'sdl-badge cyan' }, '.exe · Windows 10 / 11'));
    winCard.appendChild(winHead);
    winCard.appendChild(el('div', { class: 'sdl-meta' }, 'Offline Windows PC studio with the ∞ Infinity Engine bundled inside — zero browser lag, instant local startup, Desktop & Start Menu shortcuts, and full AudioWorklet + MIDI support.'));

    if (founder) {
      winCard.appendChild(el('a', {
        class: 'sdl-btn gold full',
        href: DOWNLOADS.winSetup,
        target: '_blank',
        rel: 'noopener noreferrer',
        id: 'sdlWinDownloadBtn'
      }, '⬇ Download for Windows (.exe)'));
      var winSub = el('div', { class: 'sdl-sublinks' });
      winSub.appendChild(el('a', {
        class: 'sdl-link-chip',
        href: DOWNLOADS.winPortable,
        target: '_blank',
        rel: 'noopener noreferrer'
      }, 'Portable (.zip)'));
      winSub.appendChild(el('a', {
        class: 'sdl-link-chip',
        href: DOWNLOADS.releases,
        target: '_blank',
        rel: 'noopener noreferrer'
      }, 'Releases ↗'));
      winCard.appendChild(winSub);
    } else {
      var winLocked = el('button', {
        type: 'button',
        class: 'sdl-btn full',
        id: 'sdlWinLockedBtn'
      }, 'Sign in or Start Free Trial for Windows (.exe)');
      winLocked.addEventListener('click', openSignInModal);
      winCard.appendChild(winLocked);
    }

    dlGrid.appendChild(macCard);
    dlGrid.appendChild(winCard);
    dlSec.appendChild(dlGrid);
    body.appendChild(dlSec);

    /* 3. Subscription Plans (Live Stripe 30-Day Free Trial) */
    var planSec = el('div');
    planSec.appendChild(el('div', { class: 'sdl-sec-title' }, 'Spark Professional Plans — First Month Free (30-Day Free Trial)'));
    var planGrid = el('div', { class: 'sdl-grid-2' });

    // Monthly Plan
    var mCard = el('div', { class: 'sdl-card' });
    var mHead = el('div', { class: 'sdl-card-head' });
    mHead.appendChild(el('div', { class: 'sdl-card-name' }, 'Monthly Plan'));
    mHead.appendChild(el('span', { class: 'sdl-badge emerald' }, '30-Day Free Trial'));
    mCard.appendChild(mHead);
    var mPrice = el('div', { class: 'sdl-price' });
    mPrice.appendChild(document.createTextNode('$10 '));
    mPrice.appendChild(el('span', null, '/ month'));
    mCard.appendChild(mPrice);
    mCard.appendChild(el('div', { class: 'sdl-meta' }, 'First Month Free. Full Mac, PC, and Web studio access with cloud projects and Smartphone Controller.'));
    mCard.appendChild(el('a', {
      class: 'sdl-btn cyan full',
      href: PLANS.monthly.url,
      target: '_blank',
      rel: 'noopener noreferrer',
      id: 'sdlStripeMonthlyBtn'
    }, 'Start Monthly 30-Day Free Trial →'));

    // Yearly Plan
    var yCard = el('div', { class: 'sdl-card highlight' });
    var yHead = el('div', { class: 'sdl-card-head' });
    yHead.appendChild(el('div', { class: 'sdl-card-name' }, 'Yearly Plan'));
    yHead.appendChild(el('span', { class: 'sdl-badge gold' }, 'Save $20 · 30-Day Free Trial'));
    yCard.appendChild(yHead);
    var yPrice = el('div', { class: 'sdl-price' });
    yPrice.appendChild(document.createTextNode('$100 '));
    yPrice.appendChild(el('span', null, '/ year'));
    yCard.appendChild(yPrice);
    yCard.appendChild(el('div', { class: 'sdl-meta' }, 'First Month Free + Save $20 vs. monthly. Full Mac, PC, and Web studio access with automatic updates.'));
    yCard.appendChild(el('a', {
      class: 'sdl-btn gold full',
      href: PLANS.yearly.url,
      target: '_blank',
      rel: 'noopener noreferrer',
      id: 'sdlStripeYearlyBtn'
    }, 'Start Yearly 30-Day Free Trial →'));

    planGrid.appendChild(mCard);
    planGrid.appendChild(yCard);
    planSec.appendChild(planGrid);
    body.appendChild(planSec);

    /* 4. Instant Desktop App Install (PWA) */
    var pwaBox = el('div', { class: 'sdl-pwa-box' });
    var pwaText = el('div', { class: 'sdl-banner-text' });
    pwaText.appendChild(el('span', { class: 'sdl-badge cyan' }, 'Instant Desktop App Install (PWA)'));
    if (isStandalone()) {
      pwaText.appendChild(el('div', { class: 'sdl-banner-desc' }, 'Spark Professional is already running in standalone desktop app mode.'));
      pwaBox.appendChild(pwaText);
      pwaBox.appendChild(el('span', { class: 'sdl-badge emerald' }, '✓ Standalone App Active'));
    } else if (state.deferredPrompt) {
      pwaText.appendChild(el('div', { class: 'sdl-banner-desc' }, 'Install Spark Professional right now as a standalone desktop window with zero waiting.'));
      pwaBox.appendChild(pwaText);
      var installBtn = el('button', {
        type: 'button',
        class: 'sdl-btn cyan',
        id: 'sdlPwaInstallBtn'
      }, '⚡ Install Desktop App Now');
      installBtn.addEventListener('click', triggerPwaInstall);
      pwaBox.appendChild(installBtn);
    } else {
      var hint = plat === 'mac'
        ? 'Install instantly in Chrome/Edge via the address bar Install icon, or in Safari via File → Add to Dock.'
        : plat === 'ios'
          ? 'Install on iPhone/iPad via Safari Share → Add to Home Screen.'
          : 'Install instantly in Chrome or Edge via the address bar Install App icon for a standalone desktop window.';
      pwaText.appendChild(el('div', { class: 'sdl-banner-desc' }, hint));
      pwaBox.appendChild(pwaText);
    }
    body.appendChild(pwaBox);

    body.appendChild(el('div', { class: 'sdl-foot' }, 'Secure checkout via Stripe (Point of Work) · Automatic Stripe Tax · Cancel anytime during your 30-day free trial.'));
  }

  function openModal() {
    var bd = ensureModal();
    renderModalBody();
    bd.classList.add('open');
    state.open = true;
    var closeBtn = $('sdlCloseBtn');
    if (closeBtn) try { closeBtn.focus(); } catch (e) {}
  }

  function closeModal() {
    var bd = $('sdlBackdrop');
    if (bd) bd.classList.remove('open');
    state.open = false;
  }

  /* =========================================================================
     TOOLBAR & WINDOWS MENU MOUNTING
     ========================================================================= */
  function mountButtons() {
    injectStyles();

    // 1. Desktop toolbar (#sdTools)
    var tools = $('sdTools');
    if (tools && !$('sdlToolbarBtn')) {
      var tb = el('button', {
        type: 'button',
        id: 'sdlToolbarBtn',
        title: 'Download Spark Professional for Mac & PC',
        'aria-label': 'Download Spark App for Mac and PC'
      }, '⬇ Download App');
      tb.addEventListener('click', function (e) {
        e.stopPropagation();
        openModal();
      });
      tools.appendChild(tb);
    }

    // 2. Mobile toolbar (#sdPhoneTools)
    var phoneBar = $('sdPhoneTools');
    if (phoneBar && !$('sdlPhoneBtn')) {
      var pb = el('button', {
        type: 'button',
        id: 'sdlPhoneBtn',
        title: 'Download Spark for Mac & PC',
        'aria-label': 'Download Mac and PC App'
      }, '⬇ Mac / PC');
      pb.addEventListener('click', function (e) {
        e.stopPropagation();
        openModal();
      });
      phoneBar.appendChild(pb);
    }

    // 3. Windows dropdown menu (#sawDock > .swm-menu)
    var dock = $('sawDock');
    var menu = dock && dock.querySelector(':scope > .swm-menu');
    if (menu && !menu.querySelector('.sdl-menu-item')) {
      var mb = el('button', {
        type: 'button',
        class: 'saw-win sdl-menu-item',
        'aria-label': 'Download Mac / PC App'
      }, '⬇ Download App (Mac / PC)');
      mb.addEventListener('click', function (e) {
        e.stopPropagation();
        setTimeout(openModal, 0);
      });
      menu.appendChild(mb);
    }
  }

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.open) {
      e.stopPropagation();
      closeModal();
    }
  }, true);

  window.addEventListener('storage', function (e) {
    if (e && e.key === SESSION_KEY && state.open) renderModalBody();
  });

  function init() {
    registerServiceWorker();
    mountButtons();
    setTimeout(mountButtons, 700);
    setTimeout(mountButtons, 1800);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.sparkDownloadsV1 = {
    version: '1.0.0',
    open: openModal,
    close: closeModal,
    isOpen: function () { return state.open; },
    isFounder: isFounder,
    getUserEmail: getUserEmail,
    getPlans: function () { return PLANS; },
    getDownloadUrls: function () { return DOWNLOADS; },
    canInstallPwa: function () { return !!state.deferredPrompt; },
    installPwa: triggerPwaInstall,
    refresh: renderModalBody
  };
})();
