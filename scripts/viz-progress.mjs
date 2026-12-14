#!/usr/bin/env node
// Turns `claude -p --output-format stream-json --verbose` into a readable step log.
//   claude ... -p --output-format stream-json --verbose "..." | node scripts/viz-progress.mjs
// One numbered line per tool call (what it ran / which file), its outcome, the model's visible text, and a short
// trace of its reasoning. The raw stream should be kept separately (tee) for debugging.
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const T0 = Date.now();
const clock = () => { const s = Math.round((Date.now() - T0) / 1000); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
const flat = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const cut = (v, n) => { const s = flat(v); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

export function describeTool(name, input = {}) {
  const i = input ?? {};
  if (name === "Bash") return cut(i.command, 200);
  if (["Read", "Write", "Edit", "NotebookEdit"].includes(name)) return cut(i.file_path ?? i.notebook_path, 200);
  if (name === "Glob") return cut(i.pattern, 200);
  if (name === "Grep") return cut(`${i.pattern ?? ""} ${i.path ?? ""}`, 200);
  if (name === "Agent" || name === "Task") return cut(i.description ?? i.prompt, 200);
  return cut(JSON.stringify(i), 160);
}

/** Summary of one agent run from its stream-json `result` event (tokens as reported by Claude Code for the local model). */
export function agentStats(ev, state) {
  const u = ev.usage ?? {};
  return {
    kind: "agent",
    model: state.model ?? null,
    sec: Math.round((ev.duration_ms ?? 0) / 1000),
    steps: state.n,
    inputTokens: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
    outputTokens: u.output_tokens ?? 0,
    isError: Boolean(ev.is_error),
  };
}

export function lineFor(ev, state) {
  const out = [];
  if (ev.type === "system" && ev.subtype === "init" && ev.model) state.model = ev.model;
  if (ev.type === "assistant") {
    for (const b of ev.message?.content ?? []) {
      if (b.type === "thinking" && b.thinking) out.push(`  [думает] ${cut(b.thinking, 160)}`);
      else if (b.type === "text" && b.text?.trim()) out.push(`  [модель] ${cut(b.text, 500)}`);
      else if (b.type === "tool_use") { state.n += 1; state.names.set(b.id, state.n); out.push(`[шаг ${state.n}] ${b.name}: ${describeTool(b.name, b.input)}`); }
    }
  } else if (ev.type === "user") {
    for (const b of ev.message?.content ?? []) {
      if (b.type !== "tool_result") continue;
      const body = Array.isArray(b.content) ? b.content.map((c) => c.text ?? "").join(" ") : b.content;
      out.push(`  ${b.is_error ? "[ОШИБКА]" : "[ok]"} шаг ${state.names.get(b.tool_use_id) ?? "?"}: ${cut(body, b.is_error ? 300 : 140)}`);
    }
  } else if (ev.type === "result") {
    out.push(`== ${ev.is_error ? "ЗАВЕРШЕНО С ОШИБКОЙ" : "ГОТОВО"} · шагов: ${state.n} · ${Math.round((ev.duration_ms ?? 0) / 1000)} с ==`);
    if (ev.result) out.push(cut(ev.result, 800));
  }
  return out;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const state = { n: 0, names: new Map(), model: null };
  const outIdx = process.argv.indexOf("--stats-out");
  const statsOut = outIdx > 0 ? process.argv[outIdx + 1] : null;
  createInterface({ input: process.stdin }).on("line", (l) => {
    let ev; try { ev = JSON.parse(l); } catch { if (l.trim()) console.log(`${clock()} ${l}`); return; }
    if (ev.type === "result" && statsOut) writeFileSync(statsOut, JSON.stringify(agentStats(ev, state)));
    for (const s of lineFor(ev, state)) console.log(`${clock()} ${s}`);
  });
}
