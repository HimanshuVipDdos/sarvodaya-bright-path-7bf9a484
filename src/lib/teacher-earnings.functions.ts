import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const splitItemSchema = z.object({
  teacher_user_id: z.string().uuid(),
  teacher_name: z.string().min(1),
  share_percent: z.number().min(0).max(100),
});

export async function recordEnrollmentTeacherSplitsHelper(
  supabaseAdmin: any,
  params: {
    batchId: string;
    enrollmentId?: string | null;
    grossAmountInr: number;
  },
) {
  const gross = Number(params.grossAmountInr) || 0;
  if (gross <= 0) return { recorded: 0 };

  try {
    const [{ data: splits, error: splitErr }, { data: batch }] = await Promise.all([
      supabaseAdmin
        .from("batch_teacher_splits")
        .select("teacher_user_id, teacher_name, share_percent")
        .eq("batch_id", params.batchId),
      supabaseAdmin
        .from("batches")
        .select("title")
        .eq("id", params.batchId)
        .maybeSingle(),
    ]);

    if (splitErr || !splits || splits.length === 0) {
      return { recorded: 0 };
    }

    const batchTitle = batch?.title ?? "Batch";
    let existingTeacherIds = new Set<string>();
    if (params.enrollmentId) {
      const { data: existingRows } = await (supabaseAdmin.from("teacher_earnings") as any)
        .select("teacher_user_id")
        .eq("enrollment_id", params.enrollmentId);
      existingTeacherIds = new Set(
        (existingRows ?? []).map((r: any) => String(r.teacher_user_id)),
      );
    }

    const rows = splits
      .filter((s: any) => Number(s.share_percent) > 0 && !existingTeacherIds.has(String(s.teacher_user_id)))
      .map((s: any) => {
        const pct = Math.round(Number(s.share_percent) * 100) / 100;
        const earned = Math.round(((gross * pct) / 100) * 100) / 100;
        return {
          teacher_user_id: s.teacher_user_id,
          teacher_name: s.teacher_name || "Teacher",
          batch_id: params.batchId,
          batch_title: batchTitle,
          enrollment_id: params.enrollmentId ?? null,
          gross_amount_inr: Math.round(gross * 100) / 100,
          share_percent: pct,
          earned_amount_inr: earned,
          payout_status: "pending",
        };
      });

    if (rows.length === 0) return { recorded: 0 };
    const { error: insErr } = await (supabaseAdmin.from("teacher_earnings") as any).insert(rows);
    if (insErr) return { recorded: 0 };
    return { recorded: rows.length };
  } catch {
    return { recorded: 0 };
  }
}

export const listAssignableTeachers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles } = await (supabaseAdmin.from("user_roles") as any)
      .select("user_id, role")
      .in("role", ["teacher", "admin"]);

    const uniqueIds = Array.from(new Set((roles ?? []).map((r: any) => r.user_id)));
    if (uniqueIds.length === 0) return [];

    const { data: profiles } = await (supabaseAdmin.from("profiles") as any)
      .select("id, full_name, email")
      .in("id", uniqueIds);

    const roleMap = new Map<string, string>();
    (roles ?? []).forEach((r: any) => {
      if (!roleMap.has(r.user_id) || r.role === "teacher") {
        roleMap.set(r.user_id, r.role);
      }
    });

    const result = (profiles ?? []).map((p: any) => ({
      user_id: p.id,
      full_name: p.full_name || p.email || "Faculty",
      email: p.email || "",
      role: roleMap.get(p.id) || "teacher",
    }));

    // Also include faculty members from the `faculty` table if they have a matching profile
    const { data: facultyRows } = await (supabaseAdmin.from("faculty") as any)
      .select("id, name, subject")
      .order("name", { ascending: true });

    if (facultyRows && facultyRows.length > 0) {
      const existingNames = new Set(result.map((r: any) => String(r.full_name).trim().toLowerCase()));
      const { data: allProfiles } = await (supabaseAdmin.from("profiles") as any)
        .select("id, full_name, email");

      for (const f of facultyRows) {
        const fname = String(f.name || "").trim();
        if (!fname || existingNames.has(fname.toLowerCase())) continue;
        const matchedProfile = (allProfiles ?? []).find(
          (p: any) => String(p.full_name || "").trim().toLowerCase() === fname.toLowerCase(),
        );
        if (matchedProfile) {
          existingNames.add(fname.toLowerCase());
          result.push({
            user_id: matchedProfile.id,
            full_name: f.subject ? `${fname} (${f.subject})` : fname,
            email: matchedProfile.email || "",
            role: "teacher",
          });
        }
      }
    }

    return result;
  });

export const getBatchTeacherSplits = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: { batchId: string }) => z.object({ batchId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles } = await (supabaseAdmin.from("user_roles") as any)
      .select("role")
      .eq("user_id", context.userId);
    const hasAccess = (roles ?? []).some((r: any) => r.role === "admin" || r.role === "teacher");
    if (!hasAccess) throw new Error("Forbidden");

    try {
      const { data: splits, error } = await (supabaseAdmin.from("batch_teacher_splits") as any)
        .select("*")
        .eq("batch_id", data.batchId)
        .order("share_percent", { ascending: false });
      if (error) return [];
      return splits ?? [];
    } catch {
      return [];
    }
  });

