/**
 * 旅行足迹 · 本地数据目录
 *
 * 设计目标：
 *  1. 数据是**普通文件**（data.json + media/ 里的照片原文件），不是浏览器私有格式。
 *     整个文件夹复制走 = 完整迁移；任何编辑器都能打开查看。
 *  2. 写入用「临时文件 + rename」的原子方式，写到一半断电不会留下半截 JSON。
 *  3. 每次写入顺带维护一份按天的快照（保留 7 天），误操作还能捞回来。
 *  4. 纯 Node 实现，不依赖 electron —— 这样能脱离 GUI 单独跑测试。
 *
 * 数据目录结构：
 *   <root>/
 *     data.json                    版本化的全量数据（travels + settings）
 *     media/<id>.<ext>             照片 / 视频原文件
 *     backups/data-YYYY-MM-DD.json 每日快照，最多 7 份
 */

const fs = require('node:fs')
const path = require('node:path')

const SCHEMA = 1
const DATA_FILE = 'data.json'
const MEDIA_DIR = 'media'
const BACKUP_DIR = 'backups'
const KEEP_BACKUPS = 7

/* ── MIME ↔ 扩展名 ── */
const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/bmp': 'bmp',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/x-matroska': 'mkv',
  'video/x-msvideo': 'avi',
  'video/3gpp': '3gp',
}
const EXT_TO_MIME = Object.fromEntries(Object.entries(MIME_TO_EXT).map(([m, e]) => [e, m]))

const extOf = (mime) => MIME_TO_EXT[String(mime || '').toLowerCase()] || 'bin'
const mimeOf = (ext) => EXT_TO_MIME[String(ext || '').toLowerCase()] || 'application/octet-stream'

/* ── 路径 ── */
const dataPath = (dir) => path.join(dir, DATA_FILE)
const mediaDir = (dir) => path.join(dir, MEDIA_DIR)
const backupDir = (dir) => path.join(dir, BACKUP_DIR)

function ensure(dir) {
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

/* ── 原子写 ── */
function atomicWriteJson(file, obj) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  try {
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8')
    fs.renameSync(tmp, file)
  } catch (err) {
    try {
      fs.unlinkSync(tmp)
    } catch {
      /* 清理失败无所谓 */
    }
    throw err
  }
}

/* ══════════════ data.json ══════════════ */

function read(dir) {
  try {
    const obj = JSON.parse(fs.readFileSync(dataPath(dir), 'utf8'))
    return obj && typeof obj === 'object' ? obj : null
  } catch {
    return null
  }
}

/**
 * 局部更新：只写你给的那几个键，其余原样保留。
 * 这样「存足迹」和「存设置」互不覆盖。
 */
function writePatch(dir, patch) {
  ensure(dir)
  const current = read(dir) || {}
  const next = {
    ...current,
    ...patch,
    schema: SCHEMA,
    savedAt: Date.now(),
  }
  atomicWriteJson(dataPath(dir), next)
  try {
    backupDaily(dir)
  } catch {
    /* 备份失败不该阻断正常保存 */
  }
  return next
}

/* ══════════════ 每日快照 ══════════════ */

function backupDaily(dir, now = new Date()) {
  if (!fs.existsSync(dataPath(dir))) return null
  ensure(backupDir(dir))
  // 用本地日期，用户看到的时间才对得上
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  const target = path.join(backupDir(dir), `data-${stamp}.json`)
  if (!fs.existsSync(target)) fs.copyFileSync(dataPath(dir), target)

  // 轮转：只留最近 KEEP_BACKUPS 天
  const re = /^data-(\d{4}-\d{2}-\d{2})\.json$/
  const all = fs
    .readdirSync(backupDir(dir))
    .filter((n) => re.test(n))
    .sort()
  while (all.length > KEEP_BACKUPS) {
    const victim = all.shift()
    try {
      fs.unlinkSync(path.join(backupDir(dir), victim))
    } catch {
      /* 删不掉就算了 */
    }
  }
  return target
}

function listBackups(dir) {
  try {
    return fs
      .readdirSync(backupDir(dir))
      .filter((n) => /^data-\d{4}-\d{2}-\d{2}\.json$/.test(n))
      .sort()
      .reverse()
  } catch {
    return []
  }
}

