import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { feature as topoFeature } from 'topojson-client';
import type { FeatureCollection, Geometry, Feature } from 'geojson';
import type { TravelEntry } from '@/types/travel';
import type { I18nKey } from '@/i18n';
import type { ChinaProvinceProps } from '@/data/chinaProvinces';
import { alpha2ToNumeric } from '@/data/countryCodes';
import { containsFast } from '@/lib/geo';
import {
  AUTONAVI_TILE,
  AUTONAVI_SUBDOMAINS,
  AUTONAVI_ATTRIBUTION,
  WMP_SOURCE_PAGE,
  LIGHT_COLORS,
  levelFromZoom,
  wgs84ToGcj02,
  type LightingLevel,
} from '@/data/worldmapPro';

const WORLD_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';
const DATAV = (adcode: number) => `https://geo.datav.aliyun.com/areas_v3/bound/${adcode}_full.json`;

type TFn = (k: I18nKey, vars?: Record<string, string | number>) => string;

interface Props {
  travels: TravelEntry[];
  t: TFn;
}

interface Pt {
  entry: TravelEntry;
  lat: number;
  lng: number;
  numeric: number | null;
}

interface LitRegion {
  key: string;
  name: string;
  count: number;
  entries: TravelEntry[];
  bounds: L.LatLngBounds | null;
}

type CityProps = { name?: string; adcode?: number; center?: [number, number] };

/* ══════════════════════════════════════════════════════════ */

