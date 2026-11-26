#!/usr/bin/env node
// PreToolUse hook —— 拦截会让 WorkBuddy 冻结的「长命令」。
// 退出码：0 = 放行；2 = 阻止（CodeBuddy 会把 stderr 显示给 Agent）。
// 设计为 fail-open：解析失败、或 node 不在 PATH，都不会影响正常使用。
let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let cmd = '';
  try {
    const ev = JSON.parse(raw);
    if (ev && ev.tool_name && String(ev.tool_name).toLowerCase() !== 'bash') process.exit(0);
    cmd = (ev && ev.tool_input && (ev.tool_input.command || ev.tool_input.cmd)) || '';
  } catch (e) {
    process.exit(0);
  }
  if (!cmd || typeof cmd !== 'string') process.exit(0);

  // 命令起始位置：行首，或 && || ; | 之后
  const START = String.raw`(?:^|&&|\|\||;|\|)\s*(?:sudo\s+|env\s+[^&|;]*\s+)?`;
  const rules = [
    { re: new RegExp(START + String.raw`(?:npm|pnpm|yarn)\s+(?:install|i|ci|add|remove|uninstall|update|link)\b`), why: '依赖安装' },
    { re: new RegExp(START + String.raw`npx\b`), why: 'npx 会临时下载并运行包' },
    { re: new RegExp(START + String.raw`(?:npx\s+|pnpm\s+exec\s+|yarn\s+)?vite\b`), why: 'vite 开发/预览服务器不会退出' },
    { re: new RegExp(START + String.raw`(?:npx\s+)?electron-builder\b`), why: 'electron-builder 打包耗时极长' },
    { re: new RegExp(START + String.raw`(?:npm|pnpm|yarn)\s+run\s+(?:dev|start|preview|dist|portable|pack|bundle|watch|serve)\b`), why: '常驻服务或打包命令' },
    { re: /(?:^|\s)--host(?:\s|=|$)/, why: '起服务器用的参数' },
    { re: new RegExp(START + String.raw`python[\d.]*\s+-m\s+http\.server\b`), why: '静态服务器不会退出' },
    { re: new RegExp(START + String.raw`tail\s+(?:-f|-F|--follow)\b`), why: '跟随日志不会退出' }
  ];

  const hit = rules.find((r) => r.re.test(cmd));
  if (!hit) process.exit(0);

  process.stderr.write(
    '[hook:block-long-cmd] 已拦截：' + hit.why + '\n' +
    'WorkBuddy 的 Bash 工具要等进程退出才返回、且没有超时，这类命令会把整轮对话永久冻结（已发生 3 次）。\n' +
    '不要换写法重试、也不要用 run_in_background 规避。请直接告诉用户由他手动执行下面这条命令：\n' +
    '  ' + cmd + '\n'
  );
  process.exit(2);
});
