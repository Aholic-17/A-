# Footprints · 旅行足迹

一本安静的个人旅行地图：在真实地图上点亮去过的国家、省份和城市，给每一次抵达写一段随笔、存几张照片。

纯本地运行，不需要账号，数据全部留在这台机器上。

## 两个形态

| | 桌面版（主力） | 网页版 / PWA |
|---|---|---|
| 运行方式 | Electron 独立程序 | 浏览器 / 手机「添加到桌面」 |
| 数据存放 | `%APPDATA%\Footprint\` 普通文件 | 浏览器本地存储 |
| 照片 | 以原文件存在 `media\` 下 | IndexedDB |
| 备份 | 整个文件夹导出、每日自动快照 | 只能导出文字 `.json` |

桌面版的数据结构（可以直接用资源管理器打开、复制走）：

```
%APPDATA%\Footprint\
  data.json                       全量数据（足迹 + 设置）
  media\<id>.<ext>                照片 / 视频原文件
  backups\data-YYYY-MM-DD.json    每日快照，自动保留 7 份
```

## 开发

```bash
cd app
npm install
npm run dev      # 本地开发
npm run build    # 产出 dist/
```

## 打包桌面版

依赖 Windows 上的 WinRAR（用于生成自解压安装包）：

```bash
cd app/desktop-build/scripts
python assemble.py      # 需要 runtime/electron.zip
python gen_installer.py
python pack.py          # -> release/旅行足迹-1.0.0-安装版.exe
```

## 部署网页版

推送到 `main` 即触发 GitHub Actions：构建 `app/`，把 `app/dist` 发布到 GitHub Pages。
构建产物不进版本库。

## 目录

```
app/src
  pages/       首页 / 地图 / 信笺 / 设置
  sections/    地图（Leaflet + 高德瓦片，WGS84→GCJ02）与新增足迹表单
  hooks/       useTravels（足迹 + 266 城城市库）、useSettings
  lib/         桌面桥接、备份、媒体存储、几何判定
  data/        中国省界 GeoJSON、国家代码、高德瓦片配置
app/desktop-build
  main.js      Electron 主进程（本地静态服务 + 数据 IPC）
  preload.js   白名单桥接
  data-store.js 数据层（原子写 / 快照 / 媒体 / 导入导出）
  scripts/     组装与打包脚本
```
