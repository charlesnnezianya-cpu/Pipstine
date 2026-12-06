import Decimal from 'decimal.js';
import {
  CurrencyRateRecord,
  InstrumentDefinition,
  LotCalculationInput,
  ValidationIssue,
} from '../domain/types.ts';
import { getInstrumentById, SUPPORTED_ACCOUNT_CURRENCIES } from '../registry/instruments.ts';
import { LotCalculationInputSchema } from '../validation/schemas.ts';
import { resolveConversionRate } from './currency.ts';

export interface LotValidationOutcome {
  canCalculate: boolean;
  issues: ValidationIssue[];
  instrument: InstrumentDefinition | null;
  quoteRate: CurrencyRateRecord | null;
}

export function validateLotCalculation(
  input: LotCalculationInput,
  customInstruments?: InstrumentDefinition[],
  nowIso: string = new Date().toISOString()
): LotValidationOutcome {
  const issues: ValidationIssue[] = [];

  // 1. Structural & numeric validation
  const parsed = LotCalculationInputSchema.safeParse(input);
  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      issues.push({
        code: 'SCHEMA_VALIDATION_ERROR',
        severity: 'error',
        field: err.path.join('.'),
        message: err.message,
      });
    }
  }

  // 2. Account currency validation
  if (
    !SUPPORTED_ACCOUNT_CURRENCIES.includes(
      input.accountCurrency.toUpperCase() as (typeof SUPPORTED_ACCOUNT_CURRENCIES)[number]
    )
  ) {
    issues.push({
      code: 'UNSUPPORTED_ACCOUNT_CURRENCY',
      severity: 'error',
      field: 'accountCurrency',
      message: `Account currency "${input.accountCurrency}" is not supported.`,
    });
  }

  // 3. Instrument lookup & specification verification
  const instrument =
    (customInstruments
      ? customInstruments.find((i) => i.id === input.instrumentId)
      : getInstrumentById(input.instrumentId)) ?? null;

  if (!instrument) {
    issues.push({
      code: 'MISSING_SPECIFICATION',
      severity: 'error',
      field: 'instrumentId',
      message: `Specifications for "${input.instrumentId}" are unavailable; calculation cannot be verified.`,
    });
  } else {
    const missing: string[] = [];
    if (!instrument.contractSize || Number(instrument.contractSize) <= 0)
      missing.push('contract size');
    if (!instrument.pipSize || Number(instrument.pipSize) <= 0)
      missing.push('pip size');
    if (!instrument.minVolume || Number(instrument.minVolume) <= 0)
      missing.push('minimum volume');
    if (!instrument.maxVolume || Number(instrument.maxVolume) <= 0)
      missing.push('maximum volume');
    if (!instrument.volumeStep || Number(instrument.volumeStep) <= 0)
      missing.push('volume increment');

    if (instrument.verificationState === 'missing' || missing.length > 0) {
      issues.push({
        code: 'MISSING_SPECIFICATION',
        severity: 'error',
        field: 'instrumentId',
        message: `Instrument "${instrument.id}" is missing required specifications (${missing.join(', ') || 'unconfigured'}); calculation cannot be verified.`,
      });
    } else if (instrument.verificationState === 'venue_dependent') {
      issues.push({
        code: 'UNVERIFIED_VENUE_SPECIFICATION',
        severity: 'warning',
        field: 'instrumentId',
        message: instrument.specificationNote,
      });
    } else {
      issues.push({
        code: 'STANDARD_REFERENCE_ASSUMPTION',
        severity: 'warning',
        field: 'instrumentId',
        message:
          'Calculated using standard 100,000-unit contract and 0.01 lot increment assumptions (excludes spread, commission, and slippage).',
      });
    }
  }

  // 4. Risk validation
  if (input.riskMode === 'percentage') {
    if (
      !/^-?\d+(\.\d+)?$/.test(input.riskPercent) ||
      Number(input.riskPercent) <= 0
    ) {
      issues.push({
        code: 'INVALID_RISK_PERCENT',
        severity: 'error',
        field: 'riskPercent',
        message: 'Risk percentage must be greater than 0%.',
      });
    } else if (Number(input.riskPercent) > 100) {
      issues.push({
        code: 'RISK_PERCENT_EXCEEDS_100',
        severity: 'error',
        field: 'riskPercent',
        message: 'Risk percentage cannot exceed 100%.',
      });
    } else if (Number(input.riskPercent) > 5) {
      issues.push({
        code: 'HIGH_RISK_WARNING',
        severity: 'warning',
        field: 'riskPercent',
        message: `Risking ${input.riskPercent}% on a single trade exceeds standard 0.5%–2% risk guidelines.`,
      });
    }
  } else {
    if (
      !/^-?\d+(\.\d+)?$/.test(input.fixedRiskAmount) ||
      Number(input.fixedRiskAmount) <= 0
    ) {
      issues.push({
        code: 'INVALID_FIXED_RISK',
        severity: 'error',
        field: 'fixedRiskAmount',
        message: 'Fixed monetary risk must be greater than zero.',
      });
    } else if (
      /^\d+(\.\d+)?$/.test(input.accountBalance) &&
      new Decimal(input.fixedRiskAmount).gt(new Decimal(input.accountBalance))
    ) {
      issues.push({
        code: 'FIXED_RISK_EXCEEDS_BALANCE',
        severity: 'error',
        field: 'fixedRiskAmount',
        message: `Risk amount (${input.fixedRiskAmount} ${input.accountCurrency}) cannot exceed account balance (${input.accountBalance} ${input.accountCurrency}).`,
      });
    }
  }

  // 5. Price direction validation
  const validEntry =
    /^\d+(\.\d+)?$/.test(input.entryPrice) && new Decimal(input.entryPrice).gt(0);
  const validSl =
    /^\d+(\.\d+)?$/.test(input.stopLossPrice) &&
    new Decimal(input.stopLossPrice).gt(0);

  if (validEntry && validSl) {
    const entry = new Decimal(input.entryPrice);
    const sl = new Decimal(input.stopLossPrice);

    if (entry.eq(sl)) {
      issues.push({
        code: 'ZERO_STOP_LOSS_DISTANCE',
        severity: 'error',
        field: 'stopLossPrice',
        message: 'Stop loss cannot equal entry price.',
      });
    } else if (input.direction === 'buy' && sl.gt(entry)) {
      issues.push({
        code: 'INVALID_BUY_STOP_LOSS',
        severity: 'error',
        field: 'stopLossPrice',
        message: `Invalid Stop Loss for Buy trade: ${input.stopLossPrice} must be below Entry Price (${input.entryPrice}).`,
      });
    } else if (input.direction === 'sell' && sl.lt(entry)) {
      issues.push({
        code: 'INVALID_SELL_STOP_LOSS',
        severity: 'error',
        field: 'stopLossPrice',
        message: `Invalid Stop Loss for Sell trade: ${input.stopLossPrice} must be above Entry Price (${input.entryPrice}).`,
      });
    }

    if (
      input.takeProfitPrice &&
      /^\d+(\.\d+)?$/.test(input.takeProfitPrice) &&
      new Decimal(input.takeProfitPrice).gt(0)
    ) {
      const tp = new Decimal(input.takeProfitPrice);
      if (input.direction === 'buy' && tp.lte(entry)) {
        issues.push({
          code: 'INVALID_BUY_TAKE_PROFIT',
          severity: 'error',
          field: 'takeProfitPrice',
          message: `Invalid Take Profit for Buy trade: ${input.takeProfitPrice} must be above Entry Price (${input.entryPrice}).`,
        });
      } else if (input.direction === 'sell' && tp.gte(entry)) {
        issues.push({
          code: 'INVALID_SELL_TAKE_PROFIT',
          severity: 'error',
          field: 'takeProfitPrice',
          message: `Invalid Take Profit for Sell trade: ${input.takeProfitPrice} must be below Entry Price (${input.entryPrice}).`,
        });
      }
    }
  }

  // 6. Currency conversion check
  let quoteRate: CurrencyRateRecord | null = null;
  if (instrument) {
    const resolution = resolveConversionRate({
      fromCurrency: instrument.quoteCurrency,
      toCurrency: input.accountCurrency,
      instrumentBaseCurrency: instrument.baseCurrency,
      instrumentQuoteCurrency: instrument.quoteCurrency,
      entryPrice: validEntry ? input.entryPrice : undefined,
      suppliedRate: input.quoteToAccountRate ?? null,
      fallbackTimestamp: nowIso,
    });

    if (resolution.resolved) {
      quoteRate = resolution.resolved;
      if (resolution.resolved.sourceMode === 'manual') {
        issues.push({
          code: 'MANUAL_CONVERSION_RATE',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Using manual conversion rate (1 ${quoteRate.fromCurrency} = ${quoteRate.rate} ${quoteRate.toCurrency}). Confirm against live market rates.`,
        });
      } else if (resolution.resolved.sourceMode === 'delayed_api') {
        issues.push({
          code: 'DELAYED_CONVERSION_RATE',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Using ${quoteRate.provider} (1 ${quoteRate.fromCurrency} = ${quoteRate.rate} ${quoteRate.toCurrency}); delayed reference rate.`,
        });
      }
    } else if (resolution.missingPair) {
      issues.push({
        code: 'MISSING_CONVERSION_RATE',
        severity: 'error',
        field: 'quoteToAccountRate',
        message: `Exchange rate unavailable for ${resolution.missingPair.fromCurrency} → ${resolution.missingPair.toCurrency}. Fetch or enter a verified conversion rate to calculate lot size.`,
      });
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return {
    canCalculate: !hasError,
    issues,
    instrument,
    quoteRate,
  };
}
