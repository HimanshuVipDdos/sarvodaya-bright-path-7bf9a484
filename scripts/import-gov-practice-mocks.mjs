import { createClient } from "@supabase/supabase-js";
import {
  INDIAN_GEO_RIVERS,
  INDIAN_GEO_CLIMATE_PASSES,
  INDIAN_GEO_PARKS_AGRI,
  HINDI_GRAMMAR_BANK,
  GK_CONSTITUTION_SCIENCE,
  ENGLISH_COMPREHENSION_BANK,
  CDP_TEACHING_BANK,
} from "./data/gov-banks.mjs";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

// Deterministic option shuffler so correct answer isn't always 'a'
function makeRow(qTuple, testId, sortOrder, marks = 2) {
  const [question, a, b, c, d, corr, topic, hint, solution] = qTuple;
  const opts = [
    { key: "a", val: a },
    { key: "b", val: b },
    { key: "c", val: c },
    { key: "d", val: d },
  ];
  const shift = sortOrder % 4;
  const rotated = [...opts.slice(shift), ...opts.slice(0, shift)];
  const newCorrIdx = rotated.findIndex((o) => o.key === corr);
  const newCorr = ["a", "b", "c", "d"][newCorrIdx >= 0 ? newCorrIdx : 0];

  return {
    test_id: testId,
    question_text: `${question}\n\n[Hint]: ${hint}\n[Solution]: ${solution}`,
    option_a: rotated[0].val,
    option_b: rotated[1].val,
    option_c: rotated[2].val,
    option_d: rotated[3].val,
    correct_option: newCorr,
    topic,
    marks,
    sort_order: sortOrder,
  };
}

// Programmatic, mathematically verified Quant / Maths generators
function genPercentageProfitLoss(count = 25, offset = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = i + offset;
    const type = i % 5;
    if (type === 0) {
      const p = 10 + ((n * 5) % 40);
      const base = 200 + (n % 8) * 100;
      const ans = (base * p) / 100;
      out.push([
        `What is ${p}% of ${base}?`,
        `${ans}`, `${ans + 10}`, `${ans - 5}`, `${ans + 25}`,
        "a", "maths - percentage",
        `Use (P / 100) × Base.`,
        `${p}% of ${base} = (${p}/100) × ${base} = ${ans}.`,
      ]);
    } else if (type === 1) {
      const cp = 400 + (n % 10) * 100;
      const profitPct = 10 + (n % 5) * 5;
      const sp = cp + (cp * profitPct) / 100;
      out.push([
        `An article is bought for ₹${cp} and sold at a profit of ${profitPct}%. Find its selling price (SP).`,
        `₹${sp}`, `₹${sp - 20}`, `₹${sp + 30}`, `₹${cp + profitPct}`,
        "a", "maths - profit and loss",
        `SP = CP × (100 + Profit%) / 100.`,
        `SP = ${cp} × ${100 + profitPct}/100 = ₹${sp}.`,
      ]);
    } else if (type === 2) {
      const p = 1000 + (n % 6) * 500;
      const r = 5 + (n % 4) * 2;
      const t = 2 + (n % 3);
      const si = (p * r * t) / 100;
      out.push([
        `Find the Simple Interest on ₹${p} at ${r}% per annum for ${t} years.`,
        `₹${si}`, `₹${si + 50}`, `₹${si - 40}`, `₹${si + 100}`,
        "a", "maths - simple interest",
        `SI = (P × R × T) / 100.`,
        `SI = (${p} × ${r} × ${t}) / 100 = ₹${si}.`,
      ]);
    } else if (type === 3) {
      const a = 2 + (n % 5);
      const b = a + 1 + (n % 3);
      const total = (a + b) * (20 + (n % 5) * 10);
      const shareA = (total * a) / (a + b);
      out.push([
        `₹${total} is divided between A and B in the ratio ${a} : ${b}. What is A's share?`,
        `₹${shareA}`, `₹${shareA + 20}`, `₹${shareA - 15}`, `₹${total - shareA}`,
        "a", "maths - ratio and proportion",
        `A's share = Total × [a / (a + b)].`,
        `A's share = ${total} × ${a}/${a + b} = ₹${shareA}.`,
      ]);
    } else {
      const mp = 1000 + (n % 5) * 200;
      const d = 10 + (n % 3) * 5;
      const sp = mp - (mp * d) / 100;
      out.push([
        `The marked price of a book is ₹${mp}. If a discount of ${d}% is given, find the selling price.`,
        `₹${sp}`, `₹${sp + 25}`, `₹${sp - 30}`, `₹${mp - d}`,
        "a", "maths - discount",
        `SP = MP × (100 - Discount%) / 100.`,
        `SP = ${mp} × ${100 - d}/100 = ₹${sp}.`,
      ]);
    }
  }
  return out;
}

