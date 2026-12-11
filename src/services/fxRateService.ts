import { CurrencyRateRecord, RateFreshnessStatus } from '../domain/types.ts';
import Decimal from '../engine/decimal.ts';

const ALLOWLISTED_FX_HOSTS = new Set(['api.frankfurter.app']);

export const FX_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes fresh TTL for daily ECB reference feed
export const FX_STALE_FALLBACK_MAX_MS = 24 * 60 * 60 * 1000; // Max 24h stale fallback if upstream unreachable

export type FxRateFetchOutcome =
  | { ok: true; rate: CurrencyRateRecord; freshnessStatus: RateFreshnessStatus }
  | { ok: false; reason: string; freshnessStatus: 'unavailable' };

interface CacheEntry {
  record: CurrencyRateRecord;
  fetchedAtMs: number;
}

const fxRateCache = new Map<string, CacheEntry>();
const inFlightDirectRequests = new Map<string, Promise<FxRateFetchOutcome>>();
const inFlightCachedRequests = new Map<string, Promise<FxRateFetchOutcome>>();

export function clearFxRateCache(): void {
  fxRateCache.clear();
  inFlightDirectRequests.clear();
  inFlightCachedRequests.clear();
}

function buildIdentityRecord(currency: string): CurrencyRateRecord {
  return {
    fromCurrency: currency,
    toCurrency: currency,
    rate: '1',
    provider: 'Exact mathematical identity (1:1)',
    sourceMode: 'identity',
    timestamp: new Date().toISOString(),
    isStale: false,
    freshnessStatus: 'live',
  };
}

async function performUpstreamFetch(
  from: string,
  to: string
): Promise<FxRateFetchOutcome> {
  const targetUrl = new URL('https://api.frankfurter.app/latest');
  targetUrl.searchParams.set('from', from);
  targetUrl.searchParams.set('to', to);

  if (
    !ALLOWLISTED_FX_HOSTS.has(targetUrl.hostname) ||
    targetUrl.protocol !== 'https:'
  ) {
    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: 'Blocked FX provider host.',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(targetUrl.toString(), {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);

    if (!response.ok) {
      return {
        ok: false,
        freshnessStatus: 'unavailable',
        reason: `Delayed ECB reference feed does not publish ${from} → ${to} (HTTP ${response.status}). Enter a manual conversion rate.`,
      };
    }

    const data = (await response.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };

    const rawRate = data.rates?.[to];
    if (
      typeof rawRate !== 'number' ||
      !Number.isFinite(rawRate) ||
      rawRate <= 0
    ) {
      return {
        ok: false,
        freshnessStatus: 'unavailable',
        reason: `Pair ${from} → ${to} is unavailable in the delayed ECB reference feed. Enter a manual conversion rate.`,
      };
    }

    const providerDate =
      typeof data.date === 'string' && data.date.trim()
        ? data.date.trim()
        : 'latest';

    return {
      ok: true,
      freshnessStatus: 'delayed',
      rate: {
        fromCurrency: from,
        toCurrency: to,
        rate: new Decimal(rawRate).toString(),
        provider: `Delayed ECB Reference Rate via Frankfurter (date: ${providerDate} — not live)`,
        sourceMode: 'delayed_api',
        timestamp: new Date().toISOString(),
        isStale: false,
        freshnessStatus: 'delayed',
        providerDate,
      },
    };
  } catch {
    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: `Could not reach delayed ECB FX feed for ${from} → ${to}. Enter a manual conversion rate.`,
    };
  }
}

/**
 * Fetches delayed ECB reference FX rates from allowlisted api.frankfurter.app
 * with in-flight request deduplication (no cross-call stale cache).
 * Never presents delayed ECB rates as live exchange rates.
 */
export async function fetchDelayedFxRate(
  fromCurrency: string,
  toCurrency: string
): Promise<FxRateFetchOutcome> {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();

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
      rate: buildIdentityRecord(from),
    };
  }

  if (from === 'NGN' || to === 'NGN') {
    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: `Delayed ECB feed does not publish ${from} → ${to}. Enter a manual conversion rate (labeled as a user-provided estimate).`,
    };
  }

  const key = `${from}->${to}`;
  const existingInFlight = inFlightDirectRequests.get(key);
  if (existingInFlight) {
    return existingInFlight;
  }

  const promise = performUpstreamFetch(from, to).finally(() => {
    inFlightDirectRequests.delete(key);
  });
  inFlightDirectRequests.set(key, promise);
  return promise;
}

/**
 * Server- and session-optimized delayed ECB FX lookup with TTL caching,
 * concurrent request deduplication, and explicit stale-fallback tracking.
 */
export async function getDelayedFxRateCached(
  fromCurrency: string,
  toCurrency: string,
  options?: {
    forceRefresh?: boolean;
    ttlMs?: number;
    staleMaxMs?: number;
    nowMs?: number;
  }
): Promise<FxRateFetchOutcome> {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();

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
      rate: buildIdentityRecord(from),
    };
  }

  if (from === 'NGN' || to === 'NGN') {
    return {
      ok: false,
      freshnessStatus: 'unavailable',
      reason: `Delayed ECB feed does not publish ${from} → ${to}. Enter a manual conversion rate (labeled as a user-provided estimate).`,
    };
  }

  const key = `${from}->${to}`;
  const ttlMs = options?.ttlMs ?? FX_CACHE_TTL_MS;
  const staleMaxMs = options?.staleMaxMs ?? FX_STALE_FALLBACK_MAX_MS;
  const nowMs = options?.nowMs ?? Date.now();
  const cached = fxRateCache.get(key);

  if (!options?.forceRefresh && cached && nowMs - cached.fetchedAtMs <= ttlMs) {
    return {
      ok: true,
      freshnessStatus: 'cached',
      rate: {
        ...cached.record,
        isStale: false,
        freshnessStatus: 'cached',
        provider: `Cached Delayed ECB Reference Rate via Frankfurter (date: ${cached.record.providerDate ?? 'latest'} — not live)`,
      },
    };
  }

  if (!options?.forceRefresh) {
    const existingInFlight = inFlightCachedRequests.get(key);
    if (existingInFlight) {
      return existingInFlight;
    }
  }

  const promise = (async (): Promise<FxRateFetchOutcome> => {
    const outcome = await performUpstreamFetch(from, to);
    if (outcome.ok) {
      fxRateCache.set(key, {
        record: outcome.rate,
        fetchedAtMs: options?.nowMs ?? Date.now(),
      });
      return outcome;
    }

    // If upstream is unavailable but a previously fetched record is within max stale window,
    // return it explicitly tagged as stale fallback instead of fabricating anything.
    if (cached && nowMs - cached.fetchedAtMs <= staleMaxMs) {
      return {
        ok: true,
        freshnessStatus: 'stale',
        rate: {
          ...cached.record,
          isStale: true,
          freshnessStatus: 'stale',
          provider: `Stale Cached ECB Reference Rate (date: ${cached.record.providerDate ?? 'latest'} — upstream unreachable)`,
        },
      };
    }

    return outcome;
  })().finally(() => {
    inFlightCachedRequests.delete(key);
  });

  inFlightCachedRequests.set(key, promise);
  return promise;
}
