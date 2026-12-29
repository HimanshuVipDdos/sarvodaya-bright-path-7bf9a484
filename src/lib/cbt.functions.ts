import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseCbtTestMeta, parseQuestionRichContent, buildFinalQuestionText } from "@/lib/cbt-pyq-utils";
import { z } from "zod";

const testIdSchema = z.object({ test_id: z.string().uuid("Invalid test ID format"), reattempt: z.boolean().optional(), practice_mode: z.boolean().optional() }).strict();
const attemptIdSchema = z.object({ attempt_id: z.string().uuid("Invalid attempt ID format") }).strict();
const submitCbtSchema = z.object({
  attempt_id: z.string().uuid("Invalid attempt ID format"),
  answers: z.array(z.object({
    question_id: z.string().uuid("Invalid question ID format"),
    selected_option: z.enum(["a", "b", "c", "d"]).nullable()
  }).strict()),
  time_spent_by_question: z.record(z.string(), z.number().nonnegative()).optional(),
  bookmarked_question_ids: z.array(z.string()).optional(),
  proctoring_logs: z.array(z.object({
    question_number: z.number(),
    question_id: z.string().max(80).optional(),
    reason: z.string().max(240),
    timestamp: z.string().max(80),
  })).max(200).optional(),
}).strict();

export const syncCbtAttemptProgress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => submitCbtSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: attempt, error: attErr } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .select("id,test_id,user_id,status")
      .eq("id", data.attempt_id)
      .maybeSingle();
    if (attErr || !attempt || attempt.user_id !== context.userId || attempt.status !== "in_progress") {
      return { ok: false };
    }

    const candidateQIds = data.answers.filter((a) => a.selected_option !== null).map((a) => a.question_id);
    if (candidateQIds.length === 0) return { ok: true, synced: 0 };

    // Only accept answers for questions that genuinely belong to this attempt's test
    const { data: validQs } = await (supabaseAdmin as any)
      .from("cbt_questions")
      .select("id")
      .eq("test_id", attempt.test_id)
      .in("id", candidateQIds);
    const validQSet = new Set((validQs ?? []).map((q: any) => String(q.id)));

    const rows = data.answers
      .filter((a) => a.selected_option !== null && validQSet.has(a.question_id))
      .map((a) => ({
        attempt_id: attempt.id,
        question_id: a.question_id,
        selected_option: a.selected_option,
        is_correct: false,
      }));

    if (rows.length > 0) {
      for (let i = 0; i < rows.length; i += 500) {
        await supabaseAdmin
          .from("cbt_answers")
          .upsert(rows.slice(i, i + 500), { onConflict: "attempt_id,question_id" });
      }
    }

    return { ok: true, synced: rows.length };
  });

async function fetchAllPaginated<T = any>(
  buildPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>
): Promise<T[]> {
  const PAGE = 1000;
  const all: T[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await buildPage(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const batch = data ?? [];
    all.push(...batch);
    if (batch.length < PAGE) break;
    offset += PAGE;
  }
  return all;
}

// ---------- Start (or resume) an attempt ----------
export const startCbtAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => testIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    // Confirm the test is published & the user is eligible (re-checked here
    // even though RLS also checks this, since we use the admin client below).
    const { data: test, error: testErr } = await (context.supabase as any)
      .from("cbt_tests")
      .select("id,title,description,duration_minutes,marks_per_question,negative_marking,negative_marks,is_published,access_mode,batch_id,question_limit")
      .eq("id", data.test_id)
      .maybeSingle();
    if (testErr) throw new Error(testErr.message);
    if (!test || !test.is_published) throw new Error("This test is not available.");

    const { hintPolicy, testType, cleanDescription } = parseCbtTestMeta(test.description);

    // Check existing attempts for this user & test (oldest first = official attempt)
    const { data: existingList } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .select("id,status,question_ids,started_at")
      .eq("test_id", data.test_id)
      .eq("user_id", userId)
      .order("started_at", { ascending: true });

    const attemptsForUser = existingList ?? [];
    const inProgress = attemptsForUser.find((a: any) => a.status === "in_progress");
    const firstSubmitted = attemptsForUser.find((a: any) => a.status === "submitted");

    const isEffectivePractice =
      testType === "practice" ||
      Boolean(data.practice_mode) ||
      /\bpractice\b/i.test(String(test.title || ""));

    if (!isEffectivePractice && !inProgress && firstSubmitted && !data.reattempt) {
      return {
        already_submitted: true,
        attempt_id: firstSubmitted.id,
        test_id: data.test_id,
        test: {
          id: test.id,
          title: test.title,
          description: cleanDescription || null,
          duration_minutes: test.duration_minutes,
          negative_marking: !!test.negative_marking,
          negative_marks: Number(test.negative_marks ?? 0),
          hint_policy: hintPolicy,
          test_type: testType,
        },
        questions: [],
      };
    }

    let attemptId = inProgress?.id as string | undefined;
    let questionIds = inProgress?.question_ids as string[] | null | undefined;
    let isPracticeReattempt = false;

    if (!attemptId) {
      const { data: created, error: insErr } = await (supabaseAdmin as any)
        .from("cbt_attempts")
        .insert({ test_id: data.test_id, user_id: userId, status: "in_progress" })
        .select("id")
        .single();
      if (insErr) {
        if (
          (data.reattempt || isEffectivePractice) &&
          firstSubmitted &&
          (insErr.code === "23505" || String(insErr.message).includes("cbt_attempts_test_id_user_id_key"))
        ) {
          attemptId = firstSubmitted.id;
          questionIds = firstSubmitted.question_ids;
          isPracticeReattempt = true;
        } else {
          throw new Error(insErr.message);
        }
      } else {
        attemptId = created.id;
      }
    }

    const selectCols = testType === "practice"
      ? "id,question_text,option_a,option_b,option_c,option_d,correct_option,marks,sort_order,topic"
      : "id,question_text,option_a,option_b,option_c,option_d,marks,sort_order,topic";

    const allQuestions = await fetchAllPaginated((from, to) =>
      supabaseAdmin
        .from("cbt_questions")
        .select(selectCols)
        .eq("test_id", data.test_id)
        .order("sort_order", { ascending: true })
        .range(from, to)
    );

    let questions = allQuestions;

    // If the admin capped the question count, give each student a fixed
    // random subset (picked once, then reused on resume so it never changes
    // mid-attempt) instead of the full bank.
    if (test.question_limit && test.question_limit > 0 && questions.length > test.question_limit) {
      if (!questionIds || questionIds.length === 0) {
        const shuffled = [...questions].sort(() => Math.random() - 0.5);
        questionIds = shuffled.slice(0, test.question_limit).map((q: any) => q.id);
        await (supabaseAdmin as any).from("cbt_attempts").update({ question_ids: questionIds }).eq("id", attemptId);
      }
      const idSet = new Set(questionIds);
      questions = questions.filter((q: any) => idSet.has(q.id));
    }

    // Never leak <!-- SOLUTION --> to client during live exam; extract hint separately
    // For Practice Sets (testType === "practice"), include correct_option & solution for instant feedback
    const safeQuestions = questions.map((q: any) => {
      const parsed = parseQuestionRichContent(q.question_text, q.topic);
      const safeText = parsed.pyq
        ? buildFinalQuestionText(parsed.cleanText, undefined, parsed.pyq, undefined)
        : parsed.cleanText;
      return {
        ...q,
        question_text: safeText,
        hint: hintPolicy === "disabled" ? null : (parsed.hint || null),
        ...(testType === "practice"
          ? {
              correct_option: q.correct_option,
              solution: parsed.explanation || null,
            }
          : {}),
      };
    });

    return {
      attempt_id: attemptId,
      is_practice_reattempt: isPracticeReattempt,
      test: {
        id: test.id,
        title: test.title,
        description: cleanDescription || null,
        duration_minutes: test.duration_minutes,
        negative_marking: !!test.negative_marking,
        negative_marks: Number(test.negative_marks ?? 0),
        hint_policy: hintPolicy,
        test_type: testType,
      },
      questions: safeQuestions,
    };
  });

