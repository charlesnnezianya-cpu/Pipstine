import { LotSizeCalculator } from './components/LotSizeCalculator.tsx';

export default function App() {
  return (
    <div className="min-h-screen bg-[#050608] text-white flex flex-col print:bg-white print:text-slate-900">
      <header className="border-b border-[#1D222D] print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-white">
            Pipstine
          </span>
          <span className="text-xs text-slate-400">
            Multi-Asset Position Sizing &amp; Risk Engine
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7 print:p-0 print:max-w-none print:space-y-0">
        <div className="space-y-1.5 print:hidden">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Precision in Every Position.
          </h1>
          <p className="text-sm text-slate-400">
            Calculate position size, risk exposure, transaction costs, and transparent contract assumptions across Forex, Metals, Indices, Energy, and Commodities.
          </p>
        </div>

        <LotSizeCalculator />
      </main>
    </div>
  );
}
