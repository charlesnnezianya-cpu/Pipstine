import {
  CalculationReportData,
  PositionCalculationInput,
  PositionCalculationResult,
} from '../domain/types.ts';

function formatCategoryLabel(category: string): string {
  switch (category) {
    case 'forex':
      return 'Forex';
    case 'metals':
      return 'Metals';
    case 'indices':
      return 'Indices';
    case 'energy':
      return 'Energy';
    case 'commodities':
      return 'Commodities';
    default:
      return category;
  }
}

function formatSpecStatusLabel(status: string): string {
  switch (status) {
    case 'verified':
    case 'verified_against_published_specification':
      return 'Verified against published specification';
    case 'source_checked':
      return 'Source-checked (unverified vs broker account)';
    case 'partially_source_checked':
      return 'Partially source-checked (unverified)';
    case 'source_not_checked':
      return 'Source not checked';
    case 'provider_published_unverified':
      return 'Provider-published (not independently verified)';
    case 'manually_configured':
      return 'Manually configured (unverified)';
    case 'user_entered':
      return 'User-entered specification (unverified)';
    case 'needs_review':
      return 'Needs specification review';
    default:
      return 'Unsupported / unavailable';
  }
}

export function buildCalculationReport(
  input: PositionCalculationInput,
  result: PositionCalculationResult
): CalculationReportData | null {
  if (!result.canCalculate || !result.output || !result.instrument) {
    return null;
  }

  const out = result.output;
  const spec = out.resolvedSpec;
  const rate = out.conversionRateUsed;
  const reportId = `PIP-${result.calculatedAt.replace(/[-:TZ.]/g, '').slice(0, 14)}`;

  const selectedRisk =
    input.riskMode === 'percentage'
      ? `${input.riskPercent}% (${out.plannedMonetaryRisk} ${input.accountCurrency})`
      : `${input.fixedRiskAmount} ${input.accountCurrency} (${out.plannedRiskPercent}%)`;

  const unitValueParts: string[] = [
    `Tick value (1.00 lot): ${out.distances.tickValuePerLotAccount} ${input.accountCurrency} (tick ${spec.tickSize})`,
  ];
  if (out.distances.pipValuePerLotAccount) {
    unitValueParts.push(
      `Pip value (1.00 lot): ${out.distances.pipValuePerLotAccount} ${input.accountCurrency} (pip ${spec.pipSize})`
    );
  }
  if (out.distances.pointValuePerLotAccount) {
    unitValueParts.push(
      `Point value (1.00 lot): ${out.distances.pointValuePerLotAccount} ${input.accountCurrency} (point ${spec.pointSize})`
    );
  }

  const warnings = result.issues
    .filter((i) => i.severity === 'warning' || i.severity === 'error')
    .map((i) => i.message);

  const pathSuffix =
    rate.path && rate.path.length > 0 ? ` via ${rate.path.join(' -> ')}` : '';

  const isPipsMethod = input.calculationMethod === 'pips';
  const distanceUnitLabel =
    result.instrument.distanceUnit === 'pip'
      ? 'pips'
      : result.instrument.distanceUnit === 'point'
        ? 'points'
        : 'ticks';
  const methodTag =
    result.instrument.distanceUnit === 'pip' ? 'Pips method' : 'Distance method';

  const entrySummary = isPipsMethod
    ? `Not used (${methodTag})`
    : `${input.entryPrice} (${input.priceSourceMode} price)`;
  const stopLossSummary = isPipsMethod
    ? `${input.stopLossPips?.trim() ?? ''} ${distanceUnitLabel}`
    : input.stopLossPrice;
  const takeProfitSummary = isPipsMethod
    ? input.takeProfitPips?.trim()
      ? `${input.takeProfitPips.trim()} ${distanceUnitLabel}`
      : 'Not provided'
    : input.takeProfitPrice?.trim() || 'Not provided';

  return {
    reportId,
    generatedAt: result.calculatedAt,
    disclaimer:
      'All calculated values depend directly on the supplied instrument specifications, market prices, and currency conversion rates. Pipstine does not provide trading advice or guarantee execution fills.',
    summary: {
      instrument: `${result.instrument.id} (${result.instrument.displayName})`,
      assetCategory: formatCategoryLabel(result.instrument.category),
      direction: input.direction === 'buy' ? 'Buy (Long)' : 'Sell (Short)',
      accountBalance: `${input.accountBalance} ${input.accountCurrency}`,
      accountCurrency: input.accountCurrency,
      entryPrice: entrySummary,
      stopLossPrice: stopLossSummary,
      takeProfitPrice: takeProfitSummary,
      selectedRisk,
      plannedRiskPercent: `${out.plannedRiskPercent}%`,
      plannedMonetaryRisk: `${out.plannedMonetaryRisk} ${input.accountCurrency}`,
      calculatedPositionSize: `${out.recommendedLots} lots/contracts (${out.positionUnits} ${out.positionUnitLabel})`,
      actualMonetaryRisk: `${out.actualMonetaryRisk} ${input.accountCurrency}`,
      actualRiskPercent: `${out.actualRiskPercent}%`,
      stopLossDistance: out.stopLossDistanceFormatted,
      takeProfitDistance: out.takeProfitDistanceFormatted || 'Not provided',
      riskRewardRatio: out.riskRewardRatio
        ? `1 : ${out.riskRewardRatio}${out.netRiskRewardRatio && out.costs.totalTransactionCostAccount !== '0.00' ? ` (Net after costs 1 : ${out.netRiskRewardRatio})` : ''}`
        : 'Not provided',
      estimatedLossAtStopLoss: `${out.estimatedLossAtStopLoss} ${input.accountCurrency}`,
      estimatedProfitAtTakeProfit: out.estimatedProfitAtTakeProfit
        ? `${out.estimatedProfitAtTakeProfit} ${input.accountCurrency}${out.estimatedNetProfitAtTakeProfit && out.costs.totalTransactionCostAccount !== '0.00' ? ` (Net: ${out.estimatedNetProfitAtTakeProfit} ${input.accountCurrency})` : ''}`
        : 'Not provided',
      estimatedTotalCost: `${out.costs.totalTransactionCostAccount} ${input.accountCurrency}`,
      estimatedNetRisk: `${out.estimatedNetRiskAfterCosts} ${input.accountCurrency}`,
    },
    technicalDetails: {
      contractSpecification: `${spec.providerName} [${spec.instrumentSymbol}] — ${spec.contractSize} ${spec.contractUnit} per 1.00 lot/contract | Profit: ${spec.profitCurrency} | Price precision: ${spec.pricePrecision} dp`,
      specificationStatus: formatSpecStatusLabel(spec.verificationStatus),
      specificationSource: `${spec.authoritativeSource} — ${spec.sourceReference}${spec.sourceUrl ? ` (${spec.sourceUrl})` : ''}`,
      specificationVersion: `${spec.version} (checked ${spec.lastVerificationDate})`,
      unitValue: unitValueParts.join(' | '),
      currencyConversionRate: `1 ${rate.fromCurrency} = ${rate.rate} ${rate.toCurrency}${pathSuffix}`,
      conversionSource: `${rate.provider} (${rate.freshnessStatus ?? rate.sourceMode})`,
      dataTimestamps: `Calculation: ${result.calculatedAt} | Rate timestamp: ${rate.timestamp}${input.priceTimestamp ? ` | Price timestamp: ${input.priceTimestamp}` : ''}`,
      volumeIncrement: `Min ${spec.volumeMin} / Max ${spec.volumeMax} / Step ${spec.volumeStep}`,
      roundingMethod: out.roundingMethod,
      estimatedCostsStatus: `${out.costs.costStatusSummary} (Spread: ${out.costs.spreadCostAccount} ${input.accountCurrency}, Commission: ${out.costs.commissionCostAccount} ${input.accountCurrency}, Slippage: ${out.costs.slippageCostAccount} ${input.accountCurrency})`,
      warningsAndLimitations: warnings,
    },
  };
}

