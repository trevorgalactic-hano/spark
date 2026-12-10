/* SPARK-HOST 1.1.0 · Spark at its own address, spark.trevorgalactic.com (prepared Dec 10, 2026)
   Loaded on the line right after the site's age-gate line, before any other script.
   What it does, only when the page is served from a host that starts with "spark.":
   - Files that live on the Spark site (this repo) load from here, unchanged.
   - Root-relative requests for anything that is NOT part of the Spark site (for example
     /gala-infinity.json, /fairy-knowledge.json) are sent to the main site,
     https://trevorgalactic.com, which serves them with CORS "*".
     (The MIDI gallery — /midi/, /midi-gallery.html — IS part of this site since the
     Dec 10, 2026 cutover and is served locally; see isLocal.)
     One copy of each shared file stays on the main site, so nothing goes out of date.
   - Links to other GALA pages (/fairy, /training, /member, the GALA home "/") open on the main site.
     Links to /spark stay in Spark ("/").
   Nothing is collected, tracked, stored or sent by this file. It only rewrites addresses.
   On any other host (trevorgalactic.com/spark, a local copy) it does nothing.
   FAIL OPEN: any error leaves the page exactly as it was. */
(function () {
  "use strict";
  if (window.SparkHost) return;
  var MAIN = "https://trevorgalactic.com";
  var host = "";
  try { host = String(location.hostname || ""); } catch (e) {}
  var on = /^spark\./i.test(host);
  /* LOCAL is filled in by build_subdomain.py with every path this site serves. */
  var LOCAL = /*SPARK_LOCAL_PATHS*/{"/.nojekyll":1,"/404":1,"/404.html":1,"/CNAME":1,"/age-gate.js":1,"/apple-touch-icon.png":1,"/card-band-captain.webp":1,"/card-bolt.webp":1,"/card-hano-dreamer.webp":1,"/card-invisigirl.webp":1,"/card-isabella-light.webp":1,"/card-king-hano.webp":1,"/card-pip.webp":1,"/card-prince-hano.webp":1,"/card-princess-robo.webp":1,"/card-queen-robo.webp":1,"/card-robo-awakened.webp":1,"/card-scribe.webp":1,"/card-spark.webp":1,"/card-star-bot.webp":1,"/card-time-traveler.webp":1,"/card-trevor-star.webp":1,"/fairy-super-intelligence.webp":1,"/favicon-32.png":1,"/favicon.ico":1,"/fonts/barlow-400.woff2":1,"/fonts/barlow-500.woff2":1,"/fonts/barlow-600.woff2":1,"/fonts/barlow-700.woff2":1,"/fonts/orbitron-var.woff2":1,"/gala-logo-clear.png":1,"/gala-selfupdate.js":1,"/gala-wallet-sync.js":1,"/index":1,"/index.html":1,"/member-super-human-head.webp":1,"/reset":1,"/reset.html":1,"/signin":1,"/signin.html":1,"/signup":1,"/signup.html":1,"/spark":1,"/spark-design-dec10.css":1,"/spark-design-dec10.js":1,"/spark-device-data.js":1,"/spark-engine-dec10.js":1,"/spark-engine-select-dec10.js":1,"/spark-engine-v1/spark-clock-worker.js":1,"/spark-engine-v1/spark-clock-worklet.js":1,"/spark-engine-v1/spark-clock.js":1,"/spark-engine-v1/spark-limiter-worklet.js":1,"/spark-engine-v1/spark-meter-worklet.js":1,"/spark-engine-v1/spark-mixer.js":1,"/spark-engine-v1/spark-project.js":1,"/spark-engine-v1/spark-recorder-worklet.js":1,"/spark-engine-v1/spark-recorder.js":1,"/spark-golden-v1.js":1,"/spark-guitar-v1.js":1,"/spark-host-bridge-v1.js":1,"/spark-host.js":1,"/spark-import-v1.js":1,"/spark-instruments-dec7.js":1,"/spark-io-v1.js":1,"/spark-layout-v1.js":1,"/spark-lazy/fimw-askpop-v1.js":1,"/spark-lazy/fimw-brain-v1.js":1,"/spark-lazy/fimw-genie-v1.js":1,"/spark-lazy/fimw-v1.js":1,"/spark-lazy/gala-chat-widget-v1.js":1,"/spark-lazy/gala-fairy-ask-v1.js":1,"/spark-lazy/gala-fairy-model-link-v1.js":1,"/spark-lazy/gala-fairy-pin-v1.js":1,"/spark-lazy/gala-fairy-wisdom-v1.js":1,"/spark-magic-v1.js":1,"/spark-master-v1.js":1,"/spark-move.js":1,"/spark-sound-core-v1.js":1,"/spark-sound-lab-v1.js":1,"/spark-starter-core-v1.js":1,"/spark-ui/spark-shared.css":1,"/spark-ui/spark-shared.js":1,"/spark-voices-v1.js":1,"/spark.html":1,"/style.css":1,"/vendor/supabase-js-2.120.0.min.js":1,"/vendor/supabase-js-LICENSE.txt":1}/*END*/;
  function norm(p) { return String(p || "/").split("#")[0].split("?")[0]; }
  function isLocal(path) {
    var p = norm(path);
    if (p === "/" || p === "/index.html" || p === "/index") return true;
    /* Dec 10, 2026 (Trevor's cutover ruling): the MIDI library lives on the Spark host
       itself — /midi-gallery.html and every /midi/ loop are served from this repo,
       never from the main site. */
    if (p === "/midi-gallery.html" || p.indexOf("/midi/") === 0) return true;
    if (LOCAL[p]) return true;
    if (LOCAL[p.replace(/\/+$/, "")]) return true;
    if (!/\.[a-z0-9]{1,6}$/i.test(p) && LOCAL[p.replace(/\/+$/, "") + ".html"]) return true;
    return false;
  }
  function toMain(u) {
    try { var x = new URL(u, location.href); return MAIN + x.pathname + x.search + x.hash; } catch (e) { return u; }
  }
  /* Returns the address to use for a same-origin URL, or null to leave it alone. */
  function mapRequest(u) {
    try {
      var x = new URL(String(u), location.href);
      if (x.protocol !== "https:" && x.protocol !== "http:") return null; /* blob:, data: keep their own origin rules */
      if (x.origin !== location.origin) return null;
      if (isLocal(x.pathname)) return null;
      return MAIN + x.pathname + x.search + x.hash;
    } catch (e) { return null; }
  }
  function mapLink(href) {
    try {
      var x = new URL(href, location.href);
      if (x.protocol !== "https:" && x.protocol !== "http:") return null;
      if (x.origin !== location.origin) return null;
      var p = x.pathname.replace(/\/+$/, "") || "/";
      if (p === "/spark" || p === "/spark.html") return "/" + x.search + x.hash; /* Spark itself */
      if (p === "/") {
        /* "/" on the Spark site is Spark. The GALA home links in the shared site menu mean the main home. */
        return MAIN + "/";
      }
      if (isLocal(x.pathname)) return null;
      return MAIN + x.pathname + x.search + x.hash;
    } catch (e) { return null; }
  }
  window.SparkHost = { version: "1.1.0", main: MAIN, active: on, isLocal: isLocal, toMain: toMain, mapRequest: mapRequest, mapLink: mapLink };
  if (!on) return;

  try {
    if (window.fetch) {
      var F = window.fetch;
      window.fetch = function (input, init) {
        try {
          if (typeof input === "string" || (window.URL && input instanceof URL)) {
            var m = mapRequest(input); if (m) input = m;
          } else if (input && typeof input.url === "string" && window.Request && input instanceof Request) {
            var m2 = mapRequest(input.url); if (m2) input = new Request(m2, input);
          }
        } catch (e) {}
        return F.call(this, input, init);
      };
    }
  } catch (e) {}
  try {
    var XO = window.XMLHttpRequest && XMLHttpRequest.prototype.open;
    if (XO) XMLHttpRequest.prototype.open = function (method, url) {
      try { var m = mapRequest(url); if (m) { var a = Array.prototype.slice.call(arguments); a[1] = m; return XO.apply(this, a); } } catch (e) {}
      return XO.apply(this, arguments);
    };
  } catch (e) {}

  function fixAnchor(a) {
    try {
      if (!a || a.__sparkHost) return;
      var raw = a.getAttribute("href");
      if (!raw || raw.charAt(0) === "#" || /^(mailto:|tel:|javascript:|blob:|data:)/i.test(raw)) return;
      var m = mapLink(a.href);
      if (m) a.setAttribute("href", m);
      a.__sparkHost = 1;
    } catch (e) {}
  }
  function fixAll(root) {
    try { var list = (root || document).querySelectorAll("a[href]"); for (var i = 0; i < list.length; i++) fixAnchor(list[i]); } catch (e) {}
  }
  /* Catch links added later and any link at the moment it is used. */
  document.addEventListener("click", function (ev) {
    try { var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null; if (a) { a.__sparkHost = 0; fixAnchor(a); } } catch (e) {}
  }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { fixAll(); });
  else fixAll();
  window.addEventListener("load", function () { fixAll(); });
  /* Links that scripts add after load (lazy Fairy/chat panels): fix them as they arrive,
     so open-in-new-tab and long-press also go to trevorgalactic.com. */
  ["auxclick", "contextmenu", "pointerdown"].forEach(function (t) {
    document.addEventListener(t, function (ev) {
      try { var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null; if (a) { a.__sparkHost = 0; fixAnchor(a); } } catch (e) {}
    }, true);
  });
  try {
    if (window.MutationObserver) {
      new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) {
          var r = recs[i];
          if (r.type === "attributes") { if (r.target.tagName === "A") { r.target.__sparkHost = 0; fixAnchor(r.target); } continue; }
          for (var j = 0; j < r.addedNodes.length; j++) {
            var n = r.addedNodes[j];
            if (n.nodeType !== 1) continue;
            if (n.tagName === "A") fixAnchor(n);
            if (n.querySelectorAll) fixAll(n);
          }
        }
      }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
    }
  } catch (e) {}
})();
