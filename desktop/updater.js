/* Spark Professional Desktop — Background self-updater (web bundle from GitHub main)
 * Same-origin, zero data loss: the app keeps serving http://127.0.0.1:<stable port>,
 * and updated web files are staged and only activated on the next launch or when the
 * user clicks "Reload now". Pure Node.js ZIP extraction (no OS unzip/tar needed).
 * Zero tracking / analytics: the only network calls are to GitHub to read the latest
 * commit on main, download the source zip, and read the latest release tag.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const REPO = 'trevorgalactic-hano/spark';
const COMMITS_URL = 'https://api.github.com/repos/' + REPO + '/commits/main';
const ZIP_URL = 'https://codeload.github.com/' + REPO + '/zip/refs/heads/main';
const RELEASES_API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const USER_AGENT = 'Spark-Professional-Desktop';
const API_TIMEOUT_MS = 10000;
const DOWNLOAD_TIMEOUT_MS = 120000;
const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const STARTUP_DELAY_MS = 4000;
const MIN_INDEX_BYTES = 10 * 1024;
const MAX_ZIP_BYTES = 400 * 1024 * 1024;
const MAX_ENTRY_BYTES = 200 * 1024 * 1024;

const LIVE_DIR = 'spark-web-live';
const PREV_DIR = 'spark-web-prev';
const STAGING_DIR = 'spark-web-staging';
const PENDING_DIR = 'spark-web-pending';
const EXTRACT_DIR = 'spark-web-extract';
const ZIP_FILE = 'spark-update.zip';
const META_FILE = 'spark-live-meta.json';
const PENDING_META_FILE = 'spark-pending-meta.json';
const BUNDLED_META_FILE = 'spark-build-meta.json';

// Mirrors desktop/scripts/bundle-web.js so an update matches a freshly bundled app.
const EXCLUDE_TOP = new Set([
  '.git', '.github', '.vercel', '.vscode', 'desktop', 'node_modules', 'dist', 'build',
  'test-results', 'playwright-report'
]);
const EXCLUDE_EXT = new Set(['.map', '.bak', '.tmp', '.log']);

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function readJson(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return data && typeof data === 'object' ? data : null;
  } catch (_e) {
    return null;
  }
}

function writeJsonAtomic(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function rmrf(p) {
  try { fs.rmSync(p, { recursive: true, force: true }); } catch (_e) {}
}

function isValidSha(sha) {
  return typeof sha === 'string' && /^[0-9a-f]{7,40}$/i.test(sha);
}

function sameSha(a, b) {
  if (!isValidSha(a) || !isValidSha(b)) return false;
  a = a.toLowerCase();
  b = b.toLowerCase();
  const n = Math.min(a.length, b.length);
  return n >= 7 && a.slice(0, n) === b.slice(0, n);
}

function parseTime(v) {
  const t = Date.parse(v || '');
  return Number.isFinite(t) ? t : 0;
}

/** A web root is valid when index.html is non-empty (>10KB) and the Infinity Engine is present. */
function isValidWebRoot(dir) {
  try {
    const idx = fs.statSync(path.join(dir, 'index.html'));
    if (!idx.isFile() || idx.size <= MIN_INDEX_BYTES) return false;
    const eng = fs.statSync(path.join(dir, 'spark-infinity-engine-v1.js'));
    return eng.isFile() && eng.size > 0;
  } catch (_e) {
    return false;
  }
}

function readBundledMeta(bundledRoot) {
  const meta = readJson(path.join(bundledRoot, BUNDLED_META_FILE)) || {};
  return {
    sha: isValidSha(meta.sha) ? meta.sha.toLowerCase() : null,
    builtAt: meta.builtAt || null,
    version: meta.version || null
  };
}

/* ------------------------------------------------------------------ */
/* Pure Node.js ZIP reader (stored + deflate, ZIP64 aware)              */
/* ------------------------------------------------------------------ */

