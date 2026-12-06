import { useEffect, useState } from "react";
import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, ListChecks, Trophy, Users, FolderPlus, Percent, Trash2, Save, Video, FileText, Radio, ExternalLink, Sparkles, BookOpen, Upload, BellRing, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { BatchFolderManager, getStoredPremadeFolders } from "@/components/admin/batch-folder-manager";
import { adminSaveResource, adminDeleteResource } from "@/lib/admin-resource.functions";
import { normalizeVideoUrl } from "@/components/video-player";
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
  const [composerOpen, setComposerOpen] = useState(false);
  const [cMode, setCMode] = useState<"recorded" | "live_now" | "simulive">("recorded");
  const [cSubject, setCSubject] = useState("");
  const [cChapter, setCChapter] = useState("");
  const [cTitle, setCTitle] = useState("");
  const [cVideoUrl, setCVideoUrl] = useState("");
  const [cNotesUrl, setCNotesUrl] = useState("");
  const [cDppUrl, setCDppUrl] = useState("");
  const [cFaculty, setCFaculty] = useState("");
  const [cStartAt, setCStartAt] = useState("");
  const [cEndAt, setCEndAt] = useState("");
  const [cIsFree, setCIsFree] = useState(false);
  const [cNotify, setCNotify] = useState(true);
  const [uploadingPdfField, setUploadingPdfField] = useState<"notes" | "dpp" | null>(null);

  const handleInlinePdfUpload = async (file: File, target: "notes" | "dpp") => {
    setUploadingPdfField(target);
    try {
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `batch_pdfs/${batchId}/${Date.now()}_${cleanName}`;
      const buckets = ["study-materials", "public", "gallery"];
      let uploadedUrl = "";
      for (const b of buckets) {
        const { error } = await supabase.storage.from(b).upload(path, file, { cacheControl: "3600", upsert: true });
        if (!error) {
          const { data } = supabase.storage.from(b).getPublicUrl(path);
          if (data?.publicUrl) {
            uploadedUrl = data.publicUrl;
            break;
          }
        }
      }
      if (!uploadedUrl) throw new Error("Storage upload failed — paste PDF link manually.");
      if (target === "notes") setCNotesUrl(uploadedUrl);
      else setCDppUrl(uploadedUrl);
      toast.success(`${target === "notes" ? "Notes" : "DPP"} PDF uploaded!`);
    } catch (e: any) {
      toast.error(e?.message || "PDF upload failed");
    } finally {
      setUploadingPdfField(null);
    }
  };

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

  const { data: classroom = { lectures: [], liveClasses: [], materials: [] } } = useQuery({
    queryKey: ["admin", "batch-classroom", batchId],
    queryFn: async () => {
      const [lecs, live, mats] = await Promise.all([
        supabase.from("lectures").select("*").eq("batch_id", batchId).order("lecture_number", { ascending: true }),
        supabase.from("live_classes").select("*").eq("batch_id", batchId).order("scheduled_at", { ascending: false }),
        supabase.from("study_materials").select("*").eq("batch_id", batchId).order("created_at", { ascending: false }),
      ]);
      return {
        lectures: lecs.data ?? [],
        liveClasses: live.data ?? [],
        materials: mats.data ?? [],
      };
    },
  });

  const saveBundledClassMut = useMutation({
    mutationFn: async () => {
      if (!cTitle.trim()) throw new Error("Class title is required.");
      const subj = cSubject.trim() || "General";
      const chap = cChapter.trim() || "Overview";
      const cleanUrl = cVideoUrl.trim() ? normalizeVideoUrl(cVideoUrl.trim()) : "";

      if (cMode === "recorded") {
        if (!cleanUrl) throw new Error("Please enter a YouTube or Bunny.net video URL.");
        await adminSaveResource({
          data: {
            table: "lectures",
            data: {
              batch_id: batchId,
              title: cTitle.trim(),
              subject: subj,
              chapter: chap,
              video_url: cleanUrl,
              is_published: true,
              lecture_number: (classroom.lectures?.length ?? 0) + 1,
            },
          },
        });
      } else {
        const now = new Date();
        const startIso = cStartAt ? new Date(cStartAt).toISOString() : now.toISOString();
        const endIso = cEndAt
          ? new Date(cEndAt).toISOString()
          : new Date(new Date(startIso).getTime() + 60 * 60000).toISOString();
        const dur = Math.max(15, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000));
        await adminSaveResource({
          data: {
            table: "live_classes",
            data: {
              batch_id: batchId,
              title: cTitle.trim(),
              subject: subj,
              chapter: chap,
              youtube_url: cleanUrl || null,
              scheduled_at: startIso,
              duration_minutes: dur,
              is_live: cMode === "live_now",
              auto_start: true,
              auto_end: true,
              faculty: cFaculty.trim() || null,
            },
          },
        });
      }

      if (cNotesUrl.trim()) {
        await adminSaveResource({
          data: {
            table: "study_materials",
            data: {
              batch_id: batchId,
              title: `${cTitle.trim()} — Class Notes`,
              subject: subj,
              chapter: chap,
              file_url: cNotesUrl.trim(),
              material_type: "notes",
              is_free: cIsFree,
            },
          },
        });
      }

      if (cDppUrl.trim()) {
        await adminSaveResource({
          data: {
            table: "study_materials",
            data: {
              batch_id: batchId,
              title: `${cTitle.trim()} — DPP`,
              subject: subj,
              chapter: chap,
              file_url: cDppUrl.trim(),
              material_type: "dpp",
              is_free: cIsFree,
            },
          },
        });
      }

      if (cNotify) {
        await adminSaveResource({
          data: {
            table: "notifications",
            data: {
              title: `New Class: ${cTitle.trim()}`,
              body: `${batch?.title || "Batch"} • ${subj} (${chap}) is now available in your classroom.`,
              category: "batch_update",
            },
          },
        });
      }
    },
    onSuccess: () => {
      toast.success("Class & attachments published to Batch Classroom!");
      setComposerOpen(false);
      setCTitle("");
      setCVideoUrl("");
      setCNotesUrl("");
      setCDppUrl("");
      qc.invalidateQueries({ queryKey: ["admin", "batch-classroom", batchId] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to publish class"),
  });

  const promoteLiveToVodMut = useMutation({
    mutationFn: async (lc: any) => {
      if (!lc.youtube_url) throw new Error("No video URL found on this live class.");
      await adminSaveResource({
        data: {
          table: "lectures",
          data: {
            batch_id: batchId,
            title: lc.title,
            subject: lc.subject || "General",
            chapter: lc.chapter || "Live Recordings",
            video_url: lc.youtube_url,
            is_published: true,
            lecture_number: (classroom.lectures?.length ?? 0) + 1,
          },
        },
      });
    },
    onSuccess: () => {
      toast.success("Promoted to Recorded Lectures!");
      qc.invalidateQueries({ queryKey: ["admin", "batch-classroom", batchId] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to promote"),
  });

  const deleteClassroomItemMut = useMutation({
    mutationFn: async ({ table, id }: { table: "lectures" | "live_classes" | "study_materials"; id: string }) => {
      await adminDeleteResource({ data: { table, id } });
    },
    onSuccess: () => {
      toast.success("Item deleted");
      qc.invalidateQueries({ queryKey: ["admin", "batch-classroom", batchId] });
    },
    onError: (e: any) => toast.error(e?.message || "Delete failed"),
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
        <div className="flex flex-wrap items-center gap-2">
          {batch?.slug && (
            <Link to="/my-batch/$slug" params={{ slug: batch.slug }}>
              <Button variant="outline" className="gap-1.5 font-semibold">
                <ExternalLink className="h-4 w-4" /> Student Preview
              </Button>
            </Link>
          )}
          <Button
            variant="outline"
            onClick={() => setFoldersOpen(true)}
            className="gap-2 font-semibold"
          >
            <FolderPlus className="h-4 w-4" /> Folders
          </Button>
          <Button
            onClick={() => setComposerOpen(true)}
            className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm"
          >
            <Plus className="h-4 w-4" /> Add Class (Video + Notes + DPP)
          </Button>
        </div>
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

      {/* PW / CAREERWILL STYLE 1-STOP CLASSROOM CONTENT TREE */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-indigo-600" />
              Classroom Content Hub (PW / Careerwill CMS)
            </h2>
            <p className="text-xs text-slate-500">
              {classroom.lectures.length} Recorded • {classroom.liveClasses.length} Live/Simulive • {classroom.materials.length} Notes &amp; DPPs
            </p>
          </div>
          <Button size="sm" onClick={() => setComposerOpen(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5">
            <Sparkles className="h-3.5 w-3.5" /> Bundled Upload
          </Button>
        </div>

        {classroom.lectures.length === 0 && classroom.liveClasses.length === 0 && classroom.materials.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
            No classes uploaded yet. Click <strong>Add Class (Video + Notes + DPP)</strong> above to upload in 1 click.
          </div>
        ) : (
          <div className="space-y-3">
            {classroom.liveClasses.map((lc: any) => (
              <div key={`lc-${lc.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-red-200/80 bg-red-50/40 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Radio className="h-4 w-4 text-red-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{lc.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {[lc.subject, lc.chapter, lc.is_live ? "LIVE NOW" : "Scheduled/Simulive"].filter(Boolean).join(" • ")}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {lc.youtube_url && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={promoteLiveToVodMut.isPending}
                      onClick={() => promoteLiveToVodMut.mutate(lc)}
                      className="h-7 text-[11px] gap-1 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                      title="Save this Live Class into Recorded Lectures"
                    >
                      <ArrowUpRight className="h-3 w-3" /> Save as Recorded
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => deleteClassroomItemMut.mutate({ table: "live_classes", id: lc.id })}
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" />
                  </Button>
                </div>
              </div>
            ))}
            {classroom.lectures.map((lec: any) => (
              <div key={`lec-${lec.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Video className="h-4 w-4 text-indigo-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{lec.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {[lec.subject, lec.chapter, "Recorded"].filter(Boolean).join(" • ")}
                    </div>
                  </div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => deleteClassroomItemMut.mutate({ table: "lectures", id: lec.id })}
                >
                  <Trash2 className="h-4 w-4 text-rose-500" />
                </Button>
              </div>
            ))}
            {classroom.materials.map((mat: any) => (
              <div key={`mat-${mat.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/30 px-4 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="h-4 w-4 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{mat.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {[mat.subject, mat.chapter, (mat.material_type || "PDF").toUpperCase()].filter(Boolean).join(" • ")}
                    </div>
                  </div>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => deleteClassroomItemMut.mutate({ table: "study_materials", id: mat.id })}
                >
                  <Trash2 className="h-4 w-4 text-rose-500" />
                </Button>
              </div>
            ))}
          </div>
        )}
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

      {/* PW / CAREERWILL 1-CLICK BUNDLED CLASS COMPOSER */}
      <Dialog open={composerOpen} onOpenChange={setComposerOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Add Bundled Class (Video + Notes + DPP)
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "recorded", label: "Recorded Lecture" },
                { id: "live_now", label: "🔴 Live Now" },
                { id: "simulive", label: "🎬 Recorded as Live" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCMode(m.id as any)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                    cMode === m.id
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Subject</Label>
                <Input
                  placeholder="e.g., Physics / Maths / GK"
                  value={cSubject}
                  onChange={(e) => setCSubject(e.target.value)}
                  list="batch-premade-subjects"
                />
                <datalist id="batch-premade-subjects">
                  {Object.keys(getStoredPremadeFolders()[batchId] ?? {}).map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Chapter</Label>
                <Input
                  placeholder="e.g., Percentage / Kinematics"
                  value={cChapter}
                  onChange={(e) => setCChapter(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Class Title *</Label>
              <Input
                placeholder="e.g., Lecture 01 - Electrostatics Basics"
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Video / Embed URL (YouTube, Bunny.net / .m3u8)</Label>
              <Input
                placeholder="https://player.mediadelivery.net/play/... or YouTube URL"
                value={cVideoUrl}
                onChange={(e) => setCVideoUrl(e.target.value)}
              />
            </div>

            {cMode !== "recorded" && (
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Faculty Name</Label>
                  <Input placeholder="e.g., Ravindra Sir" value={cFaculty} onChange={(e) => setCFaculty(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Start Time</Label>
                  <Input type="datetime-local" value={cStartAt} onChange={(e) => setCStartAt(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">End Time</Label>
                  <Input type="datetime-local" value={cEndAt} onChange={(e) => setCEndAt(e.target.value)} />
                </div>
              </div>
            )}

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3">
              <div className="text-xs font-extrabold text-emerald-800">
                Inline Attachments (Optional — attached to same Subject &amp; Chapter)
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Class Notes PDF URL (or upload directly)</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="https://... (Google Drive or PDF link)"
                    value={cNotesUrl}
                    onChange={(e) => setCNotesUrl(e.target.value)}
                  />
                  <label className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingPdfField === "notes" ? "..." : "PDF"}
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleInlinePdfUpload(f, "notes");
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">DPP PDF URL (or upload directly)</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder="https://... (Daily Practice Problem PDF)"
                    value={cDppUrl}
                    onChange={(e) => setCDppUrl(e.target.value)}
                  />
                  <label className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingPdfField === "dpp" ? "..." : "PDF"}
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleInlinePdfUpload(f, "dpp");
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-medium text-slate-700">Free Demo Unlock (for unpaid students)</span>
                <Switch checked={cIsFree} onCheckedChange={setCIsFree} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                  <BellRing className="h-3.5 w-3.5 text-indigo-600" /> Save &amp; Notify Students
                </span>
                <Switch checked={cNotify} onCheckedChange={setCNotify} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setComposerOpen(false)}>Cancel</Button>
            <Button
              disabled={saveBundledClassMut.isPending}
              onClick={() => saveBundledClassMut.mutate()}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
            >
              {saveBundledClassMut.isPending ? "Publishing..." : "Publish Class & Notes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
