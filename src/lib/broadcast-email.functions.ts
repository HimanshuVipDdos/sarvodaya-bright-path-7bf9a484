import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const broadcastSchema = z.object({
  audience: z.enum(["all", "batch", "student"]),
  batchId: z.string().uuid().optional(),
  studentIds: z.array(z.string().uuid()).optional(),
  subject: z.string().trim().min(3, "Subject is required").max(160),
  message: z.string().trim().min(5, "Message body is required").max(10000),
});

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getNoReplyFromEmail(platformFrom: string) {
  if (process.env.RESEND_NOREPLY_EMAIL) {
    return process.env.RESEND_NOREPLY_EMAIL;
  }
  const match = platformFrom.match(/@([a-zA-Z0-9.-]+)/);
  const domain = match?.[1] || "sarvodayadhyeta.online";
  return `Sarvodaya Adhyeta <noreply@${domain}>`;
}

export const getBatchStudentsForMail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ batchId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { requireAdminRole } = await import("@/lib/server-security.server");
    const { supabaseAdmin } = await requireAdminRole(context);
    const { data: enrollments, error: enrErr } = await (supabaseAdmin.from("enrollments") as any)
      .select("user_id")
      .eq("batch_id", data.batchId)
      .eq("status", "active");
    if (enrErr) throw new Error(enrErr.message);

    const userIds = Array.from(new Set((enrollments ?? []).map((e: any) => e.user_id).filter(Boolean)));
    if (userIds.length === 0) return [];

    const { data: profiles, error: profErr } = await (supabaseAdmin.from("profiles") as any)
      .select("id, full_name, email, phone")
      .in("id", userIds)
      .order("full_name", { ascending: true });
    if (profErr) throw new Error(profErr.message);

    return (profiles ?? []).filter(
      (p: any) => p.email && String(p.email).includes("@") && String(p.email).includes("."),
    ) as Array<{ id: string; full_name: string | null; email: string; phone: string | null }>;
  });