function genTimeWorkSpeed(count = 25, offset = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = i + offset;
    const type = i % 4;
    if (type === 0) {
      const pairs = [[10, 15, 6], [12, 24, 8], [15, 30, 10], [20, 30, 12], [12, 36, 9], [18, 36, 12], [24, 40, 15]];
      const [a, b, ans] = pairs[n % pairs.length];
      out.push([
        `A can complete a piece of work in ${a} days and B can complete the same work in ${b} days. In how many days will they finish it together?`,
        `${ans} days`, `${ans + 2} days`, `${ans - 1} days`, `${a + b} days`,
        "a", "maths - time and work",
        `Combined days = (A × B) / (A + B).`,
        `Combined days = (${a} × ${b}) / (${a} + ${b}) = ${ans} days.`,
      ]);
    } else if (type === 1) {
      const speed = 36 + (n % 5) * 18; // multiple of 18 -> clean m/s
      const ms = (speed * 5) / 18;
      out.push([
        `A train is moving at a speed of ${speed} km/h. What is its speed in m/s?`,
        `${ms} m/s`, `${ms + 5} m/s`, `${ms - 3} m/s`, `${speed / 2} m/s`,
        "a", "maths - speed time distance",
        `Multiply km/h by 5/18 to convert to m/s.`,
        `${speed} × (5/18) = ${ms} m/s.`,
      ]);
    } else if (type === 2) {
      const speed = 40 + (n % 6) * 10;
      const time = 2 + (n % 4);
      const dist = speed * time;
      out.push([
        `A car travels at a uniform speed of ${speed} km/h for ${time} hours. Find the total distance covered.`,
        `${dist} km`, `${dist + 20} km`, `${dist - 15} km`, `${dist + 40} km`,
        "a", "maths - speed time distance",
        `Distance = Speed × Time.`,
        `Distance = ${speed} × ${time} = ${dist} km.`,
      ]);
    } else {
      const len = 150 + (n % 5) * 50;
      const ms = 15 + (n % 4) * 5;
      const t = len / ms;
      out.push([
        `A train ${len} m long is running at ${ms} m/s. How many seconds will it take to pass a standing pole?`,
        `${t.toFixed(0)} s`, `${(t + 4).toFixed(0)} s`, `${Math.max(1, t - 3).toFixed(0)} s`, `${(t + 8).toFixed(0)} s`,
        "a", "maths - trains",
        `Time = Length of train / Speed.`,
        `Time = ${len} / ${ms} = ${t.toFixed(0)} seconds.`,
      ]);
    }
  }
  return out;
}

