import { describe, expect, it, vi } from "vitest";
import type { SignSpeakRequest } from "./client";
import { SignSpeakRealtimeSecrets } from "./realtimeSecrets";

describe("mintQuestion", () => {
  it("asks for an ASR session with a hint", async () => {
    const request = vi.fn<SignSpeakRequest>().mockResolvedValue({ client_secret: { value: "s8k_cs_q", expires_at: 1 }, ice_servers: [] });
    const secrets = new SignSpeakRealtimeSecrets(request, {
      SIGN_SPEAK_BASE_URL: "https://ss.test/v1",
      SIGN_SPEAK_LIVE_MODEL: "iris.5.glance",
      SIGN_SPEAK_INTERIM_MODEL: "iris.5.glimpse",
      SIGN_SPEAK_ASR_MODEL: "asr.1",
    });
    const minted = await secrets.mintQuestion("Demo talk. Kafka, Grafana", { room: "ABCD" });
    expect(minted.clientSecret).toBe("s8k_cs_q");
    expect(request.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: { session: { modalities: ["asr"], asr: { model: "asr.1", hint: "Demo talk. Kafka, Grafana" }, metadata: { room: "ABCD" } } },
    });
    expect(request.mock.calls[0]?.[1]?.headers).toBeUndefined();
  });
});
