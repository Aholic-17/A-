import { NAV_ITEMS, type PageId } from '@/components/Sidebar';
import type { I18nKey } from '@/i18n';

interface Props {
  current: PageId;
  onChange: (p: PageId) => void;
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
}

/**
 * 窄屏（手机）底部导航。桌面端由 Sidebar 承担，这里用 md:hidden 隐去。
 * 手机上如果还保留 220px 的侧边栏，主内容只剩 170px，按钮会被挤出屏幕点不到。
 */
export default function MobileNav({ current, onChange, t }: Props) {
  return (
    <nav
      className="mobile-nav md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-card/95 backdrop-blur-md"
      aria-label="主导航"
    >
      <div className="grid grid-cols-4">
        {NAV_ITEMS.map(({ id, icon: Icon, labelKey }) => {
          const active = current === id;
          return (
            <button
              key={id}
              onClick={() => onChange(id)}
              aria-current={active ? 'page' : undefined}
              className={[
                'relative flex flex-col items-center gap-1 py-2.5 transition-colors',
                active ? 'text-gold' : 'text-ink-mute active:text-ink',
              ].join(' ')}
            >
              {active && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 h-[2px] w-8 bg-gold" />
              )}
              <Icon className="w-[19px] h-[19px]" strokeWidth={1.6} />
              <span className="text-[10px] leading-none">{t(labelKey)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
