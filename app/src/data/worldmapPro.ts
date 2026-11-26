/**
 * 数据源：https://map.worldmap.pro/map/country/1.html
 *
 * 该站点是一个 Leaflet 世界电子地图站（大洲 → 次区域 → 国家 → 省 → 城市 五级索引），
 * 本项目「引用」其中的以下数据与能力：
 *
 *  1) 底图瓦片：站点使用高德（AutoNavi）瓦片服务（见 /static/js/map.js 中 getAutoNaviLayer）
 *     https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style={7|8}&x={x}&y={y}&z={z}
 *     style=7 矢量底图（中文注记），style=8 路网底图
 *
 *  2) 行政区划索引：/map/continent/{id} · /map/subregion/{id} · /map/country/{id}
 *     · /map/pro/{82-115}（中国 34 个省级行政区）· /map/city/{id}
 *
 *  3) 地理编码：POST https://map.worldmap.pro/search/index.php  body: w=<地址>
 *     返回 { lat, lon } 或 { message, url }
 *
 *  4) 坐标变换：站点内置 wgs84ToGcj02（高德瓦片为 GCJ-02 火星坐标系），
 *     本项目同样移植，保证 WGS-84 的足迹坐标能正确落在高德底图上。
 */

export const WMP_ORIGIN = 'https://map.worldmap.pro';
export const WMP_SOURCE_PAGE = `${WMP_ORIGIN}/map/country/1.html`;

/** 高德瓦片模板（与 map.worldmap.pro 一致），{s} 子域 01-04，{style} 7 矢量 / 8 路网 */
export const AUTONAVI_TILE =
  'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style={style}&x={x}&y={y}&z={z}';
export const AUTONAVI_SUBDOMAINS = ['1', '2', '3', '4'];
export const AUTONAVI_ATTRIBUTION =
  '© <a href="https://map.worldmap.pro" target="_blank" rel="noreferrer">map.worldmap.pro</a> · 高德地图';

/** 各页面构造器 */
export const wmpCountryPage = (id: number) => `${WMP_ORIGIN}/map/country/${id}.html`;
export const wmpProvincePage = (id: number) => `${WMP_ORIGIN}/map/pro/${id}.html`;
export const wmpCityPage = (id: number) => `${WMP_ORIGIN}/map/city/${id}.html`;
export const WMP_SEARCH_ENDPOINT = `${WMP_ORIGIN}/search/index.php`;

