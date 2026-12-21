import { useEffect, useRef, useState } from "react";
import type { Line } from "@signstage/shared";
import { LineCard } from "./LineCard";

type Props = { lines: Line[]; preview: string; hold: boolean; sendDelayMs: number; onDrop: (id: string) => void };

/** Everything being said, newest on the right. Follows new lines unless scrolled back. */
export function LiveStrip({ lines, preview, hold, sendDelayMs, onDrop }: Props) {
  const strip = useRef<HTMLOListElement>(null);
  const [following, setFollowing] = useState(true);
  const reduceMotion = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sorted = [...lines].sort((a, b) => a.createdAt - b.createdAt);

  useEffect(() => {
    const el = strip.current;
    if (el && following) el.scrollTo({ left: el.scrollWidth, behavior: reduceMotion ? "auto" : "smooth" });
  }, [lines, preview, following, reduceMotion]);

  const onScroll = () => {
    const el = strip.current;
    if (el) setFollowing(el.scrollWidth - el.scrollLeft - el.clientWidth < 60);
  };

  return (
    <section aria-label="Live translation" className={`sticky bottom-0 z-10 rounded-xl border-4 bg-stone-50 p-2 dark:bg-stone-950 ${hold ? "border-amber-600 [background:repeating-linear-gradient(45deg,transparent,transparent_12px,rgb(217_119_6/0.15)_12px,rgb(217_119_6/0.15)_24px)]" : "border-transparent"}`}>
      {hold && <p className="mb-2 font-bold text-amber-900 dark:text-amber-200">Voice on hold — press H to resume</p>}
      <ol ref={strip} onScroll={onScroll} className="flex min-h-40 gap-3 overflow-x-auto pb-2">
        {sorted.length === 0 && !preview && <li className="self-center px-4 text-lg">Lines appear here as you sign.</li>}
        {sorted.map((line) => (
          <LineCard key={line.id} line={line} sendDelayMs={sendDelayMs} onDrop={onDrop} />
        ))}
        {preview && (
          <li aria-label="Still translating" className="flex w-72 shrink-0 flex-col rounded-xl border-2 border-dotted border-stone-400 p-3 text-2xl italic text-stone-600 dark:text-stone-400">
            <span className="text-sm font-semibold not-italic uppercase">Translating…</span>
            {preview}
          </li>
        )}
      </ol>
      {!following && (
        <button type="button" className="btn btn-primary absolute right-4 bottom-4" onClick={() => setFollowing(true)}>
          Jump to live
        </button>
      )}
    </section>
  );
}
