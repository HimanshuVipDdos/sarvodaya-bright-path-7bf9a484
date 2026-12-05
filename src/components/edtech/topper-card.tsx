import { useState } from "react";
import { Trophy, MapPin } from "lucide-react";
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

export function TopperCard({ topper }: TopperCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const rankBadge = topper.rank_or_marks || topper.rank_text || "SELECTED";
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
        "flex h-full flex-col items-center rounded-2xl border bg-white p-5 text-center transition-all hover:shadow-md",
        isTopRank ? "border-amber-300 shadow-xs" : "border-slate-200 shadow-2xs",
      )}
    >
      {/* Gradient Avatar Ring */}
      <div className="mb-3.5 h-20 w-20 rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-amber-500 p-[2.5px] shadow-xs">
        <div className="h-full w-full overflow-hidden rounded-full bg-white p-[2px]">
          {topper.photo_url && !imgFailed ? (
            <img
              src={topper.photo_url}
              alt=""
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full rounded-full object-cover object-top"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-700 text-xl font-extrabold text-white">
              {initials}
            </div>
          )}
        </div>
      </div>

      {/* Rank / Score Highlight Pill */}
      <div
        className={cn(
          "mb-2 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wide",
          isTopRank
            ? "bg-amber-100 text-amber-900 border border-amber-200"
            : "bg-indigo-50 text-indigo-800 border border-indigo-200",
        )}
      >
        <Trophy className="h-3 w-3 text-amber-600" />
        <span>{rankBadge}{topper.score_text ? ` · ${topper.score_text}` : ""}</span>
      </div>

      <h4 className="text-base font-bold text-slate-900 leading-snug line-clamp-1">
        {topper.student_name}
      </h4>

      <span className="mt-1 inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
        {topper.exam_name}
      </span>

      {topper.district && (
        <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
          <MapPin className="h-3 w-3 text-slate-400" />
          <span>{topper.district}</span>
        </p>
      )}

      {topper.batch_name && !topper.district && (
        <p className="mt-2 text-[11px] text-slate-500 line-clamp-1">
          {topper.batch_name}
        </p>
      )}

      {topper.testimonial && (
        <p className="mt-2.5 text-[11px] italic text-slate-600 line-clamp-2 border-t border-slate-100 pt-2">
          "{topper.testimonial}"
        </p>
      )}
    </div>
  );
}
