import { useState, useMemo } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Headphones,
  Search,
  Send,
  ShieldAlert,
  Clock,
  CheckCircle2,
  User,
  Phone,
  Mail,
  Lock,
  BookOpen,
  Users,
  Scale,
  Ban,
  Check,
  ExternalLink,
  Award,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  listAllSupportTickets,
  updateSupportTicketStatus,
  listStudentActivityLogs,
  sendAdminSupportEmail,
} from "@/lib/support-promo.functions";

export const Route = createFileRoute("/_authenticated/support-desk")({
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    let user = sessionData?.session?.user ?? null;
    if (!user) {
      const { data } = await supabase.auth.getUser();
      user = data?.user ?? null;
    }
    if (!user) throw redirect({ to: "/auth" });
    try {
      const { getMyAdminStatus } = await import("@/lib/admin-team.functions");
      const status = await getMyAdminStatus();
      if (!status?.isAdmin) {
        throw redirect({ to: "/dashboard" });
      }
    } catch (err) {
      if (err && typeof err === "object" && "options" in err) throw err;
      throw redirect({ to: "/dashboard" });
    }
  },
  component: SupportDeskPage,
});

const QUICK_REPLIES = [
  {
    label: "+ Batch Unlocked",
    text: "Warm greetings from Sarvodaya Adhyeta! Your payment has been verified and your batch access is now unlocked. Please refresh My Batches to begin.",
  },
  {
    label: "+ Video / CBT Fixed",
    text: "Greetings from Sarvodaya Adhyeta! We have refreshed your account session. Please clear your browser cache and retry the lecture/test.",
  },
  {
    label: "+ Need UTR / Info",
    text: "Thank you for contacting Sarvodaya Adhyeta Support. Please share your 12-digit UPI UTR number and registered mobile number so we can assist you faster.",
  },
  {
    label: "+ Escalated to Main Admin",
    text: "We have escalated your request to our Senior Admin team for verification. You will receive an update shortly on your registered email.",
  },
];

type DeskTab = "tickets" | "leads" | "performance" | "rules";
type StatusFilter = "all" | "open" | "in_review" | "resolved";

