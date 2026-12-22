import { Router } from "express";
import { clientUsageSchema } from "@signstage/shared";
import type { EventLog } from "../analytics/eventLog";
import { summarize } from "../analytics/summary";
import { parseUserAgent } from "../analytics/userAgent";
import { requireAdmin, roleOf, visitorOf } from "../middleware/passcode";
import { rateLimit } from "../middleware/rateLimit";
import { parseBody } from "./params";

const DAY = 86_400_000;
const periodStart = (days: string | undefined, now: number) => (days === "all" ? 0 : now - Math.min(365, Math.max(1, Number(days) || 30)) * DAY);
const csvCell = (v: unknown) => {
  const text = v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Anonymous usage: the app reports features; the admin sees the summary on /usage. */
export function analyticsRoutes(log: EventLog): Router {
  const router = Router();

  router.post("/usage-events", rateLimit({ limit: 60, windowMs: 60_000 }), (req, res) => {
    const body = parseBody(clientUsageSchema, req, res);
    if (!body) return;
    const device = { ...parseUserAgent(req.get("user-agent")), screen: body.screen, lang: body.lang, tz: body.tz };
    const v = roleOf(res) === "visitor" ? (visitorOf(res) ?? "unknown") : "team";
    const now = Date.now();
    body.events.forEach((e, i) => {
      // Device facts once per batch keep the log small.
      log.record({ t: Math.min(e.t, now), type: e.type, v, s: body.sessionId, role: body.role, props: e.props, device: i === 0 ? device : undefined });
    });
    res.status(204).end();
  });

  router.get("/analytics/summary", requireAdmin, async (req, res) => {
    const now = Date.now();
    const from = periodStart(String(req.query.days ?? "30"), now);
    const events = await log.read(from);
    const first = events[0]?.t ?? now;
    res.json(summarize(events, from === 0 ? first : from, now));
  });

  router.get("/analytics/events.csv", requireAdmin, async (req, res) => {
    const events = await log.read(periodStart(String(req.query.days ?? "all"), Date.now()));
    const rows = [["time", "event", "device_id", "session", "role", "device_type", "os", "browser", "screen", "language", "time_zone", "details"]];
    for (const e of events) {
      rows.push([new Date(e.t).toISOString(), e.type, e.v, e.s ?? "", e.role ?? "", e.device?.type ?? "", e.device?.os ?? "", e.device?.browser ?? "", e.device?.screen ?? "", e.device?.lang ?? "", e.device?.tz ?? "", e.props ? JSON.stringify(e.props) : ""].map(csvCell));
    }
    res.type("text/csv").attachment("signstage-usage.csv").send(rows.map((r) => r.join(",")).join("\n"));
  });

  return router;
}
