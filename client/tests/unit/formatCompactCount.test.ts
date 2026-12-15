import { describe, expect, it } from 'vitest';
import { formatCompactCount } from '../../src/utils/formatCompactCount';

describe('formatCompactCount', () => {
  it('matches required examples', () => {
    expect(formatCompactCount(999)).toBe('999');
    expect(formatCompactCount(1200)).toBe('1,2k');
    expect(formatCompactCount(15300)).toBe('15k');
    expect(formatCompactCount(1250000)).toBe('1,3tr');
  });

  it('handles zero, negative, and non-finite inputs safely', () => {
    expect(formatCompactCount(0)).toBe('0');
    expect(formatCompactCount(-12)).toBe('0');
    expect(formatCompactCount(Number.NaN)).toBe('0');
    expect(formatCompactCount(Number.POSITIVE_INFINITY)).toBe('0');
    expect(formatCompactCount(Number.NEGATIVE_INFINITY)).toBe('0');
  });

  it('formats small counts under 1000 as plain integers', () => {
    expect(formatCompactCount(1)).toBe('1');
    expect(formatCompactCount(42)).toBe('42');
    expect(formatCompactCount(999.4)).toBe('999');
    expect(formatCompactCount(999.5)).toBe('1k');
  });

  it('formats thousands cleanly without trailing ,0 and promotes boundary values', () => {
    expect(formatCompactCount(1000)).toBe('1k');
    expect(formatCompactCount(1049)).toBe('1k');
    expect(formatCompactCount(1050)).toBe('1,1k');
    expect(formatCompactCount(9949)).toBe('9,9k');
    expect(formatCompactCount(9950)).toBe('10k');
    expect(formatCompactCount(15500)).toBe('16k');
    expect(formatCompactCount(999499)).toBe('999k');
    expect(formatCompactCount(999500)).toBe('1tr');
  });

  it('formats millions and billions cleanly', () => {
    expect(formatCompactCount(1_000_000)).toBe('1tr');
    expect(formatCompactCount(2_040_000)).toBe('2tr');
    expect(formatCompactCount(9_950_000)).toBe('10tr');
    expect(formatCompactCount(15_300_000)).toBe('15tr');
    expect(formatCompactCount(999_500_000)).toBe('1tỷ');
    expect(formatCompactCount(1_250_000_000)).toBe('1,3tỷ');
  });
});
