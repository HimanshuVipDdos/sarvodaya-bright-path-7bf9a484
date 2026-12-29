import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { escapeHtml } from "@/lib/url-safety";

const MAIN_ADMIN_EMAIL = "info.vertexsupport@gmail.com";

async function getAdminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function verifyAdminCaller(context: { userId: string; supabase: any }) {
  const { requireAdminRole } = await import("@/lib/server-security.server");
  const { supabaseAdmin, callerEmail, isOwner } = await requireAdminRole(context);
  return {
    admin: supabaseAdmin,
    callerEmail,
    isOwnerCaller: isOwner,
  };
}

function generateTicketCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `SA-CMP-${suffix}`;
}

const createTicketSchema = z.object({
  userId: z.string().optional(),
  userEmail: z.string().optional(),
  userName: z.string().max(120).optional(),
  category: z.string().trim().min(1).max(80).default("General"),
  subject: z.string().trim().min(3, "Subject is required").max(200),
  description: z.string().trim().min(5, "Description is required").max(4000),
});

export const createSupportTicket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => createTicketSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { checkRateLimit } = await import("@/lib/server-security.server");
    checkRateLimit(`support-ticket-create:${context.userId}`, 5, 10 * 60_000);
    const admin = await getAdminClient();
    const ticket_code = generateTicketCode();

    // Always bind ticket ownership & identity to authenticated user (never trust client userId/userEmail)
    const [{ data: authUser }, { data: profile }] = await Promise.all([
      admin.auth.admin.getUserById(context.userId),
      (admin.from("profiles") as any)
        .select("full_name, email")
        .eq("id", context.userId)
        .maybeSingle(),
    ]);

    const verifiedEmail =
      (authUser?.user?.email || profile?.email || "").trim().toLowerCase();
    if (!verifiedEmail) {
      throw new Error("Could not verify your account email.");
    }
    const verifiedName = (profile?.full_name || data.userName || "Student").trim().slice(0, 120);

    const { data: inserted, error } = await (admin.from("support_tickets" as any) as any)
      .insert({
        ticket_code,
        user_id: context.userId,
        user_email: verifiedEmail,
        user_name: verifiedName || null,
        category: data.category || "General",
        subject: data.subject.trim(),
        description: data.description.trim(),
        status: "open",
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey) {
      const safeCode = escapeHtml(ticket_code);
      const safeName = escapeHtml(verifiedName);
      const safeEmail = escapeHtml(verifiedEmail);
      const safeCategory = escapeHtml(data.category);
      const safeSubject = escapeHtml(data.subject.trim());
      const safeDesc = escapeHtml(data.description.trim()).replace(/\n/g, "<br/>");

      void fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Sarvodaya Support <onboarding@resend.dev>",
          reply_to: verifiedEmail || "info.vertexsupport@gmail.com",
          to: [MAIN_ADMIN_EMAIL],
          subject: `[New Complaint ${ticket_code}] ${data.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 120)}`,
          html: `<p><strong>Ticket ID:</strong> ${safeCode}</p>
                 <p><strong>Student:</strong> ${safeName} (${safeEmail})</p>
                 <p><strong>Category:</strong> ${safeCategory}</p>
                 <p><strong>Subject:</strong> ${safeSubject}</p>
                 <p><strong>Description:</strong><br/>${safeDesc}</p>`,
        }),
      }).catch(() => {});
    }

    return inserted;
  });

