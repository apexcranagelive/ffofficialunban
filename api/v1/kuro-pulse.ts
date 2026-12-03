import {
  evaluateRuntimeIntegrity,
  restoreVerifiedBaseline,
} from '../_core/shogun_crypto.ts';
import { verifyOwnerBearerToken } from '../_core/shogun_fb.ts';
import {
  applyStrictCors,
  enforceRateLimit,
  extractClientIp,
  readJsonBody,
  readQueryParam,
  writeJson,
  type ShogunRequest,
  type ShogunResponse,
} from '../_core/shogun_gate.ts';

/**
 * ランタイム整合性検証およびオーナー専用復旧エンドポイント。
 * クライアントは起動時にブランドハッシュを照合し、改ざん検知時はメンテナンス画面へ切り替える。
 */
export default async function handler(req: ShogunRequest, res: ShogunResponse): Promise<void> {
  applyStrictCors(req, res, 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const clientIp = extractClientIp(req);
  const limit = enforceRateLimit(`pulse:${clientIp}`, 60, 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    writeJson(res, 429, { error: 'Too many integrity verification requests.' });
    return;
  }

  if (req.method === 'GET') {
    const clientBrandHash = readQueryParam(req, 'brandHash').trim() || undefined;
    const report = evaluateRuntimeIntegrity(clientBrandHash);
    res.setHeader('X-Integrity-Status', report.valid ? 'verified' : 'tampered');
    writeJson(res, 200, report);
    return;
  }

  if (req.method === 'POST') {
    const ownerCheck = await verifyOwnerBearerToken(req.headers.authorization);
    if (!ownerCheck.valid) {
      writeJson(res, ownerCheck.statusCode, { error: ownerCheck.error });
      return;
    }

    let body: Record<string, unknown>;
    try {
      body = await readJsonBody(req);
    } catch {
      writeJson(res, 400, { error: 'Malformed JSON body.' });
      return;
    }

    if (body.action !== 'restore_baseline') {
      writeJson(res, 400, { error: 'Unsupported recovery action.' });
      return;
    }

    const restored = restoreVerifiedBaseline();
    writeJson(res, 200, {
      ok: true,
      restoredBy: ownerCheck.decoded?.email ?? null,
      report: restored,
    });
    return;
  }

  writeJson(res, 405, { error: 'Method not allowed.' });
}
