'use strict';
const test = require('node:test');
const assert = require('node:assert');

process.env.RESEND_API_KEY = 'test_key';
delete process.env.EMAIL_DRY_RUN;
const handler = require('../api/submit');

let fetchCalls = [];
let fetchMode = 'ok';
global.fetch = async (url, opts) => {
  fetchCalls.push({ url, opts, body: JSON.parse(opts.body) });
  if (fetchMode === 'ok') return { ok: true, status: 200, text: async () => '{"id":"x"}' };
  if (fetchMode === 'rejected') return { ok: false, status: 403, text: async () => 'forbidden' };
  throw new Error('network down');
};

let ipCounter = 0;
function call(body, { method = 'POST', ip } = {}) {
  return new Promise((resolve) => {
    const req = { method, headers: { 'x-forwarded-for': ip || `10.0.0.${++ipCounter}` }, body, socket: {} };
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k] = v; },
      end(s) { resolve({ status: this.statusCode, json: JSON.parse(s) }); },
    };
    handler(req, res);
  });
}

const base = (over = {}) => ({
  submissionId: 'sub-' + Math.random().toString(36).slice(2) + '-0123456789',
  name: 'Sara Ahmed',
  instagram: '@sara.ahmed',
  phone: '+20 100 123 4567',
  optional: ['من سنة', 'نوت بوك'],
  answers: [
    'اغسطس ٢٠٢٥',
    'book box, magazine, red bull, ai videos, giveaways, radio medallion',
    'نوت بوك',
    'كراسة تلوين، مجلة، شوكولاتة، كارت',
    'خطوبة',
    'ميني ماوس',
  ],
  website: '',
  startedAt: Date.now() - 60000,
  ...over,
});

test.beforeEach(() => { fetchCalls = []; fetchMode = 'ok'; });

test('winner: sends one real email to the owner with full details', async () => {
  const r = await call(base());
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual([r.json.ok, r.json.score, r.json.winner], [true, 6, true]);
  assert.strictEqual(fetchCalls.length, 1);
  const c = fetchCalls[0];
  assert.strictEqual(c.url, 'https://api.resend.com/emails');
  assert.deepStrictEqual(c.body.to, ['mernammohamed2@gmail.com']);
  assert.strictEqual(c.body.subject, 'New Minnie Game Submission – Sara Ahmed');
  assert.ok(c.opts.headers.Authorization.startsWith('Bearer '));
  for (const needle of ['Sara Ahmed', 'sara.ahmed', '+20 100 123 4567', 'WINNER', '6/6', 'نوت بوك', 'خطوبة', 'من سنة']) {
    assert.ok(c.body.html.includes(needle), `html has ${needle}`);
  }
  assert.ok(c.body.text.includes('CORRECT'));
});

test('losing participants are ALSO emailed (score 0)', async () => {
  const r = await call(base({ answers: ['x', 'y', 'z', 'w', 'v', 'u'] }));
  assert.strictEqual(r.json.score, 0);
  assert.strictEqual(r.json.winner, false);
  assert.strictEqual(fetchCalls.length, 1);
  assert.ok(fetchCalls[0].body.html.includes('NOT A WINNER'));
});

test('response never leaks per-question correctness or answers', async () => {
  const r = await call(base());
  assert.deepStrictEqual(Object.keys(r.json).sort(), ['ok', 'score', 'winner']);
});

test('duplicate submissionId never sends a second email', async () => {
  const b = base();
  const [a1, a2] = await Promise.all([call(b), call(b)]);
  const a3 = await call(b);
  assert.ok([a1, a2, a3].every((x) => x.status === 200 && x.json.score === 6));
  assert.strictEqual(fetchCalls.length, 1);
});

test('email failure: honest error, data logged, and retry then succeeds', async () => {
  const logs = [];
  const orig = console.error;
  console.error = (...a) => logs.push(a.join(' '));
  fetchMode = 'throw';
  const b = base();
  const r1 = await call(b);
  console.error = orig;
  assert.strictEqual(r1.status, 502);
  assert.strictEqual(r1.json.ok, false);
  assert.strictEqual(r1.json.score, undefined);
  assert.ok(logs.some((l) => l.includes('SUBMISSION_EMAIL_FAILED') && l.includes('Sara Ahmed')));
  fetchMode = 'ok';
  const r2 = await call(b);
  assert.strictEqual(r2.status, 200);
  assert.strictEqual(r2.json.score, 6);
});

test('provider rejection (403) is reported as failure, not success', async () => {
  const orig = console.error; console.error = () => {};
  fetchMode = 'rejected';
  const r = await call(base());
  console.error = orig;
  assert.strictEqual(r.status, 502);
  assert.strictEqual(r.json.ok, false);
});

test('validation: missing name / bad instagram / bad phone / bad id', async () => {
  assert.strictEqual((await call(base({ name: ' ' }))).status, 400);
  assert.strictEqual((await call(base({ instagram: 'not valid!!' }))).status, 400);
  assert.strictEqual((await call(base({ instagram: '' }))).status, 400);
  assert.strictEqual((await call(base({ phone: 'abc' }))).status, 400);
  assert.strictEqual((await call(base({ submissionId: 'short' }))).status, 400);
  assert.strictEqual(fetchCalls.length, 0);
});

test('instagram: accepts @handle and profile URL', async () => {
  const r = await call(base({ instagram: 'https://instagram.com/minnie.design/' }));
  assert.strictEqual(r.status, 200);
  assert.ok(fetchCalls[0].body.html.includes('minnie.design'));
});

test('spam: honeypot and too-fast submissions send nothing', async () => {
  const h = await call(base({ website: 'http://spam.example' }));
  assert.strictEqual(h.status, 200);
  const f = await call(base({ startedAt: Date.now() - 2000 }));
  assert.strictEqual(f.status, 400);
  assert.strictEqual(fetchCalls.length, 0);
});

test('spam: rate limit per IP', async () => {
  const ip = '203.0.113.9';
  let last;
  for (let i = 0; i < 12; i++) last = await call(base({ name: '' }), { ip });
  assert.strictEqual(last.status, 429);
});

test('only POST is allowed', async () => {
  assert.strictEqual((await call(base(), { method: 'GET' })).status, 405);
});

test('HTML in answers is escaped in the email', async () => {
  await call(base({ name: 'Eve <script>alert(1)</script>' }));
  assert.ok(!fetchCalls[0].body.html.includes('<script>alert'));
  assert.ok(fetchCalls[0].body.html.includes('&lt;script&gt;'));
});