export const gradePracticeReattempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        test_id: z.string().uuid(),
        answers: z.array(
          z.object({
            question_id: z.string().uuid(),
            selected_option: z.enum(["a", "b", "c", "d"]).nullable(),
          }),
        ),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    // Verify the caller is authorized to access this test under RLS
    const { data: accessibleTest, error: accessErr } = await (context.supabase as any)
      .from("cbt_tests")
      .select("id")
      .eq("id", data.test_id)
      .maybeSingle();
    if (accessErr || !accessibleTest) {
      throw new Error("Forbidden: You do not have access to this test.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: test } = await (supabaseAdmin as any)
      .from("cbt_tests")
      .select("description,negative_marking,negative_marks,results_published")
      .eq("id", data.test_id)
      .maybeSingle();

    const { testType } = parseCbtTestMeta(test?.description);

    const { data: officialRow } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .select("id,score,max_score,correct_count,wrong_count,unanswered_count,submitted_at")
      .eq("test_id", data.test_id)
      .eq("user_id", context.userId)
      .eq("status", "submitted")
      .order("started_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    // Prevent answer-key oracle abuse during live exams or before results are declared
    if (testType !== "practice") {
      if (!officialRow) {
        throw new Error("Forbidden: Submit your official attempt before practicing or checking answers.");
      }
      if (test?.results_published === false) {
        throw new Error("Forbidden: Results for this test have not been declared yet.");
      }
    }

    const allQuestions = await fetchAllPaginated((from, to) =>
      supabaseAdmin
        .from("cbt_questions")
        .select("id,correct_option,marks")
        .eq("test_id", data.test_id)
        .range(from, to),
    );

    const negOn = !!test?.negative_marking;
    const negMarks = Number(test?.negative_marks ?? 0);
    const ansMap = new Map(data.answers.map((a) => [a.question_id, a.selected_option]));

    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    let score = 0;
    let maxScore = 0;

    for (const q of allQuestions) {
      const m = Number(q.marks ?? 1);
      maxScore += m;
      const sel = ansMap.get(q.id) ?? null;
      if (sel == null) {
        unansweredCount += 1;
      } else if (sel === q.correct_option) {
        correctCount += 1;
        score += m;
      } else {
        wrongCount += 1;
        if (negOn) score -= negMarks;
      }
    }

    score = Math.max(0, Math.round(score * 100) / 100);
    return {
      score,
      max_score: maxScore,
      correct_count: correctCount,
      wrong_count: wrongCount,
      unanswered_count: unansweredCount,
      official_attempt: officialRow
        ? {
            attempt_id: officialRow.id,
            score: Number(officialRow.score ?? 0),
            max_score: Number(officialRow.max_score ?? maxScore),
            correct_count: Number(officialRow.correct_count ?? 0),
            wrong_count: Number(officialRow.wrong_count ?? 0),
            unanswered_count: Number(officialRow.unanswered_count ?? 0),
            submitted_at: officialRow.submitted_at ?? null,
          }
        : null,
    };
  });

// ---------- Submit & grade an attempt (server-side only) ----------
export const submitCbtAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => submitCbtSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const { data: attempt, error: attErr } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .select("id,test_id,user_id,status,question_ids")
      .eq("id", data.attempt_id)
      .maybeSingle();
    if (attErr) throw new Error(attErr.message);
    if (!attempt || attempt.user_id !== userId) throw new Error("Attempt not found.");
    if (attempt.status === "submitted") throw new Error("This test was already submitted.");

    const { data: test, error: testErr } = await (supabaseAdmin as any)
      .from("cbt_tests")
      .select("negative_marking,negative_marks")
      .eq("id", attempt.test_id)
      .maybeSingle();
    if (testErr) throw new Error(testErr.message);

    const allQuestions = await fetchAllPaginated((from, to) =>
      supabaseAdmin
        .from("cbt_questions")
        .select("id,correct_option,marks,topic")
        .eq("test_id", attempt.test_id)
        .range(from, to)
    );

    // Only grade the subset the student was actually shown (relevant when
    // the test has a question_limit), so questions they never saw don't
    // count as "unanswered" against them.
    const attemptQuestionIds = attempt.question_ids as string[] | null;
    const questions = attemptQuestionIds && attemptQuestionIds.length > 0
      ? allQuestions.filter((q) => attemptQuestionIds.includes(q.id))
      : allQuestions;

    const negativeMarkingOn = !!test?.negative_marking;
    const negativeMarks = Number(test?.negative_marks ?? 0);

    const answerMap = new Map(data.answers.map((a) => [a.question_id, a.selected_option]));
    const topicBreakdown: Record<string, { correct: number; wrong: number; unanswered: number }> = {};

    let correctCount = 0, wrongCount = 0, unansweredCount = 0, score = 0, maxScore = 0;
    const answerRows: { attempt_id: string; question_id: string; selected_option: string | null; is_correct: boolean }[] = [];

    for (const q of questions) {
      const topic = q.topic || "General";
      topicBreakdown[topic] ??= { correct: 0, wrong: 0, unanswered: 0 };
      maxScore += Number(q.marks ?? 1);

      const selected = answerMap.get(q.id) ?? null;
      const isCorrect = selected != null && selected === q.correct_option;

      if (selected == null) {
        unansweredCount += 1;
        topicBreakdown[topic].unanswered += 1;
      } else if (isCorrect) {
        correctCount += 1;
        score += Number(q.marks ?? 1);
        topicBreakdown[topic].correct += 1;
      } else {
        wrongCount += 1;
        if (negativeMarkingOn) score -= negativeMarks;
        topicBreakdown[topic].wrong += 1;
      }

      answerRows.push({
        attempt_id: attempt.id,
        question_id: q.id,
        selected_option: selected,
        is_correct: isCorrect,
      });
    }

    // Round to 2 decimals FIRST to kill floating-point drift from repeated
    // subtraction (e.g. 2 - 0.33 - 0.33 in raw JS math becomes
    // 1.3399999999999999 instead of 1.34). Then floor at 0.
    score = Math.round(score * 100) / 100;
    score = Math.max(0, score);

    for (let i = 0; i < answerRows.length; i += 500) {
      const chunk = answerRows.slice(i, i + 500);
      const { error: ansErr } = await supabaseAdmin
        .from("cbt_answers")
        .upsert(chunk, { onConflict: "attempt_id,question_id" });
      if (ansErr) throw new Error(ansErr.message);
    }

    const topicBreakdownPayload: Record<string, any> = {
      ...topicBreakdown,
      __meta: {
        time_spent_by_question: data.time_spent_by_question ?? {},
        bookmarked_question_ids: data.bookmarked_question_ids ?? [],
        proctoring_logs: (data as any).proctoring_logs ?? [],
      },
    };

    const { error: updErr } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .update({
        status: "submitted",
        submitted_at: new Date().toISOString(),
        total_questions: questions.length,
        correct_count: correctCount,
        wrong_count: wrongCount,
        unanswered_count: unansweredCount,
        score,
        max_score: maxScore,
        topic_breakdown: topicBreakdownPayload,
      })
      .eq("id", attempt.id);
    if (updErr) throw new Error(updErr.message);

    return { attempt_id: attempt.id };
  });

