import { useState, useEffect, useRef, useCallback } from "react";
import { ShieldAlert, Lock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/**
 * Cache for the student's profile to avoid repeated Supabase queries across renders.
 */
let cachedStudentProfile: {
  rawUid: string;
  fullName: string;
  phone: string;
  userId: string;
} | null = null;

export function clearCachedStudentWatermark() {
  cachedStudentProfile = null;
}

export function useStudentWatermarkInfo() {
  const [info, setInfo] = useState<{
    fullName: string;
    phone: string;
    userId: string;
  } | null>(cachedStudentProfile);

  useEffect(() => {
    let isMounted = true;

    async function fetchUser() {
      try {
        const { data: userData } = await supabase.auth.getUser();
        const uid = userData.user?.id;
        if (!uid) {
          cachedStudentProfile = null;
          if (isMounted) setInfo(null);
          return;
        }
        if (cachedStudentProfile && cachedStudentProfile.rawUid === uid) {
          if (isMounted) setInfo(cachedStudentProfile);
          return;
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, phone")
          .eq("id", uid)
          .maybeSingle();

        const studentData = {
          rawUid: uid,
          fullName: profile?.full_name?.trim() || "Student",
          phone: profile?.phone?.trim() || userData.user?.email || "Protected",
          userId: `SB-${uid.slice(0, 6).toUpperCase()}`,
        };

        cachedStudentProfile = studentData;
        if (isMounted) setInfo(studentData);
      } catch {
        // Ignore fallback
      }
    }

    void fetchUser();

    // Prevent cross-account watermark PII leaks when users sign out or switch accounts
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUid = session?.user?.id;
      if (event === "SIGNED_OUT" || !nextUid) {
        cachedStudentProfile = null;
        if (isMounted) setInfo(null);
      } else if (!cachedStudentProfile || cachedStudentProfile.rawUid !== nextUid) {
        cachedStudentProfile = null;
        void fetchUser();
      }
    });

    return () => {
      isMounted = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  return info;
}

/**
 * Hook to guard against DevTools, inspect shortcuts, view-source, save, print,
 * copy (optional), and right-click on protected classroom content.
 *
 * NOTE: Client-side guards deter casual piracy/copying but cannot stop
 * OS-level screen recorders or external cameras. Always pair with server-side
 * enrollment checks, RLS, and forensic watermarking.
 */
export function useDevToolsGuard({
  enabled = true,
  blockCopy = false,
  onDevToolsDetected,
  onDevToolsClosed,
}: {
  enabled?: boolean;
  blockCopy?: boolean;
  onDevToolsDetected?: () => void;
  onDevToolsClosed?: () => void;
} = {}) {
  const [isDevToolsOpen, setIsDevToolsOpen] = useState(false);
  const isOpenRef = useRef(false);
  const onDetectedRef = useRef(onDevToolsDetected);
  const onClosedRef = useRef(onDevToolsClosed);

  useEffect(() => {
    onDetectedRef.current = onDevToolsDetected;
  }, [onDevToolsDetected]);

  useEffect(() => {
    onClosedRef.current = onDevToolsClosed;
  }, [onDevToolsClosed]);

  const setDevToolsState = useCallback((open: boolean) => {
    if (isOpenRef.current !== open) {
      isOpenRef.current = open;
      setIsDevToolsOpen(open);
      if (open) {
        onDetectedRef.current?.();
      } else {
        onClosedRef.current?.();
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    // 1. Keyboard shortcut blocker
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      const isF12 = e.key === "F12" || e.keyCode === 123;
      const key = (e.key || "").toLowerCase();
      const isDevInspect =
        (e.ctrlKey && e.shiftKey && (key === "i" || key === "j" || key === "c")) ||
        (e.metaKey && e.altKey && (key === "i" || key === "j" || key === "c"));
      const isSourceOrSave =
        (e.ctrlKey || e.metaKey) && (key === "u" || key === "s" || key === "p");
      const isCopyCut =
        blockCopy && !isEditable && (e.ctrlKey || e.metaKey) && (key === "c" || key === "x" || key === "a");

      if (isF12 || isDevInspect || isSourceOrSave || isCopyCut) {
        e.preventDefault();
        e.stopPropagation();
        toast.error(
          isCopyCut
            ? "Content Protection: Copying protected course material is disabled."
            : "Security Alert: Inspection, save, and print shortcuts are disabled for paid courses.",
          {
            id: "anti-piracy-key",
            duration: 2500,
          },
        );
      }
    };

    const handleCopyOrDrag = (e: Event) => {
      if (!blockCopy) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
    };

    // 2. Active DevTools open detection using dimension delta (Desktop only)
    const checkDevTools = () => {
      const isMobile =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        (typeof window !== "undefined" && "ontouchstart" in window && window.innerWidth < 1024);

      if (isMobile) {
        if (isOpenRef.current) setDevToolsState(false);
        return;
      }

      const widthDelta = window.outerWidth - window.innerWidth;
      const heightDelta = window.outerHeight - window.innerHeight;
      const isDocked =
        (widthDelta > 160 || heightDelta > 160) &&
        window.innerWidth > 400 &&
        window.innerHeight > 300;

      if (isDocked) {
        setDevToolsState(true);
        return;
      }

      if (isOpenRef.current && !isDocked) {
        setDevToolsState(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    if (blockCopy) {
      document.addEventListener("copy", handleCopyOrDrag, { capture: true });
      document.addEventListener("cut", handleCopyOrDrag, { capture: true });
      document.addEventListener("dragstart", handleCopyOrDrag, { capture: true });
    }
    window.addEventListener("resize", checkDevTools);
    const interval = setInterval(checkDevTools, 1200);

    return () => {
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
      if (blockCopy) {
        document.removeEventListener("copy", handleCopyOrDrag, { capture: true });
        document.removeEventListener("cut", handleCopyOrDrag, { capture: true });
        document.removeEventListener("dragstart", handleCopyOrDrag, { capture: true });
      }
      window.removeEventListener("resize", checkDevTools);
      clearInterval(interval);
    };
  }, [enabled, blockCopy, setDevToolsState]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  return { isDevToolsOpen, handleContextMenu };
}

/**
 * Dynamic Floating / Tiled Forensic Watermark.
 * - `floating` (default): drifts across the video canvas every 6-8 seconds.
 * - `tiled`: subtle diagonal repeating watermark grid for PDFs, DPPs, and CBT papers.
 * Includes MutationObserver tamper detection for both attribute edits and node removal.
 */
export function DynamicWatermark({
  variant = "floating",
  onTamperDetected,
}: {
  variant?: "floating" | "tiled" | "subtle";
  onTamperDetected?: () => void;
}) {
  const student = useStudentWatermarkInfo();
  const watermarkRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: "28%", left: "24%" });
  const [remountKey, setRemountKey] = useState(0);

  // Drift randomly across video frame
  useEffect(() => {
    if (variant !== "floating") return;
    const moveWatermark = () => {
      const randomTop = Math.floor(15 + Math.random() * 62) + "%";
      const randomLeft = Math.floor(15 + Math.random() * 62) + "%";
      setPos({ top: randomTop, left: randomLeft });
    };
    const interval = setInterval(moveWatermark, 6500);
    return () => clearInterval(interval);
  }, [variant]);

  // MutationObserver tamper detection (style hiding OR DOM deletion)
  useEffect(() => {
    const el = watermarkRef.current;
    if (!el || typeof MutationObserver === "undefined") return;
    const parent = el.parentElement;

    const attrObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes") {
          const target = m.target as HTMLElement;
          const style = window.getComputedStyle(target);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            parseFloat(style.opacity) < 0.05
          ) {
            onTamperDetected?.();
            setRemountKey((k) => k + 1);
          }
        }
      }
    });
    attrObserver.observe(el, {
      attributes: true,
      attributeFilter: ["style", "class", "hidden"],
    });

    let childObserver: MutationObserver | null = null;
    if (parent) {
      childObserver = new MutationObserver((mutations) => {
        for (const m of mutations) {
          m.removedNodes.forEach((node) => {
            if (node === el) {
              onTamperDetected?.();
              setRemountKey((k) => k + 1);
            }
          });
        }
      });
      childObserver.observe(parent, { childList: true });
    }

    return () => {
      attrObserver.disconnect();
      childObserver?.disconnect();
    };
  }, [onTamperDetected, remountKey, student]);

  if (!student) return null;

  if (variant === "tiled" || variant === "subtle") {
    const stamp = `${student.fullName} • ${student.phone} • ${student.userId}`;
    const tiles = Array.from({ length: variant === "tiled" ? 12 : 6 });
    return (
      <div
        key={remountKey}
        ref={watermarkRef}
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 z-[25] overflow-hidden grid grid-cols-2 sm:grid-cols-3 gap-6 p-6"
      >
        {tiles.map((_, idx) => (
          <div
            key={idx}
            className={
              variant === "tiled"
                ? "flex items-center justify-center -rotate-24 text-[11px] sm:text-xs font-mono font-semibold text-slate-900/12 whitespace-nowrap tracking-wide"
                : "flex items-center justify-center -rotate-20 text-[10px] sm:text-[11px] font-mono font-medium text-slate-700/10 whitespace-nowrap tracking-wide"
            }
          >
            {stamp}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      key={remountKey}
      ref={watermarkRef}
      aria-hidden="true"
      style={{
        top: pos.top,
        left: pos.left,
        transition:
          "top 2.2s cubic-bezier(0.4, 0, 0.2, 1), left 2.2s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
      className="absolute pointer-events-none select-none z-20 flex flex-col items-start gap-0.5 px-2 py-1 rounded bg-black/35 border border-white/10 text-white/40 font-mono text-[10px] tracking-tight leading-tight shadow-xs transform -translate-x-1/2 -translate-y-1/2 -rotate-6"
    >
      <div className="flex items-center gap-1 font-semibold text-white/45">
        <Lock className="h-2.5 w-2.5 opacity-60" />
        <span>{student.fullName}</span>
      </div>
      <div className="text-[9px] opacity-85">{student.phone}</div>
      <div className="text-[8px] opacity-70">ID: {student.userId}</div>
    </div>
  );
}

/**
 * DevTools Security Overlay - instantly obscures player/document if inspection is active.
 */
export function DevToolsSecurityOverlay({ onDismiss }: { onDismiss?: () => void }) {
  return (
    <div className="absolute inset-0 z-50 bg-black flex flex-col items-center justify-center p-6 text-center select-none animate-in fade-in duration-200">
      <div className="h-16 w-16 rounded-2xl bg-red-600/20 border border-red-500/40 flex items-center justify-center mb-4 ring-8 ring-red-500/10">
        <ShieldAlert className="h-8 w-8 text-red-500 animate-pulse" />
      </div>
      <h2 className="text-xl font-bold text-white mb-2 tracking-wide">
        Security Protection Active
      </h2>
      <p className="text-sm text-zinc-300 max-w-md mb-4 leading-relaxed">
        Developer Tools and inspection are disabled for protected course content. Access has been temporarily paused.
      </p>
      <div className="rounded-xl bg-red-950/40 border border-red-800/40 p-3.5 text-xs text-red-200/90 max-w-sm flex items-center gap-2">
        <Lock className="h-4 w-4 shrink-0 text-red-400" />
        <span>Close Developer Tools (F12) to resume your class.</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="mt-6 px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition active:scale-95 border border-white/10"
        >
          Check Again
        </button>
      )}
    </div>
  );
}
