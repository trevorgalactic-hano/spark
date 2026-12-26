/* Spark Professional Desktop — Offline Windows & macOS Electron Shell (Infinity Engine) */
'use strict';

const { app, BrowserWindow, Menu, shell, session, nativeTheme, ipcMain, dialog } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const updaterLib = require('./updater.js');

const ONLINE_URL = 'https://spark.trevorgalactic.com/';
const RELEASES_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest';
const WEB_ROOT = path.resolve(__dirname, 'web');

// Stable local origin: localStorage, IndexedDB (My Songs) and sign-in sessions are keyed by
// origin, which includes the port. A random port on every launch would lose them, so the
// desktop app always serves from the same port (saved in userData/spark-desktop-port.json).
const PREFERRED_PORT = 47821;
const PORT_FILE = 'spark-desktop-port.json';
const UPDATE_RELOAD_PATH = '/__spark-update/reload';
const UPDATE_LATER_PATH = '/__spark-update/later';

const ALLOWED_PERMISSIONS = new Set([
  'media',
  'microphone',
  'audioCapture',
  'midi',
  'midiSysex',
  'clipboard-read',
  'clipboard-sanitized-write',
  'notifications',
  'fullscreen',
  'pointerLock'
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mid': 'audio/midi',
  '.midi': 'audio/midi',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

// Pro low-latency audio & zero-throttling flags for Infinity Engine AudioWorklet
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'WebAudioAutoplay,WebMIDI');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

let mainWindow = null;
let localServer = null;
let localBaseUrl = null;
let updateManager = null;
let updateTimer = null;
let updateStartupTimer = null;
let manualCheckRunning = false;
let pendingBannerSha = null;

function currentWebRoot() {
  if (updateManager) {
    try {
      const root = updateManager.getActiveRoot();
      if (root) return root;
    } catch (_e) {}
  }
  return WEB_ROOT;
}

function readSavedPort() {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), PORT_FILE), 'utf8'));
    const port = Number(data && data.port);
    if (Number.isInteger(port) && port > 1024 && port < 65536) return port;
  } catch (_e) {}
  return null;
}

function savePort(port) {
  try {
    const file = path.join(app.getPath('userData'), PORT_FILE);
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ port: port }) + '\n');
    fs.renameSync(tmp, file);
  } catch (_e) {}
}

function listenOn(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(server.address().port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '127.0.0.1');
  });
}

async function listenStable(server) {
  const saved = readSavedPort();
  const candidates = [];
  if (saved) candidates.push(saved);
  for (let i = 0; i < 20; i++) candidates.push(PREFERRED_PORT + i);
  for (const port of candidates) {
    try {
      const bound = await listenOn(server, port);
      savePort(bound);
      return bound;
    } catch (err) {
      if (!err || (err.code !== 'EADDRINUSE' && err.code !== 'EACCES')) throw err;
    }
  }
  // Last resort: any free port (still saved for the next launch).
  const bound = await listenOn(server, 0);
  savePort(bound);
  return bound;
}

