import { useEffect, useMemo, useState } from 'react';
import type { TravelEntry, MediaItem } from '@/types/travel';
import type { I18nKey } from '@/i18n';
import { moodConfig } from '@/types/travel';
import { mediaUrl } from '@/lib/mediaStore';
import { Search, MapPin, ImageIcon, Play, Loader2 } from 'lucide-react';

interface Props {
  travels: TravelEntry[];
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
  onAdd: () => void;
}

/* ── 单个媒体文件（从 IndexedDB 读取 Blob → objectURL） ── */
function MediaCell({ item, index, onClick }: { item: MediaItem; index: number; onClick: () => void }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    mediaUrl(item.id).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [item.id]);

  if (!url) {
    return (
      <div className="aspect-[4/3] bg-surface border border-line flex items-center justify-center text-ink-mute">
        <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
      </div>
    );
  }

  if (item.kind === 'video') {
    return (
      <button
        onClick={onClick}
        className="relative aspect-[4/3] bg-ink overflow-hidden border border-line block w-full group"
      >
        <video src={url} className="w-full h-full object-cover opacity-80" preload="metadata" muted />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-10 h-10 rounded-full bg-white/85 flex items-center justify-center group-hover:scale-110 transition-transform">
            <Play className="w-4 h-4 text-ink ml-0.5" fill="currentColor" />
          </span>
        </span>
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      className="block w-full aspect-[4/3] overflow-hidden border border-line bg-surface"
    >
      <img
        src={url}
        alt={item.name}
        loading={index > 5 ? 'lazy' : 'eager'}
        className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
      />
    </button>
  );
}

