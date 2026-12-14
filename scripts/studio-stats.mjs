#!/usr/bin/env node
// Time and token accounting for a generated Studio page.
//
//   node scripts/studio-stats.mjs finish --project <dir> --html <page.html> --wall <sec> [--agent agent.json] [--i18n i18n-stats.json]
//
// Appends this run to <dir>/stats.json (runs accumulate across `--continue` sessions), writes the totals into the page
// (<script type="application/json" id="viz-stats">, shown in the player's header) and prints a summary.
// Tokens are what the local runtime reported: Claude Code usage for the agent, Ollama usage for translation.
// Wall time is the real elapsed time of each run, including waiting.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const readJson = (p, fallback = null) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };

export function totalsOf(stats) {
  const t = { totalSec: 0, inputTokens: 0, outputTokens: 0, agentSec: 0, translateSec: 0, voiceSec: 0, steps: 0, runs: stats.runs.length, model: null };
  for (const r of stats.runs) {
    t.totalSec += r.wallSec ?? 0;
    t.agentSec += r.agent?.sec ?? 0;
    t.translateSec += (r.translate?.sec ?? 0) + (r.dict?.sec ?? 0);
    t.voiceSec += r.voice?.sec ?? 0;
    t.steps += r.agent?.steps ?? 0;
    t.inputTokens += (r.agent?.inputTokens ?? 0) + (r.translate?.promptTokens ?? 0) + (r.dict?.promptTokens ?? 0);
    t.outputTokens += (r.agent?.outputTokens ?? 0) + (r.translate?.completionTokens ?? 0) + (r.dict?.completionTokens ?? 0);
    t.model = r.agent?.model ?? r.translate?.model ?? r.dictModel ?? t.model;
  }
  return t;
}

export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} ч ${m} мин` : m ? `${m} мин ${s % 60} с` : `${s} с`;
}

/** Put totals into the page's stats block. Returns the new HTML, or null when the page has no block (older build). */
export function injectStats(html, totals) {
  const re = /(<script type="application\/json" id="viz-stats">)[\s\S]*?(<\/script>)/;
  if (!re.test(html)) return null;
  const json = JSON.stringify({ model: totals.model, totalSec: totals.totalSec, inputTokens: totals.inputTokens, outputTokens: totals.outputTokens, runs: totals.runs })
    .replace(/</g, "\\u003c")
    .split(String.fromCharCode(0x2028)).join("")
    .split(String.fromCharCode(0x2029)).join("");
  return html.replace(re, (_, a, b) => `${a}${json}${b}`);
}

export function summaryText(totals, last) {
  const n = (x) => Math.round(x).toLocaleString("ru");
  return [
    "==== Итог создания ====",
    `Всего времени: ${fmtDuration(totals.totalSec)}${totals.runs > 1 ? ` (запусков: ${totals.runs})` : ""}`,
    `  агент (модель строит страницу): ${fmtDuration(totals.agentSec)}, шагов: ${totals.steps}`,
    `  перевод локальной моделью (реплики и все надписи страницы): ${fmtDuration(totals.translateSec)}`,
    `  озвучка (все языки и голоса): ${fmtDuration(totals.voiceSec)}`,
    `Токены всего: ${n(totals.inputTokens + totals.outputTokens)} (ввод ${n(totals.inputTokens)}, вывод ${n(totals.outputTokens)})`,
    `Модель: ${totals.model ?? "—"} · этот запуск: ${fmtDuration(last.wallSec ?? 0)}`,
  ].join("\n");
}

function finish(a) {
  const project = resolve(a.project), file = join(project, "stats.json");
  const stats = readJson(file, { runs: [] });
  const run = { at: new Date().toISOString(), wallSec: Number(a.wall) || 0 };
  const agent = a.agent && existsSync(a.agent) ? readJson(a.agent) : null;
  const i18n = a.i18n && existsSync(a.i18n) ? readJson(a.i18n) : null;
  if (agent) run.agent = agent;
  if (i18n) { run.translate = { ...i18n.translate, model: i18n.model }; run.voice = i18n.voice; }
  const dict = a.dict && existsSync(a.dict) ? readJson(a.dict) : null;
  if (dict) { run.dict = dict.dict; run.dictModel = dict.model; }
  stats.runs.push(run);
  writeFileSync(file, JSON.stringify(stats, null, 1));
  const totals = totalsOf(stats);
  if (a.html) {
    const html = readFileSync(resolve(a.html), "utf8"), out = injectStats(html, totals);
    if (out) writeFileSync(resolve(a.html), out);
    else console.error("studio-stats: the page has no stats block (built with an older director); totals are only in stats.json.");
  }
  console.log(summaryText(totals, run));
  return totals;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const argv = process.argv.slice(2), a = {};
  for (let i = 1; i < argv.length; i++) if (argv[i].startsWith("--")) a[argv[i].slice(2)] = argv[++i];
  if (argv[0] !== "finish" || !a.project) { console.error("Usage: node scripts/studio-stats.mjs finish --project <dir> --html <page.html> --wall <sec> [--agent f.json] [--i18n f.json] [--dict f.json]"); process.exit(1); }
  finish(a);
}
