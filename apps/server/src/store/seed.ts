import { presentationSchema } from "@signstage/shared";
import demo from "../../seed/demo.json";
import { logger } from "../logger";
import type { PresentationStore } from "./jsonStore";

/** Adds the demo talk if it is missing. Never overwrites an existing one. */
export async function seedDemo(store: PresentationStore): Promise<void> {
  const presentation = presentationSchema.parse(demo);
  try {
    if (await store.get(presentation.id)) return;
  } catch {
    logger.error(`${presentation.id}.json is unreadable. Fix or delete it to restore the demo.`);
    return;
  }
  await store.save(presentation);
  logger.info(`Added "${presentation.title}"`);
}
