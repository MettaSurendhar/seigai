import type { Line } from "@signstage/shared";
import { FixedText } from "../FixedText";

const LABEL: Record<Line["status"], string> = {
  pending: "Pending",
  held: "Held",
  speaking: "▶ Speaking",
  spoken: "Spoken",
  dropped: "Dropped",
};
const STYLE: Record<Line["status"], string> = {
  pending: "border-stone-500 border-dashed",
  held: "border-amber-700 dark:border-amber-300",
  speaking: "border-blue-700 dark:border-blue-300 border-4",
  spoken: "border-stone-400 dark:border-stone-600",
  dropped: "border-stone-400 opacity-60 line-through dark:border-stone-600",
};
export const LOW_CONFIDENCE = 0.4;

/** One spoken (or about to be spoken) line on the live strip. */
export function LineCard({ line, sendDelayMs, onDrop }: { line: Line; sendDelayMs: number; onDrop: (id: string) => void }) {
  const low = line.confidence !== undefined && line.confidence < LOW_CONFIDENCE;
  const muted = line.status === "spoken" || line.status === "dropped";

  return (
    <li
      aria-label={`${LABEL[line.status]}, slide ${line.slideIndex + 1}${low ? ", low confidence" : ""}`}
      className={`flex w-80 shrink-0 flex-col gap-2 rounded-xl border-2 bg-white p-3 dark:bg-stone-900 ${STYLE[line.status]} ${low ? "shadow-[inset_6px_0_0_0] shadow-amber-600" : ""}`}
    >
      <div className="flex items-center justify-between text-sm font-semibold uppercase">
        <span>{LABEL[line.status]}</span>
        <span>Slide {line.slideIndex + 1}{low ? " · low confidence" : ""}</span>
      </div>
      <p className={`text-2xl leading-snug ${muted ? "text-stone-600 dark:text-stone-400" : ""}`}>
        <FixedText text={line.text} changes={line.changes} />
      </p>
      {(line.status === "pending" || line.status === "held") && (
        <div className="mt-auto flex items-center gap-2">
          {line.status === "pending" && (
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-stone-300 dark:bg-stone-700" aria-hidden="true">
              <div className="h-full origin-left bg-blue-800 dark:bg-blue-300" style={{ animation: `shrink ${sendDelayMs}ms linear forwards` }} />
            </div>
          )}
          <button type="button" onClick={() => onDrop(line.id)} aria-label={`Drop line: ${line.text}`} className="btn ml-auto min-h-10 px-3">
            ✕ Drop
          </button>
        </div>
      )}
    </li>
  );
}
