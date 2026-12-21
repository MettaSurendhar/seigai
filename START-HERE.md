# Start here — building SignStage with Claude Code

## 1. Set up (10 minutes)

1. Create an empty folder `signstage`, and copy into it: `CLAUDE.md`, `.env.example` and the
   `docs/` folder from this pack. Run `git init`.
2. Get your Sign-Speak secret key from https://client.sign-speak.com (it is shown only once —
   save it in a password manager). Copy `.env.example` to `.env` and paste the key.
   Keep `MOCK_SIGN_SPEAK=true` for now. Never commit `.env` (Claude Code will add it to `.gitignore`).
3. Install Node 20+. Open the folder in a terminal and run `claude`.

## 2. First prompt to paste into Claude Code

```
Read CLAUDE.md and every file in docs/ before writing code. Then do milestone M0 from
docs/06-build-plan.md. Use plan mode first: show me the file tree and the packages you will
install, wait for my OK, then build it. Finish with npm run typecheck && npm test and a short
summary of what works.
```

## 3. Next prompts (one milestone at a time)

```
Do milestone M1 from docs/06-build-plan.md. Build the real-time spike page and the mock replay.
Stop before any call that uses real Sign-Speak minutes and tell me exactly what to test by hand.
```

After you test M1 for real, tell Claude Code what happened, for example:

```
Real test results: continuous mode with the beta header worked / failed with <error>.
Here is the event log: <paste>. Save it as a mock fixture, update the Open questions in
docs/03-sign-speak-api.md, then continue with milestone M2.
```

Then: "Do milestone M3", "Do milestone M4", and so on.

## 4. Tips

- Keep each request to one milestone so you can test as you go.
- Switch `MOCK_SIGN_SPEAK=false` only for the "real mode check" steps; switch back afterwards.
- Check minutes used often (the usage meter, or ask Claude Code to call GET /v1/usage).
- Commit after every working milestone (`git commit`), so you can roll back.
- If you run short on time, the must-have scope in docs/01-product-spec.md is enough to win
  attention; skip milestone M7.
- Deadline: submit by the afternoon of Dec 31 (ET), and keep the deployed app live through Jan 5.
