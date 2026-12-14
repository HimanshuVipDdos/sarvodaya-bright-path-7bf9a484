import { useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Radio,
  Layers,
  Wallet,
  ExternalLink,
  Plus,
  Play,
  Square,
  Clock,
  GraduationCap,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendTeacherWalletOtp, verifyTeacherWalletOtp } from "@/lib/teacher-earnings.functions";

export const Route = createFileRoute("/_authenticated/teacher")({
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    let user = sessionData?.session?.user ?? null;
    if (!user) {
      const { data: userData } = await supabase.auth.getUser();
      user = userData?.user ?? null;
    }
    if (!user) throw redirect({ to: "/auth" });

    const { data: roles, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (error || !roles?.some((r) => r.role === "teacher" || r.role === "admin")) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: TeacherPortalPage,
});

function TeacherPortalPage() {
  const qc = useQueryClient();
  const [showGoLive, setShowGoLive] = useState(false);
  const [batchId, setBatchId] = useState("");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [startNow, setStartNow] = useState(true);

  const { data, isLoading } = useQuery({
    queryKey: ["teacher", "portal-data"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData?.user?.id;
      if (!userId) return { batches: [], liveClasses: [], walletBalance: 0, totalEarned: 0 };

      const [{ data: profile }, { data: splits }, { data: roles }, { data: wallet }] =
        await Promise.all([
          supabase.from("profiles").select("full_name, email").eq("id", userId).maybeSingle(),
          (supabase.from("batch_teacher_splits") as any)
            .select("batch_id, share_percent")
            .eq("teacher_id", userId),
          supabase.from("user_roles").select("role").eq("user_id", userId),
          (supabase.from("teacher_wallets") as any)
            .select("balance_inr, total_earned_inr")
            .eq("teacher_id", userId)
            .maybeSingle(),
        ]);

      const isAdmin = roles?.some((r) => r.role === "admin") ?? false;
      const splitMap = new Map<string, number>();
      (splits ?? []).forEach((s: any) => splitMap.set(s.batch_id, Number(s.share_percent || 0)));

      let batchesQuery = supabase
        .from("batches")
        .select("id, title, slug, exam_category, thumbnail_url, is_published")
        .order("created_at", { ascending: false });

      const assignedIds = Array.from(splitMap.keys());
      if (!isAdmin) {
        if (assignedIds.length === 0) {
          return {
            teacherName: profile?.full_name || profile?.email || "Faculty",
            batches: [],
            liveClasses: [],
            walletBalance: Number(wallet?.balance_inr || 0),
            totalEarned: Number(wallet?.total_earned_inr || 0),
          };
        }
        batchesQuery = batchesQuery.in("id", assignedIds);
      }

      const { data: batches } = await batchesQuery;
      const batchIds = (batches ?? []).map((b: any) => b.id);

      let liveClasses: any[] = [];
      if (batchIds.length > 0) {
        const { data: lc } = await supabase
          .from("live_classes")
          .select("id, batch_id, title, subject, is_live, status, scheduled_at, youtube_url")
          .in("batch_id", batchIds)
          .order("scheduled_at", { ascending: false })
          .limit(30);
        liveClasses = lc ?? [];
      }

      return {
        teacherName: profile?.full_name || profile?.email || "Faculty",
        batches: (batches ?? []).map((b: any) => ({
          ...b,
          sharePercent: splitMap.get(b.id) ?? null,
        })),
        liveClasses,
        walletBalance: Number(wallet?.balance_inr || 0),
        totalEarned: Number(wallet?.total_earned_inr || 0),
      };
    },
  });

  const createLiveMut = useMutation({
    mutationFn: async () => {
      if (!batchId) throw new Error("Select a batch");
      if (title.trim().length < 3) throw new Error("Enter class title");
      const { error } = await supabase.from("live_classes").insert({
        batch_id: batchId,
        title: title.trim(),
        subject: subject.trim() || null,
        youtube_url: youtubeUrl.trim() || null,
        is_live: startNow,
        status: startNow ? "live" : "scheduled",
        scheduled_at: new Date().toISOString(),
        faculty: data?.teacherName || "Faculty",
      } as any);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success(startNow ? "You are LIVE now!" : "Live class scheduled!");
      setTitle("");
      setSubject("");
      setYoutubeUrl("");
      setShowGoLive(false);
      qc.invalidateQueries({ queryKey: ["teacher", "portal-data"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to start live class"),
  });

  const toggleLiveMut = useMutation({
    mutationFn: async ({ id, goLive }: { id: string; goLive: boolean }) => {
      const { error } = await supabase
        .from("live_classes")
        .update({
          is_live: goLive,
          status: goLive ? "live" : "ended",
        } as any)
        .eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, vars) => {
      toast.success(vars.goLive ? "Class is now LIVE!" : "Live class ended");
      qc.invalidateQueries({ queryKey: ["teacher", "portal-data"] });
    },
    onError: (e: any) => toast.error(e?.message || "Failed to update live status"),
  });

  const batches = data?.batches ?? [];
  const liveClasses = data?.liveClasses ?? [];
  const activeLives = liveClasses.filter((c: any) => c.is_live || c.status === "live");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* PW-Style Faculty Portal Topbar */}
      <header className="sticky top-0 z-30 h-14 bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center">
            <GraduationCap className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="text-xs font-extrabold tracking-wide">SARVODAYA FACULTY PORTAL</div>
            <div className="text-[10px] text-slate-400">
              {data?.teacherName ? `Welcome, ${data.teacherName}` : "Teacher Console"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              if (!batchId && batches[0]?.id) setBatchId(batches[0].id);
              setShowGoLive((v) => !v);
            }}
            className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-lg"
          >
            <Radio className="h-3.5 w-3.5 mr-1.5 animate-pulse" /> Go Live
          </Button>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200"
          >
            Student View <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-6 space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Assigned Batches</span>
              <Layers className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{batches.length}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Live Classes Active</span>
              <Radio className="h-4 w-4 text-red-600" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{activeLives.length}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Teacher Wallet</span>
              <Wallet className="h-4 w-4 text-emerald-600" />
            </div>
            <TeacherWalletOtpCard
              walletBalance={data?.walletBalance ?? 0}
              totalEarned={data?.totalEarned ?? 0}
            />
          </div>
        </div>

        {/* Quick Go Live Composer */}
        {showGoLive && (
          <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Radio className="h-4 w-4 text-red-600" /> Start / Schedule Live Class
              </h2>
              <button
                type="button"
                onClick={() => setShowGoLive(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-600">Batch</label>
                <select
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">-- Select Assigned Batch --</option>
                  {batches.map((b: any) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-600">Class Title</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Polity Lecture 04 — Fundamental Rights"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-600">Subject</label>
                <Input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. General Studies / Maths"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-600">
                  Stream URL (YouTube / Bunny Embed)
                </label>
                <Input
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="https://youtube.com/live/... or Bunny embed URL"
                  className="mt-1"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={startNow}
                  onChange={(e) => setStartNow(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Go Live immediately on student Study &amp; Batch screen
              </label>
              <Button
                disabled={createLiveMut.isPending}
                onClick={() => createLiveMut.mutate()}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl"
              >
                {createLiveMut.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4 mr-1.5" />
                )}
                {startNow ? "Start Live Class" : "Schedule Class"}
              </Button>
            </div>
          </div>
        )}

        {/* Assigned Batches */}
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-slate-900">Your Assigned Batches</h2>
          {isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading your batches...
            </div>
          ) : batches.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No batches assigned to your account yet. Ask Admin to assign you in Batch Revenue Split.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {batches.map((b: any) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                        {b.exam_category || "Batch"}
                      </span>
                      {b.sharePercent !== null && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          Share: {b.sharePercent}%
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 font-bold text-slate-900 line-clamp-2">{b.title}</h3>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <Button
                      size="sm"
                      onClick={() => {
                        setBatchId(b.id);
                        setStartNow(true);
                        setShowGoLive(true);
                      }}
                      className="flex-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl"
                    >
                      <Radio className="h-3.5 w-3.5 mr-1" /> Go Live
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      asChild
                      className="rounded-xl text-xs font-semibold"
                    >
                      <Link to="/my-batch/$slug" params={{ slug: b.slug || b.id }}>
                        Open Classroom
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live & Recent Classes */}
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-slate-900">Your Live &amp; Scheduled Classes</h2>
          {liveClasses.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No live classes found for your batches yet. Click <strong>Go Live</strong> above to start one.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {liveClasses.map((lc: any) => {
                const isLive = lc.is_live || lc.status === "live";
                return (
                  <div
                    key={lc.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {isLive ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-red-700">
                            <Radio className="h-3 w-3 animate-pulse" /> LIVE NOW
                          </span>
                        ) : lc.status === "ended" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                            <CheckCircle2 className="h-3 w-3" /> Ended
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                            <Clock className="h-3 w-3" /> Scheduled
                          </span>
                        )}
                        {lc.subject && (
                          <span className="text-xs font-semibold text-slate-500">{lc.subject}</span>
                        )}
                      </div>
                      <div className="mt-1 font-bold text-slate-900 truncate">{lc.title}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isLive ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={toggleLiveMut.isPending}
                          onClick={() => toggleLiveMut.mutate({ id: lc.id, goLive: false })}
                          className="rounded-xl text-xs font-bold text-red-600 border-red-200 hover:bg-red-50"
                        >
                          <Square className="h-3 w-3 mr-1" /> End Live
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          disabled={toggleLiveMut.isPending}
                          onClick={() => toggleLiveMut.mutate({ id: lc.id, goLive: true })}
                          className="rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white"
                        >
                          <Play className="h-3 w-3 mr-1" /> Start Live
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function TeacherWalletOtpCard({ walletBalance, totalEarned }: { walletBalance: number; totalEarned: number }) {
  const [unlocked, setUnlocked] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  if (unlocked) {
    return (
      <div className="mt-2 space-y-1">
        <div className="text-sm font-bold text-emerald-700">✓ Earnings Sent to Your Email</div>
        <div className="text-[11px] text-slate-500">
          Your confidential earnings statement has been delivered to your inbox. Thank you for inspiring students at Sarvodaya Adhyeta!
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="text-lg font-extrabold tracking-widest text-slate-400">₹ ••••••</div>
      {!otpSent ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={sending}
          onClick={async () => {
            setSending(true);
            try {
              const res = await sendTeacherWalletOtp();
              setOtpSent(true);
              toast.success(`OTP sent to ${res.emailMasked}`);
            } catch (e: any) {
              toast.error(e?.message || "Could not send OTP");
            } finally {
              setSending(false);
            }
          }}
          className="h-7 text-[11px] rounded-lg"
        >
          {sending ? "Sending OTP..." : "Send Email OTP to View"}
        </Button>
      ) : (
        <div className="flex gap-1.5">
          <Input
            value={otpInput}
            onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="6-digit OTP"
            className="h-7 text-xs"
            maxLength={6}
          />
          <Button
            type="button"
            size="sm"
            disabled={otpInput.length !== 6 || verifying}
            onClick={async () => {
              setVerifying(true);
              try {
                await verifyTeacherWalletOtp({ data: { otp: otpInput, walletBalance, totalEarned } });
                setUnlocked(true);
                toast.success("Wallet unlocked & earnings emailed!");
              } catch (e: any) {
                toast.error(e?.message || "Invalid OTP");
              } finally {
                setVerifying(false);
              }
            }}
            className="h-7 text-[11px] shrink-0"
          >
            {verifying ? "..." : "Unlock"}
          </Button>
        </div>
      )}
    </div>
  );
}
