import React from "react";
import katex from "katex";
import "katex/contrib/mhchem";
import "katex/dist/katex.min.css";
import { cn } from "@/lib/utils";
import { isSafeHttpUrl } from "@/lib/url-safety";

const LATEX_SYMBOLS: Record<string, string> = {
  times: "×",
  cdot: "·",
  div: "÷",
  pm: "±",
  mp: "∓",
  neq: "≠",
  ne: "≠",
  leq: "≤",
  le: "≤",
  geq: "≥",
  ge: "≥",
  approx: "≈",
  equiv: "≡",
  sim: "∼",
  propto: "∝",
  infty: "∞",
  rightarrow: "→",
  longrightarrow: "⟶",
  xrightarrow: "→",
  to: "→",
  leftarrow: "←",
  longleftarrow: "⟵",
  xleftarrow: "←",
  leftrightarrow: "↔",
  rightleftharpoons: "⇌",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  Leftrightarrow: "⇔",
  angle: "∠",
  triangle: "△",
  perp: "⊥",
  parallel: "∥",
  degree: "°",
  circ: "°",
  pi: "π",
  theta: "θ",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  lambda: "λ",
  mu: "μ",
  omega: "ω",
  rho: "ρ",
  sigma: "σ",
  phi: "φ",
  psi: "ψ",
  Delta: "Δ",
  Sigma: "Σ",
  Omega: "Ω",
  Theta: "Θ",
  sum: "∑",
  prod: "∏",
  int: "∫",
  in: "∈",
  notin: "∉",
  subset: "⊂",
  subseteq: "⊆",
  cup: "∪",
  cap: "∩",
  emptyset: "∅",
  forall: "∀",
  exists: "∃",
  because: "∵",
  therefore: "∴",
  ldots: "…",
  cdots: "⋯",
  dots: "…",
  percent: "%",
  "%": "%",
  "&": "&",
  _: "_",
  ",": " ",
  ";": " ",
  ":": " ",
  " ": " ",
  quad: "  ",
  qquad: "    ",
};

const TEXT_WRAPPERS = new Set(["text", "mathrm", "textbf", "mathbf", "textit", "mathit", "operatorname", "mbox"]);

function readBracedArg(input: string, start: number): { content: string; nextIndex: number } {
  let idx = start;
  while (idx < input.length && input[idx] === " ") idx++;
  if (idx >= input.length) return { content: "", nextIndex: idx };

  if (input[idx] !== "{") {
    return { content: input[idx], nextIndex: idx + 1 };
  }

  let depth = 0;
  let i = idx;
  for (; i < input.length; i++) {
    if (input[i] === "{" && input[i - 1] !== "\\") depth++;
    else if (input[i] === "}" && input[i - 1] !== "\\") {
      depth--;
      if (depth === 0) {
        return { content: input.slice(idx + 1, i), nextIndex: i + 1 };
      }
    }
  }
  return { content: input.slice(idx + 1), nextIndex: input.length };
}

