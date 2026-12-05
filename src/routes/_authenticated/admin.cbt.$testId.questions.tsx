import { useState, useRef, useMemo, useEffect } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Plus, Trash2, Pencil, CheckCircle2, Loader2,
  Save, RotateCcw, ListChecks, ImageIcon, BarChart3, Keyboard,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminDeleteResource, adminSaveResource } from "@/lib/admin-resource.functions";
import { AiQuestionParser } from "@/components/admin/ai-question-parser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

function ImageUploader({ onUpload, minimal }: { onUpload: (url: string) => void; minimal?: boolean }) {
  const [uploading, setUploading] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      const ext = file.name.split(".").pop();
      const path = `${Date.now()}_${Math.random().toString(36).substring(2)}.${ext}`;

      const { error } = await supabase.storage.from("public").upload(path, file, { cacheControl: "3600", upsert: true });

      if (error) {
        const reader = new FileReader();
        reader.onload = (ev) => onUpload(ev.target?.result as string);
        reader.readAsDataURL(file);
      } else {
        const { data: { publicUrl } } = supabase.storage.from("public").getPublicUrl(path);
        onUpload(publicUrl);
      }
    } catch (err: any) {
      toast.error("Upload failed: " + err.message);
    } finally {
      setUploading(false);
      if (ref.current) ref.current.value = "";
    }
  };

  return (
    <>
      <input type="file" accept="image/*" className="hidden" ref={ref} onChange={handleUpload} />
      <button
        type="button"
        onClick={() => ref.current?.click()}
        disabled={uploading}
        className={cn(
          "flex items-center justify-center transition-colors text-muted-foreground hover:text-primary",
          minimal ? "h-7 w-7 rounded hover:bg-slate-100" : "text-[10px] font-semibold gap-1 rounded bg-slate-100 px-2 py-1 hover:bg-slate-200",
        )}
        title="Upload Image"
      >
        {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImageIcon className={minimal ? "h-3.5 w-3.5" : "h-3 w-3"} />}
        {!minimal && "Image"}
      </button>
    </>
  );
}

type QuestionRow = {
  id: string; test_id: string; question_text: string;
  option_a: string; option_b: string; option_c: string; option_d: string;
  correct_option: "a" | "b" | "c" | "d"; topic: string | null;
  marks: number; sort_order: number;
};

type DraftQuestion = Omit<QuestionRow, "id" | "test_id" | "sort_order">;

const emptyDraft = (defaultMarks = 1, keepTopic = ""): DraftQuestion => ({
  question_text: "", option_a: "", option_b: "", option_c: "", option_d: "",
  correct_option: "a", topic: keepTopic, marks: defaultMarks,
});

const DEFAULT_TOPICS = ["Maths", "Reasoning", "GK / GS", "Hindi", "English", "Science"];

export const Route = createFileRoute("/_authenticated/admin/cbt/$testId/questions")({
  component: QuestionsAdmin,
});

