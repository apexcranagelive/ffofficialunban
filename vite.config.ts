import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

/**
 * Viteビルド構成。
 * 開発時はportal.htmlをライブ変換し、本番ビルド時はdist出力に加えて
 * GitHub Pages (Source: main / root) 直配信用にルートのindex.html・404.html・assetsを同期する。
 */
const ROOT_DIR = import.meta.dirname;

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production';

  return {
    base: isProd ? './' : '/',
    optimizeDeps: {
      entries: ['portal.html'],
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'sync-github-pages-root',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;

          const distDir = path.resolve(ROOT_DIR, 'dist');
          const builtPortal = path.join(distDir, 'portal.html');
          const distIndex = path.join(distDir, 'index.html');
          const dist404 = path.join(distDir, '404.html');

          if (fs.existsSync(builtPortal)) {
            fs.renameSync(builtPortal, distIndex);
          }
          if (fs.existsSync(distIndex)) {
            fs.copyFileSync(distIndex, dist404);
          }
          fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf-8');

          // GitHub Pages (Branch: main / root) でそのまま公開できるようビルド済みファイルをルートへ同期する
          if (fs.existsSync(distIndex)) {
            fs.copyFileSync(distIndex, path.join(ROOT_DIR, 'index.html'));
            fs.copyFileSync(distIndex, path.join(ROOT_DIR, '404.html'));
          }
          fs.writeFileSync(path.join(ROOT_DIR, '.nojekyll'), '', 'utf-8');

          const distLogo = path.join(distDir, 'apex-logo.jpg');
          if (fs.existsSync(distLogo)) {
            fs.copyFileSync(distLogo, path.join(ROOT_DIR, 'apex-logo.jpg'));
          }

          const distAssetsDir = path.join(distDir, 'assets');
          const rootAssetsDir = path.join(ROOT_DIR, 'assets');
          if (fs.existsSync(distAssetsDir)) {
            if (fs.existsSync(rootAssetsDir)) {
              fs.rmSync(rootAssetsDir, { recursive: true, force: true });
            }
            fs.cpSync(distAssetsDir, rootAssetsDir, { recursive: true, force: true });
          }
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
        input: path.resolve(ROOT_DIR, 'portal.html'),
        output: {
          entryFileNames: 'assets/app.js',
          chunkFileNames: 'assets/chunk-[hash].js',
          assetFileNames: (assetInfo) => {
            const firstName = assetInfo.names?.[0] ?? '';
            if (firstName.endsWith('.css')) {
              return 'assets/app.css';
            }
            return 'assets/asset-[hash][extname]';
          },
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
