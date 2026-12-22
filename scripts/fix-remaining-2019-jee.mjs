import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

function decodeDevalue(data) {
  if (!Array.isArray(data)) return data;
  const cache = new Map();
  function hydrate(idx) {
    if (typeof idx !== "number" || idx < 0 || idx >= data.length) return idx;
    if (cache.has(idx)) return cache.get(idx);
    const raw = data[idx];
    if (raw === null || typeof raw !== "object") return raw;
    if (Array.isArray(raw)) {
      const arr = [];
      cache.set(idx, arr);
      for (const item of raw) arr.push(hydrate(item));
      return arr;
    }
    const obj = {};
    cache.set(idx, obj);
    for (const [k, v] of Object.entries(raw)) obj[k] = hydrate(v);
    return obj;
  }
  return hydrate(0);
}

function cleanHtmlNoThirdPartyImg(html) {
  if (!html) return "";
  let out = html.replace(/<img[^>]+(?:data-orsrc|src)=["']([^"']+)["'][^>]*>/gi, (_, url) => {
    // Never include third-party watermarked examgoal/examside images
    if (/examgoal|examside/i.test(url)) return "";
    return `\n[Diagram: ${url}]\n`;
  });
  out = out.replace(/<mjx-container[^>]*>[\s\S]*?<\/mjx-container>/gi, " [math] ");
  out = out.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n");
  out = out
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

function normStem(str) {
  return (str || "")
    .replace(/\[Diagram:[^\]]+\]/gi, " ")
    .replace(/\[math\]/gi, " ")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
    .slice(0, 40);
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Sarvodaya-PYQ-Fixer/1.0" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function main() {
  const indexJson = await fetchJson("https://questions.examside.com/past-years/year-wise/jee/jee-main/__data.json");
  const node1 = decodeDevalue(indexJson.nodes?.[1]?.data);
  const papers2019 = (node1?.papers || []).find((g) => String(g.title) === "2019")?.papers || [];

  for (const paper of papers2019) {
    const { data: test } = await supabase
      .from("cbt_tests")
      .select("id, title")
      .eq("title", paper.title)
      .maybeSingle();
    if (!test) continue;

    const { data: existingQs } = await supabase
      .from("cbt_questions")
      .select("id, question_text, sort_order")
      .eq("test_id", test.id);

    const curCount = existingQs?.length || 0;
    if (curCount === 75) continue;

    const slug = paper.slug || paper.key;
    const paperJson = await fetchJson(`https://questions.examside.com/past-years/year-wise/jee/jee-main/${slug}/__data.json`);
    const pNode = decodeDevalue(paperJson.nodes?.[1]?.data);
    const qIds = (pNode?.questions || []).flatMap((b) => (b.questions || []).map((q) => q.question_id || q.id)).filter(Boolean);

    const usedNorms = new Set((existingQs || []).map((q) => normStem((q.question_text || "").split(/\n*\[Hint/i)[0])));
    const toInsert = [];
    let nextOrder = curCount;

    for (const qid of qIds) {
      if (curCount + toInsert.length >= 75) break;
      try {
        const qJson = await fetchJson(`https://questions.examside.com/past-years/year-wise/jee/jee-main/${slug}/${qid}/__data.json`);
        const qNode = decodeDevalue(qJson.nodes?.[2]?.data);
        for (const q of qNode?.questions || []) {
          if (curCount + toInsert.length >= 75) break;
          const en = q?.question?.en;
          if (!en?.content) continue;
          const stem = cleanHtmlNoThirdPartyImg(en.content);
          const n = normStem(stem);
          if (!n || usedNorms.has(n)) continue;

          const opts = en.options || [];
          const isMcq = opts.length >= 4;
          const correctRaw = Array.isArray(en.correct_options) ? en.correct_options[0] : en.correct_options;
          const ansIdx = isMcq ? opts.findIndex((o) => o.identifier === correctRaw || o.id === correctRaw) : -1;
          const correct_option = ansIdx >= 0 && ansIdx < 4 ? ["a", "b", "c", "d"][ansIdx] : "a";

          const expl = cleanHtmlNoThirdPartyImg(en.explanation || "");
          const hint = `[Hint (${q.topic || "Core Concept"}): Review the key formula and apply step-by-step.]`;
          const sol = expl ? `[Solution]: ${expl}` : `[Solution]: Correct Answer is (${correct_option.toUpperCase()}).`;

          toInsert.push({
            test_id: test.id,
            question_text: `${stem}\n\n${hint}\n${sol}`,
            option_a: isMcq ? cleanHtmlNoThirdPartyImg(opts[0]?.content) || "Option A" : `Answer: ${correctRaw ?? ""}`,
            option_b: isMcq ? cleanHtmlNoThirdPartyImg(opts[1]?.content) || "Option B" : "0",
            option_c: isMcq ? cleanHtmlNoThirdPartyImg(opts[2]?.content) || "Option C" : "1",
            option_d: isMcq ? cleanHtmlNoThirdPartyImg(opts[3]?.content) || "Option D" : "None of these",
            correct_option,
            topic: `${(q.subject || "physics").toLowerCase()} - ${(q.topic || "general").toLowerCase()}`,
            marks: 4,
            sort_order: nextOrder++,
          });
          usedNorms.add(n);
        }
      } catch {}
    }

    if (toInsert.length > 0) {
      const { error: insErr } = await supabase.from("cbt_questions").insert(toInsert);
      if (!insErr) {
        await supabase.from("cbt_tests").update({ question_limit: curCount + toInsert.length }).eq("id", test.id);
        console.log(`Topped up ${test.title}: ${curCount} -> ${curCount + toInsert.length} Qs`);
      }
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