function findEndOfCentralDirectory(buf) {
  const min = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

function listZipEntries(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('Not a ZIP file');
  const eocd = findEndOfCentralDirectory(buf);
  if (eocd < 0) throw new Error('ZIP end of central directory not found');
  let count = buf.readUInt16LE(eocd + 10);
  let cdOffset = buf.readUInt32LE(eocd + 16);

  if (count === 0xffff || cdOffset === 0xffffffff) {
    // ZIP64: locator sits 20 bytes before the EOCD
    const loc = eocd - 20;
    if (loc >= 0 && buf.readUInt32LE(loc) === 0x07064b50) {
      const z64 = Number(buf.readBigUInt64LE(loc + 8));
      if (z64 >= 0 && z64 + 56 <= buf.length && buf.readUInt32LE(z64) === 0x06064b50) {
        count = Number(buf.readBigUInt64LE(z64 + 32));
        cdOffset = Number(buf.readBigUInt64LE(z64 + 48));
      }
    }
  }

  const entries = [];
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Corrupt ZIP central directory');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    let compSize = buf.readUInt32LE(p + 20);
    let uncompSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const extAttr = buf.readUInt32LE(p + 38);
    let localOffset = buf.readUInt32LE(p + 42);
    const nameBuf = buf.subarray(p + 46, p + 46 + nameLen);
    const name = nameBuf.toString('utf8');

    if (uncompSize === 0xffffffff || compSize === 0xffffffff || localOffset === 0xffffffff) {
      let e = p + 46 + nameLen;
      const extraEnd = e + extraLen;
      while (e + 4 <= extraEnd) {
        const id = buf.readUInt16LE(e);
        const size = buf.readUInt16LE(e + 2);
        if (id === 0x0001) {
          let q = e + 4;
          if (uncompSize === 0xffffffff) { uncompSize = Number(buf.readBigUInt64LE(q)); q += 8; }
          if (compSize === 0xffffffff) { compSize = Number(buf.readBigUInt64LE(q)); q += 8; }
          if (localOffset === 0xffffffff) { localOffset = Number(buf.readBigUInt64LE(q)); q += 8; }
          break;
        }
        e += 4 + size;
      }
    }

    const unixMode = (extAttr >>> 16) & 0xffff;
    const isSymlink = (unixMode & 0xf000) === 0xa000;
    entries.push({ name, flags, method, crc, compSize, uncompSize, localOffset, isSymlink });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function readZipEntry(buf, entry) {
  const lo = entry.localOffset;
  if (lo + 30 > buf.length || buf.readUInt32LE(lo) !== 0x04034b50) throw new Error('Corrupt ZIP local header');
  const nameLen = buf.readUInt16LE(lo + 26);
  const extraLen = buf.readUInt16LE(lo + 28);
  const start = lo + 30 + nameLen + extraLen;
  const end = start + entry.compSize;
  if (end > buf.length) throw new Error('Truncated ZIP entry');
  if (entry.uncompSize > MAX_ENTRY_BYTES) throw new Error('ZIP entry too large');
  const raw = buf.subarray(start, end);
  let out;
  if (entry.method === 0) out = Buffer.from(raw);
  else if (entry.method === 8) out = zlib.inflateRawSync(raw, { maxOutputLength: MAX_ENTRY_BYTES });
  else throw new Error('Unsupported ZIP compression method ' + entry.method);
  if (entry.uncompSize && out.length !== entry.uncompSize) throw new Error('ZIP entry size mismatch');
  if (typeof zlib.crc32 === 'function' && (zlib.crc32(out) >>> 0) !== (entry.crc >>> 0)) {
    throw new Error('ZIP entry checksum mismatch');
  }
  return out;
}

function safeRelativePath(rel) {
  if (!rel || rel.indexOf('\0') !== -1) return null;
  const parts = rel.split('/');
  const clean = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') return null;
    if (/^[a-zA-Z]:$/.test(part)) return null;
    clean.push(part);
  }
  return clean.length ? clean : null;
}

function isExcluded(parts) {
  const top = parts[0];
  if (EXCLUDE_TOP.has(top)) return true;
  for (const part of parts) {
    if (part.startsWith('.') && part !== '.nojekyll') return true;
  }
  const ext = path.extname(parts[parts.length - 1]).toLowerCase();
  return EXCLUDE_EXT.has(ext);
}

/**
 * Extract only the Spark web files from a GitHub source zipball into destDir.
 * Strips the zipball's single top-level folder (e.g. "spark-main/").
 * Returns { files, skipped }.
 */
function extractWebZip(zipInput, destDir) {
  const buf = Buffer.isBuffer(zipInput) ? zipInput : fs.readFileSync(zipInput);
  const entries = listZipEntries(buf);

  // Detect a shared single top-level directory.
  let topDir = null;
  let shared = true;
  for (const e of entries) {
    const n = e.name.replace(/\\/g, '/');
    const slash = n.indexOf('/');
    if (slash <= 0) { shared = false; break; }
    const t = n.slice(0, slash);
    if (topDir === null) topDir = t;
    else if (topDir !== t) { shared = false; break; }
  }
  if (!shared) topDir = null;

  rmrf(destDir);
  fs.mkdirSync(destDir, { recursive: true });
  const destResolved = path.resolve(destDir);
  let files = 0;
  let skipped = 0;

  for (const e of entries) {
    let name = e.name.replace(/\\/g, '/');
    if (name.endsWith('/')) continue; // directory
    if (e.isSymlink) { skipped++; continue; }
    if (e.flags & 0x1) throw new Error('Encrypted ZIP entries are not supported');
    if (topDir && name.startsWith(topDir + '/')) name = name.slice(topDir.length + 1);
    const parts = safeRelativePath(name);
    if (!parts) { skipped++; continue; }
    if (isExcluded(parts)) { skipped++; continue; }
    const target = path.resolve(destResolved, ...parts);
    if (!target.startsWith(destResolved + path.sep)) { skipped++; continue; }
    const data = readZipEntry(buf, e);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
    files++;
  }
  return { files, skipped };
}

/* ------------------------------------------------------------------ */
/* Network                                                             */
/* ------------------------------------------------------------------ */

async function fetchWithTimeout(url, timeoutMs, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: Object.assign({ 'User-Agent': USER_AGENT }, headers || {}),
      redirect: 'follow',
      signal: controller.signal
    });
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status + ' for ' + url);
      err.httpStatus = res.status;
      throw err;
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLatestCommit(url) {
  const res = await fetchWithTimeout(url || COMMITS_URL, API_TIMEOUT_MS, {
    Accept: 'application/vnd.github+json'
  });
  const json = await res.json();
  const sha = json && typeof json.sha === 'string' ? json.sha.toLowerCase() : '';
  if (!isValidSha(sha)) throw new Error('Unexpected commit response');
  const date = json.commit && (json.commit.committer && json.commit.committer.date || json.commit.author && json.commit.author.date) || null;
  return { sha, date };
}

