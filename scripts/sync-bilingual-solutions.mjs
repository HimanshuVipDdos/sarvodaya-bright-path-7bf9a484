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

const HI_MARKER = "\n[HI] ";
const CONCURRENCY = 12;

function bilingual(en, hi) {
  const e = String(en ?? "").trim();
  const h = String(hi ?? "").trim();
  if (!h || h === e) return e;
  return `${e}${HI_MARKER}${h}`;
}

function replaceDrawTokens(text) {
  if (!text) return "";
  return String(text).replace(
    /\[\[(?:draw|smiles):#([a-f0-9]{40})\]\]/gi,
    (_, hash) => `\n[Diagram: https://media.prepblink.com/fig/${hash.toLowerCase()}.png]\n`,
  );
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

function makeHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function makeNumericalOptions(rawAns, seedStr) {
  const num = Number(rawAns);
  if (!Number.isFinite(num)) return { opts: [String(rawAns), "0", "1", "None of these"], correctIdx: 0 };
  const isInt = Number.isInteger(num);
  const step = Math.abs(num) >= 100 ? Math.max(5, Math.round(Math.abs(num) * 0.1)) : Math.abs(num) >= 10 ? 2 : isInt ? 1 : 0.5;
  const cands = isInt
    ? [num - step, num + step, num + step * 2, num - step * 2, num + 1, num + 3]
    : [Number((num - step).toFixed(2)), Number((num + step).toFixed(2)), Number((num + step * 2).toFixed(2)), Number((num - step * 2).toFixed(2))];
  const seen = new Set([String(num)]);
  const base = [String(num)];
  for (const c of cands) {
    if (base.length >= 4) break;
    const s = String(c);
    if (!seen.has(s)) { seen.add(s); base.push(s); }
  }
  const rot = makeHash(seedStr) % 4;
  const rotated = [...base.slice(rot), ...base.slice(0, rot)];
  return { opts: rotated, correctIdx: rotated.indexOf(base[0]) };
}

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

async function fetchDetailItem(urlPath) {
  try {
    const html = await fetch(`https://pyqside.com${urlPath}`).then((r) => r.text());
    const items = extractPublicPyq(html);
    return items[0] || null;
  } catch {
    return null;
  }
}

async function processPaper(testId, title, paperUrl, maxCount = null) {
  const html = await fetch(paperUrl).then((r) => r.text());
  let rawItems = extractPublicPyq(html);
  if (rawItems.length === 0) {
    console.warn(`No items on ${paperUrl}`);
    return;
  }

  if (maxCount === 75 && rawItems.length > 75) {
    const bySubj = { Physics: [], Chemistry: [], Mathematics: [] };
    for (const it of rawItems) {
      const s = /phys/i.test(it.subject) ? "Physics" : /chem/i.test(it.subject) ? "Chemistry" : "Mathematics";
      bySubj[s].push(it);
    }
    rawItems = [
      ...bySubj.Physics.slice(0, 25),
      ...bySubj.Chemistry.slice(0, 25),
      ...bySubj.Mathematics.slice(0, 25),
    ];
  }

  // Fetch individual question pages in parallel batches for real step-by-step solutions + Hindi translations
  const detailed = [];
  for (let i = 0; i < rawItems.length; i += CONCURRENCY) {
    const chunk = rawItems.slice(i, i + CONCURRENCY);
    const fetched = await Promise.all(
      chunk.map((it) => (it.url ? fetchDetailItem(it.url) : Promise.resolve(it))),
    );
    for (let j = 0; j < chunk.length; j++) {
      detailed.push(fetched[j] || chunk[j]);
    }
  }

  const rows = detailed.map((item, idx) => {
    const hi = item?.tr?.hi || {};
    const stemEn = replaceDrawTokens(item.stem || "");
    const stemHi = replaceDrawTokens(hi.stem || "");
    const hintEn = replaceDrawTokens(item.hint || "");
    const hintHi = replaceDrawTokens(hi.hint || "");
    const solEn = replaceDrawTokens(item.solution || "");
    const solHi = replaceDrawTokens(hi.solution || "");

    const optsEn = Array.isArray(item.options) ? item.options.map((o) => replaceDrawTokens(o)) : [];
    const optsHi = Array.isArray(hi.options) ? hi.options.map((o) => replaceDrawTokens(o)) : [];
    const isMcq = optsEn.length >= 4;
    const ansStr = String(item.answer ?? "").trim();

    let option_a, option_b, option_c, option_d, correct_option = "a";
    if (isMcq) {
      option_a = bilingual(optsEn[0], optsHi[0]);
      option_b = bilingual(optsEn[1], optsHi[1]);
      option_c = bilingual(optsEn[2], optsHi[2]);
      option_d = bilingual(optsEn[3], optsHi[3]);
      const d = Number(ansStr.split(",")[0]?.trim());
      if (d >= 1 && d <= 4) correct_option = ["a", "b", "c", "d"][d - 1];
      else if (/^[a-d]$/i.test(ansStr)) correct_option = ansStr.toLowerCase();
    } else {
      const { opts, correctIdx } = makeNumericalOptions(ansStr, String(item.uid || item.id || idx));
      [option_a, option_b, option_c, option_d] = opts;
      correct_option = ["a", "b", "c", "d"][correctIdx >= 0 ? correctIdx : 0];
    }

    const ansLabel = isMcq ? correct_option.toUpperCase() : ansStr;
    const hintBlock = hintEn
      ? `[Hint]: ${bilingual(hintEn, hintHi)}`
      : `[Hint]: Recall the core formula from ${item.chapter || item.topic || item.subject}.`;
    const solBlock = solEn
      ? `[Solution]: ${bilingual(solEn, solHi)}`
      : `[Solution]: Correct Answer is (${ansLabel}). Concept: ${item.topic || item.chapter || item.subject}.`;

    const fullStem = bilingual(stemEn, stemHi);
    const subjLower = (item.subject || "physics").toLowerCase();
    const topicSlug = `${subjLower} - ${(item.chapter || item.topic || "general").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    return {
      test_id: testId,
      question_text: `${fullStem}\n\n${hintBlock}\n${solBlock}`,
      option_a,
      option_b,
      option_c,
      option_d,
      correct_option,
      topic: topicSlug,
      marks: 4,
      sort_order: idx,
    };
  });

  const { error: delErr } = await supabase.from("cbt_questions").delete().eq("test_id", testId);
  if (delErr) throw delErr;
  const { error: insErr } = await supabase.from("cbt_questions").insert(rows);
  if (insErr) throw insErr;
  await supabase.from("cbt_tests").update({ question_limit: rows.length }).eq("id", testId);

  const hiCount = detailed.filter((d) => d?.tr?.hi?.stem).length;
  const solCount = detailed.filter((d) => d?.solution).length;
  console.log(`✅ ${title}: ${rows.length} Qs | ${solCount} detailed solutions | ${hiCount} bilingual HI+EN`);
}

async function main() {
  const yearFilter = process.argv.includes("--year")
    ? process.argv[process.argv.indexOf("--year") + 1]
    : "2026";

  // 1. JEE Main for target year
  const indexHtml = await fetch("https://pyqside.com/pyq/jee-main/papers").then((r) => r.text());
  const links = Array.from(new Set(indexHtml.match(/\/pyq\/jee-main\/paper\/(?:2019|202[0-6])\/[a-z0-9-]+/gi) || []));
  const pyqMap = new Map();
  for (const href of links) pyqMap.set(normalizeShiftKey(href), `https://pyqside.com${href}`);

  const { data: tests } = await supabase
    .from("cbt_tests")
    .select("id, title")
    .ilike("title", `%JEE Main ${yearFilter}%`)
    .order("title");

  console.log(`Processing ${(tests || []).length} JEE Main ${yearFilter} papers...`);
  for (const t of tests || []) {
    const url = pyqMap.get(normalizeShiftKey(t.title));
    if (!url) continue;
    await processPaper(t.id, t.title, url, 75);
  }

  // 2. JEE Advanced for target year
  for (const p of ["paper-1", "paper-2"]) {
    const advTitle = `JEE Advanced ${yearFilter} ${p === "paper-1" ? "Paper 1" : "Paper 2"} (Official)`;
    const { data: t } = await supabase.from("cbt_tests").select("id, title").eq("title", advTitle).maybeSingle();
    if (t) {
      await processPaper(t.id, t.title, `https://pyqside.com/pyq/jee-advanced/paper/${yearFilter}/${p}`, null);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