/* ══════════════ 媒体文件 ══════════════ */

function findMediaFile(dir, id) {
  let names
  try {
    names = fs.readdirSync(mediaDir(dir))
  } catch {
    return null
  }
  const hit = names.find((n) => n.startsWith(`${id}.`))
  return hit ? path.join(mediaDir(dir), hit) : null
}

function putMedia(dir, id, mime, bytes) {
  ensure(mediaDir(dir))
  const target = path.join(mediaDir(dir), `${id}.${extOf(mime)}`)
  const old = findMediaFile(dir, id)
  if (old && old !== target) {
    try {
      fs.unlinkSync(old)
    } catch {
      /* 忽略 */
    }
  }
  fs.writeFileSync(target, Buffer.from(bytes))
  return target
}

function getMedia(dir, id) {
  const file = findMediaFile(dir, id)
  if (!file) return null
  return {
    mime: mimeOf(path.extname(file).slice(1)),
    bytes: fs.readFileSync(file),
  }
}

function deleteMedia(dir, id) {
  const file = findMediaFile(dir, id)
  if (!file) return false
  try {
    fs.unlinkSync(file)
    return true
  } catch {
    return false
  }
}

function listMediaIds(dir) {
  try {
    return fs.readdirSync(mediaDir(dir)).map((n) => path.parse(n).name)
  } catch {
    return []
  }
}

/* ══════════════ 导出 / 导入（整个文件夹）══════════════ */

function stampOf(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`
}

/** 导出到用户选定的目录，返回生成的文件夹路径 */
function exportTo(dir, targetRoot) {
  const data = read(dir)
  if (!data) throw new Error('还没有可导出的数据')
  const out = path.join(targetRoot, `Footprints-导出-${stampOf()}`)
  ensure(out)
  fs.copyFileSync(dataPath(dir), path.join(out, DATA_FILE))
  const md = mediaDir(dir)
  if (fs.existsSync(md)) {
    fs.cpSync(md, path.join(out, MEDIA_DIR), { recursive: true })
  }
  return out
}

/** 从备份文件夹导入，覆盖当前数据 */
function importFrom(dir, sourceRoot) {
  const srcFile = path.join(sourceRoot, DATA_FILE)
  if (!fs.existsSync(srcFile)) throw new Error('这个文件夹里找不到 data.json，可能选错了')

  let obj
  try {
    obj = JSON.parse(fs.readFileSync(srcFile, 'utf8'))
  } catch {
    throw new Error('data.json 内容已损坏，无法解析')
  }
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.travels)) {
    throw new Error('data.json 结构不对，缺少 travels 数组')
  }

  ensure(dir)
  atomicWriteJson(dataPath(dir), { ...obj, schema: SCHEMA, savedAt: Date.now() })

  const srcMedia = path.join(sourceRoot, MEDIA_DIR)
  if (fs.existsSync(srcMedia)) {
    ensure(mediaDir(dir))
    fs.cpSync(srcMedia, mediaDir(dir), { recursive: true, force: true })
  }
  return {
    travels: obj.travels.length,
    media: listMediaIds(dir).length,
  }
}

/* ══════════════ 概况（给设置页显示用）══════════════ */

function stats(dir) {
  const data = read(dir)
  let bytes = 0
  try {
    for (const f of fs.readdirSync(mediaDir(dir))) {
      bytes += fs.statSync(path.join(mediaDir(dir), f)).size
    }
  } catch {
    /* 目录不存在 */
  }
  return {
    dir,
    exists: Boolean(data),
    travels: Array.isArray(data?.travels) ? data.travels.length : 0,
    media: listMediaIds(dir).length,
    mediaBytes: bytes,
    savedAt: data?.savedAt ?? null,
    backups: listBackups(dir),
  }
}

module.exports = {
  SCHEMA,
  dataPath,
  mediaDir,
  backupDir,
  ensure,
  read,
  writePatch,
  backupDaily,
  listBackups,
  putMedia,
  getMedia,
  deleteMedia,
  listMediaIds,
  exportTo,
  importFrom,
  stats,
}
