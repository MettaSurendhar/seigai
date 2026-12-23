# 02 — Architecture

## Overview

```
 PRESENTER LAPTOP (browser)                 SIGNSTAGE SERVER (Node)                SIGN-SPEAK API
 ┌───────────────────────────┐   HTTPS     ┌───────────────────────────┐  HTTPS   ┌──────────────────┐
 │ Rehearse / Live pages     │────────────▶│ /api/realtime/secret      │─────────▶│ /realtime/       │
 │                           │◀────────────│  (mints s8k_cs_ secret)   │          │  client_secrets  │
 │ WebRTC camera ────────────┼─────────────┼───────────────────────────┼─────────▶│ /realtime/calls  │
 │ data channel events ◀─────┼─────────────┼───────────────────────────┼──────────│ (IRIS 5 live)    │
 │                           │  Socket.IO  │ Room hub (rooms, queues)  │          │                  │
 │ line.final ───────────────┼────────────▶│ Context fixer             │          │                  │
 │                           │             │ TTS: /audio/speech ───────┼─────────▶│ /audio/speech    │
 │ strip / questions ◀───────┼─────────────│ broadcast to room         │          │                  │
 └───────────────────────────┘             │ JSON store (presentations)│          │ /feedback        │
                                           └───────────┬───────────────┘          └──────────────────┘
 AUDIENCE PHONE (browser)                              │ Socket.IO
 ┌───────────────────────────┐                         │
 │ Audience page             │◀────────────────────────┘  voice audio (MP3) + captions + slide
 │ push-to-talk mic ─────────┼── WebRTC (asr modality) ─────────────────────────▶ Sign-Speak ASR
 │ asr transcript ───────────┼── Socket.IO ──▶ server ──▶ presenter questions panel
 └───────────────────────────┘
```

Key decisions:
- **Recognition runs browser → Sign-Speak directly over WebRTC** (lowest latency). The server only
  mints a one-call client secret. Transcript events arrive in the presenter's browser on the
  `sign-speak-events` data channel; the presenter browser forwards finalized lines to our server.
- **The server owns the pipeline after recognition:** context fixing, TTS, the voice queue and
  broadcasting, so every audience device gets the same audio and the hold control is authoritative.
- **TTS is generated once per line on the server** and broadcast as MP3 (base64 in the socket
  message, or a short-lived `/api/audio/:id` URL — prefer URL if messages exceed ~200 KB).
- **Audience questions use Sign-Speak real-time ASR** (`modalities: ["asr"]`) from the asker's
  phone. Sign-Speak allows **2 live sessions per account by default** — presenter uses 1, so only
  ONE question can be live at a time. The server runs a raise-hand queue and grants the mic to one
  asker at a time. Fallback when the slot is busy or ASR fails: the browser Web Speech API
  (Chrome/Edge/Safari) — mark captions from it as "(browser captions)" in logs only.

## Repository layout

```
signstage/
├─ CLAUDE.md
├─ docs/                       (these specs)
├─ package.json                (npm workspaces, root scripts)
├─ .env.example
├─ packages/shared/src/
│  ├─ events.ts                (Socket.IO event names + zod schemas + TS types)
│  ├─ models.ts                (Presentation, Slide, DictionaryEntry, VoiceSettings, Line, Question)
│  └─ index.ts
├─ apps/server/src/
│  ├─ index.ts                 (Express app, static web, Socket.IO)
│  ├─ config.ts                (env parsing with zod)
│  ├─ routes/
│  │  ├─ presentations.ts      (CRUD, slide upload, dictionary, voice preview)
│  │  ├─ realtime.ts           (POST /api/realtime/secret → mints client secret)
│  │  ├─ audio.ts              (GET /api/audio/:id short-lived MP3s)
│  │  └─ feedback.ts           (forward rehearsal corrections to Sign-Speak /feedback)
│  ├─ signspeak/
│  │  ├─ client.ts             (fetch wrapper: auth, errors, rate-limit headers)
│  │  ├─ realtimeSecrets.ts
│  │  ├─ tts.ts                (SpeechSynth: real + mock)
│  │  └─ feedback.ts
│  ├─ pipeline/
│  │  ├─ contextFixer.ts       (dictionary + glossary fixer; optional LLM stage)
│  │  ├─ llmFixer.ts           (Groq, guarded; optional)
│  │  ├─ voiceQueue.ts         (send delay, hold, ordering, cancel)
│  │  └─ dictionary.ts         (learn entries from raw→corrected diffs)
│  ├─ rooms/roomHub.ts         (rooms, presenter/audience membership, hand-raise queue)
│  ├─ store/jsonStore.ts       (atomic JSON file read/write)
│  └─ mock/                    (scripted IRIS events, canned MP3, fake secrets)
└─ apps/web/src/
   ├─ main.tsx, App.tsx, routes.tsx
   ├─ lib/
   │  ├─ socket.ts
   │  ├─ signspeakRealtime.ts  (WebRTC call: create, events, start/stop, hang up)
   │  ├─ segmentTracker.ts     (continuous-mode segment de-dup → finalized lines)
   │  ├─ mockRealtime.ts       (same interface, replays scripted events)
   │  ├─ pdf.ts                (pdf.js render + text extraction)
   │  ├─ audioPlayer.ts        (audience playback queue, unlock on tap)
   │  └─ webSpeechFallback.ts
   ├─ pages/
   │  ├─ Home.tsx
   │  ├─ Rehearse.tsx
   │  ├─ Live.tsx
   │  └─ Audience.tsx
   └─ components/              (LiveStrip, QuestionsPanel, SlideViewer, VoicePicker,
                                DictionaryTable, CameraPreview, HoldButton, RoomCode/QR, …)
```

