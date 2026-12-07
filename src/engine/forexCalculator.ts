import Decimal from './decimal.ts';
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
  const pipValuePerLotAccount = spec.tickValueDerived
    ? contractSize.mul(pipSize).mul(profitToAccountRate)
    : tickValueProfit.mul(pipSize).mul(profitToAccountRate).div(tickSize);

  const slLossPerLotAccount = spec.tickValueDerived
    ? priceDistance.mul(contractSize).mul(profitToAccountRate)
    : tickDistance.mul(tickValuePerLotAccount);

  const distanceDecimals = Math.max(priceDecimals, priceDistance.decimalPlaces());

  return {
    priceDistance: priceDistance.toFixed(distanceDecimals),
    primaryDistanceValue: pipDistance.toFixed(1),
    primaryDistanceUnit: 'pip',
    tickDistance: tickDistance.toFixed(1),
    pipDistance: pipDistance.toFixed(1),
    pointDistance: null,
    tickValuePerLotAccount: tickValuePerLotAccount.toFixed(4),
    pipValuePerLotAccount: pipValuePerLotAccount.toFixed(4),
    pointValuePerLotAccount: null,
    slLossPerLotAccount: slLossPerLotAccount.toString(),
  };
}
