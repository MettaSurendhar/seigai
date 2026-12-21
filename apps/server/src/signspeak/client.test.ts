import { describe, expect, it, vi } from "vitest";
import { createSignSpeakClient } from "./client";

const config = { SIGN_SPEAK_BASE_URL: "https://ss.test/v1", SIGN_SPEAK_API_KEY: "s8k_sk_test" };

describe("createSignSpeakClient", () => {
  it("sends the key as a bearer token and JSON bodies", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: 1 }));
    const request = createSignSpeakClient(config, fetchMock);
    await expect(request("/x", { method: "POST", body: { a: 1 } })).resolves.toEqual({ ok: 1 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://ss.test/v1/x");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer s8k_sk_test",
      "Content-Type": "application/json",
    });
    expect(init?.body).toBe('{"a":1}');
  });

  it("turns Sign-Speak error bodies into SignSpeakError", async () => {
    const body = {
      error: { type: "permission_error", code: "beta_required", message: "Needs beta", param: null },
      request_id: "req_1",
    };
    const request = createSignSpeakClient(config, async () => Response.json(body, { status: 403 }));
    await expect(request("/x")).rejects.toMatchObject({
      status: 403,
      code: "beta_required",
      message: "Needs beta",
      param: undefined,
      requestId: "req_1",
    });
  });

  it("reports network failures and non-JSON errors", async () => {
    const down = createSignSpeakClient(config, async () => Promise.reject(new TypeError("x")));
    await expect(down("/x")).rejects.toMatchObject({ code: "network_error" });
    const html = createSignSpeakClient(config, async () => new Response("<h1>", { status: 503 }));
    await expect(html("/x")).rejects.toMatchObject({ code: "http_503", status: 503 });
  });
});
