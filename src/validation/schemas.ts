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

export const CurrencyRateSchema = z.object({
  fromCurrency: z.string().trim().min(3).max(5),
  toCurrency: z.string().trim().min(3).max(5),
  rate: positiveDecimalString('Conversion rate'),
  provider: z.string().trim().min(1),
  sourceMode: z.enum(['identity', 'derived_from_entry', 'manual', 'delayed_api']),
  timestamp: z.string().trim().min(1),
});

export const ConfirmedInstrumentSpecsSchema = z.object({
  contractSize: positiveDecimalString('Contract size'),
  pipSize: positiveDecimalString('Pip size'),
  tickSize: positiveDecimalString('Tick size'),
  volumeStep: positiveDecimalString('Volume increment'),
  minVolume: positiveDecimalString('Minimum volume'),
  confirmed: z.boolean(),
});

export const LotCalculationInputSchema = z.object({
  accountBalance: positiveDecimalString('Account balance'),
  accountCurrency: z.string().trim().min(3, 'Account currency is required.').max(5),
  instrumentId: z.string().trim().min(1, 'Currency pair is required.'),
  direction: z.enum(['buy', 'sell']),
  entryPrice: positiveDecimalString('Entry price'),
  stopLossPrice: positiveDecimalString('Stop loss'),
  takeProfitPrice: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || (/^-?\d+(\.\d+)?$/.test(val) && Number(val) > 0),
      'Take profit must be a positive number when provided.'
    ),
  riskMode: z.enum(['percentage', 'fixed']),
  riskPercent: z.string().trim(),
  fixedRiskAmount: z.string().trim(),
  quoteToAccountRate: CurrencyRateSchema.nullable().optional(),
  confirmedSpecs: ConfirmedInstrumentSpecsSchema.nullable().optional(),
});
