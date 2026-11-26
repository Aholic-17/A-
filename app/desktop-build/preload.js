/** 把「这是桌面版」告诉页面，用于在 Electron 里跳过 Service Worker 注册 */
const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('desktopEnv', {
  desktop: true,
  version: process.versions.electron,
})
