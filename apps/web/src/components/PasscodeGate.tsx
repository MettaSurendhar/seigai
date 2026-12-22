import { useState, type FormEvent } from "react";
import { Outlet } from "react-router-dom";
import { ApiError, listPresentations, passcode } from "../lib/api";
import { useTitle } from "../lib/useTitle";
import { Icon } from "./ui/Icon";
import { ThemeToggle } from "./ui/ThemeToggle";

export type GateContext = {
  /** Go back to the passcode form, for example when the server rejects the saved one. */
  lock: (message: string) => void;
};

/** Asks for the presenter passcode once per browser tab. The server checks every request. */
export function PasscodeGate() {
  const [unlocked, setUnlocked] = useState(() => passcode.get() !== null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  useTitle(unlocked ? "" : "Sign in");

  const lock = (message: string) => {
    passcode.clear();
    setError(message);
    setUnlocked(false);
  };

  if (unlocked) return <Outlet context={{ lock } satisfies GateContext} />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setChecking(true);
    setError("");
    try {
      await listPresentations(value);
      passcode.set(value);
      setValue("");
      setUnlocked(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      className="relative grid min-h-dvh place-items-center px-4 py-10"
      style={{ background: "radial-gradient(800px 420px at 50% -80px, var(--p4), transparent 70%), radial-gradient(600px 300px at 90% 110%, var(--p3), transparent 70%), var(--bg)" }}
    >
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <main id="main" className="w-full max-w-[420px]">
        <div className="mb-7 flex items-center justify-center gap-2.5 text-[22px] font-extrabold text-heading">
          <span className="logo-mark"><Icon name="sign" /></span>SignStage
        </div>
        <form onSubmit={submit} className="card p-6 sm:p-8">
          <h1 className="text-[26px] font-bold">Sign in</h1>
          <p className="mt-1 mb-6 text-muted">Enter the presenter passcode to open your talks.</p>
          <label htmlFor="passcode" className="lbl">Passcode</label>
          <div className="relative">
            <Icon name="lock" className="absolute top-[15px] left-3.5 text-muted" />
            <input
              id="passcode"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-invalid={error !== ""}
              aria-describedby={error ? "passcode-error" : undefined}
              className="input pl-11"
            />
          </div>
          {error && (
            <p id="passcode-error" role="alert" className="mt-2 flex items-center gap-2 font-semibold text-danger">
              <Icon name="alert" />{error}
            </p>
          )}
          <button type="submit" disabled={checking} className="btn btn-primary btn-lg mt-4 w-full">
            {checking ? "Checking…" : "Continue"}
          </button>
          <div className="mt-5 flex gap-2.5 rounded-[10px] border border-line bg-plum-2 px-3.5 py-3 text-[15px] text-muted">
            <Icon name="info" className="mt-0.5 text-plum-9" />
            <span>The admin passcode works here too. It can also start a session when only the reserved demo minutes are left.</span>
          </div>
        </form>
        <p className="mt-5 text-center text-[15px] text-muted">Joining a talk? Use the link or QR code from the presenter.</p>
      </main>
    </div>
  );
}
