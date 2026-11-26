import { useEffect, useRef, useState } from 'react';
import type { I18nKey } from '@/i18n';
import { LANGS, type LangId } from '@/i18n';
import type { BackgroundId, FontId, FontScale, Settings } from '@/hooks/useSettings';
import { setCustomWallpaper, clearCustomWallpaper } from '@/hooks/useSettings';
import { loadWallpaperUrl } from '@/lib/mediaStore';
import {
  Type,
  Palette,
  Languages,
  Database,
  Info,
  Trash2,
  Check,
  ImagePlus,
  Upload,
} from 'lucide-react';

interface Props {
  settings: Settings;
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
  onClearAll: () => void;
  entryCount: number;
}

const BACKGROUNDS: {
  id: BackgroundId;
  labelKey: I18nKey;
  swatch?: string;
  image?: string;
}[] = [
  { id: 'natgeo', labelKey: 'settings.bg.natgeo', image: 'wallpaper-natgeo.jpg' },
  { id: 'morandi', labelKey: 'settings.bg.morandi', swatch: '#dad8d2' },
  { id: 'paper', labelKey: 'settings.bg.paper', swatch: '#f6f2e7' },
  { id: 'ink', labelKey: 'settings.bg.ink', swatch: '#1e1c19' },
  { id: 'dawn', labelKey: 'settings.bg.dawn', swatch: '#d9dfe4' },
  { id: 'forest', labelKey: 'settings.bg.forest', swatch: '#d5dbcf' },
];

const FONTS: { id: FontId; labelKey: I18nKey; sample: string; className: string }[] = [
  { id: 'sans', labelKey: 'settings.font.sans', sample: 'Aa 走遍世界', className: "font-['Inter',system-ui,sans-serif]" },
  { id: 'serif', labelKey: 'settings.font.serif', sample: 'Aa 走遍世界', className: "font-['Noto_Serif_SC',Georgia,serif]" },
  { id: 'rounded', labelKey: 'settings.font.rounded', sample: 'Aa 走遍世界', className: "font-['Quicksand',system-ui,sans-serif]" },
  { id: 'mono', labelKey: 'settings.font.mono', sample: 'Aa 走遍世界', className: "font-['JetBrains_Mono',monospace]" },
];

const SCALES: { id: FontScale; labelKey: I18nKey }[] = [
  { id: 'sm', labelKey: 'settings.fontSize.sm' },
  { id: 'md', labelKey: 'settings.fontSize.md' },
  { id: 'lg', labelKey: 'settings.fontSize.lg' },
];

function Section({
  icon: Icon,
  title,
  desc,
  children,
}: {
  icon: typeof Type;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border border-line bg-card">
      <div className="px-6 md:px-8 pt-7 pb-5 border-b border-line">
        <div className="flex items-center gap-2.5">
          <Icon className="w-4 h-4 text-gold" strokeWidth={1.7} />
          <h3 className="text-base font-semibold text-ink">{title}</h3>
        </div>
        <p className="mt-1.5 text-xs text-ink-mute">{desc}</p>
      </div>
      <div className="px-6 md:px-8 py-7">{children}</div>
    </section>
  );
}

