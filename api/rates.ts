import { getMarketFxRate } from '../src/services/marketDataService.ts';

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
    const from = readParam(req.query?.from);
    const to = readParam(req.query?.to);
    const refreshRaw = readParam(req.query?.refresh);
    const forceRefresh = refreshRaw === '1' || refreshRaw === 'true';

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
      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }

    res.status(200).json({
      rate: outcome.rate,
      freshnessStatus: outcome.freshnessStatus,
    });
  } catch {
    res.status(502).json({
      error: 'Unable to retrieve FX market rate right now. Enter a manual conversion rate.',
      freshnessStatus: 'unavailable',
    });
  }
}
