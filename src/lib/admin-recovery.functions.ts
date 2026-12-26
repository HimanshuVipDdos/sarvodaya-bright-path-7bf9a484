import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

function getServiceClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY on server");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export const adminSendPasswordReset = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().email() }))
  .handler(async ({ data }) => {
    const supabase = getServiceClient();
    const { error } = await supabase.auth.resetPasswordForEmail(data.email);
    if (error) throw new Error(error.message);
    return { ok: true, message: `Password reset link sent to ${data.email}` };
  });

export const adminForceLogoutAll = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const supabase = getServiceClient();
    const { error } = await supabase.auth.admin.signOut(data.userId, "global");
    if (error) throw new Error(error.message);
    return { ok: true, message: "All active sessions signed out immediately." };
  });

export const adminRecoverEmail = createServerFn({ method: "POST" })
  .validator(
    z.object({
      userId: z.string().uuid(),
      newEmail: z.string().email(),
    })
  )
  .handler(async ({ data }) => {
    const supabase = getServiceClient();
    const { error } = await supabase.auth.admin.updateUserById(data.userId, {
      email: data.newEmail,
      email_confirm: true,
    });
    if (error) throw new Error(error.message);
    await supabase.auth.admin.signOut(data.userId, "global").catch(() => {});
    return {
      ok: true,
      message: `Email recovered to ${data.newEmail} and all previous sessions revoked.`,
    };
  });
