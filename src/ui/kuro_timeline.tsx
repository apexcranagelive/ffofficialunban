import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { RETENTION_DAYS, RETENTION_MS } from '../core/kuro_tx.ts';
import type { KuroRequestRecord } from '../core/kuro_types.ts';

/**
 * 18日間のリアルタイム・カウントダウンタイムライン。
 * 1秒ごとに残り日数・時間・分・秒を更新し、18日経過時点で自動削除コールバックを実行する。
 */
interface Props {
  record: KuroRequestRecord;
  onExpired?: (record: KuroRequestRecord) => void;
}

export function KuroCountdownTimeline({ record, onExpired }: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expiredTriggeredRef = useRef(false);

  const expiresMs = new Date(record.expiresAt).getTime();
  const createdMs = record.createdAt
    ? new Date(record.createdAt).getTime()
    : expiresMs - RETENTION_MS;

  const remainingMs = Math.max(0, expiresMs - nowMs);
  const elapsedMs = Math.max(0, Math.min(RETENTION_MS, nowMs - createdMs));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (remainingMs <= 0 && !expiredTriggeredRef.current) {
      expiredTriggeredRef.current = true;
      if (onExpired) {
        onExpired(record);
      }
    }
  }, [remainingMs, onExpired, record]);

  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const elapsedDaysFloat = elapsedMs / (24 * 60 * 60 * 1000);
  const elapsedWholeDays = Math.min(RETENTION_DAYS, Math.floor(elapsedDaysFloat));
  const progressPercent = Math.min(100, Math.max(0, (elapsedMs / RETENTION_MS) * 100));

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="rounded-2xl bg-[#050507]/75 border border-white/[0.08] p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Clock className="w-4 h-4 text-[#00AEFF] shrink-0" />
          <span>18-Day Live Countdown Timeline</span>
        </div>
        <span className="font-mono-tabular text-[11px] font-semibold text-[#FF8A4A]">
          Day {Math.min(RETENTION_DAYS, elapsedWholeDays + 1)} of {RETENTION_DAYS}
        </span>
      </div>

      {/* 日・時間・分・秒のリアルタイム表示グリッド */}
      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          { value: pad(days), label: 'Days Left', color: 'text-[#FF4A4A]' },
          { value: pad(hours), label: 'Hours', color: 'text-[#FF8A4A]' },
          { value: pad(minutes), label: 'Minutes', color: 'text-white' },
          { value: pad(seconds), label: 'Seconds', color: 'text-[#00AEFF]' },
        ].map((unit) => (
          <div
            key={unit.label}
            className="rounded-xl bg-[#10121B]/90 border border-white/[0.07] py-2.5 px-1.5"
          >
            <div className={`font-mono-tabular text-lg sm:text-xl font-extrabold ${unit.color}`}>
              {unit.value}
            </div>
            <div className="text-[10px] font-medium text-[#94A3B8] mt-0.5">{unit.label}</div>
          </div>
        ))}
      </div>

      {/* 18日間の段階セグメントバー */}
      <div className="space-y-2">
        <div
          className="grid grid-cols-[repeat(18,minmax(0,1fr))] gap-1"
          aria-label="18-day progress segments"
        >
          {Array.from({ length: RETENTION_DAYS }).map((_, idx) => {
            const isElapsed = idx < elapsedWholeDays;
            const isCurrent = idx === elapsedWholeDays && remainingMs > 0;
            return (
              <div
                key={idx}
                title={`Day ${idx + 1}`}
                className={`h-2 rounded-sm transition-colors ${
                  isElapsed
                    ? 'bg-gradient-to-r from-[#FF3333] to-[#FF8A4A]'
                    : isCurrent
                      ? 'bg-[#00AEFF]'
                      : 'bg-white/[0.08]'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#94A3B8] font-mono-tabular">
          <span>{elapsedWholeDays}d elapsed</span>
          <span>{progressPercent.toFixed(1)}% complete</span>
          <span>{days}d {pad(hours)}h {pad(minutes)}m left</span>
        </div>
      </div>
    </div>
  );
}
