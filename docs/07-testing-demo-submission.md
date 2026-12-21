# 07 — Testing, demo video and submission

## Mock mode (`MOCK_SIGN_SPEAK=true`)

- Web: `mockRealtime.ts` implements the same interface as `signspeakRealtime.ts` and replays a
  fixture of events with realistic timing (`session.created` → `session.admitted` →
  `sign_activity_detection.activity` → `slr.transcript.delta` … → segments becoming `final`).
  Ship at least 3 fixtures: a short talk on the demo slides, one with a misrecognised name
  ("cafka" for "Kafka"), and one with a disconnect mid-talk.
- Server: mock secret endpoint, mock TTS (short beep MP3 + the text), mock usage endpoint.
- A dev panel (only in mock mode) to inject a typed line as if IRIS produced it — the fastest way
  to test the pipeline and the strip.
- An audience-question mock that streams a typed sentence as ASR deltas.

## Automated tests (Vitest)

| Module | Must cover |
|---|---|
| segmentTracker | emit-once, order, text change before final, dropped tentative, reconnect, long-text split |
| dictionary | learn from diff, ignore casing/punctuation/function words, hits threshold |
| contextFixer | dictionary replace (longest first, case), glossary fuzzy (threshold, length guard), fingerspelling join, no change when nothing matches |
| llmFixer guards | length change, new numbers, too many new words, invalid JSON → fallback |
| voiceQueue | send delay, drop during delay, hold queue vs drop, release order, stop broadcast |
| roomHub | room codes unique, hand queue FIFO, one active asker, cleanup on disconnect |
| zod schemas | reject malformed socket payloads |

## Manual test checklist (real mode, before recording the demo)

- [ ] Chrome + Safari (iPhone) + Chrome (Android) audience pages play audio after tapping Join.
- [ ] Presenter camera framing guide visible; signing pill toggles with real signing.
- [ ] 5-minute talk: delay stays ≤ 4 s median (read the top bar), no duplicates.
- [ ] Hold stops audio on all devices within a moment; release plays queued lines in order.
- [ ] Dictionary rule learned in rehearsal fixes the same term live.
- [ ] Question from a phone appears live on the presenter panel; Answered works.
- [ ] End session hangs up the Sign-Speak call (usage stops increasing).
- [ ] Keyboard-only use of the Live page works; screen reader announces captions.

## Demo video (≤ 3 minutes, YouTube or Vimeo, public or unlisted)

Use only people who agreed to appear. No copyrighted music. English or ASL; add captions.

1. **0:00–0:20 — The problem.** A Deaf presenter signs to a room; text on screen: "Who checks what
   the interpreter says in your name?" One line of evidence (interpreters may not voice accurately).
2. **0:20–0:55 — Rehearse.** Upload slides; sign a line with a name; IRIS gets it wrong; correct it
   once; show the dictionary rule appear.
3. **0:55–1:55 — Live.** Split screen: presenter's Live page (camera, strip with a highlighted fix,
   pending line being dropped, hold) and an audience phone playing the voice with captions.
4. **1:55–2:30 — Questions.** An audience member raises a hand, asks; question appears live with
   punctuation on the presenter panel; presenter signs the answer, room hears it.
5. **2:30–3:00 — How it works + impact.** One architecture slide (IRIS 5 WebRTC → context fixer →
   Sign-Speak TTS → room; Sign-Speak ASR for questions), and a closing line on who it helps.

## Submission form checklist (from the hackathon page)

- [ ] Name, email, project name, 1–2 sentence description.
  Draft: "SignStage gives Deaf presenters a live voice they control: natural ASL becomes spoken
  English for the room in seconds, using their slides and rehearsal to get names and terms right,
  with audience questions captioned back to them."
- [ ] Problem solved and target audience (Deaf ASL presenters: students, teachers, professionals,
  speakers; their hearing audiences).
- [ ] Which parts are new (all built Dec 16–31, 2026) — max 1,000 characters.
- [ ] Working prototype link, free for judges, live through Jan 5, 2027 + judge passcode and
  two-tab test instructions (`/about`).
- [ ] Demo video link (≤ 3 min).
- [ ] How Sign-Speak is integrated (max 1,000 chars): Real-time WebRTC sign recognition
  (`/realtime/client_secrets`, `/realtime/calls`, IRIS 5 glance + glimpse interim, continuous
  recognition and sign activity detection), text to speech (`/audio/speech`) for the presenter's
  voice, real-time ASR (`asr.1`) for audience questions, and `/feedback` with rehearsal corrections.
- [ ] Technical verification: public or shared GitHub repo, or a walkthrough (max 1,000 chars).
- [ ] Optional: repo link, team name, collaborators.
- [ ] Product feedback: ease-of-use rating 1–5, what worked, what to improve (keep notes as you
  build — e.g. docs clarity on beta headers, session limits).
- [ ] Entries cannot be edited after submitting — check every link in a private window first.
