/** 把 Web 构建产物同步到桌面工程内的 app-dist，供 electron-builder 打包 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const src = path.join(here, '..', '..', 'dist')
const dest = path.join(here, '..', 'app-dist')

if (!fs.existsSync(path.join(src, 'index.html'))) {
  console.error('找不到构建产物，请先在项目根目录执行 npm run build：', src)
  process.exit(1)
}

fs.rmSync(dest, { recursive: true, force: true })
fs.cpSync(src, dest, { recursive: true })

const size = (dir) => {
  let total = 0
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    total += e.isDirectory() ? size(p) : fs.statSync(p).size
  }
  return total
}

console.log('已同步', src, '->', dest, `${(size(dest) / 1024).toFixed(1)} KB`)
