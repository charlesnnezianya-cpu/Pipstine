import { ArrowDownRight, ArrowUpRight, Shield, Target } from 'lucide-react';
import { PositionCalculationInput, PositionCalculationResult } from '../domain/types.ts';

interface TradeVisualizerProps {
  input: PositionCalculationInput;
  result: PositionCalculationResult;
  currencySymbol: string;
}

export function TradeVisualizer({
  input,
  result,
  currencySymbol,
}: TradeVisualizerProps) {
  const out = result.output;
  if (!out) return null;

  const isBuy = input.direction === 'buy';
  const hasTp = Boolean(
    out.takeProfitDistanceFormatted &&
      (out.estimatedProfitAtTakeProfit || input.takeProfitPrice || input.takeProfitPips)
  );

  const entryDisplay =
    (input.calculationMethod ?? 'entry_price') === 'entry_price' && input.entryPrice.trim()
      ? input.entryPrice.trim()
      : 'Market Entry';

  const slDisplay =
    (input.calculationMethod ?? 'entry_price') === 'entry_price' && input.stopLossPrice.trim()
      ? input.stopLossPrice.trim()
      : `SL (${out.distances.pipDistance ? `${out.distances.pipDistance} pips` : `${out.distances.tickDistance} ticks`})`;

  const tpDisplay =
    (input.calculationMethod ?? 'entry_price') === 'entry_price' && input.takeProfitPrice?.trim()
      ? input.takeProfitPrice.trim()
      : out.takeProfitDistanceFormatted
        ? `TP (${out.takeProfitDistanceFormatted.replace(/\s*\([^)]*\)/, '')})`
        : null;

  const slDistFormatted = out.distances.pipDistance
    ? `${out.distances.pipDistance} pips`
    : out.distances.pointDistance
      ? `${out.distances.pointDistance} pts`
      : `${out.distances.tickDistance} ticks`;

  const tpDistFormatted = out.takeProfitDistanceFormatted
    ? out.takeProfitDistanceFormatted.replace(/\s*\([^)]*\)/, '')
    : null;

  return (
    <div className="pt-4 border-t border-[var(--pipstine-border)] space-y-3">
      {/* Header with Direction Badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--pipstine-text-main)] tracking-tight">
            Trade Setup Preview
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
              isBuy
                ? 'bg-[#2475F5]/15 text-[var(--pipstine-accent-text)] border border-[#2475F5]/40'
                : 'bg-[#E34B59]/15 text-[var(--pipstine-danger-text)] border border-[#E34B59]/40'
            }`}
          >
            {isBuy ? (
              <>
                <ArrowUpRight className="h-3 w-3 text-[#2475F5]" aria-hidden="true" />
                BUY (Long)
              </>
            ) : (
              <>
                <ArrowDownRight className="h-3 w-3 text-[#E34B59]" aria-hidden="true" />
                SELL (Short)
              </>
            )}
          </span>
        </div>

        <div className="text-[11px] font-mono text-[var(--pipstine-text-secondary)]">
          {out.recommendedLots} lots
        </div>
      </div>

      {/* Candlestick & Price Level Diagram */}
      <div className="relative w-full h-44 sm:h-48 bg-[var(--pipstine-chart-bg)] border border-[var(--pipstine-border)] rounded-lg overflow-hidden select-none">
        <svg
          viewBox="0 0 400 160"
          preserveAspectRatio="none"
          className="w-full h-full"
          aria-hidden="true"
        >
          <defs>
            {/* Risk Zone Pattern (Red) */}
            <pattern
              id="risk-hatch"
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="8" stroke="#E34B59" strokeWidth="1.2" strokeOpacity="0.25" />
            </pattern>

            {/* Reward Zone Pattern (Blue) */}
            <pattern
              id="reward-hatch"
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="8" stroke="#2475F5" strokeWidth="1.2" strokeOpacity="0.25" />
            </pattern>
          </defs>

          {/* Background Grid Lines (Neutral Blue-Grey) */}
          <line x1="0" y1="40" x2="400" y2="40" stroke="#17243A" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="0" y1="80" x2="400" y2="80" stroke="#17243A" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="0" y1="120" x2="400" y2="120" stroke="#17243A" strokeWidth="1" strokeDasharray="3 3" />

          {/* Zones */}
          {isBuy ? (
            <>
              {/* Buy: Take Profit is Above (Y: 20 to 80), Stop Loss is Below (Y: 80 to 140) */}
              {hasTp && (
                <rect x="0" y="20" width="400" height="60" fill="url(#reward-hatch)" />
              )}
              <rect x="0" y="80" width="400" height="60" fill="url(#risk-hatch)" />

              {/* Take-Profit Level Line (Blue) */}
              {hasTp && (
                <>
                  <line x1="0" y1="20" x2="400" y2="20" stroke="#2475F5" strokeWidth="1.5" strokeDasharray="4 2" />
                  <rect x="6" y="8" width="130" height="18" rx="3" fill="#111C30" stroke="#2475F5" strokeWidth="1" />
                  <text x="12" y="21" fill="#75A8FF" fontSize="10" fontFamily="monospace" fontWeight="600">
                    TP: {tpDisplay}
                  </text>
                </>
              )}

              {/* Entry Level Line (Blue / Primary Brand Accent) */}
              <line x1="0" y1="80" x2="400" y2="80" stroke="#2475F5" strokeWidth="2" />
              <rect x="6" y="71" width="130" height="18" rx="3" fill="#111C30" stroke="#2475F5" strokeWidth="1" />
              <text x="12" y="84" fill="#F4F7FF" fontSize="10" fontFamily="monospace" fontWeight="bold">
                Entry: {entryDisplay}
              </text>

              {/* Stop-Loss Level Line (Red) */}
              <line x1="0" y1="140" x2="400" y2="140" stroke="#E34B59" strokeWidth="1.5" strokeDasharray="4 2" />
              <rect x="6" y="131" width="130" height="18" rx="3" fill="#111C30" stroke="#E34B59" strokeWidth="1" />
              <text x="12" y="144" fill="#FF8290" fontSize="10" fontFamily="monospace" fontWeight="600">
                SL: {slDisplay}
              </text>
            </>
          ) : (
            <>
              {/* Sell: Stop Loss is Above (Y: 20 to 80), Take Profit is Below (Y: 80 to 140) */}
              <rect x="0" y="20" width="400" height="60" fill="url(#risk-hatch)" />
              {hasTp && (
                <rect x="0" y="80" width="400" height="60" fill="url(#reward-hatch)" />
              )}

              {/* Stop-Loss Level Line (Red) */}
              <line x1="0" y1="20" x2="400" y2="20" stroke="#E34B59" strokeWidth="1.5" strokeDasharray="4 2" />
              <rect x="6" y="8" width="130" height="18" rx="3" fill="#111C30" stroke="#E34B59" strokeWidth="1" />
              <text x="12" y="21" fill="#FF8290" fontSize="10" fontFamily="monospace" fontWeight="600">
                SL: {slDisplay}
              </text>

              {/* Entry Level Line (Blue / Primary Brand Accent) */}
              <line x1="0" y1="80" x2="400" y2="80" stroke="#2475F5" strokeWidth="2" />
              <rect x="6" y="71" width="130" height="18" rx="3" fill="#111C30" stroke="#2475F5" strokeWidth="1" />
              <text x="12" y="84" fill="#F4F7FF" fontSize="10" fontFamily="monospace" fontWeight="bold">
                Entry: {entryDisplay}
              </text>

              {/* Take-Profit Level Line (Blue) */}
              {hasTp && (
                <>
                  <line x1="0" y1="140" x2="400" y2="140" stroke="#2475F5" strokeWidth="1.5" strokeDasharray="4 2" />
                  <rect x="6" y="131" width="130" height="18" rx="3" fill="#111C30" stroke="#2475F5" strokeWidth="1" />
                  <text x="12" y="144" fill="#75A8FF" fontSize="10" fontFamily="monospace" fontWeight="600">
                    TP: {tpDisplay}
                  </text>
                </>
              )}
            </>
          )}

          {/* Context Preceding Candlesticks (Blue-Grey and Subdued Blue/Red) */}
          {/* Candle 1 (Neutral Blue-Grey) */}
          <line x1="200" y1="65" x2="200" y2="115" stroke="#687A96" strokeWidth="1.2" />
          <rect x="194" y="75" width="12" height="25" rx="1.5" fill="#1D2D46" stroke="#687A96" strokeWidth="1" />

          {/* Candle 2 (Bearish Red) */}
          <line x1="230" y1="60" x2="230" y2="120" stroke="#E34B59" strokeWidth="1.2" />
          <rect x="224" y="72" width="12" height="34" rx="1.5" fill="#E34B59" stroke="#E34B59" strokeWidth="1" fillOpacity="0.75" />

          {/* Candle 3 (Bullish Blue) */}
          <line x1="260" y1="55" x2="260" y2="110" stroke="#2475F5" strokeWidth="1.2" />
          <rect x="254" y="68" width="12" height="32" rx="1.5" fill="#2475F5" stroke="#2475F5" strokeWidth="1" fillOpacity="0.75" />

          {/* Candle 4 (Consolidation Neutral) */}
          <line x1="290" y1="68" x2="290" y2="105" stroke="#687A96" strokeWidth="1.2" />
          <rect x="284" y="76" width="12" height="20" rx="1.5" fill="#1D2D46" stroke="#687A96" strokeWidth="1" />

          {/* Candle 5: ACTIVE SIGNAL CANDLESTICK */}
          {isBuy ? (
            <>
              {/* Bullish Active Candle: Strictly BLUE body and BLUE wicks */}
              <line x1="330" y1="35" x2="330" y2="125" stroke="#2475F5" strokeWidth="2.5" />
              <rect
                x="320"
                y="52"
                width="20"
                height="56"
                rx="2"
                fill="#2475F5"
                stroke="#75A8FF"
                strokeWidth="1.5"
                filter="drop-shadow(0px 0px 6px rgba(36,117,245,0.6))"
              />
            </>
          ) : (
            <>
              {/* Bearish Active Candle: Strictly RED body and RED wicks */}
              <line x1="330" y1="35" x2="330" y2="125" stroke="#E34B59" strokeWidth="2.5" />
              <rect
                x="320"
                y="52"
                width="20"
                height="56"
                rx="2"
                fill="#E34B59"
                stroke="#FF8290"
                strokeWidth="1.5"
                filter="drop-shadow(0px 0px 6px rgba(227,75,89,0.6))"
              />
            </>
          )}

          {/* Distance Indicator Arrow Labels on the Right */}
          {isBuy ? (
            <>
              {hasTp && (
                <text x="360" y="55" fill="#75A8FF" fontSize="9" fontFamily="monospace" fontWeight="600">
                  +{tpDistFormatted}
                </text>
              )}
              <text x="360" y="115" fill="#FF8290" fontSize="9" fontFamily="monospace" fontWeight="600">
                -{slDistFormatted}
              </text>
            </>
          ) : (
            <>
              <text x="360" y="55" fill="#FF8290" fontSize="9" fontFamily="monospace" fontWeight="600">
                -{slDistFormatted}
              </text>
              {hasTp && (
                <text x="360" y="115" fill="#75A8FF" fontSize="9" fontFamily="monospace" fontWeight="600">
                  +{tpDistFormatted}
                </text>
              )}
            </>
          )}
        </svg>
      </div>

      {/* Metrics Summary Strip Underneath */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--pipstine-border)] text-[11px] font-mono">
        <div className="min-w-0">
          <div className="text-[var(--pipstine-text-secondary)] flex items-center gap-1">
            <Shield className="h-3 w-3 text-[#E34B59]" />
            <span>Risk</span>
          </div>
          <div className="font-bold text-[var(--pipstine-text-main)] mt-0.5 truncate">
            {currencySymbol}{out.actualMonetaryRisk} ({out.actualRiskPercent}%)
          </div>
        </div>

        <div className="min-w-0">
          <div className="text-[var(--pipstine-text-secondary)] flex items-center gap-1">
            <Target className="h-3 w-3 text-[#2475F5]" />
            <span>Est. Profit</span>
          </div>
          <div className="font-bold text-[var(--pipstine-accent-text)] mt-0.5 truncate">
            {out.estimatedProfitAtTakeProfit
              ? `+${currencySymbol}${out.estimatedProfitAtTakeProfit}`
              : '—'}
          </div>
        </div>

        <div className="min-w-0">
          <div className="text-[var(--pipstine-text-secondary)]">R:R Ratio</div>
          <div className="font-bold text-[var(--pipstine-text-main)] mt-0.5 truncate">
            {out.riskRewardRatio ? `1 : ${out.riskRewardRatio}` : '—'}
          </div>
        </div>

        <div className="min-w-0">
          <div className="text-[var(--pipstine-text-secondary)]">Position Size</div>
          <div className="font-bold text-[var(--pipstine-accent-text)] mt-0.5 truncate">
            {out.recommendedLots} lots
          </div>
        </div>
      </div>
    </div>
  );
}