export const saveBatchTeacherSplits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        batchId: z.string().uuid(),
        splits: z.array(splitItemSchema),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const totalPct = data.splits.reduce((sum, s) => sum + s.share_percent, 0);
    if (totalPct > 100) {
      throw new Error(`Total teacher share (${totalPct}%) cannot exceed 100%.`);
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin.from("batch_teacher_splits") as any)
      .delete()
      .eq("batch_id", data.batchId);

    if (data.splits.length > 0) {
      const rows = data.splits.map((s) => ({
        batch_id: data.batchId,
        teacher_user_id: s.teacher_user_id,
        teacher_name: s.teacher_name,
        share_percent: s.share_percent,
      }));
      const { error } = await (supabaseAdmin.from("batch_teacher_splits") as any).insert(rows);
      if (error) throw new Error(error.message);
    }

    return { ok: true, count: data.splits.length };
  });

export const getMyTeacherWallet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: roles } = await (supabaseAdmin.from("user_roles") as any)
      .select("role")
      .eq("user_id", context.userId);
    const isTeacherOrAdmin = (roles ?? []).some((r: any) => r.role === "teacher" || r.role === "admin");
    if (!isTeacherOrAdmin) throw new Error("Forbidden");

    let splits: any[] = [];
    let earnings: any[] = [];

    try {
      const [splitsRes, earningsRes] = await Promise.all([
        (supabaseAdmin.from("batch_teacher_splits") as any)
          .select("batch_id, share_percent")
          .eq("teacher_user_id", context.userId),
        (supabaseAdmin.from("teacher_earnings") as any)
          .select("id, batch_id, batch_title, share_percent, earned_amount_inr, payout_status, utr_reference, paid_at, created_at")
          .eq("teacher_user_id", context.userId)
          .order("created_at", { ascending: false })
          .limit(200),
      ]);
      if (!splitsRes.error) splits = splitsRes.data ?? [];
      if (!earningsRes.error) earnings = earningsRes.data ?? [];
    } catch {
      splits = [];
      earnings = [];
    }

    const assignedBatchIds = Array.from(new Set(splits.map((s: any) => s.batch_id)));
    let assignedBatches: any[] = [];

    if (assignedBatchIds.length > 0) {
      const [batchesRes, enrollRes] = await Promise.all([
        (supabaseAdmin.from("batches") as any)
          .select("id, title, exam_category, fees_inr")
          .in("id", assignedBatchIds),
        (supabaseAdmin.from("enrollments") as any)
          .select("batch_id")
          .in("batch_id", assignedBatchIds),
      ]);

      const countMap = new Map<string, number>();
      (enrollRes.data ?? []).forEach((e: any) => {
        countMap.set(e.batch_id, (countMap.get(e.batch_id) ?? 0) + 1);
      });
      const pctMap = new Map<string, number>();
      splits.forEach((s: any) => pctMap.set(s.batch_id, Number(s.share_percent)));

      assignedBatches = (batchesRes.data ?? []).map((b: any) => ({
        id: b.id,
        title: b.title,
        exam_category: b.exam_category,
        share_percent: pctMap.get(b.id) ?? 0,
        student_count: countMap.get(b.id) ?? 0,
      }));
    }

    let totalEarned = 0;
    let pendingPayout = 0;
    let paidOut = 0;

    earnings.forEach((row: any) => {
      const amt = Number(row.earned_amount_inr) || 0;
      totalEarned += amt;
      if (row.payout_status === "paid") paidOut += amt;
      else pendingPayout += amt;
    });

    // Anonymized ledger (never exposes student PII or total platform revenue)
    const ledger = earnings.map((row: any, idx: number) => ({
      id: row.id,
      ref_code: `ENR-${String(row.id).slice(0, 6).toUpperCase()}-${idx + 1}`,
      batch_title: row.batch_title,
      share_percent: Number(row.share_percent) || 0,
      earned_amount_inr: Number(row.earned_amount_inr) || 0,
      payout_status: row.payout_status,
      utr_reference: row.utr_reference || null,
      paid_at: row.paid_at || null,
      created_at: row.created_at,
    }));

    return {
      totalEarned: Math.round(totalEarned * 100) / 100,
      pendingPayout: Math.round(pendingPayout * 100) / 100,
      paidOut: Math.round(paidOut * 100) / 100,
      assignedBatches,
      ledger,
    };
  });

export const listAllTeacherPayouts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const { data: rows, error } = await (supabaseAdmin.from("teacher_earnings") as any)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) return [];
      return rows ?? [];
    } catch {
      return [];
    }
  });

export const markTeacherPayoutPaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        teacherUserId: z.string().uuid(),
        utrReference: z.string().trim().min(3, "Enter a valid Transaction / UTR ID"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin.from("teacher_earnings") as any)
      .update({
        payout_status: "paid",
        utr_reference: data.utrReference,
        paid_at: new Date().toISOString(),
        paid_by: context.userId,
      })
      .eq("teacher_user_id", data.teacherUserId)
      .eq("payout_status", "pending");

    if (error) throw new Error(error.message);
    return { ok: true };
  });

