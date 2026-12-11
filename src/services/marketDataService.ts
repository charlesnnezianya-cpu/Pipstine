import {
  CurrencyRateRecord,
  MarketPriceRecord,
  PriceSourceMode,
  RateFreshnessStatus,
} from '../domain/types.ts';
import Decimal from '../engine/decimal.ts';
import { getInstrumentById } from '../registry/instruments.ts';

const ALLOWLISTED_MARKET_HOSTS = new Set([
  'query1.finance.yahoo.com',
  'open.er-api.com',
  'api.frankfurter.app',
  'api.gold-api.com',
]);

export const MARKET_CACHE_TTL_MS = 60 * 1000; // 60 seconds fresh cache for live/intraday quotes
export const MARKET_STALE_FALLBACK_MAX_MS = 24 * 60 * 60 * 1000; // 24h max stale fallback window
export const LIVE_MAX_AGE_MS = 5 * 60 * 1000; // <= 5 min treated as live
export const INTRADAY_DELAYED_MAX_MS = 60 * 60 * 1000; // 5m..60m delayed; > 60m stale
export const DAILY_REF_MAX_AGE_MS = 26 * 60 * 60 * 1000; // <= 26h delayed; > 26h stale

export type MarketFxOutcome =
  | { ok: true; rate: CurrencyRateRecord; freshnessStatus: RateFreshnessStatus }
  | { ok: false; reason: string; freshnessStatus: 'unavailable' };

export type MarketQuoteOutcome =
  | { ok: true; quote: MarketPriceRecord; freshnessStatus: RateFreshnessStatus }
  | { ok: false; reason: string; freshnessStatus: 'unavailable' };

interface CachedRateEntry {
  record: CurrencyRateRecord;
  fetchedAtMs: number;
}

interface CachedQuoteEntry {
  record: MarketPriceRecord;
  fetchedAtMs: number;
}

const fxCache = new Map<string, CachedRateEntry>();
const quoteCache = new Map<string, CachedQuoteEntry>();
const inFlightRates = new Map<string, Promise<MarketFxOutcome>>();
const inFlightQuotes = new Map<string, Promise<MarketQuoteOutcome>>();

export function clearMarketDataCache(): void {
  fxCache.clear();
  quoteCache.clear();
  inFlightRates.clear();
  inFlightQuotes.clear();
}

export function classifyFreshnessFromAge(
  timestampIso: string,
  nowMs: number,
  kind: 'intraday' | 'daily_ref'
): { freshnessStatus: RateFreshnessStatus; isStale: boolean } {
  const parsedMs = Date.parse(timestampIso);
  if (Number.isNaN(parsedMs)) {
    return { freshnessStatus: 'stale', isStale: true };
  }
  const ageMs = Math.max(0, nowMs - parsedMs);

  if (kind === 'intraday') {
    if (ageMs <= LIVE_MAX_AGE_MS) {
      return { freshnessStatus: 'live', isStale: false };
    }
    if (ageMs <= INTRADAY_DELAYED_MAX_MS) {
      return { freshnessStatus: 'delayed', isStale: false };
    }
    return { freshnessStatus: 'stale', isStale: true };
  }

  // daily_ref (ECB / Open ExchangeRate-API)
  if (ageMs <= DAILY_REF_MAX_AGE_MS) {
    return { freshnessStatus: 'delayed', isStale: false };
  }
  return { freshnessStatus: 'stale', isStale: true };
}

async function fetchJsonAllowlisted(
  rawUrl: string,
  timeoutMs = 4500
): Promise<{ ok: true; data: unknown } | { ok: false; status?: number }> {
  const url = new URL(rawUrl);
  if (url.protocol !== 'https:' || !ALLOWLISTED_MARKET_HOSTS.has(url.hostname)) {
    return { ok: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Pipstine/1.0',
      },
    });
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const data = await res.json();
    return { ok: true, data };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

interface YahooQuoteResult {
  price: number;
  timestampIso: string;
  currency: string;
  exchange: string;
  symbol: string;
}

