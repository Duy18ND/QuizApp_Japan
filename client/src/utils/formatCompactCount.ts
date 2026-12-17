/**
 * Formats a non-negative count compactly for Vietnamese UI labels.
 * Examples:
 * - 999 -> "999"
 * - 1200 -> "1,2k"
 * - 15300 -> "15k"
 * - 1250000 -> "1,3tr"
 */
function formatUnitWithOneDecimal(tenths: number, suffix: string): string {
  const whole = Math.floor(tenths / 10);
  const frac = tenths % 10;
  return frac === 0 ? `${whole}${suffix}` : `${whole},${frac}${suffix}`;
}

export function formatCompactCount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';

  if (value < 1000) {
    const rounded = Math.round(value);
    if (rounded < 1000) return String(rounded);
    return '1k';
  }

  if (value < 10_000) {
    const tenths = Math.round(value / 100);
    if (tenths >= 100) return '10k';
    return formatUnitWithOneDecimal(tenths, 'k');
  }

  if (value < 1_000_000) {
    const thousands = Math.round(value / 1000);
    if (thousands >= 1000) return '1tr';
    return `${thousands}k`;
  }

  if (value < 10_000_000) {
    const tenths = Math.round(value / 100_000);
    if (tenths >= 100) return '10tr';
    return formatUnitWithOneDecimal(tenths, 'tr');
  }

  if (value < 1_000_000_000) {
    const millions = Math.round(value / 1_000_000);
    if (millions >= 1000) return '1tỷ';
    return `${millions}tr`;
  }

  if (value < 10_000_000_000) {
    const tenths = Math.round(value / 100_000_000);
    if (tenths >= 100) return '10tỷ';
    return formatUnitWithOneDecimal(tenths, 'tỷ');
  }

  return `${Math.round(value / 1_000_000_000)}tỷ`;
}
