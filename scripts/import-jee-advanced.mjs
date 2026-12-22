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

function mapPyqItemToRow(item, testId, sortOrder) {
  const stem = formatQuestionStem(item);
  const opts = Array.isArray(item.options) ? item.options.map((o) => replaceDrawTokens(o)) : [];
  const isMcq = opts.length >= 4;
  const ansStr = String(item.answer ?? "").trim();

  let option_a = isMcq ? opts[0] : `Numerical / Integer Answer: ${ansStr}`;
  let option_b = isMcq ? opts[1] : `0`;
  let option_c = isMcq ? opts[2] : `1`;
  let option_d = isMcq ? opts[3] : `None of these`;
  let correct_option = "a";

  if (isMcq) {
    const firstDigit = ansStr.split(",")[0]?.trim();
    const idx = Number(firstDigit);
    if (idx >= 1 && idx <= 4) {
      correct_option = ["a", "b", "c", "d"][idx - 1];
    } else if (/^[a-d]$/i.test(firstDigit)) {
      correct_option = firstDigit.toLowerCase();
    }
  }

  const cleanTopic = (item.topic || item.chapter || "Core Concept").trim();
  const ansLabel = isMcq ? (ansStr.includes(",") ? ansStr : correct_option.toUpperCase()) : ansStr;
  const hint = `[Hint (${cleanTopic}): Break down the problem using ${item.chapter || cleanTopic} principles.]`;
  const sol = item.solution
    ? `[Solution]: ${replaceDrawTokens(item.solution)}`
    : `[Solution]: Official Answer is ${ansLabel}. Concept: ${cleanTopic} (${item.chapter || item.subject}).`;

  const subjLower = (item.subject || "physics").toLowerCase();
  const topicSlug = `${subjLower} - ${(item.chapter || item.topic || "general").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

  return {
    test_id: testId,
    question_text: `${stem}\n\n${hint}\n${sol}`,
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

const TOP_PAPERS = [
  { year: 2026, paper: "paper-1", title: "JEE Advanced 2026 Paper 1 (Official)" },
  { year: 2026, paper: "paper-2", title: "JEE Advanced 2026 Paper 2 (Official)" },
  { year: 2025, paper: "paper-1", title: "JEE Advanced 2025 Paper 1 (Official)" },
  { year: 2025, paper: "paper-2", title: "JEE Advanced 2025 Paper 2 (Official)" },
  { year: 2024, paper: "paper-1", title: "JEE Advanced 2024 Paper 1 (Official)" },
  { year: 2024, paper: "paper-2", title: "JEE Advanced 2024 Paper 2 (Official)" },
  { year: 2023, paper: "paper-1", title: "JEE Advanced 2023 Paper 1 (Official)" },
  { year: 2023, paper: "paper-2", title: "JEE Advanced 2023 Paper 2 (Official)" },
  { year: 2022, paper: "paper-1", title: "JEE Advanced 2022 Paper 1 (Official)" },
  { year: 2022, paper: "paper-2", title: "JEE Advanced 2022 Paper 2 (Official)" },
];

async function main() {
  for (const p of TOP_PAPERS) {
    const url = `https://pyqside.com/pyq/jee-advanced/paper/${p.year}/${p.paper}`;
    const html = await fetch(url).then((r) => r.text());
    const items = extractPublicPyq(html);
    if (items.length === 0) {
      console.warn(`No items found for ${p.title}`);
      continue;
    }

    const { data: existing } = await supabase
      .from("cbt_tests")
      .select("id")
      .eq("title", p.title)
      .maybeSingle();

    let testId = existing?.id;
    if (!testId) {
      const { data: created, error: cErr } = await supabase
        .from("cbt_tests")
        .insert({
          title: p.title,
          description: `Official JEE Advanced ${p.year} ${p.paper.replace("-", " ").toUpperCase()} (${items.length} Questions · Physics, Chemistry & Mathematics) with Solutions, Hints & Clean Diagrams.`,
          access_mode: "free",
          duration_minutes: 180,
          marks_per_question: 4,
          negative_marking: true,
          negative_marks: 1,
          question_limit: items.length,
          is_published: true,
          results_published: true,
        })
        .select("id")
        .single();
      if (cErr) {
        console.error(`Create failed for ${p.title}:`, cErr.message);
        continue;
      }
      testId = created.id;
    } else {
      await supabase.from("cbt_questions").delete().eq("test_id", testId);
      await supabase
        .from("cbt_tests")
        .update({ question_limit: items.length, is_published: true })
        .eq("id", testId);
    }

    const rows = items.map((item, idx) => mapPyqItemToRow(item, testId, idx));
    const { error: insErr } = await supabase.from("cbt_questions").insert(rows);
    if (insErr) {
      console.error(`Insert failed for ${p.title}:`, insErr.message);
      continue;
    }
    console.log(`Imported ${p.title}: ${rows.length} Qs`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
