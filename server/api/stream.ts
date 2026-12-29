import crypto from 'node:crypto';
import { defineEventHandler, getQuery, getHeader, setResponseHeader, setResponseStatus, createError } from 'h3';
import ytdl from '@distube/ytdl-core';

// In-memory cache for resolved direct stream URLs (15 min TTL, bounded size)
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const TRUSTED_STREAM_HOSTS = new Set([
  'sarvodayadhyeta.online',
  'www.sarvodayadhyeta.online',
  'sarvodayaadhyeta.in',
  'www.sarvodayaadhyeta.in',
]);
const KNOWN_OWNER_EMAILS = new Set(['hr152830@gmail.com', 'info@sarvodayaadhyeta.in']);

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function extractYouTubeIdFromValue(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const target = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(target)) return target;
  const m = target.match(
    /(?:youtu\.be\/|(?:www\.|m\.|music\.)?youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|e\/|live\/|shorts\/|watch\?.*?v=)|[?&](?:v|vi)=)([a-zA-Z0-9_-]{11})/i,
  );
  return m?.[1] ?? null;
}

function isOwnerEmail(email: string): boolean {
  const normalized = email.toLowerCase().trim();
  if (!normalized) return false;
  if (KNOWN_OWNER_EMAILS.has(normalized)) return true;
  const envOwners = (process.env.OWNER_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return envOwners.includes(normalized);
}

function verifyOriginOrReferer(event: any): void {
  const origin = getHeader(event, 'origin');
  const referer = getHeader(event, 'referer');
  const raw = origin || referer;
  if (!raw) return;

  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const requestHost = (getHeader(event, 'host') || '').split(':')[0].toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    const allowed =
      (requestHost && host === requestHost) ||
      TRUSTED_STREAM_HOSTS.has(host) ||
      host.endsWith('.sarvodayadhyeta.online') ||
      host.endsWith('.sarvodayaadhyeta.in') ||
      (isLocal && process.env.NODE_ENV !== 'production');
    if (!allowed) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden',
        message: 'Hotlinking protected video streams is not allowed.',
      });
    }
  } catch (err: any) {
    if (err?.statusCode === 403) throw err;
    throw createError({ statusCode: 403, statusMessage: 'Forbidden', message: 'Invalid request origin.' });
  }
}

function verifyStreamTicket(videoId: string, userId: string, expStr: string, sig: string): boolean {
  const seed = process.env.STREAM_SIGNING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!seed || !userId || !expStr || !sig || !/^\d+$/.test(expStr)) return false;
  const expSec = Number(expStr);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(expSec) || expSec < nowSec || expSec > nowSec + 3600) return false;
  const key = crypto.createHmac('sha256', seed).update('sarvodaya-stream-ticket-v1').digest();
  const expected = crypto.createHmac('sha256', key).update(`${videoId}:${userId}:${expStr}`).digest('base64url');
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // IPv4 private / loopback / link-local / CGNAT
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  // IPv6 loopback / unique-local / link-local / IPv4-mapped
  if (host.includes(':')) {
    if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80') || host.startsWith('::ffff:')) {
      return true;
    }
  }
  return false;
}

function assertSafeStreamUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'Bad Gateway', message: 'Invalid upstream stream URL.' });
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || isPrivateOrBlockedHost(parsed.hostname)) {
    throw createError({ statusCode: 502, statusMessage: 'Bad Gateway', message: 'Blocked unsafe upstream stream target.' });
  }
  return parsed.toString();
}

async function fetchSafeUpstream(rawUrl: string, headers: Record<string, string>, maxRedirects = 3): Promise<Response> {
  let currentUrl = assertSafeStreamUrl(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetch(currentUrl, { headers, redirect: 'manual' });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === maxRedirects) {
        throw createError({ statusCode: 502, statusMessage: 'Bad Gateway', message: 'Too many upstream redirects.' });
      }
      currentUrl = assertSafeStreamUrl(new URL(location, currentUrl).toString());
      continue;
    }
    return res;
  }
  throw createError({ statusCode: 502, statusMessage: 'Bad Gateway', message: 'Upstream redirect limit reached.' });
}

const PUBLIC_RESOLVERS = [
  'https://pipedapi.kavin.rocks',
  'https://api.piped.privacy.com.de',
  'https://piped-api.garudalinux.org',
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://yewtu.be',
];

type ResolvedProxyTarget = { url: string; isHls: boolean; timestamp: number };
const resolvedCache = new Map<string, ResolvedProxyTarget>();

function setResolvedCache(videoId: string, entry: ResolvedProxyTarget) {
  if (resolvedCache.size >= MAX_CACHE_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of resolvedCache) {
      if (now - v.timestamp > CACHE_TTL_MS) resolvedCache.delete(k);
    }
    if (resolvedCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = resolvedCache.keys().next().value;
      if (oldestKey) resolvedCache.delete(oldestKey);
    }
  }
  resolvedCache.set(videoId, entry);
}

