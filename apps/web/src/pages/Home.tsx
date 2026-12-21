import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import type { PresentationSummary } from "@signstage/shared";
import { NewPresentation } from "../components/NewPresentation";
import { PrivacyNote } from "../components/PrivacyNote";
import { useTitle } from "../lib/useTitle";
import type { GateContext } from "../components/PasscodeGate";
import { PresentationCard } from "../components/PresentationCard";
import { ApiError, listPresentations } from "../lib/api";

export function Home() {
  useTitle("Your presentations");
  const { lock } = useOutletContext<GateContext>();
  const [presentations, setPresentations] = useState<PresentationSummary[]>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    listPresentations().then(
      (list) => {
        if (current) setPresentations(list);
      },
      (e: unknown) => {
        if (!current) return;
        if (e instanceof ApiError && e.code === "invalid_passcode") lock(e.message);
        else setError(e instanceof ApiError ? e.message : "Something went wrong. Try again.");
      },
    );
    return () => {
      current = false;
    };
    // `lock` is recreated on each gate render and must not trigger a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  function retry() {
    setError("");
    setAttempt((n) => n + 1);
  }

  return (
    <>
      <PrivacyNote />
      <h1 className="mb-6 text-3xl font-bold">Your presentations</h1>
      <NewPresentation />
      {error ? (
        <div role="alert" className="space-y-4">
          <p className="font-semibold text-red-800 dark:text-red-300">{error}</p>
          <button type="button" onClick={retry} className="btn">
            Try again
          </button>
        </div>
      ) : !presentations ? (
        <p role="status">Loading presentations…</p>
      ) : presentations.length === 0 ? (
        <p>No presentations yet. Create one above.</p>
      ) : (
        <ul className="space-y-4">
          {presentations.map((p) => (
            <PresentationCard key={p.id} presentation={p} />
          ))}
        </ul>
      )}
    </>
  );
}
