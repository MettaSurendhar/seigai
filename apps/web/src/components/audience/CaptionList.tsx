import { useEffect, useRef, useState } from "react";
import type { Caption } from "../../lib/useAudienceRoom";

/** Captions, newest at the bottom; follows new lines unless the reader scrolled up. */
export function CaptionList({ captions, playingLineId, textSize }: { captions: Caption[]; playingLineId?: string; textSize: number }) {
  const list = useRef<HTMLOListElement>(null);
  const [following, setFollowing] = useState(true);
  useEffect(() => {
    const el = list.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el && following) el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [captions, following]);
  const latest = captions.at(-1)?.lineId;

  return (
    <div className="relative min-h-0 flex-1">
      <ol ref={list} aria-live="polite" aria-label="Captions" onScroll={() => { const el = list.current; if (el) setFollowing(el.scrollHeight - el.scrollTop - el.clientHeight < 40); }}
        className="flex h-full flex-col gap-4 overflow-y-auto px-5 py-4" style={{ fontSize: `${textSize}px`, lineHeight: 1.35 }}>
        <li aria-hidden="true" className="mt-auto" />
        {captions.length === 0 && <li className="text-lg text-muted">Captions appear here when the presenter starts.</li>}
        {captions.map((c) => {
          const current = c.lineId === playingLineId || (!playingLineId && c.lineId === latest);
          return <li key={c.lineId} className={current ? "border-l-4 border-plum-9 pl-3 font-bold text-heading" : "text-muted"}>{c.text}</li>;
        })}
      </ol>
      {!following && <button type="button" className="btn btn-primary absolute right-4 bottom-3" onClick={() => setFollowing(true)}>Jump to live</button>}
    </div>
  );
}
