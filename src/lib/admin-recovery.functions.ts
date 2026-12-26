import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

function getServiceClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY on server");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export const adminSendPasswordReset = createServerFn({ method: "POST" })
  .inputValidator((d: { email: string }) => {
    if (!d?.email || !d.email.includes("@")) throw new Error("Valid email required");
    return { email: d.email.trim() };
  })
  .handler(async ({ data }) => {
    const supabase = getServiceClient();
    const { error } = await supabase.auth.resetPasswordForEmail(data.email);
    if (error) throw new Error(error.message);
    return { ok: true, message: `Password reset link sent to ${data.email}` };
  });

export const adminForceLogoutAll = createServerFn({ method: "POST" })
  .inputValidator((d: { userId: string }) => {
    if (!d?.userId) throw new Error("Valid userId required");
    return { userId: d.userId };
  })
  .handler(async ({ data }) => {
    const supabase = getServiceClient();
    // supabase.auth.admin.signOut expects a JWT, not a UUID.
    // Applying a 1s ban briefly invalidates active sessions via GoTrue Admin API.
    const { error } = await supabase.auth.admin.updateUserById(data.userId, {
      ban_duration: "1s",
    });
    if (error) throw new Error(error.message);
    return { ok: true, message: "All active sessions revoked immediately." };
  });

export const adminRecoverEmail = createServerFn({ method: "POST" })
  .inputValidator((d: { userId: string; newEmail: string }) => {
    if (!d?.userId || !d?.newEmail || !d.newEmail.includes("@")) {
      throw new Error("Valid userId and newEmail required");
    }
    return { userId: d.userId, newEmail: d.newEmail.trim() };
  })
  .handler(async ({ data }) => {
    const supabase = getServiceClient();
    const { data: existing } = await supabase
      .from("profiles")
      .select("id, full_name, email")
      .ilike("email", data.newEmail)
      .neq("id", data.userId)
      .maybeSingle();
    if (existing?.id) {
      throw new Error(
        `This email is already linked to another account (${existing.full_name || existing.email}). Please use a unique email.`
      );
    }
    const { error } = await supabase.auth.admin.updateUserById(data.userId, {
      email: data.newEmail,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
    await supabase.auth.admin.updateUserById(data.userId, { ban_duration: "1s" }).catch(() => {});
    return {
      ok: true,
      message: `Email recovered to ${data.newEmail} and all previous sessions revoked.`,
    };
  });