function genAlgebraTrigGeom(count = 25, offset = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = i + offset;
    const type = i % 5;
    if (type === 0) {
      const k = 3 + (n % 8);
      const ans = k * k - 2;
      out.push([
        `If x + (1/x) = ${k}, find the value of x² + (1/x²).`,
        `${ans}`, `${k * k}`, `${k * k + 2}`, `${ans - 2}`,
        "a", "maths - algebra",
        `Square both sides: (x + 1/x)² = x² + 1/x² + 2.`,
        `x² + 1/x² = ${k}² - 2 = ${ans}.`,
      ]);
    } else if (type === 1) {
      const r = 7 * (1 + (n % 4));
      const area = (22 * r * r) / 7;
      out.push([
        `Find the area of a circle of radius ${r} cm (take π = 22/7).`,
        `${area} cm²`, `${area + 44} cm²`, `${area - 22} cm²`, `${(44 * r) / 7} cm²`,
        "a", "maths - mensuration",
        `Area of circle = πr².`,
        `Area = (22/7) × ${r} × ${r} = ${area} cm².`,
      ]);
    } else if (type === 2) {
      const b = 6 + (n % 5) * 2;
      const h = 5 + (n % 6) * 2;
      const area = (b * h) / 2;
      out.push([
        `Find the area of a triangle with base ${b} cm and height ${h} cm.`,
        `${area} cm²`, `${b * h} cm²`, `${area + 6} cm²`, `${area - 4} cm²`,
        "a", "maths - geometry",
        `Area = (1/2) × base × height.`,
        `Area = 0.5 × ${b} × ${h} = ${area} cm².`,
      ]);
    } else if (type === 3) {
      const trigBank = [
        ["What is the value of sin²30° + cos²30°?", "1", "0", "1/2", "√3/2", "Identity sin²θ + cos²θ = 1."],
        ["What is the value of tan 45° + cot 45°?", "2", "1", "0", "√2", "tan 45° = 1 and cot 45° = 1."],
        ["If sin θ = 3/5 (θ acute), find cos θ.", "4/5", "3/4", "5/4", "1/5", "Use 3-4-5 right triangle."],
        ["What is the value of sec²60° - tan²60°?", "1", "0", "3", "4", "Identity sec²θ - tan²θ = 1."],
        ["What is the value of 2 sin 30° cos 30°?", "√3/2", "1/2", "1", "√3", "2 sin θ cos θ = sin 2θ = sin 60°."],
      ];
      const tq = trigBank[n % trigBank.length];
      out.push([tq[0], tq[1], tq[2], tq[3], tq[4], "a", "maths - trigonometry", tq[5], `${tq[5]} Hence answer is ${tq[1]}.`]);
    } else {
      const a = 10 + (n % 10) * 2;
      const b = 14 + (n % 8) * 2;
      const avg = (a + b) / 2;
      out.push([
        `Find the average of ${a}, ${avg}, and ${b}.`,
        `${avg}`, `${avg + 2}`, `${avg - 2}`, `${avg + 4}`,
        "a", "maths - average",
        `Average = Sum of observations / Number of observations.`,
        `Sum = ${a + avg + b}; Average = ${a + avg + b} / 3 = ${avg}.`,
      ]);
    }
  }
  return out;
}

function genReasoning(count = 25, offset = 0) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const n = i + offset;
    const type = i % 3;
    if (type === 0) {
      const start = 2 + (n % 7);
      const diff = 3 + (n % 5);
      const seq = [start, start + diff, start + 2 * diff, start + 3 * diff];
      const next = start + 4 * diff;
      out.push([
        `Find the next number in the series: ${seq.join(", ")}, ?`,
        `${next}`, `${next + 2}`, `${next - 1}`, `${next + diff}`,
        "a", "reasoning - number series",
        `Check the constant difference between consecutive terms.`,
        `Each term increases by +${diff}. Next term = ${seq[3]} + ${diff} = ${next}.`,
      ]);
    } else if (type === 1) {
      const base = 3 + (n % 6);
      const sq = base * base;
      const b2 = base + 2;
      const sq2 = b2 * b2;
      out.push([
        `Analogy: ${base} : ${sq} :: ${b2} : ?`,
        `${sq2}`, `${sq2 + 4}`, `${sq2 - 2}`, `${b2 * 2}`,
        "a", "reasoning - analogy",
        `Look at the square of the first number.`,
        `${base}² = ${sq}, similarly ${b2}² = ${sq2}.`,
      ]);
    } else {
      const a = 5 + (n % 9);
      const b = 4 + (n % 7);
      const ans = a * b + a;
      out.push([
        `If '+' means '×' and '-' means '+', what is the value of ${a} + ${b} - ${a}?`,
        `${ans}`, `${ans + 5}`, `${ans - 3}`, `${a + b}`,
        "a", "reasoning - mathematical operations",
        `Substitute the symbols carefully before applying BODMAS.`,
        `Expression becomes ${a} × ${b} + ${a} = ${a * b} + ${a} = ${ans}.`,
      ]);
    }
  }
  return out;
}

function takeExact(bank, count) {
  const res = [];
  for (let i = 0; i < count; i++) res.push(bank[i % bank.length]);
  return res;
}

async function upsertMockTest({ title, description, duration, marksPerQ, negMarking, negMarks, tuples }) {
  const { data: existing } = await supabase
    .from("cbt_tests")
    .select("id")
    .eq("title", title)
    .maybeSingle();

  let testId = existing?.id;
  if (!testId) {
    const { data: created, error } = await supabase
      .from("cbt_tests")
      .insert({
        title,
        description,
        access_mode: "free",
        duration_minutes: duration,
        marks_per_question: marksPerQ,
        negative_marking: negMarking,
        negative_marks: negMarks,
        question_limit: tuples.length,
        is_published: true,
        results_published: true,
      })
      .select("id")
      .single();
    if (error) throw error;
    testId = created.id;
  } else {
    await supabase.from("cbt_questions").delete().eq("test_id", testId);
    await supabase
      .from("cbt_tests")
      .update({ question_limit: tuples.length, duration_minutes: duration, is_published: true })
      .eq("id", testId);
  }

  const rows = tuples.map((t, idx) => makeRow(t, testId, idx, marksPerQ));
  const { error: insErr } = await supabase.from("cbt_questions").insert(rows);
  if (insErr) throw insErr;
  console.log(`Upserted ${title}: ${rows.length} Qs`);
}

