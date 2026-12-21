import { z } from "zod";
import { dictionaryEntrySchema, lineChangeSchema, slideSchema, voiceSettingsSchema } from "./models";

/** Request and response bodies for presentations, dictionary, fixing and voice. */

const title = z.string().trim().min(1).max(200);
const phrase = z.string().trim().min(1).max(100);
const take = z.string().trim().min(1).max(4000);

export const createPresentationSchema = z.object({ title });

export const updatePresentationSchema = z
  .object({
    title: title.optional(),
    script: z.string().max(100_000).optional(),
    glossary: z.array(phrase).max(500).optional(),
    voice: voiceSettingsSchema.optional(),
  })
  .strict();
export type UpdatePresentation = z.infer<typeof updatePresentationSchema>;

export const putSlidesSchema = z.object({ slides: z.array(slideSchema).max(200) });

export const glossarySuggestionsSchema = z.object({ suggestions: z.array(z.string()) });

export const dictionaryAddSchema = z.object({ heard: phrase, meant: phrase });

export const dictionaryPatchSchema = z
  .object({ heard: phrase.optional(), meant: phrase.optional(), enabled: z.boolean().optional() })
  .strict();
export type DictionaryPatch = z.infer<typeof dictionaryPatchSchema>;

export const learnRequestSchema = z.object({
  rawText: take,
  correctedText: take,
  /** Sign-Speak segment id, sent on as feedback when the take had one segment. */
  segmentId: z.string().max(200).optional(),
});
export type LearnRequest = z.infer<typeof learnRequestSchema>;

export const learnResponseSchema = z.object({
  /** Entries created or updated by this correction. */
  learned: z.array(dictionaryEntrySchema),
  dictionary: z.array(dictionaryEntrySchema),
});
export type LearnResponse = z.infer<typeof learnResponseSchema>;

export const fixRequestSchema = z.object({
  rawText: z.string().max(4000),
  slideIndex: z.number().int().min(0).default(0),
});

export const fixResultSchema = z.object({ text: z.string(), changes: z.array(lineChangeSchema) });
export type FixResult = z.infer<typeof fixResultSchema>;

export const voicePreviewRequestSchema = z.object({
  voice: voiceSettingsSchema,
  /** Kept short: generated audio uses quota. */
  text: z.string().trim().min(1).max(200),
});
export type VoicePreviewRequest = z.infer<typeof voicePreviewRequestSchema>;

export const DEFAULT_VOICE = {
  provider: "signspeak",
  gender: "female",
  tone: "warm",
  rate: 1,
} as const satisfies z.infer<typeof voiceSettingsSchema>;