// ---------- Guest Free Mock Test Flow (no login until submission) ----------
export const getGuestFreeTests = createServerFn({ method: "GET" })
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: tests, error } = await (supabaseAdmin as any)
      .from("cbt_tests")
      .select("id,title,description,duration_minutes,question_limit")
      .eq("access_mode", "free")
      .eq("is_published", true)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    const testIds = (tests ?? []).map((t: any) => t.id);
    const qCountsMap = new Map<string, number>();
    if (testIds.length > 0) {
      const qRows = await fetchAllPaginated((from, to) =>
        supabaseAdmin
          .from("cbt_questions")
          .select("test_id")
          .in("test_id", testIds)
          .range(from, to)
      );
      for (const q of qRows) {
        qCountsMap.set(q.test_id, (qCountsMap.get(q.test_id) ?? 0) + 1);
      }
    }

    return {
      tests: (tests ?? []).map((t: any) => ({
        ...t,
        question_count: qCountsMap.get(t.id) ?? 0,
        attempt: null,
        total_attempts: 0,
        rank: null,
        percentile: null,
        topper_score: null,
      })),
    };
  });

export const getGuestFreeTestForAttempt = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ test_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: test, error: testErr } = await (supabaseAdmin as any)
      .from("cbt_tests")
      .select("id,title,description,duration_minutes,marks_per_question,negative_marking,negative_marks,is_published,access_mode,question_limit")
      .eq("id", data.test_id)
      .maybeSingle();

    if (testErr) throw new Error(testErr.message);
    if (!test || !test.is_published) throw new Error("This test is not available.");
    if (test.access_mode !== "free") {
      throw new Error("AUTH_REQUIRED_PAID_TEST");
    }

    const { hintPolicy, testType, cleanDescription } = parseCbtTestMeta(test.description);

    const allQuestions = await fetchAllPaginated((from, to) =>
      supabaseAdmin
        .from("cbt_questions")
        .select("id,question_text,option_a,option_b,option_c,option_d,marks,sort_order,topic")
        .eq("test_id", data.test_id)
        .order("sort_order", { ascending: true })
        .range(from, to)
    );

    let questions = allQuestions;
    if (test.question_limit && test.question_limit > 0 && questions.length > test.question_limit) {
      const shuffled = [...questions].sort(() => Math.random() - 0.5);
      questions = shuffled.slice(0, test.question_limit);
    }

    // Never leak <!-- SOLUTION --> or correct_option to guest client during active exam
    const safeQuestions = questions.map((q: any) => {
      const parsed = parseQuestionRichContent(q.question_text, q.topic);
      const safeText = parsed.pyq
        ? buildFinalQuestionText(parsed.cleanText, undefined, parsed.pyq, undefined)
        : parsed.cleanText;
      return {
        ...q,
        question_text: safeText,
        hint: hintPolicy === "disabled" ? null : (parsed.hint || null),
      };
    });

    return {
      attempt_id: "guest",
      is_guest: true,
      is_practice_reattempt: false,
      test: {
        id: test.id,
        title: test.title,
        description: cleanDescription || null,
        duration_minutes: test.duration_minutes,
        negative_marking: !!test.negative_marking,
        negative_marks: Number(test.negative_marks ?? 0),
        hint_policy: hintPolicy,
        test_type: testType,
        is_free: true,
      },
      questions: safeQuestions,
    };
  });

const submitGuestSchema = z.object({
  test_id: z.string().uuid(),
  question_ids: z.array(z.string().uuid()).optional(),
  answers: z.array(
    z.object({
      question_id: z.string().uuid(),
      selected_option: z.enum(["a", "b", "c", "d"]).nullable(),
    })
  ),
  time_spent_by_question: z.record(z.string(), z.number().int().min(0)).optional(),
  bookmarked_question_ids: z.array(z.string().uuid()).optional(),
});

