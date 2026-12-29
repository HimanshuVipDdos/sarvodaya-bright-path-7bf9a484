import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEFAULT_RESET_REDIRECT } from "@/lib/url-safety";

const KNOWN_OWNER_EMAILS = [
  "hr152830@gmail.com",
  "info@sarvodayaadhyeta.in",
];

function getOwnerEmails(): Set<string> {
  const envOwners = (process.env.OWNER_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...KNOWN_OWNER_EMAILS, ...envOwners]);
}

async function verifyAdminCaller(context: { userId: string; supabase: any }) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let isAuthorized = false;

  try {
    const { data: isAdminRpc } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdminRpc) isAuthorized = true;
  } catch {
    // ignore
  }

  if (!isAuthorized) {
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (roleRow) isAuthorized = true;
  }

  let callerEmail = "";
  try {
    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    callerEmail = (authUser.user?.email ?? "").toLowerCase().trim();
    if (callerEmail && getOwnerEmails().has(callerEmail)) {
      isAuthorized = true;
    }
  } catch {
    // ignore
  }

  if (!isAuthorized) {
    throw new Error("Unauthorized: Only administrators can perform account recovery actions.");
  }

  return {
    supabaseAdmin,
    callerEmail,
    isOwnerCaller: Boolean(callerEmail && getOwnerEmails().has(callerEmail)),
  };
}

const resetSchema = z
  .object({
    email: z.string().trim().email("Valid email required").max(254),
  })
  .strict();

const userIdSchema = z
  .object({
    userId: z.string().uuid("Valid userId UUID required"),
  })
  .strict();

const recoverEmailSchema = z
  .object({
    userId: z.string().uuid("Valid userId UUID required"),
    newEmail: z.string().trim().email("Valid new email required").max(254),
  })
  .strict();

export const adminSendPasswordReset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => resetSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await verifyAdminCaller(context);
    const email = data.email.toLowerCase();
    const { error } = await supabaseAdmin.auth.resetPasswordForEmail(email, {
      redirectTo: DEFAULT_RESET_REDIRECT,
    });
    if (error) throw new Error(error.message);
    return { ok: true, message: `Password reset link sent to ${email}` };
  });

export const adminForceLogoutAll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => userIdSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, isOwnerCaller } = await verifyAdminCaller(context);

    // Protect primary founder/owner accounts from non-owner force logout
    const { data: targetUser } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    const targetEmail = (targetUser?.user?.email ?? "").toLowerCase().trim();
    if (targetEmail && getOwnerEmails().has(targetEmail) && !isOwnerCaller) {
      throw new Error("Forbidden: Cannot revoke primary owner sessions.");
    }

    // supabase.auth.admin.signOut expects a JWT, not a UUID.
    // Applying a 1s ban briefly invalidates active sessions via GoTrue Admin API.
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: "1s",
    });
    if (error) throw new Error(error.message);
    return { ok: true, message: "All active sessions revoked immediately." };
  });

export const adminRecoverEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => recoverEmailSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin, isOwnerCaller } = await verifyAdminCaller(context);
    const newEmail = data.newEmail.toLowerCase();

    // Protect primary founder/owner accounts from email reassignment by non-owners
    const { data: targetUser } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    const targetEmail = (targetUser?.user?.email ?? "").toLowerCase().trim();
    if (targetEmail && getOwnerEmails().has(targetEmail) && !isOwnerCaller) {
      throw new Error("Forbidden: Primary owner email cannot be changed by another admin.");
    }

    const { data: existing } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email")
      .ilike("email", newEmail)
      .neq("id", data.userId)
      .maybeSingle();
    if (existing?.id) {
      throw new Error(
        `This email is already linked to another account (${existing.full_name || existing.email}). Please use a unique email.`,
      );
    }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      email: newEmail,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
    await (supabaseAdmin.from("profiles") as any)
      .update({ email: newEmail })
      .eq("id", data.userId)
      .catch(() => {});
    await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: "1s" }).catch(() => {});
    return {
      ok: true,
      message: `Email recovered to ${newEmail} and all previous sessions revoked.`,
    };
  });
