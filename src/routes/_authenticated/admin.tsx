import { createFileRoute, Link, Outlet, redirect, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Layers,
  Radio,
  Video,
  FileText,
  ClipboardList,
  Users,
  CreditCard,
  Award,
  Megaphone,
  Settings,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const ADMIN_NAV = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/batches", label: "Batches & Classroom", icon: Layers },
  { to: "/admin/live-classes", label: "Live / Simulive", icon: Radio },
  { to: "/admin/lectures", label: "Lectures", icon: Video },
  { to: "/admin/pdfs", label: "PDF Notes", icon: FileText },
  { to: "/admin/dpps", label: "DPPs", icon: FileText },
  { to: "/admin/cbt", label: "CBT & Mock Tests", icon: ClipboardList },
  { to: "/admin/students", label: "Students", icon: Users },
  { to: "/admin/enrollments", label: "Enrollments", icon: CreditCard },
  { to: "/admin/faculty", label: "Faculty", icon: Award },
  { to: "/admin/broadcast", label: "Broadcast", icon: Megaphone },
  { to: "/admin/landing-settings", label: "Site Settings", icon: Settings },
];

function StandaloneAdminLayout() {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Dedicated Standalone Admin Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col bg-[#0F172A] text-slate-200 border-r border-slate-800">
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-slate-800">
          <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white tracking-wide">SARVODAYA ADMIN</div>
            <div className="text-[10px] text-slate-400">Command Console (/admin1231)</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to as any}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition",
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <Link
            to="/dashboard"
            className="flex items-center justify-between rounded-xl bg-slate-800/70 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition"
          >
            <span>Student Portal</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </aside>

      {/* Main Standalone Admin Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="md:hidden inline-flex items-center gap-1.5 font-extrabold text-xs text-slate-900">
              <ShieldCheck className="h-4 w-4 text-indigo-600" /> ADMIN CONSOLE
            </span>
            <span className="hidden md:inline text-xs font-semibold text-slate-500">
              Dedicated Faculty &amp; Operations Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/admin"
              className="md:hidden rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700"
            >
              Menu
            </Link>
            <Link
              to="/dashboard"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Exit to Student View
            </Link>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

// This layout route strictly protects all /admin/* routes
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    let user = sessionData?.session?.user ?? null;
    if (!user) {
      const { data: userData } = await supabase.auth.getUser();
      user = userData?.user ?? null;
    }
    if (!user) throw redirect({ to: "/auth" });

    // Verify admin or teacher role
    const { data: roles, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (error || !roles?.some(r => r.role === "admin" || r.role === "teacher")) {
      // If neither admin nor teacher, kick back to student dashboard
      throw redirect({ to: "/dashboard" });
    }
  },
  component: StandaloneAdminLayout,
});
