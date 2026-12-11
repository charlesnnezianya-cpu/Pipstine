export type AssetCategory =
  | 'forex'
  | 'metals'
  | 'indices'
  | 'energy'
  | 'commodities';

export type TradeDirection = 'buy' | 'sell';

export type CalculationMethod = 'entry_price' | 'pips';

export type RiskMode = 'percentage' | 'fixed';

export type SpreadApplicationMode = 'additive_cost' | 'included_in_entry_sl';

export type PriceSourceMode = 'manual' | 'delayed' | 'live';

export type RateSourceMode =
  | 'identity'
  | 'derived_from_entry'
  | 'cross_path'
  | 'manual'
  | 'delayed_api'
  | 'live_api';

export type SpecificationVerificationStatus =
  | 'verified'
  | 'provider_published_unverified'
  | 'source_checked'
  | 'source_not_checked'
  | 'partially_source_checked'
  | 'verified_against_published_specification'
  | 'manually_configured'
  | 'needs_review'
  | 'user_entered'
  | 'unsupported';

export type ValueProvenanceLabel =
  | 'Verified'
  | 'Provider-published (unverified)'
  | 'Estimated'
  | 'User-entered'
  | 'Not included';

export interface SpecificationRevision {
  version: string;
  updatedAt: string;
  authoritativeSource: string;
  sourceReference: string;
  summary: string;
}

export interface VenueSpecificationProfile {
  profileId: string;
  label: string;
  providerName: string;
  instrumentSymbol: string;
  contractSize: string;
  contractUnit: string;
  tickSize: string;
  /** Explicit tick value per 1.00 lot/contract in profit currency */
  tickValue: string;
  /** Optional explicit tick value override; when null, derived from contractSize * tickSize or tickValue */
  tickValueOverride: string | null;
  /** Pip size where applicable (Forex only; null for metals, indices, energy, commodities) */
  pipSize: string | null;
  /** Point increment (e.g., 1 for 1.00 price unit on indices/metals/commodities; null for Forex) */
  pointSize: string | null;
  /** Value per 1 point move per 1.00 lot/contract in profit currency (null when not point-based) */
  pointValue: string | null;
  volumeMin: string;
  volumeMax: string;
  volumeStep: string;
  volumePrecision: number;
  profitCurrency: string;
  pricePrecision: number;
  marginMethod: string;
  authoritativeSource: string;
  sourceReference: string;
  sourceUrl: string | null;
  lastVerificationDate: string;
  version: string;
  verificationStatus: SpecificationVerificationStatus;
  previousVersions?: SpecificationRevision[];
}

export interface InstrumentDefinition {
  id: string; // e.g. 'EUR/USD', 'XAU/USD', 'US30', 'WTI'
  symbol: string;
  displayName: string;
  category: AssetCategory;
  baseCurrency: string;
  quoteCurrency: string;
  profitCurrency: string;
  priceDecimals: number;
  /** Distance unit label shown in results */
  distanceUnit: 'pip' | 'point' | 'tick';
  /** True when user must select a venue profile or confirm manual specs before calculation */
  requiresSpecificationConfirmation: boolean;
  /** Available specification profiles for this instrument (empty if unsupported/manual-only) */
  profiles: VenueSpecificationProfile[];
  notes: string;
}

export interface MarketPriceRecord {
  instrumentId: string;
  price: string;
  provider: string;
  sourceMode: PriceSourceMode;
  retrievedAt: string;
  isStale: boolean;
  freshnessStatus?: RateFreshnessStatus;
  marketSymbol?: string;
}

export type RateFreshnessStatus =
  | 'live'
  | 'delayed'
  | 'cached'
  | 'stale'
  | 'unavailable';

export interface CurrencyRateRecord {
  fromCurrency: string;
  toCurrency: string;
  rate: string;
  provider: string;
  sourceMode: RateSourceMode;
  timestamp: string;
  /** Intermediate path if cross-rate was constructed, e.g. ['EUR', 'USD', 'NGN'] */
  path?: string[];
  isStale?: boolean;
  /** Explicit market data freshness classification */
  freshnessStatus?: RateFreshnessStatus;
  /** Reference publication date from upstream provider when applicable */
  providerDate?: string;
}

export interface AdvancedSpecificationOverrides {
  selectedProfileId?: string;
  contractSize?: string;
  tickSize?: string;
  tickValueOverride?: string;
  pointSize?: string;
  pipSize?: string;
  profitCurrency?: string;
  volumeStep?: string;
  volumeMin?: string;
  confirmed?: boolean;
}

export interface TradingCostInput {
  spreadTicks?: string;
  spreadMode: SpreadApplicationMode;
  commissionPerLot?: string;
  commissionCurrency?: string;
  slippageTicks?: string;
}