export const submitGuestTestAttempt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => submitGuestSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const { data: test, error: testErr } = await (supabaseAdmin as any)
      .from("cbt_tests")
      .select("id,is_published,access_mode,negative_marking,negative_marks,question_limit")
      .eq("id", data.test_id)
      .maybeSingle();
    if (testErr) throw new Error(testErr.message);
    if (!test || !test.is_published) throw new Error("Test not found.");
    if (test.access_mode !== "free") throw new Error("Paid tests require enrollment.");

    // Idempotency: if user already submitted this free test, return existing official attempt
    const { data: existingList } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .select("id,status")
      .eq("test_id", data.test_id)
      .eq("user_id", userId)
      .order("started_at", { ascending: true });

    const submitted = (existingList ?? []).find((a: any) => a.status === "submitted");
    if (submitted) {
      return { attempt_id: submitted.id, test_id: data.test_id };
    }

    let attemptId = (existingList ?? []).find((a: any) => a.status === "in_progress")?.id as string | undefined;
    if (!attemptId) {
      const { data: created, error: insErr } = await (supabaseAdmin as any)
        .from("cbt_attempts")
        .insert({
          test_id: data.test_id,
          user_id: userId,
          status: "in_progress",
          question_ids: data.question_ids ?? null,
        })
        .select("id")
        .single();
      if (insErr) throw new Error(insErr.message);
      attemptId = created.id;
    }

    const allQuestions = await fetchAllPaginated((from, to) =>
      supabaseAdmin
        .from("cbt_questions")
        .select("id,correct_option,marks,topic")
        .eq("test_id", data.test_id)
        .range(from, to)
    );

    // Prevent leaderboard cheating via trimmed question_ids: only honor client subset when it
    // consists solely of valid questions in this test AND matches the test's question_limit.
    const allQIdSet = new Set(allQuestions.map((q) => String(q.id)));
    const rawUniqueQIds = Array.from(new Set(data.question_ids ?? [])).filter((id) => allQIdSet.has(id));
    const expectedLimit =
      test.question_limit && test.question_limit > 0
        ? Math.min(Number(test.question_limit), allQuestions.length)
        : allQuestions.length;
    const useSubset = rawUniqueQIds.length === expectedLimit && expectedLimit < allQuestions.length;
    const qIdSet = useSubset ? new Set(rawUniqueQIds) : null;
    const questions = qIdSet ? allQuestions.filter((q) => qIdSet.has(q.id)) : allQuestions;

    const negativeMarkingOn = !!test?.negative_marking;
    const negativeMarks = Number(test?.negative_marks ?? 0);
    const answerMap = new Map(data.answers.map((a) => [a.question_id, a.selected_option]));
    const topicBreakdown: Record<string, { correct: number; wrong: number; unanswered: number }> = {};

    let correctCount = 0, wrongCount = 0, unansweredCount = 0, score = 0, maxScore = 0;
    const answerRows: { attempt_id: string; question_id: string; selected_option: string | null; is_correct: boolean }[] = [];

    for (const q of questions) {
      const topic = q.topic || "General";
      topicBreakdown[topic] ??= { correct: 0, wrong: 0, unanswered: 0 };
      maxScore += Number(q.marks ?? 1);

      const selected = answerMap.get(q.id) ?? null;
      const isCorrect = selected != null && selected === q.correct_option;

      if (selected == null) {
        unansweredCount += 1;
        topicBreakdown[topic].unanswered += 1;
      } else if (isCorrect) {
        correctCount += 1;
        score += Number(q.marks ?? 1);
        topicBreakdown[topic].correct += 1;
      } else {
        wrongCount += 1;
        if (negativeMarkingOn) score -= negativeMarks;
        topicBreakdown[topic].wrong += 1;
      }

      answerRows.push({
        attempt_id: attemptId!,
        question_id: q.id,
        selected_option: selected,
        is_correct: isCorrect,
      });
    }

    score = Math.max(0, Math.round(score * 100) / 100);

    for (let i = 0; i < answerRows.length; i += 500) {
      const chunk = answerRows.slice(i, i + 500);
      const { error: ansErr } = await supabaseAdmin
        .from("cbt_answers")
        .upsert(chunk, { onConflict: "attempt_id,question_id" });
      if (ansErr) throw new Error(ansErr.message);
    }

    const topicBreakdownPayload: Record<string, any> = {
      ...topicBreakdown,
      __meta: {
        time_spent_by_question: data.time_spent_by_question ?? {},
        bookmarked_question_ids: data.bookmarked_question_ids ?? [],
        proctoring_logs: (data as any).proctoring_logs ?? [],
      },
    };

    const { error: updErr } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .update({
        status: "submitted",
        submitted_at: new Date().toISOString(),
        total_questions: questions.length,
        correct_count: correctCount,
        wrong_count: wrongCount,
        unanswered_count: unansweredCount,
        score,
        max_score: maxScore,
        topic_breakdown: topicBreakdownPayload,
      })
      .eq("id", attemptId);
    if (updErr) throw new Error(updErr.message);

    return { attempt_id: attemptId, test_id: data.test_id };
  });

