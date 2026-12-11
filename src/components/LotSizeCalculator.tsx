import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowUpRight,
  Calculator,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  Coins,
  Crosshair,
  Layers,
  Percent,
  RefreshCw,
  Repeat,
  RotateCcw,
  Ruler,
  Scale,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  AdvancedSpecificationOverrides,
  AssetCategory,
  CalculationMethod,
  CurrencyRateRecord,
  InstrumentDefinition,
  MarketPriceRecord,
  PositionCalculationInput,
  PositionCalculationResult,
} from '../domain/types.ts';
import { getRequiredConversionPair } from '../engine/currency.ts';
import { parsePositiveDecimal } from '../engine/decimal.ts';
import { calculatePositionSizing } from '../engine/positionEngine.ts';
import {
  getInstrumentById,
  getInstrumentsByCategory,
  SUPPORTED_ACCOUNT_CURRENCIES,
} from '../registry/instruments.ts';
import { CalculationReportPanel } from './CalculationReportPanel.tsx';
import { CopyButton } from './CopyButton.tsx';
import { PairSelector } from './PairSelector.tsx';
import { TradeVisualizer } from './TradeVisualizer.tsx';

function scrollFieldIntoViewIfNeeded(el: HTMLElement | null): void {
  if (!el || typeof window === 'undefined') return;
  const rect = el.getBoundingClientRect();
  const viewHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const headerClearance = 80;
  if (rect.top < headerClearance || rect.bottom > viewHeight - 16) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function scrollResultsStartIntoViewIfNeeded(el: HTMLElement | null): void {
  if (!el || typeof window === 'undefined') return;
  const rect = el.getBoundingClientRect();
  const viewHeight =
    window.innerHeight || document.documentElement.clientHeight;
  // Only bring results panel into view if its top is off-screen or below the lower fold (e.g. mobile stacked view)
  if (rect.top < 72 || rect.top > viewHeight * 0.72) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

const ASSET_CATEGORIES: Array<{
  id: AssetCategory;
  label: string;
  icon: typeof ArrowLeftRight;
}> = [
  { id: 'forex', label: 'Forex', icon: ArrowLeftRight },
  { id: 'metals', label: 'Metals', icon: Coins },
  { id: 'indices', label: 'Indices', icon: ChartNoAxesCombined },
  { id: 'energy', label: 'Energy', icon: Layers },
  { id: 'commodities', label: 'Commodities', icon: Layers },
];

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  NGN: '₦',
  JPY: '¥',
  CHF: 'CHF',
  CAD: 'C$',
  AUD: 'A$',
  NZD: 'NZ$',
};

function getCurrencyBadgeClass(curr: string): string {
  switch (curr) {
    case 'USD':
      return 'text-[var(--pipstine-accent-text)] bg-[#2475F5]/10 border-[#2475F5]/30';
    case 'EUR':
      return 'text-[var(--pipstine-accent-text)] bg-[#2475F5]/10 border-[#2475F5]/30';
    case 'NGN':
      return 'text-[var(--pipstine-success-text)] bg-[#22C58B]/10 border-[#22C58B]/30';
    default:
      return 'text-[var(--pipstine-text-secondary)] bg-[var(--pipstine-control-bg)] border-[var(--pipstine-border)]';
  }
}

function getFreshnessBadgeText(record: CurrencyRateRecord): string {
  if (record.sourceMode === 'manual') return 'User-provided estimate';
  if (record.freshnessStatus === 'stale' || record.isStale) {
    return 'Stale / closed-market rate';
  }
  if (record.freshnessStatus === 'live' || record.sourceMode === 'live_api') {
    return 'Live market rate';
  }
  if (record.freshnessStatus === 'cached') return 'Cached market rate';
  if (record.freshnessStatus === 'delayed' || record.sourceMode === 'delayed_api') {
    return 'Delayed reference rate';
  }
  return 'Reference rate';
}

function getQuoteFreshnessLabel(quote: MarketPriceRecord): string {
  if (quote.freshnessStatus === 'stale' || quote.isStale) {
    return 'Stale quote';
  }
  if (quote.freshnessStatus === 'live' || quote.sourceMode === 'live') {
    return 'Live quote';
  }
  if (quote.freshnessStatus === 'cached') {
    return 'Cached quote';
  }
  return 'Delayed quote';
}

const RISK_PRESETS = ['0.5', '1', '1.5', '2'];
const SAVED_SPECS_STORAGE_KEY = 'pipstine.savedSpecs.v1';

type SavedSpecsMap = Record<string, AdvancedSpecificationOverrides>;

function loadSavedSpecs(): SavedSpecsMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(SAVED_SPECS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SavedSpecsMap) : {};
  } catch {
    return {};
  }
}

function persistSavedSpecs(map: SavedSpecsMap): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SAVED_SPECS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode restriction errors
  }
}

function buildDefaultSpecOverrides(
  instrument: InstrumentDefinition | undefined,
  savedMap: SavedSpecsMap
): AdvancedSpecificationOverrides | null {
  if (!instrument) return null;
  const defaultProfile = instrument.profiles[0];
  const saved = savedMap[instrument.id];
  if (saved) {
    const matchedProfile = saved.selectedProfileId
      ? instrument.profiles.find((p) => p.profileId === saved.selectedProfileId)
      : defaultProfile;
    const validProfile =
      !saved.selectedProfileId ||
      instrument.profiles.length === 0 ||
      Boolean(matchedProfile);
    const resolvedProfile = validProfile ? matchedProfile ?? defaultProfile : defaultProfile;
    return {
      ...saved,
      selectedProfileId: resolvedProfile?.profileId ?? '',
      contractSize:
        saved.contractSize !== undefined
          ? saved.contractSize
          : resolvedProfile?.contractSize ?? '',
    };
  }
  return {
    selectedProfileId: defaultProfile?.profileId ?? '',
    contractSize: defaultProfile?.contractSize ?? '',
    confirmed: true,
  };
}

function createInitialInput(savedMap: SavedSpecsMap): PositionCalculationInput {
  const defaultInst = getInstrumentById('EUR/USD');
  return {
    accountBalance: '10000',
    accountCurrency: 'USD',
    category: 'forex',
    instrumentId: 'EUR/USD',
    direction: 'buy',
    calculationMethod: 'entry_price',
    entryPrice: '',
    stopLossPrice: '',
    takeProfitPrice: '',
    stopLossPips: '',
    takeProfitPips: '',
    priceSourceMode: 'manual',
    priceTimestamp: '',
    riskMode: 'percentage',
    riskPercent: '1',
    fixedRiskAmount: '100',
    quoteToAccountRate: null,
    crossConversionLegs: [],
    commissionToAccountRate: null,
    specificationOverrides: buildDefaultSpecOverrides(defaultInst, savedMap),
    tradingCosts: {
      spreadTicks: '',
      spreadMode: 'additive_cost',
      commissionPerLot: '',
      commissionCurrency: 'USD',
      slippageTicks: '',
    },
  };
}

function formatCleanProfileLabel(label: string): string {
  return label.replace(/\s*\([^)]*\)\s*/g, '').trim();
}

function formatRateForDisplay(rateStr: string): string {
  const dec = parsePositiveDecimal(rateStr);
  if (!dec) return rateStr;
  if (dec.eq(1)) return '1';
  return dec.toSignificantDigits(6).toString();
}

function getPlaceholders(instrumentId: string, direction: 'buy' | 'sell') {
  switch (instrumentId) {
    case 'XAU/USD':
      return {
        entry: '2650.00',
        sl: direction === 'buy' ? '2642.50' : '2657.50',
        tp: direction === 'buy' ? '2672.50' : '2627.50',
      };
    case 'XAG/USD':
      return {
        entry: '31.500',
        sl: direction === 'buy' ? '31.000' : '32.000',
        tp: direction === 'buy' ? '33.000' : '30.000',
      };
    case 'XPT/USD':
      return {
        entry: '960.00',
        sl: direction === 'buy' ? '945.00' : '975.00',
        tp: direction === 'buy' ? '1005.00' : '915.00',
      };
    case 'US30':
      return {
        entry: '44250.00',
        sl: direction === 'buy' ? '44150.00' : '44350.00',
        tp: direction === 'buy' ? '44550.00' : '43950.00',
      };
    case 'US500':
      return {
        entry: '6050.00',
        sl: direction === 'buy' ? '6030.00' : '6070.00',
        tp: direction === 'buy' ? '6110.00' : '5990.00',
      };
    case 'NAS100':
      return {
        entry: '21400.00',
        sl: direction === 'buy' ? '21320.00' : '21480.00',
        tp: direction === 'buy' ? '21640.00' : '21160.00',
      };
    case 'GER40':
      return {
        entry: '20250.00',
        sl: direction === 'buy' ? '20180.00' : '20320.00',
        tp: direction === 'buy' ? '20460.00' : '20040.00',
      };
    case 'UK100':
      return {
        entry: '8300.00',
        sl: direction === 'buy' ? '8260.00' : '8340.00',
        tp: direction === 'buy' ? '8420.00' : '8180.00',
      };
    case 'WTI':
    case 'BRENT':
      return {
        entry: '70.500',
        sl: direction === 'buy' ? '69.800' : '71.200',
        tp: direction === 'buy' ? '72.600' : '68.400',
      };
    case 'NATGAS':
      return {
        entry: '3.250',
        sl: direction === 'buy' ? '3.150' : '3.350',
        tp: direction === 'buy' ? '3.550' : '2.950',
      };
    case 'COPPER':
      return {
        entry: '4.2500',
        sl: direction === 'buy' ? '4.1800' : '4.3200',
        tp: direction === 'buy' ? '4.4600' : '4.0400',
      };
    case 'COFFEE':
      return {
        entry: '280.00',
        sl: direction === 'buy' ? '270.00' : '290.00',
        tp: direction === 'buy' ? '310.00' : '250.00',
      };
    default:
      if (instrumentId.endsWith('/JPY')) {
        return {
          entry: '150.000',
          sl: direction === 'buy' ? '149.500' : '150.500',
          tp: direction === 'buy' ? '151.500' : '148.500',
        };
      }
      if (instrumentId.endsWith('/NGN')) {
        return {
          entry: '1370.000',
          sl: direction === 'buy' ? '1360.000' : '1380.000',
          tp: direction === 'buy' ? '1400.000' : '1340.000',
        };
      }
      return {
        entry: '1.08500',
        sl: direction === 'buy' ? '1.08300' : '1.08700',
        tp: direction === 'buy' ? '1.09100' : '1.07900',
      };
  }
}

function getDistancePlaceholders(
  instrumentId: string,
  distanceUnit: 'pip' | 'point' | 'tick'
) {
  if (distanceUnit === 'pip') {
    return instrumentId.endsWith('/JPY')
      ? { sl: '50', tp: '150' }
      : { sl: '20', tp: '60' };
  }
  if (distanceUnit === 'point') {
    return instrumentId === 'US30'
      ? { sl: '100', tp: '300' }
      : { sl: '20', tp: '60' };
  }
  if (instrumentId === 'XAU/USD') return { sl: '750', tp: '2250' };
  return { sl: '50', tp: '150' };
}

