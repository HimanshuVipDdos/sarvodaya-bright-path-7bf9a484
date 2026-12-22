import { supabase } from "@/integrations/supabase/client";

export type PracticeHintMode = "solving_subjects" | "all" | "maths_only" | "off";

export interface CbtHintSettings {
  test_series_hints_enabled: boolean;
  practice_hint_mode: PracticeHintMode;
}

export const DEFAULT_CBT_HINT_SETTINGS: CbtHintSettings = {
  test_series_hints_enabled: false,
  practice_hint_mode: "solving_subjects",
};

const STORAGE_KEY = "sarvodaya_cbt_hint_settings";

export async function fetchCbtHintSettings(): Promise<CbtHintSettings> {
  try {
    const { data } = await (supabase.from("site_settings" as any) as any)
      .select("value")
      .eq("key", "cbt_hint_settings")
      .maybeSingle();
    if (data?.value) {
      const parsed = typeof data.value === "string" ? JSON.parse(data.value) : data.value;
      return { ...DEFAULT_CBT_HINT_SETTINGS, ...parsed };
    }
  } catch {}
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_CBT_HINT_SETTINGS, ...JSON.parse(raw) };
    } catch {}
  }
  return DEFAULT_CBT_HINT_SETTINGS;
}

export async function saveCbtHintSettings(settings: CbtHintSettings): Promise<void> {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {}
  }
  await (supabase.from("site_settings" as any) as any).upsert(
    { key: "cbt_hint_settings", value: settings },
    { onConflict: "key" },
  );
}

export function shouldShowHintForQuestion(
  settings: CbtHintSettings,
  isPracticeMode: boolean,
  subjectOrTopic?: string | null,
): boolean {
  if (!isPracticeMode) {
    return settings.test_series_hints_enabled;
  }
  const mode = settings.practice_hint_mode;
  if (mode === "all") return true;
  if (mode === "off") return false;
  const s = (subjectOrTopic || "").toLowerCase();
  if (mode === "maths_only") {
    return /math|quant|algebra|trig|geom|calc|arith/i.test(s);
  }
  // solving_subjects (default): Maths, Physics, Chemistry, Quantitative Aptitude, Reasoning
  return /math|phys|chem|quant|reason|algebra|trig|geom|calc|arith/i.test(s);
}