export const sendBroadcastEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => broadcastSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { requireAdminRole, checkRateLimit } = await import("@/lib/server-security.server");
    const { supabaseAdmin } = await requireAdminRole(context);
    checkRateLimit(`broadcast-email:${context.userId}`, 10, 60_000);

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      throw new Error(
        "RESEND_API_KEY is not configured in server environment variables. Add RESEND_API_KEY in Vercel/server settings.",
      );
    }

    const platformFromEmail =
      process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";
    const isNoReply = data.audience === "student";
    const fromEmail = isNoReply ? getNoReplyFromEmail(platformFromEmail) : platformFromEmail;

    let targetEmails: string[] = [];

    if (data.audience === "student") {
      if (!data.batchId) throw new Error("Please select a batch.");
      const selectedIds = Array.from(new Set((data.studentIds ?? []).filter(Boolean)));
      if (selectedIds.length === 0) throw new Error("Please select at least one student.");

      const { data: enrollments, error: enrErr } = await (supabaseAdmin.from("enrollments") as any)
        .select("user_id")
        .eq("batch_id", data.batchId)
        .eq("status", "active")
        .in("user_id", selectedIds);
      if (enrErr) throw new Error(enrErr.message);

      const enrolledIds = Array.from(new Set((enrollments ?? []).map((e: any) => e.user_id).filter(Boolean)));
      if (enrolledIds.length > 0) {
        const { data: profiles } = await (supabaseAdmin.from("profiles") as any)
          .select("email")
          .in("id", enrolledIds);
        targetEmails = (profiles ?? []).map((p: any) => p.email).filter(Boolean);
      }
    } else if (data.audience === "batch") {
      if (!data.batchId) throw new Error("Please select a batch.");
      const { data: enrollments, error: enrErr } = await (supabaseAdmin.from("enrollments") as any)
        .select("user_id")
        .eq("batch_id", data.batchId)
        .eq("status", "active");
      if (enrErr) throw new Error(enrErr.message);

      const userIds = Array.from(new Set((enrollments ?? []).map((e: any) => e.user_id).filter(Boolean)));
      if (userIds.length > 0) {
        const { data: profiles } = await (supabaseAdmin.from("profiles") as any)
          .select("email")
          .in("id", userIds);
        targetEmails = (profiles ?? []).map((p: any) => p.email).filter(Boolean);
      }
    } else {
      const { data: profiles, error: profErr } = await (supabaseAdmin.from("profiles") as any)
        .select("email");
      if (profErr) throw new Error(profErr.message);
      targetEmails = (profiles ?? []).map((p: any) => p.email).filter(Boolean);
    }

    const uniqueEmails = Array.from(
      new Set(
        targetEmails
          .map((e) => String(e).trim().toLowerCase())
          .filter((e) => e.includes("@") && e.includes(".")),
      ),
    );

    if (uniqueEmails.length === 0) {
      throw new Error("No valid student email addresses found for the selected audience.");
    }

    const escapedHtml = escapeHtml(data.message).replace(/\n/g, "<br/>");
    const safeSubject = escapeHtml(data.subject);

    const htmlBody = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;margin-bottom:8px;">
          Sarvodaya Adhyeta
        </div>
        <h2 style="margin:0 0 16px 0;font-size:20px;color:#0f172a;">${safeSubject}</h2>
        <div style="font-size:15px;line-height:1.6;color:#334155;">${escapedHtml}</div>
        <div style="margin:24px 0 8px 0;">
          <a href="https://sarvodayadhyeta.online" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:700;border-radius:10px;font-size:14px;">
            Open Sarvodaya Adhyeta &rarr;
          </a>
        </div>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px 0;" />
        ${
          isNoReply
            ? `<div style="font-size:11px;color:#64748b;margin-bottom:6px;">This is an automated no-reply notification. Please do not reply directly to this email.</div>`
            : ""
        }
        <div style="font-size:12px;color:#64748b;">
          Sarvodaya Adhyeta · Kasganj, Uttar Pradesh · <a href="https://sarvodayadhyeta.online" target="_blank" rel="noopener noreferrer" style="color:#4f46e5;text-decoration:none;">sarvodayadhyeta.online</a>
        </div>
      </div>
    `;

    // Resend Batch API supports up to 100 emails per request
    let sent = 0;
    let failed = 0;
    const CHUNK = 100;

    for (let i = 0; i < uniqueEmails.length; i += CHUNK) {
      const slice = uniqueEmails.slice(i, i + CHUNK);
      const safeHeaderSubject = data.subject.replace(/[\r\n]+/g, " ").trim();
      const batchPayload = slice.map((to) => ({
        from: fromEmail,
        reply_to: "info.vertexsupport@gmail.com",
        to: [to],
        subject: safeHeaderSubject,
        html: htmlBody,
      }));

      const resp = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(batchPayload),
      });

      if (resp.ok) {
        sent += slice.length;
      } else {
        failed += slice.length;
        const errText = await resp.text().catch(() => "");
        if (i === 0 && sent === 0) {
          throw new Error(`Resend API error (${resp.status}): ${errText || "Check RESEND_API_KEY & verified domain."}`);
        }
      }
    }

    return {
      ok: true,
      totalRecipients: uniqueEmails.length,
      sent,
      failed,
      fromEmail,
    };
  });

export const sendGuaranteedPasswordResetEmail = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        email: z.string().email("Enter a valid email address"),
        redirectTo: z.string().url().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { sanitizeRedirectUrl, checkRateLimit, escapeHtml } = await import(
      "@/lib/server-security.server"
    );
    const email = data.email.trim().toLowerCase();

    // Prevent email bombing / Resend quota drain (max 3 requests per email per 15 min)
    checkRateLimit(`pwd-reset:${email}`, 3, 15 * 60_000);
    checkRateLimit(`pwd-reset-global`, 500, 60_000);

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      throw new Error("RESEND_API_KEY is not configured on the server.");
    }
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";

    const safeRedirectTo = sanitizeRedirectUrl(
      data.redirectTo,
      "https://www.sarvodayadhyeta.online/reset-password",
    );

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: {
        redirectTo: safeRedirectTo,
      },
    });
    // Avoid email enumeration: if the email does not exist, still return ok silently
    if (linkErr) {
      const msg = (linkErr.message || "").toLowerCase();
      if (msg.includes("not found") || msg.includes("no user") || msg.includes("invalid")) {
        return { ok: true };
      }
      throw new Error("Could not process password reset request.");
    }

    const actionLink = linkData?.properties?.action_link;
    if (!actionLink) {
      return { ok: true };
    }

    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;margin-bottom:8px;">
          Sarvodaya Adhyeta
        </div>
        <h2 style="margin:0 0 12px 0;font-size:20px;color:#0f172a;">Reset Your Password</h2>
        <p style="font-size:14px;line-height:1.6;color:#334155;">
          Click the button below to set a new password for your Sarvodaya Adhyeta account:
        </p>
        <div style="margin:24px 0;">
          <a href="${escapeHtml(actionLink)}" style="display:inline-block;background:#4f46e5;color:#ffffff;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;text-decoration:none;">
            Reset Password
          </a>
        </div>
        <p style="font-size:12px;color:#64748b;">
          If you did not request this, you can safely ignore this email.
        </p>
      </div>
    `;

    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        reply_to: "info.vertexsupport@gmail.com",
        to: [email],
        subject: "Reset Your Password — Sarvodaya Adhyeta",
        html,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`Resend failed (${resp.status}): ${errText || "Check domain/API key"}`);
    }

    return { ok: true };
  });
