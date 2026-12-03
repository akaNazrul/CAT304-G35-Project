import type { ParticipationStatus } from '../types/schema.ts';

const transitions: Record<ParticipationStatus, ParticipationStatus[]> = {
  Saved: ['Exploring', 'Not interested'],
  Exploring: ['Planning to apply', 'Not interested'],
  'Planning to apply': ['Registered', 'Not interested'],
  Registered: ['Completed', 'Not interested'],
  Completed: [],
  'Not interested': [],
};

export function canTransitionStatus(
  current: ParticipationStatus,
  next: ParticipationStatus,
): boolean {
  return transitions[current].includes(next);
}

export function getAvailableStatusTransitions(
  current: ParticipationStatus,
): ParticipationStatus[] {
  return [...transitions[current]];
}
