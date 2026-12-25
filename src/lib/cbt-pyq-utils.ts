/**
 * Sarvodaya CBT - PYQ (Previous Year Questions) & Diagram Utilities
 * Production-tested fault-tolerant parser for JSON question uploads,
 * diagram image normalization, and PYQ metadata extraction.
 */

export interface PyqMeta {
  exam?: string;
  year?: string | number;
  shift?: string;
  tier?: string;
  paper?: string;
  is_pyq?: boolean;
}

export type CbtHintPolicy = "optional" | "always" | "disabled";
export type CbtTestType = "test_series" | "practice";

export const CBT_EXAM_CATEGORIES = [
  "JEE Main",
  "JEE Advanced",
  "NEET",
  "SSC",
  "UP Police",
  "Teaching",
  "Railway",
  "Banking",
  "UPPSC",
  "Other",
] as const;

export type CbtExamCategory = (typeof CBT_EXAM_CATEGORIES)[number];

export interface CbtTestMeta {
  hintPolicy: CbtHintPolicy;
  testType: CbtTestType;
  examCategory: string | null;
  showSyllabus: boolean;
  syllabus: string;
  scheduledAt: string | null;
  cleanDescription: string;
}

export function inferExamCategory(title?: string | null, description?: string | null): string {
  const s = `${title || ""} ${description || ""}`.toLowerCase();
  if (/jee\s*adv/i.test(s)) return "JEE Advanced";
  if (/jee\s*main|unique pyqs/i.test(s)) return "JEE Main";
  if (/\bneet\b/i.test(s)) return "NEET";
  if (/up\s*police|constable|up\s*si|sub-inspector/i.test(s)) return "UP Police";
  if (/uptet|super\s*tet|\btet\b|ctet|teaching/i.test(s)) return "Teaching";
  if (/\bssc\b|cgl|chsl|\bgd\b|mts/i.test(s)) return "SSC";
  if (/\brrb\b|railway|ntpc|group\s*d/i.test(s)) return "Railway";
  if (/bank|ibps|\bsbi\b/i.test(s)) return "Banking";
  if (/uppsc|upsc|pcs|upsssc/i.test(s)) return "UPPSC";
  return "Other";
}

export function parseCbtTestMeta(rawDescription: string | null | undefined, title?: string | null): CbtTestMeta {
  const raw = rawDescription ?? "";
  const match = raw.match(/<!--\s*CBT_META:\s*(\{[\s\S]*?\})\s*-->/i);
  let hintPolicy: CbtHintPolicy = "optional";
  let testType: CbtTestType = "test_series";
  let examCategory: string | null = null;
  let showSyllabus = false;
  let syllabus = "";
  let scheduledAt: string | null = null;
  if (match) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed?.hintPolicy === "always" || parsed?.hintPolicy === "disabled" || parsed?.hintPolicy === "optional") {
        hintPolicy = parsed.hintPolicy;
      }
      if (parsed?.testType === "practice" || parsed?.testType === "test_series") {
        testType = parsed.testType;
      }
      if (typeof parsed?.examCategory === "string" && parsed.examCategory.trim()) {
        examCategory = parsed.examCategory.trim();
      }
      if (typeof parsed?.showSyllabus === "boolean") {
        showSyllabus = parsed.showSyllabus;
      }
      if (typeof parsed?.syllabus === "string") {
        syllabus = parsed.syllabus;
      }
      if (typeof parsed?.scheduledAt === "string" && parsed.scheduledAt.trim()) {
        scheduledAt = parsed.scheduledAt.trim();
      }
    } catch {
      // ignore malformed tag
    }
  }
  const cleanDescription = raw.replace(/<!--\s*CBT_META:[\s\S]*?-->/gi, "").trim();
  if (!examCategory && title) {
    examCategory = inferExamCategory(title, cleanDescription);
  }
  return { hintPolicy, testType, examCategory, showSyllabus, syllabus, scheduledAt, cleanDescription };
}