export const getMySupportTickets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().optional() }).optional().parse(d))
  .handler(async ({ context }) => {
    const admin = await getAdminClient();
    // Always scope strictly to authenticated caller's user_id
    const { data: rows, error } = await (admin.from("support_tickets" as any) as any)
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listAllSupportTickets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin } = await verifyAdminCaller(context);
    const { data: rows, error } = await (admin.from("support_tickets" as any) as any)
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const updateTicketSchema = z.object({
  id: z.string().uuid("Invalid ticket ID"),
  status: z.enum(["open", "in_review", "resolved", "not_resolved", "closed"]),
  admin_reply: z.string().max(4000).optional(),
});

export const updateSupportTicketStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => updateTicketSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { admin } = await verifyAdminCaller(context);
    const updatePayload: Record<string, unknown> = {
      status: data.status,
      updated_at: new Date().toISOString(),
    };
    if (data.admin_reply !== undefined) {
      updatePayload.admin_reply = data.admin_reply;
    }
    const { data: updated, error } = await (admin.from("support_tickets" as any) as any)
      .update(updatePayload)
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    // Automatically send a warm email to the student on status update (HTML-escaped)
    const resendKey = process.env.RESEND_API_KEY;
    if (resendKey && updated?.user_email) {
      const fromEmail =
        process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";
      const studentName = updated.user_name || "Aspirant";
      const issueLabel = updated.subject || updated.category || "your support request";
      const ticketLabel = updated.ticket_code || updated.ticket_id || "";
      const customReply = data.admin_reply?.trim();

      const defaultResolvedMsg = `Dear ${studentName}, warm greetings from Sarvodaya Adhyeta! We are happy to inform you that your ticket (${ticketLabel}) regarding "${issueLabel}" has been resolved. Please refresh your dashboard to continue learning smoothly. Wishing you great success in your upcoming exams!`;
      const defaultPendingMsg = `Dear ${studentName}, greetings from Sarvodaya Adhyeta! Your ticket (${ticketLabel}) regarding "${issueLabel}" could not be resolved yet as we need a bit more detail. Please reply to this email or contact info.vertexsupport@gmail.com so our team can assist you right away.`;

      const messageBody = escapeHtml(
        customReply || (data.status === "resolved" ? defaultResolvedMsg : defaultPendingMsg),
      ).replace(/\n/g, "<br/>");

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
              ? `Ticket Resolved (${ticketLabel}) — Sarvodaya Adhyeta`
              : `Update on Your Ticket (${ticketLabel}) — Sarvodaya Adhyeta`,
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
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid("Invalid ticket ID") }).parse(d))
  .handler(async ({ data, context }) => {
    const { checkRateLimit } = await import("@/lib/server-security.server");
    checkRateLimit(`support-ticket-reopen:${context.userId}`, 10, 10 * 60_000);
    const admin = await getAdminClient();
    const { data: existing, error: fetchErr } = await (admin.from("support_tickets" as any) as any)
      .select("id, user_id, description")
      .eq("id", data.id)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) throw new Error("Ticket not found.");

    // Enforce ownership (only ticket owner or admin can reopen)
    if (existing.user_id !== context.userId) {
      const { data: isAdmin } = await context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      });
      if (!isAdmin) throw new Error("Forbidden: You can only reopen your own tickets.");
    }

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

const validatePromoSchema = z.object({
  code: z.string().trim().min(1).max(40),
  originalAmount: z.number().finite().nonnegative().max(1_000_000),
  batchId: z.string().uuid().optional(),
});

export const validatePromoCode = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => validatePromoSchema.parse(d))
  .handler(async ({ data }) => {
    const { checkRateLimit } = await import("@/lib/server-security.server");
    const normalized = data.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!normalized) throw new Error("Please enter a promo code.");
    checkRateLimit(`promo-validate:${normalized}`, 40, 60_000);
    checkRateLimit(`promo-validate-global`, 300, 60_000);

    const admin = await getAdminClient();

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
    const rawValue = Math.max(0, Number(promo.discount_value) || 0);
    const discountAmount =
      promo.discount_type === "percent"
        ? Math.min(base, Math.round((base * Math.min(100, rawValue)) / 100))
        : Math.min(base, rawValue);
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

export const listPromoCodes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin } = await verifyAdminCaller(context);
    const { data: rows, error } = await (admin.from("promo_codes" as any) as any)
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

const createPromoSchema = z.object({
  code: z.string().trim().min(2).max(40),
  discount_type: z.enum(["percent", "flat"]),
  discount_value: z.number().finite().positive().max(100_000),
  max_uses: z.number().int().positive().max(1_000_000).nullable().optional(),
  batch_ids: z.array(z.string().uuid()).nullable().optional(),
  created_by: z.string().optional(),
  created_by_email: z.string().optional(),
});

export const createPromoCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => createPromoSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { admin, callerEmail } = await verifyAdminCaller(context);
    const code = data.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (!code) throw new Error("Promo code is required.");

    const rawVal = Math.max(1, Math.round(data.discount_value));
    const safeDiscountValue = data.discount_type === "percent" ? Math.min(100, rawVal) : rawVal;

    const { data: inserted, error } = await (admin.from("promo_codes" as any) as any)
      .insert({
        code,
        discount_type: data.discount_type,
        discount_value: safeDiscountValue,
        max_uses: data.max_uses && data.max_uses > 0 ? data.max_uses : null,
        batch_ids: data.batch_ids && data.batch_ids.length > 0 ? data.batch_ids : null,
        created_by: context.userId,
        created_by_email: callerEmail || null,
        is_active: true,
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return inserted;
  });

export const togglePromoCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid("Invalid promo ID"), is_active: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { admin } = await verifyAdminCaller(context);
    const { data: updated, error } = await (admin.from("promo_codes" as any) as any)
      .update({ is_active: data.is_active })
      .eq("id", data.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return updated;
  });

const sendAdminSupportEmailSchema = z.object({
  toEmail: z.string().trim().email("Valid recipient email required").max(254),
  studentName: z.string().max(120).optional(),
  subject: z.string().trim().min(2).max(200),
  message: z.string().trim().min(2).max(5000),
  ticketId: z.string().uuid().optional(),
});

