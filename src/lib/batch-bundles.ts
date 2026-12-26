import type { SupabaseClient } from "@supabase/supabase-js";

export interface BatchBundleRule {
  included_batch_ids: string[];
  included_test_categories: string[];
}

export type BatchBundlesConfig = Record<string, BatchBundleRule>;

const BUNDLE_CONFIG_CATEGORY = "batch_bundles_config";

export async function fetchBatchBundlesConfig(
  supabase: SupabaseClient
): Promise<BatchBundlesConfig> {
  try {
    const { data, error } = await supabase
      .from("site_content")
      .select("title, body")
      .eq("category", BUNDLE_CONFIG_CATEGORY);
    if (error || !data) return {};
    const config: BatchBundlesConfig = {};
    for (const row of data) {
      if (!row.title) continue;
      try {
        const parsed = typeof row.body === "string" ? JSON.parse(row.body) : row.body;
        if (parsed && typeof parsed === "object") {
          config[row.title] = {
            included_batch_ids: Array.isArray(parsed.included_batch_ids)
              ? parsed.included_batch_ids
              : [],
            included_test_categories: Array.isArray(parsed.included_test_categories)
              ? parsed.included_test_categories
              : [],
          };
        }
      } catch {
        // Ignore malformed JSON entries
      }
    }
    return config;
  } catch {
    return {};
  }
}

export async function saveBatchBundleRule(
  supabase: SupabaseClient,
  batchId: string,
  rule: BatchBundleRule
): Promise<void> {
  const payload = {
    category: BUNDLE_CONFIG_CATEGORY,
    title: batchId,
    body: JSON.stringify({
      included_batch_ids: rule.included_batch_ids,
      included_test_categories: rule.included_test_categories,
    }),
    is_published: true,
  };

  const { data: existing } = await supabase
    .from("site_content")
    .select("id")
    .eq("category", BUNDLE_CONFIG_CATEGORY)
    .eq("title", batchId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("site_content")
      .update({ body: payload.body })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("site_content").insert(payload);
    if (error) throw error;
  }
}

/**
 * Automatically grants enrollment access to any bundled free batches
 * configured for `parentBatchId`. Idempotent — skips already-enrolled batches.
 */
export async function grantBundledEnrollments(
  supabase: SupabaseClient,
  userId: string,
  parentBatchId: string
): Promise<string[]> {
  if (!userId || !parentBatchId) return [];
  const config = await fetchBatchBundlesConfig(supabase);
  const rule = config[parentBatchId];
  if (!rule?.included_batch_ids?.length) return [];

  const granted: string[] = [];
  for (const childBatchId of rule.included_batch_ids) {
    if (childBatchId === parentBatchId) continue;
    const { data: existing } = await supabase
      .from("enrollments")
      .select("id")
      .eq("user_id", userId)
      .eq("batch_id", childBatchId)
      .maybeSingle();
    if (existing?.id) continue;

    const { error } = await supabase.from("enrollments").insert({
      user_id: userId,
      batch_id: childBatchId,
      status: "active",
    } as any);
    if (!error) granted.push(childBatchId);
  }
  return granted;
}

/**
 * Checks whether a paid CBT test is automatically unlocked by any
 * enrolled batch's bundle rule.
 */
export function isTestUnlockedByBundle(
  testExamCategory: string | null | undefined,
  enrolledBatchIds: string[],
  config: BatchBundlesConfig
): boolean {
  if (!testExamCategory || !enrolledBatchIds.length) return false;
  const target = testExamCategory.trim().toLowerCase();
  for (const batchId of enrolledBatchIds) {
    const cats = config[batchId]?.included_test_categories ?? [];
    if (cats.some((c) => target.includes(c.trim().toLowerCase()))) {
      return true;
    }
  }
  return false;
}
