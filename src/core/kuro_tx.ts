import { doc, getDoc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import { KURO_BRAND_CONFIG } from './kuro_brand.ts';
import type {
  KuroProgressStep,
  KuroRequestRecord,
  KuroStatus,
  KuroTraceResult,
} from './kuro_types.ts';
import { handleFirestoreError, kuroDb, OperationType } from './kuro_vault.ts';

/**
 * firebase-blueprint.json と厳密に同期したUIDベース検証定数。
 */
export const UID_PATTERN = /^[0-9]+$/;
export const UID_MIN_LENGTH = 6;
export const UID_MAX_LENGTH = 15;
export const BAN_DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const REQUEST_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const EMAIL_MAX_LENGTH = 120;
export const RETENTION_DAYS = KURO_BRAND_CONFIG.retentionDays;
export const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

const LOCAL_TIMELINE_STORAGE_KEY = 'kuro_uid_timeline_v1';

function tsToIso(ts: unknown): string | null {
  if (!ts) return null;
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof ts === 'string') return ts;
  return null;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function validateClientUid(uid: string): string | null {
  const trimmed = uid.trim();
  if (!trimmed) return 'Please enter your Free Fire UID.';
  if (!UID_PATTERN.test(trimmed)) return 'Free Fire UID must contain numbers only.';
  if (trimmed.length < UID_MIN_LENGTH || trimmed.length > UID_MAX_LENGTH) {
    return `Free Fire UID must be between ${UID_MIN_LENGTH} and ${UID_MAX_LENGTH} digits.`;
  }
  return null;
}

export function validateClientBanDate(banDate: string): string | null {
  const trimmed = banDate.trim();
  if (!trimmed) return 'Please select the date your account was banned.';
  if (!BAN_DATE_PATTERN.test(trimmed)) return 'Please provide a valid date (YYYY-MM-DD).';
  const today = new Date();
  const todayLocal = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
  if (trimmed > todayLocal) {
    return 'Account banned date cannot be in the future.';
  }
  if (trimmed < '2017-01-01') {
    return 'Account banned date cannot be earlier than 2017-01-01.';
  }
  return null;
}

export function validateClientOptionalEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return null;
  if (trimmed.length < 5 || trimmed.length > EMAIL_MAX_LENGTH) {
    return 'Contact email must be between 5 and 120 characters.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

function pause(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readLocalTimelineCache(): KuroRequestRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_TIMELINE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is KuroRequestRecord =>
        Boolean(item) && typeof item.id === 'string' && typeof item.uid === 'string'
    );
  } catch {
    return [];
  }
}

function writeLocalTimelineCache(records: KuroRequestRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_TIMELINE_STORAGE_KEY, JSON.stringify(records.slice(0, 12)));
  } catch {
    // ストレージ容量制限時は無視
  }
}

export function saveLocalTimelineRecord(record: KuroRequestRecord): void {
  const existing = readLocalTimelineCache().filter(
    (item) => item.uid !== record.uid && item.id !== record.id
  );
  writeLocalTimelineCache([record, ...existing]);
}

export function removeLocalTimelineRecord(uid: string, requestId?: string): void {
  const filtered = readLocalTimelineCache().filter(
    (item) => item.uid !== uid && (!requestId || item.id !== requestId)
  );
  writeLocalTimelineCache(filtered);
}

export interface SubmitKuroPayload {
  uid: string;
  banDate: string;
  contactEmail?: string;
  igProofHash: string;
  igProofMeta: string;
}

function generateClientReferenceId(): string {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `ACL-${hex}`;
}

/**
 * UIDベース（ログイン不要）で18日間自動消去TTL付きリクエストを検証・保存する。
 */
