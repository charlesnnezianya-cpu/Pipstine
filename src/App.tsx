import { LotSizeCalculator } from './components/LotSizeCalculator.tsx';

export default function App() {
  return (
    <div className="min-h-screen bg-[#050608] text-white flex flex-col">
      <header className="border-b border-[#1D222D]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <span className="text-lg font-bold tracking-tight text-white">
            Pipstine
          </span>
          <span className="text-xs text-slate-400">
            Forex Lot Size Calculator
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Precision in Every Position.
          </h1>
          <p className="text-sm text-slate-400">
            Calculate exact lot size, risk exposure, and pip distance with downward volume-step rounding.
          </p>
        </div>

        <LotSizeCalculator />
      </main>
    </div>
  );
}
