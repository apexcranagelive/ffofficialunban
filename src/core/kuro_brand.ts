import apexLogoUrl from '../assets/images/apex_carnage_logo_1796294289257.jpg';

/**
 * APEX CARNAGE LIVE ブランド識別子・共通設定モジュール。
 * サーバー側 (shogun_crypto.ts) およびビルドゲート (kuro_integrity_gate.mjs) と同一構造を保つ必要がある。
 */
export const KURO_BRAND_CONFIG = {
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

export const KURO_BRAND_SEAL_SHA256 =
  '1ae1f27480254958d40ea06f749400f707d18b5f1a90a840fbf6db8734448f3a';

export const KURO_BRAND_LOGO_SRC = apexLogoUrl;

/**
 * ブラウザWeb Crypto APIを使用してブランド設定のSHA-256ハッシュを計算する。
 */
export async function computeClientBrandSeal(): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(KURO_BRAND_CONFIG));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
