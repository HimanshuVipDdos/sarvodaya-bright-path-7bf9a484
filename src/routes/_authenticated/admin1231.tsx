import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

// Secret standalone Admin Portal entry route: /admin1231
export const Route = createFileRoute("/_authenticated/admin1231")({
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    let user = sessionData?.session?.user ?? null;
    if (!user) {
      const { data } = await supabase.auth.getUser();
      user = data?.user ?? null;
    }
    if (!user) throw redirect({ to: "/auth" });

    const { data: roles, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);

    if (error || !roles?.some((r) => r.role === "admin" || r.role === "teacher")) {
      await supabase.auth.signOut();
      throw redirect({ to: "/auth" });
    }

    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("sarvodaya_admin_gate", "1");
      } catch {
        // ignore storage errors
      }
    }

    throw redirect({ to: "/admin" });
  },
  component: () => null,
});