// ---------- Fetch a full result (report card + rank + mistakes) ----------
export const getCbtAttemptResult = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => attemptIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    const { data: attempt, error } = await supabaseAdmin
      .from("cbt_attempts")
      .select("*, test:cbt_tests(id,title,marks_per_question,duration_minutes,negative_marking,negative_marks,results_published,result_declaration_note,results_published_at)")
      .eq("id", data.attempt_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!attempt || attempt.user_id !== userId) throw new Error("Result not found.");
    if (attempt.status !== "submitted") throw new Error("Test not submitted yet.");

    const testMeta = (attempt.test as any) ?? {};
    const durationMinutes = Number(testMeta.duration_minutes ?? 0);

    // Delayed / Admin-Published Result Mode: do not leak score, rank, or answers until admin publishes results.
    if (testMeta.results_published === false) {
      const { data: profile } = await supabaseAdmin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
      const attemptedCount = (Number(attempt.correct_count ?? 0) + Number(attempt.wrong_count ?? 0));
      return {
        results_pending: true as const,
        student_name: profile?.full_name ?? "Student",
        attempt: {
          id: attempt.id,
          test_id: attempt.test_id,
          submitted_at: attempt.submitted_at,
          started_at: attempt.started_at,
          total_questions: attempt.total_questions,
          attempted_count: attemptedCount,
          unanswered_count: attempt.unanswered_count ?? 0,
        },
        test: {
          id: testMeta.id,
          title: testMeta.title,
          duration_minutes: durationMinutes,
          results_published: false,
          result_declaration_note: testMeta.result_declaration_note ?? null,
        },
      };
    }

    const negativeMarkingOn = !!testMeta.negative_marking;
    const negativeMarksPerWrong = Number(testMeta.negative_marks ?? 0);
    const defaultMarks = Number(testMeta.marks_per_question ?? 1);

    const calcElapsedSec = (startedAt?: string | null, submittedAt?: string | null) => {
      if (!startedAt || !submittedAt) return 0;
      const diff = Math.max(0, Math.round((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000));
      return durationMinutes > 0 ? Math.min(diff, durationMinutes * 60) : diff;
    };

    const [{ data: profile }, allTestAttempts, answers, { data: myHistoryRaw }] = await Promise.all([
      supabaseAdmin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
      fetchAllPaginated((from, to) =>
        supabaseAdmin
          .from("cbt_attempts")
          .select("id,user_id,score,max_score,correct_count,wrong_count,unanswered_count,started_at,submitted_at")
          .eq("test_id", attempt.test_id)
          .eq("status", "submitted")
          .order("score", { ascending: false })
          .order("submitted_at", { ascending: true })
          .range(from, to)
      ),
      fetchAllPaginated((from, to) =>
        supabaseAdmin
          .from("cbt_answers")
          .select("selected_option,is_correct,question:cbt_questions(id,question_text,option_a,option_b,option_c,option_d,correct_option,topic,marks,sort_order)")
          .eq("attempt_id", attempt.id)
          .range(from, to)
      ),
      supabaseAdmin
        .from("cbt_attempts")
        .select("id,test_id,score,max_score,correct_count,wrong_count,unanswered_count,total_questions,started_at,submitted_at,test:cbt_tests(id,title,duration_minutes)")
        .eq("user_id", userId)
        .eq("status", "submitted")
        .order("submitted_at", { ascending: true })
        .limit(30),
    ]);

    // Official AIR / Rank uses ONLY each student's FIRST submitted attempt (re-attempts never change rank)
    const firstAttemptByUser = new Map<string, any>();
    for (const row of allTestAttempts ?? []) {
      const uid = row.user_id;
      const existingFirst = firstAttemptByUser.get(uid);
      if (
        !existingFirst ||
        new Date(row.submitted_at ?? 0).getTime() < new Date(existingFirst.submitted_at ?? 0).getTime()
      ) {
        firstAttemptByUser.set(uid, row);
      }
    }
    const peerAttempts = Array.from(firstAttemptByUser.values()).sort(
      (a, b) =>
        Number(b.score ?? 0) - Number(a.score ?? 0) ||
        new Date(a.submitted_at ?? 0).getTime() - new Date(b.submitted_at ?? 0).getTime(),
    );
    const myOfficialAttempt = firstAttemptByUser.get(userId);
    const isReattempt = Boolean(myOfficialAttempt && myOfficialAttempt.id !== attempt.id);
    const officialScore = myOfficialAttempt ? Number(myOfficialAttempt.score ?? 0) : Number(attempt.score ?? 0);

    const totalParticipants = peerAttempts.length;
    const myScore = Number(attempt.score ?? 0);
    const myMaxScore = Number(attempt.max_score ?? 0);
    const higherScores = peerAttempts.filter((a) => Number(a.score ?? 0) > officialScore).length;
    const rank = higherScores + 1;
    const percentile =
      totalParticipants <= 1
        ? 100
        : Math.min(100, Math.max(0, Math.round(((totalParticipants - higherScores) / totalParticipants) * 1000) / 10));

    const peerScores = peerAttempts.map((a) => Number(a.score ?? 0));
    const topperAttempt = peerAttempts[0] ?? null;
    const topperScore = peerScores.length > 0 ? Math.max(...peerScores) : myScore;
    const avgScore =
      peerScores.length > 0
        ? Math.round((peerScores.reduce((sum, s) => sum + s, 0) / peerScores.length) * 100) / 100
        : myScore;

    const peerAccuracies = peerAttempts.map((a) => {
      const att = Number(a.correct_count ?? 0) + Number(a.wrong_count ?? 0);
      return att > 0 ? (Number(a.correct_count ?? 0) / att) * 100 : 0;
    });
    const avgAccuracy =
      peerAccuracies.length > 0
        ? Math.round((peerAccuracies.reduce((sum, x) => sum + x, 0) / peerAccuracies.length) * 10) / 10
        : 0;
    const topperAttempted = Number(topperAttempt?.correct_count ?? 0) + Number(topperAttempt?.wrong_count ?? 0);
    const topperAccuracy =
      topperAttempted > 0
        ? Math.round((Number(topperAttempt?.correct_count ?? 0) / topperAttempted) * 1000) / 10
        : 0;

    const timeTakenSeconds = calcElapsedSec(attempt.started_at, attempt.submitted_at);
    const topperTimeSeconds = topperAttempt ? calcElapsedSec(topperAttempt.started_at, topperAttempt.submitted_at) : 0;
    const peerTimes = peerAttempts.map((a) => calcElapsedSec(a.started_at, a.submitted_at)).filter((t) => t > 0);
    const avgTimeTakenSeconds =
      peerTimes.length > 0 ? Math.round(peerTimes.reduce((s, t) => s + t, 0) / peerTimes.length) : timeTakenSeconds;

    const sortedAnswers = [...(answers ?? [])].sort(
      (a, b) => Number((a.question as any)?.sort_order ?? 0) - Number((b.question as any)?.sort_order ?? 0)
    );

    const metaObj = ((attempt.topic_breakdown as any)?.__meta ?? {}) as {
      time_spent_by_question?: Record<string, number>;
      bookmarked_question_ids?: string[];
    };
    const timeSpentMap = metaObj.time_spent_by_question ?? {};
    const bookmarkedSet = new Set<string>(metaObj.bookmarked_question_ids ?? []);

    // Fetch peer per-question accuracy & top-50 names
    const top50Attempts = peerAttempts.slice(0, 50);
    const topUserIds = Array.from(new Set(top50Attempts.map((a) => a.user_id).filter(Boolean)));
    const qIds = sortedAnswers.map((a) => (a.question as any)?.id).filter(Boolean);

    const [peerProfilesRes, peerQAnswersRes] = await Promise.all([
      topUserIds.length > 0
        ? supabaseAdmin.from("profiles").select("id,full_name").in("id", topUserIds)
        : Promise.resolve({ data: [] }),
      qIds.length > 0 && peerAttempts.length > 0
        ? supabaseAdmin
            .from("cbt_answers")
            .select("question_id,is_correct,selected_option")
            .in("question_id", qIds)
            .limit(5000)
        : Promise.resolve({ data: [] }),
    ]);

    const nameMap = new Map<string, string>();
    (peerProfilesRes.data ?? []).forEach((p: any) => nameMap.set(p.id, p.full_name || "Aspirant"));

    const peerQMap = new Map<string, { total: number; correct: number }>();
    (peerQAnswersRes.data ?? []).forEach((pa: any) => {
      if (pa.selected_option == null) return;
      const cur = peerQMap.get(pa.question_id) ?? { total: 0, correct: 0 };
      cur.total += 1;
      if (pa.is_correct) cur.correct += 1;
      peerQMap.set(pa.question_id, cur);
    });

    const avgPerQFallback = sortedAnswers.length > 0 ? Math.max(5, Math.round(avgTimeTakenSeconds / sortedAnswers.length)) : 30;

    const allAnswers = sortedAnswers.map((a, idx) => {
      const q = (a.question as any) ?? {};
      const qid = q.id ?? `q-${idx}`;
      const pq = peerQMap.get(qid);
      const peerAcc = pq && pq.total > 0 ? Math.round((pq.correct / pq.total) * 100) : (a.is_correct ? 72 : 45);
      const spent = Number(timeSpentMap[qid] ?? 0);
      return {
        question_id: qid,
        question_text: q.question_text,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_option: q.correct_option,
        selected_option: a.selected_option,
        is_correct: a.is_correct,
        topic: q.topic || "General",
        marks: Number(q.marks ?? defaultMarks),
        sort_order: Number(q.sort_order ?? idx),
        time_spent_seconds: spent,
        avg_peer_time_seconds: avgPerQFallback,
        peer_accuracy_percent: peerAcc,
        is_bookmarked: bookmarkedSet.has(qid),
      };
    });

    const overtimeMistakesCount = allAnswers.filter(
      (a) => a.selected_option != null && !a.is_correct && a.time_spent_seconds > 90,
    ).length;
    const sillyMistakesCount = allAnswers.filter(
      (a) => a.selected_option != null && !a.is_correct && a.time_spent_seconds > 0 && a.time_spent_seconds < 15,
    ).length;

    const leaderboard = top50Attempts.map((a, i) => {
      const att = Number(a.correct_count ?? 0) + Number(a.wrong_count ?? 0);
      const acc = att > 0 ? Math.round((Number(a.correct_count ?? 0) / att) * 1000) / 10 : 0;
      return {
        rank: i + 1,
        attempt_id: a.id,
        user_id: a.user_id,
        name: nameMap.get(a.user_id) || "Aspirant",
        score: Number(a.score ?? 0),
        max_score: Number(a.max_score ?? myMaxScore),
        accuracy: acc,
        time_taken_seconds: calcElapsedSec(a.started_at, a.submitted_at),
        is_me: a.user_id === userId,
      };
    });

    const mistakes = allAnswers
      .filter((a) => !a.is_correct)
      .map(({ is_correct: _ic, ...rest }) => rest);

    // Compute exact positive marks, negative deduction, and topic stats
    const topicMap = new Map<
      string,
      { topic: string; total: number; correct: number; wrong: number; unanswered: number; marksObtained: number; maxMarks: number }
    >();

    let positiveMarks = 0;
    let negativeMarksLost = 0;

    if (allAnswers.length > 0) {
      for (const ans of allAnswers) {
        const tName = ans.topic || "General";
        const qMarks = Number(ans.marks ?? defaultMarks);
        const cur = topicMap.get(tName) ?? {
          topic: tName,
          total: 0,
          correct: 0,
          wrong: 0,
          unanswered: 0,
          marksObtained: 0,
          maxMarks: 0,
        };
        cur.total += 1;
        cur.maxMarks += qMarks;
        if (ans.selected_option == null) {
          cur.unanswered += 1;
        } else if (ans.is_correct) {
          cur.correct += 1;
          cur.marksObtained += qMarks;
          positiveMarks += qMarks;
        } else {
          cur.wrong += 1;
          if (negativeMarkingOn) {
            cur.marksObtained -= negativeMarksPerWrong;
            negativeMarksLost += negativeMarksPerWrong;
          }
        }
        topicMap.set(tName, cur);
      }
    } else if (attempt.topic_breakdown && typeof attempt.topic_breakdown === "object") {
      for (const [topic, stats] of Object.entries(attempt.topic_breakdown as Record<string, any>)) {
        if (topic === "__meta") continue;
        const correct = Number(stats?.correct ?? 0);
        const wrong = Number(stats?.wrong ?? 0);
        const unanswered = Number(stats?.unanswered ?? 0);
        const total = correct + wrong + unanswered;
        const marksObtained = correct * defaultMarks - (negativeMarkingOn ? wrong * negativeMarksPerWrong : 0);
        positiveMarks += correct * defaultMarks;
        negativeMarksLost += negativeMarkingOn ? wrong * negativeMarksPerWrong : 0;
        topicMap.set(topic, {
          topic,
          total,
          correct,
          wrong,
          unanswered,
          marksObtained,
          maxMarks: total * defaultMarks,
        });
      }
    }

    positiveMarks = Math.round(positiveMarks * 100) / 100;
    negativeMarksLost = Math.round(negativeMarksLost * 100) / 100;

    const topicStats = Array.from(topicMap.values()).map((t) => {
      const attempted = t.correct + t.wrong;
      const accuracy = attempted > 0 ? Math.round((t.correct / attempted) * 1000) / 10 : 0;
      const marksObtained = Math.round(t.marksObtained * 100) / 100;
      const maxMarks = Math.round(t.maxMarks * 100) / 100;
      const scorePercent = maxMarks > 0 ? Math.max(0, Math.round((marksObtained / maxMarks) * 1000) / 10) : 0;
      const status =
        attempted === 0
          ? ("Unattempted" as const)
          : accuracy >= 75
            ? ("Strong" as const)
            : accuracy >= 45
              ? ("Moderate" as const)
              : ("Needs Focus" as const);
      return {
        ...t,
        attempted,
        accuracy,
        marksObtained,
        maxMarks,
        scorePercent,
        status,
      };
    });

    const attemptedTopics = topicStats.filter((t) => t.attempted > 0);
    const strongestTopic =
      attemptedTopics.length > 0
        ? [...attemptedTopics].sort((a, b) => b.accuracy - a.accuracy || b.marksObtained - a.marksObtained)[0]
        : null;
    const weakestTopic =
      attemptedTopics.length > 0
        ? [...attemptedTopics].sort((a, b) => a.accuracy - b.accuracy || a.scorePercent - b.scorePercent)[0]
        : null;

    const myCorrect = Number(attempt.correct_count ?? 0);
    const myWrong = Number(attempt.wrong_count ?? 0);
    const myAttempted = myCorrect + myWrong;
    const myTotalQ = Number(attempt.total_questions ?? (myAttempted + Number(attempt.unanswered_count ?? 0)));
    const accuracyPercent = myAttempted > 0 ? Math.round((myCorrect / myAttempted) * 1000) / 10 : 0;
    const attemptRatePercent = myTotalQ > 0 ? Math.round((myAttempted / myTotalQ) * 1000) / 10 : 0;
    const percentage = myMaxScore > 0 ? Math.round((myScore / myMaxScore) * 1000) / 10 : 0;
    const avgTimePerQuestionSec = myAttempted > 0 && timeTakenSeconds > 0 ? Math.round((timeTakenSeconds / myAttempted) * 10) / 10 : 0;

    // Peer score distribution in 5 percentage brackets
    const brackets = [
      { label: "0–20%", min: 0, max: 20 },
      { label: "20–40%", min: 20, max: 40 },
      { label: "40–60%", min: 40, max: 60 },
      { label: "60–80%", min: 60, max: 80 },
      { label: "80–100%", min: 80, max: 101 },
    ];
    const scoreDistribution = brackets.map((b) => {
      const count = peerAttempts.filter((a) => {
        const max = Number(a.max_score ?? 0);
        const pct = max > 0 ? (Number(a.score ?? 0) / max) * 100 : 0;
        return pct >= b.min && pct < b.max;
      }).length;
      const isMe = percentage >= b.min && percentage < b.max;
      return { range: b.label, count, isMe };
    });

    // Student historical track record across all tests
    const history = (myHistoryRaw ?? []).map((h) => {
      const hTest = (h.test as any) ?? {};
      const hDur = Number(hTest.duration_minutes ?? 0);
      let hTime = 0;
      if (h.started_at && h.submitted_at) {
        const diff = Math.max(0, Math.round((new Date(h.submitted_at).getTime() - new Date(h.started_at).getTime()) / 1000));
        hTime = hDur > 0 ? Math.min(diff, hDur * 60) : diff;
      }
      const hCorrect = Number(h.correct_count ?? 0);
      const hWrong = Number(h.wrong_count ?? 0);
      const hAtt = hCorrect + hWrong;
      const hMax = Number(h.max_score ?? 0);
      const hScore = Number(h.score ?? 0);
      return {
        attempt_id: h.id,
        test_id: h.test_id,
        test_title: hTest.title ?? "Test",
        submitted_at: h.submitted_at,
        score: hScore,
        max_score: hMax,
        percentage: hMax > 0 ? Math.round((hScore / hMax) * 1000) / 10 : 0,
        accuracy: hAtt > 0 ? Math.round((hCorrect / hAtt) * 1000) / 10 : 0,
        correct_count: hCorrect,
        wrong_count: hWrong,
        unanswered_count: Number(h.unanswered_count ?? 0),
        time_taken_seconds: hTime,
        is_current: h.id === attempt.id,
      };
    });

    const totalTestsTaken = history.length;
    const totalCorrectLifetime = history.reduce((s, h) => s + h.correct_count, 0);
    const totalAttemptedLifetime = history.reduce((s, h) => s + h.correct_count + h.wrong_count, 0);
    const overallAccuracy =
      totalAttemptedLifetime > 0 ? Math.round((totalCorrectLifetime / totalAttemptedLifetime) * 1000) / 10 : 0;
    const avgPercentageLifetime =
      totalTestsTaken > 0 ? Math.round((history.reduce((s, h) => s + h.percentage, 0) / totalTestsTaken) * 10) / 10 : percentage;
    const bestPercentageLifetime =
      totalTestsTaken > 0 ? Math.max(...history.map((h) => h.percentage)) : percentage;
    const curIndexInHistory = history.findIndex((h) => h.attempt_id === attempt.id);
    const prevAttempt = curIndexInHistory > 0 ? history[curIndexInHistory - 1] : null;
    const scoreDeltaPercent = prevAttempt
      ? Math.round((percentage - prevAttempt.percentage) * 10) / 10
      : null;

    const cutoffMarks = Math.round(myMaxScore * 0.4 * 100) / 100;
    const cutoffCleared = myScore >= cutoffMarks;
    const cutoffDiff = Math.round(Math.abs(myScore - cutoffMarks) * 100) / 100;

    return {
      attempt,
      is_reattempt: isReattempt,
      student_name: profile?.full_name ?? "Student",
      rank,
      total_participants: totalParticipants,
      mistakes,
      all_answers: allAnswers,
      leaderboard,
      analytics: {
        percentage,
        accuracy_percent: accuracyPercent,
        attempt_rate_percent: attemptRatePercent,
        percentile,
        cutoff_marks: cutoffMarks,
        cutoff_cleared: cutoffCleared,
        cutoff_diff: cutoffDiff,
        overtime_mistakes_count: overtimeMistakesCount,
        silly_mistakes_count: sillyMistakesCount,
        topper_score: topperScore,
        avg_score: avgScore,
        topper_accuracy: topperAccuracy,
        avg_accuracy: avgAccuracy,
        positive_marks: positiveMarks,
        negative_marks_lost: negativeMarksLost,
        time_taken_seconds: timeTakenSeconds,
        avg_time_taken_seconds: avgTimeTakenSeconds,
        topper_time_seconds: topperTimeSeconds,
        avg_time_per_question_sec: avgTimePerQuestionSec,
        topic_stats: topicStats,
        strongest_topic: strongestTopic,
        weakest_topic: weakestTopic,
        score_distribution: scoreDistribution,
      },
      track_record: {
        total_tests_taken: totalTestsTaken,
        avg_percentage: avgPercentageLifetime,
        best_percentage: bestPercentageLifetime,
        overall_accuracy: overallAccuracy,
        total_questions_solved: totalAttemptedLifetime,
        total_correct: totalCorrectLifetime,
        score_delta_percent: scoreDeltaPercent,
        history,
      },
    };
  });

