/**
 * Server-side integration for Recourse ADMT decision & appeal tracking.
 * Reads API key strictly from process.env.RECOURSE_API_KEY — never hardcoded.
 */

export interface RecourseDecisionInput {
  subjectRef: string;
  subjectName: string;
  outcome: string;
  plainExplanation: string;
  preUseNoticeShown?: boolean;
}

export interface RecourseDecisionResult {
  decisionId?: string;
  appealUrl?: string;
}

const RECOURSE_ENDPOINT = "https://recourse-admt.onrender.com/v1/decisions";

export async function logRecourseDecision(
  input: RecourseDecisionInput
): Promise<RecourseDecisionResult | null> {
  const apiKey = process.env.RECOURSE_API_KEY;
  if (!apiKey) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const resp = await fetch(RECOURSE_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        modelSlug: "sarvodaya-exam-ai",
        subjectRef: input.subjectRef,
        subjectName: input.subjectName,
        outcome: input.outcome,
        plainExplanation: input.plainExplanation,
        preUseNoticeShown: input.preUseNoticeShown ?? true,
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      return null;
    }

    const data = (await resp.json().catch(() => null)) as Record<string, any> | null;
    if (!data) return null;

    return {
      decisionId: typeof data.id === "string" ? data.id : data.decisionId,
      appealUrl: typeof data.appealUrl === "string" ? data.appealUrl : undefined,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
