import { useEffect, useState } from 'react';
import { ArrowUpRight, Copy, Database, Download, Trash2 } from 'lucide-react';
import { CalculationInput, SavedCalculationRecord } from '../domain/types.ts';
import { EXNESS_ACCOUNT_TYPES } from '../registry/exnessSpecs.ts';

interface HistorySchemaViewProps {
  historyVersion: number;
  onLoadCalculation: (input: CalculationInput) => void;
}

const SCHEMA_TABLES = [
  'brokers',
  'account_types',
  'platforms',
  'instruments',
  'instrument_specs',
  'commission_rules',
  'margin_rules',
  'currency_rates',
  'data_sources',
  'specification_versions',
  'calculation_records',
  'verification_tests',
];

export function HistorySchemaView({
  historyVersion,
  onLoadCalculation,
}: HistorySchemaViewProps) {
  const [records, setRecords] = useState<SavedCalculationRecord[]>([]);
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [sqlSchema, setSqlSchema] = useState('');
  const [loading, setLoading] = useState(true);
  const [copiedSql, setCopiedSql] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [calcRes, schemaRes] = await Promise.all([
        fetch('/api/calculations'),
        fetch('/api/schema'),
      ]);
      if (calcRes.ok) {
        const calcData = await calcRes.json();
        setRecords(calcData.records ?? []);
        setSupabaseConfigured(Boolean(calcData.supabaseStatus?.configured));
      }
      if (schemaRes.ok) {
        const schemaData = await schemaRes.json();
        setSqlSchema(schemaData.sql ?? '');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [historyVersion]);

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/calculations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setRecords((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const handleCopySql = async () => {
    if (!sqlSchema) return;
    await navigator.clipboard.writeText(sqlSchema);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 1800);
  };

  const handleDownloadSql = () => {
    if (!sqlSchema) return;
    const blob = new Blob([sqlSchema], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pipstine_supabase_schema.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Saved Calculations */}
      <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Saved Calculation Records
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Storage backend:{' '}
              <span className="font-mono text-slate-200">
                {supabaseConfigured
                  ? 'Supabase PostgreSQL (connected)'
                  : 'Local server session store (configure SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY for PostgreSQL persistence)'}
              </span>
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {records.length} record{records.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Loading calculation history...
          </div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No saved calculation records yet. Click &quot;Save Calculation&quot; in the top bar from the Calculator workspace to log a verified snapshot.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 bg-[#090E1A] text-xs text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Timestamp</th>
                  <th className="py-2.5 px-3 font-medium">Account / Instrument</th>
                  <th className="py-2.5 px-3 font-medium">Entry / SL</th>
                  <th className="py-2.5 px-3 font-medium text-right">Lots</th>
                  <th className="py-2.5 px-3 font-medium text-right">Est. Loss</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-800/20">
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 whitespace-nowrap">
                      {rec.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-xs font-semibold text-slate-100">
                        {rec.input.instrumentId} ·{' '}
                        {rec.input.direction === 'long' ? 'Long' : 'Short'}
                      </div>
                      <div className="text-xs text-slate-400">
                        {EXNESS_ACCOUNT_TYPES[rec.input.accountTypeId].name} ·{' '}
                        {rec.input.platformId}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-300">
                      {rec.input.entryPrice} / {rec.input.stopLossPrice}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-white">
                      {rec.result.output?.recommendedLots ?? '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-slate-200">
                      {rec.result.output
                        ? `${rec.result.output.finalEstimatedLossAtSlAccount} ${rec.input.accountCurrency}`
                        : '—'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => onLoadCalculation(rec.input)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                      >
                        Load
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(rec.id)}
                        aria-label={`Delete calculation ${rec.id}`}
                        className="inline-flex items-center text-xs text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Supabase PostgreSQL Architecture Schema */}
      <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Database
              className="h-4 w-4 text-blue-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Supabase PostgreSQL Schema (12 Domain Tables)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5 font-mono">
                {SCHEMA_TABLES.join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#131B2E] hover:bg-slate-800 border border-slate-700/80 rounded-md transition-colors whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              {copiedSql ? 'Copied SQL' : 'Copy SQL'}
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download .sql
            </button>
          </div>
        </div>

        <pre className="p-5 text-xs font-mono text-slate-300 overflow-x-auto max-h-[420px] bg-[#080D18] leading-relaxed">
          {sqlSchema}
        </pre>
      </div>
    </div>
  );
}