function SupportDeskPage() {
  const qc = useQueryClient();
  const [deskTab, setDeskTab] = useState<DeskTab>("tickets");
  const [filter, setFilter] = useState<StatusFilter>("open");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["support-desk-tickets"],
    queryFn: async () => (await listAllSupportTickets()) ?? [],
  });

  const { data: activityLogs = [] } = useQuery({
    queryKey: ["support-desk-leads"],
    queryFn: async () => (await listStudentActivityLogs()) ?? [],
    enabled: deskTab === "leads",
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (tickets as any[]).filter((t) => {
      const status = String(t.status || "open").toLowerCase();
      if (filter !== "all" && status !== filter) return false;
      if (!q) return true;
      return (
        String(t.ticket_id || "").toLowerCase().includes(q) ||
        String(t.user_email || "").toLowerCase().includes(q) ||
        String(t.subject || "").toLowerCase().includes(q) ||
        String(t.user_phone || "").toLowerCase().includes(q)
      );
    });
  }, [tickets, filter, query]);

  const activeTicket = useMemo(
    () => (tickets as any[]).find((t) => t.id === selectedId) || filtered[0] || null,
    [tickets, selectedId, filtered]
  );

  // Fetch detailed student context (profile + enrolled batches) for the active ticket
  const { data: studentDetail } = useQuery({
    queryKey: ["support-desk-student", activeTicket?.user_email],
    enabled: Boolean(activeTicket?.user_email),
    queryFn: async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone")
        .ilike("email", activeTicket.user_email)
        .maybeSingle();
      if (!profile?.id) return null;
      const { data: enrollments } = await supabase
        .from("enrollments")
        .select("id, status, batch:batches(title)")
        .eq("user_id", profile.id);
      return { profile, enrollments: (enrollments as any[]) ?? [] };
    },
  });

  const actionMutation = useMutation({
    mutationFn: async (vars: { id: string; status: string; adminReply?: string }) => {
      await updateSupportTicketStatus({
        data: {
          id: vars.id,
          status: vars.status,
          admin_reply: vars.adminReply,
        } as any,
      });
      if (vars.adminReply && activeTicket?.user_email) {
        const ticketCode = activeTicket.ticket_id ? `[${activeTicket.ticket_id}] ` : "";
        await sendAdminSupportEmail({
          data: {
            toEmail: activeTicket.user_email,
            studentName: studentDetail?.profile?.full_name || activeTicket.user_name || "Aspirant",
            subject: `Update on your support request ${ticketCode}— ${activeTicket.subject || "Sarvodaya Adhyeta"}`,
            message: vars.adminReply,
            ticketId: activeTicket.id,
          },
        });
      }
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["support-desk-tickets"] });
      if (vars.adminReply) {
        setReply("");
        toast.success("Reply saved & warm email sent to student!");
      } else {
        toast.success(`Ticket updated to ${vars.status.replace("_", " ")}`);
      }
    },
    onError: (err: any) => toast.error(err?.message || "Update failed"),
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Standalone Top Header (NO student sidebar) */}
      <header className="h-16 border-b border-[#E2E8F0] bg-[#0F172A] text-white px-5 flex items-center justify-between shrink-0 gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-[#2563EB] flex items-center justify-center shrink-0">
            <Headphones className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-extrabold tracking-tight truncate">
              Sarvodaya Care Desk
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              Customer Care CRM · Read-only protection enabled
            </div>
          </div>
        </div>

        {/* Workspace Tabs */}
        <nav className="flex items-center gap-1 bg-white/10 p-1 rounded-xl">
          {[
            { id: "tickets" as DeskTab, label: "Tickets", icon: Headphones },
            { id: "leads" as DeskTab, label: "Counseling Leads", icon: Users },
            { id: "performance" as DeskTab, label: "QA & Incentives", icon: Award },
            { id: "rules" as DeskTab, label: "Rules & Policy", icon: Scale },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = deskTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDeskTab(tab.id)}
                className={`cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  active ? "bg-white text-slate-900 shadow-xs" : "text-slate-300 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300 shrink-0">
          <Lock className="h-3 w-3" /> Safe Agent Mode
        </span>
      </header>

      <AnimatePresence mode="wait">
        {deskTab === "tickets" && (
          <motion.div
            key="tickets"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="flex-1 grid grid-cols-1 lg:grid-cols-[310px_1fr_310px] overflow-hidden"
          >
            {/* Left Pane: Ticket Queue */}
            <aside className="border-r border-[#E2E8F0] bg-white flex flex-col overflow-hidden">
              <div className="p-3 border-b border-[#E2E8F0] space-y-2.5">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ticket ID, email, or phone..."
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-8 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div className="flex gap-1">
                  {(["open", "in_review", "resolved", "all"] as StatusFilter[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setFilter(s)}
                      className={`flex-1 cursor-pointer rounded-lg py-1 text-[10px] font-bold uppercase tracking-wide transition ${
                        filter === s
                          ? "bg-[#2563EB] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {s.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
                {isLoading ? (
                  <div className="p-4 text-xs text-slate-500">Loading tickets...</div>
                ) : filtered.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">No tickets in this queue.</div>
                ) : (
                  filtered.map((t: any) => {
                    const isSelected = activeTicket?.id === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedId(t.id)}
                        className={`w-full cursor-pointer text-left p-3.5 transition ${
                          isSelected ? "bg-blue-50/80 border-l-2 border-l-[#2563EB]" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold text-[#2563EB]">
                            {t.ticket_id || "TICKET"}
                          </span>
                          <span className="text-[10px] font-semibold uppercase text-slate-500">
                            {String(t.status || "open").replace("_", " ")}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#1E293B] truncate mt-1">
                          {t.subject || "Student Issue"}
                        </div>
                        <div className="text-[11px] text-[#475569] truncate mt-0.5">
                          {t.user_name || t.user_email || "Student"}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Center Pane: Ticket Detail & Reply */}
            <main className="flex flex-col p-5 overflow-y-auto space-y-4">
              {!activeTicket ? (
                <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                  Select a ticket from the queue to assist the student.
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#2563EB]">
                        {activeTicket.ticket_id || "TICKET"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        {activeTicket.status === "resolved" ? (
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Clock className="h-3 w-3 text-amber-600" />
                        )}
                        {String(activeTicket.status || "open").replace("_", " ")}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-extrabold text-[#1E293B]">
                      {activeTicket.subject}
                    </h2>
                    <p className="text-sm text-[#475569] leading-relaxed whitespace-pre-wrap">
                      {activeTicket.message || activeTicket.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {QUICK_REPLIES.map((qr) => (
                      <button
                        key={qr.label}
                        type="button"
                        onClick={() => setReply(qr.text)}
                        className="cursor-pointer rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 transition"
                      >
                        {qr.label}
                      </button>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3 shadow-2xs">
                    <textarea
                      rows={4}
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="Write a helpful reply to the student..."
                      className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={actionMutation.isPending}
                        onClick={() =>
                          actionMutation.mutate({
                            id: activeTicket.id,
                            status: "in_review",
                            adminReply: reply.trim() || undefined,
                          })
                        }
                        className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-40 transition"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Escalate to Main Admin
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={!reply.trim() || actionMutation.isPending}
                          onClick={() =>
                            actionMutation.mutate({
                              id: activeTicket.id,
                              status: activeTicket.status === "in_review" ? "in_review" : "open",
                              adminReply: reply.trim(),
                            })
                          }
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2 text-xs font-bold disabled:opacity-40 transition"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Send Reply (Keep Open)
                        </button>
                        <button
                          type="button"
                          disabled={!reply.trim() || actionMutation.isPending}
                          onClick={() =>
                            actionMutation.mutate({
                              id: activeTicket.id,
                              status: "resolved",
                              adminReply: reply.trim(),
                            })
                          }
                          className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-40 transition"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Send &amp; Resolve
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </main>

            {/* Right Pane: Detailed Student Context (Read-Only) */}
            <aside className="border-l border-[#E2E8F0] bg-white p-5 space-y-4 overflow-y-auto">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Student Context (Read-Only)
              </div>
              {!activeTicket ? (
                <div className="text-xs text-slate-500">No ticket selected.</div>
              ) : (
                <div className="space-y-4 text-xs">
                  <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                    <div className="flex items-center gap-2 text-[#1E293B] font-bold text-sm">
                      <User className="h-4 w-4 text-[#2563EB]" />
                      <span className="truncate">
                        {studentDetail?.profile?.full_name || activeTicket.user_name || "Student"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[#475569]">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      <span className="truncate">
                        {studentDetail?.profile?.email || activeTicket.user_email || "—"}
                      </span>
                    </div>
                    {(studentDetail?.profile?.phone || activeTicket.user_phone) && (
                      <a
                        href={`tel:${studentDetail?.profile?.phone || activeTicket.user_phone}`}
                        className="flex items-center gap-2 font-bold text-emerald-700 hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>{studentDetail?.profile?.phone || activeTicket.user_phone}</span>
                      </a>
                    )}
                  </div>

                  {/* Enrolled Batches */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <BookOpen className="h-3.5 w-3.5" />
                      Enrolled Batches ({studentDetail?.enrollments?.length ?? 0})
                    </div>
                    {!studentDetail?.enrollments?.length ? (
                      <div className="text-[11px] text-slate-400">No batches enrolled yet.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {studentDetail.enrollments.map((en: any) => {
                          const b = Array.isArray(en.batch) ? en.batch[0] : en.batch;
                          return (
                            <div
                              key={en.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2"
                            >
                              <span className="font-semibold text-[#1E293B] truncate">
                                {b?.title || "Batch"}
                              </span>
                              <span className="text-[10px] font-bold uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                {en.status || "active"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 leading-relaxed">
                    <strong>Strict Policy:</strong> Refunds, batch swaps, and email changes require{" "}
                    <strong>Main Admin Approval</strong>. Always click the escalation button.
                  </div>
                </div>
              )}
            </aside>
          </motion.div>
        )}

        {deskTab === "leads" && (
          <motion.div
            key="leads"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="flex-1 p-6 max-w-5xl w-full mx-auto space-y-4 overflow-y-auto"
          >
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#1E293B]">
                Counseling Leads (Batch Explorers)
              </h2>
              <p className="text-xs text-[#475569]">
                Students who explored batches — call or email directly for helpful guidance.
              </p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-white divide-y divide-slate-100 overflow-hidden shadow-2xs">
              {(activityLogs as any[]).length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No leads recorded yet.</div>
              ) : (
                (activityLogs as any[]).map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-slate-50 transition text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#1E293B]">{a.user_name || "Student"}</span>
                      <span className="text-[#475569]"> explored </span>
                      <span className="font-semibold text-[#2563EB]">{a.target_title}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {a.user_phone && (
                        <a
                          href={`tel:${a.user_phone}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          <Phone className="h-3 w-3" /> Call {a.user_phone}
                        </a>
                      )}
                      {a.user_email && (
                        <a
                          href={`mailto:${a.user_email}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          <ExternalLink className="h-3 w-3" /> Email
                        </a>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}

        {deskTab === "performance" && (() => {
          const all = tickets as any[];
          const openCount = all.filter((t) => String(t.status || "open").toLowerCase() === "open").length;
          const reviewCount = all.filter((t) => String(t.status || "").toLowerCase() === "in_review").length;
          const resolvedCount = all.filter((t) => String(t.status || "").toLowerCase() === "resolved").length;
          const resRate = all.length > 0 ? Math.round((resolvedCount / all.length) * 100) : 0;
          return (
            <motion.div
              key="performance"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="flex-1 p-6 max-w-5xl w-full mx-auto space-y-5 overflow-y-auto"
            >
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#1E293B]">
                  Agent QA, Behavior &amp; Incentive Overview
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Live ticket metrics + official quality standards used by Main Admin for monthly reviews &amp; incentives.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Open Queue</div>
                  <div className="font-display text-3xl font-extrabold text-amber-600 mt-1 tabular-nums">{openCount}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Target SLA: &lt; 2 hrs</div>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Escalated</div>
                  <div className="font-display text-3xl font-extrabold text-indigo-600 mt-1 tabular-nums">{reviewCount}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Awaiting Main Admin</div>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Resolved</div>
                  <div className="font-display text-3xl font-extrabold text-emerald-600 mt-1 tabular-nums">{resolvedCount}</div>
                  <div className="text-xs text-slate-500 mt-0.5">Out of {all.length} total</div>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Resolution Rate</div>
                  <div className="font-display text-3xl font-extrabold text-[#2563EB] mt-1 tabular-nums">{resRate}%</div>
                  <div className="text-xs text-slate-500 mt-0.5">Goal: ≥ 90%</div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5">
                  <h3 className="font-bold text-sm text-[#1E293B]">QA &amp; Behavior Rubric (100 pts)</h3>
                  <ul className="space-y-1.5 text-xs text-[#475569]">
                    <li>• <strong>Empathy &amp; Polite Tone</strong> — 30 pts</li>
                    <li>• <strong>Policy Compliance</strong> (No unauthorized edits) — 30 pts</li>
                    <li>• <strong>Response Speed (FRT &lt; 15 min)</strong> — 20 pts</li>
                    <li>• <strong>First-Contact Accuracy</strong> — 20 pts</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-2.5">
                  <h3 className="font-bold text-sm text-indigo-950">Salary &amp; Incentive Policy (Admin Controlled)</h3>
                  <ul className="space-y-1.5 text-xs text-indigo-900">
                    <li>• Base salary is processed directly by <strong>Main Admin</strong> via verified email statements.</li>
                    <li>• Performance incentives require <strong>≥ 90% Resolution Rate</strong> &amp; <strong>0 policy violations</strong>.</li>
                    <li>• Reopened tickets and escalations are audited weekly by Main Admin.</li>
                  </ul>
                </div>
              </div>
            </motion.div>
          );
        })()}

        {deskTab === "rules" && (
          <motion.div
            key="rules"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="flex-1 p-6 max-w-4xl w-full mx-auto space-y-5 overflow-y-auto"
          >
            <div>
              <h2 className="font-display text-2xl font-extrabold text-[#1E293B]">
                Customer Care Rules &amp; Compliance Policy
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                Har support agent ke liye yeh rules mandatory aur system-enforced hain.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-3">
                <div className="flex items-center gap-2 font-bold text-emerald-800 text-sm">
                  <Check className="h-4 w-4" /> Allowed Actions (Agent Can Do)
                </div>
                <ul className="space-y-2 text-xs text-emerald-950 list-disc pl-4">
                  <li>View &amp; search tickets by Ticket ID, email, or phone.</li>
                  <li>Send polite replies using approved quick templates.</li>
                  <li>View student profile &amp; enrolled batches (Read-Only).</li>
                  <li>Call counseling leads who explored batches.</li>
                  <li>Escalate sensitive requests to Main Admin Approval.</li>
                </ul>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 space-y-3">
                <div className="flex items-center gap-2 font-bold text-rose-800 text-sm">
                  <Ban className="h-4 w-4" /> Strictly Blocked (Main Admin Only)
                </div>
                <ul className="space-y-2 text-xs text-rose-950 list-disc pl-4">
                  <li>Changing student email or password without Video KYC + UTR.</li>
                  <li>Issuing refunds or swapping batches without Main Admin approval.</li>
                  <li>Deleting tickets, modifying prices, or editing batches.</li>
                  <li>Toggling Maintenance Mode or publishing site updates.</li>
                  <li>Sharing any student&apos;s phone/email outside official support.</li>
                </ul>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
