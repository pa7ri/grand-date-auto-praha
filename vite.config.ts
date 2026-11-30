// Vite config for the static SPA build (deployed to GitHub Pages).
//
// GitHub Pages serves from https://<user>.github.io/<repo>/, so assets need a base path.
// Override with PAGES_BASE at build time (the CI workflow sets it to the repo name);
// defaults to "/" for local dev and preview.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { resolve } from "node:path";

const base = process.env["PAGES_BASE"] ?? "/";

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), tsconfigPaths()],
  resolve: {
    alias: { "@": resolve(__dirname, "src") },
  },
  build: {
    outDir: "dist",
    rollupOptions: {
      input: resolve(__dirname, "index.spa.html"),
    },
  },
});
