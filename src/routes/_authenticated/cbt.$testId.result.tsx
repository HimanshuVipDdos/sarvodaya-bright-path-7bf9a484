<<<<<<< HEAD
import { useMemo, useState } from "react";
=======
import { useState, useMemo, useEffect, useRef } from "react";
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
import { z } from "zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
<<<<<<< HEAD
import { motion } from "framer-motion";
import {
  Loader2, Trophy, Search, ArrowLeft, Award, Clock, Target, TrendingUp,
  TrendingDown, CheckCircle2, XCircle, MinusCircle, Flame, Sparkles,
  History, BarChart3, AlertTriangle, Zap, BookOpen, ExternalLink,
} from "lucide-react";
import {
  ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, AreaChart, Area,
=======
import { motion, AnimatePresence } from "framer-motion";
import { 
  Loader2, Trophy, Download, Search, ArrowLeft, Award, 
  CheckCircle2, XCircle, MinusCircle, Target, TrendingUp, 
  BarChart3, Sparkles, BookOpen, ShieldAlert, Check, X,
  Flame, Zap, HelpCircle, ChevronRight, Share2, Copy,
  CheckCheck, RotateCcw, AlertTriangle, Lightbulb, Compass,
  Layers, PieChart as PieChartIcon, Table as TableIcon,
  LayoutGrid, ArrowUpRight, Gauge, Clock, Medal, Timer,
  CheckSquare, FileSpreadsheet, Bookmark, BookmarkCheck
} from "lucide-react";
import { 
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, 
  CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, 
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar 
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
} from "recharts";
import { toast } from "sonner";
import { getCbtAttemptResult } from "@/lib/cbt.functions";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
<<<<<<< HEAD
import { cn, formatScore } from "@/lib/utils";
=======
import { formatScore, cn } from "@/lib/utils";
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
import { supabase } from "@/integrations/supabase/client";
import { StudentDiagramViewer } from "@/components/cbt/student-diagram-viewer";
import { PyqBadge } from "@/components/cbt/pyq-badge";

// -- Intelligent Section Icon & Badge Helper for Any Exam --
function getSectionMeta(name: string) {
  const lower = (name || "").toLowerCase();
  if (lower.includes("math") || lower.includes("quant") || lower.includes("arithmetic") || lower.includes("गणित") || lower.includes("संख्यात्मक")) {
    return { icon: "🔢", badge: "Maths / Quant", color: "from-blue-500 to-indigo-600", border: "border-blue-200", bg: "bg-blue-50", text: "text-blue-700" };
  }
  if (lower.includes("reason") || lower.includes("mental") || lower.includes("logic") || lower.includes("तर्क") || lower.includes("अभिरुचि")) {
    return { icon: "🧠", badge: "Reasoning", color: "from-purple-500 to-violet-600", border: "border-purple-200", bg: "bg-purple-50", text: "text-purple-700" };
  }
  if (lower.includes("gk") || lower.includes("aware") || lower.includes("general") || lower.includes("gs") || lower.includes("ज्ञान") || lower.includes("current") || lower.includes("history") || lower.includes("polity") || lower.includes("geography")) {
    return { icon: "🌍", badge: "General Knowledge", color: "from-amber-500 to-orange-600", border: "border-amber-200", bg: "bg-amber-50", text: "text-amber-700" };
  }
  if (lower.includes("eng") || lower.includes("verbal") || lower.includes("comprehension") || lower.includes("अंग्रेजी")) {
    return { icon: "📖", badge: "English", color: "from-emerald-500 to-teal-600", border: "border-emerald-200", bg: "bg-emerald-50", text: "text-emerald-700" };
  }
  if (lower.includes("hindi") || lower.includes("हिंदी")) {
    return { icon: "🇮🇳", badge: "सामान्य हिंदी", color: "from-orange-500 to-red-600", border: "border-orange-200", bg: "bg-orange-50", text: "text-orange-700" };
  }
  if (lower.includes("physic") || lower.includes("भौतिक")) {
    return { icon: "⚛️", badge: "Physics", color: "from-cyan-500 to-blue-600", border: "border-cyan-200", bg: "bg-cyan-50", text: "text-cyan-700" };
  }
  if (lower.includes("chem") || lower.includes("रसायन")) {
    return { icon: "🧪", badge: "Chemistry", color: "from-teal-500 to-emerald-600", border: "border-teal-200", bg: "bg-teal-50", text: "text-teal-700" };
  }
  if (lower.includes("bio") || lower.includes("botany") || lower.includes("zoology") || lower.includes("जीव")) {
    return { icon: "🧬", badge: "Biology", color: "from-emerald-500 to-green-600", border: "border-emerald-200", bg: "bg-emerald-50", text: "text-emerald-700" };
  }
  return { icon: "📝", badge: "Section", color: "from-slate-600 to-slate-800", border: "border-slate-200", bg: "bg-slate-50", text: "text-slate-700" };
}

// -- Robust Math Formula, Subscripts, Superscripts & Image Renderer --
function renderQuestionContent(text: string) {
  if (!text) return null;
  // If it's literally just a raw image URL
  if (
    (text.startsWith("http://") || text.startsWith("https://")) &&
    (text.endsWith(".png") || text.endsWith(".jpg") || text.endsWith(".jpeg") || text.endsWith(".webp") || text.includes("supabase.co/storage"))
  ) {
    return <img src={text} alt="Question visual" className="max-w-full max-h-[300px] object-contain rounded-2xl shadow-xs border border-slate-200/80 my-2" />;
  }

  // Pre-process common LaTeX math symbols and greek letters into crisp unicode equivalents
  let clean = text
    // Inequalities: leq/geq before le/ge to prevent prefix collision
    .replace(/\\leq/g, "≤")
    .replace(/\\geq/g, "≥")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\neq/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\equiv/g, "≡")
    .replace(/\\pm/g, "±")
    .replace(/\\times/g, "×")
    .replace(/\\div/g, "÷")
    .replace(/\\cdot/g, "·")
    .replace(/\\degree/g, "°")
    .replace(/\^\\circ/g, "°")
    .replace(/\\circ/g, "°")
    .replace(/\\rightarrow/g, "→")
    .replace(/\\leftarrow/g, "←")
    .replace(/\\Rightarrow/g, "⇒")
    .replace(/\\infty/g, "∞")
    .replace(/\\sum/g, "∑")
    .replace(/\\int/g, "∫")
    // Greek letters
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\gamma/g, "γ")
    .replace(/\\Delta/g, "Δ")
    .replace(/\\delta/g, "δ")
    .replace(/\\epsilon/g, "ε")
    .replace(/\\theta/g, "θ")
    .replace(/\\lambda/g, "λ")
    .replace(/\\mu/g, "μ")
    .replace(/\\pi/g, "π")
    .replace(/\\rho/g, "ρ")
    .replace(/\\sigma/g, "σ")
    .replace(/\\Sigma/g, "Σ")
    .replace(/\\phi/g, "φ")
    .replace(/\\omega/g, "ω")
    .replace(/\\Omega/g, "Ω")
    // Square root and fractions
    .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
    // Subscripts: H_2O -> H₂O, x_1 -> x₁
    .replace(/_([0-9]+)/g, (_, digits) => {
      const subMap: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };
      return digits.split("").map((d: string) => subMap[d] || d).join("");
    })
    // Superscripts: x^2 -> x², x^3 -> x³
    .replace(/\^\{?([0-9]+)\}?/g, (_, digits) => {
      const superMap: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
      return digits.split("").map((d: string) => superMap[d] || d).join("");
    })
    // Strip redundant dollar delimiters ($x+y$ -> x+y)
    .replace(/\$\$([^$]+)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1");

  // Split on markdown images: ![alt](url)
  const parts = clean.split(/(!\[.*?\]\(.*?\))/g);
  return (
    <div className="whitespace-pre-wrap break-words leading-relaxed font-medium">
      {parts.map((part, i) => {
        const match = part.match(/!\[(.*?)\]\((.*?)\)/);
        if (match) {
          return (
            <StudentDiagramViewer
              key={i}
              src={match[2]}
              alt={match[1] || "Question visual"}
            />
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </div>
  );
}

// -- Extract question statement and attached solution/explanation --
function extractQuestionAndSolution(rawText: string, explicitExplanation?: string) {
  let questionText = (rawText || "").trim();
  let solutionText = (explicitExplanation || "").trim();

  if (rawText) {
    const parts = rawText.split(/<!--\s*SOLUTION\s*-->|\[SOLUTION\]:|---SOLUTION---/i);
    if (parts.length > 1) {
      questionText = parts[0].trim();
      if (!solutionText) {
        solutionText = parts.slice(1).join("\n").trim();
      }
    }
  }

  // Strip internal PYQ metadata comments so question statement displays cleanly
  questionText = questionText.replace(/<!--\s*PYQ:[\s\S]*?-->/gi, "").trim();

  return { questionText, solutionText };
}

export const Route = createFileRoute("/_authenticated/cbt/$testId/result")({
  validateSearch: z.object({ attempt: z.string().optional() }),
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
  const [reviewFilter, setReviewFilter] = useState<"wrong" | "all" | "correct" | "unanswered">("wrong");

<<<<<<< HEAD
=======
  // Filter, view and search states
  const [reviewFilter, setReviewFilter] = useState<"all" | "mistakes" | "correct" | "unanswered" | "notebook">("all");
  const [selectedSectionFilter, setSelectedSectionFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sectionViewMode, setSectionViewMode] = useState<"cards" | "table">("cards");
  const [chartTab, setChartTab] = useState<"peer" | "sectional" | "efficiency" | "breakdown">("peer");
  const [sectionalChartType, setSectionalChartType] = useState<"radar" | "bars">("radar");
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [isClientMounted, setIsClientMounted] = useState(false);
  const [category, setCategory] = useState<"UR" | "OBC" | "EWS" | "SC" | "ST">("UR");
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>([]);
  const [mistakeTags, setMistakeTags] = useState<Record<string, string[]>>({});

  useEffect(() => {
    setIsClientMounted(true);
  }, []);

  // Load bookmarks and mistake tags from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedB = localStorage.getItem(`cbt_bookmarks_${testId}`);
      if (savedB) setBookmarkedIds(JSON.parse(savedB));
      const savedT = localStorage.getItem(`cbt_tags_${testId}`);
      if (savedT) setMistakeTags(JSON.parse(savedT));
    } catch {}
  }, [testId]);

  function toggleBookmark(qId: string) {
    setBookmarkedIds((prev) => {
      const next = prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId];
      try {
        localStorage.setItem(`cbt_bookmarks_${testId}`, JSON.stringify(next));
      } catch {}
      toast.success(next.includes(qId) ? "Saved to Mistake Notebook (गलती डायरी) ⭐" : "Removed from Mistake Notebook");
      return next;
    });
  }

  function toggleMistakeTag(qId: string, tag: string) {
    setMistakeTags((prev) => {
      const cur = prev[qId] || [];
      const nextTags = cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag];
      const next = { ...prev, [qId]: nextTags };
      try {
        localStorage.setItem(`cbt_tags_${testId}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  // If attempt was not passed in query params, resolve user's latest submitted attempt
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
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

  const { data, isLoading, error } = useQuery({
    queryKey: ["cbt-result", effectiveAttemptId],
    enabled: !!effectiveAttemptId,
    queryFn: () => fetchResult({ data: { attempt_id: effectiveAttemptId! } }),
  });

<<<<<<< HEAD
  const filteredQuestions = useMemo(() => {
    const list = (data?.all_answers ?? []) as any[];
    if (reviewFilter === "all") return list;
    if (reviewFilter === "correct") return list.filter((q) => q.is_correct);
    if (reviewFilter === "unanswered") return list.filter((q) => !q.selected_option);
    return list.filter((q) => !q.is_correct && !!q.selected_option);
  }, [data?.all_answers, reviewFilter]);

=======
  // Certificate Download Generator (High-Res 1200x840 Canvas with Dynamic Font Scaling & Official Borders)
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
  function downloadCertificate() {
    if (!data) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 840;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

<<<<<<< HEAD
    const bg = ctx.createLinearGradient(0, 0, 1000, 700);
    bg.addColorStop(0, "#fffdf7");
    bg.addColorStop(1, "#fef3e2");
=======
    // Rich cream / ivory diploma background with subtle radial glow
    const bg = ctx.createLinearGradient(0, 0, 1200, 840);
    bg.addColorStop(0, "#FFFDF9");
    bg.addColorStop(1, "#FBF3E4");
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 840);

<<<<<<< HEAD
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 10;
    ctx.strokeRect(24, 24, 952, 652);
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.strokeRect(42, 42, 916, 616);
=======
    // Regal Golden & Navy Double Borders
    ctx.strokeStyle = "#78350F";
    ctx.lineWidth = 14;
    ctx.strokeRect(30, 30, 1140, 780);

    ctx.strokeStyle = "#D97706";
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, 1104, 744);

    ctx.strokeStyle = "#FDE68A";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(56, 56, 1088, 728);

    // Corner decorative rosettes
    const corners = [
      [64, 64], [1136, 64], [64, 776], [1136, 776]
    ];
    corners.forEach(([cx, cy]) => {
      ctx.fillStyle = "#D97706";
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
    });
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c

    ctx.textAlign = "center";
    
    // Top Brand Sub-heading
    ctx.fillStyle = "#92400E";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("SARVODAYA ADHYETA • STANDARDIZED NATIONAL CBT ASSESSMENT", 600, 115);

    // Main Certificate Heading
    ctx.fillStyle = "#451A03";
    ctx.font = "bold 44px serif";
    ctx.fillText("Certificate of Performance & Merit", 600, 175);

    ctx.fillStyle = "#78716C";
    ctx.font = "18px sans-serif";
    ctx.fillText("This is officially awarded to", 600, 235);

    // Candidate Name with dynamic font size to prevent overflow
    ctx.fillStyle = "#1E1B4B";
    const candidateName = data.student_name || "Aspirant";
    ctx.font = "bold 50px serif";
    let nameWidth = ctx.measureText(candidateName).width;
    if (nameWidth > 860) {
      const scaledSize = Math.max(28, Math.floor((860 / nameWidth) * 50));
      ctx.font = `bold ${scaledSize}px serif`;
    }
    ctx.fillText(candidateName, 600, 310);

    // Test completion text
    ctx.fillStyle = "#57534E";
    ctx.font = "17px sans-serif";
    ctx.fillText("for successfully appearing in the competitive examination", 600, 365);

    // Test Title with dynamic scaling to prevent overflow
    ctx.fillStyle = "#4338CA";
    const rawTestTitle = data.attempt.test?.title ?? "Standardized CBT Examination";
    ctx.font = "bold 30px sans-serif";
    let titleWidth = ctx.measureText(`"${rawTestTitle}"`).width;
    if (titleWidth > 900) {
      const scaledTitleSize = Math.max(20, Math.floor((900 / titleWidth) * 30));
      ctx.font = `bold ${scaledTitleSize}px sans-serif`;
    }
    ctx.fillText(`"${rawTestTitle}"`, 600, 420);

    // Score & Rank Metric Ribbon Line
    ctx.fillStyle = "#0F172A";
    ctx.font = "bold 23px sans-serif";
    ctx.fillText(
      `Score: ${formatScore(data.attempt.score)} / ${data.attempt.max_score}   •   All-India Rank #${data.rank} of ${data.total_participants}`,
      600,
      485,
    );

<<<<<<< HEAD
    ctx.font = "14px sans-serif";
    ctx.fillStyle = "#78716c";
    ctx.fillText(
      new Date(data.attempt.submitted_at ?? Date.now()).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }),
      500, 600,
    );
=======
    // Accuracy & Percentile Sub-text
    const percentVal = data.attempt.max_score > 0 ? Math.round((data.attempt.score / data.attempt.max_score) * 100) : 0;
    const attemptedVal = data.attempt.correct_count + data.attempt.wrong_count;
    const accuracyVal = attemptedVal > 0 ? Math.round((data.attempt.correct_count / attemptedVal) * 100) : 0;
    const percentileVal = data.total_participants > 0
      ? Math.max(1, Math.min(99.9, Math.round(((data.total_participants - data.rank + 1) / data.total_participants) * 100 * 10) / 10))
      : 100;

    ctx.fillStyle = "#64748B";
    ctx.font = "16px sans-serif";
    ctx.fillText(`Percentile: ${percentileVal}%ile   •   Accuracy: ${accuracyVal}%   •   Score: ${percentVal}%`, 600, 525);

    // Seal Simulation
    ctx.strokeStyle = "#B45309";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(600, 625, 40, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#92400E";
    ctx.font = "bold 11px sans-serif";
    ctx.fillText("VERIFIED TEST", 600, 622);
    ctx.fillText("SARVODAYA", 600, 636);

    // Date, Signatures & Verification ID
    ctx.fillStyle = "#78716C";
    ctx.font = "15px sans-serif";
    const dateStr = new Date(data.attempt.submitted_at ?? Date.now()).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    ctx.fillText(`Date: ${dateStr}`, 280, 710);
    ctx.fillText("Controller of Examinations", 920, 710);

    // Underline for Signatures
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(170, 690);
    ctx.lineTo(390, 690);
    ctx.moveTo(810, 690);
    ctx.lineTo(1030, 690);
    ctx.stroke();

    // Unique Certificate Verification ID at footer
    ctx.fillStyle = "#A8A29E";
    ctx.font = "11px monospace";
    ctx.fillText(`CERT ID: SARVODAYA-CBT-${(data.attempt.id || "").slice(0, 8).toUpperCase()}`, 600, 760);
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c

    const link = document.createElement("a");
    link.download = `Certificate-${candidateName.replace(/\s+/g, "-")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success("Official Certificate downloaded successfully!");
  }

<<<<<<< HEAD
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

=======
  // Share scorecard summary handler with robust clipboard fallback
  function handleShareScore() {
    if (!data) return;
    const a = data.attempt;
    const attemptedCount = a.correct_count + a.wrong_count;
    const accuracyPercent = attemptedCount > 0 ? ((a.correct_count / attemptedCount) * 100).toFixed(1) : "0.0";
    const percentile = data.total_participants > 0
      ? Math.max(1, Math.min(99.9, Math.round(((data.total_participants - data.rank + 1) / data.total_participants) * 100 * 10) / 10))
      : 100;

    const shareUrl = typeof window !== "undefined" ? window.location.href : "";
    const text = `🎯 CBT Test Result — Sarvodaya Adhyeta\n📝 Test: ${a.test?.title ?? "CBT Exam"}\n👤 Candidate: ${data.student_name}\n📊 Score: ${formatScore(a.score)} / ${a.max_score}\n🏆 All-India Rank: #${data.rank} of ${data.total_participants}\n⚡ Percentile: ${percentile}%ile\n🎯 Accuracy: ${accuracyPercent}%\nCheck live rank & analysis at: ${shareUrl}`;
    
    if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text)
        .then(() => {
          setCopiedShare(true);
          setTimeout(() => setCopiedShare(false), 3000);
          toast.success("Score summary copied to clipboard! Ready to share.");
        })
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text: string) {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 3000);
      toast.success("Score summary copied to clipboard!");
    } catch {
      toast.error("Could not copy automatically. Please copy the URL directly.");
    }
  }

  // Smooth jump to question card with intelligent filter auto-adjust
  function jumpToQuestion(q: any) {
    if (!q) return;
    // If the question is currently filtered out, reset conflicting filters
    if (reviewFilter === "mistakes" && (q.is_correct || q.selected_option === null)) {
      setReviewFilter("all");
    } else if (reviewFilter === "correct" && !q.is_correct) {
      setReviewFilter("all");
    } else if (reviewFilter === "unanswered" && q.selected_option !== null) {
      setReviewFilter("all");
    }

    if (selectedSectionFilter !== "all" && q.topic !== selectedSectionFilter) {
      setSelectedSectionFilter("all");
    }

    if (searchQuery.trim()) {
      setSearchQuery("");
    }

    setActiveQuestionId(q.id);

    // Allow React state updates to render the card before scrolling
    setTimeout(() => {
      const el = document.getElementById(`question-card-${q.id}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 100);

    setTimeout(() => setActiveQuestionId(null), 3500);
  }

  // Parse Section-wise breakdown safely from attempt
  const topicBreakdown = useMemo(() => {
    const raw = data?.attempt?.topic_breakdown;
    if (!raw) return {};
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw);
      } catch {
        return {};
      }
    }
    return raw as Record<string, { correct: number; wrong: number; unanswered: number }>;
  }, [data?.attempt?.topic_breakdown]);

  // Section list extracted from results
  const sectionNames = useMemo(() => {
    const names = new Set<string>();
    Object.keys(topicBreakdown).forEach((k) => names.add(k));
    if (data?.all_answers) {
      data.all_answers.forEach((ans: any) => {
        if (ans.topic) names.add(ans.topic);
      });
    }
    return Array.from(names);
  }, [topicBreakdown, data?.all_answers]);

  // Section performance metrics calculations
  const marksPerQ = Number(data?.attempt?.test?.marks_per_question ?? 1);
  const negativeMarking = !!data?.attempt?.test?.negative_marking;
  const negativeMarks = Number(data?.attempt?.test?.negative_marks ?? 0.25);

  const sectionPerformanceList = useMemo(() => {
    return sectionNames.map((name) => {
      const stats = topicBreakdown[name] || { correct: 0, wrong: 0, unanswered: 0 };
      const secTotal = stats.correct + stats.wrong + stats.unanswered;
      const secAttempted = stats.correct + stats.wrong;
      const secAccuracy = secAttempted > 0 ? Math.round((stats.correct / secAttempted) * 100) : 0;
      const secGross = stats.correct * marksPerQ;
      const secPenalty = negativeMarking ? stats.wrong * negativeMarks : 0;
      const secScore = Math.max(0, Math.round((secGross - secPenalty) * 100) / 100);
      const secMax = secTotal * marksPerQ;
      const secPercentage = secMax > 0 ? Math.round((secScore / secMax) * 100) : 0;
      const secAttemptRate = secTotal > 0 ? Math.round((secAttempted / secTotal) * 100) : 0;

      // Sectional Cutoff Estimation: standard 35% qualifying threshold
      const secCutoff = Math.round(secMax * 0.35 * 10) / 10;
      const secCutoffCleared = secScore >= secCutoff;
      const secCutoffMargin = Math.round((secScore - secCutoff) * 10) / 10;

      let status = {
        label: "Solid Strength 💪",
        badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
        advice: "Outstanding accuracy! Maintain this momentum and speed.",
      };
      if (secAttempted > 0 && secAccuracy < 45) {
        status = {
          label: "Critical Focus 🚨",
          badgeColor: "bg-rose-50 text-rose-700 border-rose-200",
          advice: "High negative marks and error rate. Needs topic-wise re-reading.",
        };
      } else if (secAccuracy >= 70 && secAttemptRate < 50) {
        status = {
          label: "Needs Speed ⚡",
          badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
          advice: "High accuracy but low attempt volume. Boost solving speed to unlock easy marks.",
        };
      } else if (secAccuracy < 70) {
        status = {
          label: "Moderate Priority ⚠️",
          badgeColor: "bg-amber-50 text-amber-700 border-amber-200",
          advice: "Good foundation. Eliminate wild guesses to increase net score.",
        };
      }

      return {
        name,
        stats,
        secTotal,
        secAttempted,
        secAttemptRate,
        secAccuracy,
        secGross,
        secPenalty,
        secScore,
        secMax,
        secPercentage,
        secCutoff,
        secCutoffCleared,
        secCutoffMargin,
        status,
        meta: getSectionMeta(name),
      };
    });
  }, [sectionNames, topicBreakdown, marksPerQ, negativeMarking, negativeMarks]);

  // Filtered Questions for Review
  const filteredQuestions = useMemo(() => {
    if (!data?.all_answers) return [];
    return data.all_answers.filter((ans: any) => {
      // 1. Filter by status
      if (reviewFilter === "mistakes" && (ans.is_correct || ans.selected_option === null)) return false;
      if (reviewFilter === "correct" && !ans.is_correct) return false;
      if (reviewFilter === "unanswered" && ans.selected_option !== null) return false;
      if (reviewFilter === "notebook" && !bookmarkedIds.includes(ans.id)) return false;

      // 2. Filter by section
      if (selectedSectionFilter !== "all" && ans.topic !== selectedSectionFilter) return false;

      // 3. Filter by search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const text = (ans.question_text || "").toLowerCase();
        const optA = (ans.option_a || "").toLowerCase();
        const optB = (ans.option_b || "").toLowerCase();
        const optC = (ans.option_c || "").toLowerCase();
        const optD = (ans.option_d || "").toLowerCase();
        if (!text.includes(q) && !optA.includes(q) && !optB.includes(q) && !optC.includes(q) && !optD.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [data?.all_answers, reviewFilter, selectedSectionFilter, searchQuery]);

  // Topic-wise Negative Mark Leakage Breakdown
  const negativeLeakageTopics = useMemo(() => {
    if (!data?.all_answers) return [];
    const topicMap: Record<string, { topic: string; wrongCount: number; marksLost: number; totalInTopic: number }> = {};
    for (const ans of data.all_answers) {
      const topic = ans.topic || "General";
      if (!topicMap[topic]) {
        topicMap[topic] = { topic, wrongCount: 0, marksLost: 0, totalInTopic: 0 };
      }
      topicMap[topic].totalInTopic += 1;
      if (!ans.is_correct && ans.selected_option !== null) {
        topicMap[topic].wrongCount += 1;
        topicMap[topic].marksLost += negativeMarks;
      }
    }
    return Object.values(topicMap)
      .filter((t) => t.wrongCount > 0)
      .sort((a, b) => b.marksLost - a.marksLost);
  }, [data?.all_answers, negativeMarks]);

  if (findingAttempt || isLoading) {
    return (
      <Section>
        <div className="flex flex-col items-center justify-center py-28 gap-4">
          <div className="relative">
            <div className="w-16 h-16 rounded-full border-4 border-indigo-100 border-t-indigo-600 animate-spin" />
            <Sparkles className="w-6 h-6 text-amber-500 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          <p className="text-sm font-bold text-slate-700">Calculating your All-India Rank and Diagnostic Matrix...</p>
          <span className="text-xs text-slate-400">Evaluating percentiles, section scores & peer benchmarking</span>
        </div>
      </Section>
    );
  }

>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
  if (error || !data) {
    return (
      <Section>
        <div className="mx-auto max-w-md bg-white rounded-3xl p-10 text-center shadow-lg border border-slate-100 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto text-2xl font-black">
            !
          </div>
          <h1 className="text-xl font-bold text-slate-900">Result Not Found</h1>
          <p className="text-sm text-slate-500">{(error as Error)?.message || "Could not retrieve the score card for this attempt."}</p>
          <Button asChild className="rounded-xl mt-2">
            <Link to="/dashboard">Back to Dashboard</Link>
          </Button>
        </div>
      </Section>
    );
  }

  const a = data.attempt;
<<<<<<< HEAD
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
    topic: t.topic,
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
=======
  const totalQuestions = a.total_questions || (a.correct_count + a.wrong_count + a.unanswered_count);
  const attemptedCount = a.correct_count + a.wrong_count;
  const percent = a.max_score > 0 ? Math.round((a.score / a.max_score) * 100) : 0;
  const accuracyPercent = attemptedCount > 0 ? ((a.correct_count / attemptedCount) * 100).toFixed(1) : "0.0";
  const attemptRate = totalQuestions > 0 ? ((attemptedCount / totalQuestions) * 100).toFixed(1) : "0.0";
  const grossMarks = a.correct_count * marksPerQ;
  const negativePenalty = negativeMarking ? (a.wrong_count * negativeMarks) : 0;

  // Time & Speed Diagnostics
  const startedAtMs = a.started_at ? new Date(a.started_at).getTime() : 0;
  const submittedAtMs = a.submitted_at ? new Date(a.submitted_at).getTime() : 0;
  const timeTakenSec = (startedAtMs > 0 && submittedAtMs > startedAtMs) ? Math.round((submittedAtMs - startedAtMs) / 1000) : 0;
  const totalDurationMin = a.test?.duration_minutes ?? 60;
  const timeTakenMinStr = timeTakenSec > 0 
    ? `${Math.floor(timeTakenSec / 60)}m ${timeTakenSec % 60}s` 
    : "N/A";
  const avgSecPerQuestion = (timeTakenSec > 0 && attemptedCount > 0) 
    ? Math.round(timeTakenSec / attemptedCount) 
    : 0;

  // Estimated Percentile
  const percentile = data.total_participants > 0
    ? Math.max(1, Math.min(99.9, Math.round(((data.total_participants - data.rank + 1) / data.total_participants) * 100 * 10) / 10))
    : 100;

  // Peer Benchmarking Stats
  const peer = data.peer_benchmark || {
    topper_score: a.score,
    topper_accuracy: Math.round(Number(accuracyPercent)),
    topper_correct: a.correct_count,
    topper_attempted: attemptedCount,
    average_score: Math.round((a.score * 0.75) * 10) / 10,
    average_accuracy: Math.max(40, Math.round(Number(accuracyPercent) * 0.85)),
    average_correct: Math.round(a.correct_count * 0.8),
    average_attempted: Math.round(attemptedCount * 0.9),
    cutoff_score: Math.round((a.max_score || 100) * 0.45 * 10) / 10,
  };

  // Dynamic Category Cutoff Ratio
  const categoryCutoffPercents: Record<string, number> = {
    UR: 0.50,
    OBC: 0.45,
    EWS: 0.44,
    SC: 0.38,
    ST: 0.32,
  };
  const activeCutoffRatio = categoryCutoffPercents[category] || 0.45;
  const cutoffScore = Math.round((a.max_score || 100) * activeCutoffRatio * 10) / 10;
  const cutoffCleared = a.score >= cutoffScore;
  const cutoffMargin = Math.round((a.score - cutoffScore) * 10) / 10;

  // Potential Score vs Actual Score (MathonGo Marks Diagnostic)
  const marksLostToNegatives = negativePenalty;
  const unattemptedOpportunityMarks = Math.round(a.unanswered_count * 0.4 * marksPerQ);
  const potentialScore = Math.min(a.max_score, Math.round(a.score + marksLostToNegatives + unattemptedOpportunityMarks));
  const potentialMarksGain = Math.max(0, potentialScore - a.score);

  // Wasted Time Telemetry (MathonGo / Testbook)
  const wastedTimeSec = (timeTakenSec > 0 && attemptedCount > 0) ? Math.round(avgSecPerQuestion * a.wrong_count) : 0;
  const wastedTimeStr = wastedTimeSec > 0 ? `${Math.floor(wastedTimeSec / 60)}m ${wastedTimeSec % 60}s` : "0m";

  // Performance Tier
  let tier = { 
    label: "Topper Tier 🏆", 
    color: "text-emerald-700 bg-emerald-500/10 border-emerald-400/30", 
    desc: "Outstanding performance! You are leading at the top of the All-India merit list." 
  };
  if (percent < 40) {
    tier = { 
      label: "Needs Intensive Practice 📚", 
      color: "text-rose-400 bg-rose-500/10 border-rose-400/30", 
      desc: "Strengthen basics and review concept gaps in your mistakes below." 
    };
  } else if (percent < 60) {
    tier = { 
      label: "Average / Room to Grow ⚡", 
      color: "text-amber-400 bg-amber-500/10 border-amber-400/30", 
      desc: "Solid effort. Boost negative mark control and speed to climb ranks." 
    };
  } else if (percent < 80) {
    tier = { 
      label: "Strong Contender 🎯", 
      color: "text-blue-400 bg-blue-500/10 border-blue-400/30", 
      desc: "Great score! A little more precision will push you into the top 1%." 
    };
  }

  // Recharts: Peer Comparison Data
  const peerChartData = [
    {
      metric: "Score",
      You: Number(formatScore(a.score)),
      Topper: Number(formatScore(peer.topper_score)),
      Average: Number(formatScore(peer.average_score)),
    },
    {
      metric: "Accuracy %",
      You: Number(accuracyPercent),
      Topper: Number(peer.topper_accuracy),
      Average: Number(peer.average_accuracy),
    },
    {
      metric: "Attempt %",
      You: Number(attemptRate),
      Topper: Math.min(100, Math.round((peer.topper_attempted / (totalQuestions || 1)) * 100)),
      Average: Math.min(100, Math.round((peer.average_attempted / (totalQuestions || 1)) * 100)),
    },
  ];

  // Recharts: Radar Sectional Mastery
  const radarData = sectionPerformanceList.map((sec) => ({
    subject: sec.name.length > 12 ? `${sec.name.slice(0, 10)}..` : sec.name,
    fullName: sec.name,
    accuracy: sec.secAccuracy,
    scoreRate: sec.secPercentage,
    fullMark: 100,
  }));

  // Recharts: Sectional Scores Bar Data
  const sectionalBarData = sectionPerformanceList.map((sec) => ({
    subject: sec.name.length > 12 ? `${sec.name.slice(0, 10)}..` : sec.name,
    fullName: sec.name,
    "Net Score": sec.secScore,
    "Max Marks": sec.secMax,
    "Penalty Lost": sec.secPenalty,
  }));

  // Recharts: Sectional Efficiency (Attempt Rate vs Accuracy)
  const efficiencyChartData = sectionPerformanceList.map((sec) => ({
    subject: sec.name.length > 12 ? `${sec.name.slice(0, 10)}..` : sec.name,
    fullName: sec.name,
    "Accuracy %": sec.secAccuracy,
    "Attempt Rate %": sec.secAttemptRate,
  }));

  // Recharts: Donut Breakdown Data
  const pieBreakdownData = [
    { name: "Correct", value: a.correct_count, color: "#10B981" },
    { name: "Incorrect", value: a.wrong_count, color: "#F43F5E" },
    { name: "Unattempted", value: a.unanswered_count, color: "#94A3B8" },
  ];

  // AI Revision Strategic Action Items
  const mistakeSections = sectionPerformanceList
    .filter((s) => s.stats.wrong > 0)
    .sort((a, b) => b.stats.wrong - a.stats.wrong);
  const primaryWeakSection = mistakeSections[0];

  return (
    <Section>
      <div className="max-w-6xl mx-auto space-y-8 pb-20 font-sans">
        
        {/* ================= 0. TOP ACTION & NAVIGATION BAR ================= */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
            </Link>
            <Badge variant="outline" className="text-xs font-semibold border-indigo-200 text-indigo-700 bg-indigo-50/70 hidden sm:inline-flex">
              National CBT Assessment System
            </Badge>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handleShareScore}
              className="rounded-xl font-bold text-xs gap-1.5 border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs cursor-pointer"
            >
              {copiedShare ? <CheckCheck className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4 text-indigo-600" />}
              {copiedShare ? "Copied!" : "Share Score"}
            </Button>
            
            <Button
              variant="outline"
              size="sm"
              onClick={downloadCertificate}
              className="rounded-xl font-bold text-xs gap-1.5 border-amber-300 bg-amber-50 hover:bg-amber-100/80 text-amber-900 shadow-xs cursor-pointer"
            >
              <Award className="h-4 w-4 text-amber-600" /> Download Certificate
            </Button>

            <Button
              asChild
              size="sm"
              variant="outline"
              className="rounded-xl font-bold text-xs gap-1.5 border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-xs"
            >
              <Link to="/cbt/$testId/leaderboard" params={{ testId }}>
                <Trophy className="h-4 w-4 text-amber-500" /> Live Leaderboard
              </Link>
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {effectiveAttemptId && (
              <Link to="/cbt/$testId/mistakes" params={{ testId }} search={{ attempt: effectiveAttemptId }}>
                <Button variant="outline" size="sm" className="gap-1.5 rounded-full">
                  <Search className="h-3.5 w-3.5" /> Full Question Review
                </Button>
              </Link>
            )}
            <Link to="/cbt/$testId/leaderboard" params={{ testId }}>
              <Button variant="outline" size="sm" className="gap-1.5 rounded-full">
                <Trophy className="h-3.5 w-3.5 text-amber-500" /> Leaderboard
              </Button>
            </Link>
            <Button onClick={downloadCertificate} size="sm" className="gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-600 hover:to-orange-600 border-0">
              <Award className="h-3.5 w-3.5" /> Certificate
            </Button>
          </div>
        </div>

<<<<<<< HEAD
        {/* 1. HERO PERFORMANCE BANNER */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-2xl"
        >
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 -bottom-24 h-64 w-64 rounded-full bg-amber-500/15 blur-3xl" />

          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3 max-w-xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                  <Sparkles className="h-3 w-3 text-amber-400" /> Performance Report Card
                </span>
                <span className={cn("inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold", verdict.color)}>
                  {verdict.label}
                </span>
                {track?.score_delta_percent != null && (
                  <span className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold",
                    track.score_delta_percent >= 0
                      ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
                      : "border-rose-400/30 bg-rose-500/15 text-rose-300",
                  )}>
                    {track.score_delta_percent >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {track.score_delta_percent >= 0 ? "+" : ""}{track.score_delta_percent}% vs previous test
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {a.test?.title ?? "CBT Test"}
              </h1>

              <p className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>Student: <strong className="text-white">{data.student_name}</strong></span>
                <span>•</span>
                <span>Submitted: {new Date(a.submitted_at ?? Date.now()).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
              </p>
            </div>

            {/* Score Ring + Key Hero Pills */}
            <div className="relative flex flex-wrap items-center gap-5 sm:gap-7">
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

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-300">Net Score</div>
                  <div className="mt-1 text-xl font-extrabold text-white tabular-nums">
                    {formatScore(a.score)}<span className="text-xs font-normal text-slate-400">/{a.max_score}</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-3 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-amber-200">Rank & Percentile</div>
                  <div className="mt-1 text-xl font-extrabold text-amber-300 tabular-nums">
                    #{data.rank}<span className="text-xs font-normal text-amber-200/75">/{data.total_participants}</span>
                  </div>
                  <div className="text-[10px] text-amber-200/90">{analytics?.percentile ?? 100}%ile</div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-md">
                  <div className="text-[10px] uppercase tracking-wider text-slate-300">Time Taken</div>
                  <div className="mt-1 text-xl font-extrabold text-sky-300 tabular-nums">
                    {fmtDuration(analytics?.time_taken_seconds)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {analytics?.avg_time_per_question_sec ? `${analytics.avg_time_per_question_sec}s / Q` : "Timed"}
=======
        {/* ================= 1. HERO DIAGNOSTIC SCORECARD ================= */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B0F19] via-[#111827] to-[#1E1B4B] text-white p-6 sm:p-10 shadow-2xl border border-indigo-500/20"
        >
          {/* Subtle Ambient Background Orbs */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 space-y-7">
            
            {/* Header: Candidate Identity & Diagnostic Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-6">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-black uppercase tracking-widest text-indigo-300 flex items-center gap-1 bg-indigo-950/60 border border-indigo-800/60 px-2.5 py-0.5 rounded-lg">
                    <Sparkles className="h-3 w-3 text-amber-400" /> All-India Diagnostic Scorecard
                  </span>
                  {negativeMarking && (
                    <span className="text-[10px] font-bold text-rose-300 bg-rose-950/50 border border-rose-800/40 px-2 py-0.5 rounded-lg">
                      Negative Marking Active (-{negativeMarks})
                    </span>
                  )}
                </div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight pt-1">
                  {a.test?.title}
                </h1>
                <p className="text-xs text-slate-300 flex items-center gap-2 flex-wrap pt-0.5">
                  <span className="flex items-center gap-1 font-semibold text-white">
                    <Medal className="w-3.5 h-3.5 text-amber-400" /> {data.student_name}
                  </span>
                  <span className="text-slate-500">•</span>
                  <span className="text-slate-400">
                    Evaluated: {new Date(a.submitted_at ?? Date.now()).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </span>
                  {timeTakenSec > 0 && (
                    <>
                      <span className="text-slate-500">•</span>
                      <span className="text-indigo-300 font-semibold flex items-center gap-1">
                        <Clock className="w-3 h-3 text-indigo-400" /> Time Spent: {timeTakenMinStr} / {totalDurationMin}m
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex sm:flex-col items-end justify-between sm:justify-center gap-1.5 shrink-0">
                <Badge variant="outline" className={cn("px-3.5 py-1.5 font-bold text-xs border backdrop-blur-md shadow-lg", tier.color)}>
                  {tier.label}
                </Badge>
                <span className="text-[11px] text-slate-300 hidden sm:block text-right max-w-[240px]">
                  {tier.desc}
                </span>
              </div>
            </div>

            {/* Core 4 Big Stat Callouts */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              
              {/* Score Tile */}
              <div className="bg-white/[0.04] backdrop-blur-xl rounded-2xl p-4 sm:p-5 border border-white/10 flex flex-col justify-between hover:bg-white/[0.07] transition group">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">Final Net Score</span>
                  <Award className="w-4 h-4 text-indigo-400 opacity-60 group-hover:opacity-100 transition" />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-white">{formatScore(a.score)}</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-400">/ {a.max_score}</span>
                </div>
                <div className="mt-3 text-[11px] text-emerald-400 font-bold flex items-center justify-between border-t border-white/5 pt-2">
                  <span className="flex items-center gap-1">
                    <TrendingUp className="w-3.5 h-3.5" /> {percent}% Aggregate
                  </span>
                  <span className="text-slate-400 font-mono text-[10px]">
                    +{grossMarks} / -{negativePenalty.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* All-India Rank Tile */}
              <div className="bg-white/[0.04] backdrop-blur-xl rounded-2xl p-4 sm:p-5 border border-white/10 flex flex-col justify-between hover:bg-white/[0.07] transition group">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">All-India Rank</span>
                  <Trophy className="w-4 h-4 text-amber-400 opacity-80 group-hover:scale-110 transition" />
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-amber-300">#{data.rank}</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-400">/ {data.total_participants}</span>
                </div>
                <div className="mt-3 text-[11px] text-amber-400 font-bold flex items-center justify-between border-t border-white/5 pt-2">
                  <span>Top {Math.max(1, Math.round((data.rank / (data.total_participants || 1)) * 100))}% Nationally</span>
                  <span className="text-slate-400 text-[10px]">{data.total_participants} Aspirants</span>
                </div>
              </div>

              {/* Percentile Tile */}
              <div className="bg-white/[0.04] backdrop-blur-xl rounded-2xl p-4 sm:p-5 border border-white/10 flex flex-col justify-between hover:bg-white/[0.07] transition group">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">Percentile</span>
                  <Flame className="w-4 h-4 text-indigo-300 opacity-70 group-hover:scale-110 transition" />
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-indigo-200">{percentile}</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-400">%ile</span>
                </div>
                <div className="mt-3 text-[11px] text-indigo-300 font-bold flex items-center justify-between border-t border-white/5 pt-2">
                  <span>Ahead of {percentile}% students</span>
                  <span className="text-slate-400 text-[10px]">Rank Formula</span>
                </div>
              </div>

              {/* Accuracy % Tile */}
              <div className="bg-white/[0.04] backdrop-blur-xl rounded-2xl p-4 sm:p-5 border border-white/10 flex flex-col justify-between hover:bg-white/[0.07] transition group">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">Precision Accuracy</span>
                  <Target className="w-4 h-4 text-emerald-400 opacity-80 group-hover:scale-110 transition" />
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl sm:text-4xl lg:text-5xl font-black text-emerald-300">{accuracyPercent}</span>
                  <span className="text-xs sm:text-sm font-bold text-slate-400">%</span>
                </div>
                <div className="mt-3 text-[11px] text-emerald-400 font-bold flex items-center justify-between border-t border-white/5 pt-2">
                  <span>{a.correct_count} of {attemptedCount} attempted</span>
                  <span className="text-slate-400 text-[10px]">{attemptRate}% Att. Rate</span>
                </div>
              </div>

            </div>

            {/* Cutoff Clearance Indicator & Score Meter */}
            <div className="rounded-2xl bg-white/[0.03] backdrop-blur-md p-4 sm:p-5 border border-white/10 space-y-4">
              
              {/* Category Selection for Cutoff */}
              <div className="flex items-center justify-between flex-wrap gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">Category Cutoff:</span>
                  <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
                    {(["UR", "OBC", "EWS", "SC", "ST"] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCategory(cat);
                          try { localStorage.setItem("cbt_student_category", cat); } catch {}
                        }}
                        className={cn(
                          "px-2.5 py-0.5 rounded-lg text-xs font-black transition cursor-pointer",
                          category === cat
                            ? "bg-amber-400 text-slate-950 shadow-xs"
                            : "text-slate-300 hover:text-white hover:bg-white/10"
                        )}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="text-[11px] text-amber-300/90 font-medium">
                  {category} Qualifying Cutoff: ~{(activeCutoffRatio * 100).toFixed(0)}% ({cutoffScore} Marks)
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                    Predicted Qualifying Clearance ({category}):
                  </span>
                  <span className="text-xs font-mono font-extrabold text-amber-300">
                    {cutoffScore} Marks
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {cutoffCleared ? (
                    <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-xs font-black gap-1 py-1 px-3">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      CLEARED MERIT CUTOFF (+{cutoffMargin} MARKS MARGIN)
                    </Badge>
                  ) : (
                    <Badge className="bg-rose-500/20 text-rose-300 border-rose-500/40 text-xs font-black gap-1 py-1 px-3">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      BORDERLINE (NEEDS +{Math.abs(cutoffMargin)} MARKS TO CLEAR)
                    </Badge>
                  )}
                </div>
              </div>

              {/* Cutoff Meter Bar */}
              <div className="space-y-1.5 pt-1">
                <div className="relative h-3 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full transition-all duration-500 rounded-full",
                      cutoffCleared ? "bg-gradient-to-r from-indigo-500 to-emerald-400" : "bg-gradient-to-r from-rose-500 to-amber-500"
                    )}
                    style={{ width: `${Math.min(100, Math.max(0, (a.score / (a.max_score || 100)) * 100))}%` }}
                  />
                  {/* Cutoff threshold mark */}
                  <div
                    className="absolute top-0 bottom-0 w-1 bg-amber-400 z-10 shadow-sm"
                    style={{ left: `${Math.min(95, Math.max(5, (cutoffScore / (a.max_score || 100)) * 100))}%` }}
                    title={`Cutoff: ${cutoffScore}`}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-400 pt-0.5">
                  <span>0 Marks</span>
                  <span className="text-amber-300 font-semibold">Cutoff: {cutoffScore}</span>
                  <span className="text-white font-bold">Your Score: {formatScore(a.score)}</span>
                  <span>Max: {a.max_score}</span>
                </div>
              </div>

              {/* Potential Score vs Net Score Diagnostic (MathonGo Marks Diagnostic) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="rounded-xl bg-white/[0.04] p-3 border border-white/10 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                    <span>Actual Net Score</span>
                    <Award className="w-3.5 h-3.5 text-indigo-400" />
                  </div>
                  <div className="text-2xl font-black text-white mt-1">
                    {formatScore(a.score)} <span className="text-xs font-normal text-slate-400">/ {a.max_score}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    Penalty lost: -{negativePenalty} marks
                  </div>
                </div>

                <div className="rounded-xl bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent p-3 border border-amber-400/30 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[11px] text-amber-300 font-bold uppercase tracking-wider">
                    <span>Potential Score 🚀</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                  <div className="text-2xl font-black text-amber-300 mt-1">
                    {potentialScore} <span className="text-xs font-normal text-slate-400">/ {a.max_score}</span>
                  </div>
                  <div className="text-[10px] text-amber-200/90 font-medium mt-1">
                    Score without unforced errors
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-500/10 p-3 border border-emerald-400/20 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-bold uppercase tracking-wider">
                    <span>Marks Recovery Scope</span>
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-black text-emerald-300 mt-1">
                    +{potentialMarksGain} <span className="text-xs font-normal text-emerald-400/80">Marks</span>
                  </div>
                  <div className="text-[10px] text-emerald-300/80 mt-1">
                    +{marksLostToNegatives} from negatives + {unattemptedOpportunityMarks} from easy skips
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
                  </div>
                </div>
              </div>
            </div>
<<<<<<< HEAD
          </div>
        </motion.div>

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
          {/* Question Outcome Donut */}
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

          {/* Class Score Distribution */}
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

          {/* Topic / Subject Mastery */}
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
                    <div className="mt-1 font-bold text-sm">{analytics.strongest_topic.topic}</div>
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
                    <div className="mt-1 font-bold text-sm">{analytics.weakest_topic.topic}</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {analytics.weakest_topic.wrong} wrong, {analytics.weakest_topic.unanswered} skipped — revise key concepts here!
                    </div>
                  </div>
=======

            {/* Speed, Pace & Wasted Time Telemetry Strip */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {avgSecPerQuestion > 0 && (
                <div className="rounded-2xl bg-white/[0.02] p-3.5 border border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Timer className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-200">Solving Pace: <span className="font-mono text-cyan-300 font-extrabold">{avgSecPerQuestion}s / Q</span></div>
                      <div className="text-[11px] text-slate-400">{attemptedCount} attempted in {timeTakenMinStr}</div>
                    </div>
                  </div>
                  <Badge variant="outline" className="border-cyan-400/40 bg-cyan-500/10 text-cyan-300 text-[10px] font-bold self-start sm:self-auto">
                    {avgSecPerQuestion < 50 ? "Rapid & Decisive ⚡" : avgSecPerQuestion < 90 ? "Optimal & Steady ⚖️" : "Deliberate 🔍"}
                  </Badge>
                </div>
              )}

              {wastedTimeSec > 0 && a.wrong_count > 0 && (
                <div className="rounded-2xl bg-rose-500/10 p-3.5 border border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-rose-400 shrink-0" />
                    <div>
                      <div className="font-bold text-rose-200">Wasted Time on Mistakes: <span className="font-mono text-rose-300 font-extrabold">~{wastedTimeStr}</span></div>
                      <div className="text-[11px] text-rose-300/80">Spent on {a.wrong_count} questions lost to negative marking</div>
                    </div>
                  </div>
                  <Badge variant="outline" className="border-rose-400/40 bg-rose-500/20 text-rose-300 text-[10px] font-bold self-start sm:self-auto">
                    Time Leakage ⚠️
                  </Badge>
                </div>
              )}
            </div>

            {/* Question Breakdown Strip */}
            <div className="rounded-2xl bg-black/30 p-4 border border-white/5 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                  <BarChart3 className="w-3.5 h-3.5 text-indigo-400" /> Exam Question Composition:
                </span>
                <span className="font-mono text-slate-400">{totalQuestions} Total Questions Evaluated</span>
              </div>

              {/* Multi-segment Strip */}
              {(() => {
                const safeTotal = totalQuestions || 1;
                return (
                  <div className="h-3.5 w-full rounded-full bg-white/10 overflow-hidden flex shadow-inner">
                    <div 
                      style={{ width: `${(a.correct_count / safeTotal) * 100}%` }} 
                      className="bg-emerald-500 hover:brightness-110 transition-all cursor-pointer" 
                      title={`Correct: ${a.correct_count}`} 
                      onClick={() => setReviewFilter("correct")}
                    />
                    <div 
                      style={{ width: `${(a.wrong_count / safeTotal) * 100}%` }} 
                      className="bg-rose-500 hover:brightness-110 transition-all cursor-pointer" 
                      title={`Incorrect: ${a.wrong_count}`} 
                      onClick={() => setReviewFilter("mistakes")}
                    />
                    <div 
                      style={{ width: `${(a.unanswered_count / safeTotal) * 100}%` }} 
                      className="bg-slate-500 hover:brightness-110 transition-all cursor-pointer" 
                      title={`Unattempted: ${a.unanswered_count}`} 
                      onClick={() => setReviewFilter("unanswered")}
                    />
                  </div>
                );
              })()}

              {/* Legend & Score Formula */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                <button 
                  type="button"
                  onClick={() => setReviewFilter("correct")} 
                  className="flex items-center gap-2 text-left hover:opacity-80 cursor-pointer"
                >
                  <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0 shadow-xs" />
                  <span className="text-slate-300">Correct: <strong className="text-white">{a.correct_count}</strong></span>
                </button>
                <button 
                  type="button"
                  onClick={() => setReviewFilter("mistakes")} 
                  className="flex items-center gap-2 text-left hover:opacity-80 cursor-pointer"
                >
                  <span className="w-3 h-3 rounded-full bg-rose-500 shrink-0 shadow-xs" />
                  <span className="text-slate-300">Incorrect: <strong className="text-white">{a.wrong_count}</strong></span>
                </button>
                <button 
                  type="button"
                  onClick={() => setReviewFilter("unanswered")} 
                  className="flex items-center gap-2 text-left hover:opacity-80 cursor-pointer"
                >
                  <span className="w-3 h-3 rounded-full bg-slate-500 shrink-0 shadow-xs" />
                  <span className="text-slate-300">Skipped: <strong className="text-white">{a.unanswered_count}</strong></span>
                </button>
                <div className="flex items-center gap-1.5 text-amber-300 font-mono text-[11px] justify-end sm:justify-start">
                  <span>Net: +{grossMarks} - {negativePenalty.toFixed(2)} = <strong>{formatScore(a.score)}</strong></span>
                </div>
              </div>
            </div>

          </div>
        </motion.div>

        {/* ================= 2. PEER BENCHMARKING & COMPARATIVE METRICS ================= */}
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" /> Peer Benchmarking & Cohort Comparison
              </h2>
              <p className="text-xs text-slate-500">
                Direct head-to-head comparison of your performance against the Test Topper and Cohort Average.
              </p>
            </div>
            <Badge variant="outline" className="text-xs font-bold text-amber-800 bg-amber-50 border-amber-200">
              All-India Peer Data
            </Badge>
          </div>

          {/* 3 Benchmarking Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Score Comparison Card */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Score Benchmark</span>
                <Badge variant="outline" className="text-[10px] font-extrabold text-indigo-700 bg-indigo-50 border-indigo-200">
                  Marks
                </Badge>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" /> You
                  </span>
                  <span className="font-mono font-black text-indigo-700 text-sm">{formatScore(a.score)}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${Math.min(100, (a.score / (a.max_score || 1)) * 100)}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-medium text-slate-600 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Topper
                  </span>
                  <span className="font-mono font-bold text-amber-700">{formatScore(peer.topper_score)}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full" style={{ width: `${Math.min(100, (peer.topper_score / (a.max_score || 1)) * 100)}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-medium text-slate-500 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Average
                  </span>
                  <span className="font-mono font-bold text-slate-600">{formatScore(peer.average_score)}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-slate-400 h-full rounded-full" style={{ width: `${Math.min(100, (peer.average_score / (a.max_score || 1)) * 100)}%` }} />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 font-medium">
                {a.score >= peer.topper_score ? (
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> You set the benchmark score!
                  </span>
                ) : (
                  <span>Gap to Topper: <strong className="text-rose-600 font-mono">-{formatScore(peer.topper_score - a.score)} marks</strong></span>
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
                )}
              </div>
            </div>

<<<<<<< HEAD
            {effectiveAttemptId && (
              <Link to="/cbt/$testId/mistakes" params={{ testId }} search={{ attempt: effectiveAttemptId }} className="mt-4">
                <Button variant="secondary" className="w-full gap-2 rounded-xl text-xs">
                  <BookOpen className="h-3.5 w-3.5" /> Practice Wrong Questions ({data.mistakes.length})
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* 4. SUBJECT / TOPIC BREAKDOWN TABLE & BAR CHART */}
        {topicChartData.length > 0 && (
          <div className="glass-strong rounded-3xl border border-border/60 p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">Subject & Topic-Wise Deep Dive</h2>
                <p className="text-xs text-muted-foreground">Accuracy, marks earned, and status across every topic in this test</p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2 items-center">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topicChartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis dataKey="topic" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Correct" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Wrong" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Skipped" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2.5">
                {(analytics?.topic_stats ?? []).map((t: any) => (
                  <div key={t.topic} className="rounded-2xl border border-border/60 bg-background/50 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-sm">{t.topic}</div>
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
=======
            {/* Accuracy Benchmark Card */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Precision Accuracy</span>
                <Badge variant="outline" className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border-emerald-200">
                  Percentage
                </Badge>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> You
                  </span>
                  <span className="font-mono font-black text-emerald-700 text-sm">{accuracyPercent}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-emerald-600 h-full rounded-full" style={{ width: `${Number(accuracyPercent)}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-medium text-slate-600 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Topper
                  </span>
                  <span className="font-mono font-bold text-amber-700">{peer.topper_accuracy}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full" style={{ width: `${peer.topper_accuracy}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-medium text-slate-500 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Average
                  </span>
                  <span className="font-mono font-bold text-slate-600">{peer.average_accuracy}%</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-slate-400 h-full rounded-full" style={{ width: `${peer.average_accuracy}%` }} />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 font-medium">
                {Number(accuracyPercent) >= peer.average_accuracy ? (
                  <span className="text-emerald-600 font-bold">+{Math.round(Number(accuracyPercent) - peer.average_accuracy)}% higher than cohort average</span>
                ) : (
                  <span className="text-rose-600 font-bold">-{Math.round(peer.average_accuracy - Number(accuracyPercent))}% below cohort average</span>
                )}
              </div>
            </div>

            {/* Questions Attempted Benchmark */}
            <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Attempt Volume</span>
                <Badge variant="outline" className="text-[10px] font-extrabold text-blue-700 bg-blue-50 border-blue-200">
                  Questions
                </Badge>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> You
                  </span>
                  <span className="font-mono font-black text-blue-700 text-sm">{attemptedCount} / {totalQuestions}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                  <div className="bg-blue-600 h-full rounded-full" style={{ width: `${Number(attemptRate)}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-medium text-slate-600 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Topper
                  </span>
                  <span className="font-mono font-bold text-amber-700">{peer.topper_attempted} Qs</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full" style={{ width: `${Math.min(100, (peer.topper_attempted / (totalQuestions || 1)) * 100)}%` }} />
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-medium text-slate-500 flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Average
                  </span>
                  <span className="font-mono font-bold text-slate-600">{peer.average_attempted} Qs</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-slate-400 h-full rounded-full" style={{ width: `${Math.min(100, (peer.average_attempted / (totalQuestions || 1)) * 100)}%` }} />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 font-medium">
                <span>Attempt Efficiency: <strong>{attemptRate}% of total paper</strong></span>
              </div>
            </div>

          </div>
        </div>

        {/* ================= 3. MULTI-CHART DIAGNOSTIC HUB (RECHARTS) ================= */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-7 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-600" /> Interactive Diagnostic Visualizations
              </h2>
              <p className="text-xs text-slate-500">
                Visualize cohort dynamics, question distribution, and sectional spider strengths.
              </p>
            </div>

            {/* Chart Navigation Tabs */}
            <div className="flex rounded-2xl bg-slate-100 p-1 text-xs font-bold flex-wrap gap-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setChartTab("peer")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5",
                  chartTab === "peer" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Trophy className="w-3.5 h-3.5" /> Peer Benchmark
              </button>

              <button
                type="button"
                onClick={() => setChartTab("sectional")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5",
                  chartTab === "sectional" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Compass className="w-3.5 h-3.5" /> Sectional Mastery
              </button>

              <button
                type="button"
                onClick={() => setChartTab("efficiency")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5",
                  chartTab === "efficiency" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                <TrendingUp className="w-3.5 h-3.5" /> Efficiency Curve
              </button>

              <button
                type="button"
                onClick={() => setChartTab("breakdown")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1.5",
                  chartTab === "breakdown" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                <PieChartIcon className="w-3.5 h-3.5" /> Question Donut
              </button>
            </div>
          </div>

          {/* Chart Display Area */}
          {isClientMounted ? (
            <div className="h-72 sm:h-80 w-full pt-2">
              {/* 1. Peer Comparison Bar Chart */}
              {chartTab === "peer" && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={peerChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="metric" tick={{ fill: "#475569", fontSize: 12, fontWeight: 700 }} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <Tooltip 
                      contentStyle={{ borderRadius: 14, border: "1px solid #e2e8f0", boxShadow: "0 4px 12px rgba(0,0,0,0.05)", fontSize: 12 }} 
                    />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar dataKey="You" fill="#6366F1" radius={[6, 6, 0, 0]} barSize={36} />
                    <Bar dataKey="Topper" fill="#F59E0B" radius={[6, 6, 0, 0]} barSize={36} />
                    <Bar dataKey="Average" fill="#94A3B8" radius={[6, 6, 0, 0]} barSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              )}

              {/* 2. Sectional Mastery Chart (Radar or Bar depending on count and preference) */}
              {chartTab === "sectional" && (
                <div className="w-full h-full flex flex-col">
                  {sectionNames.length >= 3 && (
                    <div className="flex justify-end pb-2">
                      <div className="flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() => setSectionalChartType("radar")}
                          className={cn("px-2.5 py-1 rounded-md transition cursor-pointer", sectionalChartType === "radar" ? "bg-white shadow-xs text-indigo-600" : "text-slate-500")}
                        >
                          Radar (Spider)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSectionalChartType("bars")}
                          className={cn("px-2.5 py-1 rounded-md transition cursor-pointer", sectionalChartType === "bars" ? "bg-white shadow-xs text-indigo-600" : "text-slate-500")}
                        >
                          Bar Comparison
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex-1 min-h-0">
                    {sectionNames.length >= 3 && sectionalChartType === "radar" ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart cx="50%" cy="50%" outerRadius="75%" data={radarData}>
                          <PolarGrid stroke="#e2e8f0" strokeDasharray="3 3" />
                          <PolarAngleAxis dataKey="subject" tick={{ fill: "#334155", fontSize: 11, fontWeight: 700 }} />
                          <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                          <Radar name="Accuracy %" dataKey="accuracy" stroke="#6366F1" fill="#6366F1" fillOpacity={0.4} />
                          <Radar name="Score Rate %" dataKey="scoreRate" stroke="#10B981" fill="#10B981" fillOpacity={0.25} />
                          <Tooltip contentStyle={{ borderRadius: 14, border: "1px solid #e2e8f0", fontSize: 12 }} />
                          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                        </RadarChart>
                      </ResponsiveContainer>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={sectionalBarData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                          <XAxis dataKey="subject" tick={{ fill: "#475569", fontSize: 12, fontWeight: 700 }} />
                          <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} />
                          <Tooltip contentStyle={{ borderRadius: 14, border: "1px solid #e2e8f0", fontSize: 12 }} />
                          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                          <Bar dataKey="Net Score" fill="#10B981" radius={[6, 6, 0, 0]} barSize={28} />
                          <Bar dataKey="Max Marks" fill="#E2E8F0" radius={[6, 6, 0, 0]} barSize={28} />
                          <Bar dataKey="Penalty Lost" fill="#F43F5E" radius={[6, 6, 0, 0]} barSize={28} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>
              )}

              {/* 3. Accuracy vs Attempt Efficiency Chart */}
              {chartTab === "efficiency" && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={efficiencyChartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="subject" tick={{ fill: "#475569", fontSize: 12, fontWeight: 700 }} />
                    <YAxis domain={[0, 100]} tick={{ fill: "#94a3b8", fontSize: 11 }} unit="%" />
                    <Tooltip contentStyle={{ borderRadius: 14, border: "1px solid #e2e8f0", fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar dataKey="Accuracy %" fill="#10B981" radius={[6, 6, 0, 0]} barSize={32} />
                    <Bar dataKey="Attempt Rate %" fill="#6366F1" radius={[6, 6, 0, 0]} barSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              )}

              {/* 4. Question Donut Chart */}
              {chartTab === "breakdown" && (
                <div className="flex flex-col sm:flex-row items-center justify-center h-full gap-6">
                  <div className="w-56 h-56 sm:w-64 sm:h-64 relative">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieBreakdownData}
                          innerRadius={60}
                          outerRadius={95}
                          paddingAngle={3}
                          dataKey="value"
                        >
                          {pieBreakdownData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                    {/* Donut Center Info */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                      <span className="text-2xl font-black text-slate-900 block leading-tight">{attemptRate}%</span>
                      <span className="text-[10px] uppercase font-bold text-slate-400">Attempted</span>
                    </div>
                  </div>

                  <div className="space-y-3 min-w-[200px]">
                    <button
                      type="button"
                      onClick={() => setReviewFilter("correct")}
                      className="w-full flex items-center justify-between text-xs bg-emerald-50 hover:bg-emerald-100 border border-emerald-100 p-2.5 rounded-xl transition cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2 font-bold text-emerald-800">
                        <span className="w-3 h-3 rounded-full bg-emerald-500" /> Correct
                      </span>
                      <span className="font-mono font-black text-emerald-900">{a.correct_count} ({Math.round((a.correct_count / (totalQuestions || 1)) * 100)}%)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewFilter("mistakes")}
                      className="w-full flex items-center justify-between text-xs bg-rose-50 hover:bg-rose-100 border border-rose-100 p-2.5 rounded-xl transition cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2 font-bold text-rose-800">
                        <span className="w-3 h-3 rounded-full bg-rose-500" /> Incorrect
                      </span>
                      <span className="font-mono font-black text-rose-900">{a.wrong_count} ({Math.round((a.wrong_count / (totalQuestions || 1)) * 100)}%)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReviewFilter("unanswered")}
                      className="w-full flex items-center justify-between text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 p-2.5 rounded-xl transition cursor-pointer text-left"
                    >
                      <span className="flex items-center gap-2 font-bold text-slate-700">
                        <span className="w-3 h-3 rounded-full bg-slate-400" /> Skipped
                      </span>
                      <span className="font-mono font-black text-slate-800">{a.unanswered_count} ({Math.round((a.unanswered_count / (totalQuestions || 1)) * 100)}%)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="h-72 w-full flex items-center justify-center bg-slate-50 rounded-2xl">
              <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            </div>
          )}
        </div>

        {/* ================= 4. SUBJECT & SECTION-WISE PERFORMANCE MATRIX ================= */}
        {sectionPerformanceList.length > 0 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-indigo-600" /> Sectional & Subject Performance Matrix
                </h2>
                <p className="text-xs text-slate-500">
                  Comprehensive audit of marks, precision accuracy, cutoff margins, and negative marks per exam portion.
                </p>
              </div>

              {/* Card vs Table View Toggle */}
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Badge variant="outline" className="text-xs font-bold text-indigo-700 bg-indigo-50 border-indigo-200">
                  {sectionPerformanceList.length} Portion{sectionPerformanceList.length > 1 ? "s" : ""}
                </Badge>
                <div className="flex rounded-xl bg-slate-100 p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setSectionViewMode("cards")}
                    className={cn(
                      "p-1.5 rounded-lg transition cursor-pointer",
                      sectionViewMode === "cards" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-500"
                    )}
                    title="Grid Cards View"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSectionViewMode("table")}
                    className={cn(
                      "p-1.5 rounded-lg transition cursor-pointer",
                      sectionViewMode === "table" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-500"
                    )}
                    title="Table View"
                  >
                    <TableIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* View 1: Card Grid View */}
            {sectionViewMode === "cards" && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectionPerformanceList.map((sec) => (
                  <div
                    key={sec.name}
                    className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4 hover:shadow-md transition flex flex-col justify-between"
                  >
                    <div className="space-y-4">
                      {/* Section Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-2xl p-2 rounded-2xl bg-slate-50 border border-slate-100 shrink-0">
                            {sec.meta.icon}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-black text-sm text-slate-900 truncate">
                              {sec.name}
                            </h3>
                            <span className="text-[11px] text-slate-400 font-medium block">
                              {sec.secTotal} Questions ({sec.secMax} Marks)
                            </span>
                          </div>
                        </div>
                        <Badge variant="outline" className={cn("text-[10px] font-extrabold shrink-0 border", sec.status.badgeColor)}>
                          {sec.status.label}
                        </Badge>
                      </div>

                      {/* Mini Stats 3-Grid */}
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="bg-emerald-50/80 border border-emerald-100 rounded-xl p-2">
                          <span className="text-[10px] text-emerald-700 font-bold uppercase block">Correct</span>
                          <span className="text-base font-black text-emerald-800">{sec.stats.correct}</span>
                        </div>
                        <div className="bg-rose-50/80 border border-rose-100 rounded-xl p-2">
                          <span className="text-[10px] text-rose-700 font-bold uppercase block">Wrong</span>
                          <span className="text-base font-black text-rose-800">{sec.stats.wrong}</span>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2">
                          <span className="text-[10px] text-slate-500 font-bold uppercase block">Skipped</span>
                          <span className="text-base font-black text-slate-700">{sec.stats.unanswered}</span>
                        </div>
                      </div>

                      {/* Section Accuracy & Score Bar */}
                      <div className="space-y-1.5 pt-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-slate-600">Accuracy:</span>
                          <span className="text-indigo-600 font-mono">{sec.secAccuracy}%</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={cn(
                              "h-full transition-all rounded-full",
                              sec.secAccuracy >= 75 ? "bg-emerald-500" : sec.secAccuracy >= 50 ? "bg-amber-500" : "bg-rose-500"
                            )}
                            style={{ width: `${sec.secAccuracy}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-500 pt-0.5 font-medium">
                          <span>Net: <strong className="text-slate-900 font-mono">{formatScore(sec.secScore)} / {sec.secMax}</strong></span>
                          <span className="font-mono text-slate-400">+{sec.secGross} / -{sec.secPenalty.toFixed(2)}</span>
                        </div>
                      </div>

                      {/* Sectional Cutoff Estimation */}
                      <div className="flex items-center justify-between text-[11px] bg-slate-50 p-2 rounded-xl border border-slate-200/80">
                        <span className="text-slate-600">
                          Cutoff: <strong>{sec.secCutoff} M</strong>
                        </span>
                        {sec.secCutoffCleared ? (
                          <span className="text-emerald-700 font-bold flex items-center gap-1">
                            <Check className="w-3 h-3" /> Cleared (+{sec.secCutoffMargin} M)
                          </span>
                        ) : (
                          <span className="text-rose-700 font-bold flex items-center gap-1">
                            <X className="w-3 h-3" /> Missed ({sec.secCutoffMargin} M)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actionable Advice Footer */}
                    <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-start gap-1.5">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span>{sec.status.advice}</span>
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
                    </div>
                  </div>
                ))}
              </div>
<<<<<<< HEAD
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
                  <AreaChart data={trendChartData}>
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
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} unit="%" />
                    <Tooltip formatter={(val: any, name: any) => [`${val}%`, name]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area type="monotone" dataKey="Percentage" stroke="#6366f1" strokeWidth={2.5} fill="url(#pctGrad)" />
                    <Area type="monotone" dataKey="Accuracy" stroke="#10b981" strokeWidth={2} fill="url(#accGrad)" />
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

        {/* 6. INLINE QUESTION-WISE SOLUTIONS PREVIEW */}
        {(data.all_answers?.length ?? 0) > 0 && (
          <div className="glass-strong rounded-3xl border border-border/60 p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Question-by-Question Review</h2>
                <p className="text-xs text-muted-foreground">Inspect your exact choices vs verified solutions</p>
              </div>
              <div className="flex flex-wrap gap-1 rounded-full bg-muted p-1 text-xs">
                {[
                  { key: "wrong", label: `Wrong (${wrongOnlyCount})` },
                  { key: "unanswered", label: `Skipped (${skippedOnlyCount})` },
                  { key: "correct", label: `Correct (${correctOnlyCount})` },
                  { key: "all", label: `All (${data.all_answers.length})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setReviewFilter(tab.key as any)}
                    className={cn(
                      "rounded-full px-3 py-1 font-medium transition",
                      reviewFilter === tab.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredQuestions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                No questions in this filter!
              </div>
            ) : (
              <div className="space-y-3">
                {filteredQuestions.slice(0, 25).map((q: any, idx: number) => (
                  <div key={q.question_id ?? idx} className="rounded-2xl border border-border/60 bg-background/60 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 text-sm font-semibold">
                        {q.is_correct ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                        ) : q.selected_option ? (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                        ) : (
                          <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <span>{q.question_text}</span>
                      </div>
                      <Badge variant="outline" className="shrink-0 text-[10px]">{q.topic}</Badge>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
                      {OPTION_KEYS.map((opt) => {
                        const isCorr = opt === q.correct_option;
                        const isSel = opt === q.selected_option;
=======
            )}

            {/* View 2: Detailed Matrix Table */}
            {sectionViewMode === "table" && (
              <div className="rounded-3xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[10px]">
                      <tr>
                        <th className="py-3.5 px-4 font-extrabold">Section / Subject</th>
                        <th className="py-3.5 px-3 font-extrabold text-center">Total Qs</th>
                        <th className="py-3.5 px-3 font-extrabold text-center">Attempted</th>
                        <th className="py-3.5 px-3 font-extrabold text-center text-emerald-700">Correct</th>
                        <th className="py-3.5 px-3 font-extrabold text-center text-rose-700">Wrong</th>
                        <th className="py-3.5 px-3 font-extrabold text-center text-slate-500">Skipped</th>
                        <th className="py-3.5 px-3 font-extrabold text-center">Accuracy</th>
                        <th className="py-3.5 px-3 font-extrabold text-right">Net Score</th>
                        <th className="py-3.5 px-3 font-extrabold text-center">Cutoff Status</th>
                        <th className="py-3.5 px-4 font-extrabold text-right">Diagnosis</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sectionPerformanceList.map((sec) => (
                        <tr key={sec.name} className="hover:bg-slate-50/50 transition">
                          <td className="py-3.5 px-4 font-bold text-slate-900 flex items-center gap-2">
                            <span>{sec.meta.icon}</span> {sec.name}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono">{sec.secTotal}</td>
                          <td className="py-3.5 px-3 text-center font-mono font-medium">{sec.secAttempted} ({sec.secAttemptRate}%)</td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-emerald-600">+{sec.stats.correct}</td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-rose-600">-{sec.stats.wrong}</td>
                          <td className="py-3.5 px-3 text-center font-mono text-slate-400">{sec.stats.unanswered}</td>
                          <td className="py-3.5 px-3 text-center font-mono font-extrabold text-indigo-700">{sec.secAccuracy}%</td>
                          <td className="py-3.5 px-3 text-right font-mono font-black text-slate-900">
                            {formatScore(sec.secScore)} / {sec.secMax}
                            <span className="block text-[10px] text-slate-400 font-normal">
                              +{sec.secGross} / -{sec.secPenalty.toFixed(2)}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-center">
                            {sec.secCutoffCleared ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold">
                                Qualified (+{sec.secCutoffMargin})
                              </Badge>
                            ) : (
                              <Badge className="bg-rose-50 text-rose-700 border-rose-200 text-[10px] font-bold">
                                Missed ({sec.secCutoffMargin})
                              </Badge>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <Badge variant="outline" className={cn("text-[10px] font-bold border", sec.status.badgeColor)}>
                              {sec.status.label}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          </div>
        )}

        {/* ================= 5. SMART WEAK AREA & AI REVISION STRATEGY ================= */}
        <div className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50/50 via-white to-purple-50/40 p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-indigo-600 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Actionable AI Exam Diagnostic
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight pt-1">
                Marks Booster Plan: How to Gain +15 to +20 Marks
              </h2>
              <p className="text-xs text-slate-600">
                Data-driven strategic recommendations based on your mistakes, leaked penalty marks, and attempt efficiency.
              </p>
            </div>
            <div className="bg-indigo-600 text-white px-4 py-2 rounded-2xl text-xs font-black self-start sm:self-auto shadow-md">
              Target Next Attempt: {Math.min(a.max_score, Math.round((a.score + 18) * 10) / 10)} Marks
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Action 1: Negative Marks Shield */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-black">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">1. Negative Mark Containment</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                You lost <strong className="text-rose-600">-{negativePenalty.toFixed(2)} marks</strong> to {a.wrong_count} incorrect answers. In competitive exams, eliminating blind guesses can elevate your percentile by <strong>~8-12%</strong> instantly.
              </p>
              <div className="text-[11px] font-semibold text-rose-700 bg-rose-50/80 p-2 rounded-xl border border-rose-100">
                Rule: Never guess unless you can eliminate at least 2 options!
              </div>
            </div>

            {/* Action 2: Weakest Portion Revision */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-black">
                <Target className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">2. Target Weakest Topic</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {primaryWeakSection ? (
                  <>
                    Your highest error rate was in <strong className="text-amber-700">{primaryWeakSection.name}</strong> ({primaryWeakSection.stats.wrong} mistakes). Focus your next 3 revision days strictly on this section.
                  </>
                ) : (
                  "Review the mistake questions in detail below to identify conceptual blind spots."
                )}
              </p>
              <div className="text-[11px] font-semibold text-amber-800 bg-amber-50/80 p-2 rounded-xl border border-amber-100">
                Focus: Revise core formulas & solve 30 practice questions.
              </div>
            </div>

            {/* Action 3: Speed & Question Triage */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-black">
                <Zap className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-slate-900">3. 2-Pass Test Strategy</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                You skipped <strong className="text-slate-800">{a.unanswered_count} questions</strong>. In Pass 1, clear all 100% confident questions in under 45 seconds each. In Pass 2, tackle calculations and reasoning puzzles.
              </p>
              <div className="text-[11px] font-semibold text-indigo-800 bg-indigo-50/80 p-2 rounded-xl border border-indigo-100">
                Result: Unlocks 6-8 additional high-accuracy questions!
              </div>
            </div>

          </div>

          {/* Negative Marks Leakage Breakdown Table / Pills */}
          {negativeLeakageTopics.length > 0 && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-500" /> Negative Marks Leakage Breakdown by Topic:
                </span>
                <span className="text-xs text-rose-600 font-bold">
                  Total Lost: -{negativePenalty.toFixed(2)} Marks
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                {negativeLeakageTopics.map((item) => (
                  <div key={item.topic} className="flex items-center justify-between p-2.5 rounded-xl border border-rose-100 bg-rose-50/40 text-xs">
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-slate-800 block truncate">{item.topic}</span>
                      <span className="text-[10px] text-slate-500">{item.wrongCount} mistakes in this topic</span>
                    </div>
                    <span className="font-mono font-black text-rose-700 shrink-0">
                      -{item.marksLost.toFixed(2)} M
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ================= 6. IN-DEPTH QUESTION & SOLUTION REVIEW ENGINE ================= */}
        <div className="space-y-6 pt-2">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                <Target className="w-5 h-5 text-indigo-600" /> In-Depth Question & Solution Review Engine
              </h2>
              <p className="text-xs text-slate-500">
                Inspect every question, your selected option, and official verified solutions with side-by-side diagnostics.
              </p>
            </div>

            {/* Real-Time Question Search Bar */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search question text or options..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-7 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Interactive Question Jump Palette (1..N Matrix with Auto-Filter-Sync) */}
          {data.all_answers && data.all_answers.length > 0 && (
            <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" /> Fast Jump Question Palette:
                </span>
                <span className="text-[11px] text-slate-400">Click any question number to scroll directly</span>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1 py-1">
                {data.all_answers.map((ans: any, idx: number) => {
                  const isCorrect = ans.is_correct;
                  const isUnanswered = ans.selected_option === null;
                  const isWrong = !isCorrect && !isUnanswered;
                  const qNum = ans.sort_order ?? idx + 1;

                  return (
                    <button
                      key={ans.id ?? idx}
                      type="button"
                      onClick={() => jumpToQuestion(ans)}
                      className={cn(
                        "w-8 h-8 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center shrink-0 border",
                        isCorrect
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                          : isWrong
                          ? "bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100"
                          : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                      )}
                      title={`Q.${qNum}: ${isCorrect ? "Correct" : isWrong ? "Incorrect" : "Unattempted"}`}
                    >
                      {qNum}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Review Filter Tabs & Section Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            
            {/* Status Tabs */}
            <div className="flex rounded-2xl bg-slate-100 p-1 text-xs font-bold flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setReviewFilter("all")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer",
                  reviewFilter === "all" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                All ({data.all_answers?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter("mistakes")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1",
                  reviewFilter === "mistakes" ? "bg-white text-rose-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                <XCircle className="w-3.5 h-3.5" /> Mistakes ({a.wrong_count})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter("notebook")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1",
                  reviewFilter === "notebook" ? "bg-amber-400 text-slate-950 font-black shadow-xs" : "text-amber-800 hover:text-amber-950"
                )}
              >
                <Bookmark className={cn("w-3.5 h-3.5", reviewFilter === "notebook" ? "fill-slate-950" : "fill-amber-500 text-amber-600")} /> 
                ⭐ Mistake Notebook ({bookmarkedIds.length})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter("correct")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1",
                  reviewFilter === "correct" ? "bg-white text-emerald-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Correct ({a.correct_count})
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter("unanswered")}
                className={cn(
                  "px-3 py-1.5 rounded-xl transition cursor-pointer flex items-center gap-1",
                  reviewFilter === "unanswered" ? "bg-white text-slate-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                <MinusCircle className="w-3.5 h-3.5" /> Skipped ({a.unanswered_count})
              </button>
            </div>

            {/* Portion / Section Selector Pills */}
            {sectionNames.length > 1 && (
              <div className="flex items-center gap-1.5 text-xs font-bold overflow-x-auto py-1">
                <span className="text-slate-400 text-[11px] uppercase tracking-wider shrink-0">Subject:</span>
                <button
                  type="button"
                  onClick={() => setSelectedSectionFilter("all")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg border transition cursor-pointer shrink-0 text-[11px]",
                    selectedSectionFilter === "all"
                      ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  )}
                >
                  All Portions
                </button>
                {sectionNames.map((sName) => (
                  <button
                    key={sName}
                    type="button"
                    onClick={() => setSelectedSectionFilter(sName)}
                    className={cn(
                      "px-2.5 py-1 rounded-lg border transition cursor-pointer shrink-0 text-[11px]",
                      selectedSectionFilter === sName
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    )}
                  >
                    {sName}
                  </button>
                ))}
              </div>
            )}

          </div>

          {/* Questions Render List */}
          {filteredQuestions.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto text-2xl">
                🔍
              </div>
              <h3 className="font-extrabold text-slate-800 text-base">No questions match your filter</h3>
              <p className="text-xs text-slate-500">Try changing the status filter or clearing your search keywords.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setReviewFilter("all");
                  setSelectedSectionFilter("all");
                  setSearchQuery("");
                }}
                className="rounded-xl text-xs"
              >
                Reset All Filters
              </Button>
            </div>
          ) : (
            <div className="space-y-5">
              {filteredQuestions.map((q: any, idx: number) => {
                const isCorrect = q.is_correct;
                const isUnanswered = q.selected_option === null;
                const isWrong = !isCorrect && !isUnanswered;
                const secMeta = getSectionMeta(q.topic || "General");
                const qNumber = q.sort_order ?? idx + 1;
                const isHighlighted = activeQuestionId === q.id;
                const { questionText, solutionText } = extractQuestionAndSolution(q.question_text, (q as any)?.explanation);

                return (
                  <div
                    key={q.id ?? idx}
                    id={`question-card-${q.id}`}
                    className={cn(
                      "rounded-3xl border bg-white p-5 sm:p-7 shadow-xs space-y-5 transition-all duration-300",
                      isHighlighted
                        ? "ring-4 ring-indigo-400 border-indigo-500 shadow-lg"
                        : "border-slate-200/90 hover:border-slate-300"
                    )}
                  >
                    {/* Top Question Meta Row */}
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 px-3 py-1 rounded-xl">
                          Q.{qNumber}
                        </span>
                        <Badge variant="outline" className="text-[11px] font-bold gap-1 text-slate-700 bg-slate-50 border-slate-200">
                          <span>{secMeta.icon}</span> {q.topic || "General Portion"}
                        </Badge>
                        <span className="text-[11px] font-semibold text-slate-400">
                          +{marksPerQ} Marks
                        </span>

                        {/* Mistake Notebook Bookmark Button */}
                        <button
                          type="button"
                          onClick={() => toggleBookmark(q.id)}
                          className={cn(
                            "flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl border transition cursor-pointer",
                            bookmarkedIds.includes(q.id)
                              ? "bg-amber-100 text-amber-900 border-amber-300 shadow-xs"
                              : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50 hover:text-slate-800"
                          )}
                          title="Save question to Mistake Notebook for quick revision"
                        >
                          <Bookmark className={cn("w-3.5 h-3.5", bookmarkedIds.includes(q.id) ? "fill-amber-500 text-amber-600" : "text-slate-400")} />
                          <span>{bookmarkedIds.includes(q.id) ? "Saved in Notebook ⭐" : "Bookmark ⭐"}</span>
                        </button>
                      </div>

                      {/* Question Outcome Badge */}
                      <div className="flex items-center gap-2">
                        {isCorrect && (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs font-black gap-1 py-1 px-3">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Correct (+{marksPerQ})
                          </Badge>
                        )}
                        {isWrong && (
                          <Badge className="bg-rose-50 text-rose-700 border-rose-200 text-xs font-black gap-1 py-1 px-3">
                            <XCircle className="w-3.5 h-3.5 text-rose-600" /> Incorrect (-{negativeMarks})
                          </Badge>
                        )}
                        {isUnanswered && (
                          <Badge variant="outline" className="bg-slate-50 text-slate-600 border-slate-200 text-xs font-bold gap-1 py-1 px-3">
                            <MinusCircle className="w-3.5 h-3.5 text-slate-400" /> Not Attempted (0.0)
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* Root-Cause Mistake Self-Diagnosis Chips (MathonGo Marks Diagnostic) */}
                    {isWrong && (
                      <div className="bg-rose-50/70 border border-rose-200/80 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span>Identify Mistake Root-Cause:</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {[
                            { id: "calc", label: "✏️ Calculation Error" },
                            { id: "concept", label: "🧠 Concept Gap" },
                            { id: "misread", label: "👁️ Misread Question" },
                            { id: "guess", label: "🎲 50-50 Guess" },
                            { id: "panic", label: "⏰ Time Pressure" },
                          ].map((t) => {
                            const isSelected = (mistakeTags[q.id] || []).includes(t.id);
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => toggleMistakeTag(q.id, t.id)}
                                className={cn(
                                  "text-[10px] font-bold px-2 py-1 rounded-lg border transition cursor-pointer",
                                  isSelected
                                    ? "bg-rose-600 text-white border-rose-600 shadow-xs scale-105"
                                    : "bg-white text-slate-600 border-rose-200 hover:bg-rose-100"
                                )}
                              >
                                {t.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Question Content */}
                    <div className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed space-y-2.5">
                      <PyqBadge rawText={q.question_text} topic={q.topic} mode="analysis" />
                      <div>
                        {renderQuestionContent(questionText)}
                      </div>
                    </div>

                    {/* 4 Options Matrix */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {(["a", "b", "c", "d"] as const).map((opt) => {
                        const optText = q[`option_${opt}`];
                        if (!optText) return null;

                        const studentChoiceLower = (q.selected_option || "").toLowerCase();
                        const correctChoiceLower = (q.correct_option || "").toLowerCase();
                        const isStudentChoice = studentChoiceLower === opt;
                        const isCorrectAnswer = correctChoiceLower === opt;

                        let style = "border-slate-200 bg-slate-50/50 text-slate-700 hover:bg-slate-50";
                        let badge = null;

                        if (isCorrectAnswer) {
                          style = "border-emerald-500 bg-emerald-50/90 text-emerald-950 font-bold ring-2 ring-emerald-300";
                          badge = (
                            <span className="text-[10px] uppercase font-black tracking-wider bg-emerald-600 text-white px-2 py-0.5 rounded-md shrink-0 flex items-center gap-1 shadow-xs">
                              <Check className="w-3 h-3 stroke-[3]" /> Official Key
                            </span>
                          );
                        } else if (isStudentChoice && !isCorrectAnswer) {
                          style = "border-rose-500 bg-rose-50/90 text-rose-950 font-bold ring-2 ring-rose-200";
                          badge = (
                            <span className="text-[10px] uppercase font-black tracking-wider bg-rose-600 text-white px-2 py-0.5 rounded-md shrink-0 flex items-center gap-1 shadow-xs">
                              <X className="w-3 h-3 stroke-[3]" /> Your Answer
                            </span>
                          );
                        }

>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
                        return (
                          <div
                            key={opt}
                            className={cn(
<<<<<<< HEAD
                              "rounded-xl border px-3 py-2 flex items-center justify-between gap-2",
                              isCorr
                                ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium"
                                : isSel
                                  ? "border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                  : "border-border/50 text-muted-foreground",
                            )}
                          >
                            <span><strong className="uppercase">{opt})</strong> {q[OPTION_FIELDS[opt]]}</span>
                            {isCorr && <span className="shrink-0 text-[10px] font-bold">✓ Correct</span>}
                            {isSel && !isCorr && <span className="shrink-0 text-[10px] font-bold">✗ Yours</span>}
=======
                              "p-3.5 rounded-2xl border-2 flex items-start gap-3 transition-all",
                              style
                            )}
                          >
                            <span className={cn(
                              "w-6 h-6 rounded-lg flex items-center justify-center font-black text-xs shrink-0 mt-0.5",
                              isCorrectAnswer
                                ? "bg-emerald-600 text-white shadow-xs"
                                : isStudentChoice
                                ? "bg-rose-600 text-white shadow-xs"
                                : "bg-slate-200 text-slate-700"
                            )}>
                              {opt.toUpperCase()}
                            </span>

                            <div className="flex-1 text-xs sm:text-sm pt-0.5 leading-snug">
                              {renderQuestionContent(optText)}
                            </div>

                            {badge}
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
                          </div>
                        );
                      })}
                    </div>
<<<<<<< HEAD
                  </div>
                ))}
                {filteredQuestions.length > 25 && effectiveAttemptId && (
                  <div className="text-center pt-2">
                    <Link to="/cbt/$testId/mistakes" params={{ testId }} search={{ attempt: effectiveAttemptId }}>
                      <Button variant="outline" size="sm" className="rounded-full">
                        View All {filteredQuestions.length} Questions →
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
=======

                    {/* Diagnostic Answer Rationale Bar */}
                    <div className="text-[11px] text-slate-600 bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span>
                          {isCorrect ? (
                            <strong className="text-emerald-700">Answered correctly on your first attempt (+{marksPerQ} Marks).</strong>
                          ) : isWrong ? (
                            <span className="text-rose-700 font-semibold">
                              You selected <strong>Option {q.selected_option?.toUpperCase()}</strong>, but official answer key is <strong>Option {q.correct_option?.toUpperCase()}</strong> (-{negativeMarks} marks penalty).
                            </span>
                          ) : (
                            <span className="text-slate-600 font-medium">
                              You left this question unattempted. The official key is <strong>Option {q.correct_option?.toUpperCase()}</strong>.
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 font-mono text-[10px] text-slate-400">
                        <span>ID: {q.id ? q.id.slice(0, 8) : "Q-" + qNumber}</span>
                      </div>
                    </div>

                    {/* 💡 Step-by-Step Solution & Concept Analysis Box */}
                    <div className="rounded-2xl border-2 border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-orange-50/30 to-amber-50/50 p-4 sm:p-5 shadow-xs space-y-3 transition-all">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/60 pb-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs shrink-0">
                            <Lightbulb className="w-4 h-4 stroke-[2.5]" />
                          </div>
                          <div>
                            <h4 className="text-xs sm:text-sm font-black text-amber-950 tracking-tight flex items-center gap-1.5">
                              Detailed Solution & Explanation <span className="text-[11px] font-semibold text-amber-800/80">(विस्तृत हल व व्याख्या)</span>
                            </h4>
                            <p className="text-[10px] text-amber-800/70 font-medium">
                              Official Answer: <strong className="text-amber-950 font-black">Option {q.correct_option?.toUpperCase()}</strong> ({q[`option_${q.correct_option?.toLowerCase()}`] || "Correct Choice"})
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const textToCopy = solutionText
                                ? `Question: ${questionText}\nOfficial Answer: Option ${q.correct_option?.toUpperCase()}\n\nDetailed Solution:\n${solutionText}`
                                : `Question: ${questionText}\nOfficial Answer: Option ${q.correct_option?.toUpperCase()}: ${q[`option_${q.correct_option?.toLowerCase()}`] || ""}`;
                              navigator.clipboard.writeText(textToCopy);
                              toast.success("Solution copied to clipboard!");
                            }}
                            className="h-7 px-2.5 text-[10px] font-bold bg-white/90 hover:bg-white text-amber-900 border-amber-300/80 rounded-lg shadow-2xs gap-1"
                          >
                            <Copy className="w-3 h-3" /> Copy Solution
                          </Button>
                        </div>
                      </div>

                      <div className="text-xs sm:text-sm text-slate-800 leading-relaxed font-normal pt-1 space-y-3">
                        {solutionText ? (
                          <div className="prose prose-sm max-w-none text-slate-800 font-medium space-y-2">
                            {renderQuestionContent(solutionText)}
                          </div>
                        ) : (
                          <div className="space-y-2 text-slate-700">
                            <div className="flex items-start gap-2.5 bg-white/80 p-3.5 rounded-xl border border-amber-200/60">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <div className="text-xs space-y-1">
                                <p className="font-bold text-slate-900">
                                  Official Answer Key: Option {q.correct_option?.toUpperCase()} — <span className="text-emerald-700">{q[`option_${q.correct_option?.toLowerCase()}`]}</span>
                                </p>
                                <p className="text-[11px] text-slate-600 leading-normal">
                                  Based on standard academic curriculum guidelines for {q.topic ? <strong>{q.topic}</strong> : "this subject"}, <strong>Option {q.correct_option?.toUpperCase()}</strong> is the verified and correct solution. Review the fundamental theorems and definitions from your notes.
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* 💡 Key Concept / Formula Revision Pill */}
                        <div className="bg-amber-100/60 rounded-xl p-3 border border-amber-200/80 flex items-start gap-2.5 text-xs text-amber-950">
                          <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <span className="font-black text-amber-900 uppercase tracking-wider text-[10px]">Key Takeaway for Exam:</span>
                            <p className="text-[11px] leading-relaxed text-amber-950 font-medium">
                              Revise this concept to eliminate negative marking. Click <strong>Bookmark ⭐</strong> above to save this question into your <strong>Mistake Notebook (गलती डायरी)</strong> for rapid review before your next test.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>

>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
      </div>
    </Section>
  );
}
