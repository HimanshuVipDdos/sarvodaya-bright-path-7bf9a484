// Zero-API-key client-side PDF -> MCQ parser using pdfjs-dist (already installed).
// Extracts text from digital PDFs and parses numbered questions, A-D options, and answers.

export interface ParsedPdfQuestion {
  question_text: string;
  option_a: string;
  option_b: string;
  option_c: string;
  option_d: string;
  correct_option: "a" | "b" | "c" | "d";
}

export function parseMcqsFromText(rawText: string): ParsedPdfQuestion[] {
  const normalized = rawText
    .replace(/\r/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();

  // Split on question starts: "1.", "Q1.", "Q.1", "Q 1."
  const blocks = normalized
    .split(/(?=(?:^|\n)\s*(?:Q\.?\s*)?\d{1,3}[\.\)]\s+)/i)
    .map((b) => b.trim())
    .filter((b) => b.length > 10);

  const results: ParsedPdfQuestion[] = [];

  for (const block of blocks) {
    const cleanBlock = block.replace(/^(?:Q\.?\s*)?\d{1,3}[\.\)]\s+/i, "").trim();

    // Match options (a) ... (b) ... (c) ... (d) ... OR A. ... B. ... C. ... D. ...
    const optMatch = cleanBlock.match(
      /^([\s\S]*?)(?:\n|\s+)(?:\(a\)|a[\.\)])\s*([\s\S]*?)(?:\n|\s+)(?:\(b\)|b[\.\)])\s*([\s\S]*?)(?:\n|\s+)(?:\(c\)|c[\.\)])\s*([\s\S]*?)(?:\n|\s+)(?:\(d\)|d[\.\)])\s*([\s\S]*)$/i,
    );
    if (!optMatch) continue;

    const qText = optMatch[1].trim();
    const optA = optMatch[2].trim();
    const optB = optMatch[3].trim();
    const optC = optMatch[4].trim();
    let optD = optMatch[5].trim();

    let correct: "a" | "b" | "c" | "d" = "a";
    const ansMatch = optD.match(/(?:ans(?:wer)?|correct)\s*[:\-]?\s*\(?([a-d])\)?/i);
    if (ansMatch) {
      correct = ansMatch[1].toLowerCase() as "a" | "b" | "c" | "d";
      optD = optD.slice(0, ansMatch.index).trim();
    }

    if (!qText || !optA || !optB) continue;

    results.push({
      question_text: qText,
      option_a: optA,
      option_b: optB,
      option_c: optC || "—",
      option_d: optD || "—",
      correct_option: correct,
    });
  }

  return results;
}

export async function extractMcqsFromPdfFile(file: File): Promise<{
  questions: ParsedPdfQuestion[];
  pageCount: number;
  rawText: string;
}> {
  const pdfjs = await import("pdfjs-dist");
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const pageTexts: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const line = (content.items as any[])
      .map((item) => (typeof item.str === "string" ? item.str : ""))
      .join(" ");
    pageTexts.push(line);
  }

  const rawText = pageTexts.join("\n\n");
  const questions = parseMcqsFromText(rawText);
  return { questions, pageCount: pdf.numPages, rawText };
}
