// Multi-language Profanity & Inappropriate Content Filter (English, Hindi, Hinglish)
// Includes leetspeak, symbol-masking (f*ck, b.c, @ss), and stretched character normalization (gaaaali)

const ENGLISH_PROFANITY = [
  "fuck", "fucker", "fucking", "fucked", "motherfucker", "mf",
  "shit", "bullshit", "asshole", "bitch", "bastard", "dick", "cock",
  "pussy", "whore", "slut", "cunt", "porn", "nude", "nudes", "sex",
  "sexy", "boobs", "tits", "rapist", "rape", "idiot", "moron", "retard",
  "dumbass", "jackass", "jerkoff", "wanker", "suckmydick", "blowjob",
];

const HINGLISH_PROFANITY = [
  "madarchod", "maderchod", "mc", "behenchod", "bhenchod", "bc", "bkl",
  "bhosdike", "bhosdiwale", "bhosda", "chutiya", "chutiye", "chutiyapa",
  "chut", "lund", "lauda", "lawda", "lavda", "gandu", "gaand", "gand",
  "harami", "haramkhor", "haramzada", "kamina", "kamine", "kutta", "kutiya",
  "kutti", "randi", "randwa", "saala", "sala", "saali", "sali", "suar",
  "ullu", "chinal", "bhadwa", "bhadwe", "tatte", "jhaant", "jhant",
  "chodu", "chod", "chodna", "gaali", "gali", "teri maa", "teri ma",
  "teri behen", "teri bhen", "bakchod", "bakchodi", "chhakka", "hijra",
  "nalayak", "ghatiya", "tatti", "potty",
];

const HINDI_DEVANAGARI_PROFANITY = [
  "मादरचोद", "बहनचोद", "भोसड़ीके", "भोसड़ी", "चूतिया", "चूत", "लंड", "लौड़ा",
  "गांडू", "गांड", "हरामी", "हरामखोर", "कमीना", "कमीने", "कुत्ता", "कुतिया",
  "रंडी", "भड़वा", "साला", "साली", "छक्का", "बकचोद", "बकचोदी", "झांट",
  "टट्टी", "चोद", "चोदना", "सेक्स", "नंगा", "नंगी",
];

const ALL_ROMAN_WORDS = new Set([...ENGLISH_PROFANITY, ...HINGLISH_PROFANITY]);

const LEET_MAP: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  "$": "s",
  "!": "i",
  "+": "t",
};

function collapseStretchedChars(s: string): string {
  // Collapse 2+ consecutive identical characters down to 1 (e.g. gaaaali -> gali, fuuuuck -> fuck)
  return s.replace(/(.)\1+/g, "$1");
}

function normalizeLeetAndSymbols(input: string): string {
  const lower = input.toLowerCase();
  let mapped = "";
  for (const ch of lower) {
    mapped += LEET_MAP[ch] ?? ch;
  }
  return mapped;
}

export function checkProfanity(rawMessage: string): {
  isFlagged: boolean;
  matchedTerms: string[];
} {
  const text = (rawMessage || "").trim();
  if (!text) return { isFlagged: false, matchedTerms: [] };

  const matched = new Set<string>();

  // 1. Direct Devanagari check
  for (const term of HINDI_DEVANAGARI_PROFANITY) {
    if (text.includes(term)) {
      matched.add(term);
    }
  }

  // 2. Normalized Roman/English/Hinglish check
  const leetNormalized = normalizeLeetAndSymbols(text);

  // Tokenize keeping words, then also strip internal masking punctuation (f*ck, b.c, a_s_s)
  const rawTokens = leetNormalized.split(/\s+/);
  for (const tok of rawTokens) {
    const cleaned = tok.replace(/[^a-z]/g, "");
    const collapsed = collapseStretchedChars(cleaned);
    if (ALL_ROMAN_WORDS.has(cleaned) || ALL_ROMAN_WORDS.has(collapsed)) {
      matched.add(cleaned || tok);
    }
  }

  // 3. Phrase / multi-word & split-letter evasion check (e.g. "f u c k", "b. c", "teri maa")
  const spaceNormalized = leetNormalized.replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
  const collapsedSpace = collapseStretchedChars(spaceNormalized);

  for (const phrase of [...ENGLISH_PROFANITY, ...HINGLISH_PROFANITY]) {
    if (phrase.includes(" ")) {
      if (spaceNormalized.includes(phrase) || collapsedSpace.includes(collapseStretchedChars(phrase))) {
        matched.add(phrase);
      }
    } else if (phrase.length >= 4) {
      // Catch spaced-out obfuscation like "f u c k" or "g a a l i"
      const joined = spaceNormalized.replace(/\s+/g, "");
      const joinedCollapsed = collapseStretchedChars(joined);
      if (joined.includes(phrase) || joinedCollapsed.includes(collapseStretchedChars(phrase))) {
        matched.add(phrase);
      }
    }
  }

  // 4. Short 2-3 letter masked abbrev regexes (bc, mc, bkl, ass)
  const shortAbbrev = /\b(m\s*c|b\s*c|b\s*k\s*l|a\s*s\s*s)\b/i;
  const shortMatch = leetNormalized.replace(/[^a-z\s]/g, " ").match(shortAbbrev);
  if (shortMatch) {
    matched.add(shortMatch[0].replace(/\s+/g, ""));
  }

  return {
    isFlagged: matched.size > 0,
    matchedTerms: Array.from(matched),
  };
}
