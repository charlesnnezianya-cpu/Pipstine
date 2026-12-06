import { useState } from 'react';
import { Check, Edit3, Search } from 'lucide-react';
import {
  AccountTypeId,
  InstrumentSpecification,
  SpecificationStatus,
} from '../domain/types.ts';
import { EXNESS_ACCOUNT_TYPES } from '../registry/exnessSpecs.ts';
import { getInstrumentById } from '../registry/instruments.ts';
import { SpecStatusLabel } from './StatusText.tsx';

interface BrokerSpecsViewProps {
  specs: InstrumentSpecification[];
  onSpecUpdated: (updated: InstrumentSpecification) => void;
}

export function BrokerSpecsView({
  specs,
  onSpecUpdated,
}: BrokerSpecsViewProps) {
  const [accountFilter, setAccountFilter] = useState<AccountTypeId | 'all'>(
    'exness_standard'
  );
  const [statusFilter, setStatusFilter] = useState<SpecificationStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(null);

  const [editStatus, setEditStatus] = useState<SpecificationStatus>('verified');
  const [editSource, setEditSource] = useState('');
  const [editSourceUrl, setEditSourceUrl] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editContractSize, setEditContractSize] = useState('');
  const [editTickSize, setEditTickSize] = useState('');
  const [editDefaultSpread, setEditDefaultSpread] = useState('');
  const [editCommission, setEditCommission] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const filteredSpecs = specs.filter((s) => {
    if (accountFilter !== 'all' && s.accountTypeId !== accountFilter) return false;
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const inst = getInstrumentById(s.instrumentId);
      return (
        s.instrumentId.toLowerCase().includes(q) ||
        (inst?.displayName.toLowerCase().includes(q) ?? false) ||
        Object.values(s.platformSymbols).some((sym) =>
          sym?.toLowerCase().includes(q)
        )
      );
    }
    return true;
  });

  const selectedSpec = specs.find((s) => s.id === selectedSpecId) ?? null;

  const openEditor = (spec: InstrumentSpecification) => {
    setSelectedSpecId(spec.id);
    setEditStatus(spec.status);
    setEditSource(spec.source);
    setEditSourceUrl(spec.sourceUrl ?? '');
    setEditNotes(spec.verificationNotes ?? '');
    setEditContractSize(spec.contractSize ?? '');
    setEditTickSize(spec.tickSize ?? '');
    setEditDefaultSpread(spec.defaultSpreadTicks ?? '');
    setEditCommission(spec.commissionRule.amount);
    setSaveMessage(null);
  };

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSpec) return;

    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch(
        `/api/specs/${encodeURIComponent(selectedSpec.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            specId: selectedSpec.id,
            status: editStatus,
            source: editSource,
            sourceUrl: editSourceUrl,
            verificationNotes: editNotes,
            contractSize: editContractSize === '' ? null : editContractSize,
            tickSize: editTickSize === '' ? null : editTickSize,
            defaultSpreadTicks: editDefaultSpread === '' ? null : editDefaultSpread,
            commissionAmount: editCommission,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setSaveMessage(
          data.error || 'Failed to update specification verification record.'
        );
        return;
      }
      onSpecUpdated(data.spec);
      setSaveMessage('Specification record updated with timestamp.');
    } catch {
      setSaveMessage('Network error updating specification.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Account Comparison Matrix */}
      <div className="bg-[#0C1220] border border-slate-800/90 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800/80">
          <h2 className="text-sm font-semibold text-slate-100">
            Exness Account Profiles & Structural Differences
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Each account type maintains independent contract sizes, symbol mappings, commission schedules, and supported asset coverage.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800/80 bg-[#090E1A] text-xs text-slate-400">
                <th className="py-2.5 px-5 font-medium">Account Type</th>
                <th className="py-2.5 px-4 font-medium">Platforms</th>
                <th className="py-2.5 px-4 font-medium">Currencies</th>
                <th className="py-2.5 px-4 font-medium">Lot Scaling</th>
                <th className="py-2.5 px-5 font-medium">Commission Model</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {Object.values(EXNESS_ACCOUNT_TYPES).map((acct) => (
                <tr key={acct.id} className="hover:bg-slate-800/20">
                  <td className="py-3 px-5 font-semibold text-slate-100 whitespace-nowrap">
                    {acct.name}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-300">
                    {acct.supportedPlatforms.join(', ')}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-300">
                    {acct.supportedAccountCurrencies.join(', ')}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-300">
                    {acct.isCentAccount
                      ? 'Cent lots (1,000 FX base units)'
                      : 'Standard lots (100,000 FX base units)'}
                  </td>
                  <td className="py-3 px-5 text-xs text-slate-400">
                    {acct.commissionModelSummary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter Toolbar + Specification Registry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${selectedSpec ? 'lg:col-span-8' : 'lg:col-span-12'} bg-[#0C1220] border border-slate-800/90 rounded-lg overflow-hidden`}
        >
          <div className="p-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by account type"
                value={accountFilter}
                onChange={(e) =>
                  setAccountFilter(e.target.value as AccountTypeId | 'all')
                }
                className="h-9 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Exness Accounts</option>
                {Object.values(EXNESS_ACCOUNT_TYPES).map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by verification status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as SpecificationStatus | 'all')
                }
                className="h-9 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-xs text-slate-200 focus:outline-none focus:border-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="verified">Verified</option>
                <option value="pending_verification">Pending verification</option>
                <option value="outdated">Outdated</option>
                <option value="unsupported">Unsupported</option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search symbol or instrument..."
                className="w-full h-9 pl-8 pr-3 bg-[#080D18] border border-slate-700/80 rounded-md text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 bg-[#090E1A] text-xs text-slate-400">
                  <th className="py-2.5 px-4 font-medium">Instrument</th>
                  <th className="py-2.5 px-3 font-medium">Account</th>
                  <th className="py-2.5 px-3 font-medium">MT4 / MT5</th>
                  <th className="py-2.5 px-3 font-medium text-right">Contract</th>
                  <th className="py-2.5 px-3 font-medium text-right">Tick</th>
                  <th className="py-2.5 px-3 font-medium text-right">Max Lev</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredSpecs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="py-8 text-center text-sm text-slate-400"
                    >
                      No instrument specifications match your current filter.
                    </td>
                  </tr>
                ) : (
                  filteredSpecs.map((spec) => (
                    <tr
                      key={spec.id}
                      className={`hover:bg-slate-800/20 ${
                        selectedSpecId === spec.id ? 'bg-blue-950/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-100 whitespace-nowrap">
                        {spec.instrumentId}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-300 whitespace-nowrap">
                        {EXNESS_ACCOUNT_TYPES[spec.accountTypeId].name}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-400 whitespace-nowrap">
                        {spec.platformSymbols.MT4 ?? '—'} /{' '}
                        {spec.platformSymbols.MT5 ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-200">
                        {spec.contractSize ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-200">
                        {spec.tickSize ?? '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-slate-300">
                        1:{spec.marginRule.maxLeverage}
                      </td>
                      <td className="py-2.5 px-3">
                        <SpecStatusLabel status={spec.status} />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditor(spec)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          Inspect / Verify
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Inline Verification Editor */}
        {selectedSpec && (
          <form
            onSubmit={handleSaveVerification}
            className="lg:col-span-4 bg-[#0C1220] border border-slate-800/90 rounded-lg p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Verify {selectedSpec.instrumentId}
                </h3>
                <p className="text-xs text-slate-400">
                  {EXNESS_ACCOUNT_TYPES[selectedSpec.accountTypeId].name} ·{' '}
                  <span className="font-mono">{selectedSpec.version}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSpecId(null)}
                className="text-xs text-slate-400 hover:text-slate-200"
              >
                Close
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="spec-status"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Verification Status
                </label>
                <select
                  id="spec-status"
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as SpecificationStatus)
                  }
                  className="w-full h-9 px-3 bg-[#080D18] border border-slate-700/80 rounded-md text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                >
                  <option value="verified">Verified (requires source)</option>
                  <option value="pending_verification">Pending verification</option>
                  <option value="outdated">Outdated</option>
                  <option value="unsupported">Unsupported</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="spec-contract"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    Contract Size
                  </label>
                  <input
                    id="spec-contract"
                    type="text"
                    value={editContractSize}
                    onChange={(e) => setEditContractSize(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#080D18] border border-slate-700/80 rounded text-xs font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="spec-tick"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    Tick Size
                  </label>
                  <input
                    id="spec-tick"
                    type="text"
                    value={editTickSize}
                    onChange={(e) => setEditTickSize(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#080D18] border border-slate-700/80 rounded text-xs font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="spec-spread"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    Default Spread (ticks)
                  </label>
                  <input
                    id="spec-spread"
                    type="text"
                    value={editDefaultSpread}
                    onChange={(e) => setEditDefaultSpread(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#080D18] border border-slate-700/80 rounded text-xs font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="spec-comm"
                    className="block text-xs text-slate-400 mb-1"
                  >
                    Commission ({selectedSpec.commissionRule.currency})
                  </label>
                  <input
                    id="spec-comm"
                    type="text"
                    value={editCommission}
                    onChange={(e) => setEditCommission(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#080D18] border border-slate-700/80 rounded text-xs font-mono text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="spec-source"
                  className="block text-xs text-slate-300 mb-1"
                >
                  Authoritative Source Reference
                </label>
                <input
                  id="spec-source"
                  type="text"
                  required
                  value={editSource}
                  onChange={(e) => setEditSource(e.target.value)}
                  className="w-full h-9 px-2.5 bg-[#080D18] border border-slate-700/80 rounded text-xs text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="spec-url"
                  className="block text-xs text-slate-400 mb-1"
                >
                  Source URL (Optional)
                </label>
                <input
                  id="spec-url"
                  type="url"
                  value={editSourceUrl}
                  onChange={(e) => setEditSourceUrl(e.target.value)}
                  className="w-full h-9 px-2.5 bg-[#080D18] border border-slate-700/80 rounded text-xs text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="spec-notes"
                  className="block text-xs text-slate-300 mb-1"
                >
                  Verification Record Notes
                </label>
                <textarea
                  id="spec-notes"
                  required
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full p-2.5 bg-[#080D18] border border-slate-700/80 rounded text-xs text-slate-100"
                />
              </div>
            </div>

            {saveMessage && (
              <p className="text-xs text-blue-300">{saveMessage}</p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-md transition-colors disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Saving Verification...' : 'Save Specification Record'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