async function fetchYahooChartQuote(
  symbol: string,
  expectedCurrency?: string
): Promise<YahooQuoteResult | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=1m&range=1d`;
  const res = await fetchJsonAllowlisted(url);
  if (!res.ok || !res.data || typeof res.data !== 'object') return null;

  const meta = (
    res.data as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: unknown;
            regularMarketTime?: unknown;
            currency?: unknown;
            exchangeName?: unknown;
            symbol?: unknown;
          };
        }>;
      };
    }
  )?.chart?.result?.[0]?.meta;

  if (!meta) return null;
  const price = meta.regularMarketPrice;
  const marketTime = meta.regularMarketTime;
  const currency =
    typeof meta.currency === 'string' ? meta.currency.trim().toUpperCase() : '';
  const exchange =
    typeof meta.exchangeName === 'string' ? meta.exchangeName.trim() : 'Market';

  if (
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price <= 0 ||
    typeof marketTime !== 'number' ||
    !Number.isFinite(marketTime) ||
    marketTime <= 0
  ) {
    return null;
  }

  if (
    expectedCurrency &&
    currency &&
    currency !== expectedCurrency.trim().toUpperCase()
  ) {
    return null;
  }

  return {
    price,
    timestampIso: new Date(marketTime * 1000).toISOString(),
    currency,
    exchange,
    symbol: typeof meta.symbol === 'string' ? meta.symbol : symbol,
  };
}

async function fetchYahooFxRate(
  from: string,
  to: string,
  nowMs: number
): Promise<MarketFxOutcome | null> {
  // 1. Direct symbol e.g. EURUSD=X or USDNGN=X
  const directSym = `${from}${to}=X`;
  const direct = await fetchYahooChartQuote(directSym, to);
  if (direct) {
    const { freshnessStatus, isStale } = classifyFreshnessFromAge(
      direct.timestampIso,
      nowMs,
      'intraday'
    );
    return {
      ok: true,
      freshnessStatus,
      rate: {
        fromCurrency: from,
        toCurrency: to,
        rate: new Decimal(direct.price).toString(),
        provider: `Yahoo Finance FX (${directSym})`,
        sourceMode: freshnessStatus === 'live' ? 'live_api' : 'delayed_api',
        timestamp: direct.timestampIso,
        isStale,
        freshnessStatus,
        providerDate: direct.timestampIso.slice(0, 10),
      },
    };
  }

  // 2. Inverse symbol e.g. GBPUSD=X inverted for USD -> GBP if needed
  const inverseSym = `${to}${from}=X`;
  const inverse = await fetchYahooChartQuote(inverseSym, from);
  if (inverse) {
    const { freshnessStatus, isStale } = classifyFreshnessFromAge(
      inverse.timestampIso,
      nowMs,
      'intraday'
    );
    const invertedRate = new Decimal(1)
      .div(new Decimal(inverse.price))
      .toDecimalPlaces(8, Decimal.ROUND_HALF_UP)
      .toString();
    return {
      ok: true,
      freshnessStatus,
      rate: {
        fromCurrency: from,
        toCurrency: to,
        rate: invertedRate,
        provider: `Yahoo Finance FX (inverse ${inverseSym})`,
        sourceMode: freshnessStatus === 'live' ? 'live_api' : 'delayed_api',
        timestamp: inverse.timestampIso,
        isStale,
        freshnessStatus,
        providerDate: inverse.timestampIso.slice(0, 10),
      },
    };
  }

  return null;
}

async function fetchOpenExchangeRate(
  from: string,
  to: string,
  nowMs: number
): Promise<MarketFxOutcome | null> {
  const url = `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`;
  const res = await fetchJsonAllowlisted(url);
  if (!res.ok || !res.data || typeof res.data !== 'object') return null;

  const payload = res.data as {
    result?: unknown;
    time_last_update_unix?: unknown;
    rates?: Record<string, unknown>;
  };

  if (payload.result !== 'success') return null;
  const rawRate = payload.rates?.[to];
  const updateUnix = payload.time_last_update_unix;
  if (
    typeof rawRate !== 'number' ||
    !Number.isFinite(rawRate) ||
    rawRate <= 0 ||
    typeof updateUnix !== 'number' ||
    !Number.isFinite(updateUnix) ||
    updateUnix <= 0
  ) {
    return null;
  }

  const timestampIso = new Date(updateUnix * 1000).toISOString();
  const { freshnessStatus, isStale } = classifyFreshnessFromAge(
    timestampIso,
    nowMs,
    'daily_ref'
  );

  return {
    ok: true,
    freshnessStatus,
    rate: {
      fromCurrency: from,
      toCurrency: to,
      rate: new Decimal(rawRate).toString(),
      provider: `ExchangeRate-API Open Reference (${timestampIso.slice(0, 10)})`,
      sourceMode: 'delayed_api',
      timestamp: timestampIso,
      isStale,
      freshnessStatus,
      providerDate: timestampIso.slice(0, 10),
    },
  };
}

async function fetchFrankfurterRate(
  from: string,
  to: string,
  nowMs: number
): Promise<MarketFxOutcome | null> {
  if (from === 'NGN' || to === 'NGN') return null;
  const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(
    from
  )}&to=${encodeURIComponent(to)}`;
  const res = await fetchJsonAllowlisted(url);
  if (!res.ok || !res.data || typeof res.data !== 'object') return null;

  const payload = res.data as {
    date?: unknown;
    rates?: Record<string, unknown>;
  };

  const rawRate = payload.rates?.[to];
  if (typeof rawRate !== 'number' || !Number.isFinite(rawRate) || rawRate <= 0) {
    return null;
  }

  const providerDate =
    typeof payload.date === 'string' && payload.date.trim()
      ? payload.date.trim()
      : new Date(nowMs).toISOString().slice(0, 10);
  // ECB reference publishes around 16:00 CET; allow up to ~72h on weekends before flagging stale
  const refIso = `${providerDate}T15:00:00.000Z`;
  const refMs = Date.parse(refIso);
  const ageMs = Number.isNaN(refMs) ? 0 : Math.max(0, nowMs - refMs);
  const isStale = ageMs > 72 * 60 * 60 * 1000;
  const freshnessStatus: RateFreshnessStatus = isStale ? 'stale' : 'delayed';

  return {
    ok: true,
    freshnessStatus,
    rate: {
      fromCurrency: from,
      toCurrency: to,
      rate: new Decimal(rawRate).toString(),
      provider: `Delayed ECB Reference Rate via Frankfurter (${providerDate})`,
      sourceMode: 'delayed_api',
      timestamp: refIso,
      isStale,
      freshnessStatus,
      providerDate,
    },
  };
}

