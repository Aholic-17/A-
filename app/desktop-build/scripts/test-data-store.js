// data-store.js 的离线测试：不启动 Electron，纯 node 跑
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert')

const store = require('C:/Users/ZHANG/Documents/Footprints/app/desktop-build/data-store.js')

// 可传入一个可写目录（某些受限环境下 %TEMP% 不可写）
const baseDir = process.argv[2]
if (baseDir) fs.mkdirSync(baseDir, { recursive: true })
const root = baseDir
  ? fs.mkdtempSync(path.join(baseDir, 'fp-test-'))
  : fs.mkdtempSync(path.join(os.tmpdir(), 'fp-test-'))
const dir = path.join(root, 'data')
let pass = 0
const ok = (msg) => {
  console.log(`  ✓ ${msg}`)
  pass++
}

console.log(`测试目录: ${root}\n`)

/* 1. 初始状态 */
let st = store.stats(dir)
assert.strictEqual(st.exists, false)
assert.strictEqual(st.travels, 0)
ok('空目录时 stats 不抛错、报告 0 条')

/* 2. 写入足迹（局部更新） */
store.writePatch(dir, { travels: [{ id: 't-1', city: '南京' }, { id: 't-2', city: '杭州' }] })
st = store.stats(dir)
assert.strictEqual(st.travels, 2)
assert.ok(fs.existsSync(path.join(dir, 'data.json')), 'data.json 应存在')
ok('写入 2 条足迹，data.json 落盘')

/* 3. 局部更新不覆盖其它键 */
store.writePatch(dir, { settings: { background: 'natgeo', language: 'zh' } })
const raw = store.read(dir)
assert.strictEqual(raw.travels.length, 2, '写 settings 不该清掉 travels')
assert.strictEqual(raw.settings.background, 'natgeo')
assert.strictEqual(raw.schema, 1)
ok('局部更新互不覆盖（travels / settings 共存）')

/* 4. 原子写：不该留下 .tmp 残file */
const stray = fs.readdirSync(dir).filter((n) => n.includes('.tmp'))
assert.strictEqual(stray.length, 0, `残留临时文件: ${stray.join(',')}`)
ok('原子写没有残留 .tmp 文件')

/* 5. 每日快照 + 轮转（造 10 天历史，只该留 7 份） */
fs.rmSync(path.join(dir, 'backups'), { recursive: true, force: true })
for (let d = 1; d <= 10; d++) {
  store.backupDaily(dir, new Date(2026, 10, d, 12, 0, 0))
}
const backups = store.listBackups(dir)
assert.strictEqual(backups.length, 7, `备份数应为 7，实际 ${backups.length}`)
assert.strictEqual(backups[0], 'data-2026-11-10.json', '最新的应排在最前')
ok(`每日快照轮转正确（10 天 → 留 ${backups.length} 份，最新 ${backups[0]}）`)

/* 6. 同一天重复备份不重复生成 */
const before = store.listBackups(dir).length
store.backupDaily(dir, new Date(2026, 10, 10, 20, 0, 0))
assert.strictEqual(store.listBackups(dir).length, before)
ok('同一天多次保存只生成一份快照')

/* 7. 媒体：写 / 读 / 类型还原 */
const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
store.putMedia(dir, 'm-abc', 'image/png', pngBytes)
const got = store.getMedia(dir, 'm-abc')
assert.ok(got, '应能读回媒体')
assert.strictEqual(got.mime, 'image/png')
assert.deepStrictEqual([...got.bytes], [...pngBytes])
ok('媒体写入/读回，MIME 正确还原')

/* 8. 换扩展名时清掉旧文件 */
store.putMedia(dir, 'm-abc', 'image/jpeg', Buffer.from([0xff, 0xd8, 0xff]))
const mediaFiles = fs.readdirSync(path.join(dir, 'media')).filter((n) => n.startsWith('m-abc.'))
assert.strictEqual(mediaFiles.length, 1, `同一 id 只该有一个文件，实际: ${mediaFiles}`)
assert.strictEqual(store.getMedia(dir, 'm-abc').mime, 'image/jpeg')
ok('覆盖同一 id 且类型变了，旧文件被清掉')

/* 9. 删除 */
assert.strictEqual(store.deleteMedia(dir, 'm-abc'), true)
assert.strictEqual(store.getMedia(dir, 'm-abc'), null)
assert.strictEqual(store.deleteMedia(dir, 'm-not-exist'), false)
ok('媒体删除幂等')

/* 10. 导出 → 导入到另一个目录 */
store.putMedia(dir, 'm-xyz', 'video/mp4', Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]))
const outDir = store.exportTo(dir, root)
assert.ok(fs.existsSync(path.join(outDir, 'data.json')))
assert.ok(fs.existsSync(path.join(outDir, 'media', 'm-xyz.mp4')))
ok(`导出到文件夹: ${path.basename(outDir)}`)

const dir2 = path.join(root, 'data2')
const result = store.importFrom(dir2, outDir)
assert.strictEqual(result.travels, 2)
assert.strictEqual(result.media, 1)
const got2 = store.getMedia(dir2, 'm-xyz')
assert.ok(got2 && got2.mime === 'video/mp4')
ok('导入到新目录：足迹 + 视频都完整迁移')

/* 11. 导入的错误处理 */
const bad = path.join(root, 'bad')
fs.mkdirSync(bad, { recursive: true })
assert.throws(() => store.importFrom(path.join(root, 'data3'), bad), /找不到 data\.json/)
fs.writeFileSync(path.join(bad, 'data.json'), '{ 不是 json')
assert.throws(() => store.importFrom(path.join(root, 'data3'), bad), /内容已损坏/)
fs.writeFileSync(path.join(bad, 'data.json'), '{"settings":{}}')
assert.throws(() => store.importFrom(path.join(root, 'data3'), bad), /缺少 travels/)
ok('导入错误处理：缺文件 / 坏 JSON / 结构不对 都能给出可读报错')

/* 12. 覆盖导入不残留旧数据 */
const dir3 = path.join(root, 'data3')
store.writePatch(dir3, { travels: [{ id: 'old-1' }, { id: 'old-2' }, { id: 'old-3' }] })
store.importFrom(dir3, outDir)
assert.strictEqual(store.stats(dir3).travels, 2, '导入应整体覆盖，不是追加')
ok('导入是整体覆盖，不会追加出重复数据')

console.log(`\n全部通过：${pass} 项`)
fs.rmSync(root, { recursive: true, force: true })
console.log('测试目录已清理')
