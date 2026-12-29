/**
 * Shared client/server-safe security helpers (no secrets, no Node builtins).
 */

export const ALLOWED_REDIRECT_HOSTS = new Set([
  "sarvodayadhyeta.online",
  "www.sarvodayadhyeta.online",
  "sarvodayaadhyeta.in",
  "www.sarvodayaadhyeta.in",
]);

function isLocalHostAllowed(): boolean {
  if (typeof process !== "undefined" && process.env?.NODE_ENV === "production") {
    return false;
  }
  if (typeof window !== "undefined" && window.location?.hostname) {
    const h = window.location.hostname.toLowerCase();
    return h === "localhost" || h === "127.0.0.1";
  }
  return true;
}

export const ALLOWED_YOUTUBE_ORIGINS = new Set([
  "https://www.youtube.com",
  "https://www.youtube-nocookie.com",
  "https://youtube.com",
]);

export const DEFAULT_RESET_REDIRECT = "https://www.sarvodayadhyeta.online/reset-password";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeXml(value: unknown): string {
  return escapeHtml(value);
}

export function isValidYouTubeId(id: string | null | undefined): boolean {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(id.trim());
}

export function isSafeHttpUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Prevents Open Redirect / password-reset token hijacking by allowing only
 * same-brand origins (plus localhost for development and configured SITE_URL).
 */
export function sanitizeRedirectTo(
  rawUrl: string | undefined | null,
  fallbackUrl: string = DEFAULT_RESET_REDIRECT,
  extraAllowedHosts?: string[],
): string {
  if (!rawUrl || typeof rawUrl !== "string") return fallbackUrl;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return fallbackUrl;
    }
    if (parsed.username || parsed.password) {
      return fallbackUrl;
    }
    if (parsed.username || parsed.password) {
      return fallbackUrl;
    }
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === "localhost" || host === "127.0.0.1";
    if (isLocal && !isLocalHostAllowed()) {
      return fallbackUrl;
    }
    if (!isLocal && parsed.protocol !== "https:") {
      return fallbackUrl;
    }
    const isAllowed =
      isLocal ||
      ALLOWED_REDIRECT_HOSTS.has(host) ||
      host.endsWith(".sarvodayadhyeta.online") ||
      host.endsWith(".sarvodayaadhyeta.in") ||
      Boolean(extraAllowedHosts?.some((h) => h.toLowerCase() === host));

    if (!isAllowed) {
      return fallbackUrl;
    }
    return parsed.toString();
  } catch {
    return fallbackUrl;
  }
}
