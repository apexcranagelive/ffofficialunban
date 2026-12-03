import { createWorker, PSM } from 'tesseract.js';
import type { IgLocalVerification } from './kuro_types.ts';

/**
 * ローカル端末完結型 Instagram スクリーンショットOCR検証エンジン。
 * 画像データを外部サーバーへ送信せず、ブラウザ内の Canvas 前処理および
 * WebAssembly OCR (tesseract.js) により「APEX CARNAGE LIVE」と「Following」表示を検証する。
 */
const MIN_FILE_BYTES = 12 * 1024; // 12 KB 未満は極小アイコンや破損ファイルとして拒否
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB 上限

const BRAND_FULL_PATTERN = /apex[\s._\-|]*carnage[\s._\-|]*(?:l[il1|]{1,2}ve|1ive|iive)/i;
const BRAND_HANDLE_PATTERN = /apex\.carnage(?:\.[a-z0-9]{2,6})?/i;
const BRAND_NAME_PARTIAL = /apex[\s._\-|]*carnage/i;
const LIVE_WORD_PATTERN = /\b(?:l[il1|]{1,2}ve|1ive|iive)\b/i;

// 数字付き統計表記 ("12 following" / "0 following") を除外した上で "Following" ボタン表記を検出する
const STATS_TOKEN_PATTERN = /\b\d[\d.,kmbt]*\s*(?:posts?|followers?|following)\b/gi;
const STATS_LABEL_PATTERN = /\bfollowers?\b/gi;
const FOLLOWING_BUTTON_PATTERN = /\bf[o0][l1]{2}[o0]w[il1|]{1,2}ng\b/i;
const FOLLOW_ONLY_BUTTON_PATTERN = /\bf[o0][l1]{2}[o0]w(?:\s+back)?\b/i;

function detectImageSignature(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;

  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'PNG';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'JPEG';
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'WEBP';
  }
  return null;
}

async function decodeScreenshotImage(
  blobUrl: string
): Promise<{ img: HTMLImageElement; width: number; height: number; meanLuminance: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode image on this device.'));
    el.src = blobUrl;
  });

  const width = img.naturalWidth;
  const height = img.naturalHeight;

  if (width < 300 || height < 400) {
    throw new Error(
      `Screenshot resolution too small (${width}x${height}). Please upload a full Instagram screenshot.`
    );
  }

  const ratio = width / height;
  if (ratio < 0.3 || ratio > 2.2) {
    throw new Error('Image aspect ratio does not match a valid mobile or desktop screenshot.');
  }

  // 縮小キャンバスで平均輝度・分散を計測して空白・単色画像を排除する
  const sampleW = 64;
  const sampleH = 64;
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Local canvas verification is unavailable in this browser.');
  }

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);

  let sum = 0;
  let sumSq = 0;
  const pixelCount = sampleW * sampleH;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += lum;
    sumSq += lum * lum;
  }

  const meanLuminance = sum / pixelCount;
  const variance = sumSq / pixelCount - meanLuminance * meanLuminance;
  const stdDev = Math.sqrt(Math.max(0, variance));

  if (stdDev < 10) {
    throw new Error(
      'The uploaded image appears blank or uniform. Please upload a real Instagram follow screenshot.'
    );
  }

  return { img, width, height, meanLuminance };
}

/**
 * OCR認識精度を上げるため、指定領域を切り出し、ダークモード時は白背景黒文字へ反転強調する。
 */
