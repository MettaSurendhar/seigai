# 06 — Build plan (milestones in order)

Today is Dec 22; submission closes **Dec 31, 11:59 PM ET**. Each milestone ends with
`npm run typecheck && npm test` and a short summary. Work in mock mode unless a step says
"real mode check".

## M0 — Scaffold (Dec 22)
- npm workspaces: `apps/web` (Vite React TS + Tailwind + React Router), `apps/server`
  (Express + Socket.IO + TS, `tsx` for dev), `packages/shared` (zod schemas + types).
- Root scripts from CLAUDE.md; dev proxy from Vite to the server (`/api`, `/socket.io`).
- `config.ts` parses env with zod; `/api/health` returns `{ ok: true, mock }`.
- JSON store with atomic writes; seed "Demo talk" presentation on boot.
- Done when: `npm run dev` shows Home with the demo presentation; typecheck/tests pass.

## M1 — Sign-Speak real-time spike (Dec 22–23) — real mode check
- Server: `POST /api/realtime/secret` (presenter purpose, passcode-protected).
- Web: `signspeakRealtime.ts` implementing the WebRTC flow from `docs/03-sign-speak-api.md`;
  a hidden `/dev/realtime` page that connects, logs every event, has Start/Stop/Hang up buttons.
- Try mode A (continuous + SAD), then B, then C; record which beta headers the account accepts.
- Answer the "Open questions" in `docs/03` and write the answers into that file.
- Build `mockRealtime.ts` that replays recorded real events (save a real event log as a JSON
  fixture in `apps/web/src/mock/fixtures/`) through the same interface.
- Done when: a real 30-second test produces finalized text on the dev page; the same flow runs
  from the fixture in mock mode. **Use < 3 minutes of quota.**

## M2 — Rehearse page (Dec 23–24)
- PDF upload → pdf.js images + text per slide → `PUT /slides`.
- Script textarea, glossary chips + "Suggest from slides".
- Take flow: start/stop take (real-time call), result card, edit "What I meant", Save →
  `dictionary/learn` (diff → entries; feedback fire-and-forget).
- `contextFixer` stages 1–2 with unit tests; `POST /fix` preview on the result card.
- Dictionary table; voice picker; `POST /api/voice/preview` (Sign-Speak TTS, mock in mock mode).
- Done when: uploading a PDF, doing a mock take, correcting it, and re-running shows the
  dictionary fixing the same mistake; voice preview plays.

## M3 — Rooms and audience page (Dec 25–26)
- Room hub: create room on `presenter:join`, room code (4 letters, no ambiguous letters), QR.
- Audience join, audio unlock, `voice:play` queue player, captions, slide sync, voice:stop.
- Voice queue on the server (send delay, hold queue/drop, ordering) with unit tests.
- Done when: in mock mode, two browser windows (presenter + audience) — mock lines are fixed,
  voiced (mock MP3), captioned, held and released correctly.

## M4 — Live page (Dec 26–27)
- Layout per `docs/05`: camera, signing pill, live strip with statuses, preview card, drop ✕,
  hold, slide control, top bar stats, connection banners, keyboard shortcuts.
- `segmentTracker` with unit tests (continuous + utterance modes).
- Wire real recognition → `line:final` → pipeline. Real Sign-Speak TTS.
- Reconnect logic, MAX_SESSION_SECONDS auto-end, idle auto-end, sendBeacon hang-up.
- Done when (real mode check, ≤ 5 minutes quota): a 2-minute live talk is heard on a phone with
  ≤ 4 s delay, no duplicated or missing lines, hold works instantly.

## M5 — Audience questions (Dec 27–28)
- Raise-hand queue, grant flow, question client secret (`modalities: ["asr"]`), push-to-talk with
  `asr.mute/unmute`, 60 s cap, Send/Cancel, typed fallback, Web Speech fallback.
- Questions panel on Live page with live text, punctuation rules, Answered/Hide.
- Done when (real mode check, ≤ 2 minutes): a spoken question from a phone appears live on the
  presenter panel with punctuation.

## M6 — Polish, deploy, accessibility (Dec 28–29)
- Deploy to Render/Railway; HTTPS; env vars; seeded demo; passcode.
- Accessibility pass: keyboard-only run-through, screen reader labels, contrast, text sizes.
- Error/empty states copy from `docs/05`. Usage meter.
- Judge instructions page `/about` (what it is, how to test with two tabs, passcode, privacy).
- Done when: a fresh device can follow `/about` and complete presenter + audience test.

## M7 — Nice to have (only if M0–M6 are done by Dec 29 evening)
Pick in this order, each behind a flag:
1. LLM context fixer stage 3 (`CONTEXT_LLM_ENABLED`) with guards and tests.
2. Expressive voice provider for tone.
3. Room reactions via Speechmatics.
4. Transcript export (.txt / .vtt).

## M8 — Demo video and submission (Dec 30–31)
- Follow `docs/07-testing-demo-submission.md`. Submit by Dec 31 afternoon ET, not at 11:59 PM.

## Quota budget (about 100 minutes total — confirm with GET /usage in M1)
| Use | Minutes |
|---|---|
| M1 spike | 3 |
| M2 rehearsal real checks | 5 |
| M4 live checks | 10 |
| M5 question checks | 3 |
| Full rehearsal for demo | 15 |
| Demo recording (several takes) | 25 |
| Judges (Jan 1–5) — reserve | 30 |
| Spare | 9 |

TTS seconds also count — keep previews short. Add a server-side guard that refuses new live
sessions when remaining quota < `QUOTA_RESERVE_SECONDS` (default 1800) unless the passcode
is the admin passcode.
