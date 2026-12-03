import type { Timestamp } from '../types/schema.ts';
import { fromTimestamp } from './dates.ts';

export interface Countdown {
  days: number;
  expired: boolean;
  urgent: boolean;
  label: string;
}

export function getCountdown(deadline: Timestamp, now = new Date()): Countdown {
  const milliseconds = fromTimestamp(deadline).getTime() - now.getTime();
  if (milliseconds < 0) {
    return { days: 0, expired: true, urgent: false, label: 'Expired' };
  }

  const days = Math.ceil(milliseconds / 86_400_000);
  return {
    days,
    expired: false,
    urgent: days < 5,
    label: `D-${String(days).padStart(2, '0')} DAYS LEFT`,
  };
}
