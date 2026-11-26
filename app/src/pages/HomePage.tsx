import { useMemo } from 'react';
import type { TravelEntry } from '@/types/travel';
import type { I18nKey } from '@/i18n';
import { moodConfig } from '@/types/travel';
import { MapPin, Plus, BookOpen, ArrowRight } from 'lucide-react';
import type { PageId } from '@/components/Sidebar';

interface Props {
  travels: TravelEntry[];
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
  onAdd: () => void;
  onNavigate: (p: PageId) => void;
}

export default function HomePage({ travels, t, onAdd, onNavigate }: Props) {
  const stats = useMemo(() => {
    const cities = new Set(travels.map((x) => `${x.country}||${x.city}`));
    const countries = new Set(travels.map((x) => x.country));
    const continents = new Set(travels.map((x) => x.continent));
    return {
      cities: cities.size,
      countries: countries.size,
      continents: continents.size,
      entries: travels.length,
    };
  }, [travels]);

  const recent = useMemo(
    () => [...travels].sort((a, b) => b.createdAt - a.createdAt || b.date.localeCompare(a.date)).slice(0, 5),
    [travels]
  );

  return (
    <div className="min-h-full">
      {/* Hero */}
      <section className="px-6 md:px-12 lg:px-16 pt-16 md:pt-24 pb-14">
        <div className="max-w-5xl">
          <div className="text-[11px] uppercase tracking-[0.36em] text-gold mb-6 fade-up">
            {t('home.eyebrow')}
          </div>

          <h1 className="fade-up text-[15vw] leading-[0.86] md:text-[120px] font-semibold text-ink tracking-[-0.04em]">
            Footprint
          </h1>

          <div className="mt-6 fade-up flex items-center gap-5">
            <span className="h-px w-16 bg-gold" />
            <p className="text-xl md:text-3xl text-ink-soft font-light tracking-[0.06em]">
              {t('app.slogan')}
            </p>
          </div>

          <p className="mt-5 text-sm md:text-base text-ink-mute max-w-lg leading-relaxed fade-up">
            {t('home.hint')}
          </p>

          {/* 两个主按钮 */}
          <div className="mt-10 flex flex-wrap items-center gap-4 fade-up">
            <button onClick={onAdd} className="btn-gold">
              <Plus className="w-4 h-4" strokeWidth={2.2} />
              {t('home.cta.add')}
            </button>
            <button onClick={() => onNavigate('letters')} className="btn-ghost">
              <BookOpen className="w-4 h-4" strokeWidth={1.6} />
              {t('home.cta.browse')}
            </button>
          </div>
        </div>
      </section>

      <div className="mx-6 md:mx-12 lg:mx-16 hairline" />

      {/* Stats */}
      <section className="px-6 md:px-12 lg:px-16 py-12">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line border border-line">
          {[
            { label: t('home.stat.cities'), value: stats.cities },
            { label: t('home.stat.countries'), value: stats.countries },
            { label: t('home.stat.continents'), value: stats.continents },
            { label: t('home.stat.entries'), value: stats.entries },
          ].map((s) => (
            <div key={s.label} className="bg-card px-6 py-8">
              <div className="font-display text-4xl md:text-5xl text-ink leading-none">
                {String(s.value).padStart(2, '0')}
              </div>
              <div className="mt-3 text-[10px] uppercase tracking-[0.22em] text-ink-mute">
                {s.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent */}
      <section className="px-6 md:px-12 lg:px-16 pb-20">
        <div className="flex items-baseline justify-between mb-6">
          <h2 className="text-xs uppercase tracking-[0.28em] text-ink-mute">
            {t('home.recent')}
          </h2>
          <button
            onClick={() => onNavigate('map')}
            className="text-xs text-ink-mute hover:text-gold inline-flex items-center gap-1 transition-colors"
          >
            {t('nav.map')} <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recent.length === 0 ? (
          <div className="border border-line bg-card px-8 py-14 text-center">
            <div className="text-lg text-ink mb-2">{t('home.empty.title')}</div>
            <p className="text-sm text-ink-mute">{t('home.empty.desc')}</p>
          </div>
        ) : (
          <div className="divide-y divide-line border-y border-line">
            {recent.map((e) => {
              const mood = moodConfig[e.mood];
              return (
                <button
                  key={e.id}
                  onClick={() => onNavigate('letters')}
                  className="w-full text-left py-5 flex items-center gap-5 hover:bg-surface/60 transition-colors px-2 -mx-2"
                >
                  <span className="font-display text-2xl text-ink w-16 shrink-0">
                    {e.date.split(/[-.]/)[0]}
                  </span>
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: mood.color }}
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-base text-ink font-medium truncate">
                      {e.title || e.city}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-ink-mute">
                      <MapPin className="w-3 h-3" strokeWidth={1.5} />
                      {e.city}, {e.country}
                      {e.media?.length ? (
                        <span className="text-gold">· {e.media.length} {t('letters.media')}</span>
                      ) : null}
                    </span>
                  </span>
                  <span className="text-gold text-sm shrink-0">{'★'.repeat(e.rating)}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
