import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { evaluateRuntimeIntegrity } from '../_core/shogun_crypto.ts';
import { getServerFirestore } from '../_core/shogun_fb.ts';
import {
  applyStrictCors,
  enforceRateLimit,
  extractClientIp,
  readJsonBody,
  writeJson,
  type ShogunRequest,
  type ShogunResponse,
} from '../_core/shogun_gate.ts';
import {
  checkBanDateInput,
  checkIgProofInput,
  checkOptionalEmail,
  checkUidInput,
  computeUidLookupDigest,
  createReferenceId,
  RETENTION_MS,
} from '../_core/shogun_rules.ts';

/**
 * UIDベースのFree Fire ID申請受付エンドポイント（Googleログイン不要）。
 * 18日間TTLの自動設定およびローカル端末検証済みInstagram証明の必須チェックを行う。
 */
export default async function handler(req: ShogunRequest, res: ShogunResponse): Promise<void> {
  applyStrictCors(req, res, 'POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    writeJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const integrity = evaluateRuntimeIntegrity();
  if (!integrity.valid) {
    writeJson(res, 503, { error: 'Service is temporarily in maintenance mode.' });
    return;
  }

  const clientIp = extractClientIp(req);
  const limit = enforceRateLimit(`intake:${clientIp}`, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    writeJson(res, 429, {
      error: `Too many submission attempts. Please wait ${limit.retryAfterSeconds} seconds.`,
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const msg =
      err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE'
        ? 'Request payload exceeds maximum allowed size.'
        : 'Malformed JSON request body.';
    writeJson(res, 400, { error: msg });
    return;
  }

  const uidCheck = checkUidInput(body.uid);
  if (!uidCheck.ok) {
    writeJson(res, 400, { error: uidCheck.error, field: 'uid' });
    return;
  }

  const dateCheck = checkBanDateInput(body.banDate);
  if (!dateCheck.ok) {
    writeJson(res, 400, { error: dateCheck.error, field: 'banDate' });
    return;
  }

  const emailCheck = checkOptionalEmail(body.contactEmail);
  if (!emailCheck.ok) {
    writeJson(res, 400, { error: emailCheck.error, field: 'contactEmail' });
    return;
  }

  const igCheck = checkIgProofInput(body.igProofHash, body.igProofMeta);
  if (!igCheck.ok) {
    writeJson(res, 400, { error: igCheck.error, field: 'igProof' });
    return;
  }

  const requestId = createReferenceId();
  const lookupHash = computeUidLookupDigest(uidCheck.value);
  const nowMs = Date.now();
  const expiresAtMs = nowMs + RETENTION_MS;
  const expiresAtIso = new Date(expiresAtMs).toISOString();

  const db = getServerFirestore();
  if (db) {
    try {
      const lockRef = db.collection('uid_locks').doc(uidCheck.value);
      const existingLock = await lockRef.get();

      if (existingLock.exists) {
        const lockData = existingLock.data() ?? {};
        const oldExp = lockData.expiresAt as Timestamp | undefined;
        const isExpired = oldExp ? oldExp.toMillis() <= nowMs : false;

        if (!isExpired) {
          writeJson(res, 409, {
            error:
              'An active unban request for this Free Fire UID already exists in its 18-day window.',
            code: 'DUPLICATE_UID',
          });
          return;
        }

        // 18日期限切れの旧レコードを自動削除してから新規登録を許可する
        const oldReqId = String(lockData.requestId ?? '');
        const purgeBatch = db.batch();
        purgeBatch.delete(lockRef);
        purgeBatch.delete(db.collection('request_lookups').doc(lookupHash));
        if (oldReqId) {
          purgeBatch.delete(db.collection('free_fire_requests').doc(oldReqId));
        }
        await purgeBatch.commit();
      }

      const expiresTs = Timestamp.fromMillis(expiresAtMs);
      const reqPayload: Record<string, unknown> = {
        uid: uidCheck.value,
        banDate: dateCheck.value,
        status: 'pending',
        lookupHash,
        igProofHash: igCheck.hash,
        igProofMeta: igCheck.meta,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt: expiresTs,
      };
      if (emailCheck.value) {
        reqPayload.contactEmail = emailCheck.value;
      }

      const batch = db.batch();
      batch.create(db.collection('free_fire_requests').doc(requestId), reqPayload);
      batch.create(lockRef, {
        requestId,
        status: 'pending',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt: expiresTs,
      });
      batch.create(db.collection('request_lookups').doc(lookupHash), {
        requestId,
        status: 'pending',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt: expiresTs,
      });

      await batch.commit();

      writeJson(res, 201, {
        ok: true,
        persistedOnServer: true,
        requestId,
        uid: uidCheck.value,
        banDate: dateCheck.value,
        status: 'pending',
        lookupHash,
        igProofHash: igCheck.hash,
        igProofMeta: igCheck.meta,
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: expiresAtIso,
      });
      return;
    } catch (err) {
      console.error('Server Firestore intake failed:', err);
      writeJson(res, 500, { error: 'Unable to store request right now. Please try again.' });
      return;
    }
  }

  // サービスアカウント未設定環境向けのクライアント協調モード応答
  writeJson(res, 200, {
    ok: true,
    persistedOnServer: false,
    requestId,
    uid: uidCheck.value,
    banDate: dateCheck.value,
    contactEmail: emailCheck.value ?? null,
    status: 'pending',
    lookupHash,
    igProofHash: igCheck.hash,
    igProofMeta: igCheck.meta,
    expiresAtMs,
    expiresAt: expiresAtIso,
  });
}
