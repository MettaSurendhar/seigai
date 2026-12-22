import { useEffect, useRef, useState } from "react";
import { copyText } from "../../lib/clipboard";
import { Icon } from "./Icon";
import { track } from "../../lib/analytics";

type Status = "idle" | "copied" | "failed";

/** Copy with visible feedback. If the browser refuses, the text is selected for Ctrl+C. */
export function CopyButton({ text, label = "Copy link", selectOnFail }: { text: string; label?: string; selectOnFail?: () => void }) {
  const [status, setStatus] = useState<Status>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(e: React.MouseEvent<HTMLButtonElement>) {
    const ok = await copyText(text, e.currentTarget);
    track("copy_link", { ok });
    setStatus(ok ? "copied" : "failed");
    if (!ok) selectOnFail?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), ok ? 2000 : 6000);
  }

  return (
    <>
      <button type="button" className="btn btn-sm" onClick={(e) => void copy(e)}>
        <Icon name={status === "copied" ? "check" : "copy"} size={16} />
        {status === "copied" ? "Copied" : label}
      </button>
      <span role="status" className="sr-only">{status === "copied" ? "Link copied" : status === "failed" ? "Copy was blocked. The link is selected: press Control C to copy it." : ""}</span>
    </>
  );
}
