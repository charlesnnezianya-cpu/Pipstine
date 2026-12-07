import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  value: string;
  label: string;
  testId?: string;
}

export async function writeTextToClipboard(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === 'function'
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy hidden-textarea copy
  }

  try {
    if (typeof document === 'undefined') return false;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({ value, label, testId }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const ok = await writeTextToClipboard(value);
    if (!ok) return;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    setCopied(true);
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1800);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy ${label}`}
      data-testid={testId}
      className={`inline-flex items-center gap-1 h-7 px-1.5 rounded border text-[11px] font-medium transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        copied
          ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
          : 'bg-[#161B22] border-[#262D3B] text-slate-400 hover:text-slate-100 hover:border-[#343E52]'
      }`}
    >
      {copied ? (
        <>
          <Check className="h-3 w-3 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>Copied</span>
        </>
      ) : (
        <Copy className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
    </button>
  );
}
