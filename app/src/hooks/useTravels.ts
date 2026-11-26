import { useState, useEffect, useCallback, useRef } from 'react';
import type { TravelEntry } from '@/types/travel';
import { initialTravels } from '@/data/travels';
import { getBridge, mirrorToDisk } from '@/lib/desktopBridge';

/** localStorage 键名。导入备份时需要清掉它，让下次启动从磁盘回灌。 */
export const TRAVELS_STORAGE_KEY = 'travel-footprints:v1';

const STORAGE_KEY = TRAVELS_STORAGE_KEY;

// 全局事件 - 让多个组件响应同一个数据变化
const STORAGE_EVENT = 'travel-footprints:update';
function emitUpdate() {
  window.dispatchEvent(new CustomEvent(STORAGE_EVENT));
}

function loadTravels(): TravelEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialTravels;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return initialTravels;
    // 过滤掉旧版本遗留的初始示例数据（id 以 init- 开头）
    return parsed.filter((t) => !String(t?.id ?? '').startsWith('init-'));
  } catch {
    return initialTravels;
  }
}

function saveTravels(travels: TravelEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(travels));
  } catch (e) {
    console.error('Failed to save travels', e);
  }
}

export function useTravels() {
  const [travels, setTravels] = useState<TravelEntry[]>(loadTravels);
  // 用 serialized 比较，避免引用变化引起的反馈循环
  const lastSerializedRef = useRef<string>('');

  // 初始化 lastSerializedRef
  useEffect(() => {
    lastSerializedRef.current = JSON.stringify(travels);
  }, []);

  /**
   * 桌面版回灌。
   * 浏览器存储为空时（换了机器、清过缓存、或刚从备份导入），
   * 从数据目录的 data.json 把足迹读回来，并回填 localStorage，
   * 下次启动就又回到同步读取，不会闪。
   */
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const bridge = getBridge();
    if (!bridge || travels.length > 0) return;
    void bridge
      .read()
      .then((data) => {
        const saved = Array.isArray(data?.travels) ? data.travels : [];
        if (!saved.length) return;
        lastSerializedRef.current = JSON.stringify(saved);
        saveTravels(saved);
        setTravels(saved);
      })
      .catch(() => {
        /* 读不到就当空数据，不影响正常使用 */
      });
  }, [travels.length]);

  // 同步持久化 + emit - 必须在 action 里同步调用，不能依赖 useEffect 异步
  // （因为组件（如 AddTravel 弹窗）可能在 useEffect 运行前就 unmount）
  const persistAndEmit = useCallback((next: TravelEntry[]) => {
    const serialized = JSON.stringify(next);
    if (serialized === lastSerializedRef.current) return;
    lastSerializedRef.current = serialized;
    saveTravels(next);
    // 桌面版：同时写一份到数据目录的 data.json（普通文件，可备份/可迁移）
    mirrorToDisk({ travels: next });
    emitUpdate();
  }, []);

  const addTravel = useCallback((travel: Omit<TravelEntry, 'id' | 'createdAt'>) => {
    // 直接读 localStorage 拿到最新数据，避免闭包陷阱
    const current = loadTravels();
    const next: TravelEntry[] = [
      {
        ...travel,
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
      },
      ...current,
    ];
    setTravels(next);
    // 同步持久化 + emit（关键！不能放 useEffect）
    persistAndEmit(next);
  }, [persistAndEmit]);

  const removeTravel = useCallback((id: string) => {
    const current = loadTravels();
    const next = current.filter((t) => t.id !== id);
    setTravels(next);
    persistAndEmit(next);
  }, [persistAndEmit]);

  const resetTravels = useCallback(() => {
    setTravels(initialTravels);
    persistAndEmit(initialTravels);
  }, [persistAndEmit]);

  // 监听外部 storage 变化（其它 useTravels 实例或 tab 同步）
  useEffect(() => {
    const handler = () => {
      const next = loadTravels();
      const serialized = JSON.stringify(next);
      if (serialized !== lastSerializedRef.current) {
        lastSerializedRef.current = serialized;
        setTravels(next);
      }
    };
    window.addEventListener(STORAGE_EVENT, handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener(STORAGE_EVENT, handler);
      window.removeEventListener('storage', handler);
    };
  }, []);

  return { travels, addTravel, removeTravel, resetTravels };
}

// 城市库 — 包含别名（英文/拼音/简写），方便用户输入自动识别
export interface CityEntry {
  city: string;
  aliases?: string[];
  country: string;
  countryCode: string;
  continent: TravelEntry['continent'];
  lat: number;
  lng: number;
  tier?: 't1' | 't2' | 't3';
}

