import { useRef } from "react";
import { Link } from "@tanstack/react-router";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useScroll,
} from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function PremiumHero({ pageConfig }: { pageConfig: any }) {
  const sectionRef = useRef<HTMLElement>(null);

  // Mouse spotlight + subtle 3D tilt tracking (zero React re-renders!)
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);
  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 24 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 24 });

  const glowLeft = useTransform(smoothX, [0, 1], ["12%", "88%"]);
  const glowTop = useTransform(smoothY, [0, 1], ["15%", "85%"]);
  const tiltRotateY = useTransform(smoothX, [0, 1], [-7, 7]);
  const tiltRotateX = useTransform(smoothY, [0, 1], [6, -6]);

  // Scroll-linked parallax depth
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const contentY = useTransform(scrollYProgress, [0, 1], [0, 28]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = sectionRef.current?.getBoundingClientRect();
    if (!rect) return;
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handleMouseLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
  };

  return (
    <section
      ref={sectionRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative overflow-hidden bg-[#050814] text-white border-b border-white/10 py-14 sm:py-20 lg:py-24"
    >
      {/* Parallax Aurora & Micro-Grid Layer */}
      <motion.div style={{ y: bgY }} className="pointer-events-none absolute inset-0">
        <div className="absolute -top-36 left-1/4 h-[460px] w-[460px] rounded-full bg-indigo-600/30 blur-[130px]" />
        <div className="absolute -bottom-32 right-1/4 h-[420px] w-[420px] rounded-full bg-amber-500/20 blur-[130px]" />
        <div className="absolute top-1/3 -right-24 h-[340px] w-[340px] rounded-full bg-blue-500/20 blur-[110px]" />
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.5) 1px, transparent 1px)",
            backgroundSize: "52px 52px",
          }}
        />
      </motion.div>

      {/* Interactive Cursor-Following Spotlight */}
      <motion.div
        style={{ left: glowLeft, top: glowTop }}
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-[380px] w-[380px] rounded-full bg-gradient-to-tr from-indigo-500/25 via-blue-400/15 to-amber-400/20 blur-[90px]"
      />

      {/* Bottom Fade Accent Line */}
      <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" />

      <motion.div
        style={{ y: contentY }}
        className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
      >
        <div className="grid lg:grid-cols-12 items-center gap-12 lg:gap-10">
          {/* Left Column: Headline, Trust, CTAs */}
          <div className="lg:col-span-7 text-center lg:text-left">
            {pageConfig.hero_badge_text && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className="inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/10 backdrop-blur-md px-4 py-1.5 text-xs font-bold text-amber-200 mb-6 shadow-[0_0_24px_rgba(245,158,11,0.18)]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
                <span>{pageConfig.hero_badge_text}</span>
              </motion.div>
            )}

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08 }}
              className="font-display text-4xl sm:text-5xl lg:text-[3.7rem] font-black text-white leading-[1.09] tracking-tight"
            >
              {pageConfig.hero_headline_line1}{" "}
              <span className="golden-sparkle-text block sm:inline">
                {pageConfig.hero_headline_highlight}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.16 }}
              className="mt-5 text-base sm:text-lg text-slate-300/95 max-w-xl mx-auto lg:mx-0 leading-relaxed"
            >
              {pageConfig.hero_subtitle}
            </motion.p>

            {/* Glass Trust Pills */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.24 }}
              className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-2.5 text-xs font-semibold text-slate-200"
            >
              {pageConfig.hero_trust_rating && (
                <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] backdrop-blur-md px-3.5 py-2">
                  <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                  <span>{pageConfig.hero_trust_rating}</span>
                </div>
              )}
              {pageConfig.hero_trust_students && (
                <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] backdrop-blur-md px-3.5 py-2">
                  <Users className="h-3.5 w-3.5 text-indigo-300" />
                  <span>{pageConfig.hero_trust_students}</span>
                </div>
              )}
              {pageConfig.hero_trust_selections && (
                <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] backdrop-blur-md px-3.5 py-2">
                  <Trophy className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{pageConfig.hero_trust_selections}</span>
                </div>
              )}
            </motion.div>

            {/* Dual Action CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.32 }}
              className="mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-3.5"
            >
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Button
                  asChild
                  size="lg"
                  className="rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 hover:brightness-105 text-slate-950 font-extrabold px-8 h-12 text-sm sm:text-base shadow-[0_14px_38px_rgba(245,158,11,0.35)] cursor-pointer"
                >
                  <Link to={pageConfig.hero_primary_btn_link as any}>
                    <span>{pageConfig.hero_primary_btn_text}</span>
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </motion.div>

              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="rounded-2xl border-white/25 bg-white/[0.06] hover:bg-white/[0.12] text-white font-semibold px-7 h-12 text-sm sm:text-base backdrop-blur-md cursor-pointer"
                >
                  <Link to={pageConfig.hero_secondary_btn_link as any}>
                    {pageConfig.hero_secondary_btn_text}
                  </Link>
                </Button>
              </motion.div>
            </motion.div>
          </div>

          {/* Right Column: Interactive 3D Mouse-Tilt Glass Card */}
          <div className="lg:col-span-5 flex justify-center lg:justify-end" style={{ perspective: 1200 }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.2, type: "spring", stiffness: 200, damping: 24 }}
              style={{
                rotateX: tiltRotateX,
                rotateY: tiltRotateY,
                transformStyle: "preserve-3d",
              }}
              className="relative w-full max-w-md rounded-3xl border border-white/15 bg-white/[0.06] backdrop-blur-2xl p-6 sm:p-7 shadow-[0_32px_90px_rgba(0,0,0,0.55)] space-y-5"
            >
              {/* Top Shimmer Accent */}
              <div className="pointer-events-none absolute top-0 left-6 right-6 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent" />

              {/* Floating Top-Right Pill */}
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                className="hidden sm:inline-flex items-center gap-1.5 absolute -top-4 -right-3 rounded-full border border-indigo-400/35 bg-[#0F172A] px-3.5 py-1 text-[11px] font-bold text-indigo-200 shadow-lg"
              >
                <Zap className="h-3 w-3 text-amber-400" />
                Zero-Lag CBT
              </motion.div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-3 py-1 text-[11px] font-bold text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE FREE MOCK
                </span>
                <span className="text-[11px] font-semibold text-slate-400">NTA-Pattern Portal</span>
              </div>

              <div>
                <h3 className="font-display text-xl font-extrabold text-white leading-snug">
                  Live Free All-India CBT Mock
                </h3>
                <p className="text-xs font-semibold text-amber-300/90 mt-1">
                  JEE • NEET • UP Police • SSC • Railway
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-semibold text-slate-200">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                  Bilingual EN / हिंदी
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  Instant AIR Rank
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2 sm:col-span-2">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  Detailed Step-by-Step Analysis &amp; Solutions
                </span>
              </div>

              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  asChild
                  size="lg"
                  className="w-full rounded-2xl bg-[#2563EB] hover:bg-blue-600 text-white font-bold h-12 text-sm shadow-[0_12px_30px_rgba(37,99,235,0.4)] cursor-pointer"
                >
                  <Link to="/mock-tests">
                    <span>Attempt Free Now</span>
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
