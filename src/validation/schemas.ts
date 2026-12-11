import { z } from 'zod';
import {
  parseNonNegativeDecimal,
  parsePositiveDecimal,
} from '../engine/decimal.ts';

const positiveDecimalString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine(
      (val) => parsePositiveDecimal(val) !== null,
      `${label} must be a finite positive number greater than zero.`
    );

const optionalNonNegativeDecimalString = (label: string) =>
  z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || parseNonNegativeDecimal(val) !== null,
      `${label} must be a valid non-negative number.`
    );

export const CurrencyRateSchema = z.object({
  fromCurrency: z.string().trim().min(3).max(5),
  toCurrency: z.string().trim().min(3).max(5),
  rate: positiveDecimalString('Conversion rate'),
  provider: z.string().trim().min(1),
  sourceMode: z.enum([
    'identity',
    'derived_from_entry',
    'cross_path',
    'manual',
    'delayed_api',
    'live_api',
  ]),
  timestamp: z.string().trim().min(1),
  path: z.array(z.string()).optional(),
  isStale: z.boolean().optional(),
  freshnessStatus: z
    .enum(['live', 'delayed', 'cached', 'stale', 'unavailable'])
    .optional(),
  providerDate: z.string().optional(),
});

export const PositionCalculationInputSchema = z.object({
  accountBalance: positiveDecimalString('Account balance'),
  accountCurrency: z.string().trim().min(3, 'Account currency is required.').max(5),
  category: z.enum(['forex', 'metals', 'indices', 'energy', 'commodities']),
  instrumentId: z.string().trim().min(1, 'Instrument selection is required.'),
  direction: z.enum(['buy', 'sell']),
  calculationMethod: z.enum(['entry_price', 'pips']).optional(),
  entryPrice: z.string().trim().optional(),
  stopLossPrice: z.string().trim().optional(),
  takeProfitPrice: z
    .string()
    .trim()
    .optional(),
  stopLossPips: z.string().trim().optional(),
  takeProfitPips: z.string().trim().optional(),
  priceSourceMode: z.enum(['manual', 'delayed', 'live']),
  priceTimestamp: z.string().optional(),
  riskMode: z.enum(['percentage', 'fixed']),
  riskPercent: z.string().trim(),
  fixedRiskAmount: z.string().trim(),
  quoteToAccountRate: CurrencyRateSchema.nullable().optional(),
  crossConversionLegs: z.preprocess(
    (val) =>
      Array.isArray(val) ? val.filter((item) => item !== undefined && item !== null) : val,
    z.array(CurrencyRateSchema).optional()
  ),
  commissionToAccountRate: CurrencyRateSchema.nullable().optional(),
  specificationOverrides: z
    .object({
      selectedProfileId: z.string().optional(),
      contractSize: z.string().optional(),
      tickSize: z.string().optional(),
      tickValueOverride: z.string().optional(),
      pointSize: z.string().optional(),
      pipSize: z.string().optional(),
      profitCurrency: z.string().optional(),
      volumeStep: z.string().optional(),
      volumeMin: z.string().optional(),
      confirmed: z.boolean().optional(),
    })
    .nullable()
    .optional(),
  tradingCosts: z
    .object({
      spreadTicks: optionalNonNegativeDecimalString('Spread'),
      spreadMode: z.enum(['additive_cost', 'included_in_entry_sl']),
      commissionPerLot: optionalNonNegativeDecimalString('Commission'),
      commissionCurrency: z.string().optional(),
      slippageTicks: optionalNonNegativeDecimalString('Slippage'),
    })
    .optional(),
});
