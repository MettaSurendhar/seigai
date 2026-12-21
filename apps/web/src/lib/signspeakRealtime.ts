import type { RealtimeSecretResponse } from "@signstage/shared";
import { RealtimeError, type RawEvent } from "./realtime/events";
import type { Transport } from "./realtime/transport";

const ICE_GATHER_TIMEOUT_MS = 3000;

const CAMERA_BLOCKED =
  "SignStage needs your camera to read your signing. Allow camera access in your browser's address bar, then try again.";

async function openCamera(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720 },
      audio: false,
    });
  } catch (error) {
    const name = (error as DOMException).name;
    if (name === "NotAllowedError") throw new RealtimeError("camera_blocked", CAMERA_BLOCKED);
    if (name === "NotFoundError") throw new RealtimeError("camera_missing", "No camera was found.");
    if (name === "NotReadableError") {
      throw new RealtimeError("camera_busy", "Another app is using the camera. Close it, then try again.");
    }
    throw new RealtimeError("camera_error", `The camera could not start (${name}).`);
  }
}

/** Waits for ICE gathering so the offer holds every candidate (no trickle needed). */
function gatherIce(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", check);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === "complete") done();
    };
    const timer = setTimeout(done, ICE_GATHER_TIMEOUT_MS);
    pc.addEventListener("icegatheringstatechange", check);
  });
}

async function errorFrom(res: Response): Promise<RealtimeError> {
  const body = (await res.json().catch(() => undefined)) as
    | { error?: { code?: string; message?: string } }
    | undefined;
  return new RealtimeError(
    body?.error?.code ?? `http_${res.status}`,
    `Sign-Speak: ${body?.error?.message ?? `the call could not start (HTTP ${res.status}).`}`,
  );
}

/** Real Sign-Speak call over WebRTC: camera → IRIS, events on "sign-speak-events". */
export class SignSpeakWebRtc implements Transport {
  private pc?: RTCPeerConnection;
  private channel?: RTCDataChannel;
  private stream?: MediaStream;
  private callUrl?: string;
  private secret?: string;

  /** `onStream` receives the camera for the preview, and null when it stops. */
  constructor(private readonly onStream?: (stream: MediaStream | null) => void) {}

  async open(secret: RealtimeSecretResponse, emit: (event: RawEvent) => void): Promise<void> {
    this.secret = secret.clientSecret;
    this.stream = await openCamera();
    this.onStream?.(this.stream);

    const pc = new RTCPeerConnection({ iceServers: secret.iceServers });
    this.pc = pc;
    const channel = pc.createDataChannel("sign-speak-events");
    this.channel = channel;
    channel.onmessage = (message) => {
      let event: RawEvent;
      try {
        event = JSON.parse(String(message.data)) as RawEvent;
      } catch {
        return;
      }
      // Fallback for hanging up if the Location header is not readable (CORS).
      const callId = (event.session as { id?: unknown } | undefined)?.id;
      if (!this.callUrl && typeof callId === "string") this.callUrl = `${secret.callsUrl}/${callId}`;
      emit(event);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        emit({ type: "error", fatal: true, error: { code: "connection_failed", message: "The connection to Sign-Speak dropped." } });
      }
    };

    // Sign-Speak reads audio from the first media section and video from the second.
    pc.addTransceiver("audio", { direction: "sendonly" });
    for (const track of this.stream.getVideoTracks()) pc.addTrack(track, this.stream);

    await pc.setLocalDescription(await pc.createOffer());
    await gatherIce(pc);

    let res: Response;
    try {
      res = await fetch(secret.callsUrl, {
        method: "POST",
        headers: { Authorization: `Bearer ${secret.clientSecret}`, "Content-Type": "application/sdp" },
        body: pc.localDescription?.sdp,
      });
    } catch {
      throw new RealtimeError("network_error", "Could not reach Sign-Speak.");
    }
    if (!res.ok) throw await errorFrom(res);
    const location = res.headers.get("Location");
    if (location) this.callUrl = new URL(location, secret.callsUrl).toString();
    await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });
  }

  send(event: RawEvent): void {
    if (this.channel?.readyState !== "open") {
      throw new RealtimeError("not_ready", "The connection is not ready yet. Try again in a moment.");
    }
    this.channel.send(JSON.stringify(event));
  }

  async close(): Promise<void> {
    try {
      // Closing the peer connection alone does not end the session: always DELETE.
      if (this.callUrl) {
        const res = await fetch(this.callUrl, { method: "DELETE", headers: this.authHeader() });
        if (!res.ok && res.status !== 404) throw await errorFrom(res);
      }
    } finally {
      this.release();
    }
  }

  closeOnUnload(): void {
    if (this.callUrl) {
      void fetch(this.callUrl, { method: "DELETE", headers: this.authHeader(), keepalive: true }).catch(() => undefined);
    }
    this.release();
  }

  private authHeader() {
    return { Authorization: `Bearer ${this.secret ?? ""}` };
  }

  private release(): void {
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.channel?.close();
    this.pc?.close();
    this.onStream?.(null);
  }
}
