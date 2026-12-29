import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

// Admin Portal entry route: /admin1231 (strictly server-verified role check)
export const Route = createFileRoute("/_authenticated/admin1231")({
  beforeLoad: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    let user = sessionData?.session?.user ?? null;
    if (!user) {
      const { data } = await supabase.auth.getUser();
      user = data?.user ?? null;
    }
    if (!user) throw redirect({ to: "/auth" });

    try {
      const { getMyAdminStatus } = await import("@/lib/admin-team.functions");
      const status = await getMyAdminStatus();
      if (!status?.isAdmin && !status?.isTeacher) {
        await supabase.auth.signOut();
        throw redirect({ to: "/auth" });
      }
    } catch (err) {
      if (err && typeof err === "object" && "options" in err) throw err;
      await supabase.auth.signOut();
      throw redirect({ to: "/auth" });
    }

    throw redirect({ to: "/admin" });
  },
  component: () => null,
});
