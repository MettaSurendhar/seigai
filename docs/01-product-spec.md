# 01 — Product spec: SignStage

## Problem

When a Deaf person gives a talk (a lecture at a whiteboard, a class presentation, a conference
talk, a pitch) a hearing interpreter has to voice them in English. Three problems follow:

1. **The presenter cannot check what is said in their name.** They cannot hear the interpreter,
   so mistranslations of names, numbers and technical terms go unnoticed. University guidance for
   instructors openly warns that interpreters may not voice students accurately.
2. **Interpreters are scarce**, and voicing technical content is the hardest kind of interpreting.
3. **The presenter loses ownership of the stage.** Audiences watch and credit the interpreter, and
   sometimes assume the signer is the interpreter rather than the expert.

Real presenters do not follow a script. They explain naturally with their hands, react to the
room, and go off-topic. So the solution must translate **free, natural signing live**, while using
whatever preparation exists (slides, a script, a rehearsal) only as **context** to improve accuracy.

## Solution in one line

A presenter app that turns live ASL into a natural spoken voice for the room, uses the presenter's
slides, script and rehearsal corrections as context to get names and terms right, shows the
presenter exactly what is being said, and brings audience questions back as live captions.

## Users and roles

| Role | Device | Goal |
|---|---|---|
| Presenter (Deaf, ASL user) | Laptop with webcam (camera on a stand, head to waist in frame) | Rehearse, then present live with a voice they control |
| Audience member (hearing) | Their phone, or nothing (they just listen to the room) | Hear the presenter; ask questions by speaking |
| Room device (optional) | One laptop/phone connected to the venue speakers, near the audience | Play the voice for the whole room; listen to room reactions |

No accounts. A presenter creates a presentation and gets a room code + QR link for the audience.
For the hackathon, protect presenter pages with a simple shared passcode (`PRESENTER_PASSCODE`)
so judges and strangers cannot burn API minutes.

## As built (Dec 23, 2026)

Changes from the original plan below, after testing the UI:
- **Before live** screen: the presenter first chooses how the audience listens.
  **Room speakers** (the presenter's device plays the voice through the venue's speakers; output
  device picker, test sound with a visible level meter, optional projector caption screen at
  `/r/:code/screen`, questions captioned from the room microphone, optional QR for phones) or
  **Personal devices** (each person listens on their own phone with earbuds). It can be changed
  during the talk. In room-speakers mode phones show captions only, to avoid echo.
- **Live page**: a transcript panel beside the camera (speaking now, up next with Drop and a
  countdown, earlier lines) replaces the horizontal strip; Transcript and Questions are tabs; send
  delay, hold behaviour, listening mode and transcript download moved into a settings sheet.
- **Rehearse**: slides rail (own scroll) | camera, take and result | tabs Terms, Learned, Voice.
- **Talks**: delete a talk (with confirmation); an Admin badge shows when the admin passcode is used.
- **Design**: plum palette in light and dark, Atkinson Hyperlegible Next, status shown with text,
  icon and motion (no red/green), responsive from 360 px phones to laptops.

## Pages

### Presenter
1. **Home / presentations list** — create a presentation, open one.
2. **Rehearse page** (per presentation)
   - Upload slides (PDF). Slide images are shown; slide text is extracted as context.
   - Optional script: free text, per slide or whole talk. Used only as context.
   - Glossary: names, acronyms, technical terms (auto-suggested from slide text; editable).
   - Rehearsal takes: sign live to the camera; IRIS translates; the presenter edits the English if
     wrong; corrections are saved into the **personal dictionary** (what IRIS heard → what was meant).
   - Voice settings: gender (female/male), tone (calm, warm, energetic, formal), speed; preview button.
3. **Live page**
   - Large presenter camera preview with a "signing detected" indicator.
   - Bottom: horizontally scrolling **live translation strip** — exactly what is being spoken, with
     fixed words highlighted, unspoken/held lines greyed, and the line currently speaking marked.
   - Left: **live questions panel** — audience questions as captions with punctuation, plus sound
     tags such as `[laughter]` `[applause]` when available.
   - Controls: Start/End session, Hold voice (toggle, also on a key), slide back/next, manual
     "start/stop signing" fallback (spacebar), current room code + QR, delay and connection status.

