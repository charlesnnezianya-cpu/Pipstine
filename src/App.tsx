import { Component, ErrorInfo, ReactNode, useState } from 'react';
import {
  Calculator,
  CircleHelp,
  Info,
  Scale,
  Shield,
  X,
} from 'lucide-react';
import { LotSizeCalculator } from './components/LotSizeCalculator.tsx';
import { PipstineLogo } from './components/PipstineLogo.tsx';

export const APP_VERSION = 'v1.2.0-fintech.1';
export const BUILD_IDENTIFIER = 'PIPSTINE-20261210-PRO.2';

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
        <div className="p-6 bg-[#111C30] border border-[#E34B59]/60 rounded-xl space-y-3 shadow-xl">
          <h2 className="text-base font-semibold text-[#F4F7FF]">
            Calculation View Encountered an Unexpected Error
          </h2>
          <p className="text-sm text-[#9BAAC2]">
            No calculation output was produced. Reset the calculator state to continue safely.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="h-9 px-4 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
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
  const [showHelpModal, setShowHelpModal] = useState(false);

  return (
    <div className="min-h-screen bg-[#080D18] text-[#F4F7FF] flex flex-col print:bg-white print:text-slate-900">
      {/* HEADER */}
      <header className="border-b border-[#263750] bg-[#080D18]/90 backdrop-blur-md sticky top-0 z-30 print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <PipstineLogo className="w-8 h-8 shrink-0" />
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight text-[#F4F7FF] leading-none">
                Pipstine
              </span>
              <span className="text-[10px] font-medium tracking-wide text-[#9BAAC2] mt-0.5 hidden sm:inline">
                Precision in Every Position.
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#111C30] border border-[#263750] text-xs font-medium text-[#75A8FF]">
              <Calculator className="h-3.5 w-3.5 text-[#2475F5]" aria-hidden="true" />
              <span>Position Sizing Terminal</span>
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(true)}
              aria-label="View trading guide & calculation rules"
              className="inline-flex items-center gap-1.5 h-9 px-3 bg-[#111C30] hover:bg-[#17243A] border border-[#263750] rounded-lg text-xs font-medium text-[#9BAAC2] hover:text-[#F4F7FF] transition-colors cursor-pointer"
            >
              <CircleHelp className="h-4 w-4 text-[#75A8FF]" aria-hidden="true" />
              <span className="hidden sm:inline">Help &amp; Guide</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CALCULATOR VIEW */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 print:p-0 print:max-w-none print:space-y-0">
        <div className="space-y-1.5 print:hidden">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F7FF]">
              Position Sizing &amp; Risk Calculator
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#9BAAC2] leading-relaxed max-w-3xl">
            Deterministic, decimal-safe position sizing and risk verification across Forex, Metals, Indices, Energy, and Commodities.
          </p>
        </div>

        <CalculatorErrorBoundary>
          <LotSizeCalculator />
        </CalculatorErrorBoundary>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#263750] py-4 bg-[#080D18] print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#687A96]">
          <div className="flex items-center gap-2">
            <span className="text-[#9BAAC2]">Pipstine {APP_VERSION}</span>
            <span>·</span>
            <span>Precision in Every Position.</span>
          </div>
          <span className="text-[#9BAAC2]">
            Strict downward volume rounding. Verify live market conditions and broker contract sizes before execution.
          </span>
        </div>
      </footer>

      {/* HELP & REFERENCE MODAL */}
      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-modal-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[#111C30] border border-[#263750] rounded-xl max-w-xl w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#263750] pb-3">
              <div className="flex items-center gap-2">
                <Info className="h-5 w-5 text-[#2475F5]" aria-hidden="true" />
                <h2 id="help-modal-title" className="text-base font-bold text-[#F4F7FF]">
                  Pipstine Calculation Intelligence &amp; Standards
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                aria-label="Close dialog"
                className="p-1 rounded-md text-[#9BAAC2] hover:text-white hover:bg-[#17243A] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-[#9BAAC2] leading-relaxed">
              <div className="p-3 bg-[#080D18] border border-[#263750] rounded-lg space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-[#F4F7FF]">
                  <Scale className="h-3.5 w-3.5 text-[#2475F5]" />
                  <span>Position Sizing Formula</span>
                </div>
                <div className="font-mono text-[#75A8FF] text-[11px]">
                  Position Size (Lots) = Risk Budget ÷ (Stop-Loss Distance × Value Per Unit × Conversion Rate)
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold text-[#F4F7FF] flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-[#2475F5]" />
                  <span>Strict Downward Volume Rounding</span>
                </h3>
                <p>
                  Pipstine calculates the raw position size from your requested risk, then strictly floors (rounds downward) to your broker's volume increment (e.g. 0.01 lot step). We never round upward, ensuring your actual risk never exceeds your risk budget.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold text-[#F4F7FF]">
                  Permanent BUY &amp; SELL Identity
                </h3>
                <p>
                  BUY direction is permanently styled in Blue (<span className="text-[#2475F5] font-semibold">#2475F5</span>) and SELL direction in Red (<span className="text-[#E34B59] font-semibold">#E34B59</span>). Candlestick and chart diagrams strictly adhere to blue for bullish and red for bearish candles.
                </p>
              </div>

              <div className="space-y-2">
                <h3 className="font-semibold text-[#F4F7FF]">
                  Two Flexible Calculation Methods
                </h3>
                <p>
                  Choose between <span className="text-[#F4F7FF] font-medium">Method A (Entry Price &amp; Stop Loss)</span> or <span className="text-[#F4F7FF] font-medium">Method B (Pips / Points / Ticks distance)</span>. Both methods produce mathematically identical risk outcomes without forcing redundant data entry.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-[#263750] flex justify-end">
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="h-9 px-4 bg-[#2475F5] hover:bg-[#1E64D4] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
