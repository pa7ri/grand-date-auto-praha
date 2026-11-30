// Standalone Vite config for the static GitHub Pages build ONLY.
// Separate from vite.config.ts (Lovable-managed, Nitro/Cloudflare SSR) — do not merge them.
// Run with: vite build --config vite.pages.config.ts
//
// GitHub Pages serves from https://<user>.github.io/<repo>/, so assets need a base path.
// Override with PAGES_BASE at build time (the CI workflow sets it to the repo name).
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { resolve } from "node:path";

const base = process.env.PAGES_BASE ?? "/";

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  resolve: {
    alias: { "@": resolve(__dirname, "src") },
  },
  build: {
    outDir: "dist-pages",
    rollupOptions: {
      input: resolve(__dirname, "index.spa.html"),
    },
  },
});
