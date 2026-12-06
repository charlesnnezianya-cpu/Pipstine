export type SpecificationStatus =
  | 'verified'
  | 'pending_verification'
  | 'outdated'
  | 'unsupported';

export type AssetClass = 'forex' | 'metals' | 'indices' | 'commodities';

export type PlatformId = 'MT4' | 'MT5' | 'EXNESS_TERMINAL' | 'WEB_TERMINAL';

export type AccountTypeId =
  | 'exness_standard'
  | 'exness_standard_cent'
  | 'exness_pro'
  | 'exness_raw_spread'
  | 'exness_zero';

export type TradeDirection = 'long' | 'short';

export type RiskMode = 'percentage' | 'fixed';

export type SpreadApplicationMode = 'additive_cost' | 'included_in_entry_sl';

export type PriceSourceMode = 'manual' | 'delayed' | 'live';

export type RateSourceMode =
  | 'identity'
  | 'derived_from_entry'
  | 'manual'
  | 'delayed_api'
  | 'live_api';

export type DataProvenance =
  | 'calculated'
  | 'user_assumption'
  | 'broker_spec'
  | 'market_data'
  | 'estimated';

export interface DataSourceRecord {
  id: string;
  name: string;
  url?: string;
  authorityType: 'broker_portal' | 'reference_template' | 'fx_feed' | 'manual_operator';
  notes?: string;
}

export interface PlatformProfile {
  id: PlatformId;
  name: string;
  shortName: string;
  vendor: string;
}

export interface BrokerProfile {
  id: string;
  name: string;
  website: string;
  supportedAccountTypes: AccountTypeId[];
}

export interface AccountTypeProfile {
  id: AccountTypeId;
  brokerId: string;
  name: string;
  isCentAccount: boolean;
  defaultAccountCurrency: string;
  supportedAccountCurrencies: string[];
  supportedPlatforms: PlatformId[];
  executionType: string;
  commissionModelSummary: string;
  description: string;
}

export interface InstrumentDefinition {
  id: string; // canonical e.g. 'EUR/USD', 'XAU/USD', 'US30', 'USOIL'
  symbol: string;
  displayName: string;
  assetClass: AssetClass;
  baseCurrency: string;
  quoteCurrency: string;
  priceDecimals: number;
  /** Standard pip increment (null when instrument does not use pips, e.g. indices) */
  pipSize: string | null;
  /** Minimum point unit (often equals tickSize on 5-digit/2-digit quotes) */
  pointSize: string;
  /** Label for the primary move metric */
  primaryDistanceUnit: 'pip' | 'point' | 'tick';
  description: string;
}

export interface CommissionRule {
  mode: 'none' | 'per_lot_round_turn' | 'per_lot_per_side' | 'percentage_notional';
  /** Amount in commission currency per lot (or percentage when mode === 'percentage_notional') */
  amount: string;
  currency: string;
  notes?: string;
}

export interface MarginRule {
  mode: 'leverage_capped' | 'fixed_percentage';
  /** Maximum permitted leverage for this instrument on this account (e.g. 2000 for FX, 400 for indices) */
  maxLeverage: number;
  /** Used when mode === 'fixed_percentage' (e.g. '0.5' means 0.5%) */
  fixedMarginPercent?: string;
  notes?: string;
}

export interface InstrumentSpecification {
  id: string;
  brokerId: string;
  accountTypeId: AccountTypeId;
  instrumentId: string;
  status: SpecificationStatus;
  /** Platform-specific symbol names, e.g., { MT4: 'EURUSDm', MT5: 'EURUSD' } */
  platformSymbols: Partial<Record<PlatformId, string>>;
  /** Units of base/underlying per 1.00 standard/cent lot. Null when unavailable/unsupported. */
  contractSize: string | null;
  /** Minimum price movement increment. Null when unavailable. */
  tickSize: string | null;
  /** Optional explicit tick value in quote currency per 1.00 lot; if null, derived as contractSize * tickSize */
  tickValueOverrideQuote?: string | null;
  minVolume: string | null;
  maxVolume: string | null;
  volumeStep: string | null;
  volumePrecision: number;
  defaultSpreadTicks: string | null;
  commissionRule: CommissionRule;
  marginRule: MarginRule;
  /** Provenance & verification governance */
  source: string;
  sourceUrl?: string;
  lastCheckedAt: string;
  version: string;
  verificationNotes?: string;
}

