import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  Clock,
  BookOpen,
  Users,
  ArrowLeft,
  MessageCircle,
  Phone,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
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
      { title: `${params.slug.replaceAll("-", " ")} — Sarvodaya Adhyeta` },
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
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <Button onClick={() => reset()} className="mt-6 rounded-full">Try again</Button>
      </div>
    </div>
  ),
});

function BatchDetail() {
  const { slug } = Route.useParams();
  const { data: b } = useSuspenseQuery(batchQuery(slug));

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
            <Button asChild className="mt-4 w-full rounded-2xl bg-gradient-to-br from-primary to-primary-glow py-6 text-base font-semibold shadow-elegant">
              <Link to="/contact">Enroll / Enquire</Link>
            </Button>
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
        <Button asChild className="rounded-xl bg-[#5A4BDA] hover:bg-[#493BC4] text-white font-bold px-6 h-11 text-sm shadow-sm shrink-0">
          <Link to="/contact">Enroll Now →</Link>
        </Button>
      </div>
    </div>
  );
}
