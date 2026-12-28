import { useEffect, useState } from "react";
import { Atom, Stethoscope, Shield, Landmark, TrainFront, GraduationCap, Building2, CheckCircle2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const EXAM_GOAL_STORAGE_KEY = "sarvodaya_exam_goal";

export interface ExamGoalOption {
  id: string;
  label: string;
  board: string;
  accent: string;
  bg: string;
  icon: typeof Atom;
}

export const EXAM_GOALS: ExamGoalOption[] = [
  { id: "JEE", label: "JEE Main & Adv", board: "NTA · Engineering", accent: "text-blue-600", bg: "bg-blue-50 border-blue-200", icon: Atom },
  { id: "NEET", label: "NEET UG", board: "NTA · Medical", accent: "text-emerald-600", bg: "bg-emerald-50 border-emerald-200", icon: Stethoscope },
  { id: "UP Police", label: "UP Police", board: "UPPRPB · Constable & SI", accent: "text-amber-600", bg: "bg-amber-50 border-amber-200", icon: Shield },
  { id: "SSC", label: "SSC Exams", board: "SSC · CGL, CHSL, GD", accent: "text-indigo-600", bg: "bg-indigo-50 border-indigo-200", icon: Landmark },
  { id: "Railway", label: "Railway RRB", board: "RRB · NTPC & Group D", accent: "text-rose-600", bg: "bg-rose-50 border-rose-200", icon: TrainFront },
  { id: "Teaching", label: "UPTET / Super TET", board: "Teaching · State Exams", accent: "text-purple-600", bg: "bg-purple-50 border-purple-200", icon: GraduationCap },
  { id: "Banking", label: "Banking", board: "IBPS / SBI · PO & Clerk", accent: "text-cyan-600", bg: "bg-cyan-50 border-cyan-200", icon: Building2 },
];

export function getSavedExamGoal(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(EXAM_GOAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setSavedExamGoal(goalId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(EXAM_GOAL_STORAGE_KEY, goalId);
    window.dispatchEvent(new CustomEvent("sarvodaya-goal-change", { detail: goalId }));
  } catch {
    // ignore storage errors
  }
}

export function ExamGoalModal({
  open: controlledOpen,
  onClose,
  onSelect,
}: {
  open?: boolean;
  onClose?: () => void;
  onSelect?: (goalId: string) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [selected, setSelected] = useState<string>(() => getSavedExamGoal() || "");

  useEffect(() => {
    if (controlledOpen !== undefined) return;
    if (typeof window === "undefined") return;
    const p = window.location.pathname;
    if (
      p.startsWith("/admin") ||
      p.startsWith("/teacher") ||
      p.startsWith("/cbt/") ||
      p.startsWith("/auth") ||
      p.startsWith("/reset-password")
    ) {
      return;
    }
    if (getSavedExamGoal()) return;
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active && session?.user?.id && !getSavedExamGoal()) {
        setInternalOpen(true);
      }
    });
    return () => {
      active = false;
    };
  }, [controlledOpen]);

  const isOpen = controlledOpen ?? internalOpen;
  if (!isOpen) return null;

  const close = () => {
    setInternalOpen(false);
    onClose?.();
  };

  const confirm = () => {
    if (!selected) return;
    setSavedExamGoal(selected);
    onSelect?.(selected);
    close();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-2xl rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-2xl">
        {getSavedExamGoal() && (
          <button
            type="button"
            onClick={close}
            aria-label="Close exam goal picker"
            className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer transition"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-700 mb-3">
            Personalize Your Study
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1E293B]">
            Select Your Exam Goal
          </h2>
          <p className="mt-1.5 text-sm text-[#475569]">
            Aapke test series, practice sets, aur batches automatically is exam ke according filter honge.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[55vh] overflow-y-auto pr-1">
          {EXAM_GOALS.map((g) => {
            const Icon = g.icon;
            const active = selected === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelected(g.id)}
                className={`group cursor-pointer flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-all duration-200 ${
                  active
                    ? "border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20"
                    : "border-[#E2E8F0] bg-white hover:border-blue-300 hover:bg-slate-50/70"
                }`}
              >
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${g.bg} ${g.accent}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-[#1E293B] truncate">{g.label}</div>
                  <div className="text-[11px] font-medium text-[#475569] truncate">{g.board}</div>
                </div>
                {active && <CheckCircle2 className="h-5 w-5 text-[#2563EB] shrink-0" />}
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={confirm}
            disabled={!selected}
            className="w-full sm:w-auto cursor-pointer rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-7 py-3 text-sm font-bold shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Continue to Dashboard →
          </button>
        </div>
      </div>
    </div>
  );
}
