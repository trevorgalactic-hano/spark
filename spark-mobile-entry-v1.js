/* SPARK MOBILE ENTRY BANNER v1.0.0 · Mobile-only lightweight jump bar to /mobile/ */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.location.pathname.indexOf('/mobile') === 0) return;

  var params = new URLSearchParams(window.location.search || '');
  if (params.get('desktop') === '1') return;

  try {
    if (sessionStorage.getItem('spark_mobile_banner_dismissed') === '1') return;
  } catch (e) {}

  function isMobileViewport() {
    return window.innerWidth <= 768;
  }

  function injectBanner() {
    if (!isMobileViewport()) return;
    if (document.getElementById('spark-mobile-entry-bar')) return;

    var bar = document.createElement('div');
    bar.id = 'spark-mobile-entry-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Spark Mobile Web Edition');
    bar.style.cssText = [
      'position:fixed',
      'top:8px',
      'left:8px',
      'right:8px',
      'z-index:99999',
      'display:flex',
      'align-items:center',
      'justify-content:space-between',
      'gap:8px',
      'padding:8px 10px',
      'border-radius:12px',
      'background:linear-gradient(135deg,rgba(10,16,32,0.97),rgba(17,25,46,0.97))',
      'border:1px solid rgba(244,196,83,0.55)',
      'box-shadow:0 8px 24px rgba(0,0,0,0.55)',
      'color:#f3f6fc',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif',
      'font-size:12px'
    ].join(';');

    var text = document.createElement('div');
    text.style.cssText = 'flex:1 1 auto;min-width:0;line-height:1.25';
    text.innerHTML = '<strong style="color:#f4c453">📱 Spark Mobile</strong><br><span style="color:#93a3c0;font-size:11px">Fast iPhone/Android Web Edition</span>';

    var openBtn = document.createElement('a');
    openBtn.href = '/mobile/';
    openBtn.textContent = 'Open Mobile Studio';
    openBtn.style.cssText = [
      'min-height:44px',
      'padding:0 12px',
      'border-radius:9px',
      'background:linear-gradient(135deg,#f4c453,#e0a526)',
      'color:#060913',
      'font-weight:800',
      'font-size:12px',
      'text-decoration:none',
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'white-space:nowrap',
      'flex-shrink:0'
    ].join(';');

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.setAttribute('aria-label', 'Dismiss Spark Mobile banner');
    closeBtn.style.cssText = [
      'min-width:44px',
      'min-height:44px',
      'border-radius:9px',
      'border:1px solid rgba(244,196,83,0.28)',
      'background:rgba(255,255,255,0.06)',
      'color:#f3f6fc',
      'font-size:14px',
      'font-weight:700',
      'cursor:pointer',
      'flex-shrink:0'
    ].join(';');
    closeBtn.addEventListener('click', function () {
      try { sessionStorage.setItem('spark_mobile_banner_dismissed', '1'); } catch (e) {}
      bar.remove();
    });

    bar.appendChild(text);
    bar.appendChild(openBtn);
    bar.appendChild(closeBtn);
    document.body.appendChild(bar);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectBanner);
  } else {
    injectBanner();
  }
})();
