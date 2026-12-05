import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Mail, Send, Users, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { sendBroadcastEmail } from "@/lib/broadcast-email.functions";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/admin/broadcast")({
  component: AdminBroadcastPage,
});

function AdminBroadcastPage() {
  const sendBroadcast = useServerFn(sendBroadcastEmail);
  const [audience, setAudience] = useState<"all" | "batch">("all");
  const [batchId, setBatchId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [lastResult, setLastResult] = useState<{
    totalRecipients: number;
    sent: number;
    failed: number;
  } | null>(null);

  const { data: batches = [] } = useQuery({
    queryKey: ["admin", "broadcast-batches"],
    queryFn: async () => {
      const { data } = await supabase.from("batches").select("id, title").order("title");
      return data ?? [];
    },
  });

  const mut = useMutation({
    mutationFn: () =>
      sendBroadcast({
        data: {
          audience,
          batchId: audience === "batch" ? batchId : undefined,
          subject,
          message,
        },
      }),
    onSuccess: (res: any) => {
      setLastResult(res);
      toast.success(`Broadcast sent to ${res.sent} of ${res.totalRecipients} students!`);
      setSubject("");
      setMessage("");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to send broadcast email"),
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
          <div className="grid grid-cols-2 gap-2">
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
          </div>
        </div>

        {audience === "batch" && (
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Select Batch
            </label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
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
              <strong>{lastResult.totalRecipients}</strong> recipients
              {lastResult.failed > 0 ? ` (${lastResult.failed} failed)` : ""}.
            </span>
          </div>
        )}

        <Button
          size="lg"
          disabled={
            mut.isPending ||
            subject.trim().length < 3 ||
            message.trim().length < 5 ||
            (audience === "batch" && !batchId)
          }
          onClick={() => mut.mutate()}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl"
        >
          <Send className="h-4 w-4 mr-2" />
          {mut.isPending ? "Sending Broadcast..." : "Send Broadcast Email"}
        </Button>
      </div>
    </Section>
  );
}
