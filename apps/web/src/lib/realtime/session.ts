import type { RealtimeMode, RealtimeSecretResponse } from "@signstage/shared";
import {
  RealtimeError,
  type HangUpReason,
  type LocalEvent,
  type LoggedEvent,
  type RawEvent,
} from "./events";
import type { Transport } from "./transport";

export type SessionOptions = {
  mode: RealtimeMode | "auto";
  /** Asks our server for a client secret. */
  mint: (mode: RealtimeMode | "auto") => Promise<RealtimeSecretResponse>;
  /** Builds the transport once we know whether the server is in mock mode. */
  createTransport: (secret: RealtimeSecretResponse) => Transport;
};

const ACTIVITY_EVENTS = new Set(["slr.transcript.delta", "slr.transcript.done", "slr.started"]);

/**
 * One real-time call: mint → connect → events → hang up.
 * Protects quota: hangs up after the session limit, after a quiet spell with no
 * signing, on a fatal error, and when the page closes.
 */
export class RealtimeSession {
  private readonly listeners = new Set<(event: LoggedEvent) => void>();
  private readonly startedAt = Date.now();
  private transport?: Transport;
  private limits?: RealtimeSecretResponse["limits"];
  private maxTimer?: ReturnType<typeof setTimeout>;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private closed = false;
  private readonly onPageHide = () => {
    if (this.closed) return;
    this.closed = true;
    this.clearTimers();
    this.transport?.closeOnUnload();
  };

  constructor(private readonly options: SessionOptions) {}

  subscribe(listener: (event: LoggedEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  async connect(): Promise<void> {
    try {
      const secret = await this.options.mint(this.options.mode);
      if (this.closed) return;
      this.limits = secret.limits;
      this.local({ type: "local.minted", mode: secret.mode, mock: secret.mock, attempts: secret.attempts });
      this.transport = this.options.createTransport(secret);
      globalThis.addEventListener?.("pagehide", this.onPageHide);
      await this.transport.open(secret, (event) => this.receive(event));
      if (this.closed) return;
      this.local({ type: "local.call_created" });
    } catch (error) {
      // An error caused by our own hang-up is not worth showing.
      if (this.closed) return;
      this.reportError(error);
      await this.hangUp("fatal_error");
    }
  }

  /** Manual mode: begin an utterance. */
  startSigning(): void {
    this.send({ type: "slr.start" });
    this.resetIdleTimer();
  }

  /** Manual mode: end the utterance; Sign-Speak then sends slr.transcript.done. */
  stopSigning(): void {
    this.send({ type: "slr.stop" });
  }

  /** Sends any client event, such as asr.mute or asr.unmute. */
  sendEvent(type: string): void {
    this.send({ type });
  }

  async hangUp(reason: HangUpReason = "user"): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.clearTimers();
    globalThis.removeEventListener?.("pagehide", this.onPageHide);
    this.local({ type: "local.hangup", reason });
    try {
      await this.transport?.close();
    } catch (error) {
      this.reportError(error);
    }
    this.local({ type: "local.closed" });
  }

  private send(event: RawEvent): void {
    if (this.closed || !this.transport) return;
    const withId = { ...event, event_id: crypto.randomUUID() };
    try {
      this.transport.send(withId);
      this.log("out", withId);
    } catch (error) {
      this.reportError(error);
    }
  }

  private receive(event: RawEvent): void {
    if (this.closed) return;
    this.log("in", event);
    if (event.type === "session.admitted") this.startTimers();
    if (ACTIVITY_EVENTS.has(event.type)) this.resetIdleTimer();
    if (event.type === "sign_activity_detection.activity" && event.state === "signing") {
      this.resetIdleTimer();
    }
    if (event.type === "session.ended") void this.hangUp("ended");
    if (event.type === "error" && event.fatal === true) void this.hangUp("fatal_error");
  }

  private startTimers(): void {
    if (!this.limits) return;
    this.maxTimer = setTimeout(
      () => void this.hangUp("max_session"),
      this.limits.maxSessionSeconds * 1000,
    );
    this.resetIdleTimer();
  }

  private resetIdleTimer(): void {
    if (!this.limits || !this.maxTimer) return;
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => void this.hangUp("idle"), this.limits.idleHangupSeconds * 1000);
  }

  private clearTimers(): void {
    clearTimeout(this.maxTimer);
    clearTimeout(this.idleTimer);
  }

  private reportError(error: unknown): void {
    const { code, message } =
      error instanceof RealtimeError
        ? error
        : { code: "unexpected", message: error instanceof Error ? error.message : String(error) };
    this.local({ type: "local.error", code, message });
  }

  private local(event: LocalEvent): void {
    this.log("local", event);
  }

  private log(dir: LoggedEvent["dir"], event: RawEvent | LocalEvent): void {
    const logged = { at: Date.now() - this.startedAt, dir, event: event as RawEvent };
    for (const listener of this.listeners) listener(logged);
  }
}