export function buildCbtTestDescription(
  cleanDescription: string | null | undefined,
  hintPolicy: CbtHintPolicy = "optional",
  testType: CbtTestType = "test_series",
  extra?: { examCategory?: string | null; showSyllabus?: boolean; syllabus?: string; scheduledAt?: string | null }
): string | null {
  const clean = (cleanDescription ?? "")
    .replace(/<!--\s*CBT_META:[\s\S]*?-->/gi, "")
    .trim();
  const metaPayload: Record<string, unknown> = { hintPolicy, testType };
  if (extra?.examCategory?.trim()) metaPayload.examCategory = extra.examCategory.trim();
  if (extra?.showSyllabus) metaPayload.showSyllabus = true;
  if (extra?.syllabus?.trim()) metaPayload.syllabus = extra.syllabus.trim();
  if (extra?.scheduledAt?.trim()) metaPayload.scheduledAt = extra.scheduledAt.trim();
  const tag = `<!-- CBT_META: ${JSON.stringify(metaPayload)} -->`;
  return clean ? `${clean}\n\n${tag}` : tag;
}

export interface NormalizedQuestionPayload {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: "a" | "b" | "c" | "d";
  topic?: string | null;
  marks?: number;
  hint?: string;
  explanation?: string;
  pyq?: PyqMeta | null;
  has_diagram?: boolean;
}

/**
 * Normalizes Google Drive, Imgur, or Cloud storage URLs into direct image URLs.
 * Converts `drive.google.com/file/d/FILE_ID/view...` to `https://lh3.googleusercontent.com/d/FILE_ID`.
 */
