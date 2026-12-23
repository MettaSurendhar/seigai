# 04 — Live pipeline

```
camera ─WebRTC─▶ IRIS 5 (Sign-Speak) ─events─▶ presenter browser
                                                 │ segmentTracker: emit each phrase once, when final
                                                 ▼
                                       socket line:final {id, rawText, slideIndex}
                                                 ▼
                                   server: contextFixer (dictionary → glossary → optional LLM)
                                                 ▼
                                   voiceQueue (send delay, hold, order)
                                                 ▼
                                   TTS /audio/speech → MP3
                                                 ▼
                         broadcast voice:play + caption to room ──▶ audience devices play in order
                         line:update to presenter (pending → speaking → spoken)
```

## 1. Recognition modes (pick at session start, with automatic fallback)

| Mode | Needs | How lines are produced | When |
|---|---|---|---|
| A. Continuous + auto (best) | beta `slr-continuous` + `sign-activity-detection` | segments reach `final` while presenter keeps signing | default if the account accepts the beta headers |
| B. Utterance + auto | beta `sign-activity-detection` | one `slr.transcript.done` per pause in signing | if continuous is rejected |
| C. Manual (always works) | nothing | presenter holds/taps spacebar (or a foot pedal = key) to send `slr.start`/`slr.stop`; each stop yields `slr.transcript.done` | fallback; also a toggle in settings |

On session start, try A. If minting or the session returns an error about the beta/preview
fields, re-mint with B, then C. Show the active mode on the presenter screen.

## 2. Segment tracker (presenter browser) — `segmentTracker.ts`

Goal: emit each phrase exactly once, in order, never duplicated, never skipped.

- Mode A: keep `Map<segmentId, {text, status}>` and a `Set<emittedId>`. On every
  `slr.transcript.delta`, replace the map with the delta's `segments`. For each segment in order:
  if `status === "final"` and not yet emitted → emit `line:final` and add to `emittedId`.
  Tentative/finalizing segments are shown on the strip greyed and italic (live preview), never sent.
  On `slr.transcript.done` (after stop), emit any final segment not yet emitted.
- Modes B/C: on `slr.transcript.done`, emit one line with `id = item_id`, `rawText = text`,
  `confidence`. Show `slr.transcript.delta` text as the greyed live preview.
- Edge cases to unit-test: a segment whose text changes between finalizing and final; a
  delta that drops a tentative segment; reconnect mid-talk (new call → new ids; never re-emit old
  text); empty/whitespace segments (skip); very long segments (> 300 chars: split on sentence
  punctuation before TTS).

## 3. Context fixer (server) — `contextFixer.ts`

Input: `rawText`, presentation (`glossary`, `dictionary`, `slides`, `script`), `slideIndex`.
Output: `{ text, changes[] }`. Must run in < 20 ms for stages 1–2.

**Stage 1 — Personal dictionary (learned in rehearsal).**
- Entries map `heard` (normalized lowercase phrase, 1–4 words) → `meant`.
- Replace whole-word/phrase matches, longest phrase first, case-insensitive; keep sentence-initial
  capitalisation sensible. Record each replacement in `changes` with reason `dictionary`.

**Stage 2 — Glossary fuzzy match.**
- Build the candidate list = glossary terms + capitalised words/acronyms extracted from the
  current slide ±1 slide (more weight) and the rest of the deck.
- For each token/bigram in the text that is NOT a common English word (use a small built-in
  frequency list, e.g. top 20k words) compare to candidates with Jaro-Winkler (or normalized
  Levenshtein). Replace if similarity ≥ 0.88 (configurable) and lengths are within ±40%.
- Also catch fingerspelling-like output: sequences of single letters or hyphenated letters
  ("K-A-F-K-A", "k a f k a") → join and fuzzy-match.
- Record reason `glossary`.

**Stage 3 — LLM fixer (optional, `CONTEXT_LLM_ENABLED=true`).**
- Model: a fast Groq model (`CONTEXT_LLM_MODEL`, default `qwen/qwen3.8-27b`, reasoning off) through
  Groq's OpenAI-compatible chat completions API with JSON mode, temperature 0, **hard timeout
  700 ms** — on timeout or error, use stage 2 output. (Changed from Claude Haiku on Dec 23, 2026:
  no Anthropic key was available.)
- **As built (Groq):** `qwen/qwen3.8-27b` with `reasoning_effort: "none"` measured 140–330 ms per line
  (gpt-oss models 330–660 ms with worse casing). The free key allows **100 requests a day per
  model** and 8,000 tokens a minute, so: (1) lines that already start with a capital, end with
  punctuation and contain no unusual word outside the talk's terms skip the AI (`needsAi` in
  `fixLine.ts`); (2) after a 429 the fixer stops calling Groq until the limit resets (Retry-After
  or the `x-ratelimit-reset-*` headers) and lines keep the dictionary and slide fixes; (3)
  `/api/health` reports `ai` and `aiPausedUntil`, shown in the go-live lobby; (4) the model is
  warmed when a room opens. AI edits are merged with earlier fixes and listed in line order, so the
  transcript highlights every change, including on earlier lines.
- Prompt (system):
  > You correct machine translations of American Sign Language into English for a live talk.
  > Fix ONLY: spelling of names and technical terms (use the glossary and slide text), casing,
  > punctuation, and obvious word-order errors. Never add facts, words of your own, numbers,
  > or sentences. Never remove meaning. If the text is already fine or you are unsure, return
  > it unchanged. Reply with JSON only: {"text": string, "changed": boolean}.
- User content: glossary list, current slide text (truncated to 1,000 chars), previous 2 spoken
  lines, the line to fix.
