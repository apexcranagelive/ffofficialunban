import { Menu, Volume2, VolumeX, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { KURO_BRAND_CONFIG, KURO_BRAND_LOGO_SRC } from '../core/kuro_brand.ts';
import { useKuroAudio } from '../state/kuro_audio.tsx';

/**
 * 3ゾーン構成トップバー（ブランドロゴ・ナビゲーションリンク・音声トグル）。
 * 管理ポータルおよび公開ユーザー向けログインUIは完全に廃止している。
 */
export function KuroHeader() {
  const { pathname } = useLocation();
  const { isMuted, audioUnavailable, toggleMute } = useKuroAudio();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Submit & Timeline' },
    { to: '/track', label: 'Track by UID' },
  ];

  return (
    <header className="relative z-20 border-b border-white/[0.08] bg-[#050507]/75 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* ゾーン1: 公式ロゴ画像付き単一行ブランドタイトル */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 text-white font-bold tracking-tight text-sm sm:text-base whitespace-nowrap shrink-0"
        >
          <img
            src={KURO_BRAND_LOGO_SRC}
            alt="APEX CARNAGE LIVE logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-xl object-cover border border-[#FF4A4A]/40 shadow-[0_0_16px_rgba(255,74,74,0.3)] shrink-0"
          />
          <span>{KURO_BRAND_CONFIG.brandName}</span>
        </Link>

        {/* ゾーン2: クリーンな単一行ナビゲーションリンク */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                  active
                    ? 'text-white border-[#FF4A4A]'
                    : 'text-[#94A3B8] border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* ゾーン3: BGM制御およびモバイルメニュー */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute background music' : 'Mute background music'}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-white/[0.08] bg-[#10121B]/80 text-[#E2E8F0] hover:border-white/20 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isMuted || audioUnavailable ? (
              <VolumeX className="w-4 h-4 text-[#94A3B8]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#00AEFF]" />
            )}
            <span className="hidden sm:inline">
              {audioUnavailable ? 'Audio Off' : isMuted ? 'Muted' : 'Sound On'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-white/[0.08] bg-[#10121B]/80 text-[#E2E8F0] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="md:hidden border-t border-white/[0.08] bg-[#050507]/95 px-4 py-3 flex flex-col gap-1.5">
          {navItems.map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#10121B] text-white border border-white/[0.08]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
