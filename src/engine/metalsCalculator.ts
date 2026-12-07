import Decimal from './decimal.ts';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
} from '../domain/types.ts';
import { computeTickAndPointDistancesAndValues } from './distanceCalculator.ts';

/**
 * Metals calculation engine: strictly tick- and troy-ounce/unit-based.
 * Never applies Forex pip formulas to metals.
 */
export function computeMetalsDistancesAndValues(params: {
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
