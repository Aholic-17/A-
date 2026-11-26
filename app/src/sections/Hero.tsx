import { useState } from 'react';
import { useTravels } from '@/hooks/useTravels';
import AddTravel from './AddTravel';
import { Plus } from 'lucide-react';

export default function Hero() {
  const { travels } = useTravels();
  const [showAdd, setShowAdd] = useState(false);

  const totalCountries = new Set(travels.map((t) => t.countryCode)).size;
  const totalContinents = new Set(travels.map((t) => t.continent)).size;

  return (
    <>
      <section className="relative min-h-screen flex items-center bg-background overflow-hidden">
        {/* 顶部导航 */}
        <nav className="absolute top-0 left-0 right-0 z-10 border-b border-line/50">
          <div className="container-wide flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-gold" />
              <span className="font-semibold text-sm tracking-wide">Footprints</span>
            </div>
            <div className="hidden md:flex items-center gap-8 text-xs uppercase tracking-[0.2em] text-ink-mute">
              <a href="#atlas" className="hover:text-ink transition-colors">Atlas</a>
              <a href="#stories" className="hover:text-ink transition-colors">Stories</a>
              <a href="#stats" className="hover:text-ink transition-colors">Stats</a>
            </div>
            <button
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-[0.15em] border border-ink hover:bg-ink hover:text-white transition-colors"
            >
              <Plus className="w-3 h-3" />
              Add
            </button>
          </div>
        </nav>

        <div className="container-wide relative z-10 pt-24">
          <div className="grid grid-cols-12 gap-8 items-end">
            {/* 左侧：大标题 */}
            <div className="col-span-12 lg:col-span-8">
              <div className="flex items-center gap-3 mb-8 fade-up" style={{ animationDelay: '0s' }}>
                <div className="h-px w-8 bg-gold" />
                <span className="text-xs uppercase tracking-[0.3em] text-gold font-medium">
                  Personal Atlas · 个人旅行地图
                </span>
              </div>

              <h1
                className="text-[clamp(3rem,9vw,7.5rem)] font-semibold leading-[0.95] tracking-tight text-ink fade-up"
                style={{ animationDelay: '0.1s' }}
              >
                A quiet record
                <br />
                of everywhere
                <br />
                <span className="font-display italic font-medium text-gold">you've been.</span>
              </h1>

              <p
                className="text-ink-mute text-lg md:text-xl max-w-xl mt-10 leading-relaxed fade-up"
                style={{ animationDelay: '0.3s' }}
              >
                不是攻略，不是榜单。只是把每一次抵达，安静地折成一张地图。
                现在，你可以自己添加足迹。
              </p>

              <div
                className="flex flex-wrap items-center gap-4 mt-10 fade-up"
                style={{ animationDelay: '0.4s' }}
              >
                <button
                  onClick={() => setShowAdd(true)}
                  className="btn-gold"
                >
                  <Plus className="w-4 h-4" />
                  Add a Footprint
                </button>
                <a href="#atlas" className="btn-ghost">
                  Explore the Atlas
                </a>
              </div>
            </div>

            {/* 右侧：极简数据卡片 */}
            <div className="col-span-12 lg:col-span-4 lg:pl-8 fade-up" style={{ animationDelay: '0.5s' }}>
              <div className="border-t border-line pt-8">
                <div className="text-xs uppercase tracking-[0.3em] text-ink-mute mb-6">
                  Currently
                </div>
                <div className="grid grid-cols-2 gap-x-8 gap-y-6">
                  <div>
                    <div className="font-display text-5xl text-ink leading-none">
                      {travels.length}
                    </div>
                    <div className="text-xs uppercase tracking-[0.15em] text-ink-mute mt-2">
                      Trips
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-5xl text-ink leading-none">
                      {totalCountries}
                    </div>
                    <div className="text-xs uppercase tracking-[0.15em] text-ink-mute mt-2">
                      Countries
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-5xl text-ink leading-none">
                      {totalContinents}
                    </div>
                    <div className="text-xs uppercase tracking-[0.15em] text-ink-mute mt-2">
                      Continents
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-5xl text-gold leading-none">
                      ∞
                    </div>
                    <div className="text-xs uppercase tracking-[0.15em] text-ink-mute mt-2">
                      Stories
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 底部品牌字 */}
          <div className="absolute bottom-12 left-0 right-0">
            <div className="container-wide flex items-center justify-between text-xs uppercase tracking-[0.2em] text-ink-mute">
              <div>{new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long' })}</div>
              <div className="hidden md:block">est. 2023</div>
              <div className="flex items-center gap-2">
                <span>scroll</span>
                <div className="w-8 h-px bg-ink-mute" />
              </div>
            </div>
          </div>
        </div>

        {/* 右侧的细装饰线 */}
        <div className="absolute right-12 top-1/2 -translate-y-1/2 hidden lg:block">
          <div className="flex flex-col items-center gap-4">
            <div className="w-px h-12 bg-ink-mute" />
            <span className="text-xs uppercase tracking-[0.2em] text-ink-mute rotate-90 whitespace-nowrap">
              A Travel Journal
            </span>
            <div className="w-px h-12 bg-ink-mute" />
          </div>
        </div>
      </section>

      {showAdd && <AddTravel onClose={() => setShowAdd(false)} />}
    </>
  );
}