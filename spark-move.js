/* SPARK-MOVE 1.1.0 · "Copy my saved work" on spark.trevorgalactic.com (prepared Dec 10, 2026).
   Browsers keep saved data per address, so Spark work saved on this device at
   trevorgalactic.com/spark does not appear here by itself. This offers, once, to copy it.
   Nothing happens unless the person chooses it. Existing work here is never overwritten.
   The copy goes directly between two pages in this browser; nothing is uploaded, collected,
   tracked or shared. Choosing "Not now" hides the offer; it can be reopened at
   spark.trevorgalactic.com/?move=1 (or window.SparkMove.open()).
   Needs /spark-device-data.js (loaded by this file if missing). */
(function () {
  "use strict";
  if (window.SparkMove) return;
  var MAIN = "https://trevorgalactic.com";
  var STATE_KEY = "sparkMoveStateV1";
  var on = /^spark\./i.test(location.hostname || "");
  var forced = /[?&]move=1\b/.test(location.search || "");
  var box = null, msgEl = null, btnRow = null, pending = null;

  function getState() { try { return localStorage.getItem(STATE_KEY); } catch (e) { return null; } }
  function setState(v) { try { localStorage.setItem(STATE_KEY, v); } catch (e) {} }
  function needLib() {
    if (window.SparkDeviceData) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement("script"); s.src = "/spark-device-data.js"; s.onload = res; s.onerror = function () { rej(new Error("helper did not load")); };
      document.head.appendChild(s);
    });
  }
  function css() {
    if (document.getElementById("sparkMoveCss")) return;
    var st = document.createElement("style"); st.id = "sparkMoveCss";
    st.textContent = [
      "#sparkMove{position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:9000;max-height:calc(100vh - 24px);overflow:auto;width:min(94vw,460px);box-sizing:border-box;background:rgba(8,12,22,.97);color:#e8ecf4;border:1px solid rgba(57,213,232,.45);border-radius:16px;padding:16px 16px 12px;box-shadow:0 18px 50px rgba(0,0,0,.55);font:15px/1.45 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}",
      "#sparkMove h2{font-size:16px;margin:0 0 6px;color:#fff}",
      "#sparkMove.sparkMoveDock{top:auto;bottom:calc(12px + env(safe-area-inset-bottom,0px));left:12px;transform:none;width:min(92vw,380px);max-height:46vh}",
      "#sparkMove p{margin:0 0 10px}",
      "#sparkMove .row{display:flex;flex-wrap:wrap;gap:8px}",
      "#sparkMove button,#sparkMove label.file{flex:1 1 auto;min-height:44px;min-width:44px;padding:10px 14px;border-radius:12px;font-family:inherit;font-size:15px;font-weight:600;line-height:1.2;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box}",
      "#sparkMove .pri{background:#e6c65c;color:#14102e;border:none}",
      "#sparkMove .sec,#sparkMove label.file{background:transparent;color:#39d5e8;border:1px solid rgba(57,213,232,.6)}",
      "#sparkMove input[type=file]{position:absolute;width:1px;height:1px;opacity:0}",
      "#sparkMove :focus-visible{outline:3px solid #e6c65c;outline-offset:2px}",
      "@media (prefers-reduced-motion:no-preference){#sparkMove{animation:sparkMoveIn .25s ease-out}@keyframes sparkMoveIn{from{opacity:0;transform:translate(-50%,-10px)}to{opacity:1;transform:translate(-50%,0)}}}"
    ].join("\n");
    document.head.appendChild(st);
  }
  function el(tag, attrs, text) { var e = document.createElement(tag); if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (text) e.textContent = text; return e; }
  function say(t) { if (msgEl) msgEl.textContent = t; }
  function buttons(list) {
    btnRow.innerHTML = "";
    list.forEach(function (b) {
      if (b.file) {
        var lab = el("label", { "class": "file" }, b.label);
        var inp = el("input", { type: "file", accept: "application/json,.json", "aria-label": b.label });
        inp.addEventListener("change", function () { if (inp.files && inp.files[0]) b.file(inp.files[0]); });
        lab.appendChild(inp); btnRow.appendChild(lab); return;
      }
      var x = el("button", { type: "button", "class": b.pri ? "pri" : "sec" }, b.label);
      x.addEventListener("click", b.go); btnRow.appendChild(x);
    });
  }
  function close(state) { if (state) setState(state); if (box && box.parentNode) box.parentNode.removeChild(box); box = null; }
  function open() {
    if (box) return;
    css();
    box = el("section", { id: "sparkMove", role: "dialog", "aria-modal": "false", "aria-labelledby": "sparkMoveH" });
    box.className = "sparkMoveDock";
    watchOverlays();
    box.appendChild(el("h2", { id: "sparkMoveH" }, "Bring your saved work to Spark's new address"));
    msgEl = el("p", { role: "status", "aria-live": "polite" }, "Spark now lives at spark.trevorgalactic.com. Work you saved on this device at trevorgalactic.com/spark can be copied here. Nothing here is replaced.");
    box.appendChild(msgEl);
    btnRow = el("div", { "class": "row" }); box.appendChild(btnRow);
    start();
    (document.body || document.documentElement).appendChild(box);
  }
  function start() {
    buttons([
      { label: "Copy my saved work", pri: 1, go: check },
      { label: "Load a backup file", file: loadFile },
      { label: "Not now", go: function () { close("dismissed"); } }
    ]);
  }
  /* Same request through a normal tab (Safari keeps recordings separate inside embedded pages).
     Must be called from a click so the browser allows the new tab. */
  function readFromMainTab() {
    return new Promise(function (res, rej) {
      var id = "t" + Date.now() + Math.random().toString(36).slice(2);
      var w = window.open(MAIN + "/spark-device-bridge.html?from=spark", "sparkMoveBridge");
      if (!w) { rej(new Error("The browser blocked the new tab.")); return; }
      var done = false, t = null;
      function finish(err, data) { if (done) return; done = true; clearTimeout(t); window.removeEventListener("message", onMsg); if (err) rej(err); else res(data); }
      function onMsg(ev) {
        if (ev.origin !== MAIN || ev.source !== w || !ev.data) return;
        if (ev.data.type === "spark-move-ready") { try { w.postMessage({ type: "spark-move-request", id: id }, MAIN); } catch (e) {} return; }
        if (ev.data.type === "spark-move-data" && ev.data.id === id) { if (ev.data.error) finish(new Error(ev.data.error)); else finish(null, ev.data.data); }
      }
      window.addEventListener("message", onMsg);
      t = setTimeout(function () { finish(new Error("timeout")); }, 180000); /* time to sign in on trevorgalactic.com if needed */
    });
  }
  function checkTab() {
    say("Opening trevorgalactic.com in a new tab to read your saved Spark work there… If it asks you to sign in, sign in, and this will continue.");
    buttons([{ label: "Cancel", go: function () { start(); say("Nothing was copied."); } }]);
    var p = readFromMainTab();
    needLib().then(function () { return p; }).then(function (d) { offerCopy(d, "tab"); }, function (e) {
      say("That did not work (" + (e && e.message || e) + "). You can save a backup file at trevorgalactic.com/spark-device-bridge and load it here.");
      start();
    });
  }
  /* Ask trevorgalactic.com (in this same browser) for the Spark work it holds on this device. */
  function readFromMain() {
    return new Promise(function (res, rej) {
      var id = "m" + Date.now() + Math.random().toString(36).slice(2);
      var fr = el("iframe", { src: MAIN + "/spark-device-bridge.html", title: "Spark copy helper", "aria-hidden": "true", tabindex: "-1" });
      fr.style.cssText = "position:absolute;width:1px;height:1px;border:0;left:-9999px;top:0;visibility:hidden";
      var done = false, t = null;
      function finish(err, data) { if (done) return; done = true; clearTimeout(t); window.removeEventListener("message", onMsg); try { fr.remove(); } catch (e) {} if (err) rej(err); else res(data); }
      function ask() { try { fr.contentWindow.postMessage({ type: "spark-move-request", id: id }, MAIN); } catch (e) {} }
      function onMsg(ev) {
        if (ev.origin !== MAIN || !ev.data) return;
        if (ev.data.type === "spark-move-ready") { ask(); return; }
        if (ev.data.type === "spark-move-data" && ev.data.id === id) {
          if (ev.data.error) finish(new Error(ev.data.error)); else finish(null, ev.data.data);
        }
      }
      window.addEventListener("message", onMsg);
      fr.addEventListener("load", ask);
      t = setTimeout(function () { finish(new Error("timeout")); }, 15000);
      document.body.appendChild(fr);
    });
  }
  function offerCopy(data, source) {
    var s = window.SparkDeviceData.summarize(data);
    if (!s.settings && !s.records) {
      say(source === "file" ? "That backup file has no Spark work in it." :
        "No saved Spark work was found for trevorgalactic.com/spark in this browser. If you used Spark in a different browser or device, open trevorgalactic.com/spark-device-bridge there to save a backup file.");
      var l2 = [{ label: "Load a backup file", file: loadFile }, { label: "Close", pri: 1, go: function () { close("checked-empty"); } }];
      if (source === "bridge") l2.unshift({ label: "Look again in a new tab", go: checkTab });
      buttons(l2);
      return;
    }
    pending = data;
    var note = (source === "bridge" && !s.records) ? " No recorded takes were visible from here. Some browsers, Safari among them, keep recordings separate; choose Look again in a new tab to check." : "";
    say("Found " + s.settings + " Spark settings and " + s.records + " saved items (takes and projects). Copy them here? Anything already saved here is kept as it is." + note);
    var list = [{ label: "Copy to this site", pri: 1, go: doCopy }];
    if (note) list.push({ label: "Look again in a new tab", go: checkTab });
    list.push({ label: "Cancel", go: function () { pending = null; start(); say("Nothing was copied."); } });
    buttons(list);
  }
  function doCopy() {
    if (!pending) return;
    say("Copying…"); buttons([]);
    /* Spark finishes opening its own safe storage a few seconds after load; copy after that. */
    var wait = Math.max(0, 4000 - ((window.performance && performance.now) ? performance.now() : 4000));
    new Promise(function (res) { setTimeout(res, wait); }).then(function () { return window.SparkDeviceData.importAll(pending); }).then(function (r) {
      pending = null; setState("done");
      var t = "Copied " + r.settingsCopied + " settings and " + r.recordsCopied + " saved items.";
      if (r.settingsKept || r.recordsKept) t += " Kept " + (r.settingsKept + r.recordsKept) + " items that were already here.";
      if (r.skipped.length) t += " Not copied: " + r.skipped.join("; ") + ".";
      if (!r.settingsCopied && !r.recordsCopied) {
        say(t);
        buttons([{ label: "Close", pri: 1, go: function () { close(); } }]);
        return;
      }
      /* Reload straight away so Spark opens the copied work before it saves its current
         (empty) state over its safe storage. The originals at trevorgalactic.com are untouched. */
      say(t + " Reopening Spark to show them…");
      setTimeout(function () { try { location.replace(location.pathname + location.search.replace(/([?&])move=1&?/, "$1").replace(/[?&]$/, "") + location.hash); } catch (e) { location.reload(); } }, 600);
    }, function (e) {
      say("The copy did not finish: " + (e && e.message || e) + ". Nothing here was replaced. You can try again or use a backup file.");
      start();
    });
  }
  function check() {
    say("Looking for saved Spark work from trevorgalactic.com/spark in this browser…"); buttons([]);
    needLib().then(readFromMain).then(function (d) { offerCopy(d, "bridge"); }, function () {
      say("This browser did not allow a direct copy. Choose Look again in a new tab, or save a backup file at trevorgalactic.com/spark-device-bridge and load it here.");
      buttons([
        { label: "Look again in a new tab", pri: 1, go: checkTab },
        { label: "Load a backup file", file: loadFile },
        { label: "Not now", go: function () { close("dismissed"); } }
      ]);
    });
  }
  function loadFile(f) {
    say("Reading the backup file…"); buttons([]);
    needLib().then(function () { return f.text(); }).then(function (txt) { offerCopy(window.SparkDeviceData.fromFileJSON(txt), "file"); }, function (e) {
      say("That file could not be read as a Spark backup."); start();
    }).catch(function () { say("That file could not be read as a Spark backup."); start(); });
  }
  window.SparkMove = { version: "1.1.0", open: function () { if (on) needLib().then(open, open); } };
  if (!on) return;
  /* 1.1.0: on a first open the offer waits until the welcome tour, tip, step card and Magic panel are closed,
     so only one card is on screen at a time and Play / Export are never covered by two layers. */
  function busy() {
    var sel = "#ftSkip, #ftNext, #sp2Tip, #sp2Panel, #spmgMake, #sp2Wiz";
    var els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) { var r = els[i].getBoundingClientRect(); if (!els[i].hidden && r.width > 0 && r.height > 0) return true; }
    return false;
  }
  /* HB-116: signed-in users on spark.trevorgalactic.com already have their songs in My Songs cloud sync,
     so the migration offer stays hidden for them (it can still be opened with ?move=1). */
  function signedIn() {
    try {
      var s = JSON.parse(localStorage.getItem("spark-firebase-auth-session-v1") || "null");
      return !!(s && (s.localId || s.idToken || s.uid || s.email));
    } catch (e) { return false; }
  }
  function overlayOpen() {
    var sel = "#ftSkip, #ftNext, #ftCard, #sp2Tip";
    var els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.hidden) continue;
      var cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      var r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return true;
    }
    return false;
  }
  var watchTimer = null;
  function watchOverlays() {
    if (watchTimer) return;
    watchTimer = setInterval(function () {
      if (!box) { clearInterval(watchTimer); watchTimer = null; return; }
      /* never sit on top of the Fairy Tour or Tips: step aside while they are open */
      box.style.visibility = overlayOpen() ? "hidden" : "";
      box.setAttribute("aria-hidden", overlayOpen() ? "true" : "false");
    }, 400);
  }
  function auto() {
    if (!forced && getState()) return;          /* offered once; reopen with ?move=1 */
    if (!forced && signedIn()) return;          /* signed in: songs sync with My Songs cloud */
    if (!forced && (busy() || overlayOpen())) { setTimeout(auto, 800); return; }
    needLib().then(open, open);
  }
  if (document.readyState === "complete") setTimeout(auto, 1200);
  else window.addEventListener("load", function () { setTimeout(auto, 1200); });
})();
