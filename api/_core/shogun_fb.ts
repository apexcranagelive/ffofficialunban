import fs from 'node:fs';
import path from 'node:path';
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

interface AppletFirebaseMeta {
  projectId?: string;
  firestoreDatabaseId?: string;
}

/**
 * ローカル構成ファイルから公開プロジェクト識別子のみを読み取る。
 * 秘密鍵は絶対にソースコードへ記述せず環境変数から取得する。
 */
function readPublicFirebaseMeta(): AppletFirebaseMeta {
  try {
    const filePath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as AppletFirebaseMeta;
    }
  } catch {
    // Vercelデプロイ時など構成ファイル不在時は環境変数を使用
  }
  return {};
}

const publicMeta = readPublicFirebaseMeta();

const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || publicMeta.projectId || '';
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
const privateKey = process.env.FIREBASE_PRIVATE_KEY
  ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
  : '';
const databaseId =
  process.env.FIREBASE_DATABASE_ID?.trim() || publicMeta.firestoreDatabaseId || '';

export const hasServerFirestoreAccess = Boolean(projectId && clientEmail && privateKey);

let cachedApp: App | null = null;
let cachedDb: Firestore | null = null;

export function getServerFirebaseApp(): App | null {
  if (!projectId) return null;
  if (cachedApp) return cachedApp;

  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  if (hasServerFirestoreAccess) {
    cachedApp = initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    });
  } else {
    // プロジェクトIDのみの初期化によりIAM権限不要でverifyIdTokenを実行可能にする
    cachedApp = initializeApp({ projectId });
  }

  return cachedApp;
}

export function getServerFirestore(): Firestore | null {
  if (!hasServerFirestoreAccess) return null;
  if (cachedDb) return cachedDb;

  const app = getServerFirebaseApp();
  if (!app) return null;

  cachedDb =
    databaseId && databaseId !== '(default)'
      ? getFirestore(app, databaseId)
      : getFirestore(app);
  return cachedDb;
}

/**
 * 認可されたサイトオーナー（ベースライン復旧権限者）のメールアドレス一覧を返す。
 */
export function getAuthorizedOwnerEmails(): string[] {
  const fromEnv = process.env.OWNER_EMAILS
    ? process.env.OWNER_EMAILS.split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];
  const primaryOwner = 'sekhardebnathraj@gmail.com';
  return Array.from(new Set([primaryOwner, ...fromEnv]));
}

export interface VerifiedTokenResult {
  valid: boolean;
  statusCode: number;
  error?: string;
  decoded?: DecodedIdToken;
}

/**
 * AuthorizationヘッダのFirebase IDトークンおよびメール確認状態を検証する。
 */
export async function verifyUserBearerToken(
  authHeader: string | undefined
): Promise<VerifiedTokenResult> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { valid: false, statusCode: 401, error: 'Authentication is required.' };
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return { valid: false, statusCode: 401, error: 'Authentication token is empty.' };
  }

  const app = getServerFirebaseApp();
  if (!app) {
    return { valid: false, statusCode: 503, error: 'Firebase project is not configured.' };
  }

  try {
    const decoded = await getAuth(app).verifyIdToken(token);
    if (!decoded.email || decoded.email_verified !== true) {
      return {
        valid: false,
        statusCode: 403,
        error: 'A verified Google email address is required.',
      };
    }
    return { valid: true, statusCode: 200, decoded };
  } catch {
    return { valid: false, statusCode: 401, error: 'Invalid or expired sign-in session.' };
  }
}

/**
 * オーナー復旧操作用のトークン検証を行う。
 */
export async function verifyOwnerBearerToken(
  authHeader: string | undefined
): Promise<VerifiedTokenResult> {
  const userCheck = await verifyUserBearerToken(authHeader);
  if (!userCheck.valid || !userCheck.decoded) return userCheck;

  const email = userCheck.decoded.email?.toLowerCase() ?? '';
  const owners = getAuthorizedOwnerEmails();
  if (!owners.includes(email)) {
    return {
      valid: false,
      statusCode: 403,
      error: 'Only the authorized site owner can restore the production baseline.',
    };
  }
  return userCheck;
}
