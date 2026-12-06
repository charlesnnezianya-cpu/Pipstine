import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { fetchDelayedFxRate } from './src/services/fxRateService.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pipstine', version: '1.0.0-edu.1' });
  });

  app.get('/api/rates', async (req, res) => {
    try {
      const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
      const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';

      if (!from || !to) {
        res.status(400).json({ error: 'Query parameters "from" and "to" are required.' });
        return;
      }

      const outcome = await fetchDelayedFxRate(from, to);
      if (!outcome.ok) {
        res.status(422).json({ error: outcome.reason });
        return;
      }

      res.json({ rate: outcome.rate });
    } catch {
      res.status(502).json({
        error: 'Unable to retrieve delayed FX reference rate right now. Enter a manual conversion rate.',
      });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd || !fs.existsSync(distDir)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pipstine server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
