import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RealtimeSecretResponse } from "@signstage/shared";
import { SignSpeakWebRtc } from "./signspeakRealtime";

const secret = {
  clientSecret: "s8k_cs_test",
  iceServers: [],
  callsUrl: "https://ss.test/v1/realtime/calls",
} as unknown as RealtimeSecretResponse;

const track = () => ({ stop: vi.fn() });

class FakePeerConnection {
  iceGatheringState = "complete";
  connectionState = "new";
  localDescription = { sdp: "v=0 offer" };
  onconnectionstatechange: (() => void) | null = null;
  createDataChannel = () => ({ readyState: "open", send: vi.fn(), close: vi.fn(), onmessage: null });
  addTransceiver = vi.fn();
  addTrack = vi.fn();
  createOffer = async () => ({ type: "offer", sdp: "v=0 offer" });
  setLocalDescription = vi.fn(async () => undefined);
  setRemoteDescription = vi.fn(async () => undefined);
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  close = vi.fn();
}

let tracks: ReturnType<typeof track>[];
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  tracks = [track()];
  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => tracks, getVideoTracks: () => tracks }) },
  });
  vi.stubGlobal("RTCPeerConnection", FakePeerConnection);
  fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const created = () =>
  new Response("v=0 answer", { status: 201, headers: { Location: "/v1/realtime/calls/call_1" } });

describe("SignSpeakWebRtc", () => {
  it("posts the offer with the client secret and hangs up with DELETE", async () => {
    fetchMock.mockResolvedValueOnce(created()).mockResolvedValueOnce(Response.json({ deleted: true }));
    const rtc = new SignSpeakWebRtc();
    await rtc.open(secret, () => undefined);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { Authorization: "Bearer s8k_cs_test", "Content-Type": "application/sdp" },
      body: "v=0 offer",
    });
    await rtc.close();
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://ss.test/v1/realtime/calls/call_1");
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("DELETE");
    expect(tracks[0]?.stop).toHaveBeenCalled();
  });

  it("ends a call that finishes connecting after hang-up was pressed", async () => {
    let finishPost: (r: Response) => void = () => undefined;
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => (finishPost = resolve)))
      .mockResolvedValueOnce(Response.json({ deleted: true }));
    const rtc = new SignSpeakWebRtc();
    const opening = rtc.open(secret, () => undefined);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await rtc.close();
    finishPost(created());
    await expect(opening).rejects.toMatchObject({ code: "cancelled" });
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("DELETE");
  });

  it("treats 401 and 404 on hang-up as already ended", async () => {
    fetchMock
      .mockResolvedValueOnce(created())
      .mockResolvedValueOnce(Response.json({ error: { code: "invalid_api_key", message: "x" } }, { status: 401 }));
    const rtc = new SignSpeakWebRtc();
    await rtc.open(secret, () => undefined);
    await expect(rtc.close()).resolves.toBeUndefined();
  });

  it("shows Sign-Speak's error when the call is refused", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { code: "quota_exceeded", message: "No minutes left" } }, { status: 429 }),
    );
    await expect(new SignSpeakWebRtc().open(secret, () => undefined)).rejects.toMatchObject({
      code: "quota_exceeded",
      message: "Sign-Speak: No minutes left",
    });
  });
});
