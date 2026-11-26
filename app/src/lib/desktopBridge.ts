/**
 * 桌面端能力桥（Web 版自动降级）
 *
 * 页面里所有「只有桌面版才能做」的事都走这里：数据落盘、打开数据目录、导入导出。
 * Web 版 getBridge() 返回 null，调用方据此走浏览器方案或直接隐藏入口。
 */
import type { TravelEntry } from '@/types/travel'

export interface DesktopDataState {
  dir: string
  exists: boolean
  travels: number
  media: number
  mediaBytes: number
  savedAt: number | null
  backups: string[]
}

export interface DesktopDataFile {
  travels?: TravelEntry[]
  settings?: Record<string, unknown>
  savedAt?: number
  schema?: number
}

export interface DataPatch {
  travels?: TravelEntry[]
  settings?: Record<string, unknown>
}

export interface MediaPayload {
  mime: string
  bytes: Uint8Array
}

export interface DesktopBridge {
  available: true
  state: () => Promise<DesktopDataState>
  read: () => Promise<DesktopDataFile | null>
  write: (patch: DataPatch) => Promise<boolean>
  mediaPut: (id: string, mime: string, bytes: ArrayBuffer) => Promise<boolean>
  mediaGet: (id: string) => Promise<MediaPayload | null>
  mediaDelete: (id: string) => Promise<boolean>
  mediaIds: () => Promise<string[]>
  openDataDir: () => Promise<{ ok: boolean; dir?: string; error?: string }>
  exportData: () => Promise<string | null>
  importData: () => Promise<{ travels: number; media: number } | null>
  backups: () => Promise<string[]>
}

type BridgeHost = {
  desktopBridge?: DesktopBridge
  desktopEnv?: { desktop?: boolean; version?: string }
}

const host = (): BridgeHost | null =>
  typeof window === 'undefined' ? null : (window as unknown as BridgeHost)

export function getBridge(): DesktopBridge | null {
  const b = host()?.desktopBridge
  return b && b.available ? b : null
}

/** 现在是不是跑在桌面客户端里 */
export function isDesktopRuntime(): boolean {
  return Boolean(host()?.desktopEnv?.desktop)
}

/**
 * 把数据镜像到磁盘（不阻塞 UI、不抛错）。
 * 桌面版每次保存都会调用它；Web 版是空操作。
 */
export function mirrorToDisk(patch: DataPatch): void {
  const b = getBridge()
  if (!b) return
  void b.write(patch).catch(() => undefined)
}
