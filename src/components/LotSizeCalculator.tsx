import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ChevronDown,
  History,
  RefreshCw,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import {
  AdvancedSpecificationOverrides,
  AssetCategory,
  CurrencyRateRecord,
  InstrumentDefinition,
  PositionCalculationInput,
  PositionCalculationResult,
  SpecificationVerificationStatus,
} from '../domain/types.ts';
import { getRequiredConversionPair } from '../engine/currency.ts';
import { calculatePositionSizing } from '../engine/positionEngine.ts';
import {
  getInstrumentById,
  getInstrumentsByCategory,
  SUPPORTED_ACCOUNT_CURRENCIES,
} from '../registry/instruments.ts';
import { CalculationReportPanel } from './CalculationReportPanel.tsx';
import { PairSelector } from './PairSelector.tsx';

const ASSET_CATEGORIES: Array<{ id: AssetCategory; label: string }> = [
  { id: 'forex', label: 'Forex' },
  { id: 'metals', label: 'Metals' },
  { id: 'indices', label: 'Indices' },
  { id: 'energy', label: 'Energy' },
  { id: 'commodities', label: 'Commodities' },
];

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
  const saved = savedMap[instrument.id];
  if (saved) {
    const validProfile =
      !saved.selectedProfileId ||
      instrument.profiles.length === 0 ||
      instrument.profiles.some((p) => p.profileId === saved.selectedProfileId);
    if (validProfile) return saved;
    return {
      ...saved,
      selectedProfileId: instrument.profiles[0]?.profileId ?? '',
    };
  }
  return {
    selectedProfileId: instrument.profiles[0]?.profileId ?? '',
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
    entryPrice: '',
    stopLossPrice: '',
    takeProfitPrice: '',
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

function specStatusBadgeClass(status: SpecificationVerificationStatus): string {
  switch (status) {
    case 'verified':
    case 'verified_against_published_specification':
      return 'text-emerald-400';
    case 'source_checked':
      return 'text-blue-300';
    case 'user_entered':
    case 'manually_configured':
      return 'text-blue-400';
    case 'provider_published_unverified':
      return 'text-slate-300';
    case 'partially_source_checked':
      return 'text-amber-300';
    case 'source_not_checked':
      return 'text-slate-400';
    case 'needs_review':
    case 'unsupported':
      return 'text-amber-300';
  }
}

function specStatusText(status: SpecificationVerificationStatus): string {
  switch (status) {
    case 'verified':
    case 'verified_against_published_specification':
      return 'Verified against published spec';
    case 'source_checked':
      return 'Source-checked (unverified vs broker account)';
    case 'partially_source_checked':
      return 'Partially source-checked (unverified)';
    case 'source_not_checked':
      return 'Source not checked';
    case 'manually_configured':
      return 'Manually configured (unverified)';
    case 'user_entered':
      return 'User-entered (unverified)';
    case 'provider_published_unverified':
      return 'Provider-published (unverified)';
    case 'needs_review':
      return 'Needs specification review';
    case 'unsupported':
      return 'Manual venue specification required';
  }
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
  const [showRevisionHistory, setShowRevisionHistory] = useState(false);
  const [useCrossPath, setUseCrossPath] = useState(false);

  const [rateLoadingKey, setRateLoadingKey] = useState<string | null>(null);
  const [rateNotice, setRateNotice] = useState<string | null>(null);

  const categoryInstruments = getInstrumentsByCategory(input.category);
  const selectedInstrument = getInstrumentById(input.instrumentId);

  const overrides: AdvancedSpecificationOverrides =
    input.specificationOverrides ?? {
      selectedProfileId: selectedInstrument?.profiles[0]?.profileId ?? '',
      confirmed: true,
    };

  const activeProfile =
    (overrides.selectedProfileId
      ? selectedInstrument?.profiles.find(
          (p) => p.profileId === overrides.selectedProfileId
        )
      : undefined) ?? selectedInstrument?.profiles[0];

  const effectiveProfitCurrency = (
    overrides.profitCurrency?.trim() ||
    activeProfile?.profitCurrency ||
    selectedInstrument?.profitCurrency ||
    'USD'
  ).toUpperCase();

  const hasCustomSpecValues = Boolean(
    overrides.contractSize?.trim() ||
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

  const effectiveContractSize =
    overrides.contractSize?.trim() || activeProfile?.contractSize || '';
  const effectiveTickSize =
    overrides.tickSize?.trim() || activeProfile?.tickSize || '';
  const effectiveVolumeStep =
    overrides.volumeStep?.trim() || activeProfile?.volumeStep || '';
  const effectiveVolumeMin =
    overrides.volumeMin?.trim() ||
    activeProfile?.volumeMin ||
    effectiveVolumeStep;
  const effectiveVolumeMax = activeProfile?.volumeMax || '500';
  const effectivePricePrecision =
    activeProfile?.pricePrecision ?? selectedInstrument?.priceDecimals ?? 2;
  const effectiveProviderName = hasCustomSpecValues
    ? 'Manual / Custom Specification'
    : activeProfile?.providerName ?? 'Manual configuration required';
  const effectiveSymbol =
    activeProfile?.instrumentSymbol ?? selectedInstrument?.symbol ?? '';
  const effectivePointSize =
    selectedInstrument?.category === 'forex'
      ? null
      : overrides.pointSize?.trim() || activeProfile?.pointSize || '1';
  const effectivePipSize =
    selectedInstrument?.category === 'forex'
      ? overrides.pipSize?.trim() || activeProfile?.pipSize || null
      : null;

  let computedTickValueDisplay = '';
  let computedPointValueDisplay = '';
  if (
    effectiveContractSize &&
    effectiveTickSize &&
    Number(effectiveContractSize) > 0 &&
    Number(effectiveTickSize) > 0
  ) {
    const tickVal = overrides.tickValueOverride?.trim()
      ? Number(overrides.tickValueOverride)
      : activeProfile?.tickValueOverride && !overrides.contractSize && !overrides.tickSize
        ? Number(activeProfile.tickValueOverride)
        : Number(effectiveContractSize) * Number(effectiveTickSize);
    if (Number.isFinite(tickVal) && tickVal > 0) {
      computedTickValueDisplay = tickVal.toFixed(tickVal < 1 ? 4 : 2);
      if (effectivePointSize && Number(effectivePointSize) > 0) {
        const ptVal =
          (tickVal / Number(effectiveTickSize)) * Number(effectivePointSize);
        if (Number.isFinite(ptVal)) {
          computedPointValueDisplay = ptVal.toFixed(ptVal < 1 ? 4 : 2);
        }
      }
    }
  }

  const summaryStatus: SpecificationVerificationStatus = isManualOnlyInstrument
    ? manualMissingFields.length === 0
      ? 'user_entered'
      : 'unsupported'
    : hasCustomSpecValues
      ? 'user_entered'
      : activeProfile?.verificationStatus ?? 'provider_published_unverified';

  const requiredConversionPair = selectedInstrument
    ? getRequiredConversionPair({
        profitCurrency: effectiveProfitCurrency,
        accountCurrency: input.accountCurrency,
        instrumentBaseCurrency: selectedInstrument.baseCurrency,
        instrumentQuoteCurrency: selectedInstrument.quoteCurrency,
        entryPrice: input.entryPrice,
      })
    : null;

  const accountDiffersFromProfit = Boolean(
    selectedInstrument &&
      input.accountCurrency.toUpperCase() !== effectiveProfitCurrency
  );

  const commCurrency = (
    input.tradingCosts?.commissionCurrency || input.accountCurrency
  ).toUpperCase();
  const commissionHasAmount = Boolean(
    input.tradingCosts?.commissionPerLot?.trim() &&
      Number(input.tradingCosts.commissionPerLot) > 0
  );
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
    const updated: AdvancedSpecificationOverrides = {
      selectedProfileId: nextProfileId,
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
    const nextSaved = { ...savedSpecs };
    delete nextSaved[selectedInstrument.id];
    setSavedSpecs(nextSaved);
    persistSavedSpecs(nextSaved);
    setInput((prev) => ({
      ...prev,
      specificationOverrides: {
        selectedProfileId: selectedInstrument.profiles[0]?.profileId ?? '',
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
    const nextList = getInstrumentsByCategory(nextCategory);
    const firstInst = nextList[0];
    setInput((prev) => ({
      ...prev,
      category: nextCategory,
      instrumentId: firstInst?.id ?? '',
      entryPrice: '',
      stopLossPrice: '',
      takeProfitPrice: '',
      quoteToAccountRate: null,
      crossConversionLegs: [],
      specificationOverrides: buildDefaultSpecOverrides(firstInst, savedSpecs),
    }));
    setUseCrossPath(false);
    setRateNotice(null);
    setShowRevisionHistory(false);
    markDirty();
  };

  const handleInstrumentChange = (nextInstrumentId: string) => {
    const nextInst = getInstrumentById(nextInstrumentId);
    setInput((prev) => ({
      ...prev,
      instrumentId: nextInstrumentId,
      entryPrice: '',
      stopLossPrice: '',
      takeProfitPrice: '',
      quoteToAccountRate: null,
      crossConversionLegs: [],
      specificationOverrides: buildDefaultSpecOverrides(nextInst, savedSpecs),
    }));
    setUseCrossPath(false);
    setRateNotice(null);
    setShowRevisionHistory(false);
    markDirty();
  };

  const handleAccountCurrencyChange = (nextCurrency: string) => {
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
    const key = `${target}:${fromCurrency}->${toCurrency}`;
    setRateLoadingKey(key);
    setRateNotice(null);
    try {
      const res = await fetch(
        `/api/rates?from=${encodeURIComponent(fromCurrency)}&to=${encodeURIComponent(toCurrency)}`
      );
      const data = await res.json();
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
      setRateNotice(
        'Could not reach delayed ECB rate service. Enter a manual conversion rate.'
      );
    } finally {
      setRateLoadingKey(null);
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
    setUseCrossPath(enabled);
    setRateNotice(null);
    setInput((prev) => ({
      ...prev,
      quoteToAccountRate: null,
      crossConversionLegs: [],
    }));
    markDirty();
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    const computed = calculatePositionSizing(input);
    setResult(computed);
    setLastCalcInput(input);
    setIsDirtySinceCalc(false);
  };

  const handleReset = () => {
    setInput((prev) => ({
      ...createInitialInput(savedSpecs),
      category: prev.category,
      instrumentId: prev.instrumentId,
      specificationOverrides: buildDefaultSpecOverrides(
        selectedInstrument,
        savedSpecs
      ),
    }));
    setLastCalcInput(null);
    setResult(null);
    setIsDirtySinceCalc(false);
    setUseCrossPath(false);
    setRateNotice(null);
    setShowRevisionHistory(false);
  };

  const errors = result?.issues.filter((i) => i.severity === 'error') ?? [];
  const warnings = result?.issues.filter((i) => i.severity === 'warning') ?? [];
  const out = result?.output ?? null;
  const placeholders = getPlaceholders(input.instrumentId, input.direction);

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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block">
      {/* CALCULATOR FORM */}
      <form
        onSubmit={handleCalculate}
        className="lg:col-span-6 bg-[#0F1218] border border-[#222834] rounded-xl p-6 space-y-5 print:hidden"
      >
        {/* 1 & 2. Account Balance & Account Currency */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-2">
            <label
              htmlFor="account-balance"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Account Balance
            </label>
            <input
              id="account-balance"
              type="text"
              inputMode="decimal"
              value={input.accountBalance}
              onChange={(e) => updateField('accountBalance', e.target.value)}
              placeholder="10000"
              className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="account-currency"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Account Currency
            </label>
            <select
              id="account-currency"
              value={input.accountCurrency}
              onChange={(e) => handleAccountCurrencyChange(e.target.value)}
              className="w-full h-11 px-3 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white focus:outline-none focus:border-blue-500"
            >
              {SUPPORTED_ACCOUNT_CURRENCIES.map((curr) => (
                <option key={curr} value={curr}>
                  {curr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3. Asset Category */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-1.5">
            Asset Category
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 p-1 bg-[#161B22] border border-[#262D3B] rounded-lg">
            {ASSET_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={`h-8 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                  input.category === cat.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4. Instrument Selection + Compact Specification Summary */}
        <div className="space-y-2">
          <label
            htmlFor="instrument-select"
            className="block text-xs font-medium text-slate-300"
          >
            Instrument
          </label>
          <PairSelector
            instruments={categoryInstruments}
            value={input.instrumentId}
            onChange={handleInstrumentChange}
          />

          {/* Compact Specification Summary */}
          {selectedInstrument && (
            <div className="px-3.5 py-2.5 bg-[#12161E] border border-[#222834] rounded-lg space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-slate-200 truncate">
                  {effectiveProviderName}
                  {effectiveSymbol ? (
                    <span className="ml-1.5 font-mono text-slate-400">
                      [{effectiveSymbol}]
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAdvanced(true)}
                  className="text-blue-400 hover:text-blue-300 font-medium shrink-0 cursor-pointer"
                >
                  {showAdvanced ? 'Editing in Advanced' : 'View / Customize'}
                </button>
              </div>

              {selectedInstrument.profiles.length > 1 && (
                <div>
                  <select
                    aria-label="Provider specification profile"
                    value={
                      overrides.selectedProfileId ||
                      selectedInstrument.profiles[0].profileId
                    }
                    onChange={(e) => handleProfileSelect(e.target.value)}
                    className="w-full h-8 px-2 bg-[#0B0E13] border border-[#262D3B] rounded text-[11px] text-slate-200 focus:outline-none focus:border-blue-500"
                  >
                    {selectedInstrument.profiles.map((prof) => (
                      <option key={prof.profileId} value={prof.profileId}>
                        {prof.providerName} — {prof.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {manualMissingFields.length > 0 ? (
                <div className="text-[11px] text-amber-300 space-y-1">
                  <div>
                    Required manual fields:{' '}
                    <span className="font-medium">
                      {manualMissingFields.join(', ')}
                    </span>{' '}
                    (plus Profit Currency).
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced(true)}
                    className="text-blue-400 hover:text-blue-300 underline cursor-pointer"
                  >
                    Enter specifications in Advanced Details
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-400">
                  <span>
                    Size: {effectiveContractSize}{' '}
                    {activeProfile?.contractUnit ?? 'units'}
                  </span>
                  <span>
                    Tick: {effectiveTickSize}
                    {computedTickValueDisplay
                      ? ` (${computedTickValueDisplay} ${effectiveProfitCurrency})`
                      : ''}
                  </span>
                  {effectivePipSize ? (
                    <span>Pip: {effectivePipSize}</span>
                  ) : (
                    computedPointValueDisplay && (
                      <span>
                        Pt: {computedPointValueDisplay} {effectiveProfitCurrency}
                      </span>
                    )
                  )}
                  <span>
                    Vol: {effectiveVolumeMin}–{effectiveVolumeMax} (step{' '}
                    {effectiveVolumeStep})
                  </span>
                  <span>
                    Profit: {effectiveProfitCurrency} · {effectivePricePrecision}dp
                  </span>
                  {activeProfile?.lastVerificationDate && !hasCustomSpecValues && (
                    <span>Checked: {activeProfile.lastVerificationDate}</span>
                  )}
                  <span className={specStatusBadgeClass(summaryStatus)}>
                    {specStatusText(summaryStatus)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 5. Trade Direction */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-1.5">
            Trade Direction
          </span>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#161B22] border border-[#262D3B] rounded-lg">
            <button
              type="button"
              onClick={() => updateField('direction', 'buy')}
              className={`h-9 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                input.direction === 'buy'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => updateField('direction', 'sell')}
              className={`h-9 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                input.direction === 'sell'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sell
            </button>
          </div>
        </div>

        {/* 6, 7, 8. Entry, Stop Loss, Take Profit */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="entry-price"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Entry Price
            </label>
            <input
              id="entry-price"
              type="text"
              inputMode="decimal"
              value={input.entryPrice}
              onChange={(e) => updateField('entryPrice', e.target.value)}
              placeholder={placeholders.entry}
              className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="stop-loss"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Stop Loss
            </label>
            <input
              id="stop-loss"
              type="text"
              inputMode="decimal"
              value={input.stopLossPrice}
              onChange={(e) => updateField('stopLossPrice', e.target.value)}
              placeholder={placeholders.sl}
              className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label
              htmlFor="take-profit"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              Take Profit (Optional)
            </label>
            <input
              id="take-profit"
              type="text"
              inputMode="decimal"
              value={input.takeProfitPrice ?? ''}
              onChange={(e) => updateField('takeProfitPrice', e.target.value)}
              placeholder={placeholders.tp}
              className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* 9 & 10. Risk Mode & Amount */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Risk</span>
            <div className="inline-flex p-0.5 bg-[#161B22] border border-[#262D3B] rounded-md">
              <button
                type="button"
                onClick={() => updateField('riskMode', 'percentage')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  input.riskMode === 'percentage'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Percentage (%)
              </button>
              <button
                type="button"
                onClick={() => updateField('riskMode', 'fixed')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  input.riskMode === 'fixed'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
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
                    onClick={() => updateField('riskPercent', preset)}
                    className={`h-9 text-xs font-mono font-medium rounded-md border transition-colors cursor-pointer ${
                      input.riskPercent === preset
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-[#161B22] border-[#262D3B] text-slate-300 hover:border-[#343E52]'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
              <input
                aria-label="Custom risk percentage"
                type="text"
                inputMode="decimal"
                value={input.riskPercent}
                onChange={(e) => updateField('riskPercent', e.target.value)}
                placeholder="Custom risk %"
                className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          ) : (
            <input
              aria-label="Fixed monetary risk"
              type="text"
              inputMode="decimal"
              value={input.fixedRiskAmount}
              onChange={(e) => updateField('fixedRiskAmount', e.target.value)}
              placeholder={`Risk amount in ${input.accountCurrency}`}
              className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          )}
        </div>

        {/* Currency Conversion Panel when Profit Currency != Account Currency */}
        {requiredConversionPair && (
          <div className="pt-4 border-t border-[#222834] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-300">
                <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                Conversion Needed ({requiredConversionPair.fromCurrency} →{' '}
                {requiredConversionPair.toCurrency})
              </span>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleToggleCrossPath(!useCrossPath)}
                  className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 disabled:opacity-50 cursor-pointer"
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
                      Fetch Delayed ECB Rate
                    </button>
                  )}
              </div>
            </div>

            {!useCrossPath ? (
              <>
                <p className="text-xs text-slate-400">
                  {requiredConversionPair.toCurrency === 'NGN'
                    ? `Account currency (NGN) differs from profit currency (${requiredConversionPair.fromCurrency}). Enter a verified or manual rate (labeled as user-provided) or switch to 2-leg cross conversion.`
                    : `Account currency (${requiredConversionPair.toCurrency}) differs from profit currency (${requiredConversionPair.fromCurrency}). Fetch the delayed ECB reference rate or enter a manual estimate.`}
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
                  className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />

                {input.quoteToAccountRate && (
                  <p className="text-xs text-slate-400">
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
              <div className="space-y-2.5 p-3 bg-[#12161E] border border-[#222938] rounded-lg">
                <p className="text-[11px] text-slate-400">
                  Construct {requiredConversionPair.fromCurrency} →{' '}
                  {requiredConversionPair.toCurrency} via {crossBridgeCurrency}:
                </p>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 font-mono">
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
                        className="text-blue-400 hover:text-blue-300 cursor-pointer"
                      >
                        Fetch ECB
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
                    className="w-full h-9 px-3 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 font-mono">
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
                        className="text-blue-400 hover:text-blue-300 cursor-pointer"
                      >
                        Fetch ECB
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
                    className="w-full h-9 px-3 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            {rateNotice && (
              <p className="text-xs text-slate-300">{rateNotice}</p>
            )}
          </div>
        )}

        {!requiredConversionPair &&
          accountDiffersFromProfit &&
          selectedInstrument && (
            <div className="text-xs text-slate-400">
              Account currency ({input.accountCurrency}) differs from profit currency ({effectiveProfitCurrency}). Conversion rate is derived from Entry Price (1 / Entry) when calculated.
            </div>
          )}

        {/* Collapsible Optional Advanced Details Drawer */}
        <div className="border-t border-[#222834] pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            aria-expanded={showAdvanced}
            className="w-full flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white py-1 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              Advanced Details (Specification Profile, Costs &amp; Timestamps)
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${
                showAdvanced ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showAdvanced && (
            <div className="mt-3 p-4 bg-[#12161E] border border-[#222834] rounded-lg space-y-4">
              {/* Saved Profile Selector for any multi-profile instrument */}
              {selectedInstrument && selectedInstrument.profiles.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="adv-profile-select"
                      className="text-[11px] font-medium text-slate-300"
                    >
                      Provider Specification Profile (Saved Automatically)
                    </label>
                    {hasCustomSpecValues && (
                      <button
                        type="button"
                        onClick={handleResetInstrumentSpec}
                        className="text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer"
                      >
                        Reset to profile defaults
                      </button>
                    )}
                  </div>
                  <select
                    id="adv-profile-select"
                    value={
                      overrides.selectedProfileId ||
                      selectedInstrument.profiles[0].profileId
                    }
                    onChange={(e) => handleProfileSelect(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    {selectedInstrument.profiles.map((prof) => (
                      <option key={prof.profileId} value={prof.profileId}>
                        {prof.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Contract Specification & Manual Inputs */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {isManualOnlyInstrument
                      ? 'Manual Contract Specification (Required)'
                      : 'Contract & Volume Overrides (Optional)'}
                  </span>
                  {isManualOnlyInstrument && hasCustomSpecValues && (
                    <button
                      type="button"
                      onClick={handleResetInstrumentSpec}
                      className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      Clear manual spec
                    </button>
                  )}
                </div>

                {isManualOnlyInstrument && (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Enter your trading venue’s exact Contract Size, Tick Size, Volume Increment, Minimum Volume, and Profit Currency. These values are saved automatically for {selectedInstrument?.id}.
                  </p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="adv-contract-size"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-tick-size"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-tick-value"
                      className="block text-[11px] text-slate-400 mb-1"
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
                        computedTickValueDisplay ||
                        'Auto (Size × Tick)'
                      }
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-volume-step"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-volume-min"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  {input.category === 'forex' ? (
                    <div>
                      <label
                        htmlFor="adv-pip-size"
                        className="block text-[11px] text-slate-400 mb-1"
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
                        className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="adv-point-size"
                          className="block text-[11px] text-slate-400 mb-1"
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
                          className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="adv-profit-currency"
                          className="block text-[11px] text-slate-400 mb-1"
                        >
                          Profit Currency
                        </label>
                        <select
                          id="adv-profit-currency"
                          value={effectiveProfitCurrency}
                          onChange={(e) =>
                            updateOverride('profitCurrency', e.target.value)
                          }
                          className="w-full h-9 px-2 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white focus:outline-none focus:border-blue-500"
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

              {/* Trading Costs */}
              <div className="space-y-2 pt-3 border-t border-[#1D232E]">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Trading Costs (Optional)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label
                      htmlFor="adv-spread-ticks"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-slippage-ticks"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-commission"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="adv-comm-currency"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white focus:outline-none focus:border-blue-500"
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
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    Spread Accounting Mode
                  </label>
                  <select
                    id="adv-spread-mode"
                    value={input.tradingCosts?.spreadMode ?? 'additive_cost'}
                    onChange={(e) =>
                      updateTradingCost('spreadMode', e.target.value)
                    }
                    className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs text-white focus:outline-none focus:border-blue-500"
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
                      <span className="text-blue-300">
                        Commission rate ({commCurrency} → {input.accountCurrency})
                      </span>
                      {commCurrency !== 'NGN' &&
                        input.accountCurrency !== 'NGN' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleFetchEcbRate(
                                commCurrency,
                                input.accountCurrency,
                                'commission'
                              )
                            }
                            className="text-blue-400 hover:text-blue-300 cursor-pointer"
                          >
                            Fetch ECB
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}
              </div>

              {/* Price Source & Timestamp Freshness */}
              <div className="space-y-2 pt-3 border-t border-[#1D232E]">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Market Price Provenance
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="adv-price-mode"
                      className="block text-[11px] text-slate-400 mb-1"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs text-white focus:outline-none focus:border-blue-500"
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
                        className="text-[11px] text-slate-400"
                      >
                        Price Timestamp (UTC ISO)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          updateField('priceTimestamp', new Date().toISOString())
                        }
                        className="text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer"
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
                      className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Specification Source, Version & Revision Audit */}
              {activeProfile && (
                <div className="pt-3 border-t border-[#1D232E] space-y-1.5 text-[11px] text-slate-400">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold uppercase tracking-wide">
                      Specification Source &amp; Version
                    </span>
                    {activeProfile.previousVersions &&
                      activeProfile.previousVersions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowRevisionHistory((v) => !v)}
                          className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 cursor-pointer"
                        >
                          <History className="h-3 w-3" aria-hidden="true" />
                          {showRevisionHistory ? 'Hide history' : 'Revisions'}
                        </button>
                      )}
                  </div>
                  <div>
                    Provider: <span className="text-slate-200">{activeProfile.providerName}</span>{' '}
                    · Symbol: <span className="font-mono text-slate-200">{activeProfile.instrumentSymbol}</span>{' '}
                    · Precision: <span className="font-mono">{activeProfile.pricePrecision} dp</span>
                  </div>
                  <div>
                    Source: {activeProfile.authoritativeSource} (
                    {activeProfile.sourceReference})
                  </div>
                  <div>
                    Source URL:{' '}
                    {activeProfile.sourceUrl &&
                    activeProfile.sourceUrl.startsWith('https://') ? (
                      <a
                        href={activeProfile.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-400 hover:text-blue-300 underline break-all"
                      >
                        {activeProfile.sourceUrl}
                      </a>
                    ) : (
                      <span>
                        Venue-dependent (no single centralized URL; verify on your broker)
                      </span>
                    )}
                  </div>
                  <div className="font-mono">
                    Version: {activeProfile.version} · Checked{' '}
                    {activeProfile.lastVerificationDate} · Status:{' '}
                    <span
                      className={specStatusBadgeClass(
                        hasCustomSpecValues
                          ? 'user_entered'
                          : activeProfile.verificationStatus
                      )}
                    >
                      {specStatusText(
                        hasCustomSpecValues
                          ? 'user_entered'
                          : activeProfile.verificationStatus
                      )}
                    </span>
                  </div>
                  {showRevisionHistory &&
                    activeProfile.previousVersions?.map((rev) => (
                      <div
                        key={rev.version}
                        className="mt-1 p-2 bg-[#0B0E13] border border-[#1E2532] rounded text-[11px]"
                      >
                        <div className="font-mono text-slate-300">
                          {rev.version} ({rev.updatedAt})
                        </div>
                        <div>{rev.summary}</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 11 & 12. Calculate & Reset Buttons */}
        <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="submit"
            className="sm:col-span-2 h-11 px-5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Calculate Lot Size
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="h-11 px-4 bg-[#161B22] hover:bg-[#1E2430] border border-[#262D3B] text-slate-200 text-sm font-medium rounded-lg transition-colors cursor-pointer"
          >
            Reset
          </button>
        </div>
      </form>

      {/* RESULTS PANEL */}
      <section
        aria-label="Position sizing calculation results"
        className="lg:col-span-6 bg-[#0F1218] border border-[#222834] rounded-xl p-6 space-y-5 print:border-0 print:bg-white print:p-0 print:col-span-12"
      >
        {!result ? (
          <div className="py-16 text-center space-y-2 print:hidden">
            <p className="text-base font-semibold text-white">
              Ready to Calculate
            </p>
            <p className="text-sm text-slate-400 max-w-sm mx-auto">
              Select your asset category and instrument, enter balance, entry, stop-loss, and risk budget, then click Calculate Lot Size.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-5 print:hidden">
              {isDirtySinceCalc && (
                <div className="px-3.5 py-2.5 bg-blue-950/30 border border-blue-800/60 rounded-lg text-xs text-blue-200">
                  Inputs changed. Click Calculate Lot Size to update results.
                </div>
              )}

              {/* Blocking Errors */}
              {errors.length > 0 && (
                <div className="space-y-2.5">
                  {errors.map((err, idx) => (
                    <div
                      key={`${err.code}-${idx}`}
                      className="p-3.5 bg-rose-950/25 border border-rose-900/60 rounded-lg flex items-start gap-2.5"
                    >
                      <XCircle
                        className="h-4 w-4 text-rose-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="text-xs text-rose-100 leading-relaxed">
                        {err.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Primary Result Output */}
              {result.canCalculate && out && (
                <div className="space-y-5">
                  <div className="pb-5 border-b border-[#222834]">
                    <div className="text-xs font-medium text-slate-400">
                      Calculated Position Size
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <span className="text-4xl font-bold font-mono text-white tracking-tight">
                        {out.recommendedLots}
                      </span>
                      <span className="text-sm font-medium text-blue-400">
                        {input.category === 'forex' ? 'lots' : 'lots / contracts'}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs font-mono text-slate-400">
                      {out.positionUnits} {out.positionUnitLabel} · Unrounded:{' '}
                      {out.rawUnroundedLots} · Step: {out.resolvedSpec.volumeStep}
                    </div>
                  </div>

                  {/* Key Metrics Grid */}
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-400">
                        Actual Risk (Rounded)
                      </dt>
                      <dd className="mt-1 font-mono text-base font-semibold text-white">
                        {out.actualMonetaryRisk} {input.accountCurrency}
                      </dd>
                      <dd className="text-[11px] font-mono text-slate-400">
                        Budget: {out.plannedMonetaryRisk} {input.accountCurrency}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs text-slate-400">
                        Actual Risk Percentage
                      </dt>
                      <dd className="mt-1 font-mono text-base font-semibold text-white">
                        {out.actualRiskPercent}%
                      </dd>
                      <dd className="text-[11px] font-mono text-slate-400">
                        Planned: {out.plannedRiskPercent}%
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs text-slate-400">
                        Stop-Loss Distance
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold text-white">
                        {out.stopLossDistanceFormatted}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs text-slate-400">
                        Take-Profit Distance
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold text-white">
                        {out.takeProfitDistanceFormatted ?? '—'}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs text-slate-400">
                        Risk-to-Reward Ratio
                      </dt>
                      <dd className="mt-1 font-mono text-base font-semibold text-blue-400">
                        {out.riskRewardRatio !== null
                          ? `1 : ${out.riskRewardRatio}`
                          : '—'}
                      </dd>
                      {out.netRiskRewardRatio &&
                        out.costs.totalTransactionCostAccount !== '0.00' && (
                          <dd className="text-[11px] font-mono text-slate-400">
                            Net: 1 : {out.netRiskRewardRatio}
                          </dd>
                        )}
                    </div>

                    <div>
                      <dt className="text-xs text-slate-400">
                        {out.distances.pipValuePerLotAccount
                          ? 'Pip & Tick Value (1.00)'
                          : out.distances.pointValuePerLotAccount
                            ? 'Point & Tick Value (1.00)'
                            : 'Tick Value (1.00)'}
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold text-white">
                        {out.distances.pipValuePerLotAccount
                          ? `${out.distances.pipValuePerLotAccount} ${input.accountCurrency}/pip`
                          : out.distances.pointValuePerLotAccount
                            ? `${out.distances.pointValuePerLotAccount} ${input.accountCurrency}/pt`
                            : `${out.distances.tickValuePerLotAccount} ${input.accountCurrency}/tick`}
                      </dd>
                      <dd className="text-[11px] font-mono text-slate-400">
                        Tick ({out.resolvedSpec.tickSize}):{' '}
                        {out.distances.tickValuePerLotAccount}{' '}
                        {input.accountCurrency}
                      </dd>
                    </div>
                  </dl>

                  {/* Risk vs Cost Breakdown */}
                  <div className="p-3.5 bg-[#0B0E13] border border-[#1E2532] rounded-lg space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        Stop-Loss Price Loss (before costs)
                      </span>
                      <span className="font-mono text-slate-200">
                        {out.estimatedLossAtStopLoss} {input.accountCurrency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        Estimated Transaction Costs
                      </span>
                      <span className="font-mono text-slate-200">
                        {out.costs.totalTransactionCostAccount}{' '}
                        {input.accountCurrency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-[#1D232E]">
                      <span className="text-slate-200 font-medium">
                        Estimated Net Risk (SL + Costs)
                      </span>
                      <span className="font-mono font-semibold text-white">
                        {out.estimatedNetRiskAfterCosts} {input.accountCurrency}
                      </span>
                    </div>
                    {out.estimatedProfitAtTakeProfit && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-slate-400">
                          Estimated Profit at Take-Profit
                        </span>
                        <span className="font-mono font-semibold text-emerald-400">
                          +{out.estimatedProfitAtTakeProfit}{' '}
                          {input.accountCurrency}
                          {out.estimatedNetProfitAtTakeProfit &&
                          out.costs.totalTransactionCostAccount !== '0.00'
                            ? ` (Net +${out.estimatedNetProfitAtTakeProfit})`
                            : ''}
                        </span>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 pt-1">
                      {out.costs.costStatusSummary}
                    </div>
                  </div>

                  {/* Calculation Transparency & Provenance Table */}
                  <div className="pt-4 border-t border-[#222834] space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-200">
                      Active Specification &amp; Conversion Summary
                    </h3>
                    <div className="divide-y divide-[#1C222D] text-xs">
                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-400">Provider / Symbol</span>
                        <div className="text-right">
                          <span className="text-slate-100">
                            {out.resolvedSpec.providerName}
                          </span>
                          <span className="mx-1.5 text-slate-600">·</span>
                          <span className="font-mono text-slate-300">
                            {out.resolvedSpec.instrumentSymbol}
                          </span>
                        </div>
                      </div>

                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-400">Contract Size</span>
                        <div className="text-right">
                          <span className="font-mono text-slate-100">
                            {out.resolvedSpec.contractSize}{' '}
                            {out.resolvedSpec.contractUnit}
                          </span>
                          <span className="mx-1.5 text-slate-600">·</span>
                          <span
                            className={`font-medium ${specStatusBadgeClass(
                              out.resolvedSpec.verificationStatus
                            )}`}
                          >
                            {specStatusText(out.resolvedSpec.verificationStatus)}
                          </span>
                        </div>
                      </div>

                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-400">
                          Tick / Volume Rules
                        </span>
                        <div className="text-right font-mono text-slate-100">
                          Tick {out.resolvedSpec.tickSize} · Min{' '}
                          {out.resolvedSpec.volumeMin} · Max{' '}
                          {out.resolvedSpec.volumeMax} · Step{' '}
                          {out.resolvedSpec.volumeStep}
                        </div>
                      </div>

                      <div className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-400">
                          Profit / Precision / Checked
                        </span>
                        <div className="text-right font-mono text-slate-300">
                          {out.resolvedSpec.profitCurrency} ·{' '}
                          {out.resolvedSpec.pricePrecision}dp ·{' '}
                          {out.resolvedSpec.lastVerificationDate}
                        </div>
                      </div>

                      <div className="py-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">
                            Conversion Rate
                          </span>
                          <div className="text-right font-mono text-slate-100">
                            1 {out.conversionRateUsed.fromCurrency} ={' '}
                            {Number(out.conversionRateUsed.rate).toPrecision(6)}{' '}
                            {out.conversionRateUsed.toCurrency}
                            {out.conversionRateUsed.path && (
                              <span className="text-blue-300 ml-1.5">
                                ({out.conversionRateUsed.path.join(' → ')})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap justify-between gap-1">
                          <span>{out.conversionRateUsed.provider}</span>
                          <span className="font-mono">
                            {out.conversionRateUsed.timestamp
                              .slice(0, 19)
                              .replace('T', ' ')}{' '}
                            UTC
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Accuracy & Conversion Warnings (Only surfaced when applicable) */}
              {warnings.length > 0 && (
                <div className="pt-3 border-t border-[#222834] space-y-2">
                  {warnings.map((warn, idx) => (
                    <div
                      key={`${warn.code}-${idx}`}
                      className="flex items-start gap-2 text-xs text-amber-300/90"
                    >
                      <AlertTriangle
                        className="h-3.5 w-3.5 text-amber-400 shrink-0 mt-0.5"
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
