import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import kuroBgmHandler from './api/v1/kuro-bgm.ts';
import kuroIntakeHandler from './api/v1/kuro-intake.ts';
import kuroPulseHandler from './api/v1/kuro-pulse.ts';
import kuroTraceHandler from './api/v1/kuro-trace.ts';

/**
 * APEX CARNAGE LIVE 統合Expressサーバー。
 * APIルート・整合性検証・Vite開発ミドルウェアおよび本番ビルド静的配信をポート3000で提供する。
 */
async function bootShogunServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', true);
  app.use(express.json({ limit: '32kb' }));

  // 難読化・独自命名APIエンドポイントの登録
  app.all('/api/v1/kuro-bgm', (req, res) => {
    void kuroBgmHandler(req, res);
  });

  app.all('/api/v1/kuro-pulse', (req, res) => {
    void kuroPulseHandler(req, res);
  });

  app.all('/api/v1/kuro-intake', (req, res) => {
    void kuroIntakeHandler(req, res);
  });

  app.all('/api/v1/kuro-trace', (req, res) => {
    void kuroTraceHandler(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production bundle not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`APEX CARNAGE LIVE server active on http://0.0.0.0:${PORT}`);
  });
}

void bootShogunServer();
