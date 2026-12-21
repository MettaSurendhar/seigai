/**
 * A valid MP3 of silence, built without an encoder: MPEG-1 Layer III frames at
 * 32 kbps, 44.1 kHz mono, whose all-zero bodies decode as silence.
 */
const FRAME_HEADER = [0xff, 0xfb, 0x10, 0xc4];
const FRAME_BYTES = 104; // 144 × 32000 / 44100, no padding
const FRAME_SECONDS = 1152 / 44100;

export function silentMp3(seconds: number): Buffer {
  const frames = Math.max(1, Math.round(seconds / FRAME_SECONDS));
  const out = Buffer.alloc(frames * FRAME_BYTES);
  for (let i = 0; i < frames; i++) out.set(FRAME_HEADER, i * FRAME_BYTES);
  return out;
}

/** Roughly how long the line would take to say: about 15 characters a second. */
export const speakingSeconds = (text: string): number => Math.min(10, Math.max(1, text.length / 15));
