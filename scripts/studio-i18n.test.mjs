import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildVoiceFile, dedupeVariants, parseVoiceSpec, translateAll } from "./studio-i18n.mjs";

const clip = (audio, text) => ({ audio, text, duration: 1, type: "audio/mp4" });

describe("studio-i18n", () => {
  it("parses voice specs", () => {
    assert.deepEqual(parseVoiceSpec("ru=a,b;en=c"), { ru: ["a", "b"], en: ["c"] });
    assert.deepEqual(parseVoiceSpec(""), {});
  });
  it("aliases variants with identical clips", () => {
    const a = [clip("x", "t1"), clip("y", "t2")];
    const v = dedupeVariants({ roomy: a, compact: [clip("x", "t1"), clip("y", "t2")], other: [clip("z", "t3")] });
    assert.equal(v.compact, "roomy");
    assert.deepEqual(v.roomy, a);
    assert.ok(Array.isArray(v.other));
  });
  it("builds the v2 file with labels and a valid default voice", () => {
    const f = buildVoiceFile({ defaultLang: "ru", languages: { ru: { default: "silero-xenia", voices: { "silero-xenia": { d: [clip("a", "t")] } } }, en: { default: "nope", voices: { af_heart: { d: [clip("b", "t")] } } } } });
    assert.equal(f.version, 2);
    assert.equal(f.defaultLang, "ru");
    assert.equal(f.languages.ru.label, "Русский");
    assert.equal(f.languages.ru.voices["silero-xenia"].label, "Ксения");
    assert.equal(f.languages.en.default, "af_heart");
  });
  it("translates each unique narration once and keeps the base language as is", async () => {
    let calls = 0;
    const translate = async (t, lang) => { calls++; return `${lang}:${t}`; };
    const vs = { a: [{ narration: "x" }, { narration: "y" }], b: [{ narration: "x" }] };
    const en = await translateAll(vs, { base: "ru", lang: "en", translate });
    assert.deepEqual(en, { a: ["en:x", "en:y"], b: ["en:x"] });
    assert.equal(calls, 2);
    assert.deepEqual(await translateAll(vs, { base: "ru", lang: "ru", translate }), { a: ["x", "y"], b: ["x"] });
    assert.equal(calls, 2);
  });
});
