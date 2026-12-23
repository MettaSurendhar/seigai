# SignStage — Claude Code guide

SignStage gives a Deaf presenter a live spoken voice. The presenter signs naturally in ASL to a
camera, Sign-Speak's IRIS 5 model translates it to English in real time, a context step fixes names
and technical terms using the presenter's slides, script and rehearsal corrections, and the
audience hears it as natural speech. Audience questions come back to the presenter as live
captions.

This is a hackathon entry for the IRIS 5 Hackathon (Build with Sign-Speak).
**Hard deadline: Dec 31, 2026, 11:59 PM ET.** The deployed app must stay live for judges through
Jan 5, 2027. Favour a working, polished core over extra features.

## Read these first (in order)

1. `docs/01-product-spec.md` — what we are building, pages, user stories, acceptance criteria
2. `docs/02-architecture.md` — stack, folders, data model, socket events
3. `docs/03-sign-speak-api.md` — verified Sign-Speak API details (WebRTC real time, TTS, ASR, REST)
4. `docs/04-live-pipeline.md` — the live translation pipeline, context fixer, voice queue, latency
5. `docs/05-ui-spec.md` — every screen, its layout, states and accessibility rules
6. `docs/06-build-plan.md` — milestones in build order, with "done when" checks
7. `docs/07-testing-demo-submission.md` — mock mode, tests, demo script, submission checklist

## Stack (do not change without asking)

- Monorepo with npm workspaces: `apps/web` (Vite + React + TypeScript + Tailwind) and
  `apps/server` (Node 20 + Express + Socket.IO + TypeScript). Shared types in `packages/shared`.
- Sign-Speak API for sign recognition (WebRTC), text-to-speech and speech recognition.
- Optional: Groq API (fast open model, `CONTEXT_LLM_MODEL`) for the context fixer, behind
  the `CONTEXT_LLM_ENABLED` flag.
- Storage: a small repository module with two backends: a free Postgres (Neon) when
  `DATABASE_URL` is set (production on Render's free plan, which has no persistent disk), and
  JSON files in `apps/server/data/` otherwise (development and tests). No other database.
- Deploy as ONE service (server serves the built web app) on Render or Railway, over HTTPS
  (camera and mic need HTTPS).

## Commands (create these in milestone 0)

- `npm install` — install all workspaces
- `npm run dev` — run server (port 8787) and web (port 5173, proxied to the server) together
- `npm run build` — build shared, web and server
- `npm start` — run the production server, which serves `apps/web/dist`
- `npm test` — run Vitest unit tests in all workspaces
- `npm run typecheck` / `npm run lint`

## Non-negotiable rules

1. **Never expose `SIGN_SPEAK_API_KEY` to the browser.** The browser only ever receives a
   one-call client secret (`s8k_cs_...`) minted by our server. Same for `GROQ_API_KEY`.
2. **Protect the free API minutes (we have about 100).** Every feature must work in
   `MOCK_SIGN_SPEAK=true` mode, which replays scripted recognition events and returns a canned
   MP3, with no network calls to Sign-Speak. Develop in mock mode; switch to real mode only to
   verify a milestone. Live sessions auto-hang-up after `MAX_SESSION_SECONDS` (default 600) and
   after 60 s with no signing.
3. **The context fixer must never invent content.** It may only fix spelling of names/terms,
   casing, punctuation and obvious word-order glitches. If unsure, it returns IRIS's text unchanged.
   Every change must be visible on the presenter's screen.
4. **The presenter is always in control.** A "Hold voice" control stops all outgoing speech
   instantly; a short configurable send delay lets the presenter drop a line before it is spoken.
5. **Accessibility is a judging criterion (15%).** Follow `docs/05-ui-spec.md`: large type,
   high contrast, every control usable by keyboard, visual (never sound-only) feedback for the
   presenter, `aria-live` for captions.
6. Preview Sign-Speak features (continuous recognition, sign activity detection) need beta
   headers and may change. Always keep the manual start/stop fallback working.
7. Use only consenting people in any recorded footage. No copyrighted music or media in the app
   or demo.

## Coding conventions

- TypeScript strict mode everywhere. Shared event and model types live in `packages/shared`
  and are imported by both apps; never duplicate them.
- Keep provider code behind interfaces: `SignRecognizer`, `SpeechSynth`, `SpeechRecognizer`,
  `ContextFixer`. Each has a real and a mock implementation.
- Small, focused modules. No file over ~300 lines.
- Validate all socket payloads and HTTP bodies with `zod`.
- Log with a tiny logger that prefixes `[signstage]`; never log keys, client secrets or audio.
- Write unit tests for pure logic: segment de-duplication, dictionary learning, context fixer
  guards, voice queue. UI tests are optional.
- When something in the Sign-Speak docs is unclear, check https://docs.sign-speak.com/llms.txt
  and the OpenAPI spec at https://api.sign-speak.com/v1/openapi.json (if reachable) before
  guessing, and note the assumption in `docs/03-sign-speak-api.md` under "Open questions".

## Environment variables

See `.env.example`. Required in real mode: `SIGN_SPEAK_API_KEY`. Everything else has defaults.

## Working style for this project

- Work milestone by milestone from `docs/06-build-plan.md`. At the end of each milestone, run
  `npm run typecheck && npm test`, then summarise what works and what is left.
- Ask before adding a new dependency that is large or needs an external account.
- If a Sign-Speak call fails, surface the error code and message in the UI; do not silently retry
  more than once (quota matters).
