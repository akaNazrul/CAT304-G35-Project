import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

export const AI_RATE_LIMIT_PER_HOUR = 20;
const HOUR_MS = 3_600_000;

/**
 * Atomically enforces a fixed-window per-user rate limit in rateLimits/{uid}.
 * Throws resource-exhausted when the caller exceeds maxRequests in the current window.
 */
export async function checkAndIncrementRateLimit(
  db: Firestore,
  uid: string,
  maxRequests = AI_RATE_LIMIT_PER_HOUR,
  windowMs = HOUR_MS,
  nowMs = Date.now(),
): Promise<{ remaining: number }> {
  const ref = db.collection('rateLimits').doc(uid);

  return db.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    const data = snap.data() as { windowStart?: Timestamp; count?: number } | undefined;
    const windowStartMs = data?.windowStart?.toMillis() ?? 0;
    const withinWindow = snap.exists && nowMs - windowStartMs < windowMs;
    const currentCount = withinWindow ? (data?.count ?? 0) : 0;

    if (currentCount >= maxRequests) {
      throw new HttpsError(
        'resource-exhausted',
        'Hourly question limit reached (20 requests per hour). Try again shortly.',
      );
    }

    const nextCount = currentCount + 1;
    transaction.set(ref, {
      windowStart: withinWindow ? data!.windowStart : Timestamp.fromMillis(nowMs),
      count: nextCount,
    });

    return { remaining: Math.max(0, maxRequests - nextCount) };
  });
}
