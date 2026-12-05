import { useEffect, useMemo, useState, useCallback, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
<<<<<<< HEAD
import { Plus, Pencil, Trash2, Search, Loader2, Save, X, FolderPlus, FolderOpen, FileText, Sparkles, Eye, Check, Video, Play, CheckCircle2, AlertTriangle } from "lucide-react";
=======
import { Plus, Pencil, Trash2, Search, Loader2, Save, X, FolderPlus, FolderOpen, FileText, Sparkles, Eye, Check, Clipboard } from "lucide-react";
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import Cropper, { type Area } from "react-easy-crop";
import { supabase } from "@/integrations/supabase/client";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { BatchFolderManager, getStoredPremadeFolders } from "@/components/admin/batch-folder-manager";
import { VideoPlayer, extractYouTubeId, getEmbedableSource, normalizeVideoUrl } from "@/components/video-player";
import { cn, getStorageUrl } from "@/lib/utils";
import { normalizePdfUrl, isGoogleDriveLink, toEmbeddableDocumentUrl } from "@/lib/document-utils";
import { adminSaveResource, adminDeleteResource } from "@/lib/admin-resource.functions";
import { VideoLinkInputWithPreview } from "@/components/admin/video-link-preview";

export type Field = {
  name: string;
  label: string;
  type: "text" | "textarea" | "number" | "boolean" | "date" | "array" | "select" | "url" | "video" | "batch" | "image" | "file" | "document";
  options?: { value: string; label: string }[];
  placeholder?: string;
  required?: boolean;
  helper?: string;
  bucket?: string;
  aspect?: number; // e.g. 3/4 for portrait faculty photos, 16/9 for covers
};


export type Column<T = Record<string, unknown>> = {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  className?: string;
};

type Props<T extends Record<string, unknown>> = {
  table: "batches" | "lectures" | "study_materials" | "current_affairs" | "notifications" | "live_classes" | "faculty" | "gallery" | "results" | "cbt_tests" | "cbt_questions";
  title: string;
  eyebrow?: string;
  description?: string;
  columns: Column<T>[];
  fields: Field[];
  defaults?: Record<string, unknown>;
  orderBy?: { column: string; ascending: boolean };
  searchKeys?: string[];
  presetFilter?: { column: string; value: unknown };
  rowKey?: string;
<<<<<<< HEAD
  requireBatchFirst?: boolean;
=======
  headerBanner?: ReactNode;
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
};

type FormState = Record<string, unknown>;

function coerceArrayField(value: unknown): string[] {
  if (Array.isArray(value)) return value as string[];
  if (typeof value === "string") {
    return value.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export function ResourceManager<T extends Record<string, unknown>>({
  table, title, eyebrow, description, columns, fields, defaults = {},
  orderBy = { column: "created_at", ascending: false }, searchKeys = ["title"],
<<<<<<< HEAD
  presetFilter, rowKey = "id", requireBatchFirst = false,
=======
  presetFilter, rowKey = "id", headerBanner,
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
}: Props<T>) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);
  const [form, setForm] = useState<FormState>({});
  const [folderManagerOpen, setFolderManagerOpen] = useState(false);

  const queryKey = ["admin", table, presetFilter?.value ?? "all"] as const;

  const { data: rows = [], isLoading } = useQuery({
    queryKey,
    queryFn: async () => {
      const client = supabase as unknown as {
        from: (t: string) => {
          select: (s: string) => {
            order: (c: string, o: { ascending: boolean }) => Promise<{ data: unknown; error: { message: string } | null }> & {
              eq: (c: string, v: unknown) => Promise<{ data: unknown; error: { message: string } | null }>;
            };
          };
        };
      };
      let q = client.from(table).select("*").order(orderBy.column, { ascending: orderBy.ascending });
      if (presetFilter) q = q.eq(presetFilter.column, presetFilter.value) as typeof q;
      const { data, error } = await q;
      if (error) {
        console.warn(`Query warning for ${table}:`, error.message);
        return [];
      }
      return (data ?? []) as unknown as T[];
    },
  });

  const [selectedBatchFilter, setSelectedBatchFilter] = useState<string>("ALL");
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>("ALL");

  const { data: batchOptions = [] } = useQuery({
    queryKey: ["admin", "batch-options"],
    queryFn: async () => {
      const { data } = await supabase.from("batches").select("id,title").order("title");
      return (data ?? []).map((b) => ({ value: b.id, label: b.title }));
    },
    enabled: fields.some((f) => f.type === "batch" || f.name === "batch_id"),
  });

  const batchMap = useMemo(() => {
    return new Map(batchOptions.map((b) => [b.value, b.label]));
  }, [batchOptions]);

  const hasBatchField = useMemo(
    () => fields.some((f) => f.type === "batch" || f.name === "batch_id"),
    [fields]
  );

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      const s = (r as Record<string, unknown>).subject;
      if (s && typeof s === "string" && s.trim()) {
        if (selectedBatchFilter === "ALL" || (r as Record<string, unknown>).batch_id === selectedBatchFilter) {
          set.add(s.trim());
        }
      }
    });
    return Array.from(set).sort();
  }, [rows, selectedBatchFilter]);

  const filtered = useMemo(() => {
    let list = rows;
    if (selectedBatchFilter !== "ALL") {
      list = list.filter((r) => (r as Record<string, unknown>).batch_id === selectedBatchFilter);
    }
    if (selectedSubjectFilter !== "ALL") {
      list = list.filter((r) => (r as Record<string, unknown>).subject === selectedSubjectFilter);
    }
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter((r) =>
      searchKeys.some((k) => String((r as Record<string, unknown>)[k] ?? "").toLowerCase().includes(term))
    );
  }, [rows, search, searchKeys, selectedBatchFilter, selectedSubjectFilter]);

  function openCreate() {
    setEditing(null);
    const initial: FormState = { ...defaults };
    if (presetFilter) initial[presetFilter.column] = presetFilter.value;
    if (selectedBatchFilter !== "ALL" && hasBatchField && !initial.batch_id) {
      initial.batch_id = selectedBatchFilter;
    }
    for (const f of fields) {
      if (!(f.name in initial)) {
        initial[f.name] =
          f.type === "boolean" ? false :
          f.type === "array" ? [] :
          f.type === "number" ? 0 : "";
      }
    }

    setForm(initial);
    setOpen(true);
  }

  function openEdit(row: T) {
    setEditing(row);
    const init: FormState = {};
    for (const f of fields) {
      const v = (row as Record<string, unknown>)[f.name];
      if (f.type === "array") init[f.name] = coerceArrayField(v).join(", ");
      else if (f.type === "date" && v) init[f.name] = String(v).slice(0, 10);
      else init[f.name] = v ?? (f.type === "boolean" ? false : "");
    }
    setForm(init);
    setOpen(true);
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: FormState) => {
      // Validate required fields (including Batch when marked required)
      for (const f of fields) {
        if (f.required) {
          const val = payload[f.name];
          if (val === undefined || val === null || String(val).trim() === "") {
            throw new Error(
              f.type === "batch" || f.name === "batch_id"
                ? "Please select a Batch first!"
                : `${f.label} is required.`
            );
          }
        }
      }

      const data: Record<string, unknown> = {};
      for (const f of fields) {
        const v = payload[f.name];
        if (f.type === "array") data[f.name] = coerceArrayField(v);
        else if (f.type === "number") data[f.name] = v === "" || v == null ? null : Number(v);
        else if (f.type === "date") data[f.name] = v ? v : null;
        else if (f.type === "boolean") data[f.name] = Boolean(v);
        else if ((f.type === "document" || f.type === "file" || f.name === "file_url") && typeof v === "string" && v.trim()) {
          data[f.name] = normalizePdfUrl(v.trim());
        }
        else if ((f.type === "video" || f.name === "video_url" || f.name === "youtube_url") && typeof v === "string" && v.trim()) {
          data[f.name] = normalizeVideoUrl(v.trim());
        }
        else data[f.name] = v === "" ? null : v;
      }
      if (presetFilter) data[presetFilter.column] = presetFilter.value;

      // Save custom faculty name locally so it appears in future recommendations
      if (typeof data.faculty === "string" && data.faculty.trim()) {
        try {
          const raw = localStorage.getItem("sarvodaya_custom_faculties");
          const arr: string[] = raw ? JSON.parse(raw) : [];
          const name = data.faculty.trim();
          if (!arr.some((n) => n.toLowerCase() === name.toLowerCase())) {
            arr.unshift(name);
            localStorage.setItem("sarvodaya_custom_faculties", JSON.stringify(arr.slice(0, 50)));
          }
        } catch {}
      }

      const editId = editing ? String((editing as Record<string, unknown>)[rowKey] ?? "") : undefined;

      // Primary: execute via server function (service_role bypasses RLS safely)
      try {
        await adminSaveResource({
          data: {
            table: table as any,
            data,
            id: editId || null,
            rowKey,
          },
        });
        return;
      } catch (srvErr: any) {
        console.warn("[ResourceManager] server function error, attempting direct client fallback:", srvErr?.message || srvErr);
        // Fallback: try client-side Supabase with automatic missing-column stripping
        const anyClient = supabase as unknown as { from: (t: string) => any };
        const cleanData: Record<string, unknown> = { ...data };
        for (let attempt = 0; attempt < 5; attempt++) {
          const res = editing
            ? await anyClient.from(table).update(cleanData).eq(rowKey, (editing as Record<string, unknown>)[rowKey])
            : await anyClient.from(table).insert(cleanData);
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
        throw new Error(srvErr?.message || "Save failed");
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      qc.invalidateQueries({ queryKey: ["admin-faculty-recommendations"] });
      qc.invalidateQueries({ queryKey: ["admin-batch-folders"] });
      setOpen(false);
      toast.success(editing ? "Updated" : "Created");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (row: T) => {
      const id = String((row as Record<string, unknown>)[rowKey] ?? "");
      try {
        await adminDeleteResource({
          data: {
            table: table as any,
            id,
            rowKey,
          },
        });
        return;
      } catch (srvErr: any) {
        console.warn("[ResourceManager] server delete error, attempting direct client fallback:", srvErr?.message || srvErr);
        const anyClient = supabase as unknown as { from: (t: string) => any };
        const { error } = await anyClient.from(table).delete().eq(rowKey, id);
        if (error) throw new Error(error.message || srvErr?.message);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      setDeleting(null);
      toast.success("Deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Section>
      {headerBanner}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          {eyebrow && (
            <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">{eyebrow}</div>
          )}
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Link to="/admin" className="text-sm text-muted-foreground hover:text-foreground">
            ← Admin
          </Link>
          <Button onClick={openCreate} className="gap-2">
            <Plus className="h-4 w-4" /> New
          </Button>
        </div>
      </div>

      <div className="glass-strong rounded-3xl p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          {hasBatchField && batchOptions.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground hidden sm:inline font-medium">Batch:</span>
              <Select
                value={selectedBatchFilter}
                onValueChange={(val) => {
                  setSelectedBatchFilter(val);
                  setSelectedSubjectFilter("ALL");
                }}
              >
                <SelectTrigger className="w-[180px] sm:w-[220px] rounded-xl text-xs font-semibold">
                  <SelectValue placeholder="All Batches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Batches ({rows.length})</SelectItem>
                  {batchOptions.map((b) => (
                    <SelectItem key={b.value} value={b.value}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="text-xs text-muted-foreground">{filtered.length} item{filtered.length === 1 ? "" : "s"}</div>
        </div>

        {availableSubjects.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/40">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mr-1">
              Subject Filter:
            </span>
            <button
              type="button"
              onClick={() => setSelectedSubjectFilter("ALL")}
              className={cn(
                "px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer",
                selectedSubjectFilter === "ALL"
                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                  : "bg-background hover:bg-muted text-foreground border-border/70"
              )}
            >
              All Subjects
            </button>
            {availableSubjects.map((sub) => {
              const count = rows.filter((r: any) =>
                (selectedBatchFilter === "ALL" || r.batch_id === selectedBatchFilter) && r.subject === sub
              ).length;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubjectFilter(sub === selectedSubjectFilter ? "ALL" : sub)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer flex items-center gap-1",
                    selectedSubjectFilter === sub
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-background hover:bg-muted text-foreground border-border/70"
                  )}
                >
                  <span>📁 {sub}</span>
                  <span className="text-[10px] opacity-75 font-mono">({count})</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                {columns.map((c) => (
                  <th key={c.key} className={"py-2 pr-3 font-medium " + (c.className ?? "")}>{c.label}</th>
                ))}
                <th className="py-2 pl-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr><td colSpan={columns.length + 1} className="py-10 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td></tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr><td colSpan={columns.length + 1} className="py-10 text-center text-muted-foreground">
                  No records yet.
                </td></tr>
              )}
              {filtered.map((row, i) => (
                <motion.tr
                  key={String((row as Record<string, unknown>)[rowKey] ?? i)}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: Math.min(i * 0.01, 0.1) }}
                  className="border-b border-border/40 last:border-0 hover:bg-muted/30"
                >
                  {columns.map((c) => {
                    let content: ReactNode = null;
                    if (c.render) {
                      content = c.render(row);
                    } else if (c.key === "batch_id") {
                      const bId = (row as Record<string, unknown>).batch_id as string | undefined;
                      if (bId && batchMap.has(bId)) {
                        content = (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800">
                            {batchMap.get(bId)}
                          </span>
                        );
                      } else if (bId) {
                        content = <span className="text-xs font-medium text-foreground truncate max-w-[140px] block">{bId}</span>;
                      } else {
                        content = <span className="text-muted-foreground text-xs italic">All / None</span>;
                      }
                    } else {
                      content = String((row as Record<string, unknown>)[c.key] ?? "—");
                    }
                    return (
                      <td key={c.key} className={"py-3 pr-3 align-top " + (c.className ?? "")}>
                        {content}
                      </td>
                    );
                  })}
                  <td className="py-3 pl-3 text-right align-top">
                    <div className="inline-flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openEdit(row)} aria-label="Edit">
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setDeleting(row)} aria-label="Delete">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit" : "Create"} {title.replace(/s$/, "")}</DialogTitle>
            <DialogDescription>Changes are saved to the live database.</DialogDescription>
          </DialogHeader>
          <FieldsForm
            fields={fields}
            form={form}
            setForm={setForm}
            batchOptions={batchOptions}
            requireBatchFirst={requireBatchFirst}
            isEditing={Boolean(editing)}
          />
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)} className="gap-2">
              <X className="h-4 w-4" /> Cancel
            </Button>
            <Button
              onClick={() => saveMutation.mutate(form)}
              disabled={saveMutation.isPending || (requireBatchFirst && !editing && !form.batch_id)}
              className="gap-2"
            >
              {saveMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this record?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleting && deleteMutation.mutate(deleting)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}

function FieldsForm({
  fields, form, setForm, batchOptions, requireBatchFirst = false, isEditing = false,
}: {
  fields: Field[];
  form: FormState;
  setForm: React.Dispatch<React.SetStateAction<FormState>>;
  batchOptions: { value: string; label: string }[];
  requireBatchFirst?: boolean;
  isEditing?: boolean;
}) {
  const set = (name: string, value: unknown) => setForm((prev) => ({ ...prev, [name]: value }));

  // Fetch existing subjects & chapters for the selected batch
  const { data: folderOptions } = useQuery({
    queryKey: ["admin-batch-folders", form.batch_id],
    enabled: Boolean(form.batch_id),
    queryFn: async () => {
      const [lecturesRes, materialsRes, liveRes] = await Promise.all([
        supabase.from("lectures").select("subject,chapter,lecture_number").eq("batch_id", form.batch_id as string),
        supabase.from("study_materials").select("subject,chapter").eq("batch_id", form.batch_id as string),
        supabase.from("live_classes").select("subject,chapter,lecture_number").eq("batch_id", form.batch_id as string),
      ]);
      const subjectsSet = new Set<string>();
      const subjectToChapters = new Map<string, Set<string>>();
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

      // Merge premade custom batch folders
      if (form.batch_id) {
        const storedMap = getStoredPremadeFolders()[form.batch_id as string] ?? {};
        Object.entries(storedMap).forEach(([sub, chs]) => {
          subjectsSet.add(sub);
          if (!subjectToChapters.has(sub)) subjectToChapters.set(sub, new Set());
          chs.forEach((ch) => subjectToChapters.get(sub)!.add(ch));
        });
      }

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

<<<<<<< HEAD
  // Fetch faculty options from faculty table, selected batch, past classes, and localStorage
=======
  const suggestedLectureNumber = (() => {
    const sub = (form.subject as string)?.trim();
    const ch = (form.chapter as string)?.trim();
    if (!sub || !ch || !folderOptions) return null;
    return folderOptions.nextLectureByFolder?.[`${sub}|||${ch}`] ?? 1;
  })();

  // Fetch faculty options from faculty table and current batch
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
  const { data: facultyOptions = [] } = useQuery({
    queryKey: ["admin-faculty-recommendations", form.batch_id],
    queryFn: async () => {
      const list: { name: string; photo_url: string | null; subject?: string | null }[] = [];
      const seen = new Set<string>();
      const addName = (name: string, photo_url: string | null = null, subject: string | null = null) => {
        const trimmed = name?.trim();
        if (!trimmed) return;
        const lower = trimmed.toLowerCase();
        if (seen.has(lower)) return;
        seen.add(lower);
        list.push({ name: trimmed, photo_url, subject });
      };

      const { data: facs } = await supabase.from("faculty").select("name, photo_url, subject").eq("is_active", true).order("name");
      (facs ?? []).forEach((f) => addName(f.name, f.photo_url, f.subject));

      if (form.batch_id) {
        const { data: b } = await supabase.from("batches").select("faculty").eq("id", form.batch_id as string).maybeSingle();
        if (b?.faculty && Array.isArray(b.faculty)) {
          b.faculty.forEach((name: string) => addName(name));
        }
      }

      try {
        const { data: pastLive } = await supabase.from("live_classes").select("faculty").not("faculty", "is", null).limit(60);
        (pastLive ?? []).forEach((r: any) => { if (r.faculty) addName(r.faculty); });
      } catch {}

      try {
        const { data: pastLec } = await supabase.from("lectures").select("faculty").not("faculty", "is", null).limit(60);
        (pastLec ?? []).forEach((r: any) => { if (r.faculty) addName(r.faculty); });
      } catch {}

      try {
        const raw = localStorage.getItem("sarvodaya_custom_faculties");
        if (raw) {
          const arr: string[] = JSON.parse(raw);
          arr.forEach((n) => addName(n));
        }
      } catch {}

      return list;
    },
    enabled: fields.some((f) => f.name === "faculty"),
  });

  // Step 1 Gate: When requireBatchFirst is true on create and no batch selected yet,
  // ask the admin WHICH batch they want to upload into first!
  if (requireBatchFirst && !isEditing && !form.batch_id) {
    return (
      <div className="space-y-4 py-2">
        <div className="rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/70 p-5 dark:border-indigo-800 dark:bg-indigo-950/30">
          <div className="flex items-center gap-2 text-sm font-bold text-indigo-800 dark:text-indigo-200">
            <FolderOpen className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <span>Step 1: Select Target Batch First *</span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Upload karne se pehle batayein ki ye class kis Batch ke liye hai — iske baad folders aur teachers automatically load ho jayenge.
          </p>

          <div className="mt-4">
            <Label className="text-xs font-semibold">Choose Batch *</Label>
            <Select value="" onValueChange={(val) => set("batch_id", val)}>
              <SelectTrigger className="mt-1 bg-background font-semibold">
                <SelectValue placeholder="Select a batch to continue…" />
              </SelectTrigger>
              <SelectContent>
                {batchOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {batchOptions.length > 0 && (
            <div className="mt-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-2">
                Quick Select Batch:
              </span>
              <div className="flex flex-wrap gap-2">
                {batchOptions.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => set("batch_id", b.value)}
                    className="rounded-xl border border-indigo-200 bg-background px-3 py-2 text-xs font-bold text-foreground shadow-2xs transition hover:border-indigo-500 hover:bg-indigo-600 hover:text-white dark:border-indigo-800"
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const hasHierarchy = fields.some((f) => f.type === "batch" || f.name === "batch_id") &&
    (fields.some((f) => f.name === "subject") || fields.some((f) => f.name === "chapter"));

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {hasHierarchy && (
        <div className="sm:col-span-2 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/90 via-purple-50/60 to-blue-50/90 p-3.5 dark:border-indigo-900/50 dark:from-indigo-950/40 dark:to-purple-950/30">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 mb-2">
            <div className="flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>Material Placement & Organization</span>
            </div>
            <span className="text-[11px] font-medium text-indigo-600/80 dark:text-indigo-400/80 hidden sm:inline">
              Student Portal Location
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-white/95 p-2.5 shadow-2xs border border-indigo-100/80 dark:bg-slate-900 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-0.5">
                1. Target Batch
              </span>
              <span className="font-bold text-foreground truncate block">
                {batchOptions.find((b) => b.value === form.batch_id)?.label || (form.batch_id ? "Linked Batch" : "⚠️ None (Select Batch Below)")}
              </span>
            </div>
            <div className="rounded-xl bg-white/95 p-2.5 shadow-2xs border border-indigo-100/80 dark:bg-slate-900 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-0.5">
                2. Subject Folder
              </span>
              <span className="font-bold text-foreground truncate block">
                {(form.subject as string)?.trim() || "⚠️ Unassigned (General)"}
              </span>
            </div>
            <div className="rounded-xl bg-white/95 p-2.5 shadow-2xs border border-indigo-100/80 dark:bg-slate-900 dark:border-slate-800">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-0.5">
                3. Chapter / Topic
              </span>
              <span className="font-bold text-foreground truncate block">
                {(form.chapter as string)?.trim() || "⚠️ Overview & Lectures"}
              </span>
            </div>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            💡 Students will find this material organized under this exact Batch, Subject folder, and Chapter in their portal.
          </p>
        </div>
      )}
      {fields.map((f) => {
        const v = form[f.name];
<<<<<<< HEAD
        const isVideoField = f.type === "video" || f.name === "video_url";
        const full = ["textarea", "array"].includes(f.type) || f.type === "document" || isVideoField || (f.type === "text" && f.name === "title");
=======
        const isVideoField = f.name === "video_url" || (f.type === "url" && f.name.toLowerCase().includes("video"));
        const full = ["textarea", "array"].includes(f.type) || f.type === "document" || (f.type === "text" && f.name === "title") || isVideoField;
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
        return (
          <div key={f.name} className={full ? "sm:col-span-2" : ""}>
            {!isVideoField && (
              <div className="flex items-center justify-between mb-1">
                <Label className="text-xs">{f.label}{f.required && " *"}</Label>
                {f.name === "title" && Boolean(form.subject || form.chapter) && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts: string[] = [];
                      if (form.subject && String(form.subject).trim()) parts.push(String(form.subject).trim());
                      if (form.chapter && String(form.chapter).trim()) parts.push(String(form.chapter).trim());
                      if (form.lecture_number) parts.push(`Lecture ${form.lecture_number}`);
                      else if (form.material_type === "dpp") parts.push("DPP Practice Sheet");
                      else if (form.material_type === "notes") parts.push("Class Notes");
                      if (parts.length > 0) set("title", parts.join(" – "));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-semibold cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" /> Auto-Fill Title
                  </button>
                )}
              </div>
            )}
            {f.type === "textarea" && (
              <Textarea
                rows={4}
                value={(v as string) ?? ""}
                placeholder={f.placeholder}
                onChange={(e) => set(f.name, e.target.value)}
              />
            )}
            {f.type === "boolean" && (
              <div className="mt-2 flex items-center gap-2">
                <Switch checked={Boolean(v)} onCheckedChange={(c) => set(f.name, c)} />
                <span className="text-sm text-muted-foreground">{Boolean(v) ? "Yes" : "No"}</span>
              </div>
            )}
<<<<<<< HEAD
            {(f.type === "text" || (f.type === "url" && f.name !== "video_url") || f.type === "array") && (
=======
            {isVideoField ? (
              <VideoLinkInputWithPreview
                value={(v as string) ?? ""}
                onChange={(url, autoThumb, suggestedTitle) => {
                  setForm((prev) => {
                    const next = { ...prev, [f.name]: url };
                    if (autoThumb && (!prev.thumbnail_url || String(prev.thumbnail_url).includes("img.youtube.com"))) {
                      next.thumbnail_url = autoThumb;
                    }
                    if (suggestedTitle && (!prev.title || !String(prev.title).trim())) {
                      next.title = suggestedTitle;
                    }
                    return next;
                  });
                }}
                label={f.label}
                helper={f.helper}
                required={f.required}
                placeholder={f.placeholder}
              />
            ) : (f.type === "text" || f.type === "url" || f.type === "array") ? (
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
              <>
                <Input
                  value={(v as string) ?? ""}
                  placeholder={f.placeholder ?? (f.type === "array" ? "comma, separated, values" : "")}
                  onChange={(e) => set(f.name, e.target.value)}
                />
                {/* Faculty Quick Pills */}
                {f.name === "faculty" && facultyOptions.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 bg-indigo-50/70 p-2.5 rounded-xl border border-indigo-100 dark:bg-indigo-950/30 dark:border-indigo-900">
                    <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-extrabold uppercase tracking-wider">
                      Recommended Teachers:
                    </span>
                    {facultyOptions.map((fac) => (
                      <button
                        key={fac.name}
                        type="button"
                        onClick={() => set("faculty", fac.name)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-semibold transition shadow-2xs",
                          form.faculty === fac.name
                            ? "border-indigo-600 bg-indigo-600 text-white"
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
                {/* Subject Folder Quick Pills */}
                {f.name === "subject" && folderOptions?.subjects && folderOptions.subjects.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 bg-muted/40 p-2 rounded-xl border border-border/50">
                    <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
                      Folders in this batch:
                    </span>
                    {folderOptions.subjects.map((sub: string) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => set("subject", sub)}
                        className={cn(
                          "rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition",
                          form.subject === sub
                            ? "border-primary bg-primary text-primary-foreground shadow-sm"
                            : "bg-background hover:bg-muted text-foreground border-border/60"
                        )}
                      >
                        📁 {sub}
                      </button>
                    ))}
                  </div>
                )}
                {/* Chapter Folder Quick Pills */}
                {f.name === "chapter" && folderOptions && (
                  (() => {
                    const activeSub = (form.subject as string)?.trim();
                    const chaptersList = activeSub && folderOptions.subjectToChapters?.[activeSub]
                      ? folderOptions.subjectToChapters[activeSub]
                      : Array.from(new Set(Object.values(folderOptions.subjectToChapters ?? {}).flat())).sort();
                    
                    if (!chaptersList || chaptersList.length === 0) return null;
                    return (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 bg-muted/40 p-2 rounded-xl border border-border/50">
                        <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
                          {activeSub ? `Chapters in ${activeSub}:` : "Existing Chapters:"}
                        </span>
                        {chaptersList.map((ch: string) => (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => set("chapter", ch)}
                            className={cn(
                              "rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition",
                              form.chapter === ch
                                ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                : "bg-background hover:bg-muted text-foreground border-border/60"
                            )}
                          >
                            📖 {ch}
                          </button>
                        ))}
                      </div>
                    );
                  })()
                )}
              </>
            ) : null}

            {f.type === "number" && (
              <>
                <Input
                  type="number"
                  value={(v as number | string) ?? ""}
                  onChange={(e) => set(f.name, e.target.value)}
                  placeholder={f.placeholder}
                />
                {f.name === "lecture_number" && suggestedLectureNumber != null && String(v ?? "") !== String(suggestedLectureNumber) && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => set("lecture_number", suggestedLectureNumber)}
                      className="px-2 py-0.5 rounded-md text-[11px] font-semibold border transition bg-primary/10 text-primary border-primary/30 hover:bg-primary/20 cursor-pointer"
                    >
                      🔢 Auto-Next: Lecture #{suggestedLectureNumber}
                    </button>
                  </div>
                )}
              </>
            )}
            {f.type === "date" && (
              <Input
                type="date"
                value={(v as string) ?? ""}
                onChange={(e) => set(f.name, e.target.value)}
              />
            )}
            {f.type === "select" && (
              <Select value={(v as string) ?? ""} onValueChange={(val) => set(f.name, val)}>
                <SelectTrigger><SelectValue placeholder="Select…" /></SelectTrigger>
                <SelectContent>
                  {f.options?.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {f.type === "batch" && (
              <Select value={(v as string) ?? ""} onValueChange={(val) => set(f.name, val)}>
                <SelectTrigger>
                  <SelectValue placeholder={f.required ? "Select target batch *" : "Link to a batch (optional)"} />
                </SelectTrigger>
                <SelectContent>
                  {batchOptions.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {f.type === "image" && (
              <div className="space-y-2">
                {typeof v === "string" && v.includes("img.youtube.com") && (
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-700 dark:text-emerald-400">
                    <img src={v} alt="" className="w-12 h-8 rounded object-cover border shrink-0" />
                    <span>Auto-thumbnail from YouTube video ✓ (Aap chahein to neeche se apni photo bhi upload kar sakte hain)</span>
                  </div>
                )}
                <ImageUploadField
                  value={(v as string) ?? ""}
                  bucket={f.bucket ?? "batch-covers"}
                  aspect={f.aspect ?? 4 / 3}
                  onChange={(url) => setForm({ ...form, [f.name]: url })}
                />
              </div>
            )}
            {f.type === "file" && (
              <FileUploadField
                value={(v as string) ?? ""}
                bucket={f.bucket ?? "materials"}
                onChange={(url) => setForm({ ...form, [f.name]: url })}
              />
            )}
            {f.type === "document" && (
              <DocumentUploadField
                value={(v as string) ?? ""}
                bucket={f.bucket ?? "materials"}
                placeholder={f.placeholder}
                onChange={(url) => setForm({ ...form, [f.name]: url })}
              />
            )}
            {(f.type === "video" || f.name === "video_url") && (
              <VideoUrlField
                value={(v as string) ?? ""}
                placeholder={f.placeholder}
                onChange={(url) => setForm({ ...form, [f.name]: url })}
              />
            )}
            {f.helper && <p className="mt-1 text-xs text-muted-foreground">{f.helper}</p>}
          </div>
        );
      })}
    </div>
  );
}

async function getCroppedImageBlob(imageSrc: string, cropPixels: Area, mimeType: string): Promise<Blob> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = imageSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = cropPixels.width;
  canvas.height = cropPixels.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  ctx.drawImage(
    image,
    cropPixels.x, cropPixels.y, cropPixels.width, cropPixels.height,
    0, 0, cropPixels.width, cropPixels.height
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to crop image"));
    }, mimeType, 0.92);
  });
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// Supabase's upload() call succeeding only means the bytes were written — it
// says nothing about whether the bucket is actually set to Public. If it
// isn't, getPublicUrl() still hands back a URL, it just 403s the moment a
// browser tries to load it — which is exactly what was happening: the admin
// preview and every page showing that batch would silently fail to load the
// image (each <img> has an onError fallback that swaps in a plain gradient
// instead of showing a broken-image icon), so the cover photo looked like it
// "never uploaded" even though it technically had. This actually loads the
// URL before trusting it, so a private/misconfigured bucket gets skipped in
// favor of the next candidate instead of silently failing later.
function verifyImageUrlLoads(url: string, timeoutMs = 6000): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), timeoutMs);
    img.onload = () => { clearTimeout(timer); resolve(true); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = url;
  });
}

function ImageUploadField({
  value, bucket, aspect, onChange,
}: {
  value: string;
  bucket: string;
  aspect: number;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [imageSrc, setImageSrc] = useState<string>("");
  const [fileType, setFileType] = useState<string>("image/png");
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);

  function handleFileSelect(file: File) {
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image must be under 8 MB");
      return;
    }
    setFileType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(reader.result as string);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      setCropOpen(true);
    };
    reader.readAsDataURL(file);
  }

  const onCropComplete = useCallback((_area: Area, areaPixels: Area) => {
    setCroppedAreaPixels(areaPixels);
  }, []);

  async function handleConfirmCrop() {
    if (!croppedAreaPixels || !imageSrc) return;
    setUploading(true);
    setCropOpen(false);
    try {
      const blob = await getCroppedImageBlob(imageSrc, croppedAreaPixels, "image/jpeg");
      const ext = "jpg";
      const path = `${crypto.randomUUID()}.${ext}`;

      // List candidate buckets to try in order
      const candidateBuckets = Array.from(
        new Set([bucket, "batch-thumbnails", "batch-covers", "public", "images", "photos", "hero-slides", "gallery-photos", "faculty-photos"])
      );

      let uploadedUrl: string | null = null;
      for (const b of candidateBuckets) {
        try {
          const { error } = await supabase.storage.from(b).upload(path, blob, {
            contentType: "image/jpeg",
            cacheControl: "3600",
            upsert: false,
          });
          if (!error) {
            const { data } = supabase.storage.from(b).getPublicUrl(path);
            if (data?.publicUrl && (await verifyImageUrlLoads(data.publicUrl))) {
              uploadedUrl = data.publicUrl;
              break;
            }
          }
        } catch {
          // Continue to next bucket candidate
        }
      }

      if (uploadedUrl) {
        onChange(uploadedUrl);
        toast.success("Cover photo uploaded successfully");
      } else {
        // Fallback: If Supabase storage bucket doesn't exist or RLS blocks upload,
        // convert to optimized Data URL so user never sees 'bucket not found' error!
        const dataUrl = await blobToDataUrl(blob);
        onChange(dataUrl);
        toast.success("Cover photo saved successfully");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      setImageSrc("");
    }
  }

  return (
    <div className="space-y-2">
      {value ? (
        <div className="relative overflow-hidden rounded-2xl border border-border/60">
          {/* eslint-disable-next-line jsx-a11y/img-redundant-alt */}
          <img src={value} alt="Preview" className="h-40 w-full object-cover object-top" />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChange("")}
            className="absolute right-2 top-2 h-7 rounded-full bg-black/60 text-white hover:bg-black/70"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border/60 bg-background px-3 py-2 text-sm hover:bg-muted">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {uploading ? "Uploading…" : value ? "Replace image" : "Upload image"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileSelect(f);
              e.target.value = "";
            }}
          />
        </label>
        <Input
          value={value}
          placeholder="…or paste an image URL"
          onChange={(e) => onChange(e.target.value)}
          className="flex-1"
        />
      </div>

      <Dialog open={cropOpen} onOpenChange={(o) => { if (!o) { setCropOpen(false); setImageSrc(""); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Adjust photo</DialogTitle>
            <DialogDescription>Drag to reposition, use the slider to zoom. Nothing will be cut off unexpectedly.</DialogDescription>
          </DialogHeader>

          <div className="relative h-80 w-full overflow-hidden rounded-xl bg-muted">
            {imageSrc && (
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                aspect={aspect}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            )}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <span className="text-xs text-muted-foreground">Zoom</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="ghost"
              onClick={() => { setCropOpen(false); setImageSrc(""); }}
              className="gap-2"
            >
              <X className="h-4 w-4" /> Cancel
            </Button>
            <Button onClick={handleConfirmCrop} className="gap-2">
              <Save className="h-4 w-4" /> Save & Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FileUploadField({
  value, bucket = "materials", onChange,
}: {
  value: string;
  bucket?: string;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);

  async function handleFileSelect(file: File) {
    if (file.size > 25 * 1024 * 1024) {
      toast.error("File must be under 25 MB");
      return;
    }
    
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${crypto.randomUUID()}.${ext}`;

      const { error } = await supabase.storage.from(bucket).upload(path, file, {
        cacheControl: "3600",
        upsert: false,
      });

      if (error) throw error;

      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      if (data?.publicUrl) {
        onChange(data.publicUrl);
        toast.success("File uploaded successfully");
      } else {
        throw new Error("Failed to get public URL");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      {value ? (
        <div className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/30 px-3 py-2 text-sm">
          <a href={value} target="_blank" rel="noreferrer" className="truncate text-primary hover:underline">
            {value.split('/').pop()}
          </a>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChange("")}
            className="ml-2 h-7 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border/60 bg-background px-3 py-2 text-sm hover:bg-muted shrink-0">
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {uploading ? "Uploading…" : value ? "Replace file" : "Upload file"}
          <input
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx"
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileSelect(f);
              e.target.value = "";
            }}
          />
        </label>
        <Input
          value={value}
          placeholder="…or paste a file URL"
          onChange={(e) => onChange(e.target.value)}
          className="flex-1"
        />
      </div>
    </div>
  );
}

function DocumentUploadField({
  value,
  placeholder,
  bucket = "materials",
  onChange,
}: {
  value: string;
  placeholder?: string;
  bucket?: string;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const isDrive = isGoogleDriveLink(value);
  const embedUrl = value ? toEmbeddableDocumentUrl(value) : "";

  function handleInputChange(rawText: string) {
    const normalized = normalizePdfUrl(rawText);
    onChange(normalized);
  }

  async function handleFileSelect(file: File) {
    if (file.size > 30 * 1024 * 1024) {
      toast.error("File size must be under 30 MB");
      return;
    }

    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "pdf";
      const path = `${crypto.randomUUID()}.${ext}`;

      const { error } = await supabase.storage.from(bucket).upload(path, file, {
        cacheControl: "3600",
        upsert: false,
      });

      if (error) {
        // Try fallback bucket candidates if "materials" bucket is not configured
        const fallbackBuckets = ["public", "documents", "pdfs"];
        let successUrl: string | null = null;
        for (const fb of fallbackBuckets) {
          try {
            const { error: fbErr } = await supabase.storage.from(fb).upload(path, file);
            if (!fbErr) {
              const { data: fbData } = supabase.storage.from(fb).getPublicUrl(path);
              if (fbData?.publicUrl) {
                successUrl = fbData.publicUrl;
                break;
              }
            }
          } catch {
            // continue
          }
        }

        if (successUrl) {
          onChange(successUrl);
          toast.success("Document uploaded successfully");
          return;
        }
        throw error;
      }

      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      if (data?.publicUrl) {
        onChange(data.publicUrl);
        toast.success("Document uploaded successfully");
      } else {
        throw new Error("Failed to get public URL");
      }
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Upload failed. You can also paste a Google Drive link!"
      );
    } finally {
      setUploading(false);
    }
  }

  const handlePaste = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text?.trim()) {
          handleInputChange(text.trim());
          toast.success("Document link pasted!");
        } else {
          toast.info("Clipboard is empty. Please copy document link first.");
        }
      } else {
        toast.info("Please use Ctrl+V to paste.");
      }
    } catch {
      toast.info("Please use Ctrl+V to paste.");
    }
  };

  return (
    <div className="space-y-2">
      {/* Quick Paste & Upload Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 text-primary" /> Document File or Google Drive Link
        </span>
        <button
          type="button"
          onClick={handlePaste}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary/80 transition cursor-pointer bg-primary/10 hover:bg-primary/15 px-2.5 py-1 rounded-lg"
        >
          <Clipboard className="h-3 w-3" />
          <span>Paste Link (पेस्ट करें)</span>
        </button>
      </div>

      {/* Input row */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <Input
          value={value}
          placeholder={placeholder || "Paste Google Drive share link (e.g. drive.google.com/file/d/...)"}
          onChange={(e) => handleInputChange(e.target.value)}
          className="flex-1 text-xs sm:text-sm font-mono"
        />
        <div className="flex items-center gap-2 shrink-0">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border/70 bg-background px-3 py-2 text-xs font-medium hover:bg-muted transition shrink-0">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            {uploading ? "Uploading…" : "Upload PDF"}
            <input
              type="file"
              accept=".pdf,.doc,.docx,.ppt,.pptx"
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelect(f);
                e.target.value = "";
              }}
            />
          </label>
          {value && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onChange("")}
              className="h-9 px-2 rounded-xl text-muted-foreground hover:text-destructive"
              title="Clear link"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Google Drive Status & Help Badge */}
      {isDrive && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
            <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Google Drive PDF Link Detected & Converted to In-App Viewer Format</span>
          </div>
          <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
            🔒 <strong>Important:</strong> In Google Drive, make sure link sharing is set to <strong>"Anyone with the link can view"</strong> so all enrolled students can view the PDF smoothly inside the app.
          </p>
        </div>
      )}

      {/* Action to preview */}
      {value && (
        <div className="flex items-center justify-between pt-0.5">
          <button
            type="button"
            onClick={() => setShowPreview(!showPreview)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{showPreview ? "Hide In-App Preview" : "Preview PDF inside web app"}</span>
          </button>
          <span className="text-[11px] text-muted-foreground truncate max-w-[220px]">
            {value.split("/").pop()}
          </span>
        </div>
      )}

      {/* Embedded Live Preview Box */}
      {value && showPreview && embedUrl && (
        <div className="relative rounded-2xl border border-border/80 bg-slate-900 overflow-hidden shadow-sm animate-in fade-in duration-150">
          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800 text-slate-200 text-[11px] font-semibold border-b border-slate-700">
            <span className="flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-indigo-400" />
              In-App PDF Preview
            </span>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <iframe
            src={embedUrl}
            title="In-App Document Preview"
            className="w-full h-64 border-0 bg-white"
            allow="autoplay"
          />
        </div>
      )}
    </div>
  );
}

export function VideoUrlField({
  value,
  placeholder,
  isLive = false,
  onChange,
}: {
  value: string;
  placeholder?: string;
  isLive?: boolean;
  onChange: (url: string) => void;
}) {
  const [showPreview, setShowPreview] = useState(false);

  const embedInfo = value ? getEmbedableSource(value) : null;
  const ytId = value ? extractYouTubeId(value) : null;

  function handleVideoInput(raw: string) {
    // Automatically convert pasted <iframe> embed snippets or messy YT links into a clean playable URL
    const trimmed = raw.trim();
    if (trimmed.includes("<iframe") || trimmed.includes("&lt;iframe") || trimmed.includes("youtu.be/") || trimmed.includes("youtube.com/live/")) {
      const normalized = normalizeVideoUrl(trimmed);
      if (normalized && normalized !== trimmed) {
        onChange(normalized);
        toast.success("YouTube embed/link converted to playable format!");
        return;
      }
    }
    onChange(raw);
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <Input
          value={value}
          placeholder={placeholder || "Paste YouTube URL, YouTube Live link, or <iframe> embed code"}
          onChange={(e) => handleVideoInput(e.target.value)}
          className="flex-1 text-xs sm:text-sm font-mono"
        />
        {value && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              onChange("");
              setShowPreview(false);
            }}
            className="h-9 px-2 rounded-xl text-muted-foreground hover:text-destructive shrink-0"
            title="Clear video link"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {value && embedInfo ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              {embedInfo.type === "youtube"
                ? `YouTube ${isLive ? "Live " : ""}Ready${ytId ? ` (${ytId})` : ""}`
                : embedInfo.type === "drive"
                  ? "Google Drive Video Ready"
                  : "Direct Video / HLS Stream Ready"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white transition"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>{showPreview ? "Hide Test Player" : "Test Play Video"}</span>
          </button>
        </div>
      ) : value ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
          <span>Link format unclear. Paste a valid YouTube link, &lt;iframe&gt; embed code, Google Drive link, or .mp4/.m3u8 URL.</span>
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          Supports YouTube Watch, Live (`youtube.com/live/...`), Shorts, full `&lt;iframe&gt;` embed code, Google Drive, or MP4/HLS links.
        </p>
      )}

      {value && showPreview && embedInfo && (
        <div className="rounded-2xl border border-border/80 bg-black overflow-hidden shadow-md">
          <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900 text-zinc-200 text-[11px] font-semibold border-b border-zinc-800">
            <span className="flex items-center gap-1.5">
              <Video className="h-3.5 w-3.5 text-red-400" />
              Admin Playback Verification
            </span>
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="aspect-video w-full">
            <VideoPlayer src={value} isLive={isLive} title="Admin Test Playback" className="rounded-none border-0" />
          </div>
        </div>
      )}
    </div>
  );
}

