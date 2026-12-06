import Decimal from 'decimal.js';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
} from '../domain/types.ts';

/**
 * Index calculation engine: strictly point- and tick-based.
 * Never treats index points as Forex pips.
 */
export function computeIndexDistancesAndValues(params: {
  entryPrice: Decimal;
  stopLossPrice: Decimal;
  spec: ResolvedSpecification;
  profitToAccountRate: Decimal;
  priceDecimals: number;
}): AssetDistanceAndUnitValues {
  const { entryPrice, stopLossPrice, spec, profitToAccountRate, priceDecimals } =
    params;

  const tickSize = new Decimal(spec.tickSize);
  const pointSize = new Decimal(spec.pointSize ?? '1');

  const priceDistance = entryPrice.minus(stopLossPrice).abs();
  const tickDistance = priceDistance.div(tickSize);
  const pointDistance = priceDistance.div(pointSize);

  const tickValueProfit = new Decimal(spec.tickValueProfitCurrency);
  const tickValuePerLotAccount = tickValueProfit.mul(profitToAccountRate);
  const pointValuePerLotAccount = tickValuePerLotAccount
    .div(tickSize)
    .mul(pointSize);

  const slLossPerLotAccount = tickDistance.mul(tickValuePerLotAccount);

  return {
    priceDistance: priceDistance.toFixed(priceDecimals),
    primaryDistanceValue: pointDistance.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    primaryDistanceUnit: 'point',
    tickDistance: tickDistance.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1),
    pipDistance: null,
    pointDistance: pointDistance.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    tickValuePerLotAccount: tickValuePerLotAccount.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(4),
    pipValuePerLotAccount: null,
    pointValuePerLotAccount: pointValuePerLotAccount
      .toDecimalPlaces(6, Decimal.ROUND_HALF_UP)
      .toFixed(4),
    slLossPerLotAccount: slLossPerLotAccount.toString(),
  };
}
