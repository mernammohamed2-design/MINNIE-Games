'use strict';
const fs = require('node:fs');
const path = require('node:path');

const OWNER_EMAIL = process.env.TO_EMAIL || 'mernammohamed2@gmail.com';

const QUESTIONS = [
  'minnie design بدات امتي ?',
  'قول اكتر من ٥ حاجات minnie مميزه بيها؟',
  'إيه أكتر منتج الناس بتطلبه؟',
  'Birthday packaging عباره عن ايه ؟',
  'إيه أول مناسبة عملت Minnie ليها تصميم؟',
  'إيه الكونسبت وراء اسم MINNIE DESIGN ؟',
];
const TOTAL = QUESTIONS.length;
const OPTIONAL_QUESTIONS = [
  'بتابع minnie design من امتي و عرفتها منين؟',
  'ايه اكتر منتج عجبك ل minnie design؟',
];

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\n/g, '<br>');
}

function cairoTime(date) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    dateStyle: 'full',
    timeStyle: 'medium',
  }).format(date) + ' (Cairo time)';
}

function buildEmail(sub, evaluation, date = new Date()) {
  const when = cairoTime(date);
  const status = evaluation.winner ? 'WINNER' : 'NOT A WINNER';
  const subjectName = String(sub.name).replace(/[\r\n]+/g, ' ').slice(0, 80);
  const subject = `New Minnie Game Submission – ${subjectName}`;
  const color = evaluation.winner ? '#1f9d55' : '#d6336c';

  const row = (label, value) =>
    `<tr><td style="padding:8px 12px;color:#8a5a6a;font-size:13px;width:150px;vertical-align:top">${label}</td>` +
    `<td style="padding:8px 12px;color:#3b1f2b;font-size:15px;font-weight:600">${value}</td></tr>`;

  const section = (title, inner) =>
    `<div style="margin:22px 0 8px;font-size:12px;letter-spacing:2px;color:#b8860b;font-weight:700">${title}</div>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff;border:1px solid #f3cdd8;border-radius:12px;border-collapse:separate">${inner}</table>`;

  const answerBlock = (qText, ans) =>
    `<tr><td style="padding:12px 14px;border-bottom:1px solid #fbe4ea">` +
    `<div dir="rtl" style="font-size:14px;color:#8a5a6a;text-align:right">${esc(qText)}</div>` +
    `<div dir="auto" style="margin-top:6px;font-size:16px;color:#3b1f2b;font-weight:600">${ans ? esc(ans) : '<span style="color:#b9a0a8;font-weight:400">(no answer)</span>'}</div>` +
    `</td></tr>`;

  const evalRows = evaluation.perQuestion
    .map((p, i) => {
      const badge = p.correct
        ? '<span style="background:#e3f6ea;color:#1f7a44;padding:3px 10px;border-radius:99px;font-weight:700;font-size:12px">CORRECT</span>'
        : '<span style="background:#fde4ea;color:#c2255c;padding:3px 10px;border-radius:99px;font-weight:700;font-size:12px">INCORRECT</span>';
      return `<tr><td style="padding:10px 14px;border-bottom:1px solid #fbe4ea">` +
        `<div style="font-size:14px;color:#3b1f2b;font-weight:700">Question ${i + 1} &nbsp;${badge}</div>` +
        `<div style="font-size:12px;color:#8a5a6a;margin-top:4px">${esc(p.detail)}</div></td></tr>`;
    })
    .join('');

  const html = `<!doctype html><html><body style="margin:0;background:#fff3f6;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:620px;margin:0 auto;padding:24px 14px">
  <div style="background:linear-gradient(135deg,#e23d6d,#ff8fb1);border-radius:16px 16px 0 0;padding:22px;text-align:center;color:#fff">
    <div style="font-size:26px;font-weight:800">🎀 Minnie Game 🎄</div>
    <div style="opacity:.9;margin-top:4px;font-size:14px">New submission received</div>
  </div>
  <div style="background:#fff8fa;border:1px solid #f3cdd8;border-top:0;border-radius:0 0 16px 16px;padding:8px 18px 22px">
    <div style="text-align:center;margin:18px 0 4px">
      <div style="display:inline-block;background:${color};color:#fff;padding:10px 22px;border-radius:99px;font-weight:800;letter-spacing:1px">${status} · ${evaluation.score}/${TOTAL}</div>
    </div>
    ${section('PARTICIPANT INFORMATION',
      row('Full name', esc(sub.name)) +
      row('Instagram', `<a href="https://instagram.com/${encodeURIComponent(sub.instagram)}" style="color:#d6336c">@${esc(sub.instagram)}</a>`) +
      row('Phone', sub.phone ? esc(sub.phone) : '<span style="color:#b9a0a8;font-weight:400">(not provided)</span>'))}
    ${section('OPTIONAL QUESTIONS (not scored)',
      answerBlock(OPTIONAL_QUESTIONS[0], sub.optional[0]) + answerBlock(OPTIONAL_QUESTIONS[1], sub.optional[1]))}
    ${section('OFFICIAL QUESTIONS', QUESTIONS.map((t, i) => answerBlock(t, sub.answers[i])).join(''))}
    ${section('EVALUATION (automatic)', evalRows)}
    ${section('SUMMARY',
      row('Final score', `${evaluation.score} / ${TOTAL}`) +
      row('Final status', `<span style="color:${color}">${status}</span>`) +
      row('Submitted', esc(when)) +
      row('Submission ID', `<span style="font-size:12px;font-weight:400">${esc(sub.submissionId)}</span>`))}
    <p style="font-size:12px;color:#8a5a6a;text-align:center;margin-top:18px">Automatic scoring is only a first pass. Please review answers marked INCORRECT manually.</p>
  </div>
</div></body></html>`;

  const text = [
    `NEW MINNIE GAME SUBMISSION – ${subjectName}`,
    `Result: ${status} (${evaluation.score}/${TOTAL})`,
    '',
    'PARTICIPANT INFORMATION',
    `Full name: ${sub.name}`,
    `Instagram: @${sub.instagram}`,
    `Phone: ${sub.phone || '(not provided)'}`,
    '',
    'OPTIONAL QUESTIONS (not scored)',
    `1) ${OPTIONAL_QUESTIONS[0]}\n   ${sub.optional[0] || '(no answer)'}`,
    `2) ${OPTIONAL_QUESTIONS[1]}\n   ${sub.optional[1] || '(no answer)'}`,
    '',
    'OFFICIAL QUESTIONS',
    ...QUESTIONS.map((t, i) => `Q${i + 1}) ${t}\n   ${sub.answers[i] || '(no answer)'}`),
    '',
    'EVALUATION',
    ...evaluation.perQuestion.map((p, i) => `Q${i + 1}: ${p.correct ? 'CORRECT' : 'INCORRECT'} (${p.detail})`),
    '',
    `Final score: ${evaluation.score}/${TOTAL}`,
    `Final status: ${status}`,
    `Submitted: ${when}`,
    `Submission ID: ${sub.submissionId}`,
  ].join('\n');

  return { subject, html, text };
}