export default function FootprintMap({ travels, t }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.GeoJSON | null>(null);
  const highlightRef = useRef<L.GeoJSON | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);

  const [ready, setReady] = useState(false);
  const [level, setLevel] = useState<LightingLevel>('country');
  const [worldGeo, setWorldGeo] = useState<FeatureCollection<Geometry, { name?: string }> | null>(null);
  const [provinceGeo, setProvinceGeo] = useState<FeatureCollection<Geometry, ChinaProvinceProps> | null>(null);
  const [cityLoading, setCityLoading] = useState(false);

  const [litCountries, setLitCountries] = useState<LitRegion[]>([]);
  const [litProvinces, setLitProvinces] = useState<LitRegion[]>([]);
  const [litCities, setLitCities] = useState<LitRegion[]>([]);

  const cityCacheRef = useRef<Map<number, FeatureCollection<Geometry, CityProps>>>(new Map());

  /* ── 足迹坐标统一转到 GCJ-02，与高德底图对齐 ── */
  const points = useMemo<Pt[]>(
    () =>
      travels
        .filter(
          (e) =>
            e.coordinates &&
            Number.isFinite(e.coordinates.lat) &&
            Number.isFinite(e.coordinates.lng)
        )
        .map((entry) => {
          const [lat, lng] = wgs84ToGcj02(entry.coordinates.lat, entry.coordinates.lng);
          return { entry, lat, lng, numeric: alpha2ToNumeric(entry.countryCode) };
        }),
    [travels]
  );

  /* ── 初始化地图 ── */
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [24, 60],
      zoom: 3,
      minZoom: 2,
      maxZoom: 17,
      zoomControl: true,
      worldCopyJump: true,
      attributionControl: true,
    });

    // 高德瓦片 URL 里的 {style} 由 Leaflet 的模板替换填入（7 = 中文矢量底图）
    L.tileLayer(AUTONAVI_TILE, {
      subdomains: AUTONAVI_SUBDOMAINS,
      attribution: AUTONAVI_ATTRIBUTION,
      maxZoom: 17,
      ...({ style: '7' } as L.TileLayerOptions),
    } as L.TileLayerOptions).addTo(map);

    map.on('zoomend', () => setLevel(levelFromZoom(map.getZoom())));
    mapRef.current = map;
    setReady(true);

    const t1 = window.setTimeout(() => map.invalidateSize(), 80);
    const t2 = window.setTimeout(() => map.invalidateSize(), 600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    const onResize = () => mapRef.current?.invalidateSize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  /* ── 加载世界国界 ── */
  useEffect(() => {
    let alive = true;
    fetch(WORLD_URL)
      .then((r) => r.json())
      .then((topo) => {
        if (!alive) return;
        const fc = topoFeature(topo, topo.objects.countries) as unknown as FeatureCollection<
          Geometry,
          { name?: string }
        >;
        setWorldGeo(fc);
      })
      .catch(() => setWorldGeo(null));
    return () => {
      alive = false;
    };
  }, []);

  /* ── 加载中国省界（打包进 JS，动态 import 代码分割） ── */
  useEffect(() => {
    let alive = true;
    import('@/data/chinaProvinces')
      .then((mod) => {
        if (!alive) return;
        setProvinceGeo(mod.default as FeatureCollection<Geometry, ChinaProvinceProps>);
      })
      .catch(() => setProvinceGeo(null));
    return () => {
      alive = false;
    };
  }, []);

  /* ── L1 国家点亮 ── */
  useEffect(() => {
    if (!worldGeo || !points.length) {
      setLitCountries([]);
      return;
    }
    const byId = new Map<number, TravelEntry[]>();
    for (const p of points) {
      if (p.numeric == null) continue;
      const arr = byId.get(p.numeric) ?? [];
      arr.push(p.entry);
      byId.set(p.numeric, arr);
    }
    const result: LitRegion[] = [];
    for (const fc of worldGeo.features) {
      const id = Number((fc as Feature & { id?: string | number }).id);
      if (!Number.isFinite(id)) continue;
      const entries = byId.get(id);
      if (!entries) continue;
      result.push({
        key: String(id),
        name: fc.properties?.name ?? entries[0].country,
        count: entries.length,
        entries,
        bounds: safeBounds(fc),
      });
    }
    result.sort((a, b) => b.count - a.count);
    setLitCountries(result);
  }, [worldGeo, points]);

  /* ── L2 省级点亮 ── */
  useEffect(() => {
    if (!provinceGeo || !points.length) {
      setLitProvinces([]);
      return;
    }
    const buckets = new Map<string, TravelEntry[]>();
    for (const f of provinceGeo.features) {
      const collect: TravelEntry[] = [];
      for (const p of points) {
        if (containsFast(f.geometry, p.lng, p.lat)) collect.push(p.entry);
      }
      if (collect.length) {
        const adcode = f.properties?.adcode;
        buckets.set(String(adcode ?? f.properties?.name ?? ''), collect);
      }
    }
    const result: LitRegion[] = [];
    for (const f of provinceGeo.features) {
      const key = String(f.properties?.adcode ?? f.properties?.name ?? '');
      const entries = buckets.get(key);
      if (!entries) continue;
      result.push({
        key,
        name: f.properties?.name ?? key,
        count: entries.length,
        entries,
        bounds: safeBounds(f),
      });
    }
    result.sort((a, b) => b.count - a.count);
    setLitProvinces(result);
  }, [provinceGeo, points]);

  /* ── L3 城市点亮：按需拉取已点亮省份的下辖地级市边界 ── */
  useEffect(() => {
    let alive = true;
    const provKeys = litProvinces.map((p) => Number(p.key)).filter((n) => Number.isFinite(n));
    if (!provKeys.length) {
      setLitCities([]);
      return;
    }
    setCityLoading(true);
    (async () => {
      for (const adcode of provKeys) {
        if (cityCacheRef.current.has(adcode)) continue;
        try {
          const res = await fetch(DATAV(adcode));
          if (!res.ok) continue;
          const fc = (await res.json()) as FeatureCollection<Geometry, CityProps>;
          if (fc?.features?.length) cityCacheRef.current.set(adcode, fc);
        } catch {
          /* 单个省拉取失败不影响其它省 */
        }
      }
      if (!alive) return;

      const result: LitRegion[] = [];
      for (const adcode of provKeys) {
        const fc = cityCacheRef.current.get(adcode);
        if (!fc) continue;
        for (const f of fc.features) {
          const collect: TravelEntry[] = [];
          for (const p of points) {
            if (containsFast(f.geometry, p.lng, p.lat)) collect.push(p.entry);
          }
          if (!collect.length) continue;
          const key = String(f.properties?.adcode ?? f.properties?.name ?? '');
          result.push({
            key,
            name: f.properties?.name ?? key,
            count: collect.length,
            entries: collect,
            bounds: safeBounds(f),
          });
        }
      }
      result.sort((a, b) => b.count - a.count);
      setLitCities(result);
      setCityLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [litProvinces, points]);

  /* ── 底图：世界国界（淡色） ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !worldGeo) return;
    baseLayerRef.current?.remove();
    const layer = L.geoJSON(worldGeo as unknown as GeoJSON.GeoJsonObject, {
      style: () => ({
        fillColor: LIGHT_COLORS.base.fill,
        fillOpacity: 0.28,
        color: LIGHT_COLORS.base.stroke,
        weight: 0.6,
        opacity: 0.7,
      }),
      interactive: false,
    }).addTo(map);
    baseLayerRef.current = layer;
    return () => {
      layer.remove();
    };
  }, [worldGeo, ready]);

  /* ── 高亮层：按当前层级渲染被点亮区域 ── */
  const highlightFeatures = useMemo<Feature<Geometry, Record<string, unknown>>[]>(() => {
    if (level === 'country') {
      const ids = new Set(litCountries.map((c) => c.key));
      return (worldGeo?.features ?? []).filter((f) =>
        ids.has(String((f as Feature & { id?: string | number }).id))
      ) as Feature<Geometry, Record<string, unknown>>[];
    }
    if (level === 'province') {
      if (litProvinces.length && provinceGeo) {
        const keys = new Set(litProvinces.map((p) => p.key));
        return provinceGeo.features.filter((f) =>
          keys.has(String(f.properties?.adcode ?? f.properties?.name ?? ''))
        ) as unknown as Feature<Geometry, Record<string, unknown>>[];
      }
      const ids = new Set(litCountries.map((c) => c.key));
      return (worldGeo?.features ?? []).filter((f) =>
        ids.has(String((f as Feature & { id?: string | number }).id))
      ) as Feature<Geometry, Record<string, unknown>>[];
    }
    // city
    if (litCities.length) {
      const out: Feature<Geometry, Record<string, unknown>>[] = [];
      const keys = new Set(litCities.map((c) => c.key));
      cityCacheRef.current.forEach((fc) => {
        fc.features.forEach((f) => {
          const k = String(f.properties?.adcode ?? f.properties?.name ?? '');
          if (keys.has(k)) out.push(f as Feature<Geometry, Record<string, unknown>>);
        });
      });
      return out;
    }
    if (litProvinces.length && provinceGeo) {
      const keys = new Set(litProvinces.map((p) => p.key));
      return provinceGeo.features.filter((f) =>
        keys.has(String(f.properties?.adcode ?? f.properties?.name ?? ''))
      ) as unknown as Feature<Geometry, Record<string, unknown>>[];
    }
    return [];
  }, [level, litCountries, litProvinces, litCities, worldGeo, provinceGeo]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    highlightRef.current?.remove();
    if (!highlightFeatures.length) {
      highlightRef.current = null;
      return;
    }
    const color = LIGHT_COLORS[level];
    const layer = L.geoJSON(
      { type: 'FeatureCollection', features: highlightFeatures } as unknown as GeoJSON.GeoJsonObject,
      {
        style: () => ({
          fillColor: color.fill,
          fillOpacity: 0.72,
          color: color.stroke,
          weight: 1.1,
          opacity: 0.9,
        }),
      }
    ).addTo(map);
    highlightRef.current = layer;
    return () => {
      layer.remove();
    };
  }, [highlightFeatures, level]);

  /* ── 足迹点 ── */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markerLayerRef.current?.remove();
    const group = L.layerGroup().addTo(map);

    const r = level === 'city' ? 6 : level === 'province' ? 5 : 3.5;

    for (const p of points) {
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: r,
        fillColor: '#b8935a',
        fillOpacity: 0.95,
        color: '#ffffff',
        weight: 1.4,
        opacity: 0.9,
      });
      marker.bindPopup(popupHtml(p.entry, t), { maxWidth: 280, className: 'fp-popup' });
      marker.addTo(group);
    }
    markerLayerRef.current = group;
    return () => {
      group.remove();
    };
  }, [points, level, t]);

  /* ── 首次进入：把视野收到所有足迹所在的大致区域（留在国家层级） ── */
  const didFitRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || didFitRef.current || !points.length) return;
    didFitRef.current = true;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [70, 70], maxZoom: 3 });
  }, [ready, points]);

  /* ── 列表项点击：飞到该区域 ── */
  const flyTo = useCallback((region: LitRegion) => {
    const map = mapRef.current;
    if (!map || !region.bounds || !region.bounds.isValid()) return;
    map.flyToBounds(region.bounds, { padding: [40, 40], maxZoom: 11, duration: 0.8 });
  }, []);

  const resetView = useCallback(() => {
    mapRef.current?.flyTo([24, 60], 3, { duration: 0.8 });
  }, []);

  const currentList =
    level === 'country' ? litCountries : level === 'province' ? litProvinces : litCities;

  const levelLabel =
    level === 'country' ? t('map.level.country') : level === 'province' ? t('map.level.province') : t('map.level.city');

  return (
    <div className="flex flex-col lg:flex-row gap-0 h-full min-h-[560px]">
      {/* 地图 */}
      <div className="relative flex-1 min-h-[420px]">
        <div ref={containerRef} className="absolute inset-0 z-0" />

        {/* 左上：层级徽标 */}
        <div className="absolute left-3 top-3 z-[500] flex flex-col gap-2 pointer-events-none">
          <div className="pointer-events-auto bg-card/95 border border-line px-3 py-2 shadow-minimal">
            <div className="text-[10px] uppercase tracking-[0.2em] text-ink-mute">
              {t('map.level')}
            </div>
            <div className="text-sm font-semibold text-ink flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-gold" />
              {levelLabel}
              {cityLoading && <span className="text-[10px] text-ink-mute">…</span>}
            </div>
          </div>
          <div className="pointer-events-auto bg-card/95 border border-line px-3 py-2 shadow-minimal text-[11px] text-ink-mute max-w-[220px] leading-relaxed">
            {t('map.tip')}
          </div>
        </div>

        {/* 右上：回到全球视野 */}
        <button
          onClick={resetView}
          className="absolute right-3 top-3 z-[500] bg-card/95 border border-line px-3 py-2 text-[11px] text-ink-soft hover:text-gold hover:border-gold transition-colors shadow-minimal"
        >
          {t('map.reset')}
        </button>

        {/* 图例 */}
        <div className="absolute left-3 bottom-3 z-[500] bg-card/95 border border-line px-3 py-2 shadow-minimal flex items-center gap-4 text-[11px]">
          <span className="flex items-center gap-1.5 text-ink-soft">
            <span
              className="w-3 h-3 border"
              style={{ background: LIGHT_COLORS[level].fill, borderColor: LIGHT_COLORS[level].stroke }}
            />
            {level === 'country'
              ? t('map.lit.country')
              : level === 'province'
                ? t('map.lit.province')
                : t('map.lit.city')}
          </span>
          <span className="flex items-center gap-1.5 text-ink-soft">
            <span className="w-2.5 h-2.5 rounded-full bg-gold" />
            {t('map.marks')} · {points.length}
          </span>
        </div>
      </div>

      {/* 右侧点亮清单 */}
      <div className="lg:w-[268px] shrink-0 border-t lg:border-t-0 lg:border-l border-line bg-surface/40 flex flex-col">
        <div className="px-4 py-3 border-b border-line">
          <div className="text-[10px] uppercase tracking-[0.2em] text-ink-mute">
            {level === 'country'
              ? t('map.lit.country')
              : level === 'province'
                ? t('map.lit.province')
                : t('map.lit.city')}
          </div>
          <div className="text-2xl font-display text-ink">{currentList.length}</div>
        </div>

        <div className="flex-1 overflow-y-auto max-h-[280px] lg:max-h-none">
          {currentList.length === 0 && (
            <div className="px-4 py-8 text-xs text-ink-mute leading-relaxed">
              {points.length === 0
                ? t('home.empty.desc')
                : level === 'city'
                  ? t('map.loading')
                  : t('map.tip')}
            </div>
          )}
          {currentList.map((region) => (
            <button
              key={region.key}
              onClick={() => flyTo(region)}
              className="w-full text-left px-4 py-3 border-b border-line hover:bg-gold-soft/30 transition-colors group"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-ink truncate group-hover:text-gold transition-colors">
                  {region.name}
                </span>
                <span className="text-[11px] font-mono text-ink-mute shrink-0">
                  ×{region.count}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-ink-mute truncate">
                {region.entries.map((e) => e.city).join(' · ')}
              </div>
            </button>
          ))}
        </div>

        <a
          href={WMP_SOURCE_PAGE}
          target="_blank"
          rel="noreferrer"
          className="px-4 py-3 border-t border-line text-[10px] text-ink-mute hover:text-gold transition-colors leading-relaxed block"
        >
          {t('map.source')}：map.worldmap.pro ↗
        </a>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════ */

function safeBounds(f: Feature<Geometry, unknown>): L.LatLngBounds | null {
  try {
    const b = L.geoJSON(f as unknown as GeoJSON.GeoJsonObject).getBounds();
    return b.isValid() ? b : null;
  } catch {
    return null;
  }
}

function popupHtml(entry: TravelEntry, t: TFn): string {
  const story = (entry.story || '').replace(/[<>]/g, '');
  const excerpt = story.length > 110 ? `${story.slice(0, 110)}…` : story;
  return `
    <div style="font-family:inherit;min-width:200px">
      <div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#8a8578">
        ${escapeHtml(entry.date)}
      </div>
      <div style="font-size:15px;font-weight:600;color:#201e1b;margin:4px 0 2px">
        ${escapeHtml(entry.title || entry.city)}
      </div>
      <div style="font-size:12px;color:#6b6862;margin-bottom:6px">
        ${escapeHtml(entry.city)}, ${escapeHtml(entry.country)}
      </div>
      ${excerpt ? `<div style="font-size:12px;color:#4a4642;line-height:1.6">${escapeHtml(excerpt)}</div>` : ''}
      <div style="margin-top:8px;font-size:11px;color:#b8935a">
        ${'★'.repeat(entry.rating)}${'☆'.repeat(Math.max(0, 5 - entry.rating))}
        ${entry.media?.length ? ` · ${t('letters.media')} ${entry.media.length}` : ''}
      </div>
    </div>
  `;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
