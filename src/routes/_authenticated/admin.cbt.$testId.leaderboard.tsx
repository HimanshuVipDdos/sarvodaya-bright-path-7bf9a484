import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft, Download, Trophy, Loader2, Users, Target, Clock,
  BarChart3, FileSpreadsheet, TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
} from "recharts";
import { toast } from "sonner";
import { formatScore } from "@/lib/utils";
import { getCbtLeaderboard } from "@/lib/cbt.functions";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/admin/cbt/$testId/leaderboard")({
  component: LeaderboardPage,
});

function fmtTime(sec?: number) {
  const s = Math.max(0, Math.round(sec ?? 0));
  if (!s) return "—";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

function LeaderboardPage() {
  const { testId } = useParams({ from: "/_authenticated/admin/cbt/$testId/leaderboard" });
  const fetchLeaderboard = useServerFn(getCbtLeaderboard);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "cbt_leaderboard", testId],
    queryFn: () => fetchLeaderboard({ data: { test_id: testId } }),
    refetchInterval: 10000,
  });

  const attempts = data?.attempts ?? [];
  const summary = data?.summary;
  const top10 = attempts.slice(0, 10);

  function downloadImage() {
    const canvas = document.createElement("canvas");
    const rowH = 44, headerH = 96, width = 760;
    canvas.width = width;
    canvas.height = headerH + rowH * (top10.length || 1) + 40;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bg = ctx.createLinearGradient(0, 0, width, canvas.height);
    bg.addColorStop(0, "#0f172a");
    bg.addColorStop(1, "#1e1b4b");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, canvas.height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("🏆 Top 10 Ranking", 28, 44);
    ctx.font = "15px sans-serif";
    ctx.fillStyle = "#c7d2fe";
    ctx.fillText(data?.test_title ?? "Test", 28, 70);

    let y = headerH;
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = "#a5b4fc";
    ctx.fillText("RANK", 28, y);
    ctx.fillText("STUDENT", 100, y);
    ctx.fillText("SCORE", 520, y);
    ctx.fillText("CORRECT", 620, y);
    y += 14;
    ctx.strokeStyle = "rgba(255,255,255,0.15)";
    ctx.beginPath(); ctx.moveTo(28, y); ctx.lineTo(width - 28, y); ctx.stroke();

    top10.forEach((a: any, i: number) => {
      y += rowH;
      const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
      ctx.font = "bold 18px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(String(medal), 28, y);
      ctx.font = "16px sans-serif";
      ctx.fillText(a.profile?.full_name ?? "Student", 100, y);
      ctx.font = "bold 16px sans-serif";
      ctx.fillStyle = "#4ade80";
      ctx.fillText(`${formatScore(a.score)}/${a.max_score}`, 520, y);
      ctx.fillStyle = "#e5e7eb";
      ctx.font = "16px sans-serif";
      ctx.fillText(`${a.correct_count}/${a.correct_count + a.wrong_count + a.unanswered_count}`, 620, y);
    });

    const link = document.createElement("a");
    link.download = `${(data?.test_title ?? "leaderboard").replace(/\s+/g, "-")}-top10.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    toast.success("Leaderboard image downloaded");
  }

  function downloadCsv() {
    if (attempts.length === 0) return;
    const headers = ["Rank", "Student", "Phone", "Score", "Max Score", "Percentage %", "Accuracy %", "Correct", "Wrong", "Skipped", "Time Taken (s)", "Submitted At"];
    const rows = attempts.map((a: any, i: number) => [
      i + 1,
      `"${(a.profile?.full_name ?? "Student").replace(/"/g, '""')}"`,
      `"${(a.profile?.phone ?? "").replace(/"/g, '""')}"`,
      formatScore(a.score),
      a.max_score,
      a.percentage ?? 0,
      a.accuracy ?? 0,
      a.correct_count,
      a.wrong_count,
      a.unanswered_count,
      a.time_taken_seconds ?? 0,
      `"${new Date(a.submitted_at).toLocaleString("en-IN")}"`,
    ]);
    const csv = [headers.join(","), ...rows.map((r: any[]) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(data?.test_title ?? "results").replace(/\s+/g, "-")}-analytics.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV exported");
  }

  return (
    <Section>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/admin/cbt" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> All Tests
          </Link>
          <Link to="/admin/cbt/$testId/questions" params={{ testId }} className="text-sm font-medium text-primary hover:underline">
            Manage Questions →
          </Link>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-indigo-500/20 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-xl">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-300">Admin · Test Analytics & Track Record</div>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">{data?.test_title ?? "Leaderboard"}</h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              Live ranking & class performance for {attempts.length} submitted student{attempts.length === 1 ? "" : "s"}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={downloadCsv} disabled={attempts.length === 0} className="gap-2">
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
            <Button onClick={downloadImage} disabled={top10.length === 0} className="gap-2 bg-indigo-500 hover:bg-indigo-600 text-white">
              <Download className="h-4 w-4" /> Top 10 PNG
            </Button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        {!isLoading && summary && attempts.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="glass-strong rounded-2xl border border-border/60 p-4">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-primary" /> Attempts</div>
                <div className="mt-1 text-2xl font-bold">{summary.total_participants}</div>
              </div>
              <div className="glass-strong rounded-2xl border border-border/60 p-4">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-amber-500" /> Topper Score</div>
                <div className="mt-1 text-2xl font-bold text-amber-600">{formatScore(summary.topper_score)}</div>
              </div>
              <div className="glass-strong rounded-2xl border border-border/60 p-4">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5 text-indigo-500" /> Avg / Median</div>
                <div className="mt-1 text-2xl font-bold text-indigo-600">
                  {formatScore(summary.avg_score)} <span className="text-xs font-normal text-muted-foreground">/ {formatScore(summary.median_score)}</span>
                </div>
              </div>
              <div className="glass-strong rounded-2xl border border-border/60 p-4">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Target className="h-3.5 w-3.5 text-emerald-500" /> Avg Accuracy</div>
                <div className="mt-1 text-2xl font-bold text-emerald-600">{summary.avg_accuracy}%</div>
              </div>
              <div className="col-span-2 sm:col-span-1 glass-strong rounded-2xl border border-border/60 p-4">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-sky-500" /> Avg Time</div>
                <div className="mt-1 text-2xl font-bold text-sky-600">{fmtTime(summary.avg_time_seconds)}</div>
              </div>
            </div>

            {/* Distribution + Topic Mastery */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="glass-strong rounded-3xl border border-border/60 p-5">
                <h2 className="text-sm font-bold flex items-center gap-2 mb-3">
                  <BarChart3 className="h-4 w-4 text-primary" /> Class Score Distribution
                </h2>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={summary.score_distribution ?? []}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                      <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Students" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="glass-strong rounded-3xl border border-border/60 p-5">
                <h2 className="text-sm font-bold mb-3">Class Topic Mastery (Weakest First)</h2>
                {(summary.topic_summary?.length ?? 0) === 0 ? (
                  <p className="text-xs text-muted-foreground py-8 text-center">No topic breakdown data recorded.</p>
                ) : (
                  <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                    {summary.topic_summary.map((t: any) => (
                      <div key={t.topic} className="rounded-xl border border-border/50 bg-background/50 p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold">{t.topic}</span>
                          <Badge variant={t.accuracy >= 70 ? "secondary" : t.accuracy < 45 ? "destructive" : "outline"} className="text-[10px]">
                            {t.accuracy}% avg accuracy
                          </Badge>
                        </div>
                        <div className="mt-1.5 flex gap-3 text-[11px] text-muted-foreground">
                          <span className="text-emerald-600">{t.correct} correct</span>
                          <span className="text-rose-600">{t.wrong} wrong</span>
                          <span>{t.unanswered} skipped</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Full Leaderboard Table */}
        <div className="glass-strong rounded-3xl border border-border/60 p-4 sm:p-6">
          {isLoading && <div className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /></div>}
          {!isLoading && attempts.length === 0 && (
            <div className="py-10 text-center text-muted-foreground">No students have submitted this test yet.</div>
          )}
          {!isLoading && attempts.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Rank</th>
                    <th className="py-2 pr-3 font-medium">Student</th>
                    <th className="py-2 pr-3 font-medium">Phone</th>
                    <th className="py-2 pr-3 font-medium">Score</th>
                    <th className="py-2 pr-3 font-medium">Accuracy</th>
                    <th className="py-2 pr-3 font-medium">Correct / Wrong</th>
                    <th className="py-2 pr-3 font-medium">Time</th>
                    <th className="py-2 pr-3 font-medium">Tab Switches</th>
                    <th className="py-2 pl-3 font-medium">Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((a: any, i: number) => (
                    <tr key={a.id} className={`border-b border-border/40 last:border-0 ${i < 3 ? "bg-primary/5" : ""}`}>
                      <td className="py-3 pr-3 align-middle font-semibold">
                        {i === 0 ? <Trophy className="h-4 w-4 text-amber-500 inline" /> : `#${i + 1}`}
                      </td>
                      <td className="py-3 pr-3 align-middle font-medium">{a.profile?.full_name ?? "—"}</td>
                      <td className="py-3 pr-3 align-middle text-muted-foreground">{a.profile?.phone ?? "—"}</td>
                      <td className="py-3 pr-3 align-middle font-semibold tabular-nums">
                        {formatScore(a.score)}/{a.max_score} <span className="text-xs font-normal text-muted-foreground">({a.percentage ?? 0}%)</span>
                      </td>
                      <td className="py-3 pr-3 align-middle font-medium text-indigo-600">{a.accuracy ?? 0}%</td>
                      <td className="py-3 pr-3 align-middle text-xs">
                        <span className="text-emerald-600 font-semibold">{a.correct_count}</span>
                        <span className="text-muted-foreground"> / </span>
                        <span className="text-rose-600 font-semibold">{a.wrong_count}</span>
                      </td>
                      <td className="py-3 pr-3 align-middle text-muted-foreground text-xs">{fmtTime(a.time_taken_seconds)}</td>
                      <td className="py-3 pr-3 align-middle text-xs">
                        {(a.proctoring_logs?.length ?? 0) === 0 ? (
                          <Badge variant="secondary" className="text-[10px] bg-emerald-500/10 text-emerald-700 border-emerald-500/20">
                            0 (Clean)
                          </Badge>
                        ) : (
                          <div className="space-y-1">
                            <Badge variant="destructive" className="text-[10px]">
                              {a.proctoring_logs.length} switch{a.proctoring_logs.length > 1 ? "es" : ""}
                            </Badge>
                            <div className="space-y-0.5 text-[11px] text-rose-700 dark:text-rose-300">
                              {a.proctoring_logs.map((log: any, idx: number) => (
                                <div key={idx} className="whitespace-nowrap">
                                  Q{log.question_number} •{" "}
                                  {new Date(log.timestamp).toLocaleTimeString("en-IN", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    second: "2-digit",
                                  })}
                                  {log.reason ? ` (${log.reason})` : ""}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3 pl-3 align-middle text-muted-foreground text-xs">{new Date(a.submitted_at).toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
