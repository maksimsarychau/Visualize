import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fmtDuration, injectStats, summaryText, totalsOf } from "./studio-stats.mjs";
import { agentStats } from "./viz-progress.mjs";

describe("studio-stats", () => {
  const stats = { runs: [
    { wallSec: 600, agent: { sec: 580, steps: 40, inputTokens: 100000, outputTokens: 5000, model: "qwen4:35b-a3b" } },
    { wallSec: 120, agent: { sec: 60, steps: 5, inputTokens: 20000, outputTokens: 800 }, translate: { sec: 30, promptTokens: 900, completionTokens: 400, model: "qwen4:35b-a3b" }, voice: { sec: 25, clips: 28 } },
  ] };
  it("sums time and tokens across runs", () => {
    const t = totalsOf(stats);
    assert.equal(t.totalSec, 720);
    assert.equal(t.inputTokens, 120900);
    assert.equal(t.outputTokens, 6200);
    assert.equal(t.steps, 45);
    assert.equal(t.voiceSec, 25);
    assert.equal(t.model, "qwen4:35b-a3b");
  });
  it("counts the page-dictionary translation too", () => {
    const t = totalsOf({ runs: [{ wallSec: 100, dict: { sec: 40, promptTokens: 1000, completionTokens: 3000 }, dictModel: "m" }] });
    assert.equal(t.translateSec, 40);
    assert.equal(t.inputTokens, 1000);
    assert.equal(t.outputTokens, 3000);
    assert.equal(t.model, "m");
  });
  it("formats durations", () => {
    assert.equal(fmtDuration(42), "42 с");
    assert.equal(fmtDuration(125), "2 мин 5 с");
    assert.equal(fmtDuration(3900), "1 ч 5 мин");
  });
  it("injects totals into the page and escapes angle brackets", () => {
    const html = 'x<script type="application/json" id="viz-stats">null</script>y';
    const out = injectStats(html, { ...totalsOf(stats), model: "a</script><b" });
    assert.match(out, /"totalSec":720/);
    assert.ok(!out.includes("</script><b"));
    assert.equal(injectStats("<html></html>", totalsOf(stats)), null);
  });
  it("prints a summary with the headline numbers", () => {
    const s = summaryText(totalsOf(stats), stats.runs[1]);
    assert.match(s, /Всего времени: 12 мин 0 с/);
    assert.match(s, /Токены всего:/);
  });
  it("reads agent usage from a stream-json result event", () => {
    const r = agentStats({ duration_ms: 90500, usage: { input_tokens: 700, cache_read_input_tokens: 25000, cache_creation_input_tokens: 300, output_tokens: 140 }, is_error: false }, { n: 7, model: "m" });
    assert.deepEqual(r, { kind: "agent", model: "m", sec: 91, steps: 7, inputTokens: 26000, outputTokens: 140, isError: false });
  });
});
