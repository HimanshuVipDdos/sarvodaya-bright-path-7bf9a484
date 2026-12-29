import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const streamUrlSchema = z
  .object({
    videoId: z.string().trim().regex(/^[a-zA-Z0-9_-]{11}$/, "Invalid video ID"),
  })
  .strict();

function extractYouTubeIdFromValue(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const target = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(target)) return target;
  const m = target.match(
    /(?:youtu\.be\/|(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|e\/|live\/|shorts\/|watch\?.*?v=)|[?&](?:v|vi)=)([a-zA-Z0-9_-]{11})/i,
  );
  return m?.[1] ?? null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Verifies the caller is staff or actively enrolled in a batch that owns `videoId`,
 * then returns a short-lived HMAC-signed `/api/stream` URL bound ONLY to that videoId
 * and userId (never exposing the full Supabase session JWT in URL query strings).
 */
export const getStreamPlaybackUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => streamUrlSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { isOwnerEmail, mintStreamTicket, checkRateLimit } = await import(
      "@/lib/server-security.server"
    );

    checkRateLimit(`stream-ticket:${context.userId}`, 30, 60_000);

    let authorized = false;
    const { data: roles } = await (supabaseAdmin.from("user_roles") as any)
      .select("role")
      .eq("user_id", context.userId);
    if ((roles ?? []).some((r: any) => r.role === "admin" || r.role === "teacher")) {
      authorized = true;
    }

    if (!authorized) {
      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
      const email = (authUser?.user?.email ?? "").toLowerCase().trim();
      if (isOwnerEmail(email) && authUser?.user?.email_confirmed_at) {
        authorized = true;
      }
    }

    if (!authorized) {
      const pattern = `%${escapeLike(data.videoId)}%`;
      const [{ data: lectures }, { data: liveClasses }] = await Promise.all([
        (supabaseAdmin.from("lectures") as any)
          .select("batch_id, video_url")
          .ilike("video_url", pattern)
          .limit(30),
        (supabaseAdmin.from("live_classes") as any)
          .select("batch_id, youtube_url")
          .ilike("youtube_url", pattern)
          .limit(30),
      ]);

      const exactBatchIds = Array.from(
        new Set(
          [
            ...(lectures ?? []).filter((r: any) => extractYouTubeIdFromValue(r.video_url) === data.videoId),
            ...(liveClasses ?? []).filter((r: any) => extractYouTubeIdFromValue(r.youtube_url) === data.videoId),
          ]
            .map((r: any) => r.batch_id)
            .filter(Boolean),
        ),
      );

      if (exactBatchIds.length === 0) {
        throw new Error("Forbidden: This video is not authorized for streaming.");
      }

      const { data: enrollments } = await (supabaseAdmin.from("enrollments") as any)
        .select("id, expires_at")
        .eq("user_id", context.userId)
        .in("batch_id", exactBatchIds)
        .in("status", ["active", "approved"]);

      const now = Date.now();
      const hasValidEnrollment = (enrollments ?? []).some(
        (e: any) => !e.expires_at || new Date(e.expires_at).getTime() >= now,
      );

      if (!hasValidEnrollment) {
        throw new Error("Forbidden: Active non-expired batch enrollment required to stream this video.");
      }
    }

    const ticket = mintStreamTicket(context.userId, data.videoId, 1200);
    const params = new URLSearchParams({
      v: data.videoId,
      u: ticket.u,
      exp: ticket.exp,
      sig: ticket.sig,
    });
    return { url: `/api/stream?${params.toString()}` };
  });