/** 站点地理编码接口：地址 → 经纬度（WGS-84） */
export async function searchPlace(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await fetch(WMP_SEARCH_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `w=${encodeURIComponent(address)}`,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { lat?: number | string; lon?: number | string };
    const lat = Number(data.lat);
    const lng = Number(data.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch {
    return null;
  }
}

/** 大洲索引（来自站点导航） */
export interface WmpContinent {
  id: number;
  name: string;
}
export const WMP_CONTINENTS: WmpContinent[] = [
  { id: 1, name: '亚洲' },
  { id: 2, name: '欧洲' },
  { id: 3, name: '非洲' },
  { id: 4, name: '美洲' },
  { id: 6, name: '大洋洲' },
  { id: 7, name: '南极洲' },
];

/** 中国省级行政区索引：站点 ID（82-115）↔ 国家统计局行政区划代码（adcode） */
export interface WmpProvince {
  /** 站点 /map/pro/{wmpId} */
  wmpId: number;
  /** 行政区划代码，用于向 DataV GeoAtlas 请求该省下辖地级市边界 */
  adcode: number;
  /** 站点上的全称 */
  name: string;
  /** 简称，用于匹配用户输入的城市所属省份 */
  short: string;
}

export const WMP_PROVINCES: WmpProvince[] = [
  { wmpId: 82, adcode: 110000, name: '北京市', short: '北京' },
  { wmpId: 83, adcode: 120000, name: '天津市', short: '天津' },
  { wmpId: 84, adcode: 130000, name: '河北省', short: '河北' },
  { wmpId: 85, adcode: 140000, name: '山西省', short: '山西' },
  { wmpId: 86, adcode: 150000, name: '内蒙古自治区', short: '内蒙古' },
  { wmpId: 87, adcode: 210000, name: '辽宁省', short: '辽宁' },
  { wmpId: 88, adcode: 220000, name: '吉林省', short: '吉林' },
  { wmpId: 89, adcode: 230000, name: '黑龙江省', short: '黑龙江' },
  { wmpId: 90, adcode: 310000, name: '上海市', short: '上海' },
  { wmpId: 91, adcode: 320000, name: '江苏省', short: '江苏' },
  { wmpId: 92, adcode: 330000, name: '浙江省', short: '浙江' },
  { wmpId: 93, adcode: 340000, name: '安徽省', short: '安徽' },
  { wmpId: 94, adcode: 350000, name: '福建省', short: '福建' },
  { wmpId: 95, adcode: 360000, name: '江西省', short: '江西' },
  { wmpId: 96, adcode: 370000, name: '山东省', short: '山东' },
  { wmpId: 97, adcode: 710000, name: '台湾省', short: '台湾' },
  { wmpId: 98, adcode: 410000, name: '河南省', short: '河南' },
  { wmpId: 99, adcode: 420000, name: '湖北省', short: '湖北' },
  { wmpId: 100, adcode: 430000, name: '湖南省', short: '湖南' },
  { wmpId: 101, adcode: 440000, name: '广东省', short: '广东' },
  { wmpId: 102, adcode: 450000, name: '广西壮族自治区', short: '广西' },
  { wmpId: 103, adcode: 460000, name: '海南省', short: '海南' },
  { wmpId: 104, adcode: 500000, name: '重庆市', short: '重庆' },
  { wmpId: 105, adcode: 510000, name: '四川省', short: '四川' },
  { wmpId: 106, adcode: 520000, name: '贵州省', short: '贵州' },
  { wmpId: 107, adcode: 530000, name: '云南省', short: '云南' },
  { wmpId: 108, adcode: 540000, name: '西藏自治区', short: '西藏' },
  { wmpId: 109, adcode: 610000, name: '陕西省', short: '陕西' },
  { wmpId: 110, adcode: 620000, name: '甘肃省', short: '甘肃' },
  { wmpId: 111, adcode: 630000, name: '青海省', short: '青海' },
  { wmpId: 112, adcode: 640000, name: '宁夏回族自治区', short: '宁夏' },
  { wmpId: 113, adcode: 650000, name: '新疆维吾尔自治区', short: '新疆' },
  { wmpId: 114, adcode: 810000, name: '香港特别行政区', short: '香港' },
  { wmpId: 115, adcode: 820000, name: '澳门特别行政区', short: '澳门' },
];

/** 站点首页展示的热门城市（含城市级页面 ID） */
export interface WmpHotCity {
  id: number;
  name: string;
  /** city 级页面；直辖市则落到省级页面 */
  kind: 'city' | 'province';
  refId: number;
}
export const WMP_HOT_CITIES: WmpHotCity[] = [
  { id: 60, name: '澳门', kind: 'city', refId: 60 },
  { id: 61, name: '香港', kind: 'city', refId: 61 },
  { id: 90, name: '上海', kind: 'province', refId: 90 },
  { id: 83, name: '天津', kind: 'province', refId: 83 },
  { id: 104, name: '重庆', kind: 'province', refId: 104 },
  { id: 82, name: '北京', kind: 'province', refId: 82 },
];

export const provinceByAdcode = (adcode: number) =>
  WMP_PROVINCES.find((p) => p.adcode === adcode);

/* ══════════════════════════════════════════════════════════
 * 坐标变换（移植自 map.worldmap.pro/static/js/map.js）
 * 高德瓦片使用 GCJ-02，足迹坐标库为 WGS-84，叠加前需转换
 * ══════════════════════════════════════════════════════════ */

const A = 6378245.0;
const EE = 0.00669342162296594323;

function _transformLat(x: number, y: number) {
  let ret =
    -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function _transformLon(x: number, y: number) {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret +=
    ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return ret;
}

export function outOfChina(lat: number, lng: number) {
  return !(lng > 72.004 && lng < 137.8347 && lat > 0.8293 && lat < 55.8271);
}

/** WGS-84 → GCJ-02（火星坐标）。境外坐标原样返回。 */
export function wgs84ToGcj02(lat: number, lng: number): [number, number] {
  if (outOfChina(lat, lng)) return [lat, lng];
  let dLat = _transformLat(lng - 105.0, lat - 35.0);
  let dLng = _transformLon(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return [lat + dLat, lng + dLng];
}

/** 三级点亮的层级划分（对应地图缩放级别） */
export const LEVEL_COUNTRY = 4; // < 4    世界视图 → 点亮国家
export const LEVEL_PROVINCE = 7; // 4 ~ 6  区域视图 → 点亮省级行政区
// >= 7                          城市视图 → 点亮城市

export type LightingLevel = 'country' | 'province' | 'city';

export function levelFromZoom(zoom: number): LightingLevel {
  if (zoom < LEVEL_COUNTRY) return 'country';
  if (zoom < LEVEL_PROVINCE) return 'province';
  return 'city';
}

/** 高亮配色（与页面主题一致） */
export const LIGHT_COLORS = {
  country: { fill: '#c9a267', stroke: '#7a5c2e' },
  province: { fill: '#d0a86a', stroke: '#6f5433' },
  city: { fill: '#e0b877', stroke: '#5f4a2c' },
  base: { fill: '#f2ede2', stroke: '#b9b2a3' },
} as const;