export const POPULAR_CITIES: CityEntry[] = [
  // ═══════════════════════════════════════════════════════════
  // 中国（90+ 城市，优先扩展）
  // ═══════════════════════════════════════════════════════════

  // 4 直辖市 + 2 特别行政区 + 台湾省
  { city: '北京', aliases: ['Beijing', 'Peking', 'BJ', 'beijing'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 39.9042, lng: 116.4074, tier: 't1' },
  { city: '上海', aliases: ['Shanghai', 'SH', 'shanghai'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 31.2304, lng: 121.4737, tier: 't1' },
  { city: '天津', aliases: ['Tianjin', 'TJ', 'tianjin'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 39.0842, lng: 117.2009, tier: 't1' },
  { city: '重庆', aliases: ['Chongqing', 'CQ', 'chongqing'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.5630, lng: 106.5516, tier: 't1' },
  { city: '香港', aliases: ['Hong Kong', 'HK', 'Hongkong', 'hongkong'], country: '中国香港', countryCode: 'HK', continent: 'Asia', lat: 22.3193, lng: 114.1694, tier: 't1' },
  { city: '澳门', aliases: ['Macau', 'Macao', 'MO', 'macau'], country: '中国澳门', countryCode: 'MO', continent: 'Asia', lat: 22.1987, lng: 113.5439, tier: 't1' },
  { city: '台北', aliases: ['Taipei', 'TPE'], country: '中国台湾', countryCode: 'TW', continent: 'Asia', lat: 25.0330, lng: 121.5654, tier: 't1' },
  { city: '高雄', aliases: ['Kaohsiung', 'KHH'], country: '中国台湾', countryCode: 'TW', continent: 'Asia', lat: 22.6273, lng: 120.3014, tier: 't2' },
  { city: '台中', aliases: ['Taichung', 'RMQ'], country: '中国台湾', countryCode: 'TW', continent: 'Asia', lat: 24.1477, lng: 120.6736, tier: 't2' },
  { city: '台南', aliases: ['Tainan', 'TNN'], country: '中国台湾', countryCode: 'TW', continent: 'Asia', lat: 22.9999, lng: 120.2270, tier: 't2' },
  { city: '花莲', aliases: ['Hualien', 'HUN'], country: '中国台湾', countryCode: 'TW', continent: 'Asia', lat: 23.9871, lng: 121.6015, tier: 't3' },
  { city: '垦丁', aliases: ['Kenting', 'KTD'], country: '中国台湾', countryCode: 'TW', continent: 'Asia', lat: 21.9466, lng: 120.7986, tier: 't3' },

  // 省会/首府
  { city: '广州', aliases: ['Guangzhou', 'Canton', 'GZ', 'guangzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 23.1291, lng: 113.2644, tier: 't1' },
  { city: '深圳', aliases: ['Shenzhen', 'SZ', 'shenzhen'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 22.5431, lng: 114.0579, tier: 't1' },
  { city: '杭州', aliases: ['Hangzhou', 'HZ', 'hangzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 30.2741, lng: 120.1551, tier: 't1' },
  { city: '成都', aliases: ['Chengdu', 'CTU', 'chengdu'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 30.5728, lng: 104.0668, tier: 't1' },
  { city: '武汉', aliases: ['Wuhan', 'WUH', 'wuhan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 30.5928, lng: 114.3055, tier: 't1' },
  { city: '南京', aliases: ['Nanjing', 'Nankin', 'NKG', 'nanjing'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 32.0603, lng: 118.7969, tier: 't1' },
  { city: '西安', aliases: ['Xian', "Xi'an", 'SIA', 'xian'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 34.3416, lng: 108.9398, tier: 't1' },
  { city: '长沙', aliases: ['Changsha', 'CSX', 'changsha'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 28.2282, lng: 112.9388, tier: 't1' },
  { city: '哈尔滨', aliases: ['Harbin', 'HRB', 'harbin'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 45.8038, lng: 126.5350, tier: 't2' },
  { city: '长春', aliases: ['Changchun', 'CGQ', 'changchun'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 43.8868, lng: 125.3245, tier: 't2' },
  { city: '沈阳', aliases: ['Shenyang', 'SHE', 'shenyang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 41.8057, lng: 123.4315, tier: 't2' },
  { city: '济南', aliases: ['Jinan', 'TNA', 'jinan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 36.6512, lng: 117.1201, tier: 't2' },
  { city: '青岛', aliases: ['Qingdao', 'Tsingtao', 'TAO', 'qingdao'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 36.0671, lng: 120.3826, tier: 't2' },
  { city: '太原', aliases: ['Taiyuan', 'TYN', 'taiyuan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 37.8706, lng: 112.5489, tier: 't2' },
  { city: '郑州', aliases: ['Zhengzhou', 'CGO', 'zhengzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 34.7466, lng: 113.6253, tier: 't1' },
  { city: '合肥', aliases: ['Hefei', 'HFE', 'hefei'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 31.8206, lng: 117.2272, tier: 't2' },
  { city: '南昌', aliases: ['Nanchang', 'KHN', 'nanchang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 28.6820, lng: 115.8579, tier: 't2' },
  { city: '福州', aliases: ['Fuzhou', 'FOC', 'fuzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 26.0745, lng: 119.2965, tier: 't2' },
  { city: '厦门', aliases: ['Xiamen', 'Amoy', 'XMN', 'xiamen'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 24.4798, lng: 118.0894, tier: 't2' },
  { city: '兰州', aliases: ['Lanzhou', 'LHW', 'lanzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 36.0611, lng: 103.8343, tier: 't2' },
  { city: '西宁', aliases: ['Xining', 'XNN', 'xining'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 36.6232, lng: 101.7804, tier: 't3' },
  { city: '银川', aliases: ['Yinchuan', 'INC', 'yinchuan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 38.4872, lng: 106.2309, tier: 't3' },
  { city: '贵阳', aliases: ['Guiyang', 'KWE', 'guiyang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 26.6470, lng: 106.6302, tier: 't2' },
  { city: '昆明', aliases: ['Kunming', 'KMG', 'kunming'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 24.8801, lng: 102.8329, tier: 't1' },
  { city: '拉萨', aliases: ['Lhasa', 'LXA', 'lasa'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.6469, lng: 91.1175, tier: 't2' },
  { city: '乌鲁木齐', aliases: ['Urumqi', 'URC', 'wulumuqi'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 43.8256, lng: 87.6168, tier: 't2' },
  { city: '海口', aliases: ['Haikou', 'HAK', 'haikou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 20.0444, lng: 110.1989, tier: 't2' },
  { city: '三亚', aliases: ['Sanya', 'SYX', 'sanya'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 18.2528, lng: 109.5119, tier: 't2' },
  { city: '南宁', aliases: ['Nanning', 'NNG', 'nanning'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 22.8170, lng: 108.3669, tier: 't2' },
  { city: '呼和浩特', aliases: ['Hohhot', 'HET', 'huhehaote'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 40.8425, lng: 111.7492, tier: 't2' },
  { city: '石家庄', aliases: ['Shijiazhuang', 'SJW', 'shijiazhuang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 38.0428, lng: 114.5149, tier: 't2' },

  // 经济强市 / 新一线
  { city: '苏州', aliases: ['Suzhou', 'SZV', 'suzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 31.2989, lng: 120.5853, tier: 't1' },
  { city: '无锡', aliases: ['Wuxi', 'WUX', 'wuxi'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 31.4912, lng: 120.3119, tier: 't2' },
  { city: '宁波', aliases: ['Ningbo', 'NGB', 'ningbo'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.8683, lng: 121.5440, tier: 't2' },
  { city: '温州', aliases: ['Wenzhou', 'WNZ', 'wenzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 27.9938, lng: 120.6993, tier: 't2' },
  { city: '佛山', aliases: ['Foshan', 'FUO', 'foshan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 23.0218, lng: 113.1219, tier: 't2' },
  { city: '东莞', aliases: ['Dongguan', 'DGM', 'dongguan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 23.0207, lng: 113.7518, tier: 't2' },
  { city: '珠海', aliases: ['Zhuhai', 'ZUH', 'zhuhai'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 22.2710, lng: 113.5763, tier: 't2' },
  { city: '泉州', aliases: ['Quanzhou', 'JJN', 'quanzhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 24.8741, lng: 118.6757, tier: 't2' },
  { city: '烟台', aliases: ['Yantai', 'YNT', 'yantai'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 37.4638, lng: 121.4478, tier: 't2' },
  { city: '大连', aliases: ['Dalian', 'DLC', 'dalian'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 38.9140, lng: 121.6147, tier: 't2' },
  { city: '唐山', aliases: ['Tangshan', 'TVS', 'tangshan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 39.6308, lng: 118.1804, tier: 't3' },

  // 旅游热门（自然风光）
  { city: '桂林', aliases: ['Guilin', 'KWL', 'guilin'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 25.2736, lng: 110.2900, tier: 't2' },
  { city: '张家界', aliases: ['Zhangjiajie', 'DYG', 'zhangjiajie'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.1170, lng: 110.4792, tier: 't3' },
  { city: '黄山', aliases: ['Huangshan', 'huangshan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.7148, lng: 118.3376, tier: 't3' },
  { city: '九寨沟', aliases: ['Jiuzhaigou', 'JZG', 'jiuzhaigou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 33.2604, lng: 103.9234, tier: 't3' },
  { city: '大理', aliases: ['Dali', 'DLU', 'dali'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 25.6065, lng: 100.2675, tier: 't3' },
  { city: '丽江', aliases: ['Lijiang', 'LJG', 'lijiang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 26.8721, lng: 100.2330, tier: 't3' },
  { city: '香格里拉', aliases: ['Shangri-La', 'DIG', 'xianggelila'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 27.8254, lng: 99.7076, tier: 't3' },
  { city: '西双版纳', aliases: ['Xishuangbanna', 'JHG', 'xisuangbanna'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 21.9993, lng: 100.7971, tier: 't3' },
  { city: '敦煌', aliases: ['Dunhuang', 'DNH', 'dunhuang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 40.1421, lng: 94.6612, tier: 't3' },
  { city: '日喀则', aliases: ['Shigatse', 'RKZ', 'rikaze'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.2675, lng: 88.8810, tier: 't3' },
  { city: '林芝', aliases: ['Nyingchi', 'LZY', 'linzhi'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.6543, lng: 94.3624, tier: 't3' },
  { city: '喀什', aliases: ['Kashgar', 'KHG', 'kashi'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 39.4677, lng: 75.9938, tier: 't3' },
  { city: '吐鲁番', aliases: ['Turpan', 'TLQ', 'tulufan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 42.9514, lng: 89.1893, tier: 't3' },
  { city: '伊犁', aliases: ['Ili', 'Yining', 'yili'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 43.9094, lng: 81.3171, tier: 't3' },
  { city: '喀纳斯', aliases: ['Kanas', 'kanasi'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 48.6500, lng: 87.0350, tier: 't3' },
  { city: '稻城亚丁', aliases: ['Daocheng', 'Yading', 'daocheng'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.0500, lng: 100.3000, tier: 't3' },
  { city: '雨崩', aliases: ['Yubeng', 'yubeng'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 28.3943, lng: 98.8234, tier: 't3' },
  { city: '长白山', aliases: ['Changbai Mountain', 'changbaishan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 42.0562, lng: 128.0557, tier: 't3' },
  { city: '漠河', aliases: ['Mohe', 'OHE', 'mohe'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 52.9708, lng: 122.5381, tier: 't3' },
  { city: '北极村', aliases: ['Arctic Village', 'beijicun'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 53.4797, lng: 122.3397, tier: 't3' },
  { city: '雪乡', aliases: ['Xuexiang', 'xuexiang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 44.3945, lng: 128.9536, tier: 't3' },
  { city: '涠洲岛', aliases: ['Weizhou Island', 'weizhou'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 21.0833, lng: 109.1167, tier: 't3' },
  { city: '东极岛', aliases: ['Dongji Island', 'dongji'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 30.1833, lng: 122.7833, tier: 't3' },

  // 历史人文
  { city: '婺源', aliases: ['Wuyuan', 'wuyuan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.2540, lng: 117.8613, tier: 't3' },
  { city: '乌镇', aliases: ['Wuzhen', 'wuzhen'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 30.7461, lng: 120.4944, tier: 't3' },
  { city: '西塘', aliases: ['Xitang', 'xitang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 30.9356, lng: 120.8930, tier: 't3' },
  { city: '周庄', aliases: ['Zhouzhuang', 'zhouzhuang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 31.1110, lng: 120.8520, tier: 't3' },
  { city: '凤凰古城', aliases: ['Fenghuang', 'fenghuang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 27.9494, lng: 109.5992, tier: 't3' },
  { city: '平遥古城', aliases: ['Pingyao', 'pingyao'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 37.1894, lng: 112.1739, tier: 't3' },
  { city: '洛阳', aliases: ['Luoyang', 'LYA', 'luoyang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 34.6197, lng: 112.4540, tier: 't2' },
  { city: '开封', aliases: ['Kaifeng', 'kaifeng'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 34.7972, lng: 114.3072, tier: 't3' },
  { city: '曲阜', aliases: ['Qufu', 'qufu'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 35.5950, lng: 116.9860, tier: 't3' },
  { city: '泰山', aliases: ['Tai Shan', 'Mount Tai', 'taishan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 36.2540, lng: 117.1010, tier: 't3' },
  { city: '华山', aliases: ['Hua Shan', 'Mount Hua', 'huashan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 34.4833, lng: 110.0833, tier: 't3' },
  { city: '武当山', aliases: ['Wudang', 'wudang'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 32.4003, lng: 111.0044, tier: 't3' },
  { city: '峨眉山', aliases: ['Emei', 'Mount Emei', 'emei'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 29.5424, lng: 103.3346, tier: 't3' },
  { city: '五台山', aliases: ['Wutaishan', 'wutaishan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 39.0800, lng: 113.5833, tier: 't3' },
  { city: '普陀山', aliases: ['Putuo', 'putuo'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 30.0117, lng: 122.3877, tier: 't3' },
  { city: '承德', aliases: ['Chengde', 'chengde'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 40.9521, lng: 117.9634, tier: 't3' },
  { city: '北戴河', aliases: ['Beidaihe', 'beidaihe'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 39.8333, lng: 119.4833, tier: 't3' },
  { city: '张掖', aliases: ['Zhangye', 'zhangye'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 38.9301, lng: 100.4498, tier: 't3' },
  { city: '嘉峪关', aliases: ['Jiayuguan', 'jiayuguan'], country: '中国', countryCode: 'CN', continent: 'Asia', lat: 39.7726, lng: 98.2772, tier: 't3' },

  // ═══════════════════════════════════════════════════════════
  // 亚洲（其他）
  // ═══════════════════════════════════════════════════════════
  { city: '东京', aliases: ['Tokyo', 'tokyo'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 35.6762, lng: 139.6503 },
  { city: '大阪', aliases: ['Osaka', 'osaka'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 34.6937, lng: 135.5023 },
  { city: '京都', aliases: ['Kyoto', 'kyoto'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 35.0116, lng: 135.7681 },
  { city: '名古屋', aliases: ['Nagoya', 'nagoya'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 35.1815, lng: 136.9066 },
  { city: '札幌', aliases: ['Sapporo', 'sapporo'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 43.0618, lng: 141.3545 },
  { city: '福冈', aliases: ['Fukuoka', 'fukuoka'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 33.5904, lng: 130.4017 },
  { city: '横滨', aliases: ['Yokohama', 'yokohama'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 35.4437, lng: 139.6380 },
  { city: '神户', aliases: ['Kobe', 'kobe'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 34.6901, lng: 135.1955 },
  { city: '奈良', aliases: ['Nara', 'nara'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 34.6851, lng: 135.8048 },
  { city: '冲绳', aliases: ['Okinawa', 'okinawa'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 26.3344, lng: 127.8056 },
  { city: '镰仓', aliases: ['Kamakura', 'kamakura'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 35.3197, lng: 139.5467 },
  { city: '富士山', aliases: ['Mount Fuji', 'Fujisan', 'fuji'], country: '日本', countryCode: 'JP', continent: 'Asia', lat: 35.3606, lng: 138.7274 },
  { city: '首尔', aliases: ['Seoul', 'seoul'], country: '韩国', countryCode: 'KR', continent: 'Asia', lat: 37.5665, lng: 126.9780 },
  { city: '釜山', aliases: ['Busan', 'busan'], country: '韩国', countryCode: 'KR', continent: 'Asia', lat: 35.1796, lng: 129.0756 },
  { city: '济州岛', aliases: ['Jeju', 'jeju'], country: '韩国', countryCode: 'KR', continent: 'Asia', lat: 33.4996, lng: 126.5312 },
  { city: '曼谷', aliases: ['Bangkok', 'bangkok'], country: '泰国', countryCode: 'TH', continent: 'Asia', lat: 13.7563, lng: 100.5018 },
  { city: '清迈', aliases: ['Chiang Mai', 'chiangmai'], country: '泰国', countryCode: 'TH', continent: 'Asia', lat: 18.7883, lng: 98.9853 },
  { city: '普吉岛', aliases: ['Phuket', 'phuket'], country: '泰国', countryCode: 'TH', continent: 'Asia', lat: 7.8804, lng: 98.3923 },
  { city: '新加坡', aliases: ['Singapore', 'singapore'], country: '新加坡', countryCode: 'SG', continent: 'Asia', lat: 1.3521, lng: 103.8198 },
  { city: '吉隆坡', aliases: ['Kuala Lumpur', 'KL', 'kualalumpur'], country: '马来西亚', countryCode: 'MY', continent: 'Asia', lat: 3.1390, lng: 101.6869 },
  { city: '槟城', aliases: ['Penang', 'penang'], country: '马来西亚', countryCode: 'MY', continent: 'Asia', lat: 5.4145, lng: 100.3294 },
  { city: '巴厘岛', aliases: ['Bali', 'bali'], country: '印度尼西亚', countryCode: 'ID', continent: 'Asia', lat: -8.4095, lng: 115.1889 },
  { city: '雅加达', aliases: ['Jakarta', 'jakarta'], country: '印度尼西亚', countryCode: 'ID', continent: 'Asia', lat: -6.2088, lng: 106.8456 },
  { city: '马尼拉', aliases: ['Manila', 'manila'], country: '菲律宾', countryCode: 'PH', continent: 'Asia', lat: 14.5995, lng: 120.9842 },
  { city: '宿务', aliases: ['Cebu', 'cebu'], country: '菲律宾', countryCode: 'PH', continent: 'Asia', lat: 10.3157, lng: 123.8854 },
  { city: '胡志明市', aliases: ['Ho Chi Minh', 'Saigon', 'saigon'], country: '越南', countryCode: 'VN', continent: 'Asia', lat: 10.8231, lng: 106.6297 },
  { city: '河内', aliases: ['Hanoi', 'hanoi'], country: '越南', countryCode: 'VN', continent: 'Asia', lat: 21.0285, lng: 105.8542 },
  { city: '金边', aliases: ['Phnom Penh', 'phnompenh'], country: '柬埔寨', countryCode: 'KH', continent: 'Asia', lat: 11.5564, lng: 104.9282 },
  { city: '暹粒', aliases: ['Siem Reap', 'siemreap'], country: '柬埔寨', countryCode: 'KH', continent: 'Asia', lat: 13.3633, lng: 103.8564 },
  { city: '加德满都', aliases: ['Kathmandu', 'kathmandu'], country: '尼泊尔', countryCode: 'NP', continent: 'Asia', lat: 27.7172, lng: 85.3240 },
  { city: '博卡拉', aliases: ['Pokhara', 'pokhara'], country: '尼泊尔', countryCode: 'NP', continent: 'Asia', lat: 28.2096, lng: 83.9856 },
  { city: '孟买', aliases: ['Mumbai', 'mumbai'], country: '印度', countryCode: 'IN', continent: 'Asia', lat: 19.0760, lng: 72.8777 },
  { city: '德里', aliases: ['Delhi', 'New Delhi', 'delhi'], country: '印度', countryCode: 'IN', continent: 'Asia', lat: 28.7041, lng: 77.1025 },
  { city: '班加罗尔', aliases: ['Bangalore', 'bangalore'], country: '印度', countryCode: 'IN', continent: 'Asia', lat: 12.9716, lng: 77.5946 },
  { city: '加尔各答', aliases: ['Kolkata', 'Calcutta', 'kolkata'], country: '印度', countryCode: 'IN', continent: 'Asia', lat: 22.5726, lng: 88.3639 },
  { city: '科伦坡', aliases: ['Colombo', 'colombo'], country: '斯里兰卡', countryCode: 'LK', continent: 'Asia', lat: 6.9271, lng: 79.8612 },
  { city: '马尔代夫', aliases: ['Maldives', 'Male', 'maldives'], country: '马尔代夫', countryCode: 'MV', continent: 'Asia', lat: 4.1755, lng: 73.5093 },
  { city: '迪拜', aliases: ['Dubai', 'dubai'], country: '阿联酋', countryCode: 'AE', continent: 'Asia', lat: 25.2048, lng: 55.2708 },
  { city: '阿布扎比', aliases: ['Abu Dhabi', 'abudhabi'], country: '阿联酋', countryCode: 'AE', continent: 'Asia', lat: 24.4539, lng: 54.3773 },
  { city: '多哈', aliases: ['Doha', 'doha'], country: '卡塔尔', countryCode: 'QA', continent: 'Asia', lat: 25.2854, lng: 51.5310 },
  { city: '利雅得', aliases: ['Riyadh', 'riyadh'], country: '沙特阿拉伯', countryCode: 'SA', continent: 'Asia', lat: 24.7136, lng: 46.6753 },
  { city: '伊斯坦布尔', aliases: ['Istanbul', 'istanbul'], country: '土耳其', countryCode: 'TR', continent: 'Asia', lat: 41.0082, lng: 28.9784 },
  { city: '安曼', aliases: ['Amman', 'amman'], country: '约旦', countryCode: 'JO', continent: 'Asia', lat: 31.9454, lng: 35.9284 },
  { city: '特拉维夫', aliases: ['Tel Aviv', 'telaviv'], country: '以色列', countryCode: 'IL', continent: 'Asia', lat: 32.0853, lng: 34.7818 },
  { city: '耶路撒冷', aliases: ['Jerusalem', 'jerusalem'], country: '以色列', countryCode: 'IL', continent: 'Asia', lat: 31.7683, lng: 35.2137 },
  { city: '贝鲁特', aliases: ['Beirut', 'beirut'], country: '黎巴嫩', countryCode: 'LB', continent: 'Asia', lat: 33.8938, lng: 35.5018 },

  // ═══════════════════════════════════════════════════════════
  // 欧洲
  // ═══════════════════════════════════════════════════════════
  { city: '伦敦', aliases: ['London', 'london'], country: '英国', countryCode: 'GB', continent: 'Europe', lat: 51.5074, lng: -0.1278 },
  { city: '爱丁堡', aliases: ['Edinburgh', 'edinburgh'], country: '英国', countryCode: 'GB', continent: 'Europe', lat: 55.9533, lng: -3.1883 },
  { city: '曼彻斯特', aliases: ['Manchester', 'manchester'], country: '英国', countryCode: 'GB', continent: 'Europe', lat: 53.4808, lng: -2.2426 },
  { city: '利物浦', aliases: ['Liverpool', 'liverpool'], country: '英国', countryCode: 'GB', continent: 'Europe', lat: 53.4084, lng: -2.9916 },
  { city: '巴斯', aliases: ['Bath', 'bath'], country: '英国', countryCode: 'GB', continent: 'Europe', lat: 51.3811, lng: -2.3596 },
  { city: '牛津', aliases: ['Oxford', 'oxford'], country: '英国', countryCode: 'GB', continent: 'Europe', lat: 51.7520, lng: -1.2577 },
  { city: '剑桥', aliases: ['Cambridge', 'cambridge'], country: '英国', countryCode: 'GB', continent: 'Europe', lat: 52.2053, lng: 0.1218 },
  { city: '巴黎', aliases: ['Paris', 'paris'], country: '法国', countryCode: 'FR', continent: 'Europe', lat: 48.8566, lng: 2.3522 },
  { city: '尼斯', aliases: ['Nice', 'nice'], country: '法国', countryCode: 'FR', continent: 'Europe', lat: 43.7102, lng: 7.2620 },
  { city: '马赛', aliases: ['Marseille', 'marseille'], country: '法国', countryCode: 'FR', continent: 'Europe', lat: 43.2965, lng: 5.3698 },
  { city: '里昂', aliases: ['Lyon', 'lyon'], country: '法国', countryCode: 'FR', continent: 'Europe', lat: 45.7640, lng: 4.8357 },
  { city: '波尔多', aliases: ['Bordeaux', 'bordeaux'], country: '法国', countryCode: 'FR', continent: 'Europe', lat: 44.8378, lng: -0.5792 },
  { city: '凡尔赛', aliases: ['Versailles', 'versailles'], country: '法国', countryCode: 'FR', continent: 'Europe', lat: 48.8049, lng: 2.1204 },
  { city: '罗马', aliases: ['Rome', 'Roma', 'rome'], country: '意大利', countryCode: 'IT', continent: 'Europe', lat: 41.9028, lng: 12.4964 },
  { city: '威尼斯', aliases: ['Venice', 'Venezia', 'venice'], country: '意大利', countryCode: 'IT', continent: 'Europe', lat: 45.4408, lng: 12.3155 },
  { city: '佛罗伦萨', aliases: ['Florence', 'Firenze', 'florence'], country: '意大利', countryCode: 'IT', continent: 'Europe', lat: 43.7696, lng: 11.2558 },
  { city: '米兰', aliases: ['Milan', 'Milano', 'milan'], country: '意大利', countryCode: 'IT', continent: 'Europe', lat: 45.4642, lng: 9.1900 },
  { city: '那不勒斯', aliases: ['Naples', 'Napoli', 'naples'], country: '意大利', countryCode: 'IT', continent: 'Europe', lat: 40.8518, lng: 14.2681 },
  { city: '比萨', aliases: ['Pisa', 'pisa'], country: '意大利', countryCode: 'IT', continent: 'Europe', lat: 43.7228, lng: 10.4017 },
  { city: '五渔村', aliases: ['Cinque Terre', 'cinqueterre'], country: '意大利', countryCode: 'IT', continent: 'Europe', lat: 44.1284, lng: 9.7100 },
  { city: '柏林', aliases: ['Berlin', 'berlin'], country: '德国', countryCode: 'DE', continent: 'Europe', lat: 52.5200, lng: 13.4050 },
  { city: '慕尼黑', aliases: ['Munich', 'Munchen', 'munich'], country: '德国', countryCode: 'DE', continent: 'Europe', lat: 48.1351, lng: 11.5820 },
  { city: '汉堡', aliases: ['Hamburg', 'hamburg'], country: '德国', countryCode: 'DE', continent: 'Europe', lat: 53.5511, lng: 9.9937 },
  { city: '法兰克福', aliases: ['Frankfurt', 'frankfurt'], country: '德国', countryCode: 'DE', continent: 'Europe', lat: 50.1109, lng: 8.6821 },
  { city: '科隆', aliases: ['Cologne', 'Koln', 'cologne'], country: '德国', countryCode: 'DE', continent: 'Europe', lat: 50.9375, lng: 6.9603 },
  { city: '海德堡', aliases: ['Heidelberg', 'heidelberg'], country: '德国', countryCode: 'DE', continent: 'Europe', lat: 49.3988, lng: 8.6724 },
  { city: '马德里', aliases: ['Madrid', 'madrid'], country: '西班牙', countryCode: 'ES', continent: 'Europe', lat: 40.4168, lng: -3.7038 },
  { city: '巴塞罗那', aliases: ['Barcelona', 'barcelona'], country: '西班牙', countryCode: 'ES', continent: 'Europe', lat: 41.3851, lng: 2.1734 },
  { city: '塞维利亚', aliases: ['Seville', 'Sevilla', 'seville'], country: '西班牙', countryCode: 'ES', continent: 'Europe', lat: 37.3886, lng: -5.9823 },
  { city: '格拉纳达', aliases: ['Granada', 'granada'], country: '西班牙', countryCode: 'ES', continent: 'Europe', lat: 37.1773, lng: -3.5986 },
  { city: '里斯本', aliases: ['Lisbon', 'Lisboa', 'lisbon'], country: '葡萄牙', countryCode: 'PT', continent: 'Europe', lat: 38.7223, lng: -9.1393 },
  { city: '波尔图', aliases: ['Porto', 'porto'], country: '葡萄牙', countryCode: 'PT', continent: 'Europe', lat: 41.1579, lng: -8.6291 },
  { city: '阿姆斯特丹', aliases: ['Amsterdam', 'amsterdam'], country: '荷兰', countryCode: 'NL', continent: 'Europe', lat: 52.3676, lng: 4.9041 },
  { city: '鹿特丹', aliases: ['Rotterdam', 'rotterdam'], country: '荷兰', countryCode: 'NL', continent: 'Europe', lat: 51.9244, lng: 4.4777 },
  { city: '海牙', aliases: ['The Hague', 'Den Haag', 'hague'], country: '荷兰', countryCode: 'NL', continent: 'Europe', lat: 52.0705, lng: 4.3007 },
  { city: '布鲁塞尔', aliases: ['Brussels', 'brussels'], country: '比利时', countryCode: 'BE', continent: 'Europe', lat: 50.8503, lng: 4.3517 },
  { city: '布鲁日', aliases: ['Bruges', 'Brugge', 'bruges'], country: '比利时', countryCode: 'BE', continent: 'Europe', lat: 51.2093, lng: 3.2247 },
  { city: '苏黎世', aliases: ['Zurich', 'zurich'], country: '瑞士', countryCode: 'CH', continent: 'Europe', lat: 47.3769, lng: 8.5417 },
  { city: '日内瓦', aliases: ['Geneva', 'geneva'], country: '瑞士', countryCode: 'CH', continent: 'Europe', lat: 46.2044, lng: 6.1432 },
  { city: '卢塞恩', aliases: ['Lucerne', 'Luzern', 'lucerne'], country: '瑞士', countryCode: 'CH', continent: 'Europe', lat: 47.0502, lng: 8.3093 },
  { city: '因特拉肯', aliases: ['Interlaken', 'interlaken'], country: '瑞士', countryCode: 'CH', continent: 'Europe', lat: 46.6863, lng: 7.8632 },
  { city: '采尔马特', aliases: ['Zermatt', 'zermatt'], country: '瑞士', countryCode: 'CH', continent: 'Europe', lat: 46.0207, lng: 7.7491 },
  { city: '维也纳', aliases: ['Vienna', 'Wien', 'vienna'], country: '奥地利', countryCode: 'AT', continent: 'Europe', lat: 48.2082, lng: 16.3738 },
  { city: '萨尔茨堡', aliases: ['Salzburg', 'salzburg'], country: '奥地利', countryCode: 'AT', continent: 'Europe', lat: 47.8095, lng: 13.0550 },
  { city: '因斯布鲁克', aliases: ['Innsbruck', 'innsbruck'], country: '奥地利', countryCode: 'AT', continent: 'Europe', lat: 47.2692, lng: 11.4041 },
  { city: '布拉格', aliases: ['Prague', 'prague'], country: '捷克', countryCode: 'CZ', continent: 'Europe', lat: 50.0755, lng: 14.4378 },
  { city: '华沙', aliases: ['Warsaw', 'warsaw'], country: '波兰', countryCode: 'PL', continent: 'Europe', lat: 52.2297, lng: 21.0122 },
  { city: '布达佩斯', aliases: ['Budapest', 'budapest'], country: '匈牙利', countryCode: 'HU', continent: 'Europe', lat: 47.4979, lng: 19.0402 },
  { city: '雅典', aliases: ['Athens', 'athens'], country: '希腊', countryCode: 'GR', continent: 'Europe', lat: 37.9838, lng: 23.7275 },
  { city: '圣托里尼', aliases: ['Santorini', 'santorini'], country: '希腊', countryCode: 'GR', continent: 'Europe', lat: 36.3932, lng: 25.4615 },
  { city: '哥本哈根', aliases: ['Copenhagen', 'copenhagen'], country: '丹麦', countryCode: 'DK', continent: 'Europe', lat: 55.6761, lng: 12.5683 },
  { city: '斯德哥尔摩', aliases: ['Stockholm', 'stockholm'], country: '瑞典', countryCode: 'SE', continent: 'Europe', lat: 59.3293, lng: 18.0686 },
  { city: '奥斯陆', aliases: ['Oslo', 'oslo'], country: '挪威', countryCode: 'NO', continent: 'Europe', lat: 59.9139, lng: 10.7522 },
  { city: '赫尔辛基', aliases: ['Helsinki', 'helsinki'], country: '芬兰', countryCode: 'FI', continent: 'Europe', lat: 60.1699, lng: 24.9384 },
  { city: '雷克雅未克', aliases: ['Reykjavik', 'reykjavik'], country: '冰岛', countryCode: 'IS', continent: 'Europe', lat: 64.1466, lng: -21.9426 },
  { city: '都柏林', aliases: ['Dublin', 'dublin'], country: '爱尔兰', countryCode: 'IE', continent: 'Europe', lat: 53.3498, lng: -6.2603 },
  { city: '莫斯科', aliases: ['Moscow', 'moscow'], country: '俄罗斯', countryCode: 'RU', continent: 'Europe', lat: 55.7558, lng: 37.6173 },
  { city: '圣彼得堡', aliases: ['St Petersburg', 'stpetersburg'], country: '俄罗斯', countryCode: 'RU', continent: 'Europe', lat: 59.9311, lng: 30.3609 },
  { city: '杜布罗夫尼克', aliases: ['Dubrovnik', 'dubrovnik'], country: '克罗地亚', countryCode: 'HR', continent: 'Europe', lat: 42.6507, lng: 18.0944 },

  // ═══════════════════════════════════════════════════════════
  // 北美洲
  // ═══════════════════════════════════════════════════════════
  { city: '纽约', aliases: ['New York', 'NYC', 'newyork'], country: '美国', countryCode: 'US', continent: 'North America', lat: 40.7128, lng: -74.0060 },
  { city: '洛杉矶', aliases: ['Los Angeles', 'LA', 'losangeles'], country: '美国', countryCode: 'US', continent: 'North America', lat: 34.0522, lng: -118.2437 },
  { city: '旧金山', aliases: ['San Francisco', 'sanfrancisco'], country: '美国', countryCode: 'US', continent: 'North America', lat: 37.7749, lng: -122.4194 },
  { city: '芝加哥', aliases: ['Chicago', 'chicago'], country: '美国', countryCode: 'US', continent: 'North America', lat: 41.8781, lng: -87.6298 },
  { city: '西雅图', aliases: ['Seattle', 'seattle'], country: '美国', countryCode: 'US', continent: 'North America', lat: 47.6062, lng: -122.3321 },
  { city: '波士顿', aliases: ['Boston', 'boston'], country: '美国', countryCode: 'US', continent: 'North America', lat: 42.3601, lng: -71.0589 },
  { city: '华盛顿', aliases: ['Washington', 'washington'], country: '美国', countryCode: 'US', continent: 'North America', lat: 38.9072, lng: -77.0369 },
  { city: '迈阿密', aliases: ['Miami', 'miami'], country: '美国', countryCode: 'US', continent: 'North America', lat: 25.7617, lng: -80.1918 },
  { city: '拉斯维加斯', aliases: ['Las Vegas', 'Vegas', 'lasvegas'], country: '美国', countryCode: 'US', continent: 'North America', lat: 36.1699, lng: -115.1398 },
  { city: '丹佛', aliases: ['Denver', 'denver'], country: '美国', countryCode: 'US', continent: 'North America', lat: 39.7392, lng: -104.9903 },
  { city: '新奥尔良', aliases: ['New Orleans', 'neworleans'], country: '美国', countryCode: 'US', continent: 'North America', lat: 29.9511, lng: -90.0715 },
  { city: '奥斯汀', aliases: ['Austin', 'austin'], country: '美国', countryCode: 'US', continent: 'North America', lat: 30.2672, lng: -97.7431 },
  { city: '波特兰', aliases: ['Portland', 'portland'], country: '美国', countryCode: 'US', continent: 'North America', lat: 45.5152, lng: -122.6784 },
  { city: '圣地亚哥', aliases: ['San Diego', 'sandiego'], country: '美国', countryCode: 'US', continent: 'North America', lat: 32.7157, lng: -117.1611 },
  { city: '费城', aliases: ['Philadelphia', 'philadelphia'], country: '美国', countryCode: 'US', continent: 'North America', lat: 39.9526, lng: -75.1652 },
  { city: '亚特兰大', aliases: ['Atlanta', 'atlanta'], country: '美国', countryCode: 'US', continent: 'North America', lat: 33.7490, lng: -84.3880 },
  { city: '檀香山', aliases: ['Honolulu', 'Hawaii', 'honolulu'], country: '美国', countryCode: 'US', continent: 'Oceania', lat: 21.3069, lng: -157.8583 },
  { city: '黄石', aliases: ['Yellowstone', 'yellowstone'], country: '美国', countryCode: 'US', continent: 'North America', lat: 44.4280, lng: -110.5885 },
  { city: '多伦多', aliases: ['Toronto', 'toronto'], country: '加拿大', countryCode: 'CA', continent: 'North America', lat: 43.6532, lng: -79.3832 },
  { city: '温哥华', aliases: ['Vancouver', 'vancouver'], country: '加拿大', countryCode: 'CA', continent: 'North America', lat: 49.2827, lng: -123.1207 },
  { city: '蒙特利尔', aliases: ['Montreal', 'montreal'], country: '加拿大', countryCode: 'CA', continent: 'North America', lat: 45.5017, lng: -73.5673 },
  { city: '渥太华', aliases: ['Ottawa', 'ottawa'], country: '加拿大', countryCode: 'CA', continent: 'North America', lat: 45.4215, lng: -75.6972 },
  { city: '班夫', aliases: ['Banff', 'banff'], country: '加拿大', countryCode: 'CA', continent: 'North America', lat: 51.1784, lng: -115.5708 },
  { city: '惠斯勒', aliases: ['Whistler', 'whistler'], country: '加拿大', countryCode: 'CA', continent: 'North America', lat: 50.1163, lng: -122.9574 },
  { city: '墨西哥城', aliases: ['Mexico City', 'mexico'], country: '墨西哥', countryCode: 'MX', continent: 'North America', lat: 19.4326, lng: -99.1332 },
  { city: '坎昆', aliases: ['Cancun', 'cancun'], country: '墨西哥', countryCode: 'MX', continent: 'North America', lat: 21.1619, lng: -86.8515 },

  // ═══════════════════════════════════════════════════════════
  // 南美洲
  // ═══════════════════════════════════════════════════════════
  { city: '里约热内卢', aliases: ['Rio de Janeiro', 'Rio', 'rio'], country: '巴西', countryCode: 'BR', continent: 'South America', lat: -22.9068, lng: -43.1729 },
  { city: '圣保罗', aliases: ['Sao Paulo', 'saopaulo'], country: '巴西', countryCode: 'BR', continent: 'South America', lat: -23.5505, lng: -46.6333 },
  { city: '伊瓜苏', aliases: ['Iguazu', 'iguazu'], country: '巴西', countryCode: 'BR', continent: 'South America', lat: -25.5163, lng: -54.5854 },
  { city: '玛瑙斯', aliases: ['Manaus', 'manaus'], country: '巴西', countryCode: 'BR', continent: 'South America', lat: -3.1190, lng: -60.0217 },
  { city: '布宜诺斯艾利斯', aliases: ['Buenos Aires', 'buenosaires'], country: '阿根廷', countryCode: 'AR', continent: 'South America', lat: -34.6037, lng: -58.3816 },
  { city: '乌斯怀亚', aliases: ['Ushuaia', 'ushuaia'], country: '阿根廷', countryCode: 'AR', continent: 'South America', lat: -54.8019, lng: -68.3030 },
  { city: '圣地亚哥', aliases: ['Santiago', 'santiago'], country: '智利', countryCode: 'CL', continent: 'South America', lat: -33.4489, lng: -70.6693 },
  { city: '复活节岛', aliases: ['Easter Island', 'easterisland'], country: '智利', countryCode: 'CL', continent: 'South America', lat: -27.1127, lng: -109.3497 },
  { city: '利马', aliases: ['Lima', 'lima'], country: '秘鲁', countryCode: 'PE', continent: 'South America', lat: -12.0464, lng: -77.0428 },
  { city: '库斯科', aliases: ['Cusco', 'cusco'], country: '秘鲁', countryCode: 'PE', continent: 'South America', lat: -13.5320, lng: -71.9675 },
  { city: '马丘比丘', aliases: ['Machu Picchu', 'machupicchu'], country: '秘鲁', countryCode: 'PE', continent: 'South America', lat: -13.1631, lng: -72.5450 },
  { city: '乌尤尼', aliases: ['Uyuni', 'uyuni'], country: '玻利维亚', countryCode: 'BO', continent: 'South America', lat: -20.4633, lng: -67.5986 },
  { city: '拉巴斯', aliases: ['La Paz', 'lapaz'], country: '玻利维亚', countryCode: 'BO', continent: 'South America', lat: -16.4897, lng: -68.1193 },
  { city: '波哥大', aliases: ['Bogota', 'bogota'], country: '哥伦比亚', countryCode: 'CO', continent: 'South America', lat: 4.7110, lng: -74.0721 },

  // ═══════════════════════════════════════════════════════════
  // 非洲
  // ═══════════════════════════════════════════════════════════
  { city: '开罗', aliases: ['Cairo', 'cairo'], country: '埃及', countryCode: 'EG', continent: 'Africa', lat: 30.0444, lng: 31.2357 },
  { city: '卢克索', aliases: ['Luxor', 'luxor'], country: '埃及', countryCode: 'EG', continent: 'Africa', lat: 25.6872, lng: 32.6396 },
  { city: '阿斯旺', aliases: ['Aswan', 'aswan'], country: '埃及', countryCode: 'EG', continent: 'Africa', lat: 24.0889, lng: 32.8998 },
  { city: '马拉喀什', aliases: ['Marrakech', 'marrakech'], country: '摩洛哥', countryCode: 'MA', continent: 'Africa', lat: 31.6295, lng: -7.9811 },
  { city: '卡萨布兰卡', aliases: ['Casablanca', 'casablanca'], country: '摩洛哥', countryCode: 'MA', continent: 'Africa', lat: 33.5731, lng: -7.5898 },
  { city: '非斯', aliases: ['Fes', 'Fez', 'fez'], country: '摩洛哥', countryCode: 'MA', continent: 'Africa', lat: 34.0181, lng: -5.0078 },
  { city: '舍夫沙万', aliases: ['Chefchaouen', 'chefchaouen'], country: '摩洛哥', countryCode: 'MA', continent: 'Africa', lat: 35.1688, lng: -5.2636 },
  { city: '开普敦', aliases: ['Cape Town', 'capetown'], country: '南非', countryCode: 'ZA', continent: 'Africa', lat: -33.9249, lng: 18.4241 },
  { city: '约翰内斯堡', aliases: ['Johannesburg', 'johannesburg'], country: '南非', countryCode: 'ZA', continent: 'Africa', lat: -26.2041, lng: 28.0473 },
  { city: '维多利亚瀑布', aliases: ['Victoria Falls', 'victoriafalls'], country: '津巴布韦', countryCode: 'ZW', continent: 'Africa', lat: -17.9243, lng: 25.8572 },
  { city: '内罗毕', aliases: ['Nairobi', 'nairobi'], country: '肯尼亚', countryCode: 'KE', continent: 'Africa', lat: -1.2921, lng: 36.8219 },
  { city: '桑给巴尔', aliases: ['Zanzibar', 'zanzibar'], country: '坦桑尼亚', countryCode: 'TZ', continent: 'Africa', lat: -6.1659, lng: 39.2026 },

  // ═══════════════════════════════════════════════════════════
  // 大洋洲
  // ═══════════════════════════════════════════════════════════
  { city: '悉尼', aliases: ['Sydney', 'sydney'], country: '澳大利亚', countryCode: 'AU', continent: 'Oceania', lat: -33.8688, lng: 151.2093 },
  { city: '墨尔本', aliases: ['Melbourne', 'melbourne'], country: '澳大利亚', countryCode: 'AU', continent: 'Oceania', lat: -37.8136, lng: 144.9631 },
  { city: '凯恩斯', aliases: ['Cairns', 'cairns'], country: '澳大利亚', countryCode: 'AU', continent: 'Oceania', lat: -16.9186, lng: 145.7781 },
  { city: '黄金海岸', aliases: ['Gold Coast', 'goldcoast'], country: '澳大利亚', countryCode: 'AU', continent: 'Oceania', lat: -28.0167, lng: 153.4000 },
  { city: '乌鲁鲁', aliases: ['Uluru', 'Ayers Rock', 'uluru'], country: '澳大利亚', countryCode: 'AU', continent: 'Oceania', lat: -25.3444, lng: 131.0369 },
  { city: '珀斯', aliases: ['Perth', 'perth'], country: '澳大利亚', countryCode: 'AU', continent: 'Oceania', lat: -31.9505, lng: 115.8605 },
  { city: '布里斯班', aliases: ['Brisbane', 'brisbane'], country: '澳大利亚', countryCode: 'AU', continent: 'Oceania', lat: -27.4698, lng: 153.0251 },
  { city: '皇后镇', aliases: ['Queenstown', 'queenstown'], country: '新西兰', countryCode: 'NZ', continent: 'Oceania', lat: -45.0312, lng: 168.6626 },
  { city: '奥克兰', aliases: ['Auckland', 'auckland'], country: '新西兰', countryCode: 'NZ', continent: 'Oceania', lat: -36.8485, lng: 174.7633 },
  { city: '罗托鲁瓦', aliases: ['Rotorua', 'rotorua'], country: '新西兰', countryCode: 'NZ', continent: 'Oceania', lat: -38.1368, lng: 176.2497 },
  { city: '斐济', aliases: ['Fiji', 'fiji'], country: '斐济', countryCode: 'FJ', continent: 'Oceania', lat: -17.7134, lng: 178.0650 },
  { city: '大溪地', aliases: ['Tahiti', 'tahiti'], country: '法属波利尼西亚', countryCode: 'PF', continent: 'Oceania', lat: -17.6797, lng: 149.4068 },
];