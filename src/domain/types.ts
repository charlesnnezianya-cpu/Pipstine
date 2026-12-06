export type TradeDirection = 'buy' | 'sell';

export type RiskMode = 'percentage' | 'fixed';

export type RateSourceMode =
  | 'identity'
  | 'derived_from_entry'
  | 'manual'
  | 'delayed_api';

export type InstrumentCategory = 'major' | 'cross' | 'metal';

export type SpecificationVerificationState =
  | 'standard_assumption'
  | 'requires_confirmation'
  | 'missing';

export type ValueProvenanceLabel =
  | 'Verified'
  | 'Estimated'
  | 'User-provided estimate'
  | 'User-confirmed';

export interface InstrumentDefinition {
  id: string; // e.g. 'EUR/USD', 'XAU/USD'
  displayName: string;
  category: InstrumentCategory;
  baseCurrency: string;
  quoteCurrency: string;
  priceDecimals: number;
  /** Standard assumed contract size, or null when verification/confirmation is required */
  contractSize: string | null;
  /** Standard assumed pip increment, or null when confirmation is required */
  pipSize: string | null;
  tickSize: string | null;
  minVolume: string | null;
  maxVolume: string | null;
  volumeStep: string | null;
  volumePrecision: number;
  verificationState: SpecificationVerificationState;
  specificationNote: string;
}

export interface ConfirmedInstrumentSpecs {
  contractSize: string;
  pipSize: string;
  tickSize: string;
  volumeStep: string;
  minVolume: string;
  confirmed: boolean;
}

export interface CurrencyRateRecord {
  fromCurrency: string;
  toCurrency: string;
  rate: string;
  provider: string;
  sourceMode: RateSourceMode;
  timestamp: string;
}

export interface LotCalculationInput {
  accountBalance: string;
  accountCurrency: string;
  instrumentId: string;
  direction: TradeDirection;
  entryPrice: string;
  stopLossPrice: string;
  takeProfitPrice?: string;
  riskMode: RiskMode;
  riskPercent: string;
  fixedRiskAmount: string;
  quoteToAccountRate?: CurrencyRateRecord | null;
  /** Required for instruments like XAU/USD whose specs vary across venues */
  confirmedSpecs?: ConfirmedInstrumentSpecs | null;
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  code: string;
  severity: ValidationSeverity;
  field?: string;
  message: string;
}

export interface TransparencyMetadata {
  contractSizeUsed: string;
  contractSizeProvenance: ValueProvenanceLabel;
  pipSizeUsed: string;
  pipSizeProvenance: ValueProvenanceLabel;
  volumeStepUsed: string;
  volumeStepProvenance: ValueProvenanceLabel;
  conversionRateUsed: string;
  conversionRatePair: string;
  conversionRateProvenance: ValueProvenanceLabel;
  conversionRateSource: string;
  conversionRateTimestamp: string;
  accountDiffersFromQuoteCurrency: boolean;
}

export interface LotCalculationOutput {
  recommendedLots: string;
  rawUnroundedLots: string;
  positionUnits: string;
  moneyAtRisk: string;
  actualRiskPercent: string;
  requestedRiskBudget: string;
  stopLossPips: string;
  takeProfitPips: string | null;
  riskRewardRatio: string | null;
  pipValuePerLotAccount: string;
  potentialProfitAccount: string | null;
  quoteToAccountRateUsed: CurrencyRateRecord;
  belowMinVolume: boolean;
  cappedAtMaxVolume: boolean;
  transparency: TransparencyMetadata;
}

export interface LotCalculationResult {
  valid: boolean;
  canCalculate: boolean;
  issues: ValidationIssue[];
  output: LotCalculationOutput | null;
  instrument: InstrumentDefinition | null;
}
