#!/usr/bin/env node
// Settings and model selection for the local pipeline.
//   node scripts/viz-config.mjs show   [--profile P] [--config F]     resolved settings (and where they came from)
//   node scripts/viz-config.mjs env    [--profile P] [--config F]     shell assignments for viz-ru.sh
//   node scripts/viz-config.mjs doctor [--write]                      checks RAM + `ollama list`, ranks the models, suggests a profile
//   node scripts/viz-config.mjs init   [--out FILE]                   writes an example viz.config.json
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { totalmem } from "node:os";
import { resolve } from "node:path";
import { findConfig, loadConfig, resolveSettings, toShell } from "./lib/config.mjs";
import { GB, parseOllamaList, parseOllamaShow, recommend } from "./lib/models.mjs";

const argv = process.argv.slice(2);
const cmd = argv[0] ?? "show";
const flag = (n) => { const i = argv.indexOf(n); return i > 0 ? argv[i + 1] : ""; };

export const EXAMPLE = {
  outDir: "~/src/visualize",
  defaultProfile: "quality",
  langs: ["ru", "en", "hu", "zh"],
  timeoutMin: 120,
  models: { agent: "qwen4:35b-a3b", translate: "qwen4:35b-a3b" },
  profiles: {
    quality: { note: "best results, slowest", models: { agent: "qwen4:35b-a3b", translate: "qwen4:35b-a3b" }, langs: ["ru", "en", "hu", "zh"] },
    fast: { note: "two languages, same model", models: { agent: "qwen4:35b-a3b" }, langs: ["ru", "en"], timeoutMin: 60 },
    light: { note: "small machines: replace with a model that fits your RAM (see doctor)", models: { agent: "qwen3.8:27b-mlx" }, langs: ["ru", "en"] },
  },
};

function run(bin, args) { try { return execFileSync(bin, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000 }); } catch { return null; } }

function doctor() {
  const ram = process.platform === "darwin" ? Number(run("sysctl", ["-n", "hw.memsize"])) || totalmem() : totalmem();
  const list = run("ollama", ["list"]);
  if (list == null) { console.error("doctor: `ollama list` failed (is Ollama installed and running?)"); process.exit(1); }
  const models = parseOllamaList(list).map((m) => ({ ...m, ...parseOllamaShow(run("ollama", ["show", m.name])) }));
  const r = recommend(models, { ramBytes: ram });
  console.log(`RAM: ${(ram / GB).toFixed(0)} GB   models: ${models.length}\n`);
  for (const m of r.ranked) console.log(`${String(m.score).padStart(4)}  ${m.name.padEnd(30)} ${m.sizeBytes ? (m.sizeBytes / GB).toFixed(0).padStart(3) + " GB" : "     "}  ctx ${String(m.contextLength ?? "?").padEnd(7)} tools ${m.tools ? "yes" : "NO "}  ${m.why.join("; ")}`);
  if (!r.agent) { console.log("\nNo installed model passes the checks. Pull one with tool support and >= 64k context (docs/choosing-a-model.md)."); return; }
  const profile = { note: `suggested by doctor for ${(ram / GB).toFixed(0)} GB RAM`, models: { agent: r.agent.name, translate: r.translate.name } };
  console.log(`\nSuggested: agent=${r.agent.name}  translate=${r.translate.name}`);
  if (argv.includes("--write")) {
    const file = resolve(flag("--out") || `${process.env.HOME}/src/visualize/viz.config.json`);
    const { config } = existsSync(file) ? loadConfig(file) : { config: structuredClone(EXAMPLE) };
    config.profiles = { ...(config.profiles ?? {}), auto: profile };
    config.defaultProfile = config.defaultProfile || "auto";
    writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
    console.log(`Wrote profile "auto" to ${file}`);
  } else console.log("Add --write to save it as the profile \"auto\" in viz.config.json.");
}

try {
  if (cmd === "doctor") doctor();
  else if (cmd === "init") {
    const file = resolve(flag("--out") || "viz.config.json");
    if (existsSync(file)) { console.error(`init: ${file} already exists; not overwriting`); process.exit(1); }
    writeFileSync(file, JSON.stringify(EXAMPLE, null, 2) + "\n"); console.log(`Wrote ${file}`);
  } else if (cmd === "show" || cmd === "env") {
    const path = findConfig({ explicit: flag("--config") });
    const { config } = loadConfig(path);
    const { settings, warnings } = resolveSettings({ config, profile: flag("--profile") });
    for (const w of warnings) console.error(`viz-config: warning: ${w}`);
    if (cmd === "env") console.log(toShell(settings));
    else console.log(JSON.stringify({ configFile: path, ...settings }, null, 2));
  } else { console.error("Usage: viz-config.mjs show|env|doctor|init"); process.exit(1); }
} catch (e) { console.error(`viz-config: ${e.message}`); process.exit(1); }
