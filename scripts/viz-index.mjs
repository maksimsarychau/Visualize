#!/usr/bin/env node
// Rebuild the catalog page of finished visualizations: <root>/index.html (+ index.json, + <project>/viz-meta.json, preview.jpg).
//
//   node scripts/viz-index.mjs [~/src/visualize] [--no-preview] [--describe MODEL] [--llm-url URL] [--quiet]
//
// index.html works three ways: opened from disk (file://, data embedded), served from any static host / GitHub Pages
// (it refetches index.json), and with "Choose folder" (Chrome/Edge: scans the subfolders live, no rebuild needed).
// Descriptions come from the page itself; with --describe a LOCAL model writes one for pages that have none.
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expandHome, findConfig, loadConfig, resolveSettings } from "./lib/config.mjs";
import { buildEntry, describePage, fileInfo, renderIndexHtml, scanProjects } from "./lib/catalog.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i > 0 ? argv[i + 1] : ""; };
const quiet = argv.includes("--quiet"), noPreview = argv.includes("--no-preview");
const rootArg = argv.find((a, i) => !a.startsWith("--") && !["--describe", "--llm-url"].includes(argv[i - 1]));
const { config } = loadConfig(findConfig());
const root = resolve(expandHome(rootArg ?? resolveSettings({ config }).settings.outDir));
if (!existsSync(root)) { console.error(`viz-index: folder not found: ${root}`); process.exit(1); }
const log = (m) => { if (!quiet) console.log(m); };

async function describeWithLlm(entry, narrations) {
  const url = (flag("--llm-url") || process.env.LLM_URL || "http://127.0.0.1:11434/v1").replace(/\/+$/, "");
  const res = await fetch(`${url}/chat/completions`, {
    method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({ model: flag("--describe"), temperature: 0.2, stream: false, messages: [
      { role: "system", content: "Write a one-sentence description (max 25 words) of an interactive explainer for a gallery card, in the same language as the input. Output only the sentence." },
      { role: "user", content: `Title: ${entry.title}\n\n${narrations.slice(0, 3).join("\n")}`.slice(0, 3000) }] }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}`);
  return String((await res.json())?.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim().replace(/^["«]|["»]$/g, "");
}

let browser = null, launch = null;
async function makePreview(pagePath, out) {
  if (!launch) ({ launch } = await import("./lib/browser.mjs"));
  browser ??= await launch();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 800 });
    await page.goto(pathToFileURL(pagePath).href, { waitUntil: "load", timeout: 60_000 });
    await new Promise((r) => setTimeout(r, 900));
    await page.screenshot({ path: out, type: "jpeg", quality: 70 });
  } finally { await page.close(); }
}

const items = [];
try {
  for (const project of scanProjects(root)) {
    for (const pagePath of project.pages) {
      const metaPath = join(project.dir, "viz-meta.json");
      let prev = null; try { prev = JSON.parse(readFileSync(metaPath, "utf8")); } catch {}
      const info = fileInfo(pagePath);
      const html = readFileSync(pagePath, "utf8");
      const previewPath = join(project.dir, "preview.jpg");
      const stale = !existsSync(previewPath) || statSync(previewPath).mtimeMs < info.mtimeMs;
      if (stale && !noPreview) { try { await makePreview(pagePath, previewPath); } catch (e) { log(`viz-index: no preview for ${project.name}: ${e.message}`); } }
      let preview = existsSync(previewPath) ? previewPath : null;
      if (!preview && existsSync(join(project.dir, "shots"))) { const shot = readdirSync(join(project.dir, "shots")).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort()[0]; if (shot) preview = join(project.dir, "shots", shot); }
      const entry = buildEntry(root, project, pagePath, { html, prev, preview, ...info });
      const d = describePage(html);
      if (flag("--describe") && !d.description && entry.descSource !== "llm" && d.narrations.length) {
        try { entry.description = await describeWithLlm(entry, d.narrations); entry.descSource = "llm"; log(`viz-index: described ${project.name} with ${flag("--describe")}`); } catch (e) { log(`viz-index: describe failed for ${project.name}: ${e.message}`); }
      }
      writeFileSync(metaPath, JSON.stringify({ ...entry, generatedBy: "scripts/viz-index.mjs" }, null, 1)); // read by the browser's "Choose folder" mode
      items.push(entry);
    }
  }
} finally { if (browser) await browser.close(); }

items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const index = { generatedAt: new Date().toISOString(), count: items.length, items };
mkdirSync(root, { recursive: true });
writeFileSync(join(root, "index.json"), JSON.stringify(index, null, 1));
writeFileSync(join(root, "index.html"), renderIndexHtml(readFileSync(join(HERE, "..", "tools", "index", "index.template.html"), "utf8"), index));
const big = items.filter((i) => i.sizeWarn);
console.log(`viz-index: ${items.length} visualization(s) -> ${join(root, "index.html")}${big.length ? `  (${big.length} over 50 MB: see docs/batch-and-catalog.md, "GitHub size")` : ""}`);
