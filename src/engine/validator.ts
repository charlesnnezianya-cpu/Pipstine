import Decimal from 'decimal.js';
import {
  CalculationInput,
  CurrencyRateRecord,
  InstrumentDefinition,
  InstrumentSpecification,
  ValidationIssue,
} from '../domain/types.ts';
import { EXNESS_ACCOUNT_TYPES, EXNESS_BROKER } from '../registry/exnessSpecs.ts';
import { getInstrumentById } from '../registry/instruments.ts';
import { CalculationInputSchema } from '../validation/schemas.ts';
import { resolveConversionRate } from './currency.ts';

export interface ValidationOutcome {
  canCalculate: boolean;
  issues: ValidationIssue[];
  instrument: InstrumentDefinition | null;
  spec: InstrumentSpecification | null;
  quoteRate: CurrencyRateRecord | null;
  commissionRate: CurrencyRateRecord | null;
}

export function validateCalculationRequest(
  input: CalculationInput,
  specs: InstrumentSpecification[],
  nowIso: string = new Date().toISOString()
): ValidationOutcome {
  const issues: ValidationIssue[] = [];

  // 1. Structural & numeric validation via Zod
  const parsed = CalculationInputSchema.safeParse(input);
  if (!parsed.success) {
    for (const err of parsed.error.issues) {
      const field = err.path.join('.');
      issues.push({
        code: 'SCHEMA_VALIDATION_ERROR',
        severity: 'error',
        field,
        message: err.message,
        resolution: `Provide a valid value for ${field || 'input field'}.`,
      });
    }
  }

  // 2. Broker & Account Type checks
  if (input.brokerId !== EXNESS_BROKER.id) {
    issues.push({
      code: 'UNSUPPORTED_BROKER',
      severity: 'error',
      field: 'brokerId',
      message: `Broker "${input.brokerId}" is not registered in the active broker specification database.`,
      resolution: 'Select Exness or add a verified broker profile before calculating.',
    });
  }

  const accountProfile = EXNESS_ACCOUNT_TYPES[input.accountTypeId];
  if (!accountProfile) {
    issues.push({
      code: 'UNSUPPORTED_ACCOUNT_TYPE',
      severity: 'error',
      field: 'accountTypeId',
      message: `Account type "${input.accountTypeId}" is not recognized.`,
      resolution: 'Select Standard, Standard Cent, Pro, Raw Spread, or Zero.',
    });
  } else {
    if (!accountProfile.supportedPlatforms.includes(input.platformId)) {
      issues.push({
        code: 'UNSUPPORTED_PLATFORM_FOR_ACCOUNT',
        severity: 'error',
        field: 'platformId',
        message: `${accountProfile.name} does not support ${input.platformId}.`,
        resolution: `Switch platform to one of: ${accountProfile.supportedPlatforms.join(', ')}.`,
      });
    }

    if (
      !accountProfile.supportedAccountCurrencies.includes(
        input.accountCurrency.toUpperCase()
      )
    ) {
      issues.push({
        code: 'UNSUPPORTED_ACCOUNT_CURRENCY',
        severity: 'error',
        field: 'accountCurrency',
        message: `Account currency "${input.accountCurrency}" is not in the supported list for Exness ${accountProfile.name} (${accountProfile.supportedAccountCurrencies.join(', ')}).`,
        resolution: `Select one of the supported account currencies: ${accountProfile.supportedAccountCurrencies.join(', ')}.`,
      });
    }
  }

  // 3. Instrument existence
  const instrument = getInstrumentById(input.instrumentId) ?? null;
  if (!instrument) {
    issues.push({
      code: 'UNKNOWN_INSTRUMENT',
      severity: 'error',
      field: 'instrumentId',
      message: `Instrument "${input.instrumentId}" is not registered in the instrument registry.`,
      resolution: 'Select a supported Forex, Metal, Index, or Commodity instrument.',
    });
  }

  // 4. Broker + Account + Instrument specification check
  const spec =
    specs.find(
      (s) =>
        s.brokerId === input.brokerId &&
        s.accountTypeId === input.accountTypeId &&
        s.instrumentId === input.instrumentId
    ) ?? null;

  if (!spec) {
    issues.push({
      code: 'MISSING_SPECIFICATION',
      severity: 'error',
      field: 'instrumentId',
      message: `No broker specification found for ${input.instrumentId} on ${accountProfile?.name ?? input.accountTypeId}.`,
      resolution:
        'Add or verify contract size, tick size, volume steps, and margin rules for this broker/account/instrument combination before calculating.',
    });
  } else {
    if (spec.status === 'unsupported') {
      issues.push({
        code: 'UNSUPPORTED_BROKER_INSTRUMENT',
        severity: 'error',
        field: 'instrumentId',
        message: `${input.instrumentId} is unsupported on Exness ${accountProfile?.name ?? input.accountTypeId}.`,
        resolution:
          spec.verificationNotes ||
          'Switch to a supported account type (e.g., Standard, Pro, Raw Spread, or Zero) or choose a supported instrument.',
      });
    } else {
      if (spec.status === 'outdated') {
        issues.push({
          code: 'OUTDATED_SPECIFICATION',
          severity: input.strictVerifiedOnly ? 'error' : 'warning',
          field: 'instrumentId',
          message: `Specification for ${input.instrumentId} (${spec.version}, last checked ${spec.lastCheckedAt.slice(0, 10)}) is marked Outdated.`,
          resolution: input.strictVerifiedOnly
            ? 'Update and verify this specification against live Exness contract tables, or disable Strict Verified-Only mode for test calculations.'
            : 'Verify current contract size, commission, and margin terms before placing a live trade.',
        });
      } else if (spec.status === 'pending_verification') {
        issues.push({
          code: 'PENDING_VERIFICATION_SPECIFICATION',
          severity: input.strictVerifiedOnly ? 'error' : 'warning',
          field: 'instrumentId',
          message: `Specification for ${input.instrumentId} on Exness ${accountProfile?.name ?? input.accountTypeId} is Pending Verification (${spec.version}).`,
          resolution: input.strictVerifiedOnly
            ? 'Verify this specification with an authoritative source in the Broker Specs tab, or turn off Strict Verified-Only mode for reference testing.'
            : 'Figures rely on unverified reference parameters; confirm contract terms in your broker terminal before live execution.',
        });
      }

      // Required numeric specification fields
      const missingFields: string[] = [];
      if (!spec.contractSize || Number(spec.contractSize) <= 0) missingFields.push('contractSize');
      if (!spec.tickSize || Number(spec.tickSize) <= 0) missingFields.push('tickSize');
      if (!spec.minVolume || Number(spec.minVolume) <= 0) missingFields.push('minVolume');
      if (!spec.maxVolume || Number(spec.maxVolume) <= 0) missingFields.push('maxVolume');
      if (!spec.volumeStep || Number(spec.volumeStep) <= 0) missingFields.push('volumeStep');

      if (missingFields.length > 0) {
        issues.push({
          code: 'INCOMPLETE_SPECIFICATION',
          severity: 'error',
          field: 'instrumentId',
          message: `Specification for ${input.instrumentId} is missing required parameters: ${missingFields.join(', ')}.`,
          resolution: `Configure ${missingFields.join(', ')} in the Broker Specs manager to enable deterministic sizing.`,
        });
      }

      if (
        spec.platformSymbols &&
        Object.keys(spec.platformSymbols).length > 0 &&
        !spec.platformSymbols[input.platformId]
      ) {
        issues.push({
          code: 'MISSING_PLATFORM_SYMBOL',
          severity: 'warning',
          field: 'platformId',
          message: `No platform symbol mapping defined for ${input.platformId} on ${input.instrumentId}.`,
          resolution: `Confirm the exact symbol ticker inside ${input.platformId}.`,
        });
      }
    }
  }

  // 5. Risk mode validation
  if (input.riskMode === 'percentage') {
    if (!/^-?\d+(\.\d+)?$/.test(input.riskPercent) || Number(input.riskPercent) <= 0) {
      issues.push({
        code: 'INVALID_RISK_PERCENT',
        severity: 'error',
        field: 'riskPercent',
        message: 'Risk percentage must be greater than 0%.',
        resolution: 'Enter a positive risk percentage (e.g., 0.5%, 1%, 2%).',
      });
    } else if (Number(input.riskPercent) > 100) {
      issues.push({
        code: 'RISK_PERCENT_EXCEEDS_100',
        severity: 'error',
        field: 'riskPercent',
        message: 'Risk percentage cannot exceed 100% of account balance.',
        resolution: 'Set risk percentage to 100% or lower.',
      });
    } else if (Number(input.riskPercent) > 5) {
      issues.push({
        code: 'HIGH_RISK_PERCENT_WARNING',
        severity: 'warning',
        field: 'riskPercent',
        message: `Risking ${input.riskPercent}% on a single position exceeds typical institutional thresholds (0.5%–3%).`,
        resolution: 'Verify this elevated risk allocation is intentional.',
      });
    }
  } else {
    if (!/^-?\d+(\.\d+)?$/.test(input.fixedRiskAmount) || Number(input.fixedRiskAmount) <= 0) {
      issues.push({
        code: 'INVALID_FIXED_RISK',
        severity: 'error',
        field: 'fixedRiskAmount',
        message: 'Fixed monetary risk must be greater than zero.',
        resolution: 'Enter a positive monetary risk amount in your account currency.',
      });
    } else if (
      /^\d+(\.\d+)?$/.test(input.accountBalance) &&
      new Decimal(input.fixedRiskAmount).gt(new Decimal(input.accountBalance))
    ) {
      issues.push({
        code: 'FIXED_RISK_EXCEEDS_BALANCE',
        severity: 'error',
        field: 'fixedRiskAmount',
        message: `Fixed monetary risk (${input.fixedRiskAmount} ${input.accountCurrency}) exceeds account balance (${input.accountBalance} ${input.accountCurrency}).`,
        resolution: 'Reduce fixed monetary risk to at most your available account balance.',
      });
    }
  }

  // 6. Entry, Stop Loss, and Take Profit directional validation
  const validEntry =
    /^\d+(\.\d+)?$/.test(input.entryPrice) && new Decimal(input.entryPrice).gt(0);
  const validSl =
    /^\d+(\.\d+)?$/.test(input.stopLossPrice) && new Decimal(input.stopLossPrice).gt(0);

  if (validEntry && validSl) {
    const entry = new Decimal(input.entryPrice);
    const sl = new Decimal(input.stopLossPrice);

    if (entry.eq(sl)) {
      issues.push({
        code: 'ZERO_STOP_LOSS_DISTANCE',
        severity: 'error',
        field: 'stopLossPrice',
        message: 'Stop loss price cannot equal entry price (zero stop distance).',
        resolution:
          input.direction === 'long'
            ? 'Set Stop Loss strictly below Entry Price.'
            : 'Set Stop Loss strictly above Entry Price.',
      });
    } else if (input.direction === 'long' && sl.gt(entry)) {
      issues.push({
        code: 'INVALID_LONG_STOP_LOSS',
        severity: 'error',
        field: 'stopLossPrice',
        message: `Invalid Long Stop Loss: ${input.stopLossPrice} is above Entry Price ${input.entryPrice}.`,
        resolution:
          'For a Buy / Long position, Stop Loss must be strictly below Entry Price, or switch direction to Sell / Short.',
      });
    } else if (input.direction === 'short' && sl.lt(entry)) {
      issues.push({
        code: 'INVALID_SHORT_STOP_LOSS',
        severity: 'error',
        field: 'stopLossPrice',
        message: `Invalid Short Stop Loss: ${input.stopLossPrice} is below Entry Price ${input.entryPrice}.`,
        resolution:
          'For a Sell / Short position, Stop Loss must be strictly above Entry Price, or switch direction to Buy / Long.',
      });
    }

    if (
      input.takeProfitPrice &&
      /^\d+(\.\d+)?$/.test(input.takeProfitPrice) &&
      new Decimal(input.takeProfitPrice).gt(0)
    ) {
      const tp = new Decimal(input.takeProfitPrice);
      if (input.direction === 'long' && tp.lte(entry)) {
        issues.push({
          code: 'INVALID_LONG_TAKE_PROFIT',
          severity: 'error',
          field: 'takeProfitPrice',
          message: `Invalid Long Take Profit: ${input.takeProfitPrice} must be strictly above Entry Price ${input.entryPrice}.`,
          resolution: 'Raise Take Profit above Entry Price or clear the optional Take Profit field.',
        });
      } else if (input.direction === 'short' && tp.gte(entry)) {
        issues.push({
          code: 'INVALID_SHORT_TAKE_PROFIT',
          severity: 'error',
          field: 'takeProfitPrice',
          message: `Invalid Short Take Profit: ${input.takeProfitPrice} must be strictly below Entry Price ${input.entryPrice}.`,
          resolution: 'Lower Take Profit below Entry Price or clear the optional Take Profit field.',
        });
      }
    }
  }

  // 7. Currency Conversion Resolution (Quote -> Account and Commission -> Account)
  let quoteRate: CurrencyRateRecord | null = null;
  let commissionRate: CurrencyRateRecord | null = null;

  if (instrument) {
    const qResolution = resolveConversionRate({
      fromCurrency: instrument.quoteCurrency,
      toCurrency: input.accountCurrency,
      instrumentBaseCurrency: instrument.baseCurrency,
      instrumentQuoteCurrency: instrument.quoteCurrency,
      entryPrice: validEntry ? input.entryPrice : undefined,
      suppliedRate: input.quoteToAccountRate ?? null,
      fallbackTimestamp: nowIso,
    });

    if (qResolution.resolved) {
      quoteRate = qResolution.resolved;
    } else if (qResolution.missingPair) {
      issues.push({
        code: 'MISSING_QUOTE_CONVERSION_RATE',
        severity: 'error',
        field: 'quoteToAccountRate',
        message: `Missing conversion rate for ${qResolution.missingPair.fromCurrency} → ${qResolution.missingPair.toCurrency}.`,
        resolution: `Fetch a sourced FX rate or enter a manual conversion rate for 1 ${qResolution.missingPair.fromCurrency} in ${qResolution.missingPair.toCurrency}.`,
      });
    }

    const usesSpecCommission =
      !input.commissionOverridePerLot &&
      spec &&
      spec.commissionRule.mode !== 'none' &&
      Number(spec.commissionRule.amount) > 0;

    if (usesSpecCommission && spec) {
      const cResolution = resolveConversionRate({
        fromCurrency: spec.commissionRule.currency,
        toCurrency: input.accountCurrency,
        instrumentBaseCurrency: instrument.baseCurrency,
        instrumentQuoteCurrency: instrument.quoteCurrency,
        entryPrice: validEntry ? input.entryPrice : undefined,
        suppliedRate:
          input.commissionToAccountRate ??
          (quoteRate &&
          quoteRate.fromCurrency.toUpperCase() ===
            spec.commissionRule.currency.toUpperCase()
            ? quoteRate
            : input.quoteToAccountRate ?? null),
        fallbackTimestamp: nowIso,
      });

      if (cResolution.resolved) {
        commissionRate = cResolution.resolved;
      } else if (cResolution.missingPair) {
        issues.push({
          code: 'MISSING_COMMISSION_CONVERSION_RATE',
          severity: 'error',
          field: 'commissionToAccountRate',
          message: `Missing conversion rate for broker commission currency: ${cResolution.missingPair.fromCurrency} → ${cResolution.missingPair.toCurrency}.`,
          resolution: `Provide a conversion rate for 1 ${cResolution.missingPair.fromCurrency} in ${cResolution.missingPair.toCurrency}.`,
        });
      }
    }
  }

  // 8. Price mode transparency note
  if (input.priceSourceMode === 'manual') {
    issues.push({
      code: 'MANUAL_PRICE_MODE',
      severity: 'warning',
      field: 'entryPrice',
      message: 'Prices are in Manual Price Mode (user-entered test/execution quotes).',
      resolution: 'Confirm entry and stop-loss prices against your live trading platform quote.',
    });
  }

  const hasBlockingError = issues.some((i) => i.severity === 'error');
  return {
    canCalculate: !hasBlockingError,
    issues,
    instrument,
    spec,
    quoteRate,
    commissionRate,
  };
}