## Data model (`packages/shared/src/models.ts`)

```ts
type VoiceSettings = {
  provider: "signspeak" | "elevenlabs" | "gemini";   // MVP: "signspeak"
  gender: "female" | "male";                          // signspeak: default-female | default-male
  tone: "calm" | "warm" | "energetic" | "formal";     // used only by expressive providers
  rate: number;                                       // 0.8–1.3, applied by playbackRate on audience
};

type Slide = { index: number; imageDataUrl?: string; text: string; notes?: string };

type DictionaryEntry = {
  id: string;
  heard: string;          // what IRIS produced, normalized lowercase, e.g. "cafka"
  meant: string;          // what the presenter meant, e.g. "Kafka"
  source: "rehearsal" | "manual";
  hits: number;           // times seen in rehearsal
  enabled: boolean;
};

type Presentation = {
  id: string;
  title: string;
  slides: Slide[];
  script?: string;                    // whole-talk script (optional)
  glossary: string[];                 // terms, names, acronyms
  dictionary: DictionaryEntry[];
  voice: VoiceSettings;
  createdAt: string; updatedAt: string;
};

type LineStatus = "pending" | "held" | "speaking" | "spoken" | "dropped";

type Line = {
  id: string;             // = Sign-Speak segment id (continuous) or item_id (utterance mode)
  rawText: string;        // IRIS output
  text: string;           // after context fixing
  changes: { from: string; to: string; reason: "dictionary" | "glossary" | "llm" }[];
  slideIndex: number;
  confidence?: number;    // from slr.transcript.done (relative score)
  status: LineStatus;
  createdAt: number;
};

type Question = {
  id: string;
  askerName?: string;     // optional nickname
  text: string;           // live-updating
  final: boolean;
  tags: string[];         // e.g. ["[laughter]"], ["(sounds excited — inferred)"]
  answered: boolean;
  createdAt: number;
};
```

Live session state (in memory on the server, per room):
`{ roomCode, presentationId, presenterSocketId, currentSlide, hold, sendDelayMs, lines: Line[],
   questions: Question[], handQueue: socketId[], activeAskerId?, startedAt }`.

## Socket.IO events (`packages/shared/src/events.ts`)

All payloads validated with zod on receipt. Namespaces: one default namespace, rooms by `roomCode`.

**Presenter → server**
| Event | Payload | Notes |
|---|---|---|
| `presenter:join` | `{ roomCode, presentationId, passcode }` | creates/claims room |
| `line:final` | `{ id, rawText, slideIndex, confidence? }` | one finalized phrase from IRIS |
| `line:drop` | `{ id }` | presenter cancels a pending line |
| `voice:hold` | `{ hold: boolean, mode: "queue" \| "drop" }` | authoritative hold |
| `slide:set` | `{ index }` | |
| `question:answered` | `{ id }` | |
| `hand:grant` / `hand:revoke` | `{ socketId }` | optional manual control; default is auto FIFO |
| `session:end` | `{}` | |

**Server → presenter**
| Event | Payload |
|---|---|
| `line:update` | `Line` (status changes: pending → speaking → spoken, or held/dropped) |
| `question:update` | `Question` |
| `room:stats` | `{ listeners, handQueueLength }` |

**Server → audience (room broadcast)**
| Event | Payload |
|---|---|
| `voice:play` | `{ lineId, text, audioUrl \| audioBase64, mime: "audio/mpeg" }` |
| `voice:stop` | `{}` (hold pressed — stop current audio now, clear queue) |
| `caption` | `{ lineId, text }` |
| `slide:changed` | `{ index, imageDataUrl? }` |
| `hand:granted` | `{}` (to one socket) / `hand:position` `{ position }` |

