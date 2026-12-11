import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  Coins,
  Layers,
  Search,
} from 'lucide-react';
import { AssetCategory, InstrumentDefinition } from '../domain/types.ts';

interface PairSelectorProps {
  instruments: InstrumentDefinition[];
  value: string;
  onChange: (instrumentId: string) => void;
}

function getInstrumentIcon(category: AssetCategory) {
  switch (category) {
    case 'forex':
      return <ArrowLeftRight className="h-3.5 w-3.5 text-[#2475F5] shrink-0" aria-hidden="true" />;
    case 'metals':
      return <Coins className="h-3.5 w-3.5 text-[#9BAAC2] shrink-0" aria-hidden="true" />;
    case 'indices':
      return <ChartNoAxesCombined className="h-3.5 w-3.5 text-[#9BAAC2] shrink-0" aria-hidden="true" />;
    case 'energy':
    case 'commodities':
      return <Layers className="h-3.5 w-3.5 text-[#9BAAC2] shrink-0" aria-hidden="true" />;
    default:
      return <ChartNoAxesCombined className="h-3.5 w-3.5 text-[#9BAAC2] shrink-0" aria-hidden="true" />;
  }
}

export function PairSelector({
  instruments,
  value,
  onChange,
}: PairSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected = instruments.find((i) => i.id === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return instruments;
    return instruments.filter(
      (i) =>
        i.id.toLowerCase().includes(q) ||
        i.symbol.toLowerCase().includes(q) ||
        i.displayName.toLowerCase().includes(q) ||
        i.baseCurrency.toLowerCase().includes(q) ||
        i.quoteCurrency.toLowerCase().includes(q)
    );
  }, [instruments, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen((wasOpen) => {
          if (wasOpen) {
            requestAnimationFrame(() =>
              triggerBtnRef.current?.focus({ preventScroll: true })
            );
          }
          return false;
        });
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (open) {
      const idx = filtered.findIndex((i) => i.id === value);
      setActiveIndex(idx >= 0 ? idx : 0);
      const id = requestAnimationFrame(() =>
        searchInputRef.current?.focus({ preventScroll: true })
      );
      return () => cancelAnimationFrame(id);
    } else {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerBtnRef}
        type="button"
        id="instrument-select"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full h-11 px-3.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] hover:border-[var(--pipstine-border-strong)] rounded-lg text-left flex items-center justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {selected && getInstrumentIcon(selected.category)}
          <span className="text-sm font-semibold font-mono text-[var(--pipstine-text-main)] whitespace-nowrap">
            {selected?.id ?? value}
          </span>
          {selected && (
            <span className="text-xs text-[var(--pipstine-text-secondary)] truncate">
              {selected.displayName}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 text-[var(--pipstine-text-secondary)] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute z-40 mt-1.5 w-full bg-[var(--pipstine-popover-bg)] border border-[var(--pipstine-border-strong)] rounded-lg shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-[var(--pipstine-border)]">
            <div className="relative">
              <Search
                className="h-3.5 w-3.5 text-[var(--pipstine-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Search instruments"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && filtered.length > 0) {
                    e.preventDefault();
                    setActiveIndex((idx) => (idx + 1) % filtered.length);
                  } else if (e.key === 'ArrowUp' && filtered.length > 0) {
                    e.preventDefault();
                    setActiveIndex((idx) => (idx - 1 + filtered.length) % filtered.length);
                  } else if (e.key === 'Enter' && filtered.length > 0) {
                    e.preventDefault();
                    const picked = filtered[activeIndex] ?? filtered[0];
                    if (picked) {
                      onChange(picked.id);
                      setOpen(false);
                      requestAnimationFrame(() =>
                        triggerBtnRef.current?.focus({ preventScroll: true })
                      );
                    }
                  }
                }}
                placeholder="Search symbol or name..."
                className="w-full h-9 pl-8 pr-3 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-md text-xs text-[var(--pipstine-text-main)] placeholder:text-[var(--pipstine-text-muted)] focus:outline-none focus:border-[#2475F5]"
              />
            </div>
          </div>

          <ul
            role="listbox"
            aria-label="Trading instruments"
            className="max-h-60 overflow-y-auto py-1 divide-y divide-[var(--pipstine-border)]"
          >
            {filtered.length === 0 ? (
              <li className="px-3.5 py-4 text-xs text-[var(--pipstine-text-secondary)] text-center">
                No matching instruments found.
              </li>
            ) : (
              filtered.map((inst, idx) => {
                const isSelected = inst.id === value;
                const isHighlighted = idx === activeIndex;
                return (
                  <li key={inst.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onChange(inst.id);
                        setOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 min-h-[44px] sm:min-h-[40px] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#2475F5]/18 text-[var(--pipstine-text-main)]'
                          : isHighlighted
                            ? 'bg-[var(--pipstine-control-hover)] text-[var(--pipstine-text-main)]'
                            : 'hover:bg-[var(--pipstine-control-hover)] text-[var(--pipstine-text-secondary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {getInstrumentIcon(inst.category)}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold font-mono text-[var(--pipstine-text-main)]">
                            {inst.id}
                          </div>
                          <div className="text-[11px] text-[var(--pipstine-text-secondary)] truncate">
                            {inst.displayName}
                          </div>
                        </div>
                      </div>
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 text-[#2475F5] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