export async function submitKuroRequest(
  payload: SubmitKuroPayload,
  onProgress: (step: KuroProgressStep) => void
): Promise<KuroRequestRecord> {
  const cleanUid = payload.uid.trim();
  const cleanBanDate = payload.banDate.trim();
  const cleanEmail = payload.contactEmail?.trim() || undefined;

  onProgress({ percent: 10, label: 'Validating request.' });
  const uidErr = validateClientUid(cleanUid);
  if (uidErr) throw new Error(uidErr);
  const dateErr = validateClientBanDate(cleanBanDate);
  if (dateErr) throw new Error(dateErr);
  if (cleanEmail) {
    const emailErr = validateClientOptionalEmail(cleanEmail);
    if (emailErr) throw new Error(emailErr);
  }
  if (!payload.igProofHash || !payload.igProofMeta) {
    throw new Error('Please verify your Instagram follow screenshot on your device first.');
  }
  await pause(200);

  onProgress({ percent: 30, label: 'Checking submitted details.' });

  let apiData: {
    ok?: boolean;
    error?: string;
    persistedOnServer?: boolean;
    requestId?: string;
    lookupHash?: string;
    expiresAtMs?: number;
    expiresAt?: string;
    createdAt?: string;
  } = {};

  try {
    const apiRes = await fetch('/api/v1/kuro-intake', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        uid: cleanUid,
        banDate: cleanBanDate,
        contactEmail: cleanEmail,
        igProofHash: payload.igProofHash,
        igProofMeta: payload.igProofMeta,
      }),
    });

    const contentType = apiRes.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      apiData = (await apiRes.json().catch(() => ({}))) as typeof apiData;
      if (!apiRes.ok) {
        throw new Error(apiData.error || 'Server validation failed.');
      }
    }
  } catch (err) {
    // サーバーから明示的なJSONエラーが返された場合のみ中断し、静的ホスティング等の通信不可時はFirestore直接保存へ進む
    if (err instanceof Error && apiData.error && err.message === apiData.error) {
      throw err;
    }
    if (err instanceof Error && err.message === 'Server validation failed.') {
      throw err;
    }
  }

  const requestId = apiData.requestId || generateClientReferenceId();
  const lookupHash = apiData.lookupHash || (await sha256Hex(cleanUid));
  const expiresAtIso = apiData.expiresAt || new Date(Date.now() + RETENTION_MS).toISOString();
  const expiresAtMs = apiData.expiresAtMs || new Date(expiresAtIso).getTime();

  onProgress({ percent: 50, label: 'Saving request information.' });

  if (apiData.persistedOnServer) {
    onProgress({ percent: 70, label: 'Completing submission workflow.' });
    await pause(180);
    onProgress({ percent: 90, label: 'Confirming database response.' });
    await pause(160);
    onProgress({ percent: 100, label: 'Request saved successfully.' });
    const saved: KuroRequestRecord = {
      id: requestId,
      uid: cleanUid,
      banDate: cleanBanDate,
      status: 'pending',
      lookupHash,
      igProofHash: payload.igProofHash,
      igProofMeta: payload.igProofMeta,
      contactEmail: cleanEmail,
      createdAt: apiData.createdAt || new Date().toISOString(),
      updatedAt: apiData.createdAt || new Date().toISOString(),
      expiresAt: expiresAtIso,
    };
    saveLocalTimelineRecord(saved);
    return saved;
  }

  // クライアント協調モード時: UIDハッシュを参照して期限切れの旧データを自動パージする
  const lookupRef = doc(kuroDb, 'request_lookups', lookupHash);
  try {
    const existingLookupSnap = await getDoc(lookupRef);
    if (existingLookupSnap.exists()) {
      const lookupData = existingLookupSnap.data();
      const oldExpIso = tsToIso(lookupData.expiresAt);
      const oldReqId = String(lookupData.requestId || '');

      if (oldExpIso && new Date(oldExpIso).getTime() <= Date.now()) {
        const purgeBatch = writeBatch(kuroDb);
        purgeBatch.delete(lookupRef);
        purgeBatch.delete(doc(kuroDb, 'uid_locks', cleanUid));
        if (oldReqId) {
          purgeBatch.delete(doc(kuroDb, 'free_fire_requests', oldReqId));
        }
        await purgeBatch.commit();
        removeLocalTimelineRecord(cleanUid, oldReqId);
      } else {
        throw new Error(
          'An active request for this Free Fire UID is already inside its 18-day window. Open Track Request with your UID to view your live countdown.'
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('18-day window')) {
      throw err;
    }
  }

  onProgress({ percent: 70, label: 'Completing submission workflow.' });
  const batch = writeBatch(kuroDb);
  const expiresTs = Timestamp.fromMillis(expiresAtMs);

  const reqDoc: Record<string, unknown> = {
    uid: cleanUid,
    banDate: cleanBanDate,
    status: 'pending',
    lookupHash,
    igProofHash: payload.igProofHash,
    igProofMeta: payload.igProofMeta,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    expiresAt: expiresTs,
  };
  if (cleanEmail) {
    reqDoc.contactEmail = cleanEmail;
  }

  batch.set(doc(kuroDb, 'free_fire_requests', requestId), reqDoc);
  batch.set(doc(kuroDb, 'uid_locks', cleanUid), {
    requestId,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    expiresAt: expiresTs,
  });
  batch.set(lookupRef, {
    requestId,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    expiresAt: expiresTs,
  });

  onProgress({ percent: 90, label: 'Confirming database response.' });

  try {
    await batch.commit();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    try {
      handleFirestoreError(err, OperationType.WRITE, `free_fire_requests/${requestId}`);
    } catch {
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        throw new Error(
          'An active request for this Free Fire UID already exists in the 18-day queue.'
        );
      }
      throw new Error('Failed to save request to Firestore. Please try again.');
    }
  }

  onProgress({ percent: 100, label: 'Request saved successfully.' });
  const nowIso = new Date().toISOString();
  const saved: KuroRequestRecord = {
    id: requestId,
    uid: cleanUid,
    banDate: cleanBanDate,
    status: 'pending',
    lookupHash,
    igProofHash: payload.igProofHash,
    igProofMeta: payload.igProofMeta,
    contactEmail: cleanEmail,
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt: expiresAtIso,
  };
  saveLocalTimelineRecord(saved);
  return saved;
}

