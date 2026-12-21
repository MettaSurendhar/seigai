import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { onTestFinished } from "vitest";
import { presentationSchema, type Presentation } from "@signstage/shared";
import demo from "../../seed/demo.json";

/** A temp folder that is removed when the current test ends. */
export async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "signstage-test-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

export const samplePresentation = (changes: Partial<Presentation> = {}): Presentation => ({
  ...presentationSchema.parse(demo),
  ...changes,
});
