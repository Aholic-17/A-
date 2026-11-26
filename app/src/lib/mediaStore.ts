/**
 * 媒体文件存储
 *
 * localStorage 只有 5MB 且只能存字符串，直接塞 base64 图片会瞬间爆掉，
 * 因此随笔里的照片/视频只把元数据写进 TravelEntry，真正的 Blob 存在 IndexedDB。
 *
 * 桌面版再加一条：同样的 Blob 会以**普通文件**写到数据目录的 media/ 下。
 * 这样照片不再是浏览器私有数据——能被系统的图片查看器打开、能被备份工具带走、
 * 换机器时整个文件夹复制即可。
 */
import { getBridge } from '@/lib/desktopBridge'

const DB_NAME = 'travel-footprints-media'
const DB_VERSION = 1
const STORE = 'files'

let dbPromise: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

/* ── IndexedDB 底层 ── */

async function idbPut(id: string, blob: Blob): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(blob, id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

async function idbGet(id: string): Promise<Blob | null> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).get(id)
    req.onsuccess = () => resolve((req.result as Blob) ?? null)
    req.onerror = () => reject(req.error)
  })
}

async function idbDelete(id: string): Promise<void> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

/* ── 对外接口 ── */

export async function putMedia(id: string, blob: Blob): Promise<void> {
  await idbPut(id, blob)
  // 桌面版：同时落一份原文件到磁盘（失败不阻断，下次保存还会再来）
  const bridge = getBridge()
  if (bridge) {
    try {
      await bridge.mediaPut(id, blob.type || '', await blob.arrayBuffer())
    } catch {
      /* 忽略：浏览器内的副本仍然可用 */
    }
  }
}

export async function getMedia(id: string): Promise<Blob | null> {
  const cached = await idbGet(id)
  if (cached) return cached

  // IndexedDB 里没有（换了机器 / 清了浏览器数据）→ 从数据目录捞回来
  const bridge = getBridge()
  if (!bridge) return null
  try {
    const hit = await bridge.mediaGet(id)
    if (!hit) return null
    // 从 IPC 拿到的可能是带偏移的视图，切出干净的 ArrayBuffer 再拼 Blob
    const bytes = hit.bytes
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength
    ) as ArrayBuffer
    const blob = new Blob([buffer], { type: hit.mime })
    // 回填到 IndexedDB，下次就不用再走 IPC
    try {
      await idbPut(id, blob)
    } catch {
      /* 回填失败不影响本次读取 */
    }
    return blob
  } catch {
    return null
  }
}

export async function deleteMedia(id: string): Promise<void> {
  await idbDelete(id)
  const bridge = getBridge()
  if (bridge) {
    try {
      await bridge.mediaDelete(id)
    } catch {
      /* 忽略 */
    }
  }
}

/** 列出所有已存的 key，用于清理孤儿文件 */
export async function listMediaKeys(): Promise<string[]> {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).getAllKeys()
    req.onsuccess = () => resolve(req.result.map(String))
    req.onerror = () => reject(req.error)
  })
}

/** 统一生成媒体 id */
export const newMediaId = () =>
  `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/* ── 对象 URL 缓存：避免每次渲染都重新读取 IndexedDB ── */
const urlCache = new Map<string, string>()

export async function mediaUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id)
  if (cached) return cached
  const blob = await getMedia(id)
  if (!blob) return null
  const url = URL.createObjectURL(blob)
  urlCache.set(id, url)
  return url
}

export function revokeMediaUrl(id: string) {
  const url = urlCache.get(id)
  if (url) {
    URL.revokeObjectURL(url)
    urlCache.delete(id)
  }
}

/* ── 自定义壁纸：同一套存储，用固定 key 存一张图 ── */
export const WALLPAPER_KEY = '__wallpaper__'

/** 保存（覆盖）自定义壁纸，返回可直接用作背景的 objectURL */
export async function saveWallpaper(file: Blob): Promise<string> {
  revokeMediaUrl(WALLPAPER_KEY)
  await putMedia(WALLPAPER_KEY, file)
  const url = URL.createObjectURL(file)
  urlCache.set(WALLPAPER_KEY, url)
  return url
}

/** 读取自定义壁纸的 objectURL（没有则 null） */
export async function loadWallpaperUrl(): Promise<string | null> {
  try {
    return await mediaUrl(WALLPAPER_KEY)
  } catch {
    return null
  }
}
