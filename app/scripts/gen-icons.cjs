/**
 * 生成 PWA 图标（纯 Node 实现，无第三方依赖）
 * 设计：墨炭底色 + 黑金图钉，圆角方形；maskable 版本留出安全区
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ── CRC32 ──────────────────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // 每行前加 filter type 0
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── 颜色 ────────────────────────────────────────────────────────────
const INK = [0x20, 0x1e, 0x1b];
const GOLD = [0xb8, 0x93, 0x5a];

function roundedRectInside(x, y, w, h, r) {
  // 归一化坐标 (0..1)，判断点是否落在圆角矩形内
  const cx = Math.min(Math.max(x, r), w - r);
  const cy = Math.min(Math.max(y, r), h - r);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function insidePin(x, y, scale) {
  // 以 (0.5,0.5) 为中心，scale 控制大小
  const px = (x - 0.5) / scale + 0.5;
  const py = (y - 0.5) / scale + 0.5;

  // 头：圆
  const hx = px - 0.5;
  const hy = py - 0.38;
  if (hx * hx + hy * hy <= 0.2 * 0.2) return true;

  // 身：三角形（顶点朝下）
  const top = 0.42;
  const apex = 0.8;
  const halfW = 0.14;
  if (py >= top && py <= apex) {
    const t = (py - top) / (apex - top);
    const halfAtY = halfW * (1 - t);
    if (Math.abs(px - 0.5) <= halfAtY) return true;
  }
  return false;
}

function insideHole(x, y, scale) {
  const px = (x - 0.5) / scale + 0.5;
  const py = (y - 0.5) / scale + 0.5;
  const hx = px - 0.5;
  const hy = py - 0.37;
  return hx * hx + hy * hy <= 0.075 * 0.075;
}

function render(size, { pinScale, radiusRatio }) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 3; // 超采样
  const r = radiusRatio; // 圆角半径（相对尺寸）
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cov = 0;
      let goldCov = 0;
      let holeCov = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const nx = (x + (sx + 0.5) / SS) / size;
          const ny = (y + (sy + 0.5) / SS) / size;
          if (roundedRectInside(nx, ny, 1, 1, r)) {
            cov++;
            if (insidePin(nx, ny, pinScale)) {
              if (insideHole(nx, ny, pinScale)) holeCov++;
              else goldCov++;
            }
          }
        }
      }
      const i = (y * size + x) * 4;
      const total = SS * SS;
      if (cov === 0) {
        buf[i] = 0;
        buf[i + 1] = 0;
        buf[i + 2] = 0;
        buf[i + 3] = 0;
        continue;
      }
      const goldRatio = goldCov / total;
      const holeRatio = holeCov / total;
      const bgRatio = cov / total - goldRatio - holeRatio;
      for (let c = 0; c < 3; c++) {
        buf[i + c] = Math.round(
          GOLD[c] * goldRatio + INK[c] * (bgRatio + holeRatio)
        );
      }
      buf[i + 3] = Math.round((cov / total) * 255);
    }
  }
  return buf;
}

const OUT = path.resolve(__dirname, '..', 'public');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

// 普通图标（全出血圆角方形）
for (const size of [192, 512]) {
  const png = encodePNG(size, size, render(size, { pinScale: 1.28, radiusRatio: 0.19 }));
  fs.writeFileSync(path.join(OUT, `icon-${size}.png`), png);
  console.log(`icon-${size}.png`, png.length, 'bytes');
}

// maskable 图标（图钉缩小到安全区内）
const png = encodePNG(512, 512, render(512, { pinScale: 0.95, radiusRatio: 0 }));
fs.writeFileSync(path.join(OUT, 'maskable-512.png'), png);
console.log('maskable-512.png', png.length, 'bytes');

// favicon 小图标
const fav = encodePNG(64, 64, render(64, { pinScale: 1.28, radiusRatio: 0.19 }));
fs.writeFileSync(path.join(OUT, 'favicon.png'), fav);
console.log('favicon.png', fav.length, 'bytes');
