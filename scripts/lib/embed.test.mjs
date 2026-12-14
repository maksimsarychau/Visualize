import test from "node:test";
import assert from "node:assert/strict";
import { embedLangs, hasEmbeds, parseEmbeds, stripEmbeds } from "./embed.mjs";
import { spellHu, normalizeSpokenTextHu } from "./spoken-hu.mjs";
import { normalizeSpokenTextZh } from "./spoken-zh.mjs";
import { markersOf, sameMarkers, phrasesTranslated } from "../narrate-llm.mjs";
import { translatable } from "./dict.mjs";
import { LANGS, decimalOf } from "./langs.mjs";
import { resample, synthesizeClip, spokenFor } from "../studio-voice.mjs";

test("parseEmbeds splits text and foreign words with glosses", () => {
  const p = parseEmbeds("Слово <zh>你好|здравствуйте</zh> значит привет, а <zh>谢谢</zh> — спасибо.");
  assert.deepEqual(p.map((x) => x.type), ["text", "embed", "text", "embed", "text"]);
  assert.deepEqual(p[1], { type: "embed", lang: "zh", text: "你好", gloss: "здравствуйте" });
  assert.equal(p[3].gloss, "");
  assert.ok(hasEmbeds("a <zh>你</zh>") && !hasEmbeds("a [b|c] {X}"));
  assert.deepEqual(embedLangs("<zh>你</zh> <hu>szia</hu> <zh>好</zh>"), ["zh", "hu"]);
  assert.equal(stripEmbeds("Слово <zh>你好|привет</zh> тут"), "Слово 你好 тут");
});

test("translator must keep embedded foreign text but may change the gloss", () => {
  const src = "Слово <zh>你好|привет</zh> и [бит|b1].";
  assert.ok(sameMarkers(src, "The word <zh>你好|hello</zh> and [bit|b1]."));
  assert.ok(!sameMarkers(src, "The word <zh>你们好|hello</zh> and [bit|b1]."));
  assert.ok(!sameMarkers(src, "The word and [bit|b1]."));
  assert.ok(markersOf(src).includes("embed:zh:你好"));
  assert.ok(phrasesTranslated("[bit|b1]", "[比特|b1]", "zh") && !phrasesTranslated("[bit|b1]", "[bit|b1]", "zh"));
});

test("Hungarian numerals", () => {
  const w = (n) => spellHu(n);
  assert.deepEqual([0, 2, 12, 22, 100, 1234, 2000, 21000].map(w), ["nulla", "kettő", "tizenkettő", "huszonkettő", "száz", "ezerkétszázharmincnégy", "kétezer", "huszonegyezer"]);
  assert.equal(normalizeSpokenTextHu("40 mm, 8:1, 1,5 %"), "negyven milliméter, nyolc per egy, egy egész öt százalék");
  assert.equal(normalizeSpokenTextHu("pont [A|a1]"), "pont á");
});

test("Chinese spoken text", () => {
  assert.equal(normalizeSpokenTextZh("比例 8:1, 600 °C, 25%"), "比例 8比1, 600摄氏度, 百分之25");
  assert.equal(normalizeSpokenTextZh("{A}点"), "诶点");
  assert.equal(spokenFor("zh", "看 <zh>你好|x</zh>"), "看 你好");
});

test("dictionary keeps Chinese-only strings out of translation; registry decimals", () => {
  assert.deepEqual(translatable(["你好", "Слово", "你好 привет"]), ["Слово", "你好 привет"]);
  assert.equal(decimalOf("hu"), ",");
  assert.equal(decimalOf("zh"), ".");
  assert.deepEqual(Object.keys(LANGS), ["ru", "en", "hu", "zh"]);
  assert.equal(LANGS.zh.voices[0], "kokoro-zf_xiaobei");
});

test("resample changes length by the rate ratio", () => {
  const x = Float32Array.from({ length: 2400 }, (_, i) => Math.sin(i / 10));
  assert.equal(resample(x, 24000, 48000).length, 4800);
  assert.equal(resample(x, 24000, 24000), x);
});

test("mixed clip: embedded word is voiced by its own TTS, parts and words are returned", async () => {
  const calls = [];
  const fake = (rate, tag, pinyin) => ({
    async generate(text, o) { calls.push([tag, text, o.voice]); return { audio: new Float32Array(rate / 2).fill(0.1), sampling_rate: rate }; },
    ...(pinyin ? { async pinyin(t) { return t === "你好" ? "nǐ hǎo" : null; } } : {}),
  });
  const clip = await synthesizeClip(fake(48000, "main"), "Слово <zh>你好|здравствуйте</zh> значит привет.", {
    voice: "silero-xenia", speed: 1, tag: "t", lang: "ru",
    embed: { ttsFor: (l) => (l === "zh" ? fake(24000, "zh", true) : null), voiceFor: () => "kokoro-zf_xiaobei" },
  });
  assert.deepEqual(calls.map((c) => c[0]), ["main", "zh", "main"]);
  assert.equal(calls[1][2], "kokoro-zf_xiaobei");
  assert.equal(clip.text, "Слово 你好 значит привет.");
  assert.equal(clip.words.length, 1);
  assert.equal(clip.words[0].pinyin, "nǐ hǎo");
  assert.equal(clip.words[0].gloss, "здравствуйте");
  assert.ok(clip.words[0].audio.length > 100);
  assert.deepEqual(clip.parts.map((p) => (typeof p === "string" ? "s" : "w")), ["s", "w", "s"]);
  assert.ok(clip.duration > 1.5);
});

test("embed in the page language is just text; without an embed context tags are stripped", async () => {
  const main = { async generate(t) { main.last = t; return { audio: new Float32Array(1000), sampling_rate: 24000 }; } };
  const c1 = await synthesizeClip(main, "你好 <zh>世界|мир</zh>", { voice: "v", speed: 1, tag: "a", lang: "zh", embed: { ttsFor: () => null, voiceFor: () => "x" } });
  assert.equal(c1.words ?? undefined, undefined);
  assert.equal(main.last, "你好 世界");
  const c2 = await synthesizeClip(main, "Слово <zh>你好|привет</zh>.", { voice: "v", speed: 1, tag: "b", lang: "ru" });
  assert.equal(c2.text, "Слово 你好.");
});
