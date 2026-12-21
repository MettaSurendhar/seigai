import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { JsonStore } from "./jsonStore";
import { seedDemo } from "./seed";
import { samplePresentation, tempDir } from "./testing";

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("seedDemo", () => {
  it("adds the demo talk to an empty store", async () => {
    const store = new JsonStore(await tempDir());
    await seedDemo(store);
    expect((await store.get("demo-talk"))?.title).toBe("Demo talk");
  });

  it("keeps edits made to the demo", async () => {
    const store = new JsonStore(await tempDir());
    await store.save(samplePresentation({ title: "My edit" }));
    await seedDemo(store);
    expect((await store.get("demo-talk"))?.title).toBe("My edit");
  });

  it("does not overwrite a corrupt demo file", async () => {
    const dir = await tempDir();
    const file = path.join(dir, "demo-talk.json");
    await writeFile(file, "{ nope");
    await seedDemo(new JsonStore(dir));
    expect(await readFile(file, "utf8")).toBe("{ nope");
  });
});
