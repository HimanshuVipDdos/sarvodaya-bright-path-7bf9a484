import { defineEventHandler, getQuery, getHeader, setResponseHeader, setResponseStatus, createError } from 'h3';
import ytdl from '@distube/ytdl-core';

// In-memory cache for resolved direct stream URLs (15 min TTL, bounded size)
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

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
  const authHeader = getHeader(event, 'authorization') || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : typeof query.t === 'string'
      ? query.t.trim()
      : '';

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

  // Admins and teachers may stream all platform videos
  const { data: roles } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);
  const isStaff = (roles ?? []).some((r: any) => r.role === 'admin' || r.role === 'teacher');
  const email = (userRes.user.email || '').toLowerCase().trim();
  const isOwner = ['hr152830@gmail.com', 'info@sarvodayaadhyeta.in'].includes(email);
  if (isStaff || isOwner) return;

  // Otherwise require active enrollment in a batch that owns this videoId
  const [{ data: lectures }, { data: liveClasses }] = await Promise.all([
    admin.from('lectures').select('batch_id, video_url').ilike('video_url', `%${videoId}%`).limit(20),
    admin.from('live_classes').select('batch_id, youtube_url').ilike('youtube_url', `%${videoId}%`).limit(20),
  ]);

  const batchIds = Array.from(
    new Set(
      [...(lectures ?? []), ...(liveClasses ?? [])]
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

  const { data: enrollment } = await admin
    .from('enrollments')
    .select('id')
    .eq('user_id', userId)
    .in('batch_id', batchIds)
    .in('status', ['active', 'approved'])
    .limit(1)
    .maybeSingle();

  if (!enrollment?.id) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'Active batch enrollment required to stream this video.',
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
    const upstreamRes = await fetch(target.url, {
      headers: upstreamHeaders,
    });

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