function startLocalServer() {
  return new Promise((resolve, reject) => {
    if (localServer && localBaseUrl) {
      resolve(localBaseUrl);
      return;
    }

    const server = http.createServer((req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        let pathname = decodeURIComponent(reqUrl.pathname || '/');
        if (pathname === '/' || pathname === '') pathname = '/index.html';

        // Strip leading slashes and resolve safely inside WEB_ROOT
        const relPath = pathname.replace(/^\/+/, '');
        const webRoot = currentWebRoot();
        let filePath = path.resolve(webRoot, relPath);

        if (!filePath.startsWith(webRoot + path.sep) && filePath !== webRoot) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }

        fs.stat(filePath, (err, stat) => {
          if (err || !stat) {
            // Fallback to index.html for clean routes without extension
            if (!path.extname(filePath)) {
              const fallback = path.join(webRoot, 'index.html');
              fs.readFile(fallback, (fbErr, fbData) => {
                if (fbErr) {
                  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                  res.end('Not found');
                  return;
                }
                res.writeHead(200, {
                  'Content-Type': 'text/html; charset=utf-8',
                  'Cache-Control': 'no-cache'
                });
                res.end(fbData);
              });
              return;
            }
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not found');
            return;
          }

          if (stat.isDirectory()) {
            filePath = path.join(filePath, 'index.html');
          }

          const ext = path.extname(filePath).toLowerCase();
          const mime = MIME_TYPES[ext] || 'application/octet-stream';

          fs.readFile(filePath, (readErr, data) => {
            if (readErr) {
              res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
              res.end('Read error');
              return;
            }
            res.writeHead(200, {
              'Content-Type': mime,
              'Content-Length': data.length,
              'Cache-Control': 'no-cache'
            });
            if (req.method === 'HEAD') {
              res.end();
            } else {
              res.end(data);
            }
          });
        });
      } catch (_e) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad request');
      }
    });

    listenStable(server).then((port) => {
      localServer = server;
      localBaseUrl = 'http://127.0.0.1:' + port + '/';
      resolve(localBaseUrl);
    }, reject);
  });
}

function isInternalSparkUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol === 'file:') return true;
    const host = u.hostname.toLowerCase();
    return (
      host === '127.0.0.1' ||
      host === 'localhost' ||
      host === 'spark.trevorgalactic.com' ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.googleapis.com') ||
      host === 'accounts.google.com'
    );
  } catch (_e) {
    return false;
  }
}

function loadOfflineFallback(win) {
  if (!win || win.isDestroyed()) return;
  win.loadFile(path.join(__dirname, 'offline.html')).catch(() => {});
}

function configurePermissions() {
  const ses = session.defaultSession;
  if (!ses) return;

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = (details && details.requestingUrl) || (webContents && webContents.getURL()) || '';
    if (ALLOWED_PERMISSIONS.has(permission) && isInternalSparkUrl(origin)) {
      callback(true);
      return;
    }
    callback(false);
  });

  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    if (ALLOWED_PERMISSIONS.has(permission) && isInternalSparkUrl(requestingOrigin || '')) {
      return true;
    }
    return false;
  });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [{
          label: app.name,
          submenu: [
            { role: 'about' },
            { type: 'separator' },
            {
              label: 'Check for Updates…',
              click: () => manualCheckForUpdates()
            },
            { type: 'separator' },
            { role: 'services' },
            { type: 'separator' },
            { role: 'hide' },
            { role: 'hideOthers' },
            { role: 'unhide' },
            { type: 'separator' },
            { role: 'quit' }
          ]
        }]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'New Song',
          accelerator: 'CmdOrCtrl+Alt+N',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents
                .executeJavaScript('window.sparkFileMenuV1 && window.sparkFileMenuV1.newSong ? window.sparkFileMenuV1.newSong() : null')
                .catch(() => {});
            }
          }
        },
        {
          label: 'Save Song',
          accelerator: 'CmdOrCtrl+S',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents
                .executeJavaScript('window.sparkFileMenuV1 && window.sparkFileMenuV1.saveSong ? window.sparkFileMenuV1.saveSong() : null')
                .catch(() => {});
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Check for Updates…',
          click: () => manualCheckForUpdates()
        },
        { type: 'separator' },
        {
          label: 'Reload Studio',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed() && localBaseUrl) {
              mainWindow.loadURL(localBaseUrl);
            }
          }
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Studio',
      submenu: [
        {
          label: 'Open Offline Studio (Infinity Engine)',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed() && localBaseUrl) {
              mainWindow.loadURL(localBaseUrl);
            }
          }
        },
        {
          label: 'Open Spark Web Version in Browser',
          click: () => shell.openExternal(ONLINE_URL)
        },
        {
          label: 'Check for Updates…',
          click: () => manualCheckForUpdates()
        },
        {
          label: 'Download Updates / Releases',
          click: () => shell.openExternal(RELEASES_URL)
        }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac
          ? [{ type: 'separator' }, { role: 'front' }]
          : [{ role: 'close' }])
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function createWindow(startUrl) {
  nativeTheme.themeSource = 'dark';

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'Spark Professional — Infinity Engine',
    backgroundColor: '#0b0b12',
    show: false,
    autoHideMenuBar: false,
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url) return { action: 'deny' };
    if (isInternalSparkUrl(url)) return { action: 'allow' };
    shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (handleUpdateActionUrl(event, url)) return;
    if (!isInternalSparkUrl(url)) {
      event.preventDefault();
      shell.openExternal(url).catch(() => {});
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    if (errorCode === -3) return;
    if (validatedURL && validatedURL.startsWith('file://')) return;
    loadOfflineFallback(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Re-show a pending update banner after the page reloads or navigates.
  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingBannerSha) showUpdateBanner(pendingBannerSha);
  });

  mainWindow.loadURL(startUrl).catch(() => loadOfflineFallback(mainWindow));
}

