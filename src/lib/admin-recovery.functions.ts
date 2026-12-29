import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DEFAULT_RESET_REDIRECT } from "@/lib/url-safety";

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
    const { requireAdminRole, checkRateLimit } = await import("@/lib/server-security.server");
    const { supabaseAdmin } = await requireAdminRole(context);
    checkRateLimit(`admin-reset:${context.userId}`, 15, 60_000);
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
    const { requireAdminRole, isTargetAdminOrOwner, checkRateLimit } = await import(
      "@/lib/server-security.server"
    );
    const { supabaseAdmin, isOwner: isOwnerCaller } = await requireAdminRole(context);
    checkRateLimit(`admin-logout:${context.userId}`, 20, 60_000);

    // Protect owner and fellow admin accounts from non-owner force logout
    const target = await isTargetAdminOrOwner(supabaseAdmin, data.userId);
    if ((target.isOwner || target.isAdmin) && data.userId !== context.userId && !isOwnerCaller) {
      throw new Error("Forbidden: Cannot revoke owner or fellow admin sessions.");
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
    const {
      requireAdminRole,
      isOwnerEmail,
      isTargetAdminOrOwner,
      authUserHasEmail,
      checkRateLimit,
    } = await import("@/lib/server-security.server");
    const { supabaseAdmin, isOwner: isOwnerCaller } = await requireAdminRole(context);
    checkRateLimit(`admin-recover-email:${context.userId}`, 10, 60_000);
    const newEmail = data.newEmail.toLowerCase();

    // Prevent non-owners from assigning an owner email address to any account
    if (isOwnerEmail(newEmail) && !isOwnerCaller) {
      throw new Error("Forbidden: Cannot assign a primary owner email address.");
    }

    // Protect primary founder/owner and fellow admin accounts from email reassignment by non-owners
    const target = await isTargetAdminOrOwner(supabaseAdmin, data.userId);
    if ((target.isOwner || target.isAdmin) && !isOwnerCaller) {
      throw new Error("Forbidden: Owner or admin email cannot be changed by another admin.");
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

    if (await authUserHasEmail(supabaseAdmin, newEmail, data.userId)) {
      throw new Error("This email is already linked to another auth account. Please use a unique email.");
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      email: newEmail,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);

    // PostgrestBuilder has no .catch() method at runtime — use try/catch.
    try {
      await (supabaseAdmin.from("profiles") as any)
        .update({ email: newEmail })
        .eq("id", data.userId);
    } catch {
      // ignore if optional profile sync fails
    }

    await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: "1s" }).catch(() => {});
    return {
      ok: true,
      message: `Email recovered to ${newEmail} and all previous sessions revoked.`,
    };
  });
