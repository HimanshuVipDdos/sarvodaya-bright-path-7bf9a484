import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { MaintenanceGate } from "@/components/maintenance-gate";
import { ExamGoalModal } from "@/components/exam-goal-modal";
import { NewYearPopup } from "@/components/new-year-popup";
import { useEffect, type ReactNode } from "react";
import { motion, MotionConfig } from "framer-motion";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { FloatingActions } from "@/components/floating-actions";
import { AppLayout } from "@/components/layout/app-layout";
import { SITE } from "@/lib/site";
import { supabase } from "@/integrations/supabase/client";
import { GuestTestSync } from "@/components/guest-test-sync";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="glass-strong max-w-md rounded-3xl p-8 text-center">
        <h1 className="text-gradient text-7xl font-bold">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-glow px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-elegant"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}

function PendingComponent() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="flex flex-col items-center gap-3">
        <span className="relative flex h-10 w-10 items-center justify-center">
          <span className="absolute h-10 w-10 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
        </span>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    </div>
  );
}

// Global handler for Vite dynamic chunk preload errors (e.g. after a new deployment)
if (typeof window !== "undefined") {
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    const reloadKey = "app_preload_chunk_reload";
    const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
    if (Date.now() - lastReload > 12000) {
      sessionStorage.setItem(reloadKey, String(Date.now()));
      window.location.reload();
    }
  });
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const errMessage = error instanceof Error ? error.message : String(error ?? "");
  const router = useRouter();
  const isChunkError =
    errMessage.includes("dynamically imported module") ||
    errMessage.includes("Failed to fetch") ||
    errMessage.includes("Loading chunk") ||
    errMessage.includes("reading 'component'") ||
    errMessage.includes("Cannot read properties of undefined") ||
    errMessage.includes("error loading dynamically imported module");

  useEffect(() => {
    if (isChunkError && typeof window !== "undefined") {
      const reloadKey = "app_root_chunk_reload";
      const lastReload = Number(sessionStorage.getItem(reloadKey) || 0);
      if (Date.now() - lastReload > 12000) {
        sessionStorage.setItem(reloadKey, String(Date.now()));
        window.location.reload();
      }
    }
  }, [isChunkError]);

  if (isChunkError) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3">
          <span className="relative flex h-10 w-10 items-center justify-center">
            <span className="absolute h-10 w-10 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
          </span>
          <p className="text-sm font-semibold text-muted-foreground">Updating application...</p>
        </div>
      </div>
    );
  }

  const handleRetry = () => {
    router.invalidate();
    reset();
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="glass-strong max-w-md rounded-3xl p-8 text-center">
        <h1 className="text-xl font-semibold">This page didn't load</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {errMessage || "Something went wrong. Try again or head back home."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={handleRetry}
            className="rounded-full bg-gradient-to-br from-primary to-primary-glow px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-elegant"
          >
            Try again
          </button>
          <a href="/" className="rounded-full border border-border bg-background px-5 py-2.5 text-sm font-medium">Go home</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: `${SITE.name} — ${SITE.tagline}` },
      { name: "description", content: `${SITE.name}, Kasganj — founded by ${SITE.owner} & ${SITE.coFounder}, architected by ${SITE.techLead}. Premium coaching & NTA-grade CBT mock tests for UP Police, SSC, Railway, Teaching & JEE.` },
      { name: "keywords", content: `${SITE.name}, Himanshu Rajput, Who is Himanshu Rajput, Extreme OG, Himanshu Rajput Kasganj, Himanshu Rajput ${SITE.name}, ${SITE.owner}, ${SITE.coFounder}, Kasganj Coaching, UP Police, SSC, CBT Mock Test` },
      { name: "author", content: `${SITE.techLead} (Extreme OG), ${SITE.owner}` },
      { name: "creator", content: SITE.techLead },
      { property: "og:title", content: `${SITE.name} — ${SITE.tagline}` },
      { property: "og:description", content: `Founded by ${SITE.owner} & ${SITE.coFounder}, engineered from scratch by ${SITE.techLead} (Extreme OG, 17, JEE Aspirant from Kasganj, UP).` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: `${SITE.name} — Engineered by ${SITE.techLead} (Extreme OG)` },
      { name: "twitter:description", content: `Premium coaching & NTA-grade CBT ecosystem by ${SITE.name}, architected and engineered from scratch by ${SITE.techLead} from Kasganj, UP.` },
      { name: "theme-color", content: "#3a8dff" },
      { property: "og:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/e519472a-00f3-403f-bceb-d819e96c2131/id-preview-53c1e017--9367c90c-3e5a-47b2-849c-c261ad2ba9c8.lovable.app-1782544105127.png" },
      { name: "twitter:image", content: "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/e519472a-00f3-403f-bceb-d819e96c2131/id-preview-53c1e017--9367c90c-3e5a-47b2-849c-c261ad2ba9c8.lovable.app-1782544105127.png" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "EducationalOrganization",
              name: SITE.name,
              url: "https://sarvodayadhyeta.online",
              description: SITE.tagline,
              email: SITE.email,
              telephone: `+${SITE.phoneDigits}`,
              areaServed: "IN",
              sameAs: ["https://www.linkedin.com/in/himanshu-dev"],
              contactPoint: {
                "@type": "ContactPoint",
                telephone: `+${SITE.supportPhoneDigits}`,
                contactType: "customer support",
                areaServed: "IN",
                availableLanguage: ["English", "Hindi"],
              },
              address: {
                "@type": "PostalAddress",
                addressLocality: "Kasganj",
                addressRegion: "Uttar Pradesh",
                addressCountry: "IN",
              },
              founder: [
                { "@type": "Person", name: SITE.owner },
                { "@type": "Person", name: SITE.coFounder },
              ],
            },
            {
              "@type": "Person",
              name: SITE.techLead,
              alternateName: ["Extreme OG"],
              url: "https://sarvodayadhyeta.online/himanshu-rajput",
              sameAs: ["https://www.linkedin.com/in/himanshu-dev"],
              homeLocation: { "@type": "Place", name: "Kasganj, Uttar Pradesh, India" },
              jobTitle: "Platform Architect & Lead Full-Stack Engineer",
              description: `Himanshu Rajput (Extreme OG) is a 17-year-old Full-Stack Developer, JEE Aspirant, and former esports player from Kasganj, UP who built ${SITE.name} completely from scratch.`,
              worksFor: { "@type": "EducationalOrganization", name: SITE.name },
            },
          ],
        }),
      },
    ],
    links: [
      { rel: "canonical", href: "https://sarvodayadhyeta.online" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800;900&family=Work+Sans:wght@400;500;600;700&display=swap" },
      { rel: "icon", type: "image/x-icon", href: "/favicon.ico" },
      { rel: "manifest", href: "/manifest.json" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
  pendingComponent: PendingComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        {/* Pure-CSS boot spinner: paints the instant HTML arrives, before any
            JS has downloaded or run. Removed once React mounts (see the
            'app-ready' class added in RootComponent's useEffect below).
            This is what prevents a blank white screen on slow connections. */}
        <style>{`
          html:not(.app-ready) body::after {
            content: "";
            position: fixed;
            top: 50%;
            left: 50%;
            z-index: 10000;
            width: 40px;
            height: 40px;
            margin: -20px 0 0 -20px;
            border-radius: 9999px;
            border: 3px solid rgba(58, 141, 255, 0.2);
            border-top-color: #3a8dff;
            animation: boot-spin 0.8s linear infinite;
          }
          @keyframes boot-spin {
            to { transform: rotate(360deg); }
          }
        `}</style>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.addEventListener('vite:preloadError', function(e) {
                if (e) e.preventDefault();
                window.location.reload();
              });
              window.addEventListener('error', function(e) {
                var msg = (e && (e.message || (e.error && e.error.message))) || '';
                if (
                  msg.indexOf('dynamically imported module') !== -1 ||
                  msg.indexOf('Importing a module script failed') !== -1 ||
                  msg.indexOf('Loading chunk') !== -1
                ) {
                  var key = '__chunk_reload_' + window.location.pathname;
                  if (!sessionStorage.getItem(key)) {
                    sessionStorage.setItem(key, '1');
                    window.location.reload();
                  }
                }
              });
            `,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // The actual test-taking screen (/cbt/$testId) is a full-screen exam UI
  // with its own header/timer — it must NOT be wrapped in the normal site
  // header/footer, or the site logo/branding bleeds through on top of the
  // question text. Sub-routes like /cbt/$testId/result stay normal.
  const isTakingTest = /^\/cbt\/[^/]+\/?$/.test(pathname);

  // Remove the pure-CSS boot spinner (defined in RootShell) the instant
  // React has actually mounted and can take over rendering. Runs on every
  // route's first paint, not just first load, since this component is
  // shared — but adding the class again is a no-op if already present.
  useEffect(() => {
    document.documentElement.classList.add("app-ready");
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        router.invalidate();
        if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  // Register the service worker so the app shell (header/footer/layout) is
  // cached and shows instantly even on slow or no internet, while live data
  // still refreshes in the background whenever a connection is available.
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Fix: Radix Dialog/AlertDialog can occasionally leave document.body stuck
  // with `pointer-events: none` after closing (known Radix + React 19 issue),
  // which makes the entire page unclickable. This watches for that stuck
  // state and clears it automatically whenever no dialog is actually open.
  useEffect(() => {
    const clearStuckPointerEvents = () => {
      const hasOpenDialog = document.querySelector('[role="dialog"][data-state="open"]');
      if (!hasOpenDialog && document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "";
      }
    };

    const observer = new MutationObserver(clearStuckPointerEvents);
    observer.observe(document.body, { attributes: true, attributeFilter: ["style"] });

    // Also do a periodic safety check in case the mutation is missed.
    // Safety-net poll — the MutationObserver above catches this instantly in
    // practice, so this only exists for the rare missed-mutation edge case.
    // 2.5s instead of 500ms cuts the background CPU wake-ups for this timer
    // by 5x for the entire lifetime of every session, with no user-visible
    // difference (a stuck page is now cleared within ~2.5s instead of ~0.5s
    // in that rare fallback path).
    const interval = setInterval(clearStuckPointerEvents, 2500);

    return () => {
      observer.disconnect();
      clearInterval(interval);
    };
  }, []);

  // Khatarnak Anti-Tamper Layer: Blocks Right-Click, F12, and View Source in Production
  useEffect(() => {
    if (!import.meta.env.PROD) return;

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "F12" ||
        (e.ctrlKey && e.shiftKey && (e.key === "I" || e.key === "J" || e.key === "C" || e.key === "i" || e.key === "j" || e.key === "c")) ||
        (e.ctrlKey && (e.key === "U" || e.key === "u"))
      ) {
        e.preventDefault();
      }
    };
    
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
    <QueryClientProvider client={queryClient}>
      <MaintenanceGate pathname={pathname}>
      <div className={isTakingTest || pathname.startsWith("/admin") || pathname.startsWith("/teacher") || pathname.startsWith("/support-desk") ? "flex min-h-screen flex-col" : "flex min-h-screen flex-col pb-24 md:pb-0"}>
        {isTakingTest || pathname.startsWith("/admin") || pathname.startsWith("/teacher") || pathname.startsWith("/support-desk") ? (
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex-1"
          >
            <Outlet />
          </motion.div>
        ) : pathname === "/" ? (
          <>
            <SiteHeader />
            <motion.main
              key={pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="flex-1"
            >
              <Outlet />
            </motion.main>
            <SiteFooter />
            <FloatingActions />
            <MobileBottomNav />
          </>
        ) : (
          <AppLayout>
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <Outlet />
            </motion.div>
            {!/^\/batches\/[^/]+/.test(pathname) && <MobileBottomNav />}
          </AppLayout>
        )}
        <GuestTestSync />
        <ExamGoalModal />
        <NewYearPopup pathname={pathname} />
        <Toaster position="top-center" richColors />
      </div>
      </MaintenanceGate>
    </QueryClientProvider>
    </MotionConfig>
  );
}
