import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

/**
 * 本番ビルド時のアセットハッシュマニフェストおよびGitHub Pages互換404フォールバックを生成し、
 * ソースマップ無効化・コンソール削除・ファイル名ハッシュ化を強制するVite構成。
 */
const EXPECTED_BRAND_SEAL =
  '1ae1f27480254958d40ea06f749400f707d18b5f1a90a840fbf6db8734448f3a';

function collectDistFiles(dir: string, baseDir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDistFiles(fullPath, baseDir));
    } else if (
      entry.name !== 'kuro_manifest.json' &&
      /\.(html|js|css)$/i.test(entry.name)
    ) {
      results.push(path.relative(baseDir, fullPath).replace(/\\/g, '/'));
    }
  }
  return results;
}

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';

  return {
    // 開発モードでは '/'、本番静的ビルドでは './' を使用し Vercel と GitHub Pages サブパスの両方で正常動作させる
    base: isProd ? './' : '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;

          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          // GitHub Pages SPAルーティング用 404.html フォールバックを生成
          const indexFile = path.join(distDir, 'index.html');
          const notFoundFile = path.join(distDir, '404.html');
          if (fs.existsSync(indexFile)) {
            fs.copyFileSync(indexFile, notFoundFile);
          }

          // 改ざん検知用の本番アセットSHA-256マニフェストを生成
          if (fs.existsSync(distDir)) {
            const files: Record<string, string> = {};
            for (const relPath of collectDistFiles(distDir, distDir)) {
              const absPath = path.join(distDir, relPath);
              files[relPath] = crypto
                .createHash('sha256')
                .update(fs.readFileSync(absPath))
                .digest('hex');
            }
            const manifest = {
              brandHash: EXPECTED_BRAND_SEAL,
              generatedAt: new Date().toISOString(),
              files,
            };
            fs.writeFileSync(
              path.join(distDir, 'kuro_manifest.json'),
              JSON.stringify(manifest, null, 2),
              'utf-8'
            );
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    esbuild: isProd
      ? {
          drop: ['console', 'debugger'],
          legalComments: 'none',
        }
      : undefined,
    build: {
      sourcemap: false,
      minify: 'esbuild',
      cssMinify: true,
      rollupOptions: {
        output: {
          entryFileNames: 'assets/k_[hash].js',
          chunkFileNames: 'assets/c_[hash].js',
          assetFileNames: 'assets/a_[hash][extname]',
        },
      },
    },
    server: {
      // AI Studioプレビュー環境ではDISABLE_HMRによりHMRを無効化
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