export function LotSizeCalculator() {
  const [savedSpecs, setSavedSpecs] = useState<SavedSpecsMap>(() =>
    loadSavedSpecs()
  );
  const [input, setInput] = useState<PositionCalculationInput>(() =>
    createInitialInput(loadSavedSpecs())
  );
  const [lastCalcInput, setLastCalcInput] =
    useState<PositionCalculationInput | null>(null);
  const [result, setResult] = useState<PositionCalculationResult | null>(null);
  const [isDirtySinceCalc, setIsDirtySinceCalc] = useState(false);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [useCrossPath, setUseCrossPath] = useState(false);

  const [rateLoadingKey, setRateLoadingKey] = useState<string | null>(null);
  const [rateNotice, setRateNotice] = useState<string | null>(null);
  const [marketQuote, setMarketQuote] = useState<MarketPriceRecord | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteNotice, setQuoteNotice] = useState<string | null>(null);
  const contextEpochRef = useRef(0);
  const entryManuallyEditedRef = useRef(false);
  const clientRateCacheRef = useRef<
    Map<string, { record: CurrencyRateRecord; fetchedAtMs: number }>
  >(new Map());
  const clientQuoteCacheRef = useRef<
    Map<string, { quote: MarketPriceRecord; fetchedAtMs: number }>
  >(new Map());
  const inFlightRateFetchRef = useRef<
    Map<string, Promise<{ ok: true; record: CurrencyRateRecord } | { ok: false; error: string }>>
  >(new Map());
  const inFlightQuoteFetchRef = useRef<
    Map<string, Promise<{ ok: true; quote: MarketPriceRecord } | { ok: false; error: string }>>
  >(new Map());
  const skipAutoFetchSlotsRef = useRef<Set<string>>(new Set());

  const entryPriceRef = useRef<HTMLInputElement>(null);
  const stopLossRef = useRef<HTMLInputElement>(null);
  const takeProfitRef = useRef<HTMLInputElement>(null);
  const slPipsRef = useRef<HTMLInputElement>(null);
  const tpPipsRef = useRef<HTMLInputElement>(null);
  const calcButtonRef = useRef<HTMLButtonElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  const categoryInstruments = getInstrumentsByCategory(input.category);
  const selectedInstrument = getInstrumentById(input.instrumentId);
  const activeMethod: CalculationMethod = input.calculationMethod ?? 'entry_price';

  const overrides: AdvancedSpecificationOverrides =
    input.specificationOverrides ?? {
      selectedProfileId: selectedInstrument?.profiles[0]?.profileId ?? '',
      contractSize: selectedInstrument?.profiles[0]?.contractSize ?? '',
      confirmed: true,
    };

  const activeProfile =
    (overrides.selectedProfileId
      ? selectedInstrument?.profiles.find(
          (p) => p.profileId === overrides.selectedProfileId
        )
      : undefined) ?? selectedInstrument?.profiles[0];

  const activeContractSizeValue =
    overrides.contractSize !== undefined
      ? overrides.contractSize
      : activeProfile?.contractSize ?? '';

  const parsedContractSize = parsePositiveDecimal(activeContractSizeValue);
  const contractSizeDiffersFromProfile = Boolean(
    activeProfile &&
      (!parsedContractSize || !parsedContractSize.eq(activeProfile.contractSize))
  );

  const effectiveProfitCurrency = (
    overrides.profitCurrency?.trim() ||
    activeProfile?.profitCurrency ||
    selectedInstrument?.profitCurrency ||
    'USD'
  ).toUpperCase();

  const hasCustomSpecValues = Boolean(
    contractSizeDiffersFromProfile ||
      overrides.tickSize?.trim() ||
      overrides.volumeStep?.trim() ||
      overrides.volumeMin?.trim() ||
      overrides.tickValueOverride?.trim() ||
      overrides.pointSize?.trim() ||
      overrides.pipSize?.trim() ||
      overrides.profitCurrency?.trim()
  );

  const isManualOnlyInstrument = Boolean(
    selectedInstrument && selectedInstrument.profiles.length === 0
  );
  const manualMissingFields: string[] = [];
  if (isManualOnlyInstrument) {
    if (!overrides.contractSize?.trim()) manualMissingFields.push('Contract Size');
    if (!overrides.tickSize?.trim()) manualMissingFields.push('Tick Size');
    if (!overrides.volumeStep?.trim())
      manualMissingFields.push('Volume Increment');
    if (!overrides.volumeMin?.trim())
      manualMissingFields.push('Minimum Volume');
  }

  const requiredConversionPair = selectedInstrument
    ? getRequiredConversionPair({
        profitCurrency: effectiveProfitCurrency,
        accountCurrency: input.accountCurrency,
        instrumentBaseCurrency: selectedInstrument.baseCurrency,
        instrumentQuoteCurrency: selectedInstrument.quoteCurrency,
        entryPrice:
          activeMethod === 'entry_price' ? input.entryPrice : undefined,
      })
    : null;

  const accountDiffersFromProfit = Boolean(
    selectedInstrument &&
      input.accountCurrency.toUpperCase() !== effectiveProfitCurrency
  );

  const commCurrency = (
    input.tradingCosts?.commissionCurrency || input.accountCurrency
  ).toUpperCase();
  const commissionHasAmount =
    parsePositiveDecimal(input.tradingCosts?.commissionPerLot) !== null;
  const needsSeparateCommissionRate = Boolean(
    commissionHasAmount &&
      commCurrency !== input.accountCurrency.toUpperCase() &&
      commCurrency !== effectiveProfitCurrency
  );

  const markDirty = () => {
    if (result !== null) setIsDirtySinceCalc(true);
  };

  const updateField = <K extends keyof PositionCalculationInput>(
    key: K,
    value: PositionCalculationInput[K]
  ) => {
    setInput((prev) => ({ ...prev, [key]: value }));
    markDirty();
  };

  const updateOverride = <K extends keyof AdvancedSpecificationOverrides>(
    key: K,
    value: AdvancedSpecificationOverrides[K]
  ) => {
    const updated: AdvancedSpecificationOverrides = {
      ...overrides,
      [key]: value,
      confirmed: true,
    };
    const nextSaved = { ...savedSpecs, [input.instrumentId]: updated };
    setSavedSpecs(nextSaved);
    persistSavedSpecs(nextSaved);
    setInput((prev) => ({
      ...prev,
      specificationOverrides: updated,
    }));
    markDirty();
  };

  const handleProfileSelect = (nextProfileId: string) => {
    const nextProfile = selectedInstrument?.profiles.find(
      (p) => p.profileId === nextProfileId
    );
    const updated: AdvancedSpecificationOverrides = {
      selectedProfileId: nextProfileId,
      contractSize: nextProfile?.contractSize ?? '',
      confirmed: true,
    };
    const nextSaved = { ...savedSpecs, [input.instrumentId]: updated };
    setSavedSpecs(nextSaved);
    persistSavedSpecs(nextSaved);
    setInput((prev) => ({
      ...prev,
      specificationOverrides: updated,
    }));
    markDirty();
  };

  const handleResetInstrumentSpec = () => {
    if (!selectedInstrument) return;
    const defaultProfile = selectedInstrument.profiles[0];
    const nextSaved = { ...savedSpecs };
    delete nextSaved[selectedInstrument.id];
    setSavedSpecs(nextSaved);
    persistSavedSpecs(nextSaved);
    setInput((prev) => ({
      ...prev,
      specificationOverrides: {
        selectedProfileId: defaultProfile?.profileId ?? '',
        contractSize: defaultProfile?.contractSize ?? '',
        confirmed: true,
      },
    }));
    markDirty();
  };

  const updateTradingCost = (
    key:
      | 'spreadTicks'
      | 'spreadMode'
      | 'commissionPerLot'
      | 'commissionCurrency'
      | 'slippageTicks',
    value: string
  ) => {
    setInput((prev) => ({
      ...prev,
      tradingCosts: {
        spreadMode: prev.tradingCosts?.spreadMode ?? 'additive_cost',
        ...prev.tradingCosts,
        [key]: value,
      },
    }));
    markDirty();
  };

  const handleCategoryChange = (nextCategory: AssetCategory) => {
    const available = getInstrumentsByCategory(nextCategory);
    const nextInst = available[0];
    if (!nextInst) return;

    contextEpochRef.current += 1;
    entryManuallyEditedRef.current = false;
    skipAutoFetchSlotsRef.current.clear();
    setRateLoadingKey(null);
    setMarketQuote(null);
    setQuoteNotice(null);
    setInput((prev) => ({
      ...prev,
      category: nextCategory,
      instrumentId: nextInst.id,
      entryPrice: '',
      stopLossPrice: '',
      takeProfitPrice: '',
      stopLossPips: '',
      takeProfitPips: '',
      priceSourceMode: 'manual',
      priceTimestamp: '',
      quoteToAccountRate: null,
      crossConversionLegs: [],
      specificationOverrides: buildDefaultSpecOverrides(nextInst, savedSpecs),
    }));
    setUseCrossPath(false);
    setRateNotice(null);
    markDirty();
  };

  const handleInstrumentChange = (nextInstrumentId: string) => {
    const nextInst = getInstrumentById(nextInstrumentId);
    if (!nextInst) return;

    contextEpochRef.current += 1;
    entryManuallyEditedRef.current = false;
    skipAutoFetchSlotsRef.current.clear();
    setRateLoadingKey(null);
    setMarketQuote(null);
    setQuoteNotice(null);
    setInput((prev) => ({
      ...prev,
      instrumentId: nextInstrumentId,
      category: nextInst.category,
      entryPrice: '',
      stopLossPrice: '',
      takeProfitPrice: '',
      stopLossPips: '',
      takeProfitPips: '',
      priceSourceMode: 'manual',
      priceTimestamp: '',
      quoteToAccountRate: null,
      crossConversionLegs: [],
      specificationOverrides: buildDefaultSpecOverrides(nextInst, savedSpecs),
    }));
    setUseCrossPath(false);
    setRateNotice(null);
    markDirty();
  };

  const handleAccountCurrencyChange = (nextCurrency: string) => {
    contextEpochRef.current += 1;
    skipAutoFetchSlotsRef.current.clear();
    setRateLoadingKey(null);
    setInput((prev) => ({
      ...prev,
      accountCurrency: nextCurrency,
      quoteToAccountRate: null,
      crossConversionLegs: [],
      commissionToAccountRate: null,
      tradingCosts: {
        spreadMode: prev.tradingCosts?.spreadMode ?? 'additive_cost',
        ...prev.tradingCosts,
        commissionCurrency: nextCurrency,
      },
    }));
    setUseCrossPath(false);
    setRateNotice(null);
    markDirty();
  };

  const applyFetchedRateRecord = useCallback(
    (
      fromCurrency: string,
      toCurrency: string,
      target: 'direct' | 'leg1' | 'leg2' | 'commission',
      record: CurrencyRateRecord
    ) => {
      if (target === 'direct') {
        setInput((prev) => ({ ...prev, quoteToAccountRate: record }));
        setResult((prevRes) => {
          if (prevRes !== null) setIsDirtySinceCalc(true);
          return prevRes;
        });
      } else if (target === 'commission') {
        setInput((prev) => ({ ...prev, commissionToAccountRate: record }));
        setResult((prevRes) => {
          if (prevRes !== null) setIsDirtySinceCalc(true);
          return prevRes;
        });
      } else {
        const fromUpper = fromCurrency.toUpperCase();
        const toUpper = toCurrency.toUpperCase();
        setInput((prev) => {
          const others = (prev.crossConversionLegs ?? []).filter(
            (l): l is CurrencyRateRecord =>
              Boolean(l) &&
              !(
                l.fromCurrency.toUpperCase() === fromUpper &&
                l.toCurrency.toUpperCase() === toUpper
              )
          );
          const legs =
            target === 'leg1' ? [record, ...others] : [...others, record];
          return { ...prev, crossConversionLegs: legs };
        });
        setResult((prevRes) => {
          if (prevRes !== null) setIsDirtySinceCalc(true);
          return prevRes;
        });
      }
    },
    []
  );

  const fetchMarketQuote = useCallback(
    async (
      instrumentId: string,
      options?: { forceRefresh?: boolean; silent?: boolean }
    ) => {
      const forceRefresh = Boolean(options?.forceRefresh);
      const silent = Boolean(options?.silent);
      const cached = clientQuoteCacheRef.current.get(instrumentId);
      const nowMs = Date.now();

      if (!forceRefresh && cached && nowMs - cached.fetchedAtMs <= 60 * 1000) {
        const cachedQuote: MarketPriceRecord = {
          ...cached.quote,
          freshnessStatus: cached.quote.isStale ? 'stale' : 'cached',
        };
        setMarketQuote(cachedQuote);
        setQuoteNotice(null);
        if (!entryManuallyEditedRef.current) {
          setInput((prev) =>
            prev.instrumentId === instrumentId
              ? {
                  ...prev,
                  entryPrice: cachedQuote.price,
                  priceSourceMode: cachedQuote.sourceMode,
                  priceTimestamp: cachedQuote.retrievedAt,
                }
              : prev
          );
        }
        return;
      }

      const epoch = contextEpochRef.current;
      if (!silent) setQuoteLoading(true);

      try {
        let fetchPromise = !forceRefresh
          ? inFlightQuoteFetchRef.current.get(instrumentId)
          : undefined;

        if (!fetchPromise) {
          fetchPromise = (async () => {
            try {
              const res = await fetch(
                `/api/quote?instrument=${encodeURIComponent(instrumentId)}${
                  forceRefresh ? '&refresh=1' : ''
                }`
              );
              const data = await res.json();
              if (!res.ok || !data.quote) {
                return {
                  ok: false as const,
                  error:
                    data.error ||
                    `Current market quote unavailable for ${instrumentId}. Enter entry price manually.`,
                };
              }
              const quote: MarketPriceRecord = {
                ...data.quote,
                freshnessStatus:
                  data.freshnessStatus ?? data.quote?.freshnessStatus,
              };
              clientQuoteCacheRef.current.set(instrumentId, {
                quote,
                fetchedAtMs: Date.now(),
              });
              return { ok: true as const, quote };
            } catch {
              return {
                ok: false as const,
                error:
                  'Could not reach live market quote feed. Enter entry price manually.',
              };
            }
          })().finally(() => {
            inFlightQuoteFetchRef.current.delete(instrumentId);
          });
          inFlightQuoteFetchRef.current.set(instrumentId, fetchPromise);
        }

        const outcome = await fetchPromise;
        if (contextEpochRef.current !== epoch) return;

        if (!outcome.ok) {
          setMarketQuote(null);
          setQuoteNotice(outcome.error);
          return;
        }

        setMarketQuote(outcome.quote);
        setQuoteNotice(null);
        if (!entryManuallyEditedRef.current) {
          setInput((prev) =>
            prev.instrumentId === instrumentId
              ? {
                  ...prev,
                  entryPrice: outcome.quote.price,
                  priceSourceMode: outcome.quote.sourceMode,
                  priceTimestamp: outcome.quote.retrievedAt,
                }
              : prev
          );
        }
      } finally {
        if (contextEpochRef.current === epoch && !silent) {
          setQuoteLoading(false);
        }
      }
    },
    []
  );

  const handleFetchMarketRate = useCallback(
    async (
      fromCurrency: string,
      toCurrency: string,
      target: 'direct' | 'leg1' | 'leg2' | 'commission',
      forceRefresh = false,
      silent = false
    ) => {
      const fromUpper = fromCurrency.toUpperCase();
      const toUpper = toCurrency.toUpperCase();
      if (fromUpper === toUpper) return;

      const pairKey = `${fromUpper}->${toUpper}`;
      const loadingSlotKey = `${target}:${pairKey}`;
      skipAutoFetchSlotsRef.current.delete(loadingSlotKey);

      const cached = clientRateCacheRef.current.get(pairKey);
      const nowMs = Date.now();
      if (!forceRefresh && cached && nowMs - cached.fetchedAtMs <= 60 * 1000) {
        const cachedRecord: CurrencyRateRecord = {
          ...cached.record,
          freshnessStatus: cached.record.isStale ? 'stale' : 'cached',
        };
        applyFetchedRateRecord(fromUpper, toUpper, target, cachedRecord);
        setRateNotice(null);
        return;
      }

      const epoch = contextEpochRef.current;
      if (!silent) {
        setRateLoadingKey(loadingSlotKey);
        setRateNotice(null);
      }

      try {
        let fetchPromise = !forceRefresh
          ? inFlightRateFetchRef.current.get(pairKey)
          : undefined;

        if (!fetchPromise) {
          fetchPromise = (async () => {
            try {
              const res = await fetch(
                `/api/rates?from=${encodeURIComponent(fromUpper)}&to=${encodeURIComponent(toUpper)}${forceRefresh ? '&refresh=1' : ''}`
              );
              const data = await res.json();
              if (!res.ok || !data.rate) {
                return {
                  ok: false as const,
                  error:
                    data.error ||
                    `Market conversion rate unavailable for ${fromUpper} → ${toUpper}. Enter a manual conversion rate.`,
                };
              }
              const record: CurrencyRateRecord = {
                ...data.rate,
                freshnessStatus: data.freshnessStatus ?? data.rate?.freshnessStatus,
              };
              clientRateCacheRef.current.set(pairKey, {
                record,
                fetchedAtMs: Date.now(),
              });
              return { ok: true as const, record };
            } catch {
              return {
                ok: false as const,
                error: 'Could not reach FX rate service. Enter a manual conversion rate.',
              };
            }
          })().finally(() => {
            inFlightRateFetchRef.current.delete(pairKey);
          });
          inFlightRateFetchRef.current.set(pairKey, fetchPromise);
        }

        const outcome = await fetchPromise;
        if (contextEpochRef.current !== epoch) return;

        if (!outcome.ok) {
          setRateNotice(outcome.error);
          return;
        }

        applyFetchedRateRecord(fromUpper, toUpper, target, outcome.record);
        setRateNotice(null);
      } finally {
        if (contextEpochRef.current === epoch && !silent) {
          setRateLoadingKey((curr) => (curr === loadingSlotKey ? null : curr));
        }
      }
    },
    [applyFetchedRateRecord]
  );

  const handleManualRateChange = (
    fromCurrency: string,
    toCurrency: string,
    rawRate: string,
    target: 'direct' | 'leg1' | 'leg2' | 'commission'
  ) => {
    const slotKey = `${target}:${fromCurrency.toUpperCase()}->${toCurrency.toUpperCase()}`;
    if (rawRate.trim() === '') {
      skipAutoFetchSlotsRef.current.add(slotKey);
    } else {
      skipAutoFetchSlotsRef.current.delete(slotKey);
    }

    const record: CurrencyRateRecord | null =
      rawRate.trim() === ''
        ? null
        : {
            fromCurrency,
            toCurrency,
            rate: rawRate,
            provider: 'User-provided estimate',
            sourceMode: 'manual',
            timestamp: new Date().toISOString(),
          };

    if (target === 'direct') {
      updateField('quoteToAccountRate', record);
    } else if (target === 'commission') {
      updateField('commissionToAccountRate', record);
    } else {
      const fromUpper = fromCurrency.toUpperCase();
      const toUpper = toCurrency.toUpperCase();
      setInput((prev) => {
        const others = (prev.crossConversionLegs ?? []).filter(
          (l): l is CurrencyRateRecord =>
            Boolean(l) &&
            !(
              l.fromCurrency.toUpperCase() === fromUpper &&
              l.toCurrency.toUpperCase() === toUpper
            )
        );
        const legs = record
          ? target === 'leg1'
            ? [record, ...others]
            : [...others, record]
          : others;
        return { ...prev, crossConversionLegs: legs };
      });
      markDirty();
    }
  };

  const handleToggleCrossPath = (enabled: boolean) => {
    contextEpochRef.current += 1;
    skipAutoFetchSlotsRef.current.clear();
    setRateLoadingKey(null);
    setUseCrossPath(enabled);
    setRateNotice(null);
    setInput((prev) => ({
      ...prev,
      quoteToAccountRate: null,
      crossConversionLegs: [],
    }));
    markDirty();
  };

  const handleMethodSelect = (nextMethod: CalculationMethod) => {
    if (activeMethod !== nextMethod) {
      updateField('calculationMethod', nextMethod);
    }
  };

  const resolveErrorTargetId = (field?: string): { elementId: string | null; requiresDrawer: boolean } => {
    if (!field) return { elementId: null, requiresDrawer: false };
    switch (field) {
      case 'accountBalance':
        return { elementId: 'account-balance', requiresDrawer: false };
      case 'specificationOverrides.contractSize':
        return { elementId: 'contract-size', requiresDrawer: false };
      case 'entryPrice':
        return { elementId: 'entry-price', requiresDrawer: false };
      case 'stopLossPrice':
        return { elementId: 'stop-loss', requiresDrawer: false };
      case 'takeProfitPrice':
        return { elementId: 'take-profit', requiresDrawer: false };
      case 'stopLossPips':
        return { elementId: 'sl-pips', requiresDrawer: false };
      case 'takeProfitPips':
        return { elementId: 'tp-pips', requiresDrawer: false };
      case 'riskPercent':
        return { elementId: 'risk-percent', requiresDrawer: false };
      case 'fixedRiskAmount':
        return { elementId: 'fixed-risk-amount', requiresDrawer: false };
      case 'quoteToAccountRate':
        return {
          elementId: useCrossPath ? 'cross-leg1-rate' : 'quote-rate-input',
          requiresDrawer: false,
        };
      case 'specificationOverrides':
        return { elementId: 'adv-contract-size', requiresDrawer: true };
      case 'specificationOverrides.selectedProfileId':
        return { elementId: 'lot-profile-select', requiresDrawer: true };
      case 'specificationOverrides.tickSize':
        return { elementId: 'adv-tick-size', requiresDrawer: true };
      case 'specificationOverrides.tickValueOverride':
        return { elementId: 'adv-tick-value', requiresDrawer: true };
      case 'specificationOverrides.volumeStep':
        return { elementId: 'adv-volume-step', requiresDrawer: true };
      case 'specificationOverrides.volumeMin':
        return { elementId: 'adv-volume-min', requiresDrawer: true };
      case 'specificationOverrides.pipSize':
        return { elementId: 'adv-pip-size', requiresDrawer: true };
      case 'specificationOverrides.pointSize':
        return { elementId: 'adv-point-size', requiresDrawer: true };
      case 'specificationOverrides.profitCurrency':
        return { elementId: 'adv-profit-currency', requiresDrawer: true };
      case 'commissionToAccountRate':
        return { elementId: 'adv-comm-rate', requiresDrawer: true };
      default:
        if (field.startsWith('tradingCosts.')) {
          return { elementId: 'adv-spread-ticks', requiresDrawer: true };
        }
        return { elementId: null, requiresDrawer: false };
    }
  };

  const navigateToField = (field?: string) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const { elementId, requiresDrawer } = resolveErrorTargetId(field);
    if (requiresDrawer && !showAdvanced) {
      setShowAdvanced(true);
    }
    if (!elementId) return;
    requestAnimationFrame(() => {
      const target = document.getElementById(elementId);
      if (!target) return;
      scrollFieldIntoViewIfNeeded(target);
      target.focus({ preventScroll: true });
    });
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    const computed = calculatePositionSizing(input);
    setResult(computed);
    setLastCalcInput(input);
    setIsDirtySinceCalc(false);

    if (typeof window !== 'undefined') {
      const firstError = computed.issues.find((i) => i.severity === 'error');
      if (!computed.canCalculate && firstError) {
        const { elementId } = resolveErrorTargetId(firstError.field);
        if (elementId) {
          navigateToField(firstError.field);
        } else {
          requestAnimationFrame(() => {
            scrollResultsStartIntoViewIfNeeded(resultsRef.current);
          });
        }
      } else {
        requestAnimationFrame(() => {
          scrollResultsStartIntoViewIfNeeded(resultsRef.current);
        });
      }
    }
  };

  const handleReset = () => {
    contextEpochRef.current += 1;
    entryManuallyEditedRef.current = false;
    skipAutoFetchSlotsRef.current.clear();
    setRateLoadingKey(null);
    setMarketQuote(null);
    setQuoteNotice(null);
    const defaultProfile = selectedInstrument?.profiles[0];
    const nextSaved = { ...savedSpecs };
    if (selectedInstrument) {
      delete nextSaved[selectedInstrument.id];
      setSavedSpecs(nextSaved);
      persistSavedSpecs(nextSaved);
    }
    setInput((prev) => ({
      ...createInitialInput(nextSaved),
      category: prev.category,
      instrumentId: prev.instrumentId,
      specificationOverrides: {
        selectedProfileId: defaultProfile?.profileId ?? '',
        contractSize: defaultProfile?.contractSize ?? '',
        confirmed: true,
      },
    }));
    setLastCalcInput(null);
    setResult(null);
    setIsDirtySinceCalc(false);
    setUseCrossPath(false);
    setRateNotice(null);
    void fetchMarketQuote(input.instrumentId, { forceRefresh: true });
  };

  const errors = result?.issues.filter((i) => i.severity === 'error') ?? [];
  const warnings = result?.issues.filter((i) => i.severity === 'warning') ?? [];
  const out = result?.output ?? null;
  const calcInput = lastCalcInput ?? input;
  const placeholders = getPlaceholders(input.instrumentId, input.direction);
  const distanceUnit = selectedInstrument?.distanceUnit ?? 'pip';
  const distanceMethodLabel =
    distanceUnit === 'point'
      ? 'Points'
      : distanceUnit === 'tick'
        ? 'Ticks'
        : 'Pips';
  const distancePlaceholders = getDistancePlaceholders(
    input.instrumentId,
    distanceUnit
  );

  const crossBridgeCurrency =
    requiredConversionPair &&
    requiredConversionPair.fromCurrency !== 'USD' &&
    requiredConversionPair.toCurrency !== 'USD'
      ? 'USD'
      : 'EUR';

  const leg1 = requiredConversionPair
    ? input.crossConversionLegs?.find(
        (l) =>
          Boolean(l) &&
          l.fromCurrency.toUpperCase() ===
            requiredConversionPair.fromCurrency.toUpperCase() &&
          l.toCurrency.toUpperCase() === crossBridgeCurrency.toUpperCase()
      ) ?? null
    : null;
  const leg2 = requiredConversionPair
    ? input.crossConversionLegs?.find(
        (l) =>
          Boolean(l) &&
          l.fromCurrency.toUpperCase() === crossBridgeCurrency.toUpperCase() &&
          l.toCurrency.toUpperCase() ===
            requiredConversionPair.toCurrency.toUpperCase()
      ) ?? null
    : null;

  // Automatically retrieve current market price on instrument selection and refresh silently every 60s when unedited
  useEffect(() => {
    void fetchMarketQuote(input.instrumentId);
    const timer = window.setInterval(() => {
      if (!entryManuallyEditedRef.current) {
        void fetchMarketQuote(input.instrumentId, { forceRefresh: true, silent: true });
      }
    }, 60 * 1000);
    return () => window.clearInterval(timer);
  }, [input.instrumentId, fetchMarketQuote]);

  // Automatically retrieve market conversion rates for ALL supported currency pairs
  useEffect(() => {
    if (!requiredConversionPair) return;
    const fromCurr = requiredConversionPair.fromCurrency.toUpperCase();
    const toCurr = requiredConversionPair.toCurrency.toUpperCase();
    if (!useCrossPath) {
      const slotKey = `direct:${fromCurr}->${toCurr}`;
      if (
        !input.quoteToAccountRate &&
        !skipAutoFetchSlotsRef.current.has(slotKey)
      ) {
        void handleFetchMarketRate(fromCurr, toCurr, 'direct');
      }
    } else {
      const bridge = crossBridgeCurrency.toUpperCase();
      const leg1SlotKey = `leg1:${fromCurr}->${bridge}`;
      if (!leg1 && !skipAutoFetchSlotsRef.current.has(leg1SlotKey)) {
        void handleFetchMarketRate(fromCurr, bridge, 'leg1');
      }
      const leg2SlotKey = `leg2:${bridge}->${toCurr}`;
      if (!leg2 && !skipAutoFetchSlotsRef.current.has(leg2SlotKey)) {
        void handleFetchMarketRate(bridge, toCurr, 'leg2');
      }
    }
  }, [
    requiredConversionPair?.fromCurrency,
    requiredConversionPair?.toCurrency,
    useCrossPath,
    crossBridgeCurrency,
    input.quoteToAccountRate,
    leg1,
    leg2,
    handleFetchMarketRate,
  ]);

  useEffect(() => {
    if (!needsSeparateCommissionRate) return;
    const accountUpper = input.accountCurrency.toUpperCase();
    const slotKey = `commission:${commCurrency}->${accountUpper}`;
    if (
      !input.commissionToAccountRate &&
      !skipAutoFetchSlotsRef.current.has(slotKey)
    ) {
      void handleFetchMarketRate(commCurrency, accountUpper, 'commission');
    }
  }, [
    needsSeparateCommissionRate,
    commCurrency,
    input.accountCurrency,
    input.commissionToAccountRate,
    handleFetchMarketRate,
  ]);

  const currentCurrencySymbol = CURRENCY_SYMBOLS[input.accountCurrency] ?? '$';

  // Helper to extract field-specific error message
  const getFieldError = (fieldPrefix: string): string | null => {
    if (!result) return null;
    const match = result.issues.find(
      (i) =>
        i.severity === 'error' &&
        (i.field === fieldPrefix || i.field?.startsWith(`${fieldPrefix}.`))
    );
    return match ? match.message : null;
  };

  const balanceError = getFieldError('accountBalance');
  const contractSizeError = getFieldError('specificationOverrides.contractSize');
  const entryError = getFieldError('entryPrice');
  const slError = getFieldError('stopLossPrice');
  const tpError = getFieldError('takeProfitPrice');
  const slPipsError = getFieldError('stopLossPips');
  const tpPipsError = getFieldError('takeProfitPips');
  const riskError =
    input.riskMode === 'percentage'
      ? getFieldError('riskPercent')
      : getFieldError('fixedRiskAmount');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start print:block">
      {/* CALCULATOR FORM */}
      <form
        onSubmit={handleCalculate}
        className="lg:col-span-6 space-y-5 print:hidden"
      >
        {/* 1 & 2. Account Balance & Account Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label
              htmlFor="account-balance"
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-main)] mb-1.5"
            >
              <Wallet className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
              <span>Account Balance</span>
            </label>
            <div className="relative flex items-center">
              <span
                className={`absolute left-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-xs font-mono font-bold border ${getCurrencyBadgeClass(
                  input.accountCurrency
                )}`}
              >
                {currentCurrencySymbol}
              </span>
              <input
                id="account-balance"
                type="text"
                inputMode="decimal"
                value={input.accountBalance}
                onChange={(e) => updateField('accountBalance', e.target.value)}
                placeholder="10000"
                className={`w-full h-11 pl-11 pr-3 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] focus-visible:ring-2 focus-visible:ring-[#2475F5]/30 transition-colors ${
                  balanceError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                }`}
              />
            </div>
            {balanceError && (
              <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                <AlertCircle className="h-3 w-3 shrink-0" />
                <span>{balanceError}</span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="account-currency"
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-main)] mb-1.5"
            >
              <Coins className="h-4 w-4 text-[var(--pipstine-text-secondary)]" aria-hidden="true" />
              <span>Currency</span>
            </label>
            <div className="relative">
              <select
                id="account-currency"
                value={input.accountCurrency}
                onChange={(e) => handleAccountCurrencyChange(e.target.value)}
                className="w-full h-11 px-3 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5] focus-visible:ring-2 focus-visible:ring-[#2475F5]/30 transition-colors cursor-pointer appearance-none pr-8"
              >
                {SUPPORTED_ACCOUNT_CURRENCIES.map((curr) => (
                  <option key={curr} value={curr}>
                    {curr} — {CURRENCY_SYMBOLS[curr] ?? curr}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="h-4 w-4 text-[var(--pipstine-text-secondary)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* 3. Asset Category */}
        <div>
          <span
            id="asset-category-label"
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-main)] mb-1.5"
          >
            <Layers className="h-4 w-4 text-[var(--pipstine-text-secondary)]" aria-hidden="true" />
            <span>Asset Category</span>
          </span>
          <div
            role="group"
            aria-labelledby="asset-category-label"
            className="grid grid-cols-3 sm:grid-cols-5 gap-1 p-1 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-lg"
          >
            {ASSET_CATEGORIES.map((cat) => {
              const CatIcon = cat.icon;
              const isSelected = input.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleCategoryChange(cat.id)}
                  className={`h-9 sm:h-8 text-xs sm:text-[11px] font-semibold rounded-md flex items-center justify-center gap-1 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] ${
                    isSelected
                      ? 'bg-[#2475F5] text-white shadow-md'
                      : 'text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)]'
                  }`}
                >
                  <CatIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Instrument & Editable Contract Size */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="instrument-select"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-main)] mb-1.5"
              >
                <ChartNoAxesCombined className="h-4 w-4 text-[var(--pipstine-text-secondary)]" aria-hidden="true" />
                <span>Instrument</span>
              </label>
              <PairSelector
                instruments={categoryInstruments}
                value={input.instrumentId}
                onChange={handleInstrumentChange}
              />
            </div>

            <div>
              <label
                htmlFor="contract-size"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-main)] mb-1.5"
              >
                <Scale className="h-4 w-4 text-[var(--pipstine-text-secondary)]" aria-hidden="true" />
                <span>Contract Size</span>
              </label>
              <div className="relative">
                <input
                  id="contract-size"
                  type="text"
                  inputMode="decimal"
                  value={activeContractSizeValue}
                  onChange={(e) => updateOverride('contractSize', e.target.value)}
                  placeholder={activeProfile?.contractSize || 'e.g. 100000'}
                  className={`w-full h-11 pl-3 pr-14 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    contractSizeError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                {activeProfile?.contractUnit && (
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-[var(--pipstine-text-secondary)]">
                    {activeProfile.contractUnit}
                  </span>
                )}
              </div>
              {contractSizeError && (
                <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{contractSizeError}</span>
                </p>
              )}
            </div>
          </div>

          {manualMissingFields.length > 0 && (
            <div className="border-l-2 border-[#E9B949] pl-3 py-0.5 text-[11px] text-[var(--pipstine-warning-text)] space-y-1">
              <div>
                Manual contract setup is required for{' '}
                <span className="font-semibold text-[var(--pipstine-text-main)]">
                  {selectedInstrument?.displayName ?? selectedInstrument?.id}
                </span>{' '}
                before calculating.
              </div>
              <button
                type="button"
                onClick={() => navigateToField('specificationOverrides')}
                className="text-[var(--pipstine-accent-text)] hover:underline cursor-pointer"
              >
                Open Trading Costs &amp; Custom Options to configure
              </button>
            </div>
          )}
        </div>

        {/* 5. Trade Direction — Permanent BUY (Blue) / SELL (Red) Identity */}
        <div>
          <span
            id="trade-direction-label"
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-main)] mb-1.5"
          >
            <TrendingUp className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
            <span>Trade Direction</span>
          </span>
          <div
            role="group"
            aria-labelledby="trade-direction-label"
            className="grid grid-cols-2 gap-2 p-1.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-lg"
          >
            {/* BUY BUTTON: Always BLUE */}
            <button
              type="button"
              aria-pressed={input.direction === 'buy'}
              onClick={() => updateField('direction', 'buy')}
              className={`h-11 sm:h-10 px-4 rounded-md flex items-center justify-center gap-2 font-bold tracking-wide transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] ${
                input.direction === 'buy'
                  ? 'bg-blue-600 bg-[#2475F5] border-2 border-[#2475F5] text-white shadow-[0_0_15px_-2px_rgba(36,117,245,0.4)] ring-1 ring-[#2475F5]/40'
                  : 'border border-[var(--pipstine-border)] text-[var(--pipstine-accent-text)] hover:bg-[#2475F5]/10'
              }`}
            >
              <TrendingUp className="h-4 w-4 text-current shrink-0" aria-hidden="true" />
              <span className="text-sm">Buy</span>
              {input.direction === 'buy' && (
                <span className="ml-1 w-2 h-2 rounded-full bg-white ring-2 ring-[#75A8FF]/60" />
              )}
            </button>

            {/* SELL BUTTON: Always RED */}
            <button
              type="button"
              aria-pressed={input.direction === 'sell'}
              onClick={() => updateField('direction', 'sell')}
              className={`h-11 sm:h-10 px-4 rounded-md flex items-center justify-center gap-2 font-bold tracking-wide transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E34B59] ${
                input.direction === 'sell'
                  ? 'bg-rose-600 bg-[#E34B59] border-2 border-[#E34B59] text-white shadow-[0_0_15px_-2px_rgba(227,75,89,0.4)] ring-1 ring-[#E34B59]/40'
                  : 'border border-[var(--pipstine-border)] text-[var(--pipstine-danger-text)] hover:bg-[#E34B59]/10'
              }`}
            >
              <TrendingDown className="h-4 w-4 text-current shrink-0" aria-hidden="true" />
              <span className="text-sm">Sell</span>
              {input.direction === 'sell' && (
                <span className="ml-1 w-2 h-2 rounded-full bg-white ring-2 ring-[#FF8290]/60" />
              )}
            </button>
          </div>
        </div>

        {/* 6. Single Switchable Calculation Method Section */}
        <div
          data-testid={activeMethod === 'entry_price' ? 'method-entry-price' : 'method-pips'}
          className="pt-4 border-t border-[var(--pipstine-border)] space-y-4"
        >
          {/* Header with Icon, Heading, and Explanation */}
          <div className="flex items-start justify-between gap-3 border-b border-[var(--pipstine-border)] pb-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                {activeMethod === 'entry_price' ? (
                  <Crosshair className="h-4 w-4 text-[#2475F5] shrink-0" aria-hidden="true" />
                ) : (
                  <Ruler className="h-4 w-4 text-[#2475F5] shrink-0" aria-hidden="true" />
                )}
                <h3 className="text-sm font-bold text-[var(--pipstine-text-main)] tracking-tight">
                  {activeMethod === 'entry_price' ? 'Entry Price' : 'Pips'}
                </h3>
              </div>
              <p className="text-[11px] text-[var(--pipstine-text-secondary)] leading-relaxed">
                {activeMethod === 'entry_price'
                  ? 'Calculate using your entry, stop-loss and take-profit prices.'
                  : 'Calculate using stop-loss and take-profit distances.'}
              </p>
            </div>

            <span className="text-[11px] font-mono font-semibold text-[var(--pipstine-accent-text)] shrink-0">
              {activeMethod === 'entry_price' ? 'Price Levels' : distanceMethodLabel}
            </span>
          </div>

          {/* Active Method Fields (Only active method is displayed) */}
          {activeMethod === 'entry_price' ? (
            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="entry-price"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-secondary)]"
                  >
                    <Crosshair className="h-3.5 w-3.5 text-[var(--pipstine-text-secondary)]" />
                    <span>Entry Price</span>
                  </label>
                  <button
                    type="button"
                    data-testid="refresh-entry-quote"
                    disabled={quoteLoading}
                    onClick={() => {
                      entryManuallyEditedRef.current = false;
                      void fetchMarketQuote(input.instrumentId, { forceRefresh: true });
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--pipstine-accent-text)] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${quoteLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{quoteLoading ? 'Updating...' : 'Live Quote'}</span>
                  </button>
                </div>
                <input
                  ref={entryPriceRef}
                  id="entry-price"
                  type="text"
                  inputMode="decimal"
                  value={input.entryPrice}
                  onChange={(e) => {
                    entryManuallyEditedRef.current = true;
                    const val = e.target.value;
                    setInput((prev) => ({
                      ...prev,
                      entryPrice: val,
                      priceSourceMode: 'manual',
                      priceTimestamp: '',
                    }));
                    markDirty();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      stopLossRef.current?.focus();
                    }
                  }}
                  placeholder={placeholders.entry}
                  className={`w-full h-11 px-3.5 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    entryError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                {entryError && (
                  <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{entryError}</span>
                  </p>
                )}
                {!entryError && input.priceSourceMode !== 'manual' && marketQuote && (
                  <p
                    data-testid="entry-quote-status"
                    className={`mt-1 text-[11px] leading-snug ${
                      marketQuote.isStale || marketQuote.freshnessStatus === 'stale'
                        ? 'text-[var(--pipstine-warning-text)]'
                        : 'text-[var(--pipstine-text-secondary)]'
                    }`}
                  >
                    <span className="font-semibold text-[var(--pipstine-text-main)]">
                      {getQuoteFreshnessLabel(marketQuote)}
                    </span>{' '}
                    · {marketQuote.provider} ·{' '}
                    <span className="font-mono">
                      {marketQuote.retrievedAt.slice(0, 19).replace('T', ' ')} UTC
                    </span>
                  </p>
                )}
                {!entryError && quoteNotice && input.priceSourceMode === 'manual' && (
                  <p
                    data-testid="entry-quote-unavailable"
                    className="mt-1 text-[11px] text-[var(--pipstine-text-secondary)]"
                  >
                    {quoteNotice}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="stop-loss"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-secondary)] mb-1"
                >
                  <Shield className="h-3.5 w-3.5 text-[#E34B59]" />
                  <span>Stop Loss</span>
                </label>
                <input
                  ref={stopLossRef}
                  id="stop-loss"
                  type="text"
                  inputMode="decimal"
                  value={input.stopLossPrice}
                  onChange={(e) => updateField('stopLossPrice', e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      takeProfitRef.current?.focus();
                    }
                  }}
                  placeholder={placeholders.sl}
                  className={`w-full h-11 px-3.5 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    slError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                {slError && (
                  <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{slError}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="take-profit"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-secondary)] mb-1"
                >
                  <Target className="h-3.5 w-3.5 text-[#2475F5]" />
                  <span>Take Profit (Optional)</span>
                </label>
                <input
                  ref={takeProfitRef}
                  id="take-profit"
                  type="text"
                  inputMode="decimal"
                  value={input.takeProfitPrice ?? ''}
                  onChange={(e) => updateField('takeProfitPrice', e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      calcButtonRef.current?.focus();
                    }
                  }}
                  placeholder={placeholders.tp}
                  className={`w-full h-11 px-3.5 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    tpError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                {tpError && (
                  <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{tpError}</span>
                  </p>
                )}
              </div>

              {/* Bottom switch action: Switch to using Pips */}
              <div className="pt-2 flex items-center justify-between border-t border-[var(--pipstine-border)]">
                <span className="text-[11px] text-[var(--pipstine-text-muted)]">Prefer entering distance directly?</span>
                <button
                  type="button"
                  onClick={() => handleMethodSelect('pips')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] border border-[var(--pipstine-border)] hover:border-[var(--pipstine-border-strong)] text-xs font-semibold text-[var(--pipstine-accent-text)] hover:text-[var(--pipstine-text-main)] rounded-lg transition-colors cursor-pointer"
                >
                  <Repeat className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                  <span>Switch to using Pips</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="sl-pips"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-secondary)] mb-1"
                >
                  <Ruler className="h-3.5 w-3.5 text-[#E34B59]" />
                  <span>Stop Loss ({distanceMethodLabel})</span>
                </label>
                <input
                  ref={slPipsRef}
                  id="sl-pips"
                  type="text"
                  inputMode="decimal"
                  value={input.stopLossPips ?? ''}
                  onChange={(e) => updateField('stopLossPips', e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      tpPipsRef.current?.focus();
                    }
                  }}
                  placeholder={distancePlaceholders.sl}
                  className={`w-full h-11 px-3.5 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    slPipsError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                {slPipsError && (
                  <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{slPipsError}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="tp-pips"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-secondary)] mb-1"
                >
                  <Target className="h-3.5 w-3.5 text-[#2475F5]" />
                  <span>Take Profit ({distanceMethodLabel}) — Optional</span>
                </label>
                <input
                  ref={tpPipsRef}
                  id="tp-pips"
                  type="text"
                  inputMode="decimal"
                  value={input.takeProfitPips ?? ''}
                  onChange={(e) => updateField('takeProfitPips', e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      calcButtonRef.current?.focus();
                    }
                  }}
                  placeholder={distancePlaceholders.tp}
                  className={`w-full h-11 px-3.5 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    tpPipsError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                {tpPipsError && (
                  <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{tpPipsError}</span>
                  </p>
                )}
              </div>

              {/* Bottom switch action: Switch to Entry Price */}
              <div className="pt-2 flex items-center justify-between border-t border-[var(--pipstine-border)]">
                <span className="text-[11px] text-[var(--pipstine-text-muted)]">Prefer entering price quotes?</span>
                <button
                  type="button"
                  onClick={() => handleMethodSelect('entry_price')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] border border-[var(--pipstine-border)] hover:border-[var(--pipstine-border-strong)] text-xs font-semibold text-[var(--pipstine-accent-text)] hover:text-[var(--pipstine-text-main)] rounded-lg transition-colors cursor-pointer"
                >
                  <Repeat className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                  <span>Switch to Entry Price</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 9 & 10. Risk Mode & Amount */}
        <div className="space-y-3 pt-4 border-t border-[var(--pipstine-border)]">
          <div className="flex items-center justify-between gap-2">
            <span
              id="risk-mode-label"
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-main)]"
            >
              <ShieldAlert className="h-4 w-4 text-[#E9B949]" aria-hidden="true" />
              <span>Risk Management</span>
            </span>
            <div
              role="group"
              aria-labelledby="risk-mode-label"
              className="inline-flex p-0.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-md"
            >
              <button
                type="button"
                aria-pressed={input.riskMode === 'percentage'}
                onClick={() => updateField('riskMode', 'percentage')}
                className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] ${
                  input.riskMode === 'percentage'
                    ? 'bg-[#2475F5] text-white shadow'
                    : 'text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)]'
                }`}
              >
                Percentage (%)
              </button>
              <button
                type="button"
                aria-pressed={input.riskMode === 'fixed'}
                onClick={() => updateField('riskMode', 'fixed')}
                className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] ${
                  input.riskMode === 'fixed'
                    ? 'bg-[#2475F5] text-white shadow'
                    : 'text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)]'
                }`}
              >
                Fixed ({input.accountCurrency})
              </button>
            </div>
          </div>

          {input.riskMode === 'percentage' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-4 gap-2">
                {RISK_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={input.riskPercent === preset}
                    onClick={() => updateField('riskPercent', preset)}
                    className={`h-10 sm:h-9 text-xs font-mono font-semibold rounded-md border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] ${
                      input.riskPercent === preset
                        ? 'bg-[#2475F5]/18 border-[#2475F5] text-[var(--pipstine-accent-text)] shadow-[0_0_10px_-2px_rgba(36,117,245,0.28)]'
                        : 'bg-[var(--pipstine-control-bg)] border-[var(--pipstine-border)] text-[var(--pipstine-text-secondary)] hover:border-[var(--pipstine-border-strong)] hover:text-[var(--pipstine-text-main)]'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
              <div className="relative">
                <input
                  id="risk-percent"
                  aria-label="Custom risk percentage"
                  type="text"
                  inputMode="decimal"
                  value={input.riskPercent}
                  onChange={(e) => updateField('riskPercent', e.target.value)}
                  placeholder="Custom risk %"
                  className={`w-full h-11 px-3.5 pr-8 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] ${
                    riskError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                <Percent className="h-3.5 w-3.5 text-[var(--pipstine-text-secondary)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {riskError && (
                <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{riskError}</span>
                </p>
              )}
            </div>
          ) : (
            <div>
              <div className="relative">
                <input
                  id="fixed-risk-amount"
                  aria-label="Fixed monetary risk"
                  type="text"
                  inputMode="decimal"
                  value={input.fixedRiskAmount}
                  onChange={(e) => updateField('fixedRiskAmount', e.target.value)}
                  placeholder={`Risk amount in ${input.accountCurrency}`}
                  className={`w-full h-11 pl-3.5 pr-12 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] ${
                    riskError ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-medium text-[var(--pipstine-text-secondary)]">
                  {input.accountCurrency}
                </span>
              </div>
              {riskError && (
                <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{riskError}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Currency Conversion Panel when Profit Currency != Account Currency */}
        {requiredConversionPair && (
          <div className="pt-4 border-t border-[var(--pipstine-border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-accent-text)]">
                <ArrowDownUp className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                Conversion Needed ({requiredConversionPair.fromCurrency} →{' '}
                {requiredConversionPair.toCurrency})
              </span>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleCrossPath(!useCrossPath)}
                  className="text-[11px] text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] underline cursor-pointer"
                >
                  {useCrossPath
                    ? 'Use direct rate'
                    : `Use 2-leg cross (via ${crossBridgeCurrency})`}
                </button>

                {!useCrossPath && (
                    <button
                      type="button"
                      disabled={rateLoadingKey !== null}
                      onClick={() =>
                        handleFetchMarketRate(
                          requiredConversionPair.fromCurrency,
                          requiredConversionPair.toCurrency,
                          'direct',
                          true
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-accent-text)] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${
                          rateLoadingKey ===
                          `direct:${requiredConversionPair.fromCurrency}->${requiredConversionPair.toCurrency}`
                            ? 'animate-spin'
                            : ''
                        }`}
                        aria-hidden="true"
                      />
                      {rateLoadingKey ===
                      `direct:${requiredConversionPair.fromCurrency}->${requiredConversionPair.toCurrency}`
                        ? 'Refreshing Rate...'
                        : input.quoteToAccountRate
                          ? 'Refresh Market Rate'
                          : 'Fetch Market Rate'}
                    </button>
                  )}
              </div>
            </div>

            {!useCrossPath ? (
              <>
                <p className="text-xs text-[var(--pipstine-text-secondary)]">
                  {`Conversion from ${requiredConversionPair.fromCurrency} to ${requiredConversionPair.toCurrency} is required. Market rates load automatically or you can enter a manual estimate.`}
                </p>

                <input
                  id="quote-rate-input"
                  aria-label={`Conversion rate from ${requiredConversionPair.fromCurrency} to ${requiredConversionPair.toCurrency}`}
                  type="text"
                  inputMode="decimal"
                  value={input.quoteToAccountRate?.rate ?? ''}
                  onChange={(e) => {
                    setRateNotice(null);
                    handleManualRateChange(
                      requiredConversionPair.fromCurrency,
                      requiredConversionPair.toCurrency,
                      e.target.value,
                      'direct'
                    );
                  }}
                  placeholder={`1 ${requiredConversionPair.fromCurrency} in ${requiredConversionPair.toCurrency}`}
                  className={`w-full h-11 px-3.5 bg-[var(--pipstine-control-bg)] border rounded-lg text-sm font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5] ${
                    getFieldError('quoteToAccountRate') ? 'border-[#E34B59]' : 'border-[var(--pipstine-border)]'
                  }`}
                />
                {getFieldError('quoteToAccountRate') && (
                  <p className="mt-1 text-[11px] text-[var(--pipstine-danger-text)] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{getFieldError('quoteToAccountRate')}</span>
                  </p>
                )}

                {input.quoteToAccountRate && (
                  <p className="text-xs text-[var(--pipstine-text-secondary)]">
                    <span className="font-semibold text-[var(--pipstine-text-main)]">
                      {getFreshnessBadgeText(input.quoteToAccountRate)}
                    </span>{' '}
                    · {input.quoteToAccountRate.provider} ·{' '}
                    <span className="font-mono">
                      {input.quoteToAccountRate.timestamp
                        .slice(0, 19)
                        .replace('T', ' ')}{' '}
                      UTC
                    </span>
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-2.5 pt-2 border-t border-[var(--pipstine-border)]">
                <p className="text-[11px] text-[var(--pipstine-text-secondary)]">
                  Construct {requiredConversionPair.fromCurrency} →{' '}
                  {requiredConversionPair.toCurrency} via {crossBridgeCurrency}:
                </p>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--pipstine-text-main)] font-mono">
                      Leg 1: {requiredConversionPair.fromCurrency} →{' '}
                      {crossBridgeCurrency}
                    </span>
                    <button
                      type="button"
                      disabled={rateLoadingKey !== null}
                      onClick={() =>
                        handleFetchMarketRate(
                          requiredConversionPair.fromCurrency,
                          crossBridgeCurrency,
                          'leg1',
                          true
                        )
                      }
                      className="text-[var(--pipstine-accent-text)] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {rateLoadingKey ===
                      `leg1:${requiredConversionPair.fromCurrency}->${crossBridgeCurrency}`
                        ? 'Fetching...'
                        : leg1
                          ? 'Refresh Rate'
                          : 'Fetch Rate'}
                    </button>
                  </div>
                  <input
                    id="cross-leg1-rate"
                    aria-label={`Leg 1 rate ${requiredConversionPair.fromCurrency} to ${crossBridgeCurrency}`}
                    type="text"
                    inputMode="decimal"
                    value={leg1?.rate ?? ''}
                    onChange={(e) =>
                      handleManualRateChange(
                        requiredConversionPair.fromCurrency,
                        crossBridgeCurrency,
                        e.target.value,
                        'leg1'
                      )
                    }
                    placeholder={`1 ${requiredConversionPair.fromCurrency} in ${crossBridgeCurrency}`}
                    className="w-full h-9 px-3 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--pipstine-text-main)] font-mono">
                      Leg 2: {crossBridgeCurrency} →{' '}
                      {requiredConversionPair.toCurrency}
                    </span>
                    <button
                      type="button"
                      disabled={rateLoadingKey !== null}
                      onClick={() =>
                        handleFetchMarketRate(
                          crossBridgeCurrency,
                          requiredConversionPair.toCurrency,
                          'leg2',
                          true
                        )
                      }
                      className="text-[var(--pipstine-accent-text)] hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {rateLoadingKey ===
                      `leg2:${crossBridgeCurrency}->${requiredConversionPair.toCurrency}`
                        ? 'Fetching...'
                        : leg2
                          ? 'Refresh Rate'
                          : 'Fetch Rate'}
                    </button>
                  </div>
                  <input
                    aria-label={`Leg 2 rate ${crossBridgeCurrency} to ${requiredConversionPair.toCurrency}`}
                    type="text"
                    inputMode="decimal"
                    value={leg2?.rate ?? ''}
                    onChange={(e) =>
                      handleManualRateChange(
                        crossBridgeCurrency,
                        requiredConversionPair.toCurrency,
                        e.target.value,
                        'leg2'
                      )
                    }
                    placeholder={`1 ${crossBridgeCurrency} in ${requiredConversionPair.toCurrency}`}
                    className="w-full h-9 px-3 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                  />
                </div>
              </div>
            )}

            {rateNotice && (
              <p aria-live="polite" className="text-xs text-[var(--pipstine-text-secondary)]">
                {rateNotice}
              </p>
            )}
          </div>
        )}

        {!requiredConversionPair &&
          accountDiffersFromProfit &&
          selectedInstrument &&
          activeMethod === 'entry_price' && (
            <div className="text-xs text-[var(--pipstine-text-secondary)]">
              Account currency ({input.accountCurrency}) differs from the quote currency; conversion is calculated automatically from Entry Price.
            </div>
          )}

        {/* Collapsible Optional Trading Costs & Custom Options Drawer */}
        <div className="border-t border-[var(--pipstine-border)] pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="w-full flex items-center justify-between text-xs font-semibold text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] py-1 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-[#2475F5]"
                aria-hidden="true"
              />
              Trading Costs &amp; Custom Options
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[var(--pipstine-text-secondary)] transition-transform ${
                showAdvanced ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showAdvanced && (
            <div className="mt-3 pt-4 border-t border-[var(--pipstine-border)] space-y-4">
              {selectedInstrument && selectedInstrument.profiles.length > 1 && (
                <div>
                  <label
                    htmlFor="lot-profile-select"
                    className="block text-[11px] font-semibold text-[var(--pipstine-text-secondary)] mb-1"
                  >
                    Contract Specification Preset
                  </label>
                  <select
                    id="lot-profile-select"
                    aria-label="Contract specification preset"
                    value={
                      overrides.selectedProfileId ||
                      selectedInstrument.profiles[0].profileId
                    }
                    onChange={(e) => handleProfileSelect(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                  >
                    {selectedInstrument.profiles.map((prof) => (
                      <option key={prof.profileId} value={prof.profileId}>
                        {formatCleanProfileLabel(prof.label)}
                      </option>
                    ))}
                  </select>
                  {activeProfile && (
                    <div
                      data-testid="active-spec-details"
                      className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-[var(--pipstine-text-secondary)] font-mono"
                    >
                      <span>Tick: {activeProfile.tickSize}</span>
                      <span>
                        {activeProfile.pipSize
                          ? `Pip: ${activeProfile.pipSize}`
                          : `Point: ${activeProfile.pointSize ?? '1'}`}
                      </span>
                      <span>
                        Vol: {activeProfile.volumeMin}–{activeProfile.volumeMax} (step {activeProfile.volumeStep})
                      </span>
                      <span>Profit Ccy: {activeProfile.profitCurrency}</span>
                      <span className="col-span-2 font-sans text-[var(--pipstine-text-muted)]">
                        Source: {activeProfile.authoritativeSource}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Manual Contract Setup only when instrument lacks built-in presets or already has custom values */}
              {(isManualOnlyInstrument || hasCustomSpecValues) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--pipstine-text-secondary)]">
                      {isManualOnlyInstrument
                        ? 'Manual Contract Setup (Required)'
                        : 'Custom Contract Parameters'}
                    </span>
                    {hasCustomSpecValues && (
                      <button
                        type="button"
                        onClick={handleResetInstrumentSpec}
                        className="text-[11px] text-[var(--pipstine-accent-text)] hover:underline cursor-pointer"
                      >
                        {isManualOnlyInstrument
                          ? 'Clear manual fields'
                          : 'Reset to defaults'}
                      </button>
                    )}
                  </div>

                  {isManualOnlyInstrument && (
                    <p className="text-[11px] text-[var(--pipstine-text-secondary)] leading-relaxed">
                      Enter your venue’s contract parameters for{' '}
                      {selectedInstrument?.displayName ?? selectedInstrument?.id}. These values are saved automatically.
                    </p>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="adv-contract-size"
                        className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                      >
                        Contract Size {isManualOnlyInstrument ? '*' : ''}
                      </label>
                      <input
                        id="adv-contract-size"
                        type="text"
                        inputMode="decimal"
                        value={overrides.contractSize ?? ''}
                        onChange={(e) =>
                          updateOverride('contractSize', e.target.value)
                        }
                        placeholder={activeProfile?.contractSize || 'e.g. 37500'}
                        className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-tick-size"
                        className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                      >
                        Tick Size {isManualOnlyInstrument ? '*' : ''}
                      </label>
                      <input
                        id="adv-tick-size"
                        type="text"
                        inputMode="decimal"
                        value={overrides.tickSize ?? ''}
                        onChange={(e) =>
                          updateOverride('tickSize', e.target.value)
                        }
                        placeholder={activeProfile?.tickSize || 'e.g. 0.05'}
                        className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-tick-value"
                        className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                      >
                        Tick Value ({effectiveProfitCurrency})
                      </label>
                      <input
                        id="adv-tick-value"
                        type="text"
                        inputMode="decimal"
                        value={overrides.tickValueOverride ?? ''}
                        onChange={(e) =>
                          updateOverride('tickValueOverride', e.target.value)
                        }
                        placeholder={
                          activeProfile?.tickValueOverride ||
                          'Auto (Size × Tick)'
                        }
                        className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-volume-step"
                        className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                      >
                        Volume Increment {isManualOnlyInstrument ? '*' : ''}
                      </label>
                      <input
                        id="adv-volume-step"
                        type="text"
                        inputMode="decimal"
                        value={overrides.volumeStep ?? ''}
                        onChange={(e) =>
                          updateOverride('volumeStep', e.target.value)
                        }
                        placeholder={activeProfile?.volumeStep || 'e.g. 0.01'}
                        className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-volume-min"
                        className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                      >
                        Min Volume {isManualOnlyInstrument ? '*' : ''}
                      </label>
                      <input
                        id="adv-volume-min"
                        type="text"
                        inputMode="decimal"
                        value={overrides.volumeMin ?? ''}
                        onChange={(e) =>
                          updateOverride('volumeMin', e.target.value)
                        }
                        placeholder={activeProfile?.volumeMin || 'e.g. 0.01'}
                        className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    {input.category === 'forex' ? (
                      <div>
                        <label
                          htmlFor="adv-pip-size"
                          className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                        >
                          Pip Size
                        </label>
                        <input
                          id="adv-pip-size"
                          type="text"
                          inputMode="decimal"
                          value={overrides.pipSize ?? ''}
                          onChange={(e) =>
                            updateOverride('pipSize', e.target.value)
                          }
                          placeholder={activeProfile?.pipSize || '0.0001'}
                          className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="adv-point-size"
                            className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                          >
                            Point Size
                          </label>
                          <input
                            id="adv-point-size"
                            type="text"
                            inputMode="decimal"
                            value={overrides.pointSize ?? ''}
                            onChange={(e) =>
                              updateOverride('pointSize', e.target.value)
                            }
                            placeholder={activeProfile?.pointSize || '1'}
                            className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="adv-profit-currency"
                            className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                          >
                            Profit Currency
                          </label>
                          <select
                            id="adv-profit-currency"
                            value={effectiveProfitCurrency}
                            onChange={(e) =>
                              updateOverride('profitCurrency', e.target.value)
                            }
                            className="w-full h-9 px-2 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                          >
                            {SUPPORTED_ACCOUNT_CURRENCIES.map((curr) => (
                              <option key={curr} value={curr}>
                                {curr}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Trading Costs */}
              <div
                className={`space-y-2 ${
                  isManualOnlyInstrument || hasCustomSpecValues
                    ? 'pt-3 border-t border-[var(--pipstine-border)]'
                    : ''
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--pipstine-text-secondary)]">
                  Trading Costs (Optional)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label
                      htmlFor="adv-spread-ticks"
                      className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                    >
                      Spread (ticks)
                    </label>
                    <input
                      id="adv-spread-ticks"
                      type="text"
                      inputMode="decimal"
                      value={input.tradingCosts?.spreadTicks ?? ''}
                      onChange={(e) =>
                        updateTradingCost('spreadTicks', e.target.value)
                      }
                      placeholder="0"
                      className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-slippage-ticks"
                      className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                    >
                      Slippage (ticks)
                    </label>
                    <input
                      id="adv-slippage-ticks"
                      type="text"
                      inputMode="decimal"
                      value={input.tradingCosts?.slippageTicks ?? ''}
                      onChange={(e) =>
                        updateTradingCost('slippageTicks', e.target.value)
                      }
                      placeholder="0"
                      className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-commission"
                      className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                    >
                      Comm / Lot (RT)
                    </label>
                    <input
                      id="adv-commission"
                      type="text"
                      inputMode="decimal"
                      value={input.tradingCosts?.commissionPerLot ?? ''}
                      onChange={(e) =>
                        updateTradingCost('commissionPerLot', e.target.value)
                      }
                      placeholder="0.00"
                      className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-comm-currency"
                      className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                    >
                      Comm Currency
                    </label>
                    <select
                      id="adv-comm-currency"
                      value={commCurrency}
                      onChange={(e) => {
                        updateTradingCost('commissionCurrency', e.target.value);
                        updateField('commissionToAccountRate', null);
                      }}
                      className="w-full h-9 px-2 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                    >
                      {SUPPORTED_ACCOUNT_CURRENCIES.map((curr) => (
                        <option key={curr} value={curr}>
                          {curr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="adv-spread-mode"
                    className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                  >
                    Spread Accounting Mode
                  </label>
                  <select
                    id="adv-spread-mode"
                    value={input.tradingCosts?.spreadMode ?? 'additive_cost'}
                    onChange={(e) =>
                      updateTradingCost('spreadMode', e.target.value)
                    }
                    className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                  >
                    <option value="additive_cost">
                      Additive cost (include spread in risk budget calculation)
                    </option>
                    <option value="included_in_entry_sl">
                      Already reflected in Entry / Stop-Loss quotes
                    </option>
                  </select>
                </div>

                {needsSeparateCommissionRate && (
                  <div className="pt-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--pipstine-accent-text)]">
                        Commission rate ({commCurrency} → {input.accountCurrency})
                      </span>
                      <button
                        type="button"
                        disabled={rateLoadingKey !== null}
                        onClick={() =>
                          handleFetchMarketRate(
                            commCurrency,
                            input.accountCurrency,
                            'commission',
                            true
                          )
                        }
                        className="text-[var(--pipstine-accent-text)] hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        {rateLoadingKey ===
                        `commission:${commCurrency}->${input.accountCurrency}`
                          ? 'Fetching...'
                          : input.commissionToAccountRate
                            ? 'Refresh Rate'
                            : 'Fetch Rate'}
                      </button>
                    </div>
                    <input
                      id="adv-comm-rate"
                      type="text"
                      inputMode="decimal"
                      value={input.commissionToAccountRate?.rate ?? ''}
                      onChange={(e) =>
                        handleManualRateChange(
                          commCurrency,
                          input.accountCurrency,
                          e.target.value,
                          'commission'
                        )
                      }
                      placeholder={`1 ${commCurrency} in ${input.accountCurrency}`}
                      className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>
                )}
              </div>

              {/* Price Source & Timestamp Freshness */}
              <div className="space-y-2 pt-3 border-t border-[var(--pipstine-border)]">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--pipstine-text-secondary)]">
                  Market Price Provenance
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="adv-price-mode"
                      className="block text-[11px] text-[var(--pipstine-text-secondary)] mb-1"
                    >
                      Price Source Mode
                    </label>
                    <select
                      id="adv-price-mode"
                      value={input.priceSourceMode}
                      onChange={(e) =>
                        updateField(
                          'priceSourceMode',
                          e.target.value as PositionCalculationInput['priceSourceMode']
                        )
                      }
                      className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                    >
                      <option value="manual">Manual entry</option>
                      <option value="delayed">Delayed quote</option>
                      <option value="live">Live broker quote</option>
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="adv-price-ts"
                        className="text-[11px] text-[var(--pipstine-text-secondary)]"
                      >
                        Price Timestamp (UTC ISO)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateField('priceTimestamp', new Date().toISOString())
                        }
                        className="text-[11px] text-[var(--pipstine-accent-text)] hover:underline cursor-pointer"
                      >
                        Set now
                      </button>
                    </div>
                    <input
                      id="adv-price-ts"
                      type="text"
                      value={input.priceTimestamp ?? ''}
                      onChange={(e) =>
                        updateField('priceTimestamp', e.target.value)
                      }
                      placeholder="Optional (warns if > 15m old)"
                      className="w-full h-9 px-2.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded text-xs font-mono text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 11 & 12. Calculate & Reset Buttons */}
        <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            ref={calcButtonRef}
            type="submit"
            className="sm:col-span-2 h-12 sm:h-11 px-5 bg-[#2475F5] hover:bg-[#1E64D4] active:scale-[0.99] text-white text-sm font-bold rounded-lg shadow-[0_6px_20px_-6px_rgba(36,117,245,0.65)] transition-all cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5]"
          >
            <Calculator className="h-4 w-4 text-white" aria-hidden="true" />
            <span>Calculate Lot Size</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="h-12 sm:h-11 px-4 bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] border border-[var(--pipstine-border)] text-[var(--pipstine-text-main)] text-sm font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5]"
          >
            <RotateCcw className="h-4 w-4 text-[var(--pipstine-text-secondary)]" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {/* RESULTS PANEL */}
      <section
        ref={resultsRef}
        aria-label="Position sizing calculation results"
        aria-live="polite"
        className="lg:col-span-6 pt-6 border-t border-[var(--pipstine-border)] lg:pt-0 lg:border-t-0 lg:border-l lg:border-[var(--pipstine-border)] lg:pl-8 space-y-5 print:border-0 print:bg-white print:p-0 print:col-span-12"
      >
        {!result ? (
          <div className="py-16 text-center space-y-3 print:hidden">
            <div className="w-12 h-12 rounded-full bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] flex items-center justify-center mx-auto text-[#2475F5]">
              <Calculator className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-base font-bold text-[var(--pipstine-text-main)]">
              Ready to Calculate
            </p>
            <p className="text-xs sm:text-sm text-[var(--pipstine-text-secondary)] max-w-sm mx-auto leading-relaxed">
              Verify your Account Balance, select an instrument, configure Entry Price or Pips, then click Calculate Lot Size.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-5 print:hidden">
              {isDirtySinceCalc && (
                <div className="border-l-2 border-[#2475F5] pl-3 py-1 text-xs text-[var(--pipstine-accent-text)] flex items-center gap-2">
                  <RefreshCw className="h-3.5 w-3.5 text-[#2475F5] shrink-0" />
                  <span>
                    {lastCalcInput?.calculationMethod !== activeMethod
                      ? `Switched to ${activeMethod === 'entry_price' ? 'Entry Price' : 'Pips'} mode. Results below belong to previous calculation.`
                      : 'Inputs changed. Click Calculate Lot Size to update results.'}
                  </span>
                </div>
              )}

              {/* Blocking Errors (compact & non-duplicative for inline fields) */}
              {errors.length > 0 && (() => {
                const inlineFormFields = new Set([
                  'accountBalance',
                  'specificationOverrides.contractSize',
                  'entryPrice',
                  'stopLossPrice',
                  'takeProfitPrice',
                  'stopLossPips',
                  'takeProfitPips',
                  'riskPercent',
                  'fixedRiskAmount',
                  'quoteToAccountRate',
                ]);
                const nonInlineErrors = errors.filter(
                  (e) => !e.field || !inlineFormFields.has(e.field)
                );
                const firstInlineError = errors.find(
                  (e) => e.field && inlineFormFields.has(e.field)
                );

                return (
                  <div className="space-y-2">
                    {nonInlineErrors.map((err, idx) => (
                      <div
                        key={`${err.code}-${idx}`}
                        className="border-l-2 border-[#E34B59] pl-3 py-1 flex items-start justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <XCircle
                            className="h-4 w-4 text-[#E34B59] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <p className="text-xs text-[var(--pipstine-danger-text)] leading-relaxed">
                            {err.message}
                          </p>
                        </div>
                        {err.field && resolveErrorTargetId(err.field).elementId && (
                          <button
                            type="button"
                            onClick={() => navigateToField(err.field)}
                            className="text-[11px] font-semibold text-[var(--pipstine-text-main)] hover:text-[var(--pipstine-accent-text)] underline shrink-0 cursor-pointer"
                          >
                            Fix
                          </button>
                        )}
                      </div>
                    ))}

                    {firstInlineError && nonInlineErrors.length === 0 && (
                      <div className="border-l-2 border-[#E34B59] pl-3 py-1 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <XCircle
                            className="h-4 w-4 text-[#E34B59] shrink-0"
                            aria-hidden="true"
                          />
                          <p className="text-xs text-[var(--pipstine-danger-text)]">
                            Please check the highlighted {errors.length === 1 ? 'field' : 'fields'} to calculate your position size.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigateToField(firstInlineError.field)}
                          className="text-[11px] font-semibold text-[var(--pipstine-accent-text)] hover:underline shrink-0 cursor-pointer"
                        >
                          Go to field
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Primary Result Output */}
              {result.canCalculate && out && (() => {
                const slDistanceDisplay = out.distances.pipDistance
                  ? `${out.distances.pipDistance} pips`
                  : out.distances.pointDistance
                    ? `${out.distances.pointDistance} pts`
                    : `${out.distances.tickDistance} ticks`;
                const tpDistanceDisplay = out.takeProfitDistanceFormatted
                  ? out.takeProfitDistanceFormatted.replace(/\s*\([^)]*\)/, '')
                  : null;
                const hasCostsOrTp = Boolean(
                  out.costs.spreadSupplied ||
                    out.costs.commissionSupplied ||
                    out.costs.slippageSupplied ||
                    out.estimatedProfitAtTakeProfit
                );
                const hasNonIdentityConversion =
                  out.conversionRateUsed.fromCurrency !==
                  out.conversionRateUsed.toCurrency;

                return (
                  <div className="space-y-5">
                    {/* 1. POSITION SIZE / LOT SIZE (MOST PROMINENT) */}
                    <div className="pb-5 border-b border-[var(--pipstine-border)] space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--pipstine-text-secondary)]">
                            <Layers className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
                            <span>Calculated Position Size</span>
                          </div>
                          <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                            <span className="text-4xl sm:text-5xl font-extrabold font-mono text-[var(--pipstine-text-main)] tracking-tight">
                              {out.recommendedLots}
                            </span>
                            <span className="text-sm font-semibold text-[var(--pipstine-accent-text)]">
                              {calcInput.category === 'forex'
                                ? 'lots'
                                : 'lots / contracts'}
                            </span>
                          </div>
                        </div>
                        <CopyButton
                          value={out.recommendedLots}
                          label="calculated position size"
                          testId="copy-position-size"
                        />
                      </div>

                      <div className="text-xs font-mono text-[var(--pipstine-text-secondary)]">
                        {out.positionUnits} {out.positionUnitLabel}
                      </div>

                      {/* Trade Setup Context */}
                      <div className="pt-2.5 border-t border-[var(--pipstine-border)] grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-[11px]">
                        <div className="min-w-0 flex items-center gap-1">
                          <span className="text-[var(--pipstine-text-secondary)]">Pair:</span>
                          <span className="font-mono text-[var(--pipstine-text-main)] font-semibold">
                            {out.resolvedSpec.instrumentId}
                          </span>
                        </div>
                        <div className="min-w-0 flex items-center gap-1">
                          <span className="text-[var(--pipstine-text-secondary)]">Direction:</span>
                          <span
                            className={`font-bold ${
                              calcInput.direction === 'buy'
                                ? 'text-[var(--pipstine-accent-text)]'
                                : 'text-[var(--pipstine-danger-text)]'
                            }`}
                          >
                            {calcInput.direction === 'buy'
                              ? 'Buy (Long)'
                              : 'Sell (Short)'}
                          </span>
                        </div>
                        <div className="min-w-0 flex items-center gap-1">
                          <span className="text-[var(--pipstine-text-secondary)]">Balance:</span>
                          <span className="font-mono text-[var(--pipstine-text-main)]">
                            {currentCurrencySymbol}{calcInput.accountBalance.trim()}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Trade Setup Visualizer (Bullish Blue / Bearish Red Candlestick Diagram) */}
                    <TradeVisualizer
                      input={calcInput}
                      result={result}
                      currencySymbol={currentCurrencySymbol}
                    />

                    {/* 2-6. KEY METRICS HIERARCHY WITH DEDICATED COPY CONTROLS */}
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm pt-2">
                      {/* 2. Actual Risk (Rounded) */}
                      <div className="min-w-0 pb-3 border-b border-[var(--pipstine-border)]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="pipstine-metric-label flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                            <ShieldAlert className="h-3.5 w-3.5 text-[#E9B949]" aria-hidden="true" />
                            <span>Actual Risk (Rounded)</span>
                          </dt>
                          <CopyButton
                            value={`${out.actualMonetaryRisk} ${calcInput.accountCurrency}`}
                            label="actual risk amount"
                            testId="copy-actual-risk"
                          />
                        </div>
                        <dd className="mt-1 font-mono text-base font-bold text-[var(--pipstine-text-main)]">
                          {currentCurrencySymbol}{out.actualMonetaryRisk} {calcInput.accountCurrency}
                        </dd>
                        <dd className="text-[11px] font-mono text-[var(--pipstine-text-secondary)] mt-0.5">
                          Actual Risk: {out.actualRiskPercent}%
                        </dd>
                      </div>

                      {/* 3. Requested Risk / Target Risk */}
                      <div className="min-w-0 pb-3 border-b border-[var(--pipstine-border)]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="pipstine-metric-label flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                            <Percent className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                            <span>Requested Risk</span>
                          </dt>
                          <CopyButton
                            value={`${out.plannedMonetaryRisk} ${calcInput.accountCurrency}`}
                            label="requested risk amount"
                            testId="copy-requested-risk"
                          />
                        </div>
                        <dd className="mt-1 font-mono text-base font-bold text-[var(--pipstine-text-main)]">
                          {currentCurrencySymbol}{out.plannedMonetaryRisk} {calcInput.accountCurrency}
                        </dd>
                        <dd className="text-[11px] font-mono text-[var(--pipstine-text-secondary)] mt-0.5">
                          Target Risk: {out.plannedRiskPercent}%
                        </dd>
                      </div>

                      {/* 4. Stop-Loss Distance */}
                      <div className="min-w-0 pb-3 border-b border-[var(--pipstine-border)]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="pipstine-metric-label flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                            <Ruler className="h-3.5 w-3.5 text-[#E34B59]" aria-hidden="true" />
                            <span>Stop-Loss Distance</span>
                          </dt>
                          <CopyButton
                            value={slDistanceDisplay}
                            label="stop-loss distance"
                            testId="copy-sl-distance"
                          />
                        </div>
                        <dd className="mt-1 font-mono text-sm font-bold text-[var(--pipstine-danger-text)]">
                          {slDistanceDisplay}
                        </dd>
                      </div>

                      {/* 5. Take-Profit Distance */}
                      <div className="min-w-0 pb-3 border-b border-[var(--pipstine-border)]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="pipstine-metric-label flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                            <Target className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                            <span>Take-Profit Distance</span>
                          </dt>
                          {tpDistanceDisplay !== null && (
                            <CopyButton
                              value={tpDistanceDisplay}
                              label="take-profit distance"
                              testId="copy-tp-distance"
                            />
                          )}
                        </div>
                        <dd className="mt-1 font-mono text-sm font-bold text-[var(--pipstine-accent-text)]">
                          {tpDistanceDisplay ?? '—'}
                        </dd>
                      </div>

                      {/* 6. Risk-to-Reward Ratio */}
                      <div className="min-w-0 pb-3 border-b border-[var(--pipstine-border)]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="pipstine-metric-label flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                            <Scale className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                            <span>Risk-to-Reward Ratio</span>
                          </dt>
                          {out.riskRewardRatio !== null && (
                            <CopyButton
                              value={`1 : ${out.riskRewardRatio}`}
                              label="risk-to-reward ratio"
                              testId="copy-rr-ratio"
                            />
                          )}
                        </div>
                        <dd className="mt-1 font-mono text-base font-bold text-[var(--pipstine-accent-text)]">
                          {out.riskRewardRatio !== null
                            ? `1 : ${out.riskRewardRatio}`
                            : '—'}
                        </dd>
                        {out.netRiskRewardRatio &&
                          out.costs.totalTransactionCostAccount !== '0.00' && (
                            <dd className="text-[11px] font-mono text-[var(--pipstine-text-secondary)] mt-0.5">
                              Net: 1 : {out.netRiskRewardRatio}
                            </dd>
                          )}
                      </div>

                      {/* 7. Pip / Unit Value */}
                      <div className="min-w-0 pb-3 border-b border-[var(--pipstine-border)]">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="pipstine-metric-label flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                            <Calculator className="h-3.5 w-3.5 text-[var(--pipstine-text-secondary)]" aria-hidden="true" />
                            <span>
                              {out.distances.pipValuePerLotAccount
                                ? 'Pip Value (1.00 lot)'
                                : out.distances.pointValuePerLotAccount
                                  ? 'Point Value (1.00 lot)'
                                  : 'Tick Value (1.00 lot)'}
                            </span>
                          </dt>
                          <CopyButton
                            value={
                              out.distances.pipValuePerLotAccount
                                ? `${out.distances.pipValuePerLotAccount} ${calcInput.accountCurrency}/pip`
                                : out.distances.pointValuePerLotAccount
                                  ? `${out.distances.pointValuePerLotAccount} ${calcInput.accountCurrency}/pt`
                                  : `${out.distances.tickValuePerLotAccount} ${calcInput.accountCurrency}/tick`
                            }
                            label="pip value"
                            testId="copy-pip-value"
                          />
                        </div>
                        <dd className="mt-1 font-mono text-sm font-semibold text-[var(--pipstine-text-main)]">
                          {out.distances.pipValuePerLotAccount
                            ? `${currentCurrencySymbol}${out.distances.pipValuePerLotAccount} / pip`
                            : out.distances.pointValuePerLotAccount
                              ? `${currentCurrencySymbol}${out.distances.pointValuePerLotAccount} / pt`
                              : `${currentCurrencySymbol}${out.distances.tickValuePerLotAccount} / tick`}
                        </dd>
                      </div>
                    </dl>

                    {/* Risk, Cost & Take-Profit Breakdown (only when costs or TP entered) */}
                    {hasCostsOrTp && (
                      <div className="pt-2 space-y-1.5 text-xs">
                        {(out.costs.spreadSupplied ||
                          out.costs.commissionSupplied ||
                          out.costs.slippageSupplied) && (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--pipstine-text-secondary)]">
                                Stop-Loss Movement Loss (pre-costs)
                              </span>
                              <span className="font-mono text-[var(--pipstine-text-main)] shrink-0">
                                {currentCurrencySymbol}{out.estimatedLossAtStopLoss}{' '}
                                {calcInput.accountCurrency}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--pipstine-text-secondary)]">
                                Estimated Transaction Costs
                              </span>
                              <span className="font-mono text-[var(--pipstine-text-main)] shrink-0">
                                {currentCurrencySymbol}{out.costs.totalTransactionCostAccount}{' '}
                                {calcInput.accountCurrency}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--pipstine-border)]">
                              <span className="text-[var(--pipstine-text-main)] font-semibold">
                                Estimated Net Risk (SL + Costs)
                              </span>
                              <span className="font-mono font-bold text-[var(--pipstine-text-main)] shrink-0">
                                {currentCurrencySymbol}{out.estimatedNetRiskAfterCosts}{' '}
                                {calcInput.accountCurrency}
                              </span>
                            </div>
                          </>
                        )}
                        {out.estimatedProfitAtTakeProfit && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--pipstine-text-secondary)] flex items-center gap-1">
                              <TrendingUp className="h-3 w-3 text-[#2475F5]" />
                              <span>Estimated Profit at Take-Profit</span>
                            </span>
                            <span className="font-mono font-bold text-[var(--pipstine-accent-text)] shrink-0">
                              +{currentCurrencySymbol}{out.estimatedProfitAtTakeProfit}{' '}
                              {calcInput.accountCurrency}
                              {out.estimatedNetProfitAtTakeProfit &&
                              out.costs.totalTransactionCostAccount !== '0.00'
                                ? ` (Net +${currentCurrencySymbol}${out.estimatedNetProfitAtTakeProfit})`
                                : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Conversion Rate Summary (only when conversion applies) */}
                    {hasNonIdentityConversion && (
                      <div className="pt-3 border-t border-[var(--pipstine-border)] space-y-1 text-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
                          <span className="text-[var(--pipstine-text-secondary)]">Conversion Rate</span>
                          <div className="sm:text-right font-mono text-[var(--pipstine-text-main)] break-words">
                            1 {out.conversionRateUsed.fromCurrency} ={' '}
                            {formatRateForDisplay(out.conversionRateUsed.rate)}{' '}
                            {out.conversionRateUsed.toCurrency}
                            {out.conversionRateUsed.path && (
                              <span className="text-[var(--pipstine-accent-text)] ml-1.5">
                                ({out.conversionRateUsed.path.join(' → ')})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] text-[var(--pipstine-text-secondary)] flex flex-wrap justify-between gap-1">
                          <span>{out.conversionRateUsed.provider}</span>
                          <span className="font-mono">
                            {out.conversionRateUsed.timestamp
                              .slice(0, 19)
                              .replace('T', ' ')}{' '}
                            UTC
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Accuracy & Conversion Warnings */}
              {warnings.length > 0 && (
                <div className="pt-3 border-t border-[var(--pipstine-border)] space-y-2">
                  {warnings.map((warn, idx) => (
                    <div
                      key={`${warn.code}-${idx}`}
                      className="flex items-start gap-2 text-xs text-[var(--pipstine-warning-text)]"
                    >
                      <AlertTriangle
                        className="h-3.5 w-3.5 text-[var(--pipstine-warning-text)] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>{warn.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Exportable & Printable Calculation Report */}
            {result.canCalculate && lastCalcInput && (
              <CalculationReportPanel input={lastCalcInput} result={result} />
            )}
          </>
        )}
      </section>
    </div>
  );
}
