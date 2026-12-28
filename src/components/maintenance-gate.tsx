import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Wrench, Clock, ShieldCheck } from "lucide-react";

export interface MaintenanceConfig {
  enabled: boolean;
  title: string;
  message: string;
  until: string;
}

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  enabled: false,
  title: "Site Under Maintenance",
  message:
    "We're upgrading your learning experience. All your batches, test scores, and progress are 100% safe.",
  until: "",
};

const MAINTENANCE_CATEGORY = "maintenance_config";

export async function fetchMaintenanceConfig(): Promise<MaintenanceConfig> {
  try {
    const { data, error } = await (supabase as any)
      .from("notifications")
      .select("body")
      .eq("category", MAINTENANCE_CATEGORY)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data?.body) return DEFAULT_MAINTENANCE_CONFIG;
    const parsed = typeof data.body === "string" ? JSON.parse(data.body) : data.body;
    return {
      enabled: Boolean(parsed?.enabled),
      title: parsed?.title || DEFAULT_MAINTENANCE_CONFIG.title,
      message: parsed?.message || DEFAULT_MAINTENANCE_CONFIG.message,
      until: parsed?.until || "",
    };
  } catch {
    return DEFAULT_MAINTENANCE_CONFIG;
  }
}

export async function saveMaintenanceConfig(config: MaintenanceConfig): Promise<void> {
  const { data: existing } = await (supabase as any)
    .from("notifications")
    .select("id")
    .eq("category", MAINTENANCE_CATEGORY)
    .limit(1)
    .maybeSingle();

  const payload = {
    category: MAINTENANCE_CATEGORY,
    title: "Maintenance Mode",
    body: JSON.stringify(config),
  };

  if (existing?.id) {
    const { error } = await (supabase as any)
      .from("notifications")
      .update({ body: payload.body })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await (supabase as any).from("notifications").insert(payload);
    if (error) throw error;
  }
}

