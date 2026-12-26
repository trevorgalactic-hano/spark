/* Spark Professional Desktop — Native macOS & Windows Electron Shell */
'use strict';

const { app, BrowserWindow, Menu, shell, session, nativeTheme, ipcMain } = require('electron');
const path = require('path');

const SPARK_URL = 'https://spark.trevorgalactic.com/';
const RELEASES_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest';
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

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'WebAudioAutoplay,WebMIDI');

let mainWindow = null;

function isInternalSparkUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol === 'file:') return true;
    const host = u.hostname.toLowerCase();
    return (
      host === 'spark.trevorgalactic.com' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.googleapis.com') ||
      host === 'accounts.google.com'
    );
  } catch (e) {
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
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(SPARK_URL);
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
          label: 'Open Spark Professional Online',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(SPARK_URL);
          }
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
        ...(isMac ? [{ type: 'separator' }, { role: 'front' }] : [{ role: 'close' }])
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Spark Professional Releases',
          click: () => shell.openExternal(RELEASES_URL)
        },
        {
          label: 'TrevorGalactic.com',
          click: () => shell.openExternal('https://trevorgalactic.com/')
        }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  nativeTheme.themeSource = 'dark';

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Spark Professional',
    backgroundColor: '#060913',
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 14, y: 14 } : undefined,
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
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
    if (errorCode === -3) return; // ERR_ABORTED
    if (validatedURL && validatedURL.startsWith('file://')) return;
    loadOfflineFallback(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(SPARK_URL).catch(() => loadOfflineFallback(mainWindow));
}

ipcMain.handle('spark:open-external', (_event, url) => {
  if (typeof url === 'string' && new RegExp('^https?://', 'i').test(url)) {
    return shell.openExternal(url);
  }
  return false;
});

ipcMain.handle('spark:retry-online', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return mainWindow.loadURL(SPARK_URL).catch(() => loadOfflineFallback(mainWindow));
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

  app.whenReady().then(() => {
    configurePermissions();
    buildMenu();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
