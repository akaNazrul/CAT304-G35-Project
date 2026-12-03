import { describe, expect, it } from 'vitest';
import { getCountdown } from './countdown.ts';
import { toTimestamp } from './dates.ts';

describe('getCountdown', () => {
  const now = new Date('2026-12-03T00:00:00.000Z');

  it('marks deadlines under five days as urgent and rounds up partial days', () => {
    const deadline = toTimestamp(new Date(now.getTime() + 2.2 * 86_400_000));
    expect(getCountdown(deadline, now)).toEqual({
      days: 3,
      expired: false,
      urgent: true,
      label: 'D-03 DAYS LEFT',
    });
  });

  it('does not mark deadlines five days away as urgent', () => {
    const deadline = toTimestamp(new Date(now.getTime() + 5 * 86_400_000));
    expect(getCountdown(deadline, now).urgent).toBe(false);
  });

  it('reports a past deadline as expired', () => {
    const deadline = toTimestamp(new Date(now.getTime() - 1));
    expect(getCountdown(deadline, now)).toEqual({
      days: 0,
      expired: true,
      urgent: false,
      label: 'Expired',
    });
  });
});
