import { useState, useRef, useEffect, useCallback, useMemo, type RefObject } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Minimize,
  MessageCircle,
  RotateCcw,
  RotateCw,
  Check,
  Zap,
  Settings,
  X,
} from "lucide-react";
import { toast } from "sonner";
import Hls from "hls.js";
import { useVideoFullscreen } from "@/hooks/use-video-fullscreen";
import { cn, getStorageUrl } from "@/lib/utils";
import { resolveVideoStream, type ResolvedStream } from "@/lib/stream-resolver";
import { supabase } from "@/integrations/supabase/client";
import { isSafeHttpUrl } from "@/lib/url-safety";
import { useDevToolsGuard, DevToolsSecurityOverlay, DynamicWatermark } from "./video-security";

const ALLOWED_YT_ORIGINS = new Set([
  "https://www.youtube.com",
  "https://www.youtube-nocookie.com",
  "https://youtube.com",
]);

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/gi, '"')
    .replace(/&#34;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

export function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  let target = decodeHtmlEntities(url.trim());

  // Direct 11-character video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(target)) {
    return target;
  }

  // Extract from iframe src if iframe snippet was pasted
  const iframeMatch = target.match(/src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1]) {
    target = iframeMatch[1].trim();
  }

  // Comprehensive regex matching all standard YouTube & SpoilShield formats:
  const patterns = [
    /(?:youtu\.be\/|(?:www\.|m\.|music\.|[a-zA-Z0-9_-]+\.)?youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|e\/|live\/|shorts\/))([a-zA-Z0-9_-]{11})/i,
    /studio\.youtube\.com\/video\/([a-zA-Z0-9_-]{11})/i,
    /(?:[a-zA-Z0-9_-]+\.)?spoilshield\.com\/(?:v\/|embed\/|video\/|watch\?v=)?([a-zA-Z0-9_-]{11})/i,
    /[?&](?:v|vi)=([a-zA-Z0-9_-]{11})/i,
    /(?:[a-zA-Z0-9_-]+\.)?youtube(?:-nocookie)?\.com\/.*[?&](?:v|vi)=([a-zA-Z0-9_-]{11})/i,
    /(?:[a-zA-Z0-9_-]+\.)?spoilshield\.com\/.*[?&]v=([a-zA-Z0-9_-]{11})/i,
    /\/([a-zA-Z0-9_-]{11})(?:[?#&/]|$)/,
  ];

  for (const pat of patterns) {
    const m = target.match(pat);
    if (m && m[1] && m[1].length === 11) {
      return m[1];
    }
  }

  // Fallback URL parser for queries with multiple parameters
  try {
    const parsed = new URL(target.startsWith("http") ? target : `https://${target}`);
    const v = parsed.searchParams.get("v") || parsed.searchParams.get("vi");
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) {
      return v;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    for (const part of parts) {
      if (/^[a-zA-Z0-9_-]{11}$/.test(part)) {
        return part;
      }
    }
  } catch {
    // ignore
  }

  return null;
}

/**
 * Normalizes any pasted video input (raw YouTube URL, YouTube <iframe> embed snippet,
 * HTML-encoded iframe, YouTube Live/Shorts/Studio link, or Google Drive share link)
 * into a clean, directly playable URL for database storage & playback.
 */
