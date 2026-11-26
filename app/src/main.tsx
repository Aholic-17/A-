import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 注册 Service Worker（PWA 离线支持）
// 仅在生产构建下注册，避免开发模式的 HMR 被缓存干扰
// 桌面版（Electron）由本地磁盘直接资源，不需要 SW；注册了反而会把旧版本缓存下来，
// 更新 App 后还是看到旧页面，所以这里跳过。
const isDesktop = Boolean((window as unknown as { desktopEnv?: { desktop?: boolean } }).desktopEnv?.desktop)

if (!isDesktop && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => {
        // 注册失败不影响正常使用，静默处理
      })
  })
}
