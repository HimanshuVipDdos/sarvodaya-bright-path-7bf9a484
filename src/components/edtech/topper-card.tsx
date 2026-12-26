import { useState } from "react";
import { Trophy, MapPin, BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopperData {
  id: string;
  student_name: string;
  exam_name: string;
  rank_or_marks?: string | null;
  rank_text?: string | null;
  score_text?: string | null;
  district?: string | null;
  photo_url?: string | null;
  batch_name?: string | null;
  year?: string | number | null;
  testimonial?: string | null;
}

interface TopperCardProps {
  topper: TopperData;
  index?: number;
}

function compactScoreLabel(val?: string | null) {
  if (!val) return "";
  return val
    .replace(/\bPERCENTILE\b/gi, "%ile")
    .replace(/\bMARKS\b/gi, "Marks")
    .trim();
}

export function TopperCard({ topper }: TopperCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const rankBadge = compactScoreLabel(topper.rank_or_marks || topper.rank_text || "SELECTED");
  const scoreLabel = compactScoreLabel(topper.score_text);
  const isTopRank =
    rankBadge.toLowerCase().includes("air 1") ||
    rankBadge.toLowerCase().includes("rank 1") ||
    rankBadge.toLowerCase().includes("top");

  const initials = topper.student_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("") || "S";

  return (
    <div
      className={cn(
        "group relative flex h-full flex-col items-center rounded-2xl border border-t-[3px] bg-white px-5 pt-6 pb-5 text-center shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-transform duration-150 will-change-transform hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(15,23,42,0.16)]",
        isTopRank
          ? "border-amber-200 border-t-amber-500 bg-gradient-to-b from-amber-50/50 via-white to-white"
          : "border-slate-200/90 border-t-indigo-600",
      )}
    >
      {/* Crisp Prestige Portrait Ring + Verified Badge */}
      <div className="relative mb-4 shrink-0">
        <div
          className={cn(
            "h-24 w-24 rounded-full p-[3px] shadow-xs",
            isTopRank
              ? "bg-gradient-to-br from-amber-400 via-yellow-500 to-orange-500"
              : "bg-gradient-to-br from-indigo-600 via-violet-500 to-amber-400",
          )}
        >
          <div className="h-full w-full overflow-hidden rounded-full bg-white p-[2px]">
            {topper.photo_url && !imgFailed ? (
              <img
                src={topper.photo_url}
                alt={topper.student_name}
                loading="lazy"
                decoding="async"
                onError={() => setImgFailed(true)}
                className="h-full w-full rounded-full object-cover object-top"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-700 text-2xl font-extrabold text-white">
                {initials}
              </div>
            )}
          </div>
        </div>
        <span
          title="Verified Selection"
          className="absolute bottom-0.5 right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-xs ring-1 ring-slate-200"
        >
          <BadgeCheck className="h-4 w-4 text-emerald-600" />
        </span>
      </div>

      {/* Single-Line Razor-Aligned Rank / Score Pill */}
      <div
        className={cn(
          "mb-2.5 inline-flex max-w-full items-center gap-1 rounded-full border px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wide whitespace-nowrap",
          isTopRank
            ? "border-amber-300 bg-amber-100/90 text-amber-900"
            : "border-indigo-200 bg-indigo-50/90 text-indigo-800",
        )}
      >
        <Trophy className="h-3 w-3 shrink-0 text-amber-600" />
        <span className="truncate">
          {rankBadge}
          {scoreLabel ? ` · ${scoreLabel}` : ""}
        </span>
      </div>

      <h4 className="w-full text-[17px] font-extrabold tracking-tight text-slate-900 leading-snug line-clamp-1">
        {topper.student_name}
      </h4>

      <span className="mt-1.5 inline-flex max-w-full items-center rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 whitespace-nowrap truncate">
        {topper.exam_name}
      </span>

      {topper.testimonial && (
        <p className="mt-3 text-[11.5px] italic text-slate-600 line-clamp-2 border-t border-slate-100 pt-2.5 w-full">
          &ldquo;{topper.testimonial}&rdquo;
        </p>
      )}

      {/* Bottom-Anchored Location / Batch Footer for Identical Card Baselines */}
      <div className="mt-auto pt-3 flex items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
        {topper.district ? (
          <>
            <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
            <span className="truncate">{topper.district}</span>
          </>
        ) : topper.batch_name ? (
          <span className="truncate">{topper.batch_name}</span>
        ) : (
          <span className="text-slate-400">Sarvodaya Adhyeta</span>
        )}
      </div>
    </div>
  );
}
