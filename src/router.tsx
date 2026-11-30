import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    // On GitHub Pages the app is served from /<repo>/ (Vite's BASE_URL); tell the
    // router so it matches paths under that prefix instead of 404-ing on first load.
    // BASE_URL is "/<repo>/" in the Pages build and "/" locally. Strip the trailing
    // slash since the router wants a basepath without one.
    basepath: import.meta.env.BASE_URL.replace(/\/$/, "") || "/",
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
