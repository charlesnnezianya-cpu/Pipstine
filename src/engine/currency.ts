import Decimal from 'decimal.js';
import { CurrencyRateRecord } from '../domain/types.ts';

export interface ResolveConversionParams {
  fromCurrency: string;
  toCurrency: string;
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
 * Deterministic currency conversion without fabricating rates:
 * 1. Exact identity (USD -> USD = 1)
 * 2. Explicit user-supplied or ECB delayed API rate
 * 3. Exact mathematical derivation from entry price when converting Instrument Quote -> Instrument Base
 *    (e.g., USD/JPY -> JPY to USD = 1 / entryPrice)
 */
export function resolveConversionRate(
  params: ResolveConversionParams
): ConversionResolution {
  const from = params.fromCurrency.toUpperCase();
  const to = params.toCurrency.toUpperCase();

  if (from === to) {
    return {
      resolved: {
        fromCurrency: from,
        toCurrency: to,
        rate: '1',
        provider: 'Exact identity (1:1)',
        sourceMode: 'identity',
        timestamp: params.fallbackTimestamp,
      },
      missingPair: null,
    };
  }

  if (
    params.suppliedRate &&
    params.suppliedRate.fromCurrency.toUpperCase() === from &&
    params.suppliedRate.toCurrency.toUpperCase() === to
  ) {
    return {
      resolved: params.suppliedRate,
      missingPair: null,
    };
  }

  if (
    params.instrumentBaseCurrency &&
    params.instrumentQuoteCurrency &&
    params.entryPrice &&
    /^\d+(\.\d+)?$/.test(params.entryPrice) &&
    new Decimal(params.entryPrice).gt(0)
  ) {
    const instBase = params.instrumentBaseCurrency.toUpperCase();
    const instQuote = params.instrumentQuoteCurrency.toUpperCase();

    if (from === instQuote && to === instBase) {
      return {
        resolved: {
          fromCurrency: from,
          toCurrency: to,
          rate: new Decimal(1).div(params.entryPrice).toString(),
          provider: `Derived from ${instBase}/${instQuote} entry price (1 / ${params.entryPrice})`,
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

export function getRequiredConversionPair(params: {
  quoteCurrency: string;
  accountCurrency: string;
  instrumentBaseCurrency: string;
  entryPrice?: string;
}): { fromCurrency: string; toCurrency: string } | null {
  const res = resolveConversionRate({
    fromCurrency: params.quoteCurrency,
    toCurrency: params.accountCurrency,
    instrumentBaseCurrency: params.instrumentBaseCurrency,
    instrumentQuoteCurrency: params.quoteCurrency,
    entryPrice: params.entryPrice,
    suppliedRate: null,
    fallbackTimestamp: '',
  });
  return res.missingPair;
}