/* ── 一封信 ── */
function Letter({
  entry,
  t,
  onPreview,
}: {
  entry: TravelEntry;
  t: Props['t'];
  onPreview: (url: string, kind: 'image' | 'video') => void;
}) {
  const mood = moodConfig[entry.mood];
  const hasStory = entry.story && entry.story !== '（未填写故事）' && entry.story !== '(No words left for this one)';
  return (
    <article className="border border-line bg-card">
      {/* 信头 */}
      <header className="px-6 md:px-8 pt-7 pb-5 border-b border-line">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
          <span className="font-display text-3xl text-ink leading-none">
            {entry.date.split(/[-.]/)[0]}
          </span>
          <span className="text-[11px] uppercase tracking-[0.2em] text-gold">
            {entry.date}
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-2 py-1 border border-line text-[11px] text-ink-soft"
            title={mood.label}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: mood.color }} />
            {entry.customMood || mood.label}
          </span>
          <span className="text-gold text-xs">{'★'.repeat(entry.rating)}</span>
        </div>

        <h3 className="mt-4 text-2xl md:text-3xl font-semibold text-ink leading-tight">
          {entry.title || entry.city}
        </h3>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-mute">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" strokeWidth={1.5} />
            {entry.city}, {entry.country}
          </span>
          <span>{entry.duration}</span>
          {entry.weather && <span>{entry.weather}</span>}
          {entry.companions && <span>{entry.companions}</span>}
        </div>
      </header>

      {/* 随笔 */}
      <div className="px-6 md:px-8 py-6">
        <div className="text-[10px] uppercase tracking-[0.24em] text-ink-mute mb-3">
          {t('letters.essay')}
        </div>
        <p
          className={[
            'text-[15px] leading-[1.9] whitespace-pre-wrap max-w-3xl',
            hasStory ? 'text-ink-soft' : 'text-ink-mute italic',
          ].join(' ')}
        >
          {hasStory ? entry.story : t('letters.noStory')}
        </p>

        {entry.highlights?.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-5">
            {entry.highlights.map((h, i) => (
              <span key={i} className="chip cursor-default">
                {h}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 媒体 */}
      {entry.media && entry.media.length > 0 && (
        <div className="px-6 md:px-8 pb-7">
          <div className="text-[10px] uppercase tracking-[0.24em] text-ink-mute mb-3 flex items-center gap-2">
            <ImageIcon className="w-3.5 h-3.5" strokeWidth={1.5} />
            {t('letters.media')} · {entry.media.length}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {entry.media.map((m, i) => (
              <MediaCell
                key={m.id}
                item={m}
                index={i}
                onClick={() => {
                  mediaUrl(m.id).then((u) => u && onPreview(u, m.kind));
                }}
              />
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

/* ══════════════════════════════════════════════════════════ */

export default function LettersPage({ travels, t, onAdd }: Props) {
  const [query, setQuery] = useState('');
  const [onlyMedia, setOnlyMedia] = useState(false);
  const [preview, setPreview] = useState<{ url: string; kind: 'image' | 'video' } | null>(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return travels
      .filter((e) => (onlyMedia ? (e.media?.length ?? 0) > 0 : true))
      .filter((e) =>
        q
          ? [e.city, e.country, e.title, e.story, ...(e.highlights ?? [])]
              .join(' ')
              .toLowerCase()
              .includes(q)
          : true
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }, [travels, query, onlyMedia]);

  return (
    <div className="px-6 md:px-12 lg:px-16 py-12 md:py-16">
      {/* Header */}
      <div className="max-w-3xl mb-10">
        <div className="text-[11px] uppercase tracking-[0.36em] text-gold mb-5">
          {t('letters.eyebrow')}
        </div>
        <h1 className="text-4xl md:text-6xl font-semibold text-ink leading-[1.05] tracking-tight">
          {t('letters.title')}
        </h1>
        <p className="mt-5 text-sm md:text-base text-ink-mute leading-relaxed">
          {t('letters.desc')}
        </p>
      </div>

      {/* 工具条 */}
      <div className="flex flex-wrap items-center gap-3 mb-8">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-mute pointer-events-none" />
          <input
            className="field pl-10"
            placeholder={t('letters.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex border border-line">
          <button
            onClick={() => setOnlyMedia(false)}
            className={`px-4 py-3 text-xs uppercase tracking-[0.14em] transition-colors ${
              !onlyMedia ? 'bg-ink text-white' : 'text-ink-soft hover:text-gold'
            }`}
          >
            {t('letters.all')}
          </button>
          <button
            onClick={() => setOnlyMedia(true)}
            className={`px-4 py-3 text-xs uppercase tracking-[0.14em] transition-colors border-l border-line ${
              onlyMedia ? 'bg-ink text-white' : 'text-ink-soft hover:text-gold'
            }`}
          >
            {t('letters.withMedia')}
          </button>
        </div>
        <span className="text-xs text-ink-mute">{t('letters.count', { n: list.length })}</span>
      </div>

      {list.length === 0 ? (
        <div className="border border-line bg-card px-8 py-20 text-center">
          <p className="text-ink-soft mb-5">{t('letters.empty')}</p>
          <button onClick={onAdd} className="btn-gold">
            {t('home.cta.add')}
          </button>
        </div>
      ) : (
        <div className="space-y-8 max-w-4xl">
          {list.map((e) => (
            <Letter key={e.id} entry={e} t={t} onPreview={(url, kind) => setPreview({ url, kind })} />
          ))}
        </div>
      )}

      {/* 媒体预览 */}
      {preview && (
        <div
          className="fixed inset-0 z-[999] bg-ink/85 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setPreview(null)}
        >
          <div className="max-w-5xl max-h-full" onClick={(e) => e.stopPropagation()}>
            {preview.kind === 'video' ? (
              <video src={preview.url} controls autoPlay className="max-h-[85vh] w-auto" />
            ) : (
              <img src={preview.url} alt="" className="max-h-[85vh] w-auto object-contain" />
            )}
          </div>
          <button
            className="absolute right-6 top-6 w-10 h-10 text-white/80 hover:text-white text-2xl"
            onClick={() => setPreview(null)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
