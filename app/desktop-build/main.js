/**
 * 旅行足迹 · 桌面版主进程
 *
 * 为什么不是直接 loadFile('app-dist/index.html')：
 * - file:// 属于 opaque origin，Chromium 会禁用 IndexedDB，而照片 / 视频 / 自定义壁纸全靠它存；
 * - file:// 下 fetch 外部 GeoJSON 会被 CORS 拦掉（城市级边界就点不亮了）。
 * 所以起一个只监听 127.0.0.1 的静态服务，让页面跑在正常的 http 源上，
 * localStorage / IndexedDB / fetch / Blob 全部和浏览器里一样工作。
 */
const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require('electron')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const dataStore = require('./data-store')

/**
 * 用户数据目录：%APPDATA%\Footprint
 *
 * 为什么不放在 app.getPath('userData'):
 * 那个路径由 Electron 按 app 名/包名推导，改 productName 就会变；写死一个自己认得、
 * 卸载脚本也认得的位置，才不会因为改名字把用户数据"搬丢"。
 * 可用 FOOTPRINT_DATA_DIR 环境变量覆盖（调试用）。
 */
const DATA_ROOT = process.env.FOOTPRINT_DATA_DIR || path.join(app.getPath('appData'), 'Footprint')

/* ── 调试日志：设置环境变量 FOOTPRINT_DEBUG=1 后会在 resources/app 下写 launch.log ── */
const DEBUG = Boolean(process.env.FOOTPRINT_DEBUG)
function dbg(msg) {
  if (!DEBUG) return
  try {
    fs.appendFileSync(path.join(__dirname, 'launch.log'), `${new Date().toISOString()} ${msg}\n`)
  } catch {
    /* 忽略 */
  }
}

/** app-dist 目录：开发时是本地文件夹，打包后在 app.asar 内（Electron 的 fs 能直接读） */
const DIST_DIR = path.join(__dirname, 'app-dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.map': 'application/json; charset=utf-8',
}

/** 在随机端口上服务静态资源，避免和用户机器上已有的服务抢端口 */
function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let urlPath
      try {
        urlPath = decodeURIComponent(req.url.split('?')[0].split('#')[0])
      } catch {
        urlPath = '/'
      }
      if (urlPath === '/' || urlPath.endsWith('/')) urlPath = '/index.html'

      const filePath = path.join(DIST_DIR, urlPath)
      // 目录穿越防护
      if (!filePath.startsWith(DIST_DIR)) {
        res.writeHead(403).end('Forbidden')
        return
      }

      fs.readFile(filePath, (err, buf) => {
        if (err) {
          // 找不到就回落 index.html（单页应用）
          fs.readFile(path.join(DIST_DIR, 'index.html'), (e2, fallback) => {
            if (e2) {
              res.writeHead(404).end('Not Found')
            } else {
              res.writeHead(200, { 'Content-Type': MIME['.html'] }).end(fallback)
            }
          })
          return
        }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-cache',
        })
        res.end(buf)
      })
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port })
    })
  })
}

/* ── 窗口位置记忆 ── */
const boundsFile = () => path.join(app.getPath('userData'), 'window-bounds.json')

function loadBounds() {
  try {
    return JSON.parse(fs.readFileSync(boundsFile(), 'utf-8'))
  } catch {
    return null
  }
}

function saveBounds(win) {
  try {
    fs.writeFileSync(boundsFile(), JSON.stringify(win.getNormalBounds()))
  } catch {
    /* 忽略 */
  }
}

/* ══════════════ 数据 IPC：把数据落到磁盘，而不是浏览器私有存储 ══════════════ */

