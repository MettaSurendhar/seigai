import { useEffect, useRef, useState } from "react";
import type { Caption } from "../../lib/useAudienceRoom";

/** Captions, newest at the bottom. Follows new lines unless the reader scrolled up. */
export function CaptionList({ captions, playingLineId, textSize }: { captions: Caption[]; playingLineId?: string; textSize: number }) {
  const list = useRef<HTMLOListElement>(null);
  const [following, setFollowing] = useState(true);
  const reduceMotion = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const el = list.current;
    if (el && following) el.scrollTo({ top: el.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
  }, [captions, following, reduceMotion]);

  const onScroll = () => {
    const el = list.current;
    if (el) setFollowing(el.scrollHeight - el.scrollTop - el.clientHeight < 40);
  };

  return (
    <div className="relative">
      <ol ref={list} onScroll={onScroll} aria-live="polite" aria-label="Captions" className="max-h-[55vh] space-y-3 overflow-y-auto pr-2" style={{ fontSize: `${textSize}px`, lineHeight: 1.35 }}>
        {captions.length === 0 && <li className="text-lg text-stone-600 dark:text-stone-400">Captions will appear here.</li>}
        {captions.map((c) => (
          <li key={c.lineId} className={c.lineId === playingLineId ? "border-l-4 border-blue-700 pl-3 font-semibold dark:border-blue-300" : "pl-4"}>
            {c.text}
          </li>
        ))}
      </ol>
      {!following && (
        <button type="button" className="btn btn-primary absolute right-2 bottom-2" onClick={() => setFollowing(true)}>
          Jump to live
        </button>
      )}
    </div>
  );
}
