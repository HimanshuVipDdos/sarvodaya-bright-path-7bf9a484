import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  LifeBuoy,
  ChevronDown,
  ChevronUp,
  Ticket,
  CheckCircle2,
  Clock,
  Search,
  Copy,
  Send,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { reopenSupportTicket } from "@/lib/support-promo.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSupportTicket, getMySupportTickets } from "@/lib/support-promo.functions";

const FAQ_ITEMS = [
  {
    q: "Batch not unlocked after UPI payment?",
    a: "After submitting your 12-digit UTR number, verification usually takes 5–15 minutes. Check 'My Batches' or refresh the page. If it's been over 30 minutes, submit a complaint below with your UTR.",
  },
  {
    q: "Video lecture or Live class not playing / buffering?",
    a: "Check your internet connection, try switching video quality (720p/480p), or click 'Direct Stream' if available. Clearing browser cache or reloading also resolves most playback issues.",
  },
  {
    q: "CBT Mock Test or Rank not showing?",
    a: "Some scheduled CBT tests publish results after the admin release window closes. Once published, your full scorecard, AIR, and solutions appear in your Test Series dashboard.",
  },
  {
    q: "Notes or DPP PDF not downloading?",
    a: "Ensure pop-ups/downloads are allowed in your browser for sarvodayadhyeta.online, or try opening the PDF in a new tab.",
  },
  {
    q: "Promo code not applying at checkout?",
    a: "Make sure you type the promo code in UPPERCASE without extra spaces. Some creator codes have a usage limit or expiry date.",
  },
  {
    q: "Paid twice or transaction failed during UPI payment?",
    a: "Keep your 12-digit UTR/reference number ready and raise a complaint below or email info.vertexsupport@gmail.com. Verified duplicate payments are refunded within 5–7 business days.",
  },
  {
    q: "How to switch my exam goal (JEE Main / UP Police / SSC)?",
    a: "Go to Test Series or Practice and use the 'Select Your Exam' bar at the top to filter only your target exam's papers.",
  },
  {
    q: "How do I update my name or mobile number?",
    a: "You can update your Full Name and Mobile Number right above on this My Profile page and click 'Save changes'.",
  },
];