export function normalizeImageUrl(url: string): string {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();

  // Google Drive File View -> Direct Thumbnail CDN URL
  const gDriveMatch =
    trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/i);

  if (gDriveMatch && gDriveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${gDriveMatch[1]}`;
  }

  return trimmed;
}

/**
 * Normalizes all Markdown images within a string to direct image URLs.
 */
export function normalizeMarkdownImages(content: string): string {
  if (!content) return "";
  return content.replace(/!\[(.*?)\]\((.*?)\)/g, (_, alt, url) => {
    return `![${alt}](${normalizeImageUrl(url)})`;
  });
}

/**
 * Extracts PYQ metadata from embedded tags (`<!-- PYQ: {...} -->` or `[PYQ: ...]`)
 * or common exam naming patterns in the question text or topic.
 */
export function extractPyqMetadata(
  rawText: string,
  topic?: string | null
): { pyq: PyqMeta | null; cleanText: string } {
  if (!rawText) return { pyq: null, cleanText: "" };

  let cleanText = rawText;
  let pyq: PyqMeta | null = null;

  // 1. Structured JSON HTML comment: <!-- PYQ: {"exam": "...", "year": 2024, "shift": "..."} -->
  const jsonMatch = cleanText.match(/<!--\s*PYQ:\s*(\{.*?\})\s*-->/i);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      if (parsed && (parsed.exam || parsed.year || parsed.shift)) {
        pyq = {
          exam: parsed.exam,
          year: parsed.year,
          shift: parsed.shift,
          tier: parsed.tier,
          paper: parsed.paper,
          is_pyq: true,
        };
      }
    } catch {
      // Ignore JSON parse errors
    }
    cleanText = cleanText.replace(jsonMatch[0], "").trim();
  }

  // 2. Bracket notation: [PYQ: UP Police Constable 2024 (17 Feb Shift 1)]
  if (!pyq) {
    const bracketMatch = cleanText.match(
      /\[(?:PYQ|PREVIOUS YEAR QUESTION)[\:\s-]+([^\]]+)\]/i
    );
    if (bracketMatch) {
      const tagContent = bracketMatch[1].trim();
      pyq = parsePyqString(tagContent);
      cleanText = cleanText.replace(bracketMatch[0], "").trim();
    }
  }

  // 3. Fallback: Check parenthetical mention at the start or end, e.g. "(UP Police 2024 - Shift 1)"
  if (!pyq) {
    const parenMatch = cleanText.match(
      /\((?:UP Police|UPP|SSC CGL|SSC GD|RRB NTPC|JEE Main|NEET|NDA|CTET|UPTET|BPSC)[^)]*20\d\d[^)]*\)/i
    );
    if (parenMatch) {
      pyq = parsePyqString(parenMatch[0].replace(/[()]/g, "").trim());
    }
  }

  // 4. Topic check: Topic like "Physics (JEE Main 2024)"
  if (!pyq && topic) {
    const topicMatch = topic.match(
      /(?:PYQ\s*[:\-]?\s*)?([A-Za-z0-9\s]+(?:20\d\d)[^,\-]*)/i
    );
    if (topicMatch) {
      pyq = parsePyqString(topicMatch[0]);
    }
  }

  return { pyq, cleanText };
}

/**
 * Parses freeform string into structured PyqMeta
 * e.g. "UP Police Constable 2024 (17 Feb Shift 1)" -> { exam: "UP Police Constable", year: 2024, shift: "17 Feb Shift 1" }
 */
export function parsePyqString(str: string): PyqMeta {
  if (!str) return { is_pyq: true };

  const cleaned = str.trim();
  const yearMatch = cleaned.match(/\b(19\d\d|20\d\d)\b/);
  const year = yearMatch ? yearMatch[1] : undefined;

  let shift: string | undefined;
  const shiftMatch = cleaned.match(
    /(?:Shift|Session|Tier|Slot|Paper)\s*[\-:]?\s*([0-9A-Za-z\s]+?)(?:\)|$|,)/i
  );
  if (shiftMatch) {
    shift = shiftMatch[0].trim();
  }

  // Exam name extraction: remove year and shift portions
  let exam = cleaned;
  if (year) exam = exam.replace(year, "");
  if (shift) exam = exam.replace(shift, "");
  exam = exam
    .replace(/[()[\]\-,:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    exam: exam || "Competitive Exam",
    year,
    shift,
    is_pyq: true,
  };
}

/**
 * Returns a human-friendly formatted PYQ label.
 * e.g. "UP Police Constable 2024 • 17 Feb Shift 1"
 */
export function formatPyqLabel(pyq: PyqMeta | null | undefined): string {
  if (!pyq) return "";
  const parts: string[] = [];
  if (pyq.exam) parts.push(pyq.exam);
  if (pyq.year) parts.push(String(pyq.year));
  if (pyq.shift) parts.push(pyq.shift);
  if (pyq.tier && !pyq.shift?.includes(pyq.tier)) parts.push(pyq.tier);
  return parts.join(" • ");
}

/**
 * Extracts clean question text, PYQ tag, Hint, and Solution from stored question_text.
 */
export function parseQuestionRichContent(
  rawText: string,
  topic?: string | null
): {
  cleanText: string;
  hint: string;
  explanation: string;
  pyq: PyqMeta | null;
} {
  if (!rawText) return { cleanText: "", hint: "", explanation: "", pyq: null };

  let work = rawText;
  let explanation = "";
  let hint = "";

  // 1. Extract Solution block (must come before Hint if placed after, or split cleanly)
  const solSplit = work.split(/<!--\s*SOLUTION\s*-->|\[SOLUTION\]:?|---SOLUTION---/i);
  if (solSplit.length > 1) {
    work = solSplit[0];
    explanation = solSplit.slice(1).join("\n").trim();
  }

  // 2. Extract Hint block (<!-- HINT -->...<!-- /HINT -->, [Hint (...): ...], or [HINT]: ...)
  const hintBlockMatch = work.match(/<!--\s*HINT\s*-->([\s\S]*?)<!--\s*\/HINT\s*-->/i);
  if (hintBlockMatch) {
    hint = hintBlockMatch[1].trim();
    work = work.replace(hintBlockMatch[0], "");
  } else {
    const hintInlineBracket = work.match(/\[Hint\s*\([^)]*\):\s*([\s\S]*?)\](?=\s*(?:\n|$))/i);
    if (hintInlineBracket) {
      hint = hintInlineBracket[1].trim();
      work = work.replace(hintInlineBracket[0], "");
    } else {
      const hintBracket = work.match(/\[HINT\]:([\s\S]*)$/i);
      if (hintBracket) {
        hint = hintBracket[1].trim();
        work = work.replace(hintBracket[0], "");
      }
    }
  }

  // 3. Extract PYQ tag & clean remaining text
  const { pyq, cleanText } = extractPyqMetadata(work, topic);

  return {
    cleanText: cleanText.trim(),
    hint,
    explanation,
    pyq,
  };
}

/**
 * Encodes PYQ metadata, Hint, and Solution cleanly into the final `question_text` column.
 */
export function buildFinalQuestionText(
  baseQuestionText: string,
  explanation?: string,
  pyq?: PyqMeta | null,
  hint?: string
): string {
  let result = baseQuestionText.trim();

  // Append structured PYQ comment if present
  if (pyq && (pyq.exam || pyq.year || pyq.shift)) {
    result += `\n\n<!-- PYQ: ${JSON.stringify({
      exam: pyq.exam || undefined,
      year: pyq.year || undefined,
      shift: pyq.shift || undefined,
      tier: pyq.tier || undefined,
      paper: pyq.paper || undefined,
    })} -->`;
  }

  // Append structured Hint comment if present
  if (hint && hint.trim()) {
    result += `\n\n<!-- HINT -->\n${hint.trim()}\n<!-- /HINT -->`;
  }

  // Append structured Solution comment if present
  if (explanation && explanation.trim()) {
    result += `\n\n<!-- SOLUTION -->\n${explanation.trim()}`;
  }

  return result;
}

/**
 * Normalize Answer Key ("Option A", "(B)", "1", "a", "A" -> "a" | "b" | "c" | "d")
 */
export function normalizeCorrectOption(val: unknown): "a" | "b" | "c" | "d" {
  if (typeof val === "number") {
    // 1-indexed (1 -> a, 2 -> b) or 0-indexed (0 -> a)
    if (val === 1) return "a";
    if (val === 2) return "b";
    if (val === 3) return "c";
    if (val === 4) return "d";
    if (val === 0) return "a";
  }

  const str = String(val || "").trim().toLowerCase();
  const match = str.match(/\b([a-d])\b/) || str.match(/option\s*([a-d])/i);
  if (match) {
    return match[1].toLowerCase() as "a" | "b" | "c" | "d";
  }

  if (str === "1") return "a";
  if (str === "2") return "b";
  if (str === "3") return "c";
  if (str === "4") return "d";

  return "a"; // Safe fallback
}

export function sanitizeJsonText(rawInput: string): string {
  let cleaned = rawInput
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .trim();

  // Strip ```json ... ``` markdown code blocks anywhere in text
  cleaned = cleaned.replace(/```(?:json)?/gi, "").trim();

  // Strip any leading/trailing prose outside the first [ or {
  const firstBracket = cleaned.search(/[\[{]/);
  if (firstBracket > 0) {
    cleaned = cleaned.slice(firstBracket).trim();
  }

  // Fast O(n) string-aware pass FIRST: escape raw newlines/tabs inside JSON string literals
  // (avoids regex backtracking on huge 150-500 question payloads)
  let out = "";
  let inStr = false;
  let esc = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (esc) {
      out += ch;
      esc = false;
      continue;
    }
    if (ch === "\\" && inStr) {
      const next = cleaned[i + 1];
      if (next === "\n" || next === "\r") {
        out += "\\n";
        if (next === "\r" && cleaned[i + 2] === "\n") i += 2;
        else i += 1;
        continue;
      }
      out += ch;
      esc = true;
      continue;
    }
    if (ch === '"') {
      inStr = !inStr;
      out += ch;
      continue;
    }
    if (inStr) {
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        if (cleaned[i + 1] === "\n") i++;
        out += "\\n";
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
    }
    out += ch;
  }
  cleaned = out;

  // Fix invalid single-backslash escapes inside JSON strings (e.g. LaTeX \frac, \sqrt, \theta)
  // Negative lookbehind (?<!\\) ensures already double-escaped \\frac is NEVER touched!
  cleaned = cleaned.replace(/(?<!\\)\\(frac|tfrac|dfrac|sqrt|text|textrm|textbf|mathrm|mathbf|theta|times|to|tau|alpha|beta|gamma|delta|sigma|omega|pi|phi|psi|lambda|mu|rho|div|pm|mp|neq|leq|geq|approx|equiv|propto|infty|circ|degree|angle|triangle|cdot|sum|prod|int|sin|cos|tan|sec|csc|cot|log|ln|lim|left|right|vec|hat|bar|underline|overline|boxed|ce|Rightarrow)/g, "\\\\$1");
  cleaned = cleaned.replace(/(?<!\\)\\([^"\\/bfnrtu\\])/g, "\\\\$1");

  // Remove trailing commas before closing ] or }
  cleaned = cleaned.replace(/,\s*([\]}])/g, "$1");

  return cleaned;
}

/**
 * Extracts all complete JSON objects cleanly even if:
 * - Multiple JSON arrays `[...] [...]` were pasted back-to-back
 * - ChatGPT/Gemini prose appears before/between arrays
 * - The tail end of the JSON was truncated mid-question due to AI token limits
 */
export function robustExtractJsonItems(rawInput: string): {
  items: any[];
  envelopeMeta: { pyq: PyqMeta | null; topic?: string };
  wasTruncated: boolean;
} {
  const sanitized = sanitizeJsonText(rawInput);

  // Fast path: valid single JSON value
  try {
    const parsed = JSON.parse(sanitized);
    if (Array.isArray(parsed)) {
      return { items: parsed, envelopeMeta: { pyq: null }, wasTruncated: false };
    }
    if (parsed && typeof parsed === "object") {
      const envPyq =
        parsed.exam || parsed.year || parsed.shift || parsed.is_pyq
          ? {
              exam: parsed.exam || parsed.exam_name || undefined,
              year: parsed.year || undefined,
              shift: parsed.shift || parsed.session || undefined,
              tier: parsed.tier || undefined,
              paper: parsed.paper || undefined,
              is_pyq: true,
            }
          : null;
      const envTopic = parsed.topic || parsed.subject;
      const arr = parsed.questions || parsed.items || parsed.data || [parsed];
      return {
        items: Array.isArray(arr) ? arr : [parsed],
        envelopeMeta: { pyq: envPyq, topic: envTopic },
        wasTruncated: false,
      };
    }
  } catch {
    // Fall through to multi-batch / truncated object recovery
  }

  // String-aware scanner for complete `{ ... }` objects (skipping any outer envelope if it wraps `questions`)
  const items: any[] = [];
  let inString = false;
  let escaped = false;
  let depth = 0;
  let startIdx = -1;
  let leftoverStart = -1;

  for (let i = 0; i < sanitized.length; i++) {
    const ch = sanitized[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\" && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") {
      if (depth === 0) {
        startIdx = i;
        leftoverStart = i;
      }
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0 && startIdx !== -1) {
        const block = sanitized.slice(startIdx, i + 1);
        leftoverStart = -1;
        try {
          let obj: any;
          try {
            obj = JSON.parse(block);
          } catch {
            obj = JSON.parse(block.replace(/\r?\n/g, "\\n"));
          }
          if (obj && typeof obj === "object") {
            if (Array.isArray(obj.questions)) items.push(...obj.questions);
            else if (Array.isArray(obj.data)) items.push(...obj.data);
            else if (Array.isArray(obj.items)) items.push(...obj.items);
            else items.push(obj);
          }
        } catch {
          // Ignore malformed individual object
        }
        startIdx = -1;
      } else if (depth < 0) {
        depth = 0;
      }
    }
  }

  // Detect if trailing JSON was cut off mid-object
  const wasTruncated = depth > 0 || inString || leftoverStart !== -1;

  return {
    items,
    envelopeMeta: { pyq: null },
    wasTruncated,
  };
}

