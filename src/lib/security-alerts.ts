const DEVICE_ID_KEY = "sarvodaya_device_id";
const KNOWN_DEVICES_KEY = "sarvodaya_known_devices";

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return "unknown_device";
  }
}

export function getDeviceSummary(): string {
  if (typeof navigator === "undefined") return "Unknown Device";
  const ua = navigator.userAgent || "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
      ? "Chrome"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad|iPod/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Device";
  return `${browser} on ${os}`;
}

function readKnownDevices(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(KNOWN_DEVICES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeKnownDevices(map: Record<string, string[]>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KNOWN_DEVICES_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function isTrustedDevice(userId: string): boolean {
  if (!userId) return false;
  const deviceId = getOrCreateDeviceId();
  const known = readKnownDevices()[userId] ?? [];
  return known.includes(deviceId);
}

export function markDeviceTrusted(userId: string): void {
  if (!userId) return;
  const deviceId = getOrCreateDeviceId();
  const map = readKnownDevices();
  const list = new Set(map[userId] ?? []);
  list.add(deviceId);
  map[userId] = Array.from(list);
  writeKnownDevices(map);
}

/**
 * Quota-safe check:
 * - Returns `false` if this device is already trusted for `userId` (skip Resend email).
 * - Returns `true` for a new/different device (send alert email) and marks it trusted.
 */
export function shouldSendLoginAlert(userId: string): boolean {
  if (!userId) return false;
  if (isTrustedDevice(userId)) return false;
  markDeviceTrusted(userId);
  return true;
}

function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildSecurityAlertHtml(opts: {
  event: "new_device_login" | "password_changed";
  email: string;
  device: string;
  location?: string;
  ip?: string;
}): string {
  const safeEmail = escapeHtml(opts.email);
  const safeDevice = escapeHtml(opts.device);
  const safeLocation = escapeHtml(opts.location || "Unknown");
  const safeIp = opts.ip ? escapeHtml(opts.ip) : "";
  const timeIst = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const heading =
    opts.event === "password_changed"
      ? "Password Changed Alert"
      : "New Device Login Detected";
  const subtitle =
    opts.event === "password_changed"
      ? "Your Sarvodaya Adhyeta account password was just changed."
      : "A new sign-in was detected on your Sarvodaya Adhyeta account from an unrecognized device.";

  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:18px 22px;">
        <h2 style="margin:0;font-size:18px;">${heading}</h2>
      </div>
      <div style="padding:20px 22px;color:#1e293b;font-size:14px;line-height:1.5;">
        <p style="margin-top:0;">${subtitle}</p>
        <table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:8px;margin:14px 0;">
          <tr><td style="padding:8px 12px;color:#64748b;width:110px;">Account</td><td style="padding:8px 12px;font-weight:bold;">${safeEmail}</td></tr>
          <tr><td style="padding:8px 12px;color:#64748b;">Device</td><td style="padding:8px 12px;">${safeDevice}</td></tr>
          <tr><td style="padding:8px 12px;color:#64748b;">Location</td><td style="padding:8px 12px;">${safeLocation}</td></tr>
          ${safeIp ? `<tr><td style="padding:8px 12px;color:#64748b;">IP Address</td><td style="padding:8px 12px;">${safeIp}</td></tr>` : ""}
          <tr><td style="padding:8px 12px;color:#64748b;">Time (IST)</td><td style="padding:8px 12px;">${timeIst}</td></tr>
        </table>
        <p style="color:#b91c1c;font-weight:bold;margin-bottom:0;">
          If this was not you, reset your password immediately and contact info.vertexsupport@gmail.com.
        </p>
      </div>
    </div>
  `.trim();
}
