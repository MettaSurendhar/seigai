const BITRATES = {
  v1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  v2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const SAMPLE_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/** Skips an ID3v2 tag at the start, if any. */
function audioStart(buf: Buffer): number {
  if (buf.length >= 10 && buf.toString("latin1", 0, 3) === "ID3") {
    const size = ((buf[6]! & 0x7f) << 21) | ((buf[7]! & 0x7f) << 14) | ((buf[8]! & 0x7f) << 7) | (buf[9]! & 0x7f);
    return 10 + size;
  }
  return 0;
}

/**
 * Length of an MP3 (Layer III) in milliseconds, found by walking its frames.
 * Works for constant and variable bit rates. Falls back to 128 kbps if no frame is found.
 */
export function mp3DurationMs(buf: Buffer): number {
  let offset = audioStart(buf);
  let seconds = 0;
  let frames = 0;
  while (offset + 4 <= buf.length) {
    const b1 = buf[offset + 1]!;
    if (buf[offset] !== 0xff || (b1 & 0xe0) !== 0xe0) {
      offset++;
      continue;
    }
    const version = (b1 >> 3) & 0x3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const layer = (b1 >> 1) & 0x3; // 1 = Layer III
    const b2 = buf[offset + 2]!;
    const bitrate = (version === 3 ? BITRATES.v1 : BITRATES.v2)[(b2 >> 4) & 0xf];
    const sampleRate = SAMPLE_RATES[version]?.[(b2 >> 2) & 0x3];
    if (version === 1 || layer !== 1 || !bitrate || !sampleRate) {
      offset++;
      continue;
    }
    const padding = (b2 >> 1) & 0x1;
    const samples = version === 3 ? 1152 : 576;
    const length = Math.floor(((samples / 8) * bitrate * 1000) / sampleRate) + padding;
    seconds += samples / sampleRate;
    frames++;
    offset += length;
  }
  if (frames === 0) return Math.round((buf.length * 8) / 128);
  return Math.round(seconds * 1000);
}
