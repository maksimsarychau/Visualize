import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildEntry, describePage, firstSentence, renderIndexHtml, scanProjects, WARN_BYTES } from "./catalog.mjs";

const studio = (cfg) => `<html><head><title>T</title></head><body><script>const STUDIO_CONFIG = ${JSON.stringify(cfg)};</script></body></html>`;

test("describePage reads a Studio page and falls back for others", () => {
  const d = describePage(studio({ title: "Как работает замок", about: "Штифты и ключ", steps: [{ narration: "Первый шаг. Второй." }, {}], voice: { languages: { ru: { label: "Русский", voices: { a: { label: "Ксения" } } }, zh: { label: "中文", voices: {} } } } }));
  assert.equal(d.title, "Как работает замок");
  assert.equal(d.description, "Штифты и ключ");
  assert.equal(d.steps, 2);
  assert.deepEqual(d.langs.map((l) => l.code), ["ru", "zh"]);
  const plain = describePage('<html><head><title>Plain &amp; page</title><meta name="description" content="short text"></head></html>');
  assert.deepEqual([plain.title, plain.description, plain.studio], ["Plain &amp; page", "short text", false]);
  assert.equal(describePage(studio({ title: "X", steps: [{ narration: "Слово <zh>你好|привет</zh> значит [привет|a1]. Дальше." }] })).description, "Слово 你好 значит привет.");
});

test("firstSentence strips markers and shortens", () => {
  assert.equal(firstSentence("{A} и [бит|b1] вместе. Ещё."), "A и бит вместе.");
  assert.ok(firstSentence("слово ".repeat(100), 50).endsWith("…"));
});

test("scanProjects, buildEntry: relative encoded paths, size warning", () => {
  const root = mkdtempSync(join(tmpdir(), "viz-cat-"));
  mkdirSync(join(root, "my proj", "dist"), { recursive: true });
  mkdirSync(join(root, ".viz-batch"), { recursive: true });
  mkdirSync(join(root, "empty"), { recursive: true });
  const page = join(root, "my proj", "dist", "a b.html");
  writeFileSync(page, studio({ title: "Заголовок <script>", steps: [] }));
  writeFileSync(join(root, "my proj", "stats.json"), JSON.stringify({ runs: [{ at: "2026-01-01T00:00:00Z", wallSec: 90, agent: { inputTokens: 10, outputTokens: 5, model: "m" } }] }));
  const projects = scanProjects(root);
  assert.deepEqual(projects.map((p) => p.name), ["my proj"]);
  const e = buildEntry(root, projects[0], page, { html: studio({ title: "Заголовок", steps: [] }), mtimeMs: 0, sizeBytes: WARN_BYTES + 1 });
  assert.equal(e.href, "my%20proj/dist/a%20b.html");
  assert.deepEqual([e.sec, e.tokens, e.model, e.sizeWarn, e.createdAt], [90, 15, "m", true, "2026-01-01T00:00:00Z"]);
  const kept = buildEntry(root, projects[0], page, { html: studio({ title: "X", steps: [] }), prev: { createdAt: "2025-05-05T00:00:00Z", descSource: "llm", description: "LLM text" }, mtimeMs: 0, sizeBytes: 1 });
  assert.deepEqual([kept.createdAt, kept.description, kept.descSource], ["2025-05-05T00:00:00Z", "LLM text", "llm"]);
});

test("renderIndexHtml escapes < so a title cannot close the script block", () => {
  const html = renderIndexHtml('<script type="application/json">/*VIZ_INDEX*/</script>', { items: [{ title: "</script><b>x" }] });
  assert.ok(!html.slice(30).includes("</script><b>"));
  assert.ok(html.includes("\\u003c/script>"));
  assert.throws(() => renderIndexHtml("<p>", {}), /marker/);
});
