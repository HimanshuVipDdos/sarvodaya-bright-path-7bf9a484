import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  Plus, Loader2, Pencil, Trash2, ListChecks, BarChart3, ClipboardList,
  Search, Sparkles, ArrowRight, CheckCircle2, FileText, Clock, Lightbulb,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminDeleteResource, adminSaveResource } from "@/lib/admin-resource.functions";
import { buildCbtTestDescription, parseCbtTestMeta, CBT_EXAM_CATEGORIES, type CbtHintPolicy, type CbtTestType } from "@/lib/cbt-pyq-utils";
import {
  fetchCbtHintSettings,
  saveCbtHintSettings,
  DEFAULT_CBT_HINT_SETTINGS,
  type PracticeHintMode,
} from "@/lib/cbt-hint-settings";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type TestRow = {
  id: string; title: string; description: string | null; batch_id: string | null;
  access_mode: "free" | "paid" | "batch"; duration_minutes: number; marks_per_question: number;
  is_published: boolean; batch?: { title: string } | null;
  negative_marking: boolean; negative_marks: number; question_limit: number | null;
  results_published?: boolean; result_declaration_note?: string | null; results_published_at?: string | null;
};

const emptyForm = {
  id: "", title: "", description: "", access_mode: "free" as "free" | "paid" | "batch",
  batch_id: "", duration_minutes: 30, marks_per_question: 1, is_published: false,
  negative_marking: false, negative_marks: 0.25, question_limit: "" as string | number,
  hint_policy: "optional" as CbtHintPolicy,
  test_type: "test_series" as CbtTestType,
  exam_category: "JEE Main" as string,
  show_syllabus: false,
  syllabus: "",
  scheduled_at: "",
  results_published: true,
  result_declaration_note: "",
};

const EXAM_PRESETS = [
  { label: "Simple (+1 / 0)", marks: 1, negOn: false, negMarks: 0, duration: 30 },
  { label: "UP Police (+2 / -0.5)", marks: 2, negOn: true, negMarks: 0.5, duration: 120 },
  { label: "SSC (+2 / -0.5)", marks: 2, negOn: true, negMarks: 0.5, duration: 60 },
  { label: "JEE / NEET (+4 / -1)", marks: 4, negOn: true, negMarks: 1, duration: 180 },
];

async function saveCbtTestRecord(payload: Record<string, unknown>, id?: string | null) {
  try {
    const res = await adminSaveResource({
      data: { table: "cbt_tests", data: payload, id: id || undefined, rowKey: "id" },
    });
    return (res as any)?.data as TestRow | undefined;
  } catch (srvErr: any) {
    if (id) {
      const { data, error } = await supabase.from("cbt_tests").update(payload as any).eq("id", id).select().single();
      if (error) throw new Error(error.message || srvErr?.message);
      return data as TestRow;
    }
    const { data, error } = await supabase.from("cbt_tests").insert(payload as any).select().single();
    if (error) throw new Error(error.message || srvErr?.message);
    return data as TestRow;
  }
}

export const Route = createFileRoute("/_authenticated/admin/cbt/")({
  component: CbtAdmin,
});