async function postToResend(payload, idempotencyKey, apiKey) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `minnie-${idempotencyKey}`,
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const body = await res.text();
    return { ok: res.ok, status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends the submission email. Resolves only on REAL delivery acceptance by the email
 * provider (HTTP 2xx), otherwise throws. EMAIL_DRY_RUN is for local testing only and
 * is refused on Vercel / production.
 */
async function sendSubmissionEmail(sub, evaluation) {
  const mail = buildEmail(sub, evaluation);

  if (process.env.EMAIL_DRY_RUN === '1') {
    if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
      throw new Error('EMAIL_DRY_RUN is not allowed in production');
    }
    const dir = path.join(__dirname, '..', '.dev-outbox');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${Date.now()}-${sub.submissionId}.html`);
    fs.writeFileSync(file, mail.html);
    console.log(`[dry-run] email saved to ${file}`);
    return { dryRun: true, file };
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw Object.assign(new Error('RESEND_API_KEY is not configured'), { code: 'NOT_CONFIGURED' });

  const payload = {
    from: process.env.FROM_EMAIL || 'Minnie Game <onboarding@resend.dev>',
    to: [OWNER_EMAIL],
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
  };

  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await postToResend(payload, sub.submissionId, apiKey);
      if (r.ok) return { dryRun: false };
      last = new Error(`Resend responded ${r.status}: ${r.body.slice(0, 300)}`);
      if (r.status < 500 && r.status !== 429) break; // permanent error, don't retry
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

module.exports = { buildEmail, sendSubmissionEmail, OWNER_EMAIL };
