import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Award, BookOpen, CheckCircle2, ClipboardList, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { parseCbtTestMeta } from "@/lib/cbt-pyq-utils";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";

// Free tests (access_mode = 'free') are visible to every logged-in student
// via RLS regardless of whether they've enrolled in any batch. This page is
// the "Mock Test" destination students without a batch land on — previously
// free tests only ever showed up inside a paid batch's own Test tab, so
// students with no batch had nowhere to actually take them.
import { getGuestFreeTests } from "@/lib/cbt.functions";

const mockTestsQuery = queryOptions({
  queryKey: ["mock-tests"],
  staleTime: 60_000,
  queryFn: async () => {
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      try {
        return await getGuestFreeTests();
      } catch {
        const { data: freeTests } = await supabase
          .from("cbt_tests")
          .select("id,title,description,duration_minutes,question_limit")
          .eq("access_mode", "free")
          .eq("is_published", true)
          .order("created_at", { ascending: false });
        return {
          tests: (freeTests ?? []).map((t: any) => ({
            ...t,
            question_count: t.question_limit ?? 0,
            attempt_count: 0,
            my_attempt: null,
          })),
          isGuest: true,
        };
      }
    }

    const [{ data: tests }, { data: attempts }] = await Promise.all([
      supabase
        .from("cbt_tests")
        .select("id,title,description,duration_minutes,question_limit")
        .eq("access_mode", "free")
        .eq("is_published", true)
        .order("created_at", { ascending: false }),
      supabase
        .from("cbt_attempts")
        .select("test_id,id,status,score,max_score,submitted_at")
        .eq("user_id", userId)
        .order("started_at", { ascending: true }),
    ]);

    const testIds = (tests ?? []).map((t) => t.id);
    const { data: allAttempts } = await supabase
      .from("cbt_attempts")
      .select("test_id, user_id, score, submitted_at")
      .eq("status", "submitted")
      .in("test_id", testIds);
    const qCountsMap = new Map<string, number>();
    for (const t of tests ?? []) {
      qCountsMap.set(t.id, (t as any).question_limit ?? 0);
    }

    const attemptByTest = new Map<string, any>();
    for (const a of attempts ?? []) {
      const existing = attemptByTest.get(a.test_id);
      if (!existing || (a.status === "in_progress" && existing.status !== "in_progress")) {
        // Keep first submitted attempt for official rank, or active in_progress attempt
        if (existing?.status === "submitted" && a.status === "submitted") continue;
        let rank = 1;
        if (a.status === "submitted" && allAttempts) {
          const firstByUser = new Map<string, any>();
          for (const x of allAttempts) {
            if (x.test_id !== a.test_id) continue;
            const prev = firstByUser.get(x.user_id);
            if (!prev || new Date(x.submitted_at ?? 0).getTime() < new Date(prev.submitted_at ?? 0).getTime()) {
              firstByUser.set(x.user_id, x);
            }
          }
          const others = Array.from(firstByUser.values()).sort((x, y) => (y.score || 0) - (x.score || 0));
          const myIdx = others.findIndex((x) => x.user_id === userId);
          if (myIdx >= 0) rank = myIdx + 1;
        }
        attemptByTest.set(a.test_id, { ...a, rank });
      }
    }

    return {
      tests: (tests ?? []).map((t: any) => {
        const rawCount = qCountsMap.get(t.id) ?? 0;
        const effectiveCount =
          t.question_limit && t.question_limit > 0 ? Math.min(rawCount, t.question_limit) : rawCount;
        return {
          ...t,
          questionCount: effectiveCount,
          attempt: attemptByTest.get(t.id) ?? null,
        };
      }),
    };
  },
});

export const Route = createFileRoute("/_authenticated/mock-tests")({
  loader: ({ context }) => context.queryClient.ensureQueryData(mockTestsQuery),
  component: MockTestsPage,
});

