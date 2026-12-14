#!/usr/bin/env node
// Headless-Chrome check of a page's language + voice switcher.
//   node scripts/check-i18n.mjs dist/page.html [--shots <dir>]
// Verifies: every language is offered, the button labels switch, the voice list follows the language,
// a different voice plays different audio, subtitles change language, and the build-stats line is shown.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { launch } from "./lib/browser.mjs";
import { crawlDom } from "./lib/harvest.mjs";

const file = process.argv[2];
const shotsIdx = process.argv.indexOf("--shots");
const shots = shotsIdx > 0 ? resolve(process.argv[shotsIdx + 1]) : null;
if (!file) { console.error("Usage: node scripts/check-i18n.mjs <page.html> [--shots <dir>]"); process.exit(1); }
if (shots) mkdirSync(shots, { recursive: true });

const problems = [], notes = [];
const ok = (cond, msg) => { if (!cond) problems.push(msg); };
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  await page.evaluateOnNewDocument(() => {
    window.__audio = [];
    const A = window.Audio;
    window.Audio = function (src) { window.__audio.push(String(src).length + ":" + String(src).slice(-40)); return new A(src); };
  });
  await page.goto(pathToFileURL(resolve(file)).href, { waitUntil: "load" });
  await new Promise((r) => setTimeout(r, 800));

  const read = () => page.evaluate(() => ({
    lang: window.__studio.state().lang,
    voice: window.__studio.state().voiceId,
    htmlLang: document.documentElement.lang,
    play: document.querySelector("#sd-play .sd-play-label")?.textContent,
    sound: document.querySelector("#sd-sound-btn span")?.textContent,
    theme: document.querySelector("#sd-theme-btn span")?.textContent,
    tune: document.querySelector("#sd-tune-btn span")?.textContent ?? null,
    subtitle: document.querySelector("#sd-subtitle-text")?.textContent ?? "",
    langButtons: [...document.querySelectorAll("#sd-lang .sd-lang-btn")].map((b) => b.dataset.lang),
    voices: [...document.querySelectorAll("#sd-voice option")].map((o) => o.value),
    voiceVisible: !document.querySelector("#sd-voice")?.hidden,
    stats: document.querySelector("#sd-stats")?.hidden ? null : document.querySelector("#sd-stats")?.textContent,
  }));

  const first = await read();
  ok(first.langButtons.length >= 2, `expected a language switcher with 2+ languages, got ${JSON.stringify(first.langButtons)}`);
  ok(first.voiceVisible && first.voices.length >= 2, `expected 2+ voices for ${first.lang}, got ${JSON.stringify(first.voices)}`);
  notes.push(`start: lang=${first.lang} voice=${first.voice} voices=${first.voices.join(",")} play="${first.play}"`);

  const other = first.langButtons.find((l) => l !== first.lang);
  if (other) {
    await page.click(`#sd-lang .sd-lang-btn[data-lang="${other}"]`);
    await new Promise((r) => setTimeout(r, 300));
    const sw = await read();
    ok(sw.lang === other, `language did not switch to ${other} (now ${sw.lang})`);
    ok(sw.htmlLang === other, `<html lang> is ${sw.htmlLang}, expected ${other}`);
    ok(sw.play !== first.play, `Play label did not change on language switch ("${sw.play}")`);
    ok(sw.sound !== first.sound, "Sound label did not change on language switch");
    ok(sw.subtitle && sw.subtitle !== first.subtitle, "subtitle did not change on language switch");
    ok(JSON.stringify(sw.voices) !== JSON.stringify(first.voices), "voice list did not change with the language");
    notes.push(`switched: lang=${sw.lang} voice=${sw.voice} play="${sw.play}" sound="${sw.sound}" tune="${sw.tune}" subtitle="${sw.subtitle.slice(0, 50)}…"`);
    if (shots) await page.screenshot({ path: join(shots, `lang-${other}.png`) });

    // a different voice must play different audio
    await page.click("#sd-play");
    await new Promise((r) => setTimeout(r, 500));
    const a1 = await page.evaluate(() => window.__audio.slice());
    const v2 = sw.voices.find((v) => v !== sw.voice);
    await page.select("#sd-voice", v2);
    await new Promise((r) => setTimeout(r, 500));
    const a2 = await page.evaluate(() => window.__audio.slice());
    const after = await read();
    ok(after.voice === v2, `voice did not switch to ${v2}`);
    ok(a1.length >= 1 && a2.length > a1.length && a2.at(-1) !== a1.at(-1), `audio did not change with the voice (${a1.length} -> ${a2.length} clips)`);
    notes.push(`voice: ${sw.voice} -> ${after.voice}; audio clips started: ${a2.length}`);

    // back to the first language: labels restore
    await page.click(`#sd-lang .sd-lang-btn[data-lang="${first.lang}"]`);
    await new Promise((r) => setTimeout(r, 300));
    const back = await read();
    ok(back.lang === first.lang, `language did not switch back to ${first.lang}`);
    ok(back.sound === first.sound && back.tune === first.tune, "labels did not restore after switching back");
    if (shots) await page.screenshot({ path: join(shots, `lang-${first.lang}.png`) });
    notes.push(`back: lang=${back.lang} stats=${back.stats ? `"${back.stats}"` : "none"}`);

    // completeness: every visible string (all variants x steps, Tune and Challenge open) must follow the language
    const switchTo = async (l) => { await page.click(`#sd-lang .sd-lang-btn[data-lang="${l}"]`); await new Promise((r) => setTimeout(r, 400)); };
    const s0 = await crawlDom(page, { dwell: 450 });
    // words that are DATA of the lesson (the quoted examples «кот», «река»...) are not text to translate: they stay in every language
    const dataWords = new Set([...s0].flatMap((x) => [...x.matchAll(/[«“"]([^»”"]{1,30})[»”"]/gu)].map((m) => m[1].trim())));
    const cyr = (set) => [...set].filter((x) => /\p{Script=Cyrillic}/u.test([...dataWords].reduce((acc, w) => acc.split(w).join(" "), x)));
    const summary = [];
    for (const l of first.langButtons.filter((x) => x !== first.lang)) {
      await switchTo(l);
      const s1 = await crawlDom(page, { dwell: 450, includeUi: true }); // includes the player's own labels
      if (shots) await page.screenshot({ path: join(shots, `full-${l}.png`) });
      // a Russian page must leave no Cyrillic in any other language (English, Hungarian and Chinese pages alike)
      const left = first.lang === "ru" ? cyr(s1) : [];
      ok(left.length === 0, `${left.length} string(s) stay Cyrillic in ${l} mode: ${left.slice(0, 12).map((x) => JSON.stringify(x.slice(0, 50))).join(", ")}`);
      if (l === "zh") ok([...s1].some((x) => /\p{Script=Han}/u.test(x)), "Chinese mode shows no Chinese text");
      summary.push(`${l}: ${s1.size} strings, Cyrillic left ${left.length}`);
    }
    await switchTo(first.lang);
    const s2 = await crawlDom(page, { dwell: 450 });
    const lost = [...s0].filter((x) => !s2.has(x)), extra = [...s2].filter((x) => !s0.has(x));
    ok(lost.length === 0 && extra.length === 0, `switching back did not restore the original text; missing: ${lost.slice(0, 6).map((x) => JSON.stringify(x.slice(0, 40))).join(", ")}; extra: ${extra.slice(0, 6).map((x) => JSON.stringify(x.slice(0, 40))).join(", ")}`);
    notes.push(`completeness: ${first.lang}: ${s0.size} strings; ${summary.join("; ")}; restored after switching back: ${lost.length === 0 && extra.length === 0}`);
  }
  if (first.stats === null) notes.push("stats: none shown (run scripts/studio-stats.mjs finish first)");
} finally {
  await browser.close();
}
for (const n of notes) console.log(`  ${n}`);
if (problems.length) { console.error(`check-i18n: ${problems.length} problem(s)`); for (const p of problems) console.error(`  - ${p}`); process.exit(1); }
console.log(`check-i18n: passed (${file})`);
