import { useEffect, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, ListChecks, Trophy, Users, FolderPlus, Percent, Trash2, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { BatchFolderManager } from "@/components/admin/batch-folder-manager";
import {
  getBatchTeacherSplits,
  listAssignableTeachers,
  saveBatchTeacherSplits,
} from "@/lib/teacher-earnings.functions";

export const Route = createFileRoute("/_authenticated/admin/batches/$batchId")({
  component: BatchManage,
});

function BatchManage() {
  const { batchId } = useParams({ from: "/_authenticated/admin/batches/$batchId" });
  const qc = useQueryClient();
  const [foldersOpen, setFoldersOpen] = useState(false);

  const { data: batch } = useQuery({
    queryKey: ["admin", "batch", batchId],
    queryFn: async () => {
      const { data } = await supabase.from("batches").select("*").eq("id", batchId).maybeSingle();
      return data;
    },
  });

  const { data: tests = [] } = useQuery({
    queryKey: ["admin", "batch-cbt-tests", batchId],
    queryFn: async () => {
      const { data } = await supabase
        .from("cbt_tests")
        .select("id,title,is_published,duration_minutes")
        .eq("batch_id", batchId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  const { data: enrollCount } = useQuery({
    queryKey: ["admin", "batch-enroll-count", batchId],
    queryFn: async () => {
      const { count } = await supabase.from("enrollments").select("id", { count: "exact", head: true }).eq("batch_id", batchId);
      return count ?? 0;
    },
  });

  const { data: teachers = [] } = useQuery({
    queryKey: ["admin", "assignable-teachers"],
    queryFn: () => listAssignableTeachers(),
  });

  const { data: savedSplits = [] } = useQuery({
    queryKey: ["admin", "batch-teacher-splits", batchId],
    queryFn: () => getBatchTeacherSplits({ data: { batchId } }),
  });

  const [splits, setSplits] = useState<{ teacher_user_id: string; teacher_name: string; share_percent: number }[]>([]);

  useEffect(() => {
    setSplits(
      (savedSplits ?? []).map((s: any) => ({
        teacher_user_id: s.teacher_user_id,
        teacher_name: s.teacher_name,
        share_percent: Number(s.share_percent) || 0,
      })),
    );
  }, [savedSplits]);

  const saveSplitsMut = useMutation({
    mutationFn: () => saveBatchTeacherSplits({ data: { batchId, splits } }),
    onSuccess: () => {
      toast.success("Teacher revenue split saved");
      qc.invalidateQueries({ queryKey: ["admin", "batch-teacher-splits", batchId] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to save splits"),
  });

  const totalPct = splits.reduce((sum, s) => sum + (Number(s.share_percent) || 0), 0);

  return (
    <Section>
      <Link to="/admin/batches" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" /> All Batches
      </Link>

      <div className="mt-4 mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">Admin · Manage Batch</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{batch?.title ?? "…"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{batch?.exam_category}</p>
        </div>
        <Button
          onClick={() => setFoldersOpen(true)}
          className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
        >
          <FolderPlus className="h-4 w-4" /> Premade Folders
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="glass-strong rounded-2xl p-5">
          <Users className="h-5 w-5 text-primary" />
          <div className="mt-2 text-2xl font-bold">{enrollCount ?? "—"}</div>
          <div className="text-xs text-muted-foreground">Enrolled students</div>
          <Link to="/admin/enrollments" className="mt-3 inline-block text-xs font-medium text-primary">Manage enrollments →</Link>
        </div>
        <div className="glass-strong rounded-2xl p-5">
          <ListChecks className="h-5 w-5 text-primary" />
          <div className="mt-2 text-2xl font-bold">{tests.length}</div>
          <div className="text-xs text-muted-foreground">CBT tests for this batch</div>
        </div>
        <div className="glass-strong rounded-2xl p-5">
          <div className="text-sm text-muted-foreground">Fees</div>
          <div className="mt-2 text-2xl font-bold">₹{(batch?.fees_inr ?? 0).toLocaleString("en-IN")}</div>
        </div>
      </div>

      {/* MULTI-TEACHER REVENUE SPLIT PANEL */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Percent className="h-4 w-4 text-indigo-600" />
              Teacher Revenue Split
            </h2>
            <p className="text-xs text-slate-500">
              Assign one or more teachers with fixed share %. Automatically logged in Teacher Wallet on every enrollment.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={totalPct > 100 ? "destructive" : "outline"}>
              Total Split: {totalPct}%
            </Badge>
            <Button
              size="sm"
              variant="outline"
              disabled={teachers.length === 0}
              onClick={() => {
                const nextTeacher = teachers.find(
                  (t: any) => !splits.some((s) => s.teacher_user_id === t.user_id),
                ) ?? teachers[0];
                if (!nextTeacher) return;
                setSplits((prev) => [
                  ...prev,
                  {
                    teacher_user_id: nextTeacher.user_id,
                    teacher_name: nextTeacher.full_name,
                    share_percent: 25,
                  },
                ]);
              }}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Add Teacher
            </Button>
          </div>
        </div>

        {splits.length === 0 ? (
          <div className="py-4 text-xs text-slate-500">
            No teacher revenue splits configured for this batch (100% platform revenue).
          </div>
        ) : (
          <div className="space-y-3">
            {splits.map((s, idx) => (
              <div key={`${s.teacher_user_id}-${idx}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-3">
                <select
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  value={s.teacher_user_id}
                  onChange={(e) => {
                    const chosen = teachers.find((t: any) => t.user_id === e.target.value);
                    setSplits((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? {
                              ...row,
                              teacher_user_id: e.target.value,
                              teacher_name: chosen?.full_name || "Teacher",
                            }
                          : row,
                      ),
                    );
                  }}
                >
                  {teachers.map((t: any) => (
                    <option key={t.user_id} value={t.user_id}>
                      {t.full_name} ({t.role})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    className="w-24"
                    value={s.share_percent}
                    onChange={(e) => {
                      const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      setSplits((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, share_percent: val } : row)),
                      );
                    }}
                  />
                  <span className="text-sm font-bold text-slate-600">%</span>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setSplits((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-rose-500" />
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            size="sm"
            disabled={saveSplitsMut.isPending || totalPct > 100}
            onClick={() => saveSplitsMut.mutate()}
            className="bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            <Save className="h-3.5 w-3.5 mr-1.5" />
            {saveSplitsMut.isPending ? "Saving..." : "Save Revenue Splits"}
          </Button>
        </div>
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold">CBT Tests in this batch</h2>
        <Link to="/admin/cbt">
          <Button size="sm" className="gap-2"><Plus className="h-4 w-4" /> Create / Manage Tests</Button>
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        Create a new test from the CBT Tests page and set Access to "Specific batch only → {batch?.title ?? "this batch"}".
      </p>

      <div className="mt-4 glass-strong rounded-3xl p-4 sm:p-6">
        {tests.length === 0 && <div className="py-6 text-center text-muted-foreground text-sm">No batch-restricted tests yet.</div>}
        {tests.map((t) => (
          <div key={t.id} className="flex items-center justify-between border-b border-border/40 py-3 last:border-0">
            <div>
              <div className="font-medium">{t.title}</div>
              <div className="text-xs text-muted-foreground">{t.duration_minutes} min</div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={t.is_published ? "default" : "outline"}>{t.is_published ? "Published" : "Draft"}</Badge>
              <Link to="/admin/cbt/$testId/leaderboard" params={{ testId: t.id }}>
                <Button size="sm" variant="ghost" title="Ranking"><Trophy className="h-4 w-4" /></Button>
              </Link>
              <Link to="/admin/cbt/$testId/questions" params={{ testId: t.id }}>
                <Button size="sm" variant="ghost" title="Questions"><ListChecks className="h-4 w-4" /></Button>
              </Link>
            </div>
          </div>
        ))}
      </div>

      <BatchFolderManager
        open={foldersOpen}
        onOpenChange={setFoldersOpen}
        defaultBatchId={batchId}
      />
    </Section>
  );
}
