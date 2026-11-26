import { useState } from 'react';
import { useTravels } from '@/hooks/useTravels';
import { moodConfig } from '@/types/travel';
import { MapPin } from 'lucide-react';

function TravelRow({ travel, index }: { travel: ReturnType<typeof useTravels>['travels'][number]; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const mood = moodConfig[travel.mood];

  return (
    <div
      className="border-t border-line fade-up"
      style={{ animationDelay: `${index * 0.05}s` }}
    >
      {/* Row Header - Always visible */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full text-left py-6 grid grid-cols-12 gap-4 items-baseline hover:bg-surface/50 transition-colors px-2 -mx-2"
      >
        <div className="col-span-3 md:col-span-2 font-display text-3xl md:text-4xl text-ink">
          {travel.date.split(/[-.]/)[0]}
        </div>
        <div className="col-span-9 md:col-span-3">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-ink-mute">
            <div
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: mood.color }}
            />
            {travel.customMood || mood.label}
          </div>
          <div className="flex items-center gap-1.5 mt-1 text-ink-mute">
            <MapPin className="w-3 h-3" strokeWidth={1.5} />
            <span className="text-sm">{travel.city}, {travel.country}</span>
          </div>
        </div>
        <div className="hidden md:block md:col-span-6">
          <h3 className="text-xl md:text-2xl font-semibold text-ink">{travel.title}</h3>
          <div className="flex items-center gap-2 mt-1 text-xs text-ink-mute">
            <span>{travel.duration}</span>
            {travel.companions && (
              <>
                <span>·</span>
                <span>{travel.companions}</span>
              </>
            )}
            <span className="text-gold">
              {'★'.repeat(travel.rating)}
            </span>
          </div>
        </div>
        <div className="hidden md:flex md:col-span-1 justify-end">
          <div className={`text-2xl text-ink-mute transition-transform ${expanded ? 'rotate-45' : ''}`}>
            +
          </div>
        </div>
      </button>

      {/* Mobile Title (visible only on small screens) */}
      <div className="md:hidden pb-4 px-2">
        <h3 className="text-xl font-semibold text-ink">{travel.title}</h3>
      </div>

      {/* Expanded Content */}
      {expanded && (
        <div className="pb-10 grid grid-cols-12 gap-6 fade-up">
          <div className="col-span-12 md:col-span-2"></div>
          <div className="col-span-12 md:col-span-10 md:col-start-3 space-y-6">
            <p className="text-ink-soft text-lg leading-relaxed max-w-3xl">
              {travel.story}
            </p>

            {travel.highlights.length > 0 && (
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-ink-mute mb-3">
                  Highlights
                </div>
                <div className="flex flex-wrap gap-2">
                  {travel.highlights.map((h, i) => (
                    <span key={i} className="chip">
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-4 border-t border-line">
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-ink-mute mb-1">
                  Continent
                </div>
                <div className="text-ink text-sm">{travel.continent}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-ink-mute mb-1">
                  Rating
                </div>
                <div className="text-gold text-sm">
                  {'★'.repeat(travel.rating)}
                  <span className="text-ink-mute">
                    {'★'.repeat(5 - travel.rating)}
                  </span>
                </div>
              </div>
              {travel.weather && (
                <div>
                  <div className="text-xs uppercase tracking-[0.2em] text-ink-mute mb-1">
                    Weather
                  </div>
                  <div className="text-ink text-sm">{travel.weather}</div>
                </div>
              )}
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-ink-mute mb-1">
                  Duration
                </div>
                <div className="text-ink text-sm">{travel.duration}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Timeline() {
  const { travels } = useTravels();
  const sorted = [...travels].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <section id="stories" className="py-32 bg-surface">
      <div className="container-wide">
        {/* Section Header */}
        <div className="grid grid-cols-12 gap-8 mb-16 fade-up">
          <div className="col-span-12 md:col-span-3">
            <div className="section-number">03</div>
          </div>
          <div className="col-span-12 md:col-span-9">
            <div className="text-xs uppercase tracking-[0.3em] text-gold mb-3 font-medium">
              The Stories
            </div>
            <h2 className="text-5xl md:text-7xl font-semibold text-ink mb-6 leading-[1.05]">
              Pages of
              <br />
              <span className="font-display italic font-medium text-gold">memory.</span>
            </h2>
            <p className="text-ink-mute text-lg max-w-xl leading-relaxed">
              一行一行，翻阅每一段旧时光。点击展开，可以重读那些故事。
            </p>
          </div>
        </div>

        <div className="hairline" />

        {/* List */}
        <div>
          {sorted.map((travel, idx) => (
            <TravelRow key={travel.id} travel={travel} index={idx} />
          ))}
        </div>

        {sorted.length === 0 && (
          <div className="py-20 text-center text-ink-mute">
            还没有足迹。从地图或顶部的「Add」开始记录第一段旅程。
          </div>
        )}

        <div className="hairline mt-8" />
      </div>
    </section>
  );
}