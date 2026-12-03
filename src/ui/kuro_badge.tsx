import { CheckCircle2, Clock, Eye, ShieldCheck, XCircle } from 'lucide-react';
import { KURO_STATUS_LABELS, type KuroStatus } from '../core/kuro_types.ts';

/**
 * 色だけでなくアイコンと明示的ラベルを併記するステータス表示コンポーネント。
 */
const STATUS_STYLES: Record<KuroStatus, { colorClass: string; Icon: typeof Clock }> = {
  pending: {
    colorClass: 'text-[#FF8A4A] border-[#FF8A4A]/25 bg-[#FF8A4A]/10',
    Icon: Clock,
  },
  under_review: {
    colorClass: 'text-[#00AEFF] border-[#00AEFF]/25 bg-[#00AEFF]/10',
    Icon: Eye,
  },
  approved: {
    colorClass: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/10',
    Icon: CheckCircle2,
  },
  rejected: {
    colorClass: 'text-[#FF4A4A] border-[#FF4A4A]/25 bg-[#FF4A4A]/10',
    Icon: XCircle,
  },
  completed: {
    colorClass: 'text-sky-300 border-sky-400/25 bg-sky-400/10',
    Icon: ShieldCheck,
  },
};

export function KuroStatusBadge({ status }: { status: KuroStatus }) {
  const { colorClass, Icon } = STATUS_STYLES[status] ?? STATUS_STYLES.pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${colorClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{KURO_STATUS_LABELS[status] ?? 'Pending'}</span>
    </span>
  );
}
