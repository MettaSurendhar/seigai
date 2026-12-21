import { Router } from "express";
import type { AudioStore } from "../audio/audioStore";
import { sendError } from "../http";
import type { RoomHub } from "../rooms/roomHub";

/** Public, unguessable or room-scoped files for audience devices. */
export function publicRoomRoutes(hub: RoomHub, audio: AudioStore): Router {
  const router = Router();

  router.get("/audio/:id", (req, res) => {
    const mp3 = audio.get(req.params.id);
    if (!mp3) return sendError(res, 404, "not_found", "That audio has expired.");
    res.set("Cache-Control", "private, max-age=300").type("audio/mpeg").send(mp3);
  });

  router.get("/rooms/:code/slides/:index", (req, res) => {
    const room = hub.get(req.params.code);
    const slide = room?.presentation.slides[Number(req.params.index)];
    const match = slide?.imageDataUrl?.match(/^data:(image\/[a-z]+);base64,(.+)$/);
    if (!room || room.status !== "live" || !match) return sendError(res, 404, "not_found", "No such slide.");
    res.set("Cache-Control", "private, max-age=300").type(match[1]!).send(Buffer.from(match[2]!, "base64"));
  });

  return router;
}
