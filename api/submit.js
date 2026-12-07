'use strict';
const { evaluate } = require('../lib/evaluate');
const { sendSubmissionEmail } = require('../lib/email');

// ---- best-effort, per-instance memory (Vercel keeps instances warm for a while).
// Hard duplicate protection is ALSO enforced by the email provider via Idempotency-Key.
const done = new Map(); // submissionId -> { score, winner }
const inflight = new Map(); // submissionId -> Promise
const hits = new Map(); // ip -> [timestamps]

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 10;
const MIN_PLAY_MS = 15 * 1000; // nobody can honestly finish this game faster
const MAX_PLAY_MS = 24 * 60 * 60 * 1000;

function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  return (typeof xf === 'string' ? xf.split(',')[0].trim() : '') || req.socket?.remoteAddress || 'unknown';
}

function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < RATE_WINDOW_MS)) hits.delete(k);
  return list.length > RATE_MAX;
}

const clean = (v, max) =>
  String(v == null ? '' : v)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);

function validate(body) {
  if (!body || typeof body !== 'object') return { error: 'Invalid request.' };

  const submissionId = clean(body.submissionId, 64);
  if (!/^[A-Za-z0-9-]{16,64}$/.test(submissionId)) return { error: 'Invalid submission.' };

  const name = clean(body.name, 80);
  if (name.length < 2) return { error: 'Please enter your full name.' };

  let instagram = clean(body.instagram, 120)
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@+/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return { error: 'Please enter a valid Instagram username.' };

  const phone = clean(body.phone, 30);
  if (phone && !/^[+\d\s()\-.]{5,25}$/.test(phone)) return { error: 'Please enter a valid phone number or leave it empty.' };

  const answers = Array.isArray(body.answers) ? body.answers.slice(0, 6).map((a) => clean(a, 600)) : [];
  while (answers.length < 6) answers.push('');
  const optional = Array.isArray(body.optional) ? body.optional.slice(0, 2).map((a) => clean(a, 600)) : [];
  while (optional.length < 2) optional.push('');

  return { value: { submissionId, name, instagram, phone, answers, optional } };
}

function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { ok: false, error: 'Method not allowed.' });
  }

  const ip = clientIp(req);
  if (rateLimited(ip)) {
    return send(res, 429, { ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== 'object') return send(res, 400, { ok: false, error: 'Invalid request.' });

  // Honeypot: real people never see/fill this field. Pretend success, send nothing.
  if (body.website) return send(res, 200, { ok: true, score: 0, winner: false });

  const startedAt = Number(body.startedAt);
  const elapsed = Date.now() - startedAt;
  if (!Number.isFinite(startedAt) || elapsed < MIN_PLAY_MS || elapsed > MAX_PLAY_MS) {
    return send(res, 400, { ok: false, error: 'Something looks off. Please refresh the page and play again.' });
  }

  const { value, error } = validate(body);
  if (error) return send(res, 400, { ok: false, error });

  const id = value.submissionId;

  // Duplicate protection: same submission returns the same result and never sends a 2nd email.
  if (done.has(id)) return send(res, 200, { ok: true, ...done.get(id), duplicate: true });
  if (inflight.has(id)) {
    try { await inflight.get(id); } catch { /* handled below by retry path */ }
    if (done.has(id)) return send(res, 200, { ok: true, ...done.get(id), duplicate: true });
  }

  const evaluation = evaluate(value.answers);
  const result = { score: evaluation.score, winner: evaluation.winner };

  const job = sendSubmissionEmail(value, evaluation);
  inflight.set(id, job);
  try {
    await job;
    done.set(id, result);
    if (done.size > 5000) done.delete(done.keys().next().value);
    return send(res, 200, { ok: true, ...result });
  } catch (err) {
    // Never lose a participant: the full record goes to the server log (Vercel > Logs).
    console.error('SUBMISSION_EMAIL_FAILED', JSON.stringify({
      at: new Date().toISOString(), reason: String(err && err.message), submission: value, evaluation,
    }));
    const notConfigured = err && err.code === 'NOT_CONFIGURED';
    return send(res, notConfigured ? 500 : 502, {
      ok: false,
      error: 'We could not send your answers right now. Your answers are safe on this device, please try again.',
    });
  } finally {
    inflight.delete(id);
  }
};