export interface CurrencyRateRecord {
  fromCurrency: string;
  toCurrency: string;
  rate: string;
  provider: string;
  sourceMode: RateSourceMode;
  timestamp: string;
}

export interface CalculationInput {
  brokerId: string;
  accountTypeId: AccountTypeId;
  platformId: PlatformId;
  instrumentId: string;
  direction: TradeDirection;
  accountBalance: string;
  accountCurrency: string;
  accountLeverage: number;
  riskMode: RiskMode;
  riskPercent: string;
  fixedRiskAmount: string;
  entryPrice: string;
  stopLossPrice: string;
  takeProfitPrice?: string;
  priceSourceMode: PriceSourceMode;
  /** Spread in broker points/ticks */
  spreadTicks: string;
  spreadApplicationMode: SpreadApplicationMode;
  /** Optional user override for round-turn commission per lot in account currency (or leave empty to use broker spec) */
  commissionOverridePerLot?: string;
  /** Slippage assumption in broker points/ticks */
  slippageTicks: string;
  /** Conversion rate from Instrument Quote Currency -> Account Currency */
  quoteToAccountRate?: CurrencyRateRecord | null;
  /** Conversion rate from Commission Currency -> Account Currency (if commission rule uses a different currency) */
  commissionToAccountRate?: CurrencyRateRecord | null;
  /** When true, blocks any calculation whose broker spec status is not 'verified' */
  strictVerifiedOnly: boolean;
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  code: string;
  severity: ValidationSeverity;
  field?: string;
  message: string;
  resolution: string;
}

export interface CalculationMetricItem {
  key: string;
  label: string;
  value: string;
  unit?: string;
  provenance: DataProvenance;
  detail?: string;
}

export interface CalculationBreakdownStep {
  stepNumber: number;
  title: string;
  formula: string;
  substituted: string;
  result: string;
  provenance: DataProvenance;
}

export interface CalculationOutputValues {
  recommendedLots: string;
  rawUnroundedLots: string;
  roundingDeltaLots: string;
  positionUnits: string;
  volumeCappedByMax: boolean;
  belowMinVolume: boolean;

  riskBudgetAccount: string;
  requestedRiskPercent: string;
  finalEstimatedLossAtSlAccount: string;
  actualRiskPercent: string;
  actualSlLossOnlyAccount: string;

  priceDistance: string;
  pipDistance: string | null;
  pointDistance: string;
  tickDistance: string;

  pipValuePerLotAccount: string | null;
  pipValueAtRecommendedLotsAccount: string | null;
  tickValuePerLotAccount: string;
  tickValueAtRecommendedLotsAccount: string;

  estimatedSpreadCostAccount: string;
  spreadIncludedInSlNote: string;
  estimatedCommissionAccount: string;
  commissionSourceLabel: string;
  estimatedSlippageCostAccount: string;
  totalEstimatedTradingCostsAccount: string;

  notionalExposureQuote: string;
  notionalExposureAccount: string;
  effectiveLeverage: number;
  estimatedMarginAccount: string;
  freeMarginAfterOpenAccount: string;
  marginUtilizationPercent: string;

  grossRiskRewardRatio: string | null;
  netRiskRewardRatio: string | null;
  grossPotentialProfitAccount: string | null;
  netPotentialProfitAccount: string | null;

  quoteToAccountRateUsed: CurrencyRateRecord;
  commissionToAccountRateUsed: CurrencyRateRecord | null;
}

export interface CalculationResult {
  valid: boolean;
  canCalculate: boolean;
  issues: ValidationIssue[];
  output: CalculationOutputValues | null;
  breakdown: CalculationBreakdownStep[];
  specificationSnapshot: {
    status: SpecificationStatus | 'missing';
    version: string;
    source: string;
    lastCheckedAt: string;
    platformSymbol: string | null;
  };
  calculatedAt: string;
}

export interface SavedCalculationRecord {
  id: string;
  createdAt: string;
  input: CalculationInput;
  result: CalculationResult;
  notes?: string;
  storageBackend: 'supabase_postgres' | 'local_memory';
}

export interface VerificationTestCaseResult {
  id: string;
  category: string;
  testName: string;
  description: string;
  expectedSummary: string;
  actualSummary: string;
  passed: boolean;
  specificationVersion: string;
  timestamp: string;
  details?: string;
}

export interface VerificationReport {
  generatedAt: string;
  engineVersion: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  results: VerificationTestCaseResult[];
}
