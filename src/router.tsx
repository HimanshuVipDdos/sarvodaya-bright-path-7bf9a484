import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 3,
        gcTime: 1000 * 60 * 15,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 30_000,
    // Start loading a route's code + data the moment the user's cursor/finger
    // is on the link (hover on desktop, touchstart on mobile) instead of
    // waiting for the click. By the time they actually tap, the page is
    // usually already fetched — clicks feel instant instead of triggering a
    // visible load. Pure perceived-speed change, no behavior difference.
    defaultPreload: "intent",
    defaultPreloadDelay: 25,
    defaultPendingMs: 50,
    defaultPendingMinMs: 0,
  });

  return router;
};
