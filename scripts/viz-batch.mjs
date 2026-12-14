#!/usr/bin/env node
// Build several visualizations one after another on local models.
//
//   scripts/viz-ru.sh batch topics.txt                       list file (.txt / .json / .yaml, see scripts/lib/batch.mjs)
//   scripts/viz-ru.sh batch "как работает замок" "how DNS works"          topics on the command line
//   scripts/viz-ru.sh batch topics.yaml --profile fast       profile from viz.config.json for every item
//   scripts/viz-ru.sh batch --resume                         continue the last unfinished batch (done items are skipped, failed ones retried)
//   scripts/viz-ru.sh batch topics.txt --dry-run             show what would run
// Options: --profile P  --config F  --timeout MIN (per item)  --stop-on-error (default: log the failure, go on)  --only 1,3  --resume [ID]
// State: <outDir>/.viz-batch/<id>.json (queue) and <id>/<n>-<slug>.log (full output of each item). Ctrl-C stops cleanly and can be resumed.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, createWriteStream } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findConfig, loadConfig, normalizeLayer, resolveSettings } from "./lib/config.mjs";
import { itemArgs, optsToLayer, parseBatchText, slugOf, summaryTable } from "./lib/batch.mjs";
import { totalsOf } from "./studio-stats.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flags = { profile: "", config: "", timeout: "", only: "", langs: "", resume: null, dry: false, stop: false };
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--profile") flags.profile = argv[++i];
  else if (a === "--config") flags.config = argv[++i];
  else if (a === "--timeout") flags.timeout = argv[++i];
  else if (a === "--langs") flags.langs = argv[++i];
  else if (a === "--fast") flags.langs = "en,ru";
  else if (a === "--all-languages") flags.langs = "en,ru,hu,zh";
  else if (a === "--only") flags.only = argv[++i];
  else if (a === "--dry-run") flags.dry = true;
  else if (a === "--stop-on-error") flags.stop = true;
  else if (a === "--resume") flags.resume = argv[i + 1] && !argv[i + 1].startsWith("-") && /^\d{8}-\d{6}$/.test(argv[i + 1]) ? argv[++i] : "latest";
  else if (a === "-h" || a === "--help") { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 10).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); process.exit(0); }
  else positional.push(a);
}
const die = (m) => { console.error(`viz-batch: ${m}`); process.exit(1); };

const { config } = loadConfig(findConfig({ explicit: flags.config }));
const base = resolveSettings({ config, profile: flags.profile, layers: flags.timeout ? [{ timeoutMin: Number(flags.timeout) }] : [] });
for (const w of base.warnings) console.error(`viz-batch: warning: ${w}`);
const stateDir = join(base.settings.outDir, ".viz-batch");

// ---- load or create the queue ----
let queue;
if (flags.resume) {
  const files = existsSync(stateDir) ? readdirSync(stateDir).filter((f) => /^\d{8}-\d{6}\.json$/.test(f)).sort() : [];
  const pick = flags.resume === "latest" ? [...files].reverse().find((f) => JSON.parse(readFileSync(join(stateDir, f), "utf8")).items.some((i) => i.status !== "done")) : `${flags.resume}.json`;
  if (!pick || !existsSync(join(stateDir, pick))) die("nothing to resume (no unfinished batch in " + stateDir + ")");
  queue = JSON.parse(readFileSync(join(stateDir, pick), "utf8"));
  for (const it of queue.items) if (it.status === "running" || it.status === "failed") it.status = "pending";
} else {
  let parsed;
  const first = positional[0];
  try {
    if (positional.length === 1 && existsSync(first) && /\.(txt|json|ya?ml)$/i.test(first)) parsed = parseBatchText(readFileSync(first, "utf8"), first);
    else if (positional.length) parsed = parseBatchText(positional.map((t) => t.replace(/\n/g, " ")).join("\n"), "args.txt");
    else die("give a list file or topics (see --help)");
  } catch (e) { die(e.message); }
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  queue = { id: stamp, createdAt: new Date().toISOString(), profile: flags.profile, defaults: parsed.defaults, items: parsed.items.map((it, i) => ({ n: i + 1, topic: it.topic, opts: it.opts, status: "pending" })) };
}
if (flags.only) { const only = new Set(flags.only.split(",").map(Number)); for (const it of queue.items) if (!only.has(it.n) && it.status === "pending") it.status = "skipped"; }

