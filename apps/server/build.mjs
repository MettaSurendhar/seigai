import { build } from "esbuild";

// Bundles our own code (including @signstage/shared); npm packages stay in node_modules.
await build({
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.js",
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  sourcemap: true,
  // npm packages load from node_modules; the word list JSON is bundled in.
  external: ["express", "socket.io", "zod", "dotenv", "diff", "@anthropic-ai/sdk"],
});
