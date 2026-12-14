// Picking a local model: facts about the machine and the installed models -> a ranked suggestion.
// Pure functions (the CLI feeds them `ollama list/show` and the RAM size), so the rules are testable and printed, not magic.
//
// Rules, from what was measured in docs/ollama.md and docs/choosing-a-model.md:
//  - the agent needs tool calling (Claude Code reads/writes files) and a context of at least 64k tokens;
//  - the model file must leave room for the context cache: size <= 65 % of RAM;
//  - mixture-of-experts names ("a3b", "a22b", "moe") run several times faster than a dense model of the same size;
//  - the translator needs less: a smaller/faster model is fine, but a Russian/Chinese/Hungarian-capable one.

export const GB = 1024 ** 3;

export function parseSize(text) {
  const m = String(text ?? "").trim().match(/^([\d.]+)\s*(KB|MB|GB|TB)$/i);
  if (!m) return null;
  return Math.round(Number(m[1]) * { KB: 1024, MB: 1024 ** 2, GB: GB, TB: 1024 ** 4 }[m[2].toUpperCase()]);
}

/** Parse `ollama list` text into [{ name, sizeBytes }]. */
export function parseOllamaList(text) {
  return String(text ?? "").split("\n").slice(1).map((l) => l.trim()).filter(Boolean).map((l) => {
    const cols = l.split(/\s{2,}/);
    return { name: cols[0], sizeBytes: parseSize(cols[2]) };
  }).filter((m) => m.name);
}

/** Parse `ollama show <m>` text into { tools, contextLength, family }. */
export function parseOllamaShow(text) {
  const t = String(text ?? "");
  const max = t.match(/context length\s+(\d+)/i), set = t.match(/^\s*num_ctx\s+(\d+)/im);
  // a Modelfile `PARAMETER num_ctx` is the context actually used by default; the architecture maximum is only an upper bound
  return { tools: /^\s*tools\s*$/im.test(t), contextLength: set ? Number(set[1]) : max ? Number(max[1]) : null, maxContext: max ? Number(max[1]) : null };
}

const isMoe = (name) => /(?:^|[-:_])a\d+b\b|moe/i.test(name);

/** Score and explain every installed model for the agent role. */
export function rankModels(models, { ramBytes, needCtx = 65536 } = {}) {
  return models.map((m) => {
    const why = [], flags = [];
    let score = 50;
    if (m.tools === false) { flags.push("no-tools"); why.push("no tool calling: /visualize cannot run on it"); score = -100; }
    if (m.contextLength && m.contextLength < needCtx) { flags.push("small-ctx"); why.push(`context ${m.contextLength} < ${needCtx}: raise it (OLLAMA_CONTEXT_LENGTH=${needCtx} or a derived model with num_ctx)`); score -= 25; }
    if (m.sizeBytes && ramBytes) {
      const share = m.sizeBytes / ramBytes;
      if (share > 0.65) { flags.push("too-big"); why.push(`${(m.sizeBytes / GB).toFixed(0)} GB is ${(share * 100).toFixed(0)} % of RAM: no room for the context cache`); score -= 40; }
      else if (share < 0.08) { flags.push("tiny"); why.push("very small model: weak at multi-step tool use"); score -= 20; }
      else why.push(`${(m.sizeBytes / GB).toFixed(0)} GB fits (${(share * 100).toFixed(0)} % of RAM)`);
    }
    if (isMoe(m.name)) { score += 15; why.push("mixture-of-experts: fast for its size"); }
    if (/uncensored|abliterated/i.test(m.name)) { score -= 5; why.push("uncensored fine-tune: no benefit for this skill, often weaker at tools"); }
    if (m.sizeBytes) score += Math.min(15, (m.sizeBytes / GB) / 3); // bigger (that still fits) is usually better
    return { ...m, score: Math.round(score), flags, why };
  }).sort((a, b) => b.score - a.score);
}

/** Suggest a profile: best usable model for the agent, a lighter one for translation when available. */
export function recommend(models, opts) {
  const ranked = rankModels(models, opts);
  const usable = ranked.filter((m) => m.score > 0 && !m.flags.includes("no-tools"));
  const agent = usable[0] ?? null;
  const light = usable.filter((m) => m !== agent && m.sizeBytes).sort((a, b) => a.sizeBytes - b.sizeBytes).find((m) => !m.flags.includes("tiny")) ?? null;
  return { ranked, agent, translate: light ?? agent };
}
