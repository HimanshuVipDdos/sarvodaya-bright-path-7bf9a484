import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Layers, FileText, Sparkles, User } from "lucide-react";
import { cn } from "@/lib/utils";

export function MobileBottomNav() {
  const { pathname, searchStr } = useRouterState({
    select: (s) => ({
      pathname: s.location.pathname,
      searchStr: s.location.searchStr || "",
    }),
  });

  if (pathname.startsWith("/cbt/")) return null;

  const isPractice = pathname.startsWith("/mock-tests") && searchStr.includes("mode=practice");
  const isTests = pathname.startsWith("/mock-tests") && !isPractice;

  const items = [
    { to: "/", label: "Home", icon: Home, active: pathname === "/" },
    { to: "/batches", label: "Batches", icon: Layers, active: pathname.startsWith("/batches") || pathname.startsWith("/my-batch") },
    { to: "/mock-tests", label: "Tests", icon: FileText, active: isTests },
    { to: "/mock-tests?mode=practice", label: "Practice", icon: Sparkles, active: isPractice },
    { to: "/dashboard", label: "Portal", icon: User, active: pathname.startsWith("/dashboard") || pathname.startsWith("/profile") || pathname.startsWith("/auth") },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-[90] bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
      <div className="grid grid-cols-5 h-16 px-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              to={item.to as any}
              className={cn(
                "flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors",
                item.active ? "text-[#5A4BDA]" : "text-slate-500 hover:text-slate-800"
              )}
            >
              <div
                className={cn(
                  "flex items-center justify-center w-9 h-7 rounded-full transition-colors",
                  item.active && "bg-[#5A4BDA]/10"
                )}
              >
                <Icon className={cn("h-4 w-4", item.active && "stroke-[2.5]")} />
              </div>
              <span className="leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
