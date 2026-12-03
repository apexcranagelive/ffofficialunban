import { Link } from 'react-router-dom';
import { KURO_BRAND_CONFIG } from '../core/kuro_brand.ts';

/**
 * 簡潔なフッターコンポーネント（18日間データ自動消去および免責表示を含む）。
 */
export function KuroFooter() {
  return (
    <footer className="relative z-10 border-t border-white/[0.08] bg-[#050507]/85">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <span className="text-[#94A3B8] font-medium">{KURO_BRAND_CONFIG.brandName}</span>
          <span aria-hidden="true">·</span>
          <span>18-Day Auto-Expiring Request Portal</span>
          <span aria-hidden="true">·</span>
          <span>Does not guarantee Garena unbans.</span>
        </div>
        <div className="flex items-center gap-5 shrink-0">
          <Link to="/" className="hover:text-[#E2E8F0] transition-colors whitespace-nowrap">
            Submit Request
          </Link>
          <Link to="/track" className="hover:text-[#E2E8F0] transition-colors whitespace-nowrap">
            Track Status
          </Link>
        </div>
      </div>
    </footer>
  );
}
