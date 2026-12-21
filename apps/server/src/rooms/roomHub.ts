import type { Presentation } from "@signstage/shared";
import type { VoiceQueueDeps } from "../pipeline/voiceQueue";
import { Room } from "./room";
import { newRoomCode } from "./roomCode";

const ENDED_KEEP_MS = 10 * 60_000;
const PRESENTER_GONE_MS = 30 * 60_000;

/** All live rooms, by code. In memory: rooms do not survive a restart. */
export class RoomHub {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly random: () => number = Math.random) {}

  create(presentation: Presentation, deps: (code: string) => VoiceQueueDeps, sendDelayMs: number): Room {
    this.sweep();
    const code = newRoomCode((c) => this.rooms.has(c), this.random);
    const room = new Room(code, presentation, deps(code), sendDelayMs);
    this.rooms.set(code, room);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  get size(): number {
    return this.rooms.size;
  }

  /** Forgets ended rooms after a while, and rooms whose presenter never came back. */
  sweep(now = Date.now()): void {
    for (const [code, room] of this.rooms) {
      const ended = room.endedAt !== undefined && now - room.endedAt > ENDED_KEEP_MS;
      const abandoned = room.presenterLeftAt !== undefined && now - room.presenterLeftAt > PRESENTER_GONE_MS;
      if (ended || abandoned) {
        room.end();
        this.rooms.delete(code);
      }
    }
  }
}
