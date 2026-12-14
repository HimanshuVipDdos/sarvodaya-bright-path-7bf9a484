import { useState, useEffect } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery, useQuery, useMutation, useQueryClient, queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Clock,
  BookOpen,
  Users,
  ArrowLeft,
  MessageCircle,
  Phone,
  QrCode,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { getMyBatchEnrollmentStatus, submitUpiEnrollment } from "@/lib/upi-enrollment.functions";
import { validatePromoCode, logStudentActivity } from "@/lib/support-promo.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { VideoPlayer } from "@/components/video-player";
import { SITE, whatsappHref, supportTelHref } from "@/lib/site";
import { getStorageUrl } from "@/lib/utils";

const batchQuery = (slug: string) =>
  queryOptions({
    queryKey: ["batch", slug],
    queryFn: async () => {
      const { data } = await supabase.from("batches").select("*").eq("slug", slug).maybeSingle();
      if (!data) throw notFound();
      return data;
    },
  });

export const Route = createFileRoute("/batches/$slug")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.slug.replaceAll("-", " ")} — ${SITE.name}` },
      { name: "description", content: "Course details, fees, faculty and demo lecture." },
    ],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(batchQuery(params.slug)),
  component: BatchDetail,
  notFoundComponent: () => (
    <div className="mx-auto max-w-xl px-4 py-32 text-center">
      <div className="glass-strong rounded-3xl p-10">
        <h1 className="text-2xl font-semibold">Batch not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been moved or renamed.</p>
        <Button asChild className="mt-6 rounded-full bg-gradient-to-br from-primary to-primary-glow">
          <Link to="/batches">Browse all batches</Link>
        </Button>
      </div>
    </div>
  ),
  errorComponent: ({ error, reset }) => (
    <div className="mx-auto max-w-xl px-4 py-32 text-center">
      <div className="glass-strong rounded-3xl p-10">
        <h1 className="text-xl font-semibold">Couldn't load batch</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error instanceof Error ? error.message : "Unexpected error"}</p>
        <Button onClick={() => reset()} className="mt-6 rounded-full">Try again</Button>
      </div>
    </div>
  ),
});

function BatchDetail() {
  const { slug } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: b } = useSuspenseQuery(batchQuery(slug));

  const fetchEnrollmentStatus = useServerFn(getMyBatchEnrollmentStatus);
  const submitUpi = useServerFn(submitUpiEnrollment);

  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [utrInput, setUtrInput] = useState("");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copiedUpi, setCopiedUpi] = useState(false);

  const { data: currentUser } = useQuery({
    queryKey: ["auth-user-lite"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return data.user ?? null;
    },
  });

  const { data: myEnrollment } = useQuery({
    queryKey: ["batch-enrollment-status", b.id, currentUser?.id],
    enabled: !!currentUser?.id,
    queryFn: () => fetchEnrollmentStatus({ data: { batch_id: b.id } }),
  });

  const merchantUpiId =
    (import.meta.env.VITE_MERCHANT_UPI_ID as string | undefined)?.trim() || "9286094427@fam";
  const merchantName =
    (import.meta.env.VITE_MERCHANT_NAME as string | undefined)?.trim() || SITE.name;
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountAmount: number;
    finalAmount: number;
  } | null>(null);
  const validatePromo = useServerFn(validatePromoCode);
  const applyPromoMutation = useMutation({
    mutationFn: () =>
      validatePromo({
        data: { code: promoInput, originalAmount: Number(b.fees_inr) || 0, batchId: b.id },
      }),
    onSuccess: (res) => {
      setAppliedPromo({
        code: res.code,
        discountAmount: res.discountAmount,
        finalAmount: res.finalAmount,
      });
      toast.success(`Promo ${res.code} applied! Saved ₹${res.discountAmount}`);
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Invalid promo code");
    },
  });
  const payableAmount = appliedPromo ? appliedPromo.finalAmount : Number(b.fees_inr) || 0;
  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(
    merchantName,
  )}&am=${payableAmount}&cu=INR&tn=${encodeURIComponent(b.title)}`;

  useEffect(() => {
    if (!upiModalOpen) return;
    let active = true;
    QRCode.toDataURL(upiDeepLink, { width: 240, margin: 2 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [upiModalOpen, upiDeepLink]);

  const submitUpiMutation = useMutation({
    mutationFn: () =>
      submitUpi({
        data: {
          batch_id: b.id,
          utr_number: utrInput.trim(),
          promo_code: appliedPromo?.code,
        },
      }),
    onSuccess: () => {
      toast.success("UTR submitted! Verification takes 15-30 mins.");
      setUtrInput("");
      qc.invalidateQueries({ queryKey: ["batch-enrollment-status", b.id] });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to submit UTR");
    },
  });

  const handleOpenUpiCheckout = () => {
    if (!currentUser) {
      toast.info("Please login first to enroll via UPI.");
      navigate({ to: "/auth" });
      return;
    }
    setUpiModalOpen(true);
  };

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(merchantUpiId);
      setCopiedUpi(true);
      toast.success("UPI ID copied!");
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      toast.error("Could not copy UPI ID");
    }
  };

  useEffect(() => {
    if (!currentUser?.id || !b?.id) return;
    void logStudentActivity({
      data: {
        userId: currentUser.id,
        activityType: "batch_view",
        targetId: b.id,
        targetTitle: b.title,
      },
    }).catch(() => {});
  }, [currentUser?.id, b?.id, b?.title]);

  const isEnrolledActive = myEnrollment?.status === "active";
  const isEnrollmentPending = myEnrollment?.status === "pending";
  const isEnrollmentRejected = myEnrollment?.status === "rejected";

  return (
    <div className="mx-auto max-w-7xl px-4 pt-8 pb-28 sm:px-6 sm:pt-12 lg:pb-14">
      <Link to="/batches" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="mr-1 h-4 w-4" /> All batches
      </Link>

      {b.thumbnail_url && (
        <div className="relative mt-6 overflow-hidden rounded-3xl shadow-elegant">
          <img src={getStorageUrl(b.thumbnail_url) || b.thumbnail_url} alt={b.title} loading="lazy" decoding="async" className="h-48 w-full object-cover sm:h-64 md:h-80" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
            <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-white/85">{b.exam_category}</div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-4xl">{b.title}</h1>
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-3">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="lg:col-span-2">
          {!b.thumbnail_url && (
            <>
              <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-primary">{b.exam_category}</div>
              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{b.title}</h1>
            </>
          )}
          <p className="mt-3 text-base text-muted-foreground">{b.description}</p>

          {b.slug === "unique-1000-pyqs-jee-main-2027" && (
            <div className="mt-6 space-y-5">
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#120D04] via-[#1F1606] to-[#0B0B10] p-6 sm:p-7 text-white shadow-[0_12px_40px_rgba(245,158,11,0.16)] border border-amber-400/40">
                <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-amber-400/15 blur-2xl" />
                <div className="relative">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
                    Less Time · Maximum Score Strategy
                  </div>
                  <h2 className="mt-2.5 text-xl sm:text-2xl font-black bg-gradient-to-r from-amber-100 via-yellow-300 to-amber-200 bg-clip-text text-transparent">
                    Skip 12,000+ Repetitive Questions — Master Only the Top 1,500 High-Yield PYQs
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-amber-100/80 leading-relaxed">
                    Every repeated NTA concept from 2019–2026 across all Physics, Chemistry &amp; Mathematics chapters — filtered for zero duplicates and built for chapter-wise practice to boost your JEE Main 2027 score by +40 to +60 marks.
                  </p>
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { k: "1,500", v: "Unique Questions" },
                      { k: "88%", v: "Time Saved" },
                      { k: "All Chapters", v: "Chapter-Wise Mode" },
                      { k: "0%", v: "Duplicate Noise" },
                    ].map((s) => (
                      <div key={s.v} className="rounded-2xl border border-amber-400/25 bg-white/5 px-3 py-2.5 text-center">
                        <div className="text-lg font-black text-amber-300">{s.k}</div>
                        <div className="text-[11px] text-amber-100/80">{s.v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4">
                  <div className="text-xs font-bold uppercase text-indigo-700">Physics · 500 Qs (All Chapters)</div>
                  <div className="mt-1 text-xs text-slate-600">
                    High-yield numerical &amp; graph patterns covering Mechanics, Electrostatics, Current Electricity, Magnetism, Optics &amp; Modern Physics with chapter-wise practice tabs.
                  </div>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="text-xs font-bold uppercase text-emerald-700">Chemistry · 500 Qs (All Chapters)</div>
                  <div className="mt-1 text-xs text-slate-600">
                    Complete chapter-wise coverage of GOC, Named Reactions, Coordination Compounds, Chemical Kinetics, Electrochemistry &amp; NCERT statement traps.
                  </div>
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="text-xs font-bold uppercase text-amber-700">Mathematics · 500 Qs (All Chapters)</div>
                  <div className="mt-1 text-xs text-slate-600">
                    Most-repeated scoring patterns across Vectors &amp; 3D, Definite Integration, Differential Equations, Matrices, Conics &amp; Probability.
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-3">
                  Why This Beats Traditional 12,000+ Question Banks
                </div>
                <div className="grid gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                    <div className="font-bold text-slate-500">Ordinary PYQ Apps &amp; PDFs</div>
                    <p className="text-slate-500">• 12,000+ repetitive questions waste months of revision</p>
                    <p className="text-slate-500">• Jumps straight to full solution — kills thinking ability</p>
                    <p className="text-slate-500">• Cluttered watermarks &amp; constant vertical scrolling</p>
                  </div>
                  <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3.5 space-y-1.5">
                    <div className="font-bold text-indigo-700">Sarvodaya Unique 1,500 Engine</div>
                    <p className="text-slate-700">• Zero-duplicate archetypes across every NTA chapter (88% faster)</p>
                    <p className="text-slate-700">• Smart Hint nudge before revealing step-by-step derivation</p>
                    <p className="text-slate-700">• Clean diagrams, 2-column no-scroll options &amp; Mistake Tracker</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {b.slug !== "unique-1000-pyqs-jee-main-2027" && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="glass-strong rounded-2xl p-4">
              <Clock className="h-5 w-5 text-primary" />
              <div className="mt-2 text-xs text-muted-foreground">Duration</div>
              <div className="font-semibold">{b.duration ?? "—"}</div>
            </div>
            <div className="glass-strong rounded-2xl p-4">
              <BookOpen className="h-5 w-5 text-primary" />
              <div className="mt-2 text-xs text-muted-foreground">Subjects</div>
              <div className="font-semibold">{b.subjects?.length ?? 0}</div>
            </div>
            <div className="glass-strong rounded-2xl p-4">
              <Users className="h-5 w-5 text-primary" />
              <div className="mt-2 text-xs text-muted-foreground">Faculty</div>
              <div className="font-semibold">
                {b.faculty && b.faculty.length > 0 ? `${b.faculty.length}+` : "Expert Team"}
              </div>
            </div>
          </div>
          )}

          {b.subjects && b.subjects.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold">Subjects covered</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {b.subjects.map((s) => (
                  <span key={s} className="rounded-full glass px-3 py-1 text-sm">{s}</span>
                ))}
              </div>
            </div>
          )}

          {b.features && b.features.length > 0 && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold">What's included</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {b.features.map((f) => (
                  <li key={f} className="glass flex items-start gap-2 rounded-2xl p-3 text-sm">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {b.demo_video_url && (
            <div className="mt-8">
              <h2 className="text-lg font-semibold">Demo Lecture</h2>
              <div className="mt-3">
                <VideoPlayer
                  src={b.demo_video_url}
                  poster={b.thumbnail_url ?? undefined}
                  title={`${b.title} — Demo`}
                  subtitle="Free Preview Class"
                />
              </div>
            </div>
          )}
        </motion.div>

        <motion.aside initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="lg:sticky lg:top-24 lg:self-start">
          <div className="glass-strong rounded-3xl p-6">
            <div className="text-xs text-muted-foreground">Course fees</div>
            <div className="mt-1 flex items-end gap-2">
              <div className="text-4xl font-extrabold text-indigo-700 dark:text-indigo-400">₹{b.fees_inr.toLocaleString("en-IN")}</div>
              {b.original_fees_inr && b.original_fees_inr > b.fees_inr && (
                <div className="pb-1 text-sm text-muted-foreground line-through">₹{b.original_fees_inr.toLocaleString("en-IN")}</div>
              )}
            </div>
            {isEnrolledActive ? (
              <Button asChild className="mt-4 w-full rounded-2xl bg-emerald-600 hover:bg-emerald-700 py-6 text-base font-semibold text-white shadow-elegant">
                <Link to="/my-batch/$slug" params={{ slug: b.slug }}>
                  <CheckCircle2 className="mr-2 h-5 w-5" /> Open My Batch
                </Link>
              </Button>
            ) : isEnrollmentPending ? (
              <div className="mt-4 space-y-2.5">
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-left">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                    <Clock className="h-4 w-4 text-amber-600" />
                    Enrolled • Waiting for Approval
                  </div>
                  <p className="mt-1 text-xs text-amber-800/90">
                    UTR <span className="font-mono font-bold">{myEnrollment?.utr_number}</span> submitted. Unlocks within 15–30 mins after admin verification.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleOpenUpiCheckout}
                  className="w-full rounded-2xl border-amber-300 bg-amber-50/50 py-5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Clock className="mr-2 h-4 w-4 text-amber-600" />
                  View Pending Status
                </Button>
              </div>
            ) : isEnrollmentRejected ? (
              <div className="mt-4 space-y-2.5">
                <div className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-left">
                  <div className="text-xs font-bold uppercase tracking-wider text-rose-700">
                    Payment Failed / Rejected
                  </div>
                  <p className="mt-1 text-xs text-rose-700/90">
                    {myEnrollment?.payment_ref?.replace(/^REJECTED:\s*/i, "") ||
                      "Your previous UPI payment could not be verified. Please re-submit a valid 12-digit UTR."}
                  </p>
                </div>
                <Button
                  type="button"
                  onClick={handleOpenUpiCheckout}
                  className="w-full rounded-2xl bg-gradient-to-br from-primary to-primary-glow py-5 text-sm font-semibold shadow-elegant"
                >
                  <QrCode className="mr-2 h-4 w-4" />
                  Re-submit UPI Payment
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                onClick={handleOpenUpiCheckout}
                className="mt-4 w-full rounded-2xl bg-gradient-to-br from-primary to-primary-glow py-6 text-base font-semibold shadow-elegant"
              >
                <QrCode className="mr-2 h-5 w-5" />
                Enroll via UPI
              </Button>
            )}
            <Button asChild variant="ghost" className="mt-2 w-full rounded-2xl glass py-6">
              <a href={whatsappHref()} target="_blank" rel="noreferrer">
                <MessageCircle className="mr-2 h-4 w-4" /> WhatsApp
              </a>
            </Button>
            <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                Talk to a Batch Counselor
              </div>
              <a
                href={supportTelHref()}
                className="mt-1 inline-flex items-center justify-center gap-1.5 text-sm font-extrabold text-slate-900 hover:text-indigo-700"
              >
                <Phone className="h-3.5 w-3.5 text-indigo-600" />
                {SITE.supportPhone}
              </a>
              <p className="mt-1 text-[11px] text-slate-500">
                Admissions &amp; Student Support · Call or WhatsApp
              </p>
            </div>
          </div>
        </motion.aside>
      </div>

      {/* PW-Style Sticky Bottom Checkout Bar on Mobile */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-[95] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-3 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl font-black text-slate-900">
              ₹{b.fees_inr.toLocaleString("en-IN")}
            </span>
            {b.original_fees_inr && b.original_fees_inr > b.fees_inr && (
              <>
                <span className="text-xs text-slate-400 line-through">
                  ₹{b.original_fees_inr.toLocaleString("en-IN")}
                </span>
                <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  {Math.round(((b.original_fees_inr - b.fees_inr) / b.original_fees_inr) * 100)}% OFF
                </span>
              </>
            )}
          </div>
          <div className="text-[10px] font-semibold text-slate-500">Full Batch Access</div>
        </div>
        {isEnrolledActive ? (
          <Button asChild className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 h-11 text-sm shadow-sm shrink-0">
            <Link to="/my-batch/$slug" params={{ slug: b.slug }}>Open Batch →</Link>
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleOpenUpiCheckout}
            className="rounded-xl bg-[#5A4BDA] hover:bg-[#493BC4] text-white font-bold px-5 h-11 text-sm shadow-sm shrink-0"
          >
            {isEnrollmentPending ? "Pending Verification" : "Enroll via UPI →"}
          </Button>
        )}
      </div>

      {/* Direct UPI QR + UTR Verification Modal */}
      <Dialog open={upiModalOpen} onOpenChange={setUpiModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-indigo-600" />
              Direct UPI Checkout
            </DialogTitle>
            <DialogDescription>
              Pay directly via GPay, PhonePe, Paytm, or BHIM and submit your 12-digit UTR number.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div>
                <div className="text-xs font-medium text-slate-500">Batch</div>
                <div className="text-sm font-bold text-slate-900">{b.title}</div>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-slate-500">Amount</div>
                <div className="text-xl font-extrabold text-indigo-700">
                  ₹{b.fees_inr.toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            {isEnrollmentPending ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center space-y-2">
                <Clock className="mx-auto h-9 w-9 text-amber-600" />
                <div className="text-base font-bold text-amber-900">
                  Payment submitted — unlocks within 15-30 mins after verification
                </div>
                <p className="text-xs text-amber-800">
                  Submitted UTR:{" "}
                  <span className="font-mono font-bold">{myEnrollment?.utr_number}</span>
                </p>
                <p className="text-[11px] text-amber-700">
                  Need urgent help? Call {SITE.supportPhone}
                </p>
              </div>
            ) : (
              <>
                {isEnrollmentRejected && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>
                      Your previous UTR submission was rejected. Please verify your payment and submit a valid 12-digit UTR.
                    </span>
                  </div>
                )}

                <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-4">
                  <img
                    src="/upi-qr.jpg"
                    alt="UPI Payment QR Code"
                    className="h-52 w-52 rounded-xl border border-slate-100 object-contain"
                  />

                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {copiedUpi ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {merchantUpiId}
                    </button>

                    <a
                      href={upiDeepLink}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open UPI App
                    </a>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Use Promo Code</span>
                    {appliedPromo ? (
                      <span className="text-emerald-600 font-bold">
                        {appliedPromo.code} (-₹{appliedPromo.discountAmount}) · Pay ₹{payableAmount}
                      </span>
                    ) : (
                      <span>Payable: ₹{payableAmount}</span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Enter creator/teacher code"
                      className="h-9 bg-white text-xs uppercase"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={!promoInput.trim() || applyPromoMutation.isPending}
                      onClick={() => applyPromoMutation.mutate()}
                      className="h-9 shrink-0"
                    >
                      {applyPromoMutation.isPending ? "..." : "Apply"}
                    </Button>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitUpiMutation.mutate();
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label htmlFor="utr-input" className="text-xs font-bold uppercase text-slate-600">
                      12-Digit UPI UTR / Reference Number *
                    </Label>
                    <Input
                      id="utr-input"
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, "").slice(0, 12))}
                      placeholder="e.g. 429108472910"
                      maxLength={12}
                      inputMode="numeric"
                      className="mt-1 font-mono tracking-wider"
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={utrInput.trim().length !== 12 || submitUpiMutation.isPending}
                    className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                  >
                    {submitUpiMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...
                      </>
                    ) : (
                      "Submit UTR for Verification"
                    )}
                  </Button>
                </form>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
