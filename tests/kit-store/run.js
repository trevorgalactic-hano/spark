/* Playwright test for kits/kit-store-engine.js. Run: node tests/kit-store/run.js [chromium|webkit]
   Uses a synthetic test kit served locally. Prints measured results as JSON. */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

function loadPlaywright() {
  const tries = ['playwright', '/workspace/cap-social/poc-strip/node_modules/playwright', '/workspace/cap-social/app/node_modules/playwright'];
  for (const t of tries) { try { return require(t); } catch (_e) {} }
  throw new Error('playwright not found');
}
const pw = loadPlaywright();

function startServer() {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(__dirname, 'server.js')], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', d => { const m = /PORT (\d+)/.exec(String(d)); if (m) resolve({ proc: p, port: Number(m[1]) }); });
    p.on('error', reject);
  });
}

async function runBrowser(name, base) {
  const browser = await pw[name].launch();
  const ctx = await browser.newContext();
  const results = [];
  const external = [];
  ctx.on('request', r => { const u = r.url(); if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith('about:')) external.push(u); });
  const ctl = async (pathname, body) => {
    const r = await fetch(base + pathname, { method: 'POST', body: JSON.stringify(body || {}) });
    return r.json();
  };
  const kitLog = async () => (await ctl('/__test/log')).log.filter(e => e.path !== '/kits/manifest.json');
  const check = (step, ok, detail) => { results.push({ step, pass: !!ok, detail }); };
  let page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto(base + '/__kit-test.html');

  try {
    // 1. list
    const l1 = await page.evaluate(() => window.sparkKitStoreEngine.list());
    const k1 = l1.kits.find(k => k.id === 'test-kit');
    check('list', k1 && k1.version === '1.0.0' && k1.onDevice === false && k1.upToDate === false && l1.kits.length === 1,
      { version: k1 && k1.version, onDevice: k1 && k1.onDevice, upToDate: k1 && k1.upToDate, facadeSeesEngine: await page.evaluate(() => !!window.sparkKitLoader) });

    // resolveProjectKits before download: missing
    const r0 = await page.evaluate(() => window.sparkKitStoreEngine.resolveProjectKits([{ kitId: 'test-kit', kitVersion: '1.0.0', soundId: 'tk-bass' }]));
    check('resolveProjectKits (missing)', r0.missing.length === 1 && r0.refs[0].status === 'missing' && r0.refs[0].fallback === 'built-in', { missing: r0.missing.map(k => k.kitId), status: r0.refs[0].status });

    // 2. download with progress
    await ctl('/__test/config', { slow: { chunkBytes: 16384, delayMs: 4 } });
    await ctl('/__test/reset-log');
    const dl = await page.evaluate(async () => {
      const prog = [];
      const kit = await window.sparkKitStoreEngine.download('test-kit', { onProgress: p => prog.push({ loaded: p.loaded, total: p.total, file: p.file && p.file.path, fileLoaded: p.file && p.file.loaded, phase: p.phase }) });
      const f = await kit.getFile('test-kit/bass.bin');
      return { id: kit.id, version: kit.version, kitVersion: kit.kitVersion, events: prog.length, monotonic: prog.every((p, i) => i === 0 || p.loaded >= prog[i - 1].loaded), last: prog[prog.length - 1], filesSeen: [...new Set(prog.map(p => p.file).filter(Boolean))], bassBytes: f && f.byteLength, total: prog[0] && prog[0].total };
    });
    const log2 = await kitLog();
    check('download with progress', dl.id === 'test-kit' && dl.kitVersion === '1.0.0' && dl.events > 3 && dl.monotonic && dl.last.loaded === dl.last.total && dl.bassBytes === 300000 && log2.length === 3,
      { events: dl.events, monotonic: dl.monotonic, finalLoaded: dl.last.loaded, total: dl.last.total, filesSeen: dl.filesSeen, bassBytes: dl.bassBytes, fileRequests: log2.map(e => e.path + ' ' + e.status) });

    // facade compatibility
    const fac = await page.evaluate(async () => {
      const k = await window.sparkKitLoader.load('test-kit');
      return { onDevice: await window.sparkKitLoader.isOnDevice('test-kit'), sync: window.sparkKitLoader.isOnDeviceSync('test-kit'), id: k && k.id, installed: await window.sparkKitLoader.listInstalled(), usage: await window.sparkKitLoader.getStorageUsage(), list: (await window.sparkKitLoader.list()).kits.length };
    });
    check('kit-loader facade delegates', fac.onDevice === true && fac.id === 'test-kit' && fac.installed.length === 1 && fac.installed[0].version === '1.0.0', fac);

    // 5. cache hit after reload, no refetch (placed here while v1 is installed)
    await ctl('/__test/reset-log');
    await page.reload();
    const hit = await page.evaluate(async () => {
      const k = await window.sparkKitStoreEngine.load('test-kit');
      const f = await window.sparkKitStoreEngine.getFile('test-kit', 'hat.bin');
      const again = await window.sparkKitStoreEngine.download('test-kit');
      const l = await window.sparkKitStoreEngine.list();
      const e = l.kits[0];
      return { loaded: !!k, hatBytes: f && f.byteLength, again: again && again.id, onDevice: e.onDevice, upToDate: e.upToDate };
    });
    const log5 = await kitLog();
    check('cache hit after reload, no refetch', hit.loaded && hit.hatBytes === 20000 && hit.onDevice && hit.upToDate && log5.length === 0, { ...hit, kitFileRequestsAfterReload: log5.length });

    // 6. outdated update fetches only changed files
    await ctl('/__test/config', { version: '1.1.0', slow: null });
    const before = await page.evaluate(async () => { const l = await window.sparkKitStoreEngine.list({ forceRefresh: true }); return l.kits[0]; });
    await ctl('/__test/reset-log');
    const upd = await page.evaluate(async () => {
      const reused = [];
      const k = await window.sparkKitStoreEngine.download('test-kit', { onProgress: p => { if (p.phase === 'reuse' && p.file) reused.push(p.file.path); } });
      const hat = await k.getFile('test-kit/hat.bin');
      const old = await window.sparkKitStoreEngine.load('test-kit', { version: '1.0.0' });
      const oldHat = old && await old.getFile('test-kit/hat.bin');
      const inst = await window.sparkKitStoreEngine.listInstalled();
      return { version: k.version, note: k.note, hatBytes: hat && hat.byteLength, reused, oldKept: !!old, oldHatBytes: oldHat && oldHat.byteLength, storedVersions: inst[0] && inst[0].storedVersions };
    });
    const log6 = await kitLog();
    check('outdated-kit update fetches only changed files', before.updateAvailable === true && upd.version === '1.1.0' && upd.hatBytes === 24000 && log6.length === 2 && !log6.some(e => e.path.endsWith('bass.bin')) && upd.oldKept,
      { listedUpdateAvailable: before.updateAvailable, installedBefore: before.installedVersion, newVersion: upd.version, reused: upd.reused, requests: log6.map(e => e.path + ' ' + e.status), oldVersionKept: upd.oldKept, oldHatBytes: upd.oldHatBytes, storedVersions: upd.storedVersions });

    // 8. resolveProjectKits: on-device, outdated, missing
    const r8 = await page.evaluate(() => window.sparkKitStoreEngine.resolveProjectKits([
      { kitId: 'test-kit', kitVersion: '1.1.0', soundId: 'tk-bass' },
      { kitId: 'test-kit', kitVersion: '1.0.0', soundId: 'tk-drums' },
      { kitId: 'ghost-kit', kitVersion: '1.0.0', soundId: 'x' }
    ]));
    const st = r8.refs.map(r => r.status);
    const r8b = await page.evaluate(() => window.sparkKitStoreEngine.resolveProjectKits([{ kitId: 'test-kit', kitVersion: '0.9.0', soundId: 'nope' }]));
    check('resolveProjectKits', st[0] === 'on-device' && st[1] === 'on-device' && st[2] === 'missing' && r8b.refs[0].status === 'outdated' && r8.refs[0].soundFound === true && r8.refs[1].soundFound === true,
      { statuses: st, pinnedOldVersionStatus: r8.refs[1].status, unknownVersionStatus: r8b.refs[0].status, soundFound: r8.refs.map(r => r.soundFound), missing: r8.missing.map(k => k.kitId), onDevice: r8.onDevice.map(k => k.kitId) });

    // 7. remove
    const rm = await page.evaluate(async () => {
      const res = await window.sparkKitStoreEngine.remove('test-kit');
      return { res, onDevice: await window.sparkKitStoreEngine.isOnDevice('test-kit'), load: await window.sparkKitStoreEngine.load('test-kit'), usage: await window.sparkKitStoreEngine.getStorageUsage() };
    });
    check('remove frees storage', rm.res.removed && rm.onDevice === false && rm.load === null && rm.usage.kitBytes === 0 && rm.usage.partialBytes === 0, rm);

    // 3. interrupted download then resume
    await ctl('/__test/config', { version: '1.0.0', slow: { chunkBytes: 16384, delayMs: 15 }, dropAfter: null });
    await ctl('/__test/reset-log');
    const intr = await page.evaluate(async () => {
      const ac = new AbortController();
      let cancelled = null, cmsg = null;
      try {
        await window.sparkKitStoreEngine.download('test-kit', { signal: ac.signal, onProgress: p => { if (p.file && p.file.path === 'test-kit/bass.bin' && p.file.loaded >= 100000) ac.abort(); } });
      } catch (e) { cancelled = e.name; cmsg = e.message + ' | ' + (e.cause && e.cause.name); }
      const usage = await window.sparkKitStoreEngine.getStorageUsage();
      return { cancelled, cmsg, onDevice: await window.sparkKitStoreEngine.isOnDevice('test-kit'), partialBytes: usage.partialBytes, kitBytes: usage.kitBytes };
    });
    const logA = await kitLog();
    await ctl('/__test/reset-log');
    const res3 = await page.evaluate(async () => {
      const prog = [];
      const k = await window.sparkKitStoreEngine.download('test-kit', { onProgress: p => prog.push(p.loaded) });
      const bass = await k.getFile('test-kit/bass.bin');
      const usage = await window.sparkKitStoreEngine.getStorageUsage();
      return { id: k && k.id, version: k && k.kitVersion, bassBytes: bass && bass.byteLength, partialBytes: usage.partialBytes, kitBytes: usage.kitBytes };
    });
    const logB = await kitLog();
    const bassReq = logB.find(e => e.path.endsWith('bass.bin'));
    check('interrupted download then resume (AbortSignal, Range)', intr.cancelled === 'AbortError' && intr.onDevice === false && intr.partialBytes > 0 && res3.id === 'test-kit' && res3.bassBytes === 300000 && bassReq && bassReq.status === 206 && !logB.some(e => e.path.endsWith('kit.json')) && res3.partialBytes === 0,
      { cancelError: intr.cancelled, cmsg: intr.cmsg, partialBytesAfterCancel: intr.partialBytes, completedKitBytesAfterCancel: intr.kitBytes, requestsBeforeCancel: logA.map(e => e.path + ' ' + e.status + ' sent=' + e.sent), resumeRequests: logB.map(e => e.path + ' ' + e.status + ' range=' + e.range + ' from=' + e.sentFrom), kitBytesAfter: res3.kitBytes });

    // 3b. connection dropped mid-file by the server, then resume
    await page.evaluate(() => window.sparkKitStoreEngine.remove('test-kit'));
    await ctl('/__test/config', { slow: { chunkBytes: 16384, delayMs: 5 }, dropAfter: 120000 });
    await ctl('/__test/reset-log');
    const drop = await page.evaluate(async () => {
      let err = null;
      try { await window.sparkKitStoreEngine.download('test-kit'); } catch (e) { err = e.code || e.name; }
      const u = await window.sparkKitStoreEngine.getStorageUsage();
      return { err, partialBytes: u.partialBytes, onDevice: await window.sparkKitStoreEngine.isOnDevice('test-kit') };
    });
    await ctl('/__test/reset-log');
    const drop2 = await page.evaluate(async () => { const k = await window.sparkKitStoreEngine.download('test-kit'); const b = await k.getFile('bass.bin'); return { id: k && k.id, bassBytes: b && b.byteLength }; });
    const logD = await kitLog();
    const bassD = logD.find(e => e.path.endsWith('bass.bin'));
    check('server connection drop then resume', drop.err === 'NETWORK' && drop.onDevice === false && drop2.id === 'test-kit' && drop2.bassBytes === 300000 && bassD && bassD.status === 206,
      { firstError: drop.err, partialBytesAfterDrop: drop.partialBytes, resumeRequests: logD.map(e => e.path + ' ' + e.status + ' range=' + e.range) });

    // 3c. resume when the server ignores Range (restart that file)
    await page.evaluate(() => window.sparkKitStoreEngine.remove('test-kit'));
    await ctl('/__test/config', { slow: { chunkBytes: 16384, delayMs: 15 }, dropAfter: null, ranges: false });
    const nr1 = await page.evaluate(async () => {
      const ac = new AbortController();
      try { await window.sparkKitStoreEngine.download('test-kit', { signal: ac.signal, onProgress: p => { if (p.file && p.file.path === 'test-kit/bass.bin' && p.file.loaded >= 100000) ac.abort(); } }); } catch (e) { return e.name; }
      return 'no error';
    });
    await ctl('/__test/reset-log');
    const nr2 = await page.evaluate(async () => { const k = await window.sparkKitStoreEngine.download('test-kit'); const b = await k.getFile('bass.bin'); return { id: k && k.id, bassBytes: b && b.byteLength }; });
    const logN = await kitLog();
    check('resume without Range support restarts the file', nr1 === 'AbortError' && nr2.id === 'test-kit' && nr2.bassBytes === 300000 && logN.some(e => e.path.endsWith('bass.bin') && e.status === 200),
      { cancelError: nr1, resumeRequests: logN.map(e => e.path + ' ' + e.status + ' range=' + e.range) });
    await ctl('/__test/config', { ranges: true, slow: null });

    // 4. hash mismatch rejection
    await page.evaluate(() => window.sparkKitStoreEngine.remove('test-kit'));
    await ctl('/__test/config', { corrupt: 'test-kit/hat.bin' });
    await ctl('/__test/reset-log');
    const hm = await page.evaluate(async () => {
      let err = null;
      try { await window.sparkKitStoreEngine.download('test-kit'); } catch (e) { err = { code: e.code, path: e.path }; }
      const u = await window.sparkKitStoreEngine.getStorageUsage();
      return { err, onDevice: await window.sparkKitStoreEngine.isOnDevice('test-kit'), load: await window.sparkKitStoreEngine.load('test-kit'), partialBytes: u.partialBytes };
    });
    await ctl('/__test/config', { corrupt: null });
    const hm2 = await page.evaluate(async () => { const k = await window.sparkKitStoreEngine.download('test-kit'); return { id: k && k.id, onDevice: await window.sparkKitStoreEngine.isOnDevice('test-kit') }; });
    check('hash mismatch rejection', hm.err && hm.err.code === 'HASH_MISMATCH' && hm.onDevice === false && hm.load === null && hm.partialBytes === 0 && hm2.onDevice === true,
      { error: hm.err, onDeviceAfterMismatch: hm.onDevice, partialBytesAfterMismatch: hm.partialBytes, retryAfterFix: hm2 });

    // off-origin base URL refused
    const off = await page.evaluate(() => { try { window.sparkKitStoreEngine.setBaseUrl('https://example.com/kits'); return 'accepted'; } catch (e) { return e.code; } });
    check('off-origin base URL refused', off === 'OFF_ORIGIN', { result: off, offOriginRequestsSeen: external.length });
  } catch (e) {
    results.push({ step: 'exception', pass: false, detail: String(e && e.stack || e) });
  }
  await browser.close();
  return { browser: name, results, pageErrors, offOriginRequests: external };
}

(async () => {
  const which = process.argv[2] ? [process.argv[2]] : ['chromium', 'webkit'];
  const srv = await startServer();
  const base = 'http://127.0.0.1:' + srv.port;
  const all = [];
  try {
    for (const b of which) all.push(await runBrowser(b, base));
  } finally { srv.proc.kill(); }
  const out = JSON.stringify(all, null, 2);
  console.log(out);
  fs.writeFileSync(path.join(__dirname, 'results-' + which.join('-') + '.json'), out);
  process.exit(all.every(b => b.results.every(r => r.pass)) ? 0 : 1);
})();
