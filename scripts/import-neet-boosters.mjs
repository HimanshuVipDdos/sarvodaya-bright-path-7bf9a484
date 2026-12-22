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

function selectNeet180(items) {
  if (items.length <= 180) return items;
  // Standard NEET 180-Q pattern: Physics (45), Chemistry (45), Biology/Botany+Zoology (90)
  const phys = items.filter((x) => /phys/i.test(x.subject || ""));
  const chem = items.filter((x) => /chem/i.test(x.subject || ""));
  const bio = items.filter((x) => /bio|bot|zoo/i.test(x.subject || ""));
  const picked = [...phys.slice(0, 45), ...chem.slice(0, 45), ...bio.slice(0, 90)];
  if (picked.length < 180) {
    const used = new Set(picked.map((p) => p.id));
    for (const item of items) {
      if (picked.length >= 180) break;
      if (!used.has(item.id)) picked.push(item);
    }
  }
  return picked.slice(0, 180);
}

function mapPyqItemToRow(item, testId, sortOrder) {
  const stem = formatQuestionStem(item);
  const opts = Array.isArray(item.options) ? item.options.map((o) => replaceDrawTokens(o)) : [];
  const isMcq = opts.length >= 4;
  const ansStr = String(item.answer ?? "").trim();

  let option_a = isMcq ? opts[0] : `Answer: ${ansStr}`;
  let option_b = isMcq ? opts[1] : `0`;
  let option_c = isMcq ? opts[2] : `1`;
  let option_d = isMcq ? opts[3] : `None of these`;
  let correct_option = "a";

  if (isMcq) {
    const idx = Number(ansStr.split(",")[0]?.trim());
    if (idx >= 1 && idx <= 4) correct_option = ["a", "b", "c", "d"][idx - 1];
    else if (/^[a-d]$/i.test(ansStr)) correct_option = ansStr.toLowerCase();
  }

  const cleanTopic = (item.topic || item.chapter || "Core Concept").trim();
  const ansLabel = isMcq ? correct_option.toUpperCase() : ansStr;
  const hint = `[Hint (${cleanTopic}): Recall NCERT concept for ${item.chapter || cleanTopic}.]`;
  const sol = item.solution
    ? `[Solution]: ${replaceDrawTokens(item.solution)}`
    : `[Solution]: Correct Answer is (${ansLabel}). Topic: ${cleanTopic} (${item.chapter || item.subject}).`;

  const subjLower = (item.subject || "biology").toLowerCase();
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

const NEET_BOOSTERS = [
  { path: "/pyq/neet/paper/2026/paper", title: "NEET Booster 2026 Full Mock (180 Qs Official Pattern)" },
  { path: "/pyq/neet/paper/2025/paper", title: "NEET Booster 2025 Full Mock (180 Qs Official Pattern)" },
  { path: "/pyq/neet/paper/2024/paper", title: "NEET Booster 2024 Full Mock (180 Qs Official Pattern)" },
  { path: "/pyq/neet/paper/2023/paper", title: "NEET Booster 2023 Full Mock (180 Qs Official Pattern)" },
];

async function main() {
  for (const nb of NEET_BOOSTERS) {
    const html = await fetch(`https://pyqside.com${nb.path}`).then((r) => r.text());
    const rawItems = extractPublicPyq(html);
    const items = selectNeet180(rawItems);
    if (items.length === 0) {
      console.warn(`No items for ${nb.title}`);
      continue;
    }

    const { data: existing } = await supabase
      .from("cbt_tests")
      .select("id")
      .eq("title", nb.title)
      .maybeSingle();

    let testId = existing?.id;
    if (!testId) {
      const { data: created, error: cErr } = await supabase
        .from("cbt_tests")
        .insert({
          title: nb.title,
          description: `Official NEET ${items.length}-Question Booster Mock (Physics 45, Chemistry 45, Biology 90) with NCERT-aligned Hints, Solutions & Clean Diagrams.`,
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
        console.error(`Create failed for ${nb.title}:`, cErr.message);
        continue;
      }
      testId = created.id;
    } else {
      await supabase.from("cbt_questions").delete().eq("test_id", testId);
      await supabase.from("cbt_tests").update({ question_limit: items.length, is_published: true }).eq("id", testId);
    }

    const rows = items.map((item, idx) => mapPyqItemToRow(item, testId, idx));
    const { error: insErr } = await supabase.from("cbt_questions").insert(rows);
    if (insErr) {
      console.error(`Insert failed for ${nb.title}:`, insErr.message);
      continue;
    }
    console.log(`Imported ${nb.title}: ${rows.length} Qs`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
