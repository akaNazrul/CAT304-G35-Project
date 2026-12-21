/**
 * Firestore Security Rules test specification (run with Firebase Emulator Suite + @firebase/rules-unit-testing).
 * Covers PRD Section 11.2 & Section 14 requirements for opportunities, newsAndOss, auditLogs, userTrackers, and users.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'cs-careerprep-rules-test';
const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');

let testEnv: Awaited<ReturnType<typeof initializeTestEnvironment>>;

const validSubmission = (uid: string) => ({
  title: 'USM Security Hackathon 2027',
  organizer: 'USM CS Society',
  category: 'Hackathon',
  domainTag: 'Cybersecurity',
  locationType: 'Hybrid',
  locationDetail: 'Penang',
  costType: 'Free',
  difficulty: 'Beginner',
  deadline: Timestamp.fromDate(new Date('2027-06-01T12:00:00Z')),
  externalUrl: 'https://example.com/usm-hack',
  description: 'A student cybersecurity hackathon open to Malaysian CS undergraduates.',
  sourceType: 'organizer_submission',
  status: 'pending_review',
  submittedByUid: uid,
  updatedAt: Timestamp.now(),
});

describe('Firestore Security Rules', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'opportunities', 'draft-1'), {
        ...validSubmission('admin-1'),
        sourceType: 'web_scraper',
        status: 'draft',
      });
      await setDoc(doc(db, 'opportunities', 'pub-1'), {
        ...validSubmission('admin-1'),
        sourceType: 'admin',
        status: 'published',
      });
      await setDoc(doc(db, 'newsAndOss', 'news-draft'), {
        entryType: 'news',
        title: 'Draft Tech Update',
        summary: 'Draft summary waiting for admin publication.',
        techTags: ['AI'],
        repoLanguage: null,
        difficultyTag: null,
        externalUrl: 'https://example.com/news',
        status: 'draft',
        publishedAt: Timestamp.now(),
      });
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it('prevents students from reading draft opportunities or writing auditLogs', async () => {
    const studentDb = testEnv.authenticatedContext('student-1', { role: 'student' }).firestore();
    await assertSucceeds(getDoc(doc(studentDb, 'opportunities', 'pub-1')));
    await assertFails(getDoc(doc(studentDb, 'opportunities', 'draft-1')));
    await assertFails(getDoc(doc(studentDb, 'newsAndOss', 'news-draft')));
    await assertFails(
      setDoc(doc(studentDb, 'auditLogs', 'log-1'), {
        adminUid: 'student-1',
        adminEmail: 'student@usm.my',
        action: 'APPROVE_SUBMISSION',
        targetCollection: 'opportunities',
        targetId: 'pub-1',
        timestamp: Timestamp.now(),
      }),
    );
  });

  it('allows authenticated students to submit pending_review opportunities with valid fields only', async () => {
    const studentDb = testEnv.authenticatedContext('student-1', { role: 'student' }).firestore();
    await assertSucceeds(setDoc(doc(studentDb, 'opportunities', 'sub-1'), validSubmission('student-1')));
    await assertFails(
      setDoc(doc(studentDb, 'opportunities', 'sub-bad'), {
        ...validSubmission('student-1'),
        status: 'published',
      }),
    );
  });

  it('prevents students from self-promoting to admin or editing another user tracker', async () => {
    const studentDb = testEnv.authenticatedContext('student-1', { role: 'student' }).firestore();
    await assertFails(
      setDoc(doc(studentDb, 'users', 'student-1'), {
        fullName: 'Student One',
        email: 's1@student.usm.my',
        role: 'admin',
        interestTags: ['Web'],
        targetCareerSlug: 'swe',
      }),
    );
    await assertFails(
      setDoc(doc(studentDb, 'userTrackers', 'student-2', 'items', 'pub-1'), {
        opportunityId: 'pub-1',
        opportunitySnapshot: { title: 'x' },
        participationStatus: 'Saved',
        personalNotes: '',
      }),
    );
  });

  it('allows admins to publish drafts and append immutable auditLogs', async () => {
    const adminDb = testEnv.authenticatedContext('admin-1', { role: 'admin' }).firestore();
    await assertSucceeds(getDoc(doc(adminDb, 'opportunities', 'draft-1')));
    await assertSucceeds(updateDoc(doc(adminDb, 'opportunities', 'draft-1'), { status: 'published' }));
    await assertSucceeds(
      setDoc(doc(adminDb, 'opportunities', 'admin-opp-1'), {
        ...validSubmission('admin-1'),
        sourceType: 'admin',
        status: 'published',
      }),
    );
    await assertSucceeds(
      setDoc(doc(adminDb, 'auditLogs', 'log-admin-1'), {
        adminUid: 'admin-1',
        adminEmail: 'admin@usm.my',
        action: 'PUBLISH',
        targetCollection: 'opportunities',
        targetId: 'draft-1',
        timestamp: Timestamp.now(),
      }),
    );
    await assertFails(updateDoc(doc(adminDb, 'auditLogs', 'log-admin-1'), { action: 'DELETE' }));
    await assertFails(deleteDoc(doc(adminDb, 'auditLogs', 'log-admin-1')));
  });

  it('rejects non-admin writes, invalid URLs, and unauthenticated draft reads', async () => {
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const studentDb = testEnv.authenticatedContext('student-1', { role: 'student' }).firestore();

    await assertFails(getDoc(doc(guestDb, 'opportunities', 'draft-1')));
    await assertFails(getDoc(doc(guestDb, 'newsAndOss', 'news-draft')));
    await assertFails(
      setDoc(doc(studentDb, 'opportunities', 'spoof-admin'), {
        ...validSubmission('student-1'),
        sourceType: 'admin',
        status: 'pending_review',
      }),
    );
    await assertFails(
      setDoc(doc(studentDb, 'opportunities', 'bad-url'), {
        ...validSubmission('student-1'),
        externalUrl: 'javascript:alert(1)',
      }),
    );
    await assertFails(
      setDoc(doc(studentDb, 'opportunities', 'wrong-owner'), {
        ...validSubmission('student-2'),
      }),
    );
    await assertFails(updateDoc(doc(studentDb, 'opportunities', 'pub-1'), { status: 'archived' }));
    await assertFails(deleteDoc(doc(studentDb, 'opportunities', 'pub-1')));
    await assertFails(
      setDoc(doc(studentDb, 'newsAndOss', 'news-bad'), {
        entryType: 'news',
        title: 'Unauthorized News Entry',
        summary: 'Students should never write directly to newsAndOss.',
        techTags: ['AI'],
        repoLanguage: null,
        difficultyTag: null,
        externalUrl: 'https://example.com/news-bad',
        status: 'published',
        publishedAt: Timestamp.now(),
      }),
    );
    await assertFails(updateDoc(doc(studentDb, 'newsAndOss', 'news-draft'), { status: 'published' }));
  });
});