export function normalizeVideoUrl(raw: string): string {
  if (!raw || !raw.trim()) return "";
  let target = decodeHtmlEntities(raw.trim());

  const iframeMatch = target.match(/<iframe[^>]*\bsrc=["']([^"']+)["']/i) || target.match(/src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1]) {
    target = iframeMatch[1].trim();
  }

  const ytId = extractYouTubeId(target);
  if (ytId) {
    return `https://www.youtube.com/watch?v=${ytId}`;
  }

  const driveMatch = target.match(/drive\.google\.com\/file\/d\/([^\/\?&#]+)/i) || target.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }

  return target;
}

export function isSpoilShieldLink(url: string): boolean {
  if (!url || typeof url !== "string") return false;
  return /(?:[a-zA-Z0-9_-]+\.)?spoilshield\.com/i.test(url);
}

export function extractVideoTitleFromUrl(url: string): string | null {
  if (!url || typeof url !== "string") return null;
  try {
    const target = url.trim();
    const parsed = new URL(target.startsWith("http") ? target : `https://${target}`);
    const title = parsed.searchParams.get("title");
    if (title && title.trim()) {
      return decodeURIComponent(title.trim());
    }
  } catch {
    const m = url.match(/[?&]title=([^&#]+)/i);
    if (m && m[1]) {
      try {
        return decodeURIComponent(m[1].replace(/\+/g, " ").trim());
      } catch {
        return m[1].trim();
      }
    }
  }
  return null;
}

export function extractStartTimeFromUrl(url: string): number {
  if (!url || typeof url !== "string") return 0;
  try {
    const target = url.trim();
    const parsed = new URL(target.startsWith("http") ? target : `https://${target}`);
    const start = parsed.searchParams.get("start") || parsed.searchParams.get("t");
    if (start) {
      if (/^\d+$/.test(start)) {
        return parseInt(start, 10);
      }
      const match = start.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
      if (match) {
        const h = parseInt(match[1] || "0", 10);
        const m = parseInt(match[2] || "0", 10);
        const s = parseInt(match[3] || "0", 10);
        return h * 3600 + m * 60 + s;
      }
    }
  } catch {
    const m = url.match(/[?&](?:start|t)=([^&#]+)/i);
    if (m && m[1]) {
      const val = m[1];
      if (/^\d+$/.test(val)) return parseInt(val, 10);
    }
  }
  return 0;
}

export function extractEndTimeFromUrl(url: string): number {
  if (!url) return 0;
  try {
    const target = decodeHtmlEntities(url.trim());
    const parsed = new URL(target.startsWith("http") ? target : `https://${target}`);
    const end = parsed.searchParams.get("end");
    if (end) {
      if (/^\d+$/.test(end)) {
        return parseInt(end, 10);
      }
      const match = end.match(/(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
      if (match) {
        const h = parseInt(match[1] || "0", 10);
        const m = parseInt(match[2] || "0", 10);
        const s = parseInt(match[3] || "0", 10);
        return h * 3600 + m * 60 + s;
      }
    }
  } catch {
    const m = url.match(/[?&]end=([^&#]+)/i);
    if (m && m[1] && /^\d+$/.test(m[1])) return parseInt(m[1], 10);
  }
  return 0;
}

export function getEmbedableSource(url: string): {
  type: "youtube" | "drive" | "video";
  embedUrl: string;
  rawUrl: string;
  videoId?: string;
  startTime?: number;
  endTime?: number;
  extractedTitle?: string;
  isSpoilShield?: boolean;
} | null {
  if (!url || !url.trim()) return null;
  let target = decodeHtmlEntities(url.trim());

  // Extract src if iframe string
  const iframeMatch = target.match(/src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1]) {
    target = iframeMatch[1].trim();
  }

  // Reject unparsed raw HTML tags so they never get injected into iframe src=""
  if (target.startsWith("<")) {
    return null;
  }

  // Google Drive
  const driveMatch =
    target.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,100})/i) ||
    target.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]{10,100})/i);
  if (driveMatch && driveMatch[1]) {
    return {
      type: "drive",
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      rawUrl: target,
    };
  }

  // YouTube / SpoilShield - always resolve videoId
  const ytId = extractYouTubeId(target);
  const startTime = extractStartTimeFromUrl(target);
  const endTime = extractEndTimeFromUrl(target);
  const extractedTitle = extractVideoTitleFromUrl(target) || undefined;
  const isSpoil = isSpoilShieldLink(target);

  if (ytId) {
    const startParam = startTime > 0 ? `&start=${startTime}` : "";
    const endParam = endTime > 0 ? `&end=${endTime}` : "";
    return {
      type: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?controls=0&disablekb=1&modestbranding=1&rel=0&iv_load_policy=3&cc_load_policy=0&playsinline=1&enablejsapi=1&fs=1${startParam}${endParam}`,
      rawUrl: `https://www.youtube.com/watch?v=${ytId}`,
      videoId: ytId,
      startTime: startTime > 0 ? startTime : undefined,
      endTime: endTime > 0 ? endTime : undefined,
      extractedTitle,
      isSpoilShield: isSpoil,
    };
  }

  // If input was a YouTube or SpoilShield link but could not resolve an 11-char video ID, do NOT generate an invalid embed URL
  if (target.includes("youtube.com") || target.includes("youtube-nocookie.com") || target.includes("youtu.be") || target.includes("spoilshield.com")) {
    return null;
  }

  // Bunny.net Stream embed (strict https + mediadelivery.net host check)
  try {
    const parsedBunny = new URL(target);
    const bunnyHost = parsedBunny.hostname.toLowerCase();
    if (
      parsedBunny.protocol === "https:" &&
      (bunnyHost === "iframe.mediadelivery.net" ||
        bunnyHost === "player.mediadelivery.net" ||
        bunnyHost.endsWith(".mediadelivery.net"))
    ) {
      parsedBunny.hostname = "iframe.mediadelivery.net";
      parsedBunny.pathname = parsedBunny.pathname.replace(/\/play\//i, "/embed/");
      const normalizedBunny = parsedBunny.toString();
      return {
        type: "bunny" as any,
        embedUrl: normalizedBunny,
        rawUrl: normalizedBunny,
      };
    }
  } catch {
    // not a full URL, fall through
  }

  // Direct video file (block javascript:/data:/vbscript: schemes)
  const resolved = getStorageUrl(target) || target;
  if (!isSafeHttpUrl(resolved)) {
    return null;
  }
  return {
    type: "video",
    embedUrl: resolved,
    rawUrl: resolved,
  };
}

export function getYouTubeEmbedUrl(url: string): string | null {
  const info = getEmbedableSource(url);
  return info?.type === "youtube" ? info.embedUrl : null;
}

function formatTime(seconds: number) {
  if (!isFinite(seconds) || seconds < 0) return "0:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5];

const STORAGE_KEY_SPEED = "sarvodaya_lecture_speed";
const STORAGE_KEY_VOLUME = "sarvodaya_lecture_volume";

function getStoredSpeed(): number {
  if (typeof window === "undefined") return 1;
  try {
    const val = parseFloat(localStorage.getItem(STORAGE_KEY_SPEED) || "1");
    return SPEED_OPTIONS.includes(val) ? val : 1;
  } catch {
    return 1;
  }
}

function getStoredVolume(): number {
  if (typeof window === "undefined") return 100;
  try {
    const val = parseInt(localStorage.getItem(STORAGE_KEY_VOLUME) || "100", 10);
    return !isNaN(val) && val >= 0 && val <= 100 ? val : 100;
  } catch {
    return 100;
  }
}

const QUALITY_OPTIONS = [
  { label: "1080p HD", ytQuality: "hd1080", height: 1080 },
  { label: "720p HD", ytQuality: "hd720", height: 720 },
  { label: "480p", ytQuality: "large", height: 480 },
  { label: "360p", ytQuality: "medium", height: 360 },
  { label: "240p", ytQuality: "small", height: 240 },
  { label: "Auto", ytQuality: "auto", height: -1 },
];

const STORAGE_KEY_QUALITY = "sarvodaya_lecture_quality";

function getFilteredYtQualityOptions(availableLevels?: string[] | null) {
  if (!availableLevels || availableLevels.length === 0) {
    return QUALITY_OPTIONS;
  }
  const filtered = QUALITY_OPTIONS.filter((opt) => {
    if (opt.ytQuality === "auto") return true;
    return availableLevels.includes(opt.ytQuality);
  });
  return filtered.length > 0 ? filtered : QUALITY_OPTIONS;
}

function getFilteredHtml5QualityOptions(videoHeight: number) {
  if (!videoHeight || videoHeight <= 0) return QUALITY_OPTIONS;
  const filtered = QUALITY_OPTIONS.filter((opt) => {
    if (opt.height === -1) return true; // Auto
    return opt.height <= videoHeight;
  });
  return filtered.length > 0 ? filtered : QUALITY_OPTIONS;
}

function getStoredQuality(): string {
  if (typeof window === "undefined") return "720p HD";
  try {
    return localStorage.getItem(STORAGE_KEY_QUALITY) || "720p HD";
  } catch {
    return "720p HD";
  }
}

/**
 * Real-time digital clock (e.g. "10:01") shown on top-right of player,
 * matching smartboard lecture setups.
 */
function LiveClock() {
  const [timeStr, setTimeStr] = useState("");

  useEffect(() => {
    const update = () => {
      const d = new Date();
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      setTimeStr(`${hh}:${mm}`);
    };
    update();
    const interval = setInterval(update, 10000);
    return () => clearInterval(interval);
  }, []);

  if (!timeStr) return null;
  return (
    <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/60 border border-white/15 text-[11px] font-mono font-medium text-white/90 shadow-xs">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
      {timeStr}
    </span>
  );
}

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject();
  const w = window as any;
  if (w.YT && w.YT.Player) return Promise.resolve();
  if (w.__ytApiPromise) return w.__ytApiPromise;

  w.__ytApiPromise = new Promise<void>((resolve) => {
    const existing = document.getElementById("yt-iframe-api");
    if (!existing) {
      const tag = document.createElement("script");
      tag.id = "yt-iframe-api";
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    }
    const prevHandler = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      if (typeof prevHandler === "function") prevHandler();
      resolve();
    };
    const checkInterval = setInterval(() => {
      if (w.YT && w.YT.Player) {
        clearInterval(checkInterval);
        resolve();
      }
    }, 150);
    setTimeout(() => {
      clearInterval(checkInterval);
      resolve();
    }, 4000);
  });
  return w.__ytApiPromise;
}

if (typeof window !== "undefined") {
  void loadYouTubeIframeApi();
}

/**
 * Custom YouTube Player matching the reference screenshot:
 * - Direct iframe with controls=0 (native YouTube controls can never bleed through)
 * - Top-left: Circular translucent Chat toggle button + Lecture Title + Subtitle
 * - Top-right: Digital clock (10:01)
 * - Center: Red circular Play/Pause button
 * - Bottom: Seek bar, Play/Pause, Volume, -10s Rewind, +10s Forward, Remaining time (-1:42:49), Speed (1x), Fullscreen, and tiny YouTube logo
 */
function CustomYouTubePlayer({
  videoId,
  title,
  subtitle = "IIT School",
  canShowChat,
  chatOpen,
  onChatToggle,
  isLive = false,
  scheduledAt = null,
  fullscreenTargetRef,
  initialTime = 0,
  hideTopTitleWhenNotFullscreen = false,
  onClose,
  onTimeProgress,
  sourceBadge,
  onToggleSourceMode,
  onEmbedRestricted,
  onSwitchStandard,
}: {
  videoId: string;
  title?: string;
  subtitle?: string;
  canShowChat: boolean;
  chatOpen: boolean;
  onChatToggle?: () => void;
  isLive?: boolean;
  scheduledAt?: string | null;
  fullscreenTargetRef?: RefObject<HTMLElement | null>;
  initialTime?: number;
  hideTopTitleWhenNotFullscreen?: boolean;
  onClose?: () => void;
  onTimeProgress?: (time: number) => void;
  sourceBadge?: "direct" | "youtube";
  onToggleSourceMode?: () => void;
  onEmbedRestricted?: () => void;
  onSwitchStandard?: () => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const seekbarRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytInitializedRef = useRef(false);
  const pendingPlayRef = useRef(false);
  const hideControlsTimer = useRef<number | null>(null);
  const timeTickerRef = useRef<number | null>(null);
  const seekingRef = useRef(false);
  const hasSeekedLiveRef = useRef(false);

  const targetFullscreenRef = (fullscreenTargetRef || wrapRef) as RefObject<HTMLElement | null>;
  const { isFullscreen, isPseudoFullscreen, toggleFullscreen } = useVideoFullscreen({
    containerRef: targetFullscreenRef,
    lockOrientationOnMobile: true,
  });

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => getStoredVolume());
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(() => getStoredSpeed());
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [quality, setQuality] = useState(() => getStoredQuality());
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [availableLevels, setAvailableLevels] = useState<string[] | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [seeking, setSeeking] = useState(false);
  const [seekPreview, setSeekPreview] = useState(0);
  const [showRemainingTime, setShowRemainingTime] = useState(true);
  const [embeddingDisabled, setEmbeddingDisabled] = useState(false);
  const [ytApiStalled, setYtApiStalled] = useState(false);
  const [isEnded, setIsEnded] = useState(false);

  // Reset state whenever videoId changes
  useEffect(() => {
    ytInitializedRef.current = false;
    pendingPlayRef.current = false;
    hasSeekedLiveRef.current = false;
    setReady(false);
    setPlaying(false);
    setBuffering(false);
    setHasStarted(false);
    setCurrentTime(0);
    setDuration(0);
    setEmbeddingDisabled(false);
    setYtApiStalled(false);
    setIsEnded(false);
  }, [videoId]);

  // HUD Action Feedback
  const [hud, setHud] = useState<{ id: number; text: string; icon?: React.ReactNode } | null>(null);
  const hudTimerRef = useRef<number | null>(null);

  const showHud = useCallback((text: string, icon?: React.ReactNode) => {
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    setHud({ id: Date.now(), text, icon });
    hudTimerRef.current = window.setTimeout(() => {
      setHud(null);
    }, 1100);
  }, []);

  // Hover Tooltip on Seekbar
  const [hoverTooltip, setHoverTooltip] = useState<{ visible: boolean; x: number; time: number }>({
    visible: false,
    x: 0,
    time: 0,
  });

  // Double-tap / double-click gesture feedback
  const [seekRipple, setSeekRipple] = useState<"left" | "right" | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const lastClickTimeRef = useRef(0);

  // Send postMessage command to YouTube iframe
  const sendCommand = useCallback((func: string, args: any[] = []) => {
    try {
      if (ytPlayerRef.current && typeof ytPlayerRef.current[func] === "function") {
        ytPlayerRef.current[func](...args);
      }
    } catch {}

    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func, args }),
        "https://www.youtube-nocookie.com"
      );
    } catch {}
  }, []);

  const updateAvailableLevels = useCallback(() => {
    try {
      if (ytPlayerRef.current && typeof ytPlayerRef.current.getAvailableQualityLevels === "function") {
        const levels = ytPlayerRef.current.getAvailableQualityLevels();
        if (Array.isArray(levels) && levels.length > 0) {
          setAvailableLevels((prev) => {
            if (!prev || prev.length !== levels.length || prev.some((l, i) => l !== levels[i])) {
              return levels;
            }
            return prev;
          });
        }
      }
    } catch {}
  }, []);

  const activeQualityOptions = useMemo(() => {
    return getFilteredYtQualityOptions(availableLevels);
  }, [availableLevels]);

  const maxAvailableOption = useMemo(() => {
    return activeQualityOptions.find((o) => o.height > 0);
  }, [activeQualityOptions]);

  const handleDevToolsDetected = useCallback(() => {
    sendCommand("pauseVideo", []);
    setPlaying(false);
  }, [sendCommand]);

  // Anti-piracy & DevTools guard
  const { isDevToolsOpen, handleContextMenu } = useDevToolsGuard({
    onDevToolsDetected: handleDevToolsDetected,
  });

  // Automatically clamp stored quality if video does not support 1080p (e.g. max is 720p HD)
  useEffect(() => {
    if (maxAvailableOption && quality !== "Auto") {
      const match = activeQualityOptions.find((o) => o.label === quality);
      if (!match) {
        setQuality(maxAvailableOption.label);
      }
    }
  }, [activeQualityOptions, maxAvailableOption, quality]);

  const handleSeekFromPointer = (clientX: number, commit = false) => {
    if (!seekbarRef.current) return;
    const rect = seekbarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const target = duration > 0 ? pct * duration : 0;
    setSeekPreview(target);
    setCurrentTime(target);
    if (commit) {
      sendCommand("seekTo", [target, true]);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    seekingRef.current = true;
    setSeeking(true);
    handleSeekFromPointer(e.clientX, false);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (seekingRef.current) {
      handleSeekFromPointer(e.clientX, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (seekingRef.current) {
      seekingRef.current = false;
      setSeeking(false);
      handleSeekFromPointer(e.clientX, true);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const volumeRef = useRef(volume);
  const rateRef = useRef(rate);
  const onEmbedRestrictedRef = useRef(onEmbedRestricted);
  useEffect(() => { volumeRef.current = volume; }, [volume]);
  useEffect(() => { rateRef.current = rate; }, [rate]);
  useEffect(() => { onEmbedRestrictedRef.current = onEmbedRestricted; }, [onEmbedRestricted]);

  // Listen for YouTube postMessage events (onReady, infoDelivery, stateChange, onError)
  useEffect(() => {
    const handleMsg = (e: MessageEvent) => {
      if (!ALLOWED_YT_ORIGINS.has(e.origin)) return;
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (!d) return;

        if (d.event === "onReady" || d.event === "ready") {
          setReady(true);
          setYtApiStalled(false);
          try {
            iframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({ event: "listening" }),
              "https://www.youtube-nocookie.com",
            );
          } catch {}
          if (pendingPlayRef.current) {
            pendingPlayRef.current = false;
            sendCommand("playVideo");
          }
        }

        if (d.event === "infoDelivery" && d.info) {
          setReady(true);
          setYtApiStalled(false);
          if (typeof d.info.currentTime === "number" && !seekingRef.current) {
            setCurrentTime(d.info.currentTime);
          }
          if (typeof d.info.duration === "number" && d.info.duration > 0) {
            setDuration(d.info.duration);
          }
          if (typeof d.info.playerState === "number") {
            // 1 = playing, 2 = paused, 0 = ended, 3 = buffering
            const isP = d.info.playerState === 1;
            setPlaying(isP);
            setBuffering(d.info.playerState === 3);
            if (isP) {
              setReady(true);
              setHasStarted(true);
              setIsEnded(false);
              pendingPlayRef.current = false;
            } else if (d.info.playerState === 0) {
              setIsEnded(true);
            }
          }
        }

        if (d.event === "onError") {
          const errCode = typeof d.info === "number" ? d.info : typeof d.data === "number" ? d.data : null;
          if (errCode !== null && [2, 5, 100, 101, 150, 153].includes(errCode)) {
            setEmbeddingDisabled(true);
            onEmbedRestrictedRef.current?.();
          }
        }
      } catch {}
    };

    window.addEventListener("message", handleMsg);
    return () => window.removeEventListener("message", handleMsg);
  }, [sendCommand]);

  const initYTPlayer = useCallback(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: "listening" }),
        "https://www.youtube-nocookie.com",
      );
    } catch {}

    const w = typeof window !== "undefined" ? (window as any) : null;
    if (ytInitializedRef.current || !w || !w.YT || !w.YT.Player || !iframeRef.current) {
      return;
    }

    ytInitializedRef.current = true;
    try {
      ytPlayerRef.current = new w.YT.Player(iframeRef.current, {
        events: {
          onReady: (e: any) => {
            setReady(true);
            setYtApiStalled(false);
            try {
              e.target.setVolume?.(volumeRef.current);
              if (rateRef.current !== 1) e.target.setPlaybackRate?.(rateRef.current);
            } catch {}
            const d = e.target.getDuration?.();
            if (d) setDuration(d);
            const state = e.target.getPlayerState?.();
            if (typeof state === "number") {
              const isP = state === 1;
              setPlaying(isP);
              if (isP) setHasStarted(true);
            }
            if (pendingPlayRef.current) {
              pendingPlayRef.current = false;
              try {
                e.target.playVideo?.();
              } catch {}
            }
            updateAvailableLevels();
          },
          onPlaybackQualityChange: () => {
            updateAvailableLevels();
          },
          onStateChange: (e: any) => {
            const isP = e.data === 1;
            setPlaying(isP);
            setBuffering(e.data === 3);
            if (isP) {
              setReady(true);
              setHasStarted(true);
              setIsEnded(false);
              setYtApiStalled(false);
              pendingPlayRef.current = false;
            } else if (e.data === 0) {
              setIsEnded(true);
            }
            const d = e.target.getDuration?.();
            if (d) setDuration(d);
            updateAvailableLevels();
          },
          onError: (e: any) => {
            const errCode = e?.data;
            if ([2, 5, 100, 101, 150, 153].includes(errCode)) {
              setEmbeddingDisabled(true);
              onEmbedRestrictedRef.current?.();
            }
          },
        },
      });
    } catch {
      ytInitializedRef.current = false;
    }
  }, [updateAvailableLevels]);

  useEffect(() => {
    return () => {
      try {
        ytPlayerRef.current?.destroy?.();
        ytPlayerRef.current = null;
      } catch {}
    };
  }, [videoId]);

  // If user starts playback but YouTube iframe never becomes ready (e.g. 404/deleted video),
  // show clean fallback UI instead of YouTube's 404 retro-TV page.
  useEffect(() => {
    if (!hasStarted || embeddingDisabled || ready) return;
    const timer = window.setTimeout(() => {
      setEmbeddingDisabled(true);
      onEmbedRestrictedRef.current?.();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [hasStarted, embeddingDisabled, ready, videoId]);

  useEffect(() => {
    let unmounted = false;
    loadYouTubeIframeApi().then(() => {
      if (!unmounted && iframeRef.current) {
        initYTPlayer();
      }
    });
    return () => {
      unmounted = true;
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {}
      ytPlayerRef.current = null;
      ytInitializedRef.current = false;
    };
  }, [initYTPlayer, videoId]);

  const handleIframeLoad = () => {
    initYTPlayer();
  };

  // Detect if user clicked Play but YouTube player did not respond within 5s (e.g. blocked API/extension)
  useEffect(() => {
    if (!hasStarted || playing || ready || embeddingDisabled) return;
    const t = window.setTimeout(() => {
      setYtApiStalled(true);
    }, 5000);
    return () => window.clearTimeout(t);
  }, [hasStarted, playing, ready, embeddingDisabled]);

  // Continuously poll duration & currentTime, and send listening handshake with 80ms interval for 60fps-smooth seekbar
  useEffect(() => {
    const pollInterval = window.setInterval(() => {
      try {
        iframeRef.current?.contentWindow?.postMessage(
          JSON.stringify({ event: "listening" }),
          "https://www.youtube-nocookie.com",
        );
      } catch {}

      try {
        if (ytPlayerRef.current) {
          if (!seekingRef.current && typeof ytPlayerRef.current.getCurrentTime === "function") {
            const t = ytPlayerRef.current.getCurrentTime();
            if (typeof t === "number" && !isNaN(t)) {
              setCurrentTime(t);
              onTimeProgress?.(t);
            }
          }
          if (typeof ytPlayerRef.current.getDuration === "function") {
            const d = ytPlayerRef.current.getDuration();
            if (typeof d === "number" && d > 0 && !isNaN(d)) {
              setDuration(d);
            }
          }
          updateAvailableLevels();
        }
      } catch {}
    }, 80);

    return () => clearInterval(pollInterval);
  }, [onTimeProgress, updateAvailableLevels]);

  // Live class auto-sync on load: start seekbar at live edge when DVR window exists
  useEffect(() => {
    if (isLive && duration > 30 && !hasSeekedLiveRef.current) {
      hasSeekedLiveRef.current = true;
      sendCommand("seekTo", [duration, true]);
      setCurrentTime(duration);
    }
  }, [isLive, duration, sendCommand]);

  const lagSeconds = isLive && duration > 0 ? Math.max(0, duration - currentTime) : 0;
  const isAtLiveEdge = isLive ? (duration <= 0 || lagSeconds <= 8) : true;

  const handleGoLive = useCallback(() => {
    if (duration > 0) {
      sendCommand("seekTo", [duration, true]);
      try {
        ytPlayerRef.current?.seekTo?.(duration, true);
      } catch {}
      setCurrentTime(duration);
      sendCommand("setPlaybackRate", [1]);
      sendCommand("playVideo", []);
      setRate(1);
      showHud("Live Edge", <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />);
    }
  }, [duration, sendCommand, showHud]);

  const resetHideTimer = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = window.setTimeout(() => {
      setControlsVisible((v) => (playing ? false : v));
    }, 2800);
  }, [playing]);

  useEffect(() => {
    resetHideTimer();
    return () => {
      if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    };
  }, [resetHideTimer]);

  const togglePlay = useCallback(() => {
    if (!hasStarted) {
      setHasStarted(true);
      setPlaying(true);
      pendingPlayRef.current = true;
      sendCommand("playVideo");
      try {
        ytPlayerRef.current?.playVideo?.();
      } catch {}
      showHud("Playing", <Play className="h-3.5 w-3.5 text-red-500 fill-current" />);
      resetHideTimer();
      return;
    }

    if (playing) {
      pendingPlayRef.current = false;
      sendCommand("pauseVideo");
      try {
        ytPlayerRef.current?.pauseVideo?.();
      } catch {}
      setPlaying(false);
      showHud("Paused", <Pause className="h-3.5 w-3.5 text-zinc-300 fill-current" />);
    } else {
      pendingPlayRef.current = true;
      sendCommand("playVideo");
      try {
        ytPlayerRef.current?.playVideo?.();
      } catch {}
      setPlaying(true);
      showHud("Playing", <Play className="h-3.5 w-3.5 text-red-500 fill-current" />);
    }
    resetHideTimer();
  }, [hasStarted, playing, sendCommand, resetHideTimer, showHud]);

  const seekTo = (t: number) => {
    const targetTime = Math.max(0, Math.min(duration || 0, t));
    sendCommand("seekTo", [targetTime, true]);
    setCurrentTime(targetTime);
  };

  const seekBy = useCallback((deltaSeconds: number) => {
    const targetTime = Math.max(0, Math.min(duration || 0, currentTime + deltaSeconds));
    seekTo(targetTime);
    resetHideTimer();
    showHud(
      deltaSeconds > 0 ? "+10s Forward" : "-10s Rewind",
      deltaSeconds > 0 ? <RotateCw className="h-3.5 w-3.5 text-emerald-400" /> : <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
    );
  }, [currentTime, duration, resetHideTimer, showHud]);

  const toggleMute = useCallback(() => {
    if (muted) {
      sendCommand("unMute");
      setMuted(false);
      showHud(`Volume: ${volume}%`, <Volume2 className="h-3.5 w-3.5 text-blue-400" />);
    } else {
      sendCommand("mute");
      setMuted(true);
      showHud("Muted", <VolumeX className="h-3.5 w-3.5 text-red-400" />);
    }
    resetHideTimer();
  }, [muted, volume, sendCommand, resetHideTimer, showHud]);

  const onVolumeChange = useCallback((v: number) => {
    setVolume(v);
    try {
      localStorage.setItem(STORAGE_KEY_VOLUME, String(v));
    } catch {}
    sendCommand("setVolume", [v]);
    if (v === 0) {
      sendCommand("mute");
      setMuted(true);
      showHud("Muted", <VolumeX className="h-3.5 w-3.5 text-red-400" />);
    } else {
      if (muted) {
        sendCommand("unMute");
        setMuted(false);
      }
      showHud(`Volume: ${v}%`, <Volume2 className="h-3.5 w-3.5 text-blue-400" />);
    }
    resetHideTimer();
  }, [muted, sendCommand, resetHideTimer, showHud]);

  const setSpeed = useCallback((r: number) => {
    setRate(r);
    try {
      localStorage.setItem(STORAGE_KEY_SPEED, String(r));
    } catch {}
    sendCommand("setPlaybackRate", [r]);
    try {
      ytPlayerRef.current?.setPlaybackRate?.(r);
    } catch {}
    setShowSpeedMenu(false);
    resetHideTimer();
    showHud(`${r}x Speed`, <Zap className="h-3.5 w-3.5 text-amber-400" />);
  }, [sendCommand, resetHideTimer, showHud]);

  const stepSpeed = useCallback((direction: "up" | "down") => {
    const currentIndex = SPEED_OPTIONS.findIndex((s) => s === rate);
    let nextIndex: number;
    if (direction === "up") {
      nextIndex = currentIndex < SPEED_OPTIONS.length - 1 ? currentIndex + 1 : currentIndex;
    } else {
      nextIndex = currentIndex > 0 ? currentIndex - 1 : 0;
    }
    const nextSpeed = SPEED_OPTIONS[nextIndex];
    if (nextSpeed !== rate) {
      setSpeed(nextSpeed);
    }
  }, [rate, setSpeed]);

  const setVideoQuality = useCallback((opt: typeof QUALITY_OPTIONS[number]) => {
    setQuality(opt.label);
    try {
      localStorage.setItem(STORAGE_KEY_QUALITY, opt.label);
    } catch {}
    if (opt.ytQuality !== "auto") {
      sendCommand("setPlaybackQuality", [opt.ytQuality]);
      sendCommand("setPlaybackQualityRange", [opt.ytQuality, opt.ytQuality]);
      try {
        ytPlayerRef.current?.setPlaybackQuality?.(opt.ytQuality);
        ytPlayerRef.current?.setPlaybackQualityRange?.(opt.ytQuality, opt.ytQuality);
      } catch {}
    } else {
      sendCommand("setPlaybackQuality", ["default"]);
      try {
        ytPlayerRef.current?.setPlaybackQuality?.("default");
      } catch {}
    }
    setShowQualityMenu(false);
    resetHideTimer();
    showHud(`Quality: ${opt.label}`, <Settings className="h-3.5 w-3.5 text-indigo-400" />);
  }, [sendCommand, resetHideTimer, showHud]);

  // Desktop / Laptop Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      switch (e.key) {
        case " ":
        case "k":
        case "K":
          e.preventDefault();
          togglePlay();
          break;
        case "j":
        case "J":
          e.preventDefault();
          seekBy(-10);
          break;
        case "l":
        case "L":
          e.preventDefault();
          seekBy(10);
          break;
        case "ArrowLeft":
          e.preventDefault();
          seekBy(-5);
          break;
        case "ArrowRight":
          e.preventDefault();
          seekBy(5);
          break;
        case "ArrowUp":
          e.preventDefault();
          onVolumeChange(Math.min(100, volume + 10));
          break;
        case "ArrowDown":
          e.preventDefault();
          onVolumeChange(Math.max(0, volume - 10));
          break;
        case "m":
        case "M":
          e.preventDefault();
          toggleMute();
          break;
        case "f":
        case "F":
          e.preventDefault();
          toggleFullscreen();
          break;
        case ">":
          e.preventDefault();
          stepSpeed("up");
          break;
        case "<":
          e.preventDefault();
          stepSpeed("down");
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, seekBy, onVolumeChange, volume, toggleMute, toggleFullscreen, stepSpeed]);

  // Click & Double-Click handler on video surface
  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("input") || target.closest(".speed-menu-container") || target.closest(".quality-menu-container")) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = rect.width > 0 ? clickX / rect.width : 0.5;
    const now = Date.now();

    if (now - lastClickTimeRef.current < 280) {
      if (clickTimerRef.current) {
        window.clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      lastClickTimeRef.current = 0;

      if (pct < 0.35) {
        seekBy(-10);
        setSeekRipple("left");
        setTimeout(() => setSeekRipple(null), 550);
      } else if (pct > 0.65) {
        seekBy(10);
        setSeekRipple("right");
        setTimeout(() => setSeekRipple(null), 550);
      } else {
        toggleFullscreen();
      }
      return;
    }

    lastClickTimeRef.current = now;
    if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      togglePlay();
      clickTimerRef.current = null;
    }, 240);
  };

  const handleSeekbarHover = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!seekbarRef.current || duration <= 0) return;
    const rect = seekbarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const time = (x / rect.width) * duration;
    setHoverTooltip({ visible: true, x, time });
  };

  const handleSeekbarLeave = () => {
    setHoverTooltip((prev) => ({ ...prev, visible: false }));
  };

  // Click outside menus to auto-close
  useEffect(() => {
    if (!showSpeedMenu && !showQualityMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".speed-menu-container")) setShowSpeedMenu(false);
      if (!target.closest(".quality-menu-container")) setShowQualityMenu(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSpeedMenu(false);
        setShowQualityMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [showSpeedMenu, showQualityMenu]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl?.tagName === "INPUT" ||
        activeEl?.tagName === "TEXTAREA" ||
        (activeEl as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (e.code === "Space" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft" || e.key === "j" || e.key === "J") {
        e.preventDefault();
        seekBy(-10);
      } else if (e.code === "ArrowRight" || e.key === "l" || e.key === "L") {
        e.preventDefault();
        seekBy(10);
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        onVolumeChange(Math.min(100, volume + 10));
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        onVolumeChange(Math.max(0, volume - 10));
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMute();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === ">" || (e.shiftKey && e.key === ".")) {
        e.preventDefault();
        stepSpeed("up");
      } else if (e.key === "<" || (e.shiftKey && e.key === ",")) {
        e.preventDefault();
        stepSpeed("down");
      } else if (e.key === "c" || e.key === "C") {
        if (canShowChat && onChatToggle) {
          e.preventDefault();
          onChatToggle();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, seekBy, volume, onVolumeChange, toggleMute, toggleFullscreen, stepSpeed, canShowChat, onChatToggle]);

  const displayTime = seeking ? seekPreview : currentTime;
  const remainingTime = Math.max(0, duration - displayTime);

  const cleanId = (videoId || "").trim();
  const isValidId = /^[a-zA-Z0-9_-]{11}$/.test(cleanId);
  const originParam = typeof window !== "undefined" ? encodeURIComponent(window.location.origin) : "";
  const embedSrc = isValidId
    ? `https://www.youtube-nocookie.com/embed/${cleanId}?autoplay=0&controls=0&disablekb=1&modestbranding=1&rel=0&iv_load_policy=3&playsinline=1&enablejsapi=1&fs=0${initialTime && initialTime > 0 ? `&start=${Math.floor(initialTime)}` : ""}${originParam ? `&origin=${originParam}` : ""}`
    : "";

  if (!isValidId) {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center bg-zinc-950 p-6 text-center text-white select-none">
        <AlertTriangle className="h-10 w-10 text-amber-400 mb-3" />
        <h3 className="text-base font-bold text-white">Video Link Unavailable</h3>
        <p className="mt-1 max-w-md text-xs text-white/70">
          This lecture does not have a valid video link attached.
        </p>
      </div>
    );
  }

  if (embeddingDisabled) {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center bg-zinc-950 p-6 text-center text-white select-none">
        <AlertTriangle className="h-10 w-10 text-amber-400 mb-3" />
        <h3 className="text-base font-bold text-white">Playback Restricted by Video Owner</h3>
        <p className="mt-1 max-w-md text-xs text-white/70">
          YouTube embedding is disabled on this video, or your network blocked the player.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {onToggleSourceMode && (
            <button
              type="button"
              onClick={onToggleSourceMode}
              className="rounded-full bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white transition"
            >
              ⚡ Try Direct Stream
            </button>
          )}
          {onSwitchStandard && (
            <button
              type="button"
              onClick={onSwitchStandard}
              className="rounded-full bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2 text-xs font-semibold text-white transition"
            >
              Try Standard Player
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      onContextMenu={handleContextMenu}
      data-idm-ignore="true"
      data-extension-element="ignore"
      className={cn(
        "relative h-full w-full bg-black select-none overflow-hidden group",
        isPseudoFullscreen && "fixed inset-0 z-[9999] w-screen h-screen"
      )}
      onMouseMove={resetHideTimer}
    >
      {/* Real YouTube iframe with controls=0: Sized and offset so native YouTube top title & bottom bar/logo sit outside visible frame */}
      <iframe
        ref={iframeRef}
        src={embedSrc}
        title={title || "Video Lecture"}
        loading="eager"
        onLoad={handleIframeLoad}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        data-idm-ignore="true"
        tabIndex={-1}
        className={cn(
          "pointer-events-none absolute inset-0 w-full h-full border-0 select-none transition-opacity duration-300",
          hasStarted ? "opacity-100" : "opacity-0"
        )}
      />

      {/* Real-time DevTools Blackout Security Overlay */}
      {isDevToolsOpen && <DevToolsSecurityOverlay />}

      {/* Forensic Drifting Student Watermark */}
      <DynamicWatermark variant="floating" onTamperDetected={handleDevToolsDetected} />

      {/* 1. INITIAL COVER BEFORE START: 100% Zero YouTube Splash & Zero YouTube Play Button */}
      {!hasStarted && (
        <div
          className="absolute inset-0 z-15 flex flex-col items-center justify-center bg-gradient-to-br from-zinc-950 via-zinc-900 to-black text-white p-6 cursor-pointer select-none touch-manipulation"
          onClick={togglePlay}
          onTouchEnd={() => {
            togglePlay();
          }}
        >
          {/* Subtle decorative radial glow */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(225,29,72,0.18),transparent_70%)] pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center max-w-lg text-center">
            {subtitle && (
              <span className="mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600/20 border border-red-500/30 text-rose-300 text-[11px] font-bold tracking-wide uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-ping" />
                {subtitle}
              </span>
            )}
            {title && (
              <h1 className="text-base sm:text-lg md:text-xl font-bold text-white tracking-tight drop-shadow-lg mb-6 line-clamp-2 px-4">
                {title}
              </h1>
            )}

            {/* Glowing Red Circular Play Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              aria-label="Start Lecture"
              className="flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full bg-gradient-to-tr from-red-600 to-rose-500 hover:from-red-500 hover:to-rose-400 text-white shadow-[0_0_40px_rgba(225,29,72,0.6)] ring-4 ring-white/30 hover:ring-white/50 transition-all duration-150 hover:scale-105 active:scale-95 cursor-pointer group/btn"
            >
              <Play className="h-8 w-8 sm:h-10 sm:w-10 fill-current translate-x-0.5 transition-transform group-hover/btn:scale-110" />
            </button>

            <p className="mt-4 text-xs text-white/70 font-medium">Click or tap to begin lecture</p>
          </div>
        </div>
      )}

      {/* 3. TRANSPARENT CLICK SHIELD: Completely isolates YouTube iframe from hover and touch */}
      <div className="yt-click-surface absolute inset-0 z-10 cursor-pointer touch-manipulation" onClick={handleSurfaceClick} />

      {/* Double Tap / Click Ripple Feedback */}
      <AnimatePresence>
        {seekRipple === "left" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.15 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none absolute left-8 sm:left-14 top-1/2 -translate-y-1/2 z-25 flex flex-col items-center justify-center h-20 w-20 sm:h-24 sm:w-24 rounded-full bg-black/70 border border-white/20 text-white font-bold text-xs shadow-2xl"
          >
            <RotateCcw className="h-6 w-6 sm:h-8 sm:w-8 mb-1 text-emerald-400" />
            <span className="text-[11px] font-mono font-bold">10s</span>
          </motion.div>
        )}
        {seekRipple === "right" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.15 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none absolute right-8 sm:right-14 top-1/2 -translate-y-1/2 z-25 flex flex-col items-center justify-center h-20 w-20 sm:h-24 sm:w-24 rounded-full bg-black/70 border border-white/20 text-white font-bold text-xs shadow-2xl"
          >
            <RotateCw className="h-6 w-6 sm:h-8 sm:w-8 mb-1 text-emerald-400" />
            <span className="text-[11px] font-mono font-bold">10s</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Feedback HUD */}
      <AnimatePresence>
        {hud && (
          <motion.div
            key={hud.id}
            initial={{ opacity: 0, scale: 0.85, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -6 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/90 border border-white/20 text-white text-xs font-semibold shadow-2xl tracking-wide"
          >
            {hud.icon}
            <span>{hud.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Pause & End-Screen Tap Target — keeps board 100% bright and readable when paused */}
      {hasStarted && (!playing || isEnded) && ready && (
        <div
          onClick={() => {
            if (isEnded) {
              setIsEnded(false);
              seekBy(-duration);
            }
            togglePlay();
          }}
          className={cn(
            "absolute inset-0 z-30 flex items-center justify-center select-none cursor-pointer",
            isEnded ? "bg-black/65" : "bg-transparent"
          )}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isEnded) {
                setIsEnded(false);
                seekBy(-duration);
              }
              togglePlay();
            }}
            className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-black/55 hover:bg-red-600 text-white border border-white/25 transition shadow-xl active:scale-95 cursor-pointer"
            title={isEnded ? "Replay Lecture" : "Resume Lecture"}
          >
            {isEnded ? <RotateCcw className="h-6 w-6" /> : <Play className="h-6 w-6 fill-current ml-0.5" />}
          </button>
        </div>
      )}

      {/* 4. Top Header Mask: auto-fades during playback so 100% of lecture board is visible with zero blur and zero darkening */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-20 h-16 bg-gradient-to-b from-black/90 via-black/45 to-transparent transition-opacity duration-300",
          controlsVisible || !playing ? "opacity-100" : "opacity-0"
        )}
      />

      {/* Top Bar Controls */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 z-25 flex items-start justify-between p-3 sm:p-4 transition-opacity duration-300",
          controlsVisible || !playing ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        <div className="min-w-0 flex flex-col justify-center pr-3">
          {(isFullscreen || !hideTopTitleWhenNotFullscreen) && title && (
            <h2 className="truncate text-xs sm:text-sm font-bold text-white drop-shadow-md tracking-tight leading-tight">
              {title}
            </h2>
          )}
          {(isFullscreen || !hideTopTitleWhenNotFullscreen) && subtitle && (
            <p className="truncate text-[10px] sm:text-[11px] font-normal text-white/75 drop-shadow-sm leading-tight mt-0.5">
              {subtitle}
            </p>
          )}
        </div>

        <div className="shrink-0 flex items-center gap-2 pl-2">
          <LiveClock />
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Player (Esc)"
              aria-label="Close Player"
              className="rounded-full p-1.5 hover:bg-white/20 text-white/80 hover:text-white transition active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Center Red Circular Pause Button during active playback (hidden when Pause/End Curtain is active) */}
      <AnimatePresence>
        {hasStarted && playing && controlsVisible && !isEnded && (
          <motion.button
            key="center-play-btn"
            type="button"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            aria-label={playing ? "Pause" : "Play"}
            className="absolute left-1/2 top-1/2 z-20 flex h-14 w-14 sm:h-16 sm:w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-tr from-red-600 to-rose-500 hover:from-red-500 hover:to-rose-400 text-white shadow-[0_8px_30px_rgba(225,29,72,0.45)] ring-4 ring-white/20 hover:ring-white/40 transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer"
          >
            {playing ? (
              <Pause className="h-7 w-7 fill-current" />
            ) : (
              <Play className="h-7 w-7 fill-current translate-x-0.5" />
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Loading Spinner & Stalled-Player Safety Recovery */}
      {((!ready && (hasStarted || playing)) || buffering) && (
        <div className="absolute inset-0 z-25 flex flex-col items-center justify-center gap-3 pointer-events-none">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-white/20 border-t-red-600" />
          {ytApiStalled && (onSwitchStandard || onToggleSourceMode) && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-black/85 border border-white/15 px-4 py-2.5 text-center shadow-2xl">
              <span className="text-[11px] text-white/80">Slow player response?</span>
              {onSwitchStandard && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSwitchStandard();
                  }}
                  className="rounded-full bg-red-600 hover:bg-red-500 px-3 py-1 text-[11px] font-bold text-white transition"
                >
                  Open Standard Player
                </button>
              )}
              {onToggleSourceMode && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSourceMode();
                  }}
                  className="rounded-full bg-indigo-600 hover:bg-indigo-500 px-3 py-1 text-[11px] font-bold text-white transition"
                >
                  ⚡ Direct Stream
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. Bottom Control Bar Shield: provides high-contrast backdrop for seekbar & controls, auto-fading during playback so 100% of lecture is visible */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 z-20 h-24 bg-gradient-to-t from-black via-black/75 to-transparent transition-opacity duration-300",
          controlsVisible || !playing ? "opacity-100" : "opacity-0"
        )}
      />

      {/* Bottom Control Bar */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 z-30 px-3 pb-3 pt-4 sm:px-5 transition-opacity duration-200",
          controlsVisible || !playing ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={(e) => e.stopPropagation()}
      >

        {/* Modern Scrubber / Seek Bar with hover timestamp tooltip */}
        <div
          ref={seekbarRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onMouseMove={handleSeekbarHover}
          onMouseLeave={handleSeekbarLeave}
          className="relative w-full py-2.5 cursor-pointer select-none group/seek touch-none"
        >
          {hoverTooltip.visible && duration > 0 && (
            <div
              className="pointer-events-none absolute -top-8 -translate-x-1/2 z-30 px-2 py-0.5 rounded-md bg-zinc-950 border border-white/20 text-[11px] font-mono font-medium text-white shadow-lg whitespace-nowrap"
              style={{ left: `${Math.max(20, Math.min(hoverTooltip.x, (seekbarRef.current?.getBoundingClientRect().width || 100) - 20))}px` }}
            >
              {formatTime(hoverTooltip.time)}
            </div>
          )}
          <div className="relative h-1 group-hover/seek:h-1.5 w-full rounded-full bg-white/25 transition-all">
            <div
              className="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-red-600 via-rose-500 to-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
              style={{ width: `${duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0}%` }}
            />
            <div
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white shadow-md ring-2 ring-red-500/50 transition-transform group-hover/seek:scale-125"
              style={{ left: `${duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0}%` }}
            />
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pause" : "Play"}
              className="rounded-full p-2 hover:bg-white/15 text-white transition active:scale-95"
            >
              {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>

            {/* Live Indicator / Go Live Button */}
            {isLive && (
              isAtLiveEdge ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold shadow-xs select-none">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  <span>LIVE</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoLive}
                  title="Jump to live edge"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold animate-pulse shadow-md transition active:scale-95 cursor-pointer ring-1 ring-white/40"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                  <span>🔴 Go Live</span>
                </button>
              )
            )}

            <div className="flex items-center gap-1 group/vol">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? "Unmute" : "Mute"}
                className="rounded-full p-2 hover:bg-white/15 text-white transition"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-red-400" />
                ) : volume < 50 ? (
                  <Volume1 className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="hidden sm:block h-1 w-16 cursor-pointer appearance-none rounded-full bg-white/30 accent-red-500 transition-opacity"
              />
            </div>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              title="Rewind 10 seconds"
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/15 transition active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="absolute text-[7px] font-extrabold leading-none select-none">10</span>
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              title="Forward 10 seconds"
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/15 transition active:scale-95"
            >
              <RotateCw className="h-4 w-4" />
              <span className="absolute text-[7px] font-extrabold leading-none select-none">10</span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Chat Toggle Button — strictly visible only for Live classes */}
            {isLive && canShowChat && onChatToggle && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChatToggle();
                }}
                title={chatOpen ? "Hide Live Chat" : "Open Live Chat"}
                aria-label="Toggle Live Chat"
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 border",
                  chatOpen
                    ? "bg-red-600 text-white border-red-500 shadow-[0_0_12px_rgba(239,68,68,0.4)]"
                    : "bg-white/10 text-white/90 hover:bg-white/20 border-white/15"
                )}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span className="text-[11px] font-bold">Chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowRemainingTime((v) => !v)}
              className="flex items-center px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-[11px] font-mono tabular-nums text-white/90 hover:text-white hover:bg-black/60 transition shadow-2xs"
            >
              {isLive && duration <= 0 ? (
                <span className="flex items-center gap-1.5 text-red-400 font-bold">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                  LIVE
                </span>
              ) : showRemainingTime ? (
                `-${formatTime(remainingTime)}`
              ) : (
                `${formatTime(displayTime)} / ${formatTime(duration)}`
              )}
            </button>

            {/* Dynamic Quality Selector (Matching actual video resolution) */}
            <div className="relative quality-menu-container">
              <button
                type="button"
                onClick={() => {
                  setShowQualityMenu((v) => !v);
                  setShowSpeedMenu(false);
                }}
                className={cn(
                  "rounded-full px-2 py-1 text-[11px] font-bold border transition tabular-nums shadow-2xs flex items-center gap-1",
                  showQualityMenu
                    ? "bg-red-600 text-white border-red-500"
                    : "bg-black/40 hover:bg-white/15 text-white/90 hover:text-white border-white/10 hover:border-white/20"
                )}
                title={`Adjust Video Quality (Max ${maxAvailableOption?.label || "1080p HD"})`}
              >
                <Settings className="h-3 w-3" />
                <span>{quality}</span>
              </button>
              {showQualityMenu && (
                <div className="absolute bottom-10 right-0 z-30 flex flex-col rounded-xl bg-zinc-950 border border-white/15 py-1.5 shadow-2xl ring-1 ring-black/50 max-h-56 overflow-y-auto w-36 divide-y divide-white/5 scrollbar-thin">
                  <div className="px-3 py-1 text-[10px] font-bold text-white/50 uppercase tracking-wider">
                    Quality (Max {maxAvailableOption?.label || "1080p HD"})
                  </div>
                  <div className="py-0.5">
                    {activeQualityOptions.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setVideoQuality(opt)}
                        className={cn(
                          "w-full px-3.5 py-1.5 text-left text-xs font-medium flex items-center justify-between transition hover:bg-white/10",
                          opt.label === quality ? "bg-red-600/25 text-red-400 font-bold" : "text-white/80 hover:text-white"
                        )}
                      >
                        <span>{opt.label}</span>
                        {opt.label === quality && <Check className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Speed Selector (Max 2.5x) */}
            <div className="relative speed-menu-container">
              <button
                type="button"
                onClick={() => {
                  setShowSpeedMenu((v) => !v);
                  setShowQualityMenu(false);
                }}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold border transition tabular-nums shadow-2xs",
                  showSpeedMenu
                    ? "bg-red-600 text-white border-red-500"
                    : "bg-black/40 hover:bg-white/15 text-white/90 hover:text-white border-white/10 hover:border-white/20"
                )}
                title="Playback Speed (Max 2.5x)"
              >
                {rate}x
              </button>
              {showSpeedMenu && (
                <div className="absolute bottom-10 right-0 z-30 flex flex-col rounded-xl bg-zinc-950 border border-white/15 py-1.5 shadow-2xl ring-1 ring-black/50 max-h-56 overflow-y-auto w-36 divide-y divide-white/5 scrollbar-thin">
                  <div className="px-3 py-1 text-[10px] font-bold text-white/50 uppercase tracking-wider">
                    Playback Speed
                  </div>
                  <div className="py-0.5">
                    {SPEED_OPTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSpeed(s)}
                        className={cn(
                          "w-full px-3.5 py-1.5 text-left text-xs font-medium flex items-center justify-between transition hover:bg-white/10",
                          s === rate ? "bg-red-600/25 text-red-400 font-bold" : "text-white/80 hover:text-white"
                        )}
                      >
                        <span>{s === 1 ? "1x (Normal)" : `${s}x`}</span>
                        {s === rate && <Check className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
              className="rounded-full p-2 hover:bg-white/15 text-white transition active:scale-95"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Custom HTML5 Video Player for direct video files (MP4, WebM, etc.),
 * sharing the EXACT same layout, clock, center red button, and controls as YouTube.
 */
function CustomHtml5Player({
  src,
  poster,
  title,
  subtitle = "IIT School",
  canShowChat,
  chatOpen,
  onChatToggle,
  isLive = false,
  scheduledAt = null,
  fullscreenTargetRef,
  streamType,
  onError,
  onTimeProgress,
  initialTime = 0,
  hideTopTitleWhenNotFullscreen = false,
  onClose,
  sourceBadge,
  onToggleSourceMode,
}: {
  src: string;
  poster?: string;
  title?: string;
  subtitle?: string;
  canShowChat: boolean;
  chatOpen: boolean;
  onChatToggle?: () => void;
  isLive?: boolean;
  scheduledAt?: string | null;
  fullscreenTargetRef?: RefObject<HTMLElement | null>;
  streamType?: "hls" | "mp4";
  onError?: (err: string) => void;
  onTimeProgress?: (time: number) => void;
  initialTime?: number;
  hideTopTitleWhenNotFullscreen?: boolean;
  onClose?: () => void;
  sourceBadge?: "direct" | "youtube";
  onToggleSourceMode?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const seekbarRef = useRef<HTMLDivElement>(null);
  const hideControlsTimer = useRef<number | null>(null);
  const seekingRef = useRef(false);
  const hlsRef = useRef<Hls | null>(null);
  const hasSeekedLiveRef = useRef(false);

  const targetFullscreenRef = (fullscreenTargetRef || wrapRef) as RefObject<HTMLElement | null>;
  const { isFullscreen, isPseudoFullscreen, toggleFullscreen } = useVideoFullscreen({
    containerRef: targetFullscreenRef,
    videoRef,
    lockOrientationOnMobile: true,
  });

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(() => getStoredVolume());
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(() => getStoredSpeed());
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [quality, setQuality] = useState(() => getStoredQuality());
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [actualHeight, setActualHeight] = useState<number>(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [seeking, setSeeking] = useState(false);
  const [seekPreview, setSeekPreview] = useState(0);
  const [showRemainingTime, setShowRemainingTime] = useState(true);

  const activeQualityOptions = useMemo(() => {
    return getFilteredHtml5QualityOptions(actualHeight);
  }, [actualHeight]);

  const maxAvailableOption = useMemo(() => {
    return activeQualityOptions.find((o) => o.height > 0);
  }, [activeQualityOptions]);

  const handleDevToolsDetected = useCallback(() => {
    videoRef.current?.pause();
    setPlaying(false);
  }, []);

  // DevTools & anti-piracy guard
  const { isDevToolsOpen, handleContextMenu } = useDevToolsGuard({
    onDevToolsDetected: handleDevToolsDetected,
  });

  // Automatically clamp stored quality if video resolution is lower than user's stored quality
  useEffect(() => {
    if (maxAvailableOption && quality !== "Auto") {
      const match = activeQualityOptions.find((o) => o.label === quality);
      if (!match) {
        setQuality(maxAvailableOption.label);
      }
    }
  }, [activeQualityOptions, maxAvailableOption, quality]);

  // Live class auto-sync on load: seek to simulive live edge (or stream live edge)
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!isLive || !scheduledAt) return;
    const iv = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, [isLive, scheduledAt]);

  const scheduledStartMs = scheduledAt ? Date.parse(scheduledAt) : NaN;
  const simuliveEdgeSec =
    isLive && !Number.isNaN(scheduledStartMs) ? Math.max(0, (nowMs - scheduledStartMs) / 1000) : null;
  const maxAllowedTime =
    simuliveEdgeSec !== null && duration > 0
      ? Math.min(duration, simuliveEdgeSec)
      : simuliveEdgeSec !== null
        ? simuliveEdgeSec
        : duration;

  useEffect(() => {
    if (isLive && duration > 0 && !hasSeekedLiveRef.current) {
      hasSeekedLiveRef.current = true;
      const v = videoRef.current;
      if (v) {
        let target = simuliveEdgeSec !== null ? Math.min(duration, simuliveEdgeSec) : duration;
        if (simuliveEdgeSec === null && v.seekable && v.seekable.length > 0) {
          target = v.seekable.end(v.seekable.length - 1);
        }
        v.currentTime = target;
        setCurrentTime(target);
      }
    }
  }, [isLive, duration, simuliveEdgeSec]);

  const liveReferenceTime = simuliveEdgeSec !== null ? maxAllowedTime : duration;
  const lagSeconds = isLive && liveReferenceTime > 0 ? Math.max(0, liveReferenceTime - currentTime) : 0;
  const isAtLiveEdge = isLive ? lagSeconds <= 8 : true;

  // HUD Action Feedback
  const [hud, setHud] = useState<{ id: number; text: string; icon?: React.ReactNode } | null>(null);
  const hudTimerRef = useRef<number | null>(null);

  const showHud = useCallback((text: string, icon?: React.ReactNode) => {
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    setHud({ id: Date.now(), text, icon });
    hudTimerRef.current = window.setTimeout(() => {
      setHud(null);
    }, 1100);
  }, []);

  const handleGoLive = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    let target = simuliveEdgeSec !== null ? maxAllowedTime : duration;
    if (simuliveEdgeSec === null && v.seekable && v.seekable.length > 0) {
      target = v.seekable.end(v.seekable.length - 1);
    }
    v.currentTime = target;
    setCurrentTime(target);
    v.playbackRate = 1;
    setRate(1);
    v.play().catch(() => {});
    showHud("Live Edge", <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />);
  }, [duration, maxAllowedTime, showHud, simuliveEdgeSec]);

  // Hover Tooltip on Seekbar
  const [hoverTooltip, setHoverTooltip] = useState<{ visible: boolean; x: number; time: number }>({
    visible: false,
    x: 0,
    time: 0,
  });

  // Double-tap / double-click gesture feedback
  const [seekRipple, setSeekRipple] = useState<"left" | "right" | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const lastClickTimeRef = useRef(0);

  const initialTimeRef = useRef(initialTime);
  const html5RateRef = useRef(rate);
  const onErrorRef = useRef(onError);
  useEffect(() => { html5RateRef.current = rate; }, [rate]);
  useEffect(() => { onErrorRef.current = onError; }, [onError]);

  // HLS stream engine setup
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls: Hls | null = null;
    const isHls = streamType === "hls" || src.includes(".m3u8") || src.includes("/manifest/hls");
    const startAt = initialTimeRef.current;

    if (isHls) {
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 90,
        });
        hlsRef.current = hls;
        hls.loadSource(src);
        hls.attachMedia(video);

        hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
          setReady(true);
          if (data && Array.isArray(data.levels) && data.levels.length > 0) {
            const maxH = Math.max(...data.levels.map((l: any) => l.height || 0));
            if (maxH > 0) setActualHeight(maxH);
          }
          if (startAt && startAt > 0) {
            video.currentTime = startAt;
          }
          if (videoRef.current && html5RateRef.current !== 1) {
            videoRef.current.playbackRate = html5RateRef.current;
          }
          video.play().catch(() => {});
        });

        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) {
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR:
                hls?.startLoad();
                break;
              case Hls.ErrorTypes.MEDIA_ERROR:
                hls?.recoverMediaError();
                break;
              default:
                onErrorRef.current?.("Fatal HLS playback error");
                break;
            }
          }
        });
      } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = src;
        if (startAt && startAt > 0) {
          video.currentTime = startAt;
        }
      } else {
        onErrorRef.current?.("HLS not supported in this browser");
      }
    } else {
      video.src = src;
      if (startAt && startAt > 0) {
        video.currentTime = startAt;
      }
    }

    // Direct stream buffer guard (falls back seamlessly if proxy or stream takes >7.5s)
    const stallTimer = window.setTimeout(() => {
      if (video && video.readyState < 2) {
        console.warn("[CustomHtml5Player] Direct stream buffer timeout (>7.5s), triggering seamless fallback");
        onErrorRef.current?.("Direct stream buffer timeout");
      }
    }, 7500);

    return () => {
      window.clearTimeout(stallTimer);
      if (hls) {
        hls.destroy();
        hlsRef.current = null;
      }
    };
  }, [src, streamType]);

  const handleSeekFromPointer = (clientX: number, commit = false) => {
    if (!seekbarRef.current) return;
    const rect = seekbarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const rawTarget = duration > 0 ? pct * duration : 0;
    const target = simuliveEdgeSec !== null ? Math.min(rawTarget, maxAllowedTime) : rawTarget;
    setSeekPreview(target);
    setCurrentTime(target);
    if (commit && videoRef.current) {
      videoRef.current.currentTime = target;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    seekingRef.current = true;
    setSeeking(true);
    handleSeekFromPointer(e.clientX, false);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (seekingRef.current) {
      handleSeekFromPointer(e.clientX, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (seekingRef.current) {
      seekingRef.current = false;
      setSeeking(false);
      handleSeekFromPointer(e.clientX, true);
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
  };

  const resetHideTimer = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = window.setTimeout(() => {
      setControlsVisible((v) => (playing ? false : v));
    }, 2800);
  }, [playing]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      showHud("Playing", <Play className="h-3.5 w-3.5 text-red-500 fill-current" />);
    } else {
      v.pause();
      showHud("Paused", <Pause className="h-3.5 w-3.5 text-zinc-300 fill-current" />);
    }
    resetHideTimer();
  }, [resetHideTimer, showHud]);

  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    const upperBound = simuliveEdgeSec !== null ? maxAllowedTime : (duration || 0);
    v.currentTime = Math.max(0, Math.min(upperBound, t));
    setCurrentTime(v.currentTime);
  };

  const seekBy = useCallback((deltaSeconds: number) => {
    const v = videoRef.current;
    if (!v) return;
    seekTo(v.currentTime + deltaSeconds);
    resetHideTimer();
    showHud(
      deltaSeconds > 0 ? "+10s Forward" : "-10s Rewind",
      deltaSeconds > 0 ? <RotateCw className="h-3.5 w-3.5 text-emerald-400" /> : <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
    );
  }, [duration, resetHideTimer, showHud]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (v.muted) {
      showHud("Muted", <VolumeX className="h-3.5 w-3.5 text-red-400" />);
    } else {
      showHud(`Volume: ${volume}%`, <Volume2 className="h-3.5 w-3.5 text-blue-400" />);
    }
    resetHideTimer();
  }, [volume, resetHideTimer, showHud]);

  const onVolumeChange = useCallback((vol: number) => {
    const v = videoRef.current;
    setVolume(vol);
    try {
      localStorage.setItem(STORAGE_KEY_VOLUME, String(vol));
    } catch {}
    if (!v) return;
    v.volume = vol / 100;
    if (vol === 0) {
      v.muted = true;
      setMuted(true);
      showHud("Muted", <VolumeX className="h-3.5 w-3.5 text-red-400" />);
    } else {
      if (muted) {
        v.muted = false;
        setMuted(false);
      }
      showHud(`Volume: ${vol}%`, <Volume2 className="h-3.5 w-3.5 text-blue-400" />);
    }
    resetHideTimer();
  }, [muted, resetHideTimer, showHud]);

  const setSpeed = useCallback((r: number) => {
    const v = videoRef.current;
    setRate(r);
    if (v) v.playbackRate = r;
    try {
      localStorage.setItem(STORAGE_KEY_SPEED, String(r));
    } catch {}
    setShowSpeedMenu(false);
    resetHideTimer();
    showHud(`${r}x Speed`, <Zap className="h-3.5 w-3.5 text-amber-400" />);
  }, [resetHideTimer, showHud]);

  const stepSpeed = useCallback((direction: "up" | "down") => {
    const currentIndex = SPEED_OPTIONS.findIndex((s) => s === rate);
    let nextIndex: number;
    if (direction === "up") {
      nextIndex = currentIndex < SPEED_OPTIONS.length - 1 ? currentIndex + 1 : currentIndex;
    } else {
      nextIndex = currentIndex > 0 ? currentIndex - 1 : 0;
    }
    const nextSpeed = SPEED_OPTIONS[nextIndex];
    if (nextSpeed !== rate) {
      setSpeed(nextSpeed);
    }
  }, [rate, setSpeed]);

  const setVideoQuality = useCallback((opt: typeof QUALITY_OPTIONS[number]) => {
    setQuality(opt.label);
    try {
      localStorage.setItem(STORAGE_KEY_QUALITY, opt.label);
    } catch {}
    if (hlsRef.current && hlsRef.current.levels && hlsRef.current.levels.length > 0) {
      if (opt.height === -1) {
        hlsRef.current.currentLevel = -1;
      } else {
        const idx = hlsRef.current.levels.findIndex((l) => l.height === opt.height);
        if (idx !== -1) {
          hlsRef.current.currentLevel = idx;
        }
      }
    }
    setShowQualityMenu(false);
    resetHideTimer();
    showHud(`Quality: ${opt.label}`, <Settings className="h-3.5 w-3.5 text-indigo-400" />);
  }, [resetHideTimer, showHud]);

  // Desktop / Laptop Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      switch (e.key) {
        case " ":
        case "k":
        case "K":
          e.preventDefault();
          togglePlay();
          break;
        case "j":
        case "J":
          e.preventDefault();
          seekBy(-10);
          break;
        case "l":
        case "L":
          e.preventDefault();
          seekBy(10);
          break;
        case "ArrowLeft":
          e.preventDefault();
          seekBy(-5);
          break;
        case "ArrowRight":
          e.preventDefault();
          seekBy(5);
          break;
        case "ArrowUp":
          e.preventDefault();
          onVolumeChange(Math.min(100, volume + 10));
          break;
        case "ArrowDown":
          e.preventDefault();
          onVolumeChange(Math.max(0, volume - 10));
          break;
        case "m":
        case "M":
          e.preventDefault();
          toggleMute();
          break;
        case "f":
        case "F":
          e.preventDefault();
          toggleFullscreen();
          break;
        case ">":
          e.preventDefault();
          stepSpeed("up");
          break;
        case "<":
          e.preventDefault();
          stepSpeed("down");
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, seekBy, onVolumeChange, volume, toggleMute, toggleFullscreen, stepSpeed]);

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button") || target.closest("input") || target.closest(".speed-menu-container") || target.closest(".quality-menu-container")) {
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = rect.width > 0 ? clickX / rect.width : 0.5;
    const now = Date.now();

    if (now - lastClickTimeRef.current < 280) {
      if (clickTimerRef.current) {
        window.clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }
      lastClickTimeRef.current = 0;

      if (pct < 0.35) {
        seekBy(-10);
        setSeekRipple("left");
        setTimeout(() => setSeekRipple(null), 550);
      } else if (pct > 0.65) {
        seekBy(10);
        setSeekRipple("right");
        setTimeout(() => setSeekRipple(null), 550);
      } else {
        toggleFullscreen();
      }
      return;
    }

    lastClickTimeRef.current = now;
    if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      togglePlay();
      clickTimerRef.current = null;
    }, 240);
  };

  const handleSeekbarHover = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!seekbarRef.current || duration <= 0) return;
    const rect = seekbarRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const time = (x / rect.width) * duration;
    setHoverTooltip({ visible: true, x, time });
  };

  const handleSeekbarLeave = () => {
    setHoverTooltip((prev) => ({ ...prev, visible: false }));
  };

  // Click outside menus to auto-close
  useEffect(() => {
    if (!showSpeedMenu && !showQualityMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(".speed-menu-container")) setShowSpeedMenu(false);
      if (!target.closest(".quality-menu-container")) setShowQualityMenu(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowSpeedMenu(false);
        setShowQualityMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [showSpeedMenu, showQualityMenu]);

  // Keyboard controls for CustomHtml5Player
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl?.tagName === "INPUT" ||
        activeEl?.tagName === "TEXTAREA" ||
        (activeEl as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (e.code === "Space" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft" || e.key === "j" || e.key === "J") {
        e.preventDefault();
        seekBy(-10);
      } else if (e.code === "ArrowRight" || e.key === "l" || e.key === "L") {
        e.preventDefault();
        seekBy(10);
      } else if (e.code === "ArrowUp") {
        e.preventDefault();
        onVolumeChange(Math.min(100, volume + 10));
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        onVolumeChange(Math.max(0, volume - 10));
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        toggleMute();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === ">" || (e.shiftKey && e.key === ".")) {
        e.preventDefault();
        stepSpeed("up");
      } else if (e.key === "<" || (e.shiftKey && e.key === ",")) {
        e.preventDefault();
        stepSpeed("down");
      } else if (e.key === "c" || e.key === "C") {
        if (canShowChat && onChatToggle) {
          e.preventDefault();
          onChatToggle();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [togglePlay, seekBy, volume, onVolumeChange, toggleMute, toggleFullscreen, stepSpeed, canShowChat, onChatToggle]);

  const displayTime = seeking ? seekPreview : currentTime;
  const remainingTime = Math.max(0, duration - displayTime);

  return (
    <div
      ref={wrapRef}
      onContextMenu={handleContextMenu}
      data-idm-ignore="true"
      data-extension-element="ignore"
      className={cn(
        "relative h-full w-full bg-black select-none overflow-hidden group",
        isPseudoFullscreen && "fixed inset-0 z-[9999] w-screen h-screen"
      )}
      onMouseMove={resetHideTimer}
      onClick={handleSurfaceClick}
    >
      <video
        ref={videoRef}
        poster={poster}
        playsInline
        autoPlay
        disablePictureInPicture
        controlsList="nodownload noplaybackrate nofullscreen"
        data-idm-ignore="true"
        data-extension-element="ignore"
        onLoadedMetadata={() => {
          setReady(true);
          if (videoRef.current) {
            setDuration(videoRef.current.duration);
            if (videoRef.current.videoHeight) {
              setActualHeight(videoRef.current.videoHeight);
            }
            if (initialTime && initialTime > 0) {
              videoRef.current.currentTime = initialTime;
            }
          }
        }}
        onCanPlay={() => {
          if (videoRef.current?.videoHeight) {
            setActualHeight(videoRef.current.videoHeight);
          }
        }}
        onTimeUpdate={() => {
          if (!seeking && videoRef.current) {
            const t = videoRef.current.currentTime;
            if (simuliveEdgeSec !== null && t > maxAllowedTime + 2) {
              videoRef.current.currentTime = maxAllowedTime;
              setCurrentTime(maxAllowedTime);
              return;
            }
            setCurrentTime(t);
            onTimeProgress?.(t);
          }
        }}
        onError={() => onError?.("HTML5 video error")}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="h-full w-full object-contain bg-black select-none"
      />

      {/* Real-time DevTools Blackout Security Overlay */}
      {isDevToolsOpen && <DevToolsSecurityOverlay />}

      {/* Forensic Drifting Student Watermark */}
      <DynamicWatermark variant="floating" />

      {/* Gesture Ripple Animations (Double tap left/right) */}
      <AnimatePresence>
        {seekRipple === "left" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="pointer-events-none absolute left-12 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center justify-center h-24 w-24 rounded-full bg-black/60 border border-white/20 text-white"
          >
            <RotateCcw className="h-7 w-7" />
            <span className="text-xs font-bold mt-1">10s</span>
          </motion.div>
        )}
        {seekRipple === "right" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="pointer-events-none absolute right-12 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center justify-center h-24 w-24 rounded-full bg-black/60 border border-white/20 text-white"
          >
            <RotateCw className="h-7 w-7" />
            <span className="text-xs font-bold mt-1">10s</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Action Feedback HUD Toast */}
      <AnimatePresence>
        {hud && (
          <motion.div
            key={hud.id}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/90 border border-white/20 text-white text-xs font-semibold shadow-2xl tracking-wide"
          >
            {hud.icon}
            <span>{hud.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Bar: Title/Subtitle + Live Clock */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 z-20 flex items-start justify-between bg-gradient-to-b from-black/60 to-transparent p-3 sm:p-4 transition-opacity duration-300",
          controlsVisible || !playing ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        <div className="min-w-0 flex flex-col justify-center pr-3">
          {(isFullscreen || !hideTopTitleWhenNotFullscreen) && title && (
            <h2 className="truncate text-xs sm:text-sm font-bold text-white drop-shadow-md tracking-tight leading-tight">
              {title}
            </h2>
          )}
          {(isFullscreen || !hideTopTitleWhenNotFullscreen) && subtitle && (
            <p className="truncate text-[10px] sm:text-[11px] font-normal text-white/75 drop-shadow-sm leading-tight mt-0.5">
              {subtitle}
            </p>
          )}
        </div>

        <div className="shrink-0 flex items-center gap-2 pl-2">
          <LiveClock />
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close Player (Esc)"
              aria-label="Close Player"
              className="rounded-full p-1.5 hover:bg-white/20 text-white/80 hover:text-white transition active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Center Red Circular Play/Pause Button */}
      <AnimatePresence>
        {(!playing || controlsVisible) && (
          <motion.button
            key="center-play-btn"
            type="button"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            aria-label={playing ? "Pause" : "Play"}
            className="absolute left-1/2 top-1/2 z-20 flex h-14 w-14 sm:h-16 sm:w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-tr from-red-600 to-rose-500 hover:from-red-500 hover:to-rose-400 text-white shadow-[0_8px_30px_rgba(225,29,72,0.45)] ring-4 ring-white/20 hover:ring-white/40 transition-all duration-200 hover:scale-110 active:scale-95 cursor-pointer"
          >
            {playing ? (
              <Pause className="h-7 w-7 fill-current" />
            ) : (
              <Play className="h-7 w-7 fill-current translate-x-0.5" />
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* Bottom Control Bar */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-3 pt-4 sm:px-5 transition-opacity duration-200",
          controlsVisible || !playing ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={(e) => e.stopPropagation()}
      >

        {/* Modern Scrubber / Seek Bar */}
        <div
          ref={seekbarRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onMouseMove={handleSeekbarHover}
          onMouseLeave={handleSeekbarLeave}
          className="relative w-full py-2.5 cursor-pointer select-none group/seek touch-none"
        >
          {/* Hover Time Tooltip */}
          {hoverTooltip.visible && (
            <div
              className="pointer-events-none absolute -top-8 -translate-x-1/2 rounded-md bg-zinc-950 border border-white/20 px-2 py-0.5 text-[10px] font-mono font-bold text-white shadow-lg"
              style={{ left: `${hoverTooltip.x}px` }}
            >
              {formatTime(hoverTooltip.time)}
            </div>
          )}
          <div className="relative h-1 group-hover/seek:h-1.5 w-full rounded-full bg-white/25 transition-all">
            <div
              className="absolute left-0 top-0 h-full rounded-full bg-gradient-to-r from-red-600 via-rose-500 to-red-500 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
              style={{ width: `${duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0}%` }}
            />
            <div
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white shadow-md ring-2 ring-red-500/50 transition-transform group-hover/seek:scale-125"
              style={{ left: `${duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0}%` }}
            />
          </div>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              className="rounded-full p-2 hover:bg-white/15 text-white transition active:scale-95"
            >
              {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>

            {/* Live Indicator / Go Live Button */}
            {isLive && (
              isAtLiveEdge ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-bold shadow-xs select-none">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  <span>LIVE</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoLive}
                  title="Jump to live edge"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold animate-pulse shadow-md transition active:scale-95 cursor-pointer ring-1 ring-white/40"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                  <span>🔴 Go Live</span>
                </button>
              )
            )}

            <div className="flex items-center gap-1 group/vol">
              <button
                type="button"
                onClick={toggleMute}
                className="rounded-full p-2 hover:bg-white/15 text-white transition"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-red-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="hidden sm:block h-1 w-16 cursor-pointer appearance-none rounded-full bg-white/30 accent-red-500 transition-opacity"
              />
            </div>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              title="Rewind 10 seconds"
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/15 transition active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
              <span className="absolute text-[7px] font-extrabold leading-none select-none">10</span>
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              title="Forward 10 seconds"
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:text-white hover:bg-white/15 transition active:scale-95"
            >
              <RotateCw className="h-4 w-4" />
              <span className="absolute text-[7px] font-extrabold leading-none select-none">10</span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Chat Toggle Button — strictly visible only for Live classes */}
            {isLive && canShowChat && onChatToggle && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChatToggle();
                }}
                title={chatOpen ? "Hide Live Chat" : "Open Live Chat"}
                aria-label="Toggle Live Chat"
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 border",
                  chatOpen
                    ? "bg-red-600 text-white border-red-500 shadow-[0_0_12px_rgba(239,68,68,0.4)]"
                    : "bg-white/10 text-white/90 hover:bg-white/20 border-white/15"
                )}
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span className="text-[11px] font-bold">Chat</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowRemainingTime((v) => !v)}
              className="flex items-center px-2.5 py-1 rounded-full bg-black/40 border border-white/10 text-[11px] font-mono tabular-nums text-white/90 hover:text-white hover:bg-black/60 transition shadow-2xs"
            >
              {showRemainingTime ? (
                `-${formatTime(remainingTime)}`
              ) : (
                `${formatTime(displayTime)} / ${formatTime(duration)}`
              )}
            </button>

            {/* Dynamic Quality Selector (Matching actual video resolution) */}
            <div className="relative quality-menu-container">
              <button
                type="button"
                onClick={() => {
                  setShowQualityMenu((v) => !v);
                  setShowSpeedMenu(false);
                }}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold border transition tabular-nums shadow-2xs flex items-center gap-1",
                  showQualityMenu
                    ? "bg-red-600 text-white border-red-500"
                    : "bg-black/40 hover:bg-white/15 text-white/90 hover:text-white border-white/10 hover:border-white/20"
                )}
                title={`Video Quality (Max ${maxAvailableOption?.label || "1080p HD"})`}
              >
                <Settings className="h-3 w-3" />
                <span>{quality}</span>
              </button>
              {showQualityMenu && (
                <div className="absolute bottom-10 right-0 z-30 flex flex-col rounded-xl bg-zinc-950 border border-white/15 py-1.5 shadow-2xl ring-1 ring-black/50 max-h-56 overflow-y-auto w-36 divide-y divide-white/5 scrollbar-thin">
                  <div className="px-3 py-1 text-[10px] font-bold text-white/50 uppercase tracking-wider">
                    Quality (Max {maxAvailableOption?.label || "1080p HD"})
                  </div>
                  <div className="py-0.5">
                    {activeQualityOptions.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setVideoQuality(opt)}
                        className={cn(
                          "w-full px-3.5 py-1.5 text-left text-xs font-medium flex items-center justify-between transition hover:bg-white/10",
                          opt.label === quality ? "bg-red-600/25 text-red-400 font-bold" : "text-white/80 hover:text-white"
                        )}
                      >
                        <span>{opt.label}</span>
                        {opt.label === quality && <Check className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Speed Selector (Max 2.5x) */}
            <div className="relative speed-menu-container">
              <button
                type="button"
                onClick={() => {
                  setShowSpeedMenu((v) => !v);
                  setShowQualityMenu(false);
                }}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold border transition tabular-nums shadow-2xs",
                  showSpeedMenu
                    ? "bg-red-600 text-white border-red-500"
                    : "bg-black/40 hover:bg-white/15 text-white/90 hover:text-white border-white/10 hover:border-white/20"
                )}
                title="Playback Speed (Max 2.5x)"
              >
                {rate}x
              </button>
              {showSpeedMenu && (
                <div className="absolute bottom-10 right-0 z-30 flex flex-col rounded-xl bg-zinc-950 border border-white/15 py-1.5 shadow-2xl ring-1 ring-black/50 max-h-56 overflow-y-auto w-36 divide-y divide-white/5 scrollbar-thin">
                  <div className="px-3 py-1 text-[10px] font-bold text-white/50 uppercase tracking-wider">
                    Playback Speed
                  </div>
                  <div className="py-0.5">
                    {SPEED_OPTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSpeed(s)}
                        className={cn(
                          "w-full px-3.5 py-1.5 text-left text-xs font-medium flex items-center justify-between transition hover:bg-white/10",
                          s === rate ? "bg-red-600/25 text-red-400 font-bold" : "text-white/80 hover:text-white"
                        )}
                      >
                        <span>{s === 1 ? "1x (Normal)" : `${s}x`}</span>
                        {s === rate && <Check className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
              className="rounded-full p-2 hover:bg-white/15 text-white transition active:scale-95"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PlyrYouTubePlayer({
  videoId,
  title,
  isLive = false,
  scheduledAt = null,
  canShowChat = false,
  onChatToggle,
}: {
  videoId: string;
  title?: string;
  isLive?: boolean;
  scheduledAt?: string | null;
  canShowChat?: boolean;
  onChatToggle?: () => void;
}) {
  const [PlyrComp, setPlyrComp] = useState<any>(null);
  const [watermark, setWatermark] = useState<string>("");
  const plyrRef = useRef<any>(null);
  const initialSyncedRef = useRef(false);

  useEffect(() => {
    if (!isLive || !scheduledAt) return;
    const startMs = Date.parse(scheduledAt);
    if (Number.isNaN(startMs)) return;

    const enforceLiveEdge = () => {
      const inst = plyrRef.current?.plyr;
      if (!inst || typeof inst.currentTime !== "number") return;
      const liveEdge = Math.max(0, (Date.now() - startMs) / 1000);
      if (!initialSyncedRef.current && inst.duration > 0) {
        initialSyncedRef.current = true;
        inst.currentTime = Math.min(inst.duration, liveEdge);
      } else if (inst.currentTime > liveEdge + 1.5) {
        inst.currentTime = liveEdge;
      }
    };

    const iv = window.setInterval(enforceLiveEdge, 400);
    const attachIv = window.setInterval(() => {
      const inst = plyrRef.current?.plyr;
      if (!inst || (inst as any).__simuliveBound) return;
      (inst as any).__simuliveBound = true;
      inst.on?.("ready", enforceLiveEdge);
      inst.on?.("seeking", enforceLiveEdge);
      inst.on?.("timeupdate", enforceLiveEdge);
      window.clearInterval(attachIv);
    }, 300);

    return () => {
      window.clearInterval(iv);
      window.clearInterval(attachIv);
    };
  }, [isLive, scheduledAt]);

  useEffect(() => {
    let active = true;
    import("plyr-react")
      .then((mod) => {
        if (active) setPlyrComp(() => mod.Plyr);
      })
      .catch(() => {});
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const u = data?.user;
      const label = u?.email || u?.phone || "";
      if (label) setWatermark(label);
    });
    return () => {
      active = false;
    };
  }, []);

  const plyrSource = useMemo(
    () => ({
      type: "video" as const,
      sources: [
        {
          src: videoId,
          provider: "youtube" as const,
        },
      ],
    }),
    [videoId]
  );

  const isSimulive = Boolean(isLive && scheduledAt);
  const plyrOptions = useMemo(
    () => ({
      controls: isSimulive
        ? [
            "play-large",
            "play",
            "rewind",
            "progress",
            "current-time",
            "duration",
            "mute",
            "volume",
            "settings",
            "fullscreen",
          ]
        : [
            "play-large",
            "play",
            "rewind",
            "fast-forward",
            "progress",
            "current-time",
            "duration",
            "mute",
            "volume",
            "settings",
            "fullscreen",
          ],
      seekTime: 10,
      speed: { selected: 1, options: [0.75, 1, 1.25, 1.5, 1.75, 2] },
      youtube: {
        noCookie: true,
        rel: 0,
        showinfo: 0,
        iv_load_policy: 3,
        modestbranding: 1,
      },
    }),
    [isSimulive]
  );

  return (
    <div
      className="plyr-classroom-wrap relative h-full w-full overflow-hidden bg-black select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {PlyrComp ? (
        <PlyrComp ref={plyrRef} source={plyrSource} options={plyrOptions} />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-black text-xs text-white/70">
          Loading {title || "Lecture"}…
        </div>
      )}

      {watermark && (
        <div className="pointer-events-none absolute right-3 top-3 z-30 rounded-md bg-black/40 px-2.5 py-1 text-[10px] font-semibold tracking-wide text-white/50 backdrop-blur-[1px]">
          {watermark}
        </div>
      )}

      {isLive && canShowChat && onChatToggle && (
        <button
          type="button"
          onClick={onChatToggle}
          className="absolute left-3 top-3 z-30 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[11px] font-bold text-white border border-white/15 hover:bg-black/85 transition"
        >
          <MessageCircle className="h-3.5 w-3.5 text-red-400" />
          Live Chat
        </button>
      )}
    </div>
  );
}

function BunnyEmbedPlayer({
  embedUrl,
  title,
  isLive = false,
  scheduledAt = null,
}: {
  embedUrl: string;
  title?: string;
  isLive?: boolean;
  scheduledAt?: string | null;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const { isDevToolsOpen, handleContextMenu } = useDevToolsGuard();
  const isSimulive = Boolean(isLive && scheduledAt);
  const srcWithParams = useMemo(() => {
    if (!isSimulive) return embedUrl;
    const sep = embedUrl.includes("?") ? "&" : "?";
    return `${embedUrl}${sep}rememberPosition=false&autoplay=true`;
  }, [embedUrl, isSimulive]);

  useEffect(() => {
    if (!isSimulive || !scheduledAt) return;
    const startMs = Date.parse(scheduledAt);
    if (Number.isNaN(startMs)) return;

    let cancelled = false;
    let player: any = null;
    let guardTimer: number | null = null;

    const getLiveEdge = () => Math.max(0, (Date.now() - startMs) / 1000);

    const initPlayerJs = () => {
      if (cancelled || !iframeRef.current || !(window as any).playerjs?.Player) return;
      player = new (window as any).playerjs.Player(iframeRef.current);
      player.on("ready", () => {
        if (cancelled) return;
        const edge = getLiveEdge();
        if (edge > 1) player.setCurrentTime(edge);
        player.setPlaybackRate?.(1);

        player.on("timeupdate", (data: { seconds?: number }) => {
          const edgeNow = getLiveEdge();
          if (typeof data?.seconds === "number" && data.seconds > edgeNow + 2) {
            player.setCurrentTime(edgeNow);
          }
        });

        player.on("seeked", () => {
          player.getCurrentTime?.((sec: number) => {
            const edgeNow = getLiveEdge();
            if (typeof sec === "number" && sec > edgeNow + 2) {
              player.setCurrentTime(edgeNow);
            }
          });
        });

        player.on("playbackratechange", () => {
          player.setPlaybackRate?.(1);
        });

        guardTimer = window.setInterval(() => {
          player?.getCurrentTime?.((sec: number) => {
            const edgeNow = getLiveEdge();
            if (typeof sec === "number" && sec > edgeNow + 2) {
              player.setCurrentTime(edgeNow);
            }
          });
        }, 1000);
      });
    };

    if ((window as any).playerjs?.Player) {
      initPlayerJs();
    } else {
      const existing = document.querySelector('script[data-bunny-playerjs="1"]') as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener("load", initPlayerJs, { once: true });
      } else {
        const s = document.createElement("script");
        s.src = "https://assets.mediadelivery.net/playerjs/playerjs-latest.min.js";
        s.async = true;
        s.dataset.bunnyPlayerjs = "1";
        s.onload = initPlayerJs;
        document.head.appendChild(s);
      }
    }

    return () => {
      cancelled = true;
      if (guardTimer) window.clearInterval(guardTimer);
    };
  }, [isSimulive, scheduledAt, srcWithParams]);

  return (
    <div
      className="protected-content relative w-full h-full bg-black select-none overflow-hidden"
      onContextMenu={handleContextMenu}
    >
      <iframe
        ref={iframeRef}
        src={srcWithParams}
        title={title || "Video Lecture"}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="no-referrer"
        className="w-full h-full border-0"
      />
      <DynamicWatermark variant="floating" />
      {isDevToolsOpen && <DevToolsSecurityOverlay />}
    </div>
  );
}

type Props = {
  src: string;
  poster?: string;
  title?: string;
  subtitle?: string;
  className?: string;
  fullscreenTargetRef?: RefObject<HTMLElement | null>;
  chatComponent?: React.ReactNode;
  isLive?: boolean;
  scheduledAt?: string | null;
  chatVisible?: boolean;
  onChatToggle?: () => void;
  hideTopTitleWhenNotFullscreen?: boolean;
  onClose?: () => void;
};

export function VideoPlayer({
  src,
  poster,
  title,
  subtitle,
  className,
  fullscreenTargetRef,
  chatComponent,
  isLive = false,
  scheduledAt = null,
  chatVisible: externalChatVisible,
  onChatToggle: externalOnChatToggle,
  hideTopTitleWhenNotFullscreen = false,
  onClose,
}: Props) {
  const outerWrapRef = useRef<HTMLDivElement>(null);
  const [internalChatVisible, setInternalChatVisible] = useState(true);
  const chatVisible = externalChatVisible !== undefined ? externalChatVisible : internalChatVisible;
  const handleChatToggle = externalOnChatToggle ?? (() => setInternalChatVisible((v) => !v));

  const canShowChat = Boolean(chatComponent || externalOnChatToggle);

  const embedInfo = getEmbedableSource(src);

  // Default to clean YouTube player; automatically fall back to Direct Stream or Standard Embed when needed
  const [streamMode, setStreamMode] = useState<"direct" | "youtube" | "standard">("youtube");
  const [directTried, setDirectTried] = useState(false);
  const [fallbackTime, setFallbackTime] = useState<number>(() => embedInfo?.startTime || 0);

  useEffect(() => {
    if (embedInfo?.startTime && embedInfo.startTime > 0) {
      setFallbackTime(embedInfo.startTime);
    }
  }, [src, embedInfo?.startTime]);

  const displayTitle = title || embedInfo?.extractedTitle;
  const displaySubtitle = subtitle || (embedInfo?.isSpoilShield ? "SpoilShield" : undefined);

  const [directStreamUrl, setDirectStreamUrl] = useState<string | null>(null);

  useEffect(() => {
    setStreamMode("youtube");
    setDirectTried(false);
    setFallbackTime(0);
    setDirectStreamUrl(null);
  }, [src]);

  useEffect(() => {
    if (embedInfo?.type !== "youtube" || !embedInfo.videoId) {
      setDirectStreamUrl(null);
      return;
    }
    let active = true;
    const vid = embedInfo.videoId;
    import("@/lib/stream-auth.functions")
      .then(({ getStreamPlaybackUrl }) => getStreamPlaybackUrl({ data: { videoId: vid } }))
      .then((res) => {
        if (active && res?.url) {
          setDirectStreamUrl(res.url);
        }
      })
      .catch(() => {
        if (active) setDirectStreamUrl(null);
      });
    return () => {
      active = false;
    };
  }, [embedInfo?.type, embedInfo?.videoId]);

  if (!src?.trim()) {
    return <VideoUnavailable message="No video link has been added for this class yet." className={className} />;
  }

  if (!embedInfo) {
    return <VideoUnavailable message="Invalid video URL format." className={className} />;
  }

  const effectiveFullscreenRef = (fullscreenTargetRef || outerWrapRef) as RefObject<HTMLElement | null>;

  const handleEmbedRestricted = () => {
    if (!directTried && directStreamUrl) {
      setDirectTried(true);
      setStreamMode("direct");
    }
  };

  return (
    <motion.div
      ref={outerWrapRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn(
        "group relative flex flex-row bg-black overflow-hidden transition-all duration-300 w-full h-full rounded-2xl border border-zinc-800 shadow-xl",
        !className?.includes("h-") && !className?.includes("aspect-") && "aspect-video",
        className
      )}
    >
      <div className="flex-1 relative min-w-0 h-full w-full flex items-center justify-center bg-black overflow-hidden">
        {(embedInfo.type as string) === "bunny" ? (
          <BunnyEmbedPlayer
            embedUrl={embedInfo.embedUrl}
            title={displayTitle}
            isLive={isLive}
            scheduledAt={scheduledAt}
          />
        ) : embedInfo.type === "drive" ? (
          <div
            className="protected-content relative w-full h-full bg-black select-none overflow-hidden"
            onContextMenu={(e) => e.preventDefault()}
          >
            <iframe
              src={embedInfo.embedUrl}
              title={displayTitle || "Video Lecture"}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              referrerPolicy="origin"
              className="w-full h-full border-0"
            />
            <DynamicWatermark variant="floating" />
          </div>
        ) : embedInfo.type === "youtube" && embedInfo.videoId ? (
          streamMode === "standard" ? (
            <div
              className="protected-content relative w-full h-full bg-black overflow-hidden select-none"
              onContextMenu={(e) => e.preventDefault()}
            >
              <iframe
                key={`std-${embedInfo.videoId}`}
                src={`https://www.youtube-nocookie.com/embed/${embedInfo.videoId}?autoplay=1&controls=0&disablekb=1&rel=0&modestbranding=1&iv_load_policy=3&cc_load_policy=0&playsinline=1${fallbackTime > 0 ? `&start=${Math.floor(fallbackTime)}` : ""}`}
                title={title || "Video Lecture"}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy={(embedInfo.type as string) === "bunny" ? "no-referrer" : "origin"}
                className="w-full h-full border-0"
              />
              <DynamicWatermark variant="floating" />
              <button
                type="button"
                onClick={() => setStreamMode("youtube")}
                className="absolute top-3 right-3 z-20 rounded-full bg-black/75 hover:bg-black text-white/90 border border-white/20 px-3 py-1 text-[10px] font-bold transition"
              >
                Switch to Clean Player
              </button>
            </div>
          ) : streamMode === "direct" && directStreamUrl ? (
            <CustomHtml5Player
              key={`direct-${embedInfo.videoId}`}
              src={directStreamUrl}
              streamType={isLive ? "hls" : "mp4"}
              poster={poster}
              title={displayTitle}
              subtitle={displaySubtitle}
              canShowChat={canShowChat}
              chatOpen={chatVisible}
              onChatToggle={handleChatToggle}
              isLive={isLive}
              initialTime={fallbackTime}
              onTimeProgress={(t) => setFallbackTime(t)}
              onError={(err) => {
                console.warn("[VideoPlayer] Direct stream proxy failed, switching to YouTube player:", err);
                setDirectTried(true);
                setStreamMode("youtube");
              }}
              fullscreenTargetRef={effectiveFullscreenRef}
              hideTopTitleWhenNotFullscreen={hideTopTitleWhenNotFullscreen}
              onClose={onClose}
              sourceBadge="direct"
              onToggleSourceMode={() => setStreamMode("youtube")}
            />
          ) : (
            <CustomYouTubePlayer
              key={embedInfo.videoId}
              videoId={embedInfo.videoId}
              title={displayTitle}
              subtitle={displaySubtitle}
              isLive={isLive}
              scheduledAt={scheduledAt}
              canShowChat={canShowChat}
              chatOpen={chatVisible}
              onChatToggle={handleChatToggle}
              initialTime={fallbackTime}
              onTimeProgress={(t) => setFallbackTime(t)}
              fullscreenTargetRef={effectiveFullscreenRef}
              hideTopTitleWhenNotFullscreen={hideTopTitleWhenNotFullscreen}
              onClose={onClose}
              onEmbedRestricted={handleEmbedRestricted}
              onToggleSourceMode={directStreamUrl ? () => setStreamMode("direct") : undefined}
              onSwitchStandard={() => setStreamMode("standard")}
            />
          )
        ) : embedInfo.type === "youtube" ? (
          <CustomYouTubePlayer
            key={embedInfo.videoId || "yt-fallback"}
            videoId={embedInfo.videoId || extractYouTubeId(src) || ""}
            title={displayTitle}
            subtitle={displaySubtitle}
            isLive={isLive}
            scheduledAt={scheduledAt}
            canShowChat={canShowChat}
            chatOpen={chatVisible}
            onChatToggle={handleChatToggle}
            initialTime={fallbackTime}
            onTimeProgress={(t) => setFallbackTime(t)}
            fullscreenTargetRef={effectiveFullscreenRef}
            hideTopTitleWhenNotFullscreen={hideTopTitleWhenNotFullscreen}
            onClose={onClose}
          />
        ) : (
          <CustomHtml5Player
            key={embedInfo.embedUrl}
            src={embedInfo.embedUrl}
            poster={poster}
            title={displayTitle}
            subtitle={displaySubtitle}
            canShowChat={canShowChat}
            chatOpen={chatVisible}
            onChatToggle={handleChatToggle}
            isLive={isLive}
            scheduledAt={scheduledAt}
            fullscreenTargetRef={effectiveFullscreenRef}
            hideTopTitleWhenNotFullscreen={hideTopTitleWhenNotFullscreen}
            onClose={onClose}
          />
        )}
      </div>

      {chatComponent && chatVisible && canShowChat && (
        <div className="absolute inset-y-0 right-0 w-full max-w-[380px] md:relative md:w-[360px] lg:w-[400px] shrink-0 border-l border-white/10 h-full flex flex-col bg-[#0f0f0f] animate-in slide-in-from-right duration-150 z-40 shadow-2xl">
          {chatComponent}
        </div>
      )}
    </motion.div>
  );
}

function VideoUnavailable({ message, className }: { message: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl bg-zinc-900 p-6 text-center text-sm text-zinc-300 border border-zinc-800",
        className
      )}
    >
      <AlertTriangle className="h-8 w-8 text-amber-400" />
      <p>{message}</p>
    </div>
  );
}

