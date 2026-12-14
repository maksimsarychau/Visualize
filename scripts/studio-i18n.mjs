#!/usr/bin/env node
// Build a multi-language, multi-voice voice.json for a Studio page (language + voice switcher in the player).
//
//   node scripts/studio-i18n.mjs --from-html dist/page.html --out <folder>/voice.json --base ru --llm-model qwen4:35b-a3b
//        [--langs ru,en,hu,zh] [--voices "ru=silero-xenia,silero-eugene;en=af_heart,am_michael"] [--default-lang ru]
//        [--tts-url http://127.0.0.1:8880/v1] [--llm-url http://127.0.0.1:11434/v1] [--speed 0.95] [--stats-out i18n-stats.json]
//
// The base language is the one the page was written in. Every other language is translated from it by a LOCAL LLM
// (narrate-llm.mjs keeps the [phrase|id] / {X} markers), then every voice of every language synthesizes every step.
// Russian voices come from the local TTS server (tools/tts-server), English voices from offline Kokoro.
// Output (voice.json v2): { version: 2, defaultLang, languages: { ru: { label, short, default, voices: { id: { label, variants } } } } }
// A variant whose clips equal another variant's is stored as that variant's name (a string alias) to keep the page small.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createTts } from "./lib/tts.mjs";
import { translateOne } from "./narrate-llm.mjs";
import { LANGS, VOICE_LABELS as LABELS } from "./lib/langs.mjs";
import { embedLangs, hasEmbeds } from "./lib/embed.mjs";
import { extractStudioConfigFromHtml, resolveVariantSteps, spokenFor, synthesizeClip } from "./studio-voice.mjs";

export const LANG_META = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [k, { label: v.label, short: v.short }]));
export const DEFAULT_VOICES = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [k, v.voices]));
export const VOICE_LABELS = LABELS;
const BACKEND = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [k, v.backend]));

