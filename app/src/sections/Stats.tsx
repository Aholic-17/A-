import { useMemo } from 'react';
import { useTravels } from '@/hooks/useTravels';

function computeStats(travels: ReturnType<typeof useTravels>['travels']) {
  const countries = new Set(travels.map((t) => t.countryCode));
  const cities = new Set(travels.map((t) => `${t.countryCode}-${t.city}`));
  const continents = new Set(travels.map((t) => t.continent));
  const totalDistance = travels.length * 8500;
  const yearMap = new Map<string, number>();
  travels.forEach((t) => {
    const year = t.date.split(/[-.]/)[0];
    yearMap.set(year, (yearMap.get(year) || 0) + 1);
  });
  return {
    countries: countries.size,
    cities: cities.size,
    continents: continents.size,
    totalTrips: travels.length,
    totalDistance,
    years: Array.from(yearMap.keys()).sort(),
    yearCounts: Object.fromEntries(yearMap),
  };
}

interface StatBlockProps {
  number: string | number;
  label: string;
  sublabel?: string;
  delay?: number;
}

function StatBlock({ number, label, sublabel, delay = 0 }: StatBlockProps) {
  return (
    <div
      className="border-t border-line pt-6 fade-up"
      style={{ animationDelay: `${delay}s` }}
    >
      <div className="font-display text-6xl md:text-7xl text-ink leading-none mb-3">
        {number}
      </div>
      <div className="text-sm text-ink font-medium">{label}</div>
      {sublabel && (
        <div className="text-xs uppercase tracking-[0.15em] text-ink-mute mt-1">
          {sublabel}
        </div>
      )}
    </div>
  );
}

export default function Stats() {
  const { travels } = useTravels();
  const stats = useMemo(() => computeStats(travels), [travels]);

  const topYear = Object.entries(stats.yearCounts).sort(
    (a, b) => (b[1] as number) - (a[1] as number)
  )[0];

  return (
    <section id="stats" className="py-32 bg-background">
      <div className="container-wide">
        {/* Section Header */}
        <div className="grid grid-cols-12 gap-8 mb-16 fade-up">
          <div className="col-span-12 md:col-span-3">
            <div className="section-number">01</div>
          </div>
          <div className="col-span-12 md:col-span-9">
            <div className="text-xs uppercase tracking-[0.3em] text-gold mb-3 font-medium">
              By the Numbers
            </div>
            <h2 className="text-5xl md:text-7xl font-semibold text-ink mb-6 leading-[1.05]">
              Numbers &amp;
              <br />
              <span className="font-display italic font-medium text-gold">miles.</span>
            </h2>
            <p className="text-ink-mute text-lg max-w-xl leading-relaxed">
              把脚步量化成数字，把远行折算成里程。
              这里是对你探索世界的一份简短账目。
            </p>
          </div>
        </div>

        <div className="hairline mb-10" />

        {travels.length === 0 ? (
          <div className="py-16 text-center">
            <div className="font-display italic text-3xl text-ink-mute mb-3">
              Your atlas is blank.
            </div>
            <p className="text-ink-mute text-sm">
              还没有任何足迹 — 点击顶部的「Add」记录你的第一段旅程，数字将在这里生长。
            </p>
          </div>
        ) : (
        <>
        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-8 gap-y-10">
          <StatBlock
            number={stats.countries}
            label="个国家"
            sublabel="Countries"
            delay={0}
          />
          <StatBlock
            number={stats.cities}
            label="座城市"
            sublabel="Cities"
            delay={0.05}
          />
          <StatBlock
            number={stats.continents}
            label="个大洲"
            sublabel="Continents"
            delay={0.1}
          />
          <StatBlock
            number={`${(stats.totalDistance / 10000).toFixed(1)}w`}
            label="公里飞行"
            sublabel="Kilometers"
            delay={0.15}
          />
          <StatBlock
            number={stats.totalTrips}
            label="次出发"
            sublabel="Trips"
            delay={0.2}
          />
          <StatBlock
            number={topYear[0]}
            label={`最忙碌年 · ${topYear[1]} 段`}
            sublabel="Busiest Year"
            delay={0.25}
          />
        </div>

        {/* 年度柱状图 */}
        <div className="mt-24 grid grid-cols-12 gap-8">
          <div className="col-span-12 md:col-span-4">
            <div className="text-xs uppercase tracking-[0.3em] text-ink-mute mb-3">
              Annual View
            </div>
            <h3 className="text-3xl font-semibold text-ink mb-4">
              Footprints <span className="font-display italic text-gold">by year</span>
            </h3>
            <p className="text-ink-mute leading-relaxed">
              每一年留下多少道轨迹，最高的一柱代表了最贪玩的那一年。
            </p>
          </div>

          <div className="col-span-12 md:col-span-8">
            <div className="flex items-end justify-around h-56 gap-3 border-l border-b border-line pl-4 pb-2">
              {Object.entries(stats.yearCounts)
                .sort((a, b) => a[0].localeCompare(b[0]))
                .map(([year, count], idx) => {
                  const maxCount = Math.max(
                    ...Object.values(stats.yearCounts).map((v) => Number(v))
                  );
                  const heightPct = (Number(count) / maxCount) * 100;
                  return (
                    <div
                      key={year}
                      className="flex flex-col items-center gap-2 flex-1 min-w-[40px]"
                    >
                      <div className="font-display text-2xl text-gold h-6">
                        {count}
                      </div>
                      <div
                        className="w-full bg-ink hover:bg-gold transition-colors"
                        style={{
                          height: `${heightPct}%`,
                          minHeight: '8px',
                          animationDelay: `${idx * 0.05}s`,
                        }}
                      />
                      <span className="text-[10px] uppercase tracking-[0.2em] text-ink-mute mt-2">
                        {year}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
        </>
        )}
      </div>
    </section>
  );
}