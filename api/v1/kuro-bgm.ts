import fs from 'node:fs';
import path from 'node:path';
import { applyStrictCors, type ShogunRequest, type ShogunResponse } from '../_core/shogun_gate.ts';

/**
 * 同一オリジンBGM配信エンドポイント。
 * ローカルカスタム音声 (public/kuro-bgm.*) が存在すれば優先配信し、
 * 未配置時は公式Google Drive音源をRange対応プロキシとして安全に中継する。
 */
const DEFAULT_DRIVE_BGM_URL =
  'https://drive.google.com/uc?export=download&id=1_bgpLH_e6UgegqkprZ95PDYo3JJEOS4x';

const LOCAL_AUDIO_CANDIDATES: { file: string; mime: string }[] = [
  { file: 'assets/kuro-bgm.mp3', mime: 'audio/mpeg' },
  { file: 'kuro-bgm.mp3', mime: 'audio/mpeg' },
  { file: 'kuro-bgm.wav', mime: 'audio/wav' },
  { file: 'kuro-bgm.ogg', mime: 'audio/ogg' },
  { file: 'kuro-bgm.m4a', mime: 'audio/mp4' },
];

let cachedRemoteAudio: { buffer: Buffer; contentType: string; cachedAt: number } | null = null;
const CACHE_TTL_MS = 30 * 60 * 1000;

function sendAudioBytes(
  req: ShogunRequest,
  res: ShogunResponse,
  buffer: Buffer,
  contentType: string
): void {
  const total = buffer.length;
  const range = req.headers.range;

  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=1800');

  if (typeof range === 'string' && range.startsWith('bytes=')) {
    const [startStr, endStr] = range.replace('bytes=', '').split('-');
    const start = Math.max(0, Number.parseInt(startStr, 10) || 0);
    const end = endStr ? Math.min(total - 1, Number.parseInt(endStr, 10)) : total - 1;
    if (start <= end && start < total) {
      const slice = buffer.subarray(start, end + 1);
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(slice.length));
      res.end(slice);
      return;
    }
  }

  res.statusCode = 200;
  res.setHeader('Content-Length', String(total));
  res.end(buffer);
}

export default async function handler(req: ShogunRequest, res: ShogunResponse): Promise<void> {
  applyStrictCors(req, res, 'GET, HEAD, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.end();
    return;
  }

  // 1. ローカル配置ファイル (public/kuro-bgm.*) の確認
  for (const candidate of LOCAL_AUDIO_CANDIDATES) {
    const abs = path.resolve(process.cwd(), 'public', candidate.file);
    if (fs.existsSync(abs)) {
      const buf = fs.readFileSync(abs);
      if (req.method === 'HEAD') {
        res.statusCode = 200;
        res.setHeader('Content-Type', candidate.mime);
        res.setHeader('Content-Length', String(buf.length));
        res.setHeader('Accept-Ranges', 'bytes');
        res.end();
        return;
      }
      sendAudioBytes(req, res, buf, candidate.mime);
      return;
    }
  }

  // 2. キャッシュ済み音源またはGoogle Driveから音声データを取得して同一オリジン配信
  try {
    if (!cachedRemoteAudio || Date.now() - cachedRemoteAudio.cachedAt > CACHE_TTL_MS) {
      const upstream = await fetch(DEFAULT_DRIVE_BGM_URL, { redirect: 'follow' });
      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      if (!upstream.ok || !contentType.toLowerCase().startsWith('audio/')) {
        res.statusCode = 502;
        res.end('Audio stream unavailable');
        return;
      }
      const arr = await upstream.arrayBuffer();
      cachedRemoteAudio = {
        buffer: Buffer.from(arr),
        contentType,
        cachedAt: Date.now(),
      };
    }

    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.setHeader('Content-Type', cachedRemoteAudio.contentType);
      res.setHeader('Content-Length', String(cachedRemoteAudio.buffer.length));
      res.setHeader('Accept-Ranges', 'bytes');
      res.end();
      return;
    }

    sendAudioBytes(req, res, cachedRemoteAudio.buffer, cachedRemoteAudio.contentType);
  } catch {
    res.statusCode = 502;
    res.end('Audio stream unavailable');
  }
}
