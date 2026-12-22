import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

function normalizeShiftKey(title) {
  const yr = title.match(/\b(2019|202[0-6])\b/)?.[1] || "";
  const day = title.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/i)?.[1] || "";
  const month =
    title
      .match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/i)?.[1]
      ?.slice(0, 3)
      .toLowerCase() || "";
  const shift = /evening|shift\s*2/i.test(title)
    ? "evening"
    : /morning|shift\s*1/i.test(title)
      ? "morning"
      : "";
  return `${yr}-${day}-${month}-${shift}`;
}

function normStem(str) {
  return (str || "")
    .replace(/\[Diagram:[^\]]+\]/gi, " ")
    .replace(/\[\[(?:draw|smiles):#[a-f0-9]+\]\]/gi, " ")
    .replace(/\$[^$]+\$/g, " ")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
    .slice(0, 48);
}

function replaceDrawTokens(text) {
  if (!text) return "";
  return String(text).replace(
    /\[\[(?:draw|smiles):#([a-f0-9]{40})\]\]/gi,
    (_, hash) => `\n[Diagram: https://media.prepblink.com/fig/${hash.toLowerCase()}.png]\n`,
  );
}

function formatQuestionStem(item) {
  const parts = [];
  if (item.passage) parts.push(replaceDrawTokens(item.passage));
  parts.push(replaceDrawTokens(item.stem || ""));
  if (item.assertion) parts.push(`Assertion (A): ${replaceDrawTokens(item.assertion)}`);
  if (item.reason) parts.push(`Reason (R): ${replaceDrawTokens(item.reason)}`);
  if (Array.isArray(item.statements) && item.statements.length > 0) {
    parts.push(
      item.statements
        .map((s, idx) => `(${idx + 1}) ${replaceDrawTokens(s)}`)
        .join("\n"),
    );
  }
  if (Array.isArray(item.list1) && item.list1.length > 0) {
    const l1 = item.list1.map((x, idx) => `${String.fromCharCode(65 + idx)}. ${replaceDrawTokens(x)}`).join("\n");
    const l2 = (item.list2 || []).map((x, idx) => `${idx + 1}. ${replaceDrawTokens(x)}`).join("\n");
    parts.push(`List - I:\n${l1}\n\nList - II:\n${l2}`);
  }
  return parts.filter(Boolean).join("\n\n").trim();
}

function extractPublicPyq(html) {
  const marker = "window.PUBLIC_PYQ = ";
  const start = html.indexOf(marker);
  if (start === -1) return [];
  const jsonStart = start + marker.length;
  const end = html.indexOf("; window.PYQ_HOME", jsonStart);
  const altEnd = html.indexOf(";</script>", jsonStart);
  const sliceEnd = end !== -1 ? end : altEnd;
  if (sliceEnd === -1) return [];
  try {
    const parsed = JSON.parse(html.slice(jsonStart, sliceEnd));
    return Array.isArray(parsed.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

function selectExact75(items) {
  if (items.length === 75) return items;
  if (items.length < 75) return items;

  const bySubject = { Physics: [], Chemistry: [], Mathematics: [] };
  for (const item of items) {
    const subj = /phys/i.test(item.subject)
      ? "Physics"
      : /chem/i.test(item.subject)
        ? "Chemistry"
        : "Mathematics";
    bySubject[subj].push(item);
  }

  const selected = [];
  for (const subj of ["Physics", "Chemistry", "Mathematics"]) {
    const list = bySubject[subj];
    if (list.length <= 25) {
      selected.push(...list);
    } else {
      const mcqs = list.filter((x) => Array.isArray(x.options) && x.options.length >= 4);
      const nums = list.filter((x) => !Array.isArray(x.options) || x.options.length < 4);
      const picked = [...mcqs.slice(0, 20), ...nums.slice(0, 5)];
      if (picked.length < 25) {
        const used = new Set(picked.map((p) => p.id));
        for (const extra of list) {
          if (picked.length >= 25) break;
          if (!used.has(extra.id)) picked.push(extra);
        }
      }
      selected.push(...picked.slice(0, 25));
    }
  }
  return selected.slice(0, 75);
}

function mapPyqItemToRow(item, testId, sortOrder, existingByNorm) {
  const stem = formatQuestionStem(item);
  const norm = normStem(item.stem || "");
  const prev = existingByNorm?.get(norm);

  const opts = Array.isArray(item.options) ? item.options.map((o) => replaceDrawTokens(o)) : [];
  const isMcq = opts.length >= 4;
  const ansStr = String(item.answer ?? "").trim();

  let option_a = isMcq ? opts[0] : `Numerical Answer: ${ansStr}`;
  let option_b = isMcq ? opts[1] : `0`;
  let option_c = isMcq ? opts[2] : `1`;
  let option_d = isMcq ? opts[3] : `None of these`;
  let correct_option = "a";

  if (isMcq) {
    const idx = Number(ansStr);
    if (idx >= 1 && idx <= 4) {
      correct_option = ["a", "b", "c", "d"][idx - 1];
    } else if (/^[a-d]$/i.test(ansStr)) {
      correct_option = ansStr.toLowerCase();
    }
  }

  // Preserve existing [Hint: ...] & [Solution] ONLY if it doesn't contain broken [math] placeholders
  let fullQuestionText = stem;
  const prevHintSol = prev?.question_text?.match(/(\n*\[Hint[\s\S]*)/i)?.[1];
  if (prevHintSol && !/\[math\]/i.test(prevHintSol)) {
    fullQuestionText = `${stem}\n\n${prevHintSol.trim()}`;
  } else {
    const cleanTopic = (item.topic || item.chapter || "Core Concept").trim();
    const ansLabel = isMcq ? correct_option.toUpperCase() : ansStr;
    const hint = `[Hint (${cleanTopic}): Apply the core formula/principle from ${item.chapter || cleanTopic} carefully.]`;
    const sol = item.solution
      ? `[Solution]: ${replaceDrawTokens(item.solution)}`
      : `[Solution]: Correct Answer is (${ansLabel}). Concept: ${cleanTopic} (${item.chapter || item.subject}).`;
    fullQuestionText = `${stem}\n\n${hint}\n${sol}`;
  }

  const subjLower = (item.subject || "physics").toLowerCase();
  const topicSlug = `${subjLower} - ${(item.chapter || item.topic || "general").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return {
    test_id: testId,
    question_text: fullQuestionText,
    option_a,
    option_b,
    option_c,
    option_d,
    correct_option,
    topic: topicSlug,
    marks: 4,
    sort_order: sortOrder,
  };
}

async function main() {
  console.log("Fetching pyqside.com JEE Main paper list...");
  const indexHtml = await fetch("https://pyqside.com/pyq/jee-main/papers").then((r) => r.text());
  const paperLinks = Array.from(
    new Set(indexHtml.match(/\/pyq\/jee-main\/paper\/(?:2019|202[0-6])\/[a-z0-9-]+/gi) || []),
  );
  console.log(`Found ${paperLinks.length} pyqside JEE Main papers.`);

  const pyqMap = new Map();
  for (const href of paperLinks) {
    pyqMap.set(normalizeShiftKey(href), `https://pyqside.com${href}`);
  }

  const { data: tests, error } = await supabase
    .from("cbt_tests")
    .select("id, title")
    .ilike("title", "%JEE Main%")
    .order("title");

  if (error) throw error;
  console.log(`Found ${tests.length} JEE Main tests in Supabase.`);

  let fixedCount = 0;
  let already75 = 0;

  for (const test of tests) {
    const { data: existingQs } = await supabase
      .from("cbt_questions")
      .select("id, question_text, option_a, option_b, option_c, option_d, correct_option, topic, marks, sort_order")
      .eq("test_id", test.id)
      .order("sort_order");

    const currentCount = existingQs?.length || 0;
    const hasBrokenMath = (existingQs || []).some(
      (q) =>
        /\[math\]/i.test(q.question_text || "") ||
        /\[math\]/i.test(q.option_a || "") ||
        /\[math\]/i.test(q.option_b || "") ||
        /\[math\]/i.test(q.option_c || "") ||
        /\[math\]/i.test(q.option_d || ""),
    );
    if (currentCount === 75 && !hasBrokenMath) {
      already75++;
      continue;
    }

    const key = normalizeShiftKey(test.title);
    const url = pyqMap.get(key);
    if (!url) {
      console.log(`No pyqside match for: ${test.title} (current: ${currentCount})`);
      continue;
    }

    const html = await fetch(url).then((r) => r.text());
    const rawItems = extractPublicPyq(html);
    if (rawItems.length === 0) {
      console.log(`Empty PUBLIC_PYQ for: ${test.title}`);
      continue;
    }

    const existingByNorm = new Map();
    for (const q of existingQs || []) {
      const body = (q.question_text || "").split(/\n*\[Hint|\n*\[Solution\]/i)[0] || "";
      const k = normStem(body);
      if (k.length >= 12) existingByNorm.set(k, q);
    }

    let picked = selectExact75(rawItems);
    const rows = picked.map((item, idx) => mapPyqItemToRow(item, test.id, idx, existingByNorm));

    // If pyqside had 74 (rare 2020 shift), supplement 1 real question from existingQs not already in rows
    if (rows.length < 75 && existingQs && existingQs.length > 0) {
      const usedNorms = new Set(rows.map((r) => normStem(r.question_text.split(/\n*\[Hint/i)[0])));
      for (const eq of existingQs) {
        if (rows.length >= 75) break;
        const eqNorm = normStem((eq.question_text || "").split(/\n*\[Hint/i)[0]);
        if (!usedNorms.has(eqNorm)) {
          rows.push({
            test_id: test.id,
            question_text: eq.question_text,
            option_a: eq.option_a,
            option_b: eq.option_b,
            option_c: eq.option_c,
            option_d: eq.option_d,
            correct_option: eq.correct_option,
            topic: eq.topic,
            marks: eq.marks || 4,
            sort_order: rows.length,
          });
          usedNorms.add(eqNorm);
        }
      }
    }

    // Replace questions for this test
    const { error: delErr } = await supabase.from("cbt_questions").delete().eq("test_id", test.id);
    if (delErr) {
      console.error(`Delete failed for ${test.title}:`, delErr.message);
      continue;
    }
    const { error: insErr } = await supabase.from("cbt_questions").insert(rows);
    if (insErr) {
      console.error(`Insert failed for ${test.title}:`, insErr.message);
      continue;
    }
    await supabase
      .from("cbt_tests")
      .update({ question_limit: rows.length, duration_minutes: 180 })
      .eq("id", test.id);

    fixedCount++;
    console.log(`Fixed ${test.title}: ${currentCount} -> ${rows.length} Qs`);
  }

  console.log(`\nJEE Main Summary: already75=${already75}, fixed=${fixedCount}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