function MockTestsPage() {
  const { data } = useSuspenseQuery(mockTestsQuery);
  const isPracticeMode =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mode") === "practice";
  const [examFilter, setExamFilter] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("sarvodaya_exam_goal") || "All";
    }
    return "All";
  });
  const handleSelectExam = (ex: string) => {
    setExamFilter(ex);
    setVisibleLimit(24);
    if (typeof window !== "undefined") {
      localStorage.setItem("sarvodaya_exam_goal", ex);
    }
  };
  const [subjectFilter, setSubjectFilter] = useState("All");
  const [visibleLimit, setVisibleLimit] = useState(24);

  const visibleTests = (data.tests ?? []).filter((t: any) => {
    const { testType, examCategory } = parseCbtTestMeta(t.description, t.title);
    const matchesMode = isPracticeMode
      ? testType === "practice" || /JEE Main|Practice/i.test(t.title || "")
      : testType !== "practice";
    if (!matchesMode) return false;
    if (examFilter !== "All") {
      const cat = (examCategory || "").toLowerCase();
      const text = `${t.title || ""} ${t.description || ""}`.toLowerCase();
      const f = examFilter.toLowerCase();
      if (cat !== f && !text.includes(f)) return false;
    }
    return true;
  });

  if (isPracticeMode) {
    const EXAMS = ["All", "JEE Main", "JEE Advanced", "NEET", "SSC", "UP Police", "Teaching", "Railway", "Banking", "UPPSC"];
    const SUBJECTS = ["All", "Reasoning", "Quantitative Aptitude", "General Awareness", "Hindi / English"];

    const filteredPractice = visibleTests.filter((t: any) => {
      const text = `${t.title || ""} ${t.description || ""}`.toLowerCase();
      if (examFilter !== "All" && !text.includes(examFilter.toLowerCase())) return false;
      if (subjectFilter !== "All") {
        const subKey = subjectFilter === "Hindi / English" ? ["hindi", "english"] : [subjectFilter.toLowerCase()];
        if (!subKey.some((k) => text.includes(k))) return false;
      }
      return true;
    });

    return (
      <div className="min-h-[calc(100vh-72px)] bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl space-y-6">
          <div className="rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700 p-6 sm:p-8 text-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
                  <Sparkles className="h-3.5 w-3.5" /> Chapter-Wise Practice Hub
                </span>
                <h1 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight">
                  Practice Sets &amp; PYQ Question Bank
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-indigo-100">
                  Instant green/red feedback, per-question stopwatch, and step-by-step solutions after every question.
                </p>
              </div>
              <div className="rounded-xl bg-white/10 border border-white/20 px-4 py-2.5 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-100">Available Sets</div>
                <div className="text-xl font-black">{visibleTests.length}</div>
              </div>
            </div>
          </div>

          {/* Exam & Subject Filter Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Exam:</span>
              {EXAMS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => handleSelectExam(ex)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    examFilter === ex
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {ex}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">Subject:</span>
              {SUBJECTS.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSubjectFilter(sub)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    subjectFilter === sub
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          </div>

          {/* Dedicated Unique 1,000 PYQs Pack Banner */}
          <div className="mb-6 rounded-3xl border border-amber-300/70 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 text-white shadow-md">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1.5">
                <span className="inline-block rounded-full bg-amber-400/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Unique PYQs · JEE Main 2027 Target
                </span>
                <h2 className="text-xl font-extrabold">
                  Unique 1,500 PYQs — Physics (500) · Chemistry (500) · Maths (500)
                </h2>
                <p className="text-xs text-slate-300 max-w-2xl">
                  Zero-duplicate high-yield questions curated across every repeated chapter (2019–2026) with step-by-step solutions, smart hints &amp; watermark-free diagrams.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0">
                <div className="text-left sm:text-right">
                  <div className="text-2xl font-black text-amber-300">
                    ₹199 <span className="text-xs font-normal text-slate-400 line-through">₹999</span>
                  </div>
                  <div className="text-[11px] text-emerald-300 font-semibold">Valid till JEE Main 2027</div>
                </div>
                <Link
                  to="/batches/$slug"
                  params={{ slug: "unique-1000-pyqs-jee-main-2027" }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition"
                >
                  Unlock ₹199 Pack →
                </Link>
              </div>
            </div>
          </div>

          {filteredPractice.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
              <BookOpen className="mx-auto h-10 w-10 text-indigo-500 mb-3" />
              <h2 className="text-lg font-bold text-slate-900">No Practice Sets Found</h2>
              <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                Practice sets uploaded by Admin will appear here. Try selecting &quot;All&quot; filters or check back soon.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPractice.map((t: any) => {
                const { cleanDescription } = parseCbtTestMeta(t.description);
                const totalQ = t.question_limit && t.question_limit > 0 ? Math.min(t.question_limit, t.question_count || t.question_limit) : (t.question_count || 0);
                let solvedCount = 0;
                let accuracyPct = 0;
                if (typeof window !== "undefined") {
                  try {
                    const saved = localStorage.getItem(`practice_progress_${t.id}`);
                    if (saved) {
                      const p = JSON.parse(saved);
                      solvedCount = Number(p.solved ?? 0);
                      accuracyPct = Number(p.accuracy ?? 0);
                    }
                  } catch {}
                }
                const progressPct = totalQ > 0 ? Math.min(100, Math.round((solvedCount / totalQ) * 100)) : 0;

                return (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                          Concept &amp; PYQ Bank
                        </span>
                        <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                          Free
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-slate-900 leading-snug">{t.title}</h3>
                        {cleanDescription && (
                          <p className="mt-1 text-xs text-slate-500 line-clamp-2">{cleanDescription}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600 pt-1">
                        <span>{totalQ} Qs</span>
                        <span>{solvedCount > 0 ? `${solvedCount}/${totalQ} Solved (${accuracyPct}% Acc)` : "Not Started"}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-indigo-600 transition-all" style={{ width: `${progressPct}%` }} />
                      </div>
                    </div>

                    <Link to="/cbt/$testId" params={{ testId: t.id }} search={{ instant: "1" } as any}>
                      <Button className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold h-10 text-sm cursor-pointer">
                        {solvedCount > 0 ? "Resume Practice" : "Practice Now"}
                      </Button>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-72px)] bg-[#F8FAFC]">
      {visibleTests.length === 0 ? (
        // IMAGE 2: EMPTY STATE ("My Tests")
        <div className="flex-1 px-4 py-8 sm:px-6 lg:px-8">
           <h1 className="text-2xl font-bold text-slate-800 mb-6">My Tests</h1>
           <div className="bg-gradient-to-b from-[#E6F8ED] to-white rounded-3xl p-10 flex flex-col items-center justify-center min-h-[60vh] border border-slate-100 shadow-sm text-center">
              <div className="relative w-24 h-24 mb-6">
                 {/* Mocking the icon from Image 2 */}
                 <div className="absolute inset-0 bg-blue-100 rounded-full opacity-50" />
                 <ClipboardList className="absolute inset-0 m-auto w-12 h-12 text-blue-500" />
                 <div className="absolute -bottom-2 -right-2 bg-orange-500 text-white w-8 h-8 rounded-full flex items-center justify-center font-bold border-2 border-white">
                   ?
                 </div>
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">
                {examFilter !== "All" ? `No tests found for ${examFilter}` : "No Test Pass Purchased!"}
              </h2>
              <p className="text-sm text-slate-500 mb-6 max-w-sm">
                {examFilter !== "All"
                  ? "Try switching back to All Exams to view all available mock tests and PYQs."
                  : "Your purchased Test Pass will appear here. Start your prep by choosing one!"}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {examFilter !== "All" && (
                  <Button
                    type="button"
                    onClick={() => handleSelectExam("All")}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-md px-6 py-5 text-sm font-semibold shadow-md"
                  >
                    Show All Exams
                  </Button>
                )}
                <Button asChild variant={examFilter !== "All" ? "outline" : "default"} className={examFilter !== "All" ? "rounded-md px-6 py-5 text-sm font-semibold" : "bg-slate-900 hover:bg-slate-800 text-white rounded-md px-8 py-5 text-sm font-semibold shadow-md"}>
                   <Link to="/batches">Explore Test Pass</Link>
                </Button>
              </div>
           </div>
        </div>
      ) : (
        // IMAGE 3: POPULATED STATE ("Test Series")
        <div>
          {/* Yellow Banner */}
          <div className="bg-[#FDE68A] w-full pt-12 pb-24 px-4 text-center relative overflow-hidden border-b border-[#FCD34D]">
             {/* Simple decorative marks */}
             <div className="absolute top-1/2 left-10 w-4 h-4 text-orange-400 rotate-45 hidden md:block">✦</div>
             <div className="absolute top-1/3 right-20 w-3 h-3 text-orange-400 hidden md:block">✦</div>
             
             <div className="inline-flex items-center justify-center w-12 h-12 bg-slate-800 rounded-full mb-4 text-white">
                <Award className="w-6 h-6" />
             </div>
             <div className="flex items-center justify-center gap-4 mb-2">
                <div className="h-px w-8 bg-slate-800/20" />
                <h1 className="text-4xl sm:text-6xl font-black text-slate-800 tracking-tight uppercase">
                   {isPracticeMode ? "PRACTICE MODE" : "TEST PASS"}
                </h1>
                <div className="h-px w-8 bg-slate-800/20" />
             </div>
             <p className="text-slate-700 font-medium tracking-widest uppercase text-sm">
               {isPracticeMode ? "Instant Answer • Detailed Solution" : "Target • Score • Achieve"}
             </p>
          </div>

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-16 pb-20 relative z-10 space-y-8">
            {/* Exam Goal Selector (Test Mode) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">
                Select Your Exam:
              </span>
              {["All", "JEE Main", "UP Police", "SSC", "Railway", "Banking", "UPPSC", "Teaching"].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => handleSelectExam(ex)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    examFilter === ex
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {ex === "All" ? "All Exams" : ex}
                </button>
              ))}
            </div>
            {(() => {
              const RECOMMENDED_SHIFTS: Array<{ re: RegExp; tag: string }> = [
                { re: /2026.*21st January Evening/i, tag: "Warm-up · Easy" },
                { re: /2026.*6th April Evening/i, tag: "Score Booster · Easy" },
                { re: /2026.*4th April Morning/i, tag: "Maths-heavy · Moderate" },
                { re: /2026.*22nd January Evening/i, tag: "Lowest-scoring · Moderate" },
                { re: /2026.*23rd January Morning/i, tag: "Critical Concepts · Tough" },
                { re: /2026.*6th April Morning/i, tag: "Physics-heavy · Tough" },
                { re: /2026.*22nd January Morning/i, tag: "Chemistry-heavy · Tough" },
                { re: /2026.*8th April Evening/i, tag: "All-round Tough" },
              ];
              const topJanPyqs = RECOMMENDED_SHIFTS.map((item) => {
                const match = visibleTests.find((t: any) => item.re.test(t.title || ""));
                return match ? { test: match, tag: item.tag } : null;
              }).filter(Boolean) as Array<{ test: any; tag: string }>;

              if (topJanPyqs.length === 0) return null;
              return (
                <>
                {(() => {
                  const doneTests = (data.tests ?? [])
                    .filter((t: any) => t.attempt?.status === "submitted")
                    .sort((a: any, b: any) =>
                      new Date(b.attempt?.submitted_at ?? 0).getTime() -
                      new Date(a.attempt?.submitted_at ?? 0).getTime(),
                    );
                  if (doneTests.length === 0) return null;
                  return (
                    <div className="mb-8 rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/40 p-6 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" /> My Tests Done ({doneTests.length})
                          </span>
                          <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                            Completed Tests &amp; Instant Analysis
                          </h2>
                        </div>
                        <span className="text-xs font-medium text-slate-500">
                          Click any test to view detailed report card &amp; solutions
                        </span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {doneTests.map((dt: any) => {
                          const att = dt.attempt;
                          const pct = att?.max_score ? Math.round((Number(att.score || 0) / Number(att.max_score)) * 100) : 0;
                          return (
                            <div
                              key={dt.id}
                              className="flex flex-col justify-between rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs hover:shadow-md transition"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                    Rank #{att?.rank ?? 1}
                                  </span>
                                  <span className="text-xs font-extrabold text-slate-800 tabular-nums">
                                    {att?.score ?? 0}/{att?.max_score ?? dt.question_limit ?? 0} ({pct}%)
                                  </span>
                                </div>
                                <div className="text-sm font-bold text-slate-900 line-clamp-2">{dt.title}</div>
                              </div>
                              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                                <Link
                                  to="/cbt/$testId"
                                  params={{ testId: dt.id }}
                                  className="text-[11px] font-semibold text-slate-500 hover:text-indigo-600"
                                >
                                  Re-attempt
                                </Link>
                                <Link
                                  to="/cbt/$testId/result"
                                  params={{ testId: dt.id }}
                                  search={{ attempt: att?.id }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white transition"
                                >
                                  View Analysis →
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}
                <div className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-orange-50/60 p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <span className="inline-block rounded-full bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                        Anup Sir Recommended ({topJanPyqs.length} Papers)
                      </span>
                      <h2 className="mt-1 text-xl font-extrabold text-slate-900">
                        Top PYQs Paper for 2026 JEE January Attempt
                      </h2>
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      Curated from 2024–2026 shifts with Solutions &amp; Hints
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {topJanPyqs.map(({ test: t, tag }) => (
                      <Link
                        key={t.id}
                        to="/cbt/$testId"
                        params={{ testId: t.id }}
                        className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-white p-4 shadow-2xs hover:border-indigo-400 hover:shadow-md transition"
                      >
                        <div>
                          <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 mb-2">
                            {tag}
                          </span>
                          <div className="text-sm font-bold text-slate-900 line-clamp-2">{t.title}</div>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs font-semibold text-indigo-600">
                          <span>{t.duration_minutes || 180} mins</span>
                          <span>Attempt Now →</span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
                </>
              );
            })()}

            <div className="grid md:grid-cols-2 gap-6">
              {visibleTests.slice(0, visibleLimit).map((t: any) => {
                const { cleanDescription, showSyllabus, syllabus, scheduledAt } = parseCbtTestMeta(t.description);
                const schedMs = scheduledAt ? Date.parse(scheduledAt) : NaN;
                const isUpcoming = !Number.isNaN(schedMs) && schedMs > Date.now();
                return (
                <div key={t.id} className="bg-white rounded-[2rem] p-6 sm:p-8 shadow-lg border border-slate-100 flex flex-col">
                   <div className="flex justify-between items-start mb-6 gap-2">
                      <div>
                        {isUpcoming && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-[11px] font-bold mb-2">
                            Upcoming • {new Date(schedMs).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                          </span>
                        )}
                        <h2 className="text-lg sm:text-xl font-bold text-slate-800">{t.title}</h2>
                      </div>
                      <div className="flex -space-x-2">
                        <div className="w-8 h-8 rounded-full bg-green-100 border-2 border-white flex items-center justify-center"><CheckCircle2 className="w-4 h-4 text-green-600" /></div>
                        <div className="w-8 h-8 rounded-full bg-orange-100 border-2 border-white flex items-center justify-center"><ClipboardList className="w-4 h-4 text-orange-600" /></div>
                      </div>
                   </div>

                   <div className="bg-[#FFF8F1] rounded-2xl p-5 mb-6 flex-1 border border-orange-50/50">
                      <ul className="space-y-4">
                         <li className="flex items-start gap-3">
                            <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                            <div>
                               <div className="text-sm font-bold text-slate-800">CBT - REAL Test Interface</div>
                               <div className="text-xs text-slate-500 mt-1">{t.duration_minutes} minutes duration</div>
                            </div>
                         </li>
                         <li className="flex items-start gap-3">
                            <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                            <div>
                               <div className="text-sm font-bold text-slate-800">
                                 {t.questionCount ?? t.question_count ?? t.question_limit ?? 0} Questions · {t.duration_minutes} min
                               </div>
                               <div className="text-xs text-slate-500 mt-1">
                                 {cleanDescription || "Section-wise accuracy, AIR rank, track record & step-by-step solutions"}
                               </div>
                            </div>
                         </li>
                      </ul>
                      {showSyllabus && syllabus.trim() && (
                        <div className="mt-4 rounded-xl bg-white/90 border border-orange-200/70 p-3.5">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 mb-1">
                            Test Syllabus
                          </div>
                          <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">{syllabus}</p>
                        </div>
                      )}
                   </div>

                   <div className="flex items-center justify-between pt-2">
                      <div>
                         {t.attempt?.status === "submitted" ? (
                           <div>
                             <div className="flex items-end gap-2 mb-1">
                                <span className="text-xl font-black text-slate-900">{t.attempt.score} <span className="text-sm font-semibold text-slate-500">/ {t.attempt.max_score}</span></span>
                             </div>
                             <div className="text-xs font-bold text-blue-600">Rank: #{t.attempt.rank}</div>
                           </div>
                         ) : (
                           <div>
                             <div className="flex items-end gap-2 mb-1">
                                <span className="text-2xl font-black text-slate-900">Free</span>
                                <span className="text-sm text-slate-400 line-through mb-1">₹1499</span>
                             </div>
                             <div className="text-xs font-bold text-green-600">100% OFF</div>
                           </div>
                         )}
                      </div>
                      
                      {isPracticeMode ? (
                        <Link to="/cbt/$testId" params={{ testId: t.id }} search={{ instant: "1" } as any}>
                          <Button className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-md px-8 py-6 font-bold shadow-md hover:scale-105 transition-transform">
                             Practice Now
                          </Button>
                        </Link>
                      ) : t.attempt?.status === "submitted" ? (
                        <div className="flex items-center gap-2">
                          <Link
                            to="/cbt/$testId/result"
                            params={{ testId: t.id }}
                            search={{ attempt: t.attempt.id, tab: "solutions", filter: "wrong" } as any}
                          >
                            <Button variant="outline" className="rounded-md h-10 px-4 text-sm font-semibold">Mistakes</Button>
                          </Link>
                          <Link to="/cbt/$testId/result" params={{ testId: t.id }} search={{ attempt: t.attempt.id } as any}>
                            <Button className="bg-slate-900 hover:bg-slate-800 text-white rounded-md h-10 px-4 text-sm font-semibold">Result</Button>
                          </Link>
                        </div>
                      ) : isUpcoming ? (
                        <Button disabled className="bg-amber-100 text-amber-800 rounded-md px-6 py-6 font-bold cursor-not-allowed">
                          Upcoming
                        </Button>
                      ) : (
                        <Link to="/cbt/$testId" params={{ testId: t.id }}>
                          <Button className="bg-slate-900 hover:bg-slate-800 text-white rounded-md px-8 py-6 font-bold shadow-md hover:scale-105 transition-transform">
                             {t.attempt?.status === "in_progress" ? "Resume Now" : "Start Now"}
                          </Button>
                        </Link>
                      )}
                   </div>
                </div>
                );
              })}
            </div>

            {visibleLimit < visibleTests.length && (
              <div className="mt-8 flex justify-center">
                <Button
                  variant="outline"
                  onClick={() => setVisibleLimit((v) => v + 24)}
                  className="rounded-xl border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-bold px-7 h-11 shadow-xs cursor-pointer"
                >
                  Show More Tests ({visibleTests.length - visibleLimit} remaining)
                </Button>
              </div>
            )}
            
            <div className="mt-8 text-center text-sm text-slate-500 font-medium">
              Still confused? <a href="#compare" className="text-blue-600 underline">Compare Passes</a>
            </div>
            
            {/* Take a Free sample test block mock */}
            <div className="mt-12 bg-white rounded-xl p-6 shadow-sm border border-slate-100 flex items-center justify-between">
               <h3 className="text-lg font-bold text-slate-800">Take a Free sample test</h3>
               <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center text-xl shadow-sm border border-red-100">🎁</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
