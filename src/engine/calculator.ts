import Decimal from 'decimal.js';
import {
  InstrumentDefinition,
  LotCalculationInput,
  LotCalculationResult,
  ValidationIssue,
} from '../domain/types.ts';
import { validateLotCalculation } from './validator.ts';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

function formatFixed(val: Decimal, decimals: number): string {
  return val.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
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
  const quoteRate = validation.quoteRate;

  const balance = new Decimal(input.accountBalance);
  const entry = new Decimal(input.entryPrice);
  const stopLoss = new Decimal(input.stopLossPrice);
  const contractSize = new Decimal(inst.contractSize!);
  const pipSize = new Decimal(inst.pipSize!);
  const minVolume = new Decimal(inst.minVolume!);
  const maxVolume = new Decimal(inst.maxVolume!);
  const volumeStep = new Decimal(inst.volumeStep!);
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
  // Normalize 1e-18 repeating-decimal ULP artifacts before flooring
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
    const profit = steppedLots.mul(tpPriceDistance).mul(contractSize).mul(quoteToAccount);

    takeProfitPips = formatFixed(tpPips, 1);
    potentialProfitAccount = formatFixed(profit, 2);

    if (moneyAtRisk.gt(0)) {
      riskRewardRatio = formatFixed(profit.div(moneyAtRisk), 2);
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');

  return {
    valid: !hasError,
    canCalculate: true,
    issues,
    instrument: inst,
    output: {
      recommendedLots: formatFixed(steppedLots, inst.volumePrecision),
      rawUnroundedLots: formatFixed(rawUnroundedLots, 4),
      positionUnits: positionUnits.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toString(),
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
    },
  };
}
