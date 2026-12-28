import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Atom,
  Stethoscope,
  Shield,
  Landmark,
  TrainFront,
  GraduationCap,
  Building2,
  CheckCircle2,
  Sparkles,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const EXAM_GOAL_STORAGE_KEY = "sarvodaya_exam_goal_v2";

export interface ExamGoalOption {
  id: string;
  label: string;
  board: string;
  accent: string;
  ring: string;
  bg: string;
  icon: typeof Atom;
}

export const EXAM_GOALS: ExamGoalOption[] = [
  { id: "JEE", label: "JEE Main & Adv", board: "NTA · Engineering", accent: "text-blue-600", ring: "ring-blue-500/20 border-blue-500", bg: "bg-blue-50 border-blue-200", icon: Atom },
  { id: "NEET", label: "NEET UG", board: "NTA · Medical", accent: "text-emerald-600", ring: "ring-emerald-500/20 border-emerald-500", bg: "bg-emerald-50 border-emerald-200", icon: Stethoscope },
  { id: "UP Police", label: "UP Police", board: "UPPRPB · Constable & SI", accent: "text-amber-600", ring: "ring-amber-500/20 border-amber-500", bg: "bg-amber-50 border-amber-200", icon: Shield },
  { id: "SSC", label: "SSC Exams", board: "SSC · CGL, CHSL, GD", accent: "text-indigo-600", ring: "ring-indigo-500/20 border-indigo-500", bg: "bg-indigo-50 border-indigo-200", icon: Landmark },
  { id: "Railway", label: "Railway RRB", board: "RRB · NTPC & Group D", accent: "text-rose-600", ring: "ring-rose-500/20 border-rose-500", bg: "bg-rose-50 border-rose-200", icon: TrainFront },
  { id: "Teaching", label: "UPTET / Super TET", board: "Teaching · State Exams", accent: "text-purple-600", ring: "ring-purple-500/20 border-purple-500", bg: "bg-purple-50 border-purple-200", icon: GraduationCap },
  { id: "Banking", label: "Banking", board: "IBPS / SBI · PO & Clerk", accent: "text-cyan-600", ring: "ring-cyan-500/20 border-cyan-500", bg: "bg-cyan-50 border-cyan-200", icon: Building2 },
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
    const openHandler = () => setInternalOpen(true);
    window.addEventListener("sarvodaya-open-goal-modal", openHandler);
    const p = window.location.pathname;
    if (
      p.startsWith("/admin") ||
      p.startsWith("/teacher") ||
      p.startsWith("/cbt/") ||
      p.startsWith("/auth") ||
      p.startsWith("/reset-password")
    ) {
      return () => window.removeEventListener("sarvodaya-open-goal-modal", openHandler);
    }
    if (getSavedExamGoal()) {
      return () => window.removeEventListener("sarvodaya-open-goal-modal", openHandler);
    }
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active && session?.user?.id && !getSavedExamGoal()) {
        setInternalOpen(true);
      }
    });
    return () => {
      active = false;
      window.removeEventListener("sarvodaya-open-goal-modal", openHandler);
    };
  }, [controlledOpen]);

  const isOpen = controlledOpen ?? internalOpen;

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
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-[0_30px_90px_-20px_rgba(15,23,42,0.45)]"
          >
            {/* Top subtle accent bar */}
            <div className="pointer-events-none absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-indigo-500 to-amber-500" />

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
                <Sparkles className="h-3.5 w-3.5" />
                Personalize Your Study
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1E293B]">
                Choose Your Exam Goal
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                Aapke test series, practice sets, aur batches automatically is exam ke according filter honge.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[55vh] overflow-y-auto pr-1">
              {EXAM_GOALS.map((g, idx) => {
                const Icon = g.icon;
                const active = selected === g.id;
                return (
                  <motion.button
                    key={g.id}
                    type="button"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.04, duration: 0.25 }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setSelected(g.id)}
                    className={`group cursor-pointer flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-colors ${
                      idx === EXAM_GOALS.length - 1 && EXAM_GOALS.length % 2 === 1 ? "sm:col-span-2" : ""
                    } ${
                      active
                        ? `${g.ring} ring-2 bg-slate-50/90 shadow-sm`
                        : "border-[#E2E8F0] bg-white hover:border-blue-300 hover:bg-slate-50/60"
                    }`}
                  >
                    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${g.bg} ${g.accent} transition-transform group-hover:scale-105`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-sm text-[#1E293B] truncate">{g.label}</div>
                      <div className="text-[11px] font-medium text-[#475569] truncate">{g.board}</div>
                    </div>
                    {active && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 450, damping: 20 }}
                      >
                        <CheckCircle2 className={`h-5 w-5 ${g.accent} shrink-0`} />
                      </motion.div>
                    )}
                  </motion.button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <motion.button
                type="button"
                whileHover={selected ? { scale: 1.01 } : undefined}
                whileTap={selected ? { scale: 0.98 } : undefined}
                onClick={confirm}
                disabled={!selected}
                className="w-full sm:w-auto cursor-pointer rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-7 py-3 text-sm font-bold shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Continue to Dashboard →
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
