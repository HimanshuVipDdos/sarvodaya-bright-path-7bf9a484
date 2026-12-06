import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Mail, Send, Users, CheckCircle2, UserCheck, Search, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getBatchStudentsForMail, sendBroadcastEmail } from "@/lib/broadcast-email.functions";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/broadcast")({
  component: AdminBroadcastPage,
});

function AdminBroadcastPage() {
  const sendBroadcast = useServerFn(sendBroadcastEmail);
  const fetchBatchStudents = useServerFn(getBatchStudentsForMail);
  const [audience, setAudience] = useState<"all" | "batch" | "student">("all");
  const [batchId, setBatchId] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [lastResult, setLastResult] = useState<{
    totalRecipients: number;
    sent: number;
    failed: number;
    fromEmail?: string;
  } | null>(null);

  const { data: batches = [] } = useQuery({
    queryKey: ["admin", "broadcast-batches"],
    queryFn: async () => {
      const { data } = await supabase.from("batches").select("id, title").order("title");
      return data ?? [];
    },
  });

  const { data: batchStudents = [], isFetching: loadingStudents } = useQuery({
    queryKey: ["admin", "broadcast-batch-students", batchId],
    enabled: audience === "student" && Boolean(batchId),
    queryFn: () => fetchBatchStudents({ data: { batchId } }),
  });

  const filteredStudents = batchStudents.filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.full_name ?? "").toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.phone ?? "").toLowerCase().includes(q)
    );
  });

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const mut = useMutation({
    mutationFn: () =>
      sendBroadcast({
        data: {
          audience,
          batchId: audience === "batch" || audience === "student" ? batchId : undefined,
          studentIds: audience === "student" ? selectedStudentIds : undefined,
          subject,
          message,
        },
      }),
    onSuccess: (res: any) => {
      setLastResult(res);
      toast.success(`Email sent to ${res.sent} of ${res.totalRecipients} recipient(s)!`);
      setSubject("");
      setMessage("");
      if (audience === "student") setSelectedStudentIds([]);
    },
    onError: (e: any) => toast.error(e?.message || "Failed to send email"),
  });

  return (
    <Section>
      <Link
        to="/admin"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Control Panel
      </Link>

      <div className="mt-4 mb-8">
        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600">
          Admin · Resend Broadcasts
        </div>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Broadcast Email</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Send guaranteed announcement emails to all students or a specific batch via Resend.
        </p>
      </div>

      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xs space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Target Audience
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setAudience("all")}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition cursor-pointer ${
                audience === "all"
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Users className="h-4 w-4" /> All Students
            </button>
            <button
              type="button"
              onClick={() => setAudience("batch")}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition cursor-pointer ${
                audience === "batch"
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Mail className="h-4 w-4" /> Specific Batch
            </button>
            <button
              type="button"
              onClick={() => setAudience("student")}
              className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold transition cursor-pointer ${
                audience === "student"
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <UserCheck className="h-4 w-4" /> Specific Student
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 flex items-center justify-between gap-2">
            <span>
              Sender mode:{" "}
              <strong className="text-slate-900">
                {audience === "student"
                  ? "No-Reply Mail (noreply@sarvodayadhyeta.online)"
                  : "Platform Mail (info@sarvodayadhyeta.online)"}
              </strong>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                audience === "student"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-indigo-100 text-indigo-700"
              }`}
            >
              {audience === "student" ? "No-Reply" : "Platform"}
            </span>
          </div>
        </div>

        {(audience === "batch" || audience === "student") && (
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Select Batch
            </label>
            <select
              value={batchId}
              onChange={(e) => {
                setBatchId(e.target.value);
                setSelectedStudentIds([]);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="">-- Choose a Batch --</option>
              {batches.map((b: any) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {audience === "student" && batchId && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Select Student(s) in Batch ({selectedStudentIds.length} selected)
              </label>
              {selectedStudentIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds([])}
                  className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search by student name, email, or phone..."
                className="pl-9"
              />
            </div>
            <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {loadingStudents ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading enrolled students...
                </div>
              ) : filteredStudents.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  No enrolled students with email found in this batch.
                </div>
              ) : (
                filteredStudents.map((s) => {
                  const checked = selectedStudentIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className={`flex items-center justify-between gap-3 px-3 py-2.5 text-sm cursor-pointer transition ${
                        checked ? "bg-indigo-50/70" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStudent(s.id)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {s.full_name || "Unnamed Student"}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {s.email}
                            {s.phone ? ` · ${s.phone}` : ""}
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Email Subject
          </label>
          <Input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Live Class Schedule & New Mock Test Live!"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Message
          </label>
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={7}
            placeholder="Write your announcement for students..."
          />
        </div>

        {lastResult && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              Delivered to <strong>{lastResult.sent}</strong> of{" "}
              <strong>{lastResult.totalRecipients}</strong> recipient(s)
              {lastResult.failed > 0 ? ` (${lastResult.failed} failed)` : ""}
              {lastResult.fromEmail ? ` via ${lastResult.fromEmail}` : ""}.
            </span>
          </div>
        )}

        <Button
          size="lg"
          disabled={
            mut.isPending ||
            subject.trim().length < 3 ||
            message.trim().length < 5 ||
            ((audience === "batch" || audience === "student") && !batchId) ||
            (audience === "student" && selectedStudentIds.length === 0)
          }
          onClick={() => mut.mutate()}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl"
        >
          <Send className="h-4 w-4 mr-2" />
          {mut.isPending
            ? "Sending..."
            : audience === "student"
              ? "Send No-Reply Email"
              : "Send Broadcast Email"}
        </Button>
      </div>
    </Section>
  );
}
