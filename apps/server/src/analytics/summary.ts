import type { UsageCount as Count, UsageEvent, UsageReport } from "@signstage/shared";

const TEAM = "team";
const PRESENTER_EVENTS = new Set(["talk_created", "rehearse_take", "correction_saved", "slides_uploaded", "voice_preview", "live_start", "listen_mode", "sign_speak_session"]);

function countBy(events: UsageEvent[], key: (e: UsageEvent) => string | undefined): Count[] {
  const map = new Map<string, { events: number; devices: Set<string> }>();
  for (const e of events) {
    const k = key(e);
    if (!k) continue;
    const entry = map.get(k) ?? { events: 0, devices: new Set<string>() };
    entry.events++;
    if (e.v !== TEAM) entry.devices.add(e.v);
    map.set(k, entry);
  }
  return [...map].map(([name, c]) => ({ name, events: c.events, devices: c.devices.size })).sort((a, b) => b.devices - a.devices || b.events - a.events);
}

/** Totals, daily activity, feature use and device mix for a period. */
export function summarize(events: UsageEvent[], from: number, to: number): UsageReport {
  const inRange = events.filter((e) => e.t >= from && e.t <= to);
  // "team" is the admin using a passcode: shown in events, never counted as a user's device.
  const people = inRange.filter((e) => e.v !== TEAM);
  const devices = new Set(people.map((e) => e.v));
  const presenters = new Set(people.filter((e) => e.role === "presenter" || PRESENTER_EVENTS.has(e.type)).map((e) => e.v));
  const audience = new Set(people.filter((e) => e.role === "audience" || e.type === "audience_join").map((e) => e.v));
  // Latest known device facts per device, for the device mix.
  const deviceOf = new Map<string, UsageEvent>();
  for (const e of people) if (e.device) deviceOf.set(e.v, e);
  const deviceEvents = [...deviceOf.values()];

  const days: { day: string; devices: number; events: number }[] = [];
  for (let t = Date.UTC(new Date(from).getUTCFullYear(), new Date(from).getUTCMonth(), new Date(from).getUTCDate()); t <= to; t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const ofDay = inRange.filter((e) => new Date(e.t).toISOString().slice(0, 10) === day);
    days.push({ day, devices: new Set(ofDay.filter((e) => e.v !== TEAM).map((e) => e.v)).size, events: ofDay.length });
  }
  const count = (type: string) => inRange.filter((e) => e.type === type).length;

  return {
    from,
    to,
    totals: {
      devices: devices.size,
      presenters: presenters.size,
      audience: audience.size,
      events: inRange.length,
      liveSessions: inRange.filter((e) => e.type === "sign_speak_session" && e.props?.purpose === "presenter").length,
      linesVoiced: count("line_voiced"),
      questions: count("question_received"),
    },
    byDay: days,
    features: countBy(inRange.filter((e) => e.type !== "page_view"), (e) => e.type),
    deviceTypes: countBy(deviceEvents, (e) => e.device?.type),
    os: countBy(deviceEvents, (e) => e.device?.os),
    browsers: countBy(deviceEvents, (e) => e.device?.browser),
    recent: inRange.slice(-50).reverse(),
  };
}