/* ------------------------------------------------------------------ */
/* Background self-updates                                             */
/* ------------------------------------------------------------------ */

function handleUpdateActionUrl(event, url) {
  let action = null;
  try {
    const u = new URL(url);
    if (localBaseUrl && u.origin === new URL(localBaseUrl).origin &&
        (u.pathname === UPDATE_RELOAD_PATH || u.pathname === UPDATE_LATER_PATH)) {
      action = u.pathname;
    }
  } catch (_e) {}
  if (!action) return false;
  event.preventDefault();
  if (action === UPDATE_RELOAD_PATH) {
    pendingBannerSha = null;
    try {
      if (updateManager) updateManager.activatePendingNow();
    } catch (_e) {}
    if (mainWindow && !mainWindow.isDestroyed() && localBaseUrl) {
      // Same origin, same port: saved songs and sessions stay exactly where they are.
      mainWindow.loadURL(localBaseUrl).catch(() => {});
    }
    return true;
  }
  // Later: keep working; the downloaded update is activated automatically on next launch.
  pendingBannerSha = null;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.executeJavaScript(
      'window.__sparkUpdateLater = true; (function(){var b=document.getElementById("spark-desktop-update-banner"); if(b) b.remove();})();'
    ).catch(() => {});
  }
  return true;
}

function showUpdateBanner(sha) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const js = `(function(){
    if (window.__sparkUpdateLater) return;
    if (document.getElementById('spark-desktop-update-banner')) return;
    var b = document.createElement('div');
    b.id = 'spark-desktop-update-banner';
    b.setAttribute('role', 'status');
    b.setAttribute('aria-live', 'polite');
    b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;display:flex;align-items:center;gap:10px;flex-wrap:wrap;max-width:min(420px,calc(100vw - 32px));padding:12px 14px;border-radius:14px;background:#14141f;color:#f4f4ff;border:1px solid rgba(255,255,255,.16);box-shadow:0 10px 30px rgba(0,0,0,.45);font:14px/1.35 -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;';
    var t = document.createElement('span');
    t.textContent = 'Spark Professional updated — Reload now';
    t.style.cssText = 'flex:1 1 auto;font-weight:600;';
    var reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = 'Reload now';
    reload.style.cssText = 'min-height:44px;min-width:44px;padding:0 14px;border-radius:10px;border:0;background:#7c5cff;color:#fff;font-weight:700;cursor:pointer;';
    var later = document.createElement('button');
    later.type = 'button';
    later.textContent = 'Later';
    later.style.cssText = 'min-height:44px;min-width:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.24);background:transparent;color:#f4f4ff;font-weight:600;cursor:pointer;';
    reload.addEventListener('click', function(){ window.location.href = ${JSON.stringify(UPDATE_RELOAD_PATH)}; });
    later.addEventListener('click', function(){ window.location.href = ${JSON.stringify(UPDATE_LATER_PATH)}; });
    b.appendChild(t); b.appendChild(reload); b.appendChild(later);
    (document.body || document.documentElement).appendChild(b);
  })();`;
  mainWindow.webContents.executeJavaScript(js).catch(() => {});
  void sha;
}

