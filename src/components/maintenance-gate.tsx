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
      .from("site_content")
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
    .from("site_content")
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
      .from("site_content")
      .update({ body: payload.body })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await (supabase as any).from("site_content").insert(payload);
    if (error) throw error;
  }
}

export function MaintenanceGate({
  children,
  isAdmin,
  pathname,
}: {
  children: ReactNode;
  isAdmin: boolean;
  pathname: string;
}) {
  const [config, setConfig] = useState<MaintenanceConfig>(DEFAULT_MAINTENANCE_CONFIG);

  useEffect(() => {
    let active = true;
    fetchMaintenanceConfig().then((cfg) => {
      if (active) setConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, [pathname]);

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
