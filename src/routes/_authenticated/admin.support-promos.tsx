import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ticket, Tag, Plus, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Section } from "@/components/section";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  listAllSupportTickets,
  updateSupportTicketStatus,
  sendAdminSupportEmail,
  listPromoCodes,
  createPromoCode,
  togglePromoCode,
  adminUpdateStudentEmail,
  listStudentActivityLogs,
} from "@/lib/support-promo.functions";

export const Route = createFileRoute("/_authenticated/admin/support-promos")({
  component: AdminSupportPromosPage,
});

function AdminSupportPromosPage() {
  const qc = useQueryClient();
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [ticketQuery, setTicketQuery] = useState("");
  const [ticketStatusFilter, setTicketStatusFilter] = useState<"all" | "in_review" | "open" | "resolved">("all");
  const [promoCode, setPromoCode] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "flat">("percent");
  const [discountValue, setDiscountValue] = useState("10");
  const [maxUses, setMaxUses] = useState("");
  const [allBatches, setAllBatches] = useState(true);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [oldEmail, setOldEmail] = useState("");
  const [newEmail, setNewEmail] = useState("");

  const { data: batches = [] } = useQuery({
    queryKey: ["admin-promo-batches"],
    queryFn: async () => {
      const { data } = await supabase.from("batches").select("id, title, exam_category").eq("is_active", true).order("title");
      return data ?? [];
    },
  });

  const { data: enrolledKeySet = new Set<string>() } = useQuery({
    queryKey: ["admin-enrolled-lead-keys"],
    queryFn: async () => {
      const { data } = await supabase
        .from("enrollments")
        .select("user_id, status, batch:batches(title)")
        .in("status", ["active", "approved"]);
      const set = new Set<string>();
      for (const row of (data as any[]) ?? []) {
        const b = Array.isArray(row.batch) ? row.batch[0] : row.batch;
        const t = String(b?.title || "").trim().toLowerCase();
        if (row.user_id && t) set.add(`${row.user_id}::${t}`);
      }
      return set;
    },
  });

  const { data: tickets = [] } = useQuery({
    queryKey: ["admin-support-tickets"],
    queryFn: () => listAllSupportTickets(),
  });

  const { data: promos = [] } = useQuery({
    queryKey: ["admin-promo-codes"],
    queryFn: () => listPromoCodes(),
  });

  const { data: activityLogs = [] } = useQuery({
    queryKey: ["admin-student-activity"],
    queryFn: () => listStudentActivityLogs(),
  });

  const updateTicketMutation = useMutation({
    mutationFn: (vars: { id: string; status: "open" | "in_review" | "resolved" | "not_resolved" | "closed"; admin_reply?: string }) =>
      updateSupportTicketStatus({ data: vars }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-support-tickets"] });
      toast.success("Ticket status updated!");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update ticket"),
  });

  const createPromoMutation = useMutation({
    mutationFn: () =>
      createPromoCode({
        data: {
          code: promoCode,
          discount_type: discountType,
          discount_value: Number(discountValue) || 10,
          max_uses: maxUses ? Number(maxUses) : null,
          batch_ids: allBatches ? null : selectedBatchIds,
        },
      }),
    onSuccess: () => {
      setPromoCode("");
      setMaxUses("");
      setSelectedBatchIds([]);
      setAllBatches(true);
      qc.invalidateQueries({ queryKey: ["admin-promo-codes"] });
      toast.success("Promo code created!");
    },
    onError: (e: any) => toast.error(e?.message || "Failed to create promo code"),
  });

  const togglePromoMutation = useMutation({
    mutationFn: (vars: { id: string; is_active: boolean }) => togglePromoCode({ data: vars }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-promo-codes"] });
    },
  });

  const recoverEmailMutation = useMutation({
    mutationFn: () => adminUpdateStudentEmail({ data: { oldEmail, newEmail } }),
    onSuccess: (res) => {
      setOldEmail("");
      setNewEmail("");
      toast.success(`Email updated to ${res.newEmail}! All test scores & batches preserved.`);
    },
    onError: (e: any) => toast.error(e?.message || "Could not update student email"),
  });

  return (
    <Section>
      <div className="space-y-8">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">Admin &amp; Teachers</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Support Tickets &amp; Promo Codes</h1>
        </div>

        {/* Promo Code Creator */}
        <div className="glass-strong rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-lg font-bold">
            <Tag className="h-5 w-5 text-indigo-600" />
            <span>Creator / Teacher Promo Codes</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-4 items-end">
            <div>
              <Label className="text-xs">Promo Code *</Label>
              <Input
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="e.g. RAVIN20"
                className="uppercase"
              />
            </div>
            <div>
              <Label className="text-xs">Discount Type</Label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as "percent" | "flat")}
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="percent">Percent (%)</option>
                <option value="flat">Flat (₹)</option>
              </select>
            </div>
            <div>
              <Label className="text-xs">Value *</Label>
              <Input
                type="number"
                min={1}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <div className="flex-1">
                <Label className="text-xs">Max Uses (opt)</Label>
                <Input
                  type="number"
                  min={1}
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  placeholder="Unlimited"
                />
              </div>
              <Button
                type="button"
                disabled={!promoCode.trim() || createPromoMutation.isPending}
                onClick={() => createPromoMutation.mutate()}
                className="mt-5 gap-1.5"
              >
                <Plus className="h-4 w-4" /> Create
              </Button>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Label className="text-xs font-semibold">Apply Promo Code To:</Label>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-border/60 bg-background px-3 py-1.5 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={allBatches}
                  onChange={(e) => {
                    setAllBatches(e.target.checked);
                    if (e.target.checked) setSelectedBatchIds([]);
                  }}
                />
                All Batches
              </label>
              {!allBatches &&
                (batches as any[]).map((b) => (
                  <label
                    key={b.id}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-border/60 bg-background px-3 py-1.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedBatchIds.includes(b.id)}
                      onChange={(e) => {
                        setSelectedBatchIds((prev) =>
                          e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id),
                        );
                      }}
                    />
                    <span>{b.title}</span>
                  </label>
                ))}
            </div>
          </div>

          <div className="divide-y divide-border/50 pt-2">
            {(promos as any[]).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono font-bold text-indigo-600">{p.code}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.discount_type === "percent" ? `${p.discount_value}% OFF` : `₹${p.discount_value} OFF`}
                    {` · Batches Purchased: ${p.used_count ?? 0}${p.max_uses ? ` / ${p.max_uses} seats` : ""}`}
                    {Array.isArray(p.batch_ids) && p.batch_ids.length > 0
                      ? ` · ${p.batch_ids.length} specific batch(es)`
                      : " · All Batches"}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={p.is_active ? "outline" : "default"}
                  onClick={() => togglePromoMutation.mutate({ id: p.id, is_active: !p.is_active })}
                >
                  {p.is_active ? "Disable" : "Enable"}
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* Recover Student Email (Zero Data Loss) */}
        <div className="glass-strong rounded-3xl p-6 space-y-3">
          <div className="text-base font-bold">Recover / Update Student Email (Keeps All Test Scores &amp; Batches)</div>
          <p className="text-xs text-muted-foreground">
            Updates the email on the student&apos;s existing account UUID so zero CBT scores, ranks, or enrollments are lost.
          </p>
          <div className="grid gap-3 sm:grid-cols-3 items-end">
            <div>
              <Label className="text-xs">Old Lost Email *</Label>
              <Input value={oldEmail} onChange={(e) => setOldEmail(e.target.value)} placeholder="old@gmail.com" />
            </div>
            <div>
              <Label className="text-xs">New Verified Email *</Label>
              <Input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="new@gmail.com" />
            </div>
            <Button
              type="button"
              disabled={!oldEmail.trim() || !newEmail.trim() || recoverEmailMutation.isPending}
              onClick={() => recoverEmailMutation.mutate()}
            >
              {recoverEmailMutation.isPending ? "Updating..." : "Update Email"}
            </Button>
          </div>
        </div>

        {/* Student Activity & Counseling Leads */}
        {(() => {
          const seen = new Set<string>();
          const filteredLeads = (activityLogs as any[]).filter((a) => {
            const titleKey = String(a.target_title || "").trim().toLowerCase();
            if (a.user_id && titleKey && enrolledKeySet.has(`${a.user_id}::${titleKey}`)) {
              return false;
            }
            const dedupeKey = `${String(a.user_email || a.user_id || "").toLowerCase()}::${titleKey}`;
            if (seen.has(dedupeKey)) return false;
            seen.add(dedupeKey);
            return true;
          });
          return (
        <div className="glass-strong rounded-3xl p-6 space-y-3">
          <div className="text-base font-bold">Student Activity &amp; Counseling Leads ({filteredLeads.length})</div>
          <p className="text-xs text-muted-foreground">
            Logged-in students exploring batches they haven't enrolled in yet — call or email them directly for counseling.
          </p>
          <div className="divide-y divide-border/50 max-h-72 overflow-y-auto">
            {filteredLeads.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-bold text-foreground">{a.user_name || "Student"}</span>
                  <span className="text-muted-foreground"> explored </span>
                  <span className="font-semibold text-indigo-600">{a.target_title}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                  {a.user_phone && (
                    <a href={`tel:${a.user_phone}`} className="font-semibold text-emerald-600 hover:underline">
                      📞 {a.user_phone}
                    </a>
                  )}
                  {a.user_email && <span>{a.user_email}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
          );
        })()}

        {/* Support Complaints Management */}
        <div className="glass-strong rounded-3xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-lg font-bold">
              <Ticket className="h-5 w-5 text-amber-600" />
              <span>Student Complaints ({(tickets as any[]).length})</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/support-desk"
                className="inline-flex h-9 items-center rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100"
              >
                Open Care Desk →
              </Link>
              <Input
                value={ticketQuery}
                onChange={(e) => setTicketQuery(e.target.value)}
                placeholder="Track by Ticket ID (SA-CMP-...)"
                className="h-9 w-full sm:w-64 text-xs"
              />
            </div>
          </div>
          {(() => {
            const allTickets = tickets as any[];
            const escalatedCount = allTickets.filter((t) => t.status === "in_review").length;
            const openCount = allTickets.filter((t) => t.status === "open").length;
            const resolvedCount = allTickets.filter((t) => t.status === "resolved").length;
            const filterOptions: { key: "all" | "in_review" | "open" | "resolved"; label: string; count: number; activeCls: string }[] = [
              { key: "all", label: "All", count: allTickets.length, activeCls: "bg-foreground text-background border-foreground" },
              { key: "in_review", label: "Escalated", count: escalatedCount, activeCls: "bg-amber-600 text-white border-amber-600" },
              { key: "open", label: "Open", count: openCount, activeCls: "bg-indigo-600 text-white border-indigo-600" },
              { key: "resolved", label: "Resolved", count: resolvedCount, activeCls: "bg-emerald-600 text-white border-emerald-600" },
            ];
            return (
              <div className="flex flex-wrap items-center gap-2">
                {filterOptions.map((opt) => {
                  const active = ticketStatusFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setTicketStatusFilter(opt.key)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? opt.activeCls
                          : "border-border/70 bg-background/80 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold ${
                          active ? "bg-background/20 text-current" : "bg-muted text-foreground"
                        }`}
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })()}
          <div className="space-y-4">
            {(tickets as any[])
              .filter((t) => {
                if (ticketStatusFilter !== "all" && t.status !== ticketStatusFilter) {
                  return false;
                }
                const q = ticketQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  (t.ticket_code || "").toLowerCase().includes(q) ||
                  (t.user_email || "").toLowerCase().includes(q) ||
                  (t.subject || "").toLowerCase().includes(q)
                );
              })
              .map((t) => (
              <div key={t.id} className="rounded-2xl border border-border/60 bg-background/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-600">{t.ticket_code}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.user_name || "Student"} ({t.user_email}) · {t.category}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold">
                    {t.status === "resolved" ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    ) : t.status === "in_review" ? (
                      <Clock className="h-3 w-3 text-amber-600" />
                    ) : (
                      <AlertCircle className="h-3 w-3 text-indigo-600" />
                    )}
                    {t.status}
                  </span>
                </div>
                <div className="font-semibold text-sm flex flex-wrap items-center gap-2">
                  <span>{t.subject}</span>
                  {String(t.description || "").includes("[REOPENED BY STUDENT]") && (
                    <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      Reopened by Student
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{t.description}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    {
                      label: "Batch Unlocked",
                      text: "Warm greetings from Sarvodaya Adhyeta! Your payment has been verified and your batch is now unlocked. Please refresh My Batches to start learning. Best wishes!",
                    },
                    {
                      label: "Video / CBT Fixed",
                      text: "Greetings from Sarvodaya Adhyeta! We have fixed the playback/test issue on your account. Please refresh the page and continue your preparation smoothly!",
                    },
                    {
                      label: "Need More Info",
                      text: "Greetings from Sarvodaya Adhyeta! We could not resolve this yet. Please share your UTR/screenshot at info.vertexsupport@gmail.com so we can help you immediately.",
                    },
                  ].map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setReplyMap((m) => ({ ...m, [t.id]: tpl.text }))}
                      className="rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      + {tpl.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <Input
                    value={replyMap[t.id] ?? t.admin_reply ?? ""}
                    onChange={(e) => setReplyMap((m) => ({ ...m, [t.id]: e.target.value }))}
                    placeholder="Write reply (or leave blank for auto 40-50 word email)..."
                    className="h-9 text-xs"
                  />
                  <div className="flex gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateTicketMutation.mutate({
                          id: t.id,
                          status: "in_review",
                          admin_reply: replyMap[t.id] ?? t.admin_reply,
                        })
                      }
                    >
                      In Review
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-red-200 text-red-600 hover:bg-red-50"
                      onClick={() =>
                        updateTicketMutation.mutate({
                          id: t.id,
                          status: "not_resolved",
                          admin_reply: replyMap[t.id] ?? t.admin_reply,
                        })
                      }
                    >
                      Not Resolved
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                      onClick={async () => {
                        const msg = (replyMap[t.id] ?? t.admin_reply ?? "").trim();
                        if (!msg) {
                          toast.error("Please select a template or type a message first.");
                          return;
                        }
                        if (!t.user_email) {
                          toast.error("No email found for this student.");
                          return;
                        }
                        try {
                          await sendAdminSupportEmail({
                            data: {
                              toEmail: t.user_email,
                              studentName: t.user_name,
                              subject: `Re: ${t.subject} (${t.ticket_code}) — Sarvodaya Adhyeta`,
                              message: msg,
                              ticketId: t.id,
                            },
                          });
                          qc.invalidateQueries({ queryKey: ["admin-support-tickets"] });
                          toast.success(`Email sent to ${t.user_email}!`);
                        } catch (e: any) {
                          toast.error(e?.message || "Failed to send email");
                        }
                      }}
                    >
                      Send Email
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-slate-300 text-slate-700 hover:bg-slate-100"
                      onClick={() =>
                        updateTicketMutation.mutate({
                          id: t.id,
                          status: "closed",
                          admin_reply: replyMap[t.id] ?? t.admin_reply,
                        })
                      }
                    >
                      Final Close
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        updateTicketMutation.mutate({
                          id: t.id,
                          status: "resolved",
                          admin_reply: replyMap[t.id] ?? t.admin_reply,
                        })
                      }
                    >
                      Resolve
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}
