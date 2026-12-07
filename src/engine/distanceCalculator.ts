import Decimal from './decimal.ts';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
} from '../domain/types.ts';

/**
 * Shared tick- and point-based distance and unit-value computation for
 * non-Forex instruments (Metals, Indices, Energy, Commodities).
 */
export function computeTickAndPointDistancesAndValues(params: {
  entryPrice: Decimal;
  stopLossPrice: Decimal;
  spec: ResolvedSpecification;
  profitToAccountRate: Decimal;
  priceDecimals: number;
  primaryDistanceUnit: 'tick' | 'point';
  defaultPointSize?: string;
}): AssetDistanceAndUnitValues {
  const {
    entryPrice,
    stopLossPrice,
    spec,
    profitToAccountRate,
    priceDecimals,
    primaryDistanceUnit,
    defaultPointSize,
  } = params;

  const contractSize = new Decimal(spec.contractSize);
  const tickSize = new Decimal(spec.tickSize);
  const resolvedPointSizeStr = spec.pointSize ?? defaultPointSize ?? null;
  const pointSize = resolvedPointSizeStr
    ? new Decimal(resolvedPointSizeStr)
    : null;

  const priceDistance = entryPrice.minus(stopLossPrice).abs();
  const tickDistance = priceDistance.div(tickSize);
  const pointDistance = pointSize ? priceDistance.div(pointSize) : null;

  const tickValueProfit = new Decimal(spec.tickValueProfitCurrency);
  const tickValuePerLotAccount = tickValueProfit.mul(profitToAccountRate);
  const pointValuePerLotAccount = pointSize
    ? spec.tickValueDerived
      ? contractSize.mul(pointSize).mul(profitToAccountRate)
      : tickValueProfit.mul(pointSize).mul(profitToAccountRate).div(tickSize)
    : null;

  const slLossPerLotAccount = spec.tickValueDerived
    ? priceDistance.mul(contractSize).mul(profitToAccountRate)
    : tickDistance.mul(tickValuePerLotAccount);

  const distanceDecimals = Math.max(priceDecimals, priceDistance.decimalPlaces());
  const formattedTickDistance = tickDistance.toFixed(1);
  const formattedPointDistance = pointDistance ? pointDistance.toFixed(2) : null;

  return {
    priceDistance: priceDistance.toFixed(distanceDecimals),
    primaryDistanceValue:
      primaryDistanceUnit === 'point' && formattedPointDistance !== null
        ? formattedPointDistance
        : formattedTickDistance,
    primaryDistanceUnit,
    tickDistance: formattedTickDistance,
    pipDistance: null,
    pointDistance: formattedPointDistance,
    tickValuePerLotAccount: tickValuePerLotAccount.toFixed(4),
    pipValuePerLotAccount: null,
    pointValuePerLotAccount: pointValuePerLotAccount
      ? pointValuePerLotAccount.toFixed(4)
      : null,
    slLossPerLotAccount: slLossPerLotAccount.toString(),
  };
}
