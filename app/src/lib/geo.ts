import type { Geometry, Position } from 'geojson';

/**
 * 平面偶奇（even-odd）射线法：判断点是否落在单个环内。
 * 与多边形绕向（顺/逆时针）无关 —— 这一点很关键，因为
 * DataV / echarts 的边界数据绕向与 d3-geo 的期待相反，
 * 直接用 geoContains 会大面积误判。
 */
export function pointInRing(pt: Position, ring: Position[]): boolean {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (!Number.isFinite(xi) || !Number.isFinite(yi)) continue;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** 判断 [lng, lat] 是否落在给定 GeoJSON Geometry 内（支持 Polygon / MultiPolygon，含洞） */
export function planarContains(geometry: Geometry | null | undefined, lng: number, lat: number): boolean {
  if (!geometry) return false;
  const pt: Position = [lng, lat];

  const inPolygon = (rings: Position[][]) => {
    if (!rings.length) return false;
    if (!pointInRing(pt, rings[0])) return false;
    // 洞（第 2 个及之后的环）落在其中则视为外部
    for (let r = 1; r < rings.length; r++) {
      if (pointInRing(pt, rings[r])) return false;
    }
    return true;
  };

  if (geometry.type === 'Polygon') return inPolygon(geometry.coordinates as Position[][]);
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates as Position[][][];
    for (const poly of polys) {
      if (inPolygon(poly)) return true;
    }
  }
  return false;
}

/** 粗略外包框，用于加速判断 */
export function bboxOf(geometry: Geometry): [number, number, number, number] | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const visit = (coords: unknown): void => {
    if (Array.isArray(coords) && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
      const [x, y] = coords as [number, number];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      return;
    }
    if (Array.isArray(coords)) coords.forEach(visit);
  };
  visit((geometry as { coordinates?: unknown }).coordinates);
  if (!Number.isFinite(minX)) return null;
  return [minX, minY, maxX, maxY];
}

/** 外包框快速排除后再做精确判定 */
export function containsFast(geometry: Geometry, lng: number, lat: number): boolean {
  const bb = bboxOf(geometry);
  if (bb && (lng < bb[0] || lng > bb[2] || lat < bb[1] || lat > bb[3])) return false;
  return planarContains(geometry, lng, lat);
}
