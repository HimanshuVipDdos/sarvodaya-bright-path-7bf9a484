import { useEffect, useState } from "react";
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
  Plus,
  Menu,
  X,
  MessageSquare,
  LifeBuoy,
  Headphones,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const ADMIN_SECTIONS = [
  {
    title: "Academics & Content",
    items: [
      { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
      { to: "/admin/batches", label: "Batches & Classroom", icon: Layers },
      { to: "/admin/live-classes", label: "Live / Simulive", icon: Radio },
      { to: "/admin/lectures", label: "Lectures", icon: Video },
      { to: "/admin/pdfs", label: "PDF Notes", icon: FileText },
      { to: "/admin/dpps", label: "DPPs", icon: FileText },
      { to: "/admin/cbt", label: "CBT & Mock Tests", icon: ClipboardList },
    ],
  },
  {
    title: "Operations & Comms",
    items: [
      { to: "/admin/students", label: "Students", icon: Users },
      { to: "/admin/enrollments", label: "Enrollments", icon: CreditCard },
      { to: "/admin/faculty", label: "Faculty", icon: Award },
      { to: "/admin/broadcast", label: "Broadcast & Mail", icon: Megaphone },
      { to: "/admin/support-promos", label: "Support & Promos", icon: MessageSquare },
      { to: "/admin/student-support", label: "Student Support", icon: LifeBuoy },
      { to: "/support-desk", label: "Care Desk CRM", icon: Headphones },
      { to: "/admin/landing-settings", label: "Site Settings", icon: Settings },
    ],
  },
];

function StandaloneAdminLayout() {
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("sarvodaya_admin_gate") !== "1") {
        window.location.replace("/");
      }
    } catch {
      window.location.replace("/");
    }
  }, []);

  const navContent = (
    <>
      <nav className="flex-1 overflow-y-auto p-3 space-y-5">
        {ADMIN_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
              {section.title}
            </div>
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to as any}
                  onClick={() => setMobileMenuOpen(false)}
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
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-800">
        <Link
          to="/dashboard"
          className="flex items-center justify-between rounded-xl bg-slate-800/70 hover:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition"
        >
          <span>View as Learner</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Dedicated Standalone Admin Sidebar */}
      <aside className="hidden md:flex w-64 shrink-0 flex-col bg-[#0F172A] text-slate-200 border-r border-slate-800 sticky top-0 h-screen">
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-slate-800">
          <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white tracking-wide">SARVODAYA OPS</div>
            <div className="text-[10px] text-slate-400">Admin Console</div>
          </div>
        </div>
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] flex flex-col bg-[#0F172A] text-slate-200 h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="text-xs font-extrabold text-white tracking-wide">SARVODAYA OPS</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Standalone Admin Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 border border-indigo-100">
              <ShieldCheck className="h-3.5 w-3.5" /> Faculty &amp; Ops Portal
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/admin/live-classes"
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition"
            >
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span className="hidden sm:inline">Go Live Now</span>
              <span className="sm:hidden">Live</span>
            </Link>
            <Link
              to="/admin/batches"
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition"
            >
              <Plus className="h-3.5 w-3.5" /> New Batch
            </Link>
            <Link
              to="/dashboard"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              View as Learner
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
