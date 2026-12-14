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
    .replace(/<[^>]+>/g, " ")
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

function extractPrepblinkImgs(text) {
  const out = [];
  const tokenRe = /\[\[(?:draw|smiles):#([a-f0-9]{40})\]\]/gi;
  let m;
  while ((m = tokenRe.exec(text || "")) !== null) {
    out.push(`https://media.prepblink.com/fig/${m[1].toLowerCase()}.png`);
  }
  const urlRe = /https:\/\/media\.prepblink\.com\/fig\/[a-f0-9]+\.png/gi;
  while ((m = urlRe.exec(text || "")) !== null) {
    out.push(m[0]);
  }
  return Array.from(new Set(out));
}

function parsePyqsideArticles(html) {
  const results = [];
  const qRe = /"stem"\s*:\s*"((?:\\.|[^"\\])*)"[\s\S]*?"options"\s*:\s*(\[(?:\\.|[^\]])*\])/g;
  let m;
  while ((m = qRe.exec(html)) !== null) {
    try {
      const stemText = JSON.parse(`"${m[1]}"`);
      const opts = JSON.parse(m[2]);
      const stemImgs = extractPrepblinkImgs(stemText);
      const optImgs = Array.isArray(opts) ? opts.map((o) => extractPrepblinkImgs(String(o))) : [];
      if (stemImgs.length === 0 && optImgs.every((arr) => arr.length === 0)) continue;
      results.push({
        norm: normText(stemText.replace(/\$[^$]+\$/g, " ")).slice(0, 80),
        stemImgs,
        optImgs,
      });
    } catch {}
  }
  return results;
}

function replaceExamgoalDiagrams(text, newImgs) {
  if (!text || !newImgs || newImgs.length === 0) return text;
  let i = 0;
  return text.replace(/\[Diagram:\s*https?:\/\/[^\]]*examgoal\.net[^\]]+\]/gi, (orig) => {
    const replacement = newImgs[i++];
    return replacement ? `[Diagram: ${replacement}]` : orig;
  });
}

async function main() {
  console.log("Fetching pyqside.com paper list...");
  const indexHtml = await fetch("https://pyqside.com/pyq/jee-main/papers").then((r) => r.text());
  const paperLinks = Array.from(
    new Set(indexHtml.match(/\/pyq\/jee-main\/paper\/(?:2019|202[0-6])\/[a-z0-9-]+/gi) || []),
  );
  console.log(`Found ${paperLinks.length} pyqside papers.`);

  const pyqMap = new Map();
  for (const href of paperLinks) {
    pyqMap.set(normalizeShiftKey(href), `https://pyqside.com${href}`);
  }

  const { data: tests, error } = await supabase
    .from("cbt_tests")
    .select("id, title")
    .ilike("title", "%JEE Main%");

  if (error) throw error;
  console.log(`Found ${tests.length} JEE Main tests in Supabase.`);

  let updatedQuestions = 0;
  for (const test of tests) {
    const key = normalizeShiftKey(test.title);
    const url = pyqMap.get(key);
    if (!url) continue;

    const { data: questions } = await supabase
      .from("cbt_questions")
      .select("id, question_text, option_a, option_b, option_c, option_d")
      .eq("test_id", test.id);

    const hasExamgoal = (questions || []).some((q) =>
      [q.question_text, q.option_a, q.option_b, q.option_c, q.option_d].some((v) =>
        /examgoal\.net/i.test(v || ""),
      ),
    );
    if (!hasExamgoal) continue;

    const html = await fetch(url).then((r) => r.text());
    const parsed = parsePyqsideArticles(html);
    if (updatedQuestions === 0 && tests.indexOf(test) === 0) {
      console.log("DEBUG first paper:", url, "htmlLen:", html.length, "parsed:", parsed.length, "sample:", parsed[0]);
    }

    for (const q of questions) {
      const qBodyOnly = (q.question_text || "").split(/\n*\[Hint|\n*\[Solution\]/i)[0] || "";
      const qNorm = normText(qBodyOnly).slice(0, 45);
      if (qNorm.length < 12) continue;

      const match = parsed.find((p) => p.norm.includes(qNorm.slice(0, 28)) || qNorm.includes(p.norm.slice(0, 28)));
      if (!match) continue;

      const qParts = (q.question_text || "").split(/(\n*\[Hint[\s\S]*)/i);
      const updatedStem = replaceExamgoalDiagrams(qParts[0], match.stemImgs);
      const newQuestionText = updatedStem + (qParts[1] || "");
      const newOptA = replaceExamgoalDiagrams(q.option_a, match.optImgs[0]);
      const newOptB = replaceExamgoalDiagrams(q.option_b, match.optImgs[1]);
      const newOptC = replaceExamgoalDiagrams(q.option_c, match.optImgs[2]);
      const newOptD = replaceExamgoalDiagrams(q.option_d, match.optImgs[3]);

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
        updatedQuestions++;
      }
    }
    console.log(`Processed ${test.title} (updated total: ${updatedQuestions})`);
  }
  console.log(`Done! Replaced diagrams in ${updatedQuestions} questions.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
