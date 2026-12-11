export interface RgbColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export interface HsvColor {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

export const DEFAULT_BACKGROUND_COLOR = '#080D18';
export const BACKGROUND_COLOR_STORAGE_KEY = 'pipstine.backgroundColor.v1';

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function toHexByte(n: number): string {
  return clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

export function hexToRgb(input: string): RgbColor | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  return null;
}

export function parseRgbString(input: string): RgbColor | null {
  const match = input
    .trim()
    .match(/^rgb\s*\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i) ||
    input.trim().match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
  if (!match) return null;
  const r = Number(match[1]);
  const g = Number(match[2]);
  const b = Number(match[3]);
  if (
    !Number.isInteger(r) ||
    !Number.isInteger(g) ||
    !Number.isInteger(b) ||
    r < 0 ||
    r > 255 ||
    g < 0 ||
    g > 255 ||
    b < 0 ||
    b > 255
  ) {
    return null;
  }
  return { r, g, b };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hNorm = ((h % 360) + 360) % 360;
  const sNorm = clamp(s, 0, 100) / 100;
  const lNorm = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((hNorm / 60) % 2) - 1));
  const m = lNorm - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hNorm < 60) {
    r1 = c;
    g1 = x;
  } else if (hNorm < 120) {
    r1 = x;
    g1 = c;
  } else if (hNorm < 180) {
    g1 = c;
    b1 = x;
  } else if (hNorm < 240) {
    g1 = x;
    b1 = c;
  } else if (hNorm < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const r1 = clamp(r, 0, 255) / 255;
  const g1 = clamp(g, 0, 255) / 255;
  const b1 = clamp(b, 0, 255) / 255;
  const max = Math.max(r1, g1, b1);
  const min = Math.min(r1, g1, b1);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case r1:
      h = (g1 - b1) / d + (g1 < b1 ? 6 : 0);
      break;
    case g1:
      h = (b1 - r1) / d + 2;
      break;
    default:
      h = (r1 - g1) / d + 4;
      break;
  }
  h /= 6;

  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const hNorm = ((h % 360) + 360) % 360;
  const sNorm = clamp(s, 0, 100) / 100;
  const vNorm = clamp(v, 0, 100) / 100;
  const c = vNorm * sNorm;
  const x = c * (1 - Math.abs(((hNorm / 60) % 2) - 1));
  const m = vNorm - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hNorm < 60) {
    r1 = c;
    g1 = x;
  } else if (hNorm < 120) {
    r1 = x;
    g1 = c;
  } else if (hNorm < 180) {
    g1 = c;
    b1 = x;
  } else if (hNorm < 240) {
    g1 = x;
    b1 = c;
  } else if (hNorm < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

export function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const r1 = clamp(r, 0, 255) / 255;
  const g1 = clamp(g, 0, 255) / 255;
  const b1 = clamp(b, 0, 255) / 255;
  const max = Math.max(r1, g1, b1);
  const min = Math.min(r1, g1, b1);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    switch (max) {
      case r1:
        h = (g1 - b1) / d + (g1 < b1 ? 6 : 0);
        break;
      case g1:
        h = (b1 - r1) / d + 2;
        break;
      default:
        h = (r1 - g1) / d + 4;
        break;
    }
    h /= 6;
  }

  return {
    h: Math.round(h * 360) % 360,
    s: max === 0 ? 0 : Math.round((d / max) * 100),
    v: Math.round(max * 100),
  };
}

export function parseHslString(input: string): HslColor | null {
  const match =
    input
      .trim()
      .match(
        /^hsl\s*\(\s*(\d{1,3})\s*,\s*(\d{1,3})%?\s*,\s*(\d{1,3})%?\s*\)$/i
      ) ||
    input
      .trim()
      .match(/^(\d{1,3})\s*,\s*(\d{1,3})%?\s*,\s*(\d{1,3})%?$/);
  if (!match) return null;
  const h = Number(match[1]);
  const s = Number(match[2]);
  const l = Number(match[3]);
  if (
    !Number.isFinite(h) ||
    !Number.isFinite(s) ||
    !Number.isFinite(l) ||
    h < 0 ||
    h > 360 ||
    s < 0 ||
    s > 100 ||
    l < 0 ||
    l > 100
  ) {
    return null;
  }
  return { h: Math.round(h) % 360, s: Math.round(s), l: Math.round(l) };
}

