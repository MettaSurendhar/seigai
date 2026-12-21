// Runs Vitest from an upper-case drive path. On Windows, a terminal opened at
// "d:\..." instead of "D:\..." makes Vitest load itself twice and every suite
// fails with "Vitest failed to find the runner".
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const upperDrive = (p) => p.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const cwd = upperDrive(process.cwd());
const pkg = createRequire(path.join(cwd, "package.json")).resolve("vitest/package.json");
const bin = upperDrive(path.join(path.dirname(pkg), "vitest.mjs"));

const result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(result.status ?? 1);
