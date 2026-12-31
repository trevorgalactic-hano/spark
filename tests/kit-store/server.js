/* Local static server for the kit-store tests. Serves the repo root plus a
   synthetic test kit under /kits/. Supports HTTP Range, slow chunked delivery,
   mid-file connection drops, hash corruption and request logging.
   Same-origin only; binds to 127.0.0.1. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

function sha(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function seeded(n, seed) {
  const b = Buffer.alloc(n);
  let x = seed >>> 0;
  for (let i = 0; i < n; i++) { x = (x * 1664525 + 1013904223) >>> 0; b[i] = x >>> 24; }
  return b;
}
function kitJson(version, note) {
  return Buffer.from(JSON.stringify({
    schemaVersion: '1.0.0', id: 'test-kit', version, release: 1, title: 'Test Kit', name: 'Test Kit',
    sounds: [{ id: 'tk-bass', name: 'Test Bass', kind: 'instrument', type: 'synth', file: 'test-kit/bass.bin' }],
    instruments: [{ id: 'tk-bass', name: 'Test Bass' }],
    drumKits: [{ id: 'tk-drums', name: 'Test Drums' }],
    clips: [], note
  }, null, 1));
}

const state = {
  version: '1.0.0',
  files: {},
  log: [],
  slow: null,       // { chunkBytes, delayMs }
  dropAfter: null,  // bytes after which to destroy the socket (once)
  corrupt: null,    // path whose bytes get one byte flipped
  ranges: true
};
function buildVersion(v) {
  if (v === '1.0.0') {
    return {
      'test-kit/kit.json': kitJson('1.0.0', 'v1'),
      'test-kit/bass.bin': seeded(300000, 1),
      'test-kit/hat.bin': seeded(20000, 2)
    };
  }
  return {
    'test-kit/kit.json': kitJson('1.1.0', 'v2'),
    'test-kit/bass.bin': seeded(300000, 1),      // unchanged
    'test-kit/hat.bin': seeded(24000, 3)         // changed
  };
}
function setVersion(v) { state.version = v; state.files = buildVersion(v); }
setVersion('1.0.0');

function manifest() {
  const files = Object.keys(state.files).map(p => ({ path: p, bytes: state.files[p].length, sha256: sha(state.files[p]) }));
  return {
    schemaVersion: '1.0.0', libraryVersion: state.version, release: 1, releaseName: 'Test', updatedAt: '2026-12-30',
    releases: [{ id: 'release-1', version: 1, title: 'Test', date: '2026-12-30' }],
    kits: [{
      id: 'test-kit', version: state.version, release: 1, title: 'Test Kit', name: 'Test Kit', path: 'test-kit/kit.json',
      files, totalBytes: files.reduce((s, f) => s + f.bytes, 0)
    }]
  };
}

function sendBuffer(req, res, buf, entry) {
  let body = buf;
  let status = 200;
  let start = 0;
  const range = req.headers.range;
  entry.range = range || null;
  if (range && state.ranges) {
    const m = /^bytes=(\d+)-$/.exec(range);
    if (m) {
      start = Number(m[1]);
      if (start >= buf.length) { res.writeHead(416, { 'Content-Range': 'bytes */' + buf.length }); res.end(); entry.status = 416; return; }
      status = 206;
      body = buf.subarray(start);
      res.setHeader('Content-Range', 'bytes ' + start + '-' + (buf.length - 1) + '/' + buf.length);
    }
  }
  if (state.ranges) res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Length', body.length);
  res.setHeader('Cache-Control', 'no-store');
  res.writeHead(status);
  entry.status = status;
  entry.sentFrom = start;
  if (req.method === 'HEAD') { res.end(); return; }
  const slow = state.slow;
  const drop = state.dropAfter;
  if (!slow && drop == null) { res.end(body); entry.sent = body.length; return; }
  const chunk = slow ? slow.chunkBytes : 16384;
  let off = 0;
  entry.sent = 0;
  const tick = () => {
    if (res.destroyed) return;
    if (drop != null && off >= drop) { state.dropAfter = null; entry.dropped = true; res.socket.destroy(); return; }
    if (off >= body.length) { res.end(); return; }
    const end = Math.min(body.length, off + chunk);
    res.write(body.subarray(off, end));
    entry.sent += end - off;
    off = end;
    setTimeout(tick, slow ? slow.delayMs : 5);
  };
  tick();
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const p = decodeURIComponent(u.pathname);
  if (p.startsWith('/__test/')) {
    let raw = '';
    req.on('data', d => { raw += d; });
    req.on('end', () => {
      const b = raw ? JSON.parse(raw) : {};
      if (p === '/__test/config') {
        if (b.version) setVersion(b.version);
        if ('slow' in b) state.slow = b.slow;
        if ('dropAfter' in b) state.dropAfter = b.dropAfter;
        if ('corrupt' in b) state.corrupt = b.corrupt;
        if ('ranges' in b) state.ranges = !!b.ranges;
      }
      if (p === '/__test/reset-log') state.log = [];
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, log: state.log, version: state.version }));
    });
    return;
  }
  if (p === '/kits/manifest.json') {
    state.log.push({ path: p, method: req.method });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(manifest()));
    return;
  }
  const rel = p.replace(/^\/kits\//, '');
  if (p.startsWith('/kits/') && state.files[rel]) {
    const entry = { path: p, method: req.method };
    state.log.push(entry);
    let buf = state.files[rel];
    if (state.corrupt === rel) { buf = Buffer.from(buf); buf[10] ^= 0xff; entry.corrupted = true; }
    sendBuffer(req, res, buf, entry);
    return;
  }
  if (p === '/__kit-test.html') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><meta charset="utf-8"><title>kit store test</title>' +
      '<script src="/kits/kit-store-engine.js"><\/script><script src="/kits/kit-loader.js"><\/script>');
    return;
  }
  const fp = path.join(ROOT, p);
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
server.listen(0, '127.0.0.1', () => { console.log('PORT ' + server.address().port); });
