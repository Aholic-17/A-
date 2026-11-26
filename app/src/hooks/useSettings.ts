import { useState, useEffect, useCallback, useMemo } from 'react';
import { translate, type LangId, type I18nKey } from '@/i18n';
import { mirrorToDisk } from '@/lib/desktopBridge';
import {
  loadWallpaperUrl,
  revokeMediaUrl,
  saveWallpaper,
  deleteMedia,
  WALLPAPER_KEY,
} from '@/lib/mediaStore';

const STORAGE_KEY = 'travel-footprints:settings:v1';
/** 供备份/导入使用 */
export const SETTINGS_STORAGE_KEY = STORAGE_KEY;
const EVENT = 'travel-footprints:settings-change';

export type BackgroundId = 'natgeo' | 'morandi' | 'paper' | 'ink' | 'dawn' | 'forest' | 'custom';
export type FontId = 'sans' | 'serif' | 'rounded' | 'mono';
export type FontScale = 'sm' | 'md' | 'lg';

export interface Settings {
  background: BackgroundId;
  font: FontId;
  fontScale: FontScale;
  language: LangId;
}

const DEFAULTS: Settings = {
  background: 'natgeo',
  font: 'sans',
  fontScale: 'md',
  language: 'zh',
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULTS, ...p };
  } catch {
    return DEFAULTS;
  }
}

function apply(s: Settings) {
  const el = document.documentElement;
  el.dataset.bg = s.background;
  el.dataset.font = s.font;
  el.dataset.scale = s.fontScale;
  el.lang = s.language === 'zh' ? 'zh-CN' : s.language;
}

/** 自定义壁纸的 Blob 存在 IndexedDB，取出后写成 CSS 变量 */
async function applyCustomWallpaper() {
  const url = await loadWallpaperUrl();
  const el = document.documentElement;
  if (url) {
    el.style.setProperty('--wallpaper-custom', `url("${url}")`);
    el.dataset.hasWallpaper = 'yes';
  } else {
    el.style.removeProperty('--wallpaper-custom');
    el.dataset.hasWallpaper = 'no';
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => {
    const s = load();
    // 首屏立即生效，避免闪烁
    if (typeof document !== 'undefined') apply(s);
    return s;
  });

  useEffect(() => {
    apply(settings);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* 忽略写入失败 */
    }
    // 桌面版：设置也镜像到数据目录，换机器不用重新调一遍
    mirrorToDisk({ settings: { ...settings } as unknown as Record<string, unknown> });
    if (settings.background === 'custom') void applyCustomWallpaper();
    window.dispatchEvent(new CustomEvent(EVENT));
  }, [settings]);

  // 自定义壁纸就绪（可能是异步读 IndexedDB，也可能是刚上传）
  useEffect(() => {
    const onWallpaper = () => void applyCustomWallpaper();
    window.addEventListener('travel-footprints:wallpaper-change', onWallpaper);
    return () => window.removeEventListener('travel-footprints:wallpaper-change', onWallpaper);
  }, []);

  // 其它实例 / 其它标签页同步
  useEffect(() => {
    const handler = () => {
      const next = load();
      // 内容相同就不再 setState，避免 effect → 事件 → setState 的自激循环
      setSettings((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    window.addEventListener(EVENT, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(EVENT, handler);
      window.removeEventListener('storage', handler);
    };
  }, []);

  const update = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  const t = useMemo(
    () => (key: I18nKey, vars?: Record<string, string | number>) =>
      translate(settings.language, key, vars),
    [settings.language]
  );

  return { settings, update, t };
}

/** 保存自定义壁纸并立刻切到「自定义」背景 */
export async function setCustomWallpaper(file: File): Promise<void> {
  const url = await saveWallpaper(file);
  const el = document.documentElement;
  el.style.setProperty('--wallpaper-custom', `url("${url}")`);
  el.dataset.hasWallpaper = 'yes';
  const s = load();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, background: 'custom' }));
  apply({ ...s, background: 'custom' });
  window.dispatchEvent(new CustomEvent('travel-footprints:wallpaper-change'));
  window.dispatchEvent(new CustomEvent(EVENT));
}

export async function clearCustomWallpaper(): Promise<void> {
  revokeMediaUrl(WALLPAPER_KEY);
  await deleteMedia(WALLPAPER_KEY);
  document.documentElement.style.removeProperty('--wallpaper-custom');
  document.documentElement.dataset.hasWallpaper = 'no';
  window.dispatchEvent(new CustomEvent('travel-footprints:wallpaper-change'));
}

/* 便于在非 React 环境下读取当前语言 */
export function currentSettings(): Settings {
  if (typeof document === 'undefined') return DEFAULTS;
  return load();
}
