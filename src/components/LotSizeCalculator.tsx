import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  ConfirmedInstrumentSpecs,
  LotCalculationInput,
  LotCalculationResult,
  ValueProvenanceLabel,
} from '../domain/types.ts';
import { calculateLotSize } from '../engine/calculator.ts';
import { getRequiredConversionPair } from '../engine/currency.ts';
import {
  getInstrumentById,
  INSTRUMENT_REGISTRY,
  SUPPORTED_ACCOUNT_CURRENCIES,
} from '../registry/instruments.ts';
import { PairSelector } from './PairSelector.tsx';

const RISK_PRESETS = ['0.5', '1', '1.5', '2'];

const EMPTY_CONFIRMED_SPECS: ConfirmedInstrumentSpecs = {
  contractSize: '',
  pipSize: '',
  tickSize: '',
  volumeStep: '',
  minVolume: '',
  confirmed: false,
};

const INITIAL_INPUT: LotCalculationInput = {
  accountBalance: '10000',
  accountCurrency: 'USD',
  instrumentId: 'EUR/USD',
  direction: 'buy',
  entryPrice: '',
  stopLossPrice: '',
  takeProfitPrice: '',
  riskMode: 'percentage',
  riskPercent: '1',
  fixedRiskAmount: '100',
  quoteToAccountRate: null,
  confirmedSpecs: null,
};

function provenanceTextClass(label: ValueProvenanceLabel): string {
  switch (label) {
    case 'Verified':
      return 'text-emerald-400';
    case 'User-confirmed':
      return 'text-blue-400';
    case 'Estimated':
    case 'User-provided estimate':
      return 'text-amber-300';
  }
}

