import Decimal, { parsePositiveDecimal } from './decimal.ts';
import {
  InstrumentDefinition,
  PositionCalculationInput,
  PositionCalculationResult,
  ValidationIssue,
} from '../domain/types.ts';
import { computeCommodityDistancesAndValues } from './commodityCalculator.ts';
import { computePerLotTradingCosts } from './costCalculator.ts';
import { computeForexDistancesAndValues } from './forexCalculator.ts';
import { computeIndexDistancesAndValues } from './indexCalculator.ts';
import { computeMetalsDistancesAndValues } from './metalsCalculator.ts';
import { computePositionRiskAndRounding } from './riskCalculator.ts';
import { validatePositionCalculation } from './validator.ts';

export function calculatePositionSizing(
  input: PositionCalculationInput,
  customInstruments?: InstrumentDefinition[],
  nowIso: string = new Date().toISOString()
): PositionCalculationResult {
  const validation = validatePositionCalculation(
    input,
    customInstruments,
    nowIso
  );
  const issues: ValidationIssue[] = [...validation.issues];

  if (
    !validation.canCalculate ||
    !validation.instrument ||
    !validation.resolvedSpec ||
    !validation.profitRate
  ) {
    return {
      valid: false,
      canCalculate: false,
      issues,
      output: null,
      instrument: validation.instrument,
      calculatedAt: nowIso,
    };
  }

  const inst = validation.instrument;
  const spec = validation.resolvedSpec;
  const profitRate = validation.profitRate;

  const calculationMethod = input.calculationMethod ?? 'entry_price';
  const accountBalance = new Decimal(input.accountBalance.trim());

  let entryPrice: Decimal;
  let stopLossPrice: Decimal;
  let takeProfitPrice: Decimal | null;

  if (calculationMethod === 'pips') {
    const unitIncrement =
      inst.distanceUnit === 'pip'
        ? new Decimal(spec.pipSize!)
        : inst.distanceUnit === 'point'
          ? new Decimal(spec.pointSize ?? '1')
          : new Decimal(spec.tickSize);

    const slUnits = new Decimal(input.stopLossPips!.trim());
    entryPrice = new Decimal(0);
    stopLossPrice = slUnits.mul(unitIncrement);

    const tpUnits = parsePositiveDecimal(input.takeProfitPips);
    takeProfitPrice = tpUnits ? tpUnits.mul(unitIncrement) : null;
  } else {
    entryPrice = new Decimal(input.entryPrice.trim());
    stopLossPrice = new Decimal(input.stopLossPrice.trim());
    takeProfitPrice = parsePositiveDecimal(input.takeProfitPrice);
  }

  const profitToAccountRate = new Decimal(profitRate.rate);
  const commissionToAccountRate = validation.commissionRate
    ? new Decimal(validation.commissionRate.rate)
    : new Decimal(1);

  // Dispatch to asset-specific calculation engine
  let distances;
  switch (inst.category) {
    case 'forex':
      distances = computeForexDistancesAndValues({
        entryPrice,
        stopLossPrice,
        spec,
        profitToAccountRate,
        priceDecimals: spec.pricePrecision,
      });
      break;
    case 'metals':
      distances = computeMetalsDistancesAndValues({
        entryPrice,
        stopLossPrice,
        spec,
        profitToAccountRate,
        priceDecimals: spec.pricePrecision,
      });
      break;
    case 'indices':
      distances = computeIndexDistancesAndValues({
        entryPrice,
        stopLossPrice,
        spec,
        profitToAccountRate,
        priceDecimals: spec.pricePrecision,
      });
      break;
    case 'energy':
    case 'commodities':
      distances = computeCommodityDistancesAndValues({
        entryPrice,
        stopLossPrice,
        spec,
        profitToAccountRate,
        priceDecimals: spec.pricePrecision,
      });
      break;
  }

  if (new Decimal(distances.slLossPerLotAccount).lte(0)) {
    issues.push({
      code: 'ZERO_RISK_PER_LOT',
      severity: 'error',
      message: 'Calculated stop-loss risk per unit is zero or negative.',
    });
    return {
      valid: false,
      canCalculate: false,
      issues,
      output: null,
      instrument: inst,
      calculatedAt: nowIso,
    };
  }

  const exactTickValuePerLotAccount = new Decimal(
    spec.tickValueProfitCurrency
  ).mul(profitToAccountRate);

  const perLotCosts = computePerLotTradingCosts({
    costs: input.tradingCosts,
    tickValuePerLotAccount: exactTickValuePerLotAccount,
    commissionToAccountRate,
  });

  const normalizedAccountCurrency = input.accountCurrency.trim().toUpperCase();

  const riskOutcome = computePositionRiskAndRounding({
    accountBalance,
    accountCurrency: normalizedAccountCurrency,
    riskMode: input.riskMode,
    riskPercent: input.riskPercent,
    fixedRiskAmount: input.fixedRiskAmount,
    entryPrice,
    takeProfitPrice,
    spec,
    distances,
    perLotCosts,
    profitToAccountRate,
  });

  issues.push(...riskOutcome.extraIssues);

  const stopLossDistanceFormatted =
    distances.primaryDistanceUnit === 'pip'
      ? `${distances.pipDistance} pips (${distances.tickDistance} ticks)`
      : distances.primaryDistanceUnit === 'point'
        ? `${distances.pointDistance} pts (${distances.tickDistance} ticks)`
        : `${distances.tickDistance} ticks`;

  const positionUnits = riskOutcome.recommendedLots
    .mul(new Decimal(spec.contractSize))
    .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
    .toString();

  const hasError = issues.some((i) => i.severity === 'error');

  return {
    valid: !hasError,
    canCalculate: true,
    issues,
    instrument: inst,
    calculatedAt: nowIso,
    output: {
      recommendedLots: riskOutcome.recommendedLots.toFixed(spec.volumePrecision),
      rawUnroundedLots: riskOutcome.rawUnroundedLots.toFixed(4),
      positionUnits,
      positionUnitLabel: spec.contractUnit,

      plannedMonetaryRisk: riskOutcome.plannedMonetaryRisk.toFixed(2),
      plannedRiskPercent: riskOutcome.plannedRiskPercent.toFixed(2),
      actualMonetaryRisk: riskOutcome.actualMonetaryRisk.toFixed(2),
      actualRiskPercent: riskOutcome.actualRiskPercent.toFixed(2),
      estimatedLossAtStopLoss: riskOutcome.estimatedLossAtStopLoss.toFixed(2),
      estimatedNetRiskAfterCosts:
        riskOutcome.estimatedNetRiskAfterCosts.toFixed(2),

      stopLossDistanceFormatted,
      takeProfitDistanceFormatted: riskOutcome.takeProfitDistanceFormatted,
      riskRewardRatio: riskOutcome.riskRewardRatio,
      netRiskRewardRatio: riskOutcome.netRiskRewardRatio,
      estimatedProfitAtTakeProfit: riskOutcome.estimatedProfitAtTakeProfit
        ? riskOutcome.estimatedProfitAtTakeProfit.toFixed(2)
        : null,
      estimatedNetProfitAtTakeProfit: riskOutcome.estimatedNetProfitAtTakeProfit
        ? riskOutcome.estimatedNetProfitAtTakeProfit.toFixed(2)
        : null,

      distances,
      costs: riskOutcome.costBreakdown,
      resolvedSpec: spec,
      conversionRateUsed: profitRate,
      belowMinVolume: riskOutcome.belowMinVolume,
      cappedAtMaxVolume: riskOutcome.cappedAtMaxVolume,
      roundingMethod: `Rounded strictly downward (floor) to ${spec.volumeStep} volume increment`,
    },
  };
}