/**
 * Fault-Tolerant JSON Parser for Teacher Question Uploads.
 * Supports unlimited questions, multi-batch pasted arrays, and recovers valid items
 * even if AI output was truncated at the end.
 */
function restoreCorruptedLatexEscapes(text: string): string {
  return text
    .replace(/\u000c/g, "\\f") // \frac, \forall
    .replace(/\u0008/g, "\\b") // \beta, \bar, \binom
    .replace(/\t(?=(?:ext|heta|imes|an|au|o|riangle|herefore))/g, "\\t"); // \text, \theta, \times, etc.
}

export function parseTeacherJsonQuestions(rawInput: string): {
  success: boolean;
  questions: NormalizedQuestionPayload[];
  errors: string[];
  warnings: string[];
  summary: {
    total: number;
    pyqCount: number;
    diagramCount: number;
  };
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!rawInput || !rawInput.trim()) {
    return {
      success: false,
      questions: [],
      errors: ["Empty input provided. Please paste JSON content."],
      warnings: [],
      summary: { total: 0, pyqCount: 0, diagramCount: 0 },
    };
  }

  const { items: rawList, envelopeMeta, wasTruncated } = robustExtractJsonItems(rawInput);
  const batchDefaultPyq = envelopeMeta.pyq;
  const batchDefaultTopic = envelopeMeta.topic;

  if (!Array.isArray(rawList) || rawList.length === 0) {
    return {
      success: false,
      questions: [],
      errors: ["No complete question objects found. Make sure each item has question_text and options A–D."],
      warnings: [],
      summary: { total: 0, pyqCount: 0, diagramCount: 0 },
    };
  }

  if (wasTruncated) {
    warnings.push(
      `Your JSON was cut off at the end (ChatGPT/AI output limit). Salvaged ${rawList.length} complete questions cleanly — you can import these now and paste the remaining batch next!`,
    );
  }

  // 3. Normalize Each Question
  const questions: NormalizedQuestionPayload[] = [];
  let pyqCount = 0;
  let diagramCount = 0;

  rawList.forEach((item, idx) => {
    const qNum = idx + 1;
    if (!item || typeof item !== "object") {
      errors.push(`Question #${qNum} is not a valid object.`);
      return;
    }

    // Question Text
    let qText =
      item.question_text ||
      item.question ||
      item.q ||
      item.statement ||
      item.title ||
      "";

    if (!qText || typeof qText !== "string") {
      errors.push(`Question #${qNum}: Missing question text or statement.`);
      return;
    }

    // Direct Image URL or Diagram URL field
    const directImageUrl = normalizeImageUrl(
      item.image_url || item.diagram_url || item.image || item.figure_url || ""
    );
    if (directImageUrl && !qText.includes(directImageUrl)) {
      qText = `${qText}\n\n![Diagram](${directImageUrl})`;
    }

    // Normalize any Markdown Google Drive links inside question text
    qText = restoreCorruptedLatexEscapes(normalizeMarkdownImages(qText));

    // Options Normalization
    let optA = "";
    let optB = "";
    let optC = "";
    let optD = "";

    if (item.options) {
      if (Array.isArray(item.options)) {
        optA = String(item.options[0] ?? "");
        optB = String(item.options[1] ?? "");
        optC = String(item.options[2] ?? "");
        optD = String(item.options[3] ?? "");
      } else if (typeof item.options === "object") {
        optA = String(
          item.options.A ?? item.options.a ?? item.options["1"] ?? ""
        );
        optB = String(
          item.options.B ?? item.options.b ?? item.options["2"] ?? ""
        );
        optC = String(
          item.options.C ?? item.options.c ?? item.options["3"] ?? ""
        );
        optD = String(
          item.options.D ?? item.options.d ?? item.options["4"] ?? ""
        );
      }
    } else {
      optA = restoreCorruptedLatexEscapes(String(item.option_a ?? item.opt_a ?? item.a ?? item.A ?? ""));
      optB = restoreCorruptedLatexEscapes(String(item.option_b ?? item.opt_b ?? item.b ?? item.B ?? ""));
      optC = restoreCorruptedLatexEscapes(String(item.option_c ?? item.opt_c ?? item.c ?? item.C ?? ""));
      optD = restoreCorruptedLatexEscapes(String(item.option_d ?? item.opt_d ?? item.d ?? item.D ?? ""));
    }
    optA = restoreCorruptedLatexEscapes(optA);
    optB = restoreCorruptedLatexEscapes(optB);
    optC = restoreCorruptedLatexEscapes(optC);
    optD = restoreCorruptedLatexEscapes(optD);

    // Auto-normalize any markdown image links in options
    optA = normalizeMarkdownImages(optA.trim());
    optB = normalizeMarkdownImages(optB.trim());
    optC = normalizeMarkdownImages(optC.trim());
    optD = normalizeMarkdownImages(optD.trim());

    if (!optA || !optB || !optC || !optD) {
      errors.push(
        `Question #${qNum}: All 4 options (A, B, C, D) are required.`
      );
      return;
    }

    // Correct Option
    const rawAnswer =
      item.correct_option ??
      item.correct_answer ??
      item.answer ??
      item.ans ??
      item.key ??
      "a";
    const correctOpt = normalizeCorrectOption(rawAnswer);

    // Hint (optional pre-submit clue)
    const hint = normalizeMarkdownImages(
      String(item.hint ?? item.clue ?? "").trim()
    );

    // Solution / Explanation (post-submit explanation)
    const explanation = normalizeMarkdownImages(
      String(
        item.explanation ??
          item.solution ??
          item.sol ??
          item.rationale ??
          ""
      ).trim()
    );

    // Topic / Subject
    const topic = (
      item.topic ??
      item.subject ??
      item.chapter ??
      batchDefaultTopic ??
      ""
    ).trim() || null;

    // Marks
    const marks = Number(item.marks) > 0 ? Number(item.marks) : 1;

    // PYQ Metadata Extraction
    let itemPyq: PyqMeta | null = null;
    if (item.pyq && typeof item.pyq === "object") {
      itemPyq = {
        exam: item.pyq.exam || batchDefaultPyq?.exam,
        year: item.pyq.year || batchDefaultPyq?.year,
        shift: item.pyq.shift || batchDefaultPyq?.shift,
        tier: item.pyq.tier || batchDefaultPyq?.tier,
        is_pyq: true,
      };
    } else if (
      item.is_pyq ||
      item.pyq_exam ||
      item.pyq_year ||
      item.pyq_shift
    ) {
      itemPyq = {
        exam: item.pyq_exam || batchDefaultPyq?.exam,
        year: item.pyq_year || batchDefaultPyq?.year,
        shift: item.pyq_shift || batchDefaultPyq?.shift,
        is_pyq: true,
      };
    } else if (batchDefaultPyq) {
      itemPyq = { ...batchDefaultPyq };
    } else {
      // Check if question text itself has [PYQ: ...] or (UP Police 2024...)
      const extracted = extractPyqMetadata(qText, topic);
      if (extracted.pyq) {
        itemPyq = extracted.pyq;
      }
    }

    const hasDiagram =
      qText.includes("![") ||
      optA.includes("![") ||
      optB.includes("![") ||
      optC.includes("![") ||
      optD.includes("![") ||
      hint.includes("![") ||
      explanation.includes("![");

    if (hasDiagram) diagramCount++;
    if (itemPyq?.is_pyq) pyqCount++;

    questions.push({
      question_text: qText,
      option_a: optA,
      option_b: optB,
      option_c: optC,
      option_d: optD,
      correct_option: correctOpt,
      topic,
      marks,
      hint,
      explanation,
      pyq: itemPyq,
      has_diagram: hasDiagram,
    });
  });

  // If some valid questions were extracted, demote single-item skip notes to warnings so user isn't blocked
  if (questions.length > 0 && errors.length > 0) {
    warnings.push(...errors);
    errors.length = 0;
  }

  return {
    success: questions.length > 0 && errors.length === 0,
    questions,
    errors,
    warnings,
    summary: {
      total: questions.length,
      pyqCount,
      diagramCount,
    },
  };
}

const HI_MARKER = "\n[HI] ";

export function packBilingualText(en: string, hi?: string | null): string {
  const cleanEn = String(en ?? "").trim();
  const cleanHi = String(hi ?? "").trim();
  if (!cleanHi || cleanHi === cleanEn) return cleanEn;
  return `${cleanEn}${HI_MARKER}${cleanHi}`;
}

export function parseBilingualText(raw: string | null | undefined, lang: "en" | "hi"): string {
  const text = String(raw ?? "");
  const idx = text.indexOf(HI_MARKER);
  if (idx === -1) return text;
  const enPart = text.slice(0, idx).trim();
  const hiPart = text.slice(idx + HI_MARKER.length).trim();
  if (lang === "hi") return hiPart || enPart;
  return enPart || hiPart;
}
