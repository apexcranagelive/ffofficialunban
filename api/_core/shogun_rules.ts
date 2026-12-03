import crypto from 'node:crypto';
import { CANONICAL_BRAND_CONFIG } from './shogun_crypto.ts';

/**
 * 18日間のデータ保持期間（ミリ秒）。
 */
export const RETENTION_DAYS = CANONICAL_BRAND_CONFIG.retentionDays;
export const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/;
export const BAN_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{6,128}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 数値形式のFree Fire UIDを検証する（6〜15桁のみ許可）。
 */
export function checkUidInput(value: unknown): { ok: boolean; value: string; error?: string } {
  if (typeof value !== 'string') {
    return { ok: false, value: '', error: 'Free Fire UID must be a numeric string.' };
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return { ok: false, value: '', error: 'Free Fire UID is required.' };
  }
  if (!/^[0-9]+$/.test(trimmed)) {
    return { ok: false, value: '', error: 'Free Fire UID must contain digits only.' };
  }
  if (trimmed.length < 6 || trimmed.length > 15) {
    return { ok: false, value: '', error: 'Free Fire UID must be between 6 and 15 digits.' };
  }
  return { ok: true, value: trimmed };
}

/**
 * アカウントBAN発生日を検証する（未来日および2017年以前を拒否）。
 */
export function checkBanDateInput(value: unknown): { ok: boolean; value: string; error?: string } {
  if (typeof value !== 'string') {
    return { ok: false, value: '', error: 'Account banned date is required.' };
  }
  const trimmed = value.trim();
  if (!BAN_DATE_REGEX.test(trimmed)) {
    return { ok: false, value: '', error: 'Banned date must be in YYYY-MM-DD format.' };
  }

  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return { ok: false, value: '', error: 'Please provide a valid calendar date.' };
  }

  const maxAllowed = new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (trimmed > maxAllowed) {
    return { ok: false, value: '', error: 'Account banned date cannot be in the future.' };
  }
  if (trimmed < '2017-01-01') {
    return { ok: false, value: '', error: 'Account banned date cannot be earlier than 2017-01-01.' };
  }

  return { ok: true, value: trimmed };
}

/**
 * 任意の連絡先メールアドレスを検証する。
 */
export function checkOptionalEmail(value: unknown): {
  ok: boolean;
  value?: string;
  error?: string;
} {
  if (value === undefined || value === null || value === '') {
    return { ok: true, value: undefined };
  }
  if (typeof value !== 'string') {
    return { ok: false, error: 'Contact email must be a string.' };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.length < 5 || trimmed.length > 120 || !EMAIL_REGEX.test(trimmed)) {
    return { ok: false, error: 'Please enter a valid contact email address.' };
  }
  return { ok: true, value: trimmed };
}

/**
 * ローカル端末で検証されたInstagramスクリーンショット証明ハッシュを検査する。
 */
export function checkIgProofInput(
  proofHash: unknown,
  proofMeta: unknown
): { ok: boolean; hash: string; meta: string; error?: string } {
  if (typeof proofHash !== 'string' || !SHA256_HEX_REGEX.test(proofHash.trim())) {
    return {
      ok: false,
      hash: '',
      meta: '',
      error: 'Local Instagram screenshot verification proof is required before submission.',
    };
  }
  if (typeof proofMeta !== 'string') {
    return {
      ok: false,
      hash: '',
      meta: '',
      error: 'Instagram screenshot verification metadata is missing.',
    };
  }
  const cleanMeta = proofMeta.trim().slice(0, 100);
  if (cleanMeta.length < 5) {
    return {
      ok: false,
      hash: '',
      meta: '',
      error: 'Instagram screenshot verification metadata is invalid.',
    };
  }
  return { ok: true, hash: proofHash.trim(), meta: cleanMeta };
}

export function checkRequestId(value: unknown): { ok: boolean; value: string; error?: string } {
  if (typeof value !== 'string' || !REQUEST_ID_REGEX.test(value.trim())) {
    return { ok: false, value: '', error: 'Invalid request reference ID format.' };
  }
  return { ok: true, value: value.trim() };
}

export function createReferenceId(): string {
  return `ACL-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

export function computeLookupDigest(requestId: string, uid: string): string {
  return crypto.createHash('sha256').update(`${requestId.trim()}:${uid.trim()}`).digest('hex');
}

export function computeUidLookupDigest(uid: string): string {
  return crypto.createHash('sha256').update(uid.trim()).digest('hex');
}
