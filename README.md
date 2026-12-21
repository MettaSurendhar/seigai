# SignStage

SignStage gives a Deaf presenter a live spoken voice they control. The presenter signs
naturally in ASL to a camera; Sign-Speak's IRIS 5 model translates it to English in real time;
a context step fixes names and technical terms using the presenter's slides, glossary and
rehearsal corrections; and the room hears it as natural speech. Audience questions come back to
the presenter as live captions.

Built for the IRIS 5 Hackathon (Build with Sign-Speak), December 2026.

## What it does

- **Rehearse** (`/p/:id/rehearse`): upload slides (PDF), add a script and glossary, sign takes,
  correct what IRIS heard. Corrections become a personal dictionary ("cafka" → "Kafka") and are
  sent to Sign-Speak as feedback. Pick and preview the voice.
- **Live** (`/p/:id/live`): camera with a signing indicator, a live strip of every line (pending,
  speaking, spoken, held, dropped) with fixed words underlined, a send delay to drop a line before
  it is spoken, **Hold voice** (`H`) that silences every device at once, slide control, room code
  and QR, and the audience questions panel.
- **Audience** (`/r/:code`): tap to join and turn on sound, hear the voice, read large captions,
  follow the slides, raise a hand and ask by voice (or by typing).

## How it works

```
camera ─WebRTC─▶ Sign-Speak IRIS 5 ─events─▶ presenter browser (segment tracker: each phrase once)
                                               │ line:final (Socket.IO)
                                               ▼
                              server: context fixer → voice queue (send delay, hold, order)
                                               │ Sign-Speak text to speech (MP3)
                                               ▼
                              every audience device: voice + captions
audience mic ─WebRTC─▶ Sign-Speak ASR ─▶ question text ─▶ presenter's questions panel
```

Sign-Speak APIs used: `/realtime/client_secrets` and `/realtime/calls` (IRIS 5 glance with
glimpse interim results, continuous recognition, sign activity detection, ASR), `/audio/speech`,
`/feedback`, `/usage`. The API key never leaves the server; browsers get one-call client secrets.

Stack: npm workspaces with `apps/web` (Vite, React, TypeScript, Tailwind), `apps/server`
(Node 20, Express, Socket.IO, TypeScript) and `packages/shared` (zod schemas and types). Data is
kept in JSON files under `apps/server/data/`. See `docs/` for the full specs.

## Run it locally

Requires Node 20.19 or newer.

```bash
npm install
cp .env.example .env        # keep MOCK_SIGN_SPEAK=true to use no API minutes
npm run dev                 # server on :8787, web on http://localhost:5173
```

Open http://localhost:5173 and enter `PRESENTER_PASSCODE` from `.env`. In mock mode, recognition
replays saved event logs, speech is a silent MP3 of the right length, and nothing calls
Sign-Speak. The hidden page `/dev/realtime` shows every real-time event, for testing real mode.

Other commands: `npm test` (Vitest, all workspaces), `npm run typecheck`, `npm run lint`,
`npm run build`, then `npm start` to serve the built app from the server.

## Deploy

`render.yaml` describes one Render web service (HTTPS is required for camera and microphone).
Set `PRESENTER_PASSCODE`, `ADMIN_PASSCODE` (both must differ from the defaults in production),
`SIGN_SPEAK_API_KEY` and `PUBLIC_BASE_URL` in the Render dashboard. A "Demo talk" is seeded on
every boot, so an empty disk still has an example.

## Safety limits

Live sessions hang up after `MAX_SESSION_SECONDS` (600), after a minute with no signing, on a
fatal error and when the page closes. New sessions are refused when fewer than
`QUOTA_RESERVE_SECONDS` remain, unless the admin passcode is used. Failed Sign-Speak calls are
shown with their error code and never retried more than once.