function renderMathNodes(expr: string, keyPrefix = "m"): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let i = 0;
  let buf = "";

  const flushBuf = () => {
    if (!buf) return;
    nodes.push(<React.Fragment key={`${keyPrefix}-t-${i}`}>{buf}</React.Fragment>);
    buf = "";
  };

  while (i < expr.length) {
    const ch = expr[i];

    // Escaped / LaTeX commands
    if (ch === "\\") {
      // Single-char escapes like \% \, \; \ 
      const nextCh = expr[i + 1];
      if (nextCh && !/[a-zA-Z]/.test(nextCh)) {
        flushBuf();
        const mapped = LATEX_SYMBOLS[nextCh];
        if (mapped !== undefined) {
          nodes.push(<React.Fragment key={`${keyPrefix}-s-${i}`}>{mapped}</React.Fragment>);
        } else if (nextCh === "{" || nextCh === "}" || nextCh === "$") {
          nodes.push(<React.Fragment key={`${keyPrefix}-s-${i}`}>{nextCh}</React.Fragment>);
        }
        i += 2;
        continue;
      }

      const cmdMatch = expr.slice(i + 1).match(/^[a-zA-Z]+/);
      if (cmdMatch) {
        const cmd = cmdMatch[0];
        let afterCmd = i + 1 + cmd.length;

        if (cmd === "left" || cmd === "right") {
          // Skip sizing prefix, let the delimiter itself render next
          i = afterCmd;
          continue;
        }

        if (TEXT_WRAPPERS.has(cmd)) {
          flushBuf();
          const arg = readBracedArg(expr, afterCmd);
          nodes.push(
            <span
              key={`${keyPrefix}-txt-${i}`}
              className={cmd === "textbf" || cmd === "mathbf" ? "font-sans font-bold" : "font-sans"}
            >
              {renderMathNodes(arg.content, `${keyPrefix}-txt-${i}`)}
            </span>,
          );
          i = arg.nextIndex;
          continue;
        }

        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          flushBuf();
          const num = readBracedArg(expr, afterCmd);
          const den = readBracedArg(expr, num.nextIndex);
          nodes.push(
            <span
              key={`${keyPrefix}-frac-${i}`}
              className="inline-flex flex-col items-center align-middle mx-1 text-[0.86em] leading-tight"
            >
              <span className="border-b border-current px-1 pb-0.5 text-center">
                {renderMathNodes(num.content, `${keyPrefix}-num-${i}`)}
              </span>
              <span className="px-1 pt-0.5 text-center">
                {renderMathNodes(den.content, `${keyPrefix}-den-${i}`)}
              </span>
            </span>,
          );
          i = den.nextIndex;
          continue;
        }

        if (cmd === "sqrt") {
          flushBuf();
          let rootIndex: string | null = null;
          if (expr[afterCmd] === "[") {
            const closeBracket = expr.indexOf("]", afterCmd + 1);
            if (closeBracket !== -1) {
              rootIndex = expr.slice(afterCmd + 1, closeBracket);
              afterCmd = closeBracket + 1;
            }
          }
          const body = readBracedArg(expr, afterCmd);
          nodes.push(
            <span key={`${keyPrefix}-sqrt-${i}`} className="inline-flex items-baseline mx-0.5">
              {rootIndex && <sup className="text-[0.65em] mr-0.5">{rootIndex}</sup>}
              <span aria-hidden="true" className="mr-0.5">√</span>
              <span className="border-t border-current px-0.5 leading-tight">
                {renderMathNodes(body.content, `${keyPrefix}-sq-${i}`)}
              </span>
            </span>,
          );
          i = body.nextIndex;
          continue;
        }

        if (cmd === "bar" || cmd === "overline" || cmd === "hat" || cmd === "vec") {
          flushBuf();
          const body = readBracedArg(expr, afterCmd);
          nodes.push(
            <span key={`${keyPrefix}-ov-${i}`} className="border-t border-current px-0.5">
              {renderMathNodes(body.content, `${keyPrefix}-ovb-${i}`)}
            </span>,
          );
          i = body.nextIndex;
          continue;
        }

        if (cmd === "ce") {
          flushBuf();
          const body = readBracedArg(expr, afterCmd);
          nodes.push(
            <span key={`${keyPrefix}-ce-${i}`} className="font-sans tracking-tight">
              {renderChemicalFormula(body.content, `${keyPrefix}-ceb-${i}`)}
            </span>,
          );
          i = body.nextIndex;
          continue;
        }

        if (LATEX_SYMBOLS[cmd] !== undefined) {
          flushBuf();
          nodes.push(<React.Fragment key={`${keyPrefix}-sym-${i}`}>{LATEX_SYMBOLS[cmd]}</React.Fragment>);
          i = afterCmd;
          continue;
        }

        // Fallback for unrecognized LaTeX commands: render gracefully without backslash
        flushBuf();
        i = afterCmd;
        continue;
      }
    }

    // Superscript ^
    if (ch === "^") {
      flushBuf();
      const arg = readBracedArg(expr, i + 1);
      nodes.push(
        <sup key={`${keyPrefix}-sup-${i}`} className="text-[0.75em] leading-none">
          {renderMathNodes(arg.content, `${keyPrefix}-supc-${i}`)}
        </sup>,
      );
      i = arg.nextIndex;
      continue;
    }

    // Subscript _
    if (ch === "_") {
      flushBuf();
      const arg = readBracedArg(expr, i + 1);
      nodes.push(
        <sub key={`${keyPrefix}-sub-${i}`} className="text-[0.75em] leading-none">
          {renderMathNodes(arg.content, `${keyPrefix}-subc-${i}`)}
        </sub>,
      );
      i = arg.nextIndex;
      continue;
    }

    // Strip redundant grouping braces
    if (ch === "{" || ch === "}") {
      i++;
      continue;
    }

    buf += ch;
    i++;
  }

  flushBuf();
  return nodes;
}

