import { useState } from 'react';
import { Check, Copy, FileDown, FileText, Printer } from 'lucide-react';
import {
  PositionCalculationInput,
  PositionCalculationResult,
} from '../domain/types.ts';
import { generateCalculationReportPdf } from '../report/pdfGenerator.ts';
import {
  buildCalculationReport,
  formatReportAsPlainText,
} from '../report/reportBuilder.ts';

interface CalculationReportPanelProps {
  input: PositionCalculationInput;
  result: PositionCalculationResult;
}

export function CalculationReportPanel({
  input,
  result,
}: CalculationReportPanelProps) {
  const [copied, setCopied] = useState(false);
  const [showFullReport, setShowFullReport] = useState(false);

  const report = buildCalculationReport(input, result);
  if (!report) return null;

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(formatReportAsPlainText(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy via temporary textarea without alerts/popups
      const area = document.createElement('textarea');
      area.value = formatReportAsPlainText(report);
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPdf = () => {
    const blob = generateCalculationReportPdf(report);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pipstine-report-${report.reportId}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    window.print();
  };

  const s = report.summary;
  const t = report.technicalDetails;

  return (
    <>
      {/* Screen Report Actions & Collapsible Preview */}
      <div className="pt-4 border-t border-[#222834] space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <FileText className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            <span>Calculation Report</span>
            <span className="font-mono text-[11px] text-slate-500">
              {report.reportId}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowFullReport((v) => !v)}
            className="text-xs text-blue-400 hover:text-blue-300 cursor-pointer"
          >
            {showFullReport ? 'Hide report preview' : 'Preview full report'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="h-9 px-3 bg-[#161B22] hover:bg-[#1E2532] border border-[#262D3B] rounded-lg text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Copy Summary</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            className="h-9 px-3 bg-[#161B22] hover:bg-[#1E2532] border border-[#262D3B] rounded-lg text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5 text-blue-400" aria-hidden="true" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="h-9 px-3 bg-[#161B22] hover:bg-[#1E2532] border border-[#262D3B] rounded-lg text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Print Report</span>
          </button>
        </div>

        {showFullReport && (
          <div className="p-4 bg-[#0B0E13] border border-[#222834] rounded-lg space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-[#1D232E] pb-2">
              <span className="font-semibold text-white">
                Pipstine Technical Report ({report.reportId})
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {report.generatedAt.slice(0, 19).replace('T', ' ')} UTC
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Account Balance:</span>
                <span className="font-mono text-slate-100 text-right">{s.accountBalance}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Instrument:</span>
                <span className="font-mono text-slate-100 text-right">{s.instrument}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Category / Side:</span>
                <span className="font-mono text-slate-100 text-right">
                  {s.assetCategory} · {s.direction}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Entry / Stop-Loss:</span>
                <span className="font-mono text-slate-100 text-right">
                  {s.entryPrice} / {s.stopLossPrice}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Take-Profit:</span>
                <span className="font-mono text-slate-100 text-right">{s.takeProfitPrice}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Risk % / Budget:</span>
                <span className="font-mono text-slate-100 text-right">
                  {s.plannedRiskPercent} ({s.plannedMonetaryRisk})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Position Size:</span>
                <span className="font-mono text-blue-300 text-right">
                  {s.calculatedPositionSize}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Actual Risk (Rounded):</span>
                <span className="font-mono text-slate-100 text-right">
                  {s.actualMonetaryRisk} ({s.actualRiskPercent})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">SL / TP Distance:</span>
                <span className="font-mono text-slate-100 text-right">
                  {s.stopLossDistance} / {s.takeProfitDistance}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Risk-to-Reward:</span>
                <span className="font-mono text-slate-100 text-right">{s.riskRewardRatio}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Spec Status:</span>
                <span className="text-slate-200 text-right">{t.specificationStatus}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Spec Version:</span>
                <span className="font-mono text-slate-200 text-right">
                  {t.specificationVersion}
                </span>
              </div>
            </div>

            <div className="space-y-1 pt-2 border-t border-[#1D232E] text-[11px] text-slate-400">
              <div>
                <span className="text-slate-300 font-medium">Contract Spec: </span>
                <span className="font-mono">{t.contractSpecification}</span>
              </div>
              <div>
                <span className="text-slate-300 font-medium">Unit Values: </span>
                <span className="font-mono">{t.unitValue}</span>
              </div>
              <div>
                <span className="text-slate-300 font-medium">Conversion: </span>
                <span className="font-mono">{t.currencyConversionRate}</span> ({t.conversionSource})
              </div>
              <div>
                <span className="text-slate-300 font-medium">Costs: </span>
                {t.estimatedCostsStatus}
              </div>
              <div>
                <span className="text-slate-300 font-medium">Timestamps: </span>
                <span className="font-mono">{t.dataTimestamps}</span>
              </div>
              {t.warningsAndLimitations.length > 0 && (
                <div className="pt-1 text-amber-300/90">
                  <span className="font-medium">Warnings: </span>
                  {t.warningsAndLimitations.join(' | ')}
                </div>
              )}
              <div className="text-slate-500 pt-1">{report.disclaimer}</div>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Print-Only Clean Report Document */}
      <div className="hidden print:block text-slate-900 bg-white space-y-5 text-xs">
        <div className="flex items-start justify-between border-b-2 border-slate-900 pb-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              PIPSTINE — Position Sizing &amp; Risk Report
            </h1>
            <p className="text-slate-600 mt-0.5">Precision in Every Position.</p>
          </div>
          <div className="text-right font-mono text-[11px] text-slate-700">
            <div>Report ID: {report.reportId}</div>
            <div>Generated: {report.generatedAt}</div>
          </div>
        </div>

        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide border-b border-slate-300 pb-1 mb-2">
            Calculation Summary
          </h2>
          <table className="w-full border-collapse">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-1.5 text-slate-600 w-44">Instrument</td>
                <td className="py-1.5 font-mono font-semibold">{s.instrument}</td>
                <td className="py-1.5 text-slate-600 w-40">Asset Category</td>
                <td className="py-1.5 font-mono">{s.assetCategory}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Account Balance</td>
                <td className="py-1.5 font-mono">{s.accountBalance}</td>
                <td className="py-1.5 text-slate-600">Trade Direction</td>
                <td className="py-1.5 font-mono">{s.direction}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Entry / Stop-Loss</td>
                <td className="py-1.5 font-mono">
                  {s.entryPrice} / {s.stopLossPrice}
                </td>
                <td className="py-1.5 text-slate-600">Take-Profit</td>
                <td className="py-1.5 font-mono">{s.takeProfitPrice}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Risk Percentage / Budget</td>
                <td className="py-1.5 font-mono">
                  {s.plannedRiskPercent} ({s.plannedMonetaryRisk})
                </td>
                <td className="py-1.5 text-slate-600">Calculated Position</td>
                <td className="py-1.5 font-mono font-bold text-sm">
                  {s.calculatedPositionSize}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Actual Risk (Rounded)</td>
                <td className="py-1.5 font-mono font-semibold">
                  {s.actualMonetaryRisk} ({s.actualRiskPercent})
                </td>
                <td className="py-1.5 text-slate-600">SL Price Movement Loss</td>
                <td className="py-1.5 font-mono">{s.estimatedLossAtStopLoss}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Est. Transaction Cost</td>
                <td className="py-1.5 font-mono">{s.estimatedTotalCost}</td>
                <td className="py-1.5 text-slate-600">Est. Net Risk</td>
                <td className="py-1.5 font-mono">{s.estimatedNetRisk}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Stop-Loss Distance</td>
                <td className="py-1.5 font-mono">{s.stopLossDistance}</td>
                <td className="py-1.5 text-slate-600">Take-Profit Distance</td>
                <td className="py-1.5 font-mono">{s.takeProfitDistance}</td>
              </tr>
              <tr>
                <td className="py-1.5 text-slate-600">Risk-to-Reward Ratio</td>
                <td className="py-1.5 font-mono">{s.riskRewardRatio}</td>
                <td className="py-1.5 text-slate-600">Est. Profit at TP</td>
                <td className="py-1.5 font-mono">{s.estimatedProfitAtTakeProfit}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide border-b border-slate-300 pb-1 mb-2">
            Technical Details &amp; Assumptions
          </h2>
          <dl className="space-y-1.5">
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Contract Specification:</dt>
              <dd className="font-mono">{t.contractSpecification}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Specification Status:</dt>
              <dd>{t.specificationStatus}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Specification Source:</dt>
              <dd>{t.specificationSource}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Specification Version:</dt>
              <dd className="font-mono">{t.specificationVersion}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Unit Values:</dt>
              <dd className="font-mono">{t.unitValue}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Currency Conversion:</dt>
              <dd className="font-mono">
                {t.currencyConversionRate} ({t.conversionSource})
              </dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Timestamps:</dt>
              <dd className="font-mono">{t.dataTimestamps}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Volume Rules &amp; Rounding:</dt>
              <dd>
                {t.volumeIncrement} · {t.roundingMethod}
              </dd>
            </div>
            <div className="flex gap-3">
              <dt className="w-44 shrink-0 text-slate-600">Costs Breakdown:</dt>
              <dd>{t.estimatedCostsStatus}</dd>
            </div>
          </dl>
        </div>

        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide border-b border-slate-300 pb-1 mb-2">
            Warnings &amp; Limitations
          </h2>
          {t.warningsAndLimitations.length === 0 ? (
            <p className="text-slate-600">None reported.</p>
          ) : (
            <ul className="list-disc pl-5 space-y-1">
              {t.warningsAndLimitations.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          )}
        </div>

        <p className="pt-3 border-t border-slate-300 text-[11px] text-slate-600">
          {report.disclaimer}
        </p>
      </div>
    </>
  );
}
