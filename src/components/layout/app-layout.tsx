import { ReactNode, useState, useEffect, useRef, useCallback } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { 
  BookOpen, 
  Library, 
  Layers, 
  FileText, 
  MapPin, 
  Users, 
  Trophy, 
  Image as ImageIcon,
  GraduationCap,
  Bell,
  Search,
  Menu,
  X,
  Shield,
  Moon,
  Sun,
  ChevronDown,
  Target,
  User,
  LogOut,
  Radio,
  BarChart3,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SITE } from "@/lib/site";
import { cn, isClassLiveNow } from "@/lib/utils";

export function AppLayout({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("theme") === "dark";
    }
    return false;
  });

  // Apply / remove dark class on <html> whenever `dark` changes
  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [dark]);

  // Check if current logged-in user is a registered admin
  const { data: isAdmin = false } = useQuery({
    queryKey: ["auth", "is-admin-layout"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return false;
      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id);
      return roles?.some((r) => r.role === "admin") ?? false;
    },
    staleTime: 1000 * 60 * 5,
  });

  // Check if student has any active live classes in their enrolled batches
  const { data: hasActiveLiveClass = false } = useQuery({
    queryKey: ["auth", "has-active-live-class"],
    queryFn: async () => {
      try {
        const { data: userData } = await supabase.auth.getUser();
        const userId = userData?.user?.id;
        if (!userId) return false;

        const [enrollmentsRes, liveRes] = await Promise.all([
          supabase.from("enrollments").select("batch_id").eq("user_id", userId),
          (supabase as any).from("live_classes").select("id, batch_id, is_live, status, scheduled_at, end_at, duration_minutes, recorded_lecture_id"),
        ]);

        const enrolledSet = new Set((enrollmentsRes.data ?? []).map((e) => e.batch_id));
        if (enrolledSet.size === 0) return false;

        const nowMs = Date.now();
        return ((liveRes.data ?? []) as any[]).some(
          (lc: any) => lc.batch_id && enrolledSet.has(lc.batch_id) && isClassLiveNow(lc, nowMs)
        );
      } catch {
        return false;
      }
    },
    refetchInterval: 10000,
  });

  const queryClient = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel("layout-live-class-watcher")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "live_classes" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["auth", "has-active-live-class"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  // Fetch student's real name
  const { data: studentName = "" } = useQuery({
    queryKey: ["auth", "student-name-layout"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return "";
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", userData.user.id)
        .maybeSingle();
      return profile?.full_name || userData.user.user_metadata?.full_name || userData.user.email?.split("@")[0] || "Student";
    },
    staleTime: 1000 * 60 * 5,
  });

  // First name only for display
  const firstName = (studentName as string).split(" ")[0] || "Student";

  // Goal/exam selection - stored in profile
  const GOALS = [
    "UP Police",
    "SSC CGL",
    "SSC CHSL",
    "SSC MTS",
    "Railway NTPC",
    "Railway Group D",
    "UPSC CSE",
    "UP PCS",
    "Defence (NDA/CDS)",
    "Banking (IBPS/SBI)",
    "UP Lekhpal",
    "Other",
  ];

  const [goalOpen, setGoalOpen] = useState(false);
  const [studentGoal, setStudentGoal] = useState<string | null>(null);
  const goalRef = useRef<HTMLDivElement>(null);

  // Load goal from profile
  const { data: profileGoal } = useQuery({
    queryKey: ["auth", "student-goal-layout"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user) return null;
      const { data: profile } = await supabase
        .from("profiles")
        .select("exam_goal")
        .eq("id", userData.user.id)
        .maybeSingle();
      return (profile as { exam_goal?: string } | null)?.exam_goal || null;
    },
    staleTime: 1000 * 60 * 5,
  });

  useEffect(() => {
    if (profileGoal !== undefined) setStudentGoal(profileGoal);
  }, [profileGoal]);

  // Close dropdown on outside click
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  // Fetch student/admin email
  const { data: userEmail = "" } = useQuery({
    queryKey: ["auth", "user-email-layout"],
    queryFn: async () => {
      const { data: userData } = await supabase.auth.getUser();
      return userData?.user?.email || "";
    },
    staleTime: 1000 * 60 * 5,
  });

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/";
  };

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (goalRef.current && !goalRef.current.contains(e.target as Node)) {
        setGoalOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const saveGoal = useCallback(async (goal: string) => {
    setStudentGoal(goal);
    setGoalOpen(false);
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) return;
    await (supabase as any)
      .from("profiles")
      .update({ exam_goal: goal })
      .eq("id", userData.user.id);
  }, []);

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-slate-950">
      {/* MOBILE OVERLAY */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black/50 md:hidden" 
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 flex-col bg-white dark:bg-slate-900 border-r border-border/50 dark:border-slate-800 shadow-[4px_0_24px_rgba(0,0,0,0.02)] transition-transform duration-300 md:flex md:translate-x-0",
        sidebarOpen ? "flex translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex h-[72px] shrink-0 items-center justify-between px-6 border-b border-border/40 dark:border-slate-800">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 shadow-md shadow-slate-900/20">
              <GraduationCap className="h-5 w-5 text-white" />
            </div>
            <div className="text-[17px] font-black tracking-tight text-slate-900 leading-none">
              {SITE.name}
            </div>
          </Link>
          <button 
            className="md:hidden text-slate-500 hover:text-slate-700" 
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto py-5 px-4 custom-scrollbar">
          <div className="mb-7">
            <div className="px-3 mb-2.5 text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Learn Online
            </div>
            <nav className="space-y-0.5">
              <NavItem
                to="/dashboard"
                icon={BookOpen}
                label="Study"
                active={pathname === "/dashboard"}
                onClick={() => setSidebarOpen(false)}
                badge={
                  hasActiveLiveClass ? (
                    <span className="relative overflow-hidden inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-red-600 via-rose-600 to-red-600 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white live-badge-glow border border-red-300/40 shadow-xs">
                      <span className="live-shimmer" />
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-95" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                      </span>
                      <Radio className="h-2.5 w-2.5" />
                      <span>LIVE</span>
                    </span>
                  ) : null
                }
              />
              <NavItem
                to="/my-batches"
                icon={Layers}
                label="My Batches"
                active={pathname.startsWith("/my-batches") || pathname.startsWith("/my-batch")}
                onClick={() => setSidebarOpen(false)}
                badge={
                  hasActiveLiveClass ? (
                    <span className="relative overflow-hidden inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-red-600 via-rose-600 to-red-600 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white live-badge-glow border border-red-300/40 shadow-xs">
                      <span className="live-shimmer" />
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-95" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                      </span>
                      <Radio className="h-2.5 w-2.5" />
                      <span>LIVE</span>
                    </span>
                  ) : null
                }
              />
              <NavItem to="/free-study-material" icon={Library} label="Library" active={pathname.startsWith("/free-study-material")} onClick={() => setSidebarOpen(false)} />
              <NavItem to="/current-affairs" icon={Bell} label="Current Affairs" active={pathname.startsWith("/current-affairs")} onClick={() => setSidebarOpen(false)} />
            </nav>
          </div>

          <div className="mb-7">
            <div className="px-3 mb-2.5 text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Study Packs
            </div>
            <nav className="space-y-0.5">
              <NavItem to="/batches" icon={Layers} label="Batches" active={pathname.startsWith("/batches") || pathname.startsWith("/my-batch")} onClick={() => setSidebarOpen(false)} />
              <NavItem to="/mock-tests" icon={FileText} label="Test Series" active={pathname.startsWith("/mock-tests") && !(typeof window !== "undefined" && window.location.search.includes("mode=practice"))} onClick={() => setSidebarOpen(false)} />
              <NavItem to="/mock-tests?mode=practice" icon={FileText} label="Practice" active={pathname.startsWith("/mock-tests") && typeof window !== "undefined" && window.location.search.includes("mode=practice")} onClick={() => setSidebarOpen(false)} />
            </nav>
          </div>

          <div className="mb-7">
            <div className="px-3 mb-2.5 text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Explore
            </div>
            <nav className="space-y-0.5">
              <NavItem to="/faculty" icon={Users} label="Faculty" active={pathname.startsWith("/faculty")} onClick={() => setSidebarOpen(false)} />
              <NavItem to="/results" icon={Trophy} label="Results" active={pathname.startsWith("/results")} onClick={() => setSidebarOpen(false)} />
              <NavItem to="/gallery" icon={ImageIcon} label="Gallery" active={pathname.startsWith("/gallery")} onClick={() => setSidebarOpen(false)} />
              <NavItem to="/contact" icon={MapPin} label="Centres" active={pathname.startsWith("/contact")} onClick={() => setSidebarOpen(false)} />
            </nav>
          </div>
        </div>
      </aside>

      {/* MAIN WRAPPER */}
      <div className="flex flex-1 flex-col md:pl-64 min-w-0">
        {/* HEADER (PW Vanguard Floating Glassmorphic Style) */}
        <header className="sticky top-0 z-30 flex h-[72px] shrink-0 items-center gap-x-4 border-b border-white/10 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/80 px-4 backdrop-blur-xl sm:gap-x-6 sm:px-8 shadow-[0_4px_20px_rgba(0,0,0,0.06)]">
          <button 
            type="button" 
            className="-m-2.5 p-2.5 text-zinc-600 dark:text-zinc-300 md:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <span className="sr-only">Open sidebar</span>
            <Menu className="h-6 w-6" aria-hidden="true" />
          </button>

          <div className="flex flex-1 items-center justify-between gap-x-4 lg:gap-x-6">
            {/* Left Header Area */}
            <div className="flex items-center gap-3">
              {/* Live Batch Radar Pill if active */}
              {hasActiveLiveClass && (
                <Link
                  to="/my-batches"
                  className="flex items-center gap-2 px-3 py-1 rounded-full bg-red-600/15 border border-red-500/30 text-red-500 hover:bg-red-600/25 transition-all text-xs font-bold shadow-[0_0_15px_rgba(239,68,68,0.2)] animate-pulse"
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                  </span>
                  <Radio className="h-3.5 w-3.5" />
                  <span>Live Lecture Now</span>
                </Link>
              )}

              {/* Goal selector - shows "Select Goal" until student picks */}
              <div ref={goalRef} className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setGoalOpen((o) => !o)}
                  className="flex items-center gap-2 rounded-full border border-zinc-200/80 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900/80 px-4 py-1.5 text-[13px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 transition-colors"
                >
                  {studentGoal ? (
                    <>
                      <span className="h-2 w-2 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]" />
                      {studentGoal}
                    </>
                  ) : (
                    <>
                      <Target className="h-3.5 w-3.5 text-zinc-400" />
                      <span className="text-zinc-400">Select Goal</span>
                    </>
                  )}
                  <ChevronDown className={cn("h-3.5 w-3.5 text-slate-400 transition-transform", goalOpen && "rotate-180")} />
                </button>

                {goalOpen && (
                  <div className="absolute left-0 top-full mt-2 z-50 w-52 rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <p className="px-3 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">Select Your Exam Goal</p>
                    {GOALS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => saveGoal(g)}
                        className={cn(
                          "flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors",
                          studentGoal === g ? "text-amber-600 font-bold" : "text-slate-700 dark:text-slate-300"
                        )}
                      >
                        {studentGoal === g && <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />}
                        {g}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Header Area */}
            <div className="flex items-center gap-x-3 lg:gap-x-4">
              <div className="relative hidden w-full max-w-[280px] lg:block">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search for batches..."
                  className="h-10 w-full rounded-full border border-slate-200 bg-slate-50/50 pl-10 pr-4 text-[13px] text-slate-700 placeholder:text-slate-400 focus:border-slate-300 focus:bg-white focus:outline-none focus:ring-4 focus:ring-slate-100 transition-all"
                />
              </div>

              {/* Dark Mode Toggle */}
              <button
                onClick={() => setDark((d) => !d)}
                aria-label="Toggle dark mode"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 shadow-sm transition-all hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* Student Avatar + Profile Menu Dropdown */}
              <div ref={profileRef} className="relative pl-3 lg:border-l lg:border-slate-200">
                <button
                  type="button"
                  onClick={() => setProfileOpen((o) => !o)}
                  aria-expanded={profileOpen}
                  className="flex items-center gap-2.5 hover:opacity-85 transition active:scale-95 focus:outline-none cursor-pointer"
                >
                  {/* Cartoon student avatar using DiceBear adventurer style */}
                  <div className="relative h-9 w-9 shrink-0 rounded-full overflow-hidden border-2 border-white shadow-md bg-gradient-to-br from-amber-300 to-orange-400">
                    <img
                      src={`https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(firstName)}&backgroundColor=ffd700,ffb300,ff8c00&backgroundType=gradientLinear&radius=50`}
                      alt={firstName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="hidden sm:flex flex-col text-left leading-tight">
                    <span className="text-[11px] text-slate-400 font-medium">Hi,</span>
                    <span className="text-[13px] font-bold text-slate-800 dark:text-slate-200 truncate max-w-[80px]">
                      {firstName}
                    </span>
                  </div>
                  <ChevronDown className={cn("hidden sm:block h-3.5 w-3.5 text-slate-400 transition-transform", profileOpen && "rotate-180")} />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 top-full mt-2 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-in fade-in-50 zoom-in-95 duration-150">
                    {/* User Info Header */}
                    <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {studentName}
                        </p>
                        {isAdmin ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-extrabold text-purple-700 dark:bg-purple-900/60 dark:text-purple-300 border border-purple-200/80">
                            <Shield className="h-3 w-3 text-purple-600" /> Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            Student
                          </span>
                        )}
                      </div>
                      {userEmail && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {userEmail}
                        </p>
                      )}
                    </div>

                    <div className="py-1.5 space-y-1">
                      {/* ONLY SHOWN IF THE LOGGED IN USER IS AN ADMIN */}
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold bg-purple-50 hover:bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:hover:bg-purple-900/60 dark:text-purple-200 border border-purple-200/80 transition-colors shadow-2xs"
                        >
                          <Shield className="h-4 w-4 text-purple-600 shrink-0" />
                          <span>Admin Dashboard</span>
                        </Link>
                      )}

                      <Link
                        to="/profile"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
                      >
                        <User className="h-4 w-4 text-slate-400 shrink-0" />
                        <span>My Profile</span>
                      </Link>

                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors text-left"
                      >
                        <LogOut className="h-4 w-4 text-rose-500 shrink-0" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="flex-1 pb-20 md:pb-0">
          {children}
        </main>

        {/* FIXED MOBILE BOTTOM NAVIGATION BAR */}
        <nav
          aria-label="Mobile Navigation"
          className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-lg md:hidden"
        >
          <MobileTab to="/dashboard" icon={BookOpen} label="Dashboard" active={pathname === "/dashboard"} />
          <MobileTab
            to="/my-batches"
            icon={Layers}
            label="My Batches"
            active={pathname.startsWith("/my-batches") || pathname.startsWith("/my-batch")}
          />
          <MobileTab
            to="/mock-tests"
            icon={FileText}
            label="Tests"
            active={pathname.startsWith("/mock-tests")}
          />
          <MobileTab
            to="/dashboard"
            icon={BarChart3}
            label="Analytics"
            active={pathname.startsWith("/cbt")}
          />
          <MobileTab
            to="/profile"
            icon={User}
            label="Profile"
            active={pathname.startsWith("/profile")}
          />
        </nav>
      </div>
    </div>
  );
}

