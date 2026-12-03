import {
  computeClientBrandSeal,
  KURO_BRAND_CONFIG,
  KURO_BRAND_SEAL_SHA256,
} from './kuro_brand.ts';
import type { IntegrityCheckState } from './kuro_types.ts';
import { kuroAuth } from './kuro_vault.ts';

/**
 * クライアント起動時および画面遷移時のブランド・資産整合性検証モジュール。
 * サーバー側検証に失敗した場合は制御されたメンテナンス状態へ移行する。
 */
export async function verifyApplicationIntegrity(): Promise<IntegrityCheckState> {
  try {
    const clientSeal = await computeClientBrandSeal();
    if (
      clientSeal !== KURO_BRAND_SEAL_SHA256 ||
      KURO_BRAND_CONFIG.brandName !== 'APEX CARNAGE LIVE'
    ) {
      return {
        checked: true,
        valid: false,
        reason: 'Brand configuration checksum verification failed.',
        checkedAt: new Date().toISOString(),
      };
    }

    const res = await fetch(`/api/v1/kuro-pulse?brandHash=${encodeURIComponent(clientSeal)}`, {
      cache: 'no-store',
    });

    if (!res.ok) {
      return {
        checked: true,
        valid: false,
        reason: 'Integrity verification service returned an unexpected status.',
        checkedAt: new Date().toISOString(),
      };
    }

    const data = (await res.json()) as {
      valid?: boolean;
      reason?: string;
      checkedAt?: string;
      restoredAt?: string | null;
    };

    return {
      checked: true,
      valid: Boolean(data.valid),
      reason: data.reason,
      checkedAt: data.checkedAt,
      restoredAt: data.restoredAt ?? null,
    };
  } catch {
    return {
      checked: true,
      valid: false,
      reason: 'Unable to verify server integrity pulse.',
      checkedAt: new Date().toISOString(),
    };
  }
}

/**
 * 認可されたオーナーアカウントによるサーバー側ベースライン復旧を実行する。
 */
export async function triggerOwnerBaselineRestore(): Promise<IntegrityCheckState> {
  const user = kuroAuth.currentUser;
  if (!user) {
    throw new Error('Please sign in with the authorized owner Google account first.');
  }

  const token = await user.getIdToken();
  const res = await fetch('/api/v1/kuro-pulse', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: 'restore_baseline' }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    report?: {
      valid?: boolean;
      reason?: string;
      checkedAt?: string;
      restoredAt?: string | null;
    };
  };

  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Owner baseline restoration was denied.');
  }

  return {
    checked: true,
    valid: Boolean(data.report?.valid),
    reason: data.report?.reason,
    checkedAt: data.report?.checkedAt,
    restoredAt: data.report?.restoredAt ?? null,
  };
}
