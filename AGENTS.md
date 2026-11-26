# AGENTS.md — 旅行足迹 / 协作规则（必读）

## 0. 最重要的一条：不要执行「长命令」

本机 WorkBuddy 的 Bash 工具是「命令进程退出才返回」，而且**没有超时**。
任何前台长命令都会把整轮对话永久堵死：界面停在「运行命令」那一步，日志里没有任何报错，
只有手动点停止才能恢复。已经因此卡死过三次：

| 时间 | 命令 | 结果 |
| --- | --- | --- |
| 10-18 19:43 | `npx vite preview --port 4173` | 服务起来了，工具永不返回 |
| 10-18 21:31 | `npx vite --port 5174`（带了 `run_in_background: true`） | 同样卡死，后台标志无效 |
| 10-19 08:27 | `npm install`（electron 136MB） | 下载完成、解压阶段零进度，卡死 10 分钟以上 |

**禁止用 Bash 直接执行**（也不要试图用 `run_in_background` 规避）：

- 依赖安装：`npm install` / `npm ci` / `npx <任何包>`
- 构建打包：`npm run build`、`npm run dist`、`npm run portable`、`electron-builder`
- 起服务：`vite`、`vite preview`、`npm run dev`、`npm run start`、任何常驻 `--host` 进程
- 需要 stdin / 交互、或预计运行超过 30 秒的任何命令

**正确做法**：把命令原样输出给用户，并明确说一句
「这条命令会跑很久，请你在 PowerShell 里手动执行」，然后等用户回来告诉你结果。

项目根目录已备好两个脚本，直接让用户运行即可：

- `install-desktop.cmd` —— 安装桌面端依赖（electron 约 136MB，一次性，走国内镜像）
- `build-desktop.cmd` —— 打包桌面端（默认 NSIS 安装版；`build-desktop.cmd portable` 出便携版）

## 允许执行的命令

- 读文件 / 改文件 / grep / glob
- 30 秒内能退出的短命令：`node -v`、`git status`、`ls`、`dir` 等
- 访问**用户已经启动好**的本机服务：dev server 由用户在 `http://127.0.0.1:5174` 启动，
  可以直接用 agent-browser 打开它做截图验证

## 项目结构

- `app/` —— React + Vite + TS 前端（dev server 由用户启动；构建产物 `app/dist/`）
- `app/desktop-build/` —— Electron 壳（`main.js`、`preload.js`），用 electron-builder 打包
- `app/desktop-build/scripts/sync.mjs` —— 把前端 `dist/` 同步成 `app-dist/`
- `app/desktop-build/package.json` —— `dist` = NSIS 安装版，`portable` = 便携版

## 交付物

- 前端静态包：`旅行足迹网站.zip`
- 桌面端：`app/desktop-build/release/` 下的安装包 / 便携版

## 用户说「继续」时

先看第 0 条：**不要重跑安装、构建、起服务**。
先检查现场（例如 `node_modules\electron\dist` 是否已存在），再决定下一步；
需要跑长命令就输出命令请用户执行。


## 已装硬拦截（PreToolUse hook）

`.codebuddy/settings.local.json` 注册了一个 PreToolUse hook（`.codebuddy/hooks/block-long-cmd.js`），
外加一组 `permissions.deny` 前缀规则。被拦下的命令会直接报错、不会执行。

拦截类型：`npm/pnpm/yarn install|ci|add|…`、`npx`、`vite`、`electron-builder`、
`npm run dev|start|preview|dist|portable|pack|bundle|watch|serve`、`--host`、`python -m http.server`、`tail -f`。

被拦时**不要换写法重试**，直接告诉用户「请你在终端手动执行这条命令」并等他反馈。
前端 `npm run build`（约 1 分钟会退出）**不在拦截列表**，可以正常执行。