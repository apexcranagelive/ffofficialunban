import { AlertOctagon, Loader2, LogOut, RotateCcw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { triggerOwnerBaselineRestore } from '../core/kuro_guard.ts';
import type { IntegrityCheckState } from '../core/kuro_types.ts';
import { useKuroAuth } from '../state/kuro_auth.tsx';

/**
 * 重要構成またはブランド整合性の検証失敗時に表示される制御メンテナンス画面。
 * 正当なオーナーのみGoogle認証後にベースライン復旧を実行できる。
 */
interface Props {
  integrity: IntegrityCheckState;
  onRestored: (nextState: IntegrityCheckState) => void;
}

export function KuroMaintenanceScreen({ integrity, onRestored }: Props) {
  const { user, signInWithGoogle, logout } = useKuroAuth();
  const [restoring, setRestoring] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  async function handleOwnerRestore() {
    setRestoring(true);
    setRestoreMsg(null);
    setRestoreError(null);
    try {
      const next = await triggerOwnerBaselineRestore();
      if (next.valid) {
        setRestoreMsg('Verified production baseline restored.');
        onRestored(next);
      } else {
        setRestoreError(
          next.reason || 'Server files still require repository baseline restoration.'
        );
      }
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Unable to restore baseline.');
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050507] text-[#E2E8F0] flex items-center justify-center p-4 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 20% 20%, rgba(255,74,74,0.18), transparent 48%), radial-gradient(circle at 80% 80%, rgba(0,174,255,0.14), transparent 48%)',
        }}
      />

      <div className="glass-card relative z-10 w-full max-w-[480px] p-7 sm:p-9 space-y-6">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FF4A4A]/15 border border-[#FF4A4A]/35 flex items-center justify-center text-[#FF4A4A] shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-[#FF8A4A] uppercase mb-1">
              Maintenance Mode
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              Portal Integrity Verification Required
            </h1>
          </div>
        </div>

        <p className="text-sm text-[#94A3B8] leading-relaxed">
          The service is temporarily paused because an unauthorized configuration or asset
          modification was detected. Public operations are safely halted until verified.
        </p>

        {integrity.reason && (
          <div className="p-3.5 rounded-xl bg-black/50 border border-white/[0.08] flex items-start gap-2.5 text-xs text-[#94A3B8]">
            <AlertOctagon className="w-4 h-4 text-[#FF8A4A] shrink-0 mt-0.5" />
            <span>{integrity.reason}</span>
          </div>
        )}

        {/* オーナー向け安全復旧コントロール */}
        <div className="pt-4 border-t border-white/[0.08] space-y-3">
          <p className="text-xs font-semibold text-[#E2E8F0]">Authorized Owner Recovery</p>

          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="cta-red-orange w-full py-3 px-4 rounded-[14px] text-sm font-bold text-white cursor-pointer"
            >
              Sign in as Owner to Restore
            </button>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-[#94A3B8]">
                Signed in as <span className="text-white font-semibold">{user.email}</span>
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleOwnerRestore()}
                  disabled={restoring}
                  className="cta-red-orange flex-1 py-3 px-4 rounded-[14px] text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {restoring ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                  <span>Restore Verified Baseline</span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="px-4 py-3 rounded-[14px] border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-[#E2E8F0] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}

          {restoreMsg && (
            <p className="text-xs font-medium text-emerald-400">{restoreMsg}</p>
          )}
          {restoreError && (
            <p role="alert" className="text-xs font-medium text-[#FF4A4A]">
              {restoreError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
