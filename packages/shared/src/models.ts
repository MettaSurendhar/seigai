import { z } from "zod";

/** Ids become file names on the server, so only safe characters are allowed. */
export const idSchema = z.string().regex(/^[A-Za-z0-9_-]{1,100}$/);

export const voiceSettingsSchema = z.object({
  provider: z.enum(["signspeak", "elevenlabs", "gemini"]),
  gender: z.enum(["female", "male"]),
  /** Used only by expressive providers. */
  tone: z.enum(["calm", "warm", "energetic", "formal"]),
  /** Applied as playbackRate on audience devices. */
  rate: z.number().min(0.8).max(1.3),
});
export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;

export const slideSchema = z.object({
  index: z.number().int().min(0),
  /** Rendered page. Only image data URLs, so it can never point somewhere else. */
  imageDataUrl: z
    .string()
    .max(3_000_000)
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
    .optional(),
  text: z.string().max(20_000),
  notes: z.string().max(20_000).optional(),
});
export type Slide = z.infer<typeof slideSchema>;

export const dictionaryEntrySchema = z.object({
  id: idSchema,
  /** What IRIS produced, normalized lowercase. */
  heard: z.string().min(1),
  /** What the presenter meant. */
  meant: z.string().min(1),
  source: z.enum(["rehearsal", "manual"]),
  hits: z.number().int().min(0),
  enabled: z.boolean(),
});
export type DictionaryEntry = z.infer<typeof dictionaryEntrySchema>;

export const presentationSchema = z.object({
  id: idSchema,
  title: z.string().min(1).max(200),
  slides: z.array(slideSchema),
  script: z.string().optional(),
  glossary: z.array(z.string()),
  dictionary: z.array(dictionaryEntrySchema),
  voice: voiceSettingsSchema,
  /** Anonymous device that owns this talk. Unset for team talks (passcode users) and the demo template. */
  ownerId: z.string().max(64).optional(),
  /** Set on a device's personal copy of the demo talk. */
  copiedFrom: idSchema.optional(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Presentation = z.infer<typeof presentationSchema>;

/** What the Home list needs, without heavy slide images. */
export const presentationSummarySchema = z.object({
  id: idSchema,
  title: z.string(),
  slideCount: z.number().int(),
  dictionarySize: z.number().int(),
  updatedAt: z.iso.datetime(),
});
export type PresentationSummary = z.infer<typeof presentationSummarySchema>;

/** ai: the optional AI step of the context fixer is on; aiPausedUntil: rate-limited until then. */
export const healthSchema = z.object({ ok: z.literal(true), mock: z.boolean(), ai: z.boolean().optional(), aiPausedUntil: z.number().optional() });
export type Health = z.infer<typeof healthSchema>;

export const lineStatusSchema = z.enum(["pending", "held", "speaking", "spoken", "dropped"]);
export type LineStatus = z.infer<typeof lineStatusSchema>;

export const lineChangeSchema = z.object({
  from: z.string(),
  to: z.string(),
  reason: z.enum(["dictionary", "glossary", "llm"]),
});
export type LineChange = z.infer<typeof lineChangeSchema>;

export const lineSchema = z.object({
  /** Sign-Speak segment id (continuous) or item_id (utterance mode). */
  id: z.string().min(1),
  rawText: z.string(),
  text: z.string(),
  changes: z.array(lineChangeSchema),
  slideIndex: z.number().int().min(0),
  confidence: z.number().optional(),
  status: lineStatusSchema,
  createdAt: z.number(),
  /** Milliseconds from line:final to voice:play, for the presenter's delay readout. */
  delayMs: z.number().optional(),
});
export type Line = z.infer<typeof lineSchema>;

export const questionSchema = z.object({
  id: z.string().min(1),
  askerName: z.string().optional(),
  text: z.string(),
  final: z.boolean(),
  tags: z.array(z.string()),
  answered: z.boolean(),
  createdAt: z.number(),
});
export type Question = z.infer<typeof questionSchema>;
