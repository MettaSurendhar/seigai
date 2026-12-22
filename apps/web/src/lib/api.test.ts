import { afterEach, describe, expect, it, vi } from "vitest";
import { getHealth, listPresentations, passcode } from "./api";

function mockFetch(respond: () => Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(() => respond());
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("api", () => {
  it("sends the device id, and a saved passcode safely encoded", async () => {
    const fetchMock = mockFetch(async () => Response.json([]));
    await expect(listPresentations()).resolves.toEqual([]);
    const first = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(first["x-visitor-id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(first["x-presenter-passcode"]).toBeUndefined();
    passcode.set("✋ hi");
    await listPresentations();
    expect((fetchMock.mock.calls[1]?.[1]?.headers as Record<string, string>)["x-presenter-passcode"]).toBe(encodeURIComponent("✋ hi"));
    passcode.clear();
  });

  it("forgets a saved passcode the server rejects and retries once without it", async () => {
    passcode.set("old");
    let calls = 0;
    mockFetch(async () => (++calls === 1 ? Response.json({ error: { code: "invalid_passcode", message: "Nope" } }, { status: 401 }) : Response.json([])));
    await expect(listPresentations()).resolves.toEqual([]);
    expect(calls).toBe(2);
    expect(passcode.get()).toBeNull();
  });

  it("surfaces the server's error code and message", async () => {
    mockFetch(async () =>
      Response.json({ error: { code: "invalid_passcode", message: "Nope" } }, { status: 401 }),
    );
    await expect(listPresentations()).rejects.toMatchObject({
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
