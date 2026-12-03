import { describe, expect, it } from 'vitest';
import { canTransitionStatus, getAvailableStatusTransitions } from './statusTransitions.ts';

describe('tracker status transitions', () => {
  it('allows only the next planned status or hiding the item', () => {
    expect(canTransitionStatus('Saved', 'Exploring')).toBe(true);
    expect(canTransitionStatus('Saved', 'Completed')).toBe(false);
    expect(canTransitionStatus('Exploring', 'Not interested')).toBe(true);
  });

  it('does not allow moving on from completed or not interested', () => {
    expect(getAvailableStatusTransitions('Completed')).toEqual([]);
    expect(getAvailableStatusTransitions('Not interested')).toEqual([]);
  });
});
