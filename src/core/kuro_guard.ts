import {
  computeClientBrandSeal,
  KURO_BRAND_CONFIG,
  KURO_BRAND_SEAL_SHA256,
} from './kuro_brand.ts';
import type { IntegrityCheckState } from './kuro_types.ts';
import { kuroAuth } from './kuro_vault.ts';

/**
 * クライアント起動時および画面遷移時のブランド・資産整合性検証モジュール。
 * APIサーバーが存在する環境では `/api/v1/kuro-pulse` を検証し、
 * GitHub Pages等の静的配信環境ではローカルブランドハッシュおよびビルドマニフェスト (`kuro_manifest.json`) を検証する。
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

    try {
      const res = await fetch(`/api/v1/kuro-pulse?brandHash=${encodeURIComponent(clientSeal)}`, {
        cache: 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';

      if (res.ok && contentType.includes('application/json')) {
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
      }
    } catch {
      // 静的ホスティング等によるAPI接続不可時は静的マニフェスト検証へフォールバック
    }

    // 静的ホスティング環境 (GitHub Pages等): 相対パスの kuro_manifest.json シールを検証する
    try {
      const manifestRes = await fetch('./kuro_manifest.json', { cache: 'no-store' });
      if (manifestRes.ok && (manifestRes.headers.get('content-type') || '').includes('json')) {
        const manifest = (await manifestRes.json()) as { brandHash?: string };
        if (manifest.brandHash !== KURO_BRAND_SEAL_SHA256) {
          return {
            checked: true,
            valid: false,
            reason: 'Production manifest brand seal verification failed.',
            checkedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // 開発・静的フォールバック時はクライアント側SHA-256検証結果を維持する
    }

    return {
      checked: true,
      valid: true,
      checkedAt: new Date().toISOString(),
      restoredAt: null,
    };
  } catch {
    return {
      checked: true,
      valid: false,
      reason: 'Brand configuration verification error.',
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