export function parseAnyColorToHex(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const fromHex = hexToRgb(trimmed);
  if (fromHex) return rgbToHex(fromHex);
  const fromRgb = parseRgbString(trimmed);
  if (fromRgb) return rgbToHex(fromRgb);
  const fromHsl = parseHslString(trimmed);
  if (fromHsl) return rgbToHex(hslToRgb(fromHsl));
  return null;
}

/**
 * Computes WCAG 2.1 relative luminance (0 = black, 1 = white).
 */
export function getRelativeLuminance({ r, g, b }: RgbColor): number {
  const toLinear = (channel: number): number => {
    const sRgb = clamp(channel, 0, 255) / 255;
    return sRgb <= 0.03928
      ? sRgb / 12.92
      : Math.pow((sRgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(a: RgbColor, b: RgbColor): number {
  const l1 = getRelativeLuminance(a);
  const l2 = getRelativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function mixRgb(a: RgbColor, b: RgbColor, weightB: number): RgbColor {
  const w = clamp(weightB, 0, 1);
  return {
    r: Math.round(a.r * (1 - w) + b.r * w),
    g: Math.round(a.g * (1 - w) + b.g * w),
    b: Math.round(a.b * (1 - w) + b.b * w),
  };
}

function ensureAccessibleColor(
  candidate: RgbColor,
  background: RgbColor,
  targetInk: RgbColor,
  minContrast: number
): RgbColor {
  if (getContrastRatio(candidate, background) >= minContrast) {
    return candidate;
  }
  let low = 0;
  let high = 1;
  let best = targetInk;
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2;
    const mixed = mixRgb(candidate, targetInk, mid);
    if (getContrastRatio(mixed, background) >= minContrast) {
      best = mixed;
      high = mid;
    } else {
      low = mid;
    }
  }
  return best;
}

export interface AdaptiveThemeTokens {
  hex: string;
  rgb: RgbColor;
  hsl: HslColor;
  isLight: boolean;
  contrastRatio: number;
  cssVariables: Record<string, string>;
}

const DARK_INK_BASE: RgbColor = { r: 11, g: 18, b: 32 }; // #0B1220
const LIGHT_INK_BASE: RgbColor = { r: 244, g: 247, b: 255 }; // #F4F7FF
const PURE_WHITE: RgbColor = { r: 255, g: 255, b: 255 };
const PURE_BLACK: RgbColor = { r: 4, g: 8, b: 16 };

/**
 * Derives a complete accessible surface, ink, border, and semantic accent palette
 * from ANY user-chosen background colour across the full RGB/HEX/HSL space.
 */
export function computeAdaptiveThemeTokens(hexOrAny: string): AdaptiveThemeTokens {
  const normalizedHex =
    parseAnyColorToHex(hexOrAny) ?? DEFAULT_BACKGROUND_COLOR;
  const bgRgb = hexToRgb(normalizedHex) ?? hexToRgb(DEFAULT_BACKGROUND_COLOR)!;
  const hsl = rgbToHsl(bgRgb);

  const darkRatio = getContrastRatio(bgRgb, DARK_INK_BASE);
  const lightRatio = getContrastRatio(bgRgb, LIGHT_INK_BASE);
  const isLight = darkRatio > lightRatio;

  // Choose primary ink maximizing contrast; fall back to pure white/black if needed on mid-luminance hues
  let mainInk = isLight ? DARK_INK_BASE : LIGHT_INK_BASE;
  let contrastRatio = getContrastRatio(bgRgb, mainInk);
  if (contrastRatio < 7) {
    const extremeInk = isLight ? PURE_BLACK : PURE_WHITE;
    if (getContrastRatio(bgRgb, extremeInk) > contrastRatio) {
      mainInk = extremeInk;
      contrastRatio = getContrastRatio(bgRgb, mainInk);
    }
  }

  // Secondary text always targets >= 4.5:1 WCAG AA readability against the chosen background
  const rawSecondary = isLight
    ? { r: 51, g: 65, b: 85 }
    : { r: 155, g: 170, b: 194 };
  const secondaryInk = ensureAccessibleColor(rawSecondary, bgRgb, mainInk, 4.5);

  // Muted text targets >= 3.3:1 readability
  const rawMuted = isLight
    ? { r: 82, g: 96, b: 118 }
    : { r: 116, g: 134, b: 162 };
  const mutedInk = ensureAccessibleColor(rawMuted, bgRgb, mainInk, 3.3);

  // Hairline borders and interactive control fills blended from the active background
  const borderRgb = mixRgb(bgRgb, mainInk, isLight ? 0.16 : 0.17);
  const borderStrongRgb = mixRgb(bgRgb, mainInk, isLight ? 0.28 : 0.30);

  const controlBgRgb = isLight
    ? mixRgb(bgRgb, PURE_WHITE, 0.55)
    : mixRgb(bgRgb, PURE_BLACK, 0.28);
  const controlHoverRgb = mixRgb(controlBgRgb, mainInk, isLight ? 0.06 : 0.08);

  const popoverBgRgb = isLight
    ? mixRgb(bgRgb, PURE_WHITE, 0.88)
    : mixRgb(bgRgb, { r: 14, g: 24, b: 42 }, 0.82);

  // Chart backdrop preserves crisp candlestick contrast without turning into a harsh void
  const chartBgRgb = isLight
    ? mixRgb(bgRgb, { r: 15, g: 23, b: 42 }, 0.92)
    : mixRgb(bgRgb, PURE_BLACK, 0.35);

  // Semantic readable text colors guaranteed >= 4.5:1 against bgRgb
  const accentTextRgb = ensureAccessibleColor(
    isLight ? { r: 29, g: 95, b: 214 } : { r: 117, g: 168, b: 255 },
    bgRgb,
    mainInk,
    4.5
  );
  const dangerTextRgb = ensureAccessibleColor(
    isLight ? { r: 190, g: 24, b: 48 } : { r: 255, g: 130, b: 144 },
    bgRgb,
    mainInk,
    4.5
  );
  const warningTextRgb = ensureAccessibleColor(
    isLight ? { r: 154, g: 96, b: 0 } : { r: 233, g: 185, b: 73 },
    bgRgb,
    mainInk,
    4.5
  );
  const successTextRgb = ensureAccessibleColor(
    isLight ? { r: 18, g: 122, b: 72 } : { r: 34, g: 197, b: 139 },
    bgRgb,
    mainInk,
    4.5
  );

  const cssVariables: Record<string, string> = {
    '--pipstine-bg': normalizedHex,
    '--pipstine-header-bg': `rgba(${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}, 0.88)`,
    '--pipstine-control-bg': rgbToHex(controlBgRgb),
    '--pipstine-control-hover': rgbToHex(controlHoverRgb),
    '--pipstine-popover-bg': rgbToHex(popoverBgRgb),
    '--pipstine-chart-bg': rgbToHex(chartBgRgb),
    '--pipstine-text-main': rgbToHex(mainInk),
    '--pipstine-text-secondary': rgbToHex(secondaryInk),
    '--pipstine-text-muted': rgbToHex(mutedInk),
    '--pipstine-border': rgbToHex(borderRgb),
    '--pipstine-border-strong': rgbToHex(borderStrongRgb),
    '--pipstine-accent-text': rgbToHex(accentTextRgb),
    '--pipstine-danger-text': rgbToHex(dangerTextRgb),
    '--pipstine-warning-text': rgbToHex(warningTextRgb),
    '--pipstine-success-text': rgbToHex(successTextRgb),
  };

  return {
    hex: normalizedHex,
    rgb: bgRgb,
    hsl,
    isLight,
    contrastRatio: Number(contrastRatio.toFixed(2)),
    cssVariables,
  };
}

export function loadSavedBackgroundColor(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_BACKGROUND_COLOR;
    }
    const saved = window.localStorage.getItem(BACKGROUND_COLOR_STORAGE_KEY);
    if (!saved) return DEFAULT_BACKGROUND_COLOR;
    return parseAnyColorToHex(saved) ?? DEFAULT_BACKGROUND_COLOR;
  } catch {
    return DEFAULT_BACKGROUND_COLOR;
  }
}

export function saveBackgroundColor(hexOrAny: string): string {
  const normalized =
    parseAnyColorToHex(hexOrAny) ?? DEFAULT_BACKGROUND_COLOR;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(BACKGROUND_COLOR_STORAGE_KEY, normalized);
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
  return normalized;
}

export function applyBackgroundThemeToDocument(
  hexOrAny: string
): AdaptiveThemeTokens {
  const tokens = computeAdaptiveThemeTokens(hexOrAny);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.style.colorScheme = tokens.isLight ? 'light' : 'dark';
    for (const [varName, value] of Object.entries(tokens.cssVariables)) {
      root.style.setProperty(varName, value);
    }
  }
  return tokens;
}
