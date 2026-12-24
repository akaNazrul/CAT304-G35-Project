import { describe, expect, it } from 'vitest';
import { formatDeadlineDateInput, parseDeadlineDateInput, toTimestamp } from './dates.ts';

describe('MYT deadline date helpers', () => {
  it('round-trips YYYY-MM-DD as end-of-day MYT (UTC+8) without shifting dates', () => {
    const parsed = parseDeadlineDateInput('2027-08-15');
    expect(parsed.toISOString()).toBe('2027-08-15T15:59:00.000Z');
    expect(formatDeadlineDateInput(toTimestamp(parsed))).toBe('2027-08-15');
  });

  it('formats UTC midnight-MYT timestamps to the expected Malaysian calendar day', () => {
    const ts = toTimestamp(new Date('2027-03-15T16:00:00.000Z'));
    expect(formatDeadlineDateInput(ts)).toBe('2027-03-16');
  });
});
