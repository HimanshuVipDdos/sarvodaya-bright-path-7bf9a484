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
      className="relative overflow-hidden bg-gradient-to-b from-[#F5F8FF] via-white to-white text-slate-900 border-b border-slate-200/80 py-14 sm:py-20 lg:py-24"
    >
      {/* Subtle Pastel Aurora & Crisp Light Grid */}
      <motion.div style={{ y: bgY }} className="pointer-events-none absolute inset-0">
        <div className="absolute -top-36 left-1/4 h-[460px] w-[460px] rounded-full bg-blue-400/15 blur-[120px]" />
        <div className="absolute -bottom-32 right-1/4 h-[420px] w-[420px] rounded-full bg-indigo-300/15 blur-[120px]" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(37,99,235,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(37,99,235,0.06) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
      </motion.div>

      {/* Interactive Cursor-Following Soft Glow */}
      <motion.div
        style={{ left: glowLeft, top: glowTop }}
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 h-[380px] w-[380px] rounded-full bg-blue-400/12 blur-[90px]"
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
                className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 text-xs font-bold text-blue-700 mb-6"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                <span>{pageConfig.hero_badge_text}</span>
              </motion.div>
            )}

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.08 }}
              className="font-display text-4xl sm:text-5xl lg:text-[3.7rem] font-black text-[#0F172A] leading-[1.09] tracking-tight"
            >
              {pageConfig.hero_headline_line1}{" "}
              <span className="text-[#2563EB] block sm:inline">
                {pageConfig.hero_headline_highlight}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.16 }}
              className="mt-5 text-base sm:text-lg text-[#475569] max-w-xl mx-auto lg:mx-0 leading-relaxed"
            >
              {pageConfig.hero_subtitle}
            </motion.p>

            {/* Clean Pill Trust Counters */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.24 }}
              className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-2.5 text-xs font-semibold text-slate-700"
            >
              {pageConfig.hero_trust_rating && (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
                  <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-500" />
                  <span>{pageConfig.hero_trust_rating}</span>
                </div>
              )}
              {pageConfig.hero_trust_students && (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  <span>{pageConfig.hero_trust_students}</span>
                </div>
              )}
              {pageConfig.hero_trust_selections && (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-2xs">
                  <Trophy className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{pageConfig.hero_trust_selections}</span>
                </div>
              )}
            </motion.div>

            {/* Dual Action CTAs (MathonGo Style) */}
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
                  className="rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold px-8 h-12 text-sm sm:text-base shadow-sm cursor-pointer"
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
                  className="rounded-xl border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold px-7 h-12 text-sm sm:text-base cursor-pointer"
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
              className="relative w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-7 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.14)] space-y-5"
            >
              {/* Top Shimmer Accent */}
              <div className="pointer-events-none absolute top-0 left-6 right-6 h-[2px] bg-gradient-to-r from-transparent via-blue-500 to-transparent" />

              {/* Floating Top-Right Pill */}
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
                className="hidden sm:inline-flex items-center gap-1.5 absolute -top-4 -right-3 rounded-full border border-blue-200 bg-white px-3.5 py-1 text-[11px] font-bold text-blue-700 shadow-md"
              >
                <Zap className="h-3 w-3 text-amber-500" />
                Zero-Lag CBT
              </motion.div>

              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  LIVE FREE MOCK
                </span>
                <span className="text-[11px] font-semibold text-slate-500">NTA-Pattern Portal</span>
              </div>

              <div>
                <h3 className="font-display text-xl font-extrabold text-[#0F172A] leading-snug">
                  Live Free All-India CBT Mock
                </h3>
                <p className="text-xs font-semibold text-[#2563EB] mt-1">
                  JEE • NEET • UP Police • SSC • Railway
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-semibold text-slate-700">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                  Bilingual EN / हिंदी
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  Instant AIR Rank
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 sm:col-span-2">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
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
