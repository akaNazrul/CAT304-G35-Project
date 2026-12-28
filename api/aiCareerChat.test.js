import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import handler from './aiCareerChat.js';

const originalFetch = global.fetch;
const originalGeminiKey = process.env.GEMINI_API_KEY;
const originalProjectId = process.env.FIREBASE_PROJECT_ID;

function createRequest(ip, message = 'Latest internships') {
  return {
    method: 'POST',
    headers: {
      origin: 'https://example.vercel.app',
      'x-forwarded-for': ip,
    },
    body: { message },
  };
}

function createResponse() {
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

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

afterEach(() => {
  global.fetch = originalFetch;
  restoreEnv('GEMINI_API_KEY', originalGeminiKey);
  restoreEnv('FIREBASE_PROJECT_ID', originalProjectId);
});

test('returns 500 without calling Gemini when FIREBASE_PROJECT_ID is missing', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.FIREBASE_PROJECT_ID = '';
  let fetchCalls = 0;
  global.fetch = async () => {
    fetchCalls += 1;
    throw new Error('Gemini should not be called');
  };

  const res = createResponse();
  await handler(createRequest('test-missing-project'), res);

  assert.equal(res.statusCode, 500);
  assert.equal(fetchCalls, 0);
});

test('allows general software engineering route prompts and blocks casual cat chat', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.FIREBASE_PROJECT_ID = '';

  const allowedRes = createResponse();
  await handler(createRequest('test-general-route', 'How i want to get in software engineering route'), allowedRes);
  assert.equal(allowedRes.statusCode, 500);

  const blockedRes = createResponse();
  await handler(createRequest('test-casual-cat', 'I like cat'), blockedRes);
  assert.equal(blockedRes.statusCode, 200);
  assert.equal(blockedRes.payload.guardrailBlocked, true);
});

test('returns 500 without calling Gemini when all Firestore reads fail', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.FIREBASE_PROJECT_ID = 'test-project';
  let fetchCalls = 0;
  global.fetch = async () => {
    fetchCalls += 1;
    throw new Error('Firestore unavailable');
  };
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const res = createResponse();
    await handler(createRequest('test-all-firestore-fail'), res);

    assert.equal(res.statusCode, 500);
    assert.equal(fetchCalls, 3);
  } finally {
    console.error = originalConsoleError;
  }
});

test('returns 429 after 15 requests from the same IP in one minute', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.FIREBASE_PROJECT_ID = '';

  for (let requestNumber = 1; requestNumber <= 16; requestNumber += 1) {
    const res = createResponse();
    await handler(createRequest('test-rate-limit'), res);

    if (requestNumber <= 15) {
      assert.equal(res.statusCode, 500);
    } else {
      assert.equal(res.statusCode, 429);
    }
  }
});

test('returns 401 when REQUIRE_AUTH=true and no valid bearer token is provided', async () => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.FIREBASE_PROJECT_ID = 'test-project';
  process.env.REQUIRE_AUTH = 'true';

  const res = createResponse();
  await handler(createRequest('test-require-auth'), res);

  assert.equal(res.statusCode, 401);
  delete process.env.REQUIRE_AUTH;
});
