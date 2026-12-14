import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Radio, CheckCircle2, ArrowRight, Clock, BookOpen, GraduationCap } from "lucide-react";
import { cn, getStorageUrl } from "@/lib/utils";

export interface BatchCardData {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  exam_category: string;
  fees_inr: number;
  original_fees_inr?: number | null;
  thumbnail_url?: string | null;
  is_featured?: boolean;
  language?: string;
  validity?: string;
  faculty_names?: string[];
  features?: string[] | null;
  _isLive?: boolean;
}

interface BatchCardProps {
  batch: BatchCardData;
  index?: number;
  featured?: boolean;
}

function getExamGradient(category?: string | null) {
  const c = (category || "").toLowerCase();
  if (c.includes("police") || c.includes("si")) return "from-blue-700 via-indigo-700 to-slate-900";
  if (c.includes("ssc")) return "from-indigo-600 via-purple-700 to-slate-900";
  if (c.includes("upsc") || c.includes("uppsc") || c.includes("pcs")) return "from-amber-600 via-orange-700 to-slate-900";
  if (c.includes("rail")) return "from-cyan-700 via-sky-700 to-slate-900";
  if (c.includes("teach") || c.includes("tet")) return "from-emerald-600 via-teal-700 to-slate-900";
  return "from-violet-600 via-indigo-700 to-slate-900";
}

export function BatchCard({ batch, featured = false }: BatchCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const discount =
    batch.original_fees_inr && batch.original_fees_inr > batch.fees_inr
      ? Math.round(((batch.original_fees_inr - batch.fees_inr) / batch.original_fees_inr) * 100)
      : 0;

  const isFree = batch.fees_inr === 0;
  const grad = getExamGradient(batch.exam_category);

  return (
    <div
      className={cn(
        "group relative flex h-full flex-col overflow-hidden rounded-3xl border bg-white transition-all duration-300 hover:-translate-y-1",
        batch._isLive
          ? "border-red-300 shadow-md ring-1 ring-red-200"
          : featured
            ? "border-indigo-200/90 shadow-sm hover:shadow-xl hover:border-indigo-300"
            : "border-slate-200 shadow-sm hover:shadow-xl hover:border-slate-300",
      )}
    >
      {/* Thumbnail / Exam-Specific Gradient Header (16:9) — clean & unobstructed */}
      <div className="relative aspect-video w-full overflow-hidden border-b border-slate-100 bg-slate-950">
        {batch.thumbnail_url && !imgFailed ? (
          <img
            src={getStorageUrl(batch.thumbnail_url) || batch.thumbnail_url}
            alt={batch.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div className={cn("relative flex h-full w-full flex-col items-center justify-center bg-gradient-to-br p-5 text-center text-white", grad)}>
            <div
              className="pointer-events-none absolute inset-0 opacity-15"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 2px 2px, rgba(255,255,255,0.7) 1px, transparent 0)",
                backgroundSize: "16px 16px",
              }}
            />
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 border border-white/25 shadow-sm">
              <GraduationCap className="h-6 w-6 text-white" />
            </div>
            <span className="relative mt-2 rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-white">
              TARGET 2026–27
            </span>
            <span className="relative mt-1 line-clamp-1 text-xs font-semibold text-white/95 max-w-[90%]">
              {batch.title}
            </span>
          </div>
        )}

      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {batch._isLive ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-xs">
                <Radio className="h-3 w-3" /> Live
              </span>
            ) : batch.is_featured ? (
              <span className="inline-flex items-center rounded-md bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-900 shadow-xs">
                Popular
              </span>
            ) : null}
            <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {batch.language || "Hinglish"}
            </span>
          </div>
          {discount > 0 && (
            <span className="rounded-md bg-emerald-600 text-white px-2.5 py-0.5 text-[11px] font-bold shadow-xs">
              {discount}% OFF
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            {batch.exam_category}
          </span>
          <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {batch.validity || "Full Validity"}
          </span>
        </div>

        <h3 className="text-lg font-extrabold text-slate-900 leading-snug mb-2 group-hover:text-indigo-700 transition-colors">
          {batch.title}
        </h3>

        {batch.description && (
          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2 mb-3.5">
            {batch.description}
          </p>
        )}

        <ul className="mb-6 space-y-2.5 text-sm text-slate-600">
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Live Classes + HD Recordings</span>
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>DPPs & Chapter PDF Notes</span>
          </li>
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>Full CBT Test Series + Solutions</span>
          </li>
        </ul>

        <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex flex-col">
            <div className="flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-black text-slate-900">
                {isFree ? "FREE" : `₹${batch.fees_inr.toLocaleString("en-IN")}`}
              </span>
              {batch.original_fees_inr && batch.original_fees_inr > batch.fees_inr && (
                <span className="text-xs text-slate-400 line-through">
                  ₹{batch.original_fees_inr.toLocaleString("en-IN")}
                </span>
              )}
            </div>
            <span className="text-[11px] text-slate-400">Complete Batch Fee</span>
          </div>

          <Link
            to="/batches/$slug"
            params={{ slug: batch.slug }}
            className={cn(
              "relative overflow-hidden inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold transition-all shadow-sm",
              batch._isLive
                ? "bg-red-600 hover:bg-red-700 text-white"
                : "bg-slate-900 hover:bg-indigo-600 text-white",
            )}
          >
            <span className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent -translate-x-full group-hover:translate-x-[350%] transition-transform duration-1000 ease-in-out" />
            <span className="relative">{batch._isLive ? "Join Live" : "Explore"}</span>
            <ArrowRight className="relative h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
