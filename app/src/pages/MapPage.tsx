import type { TravelEntry } from '@/types/travel';
import type { I18nKey } from '@/i18n';
import FootprintMap from '@/sections/FootprintMap';
import { Plus } from 'lucide-react';

interface Props {
  travels: TravelEntry[];
  t: (k: I18nKey, vars?: Record<string, string | number>) => string;
  onAdd: () => void;
}

export default function MapPage({ travels, t, onAdd }: Props) {
  return (
    <div className="px-6 md:px-12 lg:px-16 py-10 md:py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-5 mb-7">
        <div>
          <div className="text-[11px] uppercase tracking-[0.36em] text-gold mb-4">
            Footprint Lighting
          </div>
          <h1 className="text-3xl md:text-5xl font-semibold text-ink leading-tight">
            {t('map.title')}
          </h1>
        </div>

        <button onClick={onAdd} className="btn-gold !py-2.5">
          <Plus className="w-4 h-4" strokeWidth={2.2} />
          {t('home.cta.add')}
        </button>
      </div>

      {/* Map body */}
      <div className="border border-line bg-card h-[calc(100vh-260px)] min-h-[480px] overflow-hidden zoom-in">
        <FootprintMap travels={travels} t={t} />
      </div>
    </div>
  );
}
