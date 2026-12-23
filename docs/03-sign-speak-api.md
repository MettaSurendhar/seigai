# 03 — Sign-Speak API reference (what we use)

Source: https://docs.sign-speak.com (index: https://docs.sign-speak.com/llms.txt), checked
Dec 21–22, 2026. Base URL: `https://api.sign-speak.com/v1`. The API allows CORS from any origin.
**Verify anything marked (verify) against the live docs before relying on it.**

## Authentication

- Header: `Authorization: Bearer <key>` (preferred). `X-API-Key: <key>` also accepted.
- Key types:
  - `s8k_sk_…` secret key — **server only**. Ours lives in `SIGN_SPEAK_API_KEY`.
  - `s8k_pk_…` publishable key — browser-safe if given a per-key quota. **We do not use it.**
  - `s8k_cs_…` client secret — minted per real-time call by our server; browser uses it once.
- Keys are shown only once when created (in the portal https://client.sign-speak.com).

## Models

- Sign recognition: `iris.5.glimpse` (fastest), `iris.5.glance` (default for real time),
  `iris.5.view`, `iris.5.gaze` (most accurate on long recorded video). `GET /models` lists them.
- Continuous recognition and Sign Activity Detection need `iris.5.glance` or higher as the
  final model.
- Published median live latencies (company figures): final caption — glimpse 0.86 s, glance
  1.91 s, view 2.09 s, gaze 3.37 s. Continuous mode lock-in — glance 3.3 s, view 5.4 s, gaze 6.4 s.
- **Our defaults:** live final model `iris.5.glance`; interim model `iris.5.glimpse`
  (`slr.interim.model`) for fast on-screen deltas. Make both configurable via env.

## Real time (WebRTC) — used for rehearsal takes, live presenting and audience questions

### 1. Mint a client secret (server)

```http
POST /v1/realtime/client_secrets
Authorization: Bearer $SIGN_SPEAK_API_KEY
Content-Type: application/json
Sign-Speak-Beta: slr-continuous          # only when using preview fields (verify header format
                                          # for multiple beta values, e.g. comma-separated)

{
  "session": {
    "modalities": ["slr"],
    "slr": {
      "model": "iris.5.glance",
      "interim": { "model": "iris.5.glimpse", "rate_hz": 2 },
      "fps": 15,
      "eagerness": "balanced",
      "continuous": true,                                     // preview
      "sign_activity_detection": { "enabled": true, "autotrigger": true }   // preview
    }
  },
  "expires_after_seconds": 60,
  "metadata": { "app": "signstage", "room": "ABCD" }
}
```
(verify exact nesting of `slr.interim.*`, `slr.continuous`, and where `expires_after_seconds`
sits — the docs list them as dotted config fields.)

Response contains `client_secret.value` (`s8k_cs_…`), `client_secret.expires_at`, and
`ice_servers`. The secret is valid for ONE call; `expires_after_seconds` 10–600, default 60
(waiting-room time does not count). **Session config is locked at minting** — `session.update`
returns `session_update_not_allowed`. `metadata` ≤ 2,048 bytes.

For audience questions mint with `"modalities": ["asr"]` and `"asr": { "model": "asr.1",
"hint": "<presentation title and glossary terms>" }`.

### 2. Create the call (browser)

```js
const pc = new RTCPeerConnection({ iceServers });               // from the secret response
const events = pc.createDataChannel("sign-speak-events");
events.onmessage = (e) => handleEvent(JSON.parse(e.data));

// The SDP offer MUST contain an audio section before the video section.
// Presenter: no mic needed → add an audio transceiver first, then the camera track.
pc.addTransceiver("audio", { direction: "sendonly" });           // (verify direction value)
const media = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
media.getVideoTracks().forEach((t) => pc.addTrack(t, media));

await pc.setLocalDescription(await pc.createOffer());
// Either trickle ICE (PATCH callUrl) or wait for ICE gathering to complete before POSTing.
const res = await fetch("https://api.sign-speak.com/v1/realtime/calls", {
  method: "POST",
  headers: { Authorization: `Bearer ${clientSecret}`, "Content-Type": "application/sdp" },
  body: pc.localDescription.sdp,
});
// 201 Created; Location header = call URL; body = SDP answer
const callUrl = new URL(res.headers.get("Location"), "https://api.sign-speak.com");
await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });

const send = (ev) => events.send(JSON.stringify({ event_id: crypto.randomUUID(), ...ev }));
send({ type: "slr.start" });   // not needed when sign activity detection autotrigger is on
// …
send({ type: "slr.stop" });
await fetch(callUrl, { method: "DELETE", headers: { Authorization: `Bearer ${clientSecret}` } });
pc.close();
```

For audience questions: `getUserMedia({ audio: true })`, add the mic track (audio section
first). Whether a video section is required for ASR-only sessions is unknown (verify); if needed,
add `pc.addTransceiver("video", { direction: "inactive" })` after the audio.

- Trickle ICE: `PATCH <callUrl>` with `Content-Type: application/trickle-ice-sdpfrag` → 204.
  ICE restarts are not supported (on failure: hang up and start a new call with a new secret).
- Hang up: `DELETE <callUrl>` with the client secret (or our server can end it with the secret
  key). **Closing the peer connection alone sends no `session.ended`** — always DELETE.

### 3. Data channel events (`sign-speak-events`, JSON)

Client events need `type` and an `event_id` unique within the session; server replies echo it as
`client_event_id`.

Session lifecycle (server → client):
- `session.created`
- `session.waiting` — `session.queue_position` (1 = next; null = unknown). Show "Connecting… you
  are #N in line".
- `session.admitted` — `session { id, object: "realtime.session", status: "active", created_at,
  expires_at, config }`. Admission takes a few seconds even with no queue.
- `session.ended` — `reason`: `hung_up` | `expired` | `waiting_timeout` | `quota_exceeded` |
  `worker_error`.
- `error` — has `fatal`; a fatal error ends the session.
- `usage.update` — `usage.input_seconds` (running total). Show it on the presenter screen.

Sign recognition:
- client → server: `slr.start` (optional `preroll_frames`), `slr.stop`
- server → client: `slr.started`, `slr.stopped`
- `slr.transcript.delta` — text so far while signing; shares `item_id` with the done event.
- `slr.transcript.done`:
  ```json
  { "type": "slr.transcript.done", "item_id": "item_…", "model": "iris.5.glance",
    "text": "Hi, how are you?",
    "segments": [{ "id": "seg_…", "start": 0.6, "end": 2.4, "text": "Hi, how are you?" }],
    "confidence": 0.65 }
  ```
  `start`/`end` are seconds from the start of the utterance. `confidence` is a relative score,
  not a probability; deltas have none. Segment `id` can be sent to `POST /feedback`.

Continuous recognition (preview, header `Sign-Speak-Beta: slr-continuous`, `iris.5.glance`+):
- Each `slr.transcript.delta` carries ALL phrases since `slr.start` in `segments`, each with
  `status`: `tentative` (may change) | `finalizing` (may change once more) | `final` (locked).
- **Replace** the displayed segments with each delta's list; do not append. Segment ids are stable
  while text/times are unchanged. After `slr.stop`, `slr.transcript.done` has all segments final.
- → We speak a segment exactly once, when it first reaches `final` (see `docs/04-live-pipeline.md`).

Sign Activity Detection (preview, beta header `sign-activity-detection`):
- Config `slr.sign_activity_detection: { enabled: true, autotrigger: true }` → recognition
  starts/stops automatically; no `slr.start`/`slr.stop` needed.
- Event `sign_activity_detection.activity` with `state: "signing" | "idle"` → drive the
  "signing detected" indicator.
- Billed per connected minute, separately from input seconds. Legacy name `slr.hotsign` — do not
  use both.

Speech recognition (ASR) events (audience questions):
- `asr.transcript.delta` / `asr.transcript.done`, sharing `item_id`. Segment times are from the
  start of the call audio. No `model` or `confidence`. ASR segment ids do not work with /feedback.
- client → server: `asr.mute`, `asr.unmute` → acks `asr.muted`, `asr.unmuted`.
- Whether ASR output includes punctuation is not documented (verify). If not, punctuate in the
  server (simple rules) or with the optional LLM step.

Session config fields (locked at minting): `modalities` (`slr` default, `asr`, `slg`),
`slr.model`, `slr.interim.model`, `slr.interim.rate_hz` (default 2), `slr.fps` (15 default or 30),
`slr.continuous` (preview), `slr.eagerness` (`eager` | `balanced` default | `patient`),
`slr.sign_activity_detection` (preview), `asr.model` (`asr.1`), `asr.hint`, `metadata`.
We do not use `slg` (avatar).

Limits: **default 2 live sessions per account**; up to 20 can wait (more → `429 too_many_waiting`);
waiting timeout 10 minutes; no fixed session length unless `session.expires_at` says so.

## Text to speech — used for the presenter's voice

```http
POST /v1/audio/speech
Authorization: Bearer $SIGN_SPEAK_API_KEY
Content-Type: application/json

{ "input": "Our app cut wait time from forty minutes to five.",
  "voice": "default-female",          // or "default-male"
  "model": "tts.1",
  "language": "en" }
```
- Synchronous. Response `200` with `audio/mpeg` (MP3) bytes.
- `input` 1–4,096 chars (413 `payload_too_large` above). Alternative: `segments` (≤500 items,
  ≤20,000 chars total) with `text`, `start`, `end`.
- No documented speed, format, tone or instruction fields. → Speed is applied client-side with
  `audio.playbackRate`; tone needs an expressive provider (nice to have, see 04 §5).
- Billed in input seconds (length of generated audio).

## REST sign translation — optional (upload a recorded rehearsal video)

- `POST /v1/sign/translations` with `{ "model": "iris.5.gaze", "input": { … } }` → `202` with
  `{ id: "slrtx_…", object: "sign.translation", status: "queued" }`.
- Poll `GET /v1/sign/translations/{id}` until `status: "completed"` → `text` (and segments;
  optional SRT/VTT). Or use a webhook. Takes ~46–67 s for a 2-minute video — **not for live use**.
- Input forms (send exactly one as `input`): `{ "file_id": "file_…" }` (upload via
  `POST /v1/files`, multipart with `purpose=input` sent BEFORE `file`; wait until the file is
  `ready`, else `409 file_not_ready`), `{ "url": "https://…" }` (public https, no redirects), or
  `{ "data": "<base64>", "mime_type": "video/mp4" }` (≤100 MB decoded). Media type is detected
  from bytes. WebM support is not documented (verify) — if MediaRecorder WebM is rejected,
  transcode to MP4 on the server with `ffmpeg-static`.

## Feedback — send rehearsal corrections back to Sign-Speak

- `POST /v1/feedback` — "rate or correct a segment", using a sign-recognition `segment_id`.
  (verify request body fields in the API reference before implementing.) Fire-and-forget from
  `dictionary/learn`; never block the UI on it. This shows meaningful API use in the submission.

## Usage, limits and errors

- Billing unit: **input seconds** (length of media processed or audio generated), rolling 30-day
  quota per account and per key. `GET /v1/usage` shows current usage.
- Rate limit: 600 requests/min per account. Headers: `x-ratelimit-limit-requests`,
  `x-ratelimit-remaining-requests`, `x-ratelimit-reset-requests`, plus
  `x-ratelimit-*-input-seconds`.
- `429 rate_limited` has `Retry-After`; `429 quota_exceeded` has none (show a clear message and
  stop). Unsupported language → `400 unsupported_language`.
- Error format: see https://docs.sign-speak.com/guides/errors.md — map `code` + `message` into a
  user-visible toast.

## Open questions (resolve in milestone 1, write answers here)

Checked against the live docs on Dec 22, 2026 (guides/realtime.md, guides/errors.md,
guides/versioning.md, the per-endpoint API reference, and asyncapi.json). "Docs" means the docs
say so; "Real test" means only a real session can confirm it.

1. **Client-secret nesting.** Docs: `expires_after_seconds` is top level (10–600, default 60).
   Everything else is under `session`: `modalities`, `slr.model`, `slr.fps`,
   `slr.interim.{model, rate_hz}`, `slr.eagerness` (continuous only), `slr.continuous`,
   `slr.sign_activity_detection.{enabled, autotrigger}`, `asr.{model, hint}`, `metadata`.
   Response 201: `{ id, object, client_secret: { value, expires_at }, session, ice_servers }`.
   Implemented in `apps/server/src/signspeak/realtimeSecrets.ts`. **Real test:** confirm the
   account accepts it.
2. **Two beta values.** Docs: one header, comma-separated:
   `Sign-Speak-Beta: slr-continuous, sign-activity-detection`. A beta field without the header
   gives `403 beta_required`; an unknown beta name gives `400 unknown_beta`. Our server falls back
   A → B → C on those codes (and on `invalid_parameter` naming a preview field), and the dev page
   shows each refusal. **Real test:** which modes the account accepts.
3. **ASR-only video m-line.** Not documented. The docs say audio is read from the first media
   section and video from the second. **Real test in M5.**
4. **ASR punctuation/casing.** Not documented. **Real test in M5.**
5. **`/feedback` body.** Docs: `{ "segment_id": "seg_…", "rating": "good" | "bad",
   "correction"?: string, "comment"?: string (≤ 2,000) }` → 201. ASR segment ids are rejected.
6. **WebM for `/sign/translations` and `/files`.** Not documented. Media type is detected from the
   bytes; unsupported media gives `422 unsupported_media`. Only relevant if we upload rehearsal
   videos (optional).
7. **Hackathon quota.** `GET /v1/usage?start_time=<unix>` returns
   `quota.input_seconds.{ limit_seconds, used_seconds }` (rolling 30 days). Shown on
   `/dev/realtime` and used by the quota guard. **Real test:** read the real numbers.
8. **(New) Is the `Location` header readable from the browser (CORS expose)?** Not documented.
   The WebRTC client falls back to `<callsUrl>/<session.id>` from `session.created` so it can
   always hang up. **Real test:** check that hang-up uses the Location URL and the session ends.
9. **(New) Is `addTransceiver("audio", { direction: "sendonly" })` accepted for the empty audio
   section?** Not documented. **Real test.**

**Real-test results (Dec 23, 2026, real mode, about 17 seconds of quota in total):**
- Q1, Q2, Q9: the account accepted the first try, **mode A** (continuous recognition with sign
  activity detection), with the nested secret body and the `sendonly` empty audio section; no
  fallback was needed.
- Q3: an ASR-only call with the microphone track and an `inactive` video section works
  (audience and room-microphone questions were captioned).
- Q4: ASR output **is cased and punctuated** ("How does the system handle Kafka streams when the
  network is slow?"). A pause ends an item with a full stop; the app joins items that continue a
  sentence ("streams. When" → "streams when").
- Q7: the hackathon quota is `limit_seconds: 36000` (600 minutes), not about 100 minutes.
- Timing: client secret about 0.3 s, `POST /realtime/calls` about 1.3 s, ready to sign after
  3.5–5 s in total (one cold call took 9.6 s). Text to speech for a one-sentence line plays within
  about 2–3 s of the line, including the 1 s send delay.
- Q8 (Location header) is still unverified; hang-up also works through the `session.id` fallback.
- Not yet tested for real: recognition accuracy on real signing (needs a consented ASL clip).

Other facts from the docs, used in M1:
- Error body: `{ "error": { "type", "code", "message", "param" }, "request_id" }`; header
  `request-id`. Server event `error` has `{ error: { type, code, message, param }, fatal }`.
- Client events need `event_id`. `slr.start` before `session.admitted` gives an error.
- `DELETE <callUrl>` → 200 `{ id, object, deleted: true }`; it also leaves the waiting room.
  After the call ends, the client secret gets 401 and the secret key 404.
- `slr.transcript.delta.text` is the full text so far (replace, do not append).
