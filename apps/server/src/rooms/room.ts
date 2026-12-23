import type { AudienceMode, HoldMode, Presentation, Question, RoomState } from "@signstage/shared";
import { VoiceQueue, type VoiceQueueDeps } from "../pipeline/voiceQueue";

export type Listener = { nickname?: string; roomDevice: boolean };

const MAX_CAPTIONS = 50;

/** One live session: presenter, listeners, voice queue, questions and the raise-hand line. */
export class Room {
  status: RoomState["status"] = "live";
  presenterSocketId?: string;
  presenterLeftAt?: number;
  endedAt?: number;
  slideIndex = 0;
  questionsPaused = false;
  /** Set when the presenter leaves the lobby. */
  presenting = false;
  audienceMode: AudienceMode = "personal";
  readonly startedAt = Date.now();
  readonly listeners = new Map<string, Listener>();
  readonly captions: { lineId: string; text: string }[] = [];
  readonly questions: Question[] = [];
  /** Socket ids waiting to ask, first in line first. */
  handQueue: string[] = [];
  /** The one listener who may talk now (Sign-Speak allows two live sessions). */
  activeAskerId?: string;
  readonly queue: VoiceQueue;
  private presentationLoadedAt = 0;

  constructor(
    readonly code: string,
    public presentation: Presentation,
    queueDeps: VoiceQueueDeps,
    sendDelayMs: number,
  ) {
    this.queue = new VoiceQueue(queueDeps, sendDelayMs);
    this.presentationLoadedAt = Date.now();
  }

  get state(): RoomState {
    return {
      status: this.status,
      presenting: this.presenting,
      presenterOnline: Boolean(this.presenterSocketId),
      hold: this.queue.isHeld,
      title: this.presentation.title,
      slideIndex: this.slideIndex,
      slideCount: this.presentation.slides.length,
      rate: this.presentation.voice.rate,
      questionsPaused: this.questionsPaused,
      audienceMode: this.audienceMode,
      startedAt: this.startedAt,
    };
  }

  get holdMode(): HoldMode {
    return this.queue.holdMode;
  }

  /** True when the cached presentation is older than `maxAgeMs` (rules may change in Rehearse). */
  isStale(maxAgeMs: number): boolean {
    return Date.now() - this.presentationLoadedAt > maxAgeMs;
  }

  refresh(presentation: Presentation): void {
    this.presentation = presentation;
    this.presentationLoadedAt = Date.now();
  }

  addCaption(lineId: string, text: string): void {
    // A line replayed after hold is captioned once.
    if (this.captions.some((c) => c.lineId === lineId)) return;
    this.captions.push({ lineId, text });
    if (this.captions.length > MAX_CAPTIONS) this.captions.shift();
  }

  // --- Raise hand (one asker at a time) ---

  raiseHand(socketId: string): void {
    if (socketId === this.activeAskerId || this.handQueue.includes(socketId)) return;
    this.handQueue.push(socketId);
  }

  lowerHand(socketId: string): void {
    this.handQueue = this.handQueue.filter((id) => id !== socketId);
    if (this.activeAskerId === socketId) this.activeAskerId = undefined;
  }

  /** Gives the turn to the first in line, if the turn is free. Returns the new asker. */
  grantNext(): string | undefined {
    if (this.activeAskerId || this.questionsPaused || this.status !== "live") return undefined;
    this.activeAskerId = this.handQueue.shift();
    return this.activeAskerId;
  }

  /** Gives the turn to a chosen listener (manual control), putting any current asker back first in line. */
  grant(socketId: string): boolean {
    if (!this.listeners.has(socketId)) return false;
    if (this.activeAskerId && this.activeAskerId !== socketId) this.handQueue.unshift(this.activeAskerId);
    this.handQueue = this.handQueue.filter((id) => id !== socketId);
    this.activeAskerId = socketId;
    return true;
  }

  removeListener(socketId: string): void {
    this.listeners.delete(socketId);
    this.lowerHand(socketId);
  }

  end(): void {
    this.status = "ended";
    this.endedAt = Date.now();
    this.queue.close();
    this.handQueue = [];
    this.activeAskerId = undefined;
  }
}
