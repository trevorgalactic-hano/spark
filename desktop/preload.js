/* Spark Professional Desktop — Safe Preload Bridge */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sparkDesktop', {
  isDesktopApp: true,
  isOfflineBundle: true,
  engine: 'Infinity Engine',
  platform: process.platform,
  arch: process.arch,
  version: '1.1.0',
  openExternal: function (url) {
    return ipcRenderer.invoke('spark:open-external', String(url || ''));
  },
  retryOnline: function () {
    return ipcRenderer.invoke('spark:retry-online');
  }
});
