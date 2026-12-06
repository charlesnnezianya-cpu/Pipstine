import Decimal from 'decimal.js';
import {
  ConfirmedInstrumentSpecs,
  CurrencyRateRecord,
  InstrumentDefinition,
  LotCalculationInput,
  ValidationIssue,
} from '../domain/types.ts';
import {
  getInstrumentById,
  SUPPORTED_ACCOUNT_CURRENCIES,
} from '../registry/instruments.ts';
import {
  ConfirmedInstrumentSpecsSchema,
  LotCalculationInputSchema,
} from '../validation/schemas.ts';
import { resolveConversionRate } from './currency.ts';

export interface ResolvedContractSpecs {
  contractSize: string;
  pipSize: string;
  tickSize: string;
  volumeStep: string;
  minVolume: string;
  maxVolume: string;
  isUserConfirmed: boolean;
}

export interface LotValidationOutcome {
  canCalculate: boolean;
  issues: ValidationIssue[];
  instrument: InstrumentDefinition | null;
  resolvedSpecs: ResolvedContractSpecs | null;
  quoteRate: CurrencyRateRecord | null;
}

function resolveSpecs(
  instrument: InstrumentDefinition,
  confirmedSpecs: ConfirmedInstrumentSpecs | null | undefined
): { specs: ResolvedContractSpecs | null; error: ValidationIssue | null } {
  if (instrument.verificationState === 'requires_confirmation') {
    if (!confirmedSpecs || !confirmedSpecs.confirmed) {
      return {
        specs: null,
        error: {
          code: 'GOLD_SPECS_UNVERIFIED',
          severity: 'error',
          field: 'confirmedSpecs',
          message:
            instrument.id === 'XAU/USD'
              ? 'Gold calculation unavailable: contract specifications require verification.'
              : `${instrument.id} calculation unavailable: contract specifications require verification.`,
        },
      };
    }

    const parsedConfirmed = ConfirmedInstrumentSpecsSchema.safeParse(confirmedSpecs);
    if (!parsedConfirmed.success) {
      return {
        specs: null,
        error: {
          code: 'GOLD_SPECS_UNVERIFIED',
          severity: 'error',
          field: 'confirmedSpecs',
          message:
            instrument.id === 'XAU/USD'
              ? 'Gold calculation unavailable: contract specifications require verification.'
              : `${instrument.id} calculation unavailable: contract specifications require verification.`,
        },
      };
    }

    return {
      specs: {
        contractSize: parsedConfirmed.data.contractSize,
        pipSize: parsedConfirmed.data.pipSize,
        tickSize: parsedConfirmed.data.tickSize,
        volumeStep: parsedConfirmed.data.volumeStep,
        minVolume: parsedConfirmed.data.minVolume,
        maxVolume: instrument.maxVolume ?? '200',
        isUserConfirmed: true,
      },
      error: null,
    };
  }

  if (
    instrument.verificationState === 'missing' ||
    !instrument.contractSize ||
    !instrument.pipSize ||
    !instrument.tickSize ||
    !instrument.minVolume ||
    !instrument.maxVolume ||
    !instrument.volumeStep
  ) {
    return {
      specs: null,
      error: {
        code: 'MISSING_SPECIFICATION',
        severity: 'error',
        field: 'instrumentId',
        message: `Calculation unavailable: contract specifications for "${instrument.id}" are missing.`,
      },
    };
  }

  if (confirmedSpecs?.confirmed) {
    const parsedConfirmed = ConfirmedInstrumentSpecsSchema.safeParse(confirmedSpecs);
    if (parsedConfirmed.success) {
      return {
        specs: {
          contractSize: parsedConfirmed.data.contractSize,
          pipSize: parsedConfirmed.data.pipSize,
          tickSize: parsedConfirmed.data.tickSize,
          volumeStep: parsedConfirmed.data.volumeStep,
          minVolume: parsedConfirmed.data.minVolume,
          maxVolume: instrument.maxVolume,
          isUserConfirmed: true,
        },
        error: null,
      };
    }
  }

  return {
    specs: {
      contractSize: instrument.contractSize,
      pipSize: instrument.pipSize,
      tickSize: instrument.tickSize,
      volumeStep: instrument.volumeStep,
      minVolume: instrument.minVolume,
      maxVolume: instrument.maxVolume,
      isUserConfirmed: false,
    },
    error: null,
  };
}

