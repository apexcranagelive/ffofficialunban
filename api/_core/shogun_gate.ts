import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * 統合APIリクエスト型定義（ExpressおよびVercelサーバーレス互換）。
 */
export interface ShogunRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, unknown>;
  ip?: string;
}

export type ShogunResponse = ServerResponse;

interface RateBucket {
  timestamps: number[];
}

const rateBuckets = new Map<string, RateBucket>();

/**
 * スライディングウィンドウ方式によるAPIレート制限を実行する。
 */
export function enforceRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const current = rateBuckets.get(key) ?? { timestamps: [] };
  const active = current.timestamps.filter((t) => t > cutoff);

  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, { timestamps: active });
    return { allowed: false, retryAfterSeconds };
  }

  active.push(now);
  rateBuckets.set(key, { timestamps: active });

  // メモリ肥大化を防ぐ定期的な期限切れバケット削除
  if (rateBuckets.size > 4000) {
    for (const [bucketKey, bucket] of rateBuckets.entries()) {
      const remaining = bucket.timestamps.filter((t) => t > cutoff);
      if (remaining.length === 0) {
        rateBuckets.delete(bucketKey);
      } else {
        rateBuckets.set(bucketKey, { timestamps: remaining });
      }
    }
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * プロキシヘッダを考慮してクライアントIPを取得する。
 */
export function extractClientIp(req: ShogunRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return String(forwarded[0]).trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

/**
 * 同一オリジンおよび許可済みAPP_URLのみを許可する厳格なCORSヘッダを設定する。
 */
export function applyStrictCors(
  req: ShogunRequest,
  res: ShogunResponse,
  allowedMethods: string
): void {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const appUrl = process.env.APP_URL;

  if (typeof origin === 'string') {
    let permitted = false;
    try {
      const parsedOrigin = new URL(origin);
      if (typeof host === 'string' && parsedOrigin.host === host) {
        permitted = true;
      }
      if (appUrl) {
        const parsedApp = new URL(appUrl);
        if (parsedOrigin.origin === parsedApp.origin) {
          permitted = true;
        }
      }
    } catch {
      permitted = false;
    }

    if (permitted) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
  }

  res.setHeader('Access-Control-Allow-Methods', allowedMethods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
}

export function writeJson(res: ShogunResponse, statusCode: number, body: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/**
 * サイズ上限（32KB）付きでJSONリクエストボディを安全に解析する。
 */
export async function readJsonBody(req: ShogunRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const MAX_BODY_BYTES = 32 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) return {};
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};

  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('INVALID_JSON_OBJECT');
  }
  return parsed as Record<string, unknown>;
}

export function readQueryParam(req: ShogunRequest, key: string): string {
  if (req.query && typeof req.query[key] === 'string') {
    return req.query[key] as string;
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(key) ?? '';
    } catch {
      return '';
    }
  }
  return '';
}
