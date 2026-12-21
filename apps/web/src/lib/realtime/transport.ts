import type { RealtimeSecretResponse } from "@signstage/shared";
import type { RawEvent } from "./events";

/** One live call. The WebRTC transport and the mock replay both implement this. */
export interface Transport {
  /** Connects. Every data channel event goes to `emit`. Throws RealtimeError. */
  open(secret: RealtimeSecretResponse, emit: (event: RawEvent) => void): Promise<void>;
  send(event: RawEvent): void;
  /** Hangs up the call (DELETE) and releases the camera. */
  close(): Promise<void>;
  /** Best-effort hang-up while the page is closing. */
  closeOnUnload(): void;
}
