/*!
 * GALA♾️ Spark Engine v1 — spark-clock-worker.js
 * Dedicated Worker tick source for spark-clock.js.
 *
 * Runs a drift-corrected setTimeout loop off the main thread and posts
 * {type:'tick', seq, t, gap} messages. Worker timers are not delayed by
 * main-thread script/layout work and are not subject to the page's own
 * timer throttling, so the tick *source* stays regular. Delivery of the
 * message to the main thread can still be delayed by main-thread work;
 * spark-clock.js absorbs that with adaptive lookahead.
 *
 * Protocol (main -> worker):
 *   {type:'start', interval:ms}   start or retune the tick loop
 *   {type:'interval', interval:ms}
 *   {type:'stop'}
 *   {type:'ping', id}             -> {type:'pong', id, t}
 * Protocol (worker -> main):
 *   {type:'tick', seq, t, gap}    t = worker performance.now(), gap = ms since previous tick
 *
 * NOTE: spark-clock.js embeds an equivalent copy of this loop for the Blob
 * fallback (CSP / file:// cases). Keep the two in sync.
 */
'use strict';
(function (scope) {
  var MIN_INTERVAL = 4;
  var MAX_INTERVAL = 100;
  var interval = 25;
  var running = false;
  var timer = null;
  var seq = 0;
  var nextDue = 0;
  var lastTick = 0;

  function clampInterval(ms) {
    ms = Number(ms);
    if (!isFinite(ms)) return 25;
    return Math.max(MIN_INTERVAL, Math.min(MAX_INTERVAL, ms));
  }

  function loop() {
    if (!running) return;
    var now = scope.performance.now();
    var gap = lastTick ? now - lastTick : 0;
    lastTick = now;
    seq += 1;
    scope.postMessage({ type: 'tick', seq: seq, t: now, gap: gap });
    nextDue += interval;
    // If we fell more than one interval behind (OS stall), re-phase instead of bursting.
    if (nextDue < now) nextDue = now + interval;
    timer = scope.setTimeout(loop, Math.max(0, nextDue - scope.performance.now()));
  }

  scope.onmessage = function (e) {
    var m = (e && e.data) || {};
    if (m.type === 'start') {
      interval = clampInterval(m.interval);
      if (!running) {
        running = true;
        lastTick = 0;
        nextDue = scope.performance.now();
        loop();
      }
    } else if (m.type === 'interval') {
      interval = clampInterval(m.interval);
    } else if (m.type === 'stop') {
      running = false;
      if (timer !== null) scope.clearTimeout(timer);
      timer = null;
    } else if (m.type === 'ping') {
      scope.postMessage({ type: 'pong', id: m.id, t: scope.performance.now() });
    }
  };
})(self);
