import { randomUUID } from "node:crypto";
import { Router } from "express";
import {
  createPresentationSchema,
  DEFAULT_VOICE,
  putSlidesSchema,
  updatePresentationSchema,
  type Presentation,
  type PresentationSummary,
} from "@signstage/shared";
import { suggestGlossary } from "../pipeline/terms";
import type { PresentationStore } from "../store/jsonStore";
import { notFound, parseBody, presentationId } from "./params";

const summarize = (p: Presentation): PresentationSummary => ({
  id: p.id,
  title: p.title,
  slideCount: p.slides.length,
  dictionarySize: p.dictionary.length,
  updatedAt: p.updatedAt,
});

export function presentationRoutes(store: PresentationStore): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const all = await store.list();
    all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json(all.map(summarize));
  });

  router.post("/", async (req, res) => {
    const body = parseBody(createPresentationSchema, req, res);
    if (!body) return;
    const now = new Date().toISOString();
    const presentation: Presentation = {
      id: randomUUID(),
      title: body.title,
      slides: [],
      glossary: [],
      dictionary: [],
      voice: { ...DEFAULT_VOICE },
      createdAt: now,
      updatedAt: now,
    };
    await store.save(presentation);
    res.status(201).json(presentation);
  });

  router.get("/:id", async (req, res) => {
    const id = presentationId(req, res);
    if (!id) return;
    const presentation = await store.get(id);
    if (!presentation) return notFound(res);
    res.json(presentation);
  });

  router.patch("/:id", async (req, res) => {
    const id = presentationId(req, res);
    const body = id && parseBody(updatePresentationSchema, req, res);
    if (!id || !body) return;
    const updated = await store.update(id, (p) => ({ ...p, ...body }));
    if (!updated) return notFound(res);
    res.json(updated);
  });

  router.delete("/:id", async (req, res) => {
    const id = presentationId(req, res);
    if (!id) return;
    if (!(await store.delete(id))) return notFound(res);
    res.status(204).end();
  });

  router.put("/:id/slides", async (req, res) => {
    const id = presentationId(req, res);
    const body = id && parseBody(putSlidesSchema, req, res);
    if (!id || !body) return;
    const slides = body.slides.map((slide, index) => ({ ...slide, index }));
    const updated = await store.update(id, (p) => ({ ...p, slides }));
    if (!updated) return notFound(res);
    res.json(updated);
  });

  router.get("/:id/glossary/suggestions", async (req, res) => {
    const id = presentationId(req, res);
    if (!id) return;
    const presentation = await store.get(id);
    if (!presentation) return notFound(res);
    res.json({ suggestions: suggestGlossary(presentation.slides, presentation.glossary) });
  });

  return router;
}
