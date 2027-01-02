import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useState } from "react";
import {
  Trophy,
  Users,
  BookOpen,
  ArrowRight,
  Star,
  ShieldCheck,
  Award,
  CheckCircle2,
  Monitor,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/section";
import { InquiryForm } from "@/components/inquiry-form";
import { HeroSlider } from "@/components/hero-slider";
import { PremiumHero } from "@/components/premium-hero";
import { Hero3DModel } from "@/components/hero-3d-model";
import { Button } from "@/components/ui/button";
import { BatchCard } from "@/components/edtech/batch-card";
import { TopperCard } from "@/components/edtech/topper-card";
import { SITE } from "@/lib/site";
import { cn, isClassLiveNow } from "@/lib/utils";
import {
  LandingStatsConfig,
  StatMetricKey,
  defaultLandingStatsConfig,
  formatStatDisplayValue,
  ICON_MAP,
  COLOR_MAP,
} from "@/lib/landing-stats";
import {
  LandingPageConfig,
  defaultLandingPageConfig,
  parseLandingPageConfig,
} from "@/lib/landing-config";

const landingQuery = queryOptions({
  queryKey: ["landing-data"],
  queryFn: async () => {
    void Promise.resolve(supabase.rpc("tick_live_classes" as never)).catch(() => {});

    const [
      batches,
      faculty,
      results,
      notifications,
      currentAffairs,
      statsConfigRes,
      pageConfigRes,
      studentCount,
      testCount,
      materialCount,
      batchCount,
      liveClassCount,
      liveRes,
    ] = await Promise.all([
      supabase.from("batches").select("*").eq("is_active", true).order("is_featured", { ascending: false }).limit(8),
      supabase.from("faculty").select("*").eq("is_active", true).order("sort_order").limit(6),
      supabase.from("results").select("*").order("sort_order").limit(12),
      supabase.from("notifications").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(5),
      supabase.from("current_affairs").select("*").eq("is_active", true).order("publish_date", { ascending: false }).limit(4),
      supabase.from("notifications").select("body").eq("category", "landing_stats_config").eq("title", "landing_stats").maybeSingle().then(res => res, () => ({ data: null, error: null })),
      supabase.from("notifications").select("body").eq("category", "landing_page_config").eq("title", "landing_settings").maybeSingle().then(res => res, () => ({ data: null, error: null })),
      supabase.from("profiles").select("id", { count: "exact", head: true }).then(res => res.count ?? 0, () => 0),
      supabase.from("cbt_tests").select("id", { count: "exact", head: true }).then(res => res.count ?? 0, () => 0),
      supabase.from("study_materials").select("id", { count: "exact", head: true }).then(res => res.count ?? 0, () => 0),
      supabase.from("batches").select("id", { count: "exact", head: true }).then(res => res.count ?? 0, () => 0),
      supabase.from("live_classes").select("id", { count: "exact", head: true }).then(res => res.count ?? 0, () => 0),
      supabase.from("live_classes").select("id, batch_id, is_live, scheduled_at, end_at, duration_minutes"),
    ]);

    let statsConfig: LandingStatsConfig = defaultLandingStatsConfig;
    if (statsConfigRes?.data?.body) {
      try {
        const parsed = JSON.parse(statsConfigRes.data.body) as LandingStatsConfig;
        if (parsed && Array.isArray(parsed.cards)) {
          statsConfig = {
            is_enabled: parsed.is_enabled ?? true,
            cards: parsed.cards,
          };
        }
      } catch {}
    } else if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("sarvodaya_landing_stats_config");
        if (cached) statsConfig = JSON.parse(cached);
      } catch {}
    }

    let pageConfig: LandingPageConfig = defaultLandingPageConfig;
    if (pageConfigRes?.data?.body) {
      pageConfig = parseLandingPageConfig(pageConfigRes.data.body);
    } else if (typeof window !== "undefined") {
      try {
        const cachedPage = localStorage.getItem("sarvodaya_landing_page_config");
        if (cachedPage) pageConfig = parseLandingPageConfig(cachedPage);
      } catch {}
    }

    const nowMs = Date.now();
    const liveMap = new Map<string, any>();
    (liveRes.data ?? []).forEach((lc: any) => {
      if (!lc.batch_id) return;
      if (isClassLiveNow(lc, nowMs)) {
        if (!liveMap.has(lc.batch_id)) {
          liveMap.set(lc.batch_id, lc);
        }
      }
    });

    const enrichedBatches = (batches.data ?? []).map((b) => ({
      ...b,
      _isLive: liveMap.has(b.id),
    }));

    const actualCounts: Record<StatMetricKey, number> = {
      students: studentCount,
      tests: testCount,
      materials: materialCount,
      batches: batchCount,
      live_classes: liveClassCount,
      faculty: (faculty.data ?? []).length,
    };

    return {
      batches: enrichedBatches,
      faculty: faculty.data ?? [],
      results: results.data ?? [],
      notifications: notifications.data ?? [],
      currentAffairs: currentAffairs.data ?? [],
      statsConfig,
      pageConfig,
      actualCounts,
    };
  },
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${SITE.name} — Bharat's Most Trusted & Affordable EdTech` },
      { name: "description", content: `${SITE.name}, Kasganj — premium coaching for UP Police, SSC, Banking, Railway, Teaching, UPSC/UPPSC and state-level competitive exams.` },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(landingQuery),
  component: Index,
});