// ---------- Student: public top-20 leaderboard for a test ----------
export const getCbtPublicLeaderboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => testIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    // RLS-scoped read confirms the student is eligible to view this test.
    const { data: test, error: testErr } = await context.supabase
      .from("cbt_tests")
      .select("id,title,duration_minutes,results_published,result_declaration_note")
      .eq("id", data.test_id)
      .maybeSingle();
    if (testErr) throw new Error(testErr.message);
    if (!test) throw new Error("Test not found.");
    if ((test as any).results_published === false) {
      throw new Error((test as any).result_declaration_note || "Results for this test have not been declared by the admin yet.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: attempts, error } = await supabaseAdmin
      .from("cbt_attempts")
      .select("id,user_id,score,max_score,correct_count,wrong_count,unanswered_count,started_at,submitted_at")
      .eq("test_id", data.test_id)
      .eq("status", "submitted")
      .order("score", { ascending: false })
      .order("submitted_at", { ascending: true });
    if (error) throw new Error(error.message);

    const allAttempts = attempts ?? [];
    const top20 = allAttempts.slice(0, 20);
    const userIds = [...new Set(top20.map((a) => a.user_id))];
    const { data: profiles } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id,full_name").in("id", userIds)
      : { data: [] as { id: string; full_name: string | null }[] };
    const nameById = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));

    const durationMin = Number((test as any).duration_minutes ?? 0);
    const scores = allAttempts.map((a) => Number(a.score ?? 0));
    const avgScore = scores.length > 0 ? Math.round((scores.reduce((s, v) => s + v, 0) / scores.length) * 100) / 100 : 0;
    const topperScore = scores.length > 0 ? Math.max(...scores) : 0;

    return {
      test_title: test.title,
      total_participants: allAttempts.length,
      avg_score: avgScore,
      topper_score: topperScore,
      entries: top20.map((a, i) => {
        const c = Number(a.correct_count ?? 0);
        const w = Number(a.wrong_count ?? 0);
        const att = c + w;
        const max = Number(a.max_score ?? 0);
        let timeTaken = 0;
        if (a.started_at && a.submitted_at) {
          const diff = Math.max(0, Math.round((new Date(a.submitted_at).getTime() - new Date(a.started_at).getTime()) / 1000));
          timeTaken = durationMin > 0 ? Math.min(diff, durationMin * 60) : diff;
        }
        return {
          rank: i + 1,
          name: nameById.get(a.user_id) ?? "Student",
          score: a.score,
          max_score: a.max_score,
          percentage: max > 0 ? Math.round((Number(a.score ?? 0) / max) * 1000) / 10 : 0,
          accuracy: att > 0 ? Math.round((c / att) * 1000) / 10 : 0,
          correct_count: c,
          wrong_count: w,
          time_taken_seconds: timeTaken,
          is_me: a.user_id === context.userId,
        };
      }),
    };
  });

