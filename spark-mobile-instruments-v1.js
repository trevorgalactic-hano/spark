/* SPARK PROFESSIONAL · MOBILE INSTRUMENTS PICKER · spark-mobile-instruments-v1.js · Dec 24, 2026
   Trevor (Dec 24, 2026, iPhone): "Window doesn't open on mobile and instruments doesn't have anywhere to select"
   - "🎹 Instruments" button on the mobile Arranger toolbar, right next to "⊞ Windows ▾" (>= 44 px tall)
   - "🎹 Instruments" as the top item inside the Windows ▾ menu
   - "🎹 Instruments" pill in the mobile Play screen header
   - Opens the 9 instrument family drop-downs as a full-height closable window over the Arranger with "✕ Close".
     Single tap = preview. Double tap, or the "+ Track" pill on the row = add as a new Arranger track,
     close the picker and open the matching player (Drum Pads / Guitar / Keyboard).
   Additive; desktop layout unchanged except the Instruments entry in the Windows menu. No network, no tracking. */
(function () {
  'use strict';
  if (window.sparkMobileInstrumentsV1) return;
  var S = window.sparkMobileInstrumentsV1 = { version: '1.0.0', errors: [] };
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
  function phone() { return window.innerWidth <= 900; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var COUNTRY = ['Pedal Steel Guitar', 'Telecaster Twang', 'Country Fiddle', '5-String Banjo', 'Country Mandolin', 'Acoustic Dreadnought', 'Honky-Tonk Piano', 'Upright Country Bass'];
  var ICONS = { country: '\uD83E\uDD20', keys: '\uD83C\uDFB9', guitar: '\uD83C\uDFB8', strings: '\uD83C\uDFBB', bass: '\uD83C\uDFB8', synth: '\uD83C\uDF9B', winds: '\uD83C\uDFBA', bells: '\uD83D\uDD14', drums: '\uD83E\uDD41' };

  var CSS = [
    '#smiBtn,#smiPlayBtn{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;height:44px;padding:0 12px;border-radius:10px;border:1px solid #C9A227;background:linear-gradient(180deg,rgba(201,162,39,.32),rgba(120,92,16,.28));color:#FFE28A;font:800 13px system-ui,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:0 0 0 1px rgba(201,162,39,.25)}',
    '#smiBtn[aria-expanded="true"],#smiPlayBtn[aria-expanded="true"]{background:rgba(90,70,12,.85);color:#FFF3C4}',
    '#smiPlayBtn{margin-left:0;flex:1 1 auto}',
    '@media (min-width:901px){#smiBtn,#smiPlayBtn{display:none!important}}',
    '#sawDock .swm-menu > .smi-menu-item{grid-column:1 / -1;justify-content:center!important;border-color:#C9A227!important;background:linear-gradient(180deg,rgba(201,162,39,.34),rgba(120,92,16,.3))!important;color:#FFE28A!important;font-weight:800!important;min-height:46px!important}',
    '#smiWin{position:fixed;z-index:100010;display:flex;flex-direction:column;box-sizing:border-box;border:1.5px solid #C9A227;border-radius:14px;background:linear-gradient(180deg,#0a1020,#060a16);box-shadow:0 18px 50px rgba(0,0,0,.65);overflow:hidden;color:#e8eefc}',
    '#smiWin[hidden]{display:none!important}',
    '#smiWin .smi-bar{display:flex;align-items:center;gap:8px;flex:none;min-height:52px;padding:4px 6px 4px 14px;border-bottom:1px solid rgba(201,162,39,.45);background:linear-gradient(180deg,rgba(18,26,51,.96),rgba(10,16,32,.96))}',
    '#smiWin .smi-title{flex:1;min-width:0;font:800 15px Orbitron,system-ui,sans-serif;letter-spacing:.03em;color:#FFD968;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#smiClose{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:84px;min-height:44px;height:44px;padding:0 14px;border-radius:12px;border:1px solid #C9A227;background:rgba(60,48,10,.6);color:#FFD968;font:800 14px system-ui,sans-serif;cursor:pointer}',
    '#smiWin .smi-hint{flex:none;padding:8px 14px 4px;font-size:12px;color:#9fb6bd}',
    '#smiList{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:4px 8px 12px}',
    '#smiList .smi-cat{display:block;margin:6px 0;border:1px solid rgba(57,213,232,.25);border-radius:12px;background:rgba(8,13,30,.6);overflow:hidden}',
    '#smiList .smi-cat.smi-country{border-color:rgba(201,162,39,.5)}',
    '#smiList .smi-head{display:flex;align-items:center;gap:10px;width:100%;min-height:48px;padding:0 12px;border:0;background:transparent;color:#e6eeff;font:700 14px system-ui,sans-serif;text-align:left;cursor:pointer}',
    '#smiList .smi-head[aria-expanded="true"]{background:rgba(34,211,238,.08);color:#fff}',
    '#smiList .smi-ico{flex:none;width:22px;text-align:center;font-size:17px}',
    '#smiList .smi-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#smiList .smi-count{flex:none;padding:2px 8px;border-radius:999px;background:rgba(34,211,238,.14);color:#8debfa;font:600 11px ui-monospace,monospace}',
    '#smiList .smi-country .smi-count{background:rgba(201,162,39,.2);color:#ffd968}',
    '#smiList .smi-chev{flex:none;color:#9fb6bd;transition:transform .16s ease;transform:rotate(-90deg)}',
    '#smiList .smi-head[aria-expanded="true"] .smi-chev{transform:rotate(0deg);color:#ffd968}',
    '#smiList .smi-body[hidden]{display:none!important}',
    '#smiList .smi-body{border-top:1px solid rgba(57,213,232,.14);padding:2px 0 4px}',
    '#smiList .smi-row{display:flex;align-items:center;gap:6px;padding:2px 6px 2px 0}',
    '#smiList .smi-inst{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:9px;min-height:46px;padding:0 8px 0 18px;border:0;background:transparent;color:#d6e0f5;font:500 14px system-ui,sans-serif;text-align:left;cursor:pointer;border-radius:8px;touch-action:manipulation}',
    '#smiList .smi-inst.smi-previewed{background:rgba(34,211,238,.14);color:#fff}',
    '#smiList .smi-inst i{width:8px;height:8px;border-radius:2px;flex:none;background:#22D3EE}',
    '#smiList .smi-inst .smi-lbl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#smiList .smi-add{flex:none;min-width:72px;min-height:44px;height:44px;padding:0 10px;border-radius:10px;border:1px solid rgba(201,162,39,.6);background:rgba(201,162,39,.16);color:#FFD968;font:800 13px system-ui,sans-serif;cursor:pointer;touch-action:manipulation}',
    '@media (prefers-reduced-motion:reduce){#smiList *{transition:none!important}}'
  ].join('\n');
  function style() { if ($('smiStyle')) return; var s = el('style', { id: 'smiStyle' }); s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- picker window ---------- */
  var openCats = {};
  function win() {
    var w = $('smiWin'); if (w) return w;
    w = el('div', { id: 'smiWin', role: 'dialog', 'aria-modal': 'false', 'aria-label': 'Instruments', hidden: '' });
    var bar = el('div', { class: 'smi-bar' });
    bar.appendChild(el('span', { class: 'smi-title' }, '\uD83C\uDFB9 Instruments'));
    var c = el('button', { type: 'button', id: 'smiClose', 'aria-label': 'Close Instruments and return to the Arranger' }, '\u2715 Close');
    c.addEventListener('click', function (e) { e.stopPropagation(); close(); });
    bar.appendChild(c);
    w.appendChild(bar);
    w.appendChild(el('div', { class: 'smi-hint' }, 'Tap a family to open it \u00B7 tap an instrument to preview \u00B7 double-tap or + Track to add it'));
    w.appendChild(el('div', { id: 'smiList' }));
    document.body.appendChild(w);
    return w;
  }
  function build() {
    var list = $('smiList'); var IC = window.sparkInstCategoriesV1;
    if (!list || !IC) return;
    var cats = IC.categories || [], items = [];
    try { items = IC.inventory() || []; } catch (e) { S.errors.push('inventory: ' + e.message); }
    var groups = {}; cats.forEach(function (c) { groups[c.id] = []; });
    items.forEach(function (it) {
      if (COUNTRY.indexOf(it.name) >= 0) groups.country.push(it);
      (groups[it.cat] || groups.synth).push(it);
    });
    var html = '';
    cats.forEach(function (c) {
      var g = groups[c.id] || []; if (!g.length) return;
      var open = !!openCats[c.id];
      html += '<div class="smi-cat' + (c.id === 'country' ? ' smi-country' : '') + '" data-smi-cat="' + c.id + '">';
      html += '<button type="button" class="smi-head" data-smi-toggle="' + c.id + '" aria-expanded="' + open + '"><span class="smi-ico" aria-hidden="true">' + (ICONS[c.id] || '') + '</span><span class="smi-name">' + esc(c.name) + '</span><span class="smi-count">(' + g.length + ')</span><span class="smi-chev" aria-hidden="true">\u25BE</span></button>';
      html += '<div class="smi-body"' + (open ? '' : ' hidden') + ' role="group" aria-label="' + esc(c.name) + '">';
      g.forEach(function (it) {
        html += '<div class="smi-row"><button type="button" class="smi-inst" data-smi-inst="' + esc(it.name) + '" data-smi-kind="' + esc(it.kind) + '" data-smi-c="' + c.id + '"><i style="' + (it.kind === 'kit' ? 'background:#D4AF37' : '') + '"></i><span class="smi-lbl">' + esc(it.label) + '</span>' + (COUNTRY.indexOf(it.name) >= 0 && c.id !== 'country' ? '<span aria-hidden="true">\uD83E\uDD20</span>' : '') + '</button>' +
          '<button type="button" class="smi-add" data-smi-add="' + esc(it.name) + '" data-smi-kind="' + esc(it.kind) + '" aria-label="Add ' + esc(it.label) + ' as a new track">+ Track</button></div>';
      });
      html += '</div></div>';
    });
    list.innerHTML = html || '<div class="smi-hint">Loading instruments\u2026</div>';
  }
  function place() {
    var w = $('smiWin'); if (!w || w.hidden) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    var top = 60, bottom = vh - 8;
    if (phone()) {
      var pt = $('sdPhoneTools'), hdr = $('sdHdr') || document.querySelector('#sdApp header');
      var anchor = pt && pt.getBoundingClientRect().height > 2 ? pt : hdr;
      top = anchor ? Math.max(8, Math.round(anchor.getBoundingClientRect().top)) : 60;
      var nv = $('sp2Nav');
      if (nv && nv.getBoundingClientRect().height > 2) bottom = Math.round(nv.getBoundingClientRect().top) - 6;
      w.style.left = '6px'; w.style.width = (vw - 12) + 'px';
    } else {
      var d = $('sawDock');
      top = d ? Math.round(d.getBoundingClientRect().bottom + 6) : 110;
      var ww = Math.min(520, vw - 40);
      w.style.width = ww + 'px'; w.style.left = Math.round((vw - ww) / 2) + 'px';
      bottom = vh - 16;
    }
    w.style.top = top + 'px';
    w.style.height = Math.max(240, bottom - top) + 'px';
  }
  function setPressed(on) {
    ['smiBtn', 'smiPlayBtn'].forEach(function (id) { var b = $(id); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false'); });
    var m = document.querySelector('.smi-menu-item'); if (m) m.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function isOpen() { var w = $('smiWin'); return !!(w && !w.hidden); }
  function open() {
    style(); var w = win();
    /* close the Windows menu if it is open */
    var d = $('sawDock'); if (d && d.classList.contains('saw-open')) { var t = $('sawDrawerToggle'); if (t) t.click(); }
    build();
    w.hidden = false; place(); setPressed(true);
    try { $('smiClose').focus({ preventScroll: true }); } catch (e) {}
  }
  function close() { var w = $('smiWin'); if (w) w.hidden = true; setPressed(false); }
  function toggle() { if (isOpen()) close(); else open(); }

  function addTrack(kind, name) {
    var IC = window.sparkInstCategoriesV1;
    close();
    try {
      if (phone()) { var SD = window.galaSparkDeepSpace; if (SD && SD.setPhoneView && SD.app && SD.app.getAttribute('data-pv') !== 'arr') SD.setPhoneView('arr'); }
    } catch (e) {}
    try { if (IC && IC.addTrack) IC.addTrack(kind, name); } catch (e) { S.errors.push('add: ' + e.message); }
  }
  var lastTap = { key: '', at: 0, x: 0, y: 0 };
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (!t.closest('#smiWin')) return;
    var h = t.closest('[data-smi-toggle]');
    if (h) {
      var id = h.getAttribute('data-smi-toggle'); var body = h.parentNode.querySelector('.smi-body');
      var o = h.getAttribute('aria-expanded') !== 'true';
      h.setAttribute('aria-expanded', String(o)); if (body) body.hidden = !o; openCats[id] = o;
      return;
    }
    var add = t.closest('[data-smi-add]');
    if (add) { lastTap.key = ''; addTrack(add.getAttribute('data-smi-kind') || 'voice', add.getAttribute('data-smi-add')); return; }
    var b = t.closest('[data-smi-inst]');
    if (b) {
      var kind = b.getAttribute('data-smi-kind') || 'voice', name = b.getAttribute('data-smi-inst');
      var now = Date.now(), key = kind + '|' + name;
      if (lastTap.key === key && now - lastTap.at <= 450) { lastTap.key = ''; addTrack(kind, name); return; }
      lastTap = { key: key, at: now, x: 0, y: 0 };
      try { window.sparkInstCategoriesV1.preview(kind, name); } catch (x) {}
      document.querySelectorAll('#smiList .smi-inst.smi-previewed').forEach(function (x) { x.classList.remove('smi-previewed'); });
      b.classList.add('smi-previewed');
    }
  }, false);
  /* Escape closes the picker first */
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) { close(); e.stopPropagation(); } }, true);

  /* ---------- buttons ---------- */
  function mkBtn(id, label) {
    var b = el('button', { type: 'button', id: id, 'aria-expanded': 'false', 'aria-controls': 'smiWin', 'aria-label': 'Instruments \u2014 choose an instrument by family' });
    b.textContent = label;
    b.addEventListener('click', function (e) { e.stopPropagation(); toggle(); });
    return b;
  }
  function buttons() {
    if (!phone()) return;
    var d = $('sawDock');
    if (d && d.parentNode && !$('smiBtn')) d.parentNode.insertBefore(mkBtn('smiBtn', '\uD83C\uDFB9 Instruments'), d.nextSibling);
    var row = $('sdPlayModeRow');
    if (row && !$('smiPlayBtn')) row.appendChild(mkBtn('smiPlayBtn', '\uD83C\uDFB9 Instruments'));
  }
  function menuItem() {
    var d = $('sawDock'); if (!d) return;
    var m = d.querySelector(':scope > .swm-menu'); if (!m) return;
    var b = m.querySelector('.smi-menu-item');
    if (!b) {
      b = el('button', { type: 'button', class: 'saw-win smi-menu-item', 'aria-pressed': 'false', 'aria-label': 'Instruments \u2014 choose an instrument by family' });
      b.textContent = '\uD83C\uDFB9 Instruments';
      b.addEventListener('click', function (e) { e.stopPropagation(); setTimeout(open, 0); });
    }
    if (m.firstChild !== b) m.insertBefore(b, m.firstChild);
  }
  function tick() {
    try { style(); } catch (e) {}
    try { buttons(); } catch (e) { S.errors.push('btn: ' + e.message); }
    try { menuItem(); } catch (e) { S.errors.push('menu: ' + e.message); }
    try { place(); } catch (e) {}
  }
  window.addEventListener('resize', place);
  function boot() { tick(); setInterval(tick, 350); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  S.open = open; S.close = close; S.isOpen = isOpen;
})();
