#!/usr/bin/env node
// Translate / rewrite step narration with a LOCAL LLM (Ollama, LM Studio, llama.cpp server, vLLM:
// anything that speaks OpenAI-style POST /v1/chat/completions). Nothing leaves the machine.
//
//   node scripts/narrate-llm.mjs <steps-or-config.json> --out <steps.ru.json> [--lang ru]
//        [--url http://127.0.0.1:11434/v1] [--model qwen3:14b]
//
// Env: LLM_URL, LLM_MODEL, LLM_API_KEY. The output is a JSON array of { narration } steps that
// studio-voice.mjs accepts directly (`--lang ru`). Inline markers [phrase|ids] and {X} must survive
// the rewrite (they link spoken words to parts on screen); a step that loses or invents a marker
// is retried, then rejected loudly instead of silently shipping a broken link.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { langName } from "./lib/langs.mjs";

/** Marker multiset of a narration string: every [..|ids] link and {X} letter, ids only. */
export function markersOf(text) {
  const out = [];
  for (const m of String(text).matchAll(/\[([^\]|]+)\|([^\]]+)\]/g)) out.push(`link:${m[2].trim().split(/\s+/).join(" ")}`);
  for (const m of String(text).matchAll(/\{([^}]+)\}/g)) out.push(`brace:${m[1]}`);
  // <zh>你好|gloss</zh>: the foreign text must survive byte-for-byte, the gloss is translated.
  for (const m of String(text).matchAll(/<([a-z]{2})>([^<]*)<\/\1>/g)) out.push(`embed:${m[1]}:${m[2].split("|")[0].trim()}`);
  return out.sort();
}

/** For Russian output, every linked phrase must be translated (contain Cyrillic), unless the source phrase is an acronym/number. */
export function phrasesTranslated(source, out, lang) {
  if (lang !== "ru" && lang !== "zh") return true;
  const src = [...String(source).matchAll(/\[([^\]|]+)\|[^\]]+\]/g)].map((m) => m[1].trim());
  const dst = [...String(out).matchAll(/\[([^\]|]+)\|[^\]]+\]/g)].map((m) => m[1].trim());
  const script = lang === "ru" ? /[А-Яа-яЁё]/ : /\p{Script=Han}/u;
  return dst.every((p, i) => script.test(p) || !/[a-z]/.test(src[i] ?? p));
}

export const sameMarkers = (a, b) => JSON.stringify(markersOf(a)) === JSON.stringify(markersOf(b));

export function buildMessages(text, lang) {
  const name = langName(lang);
  return [
    { role: "system", content: [
      `You translate narration for a technical explainer into natural spoken ${name}. Output ONLY the translated narration, no quotes, no notes.`,
      "Rules: keep every [phrase|id id] marker, translating only the phrase before the '|' and leaving the ids after it byte-for-byte unchanged.",
      "Keep every {X} marker as is. Keep numbers, units and symbols as written. Keep sentences short enough to be spoken in one breath.",
      "Keep every <xx>foreign text|gloss</xx> tag: copy the foreign text before '|' exactly (it is the language being taught), translate only the gloss after '|', keep the tag name.",
      lang === "hu" ? "Write natural, grammatical Hungarian for a Hungarian TTS: spell out abbreviations, keep sentences short." : "",
      lang === "zh" ? "Write natural Simplified Chinese (Mandarin) for a Chinese TTS: short sentences, use Chinese punctuation, avoid Latin text except in markers and well-known acronyms." : "",
      lang === "ru" ? "Write for a Russian TTS: spell out abbreviations that are read as words, avoid Latin text except in markers and well-known acronyms." : "",
    ].filter(Boolean).join(" ") },
    { role: "user", content: text },
  ];
}

export async function translateOne(text, { lang, url, model, apiKey = "", retries = 2, fetchImpl = fetch, onUsage = null }) {
  if (!String(text).trim()) return "";
  let last = "";
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetchImpl(`${url.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
      body: JSON.stringify({ model, temperature: 0.2, stream: false, messages: buildMessages(text, lang) }),
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) throw new Error(`LLM server ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = await res.json();
    if (onUsage && json?.usage) onUsage(json.usage); // prompt_tokens / completion_tokens as reported by the local server
    // Reasoning models may wrap thoughts in <think>…</think>; never let that reach the voice.
    last = String(json?.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (last && sameMarkers(text, last) && phrasesTranslated(text, last, lang)) return last;
  }
  throw new Error(`LLM changed or left untranslated the [phrase|id]/{X} markers after ${retries + 1} attempts.\n  source: ${text}\n  output: ${last}`);
}

function parseArgs(argv) {
  const o = { lang: "ru", url: process.env.LLM_URL ?? "http://127.0.0.1:11434/v1", model: process.env.LLM_MODEL ?? "", input: null, out: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--lang") o.lang = argv[++i];
    else if (a === "--url") o.url = argv[++i];
    else if (a === "--model") o.model = argv[++i];
    else if (a === "--out") o.out = argv[++i];
    else if (!a.startsWith("--") && !o.input) o.input = a;
  }
  return o;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!o.input || !o.out || !o.model) {
    console.error("Usage: node scripts/narrate-llm.mjs <steps.json> --out <steps.json> --model <name> [--lang ru] [--url http://127.0.0.1:11434/v1]");
    process.exit(1);
  }
  const cfg = JSON.parse(readFileSync(resolve(o.input), "utf8"));
  const steps = Array.isArray(cfg) ? cfg : cfg.steps;
  if (!Array.isArray(steps)) throw new Error("Input must be a JSON array of steps or an object with `steps`.");
  const out = [];
  for (const [i, s] of steps.entries()) {
    const src = s?.narration ?? s?.voice ?? s?.text ?? "";
    out.push({ ...s, narration: await translateOne(src, { lang: o.lang, url: o.url, model: o.model, apiKey: process.env.LLM_API_KEY ?? "" }) });
    console.log(`narrate-llm: step ${i + 1}/${steps.length}`);
  }
  mkdirSync(dirname(resolve(o.out)), { recursive: true });
  writeFileSync(resolve(o.out), JSON.stringify(Array.isArray(cfg) ? out : { ...cfg, steps: out }, null, 2));
  console.log(`narrate-llm: wrote ${resolve(o.out)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(`narrate-llm: ${e?.message ?? e}`); process.exit(1); });
}
