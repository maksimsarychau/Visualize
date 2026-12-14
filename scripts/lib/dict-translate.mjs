// Batch-translate short UI strings with a LOCAL OpenAI-compatible LLM (Ollama, LM Studio, ...).
import { parseJsonArray, validTranslation } from "./dict.mjs";

import { langName } from "./langs.mjs";

export function batchMessages(strings, { from, to, context }) {
  return [
    { role: "system", content: [
      `You translate short labels of an interactive technical explainer from ${langName(from)} into ${langName(to)}.`,
      "The user message is a JSON array of strings. Reply with ONLY a JSON array of the same length and order, one translation per input string.",
      "Rules: keep placeholders like {0} and {1} exactly as they are; keep numbers, symbols, formulas and identifiers (O(1), h₁, GET, 24) unchanged; keep Chinese characters and pinyin unchanged when they are the subject being taught;",
      "use the standard technical term; keep labels short, like on a button or a diagram; do not add words or punctuation that the original does not have;",
      context ? `Topic: ${context}` : "",
    ].filter(Boolean).join(" ") },
    { role: "user", content: JSON.stringify(strings) },
  ];
}

async function chat(messages, { url, model, apiKey = "", fetchImpl = fetch, onUsage }) {
  const res = await fetchImpl(`${url.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
    body: JSON.stringify({ model, temperature: 0.1, stream: false, messages }),
    signal: AbortSignal.timeout(600_000),
  });
  if (!res.ok) throw new Error(`LLM server ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  if (onUsage && json?.usage) onUsage(json.usage);
  return String(json?.choices?.[0]?.message?.content ?? "");
}

/** Returns Map(source -> translation) for the strings that got a valid translation; the rest are reported in `failed`. */
export async function translateStrings(strings, { from, to, context = "", batch = 20, retries = 1, ...llm }) {
  const result = new Map(), failed = [];
  const run = async (list) => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      let arr = null;
      // a long batch can outlive the HTTP client's header timeout ("fetch failed"): treat any transport error as a lost attempt
      try { arr = parseJsonArray(await chat(batchMessages(list, { from, to, context }), llm)); } catch (e) { if (list.length === 1 && attempt === retries) throw e; }
      if (arr && arr.length === list.length) return arr;
    }
    return null;
  };
  for (let i = 0; i < strings.length; i += batch) {
    const chunk = strings.slice(i, i + batch);
    let arr = await run(chunk);
    if (!arr) { // the model lost count: fall back to one string per call
      arr = [];
      for (const s of chunk) { const one = await run([s]); arr.push(one ? one[0] : null); }
    }
    chunk.forEach((src, k) => { const out = typeof arr[k] === "string" ? arr[k].trim() : arr[k]; if (validTranslation(src, out)) result.set(src, out); else failed.push(src); });
  }
  return { translations: result, failed };
}
