import Decimal, { parsePositiveDecimal } from './decimal.ts';
import {
  CurrencyRateRecord,
  InstrumentDefinition,
  PositionCalculationInput,
  ResolvedSpecification,
  ValidationIssue,
} from '../domain/types.ts';
import {
  getInstrumentById,
  SUPPORTED_ACCOUNT_CURRENCIES,
} from '../registry/instruments.ts';
import { PositionCalculationInputSchema } from '../validation/schemas.ts';
import { resolveConversionRate } from './currency.ts';

export interface ValidationOutcome {
  canCalculate: boolean;
  issues: ValidationIssue[];
  instrument: InstrumentDefinition | null;
  resolvedSpec: ResolvedSpecification | null;
  profitRate: CurrencyRateRecord | null;
  commissionRate: CurrencyRateRecord | null;
}

function isPositiveFiniteDecimal(val: string | undefined | null): boolean {
  return parsePositiveDecimal(val) !== null;
}

function countDecimals(val: string): number {
  const parts = val.trim().split('.');
  return parts.length === 2 ? parts[1].length : 0;
}

function resolveInstrumentSpecification(
  instrument: InstrumentDefinition,
  input: PositionCalculationInput
): { spec: ResolvedSpecification | null; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  const overrides = input.specificationOverrides ?? null;

  const requestedProfileId = overrides?.selectedProfileId?.trim();
  const matchedRequestedProfile = requestedProfileId
    ? instrument.profiles.find((p) => p.profileId === requestedProfileId)
    : undefined;

  if (requestedProfileId && !matchedRequestedProfile && instrument.profiles.length > 0) {
    issues.push({
      code: 'UNKNOWN_SPECIFICATION_PROFILE',
      severity: 'error',
      field: 'specificationOverrides.selectedProfileId',
      message: `Specification profile "${requestedProfileId}" is not recognized for ${instrument.id}. Select a valid provider profile or clear the selection.`,
    });
    return { spec: null, issues };
  }

  const selectedProfile =
    matchedRequestedProfile ??
    (!instrument.requiresSpecificationConfirmation
      ? instrument.profiles[0]
      : undefined);

  const hasCustomOverrideValues = Boolean(
    overrides &&
      (overrides.contractSize?.trim() ||
        overrides.tickSize?.trim() ||
        overrides.volumeStep?.trim() ||
        overrides.volumeMin?.trim() ||
        overrides.tickValueOverride?.trim() ||
        overrides.pointSize?.trim() ||
        overrides.pipSize?.trim())
  );

  // Manual-only instruments (no built-in profile) require valid manual specification fields
  if (instrument.profiles.length === 0) {
    const missingFields: string[] = [];
    if (!overrides?.contractSize?.trim()) missingFields.push('Contract Size');
    if (!overrides?.tickSize?.trim()) missingFields.push('Tick Size');
    if (!overrides?.volumeStep?.trim()) missingFields.push('Volume Increment');
    if (!overrides?.volumeMin?.trim()) missingFields.push('Minimum Volume');

    if (missingFields.length > 0 || overrides?.confirmed === false) {
      issues.push({
        code: 'MANUAL_SPECIFICATION_REQUIRED',
        severity: 'error',
        field: 'specificationOverrides',
        message:
          missingFields.length > 0
            ? `${instrument.displayName} (${instrument.id}) requires manual specification in Trading Costs & Custom Options: ${missingFields.join(', ')}.`
            : `${instrument.displayName} (${instrument.id}) manual specification requires confirmation in Trading Costs & Custom Options.`,
      });
      return { spec: null, issues };
    }
  } else if (
    instrument.requiresSpecificationConfirmation &&
    !selectedProfile &&
    !hasCustomOverrideValues
  ) {
    issues.push({
      code: 'SPECIFICATION_CONFIRMATION_REQUIRED',
      severity: 'error',
      field: 'specificationOverrides',
      message: `${instrument.displayName} (${instrument.id}) requires selecting a contract profile or entering manual contract fields.`,
    });
    return { spec: null, issues };
  }

  if (!selectedProfile && !hasCustomOverrideValues) {
    issues.push({
      code: 'MISSING_SPECIFICATION',
      severity: 'error',
      field: 'instrumentId',
      message: `Contract specifications for ${instrument.id} are missing or unsupported.`,
    });
    return { spec: null, issues };
  }

  const hasExplicitContractSize = overrides?.contractSize !== undefined;
  const contractSize = hasExplicitContractSize
    ? overrides!.contractSize!.trim()
    : selectedProfile?.contractSize || '';
  const parsedContractSize = parsePositiveDecimal(contractSize);
  const isContractSizeModified = hasExplicitContractSize
    ? !selectedProfile ||
      !parsedContractSize ||
      !parsedContractSize.eq(new Decimal(selectedProfile.contractSize))
    : false;

  const tickSize =
    overrides?.tickSize?.trim() || selectedProfile?.tickSize || '';
  const hasSizeOrTickOverride = Boolean(
    isContractSizeModified || overrides?.tickSize?.trim()
  );
  const tickValueOverride =
    overrides?.tickValueOverride?.trim() ||
    (!hasSizeOrTickOverride ? selectedProfile?.tickValueOverride : null) ||
    null;
  const pipSize =
    instrument.category === 'forex'
      ? overrides?.pipSize?.trim() || selectedProfile?.pipSize || null
      : null;
  const pointSize =
    instrument.category === 'forex'
      ? null
      : overrides?.pointSize?.trim() || selectedProfile?.pointSize || '1';
  const profitCurrency = (
    overrides?.profitCurrency?.trim() ||
    selectedProfile?.profitCurrency ||
    instrument.profitCurrency
  ).toUpperCase();
  const volumeStep =
    overrides?.volumeStep?.trim() || selectedProfile?.volumeStep || '';
  const volumeMin =
    overrides?.volumeMin?.trim() || selectedProfile?.volumeMin || volumeStep;
  const volumeMax = selectedProfile?.volumeMax || '500';

  if (!isPositiveFiniteDecimal(contractSize)) {
    issues.push({
      code: 'INVALID_CONTRACT_SIZE',
      severity: 'error',
      field: 'specificationOverrides.contractSize',
      message: 'Contract size must be a positive finite number.',
    });
  }
  if (!isPositiveFiniteDecimal(tickSize)) {
    issues.push({
      code: 'INVALID_TICK_SIZE',
      severity: 'error',
      field: 'specificationOverrides.tickSize',
      message: 'Tick size must be a positive finite number.',
    });
  }
  if (!isPositiveFiniteDecimal(volumeStep)) {
    issues.push({
      code: 'INVALID_VOLUME_INCREMENT',
      severity: 'error',
      field: 'specificationOverrides.volumeStep',
      message: 'Volume increment must be a positive finite number.',
    });
  }
  if (!isPositiveFiniteDecimal(volumeMin)) {
    issues.push({
      code: 'INVALID_VOLUME_MIN',
      severity: 'error',
      field: 'specificationOverrides.volumeMin',
      message: 'Minimum trade volume must be a positive finite number.',
    });
  }
  if (tickValueOverride && !isPositiveFiniteDecimal(tickValueOverride)) {
    issues.push({
      code: 'INVALID_TICK_VALUE',
      severity: 'error',
      field: 'specificationOverrides.tickValueOverride',
      message: 'Tick value override must be a positive finite number.',
    });
  }
  if (pipSize !== null && !isPositiveFiniteDecimal(pipSize)) {
    issues.push({
      code: 'INVALID_PIP_SIZE',
      severity: 'error',
      field: 'specificationOverrides.pipSize',
      message: 'Pip size must be a positive finite number.',
    });
  }
  if (pointSize && !isPositiveFiniteDecimal(pointSize)) {
    issues.push({
      code: 'INVALID_POINT_SIZE',
      severity: 'error',
      field: 'specificationOverrides.pointSize',
      message: 'Point size must be a positive finite number.',
    });
  }
  if (!/^[A-Z]{3,5}$/.test(profitCurrency)) {
    issues.push({
      code: 'INVALID_PROFIT_CURRENCY',
      severity: 'error',
      field: 'specificationOverrides.profitCurrency',
      message: `Profit currency "${profitCurrency}" must be a valid 3-to-5 letter currency code.`,
    });
  }
  if (
    isPositiveFiniteDecimal(volumeMin) &&
    isPositiveFiniteDecimal(volumeMax) &&
    new Decimal(volumeMin).gt(new Decimal(volumeMax))
  ) {
    issues.push({
      code: 'INVALID_VOLUME_BOUNDS',
      severity: 'error',
      field: 'specificationOverrides.volumeMin',
      message: `Minimum volume (${volumeMin}) cannot exceed maximum volume (${volumeMax}).`,
    });
  }

  if (issues.some((i) => i.severity === 'error')) {
    return { spec: null, issues };
  }

  if (pipSize && new Decimal(tickSize).gt(new Decimal(pipSize))) {
    issues.push({
      code: 'TICK_EXCEEDS_PIP_SIZE',
      severity: 'warning',
      field: 'specificationOverrides.tickSize',
      message: `Tick size (${tickSize}) is larger than pip size (${pipSize}). Verify instrument tick/pip convention.`,
    });
  }

  const derivedTickVal = new Decimal(contractSize).mul(new Decimal(tickSize));
  const tickValueProfitCurrency = tickValueOverride ?? derivedTickVal.toString();
  const pointValueProfitCurrency = pointSize
    ? new Decimal(tickValueProfitCurrency)
        .mul(new Decimal(pointSize))
        .div(new Decimal(tickSize))
        .toString()
    : null;
  const volumePrecision = new Decimal(volumeStep).decimalPlaces();

  const isCustomModified = Boolean(
    isContractSizeModified ||
      (overrides &&
        (overrides.tickSize?.trim() ||
          overrides.volumeStep?.trim() ||
          overrides.volumeMin?.trim() ||
          overrides.tickValueOverride?.trim() ||
          overrides.pointSize?.trim() ||
          overrides.pipSize?.trim() ||
          overrides.profitCurrency?.trim()))
  );

  // Never mark unverified or user-entered specs as verified
  const verificationStatus = isCustomModified
    ? 'user_entered'
    : selectedProfile?.verificationStatus ?? 'user_entered';

  return {
    spec: {
      instrumentId: instrument.id,
      category: instrument.category,
      profileLabel: isCustomModified
        ? selectedProfile
          ? `${selectedProfile.label} (Custom overrides)`
          : 'Manual user specification'
        : selectedProfile?.label ?? 'Manual user specification',
      providerName: isCustomModified
        ? 'User-entered manual configuration'
        : selectedProfile?.providerName ?? 'User-entered manual configuration',
      instrumentSymbol: selectedProfile?.instrumentSymbol ?? instrument.symbol,
      contractSize,
      contractUnit: selectedProfile?.contractUnit ?? 'units',
      tickSize,
      tickValueProfitCurrency,
      tickValueDerived: !tickValueOverride,
      pipSize,
      pointSize,
      pointValueProfitCurrency,
      profitCurrency,
      pricePrecision: selectedProfile?.pricePrecision ?? instrument.priceDecimals,
      volumeMin,
      volumeMax,
      volumeStep,
      volumePrecision,
      marginMethod:
        selectedProfile?.marginMethod ?? 'Venue-specific margin requirement',
      authoritativeSource: isCustomModified
        ? 'User-entered manual specification'
        : selectedProfile?.authoritativeSource ?? 'User-entered manual specification',
      sourceReference: isCustomModified
        ? 'Entered manually by operator (unverified)'
        : selectedProfile?.sourceReference ?? 'User-entered manual specification',
      sourceUrl: isCustomModified ? null : selectedProfile?.sourceUrl ?? null,
      lastVerificationDate: isCustomModified
        ? 'User-entered'
        : selectedProfile?.lastVerificationDate ?? 'User-entered',
      version: isCustomModified
        ? 'user-manual'
        : selectedProfile?.version ?? 'user-manual',
      verificationStatus,
      previousVersions: selectedProfile?.previousVersions ?? [],
    },
    issues,
  };
}

