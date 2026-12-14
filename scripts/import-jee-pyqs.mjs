import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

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
    for (const [k, v] of Object.entries(raw)) {
      obj[k] = hydrate(v);
    }
    return obj;
  }
  return hydrate(0);
}

function stripHtmlKeepImages(html) {
  if (!html) return "";
  // Convert <img src="..."> or data-orsrc to markdown/url tag so diagrams render cleanly
  let out = html.replace(/<img[^>]+(?:data-orsrc|src)=["']([^"']+)["'][^>]*>/gi, (_, url) => `\n[Diagram: ${url}]\n`);
  out = out.replace(/<mjx-container[^>]*>[\s\S]*?<\/mjx-container>/gi, " [math] ");
  out = out.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n");
  out = out.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

function buildHint(topic, explanationText) {
  const cleanTopic = (topic || "Core Concept").replace(/-/g, " ");
  const firstSentence = (explanationText || "").split(/(?<=[.!?])\s+/)[0] || "";
  if (firstSentence && firstSentence.length > 15) {
    return `Hint (${cleanTopic}): ${firstSentence.slice(0, 180)}`;
  }
  return `Hint: Review ${cleanTopic} formulas and apply step-by-step.`;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": "Sarvodaya-PYQ-Importer/1.0" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function main() {
  console.log("Fetching JEE Main 2019-2026 paper index...");
  const indexJson = await fetchJson("https://questions.examside.com/past-years/year-wise/jee/jee-main/__data.json");
  const node1 = decodeDevalue(indexJson.nodes?.[1]?.data);
  const yearGroups = (node1?.papers || []).filter((g) => {
    const yr = Number(g.title);
    return yr >= 2019 && yr <= 2026;
  });

  const allPapers = yearGroups.flatMap((g) => g.papers || []);
  console.log(`Found ${allPapers.length} JEE Main papers (2019-2026).`);

  for (const paper of allPapers) {
    const slug = paper.slug || paper.key;
    const title = paper.title || slug;
    if (!slug) continue;
    const { data: existing } = await supabase
      .from("cbt_tests")
      .select("id")
      .eq("title", title)
      .maybeSingle();

    if (existing?.id) {
      console.log(`Skipping existing: ${title}`);
      continue;
    }

    console.log(`Importing: ${title}...`);
    const paperJson = await fetchJson(`https://questions.examside.com/past-years/year-wise/jee/jee-main/${slug}/__data.json`);
    const pNode = decodeDevalue(paperJson.nodes?.[1]?.data);
    const subjectBuckets = pNode?.questions || [];
    const qIds = subjectBuckets.flatMap((b) => (b.questions || []).map((q) => q.question_id || q.id)).filter(Boolean);

    if (qIds.length === 0) continue;

    // Fetch questions in batches of 4 via /<paper-slug>/<qid>/__data.json
    const collected = new Map();
    for (let i = 0; i < qIds.length; i += 4) {
      const qid = qIds[i];
      try {
        const qJson = await fetchJson(`https://questions.examside.com/past-years/year-wise/jee/jee-main/${slug}/${qid}/__data.json`);
        const qNode = decodeDevalue(qJson.nodes?.[2]?.data);
        for (const q of qNode?.questions || []) {
          if (q?.question_id && !collected.has(q.question_id)) {
            collected.set(q.question_id, q);
          }
        }
      } catch (e) {
        console.warn(`  Batch ${qid} failed: ${e.message}`);
      }
    }

    const { data: createdTest, error: testErr } = await supabase
      .from("cbt_tests")
      .insert({
        title,
        description: `Official JEE Main PYQ Paper (${paper.year || ""}) with step-by-step solutions, hints, and diagrams.`,
        duration_minutes: 180,
        marks_per_question: 4,
        negative_marking: true,
        negative_marks: 1,
        is_published: true,
        access_mode: "free",
        results_published: true,
      })
      .select("id")
      .single();

    if (testErr || !createdTest) {
      console.error(`  Failed to create test ${title}:`, testErr?.message);
      continue;
    }

    const rows = [];
    let order = 1;
    for (const q of collected.values()) {
      const en = q.question?.en;
      if (!en) continue;
      const opts = en.options || [];
      const expText = stripHtmlKeepImages(en.explanation || "");
      const topicLabel = [q.subject, q.chapter].filter(Boolean).join(" · ");
      const hintText = buildHint(topicLabel, expText);
      const fullQuestion = `${stripHtmlKeepImages(en.content)}\n\n[${hintText}]\n\n[Solution]\n${expText}`;
      const correct = (en.correct_options?.[0] || en.answer || "a").toString().toLowerCase().slice(0, 1);

      rows.push({
        test_id: createdTest.id,
        question_text: fullQuestion,
        option_a: stripHtmlKeepImages(opts[0]?.content || "Option A"),
        option_b: stripHtmlKeepImages(opts[1]?.content || "Option B"),
        option_c: stripHtmlKeepImages(opts[2]?.content || "Option C"),
        option_d: stripHtmlKeepImages(opts[3]?.content || "Option D"),
        correct_option: ["a", "b", "c", "d"].includes(correct) ? correct : "a",
        marks: 4,
        sort_order: order++,
        topic: topicLabel || "JEE Main",
      });
    }

    if (rows.length > 0) {
      const { error: qErr } = await supabase.from("cbt_questions").insert(rows);
      if (qErr) {
        console.error(`  Failed inserting questions for ${title}:`, qErr.message);
      } else {
        console.log(`  Inserted ${rows.length} questions for ${title}`);
      }
    }
  }
  console.log("Done!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
