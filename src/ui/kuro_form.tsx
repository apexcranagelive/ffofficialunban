import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Hash,
  ImagePlus,
  Instagram,
  Loader2,
  Mail,
  X,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { KURO_BRAND_CONFIG } from '../core/kuro_brand.ts';
import { verifyInstagramScreenshotLocally } from '../core/kuro_ig_probe.ts';
import {
  UID_MAX_LENGTH,
  validateClientBanDate,
  validateClientOptionalEmail,
  validateClientUid,
} from '../core/kuro_tx.ts';
import type { IgLocalVerification } from '../core/kuro_types.ts';

/**
 * UID・BAN日付入力およびローカル端末でのInstagramスクリーンショット検証フォーム。
 */
interface Props {
  initialUid?: string;
  initialBanDate?: string;
  initialEmail?: string;
  isBusy: boolean;
  onValidatedSubmit: (data: {
    uid: string;
    banDate: string;
    contactEmail?: string;
    igProofHash: string;
    igProofMeta: string;
  }) => void;
}

export function KuroRequestForm({
  initialUid = '',
  initialBanDate = '',
  initialEmail = '',
  isBusy,
  onValidatedSubmit,
}: Props) {
  const [uid, setUid] = useState(initialUid);
  const [banDate, setBanDate] = useState(initialBanDate);
  const [contactEmail, setContactEmail] = useState(initialEmail);
  const [showOptionalEmail, setShowOptionalEmail] = useState(Boolean(initialEmail));

  const [igOpened, setIgOpened] = useState(false);
  const [igChecking, setIgChecking] = useState(false);
  const [igStatusText, setIgStatusText] = useState('Verifying screenshot...');
  const [igResult, setIgResult] = useState<IgLocalVerification | null>(null);
  const [igError, setIgError] = useState<string | null>(null);

  const [errors, setErrors] = useState<{
    uid?: string;
    banDate?: string;
    contactEmail?: string;
    ig?: string;
  }>({});

  // コンポーネント破棄時にローカルプレビューURLを解放
  useEffect(() => {
    return () => {
      if (igResult?.previewUrl) {
        URL.revokeObjectURL(igResult.previewUrl);
      }
    };
  }, [igResult]);

  const today = new Date();
  const maxDateLocal = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(today.getDate()).padStart(2, '0')}`;

  function handleUidChange(raw: string) {
    setUid(raw);
    if (errors.uid) {
      const nextErr = validateClientUid(raw);
      setErrors((prev) => ({ ...prev, uid: nextErr ?? undefined }));
    }
  }

  function handleDateChange(raw: string) {
    setBanDate(raw);
    if (errors.banDate) {
      const nextErr = validateClientBanDate(raw);
      setErrors((prev) => ({ ...prev, banDate: nextErr ?? undefined }));
    }
  }

  async function handleScreenshotSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (igResult?.previewUrl) {
      URL.revokeObjectURL(igResult.previewUrl);
    }

    setIgChecking(true);
    setIgStatusText('Scanning screenshot on your local device...');
    setIgError(null);
    setIgResult(null);
    setErrors((prev) => ({ ...prev, ig: undefined }));

    try {
      const verified = await verifyInstagramScreenshotLocally(file, (msg) => {
        setIgStatusText(msg);
      });
      setIgResult(verified);
    } catch (err) {
      setIgError(
        err instanceof Error
          ? err.message
          : 'Unable to verify Instagram screenshot on this device.'
      );
    } finally {
      setIgChecking(false);
    }
  }

  function clearScreenshot() {
    if (igResult?.previewUrl) {
      URL.revokeObjectURL(igResult.previewUrl);
    }
    setIgResult(null);
    setIgError(null);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const uidErr = validateClientUid(uid);
    const dateErr = validateClientBanDate(banDate);
    const emailErr = showOptionalEmail ? validateClientOptionalEmail(contactEmail) : null;
    const igMissingErr = !igOpened
      ? 'Please tap the Instagram button first and upload your screenshot.'
      : !igResult?.verified
        ? 'Please upload your Instagram follow screenshot.'
        : null;

    if (uidErr || dateErr || emailErr || igMissingErr) {
      setErrors({
        uid: uidErr ?? undefined,
        banDate: dateErr ?? undefined,
        contactEmail: emailErr ?? undefined,
        ig: igMissingErr ?? undefined,
      });
      return;
    }

    setErrors({});
    onValidatedSubmit({
      uid: uid.trim(),
      banDate: banDate.trim(),
      contactEmail: showOptionalEmail && contactEmail.trim() ? contactEmail.trim() : undefined,
      igProofHash: igResult!.proofHash,
      igProofMeta: igResult!.proofMeta,
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* フィールド1: Free Fire UID */}
      <div>
        <label htmlFor="ff-uid" className="block text-sm font-semibold text-[#E2E8F0] mb-2">
          Free Fire UID
        </label>
        <div className="relative">
          <Hash className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="ff-uid"
            name="uid"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={UID_MAX_LENGTH}
            autoComplete="off"
            placeholder="Enter your UID"
            value={uid}
            onChange={(e) => handleUidChange(e.target.value)}
            disabled={isBusy}
            aria-invalid={Boolean(errors.uid)}
            className="input-dark w-full pl-10 pr-4 py-3.5 rounded-[14px] text-sm text-white placeholder:text-[#64748B] font-mono-tabular"
          />
        </div>
        {errors.uid && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-[#FF4A4A]">
            {errors.uid}
          </p>
        )}
      </div>

      {/* フィールド2: Account Banned Date */}
      <div>
        <label htmlFor="ban-date" className="block text-sm font-semibold text-[#E2E8F0] mb-2">
          Account Banned Date
        </label>
        <div className="relative">
          <Calendar className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="ban-date"
            name="banDate"
            type="date"
            min="2017-01-01"
            max={maxDateLocal}
            value={banDate}
            onChange={(e) => handleDateChange(e.target.value)}
            disabled={isBusy}
            aria-invalid={Boolean(errors.banDate)}
            className="input-dark w-full pl-10 pr-4 py-3.5 rounded-[14px] text-sm text-white [color-scheme:dark]"
          />
        </div>
        {errors.banDate && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-[#FF4A4A]">
            {errors.banDate}
          </p>
        )}
      </div>

      {/* ローカル端末 Instagram スクリーンショット検証 */}
      <div className="rounded-2xl bg-[#050507]/65 border border-white/[0.08] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white">
            Instagram Follow Screenshot Verification
          </span>
          {igOpened && (
            <a
              href={KURO_BRAND_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#00AEFF] hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Open Instagram</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {!igOpened && !igResult ? (
          <a
            href={KURO_BRAND_CONFIG.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              setIgOpened(true);
              setErrors((prev) => ({ ...prev, ig: undefined }));
            }}
            className="instagram-btn w-full py-3.5 px-4 rounded-[14px] text-white font-semibold text-sm flex items-center justify-between transition-transform hover:-translate-y-0.5"
          >
            <span className="flex items-center gap-2.5">
              <Instagram className="w-4 h-4 shrink-0" />
              <span>Follow on Instagram</span>
            </span>
            <ExternalLink className="w-4 h-4 opacity-85 shrink-0" />
          </a>
        ) : !igResult ? (
          <label className="flex flex-col items-center justify-center gap-2 py-4 px-3 rounded-xl border border-dashed border-white/[0.16] bg-white/[0.02] hover:bg-white/[0.04] hover:border-[#FF8A4A]/50 transition-colors cursor-pointer text-center">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleScreenshotSelected(e)}
              disabled={isBusy || igChecking}
              className="sr-only"
            />
            {igChecking ? (
              <>
                <Loader2 className="w-5 h-5 text-[#FF8A4A] animate-spin" />
                <span className="text-xs font-semibold text-white">{igStatusText}</span>
              </>
            ) : (
              <>
                <ImagePlus className="w-5 h-5 text-[#FF8A4A]" />
                <span className="text-xs font-semibold text-[#E2E8F0]">
                  Upload Instagram Screenshot (PNG / JPG / WEBP)
                </span>
              </>
            )}
          </label>
        ) : (
          <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={igResult.previewUrl}
                alt="Verified Instagram follow screenshot preview"
                className="w-11 h-11 rounded-lg object-cover border border-white/10 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Verified: APEX CARNAGE LIVE · Following</span>
                </div>
                <p className="font-mono-tabular text-[11px] text-[#94A3B8] truncate">
                  {igResult.width}×{igResult.height} · {igResult.format} ·{' '}
                  {igResult.proofHash.slice(0, 10)}...
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearScreenshot}
              aria-label="Remove screenshot"
              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/[0.08] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {(igError || errors.ig) && (
          <p role="alert" className="text-xs font-medium text-[#FF4A4A]">
            {igError || errors.ig}
          </p>
        )}
      </div>

      {/* 任意連絡先メール */}
      <div>
        {!showOptionalEmail ? (
          <button
            type="button"
            onClick={() => setShowOptionalEmail(true)}
            className="text-xs font-medium text-[#94A3B8] hover:text-[#00AEFF] transition-colors cursor-pointer"
          >
            + Add optional contact email
          </button>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="contact-email"
                className="block text-sm font-semibold text-[#E2E8F0]"
              >
                Contact Email <span className="text-xs font-normal text-[#64748B]">(Optional)</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowOptionalEmail(false);
                  setContactEmail('');
                  setErrors((prev) => ({ ...prev, contactEmail: undefined }));
                }}
                className="text-xs text-[#64748B] hover:text-[#E2E8F0] cursor-pointer"
              >
                Remove
              </button>
            </div>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="contact-email"
                name="contactEmail"
                type="email"
                maxLength={120}
                placeholder="you@example.com"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                disabled={isBusy}
                className="input-dark w-full pl-10 pr-4 py-3 rounded-[14px] text-sm text-white placeholder:text-[#64748B]"
              />
            </div>
            {errors.contactEmail && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#FF4A4A]">
                {errors.contactEmail}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 送信ボタン */}
      <button
        type="submit"
        disabled={isBusy}
        className="cta-red-orange w-full py-3.5 px-6 rounded-[14px] text-white font-bold text-base tracking-tight inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
      >
        {isBusy ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Submitting...</span>
          </>
        ) : (
          <span>Submit Request</span>
        )}
      </button>
    </form>
  );
}
