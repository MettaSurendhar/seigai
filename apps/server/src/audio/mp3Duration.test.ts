import { describe, expect, it } from "vitest";
import { silentMp3 } from "../mock/silentMp3";
import { mp3DurationMs } from "./mp3Duration";

describe("mp3DurationMs", () => {
  it("measures the mock MP3", () => {
    expect(mp3DurationMs(silentMp3(2))).toBeGreaterThan(1950);
    expect(mp3DurationMs(silentMp3(2))).toBeLessThan(2050);
  });

  it("skips an ID3 tag and junk bytes", () => {
    const tag = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 5, 1, 2, 3, 4, 5]);
    const audio = Buffer.concat([tag, Buffer.from([0, 0, 0]), silentMp3(1)]);
    expect(Math.abs(mp3DurationMs(audio) - mp3DurationMs(silentMp3(1)))).toBeLessThan(5);
  });

  it("estimates when there is no frame", () => {
    expect(mp3DurationMs(Buffer.alloc(16000))).toBe(1000);
  });
});
