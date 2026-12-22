import { useEffect, useState } from "react";
import { getUsage } from "../lib/api";

/** Sign-Speak minutes used in the rolling 30 days. */
export function UsageMeter() {
  const [text, setText] = useState("Checking Sign-Speak minutes…");
  useEffect(() => {
    getUsage().then(
      (u) => setText(`Sign-Speak minutes: ${(u.usedSeconds / 60).toFixed(1)} of ${u.limitSeconds === null ? "unlimited" : Math.round(u.limitSeconds / 60)} used this month${u.mock ? " (mock)" : ""}`),
      () => setText("Sign-Speak usage is not available right now."),
    );
  }, []);
  return <p className="text-sm text-muted">{text}</p>;
}
