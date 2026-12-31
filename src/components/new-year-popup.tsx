import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, X, PartyPopper } from "lucide-react";

const STORAGE_KEY = "sarvodaya_ny_2027_seen";

const PARTICLES = [
  { x: "8%", y: "14%", color: "#FBBF24", size: 6, delay: 0.1, dur: 2.8 },
  { x: "18%", y: "76%", color: "#F59E0B", size: 5, delay: 0.4, dur: 3.1 },
  { x: "26%", y: "22%", color: "#818CF8", size: 7, delay: 0.2, dur: 2.6 },
  { x: "38%", y: "84%", color: "#FDE68A", size: 5, delay: 0.6, dur: 3.3 },
  { x: "52%", y: "10%", color: "#FB7185", size: 6, delay: 0.3, dur: 2.9 },
  { x: "66%", y: "80%", color: "#FBBF24", size: 7, delay: 0.5, dur: 2.7 },
  { x: "78%", y: "18%", color: "#34D399", size: 5, delay: 0.15, dur: 3.2 },
  { x: "88%", y: "66%", color: "#FDE68A", size: 6, delay: 0.35, dur: 2.5 },
  { x: "92%", y: "28%", color: "#A78BFA", size: 6, delay: 0.55, dur: 3.0 },
  { x: "12%", y: "48%", color: "#FB7185", size: 5, delay: 0.25, dur: 2.8 },
  { x: "44%", y: "68%", color: "#60A5FA", size: 5, delay: 0.45, dur: 3.4 },
  { x: "72%", y: "42%", color: "#F59E0B", size: 6, delay: 0.05, dur: 2.9 },
];

export function NewYearPopup({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Never interrupt admins, teachers, support agents, or active CBT exams
    if (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/teacher") ||
      pathname.startsWith("/support-desk") ||
      pathname.startsWith("/cbt/")
    ) {
      return;
    }
    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") return;
    } catch {
      // show even if storage is unavailable
    }
    const t = setTimeout(() => setOpen(true), 450);
    return () => clearTimeout(t);
  }, [pathname]);

  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          onClick={dismiss}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: "spring", stiffness: 280, damping: 24 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg overflow-hidden rounded-[2rem] border border-amber-300/30 bg-[#070914] p-7 sm:p-10 text-center text-white shadow-[0_32px_100px_rgba(245,158,11,0.22)]"
          >
            {/* Ambient celebration glows */}
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-64 rounded-full bg-amber-400/25 blur-[90px]" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-indigo-600/25 blur-[85px]" />
            <div className="pointer-events-none absolute -bottom-24 -right-16 h-56 w-56 rounded-full bg-rose-500/20 blur-[85px]" />

            {/* Top gold shimmer hairline */}
            <div className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300 to-transparent" />

            {/* Floating animated confetti / sparkles */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {PARTICLES.map((p, idx) => (
                <motion.span
                  key={idx}
                  initial={{ opacity: 0, scale: 0, y: 0 }}
                  animate={{
                    opacity: [0, 1, 0.7, 0],
                    scale: [0.4, 1.15, 0.9, 0.4],
                    y: [-10, -28, -14, -38],
                  }}
                  transition={{
                    duration: p.dur,
                    delay: p.delay,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  style={{
                    left: p.x,
                    top: p.y,
                    width: p.size,
                    height: p.size,
                    backgroundColor: p.color,
                    boxShadow: `0 0 12px ${p.color}`,
                  }}
                  className="absolute rounded-full"
                />
              ))}
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close New Year greeting"
              className="absolute right-4 top-4 z-10 cursor-pointer rounded-full border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/15 hover:text-white transition"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative z-10 space-y-5">
              {/* Celebration pill */}
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12 }}
                className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200"
              >
                <PartyPopper className="h-3.5 w-3.5 text-amber-300" />
                Welcome to a Brand New Year
              </motion.div>

              {/* Big shimmering 2027 */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.18, type: "spring", stiffness: 260, damping: 18 }}
                className="space-y-1"
              >
                <div className="text-xs sm:text-sm font-bold uppercase tracking-[0.28em] text-amber-200/80">
                  Happy New Year
                </div>
                <h2 className="font-display text-6xl sm:text-7xl font-black tracking-tight golden-sparkle-text leading-none">
                  2027
                </h2>
              </motion.div>

              {/* Heartfelt aspirant message */}
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28 }}
                className="text-sm sm:text-[15px] leading-relaxed text-slate-200/95 max-w-sm mx-auto"
              >
                May this year turn your late-night dedication, discipline, and mock-test grind into your{" "}
                <strong className="text-amber-300">dream selection</strong>. We&apos;re proud to walk every step with you!
              </motion.p>

              {/* Warm signature */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.36 }}
                className="text-xs font-semibold tracking-wide text-slate-400"
              >
                — Team <span className="text-white">Sarvodaya Adhyeta</span>
              </motion.div>

              {/* Single crisp golden CTA */}
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.42 }}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={dismiss}
                className="cursor-pointer inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-8 py-3.5 text-sm font-extrabold text-slate-950 shadow-[0_12px_35px_rgba(245,158,11,0.4)] hover:brightness-105 transition"
              >
                <Sparkles className="h-4 w-4" />
                Let&apos;s Conquer 2027
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
