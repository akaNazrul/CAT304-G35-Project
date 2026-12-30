import axios from 'axios';
import { Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { parseEventFlyerOrCaptionInputSchema } from '../shared/validate.js';
import {
  callGeminiMultimodalExtractor,
  normalizeExtractedCandidate,
  parseBase64ImagePayload,
  runFlyerOrCaptionImport,
} from './parseEventFlyerOrCaption.js';

function createMockDb() {
  const opportunities: Array<{ id: string; data: Record<string, unknown> }> = [];
  const auditLogs: Array<{ id: string; data: Record<string, unknown> }> = [];
  let counter = 0;

  const db = {
    collection(name: string) {
      return {
        doc() {
          counter += 1;
          const id = `${name}-${counter}`;
          return {
            id,
            async set(data: Record<string, unknown>) {
              if (name === 'opportunities') opportunities.push({ id, data });
              else if (name === 'auditLogs') auditLogs.push({ id, data });
            },
          };
        },
      };
    },
  };

  return { db: db as unknown as FirebaseFirestore.Firestore, opportunities, auditLogs };
}

describe('parseEventFlyerOrCaption', () => {
  it('validates that at least caption or imageBase64 is supplied', () => {
    expect(parseEventFlyerOrCaptionInputSchema.safeParse({}).success).toBe(false);
    expect(
      parseEventFlyerOrCaptionInputSchema.safeParse({ caption: 'USM AI Hackathon 2027' }).success,
    ).toBe(true);
    expect(
      parseEventFlyerOrCaptionInputSchema.safeParse({ imageBase64: 'data:image/png;base64,AAAA' })
        .success,
    ).toBe(true);
  });

  it('parses valid image data URIs and rejects unsupported MIME types', () => {
    const parsed = parseBase64ImagePayload('data:image/jpeg;base64, SGVsbG8= ');
    expect(parsed).toEqual({ mimeType: 'image/jpeg', data: 'SGVsbG8=' });

    expect(() => parseBase64ImagePayload('data:text/html;base64,SGVsbG8=')).toThrowError(
      HttpsError,
    );
  });

  it('strips HTML, scripts, and emojis from untrusted LLM/caption fields and infers enums', () => {
    const candidate = normalizeExtractedCandidate(
      {
        title: '<script>alert(1)</script>USM Cyber CTF Night \u{1F525}',
        organizer: '<b>USM Security Club</b>',
        category: 'InvalidCategory',
        domainTag: 'Cybersecurity',
        locationType: 'On-Site',
        locationDetail: 'DKG 31, USM Penang',
        costType: 'Free',
        difficulty: 'Beginner',
        deadline: '2027-04-10T09:00:00+08:00',
        externalUrl: 'javascript:alert(1)',
        description: '<div>Join our beginner Capture the Flag challenge at USM! \u{1F680}</div>',
      },
      'Register at https://cs.usm.my/events/cyber-ctf-2027',
    );

    expect(candidate.title).toBe('USM Cyber CTF Night');
    expect(candidate.organizer).toBe('USM Security Club');
    expect(candidate.category).toBe('CTF');
    expect(candidate.externalUrl).toBe('https://cs.usm.my/events/cyber-ctf-2027');
    expect(candidate.description).not.toContain('<div>');
    expect(/\p{Extended_Pictographic}/u.test(candidate.description)).toBe(false);

    const shortFields = normalizeExtractedCandidate(
      {
        title: 'Penang Dev Sprint 2027',
        organizer: 'X',
        locationType: 'On-Site',
        locationDetail: 'A',
        description: 'Student sprint for Malaysian CS undergraduates in Penang.',
      },
      '',
    );
    expect(shortFields.organizer).toBe('Student Club Organizer');
    expect(shortFields.locationDetail).toBe('Malaysia');
  });

  it('writes an ig_ai_import draft and logs IG_AI_IMPORT in auditLogs', async () => {
    const mock = createMockDb();

    const result = await runFlyerOrCaptionImport(
      {
        caption: 'GDG George Town Cloud Workshop on 20 March 2027! Free registration at https://gdg.community.dev/gdg-george-town/',
        adminUid: 'admin-usm',
        adminEmail: 'admin@cs.usm.my',
      },
      {
        db: mock.db,
        llmExtractor: async () => ({
          title: 'GDG George Town Cloud Workshop 2027',
          organizer: 'GDG George Town',
          category: 'Conference',
          domainTag: 'Cloud',
          locationType: 'On-Site',
          locationDetail: 'George Town, Penang',
          costType: 'Free',
          difficulty: 'Beginner',
          deadline: '2027-03-20T09:00:00+08:00',
          externalUrl: 'https://gdg.community.dev/gdg-george-town/',
          description: 'Hands-on Google Cloud architecture and Kubernetes workshop in Penang.',
        }),
      },
    );

    expect(result.draftId).toBe('opportunities-1');
    expect(result.fields.sourceType).toBe('ig_ai_import');
    expect(result.fields.status).toBe('draft');
    expect(result.fields.deadline).toEqual({
      seconds: expect.any(Number),
      nanoseconds: expect.any(Number),
    });
    expect(result.fields.deadline).not.toBeInstanceOf(Timestamp);

    expect(mock.opportunities).toHaveLength(1);
    expect(mock.opportunities[0].data.deadline).toBeInstanceOf(Timestamp);
    expect(mock.opportunities[0].data.submittedByUid).toBe('admin-usm');

    expect(mock.auditLogs).toHaveLength(1);
    expect(mock.auditLogs[0].data.action).toBe('IG_AI_IMPORT');
    expect(mock.auditLogs[0].data.targetId).toBe('opportunities-1');
  });

  it('sends the Gemini API key in the x-goog-api-key header instead of the URL', async () => {
    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        candidates: [{ content: { parts: [{ text: '{"title":"Header Key Event"}' }] } }],
      },
    });

    try {
      const result = await callGeminiMultimodalExtractor({
        caption: 'Header Key Event',
        apiKey: 'secret-test-key',
      });
      expect(result.title).toBe('Header Key Event');
      const [url, , config] = postSpy.mock.calls[0];
      expect(String(url)).not.toContain('key=');
      expect(config?.headers).toMatchObject({ 'x-goog-api-key': 'secret-test-key' });
    } finally {
      postSpy.mockRestore();
    }
  });
});
