import Decimal from 'decimal.js';
import {
  CalculationBreakdownStep,
  CalculationInput,
  CalculationOutputValues,
  CalculationResult,
  InstrumentSpecification,
  ValidationIssue,
} from '../domain/types.ts';
import { validateCalculationRequest } from './validator.ts';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

function formatDecimalFixed(val: Decimal, decimals: number): string {
  return val.toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
}

function formatSignificant(val: Decimal, maxDecimals = 6): string {
  return val.toDecimalPlaces(maxDecimals, Decimal.ROUND_HALF_UP).toString();
}

export function calculatePositionSizing(
  input: CalculationInput,
  specs: InstrumentSpecification[],
  nowIso: string = new Date().toISOString()
): CalculationResult {
  const validation = validateCalculationRequest(input, specs, nowIso);
  const issues: ValidationIssue[] = [...validation.issues];

  const specSnapshot = {
    status: validation.spec?.status ?? ('missing' as const),
    version: validation.spec?.version ?? 'N/A',
    source: validation.spec?.source ?? 'No broker specification available',
    lastCheckedAt: validation.spec?.lastCheckedAt ?? 'N/A',
    platformSymbol:
      validation.spec?.platformSymbols?.[input.platformId] ?? null,
  };

  if (
    !validation.canCalculate ||
    !validation.instrument ||
    !validation.spec ||
    !validation.quoteRate
  ) {
    return {
      valid: false,
      canCalculate: false,
      issues,
      output: null,
      breakdown: [],
      specificationSnapshot: specSnapshot,
      calculatedAt: nowIso,
    };
  }

  const inst = validation.instrument;
  const spec = validation.spec;
  const quoteRate = validation.quoteRate;

  const accountBalance = new Decimal(input.accountBalance);
  const entry = new Decimal(input.entryPrice);
  const stopLoss = new Decimal(input.stopLossPrice);
  const contractSize = new Decimal(spec.contractSize!);
  const tickSize = new Decimal(spec.tickSize!);
  const pointSize = new Decimal(inst.pointSize);
  const pipSize = inst.pipSize ? new Decimal(inst.pipSize) : null;
  const minVolume = new Decimal(spec.minVolume!);
  const maxVolume = new Decimal(spec.maxVolume!);
  const volumeStep = new Decimal(spec.volumeStep!);
  const quoteToAccount = new Decimal(quoteRate.rate);

  // 1. Risk budget in Account Currency
  const riskBudgetAccount =
    input.riskMode === 'percentage'
      ? accountBalance.mul(new Decimal(input.riskPercent).div(100))
      : new Decimal(input.fixedRiskAmount);

  const requestedRiskPercent = riskBudgetAccount.div(accountBalance).mul(100);

  // 2. Price, Pip, Point, and Tick Distances
  const priceDistance = entry.minus(stopLoss).abs();
  const tickDistance = priceDistance.div(tickSize);
  const pointDistance = priceDistance.div(pointSize);
  const pipDistance = pipSize ? priceDistance.div(pipSize) : null;

  // 3. Monetary value per tick / pip for 1.00 lot in Account Currency
  const tickValueQuotePerLot = spec.tickValueOverrideQuote
    ? new Decimal(spec.tickValueOverrideQuote)
    : contractSize.mul(tickSize);

  const tickValuePerLotAccount = tickValueQuotePerLot.mul(quoteToAccount);

  // Value per 1.00 unit of price change per 1.00 lot in Account Currency
  const valuePerPriceUnitPerLotAccount = tickValuePerLotAccount.div(tickSize);

  const pipValuePerLotAccount = pipSize
    ? valuePerPriceUnitPerLotAccount.mul(pipSize)
    : null;

  // 4. Stop-Loss movement loss per 1.00 lot
  const slLossPerLotAccount = priceDistance.mul(valuePerPriceUnitPerLotAccount);

  // 5. Trading Costs per 1.00 lot (never double-counting spread or commission)
  const spreadTicks = new Decimal(input.spreadTicks);
  const spreadPrice = spreadTicks.mul(tickSize);
  const spreadCostPerLotAccount = spreadPrice.mul(valuePerPriceUnitPerLotAccount);
  const effectiveSpreadPerLotAccount =
    input.spreadApplicationMode === 'additive_cost'
      ? spreadCostPerLotAccount
      : new Decimal(0);

  const slippageTicks = new Decimal(input.slippageTicks);
  const slippagePrice = slippageTicks.mul(tickSize);
  const slippageCostPerLotAccount = slippagePrice.mul(
    valuePerPriceUnitPerLotAccount
  );

  // Commission per 1.00 lot round-turn in Account Currency
  let commissionPerLotAccount = new Decimal(0);
  let commissionSourceLabel = 'No commission ($0)';
  let commissionRateUsed = validation.commissionRate;

  if (
    input.commissionOverridePerLot !== undefined &&
    input.commissionOverridePerLot.trim() !== ''
  ) {
    commissionPerLotAccount = new Decimal(input.commissionOverridePerLot);
    commissionSourceLabel = `User override (${formatDecimalFixed(commissionPerLotAccount, 2)} ${input.accountCurrency}/lot round-turn)`;
    commissionRateUsed = null;
  } else if (spec.commissionRule.mode === 'per_lot_round_turn') {
    const rate = new Decimal(commissionRateUsed!.rate);
    commissionPerLotAccount = new Decimal(spec.commissionRule.amount).mul(rate);
    commissionSourceLabel = `Broker spec: ${spec.commissionRule.amount} ${spec.commissionRule.currency}/lot round-turn`;
  } else if (spec.commissionRule.mode === 'per_lot_per_side') {
    const rate = new Decimal(commissionRateUsed!.rate);
    commissionPerLotAccount = new Decimal(spec.commissionRule.amount)
      .mul(2)
      .mul(rate);
    commissionSourceLabel = `Broker spec: ${spec.commissionRule.amount} ${spec.commissionRule.currency}/side (${new Decimal(spec.commissionRule.amount).mul(2).toString()} round-turn)`;
  } else if (spec.commissionRule.mode === 'percentage_notional') {
    const pct = new Decimal(spec.commissionRule.amount).div(100);
    const notionalPerLotAccount = contractSize.mul(entry).mul(quoteToAccount);
    commissionPerLotAccount = notionalPerLotAccount.mul(pct).mul(2);
    commissionSourceLabel = `Broker spec: ${spec.commissionRule.amount}% notional per side`;
  }

  const totalRiskPerLotAccount = slLossPerLotAccount
    .plus(effectiveSpreadPerLotAccount)
    .plus(slippageCostPerLotAccount)
    .plus(commissionPerLotAccount);

  if (totalRiskPerLotAccount.lte(0)) {
    issues.push({
      code: 'ZERO_RISK_PER_LOT',
      severity: 'error',
      message: 'Calculated risk per lot is zero or negative.',
      resolution: 'Ensure entry price, stop loss, and contract size are valid positive numbers.',
    });
    return {
      valid: false,
      canCalculate: false,
      issues,
      output: null,
      breakdown: [],
      specificationSnapshot: specSnapshot,
      calculatedAt: nowIso,
    };
  }

  // 6. Position sizing and strict ROUND DOWN to broker volume step
  // Normalize 28th-digit repeating-decimal ULP noise (1e-18) before flooring
  const rawUnroundedLots = riskBudgetAccount.div(totalRiskPerLotAccount);
  let steppedLots = rawUnroundedLots
    .div(volumeStep)
    .toDecimalPlaces(18, Decimal.ROUND_HALF_UP)
    .floor()
    .mul(volumeStep);

  let volumeCappedByMax = false;
  if (steppedLots.gt(maxVolume)) {
    steppedLots = maxVolume;
    volumeCappedByMax = true;
    issues.push({
      code: 'VOLUME_CAPPED_BY_BROKER_MAX',
      severity: 'warning',
      field: 'riskPercent',
      message: `Calculated size (${formatDecimalFixed(rawUnroundedLots, 4)} lots) exceeds broker maximum volume (${maxVolume.toString()} lots) and was capped at ${maxVolume.toString()} lots.`,
      resolution: 'Split into multiple tickets if higher exposure is required and permitted by account rules.',
    });
  }

  const belowMinVolume = steppedLots.lt(minVolume);
  if (belowMinVolume) {
    steppedLots = new Decimal(0);
    issues.push({
      code: 'BELOW_MINIMUM_VOLUME',
      severity: 'error',
      field: 'riskPercent',
      message: `Risk budget (${formatDecimalFixed(riskBudgetAccount, 2)} ${input.accountCurrency}) yields ${formatDecimalFixed(rawUnroundedLots, 4)} lots, which is below broker minimum volume (${minVolume.toString()} lots).`,
      resolution: `Pipstine never rounds up above your risk budget. Increase risk budget, tighten stop-loss distance, or switch to Standard Cent (1,000 units/lot) if supported.`,
    });
  }

  const roundingDeltaLots = rawUnroundedLots.minus(steppedLots);
  const positionUnits = steppedLots.mul(contractSize);

  // 7. Post-Rounding Risk & Cost Totals
  const actualSlLossOnlyAccount = steppedLots.mul(slLossPerLotAccount);
  const estimatedSpreadCostAccount = steppedLots.mul(spreadCostPerLotAccount);
  const estimatedSlippageCostAccount = steppedLots.mul(slippageCostPerLotAccount);
  const estimatedCommissionAccount = steppedLots.mul(commissionPerLotAccount);
  const totalEstimatedTradingCostsAccount = (
    input.spreadApplicationMode === 'additive_cost'
      ? estimatedSpreadCostAccount
      : new Decimal(0)
  )
    .plus(estimatedSlippageCostAccount)
    .plus(estimatedCommissionAccount);

  const finalEstimatedLossAtSlAccount = steppedLots.mul(totalRiskPerLotAccount);
  const actualRiskPercent = finalEstimatedLossAtSlAccount
    .div(accountBalance)
    .mul(100);

  // 8. Exposure & Instrument-Specific Margin Estimation
  const notionalExposureQuote = positionUnits.mul(entry);
  const notionalExposureAccount = notionalExposureQuote.mul(quoteToAccount);

  const effectiveLeverage =
    spec.marginRule.mode === 'leverage_capped'
      ? Math.min(input.accountLeverage, spec.marginRule.maxLeverage)
      : input.accountLeverage;

  if (
    spec.marginRule.mode === 'leverage_capped' &&
    input.accountLeverage > spec.marginRule.maxLeverage
  ) {
    issues.push({
      code: 'INSTRUMENT_LEVERAGE_CAPPED',
      severity: 'warning',
      field: 'accountLeverage',
      message: `Account leverage 1:${input.accountLeverage} was capped at 1:${spec.marginRule.maxLeverage} for ${inst.id} margin calculation per instrument margin rules.`,
      resolution:
        spec.marginRule.notes ||
        'Instrument margin rules cap effective leverage below account-level leverage.',
    });
  }

  const estimatedMarginAccount =
    spec.marginRule.mode === 'fixed_percentage' && spec.marginRule.fixedMarginPercent
      ? notionalExposureAccount.mul(
          new Decimal(spec.marginRule.fixedMarginPercent).div(100)
        )
      : notionalExposureAccount.div(effectiveLeverage);

  const freeMarginAfterOpenAccount = accountBalance.minus(estimatedMarginAccount);
  const marginUtilizationPercent = estimatedMarginAccount
    .div(accountBalance)
    .mul(100);

  if (!belowMinVolume && estimatedMarginAccount.gt(accountBalance)) {
    issues.push({
      code: 'INSUFFICIENT_MARGIN',
      severity: 'error',
      field: 'accountBalance',
      message: `Insufficient margin: estimated margin requirement (${formatDecimalFixed(estimatedMarginAccount, 2)} ${input.accountCurrency}) exceeds account balance (${formatDecimalFixed(accountBalance, 2)} ${input.accountCurrency}) at 1:${effectiveLeverage} effective leverage.`,
      resolution:
        'Reduce position risk/size, widen stop-loss only if strategy permits, deposit additional funds, or check eligible leverage.',
    });
  }

  // 9. Optional Take-Profit & Risk-to-Reward Ratio
  let grossRiskRewardRatio: string | null = null;
  let netRiskRewardRatio: string | null = null;
  let grossPotentialProfitAccount: string | null = null;
  let netPotentialProfitAccount: string | null = null;

  if (
    input.takeProfitPrice &&
    /^\d+(\.\d+)?$/.test(input.takeProfitPrice) &&
    new Decimal(input.takeProfitPrice).gt(0) &&
    !belowMinVolume
  ) {
    const tp = new Decimal(input.takeProfitPrice);
    const rewardDistance = tp.minus(entry).abs();
    const grossProfit = steppedLots
      .mul(rewardDistance)
      .mul(valuePerPriceUnitPerLotAccount);
    const netProfit = grossProfit.minus(totalEstimatedTradingCostsAccount);

    grossPotentialProfitAccount = formatDecimalFixed(grossProfit, 2);
    netPotentialProfitAccount = formatDecimalFixed(netProfit, 2);

    if (actualSlLossOnlyAccount.gt(0)) {
      grossRiskRewardRatio = formatDecimalFixed(
        grossProfit.div(actualSlLossOnlyAccount),
        2
      );
    }
    if (finalEstimatedLossAtSlAccount.gt(0)) {
      netRiskRewardRatio = formatDecimalFixed(
        netProfit.div(finalEstimatedLossAtSlAccount),
        2
      );
    }
  }

  const output: CalculationOutputValues = {
    recommendedLots: formatDecimalFixed(steppedLots, spec.volumePrecision),
    rawUnroundedLots: formatDecimalFixed(rawUnroundedLots, 4),
    roundingDeltaLots: formatDecimalFixed(roundingDeltaLots, 4),
    positionUnits: formatSignificant(positionUnits, 2),
    volumeCappedByMax,
    belowMinVolume,

    riskBudgetAccount: formatDecimalFixed(riskBudgetAccount, 2),
    requestedRiskPercent: formatDecimalFixed(requestedRiskPercent, 3),
    finalEstimatedLossAtSlAccount: formatDecimalFixed(
      finalEstimatedLossAtSlAccount,
      2
    ),
    actualRiskPercent: formatDecimalFixed(actualRiskPercent, 3),
    actualSlLossOnlyAccount: formatDecimalFixed(actualSlLossOnlyAccount, 2),

    priceDistance: formatDecimalFixed(priceDistance, inst.priceDecimals),
    pipDistance: pipDistance ? formatDecimalFixed(pipDistance, 2) : null,
    pointDistance: formatDecimalFixed(pointDistance, 1),
    tickDistance: formatDecimalFixed(tickDistance, 1),

    pipValuePerLotAccount: pipValuePerLotAccount
      ? formatDecimalFixed(pipValuePerLotAccount, 4)
      : null,
    pipValueAtRecommendedLotsAccount: pipValuePerLotAccount
      ? formatDecimalFixed(pipValuePerLotAccount.mul(steppedLots), 4)
      : null,
    tickValuePerLotAccount: formatDecimalFixed(tickValuePerLotAccount, 4),
    tickValueAtRecommendedLotsAccount: formatDecimalFixed(
      tickValuePerLotAccount.mul(steppedLots),
      4
    ),

    estimatedSpreadCostAccount: formatDecimalFixed(estimatedSpreadCostAccount, 2),
    spreadIncludedInSlNote:
      input.spreadApplicationMode === 'additive_cost'
        ? `Additive cost: ${input.spreadTicks} ticks added to stop-loss risk budget.`
        : `Informational only: ${input.spreadTicks} ticks assumed already embedded in Entry/SL quotes (not double-counted).`,
    estimatedCommissionAccount: formatDecimalFixed(estimatedCommissionAccount, 2),
    commissionSourceLabel,
    estimatedSlippageCostAccount: formatDecimalFixed(
      estimatedSlippageCostAccount,
      2
    ),
    totalEstimatedTradingCostsAccount: formatDecimalFixed(
      totalEstimatedTradingCostsAccount,
      2
    ),

    notionalExposureQuote: formatDecimalFixed(notionalExposureQuote, 2),
    notionalExposureAccount: formatDecimalFixed(notionalExposureAccount, 2),
    effectiveLeverage,
    estimatedMarginAccount: formatDecimalFixed(estimatedMarginAccount, 2),
    freeMarginAfterOpenAccount: formatDecimalFixed(freeMarginAfterOpenAccount, 2),
    marginUtilizationPercent: formatDecimalFixed(marginUtilizationPercent, 2),

    grossRiskRewardRatio,
    netRiskRewardRatio,
    grossPotentialProfitAccount,
    netPotentialProfitAccount,

    quoteToAccountRateUsed: quoteRate,
    commissionToAccountRateUsed: commissionRateUsed,
  };

  const breakdown: CalculationBreakdownStep[] = [
    {
      stepNumber: 1,
      title: 'Risk Budget',
      formula:
        input.riskMode === 'percentage'
          ? 'Risk Budget = Account Balance × (Risk % / 100)'
          : 'Risk Budget = Fixed Monetary Risk',
      substituted:
        input.riskMode === 'percentage'
          ? `${input.accountBalance} ${input.accountCurrency} × (${input.riskPercent}% / 100)`
          : `${input.fixedRiskAmount} ${input.accountCurrency}`,
      result: `${output.riskBudgetAccount} ${input.accountCurrency} (${output.requestedRiskPercent}%)`,
      provenance: 'user_assumption',
    },
    {
      stepNumber: 2,
      title: 'Stop-Loss Price & Tick Distance',
      formula: 'ΔPrice = |Entry − Stop Loss| ; Ticks = ΔPrice / Tick Size',
      substituted: `|${input.entryPrice} − ${input.stopLossPrice}| = ${output.priceDistance} ; ${output.priceDistance} / ${spec.tickSize}`,
      result: `${output.tickDistance} ticks${output.pipDistance ? ` (${output.pipDistance} pips)` : ` (${output.pointDistance} points)`}`,
      provenance: 'calculated',
    },
    {
      stepNumber: 3,
      title: 'Tick & Pip Monetary Value (1.00 Lot)',
      formula: 'Tick Value (Acct) = Contract Size × Tick Size × (Quote → Acct Rate)',
      substituted: `${spec.contractSize} × ${spec.tickSize} × ${quoteRate.rate} (${quoteRate.fromCurrency}→${quoteRate.toCurrency})`,
      result: `${output.tickValuePerLotAccount} ${input.accountCurrency}/tick${output.pipValuePerLotAccount ? ` · ${output.pipValuePerLotAccount} ${input.accountCurrency}/pip` : ''}`,
      provenance: 'calculated',
    },
    {
      stepNumber: 4,
      title: 'Total Risk Per 1.00 Lot (Including Costs)',
      formula: 'Risk/Lot = SL Loss/Lot + Effective Spread/Lot + Slippage/Lot + Commission/Lot',
      substituted: `${formatDecimalFixed(slLossPerLotAccount, 4)} + ${formatDecimalFixed(effectiveSpreadPerLotAccount, 4)} + ${formatDecimalFixed(slippageCostPerLotAccount, 4)} + ${formatDecimalFixed(commissionPerLotAccount, 4)}`,
      result: `${formatDecimalFixed(totalRiskPerLotAccount, 4)} ${input.accountCurrency}/lot`,
      provenance: 'calculated',
    },
    {
      stepNumber: 5,
      title: 'Position Size & Floor Rounding to Volume Step',
      formula: 'Recommended Lots = floor((Risk Budget / Risk/Lot) / Volume Step) × Volume Step',
      substituted: `floor(${output.rawUnroundedLots} / ${spec.volumeStep}) × ${spec.volumeStep}`,
      result: `${output.recommendedLots} lots (${output.positionUnits} units)`,
      provenance: 'calculated',
    },
    {
      stepNumber: 6,
      title: 'Post-Rounding Loss & Margin Estimate',
      formula: 'Final Loss = Recommended Lots × Risk/Lot ; Margin = (Lots × Contract × Entry × Rate) / Eff. Leverage',
      substituted: `${output.recommendedLots} × ${formatDecimalFixed(totalRiskPerLotAccount, 4)} ; ${output.notionalExposureAccount} / ${effectiveLeverage}`,
      result: `Loss: ${output.finalEstimatedLossAtSlAccount} ${input.accountCurrency} (${output.actualRiskPercent}%) · Margin: ${output.estimatedMarginAccount} ${input.accountCurrency}`,
      provenance: 'estimated',
    },
  ];

  const hasBlockingError = issues.some((i) => i.severity === 'error');
  return {
    valid: !hasBlockingError,
    canCalculate: true,
    issues,
    output,
    breakdown,
    specificationSnapshot: specSnapshot,
    calculatedAt: nowIso,
  };
}
