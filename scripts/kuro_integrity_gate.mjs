import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * ビルド時・CI/CD整合性ゲートスクリプト。
 * APEX CARNAGE LIVE ブランド設定および重要保護ファイルへの不正・偶発的改変を検知した場合、
 * 本番ビルドおよびデプロイを即座に拒否する。
 */
const ROOT = process.cwd();
const EXPECTED_BRAND_SEAL =
  '1ae1f27480254958d40ea06f749400f707d18b5f1a90a840fbf6db8734448f3a';

const CANONICAL_BRAND = {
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
};

const PROTECTED_FILES = [
  'src/core/kuro_brand.ts',
  'api/_core/shogun_crypto.ts',
  'index.html',
  'metadata.json',
];

if (process.argv.includes('--restore')) {
  console.log('確認済みの最新コミットから保護対象ファイルを復元しています...');
  execSync(`git checkout -- ${PROTECTED_FILES.join(' ')}`, { stdio: 'inherit' });
  console.log('復元が完了しました。');
  process.exit(0);
}

const computedSeal = crypto
  .createHash('sha256')
  .update(JSON.stringify(CANONICAL_BRAND))
  .digest('hex');

if (computedSeal !== EXPECTED_BRAND_SEAL) {
  console.error('整合性エラー: 正規ブランドシールのSHA-256が一致しません。');
  process.exit(1);
}

const checks = [
  {
    file: 'src/core/kuro_brand.ts',
    requiredTokens: [EXPECTED_BRAND_SEAL, 'APEX CARNAGE LIVE', 'retentionDays: 18'],
  },
  {
    file: 'api/_core/shogun_crypto.ts',
    requiredTokens: [EXPECTED_BRAND_SEAL, 'APEX CARNAGE LIVE', 'retentionDays: 18'],
  },
  {
    file: 'index.html',
    requiredTokens: ['Apex Carnage Live'],
  },
  {
    file: 'metadata.json',
    requiredTokens: ['Apex Carnage Live', 'MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API'],
  },
];

for (const check of checks) {
  const fullPath = path.join(ROOT, check.file);
  if (!fs.existsSync(fullPath)) {
    console.error(`整合性エラー: 保護対象ファイルが見つかりません -> ${check.file}`);
    process.exit(1);
  }
  const content = fs.readFileSync(fullPath, 'utf-8');
  for (const token of check.requiredTokens) {
    if (!content.includes(token)) {
      console.error(
        `整合性エラー: ${check.file} 内の必須ブランド識別子 (${token}) が改変または欠落しています。`
      );
      process.exit(1);
    }
  }
}

console.log(`整合性チェック合格: APEX CARNAGE LIVE シール検証完了 (${computedSeal.slice(0, 12)}...)`);
