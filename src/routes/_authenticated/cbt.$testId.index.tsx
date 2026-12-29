import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Clock, Loader2, Send, ChevronLeft, ChevronRight, 
  Maximize2, Minimize2, RotateCcw, CheckCircle2, Bookmark, 
  AlertTriangle, FileText, HelpCircle, User, Sparkles, BookOpen,
  LayoutGrid, X, Check, ShieldAlert, Lightbulb, Flag
} from "lucide-react";
import { toast } from "sonner";
import { startCbtAttempt, submitCbtAttempt, syncCbtAttemptProgress, gradePracticeReattempt, getGuestFreeTestForAttempt } from "@/lib/cbt.functions";
import { parseQuestionRichContent, parseBilingualText } from "@/lib/cbt-pyq-utils";
import { fetchCbtHintSettings, shouldShowHintForQuestion, DEFAULT_CBT_HINT_SETTINGS } from "@/lib/cbt-hint-settings";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { StudentDiagramViewer } from "@/components/cbt/student-diagram-viewer";
import { PyqBadge } from "@/components/cbt/pyq-badge";
import { MathText } from "@/components/math-text";
import { supabase } from "@/integrations/supabase/client";
import {
  DynamicWatermark,
  DevToolsSecurityOverlay,
  useDevToolsGuard,
} from "@/components/video-security";

// -- Intelligent Section Icon & Badge Helper for Any Exam --
function getSectionMeta(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes("math") || lower.includes("quant") || lower.includes("arithmetic") || lower.includes("गणित") || lower.includes("संख्यात्मक")) {
    return { icon: "🔢", badge: "Maths / Quant", color: "from-blue-500 to-indigo-600" };
  }
  if (lower.includes("reason") || lower.includes("mental") || lower.includes("logic") || lower.includes("तर्क") || lower.includes("अभिरुचि")) {
    return { icon: "🧠", badge: "Reasoning", color: "from-purple-500 to-violet-600" };
  }
  if (lower.includes("gk") || lower.includes("aware") || lower.includes("general") || lower.includes("gs") || lower.includes("ज्ञान") || lower.includes("current") || lower.includes("history") || lower.includes("polity") || lower.includes("geography")) {
    return { icon: "🌍", badge: "General Knowledge", color: "from-amber-500 to-orange-600" };
  }
  if (lower.includes("eng") || lower.includes("verbal") || lower.includes("comprehension") || lower.includes("अंग्रेजी")) {
    return { icon: "📖", badge: "English", color: "from-emerald-500 to-teal-600" };
  }
  if (lower.includes("hindi") || lower.includes("हिंदी")) {
    return { icon: "🇮🇳", badge: "सामान्य हिंदी", color: "from-orange-500 to-red-600" };
  }
  if (lower.includes("physic") || lower.includes("भौतिक")) {
    return { icon: "⚛️", badge: "Physics", color: "from-cyan-500 to-blue-600" };
  }
  if (lower.includes("chem") || lower.includes("रसायन")) {
    return { icon: "🧪", badge: "Chemistry", color: "from-teal-500 to-emerald-600" };
  }
  if (lower.includes("bio") || lower.includes("botany") || lower.includes("zoology") || lower.includes("जीव")) {
    return { icon: "🧬", badge: "Biology", color: "from-emerald-500 to-green-600" };
  }
  return { icon: "📝", badge: "Section", color: "from-slate-600 to-slate-800" };
}

// -- Markdown / LaTeX / Diagram Image Renderer --
function renderContent(text: string, lang: "en" | "hi" = "en") {
  if (!text) return null;
  // Clean any embedded solution, hint, or PYQ tags so test-takers see pristine text
  const localizedText = parseBilingualText(text, lang);
  const pureText = parseQuestionRichContent(localizedText)
    .cleanText
    .replace(/\[\s*(?:Hint|Solution|Answer|Explanation)\b[\s\S]*$/i, "")
    .replace(/\[\[\s*smiles\s*:[^\]]*\]\]/gi, "[Chemical Structure]")
    .replace(/\[\s*math\s*\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!pureText) return null;

  // If it's literally just a raw image URL
  if (
    pureText.startsWith("http") &&
    (pureText.endsWith(".png") ||
      pureText.endsWith(".jpg") ||
      pureText.endsWith(".jpeg") ||
      pureText.endsWith(".webp") ||
      pureText.includes("supabase.co") ||
      pureText.includes("googleusercontent.com"))
  ) {
    return <StudentDiagramViewer src={pureText} alt="Question Diagram" />;
  }

  // Markdown images ![alt](url)
  const parts = pureText.split(/(!\[.*?\]\(.*?\))/g);
  return (
    <div className="whitespace-pre-wrap break-words">
      {parts.map((part, i) => {
        const match = part.match(/!\[(.*?)\]\((.*?)\)/);
        if (match) {
          return (
            <StudentDiagramViewer
              key={i}
              src={match[2]}
              alt={match[1] || "Question Diagram"}
            />
          );
        }
        return <MathText key={i} text={part} inline />;
      })}
    </div>
  );
}

export const Route = createFileRoute("/_authenticated/cbt/$testId/")({
  component: TestTakingPage,
});

/* ============ FULL SCREEN HELPER ============ */
function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  const enter = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch (e) {
      console.log("Fullscreen request failed or was dismissed");
    }
  }, []);

  const exit = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const toggle = useCallback(() => {
    if (document.fullscreenElement) exit();
    else enter();
  }, [enter, exit]);

  return { isFullscreen, enter, exit, toggle };
}

/* ============ CBT TIMER ============ */
function useTimer(durationMinutes: number, onTimeUp: () => void) {
  const [secondsLeft, setSecondsLeft] = useState(() => durationMinutes * 60);
  const onTimeUpRef = useRef(onTimeUp);
  useEffect(() => { onTimeUpRef.current = onTimeUp; }, [onTimeUp]);

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(interval);
          onTimeUpRef.current();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const format = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
  };

  return { secondsLeft, formatted: format(secondsLeft) };
}

/* ============ BILINGUAL & PRELOAD HELPERS ============ */
function bilingualSplit(raw: string | undefined | null, lang: "both" | "en" | "hi"): string {
  if (!raw) return "";
  if (lang === "both") return raw;
  const hiMarker = raw.includes("\n[HI] ") ? "\n[HI] " : raw.includes("[HI]") ? "[HI]" : null;
  if (hiMarker) {
    const idx = raw.indexOf(hiMarker);
    const enPart = raw.slice(0, idx).trim();
    const hiPart = raw.slice(idx + hiMarker.length).trim();
    return lang === "hi" ? (hiPart || enPart) : (enPart || hiPart);
  }
  const sep = raw.includes("||") ? "||" : raw.includes("\n---\n") ? "\n---\n" : null;
  if (sep) {
    const parts = raw.split(sep).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const hasHindi = (s: string) => /[\u0900-\u097F]/.test(s);
      if (lang === "hi") return parts.find(hasHindi) ?? parts[1];
      return parts.find((p) => !hasHindi(p)) ?? parts[0];
    }
  }
  return raw;
}

function preloadQuestionImages(questions: any[]) {
  if (typeof window === "undefined") return;
  const urls = new Set<string>();
  const urlRe = /https?:\/\/[^\s"'<>)]+\.(?:png|jpg|jpeg|webp|gif)/gi;
  questions.forEach((q) => {
    [q.question_text, q.option_a, q.option_b, q.option_c, q.option_d].forEach((val) => {
      if (typeof val !== "string") return;
      const matches = val.match(urlRe);
      if (matches) matches.forEach((u) => urls.add(u));
    });
  });
  urls.forEach((u) => {
    const img = new Image();
    img.src = u;
  });
}

/* ============ MAX SECURITY ANTI-CHEAT (5s Countdown Modal + Copy/DevTools Lock) ============ */
function useAntiCheat(
  onDisqualify: () => void,
  enabled: boolean,
  currentQuestionNumber = 1,
  currentQuestionId?: string
) {
  const warningsRef = useRef(0);
  const onDisqualifyRef = useRef(onDisqualify);
  const qNumRef = useRef(currentQuestionNumber);
  const qIdRef = useRef(currentQuestionId);
  const proctoringLogsRef = useRef<Array<{
    question_number: number;
    question_id?: string;
    reason: string;
    timestamp: string;
  }>>([]);
  useEffect(() => { onDisqualifyRef.current = onDisqualify; }, [onDisqualify]);
  useEffect(() => {
    qNumRef.current = currentQuestionNumber;
    qIdRef.current = currentQuestionId;
  }, [currentQuestionNumber, currentQuestionId]);

  const [violation, setViolation] = useState<{
    active: boolean;
    reason: string;
    warnings: number;
    countdown: number;
  }>({ active: false, reason: "", warnings: 0, countdown: 5 });

  const triggerViolation = useCallback((reason: string) => {
    setViolation((prev) => {
      if (prev.active) return prev;
      proctoringLogsRef.current.push({
        question_number: qNumRef.current,
        question_id: qIdRef.current,
        reason,
        timestamp: new Date().toISOString(),
      });
      const nextCount = warningsRef.current + 1;
      warningsRef.current = nextCount;
      if (nextCount > 2) {
        toast.error("Maximum security warnings exceeded! Auto-submitting test...");
        onDisqualifyRef.current();
        return { active: false, reason, warnings: nextCount, countdown: 0 };
      }
      return { active: true, reason, warnings: nextCount, countdown: 5 };
    });
  }, []);

  useEffect(() => {
    if (!violation.active) return;
    const t = setInterval(() => {
      setViolation((prev) => {
        if (!prev.active) return prev;
        if (prev.countdown <= 1) {
          clearInterval(t);
          toast.error("Failed to return within 5 seconds. Auto-submitting test...");
          onDisqualifyRef.current();
          return { ...prev, active: false, countdown: 0 };
        }
        return { ...prev, countdown: prev.countdown - 1 };
      });
    }, 1000);
    return () => clearInterval(t);
  }, [violation.active]);

  useEffect(() => {
    if (!enabled) return;

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        triggerViolation("Tab switching or minimizing browser detected");
      }
    };
    const handleBlur = () => {
      triggerViolation("Window focus lost during active exam");
    };
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        triggerViolation("Exited Fullscreen exam mode");
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        ((e.ctrlKey || e.metaKey) && ["c", "x", "u", "p", "s"].includes(key)) ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(key))
      ) {
        e.preventDefault();
        toast.warning("Copy & Developer shortcuts are disabled during the CBT exam.");
      }
    };
    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
    };
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("contextmenu", handleContextMenu);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [enabled, triggerViolation]);

  const dismissViolation = useCallback(() => {
    setViolation((prev) => ({ ...prev, active: false }));
  }, []);

  return { violation, dismissViolation, proctoringLogsRef };
}

