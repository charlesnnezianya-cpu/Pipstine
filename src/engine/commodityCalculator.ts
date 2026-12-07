import Decimal from './decimal.ts';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
} from '../domain/types.ts';
import { computeTickAndPointDistancesAndValues } from './distanceCalculator.ts';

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
  return computeTickAndPointDistancesAndValues({
    ...params,
    primaryDistanceUnit: 'tick',
  });
}
