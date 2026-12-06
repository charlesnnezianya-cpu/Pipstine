import { Component, ErrorInfo, ReactNode } from 'react';
import { LotSizeCalculator } from './components/LotSizeCalculator.tsx';

export const APP_VERSION = 'v1.0.0-edu.1';
export const BUILD_IDENTIFIER = 'PIPSTINE-20261206-EDU.1';

interface ErrorBoundaryState {
  hasError: boolean;
}

class CalculatorErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled via fallback UI without exposing stack details
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 bg-[#0F1218] border border-rose-900/60 rounded-xl space-y-3">
          <h2 className="text-base font-semibold text-white">
            Calculation View Encountered an Unexpected Error
          </h2>
          <p className="text-sm text-slate-300">
            No calculation output was produced. Reset the calculator state to continue safely.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="h-9 px-4 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Recover Calculator
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <div className="min-h-screen bg-[#050608] text-white flex flex-col print:bg-white print:text-slate-900">
      <header className="border-b border-[#1D222D] print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <span className="text-lg font-bold tracking-tight text-white">
            Pipstine
          </span>
          <span className="text-xs text-slate-400 text-right">
            Multi-Asset Position Sizing &amp; Risk Engine ·{' '}
            <span className="font-mono text-slate-300">{APP_VERSION}</span>
            <span className="hidden sm:inline text-slate-500 font-mono text-[10px] ml-1.5">
              ({BUILD_IDENTIFIER})
            </span>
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

        <CalculatorErrorBoundary>
          <LotSizeCalculator />
        </CalculatorErrorBoundary>
      </main>

      <footer className="border-t border-[#1D222D] py-4 print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Pipstine {APP_VERSION} ({BUILD_IDENTIFIER}) · Controlled educational release for independent calculation testing.
          </span>
          <span>
            Verify contract specifications and live market quotes with your execution venue before trading.
          </span>
        </div>
      </footer>
    </div>
  );
}