function buildPreprocessedCanvas(
  img: HTMLImageElement,
  cropFractionHeight: number,
  invertColors: boolean
): HTMLCanvasElement {
  const srcW = img.naturalWidth;
  const srcH = Math.max(1, Math.round(img.naturalHeight * cropFractionHeight));

  // 文字認識に適した解像度（幅900〜1400px程度）へスケーリング
  const targetW = Math.min(1400, Math.max(900, srcW));
  const scale = targetW / srcW;
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Local canvas processing failed.');
  }

  ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, targetW, targetH);
  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const pixels = imgData.data;

  for (let i = 0; i < pixels.length; i += 4) {
    let lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    if (invertColors) {
      lum = 255 - lum;
    }
    // 軽度のコントラスト強調
    const stretched = Math.min(255, Math.max(0, (lum - 128) * 1.35 + 128));
    pixels[i] = stretched;
    pixels[i + 1] = stretched;
    pixels[i + 2] = stretched;
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export interface OcrMatchEvaluation {
  hasBrand: boolean;
  hasFollowing: boolean;
  hasFollowWithoutFollowing: boolean;
}

/**
 * 認識テキスト内に「apex carnage live」および「Following」ボタン表記が存在するか判定する。
 * プロフィール統計行 ("500 followers  10 following") による誤合格を除外する。
 */
export function evaluateInstagramOcrText(rawText: string): OcrMatchEvaluation {
  const normalizedAll = rawText.toLowerCase().replace(/\s+/g, ' ').trim();

  const hasBrand =
    BRAND_FULL_PATTERN.test(normalizedAll) ||
    BRAND_HANDLE_PATTERN.test(normalizedAll) ||
    (BRAND_NAME_PARTIAL.test(normalizedAll) && LIVE_WORD_PATTERN.test(normalizedAll));

  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let hasFollowing = false;
  let hasFollowOnly = false;

  for (const line of lines) {
    const cleaned = line
      .replace(STATS_TOKEN_PATTERN, ' ')
      .replace(STATS_LABEL_PATTERN, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) continue;

    if (FOLLOWING_BUTTON_PATTERN.test(cleaned)) {
      hasFollowing = true;
    } else if (FOLLOW_ONLY_BUTTON_PATTERN.test(cleaned)) {
      hasFollowOnly = true;
    }
  }

  // 単一行に連結された場合用のフォールバック検査
  if (!hasFollowing) {
    const globalStripped = normalizedAll
      .replace(STATS_TOKEN_PATTERN, ' ')
      .replace(STATS_LABEL_PATTERN, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (FOLLOWING_BUTTON_PATTERN.test(globalStripped)) {
      hasFollowing = true;
    } else if (FOLLOW_ONLY_BUTTON_PATTERN.test(globalStripped)) {
      hasFollowOnly = true;
    }
  }

  return {
    hasBrand,
    hasFollowing,
    hasFollowWithoutFollowing: !hasFollowing && hasFollowOnly,
  };
}

export async function verifyInstagramScreenshotLocally(
  file: File,
  onStatus?: (message: string) => void
): Promise<IgLocalVerification> {
  if (file.size < MIN_FILE_BYTES) {
    throw new Error('Image file is too small to be a valid Instagram screenshot.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Image file exceeds the 10 MB limit.');
  }

  onStatus?.('Reading screenshot file locally...');
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const format = detectImageSignature(bytes);

  if (!format) {
    throw new Error(
      'Unsupported or invalid image file. Please upload a PNG, JPG, or WEBP screenshot.'
    );
  }

  const previewUrl = URL.createObjectURL(file);

  try {
    onStatus?.('Inspecting screenshot dimensions...');
    const { img, width, height, meanLuminance } = await decodeScreenshotImage(previewUrl);
    const isDarkTheme = meanLuminance < 128;

    onStatus?.('Loading local on-device OCR scanner...');
    const worker = await createWorker('eng', undefined, {
      logger: (msg) => {
        if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
          const pct = Math.min(99, Math.max(5, Math.round(msg.progress * 100)));
          onStatus?.(`Verifying "APEX CARNAGE LIVE" & "Following" locally (${pct}%)...`);
        }
      },
    });

    let combinedBrand = false;
    let combinedFollowing = false;
    let sawFollowOnly = false;

    try {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.AUTO,
      });

      // パス1: プロフィール上部 (68%) かつテーマ輝度に応じた反転前処理でOCR実行
      onStatus?.('Scanning profile header on your device...');
      const headerCanvas = buildPreprocessedCanvas(img, 0.68, isDarkTheme);
      const pass1 = await worker.recognize(headerCanvas);
      const eval1 = evaluateInstagramOcrText(pass1.data.text || '');

      combinedBrand = eval1.hasBrand;
      combinedFollowing = eval1.hasFollowing;
      sawFollowOnly = eval1.hasFollowWithoutFollowing;

      // パス2: まだ両方が確認できない場合は、全画面＋反転切替で再走査
      if (!combinedBrand || !combinedFollowing) {
        onStatus?.('Running high-contrast local rescan...');
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        });
        const fullCanvas = buildPreprocessedCanvas(img, 1.0, !isDarkTheme);
        const pass2 = await worker.recognize(fullCanvas);
        const eval2 = evaluateInstagramOcrText(pass2.data.text || '');

        combinedBrand = combinedBrand || eval2.hasBrand;
        combinedFollowing = combinedFollowing || eval2.hasFollowing;
        sawFollowOnly = sawFollowOnly || eval2.hasFollowWithoutFollowing;
      }

      // パス3: それでも未一致の場合のみ、ヘッダー非反転版で最終確認
      if (!combinedBrand || !combinedFollowing) {
        const altHeaderCanvas = buildPreprocessedCanvas(img, 0.72, !isDarkTheme);
        const pass3 = await worker.recognize(altHeaderCanvas);
        const eval3 = evaluateInstagramOcrText(pass3.data.text || '');

        combinedBrand = combinedBrand || eval3.hasBrand;
        combinedFollowing = combinedFollowing || eval3.hasFollowing;
        sawFollowOnly = sawFollowOnly || eval3.hasFollowWithoutFollowing;
      }
    } finally {
      await worker.terminate();
    }

    if (!combinedBrand && !combinedFollowing) {
      throw new Error(
        'Could not detect "APEX CARNAGE LIVE" and "Following" in this screenshot. Please upload a clear Instagram profile screenshot of @apex.carnage.live showing Following.'
      );
    }
    if (!combinedBrand) {
      throw new Error(
        'Screenshot does not show "APEX CARNAGE LIVE" (@apex.carnage.live). Please upload a screenshot of the official @apex.carnage.live Instagram profile.'
      );
    }
    if (!combinedFollowing) {
      if (sawFollowOnly) {
        throw new Error(
          'Screenshot shows @apex.carnage.live, but the button says "Follow" instead of "Following". Please follow the account first and upload a new screenshot.'
        );
      }
      throw new Error(
        'Could not detect the "Following" status in your screenshot. Make sure the "Following" button is clearly visible in your Instagram screenshot.'
      );
    }

    const digest = await crypto.subtle.digest('SHA-256', buffer);
    const proofHash = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const proofMeta = `${width}x${height}|${format}|ocr:acl+following`;

    return {
      verified: true,
      width,
      height,
      format,
      proofHash,
      proofMeta,
      previewUrl,
      fileName: file.name,
      matchedBrand: true,
      matchedFollowing: true,
    };
  } catch (err) {
    URL.revokeObjectURL(previewUrl);
    throw err;
  }
}
