import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const broadcastSchema = z.object({
  audience: z.enum(["all", "batch"]),
  batchId: z.string().uuid().optional(),
  subject: z.string().trim().min(3, "Subject is required").max(160),
  message: z.string().trim().min(5, "Message body is required").max(10000),
});

export const sendBroadcastEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => broadcastSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      throw new Error(
        "RESEND_API_KEY is not configured in server environment variables. Add RESEND_API_KEY in Vercel/server settings.",
      );
    }

    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    let targetEmails: string[] = [];

    if (data.audience === "batch") {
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

    const escapedHtml = data.message
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br/>");

    const htmlBody = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4f46e5;margin-bottom:8px;">
          Sarvodaya Adhyeta
        </div>
        <h2 style="margin:0 0 16px 0;font-size:20px;color:#0f172a;">${data.subject}</h2>
        <div style="font-size:15px;line-height:1.6;color:#334155;">${escapedHtml}</div>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px 0;" />
        <div style="font-size:12px;color:#64748b;">
          Sarvodaya Adhyeta · Kasganj, Uttar Pradesh · sarvodayadhyeta.online
        </div>
      </div>
    `;

    // Resend Batch API supports up to 100 emails per request
    let sent = 0;
    let failed = 0;
    const CHUNK = 100;

    for (let i = 0; i < uniqueEmails.length; i += CHUNK) {
      const slice = uniqueEmails.slice(i, i + CHUNK);
      const batchPayload = slice.map((to) => ({
        from: fromEmail,
        to: [to],
        subject: data.subject,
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
    };
  });