export function LotSizeCalculator() {
  const [input, setInput] = useState<LotCalculationInput>(INITIAL_INPUT);
  const [result, setResult] = useState<LotCalculationResult | null>(null);
  const [isDirtySinceCalc, setIsDirtySinceCalc] = useState(false);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateNotice, setRateNotice] = useState<string | null>(null);

  const selectedInstrument = getInstrumentById(input.instrumentId);
  const requiresSpecConfirmation =
    selectedInstrument?.verificationState === 'requires_confirmation';

  const requiredConversionPair = selectedInstrument
    ? getRequiredConversionPair({
        quoteCurrency: selectedInstrument.quoteCurrency,
        accountCurrency: input.accountCurrency,
        instrumentBaseCurrency: selectedInstrument.baseCurrency,
        entryPrice: input.entryPrice,
      })
    : null;

  const accountDiffersFromQuote = Boolean(
    selectedInstrument &&
      input.accountCurrency.toUpperCase() !==
        selectedInstrument.quoteCurrency.toUpperCase()
  );

  const updateField = <K extends keyof LotCalculationInput>(
    key: K,
    value: LotCalculationInput[K]
  ) => {
    setInput((prev) => ({ ...prev, [key]: value }));
    if (result !== null) setIsDirtySinceCalc(true);
  };

  const updateConfirmedSpecField = <K extends keyof ConfirmedInstrumentSpecs>(
    key: K,
    value: ConfirmedInstrumentSpecs[K]
  ) => {
    setInput((prev) => {
      const current = prev.confirmedSpecs ?? { ...EMPTY_CONFIRMED_SPECS };
      return {
        ...prev,
        confirmedSpecs: {
          ...current,
          [key]: value,
        },
      };
    });
    if (result !== null) setIsDirtySinceCalc(true);
  };

  const handlePairChange = (nextPairId: string) => {
    const nextInst = getInstrumentById(nextPairId);
    setInput((prev) => ({
      ...prev,
      instrumentId: nextPairId,
      quoteToAccountRate: null,
      confirmedSpecs:
        nextInst?.verificationState === 'requires_confirmation'
          ? { ...EMPTY_CONFIRMED_SPECS }
          : null,
    }));
    setRateNotice(null);
    if (result !== null) setIsDirtySinceCalc(true);
  };

  const handleAccountCurrencyChange = (nextCurrency: string) => {
    setInput((prev) => ({
      ...prev,
      accountCurrency: nextCurrency,
      quoteToAccountRate: null,
    }));
    setRateNotice(null);
    if (result !== null) setIsDirtySinceCalc(true);
  };

  const handleFetchEcbRate = async (fromCurrency: string, toCurrency: string) => {
    setRateLoading(true);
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
      updateField('quoteToAccountRate', data.rate);
      setRateNotice(
        `Loaded ${fromCurrency} → ${toCurrency} = ${data.rate.rate} (${data.rate.provider}).`
      );
    } catch {
      setRateNotice(
        'Could not reach delayed ECB rate service. Enter a manual conversion rate.'
      );
    } finally {
      setRateLoading(false);
    }
  };

  const handleManualRateChange = (
    fromCurrency: string,
    toCurrency: string,
    rawRate: string
  ) => {
    updateField(
      'quoteToAccountRate',
      rawRate.trim() === ''
        ? null
        : {
            fromCurrency,
            toCurrency,
            rate: rawRate,
            provider: 'User-provided estimate',
            sourceMode: 'manual',
            timestamp: new Date().toISOString(),
          }
    );
  };

  const handleCalculate = (e: React.FormEvent) => {
    e.preventDefault();
    const computed = calculateLotSize(input);
    setResult(computed);
    setIsDirtySinceCalc(false);
  };

  const handleReset = () => {
    setInput(INITIAL_INPUT);
    setResult(null);
    setIsDirtySinceCalc(false);
    setRateNotice(null);
  };

  const errors = result?.issues.filter((i) => i.severity === 'error') ?? [];
  const warnings = result?.issues.filter((i) => i.severity === 'warning') ?? [];
  const out = result?.output ?? null;

  const placeholderEntry =
    selectedInstrument?.id === 'XAU/USD'
      ? '2650.00'
      : selectedInstrument?.quoteCurrency === 'JPY'
        ? '150.000'
        : '1.08500';
  const placeholderSl =
    selectedInstrument?.id === 'XAU/USD'
      ? input.direction === 'buy'
        ? '2642.50'
        : '2657.50'
      : selectedInstrument?.quoteCurrency === 'JPY'
        ? input.direction === 'buy'
          ? '149.500'
          : '150.500'
        : input.direction === 'buy'
          ? '1.08300'
          : '1.08700';
  const placeholderTp =
    selectedInstrument?.id === 'XAU/USD'
      ? input.direction === 'buy'
        ? '2672.50'
        : '2627.50'
      : selectedInstrument?.quoteCurrency === 'JPY'
        ? input.direction === 'buy'
          ? '151.500'
          : '148.500'
        : input.direction === 'buy'
          ? '1.09100'
          : '1.07900';

  const confirmedSpecs = input.confirmedSpecs ?? EMPTY_CONFIRMED_SPECS;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* CALCULATOR FORM */}
      <form
        onSubmit={handleCalculate}
        className="lg:col-span-6 bg-[#0F1218] border border-[#222834] rounded-xl p-6 space-y-5"
      >
        {/* A. Account Balance & Currency */}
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

        {/* B. Currency Pair (Searchable Dropdown) */}
        <div className="space-y-1.5">
          <label
            htmlFor="currency-pair-select"
            className="block text-xs font-medium text-slate-300"
          >
            Currency Pair
          </label>
          <PairSelector
            instruments={INSTRUMENT_REGISTRY}
            value={input.instrumentId}
            onChange={handlePairChange}
          />
          {selectedInstrument && (
            <p className="text-xs text-slate-400">
              {selectedInstrument.specificationNote}
            </p>
          )}
        </div>

        {/* Gold / Unverified Instrument Specification Confirmation */}
        {requiresSpecConfirmation && (
          <div className="p-4 bg-[#12161E] border border-amber-500/30 rounded-lg space-y-3">
            <div className="flex items-start gap-2 text-xs text-amber-200">
              <AlertTriangle
                className="h-4 w-4 text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                {selectedInstrument?.id === 'XAU/USD'
                  ? 'Gold calculation unavailable until you confirm your trading platform’s contract size, tick size, pip size, and volume increment.'
                  : 'Contract specifications require confirmation before calculating.'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="spec-contract-size"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Contract Size (oz)
                </label>
                <input
                  id="spec-contract-size"
                  type="text"
                  inputMode="decimal"
                  value={confirmedSpecs.contractSize}
                  onChange={(e) =>
                    updateConfirmedSpecField('contractSize', e.target.value)
                  }
                  placeholder="e.g. 100"
                  className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="spec-pip-size"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Pip Size
                </label>
                <input
                  id="spec-pip-size"
                  type="text"
                  inputMode="decimal"
                  value={confirmedSpecs.pipSize}
                  onChange={(e) =>
                    updateConfirmedSpecField('pipSize', e.target.value)
                  }
                  placeholder="e.g. 0.10"
                  className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="spec-tick-size"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Tick Size
                </label>
                <input
                  id="spec-tick-size"
                  type="text"
                  inputMode="decimal"
                  value={confirmedSpecs.tickSize}
                  onChange={(e) =>
                    updateConfirmedSpecField('tickSize', e.target.value)
                  }
                  placeholder="e.g. 0.01"
                  className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="spec-volume-step"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Volume Step
                </label>
                <input
                  id="spec-volume-step"
                  type="text"
                  inputMode="decimal"
                  value={confirmedSpecs.volumeStep}
                  onChange={(e) =>
                    updateConfirmedSpecField('volumeStep', e.target.value)
                  }
                  placeholder="e.g. 0.01"
                  className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="spec-min-volume"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Min Volume
                </label>
                <input
                  id="spec-min-volume"
                  type="text"
                  inputMode="decimal"
                  value={confirmedSpecs.minVolume}
                  onChange={(e) =>
                    updateConfirmedSpecField('minVolume', e.target.value)
                  }
                  placeholder="e.g. 0.01"
                  className="w-full h-9 px-2.5 bg-[#0B0E13] border border-[#262D3B] rounded text-xs font-mono text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={confirmedSpecs.confirmed}
                onChange={(e) =>
                  updateConfirmedSpecField('confirmed', e.target.checked)
                }
                className="mt-0.5 rounded border-[#343E52] bg-[#0B0E13] text-blue-600 focus:ring-blue-500"
              />
              <span>
                I confirm these XAU/USD contract size, tick size, pip size, and volume increment values.
              </span>
            </label>
          </div>
        )}

        {/* C. Trade Direction */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-1.5">
            Trade Direction
          </span>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#161B22] border border-[#262D3B] rounded-lg">
            <button
              type="button"
              onClick={() => updateField('direction', 'buy')}
              className={`h-9 text-xs font-semibold rounded-md transition-colors ${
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
              className={`h-9 text-xs font-semibold rounded-md transition-colors ${
                input.direction === 'sell'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sell
            </button>
          </div>
        </div>

        {/* D, E, F. Entry, Stop Loss, Take Profit */}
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
              placeholder={placeholderEntry}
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
              placeholder={placeholderSl}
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
              placeholder={placeholderTp}
              className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* G. Risk */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Risk</span>
            <div className="inline-flex p-0.5 bg-[#161B22] border border-[#262D3B] rounded-md">
              <button
                type="button"
                onClick={() => updateField('riskMode', 'percentage')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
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
                className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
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
                    className={`h-9 text-xs font-mono font-medium rounded-md border transition-colors ${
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

        {/* Currency Conversion Panel when account currency differs from pip currency */}
        {requiredConversionPair && (
          <div className="pt-4 border-t border-[#222834] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-300">
                <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
                Conversion Needed ({requiredConversionPair.fromCurrency} →{' '}
                {requiredConversionPair.toCurrency})
              </span>
              {requiredConversionPair.toCurrency !== 'NGN' &&
                requiredConversionPair.fromCurrency !== 'NGN' && (
                  <button
                    type="button"
                    disabled={rateLoading}
                    onClick={() =>
                      handleFetchEcbRate(
                        requiredConversionPair.fromCurrency,
                        requiredConversionPair.toCurrency
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${rateLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Fetch Delayed ECB Rate
                  </button>
                )}
            </div>

            <p className="text-xs text-slate-400">
              {requiredConversionPair.toCurrency === 'NGN'
                ? `Account currency (NGN) differs from pip currency (${requiredConversionPair.fromCurrency}). Enter a verified or manual rate (labeled as user-provided estimate).`
                : `Account currency (${requiredConversionPair.toCurrency}) differs from pip currency (${requiredConversionPair.fromCurrency}). Fetch the delayed ECB reference rate or enter a manual estimate.`}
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
                  e.target.value
                )
              }
              placeholder={`1 ${requiredConversionPair.fromCurrency} in ${requiredConversionPair.toCurrency}`}
              className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] rounded-lg text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />

            {input.quoteToAccountRate && (
              <p className="text-xs text-slate-400">
                Source: {input.quoteToAccountRate.provider} ·{' '}
                <span className="font-mono">
                  {input.quoteToAccountRate.timestamp.slice(0, 19).replace('T', ' ')} UTC
                </span>
              </p>
            )}

            {rateNotice && (
              <p className="text-xs text-slate-300">{rateNotice}</p>
            )}
          </div>
        )}

        {!requiredConversionPair && accountDiffersFromQuote && selectedInstrument && (
          <div className="text-xs text-slate-400">
            Account currency ({input.accountCurrency}) differs from pip currency ({selectedInstrument.quoteCurrency}). Conversion rate is derived from Entry Price (1 / Entry) when calculated.
          </div>
        )}

        {/* Two Main Action Buttons */}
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
        aria-label="Lot size calculation results"
        className="lg:col-span-6 bg-[#0F1218] border border-[#222834] rounded-xl p-6 space-y-5"
      >
        {!result ? (
          <div className="py-16 text-center space-y-2">
            <p className="text-base font-semibold text-white">
              Ready to Calculate
            </p>
            <p className="text-sm text-slate-400 max-w-sm mx-auto">
              Enter your account balance, currency pair, entry price, stop loss, and risk, then click Calculate Lot Size.
            </p>
          </div>
        ) : (
          <>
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
                    Calculated Lot Size
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2.5">
                    <span className="text-4xl font-bold font-mono text-white tracking-tight">
                      {out.recommendedLots}
                    </span>
                    <span className="text-sm font-medium text-blue-400">
                      lots
                    </span>
                  </div>
                  <div className="mt-1.5 text-xs font-mono text-slate-400">
                    {out.positionUnits} {result.instrument?.baseCurrency} units · Unrounded: {out.rawUnroundedLots} lots
                  </div>
                </div>

                {/* Key Metrics Grid */}
                <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-400">Money at Risk</dt>
                    <dd className="mt-1 font-mono text-base font-semibold text-white">
                      {out.moneyAtRisk} {input.accountCurrency}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs text-slate-400">Risk Percentage</dt>
                    <dd className="mt-1 font-mono text-base font-semibold text-white">
                      {out.actualRiskPercent}%
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs text-slate-400">
                      Stop-Loss Distance
                    </dt>
                    <dd className="mt-1 font-mono text-base font-semibold text-white">
                      {out.stopLossPips} pips
                    </dd>
                  </div>

                  <div>
                    <dt className="text-xs text-slate-400">
                      Take-Profit Distance
                    </dt>
                    <dd className="mt-1 font-mono text-base font-semibold text-white">
                      {out.takeProfitPips !== null
                        ? `${out.takeProfitPips} pips`
                        : '—'}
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
                  </div>

                  <div>
                    <dt className="text-xs text-slate-400">
                      Pip Value (1.00 Lot)
                    </dt>
                    <dd className="mt-1 font-mono text-base font-semibold text-white">
                      {out.pipValuePerLotAccount} {input.accountCurrency}
                    </dd>
                  </div>
                </dl>

                {out.potentialProfitAccount && (
                  <div className="pt-3 border-t border-[#222834] flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      Estimated Profit at Take Profit
                    </span>
                    <span className="font-mono font-semibold text-emerald-400">
                      +{out.potentialProfitAccount} {input.accountCurrency}
                    </span>
                  </div>
                )}

                {/* Calculation Transparency Table */}
                <div className="pt-4 border-t border-[#222834] space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-200">
                    Calculation Parameters & Provenance
                  </h3>
                  <div className="divide-y divide-[#1C222D] text-xs">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-slate-400">Contract Size</span>
                      <div className="text-right">
                        <span className="font-mono text-slate-100">
                          {out.transparency.contractSizeUsed}
                        </span>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span
                          className={`font-medium ${provenanceTextClass(out.transparency.contractSizeProvenance)}`}
                        >
                          {out.transparency.contractSizeProvenance}
                        </span>
                      </div>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-slate-400">Pip Size</span>
                      <div className="text-right">
                        <span className="font-mono text-slate-100">
                          {out.transparency.pipSizeUsed}
                        </span>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span
                          className={`font-medium ${provenanceTextClass(out.transparency.pipSizeProvenance)}`}
                        >
                          {out.transparency.pipSizeProvenance}
                        </span>
                      </div>
                    </div>

                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-slate-400">Volume Increment</span>
                      <div className="text-right">
                        <span className="font-mono text-slate-100">
                          {out.transparency.volumeStepUsed}
                        </span>
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span
                          className={`font-medium ${provenanceTextClass(out.transparency.volumeStepProvenance)}`}
                        >
                          {out.transparency.volumeStepProvenance}
                        </span>
                      </div>
                    </div>

                    <div className="py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Conversion Rate</span>
                        <div className="text-right">
                          <span className="font-mono text-slate-100">
                            {out.transparency.conversionRatePair} ={' '}
                            {Number(out.transparency.conversionRateUsed).toPrecision(6)}
                          </span>
                          <span className="mx-1.5 text-slate-600">·</span>
                          <span
                            className={`font-medium ${provenanceTextClass(out.transparency.conversionRateProvenance)}`}
                          >
                            {out.transparency.conversionRateProvenance}
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-400 flex flex-wrap justify-between gap-1">
                        <span>{out.transparency.conversionRateSource}</span>
                        <span className="font-mono">
                          {out.transparency.conversionRateTimestamp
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

            {/* Accuracy & Assumption Warnings (Never Hidden) */}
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
          </>
        )}
      </section>
    </div>
  );
}
