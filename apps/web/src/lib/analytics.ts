import type { ClientUsage, UsageEventType, UsageProps } from "@signstage/shared";
import { visitSessionId, visitorId } from "./visitor";

/**
 * Anonymous feature counting. Events are batched and sent to our own server only:
 * which feature was used, with the browser's screen size, language and time zone.
 * Never names, transcripts, audio or video. Skipped when the browser asks not to be tracked.
 */
type Pending = ClientUsage["events"][number];

let queue: Pending[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let role: ClientUsage["role"];

const optedOut = () => {
  if (typeof navigator === "undefined") return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
};

/** Marks this tab as a presenter's or an audience member's, for the counts. */
export function setUsageRole(next: ClientUsage["role"]) {
  role = next;
}

export function track(type: UsageEventType, props?: UsageProps) {
  if (optedOut()) return;
  queue.push(props ? { type, t: Date.now(), props } : { type, t: Date.now() });
  if (queue.length >= 20) flush();
  else timer ??= setTimeout(flush, 4000);
}

export function flush() {
  if (timer) clearTimeout(timer);
  timer = undefined;
  if (queue.length === 0) return;
  const events = queue.slice(0, 30);
  queue = queue.slice(30);
  const body: ClientUsage = {
    sessionId: visitSessionId(),
    role,
    screen: typeof screen === "undefined" ? undefined : `${screen.width}x${screen.height}`,
    lang: navigator.language?.slice(0, 20),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone?.slice(0, 60),
    events,
  };
  // keepalive lets the last batch leave while the tab closes; a beacon cannot carry our header.
  void fetch("/api/usage-events", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", "x-visitor-id": visitorId() },
    body: JSON.stringify(body),
  }).catch(() => undefined);
  if (queue.length) flush();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}
