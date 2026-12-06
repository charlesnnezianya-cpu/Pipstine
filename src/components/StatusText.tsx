import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { SpecificationStatus } from '../domain/types.ts';

export function SpecStatusLabel({
  status,
}: {
  status: SpecificationStatus | 'missing';
}) {
  switch (status) {
    case 'verified':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Verified
        </span>
      );
    case 'pending_verification':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Pending verification
        </span>
      );
    case 'outdated':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Outdated
        </span>
      );
    case 'unsupported':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Unsupported
        </span>
      );
    case 'missing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Missing specification
        </span>
      );
  }
}

export function ProvenanceLabel({
  type,
}: {
  type:
    | 'calculated'
    | 'user_assumption'
    | 'broker_spec'
    | 'market_data'
    | 'estimated'
    | 'sourced_rate';
}) {
  const map: Record<string, { label: string; cls: string }> = {
    calculated: { label: 'Calculated', cls: 'text-blue-400' },
    user_assumption: { label: 'User assumption', cls: 'text-slate-300' },
    broker_spec: { label: 'Broker spec', cls: 'text-slate-300' },
    market_data: { label: 'Price input', cls: 'text-slate-300' },
    estimated: { label: 'Estimated', cls: 'text-amber-300' },
    sourced_rate: { label: 'Conversion rate', cls: 'text-blue-300' },
  };
  const item = map[type] ?? { label: type, cls: 'text-slate-400' };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${item.cls}`}>
      {item.label}
    </span>
  );
}
