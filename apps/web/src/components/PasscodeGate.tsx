import { useState, type FormEvent } from "react";
import { Outlet } from "react-router-dom";
import { ApiError, listPresentations, passcode } from "../lib/api";
import { useTitle } from "../lib/useTitle";

/** Asks for the presenter passcode once per browser tab. The server checks every request. */
export function PasscodeGate() {
  const [unlocked, setUnlocked] = useState(() => passcode.get() !== null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  useTitle(unlocked ? "" : "Presenter sign in");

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
    <form onSubmit={submit} className="max-w-md space-y-5">
      <h1 className="text-3xl font-bold">Presenter sign in</h1>
      <div>
        <label htmlFor="passcode" className="mb-2 block font-semibold">
          Passcode
        </label>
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
          className="min-h-12 w-full rounded-lg border-2 border-stone-500 bg-white px-4 dark:border-stone-400 dark:bg-stone-900"
        />
      </div>
      {error && (
        <p id="passcode-error" role="alert" className="font-semibold text-red-800 dark:text-red-300">
          {error}
        </p>
      )}
      <button type="submit" disabled={checking} className="btn btn-primary">
        {checking ? "Checking…" : "Continue"}
      </button>
    </form>
  );
}

export type GateContext = {
  /** Go back to the passcode form, for example when the server rejects the saved one. */
  lock: (message: string) => void;
};