/**
 * Multi-source keyless FX conversion & pair rate retrieval:
 * 1. Identity (1:1)
 * 2. Live/intraday Yahoo Finance FX (direct or inverse)
 * 3. ExchangeRate-API Open Access (covers 160+ currencies including NGN)
 * 4. Frankfurter ECB Reference fallback
 * 5. Explicit stale fallback if within 24h on total upstream failure; otherwise unavailable
 */
export async function getMarketFxRate(
  fromCurrency: string,
  toCurrency: string,
  options?: {
    forceRefresh?: boolean;
    ttlMs?: number;
    staleMaxMs?: number;
    nowMs?: number;
  }
): Promise<MarketFxOutcome> {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();
  const nowMs = options?.nowMs ?? Date.now();

  if (!/^[A-Z]{3,5}$/.test(from) || !/^[A-Z]{3,5}$/.test(to)) {
    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: 'Invalid currency code format.',
    };
  }

  if (from === to) {
    return {
      ok: true,
      freshnessStatus: 'live',
      rate: {
        fromCurrency: from,
        toCurrency: to,
        rate: '1',
        provider: 'Exact mathematical identity (1:1)',
        sourceMode: 'identity',
        timestamp: new Date(nowMs).toISOString(),
        isStale: false,
        freshnessStatus: 'live',
      },
    };
  }

  const key = `${from}->${to}`;
  const ttlMs = options?.ttlMs ?? MARKET_CACHE_TTL_MS;
  const staleMaxMs = options?.staleMaxMs ?? MARKET_STALE_FALLBACK_MAX_MS;
  const cached = fxCache.get(key);

  if (!options?.forceRefresh && cached && nowMs - cached.fetchedAtMs <= ttlMs) {
    const status: RateFreshnessStatus = cached.record.isStale
      ? 'stale'
      : 'cached';
    return {
      ok: true,
      freshnessStatus: status,
      rate: {
        ...cached.record,
        freshnessStatus: status,
      },
    };
  }

  if (!options?.forceRefresh) {
    const existing = inFlightRates.get(key);
    if (existing) return existing;
  }

  const promise = (async (): Promise<MarketFxOutcome> => {
    const outcome =
      (await fetchYahooFxRate(from, to, nowMs)) ??
      (await fetchOpenExchangeRate(from, to, nowMs)) ??
      (await fetchFrankfurterRate(from, to, nowMs));

    if (outcome && outcome.ok) {
      fxCache.set(key, {
        record: outcome.rate,
        fetchedAtMs: options?.nowMs ?? Date.now(),
      });
      return outcome;
    }

    if (cached && nowMs - cached.fetchedAtMs <= staleMaxMs) {
      return {
        ok: true,
        freshnessStatus: 'stale',
        rate: {
          ...cached.record,
          isStale: true,
          freshnessStatus: 'stale',
          provider: `${cached.record.provider} (stale fallback — live feed unreachable)`,
        },
      };
    }

    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: `No verified market rate is currently available for ${from} → ${to}. Enter a manual conversion rate.`,
    };
  })().finally(() => {
    inFlightRates.delete(key);
  });

  inFlightRates.set(key, promise);
  return promise;
}

