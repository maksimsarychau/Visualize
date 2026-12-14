// Mandarin spoken-text normalizer for Kokoro zh: markers resolved, Latin letters named, notation turned into words.
// Digits are left to Kokoro's own Chinese number frontend (misaki), which reads "600" as 六百.
const LETTER_ZH = {
  A: "诶", B: "比", C: "西", D: "迪", E: "伊", F: "艾弗", G: "吉", H: "艾尺", I: "艾", J: "杰", K: "开", L: "艾勒", M: "艾姆",
  N: "恩", O: "欧", P: "皮", Q: "克由", R: "阿", S: "艾斯", T: "提", U: "优", V: "维", W: "达布留", X: "艾克斯", Y: "外", Z: "贼",
};

export function normalizeSpokenTextZh(raw) {
  let out = String(raw ?? "")
    .replace(/\[([^\]|]+)\|[^\]]+\]/g, (_, p) => (/^[A-Z]$/.test(p.trim()) ? LETTER_ZH[p.trim()] : p))
    .replace(/\{([A-Z])\}/g, (_, l) => LETTER_ZH[l])
    .replace(/\{([^}]+)\}/g, "$1");
  out = out
    .replace(/\bO\(\s*([^)]+?)\s*\)/g, (_, inner) => `大欧 ${inner.replace(/\^2\b|²/g, " 平方").replace(/\^3\b|³/g, " 立方").replace(/\s*\+\s*/g, " 加 ")}`)
    .replace(/(?<!\d:)\b(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\b(?!:\d)/g, "$1比$2")
    .replace(/(?<![A-Za-z0-9.])(\d+(?:\.\d+)?)\s*(?:×|(?<![A-Za-z])[xX](?![A-Za-z0-9]))/g, "$1倍")
    .replace(/(\d+(?:\.\d+)?)\s*[µμ]m\b/g, "$1微米")
    .replace(/(\d+(?:\.\d+)?)\s*kPa\b/g, "$1千帕")
    .replace(/(\d+(?:\.\d+)?)\s*m\/s\b/g, "$1米每秒")
    .replace(/(\d+(?:\.\d+)?)\s*mm\b/g, "$1毫米")
    .replace(/(\d+(?:\.\d+)?)\s*°C\b/g, "$1摄氏度")
    .replace(/(\d+(?:\.\d+)?)\s*%/g, "百分之$1")
    .replace(/≥\s*/g, "至少 ").replace(/≤\s*/g, "至多 ")
    .replace(/↔/g, " 与 ").replace(/→/g, " 到 ");
  return out.replace(/\s+/g, " ").trim();
}
