import { Loader2, PlusCircle, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KURO_BRAND_CONFIG, KURO_BRAND_LOGO_SRC } from '../core/kuro_brand.ts';
import {
  purgeExpiredRequestRecord,
  submitKuroRequest,
  syncLocalTimelineRequests,
} from '../core/kuro_tx.ts';
import type { KuroProgressStep, KuroRequestRecord } from '../core/kuro_types.ts';
import { KuroStatusBadge } from '../ui/kuro_badge.tsx';
import { KuroCommunityModal } from '../ui/kuro_community.tsx';
import { KuroRequestForm } from '../ui/kuro_form.tsx';
import { KuroProgressBar } from '../ui/kuro_progress.tsx';
import { KuroResultView } from '../ui/kuro_result.tsx';
import { KuroCountdownTimeline } from '../ui/kuro_timeline.tsx';

/**
 * メインポータル画面（Googleログイン不要・Free Fire UID完結型）。
 * 中央に公式ロゴを配置し、申請フォーム・ローカルIG検証・18日間リアルタイムタイムラインを提供する。
 */
type PortalStage = 'loading' | 'timeline' | 'form' | 'processing' | 'result';

interface StagedFormValues {
  uid: string;
  banDate: string;
  contactEmail?: string;
  igProofHash: string;
  igProofMeta: string;
}

