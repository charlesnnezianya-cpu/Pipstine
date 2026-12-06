import Decimal from 'decimal.js';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
} from '../domain/types.ts';

export function computeForexDistancesAndValues(params: {
  entryPrice: Decimal;
  stopLossPrice: Decimal;
  spec: ResolvedSpecification;
  profitToAccountRate: Decimal;
  priceDecimals: number;
}): AssetDistanceAndUnitValues {
  const { entryPrice, stopLossPrice, spec, profitToAccountRate, priceDecimals } =
    params;

  const contractSize = new Decimal(spec.contractSize);
  const tickSize = new Decimal(spec.tickSize);
  const pipSize = new Decimal(spec.pipSize ?? tickSize);

  const priceDistance = entryPrice.minus(stopLossPrice).abs();
  const tickDistance = priceDistance.div(tickSize);
  const pipDistance = priceDistance.div(pipSize);

  const tickValueProfit = new Decimal(spec.tickValueProfitCurrency);
  const tickValuePerLotAccount = tickValueProfit.mul(profitToAccountRate);
  const pipValuePerLotAccount = tickValuePerLotAccount
    .div(tickSize)
    .mul(pipSize);

  const slLossPerLotAccount = tickDistance.mul(tickValuePerLotAccount);

  return {
    priceDistance: priceDistance.toFixed(priceDecimals),
    primaryDistanceValue: pipDistance.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1),
    primaryDistanceUnit: 'pip',
    tickDistance: tickDistance.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1),
    pipDistance: pipDistance.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toFixed(1),
    pointDistance: null,
    tickValuePerLotAccount: tickValuePerLotAccount.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(4),
    pipValuePerLotAccount: pipValuePerLotAccount.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(4),
    pointValuePerLotAccount: null,
    slLossPerLotAccount: slLossPerLotAccount.toString(),
  };
}
