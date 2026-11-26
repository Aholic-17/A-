import { useState } from 'react';
import Sidebar, { type PageId } from '@/components/Sidebar';
import MobileNav from '@/components/MobileNav';
import InstallApp from '@/components/InstallApp';
import HomePage from '@/pages/HomePage';
import MapPage from '@/pages/MapPage';
import LettersPage from '@/pages/LettersPage';
import SettingsPage from '@/pages/SettingsPage';
import AddTravel from '@/sections/AddTravel';
import { useTravels } from '@/hooks/useTravels';
import { useSettings } from '@/hooks/useSettings';

export default function App() {
  const [page, setPage] = useState<PageId>('home');
  const [showAdd, setShowAdd] = useState(false);

  const { travels, resetTravels } = useTravels();
  const { settings, update, t } = useSettings();

  const openAdd = () => setShowAdd(true);

  return (
    <div className="app-shell h-screen w-full flex overflow-hidden text-foreground">
      {/* 桌面：左侧竖向导航 */}
      <Sidebar current={page} onChange={setPage} t={t} />

      {/* 主内容区 */}
      <main className="app-main flex-1 h-full overflow-y-auto overflow-x-hidden fade-in" key={page}>
        {page === 'home' && (
          <HomePage travels={travels} t={t} onAdd={openAdd} onNavigate={setPage} />
        )}
        {page === 'map' && <MapPage travels={travels} t={t} onAdd={openAdd} />}
        {page === 'letters' && <LettersPage travels={travels} t={t} onAdd={openAdd} />}
        {page === 'settings' && (
          <SettingsPage
            settings={settings}
            update={update}
            t={t}
            onClearAll={resetTravels}
            entryCount={travels.length}
            travels={travels}
          />
        )}
      </main>

      {/* 手机：底部导航 */}
      <MobileNav current={page} onChange={setPage} t={t} />

      {/* 添加足迹弹窗 */}
      {showAdd && <AddTravel onClose={() => setShowAdd(false)} />}

      <InstallApp />
    </div>
  );
}