- **Guards (reject the LLM output and keep stage 2 text if any fails):** length changes by more
  than 30%; introduces a digit/number not in the input or slide text; adds more than 3 new words
  that are not in the glossary/slide text; returns invalid JSON.
- Record reason `llm` with a word-level diff for the strip highlight.

## 4. Dictionary learning (rehearsal) — `dictionary.ts`

When the presenter saves a corrected take (`rawText` → `correctedText`):
1. Word-level diff (e.g. `diff` package, `diffWords`).
2. For each replaced span (removed X, added Y, both ≤ 4 words): upsert entry
   `heard = normalize(X)`, `meant = Y`, `hits += 1`, `source: "rehearsal"`.
3. Ignore pure punctuation/casing changes and replacements of common function words
   ("the", "a", "to" …) to avoid harmful rules.
4. New entries are `enabled: true` only after `hits >= 1` for capitalised/rare `meant` terms; for
   other words require `hits >= 2` (avoid over-fitting one bad take). Presenter can toggle any entry.
5. Fire-and-forget `POST /feedback` with the segment id and corrected text.

Unit-test: "we use cafka for streams" → "we use Kafka for streams" creates `cafka → Kafka`;
casing-only edits create nothing; "the" → "a" creates nothing.

## 5. Voice (TTS) and the voice queue (server) — `voiceQueue.ts`, `tts.ts`

- Provider interface: `synthesize(text, voice) → { mp3: Buffer, durationMs? }`.
  - MVP: Sign-Speak `POST /audio/speech`, `voice: default-female | default-male`, `model: tts.1`.
  - Nice to have: expressive provider for `tone` (ElevenLabs streaming TTS or Gemini TTS, which
    takes natural-language style prompts such as "Say warmly and confidently:"). Behind the same
    interface; selected by `VoiceSettings.provider`.
  - Mock: returns a short silent/beep MP3 from `apps/server/src/mock/`.
- Queue per room, strictly ordered by arrival:
  1. `line:final` arrives → fix → status `pending` → wait `sendDelayMs` (default 1000, 0–3000).
     During this window the presenter can `line:drop`.
  2. If `hold` is on: mode `queue` → status `held` (released in order when hold turns off);
     mode `drop` → status `dropped`.
  3. Otherwise synthesize (start TTS during the send delay to hide latency; discard if dropped),
     then broadcast `voice:play` + `caption`, status `speaking`; mark `spoken` after the audio
     duration (or when the first audience device reports `voice:ended`).
- Hold pressed → broadcast `voice:stop` immediately (audience stops current audio and clears
  its local queue).
- Audience player (`audioPlayer.ts`): FIFO queue; plays one line at a time; applies
  `playbackRate = voice.rate`; if the backlog exceeds 3 lines, increase rate by 10% up to 1.3 to
  catch up; requires a user tap to unlock audio on iOS/Android.

## 6. Audience questions

- Hand-raise queue on the server (FIFO). When the slot is free and the presenter's session is
  the only other live session, grant the first asker: server emits `hand:granted`, asker's phone
  requests `/api/realtime/secret` with `purpose: "question"` → WebRTC ASR session with the mic.
- Push-to-talk: hold the big button to talk (send `asr.unmute`), release to finish (`asr.mute`),
  then "Send" ends the session (DELETE call URL). Max 60 s per question.
- Forward `asr.transcript.delta/done` text as `question:delta/done` → presenter panel updates live.
- Punctuation: if ASR text lacks it, add sentence-final punctuation and capitalisation with simple
  rules (question words → "?"); optional LLM polish with the same guards as §3 (no new words).
- Fallback: if minting fails with a session-limit error, use the browser Web Speech API on the
  asker's phone for that question.

**Room reactions (nice to have).** A "room device" (audience page in room-device mode near the
audience) streams room audio to Speechmatics real-time with audio events enabled (music,
laughter, applause; only one event type is active at a time in real time). Server turns events
into tags shown in the questions panel as a timeline item, e.g. `[laughter]`, `[applause]`.
Needs `SPEECHMATICS_API_KEY`; keep it fully optional.

**Tone tags (nice to have).** LLM labels a finished question with one of: curious, confused,
excited, concerned, neutral — displayed as "(sounds curious — inferred)". Off by default.

## 7. Latency budget (target: audience hears speech ≤ 4 s after the signer finishes a phrase)

| Step | Target |
|---|---|
| IRIS final (glance) / continuous lock-in | ~1.9 s / ~3.3 s median |
| Socket to server | < 100 ms |
| Context fixer stages 1–2 (+ LLM, optional) | < 20 ms (+ ≤ 700 ms) |
| Send delay (presenter safety window) | 1,000 ms default — TTS runs in parallel |
| TTS (Sign-Speak, one sentence) | measure; target < 800 ms |
| Broadcast + audio start | < 300 ms |

Show the measured "speech delay" (time from `line:final` to `voice:play`) on the presenter screen.
If it exceeds 5 s for 3 lines in a row, suggest lowering the send delay or disabling the LLM stage.

## 8. Failure handling

- `session.ended` with `expired`/`worker_error` or ICE failure → banner "Reconnecting…", mint a new
  secret and a new call automatically once; keep already-spoken lines; never re-emit old text.
- `quota_exceeded` → stop, show "Sign-Speak minutes used up", switch the strip to manual-typing
  fallback (presenter can type a line to speak) so a demo can still finish.
- Socket disconnect on the audience side → auto-reconnect and rejoin the room; do not replay
  missed audio (show the missed captions instead).
- Always DELETE the call URL on End, on page unload (`navigator.sendBeacon` to our server, which
  ends it with the secret key if needed), and after `MAX_SESSION_SECONDS`.
