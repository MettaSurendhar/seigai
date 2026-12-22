# 05 — UI spec

## Design system as built (Dec 23, 2026)

- **Palette**: a 12-step plum scale per mode (1–2 backgrounds, 3–5 fills, 6–8 borders, 9–10 brand,
  11–12 text) in `apps/web/src/index.css`. Dark mode uses a deeper button plum (#6B3A98 → #5A2F83)
  so primary actions never glare. Status: Live = plum pill with a pulsing dot; Signing = lilac pill
  with animated bars; Hold = honey-gold frame and "Resume voice"; errors = muted rose. No red or
  green; every state also has text and an icon.
- **Type**: Atkinson Hyperlegible Next (self-hosted), body 17 px, live line 22–27 px, captions 25 px+.
- **Theme**: light or dark per device (sun/moon in every top bar; in Settings on phones), applied
  before first paint.
- **Layouts**: Live = camera and composer | transcript and questions rail (stacks on phones);
  Rehearse = slides rail | take | tabs (slides become a strip on tablets and phones); Talks = table on
  wide screens, cards on phones. Checked at 390, 820 and 1440 px with no horizontal scrolling.
- The approved mockup is `design/ui-options.html` (not committed).

## Global design rules

- Visual-first: the presenter is Deaf, so **no information may be sound-only** on presenter
  pages. Every state (connecting, signing detected, speaking, held, error) has a visible indicator
  using shape + text, not just colour.
- Large, readable type: body 18px, live strip 22–28px, captions on audience page 24px+ (adjustable).
- High contrast, light and dark themes (Tailwind `dark:`), WCAG AA minimum.
- Every control reachable by keyboard; visible focus rings. Keyboard shortcuts on the Live page
  (listed in a "?" overlay): `H` hold/unhold, `→`/`←` next/prev slide, `Space` hold-to-sign
  (manual mode), `D` drop the last pending line, `Esc` close dialogs.
- Captions and question text use `aria-live="polite"`; errors use `role="alert"`.
- Respect `prefers-reduced-motion` (strip scroll becomes jump instead of smooth).
- Layout targets: presenter pages on a laptop (≥ 1280×720); audience page mobile-first (360px+).
- Short, plain words in all UI copy. Sentence case.

## Presenter — Home (`/`)

- Passcode prompt on first visit (stored in sessionStorage).
- "New presentation" (title input → creates and opens Rehearse).
- List of presentations: title, slide count, dictionary size, last edited; buttons Rehearse, Go live.
- A seeded "Demo talk" always exists.

## Presenter — Rehearse (`/p/:id/rehearse`)

Three-column layout (collapses to tabs below 1100px):

**Left column — Context**
- Slides: drag-and-drop PDF (pdf.js renders pages to images at 1280px width, extracts text per page).
  Thumbnail list; click selects the "current slide" for the take.
- Script: large textarea; optional "split by slide" using `---` separators.
- Glossary: chips; "Suggest from slides" button (capitalised words, acronyms, words not in the
  common-word list); add/remove; each chip editable.

**Centre column — Take**
- Camera preview (16:9) with a framing guide overlay: outline for head and torso, text "Keep hands
  and face in the frame". Warning badge if the browser reports low light (optional heuristic).
- Big button: "Start take" / "Stop take" (also Space). Status line: Connecting → Ready → Signing →
  Translating. Shows queue position if `session.waiting`.
- Result card per take: IRIS text (read-only, small, labelled "IRIS heard"), editable "What I meant"
  textarea (pre-filled), "Fixed by context" preview (what live mode would say, with changes
  highlighted), buttons Save correction, Re-take, Discard.
- Take history list (this session) with replay of the local recording (MediaRecorder object URL).

**Right column — Voice and dictionary**
- Voice picker: Gender (Female / Male), Tone (Calm / Warm / Energetic / Formal — disabled with a
  tooltip "needs expressive voice" if provider is Sign-Speak), Speed slider 0.8–1.3.
  "Preview voice" plays a sample line (show a visual "playing" waveform/progress bar — the presenter
  may not hear it; it is for hearing helpers or to check it works).
- Dictionary table: Heard → Meant, hits, enabled toggle, delete, "Add rule" for manual entries.
- Usage meter: input seconds used this session and total (from `GET /usage` if available).
- Primary button at the bottom: "Go live".

## Presenter — Live (`/p/:id/live`)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Top bar: title · Mode A/B/C · Room ABCD (QR) · listeners 23 · delay 2.4 s ·  │
│          usage 312 s · [Hold voice H] [End session]                          │
├───────────────────┬──────────────────────────────────────────────────────────┤
│ QUESTIONS (left,  │  CAMERA PREVIEW (large)                                  │
│ ~28% width)       │  ● Signing detected / ○ Idle   (big pill, top-left)      │
│ ─ raise-hand      │                                                          │
│   queue: 2        │  Current slide thumbnail (bottom-right corner, ← → )     │
│ ─ Q cards (newest │                                                          │
│   top): live text │                                                          │
│   with "typing"   │                                                          │
│   dots, tags like │                                                          │
│   [laughter],     │                                                          │
│   Answered ✓      │                                                          │
├───────────────────┴──────────────────────────────────────────────────────────┤
│ LIVE STRIP (bottom, full width, horizontal scroll, newest on the right)      │
│ [spoken line] [spoken line] [SPEAKING ▶ line] [pending 0.6s ✕] [preview…]    │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Live strip details**
- Each line is a card: text (22–28px), small status label (Pending, Speaking, Spoken, Held,
  Dropped), slide number. Words changed by the context fixer are underlined with a dotted line;
  focusing/hovering shows "IRIS heard: …" and the reason (dictionary / glossary / AI).
- Pending cards show a shrinking progress bar for the send delay and an ✕ to drop (also `D`).
- The greyed italic "preview" card at the far right shows tentative text while signing.
- Auto-scrolls to newest; if the presenter scrolls back, show a "Jump to live" button.
- Low-confidence lines (`confidence` below a configurable threshold) get an amber edge so the
  presenter can glance and decide.

**Hold voice**
- Large toggle button in the top bar; when ON the whole strip gets a striped amber border and the
  button reads "Voice on hold — press H to resume". Setting: queue or drop held lines.

**Questions panel**
- Header shows raise-hand queue length and a "Pause questions" toggle (stops granting the mic).
- Each card: asker nickname (or "Audience"), live text with punctuation, tags, time, buttons
  "Answered" and "Hide". Live-updating card has a pulsing left border + "listening…" label.
- Room reactions (nice to have) appear as small timeline chips: `[applause] 12:41`.

**Connection states** (banner at top of the camera area): Connecting · Waiting (#N) · Live ·
Reconnecting · Ended (reason) · Minutes used up. Each with icon + text.

## Audience (`/r/:roomCode`)

Mobile-first single page.

1. Join screen: room code (pre-filled from link), optional nickname, big button "Join and turn on
   sound" (unlocks audio). Small privacy note: "Your voice is only used to caption your question.
   Nothing is recorded or stored."
2. Main screen:
   - Top: talk title, "Live" pill, volume slider, Captions on/off, text size A−/A+.
   - Middle: current slide thumbnail (optional), then captions list (newest at bottom, large
     text, `aria-live`), auto-scroll with "Jump to live".
   - "Now speaking" indicator animates while audio plays.
   - Bottom sticky bar: "Raise hand" button → shows "You are #2 in line" → when granted:
     big push-to-talk mic button ("Hold to ask" / tap-to-toggle setting for accessibility),
     live transcript of your own question, buttons "Send" and "Cancel". Timer shows 60 s max.
3. Menu: "Use this device as the room speaker" (room-device mode: keeps screen awake with the
   Wake Lock API, plays voice at full volume, optional room mic for reactions).
4. States: Waiting for presenter · Live · Presenter on hold (show "Paused by presenter") · Ended.

## Empty and error states (write real copy)

- No slides: "Add your slides to help SignStage get names and terms right. You can also present
  without slides."
- Camera blocked: "SignStage needs your camera to read your signing. Allow camera access in your
  browser's address bar, then try again."
- Mic blocked (audience): "Allow microphone access to ask your question, or type it instead."
  → include a typed-question fallback.
- Quota exceeded: "Sign-Speak minutes are used up. You can keep going by typing lines to speak."
