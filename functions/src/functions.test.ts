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

  it('builds interest-aware prompt with guardrails', () => {
    const prompt = buildCareerSystemPrompt({
      interestTags: ['Cybersecurity', 'Python'],
      targetCareerSlug: 'cybersecurity',
    });
    expect(prompt).toContain('Cybersecurity, Python');
    expect(prompt).toContain('cybersecurity');
    expect(prompt).toContain('Never invent official deadlines');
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

  it('runs aiCareerChat with profile context and returns disclaimer', async () => {
    const mockDb = {
      collection: (name: string) => ({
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
      }),
      runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          get: async () => ({ exists: false, data: () => undefined }),
          set: vi.fn(),
        }),
    };

    const chatFn = vi.fn().mockResolvedValue('Start with networking and Linux CLI basics.');
    const result = await runAiCareerChat(
      mockDb as never,
      'u1',
      { message: 'What should I learn first?', history: [] },
      'fake-key',
      chatFn,
    );

    expect(chatFn).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'What should I learn first?',
        systemPrompt: expect.stringContaining('Python'),
      }),
    );
    expect(result).toEqual({
      reply: 'Start with networking and Linux CLI basics.',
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
