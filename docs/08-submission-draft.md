# 08 — Submission draft and what is left

Drafts for the hackathon form (see `docs/07` for the checklist). Every field marked with a limit
is within it; re-count after editing. Replace the bracketed parts.

## Project name
Seigai (Tamil சைகை, "sign" or "gesture")

## Description (1–2 sentences)
Seigai gives Deaf presenters a live voice they control: natural ASL becomes spoken English for
the room in seconds, using their slides and rehearsal corrections to get names and terms right,
with audience questions captioned back to them.

## Problem and target audience
Deaf ASL presenters (students, teachers, professionals, speakers) usually depend on an interpreter
to voice them. They cannot check what is said in their name, technical terms are often voiced
wrong, and interpreters are scarce. Seigai lets the presenter sign naturally, see exactly what
the room hears, fix it before it is spoken, and read audience questions as live captions. Their
hearing audiences get a clear voice and captions on their own phones.

## What is new (max 1,000 characters)
Everything was built during the hackathon, Dec 16–31, 2026: Rehearse (PDF slides, glossary, takes,
corrections that train a personal dictionary); a context fixer (dictionary, fuzzy matching to slide
terms, fingerspelling joins, then a guarded AI pass on Groq that may only fix spelling, casing,
punctuation and word order, never content); a live console where every fix is visible, with send
delay, Drop and instant Hold; Room speakers (the presenter's device voices the room, plus a
projector caption screen) or Personal devices (phones with earbuds); raise-hand questions captioned
to the presenter with an on-screen alert; open access with no sign-in, per-device talks and fair
daily limits; an anonymous usage page; a light and dark plum design for phones to laptops; and a
mock mode that runs without API minutes.

## How Sign-Speak is integrated (max 1,000 characters)
Real-time WebRTC sign recognition: our server mints one-call client secrets
(/realtime/client_secrets) and the browser connects to /realtime/calls with IRIS 5 glance,
glimpse interim results, continuous recognition and sign activity detection (falling back to
manual start/stop if the previews are refused). Finalized segments are spoken once each.
Text to speech (/audio/speech) gives the presenter's voice, generated during the send delay and
broadcast to every audience device. Real-time ASR (asr.1, with the talk's glossary as a hint)
captions audience questions, one asker at a time to fit the session limit. Rehearsal corrections
go to /feedback with the segment id. /usage drives a quota guard and usage meter. Tested for
real: mode A (continuous + sign activity detection) is accepted and ready in 3.5–5 s. The API key
never reaches the browser.

## Technical verification
Repository: https://github.com/MettaSurendhar/seigai. Run `npm install`, `npm test` (218 Vitest
tests) and `npm run dev` in mock mode; `/about` on the live site walks through a two-tab test.

## Prototype link and judge access
https://seigai.onrender.com. No sign-in needed: open it, choose Rehearse or Go live on "Demo
talk", and join as audience from a phone or a second tab. Two-tab test instructions are at
`/about`. Live through Jan 5, 2027.

## Product feedback notes (keep adding while testing)
- Docs: the beta header for two preview features (comma-separated) was easy to find; nesting of
  `slr.*` fields only by schema, an example with continuous + sign activity detection would help.
- Unclear: whether an ASR-only call needs a video m-line, whether ASR output is punctuated, and
  whether the `Location` header is exposed to browsers (CORS).
- Real tests: mode A accepted on the first try; ready to sign in 3.5–5 s (one cold start 9.6 s).
  ASR is cased and punctuated, but a short pause ends an item with a full stop mid-sentence.
- An ASR example for "questions from a second participant" (one asker at a time, two live
  sessions) would help; we found the session limit by reading the docs carefully.
- [Add recognition accuracy on names once the ASL clip test is done.]

---

## What is left (needs you)

Done: real-mode tests of recognition sessions, voice, questions and limits; deployed at
https://seigai.onrender.com on Render's free plan with a Neon Postgres (talks and usage survive
restarts) and Groq AI fixes; a GitHub Actions schedule keeps it awake through Jan 6.

1. **Real recognition test** with a consented ASL clip through OBS Virtual Camera
   (`docs/09` Step 3, about 3 minutes of quota). Add the accuracy notes above.
2. **Demo video** (≤ 3 min, consenting people only, no copyrighted music): script in `docs/07`.
3. **Submit by Dec 31 afternoon ET**, after checking every link in a private window.
