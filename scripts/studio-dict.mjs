#!/usr/bin/env node
// Build the page-text dictionary so the language switcher translates EVERYTHING visible, not just voice and subtitles.
//
//   node scripts/studio-dict.mjs --html dist/page.html --base ru --langs ru,en --llm-model qwen4:35b-a3b [--stats-out f.json]
//
// 1. opens the page in headless Chrome and visits every variant x step (Tune and Challenge panels open), collecting
//    every visible string plus the text fields of STUDIO_CONFIG; 2. numbers become {0}, {1} placeholders;
// 3. a LOCAL LLM translates the unique templates into each other language (batched, validated, retried);
// 4. the dictionary is written into the page (<script id="viz-dict">). Nothing is rebuilt.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import { buildEntries, translatable } from "./lib/dict.mjs";
import { translateStrings } from "./lib/dict-translate.mjs";
import { crawlTexts } from "./lib/harvest.mjs";
import { injectJsonBlock } from "./lib/inject.mjs";

function parseArgs(argv) {
  const o = { html: null, base: "ru", langs: ["ru", "en"], llmUrl: process.env.LLM_URL ?? "http://127.0.0.1:11434/v1", llmModel: process.env.LLM_MODEL ?? "", statsOut: null, dump: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = () => argv[++i];
    if (a === "--html") o.html = v(); else if (a === "--base") o.base = v(); else if (a === "--langs") o.langs = v().split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--llm-url") o.llmUrl = v(); else if (a === "--llm-model") o.llmModel = v(); else if (a === "--stats-out") o.statsOut = v(); else if (a === "--dump") o.dump = v();
  }
  return o;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!o.html || !o.llmModel) { console.error("Usage: node scripts/studio-dict.mjs --html <page.html> --base ru --langs ru,en --llm-model <model>"); process.exit(1); }
  const file = resolve(o.html);
  const t0 = Date.now();
  const browser = await launch();
  let strings, title;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
    await new Promise((r) => setTimeout(r, 800));
    title = await page.evaluate(() => document.title);
    strings = await crawlTexts(page);
  } finally { await browser.close(); }

  const templates = translatable([...strings]); // player-owned elements are already excluded by the harvester
  console.log(`studio-dict: ${strings.size} visible strings -> ${templates.length} unique templates`);
  const usage = { calls: 0, promptTokens: 0, completionTokens: 0 };
  const llm = { url: o.llmUrl, model: o.llmModel, apiKey: process.env.LLM_API_KEY ?? "", onUsage: (u) => { usage.calls++; usage.promptTokens += u.prompt_tokens ?? 0; usage.completionTokens += u.completion_tokens ?? 0; } };
  const translations = {}, failed = {};
  const tr0 = Date.now();
  for (const lang of o.langs.filter((l) => l !== o.base)) {
    const r = await translateStrings(templates, { from: o.base, to: lang, context: title, ...llm });
    translations[lang] = r.translations; failed[lang] = r.failed;
    console.log(`studio-dict: ${lang}: ${r.translations.size}/${templates.length} translated${r.failed.length ? `, left in ${o.base}: ${r.failed.slice(0, 8).join(" | ")}` : ""}`);
  }
  const entries = buildEntries(o.base, templates, translations);
  const dict = { base: o.base, langs: o.langs, entries };
  const html = injectJsonBlock(readFileSync(file, "utf8"), "viz-dict", dict);
  if (!html) { console.error("studio-dict: the page has no dictionary block (built with an older director); rebuild it first."); process.exit(1); }
  writeFileSync(file, html);
  if (o.dump) { mkdirSync(dirname(resolve(o.dump)), { recursive: true }); writeFileSync(resolve(o.dump), JSON.stringify({ dict, failed }, null, 1)); }
  if (o.statsOut) writeFileSync(resolve(o.statsOut), JSON.stringify({ model: o.llmModel, dict: { sec: (Date.now() - tr0) / 1000, strings: templates.length, ...usage }, crawlSec: (tr0 - t0) / 1000 }, null, 1));
  console.log(`studio-dict: wrote ${entries.length} entries into ${file}`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(`studio-dict: ${e?.message ?? e}`); process.exit(1); });
}
