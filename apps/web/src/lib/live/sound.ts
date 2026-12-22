import { useEffect, useRef, useState } from "react";

/** A short two-note chime as a WAV data URL, made in the browser (no file, no API call). */
export function chimeUrl(): string {
  const rate = 22050;
  const seconds = 1.2;
  const n = Math.floor(rate * seconds);
  const data = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); data.setUint32(4, 36 + n * 2, true); text(8, "WAVEfmt ");
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true);
  data.setUint32(24, rate, true); data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true);
  text(36, "data"); data.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const freq = t < 0.5 ? 660 : 880;
    const env = Math.min(1, t * 30) * Math.exp(-3 * (t % 0.6));
    data.setInt16(44 + i * 2, Math.sin(2 * Math.PI * freq * t) * env * 0.5 * 32767, true);
  }
  let binary = "";
  new Uint8Array(data.buffer).forEach((b) => (binary += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(binary)}`;
}

type Capturable = { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream; paused?: boolean };

/**
 * Output level (0–1) of an audio element, so a presenter who cannot hear can still
 * see that sound is going out. Reads a copy of the stream; playback is untouched.
 */
export function useOutputLevel(element: unknown, active: boolean): number {
  const [level, setLevel] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    const el = element as (HTMLMediaElement & Capturable) | undefined;
    if (!el || !active) return;
    let ctx: AudioContext | undefined;
    let analyser: AnalyserNode | undefined;
    const attach = () => {
      if (analyser) return;
      try {
        const stream = el.captureStream?.() ?? el.mozCaptureStream?.();
        if (!stream || stream.getAudioTracks().length === 0) return;
        ctx = new AudioContext();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(analyser);
      } catch {
        analyser = undefined;
      }
    };
    const buf = new Uint8Array(512);
    const tick = () => {
      attach();
      if (analyser) {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128) / 128);
        setLevel(Math.min(1, peak * 1.6));
      } else {
        // No stream access (e.g. Safari): show activity while it plays.
        setLevel(el.paused ? 0 : 0.35 + Math.random() * 0.4);
      }
      raf.current = requestAnimationFrame(tick);
    };
    el.addEventListener("playing", attach);
    raf.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf.current);
      el.removeEventListener("playing", attach);
      void ctx?.close();
    };
  }, [element, active]);
  return active ? level : 0;
}

/** Audio outputs the browser can switch to. Names appear after camera or mic permission. */
export function useOutputDevices(): MediaDeviceInfo[] {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const read = () =>
      navigator.mediaDevices?.enumerateDevices().then(
        (all) => setDevices(all.filter((d) => d.kind === "audiooutput")),
        () => undefined,
      );
    void read();
    navigator.mediaDevices?.addEventListener?.("devicechange", read);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", read);
  }, []);
  return devices;
}