const walletOtpStore = new Map<string, { otp: string; expiresAt: number; attempts: number }>();

export const sendTeacherWalletOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const {
      requireAdminOrTeacherRole,
      generateSecureOtp,
      checkRateLimit,
    } = await import("@/lib/server-security.server");
    const { supabaseAdmin } = await requireAdminOrTeacherRole(context);

    checkRateLimit(`wallet-otp-send:${context.userId}`, 3, 10 * 60_000);

    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const email = userRes?.user?.email;
    if (!email) throw new Error("No email found on your teacher account.");

    const otp = generateSecureOtp();
    walletOtpStore.set(context.userId, {
      otp,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      throw new Error("RESEND_API_KEY is not configured on the server.");
    }
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";

    const otpResp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        reply_to: "info.vertexsupport@gmail.com",
        to: [email],
        subject: "Your Teacher Wallet Verification OTP",
        html: `<p>Your 6-digit OTP to unlock your Teacher Wallet is:</p>
               <h2 style="letter-spacing:4px;">${otp}</h2>
               <p>This OTP is valid for 10 minutes.</p>`,
      }),
    });
    if (!otpResp.ok) {
      const errText = await otpResp.text().catch(() => "");
      throw new Error(`Failed to send OTP email (${otpResp.status}): ${errText || "Check Resend domain/API key."}`);
    }

    return { ok: true, emailMasked: email.replace(/(.{2}).+(@.+)/, "$1***$2") };
  });

export const verifyTeacherWalletOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        otp: z.string().trim().length(6),
        walletBalance: z.number().optional(),
        totalEarned: z.number().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { requireAdminOrTeacherRole, safeCompareStrings } = await import(
      "@/lib/server-security.server"
    );
    const { supabaseAdmin } = await requireAdminOrTeacherRole(context);

    const entry = walletOtpStore.get(context.userId);
    if (!entry || entry.expiresAt < Date.now()) {
      walletOtpStore.delete(context.userId);
      throw new Error("OTP expired or not requested. Please request a new OTP.");
    }
    if (entry.attempts >= 5) {
      walletOtpStore.delete(context.userId);
      throw new Error("Too many invalid OTP attempts. Please request a new OTP.");
    }
    if (!safeCompareStrings(entry.otp, data.otp)) {
      entry.attempts += 1;
      walletOtpStore.set(context.userId, entry);
      throw new Error("Invalid OTP. Please check your email and try again.");
    }
    walletOtpStore.delete(context.userId);

    // Recompute authoritative wallet totals from database (never trust client-supplied amounts)
    const { data: earningsRows } = await (supabaseAdmin.from("teacher_earnings") as any)
      .select("earned_amount_inr, payout_status")
      .eq("teacher_user_id", context.userId);
    let serverTotalEarned = 0;
    let serverPending = 0;
    for (const row of earningsRows ?? []) {
      const amt = Number(row.earned_amount_inr) || 0;
      serverTotalEarned += amt;
      if (row.payout_status !== "paid") serverPending += amt;
    }
    serverTotalEarned = Math.round(serverTotalEarned * 100) / 100;
    serverPending = Math.round(serverPending * 100) / 100;

    const { data: userRes } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const email = userRes?.user?.email;
    const resendKey = process.env.RESEND_API_KEY;
    if (!email) {
      throw new Error("No email found on your teacher account.");
    }
    if (!resendKey) {
      throw new Error("RESEND_API_KEY is not configured on the server.");
    }
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Sarvodaya Adhyeta <info@sarvodayadhyeta.online>";

    const emailResp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        reply_to: "info.vertexsupport@gmail.com",
        to: [email],
        subject: "With Gratitude — Your Sarvodaya Adhyeta Earnings Statement",
        html: `<div style="font-family:sans-serif;max-width:540px;line-height:1.65;color:#1e293b;">
                 <h2 style="color:#4f46e5;">With Deepest Gratitude from Sarvodaya Adhyeta</h2>
                 <p>Respected Teacher,</p>
                 <p>Every concept you simplify and every doubt you clear changes a student&apos;s life forever. We are truly grateful for your dedication, patience, and the pride you bring to Sarvodaya Adhyeta.</p>
                 <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:16px 0;">
                   <p style="margin:4px 0;"><strong>Available Balance:</strong> ₹${serverPending.toLocaleString("en-IN")}</p>
                   <p style="margin:4px 0;"><strong>Total Earned:</strong> ₹${serverTotalEarned.toLocaleString("en-IN")}</p>
                 </div>
                 <p style="color:#475569;font-size:13px;">Thank you for being the backbone of our students&apos; success.</p>
               </div>`,
      }),
    });
    if (!emailResp.ok) {
      const errText = await emailResp.text().catch(() => "");
      throw new Error(`Failed to send earnings email (${emailResp.status}): ${errText || "Check Resend domain/API key."}`);
    }

    return { unlocked: true };
  });
