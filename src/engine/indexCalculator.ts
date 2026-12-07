import Decimal from './decimal.ts';
import {
  AssetDistanceAndUnitValues,
  ResolvedSpecification,
} from '../domain/types.ts';
import { computeTickAndPointDistancesAndValues } from './distanceCalculator.ts';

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
  return computeTickAndPointDistancesAndValues({
    ...params,
    primaryDistanceUnit: 'point',
    defaultPointSize: '1',
  });
}
