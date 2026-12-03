import { ExternalLink, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { KURO_BRAND_CONFIG } from '../core/kuro_brand.ts';

/**
 * Telegramチャンネル誘導モーダル。
 * Telegramリンクをタップすると即座に次の処理ステップへ遷移する。
 */
interface Props {
  open: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function KuroCommunityModal({ open, onConfirm, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="community-modal-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="glass-card w-full max-w-[440px] p-6 sm:p-8 relative"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="absolute top-5 right-5 w-9 h-9 rounded-xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08] text-[#94A3B8] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="mb-6 pr-8">
              <p className="text-xs font-semibold tracking-wider text-[#00AEFF] uppercase mb-2">
                Final Step
              </p>
              <h2 id="community-modal-title" className="text-2xl font-bold text-white tracking-tight">
                Join Official Telegram
              </h2>
              <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">
                Tap Telegram below to join Apex Carnage Live and continue to your live countdown
                page.
              </p>
            </div>

            <a
              href={KURO_BRAND_CONFIG.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onConfirm()}
              className="telegram-btn w-full py-4 px-5 rounded-[14px] text-white font-bold text-sm sm:text-base flex items-center justify-between transition-transform hover:-translate-y-0.5"
            >
              <span className="flex items-center gap-2.5">
                <Send className="w-4 h-4 shrink-0" />
                <span>Join Telegram &amp; Continue</span>
              </span>
              <ExternalLink className="w-4 h-4 opacity-85 shrink-0" />
            </a>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
