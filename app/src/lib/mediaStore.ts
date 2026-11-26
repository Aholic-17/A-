/**
 * 媒体文件存储：IndexedDB
 * localStorage 只有 5MB 且只能存字符串，直接塞 base64 图片会瞬间爆掉，
 * 因此随笔里的照片/视频只把元数据写进 TravelEntry，真正的 Blob 存在 IndexedDB。
 */

const DB_NAME = 'travel-footprints-media';
const DB_VERSION = 1;
const STORE = 'files';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function putMedia(id: string, blob: Blob): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getMedia(id: string): Promise<Blob | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve((req.result as Blob) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteMedia(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** 列出所有已存的 key，用于清理孤儿文件 */
export async function listMediaKeys(): Promise<string[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAllKeys();
    req.onsuccess = () => resolve(req.result.map(String));
    req.onerror = () => reject(req.error);
  });
}

/** 统一生成媒体 id */
export const newMediaId = () =>
  `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/* ── 对象 URL 缓存：避免每次渲染都重新读取 IndexedDB ── */
const urlCache = new Map<string, string>();

export async function mediaUrl(id: string): Promise<string | null> {
  const cached = urlCache.get(id);
  if (cached) return cached;
  const blob = await getMedia(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urlCache.set(id, url);
  return url;
}

export function revokeMediaUrl(id: string) {
  const url = urlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
}

/* ── 自定义壁纸：同一套 IndexedDB，用固定 key 存一张图 ── */
export const WALLPAPER_KEY = '__wallpaper__';

/** 保存（覆盖）自定义壁纸，返回可直接用作背景的 objectURL */
export async function saveWallpaper(file: Blob): Promise<string> {
  revokeMediaUrl(WALLPAPER_KEY);
  await putMedia(WALLPAPER_KEY, file);
  const url = URL.createObjectURL(file);
  urlCache.set(WALLPAPER_KEY, url);
  return url;
}

/** 读取自定义壁纸的 objectURL（没有则 null） */
export async function loadWallpaperUrl(): Promise<string | null> {
  try {
    return await mediaUrl(WALLPAPER_KEY);
  } catch {
    return null;
  }
}