function CbtAdmin() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [batchFilter, setBatchFilter] = useState<string>("ALL");
  const [examFilter, setExamFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "test_series" | "practice">(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("type");
      if (t === "practice" || t === "test_series") return t;
    }
    return "ALL";
  });

  const { data: batches = [] } = useQuery({
    queryKey: ["admin", "batch-options-cbt"],
    queryFn: async () => {
      const { data } = await supabase.from("batches").select("id,title").order("title");
      return data ?? [];
    },
  });

  const { data: tests = [], isLoading } = useQuery({
    queryKey: ["admin", "cbt_tests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cbt_tests")
        .select("*, batch:batches(title)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as any as TestRow[];
    },
  });

  const {
    data: questionMeta = {
      counts: {} as Record<string, number>,
      sections: {} as Record<string, Record<string, number>>,
      hints: {} as Record<string, number>,
      solutions: {} as Record<string, number>,
    },
  } = useQuery({
    queryKey: ["admin", "cbt_question_counts"],
    queryFn: async () => {
      const counts: Record<string, number> = {};
      const sections: Record<string, Record<string, number>> = {};
      const hints: Record<string, number> = {};
      const solutions: Record<string, number> = {};
      const PAGE = 1000;
      let offset = 0;
      while (true) {
        const { data, error } = await supabase
          .from("cbt_questions")
          .select("test_id, topic, question_text")
          .range(offset, offset + PAGE - 1);
        if (error || !data) break;
        for (const q of data) {
          counts[q.test_id] = (counts[q.test_id] ?? 0) + 1;
          const sec = q.topic?.trim() || "General";
          sections[q.test_id] ??= {};
          sections[q.test_id][sec] = (sections[q.test_id][sec] ?? 0) + 1;
          const qt = q.question_text || "";
          if (/<!--\s*HINT|\[Hint/i.test(qt)) hints[q.test_id] = (hints[q.test_id] ?? 0) + 1;
          if (/<!--\s*SOLUTION|\[Solution/i.test(qt)) solutions[q.test_id] = (solutions[q.test_id] ?? 0) + 1;
        }
        if (data.length < PAGE) break;
        offset += PAGE;
      }
      return { counts, sections, hints, solutions };
    },
  });
  const questionCounts = questionMeta.counts;
  const questionSections = questionMeta.sections;
  const questionHints = questionMeta.hints ?? {};
  const questionSolutions = questionMeta.solutions ?? {};

  const filteredTests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter((t) => {
      if (q && !t.title.toLowerCase().includes(q) && !(t.batch?.title ?? "").toLowerCase().includes(q)) {
        return false;
      }
      if (typeFilter !== "ALL") {
        const { testType } = parseCbtTestMeta(t.description, t.title);
        if (testType !== typeFilter) return false;
      }
      if (examFilter !== "ALL") {
        const { examCategory } = parseCbtTestMeta(t.description, t.title);
        if ((examCategory || "Other") !== examFilter) return false;
      }
      if (batchFilter === "FREE") return t.access_mode === "free";
      if (batchFilter === "PAID") return t.access_mode === "paid";
      if (batchFilter !== "ALL") return t.batch_id === batchFilter;
      return true;
    });
  }, [tests, search, batchFilter, typeFilter, examFilter]);

  const totalQuestionsAll = useMemo(
    () => Object.values(questionCounts).reduce((sum, n) => sum + n, 0),
    [questionCounts],
  );
  const publishedCount = useMemo(() => tests.filter((t) => t.is_published).length, [tests]);

  const { data: hintSettings = DEFAULT_CBT_HINT_SETTINGS } = useQuery({
    queryKey: ["cbt-hint-settings"],
    queryFn: fetchCbtHintSettings,
  });

  const saveHintMut = useMutation({
    mutationFn: saveCbtHintSettings,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cbt-hint-settings"] });
      toast.success("Hint policy updated across all tests & practice sets!");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to save hint settings"),
  });

  function openCreate() {
    setEditingId(null);
    const isSpecificBatch = batchFilter !== "ALL" && batchFilter !== "FREE" && batchFilter !== "PAID";
    setForm({
      ...emptyForm,
      access_mode: isSpecificBatch ? "batch" : batchFilter === "PAID" ? "paid" : "free",
      batch_id: isSpecificBatch ? batchFilter : "",
    });
    setOpen(true);
  }

  function openCreatePractice() {
    setEditingId(null);
    setForm({
      ...emptyForm,
      access_mode: "free",
      test_type: "practice",
      hint_policy: "optional",
      is_published: true,
    });
    setOpen(true);
  }

  function openEdit(t: TestRow) {
    setEditingId(t.id);
    const { hintPolicy, testType, examCategory, showSyllabus, syllabus, scheduledAt, cleanDescription } = parseCbtTestMeta(t.description, t.title);
    setForm({
      id: t.id, title: t.title, description: cleanDescription, access_mode: t.access_mode,
      batch_id: t.batch_id ?? "", duration_minutes: t.duration_minutes, marks_per_question: t.marks_per_question,
      is_published: t.is_published,
      negative_marking: t.negative_marking ?? false,
      negative_marks: t.negative_marks ?? 0.25,
      question_limit: t.question_limit ?? "",
      hint_policy: hintPolicy,
      test_type: testType,
      exam_category: examCategory || "Other",
      show_syllabus: showSyllabus,
      syllabus,
      scheduled_at: scheduledAt ?? "",
      results_published: t.results_published ?? true,
      result_declaration_note: t.result_declaration_note ?? "",
    });
    setOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (goToQuestions: boolean) => {
      if (!form.title.trim()) throw new Error("Enter a test title");
      const payload = {
        title: form.title.trim(),
        description: buildCbtTestDescription(form.description, form.hint_policy, form.test_type, {
          examCategory: form.exam_category,
          showSyllabus: form.show_syllabus,
          syllabus: form.syllabus,
          scheduledAt: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        }),
        access_mode: form.access_mode,
        batch_id: form.access_mode === "batch" ? form.batch_id || null : null,
        duration_minutes: Number(form.duration_minutes) || 30,
        marks_per_question: Number(form.marks_per_question) || 1,
        is_published: form.is_published,
        results_published: form.results_published,
        result_declaration_note: form.results_published ? null : (form.result_declaration_note.trim() || null),
        results_published_at: form.results_published ? new Date().toISOString() : null,
        negative_marking: form.negative_marking,
        negative_marks: form.negative_marking ? (Number(form.negative_marks) || 0) : 0,
        question_limit: form.question_limit === "" ? null : Number(form.question_limit) || null,
      };
      if (form.access_mode === "batch" && !payload.batch_id) throw new Error("Select a batch for a batch-restricted test.");
      const saved = await saveCbtTestRecord(payload, editingId);
      return { saved, goToQuestions };
    },
    onSuccess: ({ saved, goToQuestions }) => {
      toast.success(editingId ? "Test updated" : "Test created");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["admin", "cbt_tests"] });
      if (goToQuestions && saved?.id) {
        navigate({ to: "/admin/cbt/$testId/questions", params: { testId: saved.id } });
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const togglePublishMutation = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: boolean }) => {
      await saveCbtTestRecord({ is_published: next }, id);
    },
    onSuccess: (_, { next }) => {
      toast.success(next ? "Test published — visible to students!" : "Test moved to Draft");
      qc.invalidateQueries({ queryKey: ["admin", "cbt_tests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleResultsPublishMutation = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: boolean }) => {
      await saveCbtTestRecord({
        results_published: next,
        results_published_at: next ? new Date().toISOString() : null,
      }, id);
    },
    onSuccess: (_, { next }) => {
      toast.success(next ? "Results Declared! Students can now view their scores & solutions." : "Results held — students will see 'Result Awaited' until you publish.");
      qc.invalidateQueries({ queryKey: ["admin", "cbt_tests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      try {
        await adminDeleteResource({ data: { table: "cbt_tests", id, rowKey: "id" } });
      } catch (srvErr: any) {
        const { error } = await supabase.from("cbt_tests").delete().eq("id", id);
        if (error) throw new Error(error.message || srvErr?.message);
      }
    },
    onSuccess: () => {
      toast.success("Test deleted");
      qc.invalidateQueries({ queryKey: ["admin", "cbt_tests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">Admin</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">CBT Tests & Question Bank</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create tests in seconds, upload MCQs via Paste / CSV / PDF / AI, and inspect full analytics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin" className="text-sm text-muted-foreground hover:text-foreground">← Admin</Link>
          <Button variant="outline" onClick={openCreatePractice} className="gap-2 border-indigo-200 text-indigo-700 hover:bg-indigo-50">
            <Plus className="h-4 w-4" /> New Practice Set
          </Button>
          <Button onClick={openCreate} className="gap-2"><Plus className="h-4 w-4" /> New Test</Button>
        </div>
      </div>

      {/* Quick KPI Strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-border/60 bg-card/70 px-4 py-3">
          <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><FileText className="h-3.5 w-3.5 text-primary" /> Total Tests</div>
          <div className="mt-1 text-2xl font-bold">{tests.length}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card/70 px-4 py-3">
          <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Published</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600">{publishedCount}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card/70 px-4 py-3">
          <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><ListChecks className="h-3.5 w-3.5 text-indigo-500" /> Total Questions</div>
          <div className="mt-1 text-2xl font-bold">{totalQuestionsAll}</div>
        </div>
        <div className="rounded-2xl border border-border/60 bg-card/70 px-4 py-3">
          <div className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-amber-500" /> Drafts</div>
          <div className="mt-1 text-2xl font-bold">{tests.length - publishedCount}</div>
        </div>
      </div>

      {/* Global Hint Controls */}
      <div className="mb-6 rounded-2xl border border-amber-200/80 bg-amber-50/50 dark:bg-amber-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <Lightbulb className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">Global Hint Controls</div>
            <p className="text-xs text-muted-foreground">
              Control hints for all Test Series in one click, and choose which Practice Sets show hints by default.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 rounded-xl border bg-background px-3 py-2">
            <span className="text-xs font-semibold">Test Series Hints</span>
            <Switch
              checked={hintSettings.test_series_hints_enabled}
              onCheckedChange={(checked) =>
                saveHintMut.mutate({ ...hintSettings, test_series_hints_enabled: checked })
              }
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">Practice Sets:</span>
            <Select
              value={hintSettings.practice_hint_mode}
              onValueChange={(v) =>
                saveHintMut.mutate({ ...hintSettings, practice_hint_mode: v as PracticeHintMode })
              }
            >
              <SelectTrigger className="h-9 w-[230px] text-xs bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="solving_subjects">Solving Subjects (Maths, Phy, Chem)</SelectItem>
                <SelectItem value="all">All Practice Sets ON</SelectItem>
                <SelectItem value="maths_only">Maths Only</SelectItem>
                <SelectItem value="off">All Practice Sets OFF</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Section Tabs: All | Test Series | Practice Sets */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(
          [
            { id: "ALL", label: "All Items" },
            { id: "test_series", label: "Test Series (Official)" },
            { id: "practice", label: "Practice Sets / Question Bank" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTypeFilter(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
              typeFilter === tab.id
                ? "bg-primary text-primary-foreground shadow-sm"
                : "border border-border bg-card text-muted-foreground hover:bg-muted"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Batch Filter */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search test title or batch..."
            className="pl-9 h-9 rounded-xl"
          />
        </div>
        <div className="w-full sm:w-48">
          <Select value={examFilter} onValueChange={setExamFilter}>
            <SelectTrigger className="h-9 rounded-xl text-xs">
              <SelectValue placeholder="Filter by exam" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Exams</SelectItem>
              {CBT_EXAM_CATEGORIES.map((ex) => (
                <SelectItem key={ex} value={ex}>{ex}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-full sm:w-64">
          <Select value={batchFilter} onValueChange={setBatchFilter}>
            <SelectTrigger className="h-9 rounded-xl">
              <SelectValue placeholder="Filter by batch or access" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Tests ({tests.length})</SelectItem>
              <SelectItem value="FREE">Free Access Only</SelectItem>
              <SelectItem value="PAID">Paid Access Only</SelectItem>
              {batches.map((b) => (
                <SelectItem key={b.id} value={b.id}>Batch: {b.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="glass-strong rounded-3xl p-4 sm:p-6">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Test</th>
                <th className="py-2 pr-3 font-medium">Access</th>
                <th className="py-2 pr-3 font-medium">Questions</th>
                <th className="py-2 pr-3 font-medium">Scheme</th>
                <th className="py-2 pr-3 font-medium">Live Status</th>
                <th className="py-2 pl-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={6} className="py-10 text-center text-muted-foreground"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
              )}
              {!isLoading && filteredTests.length === 0 && (
                <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">No matching tests. Create one to get started.</td></tr>
              )}
              {filteredTests.map((t) => {
                const qCount = questionCounts[t.id] ?? 0;
                const secEntries = Object.entries(questionSections[t.id] ?? {}).sort((a, b) => b[1] - a[1]);
                const { hintPolicy } = parseCbtTestMeta(t.description);
                return (
                  <motion.tr key={t.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b border-border/40 last:border-0 hover:bg-muted/30">
                    <td className="py-3 pr-3 align-middle">
                      <div className="font-semibold text-foreground">{t.title}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {t.access_mode === "batch" && <span className="text-xs text-muted-foreground mr-1">{t.batch?.title}</span>}
                        {secEntries.slice(0, 4).map(([sec, cnt]) => (
                          <span key={sec} className="inline-flex items-center rounded-md bg-muted/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            {sec}: {cnt}
                          </span>
                        ))}
                        {secEntries.length > 4 && (
                          <span className="text-[10px] text-muted-foreground">+{secEntries.length - 4} sections</span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          <Lightbulb className="h-2.5 w-2.5" />
                          {hintPolicy === "disabled" ? "Hints Off" : hintPolicy === "always" ? "Hints On" : "Pre-Test Hint Choice"}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      <Badge variant={t.access_mode === "free" ? "secondary" : "outline"} className="capitalize">
                        {t.access_mode}
                      </Badge>
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      <Link to="/admin/cbt/$testId/questions" params={{ testId: t.id }}>
                        <Button size="sm" variant={qCount === 0 ? "default" : "outline"} className="h-7 gap-1.5 rounded-full text-xs">
                          <ListChecks className="h-3.5 w-3.5" />
                          {qCount === 0 ? "Add Questions" : `${qCount} Qs · Edit`}
                        </Button>
                      </Link>
                      {qCount > 0 && (
                        <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span>{questionHints[t.id] ?? 0} Hints</span>
                          <span>·</span>
                          <span>{questionSolutions[t.id] ?? 0} Sols</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-3 align-middle text-xs text-muted-foreground">
                      <div>{t.duration_minutes} min</div>
                      <div className="text-[11px]">+{t.marks_per_question}{t.negative_marking ? ` / -${t.negative_marks}` : " / no neg"}</div>
                    </td>
                    <td className="py-3 pr-3 align-middle">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={t.is_published}
                            onCheckedChange={(v) => togglePublishMutation.mutate({ id: t.id, next: v })}
                            aria-label={`Toggle publish for ${t.title}`}
                          />
                          <span className={`text-xs font-medium ${t.is_published ? "text-emerald-600" : "text-muted-foreground"}`}>
                            {t.is_published ? "Live" : "Draft"}
                          </span>
                        </div>
                        {t.results_published === false ? (
                          <button
                            type="button"
                            onClick={() => toggleResultsPublishMutation.mutate({ id: t.id, next: true })}
                            disabled={toggleResultsPublishMutation.isPending}
                            className="inline-flex w-fit items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                            title="Click to declare results for all students"
                          >
                            Result Pending • Publish Now
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleResultsPublishMutation.mutate({ id: t.id, next: false })}
                            disabled={toggleResultsPublishMutation.isPending}
                            className="inline-flex w-fit items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-0.5 text-[10px] font-medium text-emerald-700 hover:bg-emerald-100"
                            title="Click to hold results (Scholarship Mode)"
                          >
                            Result Declared
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pl-3 align-middle">
                      <div className="flex justify-end gap-1.5">
                        <Link to="/admin/cbt/$testId/leaderboard" params={{ testId: t.id }}>
                          <Button size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs" title="Analytics & Leaderboard">
                            <BarChart3 className="h-3.5 w-3.5 text-primary" /> Analytics
                          </Button>
                        </Link>
                        <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => openEdit(t)} title="Edit settings"><Pencil className="h-3.5 w-3.5" /></Button>
                        <Button
                          size="sm" variant="ghost" className="h-7 w-7 p-0"
                          onClick={() => { if (confirm(`Delete "${t.title}"? This removes all its questions & attempts.`)) deleteMutation.mutate(t.id); }}
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ClipboardList className="h-4 w-4" /> {editingId ? "Edit Test" : "Create CBT Test"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            {/* Quick Presets */}
            <div>
              <Label className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1 mb-1.5">
                <Sparkles className="h-3 w-3 text-primary" /> Quick Marking Presets
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {EXAM_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        marks_per_question: p.marks,
                        negative_marking: p.negOn,
                        negative_marks: p.negMarks,
                        duration_minutes: p.duration,
                      }))
                    }
                    className="rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] font-medium hover:border-primary/50 hover:bg-primary/10 transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-xs">Title *</Label>
              <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. UP Police Mock Test 1" />
            </div>
            <div>
              <Label className="text-xs">Target Exam Category *</Label>
              <Select value={form.exam_category} onValueChange={(v) => setForm((f) => ({ ...f, exam_category: v }))}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CBT_EXAM_CATEGORIES.map((ex) => (
                    <SelectItem key={ex} value={ex}>{ex}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Optional instructions shown before the test starts" rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs">Duration (minutes)</Label>
                <Input type="number" value={form.duration_minutes} onChange={(e) => setForm((f) => ({ ...f, duration_minutes: Number(e.target.value) }))} />
              </div>
              <div>
                <Label className="text-xs">Marks per question</Label>
                <Input type="number" value={form.marks_per_question} onChange={(e) => setForm((f) => ({ ...f, marks_per_question: Number(e.target.value) }))} />
              </div>
            </div>
            <div>
              <Label className="text-xs">Access</Label>
              <Select value={form.access_mode} onValueChange={(v) => setForm((f) => ({ ...f, access_mode: v as typeof f.access_mode }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free — any logged-in student</SelectItem>
                  <SelectItem value="paid">Paid — students with any active paid enrollment</SelectItem>
                  <SelectItem value="batch">Specific batch only</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {form.access_mode === "free" && "Visible to every logged-in student, free of cost."}
                {form.access_mode === "paid" && "Only students who have paid for at least one batch can take this."}
                {form.access_mode === "batch" && "Only students enrolled in the batch selected below can take this."}
              </p>
            </div>
            {form.access_mode === "batch" && (
              <div>
                <Label className="text-xs">Batch *</Label>
                <Select value={form.batch_id} onValueChange={(v) => setForm((f) => ({ ...f, batch_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select a batch" /></SelectTrigger>
                  <SelectContent>
                    {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label className="text-xs">Question limit (optional)</Label>
              <Input
                type="number" min={1} placeholder="Leave blank to use unlimited / all questions"
                value={form.question_limit}
                onChange={(e) => setForm((f) => ({ ...f, question_limit: e.target.value === "" ? "" : Number(e.target.value) }))}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Leave blank so students attempt all uploaded questions (supports unlimited questions).
              </p>
            </div>
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3 space-y-2">
              <Label className="text-xs font-semibold">Publish Section (Test Series vs Practice)</Label>
              <Select
                value={form.test_type}
                onValueChange={(v) => setForm((f) => ({ ...f, test_type: v as CbtTestType }))}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="test_series">Test Series — Official Mock Test (Result &amp; Rank after Submit)</SelectItem>
                  <SelectItem value="practice">Practice Set — Instant Green/Red Answer + Solution after every question</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Practice Sets appear in the student &quot;Practice&quot; tab with immediate answer &amp; solution feedback.
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <div className="flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                <Label className="text-xs font-semibold">Question Hint Feature (Pre-Test Setting)</Label>
              </div>
              <Select
                value={form.hint_policy}
                onValueChange={(v) => setForm((f) => ({ ...f, hint_policy: v as CbtHintPolicy }))}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="optional">Pre-Test Option — Let Student toggle Hints ON/OFF before starting</SelectItem>
                  <SelectItem value="always">Always ON — Show Hints button during test</SelectItem>
                  <SelectItem value="disabled">Strict Exam Mode — Hints hidden during test (shown after submit)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Step-by-step Solutions & Hints are always visible in the scorecard analysis after submitting.
              </p>
            </div>
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs font-semibold">Show Syllabus to Students</Label>
                  <p className="text-[11px] text-muted-foreground">
                    ON karne par students ko test card ke neeche syllabus dikhega.
                  </p>
                </div>
                <Switch
                  checked={form.show_syllabus}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, show_syllabus: v }))}
                />
              </div>
              {form.show_syllabus && (
                <div className="space-y-1">
                  <Label className="text-xs">Test Syllabus (Topics / Chapters)</Label>
                  <Textarea
                    rows={3}
                    placeholder="e.g., Maths: Percentage, Profit & Loss | Reasoning: Coding-Decoding, Blood Relations..."
                    value={form.syllabus}
                    onChange={(e) => setForm((f) => ({ ...f, syllabus: e.target.value }))}
                  />
                </div>
              )}
              <div className="space-y-1 pt-1">
                <Label className="text-xs font-semibold">Upcoming Test Schedule (Optional)</Label>
                <Input
                  type="datetime-local"
                  value={form.scheduled_at ? form.scheduled_at.slice(0, 16) : ""}
                  onChange={(e) => setForm((f) => ({ ...f, scheduled_at: e.target.value }))}
                />
                <p className="text-[11px] text-muted-foreground">
                  Future date/time daalne par ye test &quot;Upcoming Test Series&quot; me dikhega aur time hone par unlock hoga.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-border/60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs">Negative marking</Label>
                  <p className="text-[11px] text-muted-foreground">Deduct marks for wrong answers.</p>
                </div>
                <Switch checked={form.negative_marking} onCheckedChange={(v) => setForm((f) => ({ ...f, negative_marking: v }))} />
              </div>
              {form.negative_marking && (
                <div className="mt-3">
                  <Label className="text-xs">Marks deducted per wrong answer</Label>
                  <Input
                    type="number" step="0.05" min={0}
                    value={form.negative_marks}
                    onChange={(e) => setForm((f) => ({ ...f, negative_marks: Number(e.target.value) }))}
                  />
                </div>
              )}
            </div>
            <div className="space-y-3 rounded-xl border border-border/60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs">Instant Result Declaration</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Turn OFF for Scholarship / All-India tests where students see &ldquo;Result Awaited&rdquo; until you click Publish Results.
                  </p>
                </div>
                <Switch
                  checked={form.results_published}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, results_published: v }))}
                />
              </div>
              {!form.results_published && (
                <div>
                  <Label className="text-xs">Result Declaration Note (optional)</Label>
                  <Input
                    value={form.result_declaration_note}
                    onChange={(e) => setForm((f) => ({ ...f, result_declaration_note: e.target.value }))}
                    placeholder="e.g. Scholarship Test Result will be declared on Sunday at 6:00 PM"
                    className="mt-1 text-xs"
                  />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border/60 p-3">
              <div>
                <Label className="text-xs">Published (Live for Students)</Label>
                <p className="text-[11px] text-muted-foreground">Students can take this test as soon as it is published.</p>
              </div>
              <Switch checked={form.is_published} onCheckedChange={(v) => setForm((f) => ({ ...f, is_published: v }))} />
            </div>
          </div>
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="outline" onClick={() => saveMutation.mutate(false)} disabled={!form.title || saveMutation.isPending} className="gap-2">
              {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Save
            </Button>
            {!editingId && (
              <Button onClick={() => saveMutation.mutate(true)} disabled={!form.title || saveMutation.isPending} className="gap-1.5">
                {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                Create & Add Questions
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
