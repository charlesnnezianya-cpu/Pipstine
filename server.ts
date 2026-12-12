import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  getAllIndexablePaths,
  parseRouteFromPath,
} from './src/config/seo.ts';
import {
  getInstrumentMarketQuote,
  getMarketFxRate,
} from './src/services/marketDataService.ts';
import { buildAdsTxtLine } from './src/config/adsense.ts';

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

  app.get('/ads.txt', (_req, res) => {
    const rawClientId =
      process.env.ADSENSE_CLIENT_ID || process.env.VITE_ADSENSE_CLIENT_ID || '';
    const line = buildAdsTxtLine(rawClientId);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    if (!line) {
      res.setHeader('Cache-Control', 'no-store');
      res
        .status(404)
        .send('# ads.txt is disabled until a valid Google AdSense publisher ID (ca-pub-...) is configured.\n');
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(line);
  });

  app.get('/robots.txt', (req, res) => {
    const origin =
      (process.env.APP_URL && /^https?:\/\//i.test(process.env.APP_URL)
        ? process.env.APP_URL.replace(/\/+$/, '')
        : null) || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: Mediapartners-Google',
        'Allow: /',
        '',
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        '',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin =
      (process.env.APP_URL && /^https?:\/\//i.test(process.env.APP_URL)
        ? process.env.APP_URL.replace(/\/+$/, '')
        : null) || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const pages = getAllIndexablePaths();
    const lastmod = '2026-12-12';
    const urls = pages
      .map(
        (p) =>
          `  <url>\n    <loc>${origin}${p}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${p === '/' || p === '/resources' || p.startsWith('/resources/') ? 'weekly' : 'monthly'}</changefreq>\n    <priority>${p === '/' ? '1.0' : p === '/resources' || p === '/methodology' ? '0.9' : p.startsWith('/resources/') || p === '/guide' ? '0.8' : '0.6'}</priority>\n  </url>`
      )
      .join('\n');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
    );
  });

  app.get('/api/rates', async (req, res) => {
    try {
      const from = typeof req.query.from === 'string' ? req.query.from.trim() : '';
      const to = typeof req.query.to === 'string' ? req.query.to.trim() : '';
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

      if (!from || !to) {
        res.status(400).json({ error: 'Query parameters "from" and "to" are required.' });
        return;
      }

      const outcome = await getMarketFxRate(from, to, { forceRefresh });
      if (!outcome.ok) {
        res.status(422).json({
          error: outcome.reason,
          freshnessStatus: outcome.freshnessStatus,
        });
        return;
      }

      if (
        outcome.freshnessStatus === 'live' ||
        outcome.freshnessStatus === 'delayed' ||
        outcome.freshnessStatus === 'cached'
      ) {
        res.setHeader('Cache-Control', 'public, max-age=30');
      } else {
        res.setHeader('Cache-Control', 'no-store');
      }

      res.json({
        rate: outcome.rate,
        freshnessStatus: outcome.freshnessStatus,
      });
    } catch {
      res.status(502).json({
        error: 'Unable to retrieve FX market rate right now. Enter a manual conversion rate.',
        freshnessStatus: 'unavailable',
      });
    }
  });

  app.get('/api/quote', async (req, res) => {
    try {
      const instrument =
        typeof req.query.instrument === 'string' ? req.query.instrument.trim() : '';
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

      if (!instrument) {
        res.status(400).json({ error: 'Query parameter "instrument" is required.' });
        return;
      }

      const outcome = await getInstrumentMarketQuote(instrument, { forceRefresh });
      if (!outcome.ok) {
        res.status(422).json({
          error: outcome.reason,
          freshnessStatus: outcome.freshnessStatus,
        });
        return;
      }

      if (
        outcome.freshnessStatus === 'live' ||
        outcome.freshnessStatus === 'delayed' ||
        outcome.freshnessStatus === 'cached'
      ) {
        res.setHeader('Cache-Control', 'public, max-age=30');
      } else {
        res.setHeader('Cache-Control', 'no-store');
      }

      res.json({
        quote: outcome.quote,
        freshnessStatus: outcome.freshnessStatus,
      });
    } catch {
      res.status(502).json({
        error: 'Unable to retrieve current market quote right now. Enter entry price manually.',
        freshnessStatus: 'unavailable',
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
    app.get('*', (req, res) => {
      const parsed = parseRouteFromPath(req.path);
      if (parsed === '/404') {
        const notFoundFile = path.join(distDir, '404.html');
        res
          .status(404)
          .sendFile(fs.existsSync(notFoundFile) ? notFoundFile : path.join(distDir, 'index.html'));
        return;
      }
      const routeFile =
        parsed === '/'
          ? path.join(distDir, 'index.html')
          : path.join(distDir, parsed.slice(1), 'index.html');
      res.sendFile(fs.existsSync(routeFile) ? routeFile : path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pipstine server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