function registerIpc() {
  // 全部数据目录都是同步文件 IO，量小（几千条足迹 + 照片原文件），不需要额外线程
  ipcMain.handle('fp:state', () => dataStore.stats(DATA_ROOT))
  ipcMain.handle('fp:read', () => dataStore.read(DATA_ROOT))
  ipcMain.handle('fp:write', (_e, patch) => {
    dataStore.writePatch(DATA_ROOT, patch && typeof patch === 'object' ? patch : {})
    return true
  })

  ipcMain.handle('fp:media-put', (_e, id, mime, bytes) => {
    if (!id) return false
    dataStore.putMedia(DATA_ROOT, String(id), mime, bytes)
    return true
  })
  ipcMain.handle('fp:media-get', (_e, id) => {
    const hit = dataStore.getMedia(DATA_ROOT, String(id))
    // Buffer 过 IPC 会变成 Uint8Array，渲染进程里再拼回 Blob
    return hit ? { mime: hit.mime, bytes: hit.bytes } : null
  })
  ipcMain.handle('fp:media-delete', (_e, id) => dataStore.deleteMedia(DATA_ROOT, String(id)))
  ipcMain.handle('fp:media-ids', () => dataStore.listMediaIds(DATA_ROOT))

  ipcMain.handle('fp:open-dir', async () => {
    fs.mkdirSync(DATA_ROOT, { recursive: true })
    const err = await shell.openPath(DATA_ROOT)
    return err ? { ok: false, error: err } : { ok: true, dir: DATA_ROOT }
  })

  ipcMain.handle('fp:export', async () => {
    const picked = await dialog.showOpenDialog({
      title: '选择导出位置',
      buttonLabel: '导出到这里',
      properties: ['openDirectory', 'createDirectory'],
    })
    if (picked.canceled || !picked.filePaths[0]) return null
    return dataStore.exportTo(DATA_ROOT, picked.filePaths[0])
  })

  ipcMain.handle('fp:import', async () => {
    const picked = await dialog.showOpenDialog({
      title: '选择备份文件夹（里面要有 data.json）',
      buttonLabel: '从这个文件夹导入',
      properties: ['openDirectory'],
    })
    if (picked.canceled || !picked.filePaths[0]) return null
    return dataStore.importFrom(DATA_ROOT, picked.filePaths[0])
  })

  ipcMain.handle('fp:backups', () => dataStore.listBackups(DATA_ROOT))

  dbg(`data root = ${DATA_ROOT}`)
}

const PRODUCT_NAME = '旅行足迹'

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        {
          label: '新建窗口',
          click: () => createWindow(),
        },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'reload' },
        { label: '强制重新加载', role: 'forceReload' },
        { type: 'separator' },
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { type: 'separator' },
        { label: '切换全屏', role: 'togglefullscreen' },
        { label: '开发者工具', role: 'toggleDevTools' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '关于旅行足迹',
          click: () => {
            dialog.showMessageBox({
              type: 'info',
              title: `关于 ${PRODUCT_NAME}`,
              message: `${PRODUCT_NAME} · Footprint`,
              detail: `走遍世界去发现自己\n\n版本 ${app.getVersion()}\n\n你的足迹、随笔与照片全部保存在本机，不会上传到任何服务器。`,
              buttons: ['好'],
            })
          },
        },
        {
          label: '打开数据目录',
          click: () => shell.openPath(app.getPath('userData')),
        },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

const windows = new Set()

function createWindow(port) {
  const saved = loadBounds()
  const win = new BrowserWindow({
    width: saved?.width || 1440,
    height: saved?.height || 900,
    minWidth: 1024,
    minHeight: 640,
    x: saved?.x,
    y: saved?.y,
    icon: path.join(__dirname, 'icon.ico'),
    title: `${PRODUCT_NAME} · Footprint`,
    backgroundColor: '#ffffff',
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  })

  windows.add(win)
  win.on('closed', () => windows.delete(win))

  // 首次渲染完成再显示，避免白屏闪一下
  win.once('ready-to-show', () => win.show())

  win.loadURL(`http://127.0.0.1:${port}/index.html`)

  // 外部链接用系统浏览器打开，别在应用里跳走
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })

  const save = () => saveBounds(win)
  win.on('resize', save)
  win.on('move', save)

  // 禁止在应用内跳转到外部站点（地图外链除外，交给上面处理）
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) {
      event.preventDefault()
      shell.openExternal(url)
    }
  })

  return win
}

const gotLock = app.requestSingleInstanceLock()
dbg(`singleInstanceLock=${gotLock}`)
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = [...windows][0]
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  app.whenReady().then(async () => {
    dbg('app ready')
    app.setName(PRODUCT_NAME)
    buildMenu()
    registerIpc()

    let server
    try {
      const started = await startStaticServer()
      server = started.server
      dbg(`static server port=${started.port}`)
      createWindow(started.port)
      dbg('window created')
    } catch (err) {
      dbg(`START FAILED ${err?.message || err}`)
      dialog.showErrorBox('启动失败', `本地服务无法启动：\n${err?.message || err}`)
      app.quit()
      return
    }

    app.on('before-quit', () => {
      if (server) server.close()
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow(server.address().port)
      }
    })
  })
}

app.on('window-all-closed', () => {
  dbg('all windows closed')
  // Windows / Linux 上关掉所有窗口就退出
  if (process.platform !== 'darwin') app.quit()
})
