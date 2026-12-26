import { useMemo, useState } from "react";
import { z } from "zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import {
  Loader2, Trophy, Search, ArrowLeft, Award, Clock, Target, TrendingUp,
  TrendingDown, CheckCircle2, XCircle, MinusCircle, Flame, Sparkles,
  History, BarChart3, AlertTriangle, Zap, BookOpen, ExternalLink, Lightbulb,
  Bookmark, Share2, RotateCcw, ChevronDown,
} from "lucide-react";
import {
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, AreaChart, Area,
} from "recharts";
import { toast } from "sonner";
import { getCbtAttemptResult } from "@/lib/cbt.functions";
import { parseQuestionRichContent } from "@/lib/cbt-pyq-utils";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MathText } from "@/components/math-text";
import { cn, formatScore } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/cbt/$testId/result")({
  validateSearch: z.object({
    attempt: z.string().optional(),
    tab: z.enum(["overview", "solutions", "leaderboard"]).optional(),
    filter: z.enum(["all", "correct", "wrong", "unanswered", "bookmarked"]).optional(),
  }),
  component: ResultPage,
});

const OPTION_KEYS = ["a", "b", "c", "d"] as const;
const OPTION_FIELDS = { a: "option_a", b: "option_b", c: "option_c", d: "option_d" } as const;

