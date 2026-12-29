import { useState, useMemo } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { listAllSupportTickets, updateSupportTicketStatus } from "@/lib/support-promo.functions";

export const Route = createFileRoute("/_authenticated/support-desk")({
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
    label: "+ Need More Info",
    text: "Thank you for contacting Sarvodaya Adhyeta Support. Please share your 12-digit UPI UTR number and registered mobile number so we can assist you faster.",
  },
];

type StatusFilter = "all" | "open" | "in_review" | "resolved";

function SupportDeskPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<StatusFilter>("open");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["support-desk-tickets"],
    queryFn: async () => (await listAllSupportTickets()) ?? [],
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
        String(t.subject || "").toLowerCase().includes(q)
      );
    });
  }, [tickets, filter, query]);

  const activeTicket = useMemo(
    () => (tickets as any[]).find((t) => t.id === selectedId) || filtered[0] || null,
    [tickets, selectedId, filtered]
  );

  const actionMutation = useMutation({
    mutationFn: async (vars: { id: string; status: string; adminReply?: string }) => {
      await updateSupportTicketStatus({
        data: {
          id: vars.id,
          status: vars.status,
          admin_reply: vars.adminReply,
        } as any,
      });
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["support-desk-tickets"] });
      if (vars.adminReply) setReply("");
      toast.success(`Ticket updated to ${vars.status.replace("_", " ")}`);
    },
    onError: (err: any) => toast.error(err?.message || "Update failed"),
  });

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Bar */}
      <header className="h-14 border-b border-[#E2E8F0] bg-white px-5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-[#2563EB] text-white flex items-center justify-center">
            <Headphones className="h-4 w-4" />
          </div>
          <div>
            <div className="font-display text-sm font-extrabold text-[#1E293B] leading-none">
              Sarvodaya Support Desk
            </div>
            <div className="text-[10px] font-medium text-[#475569] mt-0.5">
              Restricted Agent Workspace · Destructive &amp; refund actions require Main Admin approval
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
          <Lock className="h-3 w-3" /> Safe Agent Mode
        </span>
      </header>

      {/* 3-Pane CRM Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[300px_1fr_290px] overflow-hidden">
        {/* Left Pane: Ticket Queue */}
        <aside className="border-r border-[#E2E8F0] bg-white flex flex-col overflow-hidden">
          <div className="p-3 border-b border-[#E2E8F0] space-y-2.5">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search SA-CMP-... or email"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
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
                      isSelected ? "bg-blue-50/70 border-l-2 border-l-[#2563EB]" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold text-[#2563EB]">
                        {t.ticket_id || "TICKET"}
                      </span>
                      <span className="text-[10px] font-semibold uppercase text-slate-500">
                        {t.status || "open"}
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

        {/* Center Pane: Conversation & Reply */}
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
                    {activeTicket.ticket_id}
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

              {/* Quick Templates */}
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

              {/* Reply Composer */}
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
                    onClick={() =>
                      actionMutation.mutate({
                        id: activeTicket.id,
                        status: "in_review",
                      })
                    }
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100 transition"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Request Main Admin Approval
                  </button>
                  <div className="flex items-center gap-2">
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
                      <Send className="h-3.5 w-3.5" />
                      Send Reply &amp; Resolve
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </main>

        {/* Right Pane: Read-Only Student Context */}
        <aside className="border-l border-[#E2E8F0] bg-white p-5 space-y-4 overflow-y-auto">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Student Context (Read-Only)
          </div>
          {!activeTicket ? (
            <div className="text-xs text-slate-500">No ticket selected.</div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2 text-[#1E293B] font-bold">
                <User className="h-4 w-4 text-slate-400" />
                <span>{activeTicket.user_name || "Student"}</span>
              </div>
              <div className="flex items-center gap-2 text-[#475569]">
                <Mail className="h-4 w-4 text-slate-400" />
                <span className="truncate">{activeTicket.user_email || "—"}</span>
              </div>
              {activeTicket.user_phone && (
                <div className="flex items-center gap-2 text-[#475569]">
                  <Phone className="h-4 w-4 text-slate-400" />
                  <span>{activeTicket.user_phone}</span>
                </div>
              )}
              <div className="pt-3 border-t border-slate-100 rounded-xl bg-amber-50/70 border border-amber-200 p-3 text-[11px] text-amber-900">
                <strong>Policy Reminder:</strong> For refunds, batch swaps, or email recovery, click{" "}
                <strong>Request Main Admin Approval</strong> — never perform unverified account changes.
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
