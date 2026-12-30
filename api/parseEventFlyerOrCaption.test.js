import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import handler from './parseEventFlyerOrCaption.js';

const originalFetch = global.fetch;
const ENV_KEYS = [
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_WEB_API_KEY',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_API_KEY',
  'ALLOWED_ORIGINS',
];
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
}

function createReq(ip, body, authHeader = 'Bearer admin-token') {
  const headers = { origin: 'https://example.vercel.app', 'x-forwarded-for': ip };
  if (authHeader) headers.authorization = authHeader;
  return { method: 'POST', headers, body };
}

function createRes() {
  return {
    statusCode: 200,
    payload: undefined,
    setHeader() {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
    end() {
      return this;
    },
  };
}

function setFirebaseEnv() {
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  process.env.FIREBASE_PROJECT_ID = 'test-project';
  process.env.FIREBASE_WEB_API_KEY = 'test-web-key';
}

afterEach(() => {
  global.fetch = originalFetch;
  restoreEnv();
});

test('returns 401 when bearer token is missing', async () => {
  setFirebaseEnv();
  const res = createRes();
  await handler(createReq('parse-no-auth', { caption: 'Hackathon event' }, ''), res);
  assert.equal(res.statusCode, 401);
});

test('returns 403 when caller is not an admin', async () => {
  setFirebaseEnv();
  global.fetch = async (url) => {
    assert.match(String(url), /identitytoolkit\.googleapis\.com/);
    return new Response(
      JSON.stringify({ users: [{ localId: 'u1', email: 'student@usm.my', customAttributes: '{"role":"student"}' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const res = createRes();
  await handler(createReq('parse-non-admin', { caption: 'Hackathon event' }), res);
  assert.equal(res.statusCode, 403);
});

test('returns 400 when caption and image are both empty or image MIME is invalid', async () => {
  setFirebaseEnv();
  global.fetch = async () =>
    new Response(
      JSON.stringify({ users: [{ localId: 'a1', email: 'admin@usm.my', customAttributes: '{"role":"admin"}' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );

  const emptyRes = createRes();
  await handler(createReq('parse-empty', {}), emptyRes);
  assert.equal(emptyRes.statusCode, 400);

  const badMimeRes = createRes();
  await handler(createReq('parse-bad-mime', { imageBase64: 'data:image/svg+xml;base64,PHN2Zz4=' }), badMimeRes);
  assert.equal(badMimeRes.statusCode, 400);
});

test('extracts draft via Gemini REST, saves to Firestore opportunities, and logs IG_AI_IMPORT', async () => {
  setFirebaseEnv();
  const writes = [];
  global.fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'a1', email: 'admin@usm.my', customAttributes: '{"role":"admin"}' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('generativelanguage.googleapis.com')) {
      const payload = JSON.parse(init.body);
      assert.equal(payload.generationConfig.responseMimeType, 'application/json');
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: 'USM AI Buildathon 2027',
                      organizer: 'USM CS Society',
                      category: 'Hackathon',
                      domainTag: 'AI',
                      locationType: 'On-Site',
                      locationDetail: 'USM Penang',
                      costType: 'Free',
                      difficulty: 'Beginner',
                      deadline: '2027-04-15T23:59:00+08:00',
                      externalUrl: 'https://cs.usm.my/',
                      description: 'Hands-on AI weekend hackathon for CS students in Penang.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('/documents/opportunities')) {
      writes.push({ col: 'opportunities', body: JSON.parse(init.body), auth: init.headers.Authorization });
      return new Response(JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/opportunities/draft-123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (target.includes('/documents/auditLogs')) {
      writes.push({ col: 'auditLogs', body: JSON.parse(init.body), auth: init.headers.Authorization });
      return new Response(JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/auditLogs/audit-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  const res = createRes();
  await handler(createReq('parse-happy', { caption: 'USM AI Buildathon 2027 free event' }), res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.draftId, 'draft-123');
  assert.equal(res.payload.fields.sourceType, 'ig_ai_import');
  assert.equal(res.payload.fields.status, 'draft');
  assert.equal(typeof res.payload.fields.deadline.seconds, 'number');
  assert.equal(writes.length, 2);
  assert.equal(writes[0].col, 'opportunities');
  assert.equal(writes[0].auth, 'Bearer admin-token');
  assert.equal(writes[0].body.fields.submittedByUid.stringValue, 'a1');
  assert.equal(writes[1].col, 'auditLogs');
  assert.equal(writes[1].body.fields.action.stringValue, 'IG_AI_IMPORT');
  assert.equal(writes[1].body.fields.targetId.stringValue, 'draft-123');
});

test('falls back to VITE_FIREBASE_* env vars and normalizes 1-char organizer/locationDetail', async () => {
  delete process.env.FIREBASE_PROJECT_ID;
  delete process.env.FIREBASE_WEB_API_KEY;
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  process.env.VITE_FIREBASE_PROJECT_ID = 'vite-project';
  process.env.VITE_FIREBASE_API_KEY = 'vite-web-key';

  global.fetch = async (url) => {
    const target = String(url);
    if (target.includes('identitytoolkit.googleapis.com')) {
      assert.match(target, /key=vite-web-key/);
      return new Response(
        JSON.stringify({ users: [{ localId: 'a1', email: 'admin@usm.my', customAttributes: '{"role":"admin"}' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('generativelanguage.googleapis.com')) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: 'Penang Code Sprint 2027',
                      organizer: 'X',
                      locationType: 'On-Site',
                      locationDetail: 'A',
                      description: 'Hands-on student sprint for Malaysian undergraduates.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('/projects/vite-project/databases/(default)/documents/opportunities')) {
      return new Response(
        JSON.stringify({ name: 'projects/vite-project/databases/(default)/documents/opportunities/draft-fallback' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('/projects/vite-project/databases/(default)/documents/auditLogs')) {
      return new Response(
        JSON.stringify({ name: 'projects/vite-project/databases/(default)/documents/auditLogs/audit-fallback' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  const res = createRes();
  await handler(createReq('parse-vite-fallback', { caption: 'Penang Code Sprint 2027' }), res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.draftId, 'draft-fallback');
  assert.equal(res.payload.fields.organizer, 'Student Club Organizer');
  assert.equal(res.payload.fields.locationDetail, 'Malaysia');
});

test('falls back to gemini-2.5-flash when primary model fails and skips thought parts', async () => {
  setFirebaseEnv();
  delete process.env.GEMINI_MODEL;
  const geminiCalls = [];

  global.fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'a1', email: 'admin@usm.my', customAttributes: '{"role":"admin"}' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('generativelanguage.googleapis.com')) {
      const payload = JSON.parse(init.body);
      geminiCalls.push({ url: target, thinkingConfig: payload.generationConfig.thinkingConfig });
      if (target.includes('gemini-3.5-flash-lite')) {
        return new Response(
          JSON.stringify({ error: { status: 'NOT_FOUND', message: 'model unavailable' } }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: 'Let me think about the event details first.' },
                  {
                    text: JSON.stringify({
                      title: 'USM Security Workshop 2027',
                      organizer: 'USM CS Society',
                      category: 'Conference',
                      domainTag: 'Cybersecurity',
                      locationType: 'On-Site',
                      locationDetail: 'USM Penang',
                      costType: 'Free',
                      difficulty: 'Beginner',
                      deadline: '2027-05-20',
                      externalUrl: 'https://cs.usm.my/events/security',
                      description: 'Hands-on student cybersecurity workshop hosted at USM Penang.',
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('/documents/opportunities')) {
      return new Response(
        JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/opportunities/draft-retry' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('/documents/auditLogs')) {
      return new Response(
        JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/auditLogs/audit-retry' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  const res = createRes();
  await handler(createReq('parse-model-fallback', { caption: 'USM Security Workshop 2027' }), res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.payload.draftId, 'draft-retry');
  assert.equal(res.payload.fields.title, 'USM Security Workshop 2027');
  assert.equal(geminiCalls.length, 2);
  assert.deepEqual(geminiCalls[0].thinkingConfig, { thinkingLevel: 'minimal' });
  assert.deepEqual(geminiCalls[1].thinkingConfig, { thinkingBudget: 0 });
});
