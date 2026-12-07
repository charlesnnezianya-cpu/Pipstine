import Decimal from 'decimal.js';

Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -30,
  toExpPos: 30,
});

export function parsePositiveDecimal(
  val: string | undefined | null
): Decimal | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  try {
    const d = new Decimal(trimmed);
    return d.isFinite() && d.gt(0) ? d : null;
  } catch {
    return null;
  }
}

export function parseNonNegativeDecimal(
  val: string | undefined | null
): Decimal | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  try {
    const d = new Decimal(trimmed);
    return d.isFinite() && d.gte(0) ? d : null;
  } catch {
    return null;
  }
}

export default Decimal;
