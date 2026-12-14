// Catalog of finished visualizations: scans <root>/<project>/dist/*.html and describes each one.
// Used by scripts/viz-index.mjs (writes index.html + index.json + per-project viz-meta.json).
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { extractStudioConfigFromHtml } from "../studio-voice.mjs";
import { totalsOf } from "../studio-stats.mjs";
import { LANGS } from "./langs.mjs";

export const WARN_BYTES = 50 * 1024 * 1024; // GitHub refuses files over 100 MB and warns at 50 MB
const readJson = (p) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } };
const clean = (s) => String(s ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** Project folders under root that have at least one built page: [{ dir, name, pages: [absPath...] }]. */
export function scanProjects(root) {
  const out = [];
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith(".") || e.name === "node_modules") continue;
    const dist = join(root, e.name, "dist");
    if (!existsSync(dist)) continue;
    const pages = readdirSync(dist).filter((f) => f.endsWith(".html")).sort().map((f) => join(dist, f));
    if (pages.length) out.push({ dir: join(root, e.name), name: e.name, pages });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** First sentence of a narration, markers removed. */
export function firstSentence(text, max = 220) {
  const t = clean(String(text ?? "").replace(/\[([^\]|]+)\|[^\]]+\]/g, "$1").replace(/<([a-z]{2})>([^<|]*)(?:\|[^<]*)?<\/\1>/g, "$2").replace(/\{([^}]+)\}/g, "$1"));
  const m = t.match(/^(.+?[.!?。])(\s|$)/);
  const s = m ? m[1] : t;
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}

/** What the page says about itself. Pages that are not Studio pages fall back to <title> / <meta description>. */
export function describePage(html) {
  let cfg = null;
  try { cfg = extractStudioConfigFromHtml(html); } catch { /* not a Studio page */ }
  const title = clean(cfg?.title) || clean((html.match(/<title>([\s\S]*?)<\/title>/i) ?? [])[1]);
  const metaDesc = clean((html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i) ?? [])[1]);
  const steps = Array.isArray(cfg?.steps) ? cfg.steps : [];
  const description = clean(cfg?.about) || metaDesc || firstSentence(steps[0]?.narration);
  const langs = [];
  const v = cfg?.voice;
  if (v?.languages) for (const [code, L] of Object.entries(v.languages)) langs.push({ code, label: L.label ?? LANGS[code]?.label ?? code, voices: Object.values(L.voices ?? {}).map((x) => x.label) });
  else if (v?.lang) langs.push({ code: v.lang, label: LANGS[v.lang]?.label ?? v.lang, voices: v.voice ? [v.voice] : [] });
  const hasDict = /id="viz-dict"/.test(html) && !/id="viz-dict">\s*(null)?\s*<\/script>/.test(html);
  return { title, description, steps: steps.length || null, langs, studio: Boolean(cfg), voiced: langs.length > 0, translatedUi: hasDict, narrations: steps.map((s) => s.narration).filter(Boolean) };
}

const rel = (a, b) => b.slice(a.length + 1).split("\\").join("/");
const enc = (p) => p.split("/").map(encodeURIComponent).join("/");

/**
 * One catalog entry. `prev` is the earlier viz-meta.json (keeps createdAt and a cached LLM description).
 * Paths are relative to root, so the index works from file://, a web server and GitHub Pages alike.
 */
export function buildEntry(root, project, pagePath, { html, prev = null, preview = null, mtimeMs, sizeBytes }) {
  const d = describePage(html);
  const stats = readJson(join(project.dir, "stats.json"));
  const t = stats?.runs?.length ? totalsOf(stats) : null;
  const first = stats?.runs?.[0]?.at;
  const created = prev?.createdAt ?? first ?? new Date(mtimeMs).toISOString();
  return {
    id: `${project.name}/${basename(pagePath, ".html")}`,
    project: project.name,
    title: d.title || project.name,
    description: prev?.descSource === "llm" && prev.description ? prev.description : d.description,
    descSource: prev?.descSource === "llm" && prev.description ? "llm" : "page",
    href: enc(rel(root, pagePath)),
    preview: preview ? enc(rel(root, preview)) : null,
    langs: d.langs,
    steps: d.steps,
    studio: d.studio,
    sizeBytes,
    sizeWarn: sizeBytes > WARN_BYTES,
    sec: t ? Math.round(t.totalSec) : null,
    tokens: t ? t.inputTokens + t.outputTokens : null,
    model: t?.model ?? null,
    createdAt: created,
    updatedAt: new Date(mtimeMs).toISOString(),
  };
}

export const fileInfo = (p) => { const s = statSync(p); return { mtimeMs: s.mtimeMs, sizeBytes: s.size }; };

/** Put the index data into the HTML template (inert JSON block; `<` is escaped so page titles cannot close the script). */
export function renderIndexHtml(template, index) {
  const json = JSON.stringify(index).replace(/</g, "\\u003c").split(String.fromCharCode(0x2028)).join("").split(String.fromCharCode(0x2029)).join("");
  if (!template.includes("/*VIZ_INDEX*/")) throw new Error("index template has no /*VIZ_INDEX*/ marker");
  return template.replace("/*VIZ_INDEX*/", () => json);
}