function renderChemicalFormula(input: string, keyPrefix: string): React.ReactNode[] {
  const normalized = input
    .replace(/<=>/g, " ⇌ ")
    .replace(/->/g, " → ")
    .replace(/<-/g, " ← ");
  const tokens = normalized.split(/(\s+|[A-Za-z)\]]\d+)/g).filter(Boolean);
  return tokens.map((tok, idx) => {
    const m = tok.match(/^([A-Za-z)\]])(\d+)$/);
    if (m) {
      return (
        <React.Fragment key={`${keyPrefix}-${idx}`}>
          {m[1]}
          <sub className="text-[0.75em] leading-none">{m[2]}</sub>
        </React.Fragment>
      );
    }
    if (tok.includes("^") || tok.includes("_") || tok.includes("\\")) {
      return <React.Fragment key={`${keyPrefix}-${idx}`}>{renderMathNodes(tok, `${keyPrefix}-m-${idx}`)}</React.Fragment>;
    }
    return <React.Fragment key={`${keyPrefix}-${idx}`}>{tok}</React.Fragment>;
  });
}

function isPureImageUrl(text: string): boolean {
  const t = text.trim();
  return (
    t.startsWith("http") &&
    !t.includes(" ") &&
    (t.endsWith(".png") ||
      t.endsWith(".jpg") ||
      t.endsWith(".jpeg") ||
      t.endsWith(".webp") ||
      t.endsWith(".gif") ||
      t.includes("supabase.co"))
  );
}

