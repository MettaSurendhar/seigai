import { afterEach, describe, expect, it, vi } from "vitest";
import { getHealth, listPresentations } from "./api";

function mockFetch(respond: () => Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(() => respond());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("sends the passcode header, safely encoded", async () => {
    const fetchMock = mockFetch(async () => Response.json([]));
    await expect(listPresentations("✋ hi")).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({
      "x-presenter-passcode": encodeURIComponent("✋ hi"),
    });
  });

  it("surfaces the server's error code and message", async () => {
    mockFetch(async () =>
      Response.json({ error: { code: "invalid_passcode", message: "Nope" } }, { status: 401 }),
    );
    await expect(listPresentations("x")).rejects.toMatchObject({
      code: "invalid_passcode",
      message: "Nope",
    });
  });

  it("explains network failures and non-JSON errors", async () => {
    mockFetch(async () => Promise.reject(new TypeError("fetch failed")));
    await expect(getHealth()).rejects.toMatchObject({ code: "network" });
    mockFetch(async () => new Response("<html>", { status: 502 }));
    await expect(getHealth()).rejects.toMatchObject({ code: "http_502" });
  });
});