/* ============ MAIN TEST TAKING PAGE ============ */
function TestTakingPage() {
  const { testId } = Route.useParams();
  const navigate = useNavigate();
  const start = useServerFn(startCbtAttempt);
  const startGuest = useServerFn(getGuestFreeTestForAttempt);
  const [reattemptMode, setReattemptMode] = useState(false);

  const isInstantPracticeUrl =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("instant") === "1";

  const { data, isLoading, error } = useQuery({
    queryKey: ["cbt-start", testId, reattemptMode, isInstantPracticeUrl],
    queryFn: async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        return start({ data: { test_id: testId, reattempt: reattemptMode, practice_mode: isInstantPracticeUrl } });
      }
      try {
        return await startGuest({ data: { test_id: testId } });
      } catch (err: any) {
        if (String(err?.message).includes("AUTH_REQUIRED_PAID_TEST")) {
          navigate({ to: "/auth" });
          throw err;
        }
        throw err;
      }
    },
    staleTime: Infinity,
    gcTime: 1000 * 60 * 30,
    retry: 1,
  });

  if (isLoading) return <FullscreenLoader text="Loading exam interface..." />;

  if (data && (data as any).already_submitted) {
    const isPracticeEntry =
      isInstantPracticeUrl ||
      data.test?.test_type === "practice" ||
      /\bpractice\b/i.test(String(data.test?.title || ""));

    if (isPracticeEntry) {
      return (
        <div className="flex h-screen w-full items-center justify-center p-4 bg-gradient-to-br from-emerald-50/60 via-white to-slate-50 font-sans">
          <div className="max-w-lg w-full bg-white rounded-3xl p-8 text-center shadow-lg border border-emerald-100 space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <Sparkles className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-0.5 text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                Practice Set · Unlimited Attempts
              </span>
              <h2 className="text-2xl font-black text-slate-900">Ready to Practice Again?</h2>
              <p className="text-slate-500 text-sm">
                &quot;{data.test?.title}&quot; — Jump back in for instant feedback &amp; step-by-step solutions, or review your previous session analysis.
              </p>
            </div>
            <div className="space-y-2.5 pt-2">
              <Button
                size="lg"
                onClick={() => setReattemptMode(true)}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 mr-2" />
                Practice Fresh Now →
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="w-full border-slate-300 text-slate-800 hover:bg-slate-50 font-bold rounded-xl"
              >
                <Link to="/cbt/$testId/result" params={{ testId }} search={{ attempt: (data as any).attempt_id } as any}>
                  View Previous Analysis &amp; Solutions
                </Link>
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-screen w-full items-center justify-center p-4 bg-slate-50 font-sans">
        <div className="max-w-lg w-full bg-white rounded-3xl p-8 text-center shadow-lg border border-slate-200 space-y-5">
          <CheckCircle2 className="w-14 h-14 text-indigo-600 mx-auto" />
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-0.5 text-[11px] font-bold text-amber-800 uppercase tracking-wide">
              Official Score &amp; AIR Rank Locked
            </span>
            <h2 className="text-2xl font-black text-slate-900">Official Attempt Completed</h2>
            <p className="text-slate-600 text-sm leading-relaxed">
              Your 1st attempt score for &quot;{data.test?.title}&quot; is locked on your dashboard &amp; leaderboard. Re-attempting now is for <strong>practice only</strong> — your official rank won&apos;t change, and you&apos;ll see a <strong>side-by-side comparison</strong> with your 1st attempt after submitting.
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <Button
              size="lg"
              onClick={() => setReattemptMode(true)}
              className="w-full bg-[#2F6DB3] hover:bg-[#245996] text-white font-bold rounded-xl shadow-md cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Re-attempt for Practice (Compare Scores)
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="w-full border-slate-300 text-slate-800 hover:bg-slate-100 font-bold rounded-xl"
            >
              <Link to="/cbt/$testId/result" params={{ testId }} search={{ attempt: (data as any).attempt_id } as any}>
                View Official 1st Attempt Scorecard →
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) return <ErrorScreen error={error} testId={testId} />;

  return <TestRunner key={data.attempt_id} testId={testId} data={data} />;
}

function TestRunner({ testId, data }: { testId: string; data: any }) {
  const navigate = useNavigate();
  const submit = useServerFn(submitCbtAttempt);
  const syncProgress = useServerFn(syncCbtAttemptProgress);
  const { isFullscreen, enter: enterFullscreen, exit: exitFullscreen, toggle: toggleFullscreen } = useFullscreen();

  const [practiceSubsetIds, setPracticeSubsetIds] = useState<string[] | null>(null);
  const rawQuestions = (data.questions ?? []) as any[];
  const questions = useMemo(
    () => (practiceSubsetIds ? rawQuestions.filter((q) => practiceSubsetIds.includes(q.id)) : rawQuestions),
    [rawQuestions, practiceSubsetIds]
  );
  const totalQuestions = questions.length;
  const draftKey = `cbt_draft_${data.attempt_id}`;
  const tabLockKey = `cbt_tab_lock_${data.attempt_id}`;

  // Test state
  const [started, setStarted] = useState(false);
  const { isDevToolsOpen, handleContextMenu } = useDevToolsGuard({
    enabled: started,
    blockCopy: true,
  });
  const [langMode, setLangMode] = useState<"both" | "en" | "hi">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("sarvodaya_cbt_lang");
      if (saved === "en" || saved === "hi" || saved === "both") return saved;
    }
    return "en";
  });
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("sarvodaya_cbt_lang", langMode);
    }
  }, [langMode]);
  const [multiTabBlocked, setMultiTabBlocked] = useState(false);
  const timeSpentRef = useRef<Record<string, number>>({});
  const hintPolicy: "optional" | "always" | "disabled" =
    data?.test?.hint_policy === "always" || data?.test?.hint_policy === "disabled"
      ? data.test.hint_policy
      : "optional";
  const [hintFeatureOn, setHintFeatureOn] = useState<boolean>(() => hintPolicy !== "disabled");
  const [revealedHints, setRevealedHints] = useState<Set<string>>(() => new Set());
  const { data: globalHintSettings = DEFAULT_CBT_HINT_SETTINGS } = useQuery({
    queryKey: ["cbt-hint-settings"],
    queryFn: fetchCbtHintSettings,
  });
  const isPracticeTest = Boolean(
    data?.test?.title?.toLowerCase().includes("practice") ||
    data?.test?.description?.toLowerCase().includes("practice"),
  );
  const effectiveHintOn =
    hintPolicy === "always"
      ? true
      : hintPolicy === "disabled"
        ? false
        : hintFeatureOn &&
          shouldShowHintForQuestion(
            globalHintSettings,
            isPracticeTest,
            questions[0]?.topic || data?.test?.title,
          );
  const questionsWithHintsCount = useMemo(() => questions.filter((q) => Boolean(q.hint)).length, [questions]);

  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, "a" | "b" | "c" | "d">>(() => {
    if (typeof window === "undefined") return {};
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.timeSpent) timeSpentRef.current = parsed.timeSpent;
        return parsed?.answers ?? {};
      }
    } catch {}
    return {};
  });
  const [reviewed, setReviewed] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        return new Set(parsed?.reviewed ?? []);
      }
    } catch {}
    return new Set();
  });
  const [visited, setVisited] = useState<Set<string>>(() => new Set(questions[0]?.id ? [questions[0].id] : []));
  const [fontSize, setFontSize] = useState<"small" | "normal" | "large">("normal");

  // Section Navigation & Filter State
  const [activeSectionName, setActiveSectionName] = useState<string | null>(null);
  const [paletteFilter, setPaletteFilter] = useState<"section" | "all">("section");
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [paperModalOpen, setPaperModalOpen] = useState(false);

  // Simultaneous multi-tab lock
  useEffect(() => {
    if (!started || typeof window === "undefined") return;
    const myTabId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      localStorage.setItem(tabLockKey, myTabId);
    } catch {}
    const onStorage = (e: StorageEvent) => {
      if (e.key === tabLockKey && e.newValue && e.newValue !== myTabId) {
        setMultiTabBlocked(true);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      try {
        if (localStorage.getItem(tabLockKey) === myTabId) {
          localStorage.removeItem(tabLockKey);
        }
      } catch {}
    };
  }, [started, tabLockKey]);

  const isGuest = Boolean(data?.is_guest);
  const [guestLoginGateOpen, setGuestLoginGateOpen] = useState(false);

  // Instant localStorage auto-save + 2s debounced DB sync (skip DB sync for guests)
  useEffect(() => {
    if (!started || typeof window === "undefined") return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          answers,
          reviewed: Array.from(reviewed),
          timeSpent: timeSpentRef.current,
        }),
      );
      if (isGuest) {
        localStorage.setItem(
          "pending_guest_test_submission",
          JSON.stringify({
            test_id: testId,
            question_ids: questions.map((q: any) => q.id),
            answers: questions.map((q: any) => ({
              question_id: q.id,
              selected_option: (answers[q.id] === "a" || answers[q.id] === "b" || answers[q.id] === "c" || answers[q.id] === "d") ? answers[q.id] : null,
            })),
            marked_for_review: Array.from(reviewed),
            time_spent_by_question: timeSpentRef.current,
            bookmarked_question_ids: Array.from(reviewed),
            status: guestLoginGateOpen ? "awaiting_login" : "in_progress",
            updated_at: Date.now(),
          }),
        );
      }
    } catch {}

    if (isGuest) return;

    const t = setTimeout(() => {
      const payload = Object.entries(answers).map(([question_id, selected_option]) => ({
        question_id,
        selected_option,
      }));
      if (payload.length > 0) {
        syncProgress({ data: { attempt_id: data.attempt_id, answers: payload } }).catch(() => {});
      }
    }, 2000);
    return () => clearTimeout(t);
  }, [answers, reviewed, reviewed, started, draftKey, data.attempt_id, syncProgress, isGuest, testId, questions, guestLoginGateOpen]);

  // Dynamically extract sections from questions (supporting ANY exam: SSC, RRB, JEE, NEET, etc.)
  const sections = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const q of questions) {
      const rawTopic = q.topic?.trim() || "General Section";
      const basePart = rawTopic.split(/\s+[·\-–:]\s+/)[0].trim() || rawTopic;
      const sName =
        basePart.toLowerCase() === "physics"
          ? "Physics"
          : basePart.toLowerCase() === "chemistry"
            ? "Chemistry"
            : basePart.toLowerCase().startsWith("math")
              ? "Mathematics"
              : basePart;
      if (!map.has(sName)) {
        map.set(sName, []);
      }
      map.get(sName)!.push(q);
    }
    return Array.from(map.entries()).map(([name, qs]) => {
      const startIndex = questions.findIndex((q) => q.id === qs[0].id);
      const totalMarks = qs.reduce((sum, q) => sum + Number(q.marks ?? 1), 0);
      return {
        name,
        questions: qs,
        startIndex,
        count: qs.length,
        totalMarks,
        meta: getSectionMeta(name),
      };
    });
  }, [questions]);

  // Candidate Name
  const { data: candidateName } = useQuery({
    queryKey: ["cbt-candidate-name"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return "Candidate";
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userData.user.id)
        .maybeSingle();
      return profile?.full_name || userData.user.email?.split("@")[0] || "Candidate";
    },
    staleTime: Infinity,
  });

  const currentQ = questions[currentQIndex] || questions[0];

  // Auto-mark visited when current question changes
  useEffect(() => {
    if (currentQ?.id) {
      setVisited((prev) => new Set(prev).add(currentQ.id));
    }
  }, [currentQ?.id]);

  // Live Current Question Timer
  const [questionElapsed, setQuestionElapsed] = useState(0);
  useEffect(() => {
    setQuestionElapsed(0);
    if (!started) return;
    const iv = window.setInterval(() => {
      setQuestionElapsed((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(iv);
  }, [currentQ?.id, started]);

  // Identify which section current question belongs to
  const currentSection = useMemo(() => {
    return sections.find((s) => s.questions.some((q) => q.id === currentQ?.id)) || sections[0];
  }, [sections, currentQ?.id]);

  // Selected Section for Section Tabs (defaults to current question's section)
  const selectedSection = sections.find((s) => s.name === activeSectionName) || currentSection || sections[0];

  // Question index within current section (e.g. Question 12 of 25)
  const questionIndexInSection = useMemo(() => {
    if (!currentSection) return currentQIndex + 1;
    const idx = currentSection.questions.findIndex((q) => q.id === currentQ?.id);
    return idx >= 0 ? idx + 1 : 1;
  }, [currentSection, currentQ?.id, currentQIndex]);

  const hasSubmittedRef = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [agreedInstructions, setAgreedInstructions] = useState(false);

  const isPracticeReattempt = Boolean(data?.is_practice_reattempt);
  const isInstantPractice =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("instant") === "1";
  const isPracticeSet = data?.test?.test_type === "practice" || isInstantPractice;
  const [practiceResult, setPracticeResult] = useState<{
    score: number;
    max_score: number;
    correct_count: number;
    wrong_count: number;
    unanswered_count: number;
    official_attempt?: {
      attempt_id: string;
      score: number;
      max_score: number;
      correct_count: number;
      wrong_count: number;
      unanswered_count: number;
      submitted_at: string | null;
    } | null;
  } | null>(null);
  const gradePractice = useServerFn(gradePracticeReattempt);

  const [showPracticeReview, setShowPracticeReview] = useState(false);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const payload = questions.map((q: any) => {
        const val = answers[q.id];
        const selected = (val === "a" || val === "b" || val === "c" || val === "d") ? val : null;
        return {
          question_id: q.id,
          selected_option: selected,
        };
      });
      if (isPracticeReattempt || isPracticeSet) {
        const graded = await gradePractice({ data: { test_id: testId, answers: payload } });
        return { practice: true, graded };
      }
      return submit({
        data: {
          attempt_id: data.attempt_id,
          answers: payload,
          time_spent_by_question: timeSpentRef.current,
          proctoring_logs: proctoringLogsRef.current,
        },
      });
    },
    onSuccess: (res: any) => {
      if (!res) return;
      try {
        localStorage.removeItem(draftKey);
      } catch {}
      exitFullscreen();
      if (res.practice && res.graded) {
        setPracticeResult(res.graded);
        return;
      }
      navigate({ 
        to: "/cbt/$testId/result", 
        params: { testId }, 
        search: { attempt: res.attempt_id } as any 
      });
    },
    onError: (e: Error) => {
      hasSubmittedRef.current = false;
      toast.error(e.message || "Failed to submit test. Please try again.");
    },
  });

  const doSubmit = useCallback(() => {
    if (isGuest) {
      try {
        localStorage.setItem(
          "pending_guest_test_submission",
          JSON.stringify({
            test_id: testId,
            question_ids: questions.map((q: any) => q.id),
            answers: questions.map((q: any) => ({
              question_id: q.id,
              selected_option: (answers[q.id] === "a" || answers[q.id] === "b" || answers[q.id] === "c" || answers[q.id] === "d") ? answers[q.id] : null,
            })),
            marked_for_review: Array.from(reviewed),
            time_spent_by_question: timeSpentRef.current,
            bookmarked_question_ids: Array.from(reviewed),
            status: "awaiting_login",
            updated_at: Date.now(),
          }),
        );
      } catch {}
      setConfirmOpen(false);
      setGuestLoginGateOpen(true);
      return;
    }
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    submitMutation.mutate();
  }, [isGuest, testId, questions, answers, reviewed, reviewed, submitMutation]);

  const handleSubmitPrompt = useCallback(() => {
    setConfirmOpen(true);
  }, []);

  const timer = useTimer(data?.test?.duration_minutes ?? 30, () => {
    toast.error("Time is up! Submitting your test automatically...");
    doSubmit();
  });

  const { violation, dismissViolation, proctoringLogsRef } = useAntiCheat(
    doSubmit,
    started && !isPracticeSet,
    currentQIndex + 1,
    questions[currentQIndex]?.id
  );

  // Per-question time tracker (accumulates 1s while actively viewing question)
  useEffect(() => {
    if (!started || violation.active || multiTabBlocked) return;
    const qid = questions[currentQIndex]?.id;
    if (!qid) return;
    const t = setInterval(() => {
      timeSpentRef.current[qid] = (timeSpentRef.current[qid] ?? 0) + 1;
    }, 1000);
    return () => clearInterval(t);
  }, [started, violation.active, multiTabBlocked, currentQIndex, questions]);

  // Actions
  const handleAnswerSelect = (option: "a" | "b" | "c" | "d") => {
    if (isPracticeSet && answers[currentQ.id]) return; // Lock attempt once evaluated in Practice Mode
    setAnswers((prev) => {
      const next: Record<string, "a" | "b" | "c" | "d"> = { ...prev, [currentQ.id]: option };
      if (isPracticeSet && typeof window !== "undefined") {
        try {
          const solved = Object.keys(next).length;
          const correct = questions.filter((q: any) => next[q.id] && next[q.id] === q.correct_option).length;
          const accuracy = solved > 0 ? Math.round((correct / solved) * 100) : 0;
          localStorage.setItem(`practice_progress_${testId}`, JSON.stringify({ solved, correct, accuracy }));
        } catch {}
      }
      return next;
    });
  };

  const handleClearResponse = () => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[currentQ.id];
      return next;
    });
    setReviewed((prev) => {
      const next = new Set(prev);
      next.delete(currentQ.id);
      return next;
    });
  };

  const handleMarkForReviewAndNext = () => {
    setReviewed((prev) => new Set(prev).add(currentQ.id));
    if (currentQIndex < totalQuestions - 1) {
      setCurrentQIndex((i) => i + 1);
    }
  };

  const handleSaveAndMarkForReview = () => {
    setReviewed((prev) => new Set(prev).add(currentQ.id));
    if (currentQIndex < totalQuestions - 1) {
      setCurrentQIndex((i) => i + 1);
    }
  };

  const handleSaveAndNext = () => {
    // Unmark review if explicitly saved
    setReviewed((prev) => {
      const next = new Set(prev);
      next.delete(currentQ.id);
      return next;
    });
    if (currentQIndex < totalQuestions - 1) {
      setCurrentQIndex((i) => i + 1);
    }
  };

  // Switch to a section tab
  const handleSectionTabClick = (sec: typeof sections[0]) => {
    setActiveSectionName(sec.name);
    setCurrentQIndex(sec.startIndex);
    if (mobilePaletteOpen) setMobilePaletteOpen(false);
  };

  // Keyboard navigation shortcuts for CBT desktop test-takers
  useEffect(() => {
    if (!started || confirmOpen || paperModalOpen || mobilePaletteOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "1" || e.key === "a" || e.key === "A") {
        handleAnswerSelect("a");
      } else if (e.key === "2" || e.key === "b" || e.key === "B") {
        handleAnswerSelect("b");
      } else if (e.key === "3" || e.key === "c" || e.key === "C") {
        handleAnswerSelect("c");
      } else if (e.key === "4" || e.key === "d" || e.key === "D") {
        handleAnswerSelect("d");
      } else if (e.key === "ArrowRight" || (e.key === "Enter" && !e.shiftKey)) {
        handleSaveAndNext();
      } else if (e.key === "ArrowLeft") {
        setCurrentQIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [started, confirmOpen, paperModalOpen, mobilePaletteOpen, currentQIndex, totalQuestions, currentQ?.id]);

  // Overall Statistics across test
  const answeredCount = Object.keys(answers).length;
  const reviewCount = Array.from(reviewed).filter((id) => !answers[id]).length;
  const answeredAndReviewCount = Array.from(reviewed).filter((id) => Boolean(answers[id])).length;
  const notAnsweredCount = Array.from(visited).filter((id) => !answers[id] && !reviewed.has(id)).length;
  const notVisitedCount = Math.max(0, totalQuestions - visited.size);

  // Helper to determine exact official 5-state palette status of any question
  const getQuestionState = (qId: string) => {
    if (isPracticeSet) {
      const ans = answers[qId];
      const qObj = questions.find((item: any) => item.id === qId);
      const isBkm = reviewed.has(qId);
      if (ans && qObj?.correct_option) {
        const isCorrect = ans === qObj.correct_option;
        return {
          label: isCorrect ? "Solved Correct" : "Solved Incorrect",
          className: isCorrect
            ? "bg-emerald-600 text-white font-bold shadow-xs"
            : "bg-rose-500 text-white font-bold shadow-xs",
          dot: isBkm,
        };
      }
      if (isBkm) {
        return {
          label: "Bookmarked",
          className: "bg-purple-600 text-white font-bold",
          dot: false,
        };
      }
      return {
        label: "Unattempted",
        className: "bg-slate-200 text-slate-700 hover:bg-slate-300 font-semibold border border-slate-300",
        dot: false,
      };
    }

    const isAns = Boolean(answers[qId]);
    const isRev = reviewed.has(qId);
    const isVis = visited.has(qId);

    if (isRev && isAns) {
      return {
        label: "Answered & Marked for Review",
        className: "bg-purple-600 text-white ring-2 ring-emerald-400 font-bold",
        dot: true,
      };
    }
    if (isRev) {
      return {
        label: "Marked for Review",
        className: "bg-purple-600 text-white font-bold",
        dot: false,
      };
    }
    if (isAns) {
      return {
        label: "Answered",
        className: "bg-emerald-600 text-white font-bold shadow-xs",
        dot: false,
      };
    }
    if (isVis) {
      return {
        label: "Not Answered",
        className: "bg-rose-500 text-white font-bold",
        dot: false,
      };
    }
    return {
      label: "Not Visited",
      className: "bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200",
      dot: false,
    };
  };

  // Pre-test instructions & Fullscreen launch modal
  if (practiceResult) {
    const pct =
      practiceResult.max_score > 0
        ? Math.round((practiceResult.score / practiceResult.max_score) * 1000) / 10
        : 0;
    const attemptedQuestions = questions.filter((q: any) => Boolean(answers[q.id]));
    const attempted = practiceResult.correct_count + practiceResult.wrong_count;
    const accuracy = attempted > 0 ? Math.round((practiceResult.correct_count / attempted) * 100) : 0;
    const totalAttemptedSecs = attemptedQuestions.reduce((acc: number, q: any) => acc + (timeSpentRef.current[q.id] ?? 0), 0);
    const avgTimeSec = attempted > 0 ? Math.round(totalAttemptedSecs / attempted) : 0;
    const slowQuestions = attemptedQuestions.filter((q: any) => (timeSpentRef.current[q.id] ?? 0) > 60);
    const wrongQuestions = questions.filter((q: any) => answers[q.id] && q.correct_option && answers[q.id] !== q.correct_option);
    const firstUnattemptedIdx = questions.findIndex((q: any) => !answers[q.id]);

    return (
      <div className="min-h-screen flex items-center justify-center p-4 py-8 bg-slate-50 font-sans">
        <div className="max-w-2xl w-full bg-white rounded-3xl p-6 sm:p-8 shadow-lg border border-slate-200 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-bold text-indigo-700">
              {isPracticeSet
                ? `Practice Session Analysis · ${attempted}/${questions.length} Attempted`
                : "Practice Re-attempt · Official Rank Unchanged"}
            </div>
            <h2 className="text-2xl font-black text-slate-900">{data.test?.title}</h2>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-indigo-600">Accuracy</div>
              <div className="mt-1 text-2xl font-black text-indigo-900">{accuracy}%</div>
              <div className="text-[10px] text-indigo-700">{attempted}/{questions.length} Solved</div>
            </div>
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-emerald-600">Correct</div>
              <div className="mt-1 text-2xl font-black text-emerald-700">{practiceResult.correct_count}</div>
              <div className="text-[10px] text-emerald-600">Score: {practiceResult.score}/{practiceResult.max_score}</div>
            </div>
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-rose-600">Incorrect</div>
              <div className="mt-1 text-2xl font-black text-rose-700">{practiceResult.wrong_count}</div>
              <div className="text-[10px] text-rose-600">Overall: {pct}%</div>
            </div>
            <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3.5">
              <div className="text-[11px] font-bold uppercase text-slate-600">Avg Time / Q</div>
              <div className="mt-1 text-2xl font-black text-slate-800">{avgTimeSec}s</div>
              <div className="text-[10px] text-slate-500">{slowQuestions.length} Slow (&gt;60s)</div>
            </div>
          </div>

          {/* Side-by-Side Comparison: This Re-attempt vs Official 1st Attempt */}
          {practiceResult.official_attempt && !isPracticeSet && (() => {
            const off = practiceResult.official_attempt;
            const delta = Math.round((practiceResult.score - off.score) * 100) / 100;
            const offAttempted = off.correct_count + off.wrong_count;
            const offAcc = offAttempted > 0 ? Math.round((off.correct_count / offAttempted) * 100) : 0;
            return (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-indigo-800">
                      Re-attempt vs Official 1st Attempt
                    </h3>
                    <p className="text-[11px] text-slate-600">
                      Dashboard &amp; AIR Leaderboard keep your Official 1st Attempt locked.
                    </p>
                  </div>
                  <Badge
                    className={cn(
                      "text-xs font-bold",
                      delta > 0
                        ? "bg-emerald-600 text-white"
                        : delta < 0
                          ? "bg-rose-600 text-white"
                          : "bg-slate-600 text-white",
                    )}
                  >
                    {delta > 0 ? `+${delta} Marks Improved` : delta < 0 ? `${delta} Marks` : "Same Score"}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2.5 text-center">
                  <div className="rounded-xl bg-white border border-slate-200 p-3">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Official 1st Attempt (Locked)</div>
                    <div className="mt-1 text-xl font-black text-slate-900">
                      {off.score}<span className="text-xs font-semibold text-slate-400">/{off.max_score}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      ✓ {off.correct_count} · ✗ {off.wrong_count} · {offAcc}% Acc
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-indigo-300 ring-1 ring-indigo-200 p-3">
                    <div className="text-[10px] font-bold uppercase text-indigo-600">This Re-attempt (Practice)</div>
                    <div className="mt-1 text-xl font-black text-indigo-900">
                      {practiceResult.score}<span className="text-xs font-semibold text-slate-400">/{practiceResult.max_score}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600">
                      ✓ {practiceResult.correct_count} · ✗ {practiceResult.wrong_count} · {accuracy}% Acc
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Actionable Revision Buttons */}
          <div className="space-y-2.5">
            {isPracticeSet ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {wrongQuestions.length > 0 && (
                    <Button
                      size="lg"
                      onClick={() => {
                        const firstWrongIdx = questions.findIndex((q: any) => q.id === wrongQuestions[0].id);
                        setAnswers((prev) => {
                          const next = { ...prev };
                          for (const wq of wrongQuestions) delete next[wq.id];
                          return next;
                        });
                        setPracticeSubsetIds(wrongQuestions.map((wq: any) => wq.id));
                        setPracticeResult(null);
                        setShowPracticeReview(false);
                        setCurrentQIndex(0);
                        hasSubmittedRef.current = false;
                      }}
                      className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl cursor-pointer"
                    >
                      Re-Practice Wrong ({wrongQuestions.length})
                    </Button>
                  )}

                  {firstUnattemptedIdx >= 0 && (
                    <Button
                      size="lg"
                      onClick={() => {
                        setPracticeSubsetIds(null);
                        setPracticeResult(null);
                        setShowPracticeReview(false);
                        setCurrentQIndex(firstUnattemptedIdx);
                        hasSubmittedRef.current = false;
                      }}
                      className="w-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold rounded-xl cursor-pointer"
                    >
                      Practice Remaining ({questions.length - attempted})
                    </Button>
                  )}
                </div>

                {attemptedQuestions.length > 0 && (
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => setShowPracticeReview((v) => !v)}
                    className="w-full rounded-xl font-bold border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                  >
                    {showPracticeReview ? "Hide Attempted Solutions" : `Review All Attempted Solutions (${attemptedQuestions.length})`}
                  </Button>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setPracticeSubsetIds(null);
                      setPracticeResult(null);
                      setShowPracticeReview(false);
                      setAnswers({});
                      setCurrentQIndex(0);
                      hasSubmittedRef.current = false;
                    }}
                    className="w-full rounded-xl font-semibold cursor-pointer"
                  >
                    Restart Full Set
                  </Button>
                  <Button variant="outline" asChild className="w-full rounded-xl font-semibold">
                    <Link to="/mock-tests" search={{ mode: "practice" } as any}>Back to Practice Hub</Link>
                  </Button>
                </div>
              </>
            ) : (
              <>
                <Button asChild size="lg" className="w-full bg-[#6043ED] hover:bg-[#4E36C2] text-white font-bold rounded-xl">
                  <Link to="/cbt/$testId/result" params={{ testId }} search={{ attempt: data.attempt_id, tab: "solutions" } as any}>
                    View Official Solutions &amp; Scorecard →
                  </Link>
                </Button>
                <Button variant="outline" asChild className="w-full rounded-xl">
                  <Link to="/mock-tests">Back to Mock Tests</Link>
                </Button>
              </>
            )}
          </div>

          {/* Inline Expandable Solution Review */}
          {isPracticeSet && showPracticeReview && attemptedQuestions.length > 0 && (
            <div className="space-y-3 border-t border-slate-200 pt-5 max-h-[55vh] overflow-y-auto text-left">
              <h3 className="text-sm font-extrabold text-slate-900">Attempted Questions &amp; Solutions</h3>
              {attemptedQuestions.map((q: any, idx: number) => {
                const picked = answers[q.id];
                const isRight = picked === q.correct_option;
                return (
                  <div
                    key={q.id}
                    className={cn(
                      "rounded-2xl border p-4 space-y-2 text-xs sm:text-sm",
                      isRight ? "border-emerald-200 bg-emerald-50/40" : "border-rose-200 bg-rose-50/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800">Q{idx + 1}</span>
                      <span className={cn("font-bold text-xs", isRight ? "text-emerald-700" : "text-rose-700")}>
                        {isRight ? "✓ Correct" : `✗ Your Ans: ${String(picked).toUpperCase()} · Correct: ${String(q.correct_option).toUpperCase()}`}
                      </span>
                    </div>
                    <div className="text-slate-900 font-medium">
                      {renderContent(bilingualSplit(q.question_text, langMode).replace(/\n*\[Hint[\s\S]*$/i, "").replace(/\n*\[Solution\][\s\S]*$/i, "").trim())}
                    </div>
                    {q.solution && (
                      <div className="rounded-xl bg-white border border-slate-200 p-3 text-xs text-slate-700">
                        <span className="font-bold text-slate-900 block mb-1">Solution:</span>
                        {renderContent(bilingualSplit(q.solution, langMode))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!started) {
    const groupedSubjects = Array.from(
      sections.reduce((acc, sec) => {
        const mainName = sec.name.split(/\s+[-–:]\s+/)[0].trim() || sec.name;
        const existing = acc.get(mainName);
        if (existing) {
          existing.count += sec.count;
          existing.totalMarks += sec.totalMarks;
        } else {
          acc.set(mainName, {
            name: mainName,
            count: sec.count,
            totalMarks: sec.totalMarks,
            meta: sec.meta,
          });
        }
        return acc;
      }, new Map<string, { name: string; count: number; totalMarks: number; meta: (typeof sections)[number]["meta"] }>())
        .values()
    );

    const negText = data?.test?.negative_marking
      ? `-${data.test.negative_marks ?? 0} Marks`
      : "No Negative";

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
        {/* Royal-Blue / Indigo Top Header Banner */}
        <header className="bg-gradient-to-r from-[#1E3A8A] via-[#2563EB] to-[#4F46E5] text-white shadow-md">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-md bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                    Official Online Examination
                  </span>
                  <span className="inline-flex items-center rounded-md bg-emerald-400/20 border border-emerald-300/30 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                    {isPracticeSet ? "Practice Mode" : "Live Mock Test"}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  {data.test.title}
                </h1>
                <p className="text-xs text-blue-100 flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" />
                  Candidate: <span className="font-bold text-white">{candidateName}</span>
                </p>
              </div>

              {/* 3 Clean Metric Pills */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 text-left">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-100">Total Questions</div>
                  <div className="text-sm sm:text-base font-black text-white">{totalQuestions} Qs</div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 text-left">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-100">Duration</div>
                  <div className="text-sm sm:text-base font-black text-white">{data.test.duration_minutes} Mins</div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 text-left">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-100">Negative Marking</div>
                  <div className="text-sm sm:text-base font-black text-amber-200">{negText}</div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main White Elevated Instruction Card */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 pb-28 space-y-6">
          {/* 1. Exam Pattern Table */}
          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-indigo-600" />
                Exam Pattern &amp; Section Breakdown
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                {groupedSubjects.length} Section{groupedSubjects.length > 1 ? "s" : ""}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-5">Section Name</th>
                    <th className="py-3 px-4 text-center">No. of Questions</th>
                    <th className="py-3 px-4 text-center">Maximum Marks</th>
                    <th className="py-3 px-5 text-right">Marking / Timing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groupedSubjects.map((sec) => (
                    <tr key={sec.name} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5 font-semibold text-slate-800">
                        <span className="inline-flex items-center gap-2">
                          <span>{sec.meta.icon}</span>
                          <span>{sec.name}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                        {sec.count}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-indigo-700">
                        {sec.totalMarks}
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-slate-500 font-medium">
                        {negText} · Shared {data.test.duration_minutes}m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Optional Hint Toggle (only in Practice Mode when Admin set hint_policy = optional) */}
          {isPracticeSet && hintPolicy === "optional" && (
            <section className="bg-amber-50/80 rounded-2xl border border-amber-200 p-4 flex items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-bold text-slate-900">
                    Question Hint Feature (संकेत सुविधा)
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Show &quot;Hint&quot; button during practice ({questionsWithHintsCount} questions include hints).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={cn("text-xs font-bold", hintFeatureOn ? "text-amber-700" : "text-slate-500")}>
                  {hintFeatureOn ? "ON" : "OFF"}
                </span>
                <Switch
                  checked={hintFeatureOn}
                  onCheckedChange={setHintFeatureOn}
                  aria-label="Toggle Hint Feature before starting practice"
                />
              </div>
            </section>
          )}

          {/* 2. General Exam Instructions & 5-Color Palette Legend */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5">
                General Exam Instructions (सामान्य निर्देश)
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed list-disc pl-5">
                <li>
                  Total duration of examination is <strong>{data.test.duration_minutes} minutes</strong>. The clock will be set at the server.
                  <span className="block text-slate-500 text-xs">परीक्षा की कुल अवधि {data.test.duration_minutes} मिनट है।</span>
                </li>
                <li>
                  The Question Palette displayed on the right side will show the status of each question.
                  <span className="block text-slate-500 text-xs">दाईं ओर दिया गया प्रश्न पैलेट प्रत्येक प्रश्न की स्थिति दर्शाएगा।</span>
                </li>
                <li>
                  Click <strong>Save &amp; Next</strong> to save your answer and move to the next question.
                  <span className="block text-slate-500 text-xs">अपना उत्तर सेव करने के लिए Save &amp; Next पर क्लिक करें।</span>
                </li>
                <li>
                  Do not switch tabs or exit fullscreen during the live examination.
                  <span className="block text-slate-500 text-xs">परीक्षा के दौरान टैब न बदलें और न ही फुलस्क्रीन से बाहर आएं।</span>
                </li>
              </ul>
            </section>

            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5">
                Question Palette Status Legend
              </h2>
              <div className="space-y-2.5 text-xs text-slate-700">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-md bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">1</span>
                  <span><strong>Answered</strong> — उत्तर दिया गया</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-md bg-rose-500 text-white font-bold flex items-center justify-center shrink-0">2</span>
                  <span><strong>Not Answered</strong> — उत्तर नहीं दिया गया</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-md bg-slate-200 text-slate-700 border border-slate-300 font-bold flex items-center justify-center shrink-0">3</span>
                  <span><strong>Not Visited</strong> — अभी तक नहीं देखा गया</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-md bg-purple-600 text-white font-bold flex items-center justify-center shrink-0">4</span>
                  <span><strong>Marked for Review</strong> — समीक्षा के लिए चिह्नित</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="relative w-6 h-6 rounded-md bg-purple-600 text-white font-bold flex items-center justify-center shrink-0">
                    5
                    <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-white" />
                  </span>
                  <span><strong>Answered &amp; Marked for Review</strong></span>
                </div>
              </div>
            </section>
          </div>
        </main>

        {/* Sticky Bottom Bar with Language Selector, Declaration Checkbox & Start Button */}
        <footer className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100">
            <span className="text-xs font-bold text-slate-700">
              Choose Test Language / परीक्षा की भाषा चुनें:
            </span>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setLangMode("en")}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  langMode === "en"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLangMode("hi")}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  langMode === "hi"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                हिंदी (Hindi)
              </button>
              <button
                type="button"
                onClick={() => setLangMode("both")}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                  langMode === "both"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Both (EN + हिं)
              </button>
            </div>
          </div>
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs sm:text-sm text-slate-700">
              <input
                type="checkbox"
                checked={agreedInstructions}
                onChange={(e) => setAgreedInstructions(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600 cursor-pointer shrink-0"
              />
              <span>
                I have read and understood all the instructions and agree to follow exam rules / मैंने सभी निर्देश पढ़ और समझ लिए हैं
              </span>
            </label>

            <Button
              size="lg"
              disabled={!agreedInstructions}
              onClick={() => {
                preloadQuestionImages(questions);
                if (!isPracticeSet) enterFullscreen();
                setStarted(true);
              }}
              className="w-full sm:w-auto shrink-0 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm px-6 py-5 rounded-xl shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" /> Start Examination (परीक्षा शुरू करें)
            </Button>
          </div>
        </footer>
      </div>
    );
  }

  // Filtered questions for the palette based on active filter
  const displayedPaletteQuestions = paletteFilter === "section" && currentSection
    ? currentSection.questions
    : questions;

  return (
    <div
      onContextMenu={handleContextMenu}
      className="cbt-exam-lock relative h-[100dvh] flex flex-col bg-slate-100 text-slate-900 font-sans select-none overflow-hidden"
    >
      {/* Subtle forensic watermark overlay (pointer-events-none) */}
      <DynamicWatermark variant="subtle" />
      {isDevToolsOpen && <DevToolsSecurityOverlay />}
      
      {/* ================= 1. OFFICIAL NTA HEADER (OR CALM MARKS-APP PRACTICE HEADER) ================= */}
      <header
        className={cn(
          "h-14 px-3 sm:px-6 flex items-center justify-between shrink-0 z-30 border-b transition-colors",
          isPracticeSet
            ? "bg-white text-slate-900 border-slate-200 shadow-xs"
            : "bg-[#2F6DB3] text-white border-[#245996] shadow-md",
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={cn(
              "w-8 h-8 rounded-md text-white flex items-center justify-center font-black text-[10px] shrink-0",
              isPracticeSet
                ? "bg-gradient-to-br from-emerald-500 to-teal-600 shadow-xs"
                : "bg-[#F7941D] text-slate-950",
            )}
          >
            {isPracticeSet ? "PYQ" : "NTA"}
          </div>
          <div className="min-w-0">
            <h1
              className={cn(
                "font-bold text-xs sm:text-sm truncate max-w-[160px] sm:max-w-md",
                isPracticeSet
                  ? "text-slate-900 tracking-tight"
                  : "text-white uppercase tracking-wide",
              )}
            >
              {data.test.title}
            </h1>
            <div
              className={cn(
                "text-[10px] sm:text-[11px] truncate flex items-center gap-2",
                isPracticeSet ? "text-slate-500" : "text-blue-100",
              )}
            >
              {isPracticeSet ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <Sparkles className="w-3 h-3" /> Practice Mode · Instant Feedback &amp; Solutions
                </span>
              ) : (
                <>
                  <span>Candidate: <strong className="text-white">{candidateName}</strong></span>
                  <span className="hidden md:inline-flex items-center gap-1 text-amber-200 font-semibold">
                    · Official CBT Interface
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language Toggle (EN | हिंदी) — compact on mobile, full on sm+ */}
          <div
            className={cn(
              "inline-flex items-center rounded-xl p-0.5 text-[10px] sm:text-[11px] font-bold border shrink-0",
              isPracticeSet
                ? "bg-slate-100 border-slate-200"
                : "bg-white/15 border-white/25",
            )}
          >
            {(["en", "hi"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setLangMode(m);
                  if (typeof window !== "undefined") {
                    try {
                      localStorage.setItem("sarvodaya_cbt_lang", m);
                    } catch {}
                  }
                }}
                className={cn(
                  "px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer",
                  (langMode === m || (langMode === "both" && m === "en"))
                    ? isPracticeSet
                      ? "bg-emerald-600 text-white"
                      : "bg-[#F7941D] text-slate-950 shadow-xs"
                    : isPracticeSet
                      ? "text-slate-600 hover:text-slate-900"
                      : "text-blue-100 hover:text-white",
                )}
              >
                {m === "en" ? "EN" : "हिं"}
              </button>
            ))}
          </div>

          {/* Question Paper View Button */}
          <button
            type="button"
            onClick={() => setPaperModalOpen(true)}
            className={cn(
              "hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer",
              isPracticeSet
                ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                : "bg-white/15 hover:bg-white/25 text-white border-white/25",
            )}
            title="View entire Question Paper"
          >
            <FileText className={cn("w-3.5 h-3.5", isPracticeSet ? "text-emerald-600" : "text-amber-200")} />
            <span>Question Paper</span>
          </button>

          {/* Fullscreen Toggle Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className={cn(
              "hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition border cursor-pointer",
              isPracticeSet
                ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                : "bg-white/15 hover:bg-white/25 text-white border-white/25",
            )}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{isFullscreen ? "Exit" : "Full"}</span>
          </button>

          {/* Official Countdown Timer */}
          <div className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-xs sm:text-sm font-bold border shadow-inner transition-colors",
            timer.secondsLeft < 300 
              ? "bg-rose-600 border-rose-400 text-white animate-pulse" 
              : isPracticeSet
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-white text-[#1E4E8C] border-white/40"
          )}>
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{timer.formatted}</span>
          </div>

          {/* Mobile Palette Drawer Toggle */}
          <button
            type="button"
            onClick={() => setMobilePaletteOpen(true)}
            className={cn(
              "lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-white text-xs font-bold transition shadow-sm cursor-pointer",
              isPracticeSet ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#F7941D] hover:bg-[#e58512] text-slate-950",
            )}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Palette ({answeredCount}/{totalQuestions})</span>
          </button>
        </div>
      </header>

      {/* ================= 2. UNIVERSAL DYNAMIC SECTION TABS BAR ================= */}
      <div className="h-11 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 overflow-x-auto scrollbar-none shadow-xs z-20">
        <div className="flex items-center gap-2 min-w-0 py-1">
          <span className="hidden sm:flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
            <BookOpen className="w-3.5 h-3.5 text-indigo-600" /> Sections:
          </span>
          
          {sections.map((sec) => {
            const isSelected = (currentSection?.name === sec.name);
            const secAnsCount = sec.questions.filter((q) => Boolean(answers[q.id])).length;

            return (
              <button
                key={sec.name}
                type="button"
                onClick={() => handleSectionTabClick(sec)}
                className={cn(
                  "flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer shrink-0 border",
                  isSelected
                    ? isPracticeSet
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-200"
                      : "bg-[#2F6DB3] text-white border-[#245996] shadow-sm ring-2 ring-blue-200"
                    : "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200"
                )}
              >
                <span>{sec.meta.icon}</span>
                <span>{sec.name}</span>
                <span className={cn(
                  "text-[10px] px-1.5 py-0.2 rounded-md font-mono font-semibold",
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 text-slate-600"
                )}>
                  {secAnsCount}/{sec.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================= 3. MAIN WORKSPACE BODY ================= */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        
        {/* LEFT / CENTER: QUESTION WORKSPACE */}
        <main className="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
          
          {/* Question Meta Sub-Header */}
          {(() => {
            const rawTopic = currentQ?.topic?.trim() || "";
            const parts = rawTopic.split(/\s+[-–:]\s+/);
            const subTopic = parts.length > 1 ? parts.slice(1).join(" - ").trim() : "";
            const qTimerFormatted = `${String(Math.floor(questionElapsed / 60)).padStart(2, "0")}:${String(questionElapsed % 60).padStart(2, "0")}s`;

            return (
              <div className="min-h-12 border-b border-slate-200 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-slate-50/70 text-xs font-bold text-slate-600">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-wrap">
                  <span className="text-indigo-600 font-extrabold text-xs sm:text-sm">
                    Question {questionIndexInSection} of {currentSection?.count}
                  </span>
                  <span className="text-slate-400 text-[11px] hidden sm:inline">
                    (Overall Q{currentQIndex + 1})
                  </span>
                  {subTopic && (
                    <Badge variant="outline" className="bg-white border-indigo-200 text-indigo-700 font-semibold text-[11px]">
                      {subTopic}
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Live Current Question Timer */}
                  <span className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {qTimerFormatted}
                  </span>

                  {/* Marking Badges */}
                  <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[11px] font-bold">
                    +{currentQ.marks || 1}
                  </span>
                  <span className="text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md text-[11px] font-bold">
                    {data?.test?.negative_marking ? `-${data.test.negative_marks ?? 0}` : "No Neg"}
                  </span>

                  {/* Font Size Adjuster Controls */}
                  <div className="hidden sm:flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setFontSize("small")}
                      title="Smaller text"
                      className={cn(
                        "px-1.5 py-0.5 rounded font-bold transition cursor-pointer",
                        fontSize === "small" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      A-
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontSize("normal")}
                      title="Default text"
                      className={cn(
                        "px-1.5 py-0.5 rounded font-bold transition cursor-pointer",
                        fontSize === "normal" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontSize("large")}
                      title="Larger text"
                      className={cn(
                        "px-1.5 py-0.5 rounded font-bold transition cursor-pointer",
                        fontSize === "large" ? "bg-white text-indigo-600 shadow-xs" : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      A+
                    </button>
                  </div>

                  {/* Report Question Button */}
                  <button
                    type="button"
                    onClick={() => toast.success(`Question ${currentQIndex + 1} flagged for review by our team.`)}
                    title="Report an issue with this question"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                  >
                    <Flag className="w-3 h-3" />
                    <span className="hidden md:inline">Report</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Scrollable Question & Options Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-5">
            
            {/* Question Text / Image */}
            <div className={cn(
              "font-medium text-slate-900 leading-relaxed transition-all space-y-3 min-w-0",
              fontSize === "small" && "text-[15px]",
              fontSize === "normal" && "text-[16px] sm:text-[17px]",
              fontSize === "large" && "text-[18px] sm:text-[19px]"
            )}>
              <PyqBadge rawText={currentQ.question_text} topic={null} mode="compact" />
              <div className="min-w-0">
                {renderContent(bilingualSplit(currentQ.question_text, langMode).replace(/\n*\[Hint[\s\S]*$/i, "").replace(/\n*\[Solution\][\s\S]*$/i, "").trim())}
              </div>
            </div>

            {/* Interactive Options Cards (2-col grid on desktop so diagram options fit without scrolling) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 min-w-0">
              {(["a", "b", "c", "d"] as const).map((opt) => {
                const optText = currentQ[`option_${opt}`];
                if (!optText) return null;
                const selectedVal = answers[currentQ.id];
                const isSelected = selectedVal === opt;
                const correctOpt = currentQ.correct_option as string | undefined;
                const showInstant = Boolean(isPracticeSet && selectedVal && correctOpt);
                const isCorrectOpt = showInstant && correctOpt === opt;
                const isWrongSelected = showInstant && isSelected && correctOpt !== opt;

                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleAnswerSelect(opt)}
                    className={cn(
                      "w-full min-w-0 text-left flex items-start gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border-2 cursor-pointer transition-all duration-150",
                      isCorrectOpt
                        ? "border-emerald-500 bg-emerald-50/70 shadow-sm ring-2 ring-emerald-200/60"
                        : isWrongSelected
                          ? "border-rose-500 bg-rose-50/70 shadow-sm ring-2 ring-rose-200/60"
                          : isSelected
                            ? "border-[#6043ED] bg-indigo-50/50 shadow-sm ring-2 ring-indigo-200/50"
                            : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/70 bg-white"
                    )}
                  >
                    <span className={cn(
                      "w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 transition-colors",
                      isCorrectOpt
                        ? "bg-emerald-600 text-white shadow-xs"
                        : isWrongSelected
                          ? "bg-rose-600 text-white shadow-xs"
                          : isSelected
                            ? "bg-[#6043ED] text-white shadow-xs"
                            : "bg-slate-100 text-slate-700 border border-slate-200"
                    )}>
                      {opt.toUpperCase()}
                    </span>

                    <div className={cn(
                      "flex-1 min-w-0 text-slate-800 pt-0.5 transition-all leading-snug",
                      fontSize === "small" && "text-xs sm:text-sm",
                      fontSize === "normal" && "text-sm sm:text-base",
                      fontSize === "large" && "text-base sm:text-lg"
                    )}>
                      {renderContent(bilingualSplit(optText, langMode))}
                    </div>

                    <div className="shrink-0 pt-0.5">
                      <div className={cn(
                        "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors",
                        isCorrectOpt
                          ? "border-emerald-600 bg-emerald-600"
                          : isWrongSelected
                            ? "border-rose-600 bg-rose-600"
                            : isSelected
                              ? "border-[#6043ED] bg-[#6043ED]"
                              : "border-slate-300 bg-white"
                      )}>
                        {isWrongSelected ? (
                          <X className="w-3 h-3 text-white stroke-[3]" />
                        ) : (isSelected || isCorrectOpt) ? (
                          <Check className="w-3 h-3 text-white stroke-[3]" />
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Instant Practice Mode: Immediate Right/Wrong + Detailed Solution */}
            {isPracticeSet && answers[currentQ.id] && currentQ.correct_option && (
              (() => {
                const isCorrect = answers[currentQ.id] === currentQ.correct_option;
                return (
                  <div
                    className={cn(
                      "rounded-2xl border p-4 space-y-2",
                      isCorrect
                        ? "border-emerald-300 bg-emerald-50/70"
                        : "border-rose-300 bg-rose-50/70"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-xs sm:text-sm font-bold",
                          isCorrect ? "text-emerald-800" : "text-rose-800"
                        )}
                      >
                        {isCorrect
                          ? "✓ Correct Answer!"
                          : `✗ Wrong Answer — Correct Option: ${String(currentQ.correct_option).toUpperCase()}`}
                      </span>
                    </div>
                    {currentQ.solution && (
                      <div className="pt-1 border-t border-black/5 text-xs sm:text-sm text-slate-700 leading-relaxed">
                        <span className="font-bold text-slate-900 block mb-1">Detailed Solution:</span>
                        {renderContent(bilingualSplit(currentQ.solution, langMode))}
                      </div>
                    )}
                  </div>
                );
              })()
            )}

            {/* Optional Question Hint Panel (Only when Hint Feature is ON) */}
            {effectiveHintOn && currentQ?.hint && (
              <div className="pt-1">
                {!revealedHints.has(currentQ.id) ? (
                  <button
                    type="button"
                    onClick={() => setRevealedHints((prev) => new Set(prev).add(currentQ.id))}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-800 transition shadow-2xs cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                    <span>Show Hint (संकेत देखें)</span>
                  </button>
                ) : (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4 text-xs sm:text-sm text-amber-950 space-y-1.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-800 flex items-center gap-1.5 text-xs uppercase tracking-wide">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600" /> Question Hint (संकेत)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedHints((prev) => {
                            const next = new Set(prev);
                            next.delete(currentQ.id);
                            return next;
                          })
                        }
                        className="text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>
                    <div className="leading-relaxed">
                      <MathText text={currentQ.hint} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Keyboard shortcut hint for desktop */}
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-400 pt-2 font-medium">
              <span>Shortcuts:</span>
              <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 text-slate-600 font-mono text-[10px]">1-4</kbd> Select Option
              <span className="mx-1">•</span>
              <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 text-slate-600 font-mono text-[10px]">Enter</kbd> Save & Next
              <span className="mx-1">•</span>
              <kbd className="px-1.5 py-0.5 bg-slate-100 rounded border border-slate-200 text-slate-600 font-mono text-[10px]">←</kbd> Previous
            </div>
          </div>

          {/* ================= 4. APP-LIKE MOBILE THUMB BAR / OFFICIAL DESKTOP ACTION BAR ================= */}
          <div className="border-t border-slate-200 bg-white sm:bg-slate-50 p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 shrink-0 shadow-[0_-4px_20px_-8px_rgba(15,23,42,0.12)] sm:shadow-none">
            {/* Mobile App-Like Thumb Bar (< sm) */}
            <div className="flex sm:hidden flex-col gap-2">
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentQIndex((i) => Math.max(0, i - 1))}
                  disabled={currentQIndex === 0}
                  className="h-9 rounded-xl font-bold text-[11px] border-slate-300 px-2"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-0.5" /> Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClearResponse}
                  disabled={!answers[currentQ.id]}
                  className="h-9 rounded-xl font-semibold text-[11px] border-slate-300 text-slate-700 px-2"
                >
                  <RotateCcw className="w-3 h-3 mr-1" /> Clear
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleMarkForReviewAndNext}
                  className={cn(
                    "h-9 rounded-xl font-bold text-[11px] px-2 border",
                    reviewed.has(currentQ.id) && !answers[currentQ.id]
                      ? "bg-purple-700 text-white border-purple-700"
                      : "border-purple-300 text-purple-700 bg-purple-50"
                  )}
                >
                  <Bookmark className="w-3 h-3 mr-1" /> Review
                </Button>
              </div>
              <Button
                size="default"
                onClick={handleSaveAndNext}
                className={cn(
                  "w-full h-11 text-white font-extrabold rounded-xl shadow-sm text-sm gap-1.5",
                  isPracticeSet ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#2F6DB3] hover:bg-[#245996]"
                )}
              >
                <span>{currentQIndex === totalQuestions - 1 ? "Save Response" : "Save & Next"}</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            {/* Desktop Official NTA Action Bar (sm+) */}
            <div className="hidden sm:flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentQIndex((i) => Math.max(0, i - 1))}
                  disabled={currentQIndex === 0}
                  className="gap-1 rounded-xl font-bold text-xs cursor-pointer border-slate-300"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous
                </Button>
                
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleClearResponse}
                  disabled={!answers[currentQ.id]}
                  className="text-slate-600 hover:text-slate-900 rounded-xl font-semibold text-xs cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 mr-1" /> Clear Response
                </Button>
              </div>

              <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                {/* Mark for Review Button */}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleMarkForReviewAndNext}
                  className={cn(
                    "rounded-xl font-bold gap-1 text-xs cursor-pointer border transition",
                    reviewed.has(currentQ.id) && !answers[currentQ.id]
                      ? "bg-purple-700 text-white border-purple-700 hover:bg-purple-800"
                      : "border-purple-300 text-purple-700 bg-purple-50 hover:bg-purple-100"
                  )}
                >
                  <Bookmark className="w-3.5 h-3.5" /> Mark for Review
                </Button>

                {/* Save & Mark for Review */}
                <Button
                  size="sm"
                  onClick={handleSaveAndMarkForReview}
                  disabled={!answers[currentQ.id]}
                  className="bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-xs gap-1 text-xs cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> Save & Mark Review
                </Button>

                {/* Save & Next Button */}
                <Button
                  size="sm"
                  onClick={handleSaveAndNext}
                  className="bg-[#337AB7] hover:bg-[#286090] text-white font-extrabold rounded-xl shadow-sm gap-1 text-xs px-4 cursor-pointer"
                >
                  <span>Save & Next</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

        </main>

        {/* RIGHT: OFFICIAL QUIZRR / NTA 5-STATE QUESTION PALETTE (Desktop) */}
        <aside className="hidden lg:flex w-84 border-l border-[#CFE0EC] bg-[#E5F2FA] flex-col overflow-hidden shrink-0 shadow-xs">
          
          {/* Palette Filter Switcher */}
          <div className="p-3.5 border-b border-[#CFE0EC] bg-[#337AB7] text-white space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5 text-white" /> Question Palette
              </h3>
              <span className="text-[11px] font-bold text-white/90 font-mono">
                {currentQIndex + 1}/{totalQuestions}
              </span>
            </div>

            {/* Filter Toggle: Current Section vs All Sections */}
            {sections.length > 1 && (
              <div className="flex rounded-xl bg-white/15 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPaletteFilter("section")}
                  className={cn(
                    "flex-1 py-1 rounded-lg transition text-center cursor-pointer",
                    paletteFilter === "section" ? "bg-white text-[#245996] shadow-xs" : "text-blue-100 hover:text-white"
                  )}
                >
                  Current Section
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteFilter("all")}
                  className={cn(
                    "flex-1 py-1 rounded-lg transition text-center cursor-pointer",
                    paletteFilter === "all" ? "bg-white text-[#245996] shadow-xs" : "text-blue-100 hover:text-white"
                  )}
                >
                  All Sections
                </button>
              </div>
            )}

            {/* Official 5-State Legend */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold text-white/95 pt-1">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-500 border border-white/40 shrink-0" />
                <span>Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-rose-500 border border-white/40 shrink-0" />
                <span>Not Answered ({notAnsweredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-purple-600 border border-white/40 shrink-0" />
                <span>Marked Review ({reviewCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-purple-600 ring-2 ring-emerald-400 shrink-0" />
                <span>Ans & Review ({answeredAndReviewCount})</span>
              </div>
              <div className="flex items-center gap-1.5 col-span-2">
                <span className="w-3 h-3 rounded bg-slate-200 border border-white/60 shrink-0" />
                <span>Not Visited ({notVisitedCount})</span>
              </div>
            </div>
          </div>

          {/* Palette Question Buttons Grid */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            
            {/* When viewing All Sections, display section group titles */}
            {paletteFilter === "all" && sections.length > 1 ? (
              sections.map((sec) => (
                <div key={sec.name} className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase text-slate-500 tracking-wider flex items-center justify-between border-b pb-1">
                    <span className="flex items-center gap-1">
                      <span>{sec.meta.icon}</span> {sec.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {sec.questions.filter((q) => Boolean(answers[q.id])).length}/{sec.count}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {sec.questions.map((q) => {
                      const globalIdx = questions.findIndex((item) => item.id === q.id);
                      const qState = getQuestionState(q.id);
                      const isCurrent = globalIdx === currentQIndex;

                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setCurrentQIndex(globalIdx)}
                          className={cn(
                            "w-9 h-9 mx-auto rounded-lg text-xs font-extrabold transition-all flex items-center justify-center relative cursor-pointer",
                            qState.className,
                            isCurrent && "ring-3 ring-indigo-600 ring-offset-2 scale-105 shadow-md z-10"
                          )}
                          title={`Q${globalIdx + 1}: ${qState.label}`}
                        >
                          {globalIdx + 1}
                          {qState.dot && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            ) : (
              <div className="grid grid-cols-5 gap-2">
                {displayedPaletteQuestions.map((q: any) => {
                  const globalIdx = questions.findIndex((item) => item.id === q.id);
                  const qState = getQuestionState(q.id);
                  const isCurrent = globalIdx === currentQIndex;

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentQIndex(globalIdx)}
                      className={cn(
                        "w-9 h-9 mx-auto rounded-lg text-xs font-extrabold transition-all flex items-center justify-center relative cursor-pointer",
                        qState.className,
                        isCurrent && "ring-3 ring-indigo-600 ring-offset-2 scale-105 shadow-md z-10"
                      )}
                      title={`Q${globalIdx + 1}: ${qState.label}`}
                    >
                      {globalIdx + 1}
                      {qState.dot && (
                        <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Palette Bottom Sectional Progress & Submit */}
          <div className="p-3.5 border-t border-slate-200 bg-slate-50 space-y-2.5 shrink-0">
            {currentSection && (
              <div className="text-[11px] bg-white p-2.5 rounded-xl border border-slate-200 space-y-1">
                <div className="flex justify-between font-bold text-slate-700">
                  <span className="truncate">{currentSection.name} Progress:</span>
                  <span className="font-mono text-indigo-600">
                    {currentSection.questions.filter((q) => Boolean(answers[q.id])).length} / {currentSection.count}
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full transition-all"
                    style={{
                      width: `${(currentSection.questions.filter((q) => Boolean(answers[q.id])).length / currentSection.count) * 100}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <Button
              onClick={handleSubmitPrompt}
              disabled={submitMutation.isPending}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-extrabold py-5 rounded-xl shadow-md gap-2 cursor-pointer transition active:scale-[0.99]"
            >
              {submitMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {isPracticeSet ? "End Practice & View Analysis" : "Submit Examination"}
            </Button>
          </div>

        </aside>

      </div>

      {/* ================= 5. MOBILE QUESTION PALETTE SHEET ================= */}
      <Sheet open={mobilePaletteOpen} onOpenChange={setMobilePaletteOpen}>
        <SheetContent side="right" className="w-[85vw] sm:w-96 p-0 flex flex-col bg-white">
          <SheetHeader className="p-4 pr-12 border-b border-slate-200 bg-slate-50">
            <SheetTitle className="text-sm font-black uppercase tracking-wider text-slate-800 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 shrink-0">
                <LayoutGrid className="w-4 h-4 text-indigo-600" /> Question Palette
              </span>
              <span className="text-[11px] font-mono text-indigo-600 whitespace-nowrap">
                {answeredCount}/{totalQuestions} Answered
              </span>
            </SheetTitle>
          </SheetHeader>

          {/* Legend */}
          <div className="p-3 border-b border-slate-100 bg-slate-50/50">
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-bold text-slate-600">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-600 shrink-0" />
                <span>Answered ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-rose-500 shrink-0" />
                <span>Not Answered ({notAnsweredCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-purple-600 shrink-0" />
                <span>Marked Review ({reviewCount})</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-200 border border-slate-300 shrink-0" />
                <span>Not Visited ({notVisitedCount})</span>
              </div>
            </div>
          </div>

          {/* Palette Questions Grid */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {sections.map((sec) => (
              <div key={sec.name} className="space-y-2">
                <div className="text-xs font-extrabold uppercase text-slate-600 tracking-wider flex items-center justify-between border-b pb-1">
                  <span>{sec.meta.icon} {sec.name}</span>
                  <span className="font-mono text-[11px] text-indigo-600">
                    {sec.questions.filter((q) => Boolean(answers[q.id])).length}/{sec.count}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {sec.questions.map((q) => {
                    const globalIdx = questions.findIndex((item) => item.id === q.id);
                    const qState = getQuestionState(q.id);
                    const isCurrent = globalIdx === currentQIndex;

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setCurrentQIndex(globalIdx);
                          setMobilePaletteOpen(false);
                        }}
                        className={cn(
                          "w-10 h-10 mx-auto rounded-xl text-xs font-extrabold transition-all flex items-center justify-center relative cursor-pointer",
                          qState.className,
                          isCurrent && "ring-3 ring-indigo-600 ring-offset-2 scale-105 shadow-md"
                        )}
                      >
                        {globalIdx + 1}
                        {qState.dot && (
                          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 border border-white" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-slate-200 bg-slate-50">
            <Button
              onClick={() => {
                setMobilePaletteOpen(false);
                handleSubmitPrompt();
              }}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-5 rounded-xl shadow-md cursor-pointer"
            >
              {isPracticeSet ? "End Practice & View Analysis" : "Submit Examination"}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* ================= 6. QUESTION PAPER FULL VIEW MODAL ================= */}
      <Dialog open={paperModalOpen} onOpenChange={setPaperModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col rounded-3xl p-0 overflow-hidden bg-white">
          <DialogHeader className="p-5 border-b border-slate-200 bg-slate-50 shrink-0">
            <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-indigo-600" /> Entire Question Paper View
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Browse all questions across portions. Click &quot;Jump to Question&quot; on any item to solve it.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-8">
            {sections.map((sec) => (
              <div key={sec.name} className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b-2 border-indigo-500/30">
                  <span className="text-xl">{sec.meta.icon}</span>
                  <h3 className="font-black text-sm uppercase tracking-wide text-slate-800">
                    {sec.name} ({sec.count} Questions)
                  </h3>
                </div>

                <div className="space-y-4">
                  {sec.questions.map((q, idx) => {
                    const globalIdx = questions.findIndex((item) => item.id === q.id);
                    const isAnswered = Boolean(answers[q.id]);

                    return (
                      <div key={q.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <span className="font-extrabold text-xs text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100">
                            Q{globalIdx + 1}
                          </span>
                          <div className="flex items-center gap-2">
                            {isAnswered && (
                              <Badge className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]">
                                Your Choice: {answers[q.id]?.toUpperCase()}
                              </Badge>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setCurrentQIndex(globalIdx);
                                setPaperModalOpen(false);
                              }}
                              className="text-xs h-7 rounded-lg border-indigo-200 text-indigo-600 hover:bg-indigo-50 font-bold"
                            >
                              Jump to Question →
                            </Button>
                          </div>
                        </div>

                        <div className="text-sm text-slate-800 font-medium">
                          {renderContent(
                            bilingualSplit(q.question_text || "", langMode)
                              .replace(/\n*\[Hint[\s\S]*$/i, "")
                              .replace(/\n*\[Solution\][\s\S]*$/i, "")
                              .replace(/\[\s*(?:Correct\s*)?Ans(?:wer)?\s*:[^\]]*\]/gi, "")
                              .replace(/\b(?:Correct\s*)?Answer\s*:\s*\(?[A-D1-4]\)?/gi, "")
                              .trim()
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 pt-1">
                          {(["a", "b", "c", "d"] as const).map((opt) => {
                            const optText = q[`option_${opt}`];
                            if (!optText) return null;
                            const isSelected = answers[q.id] === opt;
                            return (
                              <div
                                key={opt}
                                className={cn(
                                  "p-2 rounded-xl border flex items-start gap-2 min-w-0",
                                  isSelected ? "bg-indigo-50 border-indigo-300 font-bold text-indigo-900" : "bg-white border-slate-200"
                                )}
                              >
                                <span className="w-5 h-5 rounded-md bg-slate-100 flex items-center justify-center font-bold text-[10px] shrink-0">
                                  {opt.toUpperCase()}
                                </span>
                                <div className="min-w-0 flex-1">{renderContent(bilingualSplit(optText, langMode))}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* ================= 7. ENHANCED SECTIONAL SUBMISSION CONFIRMATION DIALOG ================= */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="rounded-3xl max-w-xl p-6 bg-white">
          <AlertDialogHeader className="space-y-2">
            <AlertDialogTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-600" /> Ready to Submit Examination?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600 text-xs">
              Please review your sectional attempt breakdown before finalizing your submission. Once submitted, you cannot change your answers.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {/* Section-Wise Summary Table (TCS iON Standard) */}
          <div className="my-3 border rounded-2xl overflow-hidden border-slate-200 text-xs">
            <div className="bg-slate-100 px-3 py-2 font-bold text-slate-700 grid grid-cols-5 text-center text-[11px]">
              <span className="text-left col-span-2">Section Name</span>
              <span>Total</span>
              <span className="text-emerald-700">Ans</span>
              <span className="text-rose-600">Unans</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
              {sections.map((sec) => {
                const secAns = sec.questions.filter((q) => Boolean(answers[q.id])).length;
                const secUnans = sec.count - secAns;
                return (
                  <div key={sec.name} className="px-3 py-2 grid grid-cols-5 text-center text-slate-700 items-center">
                    <span className="text-left col-span-2 font-semibold truncate flex items-center gap-1">
                      <span>{sec.meta.icon}</span> {sec.name}
                    </span>
                    <span className="font-mono">{sec.count}</span>
                    <span className="font-mono font-bold text-emerald-600">{secAns}</span>
                    <span className="font-mono text-slate-500">{secUnans}</span>
                  </div>
                );
              })}
            </div>
            <div className="bg-slate-50 px-3 py-2 font-black text-slate-900 grid grid-cols-5 text-center border-t border-slate-200 text-[11px]">
              <span className="text-left col-span-2">TOTAL</span>
              <span className="font-mono">{totalQuestions}</span>
              <span className="font-mono text-emerald-700">{answeredCount}</span>
              <span className="font-mono text-rose-600">{totalQuestions - answeredCount}</span>
            </div>
          </div>

          {/* Warning if unattempted */}
          {totalQuestions - answeredCount > 0 && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                You have <strong>{totalQuestions - answeredCount} unattempted</strong> questions. Are you sure you want to finish now?
              </span>
            </div>
          )}

          <AlertDialogFooter className="gap-2 sm:gap-3 pt-2">
            <AlertDialogCancel className="rounded-xl font-bold cursor-pointer">
              Resume Test (वापस जाएं)
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={doSubmit}
              disabled={submitMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl px-5 cursor-pointer shadow-md"
            >
              {submitMutation.isPending ? (
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-4 h-4 animate-spin" /> Submitting...
                </span>
              ) : (
                "Yes, Submit Test"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ================= 7B. GUEST LOGIN GATE MODAL ================= */}
      <Dialog open={guestLoginGateOpen} onOpenChange={() => {}}>
        <DialogContent className="rounded-3xl max-w-md p-6 sm:p-8 bg-white text-center space-y-5 [&>button]:hidden">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-100">
            <Sparkles className="h-7 w-7 text-indigo-600" />
          </div>
          <DialogHeader className="space-y-2 text-center sm:text-center">
            <DialogTitle className="text-xl font-black text-slate-900 leading-snug">
              Your Test is Ready! Unlock Your Score &amp; All-India Rank
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-600 leading-relaxed">
              Sign in with 1 click to view your detailed scorecard, percentile, AIR leaderboard, and step-by-step solutions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-1">
            <Button
              size="lg"
              onClick={async () => {
                try {
                  await supabase.auth.signInWithOAuth({
                    provider: "google",
                    options: {
                      redirectTo: `${window.location.origin}/dashboard`,
                    },
                  });
                } catch (err: any) {
                  toast.error(err?.message || "Google sign-in failed. Please try again.");
                }
              }}
              className="w-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold py-6 rounded-xl shadow-lg flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24">
                <path fill="#fff" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                <path fill="#fff" fillOpacity=".85" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#fff" fillOpacity=".7" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#fff" fillOpacity=".9" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>Continue with Google</span>
            </Button>

            <Button
              variant="outline"
              size="lg"
              onClick={() => navigate({ to: "/auth" })}
              className="w-full rounded-xl font-semibold text-slate-700 cursor-pointer"
            >
              Sign in with Email / Password
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ================= 8. ANTI-CHEAT 5s COUNTDOWN BLOCKING MODAL ================= */}
      {violation.active && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4">
          <div className="max-w-md w-full rounded-3xl bg-white p-6 sm:p-8 text-center shadow-2xl border-2 border-rose-500">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900">
              Security Warning ({violation.warnings}/2)
            </h3>
            <p className="mt-2 text-sm text-slate-600">{violation.reason}</p>
            <div className="mt-4 rounded-2xl bg-rose-50 border border-rose-200 py-3 px-4">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-600">
                Auto-Submitting In
              </div>
              <div className="text-3xl font-black text-rose-700 font-mono">
                {violation.countdown}s
              </div>
            </div>
            <Button
              size="lg"
              onClick={() => {
                enterFullscreen();
                dismissViolation();
              }}
              className="mt-5 w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl"
            >
              Return to Fullscreen Exam Now
            </Button>
          </div>
        </div>
      )}

      {/* ================= 9. MULTI-TAB ATTEMPT BLOCK OVERLAY ================= */}
      {multiTabBlocked && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-slate-950/95 p-4">
          <div className="max-w-md w-full rounded-3xl bg-white p-8 text-center shadow-2xl border border-amber-400">
            <AlertTriangle className="mx-auto h-12 w-12 text-amber-500 mb-3" />
            <h3 className="text-xl font-extrabold text-slate-900">
              Test Open in Another Tab
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Simultaneous exam sessions across multiple tabs or devices are not permitted.
            </p>
            <Button
              onClick={() => window.location.reload()}
              className="mt-5 w-full bg-slate-900 text-white font-bold rounded-xl"
            >
              Resume Here (Close Other Tab)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FullscreenLoader({ text }: { text: string }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-50/95 backdrop-blur-sm px-4">
      <div className="flex flex-col items-center gap-4 rounded-3xl border border-slate-200/80 bg-white px-8 py-7 shadow-xl shadow-slate-200/50">
        <div className="relative flex h-12 w-12 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-indigo-400/20" />
          <Loader2 className="relative h-7 w-7 animate-spin text-indigo-600" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-sm font-bold text-slate-900">{text}</p>
          <p className="text-xs text-slate-400">Syncing questions, diagrams &amp; timer...</p>
        </div>
      </div>
    </div>
  );
}

function ErrorScreen({ error, testId }: { error: any; testId: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 font-sans">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 text-center shadow-lg border">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-slate-900 mb-2">Unable to Load Test</h2>
        <p className="text-slate-500 text-sm mb-6">{error?.message || "An unexpected error occurred."}</p>
        <div className="flex justify-center gap-3">
          <Button onClick={() => window.location.reload()} className="rounded-xl">Try Again</Button>
          <Button variant="outline" asChild className="rounded-xl"><Link to="/dashboard">Dashboard</Link></Button>
        </div>
      </div>
    </div>
  );
}