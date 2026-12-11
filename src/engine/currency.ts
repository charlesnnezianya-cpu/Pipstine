import Decimal, { parsePositiveDecimal } from './decimal.ts';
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
  const parsedRate = parsePositiveDecimal(record.rate);
  if (!parsedRate) {
    return null;
  }
  const stale =
    record.sourceMode !== 'identity' &&
    record.sourceMode !== 'derived_from_entry' &&
    (Boolean(record.isStale) || isRateTimestampStale(record.timestamp, nowIso));

  if (rFrom === from && rTo === to) {
    return {
      ...record,
      rate: record.rate.trim(),
      isStale: stale,
      freshnessStatus: stale ? 'stale' : record.freshnessStatus,
    };
  }

  if (rFrom === to && rTo === from) {
    return {
      fromCurrency: from,
      toCurrency: to,
      rate: new Decimal(1).div(parsedRate).toString(),
      provider: `Inverse of ${rFrom}/${rTo} (${record.provider})`,
      sourceMode: record.sourceMode,
      timestamp: record.timestamp,
      isStale: stale,
      freshnessStatus: stale ? 'stale' : record.freshnessStatus,
      providerDate: record.providerDate,
    };
  }

  return null;
}

/**
 * Dedicated multi-path currency conversion engine:
 * 1. Direct identity (A -> A = 1)
 * 2. Explicit supplied direct or inverse rate (A -> B or 1 / (B -> A))
 * 3. Two-leg cross-currency path (e.g. GBP -> USD + USD -> NGN = GBP -> NGN)
 * 4. Mathematical derivation from entry price when converting Instrument Quote -> Base (e.g. USD/JPY -> JPY to USD = 1 / entry)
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
          parsePositiveDecimal(leg.rate) !== null
      )
  );
  if (legs.length >= 2) {
    for (const first of legs) {
      const f1 = first.fromCurrency.trim().toUpperCase();
      const t1 = first.toCurrency.trim().toUpperCase();
      if (f1 === t1) continue;

      const firstDec = parsePositiveDecimal(first.rate)!;
      let leg1Num: Decimal | null = null;
      let leg1Den: Decimal | null = null;
      let mid: string | null = null;

      if (f1 === from) {
        leg1Num = firstDec;
        leg1Den = new Decimal(1);
        mid = t1;
      } else if (t1 === from) {
        leg1Num = new Decimal(1);
        leg1Den = firstDec;
        mid = f1;
      }

      if (!leg1Num || !leg1Den || !mid || mid === to) continue;

      for (const second of legs) {
        if (second === first) continue;
        const f2 = second.fromCurrency.trim().toUpperCase();
        const t2 = second.toCurrency.trim().toUpperCase();
        if (f2 === t2) continue;

        const secondDec = parsePositiveDecimal(second.rate)!;
        let leg2Num: Decimal | null = null;
        let leg2Den: Decimal | null = null;

        if (f2 === mid && t2 === to) {
          leg2Num = secondDec;
          leg2Den = new Decimal(1);
        } else if (f2 === to && t2 === mid) {
          leg2Num = new Decimal(1);
          leg2Den = secondDec;
        }

        if (!leg2Num || !leg2Den) continue;

        const numerator = leg1Num.mul(leg2Num);
        const denominator = leg1Den.mul(leg2Den);
        const combined = numerator.div(denominator);

        const t1Ms = Date.parse(first.timestamp);
        const t2Ms = Date.parse(second.timestamp);
        const oldestTimestamp =
          Number.isNaN(t1Ms) || Number.isNaN(t2Ms)
            ? first.timestamp || second.timestamp
            : t1Ms <= t2Ms
              ? first.timestamp
              : second.timestamp;

        const firstStale =
          first.sourceMode !== 'identity' &&
          first.sourceMode !== 'derived_from_entry' &&
          (Boolean(first.isStale) || isRateTimestampStale(first.timestamp, params.nowIso));
        const secondStale =
          second.sourceMode !== 'identity' &&
          second.sourceMode !== 'derived_from_entry' &&
          (Boolean(second.isStale) || isRateTimestampStale(second.timestamp, params.nowIso));
        const combinedStale = firstStale || secondStale;

        const secondProviderLabel =
          f2 === to && t2 === mid
            ? `Inverse of ${f2}/${t2} (${second.provider})`
            : second.provider;

        return {
          resolved: {
            fromCurrency: from,
            toCurrency: to,
            rate: combined.toString(),
            provider: `Cross-path (${from}→${mid}: ${first.provider}; ${mid}→${to}: ${secondProviderLabel})`,
            sourceMode: 'cross_path',
            timestamp: oldestTimestamp,
            path: [from, mid, to],
            isStale: combinedStale,
            freshnessStatus: combinedStale ? 'stale' : undefined,
          },
          missingPair: null,
        };
      }
    }
  }

  // 4. Exact derivation from entry price when converting Quote -> Base (fallback if no explicit rate/cross legs supplied)
  const entryDec = parsePositiveDecimal(params.entryPrice);
  if (
    params.instrumentBaseCurrency &&
    params.instrumentQuoteCurrency &&
    entryDec
  ) {
    const instBase = params.instrumentBaseCurrency.toUpperCase();
    const instQuote = params.instrumentQuoteCurrency.toUpperCase();

    if (from === instQuote && to === instBase) {
      return {
        resolved: {
          fromCurrency: from,
          toCurrency: to,
          rate: new Decimal(1).div(entryDec).toString(),
          provider: `Derived from ${instBase}/${instQuote} entry price (1 / ${params.entryPrice!.trim()})`,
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
