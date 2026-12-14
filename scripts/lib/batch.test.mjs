import test from "node:test";
import assert from "node:assert/strict";
import { itemArgs, optsToLayer, parseBatchText, parseLine, parseYamlSubset, slugOf, summaryTable } from "./batch.mjs";
import { normalizeLayer, resolveSettings, toShell, expandHome, autoTtsPython } from "./config.mjs";
import { parseOllamaList, parseOllamaShow, rankModels, recommend, GB } from "./models.mjs";

test("text list: comments, blank lines, bracket options", () => {
  const b = parseBatchText("# my topics\n\nкак работает замок\n[model=qwen3.8:27b-mlx langs=ru,en] how DNS works\n");
  assert.equal(b.items.length, 2);
  assert.deepEqual(b.items[1], { topic: "how DNS works", opts: { model: "qwen3.8:27b-mlx", langs: "ru,en" } });
  assert.throws(() => parseLine("[nope=1] x"), /unknown batch option/);
  assert.throws(() => parseBatchText("# only comments"), /no topics/);
});

test("JSON and YAML give the same structure", () => {
  const j = parseBatchText(JSON.stringify({ defaults: { profile: "fast" }, items: ["a", { topic: "b", langs: ["ru", "en"] }] }), "x.json");
  assert.deepEqual(j, { defaults: { profile: "fast" }, items: [{ topic: "a", opts: {} }, { topic: "b", opts: { langs: "ru,en" } }] });
  const y = parseBatchText("defaults:\n  profile: fast\nitems:\n  - a\n  - topic: \"b\"\n    langs: [ru, en]\n", "x.yaml");
  assert.deepEqual(y, j);
  assert.throws(() => parseYamlSubset("foo: 1"), /expected "defaults:"/);
  assert.throws(() => parseBatchText('[{"x":1}]', "x.json"), /needs a "topic"/);
});

test("settings precedence: config < profile < env < batch item", () => {
  const config = { models: { agent: "A" }, langs: ["ru"], defaultProfile: "p", profiles: { p: { models: { agent: "B", translate: "T" } }, q: { langs: "ru,en" } } };
  let r = resolveSettings({ config, env: {} }).settings;
  assert.deepEqual([r.agentModel, r.translateModel, r.langs], ["B", "T", ["ru"]]);
  r = resolveSettings({ config, profile: "q", env: { VIZ_MODEL: "E" } }).settings;
  assert.deepEqual([r.agentModel, r.translateModel, r.langs], ["E", "E", ["ru", "en"]]); // translate falls back to agent
  r = resolveSettings({ config, env: {}, layers: [normalizeLayer(optsToLayer({ model: "I", langs: "hu" })).layer] }).settings;
  assert.deepEqual([r.agentModel, r.langs], ["I", ["hu"]]);
  assert.throws(() => resolveSettings({ config, profile: "zz", env: {} }), /not defined/);
  assert.ok(resolveSettings({ config: { bogus: 1 }, env: {} }).warnings[0].includes("unknown key"));
  assert.equal(expandHome("~/x", "/h"), "/h/x");
});

test("shell output is quoted and item args are explicit", () => {
  const { settings } = resolveSettings({ config: { models: { agent: "it's" } }, env: {} });
  assert.match(toShell(settings), /MODEL='it'\\''s'/);
  const a = itemArgs(settings, "тема x", { base: "ru" });
  assert.deepEqual(a.slice(0, 3), ["--auto", "--no-open", "-m"]);
  assert.equal(a.at(-1), "тема x");
  assert.ok(a.includes("-l") && a.includes("--translate-model"));
  assert.equal(slugOf("Как работает замок?"), "как-работает-замок");
});

test("summary table marks statuses", () => {
  const t = summaryTable([{ status: "done", sec: 125, tokens: 1000, topic: "a" }, { status: "failed", topic: "b", error: "exit 1" }]);
  assert.match(t, /OK .*2 мин 5 с/);
  assert.match(t, /FAIL .*\[exit 1\]/);
});

test("model ranking: tools, context, RAM, MoE", () => {
  const list = parseOllamaList("NAME ID SIZE MODIFIED\nqwen4:35b-a3b  abc  25 GB  2 days ago\nkev:latest  def  7.0 GB  1 day ago\n");
  assert.deepEqual(list.map((m) => m.name), ["qwen4:35b-a3b", "kev:latest"]);
  assert.equal(list[0].sizeBytes, 25 * GB);
  const show = parseOllamaShow("  Model\n    context length  262144\n\n  Capabilities\n    completion\n    tools\n\n  Parameters\n    num_ctx  16384\n");
  assert.deepEqual([show.tools, show.contextLength, show.maxContext], [true, 16384, 262144]);
  const r = recommend([
    { name: "big-a3b", sizeBytes: 25 * GB, tools: true, contextLength: 131072 },
    { name: "notools", sizeBytes: 7 * GB, tools: false, contextLength: 131072 },
    { name: "huge", sizeBytes: 60 * GB, tools: true, contextLength: 131072 },
    { name: "small-ctx", sizeBytes: 18 * GB, tools: true, contextLength: 16384 },
    { name: "mid", sizeBytes: 9 * GB, tools: true, contextLength: 131072 },
  ], { ramBytes: 64 * GB });
  assert.equal(r.agent.name, "big-a3b");
  assert.equal(r.translate.name, "mid");
  const flags = Object.fromEntries(rankModels([{ name: "huge", sizeBytes: 60 * GB, tools: true, contextLength: 1e5 }, { name: "n", tools: false }], { ramBytes: 64 * GB }).map((m) => [m.name, m.flags]));
  assert.ok(flags.huge.includes("too-big") && flags.n.includes("no-tools"));
});

test("TTS python is auto-detected: venv-tts first, then the older venv-xtts, else the path setup creates", () => {
  const has = (set) => (p) => set.includes(p);
  assert.equal(autoTtsPython("/h", has(["/h/tts-ru/venv-xtts/bin/python"])), "/h/tts-ru/venv-xtts/bin/python");
  assert.equal(autoTtsPython("/h", has(["/h/tts-ru/venv-tts/bin/python", "/h/tts-ru/venv-xtts/bin/python"])), "/h/tts-ru/venv-tts/bin/python");
  assert.equal(autoTtsPython("/h", has([])), "/h/tts-ru/venv-tts/bin/python");
  assert.equal(resolveSettings({ config: { ttsPython: "~/py" }, env: {}, home: "/h" }).settings.ttsPython, "/h/py");
});
