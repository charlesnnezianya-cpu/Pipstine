import { CurrencyRateRecord } from '../domain/types.ts';
import Decimal from '../engine/decimal.ts';

const ALLOWLISTED_FX_HOSTS = new Set(['api.frankfurter.app']);

/**
 * Fetches delayed ECB reference FX rates from allowlisted api.frankfurter.app.
 * Never presents delayed ECB rates as live exchange rates.
 * Returns an explicit reason for unsupported currencies (such as NGN).
 */
export async function fetchDelayedFxRate(
  fromCurrency: string,
  toCurrency: string
): Promise<
  | { ok: true; rate: CurrencyRateRecord }
  | { ok: false; reason: string }
> {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();

  if (!/^[A-Z]{3,5}$/.test(from) || !/^[A-Z]{3,5}$/.test(to)) {
    return { ok: false, reason: 'Invalid currency code format.' };
  }

  if (from === to) {
    return {
      ok: true,
      rate: {
        fromCurrency: from,
        toCurrency: to,
        rate: '1',
        provider: 'Exact mathematical identity (1:1)',
        sourceMode: 'identity',
        timestamp: new Date().toISOString(),
      },
    };
  }

  if (from === 'NGN' || to === 'NGN') {
    return {
      ok: false,
      reason: `Delayed ECB feed does not publish ${from} → ${to}. Enter a manual conversion rate (labeled as a user-provided estimate).`,
    };
  }

  const targetUrl = new URL('https://api.frankfurter.app/latest');
  targetUrl.searchParams.set('from', from);
  targetUrl.searchParams.set('to', to);

  if (
    !ALLOWLISTED_FX_HOSTS.has(targetUrl.hostname) ||
    targetUrl.protocol !== 'https:'
  ) {
    return { ok: false, reason: 'Blocked FX provider host.' };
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
        reason: `Delayed ECB reference feed does not publish ${from} → ${to} (HTTP ${response.status}). Enter a manual conversion rate.`,
      };
    }

    const data = (await response.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };

    const rawRate = data.rates?.[to];
    if (typeof rawRate !== 'number' || !Number.isFinite(rawRate) || rawRate <= 0) {
      return {
        ok: false,
        reason: `Pair ${from} → ${to} is unavailable in the delayed ECB reference feed. Enter a manual conversion rate.`,
      };
    }

    return {
      ok: true,
      rate: {
        fromCurrency: from,
        toCurrency: to,
        rate: new Decimal(rawRate).toString(),
        provider: `Delayed ECB Reference Rate via Frankfurter (date: ${data.date ?? 'latest'} — not live)`,
        sourceMode: 'delayed_api',
        timestamp: new Date().toISOString(),
      },
    };
  } catch {
    return {
      ok: false,
      reason: `Could not reach delayed ECB FX feed for ${from} → ${to}. Enter a manual conversion rate.`,
    };
  }
}
