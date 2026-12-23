# 09 — Launch plan: deploy, real test, demo

Deadline: Dec 31, 2026, 11:59 PM ET (submit by the afternoon). Site live through Jan 5, 2027.
Quota: about 100 Sign-Speak minutes in total. Budget below keeps a 30-minute reserve.

**Status (Dec 24, 2026):** Steps 1 and 2 are done. The code is at
https://github.com/MettaSurendhar/seigai and the site is live at https://seigai.onrender.com
(free plan, Neon Postgres, Groq AI fixes; `.github/workflows/keep-awake.yml` pings it every
14 minutes through Jan 6). Real-mode tests of sessions, voice, questions and limits passed. Left:
the ASL clip recognition test (Step 3), the demo video and the submission.

## Step 1 — Put the code on GitHub (15 min)

1. Create a **private** GitHub repository (you can make it public before submitting).
2. In this folder: `git remote add origin <repo-url>` then `git push -u origin main`.
3. Check that `.env` is **not** in the repository (it is ignored; confirm on GitHub).

## Step 2 — Deploy on Render (30 min)

1. Sign up at render.com and connect GitHub.
2. Create a free Postgres at neon.tech and copy its connection string. Then **New → Blueprint**
   (or a Web Service with the same settings), pick the repository: one free web service.
3. Fill in the secret settings when asked:
   - `DATABASE_URL`: the Neon connection string (keeps talks and usage across restarts).
   - `ADMIN_PASSCODE`: a long passcode only you know (opens the usage page, no minute limits).
   - `SIGN_SPEAK_API_KEY`: your key.
4. Wait for the first deploy, open the site, and check `/api/health` shows `"mock": false`.
5. Open the site on your phone over mobile data: the audience link and QR must work there too.

## Step 3 — Real test without signing (about 12 minutes of quota)

Work through these on the deployed site, with the **admin passcode** entered on `/usage` first so
the limits do not get in the way. Stop and note anything that fails.

| Test | How | Minutes |
|---|---|---|
| Voice (text to speech) | Live page: type two lines and press Speak; listen on a phone in Personal devices mode | ~1 |
| Room speakers | Choose Room speakers, Play test sound, then type a line; it plays from the laptop | ~1 |
| Audience question | Phone: Raise hand, hold to ask, say a question, Send; it appears on the laptop | ~2 |
| Room microphone | Room speakers mode: Questions tab, Listen for a question, speak, Done | ~2 |
| Recognition | Feed a consented ASL video through OBS Studio's Virtual Camera (below), Start recognition, let 30–60 s play, Stop | ~3 |
| Rehearsal take | Same virtual camera, Rehearse → Start take → Stop, correct a word, Save correction | ~2 |
| Dev log for Claude Code | `/dev/realtime`: Connect, 30 s of the ASL video, Hang up, Save event log; send the file to Claude Code | ~1 |

**Virtual camera with an ASL video (no signing needed):** install OBS Studio (free), add a
Media Source with the ASL video, press **Start Virtual Camera**, then pick "OBS Virtual Camera" when
Chrome asks for the camera. The video must be of someone who agreed to its use. Ask Sign-Speak's
hackathon support for sample clips, or ask your Deaf presenter (Step 4) for a short recording.

Afterwards, check the usage meter: it should have gone up by roughly the minutes above.

## Step 4 — Find a Deaf presenter (start today)

The demo is strongest with a Deaf ASL user presenting; the judges weight impact on the Deaf
community at 30%. Ask, in this order:
1. Sign-Speak's hackathon community or support channel.
2. A university ASL club or Deaf studies department, or a local Deaf association.
3. A paid Deaf ASL creator on Fiverr or Upwork (with a recording release).

Get **written consent** to be recorded and shown publicly. Send them the six-slide deck
(`apps/server/seed/demo-talk.pdf`) and the script (in the Demo talk's Terms tab) a day ahead.

## Step 5 — Rehearse and record (one session, about 25 minutes of quota)

1. Presenter rehearses two or three lines in Rehearse; correct one name so a rule is learned.
2. Record the screen (Windows: Win+G, or OBS) showing the laptop Live page and a phone (screen
   recording on the phone, or a second camera pointed at it).
3. Follow the script in `docs/07`: problem (20 s), rehearse (35 s), live with hold and a dropped
   line (60 s), a question from a phone (35 s), how it works and impact (30 s). Under 3 minutes.
4. Add captions to the video. No copyrighted music.

**Fallback if no presenter by Dec 28:** record with the virtual-camera ASL clip and say so on
screen ("ASL video used with permission"). Label any mock-mode footage as a simulation.

## Step 6 — Submit (Dec 31, before noon ET)

Use `docs/08-submission-draft.md`. Check every link in a private window, and check the usage page
shows the judges' visits are being counted.