function QuestionsAdmin() {
  const { testId } = useParams({ from: "/_authenticated/admin/cbt/$testId/questions" });
  const qc = useQueryClient();
  const [draft, setDraft] = useState<DraftQuestion>(() => emptyDraft(1, ""));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingNext, setSavingNext] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const qInputRef = useRef<HTMLTextAreaElement>(null);

  const { data: test } = useQuery({
    queryKey: ["admin", "cbt_test_meta", testId],
    queryFn: async () => {
      const { data } = await supabase
        .from("cbt_tests")
        .select("title,marks_per_question,is_published")
        .eq("id", testId)
        .maybeSingle();
      return data;
    },
  });

  useEffect(() => {
    if (test?.marks_per_question && !editingId && !draft.question_text) {
      setDraft((d) => ({ ...d, marks: Number(test.marks_per_question) || 1 }));
    }
  }, [test?.marks_per_question, editingId]);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ["admin", "cbt_questions", testId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cbt_questions").select("*")
        .eq("test_id", testId).order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as QuestionRow[];
    },
  });

  const topicChips = useMemo(() => {
    const existing = questions.map((q) => q.topic?.trim()).filter(Boolean) as string[];
    return Array.from(new Set([...existing, ...DEFAULT_TOPICS])).slice(0, 10);
  }, [questions]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["admin", "cbt_questions", testId] });
    qc.invalidateQueries({ queryKey: ["admin", "cbt_question_counts"] });
  };

  const togglePublishMutation = useMutation({
    mutationFn: async (next: boolean) => {
      try {
        await adminSaveResource({
          data: { table: "cbt_tests", data: { is_published: next }, id: testId, rowKey: "id" },
        });
      } catch (srvErr: any) {
        const { error } = await supabase.from("cbt_tests").update({ is_published: next }).eq("id", testId);
        if (error) throw new Error(error.message || srvErr?.message);
      }
    },
    onSuccess: (_, next) => {
      toast.success(next ? "Test is now LIVE for students!" : "Test switched to Draft");
      qc.invalidateQueries({ queryKey: ["admin", "cbt_test_meta", testId] });
      qc.invalidateQueries({ queryKey: ["admin", "cbt_tests"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveMutation = useMutation({
    mutationFn: async (andNext: boolean) => {
      setSavingNext(andNext);
      if (!draft.question_text.trim()) throw new Error("Question text is required");
      if (!draft.option_a.trim() || !draft.option_b.trim() || !draft.option_c.trim() || !draft.option_d.trim()) {
        throw new Error("All 4 options are required");
      }

      const payload = {
        ...draft,
        question_text: draft.question_text.trim(),
        option_a: draft.option_a.trim(),
        option_b: draft.option_b.trim(),
        option_c: draft.option_c.trim(),
        option_d: draft.option_d.trim(),
        test_id: testId,
        marks: Number(draft.marks) || (test?.marks_per_question ?? 1),
        topic: draft.topic?.trim() || null,
        sort_order: editingId
          ? (questions.find((q) => q.id === editingId)?.sort_order ?? questions.length)
          : questions.length,
      };

      try {
        await adminSaveResource({
          data: { table: "cbt_questions", data: payload, id: editingId || undefined, rowKey: "id" },
        });
      } catch (srvErr: any) {
        if (editingId) {
          const { error } = await supabase.from("cbt_questions").update(payload).eq("id", editingId);
          if (error) throw new Error(error.message || srvErr?.message);
        } else {
          const { error } = await supabase.from("cbt_questions").insert(payload);
          if (error) throw new Error(error.message || srvErr?.message);
        }
      }
    },
    onSuccess: (_, andNext) => {
      invalidate();
      const stickyTopic = andNext ? (draft.topic ?? "") : "";
      if (editingId) {
        toast.success("Question updated!");
        setEditingId(null);
      } else {
        toast.success(`Q${questions.length + 1} saved!`);
      }
      setDraft(emptyDraft(Number(test?.marks_per_question ?? 1), stickyTopic));
      if (!andNext) {
        topRef.current?.scrollIntoView({ behavior: "smooth" });
      } else {
        setTimeout(() => qInputRef.current?.focus(), 40);
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      try {
        await adminDeleteResource({ data: { table: "cbt_questions", id, rowKey: "id" } });
      } catch (srvErr: any) {
        const { error } = await supabase.from("cbt_questions").delete().eq("id", id);
        if (error) throw new Error(error.message || srvErr?.message);
      }
    },
    onSuccess: () => { toast.success("Deleted"); invalidate(); },
    onError: (e: Error) => toast.error(e.message),
  });

  function startEdit(q: QuestionRow) {
    setEditingId(q.id);
    setDraft({
      question_text: q.question_text, option_a: q.option_a, option_b: q.option_b,
      option_c: q.option_c, option_d: q.option_d, correct_option: q.correct_option,
      topic: q.topic ?? "", marks: q.marks,
    });
    topRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft(emptyDraft(Number(test?.marks_per_question ?? 1), ""));
  }

  function handleFormKeyDown(e: React.KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !saveMutation.isPending) {
      e.preventDefault();
      saveMutation.mutate(!editingId);
    }
  }

  const OPT_COLORS: Record<string, string> = {
    a: "border-blue-400 bg-blue-50 text-blue-700",
    b: "border-emerald-400 bg-emerald-50 text-emerald-700",
    c: "border-amber-400 bg-amber-50 text-amber-700",
    d: "border-red-400 bg-red-50 text-red-700",
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8" ref={topRef}>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/80 px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/admin/cbt" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="h-3.5 w-3.5" /> All Tests
          </Link>
          <span className="text-muted-foreground">/</span>
          <h1 className="font-bold text-foreground truncate max-w-xs">{test?.title ?? "…"}</h1>
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
            {questions.length} Q
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {test && (
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-muted/40 px-3 py-1">
              <Switch
                checked={!!test.is_published}
                onCheckedChange={(v) => togglePublishMutation.mutate(v)}
                aria-label="Publish test"
              />
              <span className={`text-xs font-semibold ${test.is_published ? "text-emerald-600" : "text-muted-foreground"}`}>
                {test.is_published ? "Live" : "Draft"}
              </span>
            </div>
          )}
          <Link to="/admin/cbt/$testId/leaderboard" params={{ testId }}>
            <Button variant="outline" size="sm" className="gap-1.5">
              <BarChart3 className="h-3.5 w-3.5 text-primary" /> Analytics
            </Button>
          </Link>
          <AiQuestionParser
            testId={testId}
            testTitle={test?.title}
            defaultTestMarks={Number(test?.marks_per_question ?? 1)}
            onSuccess={() => { invalidate(); window.scrollTo(0, 0); }}
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
        {/* ── LEFT: Question Bank List ── */}
        <div className="order-2 lg:order-1">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : questions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border py-16 text-center bg-card/40">
              <ListChecks className="h-10 w-10 text-muted-foreground/40 mb-3" />
              <p className="text-sm font-semibold text-foreground">No questions added yet</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                Use the Quick Editor on the right to type one-by-one, or click <strong>Bulk Upload / AI</strong> above to paste 50+ MCQs at once!
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {questions.map((q, i) => (
                <div
                  key={q.id}
                  className={cn(
                    "group rounded-2xl border bg-card p-4 transition-all hover:shadow-sm",
                    editingId === q.id ? "border-primary ring-2 ring-primary/20" : "border-border/70",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-foreground leading-snug line-clamp-2">
                          {q.question_text}
                        </p>
                        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5">
                          {(["a", "b", "c", "d"] as const).map((opt) => (
                            <span
                              key={opt}
                              className={cn(
                                "text-[11px] leading-relaxed",
                                q.correct_option === opt ? "font-bold text-emerald-600" : "text-muted-foreground",
                              )}
                            >
                              {opt.toUpperCase()}) {q[`option_${opt}`]}
                              {q.correct_option === opt && " ✓"}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          {q.topic && (
                            <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {q.topic}
                            </span>
                          )}
                          <span className="text-[10px] font-medium text-muted-foreground">+{q.marks}m</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => startEdit(q)}
                        className="rounded-lg p-1.5 hover:bg-muted transition-colors"
                        title="Edit question"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      </button>
                      <button
                        onClick={() => { if (confirm("Delete this question?")) deleteMutation.mutate(q.id); }}
                        className="rounded-lg p-1.5 hover:bg-red-500/10 transition-colors"
                        title="Delete question"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── RIGHT: Add / Edit Form (MathonGo style) ── */}
        <div className="order-1 lg:order-2 lg:sticky lg:top-4 self-start" onKeyDown={handleFormKeyDown}>
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-bold text-foreground">
                {editingId ? "✏️ Edit Question" : `➕ Quick Add Question #${questions.length + 1}`}
              </h2>
              {editingId && (
                <button onClick={cancelEdit} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
                  <RotateCcw className="h-3 w-3" /> Cancel
                </button>
              )}
            </div>

            {/* Question Text */}
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Question *
                </label>
                <ImageUploader onUpload={(url) => setDraft((d) => ({ ...d, question_text: d.question_text + (d.question_text ? "\n" : "") + `![image](${url})` }))} />
              </div>
              <Textarea
                ref={qInputRef}
                value={draft.question_text}
                onChange={(e) => setDraft((d) => ({ ...d, question_text: e.target.value }))}
                placeholder="Type question here or upload an image..."
                className="min-h-[82px] text-sm resize-none rounded-xl"
                autoFocus
              />
            </div>

            {/* Options — click circle to mark correct */}
            <div className="mb-3 space-y-2">
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Options — <span className="text-emerald-600 normal-case font-medium">Tap A/B/C/D circle for correct answer ✓</span>
              </label>
              {(["a", "b", "c", "d"] as const).map((opt) => (
                <div key={opt} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, correct_option: opt }))}
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-all",
                      draft.correct_option === opt
                        ? OPT_COLORS[opt] + " scale-110 shadow-sm"
                        : "border-border text-muted-foreground hover:border-primary/50",
                    )}
                    title={`Mark ${opt.toUpperCase()} as correct`}
                  >
                    {draft.correct_option === opt ? <CheckCircle2 className="h-4 w-4" /> : opt.toUpperCase()}
                  </button>
                  <div className="relative flex-1">
                    <Input
                      value={draft[`option_${opt}`]}
                      onChange={(e) => setDraft((d) => ({ ...d, [`option_${opt}`]: e.target.value }))}
                      placeholder={`Option ${opt.toUpperCase()}`}
                      className={cn(
                        "h-9 text-sm rounded-xl transition-all pr-8",
                        draft.correct_option === opt && "border-emerald-500/60 bg-emerald-500/10 font-medium",
                      )}
                    />
                    <div className="absolute right-1 top-1">
                      <ImageUploader onUpload={(url) => setDraft((d) => ({ ...d, [`option_${opt}`]: url }))} minimal />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Topic + Marks + Quick Topic Chips */}
            <div className="mb-4 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground uppercase tracking-wide">Topic</label>
                  <Input
                    value={draft.topic ?? ""}
                    onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
                    placeholder="GK, Maths, Reasoning..."
                    className="h-8 text-xs rounded-xl"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted-foreground uppercase tracking-wide">Marks</label>
                  <Input
                    type="number" min={0.5} step={0.5}
                    value={draft.marks}
                    onChange={(e) => setDraft((d) => ({ ...d, marks: Number(e.target.value) }))}
                    className="h-8 text-xs rounded-xl"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {topicChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, topic: chip }))}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors",
                      draft.topic === chip
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border/70 bg-muted/40 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex gap-2">
              {editingId ? (
                <Button
                  onClick={() => saveMutation.mutate(false)}
                  disabled={saveMutation.isPending}
                  className="flex-1 gap-2 rounded-xl"
                >
                  {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Update Question
                </Button>
              ) : (
                <>
                  <Button
                    onClick={() => saveMutation.mutate(true)}
                    disabled={saveMutation.isPending}
                    className="flex-1 gap-1.5 rounded-xl"
                    variant="default"
                  >
                    {saveMutation.isPending && savingNext ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Save & Add Next
                  </Button>
                  <Button
                    onClick={() => saveMutation.mutate(false)}
                    disabled={saveMutation.isPending}
                    variant="outline"
                    className="rounded-xl px-3"
                    title="Save & scroll to list"
                  >
                    {saveMutation.isPending && !savingNext ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </Button>
                </>
              )}
            </div>

            {questions.length > 0 && (
              <div className="mt-4 flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2">
                <span className="text-xs text-muted-foreground">Total saved questions</span>
                <span className="text-sm font-bold text-primary">{questions.length}</span>
              </div>
            )}
          </div>

          <p className="mt-2 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
            <Keyboard className="h-3 w-3" /> Press Ctrl+Enter to save & jump to next question (topic stays selected)
          </p>
        </div>
      </div>
    </div>
  );
}