function fmtDuration(seconds?: number | null) {
  const s = Math.max(0, Math.round(seconds ?? 0));
  if (s <= 0) return "—";
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

const SMALL_WORDS = new Set(["in", "of", "and", "the", "to", "for", "with", "by", "on", "at", "a", "an", "or", "vs"]);
const ACRONYM_MAP: Record<string, string> = {
  shm: "SHM",
  emi: "EMI",
  ac: "AC",
  dc: "DC",
  nlm: "NLM",
  com: "COM",
  goc: "GOC",
  iupac: "IUPAC",
  dna: "DNA",
  rna: "RNA",
  ph: "pH",
  emf: "EMF",
  pblock: "p-Block",
  sblock: "s-Block",
  dblock: "d-Block",
  fblock: "f-Block",
};

function formatTopicName(raw?: string | null): string {
  const s = (raw || "General").trim();
  if (!s) return "General";
  // Split only on spaced dash/en-dash/colon so hyphenated slugs stay intact as the chapter part
  const parts = s.split(/\s+[-–—]\s+|\s*:\s*/);
  return parts
    .map((part) => {
      const cleaned = part.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
      if (!cleaned) return "";
      const words = cleaned.split(" ");
      return words
        .map((w, idx) => {
          const lower = w.toLowerCase();
          if (ACRONYM_MAP[lower]) return ACRONYM_MAP[lower];
          if (idx > 0 && SMALL_WORDS.has(lower)) return lower;
          return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join(" ");
    })
    .filter(Boolean)
    .join(" — ");
}

function getVerdict(pct: number) {
  if (pct >= 85) return { label: "Outstanding Mastery", color: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30" };
  if (pct >= 70) return { label: "Strong Performance", color: "bg-indigo-500/20 text-indigo-200 border-indigo-400/30" };
  if (pct >= 50) return { label: "Solid Foundation", color: "bg-amber-500/20 text-amber-200 border-amber-400/30" };
  return { label: "Needs Focused Revision", color: "bg-rose-500/20 text-rose-200 border-rose-400/30" };
}

function ResultPage() {
  const { testId } = Route.useParams();
  const search = Route.useSearch();
  const fetchResult = useServerFn(getCbtAttemptResult);
  const [reviewFilter, setReviewFilter] = useState<"wrong" | "all" | "correct" | "unanswered" | "bookmarked">(
    search?.filter ?? "all",
  );
  const [activeTab, setActiveTab] = useState<"overview" | "solutions" | "leaderboard">(
    search?.tab ?? "overview",
  );
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [topicFilter, setTopicFilter] = useState<string>("all");
  const [expandedSubjects, setExpandedSubjects] = useState<Set<string>>(() => new Set());
  const [showQualityOverlay, setShowQualityOverlay] = useState(true);
  const [langMode, setLangModeState] = useState<"both" | "en" | "hi">(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("sarvodaya_cbt_lang");
        if (saved === "en" || saved === "hi" || saved === "both") return saved;
      } catch {}
    }
    return "both";
  });
  const setLangMode = (m: "both" | "en" | "hi") => {
    setLangModeState(m);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("sarvodaya_cbt_lang", m);
      } catch {}
    }
  };
  const bookmarkStorageKey = `cbt_bookmarks_${testId}`;
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const saved = localStorage.getItem(bookmarkStorageKey);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  const toggleBookmark = (qid: string) => {
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      try {
        localStorage.setItem(bookmarkStorageKey, JSON.stringify(Array.from(next)));
      } catch {}
      return next;
    });
  };

  const toggleSubjectAccordion = (subj: string) => {
    setExpandedSubjects((prev) => {
      const next = new Set(prev);
      if (next.has(subj)) next.delete(subj);
      else next.add(subj);
      return next;
    });
  };

  const { data: latestAttemptId, isLoading: findingAttempt } = useQuery({
    queryKey: ["cbt-latest-attempt", testId],
    enabled: !search?.attempt,
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return null;
      const { data } = await supabase
        .from("cbt_attempts")
        .select("id")
        .eq("test_id", testId)
        .eq("user_id", userData.user.id)
        .eq("status", "submitted")
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data?.id ?? null;
    },
  });

  const effectiveAttemptId = search?.attempt || latestAttemptId;

  const { data: rawData, isLoading, error } = useQuery({
    queryKey: ["cbt-result", effectiveAttemptId],
    enabled: !!effectiveAttemptId,
    staleTime: 1000 * 60 * 10,
    queryFn: () => fetchResult({ data: { attempt_id: effectiveAttemptId! } }),
  });

  const data = rawData && !("results_pending" in rawData && rawData.results_pending)
    ? (rawData as Exclude<NonNullable<typeof rawData>, { results_pending: true }>)
    : null;

  const splitSubjectTopic = (rawTopic?: string | null) => {
    const t = (rawTopic || "General").trim();
    const parts = t.split(/\s+[-–—]\s+|\s*:\s*/);
    if (parts.length >= 2) {
      return {
        subject: formatTopicName(parts[0].trim()),
        topic: formatTopicName(parts.slice(1).join(" - ").trim()),
      };
    }
    const formatted = formatTopicName(t);
    return { subject: formatted, topic: formatted };
  };

  const subjectsList = useMemo(() => {
    const s = new Set<string>();
    ((data?.all_answers ?? []) as any[]).forEach((q) => s.add(splitSubjectTopic(q.topic).subject));
    return Array.from(s);
  }, [data?.all_answers]);

  const topicsList = useMemo(() => {
    const s = new Set<string>();
    ((data?.all_answers ?? []) as any[]).forEach((q) => {
      const parsed = splitSubjectTopic(q.topic);
      if (subjectFilter === "all" || parsed.subject === subjectFilter) {
        s.add(parsed.topic);
      }
    });
    return Array.from(s);
  }, [data?.all_answers, subjectFilter]);

  const filteredQuestions = useMemo(() => {
    let list = (data?.all_answers ?? []) as any[];
    if (subjectFilter !== "all") {
      list = list.filter((q) => splitSubjectTopic(q.topic).subject === subjectFilter);
    }
    if (topicFilter !== "all") {
      list = list.filter((q) => splitSubjectTopic(q.topic).topic === topicFilter);
    }
    if (reviewFilter === "all") return list;
    if (reviewFilter === "correct") return list.filter((q) => q.is_correct);
    if (reviewFilter === "unanswered") return list.filter((q) => !q.selected_option);
    if (reviewFilter === "bookmarked") return list.filter((q) => bookmarkedIds.has(q.question_id) || q.is_bookmarked);
    return list.filter((q) => !q.is_correct && !!q.selected_option);
  }, [data?.all_answers, reviewFilter, subjectFilter, topicFilter, bookmarkedIds]);

  function downloadCertificate() {
    if (!data) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 700;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bg = ctx.createLinearGradient(0, 0, 1000, 700);
    bg.addColorStop(0, "#fffdf7");
    bg.addColorStop(1, "#fef3e2");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1000, 700);

    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, 952, 652);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 42, 916, 616);

    ctx.textAlign = "center";
    ctx.fillStyle = "#92400e";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("SARVODAYA ADHYETA", 500, 110);

    ctx.fillStyle = "#78350f";
    ctx.font = "bold 40px serif";
    ctx.fillText("Certificate of Achievement", 500, 175);

    ctx.font = "18px sans-serif";
    ctx.fillStyle = "#57534e";
    ctx.fillText("This certifies that", 500, 240);

    ctx.font = "bold 44px serif";
    ctx.fillStyle = "#1c1917";
    ctx.fillText(data.student_name, 500, 305);

    ctx.font = "18px sans-serif";
    ctx.fillStyle = "#57534e";
    ctx.fillText("has successfully completed the test", 500, 350);

    ctx.font = "bold 26px sans-serif";
    ctx.fillStyle = "#b45309";
    ctx.fillText(`"${data.attempt.test?.title ?? "CBT Test"}"`, 500, 395);

    ctx.font = "bold 22px sans-serif";
    ctx.fillStyle = "#1c1917";
    ctx.fillText(
      `Score: ${formatScore(data.attempt.score)} / ${data.attempt.max_score}   •   Rank #${data.rank} of ${data.total_participants}`,
      500, 445,
    );

    ctx.font = "14px sans-serif";
    ctx.fillStyle = "#78716c";
    ctx.fillText(
      new Date(data.attempt.submitted_at ?? Date.now()).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }),
      500, 600,
    );

    const link = document.createElement("a");
    link.download = `Certificate-${data.student_name.replace(/\s+/g, "-")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success("Certificate downloaded");
  }

  if (findingAttempt || isLoading) {
    return (
      <Section>
        <div className="flex flex-col items-center justify-center gap-3 py-24">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <p className="text-xs font-medium text-muted-foreground">Building your detailed performance analysis…</p>
        </div>
      </Section>
    );
  }

  if (error || !rawData) {
    return (
      <Section>
        <div className="mx-auto max-w-md glass-strong rounded-3xl p-10 text-center">
          <h1 className="text-xl font-bold">Result not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">{(error as Error)?.message}</p>
          <Link to="/dashboard" className="mt-6 inline-block text-sm font-medium text-primary">Back to dashboard</Link>
        </div>
      </Section>
    );
  }

  if ("results_pending" in rawData && rawData.results_pending) {
    const pending = rawData as any;
    const submittedDate = pending.attempt?.submitted_at
      ? new Date(pending.attempt.submitted_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
      : null;
    return (
      <Section>
        <div className="mx-auto max-w-2xl rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/80 via-background to-indigo-50/50 p-8 text-center shadow-lg dark:border-amber-900/40 dark:from-amber-950/30 dark:via-background dark:to-indigo-950/20">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300">
            <Clock className="h-8 w-8" />
          </div>
          <Badge className="mb-3 border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
            Result Awaited • To Be Declared by Admin
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Test Submitted Successfully!
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {pending.test?.title || "Scholarship / Mock Test"}
          </p>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-foreground/80">
            {pending.test?.result_declaration_note ||
              "Your responses have been safely recorded. Marks, All-India Rank, and detailed solutions will be visible here as soon as the admin declares the official result."}
          </p>

          <div className="mx-auto mt-6 grid max-w-md grid-cols-3 gap-3 rounded-2xl border border-border/60 bg-background/80 p-4 text-left">
            <div>
              <div className="text-[11px] text-muted-foreground">Total Questions</div>
              <div className="mt-0.5 text-lg font-bold">{pending.attempt?.total_questions ?? "—"}</div>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Attempted</div>
              <div className="mt-0.5 text-lg font-bold text-emerald-600">{pending.attempt?.attempted_count ?? 0}</div>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Unanswered</div>
              <div className="mt-0.5 text-lg font-bold text-muted-foreground">{pending.attempt?.unanswered_count ?? 0}</div>
            </div>
          </div>

          {submittedDate && (
            <p className="mt-3 text-xs text-muted-foreground">Submitted on {submittedDate}</p>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button
              variant="outline"
              onClick={() => window.location.reload()}
              className="gap-2"
            >
              <RotateCcw className="h-4 w-4" /> Check Result Status
            </Button>
            <Link to="/dashboard">
              <Button className="gap-2">
                <ArrowLeft className="h-4 w-4" /> Back to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </Section>
    );
  }

  if (!data) return null;

  const a = data.attempt;
  const analytics = data.analytics;
  const track = data.track_record;
  const percent = analytics?.percentage ?? (a.max_score > 0 ? Math.round((a.score / a.max_score) * 1000) / 10 : 0);
  const verdict = getVerdict(percent);
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - Math.min(100, Math.max(0, percent)) / 100);

  const pieData = [
    { name: "Correct", value: Number(a.correct_count ?? 0), color: "#10b981" },
    { name: "Wrong", value: Number(a.wrong_count ?? 0), color: "#f43f5e" },
    { name: "Unanswered", value: Number(a.unanswered_count ?? 0), color: "#64748b" },
  ].filter((d) => d.value > 0);

  const topicChartData = (analytics?.topic_stats ?? []).map((t: any) => ({
    topic: formatTopicName(t.topic),
    Correct: t.correct,
    Wrong: t.wrong,
    Skipped: t.unanswered,
    Accuracy: t.accuracy,
  }));

  const trendChartData = (track?.history ?? []).map((h: any, idx: number) => ({
    name: h.test_title.length > 14 ? `${h.test_title.slice(0, 14)}…` : h.test_title,
    fullTitle: h.test_title,
    attemptNum: `#${idx + 1}`,
    Percentage: h.percentage,
    Accuracy: h.accuracy,
    Score: h.score,
    Max: h.max_score,
  }));

  const wrongOnlyCount = (data.all_answers ?? []).filter((q: any) => !q.is_correct && !!q.selected_option).length;
  const skippedOnlyCount = (data.all_answers ?? []).filter((q: any) => !q.selected_option).length;
  const correctOnlyCount = (data.all_answers ?? []).filter((q: any) => q.is_correct).length;

  return (
    <Section>
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" /> Dashboard
            </Link>
            <span className="text-muted-foreground/50">/</span>
            <Link to="/mock-tests" className="text-sm text-muted-foreground hover:text-foreground">
              Mock Tests
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full"
              onClick={() => {
                setActiveTab("solutions");
                setReviewFilter("wrong");
              }}
            >
              <Search className="h-3.5 w-3.5" /> Mistakes Review
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-full"
              onClick={() => setActiveTab("leaderboard")}
            >
              <Trophy className="h-3.5 w-3.5 text-amber-500" /> Leaderboard
            </Button>
            <Button onClick={downloadCertificate} size="sm" className="gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600 border-0">
              <Award className="h-3.5 w-3.5" /> Certificate
            </Button>
            <Button variant="outline" size="sm" asChild className="rounded-full">
              <Link to="/batches">Explore Batches</Link>
            </Button>
          </div>
        </div>

        {/* 1. HERO PERFORMANCE BANNER (MathonGo / Quizrr Flagship Style) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl border border-slate-700/60 bg-gradient-to-br from-[#0A1120] via-[#101C36] to-[#090F1D] p-6 sm:p-8 text-white shadow-[0_24px_60px_-20px_rgba(10,17,32,0.55)] ring-1 ring-white/5"
        >
          <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 -bottom-24 h-72 w-72 rounded-full bg-amber-400/12 blur-3xl" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/40 to-transparent" />

          <div className="relative grid gap-7 lg:grid-cols-[1.2fr_1fr] lg:items-center">
            <div className="space-y-3.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-indigo-200">
                  <Sparkles className="h-3 w-3 text-amber-400" /> Performance Report
                </span>
                <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold", verdict.color)}>
                  {verdict.label}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold",
                    (analytics as any)?.cutoff_cleared !== false
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                      : "border-rose-400/35 bg-rose-500/15 text-rose-200",
                  )}
                >
                  {(analytics as any)?.cutoff_cleared !== false
                    ? `Cutoff Cleared (≥ ${formatScore((analytics as any)?.cutoff_marks ?? 0)})`
                    : `Missed Cutoff by ${formatScore((analytics as any)?.cutoff_diff ?? 0)}`}
                </span>
              </div>

              <h1 className="text-xl sm:text-[26px] font-extrabold tracking-tight text-white leading-snug">
                {a.test?.title ?? "CBT Test"}
              </h1>

              <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span>Student: <strong className="text-white">{data.student_name}</strong></span>
                <span className="text-slate-500">•</span>
                <span>{new Date(a.submitted_at ?? Date.now()).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                {(data as any)?.is_reattempt && (
                  <span className="inline-flex items-center rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                    Re-attempt · Rank Locked (#{data.rank})
                  </span>
                )}
                {track?.score_delta_percent != null && (
                  <span className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                    track.score_delta_percent >= 0
                      ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
                      : "border-rose-400/30 bg-rose-500/15 text-rose-300",
                  )}>
                    {track.score_delta_percent >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {track.score_delta_percent >= 0 ? "+" : ""}{track.score_delta_percent}% vs last
                  </span>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => setActiveTab("solutions")}
                  className="rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold shadow-md shadow-indigo-500/25"
                >
                  <BookOpen className="h-3.5 w-3.5 mr-1.5" /> Solutions
                </Button>
                {Number(a.wrong_count ?? 0) > 0 && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setActiveTab("solutions");
                      setReviewFilter("wrong");
                    }}
                    className="rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold shadow-md shadow-rose-500/25"
                  >
                    <XCircle className="h-3.5 w-3.5 mr-1.5" /> Review Wrong ({a.wrong_count})
                  </Button>
                )}
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
                >
                  <Link to="/cbt/$testId" params={{ testId }}>
                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Re-attempt
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
                  onClick={() => {
                    const msg = `I scored ${formatScore(a.score)}/${a.max_score} (Rank #${data.rank}, ${analytics?.percentile ?? 100}%ile) in ${a.test?.title ?? "CBT Mock Test"} on Sarvodaya Adhyeta!`;
                    if (navigator.share) {
                      navigator.share({ title: "CBT Scorecard", text: msg, url: window.location.href }).catch(() => {});
                    } else if (navigator.clipboard) {
                      navigator.clipboard.writeText(`${msg} ${window.location.href}`);
                      toast.success("Scorecard summary copied to clipboard!");
                    }
                  }}
                >
                  <Share2 className="h-3.5 w-3.5 mr-1.5" /> Share
                </Button>
              </div>
            </div>

            <div className="relative flex flex-col sm:flex-row items-center gap-4 lg:justify-end">
              <div className="relative flex h-28 w-28 items-center justify-center">
                <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112">
                  <circle cx="56" cy="56" r={ringRadius} stroke="rgba(255,255,255,0.12)" strokeWidth="9" fill="none" />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    stroke="url(#scoreRingGrad)"
                    strokeWidth="9"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                  <defs>
                    <linearGradient id="scoreRingGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#34d399" />
                      <stop offset="100%" stopColor="#818cf8" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-extrabold text-white tabular-nums">{percent}%</span>
                  <span className="text-[10px] uppercase tracking-wider text-slate-300">Score %</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 w-full sm:w-auto">
                <div className="min-w-[116px] rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 backdrop-blur-md">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-300 whitespace-nowrap">Total Score</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-white tabular-nums leading-none">
                    {formatScore(a.score)}<span className="text-xs font-medium text-slate-400 ml-0.5">/{a.max_score}</span>
                  </div>
                  <div className="mt-1.5 text-[10px] font-medium text-emerald-300 whitespace-nowrap">
                    {a.correct_count} ✓ · {a.wrong_count} ✗
                  </div>
                </div>
                <div className="min-w-[120px] rounded-2xl border border-amber-400/35 bg-gradient-to-br from-amber-500/20 to-orange-500/10 px-4 py-3.5 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-amber-200 whitespace-nowrap">AIR &amp; %ile</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-amber-300 tabular-nums leading-none">
                    #{data.rank}<span className="text-xs font-medium text-amber-200/75 ml-0.5">/{data.total_participants}</span>
                  </div>
                  <div className="mt-1.5 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
                    {analytics?.percentile ?? 100}%ile
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 min-w-[132px] rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3.5 backdrop-blur-md">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-300 whitespace-nowrap">Accuracy</div>
                  <div className="mt-1.5 text-2xl font-extrabold text-sky-300 tabular-nums leading-none">
                    {analytics?.accuracy_percent ?? 0}%
                  </div>
                  <div className="mt-1.5 text-[10px] font-medium text-slate-300 whitespace-nowrap tabular-nums">
                    {a.correct_count + a.wrong_count}/{a.total_questions} Qs · {fmtDuration(analytics?.time_taken_seconds)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* 3 INSTANT-SWITCH TABS */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-background/80 p-1.5 shadow-2xs">
          {[
            { id: "overview", label: "Overview & Comparison", icon: BarChart3 },
            { id: "solutions", label: `Step-by-Step Solutions (${data.all_answers?.length ?? 0})`, icon: BookOpen },
            { id: "leaderboard", label: `AIR Leaderboard (#${data.rank})`, icon: Trophy },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={cn(
                  "flex-1 min-w-[150px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold transition cursor-pointer",
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === "overview" && (
          <>
        {/* Mathongo-Style Time, Speed & Pain-Area Matrix */}
        {(() => {
          const answersList = (data.all_answers ?? []) as any[];
          let fastCorrect = 0;
          let slowCorrect = 0;
          let rushWrong = 0;
          let conceptualWrong = 0;
          let timeCorrect = 0;
          let timeWrong = 0;
          let timeSkipped = 0;
          for (const ans of answersList) {
            const sec = Number(ans.time_spent_seconds ?? 0);
            if (!ans.selected_option) {
              timeSkipped += sec;
              continue;
            }
            if (ans.is_correct) {
              timeCorrect += sec;
              if (sec <= 45) fastCorrect++;
              else slowCorrect++;
            } else {
              timeWrong += sec;
              if (sec > 0 && sec <= 25) rushWrong++;
              else conceptualWrong++;
            }
          }
          const totalTrackedSec = Math.max(1, timeCorrect + timeWrong + timeSkipped);
          const hasTrackedTime = timeCorrect + timeWrong + timeSkipped > 0;
          const painTopics = (analytics?.topic_stats ?? [])
            .filter((t: any) => t.accuracy < 60)
            .sort((a: any, b: any) => a.accuracy - b.accuracy)
            .slice(0, 4);
          const avgSecPerQ =
            (a.correct_count + a.wrong_count) > 0
              ? Math.round((analytics?.time_taken_seconds ?? 0) / (a.correct_count + a.wrong_count))
              : 0;

          return (
            <div className="glass-strong rounded-3xl border border-slate-200 dark:border-slate-800 border-t-[3px] border-t-[#14212E] bg-white dark:bg-slate-950 p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-indigo-500" />
                    Deep Attempt &amp; Time Diagnostics
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Speed vs Accuracy quadrant • Potential score without negative marks:{" "}
                    <strong className="text-emerald-600">{formatScore(analytics?.positive_marks ?? a.score)}</strong>
                    {avgSecPerQ > 0 ? ` • Avg ${avgSecPerQ}s/Q` : ""}
                  </p>
                </div>
                {Number(a.wrong_count ?? 0) > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActiveTab("solutions");
                      setReviewFilter("wrong");
                    }}
                    className="rounded-xl text-xs font-bold border-rose-500/30 text-rose-600 hover:bg-rose-500/10"
                  >
                    Fix {a.wrong_count} Mistakes →
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  {
                    label: "Fast & Correct",
                    val: fastCorrect,
                    sub: "≤ 45s per question",
                    cls: "border-emerald-500/25 bg-emerald-500/10 hover:border-emerald-500/50",
                    tCls: "text-emerald-700 dark:text-emerald-300",
                    vCls: "text-emerald-600",
                  },
                  {
                    label: "Slow & Correct",
                    val: slowCorrect,
                    sub: "> 45s (speed up)",
                    cls: "border-sky-500/25 bg-sky-500/10 hover:border-sky-500/50",
                    tCls: "text-sky-700 dark:text-sky-300",
                    vCls: "text-sky-600",
                  },
                  {
                    label: "Rush Mistakes",
                    val: rushWrong,
                    sub: "Wrong in ≤ 25s",
                    cls: "border-amber-500/25 bg-amber-500/10 hover:border-amber-500/50",
                    tCls: "text-amber-700 dark:text-amber-300",
                    vCls: "text-amber-600",
                  },
                  {
                    label: "Concept Gaps",
                    val: conceptualWrong,
                    sub: "Needs revision",
                    cls: "border-rose-500/25 bg-rose-500/10 hover:border-rose-500/50",
                    tCls: "text-rose-700 dark:text-rose-300",
                    vCls: "text-rose-600",
                  },
                ].map((qCard) => {
                  const attemptedTotal = Math.max(1, a.correct_count + a.wrong_count);
                  const pctShare = Math.round((qCard.val / attemptedTotal) * 100);
                  return (
                    <div
                      key={qCard.label}
                      className={`rounded-2xl border p-3.5 transition-all hover:shadow-md ${qCard.cls}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className={`text-[11px] font-bold ${qCard.tCls}`}>{qCard.label}</span>
                        <span className="rounded-full bg-background/70 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-muted-foreground">
                          {pctShare}%
                        </span>
                      </div>
                      <div className={`mt-1 text-2xl font-black tabular-nums ${qCard.vCls}`}>{qCard.val}</div>
                      <div className="text-[10px] text-muted-foreground">{qCard.sub}</div>
                    </div>
                  );
                })}
              </div>

              {/* Rank-Booster Recovery Plan */}
              <div className="grid gap-3 sm:grid-cols-3 pt-1">
                <div className="rounded-2xl border border-indigo-200/70 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">If Rush Mistakes Fixed</div>
                  <div className="mt-1 text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {formatScore(Math.min(Number(a.max_score ?? 0), (analytics?.positive_marks ?? a.score) + rushWrong * (a.test?.marks_per_question ?? 1)))}
                    <span className="text-xs font-semibold text-muted-foreground"> / {a.max_score}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Without negatives: {formatScore(analytics?.positive_marks ?? a.score)} marks
                  </p>
                </div>
                <div className="rounded-2xl border border-rose-200/70 bg-rose-50/50 dark:bg-rose-950/25 p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600">Top Priority Topic</div>
                  <div className="mt-1 text-sm font-black text-slate-900 dark:text-white truncate">
                    {painTopics[0]?.topic ? formatTopicName(painTopics[0].topic) : "Keep up great balance!"}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {painTopics[0] ? `Accuracy: ${painTopics[0].accuracy}% — revise formulas first` : "No weak topic below 60%"}
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">Coach Takeaway</div>
                  <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug">
                    {rushWrong >= conceptualWrong && rushWrong > 0
                      ? `Slow down slightly — ${rushWrong} wrong answers took ≤25s each.`
                      : conceptualWrong > 0
                        ? `Focus on revising core concepts for ${conceptualWrong} missed questions.`
                        : "Great control! Now push attempt count for a higher rank."}
                  </p>
                </div>
              </div>

              {hasTrackedTime && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-foreground">Quality of Time Spent</span>
                    <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                      <span className="text-emerald-600 font-semibold">Correct: {fmtDuration(timeCorrect)} ({Math.round((timeCorrect / totalTrackedSec) * 100)}%)</span>
                      <span className="text-rose-600 font-semibold">Wrong: {fmtDuration(timeWrong)} ({Math.round((timeWrong / totalTrackedSec) * 100)}%)</span>
                      <span className="font-semibold">Skipped: {fmtDuration(timeSkipped)} ({Math.round((timeSkipped / totalTrackedSec) * 100)}%)</span>
                    </div>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div style={{ width: `${(timeCorrect / totalTrackedSec) * 100}%` }} className="bg-emerald-500" />
                    <div style={{ width: `${(timeWrong / totalTrackedSec) * 100}%` }} className="bg-rose-500" />
                    <div style={{ width: `${(timeSkipped / totalTrackedSec) * 100}%` }} className="bg-slate-400" />
                  </div>
                </div>
              )}

              {painTopics.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-600 flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" /> Pain Areas:
                  </span>
                  {painTopics.map((pt: any) => (
                    <span
                      key={pt.topic}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300"
                    >
                      {formatTopicName(pt.topic)} ({pt.accuracy}%)
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* 2. SCORE ANATOMY & PEER BENCHMARKS */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-strong rounded-2xl border border-border/60 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Marks Anatomy</span>
              <Zap className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-emerald-600">+{formatScore(analytics?.positive_marks ?? 0)}</span>
              {(analytics?.negative_marks_lost ?? 0) > 0 && (
                <span className="text-sm font-semibold text-rose-500">−{formatScore(analytics.negative_marks_lost)} neg</span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              +{a.test?.marks_per_question ?? 1}/correct · {a.test?.negative_marking ? `−${a.test?.negative_marks}/wrong` : "No negative marking"}
            </p>
          </div>

          <div className="glass-strong rounded-2xl border border-border/60 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Accuracy & Attempt</span>
              <Target className="h-4 w-4 text-indigo-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-indigo-600">{analytics?.accuracy_percent ?? 0}%</span>
              <span className="text-xs text-muted-foreground">accuracy</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.min(100, analytics?.accuracy_percent ?? 0)}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Attempted {analytics?.attempt_rate_percent ?? 0}% ({a.correct_count + a.wrong_count}/{a.total_questions} Qs)
            </p>
          </div>

          <div className="glass-strong rounded-2xl border border-border/60 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Peer Comparison</span>
              <Trophy className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Topper Score</span>
                <span className="font-bold text-amber-600">{formatScore(analytics?.topper_score ?? a.score)} / {a.max_score}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Class Average</span>
                <span className="font-semibold">{formatScore(analytics?.avg_score ?? a.score)} / {a.max_score}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Topper Accuracy</span>
                <span className="font-semibold">{analytics?.topper_accuracy ?? 0}% (Avg {analytics?.avg_accuracy ?? 0}%)</span>
              </div>
            </div>
          </div>

          <div className="glass-strong rounded-2xl border border-border/60 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Speed vs Topper</span>
              <Clock className="h-4 w-4 text-sky-500" />
            </div>
            <div className="mt-2 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Your Time</span>
                <span className="font-bold text-sky-600">{fmtDuration(analytics?.time_taken_seconds)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Topper Time</span>
                <span className="font-semibold">{fmtDuration(analytics?.topper_time_seconds)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Class Avg Time</span>
                <span className="font-semibold">{fmtDuration(analytics?.avg_time_taken_seconds)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. INTERACTIVE ANALYTICS CHARTS */}
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="glass-strong rounded-3xl border border-border/60 p-5">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" /> Answer Breakdown
            </h2>
            <p className="text-xs text-muted-foreground mb-2">{a.total_questions} total questions</p>
            <div className="relative h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData.length > 0 ? pieData : [{ name: "No Data", value: 1, color: "#94a3b8" }]}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={76}
                    paddingAngle={4}
                  >
                    {(pieData.length > 0 ? pieData : [{ name: "No Data", value: 1, color: "#94a3b8" }]).map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold">{a.correct_count}/{a.total_questions}</span>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Correct</span>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl bg-emerald-500/10 py-2">
                <div className="font-bold text-emerald-600">{a.correct_count}</div>
                <div className="text-[10px] text-muted-foreground">Correct</div>
              </div>
              <div className="rounded-xl bg-rose-500/10 py-2">
                <div className="font-bold text-rose-600">{a.wrong_count}</div>
                <div className="text-[10px] text-muted-foreground">Wrong</div>
              </div>
              <div className="rounded-xl bg-muted/60 py-2">
                <div className="font-bold text-muted-foreground">{a.unanswered_count}</div>
                <div className="text-[10px] text-muted-foreground">Skipped</div>
              </div>
            </div>
          </div>

          <div className="glass-strong rounded-3xl border border-border/60 p-5">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" /> Score Distribution
            </h2>
            <p className="text-xs text-muted-foreground mb-2">Where you stand among {data.total_participants} students</p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.score_distribution ?? []}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                  <XAxis dataKey="range" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(val: any) => [`${val} student(s)`, "Count"]} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {(analytics?.score_distribution ?? []).map((entry: any, idx: number) => (
                      <Cell key={idx} fill={entry.isMe ? "#6366f1" : "#94a3b8"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 flex items-center justify-center gap-4 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" /> Your Bracket</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-400" /> Peers</span>
            </div>
          </div>

          <div className="glass-strong rounded-3xl border border-border/60 p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Flame className="h-4 w-4 text-orange-500" /> Strong & Weak Zones
              </h2>
              <p className="text-xs text-muted-foreground mb-3">Actionable insights from your attempt</p>

              <div className="space-y-3">
                {analytics?.strongest_topic && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Strongest Topic</span>
                      <Badge className="bg-emerald-600 text-white text-[10px]">{analytics.strongest_topic.accuracy}% Acc</Badge>
                    </div>
                    <div className="mt-1 font-bold text-sm">{formatTopicName(analytics.strongest_topic.topic)}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {analytics.strongest_topic.correct} correct · {formatScore(analytics.strongest_topic.marksObtained)}/{analytics.strongest_topic.maxMarks} marks
                    </div>
                  </div>
                )}

                {analytics?.weakest_topic && (
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" /> Focus Area
                      </span>
                      <Badge variant="destructive" className="text-[10px]">{analytics.weakest_topic.accuracy}% Acc</Badge>
                    </div>
                    <div className="mt-1 font-bold text-sm">{formatTopicName(analytics.weakest_topic.topic)}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {analytics.weakest_topic.wrong} wrong, {analytics.weakest_topic.unanswered} skipped — revise key concepts here!
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                    <div className="text-[10px] font-bold uppercase text-amber-700">Overtime Mistakes (&gt;90s)</div>
                    <div className="mt-1 text-lg font-extrabold text-amber-800">{(analytics as any)?.overtime_mistakes_count ?? 0}</div>
                  </div>
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
                    <div className="text-[10px] font-bold uppercase text-rose-700">Silly Mistakes (&lt;15s)</div>
                    <div className="mt-1 text-lg font-extrabold text-rose-800">{(analytics as any)?.silly_mistakes_count ?? 0}</div>
                  </div>
                </div>
              </div>
            </div>

            <Button
              variant="secondary"
              className="mt-4 w-full gap-2 rounded-xl text-xs"
              onClick={() => {
                setActiveTab("solutions");
                setReviewFilter("wrong");
              }}
            >
              <BookOpen className="h-3.5 w-3.5" /> Review Wrong Questions ({data.mistakes.length})
            </Button>
          </div>
        </div>

        {/* 4. QUIZRR-STYLE INLINE HEAT-BAR SUBJECT BREAKDOWN & ACCORDIONS */}
        {(analytics?.topic_stats?.length ?? 0) > 0 && (
          <div className="glass-strong rounded-3xl border border-slate-200 dark:border-slate-800 border-t-[3px] border-t-[#0F172A] bg-white dark:bg-slate-950 p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold tracking-tight">Subject-Wise Performance</h2>
                <p className="text-xs text-muted-foreground">Inline heat-bars show score &amp; accuracy density at a glance — click any subject to expand topics</p>
              </div>
            </div>

            {(() => {
              const grouped = new Map<string, { subject: string; topics: any[]; marks: number; maxMarks: number; correct: number; wrong: number; total: number; timeSec: number }>();
              const timeBySubject = new Map<string, number>();
              ((data.all_answers ?? []) as any[]).forEach((ans) => {
                const { subject } = splitSubjectTopic(ans.topic);
                timeBySubject.set(subject, (timeBySubject.get(subject) ?? 0) + (Number(ans.time_spent_seconds) || 0));
              });

              (analytics?.topic_stats ?? []).forEach((t: any) => {
                const { subject, topic } = splitSubjectTopic(t.topic);
                const cur = grouped.get(subject) ?? {
                  subject,
                  topics: [],
                  marks: 0,
                  maxMarks: 0,
                  correct: 0,
                  wrong: 0,
                  total: 0,
                  timeSec: timeBySubject.get(subject) ?? 0,
                };
                cur.topics.push({ ...t, shortTopic: topic });
                cur.marks += Number(t.marksObtained) || 0;
                cur.maxMarks += Number(t.maxMarks) || 0;
                cur.correct += Number(t.correct) || 0;
                cur.wrong += Number(t.wrong) || 0;
                cur.total += Number(t.total) || 0;
                grouped.set(subject, cur);
              });

              const subjectList = Array.from(grouped.values());
              const getSubjectAccent = (name: string) => {
                const n = name.toLowerCase();
                if (n.includes("phys")) return { bg: "rgba(16, 185, 129, 0.14)", bar: "#10b981", text: "text-emerald-700 dark:text-emerald-300" };
                if (n.includes("chem")) return { bg: "rgba(245, 158, 11, 0.16)", bar: "#f59e0b", text: "text-amber-700 dark:text-amber-300" };
                if (n.includes("math")) return { bg: "rgba(59, 130, 246, 0.14)", bar: "#3b82f6", text: "text-blue-700 dark:text-blue-300" };
                return { bg: "rgba(99, 102, 241, 0.14)", bar: "#6366f1", text: "text-indigo-700 dark:text-indigo-300" };
              };

              return (
                <>
                  {/* Quizrr Inline Heat-Bar Summary Table */}
                  <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800">
                    <table className="w-full min-w-[540px] text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/70 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5">Subject</th>
                          <th className="px-4 py-2.5">Score (Heat-Bar)</th>
                          <th className="px-4 py-2.5">Accuracy</th>
                          <th className="px-4 py-2.5 text-center">✓ / ✗ / Total</th>
                          <th className="px-4 py-2.5 text-right">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {subjectList.map((sub) => {
                          const attempted = sub.correct + sub.wrong;
                          const acc = attempted > 0 ? Math.round((sub.correct / attempted) * 100) : 0;
                          const scorePct = sub.maxMarks > 0 ? Math.max(0, Math.min(100, Math.round((sub.marks / sub.maxMarks) * 100))) : 0;
                          const accent = getSubjectAccent(sub.subject);
                          return (
                            <tr
                              key={sub.subject}
                              onClick={() => toggleSubjectAccordion(sub.subject)}
                              className="cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition"
                            >
                              <td className="px-4 py-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {sub.subject}
                              </td>
                              <td className="px-4 py-2">
                                <div className="relative rounded-lg overflow-hidden bg-slate-100/70 dark:bg-slate-800/40 px-2.5 py-1.5">
                                  <div
                                    className="pointer-events-none absolute inset-y-0 left-0 transition-all"
                                    style={{
                                      width: `${scorePct}%`,
                                      background: accent.bg,
                                      borderRight: scorePct > 0 ? `2px solid ${accent.bar}` : "none",
                                    }}
                                  />
                                  <span className={cn("relative font-bold tabular-nums", accent.text)}>
                                    {formatScore(sub.marks)} / {sub.maxMarks}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-2">
                                <div className="relative rounded-lg overflow-hidden bg-slate-100/70 dark:bg-slate-800/40 px-2.5 py-1.5">
                                  <div
                                    className="pointer-events-none absolute inset-y-0 left-0 transition-all"
                                    style={{
                                      width: `${acc}%`,
                                      background: "rgba(99, 102, 241, 0.14)",
                                      borderRight: acc > 0 ? "2px solid #6366f1" : "none",
                                    }}
                                  />
                                  <span className="relative font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                                    {acc}%
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-center tabular-nums whitespace-nowrap">
                                <span className="text-emerald-600 font-bold">{sub.correct}</span>
                                <span className="text-slate-300 mx-1">/</span>
                                <span className="text-rose-600 font-bold">{sub.wrong}</span>
                                <span className="text-slate-300 mx-1">/</span>
                                <span className="text-slate-600 dark:text-slate-300 font-semibold">{sub.total}</span>
                              </td>
                              <td className="px-4 py-3 text-right font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {fmtDuration(sub.timeSec)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Collapsible Topic Accordions */}
                  <div className="space-y-3">
                  {subjectList.map((sub) => {
                    const attempted = sub.correct + sub.wrong;
                    const acc = attempted > 0 ? Math.round((sub.correct / attempted) * 100) : 0;
                    const isOpen = expandedSubjects.has(sub.subject);
                    return (
                      <div key={sub.subject} className="rounded-2xl border border-border/70 bg-background/60 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleSubjectAccordion(sub.subject)}
                          className="w-full flex flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-muted/40 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform shrink-0", isOpen && "rotate-180")} />
                            <span className="font-bold text-sm sm:text-base text-foreground">{sub.subject}</span>
                            <span className="text-xs text-muted-foreground">({sub.topics.length} topic{sub.topics.length > 1 ? "s" : ""})</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5 text-xs">
                            <span className="font-bold tabular-nums">{formatScore(sub.marks)}/{sub.maxMarks} marks</span>
                            <Badge variant={acc >= 75 ? "secondary" : acc < 45 ? "destructive" : "outline"} className="text-[11px]">
                              {acc}% Acc
                            </Badge>
                            {sub.timeSec > 0 && (
                              <span className="text-muted-foreground font-mono">{fmtDuration(sub.timeSec)}</span>
                            )}
                          </div>
                        </button>

                        {isOpen && (
                          <div className="border-t border-border/50 bg-muted/20 p-4 space-y-2.5">
                            {sub.topics.map((t: any) => (
                              <div key={t.topic} className="rounded-xl border border-border/50 bg-background/80 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="font-semibold text-xs sm:text-sm">{t.shortTopic}</div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold tabular-nums">{formatScore(t.marksObtained)}/{t.maxMarks} m</span>
                                    <Badge
                                      variant={t.status === "Strong" ? "secondary" : t.status === "Needs Focus" ? "destructive" : "outline"}
                                      className="text-[10px]"
                                    >
                                      {t.status} · {t.accuracy}%
                                    </Badge>
                                  </div>
                                </div>
                                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted flex">
                                  {t.total > 0 && (
                                    <>
                                      <div className="bg-emerald-500 h-full" style={{ width: `${(t.correct / t.total) * 100}%` }} />
                                      <div className="bg-rose-500 h-full" style={{ width: `${(t.wrong / t.total) * 100}%` }} />
                                    </>
                                  )}
                                </div>
                                <div className="mt-1.5 flex gap-3 text-[11px] text-muted-foreground">
                                  <span className="text-emerald-600">{t.correct} Correct</span>
                                  <span className="text-rose-600">{t.wrong} Wrong</span>
                                  <span>{t.unanswered} Skipped</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* 5. QUIZRR QUESTION-BY-QUESTION JOURNEY TILE GRID */}
        {(data.all_answers?.length ?? 0) > 0 && (
          <div className="glass-strong rounded-3xl border border-slate-200 dark:border-slate-800 border-t-[3px] border-t-[#0F172A] bg-white dark:bg-slate-950 p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold tracking-tight">Question-by-Question Journey</h2>
                <p className="text-xs text-muted-foreground">
                  Click any question number to inspect its Step-by-Step Solution
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQualityOverlay((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer",
                  showQualityOverlay
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                    : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200",
                )}
              >
                <Zap className="h-3.5 w-3.5" />
                {showQualityOverlay ? "Quality Overlay: ON" : "Quality Overlay: OFF"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Correct (Perfect)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-sky-500" /> Slow Correct (&gt;45s)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Rush Mistake (≤25s)</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Concept Gap</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-slate-300" /> Skipped</span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-10 md:grid-cols-12 lg:grid-cols-[repeat(15,minmax(0,1fr))] gap-2">
              {((data.all_answers ?? []) as any[]).map((ans, idx) => {
                const sec = Number(ans.time_spent_seconds ?? 0);
                let cls = "bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200";
                let tag = "Skipped";
                if (ans.selected_option) {
                  if (ans.is_correct) {
                    if (showQualityOverlay && sec > 45) {
                      cls = "bg-sky-500/15 border-sky-400 text-sky-800 hover:bg-sky-500/25";
                      tag = `Slow Correct (${sec}s)`;
                    } else {
                      cls = "bg-emerald-500/15 border-emerald-400 text-emerald-800 hover:bg-emerald-500/25";
                      tag = `Correct (${sec}s)`;
                    }
                  } else if (showQualityOverlay && sec > 0 && sec <= 25) {
                    cls = "bg-amber-500/20 border-amber-400 text-amber-900 hover:bg-amber-500/30";
                    tag = `Rush Mistake (${sec}s)`;
                  } else {
                    cls = "bg-rose-500/15 border-rose-400 text-rose-800 hover:bg-rose-500/25";
                    tag = `Wrong (${sec}s)`;
                  }
                }
                return (
                  <button
                    key={ans.question_id ?? idx}
                    type="button"
                    title={`Q${idx + 1} · ${tag} — ${formatTopicName(ans.topic)}`}
                    onClick={() => {
                      setActiveTab("solutions");
                      setReviewFilter("all");
                      setSubjectFilter("all");
                      setTopicFilter("all");
                    }}
                    className={cn(
                      "flex flex-col items-center justify-center rounded-xl border py-2 text-xs font-extrabold tabular-nums transition cursor-pointer hover:scale-[1.04]",
                      cls,
                    )}
                  >
                    <span>{idx + 1}</span>
                    {showQualityOverlay && sec > 0 && (
                      <span className="text-[9px] font-semibold opacity-75">{sec}s</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. FULL STUDENT TRACK RECORD ACROSS ALL TESTS */}
        {track && track.history.length > 0 && (
          <div className="glass-strong rounded-3xl border border-border/60 p-5 sm:p-6">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <History className="h-4 w-4 text-primary" /> Your Complete Track Record
                </h2>
                <p className="text-xs text-muted-foreground">
                  Long-term performance trend across your last {track.total_tests_taken} submitted test{track.total_tests_taken === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <div className="rounded-xl border border-border/60 bg-background/60 px-3 py-1.5">
                  <span className="text-muted-foreground">Tests: </span>
                  <strong className="text-foreground">{track.total_tests_taken}</strong>
                </div>
                <div className="rounded-xl border border-border/60 bg-background/60 px-3 py-1.5">
                  <span className="text-muted-foreground">Avg %: </span>
                  <strong className="text-indigo-600">{track.avg_percentage}%</strong>
                </div>
                <div className="rounded-xl border border-border/60 bg-background/60 px-3 py-1.5">
                  <span className="text-muted-foreground">Best %: </span>
                  <strong className="text-emerald-600">{track.best_percentage}%</strong>
                </div>
                <div className="rounded-xl border border-border/60 bg-background/60 px-3 py-1.5">
                  <span className="text-muted-foreground">Lifetime Acc: </span>
                  <strong className="text-amber-600">{track.overall_accuracy}%</strong>
                </div>
              </div>
            </div>

            {trendChartData.length > 1 && (
              <div className="mb-6 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={trendChartData.map((d: any) => ({
                      ...d,
                      Percentage: Math.max(0, Math.min(100, Number(d.Percentage) || 0)),
                      Accuracy: Math.max(0, Math.min(100, Number(d.Accuracy) || 0)),
                    }))}
                  >
                    <defs>
                      <linearGradient id="pctGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} allowDataOverflow={false} tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip formatter={(val: any, name: any) => [`${val}%`, name]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area type="linear" dataKey="Percentage" stroke="#6366f1" strokeWidth={2.5} fill="url(#pctGrad)" />
                    <Area type="linear" dataKey="Accuracy" stroke="#10b981" strokeWidth={2} fill="url(#accGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Test</th>
                    <th className="py-2 pr-3 font-medium">Score</th>
                    <th className="py-2 pr-3 font-medium">Percentage</th>
                    <th className="py-2 pr-3 font-medium">Accuracy</th>
                    <th className="py-2 pr-3 font-medium">Time</th>
                    <th className="py-2 pl-3 text-right font-medium">Report</th>
                  </tr>
                </thead>
                <tbody>
                  {[...track.history].reverse().slice(0, 10).map((h: any) => (
                    <tr
                      key={h.attempt_id}
                      className={cn(
                        "border-b border-border/40 last:border-0",
                        h.is_current && "bg-primary/10 font-medium",
                      )}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-foreground flex items-center gap-1.5">
                          {h.test_title}
                          {h.is_current && <Badge variant="secondary" className="text-[10px]">Current</Badge>}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {new Date(h.submitted_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">{formatScore(h.score)}/{h.max_score}</td>
                      <td className="py-2.5 pr-3 tabular-nums font-semibold text-indigo-600">{h.percentage}%</td>
                      <td className="py-2.5 pr-3 tabular-nums text-emerald-600">{h.accuracy}%</td>
                      <td className="py-2.5 pr-3 text-muted-foreground">{fmtDuration(h.time_taken_seconds)}</td>
                      <td className="py-2.5 pl-3 text-right">
                        {h.is_current ? (
                          <span className="text-xs text-muted-foreground">Viewing</span>
                        ) : (
                          <Link
                            to="/cbt/$testId/result"
                            params={{ testId: h.test_id }}
                            search={{ attempt: h.attempt_id }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            View <ExternalLink className="h-3 w-3" />
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

          </>
        )}

        {/* TAB 2: STEP-BY-STEP SOLUTIONS */}
        {activeTab === "solutions" && (data.all_answers?.length ?? 0) > 0 && (
          <div className="glass-strong rounded-3xl border border-border/60 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Step-by-Step Solutions</h2>
                <p className="text-xs text-muted-foreground">Inspect your choices, peer accuracy, time spent & verified solutions</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Subject Dropdown */}
                <select
                  value={subjectFilter}
                  onChange={(e) => {
                    setSubjectFilter(e.target.value);
                    setTopicFilter("all");
                  }}
                  className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">All Subjects</option>
                  {subjectsList.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {/* Topic Dropdown */}
                <select
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">All Topics</option>
                  {topicsList.map((tp) => (
                    <option key={tp} value={tp}>{tp}</option>
                  ))}
                </select>
                {/* Bilingual Switcher */}
                <div className="inline-flex items-center rounded-xl border border-border bg-muted p-0.5 text-[11px] font-bold">
                  {(["both", "en", "hi"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLangMode(m)}
                      className={cn(
                        "px-2.5 py-1 rounded-lg transition cursor-pointer",
                        langMode === m ? "bg-background text-foreground shadow-xs" : "text-muted-foreground",
                      )}
                    >
                      {m === "both" ? "EN/हिं" : m === "en" ? "EN" : "हिंदी"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-2xl bg-muted p-1.5 text-xs">
              {[
                { key: "all", label: `All (${data.all_answers.length})` },
                { key: "correct", label: `Correct (${correctOnlyCount})` },
                { key: "wrong", label: `Incorrect (${wrongOnlyCount})` },
                { key: "unanswered", label: `Unattempted (${skippedOnlyCount})` },
                { key: "bookmarked", label: `Bookmarked (${bookmarkedIds.size})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setReviewFilter(tab.key as any)}
                  className={cn(
                    "rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer",
                    reviewFilter === tab.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {filteredQuestions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                No questions match this filter!
              </div>
            ) : (
              <div className="space-y-3">
                {filteredQuestions.map((q: any, idx: number) => {
                  const rich = parseQuestionRichContent(q.question_text, q.topic);
                  const isBookmarked = bookmarkedIds.has(q.question_id) || Boolean(q.is_bookmarked);
                  const pickLang = (str: string) => {
                    if (langMode === "both" || !str) return str;
                    const hiMarker = str.includes("\n[HI] ") ? "\n[HI] " : str.includes("[HI]") ? "[HI]" : null;
                    if (hiMarker) {
                      const markerIdx = str.indexOf(hiMarker);
                      const enPart = str.slice(0, markerIdx).trim();
                      const hiPart = str.slice(markerIdx + hiMarker.length).trim();
                      return langMode === "hi" ? (hiPart || enPart) : (enPart || hiPart);
                    }
                    const sep = str.includes("||") ? "||" : str.includes("\n---\n") ? "\n---\n" : null;
                    if (!sep) return str;
                    const parts = str.split(sep).map((p) => p.trim()).filter(Boolean);
                    if (parts.length < 2) return str;
                    const hasHi = (s: string) => /[\u0900-\u097F]/.test(s);
                    return langMode === "hi" ? (parts.find(hasHi) ?? parts[1]) : (parts.find((p) => !hasHi(p)) ?? parts[0]);
                  };

                  return (
                    <div key={q.question_id ?? idx} className="rounded-2xl border border-border/60 bg-background/70 p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 text-sm font-semibold min-w-0 flex-1">
                          {q.is_correct ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                          ) : q.selected_option ? (
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                          ) : (
                            <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <div className="min-w-0 flex-1">
                            <MathText text={pickLang(rich.cleanText)} />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <Badge variant="outline" className="text-[10px]">{formatTopicName(q.topic)}</Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            Your: {q.time_spent_seconds ?? 0}s vs Avg: {q.avg_peer_time_seconds ?? 30}s
                          </Badge>
                          <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px]">
                            {q.peer_accuracy_percent ?? 50}% got right
                          </Badge>
                          <Button
                            size="sm"
                            variant={isBookmarked ? "default" : "outline"}
                            onClick={() => toggleBookmark(q.question_id)}
                            className="h-7 px-2.5 text-[11px] rounded-lg"
                          >
                            <Bookmark className="h-3 w-3 mr-1" />
                            {isBookmarked ? "Bookmarked" : "Bookmark"}
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2 text-xs">
                        {OPTION_KEYS.map((opt) => {
                          const isCorr = opt === q.correct_option;
                          const isSel = opt === q.selected_option;
                          return (
                            <div
                              key={opt}
                              className={cn(
                                "rounded-xl border px-3 py-2 flex items-center justify-between gap-2 min-w-0",
                                isCorr
                                  ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium"
                                  : isSel
                                    ? "border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                    : "border-border/50 text-muted-foreground",
                              )}
                            >
                              <span className="flex items-baseline gap-1.5 min-w-0">
                                <strong className="uppercase shrink-0">{opt})</strong>
                                <MathText text={pickLang(q[OPTION_FIELDS[opt]] ?? "")} inline />
                              </span>
                              {isCorr && <span className="shrink-0 text-[10px] font-bold">✓ Correct</span>}
                              {isSel && !isCorr && <span className="shrink-0 text-[10px] font-bold">✗ Yours</span>}
                            </div>
                          );
                        })}
                      </div>

                      {rich.hint && (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
                          <div className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1 mb-0.5">
                            <Lightbulb className="h-3.5 w-3.5" /> Hint
                          </div>
                          <MathText text={pickLang(rich.hint)} />
                        </div>
                      )}

                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                        <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 mb-1">
                          <BookOpen className="h-3.5 w-3.5" /> Step-by-Step Explanation
                        </div>
                        {rich.explanation ? (
                          <MathText text={pickLang(rich.explanation)} />
                        ) : (
                          <p className="text-emerald-800/80 dark:text-emerald-200/80">
                            Correct Answer: <strong className="uppercase">Option {q.correct_option}</strong>
                            {q.topic ? ` (${formatTopicName(q.topic)})` : ""}.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: AIR LEADERBOARD (Top-3 Podium + Top-50 + Sticky Your Rank Bar) */}
        {activeTab === "leaderboard" && (
          <div className="space-y-6 pb-16">
            {(() => {
              const lb = ((data as any)?.leaderboard ?? []) as any[];
              const top3 = lb.slice(0, 3);
              return (
                <>
                  {top3.length > 0 && (
                    <div className="grid gap-4 sm:grid-cols-3">
                      {top3.map((entry: any) => (
                        <div
                          key={entry.attempt_id}
                          className={cn(
                            "rounded-2xl border p-5 text-center shadow-2xs",
                            entry.rank === 1
                              ? "border-amber-300 bg-gradient-to-b from-amber-50 to-white"
                              : "border-slate-200 bg-white",
                          )}
                        >
                          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
                            AIR #{entry.rank}
                          </div>
                          <div className="mt-1 text-lg font-extrabold text-slate-900 truncate">
                            {entry.name} {entry.is_me ? "(You)" : ""}
                          </div>
                          <div className="mt-2 text-2xl font-black text-indigo-600">
                            {formatScore(entry.score)} <span className="text-xs font-normal text-slate-500">/ {entry.max_score}</span>
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {entry.accuracy}% Acc · {fmtDuration(entry.time_taken_seconds)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="glass-strong rounded-3xl border border-border/60 p-5 sm:p-6">
                    <h2 className="text-base font-bold mb-4">Top 50 All-India Rankers</h2>
                    {lb.length === 0 ? (
                      <div className="py-8 text-center text-sm text-muted-foreground">No leaderboard entries yet.</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border text-left text-xs font-bold uppercase text-muted-foreground">
                              <th className="py-2.5 pr-3">Rank</th>
                              <th className="py-2.5 pr-3">Aspirant</th>
                              <th className="py-2.5 pr-3">Score</th>
                              <th className="py-2.5 pr-3">Accuracy</th>
                              <th className="py-2.5 text-right">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40">
                            {lb.map((row: any) => (
                              <tr key={row.attempt_id} className={row.is_me ? "bg-indigo-50/70 font-bold" : ""}>
                                <td className="py-2.5 pr-3 font-mono">#{row.rank}</td>
                                <td className="py-2.5 pr-3">{row.name} {row.is_me ? "(You)" : ""}</td>
                                <td className="py-2.5 pr-3 tabular-nums">{formatScore(row.score)}/{row.max_score}</td>
                                <td className="py-2.5 pr-3 text-emerald-600 tabular-nums">{row.accuracy}%</td>
                                <td className="py-2.5 text-right text-muted-foreground">{fmtDuration(row.time_taken_seconds)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Sticky Your Rank Bar */}
                  <div className="sticky bottom-16 md:bottom-4 z-20 rounded-2xl border-2 border-indigo-500 bg-slate-900 text-white px-5 py-3.5 shadow-xl flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-extrabold">
                        Your AIR #{data.rank}
                      </span>
                      <span className="text-sm font-bold">{data.student_name}</span>
                    </div>
                    <div className="flex items-center gap-4 text-xs sm:text-sm font-semibold">
                      <span>Score: {formatScore(a.score)}/{a.max_score}</span>
                      <span>Percentile: {analytics?.percentile ?? 100}%</span>
                      <span>Accuracy: {analytics?.accuracy_percent ?? 0}%</span>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </div>
    </Section>
  );
}