async function verifyStreamAuthorization(event: any, videoId: string): Promise<void> {
  const query = getQuery(event);
  const ticketUser = typeof query.u === 'string' ? query.u.trim() : '';
  const ticketExp = typeof query.exp === 'string' ? query.exp.trim() : '';
  const ticketSig = typeof query.sig === 'string' ? query.sig.trim() : '';

  // Preferred: short-lived HMAC-signed ticket bound to (videoId, userId, exp)
  if (ticketUser && ticketExp && ticketSig) {
    if (!verifyStreamTicket(videoId, ticketUser, ticketExp, ticketSig)) {
      throw createError({
        statusCode: 401,
        statusMessage: 'Unauthorized',
        message: 'Invalid or expired stream ticket.',
      });
    }
    return;
  }

  // Fallback: Authorization Bearer JWT (never accept raw session JWT in query string)
  const authHeader = getHeader(event, 'authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token || token.split('.').length !== 3) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Authentication required to stream protected lecture videos.',
    });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: 'Stream authorization service is not configured.',
    });
  }

  const { createClient } = await import('@supabase/supabase-js');
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });

  const { data: userRes, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !userRes?.user?.id) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Invalid or expired session token.',
    });
  }
  const userId = userRes.user.id;

  // Admins, teachers, and confirmed owners may stream all platform videos
  const { data: roles } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);
  const isStaff = (roles ?? []).some((r: any) => r.role === 'admin' || r.role === 'teacher');
  const email = (userRes.user.email || '').toLowerCase().trim();
  const isOwner = isOwnerEmail(email) && Boolean(userRes.user.email_confirmed_at);
  if (isStaff || isOwner) return;

  // Escape SQL LIKE wildcards (%, _, \) AND verify exact extracted 11-char YouTube ID match
  const pattern = `%${escapeLike(videoId)}%`;
  const [{ data: lectures }, { data: liveClasses }] = await Promise.all([
    admin.from('lectures').select('batch_id, video_url').ilike('video_url', pattern).limit(30),
    admin.from('live_classes').select('batch_id, youtube_url').ilike('youtube_url', pattern).limit(30),
  ]);

  const batchIds = Array.from(
    new Set(
      [
        ...(lectures ?? []).filter((r: any) => extractYouTubeIdFromValue(r.video_url) === videoId),
        ...(liveClasses ?? []).filter((r: any) => extractYouTubeIdFromValue(r.youtube_url) === videoId),
      ]
        .map((r: any) => r.batch_id)
        .filter(Boolean),
    ),
  );

  if (batchIds.length === 0) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'This video is not authorized for streaming via this endpoint.',
    });
  }

  const { data: enrollments } = await admin
    .from('enrollments')
    .select('id, expires_at')
    .eq('user_id', userId)
    .in('batch_id', batchIds)
    .in('status', ['active', 'approved']);

  const now = Date.now();
  const hasValidEnrollment = (enrollments ?? []).some(
    (e: any) => !e.expires_at || new Date(e.expires_at).getTime() >= now,
  );

  if (!hasValidEnrollment) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'Active non-expired batch enrollment required to stream this video.',
    });
  }
}

