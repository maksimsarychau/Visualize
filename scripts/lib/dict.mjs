// Page-text dictionary helpers (pure functions, shared by the harvester, the translator and the tests).
// A "template" is a visible string with its numbers replaced by {0}, {1}, ... so that "24 бита" and "16 бит"
// can share one translation ("{0} бита" -> "{0} bits") and dynamic numbers keep working at runtime.

import { decimalOf } from "./langs.mjs";

const NUM = /\d+(?:[.,]\d+)?/g;

export const hasLetters = (s) => /\p{L}/u.test(s);
/** Chinese characters are the subject of a language lesson, not text to translate: a string with only Han letters is left alone. */
export const hasTranslatableLetters = (s) => /(?!\p{Script=Han})\p{L}/u.test(s);

/** "10/24 бита" -> { tpl: "{0}/{1} бита", nums: ["10", "24"] } */
export function templateOf(text) {
  const nums = [];
  const tpl = String(text).replace(NUM, (m) => { nums.push(m); return `{${nums.length - 1}}`; });
  return { tpl, nums };
}

/** Fill a template; decimals follow the target language (en: "1.5", ru: "1,5"). */
export function fillTemplate(tpl, nums, lang) {
  return String(tpl).replace(/\{(\d+)\}/g, (_, i) => {
    const n = nums[Number(i)];
    if (n == null) return `{${i}}`;
    return decimalOf(lang) === "," ? n.replace(".", ",") : n.replace(",", ".");
  });
}

/** Strings written in capitals keep capitals after translation ("БИТОВЫЙ МАССИВ" -> "BIT ARRAY"). */
export function isUpperStyle(s) {
  const letters = String(s).replace(/[^\p{L}]/gu, "");
  return letters.length >= 2 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
}
export const applyCase = (src, tgt) => (isUpperStyle(src) ? tgt.toUpperCase() : tgt);

const placeholders = (s) => [...String(s).matchAll(/\{\d+\}/g)].map((m) => m[0]).sort().join("");

/** A translation is usable when it is a non-empty string with exactly the source's placeholders. */
export function validTranslation(src, out) {
  return typeof out === "string" && out.trim().length > 0 && placeholders(src) === placeholders(out) && out.length < Math.max(80, src.length * 4);
}

/** Pull the first JSON array of strings out of a model reply (code fences and <think> blocks tolerated). */
export function parseJsonArray(reply) {
  const text = String(reply ?? "").replace(/<think>[\s\S]*?<\/think>/g, "");
  const start = text.indexOf("["), end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return null;
  try { const v = JSON.parse(text.slice(start, end + 1)); return Array.isArray(v) ? v : null; } catch { return null; }
}

/**
 * Entries for the page: [{ ru: "...", en: "..." }, ...]. `translations` maps lang -> Map(template -> translated template).
 * Templates that no language could translate are left out (the page keeps them in the base language).
 */
export function buildEntries(base, templates, translations) {
  const entries = [];
  for (const tpl of templates) {
    const entry = { [base]: tpl };
    for (const [lang, map] of Object.entries(translations)) {
      const t = map.get(tpl);
      if (t != null && t !== tpl) entry[lang] = applyCase(tpl, t);
    }
    if (Object.keys(entry).length > 1) entries.push(entry);
  }
  return entries;
}

/** Strings worth translating: contain letters, are not UI-owned, and are not huge. */
export function translatable(strings, uiStrings = []) {
  const ui = new Set(uiStrings.map((s) => String(s).trim()));
  const out = new Map(); // tpl -> first nums seen
  for (const raw of strings) {
    const s = String(raw).replace(/\s+/g, " ").trim();
    if (!s || s.length > 220 || !hasTranslatableLetters(s) || ui.has(s)) continue;
    const { tpl } = templateOf(s);
    if (!hasTranslatableLetters(tpl.replace(/\{\d+\}/g, ""))) continue;
    out.set(tpl, true);
  }
  return [...out.keys()];
}
