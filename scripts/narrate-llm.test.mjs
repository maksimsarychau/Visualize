import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { markersOf, phrasesTranslated, sameMarkers, translateOne } from "./narrate-llm.mjs";

const reply = (content) => async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

describe("narrate-llm", () => {
  it("compares markers by ids, not by phrase", () => {
    assert.deepEqual(markersOf("[ротор|rotor] и {A}"), ["brace:A", "link:rotor"]);
    assert.ok(sameMarkers("the [rotor|rotor] spins", "[ротор|rotor] вращается"));
    assert.ok(!sameMarkers("the [rotor|rotor] spins", "ротор вращается"));
  });
  it("strips <think> blocks and returns a valid translation", async () => {
    const out = await translateOne("the [rotor|rotor] spins", { lang: "ru", url: "http://x/v1", model: "m", fetchImpl: reply("<think>hmm</think>[ротор|rotor] вращается") });
    assert.equal(out, "[ротор|rotor] вращается");
  });
  it("rejects a Russian output that leaves a linked phrase in English", () => {
    assert.ok(!phrasesTranslated("the [compressor|hpc] spins", "[compressor|hpc] вращается", "ru"));
    assert.ok(phrasesTranslated("the [compressor|hpc] spins", "[компрессор|hpc] вращается", "ru"));
    assert.ok(phrasesTranslated("the [CPU|cpu] spins", "[CPU|cpu] вращается", "ru"));
    assert.ok(phrasesTranslated("the [compressor|hpc] spins", "[compressor|hpc] spins", "en"));
  });
  it("retries then fails loudly when markers are lost", async () => {
    let n = 0;
    const fetchImpl = async () => { n++; return new Response(JSON.stringify({ choices: [{ message: { content: "ротор вращается" } }] })); };
    await assert.rejects(translateOne("[a|b]", { lang: "ru", url: "http://x/v1", model: "m", fetchImpl }), /markers/);
    assert.equal(n, 3);
  });
});
