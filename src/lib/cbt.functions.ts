import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const testIdSchema = z.object({ test_id: z.string().uuid("Invalid test ID format") }).strict();
const attemptIdSchema = z.object({ attempt_id: z.string().uuid("Invalid attempt ID format") }).strict();
const submitCbtSchema = z.object({
  attempt_id: z.string().uuid("Invalid attempt ID format"),
  answers: z.array(z.object({
    question_id: z.string().uuid("Invalid question ID format"),
    selected_option: z.enum(["a", "b", "c", "d"]).nullable()
  }).strict())
}).strict();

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
      .select("id,title,description,duration_minutes,marks_per_question,is_published,access_mode,batch_id,question_limit")
      .eq("id", data.test_id)
      .maybeSingle();
    if (testErr) throw new Error(testErr.message);
    if (!test || !test.is_published) throw new Error("This test is not available.");

    // Resume an existing attempt if one is already in progress or submitted.
    const { data: existing } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .select("id,status,question_ids")
      .eq("test_id", data.test_id)
      .eq("user_id", userId)
      .maybeSingle();

    if (existing && existing.status === "submitted") {
      return {
        already_submitted: true,
        attempt_id: existing.id,
        test_id: data.test_id,
        test: {
          id: test.id,
          title: test.title,
          description: test.description,
          duration_minutes: test.duration_minutes,
        },
        questions: [],
      };
    }

    let attemptId = existing?.id as string | undefined;
    let questionIds = existing?.question_ids as string[] | null | undefined;

    if (!attemptId) {
      const { data: created, error: insErr } = await (supabaseAdmin as any)
        .from("cbt_attempts")
        .insert({ test_id: data.test_id, user_id: userId, status: "in_progress" })
        .select("id")
        .single();
      if (insErr) throw new Error(insErr.message);
      attemptId = created.id;
    }

    const { data: allQuestions, error: qErr } = await supabaseAdmin
      .from("cbt_questions")
      .select("id,question_text,option_a,option_b,option_c,option_d,marks,sort_order,topic")
      .eq("test_id", data.test_id)
      .order("sort_order", { ascending: true });
    if (qErr) throw new Error(qErr.message);

    let questions = allQuestions ?? [];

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

    return {
      attempt_id: attemptId,
      test: {
        id: test.id,
        title: test.title,
        description: test.description,
        duration_minutes: test.duration_minutes,
      },
      questions,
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

    const { data: allQuestions, error: qErr } = await supabaseAdmin
      .from("cbt_questions")
      .select("id,correct_option,marks,topic")
      .eq("test_id", attempt.test_id);
    if (qErr) throw new Error(qErr.message);

    // Only grade the subset the student was actually shown (relevant when
    // the test has a question_limit), so questions they never saw don't
    // count as "unanswered" against them.
    const attemptQuestionIds = attempt.question_ids as string[] | null;
    const questions = attemptQuestionIds && attemptQuestionIds.length > 0
      ? (allQuestions ?? []).filter((q) => attemptQuestionIds.includes(q.id))
      : (allQuestions ?? []);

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

    if (answerRows.length > 0) {
      const { error: ansErr } = await supabaseAdmin.from("cbt_answers").upsert(answerRows, { onConflict: "attempt_id,question_id" });
      if (ansErr) throw new Error(ansErr.message);
    }

    const { error: updErr } = await (supabaseAdmin as any)
      .from("cbt_attempts")
      .update({
        status: "submitted",
        submitted_at: new Date().toISOString(),
        total_questions: questions?.length ?? 0,
        correct_count: correctCount,
        wrong_count: wrongCount,
        unanswered_count: unansweredCount,
        score,
        max_score: maxScore,
        topic_breakdown: topicBreakdown,
      })
      .eq("id", attempt.id);
    if (updErr) throw new Error(updErr.message);

    return { attempt_id: attempt.id };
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
<<<<<<< HEAD
      .select("*, test:cbt_tests(id,title,marks_per_question,duration_minutes,negative_marking,negative_marks)")
=======
      .select("*, test:cbt_tests(id,title,marks_per_question,negative_marking,negative_marks,duration_minutes)")
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
      .eq("id", data.attempt_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!attempt || attempt.user_id !== userId) throw new Error("Result not found.");
    if (attempt.status !== "submitted") throw new Error("Test not submitted yet.");

    const testMeta = (attempt.test as any) ?? {};
    const durationMinutes = Number(testMeta.duration_minutes ?? 0);
    const negativeMarkingOn = !!testMeta.negative_marking;
    const negativeMarksPerWrong = Number(testMeta.negative_marks ?? 0);
    const defaultMarks = Number(testMeta.marks_per_question ?? 1);

    const calcElapsedSec = (startedAt?: string | null, submittedAt?: string | null) => {
      if (!startedAt || !submittedAt) return 0;
      const diff = Math.max(0, Math.round((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000));
      return durationMinutes > 0 ? Math.min(diff, durationMinutes * 60) : diff;
    };

    const [{ data: profile }, { data: allTestAttempts }, { data: answers }, { data: myHistoryRaw }] = await Promise.all([
      supabaseAdmin.from("profiles").select("full_name").eq("id", userId).maybeSingle(),
      supabaseAdmin
        .from("cbt_attempts")
        .select("id,user_id,score,max_score,correct_count,wrong_count,unanswered_count,started_at,submitted_at")
        .eq("test_id", attempt.test_id)
        .eq("status", "submitted")
        .order("score", { ascending: false })
        .order("submitted_at", { ascending: true }),
      supabaseAdmin
        .from("cbt_answers")
        .select("selected_option,is_correct,question:cbt_questions(id,question_text,option_a,option_b,option_c,option_d,correct_option,topic,marks,sort_order)")
        .eq("attempt_id", attempt.id),
      supabaseAdmin
        .from("cbt_attempts")
        .select("id,test_id,score,max_score,correct_count,wrong_count,unanswered_count,total_questions,started_at,submitted_at,test:cbt_tests(id,title,duration_minutes)")
        .eq("user_id", userId)
        .eq("status", "submitted")
        .order("submitted_at", { ascending: true })
        .limit(30),
    ]);

    const peerAttempts = allTestAttempts ?? [];
    const totalParticipants = peerAttempts.length;
    const myScore = Number(attempt.score ?? 0);
    const myMaxScore = Number(attempt.max_score ?? 0);
    const higherScores = peerAttempts.filter((a) => Number(a.score ?? 0) > myScore).length;
    const rank = higherScores + 1;
    const percentile =
      totalParticipants <= 1
        ? 100
        : Math.min(100, Math.max(0, Math.round(((totalParticipants - higherScores) / totalParticipants) * 1000) / 10));

<<<<<<< HEAD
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

    const allAnswers = sortedAnswers.map((a, idx) => {
      const q = (a.question as any) ?? {};
      return {
        question_id: q.id ?? `q-${idx}`,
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
=======
    // Fetch peer attempts for real peer benchmarking (Topper vs Average vs You)
    const { data: peerAttempts } = await supabaseAdmin
      .from("cbt_attempts")
      .select("score, correct_count, wrong_count, unanswered_count, total_questions")
      .eq("test_id", attempt.test_id)
      .eq("status", "submitted")
      .order("score", { ascending: false });

    const peers = peerAttempts ?? [];
    const topperAttempt = peers[0];
    const topperScore = topperAttempt ? Number(topperAttempt.score) : Number(attempt.score);
    const topperAttempted = topperAttempt
      ? (topperAttempt.correct_count + topperAttempt.wrong_count)
      : (attempt.correct_count + attempt.wrong_count);
    const topperAccuracy = topperAttempted > 0 ? Math.round((topperAttempt.correct_count / topperAttempted) * 100) : 0;
    const topperCorrect = topperAttempt ? topperAttempt.correct_count : attempt.correct_count;

    const cohortCount = peers.length || 1;
    let sumScores = 0;
    let sumCorrect = 0;
    let sumAttempted = 0;
    for (const p of peers) {
      sumScores += Number(p.score || 0);
      sumCorrect += Number(p.correct_count || 0);
      sumAttempted += Number((p.correct_count || 0) + (p.wrong_count || 0));
    }
    const averageScore = Math.round((sumScores / cohortCount) * 10) / 10;
    const averageCorrect = Math.round((sumCorrect / cohortCount) * 10) / 10;
    const averageAttempted = Math.round((sumAttempted / cohortCount) * 10) / 10;
    const averageAccuracy = sumAttempted > 0 ? Math.round((sumCorrect / sumAttempted) * 100) : 0;

    // Cutoff estimation (standard 45% qualifying threshold for general mock)
    const maxScore = Number(attempt.max_score || 100);
    const cutoffScore = Math.round(maxScore * 0.45 * 10) / 10;

    // Mistake review: wrongly-answered + unanswered questions with correct answers revealed
    const { data: answers } = await supabaseAdmin
      .from("cbt_answers")
      .select("selected_option,is_correct,question:cbt_questions(id,question_text,option_a,option_b,option_c,option_d,correct_option,topic,marks,sort_order)")
      .eq("attempt_id", attempt.id);

    // Sort by question sort_order so Q1, Q2, Q3 maintain test order
    const sortedAnswers = [...(answers ?? [])].sort((a, b) => {
      const soA = (a.question as any)?.sort_order ?? 0;
      const soB = (b.question as any)?.sort_order ?? 0;
      return soA - soB;
    });

    const mistakes = sortedAnswers
      .filter((a) => !a.is_correct)
      .map((a) => ({
        id: (a.question as any)?.id,
        sort_order: (a.question as any)?.sort_order,
        question_text: (a.question as any)?.question_text,
        option_a: (a.question as any)?.option_a,
        option_b: (a.question as any)?.option_b,
        option_c: (a.question as any)?.option_c,
        option_d: (a.question as any)?.option_d,
        correct_option: (a.question as any)?.correct_option,
        selected_option: a.selected_option,
        marks: Number((a.question as any)?.marks ?? 1),
        topic: (a.question as any)?.topic || "General",
      }));

    // Full review: every question the student saw, correct or not
    const allAnswers = sortedAnswers.map((a, idx) => ({
      id: (a.question as any)?.id,
      sort_order: (a.question as any)?.sort_order ?? idx + 1,
      question_text: (a.question as any)?.question_text,
      option_a: (a.question as any)?.option_a,
      option_b: (a.question as any)?.option_b,
      option_c: (a.question as any)?.option_c,
      option_d: (a.question as any)?.option_d,
      correct_option: (a.question as any)?.correct_option,
      selected_option: a.selected_option,
      is_correct: a.is_correct,
      marks: Number((a.question as any)?.marks ?? 1),
      topic: (a.question as any)?.topic || "General",
    }));
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c

    return {
      attempt,
      student_name: profile?.full_name ?? "Student",
      rank,
      total_participants: totalParticipants,
      mistakes,
      all_answers: allAnswers,
<<<<<<< HEAD
      analytics: {
        percentage,
        accuracy_percent: accuracyPercent,
        attempt_rate_percent: attemptRatePercent,
        percentile,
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
=======
      peer_benchmark: {
        topper_score: topperScore,
        topper_accuracy: topperAccuracy,
        topper_correct: topperCorrect,
        topper_attempted: topperAttempted,
        average_score: averageScore,
        average_accuracy: averageAccuracy,
        average_correct: averageCorrect,
        average_attempted: averageAttempted,
        cutoff_score: cutoffScore,
>>>>>>> 45235ec29643aa89f87e546d1130bf2d7958188c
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
      .select("id,title,duration_minutes")
      .eq("id", data.test_id)
      .maybeSingle();
    if (testErr) throw new Error(testErr.message);
    if (!test) throw new Error("Test not found.");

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
      return {
        ...a,
        rank: idx + 1,
        accuracy: att > 0 ? Math.round((c / att) * 1000) / 10 : 0,
        percentage: max > 0 ? Math.round((Number(a.score ?? 0) / max) * 1000) / 10 : 0,
        time_taken_seconds: timeTaken,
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

