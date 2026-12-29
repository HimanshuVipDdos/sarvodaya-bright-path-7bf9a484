import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

function createPublicFetch(supabaseKey: string): typeof fetch {
  const isOpaqueKey =
    supabaseKey.startsWith("sb_publishable_") || supabaseKey.startsWith("sb_secret_");
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
    );
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    if (isOpaqueKey && headers.get("Authorization") === `Bearer ${supabaseKey}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

function getPublicSupabaseClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Supabase public environment configuration is missing.");
  }

  return createClient(url, key, {
    global: { fetch: createPublicFetch(key) },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${"*".repeat(Math.max(2, local.length - prefix.length))}@${domain}`;
}

async function resolveEmailFromIdentifier(identifier: string): Promise<string> {
  const trimmed = identifier.trim();
  if (trimmed.includes("@")) {
    return trimmed.toLowerCase();
  }

  const digits = trimmed.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : "";
  if (!last10) {
    throw new Error("Please enter a valid email address or 10-digit mobile number.");
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  // 1. Check profiles.phone first (fast query)
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, phone")
    .not("phone", "is", null);

  const matchedProfile = (profiles ?? []).find((p: any) =>
    (p.phone ?? "").replace(/\D/g, "").endsWith(last10),
  );

  if (matchedProfile?.id) {
    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(matchedProfile.id);
    const email = userRes?.user?.email;
    if (email) return email.toLowerCase();
  }

  // 2. Fallback: scan auth.users phone and user_metadata.phone
  let page = 1;
  while (page <= 25) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) break;
    const users = data?.users ?? [];
    const hit = users.find((u: any) => {
      const p1 = (u.phone ?? "").replace(/\D/g, "");
      const p2 = (u.user_metadata?.phone ?? "").replace(/\D/g, "");
      return (p1 && p1.endsWith(last10)) || (p2 && p2.endsWith(last10));
    });
    if (hit?.email) return hit.email.toLowerCase();
    if (users.length < 200) break;
    page++;
  }

  throw new Error(
    "No account is linked to this mobile number. Please check the number or enter your registered email.",
  );
}

const sendSchema = z.object({
  identifier: z.string().trim().min(3),
  redirectTo: z.string().trim().url().optional(),
  sendOtpOnly: z.boolean().optional(),
});

export const sendPasswordRecovery = createServerFn({ method: "POST" })
  .validator((input: unknown) => sendSchema.parse(input))
  .handler(async ({ data }) => {
    const { sanitizeRedirectUrl, checkRateLimit } = await import("@/lib/server-security.server");
    const identifierKey = data.identifier.trim().toLowerCase().replace(/[^a-z0-9@._+-]/g, "");
    checkRateLimit(`recovery-send-raw:${identifierKey}`, 5, 15 * 60_000);
    checkRateLimit(`recovery-send-global`, 500, 60_000);

    const email = await resolveEmailFromIdentifier(data.identifier);
    // Rate-limit on canonical resolved email so phone formatting/email switching cannot bypass limits
    checkRateLimit(`recovery-send:${email}`, 3, 15 * 60_000);
    const publicClient = getPublicSupabaseClient();

    if (data.sendOtpOnly) {
      const { error } = await publicClient.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (error) throw new Error(error.message);
    } else {
      const safeRedirectTo = sanitizeRedirectUrl(data.redirectTo);
      const { error } = await publicClient.auth.resetPasswordForEmail(email, {
        redirectTo: safeRedirectTo,
      });
      if (error) throw new Error(error.message);
    }

    return { ok: true, maskedEmail: maskEmail(email) };
  });

const verifySchema = z.object({
  identifier: z.string().trim().min(3),
  token: z.string().trim().min(6),
});

export const verifyPasswordRecoveryOtp = createServerFn({ method: "POST" })
  .validator((input: unknown) => verifySchema.parse(input))
  .handler(async ({ data }) => {
    const { checkRateLimit } = await import("@/lib/server-security.server");
    const identifierKey = data.identifier.trim().toLowerCase().replace(/[^a-z0-9@._+-]/g, "");
    checkRateLimit(`recovery-verify-raw:${identifierKey}`, 10, 10 * 60_000);
    checkRateLimit(`recovery-verify-global`, 120, 60_000);

    const email = await resolveEmailFromIdentifier(data.identifier);
    // Key OTP brute-force limit on canonical resolved email so attackers cannot bypass by rotating phone formats
    checkRateLimit(`recovery-verify:${email}`, 6, 10 * 60_000);
    const publicClient = getPublicSupabaseClient();

    let res = await publicClient.auth.verifyOtp({
      email,
      token: data.token,
      type: "recovery",
    });

    if (res.error) {
      res = await publicClient.auth.verifyOtp({
        email,
        token: data.token,
        type: "email",
      });
    }

    if (res.error || !res.data?.session) {
      throw new Error(res.error?.message || "Invalid or expired OTP code.");
    }

    return {
      access_token: res.data.session.access_token,
      refresh_token: res.data.session.refresh_token,
    };
  });
