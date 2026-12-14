// Hungarian spoken-text normalizer: spells numbers and symbols so a Hungarian TTS reads them (Piper has no number frontend).
// Cardinals up to 999 999 999; decimals as "egész" + digits. No case agreement (8:1 is read "nyolc per egy").

const LETTER_HU = {
  A: "á", B: "bé", C: "cé", D: "dé", E: "é", F: "ef", G: "gé", H: "há", I: "í", J: "jé", K: "ká", L: "el", M: "em",
  N: "en", O: "ó", P: "pé", Q: "kú", R: "er", S: "es", T: "té", U: "ú", V: "vé", W: "dupla vé", X: "iksz", Y: "ipszilon", Z: "zé",
};
const ONES = ["nulla", "egy", "kettő", "három", "négy", "öt", "hat", "hét", "nyolc", "kilenc"];
const TEENS = ["tíz", "tizen", "húsz", "huszon"]; // tíz/tizen+ones, húsz/huszon+ones
const TENS = ["", "tíz", "húsz", "harminc", "negyven", "ötven", "hatvan", "hetven", "nyolcvan", "kilencven"];
const COMPOUND_TENS = ["", "tizen", "huszon", "harminc", "negyven", "ötven", "hatvan", "hetven", "nyolcvan", "kilencven"];

function below1000(n, standalone) {
  const h = Math.floor(n / 100), r = n % 100, t = Math.floor(r / 10), o = r % 10;
  let out = h ? (h === 1 ? "száz" : `${ONES[h] === "kettő" ? "két" : ONES[h]}száz`) : "";
  if (r) out += o ? COMPOUND_TENS[t] + (o === 2 && !standalone ? "két" : ONES[o]) : TENS[t];
  return out;
}

/** 0..999 999 999 -> Hungarian words ("1234" -> "ezerkétszázharmincnégy"). */
export function spellHu(n) {
  n = Math.trunc(n);
  if (n === 0) return ONES[0];
  const mil = Math.floor(n / 1e6), th = Math.floor((n % 1e6) / 1e3), rest = n % 1e3;
  const parts = [];
  if (mil) parts.push(`${below1000(mil, false)}millió`);
  if (th) parts.push(th === 1 ? "ezer" : `${below1000(th, false)}ezer`);
  if (rest) parts.push(below1000(rest, true));
  return parts.join(mil && (th || rest) ? "-" : "");
}

const spellNumberHu = (s) => {
  const [i, f] = String(s).replace(",", ".").split(".");
  const whole = Number(i) >= 1e9 ? i.split("").map((d) => ONES[+d]).join(" ") : spellHu(Number(i));
  return f ? `${whole} egész ${f.split("").map((d) => ONES[+d]).join(" ")}` : whole;
};

export function normalizeSpokenTextHu(raw) {
  let out = String(raw ?? "")
    .replace(/\[([^\]|]+)\|[^\]]+\]/g, (_, p) => (/^[A-Z]$/.test(p.trim()) ? LETTER_HU[p.trim()] : p))
    .replace(/\{([A-Z])\}/g, (_, l) => LETTER_HU[l])
    .replace(/\{([^}]+)\}/g, "$1");
  out = out
    .replace(/\bO\(\s*([^)]+?)\s*\)/g, (_, inner) => `ordó ${inner.replace(/\^2\b|²/g, " négyzet").replace(/\^3\b|³/g, " köb").replace(/\s*\+\s*/g, " plusz ")}`)
    .replace(/(?<!\d:)\b(\d+(?:[.,]\d+)?)\s*:\s*(\d+(?:[.,]\d+)?)\b(?!:\d)/g, "$1 per $2")
    .replace(/(?<![A-Za-z0-9.])(\d+(?:[.,]\d+)?)\s*(?:×|(?<![A-Za-z])[xX](?![A-Za-z0-9]))/g, "$1-szeres")
    .replace(/(\d+(?:[.,]\d+)?)\s*[µμ]m\b/g, "$1 mikrométer")
    .replace(/(\d+(?:[.,]\d+)?)\s*kPa\b/g, "$1 kilopascal")
    .replace(/(\d+(?:[.,]\d+)?)\s*m\/s\b/g, "$1 méter per szekundum")
    .replace(/(\d+(?:[.,]\d+)?)\s*mm\b/g, "$1 milliméter")
    .replace(/(\d+(?:[.,]\d+)?)\s*°C\b/g, "$1 Celsius-fok")
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, "$1 százalék")
    .replace(/≥\s*/g, "legalább ").replace(/≤\s*/g, "legfeljebb ")
    .replace(/↔/g, " és ").replace(/→/g, " ");
  out = out.replace(/\d+(?:[.,]\d+)?/g, (m) => spellNumberHu(m));
  return out.replace(/\s+/g, " ").trim();
}