export interface PositionCalculationInput {
  accountBalance: string;
  accountCurrency: string;
  category: AssetCategory;
  instrumentId: string;
  direction: TradeDirection;
  calculationMethod?: CalculationMethod;
  entryPrice: string;
  stopLossPrice: string;
  takeProfitPrice?: string;
  stopLossPips?: string;
  takeProfitPips?: string;
  priceSourceMode: PriceSourceMode;
  /** ISO timestamp of market quote if delayed/live/manual staleness is tracked */
  priceTimestamp?: string;
  riskMode: RiskMode;
  riskPercent: string;
  fixedRiskAmount: string;
  /** Primary quote/profit -> account conversion rate (direct or manual) */
  quoteToAccountRate?: CurrencyRateRecord | null;
  /** Optional intermediate legs for cross-currency conversion (e.g. EUR->USD and USD->NGN) */
  crossConversionLegs?: CurrencyRateRecord[];
  /** Optional commission currency -> account currency rate */
  commissionToAccountRate?: CurrencyRateRecord | null;
  /** Optional user-confirmed profile or custom specification overrides */
  specificationOverrides?: AdvancedSpecificationOverrides | null;
  /** Optional spread, commission, and slippage */
  tradingCosts?: TradingCostInput;
}

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  code: string;
  severity: ValidationSeverity;
  field?: string;
  message: string;
}

export interface ResolvedSpecification {
  instrumentId: string;
  category: AssetCategory;
  profileLabel: string;
  providerName: string;
  instrumentSymbol: string;
  contractSize: string;
  contractUnit: string;
  tickSize: string;
  tickValueProfitCurrency: string;
  tickValueDerived: boolean;
  pipSize: string | null;
  pointSize: string | null;
  pointValueProfitCurrency: string | null;
  profitCurrency: string;
  pricePrecision: number;
  volumeMin: string;
  volumeMax: string;
  volumeStep: string;
  volumePrecision: number;
  marginMethod: string;
  authoritativeSource: string;
  sourceReference: string;
  sourceUrl: string | null;
  lastVerificationDate: string;
  version: string;
  verificationStatus: SpecificationVerificationStatus;
  previousVersions: SpecificationRevision[];
}

export interface TradingCostBreakdown {
  spreadCostAccount: string;
  spreadIncludedInRisk: boolean;
  spreadSupplied: boolean;
  commissionCostAccount: string;
  commissionSupplied: boolean;
  slippageCostAccount: string;
  slippageSupplied: boolean;
  totalTransactionCostAccount: string;
  costStatusSummary: string;
}

export interface AssetDistanceAndUnitValues {
  priceDistance: string;
  primaryDistanceValue: string;
  primaryDistanceUnit: 'pip' | 'point' | 'tick';
  tickDistance: string;
  pipDistance: string | null;
  pointDistance: string | null;
  tickValuePerLotAccount: string;
  pipValuePerLotAccount: string | null;
  pointValuePerLotAccount: string | null;
  slLossPerLotAccount: string;
}

export interface PositionCalculationOutput {
  recommendedLots: string;
  rawUnroundedLots: string;
  positionUnits: string;
  positionUnitLabel: string;

  plannedMonetaryRisk: string;
  plannedRiskPercent: string;
  actualMonetaryRisk: string;
  actualRiskPercent: string;
  /** SL price movement loss only (before trading costs) */
  estimatedLossAtStopLoss: string;
  /** Net risk = SL price loss + applicable trading costs */
  estimatedNetRiskAfterCosts: string;

  stopLossDistanceFormatted: string;
  takeProfitDistanceFormatted: string | null;
  riskRewardRatio: string | null;
  netRiskRewardRatio: string | null;
  estimatedProfitAtTakeProfit: string | null;
  estimatedNetProfitAtTakeProfit: string | null;

  distances: AssetDistanceAndUnitValues;
  costs: TradingCostBreakdown;
  resolvedSpec: ResolvedSpecification;
  conversionRateUsed: CurrencyRateRecord;
  belowMinVolume: boolean;
  cappedAtMaxVolume: boolean;
  roundingMethod: string;
}

export interface PositionCalculationResult {
  valid: boolean;
  canCalculate: boolean;
  issues: ValidationIssue[];
  output: PositionCalculationOutput | null;
  instrument: InstrumentDefinition | null;
  calculatedAt: string;
}

export interface CalculationReportData {
  reportId: string;
  generatedAt: string;
  disclaimer: string;
  summary: {
    instrument: string;
    assetCategory: string;
    direction: string;
    accountBalance: string;
    accountCurrency: string;
    entryPrice: string;
    stopLossPrice: string;
    takeProfitPrice: string;
    selectedRisk: string;
    plannedRiskPercent: string;
    plannedMonetaryRisk: string;
    calculatedPositionSize: string;
    actualMonetaryRisk: string;
    actualRiskPercent: string;
    stopLossDistance: string;
    takeProfitDistance: string;
    riskRewardRatio: string;
    estimatedLossAtStopLoss: string;
    estimatedProfitAtTakeProfit: string;
    estimatedTotalCost: string;
    estimatedNetRisk: string;
  };
  technicalDetails: {
    contractSpecification: string;
    specificationStatus: string;
    specificationSource: string;
    specificationVersion: string;
    unitValue: string;
    currencyConversionRate: string;
    conversionSource: string;
    dataTimestamps: string;
    volumeIncrement: string;
    roundingMethod: string;
    estimatedCostsStatus: string;
    warningsAndLimitations: string[];
  };
}
