import crypto from "node:crypto";

export const KNOWN_OWNER_EMAILS = [
  "hr152830@gmail.com",
  "info@sarvodayaadhyeta.in",
];

const TRUSTED_REDIRECT_HOSTS = new Set([
  "sarvodayadhyeta.online",
  "www.sarvodayadhyeta.online",
  "sarvodayaadhyeta.in",
  "www.sarvodayaadhyeta.in",
  "localhost",
  "127.0.0.1",
]);

const DEFAULT_REDIRECT_URL = "https://www.sarvodayadhyeta.online/reset-password";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Allows password-reset and auth redirects only to trusted Sarvodaya origins
 * (or localhost during local development). Prevents open-redirect token theft.
 */
export function sanitizeRedirectUrl(
  rawUrl: string | undefined | null,
  fallback = DEFAULT_REDIRECT_URL,
): string {
  if (!rawUrl || !rawUrl.trim()) return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1";
    if (!isLocal && parsed.protocol !== "https:") return fallback;
    if (isLocal && parsed.protocol !== "http:" && parsed.protocol !== "https:") return fallback;
    if (TRUSTED_REDIRECT_HOSTS.has(host)) return parsed.toString();
    return fallback;
  } catch {
    return fallback;
  }
}

export function isOwnerEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const normalized = email.toLowerCase().trim();
  const envOwners = (process.env.OWNER_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return KNOWN_OWNER_EMAILS.includes(normalized) || envOwners.includes(normalized);
}

/**
 * Verifies the caller has admin privileges via has_role RPC, user_roles table,
 * or configured owner email. Always fails closed.
 */
export async function requireAdminRole(context: { userId: string; supabase: any }) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  let isAuthorized = false;
  let callerEmail = "";
  let isOwner = false;

  try {
    const { data: isAdminRpc } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdminRpc) isAuthorized = true;
  } catch {
    // ignore and check authoritative table below
  }

  if (!isAuthorized) {
    const { data: roleRow } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (roleRow) isAuthorized = true;
  }

  try {
    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    callerEmail = (authUser.user?.email ?? "").toLowerCase().trim();
    if (isOwnerEmail(callerEmail)) {
      isAuthorized = true;
      isOwner = true;
    }
  } catch {
    // ignore lookup error
  }

  if (!isAuthorized) {
    throw new Error("Forbidden: Administrator access required.");
  }

  return { supabaseAdmin, callerEmail, isOwner };
}

/**
 * Verifies the caller has either admin or teacher privileges.
 */
export async function requireAdminOrTeacherRole(context: { userId: string; supabase: any }) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: roles } = await (supabaseAdmin.from("user_roles") as any)
    .select("role")
    .eq("user_id", context.userId);

  const roleList = (roles ?? []).map((r: any) => String(r.role));
  let isAdmin = roleList.includes("admin");
  const isTeacher = roleList.includes("teacher");
  let callerEmail = "";
  let isOwner = false;

  try {
    const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    callerEmail = (authUser.user?.email ?? "").toLowerCase().trim();
    if (isOwnerEmail(callerEmail)) {
      isAdmin = true;
      isOwner = true;
    }
  } catch {
    // ignore
  }

  if (!isAdmin && !isTeacher) {
    throw new Error("Forbidden: Staff access required.");
  }

  return { supabaseAdmin, callerEmail, isAdmin, isTeacher, isOwner };
}

// Bounded in-memory rate limiter with automatic pruning to avoid memory exhaustion.
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const MAX_BUCKETS = 10_000;

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): void {
  const now = Date.now();

  if (rateBuckets.size > MAX_BUCKETS) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
    // If still full, evict oldest insertion entries
    if (rateBuckets.size > MAX_BUCKETS) {
      let toDrop = Math.floor(MAX_BUCKETS * 0.2);
      for (const k of rateBuckets.keys()) {
        rateBuckets.delete(k);
        if (--toDrop <= 0) break;
      }
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  existing.count += 1;
  if (existing.count > maxRequests) {
    throw new Error("Too many requests. Please wait a moment and try again.");
  }
}

export function generateSecureOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
