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

function normStem(text) {
  return (text || "")
    .split(/\n*\[Hint|\n*\[Solution\]/i)[0]
    .replace(/\[Diagram:[^\]]+\]/gi, "")
    .replace(/\[math\]/gi, "")
    .replace(/\$[^$]+\$/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase()
    .slice(0, 60);
}

async function main() {
  // Fetch all JEE Main tests ordered newest first (2026 -> 2019)
  const { data: tests, error: tErr } = await supabase
    .from("cbt_tests")
    .select("id, title")
    .ilike("title", "%JEE Main%")
    .not("title", "ilike", "%Unique PYQs%");

  if (tErr) throw tErr;

  const sortedTests = (tests || []).sort((a, b) => {
    const ya = Number(a.title.match(/\b(20\d{2})\b/)?.[1] || 0);
    const yb = Number(b.title.match(/\b(20\d{2})\b/)?.[1] || 0);
    return yb - ya;
  });

  const buckets = {
    physics: new Map(),   // topic -> questions[]
    chemistry: new Map(),
    mathematics: new Map(),
  };
  const seenStems = new Set();

  for (const t of sortedTests) {
    const { data: qs } = await supabase
      .from("cbt_questions")
      .select("question_text, option_a, option_b, option_c, option_d, correct_option, marks, topic")
      .eq("test_id", t.id);

    for (const q of qs || []) {
      const key = normStem(q.question_text);
      if (key.length < 15 || seenStems.has(key)) continue;
      seenStems.add(key);

      const topicRaw = (q.topic || "").toLowerCase();
      const sub = topicRaw.includes("physics")
        ? "physics"
        : topicRaw.includes("chem")
          ? "chemistry"
          : topicRaw.includes("math")
            ? "mathematics"
            : null;
      if (!sub) continue;

      const chapter = topicRaw.split("·")[1]?.trim() || "general";
      if (!buckets[sub].has(chapter)) buckets[sub].set(chapter, []);
      buckets[sub].get(chapter).push(q);
    }
  }

  // Round-robin across all chapters in each subject so every high-yield topic is covered!
  function pickBalanced(chapterMap, targetCount) {
    const chapters = Array.from(chapterMap.values());
    const picked = [];
    let idx = 0;
    while (picked.length < targetCount && chapters.some((arr) => arr.length > idx)) {
      for (const arr of chapters) {
        if (picked.length >= targetCount) break;
        if (idx < arr.length) {
          picked.push(arr[idx]);
        }
      }
      idx++;
    }
    return picked;
  }

  const specs = [
    {
      title: "Unique PYQs — Physics Top 500 (JEE Main 2027 Target)",
      sub: "physics",
      count: 500,
      desc: "[TYPE:practice] Curated 500 high-yield unique Physics PYQs across every repeated JEE Main pattern & chapter (2019–2026) with Solutions & Hints.",
    },
    {
      title: "Unique PYQs — Chemistry Top 500 (JEE Main 2027 Target)",
      sub: "chemistry",
      count: 500,
      desc: "[TYPE:practice] Curated 500 high-yield unique Chemistry PYQs across Organic, Inorganic & Physical repeated JEE Main patterns (2019–2026) with Solutions & Hints.",
    },
    {
      title: "Unique PYQs — Mathematics Top 500 (JEE Main 2027 Target)",
      sub: "mathematics",
      count: 500,
      desc: "[TYPE:practice] Curated 500 high-yield unique Mathematics PYQs across Calculus, Algebra, Vectors/3D & Conics repeated JEE Main patterns (2019–2026) with Solutions & Hints.",
    },
  ];

  // Clean up any older Unique PYQs sets before inserting fresh 1500
  await supabase.from("cbt_tests").delete().ilike("title", "Unique PYQs%");

  const { data: batchRow } = await supabase
    .from("batches")
    .select("id")
    .eq("slug", "unique-1000-pyqs-jee-main-2027")
    .maybeSingle();

  let totalInserted = 0;
  for (const s of specs) {
    const selected = pickBalanced(buckets[s.sub], s.count);
    const { data: created, error: cErr } = await supabase
      .from("cbt_tests")
      .insert({
        title: s.title,
        description: s.desc,
        duration_minutes: 180,
        marks_per_question: 4,
        negative_marking: true,
        negative_marks: 1,
        is_published: true,
        access_mode: batchRow?.id ? "batch" : "free",
        batch_id: batchRow?.id || null,
        results_published: true,
      })
      .select("id")
      .single();

    if (cErr || !created) {
      console.error(`Failed creating ${s.title}:`, cErr?.message);
      continue;
    }

    const rows = selected.map((q, i) => ({
      test_id: created.id,
      question_text: q.question_text,
      option_a: q.option_a,
      option_b: q.option_b,
      option_c: q.option_c,
      option_d: q.option_d,
      correct_option: q.correct_option,
      marks: q.marks || 4,
      sort_order: i + 1,
      topic: q.topic,
    }));

    const { error: qErr } = await supabase.from("cbt_questions").insert(rows);
    if (qErr) {
      console.error(`Failed inserting questions for ${s.title}:`, qErr.message);
    } else {
      totalInserted += rows.length;
      console.log(`Inserted ${rows.length} questions into "${s.title}"`);
    }
  }

  console.log(`Done! Curated ${totalInserted} Unique PYQs for Practice section.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
