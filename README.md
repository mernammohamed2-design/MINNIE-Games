# Minnie Game 🎀🎄

Christmas quiz game for Minnie Design. Static front end (`public/`) plus one serverless function (`api/submit.js`) that scores answers privately and emails every submission.

## Deploy (about 10 minutes, free)

1. **Resend (email).** Sign up at https://resend.com **using mernammohamed2@gmail.com**. The free default sender (`onboarding@resend.dev`) can only deliver to the email you signed up with, which is exactly the owner inbox, so no domain is needed. Create an API key.
2. **Music.** Put your track at `public/assets/music.mp3`. Until then, a soft built-in music-box melody plays instead.
3. **Vercel.** Create a free account at https://vercel.com, then either:
   - drag this folder into https://vercel.com/new (or push it to GitHub and import it), or
   - run `npx vercel --prod` inside this folder.
4. In Vercel > Settings > Environment Variables add `RESEND_API_KEY` (see `.env.example`), then **redeploy**.
5. Open the public link Vercel gives you, play once as a test, and check your inbox (and spam folder the first time).

## How it works

- `public/`: all screens, animations, music. Contains **no answers and no scoring logic**.
- 6 official questions. Q2 needs 5 or more of the 8 products. Q6 (the concept behind the name "Minnie Design" = Minnie Mouse) is private: it is scored on the server and its answer never appears on the site. Winner = 6/6.
- `lib/evaluate.js`: private scoring (normalization, Arabic/English synonyms, fuzzy spelling, unique-concept counting). Runs only on the server.
- `api/submit.js`: validates, blocks spam (honeypot, minimum play time, per-IP rate limit), prevents duplicates, scores, sends the email. Returns only `score` and `winner`.
- `lib/email.js`: builds the HTML email and sends it through Resend. Success is reported only if Resend accepts the email.

If delivery fails the participant sees an error with TRY AGAIN, their answers stay saved on their device, and the full record is written to Vercel > Logs as `SUBMISSION_EMAIL_FAILED`.

## Local use and tests

```
npm test                          # scoring variants, all 64 right/wrong combinations, API, spam, duplicates
EMAIL_DRY_RUN=1 npm start         # http://localhost:3000, saves emails to .dev-outbox/ instead of sending
RESEND_API_KEY=re_xxx npm start   # real email locally
```

## Tuning the scoring

Edit the synonym lists at the top of `lib/evaluate.js` (a leading `=` means exact match only), then run `npm test`. Scoring is deterministic with no AI, so unrelated answers cannot pass by similarity. It is a first pass; all submissions are emailed so Minnie can review manually.

## Notes

- Duplicate protection: each game has a unique ID; the server and Resend's idempotency key both ignore repeats. Unfinished games are restored after a refresh, but once the result has been shown, refreshing starts again from the first page.
- The in-memory rate limit is per server instance. For stronger limits add Vercel's firewall rate limiting.
