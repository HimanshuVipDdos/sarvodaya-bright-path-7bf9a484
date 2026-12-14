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

function normText(str) {
  return (str || "")
    .replace(/\[Diagram:[^\]]+\]/gi, " ")
    .replace(/\[math\]/gi, " ")
    .replace(/\$[^$]+\$/g, " ")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

function normalizeShiftKey(title) {
  const yr = title.match(/\b(2019|202[0-6])\b/)?.[1] || "";
  const day = title.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/i)?.[1] || "";
  const month = title.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/i)?.[1]?.slice(0, 3).toLowerCase() || "";
  const shift = /evening|shift\s*2/i.test(title) ? "evening" : /morning|shift\s*1/i.test(title) ? "morning" : "";
  return `${yr}-${day}-${month}-${shift}`;
}

function convertTokensToDiagrams(text) {
  if (!text) return "";
  return text.replace(/\[\[(?:draw|smiles):#([a-f0-9]{40})\]\]/gi, (_, h) => `\n[Diagram: https://media.prepblink.com/fig/${h.toLowerCase()}.png]\n`).trim();
}

function parsePyqsideQuestions(html) {
  const results = [];
  const qRe = /"stem"\s*:\s*"((?:\\.|[^"\\])*)"[\s\S]*?"options"\s*:\s*(\[(?:\\.|[^\]])*\])/g;
  let m;
  while ((m = qRe.exec(html)) !== null) {
    try {
      const stemText = JSON.parse(`"${m[1]}"`);
      const opts = JSON.parse(m[2]);
      results.push({
        norm: normText(stemText).slice(0, 70),
        stem: convertTokensToDiagrams(stemText),
        opts: Array.isArray(opts) ? opts.map((o) => convertTokensToDiagrams(String(o))) : [],
      });
    } catch {}
  }
  return results;
}

async function main() {
  const indexHtml = await fetch("https://pyqside.com/pyq/jee-main/papers").then((r) => r.text());
  const paperLinks = Array.from(
    new Set(indexHtml.match(/\/pyq\/jee-main\/paper\/(?:2019|202[0-6])\/[a-z0-9-]+/gi) || []),
  );
  const pyqMap = new Map();
  for (const href of paperLinks) {
    pyqMap.set(normalizeShiftKey(href), `https://pyqside.com${href}`);
  }

  const { data: tests } = await supabase
    .from("cbt_tests")
    .select("id, title")
    .ilike("title", "%JEE Main%");

  let fixed = 0;
  for (const test of tests || []) {
    const url = pyqMap.get(normalizeShiftKey(test.title));
    if (!url) continue;

    const { data: questions } = await supabase
      .from("cbt_questions")
      .select("id, question_text, option_a, option_b, option_c, option_d")
      .eq("test_id", test.id);

    const hasMathPlaceholder = (questions || []).some((q) =>
      [q.question_text, q.option_a, q.option_b, q.option_c, q.option_d].some((v) =>
        /\[math\]/i.test(v || ""),
      ),
    );
    if (!hasMathPlaceholder) continue;

    const html = await fetch(url).then((r) => r.text());
    const parsed = parsePyqsideQuestions(html);

    for (const q of questions) {
      const qParts = (q.question_text || "").split(/(\n*\[Hint[\s\S]*)/i);
      const qBodyOnly = qParts[0] || "";
      const qNorm = normText(qBodyOnly).slice(0, 45);
      if (qNorm.length < 12) continue;

      const match = parsed.find((p) => p.norm.includes(qNorm.slice(0, 26)) || qNorm.includes(p.norm.slice(0, 26)));
      if (!match) continue;

      const newStem = /\[math\]/i.test(qBodyOnly) && match.stem ? match.stem : qBodyOnly;
      const newOptA = /\[math\]/i.test(q.option_a || "") && match.opts[0] ? match.opts[0] : q.option_a;
      const newOptB = /\[math\]/i.test(q.option_b || "") && match.opts[1] ? match.opts[1] : q.option_b;
      const newOptC = /\[math\]/i.test(q.option_c || "") && match.opts[2] ? match.opts[2] : q.option_c;
      const newOptD = /\[math\]/i.test(q.option_d || "") && match.opts[3] ? match.opts[3] : q.option_d;
      const newQuestionText = `${newStem}${qParts[1] || ""}`;

      if (
        newQuestionText !== q.question_text ||
        newOptA !== q.option_a ||
        newOptB !== q.option_b ||
        newOptC !== q.option_c ||
        newOptD !== q.option_d
      ) {
        await supabase
          .from("cbt_questions")
          .update({
            question_text: newQuestionText,
            option_a: newOptA,
            option_b: newOptB,
            option_c: newOptC,
            option_d: newOptD,
          })
          .eq("id", q.id);
        fixed++;
      }
    }
    console.log(`Processed ${test.title} (fixed total: ${fixed})`);
  }
  console.log(`Done! Fixed [math] with real LaTeX in ${fixed} questions.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
