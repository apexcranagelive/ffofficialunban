import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { verifyApplicationIntegrity } from './core/kuro_guard.ts';
import type { IntegrityCheckState } from './core/kuro_types.ts';
import { KuroAudioProvider } from './state/kuro_audio.tsx';
import { KuroAuthProvider } from './state/kuro_auth.tsx';
import { KuroBackdrop } from './ui/kuro_backdrop.tsx';
import { KuroBoundary } from './ui/kuro_boundary.tsx';
import { KuroFooter } from './ui/kuro_footer.tsx';
import { KuroHeader } from './ui/kuro_header.tsx';
import { KuroMaintenanceScreen } from './ui/kuro_maintenance.tsx';
import { KuroPortalView } from './views/kuro_portal.tsx';
import { KuroTrackerView } from './views/kuro_tracker.tsx';

/**
 * 公開ポータルシェルおよび整合性検証ゲート統合コンポーネント。
 * 管理ポータル (/admin) は完全に廃止され、不審な改変検出時はメンテナンス画面へ移行する。
 */
function PortalShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col relative bg-[#050507] text-[#E2E8F0]">
      <KuroBackdrop />
      <KuroHeader />
      {children}
      <KuroFooter />
    </div>
  );
}

function IntegrityGateRouter() {
  const [integrity, setIntegrity] = useState<IntegrityCheckState>({
    checked: false,
    valid: true,
  });

  useEffect(() => {
    let active = true;
    void verifyApplicationIntegrity().then((report) => {
      if (active) setIntegrity(report);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!integrity.checked) {
    return (
      <div className="min-h-screen bg-[#050507] text-[#E2E8F0] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#94A3B8]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FF4A4A]" />
          <span>Verifying portal integrity...</span>
        </div>
      </div>
    );
  }

  if (!integrity.valid) {
    return (
      <KuroMaintenanceScreen
        integrity={integrity}
        onRestored={(nextState) => setIntegrity(nextState)}
      />
    );
  }

  const isGitHubPages =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');
  const RouterComponent = isGitHubPages ? HashRouter : BrowserRouter;

  return (
    <RouterComponent>
      <Routes>
        <Route
          path="/"
          element={
            <PortalShell>
              <KuroPortalView />
            </PortalShell>
          }
        />
        <Route
          path="/track"
          element={
            <PortalShell>
              <KuroTrackerView />
            </PortalShell>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </RouterComponent>
  );
}

export default function App() {
  return (
    <KuroBoundary>
      <KuroAuthProvider>
        <KuroAudioProvider>
          <IntegrityGateRouter />
        </KuroAudioProvider>
      </KuroAuthProvider>
    </KuroBoundary>
  );
}