function showManualResult(result) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  let message;
  let detail = '';
  if (!result || result.offline) {
    message = 'You’re offline — using your saved local version';
  } else if (!result.ok) {
    message = 'Spark Professional could not check for updates right now';
    detail = 'Your saved local version is unchanged and continues to work offline.';
  } else if (result.updated) {
    message = 'A new version of Spark Professional has been downloaded';
    detail = 'Choose Reload now in the update banner to use it right away, or Later to apply it the next time Spark opens.';
  } else {
    message = 'Spark Professional is up to date';
  }
  if (result && result.shellUpdateAvailable) {
    detail += (detail ? '\n\n' : '') + 'A newer desktop app release (' + result.latestRelease + ') is available for download from GitHub Releases.';
  }
  const opts = { type: 'info', title: 'Spark Professional Updates', message: message, detail: detail, buttons: ['OK'] };
  dialog.showMessageBox(mainWindow, opts).catch(() => {});
}

async function runUpdateCheck(manual) {
  if (!updateManager) return null;
  const result = await updateManager.checkForUpdates({ manual: !!manual });
  if (result && result.updated && result.sha) {
    pendingBannerSha = result.sha;
    if (mainWindow && !mainWindow.isDestroyed()) {
      // A newly downloaded update should be offered even if an earlier one was deferred with Later.
      try { await mainWindow.webContents.executeJavaScript('window.__sparkUpdateLater = false;'); } catch (_e) {}
    }
    showUpdateBanner(result.sha);
  } else if (result && result.ok && result.state && result.state.pendingSha && !pendingBannerSha) {
    pendingBannerSha = result.state.pendingSha;
    showUpdateBanner(result.state.pendingSha);
  }
  return result;
}

async function manualCheckForUpdates() {
  if (manualCheckRunning) return;
  manualCheckRunning = true;
  try {
    const result = await runUpdateCheck(true);
    if (result && result.updated) return; // banner is the prompt
    showManualResult(result);
  } finally {
    manualCheckRunning = false;
  }
}

function startBackgroundUpdates() {
  if (!updateManager || updateTimer) return;
  // Start after the window has opened so startup stays instant.
  updateStartupTimer = setTimeout(() => { runUpdateCheck(false).catch(() => {}); }, updaterLib.STARTUP_DELAY_MS);
  updateTimer = setInterval(() => { runUpdateCheck(false).catch(() => {}); }, updaterLib.CHECK_INTERVAL_MS);
}

function stopBackgroundUpdates() {
  if (updateStartupTimer) { clearTimeout(updateStartupTimer); updateStartupTimer = null; }
  if (updateTimer) { clearInterval(updateTimer); updateTimer = null; }
}

ipcMain.handle('spark:open-external', (_event, url) => {
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    return shell.openExternal(url);
  }
  return false;
});

ipcMain.handle('spark:retry-online', () => {
  if (mainWindow && !mainWindow.isDestroyed() && localBaseUrl) {
    return mainWindow.loadURL(localBaseUrl).catch(() => loadOfflineFallback(mainWindow));
  }
  return false;
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    configurePermissions();
    buildMenu();
    try {
      updateManager = updaterLib.createUpdateManager({
        userDataDir: app.getPath('userData'),
        bundledRoot: WEB_ROOT,
        appVersion: app.getVersion()
      });
      // Activates any update downloaded earlier ("Later") before the first page load.
      updateManager.selectRootAtStartup();
    } catch (_e) {
      updateManager = null;
    }
    const url = await startLocalServer();
    createWindow(url);
    startBackgroundUpdates();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && localBaseUrl) {
        createWindow(localBaseUrl);
      }
    });
  });

  app.on('before-quit', () => {
    stopBackgroundUpdates();
    if (localServer) {
      try { localServer.close(); } catch (_e) {}
      localServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