export const sendAdminSupportEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => sendAdminSupportEmailSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { admin } = await verifyAdminCaller(context);
    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      throw new Error("RESEND_API_KEY is not configured on the server.");
    }
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";

    const safeName = escapeHtml(data.studentName || "Aspirant");
    const safeMsg = escapeHtml(data.message).replace(/\n/g, "<br/>");

    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        reply_to: "info.vertexsupport@gmail.com",
        to: [data.toEmail.toLowerCase()],
        subject: data.subject.replace(/[\r\n]+/g, " ").trim(),
        html: `<div style="font-family:sans-serif;max-width:540px;line-height:1.65;color:#1e293b;">
                 <p>Dear ${safeName},</p>
                 <p>${safeMsg}</p>
                 <p style="margin-top:16px;font-size:12px;color:#64748b;">Team Sarvodaya Adhyeta · info.vertexsupport@gmail.com</p>
               </div>`,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      throw new Error(`Failed to send email (${resp.status}): ${errText || "Check Resend configuration."}`);
    }

    if (data.ticketId) {
      await (admin.from("support_tickets" as any) as any)
        .update({
          admin_reply: data.message,
          updated_at: new Date().toISOString(),
        })
        .eq("id", data.ticketId);
    }

    return { ok: true };
  });

const updateEmailSchema = z.object({
  oldEmail: z.string().trim().email("Valid old email required").max(254),
  newEmail: z.string().trim().email("Valid new email required").max(254),
});

export const adminUpdateStudentEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => updateEmailSchema.parse(d))
  .handler(async ({ data, context }) => {
    const {
      isOwnerEmail,
      isTargetAdminOrOwner,
      authUserHasEmail,
      checkRateLimit,
    } = await import("@/lib/server-security.server");
    const { admin, isOwnerCaller } = await verifyAdminCaller(context);
    checkRateLimit(`admin-update-email:${context.userId}`, 10, 60_000);
    const oldEmail = data.oldEmail.toLowerCase();
    const newEmail = data.newEmail.toLowerCase();

    if ((isOwnerEmail(oldEmail) || isOwnerEmail(newEmail)) && !isOwnerCaller) {
      throw new Error("Forbidden: Primary owner email cannot be changed or assigned.");
    }

    const { data: prof, error: pErr } = await (admin.from("profiles") as any)
      .select("id, email")
      .ilike("email", oldEmail)
      .maybeSingle();

    if (pErr) throw new Error(pErr.message);
    if (!prof?.id) {
      throw new Error("No student account found with that old email.");
    }

    // Protect owner and fellow admin accounts from non-owner email reassignment
    const target = await isTargetAdminOrOwner(admin, prof.id);
    if ((target.isOwner || target.isAdmin) && !isOwnerCaller) {
      throw new Error("Forbidden: Owner or admin email cannot be changed.");
    }

    // Prevent overwriting onto an email already owned by another account
    const { data: existingNew } = await (admin.from("profiles") as any)
      .select("id")
      .ilike("email", newEmail)
      .neq("id", prof.id)
      .maybeSingle();
    if (existingNew?.id) {
      throw new Error("This new email is already linked to another account.");
    }

    if (await authUserHasEmail(admin, newEmail, prof.id)) {
      throw new Error("This new email is already linked to another auth account.");
    }

    const { error: authErr } = await admin.auth.admin.updateUserById(prof.id, {
      email: newEmail,
      email_confirm: true,
    });
    if (authErr) throw new Error(authErr.message);

    await (admin.from("profiles") as any).update({ email: newEmail }).eq("id", prof.id);
    await admin.auth.admin.updateUserById(prof.id, { ban_duration: "1s" }).catch(() => {});
    return { ok: true, userId: prof.id, newEmail };
  });

const logActivitySchema = z.object({
  userId: z.string().optional(),
  activityType: z.string().trim().min(1).max(60),
  targetId: z.string().max(120).optional(),
  targetTitle: z.string().trim().min(1).max(200),
});

export const logStudentActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => logActivitySchema.parse(d))
  .handler(async ({ data, context }) => {
    const { checkRateLimit } = await import("@/lib/server-security.server");
    checkRateLimit(`student-activity:${context.userId}`, 30, 60_000);
    const admin = await getAdminClient();
    // Always record against authenticated user (never trust client-supplied userId)
    const { data: prof } = await (admin.from("profiles") as any)
      .select("full_name, email, phone")
      .eq("id", context.userId)
      .maybeSingle();

    await (admin.from("student_activity_logs" as any) as any).insert({
      user_id: context.userId,
      user_name: prof?.full_name || "Student",
      user_email: prof?.email || null,
      user_phone: prof?.phone || null,
      activity_type: data.activityType,
      target_id: data.targetId || null,
      target_title: data.targetTitle,
    });
    return { ok: true };
  });

export const listStudentActivityLogs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { admin } = await verifyAdminCaller(context);
    const { data: rows, error } = await (admin.from("student_activity_logs" as any) as any)
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) return [];
    return rows ?? [];
  });
