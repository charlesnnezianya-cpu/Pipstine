import Decimal from 'decimal.js';
import {
  InstrumentDefinition,
  LotCalculationInput,
  LotCalculationResult,
  RateSourceMode,
  ValidationIssue,
  ValueProvenanceLabel,
} from '../domain/types.ts';
import { validateLotCalculation } from './validator.ts';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

function formatFixed(val: Decimal, decimals: number): string {
  return val.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
}

function getRateProvenanceLabel(mode: RateSourceMode): ValueProvenanceLabel {
  switch (mode) {
    case 'identity':
    case 'derived_from_entry':
      return 'Verified';
    case 'delayed_api':
      return 'Estimated';
    case 'manual':
      return 'User-provided estimate';
  }
}

export function calculateLotSize(
  input: LotCalculationInput,
  customInstruments?: InstrumentDefinition[],
  nowIso: string = new Date().toISOString()
): LotCalculationResult {
  const validation = validateLotCalculation(input, customInstruments, nowIso);
  const issues: ValidationIssue[] = [...validation.issues];

  if (
    !validation.canCalculate ||
    !validation.instrument ||
    !validation.resolvedSpecs ||
    !validation.quoteRate
  ) {
    return {
      valid: false,
      canCalculate: false,
      issues,
      output: null,
      instrument: validation.instrument,
    };
  }

  const inst = validation.instrument;
  const specs = validation.resolvedSpecs;
  const quoteRate = validation.quoteRate;

  const balance = new Decimal(input.accountBalance);
  const entry = new Decimal(input.entryPrice);
  const stopLoss = new Decimal(input.stopLossPrice);
  const contractSize = new Decimal(specs.contractSize);
  const pipSize = new Decimal(specs.pipSize);
  const minVolume = new Decimal(specs.minVolume);
  const maxVolume = new Decimal(specs.maxVolume);
  const volumeStep = new Decimal(specs.volumeStep);
  const quoteToAccount = new Decimal(quoteRate.rate);

  // 1. Risk budget in Account Currency
  const requestedRiskBudget =
    input.riskMode === 'percentage'
      ? balance.mul(new Decimal(input.riskPercent).div(100))
      : new Decimal(input.fixedRiskAmount);

  // 2. Stop-loss distance in price & pips
  const slPriceDistance = entry.minus(stopLoss).abs();
  const stopLossPips = slPriceDistance.div(pipSize);

  // 3. Monetary pip value & SL loss per 1.00 lot in Account Currency
  const pipValuePerLotAccount = contractSize.mul(pipSize).mul(quoteToAccount);
  const lossPerLotAccount = slPriceDistance.mul(contractSize).mul(quoteToAccount);

  if (lossPerLotAccount.lte(0)) {
    issues.push({
      code: 'ZERO_RISK_PER_LOT',
      severity: 'error',
      message: 'Calculated stop-loss risk per lot must be greater than zero.',
    });
    return {
      valid: false,
      canCalculate: false,
      issues,
      output: null,
      instrument: inst,
    };
  }

  // 4. Raw lot size & strict downward rounding to supported volume increment
  const rawUnroundedLots = requestedRiskBudget.div(lossPerLotAccount);
  let steppedLots = rawUnroundedLots
    .div(volumeStep)
    .toDecimalPlaces(18, Decimal.ROUND_HALF_UP)
    .floor()
    .mul(volumeStep);

  let cappedAtMaxVolume = false;
  if (steppedLots.gt(maxVolume)) {
    steppedLots = maxVolume;
    cappedAtMaxVolume = true;
    issues.push({
      code: 'VOLUME_CAPPED_AT_MAX',
      severity: 'warning',
      message: `Calculated lot size (${formatFixed(rawUnroundedLots, 4)}) exceeds maximum single-ticket volume (${maxVolume.toString()} lots) and was capped at ${maxVolume.toString()} lots.`,
    });
  }

  const belowMinVolume = steppedLots.lt(minVolume);
  if (belowMinVolume) {
    steppedLots = new Decimal(0);
    issues.push({
      code: 'BELOW_MINIMUM_VOLUME',
      severity: 'error',
      message: `Risk budget (${formatFixed(requestedRiskBudget, 2)} ${input.accountCurrency}) yields ${formatFixed(rawUnroundedLots, 4)} lots, which is below minimum volume (${minVolume.toString()} lots). Lot size is never rounded upward above your risk budget.`,
    });
  }

  // 5. Actual post-rounding money at risk & risk percentage
  const moneyAtRisk = steppedLots.mul(lossPerLotAccount);
  const actualRiskPercent = moneyAtRisk.div(balance).mul(100);
  const positionUnits = steppedLots.mul(contractSize);

  // 6. Optional Take-Profit distance & Risk-to-Reward ratio
  let takeProfitPips: string | null = null;
  let riskRewardRatio: string | null = null;
  let potentialProfitAccount: string | null = null;

  if (
    input.takeProfitPrice &&
    /^\d+(\.\d+)?$/.test(input.takeProfitPrice) &&
    new Decimal(input.takeProfitPrice).gt(0) &&
    !belowMinVolume
  ) {
    const tp = new Decimal(input.takeProfitPrice);
    const tpPriceDistance = tp.minus(entry).abs();
    const tpPips = tpPriceDistance.div(pipSize);
    const profit = steppedLots
      .mul(tpPriceDistance)
      .mul(contractSize)
      .mul(quoteToAccount);

    takeProfitPips = formatFixed(tpPips, 1);
    potentialProfitAccount = formatFixed(profit, 2);

    if (moneyAtRisk.gt(0)) {
      riskRewardRatio = formatFixed(profit.div(moneyAtRisk), 2);
    }
  }

  const specProvenance: ValueProvenanceLabel = specs.isUserConfirmed
    ? 'User-confirmed'
    : 'Estimated';

  const hasError = issues.some((i) => i.severity === 'error');

  return {
    valid: !hasError,
    canCalculate: true,
    issues,
    instrument: inst,
    output: {
      recommendedLots: formatFixed(steppedLots, inst.volumePrecision),
      rawUnroundedLots: formatFixed(rawUnroundedLots, 4),
      positionUnits: positionUnits
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toString(),
      moneyAtRisk: formatFixed(moneyAtRisk, 2),
      actualRiskPercent: formatFixed(actualRiskPercent, 2),
      requestedRiskBudget: formatFixed(requestedRiskBudget, 2),
      stopLossPips: formatFixed(stopLossPips, 1),
      takeProfitPips,
      riskRewardRatio,
      pipValuePerLotAccount: formatFixed(pipValuePerLotAccount, 4),
      potentialProfitAccount,
      quoteToAccountRateUsed: quoteRate,
      belowMinVolume,
      cappedAtMaxVolume,
      transparency: {
        contractSizeUsed: `${specs.contractSize} ${inst.baseCurrency}/lot`,
        contractSizeProvenance: specProvenance,
        pipSizeUsed: specs.pipSize,
        pipSizeProvenance: specProvenance,
        volumeStepUsed: `${specs.volumeStep} lots`,
        volumeStepProvenance: specProvenance,
        conversionRateUsed: quoteRate.rate,
        conversionRatePair: `${quoteRate.fromCurrency} → ${quoteRate.toCurrency}`,
        conversionRateProvenance: getRateProvenanceLabel(quoteRate.sourceMode),
        conversionRateSource: quoteRate.provider,
        conversionRateTimestamp: quoteRate.timestamp,
        accountDiffersFromQuoteCurrency:
          input.accountCurrency.toUpperCase() !==
          inst.quoteCurrency.toUpperCase(),
      },
    },
  };
}
