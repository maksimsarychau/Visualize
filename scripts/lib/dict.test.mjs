import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyCase, buildEntries, fillTemplate, parseJsonArray, templateOf, translatable, validTranslation } from "./dict.mjs";
import { translateStrings } from "./dict-translate.mjs";
import { injectJsonBlock } from "./inject.mjs";

describe("dict helpers", () => {
  it("templates numbers and refills them per language", () => {
    const { tpl, nums } = templateOf("Заполнено 10/24, ошибка 1,5%");
    assert.equal(tpl, "Заполнено {0}/{1}, ошибка {2}%");
    assert.deepEqual(nums, ["10", "24", "1,5"]);
    assert.equal(fillTemplate("Filled {0}/{1}, error {2}%", nums, "en"), "Filled 10/24, error 1.5%");
    assert.equal(fillTemplate("Заполнено {0}", ["1.5"], "ru"), "Заполнено 1,5");
  });
  it("keeps capitals for capitalised sources only", () => {
    assert.equal(applyCase("БИТОВЫЙ МАССИВ", "Bit array"), "BIT ARRAY");
    assert.equal(applyCase("Битовый массив", "Bit array"), "Bit array");
    assert.equal(applyCase("h₁", "h1"), "h1");
  });
  it("validates translations by placeholders and size", () => {
    assert.ok(validTranslation("{0} бита", "{0} bits"));
    assert.ok(!validTranslation("{0} бита", "bits"));
    assert.ok(!validTranslation("кот", ""));
    assert.ok(!validTranslation("кот", "x".repeat(200)));
  });
  it("parses arrays out of chatty replies", () => {
    assert.deepEqual(parseJsonArray('<think>x</think>```json\n["a","b"]\n```'), ["a", "b"]);
    assert.equal(parseJsonArray("no array"), null);
  });
  it("selects translatable templates and skips UI-owned strings", () => {
    const t = translatable(["Кот", "кот ", "24", "Звук", "10/24", "Бит 5", "—"], ["Звук"]);
    assert.deepEqual(t, ["Кот", "кот", "Бит {0}"]);
  });
  it("builds entries and drops untranslated templates", () => {
    const e = buildEntries("ru", ["БИТ", "кот", "х"], { en: new Map([["БИТ", "bit"], ["кот", "cat"]]) });
    assert.deepEqual(e, [{ ru: "БИТ", en: "BIT" }, { ru: "кот", en: "cat" }]);
  });
  it("injects JSON safely into a page block", () => {
    const out = injectJsonBlock('a<script type="application/json" id="viz-dict">null</script>b', "viz-dict", { x: "</script><b" });
    assert.ok(out.includes('"x":"\\u003c/script>\\u003cb"'));
    assert.equal(injectJsonBlock("<html></html>", "viz-dict", {}), null);
  });
});

describe("translateStrings", () => {
  const reply = (content) => async () => new Response(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));
  it("translates a batch and counts usage", async () => {
    let used = 0;
    const r = await translateStrings(["кот", "{0} бита"], { from: "ru", to: "en", url: "http://x/v1", model: "m", fetchImpl: reply('["cat","{0} bits"]'), onUsage: (u) => { used += u.prompt_tokens; } });
    assert.equal(r.translations.get("кот"), "cat");
    assert.equal(r.translations.get("{0} бита"), "{0} bits");
    assert.equal(used, 10);
  });
  it("falls back to single calls when the model loses count, and reports failures", async () => {
    const replies = ['["only one"]', '["cat"]', '["cat"]', '["??"]', '["??"]'];
    let i = 0;
    const fetchImpl = async () => new Response(JSON.stringify({ choices: [{ message: { content: replies[Math.min(i++, replies.length - 1)] } }] }));
    const r = await translateStrings(["кот", "{0} бит"], { from: "ru", to: "en", url: "http://x/v1", model: "m", fetchImpl });
    assert.equal(r.translations.get("кот"), "cat");
    assert.deepEqual(r.failed, ["{0} бит"]); // "??" lacks the placeholder
  });
});
