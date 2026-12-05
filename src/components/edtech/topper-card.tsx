import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TopperData {
  id: string;
  student_name: string;
  exam_name: string;
  rank_or_marks?: string | null;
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
  const isTopRank =
    topper.rank_or_marks &&
    (topper.rank_or_marks.toLowerCase().includes("air 1") ||
      topper.rank_or_marks.toLowerCase().includes("rank 1") ||
      topper.rank_or_marks.toLowerCase().includes("top"));

  return (
    <div
      className={cn(
        "flex h-full flex-col items-center rounded-2xl border bg-white p-4 sm:p-5 text-center transition-shadow hover:shadow-md",
        isTopRank ? "border-amber-300 shadow-xs" : "border-slate-200 shadow-2xs",
      )}
    >
      {/* Student Photo */}
      <div
        className={cn(
          "mb-3 h-20 w-20 overflow-hidden rounded-full border-2 p-0.5",
          isTopRank ? "border-amber-400" : "border-slate-200",
        )}
      >
        <div className="h-full w-full overflow-hidden rounded-full bg-slate-100">
          {topper.photo_url ? (
            <img
              src={topper.photo_url}
              alt={topper.student_name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-slate-100 text-2xl font-bold text-slate-700">
              {topper.student_name.charAt(0)}
            </div>
          )}
        </div>
      </div>

      {/* Rank / Marks Badge */}
      <div
        className={cn(
          "mb-2 inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
          isTopRank
            ? "bg-amber-100 text-amber-900 border border-amber-200"
            : "bg-slate-100 text-slate-800 border border-slate-200",
        )}
      >
        <Trophy className="h-3 w-3 text-amber-600" />
        <span>{topper.rank_or_marks || "SELECTED"}</span>
      </div>

      <h4 className="text-sm font-bold text-slate-900 leading-snug line-clamp-1">
        {topper.student_name}
      </h4>

      <p className="mt-0.5 text-[11px] font-semibold text-indigo-600 uppercase tracking-wide">
        {topper.exam_name}
      </p>

      {topper.batch_name && (
        <p className="mt-1.5 text-[11px] text-slate-500 line-clamp-1">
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
