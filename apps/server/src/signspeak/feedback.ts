import { logger } from "../logger";
import type { SignSpeakRequest } from "./client";

export type Correction = { segmentId: string; correction: string };

/** Sends rehearsal corrections to Sign-Speak. Real and mock versions exist. */
export interface FeedbackSender {
  /** Fire and forget: never throws, never blocks the caller. */
  send(correction: Correction): void;
}

/** POST /feedback with rating "bad" and the corrected text (docs/03). */
export class SignSpeakFeedback implements FeedbackSender {
  constructor(private readonly request: SignSpeakRequest) {}

  send({ segmentId, correction }: Correction): void {
    this.request("/feedback", {
      method: "POST",
      body: { segment_id: segmentId, rating: "bad", correction },
    }).then(
      () => logger.info("Correction sent to Sign-Speak"),
      (error: Error) => logger.warn("Sign-Speak feedback failed:", error.message),
    );
  }
}
