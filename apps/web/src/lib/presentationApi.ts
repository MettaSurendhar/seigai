import {
  dictionaryEntrySchema,
  fixResultSchema,
  glossarySuggestionsSchema,
  learnResponseSchema,
  presentationSchema,
  type DictionaryEntry,
  type DictionaryPatch,
  type FixResult,
  type LearnRequest,
  type LearnResponse,
  type Presentation,
  type Slide,
  type UpdatePresentation,
  type VoicePreviewRequest,
} from "@signstage/shared";
import { request } from "./api";

const base = (id: string) => `/api/presentations/${encodeURIComponent(id)}`;

export async function getPresentation(id: string): Promise<Presentation> {
  return presentationSchema.parse(await request(base(id)));
}

export async function createPresentation(title: string): Promise<Presentation> {
  return presentationSchema.parse(await request("/api/presentations", { method: "POST", body: { title } }));
}

export async function deletePresentation(id: string): Promise<void> {
  await request(base(id), { method: "DELETE" });
}

export async function updatePresentation(id: string, body: UpdatePresentation): Promise<Presentation> {
  return presentationSchema.parse(await request(base(id), { method: "PATCH", body }));
}

export async function saveSlides(id: string, slides: Slide[]): Promise<Presentation> {
  return presentationSchema.parse(await request(`${base(id)}/slides`, { method: "PUT", body: { slides } }));
}

export async function getGlossarySuggestions(id: string): Promise<string[]> {
  return glossarySuggestionsSchema.parse(await request(`${base(id)}/glossary/suggestions`)).suggestions;
}

export async function addDictionaryEntry(id: string, heard: string, meant: string): Promise<DictionaryEntry> {
  const res = await request(`${base(id)}/dictionary`, { method: "POST", body: { heard, meant } });
  return dictionaryEntrySchema.parse(res);
}

export async function updateDictionaryEntry(id: string, entryId: string, body: DictionaryPatch): Promise<DictionaryEntry> {
  const res = await request(`${base(id)}/dictionary/${encodeURIComponent(entryId)}`, { method: "PATCH", body });
  return dictionaryEntrySchema.parse(res);
}

export async function deleteDictionaryEntry(id: string, entryId: string): Promise<void> {
  await request(`${base(id)}/dictionary/${encodeURIComponent(entryId)}`, { method: "DELETE" });
}

export async function learnCorrection(id: string, body: LearnRequest): Promise<LearnResponse> {
  return learnResponseSchema.parse(await request(`${base(id)}/dictionary/learn`, { method: "POST", body }));
}

export async function fixText(id: string, rawText: string, slideIndex: number): Promise<FixResult> {
  return fixResultSchema.parse(await request(`${base(id)}/fix`, { method: "POST", body: { rawText, slideIndex } }));
}

export async function previewVoice(body: VoicePreviewRequest): Promise<Blob> {
  return (await request("/api/voice/preview", { method: "POST", body, blob: true })) as Blob;
}
