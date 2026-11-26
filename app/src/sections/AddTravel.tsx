import { useState, useRef, useEffect } from 'react';
import { useTravels, POPULAR_CITIES } from '@/hooks/useTravels';
import {
  MOOD_OPTIONS,
  CONTINENT_OPTIONS,
  moodConfig,
  type TravelEntry,
  type Continent,
  type Mood,
  type MediaItem,
} from '@/types/travel';
import { putMedia, deleteMedia, newMediaId } from '@/lib/mediaStore';
import { X, Plus, Check, Search, Sparkles, ImagePlus, Film, Trash2 } from 'lucide-react';

/** 单个待提交媒体的预览地址 */
interface PendingMedia {
  item: MediaItem;
  previewUrl: string;
}

interface AddTravelProps {
  onClose: () => void;
}

interface FormState {
  city: string;
  country: string;
  countryCode: string;
  continent: Continent;
  lat: string;
  lng: string;
  date: string;       // YYYY-MM
  duration: string;
  title: string;
  story: string;
  highlights: string[];
  mood: Mood;
  customMood: string;
  rating: number;
  weather: string;
  companions: string;
  media: MediaItem[];
}

const emptyForm: FormState = {
  city: '',
  country: '',
  countryCode: '',
  continent: 'Asia',
  lat: '',
  lng: '',
  date: '',
  duration: '',
  title: '',
  story: '',
  highlights: [],
  mood: 'amazing',
  customMood: '',
  rating: 5,
  weather: '',
  companions: '',
  media: [],
};

type CityMatch = (typeof POPULAR_CITIES)[number];

// 智能匹配 - 支持中文 / 英文 / 拼音 / 缩写
function findMatch(query: string): { match: CityMatch | null; suggestions: CityMatch[] } {
  const q = query.trim().toLowerCase();
  if (!q) return { match: null, suggestions: [] };

  const fields = (c: CityMatch) => [c.city, c.country, c.countryCode, ...(c.aliases || [])];

  // 1. 精确匹配
  const exact = POPULAR_CITIES.filter((c) =>
    fields(c).some((f) => f.toLowerCase() === q)
  );
  if (exact.length === 1) return { match: exact[0], suggestions: [] };
  if (exact.length > 1) return { match: null, suggestions: exact.slice(0, 8) };

  // 2. 前缀匹配
  const prefix = POPULAR_CITIES.filter((c) =>
    fields(c).some((f) => f.toLowerCase().startsWith(q))
  );
  if (prefix.length === 1) return { match: prefix[0], suggestions: [] };
  if (prefix.length > 1) return { match: null, suggestions: prefix.slice(0, 8) };

  // 3. 包含匹配
  const includes = POPULAR_CITIES.filter((c) =>
    fields(c).some((f) => f.toLowerCase().includes(q))
  );
  if (includes.length === 1) return { match: includes[0], suggestions: [] };
  return { match: null, suggestions: includes.slice(0, 8) };
}

