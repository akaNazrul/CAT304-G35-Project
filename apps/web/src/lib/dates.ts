import type { Timestamp } from '../types/schema.ts';

const MYT_OFFSET_MS = 8 * 3_600_000;

export function toTimestamp(date: Date): Timestamp {
  const milliseconds = date.getTime();
  return {
    seconds: Math.floor(milliseconds / 1000),
    nanoseconds: (milliseconds % 1000) * 1_000_000,
  };
}

export function fromTimestamp(timestamp: Timestamp): Date {
  return new Date(timestamp.seconds * 1000 + timestamp.nanoseconds / 1_000_000);
}

/** Formats a Timestamp as YYYY-MM-DD in MYT (UTC+8) so date inputs do not shift across time zones. */
export function formatDeadlineDateInput(timestamp?: Timestamp | null): string {
  const seconds = timestamp?.seconds;
  const ms = typeof seconds === 'number' ? seconds * 1000 : Date.now() + 14 * 86_400_000;
  return new Date(ms + MYT_OFFSET_MS).toISOString().slice(0, 10);
}

/** Parses a YYYY-MM-DD string as end-of-day MYT (23:59:00+08:00). */
export function parseDeadlineDateInput(dateString: string): Date {
  return new Date(`${dateString}T23:59:00+08:00`);
}
