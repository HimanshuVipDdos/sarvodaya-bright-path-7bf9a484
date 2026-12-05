import { Link } from "@tanstack/react-router";
import {
  Video,
  ClipboardCheck,
  FileText,
  Trophy,
  CheckCircle2,
  ArrowUpRight,
  MapPin,
} from "lucide-react";

/**
 * Grounded institute preview card showcasing real learning pillars:
 * Live/Recorded Classes, CBT Mock Series, Bilingual PDFs, and Classroom Guidance.
 */
export function Hero3DModel() {
  return (
    <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
            Student Learning Portal
          </p>
          <h3 className="mt-0.5 text-base sm:text-lg font-bold text-slate-900">
            Complete Exam Preparation System
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> Verified Batches
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <div className="flex items-start gap-3.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 border border-red-100">
            <Video className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900">
              Live & Recorded Video Lectures
            </div>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              Structured chapter-wise classes with speed controls & anytime revision.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100">
            <ClipboardCheck className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900">
              Section-Wise CBT Mock Tests + Solutions
            </div>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              Real exam interface with instant scorecard, AIR rank, hints & step-by-step analysis.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700 border border-amber-100">
            <FileText className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-900">
              Bilingual Class Notes, DPPs & PYQs
            </div>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
              Downloadable PDFs, daily current affairs & previous year question sets.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs">
        <div className="flex items-center gap-1.5 text-slate-600">
          <MapPin className="h-3.5 w-3.5 text-slate-400" />
          <span>Offline & Online · Kasganj, UP</span>
        </div>
        <Link
          to="/results"
          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
        >
          <Trophy className="h-3.5 w-3.5" /> View Selections
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
