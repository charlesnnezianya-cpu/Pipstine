import { getInstrumentMarketQuote } from '../src/services/marketDataService.ts';

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

function readParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return (val[0] ?? '').trim();
  return typeof val === 'string' ? val.trim() : '';
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  try {
    const instrument = readParam(req.query?.instrument);
    const refreshRaw = readParam(req.query?.refresh);
    const forceRefresh = refreshRaw === '1' || refreshRaw === 'true';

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
      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }

    res.status(200).json({
      quote: outcome.quote,
      freshnessStatus: outcome.freshnessStatus,
    });
  } catch {
    res.status(502).json({
      error: 'Unable to retrieve current market quote right now. Enter entry price manually.',
      freshnessStatus: 'unavailable',
    });
  }
}
