import { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Lock, Unlock } from 'lucide-react';
import { CalculationInput, InstrumentSpecification } from './domain/types.ts';
import { calculatePositionSizing } from './engine/calculator.ts';
import { INITIAL_EXNESS_SPECS } from './registry/exnessSpecs.ts';
import { CalculatorView } from './components/CalculatorView.tsx';
import { BrokerSpecsView } from './components/BrokerSpecsView.tsx';
import { VerificationView } from './components/VerificationView.tsx';
import { HistorySchemaView } from './components/HistorySchemaView.tsx';

type ActiveTab = 'calculator' | 'specs' | 'verification' | 'history';

const DEFAULT_CALCULATION_INPUT: CalculationInput = {
  brokerId: 'exness',
  accountTypeId: 'exness_standard',
  platformId: 'MT5',
  instrumentId: 'EUR/USD',
  direction: 'long',
  accountBalance: '10000',
  accountCurrency: 'USD',
  accountLeverage: 500,
  riskMode: 'percentage',
  riskPercent: '1',
  fixedRiskAmount: '100',
  entryPrice: '1.08500',
  stopLossPrice: '1.08300',
  takeProfitPrice: '1.09100',
  priceSourceMode: 'manual',
  spreadTicks: '10',
  spreadApplicationMode: 'additive_cost',
  commissionOverridePerLot: '',
  slippageTicks: '0',
  quoteToAccountRate: null,
  commissionToAccountRate: null,
  strictVerifiedOnly: false,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [specs, setSpecs] = useState<InstrumentSpecification[]>(INITIAL_EXNESS_SPECS);
  const [input, setInput] = useState<CalculationInput>(DEFAULT_CALCULATION_INPUT);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  useEffect(() => {
    let mounted = true;
    fetch('/api/specs')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (mounted && data?.specs && Array.isArray(data.specs)) {
          setSpecs(data.specs);
        }
      })
      .catch(() => {
        // Keep bundled INITIAL_EXNESS_SPECS if server endpoint is unreachable
      });
    return () => {
      mounted = false;
    };
  }, []);

  const result = useMemo(
    () => calculatePositionSizing(input, specs),
    [input, specs]
  );

  const handleSaveCalculation = async () => {
    if (!result.canCalculate) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      const res = await fetch('/api/calculations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSaveNotice(err.error || 'Could not save calculation.');
        return;
      }
      const data = await res.json();
      setHistoryVersion((v) => v + 1);
      setSaveNotice(
        `Saved (${data.record.storageBackend === 'supabase_postgres' ? 'Supabase PostgreSQL' : 'Local session store'})`
      );
      setTimeout(() => setSaveNotice(null), 3500);
    } catch {
      setSaveNotice('Network error while saving calculation.');
    } finally {
      setSaving(false);
    }
  };

  const handleSpecUpdated = (updated: InstrumentSpecification) => {
    setSpecs((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
  };

  const handleLoadFromHistory = (loadedInput: CalculationInput) => {
    setInput(loadedInput);
    setActiveTab('calculator');
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800/80 bg-[#070B14]/95 sticky top-0 z-30 backdrop-blur">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('calculator')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            Pipstine
          </button>

          {/* Zone 2: 4 concise single-line navigation links */}
          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'calculator', label: 'Calculator' },
                { id: 'specs', label: 'Broker Specs' },
                { id: 'verification', label: 'Verification' },
                { id: 'history', label: 'History & Schema' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={!result.canCalculate || saving}
              onClick={handleSaveCalculation}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save Calculation'}
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile sections"
          className="md:hidden border-t border-slate-800/70 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium"
        >
          {(
            [
              { id: 'calculator', label: 'Calculator' },
              { id: 'specs', label: 'Broker Specs' },
              { id: 'verification', label: 'Verification' },
              { id: 'history', label: 'History & Schema' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`py-1 whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'text-blue-400 font-semibold'
                  : 'text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {/* Workspace Subheader & Governance Controls */}
      <div className="border-b border-slate-800/60 bg-[#090E1A]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <h1 className="text-sm font-semibold text-slate-100">
              Precision in Every Position.
            </h1>
            <span aria-hidden="true">·</span>
            <span>Forex, Metals, Indices & Commodities Risk System</span>
            {saveNotice && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-blue-400 font-medium">{saveNotice}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              setInput((prev) => ({
                ...prev,
                strictVerifiedOnly: !prev.strictVerifiedOnly,
              }))
            }
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              input.strictVerifiedOnly
                ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                : 'bg-[#0C1220] border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            {input.strictVerifiedOnly ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Strict Verified-Only Mode: {input.strictVerifiedOnly ? 'On' : 'Off'}
          </button>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-6">
        {activeTab === 'calculator' && (
          <CalculatorView
            input={input}
            onChange={setInput}
            onReset={() => setInput(DEFAULT_CALCULATION_INPUT)}
            specs={specs}
            result={result}
          />
        )}
        {activeTab === 'specs' && (
          <BrokerSpecsView specs={specs} onSpecUpdated={handleSpecUpdated} />
        )}
        {activeTab === 'verification' && <VerificationView />}
        {activeTab === 'history' && (
          <HistorySchemaView
            historyVersion={historyVersion}
            onLoadCalculation={handleLoadFromHistory}
          />
        )}
      </main>

      <footer className="border-t border-slate-800/70 py-4 px-4 sm:px-8">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Pipstine · Deterministic Decimal.js Risk Engine · Broker reference specifications require verification before live order execution.
          </span>
          <span className="font-mono">Exness Reference v2026.12.0-ref</span>
        </div>
      </footer>
    </div>
  );
}
