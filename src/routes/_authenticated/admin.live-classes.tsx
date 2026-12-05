import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CalendarDays, Clock3, FolderOpen, Hash, Loader2, MessageSquare, Pencil, Plus, Radio, Save, TimerReset, Trash2, User, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { VideoUrlField } from "@/components/admin/resource-manager";
import { normalizeVideoUrl } from "@/components/video-player";
import { adminSaveResource, adminDeleteResource } from "@/lib/admin-resource.functions";
import { cn, getStorageUrl } from "@/lib/utils";

type LiveClass = {
  id: string; title: string; batch_id: string | null; description: string | null; scheduled_at: string;
  end_at: string | null; duration_minutes: number | null; is_live: boolean; auto_start: boolean;
  auto_end: boolean; recorded_lecture_id: string | null; thumbnail_url: string | null; youtube_url: string | null;
  zoom_url: string | null; meet_url: string | null;
  subject: string | null; chapter: string | null; lecture_number: number | null;
  faculty: string | null;
};
type Batch = { id: string; title: string };
type Form = Omit<LiveClass, "id" | "scheduled_at" | "end_at" | "duration_minutes" | "recorded_lecture_id"> & {
  date: string; startTime: string; endTime: string;
  subject: string; chapter: string; lecture_number: string; faculty: string;
};

const emptyForm = (batchId: string | null = null): Form => ({
  title: "", batch_id: batchId, description: "", date: new Date().toISOString().slice(0, 10),
  startTime: "16:00", endTime: "17:00",
  is_live: false, auto_start: true, auto_end: true,
  thumbnail_url: "", youtube_url: "", zoom_url: "", meet_url: "",
  subject: "", chapter: "", lecture_number: "", faculty: "",
});

async function saveLiveClassRecord(payload: Record<string, unknown>, id?: string | null) {
  try {
    await adminSaveResource({
      data: {
        table: "live_classes",
        data: payload,
        id: id || null,
        rowKey: "id",
      },
    });
    return;
  } catch (srvErr: any) {
    console.warn("[LiveClassesAdmin] server save failed, trying client fallback:", srvErr?.message || srvErr);
    const client = supabase as unknown as { from: (t: string) => any };
    const cleanData: Record<string, unknown> = { ...payload };
    for (let attempt = 0; attempt < 5; attempt++) {
      const res = id
        ? await client.from("live_classes").update(cleanData).eq("id", id)
        : await client.from("live_classes").insert(cleanData);
      if (!res.error) return;
      const msg = res.error.message || "";
      const missingMatch =
        msg.match(/Could not find the '([^']+)' column/i) ||
        msg.match(/column "([^"]+)" of relation "[^"]+" does not exist/i);
      if (missingMatch?.[1] && missingMatch[1] in cleanData) {
        delete cleanData[missingMatch[1]];
        continue;
      }
      throw new Error(res.error.message || srvErr?.message);
    }
    throw new Error(srvErr?.message || "Failed to save live class");
  }
}

async function deleteLiveClassRecord(id: string) {
  await supabase.from("live_chat_messages").delete().eq("live_class_id", id);
  try {
    await adminDeleteResource({ data: { table: "live_classes", id, rowKey: "id" } });
    return;
  } catch (srvErr: any) {
    const { error } = await (supabase as any).from("live_classes").delete().eq("id", id);
    if (error) throw new Error(error.message || srvErr?.message);
  }
}

function toLocalParts(value: string) {
  const date = new Date(value);
  const formatted = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const part = (name: string) => formatted.find((p) => p.type === name)?.value ?? "";
  const hour = part("hour") === "24" ? "00" : part("hour");
  return { date: `${part("year")}-${part("month")}-${part("day")}`, time: `${hour}:${part("minute")}` };
}
function makeIndiaIso(date: string, time: string) { return `${date}T${time}:00+05:30`; }
function formatSchedule(value: string) { return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }

export const Route = createFileRoute("/_authenticated/admin/live-classes")({ component: LiveClassesAdmin });

