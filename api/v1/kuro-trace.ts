import type { Timestamp } from 'firebase-admin/firestore';
import { evaluateRuntimeIntegrity } from '../_core/shogun_crypto.ts';
import { getServerFirestore } from '../_core/shogun_fb.ts';
import {
  applyStrictCors,
  enforceRateLimit,
  extractClientIp,
  readQueryParam,
  writeJson,
  type ShogunRequest,
  type ShogunResponse,
} from '../_core/shogun_gate.ts';
import {
  checkRequestId,
  checkUidInput,
  computeUidLookupDigest,
} from '../_core/shogun_rules.ts';

function toIso(ts: unknown): string | null {
  if (!ts) return null;
  if (typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate().toISOString();
  }
  if (ts instanceof Date) return ts.toISOString();
  if (typeof ts === 'string') return ts;
  return null;
}

/**
 * UIDベース18日間ステータス追跡エンドポイント（Googleログイン不要）。
 * 18日経過したレコードは参照時に自動削除する。
 */
export default async function handler(req: ShogunRequest, res: ShogunResponse): Promise<void> {
  applyStrictCors(req, res, 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    writeJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const integrity = evaluateRuntimeIntegrity();
  if (!integrity.valid) {
    writeJson(res, 503, { error: 'Service is temporarily in maintenance mode.' });
    return;
  }

  const clientIp = extractClientIp(req);
  const limit = enforceRateLimit(`trace:${clientIp}`, 40, 5 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    writeJson(res, 429, { error: `Too many requests. Wait ${limit.retryAfterSeconds}s.` });
    return;
  }

  const uidRaw = readQueryParam(req, 'uid');
  const requestIdRaw = readQueryParam(req, 'requestId');

  const uidCheck = checkUidInput(uidRaw);
  if (!uidCheck.ok) {
    writeJson(res, 400, { error: uidCheck.error });
    return;
  }

  let optionalReqId = '';
  if (requestIdRaw && requestIdRaw.trim()) {
    const reqIdCheck = checkRequestId(requestIdRaw);
    if (!reqIdCheck.ok) {
      writeJson(res, 400, { error: reqIdCheck.error });
      return;
    }
    optionalReqId = reqIdCheck.value;
  }

  const lookupHash = computeUidLookupDigest(uidCheck.value);
  const db = getServerFirestore();

  if (db) {
    try {
      const lookupRef = db.collection('request_lookups').doc(lookupHash);
      const snap = await lookupRef.get();
      if (!snap.exists) {
        writeJson(res, 404, { error: 'No active request found for this Free Fire UID.' });
        return;
      }

      const data = snap.data() ?? {};
      const storedReqId = String(data.requestId ?? '');
      if (optionalReqId && storedReqId !== optionalReqId) {
        writeJson(res, 404, {
          error: 'Request Reference ID does not match this Free Fire UID.',
        });
        return;
      }

      const expiresAtIso = toIso(data.expiresAt);
      if (expiresAtIso && new Date(expiresAtIso).getTime() <= Date.now()) {
        // 18日間経過のため関連ドキュメントを完全削除
        const batch = db.batch();
        if (storedReqId) {
          batch.delete(db.collection('free_fire_requests').doc(storedReqId));
        }
        batch.delete(lookupRef);
        batch.delete(db.collection('uid_locks').doc(uidCheck.value));
        await batch.commit();

        writeJson(res, 410, {
          expired: true,
          error: 'This request completed its 18-day timeline and has been automatically removed.',
        });
        return;
      }

      writeJson(res, 200, {
        ok: true,
        persistedOnServer: true,
        requestId: storedReqId,
        uid: uidCheck.value,
        status: data.status || 'pending',
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
        expiresAt: expiresAtIso,
      });
      return;
    } catch (err) {
      console.error('Trace lookup error:', err);
      writeJson(res, 500, { error: 'Unable to retrieve request status.' });
      return;
    }
  }

  writeJson(res, 200, {
    ok: true,
    persistedOnServer: false,
    uid: uidCheck.value,
    requestId: optionalReqId || null,
    lookupHash,
  });
}
