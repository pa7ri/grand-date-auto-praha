// Standalone client entry for the static GitHub Pages build.
// This bypasses TanStack Start's SSR/Nitro server (which can't run on Pages) and
// mounts the same router purely in the browser. It does NOT affect the Lovable /
// Cloudflare build, which keeps using vite.config.ts + src/server.ts.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";

import { getRouter } from "./router";
import "./styles.css";

const router = getRouter();

const el = document.getElementById("root");
if (el) {
  createRoot(el).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}
