#!/usr/bin/env node
// Rebuild a finished project's page (e.g. after a player update) WITHOUT re-translating: the page-text dictionary and the
// build statistics embedded in the old page are carried over into the new one.
//   node scripts/studio-rebuild.mjs ~/src/visualize/bloom-filter
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { injectJsonBlock } from "./lib/inject.mjs";

const project = resolve(process.argv[2] ?? "");
const dist = join(project, "dist");
if (!process.argv[2] || !existsSync(join(project, "build.mjs"))) { console.error("Usage: node scripts/studio-rebuild.mjs <project folder with build.mjs>"); process.exit(1); }
const pageName = () => readdirSync(dist).find((f) => f.endsWith(".html"));
const block = (html, id) => (html.match(new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`)) ?? [])[1];
const old = existsSync(dist) && pageName() ? readFileSync(join(dist, pageName()), "utf8") : "";
const carried = { "viz-dict": block(old, "viz-dict"), "viz-stats": block(old, "viz-stats") };
execFileSync("node", [join(project, "build.mjs")], { stdio: "inherit" });
const file = join(dist, pageName());
let html = readFileSync(file, "utf8");
for (const [id, raw] of Object.entries(carried)) {
  if (!raw || raw === "null") continue;
  const next = injectJsonBlock(html, id, JSON.parse(raw.replace(/\\u003c/g, "<")));
  if (next) { html = next; console.log(`studio-rebuild: kept ${id}`); }
}
writeFileSync(file, html);
console.log(`studio-rebuild: ${file}`);
