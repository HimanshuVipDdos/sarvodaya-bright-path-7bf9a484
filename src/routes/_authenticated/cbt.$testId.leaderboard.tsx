import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import { Loader2, ArrowLeft, Trophy, Medal, Users, Target, Clock } from "lucide-react";
import { cn, formatScore } from "@/lib/utils";
import { getCbtPublicLeaderboard } from "@/lib/cbt.functions";
import { Section } from "@/components/section";

export const Route = createFileRoute("/_authenticated/cbt/$testId/leaderboard")({
  component: StudentLeaderboardPage,
});

const MEDAL_COLORS = ["text-amber-400", "text-slate-300", "text-amber-600"];

function fmtTime(sec?: number) {
  const s = Math.max(0, Math.round(sec ?? 0));
  if (!s) return "—";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

function StudentLeaderboardPage() {
  const { testId } = Route.useParams();
  const fetchLeaderboard = useServerFn(getCbtPublicLeaderboard);

  const { data, isLoading, error } = useQuery({
    queryKey: ["cbt-public-leaderboard", testId],
    queryFn: () => fetchLeaderboard({ data: { test_id: testId } }),
  });

  if (isLoading) {
    return (
      <Section>
        <div className="flex justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </Section>
    );
  }
  if (error || !data) {
    return (
      <Section>
        <div className="mx-auto max-w-md glass-strong rounded-3xl p-10 text-center">
          <h1 className="text-xl font-bold">Leaderboard not available</h1>
          <p className="mt-2 text-sm text-muted-foreground">{(error as Error)?.message}</p>
          <Link to="/dashboard" className="mt-6 inline-block text-sm font-medium text-primary">
            Back to dashboard
          </Link>
        </div>
      </Section>
    );
  }

  const top3 = data.entries.slice(0, 3);

  return (
    <Section>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <Link
            to="/cbt/$testId/result"
            params={{ testId }}
            className="text-sm font-medium text-primary hover:underline"
          >
            My Analysis →
          </Link>
        </div>

        {/* Hero Banner */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl"
        >
          <div className="text-center">
            <Trophy className="mx-auto h-10 w-10 text-amber-400" />
            <h1 className="mt-2 text-2xl font-extrabold text-balance">{data.test_title}</h1>
            <p className="mt-1 text-xs uppercase tracking-widest text-indigo-300">Top 20 Rankings</p>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-300 flex items-center justify-center gap-1">
                <Users className="h-3 w-3" /> Participants
              </div>
              <div className="mt-1 text-lg font-bold">{data.total_participants ?? data.entries.length}</div>
            </div>
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 p-3">
              <div className="text-[10px] uppercase tracking-wider text-amber-200">Topper Score</div>
              <div className="mt-1 text-lg font-bold text-amber-300">{formatScore(data.topper_score ?? 0)}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-300">Class Avg</div>
              <div className="mt-1 text-lg font-bold text-sky-300">{formatScore(data.avg_score ?? 0)}</div>
            </div>
          </div>

          {/* Top 3 Podium */}
          {top3.length > 0 && (
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {top3.map((e, idx) => (
                <div
                  key={e.rank}
                  className={cn(
                    "rounded-2xl border p-4 text-center backdrop-blur-md",
                    idx === 0
                      ? "border-amber-400/40 bg-amber-500/15"
                      : "border-white/10 bg-white/5",
                    e.is_me && "ring-2 ring-indigo-400",
                  )}
                >
                  <Medal className={`mx-auto h-6 w-6 ${MEDAL_COLORS[idx]}`} />
                  <div className="mt-1.5 text-sm font-bold truncate">
                    {e.name} {e.is_me ? "(You)" : ""}
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-emerald-300 tabular-nums">
                    {formatScore(e.score)}<span className="text-xs font-normal text-slate-400">/{e.max_score}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-2 text-[11px] text-slate-300">
                    <span>{e.accuracy ?? 0}% acc</span>
                    <span>•</span>
                    <span>{fmtTime(e.time_taken_seconds)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>

        {/* Full Top 20 Table */}
        <div className="glass-strong rounded-3xl border border-border/60 p-5 sm:p-6">
          {data.entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No submissions yet. Be the first to attempt this test!
            </p>
          ) : (
            <ol className="flex flex-col gap-2">
              {data.entries.map((e: any, i: number) => (
                <motion.li
                  key={e.rank}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(i * 0.03, 0.5) }}
                  className={cn(
                    "flex flex-wrap items-center gap-3 rounded-2xl border p-3.5",
                    e.is_me ? "border-primary/60 bg-primary/10" : "border-border/50 bg-background/50",
                  )}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold">
                    {e.rank <= 3 ? <Medal className={`h-4 w-4 ${MEDAL_COLORS[e.rank - 1]}`} /> : `#${e.rank}`}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">
                      {e.name}
                      {e.is_me && <span className="ml-1.5 text-xs font-semibold text-primary">(You)</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Target className="h-3 w-3 text-indigo-500" /> {e.accuracy ?? 0}% acc</span>
                      <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3 text-sky-500" /> {fmtTime(e.time_taken_seconds)}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-bold tabular-nums">
                      {formatScore(e.score)}<span className="text-xs font-normal text-muted-foreground">/{e.max_score}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">{e.percentage ?? 0}%</div>
                  </div>
                </motion.li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </Section>
  );
}
