import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig(({ mode }) => {
  // Only PORT is read here, for the dev proxy. Nothing from .env reaches the browser.
  const { PORT } = loadEnv(mode, repoRoot, "PORT");
  const target = `http://127.0.0.1:${PORT || 8787}`;
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": target,
        "/socket.io": { target, ws: true },
      },
    },
  };
});
