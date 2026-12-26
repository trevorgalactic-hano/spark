/* Spark Professional Desktop — Offline Windows & macOS Electron Shell (Infinity Engine) */
'use strict';

const { app, BrowserWindow, Menu, shell, session, nativeTheme, ipcMain } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ONLINE_URL = 'https://spark.trevorgalactic.com/';
const RELEASES_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest';
const WEB_ROOT = path.resolve(__dirname, 'web');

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
        let filePath = path.resolve(WEB_ROOT, relPath);

        if (!filePath.startsWith(WEB_ROOT + path.sep) && filePath !== WEB_ROOT) {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Forbidden');
          return;
        }

        fs.stat(filePath, (err, stat) => {
          if (err || !stat) {
            // Fallback to index.html for clean routes without extension
            if (!path.extname(filePath)) {
              const fallback = path.join(WEB_ROOT, 'index.html');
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

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      localServer = server;
      localBaseUrl = 'http://127.0.0.1:' + addr.port + '/';
      resolve(localBaseUrl);
    });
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
              label: 'Check for Desktop Updates',
              click: () => shell.openExternal(RELEASES_URL)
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

  mainWindow.loadURL(startUrl).catch(() => loadOfflineFallback(mainWindow));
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
    const url = await startLocalServer();
    createWindow(url);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && localBaseUrl) {
        createWindow(localBaseUrl);
      }
    });
  });

  app.on('before-quit', () => {
    if (localServer) {
      try { localServer.close(); } catch (_e) {}
      localServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
