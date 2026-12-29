import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { checkProfanity } from "@/lib/profanity-filter";

const submitCommentSchema = z.object({
  liveClassId: z.string().uuid("Invalid stream ID"),
  message: z.string().trim().min(1).max(600),
});

const banActionSchema = z.object({
  userId: z.string().uuid("Invalid user ID"),
  userName: z.string().optional(),
  streamId: z.string().uuid().optional(),
  action: z.enum(["ban_1d", "ban_7d", "ban_30d", "ban_permanent", "unban", "remove_from_batch"]),
  reason: z.string().optional(),
});

export const getMyCommentBanStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    try {
      const { data: ban, error } = await (supabaseAdmin.from("user_comment_bans") as any)
        .select("consecutive_strikes, comment_blocked_until, is_permanent, ban_reason")
        .eq("user_id", context.userId)
        .maybeSingle();

      if (error || !ban) {
        return {
          blocked: false,
          is_permanent: false,
          comment_blocked_until: null,
          consecutive_strikes: 0,
          ban_reason: null,
        };
      }

      const now = Date.now();
      const blockedUntilMs = ban.comment_blocked_until ? new Date(ban.comment_blocked_until).getTime() : 0;
      const isBlocked = Boolean(ban.is_permanent) || blockedUntilMs > now;

      return {
        blocked: isBlocked,
        is_permanent: Boolean(ban.is_permanent),
        comment_blocked_until: ban.comment_blocked_until ?? null,
        consecutive_strikes: Number(ban.consecutive_strikes ?? 0),
        ban_reason: ban.ban_reason ?? null,
      };
    } catch {
      return {
        blocked: false,
        is_permanent: false,
        comment_blocked_until: null,
        consecutive_strikes: 0,
        ban_reason: null,
      };
    }
  });

export const submitModeratedLiveComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => submitCommentSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { checkRateLimit } = await import("@/lib/server-security.server");
    const userId = context.userId;

    checkRateLimit(`live-chat:${userId}`, 20, 60_000);

    // 0. Verify live class exists and caller is enrolled (or staff)
    const [{ data: liveClass }, { data: roles }] = await Promise.all([
      (supabaseAdmin.from("live_classes") as any)
        .select("id, batch_id")
        .eq("id", data.liveClassId)
        .maybeSingle(),
      (supabaseAdmin.from("user_roles") as any).select("role").eq("user_id", userId),
    ]);
    if (!liveClass) {
      throw new Error("Live class not found.");
    }
    const isModerator = (roles ?? []).some((r: any) => r.role === "admin" || r.role === "teacher");
    if (!isModerator && liveClass.batch_id) {
      const { data: enrollment } = await (supabaseAdmin.from("enrollments") as any)
        .select("status")
        .eq("user_id", userId)
        .eq("batch_id", liveClass.batch_id)
        .maybeSingle();
      if (!enrollment || !["active", "approved"].includes(enrollment.status)) {
        throw new Error("Forbidden: Active batch enrollment required to comment.");
      }
    }

    // 1. Check active ban / 24h cooldown
    let existingBan: any = null;
    try {
      const { data: banRow } = await (supabaseAdmin.from("user_comment_bans") as any)
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      existingBan = banRow;
    } catch {}

    if (existingBan) {
      const blockedUntilMs = existingBan.comment_blocked_until
        ? new Date(existingBan.comment_blocked_until).getTime()
        : 0;
      if (existingBan.is_permanent || blockedUntilMs > Date.now()) {
        return {
          ok: false,
          blocked: true,
          is_permanent: Boolean(existingBan.is_permanent),
          comment_blocked_until: existingBan.comment_blocked_until ?? null,
          ban_reason:
            existingBan.ban_reason ||
            "You are blocked from commenting for 24 hours due to repeated policy violations.",
        };
      }
    }

    // 2. Fetch user profile name
    const { data: profile } = await (supabaseAdmin.from("profiles") as any)
      .select("full_name")
      .eq("id", userId)
      .maybeSingle();
    const userName = profile?.full_name || "Student";

    // 3. Run multi-language profanity check (admins/moderators bypass false positives if desired, or check students)
    const profanity = isModerator
      ? { isFlagged: false, matchedTerms: [] as string[] }
      : checkProfanity(data.message);

    if (profanity.isFlagged) {
      const nextStrikes = Number(existingBan?.consecutive_strikes ?? 0) + 1;
      const autoBanned = nextStrikes > 3; // > 3 consecutive violations (4th flagged attempt)
      const blockedUntil = autoBanned
        ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
        : null;

      // Shadow-insert flagged comment (visible to Admins only; hidden from students)
      await (supabaseAdmin.from("live_chat_messages") as any).insert({
        live_class_id: data.liveClassId,
        user_id: userId,
        user_name: userName,
        message: data.message,
        is_moderator: false,
        is_flagged: true,
      });

      // Persist violation log in user_violations
      try {
        await (supabaseAdmin.from("user_violations") as any).insert({
          user_id: userId,
          stream_id: data.liveClassId,
          flagged_text: data.message,
          matched_terms: profanity.matchedTerms,
          strike_count: nextStrikes,
        });
      } catch {}

      // Update strike count & 24h auto-ban if > 3 strikes
      try {
        await (supabaseAdmin.from("user_comment_bans") as any).upsert(
          {
            user_id: userId,
            user_name: userName,
            consecutive_strikes: autoBanned ? 0 : nextStrikes,
            comment_blocked_until: blockedUntil,
            is_permanent: false,
            ban_reason: autoBanned
              ? "Auto-blocked for 24 hours after exceeding 3 consecutive profanity violations."
              : null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      } catch {}

      return {
        ok: true,
        flagged: true,
        strikes: nextStrikes,
        autoBanned,
        comment_blocked_until: blockedUntil,
      };
    }

    // 4. Clean comment -> reset consecutive strike counter & broadcast normally
    if (existingBan && Number(existingBan.consecutive_strikes ?? 0) > 0) {
      try {
        await (supabaseAdmin.from("user_comment_bans") as any)
          .update({ consecutive_strikes: 0, updated_at: new Date().toISOString() })
          .eq("user_id", userId);
      } catch {}
    }

    const { error: insErr } = await (supabaseAdmin.from("live_chat_messages") as any).insert({
      live_class_id: data.liveClassId,
      user_id: userId,
      user_name: userName,
      message: data.message,
      is_moderator: isModerator,
      is_flagged: false,
    });
    if (insErr) throw new Error(insErr.message);

    return { ok: true, flagged: false };
  });