// ---- per-item settings: config < profile < env < batch defaults < item < command line ----
const settingsFor = (it) => {
  const lay = (o) => normalizeLayer(optsToLayer(o), "batch").layer;
  const prof = it.opts.profile || queue.defaults.profile || flags.profile;
  const { settings } = resolveSettings({ config, profile: prof, layers: [lay({ langs: flags.langs || (process.env.VIZ_LANG_FIRST ? process.env.VIZ_LANG_FIRST : "") }), lay(queue.defaults), lay(it.opts), flags.timeout ? { timeoutMin: Number(flags.timeout) } : {}] });
  return settings;
};

const save = () => { mkdirSync(stateDir, { recursive: true }); writeFileSync(join(stateDir, `${queue.id}.json`), JSON.stringify(queue, null, 1)); };
const VIZ_RU = process.env.VIZ_RU_CMD || join(HERE, "viz-ru.sh"); // overridable so tests can use a stub

if (flags.dry) {
  console.log(`batch ${queue.id}: ${queue.items.length} item(s)`);
  for (const it of queue.items) { const s = settingsFor(it); console.log(`${it.n}. [${it.status}] agent=${s.agentModel} translate=${s.translateModel} langs=${s.langs.join(",")}  ${it.topic}`); }
  process.exit(0);
}

let current = null, interrupted = false;
const stop = (sig) => { interrupted = true; if (current) { try { process.kill(-current.pid, "SIGTERM"); } catch {} } console.error(`\nviz-batch: ${sig}, stopping after the current step; resume with: viz-ru.sh batch --resume`); };
process.on("SIGINT", () => stop("Ctrl-C")); process.on("SIGTERM", () => stop("SIGTERM"));

function runItem(it, total) {
  const s = settingsFor(it);
  const dir = join(stateDir, queue.id); mkdirSync(dir, { recursive: true });
  const logPath = join(dir, `${String(it.n).padStart(2, "0")}-${slugOf(it.topic)}.log`);
  const log = createWriteStream(logPath);
  const tag = `[${it.n}/${total}] `;
  let result = "", tail = "";
  return new Promise((done) => {
    const child = spawn("bash", [VIZ_RU, ...itemArgs(s, it.topic, { base: it.opts.base })], { stdio: ["ignore", "pipe", "pipe"], detached: true });
    current = child;
    const timer = setTimeout(() => { it.error = `timeout ${s.timeoutMin} min`; try { process.kill(-child.pid, "SIGTERM"); } catch {} }, s.timeoutMin * 60_000);
    const onData = (buf) => {
      for (const line of String(buf).split("\n")) {
        if (!line.trim()) continue;
        log.write(line + "\n"); tail = line;
        const m = line.match(/viz-ru: result: (.+\.html)\s*$/); if (m) result = m[1];
        console.log(tag + line);
      }
    };
    child.stdout.on("data", onData); child.stderr.on("data", onData);
    child.on("close", (code, sig) => {
      clearTimeout(timer); current = null; log.end();
      it.logFile = logPath;
      if (interrupted) { it.status = "pending"; it.error = ""; return done(); }
      if (code === 0 && result && existsSync(result)) { it.status = "done"; it.error = ""; it.result = result; }
      else { it.status = "failed"; it.error = it.error || (sig ? `signal ${sig}` : `exit ${code}${result ? "" : ", no page produced"}`) ; it.lastLine = tail.slice(0, 160); }
      done();
    });
  });
}

const todo = queue.items.filter((i) => i.status === "pending");
console.log(`batch ${queue.id}: ${todo.length} to build, ${queue.items.length - todo.length} already done/skipped. State: ${join(stateDir, queue.id + ".json")}`);
const t0 = Date.now();
for (const it of todo) {
  if (interrupted) break;
  it.status = "running"; it.startedAt = new Date().toISOString(); save();
  const s0 = Date.now();
  await runItem(it, queue.items.length);
  it.sec = Math.round((Date.now() - s0) / 1000);
  if (it.status === "done") {
    try { const st = JSON.parse(readFileSync(join(dirname(dirname(it.result)), "stats.json"), "utf8")); const t = totalsOf(st); it.tokens = t.inputTokens + t.outputTokens; } catch {}
  }
  save();
  if (it.status === "failed" && flags.stop) { console.error("viz-batch: --stop-on-error: stopping"); break; }
}
console.log(`\n==== Итог пакета ${queue.id} (${Math.round((Date.now() - t0) / 60000)} мин) ====\n${summaryTable(queue.items)}`);
const failed = queue.items.filter((i) => i.status === "failed").length, left = queue.items.filter((i) => i.status === "pending").length;
if (failed || left) console.log(`\nviz-batch: ${failed} failed, ${left} not run. Retry with: scripts/viz-ru.sh batch --resume ${queue.id}   (logs: ${join(stateDir, queue.id)})`);
process.exit(failed ? 1 : interrupted ? 130 : 0);
