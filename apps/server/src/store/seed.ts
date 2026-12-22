import { presentationSchema } from "@signstage/shared";
import demo from "../../seed/demo.json";
import { logger } from "../logger";
import type { PresentationStore } from "./jsonStore";

/**
 * Adds the demo talk if it is missing. An existing demo is never overwritten,
 * except that slides without images are replaced by the illustrated deck
 * (glossary, script, voice and learned rules stay as they are).
 */
export async function seedDemo(store: PresentationStore): Promise<void> {
  const presentation = presentationSchema.parse(demo);
  let existing;
  try {
    existing = await store.get(presentation.id);
  } catch {
    logger.error(`${presentation.id}.json is unreadable. Fix or delete it to restore the demo.`);
    return;
  }
  if (!existing) {
    await store.save(presentation);
    logger.info(`Added "${presentation.title}"`);
    return;
  }
  const hasImages = existing.slides.some((s) => s.imageDataUrl);
  const seedHasImages = presentation.slides.some((s) => s.imageDataUrl);
  if (!hasImages && seedHasImages) {
    await store.update(presentation.id, (p) => ({ ...p, slides: presentation.slides }));
    logger.info(`Added slide images to "${existing.title}"`);
  }
}
