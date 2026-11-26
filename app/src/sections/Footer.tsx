import { useTravels } from '@/hooks/useTravels';

export default function Footer() {
  const { travels, resetTravels } = useTravels();

  return (
    <footer className="py-16 bg-background border-t border-line">
      <div className="container-wide">
        <div className="grid grid-cols-12 gap-8">
          <div className="col-span-12 md:col-span-6">
            <div className="flex items-center gap-2 mb-4">
              <div className="w-2 h-2 bg-gold" />
              <span className="font-semibold text-sm tracking-wide">Footprints</span>
            </div>
            <h3 className="font-display italic text-4xl text-ink leading-tight mb-4">
              The story continues.
            </h3>
            <p className="text-ink-mute text-sm max-w-md leading-relaxed">
              所有数据存储在 localStorage 里，刷新不会丢失。
              不依赖任何后端，也不收集任何信息。
            </p>
          </div>

          <div className="col-span-12 md:col-span-3">
            <div className="text-xs uppercase tracking-[0.3em] text-ink-mute mb-4">
              Currently
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl text-ink">{travels.length}</span>
                <span className="text-ink-mute">trips</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl text-ink">
                  {new Set(travels.map((t) => t.countryCode)).size}
                </span>
                <span className="text-ink-mute">countries</span>
              </div>
            </div>
          </div>

          <div className="col-span-12 md:col-span-3">
            <div className="text-xs uppercase tracking-[0.3em] text-ink-mute mb-4">
              Actions
            </div>
            <div className="space-y-3">
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  document.querySelector('#map')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="block text-sm hover:text-gold transition-colors"
              >
                ↑ Back to top
              </a>
              <button
                onClick={() => {
                  if (confirm('确定清空所有足迹吗？此操作不可恢复。')) {
                    resetTravels();
                  }
                }}
                className="block text-sm text-ink-mute hover:text-ink transition-colors"
              >
                Clear all entries
              </button>
            </div>
          </div>
        </div>

        <div className="hairline mt-12 mb-6" />

        <div className="flex items-center justify-between text-xs uppercase tracking-[0.2em] text-ink-mute">
          <div>© 2023 — {new Date().getFullYear()}</div>
          <div className="hidden md:block">Personal Atlas · Edition One</div>
          <div>Built quietly</div>
        </div>
      </div>
    </footer>
  );
}