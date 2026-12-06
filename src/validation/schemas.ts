import { z } from 'zod';

const positiveDecimalString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((val) => {
      if (!/^-?\d+(\.\d+)?$/.test(val)) return false;
      return Number(val) > 0;
    }, `${label} must be a positive number greater than zero.`);

const nonNegativeDecimalString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((val) => {
      if (!/^-?\d+(\.\d+)?$/.test(val)) return false;
      return Number(val) >= 0;
    }, `${label} must be a valid non-negative number.`);

export const CurrencyRateSchema = z.object({
  fromCurrency: z.string().trim().min(2).max(10),
  toCurrency: z.string().trim().min(2).max(10),
  rate: positiveDecimalString('Conversion rate'),
  provider: z.string().trim().min(1, 'Conversion rate provider is required.'),
  sourceMode: z.enum([
    'identity',
    'derived_from_entry',
    'manual',
    'delayed_api',
    'live_api',
  ]),
  timestamp: z.string().trim().min(1),
});

export const CalculationInputSchema = z.object({
  brokerId: z.string().trim().min(1, 'Broker selection is required.'),
  accountTypeId: z.enum([
    'exness_standard',
    'exness_standard_cent',
    'exness_pro',
    'exness_raw_spread',
    'exness_zero',
  ]),
  platformId: z.enum(['MT4', 'MT5', 'EXNESS_TERMINAL', 'WEB_TERMINAL']),
  instrumentId: z.string().trim().min(1, 'Instrument selection is required.'),
  direction: z.enum(['long', 'short']),
  accountBalance: positiveDecimalString('Account balance'),
  accountCurrency: z.string().trim().min(2, 'Account currency is required.').max(10),
  accountLeverage: z
    .number()
    .int('Leverage must be an integer.')
    .min(1, 'Leverage must be at least 1:1.')
    .max(10000, 'Leverage cannot exceed 1:10000.'),
  riskMode: z.enum(['percentage', 'fixed']),
  riskPercent: z.string().trim(),
  fixedRiskAmount: z.string().trim(),
  entryPrice: positiveDecimalString('Entry price'),
  stopLossPrice: positiveDecimalString('Stop loss price'),
  takeProfitPrice: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || (/^-?\d+(\.\d+)?$/.test(val) && Number(val) > 0),
      'Take profit must be a positive number if provided.'
    ),
  priceSourceMode: z.enum(['manual', 'delayed', 'live']),
  spreadTicks: nonNegativeDecimalString('Spread (ticks/points)'),
  spreadApplicationMode: z.enum(['additive_cost', 'included_in_entry_sl']),
  commissionOverridePerLot: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || (/^-?\d+(\.\d+)?$/.test(val) && Number(val) >= 0),
      'Commission override must be non-negative if provided.'
    ),
  slippageTicks: nonNegativeDecimalString('Slippage (ticks/points)'),
  quoteToAccountRate: CurrencyRateSchema.nullable().optional(),
  commissionToAccountRate: CurrencyRateSchema.nullable().optional(),
  strictVerifiedOnly: z.boolean(),
});

export const SpecificationVerificationUpdateSchema = z.object({
  specId: z.string().trim().min(1),
  status: z.enum(['verified', 'pending_verification', 'outdated', 'unsupported']),
  source: z.string().trim().min(5, 'An authoritative source description is required.'),
  sourceUrl: z
    .string()
    .trim()
    .url('Source URL must be a valid https:// or http:// URL.')
    .optional()
    .or(z.literal('')),
  verificationNotes: z
    .string()
    .trim()
    .min(3, 'Please record verification notes explaining how this spec was confirmed.'),
  contractSize: z.string().trim().nullable().optional(),
  tickSize: z.string().trim().nullable().optional(),
  minVolume: z.string().trim().nullable().optional(),
  maxVolume: z.string().trim().nullable().optional(),
  volumeStep: z.string().trim().nullable().optional(),
  defaultSpreadTicks: z.string().trim().nullable().optional(),
  commissionAmount: z.string().trim().optional(),
});

export const SaveCalculationRequestSchema = z.object({
  input: CalculationInputSchema,
  notes: z.string().max(500).optional(),
});