export function formatReportAsPlainText(report: CalculationReportData): string {
  const s = report.summary;
  const t = report.technicalDetails;

  const lines = [
    'PIPSTINE — POSITION SIZING & RISK REPORT',
    'Precision in Every Position.',
    `Report ID: ${report.reportId}`,
    `Generated: ${report.generatedAt}`,
    '',
    '--- CALCULATION SUMMARY ---',
    `Instrument:              ${s.instrument}`,
    `Asset Category:          ${s.assetCategory}`,
    `Direction:               ${s.direction}`,
    `Account Balance:         ${s.accountBalance}`,
    `Entry Price:             ${s.entryPrice}`,
    `Stop-Loss Price:         ${s.stopLossPrice}`,
    `Take-Profit Price:       ${s.takeProfitPrice}`,
    `Risk Percentage:         ${s.plannedRiskPercent}`,
    `Monetary Risk Budget:    ${s.plannedMonetaryRisk}`,
    `Calculated Position:     ${s.calculatedPositionSize}`,
    `Actual Monetary Risk:    ${s.actualMonetaryRisk} (${s.actualRiskPercent})`,
    `SL Price Loss Only:      ${s.estimatedLossAtStopLoss}`,
    `Est. Transaction Cost:   ${s.estimatedTotalCost}`,
    `Est. Net Risk:           ${s.estimatedNetRisk}`,
    `Stop-Loss Distance:      ${s.stopLossDistance}`,
    `Take-Profit Distance:    ${s.takeProfitDistance}`,
    `Risk-to-Reward Ratio:    ${s.riskRewardRatio}`,
    `Est. Profit at TP:       ${s.estimatedProfitAtTakeProfit}`,
    '',
    '--- TECHNICAL DETAILS ---',
    `Contract Spec:           ${t.contractSpecification}`,
    `Specification Status:    ${t.specificationStatus}`,
    `Spec Source:             ${t.specificationSource}`,
    `Spec Version:            ${t.specificationVersion}`,
    `Unit Values:             ${t.unitValue}`,
    `Conversion Rate:         ${t.currencyConversionRate}`,
    `Conversion Source:       ${t.conversionSource}`,
    `Timestamps:              ${t.dataTimestamps}`,
    `Volume Rules:            ${t.volumeIncrement}`,
    `Rounding Method:         ${t.roundingMethod}`,
    `Costs Status:            ${t.estimatedCostsStatus}`,
    '',
    '--- WARNINGS & LIMITATIONS ---',
    ...(t.warningsAndLimitations.length > 0
      ? t.warningsAndLimitations.map((w) => `- ${w}`)
      : ['- None']),
    '',
    `Note: ${report.disclaimer}`,
  ];

  return lines.join('\n');
}
