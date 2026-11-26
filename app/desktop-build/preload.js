/**
 * 渲染进程 ↔ 主进程的桥
 *
 * 只暴露一组白名单方法，不把 ipcRenderer 整个丢给页面（contextIsolation 保持不变）。
 * 页面侧统一从 src/lib/desktopBridge.ts 取，Web 版拿不到这个对象时自动降级。
 */
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('desktopBridge', {
  available: true,

  /** 数据目录概况：条数、媒体数、占用、备份列表 */
  state: () => ipcRenderer.invoke('fp:state'),
  /** 读全量数据（travels + settings） */
  read: () => ipcRenderer.invoke('fp:read'),
  /** 局部写：{ travels } 或 { settings }，互不覆盖 */
  write: (patch) => ipcRenderer.invoke('fp:write', patch),

  mediaPut: (id, mime, bytes) => ipcRenderer.invoke('fp:media-put', id, mime, bytes),
  mediaGet: (id) => ipcRenderer.invoke('fp:media-get', id),
  mediaDelete: (id) => ipcRenderer.invoke('fp:media-delete', id),
  mediaIds: () => ipcRenderer.invoke('fp:media-ids'),

  /** 在资源管理器里打开数据目录（用户自己复制整个文件夹 = 完整备份） */
  openDataDir: () => ipcRenderer.invoke('fp:open-dir'),
  /** 导出到用户选的文件夹 */
  exportData: () => ipcRenderer.invoke('fp:export'),
  /** 从文件夹导入（覆盖当前数据） */
  importData: () => ipcRenderer.invoke('fp:import'),
  backups: () => ipcRenderer.invoke('fp:backups'),
})

// 页面用它判断「现在是桌面版」，跳过 Service Worker 与安装引导
contextBridge.exposeInMainWorld('desktopEnv', {
  desktop: true,
  version: process.versions.electron,
})
