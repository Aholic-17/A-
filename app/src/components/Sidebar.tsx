import { useState } from 'react';
import { Home, Map, NotebookPen, Settings, PanelLeftClose, PanelLeftOpen, Compass } from 'lucide-react';
import type { I18nKey } from '@/i18n';

export type PageId = 'home' | 'map' | 'letters' | 'settings';

interface SidebarProps {
  current: PageId;
  onChange: (p: PageId) => void;
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
}

export const NAV_ITEMS: { id: PageId; icon: typeof Home; labelKey: I18nKey; hint: string }[] = [
  { id: 'home', icon: Home, labelKey: 'nav.home', hint: '01' },
  { id: 'map', icon: Map, labelKey: 'nav.map', hint: '02' },
  { id: 'letters', icon: NotebookPen, labelKey: 'nav.letters', hint: '03' },
  { id: 'settings', icon: Settings, labelKey: 'nav.settings', hint: '04' },
];

const ITEMS = NAV_ITEMS;

export default function Sidebar({ current, onChange, t }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={[
        // 窄屏交给底部导航，侧栏隐藏；桌面端才展开
        'hidden md:flex h-full shrink-0 flex-col border-r border-line bg-surface/60 backdrop-blur-sm',
        'transition-[width] duration-300 ease-out',
        collapsed ? 'w-[68px]' : 'w-[220px]',
      ].join(' ')}
    >
      {/* Brand */}
      <div className="h-16 flex items-center gap-3 px-4 border-b border-line">
        <div className="w-9 h-9 shrink-0 bg-ink keep-ink overflow-hidden">
          <img
            src="./icon-192.png"
            alt=""
            className="w-full h-full object-cover"
            draggable={false}
          />
        </div>
        {!collapsed && (
          <div className="min-w-0 fade-in">
            <div className="text-sm font-semibold text-ink tracking-wide truncate">
              {t('app.brand')}
            </div>
            <div className="text-[10px] uppercase tracking-[0.22em] text-ink-mute truncate">
              Journal
            </div>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
        {ITEMS.map(({ id, icon: Icon, labelKey, hint }) => {
          const active = current === id;
          return (
            <button
              key={id}
              onClick={() => onChange(id)}
              title={collapsed ? t(labelKey) : undefined}
              className={[
                'nav-item w-full group',
                active ? 'nav-item-active' : '',
                collapsed ? 'justify-center px-0' : '',
              ].join(' ')}
            >
              {active && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 bg-gold" />
              )}
              <Icon
                className={[
                  'w-[18px] h-[18px] shrink-0 transition-colors',
                  active ? 'text-gold' : 'text-ink-mute group-hover:text-ink',
                ].join(' ')}
                strokeWidth={1.6}
              />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left truncate">{t(labelKey)}</span>
                  <span className="text-[10px] font-mono text-ink-mute/70">{hint}</span>
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-line p-2">
        {!collapsed && (
          <div className="px-3 pb-3 flex items-center gap-2 text-[10px] text-ink-mute leading-tight">
            <Compass className="w-3.5 h-3.5 shrink-0 text-gold" strokeWidth={1.6} />
            <span>{t('app.slogan')}</span>
          </div>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="nav-item w-full justify-center text-ink-mute hover:text-ink"
          title={collapsed ? t('nav.expand') : t('nav.collapse')}
        >
          {collapsed ? (
            <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.6} />
          ) : (
            <>
              <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.6} />
              <span className="text-xs">{t('nav.collapse')}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
