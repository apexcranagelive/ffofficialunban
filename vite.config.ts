import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

/**
 * Viteビルド構成および本番成果物整合性マニフェスト (`kuro_manifest.json` / `404.html` / `.nojekyll`) 生成プラグイン。
 * GitHub Pages等のサブパス配信でも確実に読み込めるよう本番時は相対ベース (`./`) を使用する。
 */
const ROOT_DIR = import.meta.dirname;
const EXPECTED_BRAND_SEAL =
  '1ae1f27480254958d40ea06f749400f707d18b5f1a90a840fbf6db8734448f3a';

function collectDistFiles(dir: string, rootDir: string, acc: Record<string, string> = {}) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectDistFiles(full, rootDir, acc);
    } else if (entry.name !== 'kuro_manifest.json') {
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      const digest = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      acc[rel] = digest;
    }
  }
  return acc;
}

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';

  return {
    base: isProd ? './' : '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'kuro-dist-manifest-generator',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;

          const distDir = path.resolve(ROOT_DIR, 'dist');
          const distIndex = path.join(distDir, 'index.html');
          const dist404 = path.join(distDir, '404.html');

          if (fs.existsSync(distIndex)) {
            fs.copyFileSync(distIndex, dist404);
          }
          fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf-8');

          const files = collectDistFiles(distDir, distDir);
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
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
      },
    },
    build: {
      sourcemap: false,
      minify: 'esbuild',
      cssMinify: true,
      rollupOptions: {
        output: {
          entryFileNames: 'assets/app-[hash].js',
          chunkFileNames: 'assets/chunk-[hash].js',
          assetFileNames: 'assets/asset-[hash][extname]',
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