const METAL_SPOT_ENDPOINTS: Record<
  string,
  { symbol: string; fallbackYahooFutures: string }
> = {
  'XAU/USD': { symbol: 'XAU', fallbackYahooFutures: 'GC=F' },
  'XAG/USD': { symbol: 'XAG', fallbackYahooFutures: 'SI=F' },
  'XPT/USD': { symbol: 'XPT', fallbackYahooFutures: 'PL=F' },
};

const NON_FX_YAHOO_SYMBOLS: Record<
  string,
  { symbol: string; expectedCurrency: string; label: string }
> = {
  US30: { symbol: '^DJI', expectedCurrency: 'USD', label: 'Dow Jones Industrial Average' },
  US500: { symbol: '^GSPC', expectedCurrency: 'USD', label: 'S&P 500 Index' },
  NAS100: { symbol: '^NDX', expectedCurrency: 'USD', label: 'Nasdaq 100 Index' },
  GER40: { symbol: '^GDAXI', expectedCurrency: 'EUR', label: 'DAX 40 Index' },
  UK100: { symbol: '^FTSE', expectedCurrency: 'GBP', label: 'FTSE 100 Index' },
  WTI: { symbol: 'CL=F', expectedCurrency: 'USD', label: 'NYMEX WTI Crude Futures' },
  BRENT: { symbol: 'BZ=F', expectedCurrency: 'USD', label: 'ICE Brent Crude Futures' },
  NATGAS: { symbol: 'NG=F', expectedCurrency: 'USD', label: 'NYMEX Natural Gas Futures' },
  COPPER: { symbol: 'HG=F', expectedCurrency: 'USD', label: 'COMEX High Grade Copper Futures' },
};

function freshnessToPriceSourceMode(status: RateFreshnessStatus): PriceSourceMode {
  return status === 'live' ? 'live' : 'delayed';
}

function formatQuotePrice(raw: number | string, precision: number): string {
  const dec = new Decimal(raw);
  return dec.toFixed(precision);
}

async function fetchSpotMetalQuote(
  instrumentId: string,
  pricePrecision: number,
  nowMs: number
): Promise<MarketQuoteOutcome | null> {
  const cfg = METAL_SPOT_ENDPOINTS[instrumentId];
  if (!cfg) return null;

  const res = await fetchJsonAllowlisted(
    `https://api.gold-api.com/price/${encodeURIComponent(cfg.symbol)}`
  );
  if (res.ok && res.data && typeof res.data === 'object') {
    const payload = res.data as {
      price?: unknown;
      updatedAt?: unknown;
      currency?: unknown;
    };
    if (
      typeof payload.price === 'number' &&
      Number.isFinite(payload.price) &&
      payload.price > 0 &&
      typeof payload.updatedAt === 'string' &&
      !Number.isNaN(Date.parse(payload.updatedAt))
    ) {
      const { freshnessStatus, isStale } = classifyFreshnessFromAge(
        payload.updatedAt,
        nowMs,
        'intraday'
      );
      return {
        ok: true,
        freshnessStatus,
        quote: {
          instrumentId,
          price: formatQuotePrice(payload.price, pricePrecision),
          provider: `Gold-API Spot ${instrumentId}`,
          sourceMode: freshnessToPriceSourceMode(freshnessStatus),
          retrievedAt: new Date(Date.parse(payload.updatedAt)).toISOString(),
          isStale,
          freshnessStatus,
          marketSymbol: cfg.symbol,
        },
      };
    }
  }

  // Fallback to COMEX/NYMEX benchmark futures ONLY when explicitly labeled delayed/benchmark
  const yahooFut = await fetchYahooChartQuote(cfg.fallbackYahooFutures, 'USD');
  if (yahooFut) {
    const { freshnessStatus, isStale } = classifyFreshnessFromAge(
      yahooFut.timestampIso,
      nowMs,
      'intraday'
    );
    const effectiveStatus: RateFreshnessStatus =
      freshnessStatus === 'stale' ? 'stale' : 'delayed';
    return {
      ok: true,
      freshnessStatus: effectiveStatus,
      quote: {
        instrumentId,
        price: formatQuotePrice(yahooFut.price, pricePrecision),
        provider: `Yahoo Finance Futures Benchmark (${cfg.fallbackYahooFutures} — verify spot CFD spread)`,
        sourceMode: 'delayed',
        retrievedAt: yahooFut.timestampIso,
        isStale,
        freshnessStatus: effectiveStatus,
        marketSymbol: cfg.fallbackYahooFutures,
      },
    };
  }

  return null;
}

