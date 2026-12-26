import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

const PROFILE_VERIFIED_KEY = "sarvodaya_profile_verified_uid";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const isGuestAllowedPath =
      location.pathname === "/mock-tests" ||
      /^\/cbt\/[^/]+\/?$/.test(location.pathname);

    // Read local session first (0ms) instead of blocking every click with a network getUser() call
    const { data: sessionData } = await supabase.auth.getSession();
    let user = sessionData?.session?.user ?? null;
    if (!user) {
      const { data, error } = await supabase.auth.getUser();
      if (!error && data?.user) user = data.user;
    }

    if (!user) {
      if (isGuestAllowedPath) {
        return { user: null as any };
      }
      if (location.pathname.startsWith("/admin") && !location.pathname.startsWith("/admin1231")) {
        throw redirect({ to: "/" });
      }
      throw redirect({ to: "/auth" });
    }

    const hasPendingGuestTest =
      typeof window !== "undefined" &&
      Boolean(localStorage.getItem("pending_guest_test_submission"));
    const isViewingTestResult = /^\/cbt\/[^/]+\/result\/?$/.test(location.pathname);
    const alreadyVerified =
      typeof window !== "undefined" &&
      sessionStorage.getItem(PROFILE_VERIFIED_KEY) === user.id;

    if (location.pathname !== "/profile" && !hasPendingGuestTest && !isViewingTestResult && !alreadyVerified) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name,phone")
        .eq("id", user.id)
        .maybeSingle();

      const hasName = !!profile?.full_name?.trim();
      const hasPhone = !!profile?.phone?.trim();

      if (!hasName || !hasPhone) {
        throw redirect({ to: "/profile", search: { setup: true } });
      }
      if (typeof window !== "undefined") {
        sessionStorage.setItem(PROFILE_VERIFIED_KEY, user.id);
      }
    }

    return { user };
  },
  component: () => <Outlet />,
});
