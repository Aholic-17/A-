/**
 * 备份文件（.json）的读写
 *
 * 为什么要有这一层：
 *  - Web/PWA 版的照片存在浏览器里，拿不出来；但**文字数据**必须能导出，
 *    否则换个浏览器就全丢。
 *  - 同一份 .json 也是「手机 ↔ 电脑」搬数据的载体。
 *  - 兼容裸数组格式：直接从旧版浏览器 console 里 copy 出来的 JSON 也能导进来。
 */
import type { TravelEntry } from '@/types/travel'

export const BACKUP_APP = 'footprints-backup'
export const BACKUP_VERSION = 1

export interface BackupPayload {
  app: string
  version: number
  exportedAt: string
  travels: TravelEntry[]
  settings?: Record<string, unknown>
  /** 来源标记：desktop | web | console */
  source?: string
}

export function buildBackup(
  travels: TravelEntry[],
  settings?: Record<string, unknown>,
  source: 'desktop' | 'web' | 'console' = 'web'
): BackupPayload {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    source,
    travels,
    settings,
  }
}

export function backupFileName(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `旅行足迹-备份-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`
}

/** 触发浏览器下载（桌面版 Electron 也能用，会落到系统下载目录） */
export function downloadJson(filename: string, payload: unknown): void {
  const text = JSON.stringify(payload, null, 2)
  const blob = new Blob([text], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // 立刻撤销会让部分浏览器来不及下载，延后释放
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function isTravelArray(value: unknown): value is TravelEntry[] {
  return (
    Array.isArray(value) &&
    value.every((v) => v && typeof v === 'object' && ('city' in (v as object) || 'id' in (v as object)))
  )
}

/**
 * 解析备份文本。三种形态都收：
 *   1. 本 App 导出的 { app, version, travels }
 *   2. 裸数组 [ {...} ]（旧版 console 手动导出的就是这种）
 *   3. { travels: [...] } 这种没有 app 标记的变体
 */
export function parseBackup(text: string): BackupPayload {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('文件是空的')

  let data: unknown
  try {
    data = JSON.parse(trimmed)
  } catch {
    throw new Error('不是有效的 JSON 文件（可能是选错了文件，或者文件被截断）')
  }

  if (isTravelArray(data)) {
    return {
      app: BACKUP_APP,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      source: 'console',
      travels: data,
    }
  }

  if (data && typeof data === 'object') {
    const obj = data as Partial<BackupPayload>
    if (isTravelArray(obj.travels)) {
      return {
        app: BACKUP_APP,
        version: typeof obj.version === 'number' ? obj.version : BACKUP_VERSION,
        exportedAt: obj.exportedAt || new Date().toISOString(),
        source: typeof obj.source === 'string' ? obj.source : 'web',
        settings: obj.settings,
        travels: obj.travels,
      }
    }
  }

  throw new Error('这个 JSON 里找不到足迹数据（应该有 travels 数组）')
}

/** 弹系统文件选择框，读回文本；取消返回 null */
export function pickJsonFile(): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.style.display = 'none'
    document.body.appendChild(input)

    let settled = false
    const finish = (value: { name: string; text: string } | null) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(value)
    }

    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) return finish(null)
      const reader = new FileReader()
      reader.onload = () => finish({ name: file.name, text: String(reader.result ?? '') })
      reader.onerror = () => finish(null)
      reader.readAsText(file, 'utf-8')
    })

    // 用户在系统对话框里点了取消，不会触发 change —— 靠窗口重新聚焦兜底
    window.addEventListener(
      'focus',
      () => {
        window.setTimeout(() => {
          if (!input.files?.length) finish(null)
        }, 400)
      },
      { once: true }
    )

    input.click()
  })
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let v = bytes
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${units[i]}`
}