function Index() {
  const { data } = useSuspenseQuery(landingQuery);
  const statsConfig = data.statsConfig;
  const pageConfig = data.pageConfig;
  const actualCounts = data.actualCounts;
  const visibleCards = (statsConfig?.cards ?? []).filter((c) => c.is_visible);

  const categories = pageConfig.batches_categories && pageConfig.batches_categories.length > 0
    ? pageConfig.batches_categories
    : ["All", "JEE Main", "UP Police", "SSC", "Railway", "UPPSC", "Teaching"];

  const [selectedExamCategory, setSelectedExamCategory] = useState<string>("All");

  const filteredBatches = data.batches
    .filter((b) => {
      if (selectedExamCategory === "All") return true;
      return b.exam_category?.toLowerCase().includes(selectedExamCategory.toLowerCase());
    })
    .slice(0, 4);

  return (
    <div className="relative bg-white text-[#0F172A] min-h-screen overflow-x-clip">
      {/* TOP ANNOUNCEMENT TICKER BANNER (ADMIN CUSTOMIZABLE) */}
      {pageConfig.announcement_bar_enabled && pageConfig.announcement_bar_text && (
        <div className="bg-slate-900 text-white text-xs font-medium py-2.5 px-4 text-center border-b border-slate-800 flex items-center justify-center gap-2 flex-wrap">
          {pageConfig.announcement_bar_badge && (
            <span className="bg-indigo-600 text-white px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider">
              {pageConfig.announcement_bar_badge}
            </span>
          )}
          <span>{pageConfig.announcement_bar_text}</span>
          {pageConfig.announcement_bar_link && (
            <Link
              to={pageConfig.announcement_bar_link as any}
              className="underline font-bold text-indigo-300 hover:text-white transition inline-flex items-center gap-1 ml-1"
            >
              View Details <ArrowRight className="w-3 h-3" />
            </Link>
          )}
        </div>
      )}

      {/* TOP PROMOTIONAL BANNER SLIDER (PW Style — Directly Under Navbar) */}
      <HeroSlider />

      {/* PW-STYLE ASYMMETRIC HERO SECTION */}
      <PremiumHero pageConfig={pageConfig} />

      {/* FLOATING ELEVATED WHITE STATS STRIP (Overlapping Bottom Edge of Hero — PW Signature!) */}
      <section className="relative z-20 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 -mt-10 sm:-mt-14 pb-8">
        {statsConfig.is_enabled && visibleCards.length > 0 && (
          <div className="border border-slate-200/90 bg-white rounded-2xl py-6 px-4 sm:px-6 shadow-[0_16px_44px_-16px_rgba(15,23,42,0.14)] overflow-hidden">
            <div
              className={cn(
                "grid gap-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200",
                visibleCards.length === 1
                  ? "grid-cols-1 max-w-sm mx-auto divide-x-0"
                  : visibleCards.length === 2
                    ? "grid-cols-2 max-w-2xl mx-auto"
                    : visibleCards.length === 3
                      ? "grid-cols-1 sm:grid-cols-3 max-w-4xl mx-auto"
                      : "grid-cols-2 lg:grid-cols-4",
              )}
            >
              {visibleCards.map((card) => {
                const IconComp = ICON_MAP[card.icon] || BookOpen;
                const colorObj = COLOR_MAP[card.color] || COLOR_MAP.blue;
                const displayValue = formatStatDisplayValue(card, actualCounts);

                return (
                  <div
                    key={card.id || card.title}
                    className="group flex flex-col items-center text-center px-4 pt-4 sm:pt-0 transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div className={cn("flex h-12 w-12 items-center justify-center rounded-xl mb-2.5 transition-transform duration-200 group-hover:scale-105", colorObj.bgClass)}>
                      <IconComp className={`w-6 h-6 ${colorObj.textClass}`} />
                    </div>
                    <div className="font-display font-extrabold text-[#111827] text-lg sm:text-2xl tracking-tight tabular-nums whitespace-nowrap">
                      {displayValue}
                    </div>
                    <div className="text-xs text-[#4B5563] mt-0.5 font-medium">{card.sub}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* PW-STYLE EXAM CATEGORIES GRID (3 Columns × 6 Cards with Pastel Semicircle Backdrops) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
            Exam Categories
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-[#4B5563]">
            Sarvodaya Adhyeta prepares students across top national &amp; state exams. Pick your goal and start learning today.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              title: "IIT JEE",
              chips: ["Class 11", "Class 12", "Dropper"],
              semicircle: "bg-orange-100/90",
              logoUrl: "https://upload.wikimedia.org/wikipedia/en/b/b0/National_Testing_Agency_logo.png",
              logoAlt: "National Testing Agency (IIT JEE)",
              href: "/batches",
            },
            {
              title: "NEET",
              chips: ["Class 11", "Class 12", "Dropper"],
              semicircle: "bg-rose-100/90",
              logoUrl: "https://upload.wikimedia.org/wikipedia/en/b/b0/National_Testing_Agency_logo.png",
              logoAlt: "National Testing Agency (NEET)",
              href: "/batches",
            },
            {
              title: "UP Police & SI",
              chips: ["Constable", "UPSI", "Mock Tests"],
              semicircle: "bg-blue-100/90",
              logoUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e2/Logo_of_Uttar_Pradesh_Police.png/500px-Logo_of_Uttar_Pradesh_Police.png",
              logoAlt: "Uttar Pradesh Police Official Emblem",
              href: "/batches",
            },
            {
              title: "SSC & Railway",
              chips: ["CGL", "CHSL", "RRB NTPC"],
              semicircle: "bg-amber-100/90",
              logoUrl: "https://upload.wikimedia.org/wikipedia/en/d/d5/Staff_Selection_Commission.webp",
              logoAlt: "Staff Selection Commission Official Emblem",
              href: "/batches",
            },
            {
              title: "UPSC / UPPSC",
              chips: ["Prelims", "Mains", "CSAT"],
              semicircle: "bg-slate-200/80",
              logoUrl: "https://upload.wikimedia.org/wikipedia/en/b/bf/Union_public_service_commission.jpg",
              logoAlt: "Union Public Service Commission Official Emblem",
              href: "/batches",
            },
            {
              title: "Teaching & PET",
              chips: ["CTET", "UPTET", "UPSSSC PET"],
              semicircle: "bg-emerald-100/90",
              logoUrl: "https://upload.wikimedia.org/wikipedia/en/thumb/9/95/CBSE_new_logo.svg/500px-CBSE_new_logo.svg.png",
              logoAlt: "CBSE CTET Official Emblem",
              href: "/batches",
            },
          ].map((item) => {
            return (
              <Link
                key={item.title}
                to={item.href as any}
                className="group relative flex min-h-[178px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-[0_14px_30px_-14px_rgba(37,99,235,0.2)]"
              >
                {/* Right-edge pastel semicircular backdrop with real official exam logo */}
                <div
                  className={cn(
                    "pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 h-36 w-36 rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-105",
                    item.semicircle,
                  )}
                >
                  <div className="flex h-20 w-20 -translate-x-4 items-center justify-center rounded-2xl bg-white p-2 shadow-sm ring-1 ring-slate-200/70">
                    <img
                      src={item.logoUrl}
                      alt={item.logoAlt}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain"
                    />
                  </div>
                </div>

                <div className="relative z-10 pr-24">
                  <h3 className="font-display text-xl font-extrabold text-[#111827] tracking-tight">
                    {item.title}
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.chips.map((chip) => (
                      <span
                        key={chip}
                        className="rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="relative z-10 mt-6 inline-flex items-center gap-2.5 text-sm font-bold text-[#111827] group-hover:text-[#2563EB] transition-colors">
                  <span>Explore Category</span>
                  <span className="flex h-7 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-colors group-hover:bg-[#2563EB] group-hover:text-white">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mt-8 text-center">
          <Link
            to="/batches"
            className="inline-flex items-center gap-1 border-b border-dashed border-[#2563EB] pb-0.5 text-sm font-bold text-[#2563EB] hover:text-blue-700"
          >
            View All Categories
          </Link>
        </div>
      </section>

      {/* FREE FOR YOU — 6-TILE UTILITY STRIP (Clean Bright Editorial) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-end justify-between gap-3 mb-5">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#2563EB]">
              Free for You
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A] mt-0.5">
              Everything you need to start today
            </h2>
          </div>
          <Link to="/batches" className="text-xs font-bold text-[#2563EB] hover:underline whitespace-nowrap">
            View All →
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {[
            { to: "/mock-tests", label: "Daily CBT Mock", sub: "Free AIR rank", icon: Trophy, tint: "bg-blue-50 text-blue-600 border-blue-200" },
            { to: "/free-study-material", label: "Free Notes & PDFs", sub: "Curated packs", icon: BookOpen, tint: "bg-emerald-50 text-emerald-600 border-emerald-200" },
            { to: "/current-affairs", label: "Current Affairs", sub: "Daily updates", icon: Sparkles, tint: "bg-amber-50 text-amber-600 border-amber-200" },
            { to: "/batches", label: "All Batches", sub: "Live & recorded", icon: Users, tint: "bg-indigo-50 text-indigo-600 border-indigo-200" },
            { to: "/results", label: "Hall of Fame", sub: "Verified toppers", icon: Award, tint: "bg-rose-50 text-rose-600 border-rose-200" },
            { to: "/contact", label: "Support Desk", sub: "Fast help", icon: ShieldCheck, tint: "bg-slate-100 text-slate-700 border-slate-200" },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <Link
                key={tile.label}
                to={tile.to as any}
                className="sa-card p-4 flex flex-col items-start gap-2.5 group"
              >
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${tile.tint} transition-transform duration-200 group-hover:scale-105`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-[#0F172A] leading-snug">
                    {tile.label}
                  </div>
                  <div className="text-[11px] text-[#475569] mt-0.5">{tile.sub}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 1-CLICK FREE ALL-INDIA CBT MOCK TEST BANNER */}
      <section className="bg-[#2563EB] text-white border-y border-blue-700">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider mb-1">
              <span>Live All-India Ranking</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Try Free All-India CBT Mock Test
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
              Real NTA-style exam interface, instant AIR percentile & step-by-step bilingual solutions.
            </p>
          </div>
          <Button
            asChild
            size="lg"
            className="shrink-0 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-extrabold px-6 h-11 shadow-sm"
          >
            <Link to="/mock-tests">
              <span>Start Free Test</span>
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>

      {/* EXAM CATEGORIES SWITCHER + BATCHES SHOWCASE */}
      {pageConfig.batches_section_enabled && (
        <section className="py-16 sm:py-20 bg-slate-50/70 border-b border-slate-200">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {pageConfig.batches_title}
                </h2>
                <p className="mt-1.5 text-slate-600 text-sm max-w-2xl">
                  {pageConfig.batches_subtitle}
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="self-start md:self-auto rounded-xl border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold"
              >
                <Link to={pageConfig.batches_view_all_btn_link as any}>
                  <span>{pageConfig.batches_view_all_btn_text}</span>
                  <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>

            {/* Category Filter Tabs */}
            <div className="mb-8 flex flex-wrap items-center gap-2">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedExamCategory(c)}
                  className={cn(
                    "px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border",
                    selectedExamCategory === c
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Batch Cards: PW-style 85% width horizontal peeking carousel on mobile, responsive grid on desktop */}
            <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredBatches.map((b, i) => (
                <div key={b.id} className="w-[84vw] max-w-[330px] shrink-0 snap-start sm:w-auto sm:max-w-none">
                  <BatchCard batch={b} index={i} featured={b.is_featured} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* DEDICATED UNIQUE 1,500 PYQS SECTION — PURE METALLIC GOLD SHINE */}
      <section className="relative overflow-hidden py-14 sm:py-20 bg-[radial-gradient(ellipse_at_top,#3A2504_0%,#1A1103_45%,#090601_100%)] text-white border-y-2 border-amber-400/60">
        <style>{`
          @keyframes goldSweep {
            0% { transform: translateX(-140%) skewX(-20deg); }
            55%, 100% { transform: translateX(260%) skewX(-20deg); }
          }
          @keyframes goldTextShimmer {
            0% { background-position: 0% 50%; }
            50% { background-position: 100% 50%; }
            100% { background-position: 0% 50%; }
          }
          @keyframes goldOrbFloat {
            0%, 100% { opacity: 0.25; transform: scale(1); }
            50% { opacity: 0.48; transform: scale(1.12); }
          }
          .animate-gold-sweep { animation: goldSweep 3.8s ease-in-out infinite; }
          .animate-gold-sweep-fast { animation: goldSweep 2.8s ease-in-out infinite; }
          .animate-gold-text { background-size: 220% 220%; animation: goldTextShimmer 4.5s ease-in-out infinite; }
          .animate-gold-orb { animation: goldOrbFloat 5s ease-in-out infinite; }
        `}</style>
        <div className="pointer-events-none absolute -top-28 left-1/3 h-80 w-80 rounded-full bg-yellow-400/30 blur-3xl animate-gold-orb" />
        <div className="pointer-events-none absolute -bottom-24 right-1/4 h-80 w-80 rounded-full bg-amber-500/30 blur-3xl animate-gold-orb" style={{ animationDelay: "2.2s" }} />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-[1.35fr_0.9fr] items-center">
            <div className="space-y-4">
              <span className="relative overflow-hidden inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-300/30 via-yellow-400/35 to-amber-300/30 border border-yellow-300/75 px-4 py-1 text-xs font-black uppercase tracking-wider text-yellow-200 shadow-[0_0_28px_rgba(250,204,21,0.5)]">
                <span className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-yellow-100/45 to-transparent animate-gold-sweep" />
                <Sparkles className="relative h-3.5 w-3.5 text-yellow-300 animate-pulse" />
                <span className="relative">JEE Main 2027 · Pure Gold Edition</span>
              </span>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-yellow-100 via-amber-300 via-yellow-50 to-amber-400 bg-clip-text text-transparent animate-gold-text drop-shadow-[0_2px_20px_rgba(250,204,21,0.45)]">
                Unique 1,500 PYQs — Zero-Duplicate High-Yield Bank
              </h2>
              <p className="text-sm text-amber-100/90 leading-relaxed max-w-2xl">
                Curated from 164 JEE Main papers (2019–2026) using newest-first priority, stem deduplication, and chapter-wise round-robin selection — so every repeated NTA concept feels familiar in the exam hall.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2 pt-2 text-xs text-yellow-50">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-yellow-300" />
                  <span>Physics (500) · Chemistry (500) · Maths (500)</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-yellow-300" />
                  <span>100% Zero-Duplicate High-Yield Questions</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-yellow-300" />
                  <span>Step-by-Step Solutions, Smart Hints &amp; Clean Diagrams</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-yellow-300" />
                  <span>All Chapters · Chapter-Wise Mode &amp; Mistake Tracker</span>
                </div>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-3xl border-2 border-yellow-300/75 bg-gradient-to-br from-amber-400/25 via-yellow-500/10 to-amber-900/40 p-6 sm:p-7 backdrop-blur-md space-y-4 shadow-[0_0_65px_rgba(250,204,21,0.4)]">
              <div className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-yellow-200/15 to-transparent animate-gold-sweep" />
              <div className="pointer-events-none absolute -top-20 -right-20 h-44 w-44 rounded-full bg-yellow-300/30 blur-2xl animate-gold-orb" />
              <div className="relative flex items-baseline justify-between">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-yellow-200">Complete 1,500 PYQs Pack</div>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="text-4xl font-black bg-gradient-to-r from-yellow-100 via-yellow-300 to-amber-400 bg-clip-text text-transparent animate-gold-text drop-shadow-[0_0_18px_rgba(250,204,21,0.55)]">₹199</span>
                    <span className="text-sm text-amber-200/60 line-through">₹999</span>
                    <span className="rounded-full bg-yellow-300/25 border border-yellow-300/60 px-2.5 py-0.5 text-[11px] font-extrabold text-yellow-100">80% OFF</span>
                  </div>
                </div>
              </div>
              <p className="relative text-xs text-amber-50/90">
                Includes full access to Physics Top 500, Chemistry Top 500, and Mathematics Top 500 Chapter-Wise Practice Sets until JEE Main 2027.
              </p>
              <Link
                to="/batches/$slug"
                params={{ slug: "unique-1000-pyqs-jee-main-2027" }}
                className="relative overflow-hidden inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-yellow-200 via-amber-300 to-yellow-400 hover:from-yellow-100 hover:to-amber-300 px-5 py-3.5 text-sm font-black text-slate-950 transition shadow-[0_8px_32px_rgba(250,204,21,0.6)] ring-1 ring-yellow-100/80"
              >
                <span className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-gold-sweep-fast" />
                <span className="relative inline-flex items-center gap-2">
                  Unlock Unique 1,500 PYQs for ₹199 <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* HALL OF FAME: TOPPERS & SELECTIONS (Vidyagram-Inspired Editorial Band) */}
      {pageConfig.toppers_section_enabled && (
        <section className="py-16 sm:py-20 bg-[#FAF9F6] border-y border-[#E4E1DA]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E4E1DA] bg-white px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7A5600] mb-3 shadow-2xs">
                <Trophy className="h-3.5 w-3.5 text-[#E8A500]" />
                <span>{pageConfig.toppers_badge}</span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-extrabold text-[#16140F] tracking-tight">
                {pageConfig.toppers_title}
              </h2>
              <p className="mt-2 text-[#5C574F] text-sm">
                {pageConfig.toppers_subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {(() => {
                const rawList = data.results.length > 0 ? data.results.slice(0, 8) : FALLBACK_ACHIEVERS;
                const seenPhotos = new Set<string>();
                const deduped = rawList.map((r: any) => {
                  const url = r.photo_url ? String(r.photo_url).trim() : "";
                  if (!url || seenPhotos.has(url)) {
                    return { ...r, photo_url: null };
                  }
                  seenPhotos.add(url);
                  return r;
                });
                return deduped.map((r: any, i: number) => (
                  <TopperCard key={r.id} topper={r} index={i} />
                ));
              })()}
            </div>

            <div className="mt-10 text-center">
              <Button
                asChild
                className="rounded-2xl bg-[#16140F] hover:bg-[#242018] text-[#FFD400] font-bold px-8 h-12 text-sm shadow-sm transition-transform duration-150 hover:-translate-y-0.5"
              >
                <Link to={pageConfig.toppers_btn_link as any}>
                  <span>{pageConfig.toppers_btn_text}</span>
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* FACULTY SHOWCASE */}
      {pageConfig.faculty_section_enabled && data.faculty.length > 0 && (
        <section className="py-16 sm:py-20 bg-slate-50/70 border-b border-slate-200">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <div className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 mb-3">
                <Award className="h-3.5 w-3.5 text-indigo-600" />
                <span>{pageConfig.faculty_badge}</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {pageConfig.faculty_title}
              </h2>
              <p className="mt-2 text-slate-600 text-sm">
                {pageConfig.faculty_subtitle}
              </p>
            </div>

            <div
              className={cn(
                "grid gap-6 mx-auto",
                data.faculty.length === 1
                  ? "max-w-sm grid-cols-1"
                  : data.faculty.length === 2
                    ? "max-w-3xl sm:grid-cols-2"
                    : "sm:grid-cols-2 lg:grid-cols-3",
              )}
            >
              {data.faculty.map((f) => (
                <div
                  key={f.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xs hover:shadow-md transition-shadow"
                >
                  <FacultyAvatar name={f.name} photoUrl={f.photo_url} />

                  <h3 className="text-base sm:text-lg font-bold text-slate-900">
                    {toTitleCase(f.name)}
                  </h3>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                      {f.subject || "Senior Faculty"}
                    </span>
                    {f.experience_years ? (
                      <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                        {f.experience_years}+ Yrs Exp
                      </span>
                    ) : null}
                  </div>
                  {f.bio && (
                    <p className="mt-3 text-xs text-slate-600 line-clamp-2 border-t border-slate-100 pt-3">
                      {f.bio}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* WHAT OUR ASPIRANTS SAY */}
      <section className="py-12 md:py-16 bg-slate-50/70 border-b border-slate-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              What Our Aspirants Say
            </h2>
            <p className="text-sm text-slate-600 mt-1.5">
              Verified feedback from students preparing across Uttar Pradesh.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                name: "Rohit Yadav",
                exam: "UP Police Constable · Kasganj",
                quote: "Daily CBT lab aur Ravindra sir ki Hindi/GS classes se mera score 240+ pahunch gya h. Offline + online dono ka combo best h.",
              },
              {
                name: "Priya Sharma",
                exam: "SSC CGL Tier-2 · Aligarh",
                quote: "Yahan ke bilingual mock tests bilkul real NTA interface jaise hain. Step-by-step solutions se maths ki speed kaafi fast hui.",
              },
              {
                name: "Ankit Solanki",
                exam: "UPSSSC PET 99.1%ile · Etah",
                quote: "Teachers har doubt personally clear karte hain. Regular weekly tests ne exam ka darr bilkul khatam kar diya h.",
              },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex gap-0.5">
                    {[...Array(5)].map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">&ldquo;{item.quote}&rdquo;</p>
                </div>
                <div className="border-t border-slate-100 pt-3">
                  <div className="text-sm font-bold text-slate-900">{item.name}</div>
                  <div className="text-xs font-medium text-indigo-600">{item.exam}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-indigo-200/80 bg-white p-6 sm:p-8 text-center shadow-xs">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Studying with Sarvodaya Adhyeta?
            </h3>
            <p className="mt-2 mx-auto max-w-2xl text-xs sm:text-sm text-slate-600 leading-relaxed">
              Share your experience along with your result proof, photo, exam name, and city. Once verified and approved by our admin team, your review and result will be showcased here.
            </p>
            <div className="mt-4">
              <a
                href="mailto:info.vertexsupport@gmail.com?subject=Sarvodaya%20Adhyeta%20-%20Student%20Review%20%26%20Result%20Verification"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition"
              >
                Add Your Review <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* OFFLINE CENTRES / KASGANJ FLAGSHIP CAMPUS SPOTLIGHT */}
      {pageConfig.centres_section_enabled && (
        <section className="py-12 md:py-16 bg-white border-b border-slate-200">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 text-center">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {pageConfig.centres_title}
            </h2>
            <p className="text-slate-600 text-sm mt-2 mb-8">
              {pageConfig.centres_subtitle}
            </p>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8 shadow-sm">
              <div className="text-center mb-6">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-bold text-indigo-700 mb-2">
                  Flagship Campus · Amanpur Road, Kasganj
                </span>
                <h3 className="font-bold text-base sm:text-lg text-slate-900">{pageConfig.centres_card_title}</h3>
                <p className="text-xs text-slate-500 mt-1">{pageConfig.centres_card_subtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 text-left">
                {[
                  { title: "Smart Digital Classrooms", desc: "Interactive 4K boards & AC lecture halls" },
                  { title: "Offline CBT Computer Lab", desc: "Real NTA-pattern mock practice on PCs" },
                  { title: "Daily Doubt Counter", desc: "1-on-1 faculty mentorship after class" },
                ].map((fac) => (
                  <div key={fac.title} className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
                    <div className="h-9 w-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <Monitor className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900">{fac.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{fac.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-7">
                {(pageConfig.centres_list || []).map((c) => (
                  <div
                    key={c.id || c.city}
                    className={cn(
                      "flex items-center gap-3 p-3.5 rounded-xl transition bg-white",
                      c.is_active
                        ? "border border-indigo-200 shadow-2xs"
                        : "border border-slate-200 opacity-50 grayscale pointer-events-none",
                    )}
                  >
                    <div
                      className={cn(
                        "w-9 h-9 rounded-lg flex items-center justify-center text-base shrink-0",
                        c.is_active ? "bg-indigo-50 text-indigo-600" : "bg-slate-100 text-slate-400",
                      )}
                    >
                      {c.icon || "📍"}
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{c.city}</div>
                      {c.tag && <div className="text-[10px] text-slate-500 font-medium truncate">{c.tag}</div>}
                    </div>
                  </div>
                ))}
              </div>

              <Button
                asChild
                className="bg-slate-900 hover:bg-indigo-600 text-white font-bold px-8 h-11 rounded-xl text-sm cursor-pointer"
              >
                <Link to={pageConfig.centres_btn_link as any}>Book Free Offline Counseling</Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* ABOUT FOUNDER, CO-FOUNDER & ORIGIN STORY */}
      <section className="py-16 sm:py-20 bg-white border-t border-slate-100">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-center max-w-3xl mx-auto mb-10">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-600">
              Leadership &amp; Origin Story
            </div>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
              Meet the Founders Behind {SITE.name}
            </h2>
            <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-slate-600">
              {SITE.name} started with one simple promise in Kasganj: every serious aspirant—whether from a village or a city—deserves disciplined mentorship, crystal-clear concepts, and real exam-level mock practice without overpriced fees. What began as an offline classroom built on trust and hard work has now evolved into a complete online learning &amp; NTA-grade CBT ecosystem.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {[
              {
                role: "Founder",
                name: (data.faculty ?? []).find((f: any) => f.name.toLowerCase().includes("ravind"))?.name || SITE.owner,
                photo: (data.faculty ?? []).find((f: any) => f.name.toLowerCase().includes("ravind"))?.photo_url || null,
                initials: "RS",
                desc: "For years, Ravindra Sir taught competitive exam aspirants offline in Kasganj with unmatched dedication. His dream was simple yet ambitious — to take his classroom beyond four walls so students across India could learn online, even though software wasn't his background.",
                penNote:
                  "“Jab kisi maa-baap ki aankhon me apne bachhe ke sarkari naukri pane ki ummeed dekhta hoon, to neend khud chali jaati hai. Mera hamesha se yehi sapna raha hai ki paise ki kami kisi student ke sapno ke beech na aaye — har gaon aur shahar ke bachhe ko ghar baithe wahi pyaar, discipline aur selection wali taiyari mile.”",
              },
              {
                role: "Co-Founder",
                name: (data.faculty ?? []).find((f: any) => f.name.toLowerCase().includes("deepak"))?.name || SITE.coFounder,
                photo: (data.faculty ?? []).find((f: any) => f.name.toLowerCase().includes("deepak"))?.photo_url || null,
                initials: "DS",
                desc: "Deepak Sir joined hands with Ravindra Sir as Co-Founder to build a disciplined, result-oriented academic culture. Together they shaped structured batches, daily practice sheets, and personal mentorship for every aspirant.",
                penNote:
                  "“Mehnat aur sahi direction mil jaaye toh koi bhi exam mushkil nahi hota. Humara focus sirf syllabus khatam karwana nahi, balki har student ke doubts clear karke unhe selection ke liye taiyaar karna hai.”",
              },
            ].map((leader) => (
              <div
                key={leader.role}
                className="flex flex-col sm:flex-row items-center sm:items-start gap-5 rounded-3xl border border-slate-200 bg-slate-50/70 p-6 sm:p-7 shadow-2xs hover:border-indigo-200 transition"
              >
                <div className="w-32 sm:w-36 aspect-[3/4] shrink-0 overflow-hidden rounded-2xl border-2 border-indigo-200 bg-white shadow-xs">
                  {leader.photo ? (
                    <img
                      src={leader.photo}
                      alt={leader.name}
                      loading="lazy"
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-600 to-indigo-700 text-2xl font-extrabold text-white">
                      {leader.initials}
                    </div>
                  )}
                </div>
                <div className="text-center sm:text-left space-y-2">
                  <span className="inline-block rounded-full bg-indigo-100 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                    {leader.role}
                  </span>
                  <h3 className="text-xl font-extrabold text-slate-900">{leader.name}</h3>
                  <p className="text-xs sm:text-sm leading-relaxed text-slate-600">{leader.desc}</p>
                  <blockquote className="rounded-2xl border-l-4 border-indigo-500 bg-white/90 px-3.5 py-2.5 text-xs italic leading-relaxed text-slate-700">
                    {leader.penNote}
                    <div className="mt-1 not-italic font-bold text-indigo-700">
                      — {leader.name} ({leader.role})
                    </div>
                  </blockquote>
                </div>
              </div>
            ))}
          </div>

          <div className="golden-dark-banner mt-6 rounded-3xl p-6 sm:p-8 text-white flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="relative z-10 space-y-2 text-center lg:text-left max-w-3xl">
              <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300">
                How It All Came Together
              </div>
              <p className="text-sm sm:text-base text-amber-50/95 leading-relaxed">
                When <strong className="text-white">{SITE.owner}</strong> wanted to bring his offline teaching online, <strong className="text-white">{SITE.techLead} ({SITE.techAlias})</strong> — a 17-year-old JEE aspirant &amp; full-stack developer from Kasganj — pitched the complete digital vision. <strong className="text-white">{SITE.owner}</strong> and <strong className="text-white">{SITE.coFounder}</strong> trusted the idea, and Himanshu hand-wrote the entire <strong className="text-white">{SITE.name}</strong> platform from scratch.
              </p>
            </div>
            <div className="relative z-10 flex shrink-0 flex-wrap justify-center gap-3">
              <Link
                to="/about"
                className="rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 transition"
              >
                Read Full Story
              </Link>
              <Link
                to="/himanshu-rajput"
                className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 transition"
              >
                Meet {SITE.techLead} →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* QUICK INQUIRY / ADMISSIONS FORM */}
      {pageConfig.inquiry_section_enabled && (
        <section className="py-16 sm:py-20 bg-slate-50/70">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs">
              <div className="text-center mb-7">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {pageConfig.inquiry_title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1.5">
                  {pageConfig.inquiry_subtitle}
                </p>
              </div>
              <InquiryForm />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

const FALLBACK_ACHIEVERS = [
  {
    id: "achiever-1",
    student_name: "Ankit Yadav",
    exam_name: "UP Police Constable",
    rank_text: "Selected · Rank 42",
    score_text: "268 / 300",
    district: "Kasganj, UP",
    photo_url: "https://images.unsplash.com/photo-1598096969068-7f52cac10c83?auto=format&fit=crop&w=256&q=80",
  },
  {
    id: "achiever-2",
    student_name: "Priya Chauhan",
    exam_name: "SSC CGL",
    rank_text: "AIR 318 · ASO",
    score_text: "334 / 390",
    district: "Etah, UP",
    photo_url: "https://images.unsplash.com/photo-1617009762269-c062aaf6b3a0?auto=format&fit=crop&w=256&q=80",
  },
  {
    id: "achiever-3",
    student_name: "Rohit Shakya",
    exam_name: "RRB NTPC",
    rank_text: "Station Master",
    score_text: "89.4 Percentile",
    district: "Aligarh, UP",
    photo_url: "https://images.unsplash.com/photo-1617966225168-276b58a35602?auto=format&fit=crop&w=256&q=80",
  },
  {
    id: "achiever-4",
    student_name: "Neha Solanki",
    exam_name: "UPTET & SuperTET",
    rank_text: "State Merit List",
    score_text: "132 / 150",
    district: "Kasganj, UP",
    photo_url: "https://images.unsplash.com/photo-1646539741099-7ac3cc927e54?auto=format&fit=crop&w=256&q=80",
  },
];

function toTitleCase(str: string) {
  return str
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function FacultyAvatar({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("") || "F";

  return (
    <div className="mx-auto mb-4 h-28 w-28 overflow-hidden rounded-full border-2 border-indigo-200 p-0.5">
      <div className="h-full w-full overflow-hidden rounded-full bg-indigo-50">
        {photoUrl && !imgFailed ? (
          <img
            src={photoUrl}
            alt={name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-600 to-indigo-700 text-2xl font-extrabold text-white">
            {initials}
          </div>
        )}
      </div>
    </div>
  );
}
