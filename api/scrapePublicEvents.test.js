import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import handler from './scrapePublicEvents.js';

const originalFetch = global.fetch;
const ENV_KEYS = [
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
  process.env.FIREBASE_PROJECT_ID = 'test-project';
  process.env.FIREBASE_WEB_API_KEY = 'test-web-key';
}

afterEach(() => {
  global.fetch = originalFetch;
  restoreEnv();
});

test('returns 401 without token and 400 on invalid source for admins', async () => {
  setFirebaseEnv();
  const unauthRes = createRes();
  await handler(createReq('scrape-unauth', { source: 'ctftime' }, ''), unauthRes);
  assert.equal(unauthRes.statusCode, 401);

  global.fetch = async () =>
    new Response(
      JSON.stringify({ users: [{ localId: 'a1', email: 'admin@usm.my', customAttributes: '{"role":"admin"}' }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );

  const badSourceRes = createRes();
  await handler(createReq('scrape-bad-src', { source: 'instagram' }), badSourceRes);
  assert.equal(badSourceRes.statusCode, 400);
});

test('scrapes CTFtime API, deduplicates existing events, creates drafts, and writes SCRAPE_IMPORT audit log', async () => {
  setFirebaseEnv();
  const created = [];
  let auditEntry = null;
  const futureStart = new Date(Date.now() + 10 * 86_400_000).toISOString();

  global.fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'a1', email: 'admin@usm.my', customAttributes: '{"role":"admin"}' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target === 'https://ctftime.org/robots.txt') {
      return new Response('User-agent: *\nAllow: /\n', { status: 200 });
    }
    if (target.startsWith('https://ctftime.org/api/v1/events/')) {
      return new Response(
        JSON.stringify([
          {
            title: 'Duplicate CTF',
            organizers: [{ name: 'DupTeam' }],
            url: 'https://dup.ctf.example/?utm_source=x',
            format: 'Jeopardy',
            onsite: false,
            start: futureStart,
            description: 'Already stored CTF event for deduplication testing.',
          },
          {
            title: 'New Varsity CTF 2027',
            organizers: [{ name: 'SecTeam' }],
            url: 'https://ctf.uoftctf.org/',
            format: 'Jeopardy',
            onsite: false,
            weight: 60,
            start: futureStart,
            description: 'Online Jeopardy cybersecurity CTF open to university students worldwide.',
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes(':runQuery')) {
      return new Response(
        JSON.stringify([
          {
            document: {
              fields: {
                externalUrl: { stringValue: 'https://dup.ctf.example' },
                title: { stringValue: 'Duplicate CTF' },
                organizer: { stringValue: 'DupTeam' },
              },
            },
          },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target.includes('/documents/opportunities')) {
      created.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/opportunities/new-ctf-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (target.includes('/documents/auditLogs')) {
      auditEntry = JSON.parse(init.body);
      return new Response(JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/auditLogs/audit-ctf' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  const res = createRes();
  await handler(createReq('scrape-ctf', { source: 'ctftime' }), res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { created: 1, skipped: 1 });
  assert.equal(created.length, 1);
  assert.equal(created[0].fields.title.stringValue, 'New Varsity CTF 2027');
  assert.equal(created[0].fields.difficulty.stringValue, 'Advanced');
  assert.equal(created[0].fields.sourceType.stringValue, 'web_scraper');
  assert.equal(created[0].fields.status.stringValue, 'draft');
  assert.equal(auditEntry.fields.action.stringValue, 'SCRAPE_IMPORT');
  assert.equal(auditEntry.fields.targetId.stringValue, 'new-ctf-1');
});

test('scrapes UniNET sitemap JSON-LD events and skips past dates', async () => {
  setFirebaseEnv();
  const created = [];
  const futureDate = new Date(Date.now() + 15 * 86_400_000).toISOString();

  global.fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('identitytoolkit.googleapis.com')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'a1', email: 'admin@usm.my', customAttributes: '{"role":"admin"}' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (target === 'https://uninet.my/robots.txt') {
      return new Response('User-agent: *\nAllow: /\n', { status: 200 });
    }
    if (target === 'https://uninet.my/sitemap.xml') {
      return new Response(
        `<urlset><url><loc>https://uninet.my/events/abc123</loc><lastmod>2026-12-28</lastmod></url><url><loc>https://uninet.my/events/old999</loc><lastmod>2025-01-01</lastmod></url></urlset>`,
        { status: 200 },
      );
    }
    if (target === 'https://uninet.my/events/abc123') {
      const ld = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Event',
            name: 'Penang AI Student Hackathon',
            url: 'https://uninet.my/events/abc123',
            startDate: futureDate,
            isAccessibleForFree: true,
            organizer: { name: 'USM Club' },
            location: { name: 'Penang' },
            description: 'Two-day student AI hackathon hosted in Penang for Malaysian undergraduates.',
          },
        ],
      };
      return new Response(`<html><script type="application/ld+json">${JSON.stringify(ld)}</script></html>`, {
        status: 200,
      });
    }
    if (target === 'https://uninet.my/events/old999') {
      const ld = {
        '@context': 'https://schema.org',
        '@type': 'Event',
        name: 'Expired Past Event',
        url: 'https://uninet.my/events/old999',
        startDate: '2024-01-01T00:00:00Z',
        description: 'Expired event that should be filtered out by the scraper.',
      };
      return new Response(`<html><script type="application/ld+json">${JSON.stringify(ld)}</script></html>`, {
        status: 200,
      });
    }
    if (target.includes(':runQuery')) {
      return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (target.includes('/documents/opportunities')) {
      created.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/opportunities/uninet-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (target.includes('/documents/auditLogs')) {
      return new Response(JSON.stringify({ name: 'projects/test-project/databases/(default)/documents/auditLogs/audit-u1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    throw new Error(`Unexpected fetch URL: ${target}`);
  };

  const res = createRes();
  await handler(createReq('scrape-uninet', { source: 'uninet' }), res);

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, { created: 1, skipped: 0 });
  assert.equal(created[0].fields.title.stringValue, 'Penang AI Student Hackathon');
  assert.equal(created[0].fields.category.stringValue, 'Hackathon');
  assert.equal(created[0].fields.domainTag.stringValue, 'AI');
});
