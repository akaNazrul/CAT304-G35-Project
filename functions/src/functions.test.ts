import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { buildCareerSystemPrompt, CAREER_DISCLAIMER } from './ai/prompt.js';
import { runAiCareerChat } from './ai/aiCareerChat.js';
import { formatIsoDuration, parseCtftimeEvents, parseUniNetHtml, stripHtml } from './ingest/parsers.js';
import { requireAdmin, requireAuth } from './shared/auth.js';
import { checkAndIncrementRateLimit } from './shared/rateLimit.js';

describe('Cloud Functions shared guards and parsers', () => {
  it('enforces auth and admin claims', () => {
    expect(() => requireAuth({ auth: undefined } as never)).toThrow(HttpsError);
    expect(() =>
      requireAdmin({ auth: { uid: 'u1', token: { role: 'student', email: 's@usm.my' } } } as never),
    ).toThrow(HttpsError);
    expect(
      requireAdmin({ auth: { uid: 'a1', token: { role: 'admin', email: 'a@usm.my' } } } as never),
    ).toEqual({ uid: 'a1', email: 'a@usm.my' });
  });

  it('builds interest-aware prompt with strict guardrails and grounding block', () => {
    const prompt = buildCareerSystemPrompt({
      interestTags: ['Cybersecurity', 'Python'],
      targetCareerSlug: 'cybersecurity',
      groundingContext: 'ACTIVE PUBLISHED OPPORTUNITIES (1):\n- [Internship] SOC Intern',
    });
    expect(prompt).toContain('Cybersecurity, Python');
    expect(prompt).toContain('cybersecurity');
    expect(prompt).toContain('not listed on CS CareerPrep right now');
    expect(prompt).toContain('SOC Intern');
    expect(prompt).toContain('1-2 short sentences');
    expect(prompt).toContain('general computer science and software engineering career guidance');
    expect(prompt).toContain('3-5 bullet points maximum');
    expect(prompt).toContain('Apply strict grounding ONLY');
  });

  it('enforces hourly rate limit of 20 requests in transaction', async () => {
    const now = 1_700_000_000_000;
    const makeDb = (existingCount: number | null) => ({
      collection: () => ({
        doc: () => ({ id: 'u1' }),
      }),
      runTransaction: async (fn: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          get: async () => ({
            exists: existingCount !== null,
            data: () =>
              existingCount !== null
                ? { windowStart: Timestamp.fromMillis(now - 60_000), count: existingCount }
                : undefined,
          }),
          set: vi.fn(),
        };
        return fn(tx);
      },
    });

    await expect(checkAndIncrementRateLimit(makeDb(5) as never, 'u1', 20, 3_600_000, now)).resolves.toEqual({
      remaining: 14,
    });
    await expect(checkAndIncrementRateLimit(makeDb(20) as never, 'u1', 20, 3_600_000, now)).rejects.toThrow(
      /Hourly question limit reached/,
    );
  });

  it('runs aiCareerChat with published Firestore grounding and skips Gemini for off-topic queries', async () => {
    const nowMs = Date.UTC(2026, 11, 24);
    const futureTs = Timestamp.fromMillis(nowMs + 5 * 86_400_000);
    const pastTs = Timestamp.fromMillis(nowMs - 86_400_000);

    const whereCalls: Array<[string, string, unknown]> = [];
    const makeCollection = (name: string) => ({
      doc: () => ({
        id: 'u1',
        get: async () => ({
          exists: true,
          data: () =>
            name === 'users'
              ? { interestTags: ['Python'], targetCareerSlug: 'cybersecurity' }
              : undefined,
        }),
      }),
      where(field: string, op: string, value: unknown) {
        whereCalls.push([name, field, value]);
        return this;
      },
      orderBy() {
        return this;
      },
      limit() {
        return this;
      },
      get: async () => {
        if (name === 'opportunities') {
          return {
            docs: [
              {
                id: 'opp-live',
                data: () => ({
                  title: 'USM Security Internship',
                  organizer: 'Penang Cyber Lab',
                  category: 'Internship',
                  domainTag: 'Cybersecurity',
                  locationType: 'Hybrid',
                  locationDetail: 'Penang',
                  costType: 'Free',
                  difficulty: 'Beginner',
                  deadline: futureTs,
                  status: 'published',
                }),
              },
              {
                id: 'opp-draft',
                data: () => ({
                  title: 'Secret Draft Event',
                  organizer: 'Hidden Org',
                  category: 'Hackathon',
                  deadline: futureTs,
                  status: 'draft',
                }),
              },
              {
                id: 'opp-expired',
                data: () => ({
                  title: 'Past CTF',
                  organizer: 'Old Club',
                  category: 'CTF',
                  deadline: pastTs,
                  status: 'published',
                }),
              },
            ],
          };
        }
        if (name === 'careerPaths') {
          return {
            docs: [
              {
                id: 'cybersecurity',
                data: () => ({
                  title: 'Cybersecurity',
                  slug: 'cybersecurity',
                  targetRoles: ['SOC Analyst'],
                  recommendedCerts: ['ISC2 CC'],
                }),
              },
            ],
          };
        }
        if (name === 'learningResources') {
          return {
            docs: [
              {
                id: 'res-1',
                data: () => ({
                  title: 'Linux CLI Crash Course',
                  provider: 'FreeCodeCamp',
                  resourceType: 'YouTube',
                  careerPathSlug: 'cybersecurity',
                  skillLevel: 'Beginner',
                  isFree: true,
                  duration: '1h',
                  status: 'published',
                }),
              },
            ],
          };
        }
        return { docs: [] };
      },
    });

    const mockDb = {
      collection: makeCollection,
      runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          get: async () => ({ exists: false, data: () => undefined }),
          set: vi.fn(),
        }),
    };

    const chatFn = vi.fn().mockResolvedValue('• USM Security Internship (Hybrid, Penang)');

    // Off-topic query should NOT invoke Gemini or waste tokens.
    const offTopicResult = await runAiCareerChat(
      mockDb as never,
      'u1',
      { message: 'Give me a pasta recipe for dinner tonight', history: [] },
      'fake-key',
      chatFn,
      nowMs,
    );
    expect(chatFn).not.toHaveBeenCalled();
    expect(offTopicResult.guardrailBlocked).toBe(true);
    expect(offTopicResult.disclaimer).toBe(CAREER_DISCLAIMER);

    // Career query should ground strictly in published, active Firestore records.
    const result = await runAiCareerChat(
      mockDb as never,
      'u1',
      { message: 'What internships or cybersecurity resources are listed right now?', history: [] },
      'fake-key',
      chatFn,
      nowMs,
    );

    expect(whereCalls).toContainEqual(['opportunities', 'status', 'published']);
    expect(whereCalls).toContainEqual(['learningResources', 'status', 'published']);
    expect(chatFn).toHaveBeenCalledTimes(1);
    const passedPrompt = chatFn.mock.calls[0][0].systemPrompt as string;
    expect(passedPrompt).toContain('Python');
    expect(passedPrompt).toContain('USM Security Internship');
    expect(passedPrompt).toContain('Linux CLI Crash Course');
    expect(passedPrompt).not.toContain('Secret Draft Event');
    expect(passedPrompt).not.toContain('Past CTF');
    expect(result).toEqual({
      reply: '• USM Security Internship (Hybrid, Penang)',
      disclaimer: CAREER_DISCLAIMER,
    });
  });

  it('parses CTFtime, UniNET HTML, HTML stripping, and YouTube ISO durations', () => {
    expect(stripHtml('<p>Hello <strong>World</strong></p>')).toBe('Hello World');
    expect(formatIsoDuration('PT12M40S')).toBe('12:40');
    expect(formatIsoDuration('PT1H5M9S')).toBe('1:05:09');

    const ctfDrafts = parseCtftimeEvents([
      {
        title: '<b>Campus CTF</b>',
        url: 'https://example.com/ctf',
        description: '<p>Beginner jeopardy challenges.</p>',
        start: '2027-01-10T09:00:00Z',
        onsite: false,
        organizers: [{ name: 'USM Sec' }],
      },
    ]);
    expect(ctfDrafts).toHaveLength(1);
    expect(ctfDrafts[0]).toMatchObject({
      title: 'Campus CTF',
      category: 'CTF',
      locationType: 'Remote',
      organizer: 'USM Sec',
    });

    const uninetDrafts = parseUniNetHtml(
      '<article class="event-card"><h3>National AI Hackathon</h3><p>Build student solutions.</p><a href="/events/ai-hack">Apply</a></article>',
    );
    expect(uninetDrafts).toHaveLength(1);
    expect(uninetDrafts[0]).toMatchObject({
      title: 'National AI Hackathon',
      category: 'Hackathon',
      externalUrl: 'https://uninet.my/events/ai-hack',
    });
  });
});
