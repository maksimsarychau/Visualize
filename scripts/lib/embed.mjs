// Mixed-language narration: foreign words inside a sentence.
//
//   Слово <zh>你好|здравствуйте</zh> произносится «ни хао».
//
// `<xx>text|gloss</xx>`: `text` is spoken by the voice of language xx (and shown with pinyin for zh), `gloss` is only shown
// (the meaning in the language of the page; the translator translates it, the foreign text stays byte-for-byte).
// Pure functions, no I/O.

const TAG = /<([a-z]{2})>([^<]*)<\/\1>/g;

export const hasEmbeds = (raw) => new RegExp(TAG.source).test(String(raw ?? ""));

/** "Слово <zh>你好|привет</zh> значит" -> [{type:"text",text:"Слово "},{type:"embed",lang:"zh",text:"你好",gloss:"привет"},{type:"text",text:" значит"}] */
export function parseEmbeds(raw) {
  const s = String(raw ?? ""), out = [];
  let last = 0;
  for (const m of s.matchAll(TAG)) {
    if (m.index > last) out.push({ type: "text", text: s.slice(last, m.index) });
    const [text, ...gloss] = m[2].split("|");
    out.push({ type: "embed", lang: m[1], text: text.trim(), gloss: gloss.join("|").trim() });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ type: "text", text: s.slice(last) });
  return out;
}

/** Narration without the tags: foreign text kept in place, gloss dropped. Used when the embed language is the page language. */
export const stripEmbeds = (raw) => String(raw ?? "").replace(TAG, (_, __, body) => body.split("|")[0].trim());

/** Languages embedded in a narration. */
export const embedLangs = (raw) => [...new Set(parseEmbeds(raw).filter((p) => p.type === "embed").map((p) => p.lang))];