/**
 * 18日経過して失効したリクエスト一式をFirestoreおよびローカルキャッシュから完全削除する。
 */
export async function purgeExpiredRequestRecord(record: KuroRequestRecord): Promise<void> {
  removeLocalTimelineRecord(record.uid, record.id);

  const lookupHash = record.lookupHash || (await sha256Hex(record.uid));
  const batch = writeBatch(kuroDb);
  batch.delete(doc(kuroDb, 'free_fire_requests', record.id));
  batch.delete(doc(kuroDb, 'request_lookups', lookupHash));
  batch.delete(doc(kuroDb, 'uid_locks', record.uid));

  try {
    await batch.commit();
  } catch {
    // すでに自動削除またはTTLパージ済みの場合は安全に無視する
  }
}

/**
 * 端末に保存されたUIDタイムラインをFirestoreと照合し、18日経過済みレコードがあれば自動削除する。
 */
export async function syncLocalTimelineRequests(): Promise<{
  active: KuroRequestRecord[];
  purgedCount: number;
}> {
  const cached = readLocalTimelineCache();
  if (cached.length === 0) {
    return { active: [], purgedCount: 0 };
  }

  const now = Date.now();
  const active: KuroRequestRecord[] = [];
  let purgedCount = 0;

  for (const item of cached) {
    const expMs = new Date(item.expiresAt).getTime();
    if (!Number.isNaN(expMs) && expMs <= now) {
      await purgeExpiredRequestRecord(item);
      purgedCount += 1;
      continue;
    }

    try {
      const lookupHash = item.lookupHash || (await sha256Hex(item.uid));
      const snap = await getDoc(doc(kuroDb, 'request_lookups', lookupHash));
      if (!snap.exists()) {
        removeLocalTimelineRecord(item.uid, item.id);
        purgedCount += 1;
        continue;
      }

      const d = snap.data();
      const createdIso = tsToIso(d.createdAt) || item.createdAt;
      const expiresIso =
        tsToIso(d.expiresAt) ||
        item.expiresAt ||
        new Date((createdIso ? new Date(createdIso).getTime() : now) + RETENTION_MS).toISOString();

      const syncedRecord: KuroRequestRecord = {
        ...item,
        id: String(d.requestId || item.id),
        status: (d.status as KuroStatus) || item.status,
        lookupHash,
        createdAt: createdIso,
        updatedAt: tsToIso(d.updatedAt) || item.updatedAt,
        expiresAt: expiresIso,
      };

      if (new Date(expiresIso).getTime() <= now) {
        await purgeExpiredRequestRecord(syncedRecord);
        purgedCount += 1;
      } else {
        active.push(syncedRecord);
      }
    } catch {
      // ネットワーク一時エラー時は有効期限内のローカルレコードを維持する
      active.push(item);
    }
  }

  writeLocalTimelineCache(active);
  return { active, purgedCount };
}

/**
 * Free Fire UIDによるステータス追跡（Googleログイン不要・18日TTL自動検証）。
 * 任意の参照IDが指定された場合は一致確認も行う。
 */
