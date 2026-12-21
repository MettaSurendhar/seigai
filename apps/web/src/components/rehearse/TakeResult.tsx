import { useEffect, useState } from "react";
import type { DictionaryEntry, FixResult } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { fixText, learnCorrection } from "../../lib/presentationApi";
import type { Take } from "../../lib/realtime/useTake";
import { FixedText } from "../FixedText";

type Props = {
  presentationId: string;
  take: Take;
  /** Re-runs the fix preview whenever the dictionary changes. */
  dictionary: DictionaryEntry[];
  onLearned: (dictionary: DictionaryEntry[], learned: DictionaryEntry[]) => void;
  onRetake: () => void;
  onDiscard: () => void;
};

export function TakeResult({ presentationId, take, dictionary, onLearned, onRetake, onDiscard }: Props) {
  const [meant, setMeant] = useState(take.rawText);
  const [fixed, setFixed] = useState<FixResult>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    fixText(presentationId, take.rawText, take.slideIndex).then(
      (r) => current && setFixed(r),
      () => current && setFixed(undefined),
    );
    return () => {
      current = false;
    };
  }, [presentationId, take.rawText, take.slideIndex, dictionary]);

  async function save() {
    setError("");
    setStatus("Saving…");
    try {
      const result = await learnCorrection(presentationId, {
        rawText: take.rawText,
        correctedText: meant.trim(),
        // Feedback needs one segment to attach the correction to.
        segmentId: take.segmentIds.length === 1 ? take.segmentIds[0] : undefined,
      });
      onLearned(result.dictionary, result.learned);
      setStatus(
        result.learned.length === 0
          ? "Saved. No new rule: only names and terms become rules."
          : `Saved. Learned: ${result.learned.map((e) => `"${e.heard}" → "${e.meant}"${e.enabled ? "" : " (on after one more correction)"}`).join(", ")}.`,
      );
    } catch (e) {
      setStatus("");
      setError(e instanceof ApiError ? e.message : "Not saved. Try again.");
    }
  }

  const lowConfidence = take.confidence !== null && take.confidence < 0.5;

  return (
    <article aria-label="Take result" className="space-y-3 rounded-xl border-2 border-stone-400 p-4">
      <div>
        <h3 className="text-sm font-semibold uppercase">IRIS heard</h3>
        <p className="text-base">
          {take.rawText}
          {take.confidence !== null && (
            <span className={lowConfidence ? "font-semibold text-amber-800 dark:text-amber-300" : ""}>
              {" "}(confidence {take.confidence.toFixed(2)}{lowConfidence ? ", low" : ""})
            </span>
          )}
        </p>
      </div>
      <div>
        <h3 className="text-sm font-semibold uppercase">Fixed by context (what live mode would say)</h3>
        <p className="text-xl" aria-live="polite">{fixed ? <FixedText text={fixed.text} changes={fixed.changes} /> : "…"}</p>
      </div>
      <div>
        <label htmlFor={`meant-${take.id}`} className="text-sm font-semibold uppercase">What I meant</label>
        <textarea id={`meant-${take.id}`} value={meant} onChange={(e) => setMeant(e.target.value)} rows={3} className="w-full rounded-lg border-2 border-stone-500 bg-white p-3 text-xl dark:bg-stone-900" />
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!meant.trim() || meant.trim() === take.rawText}>
          Save correction
        </button>
        <button type="button" className="btn" onClick={onRetake}>Re-take</button>
        <button type="button" className="btn" onClick={onDiscard}>Discard</button>
      </div>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert" className="font-semibold text-red-800 dark:text-red-300">{error}</p>}
    </article>
  );
}