export function validatePositionCalculation(
  input: PositionCalculationInput,
  customInstruments?: InstrumentDefinition[],
  nowIso: string = new Date().toISOString()
): ValidationOutcome {
  const issues: ValidationIssue[] = [];

  // 1. Zod schema validation
  const parsed = PositionCalculationInputSchema.safeParse(input);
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
  const normalizedAccountCurrency = input.accountCurrency.trim().toUpperCase();
  if (
    !SUPPORTED_ACCOUNT_CURRENCIES.includes(
      normalizedAccountCurrency as (typeof SUPPORTED_ACCOUNT_CURRENCIES)[number]
    )
  ) {
    issues.push({
      code: 'UNSUPPORTED_ACCOUNT_CURRENCY',
      severity: 'error',
      field: 'accountCurrency',
      message: `Account currency "${input.accountCurrency}" is not supported.`,
    });
  }

  const calculationMethod = input.calculationMethod ?? 'entry_price';

  // 3. Numerical precision warnings (> 8 decimals) on active method inputs
  const precisionFields =
    calculationMethod === 'pips'
      ? ([
          ['stopLossPips', input.stopLossPips],
          ['takeProfitPips', input.takeProfitPips],
        ] as const)
      : ([
          ['entryPrice', input.entryPrice],
          ['stopLossPrice', input.stopLossPrice],
          ['takeProfitPrice', input.takeProfitPrice],
        ] as const);

  for (const [field, val] of precisionFields) {
    if (val && countDecimals(val) > 8) {
      issues.push({
        code: 'EXCESSIVE_PRICE_PRECISION',
        severity: 'warning',
        field,
        message: `${field} has ${countDecimals(val)} decimal places; verify quote precision.`,
      });
    }
  }

  // 4. Stale, delayed, or invalid market price timestamp detection (when supplied)
  if (input.priceTimestamp && input.priceTimestamp.trim()) {
    const quoteTime = Date.parse(input.priceTimestamp.trim());
    const now = Date.parse(nowIso);
    if (Number.isNaN(quoteTime)) {
      issues.push({
        code: 'INVALID_PRICE_TIMESTAMP',
        severity: 'warning',
        field: 'priceTimestamp',
        message: `Market price timestamp "${input.priceTimestamp}" could not be parsed as a valid date/time.`,
      });
    } else if (!Number.isNaN(now)) {
      const ageMinutes = (now - quoteTime) / (60 * 1000);
      if (ageMinutes > 15) {
        issues.push({
          code: 'STALE_MARKET_DATA',
          severity: 'warning',
          field: 'entryPrice',
          message: `Market price timestamp is ${Math.round(ageMinutes)} minutes old (stale quote warning).`,
        });
      } else if (input.priceSourceMode === 'delayed') {
        issues.push({
          code: 'DELAYED_MARKET_DATA',
          severity: 'warning',
          field: 'entryPrice',
          message: `Using delayed market quote (${Math.max(1, Math.round(ageMinutes))} min old — verify against live broker price).`,
        });
      }
    }
  }

  // 5. Instrument lookup & specification verification
  const normalizedInstrumentId = input.instrumentId.trim();
  const instrument =
    (customInstruments
      ? customInstruments.find((i) => i.id === normalizedInstrumentId)
      : getInstrumentById(normalizedInstrumentId)) ?? null;

  let resolvedSpec: ResolvedSpecification | null = null;
  if (!instrument) {
    issues.push({
      code: 'UNSUPPORTED_INSTRUMENT',
      severity: 'error',
      field: 'instrumentId',
      message: `Instrument "${input.instrumentId}" is not registered or unsupported.`,
    });
  } else {
    if (instrument.category !== input.category) {
      issues.push({
        code: 'CATEGORY_MISMATCH',
        severity: 'error',
        field: 'category',
        message: `Instrument ${instrument.id} belongs to ${instrument.category}, not ${input.category}.`,
      });
    }
    const specOutcome = resolveInstrumentSpecification(instrument, input);
    issues.push(...specOutcome.issues);
    resolvedSpec = specOutcome.spec;
  }

  // 6. Risk budget validation
  if (input.riskMode === 'percentage') {
    const riskPercentDec = parsePositiveDecimal(input.riskPercent);
    if (!riskPercentDec) {
      issues.push({
        code: 'INVALID_RISK_PERCENT',
        severity: 'error',
        field: 'riskPercent',
        message: 'Risk percentage must be greater than 0%.',
      });
    } else if (riskPercentDec.gt(100)) {
      issues.push({
        code: 'RISK_PERCENT_EXCEEDS_100',
        severity: 'error',
        field: 'riskPercent',
        message: 'Risk percentage cannot exceed 100% of account balance.',
      });
    } else if (riskPercentDec.gt(5)) {
      issues.push({
        code: 'HIGH_RISK_WARNING',
        severity: 'warning',
        field: 'riskPercent',
        message: `Risking ${input.riskPercent.trim()}% on a single trade exceeds typical 0.5%–2% risk guidelines.`,
      });
    }
  } else {
    if (!isPositiveFiniteDecimal(input.fixedRiskAmount)) {
      issues.push({
        code: 'INVALID_FIXED_RISK',
        severity: 'error',
        field: 'fixedRiskAmount',
        message: 'Fixed monetary risk must be greater than zero.',
      });
    } else if (
      isPositiveFiniteDecimal(input.accountBalance) &&
      new Decimal(input.fixedRiskAmount.trim()).gt(
        new Decimal(input.accountBalance.trim())
      )
    ) {
      issues.push({
        code: 'FIXED_RISK_EXCEEDS_BALANCE',
        severity: 'error',
        field: 'fixedRiskAmount',
        message: `Fixed monetary risk (${input.fixedRiskAmount.trim()} ${normalizedAccountCurrency}) cannot exceed account balance (${input.accountBalance.trim()} ${normalizedAccountCurrency}).`,
      });
    }
  }

  // 7. Entry / Stop-Loss / Take-Profit validation for active calculation method
  const validEntry = isPositiveFiniteDecimal(input.entryPrice);

  if (calculationMethod === 'pips') {
    const rawSlPips = input.stopLossPips?.trim() ?? '';
    const rawTpPips = input.takeProfitPips?.trim() ?? '';
    const distanceLabel =
      instrument?.distanceUnit === 'point'
        ? 'points'
        : instrument?.distanceUnit === 'tick'
          ? 'ticks'
          : 'pips';

    if (!rawSlPips) {
      issues.push({
        code: 'STOP_LOSS_PIPS_REQUIRED',
        severity: 'error',
        field: 'stopLossPips',
        message: `Stop-loss distance in ${distanceLabel} is required.`,
      });
    } else if (!isPositiveFiniteDecimal(rawSlPips)) {
      issues.push({
        code: 'INVALID_STOP_LOSS_PIPS',
        severity: 'error',
        field: 'stopLossPips',
        message: `Stop-loss (${distanceLabel}) must be a finite positive number greater than zero.`,
      });
    }

    if (rawTpPips && !isPositiveFiniteDecimal(rawTpPips)) {
      issues.push({
        code: 'INVALID_TAKE_PROFIT_PIPS',
        severity: 'error',
        field: 'takeProfitPips',
        message: `Take-profit (${distanceLabel}) must be a positive number when provided.`,
      });
    }
  } else {
    const rawEntry = input.entryPrice?.trim() ?? '';
    const rawSl = input.stopLossPrice?.trim() ?? '';
    const rawTp = input.takeProfitPrice?.trim() ?? '';
    const validSl = isPositiveFiniteDecimal(rawSl);

    if (!rawEntry) {
      issues.push({
        code: 'ENTRY_PRICE_REQUIRED',
        severity: 'error',
        field: 'entryPrice',
        message: 'Entry price is required.',
      });
    } else if (!validEntry) {
      issues.push({
        code: 'INVALID_ENTRY_PRICE',
        severity: 'error',
        field: 'entryPrice',
        message: 'Entry price must be a finite positive number greater than zero.',
      });
    }

    if (!rawSl) {
      issues.push({
        code: 'STOP_LOSS_REQUIRED',
        severity: 'error',
        field: 'stopLossPrice',
        message: 'Stop-loss price is required.',
      });
    } else if (!validSl) {
      issues.push({
        code: 'INVALID_STOP_LOSS_PRICE',
        severity: 'error',
        field: 'stopLossPrice',
        message:
          'Stop-loss price must be a finite positive number greater than zero.',
      });
    }

    if (rawTp && !isPositiveFiniteDecimal(rawTp)) {
      issues.push({
        code: 'INVALID_TAKE_PROFIT_PRICE',
        severity: 'error',
        field: 'takeProfitPrice',
        message:
          'Take-profit price must be a positive number when provided.',
      });
    }

    if (validEntry && validSl) {
      const entry = new Decimal(rawEntry);
      const sl = new Decimal(rawSl);

      if (entry.eq(sl)) {
        issues.push({
          code: 'ZERO_STOP_LOSS_DISTANCE',
          severity: 'error',
          field: 'stopLossPrice',
          message: 'Stop-loss price cannot equal entry price.',
        });
      } else if (input.direction === 'buy' && sl.gt(entry)) {
        issues.push({
          code: 'INVALID_BUY_STOP_LOSS',
          severity: 'error',
          field: 'stopLossPrice',
          message: `Invalid Stop-Loss for Buy position: ${rawSl} must be below Entry Price (${rawEntry}).`,
        });
      } else if (input.direction === 'sell' && sl.lt(entry)) {
        issues.push({
          code: 'INVALID_SELL_STOP_LOSS',
          severity: 'error',
          field: 'stopLossPrice',
          message: `Invalid Stop-Loss for Sell position: ${rawSl} must be above Entry Price (${rawEntry}).`,
        });
      }

      if (rawTp && isPositiveFiniteDecimal(rawTp)) {
        const tp = new Decimal(rawTp);
        if (input.direction === 'buy' && tp.lte(entry)) {
          issues.push({
            code: 'INVALID_BUY_TAKE_PROFIT',
            severity: 'error',
            field: 'takeProfitPrice',
            message: `Invalid Take-Profit for Buy position: ${rawTp} must be above Entry Price (${rawEntry}).`,
          });
        } else if (input.direction === 'sell' && tp.gte(entry)) {
          issues.push({
            code: 'INVALID_SELL_TAKE_PROFIT',
            severity: 'error',
            field: 'takeProfitPrice',
            message: `Invalid Take-Profit for Sell position: ${rawTp} must be below Entry Price (${rawEntry}).`,
          });
        }
      }
    }
  }

  // 8. Currency Conversion Resolution (Profit Currency -> Account Currency)
  let profitRate: CurrencyRateRecord | null = null;
  let commissionRate: CurrencyRateRecord | null = null;
  const entryPriceForConversion =
    calculationMethod === 'entry_price' && validEntry
      ? input.entryPrice
      : undefined;

  if (instrument) {
    const accountUpper = normalizedAccountCurrency;
    const profitUpper = (
      resolvedSpec?.profitCurrency ||
      input.specificationOverrides?.profitCurrency?.trim() ||
      instrument.profitCurrency
    ).toUpperCase();

    const rateRes = resolveConversionRate({
      fromCurrency: profitUpper,
      toCurrency: accountUpper,
      instrumentBaseCurrency: instrument.baseCurrency,
      instrumentQuoteCurrency: instrument.quoteCurrency,
      entryPrice: entryPriceForConversion,
      suppliedRate: input.quoteToAccountRate ?? null,
      crossLegs: input.crossConversionLegs ?? [],
      nowIso,
    });

    if (rateRes.resolved) {
      profitRate = rateRes.resolved;

      if (
        profitRate.sourceMode !== 'identity' &&
        profitRate.sourceMode !== 'derived_from_entry' &&
        Number.isNaN(Date.parse(profitRate.timestamp))
      ) {
        issues.push({
          code: 'INVALID_RATE_TIMESTAMP',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Conversion rate ${profitRate.fromCurrency} → ${profitRate.toCurrency} timestamp could not be parsed as a valid date/time.`,
        });
      }

      if (profitRate.isStale || profitRate.freshnessStatus === 'stale') {
        issues.push({
          code: 'STALE_CONVERSION_RATE',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Conversion rate ${profitRate.fromCurrency} → ${profitRate.toCurrency} (${profitRate.timestamp}) is stale or from a closed market session.`,
        });
      }

      if (profitRate.sourceMode === 'manual') {
        issues.push({
          code: 'MANUAL_CONVERSION_RATE',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Conversion rate ${profitRate.fromCurrency} → ${profitRate.toCurrency} (${profitRate.rate}) is user-provided.`,
        });
      } else if (profitRate.sourceMode === 'delayed_api') {
        issues.push({
          code: 'DELAYED_CONVERSION_RATE',
          severity: 'warning',
          field: 'quoteToAccountRate',
          message: `Using delayed reference rate for ${profitRate.fromCurrency} → ${profitRate.toCurrency} (${profitRate.provider}).`,
        });
      }
    } else if (rateRes.missingPair) {
      issues.push({
        code: 'MISSING_CONVERSION_RATE',
        severity: 'error',
        field: 'quoteToAccountRate',
        message: `Missing conversion rate for ${rateRes.missingPair.fromCurrency} → ${rateRes.missingPair.toCurrency}. Fetch current market rate or enter a manual rate.`,
      });
    }

    // Commission conversion if commission amount is supplied in a different currency
    const commAmount = input.tradingCosts?.commissionPerLot;
    if (commAmount && isPositiveFiniteDecimal(commAmount)) {
      const commCurrency = (
        input.tradingCosts?.commissionCurrency || accountUpper
      ).toUpperCase();
      const commRes = resolveConversionRate({
        fromCurrency: commCurrency,
        toCurrency: accountUpper,
        instrumentBaseCurrency: instrument.baseCurrency,
        instrumentQuoteCurrency: instrument.quoteCurrency,
        entryPrice: entryPriceForConversion,
        suppliedRate:
          input.commissionToAccountRate ??
          (profitRate && profitRate.fromCurrency.toUpperCase() === commCurrency
            ? profitRate
            : input.quoteToAccountRate ?? null),
        crossLegs: input.crossConversionLegs ?? [],
        nowIso,
      });

      if (commRes.resolved) {
        commissionRate = commRes.resolved;
        if (
          commissionRate.sourceMode !== 'identity' &&
          commissionRate.sourceMode !== 'derived_from_entry' &&
          Number.isNaN(Date.parse(commissionRate.timestamp))
        ) {
          issues.push({
            code: 'INVALID_COMMISSION_RATE_TIMESTAMP',
            severity: 'warning',
            field: 'commissionToAccountRate',
            message: `Commission conversion rate ${commissionRate.fromCurrency} → ${commissionRate.toCurrency} timestamp could not be parsed as a valid date/time.`,
          });
        }
        if (commissionRate.isStale) {
          issues.push({
            code: 'STALE_COMMISSION_RATE',
            severity: 'warning',
            field: 'commissionToAccountRate',
            message: `Commission conversion rate ${commissionRate.fromCurrency} → ${commissionRate.toCurrency} timestamp (${commissionRate.timestamp}) is over 24 hours old.`,
          });
        }
      } else if (commRes.missingPair) {
        issues.push({
          code: 'MISSING_COMMISSION_CONVERSION_RATE',
          severity: 'error',
          field: 'commissionToAccountRate',
          message: `Missing conversion rate for commission currency (${commRes.missingPair.fromCurrency} → ${commRes.missingPair.toCurrency}).`,
        });
      }
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return {
    canCalculate: !hasError,
    issues,
    instrument,
    resolvedSpec,
    profitRate,
    commissionRate,
  };
}