async function downloadZip(url, destFile) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const res = await fetch(url || ZIP_URL, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal: controller.signal
    });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' downloading update');
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_ZIP_BYTES) throw new Error('Update download too large');
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_ZIP_BYTES) throw new Error('Update download too large');
    if (buf.length < 22 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error('Downloaded file is not a ZIP');
    fs.writeFileSync(destFile, buf);
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.\-+]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split(/[.\-+]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

async function fetchLatestRelease(url) {
  const res = await fetchWithTimeout(url || RELEASES_API_URL, API_TIMEOUT_MS, {
    Accept: 'application/vnd.github+json'
  });
  const json = await res.json();
  return { tag: json && json.tag_name ? String(json.tag_name) : null, url: json && json.html_url ? String(json.html_url) : null };
}

/* ------------------------------------------------------------------ */
/* Update manager                                                      */
/* ------------------------------------------------------------------ */

/**
 * options:
 *  userDataDir   – app.getPath('userData')
 *  bundledRoot   – bundled desktop/web directory
 *  appVersion    – desktop shell version
 *  commitsUrl, zipUrl, releasesUrl – overrides (testing)
 *  log           – optional logger
 */
function createUpdateManager(options) {
  const userDataDir = options.userDataDir;
  const bundledRoot = options.bundledRoot;
  const appVersion = options.appVersion || null;
  const commitsUrl = options.commitsUrl || COMMITS_URL;
  const zipUrl = options.zipUrl || ZIP_URL;
  const releasesUrl = options.releasesUrl || RELEASES_API_URL;
  const log = typeof options.log === 'function' ? options.log : function () {};

  const P = (name) => path.join(userDataDir, name);
  let active = null; // { root, source: 'live'|'bundled', sha }
  let running = null;
  let timer = null;
  let startupTimer = null;

  function ensureUserData() {
    fs.mkdirSync(userDataDir, { recursive: true });
  }

  function liveMeta() {
    const m = readJson(P(META_FILE));
    if (!m || !isValidSha(m.sha)) return null;
    return m;
  }

  /** Decide which web root to serve. Called once at startup, before the server starts. */
  function selectRootAtStartup() {
    ensureUserData();
    applyPendingAtStartup();
    const bundled = readBundledMeta(bundledRoot);
    const live = P(LIVE_DIR);
    const meta = liveMeta();
    let useLive = false;
    if (isValidWebRoot(live) && meta) {
      if (!bundled.sha) {
        useLive = true;
      } else if (sameSha(meta.sha, bundled.sha)) {
        useLive = true;
      } else {
        // A newly installed desktop build may be newer than the previously downloaded copy.
        const liveTime = parseTime(meta.commitDate) || parseTime(meta.updatedAt);
        const builtTime = parseTime(bundled.builtAt);
        useLive = !(builtTime && liveTime && builtTime > liveTime);
      }
    }
    if (!useLive && fs.existsSync(live) && !isValidWebRoot(live)) {
      // Corrupt live copy: fall back to the previous good copy if there is one.
      if (isValidWebRoot(P(PREV_DIR)) && meta) {
        try {
          rmrf(live);
          fs.renameSync(P(PREV_DIR), live);
          useLive = true;
        } catch (_e) { useLive = false; }
      }
    }
    active = useLive
      ? { root: live, source: 'live', sha: meta ? meta.sha : null }
      : { root: bundledRoot, source: 'bundled', sha: bundled.sha };
    return active;
  }

  function getActiveRoot() {
    if (!active) selectRootAtStartup();
    if (active.source === 'live' && !isValidWebRoot(active.root)) {
      active = { root: bundledRoot, source: 'bundled', sha: readBundledMeta(bundledRoot).sha };
    }
    return active.root;
  }

  function getState() {
    if (!active) selectRootAtStartup();
    const pending = readJson(P(PENDING_META_FILE));
    return {
      source: active.source,
      root: active.root,
      sha: active.sha,
      bundledSha: readBundledMeta(bundledRoot).sha,
      pendingSha: pending && isValidSha(pending.sha) && isValidWebRoot(P(PENDING_DIR)) ? pending.sha : null
    };
  }

  /** Promote a pending (downloaded, not yet activated) update into spark-web-live. */
  function promotePending() {
    const pendingDir = P(PENDING_DIR);
    const pendingMeta = readJson(P(PENDING_META_FILE));
    if (!pendingMeta || !isValidSha(pendingMeta.sha) || !isValidWebRoot(pendingDir)) {
      if (fs.existsSync(pendingDir)) rmrf(pendingDir);
      rmrf(P(PENDING_META_FILE));
      return null;
    }
    const live = P(LIVE_DIR);
    const prev = P(PREV_DIR);
    try {
      rmrf(prev);
      if (fs.existsSync(live)) fs.renameSync(live, prev);
      fs.renameSync(pendingDir, live);
      if (!isValidWebRoot(live)) throw new Error('Activated update failed validation');
      writeJsonAtomic(P(META_FILE), {
        sha: pendingMeta.sha,
        updatedAt: new Date().toISOString(),
        commitDate: pendingMeta.commitDate || null,
        version: pendingMeta.version || appVersion || null
      });
      rmrf(P(PENDING_META_FILE));
      return pendingMeta.sha;
    } catch (err) {
      // Roll back to the previous good copy.
      try {
        if (!fs.existsSync(live) && fs.existsSync(prev)) fs.renameSync(prev, live);
      } catch (_e) {}
      log('promote failed: ' + (err && err.message));
      return null;
    }
  }

  function applyPendingAtStartup() {
    if (fs.existsSync(P(PENDING_DIR)) || fs.existsSync(P(PENDING_META_FILE))) promotePending();
    rmrf(P(STAGING_DIR));
    rmrf(P(EXTRACT_DIR));
  }

  /** Activate the pending update now (user clicked "Reload now"). */
  function activatePendingNow() {
    const sha = promotePending();
    if (!sha) return { activated: false };
    active = { root: P(LIVE_DIR), source: 'live', sha };
    return { activated: true, sha };
  }

  function currentSha() {
    const pending = readJson(P(PENDING_META_FILE));
    if (pending && isValidSha(pending.sha) && isValidWebRoot(P(PENDING_DIR))) return pending.sha;
    if (!active) selectRootAtStartup();
    if (active.source === 'live') {
      const meta = liveMeta();
      if (meta) return meta.sha;
    }
    return active.sha;
  }

  async function checkShellRelease() {
    try {
      const rel = await fetchLatestRelease(releasesUrl);
      if (rel.tag && appVersion && compareVersions(rel.tag, appVersion) > 0) {
        return { shellUpdateAvailable: true, latestRelease: rel.tag, releaseUrl: rel.url };
      }
      return { shellUpdateAvailable: false, latestRelease: rel.tag };
    } catch (_e) {
      return { shellUpdateAvailable: false, latestRelease: null };
    }
  }

  async function doCheck(opts) {
    const manual = !!(opts && opts.manual);
    ensureUserData();
    let latest;
    try {
      latest = await fetchLatestCommit(commitsUrl);
    } catch (err) {
      return { ok: false, offline: true, manual, error: err && err.message, state: getState() };
    }

    const shell = manual ? await checkShellRelease() : { shellUpdateAvailable: false };
    const cur = currentSha();
    if (cur && sameSha(cur, latest.sha)) {
      return Object.assign({ ok: true, upToDate: true, updated: false, sha: latest.sha, manual, state: getState() }, shell);
    }

    const zipPath = P(ZIP_FILE);
    const extractDir = P(EXTRACT_DIR);
    const stagingDir = P(STAGING_DIR);
    try {
      const buf = await downloadZip(zipUrl, zipPath);
      const ex = extractWebZip(buf, extractDir);
      if (!isValidWebRoot(extractDir)) throw new Error('Downloaded update failed validation');
      rmrf(stagingDir);
      fs.renameSync(extractDir, stagingDir);
      if (!isValidWebRoot(stagingDir)) throw new Error('Staged update failed validation');
      // Stage as pending: the running session keeps serving its current files.
      rmrf(P(PENDING_DIR));
      fs.renameSync(stagingDir, P(PENDING_DIR));
      writeJsonAtomic(P(PENDING_META_FILE), {
        sha: latest.sha,
        commitDate: latest.date || null,
        downloadedAt: new Date().toISOString(),
        version: appVersion || null
      });
      rmrf(zipPath);
      return Object.assign({
        ok: true, upToDate: false, updated: true, pending: true, sha: latest.sha,
        files: ex.files, manual, state: getState()
      }, shell);
    } catch (err) {
      rmrf(extractDir);
      rmrf(stagingDir);
      rmrf(zipPath);
      const msg = err && err.message ? err.message : String(err);
      const network = /fetch failed|abort|network|ENOTFOUND|ECONN|ETIMEDOUT|HTTP 5/i.test(msg) || (err && err.name === 'AbortError');
      return Object.assign({ ok: false, offline: !!network, updated: false, manual, error: msg, state: getState() }, shell);
    }
  }

  /** Run an update check; concurrent calls share one run. Never throws. */
  function checkForUpdates(opts) {
    if (running) return running;
    running = doCheck(opts || {})
      .catch((err) => ({ ok: false, offline: true, error: err && err.message }))
      .finally(() => { running = null; });
    return running;
  }

  return {
    selectRootAtStartup,
    getActiveRoot,
    getState,
    activatePendingNow,
    checkForUpdates,
    checkShellRelease,
    paths: { live: P(LIVE_DIR), prev: P(PREV_DIR), pending: P(PENDING_DIR), meta: P(META_FILE) }
  };
}

module.exports = {
  createUpdateManager,
  extractWebZip,
  listZipEntries,
  isValidWebRoot,
  compareVersions,
  sameSha,
  COMMITS_URL,
  ZIP_URL,
  RELEASES_API_URL,
  CHECK_INTERVAL_MS,
  STARTUP_DELAY_MS,
  USER_AGENT
};