/** "ru=a,b;en=c" -> { ru: ["a","b"], en: ["c"] } */
export function parseVoiceSpec(spec) {
  const out = {};
  for (const part of String(spec ?? "").split(";").map((x) => x.trim()).filter(Boolean)) {
    const [lang, list] = part.split("=");
    const ids = (list ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    if (lang?.trim() && ids.length) out[lang.trim()] = ids;
  }
  return out;
}

const sameClips = (a, b) =>
  a.length === b.length && a.every((c, i) => (c?.audio ?? null) === (b[i]?.audio ?? null) && (c?.text ?? null) === (b[i]?.text ?? null));

/** Replace variants whose clips equal an earlier variant's by that variant's name. */
export function dedupeVariants(variants) {
  const out = {}, seen = [];
  for (const [name, clips] of Object.entries(variants)) {
    const twin = seen.find((n) => sameClips(variants[n], clips));
    if (twin) out[name] = twin;
    else { out[name] = clips; seen.push(name); }
  }
  return out;
}

export function buildVoiceFile({ defaultLang, languages }) {
  const out = {};
  for (const [lang, L] of Object.entries(languages)) {
    const ids = Object.keys(L.voices);
    out[lang] = {
      label: LANG_META[lang]?.label ?? lang,
      short: LANG_META[lang]?.short ?? lang.toUpperCase(),
      default: L.default && L.voices[L.default] ? L.default : ids[0],
      voices: Object.fromEntries(ids.map((id) => [id, { label: VOICE_LABELS[id] ?? id, variants: dedupeVariants(L.voices[id]) }])),
    };
  }
  return { version: 2, defaultLang: out[defaultLang] ? defaultLang : Object.keys(out)[0], languages: out };
}

const narrationOf = (step) => String(step?.narration ?? step?.voice ?? step?.text ?? "");

/** Translate every unique narration of every variant into `lang` (cached). Returns { variant: [text,...] }. */
export async function translateAll(variantSteps, { base, lang, translate }) {
  const cache = new Map(), out = {};
  for (const [variant, steps] of Object.entries(variantSteps)) {
    out[variant] = [];
    for (const step of steps) {
      const raw = narrationOf(step);
      if (lang === base || !raw.trim()) { out[variant].push(raw); continue; }
      if (!cache.has(raw)) cache.set(raw, await translate(raw, lang));
      out[variant].push(cache.get(raw));
    }
  }
  return out;
}

function parseArgs(argv) {
  const o = { base: "ru", langs: null, voices: null, defaultLang: null, fromHtml: null, input: null, out: null, ttsUrl: null, llmUrl: process.env.LLM_URL ?? "http://127.0.0.1:11434/v1", llmModel: process.env.LLM_MODEL ?? "", speed: 0.95, statsOut: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === "--from-html") o.fromHtml = v(); else if (a === "--out") o.out = v(); else if (a === "--base") o.base = v();
    else if (a === "--langs") o.langs = v().split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--voices") o.voices = parseVoiceSpec(v()); else if (a === "--default-lang") o.defaultLang = v();
    else if (a === "--tts-url") o.ttsUrl = v(); else if (a === "--llm-url") o.llmUrl = v(); else if (a === "--llm-model") o.llmModel = v();
    else if (a === "--speed") o.speed = Number(v()); else if (a === "--stats-out") o.statsOut = v();
    else if (!a.startsWith("--") && !o.input) o.input = a;
  }
  o.langs ??= Object.keys(LANGS);
  o.voices = { ...DEFAULT_VOICES, ...(o.voices ?? {}) };
  o.defaultLang ??= o.base;
  return o;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if ((!o.fromHtml && !o.input) || !o.out) {
    console.error("Usage: node scripts/studio-i18n.mjs --from-html <page.html> --out <voice.json> --base ru --llm-model <model> [--langs ru,en] [--voices \"ru=a,b;en=c,d\"]");
    process.exit(1);
  }
  if (o.langs.some((l) => l !== o.base) && !o.llmModel) { console.error("studio-i18n: --llm-model (or LLM_MODEL) is required to translate narration."); process.exit(1); }
  const src = resolve(o.fromHtml ?? o.input);
  if (!existsSync(src)) { console.error(`studio-i18n: not found: ${src}`); process.exit(1); }
  const config = o.fromHtml ? extractStudioConfigFromHtml(readFileSync(src, "utf8")) : JSON.parse(readFileSync(src, "utf8"));
  const variantSteps = resolveVariantSteps(config);

  const usage = { calls: 0, promptTokens: 0, completionTokens: 0 };
  const stats = { model: o.llmModel, translate: { sec: 0 }, voice: { sec: 0, clips: 0 } };
  const translate = (text, lang) => translateOne(text, { lang, url: o.llmUrl, model: o.llmModel, apiKey: process.env.LLM_API_KEY ?? "", onUsage: (u) => { usage.calls++; usage.promptTokens += u.prompt_tokens ?? 0; usage.completionTokens += u.completion_tokens ?? 0; } });

  const languages = {};
  const ttsByBackend = {};
  const ttsForLang = async (lang) => {
    const backend = BACKEND[lang] ?? "http";
    ttsByBackend[backend] ??= await createTts({ backend, ttsUrl: o.ttsUrl ?? process.env.TTS_URL ?? "http://127.0.0.1:8880/v1" });
    return ttsByBackend[backend];
  };
  // Mixed-language narration: <zh>你好|gloss</zh> in the source is spoken by that language's own voice in every page language.
  const embedded = new Set();
  for (const steps of Object.values(variantSteps)) for (const st of steps) { const r = narrationOf(st); if (hasEmbeds(r)) embedLangs(r).forEach((l) => embedded.add(l)); }
  const embedTts = {};
  for (const l of embedded) {
    if (!LANGS[l]) { console.error(`studio-i18n: narration embeds unknown language <${l}>`); process.exit(1); }
    try { embedTts[l] = await ttsForLang(l); } catch (e) { console.error(`studio-i18n: ${e.message}`); process.exit(1); }
  }
  const embed = embedded.size ? { ttsFor: (l) => embedTts[l] ?? null, voiceFor: (l) => o.voices[l]?.[0] ?? LANGS[l]?.voices[0] } : null;
  if (embed) console.log(`studio-i18n: mixed-language narration, embedded: ${[...embedded].join(", ")}`);
  for (const lang of o.langs) {
    let t0 = Date.now();
    const texts = await translateAll(variantSteps, { base: o.base, lang, translate });
    if (lang !== o.base) { stats.translate.sec += (Date.now() - t0) / 1000; console.log(`studio-i18n: translated to ${lang} (${usage.calls} LLM calls so far)`); }
    let tts;
    try { tts = await ttsForLang(lang); } catch (e) { console.error(`studio-i18n: ${e.message}`); process.exit(1); }
    languages[lang] = { default: o.voices[lang]?.[0], voices: {} };
    for (const voice of o.voices[lang] ?? []) {
      t0 = Date.now();
      const clipCache = new Map(), variants = {};
      for (const [variant, list] of Object.entries(texts)) {
        variants[variant] = [];
        for (const [k, raw] of list.entries()) {
          const key = hasEmbeds(raw) ? raw : spokenFor(lang, raw);
          if (!clipCache.has(key)) { clipCache.set(key, await synthesizeClip(tts, raw, { voice, speed: o.speed, tag: `${lang}-${voice}-${variant}-${k}`, lang, embed })); stats.voice.clips++; }
          variants[variant].push(clipCache.get(key));
        }
      }
      languages[lang].voices[voice] = variants;
      stats.voice.sec += (Date.now() - t0) / 1000;
      console.log(`studio-i18n: ${lang}/${voice} done (${clipCache.size} unique clips)`);
    }
  }
  stats.translate = { ...stats.translate, ...usage };
  const file = buildVoiceFile({ defaultLang: o.defaultLang, languages });
  mkdirSync(dirname(resolve(o.out)), { recursive: true });
  writeFileSync(resolve(o.out), JSON.stringify(file));
  if (o.statsOut) writeFileSync(resolve(o.statsOut), JSON.stringify(stats, null, 1));
  console.log(`studio-i18n: wrote ${resolve(o.out)} (${Object.keys(languages).join("+")}, ${(JSON.stringify(file).length / 1048576).toFixed(1)} MB)`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(`studio-i18n: ${e?.message ?? e}`); process.exit(1); });
}
