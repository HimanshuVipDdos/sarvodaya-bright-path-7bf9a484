import { useState, useMemo, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Video,
  FileText,
  Bell,
  User,
  Trophy,
  Clock,
  LogOut,
  Shield,
  MessageCircle,
  Bookmark,
  BookOpen,
  Radio,
  Play,
  ChevronDown,
  Check,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { isClassLiveNow } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

import { defaultDashboardConfig, type DashboardConfig } from "./admin.dashboard-settings";

function getAutoClassThumbnail(lc: any): string | null {
  if (lc?.thumbnail_url) return lc.thumbnail_url;
  const raw = String(lc?.youtube_url || lc?.video_url || "").trim();
  if (raw) {
    const ytMatch = raw.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|live\/))([a-zA-Z0-9_-]{11})/i);
    if (ytMatch?.[1]) return `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`;
    const bCdnMatch = raw.match(/^(https:\/\/[^/]+\.b-cdn\.net\/[^/]+)/i);
    if (bCdnMatch?.[1]) return `${bCdnMatch[1]}/thumbnail.jpg`;
  }
  return lc?.batchThumbnail || null;
}

function ClassAutoThumb({ item }: { item: any }) {
  const initial = getAutoClassThumbnail(item);
  const [src, setSrc] = useState<string | null>(initial);

  useEffect(() => {
    const raw = String(item?.youtube_url || item?.video_url || "").trim();
    if (!item?.thumbnail_url && raw.includes("mediadelivery.net/")) {
      fetch(`https://video.bunnycdn.com/OEmbed?url=${encodeURIComponent(raw)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.thumbnail_url) setSrc(d.thumbnail_url);
        })
        .catch(() => {});
    }
  }, [item?.thumbnail_url, item?.youtube_url, item?.video_url]);

  if (!src) return null;
  return (
    <img
      src={src}
      alt={item.title}
      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
    />
  );
}

const dashboardQuery = queryOptions({
  queryKey: ["dashboard"],
  queryFn: async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) return { profile: null, enrollments: [], roles: [], config: defaultDashboardConfig, streak: { current_streak: 0, longest_streak: 0 }, liveClasses: [], attempts: [] };

      const [profile, enrollments, roles, configRow, streakResult, attemptsRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle().then(res => res, () => ({ data: null, error: null })),
        supabase.from("enrollments").select("*, batch:batches(*)").eq("user_id", userId).then(res => res, () => ({ data: [], error: null })),
        supabase.from("user_roles").select("role").eq("user_id", userId).then(res => res, () => ({ data: [], error: null })),
        supabase.from("notifications").select("body").eq("category", "dashboard_config").eq("title", "dashboard_settings").maybeSingle().then(res => res, () => ({ data: null, error: null })),
        supabase.rpc("record_daily_activity" as never).then(res => res.data ?? { current_streak: 0, longest_streak: 0 }, () => ({ current_streak: 0, longest_streak: 0 })),
        supabase.from("cbt_attempts").select("id, test_id, status, score, max_score, correct_count, wrong_count, submitted_at, started_at, test:cbt_tests(title)").eq("user_id", userId).order("started_at", { ascending: false }).limit(25).then(res => res, () => ({ data: [], error: null })),
      ]);

      // Fetch live_classes ONLY for batches where the user has an active/approved enrollment (or all if staff)
      const userRoles = (roles?.data ?? []).map((r: any) => r.role);
      const isStaff = userRoles.includes("admin") || userRoles.includes("teacher");
      const activeBatchIds = Array.from(
        new Set(
          ((enrollments?.data ?? []) as any[])
            .filter((e) => e.status === "active" || e.status === "approved")
            .map((e) => e.batch_id)
            .filter(Boolean),
        ),
      );

      let liveClassesRes: { data: any[]; error: any } = { data: [], error: null };
      if (activeBatchIds.length > 0) {
        liveClassesRes = await supabase
          .from("live_classes")
          .select("id, batch_id, title, is_live, scheduled_at, end_at, duration_minutes, recorded_lecture_id, subject, chapter, faculty, thumbnail_url, youtube_url")
          .in("batch_id", activeBatchIds)
          .then(res => res as any, () => ({ data: [], error: null }));
      } else if (isStaff) {
        liveClassesRes = await supabase
          .from("live_classes")
          .select("id, batch_id, title, is_live, scheduled_at, end_at, duration_minutes, recorded_lecture_id, subject, chapter, faculty, thumbnail_url, youtube_url")
          .then(res => res as any, () => ({ data: [], error: null }));
      }

      let config = defaultDashboardConfig;
      if (configRow?.data?.body) {
        try {
          config = { ...defaultDashboardConfig, ...JSON.parse(configRow.data.body) };
        } catch {
          // fallback
        }
      }

      return {
        profile: profile?.data ?? null,
        enrollments: enrollments?.data ?? [],
        roles: userRoles,
        config,
        streak: (streakResult ?? { current_streak: 0, longest_streak: 0 }) as { current_streak: number; longest_streak: number; is_new_day?: boolean; streak_broken?: boolean },
        liveClasses: liveClassesRes?.data ?? [],
        attempts: attemptsRes?.data ?? [],
      };
    } catch (e) {
      console.error("Dashboard query error:", e);
      return { profile: null, enrollments: [], roles: [], config: defaultDashboardConfig, streak: { current_streak: 0, longest_streak: 0 }, liveClasses: [], attempts: [] };
    }
  },
});

export const Route = createFileRoute("/_authenticated/dashboard")({
  loader: ({ context }) => context.queryClient.ensureQueryData(dashboardQuery),
  component: Dashboard,
});

function Dashboard() {
  const { data } = useSuspenseQuery(dashboardQuery);
  const isAdmin = ((data?.roles as string[]) ?? []).includes("admin");
  const cfg = data.config ?? defaultDashboardConfig;
  const streak = data.streak ?? { current_streak: 0, longest_streak: 0 };
  const queryClient = useQueryClient();

  // Dynamic real-time timer every 5s
  const [nowTime, setNowTime] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTime(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // Supabase realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel("dashboard-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_classes" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  // Derive all active live classes and today's scheduled classes across all enrolled batches
  const { liveEnrolledClasses, todayUpcomingClasses } = useMemo(() => {
    const enrolledBatchMap = new Map<string, any>();
    ((data?.enrollments as any[]) ?? []).forEach((e) => {
      if (e.status !== "active" && e.status !== "approved") return;
      const b = Array.isArray(e.batch) ? e.batch[0] : e.batch;
      if (b?.id) enrolledBatchMap.set(b.id, b);
    });

    const liveList: any[] = [];
    const upcomingList: any[] = [];
    const todayStr = new Date().toDateString();

    for (const lc of (data as any)?.liveClasses ?? []) {
      if (!lc.batch_id || !enrolledBatchMap.has(lc.batch_id)) continue;
      const b = enrolledBatchMap.get(lc.batch_id);
      const enhanced = {
        ...lc,
        batchTitle: b.title,
        batchSlug: b.slug || b.id,
        examCategory: b.exam_category,
        batchThumbnail: b.thumbnail_url,
      };

      if (isClassLiveNow(lc, nowTime)) {
        liveList.push(enhanced);
      } else if (
        lc.scheduled_at &&
        new Date(lc.scheduled_at).toDateString() === todayStr
      ) {
        upcomingList.push(enhanced);
      }
    }

    liveList.sort((a, b) => new Date(b.scheduled_at || 0).getTime() - new Date(a.scheduled_at || 0).getTime());
    upcomingList.sort((a, b) => new Date(a.scheduled_at || 0).getTime() - new Date(b.scheduled_at || 0).getTime());

    return { liveEnrolledClasses: liveList, todayUpcomingClasses: upcomingList };
  }, [data?.enrollments, (data as any)?.liveClasses, nowTime]);

  // Derive unique actively enrolled batches
  const enrolledBatches = useMemo(() => {
    const list: any[] = [];
    const seen = new Set<string>();
    ((data?.enrollments as any[]) ?? []).forEach((e: any) => {
      if (e.status !== "active" && e.status !== "approved") return;
      const b = Array.isArray(e.batch) ? e.batch[0] : e.batch;
      if (b?.id && !seen.has(b.id)) {
        seen.add(b.id);
        list.push(b);
      }
    });
    return list;
  }, [data?.enrollments]);

  // Track live status per batch
  const batchLiveStatusMap = useMemo(() => {
    const map = new Map<string, boolean>();
    const classes = (data as any)?.liveClasses ?? [];
    for (const lc of classes) {
      if (lc.batch_id && isClassLiveNow(lc, nowTime)) {
        map.set(lc.batch_id, true);
      }
    }
    return map;
  }, [(data as any)?.liveClasses, nowTime]);

  // Track scheduled today count per batch
  const batchClassCountMap = useMemo(() => {
    const map = new Map<string, { live: number; upcoming: number }>();
    enrolledBatches.forEach((b) => {
      const live = liveEnrolledClasses.filter((c: any) => c.batch_id === b.id).length;
      const upcoming = todayUpcomingClasses.filter((c: any) => c.batch_id === b.id).length;
      map.set(b.id, { live, upcoming });
    });
    return map;
  }, [enrolledBatches, liveEnrolledClasses, todayUpcomingClasses]);

  // Selected batch state
  const [selectedBatchId, setSelectedBatchIdState] = useState<string | null>(() => {
    try {
      return typeof window !== "undefined" ? localStorage.getItem("sarvodaya_selected_batch_id") : null;
    } catch {
      return null;
    }
  });
  const setSelectedBatchId = (id: string | null) => {
    setSelectedBatchIdState(id);
    try {
      if (id) localStorage.setItem("sarvodaya_selected_batch_id", id);
      else localStorage.removeItem("sarvodaya_selected_batch_id");
    } catch {
      // ignore storage quota errors
    }
  };

  // Auto-select batch with ongoing live class if available, else first enrolled batch
  const effectiveBatchId = useMemo(() => {
    if (selectedBatchId && enrolledBatches.some((b) => b.id === selectedBatchId)) {
      return selectedBatchId;
    }
    // Auto-select batch that has active live class
    const liveBatch = enrolledBatches.find((b) => batchLiveStatusMap.get(b.id));
    if (liveBatch) return liveBatch.id;
    return enrolledBatches[0]?.id || null;
  }, [selectedBatchId, enrolledBatches, batchLiveStatusMap]);

  const selectedBatch = useMemo(() => {
    return enrolledBatches.find((b) => b.id === effectiveBatchId) || null;
  }, [enrolledBatches, effectiveBatchId]);

  // Check if any other enrolled batch is live right now
  const hasOtherBatchLive = useMemo(() => {
    return enrolledBatches.some(
      (b) => b.id !== effectiveBatchId && batchLiveStatusMap.get(b.id)
    );
  }, [enrolledBatches, effectiveBatchId, batchLiveStatusMap]);

  // Classes for the selected batch
  const currentBatchLiveClasses = useMemo(() => {
    if (!effectiveBatchId) return [];
    return liveEnrolledClasses.filter((c: any) => c.batch_id === effectiveBatchId);
  }, [effectiveBatchId, liveEnrolledClasses]);

  const currentBatchUpcomingClasses = useMemo(() => {
    if (!effectiveBatchId) return [];
    return todayUpcomingClasses.filter((c: any) => c.batch_id === effectiveBatchId);
  }, [effectiveBatchId, todayUpcomingClasses]);

  const hasAnyClassesToday = liveEnrolledClasses.length > 0 || todayUpcomingClasses.length > 0;

  async function handleSignOut() {
    await supabase.auth.signOut();
    toast.success("Signed out");
    window.location.href = "/";
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Optional Top Announcement */}
      {cfg.announcement && (
        <div className="golden-dark-banner mb-6 rounded-2xl p-4 sm:p-5 flex items-center justify-between">
          <div className="relative z-10 flex items-center gap-3">
            <span className="flex h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400 shadow-[0_0_10px_#fbbf24] animate-pulse" />
            <span className="golden-sparkle-text text-base sm:text-lg font-extrabold tracking-tight">
              {cfg.announcement}
            </span>
          </div>
        </div>
      )}

      {/* Top Header Area for Streak/XP + Study Live Indicator */}
      <div className="flex justify-between items-center mb-6 flex-wrap gap-3">
         <div className="flex items-center gap-3">
           <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 tracking-tight">{cfg.greeting || "Study"}</h1>
           {liveEnrolledClasses.length > 0 && (
             <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-700">
               <span className="relative flex h-2 w-2">
                 <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
                 <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600" />
               </span>
               <span>LIVE CLASS</span>
             </span>
           )}
         </div>

         <div className="flex items-center gap-3">
           {/* Daily Streak */}
           <div
             title={`Best streak: ${streak.longest_streak} days`}
             className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold transition-all ${
               streak.current_streak > 0
                 ? "bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/30 text-orange-700 dark:text-orange-300"
                 : "bg-slate-100 dark:bg-slate-800 border border-transparent dark:border-slate-700 text-slate-500 dark:text-slate-400"
             }`}
           >
             <span className={streak.current_streak > 0 ? "animate-pulse" : ""}>🔥</span>
             {streak.current_streak}
             {streak.current_streak > 0 && (
               <span className="text-[10px] font-bold text-orange-500 dark:text-orange-400 hidden sm:inline">day{streak.current_streak !== 1 ? "s" : ""}</span>
             )}
           </div>
           {/* XP placeholder */}
           <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-full px-3 py-1 text-sm font-semibold text-slate-600 dark:text-slate-300">
             <span className="text-blue-500 dark:text-blue-400">⚡</span> 0
           </div>
         </div>
      </div>

      {/* CONTINUE WHERE YOU LEFT OFF + 4 PERFORMANCE KPI CARDS */}
      {(() => {
        const attempts = ((data as any)?.attempts ?? []) as any[];
        const inProgress = attempts.find((a) => a.status === "in_progress");
        const submitted = attempts.filter((a) => a.status === "submitted");
        const testsAttempted = submitted.length;
        const avgScorePct = testsAttempted > 0
          ? Math.round(
              (submitted.reduce((s, a) => s + (Number(a.max_score) > 0 ? (Number(a.score) / Number(a.max_score)) * 100 : 0), 0) /
                testsAttempted) *
                10,
            ) / 10
          : 0;
        const totalRight = submitted.reduce((s, a) => s + (Number(a.correct_count) || 0), 0);
        const totalWrong = submitted.reduce((s, a) => s + (Number(a.wrong_count) || 0), 0);
        const accuracyPct = totalRight + totalWrong > 0
          ? Math.round((totalRight / (totalRight + totalWrong)) * 1000) / 10
          : 0;
        const bestScore = submitted.length > 0
          ? Math.max(...submitted.map((a) => Number(a.score) || 0))
          : 0;

        return (
          <div className="mb-8 space-y-5">
            {((data?.enrollments ?? []) as any[])
              .filter((e) => e.status === "pending")
              .map((e) => (
                <div
                  key={e.id}
                  className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                      Enrolled • Waiting for Approval
                    </div>
                    <div className="mt-0.5 text-sm font-extrabold text-slate-900">
                      {e.batch?.title || "Batch"}
                    </div>
                    <p className="mt-0.5 text-xs text-amber-900/80">
                      UTR <span className="font-mono font-bold">{e.utr_number || e.payment_ref || "Submitted"}</span> • Unlocks within 15–30 mins after admin verification.
                    </p>
                  </div>
                  <Link
                    to="/my-batches"
                    className="shrink-0 rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    View in My Batches
                  </Link>
                </div>
              ))}
            {(inProgress || enrolledBatches[0]) && (
              <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-gradient-to-r from-indigo-50 via-white to-slate-50 dark:from-indigo-950/60 dark:via-slate-900 dark:to-slate-900 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Continue Where You Left Off
                  </div>
                  <div className="mt-1 text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                    {inProgress
                      ? `Resume Test: ${inProgress.test?.title || "CBT Mock Test"}`
                      : `Resume Classroom: ${enrolledBatches[0]?.title}`}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {inProgress
                      ? "Your answers are auto-saved. Jump right back into your active exam."
                      : "Pick up your latest lectures, PDFs, DPPs, and batch tests."}
                  </p>
                </div>
                {inProgress ? (
                  <Button asChild className="shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                    <Link to="/cbt/$testId" params={{ testId: inProgress.test_id }}>
                      <Play className="h-4 w-4 mr-1.5" /> Resume Test
                    </Link>
                  </Button>
                ) : (
                  <Button asChild className="shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                    <Link to="/my-batch/$slug" params={{ slug: enrolledBatches[0].slug }}>
                      <Play className="h-4 w-4 mr-1.5" /> Open Classroom
                    </Link>
                  </Button>
                )}
              </div>
            )}

            {/* Live & Scheduled Classes Strip right on Main Study Interface */}
            {(liveEnrolledClasses.length > 0 || todayUpcomingClasses.length > 0) && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <Radio className="h-4 w-4 text-red-600 animate-pulse" />
                      Live &amp; Scheduled Classes
                    </h2>
                    {enrolledBatches.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-800 shadow-2xs hover:border-indigo-300 hover:bg-slate-50 transition"
                          >
                            <span className="max-w-[160px] truncate">{selectedBatch?.title || "Select Batch"}</span>
                            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-64">
                          {enrolledBatches.map((b: any) => (
                            <DropdownMenuItem
                              key={b.id}
                              onClick={() => setSelectedBatchId(b.id)}
                              className={`text-xs font-semibold cursor-pointer ${
                                effectiveBatchId === b.id ? "bg-indigo-50 text-indigo-700 font-bold" : ""
                              }`}
                            >
                              <span className="truncate">{b.title}</span>
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">
                    {liveEnrolledClasses.filter((c: any) => !effectiveBatchId || c.batch_id === effectiveBatchId).length} Live •{" "}
                    {todayUpcomingClasses.filter((c: any) => !effectiveBatchId || c.batch_id === effectiveBatchId).length} Upcoming
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {liveEnrolledClasses
                    .filter((c: any) => !effectiveBatchId || c.batch_id === effectiveBatchId)
                    .slice(0, 3)
                    .map((item: any) => (
                    <Link
                      key={item.id}
                      to="/my-batch/$slug"
                      params={{ slug: item.batchSlug }}
                      search={{ liveClassId: item.id }}
                      className="group cursor-pointer rounded-2xl border border-red-200 bg-white overflow-hidden shadow-2xs hover:shadow-md hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] transition-all duration-200 flex flex-col justify-between"
                    >
                      <div className="relative aspect-video w-full bg-gradient-to-br from-slate-900 via-red-950 to-slate-900 overflow-hidden">
                        <ClassAutoThumb item={item} />
                        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-black uppercase text-white shadow">
                          <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                          LIVE NOW
                        </span>
                      </div>
                      <div className="p-3.5 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-500 truncate">{item.batchTitle}</div>
                        <div className="text-sm font-extrabold text-slate-900 line-clamp-1 group-hover:text-red-700">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-600 flex items-center justify-between">
                          <span className="truncate">{[item.subject, item.faculty].filter(Boolean).join(" • ") || "Live Session"}</span>
                          <span className="font-bold text-red-600 shrink-0 ml-2">Join →</span>
                        </div>
                      </div>
                    </Link>
                  ))}
                  {todayUpcomingClasses
                    .filter((c: any) => !effectiveBatchId || c.batch_id === effectiveBatchId)
                    .slice(0, Math.max(0, 6 - liveEnrolledClasses.filter((c: any) => !effectiveBatchId || c.batch_id === effectiveBatchId).length))
                    .map((item: any) => (
                    <Link
                      key={item.id}
                      to="/my-batch/$slug"
                      params={{ slug: item.batchSlug }}
                      search={{ liveClassId: item.id }}
                      className="group cursor-pointer rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden shadow-2xs hover:shadow-md hover:-translate-y-0.5 hover:border-[#2563EB]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] transition-all duration-200 flex flex-col justify-between"
                    >
                      <div className="relative aspect-video w-full bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 overflow-hidden">
                        <ClassAutoThumb item={item} />
                        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-indigo-600/95 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white shadow">
                          <Clock className="h-3 w-3" /> Scheduled
                        </span>
                      </div>
                      <div className="p-3.5 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-500 truncate">{item.batchTitle}</div>
                        <div className="text-sm font-extrabold text-slate-900 line-clamp-1 group-hover:text-indigo-700">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {item.scheduled_at
                            ? new Date(item.scheduled_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                            : "Upcoming"}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-2xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tests Attempted</div>
                <div className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-slate-100">{testsAttempted}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Completed mocks</div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-2xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Average Score</div>
                <div className="mt-1.5 text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">{avgScorePct}%</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Across all attempts</div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-2xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Overall Accuracy</div>
                <div className="mt-1.5 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{accuracyPct}%</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{totalRight} right / {totalRight + totalWrong} attempted</div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 shadow-2xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Best Score</div>
                <div className="mt-1.5 text-2xl font-extrabold text-amber-600 dark:text-amber-400">{bestScore}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Highest marks scored</div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* SECTION: Batch-Switchable Today's Classes & Live (Hidden: already shown with thumbnails above) */}
      {false && hasAnyClassesToday && enrolledBatches.length > 0 && (
        <div className="mb-10">
          {/* Batch Selector Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3 flex-wrap">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="group inline-flex items-center gap-2.5 rounded-2xl border-2 border-slate-200/90 bg-white px-4 py-2 text-sm font-black text-slate-900 shadow-xs hover:border-indigo-300 hover:bg-slate-50/90 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/20 active:scale-[0.99]"
                  >
                    {batchLiveStatusMap.get(effectiveBatchId || "") ? (
                      <span className="relative flex h-2.5 w-2.5 shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-90" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                      </span>
                    ) : (
                      <BookOpen className="h-4 w-4 text-indigo-600 shrink-0" />
                    )}

                    <span className="truncate max-w-[200px] sm:max-w-[320px]">
                      {selectedBatch?.title || "Select Batch"}
                    </span>

                    {/* Soft Blinking Red Dot on selector if another enrolled batch is live */}
                    {hasOtherBatchLive && (
                      <span
                        className="relative inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-600 ml-1"
                        title="Another enrolled batch has an ongoing live class!"
                      >
                        <span className="relative flex h-2 w-2">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-90" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
                        </span>
                        <span className="hidden sm:inline">LIVE IN OTHER</span>
                      </span>
                    )}

                    <ChevronDown className="h-4 w-4 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 ml-1" />
                  </button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="start" className="w-72 sm:w-80 p-2 rounded-2xl shadow-xl border border-slate-200 bg-white z-50">
                  <DropdownMenuLabel className="text-xs font-bold text-slate-400 uppercase tracking-wider px-2 py-1.5">
                    Switch Enrolled Batch
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {enrolledBatches.map((b) => {
                    const isSelected = b.id === effectiveBatchId;
                    const isLive = Boolean(batchLiveStatusMap.get(b.id));
                    const count = batchClassCountMap.get(b.id);
                    return (
                      <DropdownMenuItem
                        key={b.id}
                        onClick={() => setSelectedBatchId(b.id)}
                        className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                          isSelected ? "bg-indigo-50/90 text-indigo-950 font-bold" : "text-slate-700 hover:bg-slate-100/80"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          {isLive ? (
                            <span className="relative flex h-2.5 w-2.5 shrink-0" title="Class Live Now">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-90" />
                              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                            </span>
                          ) : (
                            <span className="h-2 w-2 rounded-full bg-slate-300 shrink-0" />
                          )}
                          <span className="truncate text-xs font-bold">{b.title}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isLive ? (
                            <span className="relative overflow-hidden inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white live-badge-glow">
                              <span className="live-shimmer" />
                              LIVE
                            </span>
                          ) : count && count.upcoming > 0 ? (
                            <span className="rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold px-2 py-0.5">
                              {count.upcoming} today
                            </span>
                          ) : null}
                          {isSelected && <Check className="h-4 w-4 text-indigo-600 ml-1 shrink-0" />}
                        </div>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Live Badge for this batch */}
              {currentBatchLiveClasses.length > 0 && (
                <span className="relative overflow-hidden inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-black uppercase text-white live-badge-glow border border-red-300/40">
                  <span className="live-shimmer" />
                  <Radio className="h-3 w-3" />
                  {currentBatchLiveClasses.length} LIVE
                </span>
              )}
            </div>

            <span className="text-xs font-bold text-slate-400 hidden sm:inline">
              Today's Live & Scheduled Classes
            </span>
          </div>

          {/* Classes for Selected Batch in Sequence */}
          <div className="space-y-6">
            {/* 1. Live Classes First */}
            {currentBatchLiveClasses.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {currentBatchLiveClasses.map((item: any) => {
                  const start = item.scheduled_at ? new Date(item.scheduled_at) : null;
                  const startStr = start
                    ? start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : null;
                  const end = item.end_at
                    ? new Date(item.end_at)
                    : item.duration_minutes && start
                    ? new Date(start.getTime() + item.duration_minutes * 60000)
                    : null;
                  const endStr = end
                    ? end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : null;
                  const timingText = startStr ? (endStr ? `${startStr} - ${endStr}` : startStr) : null;

                  return (
                    <div
                      key={item.id}
                      className="relative overflow-hidden rounded-2xl bg-white border-2 border-red-500 shadow-[0_0_24px_rgba(239,68,68,0.22)] ring-2 ring-red-500/20 p-5 flex flex-col justify-between transition-all hover:shadow-[0_0_32px_rgba(239,68,68,0.38)] group"
                    >
                      {/* Top ambient glowing strip */}
                      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-500 via-rose-500 to-red-600 animate-pulse" />

                      <div>
                        {/* Batch Name & Live Badge Row */}
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200/90 px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-indigo-700 max-w-[65%] truncate"
                            title={item.batchTitle}
                          >
                            <BookOpen className="h-3 w-3 shrink-0 text-indigo-600" />
                            <span className="truncate">{item.batchTitle}</span>
                          </span>

                          <span className="relative overflow-hidden shrink-0 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-red-600 via-rose-600 to-red-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white live-badge-glow border border-red-300/50">
                            <span className="live-shimmer" />
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-95" />
                              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                            </span>
                            <Radio className="h-3 w-3 text-white animate-pulse" />
                            <span>LIVE NOW</span>
                          </span>
                        </div>

                        {/* Class Title */}
                        <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-2 mb-1.5 group-hover:text-indigo-600 transition-colors">
                          {item.title}
                        </h3>

                        {/* Subject, Chapter & Faculty */}
                        <div className="flex items-center gap-1.5 flex-wrap text-xs text-slate-500 mb-3 font-medium">
                          {item.subject && (
                            <span className="text-slate-800 font-bold">{item.subject}</span>
                          )}
                          {item.chapter && (
                            <>
                              <span className="text-slate-300">•</span>
                              <span className="line-clamp-1">{item.chapter}</span>
                            </>
                          )}
                          {item.faculty && (
                            <>
                              <span className="text-slate-300">•</span>
                              <span className="text-indigo-600 font-semibold">{item.faculty}</span>
                            </>
                          )}
                        </div>

                        {/* Timing */}
                        {timingText && (
                          <div className="mb-4 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-700 font-semibold">
                            <Clock className="h-3 w-3 text-slate-500" />
                            {timingText}
                          </div>
                        )}
                      </div>

                      {/* Direct Join Action */}
                      <Link
                        to="/my-batch/$slug"
                        params={{ slug: item.batchSlug }}
                        search={{ liveClassId: item.id }}
                        className="mt-2 w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-red-600 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-md hover:from-red-700 hover:to-rose-700 transition-all active:scale-[0.98]"
                      >
                        <Radio className="h-3.5 w-3.5 text-white animate-pulse" />
                        <span>Join Live Class</span>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 2. Today's Scheduled Classes in Sequence */}
            {currentBatchUpcomingClasses.length > 0 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {currentBatchUpcomingClasses.map((item: any) => {
                  const start = item.scheduled_at ? new Date(item.scheduled_at) : null;
                  const startStr = start
                    ? start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "Today";

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-white border border-slate-200/90 shadow-xs p-5 flex flex-col justify-between hover:shadow-md transition-all group"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 max-w-[65%] truncate"
                            title={item.batchTitle}
                          >
                            <BookOpen className="h-3 w-3 shrink-0 text-slate-500" />
                            <span className="truncate">{item.batchTitle}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                            <Clock className="h-3 w-3 text-amber-600" />
                            Starts at {startStr}
                          </span>
                        </div>

                        <h3 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2 mb-1 group-hover:text-indigo-600 transition-colors">
                          {item.title}
                        </h3>

                        <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                          {item.subject && <span>{item.subject}</span>}
                          {item.faculty && <span>• {item.faculty}</span>}
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-400">
                          Scheduled today
                        </span>
                        <Link
                          to="/my-batch/$slug"
                          params={{ slug: item.batchSlug }}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-700 transition-colors flex items-center gap-1"
                        >
                          View Batch →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 3. Empty State if Selected Batch has no classes today */}
            {currentBatchLiveClasses.length === 0 && currentBatchUpcomingClasses.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 p-7 text-center flex flex-col items-center justify-center">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center mb-3 shadow-xs">
                  <Clock className="h-5 w-5 text-indigo-600" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm sm:text-base mb-1">
                  No classes scheduled today for {selectedBatch?.title}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mb-4">
                  Check back later or access all recorded lectures, notes, and DPPs for this batch.
                </p>
                <div className="flex items-center gap-3 flex-wrap justify-center">
                  {selectedBatch?.slug && (
                    <Link
                      to="/my-batch/$slug"
                      params={{ slug: selectedBatch.slug }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition-colors shadow-xs"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Open Batch Lectures</span>
                    </Link>
                  )}
                  {hasOtherBatchLive && (
                    <button
                      type="button"
                      onClick={() => {
                        const liveBatch = enrolledBatches.find((b) => batchLiveStatusMap.get(b.id));
                        if (liveBatch) setSelectedBatchId(liveBatch.id);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-50 border border-red-200 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100 transition-colors"
                    >
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-90" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
                      </span>
                      <span>Switch to Ongoing Live Class</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION: My Learning (High-Contrast Tinted Icon Containers) */}
      <div className="mb-10">
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-4 tracking-tight">My Learning</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Card 1: My Batches */}
          <Link
            to="/my-batches"
            className="bg-white dark:bg-slate-900/90 hover:bg-indigo-50/40 dark:hover:bg-slate-800/90 transition-all rounded-2xl p-5 border border-indigo-200/80 dark:border-indigo-500/25 shadow-xs flex flex-col justify-between group relative overflow-hidden"
          >
            <div>
              <div className="flex items-center justify-between mb-3.5">
                <div className="bg-indigo-100/90 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 w-12 h-12 rounded-xl flex items-center justify-center shadow-2xs">
                  <BookOpen className="h-6 w-6 text-indigo-700 dark:text-indigo-400" strokeWidth={2.2} />
                </div>
                {liveEnrolledClasses.length > 0 && (
                  <span className="relative overflow-hidden inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white live-badge-glow border border-red-300/40">
                    <span className="live-shimmer" />
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-95" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                    </span>
                    <Radio className="h-3 w-3" />
                    {liveEnrolledClasses.length} LIVE
                  </span>
                )}
              </div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base mb-1">
                {(cfg as any).my_batches_title || "My Batches"}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {(cfg as any).my_batches_desc || "View list of the batches in which you are enrolled"}
              </p>
            </div>
          </Link>

          {/* Card 2: Recent Learning */}
          <Link
            to="/dashboard"
            className="bg-white dark:bg-slate-900/90 hover:bg-amber-50/40 dark:hover:bg-slate-800/90 transition-all rounded-2xl p-5 border border-amber-200/80 dark:border-amber-500/25 shadow-xs flex flex-col justify-between group"
          >
            <div>
              <div className="bg-amber-100/90 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 w-12 h-12 rounded-xl flex items-center justify-center mb-3.5 shadow-2xs">
                <Clock className="h-6 w-6 text-amber-700 dark:text-amber-400" strokeWidth={2.2} />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base mb-1">
                {cfg.recent_learning_title || "Recent Learning"}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cfg.recent_learning_desc || "View your past learning history"}
              </p>
            </div>
          </Link>

          {/* Card 3: My Doubts */}
          <Link
            to="/my-doubts"
            className="bg-white dark:bg-slate-900/90 hover:bg-emerald-50/40 dark:hover:bg-slate-800/90 transition-all rounded-2xl p-5 border border-emerald-200/80 dark:border-emerald-500/25 shadow-xs flex flex-col justify-between group"
          >
            <div>
              <div className="bg-emerald-100/90 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 w-12 h-12 rounded-xl flex items-center justify-center mb-3.5 shadow-2xs">
                <MessageCircle className="h-6 w-6 text-emerald-700 dark:text-emerald-400" strokeWidth={2.2} />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base mb-1">
                {cfg.my_doubts_title || "My Doubts"}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cfg.my_doubts_desc || "View the list of your asked doubts in the lectures"}
              </p>
            </div>
          </Link>
        </div>
      </div>

      {/* SECTION: Explore */}
      <div className="mb-10">
        <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-4 tracking-tight">Explore</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Card 1: PDF Bank */}
          <Link
            to="/free-study-material"
            className="bg-white dark:bg-slate-900/90 hover:bg-sky-50/40 dark:hover:bg-slate-800/90 transition-all rounded-2xl p-5 border border-sky-200/80 dark:border-sky-500/25 shadow-xs flex flex-col justify-between group"
          >
            <div>
              <div className="bg-sky-100/90 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 w-12 h-12 rounded-xl flex items-center justify-center mb-3.5 shadow-2xs">
                <FileText className="h-6 w-6 text-sky-700 dark:text-sky-400" strokeWidth={2.2} />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base mb-1">
                {cfg.pdf_bank_title || "PDF Bank"}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cfg.pdf_bank_desc || "Download your Study PDFs from one place"}
              </p>
            </div>
          </Link>

          {/* Card 2: Bookmarks */}
          <Link
            to="/mock-tests"
            className="bg-white dark:bg-slate-900/90 hover:bg-purple-50/40 dark:hover:bg-slate-800/90 transition-all rounded-2xl p-5 border border-purple-200/80 dark:border-purple-500/25 shadow-xs flex flex-col justify-between group"
          >
            <div>
              <div className="bg-purple-100/90 dark:bg-purple-500/15 border border-purple-200 dark:border-purple-500/30 w-12 h-12 rounded-xl flex items-center justify-center mb-3.5 shadow-2xs">
                <Bookmark className="h-6 w-6 text-purple-700 dark:text-purple-400" strokeWidth={2.2} />
              </div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base mb-1">
                {cfg.bookmarks_title || "Bookmarks"}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {cfg.bookmarks_desc || "View the list of your saved questions."}
              </p>
            </div>
          </Link>
        </div>
      </div>

      {/* Gentle Explore Batches Prompt for New Students (only when 0 batches enrolled) */}
      {enrolledBatches.length === 0 && (
        <div className="mb-8 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">
              No batch yet? Looking for some batch?
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Explore structured live + recorded batches, class notes, and full CBT test series at your own pace.
            </p>
          </div>
          <Button asChild className="shrink-0 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-5 h-10 text-xs sm:text-sm">
            <Link to="/batches">Explore Batches →</Link>
          </Button>
        </div>
      )}

      {/* Promotional Banner Area */}
      <div className="mb-10 w-full overflow-hidden rounded-2xl bg-gradient-to-r from-red-600 to-red-800 relative shadow-sm text-white">
        <div className="absolute inset-0 opacity-20 pointer-events-none" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'60\' height=\'60\' viewBox=\'0 0 60 60\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cg fill=\'none\' fill-rule=\'evenodd\'%3E%3Cg fill=\'%23ffffff\' fill-opacity=\'1\'%3E%3Cpath d=\'M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")' }} />
        <div className="relative px-6 py-10 sm:px-12 flex flex-col items-center text-center">
           <div className="inline-block bg-yellow-400 text-yellow-900 text-xs font-bold px-3 py-1 rounded-full mb-4 uppercase tracking-widest shadow-sm">
             {cfg.banner_badge || "Enroll Now"}
           </div>
           <h2 className="text-3xl sm:text-4xl font-black uppercase tracking-wider mb-2">
             {cfg.banner_title_prefix || "Introducing"}
           </h2>
           <h3 className="text-4xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-red-200 mb-4">
             {cfg.banner_title_main || "SARVODAYA PRIME"}
           </h3>
           <p className="text-red-100 font-semibold mb-6 max-w-lg">
             {cfg.banner_subtitle || "TEST SERIES • DOUBTS • PREMIUM LECTURES"}
           </p>
           
           <div className="flex items-center gap-4">
              <Link to={cfg.banner_btn_link || "/batches"}>
                <button className="bg-white text-red-700 px-6 py-2.5 rounded-full font-bold shadow-lg hover:scale-105 transition-transform">
                  {cfg.banner_btn_text || "Explore Plan"}
                </button>
              </Link>
           </div>
        </div>
      </div>
      
      <div className="mt-8 text-right">
        <Button variant="ghost" onClick={handleSignOut} className="text-slate-500 hover:text-slate-700">
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}