async function resolveDirectStreamUrl(videoId: string): Promise<ResolvedProxyTarget | null> {
  // 1. Check cache first
  const cached = resolvedCache.get(videoId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached;
  }

  // 2. Try @distube/ytdl-core with modern browser headers
  try {
    const info = await ytdl.getInfo(`https://www.youtube.com/watch?v=${videoId}`, {
      requestOptions: {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      },
    });

    // Prefer HLS for live broadcasts, or progressive mp4 with both audio & video for recorded lectures
    const isLiveContent = Boolean(info.videoDetails?.isLiveContent && info.formats?.some((f) => f.isHLS));
    if (isLiveContent) {
      const hlsFormat = info.formats.find((f) => f.isHLS && f.url);
      if (hlsFormat?.url) {
        const entry = { url: hlsFormat.url, isHls: true, timestamp: Date.now() };
        setResolvedCache(videoId, entry);
        return entry;
      }
    }

    const format = ytdl.chooseFormat(info.formats, {
      quality: 'highestvideo',
      filter: (f) => Boolean(f.hasAudio && f.hasVideo && (f.container === 'mp4' || f.mimeType?.includes('mp4'))),
    }) || ytdl.chooseFormat(info.formats, { filter: 'audioandvideo' });

    if (format?.url) {
      const entry = { url: format.url, isHls: Boolean(format.isHLS), timestamp: Date.now() };
      setResolvedCache(videoId, entry);
      return entry;
    }

    const anyHls = info.formats.find((f) => f.isHLS && f.url);
    if (anyHls?.url) {
      const entry = { url: anyHls.url, isHls: true, timestamp: Date.now() };
      setResolvedCache(videoId, entry);
      return entry;
    }
  } catch (err: any) {
    console.warn(`[API /api/stream] ytdl-core resolution error for ${videoId}:`, err?.message || err);
  }

  // 3. Fallback: Race public instance mirrors with short timeout
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  const mirrorPromises = PUBLIC_RESOLVERS.map(async (base): Promise<ResolvedProxyTarget> => {
    const isPiped = base.includes('piped');
    const endpoint = isPiped ? `${base}/streams/${videoId}` : `${base}/api/v1/videos/${videoId}`;
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'SarvodayaStreamProxy/1.0' },
    });
    if (!res.ok) throw new Error(`Mirror ${base} responded ${res.status}`);
    const data = await res.json();
    if (isPiped) {
      if (data.livestream && data.hls && typeof data.hls === 'string') {
        return { url: data.hls, isHls: true, timestamp: Date.now() };
      }
      const mp4 = data.videoStreams?.find((s: any) => !s.videoOnly && (s.mimeType?.includes('mp4') || s.format === 'mp4'));
      if (mp4?.url) return { url: mp4.url as string, isHls: false, timestamp: Date.now() };
      if (data.hls && typeof data.hls === 'string') return { url: data.hls as string, isHls: true, timestamp: Date.now() };
    } else {
      if (data.liveNow && data.hlsUrl) {
        return { url: data.hlsUrl as string, isHls: true, timestamp: Date.now() };
      }
      const mp4 = data.formatStreams?.find((s: any) => s.container === 'mp4' && s.url);
      if (mp4?.url) return { url: mp4.url as string, isHls: false, timestamp: Date.now() };
      if (data.hlsUrl) return { url: data.hlsUrl as string, isHls: true, timestamp: Date.now() };
    }
    throw new Error(`No stream found on ${base}`);
  });

  try {
    const resolved = await Promise.any(mirrorPromises);
    clearTimeout(timer);
    if (resolved) {
      setResolvedCache(videoId, resolved);
      return resolved;
    }
  } catch {
    clearTimeout(timer);
  }

  return null;
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const rawV = (query.v as string) || '';

  // Extract 11-char video ID if a full URL was passed
  let videoId = rawV.trim();
  if (videoId.includes('youtube.com/') || videoId.includes('youtube-nocookie.com/') || videoId.includes('youtu.be/')) {
    const match = videoId.match(/(?:v=|\/embed\/|\/watch\?v=|\/live\/|\/shorts\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (match) videoId = match[1];
  }

  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'A valid 11-character YouTube video ID is required (?v=...).',
    });
  }

  // Reject cross-origin hotlinking attempts
  verifyOriginOrReferer(event);

  // Enforce authenticated + actively enrolled batch access before resolving/proxying video
  await verifyStreamAuthorization(event, videoId);

  // Resolve target stream URL
  const target = await resolveDirectStreamUrl(videoId);
  if (!target) {
    throw createError({
      statusCode: 502,
      statusMessage: 'Stream Unavailable',
      message: 'Unable to extract direct stream for this video. Use fallback player.',
    });
  }

  // Handle HTTP Range header for seeking & buffering
  const rangeHeader = getHeader(event, 'range');
  const upstreamHeaders: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    Accept: '*/*',
    Connection: 'keep-alive',
  };

  if (rangeHeader && !target.isHls) {
    upstreamHeaders['Range'] = rangeHeader;
  }

  try {
    const upstreamRes = await fetchSafeUpstream(target.url, upstreamHeaders);

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      throw createError({
        statusCode: upstreamRes.status,
        statusMessage: 'Upstream CDN Error',
        message: `Upstream streaming server returned ${upstreamRes.status}`,
      });
    }

    // Set streaming headers
    const status = upstreamRes.status === 206 ? 206 : 200;
    setResponseStatus(event, status);

    const contentType = target.isHls
      ? 'application/vnd.apple.mpegurl'
      : upstreamRes.headers.get('content-type') || 'video/mp4';
    setResponseHeader(event, 'Content-Type', contentType);
    setResponseHeader(event, 'Accept-Ranges', 'bytes');
    setResponseHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    setResponseHeader(event, 'Content-Disposition', 'inline');
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff');
    setResponseHeader(event, 'X-Download-Options', 'noopen');
    setResponseHeader(event, 'X-Frame-Options', 'DENY');
    setResponseHeader(event, 'Referrer-Policy', 'no-referrer');

    const contentLength = upstreamRes.headers.get('content-length');
    if (contentLength) setResponseHeader(event, 'Content-Length', contentLength);

    const contentRange = upstreamRes.headers.get('content-range');
    if (contentRange) setResponseHeader(event, 'Content-Range', contentRange);

    return upstreamRes.body;
  } catch (err: any) {
    console.error(`[API /api/stream] Error streaming chunk for ${videoId}:`, err?.message || err);
    throw createError({
      statusCode: err?.statusCode || 500,
      statusMessage: 'Streaming Error',
      message: 'Failed to proxy video stream.',
    });
  }
});
