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
    // The main chunk is React, zod and Socket.IO (about 215 kB gzipped); pdf.js and presenter pages load on demand.
    build: { chunkSizeWarningLimit: 800 },
    server: {
      port: 5173,
      strictPort: true,
      // LAN=1 npm run dev: reachable from phones on the same Wi-Fi.
      host: process.env.LAN === "1" ? true : undefined,
      proxy: {
        "/api": target,
        "/socket.io": { target, ws: true },
      },
    },
  };
});
