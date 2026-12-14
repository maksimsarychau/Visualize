// Batch queue: several topics, built one after another on local models.
// Input forms (all give the same structure): a text list, JSON, a small YAML subset, or topics on the command line.
//
//   text   one topic per line, `#` comments; per-line options in brackets in front:
//            [model=qwen3.8:27b-mlx langs=ru,en] как работает замок
//   JSON   { "defaults": { "profile": "fast" }, "items": [ "topic", { "topic": "...", "model": "...", "langs": "ru,en" } ] }  (or just an array)
//   YAML   defaults:            items:
//            profile: fast        - как работает замок
//                                 - topic: how a lock works
//                                   model: qwen3.8:27b-mlx
//          (only this shape: scalars, `a, b` or `[a, b]` lists; anything fancier belongs in JSON)
// Item keys: topic, model, translate, langs, voices, base, profile, out, timeout.

const KEYS = ["topic", "model", "translate", "langs", "voices", "base", "profile", "out", "timeout"];

const unquote = (v) => {
  const s = String(v).trim();
  return (s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")) ? s.slice(1, -1) : s;
};
const scalar = (v) => {
  const s = unquote(v);
  const flow = s.match(/^\[(.*)\]$/);
  return flow && s === String(v).trim() ? flow[1].split(",").map((x) => unquote(x)).filter(Boolean).join(",") : s;
};

/** `[model=x langs=ru,en] topic` -> { opts, topic } */
export function parseLine(line) {
  const m = String(line).trim().match(/^\[([^\]]*)\]\s*(.*)$/);
  if (!m) return { opts: {}, topic: String(line).trim() };
  const opts = {};
  for (const pair of m[1].split(/\s+/).filter(Boolean)) {
    const i = pair.indexOf("=");
    if (i < 1) throw new Error(`bad option "${pair}" (use key=value)`);
    const k = pair.slice(0, i);
    if (!KEYS.includes(k) || k === "topic") throw new Error(`unknown batch option "${k}" (known: ${KEYS.filter((x) => x !== "topic").join(", ")})`);
    opts[k] = pair.slice(i + 1);
  }
  return { opts, topic: m[2].trim() };
}

export function parseYamlSubset(text) {
  const out = { defaults: {}, items: [] };
  let section = null, cur = null;
  for (const [n, raw] of String(text).split("\n").entries()) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    const indent = raw.match(/^ */)[0].length, line = raw.trim();
    if (indent === 0) {
      if (/^defaults:\s*$/.test(line)) { section = "defaults"; continue; }
      if (/^items:\s*$/.test(line)) { section = "items"; continue; }
      throw new Error(`YAML line ${n + 1}: expected "defaults:" or "items:"`);
    }
    if (section === "defaults") {
      const m = line.match(/^([A-Za-z]+):\s*(.*)$/);
      if (!m) throw new Error(`YAML line ${n + 1}: expected key: value`);
      out.defaults[m[1]] = scalar(m[2]);
    } else if (section === "items") {
      if (line.startsWith("- ")) {
        const body = line.slice(2).trim(), kv = body.match(/^([A-Za-z]+):\s*(.*)$/);
        if (kv && KEYS.includes(kv[1])) { cur = { [kv[1]]: scalar(kv[2]) }; out.items.push(cur); }
        else { cur = null; out.items.push(scalar(body)); }
      } else {
        const m = line.match(/^([A-Za-z]+):\s*(.*)$/);
        if (!m || !cur) throw new Error(`YAML line ${n + 1}: unexpected "${line}"`);
        cur[m[1]] = scalar(m[2]);
      }
    } else throw new Error(`YAML line ${n + 1}: content before defaults:/items:`);
  }
  return out;
}

const cleanItem = (it) => {
  if (typeof it === "string") return { topic: it.trim(), opts: {} };
  if (!it || typeof it !== "object" || !String(it.topic ?? "").trim()) throw new Error(`batch item needs a "topic": ${JSON.stringify(it)}`);
  const { topic, ...opts } = it;
  for (const k of Object.keys(opts)) if (!KEYS.includes(k)) throw new Error(`unknown batch option "${k}"`);
  return { topic: String(topic).trim(), opts: Object.fromEntries(Object.entries(opts).map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : String(v)])) };
};

/** -> { defaults, items: [{ topic, opts }] } */
export function parseBatchText(text, name = "batch.txt") {
  const ext = String(name).toLowerCase().split(".").pop();
  let raw;
  if (ext === "json") { const j = JSON.parse(text); raw = Array.isArray(j) ? { defaults: {}, items: j } : { defaults: j.defaults ?? {}, items: j.items ?? [] }; }
  else if (ext === "yaml" || ext === "yml") raw = parseYamlSubset(text);
  else raw = { defaults: {}, items: String(text).split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => { const { opts, topic } = parseLine(l); return { topic, ...opts }; }) };
  const items = raw.items.map(cleanItem).filter((i) => i.topic);
  if (!items.length) throw new Error("the batch has no topics");
  const defaults = {};
  for (const [k, v] of Object.entries(raw.defaults ?? {})) { if (!KEYS.includes(k) || k === "topic") throw new Error(`unknown batch default "${k}"`); defaults[k] = Array.isArray(v) ? v.join(",") : String(v); }
  return { defaults, items };
}

/** Batch option keys -> the normalized settings layer of lib/config.mjs. */
export function optsToLayer(o = {}) {
  const l = {};
  if (o.model) l.model = o.model;
  if (o.translate) l.translateModel = o.translate;
  for (const k of ["langs", "voices", "base"]) if (o[k]) l[k] = o[k];
  if (o.out) l.outDir = o.out;
  if (o.timeout) l.timeoutMin = o.timeout;
  return l;
}

/** Arguments for scripts/viz-ru.sh for one item (everything explicit, so the item never depends on ambient config). */
export function itemArgs(s, topic, { base = "" } = {}) {
  const a = ["--auto", "--no-open", "-m", s.agentModel, "--translate-model", s.translateModel, "--langs", s.langs.join(","), "-o", s.outDir];
  if (s.voices) a.push("--voices", s.voices);
  const b = base || s.base;
  if (b) a.push("-l", b);
  a.push(topic);
  return a;
}

export const slugOf = (t) => String(t).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "item";

/** Fixed-width summary table for the end of a batch. */
export function summaryTable(items) {
  const fmt = (sec) => (sec == null ? "-" : sec >= 3600 ? `${Math.floor(sec / 3600)} ч ${Math.floor((sec % 3600) / 60)} мин` : sec >= 60 ? `${Math.floor(sec / 60)} мин ${Math.round(sec % 60)} с` : `${Math.round(sec)} с`);
  const mark = { done: "OK    ", failed: "FAIL  ", pending: "WAIT  ", running: "RUN   ", skipped: "SKIP  " };
  return items.map((it, i) => `${String(i + 1).padStart(2)}. ${mark[it.status] ?? it.status}  ${fmt(it.sec).padStart(12)}  ${it.tokens != null ? String(it.tokens).padStart(8) + " ток." : "         "}  ${it.topic.slice(0, 60)}${it.error ? `  [${it.error}]` : ""}`).join("\n");
}
