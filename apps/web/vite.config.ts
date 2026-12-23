import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Dev only: the API is the Cloudflare Worker (wrangler dev on :8787, see
  // README local setup). Proxy so the Vite dev server can log in / call /api.
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
  test: {
    include: ["test/**/*.test.{ts,tsx}"],
    css: true,
  },
});
