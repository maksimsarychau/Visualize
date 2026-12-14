import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createHttpTts, parseWav } from "./tts.mjs";
import { normalizeSpokenTextRu } from "./spoken-ru.mjs";

function wav16(samples, rate = 24000, channels = 1) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2 * channels, 28); b.writeUInt16LE(2 * channels, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  return b;
}

describe("parseWav", () => {
  it("decodes 16-bit mono", () => {
    const { audio, sampling_rate } = parseWav(wav16([0, 16384, -32768]));
    assert.equal(sampling_rate, 24000);
    assert.deepEqual([...audio], [0, 0.5, -1]);
  });
  it("downmixes stereo and tolerates a streaming data size of 0", () => {
    const w = wav16([32767, -32768, 16384, 16384], 22050, 2);
    w.writeUInt32LE(0, 40);
    assert.equal(parseWav(w).audio.length, 2);
  });
  it("rejects non-WAV", () => assert.throws(() => parseWav(Buffer.from("not a wav file at all, nope, really not"))));
});

describe("createHttpTts", () => {
  it("posts an OpenAI-style request and returns samples", async () => {
    let seen;
    const fetchImpl = async (url, init) => { seen = { url, body: JSON.parse(init.body) }; return new Response(wav16([0, 8192])); };
    const tts = createHttpTts({ url: "http://x/v1/", fetchImpl });
    const r = await tts.generate("привет", { voice: "xenia", speed: 1 });
    assert.equal(seen.url, "http://x/v1/audio/speech");
    assert.equal(seen.body.input, "привет");
    assert.equal(seen.body.response_format, "wav");
    assert.equal(r.audio.length, 2);
  });
  it("surfaces server errors", async () => {
    const tts = createHttpTts({ url: "http://x/v1", fetchImpl: async () => new Response("boom", { status: 500 }) });
    await assert.rejects(tts.generate("a", {}), /500/);
  });
});

describe("normalizeSpokenTextRu", () => {
  it("reads notation as Russian words", () => {
    assert.equal(normalizeSpokenTextRu("Поиск за O(n^2), соотношение 8:1."), "Поиск за о большое от n в квадрате, соотношение 8 к 1.");
    assert.equal(normalizeSpokenTextRu("Точка {A} и [B|pt-b] на 5 mm."), "Точка а и би на 5 миллиметров.");
    assert.equal(normalizeSpokenTextRu("Время 12:30:45 и 26× быстрее"), "Время 12:30:45 и 26 раз быстрее");
  });
});
