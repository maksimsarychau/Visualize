// Settings for the local-model pipeline: viz.config.json + profiles + env + command line.
// Precedence (later wins): built-in defaults < config file < profile < env < batch defaults < batch item < command line.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

export const DEFAULTS = {
  outDir: "~/src/visualize",
  ttsPort: 8880,
  ttsPython: "", // empty = auto: ~/tts-ru/venv-tts (made by scripts/setup-local.sh), else the older ~/tts-ru/venv-xtts
  ttsModels: "~/tts-ru/models",
  langs: ["ru", "en", "hu", "zh"],
  voices: "",
  timeoutMin: 180,
  models: { agent: "qwen4:35b-a3b", translate: "", describe: "" }, // empty translate/describe = same as agent
};

export const expandHome = (p, home = homedir()) => (typeof p === "string" && (p === "~" || p.startsWith("~/")) ? join(home, p.slice(1)) : p);

const asList = (v) => (Array.isArray(v) ? v : String(v ?? "").split(",")).map((x) => String(x).trim()).filter(Boolean);

/** Keep only known keys with sane types; unknown keys are reported, never silently used. */
export function normalizeLayer(raw, where = "config") {
  const out = {}, warnings = [];
  if (!raw || typeof raw !== "object") return { layer: out, warnings };
  const known = ["outDir", "ttsPort", "ttsPython", "ttsModels", "langs", "voices", "timeoutMin", "models", "model", "translateModel", "describeModel", "base", "profile", "note"];
  for (const k of Object.keys(raw)) if (!known.includes(k) && !["profiles", "defaultProfile"].includes(k)) warnings.push(`${where}: unknown key "${k}"`);
  for (const k of ["outDir", "ttsPython", "ttsModels", "voices", "base"]) if (raw[k] != null && raw[k] !== "") out[k] = String(raw[k]);
  if (raw.ttsPort != null) { const n = Number(raw.ttsPort); if (Number.isInteger(n) && n > 0 && n < 65536) out.ttsPort = n; else warnings.push(`${where}: ttsPort must be 1-65535`); }
  if (raw.timeoutMin != null) { const n = Number(raw.timeoutMin); if (n > 0) out.timeoutMin = n; else warnings.push(`${where}: timeoutMin must be > 0`); }
  if (raw.langs != null) { const l = asList(raw.langs); if (l.length) out.langs = l; }
  const models = { ...(raw.models && typeof raw.models === "object" ? raw.models : {}) };
  if (raw.model) models.agent = raw.model;
  if (raw.translateModel) models.translate = raw.translateModel;
  if (raw.describeModel) models.describe = raw.describeModel;
  const m = Object.fromEntries(["agent", "translate", "describe"].filter((k) => models[k]).map((k) => [k, String(models[k])]));
  if (Object.keys(m).length) out.models = m;
  return { layer: out, warnings };
}

export function envLayer(env = process.env) {
  return normalizeLayer({
    model: env.VIZ_MODEL, translateModel: env.VIZ_TRANSLATE_MODEL, describeModel: env.VIZ_DESCRIBE_MODEL, outDir: env.VIZ_OUT,
    langs: env.VIZ_LANGS, voices: env.VIZ_VOICES, ttsPort: env.TTS_PORT, ttsPython: env.TTS_PY, ttsModels: env.TTS_MODELS, timeoutMin: env.VIZ_TIMEOUT_MIN,
  }, "env").layer;
}

export function findConfig({ explicit, env = process.env, cwd = process.cwd(), home = homedir() } = {}) {
  const candidates = [explicit, env.VIZ_CONFIG, join(cwd, "viz.config.json"), join(expandHome(DEFAULTS.outDir, home), "viz.config.json"), join(home, ".config", "visualize", "viz.config.json")].filter(Boolean);
  for (const c of candidates) { const p = resolve(expandHome(c, home)); if (existsSync(p)) return p; }
  if (explicit) throw new Error(`config file not found: ${explicit}`);
  return null;
}

export function loadConfig(path) {
  if (!path) return { config: {}, path: null };
  try { return { config: JSON.parse(readFileSync(path, "utf8")), path }; }
  catch (e) { throw new Error(`cannot read ${path}: ${e.message}`); }
}

/** Merge layers left to right; `models` merges per role, everything else is replaced. */
export function mergeLayers(...layers) {
  const out = { ...DEFAULTS, models: { ...DEFAULTS.models } };
  for (const l of layers) {
    if (!l) continue;
    const { models, ...rest } = l;
    Object.assign(out, rest);
    if (models) out.models = { ...out.models, ...models };
  }
  return out;
}

/**
 * Final settings. `profile` names an entry of config.profiles (or config.defaultProfile); `layers` are applied last
 * (batch defaults, batch item, command line), each already in the normalized shape.
 */
export function resolveSettings({ config = {}, profile = "", env = process.env, layers = [], home = homedir() } = {}) {
  const warnings = [];
  const base = normalizeLayer(config, "config"); warnings.push(...base.warnings);
  const wanted = profile || config.defaultProfile || "";
  let prof = {};
  if (wanted) {
    const raw = config.profiles?.[wanted];
    if (!raw) throw new Error(`profile "${wanted}" is not defined (have: ${Object.keys(config.profiles ?? {}).join(", ") || "none"})`);
    const n = normalizeLayer(raw, `profile ${wanted}`); prof = n.layer; warnings.push(...n.warnings);
  }
  const s = mergeLayers(base.layer, prof, envLayer(env), ...layers);
  s.outDir = resolve(expandHome(s.outDir, home));
  s.ttsPython = s.ttsPython ? expandHome(s.ttsPython, home) : autoTtsPython(home);
  s.ttsModels = expandHome(s.ttsModels, home);
  s.translateModel = s.models.translate || s.models.agent;
  s.describeModel = s.models.describe || s.translateModel;
  s.agentModel = s.models.agent;
  s.profile = wanted;
  return { settings: s, warnings };
}

export const TTS_PYTHON_CANDIDATES = ["~/tts-ru/venv-tts/bin/python", "~/tts-ru/venv-xtts/bin/python"];
/** First existing candidate, else the first one (so the error message names the path setup-local.sh creates). */
export function autoTtsPython(home = homedir(), exists = existsSync) {
  const list = TTS_PYTHON_CANDIDATES.map((c) => expandHome(c, home));
  return list.find((p) => exists(p)) ?? list[0];
}

const q = (v) => `'${String(v).replace(/'/g, `'\\''`)}'`;
/** Shell assignments consumed by viz-ru.sh (`eval "$(node scripts/viz-config.mjs env)"`). */
export function toShell(s) {
  return [
    `MODEL=${q(s.agentModel)}`, `TR_MODEL=${q(s.translateModel)}`, `DESC_MODEL=${q(s.describeModel)}`, `OUT=${q(s.outDir)}`, `LANGS=${q(s.langs.join(","))}`,
    `VOICES=${q(s.voices)}`, `PORT=${q(s.ttsPort)}`, `TTS_PY=${q(s.ttsPython)}`, `TTS_MODELS=${q(s.ttsModels)}`, `TIMEOUT_MIN=${q(s.timeoutMin)}`, `PROFILE=${q(s.profile)}`,
  ].join("\n");
}
