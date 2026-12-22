import { randomUUID } from "node:crypto";
import { Router } from "express";
import {
  dictionaryAddSchema,
  dictionaryPatchSchema,
  fixRequestSchema,
  learnRequestSchema,
  type DictionaryEntry,
  type LearnResponse,
} from "@signstage/shared";
import { sendError } from "../http";
import { fixLine, type LlmOptions } from "../pipeline/fixLine";
import { learnFromCorrection } from "../pipeline/dictionary";
import type { SignSpeakServices } from "../signspeak";
import type { PresentationStore } from "../store/jsonStore";
import { normalizePhrase } from "../text/words";
import { notFound, ownedPresentation, parseBody } from "./params";

/** Dictionary rules, learning from corrections, and the fix preview. */
export function dictionaryRoutes(store: PresentationStore, signSpeak: SignSpeakServices, llm?: LlmOptions): Router {
  const router = Router({ mergeParams: true });

  router.post("/:id/dictionary", async (req, res) => {
    const id = (await ownedPresentation(store, req, res))?.id;
    const body = id && parseBody(dictionaryAddSchema, req, res);
    if (!id || !body) return;
    const heard = normalizePhrase(body.heard);
    if (!heard) return sendError(res, 400, "invalid_request", "Type the words IRIS heard.");
    const entry: DictionaryEntry = {
      id: randomUUID(),
      heard,
      meant: body.meant,
      source: "manual",
      hits: 0,
      enabled: true,
    };
    const updated = await store.update(id, (p) => ({
      ...p,
      // A manual rule replaces any rule for the same words.
      dictionary: [...p.dictionary.filter((e) => normalizePhrase(e.heard) !== heard), entry],
    }));
    if (!updated) return notFound(res);
    res.status(201).json(entry);
  });

  router.patch("/:id/dictionary/:entryId", async (req, res) => {
    const id = (await ownedPresentation(store, req, res))?.id;
    const body = id && parseBody(dictionaryPatchSchema, req, res);
    if (!id || !body) return;
    let found: DictionaryEntry | undefined;
    const updated = await store.update(id, (p) => ({
      ...p,
      dictionary: p.dictionary.map((e) => {
        if (e.id !== req.params.entryId) return e;
        found = { ...e, ...body, heard: body.heard ? normalizePhrase(body.heard) || e.heard : e.heard };
        return found;
      }),
    }));
    if (!updated) return notFound(res);
    if (!found) return sendError(res, 404, "not_found", "That rule does not exist.");
    res.json(found);
  });

  router.delete("/:id/dictionary/:entryId", async (req, res) => {
    const id = (await ownedPresentation(store, req, res))?.id;
    if (!id) return;
    let removed = false;
    const updated = await store.update(id, (p) => {
      const dictionary = p.dictionary.filter((e) => e.id !== req.params.entryId);
      removed = dictionary.length < p.dictionary.length;
      return { ...p, dictionary };
    });
    if (!updated) return notFound(res);
    if (!removed) return sendError(res, 404, "not_found", "That rule does not exist.");
    res.status(204).end();
  });

  router.post("/:id/dictionary/learn", async (req, res) => {
    const id = (await ownedPresentation(store, req, res))?.id;
    const body = id && parseBody(learnRequestSchema, req, res);
    if (!id || !body) return;
    let learned: DictionaryEntry[] = [];
    const updated = await store.update(id, (p) => {
      const result = learnFromCorrection(body.rawText, body.correctedText, p.dictionary, randomUUID);
      learned = result.learned;
      return { ...p, dictionary: result.dictionary };
    });
    if (!updated) return notFound(res);
    if (body.segmentId && body.rawText !== body.correctedText) {
      signSpeak.feedback.send({ segmentId: body.segmentId, correction: body.correctedText });
    }
    res.json({ learned, dictionary: updated.dictionary } satisfies LearnResponse);
  });

  router.post("/:id/fix", async (req, res) => {
    const id = (await ownedPresentation(store, req, res))?.id;
    const body = id && parseBody(fixRequestSchema, req, res);
    if (!id || !body) return;
    const presentation = await store.get(id);
    if (!presentation) return notFound(res);
    res.json(await fixLine(body.rawText, presentation, body.slideIndex, llm));
  });

  return router;
}
