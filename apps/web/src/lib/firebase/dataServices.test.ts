import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockDb = { name: 'mock-db' };

const firestoreMocks = vi.hoisted(() => ({
  addDoc: vi.fn(),
  collection: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  doc: vi.fn((_db, ...segments) => ({ path: segments.join('/') })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn((n) => ({ type: 'limit', value: n })),
  onSnapshot: vi.fn(),
  orderBy: vi.fn((field, dir) => ({ type: 'orderBy', field, dir })),
  query: vi.fn((col, ...constraints) => ({ col, constraints })),
  serverTimestamp: vi.fn(() => ({ _methodName: 'serverTimestamp' })),
  setDoc: vi.fn(),
  startAfter: vi.fn((cursor) => ({ type: 'startAfter', cursor })),
  Timestamp: class MockTimestamp {
    seconds: number;
    nanoseconds: number;
    constructor(seconds: number, nanoseconds: number) {
      this.seconds = seconds;
      this.nanoseconds = nanoseconds;
    }
    static fromDate(date: Date) {
      const ms = date.getTime();
      return new MockTimestamp(Math.floor(ms / 1000), (ms % 1000) * 1_000_000);
    }
  },
  updateDoc: vi.fn(),
  where: vi.fn((field, op, value) => ({ type: 'where', field, op, value })),
}));

vi.mock('firebase/firestore', () => firestoreMocks);
vi.mock('./client.ts', () => ({
  getFirebaseDb: () => mockDb,
  isFirebaseConfigured: () => true,
}));
// These tests exercise the live Firestore code paths, so placeholder mode is off.
vi.mock('../placeholders/config.js', () => ({ USE_PLACEHOLDERS: false }));

import { moderateOpportunity } from './adminService.ts';
import { fetchCareerPaths, fetchRoadmapProgress, saveRoadmapProgress } from './contentService.ts';
import { fetchPublishedOpportunities, submitOpportunity } from './opportunitiesService.ts';
import { saveOpportunityToTracker, updateTrackerItem } from './trackerService.ts';

describe('Firestore data services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.addDoc.mockResolvedValue({ id: 'new-doc-id' });
    firestoreMocks.setDoc.mockResolvedValue(undefined);
    firestoreMocks.updateDoc.mockResolvedValue(undefined);
  });

  it('fetches paginated published opportunities with hasMore flag', async () => {
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [
        { id: 'o1', data: () => ({ title: 'Hack 1', status: 'published' }) },
        { id: 'o2', data: () => ({ title: 'Hack 2', status: 'published' }) },
        { id: 'o3', data: () => ({ title: 'Hack 3', status: 'published' }) },
      ],
    });

    const page = await fetchPublishedOpportunities({ pageSize: 2, sortBy: 'deadline' });
    expect(page.items).toHaveLength(2);
    expect(page.hasMore).toBe(true);
    expect(page.items[0].id).toBe('o1');
  });

  it('submits an opportunity as pending_review with organizer_submission sourceType', async () => {
    const result = await submitOpportunity(
      {
        title: 'USM Hackathon',
        organizer: 'USM CS Society',
        category: 'Hackathon',
        domainTag: 'AI',
        locationType: 'Hybrid',
        locationDetail: 'Penang',
        costType: 'Free',
        difficulty: 'Beginner',
        deadline: '2027-01-15',
        externalUrl: 'https://example.com/hack',
        description: 'Build a useful student project in 48 hours.',
      },
      'student-1',
    );

    expect(result).toEqual({ id: 'new-doc-id', status: 'pending_review' });
    expect(firestoreMocks.addDoc).toHaveBeenCalledWith(
      { path: 'opportunities' },
      expect.objectContaining({
        status: 'pending_review',
        sourceType: 'organizer_submission',
        submittedByUid: 'student-1',
      }),
    );
  });

  it('saves opportunity snapshot to userTrackers and updates tracker fields', async () => {
    await saveOpportunityToTracker('u1', {
      id: 'opp-1',
      title: 'CTF Quals',
      organizer: 'Sec Club',
      category: 'CTF',
      domainTag: 'Cybersecurity',
      locationType: 'Remote',
      locationDetail: 'Online',
      costType: 'Free',
      difficulty: 'Beginner',
      deadline: { seconds: 1_800_000_000, nanoseconds: 0 },
      externalUrl: 'https://example.com/ctf',
      description: 'Security competition.',
      sourceType: 'admin',
      status: 'published',
      submittedByUid: 'admin-1',
      updatedAt: { seconds: 1_700_000_000, nanoseconds: 0 },
    });

    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'userTrackers/u1/items/opp-1' },
      expect.objectContaining({
        opportunityId: 'opp-1',
        participationStatus: 'Saved',
        opportunitySnapshot: expect.objectContaining({ title: 'CTF Quals' }),
      }),
      { merge: true },
    );

    await updateTrackerItem('u1', 'opp-1', {
      participationStatus: 'Registered',
      personalNotes: 'Team formed',
      reminderDate: '2027-01-01',
    });

    expect(firestoreMocks.setDoc).toHaveBeenLastCalledWith(
      { path: 'userTrackers/u1/items/opp-1' },
      expect.objectContaining({
        participationStatus: 'Registered',
        personalNotes: 'Team formed',
      }),
      { merge: true },
    );
  });

  it('reads careerPaths and reads/writes userRoadmapProgress', async () => {
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [{ data: () => ({ slug: 'cybersecurity', title: 'Cybersecurity', stages: [] }) }],
    });
    firestoreMocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ completedStageIds: ['cybersecurity-1'] }),
    });

    const paths = await fetchCareerPaths();
    const completed = await fetchRoadmapProgress('u1');
    await saveRoadmapProgress('u1', ['cybersecurity-1', 'cybersecurity-2']);

    expect(paths).toHaveLength(1);
    expect(completed).toEqual(['cybersecurity-1']);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      { path: 'userRoadmapProgress/u1' },
      expect.objectContaining({ completedStageIds: ['cybersecurity-1', 'cybersecurity-2'] }),
      { merge: true },
    );
  });

  it('moderates opportunities and records immutable auditLogs', async () => {
    await moderateOpportunity(
      { uid: 'admin-1', email: 'admin@usm.my' },
      'opp-pending-01',
      'published',
      'APPROVE_SUBMISSION',
    );

    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      { path: 'opportunities/opp-pending-01' },
      expect.objectContaining({ status: 'published' }),
    );
    expect(firestoreMocks.addDoc).toHaveBeenCalledWith(
      { path: 'auditLogs' },
      expect.objectContaining({
        adminUid: 'admin-1',
        adminEmail: 'admin@usm.my',
        action: 'APPROVE_SUBMISSION',
        targetCollection: 'opportunities',
        targetId: 'opp-pending-01',
      }),
    );
  });
});
