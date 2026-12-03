import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * APEX CARNAGE LIVE の正規ブランド定義。
 * 本番ビルドゲートおよびランタイム整合性検証の基準となるため、無断変更を禁止する。
 */
export const CANONICAL_BRAND_CONFIG = {
  brandName: 'APEX CARNAGE LIVE',
  portalTitle: 'Free Fire ID Unban Request Portal',
  primaryRed: '#FF4A4A',
  secondaryRed: '#FF3333',
  orangeAccent: '#FF8A4A',
  blueAccent: '#00AEFF',
  baseDark: '#050507',
  telegramUrl: 'https://t.me/+GJ738f9FKc5mOWRl',
  instagramUrl: 'https://www.instagram.com/apex.carnage.live?stkn=MWZtM3RxdXMwbTR2eg==',
  retentionDays: 18,
  allowedRoutes: ['/', '/track'],
} as const;

/**
 * 正規ブランド定義の基準SHA-256ダイジェスト。
 * サーバー起動時およびクライアントからの検証要求時にこの値と照合する。
 */
export const EXPECTED_BRAND_SEAL_SHA256 =
  '1ae1f27480254958d40ea06f749400f707d18b5f1a90a840fbf6db8734448f3a';

/**
 * ランタイム整合性チェック用の署名シークレット。
 * 環境変数未設定時はプロセス内ランダムシークレットを生成する（外部公開不可）。
 */
const RUNTIME_HMAC_SECRET =
  process.env.INTEGRITY_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export interface IntegrityReport {
  valid: boolean;
  reason?: string;
  brandHash: string;
  expectedBrandHash: string;
  distManifestVerified: boolean;
  signature: string;
  checkedAt: string;
  restoredAt: string | null;
}

/**
 * オーナー復旧用にサーバー起動時の正常な設定スナップショットを保持する。
 */
let verifiedBaselineSnapshot = {
  brandConfig: JSON.stringify(CANONICAL_BRAND_CONFIG),
  brandHash: EXPECTED_BRAND_SEAL_SHA256,
  manualLockReason: null as string | null,
  restoredAt: null as string | null,
};

export function computeBrandSha256(config: unknown = CANONICAL_BRAND_CONFIG): string {
  return crypto.createHash('sha256').update(JSON.stringify(config)).digest('hex');
}

export function signPayloadHmac(payload: string): string {
  return crypto.createHmac('sha256', RUNTIME_HMAC_SECRET).update(payload).digest('hex');
}

/**
 * 本番ビルド出力 (dist/kuro_manifest.json) のファイルハッシュ改ざんを検査する。
 * 開発モード時はビルド済み成果物が存在しないためブランドハッシュ検証のみ行う。
 */
export function verifyProductionDistManifest(): { ok: boolean; reason?: string } {
  if (process.env.NODE_ENV !== 'production') {
    return { ok: true };
  }

  const distDir = path.resolve(process.cwd(), 'dist');
  const manifestPath = path.join(distDir, 'kuro_manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, reason: 'Production integrity manifest is missing.' };
  }

  try {
    const raw = fs.readFileSync(manifestPath, 'utf-8');
    const manifest = JSON.parse(raw) as {
      brandHash?: string;
      files?: Record<string, string>;
    };

    if (manifest.brandHash !== EXPECTED_BRAND_SEAL_SHA256) {
      return { ok: false, reason: 'Production manifest brand seal mismatch.' };
    }

    if (!manifest.files || Object.keys(manifest.files).length === 0) {
      return { ok: false, reason: 'Production manifest contains no asset records.' };
    }

    for (const [relPath, expectedHash] of Object.entries(manifest.files)) {
      const resolved = path.resolve(distDir, relPath);
      // ディレクトリトラバーサル防止チェック
      if (!resolved.startsWith(distDir + path.sep) || !fs.existsSync(resolved)) {
        return { ok: false, reason: `Protected asset missing: ${relPath}` };
      }
      const actualHash = crypto
        .createHash('sha256')
        .update(fs.readFileSync(resolved))
        .digest('hex');
      if (actualHash !== expectedHash) {
        return { ok: false, reason: `Protected asset hash mismatch: ${relPath}` };
      }
    }

    return { ok: true };
  } catch {
    return { ok: false, reason: 'Unable to parse production integrity manifest.' };
  }
}

/**
 * クライアントから送信されたブランドハッシュおよびサーバー側の基準を検証する。
 */
export function evaluateRuntimeIntegrity(clientBrandHash?: string): IntegrityReport {
  const serverBrandHash = computeBrandSha256(CANONICAL_BRAND_CONFIG);
  const checkedAt = new Date().toISOString();

  if (verifiedBaselineSnapshot.manualLockReason) {
    return {
      valid: false,
      reason: verifiedBaselineSnapshot.manualLockReason,
      brandHash: serverBrandHash,
      expectedBrandHash: EXPECTED_BRAND_SEAL_SHA256,
      distManifestVerified: false,
      signature: signPayloadHmac(`LOCKED:${checkedAt}`),
      checkedAt,
      restoredAt: verifiedBaselineSnapshot.restoredAt,
    };
  }

  if (serverBrandHash !== EXPECTED_BRAND_SEAL_SHA256) {
    return {
      valid: false,
      reason: 'Server brand configuration failed cryptographic seal verification.',
      brandHash: serverBrandHash,
      expectedBrandHash: EXPECTED_BRAND_SEAL_SHA256,
      distManifestVerified: false,
      signature: signPayloadHmac(`SERVER_DRIFT:${checkedAt}`),
      checkedAt,
      restoredAt: verifiedBaselineSnapshot.restoredAt,
    };
  }

  if (clientBrandHash && clientBrandHash !== EXPECTED_BRAND_SEAL_SHA256) {
    return {
      valid: false,
      reason: 'Client brand configuration does not match authorized baseline.',
      brandHash: serverBrandHash,
      expectedBrandHash: EXPECTED_BRAND_SEAL_SHA256,
      distManifestVerified: false,
      signature: signPayloadHmac(`CLIENT_DRIFT:${checkedAt}`),
      checkedAt,
      restoredAt: verifiedBaselineSnapshot.restoredAt,
    };
  }

  const distCheck = verifyProductionDistManifest();
  if (!distCheck.ok) {
    return {
      valid: false,
      reason: distCheck.reason,
      brandHash: serverBrandHash,
      expectedBrandHash: EXPECTED_BRAND_SEAL_SHA256,
      distManifestVerified: false,
      signature: signPayloadHmac(`DIST_DRIFT:${checkedAt}`),
      checkedAt,
      restoredAt: verifiedBaselineSnapshot.restoredAt,
    };
  }

  return {
    valid: true,
    brandHash: serverBrandHash,
    expectedBrandHash: EXPECTED_BRAND_SEAL_SHA256,
    distManifestVerified: true,
    signature: signPayloadHmac(`OK:${serverBrandHash}:${checkedAt}`),
    checkedAt,
    restoredAt: verifiedBaselineSnapshot.restoredAt,
  };
}

/**
 * 認可されたオーナーによる検証済みベースライン復旧処理を実行する。
 */
export function restoreVerifiedBaseline(): IntegrityReport {
  verifiedBaselineSnapshot = {
    brandConfig: JSON.stringify(CANONICAL_BRAND_CONFIG),
    brandHash: EXPECTED_BRAND_SEAL_SHA256,
    manualLockReason: null,
    restoredAt: new Date().toISOString(),
  };
  return evaluateRuntimeIntegrity();
}
