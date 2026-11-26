import { useEffect, useRef, useState } from 'react';
import type { I18nKey } from '@/i18n';
import { LANGS, type LangId } from '@/i18n';
import type { BackgroundId, FontId, FontScale, Settings } from '@/hooks/useSettings';
import { setCustomWallpaper, clearCustomWallpaper, SETTINGS_STORAGE_KEY } from '@/hooks/useSettings';
import { loadWallpaperUrl } from '@/lib/mediaStore';
import type { TravelEntry } from '@/types/travel';
import { TRAVELS_STORAGE_KEY } from '@/hooks/useTravels';
import { getBridge, isDesktopRuntime, type DesktopDataState } from '@/lib/desktopBridge';
import {
  buildBackup,
  backupFileName,
  downloadJson,
  parseBackup,
  pickJsonFile,
  formatBytes,
} from '@/lib/backup';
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
  FolderOpen,
  Download,
  UploadCloud,
  HardDrive,
} from 'lucide-react';

interface Props {
  settings: Settings;
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
  onClearAll: () => void;
  entryCount: number;
  travels: TravelEntry[];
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

export default function SettingsPage({
  settings,
  update,
  t,
  onClearAll,
  entryCount,
  travels,
}: Props) {
  const [confirming, setConfirming] = useState(false);

  /* ── 备份与迁移 ── */
  const desktop = isDesktopRuntime();
  const [dataState, setDataState] = useState<DesktopDataState | null>(null);
  const [transfer, setTransfer] = useState<'export' | 'import' | null>(null);
  const [note, setNote] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // 桌面版：读一次数据目录概况（条数 / 媒体 / 备份份数）
  useEffect(() => {
    const bridge = getBridge();
    if (!bridge) return;
    let alive = true;
    bridge
      .state()
      .then((s) => {
        if (alive) setDataState(s);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [entryCount, transfer]);

  const refreshDataState = async () => {
    const bridge = getBridge();
    if (!bridge) return;
    try {
      setDataState(await bridge.state());
    } catch {
      /* 忽略 */
    }
  };

  const handleExport = async () => {
    setNote(null);
    const bridge = getBridge();

    // 桌面版：整个数据目录（含照片原文件）导出到用户选的文件夹
    if (bridge) {
      setTransfer('export');
      try {
        const dir = await bridge.exportData();
        if (dir) setNote({ kind: 'ok', text: `已导出到：${dir}` });
        await refreshDataState();
      } catch (err) {
        setNote({ kind: 'err', text: `导出失败：${(err as Error).message}` });
      } finally {
        setTransfer(null);
      }
      return;
    }

    // 网页版：只能导出文字（照片在浏览器 IndexedDB 里，取不出来）
    downloadJson(
      backupFileName(),
      buildBackup(travels, settings as unknown as Record<string, unknown>, 'web')
    );
    setNote({
      kind: 'ok',
      text: `已下载备份文件（${travels.length} 条足迹）。注意：网页版备份不含照片 / 视频。`,
    });
  };

  /**
   * 从单个 .json 备份导入（桌面 / 网页通用）。
   * 桌面版会顺带写进数据目录，保证下次启动回灌的内容和这里一致。
   * 「从旧版浏览器里救出来的数据」也走这条路。
   */
  const handleImportJson = async () => {
    setNote(null);
    const picked = await pickJsonFile();
    if (!picked) return;
    try {
      const payload = parseBackup(picked.text);
      const bridge = getBridge();
      if (bridge) {
        setTransfer('import');
        await bridge.write({
          travels: payload.travels,
          ...(payload.settings ? { settings: payload.settings } : {}),
        });
        localStorage.removeItem(TRAVELS_STORAGE_KEY);
      } else {
        localStorage.setItem(TRAVELS_STORAGE_KEY, JSON.stringify(payload.travels));
        if (payload.settings) {
          localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(payload.settings));
        }
      }
      setNote({
        kind: 'ok',
        text: `已导入 ${payload.travels.length} 条足迹，正在重新加载…`,
      });
      window.setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setNote({ kind: 'err', text: (err as Error).message });
    } finally {
      setTransfer(null);
    }
  };

  /** 桌面版专用：从整个备份文件夹导入（连照片原文件一起） */
  const handleImportFolder = async () => {
    setNote(null);
    const bridge = getBridge();
    if (!bridge) return;
    setTransfer('import');
    try {
      const result = await bridge.importData();
      if (!result) return; // 用户取消
      setNote({
        kind: 'ok',
        text: `已导入 ${result.travels} 条足迹、${result.media} 个媒体文件，正在重新加载…`,
      });
      // 清掉浏览器缓存，让下次启动从磁盘回灌导入的数据
      localStorage.removeItem(TRAVELS_STORAGE_KEY);
      window.setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setNote({ kind: 'err', text: `导入失败：${(err as Error).message}` });
    } finally {
      setTransfer(null);
    }
  };

  const handleOpenDir = async () => {
    const bridge = getBridge();
    if (!bridge) return;
    const res = await bridge.openDataDir();
    if (!res.ok) setNote({ kind: 'err', text: `打开数据目录失败：${res.error ?? '未知原因'}` });
  };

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

        {/* 备份与迁移 */}
        <Section
          icon={HardDrive}
          title="备份与迁移"
          desc={
            desktop
              ? '数据以普通文件存在本机，可随时导出带走'
              : '网页版只能导出文字；要连照片一起备份，请用桌面版'
          }
        >
          {desktop && dataState && (
            <div className="mb-6 border border-line bg-surface/40 px-4 py-3 text-xs text-ink-soft space-y-1.5">
              <div className="flex items-start gap-1.5 break-all text-ink-mute">
                <FolderOpen className="w-3.5 h-3.5 mt-0.5 shrink-0" strokeWidth={1.6} />
                <span>{dataState.dir}</span>
              </div>
              <div>
                已保存 <strong className="text-ink">{dataState.travels}</strong> 条足迹 ·{' '}
                <strong className="text-ink">{dataState.media}</strong> 个媒体（
                {formatBytes(dataState.mediaBytes)}）· 每日快照{' '}
                <strong className="text-ink">{dataState.backups.length}</strong> 份
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => void handleExport()}
              disabled={transfer !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-line text-xs uppercase tracking-[0.14em] text-ink-soft hover:border-gold hover:text-gold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.6} />
              {transfer === 'export' ? '导出中…' : desktop ? '导出到文件夹' : '导出备份 (.json)'}
            </button>

            {desktop && (
              <button
                onClick={() => void handleImportFolder()}
                disabled={transfer !== null}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-line text-xs uppercase tracking-[0.14em] text-ink-soft hover:border-gold hover:text-gold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <UploadCloud className="w-3.5 h-3.5" strokeWidth={1.6} />
                {transfer === 'import' ? '导入中…' : '从文件夹导入'}
              </button>
            )}

            <button
              onClick={() => void handleImportJson()}
              disabled={transfer !== null}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-line text-xs uppercase tracking-[0.14em] text-ink-soft hover:border-gold hover:text-gold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <UploadCloud className="w-3.5 h-3.5" strokeWidth={1.6} />
              {desktop ? '从 .json 导入' : '导入备份 (.json)'}
            </button>

            {desktop && (
              <button
                onClick={() => void handleOpenDir()}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-line text-xs uppercase tracking-[0.14em] text-ink-soft hover:border-gold hover:text-gold transition-colors"
              >
                <FolderOpen className="w-3.5 h-3.5" strokeWidth={1.6} />
                打开数据目录
              </button>
            )}
          </div>

          {note && (
            <p
              className={`mt-4 text-xs leading-relaxed break-all ${
                note.kind === 'ok' ? 'text-ink-soft' : 'text-red-600'
              }`}
            >
              {note.text}
            </p>
          )}

          <ul className="mt-5 text-[11px] text-ink-mute leading-relaxed space-y-1.5">
            <li>· 桌面版导出的是整个文件夹：data.json ＋ media 里的照片原文件，复制到新电脑即可完整恢复。</li>
            <li>
              · 导入会<strong className="text-ink-soft">整体覆盖</strong>当前数据，不做合并；导入前建议先导出一份。
            </li>
            <li>· 每天首次保存时自动留一份快照，保留最近 7 天，误删了还能捞回来。</li>
          </ul>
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
