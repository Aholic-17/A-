"""
由 National Geographic 标志图生成 App 品牌资源：
  - public/wallpaper-natgeo.jpg   默认壁纸（白底 + 居中整枚标志，留足呼吸感）
  - public/icon-192.png / icon-512.png / maskable-512.png / favicon.png
                                  应用图标（浅底 + 整枚标志，忠实保留黄框与黑字）

用法：
  python scripts/gen-brand-assets.py <源图片路径>
"""

import os
import sys
from PIL import Image, ImageChops

SRC = sys.argv[1] if len(sys.argv) > 1 else "brand-source.jpg"
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public")
WHITE = (255, 255, 255)
# 图标底：墨炭黑，衬得黄框与白字像一本杂志封面
ICON_BG = (18, 18, 16)


def trim_logo(im: Image.Image) -> Image.Image:
    """裁掉四周白边，只留标志本体。"""
    w, h = im.size
    inner = im.crop((4, 4, w - 4, h - 4))
    bg = Image.new("RGB", inner.size, WHITE)
    mask = ImageChops.difference(inner, bg).convert("L").point(lambda v: 255 if v > 40 else 0)
    box = mask.getbbox()
    if not box:
        return im
    pad = 2
    x0, y0, x1, y1 = box
    return inner.crop(
        (max(0, x0 - pad), max(0, y0 - pad), min(inner.width, x1 + pad), min(inner.height, y1 + pad))
    )


def wallpaper(logo: Image.Image) -> None:
    """白底 + 标志本体（只留少量边距），用作页面角落的品牌水印。"""
    pad = round(logo.width * 0.06)
    W, H = logo.width + pad * 2, logo.height + pad * 2
    canvas = Image.new("RGB", (W, H), WHITE)
    canvas.paste(logo, (pad, pad))
    if W > 1600:
        scale = 1600 / W
        canvas = canvas.resize((1600, max(1, round(H * scale))), Image.LANCZOS)
    path = os.path.join(OUT, "wallpaper-natgeo.jpg")
    canvas.save(path, "JPEG", quality=92, optimize=True)
    print("wallpaper", path, canvas.size, f"{os.path.getsize(path) / 1024:.1f}KB")


def invert_for_dark(logo: Image.Image) -> Image.Image:
    """把「白底 + 黑字 + 黄框」改造成「透明底 + 白字 + 黄框」，用于深色图标。"""
    rgb = logo.convert("RGB")
    px = rgb.load()
    w, h = rgb.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            # 与白底的差异越大越不透明，边缘保留渐变，避免锯齿
            diff = max(255 - r, 255 - g, 255 - b)
            alpha = min(255, diff * 3)
            if alpha <= 3:
                continue
            is_yellow = (r - b) > 70 and (g - b) > 50
            op[x, y] = (r, g, b, alpha) if is_yellow else (255, 255, 255, alpha)
    return out


def app_icon(mark: Image.Image, size: int, width_ratio: float, name: str) -> None:
    """深色底 + 居中标志（黄框 + 白字），缩到桌面尺寸也认得出。"""
    canvas = Image.new("RGB", (size, size), ICON_BG)
    target_w = round(size * width_ratio)
    scale = target_w / mark.width
    lw, lh = target_w, max(1, round(mark.height * scale))
    resized = mark.resize((lw, lh), Image.LANCZOS)
    canvas.paste(resized, ((size - lw) // 2, (size - lh) // 2), resized)
    path = os.path.join(OUT, name)
    canvas.save(path, "PNG", optimize=True)
    print("icon", path, f"{size}x{size}")


def main() -> None:
    src = Image.open(SRC).convert("RGB")
    logo = trim_logo(src)
    print("logo bbox", logo.size)
    wallpaper(logo)
    dark = invert_for_dark(logo)
    # 桌面/主屏图标：标志占宽 78%，四周留白
    app_icon(dark, 192, 0.84, "icon-192.png")
    app_icon(dark, 512, 0.84, "icon-512.png")
    # maskable：安全区要求内容在中心 80% 圆内，缩小到 62%
    app_icon(dark, 512, 0.66, "maskable-512.png")
    app_icon(dark, 64, 0.84, "favicon.png")
    app_icon(dark, 180, 0.84, "apple-touch-icon.png")


if __name__ == "__main__":
    main()