export function validateLotCalculation(
  input: LotCalculationInput,
  customInstruments?: InstrumentDefinition[],
  nowIso: string = new Date().toISOString()
): LotValidationOutcome {
  const issues: ValidationIssue[] = [];

  // 1. Structural & numeric input validation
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

  let resolvedSpecs: ResolvedContractSpecs | null = null;

  if (!instrument) {
    issues.push({
      code: 'MISSING_SPECIFICATION',
      severity: 'error',
      field: 'instrumentId',
      message: `Specifications for "${input.instrumentId}" are unavailable; calculation cannot be verified.`,
    });
  } else {
    const specResolution = resolveSpecs(instrument, input.confirmedSpecs);
    if (specResolution.error) {
      issues.push(specResolution.error);
    } else if (specResolution.specs) {
      resolvedSpecs = specResolution.specs;
      if (resolvedSpecs.isUserConfirmed) {
        issues.push({
          code: 'USER_CONFIRMED_SPECIFICATION',
          severity: 'warning',
          field: 'confirmedSpecs',
          message: `Using user-confirmed contract specifications (${resolvedSpecs.contractSize} units/lot, pip ${resolvedSpecs.pipSize}, tick ${resolvedSpecs.tickSize}, step ${resolvedSpecs.volumeStep}).`,
        });
      } else {
        issues.push({
          code: 'STANDARD_FX_ASSUMPTION',
          severity: 'warning',
          field: 'instrumentId',
          message: `Standard 100,000-unit contract and 0.01 volume increment assumed (estimated — broker contract sizes and increments vary). Excludes spread, commission, and slippage.`,
        });
      }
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
        message: `Risking ${input.riskPercent}% on a single trade exceeds typical 0.5%–2% guidelines.`,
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
    const accountUpper = input.accountCurrency.toUpperCase();
    const quoteUpper = instrument.quoteCurrency.toUpperCase();
    const differs = accountUpper !== quoteUpper;

    const resolution = resolveConversionRate({
      fromCurrency: quoteUpper,
      toCurrency: accountUpper,
      instrumentBaseCurrency: instrument.baseCurrency,
      instrumentQuoteCurrency: quoteUpper,
      entryPrice: validEntry ? input.entryPrice : undefined,
      suppliedRate: input.quoteToAccountRate ?? null,
      fallbackTimestamp: nowIso,
    });

    if (resolution.resolved) {
      quoteRate = resolution.resolved;

      if (quoteRate.sourceMode === 'manual') {
        issues.push({
          code: 'MANUAL_CONVERSION_RATE',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Conversion rate ${quoteRate.fromCurrency} → ${quoteRate.toCurrency} (${quoteRate.rate}) is a user-provided estimate.`,
        });
      } else if (quoteRate.sourceMode === 'delayed_api') {
        issues.push({
          code: 'DELAYED_CONVERSION_RATE',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Account currency (${accountUpper}) differs from pip currency (${quoteUpper}). Using delayed ECB reference rate (not a live quote).`,
        });
      } else if (differs && quoteRate.sourceMode === 'derived_from_entry') {
        issues.push({
          code: 'DERIVED_CONVERSION_RATE',
          severity: 'warning',
          field: 'entryPrice',
          message: `Account currency (${accountUpper}) differs from pip currency (${quoteUpper}). Conversion rate derived mathematically from Entry Price (1 / ${input.entryPrice}).`,
        });
      }
    } else if (resolution.missingPair) {
      issues.push({
        code: 'MISSING_CONVERSION_RATE',
        severity: 'error',
        field: 'quoteToAccountRate',
        message:
          accountUpper === 'NGN'
            ? `Account currency (NGN) differs from pip currency (${quoteUpper}). Enter a verified or manual ${quoteUpper} → NGN conversion rate (user-provided estimate) to calculate.`
            : `Account currency (${accountUpper}) differs from pip currency (${quoteUpper}). Fetch a delayed ECB rate or enter a manual ${quoteUpper} → ${accountUpper} conversion rate.`,
      });
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return {
    canCalculate: !hasError,
    issues,
    instrument,
    resolvedSpecs,
    quoteRate,
  };
}
