import { useEffect, useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import { VerificationReport } from '../domain/types.ts';
import { runVerificationSuite } from '../verification/verificationSuite.ts';
import { INITIAL_EXNESS_SPECS } from '../registry/exnessSpecs.ts';

export function VerificationView() {
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [loading, setLoading] = useState(false);

  const executeSuite = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/verification-report');
      if (res.ok) {
        const data = (await res.json()) as VerificationReport;
        setReport(data);
        return;
      }
    } catch {
      // Fallback to direct deterministic execution if server fetch fails
    } finally {
      setLoading(false);
    }
    setReport(runVerificationSuite(INITIAL_EXNESS_SPECS));
  };

  useEffect(() => {
    executeSuite();
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Independent Calculation Verification Report
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Each test vector compares live engine output against independently hand-calculated mathematical expectations.
          </p>
        </div>

        <button
          type="button"
          onClick={executeSuite}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          {loading ? 'Running Suite...' : 'Run Verification Suite'}
        </button>
      </div>

      {report && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 bg-[#0C1220] border border-slate-800/90 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80">
            <div className="p-4">
              <div className="text-xs text-slate-400">Total Test Vectors</div>
              <div className="mt-1 text-xl font-semibold font-mono text-slate-100">
                {report.totalTests}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Passed</div>
              <div className="mt-1 text-xl font-semibold font-mono text-emerald-400">
                {report.passedTests}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Failed</div>
              <div
                className={`mt-1 text-xl font-semibold font-mono ${
                  report.failedTests > 0 ? 'text-rose-400' : 'text-slate-300'
                }`}
              >
                {report.failedTests}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-400">Engine & Timestamp</div>
              <div className="mt-1 text-xs font-mono text-slate-200">
                {report.engineVersion}
              </div>
              <div className="text-xs font-mono text-slate-400 mt-0.5">
                {report.generatedAt.slice(0, 19).replace('T', ' ')} UTC
              </div>
            </div>
          </div>

          <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-800/80 bg-[#090E1A] text-xs text-slate-400">
                    <th className="py-2.5 px-4 font-medium">ID</th>
                    <th className="py-2.5 px-4 font-medium">Test Name</th>
                    <th className="py-2.5 px-4 font-medium">Expected Result</th>
                    <th className="py-2.5 px-4 font-medium">Actual Result</th>
                    <th className="py-2.5 px-3 font-medium">Spec Version</th>
                    <th className="py-2.5 px-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {report.results.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-800/20 align-top">
                      <td className="py-3 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                        {r.id}
                      </td>
                      <td className="py-3 px-4 min-w-[220px]">
                        <div className="text-xs font-semibold text-slate-100">
                          {r.testName}
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {r.description}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300 min-w-[200px]">
                        {r.expectedSummary}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-200 min-w-[200px]">
                        {r.actualSummary}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-400 whitespace-nowrap">
                        {r.specificationVersion}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {r.passed ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Pass
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Fail
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
