import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  SaveCalculationRequestSchema,
  SpecificationVerificationUpdateSchema,
} from './src/validation/schemas.ts';
import {
  deleteCalculationRecord,
  fetchDelayedFxRate,
  getAllSpecs,
  listCalculationRecords,
  persistVerificationReport,
  saveCalculationRecord,
  updateSpecVerification,
} from './src/services/dataService.ts';
import { getSupabaseStatus } from './src/services/supabaseClient.ts';
import { loadSupabaseSchemaSql } from './src/services/supabaseSchemaSql.ts';
import { runVerificationSuite } from './src/verification/verificationSuite.ts';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health & integration status (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    const supabaseStatus = getSupabaseStatus();
    res.json({
      ok: true,
      service: 'pipstine',
      supabase: supabaseStatus,
      timestamp: new Date().toISOString(),
    });
  });

  // Broker specifications registry
  app.get('/api/specs', (_req, res) => {
    res.json({
      specs: getAllSpecs(),
      timestamp: new Date().toISOString(),
    });
  });

  app.patch('/api/specs/:specId', (req, res) => {
    const parsed = SpecificationVerificationUpdateSchema.safeParse({
      ...req.body,
      specId: decodeURIComponent(req.params.specId),
    });

    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid specification verification payload.',
        details: parsed.error.issues,
      });
      return;
    }

    const updated = updateSpecVerification(parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Specification record not found.' });
      return;
    }

    res.json({ spec: updated });
  });

  // Currency conversion lookup (allowlisted delayed ECB feed via Frankfurter)
  app.get('/api/rates', async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : '';
    const to = typeof req.query.to === 'string' ? req.query.to : '';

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
  });

  // Calculation history persistence
  app.get('/api/calculations', async (_req, res) => {
    const data = await listCalculationRecords();
    res.json(data);
  });

  app.post('/api/calculations', async (req, res) => {
    const parsed = SaveCalculationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid calculation input payload.',
        details: parsed.error.issues,
      });
      return;
    }

    const { record, result } = await saveCalculationRecord(
      parsed.data.input,
      parsed.data.notes
    );
    res.status(201).json({ record, result });
  });

  app.delete('/api/calculations/:id', async (req, res) => {
    const ok = await deleteCalculationRecord(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Calculation record not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // Automated verification report endpoint
  app.get('/api/verification-report', async (_req, res) => {
    const report = runVerificationSuite(getAllSpecs());
    await persistVerificationReport(report);
    res.json(report);
  });

  // PostgreSQL / Supabase schema endpoint
  app.get('/api/schema', (_req, res) => {
    res.json({
      sql: loadSupabaseSchemaSql(),
      supabase: getSupabaseStatus(),
    });
  });

  // Vite dev middleware or static production serving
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