export default function SettingsPage({ settings, update, t, onClearAll, entryCount }: Props) {
  const [confirming, setConfirming] = useState(false);

  /* ── 自定义壁纸 ── */
  const [customUrl, setCustomUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // 读取已保存的自定义壁纸（切回本页或外部改过时刷新）
  useEffect(() => {
    let alive = true;
    loadWallpaperUrl().then((u) => {
      if (alive) setCustomUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [settings.background]);

  const pickWallpaper = async (file: File | null | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setBusy(true);
    try {
      await setCustomWallpaper(file);
      setCustomUrl(await loadWallpaperUrl());
      update('background', 'custom');
    } finally {
      setBusy(false);
    }
  };

  const removeWallpaper = async () => {
    await clearCustomWallpaper();
    setCustomUrl(null);
    update('background', 'natgeo');
  };

  return (
    <div className="px-6 md:px-12 lg:px-16 py-12 md:py-16 max-w-3xl">
      {/* Header */}
      <div className="mb-10">
        <div className="text-[11px] uppercase tracking-[0.36em] text-gold mb-5">
          {t('settings.eyebrow')}
        </div>
        <h1 className="text-4xl md:text-5xl font-semibold text-ink leading-tight">
          {t('settings.title')}
        </h1>
      </div>

      <div className="space-y-6">
        {/* 背景 */}
        <Section icon={Palette} title={t('settings.background')} desc={t('settings.background.desc')}>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {BACKGROUNDS.map((b) => {
              const active = settings.background === b.id;
              return (
                <button
                  key={b.id}
                  onClick={() => update('background', b.id)}
                  className={[
                    'group text-left border transition-all p-3',
                    active ? 'border-gold' : 'border-line hover:border-gold/60',
                  ].join(' ')}
                >
                  <div
                    className="h-16 w-full border border-black/5 relative overflow-hidden"
                    style={
                      b.image
                        ? { background: `#fff url(${b.image}) center / cover no-repeat` }
                        : { background: b.swatch }
                    }
                  >
                    {!b.image && (
                      <span className="absolute left-2 bottom-2 h-1.5 w-8 bg-[#b8935a]" />
                    )}
                    {active && (
                      <span className="absolute right-2 top-2 w-5 h-5 bg-gold text-white flex items-center justify-center">
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                  <div className={`mt-2.5 text-xs ${active ? 'text-gold' : 'text-ink-soft'}`}>
                    {t(b.labelKey)}
                  </div>
                </button>
              );
            })}

            {/* 自定义图片壁纸 */}
            <div
              className={[
                'border p-3 transition-all',
                settings.background === 'custom' ? 'border-gold' : 'border-line hover:border-gold/60',
              ].join(' ')}
            >
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="block w-full text-left"
                disabled={busy}
              >
                <div
                  className={[
                    'h-16 w-full relative overflow-hidden flex items-center justify-center',
                    customUrl ? 'border border-black/5' : 'border border-dashed border-line',
                  ].join(' ')}
                  style={
                    customUrl
                      ? { background: `#fff url(${customUrl}) center / cover no-repeat` }
                      : { background: 'hsl(var(--surface))' }
                  }
                >
                  {!customUrl && <Upload className="w-4 h-4 text-ink-mute" strokeWidth={1.6} />}
                  {settings.background === 'custom' && (
                    <span className="absolute right-2 top-2 w-5 h-5 bg-gold text-white flex items-center justify-center">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <div
                  className={`mt-2.5 text-xs ${
                    settings.background === 'custom' ? 'text-gold' : 'text-ink-soft'
                  }`}
                >
                  {customUrl ? t('settings.bg.custom') : t('settings.bg.upload')}
                </div>
              </button>

              {customUrl && (
                <div className="mt-2 flex items-center gap-3 text-[10px]">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="text-ink-mute hover:text-gold transition-colors"
                  >
                    {t('settings.bg.replace')}
                  </button>
                  <button
                    type="button"
                    onClick={removeWallpaper}
                    className="text-ink-mute hover:text-red-600 transition-colors"
                  >
                    {t('settings.bg.remove')}
                  </button>
                </div>
              )}
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void pickWallpaper(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <p className="mt-4 text-[11px] text-ink-mute leading-relaxed flex items-start gap-1.5">
            <ImagePlus className="w-3.5 h-3.5 mt-px shrink-0" strokeWidth={1.6} />
            {t('settings.bg.uploadHint')}
          </p>
        </Section>

        {/* 字体 */}
        <Section icon={Type} title={t('settings.font')} desc={t('settings.font.desc')}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-7">
            {FONTS.map((f) => {
              const active = settings.font === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => update('font', f.id)}
                  className={[
                    'flex items-center justify-between gap-3 border px-4 py-4 transition-all',
                    active ? 'border-gold bg-gold-soft/20' : 'border-line hover:border-gold/60',
                  ].join(' ')}
                >
                  <span className={`text-lg ${f.className} ${active ? 'text-gold' : 'text-ink'}`}>
                    {f.sample}
                  </span>
                  <span className={`text-[11px] shrink-0 ${active ? 'text-gold' : 'text-ink-mute'}`}>
                    {t(f.labelKey)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-[10px] uppercase tracking-[0.24em] text-ink-mute mb-3">
            {t('settings.fontSize')}
          </div>
          <div className="flex border border-line w-fit">
            {SCALES.map((s) => (
              <button
                key={s.id}
                onClick={() => update('fontScale', s.id)}
                className={[
                  'px-6 py-2.5 text-xs transition-colors border-r border-line last:border-r-0',
                  settings.fontScale === s.id
                    ? 'bg-ink text-white'
                    : 'text-ink-soft hover:text-gold',
                ].join(' ')}
              >
                {t(s.labelKey)}
              </button>
            ))}
          </div>
        </Section>

        {/* 语言 */}
        <Section icon={Languages} title={t('settings.language')} desc={t('settings.language.desc')}>
          <div className="grid grid-cols-3 gap-3">
            {LANGS.map((l) => {
              const active = settings.language === l.id;
              return (
                <button
                  key={l.id}
                  onClick={() => update('language', l.id as LangId)}
                  className={[
                    'border px-4 py-4 text-sm transition-all',
                    active ? 'border-gold bg-gold-soft/20 text-gold' : 'border-line text-ink-soft hover:border-gold/60',
                  ].join(' ')}
                >
                  {l.label}
                </button>
              );
            })}
          </div>
        </Section>

        {/* 数据 */}
        <Section icon={Database} title={t('settings.data')} desc={t('settings.data.desc')}>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="text-sm text-ink-soft">
              {t('home.stat.entries')} · <span className="font-display text-xl text-ink">{entryCount}</span>
            </div>
            {confirming ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onClearAll();
                    setConfirming(false);
                  }}
                  className="px-4 py-2.5 bg-red-600 text-white text-xs uppercase tracking-[0.14em] hover:bg-red-700 transition-colors"
                >
                  {t('common.confirm')}
                </button>
                <button
                  onClick={() => setConfirming(false)}
                  className="px-4 py-2.5 border border-line text-xs uppercase tracking-[0.14em] text-ink-soft hover:text-ink transition-colors"
                >
                  {t('common.cancel')}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirming(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-line text-xs uppercase tracking-[0.14em] text-ink-soft hover:border-red-400 hover:text-red-600 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                {t('settings.data.clear')}
              </button>
            )}
          </div>
          {confirming && (
            <p className="mt-3 text-xs text-red-600">{t('settings.data.clearConfirm')}</p>
          )}
        </Section>

        {/* 关于 */}
        <Section icon={Info} title={t('settings.about')} desc={t('settings.about.desc')}>
          <div className="text-sm text-ink-soft leading-relaxed space-y-1">
            <div>{t('app.name')} · Footprint</div>
            <div className="text-xs text-ink-mute">
              {t('map.source')}：map.worldmap.pro（高德底图 / 行政区索引）
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
