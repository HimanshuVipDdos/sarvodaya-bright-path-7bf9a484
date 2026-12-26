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
    is_published: true,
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

  useEffect(() => {
    let active = true;
    fetchMaintenanceConfig().then((cfg) => {
      if (active) setConfig(cfg);
    });
    if (isAdminProp === undefined) {
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (!session?.user?.id || !active) return;
        const { data: roleRow } = await (supabase as any)
          .from("user_roles")
          .select("role")
          .eq("user_id", session.user.id)
          .eq("role", "admin")
          .maybeSingle();
        if (active && roleRow?.role === "admin") setAutoIsAdmin(true);
      });
    }
    return () => {
      active = false;
    };
  }, [pathname, isAdminProp]);

  const isAdmin = isAdminProp ?? autoIsAdmin;

  // Always allow admin routes and auth login so admins can never lock themselves out
  const isBypassRoute =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/reset-password");

  if (!config.enabled || isBypassRoute) {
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

  // Student / public view during maintenance
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white/5 backdrop-blur-md border border-white/10 rounded-3xl p-8 text-center shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center mx-auto mb-5">
          <Wrench className="w-8 h-8" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight mb-3">
          {config.title}
        </h1>
        <p className="text-slate-300 text-sm sm:text-base leading-relaxed mb-6">
          {config.message}
        </p>
        {config.until && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/15 text-amber-200 text-xs font-bold mb-6">
            <Clock className="w-4 h-4" />
            <span>Expected back: {config.until}</span>
          </div>
        )}
        <div className="pt-4 border-t border-white/10 flex items-center justify-center gap-4 text-xs text-slate-400">
          <span>© Sarvodaya Adhyeta</span>
          <a href="/auth" className="text-indigo-300 hover:text-white underline underline-offset-2">
            Admin Login
          </a>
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
