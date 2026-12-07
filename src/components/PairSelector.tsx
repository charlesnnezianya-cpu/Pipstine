import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { InstrumentDefinition } from '../domain/types.ts';

interface PairSelectorProps {
  instruments: InstrumentDefinition[];
  value: string;
  onChange: (instrumentId: string) => void;
}

export function PairSelector({
  instruments,
  value,
  onChange,
}: PairSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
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
            setTimeout(() => triggerBtnRef.current?.focus(), 0);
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
      setTimeout(() => searchInputRef.current?.focus(), 0);
    } else {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerBtnRef}
        type="button"
        id="instrument-select"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full h-11 px-3.5 bg-[#161B22] border border-[#262D3B] hover:border-[#343E52] rounded-lg text-left flex items-center justify-between gap-2 focus:outline-none focus:border-blue-500 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-sm font-semibold font-mono text-white whitespace-nowrap">
            {selected?.id ?? value}
          </span>
          {selected && (
            <span className="text-xs text-slate-400 truncate">
              {selected.displayName}
            </span>
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute z-40 mt-1.5 w-full bg-[#12161E] border border-[#2A3242] rounded-lg shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-[#222836]">
            <div className="relative">
              <Search
                className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Search instruments"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search symbol or name..."
                className="w-full h-10 pl-8 pr-3 bg-[#0B0E13] border border-[#252C3A] rounded-md text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <ul
            role="listbox"
            aria-label="Trading instruments"
            className="max-h-60 overflow-y-auto py-1 divide-y divide-[#1A202B]"
          >
            {filtered.length === 0 ? (
              <li className="px-3.5 py-4 text-xs text-slate-400 text-center">
                No matching instruments found.
              </li>
            ) : (
              filtered.map((inst) => {
                const isSelected = inst.id === value;
                return (
                  <li key={inst.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onChange(inst.id);
                        setOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 min-h-[44px] sm:min-h-[40px] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600/15 text-white'
                          : 'hover:bg-[#191F2B] text-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold font-mono text-white">
                          {inst.id}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {inst.displayName}
                        </div>
                      </div>
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 text-blue-400 shrink-0"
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
