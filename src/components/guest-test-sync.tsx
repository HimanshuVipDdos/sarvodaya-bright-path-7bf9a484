import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { submitGuestTestAttempt } from "@/lib/cbt.functions";

const GUEST_STORAGE_KEY = "pending_guest_test_submission";

export function GuestTestSync() {
  const navigate = useNavigate();
  const submitGuest = useServerFn(submitGuestTestAttempt);
  const syncingRef = useRef(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const processPending = async () => {
      if (syncingRef.current || typeof window === "undefined") return;
      const raw = localStorage.getItem(GUEST_STORAGE_KEY);
      if (!raw) return;

      let parsed: any = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        localStorage.removeItem(GUEST_STORAGE_KEY);
        return;
      }

      if (!parsed || parsed.status !== "awaiting_login" || !parsed.test_id) return;

      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return;

      syncingRef.current = true;
      setSyncing(true);

      try {
        const res = await submitGuest({
          data: {
            test_id: parsed.test_id,
            question_ids: Array.isArray(parsed.question_ids) ? parsed.question_ids : undefined,
            answers: Array.isArray(parsed.answers) ? parsed.answers : [],
            time_spent_by_question: parsed.time_spent_by_question || undefined,
            bookmarked_question_ids: Array.isArray(parsed.bookmarked_question_ids)
              ? parsed.bookmarked_question_ids
              : undefined,
          },
        });
        localStorage.removeItem(GUEST_STORAGE_KEY);
        syncingRef.current = false;
        setSyncing(false);
        toast.success("Score & All-India Rank calculated!");
        navigate({
          to: "/cbt/$testId/result",
          params: { testId: parsed.test_id },
          search: { attempt: res.attempt_id } as any,
        });
      } catch (err: any) {
        syncingRef.current = false;
        setSyncing(false);
        toast.error(err?.message || "Could not sync your test submission.");
      }
    };

    processPending();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user && (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "TOKEN_REFRESHED")) {
        processPending();
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [navigate, submitGuest]);

  if (!syncing) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4">
      <div className="max-w-sm w-full rounded-3xl bg-white p-8 text-center shadow-2xl space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-100">
          <Trophy className="h-7 w-7 text-indigo-600 animate-bounce" />
        </div>
        <h3 className="text-lg font-black text-slate-900">
          Calculating your Score &amp; AIR Rank...
        </h3>
        <p className="text-xs text-slate-500">
          Saving your official attempt and generating step-by-step solutions.
        </p>
        <div className="flex justify-center pt-1">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      </div>
    </div>
  );
}
