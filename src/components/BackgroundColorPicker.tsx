import { useEffect, useRef, useState } from 'react';
import { Palette, Pipette, RotateCcw, X } from 'lucide-react';
import {
  AdaptiveThemeTokens,
  DEFAULT_BACKGROUND_COLOR,
  hslToRgb,
  hsvToRgb,
  parseAnyColorToHex,
  rgbToHex,
  rgbToHsl,
  rgbToHsv,
} from '../utils/colorTheme.ts';

interface BackgroundColorPickerProps {
  colorHex: string;
  tokens: AdaptiveThemeTokens;
  onChange: (nextHex: string) => void;
  onReset: () => void;
}

type InputTab = 'hex' | 'rgb' | 'hsl';

export function BackgroundColorPicker({
  colorHex,
  tokens,
  onChange,
  onReset,
}: BackgroundColorPickerProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<InputTab>('hex');
  const [hexDraft, setHexDraft] = useState(colorHex);
  const [hexError, setHexError] = useState(false);
  const [hue, setHue] = useState(() => rgbToHsv(tokens.rgb).h);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const spectrumRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    setHexDraft(colorHex);
    setHexError(false);
    const hsv = rgbToHsv(tokens.rgb);
    if (hsv.s > 0) {
      setHue(hsv.h);
    }
  }, [colorHex, tokens.rgb]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        requestAnimationFrame(() =>
          triggerRef.current?.focus({ preventScroll: true })
        );
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const hsv = rgbToHsv(tokens.rgb);
  const hsl = rgbToHsl(tokens.rgb);
  const effectiveHue = hsv.s > 0 ? hsv.h : hue;
  const pureHueHex = rgbToHex(hsvToRgb({ h: effectiveHue, s: 100, v: 100 }));

  const updateFromSpectrumPointer = (clientX: number, clientY: number) => {
    const rect = spectrumRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const s = Math.max(
      0,
      Math.min(100, Math.round(((clientX - rect.left) / rect.width) * 100))
    );
    const v = Math.max(
      0,
      Math.min(100, Math.round((1 - (clientY - rect.top) / rect.height) * 100))
    );
    onChange(rgbToHex(hsvToRgb({ h: effectiveHue, s, v })));
  };

  const handleHexInputChange = (raw: string) => {
    setHexDraft(raw);
    const parsed = parseAnyColorToHex(raw);
    if (parsed) {
      setHexError(false);
      onChange(parsed);
    } else {
      setHexError(raw.trim().length > 0);
    }
  };

  const handleRgbChannel = (channel: 'r' | 'g' | 'b', raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0, Math.min(255, Math.round(num)));
    const next = { ...tokens.rgb, [channel]: clamped };
    onChange(rgbToHex(next));
  };

  const handleHslChannel = (channel: 'h' | 's' | 'l', raw: string) => {
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    const max = channel === 'h' ? 360 : 100;
    const clamped = Math.max(0, Math.min(max, Math.round(num)));
    const next = { ...hsl, [channel]: clamped };
    if (channel === 'h') setHue(clamped % 360);
    onChange(rgbToHex(hslToRgb(next)));
  };

  const isDefault =
    colorHex.toUpperCase() === DEFAULT_BACKGROUND_COLOR.toUpperCase();

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        data-testid="bg-color-picker-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Customize background colour"
        title="Customize background colour"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 h-9 px-2.5 sm:px-3 bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] border border-[var(--pipstine-border)] rounded-lg text-xs font-medium text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2475F5]"
      >
        <Palette
          className="h-4 w-4 text-[var(--pipstine-accent-text)] shrink-0"
          aria-hidden="true"
        />
        <span
          className="w-3.5 h-3.5 rounded-full border border-[var(--pipstine-border-strong)] shrink-0"
          style={{ backgroundColor: colorHex }}
          aria-hidden="true"
        />
        <span className="hidden md:inline">Theme</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Background colour picker"
          data-testid="bg-color-picker-popover"
          className="absolute right-0 mt-2 w-72 sm:w-80 bg-[var(--pipstine-popover-bg)] border border-[var(--pipstine-border-strong)] rounded-xl p-4 shadow-2xl z-50 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--pipstine-border)]">
            <div className="flex items-center gap-2 min-w-0">
              <Palette
                className="h-4 w-4 text-[var(--pipstine-accent-text)] shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-xs font-bold text-[var(--pipstine-text-main)] truncate">
                Background Colour
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close colour picker"
              className="p-1 rounded text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)] hover:bg-[var(--pipstine-control-hover)] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* 2D Saturation / Brightness Spectrum */}
          <div
            ref={spectrumRef}
            data-testid="bg-color-spectrum"
            role="application"
            aria-label="Colour saturation and brightness spectrum"
            onPointerDown={(e) => {
              isDraggingRef.current = true;
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              updateFromSpectrumPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!isDraggingRef.current) return;
              updateFromSpectrumPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              isDraggingRef.current = false;
            }}
            onPointerCancel={() => {
              isDraggingRef.current = false;
            }}
            className="relative w-full h-36 rounded-lg border border-[var(--pipstine-border)] overflow-hidden cursor-crosshair touch-none"
            style={{
              backgroundColor: pureHueHex,
              backgroundImage:
                'linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)',
            }}
          >
            <div
              className="w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.6)] pointer-events-none -translate-x-1/2 -translate-y-1/2 absolute"
              style={{
                left: `${hsv.s}%`,
                top: `${100 - hsv.v}%`,
                backgroundColor: colorHex,
              }}
            />
          </div>

          {/* Hue Slider + Native System Colour Dialog */}
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={0}
              max={360}
              value={effectiveHue}
              aria-label="Hue spectrum slider"
              data-testid="bg-hue-slider"
              onChange={(e) => {
                const nextH = Number(e.target.value);
                setHue(nextH);
                const nextS = hsv.s === 0 ? 60 : hsv.s;
                const nextV = hsv.v === 0 ? 50 : hsv.v;
                onChange(rgbToHex(hsvToRgb({ h: nextH, s: nextS, v: nextV })));
              }}
              className="flex-1 h-3 rounded-full appearance-none cursor-pointer border border-[var(--pipstine-border)]"
              style={{
                background:
                  'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
              }}
            />

            <label
              title="Open system spectrum / eyedropper"
              className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--pipstine-control-bg)] hover:bg-[var(--pipstine-control-hover)] border border-[var(--pipstine-border)] cursor-pointer shrink-0"
            >
              <Pipette
                className="h-3.5 w-3.5 text-[var(--pipstine-text-main)]"
                aria-hidden="true"
              />
              <input
                type="color"
                aria-label="Native background colour input"
                data-testid="bg-native-color-input"
                value={colorHex}
                onChange={(e) => onChange(e.target.value)}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              />
            </label>
          </div>

          {/* Format Mode Tabs: HEX / RGB / HSL */}
          <div className="space-y-2">
            <div
              role="tablist"
              aria-label="Colour format inputs"
              className="grid grid-cols-3 gap-1 p-0.5 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-lg"
            >
              {(['hex', 'rgb', 'hsl'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`h-7 text-[11px] font-semibold uppercase rounded-md transition-colors cursor-pointer ${
                    activeTab === tab
                      ? 'bg-[#2475F5] text-white'
                      : 'text-[var(--pipstine-text-secondary)] hover:text-[var(--pipstine-text-main)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {activeTab === 'hex' && (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-8 h-9 rounded-md border border-[var(--pipstine-border)] shrink-0"
                    style={{ backgroundColor: colorHex }}
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    aria-label="HEX, RGB, or HSL colour value"
                    data-testid="bg-hex-input"
                    value={hexDraft}
                    onChange={(e) => handleHexInputChange(e.target.value)}
                    placeholder="#080D18"
                    className={`flex-1 h-9 px-2.5 bg-[var(--pipstine-control-bg)] border rounded-md text-xs font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5] ${
                      hexError
                        ? 'border-[#E34B59]'
                        : 'border-[var(--pipstine-border)]'
                    }`}
                  />
                </div>
                {hexError && (
                  <p className="text-[11px] text-[var(--pipstine-danger-text)]">
                    Enter a valid HEX (#RRGGBB), rgb(...), or hsl(...) colour.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'rgb' && (
              <div className="grid grid-cols-3 gap-2">
                {(['r', 'g', 'b'] as const).map((ch) => (
                  <div key={ch}>
                    <label className="block text-[10px] font-semibold uppercase text-[var(--pipstine-text-secondary)] mb-0.5">
                      {ch}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={255}
                      aria-label={`RGB ${ch.toUpperCase()} channel`}
                      data-testid={`bg-rgb-${ch}`}
                      value={tokens.rgb[ch]}
                      onChange={(e) => handleRgbChannel(ch, e.target.value)}
                      className="w-full h-9 px-2 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-md text-xs font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                    />
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'hsl' && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[var(--pipstine-text-secondary)] mb-0.5">
                    H°
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={360}
                    aria-label="HSL Hue"
                    data-testid="bg-hsl-h"
                    value={hsl.h}
                    onChange={(e) => handleHslChannel('h', e.target.value)}
                    className="w-full h-9 px-2 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-md text-xs font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[var(--pipstine-text-secondary)] mb-0.5">
                    S%
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label="HSL Saturation"
                    data-testid="bg-hsl-s"
                    value={hsl.s}
                    onChange={(e) => handleHslChannel('s', e.target.value)}
                    className="w-full h-9 px-2 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-md text-xs font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-[var(--pipstine-text-secondary)] mb-0.5">
                    L%
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    aria-label="HSL Lightness"
                    data-testid="bg-hsl-l"
                    value={hsl.l}
                    onChange={(e) => handleHslChannel('l', e.target.value)}
                    className="w-full h-9 px-2 bg-[var(--pipstine-control-bg)] border border-[var(--pipstine-border)] rounded-md text-xs font-mono text-[var(--pipstine-text-main)] focus:outline-none focus:border-[#2475F5]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Contrast Readability & Reset */}
          <div className="pt-2 border-t border-[var(--pipstine-border)] flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[var(--pipstine-text-secondary)] font-mono">
              {tokens.isLight ? 'Light ink-dark' : 'Dark ink-light'} ·{' '}
              {tokens.contrastRatio}:1
            </span>

            <button
              type="button"
              disabled={isDefault}
              onClick={onReset}
              data-testid="bg-color-reset"
              className="inline-flex items-center gap-1 font-semibold text-[var(--pipstine-accent-text)] hover:underline disabled:opacity-45 disabled:no-underline cursor-pointer disabled:cursor-default"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
