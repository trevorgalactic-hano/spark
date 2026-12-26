#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.resolve(__dirname, '..', 'web');

const EXCLUDE_TOP = new Set([
  '.git',
  '.github',
  '.vercel',
  '.vscode',
  'desktop',
  'node_modules',
  'dist',
  'build',
  'test-results',
  'playwright-report'
]);

const EXCLUDE_EXT = new Set(['.map', '.bak', '.tmp', '.log']);

function copyRecursive(src, dest, isRoot) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (isRoot && EXCLUDE_TOP.has(entry)) continue;
      if (entry.startsWith('.') && entry !== '.nojekyll') continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry), false);
    }
  } else if (stat.isFile()) {
    const ext = path.extname(src).toLowerCase();
    if (EXCLUDE_EXT.has(ext)) return;
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
copyRecursive(REPO_ROOT, OUT_DIR, true);

const countFiles = (dir) => {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += countFiles(path.join(dir, e.name));
    else n++;
  }
  return n;
};

// Record the bundled commit so the desktop updater knows which version ships inside the app.
function bundledSha() {
  if (process.env.GITHUB_SHA && /^[0-9a-f]{40}$/i.test(process.env.GITHUB_SHA)) return process.env.GITHUB_SHA.toLowerCase();
  try {
    return require('child_process').execSync('git rev-parse HEAD', { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().toLowerCase();
  } catch (_e) {
    return null;
  }
}
function bundledDate(sha) {
  try {
    const d = require('child_process').execSync('git show -s --format=%cI HEAD', { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (d) return d;
  } catch (_e) {}
  return new Date().toISOString();
}
const buildSha = bundledSha();
let buildVersion = null;
try { buildVersion = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8')).version || null; } catch (_e) {}
fs.writeFileSync(path.join(OUT_DIR, 'spark-build-meta.json'), JSON.stringify({
  sha: buildSha,
  builtAt: bundledDate(buildSha),
  version: buildVersion
}, null, 2) + '\n');

console.log('[bundle-web] Bundled ' + countFiles(OUT_DIR) + ' files into ' + OUT_DIR);