**Audience → server**
| Event | Payload |
|---|---|
| `audience:join` | `{ roomCode, nickname?, roomDevice?: boolean }` |
| `hand:raise` / `hand:lower` | `{}` |
| `question:delta` | `{ questionId, text }` (from Sign-Speak ASR deltas) |
| `question:done` | `{ questionId, text }` |
| `room:event` | `{ type: "laughter" \| "applause" \| "music", confidence }` (nice to have) |

## HTTP API (server)

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `/api/presentations` | list / create |
| GET/PATCH/DELETE | `/api/presentations/:id` | read / update title, script, glossary, voice / delete |
| PUT | `/api/presentations/:id/slides` | save extracted slides (images + text) |
| POST | `/api/presentations/:id/dictionary/learn` | `{ rawText, correctedText, segmentId? }` → learns entries, forwards feedback |
| PATCH/DELETE | `/api/presentations/:id/dictionary/:entryId` | edit / remove entry |
| POST | `/api/presentations/:id/fix` | `{ rawText, slideIndex }` → fixed text (used by rehearse preview) |
| POST | `/api/voice/preview` | `{ voice, text }` → MP3 |
| POST | `/api/realtime/secret` | `{ purpose: "presenter" \| "question", roomCode }` → `{ clientSecret, iceServers, expiresAt }` |
| GET | `/api/audio/:id` | short-lived MP3 (expires after 5 min) |
| GET | `/api/health` | `{ ok, mock }` |

`/api/realtime/secret` rules: presenter secrets require the passcode; question secrets require an
active `hand:granted` for that socket in that room. Rate-limit both (e.g. 10/min per IP).

## Additions (Dec 23, 2026)

- `RoomState` has `audienceMode: "room" | "personal"` and `startedAt`.
- Presenter → server: `room:mode { mode }`; `room-question:delta` / `room-question:done
  { questionId, text }` (questions heard by the room microphone; asker shown as "Room microphone").
- In room mode the server also sends `voice:play` to the presenter's socket, so the presenter's
  device plays the voice; `voice:stop` goes to presenter and audience. Audience devices ignore
  `voice:play` while the room is in room mode (captions only).
- `POST /api/realtime/secret` with `purpose: "question"` is also allowed for a presenter passcode
  (room microphone); audience askers still need the turn.
- `GET /api/me` → `{ role: "admin" | "presenter" | "visitor" }` for the Admin badge.
- **Open access (no sign-in).** The browser makes a random device id (localStorage) and sends it
  as `x-visitor-id` and in the Socket.IO handshake (`auth.visitorId`). A talk a visitor creates
  gets `ownerId`; each device sees only its own talks and gets its own copy of "Demo talk"
  (`copiedFrom: "demo-talk"`). The admin passcode sees everything and has no limits; the optional
  presenter passcode edits talks with no owner. In real mode `limits/dailyLimits.ts` caps each
  device's sessions, questions and voice previews per UTC day, plus a cap across all devices.
- **Usage log.** `POST /api/usage-events` takes batches of anonymous feature events from
  `lib/analytics.ts`; the server adds coarse device facts parsed from the User-Agent and also
  records its own events (room opened, line voiced, question received, Sign-Speak session, limit
  reached). Daily JSON Lines files in `DATA_DIR/usage`. `GET /api/analytics/summary?days=` and
  `/api/analytics/events.csv` are admin-only and feed the `/usage` page. No names or IP addresses.
- Web routes: `/r/:code/screen` is the projector caption screen (no sound).
- Storage: with `DATABASE_URL` (free Postgres such as Neon), talks are rows of
  `seigai_presentations` (JSON) and usage events rows of `seigai_usage_events`, read once into
  memory and written through (`store/pgStore.ts`, `analytics/pgEventLog.ts`; tables created on
  start). Without it, files in `DATA_DIR` (default `apps/server/data`). Render's free plan has
  no persistent disk, hence the database. The demo seed adds illustrated slides to a demo that has none,
  without touching its rules.

## Deployment

- One Render (or Railway) web service: `npm run build` then `npm start`. Node 20.
- HTTPS is provided by the host (needed for camera/mic and WebRTC).
- Persistent disk optional: if the host disk is ephemeral, seed a demo presentation on boot from
  `apps/server/seed/demo.json` so judges always find a ready example.
- Free tiers may sleep; mention a ~1 minute cold start in the judge instructions, or use a paid
  starter instance through Jan 5.