// ---------- Admin: leaderboard & class analytics for a test ----------
export const getCbtLeaderboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => testIdSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!isAdmin) throw new Error("Forbidden");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: test } = await supabaseAdmin
      .from("cbt_tests")
      .select("title,duration_minutes,marks_per_question")
      .eq("id", data.test_id)
      .maybeSingle();

    const { data: attempts, error } = await supabaseAdmin
      .from("cbt_attempts")
      .select("id,user_id,score,max_score,correct_count,wrong_count,unanswered_count,topic_breakdown,started_at,submitted_at")
      .eq("test_id", data.test_id)
      .eq("status", "submitted")
      .order("score", { ascending: false })
      .order("submitted_at", { ascending: true });
    if (error) throw new Error(error.message);

    const rows = attempts ?? [];
    const userIds = [...new Set(rows.map((a) => a.user_id))];
    const { data: profiles } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id,full_name,phone").in("id", userIds)
      : { data: [] as { id: string; full_name: string | null; phone: string | null }[] };
    const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

    const durationMin = Number((test as any)?.duration_minutes ?? 0);
    const enrichedAttempts = rows.map((a, idx) => {
      const c = Number(a.correct_count ?? 0);
      const w = Number(a.wrong_count ?? 0);
      const att = c + w;
      const max = Number(a.max_score ?? 0);
      let timeTaken = 0;
      if (a.started_at && a.submitted_at) {
        const diff = Math.max(0, Math.round((new Date(a.submitted_at).getTime() - new Date(a.started_at).getTime()) / 1000));
        timeTaken = durationMin > 0 ? Math.min(diff, durationMin * 60) : diff;
      }
      const proctoringLogs = ((a.topic_breakdown as any)?.__meta?.proctoring_logs ?? []) as Array<{
        question_number: number;
        question_id?: string;
        reason: string;
        timestamp: string;
      }>;
      return {
        ...a,
        rank: idx + 1,
        accuracy: att > 0 ? Math.round((c / att) * 1000) / 10 : 0,
        percentage: max > 0 ? Math.round((Number(a.score ?? 0) / max) * 1000) / 10 : 0,
        time_taken_seconds: timeTaken,
        proctoring_logs: proctoringLogs,
        profile: profileById.get(a.user_id) ?? null,
      };
    });

    const scores = enrichedAttempts.map((a) => Number(a.score ?? 0));
    const avgScore = scores.length > 0 ? Math.round((scores.reduce((s, v) => s + v, 0) / scores.length) * 100) / 100 : 0;
    const topperScore = scores.length > 0 ? Math.max(...scores) : 0;
    const sortedScores = [...scores].sort((a, b) => a - b);
    const medianScore =
      sortedScores.length > 0
        ? sortedScores.length % 2 === 1
          ? sortedScores[Math.floor(sortedScores.length / 2)]
          : Math.round(((sortedScores[sortedScores.length / 2 - 1] + sortedScores[sortedScores.length / 2]) / 2) * 100) / 100
        : 0;
    const avgAccuracy =
      enrichedAttempts.length > 0
        ? Math.round((enrichedAttempts.reduce((s, a) => s + a.accuracy, 0) / enrichedAttempts.length) * 10) / 10
        : 0;
    const timed = enrichedAttempts.map((a) => a.time_taken_seconds).filter((t) => t > 0);
    const avgTimeSeconds = timed.length > 0 ? Math.round(timed.reduce((s, t) => s + t, 0) / timed.length) : 0;

    // Class-wide topic mastery from topic_breakdown
    const classTopicMap = new Map<string, { topic: string; correct: number; wrong: number; unanswered: number }>();
    for (const a of rows) {
      if (a.topic_breakdown && typeof a.topic_breakdown === "object") {
        for (const [topic, st] of Object.entries(a.topic_breakdown as Record<string, any>)) {
          if (topic === "__meta") continue;
          const cur = classTopicMap.get(topic) ?? { topic, correct: 0, wrong: 0, unanswered: 0 };
          cur.correct += Number(st?.correct ?? 0);
          cur.wrong += Number(st?.wrong ?? 0);
          cur.unanswered += Number(st?.unanswered ?? 0);
          classTopicMap.set(topic, cur);
        }
      }
    }
    const topicSummary = Array.from(classTopicMap.values())
      .map((t) => {
        const att = t.correct + t.wrong;
        return {
          ...t,
          accuracy: att > 0 ? Math.round((t.correct / att) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => a.accuracy - b.accuracy);

    const brackets = [
      { label: "0–20%", min: 0, max: 20 },
      { label: "20–40%", min: 20, max: 40 },
      { label: "40–60%", min: 40, max: 60 },
      { label: "60–80%", min: 60, max: 80 },
      { label: "80–100%", min: 80, max: 101 },
    ];
    const scoreDistribution = brackets.map((b) => ({
      range: b.label,
      count: enrichedAttempts.filter((a) => a.percentage >= b.min && a.percentage < b.max).length,
    }));

    return {
      test_title: test?.title ?? "Test",
      attempts: enrichedAttempts,
      summary: {
        total_participants: enrichedAttempts.length,
        topper_score: topperScore,
        avg_score: avgScore,
        median_score: medianScore,
        avg_accuracy: avgAccuracy,
        avg_time_seconds: avgTimeSeconds,
        score_distribution: scoreDistribution,
        topic_summary: topicSummary,
      },
    };
  });

