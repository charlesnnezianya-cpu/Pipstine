import Decimal from 'decimal.js';
import { CurrencyRateRecord } from '../domain/types.ts';

const CENT_PARENT_MAP: Record<string, { parent: string; factor: string }> = {
  USC: { parent: 'USD', factor: '100' },
  EUC: { parent: 'EUR', factor: '100' },
  GBC: { parent: 'GBP', factor: '100' },
};

export interface ResolveConversionParams {
  fromCurrency: string;
  toCurrency: string;
  /** Instrument base/quote context allows exact derivation when fromCurrency === instrumentQuote && toCurrency === instrumentBase */
  instrumentBaseCurrency?: string;
  instrumentQuoteCurrency?: string;
  entryPrice?: string;
  suppliedRate?: CurrencyRateRecord | null;
  fallbackTimestamp: string;
}

export interface ConversionResolution {
  resolved: CurrencyRateRecord | null;
  missingPair: { fromCurrency: string; toCurrency: string } | null;
}

/**
 * Resolves a currency conversion rate deterministically without ever fabricating rates.
 * Priority:
 * 1. Exact identity (USD -> USD = 1)
 * 2. Exact cent-unit conversion (USD -> USC = 100, USC -> USD = 0.01)
 * 3. Exact mathematical inverse from entryPrice when converting instrument quote -> instrument base (e.g. JPY -> USD on USD/JPY)
 *    including cent-scaled base (JPY -> USC = 100 / entryPrice on USD/JPY)
 * 4. Explicit user-supplied or API-sourced rate matching (fromCurrency, toCurrency)
 *    or parent currency rate scaled by 100 for cent accounts (e.g. USD -> NGN / USD -> USC).
 */
export function resolveConversionRate(
  params: ResolveConversionParams
): ConversionResolution {
  const from = params.fromCurrency.toUpperCase();
  const to = params.toCurrency.toUpperCase();

  // 1. Direct identity
  if (from === to) {
    return {
      resolved: {
        fromCurrency: from,
        toCurrency: to,
        rate: '1',
        provider: 'Exact identity (same currency)',
        sourceMode: 'identity',
        timestamp: params.fallbackTimestamp,
      },
      missingPair: null,
    };
  }

  // 2. Direct cent <-> parent unit conversion (exact 100x / 0.01x)
  const toCent = CENT_PARENT_MAP[to];
  if (toCent && toCent.parent === from) {
    return {
      resolved: {
        fromCurrency: from,
        toCurrency: to,
        rate: toCent.factor,
        provider: `Exact unit definition (1 ${from} = ${toCent.factor} ${to})`,
        sourceMode: 'identity',
        timestamp: params.fallbackTimestamp,
      },
      missingPair: null,
    };
  }

  const fromCent = CENT_PARENT_MAP[from];
  if (fromCent && fromCent.parent === to) {
    return {
      resolved: {
        fromCurrency: from,
        toCurrency: to,
        rate: new Decimal(1).div(fromCent.factor).toString(),
        provider: `Exact unit definition (${fromCent.factor} ${from} = 1 ${to})`,
        sourceMode: 'identity',
        timestamp: params.fallbackTimestamp,
      },
      missingPair: null,
    };
  }

  // 3. Explicit supplied rate takes precedence when provided
  if (params.suppliedRate) {
    const sFrom = params.suppliedRate.fromCurrency.toUpperCase();
    const sTo = params.suppliedRate.toCurrency.toUpperCase();

    if (sFrom === from && sTo === to) {
      return {
        resolved: params.suppliedRate,
        missingPair: null,
      };
    }

    if (sFrom === from && toCent && sTo === toCent.parent) {
      const scaled = new Decimal(params.suppliedRate.rate).mul(toCent.factor).toString();
      return {
        resolved: {
          fromCurrency: from,
          toCurrency: to,
          rate: scaled,
          provider: `${params.suppliedRate.provider} (cent-scaled ×${toCent.factor})`,
          sourceMode: params.suppliedRate.sourceMode,
          timestamp: params.suppliedRate.timestamp,
        },
        missingPair: null,
      };
    }
  }

  // 4. Exact derivation from entry price when converting Quote -> Base (e.g. USD/JPY -> JPY to USD, or JPY to USC)
  if (
    params.instrumentBaseCurrency &&
    params.instrumentQuoteCurrency &&
    params.entryPrice &&
    /^\d+(\.\d+)?$/.test(params.entryPrice) &&
    new Decimal(params.entryPrice).gt(0)
  ) {
    const instBase = params.instrumentBaseCurrency.toUpperCase();
    const instQuote = params.instrumentQuoteCurrency.toUpperCase();
    const entry = new Decimal(params.entryPrice);

    if (from === instQuote && to === instBase) {
      return {
        resolved: {
          fromCurrency: from,
          toCurrency: to,
          rate: new Decimal(1).div(entry).toString(),
          provider: `Derived from ${instBase}/${instQuote} entry price (1 / ${params.entryPrice})`,
          sourceMode: 'derived_from_entry',
          timestamp: params.fallbackTimestamp,
        },
        missingPair: null,
      };
    }

    // e.g. USD/JPY into USC cent account: 1 JPY = (100 / entryPrice) USC
    if (from === instQuote && toCent && toCent.parent === instBase) {
      return {
        resolved: {
          fromCurrency: from,
          toCurrency: to,
          rate: new Decimal(toCent.factor).div(entry).toString(),
          provider: `Derived from ${instBase}/${instQuote} entry price (${toCent.factor} / ${params.entryPrice})`,
          sourceMode: 'derived_from_entry',
          timestamp: params.fallbackTimestamp,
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

export function getRequiredConversionPairs(params: {
  quoteCurrency: string;
  commissionCurrency: string;
  accountCurrency: string;
  instrumentBaseCurrency: string;
  entryPrice?: string;
}): Array<{ fromCurrency: string; toCurrency: string; purpose: 'quote' | 'commission' }> {
  const pairs: Array<{
    fromCurrency: string;
    toCurrency: string;
    purpose: 'quote' | 'commission';
  }> = [];

  const qRes = resolveConversionRate({
    fromCurrency: params.quoteCurrency,
    toCurrency: params.accountCurrency,
    instrumentBaseCurrency: params.instrumentBaseCurrency,
    instrumentQuoteCurrency: params.quoteCurrency,
    entryPrice: params.entryPrice,
    suppliedRate: null,
    fallbackTimestamp: '',
  });

  if (qRes.missingPair) {
    pairs.push({
      ...qRes.missingPair,
      purpose: 'quote',
    });
  }

  const cRes = resolveConversionRate({
    fromCurrency: params.commissionCurrency,
    toCurrency: params.accountCurrency,
    instrumentBaseCurrency: params.instrumentBaseCurrency,
    instrumentQuoteCurrency: params.quoteCurrency,
    entryPrice: params.entryPrice,
    suppliedRate: null,
    fallbackTimestamp: '',
  });

  if (
    cRes.missingPair &&
    !pairs.some(
      (p) =>
        p.fromCurrency === cRes.missingPair!.fromCurrency &&
        p.toCurrency === cRes.missingPair!.toCurrency
    )
  ) {
    pairs.push({
      ...cRes.missingPair,
      purpose: 'commission',
    });
  }

  return pairs;
}
