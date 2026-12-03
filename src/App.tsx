import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { KuroAudioProvider } from './state/kuro_audio.tsx';
import { KuroBackdrop } from './ui/kuro_backdrop.tsx';
import { KuroBoundary } from './ui/kuro_boundary.tsx';
import { KuroFooter } from './ui/kuro_footer.tsx';
import { KuroHeader } from './ui/kuro_header.tsx';
import { KuroPortalView } from './views/kuro_portal.tsx';
import { KuroTrackerView } from './views/kuro_tracker.tsx';

/**
 * 公開ポータルシェルおよび通常ルーティングコンポーネント。
 * メンテナンス画面ロックや整合性チェック待機を撤廃し、即座にポータルを表示する。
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

export default function App() {
  const isGitHubPages =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');
  const RouterComponent = isGitHubPages ? HashRouter : BrowserRouter;

  return (
    <KuroBoundary>
      <KuroAudioProvider>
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
      </KuroAudioProvider>
    </KuroBoundary>
  );
}
