import Decimal from 'decimal.js';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
  ValidationIssue,
} from '../domain/types.ts';
import {
  finalizeCostBreakdown,
  PerLotCostComputation,
} from './costCalculator.ts';

export interface RiskSizingOutcome {
  recommendedLots: Decimal;
  rawUnroundedLots: Decimal;
  plannedMonetaryRisk: Decimal;
  plannedRiskPercent: Decimal;
  actualMonetaryRisk: Decimal;
  actualRiskPercent: Decimal;
  estimatedLossAtStopLoss: Decimal;
  estimatedNetRiskAfterCosts: Decimal;
  takeProfitDistanceFormatted: string | null;
  estimatedProfitAtTakeProfit: Decimal | null;
  estimatedNetProfitAtTakeProfit: Decimal | null;
  riskRewardRatio: string | null;
  netRiskRewardRatio: string | null;
  belowMinVolume: boolean;
  cappedAtMaxVolume: boolean;
  costBreakdown: ReturnType<typeof finalizeCostBreakdown>;
  extraIssues: ValidationIssue[];
}

export function computePositionRiskAndRounding(params: {
  accountBalance: Decimal;
  accountCurrency: string;
  riskMode: 'percentage' | 'fixed';
  riskPercent: string;
  fixedRiskAmount: string;
  entryPrice: Decimal;
  takeProfitPrice?: Decimal | null;
  spec: ResolvedSpecification;
  distances: AssetDistanceAndUnitValues;
  perLotCosts: PerLotCostComputation;
  profitToAccountRate: Decimal;
}): RiskSizingOutcome {
  const {
    accountBalance,
    accountCurrency,
    riskMode,
    riskPercent,
    fixedRiskAmount,
    entryPrice,
    takeProfitPrice,
    spec,
    distances,
    perLotCosts,
    profitToAccountRate,
  } = params;

  const extraIssues: ValidationIssue[] = [];
  const volumeMin = new Decimal(spec.volumeMin);
  const volumeMax = new Decimal(spec.volumeMax);
  const volumeStep = new Decimal(spec.volumeStep);
  const tickSize = new Decimal(spec.tickSize);

  const plannedMonetaryRisk =
    riskMode === 'percentage'
      ? accountBalance.mul(new Decimal(riskPercent.trim()).div(100))
      : new Decimal(fixedRiskAmount.trim());

  const plannedRiskPercent = plannedMonetaryRisk.div(accountBalance).mul(100);

  const slLossPerLot = new Decimal(distances.slLossPerLotAccount);
  const totalRiskPerLot = slLossPerLot.plus(perLotCosts.totalCostPerLotForRisk);

  // Strict downward floor rounding to permitted volume increment (normalizing 1e-18 repeating ULP noise)
  const rawUnroundedLots = plannedMonetaryRisk.div(totalRiskPerLot);
  let recommendedLots = rawUnroundedLots
    .div(volumeStep)
    .toDecimalPlaces(18, Decimal.ROUND_HALF_UP)
    .floor()
    .mul(volumeStep);

  // Post-rounding safeguard: guarantee rounded lot size never breaches plannedMonetaryRisk beyond 1e-12 precision epsilon
  if (
    recommendedLots.gt(0) &&
    recommendedLots.mul(totalRiskPerLot).minus(plannedMonetaryRisk).gt(new Decimal('1e-12'))
  ) {
    recommendedLots = recommendedLots.minus(volumeStep);
  }

  let cappedAtMaxVolume = false;
  if (recommendedLots.gt(volumeMax)) {
    recommendedLots = volumeMax;
    cappedAtMaxVolume = true;
    extraIssues.push({
      code: 'VOLUME_CAPPED_AT_MAX',
      severity: 'warning',
      message: `Calculated position size (${rawUnroundedLots.toFixed(4)}) exceeds maximum permitted volume (${volumeMax.toString()}) and was capped at ${volumeMax.toString()}.`,
    });
  }

  const belowMinVolume = recommendedLots.lt(volumeMin);
  if (belowMinVolume) {
    recommendedLots = new Decimal(0);
    const minVolRisk = volumeMin.mul(totalRiskPerLot);
    extraIssues.push({
      code: 'BELOW_MINIMUM_VOLUME',
      severity: 'error',
      message: `Planned risk (${plannedMonetaryRisk.toFixed(2)} ${accountCurrency}) yields ${rawUnroundedLots.toFixed(4)} volume, which is below minimum volume (${volumeMin.toString()}). The minimum permitted trade size of ${volumeMin.toString()} ${spec.contractUnit} would risk ${minVolRisk.toFixed(2)} ${accountCurrency}, exceeding your risk budget. Pipstine never silently rounds upward above your risk budget.`,
    });
  }

  const estimatedLossAtStopLoss = recommendedLots.mul(slLossPerLot);
  const costBreakdown = finalizeCostBreakdown(perLotCosts, recommendedLots);
  const estimatedNetRiskAfterCosts = estimatedLossAtStopLoss.plus(
    new Decimal(costBreakdown.totalTransactionCostAccount)
  );

  // Actual monetary risk reflects net risk (SL + included trading costs)
  const actualMonetaryRisk = estimatedNetRiskAfterCosts;
  const actualRiskPercent = actualMonetaryRisk.div(accountBalance).mul(100);

  let takeProfitDistanceFormatted: string | null = null;
  let estimatedProfitAtTakeProfit: Decimal | null = null;
  let estimatedNetProfitAtTakeProfit: Decimal | null = null;
  let riskRewardRatio: string | null = null;
  let netRiskRewardRatio: string | null = null;

  if (takeProfitPrice && !belowMinVolume) {
    const tpPriceDist = takeProfitPrice.minus(entryPrice).abs();
    const tickValueProfit = new Decimal(spec.tickValueProfitCurrency);
    const tickValueAccount = tickValueProfit.mul(profitToAccountRate);
    const tpTicks = tpPriceDist.div(tickSize);
    const grossProfit = recommendedLots.mul(tpTicks).mul(tickValueAccount);
    const netProfit = grossProfit.minus(
      new Decimal(costBreakdown.totalTransactionCostAccount)
    );

    if (distances.primaryDistanceUnit === 'pip' && spec.pipSize) {
      const tpPips = tpPriceDist.div(new Decimal(spec.pipSize));
      takeProfitDistanceFormatted = `${tpPips.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1)} pips`;
    } else if (distances.primaryDistanceUnit === 'point') {
      const tpPoints = tpPriceDist.div(new Decimal(spec.pointSize ?? '1'));
      takeProfitDistanceFormatted = `${tpPoints.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)} pts (${tpTicks.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1)} ticks)`;
    } else {
      takeProfitDistanceFormatted = `${tpTicks.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1)} ticks`;
    }

    estimatedProfitAtTakeProfit = grossProfit;
    estimatedNetProfitAtTakeProfit = netProfit;

    if (estimatedLossAtStopLoss.gt(0)) {
      riskRewardRatio = grossProfit
        .div(estimatedLossAtStopLoss)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toFixed(2);
    }
    if (estimatedNetRiskAfterCosts.gt(0)) {
      netRiskRewardRatio = netProfit
        .div(estimatedNetRiskAfterCosts)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
        .toFixed(2);
    }
  }

  return {
    recommendedLots,
    rawUnroundedLots,
    plannedMonetaryRisk,
    plannedRiskPercent,
    actualMonetaryRisk,
    actualRiskPercent,
    estimatedLossAtStopLoss,
    estimatedNetRiskAfterCosts,
    takeProfitDistanceFormatted,
    estimatedProfitAtTakeProfit,
    estimatedNetProfitAtTakeProfit,
    riskRewardRatio,
    netRiskRewardRatio,
    belowMinVolume,
    cappedAtMaxVolume,
    costBreakdown,
    extraIssues,
  };
}
