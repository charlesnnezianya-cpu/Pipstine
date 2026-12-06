import Decimal from 'decimal.js';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
} from '../domain/types.ts';

/**
 * Energy & Commodities calculation engine: strictly tick- and contract-unit-based.
 * Never applies Forex pip formulas to barrels, MMBtu, or lbs contracts.
 */
export function computeCommodityDistancesAndValues(params: {
  entryPrice: Decimal;
  stopLossPrice: Decimal;
  spec: ResolvedSpecification;
  profitToAccountRate: Decimal;
  priceDecimals: number;
}): AssetDistanceAndUnitValues {
  const { entryPrice, stopLossPrice, spec, profitToAccountRate, priceDecimals } =
    params;

  const tickSize = new Decimal(spec.tickSize);
  const pointSize = spec.pointSize ? new Decimal(spec.pointSize) : null;

  const priceDistance = entryPrice.minus(stopLossPrice).abs();
  const tickDistance = priceDistance.div(tickSize);
  const pointDistance = pointSize ? priceDistance.div(pointSize) : null;

  const tickValueProfit = new Decimal(spec.tickValueProfitCurrency);
  const tickValuePerLotAccount = tickValueProfit.mul(profitToAccountRate);
  const pointValuePerLotAccount = pointSize
    ? tickValuePerLotAccount.div(tickSize).mul(pointSize)
    : null;

  const slLossPerLotAccount = tickDistance.mul(tickValuePerLotAccount);

  return {
    priceDistance: priceDistance.toFixed(priceDecimals),
    primaryDistanceValue: tickDistance
      .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
      .toFixed(1),
    primaryDistanceUnit: 'tick',
    tickDistance: tickDistance
      .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
      .toFixed(1),
    pipDistance: null,
    pointDistance: pointDistance
      ? pointDistance.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
      : null,
    tickValuePerLotAccount: tickValuePerLotAccount
      .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
      .toFixed(4),
    pipValuePerLotAccount: null,
    pointValuePerLotAccount: pointValuePerLotAccount
      ? pointValuePerLotAccount
          .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
          .toFixed(4)
      : null,
    slLossPerLotAccount: slLossPerLotAccount.toString(),
  };
}