export async function traceKuroRequestStatus(
  uidInput: string,
  optionalRequestIdInput?: string
): Promise<KuroTraceResult> {
  const uid = uidInput.trim();
  const requestId = (optionalRequestIdInput || '').trim();

  const uidErr = validateClientUid(uid);
  if (uidErr) {
    throw new Error('Please enter a valid 6–15 digit Free Fire UID.');
  }
  if (requestId && (!REQUEST_ID_PATTERN.test(requestId) || requestId.length < 6)) {
    throw new Error('Please enter a valid Request Reference ID (or leave it blank).');
  }

  const params = new URLSearchParams({ uid });
  if (requestId) {
    params.set('requestId', requestId);
  }

  let apiData: {
    ok?: boolean;
    error?: string;
    expired?: boolean;
    persistedOnServer?: boolean;
    requestId?: string;
    uid?: string;
    status?: KuroStatus;
    lookupHash?: string;
    createdAt?: string | null;
    updatedAt?: string | null;
    expiresAt?: string | null;
  } = {};

  try {
    const apiRes = await fetch(`/api/v1/kuro-trace?${params.toString()}`);
    const contentType = apiRes.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      apiData = (await apiRes.json().catch(() => ({}))) as typeof apiData;
      if (!apiRes.ok) {
        if (apiData.expired) {
          removeLocalTimelineRecord(uid, requestId || undefined);
        }
        throw new Error(apiData.error || 'Unable to verify request status.');
      }
    }
  } catch (err) {
    if (err instanceof Error && apiData.error && err.message === apiData.error) {
      throw err;
    }
    if (err instanceof Error && err.message === 'Unable to verify request status.') {
      throw err;
    }
  }

  if (apiData.persistedOnServer && apiData.status) {
    const traceRes: KuroTraceResult = {
      requestId: apiData.requestId || requestId,
      uid,
      status: apiData.status,
      createdAt: apiData.createdAt ?? null,
      updatedAt: apiData.updatedAt ?? null,
      expiresAt: apiData.expiresAt ?? null,
    };
    if (traceRes.expiresAt) {
      saveLocalTimelineRecord({
        id: traceRes.requestId,
        uid,
        banDate: '',
        status: traceRes.status,
        lookupHash: apiData.lookupHash || (await sha256Hex(uid)),
        igProofHash: '',
        igProofMeta: '',
        createdAt: traceRes.createdAt,
        updatedAt: traceRes.updatedAt,
        expiresAt: traceRes.expiresAt,
      });
    }
    return traceRes;
  }

  const lookupHash = apiData.lookupHash || (await sha256Hex(uid));
  const path = `request_lookups/${lookupHash}`;
  let snap;
  try {
    snap = await getDoc(doc(kuroDb, 'request_lookups', lookupHash));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!snap.exists()) {
    removeLocalTimelineRecord(uid);
    throw new Error('No active request found for this Free Fire UID.');
  }

  const data = snap.data();
  const storedReqId = String(data.requestId || '');
  if (requestId && storedReqId !== requestId) {
    throw new Error('Request Reference ID does not match this Free Fire UID.');
  }

  const expiresIso = tsToIso(data.expiresAt);
  if (expiresIso && new Date(expiresIso).getTime() <= Date.now()) {
    // 18日期限切れのため自動削除
    const batch = writeBatch(kuroDb);
    if (storedReqId) {
      batch.delete(doc(kuroDb, 'free_fire_requests', storedReqId));
    }
    batch.delete(doc(kuroDb, 'request_lookups', lookupHash));
    batch.delete(doc(kuroDb, 'uid_locks', uid));
    await batch.commit();
    removeLocalTimelineRecord(uid, storedReqId);
    throw new Error(
      'This request reached the end of its 18-day window and has been automatically removed.'
    );
  }

  const createdIso = tsToIso(data.createdAt);
  const updatedIso = tsToIso(data.updatedAt);
  const resolvedExp =
    expiresIso ||
    new Date((createdIso ? new Date(createdIso).getTime() : Date.now()) + RETENTION_MS).toISOString();

  saveLocalTimelineRecord({
    id: storedReqId,
    uid,
    banDate: '',
    status: (data.status as KuroStatus) || 'pending',
    lookupHash,
    igProofHash: '',
    igProofMeta: '',
    createdAt: createdIso,
    updatedAt: updatedIso,
    expiresAt: resolvedExp,
  });

  return {
    requestId: storedReqId,
    uid,
    status: (data.status as KuroStatus) || 'pending',
    createdAt: createdIso,
    updatedAt: updatedIso,
    expiresAt: resolvedExp,
  };
}
