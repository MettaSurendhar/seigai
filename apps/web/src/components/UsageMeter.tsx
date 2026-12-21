import { useEffect, useState } from "react";
import { getUsage } from "../lib/api";

/** Sign-Speak minutes used in the rolling 30 days. */
export function UsageMeter({ refreshKey = 0 }: { refreshKey?: number }) {
  const [text, setText] = useState("Checking usage…");
  useEffect(() => {
    getUsage().then(
      (u) => {
        const used = (u.usedSeconds / 60).toFixed(1);
        const limit = u.limitSeconds === null ? "no limit" : `${(u.limitSeconds / 60).toFixed(0)} min`;
        setText(`Sign-Speak use: ${used} min of ${limit} (30 days)${u.mock ? ", mock" : ""}`);
      },
      () => setText("Usage is not available right now."),
    );
  }, [refreshKey]);
  return <p className="text-base">{text}</p>;
}
