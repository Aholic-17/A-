import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

// beforeinstallprompt 事件在标准 TS 类型里没有定义，这里补一个最小声明
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    nav.standalone === true
  );
}

function isIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && 'ontouchend' in document);
}

/** 桌面版（Electron）已经是独立 App，不需要再提示安装 */
function isDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as unknown as { desktopEnv?: { desktop?: boolean } }).desktopEnv?.desktop);
}

export default function InstallApp() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isIOSDevice, setIsIOSDevice] = useState(false);

  useEffect(() => {
    // 桌面客户端里直接不出现这个按钮
    if (isDesktop()) return;
    setIsIOSDevice(isIOS());
    if (isStandalone()) return;

    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', handlePrompt);

    // 已安装后隐藏按钮
    const handleInstalled = () => setVisible(false);
    window.addEventListener('appinstalled', handleInstalled);

    // iOS Safari 不触发 beforeinstallprompt，用手动引导代替
    if (isIOS() && !isStandalone()) setVisible(true);

    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (!visible) return null;

  const handleClick = async () => {
    if (deferred) {
      await deferred.prompt();
      await deferred.userChoice?.catch(() => undefined);
      setDeferred(null);
      setVisible(false);
    } else {
      setShowIOSGuide((v) => !v);
    }
  };

  return (
    <div className="install-fab fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2">
      {showIOSGuide && (
        <div className="w-64 bg-white border border-line shadow-lift p-4 text-sm text-ink-soft fade-in">
          <div className="flex items-start justify-between mb-2">
            <span className="text-xs uppercase tracking-[0.2em] text-ink-mute">添加到主屏幕</span>
            <button onClick={() => setShowIOSGuide(false)} aria-label="Close">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ol className="list-decimal pl-4 space-y-1 leading-relaxed">
            <li>点击底部/顶部工具栏的「分享」按钮</li>
            <li>向下滑动，选择「添加到主屏幕」</li>
            <li>确认后即可像 App 一样打开</li>
          </ol>
        </div>
      )}
      <button
        onClick={handleClick}
        className="install-cta inline-flex items-center gap-2 px-4 py-2.5 bg-ink text-white text-xs uppercase tracking-[0.15em] shadow-lift hover:bg-gold-deep transition-colors"
      >
        <Download className="w-3.5 h-3.5" />
        {isIOSDevice && !deferred ? '安装 App' : '安装到桌面'}
      </button>
    </div>
  );
}
