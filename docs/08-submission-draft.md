# 08 — Submission draft and what is left

Drafts for the hackathon form (see `docs/07` for the checklist). Every field marked with a limit
is within it; re-count after editing. Replace the bracketed parts.

## Project name
SignStage

## Description (1–2 sentences)
SignStage gives Deaf presenters a live voice they control: natural ASL becomes spoken English for
the room in seconds, using their slides and rehearsal corrections to get names and terms right,
with audience questions captioned back to them.

## Problem and target audience
Deaf ASL presenters (students, teachers, professionals, speakers) usually depend on an interpreter
to voice them. They cannot check what is said in their name, technical terms are often voiced
wrong, and interpreters are scarce. SignStage lets the presenter sign naturally, see exactly what
the room hears, fix it before it is spoken, and read audience questions as live captions. Their
hearing audiences get a clear voice and captions on their own phones.

## What is new (max 1,000 characters)
Everything was built during the hackathon, Dec 16–31, 2026: the Rehearse page (PDF slides, script,
glossary, takes, corrections that train a personal dictionary), the context fixer (dictionary,
fuzzy glossary/slide matching, fingerspelling joins, optional guarded Claude Haiku pass that may
only fix spelling, casing and punctuation), the Live page (camera, signing indicator, live strip
with every fix visible, send delay, drop, instant Hold voice for all devices, slide control, QR
room code, keyboard shortcuts), the voice queue that keeps lines in order and hides speech
latency, the audience page (tap to join, voice, large captions, slide sync), raise-hand questions
with one asker at a time and live captions to the presenter, transcript export, and a full mock
mode with recorded event replays so it runs without using API minutes.

## How Sign-Speak is integrated (max 1,000 characters)
Real-time WebRTC sign recognition: our server mints one-call client secrets
(/realtime/client_secrets) and the browser connects to /realtime/calls with IRIS 5 glance,
glimpse interim results, continuous recognition and sign activity detection (falling back to
manual start/stop if the previews are refused). Finalized segments are spoken once each.
Text to speech (/audio/speech) gives the presenter's voice, generated during the send delay and
broadcast to every audience device. Real-time ASR (asr.1, with the talk's glossary as a hint)
captions audience questions, one asker at a time to fit the session limit. Rehearsal corrections
go to /feedback with the segment id. /usage drives a quota guard and usage meter. The API key
never reaches the browser.

## Technical verification
Repository: [link]. Run `npm install`, `npm test` (169 Vitest tests) and `npm run dev` in mock
mode; `/about` on the live site walks through a two-tab test.

## Prototype link and judge access
[https://your-app.onrender.com] — judge passcode: [set PRESENTER_PASSCODE on Render]. Two-tab
test instructions are at `/about`. Live through Jan 5, 2027.

## Product feedback notes (keep adding while testing)
- Docs: the beta header for two preview features (comma-separated) was easy to find; nesting of
  `slr.*` fields only by schema, an example with continuous + sign activity detection would help.
- Unclear: whether an ASR-only call needs a video m-line, whether ASR output is punctuated, and
  whether the `Location` header is exposed to browsers (CORS).
- [Add what the real tests show: latency, admission time, accuracy on names.]

---

## What is left (needs you)

1. **Real-mode checks** (about 20 minutes of quota in total; `MOCK_SIGN_SPEAK=false`, then back):
   - `/dev/realtime`: Connect in Auto, sign 30 s, Hang up, Save event log → send it to Claude
     Code to become a fixture and to close the open questions in `docs/03`.
   - Live page with a phone as audience: 2-minute talk, delay ≤ 4 s, Hold silences the phone.
   - A spoken question from a phone appears with punctuation.
   - `docs/07` manual checklist (Chrome, iPhone Safari, Android Chrome).
2. **Deploy**: create the Render service from `render.yaml`; set `PRESENTER_PASSCODE`,
   `ADMIN_PASSCODE`, `SIGN_SPEAK_API_KEY`, `PUBLIC_BASE_URL` (and `ANTHROPIC_API_KEY` +
   `CONTEXT_LLM_ENABLED=true` only if you want the AI fixer). Open `/about` from a fresh device.
3. **Demo video** (≤ 3 min, consenting people only, no copyrighted music): script in `docs/07`.
4. **Submit by Dec 31 afternoon ET**, after checking every link in a private window.
