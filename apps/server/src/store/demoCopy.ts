import { randomUUID } from "node:crypto";
import type { PresentationStore } from "./jsonStore";

const pending = new Map<string, Promise<void>>();

/** Gives a device its own copy of the demo talk the first time it opens Talks. */
export function ensureDemoCopy(store: PresentationStore, visitorId: string): Promise<void> {
  const running = pending.get(visitorId);
  if (running) return running;
  const task = (async () => {
    const all = await store.list();
    if (all.some((p) => p.ownerId === visitorId)) return;
    const demo = await store.get("demo-talk");
    if (!demo) return;
    const now = new Date().toISOString();
    await store.save({ ...demo, id: randomUUID(), ownerId: visitorId, copiedFrom: demo.id, createdAt: now, updatedAt: now });
  })().finally(() => pending.delete(visitorId));
  pending.set(visitorId, task);
  return task;
}
