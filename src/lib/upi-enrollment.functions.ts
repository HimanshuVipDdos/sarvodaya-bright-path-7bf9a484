import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const batchStatusSchema = z.object({
  batch_id: z.string().uuid("Invalid batch ID"),
});

const submitUpiSchema = z.object({
  batch_id: z.string().uuid("Invalid batch ID"),
  utr_number: z
    .string()
    .trim()
    .regex(/^\d{12}$/, "Please enter a valid 12-digit UPI UTR / Reference Number."),
});

const reviewUpiSchema = z.object({
  enrollment_id: z.string().uuid("Invalid enrollment ID"),
  decision: z.enum(["approve", "reject"]),
});

export const getMyBatchEnrollmentStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => batchStatusSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("enrollments")
      .select("id, status, payment_status, payment_provider, utr_number, enrolled_at")
      .eq("user_id", context.userId)
      .eq("batch_id", data.batch_id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return row ?? null;
  });

export const submitUpiEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => submitUpiSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // 1. Fetch authoritative batch price
    const { data: batch, error: batchErr } = await supabaseAdmin
      .from("batches")
      .select("id, title, fees_inr, is_active")
      .eq("id", data.batch_id)
      .maybeSingle();

    if (batchErr) throw new Error(batchErr.message);
    if (!batch) throw new Error("Batch not found.");

    // 2. Check existing enrollment for this user + batch
    const { data: existingSelf } = await supabaseAdmin
      .from("enrollments")
      .select("id, status")
      .eq("user_id", context.userId)
      .eq("batch_id", data.batch_id)
      .maybeSingle();

    if (existingSelf?.status === "active") {
      throw new Error("You are already enrolled in this batch.");
    }

    // 3. Prevent duplicate UTR reuse across any user/batch
    const { data: dupUtr } = await (supabaseAdmin.from("enrollments") as any)
      .select("id, user_id")
      .eq("utr_number", data.utr_number)
      .maybeSingle();

    if (dupUtr && dupUtr.id !== existingSelf?.id) {
      throw new Error("This UTR number has already been submitted. Please check your transaction reference.");
    }

    // 4. Upsert pending UPI enrollment
    const { data: upserted, error: upErr } = await (supabaseAdmin.from("enrollments") as any)
      .upsert(
        {
          user_id: context.userId,
          batch_id: data.batch_id,
          status: "pending",
          payment_status: "pending",
          payment_provider: "upi_direct",
          payment_ref: data.utr_number,
          utr_number: data.utr_number,
          amount_paid_inr: Number(batch.fees_inr) || 0,
          enrolled_at: new Date().toISOString(),
        },
        { onConflict: "user_id,batch_id" },
      )
      .select("id, status, utr_number, enrolled_at")
      .maybeSingle();

    if (upErr) {
      if (upErr.code === "23505") {
        throw new Error("This UTR number has already been used.");
      }
      throw new Error(upErr.message);
    }

    return {
      ok: true,
      enrollment: upserted,
    };
  });

export const listPendingUpiApprovals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await (supabaseAdmin.from("enrollments") as any)
      .select("id, user_id, batch_id, status, payment_status, payment_provider, utr_number, amount_paid_inr, enrolled_at, batch:batches(id, title, fees_inr)")
      .eq("payment_provider", "upi_direct")
      .eq("status", "pending")
      .order("enrolled_at", { ascending: false });

    if (error) throw new Error(error.message);
    const list = rows ?? [];
    if (list.length === 0) return [];

    const userIds = Array.from(new Set(list.map((r: any) => String(r.user_id))));
    const { data: profiles } = await (supabaseAdmin.from("profiles") as any)
      .select("id, full_name, phone, email")
      .in("id", userIds);

    const profileMap = new Map<string, any>();
    (profiles ?? []).forEach((p: any) => profileMap.set(String(p.id), p));

    // Fetch auth emails if missing from profiles
    const enriched = await Promise.all(
      list.map(async (row: any) => {
        const prof = profileMap.get(String(row.user_id)) ?? {};
        let email = prof.email || null;
        if (!email) {
          try {
            const { data: authU } = await supabaseAdmin.auth.admin.getUserById(row.user_id);
            email = authU.user?.email ?? null;
          } catch {
            // ignore
          }
        }
        return {
          ...row,
          student_name: prof.full_name || "Student",
          student_phone: prof.phone || null,
          student_email: email,
        };
      }),
    );

    return enriched;
  });

export const reviewUpiEnrollment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => reviewUpiSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing, error: fetchErr } = await (supabaseAdmin.from("enrollments") as any)
      .select("id, batch_id, amount_paid_inr, status")
      .eq("id", data.enrollment_id)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) throw new Error("Enrollment record not found.");

    if (data.decision === "reject") {
      const { error: rejErr } = await (supabaseAdmin.from("enrollments") as any)
        .update({
          status: "rejected",
          payment_status: "failed",
        })
        .eq("id", data.enrollment_id);
      if (rejErr) throw new Error(rejErr.message);
      return { ok: true, status: "rejected" as const };
    }

    // Approve: activate enrollment & record teacher revenue splits
    const { data: adminProfile } = await context.supabase
      .from("profiles")
      .select("full_name")
      .eq("id", context.userId)
      .maybeSingle();

    const { error: appErr } = await (supabaseAdmin.from("enrollments") as any)
      .update({
        status: "active",
        payment_status: "paid",
        enrolled_by: context.userId,
        enrolled_by_name: adminProfile?.full_name ?? "Admin",
      })
      .eq("id", data.enrollment_id);

    if (appErr) throw new Error(appErr.message);

    const { recordEnrollmentTeacherSplitsHelper } = await import("@/lib/teacher-earnings.functions");
    await recordEnrollmentTeacherSplitsHelper(supabaseAdmin, {
      batchId: existing.batch_id,
      enrollmentId: existing.id,
      grossAmountInr: Number(existing.amount_paid_inr) || 0,
    });

    return { ok: true, status: "active" as const };
  });
