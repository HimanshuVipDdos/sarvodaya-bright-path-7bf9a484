import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Supabase environment configuration is missing.");
  }
  return createClient(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

const MAIN_ADMIN_EMAIL = "info.vertexsupport@gmail.com";

function generateTicketCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SA-CMP-${suffix}`;
}

export const createSupportTicket = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      userId: string;
      userEmail: string;
      userName?: string;
      category: string;
      subject: string;
      description: string;
    }) => d,
  )
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const ticket_code = generateTicketCode();
    const { data: inserted, error } = await (admin.from("support_tickets" as any) as any)
      .insert({
        ticket_code,
        user_id: data.userId,
        user_email: data.userEmail,
        user_name: data.userName || null,
        category: data.category || "General",
        subject: data.subject.trim(),
        description: data.description.trim(),
        status: "open",
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    // Optional email trigger to Main Admin (hr152830@gmail.com) if RESEND_API_KEY is configured
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      void fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Sarvodaya Support <onboarding@resend.dev>",
          reply_to: data.userEmail || "info.vertexsupport@gmail.com",
          to: [MAIN_ADMIN_EMAIL],
          subject: `[New Complaint ${ticket_code}] ${data.subject.trim()}`,
          html: `<p><strong>Ticket ID:</strong> ${ticket_code}</p>
                 <p><strong>Student:</strong> ${data.userName || "Student"} (${data.userEmail})</p>
                 <p><strong>Category:</strong> ${data.category}</p>
                 <p><strong>Description:</strong><br/>${data.description.trim()}</p>`,
        }),
      }).catch(() => {});
    }

    return inserted;
  });

export const getMySupportTickets = createServerFn({ method: "POST" })
  .inputValidator((d: { userId: string }) => d)
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const { data: rows, error } = await (admin.from("support_tickets" as any) as any)
      .select("*")
      .eq("user_id", data.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listAllSupportTickets = createServerFn({ method: "GET" }).handler(async () => {
  const admin = getSupabaseAdmin();
  const { data: rows, error } = await (admin.from("support_tickets" as any) as any)
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return rows ?? [];
});

export const updateSupportTicketStatus = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { id: string; status: "open" | "in_review" | "resolved" | "not_resolved" | "closed"; admin_reply?: string }) => d,
  )
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const { data: updated, error } = await (admin.from("support_tickets" as any) as any)
      .update({
        status: data.status,
        admin_reply: data.admin_reply ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    // Automatically send a warm 40-50 word email to the student on status update
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey && updated?.user_email) {
      const fromEmail =
        process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";
      const studentName = updated.user_name || "Aspirant";
      const issueLabel = updated.subject || updated.category || "your support request";
      const customReply = data.admin_reply?.trim();

      const defaultResolvedMsg = `Dear ${studentName}, warm greetings from Sarvodaya Adhyeta! We are happy to inform you that your ticket (${updated.ticket_id}) regarding "${issueLabel}" has been resolved. Please refresh your dashboard to continue learning smoothly. Wishing you great success in your upcoming exams!`;
      const defaultPendingMsg = `Dear ${studentName}, greetings from Sarvodaya Adhyeta! Your ticket (${updated.ticket_id}) regarding "${issueLabel}" could not be resolved yet as we need a bit more detail. Please reply to this email or contact info.vertexsupport@gmail.com so our team can assist you right away.`;

      const messageBody =
        customReply || (data.status === "resolved" ? defaultResolvedMsg : defaultPendingMsg);

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          reply_to: "info.vertexsupport@gmail.com",
          to: [updated.user_email],
          subject:
            data.status === "resolved"
              ? `Ticket Resolved (${updated.ticket_id}) — Sarvodaya Adhyeta`
              : `Update on Your Ticket (${updated.ticket_id}) — Sarvodaya Adhyeta`,
          html: `<div style="font-family:sans-serif;max-width:520px;line-height:1.6;color:#1e293b;">
                   <p>${messageBody}</p>
                   <p style="margin-top:16px;font-size:12px;color:#64748b;">Team Sarvodaya Adhyeta · info.vertexsupport@gmail.com</p>
                 </div>`,
        }),
      }).catch(() => {});
    }

    return updated;
  });

export const reopenSupportTicket = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const { data: existing } = await (admin.from("support_tickets" as any) as any)
      .select("description")
      .eq("id", data.id)
      .single();
    const prevDesc = existing?.description || "";
    const nextDesc = prevDesc.includes("[REOPENED BY STUDENT]")
      ? prevDesc
      : `${prevDesc}\n[REOPENED BY STUDENT]`.trim();

    const { data: updated, error } = await (admin.from("support_tickets" as any) as any)
      .update({
        status: "open",
        description: nextDesc,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return updated;
  });

export const validatePromoCode = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; originalAmount: number; batchId?: string }) => d)
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const normalized = data.code.trim().toUpperCase();
    if (!normalized) throw new Error("Please enter a promo code.");

    const { data: promo, error } = await (admin.from("promo_codes" as any) as any)
      .select("*")
      .eq("code", normalized)
      .eq("is_active", true)
      .maybeSingle();

    if (error || !promo) {
      throw new Error("Invalid or inactive promo code.");
    }
    if (promo.expires_at && new Date(promo.expires_at).getTime() < Date.now()) {
      throw new Error("This promo code has expired.");
    }
    if (promo.max_uses && promo.used_count >= promo.max_uses) {
      throw new Error("This promo code has reached its usage limit.");
    }
    if (
      Array.isArray(promo.batch_ids) &&
      promo.batch_ids.length > 0 &&
      data.batchId &&
      !promo.batch_ids.includes(data.batchId)
    ) {
      throw new Error("This promo code is not valid for this batch.");
    }

    const base = Math.max(0, Number(data.originalAmount) || 0);
    const discountAmount =
      promo.discount_type === "percent"
        ? Math.min(base, Math.round((base * promo.discount_value) / 100))
        : Math.min(base, promo.discount_value);
    const finalAmount = Math.max(1, base - discountAmount);

    return {
      valid: true,
      code: promo.code as string,
      discount_type: promo.discount_type as "percent" | "flat",
      discount_value: promo.discount_value as number,
      discountAmount,
      finalAmount,
    };
  });

export const listPromoCodes = createServerFn({ method: "GET" }).handler(async () => {
  const admin = getSupabaseAdmin();
  const { data: rows, error } = await (admin.from("promo_codes" as any) as any)
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return rows ?? [];
});

export const createPromoCode = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      code: string;
      discount_type: "percent" | "flat";
      discount_value: number;
      max_uses?: number | null;
      batch_ids?: string[] | null;
      created_by?: string;
      created_by_email?: string;
    }) => d,
  )
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const code = data.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!code) throw new Error("Promo code is required.");

    const { data: inserted, error } = await (admin.from("promo_codes" as any) as any)
      .insert({
        code,
        discount_type: data.discount_type,
        discount_value: Math.max(1, Math.round(data.discount_value)),
        max_uses: data.max_uses && data.max_uses > 0 ? data.max_uses : null,
        batch_ids: data.batch_ids && data.batch_ids.length > 0 ? data.batch_ids : null,
        created_by: data.created_by || null,
        created_by_email: data.created_by_email || null,
        is_active: true,
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return inserted;
  });

export const togglePromoCode = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; is_active: boolean }) => d)
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const { data: updated, error } = await (admin.from("promo_codes" as any) as any)
      .update({ is_active: data.is_active })
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return updated;
  });

export const sendAdminSupportEmail = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { toEmail: string; studentName?: string; subject: string; message: string; ticketId?: string }) => d,
  )
  .handler(async ({ data }) => {
    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      throw new Error("RESEND_API_KEY is not configured on the server.");
    }
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";

    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        reply_to: "info.vertexsupport@gmail.com",
        to: [data.toEmail],
        subject: data.subject,
        html: `<div style="font-family:sans-serif;max-width:540px;line-height:1.65;color:#1e293b;">
                 <p>Dear ${data.studentName || "Aspirant"},</p>
                 <p>${data.message.replace(/\n/g, "<br/>")}</p>
                 <p style="margin-top:16px;font-size:12px;color:#64748b;">Team Sarvodaya Adhyeta · info.vertexsupport@gmail.com</p>
               </div>`,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`Failed to send email (${resp.status}): ${errText || "Check Resend configuration."}`);
    }

    if (data.ticketId) {
      const admin = getSupabaseAdmin();
      await (admin.from("support_tickets" as any) as any)
        .update({
          admin_reply: data.message,
          updated_at: new Date().toISOString(),
        })
        .eq("id", data.ticketId);
    }

    return { ok: true };
  });

export const adminUpdateStudentEmail = createServerFn({ method: "POST" })
  .inputValidator((d: { oldEmail: string; newEmail: string }) => d)
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const oldEmail = data.oldEmail.trim().toLowerCase();
    const newEmail = data.newEmail.trim().toLowerCase();
    if (!oldEmail || !newEmail || !newEmail.includes("@")) {
      throw new Error("Please enter valid old and new email addresses.");
    }

    const { data: prof, error: pErr } = await (admin.from("profiles") as any)
      .select("id, email")
      .ilike("email", oldEmail)
      .maybeSingle();

    if (pErr) throw new Error(pErr.message);
    if (!prof?.id) {
      throw new Error("No student account found with that old email.");
    }

    const { error: authErr } = await admin.auth.admin.updateUserById(prof.id, {
      email: newEmail,
      email_confirm: true,
    });
    if (authErr) throw new Error(authErr.message);

    await (admin.from("profiles") as any).update({ email: newEmail }).eq("id", prof.id);
    return { ok: true, userId: prof.id, newEmail };
  });

export const logStudentActivity = createServerFn({ method: "POST" })
  .inputValidator(
    (d: { userId: string; activityType: string; targetId?: string; targetTitle: string }) => d,
  )
  .handler(async ({ data }) => {
    const admin = getSupabaseAdmin();
    const { data: prof } = await (admin.from("profiles") as any)
      .select("full_name, email, phone")
      .eq("id", data.userId)
      .maybeSingle();

    await (admin.from("student_activity_logs") as any).insert({
      user_id: data.userId,
      user_name: prof?.full_name || "Student",
      user_email: prof?.email || null,
      user_phone: prof?.phone || null,
      activity_type: data.activityType,
      target_id: data.targetId || null,
      target_title: data.targetTitle,
    });
    return { ok: true };
  });

export const listStudentActivityLogs = createServerFn({ method: "GET" }).handler(async () => {
  const admin = getSupabaseAdmin();
  const { data: rows, error } = await (admin.from("student_activity_logs") as any)
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return [];
  return rows ?? [];
});