export function MaintenanceGate({
  children,
  isAdmin: isAdminProp,
  pathname,
}: {
  children: ReactNode;
  isAdmin?: boolean;
  pathname: string;
}) {
  const [config, setConfig] = useState<MaintenanceConfig>(DEFAULT_MAINTENANCE_CONFIG);
  const [autoIsAdmin, setAutoIsAdmin] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    const safetyTimer = setTimeout(() => {
      if (active) setChecked(true);
    }, 1500);

    const checkAll = async () => {
      try {
        const cfgPromise = fetchMaintenanceConfig().catch(() => DEFAULT_MAINTENANCE_CONFIG);
        const adminPromise =
          isAdminProp === undefined
            ? supabase.auth
                .getSession()
                .then(async ({ data: { session } }) => {
                  if (!session?.user?.id) return false;
                  const { data: roleRow } = await (supabase as any)
                    .from("user_roles")
                    .select("role")
                    .eq("user_id", session.user.id)
                    .eq("role", "admin")
                    .maybeSingle();
                  return roleRow?.role === "admin";
                })
                .catch(() => false)
            : Promise.resolve(isAdminProp);

        const [cfg, adminResult] = await Promise.all([cfgPromise, adminPromise]);
        if (!active) return;
        setConfig(cfg);
        if (isAdminProp === undefined) setAutoIsAdmin(Boolean(adminResult));
      } finally {
        clearTimeout(safetyTimer);
        if (active) setChecked(true);
      }
    };
    checkAll();
    return () => {
      active = false;
      clearTimeout(safetyTimer);
    };
  }, [pathname, isAdminProp]);

  const isAdmin = isAdminProp ?? autoIsAdmin;

  // Only allow the secret /admin1231 entry and auth pages to bypass maintenance for non-admins
  const isBypassRoute =
    pathname.startsWith("/admin1231") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/reset-password");

  if (isBypassRoute) {
    return <>{children}</>;
  }

  // Never flash the main website before maintenance + admin status finish checking
  if (!checked) {
    return (
      <div className="min-h-screen bg-[#060911] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-indigo-400/30 border-t-amber-400 animate-spin" />
      </div>
    );
  }

  if (!config.enabled) {
    return <>{children}</>;
  }

  // Admin bypass: show full working site with a subtle amber status banner
  if (isAdmin) {
    return (
      <>
        <div className="bg-amber-500 text-slate-950 text-xs font-bold px-4 py-1.5 flex items-center justify-center gap-2 z-50">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Maintenance Mode is ON — Students see the maintenance screen, only admins can browse.</span>
        </div>
        {children}
      </>
    );
  }

  // Student / public view during maintenance (no admin link exposed)
  return (
    <div className="min-h-screen relative overflow-hidden bg-[#060911] text-white flex items-center justify-center p-6">
      <style>{`
        @keyframes sa-float-slow {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(24px, -18px) scale(1.06); }
        }
        @keyframes sa-float-rev {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(-22px, 16px) scale(1.05); }
        }
        @keyframes sa-shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(220%); }
        }
        @keyframes sa-fade-up {
          0% { opacity: 0; transform: translateY(14px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Ambient animated aurora glows */}
      <div
        className="pointer-events-none absolute -top-44 left-1/2 -translate-x-1/2 h-[540px] w-[540px] rounded-full bg-indigo-600/25 blur-[130px]"
        style={{ animation: "sa-float-slow 12s ease-in-out infinite" }}
      />
      <div
        className="pointer-events-none absolute -bottom-44 right-1/4 h-[440px] w-[440px] rounded-full bg-amber-500/15 blur-[120px]"
        style={{ animation: "sa-float-rev 14s ease-in-out infinite" }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      <div
        className="relative max-w-xl w-full rounded-3xl border border-white/12 bg-white/[0.045] backdrop-blur-2xl p-8 sm:p-11 text-center shadow-[0_32px_100px_rgba(0,0,0,0.65)] overflow-hidden"
        style={{ animation: "sa-fade-up 0.6s ease-out both" }}
      >
        {/* Top shimmer accent */}
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-white/5 overflow-hidden">
          <div
            className="h-full w-1/3 bg-gradient-to-r from-transparent via-amber-400 to-transparent"
            style={{ animation: "sa-shimmer 2.8s ease-in-out infinite" }}
          />
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300 mb-7">
          <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
          Scheduled Upgrade
        </div>

        <div className="relative w-20 h-20 mx-auto mb-6 flex items-center justify-center">
          <div className="absolute inset-0 rounded-2xl border border-amber-400/30 animate-ping opacity-20" />
          <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/30 via-indigo-500/10 to-amber-500/20 border border-white/15 text-amber-300 flex items-center justify-center shadow-inner">
            <Wrench className="w-7 h-7" />
          </div>
        </div>

        <h1 className="text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-b from-white to-slate-300 bg-clip-text text-transparent mb-3">
          {config.title}
        </h1>

        <p className="text-slate-300/90 text-sm sm:text-base leading-relaxed max-w-md mx-auto mb-7">
          {config.message}
        </p>

        {/* Smooth animated upgrade bar */}
        <div className="w-full max-w-xs mx-auto h-1.5 rounded-full bg-white/10 overflow-hidden mb-7">
          <div
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-indigo-500 via-amber-400 to-indigo-500"
            style={{ animation: "sa-shimmer 2.2s ease-in-out infinite" }}
          />
        </div>

        {config.until && (
          <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-white/[0.07] border border-white/15 text-amber-200 text-xs sm:text-sm font-bold mb-7">
            <Clock className="w-4 h-4 text-amber-300" />
            <span>Back Online: {config.until}</span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5 text-[11px] font-semibold text-slate-300 mb-7">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] py-2.5 px-2">
            Batches Safe
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] py-2.5 px-2">
            Scores Safe
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] py-2.5 px-2">
            Progress Safe
          </div>
        </div>

        <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-300">© Sarvodaya Adhyeta</span>
          <span>Need help? info.vertexsupport@gmail.com</span>
        </div>
      </div>
    </div>
  );
}

export function MaintenanceModeCard() {
  const [config, setConfig] = useState<MaintenanceConfig>(DEFAULT_MAINTENANCE_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    fetchMaintenanceConfig()
      .then(setConfig)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg("");
    try {
      await saveMaintenanceConfig(config);
      setSavedMsg(config.enabled ? "Maintenance Mode ON" : "Maintenance Mode OFF (Site Live)");
    } catch {
      setSavedMsg("Failed to save");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return null;

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 space-y-4 mb-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Maintenance Mode</h3>
            <p className="text-xs text-slate-600">
              ON karne par students ko maintenance screen dikhegi, admins ko full site.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfig((c) => ({ ...c, enabled: !c.enabled }))}
          className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider transition ${
            config.enabled
              ? "bg-amber-500 text-slate-950 shadow-sm"
              : "bg-slate-200 text-slate-700"
          }`}
        >
          {config.enabled ? "ON" : "OFF"}
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Heading</label>
          <input
            value={config.title}
            onChange={(e) => setConfig((c) => ({ ...c, title: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            placeholder="Site Under Maintenance"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">Expected Back (ETA)</label>
          <input
            value={config.until}
            onChange={(e) => setConfig((c) => ({ ...c, until: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            placeholder="27 Dec 2026, 06:00 AM IST"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] font-bold text-slate-700 mb-1">Message for Students</label>
        <textarea
          rows={2}
          value={config.message}
          onChange={(e) => setConfig((c) => ({ ...c, message: e.target.value }))}
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
        />
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-bold hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Maintenance Settings"}
        </button>
        {savedMsg && <span className="text-xs font-bold text-emerald-700">{savedMsg}</span>}
      </div>
    </div>
  );
}

async function readNotificationBody(category: string): Promise<{ id?: string; body?: string } | null> {
  const { data } = await (supabase as any)
    .from("notifications")
    .select("id, body")
    .eq("category", category)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data || null;
}

async function upsertNotificationBody(category: string, title: string, body: string) {
  const existing = await readNotificationBody(category);
  if (existing?.id) {
    const { error } = await (supabase as any)
      .from("notifications")
      .update({ body })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await (supabase as any)
      .from("notifications")
      .insert({ category, title, body });
    if (error) throw error;
  }
}

export function WebsiteReleaseCard() {
  const [busy, setBusy] = useState<"publish" | "rollback" | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [hasBackup, setHasBackup] = useState(false);

  useEffect(() => {
    readNotificationBody("dashboard_config_backup").then((row) => {
      setHasBackup(Boolean(row?.body));
    });
  }, []);

  const handlePublish = async () => {
    setBusy("publish");
    setStatusMsg("");
    try {
      const live = await readNotificationBody("dashboard_config");
      if (live?.body) {
        await upsertNotificationBody("dashboard_config_backup", "Dashboard Backup", live.body);
        setHasBackup(true);
      }
      const draft = await readNotificationBody("dashboard_config_draft");
      if (draft?.body) {
        await upsertNotificationBody("dashboard_config", "Dashboard Config", draft.body);
      }
      const ts = new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      });
      setStatusMsg(`Published live (${ts} IST). Previous version backed up.`);
    } catch {
      setStatusMsg("Publish failed — please try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleRollback = async () => {
    setBusy("rollback");
    setStatusMsg("");
    try {
      const backup = await readNotificationBody("dashboard_config_backup");
      if (!backup?.body) {
        setStatusMsg("No previous backup found yet.");
        return;
      }
      await upsertNotificationBody("dashboard_config", "Dashboard Config", backup.body);
      const ts = new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short",
      });
      setStatusMsg(`Rolled back to previous stable version (${ts} IST).`);
    } catch {
      setStatusMsg("Rollback failed — please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 space-y-3 mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">Website Release &amp; Instant Rollback</h3>
          <p className="text-xs text-slate-600">
            Publish updates safely (auto-backups current live version) or roll back in 1 click if a bug appears.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handlePublish}
            disabled={busy !== null}
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
          >
            {busy === "publish" ? "Publishing..." : "Update Website (Publish)"}
          </button>
          <button
            type="button"
            onClick={handleRollback}
            disabled={busy !== null || !hasBackup}
            className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2 text-xs font-bold disabled:opacity-40"
          >
            {busy === "rollback" ? "Rolling back..." : "Rollback Previous Version"}
          </button>
        </div>
      </div>
      {statusMsg && <div className="text-xs font-bold text-emerald-700">{statusMsg}</div>}
    </div>
  );
}
