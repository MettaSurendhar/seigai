import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { PresentationSummary } from "@signstage/shared";
import { Icon } from "../ui/Icon";

type Props = { talk: PresentationSummary; onDelete: (talk: PresentationSummary) => void };

/** Rehearse, Go live and a small "More" menu (Delete). */
export function TalkActions({ talk, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="flex items-center gap-2 lg:justify-end">
      <Link to={`/p/${talk.id}/rehearse`} className="btn max-sm:flex-1" aria-label={`Rehearse ${talk.title}`}>Rehearse</Link>
      <Link to={`/p/${talk.id}/live`} className="btn btn-primary max-sm:flex-1" aria-label={`Go live with ${talk.title}`}>
        <Icon name="radio" />Go live
      </Link>
      <div className="relative" ref={menu}>
        <button type="button" className="btn btn-ghost btn-icon" aria-label={`More for ${talk.title}`} aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
          <Icon name="more" />
        </button>
        {open && (
          <div role="menu" className="card absolute right-0 z-20 mt-1 w-44 p-1" style={{ boxShadow: "var(--shadow-lg)" }}>
            <button role="menuitem" type="button" className="btn btn-ghost btn-danger w-full justify-start" onClick={() => { setOpen(false); onDelete(talk); }}>
              <Icon name="trash" />Delete talk
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
