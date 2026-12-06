import { InstrumentDefinition } from '../domain/types.ts';

export const SUPPORTED_ACCOUNT_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'NGN',
  'JPY',
  'CAD',
  'AUD',
  'CHF',
  'NZD',
] as const;

function standardFxPair(
  id: string,
  displayName: string,
  category: 'major' | 'cross',
  baseCurrency: string,
  quoteCurrency: string
): InstrumentDefinition {
  const isJpy = quoteCurrency === 'JPY';
  return {
    id,
    displayName,
    category,
    baseCurrency,
    quoteCurrency,
    priceDecimals: isJpy ? 3 : 5,
    contractSize: '100000',
    pipSize: isJpy ? '0.01' : '0.0001',
    tickSize: isJpy ? '0.001' : '0.00001',
    minVolume: '0.01',
    maxVolume: '200',
    volumeStep: '0.01',
    volumePrecision: 2,
    verificationState: 'standard_assumption',
    specificationNote: `Standard FX assumption (not broker-verified): 100,000 ${baseCurrency} per 1.00 lot, pip = ${isJpy ? '0.01' : '0.0001'}, min/step = 0.01 lot. Confirm contract size and volume increment on your trading platform.`,
  };
}

export const INSTRUMENT_REGISTRY: InstrumentDefinition[] = [
  // MAJOR FOREX PAIRS
  standardFxPair('EUR/USD', 'Euro / US Dollar', 'major', 'EUR', 'USD'),
  standardFxPair('GBP/USD', 'British Pound / US Dollar', 'major', 'GBP', 'USD'),
  standardFxPair('USD/JPY', 'US Dollar / Japanese Yen', 'major', 'USD', 'JPY'),
  standardFxPair('AUD/USD', 'Australian Dollar / US Dollar', 'major', 'AUD', 'USD'),
  standardFxPair('USD/CAD', 'US Dollar / Canadian Dollar', 'major', 'USD', 'CAD'),
  standardFxPair('USD/CHF', 'US Dollar / Swiss Franc', 'major', 'USD', 'CHF'),
  standardFxPair('NZD/USD', 'New Zealand Dollar / US Dollar', 'major', 'NZD', 'USD'),

  // CROSS FOREX PAIRS
  standardFxPair('EUR/GBP', 'Euro / British Pound', 'cross', 'EUR', 'GBP'),
  standardFxPair('EUR/JPY', 'Euro / Japanese Yen', 'cross', 'EUR', 'JPY'),
  standardFxPair('GBP/JPY', 'British Pound / Japanese Yen', 'cross', 'GBP', 'JPY'),
  standardFxPair('AUD/JPY', 'Australian Dollar / Japanese Yen', 'cross', 'AUD', 'JPY'),
  standardFxPair('EUR/AUD', 'Euro / Australian Dollar', 'cross', 'EUR', 'AUD'),
  standardFxPair('GBP/AUD', 'British Pound / Australian Dollar', 'cross', 'GBP', 'AUD'),
  standardFxPair('EUR/CAD', 'Euro / Canadian Dollar', 'cross', 'EUR', 'CAD'),
  standardFxPair('CHF/JPY', 'Swiss Franc / Japanese Yen', 'cross', 'CHF', 'JPY'),
  standardFxPair('EUR/CHF', 'Euro / Swiss Franc', 'cross', 'EUR', 'CHF'),
  standardFxPair('GBP/CHF', 'British Pound / Swiss Franc', 'cross', 'GBP', 'CHF'),

  // GOLD — REQUIRES EXPLICIT SPECIFICATION CONFIRMATION
  {
    id: 'XAU/USD',
    displayName: 'Gold / US Dollar',
    category: 'metal',
    baseCurrency: 'XAU',
    quoteCurrency: 'USD',
    priceDecimals: 2,
    contractSize: null,
    pipSize: null,
    tickSize: null,
    minVolume: null,
    maxVolume: '200',
    volumeStep: null,
    volumePrecision: 2,
    verificationState: 'requires_confirmation',
    specificationNote:
      'XAU/USD contract sizes (e.g. 100 oz vs 1 oz vs 10 oz), tick sizes, and pip definitions vary across trading platforms. Confirm specifications before calculating.',
  },
];

export function getInstrumentById(id: string): InstrumentDefinition | undefined {
  return INSTRUMENT_REGISTRY.find((inst) => inst.id === id);
}