### Audience (single page, joined via link/QR + room code)
- **Listen**: a "Tap to turn on sound" button (browser autoplay rules), then the presenter's voice
  plays automatically as lines arrive. Volume control.
- **Captions** (optional toggle, on by default): the same lines as text, large, `aria-live`.
- **Current slide** thumbnail (optional, nice to have).
- **Ask a question**: a "Raise hand" button. When it is your turn, a push-to-talk mic button
  records your question; it is transcribed live and appears on the presenter's questions panel.
  You also see your own transcript so you know what the presenter received.
- **Room device mode** (toggle in a menu): keep this page as the room speaker and room microphone.

## User stories and acceptance criteria

**P1. Rehearse with context**
- As a presenter, I upload a PDF and see my slides; the app extracts each slide's text.
- I can add a script and glossary terms; slide text suggests glossary terms automatically.
- I sign a take; within a few seconds I see IRIS's English. I can edit it and press Save.
- Done when: saved edits produce dictionary entries (e.g. "cafka" → "Kafka"), visible and editable
  in a Dictionary list, and those entries change the output in a later take or in live mode.

**P2. Choose a voice**
- I pick female/male, a tone and a speed, and press Preview to hear a sample line.
- Done when: the choice persists per presentation and is used by live mode.

**P3. Present live**
- I press Start; the app connects to Sign-Speak; I sign naturally; the audience hears English
  speech about 2–4 seconds behind me; I see each spoken line on my strip.
- Done when: a 2-minute live session works end to end with no duplicated or skipped lines, and the
  strip shows raw vs fixed text on hover/focus.

**P4. Stay in control**
- Hold voice stops speech immediately (including the line currently playing) and queues or drops
  new lines (presenter's choice). Send delay (0–3 s, default 1 s) lets me cancel a line before it plays.
- Done when: pressing Hold or `H` silences all audience devices within ~300 ms.

**P5. See audience questions**
- An audience member raises a hand; when granted, they speak; the presenter sees the question as
  live captions with punctuation; the question stays in the panel until dismissed.
- Done when: a question round-trip works with 2 audience phones and the presenter can mark a
  question answered.

**A1. Listen**
- I scan a QR, tap "Turn on sound", and hear the presenter's voice and see captions.
- Done when: joining takes under 10 seconds and audio continues if the screen stays on.

## Scope

**Must have (MVP):** rehearse page (slides, script, glossary, takes, dictionary, voice), live page
(camera, live strip, voice, hold, slide control, questions panel), audience page (listen, captions,
raise hand + push-to-talk), mock mode, deployed demo.

**Nice to have (only if MVP is done):**
- Room reactions `[laughter]` `[applause]` `[music]` from a room microphone (Speechmatics real time
  audio events) — see `docs/04-live-pipeline.md` §6.
- LLM context fixer (Claude Haiku) on top of the dictionary/glossary fixer.
- Expressive voice provider (ElevenLabs or Gemini TTS) for tone control beyond Sign-Speak's two voices.
- Tone tags on questions, labelled as inferred (e.g. "(sounds excited)").
- Export: transcript of the talk (presenter lines + questions) as .txt/.vtt.

**Out of scope:** English → ASL avatar, accounts/auth, multiple simultaneous presenters, mobile
presenter app, recording or storing audience audio.

## Judging fit (for the submission write-up)

| Criterion | Weight | How SignStage meets it |
|---|---|---|
| Impact on the Deaf community | 30% | Presenter owns and checks their voice; less dependence on scarce interpreters |
| Technical implementation | 25% | WebRTC live recognition, context fixing learned from rehearsal, TTS queue, live ASR, real-time sync |
| Innovation & creativity | 20% | Rehearsal-trained personal dictionary + slide context for live, free signing |
| Accessibility & UX | 15% | Visual-only presenter feedback, hold control, captions for everyone |
| Demo & presentation | 10% | It is literally a presentation tool — the demo video shows itself |

## Privacy

- Camera video goes only to Sign-Speak for recognition; SignStage does not store video by default.
  Rehearsal take recordings stay in the browser (object URLs) unless the presenter downloads them.
- Audience audio goes only to Sign-Speak for transcription and is not stored.
- Show a short privacy note on the audience page and on the presenter's first run.
