import { describe, expect, it, vi } from "vitest";
import { AudioPlayer, type PlayerState } from "./audioPlayer";

class FakeAudio {
  src = "";
  volume = 1;
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  played: string[] = [];
  rates: number[] = [];
  refuse = false;
  play = vi.fn(async () => {
    if (this.refuse) throw new Error("NotAllowedError");
    this.played.push(this.src);
    this.rates.push(this.playbackRate);
  });
  pause = vi.fn();
  end() {
    this.onended?.();
  }
}

const setup = () => {
  const audio = new FakeAudio();
  const states: PlayerState[] = [];
  const player = new AudioPlayer((s) => states.push(s), audio as unknown as HTMLAudioElement);
  return { audio, player, states };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("AudioPlayer", () => {
  it("plays lines one at a time, in order", async () => {
    const { audio, player, states } = setup();
    player.enqueue("a", "/a.mp3");
    player.enqueue("b", "/b.mp3");
    await tick();
    expect(audio.played).toEqual(["/a.mp3"]);
    expect(states.at(-1)).toMatchObject({ playingLineId: "a", backlog: 1 });
    audio.end();
    await tick();
    expect(audio.played).toEqual(["/a.mp3", "/b.mp3"]);
    audio.end();
    await tick();
    expect(states.at(-1)).toMatchObject({ playingLineId: undefined, backlog: 0 });
  });

  it("stop silences and clears the queue", async () => {
    const { audio, player, states } = setup();
    player.enqueue("a", "/a.mp3");
    player.enqueue("b", "/b.mp3");
    await tick();
    player.stop();
    expect(audio.pause).toHaveBeenCalled();
    audio.end();
    await tick();
    expect(audio.played).toEqual(["/a.mp3"]);
    expect(states.at(-1)).toMatchObject({ playingLineId: undefined, backlog: 0 });
  });

  it("speeds up 10% when more than 3 lines wait, never above 1.3", async () => {
    const { audio, player } = setup();
    player.rate = 1.25;
    player.enqueue("a", "/a");
    for (const id of ["b", "c", "d", "e", "f"]) player.enqueue(id, `/${id}`);
    await tick();
    audio.end();
    await tick();
    expect(audio.rates).toEqual([1.25, 1.3]);
  });

  it("reports blocked audio and skips ahead instead of stalling", async () => {
    const { audio, player, states } = setup();
    audio.refuse = true;
    player.enqueue("a", "/a");
    player.enqueue("b", "/b");
    await tick();
    expect(states.at(-1)).toMatchObject({ blocked: true, backlog: 0 });
    audio.refuse = false;
    expect(await player.unlock()).toBe(true);
    expect(states.at(-1)?.blocked).toBe(false);
  });
});