export const adminBanOrRemoveStudent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => banActionSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { requireAdminRole, isTargetAdminOrOwner } = await import(
      "@/lib/server-security.server"
    );
    const { supabaseAdmin, isOwner: isOwnerCaller } = await requireAdminRole(context);
    const now = Date.now();

    if (data.action !== "unban") {
      const target = await isTargetAdminOrOwner(supabaseAdmin, data.userId);
      if ((target.isOwner || target.isAdmin) && !isOwnerCaller) {
        throw new Error("Forbidden: Cannot ban or remove an owner or fellow admin.");
      }
    }

    if (data.action === "remove_from_batch") {
      if (data.streamId) {
        const { data: lc } = await (supabaseAdmin.from("live_classes") as any)
          .select("batch_id")
          .eq("id", data.streamId)
          .maybeSingle();
        if (lc?.batch_id) {
          await (supabaseAdmin.from("enrollments") as any)
            .delete()
            .eq("user_id", data.userId)
            .eq("batch_id", lc.batch_id);
        }
      } else {
        await (supabaseAdmin.from("enrollments") as any)
          .delete()
          .eq("user_id", data.userId);
      }
      return { ok: true, message: `${data.userName || "Student"} removed from batch.` };
    }

    if (data.action === "unban") {
      await (supabaseAdmin.from("user_comment_bans") as any).upsert(
        {
          user_id: data.userId,
          user_name: data.userName || "Student",
          consecutive_strikes: 0,
          comment_blocked_until: null,
          is_permanent: false,
          ban_reason: null,
          banned_by: context.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
      return { ok: true, message: `${data.userName || "Student"} unbanned.` };
    }

    const durationMap: Record<string, { ms: number; label: string; permanent: boolean }> = {
      ban_1d: { ms: 24 * 60 * 60 * 1000, label: "1-day ban by Admin", permanent: false },
      ban_7d: { ms: 7 * 24 * 60 * 60 * 1000, label: "7-day ban by Admin", permanent: false },
      ban_30d: { ms: 30 * 24 * 60 * 60 * 1000, label: "1-month ban by Admin", permanent: false },
      ban_permanent: { ms: 0, label: "Permanent ban by Admin", permanent: true },
    };

    const spec = durationMap[data.action];
    const blockedUntil = spec.permanent ? null : new Date(now + spec.ms).toISOString();

    await (supabaseAdmin.from("user_comment_bans") as any).upsert(
      {
        user_id: data.userId,
        user_name: data.userName || "Student",
        comment_blocked_until: blockedUntil,
        is_permanent: spec.permanent,
        ban_reason: data.reason || spec.label,
        banned_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

    return { ok: true, message: `${data.userName || "Student"}: ${spec.label} applied.` };
  });

export const purgeStreamCommentsOnEnd = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ streamId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Purge all live comments for this stream ONLY — NEVER touch user_violations or user_comment_bans!
    const { error } = await (supabaseAdmin.from("live_chat_messages") as any)
      .delete()
      .eq("live_class_id", data.streamId);

    if (error) throw new Error(error.message);
    return { ok: true, purgedStreamId: data.streamId };
  });
