import { useRef, useState } from 'react';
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

function scrollIntoViewIfNeeded(
  el: HTMLElement | null,
  block: ScrollLogicalPosition = 'center'
): void {
  if (!el || typeof window === 'undefined') return;
  const rect = el.getBoundingClientRect();
  const viewHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const comfortablyVisible = rect.top >= 16 && rect.bottom <= viewHeight - 16;
  if (!comfortablyVisible) {
    el.scrollIntoView({ behavior: 'smooth', block });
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
      return 'text-[#2475F5] bg-[#2475F5]/10 border-[#2475F5]/30';
    case 'EUR':
      return 'text-[#75A8FF] bg-[#2475F5]/10 border-[#75A8FF]/30';
    case 'GBP':
      return 'text-[#9BAAC2] bg-[#17243A] border-[#263750]';
    case 'NGN':
      return 'text-[#22C58B] bg-[#22C58B]/10 border-[#22C58B]/30';
    default:
      return 'text-[#9BAAC2] bg-[#17243A] border-[#263750]';
  }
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
  const fetchSeqRef = useRef(0);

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

    fetchSeqRef.current += 1;
    setRateLoadingKey(null);
    setInput((prev) => ({
      ...prev,
      category: nextCategory,
      instrumentId: nextInst.id,
      entryPrice: '',
      stopLossPrice: '',
      takeProfitPrice: '',
      stopLossPips: '',
      takeProfitPips: '',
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

    fetchSeqRef.current += 1;
    setRateLoadingKey(null);
    setInput((prev) => ({
      ...prev,
      instrumentId: nextInstrumentId,
      category: nextInst.category,
      entryPrice: '',
      stopLossPrice: '',
      takeProfitPrice: '',
      stopLossPips: '',
      takeProfitPips: '',
      quoteToAccountRate: null,
      crossConversionLegs: [],
      specificationOverrides: buildDefaultSpecOverrides(nextInst, savedSpecs),
    }));
    setUseCrossPath(false);
    setRateNotice(null);
    markDirty();
  };

  const handleAccountCurrencyChange = (nextCurrency: string) => {
    fetchSeqRef.current += 1;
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

  const handleFetchEcbRate = async (
    fromCurrency: string,
    toCurrency: string,
    target: 'direct' | 'leg1' | 'leg2' | 'commission'
  ) => {
    const requestSeq = ++fetchSeqRef.current;
    const key = `${target}:${fromCurrency}->${toCurrency}`;
    setRateLoadingKey(key);
    setRateNotice(null);
    try {
      const res = await fetch(
        `/api/rates?from=${encodeURIComponent(fromCurrency)}&to=${encodeURIComponent(toCurrency)}`
      );
      const data = await res.json();
      if (fetchSeqRef.current !== requestSeq) return;
      if (!res.ok) {
        setRateNotice(
          data.error ||
            `Delayed ECB rate unavailable for ${fromCurrency} → ${toCurrency}. Enter a manual conversion rate.`
        );
        return;
      }

      const record: CurrencyRateRecord = data.rate;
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
          const legs =
            target === 'leg1' ? [record, ...others] : [...others, record];
          return { ...prev, crossConversionLegs: legs };
        });
        markDirty();
      }
      setRateNotice(
        `Loaded ${fromCurrency} → ${toCurrency} = ${record.rate} (${record.provider}).`
      );
    } catch {
      if (fetchSeqRef.current !== requestSeq) return;
      setRateNotice(
        'Could not reach delayed ECB rate service. Enter a manual conversion rate.'
      );
    } finally {
      if (fetchSeqRef.current === requestSeq) {
        setRateLoadingKey(null);
      }
    }
  };

  const handleManualRateChange = (
    fromCurrency: string,
    toCurrency: string,
    rawRate: string,
    target: 'direct' | 'leg1' | 'leg2' | 'commission'
  ) => {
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
    fetchSeqRef.current += 1;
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

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    const computed = calculatePositionSizing(input);
    setResult(computed);
    setLastCalcInput(input);
    setIsDirtySinceCalc(false);
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        scrollIntoViewIfNeeded(resultsRef.current, 'start');
      });
    }
  };

  const handleReset = () => {
    fetchSeqRef.current += 1;
    setRateLoadingKey(null);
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block">
      {/* CALCULATOR FORM */}
      <form
        onSubmit={handleCalculate}
        className="lg:col-span-6 bg-[#111C30] border border-[#263750] rounded-xl p-4 sm:p-6 space-y-5 shadow-2xl ring-1 ring-inset ring-white/[0.03] print:hidden"
      >
        {/* 1 & 2. Account Balance & Account Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label
              htmlFor="account-balance"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FF] mb-1.5"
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
                onFocus={(e) => scrollIntoViewIfNeeded(e.currentTarget, 'center')}
                placeholder="10000"
                className={`w-full h-11 pl-11 pr-3 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] focus-visible:ring-2 focus-visible:ring-[#2475F5]/30 transition-colors ${
                  balanceError ? 'border-[#E34B59]' : 'border-[#263750]'
                }`}
              />
            </div>
            {balanceError && (
              <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                <AlertCircle className="h-3 w-3 shrink-0" />
                <span>{balanceError}</span>
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="account-currency"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FF] mb-1.5"
            >
              <Coins className="h-4 w-4 text-[#9BAAC2]" aria-hidden="true" />
              <span>Currency</span>
            </label>
            <div className="relative">
              <select
                id="account-currency"
                value={input.accountCurrency}
                onChange={(e) => handleAccountCurrencyChange(e.target.value)}
                className="w-full h-11 px-3 bg-[#080D18] border border-[#263750] rounded-lg text-sm font-mono text-[#F4F7FF] focus:outline-none focus:border-[#2475F5] focus-visible:ring-2 focus-visible:ring-[#2475F5]/30 transition-colors cursor-pointer appearance-none pr-8"
              >
                {SUPPORTED_ACCOUNT_CURRENCIES.map((curr) => (
                  <option key={curr} value={curr}>
                    {curr} — {CURRENCY_SYMBOLS[curr] ?? curr}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="h-4 w-4 text-[#9BAAC2] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* 3. Asset Category */}
        <div>
          <span
            id="asset-category-label"
            className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FF] mb-1.5"
          >
            <Layers className="h-4 w-4 text-[#9BAAC2]" aria-hidden="true" />
            <span>Asset Category</span>
          </span>
          <div
            role="group"
            aria-labelledby="asset-category-label"
            className="grid grid-cols-3 sm:grid-cols-5 gap-1 p-1 bg-[#17243A] border border-[#263750] rounded-lg"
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
                      : 'text-[#9BAAC2] hover:text-[#F4F7FF] hover:bg-white/[0.04]'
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
                className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FF] mb-1.5"
              >
                <ChartNoAxesCombined className="h-4 w-4 text-[#9BAAC2]" aria-hidden="true" />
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
                className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FF] mb-1.5"
              >
                <Scale className="h-4 w-4 text-[#9BAAC2]" aria-hidden="true" />
                <span>Contract Size</span>
              </label>
              <div className="relative">
                <input
                  id="contract-size"
                  type="text"
                  inputMode="decimal"
                  value={activeContractSizeValue}
                  onChange={(e) => updateOverride('contractSize', e.target.value)}
                  onFocus={(e) => scrollIntoViewIfNeeded(e.currentTarget, 'center')}
                  placeholder={activeProfile?.contractSize || 'e.g. 100000'}
                  className={`w-full h-11 pl-3 pr-14 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    contractSizeError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                {activeProfile?.contractUnit && (
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-[#9BAAC2]">
                    {activeProfile.contractUnit}
                  </span>
                )}
              </div>
              {contractSizeError && (
                <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{contractSizeError}</span>
                </p>
              )}
            </div>
          </div>

          {manualMissingFields.length > 0 && (
            <div className="px-3.5 py-2.5 bg-[#17243A] border border-[#E9B949]/40 rounded-lg text-[11px] text-[#E9B949] space-y-1">
              <div>
                Manual contract setup is required for{' '}
                <span className="font-semibold text-white">
                  {selectedInstrument?.displayName ?? selectedInstrument?.id}
                </span>{' '}
                before calculating.
              </div>
              <button
                type="button"
                onClick={() => setShowAdvanced(true)}
                className="text-[#75A8FF] hover:text-[#2475F5] underline cursor-pointer"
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
            className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FF] mb-1.5"
          >
            <TrendingUp className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
            <span>Trade Direction</span>
          </span>
          <div
            role="group"
            aria-labelledby="trade-direction-label"
            className="grid grid-cols-2 gap-2 p-1.5 bg-[#17243A] border border-[#263750] rounded-lg"
          >
            {/* BUY BUTTON: Always BLUE */}
            <button
              type="button"
              aria-pressed={input.direction === 'buy'}
              onClick={() => updateField('direction', 'buy')}
              className={`h-11 sm:h-10 px-4 rounded-md flex items-center justify-center gap-2 font-bold tracking-wide transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] ${
                input.direction === 'buy'
                  ? 'bg-blue-600 bg-[#2475F5] border-2 border-[#2475F5] text-white shadow-[0_0_15px_-2px_rgba(36,117,245,0.4)] ring-1 ring-[#2475F5]/40'
                  : 'bg-[#111C30] border border-[#263750] text-[#2475F5] hover:bg-[#2475F5]/10'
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
                  : 'bg-[#111C30] border border-[#263750] text-[#E34B59] hover:bg-[#E34B59]/10'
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

        {/* 6. Calculation Method Side-by-Side: Method A (Entry Price) vs Method B (Pips) */}
        <div
          role="group"
          aria-label="Position sizing calculation methods"
          className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 sm:gap-2.5 items-stretch"
        >
          {/* Left: Method A — Entry Price */}
          <div
            data-testid="method-entry-price"
            onClick={() => handleMethodSelect('entry_price')}
            className={`p-3.5 rounded-lg border transition-all space-y-3 cursor-pointer ${
              activeMethod === 'entry_price'
                ? 'bg-[#17243A] border-[#2475F5] ring-1 ring-[#2475F5]/30'
                : 'bg-[#0E1729] border-[#263750] opacity-80 hover:opacity-100 hover:border-[#384C6B]'
            }`}
          >
            <button
              type="button"
              aria-pressed={activeMethod === 'entry_price'}
              onClick={(e) => {
                e.stopPropagation();
                handleMethodSelect('entry_price');
              }}
              className={`w-full text-left text-xs font-bold tracking-tight flex items-center justify-between cursor-pointer ${
                activeMethod === 'entry_price'
                  ? 'text-[#75A8FF]'
                  : 'text-[#9BAAC2]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Crosshair className="h-3.5 w-3.5 text-[#2475F5]" />
                <span>Method A: Entry Price</span>
              </span>
              {activeMethod === 'entry_price' && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#2475F5]" />
              )}
            </button>

            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="entry-price"
                  className="flex items-center gap-1 text-[11px] font-medium text-[#9BAAC2] mb-1"
                >
                  <Crosshair className="h-3 w-3 text-[#9BAAC2]" />
                  <span>Entry Price</span>
                </label>
                <input
                  ref={entryPriceRef}
                  id="entry-price"
                  type="text"
                  inputMode="decimal"
                  value={input.entryPrice}
                  onFocus={(e) => {
                    handleMethodSelect('entry_price');
                    scrollIntoViewIfNeeded(e.currentTarget, 'center');
                  }}
                  onChange={(e) => {
                    handleMethodSelect('entry_price');
                    updateField('entryPrice', e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      stopLossRef.current?.focus();
                    }
                  }}
                  placeholder={placeholders.entry}
                  className={`w-full h-10 px-3 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    entryError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                {entryError && (
                  <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{entryError}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="stop-loss"
                  className="flex items-center gap-1 text-[11px] font-medium text-[#9BAAC2] mb-1"
                >
                  <Shield className="h-3 w-3 text-[#E34B59]" />
                  <span>Stop Loss</span>
                </label>
                <input
                  ref={stopLossRef}
                  id="stop-loss"
                  type="text"
                  inputMode="decimal"
                  value={input.stopLossPrice}
                  onFocus={(e) => {
                    handleMethodSelect('entry_price');
                    scrollIntoViewIfNeeded(e.currentTarget, 'center');
                  }}
                  onChange={(e) => {
                    handleMethodSelect('entry_price');
                    updateField('stopLossPrice', e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      takeProfitRef.current?.focus();
                    }
                  }}
                  placeholder={placeholders.sl}
                  className={`w-full h-10 px-3 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    slError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                {slError && (
                  <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{slError}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="take-profit"
                  className="flex items-center gap-1 text-[11px] font-medium text-[#9BAAC2] mb-1"
                >
                  <Target className="h-3 w-3 text-[#2475F5]" />
                  <span>Take Profit (Optional)</span>
                </label>
                <input
                  ref={takeProfitRef}
                  id="take-profit"
                  type="text"
                  inputMode="decimal"
                  value={input.takeProfitPrice ?? ''}
                  onFocus={(e) => {
                    handleMethodSelect('entry_price');
                    scrollIntoViewIfNeeded(e.currentTarget, 'center');
                  }}
                  onChange={(e) => {
                    handleMethodSelect('entry_price');
                    updateField('takeProfitPrice', e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      calcButtonRef.current?.focus();
                    }
                  }}
                  placeholder={placeholders.tp}
                  className={`w-full h-10 px-3 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    tpError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                {tpError && (
                  <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{tpError}</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Center Vertical / Horizontal OR Divider */}
          <div
            aria-hidden="true"
            className="flex sm:flex-col items-center justify-center gap-2 py-0.5 sm:py-2"
          >
            <span className="flex-1 h-px sm:h-auto sm:w-px bg-[#263750]" />
            <span className="text-[10px] font-bold tracking-wider text-[#9BAAC2] bg-[#17243A] px-2 py-1 rounded select-none border border-[#263750]">
              OR
            </span>
            <span className="flex-1 h-px sm:h-auto sm:w-px bg-[#263750]" />
          </div>

          {/* Right: Method B — Pips / Points / Ticks */}
          <div
            data-testid="method-pips"
            onClick={() => handleMethodSelect('pips')}
            className={`p-3.5 rounded-lg border transition-all space-y-3 cursor-pointer flex flex-col justify-between ${
              activeMethod === 'pips'
                ? 'bg-[#17243A] border-[#2475F5] ring-1 ring-[#2475F5]/30'
                : 'bg-[#0E1729] border-[#263750] opacity-80 hover:opacity-100 hover:border-[#384C6B]'
            }`}
          >
            <div className="space-y-2.5">
              <button
                type="button"
                aria-pressed={activeMethod === 'pips'}
                onClick={(e) => {
                  e.stopPropagation();
                  handleMethodSelect('pips');
                }}
                className={`w-full text-left text-xs font-bold tracking-tight flex items-center justify-between cursor-pointer ${
                  activeMethod === 'pips' ? 'text-[#75A8FF]' : 'text-[#9BAAC2]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Ruler className="h-3.5 w-3.5 text-[#2475F5]" />
                  <span>Method B: {distanceMethodLabel}</span>
                </span>
                {activeMethod === 'pips' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2475F5]" />
                )}
              </button>

              <div>
                <label
                  htmlFor="sl-pips"
                  className="flex items-center gap-1 text-[11px] font-medium text-[#9BAAC2] mb-1"
                >
                  <Ruler className="h-3 w-3 text-[#E34B59]" />
                  <span>Stop Loss ({distanceMethodLabel})</span>
                </label>
                <input
                  ref={slPipsRef}
                  id="sl-pips"
                  type="text"
                  inputMode="decimal"
                  value={input.stopLossPips ?? ''}
                  onFocus={(e) => {
                    handleMethodSelect('pips');
                    scrollIntoViewIfNeeded(e.currentTarget, 'center');
                  }}
                  onChange={(e) => {
                    handleMethodSelect('pips');
                    updateField('stopLossPips', e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      tpPipsRef.current?.focus();
                    }
                  }}
                  placeholder={distancePlaceholders.sl}
                  className={`w-full h-10 px-3 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    slPipsError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                {slPipsError && (
                  <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{slPipsError}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="tp-pips"
                  className="flex items-center gap-1 text-[11px] font-medium text-[#9BAAC2] mb-1"
                >
                  <Target className="h-3 w-3 text-[#2475F5]" />
                  <span>Take Profit ({distanceMethodLabel}, Optional)</span>
                </label>
                <input
                  ref={tpPipsRef}
                  id="tp-pips"
                  type="text"
                  inputMode="decimal"
                  value={input.takeProfitPips ?? ''}
                  onFocus={(e) => {
                    handleMethodSelect('pips');
                    scrollIntoViewIfNeeded(e.currentTarget, 'center');
                  }}
                  onChange={(e) => {
                    handleMethodSelect('pips');
                    updateField('takeProfitPips', e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      calcButtonRef.current?.focus();
                    }
                  }}
                  placeholder={distancePlaceholders.tp}
                  className={`w-full h-10 px-3 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] transition-colors ${
                    tpPipsError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                {tpPipsError && (
                  <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    <span>{tpPipsError}</span>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 9 & 10. Risk Mode & Amount */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span
              id="risk-mode-label"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FF]"
            >
              <ShieldAlert className="h-4 w-4 text-[#E9B949]" aria-hidden="true" />
              <span>Risk Management</span>
            </span>
            <div
              role="group"
              aria-labelledby="risk-mode-label"
              className="inline-flex p-0.5 bg-[#080D18] border border-[#263750] rounded-md"
            >
              <button
                type="button"
                aria-pressed={input.riskMode === 'percentage'}
                onClick={() => updateField('riskMode', 'percentage')}
                className={`px-3 py-1 text-xs font-semibold rounded transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] ${
                  input.riskMode === 'percentage'
                    ? 'bg-[#2475F5] text-white shadow'
                    : 'text-[#9BAAC2] hover:text-white'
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
                    : 'text-[#9BAAC2] hover:text-white'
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
                        ? 'bg-[#2475F5]/20 border-[#2475F5] text-[#75A8FF] shadow-[0_0_10px_-2px_rgba(36,117,245,0.3)]'
                        : 'bg-[#17243A] border-[#263750] text-[#9BAAC2] hover:border-[#384C6B] hover:text-white'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
              <div className="relative">
                <input
                  aria-label="Custom risk percentage"
                  type="text"
                  inputMode="decimal"
                  value={input.riskPercent}
                  onChange={(e) => updateField('riskPercent', e.target.value)}
                  placeholder="Custom risk %"
                  className={`w-full h-11 px-3.5 pr-8 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] ${
                    riskError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                <Percent className="h-3.5 w-3.5 text-[#9BAAC2] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {riskError && (
                <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{riskError}</span>
                </p>
              )}
            </div>
          ) : (
            <div>
              <div className="relative">
                <input
                  aria-label="Fixed monetary risk"
                  type="text"
                  inputMode="decimal"
                  value={input.fixedRiskAmount}
                  onChange={(e) => updateField('fixedRiskAmount', e.target.value)}
                  placeholder={`Risk amount in ${input.accountCurrency}`}
                  className={`w-full h-11 pl-3.5 pr-12 bg-[#080D18] border rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5] ${
                    riskError ? 'border-[#E34B59]' : 'border-[#263750]'
                  }`}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-medium text-[#9BAAC2]">
                  {input.accountCurrency}
                </span>
              </div>
              {riskError && (
                <p className="mt-1 text-[11px] text-[#E34B59] flex items-center gap-1">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>{riskError}</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Currency Conversion Panel when Profit Currency != Account Currency */}
        {requiredConversionPair && (
          <div className="pt-4 border-t border-[#263750] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#75A8FF]">
                <ArrowDownUp className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                Conversion Needed ({requiredConversionPair.fromCurrency} →{' '}
                {requiredConversionPair.toCurrency})
              </span>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleCrossPath(!useCrossPath)}
                  className="text-[11px] text-[#9BAAC2] hover:text-[#F4F7FF] underline cursor-pointer"
                >
                  {useCrossPath
                    ? 'Use direct rate'
                    : `Use 2-leg cross (via ${crossBridgeCurrency})`}
                </button>

                {!useCrossPath &&
                  requiredConversionPair.toCurrency !== 'NGN' &&
                  requiredConversionPair.fromCurrency !== 'NGN' && (
                    <button
                      type="button"
                      disabled={rateLoadingKey !== null}
                      onClick={() =>
                        handleFetchEcbRate(
                          requiredConversionPair.fromCurrency,
                          requiredConversionPair.toCurrency,
                          'direct'
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2475F5] hover:text-[#75A8FF] disabled:opacity-50 cursor-pointer"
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
                        ? 'Fetching ECB Rate...'
                        : 'Fetch Delayed ECB Rate'}
                    </button>
                  )}
              </div>
            </div>

            {!useCrossPath ? (
              <>
                <p className="text-xs text-[#9BAAC2]">
                  {requiredConversionPair.toCurrency === 'NGN'
                    ? `Conversion from ${requiredConversionPair.fromCurrency} to NGN is required. Enter a manual conversion rate or switch to 2-leg cross conversion.`
                    : `Conversion from ${requiredConversionPair.fromCurrency} to ${requiredConversionPair.toCurrency} is required. Fetch the delayed ECB reference rate or enter a manual estimate.`}
                </p>

                <input
                  aria-label={`Conversion rate from ${requiredConversionPair.fromCurrency} to ${requiredConversionPair.toCurrency}`}
                  type="text"
                  inputMode="decimal"
                  value={input.quoteToAccountRate?.rate ?? ''}
                  onChange={(e) =>
                    handleManualRateChange(
                      requiredConversionPair.fromCurrency,
                      requiredConversionPair.toCurrency,
                      e.target.value,
                      'direct'
                    )
                  }
                  placeholder={`1 ${requiredConversionPair.fromCurrency} in ${requiredConversionPair.toCurrency}`}
                  className="w-full h-11 px-3.5 bg-[#080D18] border border-[#263750] rounded-lg text-sm font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                />

                {input.quoteToAccountRate && (
                  <p className="text-xs text-[#9BAAC2]">
                    Source: {input.quoteToAccountRate.provider} ·{' '}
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
              <div className="space-y-2.5 p-3 bg-[#17243A] border border-[#263750] rounded-lg">
                <p className="text-[11px] text-[#9BAAC2]">
                  Construct {requiredConversionPair.fromCurrency} →{' '}
                  {requiredConversionPair.toCurrency} via {crossBridgeCurrency}:
                </p>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#F4F7FF] font-mono">
                      Leg 1: {requiredConversionPair.fromCurrency} →{' '}
                      {crossBridgeCurrency}
                    </span>
                    {requiredConversionPair.fromCurrency !== 'NGN' && (
                      <button
                        type="button"
                        disabled={rateLoadingKey !== null}
                        onClick={() =>
                          handleFetchEcbRate(
                            requiredConversionPair.fromCurrency,
                            crossBridgeCurrency,
                            'leg1'
                          )
                        }
                        className="text-[#2475F5] hover:text-[#75A8FF] disabled:opacity-50 cursor-pointer"
                      >
                        {rateLoadingKey ===
                        `leg1:${requiredConversionPair.fromCurrency}->${crossBridgeCurrency}`
                          ? 'Fetching...'
                          : 'Fetch ECB'}
                      </button>
                    )}
                  </div>
                  <input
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
                    className="w-full h-9 px-3 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#F4F7FF] font-mono">
                      Leg 2: {crossBridgeCurrency} →{' '}
                      {requiredConversionPair.toCurrency}
                    </span>
                    {requiredConversionPair.toCurrency !== 'NGN' && (
                      <button
                        type="button"
                        disabled={rateLoadingKey !== null}
                        onClick={() =>
                          handleFetchEcbRate(
                            crossBridgeCurrency,
                            requiredConversionPair.toCurrency,
                            'leg2'
                          )
                        }
                        className="text-[#2475F5] hover:text-[#75A8FF] disabled:opacity-50 cursor-pointer"
                      >
                        {rateLoadingKey ===
                        `leg2:${crossBridgeCurrency}->${requiredConversionPair.toCurrency}`
                          ? 'Fetching...'
                          : 'Fetch ECB'}
                      </button>
                    )}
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
                    className="w-full h-9 px-3 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                  />
                </div>
              </div>
            )}

            {rateNotice && (
              <p aria-live="polite" className="text-xs text-[#9BAAC2]">
                {rateNotice}
              </p>
            )}
          </div>
        )}

        {!requiredConversionPair &&
          accountDiffersFromProfit &&
          selectedInstrument &&
          activeMethod === 'entry_price' && (
            <div className="text-xs text-[#9BAAC2]">
              Account currency ({input.accountCurrency}) differs from the quote currency; conversion is calculated automatically from Entry Price.
            </div>
          )}

        {/* Collapsible Optional Trading Costs & Custom Options Drawer */}
        <div className="border-t border-[#263750] pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="w-full flex items-center justify-between text-xs font-semibold text-[#9BAAC2] hover:text-[#F4F7FF] py-1 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-[#2475F5]"
                aria-hidden="true"
              />
              Trading Costs &amp; Custom Options
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#9BAAC2] transition-transform ${
                showAdvanced ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showAdvanced && (
            <div className="mt-3 p-4 bg-[#17243A] border border-[#263750] rounded-lg space-y-4">
              {selectedInstrument && selectedInstrument.profiles.length > 1 && (
                <div>
                  <label
                    htmlFor="lot-profile-select"
                    className="block text-[11px] font-semibold text-[#9BAAC2] mb-1"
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
                    className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs text-[#F4F7FF] focus:outline-none focus:border-[#2475F5]"
                  >
                    {selectedInstrument.profiles.map((prof) => (
                      <option key={prof.profileId} value={prof.profileId}>
                        {formatCleanProfileLabel(prof.label)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Manual Contract Setup only when instrument lacks built-in presets or already has custom values */}
              {(isManualOnlyInstrument || hasCustomSpecValues) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#9BAAC2]">
                      {isManualOnlyInstrument
                        ? 'Manual Contract Setup (Required)'
                        : 'Custom Contract Parameters'}
                    </span>
                    {hasCustomSpecValues && (
                      <button
                        type="button"
                        onClick={handleResetInstrumentSpec}
                        className="text-[11px] text-[#2475F5] hover:text-[#75A8FF] cursor-pointer"
                      >
                        {isManualOnlyInstrument
                          ? 'Clear manual fields'
                          : 'Reset to defaults'}
                      </button>
                    )}
                  </div>

                  {isManualOnlyInstrument && (
                    <p className="text-[11px] text-[#9BAAC2] leading-relaxed">
                      Enter your venue’s contract parameters for{' '}
                      {selectedInstrument?.displayName ?? selectedInstrument?.id}. These values are saved automatically.
                    </p>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="adv-contract-size"
                        className="block text-[11px] text-[#9BAAC2] mb-1"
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
                        className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-tick-size"
                        className="block text-[11px] text-[#9BAAC2] mb-1"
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
                        className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-tick-value"
                        className="block text-[11px] text-[#9BAAC2] mb-1"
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
                        className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-volume-step"
                        className="block text-[11px] text-[#9BAAC2] mb-1"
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
                        className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="adv-volume-min"
                        className="block text-[11px] text-[#9BAAC2] mb-1"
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
                        className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                      />
                    </div>

                    {input.category === 'forex' ? (
                      <div>
                        <label
                          htmlFor="adv-pip-size"
                          className="block text-[11px] text-[#9BAAC2] mb-1"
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
                          className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                        />
                      </div>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="adv-point-size"
                            className="block text-[11px] text-[#9BAAC2] mb-1"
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
                            className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="adv-profit-currency"
                            className="block text-[11px] text-[#9BAAC2] mb-1"
                          >
                            Profit Currency
                          </label>
                          <select
                            id="adv-profit-currency"
                            value={effectiveProfitCurrency}
                            onChange={(e) =>
                              updateOverride('profitCurrency', e.target.value)
                            }
                            className="w-full h-9 px-2 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] focus:outline-none focus:border-[#2475F5]"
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
                    ? 'pt-3 border-t border-[#263750]'
                    : ''
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#9BAAC2]">
                  Trading Costs (Optional)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label
                      htmlFor="adv-spread-ticks"
                      className="block text-[11px] text-[#9BAAC2] mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-slippage-ticks"
                      className="block text-[11px] text-[#9BAAC2] mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-commission"
                      className="block text-[11px] text-[#9BAAC2] mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-comm-currency"
                      className="block text-[11px] text-[#9BAAC2] mb-1"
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
                      className="w-full h-9 px-2 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] focus:outline-none focus:border-[#2475F5]"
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
                    className="block text-[11px] text-[#9BAAC2] mb-1"
                  >
                    Spread Accounting Mode
                  </label>
                  <select
                    id="adv-spread-mode"
                    value={input.tradingCosts?.spreadMode ?? 'additive_cost'}
                    onChange={(e) =>
                      updateTradingCost('spreadMode', e.target.value)
                    }
                    className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs text-[#F4F7FF] focus:outline-none focus:border-[#2475F5]"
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
                      <span className="text-[#75A8FF]">
                        Commission rate ({commCurrency} → {input.accountCurrency})
                      </span>
                      {commCurrency !== 'NGN' &&
                        input.accountCurrency !== 'NGN' && (
                          <button
                            type="button"
                            disabled={rateLoadingKey !== null}
                            onClick={() =>
                              handleFetchEcbRate(
                                commCurrency,
                                input.accountCurrency,
                                'commission'
                              )
                            }
                            className="text-[#2475F5] hover:text-[#75A8FF] disabled:opacity-50 cursor-pointer"
                          >
                            {rateLoadingKey ===
                            `commission:${commCurrency}->${input.accountCurrency}`
                              ? 'Fetching...'
                              : 'Fetch ECB'}
                          </button>
                        )}
                    </div>
                    <input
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
                      className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>
                )}
              </div>

              {/* Price Source & Timestamp Freshness */}
              <div className="space-y-2 pt-3 border-t border-[#263750]">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#9BAAC2]">
                  Market Price Provenance
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="adv-price-mode"
                      className="block text-[11px] text-[#9BAAC2] mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs text-[#F4F7FF] focus:outline-none focus:border-[#2475F5]"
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
                        className="text-[11px] text-[#9BAAC2]"
                      >
                        Price Timestamp (UTC ISO)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateField('priceTimestamp', new Date().toISOString())
                        }
                        className="text-[11px] text-[#2475F5] hover:text-[#75A8FF] cursor-pointer"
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
                      className="w-full h-9 px-2.5 bg-[#080D18] border border-[#263750] rounded text-xs font-mono text-[#F4F7FF] placeholder:text-[#687A96] focus:outline-none focus:border-[#2475F5]"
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
            className="sm:col-span-2 h-12 sm:h-11 px-5 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-sm font-bold rounded-lg shadow-[0_6px_20px_-6px_rgba(36,117,245,0.65)] transition-all cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5]"
          >
            <Calculator className="h-4 w-4 text-white" aria-hidden="true" />
            <span>Calculate Lot Size</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="h-12 sm:h-11 px-4 bg-[#17243A] hover:bg-[#1E2D46] border border-[#263750] text-[#F4F7FF] text-sm font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5]"
          >
            <RotateCcw className="h-4 w-4 text-[#9BAAC2]" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {/* RESULTS PANEL */}
      <section
        ref={resultsRef}
        aria-label="Position sizing calculation results"
        aria-live="polite"
        className="lg:col-span-6 bg-[#111C30] border border-[#263750] rounded-xl p-4 sm:p-6 space-y-5 shadow-2xl ring-1 ring-inset ring-white/[0.03] print:border-0 print:shadow-none print:ring-0 print:bg-white print:p-0 print:col-span-12"
      >
        {!result ? (
          <div className="py-16 text-center space-y-3 print:hidden">
            <div className="w-12 h-12 rounded-full bg-[#17243A] border border-[#263750] flex items-center justify-center mx-auto text-[#2475F5]">
              <Calculator className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-base font-bold text-[#F4F7FF]">
              Ready to Calculate
            </p>
            <p className="text-xs sm:text-sm text-[#9BAAC2] max-w-sm mx-auto leading-relaxed">
              Verify your Account Balance, select an instrument, choose Method A or Method B, then click Calculate Lot Size.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-5 print:hidden">
              {isDirtySinceCalc && (
                <div className="px-3.5 py-2.5 bg-[#2475F5]/10 border border-[#2475F5]/40 rounded-lg text-xs text-[#75A8FF] flex items-center gap-2">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
                  <span>Inputs changed. Click Calculate Lot Size to update results.</span>
                </div>
              )}

              {/* Blocking Errors */}
              {errors.length > 0 && (
                <div className="space-y-2.5">
                  {errors.map((err, idx) => (
                    <div
                      key={`${err.code}-${idx}`}
                      className="p-3.5 bg-[#E34B59]/15 border border-[#E34B59]/60 rounded-lg flex items-start gap-2.5"
                    >
                      <XCircle
                        className="h-4 w-4 text-[#E34B59] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="text-xs text-[#FF8290] leading-relaxed">
                        {err.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}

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
                    <div className="pb-5 border-b border-[#263750] space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9BAAC2]">
                            <Layers className="h-4 w-4 text-[#2475F5]" aria-hidden="true" />
                            <span>Calculated Position Size</span>
                          </div>
                          <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                            <span className="text-4xl sm:text-5xl font-extrabold font-mono text-[#F4F7FF] tracking-tight">
                              {out.recommendedLots}
                            </span>
                            <span className="text-sm font-semibold text-[#2475F5]">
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

                      <div className="text-xs font-mono text-[#9BAAC2]">
                        {out.positionUnits} {out.positionUnitLabel}
                      </div>

                      {/* Trade Setup Context */}
                      <div className="pt-2.5 border-t border-[#1D2D46] grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-[11px]">
                        <div className="min-w-0 flex items-center gap-1">
                          <span className="text-[#9BAAC2]">Pair:</span>
                          <span className="font-mono text-[#F4F7FF] font-semibold">
                            {out.resolvedSpec.instrumentId}
                          </span>
                        </div>
                        <div className="min-w-0 flex items-center gap-1">
                          <span className="text-[#9BAAC2]">Direction:</span>
                          <span
                            className={`font-bold ${
                              calcInput.direction === 'buy'
                                ? 'text-[#75A8FF]'
                                : 'text-[#FF8290]'
                            }`}
                          >
                            {calcInput.direction === 'buy'
                              ? 'Buy (Long)'
                              : 'Sell (Short)'}
                          </span>
                        </div>
                        <div className="min-w-0 flex items-center gap-1">
                          <span className="text-[#9BAAC2]">Balance:</span>
                          <span className="font-mono text-[#F4F7FF]">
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
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                      {/* 2. Actual Risk (Rounded) */}
                      <div className="min-w-0 p-3 bg-[#17243A] border border-[#263750] rounded-lg">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 text-[#9BAAC2]">
                            <ShieldAlert className="h-3.5 w-3.5 text-[#E9B949]" aria-hidden="true" />
                            <span>Actual Risk (Rounded)</span>
                          </dt>
                          <CopyButton
                            value={`${out.actualMonetaryRisk} ${calcInput.accountCurrency}`}
                            label="actual risk amount"
                            testId="copy-actual-risk"
                          />
                        </div>
                        <dd className="mt-1 font-mono text-base font-bold text-[#F4F7FF]">
                          {currentCurrencySymbol}{out.actualMonetaryRisk} {calcInput.accountCurrency}
                        </dd>
                        <dd className="text-[11px] font-mono text-[#9BAAC2] mt-0.5">
                          Actual Risk: {out.actualRiskPercent}%
                        </dd>
                      </div>

                      {/* 3. Requested Risk / Target Risk */}
                      <div className="min-w-0 p-3 bg-[#17243A] border border-[#263750] rounded-lg">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 text-[#9BAAC2]">
                            <Percent className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
                            <span>Requested Risk</span>
                          </dt>
                          <CopyButton
                            value={`${out.plannedMonetaryRisk} ${calcInput.accountCurrency}`}
                            label="requested risk amount"
                            testId="copy-requested-risk"
                          />
                        </div>
                        <dd className="mt-1 font-mono text-base font-bold text-[#F4F7FF]">
                          {currentCurrencySymbol}{out.plannedMonetaryRisk} {calcInput.accountCurrency}
                        </dd>
                        <dd className="text-[11px] font-mono text-[#9BAAC2] mt-0.5">
                          Target Risk: {out.plannedRiskPercent}%
                        </dd>
                      </div>

                      {/* 4. Stop-Loss Distance */}
                      <div className="min-w-0 p-3 bg-[#17243A] border border-[#263750] rounded-lg">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 text-[#9BAAC2]">
                            <Ruler className="h-3.5 w-3.5 text-[#E34B59]" aria-hidden="true" />
                            <span>Stop-Loss Distance</span>
                          </dt>
                          <CopyButton
                            value={slDistanceDisplay}
                            label="stop-loss distance"
                            testId="copy-sl-distance"
                          />
                        </div>
                        <dd className="mt-1 font-mono text-sm font-bold text-[#FF8290]">
                          {slDistanceDisplay}
                        </dd>
                      </div>

                      {/* 5. Take-Profit Distance */}
                      <div className="min-w-0 p-3 bg-[#17243A] border border-[#263750] rounded-lg">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 text-[#9BAAC2]">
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
                        <dd className="mt-1 font-mono text-sm font-bold text-[#75A8FF]">
                          {tpDistanceDisplay ?? '—'}
                        </dd>
                      </div>

                      {/* 6. Risk-to-Reward Ratio */}
                      <div className="min-w-0 p-3 bg-[#17243A] border border-[#263750] rounded-lg">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 text-[#9BAAC2]">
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
                        <dd className="mt-1 font-mono text-base font-bold text-[#2475F5]">
                          {out.riskRewardRatio !== null
                            ? `1 : ${out.riskRewardRatio}`
                            : '—'}
                        </dd>
                        {out.netRiskRewardRatio &&
                          out.costs.totalTransactionCostAccount !== '0.00' && (
                            <dd className="text-[11px] font-mono text-[#9BAAC2] mt-0.5">
                              Net: 1 : {out.netRiskRewardRatio}
                            </dd>
                          )}
                      </div>

                      {/* 7. Pip / Unit Value */}
                      <div className="min-w-0 p-3 bg-[#17243A] border border-[#263750] rounded-lg">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 text-[#9BAAC2]">
                            <Calculator className="h-3.5 w-3.5 text-[#9BAAC2]" aria-hidden="true" />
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
                        <dd className="mt-1 font-mono text-sm font-semibold text-[#F4F7FF]">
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
                      <div className="p-3.5 bg-[#080D18] border border-[#263750] rounded-lg space-y-1.5 text-xs">
                        {(out.costs.spreadSupplied ||
                          out.costs.commissionSupplied ||
                          out.costs.slippageSupplied) && (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#9BAAC2]">
                                Stop-Loss Movement Loss (pre-costs)
                              </span>
                              <span className="font-mono text-[#F4F7FF] shrink-0">
                                {currentCurrencySymbol}{out.estimatedLossAtStopLoss}{' '}
                                {calcInput.accountCurrency}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#9BAAC2]">
                                Estimated Transaction Costs
                              </span>
                              <span className="font-mono text-[#F4F7FF] shrink-0">
                                {currentCurrencySymbol}{out.costs.totalTransactionCostAccount}{' '}
                                {calcInput.accountCurrency}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#263750]">
                              <span className="text-[#F4F7FF] font-semibold">
                                Estimated Net Risk (SL + Costs)
                              </span>
                              <span className="font-mono font-bold text-white shrink-0">
                                {currentCurrencySymbol}{out.estimatedNetRiskAfterCosts}{' '}
                                {calcInput.accountCurrency}
                              </span>
                            </div>
                          </>
                        )}
                        {out.estimatedProfitAtTakeProfit && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9BAAC2] flex items-center gap-1">
                              <TrendingUp className="h-3 w-3 text-[#2475F5]" />
                              <span>Estimated Profit at Take-Profit</span>
                            </span>
                            <span className="font-mono font-bold text-[#75A8FF] shrink-0">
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
                      <div className="pt-3 border-t border-[#263750] space-y-1 text-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
                          <span className="text-[#9BAAC2]">Conversion Rate</span>
                          <div className="sm:text-right font-mono text-[#F4F7FF] break-words">
                            1 {out.conversionRateUsed.fromCurrency} ={' '}
                            {formatRateForDisplay(out.conversionRateUsed.rate)}{' '}
                            {out.conversionRateUsed.toCurrency}
                            {out.conversionRateUsed.path && (
                              <span className="text-[#75A8FF] ml-1.5">
                                ({out.conversionRateUsed.path.join(' → ')})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] text-[#9BAAC2] flex flex-wrap justify-between gap-1">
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
                <div className="pt-3 border-t border-[#263750] space-y-2">
                  {warnings.map((warn, idx) => (
                    <div
                      key={`${warn.code}-${idx}`}
                      className="flex items-start gap-2 text-xs text-[#E9B949]"
                    >
                      <AlertTriangle
                        className="h-3.5 w-3.5 text-[#E9B949] shrink-0 mt-0.5"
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
