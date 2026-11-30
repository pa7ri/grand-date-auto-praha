# Grand Date Auto: Praha Stories

A browser mini-game built with React, Three.js (react-three-fiber), and TanStack
Router. It builds to a static SPA (Vite) and deploys to GitHub Pages via
`.github/workflows/deploy-pages.yml`.

## Notes for working in this repo

- Game rules live in `src/game/logic.ts` (no React/three) with tests; `Scene.tsx` only draws state; personal texts in `src/game/config.ts`. Dev hook: `window.__game` exposes live state.
- `src/routeTree.gen.ts` is a committed, static route tree (one route). There's no router codegen plugin in the build.
- Build is a static SPA: entry `index.spa.html` → `src/spa-entry.tsx`. `npm run build` outputs to `dist/`; set `PAGES_BASE=/<repo>/` for the Pages subpath (the CI workflow does this).
