# Seigai

*Seigai (சைகை) is Tamil for "sign" or "gesture".*

Seigai gives a Deaf presenter a live spoken voice they control. The presenter signs
naturally in ASL to a camera; Sign-Speak's IRIS 5 model translates it to English in real time;
a context step fixes names and technical terms using the presenter's slides, glossary and
rehearsal corrections; and the room hears it as natural speech. Audience questions come back to
the presenter as live captions.

Built for the IRIS 5 Hackathon (Build with Sign-Speak), December 2026.

## What it does

- **Rehearse** (`/p/:id/rehearse`): upload slides (PDF), add a script and glossary, sign takes,
  correct what IRIS heard. Corrections become a personal dictionary ("cafka" → "Kafka") and are
  sent to Sign-Speak as feedback. Pick and preview the voice.
- **Before live**: choose how the audience listens.
  - **Room speakers**: the presenter's device plays the voice through the venue's sound system
    (output device picker, a test sound with a visible level meter for a presenter who cannot hear
    it). Optional caption screen for a projector (`/r/:code/screen`), questions captioned from
    the room microphone, and a QR code for captions on phones.
  - **Personal devices**: each person scans a QR code and listens on their own phone with earbuds.
- **Live** (`/p/:id/live`): camera with a signing indicator, a transcript of what is speaking now,
  what is up next (with a countdown and Drop) and what was said, fixed words marked, **Hold voice**
  (`H`) that silences every device at once, slide control, the questions panel, and session
  settings (send delay, hold behaviour, listening mode, transcript download).
- **Audience** (`/r/:code`): tap to join and turn on sound, read large captions, follow the slides,
  raise a hand and ask by voice (or by typing). In room-speakers mode phones show captions only.

Light and dark themes (plum palette, Atkinson Hyperlegible Next), keyboard shortcuts, and layouts
for phones, tablets and laptops.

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

Open http://localhost:5173. There is no sign-in: each browser gets an anonymous device id and its
own copy of "Demo talk". To try the audience page
on a phone on the same Wi-Fi, run `LAN=1 npm run dev` and open the presenter page with the
computer's network address (for example `http://192.168.0.10:5173`), so the room link and QR code
point to an address the phone can reach. Phones need HTTPS for the microphone, so questions are
typed in this setup. In mock mode, recognition
replays saved event logs, speech is a silent MP3 of the right length, and nothing calls
Sign-Speak. The hidden page `/dev/realtime` shows every real-time event, for testing real mode.

Other commands: `npm test` (Vitest, all workspaces), `npm run typecheck`, `npm run lint`,
`npm run build`, then `npm start` to serve the built app from the server.

## Deploy

`render.yaml` describes one Render web service (HTTPS is required for camera and microphone).
Set `ADMIN_PASSCODE` (must differ from the default in production),
`SIGN_SPEAK_API_KEY` and `DATABASE_URL` in the Render dashboard. Render's free file system is
wiped on every restart, deploy and sleep, so talks, learned rules and usage events are kept in a
free Postgres database (Neon recommended): set `DATABASE_URL` to its connection string and the
server creates its two tables on first start. Without `DATABASE_URL` it uses files in
`DATA_DIR` (default `apps/server/data`). A "Demo talk" with an
illustrated six-slide deck is added on first boot; the same deck is in
`apps/server/seed/demo-talk.pdf` for uploading or for a demo video.

## Safety limits

Live sessions hang up after `MAX_SESSION_SECONDS` (600), after a minute with no signing, on a
fatal error and when the page closes. New sessions are refused when fewer than
`QUOTA_RESERVE_SECONDS` remain, unless the admin passcode is used. Failed Sign-Speak calls are
shown with their error code and never retried more than once.

Because anyone can open the app, real mode also limits each device per day (UTC): live sessions
of at most `VISITOR_SESSION_SECONDS` (180), `VISITOR_SESSIONS_PER_DAY` (5) sessions,
`VISITOR_QUESTIONS_PER_DAY` (10) questions and `VISITOR_PREVIEWS_PER_DAY` (20) voice previews,
plus `ALL_VISITORS_SESSIONS_PER_DAY` (60) sessions across all devices. A device sees only the talks
it created. The admin passcode is exempt.

## Usage page

`/usage` (admin passcode) shows how many devices used Seigai, presenters and audience, live
sessions, lines spoken and questions, active devices per day, which features were used, and the
device type, operating system and browser mix, with a CSV export of every event. Events are
anonymous: a random device id, the feature, and coarse device facts (type, OS, browser, screen
size, language, time zone). No names, IP addresses, transcripts, audio or video are stored, and
nothing is counted when the browser sends Do Not Track or Global Privacy Control. Logs are daily
rows in the `seigai_usage_events` table (or JSON Lines files in `DATA_DIR/usage` without a database).
