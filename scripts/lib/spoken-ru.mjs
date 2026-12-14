// Russian spoken-text normalizer: turns on-screen notation into words a Russian TTS reads correctly.
// Counterpart of normalizeSpokenText() in studio-voice.mjs (English / Kokoro).
// Grammatical case agreement for numerals is deliberately not attempted; units use the genitive
// plural after digits ("5 миллиметров"), which is wrong for 1/2-4 but never unintelligible.
// For exact stress and agreement, have the local LLM (narrate-llm.mjs) write numbers out as words.

// Names of Latin letters as read in Russian technical speech.
const LETTER_RU = {
  A: "а", B: "би", C: "си", D: "ди", E: "и", F: "эф", G: "джи", H: "эйч", I: "ай", J: "джей", K: "кей", L: "эл", M: "эм",
  N: "эн", O: "о", P: "пи", Q: "кью", R: "ар", S: "эс", T: "ти", U: "ю", V: "ви", W: "дабл-ю", X: "икс", Y: "уай", Z: "зет",
};

export function normalizeSpokenTextRu(raw) {
  let out = String(raw ?? "")
    .replace(/\[([^\]|]+)\|[^\]]+\]/g, (_, p) => (/^[A-Z]$/.test(p.trim()) ? LETTER_RU[p.trim()] : p))
    .replace(/\{([A-Z])\}/g, (_, l) => LETTER_RU[l])
    .replace(/\{([^}]+)\}/g, "$1");

  out = out.replace(/\bO\(\s*([^)]+?)\s*\)/g, (_, inner) => {
    const expr = inner.replace(/\s+/g, " ").trim()
      .replace(/\^2\b|²/g, " в квадрате").replace(/\^3\b|³/g, " в кубе").replace(/\s*\+\s*/g, " плюс ")
      .replace(/\blog\b/g, "лог");
    return `о большое от ${expr}`;
  });

  out = out
    .replace(/(?<!\d:)\b(\d+(?:[.,]\d+)?)\s*:\s*(\d+(?:[.,]\d+)?)\b(?!:\d)/g, "$1 к $2")
    .replace(/(?<![A-Za-z0-9.])(\d+(?:[.,]\d+)?)\s*(?:×|(?<![A-Za-z])[xX](?![A-Za-z0-9]))/g, "$1 раз")
    .replace(/[Δ∆]P\b/g, "перепад давления")
    .replace(/(\d+(?:[.,]\d+)?)\s*[µμ]m\b/g, "$1 микрометров")
    .replace(/(\d+(?:[.,]\d+)?)\s*kPa\b/g, "$1 килопаскалей")
    .replace(/(\d+(?:[.,]\d+)?)\s*m\/s\b/g, "$1 метров в секунду")
    .replace(/(\d+(?:[.,]\d+)?)\s*mm\b/g, "$1 миллиметров")
    .replace(/(\d+(?:[.,]\d+)?)\s*°C\b/g, "$1 градусов Цельсия")
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, "$1 процентов")
    .replace(/≥\s*/g, "не менее ").replace(/≤\s*/g, "не более ")
    .replace(/↔/g, " и ").replace(/→/g, " в ");

  return out.replace(/\s+/g, " ").trim();
}
