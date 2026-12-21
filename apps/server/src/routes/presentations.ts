import { Router } from "express";
import type { Presentation, PresentationSummary } from "@signstage/shared";
import type { PresentationStore } from "../store/jsonStore";

const summarize = (p: Presentation): PresentationSummary => ({
  id: p.id,
  title: p.title,
  slideCount: p.slides.length,
  dictionarySize: p.dictionary.length,
  updatedAt: p.updatedAt,
});

export function presentationRoutes(store: PresentationStore): Router {
  return Router().get("/", async (_req, res) => {
    const all = await store.list();
    all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json(all.map(summarize));
  });
}
