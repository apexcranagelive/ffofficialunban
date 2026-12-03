import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import type { KuroProgressStep } from '../core/kuro_types.ts';

/**
 * 実際の保存処理ステップに連動した進捗プログレスバー。
 */
interface Props {
  progress: KuroProgressStep;
  error: string | null;
  onRetry: () => void;
  onCancel: () => void;
}

const STAGES = [
  { percent: 10, label: 'Validating request.' },
  { percent: 30, label: 'Checking submitted details.' },
  { percent: 50, label: 'Saving request information.' },
  { percent: 70, label: 'Completing submission workflow.' },
  { percent: 90, label: 'Confirming database response.' },
  { percent: 100, label: 'Request saved successfully.' },
];

export function KuroProgressBar({ progress, error, onRetry, onCancel }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          {error ? (
            <AlertCircle className="w-5 h-5 text-[#FF4A4A] shrink-0" />
          ) : progress.percent >= 100 ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <Loader2 className="w-5 h-5 text-[#FF8A4A] animate-spin shrink-0" />
          )}
          <span className="text-sm font-semibold text-white">
            {error ? 'Submission Stopped' : progress.label}
          </span>
        </div>
        <span className="font-mono-tabular text-sm font-semibold text-[#FF8A4A]">
          {progress.percent}%
        </span>
      </div>

      <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden border border-white/[0.06]">
        <div
          className="h-full rounded-full transition-all duration-300 ease-out"
          style={{
            width: `${progress.percent}%`,
            background: error
              ? '#FF3333'
              : 'linear-gradient(90deg, #FF3333 0%, #FF6B3D 55%, #00AEFF 100%)',
          }}
        />
      </div>

      <div className="space-y-2.5 pt-1">
        {STAGES.map((step) => {
          const completed = !error && progress.percent >= step.percent;
          const active = !error && progress.percent === step.percent && step.percent < 100;
          return (
            <div
              key={step.percent}
              className={`flex items-center justify-between text-xs py-1 transition-colors ${
                completed
                  ? 'text-[#E2E8F0]'
                  : active
                    ? 'text-white font-medium'
                    : 'text-[#64748B]'
              }`}
            >
              <span>{step.label}</span>
              <span className="font-mono-tabular">{step.percent}%</span>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="pt-4 border-t border-white/[0.08] space-y-4">
          <div className="p-3.5 rounded-xl bg-[#FF4A4A]/10 border border-[#FF4A4A]/25 text-xs text-[#E2E8F0] leading-relaxed">
            {error}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onRetry}
              className="cta-red-orange flex-1 py-3 px-4 rounded-[14px] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Try Again
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-3 px-4 rounded-[14px] border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] text-[#E2E8F0] font-semibold text-sm transition-colors cursor-pointer"
            >
              Edit Details
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