function MobileTab({
  to,
  icon: Icon,
  label,
  active,
}: {
  to: string;
  icon: any;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-semibold transition-colors",
        active ? "text-indigo-600" : "text-slate-500 hover:text-slate-900",
      )}
    >
      <Icon className={cn("h-5 w-5", active && "text-indigo-600")} strokeWidth={active ? 2.4 : 2} />
      <span>{label}</span>
    </Link>
  );
}

function NavItem({ to, icon: Icon, label, active, onClick, badge }: { to: string, icon: any, label: string, active: boolean, onClick: () => void, badge?: ReactNode }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className={cn(
        "group flex items-center gap-3.5 rounded-xl px-3 py-3 text-[14px] font-semibold transition-all duration-200",
        active
          ? "bg-[#F3F0FF] text-[#5B21B6]"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      )}
    >
      <Icon className={cn("h-[20px] w-[20px] shrink-0 transition-colors", active ? "text-[#7C3AED]" : "text-slate-400 group-hover:text-slate-600")} strokeWidth={active ? 2.5 : 2} />
      <span>{label}</span>
      {badge ? (
        <div className="ml-auto flex items-center">{badge}</div>
      ) : active ? (
        <div className="ml-auto flex items-center">
           <div className="w-1.5 h-1.5 rounded-full bg-[#7C3AED]" />
        </div>
      ) : null}
    </Link>
  );
}

