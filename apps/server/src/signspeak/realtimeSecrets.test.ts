import { describe, expect, it, vi } from "vitest";
import { SignSpeakError, type SignSpeakRequest } from "./client";
import { buildSecretRequest, isPreviewRejection, SignSpeakRealtimeSecrets } from "./realtimeSecrets";

const config = {
  SIGN_SPEAK_LIVE_MODEL: "iris.5.glance",
  SIGN_SPEAK_INTERIM_MODEL: "iris.5.glimpse",
  SIGN_SPEAK_BASE_URL: "https://api.sign-speak.com/v1",
  SIGN_SPEAK_ASR_MODEL: "asr.1",
};
const ok = { client_secret: { value: "s8k_cs_abc", expires_at: 100 }, ice_servers: [] };
const reject = (code: string, param?: string) => new SignSpeakError(400, code, "No", param);

describe("buildSecretRequest", () => {
  it("mode A asks for continuous recognition and sign activity detection", () => {
    const { body, headers } = buildSecretRequest("A", config, { room: "dev" });
    expect(headers).toEqual({ "Sign-Speak-Beta": "slr-continuous, sign-activity-detection" });
    expect(body).toEqual({
      expires_after_seconds: 60,
      session: {
        modalities: ["slr"],
        metadata: { room: "dev" },
        slr: {
          model: "iris.5.glance",
          interim: { model: "iris.5.glimpse", rate_hz: 2 },
          fps: 15,
          continuous: true,
          eagerness: "balanced",
          sign_activity_detection: { enabled: true, autotrigger: true },
        },
      },
    });
  });

  it("mode B drops continuous recognition", () => {
    const { body, headers } = buildSecretRequest("B", config, {});
    expect(headers).toEqual({ "Sign-Speak-Beta": "sign-activity-detection" });
    expect(body.session.slr).not.toHaveProperty("continuous");
    expect(body.session.slr).not.toHaveProperty("eagerness");
  });

  it("mode C uses no preview feature", () => {
    const { body, headers } = buildSecretRequest("C", config, {});
    expect(headers).toEqual({});
    expect(Object.keys(body.session.slr)).toEqual(["model", "interim", "fps"]);
  });
});

describe("isPreviewRejection", () => {
  it.each([
    [reject("beta_required"), true],
    [reject("unknown_beta"), true],
    [reject("invalid_parameter", "session.slr.continuous"), true],
    [reject("invalid_parameter", "expires_after_seconds"), false],
    [reject("invalid_api_key"), false],
    [new Error("boom"), false],
  ])("%#", (error, expected) => {
    expect(isPreviewRejection(error)).toBe(expected);
  });
});

describe("SignSpeakRealtimeSecrets", () => {
  it("falls back A → B → C when previews are refused, recording each refusal", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const request = vi
      .fn<SignSpeakRequest>()
      .mockRejectedValueOnce(reject("beta_required"))
      .mockRejectedValueOnce(reject("unknown_beta"))
      .mockResolvedValueOnce(ok);
    const minted = await new SignSpeakRealtimeSecrets(request, config).mintPresenter("A", {});
    expect(minted).toMatchObject({
      clientSecret: "s8k_cs_abc",
      mode: "C",
      callsUrl: "https://api.sign-speak.com/v1/realtime/calls",
      attempts: [
        { mode: "A", code: "beta_required" },
        { mode: "B", code: "unknown_beta" },
      ],
    });
    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.calls[2]?.[1]?.headers).toEqual({});
  });

  it("stops at the first error that is not about previews", async () => {
    const request = vi.fn<SignSpeakRequest>().mockRejectedValue(reject("invalid_api_key"));
    const secrets = new SignSpeakRealtimeSecrets(request, config);
    await expect(secrets.mintPresenter("A", {})).rejects.toMatchObject({ code: "invalid_api_key" });
    expect(request).toHaveBeenCalledOnce();
  });

  it("gives up after mode C", async () => {
    const request = vi.fn<SignSpeakRequest>().mockRejectedValue(reject("beta_required"));
    const secrets = new SignSpeakRealtimeSecrets(request, config);
    await expect(secrets.mintPresenter("C", {})).rejects.toMatchObject({ code: "beta_required" });
    expect(request).toHaveBeenCalledOnce();
  });

  it("rejects a response without a client secret", async () => {
    const request = vi.fn<SignSpeakRequest>().mockResolvedValue({ client_secret: { value: "s8k_sk_x", expires_at: 1 } });
    await expect(new SignSpeakRealtimeSecrets(request, config).mintPresenter("C", {})).rejects.toThrow();
  });
});