export default function AddTravel({ onClose }: AddTravelProps) {
  const { addTravel } = useTravels();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [highlightInput, setHighlightInput] = useState('');
  const [error, setError] = useState('');
  const [autoMatched, setAutoMatched] = useState<CityMatch | null>(null);
  const [suggestions, setSuggestions] = useState<CityMatch[]>([]);
  // 跟踪用户是否手动修改过自动填充的字段，避免 city 变化时覆盖
  const [userEditedGeo, setUserEditedGeo] = useState(false);

  /* ── 媒体（照片 / 视频） ── */
  const [pendingMedia, setPendingMedia] = useState<PendingMedia[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submittedRef = useRef(false);
  const pendingRef = useRef<PendingMedia[]>([]);
  useEffect(() => {
    pendingRef.current = pendingMedia;
  }, [pendingMedia]);
  // 关闭表单但并未保存 → 清理已写入 IndexedDB 的孤儿文件
  useEffect(
    () => () => {
      if (submittedRef.current) return;
      pendingRef.current.forEach((p) => {
        URL.revokeObjectURL(p.previewUrl);
        void deleteMedia(p.item.id);
      });
    },
    []
  );

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) continue;
      const id = newMediaId();
      const item: MediaItem = {
        id,
        kind: isVideo ? 'video' : 'image',
        name: file.name,
        size: file.size,
        addedAt: Date.now(),
      };
      try {
        await putMedia(id, file);
      } catch {
        continue;
      }
      setPendingMedia((prev) => [...prev, { item, previewUrl: URL.createObjectURL(file) }]);
      setForm((prev) => ({ ...prev, media: [...prev.media, item] }));
    }
  };

  const removeMedia = (id: string) => {
    setPendingMedia((prev) => {
      const target = prev.find((p) => p.item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.item.id !== id);
    });
    setForm((prev) => ({ ...prev, media: prev.media.filter((m) => m.id !== id) }));
    void deleteMedia(id);
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // 智能处理城市输入变化
  const handleCityChange = (value: string) => {
    const { match, suggestions: sugg } = findMatch(value);

    if (match) {
      // 唯一匹配 → 自动填充地理信息
      setForm((prev) => ({
        ...prev,
        city: value,
        country: userEditedGeo ? prev.country : match.country,
        countryCode: userEditedGeo ? prev.countryCode : match.countryCode,
        continent: userEditedGeo ? prev.continent : match.continent,
        lat: userEditedGeo ? prev.lat : String(match.lat),
        lng: userEditedGeo ? prev.lng : String(match.lng),
      }));
      setAutoMatched(match);
    } else {
      // 多匹配或无匹配 → 只更新城市名
      setForm((prev) => ({ ...prev, city: value }));
      setAutoMatched(null);
    }

    setSuggestions(sugg);
  };

  // 从建议中选择城市
  const pickCity = (c: CityMatch) => {
    setForm({
      city: c.city,
      country: c.country,
      countryCode: c.countryCode,
      continent: c.continent,
      lat: String(c.lat),
      lng: String(c.lng),
      date: form.date,
      duration: form.duration,
      title: form.title,
      story: form.story,
      highlights: form.highlights,
      mood: form.mood,
      customMood: form.customMood,
      rating: form.rating,
      weather: form.weather,
      companions: form.companions,
      media: form.media,
    });
    setAutoMatched(c);
    setSuggestions([]);
    setUserEditedGeo(false);
  };

  // 用户手动修改地理字段时，标记为已编辑
  const handleGeoEdit = <K extends 'country' | 'countryCode' | 'lat' | 'lng'>(key: K, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setUserEditedGeo(true);
  };

  const addHighlight = () => {
    const v = highlightInput.trim();
    if (!v) return;
    if (form.highlights.includes(v)) {
      setHighlightInput('');
      return;
    }
    setForm((p) => ({ ...p, highlights: [...p.highlights, v] }));
    setHighlightInput('');
  };

  const removeHighlight = (i: number) => {
    setForm((p) => ({ ...p, highlights: p.highlights.filter((_, idx) => idx !== i) }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.city.trim() || !form.country.trim()) {
      setError('请填写城市和国家');
      return;
    }
    const lat = parseFloat(form.lat);
    const lng = parseFloat(form.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      setError('请填写有效的经纬度（必须填才能在地图上定位）');
      return;
    }
    if (form.mood === 'custom' && !form.customMood.trim()) {
      setError('选择了自定义心情，请填写自定义心情文字');
      return;
    }

    const newTravel: Omit<TravelEntry, 'id' | 'createdAt'> = {
      city: form.city.trim(),
      country: form.country.trim(),
      countryCode: form.countryCode.trim().toUpperCase() || 'XX',
      continent: form.continent,
      date: form.date.trim() || new Date().toISOString().slice(0, 7),
      duration: form.duration.trim() || '若干天',
      title: form.title.trim() || `${form.city}的足迹`,
      story: form.story.trim() || '（未填写故事）',
      highlights: form.highlights,
      mood: form.mood,
      customMood:
        form.mood === 'custom' && form.customMood.trim() ? form.customMood.trim() : undefined,
      coordinates: { lat, lng },
      rating: form.rating,
      weather: form.weather.trim() || undefined,
      companions: form.companions.trim() || undefined,
      media: form.media.length ? form.media : undefined,
    };

    submittedRef.current = true;
    addTravel(newTravel);
    onClose();
  };

  const dateValue = form.date.match(/^\d{4}-\d{2}$/) ? form.date : '';

  return (
    <div
      className="fixed inset-0 z-[1200] bg-ink/40 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="min-h-screen flex items-start justify-center p-4 md:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full max-w-3xl bg-white border border-line my-8 shadow-lift">
          {/* Header */}
          <div className="flex items-start justify-between p-8 md:p-10 border-b border-line">
            <div>
              <div className="text-xs uppercase tracking-[0.3em] text-gold mb-3">
                New Footprint
              </div>
              <h2 className="text-3xl md:text-4xl font-semibold text-ink">
                记录一次新的抵达
              </h2>
              <p className="text-ink-mute text-sm mt-2">
                标 <span className="text-gold">*</span> 为必填，其余可以留空
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-10 h-10 flex items-center justify-center hover:text-gold transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5" strokeWidth={1.5} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-8 md:p-10 space-y-10">
            {/* Section: 地点 */}
            <div>
              <div className="flex items-baseline gap-3 mb-6">
                <span className="font-display italic text-gold text-3xl">01</span>
                <h3 className="text-xl font-semibold text-ink">地点 · Location</h3>
                <span className="text-gold text-sm">*</span>
              </div>

              <div className="space-y-6">
                {/* 城市搜索 - 智能自动填充 */}
                <div>
                  <label className="field-label">城市 / 目的地</label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-mute pointer-events-none" />
                    <input
                      type="text"
                      className="field pl-10"
                      placeholder="输入城市名自动识别：京都、Paris、Tokyo..."
                      value={form.city}
                      onChange={(e) => handleCityChange(e.target.value)}
                      autoFocus
                    />
                  </div>

                  {/* 自动匹配成功提示 */}
                  {autoMatched && (
                    <div className="mt-3 inline-flex items-center gap-2 px-3 py-2 bg-gold/10 border border-gold/30 text-gold text-sm fade-in">
                      <Sparkles className="w-4 h-4" strokeWidth={2} />
                      <span>
                        自动识别 → <strong>{autoMatched.city}</strong>, {autoMatched.country}
                        <span className="text-gold/70 ml-1">({autoMatched.countryCode})</span>
                      </span>
                    </div>
                  )}

                  {/* 多匹配时显示建议列表 */}
                  {suggestions.length > 1 && (
                    <div className="mt-3 border border-line bg-surface">
                      <div className="px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-ink-mute border-b border-line">
                        找到 {suggestions.length} 个匹配，请选择一个 ↓
                      </div>
                      <div className="flex flex-wrap gap-2 p-3">
                        {suggestions.map((c) => (
                          <button
                            key={`${c.countryCode}-${c.city}`}
                            type="button"
                            onClick={() => pickCity(c)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 border border-line bg-white hover:border-gold hover:text-gold hover:bg-gold-soft/30 transition-colors text-sm"
                          >
                            <span className="font-medium">{c.city}</span>
                            <span className="text-ink-mute">·</span>
                            <span className="text-ink-mute">{c.country}</span>
                            <span className="text-xs text-ink-mute font-mono ml-1">
                              ({c.countryCode})
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 单匹配但未自动填充（用户编辑过的情况） */}
                  {suggestions.length === 0 && !autoMatched && form.city.trim() && (
                    <div className="mt-2 text-xs text-ink-mute">
                      未在预置城市库中匹配到。你可以手动填写下方字段。
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="field-label">
                      国家 <span className="text-gold">*</span>
                      {autoMatched && !userEditedGeo && (
                        <span className="ml-2 text-[10px] text-gold normal-case tracking-normal">✓ 已自动填充</span>
                      )}
                    </label>
                    <input
                      type="text"
                      className="field"
                      value={form.country}
                      onChange={(e) => handleGeoEdit('country', e.target.value)}
                      placeholder="国家名"
                    />
                  </div>
                  <div>
                    <label className="field-label">
                      国家代码
                      {autoMatched && !userEditedGeo && (
                        <span className="ml-2 text-[10px] text-gold normal-case tracking-normal">✓ 已自动填充</span>
                      )}
                    </label>
                    <input
                      type="text"
                      className="field uppercase"
                      maxLength={2}
                      placeholder="如 JP / FR / US"
                      value={form.countryCode}
                      onChange={(e) => handleGeoEdit('countryCode', e.target.value.toUpperCase())}
                    />
                  </div>
                  <div>
                    <label className="field-label">
                      大洲
                      {autoMatched && !userEditedGeo && (
                        <span className="ml-2 text-[10px] text-gold normal-case tracking-normal">✓ 已自动填充</span>
                      )}
                    </label>
                    <select
                      className="field"
                      value={form.continent}
                      onChange={(e) => {
                        handleGeoEdit('lat', form.lat);
                        set('continent', e.target.value as Continent);
                        setUserEditedGeo(true);
                      }}
                    >
                      {CONTINENT_OPTIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="field-label">
                      纬度 / 经度
                      {autoMatched && !userEditedGeo && (
                        <span className="ml-2 text-[10px] text-gold normal-case tracking-normal">✓ 已自动填充</span>
                      )}
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="any"
                        className="field"
                        value={form.lat}
                        onChange={(e) => handleGeoEdit('lat', e.target.value)}
                        placeholder="纬度"
                      />
                      <input
                        type="number"
                        step="any"
                        className="field"
                        value={form.lng}
                        onChange={(e) => handleGeoEdit('lng', e.target.value)}
                        placeholder="经度"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="hairline" />

            {/* Section: 时间 */}
            <div>
              <div className="flex items-baseline gap-3 mb-6">
                <span className="font-display italic text-gold text-3xl">02</span>
                <h3 className="text-xl font-semibold text-ink">时间 · When</h3>
                <span className="text-xs text-ink-mute">选填</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="field-label">访问日期</label>
                  <input
                    type="month"
                    className="field"
                    value={dateValue}
                    onChange={(e) => set('date', e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">停留时长</label>
                  <input
                    type="text"
                    className="field"
                    placeholder="如 5天、2周"
                    value={form.duration}
                    onChange={(e) => set('duration', e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="hairline" />

            {/* Section: 故事 */}
            <div>
              <div className="flex items-baseline gap-3 mb-6">
                <span className="font-display italic text-gold text-3xl">03</span>
                <h3 className="text-xl font-semibold text-ink">故事 · Story</h3>
                <span className="text-xs text-ink-mute">选填</span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="field-label">
                    标题 <span className="text-xs text-ink-mute">（留空将用「城市 + 的足迹」）</span>
                  </label>
                  <input
                    type="text"
                    className="field"
                    placeholder="为这段旅程起个名字"
                    value={form.title}
                    onChange={(e) => set('title', e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">故事</label>
                  <textarea
                    className="field min-h-[120px] resize-none"
                    placeholder="说说发生了什么... 也可以留空"
                    value={form.story}
                    onChange={(e) => set('story', e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">亮点（最多 6 条）</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="field"
                      placeholder="比如 蓝湖温泉"
                      value={highlightInput}
                      onChange={(e) => setHighlightInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addHighlight();
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={addHighlight}
                      className="px-4 border border-ink hover:bg-ink hover:text-white transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  {form.highlights.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {form.highlights.map((h, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 px-3 py-1 border border-line text-sm"
                        >
                          {h}
                          <button
                            type="button"
                            onClick={() => removeHighlight(i)}
                            className="hover:text-red-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="field-label">天气（可选）</label>
                    <input
                      type="text"
                      className="field"
                      placeholder="如 晴，18°C"
                      value={form.weather}
                      onChange={(e) => set('weather', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="field-label">同伴（可选）</label>
                    <input
                      type="text"
                      className="field"
                      placeholder="如 独自旅行"
                      value={form.companions}
                      onChange={(e) => set('companions', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="hairline" />

            {/* Section: 媒体 */}
            <div>
              <div className="flex items-baseline gap-3 mb-6">
                <span className="font-display italic text-gold text-3xl">04</span>
                <h3 className="text-xl font-semibold text-ink">媒体 · Media</h3>
                <span className="text-xs text-ink-mute">选填</span>
              </div>

              <p className="text-xs text-ink-mute mb-4">
                添加本次旅行的照片或视频，会显示在「信笺」中（文件只保存在本机浏览器）。
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full border border-dashed border-line py-8 flex flex-col items-center gap-2 text-ink-mute hover:border-gold hover:text-gold transition-colors"
              >
                <ImagePlus className="w-6 h-6" strokeWidth={1.4} />
                <span className="text-sm">点击选择照片 / 视频</span>
              </button>

              {pendingMedia.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 mt-4">
                  {pendingMedia.map((p) => (
                    <div key={p.item.id} className="relative group border border-line bg-surface">
                      <div className="aspect-square overflow-hidden">
                        {p.item.kind === 'video' ? (
                          <video src={p.previewUrl} className="w-full h-full object-cover" muted />
                        ) : (
                          <img src={p.previewUrl} alt={p.item.name} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <span className="absolute left-1.5 top-1.5 px-1.5 py-0.5 bg-ink/70 text-white text-[10px] flex items-center gap-1">
                        {p.item.kind === 'video' ? <Film className="w-3 h-3" /> : null}
                        {p.item.kind === 'video' ? '视频' : '图片'}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeMedia(p.item.id)}
                        className="absolute right-1.5 top-1.5 w-6 h-6 bg-ink/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
                        aria-label="remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <div className="px-2 py-1.5 text-[10px] text-ink-mute truncate border-t border-line">
                        {p.item.name}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="hairline" />

            {/* Section: 心情 + 评分 */}
            <div>
              <div className="flex items-baseline gap-3 mb-6">
                <span className="font-display italic text-gold text-3xl">05</span>
                <h3 className="text-xl font-semibold text-ink">心情 · Mood</h3>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="field-label">为这次旅程选一种心情</label>
                  <div className="grid grid-cols-4 md:grid-cols-7 gap-2">
                    {MOOD_OPTIONS.map((m) => {
                      const conf = moodConfig[m];
                      const active = form.mood === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => set('mood', m)}
                          className={`px-4 py-3 border transition-all text-center ${
                            active
                              ? 'border-ink bg-ink text-white'
                              : 'border-line hover:border-gold text-ink-soft'
                          }`}
                        >
                          <div
                            className="text-lg mb-1"
                            style={{ color: active ? 'white' : conf.color }}
                          >
                            {conf.emoji}
                          </div>
                          <div className="text-xs">{conf.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 自定义心情输入（选择「自定义」后出现） */}
                {form.mood === 'custom' && (
                  <div className="fade-in">
                    <label className="field-label">
                      自定义心情 <span className="text-gold">*</span>
                    </label>
                    <input
                      type="text"
                      className="field"
                      placeholder="用一句话形容这次旅程的心情，如 治愈、热血、超脱尘世..."
                      value={form.customMood}
                      onChange={(e) => set('customMood', e.target.value)}
                      maxLength={20}
                      autoFocus
                    />
                    <p className="mt-2 text-xs text-ink-mute">
                      将显示在时间线、地图弹窗和心情标签中（20 字以内）。
                    </p>
                  </div>
                )}

                <div>
                  <label className="field-label">评分</label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => set('rating', n)}
                        className={`text-2xl transition-colors ${
                          n <= form.rating ? 'text-gold' : 'text-line'
                        }`}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Submit */}
            <div className="flex items-center gap-3 pt-6 border-t border-line">
              <button type="submit" className="btn-gold">
                <Check className="w-4 h-4" />
                Save Footprint
              </button>
              <button type="button" onClick={onClose} className="btn-ghost">
                Cancel
              </button>
              <span className="text-xs text-ink-mute ml-auto">
                至少需要城市、国家、经纬度
              </span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}