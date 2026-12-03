import { AlertCircle, Hash, KeyRound, Loader2, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KURO_BRAND_CONFIG, KURO_BRAND_LOGO_SRC } from '../core/kuro_brand.ts';
import { RETENTION_MS, traceKuroRequestStatus } from '../core/kuro_tx.ts';
import { KURO_STATUS_SUMMARIES, type KuroTraceResult } from '../core/kuro_types.ts';
import { KuroStatusBadge } from '../ui/kuro_badge.tsx';
import { KuroCountdownTimeline } from '../ui/kuro_timeline.tsx';

/**
 * Free Fire UIDベースのリクエスト追跡画面（Googleログイン不要）。
 * 18日間リアルタイム・カウントダウンと自動削除チェックを提供する。
 */
export function KuroTrackerView() {
  const [searchParams] = useSearchParams();
  const [uid, setUid] = useState(searchParams.get('uid') || '');
  const [requestId, setRequestId] = useState(searchParams.get('id') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<KuroTraceResult | null>(null);

  useEffect(() => {
    const qUid = searchParams.get('uid');
    const qId = searchParams.get('id') || '';
    if (qUid) {
      void runLookup(qUid, qId);
    }
  }, [searchParams]);

  async function runLookup(ffUid: string, refId?: string) {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await traceKuroRequestStatus(ffUid, refId);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check request status.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runLookup(uid, requestId);
  }

  function formatDateTime(iso: string | null) {
    if (!iso) return 'Just now';
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-10 sm:py-16">
      <motion.section
        initial={{ opacity: 1, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="glass-card w-full max-w-[520px] p-[26px] sm:p-9"
        aria-label="Track Your Request"
      >
        <div className="text-center mb-7">
          <div className="flex justify-center mb-4">
            <div className="p-1 rounded-2xl bg-gradient-to-br from-[#00AEFF]/60 via-[#FF4A4A]/40 to-[#FF8A4A]/50 shadow-[0_0_28px_rgba(0,174,255,0.22)]">
              <img
                src={KURO_BRAND_LOGO_SRC}
                alt="APEX CARNAGE LIVE emblem"
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-[14px] object-cover bg-[#050507]"
              />
            </div>
          </div>

          <p className="text-xs font-bold tracking-[0.18em] text-[#00AEFF] uppercase mb-2">
            {KURO_BRAND_CONFIG.brandName}
          </p>
          <h1 className="text-[30px] sm:text-[36px] font-extrabold text-white tracking-tight leading-tight">
            Track by Free Fire UID
          </h1>
          <p className="mt-2.5 text-sm text-[#94A3B8] leading-relaxed">
            Enter your Free Fire UID to check your current status and live 18-day countdown
            timeline.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="track-uid" className="block text-sm font-semibold text-[#E2E8F0] mb-2">
              Free Fire UID <span className="text-[#FF4A4A]">*</span>
            </label>
            <div className="relative">
              <Hash className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="track-uid"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Enter your 6–15 digit Free Fire UID"
                value={uid}
                onChange={(e) => setUid(e.target.value)}
                disabled={loading}
                className="input-dark-blue w-full pl-10 pr-4 py-3.5 rounded-[14px] text-sm text-white placeholder:text-[#64748B] font-mono-tabular"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="track-ref-id"
              className="block text-sm font-semibold text-[#E2E8F0] mb-2"
            >
              Request Reference ID{' '}
              <span className="text-xs font-normal text-[#64748B]">(Optional)</span>
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="track-ref-id"
                type="text"
                autoComplete="off"
                placeholder="Optional (e.g. ACL-...)"
                value={requestId}
                onChange={(e) => setRequestId(e.target.value)}
                disabled={loading}
                className="input-dark-blue w-full pl-10 pr-4 py-3.5 rounded-[14px] text-sm text-white placeholder:text-[#64748B] font-mono-tabular"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-6 rounded-[14px] font-bold text-sm sm:text-base text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-transform hover:-translate-y-0.5"
            style={{
              background: 'linear-gradient(135deg, #0088CC 0%, #00AEFF 100%)',
              boxShadow: '0 10px 28px -8px rgba(0, 174, 255, 0.5)',
            }}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Checking UID Status...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Check Live Timeline</span>
              </>
            )}
          </button>
        </form>

        {error && (
          <div
            role="alert"
            className="mt-5 p-4 rounded-xl bg-[#FF4A4A]/10 border border-[#FF4A4A]/25 flex items-start gap-3 text-xs sm:text-sm text-[#E2E8F0]"
          >
            <AlertCircle className="w-4 h-4 text-[#FF4A4A] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="mt-6 pt-6 border-t border-white/[0.08] space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs uppercase tracking-wider text-[#94A3B8] font-semibold">
                Request Reference
              </span>
              <span className="font-mono-tabular text-sm font-bold text-white">
                {result.requestId}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs uppercase tracking-wider text-[#94A3B8] font-semibold">
                Current Status
              </span>
              <KuroStatusBadge status={result.status} />
            </div>

            <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
              {KURO_STATUS_SUMMARIES[result.status]}
            </p>

            <KuroCountdownTimeline
              record={{
                id: result.requestId,
                uid: result.uid || uid.trim(),
                banDate: '',
                status: result.status,
                lookupHash: '',
                igProofHash: '',
                igProofMeta: '',
                createdAt: result.createdAt,
                updatedAt: result.updatedAt,
                expiresAt:
                  result.expiresAt ||
                  new Date(
                    (result.createdAt ? new Date(result.createdAt).getTime() : Date.now()) +
                      RETENTION_MS
                  ).toISOString(),
              }}
              onExpired={() => {
                setResult(null);
                setError(
                  'This request reached the end of its 18-day window and has been automatically removed.'
                );
              }}
            />

            <div className="pt-2 border-t border-white/[0.06] space-y-2 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#64748B]">Submitted</span>
                <span className="font-mono-tabular text-[#E2E8F0]">
                  {formatDateTime(result.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#64748B]">Last Updated</span>
                <span className="font-mono-tabular text-[#E2E8F0]">
                  {formatDateTime(result.updatedAt)}
                </span>
              </div>
            </div>
          </motion.div>
        )}

        <div className="mt-6 pt-5 border-t border-white/[0.08] flex items-center justify-between text-xs text-[#64748B]">
          <span>18-day auto-purge protected</span>
          <Link to="/" className="text-[#FF8A4A] hover:text-white font-semibold transition-colors">
            Submit New Request
          </Link>
        </div>
      </motion.section>
    </main>
  );
}
