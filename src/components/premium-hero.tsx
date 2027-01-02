import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  ArrowRight,
  GraduationCap,
  BookOpenCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export function PremiumHero({ pageConfig }: { pageConfig: any }) {
  const headlinePrefix = pageConfig?.hero_headline_line1 || "Bharat's";
  const headlineHighlight = pageConfig?.hero_headline_highlight || "Trusted & Affordable";
  const isDefaultPwHeadline =
    headlinePrefix.trim().toLowerCase() === "bharat's" &&
    headlineHighlight.trim().toLowerCase().includes("trusted");
  const subtitle =
    pageConfig?.hero_subtitle ||
    "Unlock your potential with Sarvodaya Adhyeta — live interactive classes, NTA-pattern CBT mocks & curated notes built for real selections.";
  const primaryBtnText = pageConfig?.hero_primary_btn_text || "Get Started";
  const primaryBtnLink = pageConfig?.hero_primary_btn_link || "/batches";
  const secondaryBtnText = pageConfig?.hero_secondary_btn_text || "Try Free CBT Mock";
  const secondaryBtnLink = pageConfig?.hero_secondary_btn_link || "/mock-tests";

  return (
    <section className="sa-hero-texture relative overflow-hidden text-slate-900 pt-10 pb-20 sm:pt-14 sm:pb-24 lg:pt-16 lg:pb-28 antialiased">
      {/* Ultra-crisp subtle SVG grain layer (zero pixelation or color banding at any DPI) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundRepeat: "repeat",
        }}
      />
      {/* Crisp multi-stop radial ambient sheen (no blurry banding) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 55% at 15% 15%, rgba(37,99,235,0.08) 0%, rgba(37,99,235,0) 70%), radial-gradient(50% 50% at 85% 80%, rgba(245,158,11,0.07) 0%, rgba(245,158,11,0) 70%)",
        }}
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 items-center gap-10 lg:gap-8">
          {/* LEFT COLUMN — Headline, Subtitle, Primary CTA (PW Asymmetric Split) */}
          <div className="lg:col-span-6 text-center lg:text-left">
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              style={{ textRendering: "optimizeLegibility" }}
              className="font-display text-4xl sm:text-[3rem] lg:text-[3.55rem] font-extrabold text-[#0F172A] leading-[1.12] tracking-[-0.025em]"
            >
              <span className="block sm:inline">{headlinePrefix} </span>
              <span className="sa-gold-shimmer inline-block pb-1">
                {headlineHighlight}
              </span>
              {isDefaultPwHeadline && (
                <span className="block mt-0.5">Educational Platform</span>
              )}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.1 }}
              className="mt-4 sm:mt-5 text-[15px] sm:text-base text-[#4B5563] max-w-md mx-auto lg:mx-0 leading-relaxed"
            >
              {subtitle}
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.18 }}
              className="mt-7 sm:mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-3.5"
            >
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  asChild
                  size="lg"
                  className="rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-bold px-10 h-13 text-[15px] shadow-[0_8px_22px_-6px_rgba(37,99,235,0.55)] cursor-pointer"
                >
                  <Link to={primaryBtnLink as any}>
                    <span>{primaryBtnText}</span>
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              </motion.div>

              <Button
                asChild
                variant="outline"
                size="lg"
                className="rounded-lg border-slate-300 bg-white/90 hover:bg-white text-slate-800 font-semibold px-6 h-13 text-sm shadow-xs cursor-pointer"
              >
                <Link to={secondaryBtnLink as any}>{secondaryBtnText}</Link>
              </Button>
            </motion.div>
          </div>

          {/* RIGHT COLUMN — PW-Style Concentric Dashed Orbit Rings + Dual Circles + Q&A Speech Bubbles */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="relative h-[320px] w-[320px] sm:h-[380px] sm:w-[440px]">
              {/* Outer concentric dashed orbit ring */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[300px] w-[300px] sm:h-[356px] sm:w-[356px] rounded-full border-2 border-dashed border-blue-300/70" />
              {/* Inner concentric dashed orbit ring */}
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[215px] w-[215px] sm:h-[255px] sm:w-[255px] rounded-full border border-dashed border-indigo-300/70" />

              {/* Orbit Accent Dots (blue, amber, rose) */}
              <motion.span
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                className="absolute left-[14%] top-[18%] h-3.5 w-3.5 rounded-full bg-[#2563EB] shadow-sm"
              />
              <motion.span
                animate={{ y: [0, 6, 0] }}
                transition={{ duration: 3.8, repeat: Infinity, ease: "easeInOut" }}
                className="absolute right-[10%] top-[24%] h-3 w-3 rounded-full bg-[#F59E0B] shadow-sm"
              />
              <motion.span
                animate={{ y: [0, -5, 0] }}
                transition={{ duration: 4.1, repeat: Infinity, ease: "easeInOut" }}
                className="absolute right-[16%] bottom-[14%] h-3.5 w-3.5 rounded-full bg-rose-500 shadow-sm"
              />
              <span className="absolute left-[22%] bottom-[12%] h-2.5 w-2.5 rounded-full bg-emerald-500" />

              {/* Lower-Left Mentor Circle */}
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.15 }}
                className="absolute left-3 bottom-4 sm:left-6 sm:bottom-6 flex h-[156px] w-[156px] sm:h-[186px] sm:w-[186px] flex-col items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#2563EB] via-blue-600 to-indigo-700 text-white shadow-[0_18px_40px_-14px_rgba(37,99,235,0.45)]"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 border border-white/25 mb-2">
                  <GraduationCap className="h-7 w-7 text-amber-300" />
                </div>
                <span className="font-display text-sm sm:text-base font-extrabold tracking-tight">
                  Expert Mentors
                </span>
                <span className="text-[10.5px] font-medium text-blue-100 mt-0.5">
                  Daily Live Guidance
                </span>
              </motion.div>

              {/* Upper-Right Student / CBT Circle */}
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, delay: 0.25 }}
                className="absolute right-3 top-4 sm:right-6 sm:top-4 flex h-[142px] w-[142px] sm:h-[168px] sm:w-[168px] flex-col items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-slate-950 shadow-[0_18px_40px_-14px_rgba(245,158,11,0.45)]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/35 border border-white/50 mb-1.5">
                  <BookOpenCheck className="h-6 w-6 text-slate-900" />
                </div>
                <span className="font-display text-sm sm:text-[15px] font-extrabold tracking-tight">
                  Smart CBT Prep
                </span>
                <span className="text-[10.5px] font-semibold text-slate-900/80 mt-0.5">
                  AIR Rank &amp; Analysis
                </span>
              </motion.div>

              {/* White Question Speech Bubble (Top-Left, PW signature!) */}
              <motion.div
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0, y: [0, -4, 0] }}
                transition={{
                  opacity: { duration: 0.45, delay: 0.35 },
                  x: { duration: 0.45, delay: 0.35 },
                  y: { duration: 3.6, repeat: Infinity, ease: "easeInOut" },
                }}
                className="absolute left-0 top-8 sm:left-1 sm:top-10 max-w-[168px] sm:max-w-[190px] rounded-2xl rounded-bl-sm border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.16)]"
              >
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#2563EB] mb-0.5">
                  <Sparkles className="h-3 w-3 text-amber-500" />
                  <span>Student asks</span>
                </div>
                <p className="text-xs font-bold text-slate-800 leading-snug">
                  Sir, what makes Sarvodaya different?
                </p>
              </motion.div>

              {/* Dark Navy Answer Speech Bubble (Bottom-Right, PW signature!) */}
              <motion.div
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0, y: [0, 4, 0] }}
                transition={{
                  opacity: { duration: 0.45, delay: 0.45 },
                  x: { duration: 0.45, delay: 0.45 },
                  y: { duration: 4, repeat: Infinity, ease: "easeInOut" },
                }}
                className="absolute right-0 bottom-4 sm:right-2 sm:bottom-6 max-w-[195px] sm:max-w-[220px] rounded-2xl rounded-tr-sm bg-[#111827] px-3.5 py-2.5 text-white shadow-[0_14px_32px_-12px_rgba(15,23,42,0.45)]"
              >
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-0.5">
                  <Trophy className="h-3 w-3" />
                  <span>Sarvodaya Adhyeta</span>
                </div>
                <p className="text-[11.5px] font-medium text-slate-100 leading-snug">
                  Structured classes, real CBT mocks &amp; personal guidance for every rank.
                </p>
              </motion.div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
