// 旅行数据类型定义

export type Continent =
  | 'Asia'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Africa'
  | 'Oceania'
  | 'Antarctica';

export type Mood =
  | 'amazing'
  | 'peaceful'
  | 'exciting'
  | 'romantic'
  | 'mysterious'
  | 'nostalgic'
  | 'custom';

/** 媒体文件元数据（真正的 Blob 存在 IndexedDB，key = id） */
export interface MediaItem {
  id: string;
  kind: 'image' | 'video';
  name: string;
  size: number;
  addedAt: number;
}

export interface TravelEntry {
  id: string;
  country: string;        // 国家
  countryCode: string;    // 国家代码 ISO 3166-1 alpha-2
  city: string;           // 城市
  continent: Continent;
  date: string;           // 访问日期 YYYY-MM 或 YYYY.MM
  duration: string;       // 停留时长，如 "5天"
  title: string;          // 旅行标题
  story: string;          // 故事描述
  highlights: string[];   // 亮点
  mood: Mood;
  customMood?: string;    // 自定义心情文字（mood 为 custom 时使用）
  coordinates: {          // 真实经纬度
    lat: number;
    lng: number;
  };
  rating: number;         // 1-5
  weather?: string;       // 当时天气
  companions?: string;    // 同伴
  media?: MediaItem[];    // 照片 / 视频
  createdAt: number;      // 创建时间戳
}

export const moodConfig: Record<
  Mood,
  { label: string; emoji: string; color: string }
> = {
  amazing: { label: '惊叹', emoji: '✨', color: '#b8935a' },
  peaceful: { label: '宁静', emoji: '◐', color: '#7c9885' },
  exciting: { label: '刺激', emoji: '◆', color: '#a8553b' },
  romantic: { label: '浪漫', emoji: '◇', color: '#b8718a' },
  mysterious: { label: '神秘', emoji: '○', color: '#4a5773' },
  nostalgic: { label: '怀念', emoji: '△', color: '#8b6b4a' },
  custom: { label: '自定义', emoji: '✎', color: '#5f6b7a' },
};

export const CONTINENT_OPTIONS: Continent[] = [
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Africa',
  'Oceania',
  'Antarctica',
];

export const MOOD_OPTIONS: Mood[] = [
  'amazing',
  'peaceful',
  'exciting',
  'romantic',
  'mysterious',
  'nostalgic',
  'custom',
];