import { useEffect, useState } from "react";
import type { DictionaryEntry, FixResult } from "@signstage/shared";
import { ApiError } from "../../lib/api";
import { fixText, learnCorrection } from "../../lib/presentationApi";
import type { Take } from "../../lib/realtime/useTake";
import { FixedText } from "../FixedText";
import { Icon } from "../ui/Icon";

type Props = {
  presentationId: string;
  take: Take;
  number: number;
  dictionary: DictionaryEntry[];
  onLearned: (dictionary: DictionaryEntry[]) => void;
  onRetake: () => void;
  onDiscard: () => void;
};

export function TakeResult({ presentationId, take, number, dictionary, onLearned, onRetake, onDiscard }: Props) {
  const [meant, setMeant] = useState(take.rawText);
  const [fixed, setFixed] = useState<FixResult>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    fixText(presentationId, take.rawText, take.slideIndex).then((r) => current && setFixed(r), () => current && setFixed(undefined));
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
        segmentId: take.segmentIds.length === 1 ? take.segmentIds[0] : undefined,
      });
      onLearned(result.dictionary);
      setStatus(
        result.learned.length === 0
          ? "Saved. No new rule: only names and terms become rules."
          : `Learned ${result.learned.map((e) => `"${e.heard}" → "${e.meant}"${e.enabled ? "" : " (on after one more correction)"}`).join(", ")}.`,
      );
    } catch (e) {
      setStatus("");
      setError(e instanceof ApiError ? e.message : "Not saved. Try again.");
    }
  }

  const low = take.confidence !== null && take.confidence < 0.5;
  return (
    <article aria-label="Take result" className="card grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Take {number}, slide {take.slideIndex + 1}</h2>
        {take.confidence !== null && <span className={low ? "badge badge-hold" : "badge"}>Confidence {take.confidence.toFixed(2)}{low ? ", low" : ""}</span>}
      </div>
      <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-[120px_1fr] sm:items-baseline">
        <dt className="eyebrow">IRIS heard</dt>
        <dd className="text-muted">{take.rawText}</dd>
        <dt className="eyebrow">Live will say</dt>
        <dd className="text-[21px]" aria-live="polite">{fixed ? <FixedText text={fixed.text} changes={fixed.changes} /> : "…"}</dd>
        <dt className="eyebrow"><label htmlFor={`meant-${take.id}`}>You meant</label></dt>
        <dd><textarea id={`meant-${take.id}`} rows={2} value={meant} onChange={(e) => setMeant(e.target.value)} className="input text-lg" /></dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!meant.trim() || meant.trim() === take.rawText}>
          <Icon name="check" />Save correction
        </button>
        <button type="button" className="btn" onClick={onRetake}>Try again</button>
        <button type="button" className="btn btn-ghost" onClick={onDiscard}>Discard</button>
      </div>
      {status && <p role="status" className="font-semibold text-plum-11">{status}</p>}
      {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
    </article>
  );
}
