// Run with: npm test
// Supabase and Open Library are replaced with in-memory fakes, so these tests
// need no credentials and no network access.
const { test, before, after } = require('node:test');
const assert = require('node:assert');

const supabaseModule = require('@supabase/supabase-js');

let rows = [];
let nextId = 1;
let failNext = null;

function fakeTable() {
  const api = {
    select() {
      if (failNext) return Promise.resolve({ data: null, error: failNext });
      return {
        order: () =>
          Promise.resolve({ data: [...rows].reverse(), error: null }),
      };
    },
    insert([row]) {
      return {
        select: () => {
          if (rows.some((r) => r.ol_key === row.ol_key)) {
            return Promise.resolve({ data: null, error: { code: '23505' } });
          }
          const saved = { id: nextId++, created_at: '2026-12-10T00:00:00Z', ...row };
          rows.push(saved);
          return Promise.resolve({ data: [saved], error: null });
        },
      };
    },
    delete() {
      return {
        eq: (_col, id) => {
          rows = rows.filter((r) => r.id !== id);
          return Promise.resolve({ error: null });
        },
      };
    },
  };
  return api;
}

supabaseModule.createClient = () => ({ from: () => fakeTable() });

const realFetch = global.fetch;
let lastUrl = null;
function mockOpenLibrary(handler) {
  global.fetch = async (url, options) => {
    if (String(url).startsWith('https://openlibrary.org/')) {
      lastUrl = String(url);
      return handler(url, options);
    }
    return realFetch(url, options);
  };
}

const app = require('../index.js');
let server;
let base;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(() => {
  server.close();
  global.fetch = realFetch;
});

const sampleDoc = {
  key: '/works/OL82563W',
  title: "Harry Potter and the Philosopher's Stone",
  author_name: ['J. K. Rowling'],
  first_publish_year: 1997,
  cover_i: 10521270,
  subject: ['Fantasy', 'Wizards'],
};

test('GET /api/search requires a query', async () => {
  const res = await fetch(`${base}/api/search`);
  assert.strictEqual(res.status, 400);
});

test('GET /api/search rejects overly long queries', async () => {
  const res = await fetch(`${base}/api/search?q=${'a'.repeat(101)}`);
  assert.strictEqual(res.status, 400);
});

test('GET /api/search maps Open Library results', async () => {
  mockOpenLibrary(async () => ({
    ok: true,
    json: async () => ({ numFound: 1, docs: [sampleDoc] }),
  }));
  const res = await fetch(`${base}/api/search?q=harry%20potter&limit=500`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.total, 1);
  assert.strictEqual(body.books[0].author, 'J. K. Rowling');
  assert.strictEqual(body.books[0].coverId, 10521270);
  assert.ok(lastUrl.includes('limit=20'), 'limit is capped at 20');
  assert.ok(lastUrl.includes('q=harry%20potter'));
});

test('GET /api/search returns 502 when Open Library fails', async () => {
  mockOpenLibrary(async () => ({ ok: false, status: 503 }));
  const res = await fetch(`${base}/api/search?q=hobbit`);
  assert.strictEqual(res.status, 502);
});

test('POST /api/favorites validates input', async () => {
  const res = await fetch(`${base}/api/favorites`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: 'not-a-work', title: 'x' }),
  });
  assert.strictEqual(res.status, 400);
});

test('favorites can be saved, listed, de-duplicated, and removed', async () => {
  const payload = {
    key: '/works/OL82563W',
    title: 'Harry Potter',
    author: 'J. K. Rowling',
    firstPublishYear: 1997,
    coverId: 10521270,
  };
  const post = () =>
    fetch(`${base}/api/favorites`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });

  const created = await post();
  assert.strictEqual(created.status, 201);
  const saved = await created.json();
  assert.strictEqual(saved.key, payload.key);

  const duplicate = await post();
  assert.strictEqual(duplicate.status, 409);

  const list = await (await fetch(`${base}/api/favorites`)).json();
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].title, 'Harry Potter');

  const removed = await fetch(`${base}/api/favorites/${saved.id}`, { method: 'DELETE' });
  assert.strictEqual(removed.status, 200);
  const after = await (await fetch(`${base}/api/favorites`)).json();
  assert.strictEqual(after.length, 0);
});

test('DELETE /api/favorites/:id rejects non-numeric ids', async () => {
  const res = await fetch(`${base}/api/favorites/abc`, { method: 'DELETE' });
  assert.strictEqual(res.status, 400);
});

test('GET /api/favorites returns 500 when the database errors', async () => {
  failNext = { message: 'boom' };
  const res = await fetch(`${base}/api/favorites`);
  failNext = null;
  assert.strictEqual(res.status, 500);
});