export function KuroPortalView() {
  const [stage, setStage] = useState<PortalStage>('loading');
  const [activeRequests, setActiveRequests] = useState<KuroRequestRecord[]>([]);
  const [purgedNotice, setPurgedNotice] = useState<string | null>(null);
  const [stagedValues, setStagedValues] = useState<StagedFormValues | null>(null);
  const [communityOpen, setCommunityOpen] = useState(false);
  const [progress, setProgress] = useState<KuroProgressStep>({
    percent: 10,
    label: 'Validating request.',
  });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<KuroRequestRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStage('loading');

    void syncLocalTimelineRequests()
      .then(({ active, purgedCount }) => {
        if (cancelled) return;
        setActiveRequests(active);
        if (purgedCount > 0) {
          setPurgedNotice(
            'Your previous 18-day request cycle ended and its stored data was automatically deleted.'
          );
        }
        setStage(active.length > 0 ? 'timeline' : 'form');
      })
      .catch(() => {
        if (!cancelled) {
          setStage('form');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleFormValidated(values: StagedFormValues) {
    setStagedValues(values);
    setSubmitError(null);
    setCommunityOpen(true);
  }

  async function runSaveSequence(values: StagedFormValues) {
    setCommunityOpen(false);
    setStage('processing');
    setIsSubmitting(true);
    setSubmitError(null);
    setProgress({ percent: 10, label: 'Validating request.' });

    try {
      const record = await submitKuroRequest(values, (step) => {
        setProgress(step);
      });
      setSavedRecord(record);
      setActiveRequests((prev) => [
        record,
        ...prev.filter((item) => item.uid !== record.uid && item.id !== record.id),
      ]);
      setStage('result');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save request.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleAutoExpire(expiredRecord: KuroRequestRecord) {
    try {
      await purgeExpiredRequestRecord(expiredRecord);
    } catch {
      // 削除エラー時も画面側から期限切れアイテムを除外する
    }
    setActiveRequests((prev) => {
      const next = prev.filter((r) => r.id !== expiredRecord.id && r.uid !== expiredRecord.uid);
      if (next.length === 0) {
        setStage('form');
      }
      return next;
    });
    setPurgedNotice(
      `Request ${expiredRecord.id} (UID ${expiredRecord.uid}) completed its 18-day timeline and has been automatically removed.`
    );
  }

  return (
    <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-10 sm:py-16">
      <motion.section
        initial={{ opacity: 1, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="glass-card w-full max-w-[520px] p-[26px] sm:p-9"
        aria-label="Free Fire ID Unban Request Portal"
      >
        {/* 中央ロゴ＋見出しブロック */}
        <div className="text-center mb-7">
          <div className="flex justify-center mb-4">
            <div className="p-1 rounded-2xl bg-gradient-to-br from-[#FF4A4A]/65 via-[#FF8A4A]/35 to-[#00AEFF]/55 shadow-[0_0_32px_rgba(255,74,74,0.28)]">
              <img
                src={KURO_BRAND_LOGO_SRC}
                alt="APEX CARNAGE LIVE emblem"
                referrerPolicy="no-referrer"
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-[14px] object-cover bg-[#050507]"
              />
            </div>
          </div>

          <p className="text-xs font-bold tracking-[0.18em] text-[#FF8A4A] uppercase mb-2">
            {KURO_BRAND_CONFIG.brandName}
          </p>
          <h1 className="text-[clamp(1.15rem,5.5vw,2.05rem)] font-extrabold text-white tracking-tight leading-[1.15] whitespace-nowrap">
            Free Fire ID <span className="unban-gradient-text">UNBAN</span>
          </h1>
          <p className="mt-3 text-sm sm:text-[15px] text-[#94A3B8] leading-relaxed">
            Due to high server traffic, your account&apos;s unban request process may take some
            time. Please submit your Free Fire UID carefully and wait for an update.
          </p>
        </div>

        {purgedNotice && (
          <div className="mb-5 p-3.5 rounded-xl bg-[#00AEFF]/10 border border-[#00AEFF]/25 text-xs text-[#E2E8F0] leading-relaxed">
            {purgedNotice}
          </div>
        )}

        {stage === 'loading' ? (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-sm text-[#94A3B8]">
            <Loader2 className="w-6 h-6 animate-spin text-[#FF4A4A]" />
            <span>Syncing your 18-day live timeline...</span>
          </div>
        ) : stage === 'timeline' && activeRequests.length > 0 ? (
          <div className="space-y-5">
            {activeRequests.map((item) => (
              <div key={item.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="text-[#64748B]">UID </span>
                    <span className="font-mono-tabular font-bold text-white">{item.uid}</span>
                    <span className="text-[#64748B]"> · Ref </span>
                    <span className="font-mono-tabular text-[#E2E8F0]">{item.id}</span>
                  </div>
                  <KuroStatusBadge status={item.status} />
                </div>

                <KuroCountdownTimeline
                  record={item}
                  onExpired={(expired) => void handleAutoExpire(expired)}
                />
              </div>
            ))}

            <button
              type="button"
              onClick={() => setStage('form')}
              className="w-full py-3 px-4 rounded-[14px] border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 text-[#FF8A4A]" />
              <span>Submit Another UID Request</span>
            </button>
          </div>
        ) : stage === 'form' ? (
          <div className="space-y-4">
            {activeRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setStage('timeline')}
                className="text-xs font-semibold text-[#00AEFF] hover:text-white transition-colors cursor-pointer"
              >
                ← View my active 18-day countdown timeline ({activeRequests.length})
              </button>
            )}
            <KuroRequestForm
              initialUid={stagedValues?.uid}
              initialBanDate={stagedValues?.banDate}
              initialEmail={stagedValues?.contactEmail}
              isBusy={isSubmitting}
              onValidatedSubmit={handleFormValidated}
            />
          </div>
        ) : stage === 'processing' ? (
          <KuroProgressBar
            progress={progress}
            error={submitError}
            onRetry={() => {
              if (stagedValues && !isSubmitting) void runSaveSequence(stagedValues);
            }}
            onCancel={() => {
              setStage('form');
              setSubmitError(null);
            }}
          />
        ) : stage === 'result' && savedRecord ? (
          <KuroResultView
            record={savedRecord}
            onBackHome={() => {
              setStage(activeRequests.length > 0 ? 'timeline' : 'form');
              setStagedValues(null);
              setSavedRecord(null);
              setSubmitError(null);
            }}
            onExpired={(expired) => void handleAutoExpire(expired)}
          />
        ) : null}
      </motion.section>

      <p className="mt-6 text-xs sm:text-sm text-[#94A3B8] text-center inline-flex items-center gap-1.5">
        <Search className="w-3.5 h-3.5 text-[#00AEFF]" />
        <span>Already submitted?</span>
        <Link
          to="/track"
          className="text-[#00AEFF] hover:text-white font-semibold transition-colors underline underline-offset-4"
        >
          Track by Free Fire UID
        </Link>
      </p>

      <KuroCommunityModal
        open={communityOpen}
        onConfirm={() => {
          if (stagedValues && !isSubmitting) void runSaveSequence(stagedValues);
        }}
        onClose={() => setCommunityOpen(false)}
      />
    </main>
  );
}
