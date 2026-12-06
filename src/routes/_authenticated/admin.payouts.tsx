import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Wallet,
  CheckCircle2,
  Clock,
  IndianRupee,
  ArrowLeft,
  BookOpen,
  Users,
  BadgeCheck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  getMyTeacherWallet,
  listAllTeacherPayouts,
  markTeacherPayoutPaid,
} from "@/lib/teacher-earnings.functions";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/admin/payouts")({
  component: PayoutsPage,
});

function PayoutsPage() {
  const qc = useQueryClient();
  const [payingTeacher, setPayingTeacher] = useState<{
    userId: string;
    name: string;
    amount: number;
  } | null>(null);
  const [utrRef, setUtrRef] = useState("");
  const [payoutFilter, setPayoutFilter] = useState<"all" | "pending" | "paid">("all");

  const { data: roleInfo } = useQuery({
    queryKey: ["my-role-flags"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id;
      if (!uid) return { isAdmin: false, isTeacher: false };
      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", uid);
      const roleNames = (roles ?? []).map((r: { role: string }) => r.role);
      return {
        isAdmin: roleNames.includes("admin"),
        isTeacher: roleNames.includes("teacher"),
      };
    },
  });

  const isAdmin = roleInfo?.isAdmin ?? false;

  const { data: wallet, isLoading: walletLoading } = useQuery({
    queryKey: ["teacher", "my-wallet"],
    queryFn: () => getMyTeacherWallet(),
  });

  const { data: allPayouts = [], isLoading: adminLoading } = useQuery({
    queryKey: ["admin", "all-teacher-payouts"],
    queryFn: () => listAllTeacherPayouts(),
    enabled: isAdmin,
  });

  const payMutation = useMutation({
    mutationFn: (vars: { teacherUserId: string; utrReference: string }) =>
      markTeacherPayoutPaid({ data: vars }),
    onSuccess: () => {
      toast.success("Payout marked as Paid with UTR reference");
      setPayingTeacher(null);
      setUtrRef("");
      qc.invalidateQueries({ queryKey: ["admin", "all-teacher-payouts"] });
      qc.invalidateQueries({ queryKey: ["teacher", "my-wallet"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update payout"),
  });

  const roundInr = (val: number) => Math.round(val * 100) / 100;

  // Group allPayouts by teacher for Founder Payout Manager
  const teacherSummaries = Array.from(
    (allPayouts as any[])
      .reduce((map: Map<string, any>, row: any) => {
        const key = String(row.teacher_user_id);
        const cur = map.get(key) ?? {
          teacher_user_id: key,
          teacher_name: row.teacher_name || "Teacher",
          total_earned: 0,
          pending_amount: 0,
          paid_amount: 0,
          entries: 0,
        };
        const amt = Number(row.earned_amount_inr) || 0;
        cur.total_earned = roundInr(cur.total_earned + amt);
        cur.entries += 1;
        if (row.payout_status === "paid") cur.paid_amount = roundInr(cur.paid_amount + amt);
        else cur.pending_amount = roundInr(cur.pending_amount + amt);
        map.set(key, cur);
        return map;
      }, new Map<string, any>())
      .values(),
  ).filter((t: any) => {
    if (payoutFilter === "pending") return t.pending_amount > 0;
    if (payoutFilter === "paid") return t.paid_amount > 0 && t.pending_amount === 0;
    return true;
  });

  const filteredLedger = (wallet?.ledger ?? []).filter((row: any) => {
    if (payoutFilter === "all") return true;
    return row.payout_status === payoutFilter;
  });

  return (
    <Section>
      <Link
        to="/admin"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Control Panel
      </Link>

      <div className="mt-4 mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600">
            {isAdmin ? "Founder Payout Manager & Personal Wallet" : "Teacher Earnings & Wallet"}
          </div>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">
            {isAdmin ? "Teacher Payouts & Revenue Split" : "My Teacher Wallet"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isAdmin
              ? "Review pending faculty revenue shares and mark payouts as Paid with UTR references."
              : "Track your assigned batches, student enrollments, and transparent revenue share payouts."}
          </p>
        </div>
      </div>

      {/* PERSONAL TEACHER WALLET (3 Summary Cards) */}
      <div className="grid gap-4 sm:grid-cols-3 mb-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Earned
            </span>
            <Wallet className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="mt-3 text-3xl font-extrabold text-slate-900">
            ₹{(wallet?.totalEarned ?? 0).toLocaleString("en-IN")}
          </div>
          <p className="mt-1 text-xs text-slate-500">Your cumulative revenue share</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-6 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Pending Payout
            </span>
            <Clock className="h-5 w-5 text-amber-600" />
          </div>
          <div className="mt-3 text-3xl font-extrabold text-amber-900">
            ₹{(wallet?.pendingPayout ?? 0).toLocaleString("en-IN")}
          </div>
          <p className="mt-1 text-xs text-amber-700">Awaiting settlement by Founder</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              Paid Out
            </span>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <div className="mt-3 text-3xl font-extrabold text-emerald-900">
            ₹{(wallet?.paidOut ?? 0).toLocaleString("en-IN")}
          </div>
          <p className="mt-1 text-xs text-emerald-700">Settled via Bank / UPI</p>
        </div>
      </div>

      {/* ASSIGNED BATCHES */}
      <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-indigo-600" />
          My Assigned Batches
        </h2>
        {walletLoading ? (
          <div className="py-6 text-sm text-slate-500">Loading assigned batches...</div>
        ) : !wallet?.assignedBatches?.length ? (
          <div className="py-6 text-sm text-slate-500">
            No batches have a revenue split assigned to your account yet.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {wallet.assignedBatches.map((b: any) => (
              <div
                key={b.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                      {b.exam_category}
                    </span>
                    <Badge className="bg-indigo-600 text-white">{b.share_percent}% Share</Badge>
                  </div>
                  <div className="mt-1.5 font-bold text-slate-900">{b.title}</div>
                </div>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Users className="h-4 w-4 text-slate-500" />
                  <span>{b.student_count} Enrolled Students</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* FOUNDER PAYOUT APPROVAL TABLE (Admin Only) */}
      {isAdmin && (
        <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <IndianRupee className="h-5 w-5 text-emerald-600" />
              Founder Payout Manager (All Teachers)
            </h2>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
              {(["all", "pending", "paid"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPayoutFilter(tab)}
                  className={`rounded-lg px-3 py-1 capitalize transition ${
                    payoutFilter === tab
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {adminLoading ? (
            <div className="py-6 text-sm text-slate-500">Loading teacher balances...</div>
          ) : teacherSummaries.length === 0 ? (
            <div className="py-6 text-sm text-slate-500">
              No teacher earnings recorded yet. Configure splits inside any Batch → Manage page.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-bold uppercase text-slate-500">
                    <th className="py-3 pr-4">Teacher</th>
                    <th className="py-3 pr-4">Enrollments</th>
                    <th className="py-3 pr-4">Total Earned</th>
                    <th className="py-3 pr-4">Paid Out</th>
                    <th className="py-3 pr-4">Pending</th>
                    <th className="py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teacherSummaries.map((t: any) => (
                    <tr key={t.teacher_user_id}>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {t.teacher_name}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{t.entries}</td>
                      <td className="py-3 pr-4 font-medium">
                        ₹{t.total_earned.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 pr-4 text-emerald-700 font-medium">
                        ₹{t.paid_amount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 pr-4 font-bold text-amber-700">
                        ₹{t.pending_amount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 text-right">
                        {t.pending_amount > 0 ? (
                          <Button
                            size="sm"
                            onClick={() =>
                              setPayingTeacher({
                                userId: t.teacher_user_id,
                                name: t.teacher_name,
                                amount: t.pending_amount,
                              })
                            }
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <BadgeCheck className="h-3.5 w-3.5 mr-1.5" />
                            Mark Paid
                          </Button>
                        ) : (
                          <Badge variant="outline" className="text-emerald-700 border-emerald-200">
                            Settled
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ANONYMIZED ENROLLMENT & PAYOUT LEDGER */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">
            Personal Enrollment & Payout Log
          </h2>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
            {(["all", "pending", "paid"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setPayoutFilter(tab)}
                className={`rounded-lg px-3 py-1 capitalize transition ${
                  payoutFilter === tab
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
        {!filteredLedger.length ? (
          <div className="py-6 text-sm text-slate-500">No {payoutFilter === "all" ? "" : `${payoutFilter} `}earnings entries yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-bold uppercase text-slate-500">
                  <th className="py-3 pr-4">Ref ID</th>
                  <th className="py-3 pr-4">Batch</th>
                  <th className="py-3 pr-4">Share %</th>
                  <th className="py-3 pr-4">Your Share</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">UTR / Transaction ID</th>
                  <th className="py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLedger.map((row: any) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500">{row.ref_code}</td>
                    <td className="py-3 pr-4 font-medium text-slate-900">{row.batch_title}</td>
                    <td className="py-3 pr-4 text-slate-600">{row.share_percent}%</td>
                    <td className="py-3 pr-4 font-bold text-slate-900">
                      ₹{row.earned_amount_inr.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3 pr-4">
                      {row.payout_status === "paid" ? (
                        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                          Paid
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">
                          Pending
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                      {row.utr_reference || "—"}
                    </td>
                    <td className="py-3 text-xs text-slate-500">
                      {new Date(row.created_at).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MARK AS PAID DIALOG */}
      <Dialog open={Boolean(payingTeacher)} onOpenChange={(o) => !o && setPayingTeacher(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Teacher Payout</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2 text-sm">
            <p className="text-slate-600">
              Settling pending payout for <strong>{payingTeacher?.name}</strong> totaling{" "}
              <strong>₹{(payingTeacher?.amount ?? 0).toLocaleString("en-IN")}</strong>.
            </p>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">
                Transaction / UTR Reference ID *
              </label>
              <Input
                value={utrRef}
                onChange={(e) => setUtrRef(e.target.value)}
                placeholder="e.g. UTR429108472910"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayingTeacher(null)}>
              Cancel
            </Button>
            <Button
              disabled={payMutation.isPending || utrRef.trim().length < 3}
              onClick={() =>
                payingTeacher &&
                payMutation.mutate({
                  teacherUserId: payingTeacher.userId,
                  utrReference: utrRef.trim(),
                })
              }
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {payMutation.isPending ? "Saving..." : "Confirm Paid"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
