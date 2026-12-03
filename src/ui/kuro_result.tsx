import { ArrowLeft, Check, CheckCircle2, Copy, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { KuroRequestRecord } from '../core/kuro_types.ts';
import { KuroStatusBadge } from './kuro_badge.tsx';
import { KuroCountdownTimeline } from './kuro_timeline.tsx';

/**
 * 申請保存成功時の結果表示および18日間リアルタイムタイムライン表示コンポーネント。
 */
interface Props {
  record: KuroRequestRecord;
  onBackHome: () => void;
  onExpired?: (record: KuroRequestRecord) => void;
}

export function KuroResultView({ record, onBackHome, onExpired }: Props) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(record.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // クリップボード権限拒否時は無視
    }
  }

  const submittedText = record.createdAt
    ? new Date(record.createdAt).toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleDateString();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <div className="flex items-start gap-3.5">
        <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
            REQUEST RECEIVED SUCCESSFULLY
          </h2>
          <p className="mt-1.5 text-sm text-[#94A3B8] leading-relaxed">
            Your request details have been saved successfully. Your request is currently pending
            review. Please wait for an update.
          </p>
        </div>
      </div>

      {/* 18日間リアルタイム・カウントダウン */}
      <KuroCountdownTimeline record={record} onExpired={onExpired} />

      <div className="border-t border-b border-white/[0.08] py-4 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8]">Request Reference ID</span>
          <div className="flex items-center gap-2">
            <span className="font-mono-tabular font-semibold text-white">{record.id}</span>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy Request Reference ID"
              className="p-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08] text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8]">Submitted UID</span>
          <span className="font-mono-tabular font-semibold text-white">{record.uid}</span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8]">Banned Date</span>
          <span className="font-mono-tabular text-[#E2E8F0]">{record.banDate}</span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8]">Instagram SS Proof</span>
          <span className="font-mono-tabular text-xs text-emerald-400">
            {record.igProofHash.slice(0, 12)}...
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8]">Current Status</span>
          <KuroStatusBadge status={record.status} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8]">Submission Date</span>
          <span className="font-mono-tabular text-xs text-[#E2E8F0]">{submittedText}</span>
        </div>
      </div>

      <p className="text-xs text-[#64748B] leading-relaxed">
        Important notice: Submitting this form does not itself perform or guarantee a Garena unban.
      </p>

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="cta-red-orange flex-1 py-3 px-5 rounded-[14px] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <Link
          to={`/track?uid=${encodeURIComponent(record.uid)}&id=${encodeURIComponent(record.id)}`}
          className="flex-1 py-3 px-5 rounded-[14px] border border-[#00AEFF]/35 bg-[#00AEFF]/10 hover:bg-[#00AEFF]/20 text-[#00AEFF] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Search className="w-4 h-4" />
          Track Request
        </Link>
      </div>
    </motion.div>
  );
}
