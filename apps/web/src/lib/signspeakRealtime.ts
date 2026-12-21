import type { RealtimeSecretResponse } from "@signstage/shared";
import { RealtimeError, type RawEvent } from "./realtime/events";
import type { Transport } from "./realtime/transport";

const ICE_GATHER_TIMEOUT_MS = 3000;

const CAMERA_BLOCKED =
  "SignStage needs your camera to read your signing. Allow camera access in your browser's address bar, then try again.";

const MIC_BLOCKED = "Allow microphone access to ask your question, or type it instead.";

async function openMicrophone(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
  } catch (error) {
    const name = (error as DOMException).name;
    if (name === "NotAllowedError") throw new RealtimeError("mic_blocked", MIC_BLOCKED);
    throw new RealtimeError("mic_error", `The microphone could not start (${name}).`);
  }
}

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

const cancelled = () => new RealtimeError("cancelled", "The call was cancelled.");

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
  /** Set by close(); a call that finishes connecting afterwards is hung up at once. */
  private closed = false;

  /**
   * `onStream` receives the camera for the preview, and null when it stops.
   * `kind` "asr" sends the microphone instead (audience questions).
   */
  constructor(
    private readonly onStream?: (stream: MediaStream | null) => void,
    private readonly kind: "slr" | "asr" = "slr",
  ) {}

  async open(secret: RealtimeSecretResponse, emit: (event: RawEvent) => void): Promise<void> {
    this.secret = secret.clientSecret;
    const stream = this.kind === "asr" ? await openMicrophone() : await openCamera();
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      throw cancelled();
    }
    this.stream = stream;
    this.onStream?.(stream);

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
    if (this.kind === "asr") {
      for (const track of this.stream.getAudioTracks()) pc.addTrack(track, this.stream);
      // Unknown whether ASR needs a video section (docs/03 open question 3): send an empty one.
      pc.addTransceiver("video", { direction: "inactive" });
    } else {
      pc.addTransceiver("audio", { direction: "sendonly" });
      for (const track of this.stream.getVideoTracks()) pc.addTrack(track, this.stream);
    }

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
    const answer = await res.text();
    if (this.closed) {
      // Hang up was pressed while the call was being created: end it now, or it keeps billing.
      await this.deleteCall().catch(() => undefined);
      throw cancelled();
    }
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
  }

  send(event: RawEvent): void {
    if (this.channel?.readyState !== "open") {
      throw new RealtimeError("not_ready", "The connection is not ready yet. Try again in a moment.");
    }
    this.channel.send(JSON.stringify(event));
  }

  async close(): Promise<void> {
    this.closed = true;
    try {
      await this.deleteCall();
    } finally {
      this.release();
    }
  }

  closeOnUnload(): void {
    this.closed = true;
    if (this.callUrl) {
      void fetch(this.callUrl, { method: "DELETE", headers: this.authHeader(), keepalive: true }).catch(() => undefined);
    }
    this.release();
  }

  /** Closing the peer connection alone does not end the session: always DELETE. */
  private async deleteCall(): Promise<void> {
    if (!this.callUrl) return;
    const res = await fetch(this.callUrl, { method: "DELETE", headers: this.authHeader() });
    // After the session has ended, the client secret gets 401 and the call 404: already over.
    if (!res.ok && res.status !== 401 && res.status !== 404) throw await errorFrom(res);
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
