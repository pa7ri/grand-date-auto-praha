// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";

// Dev-only: lets the in-game Map Editor (press M) persist edits to src/game/map.json
// by POSTing JSON to /__savemap. Only active in the dev server; no effect on the build.
function mapSavePlugin(): Plugin {
  return {
    name: "grand-date-map-save",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__savemap", (req, res) => {
        if (req.method !== "POST") { res.statusCode = 405; res.end(); return; }
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", () => {
          try {
            JSON.parse(body); // validate
            writeFileSync(resolve(process.cwd(), "src/game/map.json"), body);
            res.statusCode = 200; res.end('{"ok":true}');
          } catch {
            res.statusCode = 400; res.end('{"ok":false}');
          }
        });
      });
    },
  };
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: { plugins: [mapSavePlugin()] },
});
