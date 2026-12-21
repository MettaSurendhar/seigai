import type { Question } from "@signstage/shared";

type Props = {
  questions: Question[];
  handQueueLength: number;
  paused: boolean;
  onPause: (paused: boolean) => void;
  onAnswered: (id: string) => void;
  onHide: (id: string) => void;
};

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Audience questions as live captions, newest first. */
export function QuestionsPanel({ questions, handQueueLength, paused, onPause, onAnswered, onHide }: Props) {
  const sorted = [...questions].sort((a, b) => b.createdAt - a.createdAt);
  return (
    <section aria-labelledby="questions-heading" className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="questions-heading" className="text-xl font-bold">Questions</h2>
        <span className="font-semibold">✋ {handQueueLength} waiting</span>
      </div>
      <label className="flex min-h-10 items-center gap-2">
        <input type="checkbox" checked={paused} onChange={(e) => onPause(e.target.checked)} className="size-5" />
        Pause questions
      </label>
      <ol aria-live="polite" className="flex-1 space-y-3 overflow-y-auto">
        {sorted.length === 0 && <li className="text-base">Questions from the audience appear here.</li>}
        {sorted.map((q) => (
          <li
            key={q.id}
            className={`rounded-xl border-2 p-3 ${q.final ? "border-stone-400" : "border-l-8 border-blue-700 motion-safe:animate-pulse dark:border-blue-300"} ${q.answered ? "opacity-70" : ""}`}
          >
            <div className="flex justify-between text-sm font-semibold">
              <span>{q.askerName || "Audience"}</span>
              <span>{q.final ? time(q.createdAt) : "listening…"}</span>
            </div>
            <p className="text-xl">{q.text || "…"}</p>
            {q.tags.length > 0 && <p className="text-base font-semibold">{q.tags.join(" ")}</p>}
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn min-h-10 px-3" onClick={() => onAnswered(q.id)} disabled={q.answered} aria-label={`Mark answered: ${q.text}`}>
                {q.answered ? "Answered ✓" : "Answered"}
              </button>
              <button type="button" className="btn min-h-10 px-3" onClick={() => onHide(q.id)} aria-label={`Hide question: ${q.text}`}>
                Hide
              </button>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
