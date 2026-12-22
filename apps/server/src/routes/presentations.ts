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
import { sendError } from "../http";
import { canEdit, roleOf, visitorOf } from "../middleware/passcode";
import { suggestGlossary } from "../pipeline/terms";
import { ensureDemoCopy } from "../store/demoCopy";
import type { PresentationStore } from "../store/jsonStore";
import { notFound, ownedPresentation, parseBody } from "./params";

const MAX_TALKS_PER_DEVICE = 20;

const summarize = (p: Presentation): PresentationSummary => ({
  id: p.id,
  title: p.title,
  slideCount: p.slides.length,
  dictionarySize: p.dictionary.length,
  updatedAt: p.updatedAt,
});

/** Talks. A device sees its own talks (and gets a copy of the demo); passcode users see team talks. */
export function presentationRoutes(store: PresentationStore): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const visitor = visitorOf(res);
    if (roleOf(res) === "visitor" && visitor) await ensureDemoCopy(store, visitor);
    // Devices list their own talks; passcode users list team talks (devices' copies stay out of the way).
    const all = (await store.list()).filter((p) => (roleOf(res) === "visitor" ? canEdit(p, res) : !p.ownerId));
    all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json(all.map(summarize));
  });

  router.post("/", async (req, res) => {
    const body = parseBody(createPresentationSchema, req, res);
    if (!body) return;
    const owner = roleOf(res) === "visitor" ? visitorOf(res) : undefined;
    if (owner && (await store.list()).filter((p) => p.ownerId === owner).length >= MAX_TALKS_PER_DEVICE) {
      return sendError(res, 429, "too_many_talks", `You can keep up to ${MAX_TALKS_PER_DEVICE} talks. Delete one to add another.`);
    }
    const now = new Date().toISOString();
    const presentation: Presentation = {
      id: randomUUID(),
      title: body.title,
      slides: [],
      glossary: [],
      dictionary: [],
      voice: { ...DEFAULT_VOICE },
      ...(owner ? { ownerId: owner } : {}),
      createdAt: now,
      updatedAt: now,
    };
    await store.save(presentation);
    res.status(201).json(presentation);
  });

  router.get("/:id", async (req, res) => {
    const presentation = await ownedPresentation(store, req, res);
    if (presentation) res.json(presentation);
  });

  router.patch("/:id", async (req, res) => {
    const presentation = await ownedPresentation(store, req, res);
    const body = presentation && parseBody(updatePresentationSchema, req, res);
    if (!presentation || !body) return;
    const updated = await store.update(presentation.id, (p) => ({ ...p, ...body }));
    if (!updated) return notFound(res);
    res.json(updated);
  });

  router.delete("/:id", async (req, res) => {
    const presentation = await ownedPresentation(store, req, res);
    if (!presentation) return;
    if (presentation.id === "demo-talk") return sendError(res, 403, "demo_template", "The demo template cannot be deleted.");
    await store.delete(presentation.id);
    res.status(204).end();
  });

  router.put("/:id/slides", async (req, res) => {
    const presentation = await ownedPresentation(store, req, res);
    const body = presentation && parseBody(putSlidesSchema, req, res);
    if (!presentation || !body) return;
    const slides = body.slides.map((slide, index) => ({ ...slide, index }));
    const updated = await store.update(presentation.id, (p) => ({ ...p, slides }));
    if (!updated) return notFound(res);
    res.json(updated);
  });

  router.get("/:id/glossary/suggestions", async (req, res) => {
    const presentation = await ownedPresentation(store, req, res);
    if (presentation) res.json({ suggestions: suggestGlossary(presentation.slides, presentation.glossary) });
  });

  return router;
}