function fixLegacyLatexEscapes(tex: string): string {
  return tex
    .replace(/\u000c/g, "\\f")
    .replace(/\u0008/g, "\\b")
    .replace(/\t(?=(?:ext|heta|imes|an|au|o|riangle|herefore))/g, "\\t")
    .replace(/(^|[^a-zA-Z\\])rac\{/g, "$1\\frac{")
    .replace(/(^|[^a-zA-Z\\])ext\{/g, "$1\\text{")
    .replace(/(^|[^a-zA-Z\\])(frac|dfrac|tfrac|sqrt|propto|lambda|theta|alpha|beta|gamma|delta|sigma|omega|pi|phi|psi|mu|rho|times|div|approx|equiv|infty|circ|degree|angle|triangle|cdot|rightarrow|Rightarrow|sin|cos|tan|sec|csc|cot|log|ln)\b/g, "$1\\$2")
    .replace(/\\°/g, "°");
}

function renderKatexToSpan(tex: string, displayMode: boolean, key: string) {
  try {
    const html = katex.renderToString(fixLegacyLatexEscapes(tex), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
    if (displayMode) {
      return (
        <span
          key={key}
          className="block my-2 rounded-lg bg-muted/40 px-3 py-2 text-center overflow-x-auto overflow-y-hidden max-w-full"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    return (
      <span
        key={key}
        className="inline-block align-baseline text-current"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  } catch {
    return (
      <span key={key} className={displayMode ? "block my-2 text-center" : "inline"}>
        {renderMathNodes(tex, key)}
      </span>
    );
  }
}

function SafeDiagramImage({
  src,
  alt,
  className,
  watermarked = false,
}: {
  src: string;
  alt: string;
  className?: string;
  watermarked?: boolean;
}) {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <span className="my-1.5 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500">
        <span>Diagram unavailable</span>
      </span>
    );
  }

  if (watermarked) {
    return (
      <span className="relative my-1.5 inline-block overflow-hidden rounded-lg shadow-sm bg-white">
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={className}
        />
        <span className="pointer-events-none select-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-[11px] font-bold tracking-[0.22em] uppercase text-slate-600/20">
          © Sarvodaya Adhyeta
        </span>
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function MathText({
  text,
  className,
  inline = false,
}: {
  text?: string | null;
  className?: string;
  inline?: boolean;
}) {
  if (!text) return null;

  if (isPureImageUrl(text)) {
    return (
      <SafeDiagramImage
        src={text.trim()}
        alt="content"
        className="max-w-full max-h-[320px] object-contain rounded-lg shadow-sm"
      />
    );
  }

  // Collapse excessive vertical blank lines from stripped HTML tables & format Match List rows
  const normalizedText = text
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/(\([a-dA-D]\)|\(i{1,3}|iv\))\s*\n+\s*/g, "$1 ");

  // Split markdown images ![alt](url) or [Diagram: url] first, then split math blocks
  const imgSegments = normalizedText.split(/(!\[[^\]]*\]\([^)]+\)|\[Diagram:\s*https?:\/\/[^\]]+\])/gi);
  const Wrapper = inline ? "span" : "div";

  return (
    <Wrapper className={cn("whitespace-pre-wrap break-words leading-[1.75]", className)}>
      {imgSegments.map((seg, segIdx) => {
        const imgMatch = seg.match(/^!\[(.*?)\]\((.*?)\)$/);
        if (imgMatch) {
          const imgUrl = imgMatch[2].trim();
          if (!isSafeHttpUrl(imgUrl)) return null;
          return (
            <SafeDiagramImage
              key={`img-${segIdx}`}
              src={imgUrl}
              alt={imgMatch[1] || "Question image"}
              className="max-w-full max-h-[320px] object-contain rounded-lg shadow-sm my-2 inline-block"
            />
          );
        }

        const diagMatch = seg.match(/^\[Diagram:\s*(https?:\/\/[^\]]+)\]$/i);
        if (diagMatch) {
          const diagUrl = diagMatch[1].trim();
          return (
            <SafeDiagramImage
              key={`diag-${segIdx}`}
              src={diagUrl}
              alt="Diagram"
              watermarked
              className={cn(
                "max-w-full object-contain block",
                inline ? "max-h-48" : "max-h-[300px]",
              )}
            />
          );
        }

        // Tokenize math delimiters: $$...$$ | \[...\] | \(...\) | $...$
        const mathSplitRegex =
          /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)(?:[^$\n]+?)(?<!\s)\$)/g;
        const parts = seg.split(mathSplitRegex);

        return (
          <React.Fragment key={`seg-${segIdx}`}>
            {parts.map((part, pIdx) => {
              if (!part) return null;

              const isDisplayDollar = part.startsWith("$$") && part.endsWith("$$") && part.length >= 4;
              const isDisplayBracket = part.startsWith("\\[") && part.endsWith("\\]") && part.length >= 4;
              const isInlineParen = part.startsWith("\\(") && part.endsWith("\\)") && part.length >= 4;
              const isInlineDollar =
                !isDisplayDollar && part.startsWith("$") && part.endsWith("$") && part.length >= 2;

              if (isDisplayDollar || isDisplayBracket) {
                const inner = part.slice(2, -2).trim();
                return renderKatexToSpan(inner, true, `d-${segIdx}-${pIdx}`);
              }

              if (isInlineParen || isInlineDollar) {
                const inner = isInlineParen ? part.slice(2, -2).trim() : part.slice(1, -1).trim();
                return renderKatexToSpan(inner, false, `i-${segIdx}-${pIdx}`);
              }

              // Also catch bare LaTeX commands outside $ delimiters if present (e.g. \frac{1}{2}, \ce{H2O}, \times)
              if (/\\(?:text|mathrm|textbf|mathbf|frac|dfrac|sqrt|times|div|pm|neq|leq|geq|approx|degree|circ|pi|theta|alpha|beta|gamma|Delta|rightarrow|Rightarrow|ce|pu)\b/.test(part)) {
                return renderKatexToSpan(part, false, `b-${segIdx}-${pIdx}`);
              }

              return <React.Fragment key={`p-${segIdx}-${pIdx}`}>{part}</React.Fragment>;
            })}
          </React.Fragment>
        );
      })}
    </Wrapper>
  );
}
