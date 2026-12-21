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
  external: ["express", "socket.io", "zod", "dotenv"],
});