function LiveClassesAdmin() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LiveClass | null>(null);
  const [form, setForm] = useState<Form>(() => emptyForm());
  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>("ALL");

  const { data: classes = [], isLoading } = useQuery({
    queryKey: ["admin", "live_classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("live_classes").select("*").order("scheduled_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as LiveClass[];
    },
  });
  const { data: batches = [] } = useQuery({
    queryKey: ["admin", "batch-options"],
    queryFn: async () => {
      const { data, error } = await supabase.from("batches").select("id,title").order("title");
      if (error) throw error;
      return (data ?? []) as Batch[];
    },
  });

  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b.title])), [batches]);
  const filteredClasses = useMemo(() => {
    if (selectedBatchFilter === "ALL") return classes;
    return classes.filter((c) => c.batch_id === selectedBatchFilter);
  }, [classes, selectedBatchFilter]);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.batch_id) throw new Error("Please select a Batch first before scheduling!");
      if (!form.title.trim()) throw new Error("Class title is required.");
      const scheduledAt = makeIndiaIso(form.date, form.startTime);
      const endAt = makeIndiaIso(form.date, form.endTime);
      const duration = Math.round((new Date(endAt).getTime() - new Date(scheduledAt).getTime()) / 60000);
      if (duration <= 0) throw new Error("End time must be after start time.");
      const lecNum = form.lecture_number.trim() ? parseInt(form.lecture_number, 10) : null;
      const cleanVideoUrl = form.youtube_url?.trim() ? normalizeVideoUrl(form.youtube_url.trim()) : null;

      const payload = {
        title: form.title.trim(), batch_id: form.batch_id, description: form.description || null,
        scheduled_at: scheduledAt, duration_minutes: duration, is_live: form.is_live,
        auto_start: form.auto_start, auto_end: form.auto_end,
        thumbnail_url: form.thumbnail_url || null, youtube_url: cleanVideoUrl,
        zoom_url: form.zoom_url || null, meet_url: form.meet_url || null,
        subject: form.subject.trim() || null, chapter: form.chapter.trim() || null,
        lecture_number: (lecNum !== null && !isNaN(lecNum)) ? lecNum : null,
        faculty: form.faculty.trim() || null,
      };
      await saveLiveClassRecord(payload, editing?.id ?? null);

      if (form.faculty.trim()) {
        try {
          const raw = localStorage.getItem("sarvodaya_custom_faculties");
          const arr: string[] = raw ? JSON.parse(raw) : [];
          const name = form.faculty.trim();
          if (!arr.some((n) => n.toLowerCase() === name.toLowerCase())) {
            arr.unshift(name);
            localStorage.setItem("sarvodaya_custom_faculties", JSON.stringify(arr.slice(0, 50)));
          }
        } catch {}
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "live_classes"] });
      qc.invalidateQueries({ queryKey: ["admin-live-faculty-options"] });
      setOpen(false);
      toast.success(editing ? "Class timing updated" : "Live class scheduled");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startLiveNow = useMutation({
    mutationFn: async (id: string) => {
      const nowIso = new Date().toISOString();
      await saveLiveClassRecord(
        {
          is_live: true,
          status: "live",
          scheduled_at: nowIso,
        },
        id
      );
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "live_classes"] });
      toast.success("🔴 Class is now LIVE! Students have been notified.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const endNow = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("end_live_class_now", { p_class_id: id });
      if (error) {
        // Fallback if RPC missing or schema drift: mark live class ended & archive via adminSaveResource
        const target = classes.find((c) => c.id === id);
        if (target && !target.recorded_lecture_id) {
          await adminSaveResource({
            data: {
              table: "lectures",
              data: {
                batch_id: target.batch_id,
                title: target.title,
                description: target.description,
                thumbnail_url: target.thumbnail_url,
                video_url: target.youtube_url ? normalizeVideoUrl(target.youtube_url) : null,
                duration_minutes: target.duration_minutes,
                is_published: true,
                subject: target.subject,
                chapter: target.chapter,
                lecture_number: target.lecture_number,
                faculty: target.faculty,
              },
            },
          });
        }
        await saveLiveClassRecord({ is_live: false, status: "ended" }, id);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "live_classes"] });
      qc.invalidateQueries({ queryKey: ["admin", "lectures"] });
      toast.success("Live class ended — recording archived to Lectures.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancelClass = useMutation({
    mutationFn: async (id: string) => {
      await deleteLiveClassRecord(id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "live_classes"] });
      toast.success("Live class cancelled and removed.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const extend = useMutation({
    mutationFn: async (row: LiveClass) => {
      const currentEnd = new Date(row.end_at ?? row.scheduled_at).getTime();
      const newDuration = Math.round((currentEnd + 15 * 60000 - new Date(row.scheduled_at).getTime()) / 60000);
      await saveLiveClassRecord({ duration_minutes: newDuration }, row.id);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin", "live_classes"] }); toast.success("15 minutes added."); },
    onError: (e: Error) => toast.error(e.message),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm(selectedBatchFilter !== "ALL" ? selectedBatchFilter : null));
    setOpen(true);
  };
  const openEdit = (row: LiveClass) => {
    const start = toLocalParts(row.scheduled_at);
    const end = toLocalParts(row.end_at ?? new Date(new Date(row.scheduled_at).getTime() + (row.duration_minutes ?? 60) * 60000).toISOString());
    setEditing(row);
    setForm({
      title: row.title, batch_id: row.batch_id, description: row.description ?? "",
      date: start.date, startTime: start.time,
      endTime: end.time, is_live: row.is_live,
      auto_start: row.auto_start, auto_end: row.auto_end,
      thumbnail_url: row.thumbnail_url ?? "", youtube_url: row.youtube_url ?? "",
      zoom_url: row.zoom_url ?? "", meet_url: row.meet_url ?? "",
      subject: row.subject ?? "", chapter: row.chapter ?? "",
      lecture_number: row.lecture_number != null ? String(row.lecture_number) : "",
      faculty: row.faculty ?? "",
    });
    setOpen(true);
  };
  const status = (row: LiveClass) => row.is_live ? "Live now" : row.recorded_lecture_id ? "Recorded" : "Scheduled";

  return (
    <Section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">Admin</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Live Classes</h1>
          <p className="mt-1 text-sm text-muted-foreground">Select a batch first, schedule live sessions, and test-play your YouTube link.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {batches.length > 0 && (
            <Select value={selectedBatchFilter} onValueChange={setSelectedBatchFilter}>
              <SelectTrigger className="w-[180px] sm:w-[220px] rounded-xl text-xs font-semibold">
                <SelectValue placeholder="All Batches" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Batches ({classes.length})</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button onClick={openCreate} className="gap-2"><Plus className="h-4 w-4" /> Schedule class</Button>
        </div>
      </div>

      <div className="glass-strong overflow-x-auto rounded-3xl p-4 sm:p-6">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="py-2 pr-4">Class</th>
              <th className="py-2 pr-4">Batch</th>
              <th className="py-2 pr-4">Subject / Chapter</th>
              <th className="py-2 pr-4">Start</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={6} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
            ) : filteredClasses.length === 0 ? (
              <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">No live classes scheduled yet.</td></tr>
            ) : filteredClasses.map((row) => (
              <tr key={row.id} className="border-b border-border/40 last:border-0">
                <td className="py-3 pr-4">
                  <div className="font-medium">{row.title}</div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    {row.lecture_number != null && <span>Lec #{row.lecture_number}</span>}
                    {row.faculty && <span>• {row.faculty}</span>}
                  </div>
                </td>
                <td className="py-3 pr-4">
                  {row.batch_id && batchMap.has(row.batch_id) ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800">
                      {batchMap.get(row.batch_id)}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground italic">No batch</span>
                  )}
                </td>
                <td className="py-3 pr-4 text-[12px] text-muted-foreground">
                  {row.subject && <div className="font-medium text-foreground">{row.subject}</div>}
                  {row.chapter && <div>{row.chapter}</div>}
                  {!row.subject && !row.chapter && <span className="italic opacity-50">No chapter info</span>}
                </td>
                <td className="py-3 pr-4 whitespace-nowrap text-[12px]">{formatSchedule(row.scheduled_at)}</td>
                <td className="py-3 pr-4">
                  <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                    row.is_live
                      ? "bg-red-500/15 text-red-600 dark:text-red-400"
                      : row.recorded_lecture_id
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-primary/10 text-primary"
                  }`}>
                    {row.is_live ? "🔴 " : ""}{status(row)}
                  </span>
                </td>
                <td className="py-3 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(row)} aria-label="Edit">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    {!row.recorded_lecture_id && !row.is_live && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (window.confirm(`Start "${row.title}" right now as a LIVE class? Students will be notified.`)) {
                            startLiveNow.mutate(row.id);
                          }
                        }}
                        disabled={startLiveNow.isPending}
                        title="Start Class Now (Go Live)"
                        className="gap-1 font-black text-red-600 hover:bg-red-500/10 border border-red-500/40 rounded-lg px-2.5 shadow-2xs"
                      >
                        <Radio className="h-3.5 w-3.5 text-red-600 animate-pulse" />
                        <span className="text-[11px]">Go Live</span>
                      </Button>
                    )}
                    {!row.recorded_lecture_id && row.is_live && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => { if (window.confirm(`End "${row.title}" and archive to recorded lectures?`)) endNow.mutate(row.id); }}
                        disabled={endNow.isPending}
                        title="End Live Class — archives to Lectures"
                        className="gap-1 font-semibold bg-red-500/10 text-red-600 hover:bg-red-500/20 rounded-lg px-2.5"
                      >
                        <Radio className="h-3.5 w-3.5" />
                        <span className="text-[11px]">End Live</span>
                      </Button>
                    )}
                    {row.is_live && (
                      <>
                        <Button size="sm" variant="ghost" onClick={() => extend.mutate(row)} disabled={extend.isPending} title="Add 15 minutes">
                          <TimerReset className="h-4 w-4 text-primary" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          asChild
                          title="Moderate Live Chat"
                          className="text-blue-600 hover:bg-blue-500/10 px-2"
                        >
                          <Link to="/admin/live-chat">
                            <MessageSquare className="h-4 w-4" />
                            <span className="ml-1 text-[11px] font-semibold hidden lg:inline">Chat</span>
                          </Link>
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm" variant="ghost"
                      onClick={() => { if (window.confirm(`Cancel "${row.title}"? No recording will be saved.`)) cancelClass.mutate(row.id); }}
                      disabled={cancelClass.isPending}
                      title="Cancel — delete without archiving"
                      className="text-orange-500 hover:bg-orange-500/10 hover:text-orange-600"
                    >
                      <XCircle className="h-4 w-4" />
                      <span className="ml-1 text-[11px] font-semibold hidden sm:inline">Cancel</span>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit live class schedule" : "Schedule new live class"}</DialogTitle>
            <DialogDescription>Timing is in Indian Standard Time (IST).</DialogDescription>
          </DialogHeader>
          <ClassForm form={form} setForm={setForm} batches={batches} isEditing={Boolean(editing)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || (!editing && !form.batch_id)} className="gap-2">
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {editing ? "Save changes" : "Schedule class"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}

function ClassForm({ form, setForm, batches, isEditing = false }: { form: Form; setForm: (value: Form) => void; batches: Batch[]; isEditing?: boolean }) {
  const duration = useMemo(() => {
    const start = new Date(makeIndiaIso(form.date, form.startTime));
    const end = new Date(makeIndiaIso(form.date, form.endTime));
    const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
    return minutes > 0 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : "Choose an end time after start";
  }, [form]);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm({ ...form, [key]: value });
  const timeInput = (key: "startTime" | "endTime") => <Input type="time" value={form[key]} onChange={(e) => set(key, e.target.value)} />;

  const { data: batchFolders } = useQuery({
    queryKey: ["admin-live-batch-folders", form.batch_id],
    enabled: Boolean(form.batch_id && form.batch_id !== "none"),
    queryFn: async () => {
      const [lecturesRes, materialsRes, liveRes] = await Promise.all([
        supabase.from("lectures").select("subject,chapter,lecture_number").eq("batch_id", form.batch_id as string),
        supabase.from("study_materials").select("subject,chapter").eq("batch_id", form.batch_id as string),
        supabase.from("live_classes").select("subject,chapter,lecture_number").eq("batch_id", form.batch_id as string),
      ]);
      const subjectsSet = new Set<string>();
      const subjectToChapters = new Map<string, Set<string>>();
      // Highest lecture_number seen so far for each "subject|||chapter" pair,
      // so we can suggest the next one instead of the admin having to check
      // every existing lecture manually.
      const maxLectureByFolder = new Map<string, number>();

      const addPair = (sub: string | null, ch: string | null) => {
        if (!sub?.trim()) return;
        const s = sub.trim();
        subjectsSet.add(s);
        if (!subjectToChapters.has(s)) subjectToChapters.set(s, new Set());
        if (ch?.trim()) subjectToChapters.get(s)!.add(ch.trim());
      };
      const trackLectureNumber = (sub: string | null, ch: string | null, num: number | null) => {
        if (!sub?.trim() || !ch?.trim() || num == null) return;
        const key = `${sub.trim()}|||${ch.trim()}`;
        maxLectureByFolder.set(key, Math.max(maxLectureByFolder.get(key) ?? 0, num));
      };

      (lecturesRes.data ?? []).forEach((l: any) => { addPair(l.subject, l.chapter); trackLectureNumber(l.subject, l.chapter, l.lecture_number); });
      (materialsRes.data ?? []).forEach((m: any) => addPair(m.subject, m.chapter));
      (liveRes.data ?? []).forEach((lc: any) => { addPair(lc.subject, lc.chapter); trackLectureNumber(lc.subject, lc.chapter, lc.lecture_number); });

      return {
        subjects: Array.from(subjectsSet).sort(),
        subjectToChapters: Object.fromEntries(
          Array.from(subjectToChapters.entries()).map(([k, v]) => [k, Array.from(v).sort()])
        ),
        nextLectureByFolder: Object.fromEntries(
          Array.from(maxLectureByFolder.entries()).map(([k, v]) => [k, v + 1])
        ) as Record<string, number>,
      };
    },
  });

  // Suggested next lecture # for whatever subject+chapter is currently
  // filled in — e.g. if "Algebra" already has Lec #1, this becomes 2.
  const suggestedLectureNumber = (() => {
    const sub = form.subject?.trim();
    const ch = form.chapter?.trim();
    if (!sub || !ch || !batchFolders) return null;
    return batchFolders.nextLectureByFolder?.[`${sub}|||${ch}`] ?? 1;
  })();

  const { data: facultyList = [] } = useQuery({
    queryKey: ["admin-live-faculty-options", form.batch_id],
    queryFn: async () => {
      const list: { name: string; photo_url: string | null; subject?: string | null }[] = [];
      const seenNames = new Set<string>();

      const addName = (name: string, photo_url: string | null = null, subject: string | null = null) => {
        const trimmed = name?.trim();
        if (!trimmed) return;
        const lower = trimmed.toLowerCase();
        if (seenNames.has(lower)) return;
        seenNames.add(lower);
        list.push({ name: trimmed, photo_url, subject });
      };

      // 1. Registered active faculty
      const { data: facs } = await supabase.from("faculty").select("name, photo_url, subject").eq("is_active", true).order("name");
      (facs ?? []).forEach((f) => addName(f.name, f.photo_url, f.subject));

      // 2. Batch faculty array
      if (form.batch_id && form.batch_id !== "none") {
        const { data: b } = await supabase.from("batches").select("faculty").eq("id", form.batch_id as string).maybeSingle();
        if (b?.faculty && Array.isArray(b.faculty)) {
          b.faculty.forEach((name: string) => addName(name));
        }
      }

      // 3. Previously entered live class faculty names
      try {
        const { data: pastLive } = await supabase.from("live_classes").select("faculty").not("faculty", "is", null).limit(100);
        (pastLive ?? []).forEach((row: any) => {
          if (row.faculty) addName(row.faculty);
        });
      } catch {}

      // 4. Previously entered lecture faculty names
      try {
        const { data: pastLec } = await supabase.from("lectures").select("faculty").not("faculty", "is", null).limit(100);
        (pastLec ?? []).forEach((row: any) => {
          if (row.faculty) addName(row.faculty);
        });
      } catch {}

      // 5. Custom faculty stored in localStorage
      try {
        const raw = localStorage.getItem("sarvodaya_custom_faculties");
        if (raw) {
          const arr: string[] = JSON.parse(raw);
          arr.forEach((n) => addName(n));
        }
      } catch {}

      return list;
    },
  });

  // Step 1 Gate: Ask admin to select a Batch FIRST before scheduling a live class
  if (!isEditing && !form.batch_id) {
    return (
      <div className="space-y-4 py-2">
        <div className="rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/70 p-5 dark:border-indigo-800 dark:bg-indigo-950/30">
          <div className="flex items-center gap-2 text-sm font-bold text-indigo-800 dark:text-indigo-200">
            <FolderOpen className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <span>Step 1: Select Batch First *</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Live class schedule karne se pehle batayein ki ye class kis Batch ke liye hai — folders aur teachers us batch ke hisab se load ho jayenge.
          </p>

          <div className="mt-4">
            <Label className="text-xs font-semibold">Target Batch *</Label>
            <Select value="" onValueChange={(v) => set("batch_id", v)}>
              <SelectTrigger className="mt-1 bg-background font-semibold">
                <SelectValue placeholder="Select a batch to continue…" />
              </SelectTrigger>
              <SelectContent>
                {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {batches.length > 0 && (
            <div className="mt-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-2">
                Quick Select Batch:
              </span>
              <div className="flex flex-wrap gap-2">
                {batches.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => set("batch_id", b.id)}
                    className="rounded-xl border border-indigo-200 bg-background px-3 py-2 text-xs font-bold text-foreground shadow-2xs transition hover:border-indigo-500 hover:bg-indigo-600 hover:text-white dark:border-indigo-800"
                  >
                    {b.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Label>Batch *</Label>
        <Select value={form.batch_id ?? ""} onValueChange={(v) => set("batch_id", v)}>
          <SelectTrigger><SelectValue placeholder="Select target batch *" /></SelectTrigger>
          <SelectContent>
            {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="sm:col-span-2">
        <Label>Class title *</Label>
        <Input value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Maths – Algebra" />
      </div>

      <div className="sm:col-span-2">
        <Label className="flex items-center gap-1.5">
          <User className="h-3.5 w-3.5 text-indigo-600" /> Faculty / Teacher Name
        </Label>
        <Input
          list="recommended-faculty-list"
          value={form.faculty}
          onChange={(e) => set("faculty", e.target.value)}
          placeholder="Select or type teacher name (e.g. Anurag Sir)"
        />
        <datalist id="recommended-faculty-list">
          {facultyList.map((fac) => (
            <option key={fac.name} value={fac.name}>
              {fac.subject ? `${fac.name} (${fac.subject})` : fac.name}
            </option>
          ))}
        </datalist>
        {facultyList.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 bg-indigo-50/70 p-2.5 rounded-xl border border-indigo-100 dark:bg-indigo-950/30 dark:border-indigo-900">
            <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-extrabold uppercase tracking-wider">
              Recommended Teachers:
            </span>
            {facultyList.map((fac) => (
              <button
                key={fac.name}
                type="button"
                onClick={() => set("faculty", fac.name)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition shadow-2xs",
                  form.faculty === fac.name
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "bg-background hover:bg-muted text-foreground border-border/60"
                )}
              >
                {fac.photo_url ? (
                  <img src={getStorageUrl(fac.photo_url) || fac.photo_url} alt="" className="w-4 h-4 rounded-full object-cover" />
                ) : (
                  <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[9px] font-bold">
                    {fac.name[0]}
                  </span>
                )}
                {fac.name} {fac.subject ? `(${fac.subject})` : ""}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="sm:col-span-2 rounded-2xl border border-border/60 bg-muted/30 p-4">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <BookOpen className="h-3.5 w-3.5" /> Target Chapter & Folder
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label>Subject</Label>
            <Input value={form.subject} onChange={(e) => set("subject", e.target.value)} placeholder="e.g. Mathematics" />
            {batchFolders?.subjects && batchFolders.subjects.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {batchFolders.subjects.map((sub: string) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => set("subject", sub)}
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[10px] font-medium border transition",
                      form.subject === sub ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted text-foreground border-border/60"
                    )}
                  >
                    📁 {sub}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <Label>Chapter</Label>
            <Input value={form.chapter} onChange={(e) => set("chapter", e.target.value)} placeholder="e.g. Algebra" />
            {batchFolders && (() => {
              const activeSub = form.subject?.trim();
              const list = activeSub && batchFolders.subjectToChapters?.[activeSub]
                ? batchFolders.subjectToChapters[activeSub]
                : Array.from(new Set(Object.values(batchFolders.subjectToChapters ?? {}).flat())).sort();
              if (!list || list.length === 0) return null;
              return (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {list.map((ch: string) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => set("chapter", ch)}
                      className={cn(
                        "px-1.5 py-0.5 rounded text-[10px] font-medium border transition",
                        form.chapter === ch ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted text-foreground border-border/60"
                      )}
                    >
                      📖 {ch}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>

          <div>
            <Label className="flex items-center gap-1"><Hash className="h-3 w-3" /> Lecture #</Label>
            <Input type="number" min={1} value={form.lecture_number} onChange={(e) => set("lecture_number", e.target.value)} placeholder="e.g. 12" />
            {suggestedLectureNumber != null && form.lecture_number !== String(suggestedLectureNumber) && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => set("lecture_number", String(suggestedLectureNumber))}
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium border transition bg-background hover:bg-muted text-foreground border-border/60"
                >
                  🔢 Suggested: Lec #{suggestedLectureNumber}
                </button>
              </div>
            )}
          </div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          When this live class ends, it will automatically land in this exact subject & chapter folder!
        </p>
      </div>

      <div>
        <Label className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> Class date</Label>
        <Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} />
      </div>
      <div>
        <Label className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> Start time</Label>
        {timeInput("startTime")}
      </div>
      <div>
        <Label className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> Fixed end time</Label>
        {timeInput("endTime")}
        <p className="mt-1 text-[11px] text-muted-foreground">Duration: {duration}</p>
      </div>
      <div className="flex items-center justify-between rounded-xl border p-3">
        <div><Label>Start automatically</Label><p className="text-[11px] text-muted-foreground">Go live at the start time</p></div>
        <Switch checked={form.auto_start} onCheckedChange={(v) => set("auto_start", v)} />
      </div>
      <div className="flex items-center justify-between rounded-xl border p-3">
        <div><Label>Archive automatically</Label><p className="text-[11px] text-muted-foreground">Move to recorded after end time</p></div>
        <Switch checked={form.auto_end} onCheckedChange={(v) => set("auto_end", v)} />
      </div>
      <div className="sm:col-span-2">
        <Label>Live video URL / YouTube Embed</Label>
        <VideoUrlField
          value={form.youtube_url ?? ""}
          isLive={true}
          placeholder="Paste YouTube Live URL, <iframe> embed code, or recording URL"
          onChange={(url) => set("youtube_url", url)}
        />
      </div>
      <div className="sm:col-span-2">
        <Label>Description</Label>
        <Textarea value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} rows={3} />
      </div>
    </div>
  );
}
