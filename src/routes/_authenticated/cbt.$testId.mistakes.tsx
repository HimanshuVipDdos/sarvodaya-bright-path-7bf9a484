import { useMemo, useState } from "react";
import { z } from "zod";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, ArrowLeft, XCircle, CheckCircle2, MinusCircle, BarChart3, Filter, Lightbulb, BookOpen } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { getCbtAttemptResult } from "@/lib/cbt.functions";
import { parseQuestionRichContent } from "@/lib/cbt-pyq-utils";
import { Section } from "@/components/section";
import { Badge } from "@/components/ui/badge";
import { MathText } from "@/components/math-text";
import { cn, formatScore } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/cbt/$testId/mistakes")({
  validateSearch: z.object({ attempt: z.string() }),
  component: MistakesPage,
});

const OPTION_LABELS = { a: "option_a", b: "option_b", c: "option_c", d: "option_d" } as const;

function MistakesPage() {
  const { testId } = Route.useParams();
  const { attempt: attemptId } = Route.useSearch();
  const fetchResult = useServerFn(getCbtAttemptResult);
  const [filter, setFilter] = useState<"all" | "wrong" | "unanswered" | "correct">("all");
  const [topicFilter, setTopicFilter] = useState<string>("ALL");

  const { data, isLoading, error } = useQuery({
    queryKey: ["cbt-result", attemptId],
    queryFn: () => fetchResult({ data: { attempt_id: attemptId } }),
  });

  const allAnswers = (data?.all_answers ?? []) as any[];

  const topics = useMemo(() => {
    return Array.from(new Set(allAnswers.map((q) => q.topic || "General")));
  }, [allAnswers]);

  const counts = useMemo(() => {
    const correct = allAnswers.filter((a) => a.is_correct).length;
    const wrong = allAnswers.filter((a) => !a.is_correct && !!a.selected_option).length;
    const unanswered = allAnswers.filter((a) => !a.selected_option).length;
    return { all: allAnswers.length, correct, wrong, unanswered };
  }, [allAnswers]);

  const filteredAnswers = useMemo(() => {
    return allAnswers.filter((a) => {
      if (topicFilter !== "ALL" && (a.topic || "General") !== topicFilter) return false;
      if (filter === "correct") return a.is_correct;
      if (filter === "wrong") return !a.is_correct && !!a.selected_option;
      if (filter === "unanswered") return !a.selected_option;
      return true;
    });
  }, [allAnswers, filter, topicFilter]);

  if (isLoading) {
    return <Section><div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div></Section>;
  }
  if (error || !data) {
    return (
      <Section>
        <div className="mx-auto max-w-md glass-strong rounded-3xl p-10 text-center">
          <h1 className="text-xl font-bold">Not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">{(error as Error)?.message}</p>
        </div>
      </Section>
    );
  }

  if ("results_pending" in data && data.results_pending) {
    return (
      <Section>
        <div className="mx-auto max-w-md glass-strong rounded-3xl p-10 text-center space-y-4">
          <h1 className="text-xl font-bold">Result Awaited</h1>
          <p className="text-sm text-muted-foreground">
            {(data as any).test?.result_declaration_note ||
              "Detailed solutions and mistake analysis will be unlocked once the admin declares the official result."}
          </p>
          <Link
            to="/cbt/$testId/result"
            params={{ testId }}
            search={{ attempt: attemptId }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Submission Status
          </Link>
        </div>
      </Section>
    );
  }

  const resolvedData = data as Exclude<typeof data, { results_pending: true }>;
  const topicStats = (resolvedData.analytics?.topic_stats ?? []) as any[];
  const chartData = topicStats.length > 0
    ? topicStats.map((t) => ({ topic: t.topic, Correct: t.correct, Wrong: t.wrong, Skipped: t.unanswered }))
    : Object.entries((resolvedData.attempt.topic_breakdown ?? {}) as Record<string, any>).map(([topic, v]) => ({
        topic,
        Correct: v.correct,
        Wrong: v.wrong,
        Skipped: v.unanswered,
      }));
  const weakest = resolvedData.analytics?.weakest_topic;

  return (
    <Section>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/cbt/$testId/result"
            params={{ testId }}
            search={{ attempt: attemptId }}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Full Analysis
          </Link>
          <Badge variant="outline" className="text-xs">
            Score: {formatScore(resolvedData.attempt.score)} / {resolvedData.attempt.max_score} · Rank #{resolvedData.rank}
          </Badge>
        </div>

        <div className="rounded-3xl border border-indigo-500/20 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl">
          <div className="text-[11px] font-semibold uppercase tracking-widest text-indigo-300">Question-by-Question Review</div>
          <h1 className="mt-1 text-2xl font-bold">{resolvedData.attempt.test?.title}</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-300">
            Filter by outcome or topic to revise mistakes and lock in concepts.
          </p>
        </div>

        {chartData.length > 0 && (
          <div className="glass-strong rounded-3xl border border-border/60 p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <BarChart3 className="h-4 w-4 text-primary" /> Topic-Wise Performance
              </div>
              {weakest && weakest.accuracy < 70 && (
                <span className="text-xs text-rose-500 font-medium">
                  Focus Area: <strong>{weakest.topic}</strong> ({weakest.accuracy}% accuracy)
                </span>
              )}
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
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
          </div>
        )}

        {/* Filters */}
        <div className="glass-strong rounded-2xl border border-border/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1 rounded-full bg-muted p-1 text-xs">
              {[
                { key: "all", label: `All (${counts.all})` },
                { key: "wrong", label: `Wrong (${counts.wrong})` },
                { key: "unanswered", label: `Skipped (${counts.unanswered})` },
                { key: "correct", label: `Correct (${counts.correct})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setFilter(tab.key as any)}
                  className={cn(
                    "rounded-full px-3 py-1 font-medium transition",
                    filter === tab.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">Showing {filteredAnswers.length} question(s)</span>
          </div>

          {topics.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/40">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground mr-1">
                <Filter className="h-3 w-3" /> Topic:
              </span>
              <button
                onClick={() => setTopicFilter("ALL")}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition",
                  topicFilter === "ALL" ? "border-primary bg-primary/15 text-primary" : "border-border/60 text-muted-foreground",
                )}
              >
                All Topics
              </button>
              {topics.map((topic) => (
                <button
                  key={topic}
                  onClick={() => setTopicFilter(topic)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition",
                    topicFilter === topic ? "border-primary bg-primary/15 text-primary" : "border-border/60 text-muted-foreground",
                  )}
                >
                  {topic}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Question Cards */}
        <div className="space-y-4">
          {filteredAnswers.length === 0 ? (
            <div className="glass-strong rounded-3xl p-10 text-center text-sm text-muted-foreground">
              No questions match this filter.
            </div>
          ) : (
            filteredAnswers.map((m: any, i: number) => {
              const rich = parseQuestionRichContent(m.question_text, m.topic);
              return (
                <div key={m.question_id ?? i} className="glass-strong rounded-2xl border border-border/60 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-sm font-semibold min-w-0">
                      {m.is_correct ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      ) : m.selected_option ? (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                      ) : (
                        <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <div className="min-w-0">
                        <span className="text-muted-foreground mr-1.5">Q{(m.sort_order ?? i) + 1}.</span>
                        <MathText text={rich.cleanText} inline />
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">{m.topic || "General"}</Badge>
                      <Badge variant="secondary" className="text-[10px]">+{m.marks ?? 1}m</Badge>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs sm:text-sm">
                    {(["a", "b", "c", "d"] as const).map((opt) => {
                      const isCorrect = opt === m.correct_option;
                      const isSelected = opt === m.selected_option;
                      return (
                        <div
                          key={opt}
                          className={cn(
                            "rounded-xl border px-3 py-2 flex items-center justify-between gap-2",
                            isCorrect
                              ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium"
                              : isSelected
                                ? "border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                : "border-border/50 text-muted-foreground",
                          )}
                        >
                          <span className="min-w-0">
                            <strong className="uppercase mr-1">{opt})</strong>
                            <MathText text={m[OPTION_LABELS[opt]]} inline />
                          </span>
                          {isCorrect && <span className="shrink-0 text-[10px] font-bold">✓ Correct</span>}
                          {isSelected && !isCorrect && <span className="shrink-0 text-[10px] font-bold">✗ Yours</span>}
                        </div>
                      );
                    })}
                  </div>
                  {!m.selected_option && (
                    <div className="mt-2 text-xs text-muted-foreground">You skipped this question.</div>
                  )}

                  {rich.hint && (
                    <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                      <div className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5 mb-1">
                        <Lightbulb className="h-3.5 w-3.5" /> Hint
                      </div>
                      <div className="text-foreground/90">
                        <MathText text={rich.hint} />
                      </div>
                    </div>
                  )}

                  {rich.explanation && (
                    <div className="mt-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                      <div className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 mb-1">
                        <BookOpen className="h-3.5 w-3.5" /> Solution / Explanation (हल)
                      </div>
                      <div className="text-foreground/90">
                        <MathText text={rich.explanation} />
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </Section>
  );
}