async function main() {
  // Remove broken 0-question SSC test if present
  await supabase.from("cbt_tests").delete().eq("title", "SSC Mock 2 Most Expected");

  // 1. SSC Mocks (Exact Official Question Counts)
  await upsertMockTest({
    title: "SSC CGL Tier-1 Full Mock - 01 (100 Qs Official Pattern)",
    description: "Complete SSC CGL Tier-1 CBT Mock: Reasoning (25), General Awareness (25), Quantitative Aptitude (25), English (25).",
    duration: 60,
    marksPerQ: 2,
    negMarking: true,
    negMarks: 0.5,
    tuples: [
      ...genReasoning(25, 1),
      ...takeExact(GK_CONSTITUTION_SCIENCE, 25),
      ...genPercentageProfitLoss(15, 2),
      ...genAlgebraTrigGeom(10, 3),
      ...takeExact(ENGLISH_COMPREHENSION_BANK, 25),
    ],
  });

  await upsertMockTest({
    title: "SSC CHSL Tier-1 Full Mock - 01 (100 Qs Official Pattern)",
    description: "Official 100-Question SSC CHSL Mock covering Reasoning (25), GK/GS (25), Maths (25) & English (25).",
    duration: 60,
    marksPerQ: 2,
    negMarking: true,
    negMarks: 0.5,
    tuples: [
      ...genReasoning(25, 14),
      ...takeExact(INDIAN_GEO_RIVERS, 25),
      ...genTimeWorkSpeed(15, 4),
      ...genPercentageProfitLoss(10, 12),
      ...takeExact(ENGLISH_COMPREHENSION_BANK, 25),
    ],
  });

  await upsertMockTest({
    title: "SSC GD Constable Full Mock - 01 (80 Qs Official Pattern)",
    description: "Official 80-Question SSC GD Mock: Reasoning (20), GK/GS (20), Elementary Maths (20), Hindi (20).",
    duration: 60,
    marksPerQ: 2,
    negMarking: true,
    negMarks: 0.25,
    tuples: [
      ...genReasoning(20, 27),
      ...takeExact(GK_CONSTITUTION_SCIENCE, 20),
      ...genPercentageProfitLoss(20, 19),
      ...takeExact(HINDI_GRAMMAR_BANK, 20),
    ],
  });

  // 2. UPTET & Super TET (Exact Official 150 Qs each)
  await upsertMockTest({
    title: "UPTET Paper-1 (Primary) Full Mock - 01 (150 Qs Official Pattern)",
    description: "Complete 150-Question UPTET Paper-1 Mock: CDP (30), Hindi (30), English (30), Maths (30), EVS (30). No negative marking.",
    duration: 150,
    marksPerQ: 1,
    negMarking: false,
    negMarks: 0,
    tuples: [
      ...takeExact(CDP_TEACHING_BANK, 30),
      ...takeExact(HINDI_GRAMMAR_BANK, 30),
      ...takeExact(ENGLISH_COMPREHENSION_BANK, 30),
      ...genPercentageProfitLoss(15, 5),
      ...genTimeWorkSpeed(15, 7),
      ...takeExact(INDIAN_GEO_PARKS_AGRI, 30),
    ],
  });

  await upsertMockTest({
    title: "Super TET Assistant Teacher Full Mock - 01 (150 Qs Official Pattern)",
    description: "Complete 150-Question UP Super TET Mock: Language (40), Science & GK (40), Maths (20), Teaching/CDP (20), EVS/SST (20), Reasoning (10).",
    duration: 150,
    marksPerQ: 1,
    negMarking: false,
    negMarks: 0,
    tuples: [
      ...takeExact(HINDI_GRAMMAR_BANK, 25),
      ...takeExact(ENGLISH_COMPREHENSION_BANK, 15),
      ...takeExact(GK_CONSTITUTION_SCIENCE, 40),
      ...genAlgebraTrigGeom(20, 9),
      ...takeExact(CDP_TEACHING_BANK, 20),
      ...takeExact(INDIAN_GEO_CLIMATE_PASSES, 20),
      ...genReasoning(10, 33),
    ],
  });

  // 3. UP Police Constable (150 Qs) & UP Police SI (160 Qs)
  await upsertMockTest({
    title: "UP Police Constable Full Mock - 02 (150 Qs Official Pattern)",
    description: "Official 150-Question UP Police Constable Mock: GK (38), Hindi (37), Numerical Ability (38), Mental Aptitude & Reasoning (37).",
    duration: 120,
    marksPerQ: 2,
    negMarking: true,
    negMarks: 0.5,
    tuples: [
      ...takeExact(GK_CONSTITUTION_SCIENCE, 25),
      ...takeExact(INDIAN_GEO_RIVERS, 13),
      ...takeExact(HINDI_GRAMMAR_BANK, 37),
      ...genPercentageProfitLoss(20, 8),
      ...genTimeWorkSpeed(18, 11),
      ...genReasoning(37, 40),
    ],
  });

  await upsertMockTest({
    title: "UP Police SI (Sub-Inspector) Full Mock - 01 (160 Qs Official Pattern)",
    description: "Official 160-Question UP Police SI Mock: Hindi (40), Constitution/GK (40), Numerical Ability (40), Reasoning/IQ (40).",
    duration: 120,
    marksPerQ: 2.5,
    negMarking: false,
    negMarks: 0,
    tuples: [
      ...takeExact(HINDI_GRAMMAR_BANK, 40),
      ...takeExact(GK_CONSTITUTION_SCIENCE, 40),
      ...genPercentageProfitLoss(20, 21),
      ...genTimeWorkSpeed(20, 15),
      ...genReasoning(40, 50),
    ],
  });

  // 4. Indian Geography Topic-Wise Practice Sets (25 Qs each)
  await upsertMockTest({
    title: "Indian Geography Practice: Himalayan & Peninsular Rivers (25 Qs)",
    description: "Topic-wise Indian Geography practice set on river systems, tributaries, dams, and confluences with Hints & Solutions.",
    duration: 20,
    marksPerQ: 2,
    negMarking: false,
    negMarks: 0,
    tuples: INDIAN_GEO_RIVERS,
  });

  await upsertMockTest({
    title: "Indian Geography Practice: Climate, Monsoon, Soils & Passes (25 Qs)",
    description: "Topic-wise Indian Geography practice set on mountain passes, monsoon winds, soils, and physiography.",
    duration: 20,
    marksPerQ: 2,
    negMarking: false,
    negMarks: 0,
    tuples: INDIAN_GEO_CLIMATE_PASSES,
  });

  await upsertMockTest({
    title: "Indian Geography Practice: National Parks, Minerals & Crops (25 Qs)",
    description: "Topic-wise Indian Geography practice set on national parks, biosphere reserves, mines, and agriculture.",
    duration: 20,
    marksPerQ: 2,
    negMarking: false,
    negMarks: 0,
    tuples: INDIAN_GEO_PARKS_AGRI,
  });

  // 5. Maths Topic-Wise Practice Sets (25 Qs each)
  await upsertMockTest({
    title: "Maths Practice: Percentage, Profit & Loss, Ratio & SI (25 Qs)",
    description: "Topic-wise Quantitative Aptitude practice set with step-by-step formulas, hints, and solutions.",
    duration: 25,
    marksPerQ: 2,
    negMarking: false,
    negMarks: 0,
    tuples: genPercentageProfitLoss(25, 1),
  });

  await upsertMockTest({
    title: "Maths Practice: Time & Work, Trains, Speed & Distance (25 Qs)",
    description: "Topic-wise Maths practice set on Time & Work, Speed, Time, Distance, and Train problems.",
    duration: 25,
    marksPerQ: 2,
    negMarking: false,
    negMarks: 0,
    tuples: genTimeWorkSpeed(25, 1),
  });

  await upsertMockTest({
    title: "Maths Practice: Algebra, Trigonometry & Geometry (25 Qs)",
    description: "Topic-wise Maths practice set covering Algebra identities, Trigonometry, Mensuration, and Geometry.",
    duration: 25,
    marksPerQ: 2,
    negMarking: false,
    negMarks: 0,
    tuples: genAlgebraTrigGeom(25, 1),
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
