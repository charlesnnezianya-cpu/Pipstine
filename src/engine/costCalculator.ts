import Decimal from 'decimal.js';
import {
  TradingCostBreakdown,
  TradingCostInput,
} from '../domain/types.ts';

export interface PerLotCostComputation {
  spreadPerLotAccount: Decimal;
  effectiveSpreadPerLotForRisk: Decimal;
  commissionPerLotAccount: Decimal;
  slippagePerLotAccount: Decimal;
  totalCostPerLotForRisk: Decimal;
  spreadSupplied: boolean;
  commissionSupplied: boolean;
  slippageSupplied: boolean;
  spreadIncludedInRisk: boolean;
}

export function computePerLotTradingCosts(params: {
  costs?: TradingCostInput;
  tickValuePerLotAccount: Decimal;
  commissionToAccountRate: Decimal;
}): PerLotCostComputation {
  const { costs, tickValuePerLotAccount, commissionToAccountRate } = params;

  const spreadRaw = costs?.spreadTicks?.trim() ?? '';
  const commissionRaw = costs?.commissionPerLot?.trim() ?? '';
  const slippageRaw = costs?.slippageTicks?.trim() ?? '';

  const spreadSupplied = Boolean(
    spreadRaw && /^\d+(\.\d+)?$/.test(spreadRaw) && Number(spreadRaw) > 0
  );
  const commissionSupplied = Boolean(
    commissionRaw &&
      /^\d+(\.\d+)?$/.test(commissionRaw) &&
      Number(commissionRaw) > 0
  );
  const slippageSupplied = Boolean(
    slippageRaw && /^\d+(\.\d+)?$/.test(slippageRaw) && Number(slippageRaw) > 0
  );

  const spreadPerLotAccount = spreadSupplied
    ? new Decimal(spreadRaw).mul(tickValuePerLotAccount)
    : new Decimal(0);

  const spreadIncludedInRisk =
    spreadSupplied && costs?.spreadMode === 'additive_cost';

  const effectiveSpreadPerLotForRisk = spreadIncludedInRisk
    ? spreadPerLotAccount
    : new Decimal(0);

  const commissionPerLotAccount = commissionSupplied
    ? new Decimal(commissionRaw).mul(commissionToAccountRate)
    : new Decimal(0);

  const slippagePerLotAccount = slippageSupplied
    ? new Decimal(slippageRaw).mul(tickValuePerLotAccount)
    : new Decimal(0);

  const totalCostPerLotForRisk = effectiveSpreadPerLotForRisk
    .plus(commissionPerLotAccount)
    .plus(slippagePerLotAccount);

  return {
    spreadPerLotAccount,
    effectiveSpreadPerLotForRisk,
    commissionPerLotAccount,
    slippagePerLotAccount,
    totalCostPerLotForRisk,
    spreadSupplied,
    commissionSupplied,
    slippageSupplied,
    spreadIncludedInRisk,
  };
}

export function finalizeCostBreakdown(
  perLot: PerLotCostComputation,
  recommendedLots: Decimal
): TradingCostBreakdown {
  const spreadCostAccount = recommendedLots.mul(perLot.spreadPerLotAccount);
  const commissionCostAccount = recommendedLots.mul(perLot.commissionPerLotAccount);
  const slippageCostAccount = recommendedLots.mul(perLot.slippagePerLotAccount);
  const totalTransactionCostAccount = recommendedLots.mul(
    perLot.totalCostPerLotForRisk
  );

  const missing: string[] = [];
  if (!perLot.spreadSupplied) missing.push('spread');
  if (!perLot.commissionSupplied) missing.push('commission');
  if (!perLot.slippageSupplied) missing.push('slippage');

  const costStatusSummary =
    missing.length === 3
      ? 'Not included (no spread, commission, or slippage data supplied)'
      : missing.length === 0
        ? 'Spread, commission, and slippage included'
        : `Partial cost data (${missing.join(', ')} not supplied and excluded)`;

  return {
    spreadCostAccount: spreadCostAccount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    spreadIncludedInRisk: perLot.spreadIncludedInRisk,
    spreadSupplied: perLot.spreadSupplied,
    commissionCostAccount: commissionCostAccount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    commissionSupplied: perLot.commissionSupplied,
    slippageCostAccount: slippageCostAccount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    slippageSupplied: perLot.slippageSupplied,
    totalTransactionCostAccount: totalTransactionCostAccount
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      .toFixed(2),
    costStatusSummary,
  };
}