export function SupportCenter({
  userId,
  userEmail,
  userName,
}: {
  userId: string;
  userEmail: string;
  userName?: string;
}) {
  const qc = useQueryClient();
  const [supportOpen, setSupportOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [faqHelpful, setFaqHelpful] = useState<Record<number, "yes" | "no">>({});
  const needsComplaint = Object.values(faqHelpful).includes("no");
  const [showComplaintForm, setShowComplaintForm] = useState(false);
  const [category, setCategory] = useState("Payment / Batch");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [trackQuery, setTrackQuery] = useState("");
  const [latestTicketCode, setLatestTicketCode] = useState<string | null>(null);

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["my-support-tickets", userId],
    queryFn: () => getMySupportTickets({ data: { userId } }),
    enabled: Boolean(userId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createSupportTicket({
        data: {
          userId,
          userEmail,
          userName,
          category,
          subject,
          description,
        },
      }),
    onSuccess: (created: any) => {
      setLatestTicketCode(created.ticket_code);
      setSubject("");
      setDescription("");
      setShowComplaintForm(false);
      qc.invalidateQueries({ queryKey: ["my-support-tickets", userId] });
      toast.success(`Complaint registered! Ticket ID: ${created.ticket_code}`);
    },
    onError: (e: any) => toast.error(e?.message || "Could not submit complaint."),
  });

  const filteredTickets = trackQuery.trim()
    ? (tickets as any[]).filter((t) =>
        t.ticket_code.toLowerCase().includes(trackQuery.trim().toLowerCase()) ||
        t.subject.toLowerCase().includes(trackQuery.trim().toLowerCase()),
      )
    : (tickets as any[]);

  const statusBadge = (status: string) => {
    if (status === "resolved") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3 w-3" /> Resolved
        </span>
      );
    }
    if (status === "in_review") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
          <Clock className="h-3 w-3" /> In Review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
        <AlertCircle className="h-3 w-3" /> Open
      </span>
    );
  };

  return (
    <div className="mt-6 space-y-6">
      {/* Compact Support & Check Ticket Status Bar */}
      <div className="glass-strong rounded-2xl px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
            <LifeBuoy className="h-4 w-4 text-indigo-600" />
            <span>Help &amp; Support</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={supportOpen ? "default" : "outline"}
              onClick={() => setSupportOpen((v) => !v)}
              className="gap-1.5 rounded-xl text-xs"
            >
              <LifeBuoy className="h-3.5 w-3.5" />
              {supportOpen ? "Hide Support" : "Need Support"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={trackerOpen ? "default" : "outline"}
              onClick={() => setTrackerOpen((v) => !v)}
              className="gap-1.5 rounded-xl text-xs"
            >
              <Ticket className="h-3.5 w-3.5" />
              Check Your Ticket Status
            </Button>
          </div>
        </div>

        {supportOpen && (
          <div className="mt-6 space-y-3 border-t border-border/60 pt-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Common Questions
            </div>
            {FAQ_ITEMS.map((item, idx) => (
              <div key={item.q} className="rounded-2xl border border-border/60 bg-background/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted/40 transition"
                >
                  <span>{item.q}</span>
                  {openFaq === idx ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                </button>
                <AnimatePresence initial={false}>
                  {openFaq === idx && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                      className="overflow-hidden border-t border-border/40"
                    >
                      <div className="px-4 py-3 text-xs leading-relaxed text-muted-foreground space-y-3">
                        <p>{item.a}</p>
                        <div className="flex items-center gap-2 pt-2 border-t border-border/30">
                          {faqHelpful[idx] === "yes" ? (
                            <span className="text-[11px] font-semibold text-emerald-600">Glad that helped!</span>
                          ) : faqHelpful[idx] === "no" ? (
                            <span className="text-[11px] font-semibold text-amber-700">Got it — you can raise a ticket below.</span>
                          ) : (
                            <>
                              <span className="text-[11px] font-medium text-muted-foreground">Was this helpful?</span>
                              <button
                                type="button"
                                onClick={() => setFaqHelpful((p) => ({ ...p, [idx]: "yes" }))}
                                className="cursor-pointer rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 transition"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setFaqHelpful((p) => ({ ...p, [idx]: "no" }))}
                                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700 transition"
                              >
                                No
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}

            {/* Final Step: Make a Complaint (shown only after marking an FAQ not helpful) */}
            <AnimatePresence>
              {(needsComplaint || showComplaintForm) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="text-sm font-bold text-foreground">Still didn&apos;t solve your issue?</div>
                  <div className="text-xs text-muted-foreground">
                    Raise a direct complaint to our Admin team and get an instant Ticket ID.
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowComplaintForm((v) => !v)}
                  className="shrink-0 gap-2 border-amber-500/40 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
                >
                  <Ticket className="h-4 w-4" />
                  {showComplaintForm ? "Close Form" : "Make a Complaint"}
                </Button>
              </motion.div>
              )}
            </AnimatePresence>

            {showComplaintForm && (
              <div className="mt-4 space-y-4 rounded-2xl border border-border/60 bg-background/80 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="mb-1.5 block text-xs">Category</Label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                    >
                      <option value="Payment / Batch">Payment / Batch</option>
                      <option value="Video / Live Class">Video / Live Class</option>
                      <option value="CBT / Test Series">CBT / Test Series</option>
                      <option value="Notes / PDF">Notes / PDF</option>
                      <option value="Account / Other">Account / Other</option>
                    </select>
                  </div>
                  <div>
                    <Label className="mb-1.5 block text-xs">Subject *</Label>
                    <Input
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Short summary of your issue"
                      maxLength={120}
                    />
                  </div>
                </div>
                <div>
                  <Label className="mb-1.5 block text-xs">Describe your issue *</Label>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Include batch name, UTR number, or test name if applicable..."
                    rows={3}
                    maxLength={1000}
                  />
                </div>
                <Button
                  type="button"
                  disabled={!subject.trim() || !description.trim() || createMutation.isPending}
                  onClick={() => createMutation.mutate()}
                  className="gap-2 rounded-xl"
                >
                  <Send className="h-4 w-4" />
                  {createMutation.isPending ? "Generating Ticket ID..." : "Get Your Ticket ID"}
                </Button>
              </div>
            )}
          </div>
        )}

        {latestTicketCode && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="text-xs sm:text-sm text-emerald-800 dark:text-emerald-200">
              Your Ticket ID is <strong className="font-mono text-sm">{latestTicketCode}</strong>. Track its live status below.
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(latestTicketCode);
                toast.success("Ticket ID copied!");
              }}
              className="gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" /> Copy ID
            </Button>
          </div>
        )}
      </div>

      {/* Live Ticket Tracking List */}
      {(trackerOpen || latestTicketCode || trackQuery.trim().length > 0) && (
      <div className="glass-strong rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-foreground">My Complaints &amp; Ticket Tracking</h3>
            <p className="text-xs text-muted-foreground">Track real-time resolution status of your tickets.</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={trackQuery}
              onChange={(e) => setTrackQuery(e.target.value)}
              placeholder="Track by Ticket ID (SA-CMP-...)"
              className="pl-8 h-9 text-xs"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="text-xs text-muted-foreground py-4">Loading your tickets...</div>
        ) : filteredTickets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border/70 p-6 text-center text-xs text-muted-foreground">
            No complaints found. Use &ldquo;Need Support&rdquo; above if you ever need help.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTickets.map((t: any) => (
              <div key={t.id} className="rounded-2xl border border-border/60 bg-background/70 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {t.ticket_code}
                    </span>
                    <span className="rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      {t.category}
                    </span>
                  </div>
                  {statusBadge(t.status)}
                </div>
                <div className="text-sm font-semibold text-foreground">{t.subject}</div>
                <p className="text-xs text-muted-foreground">{t.description}</p>
                <div className={`rounded-xl px-3 py-2 text-xs ${t.status === "not_resolved" ? "bg-red-500/10 text-red-700 dark:text-red-400 font-medium" : "bg-muted/50 text-foreground"}`}>
                  {t.status === "resolved"
                    ? "✅ Resolved: Your issue has been resolved by our support team."
                    : t.status === "not_resolved"
                      ? "❌ Not Resolved: This complaint could not be resolved. Please check the admin reply or contact info.vertexsupport@gmail.com."
                      : t.status === "in_review"
                        ? "⏳ In Review: Our Admin team is currently checking your complaint."
                        : "📩 Open: Complaint received. Our team will review it shortly."}
                </div>
                {/* Courier-Style 4-Step Delivery Tracker */}
                <div className="pt-3">
                  <div className="relative flex items-start justify-between">
                    <div className="absolute left-4 right-4 top-3.5 h-0.5 bg-muted" />
                    <div
                      className={`absolute left-4 top-3.5 h-0.5 transition-all duration-300 ${
                        t.status === "not_resolved" ? "bg-red-500" : "bg-emerald-500"
                      }`}
                      style={{
                        width:
                          t.status === "resolved" || t.status === "not_resolved"
                            ? "calc(100% - 2rem)"
                            : t.status === "in_review"
                              ? "calc(66% - 1rem)"
                              : "calc(33% - 0.5rem)",
                      }}
                    />
                    {[
                      { label: "Submitted", done: true, failed: false },
                      { label: "Assigned", done: true, failed: false },
                      {
                        label: "In Review",
                        done: t.status === "in_review" || t.status === "resolved",
                        failed: t.status === "not_resolved",
                      },
                      {
                        label: t.status === "not_resolved" ? "Not Resolved" : "Resolved",
                        done: t.status === "resolved",
                        failed: t.status === "not_resolved",
                      },
                    ].map((step) => (
                      <div key={step.label} className="relative z-10 flex flex-col items-center text-center w-1/4">
                        <div
                          className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] font-bold transition ${
                            step.failed
                              ? "border-red-500 bg-red-500 text-white shadow-xs"
                              : step.done
                                ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                                : "border-border bg-background text-muted-foreground"
                          }`}
                        >
                          {step.failed ? "✕" : step.done ? "✓" : "•"}
                        </div>
                        <span
                          className={`mt-1.5 text-[10px] font-semibold ${
                            step.failed
                              ? "text-red-600 dark:text-red-400"
                              : step.done
                                ? "text-foreground"
                                : "text-muted-foreground"
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                {t.admin_reply && (
                  <div className="mt-2 rounded-xl bg-indigo-500/10 p-3 text-xs text-foreground">
                    <strong className="text-indigo-600 dark:text-indigo-400">Admin Reply:</strong> {t.admin_reply}
                  </div>
                )}
                {t.status === "not_resolved" && (
                  <div className="pt-2 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-red-300 text-red-700 hover:bg-red-50 text-xs"
                      onClick={async () => {
                        try {
                          await reopenSupportTicket({ data: { id: t.id } });
                          toast.success("Ticket reopened! Our team will review it again.");
                          qc.invalidateQueries({ queryKey: ["my-support-tickets"] });
                        } catch (e: any) {
                          toast.error(e?.message || "Could not reopen ticket");
                        }
                      }}
                    >
                      Reopen Ticket
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
