import { useEffect, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, GraduationCap, User, LogIn } from "lucide-react";
import { SITE } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

const TOP_NAV = [
  { to: "/", label: "Home" },
  { to: "/batches", label: "Batches" },
  { to: "/mock-tests", label: "Free Mock Tests" },
  { to: "/results", label: "Results" },
  { to: "/contact", label: "Offline Centre" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setIsLoggedIn(Boolean(data.session?.user));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setIsLoggedIn(Boolean(session?.user));
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <header className="sticky top-0 z-[100] w-full">
      <div className="mx-auto mt-3 max-w-7xl px-3 sm:px-6">
        <motion.div
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
          className="glass-strong flex items-center justify-between rounded-3xl px-4 py-2.5 sm:px-6"
        >
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-glow shadow-elegant">
              <GraduationCap className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold tracking-tight sm:text-base">
                {SITE.name}
              </div>
              <div className="hidden text-[10px] uppercase tracking-[0.18em] text-muted-foreground sm:block">
                Kasganj · Uttar Pradesh
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {TOP_NAV.map((n) => {
              const active = pathname === n.to;
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-foreground/75 hover:text-foreground hover:bg-foreground/5",
                  )}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {isLoggedIn ? (
              <>
                <Button asChild size="sm" variant="ghost" className="hidden rounded-full sm:inline-flex">
                  <Link to="/profile">
                    <User className="h-4 w-4 sm:mr-1.5" />
                    <span>Profile</span>
                  </Link>
                </Button>
                <Button asChild size="sm" className="hidden rounded-full bg-gradient-to-br from-primary to-primary-glow shadow-elegant sm:inline-flex">
                  <Link to="/dashboard">My Batches</Link>
                </Button>
              </>
            ) : (
              <Button asChild size="sm" className="hidden rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-sm sm:inline-flex px-4">
                <Link to="/auth">
                  <LogIn className="h-4 w-4 mr-1.5" />
                  <span>Login / Register</span>
                </Link>
              </Button>
            )}
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-foreground/80 hover:bg-foreground/5 lg:hidden"
              onClick={() => setOpen((s) => !s)}
              aria-label="Toggle navigation"
              aria-expanded={open}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </motion.div>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15 }}
              className="glass-strong mt-2 overflow-hidden rounded-3xl p-3 lg:hidden"
            >
              <div className="grid grid-cols-2 gap-1.5">
                {TOP_NAV.map((n) => (
                  <Link
                    key={n.to}
                    to={n.to}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "rounded-xl px-3 py-2.5 text-sm font-medium",
                      pathname === n.to
                        ? "bg-primary/10 text-primary font-semibold"
                        : "hover:bg-foreground/5",
                    )}
                  >
                    {n.label}
                  </Link>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border/50 pt-2">
                {isLoggedIn ? (
                  <>
                    <Link
                      to="/dashboard"
                      onClick={() => setOpen(false)}
                      className="rounded-xl bg-gradient-to-br from-primary to-primary-glow px-3 py-2.5 text-center text-sm font-semibold text-primary-foreground"
                    >
                      My Batches
                    </Link>
                    <Link
                      to="/profile"
                      onClick={() => setOpen(false)}
                      className="rounded-xl border border-border px-3 py-2.5 text-center text-sm font-medium"
                    >
                      Profile
                    </Link>
                  </>
                ) : (
                  <Link
                    to="/auth"
                    onClick={() => setOpen(false)}
                    className="col-span-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-center text-sm font-semibold text-white"
                  >
                    Login / Register
                  </Link>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
