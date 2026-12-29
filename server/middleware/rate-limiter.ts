import { defineEventHandler, createError, getHeader } from 'h3';

// Bounded in-memory rate store with periodic stale-entry pruning
const rateLimitStore = new Map<string, { count: number; timestamp: number }>();

const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_GENERAL_REQUESTS = 120;
const MAX_SERVER_FN_REQUESTS = 180;
const MAX_STREAM_REQUESTS = 240;
const MAX_STORE_SIZE = 10_000;

function pruneStore(now: number) {
  if (rateLimitStore.size < MAX_STORE_SIZE) return;
  for (const [key, value] of rateLimitStore) {
    if (now - value.timestamp > WINDOW_MS) {
      rateLimitStore.delete(key);
    }
  }
  if (rateLimitStore.size >= MAX_STORE_SIZE) {
    let drop = Math.floor(MAX_STORE_SIZE * 0.2);
    for (const key of rateLimitStore.keys()) {
      rateLimitStore.delete(key);
      if (--drop <= 0) break;
    }
  }
}

export default defineEventHandler((event) => {
  // Vercel injects x-vercel-forwarded-for which cannot be spoofed by clients.
  const ip =
    getHeader(event, 'x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
    getHeader(event, 'x-real-ip')?.trim() ||
    getHeader(event, 'x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown';

  const path = event.path || '/';
  // Ignore internal nitro build endpoints and hashed static assets
  if (path.startsWith('/_nitro') || path.startsWith('/assets/')) {
    return;
  }

  let bucket = 'general';
  let maxRequests = MAX_GENERAL_REQUESTS;
  if (path.startsWith('/_server')) {
    bucket = 'server';
    maxRequests = MAX_SERVER_FN_REQUESTS;
  } else if (path.startsWith('/api/stream')) {
    bucket = 'stream';
    maxRequests = MAX_STREAM_REQUESTS;
  }

  const key = `${bucket}:${ip}`;
  const now = Date.now();
  pruneStore(now);

  const record = rateLimitStore.get(key);
  if (!record || now - record.timestamp > WINDOW_MS) {
    rateLimitStore.set(key, { count: 1, timestamp: now });
  } else {
    record.count++;
    if (record.count > maxRequests) {
      throw createError({
        statusCode: 429,
        statusMessage: 'Too Many Requests',
        message: 'You have been temporarily blocked for exceeding the rate limit.',
      });
    }
  }
});