/**
 * Retrieves current market entry quote for any supported instrument with strict validation,
 * exact source attribution, timestamp tracking, and freshness classification.
 */
export async function getInstrumentMarketQuote(
  instrumentId: string,
  options?: {
    forceRefresh?: boolean;
    ttlMs?: number;
    staleMaxMs?: number;
    nowMs?: number;
  }
): Promise<MarketQuoteOutcome> {
  const inst = getInstrumentById(instrumentId);
  if (!inst) {
    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: `Instrument "${instrumentId}" is not registered.`,
    };
  }

  if (inst.id === 'COFFEE') {
    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason:
        'Coffee quote units vary 100x across brokers (cents/lb vs $/lb). Enter your broker entry price manually.',
    };
  }

  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? MARKET_CACHE_TTL_MS;
  const staleMaxMs = options?.staleMaxMs ?? MARKET_STALE_FALLBACK_MAX_MS;
  const key = inst.id;
  const cached = quoteCache.get(key);

  if (!options?.forceRefresh && cached && nowMs - cached.fetchedAtMs <= ttlMs) {
    const status: RateFreshnessStatus = cached.record.isStale
      ? 'stale'
      : 'cached';
    return {
      ok: true,
      freshnessStatus: status,
      quote: {
        ...cached.record,
        freshnessStatus: status,
      },
    };
  }

  if (!options?.forceRefresh) {
    const existing = inFlightQuotes.get(key);
    if (existing) return existing;
  }

  const promise = (async (): Promise<MarketQuoteOutcome> => {
    let outcome: MarketQuoteOutcome | null = null;

    if (inst.category === 'forex') {
      const fx = await getMarketFxRate(inst.baseCurrency, inst.quoteCurrency, options);
      if (fx.ok) {
        const effectiveStatus: RateFreshnessStatus =
          fx.freshnessStatus === 'cached' && !fx.rate.isStale
            ? 'cached'
            : fx.freshnessStatus;
        outcome = {
          ok: true,
          freshnessStatus: effectiveStatus,
          quote: {
            instrumentId: inst.id,
            price: formatQuotePrice(fx.rate.rate, inst.priceDecimals),
            provider: fx.rate.provider,
            sourceMode: freshnessToPriceSourceMode(effectiveStatus),
            retrievedAt: fx.rate.timestamp,
            isStale: Boolean(fx.rate.isStale),
            freshnessStatus: effectiveStatus,
            marketSymbol: `${inst.baseCurrency}${inst.quoteCurrency}=X`,
          },
        };
      }
    } else if (METAL_SPOT_ENDPOINTS[inst.id]) {
      outcome = await fetchSpotMetalQuote(inst.id, inst.priceDecimals, nowMs);
    } else if (NON_FX_YAHOO_SYMBOLS[inst.id]) {
      const cfg = NON_FX_YAHOO_SYMBOLS[inst.id];
      const yahoo = await fetchYahooChartQuote(cfg.symbol, cfg.expectedCurrency);
      if (yahoo) {
        const { freshnessStatus, isStale } = classifyFreshnessFromAge(
          yahoo.timestampIso,
          nowMs,
          'intraday'
        );
        outcome = {
          ok: true,
          freshnessStatus,
          quote: {
            instrumentId: inst.id,
            price: formatQuotePrice(yahoo.price, inst.priceDecimals),
            provider: `Yahoo Finance (${cfg.label} · ${cfg.symbol})`,
            sourceMode: freshnessToPriceSourceMode(freshnessStatus),
            retrievedAt: yahoo.timestampIso,
            isStale,
            freshnessStatus,
            marketSymbol: cfg.symbol,
          },
        };
      }
    }

    if (outcome && outcome.ok) {
      quoteCache.set(key, {
        record: outcome.quote,
        fetchedAtMs: options?.nowMs ?? Date.now(),
      });
      return outcome;
    }

    if (cached && nowMs - cached.fetchedAtMs <= staleMaxMs) {
      return {
        ok: true,
        freshnessStatus: 'stale',
        quote: {
          ...cached.record,
          isStale: true,
          freshnessStatus: 'stale',
          sourceMode: 'delayed',
          provider: `${cached.record.provider} (stale fallback — live feed unreachable)`,
        },
      };
    }

    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: `Current market quote for ${inst.id} is unavailable right now. Enter entry price manually.`,
    };
  })().finally(() => {
    inFlightQuotes.delete(key);
  });

  inFlightQuotes.set(key, promise);
  return promise;
}
