import { z } from "zod";

/** Features the app reports. Anything else is rejected. */
export const USAGE_EVENT_TYPES = [
  "page_view", "theme_toggle", "talk_created", "talk_deleted", "slides_uploaded", "rehearse_take", "correction_saved",
  "rule_added", "voice_preview", "listen_mode", "test_sound", "caption_screen_open", "live_start", "hold", "drop",
  "typed_line", "copy_link", "transcript_download", "room_question", "audience_join", "raise_hand", "question_sent", "live_end",
] as const;
export type UsageEventType = (typeof USAGE_EVENT_TYPES)[number];

/** A batch of events from one browser tab. */
export const clientUsageSchema = z.object({
  sessionId: z.string().regex(/^[0-9a-f-]{36}$/i),
  role: z.enum(["audience", "presenter"]).optional(),
  screen: z.string().regex(/^\d{2,5}x\d{2,5}$/).optional(),
  lang: z.string().max(20).optional(),
  tz: z.string().max(60).optional(),
  events: z
    .array(
      z.object({
        type: z.enum(USAGE_EVENT_TYPES),
        t: z.number().int().positive(),
        props: z.record(z.string().max(30), z.union([z.string().max(80), z.number(), z.boolean()])).optional(),
      }),
    )
    .min(1)
    .max(30),
});
export type ClientUsage = z.infer<typeof clientUsageSchema>;

export type DeviceInfo = { type: "mobile" | "tablet" | "desktop"; os: string; browser: string };
export type UsageProps = Record<string, string | number | boolean>;

/**
 * One stored usage event. v is an anonymous device id made in the browser, or "team"
 * for passcode users. No names, IP addresses, video or audio are stored.
 */
export type UsageEvent = {
  t: number;
  type: string;
  v: string;
  s?: string;
  role?: "audience" | "presenter";
  props?: UsageProps;
  device?: DeviceInfo & { screen?: string; lang?: string; tz?: string };
};

export type UsageCount = { name: string; events: number; devices: number };
export type UsageReport = {
  from: number;
  to: number;
  totals: { devices: number; presenters: number; audience: number; events: number; liveSessions: number; linesVoiced: number; questions: number };
  byDay: { day: string; devices: number; events: number }[];
  features: UsageCount[];
  deviceTypes: UsageCount[];
  os: UsageCount[];
  browsers: UsageCount[];
  recent: UsageEvent[];
};
