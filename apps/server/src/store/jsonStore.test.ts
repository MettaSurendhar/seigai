import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { JsonStore } from "./jsonStore";
import { samplePresentation, tempDir } from "./testing";

describe("JsonStore", () => {
  it("saves and reads back, creating the folder", async () => {
    const store = new JsonStore(path.join(await tempDir(), "nested"));
    expect(await store.list()).toEqual([]);
    const talk = samplePresentation({ id: "talk-1" });
    await store.save(talk);
    expect(await store.get("talk-1")).toEqual(talk);
    expect(await store.list()).toEqual([talk]);
    expect(await store.get("missing")).toBeUndefined();
  });

  it("keeps the last of many concurrent saves and leaves no temp files", async () => {
    const dir = await tempDir();
    const store = new JsonStore(dir);
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.save(samplePresentation({ id: "talk", title: `Title ${i}` })),
      ),
    );
    expect((await store.get("talk"))?.title).toBe("Title 19");
    expect(await readdir(dir)).toEqual(["talk.json"]);
  });

  it("skips a corrupt file in the list but still returns the rest", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const dir = await tempDir();
    const store = new JsonStore(dir);
    await store.save(samplePresentation({ id: "good" }));
    await writeFile(path.join(dir, "bad.json"), "{ nope");
    expect((await store.list()).map((p) => p.id)).toEqual(["good"]);
    await expect(store.get("bad")).rejects.toThrow();
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it("rejects ids that leave the folder", async () => {
    const store = new JsonStore(await tempDir());
    await expect(store.get("../secret")).rejects.toThrow();
    await expect(store.save(samplePresentation({ id: "../secret" }))).rejects.toThrow();
  });
});
