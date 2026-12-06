import Decimal from 'decimal.js';
import { CurrencyRateRecord } from '../domain/types.ts';

const DEFAULT_STALE_RATE_HOURS = 24;

export function isRateTimestampStale(
  rateTimestamp: string,
  nowIso: string,
  maxAgeHours = DEFAULT_STALE_RATE_HOURS
): boolean {
  const t = Date.parse(rateTimestamp);
  const now = Date.parse(nowIso);
  if (Number.isNaN(t) || Number.isNaN(now)) return false;
  return now - t > maxAgeHours * 60 * 60 * 1000;
}

export interface ResolveConversionParams {
  fromCurrency: string;
  toCurrency: string;
  instrumentBaseCurrency?: string;
  instrumentQuoteCurrency?: string;
  entryPrice?: string;
  suppliedRate?: CurrencyRateRecord | null;
  crossLegs?: CurrencyRateRecord[];
  nowIso: string;
}

export interface ConversionResolution {
  resolved: CurrencyRateRecord | null;
  missingPair: { fromCurrency: string; toCurrency: string } | null;
}

function matchDirectOrInverse(
  record: CurrencyRateRecord,
  from: string,
  to: string,
  nowIso: string
): CurrencyRateRecord | null {
  const rFrom = record.fromCurrency.trim().toUpperCase();
  const rTo = record.toCurrency.trim().toUpperCase();
  const trimmedRate = record.rate.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmedRate) || Number(trimmedRate) <= 0) {
    return null;
  }
  const stale =
    record.sourceMode !== 'identity' &&
    record.sourceMode !== 'derived_from_entry' &&
    isRateTimestampStale(record.timestamp, nowIso);

  if (rFrom === from && rTo === to) {
    return { ...record, rate: trimmedRate, isStale: stale };
  }

  if (rFrom === to && rTo === from && new Decimal(trimmedRate).gt(0)) {
    return {
      fromCurrency: from,
      toCurrency: to,
      rate: new Decimal(1).div(trimmedRate).toString(),
      provider: `Inverse of ${rFrom}/${rTo} (${record.provider})`,
      sourceMode: record.sourceMode,
      timestamp: record.timestamp,
      isStale: stale,
    };
  }

  return null;
}

/**
 * Dedicated multi-path currency conversion engine:
 * 1. Direct identity (A -> A = 1)
 * 2. Explicit supplied direct or inverse rate (A -> B or 1 / (B -> A))
 * 3. Mathematical derivation from entry price when converting Instrument Quote -> Base (e.g. USD/JPY -> JPY to USD = 1 / entry)
 * 4. Two-leg cross-currency path (e.g. GBP -> USD + USD -> NGN = GBP -> NGN)
 */
export function resolveConversionRate(
  params: ResolveConversionParams
): ConversionResolution {
  const from = params.fromCurrency.toUpperCase();
  const to = params.toCurrency.toUpperCase();

  // 1. Exact identity
  if (from === to) {
    return {
      resolved: {
        fromCurrency: from,
        toCurrency: to,
        rate: '1',
        provider: 'Exact mathematical identity (1:1)',
        sourceMode: 'identity',
        timestamp: params.nowIso,
        isStale: false,
      },
      missingPair: null,
    };
  }

  // 2. Direct or inverse supplied rate
  if (params.suppliedRate) {
    const matched = matchDirectOrInverse(
      params.suppliedRate,
      from,
      to,
      params.nowIso
    );
    if (matched) {
      return { resolved: matched, missingPair: null };
    }
  }

  // 3. Cross-currency conversion path via two supplied legs (e.g. [A -> M, M -> B])
  const legs = (params.crossLegs ?? []).filter(
    (leg): leg is CurrencyRateRecord =>
      Boolean(
        leg &&
          leg.fromCurrency &&
          leg.toCurrency &&
          leg.rate &&
          /^\d+(\.\d+)?$/.test(leg.rate.trim()) &&
          Number(leg.rate.trim()) > 0
      )
  );
  if (legs.length >= 2) {
    for (const first of legs) {
      const f1 = first.fromCurrency.trim().toUpperCase();
      const t1 = first.toCurrency.trim().toUpperCase();
      const firstRate = first.rate.trim();
      let leg1Rate: Decimal | null = null;
      let mid: string | null = null;

      if (f1 === from) {
        leg1Rate = new Decimal(firstRate);
        mid = t1;
      } else if (t1 === from && new Decimal(firstRate).gt(0)) {
        leg1Rate = new Decimal(1).div(firstRate);
        mid = f1;
      }

      if (!leg1Rate || !mid) continue;

      for (const second of legs) {
        if (second === first) continue;
        const matchedSecond = matchDirectOrInverse(
          { ...second, rate: second.rate.trim() },
          mid,
          to,
          params.nowIso
        );
        if (matchedSecond) {
          const combined = leg1Rate.mul(new Decimal(matchedSecond.rate));
          const oldestTimestamp =
            Date.parse(first.timestamp) <= Date.parse(matchedSecond.timestamp)
              ? first.timestamp
              : matchedSecond.timestamp;
          const anyStale =
            isRateTimestampStale(first.timestamp, params.nowIso) ||
            Boolean(matchedSecond.isStale);

          return {
            resolved: {
              fromCurrency: from,
              toCurrency: to,
              rate: combined.toString(),
              provider: `Cross-path (${from}→${mid}: ${first.provider}; ${mid}→${to}: ${matchedSecond.provider})`,
              sourceMode: 'cross_path',
              timestamp: oldestTimestamp,
              path: [from, mid, to],
              isStale: anyStale,
            },
            missingPair: null,
          };
        }
      }
    }
  }

  // 4. Exact derivation from entry price when converting Quote -> Base (fallback if no explicit rate/cross legs supplied)
  const trimmedEntry = params.entryPrice?.trim();
  if (
    params.instrumentBaseCurrency &&
    params.instrumentQuoteCurrency &&
    trimmedEntry &&
    /^\d+(\.\d+)?$/.test(trimmedEntry) &&
    new Decimal(trimmedEntry).gt(0)
  ) {
    const instBase = params.instrumentBaseCurrency.toUpperCase();
    const instQuote = params.instrumentQuoteCurrency.toUpperCase();

    if (from === instQuote && to === instBase) {
      return {
        resolved: {
          fromCurrency: from,
          toCurrency: to,
          rate: new Decimal(1).div(trimmedEntry).toString(),
          provider: `Derived from ${instBase}/${instQuote} entry price (1 / ${trimmedEntry})`,
          sourceMode: 'derived_from_entry',
          timestamp: params.nowIso,
          isStale: false,
        },
        missingPair: null,
      };
    }
  }

  return {
    resolved: null,
    missingPair: { fromCurrency: from, toCurrency: to },
  };
}

export function getRequiredConversionPair(params: {
  profitCurrency: string;
  accountCurrency: string;
  instrumentBaseCurrency: string;
  instrumentQuoteCurrency: string;
  entryPrice?: string;
}): { fromCurrency: string; toCurrency: string } | null {
  const res = resolveConversionRate({
    fromCurrency: params.profitCurrency,
    toCurrency: params.accountCurrency,
    instrumentBaseCurrency: params.instrumentBaseCurrency,
    instrumentQuoteCurrency: params.instrumentQuoteCurrency,
    entryPrice: params.entryPrice,
    suppliedRate: null,
    crossLegs: [],
    nowIso: '',
  });
  return res.missingPair;
}
