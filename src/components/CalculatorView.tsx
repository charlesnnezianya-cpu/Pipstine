import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  AccountTypeId,
  CalculationInput,
  CalculationResult,
  InstrumentSpecification,
  PlatformId,
  PriceSourceMode,
  TradeDirection,
} from '../domain/types.ts';
import { getRequiredConversionPairs } from '../engine/currency.ts';
import {
  EXNESS_ACCOUNT_TYPES,
  EXNESS_BROKER,
  PLATFORMS,
} from '../registry/exnessSpecs.ts';
import { getInstrumentById, INSTRUMENT_REGISTRY } from '../registry/instruments.ts';
import { MANUAL_TEST_PRICE_PRESETS } from '../registry/testPricePresets.ts';
import { ProvenanceLabel, SpecStatusLabel } from './StatusText.tsx';

interface CalculatorViewProps {
  input: CalculationInput;
  onChange: (next: CalculationInput) => void;
  onReset: () => void;
  specs: InstrumentSpecification[];
  result: CalculationResult;
}

const RISK_PRESETS = ['0.5', '1', '1.5', '2', '3'];
const LEVERAGE_PRESETS = [50, 100, 200, 400, 500, 1000, 2000];

export function CalculatorView({
  input,
  onChange,
  onReset,
  specs,
  result,
}: CalculatorViewProps) {
  const [rateFetchLoading, setRateFetchLoading] = useState(false);
  const [rateFetchMessage, setRateFetchMessage] = useState<string | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(true);

  const accountProfile = EXNESS_ACCOUNT_TYPES[input.accountTypeId];
  const instrument = getInstrumentById(input.instrumentId);
  const activeSpec = specs.find(
    (s) =>
      s.brokerId === input.brokerId &&
      s.accountTypeId === input.accountTypeId &&
      s.instrumentId === input.instrumentId
  );

  const requiredPairs = instrument
    ? getRequiredConversionPairs({
        quoteCurrency: instrument.quoteCurrency,
        commissionCurrency: activeSpec?.commissionRule.currency ?? 'USD',
        accountCurrency: input.accountCurrency,
        instrumentBaseCurrency: instrument.baseCurrency,
        entryPrice: input.entryPrice,
      })
    : [];

  const updateField = <K extends keyof CalculationInput>(
    key: K,
    value: CalculationInput[K]
  ) => {
    onChange({ ...input, [key]: value });
  };

  const handleAccountTypeChange = (nextAccountTypeId: AccountTypeId) => {
    const nextProfile = EXNESS_ACCOUNT_TYPES[nextAccountTypeId];
    const nextPlatform = nextProfile.supportedPlatforms.includes(input.platformId)
      ? input.platformId
      : nextProfile.supportedPlatforms[0];
    const nextCurrency = nextProfile.supportedAccountCurrencies.includes(
      input.accountCurrency
    )
      ? input.accountCurrency
      : nextProfile.defaultAccountCurrency;
    const nextSpec = specs.find(
      (s) =>
        s.brokerId === input.brokerId &&
        s.accountTypeId === nextAccountTypeId &&
        s.instrumentId === input.instrumentId
    );
    const nextBalance =
      nextProfile.isCentAccount && !accountProfile.isCentAccount
        ? '10000'
        : !nextProfile.isCentAccount && accountProfile.isCentAccount
          ? '10000'
          : input.accountBalance;

    onChange({
      ...input,
      accountTypeId: nextAccountTypeId,
      platformId: nextPlatform,
      accountCurrency: nextCurrency,
      accountBalance: nextBalance,
      spreadTicks: nextSpec?.defaultSpreadTicks ?? input.spreadTicks,
      quoteToAccountRate: null,
      commissionToAccountRate: null,
    });
  };

  const handleInstrumentChange = (nextInstrumentId: string) => {
    const nextSpec = specs.find(
      (s) =>
        s.brokerId === input.brokerId &&
        s.accountTypeId === input.accountTypeId &&
        s.instrumentId === nextInstrumentId
    );
    const preset = MANUAL_TEST_PRICE_PRESETS[nextInstrumentId];

    onChange({
      ...input,
      instrumentId: nextInstrumentId,
      entryPrice: preset
        ? input.direction === 'long'
          ? preset.entryLong
          : preset.entryShort
        : input.entryPrice,
      stopLossPrice: preset
        ? input.direction === 'long'
          ? preset.slLong
          : preset.slShort
        : input.stopLossPrice,
      takeProfitPrice: preset
        ? input.direction === 'long'
          ? preset.tpLong
          : preset.tpShort
        : '',
      priceSourceMode: 'manual',
      spreadTicks: nextSpec?.defaultSpreadTicks ?? '0',
      quoteToAccountRate: null,
      commissionToAccountRate: null,
    });
    setRateFetchMessage(null);
  };

  const handleDirectionChange = (nextDir: TradeDirection) => {
    const preset = MANUAL_TEST_PRICE_PRESETS[input.instrumentId];
    // If prices currently match the opposite preset, flip cleanly; otherwise keep user prices
    if (
      preset &&
      ((nextDir === 'short' &&
        input.entryPrice === preset.entryLong &&
        input.stopLossPrice === preset.slLong) ||
        (nextDir === 'long' &&
          input.entryPrice === preset.entryShort &&
          input.stopLossPrice === preset.slShort))
    ) {
      onChange({
        ...input,
        direction: nextDir,
        entryPrice: nextDir === 'long' ? preset.entryLong : preset.entryShort,
        stopLossPrice: nextDir === 'long' ? preset.slLong : preset.slShort,
        takeProfitPrice: nextDir === 'long' ? preset.tpLong : preset.tpShort,
      });
    } else {
      updateField('direction', nextDir);
    }
  };

  const handleLoadManualTestPrices = () => {
    const preset = MANUAL_TEST_PRICE_PRESETS[input.instrumentId];
    if (!preset) return;
    onChange({
      ...input,
      entryPrice:
        input.direction === 'long' ? preset.entryLong : preset.entryShort,
      stopLossPrice:
        input.direction === 'long' ? preset.slLong : preset.slShort,
      takeProfitPrice:
        input.direction === 'long' ? preset.tpLong : preset.tpShort,
      priceSourceMode: 'manual',
    });
  };

  const handleFetchDelayedRate = async (
    fromCurrency: string,
    toCurrency: string,
    purpose: 'quote' | 'commission'
  ) => {
    setRateFetchLoading(true);
    setRateFetchMessage(null);
    try {
      const res = await fetch(
        `/api/rates?from=${encodeURIComponent(fromCurrency)}&to=${encodeURIComponent(toCurrency)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setRateFetchMessage(
          data.error || `Rate lookup unavailable for ${fromCurrency} → ${toCurrency}.`
        );
        return;
      }
      if (purpose === 'quote') {
        updateField('quoteToAccountRate', data.rate);
      } else {
        updateField('commissionToAccountRate', data.rate);
      }
      setRateFetchMessage(
        `Loaded ${fromCurrency} → ${toCurrency} = ${data.rate.rate} (${data.rate.provider}).`
      );
    } catch {
      setRateFetchMessage('Network error while querying delayed FX feed.');
    } finally {
      setRateFetchLoading(false);
    }
  };

  const handleManualRateEdit = (
    fromCurrency: string,
    toCurrency: string,
    rawRate: string,
    purpose: 'quote' | 'commission'
  ) => {
    const record =
      rawRate.trim() === ''
        ? null
        : {
            fromCurrency,
            toCurrency,
            rate: rawRate,
            provider: 'Manual operator rate',
            sourceMode: 'manual' as const,
            timestamp: new Date().toISOString(),
          };
    if (purpose === 'quote') {
      updateField('quoteToAccountRate', record);
    } else {
      updateField('commissionToAccountRate', record);
    }
  };

  const blockingErrors = result.issues.filter((i) => i.severity === 'error');
  const warnings = result.issues.filter((i) => i.severity === 'warning');
  const out = result.output;

  const groupedInstruments = {
    forex: INSTRUMENT_REGISTRY.filter((i) => i.assetClass === 'forex'),
    metals: INSTRUMENT_REGISTRY.filter((i) => i.assetClass === 'metals'),
    indices: INSTRUMENT_REGISTRY.filter((i) => i.assetClass === 'indices'),
    commodities: INSTRUMENT_REGISTRY.filter((i) => i.assetClass === 'commodities'),
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* LEFT PANEL: TRADE & RISK INPUTS */}
      <section
        aria-label="Position sizing parameters"
        className="lg:col-span-5 bg-[#0C1220] border border-slate-800/90 rounded-lg"
      >
        {/* Header bar */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800/80">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Position Parameters
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              All inputs editable · Strict decimal engine
            </p>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#131B2E] hover:bg-slate-800 border border-slate-700/70 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Defaults
          </button>
        </div>

        {/* Section 1: Broker, Account, Platform, Instrument */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="broker-select"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Broker
              </label>
              <select
                id="broker-select"
                value={input.brokerId}
                onChange={(e) => updateField('brokerId', e.target.value)}
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value={EXNESS_BROKER.id}>{EXNESS_BROKER.name}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="account-type-select"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Account Profile
              </label>
              <select
                id="account-type-select"
                value={input.accountTypeId}
                onChange={(e) =>
                  handleAccountTypeChange(e.target.value as AccountTypeId)
                }
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {Object.values(EXNESS_ACCOUNT_TYPES).map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="platform-select"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Trading Platform
              </label>
              <select
                id="platform-select"
                value={input.platformId}
                onChange={(e) =>
                  updateField('platformId', e.target.value as PlatformId)
                }
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {accountProfile.supportedPlatforms.map((pid) => (
                  <option key={pid} value={pid}>
                    {PLATFORMS[pid].name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="instrument-select"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Instrument
              </label>
              <select
                id="instrument-select"
                value={input.instrumentId}
                onChange={(e) => handleInstrumentChange(e.target.value)}
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <optgroup label="Forex">
                  {groupedInstruments.forex.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.id} — {inst.displayName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Metals">
                  {groupedInstruments.metals.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.id} — {inst.displayName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Indices">
                  {groupedInstruments.indices.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.id} — {inst.displayName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Energy & Commodities">
                  {groupedInstruments.commodities.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.id} — {inst.displayName}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          {/* Unboxed spec provenance summary line */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              <SpecStatusLabel status={activeSpec?.status ?? 'missing'} />
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                {activeSpec?.platformSymbols[input.platformId] ?? 'No symbol'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Contract: {activeSpec?.contractSize ?? 'Unavailable'}
              </span>
            </div>
            <span className="font-mono text-slate-500">
              {activeSpec?.version ?? 'Unregistered'}
            </span>
          </div>
        </div>

        {/* Section 2: Direction, Balance, Currency, Leverage */}
        <div className="p-5 border-t border-slate-800/80 space-y-4">
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-1.5">
              Trade Direction
            </span>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#080D18] border border-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => handleDirectionChange('long')}
                className={`h-9 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  input.direction === 'long'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Buy / Long
              </button>
              <button
                type="button"
                onClick={() => handleDirectionChange('short')}
                className={`h-9 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  input.direction === 'short'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Sell / Short
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="account-currency"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Currency
              </label>
              <select
                id="account-currency"
                value={input.accountCurrency}
                onChange={(e) =>
                  onChange({
                    ...input,
                    accountCurrency: e.target.value,
                    quoteToAccountRate: null,
                    commissionToAccountRate: null,
                  })
                }
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {accountProfile.supportedAccountCurrencies.map((curr) => (
                  <option key={curr} value={curr}>
                    {curr}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-1">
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
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-1">
              <label
                htmlFor="account-leverage"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Account Leverage
              </label>
              <select
                id="account-leverage"
                value={input.accountLeverage}
                onChange={(e) =>
                  updateField('accountLeverage', Number(e.target.value))
                }
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {LEVERAGE_PRESETS.map((lev) => (
                  <option key={lev} value={lev}>
                    1:{lev}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {accountProfile.isCentAccount && (
            <p className="text-xs text-slate-400">
              Standard Cent mode: 1.00 cent lot = 1,000 base FX units. 100 USC = 1.00 USD.
            </p>
          )}
        </div>

        {/* Section 3: Risk Budget */}
        <div className="p-5 border-t border-slate-800/80 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              Risk Allocation Mode
            </span>
            <div className="inline-flex p-0.5 bg-[#080D18] border border-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => updateField('riskMode', 'percentage')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  input.riskMode === 'percentage'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Percentage (%)
              </button>
              <button
                type="button"
                onClick={() => updateField('riskMode', 'fixed')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  input.riskMode === 'fixed'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Fixed ({input.accountCurrency})
              </button>
            </div>
          </div>

          {input.riskMode === 'percentage' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-5 gap-1.5">
                {RISK_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateField('riskPercent', preset)}
                    className={`h-9 text-xs font-mono font-medium rounded border transition-colors whitespace-nowrap ${
                      input.riskPercent === preset
                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                        : 'bg-[#080D18] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
              </div>
              <div>
                <label
                  htmlFor="risk-percent-input"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Custom Risk Percentage (%)
                </label>
                <input
                  id="risk-percent-input"
                  type="text"
                  inputMode="decimal"
                  value={input.riskPercent}
                  onChange={(e) => updateField('riskPercent', e.target.value)}
                  className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="fixed-risk-input"
                className="block text-xs text-slate-400 mb-1"
              >
                Fixed Monetary Risk ({input.accountCurrency})
              </label>
              <input
                id="fixed-risk-input"
                type="text"
                inputMode="decimal"
                value={input.fixedRiskAmount}
                onChange={(e) => updateField('fixedRiskAmount', e.target.value)}
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}
        </div>

        {/* Section 4: Entry, Stop Loss, Take Profit */}
        <div className="p-5 border-t border-slate-800/80 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              Price Levels ({input.priceSourceMode === 'manual' ? 'Manual price mode' : input.priceSourceMode})
            </span>
            <button
              type="button"
              onClick={handleLoadManualTestPrices}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap"
            >
              Load Test Reference Prices
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="entry-price"
                className="block text-xs text-slate-400 mb-1"
              >
                Entry Price
              </label>
              <input
                id="entry-price"
                type="text"
                inputMode="decimal"
                value={input.entryPrice}
                onChange={(e) => updateField('entryPrice', e.target.value)}
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="sl-price"
                className="block text-xs text-slate-400 mb-1"
              >
                Stop Loss
              </label>
              <input
                id="sl-price"
                type="text"
                inputMode="decimal"
                value={input.stopLossPrice}
                onChange={(e) => updateField('stopLossPrice', e.target.value)}
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="tp-price"
                className="block text-xs text-slate-400 mb-1"
              >
                Take Profit (Opt.)
              </label>
              <input
                id="tp-price"
                type="text"
                inputMode="decimal"
                value={input.takeProfitPrice ?? ''}
                onChange={(e) => updateField('takeProfitPrice', e.target.value)}
                placeholder="Optional"
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>Price Feed Source Label:</span>
            <select
              aria-label="Price source label"
              value={input.priceSourceMode}
              onChange={(e) =>
                updateField('priceSourceMode', e.target.value as PriceSourceMode)
              }
              className="bg-[#080D18] border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="manual">Manual Price</option>
              <option value="delayed">Delayed Quote</option>
              <option value="live">Live Terminal Quote</option>
            </select>
          </div>
        </div>

        {/* Section 5: Trading Costs */}
        <div className="p-5 border-t border-slate-800/80 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">
              Trading Cost Assumptions
            </span>
            {activeSpec?.defaultSpreadTicks && (
              <button
                type="button"
                onClick={() =>
                  updateField('spreadTicks', activeSpec.defaultSpreadTicks ?? '0')
                }
                className="text-xs text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Use Spec Spread ({activeSpec.defaultSpreadTicks} ticks)
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="spread-ticks"
                className="block text-xs text-slate-400 mb-1"
              >
                Spread (Ticks)
              </label>
              <input
                id="spread-ticks"
                type="text"
                inputMode="decimal"
                value={input.spreadTicks}
                onChange={(e) => updateField('spreadTicks', e.target.value)}
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="slippage-ticks"
                className="block text-xs text-slate-400 mb-1"
              >
                Slippage (Ticks)
              </label>
              <input
                id="slippage-ticks"
                type="text"
                inputMode="decimal"
                value={input.slippageTicks}
                onChange={(e) => updateField('slippageTicks', e.target.value)}
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="commission-override"
                className="block text-xs text-slate-400 mb-1"
              >
                Comm. ({input.accountCurrency}/Lot)
              </label>
              <input
                id="commission-override"
                type="text"
                inputMode="decimal"
                value={input.commissionOverridePerLot ?? ''}
                onChange={(e) =>
                  updateField('commissionOverridePerLot', e.target.value)
                }
                placeholder={
                  activeSpec?.commissionRule.mode === 'none'
                    ? '0 (Spec)'
                    : 'Spec rule'
                }
                className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="spread-mode"
              className="block text-xs text-slate-400 mb-1"
            >
              Spread Accounting Rule (Anti-Double-Counting)
            </label>
            <select
              id="spread-mode"
              value={input.spreadApplicationMode}
              onChange={(e) =>
                updateField(
                  'spreadApplicationMode',
                  e.target.value as CalculationInput['spreadApplicationMode']
                )
              }
              className="w-full h-9 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="additive_cost">
                Add spread cost to risk budget (chart/mid prices entered)
              </option>
              <option value="included_in_entry_sl">
                Already included in Entry/SL quotes (informational only)
              </option>
            </select>
          </div>
        </div>

        {/* Section 6: Dynamic Currency Conversion Panel (when non-identity conversion is needed) */}
        {requiredPairs.length > 0 && (
          <div className="p-5 border-t border-slate-800/80 space-y-3 bg-[#0A101D]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-300">
                <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                Currency Conversion Required
              </div>
              <span className="text-xs text-slate-400">
                Never fabricated automatically
              </span>
            </div>

            {requiredPairs.map((pair) => {
              const currentRecord =
                pair.purpose === 'quote'
                  ? input.quoteToAccountRate
                  : input.commissionToAccountRate;

              return (
                <div
                  key={`${pair.fromCurrency}-${pair.toCurrency}-${pair.purpose}`}
                  className="space-y-2 pt-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`rate-${pair.purpose}`}
                      className="text-xs font-medium text-slate-200 font-mono"
                    >
                      1 {pair.fromCurrency} = ? {pair.toCurrency} ({pair.purpose})
                    </label>
                    <button
                      type="button"
                      disabled={rateFetchLoading}
                      onClick={() =>
                        handleFetchDelayedRate(
                          pair.fromCurrency,
                          pair.toCurrency,
                          pair.purpose
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-300 hover:text-white bg-blue-600/15 hover:bg-blue-600/30 border border-blue-500/30 rounded transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${rateFetchLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      Fetch ECB Delayed Rate
                    </button>
                  </div>

                  <input
                    id={`rate-${pair.purpose}`}
                    type="text"
                    inputMode="decimal"
                    value={currentRecord?.rate ?? ''}
                    onChange={(e) =>
                      handleManualRateEdit(
                        pair.fromCurrency,
                        pair.toCurrency,
                        e.target.value,
                        pair.purpose
                      )
                    }
                    placeholder={`Enter manual ${pair.fromCurrency}/${pair.toCurrency} rate`}
                    className="w-full h-10 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                  />

                  {currentRecord && (
                    <p className="text-xs text-slate-400">
                      Source: {currentRecord.provider} ·{' '}
                      <span className="font-mono">
                        {currentRecord.timestamp.slice(0, 19).replace('T', ' ')} UTC
                      </span>
                    </p>
                  )}
                </div>
              );
            })}

            {rateFetchMessage && (
              <p className="text-xs text-slate-300 pt-1">{rateFetchMessage}</p>
            )}
          </div>
        )}
      </section>

      {/* RIGHT PANEL: VALIDATION, RESULTS & MATHEMATICAL BREAKDOWN */}
      <section
        aria-label="Calculation output and risk analysis"
        className="lg:col-span-7 space-y-6"
      >
        {/* Validation & Consistency Alerts */}
        {(blockingErrors.length > 0 || warnings.length > 0) && (
          <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg divide-y divide-slate-800/80">
            {blockingErrors.map((err, idx) => (
              <div
                key={`${err.code}-${idx}`}
                className="p-4 flex items-start gap-3 bg-rose-950/20"
              >
                <XCircle
                  className="h-4 w-4 text-rose-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-rose-300">
                      Blocking Validation Error
                    </span>
                    <span className="text-xs font-mono text-rose-400/80">
                      {err.code}
                    </span>
                  </div>
                  <p className="text-sm text-slate-100">{err.message}</p>
                  <p className="text-xs text-slate-300">
                    Required action: {err.resolution}
                  </p>
                </div>
              </div>
            ))}

            {warnings.map((warn, idx) => (
              <div
                key={`${warn.code}-${idx}`}
                className="px-4 py-3 flex items-start gap-3"
              >
                <AlertTriangle
                  className="h-4 w-4 text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-amber-300">
                      {warn.message}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{warn.resolution}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Blocked Empty State (No fabricated sample numbers) */}
        {!result.canCalculate || !out ? (
          <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg p-8 text-center space-y-3">
            <ShieldAlert
              className="h-8 w-8 text-rose-400 mx-auto"
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-slate-100">
              Calculation Prevented — Unverified or Incomplete Parameters
            </h3>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">
              Pipstine refuses to substitute guessed specifications, unverified exchange rates, or invalid stop-loss distances. Resolve the blocking error(s) above to compute position sizing.
            </p>
          </div>
        ) : (
          <>
            {/* Primary Metrics Summary */}
            <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg">
              <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Position Sizing & Risk Summary
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {EXNESS_BROKER.name} · {accountProfile.name} ·{' '}
                    {PLATFORMS[input.platformId].shortName} ·{' '}
                    {result.specificationSnapshot.platformSymbol ?? input.instrumentId} ·{' '}
                    {input.direction === 'long' ? 'Buy / Long' : 'Sell / Short'}
                  </p>
                </div>
                <SpecStatusLabel status={result.specificationSnapshot.status} />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80">
                <div className="p-5">
                  <div className="text-xs text-slate-400">Recommended Lots</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono text-white tabular-nums">
                    {out.recommendedLots}
                  </div>
                  <div className="mt-1 text-xs font-mono text-slate-400">
                    {out.positionUnits} {instrument?.baseCurrency ?? 'units'}
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-xs text-slate-400">Est. Loss at SL</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono text-slate-100 tabular-nums">
                    {out.finalEstimatedLossAtSlAccount}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      {input.accountCurrency}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-slate-400">
                    {out.actualRiskPercent}% of balance
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-xs text-slate-400">Estimated Margin</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono text-slate-100 tabular-nums">
                    {out.estimatedMarginAccount}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      {input.accountCurrency}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-mono text-slate-400">
                    1:{out.effectiveLeverage} effective
                  </div>
                </div>

                <div className="p-5">
                  <div className="text-xs text-slate-400">Risk : Reward</div>
                  <div className="mt-1.5 text-2xl font-semibold font-mono text-blue-400 tabular-nums">
                    {out.grossRiskRewardRatio ? `1 : ${out.grossRiskRewardRatio}` : '—'}
                  </div>
                  <div className="mt-1 text-xs font-mono text-slate-400">
                    {out.netRiskRewardRatio
                      ? `Net 1 : ${out.netRiskRewardRatio}`
                      : 'Add TP for R:R'}
                  </div>
                </div>
              </div>
            </div>

            {/* Detailed Analysis & Provenance Table */}
            <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">
                  Full Position Analysis & Data Provenance
                </h3>
                <span className="text-xs text-slate-400">
                  Rounded strictly downward to {activeSpec?.volumeStep} step
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800/80 text-xs text-slate-400 bg-[#090E1A]">
                      <th className="py-2.5 px-5 font-medium">Metric</th>
                      <th className="py-2.5 px-4 font-medium text-right">Value</th>
                      <th className="py-2.5 px-4 font-medium">Provenance</th>
                      <th className="py-2.5 px-5 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-sm">
                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">Unrounded Position Size</td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.rawUnroundedLots} lots
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="calculated" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                        Delta floored: -{out.roundingDeltaLots} lots
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Requested Risk Budget
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.riskBudgetAccount} {input.accountCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="user_assumption" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                        {out.requestedRiskPercent}% of {input.accountBalance} {input.accountCurrency}
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Stop-Loss Distance
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.pipDistance !== null
                          ? `${out.pipDistance} pips`
                          : `${out.pointDistance} pts`}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="calculated" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                        Δ {out.priceDistance} · {out.tickDistance} ticks
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        {out.pipValuePerLotAccount !== null
                          ? 'Pip Value (1.00 Lot / Position)'
                          : 'Tick Value (1.00 Lot / Position)'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.pipValuePerLotAccount !== null
                          ? `${out.pipValuePerLotAccount} / ${out.pipValueAtRecommendedLotsAccount} ${input.accountCurrency}`
                          : `${out.tickValuePerLotAccount} / ${out.tickValueAtRecommendedLotsAccount} ${input.accountCurrency}`}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="calculated" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                        Tick value (1 lot): {out.tickValuePerLotAccount} {input.accountCurrency}
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Stop-Loss Price Loss Only
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.actualSlLossOnlyAccount} {input.accountCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="calculated" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400">
                        Excludes spread, commission, and slippage
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Estimated Spread Cost
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.estimatedSpreadCostAccount} {input.accountCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="estimated" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400">
                        {out.spreadIncludedInSlNote}
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Estimated Commission (Round-Turn)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.estimatedCommissionAccount} {input.accountCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel
                          type={
                            input.commissionOverridePerLot
                              ? 'user_assumption'
                              : 'broker_spec'
                          }
                        />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400">
                        {out.commissionSourceLabel}
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Slippage Assumption
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.estimatedSlippageCostAccount} {input.accountCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="user_assumption" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                        {input.slippageTicks} ticks assumed
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Position Notional Exposure
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        {out.notionalExposureAccount} {input.accountCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="calculated" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                        {out.notionalExposureQuote} {instrument?.quoteCurrency}
                      </td>
                    </tr>

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Free Margin Remaining
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-mono ${
                          Number(out.freeMarginAfterOpenAccount) < 0
                            ? 'text-rose-400'
                            : 'text-slate-100'
                        }`}
                      >
                        {out.freeMarginAfterOpenAccount} {input.accountCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="estimated" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                        Margin used: {out.marginUtilizationPercent}%
                      </td>
                    </tr>

                    {out.grossPotentialProfitAccount && (
                      <tr className="hover:bg-slate-800/20">
                        <td className="py-2.5 px-5 text-slate-200">
                          Potential Profit at Take Profit
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-emerald-400">
                          {out.netPotentialProfitAccount} {input.accountCurrency}
                        </td>
                        <td className="py-2.5 px-4">
                          <ProvenanceLabel type="calculated" />
                        </td>
                        <td className="py-2.5 px-5 text-xs text-slate-400 font-mono">
                          Gross: {out.grossPotentialProfitAccount} {input.accountCurrency}
                        </td>
                      </tr>
                    )}

                    <tr className="hover:bg-slate-800/20">
                      <td className="py-2.5 px-5 text-slate-200">
                        Quote Conversion Rate Used
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-100">
                        1 {out.quoteToAccountRateUsed.fromCurrency} ={' '}
                        {out.quoteToAccountRateUsed.rate}{' '}
                        {out.quoteToAccountRateUsed.toCurrency}
                      </td>
                      <td className="py-2.5 px-4">
                        <ProvenanceLabel type="sourced_rate" />
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-400">
                        {out.quoteToAccountRateUsed.provider}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Step-by-Step Mathematical Breakdown */}
            <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setShowBreakdown((v) => !v)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-2 text-left hover:bg-slate-800/20 transition-colors"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Mathematical Calculation Breakdown
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Audit every deterministic Decimal.js step from risk budget to post-rounding loss
                  </p>
                </div>
                {showBreakdown ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
                )}
              </button>

              {showBreakdown && (
                <div className="border-t border-slate-800/80 divide-y divide-slate-800/60">
                  {result.breakdown.map((step) => (
                    <div key={step.stepNumber} className="px-5 py-3.5 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-200">
                          0{step.stepNumber}. {step.title}
                        </span>
                        <span className="text-xs font-mono text-blue-300">
                          {step.result}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-slate-400">
                        {step.formula}
                      </div>
                      <div className="text-xs font-mono text-slate-300">
                        {step.substituted}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
