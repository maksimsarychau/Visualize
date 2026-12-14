// Pluggable TTS backends for studio-voice.mjs.
//
// Every backend exposes `generate(text, { voice, speed }) -> { audio: Float32Array, sampling_rate }`,
// the same shape kokoro-js returns, so the clip pipeline (lead/tail padding, fades, AAC encode)
// does not care where the samples came from.
//
//   kokoro  (default)  kokoro-js, in-process, English voices.
//   http               any local OpenAI-compatible `POST /v1/audio/speech` server that can return WAV.
//                      This is how Russian models (Silero, Piper, XTTS-v2, F5-TTS-ru ...) plug in:
//                      they run in Python behind a thin server, the Node side stays dependency-free.

/** Parse a PCM WAV (16-bit int or 32-bit float, any channel count) into mono Float32 samples. */
export function parseWav(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  if (b.length < 44 || b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("TTS server did not return a WAV file (check response_format / server).");
  }
  let pos = 12, fmt = null, data = null;
  while (pos + 8 <= b.length) {
    const id = b.toString("ascii", pos, pos + 4);
    const size = b.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === "fmt ") {
      fmt = { tag: b.readUInt16LE(body), channels: b.readUInt16LE(body + 2), rate: b.readUInt32LE(body + 4), bits: b.readUInt16LE(body + 14) };
    } else if (id === "data") {
      // Streaming servers may write 0 or 0xFFFFFFFF as the size: take the rest of the file.
      const end = size === 0 || size === 0xffffffff || body + size > b.length ? b.length : body + size;
      data = b.subarray(body, end);
      break;
    }
    pos = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error("Malformed WAV: missing fmt or data chunk.");
  const { tag, channels, rate, bits } = fmt;
  const isFloat = tag === 3 || (tag === 0xfffe && bits === 32);
  if (!(tag === 1 || tag === 0xfffe || tag === 3) || !(bits === 16 || (isFloat && bits === 32))) {
    throw new Error(`Unsupported WAV encoding (tag ${tag}, ${bits}-bit). Use 16-bit PCM.`);
  }
  const bytes = bits / 8;
  const frames = Math.floor(data.length / (bytes * channels));
  const out = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const o = (i * channels + c) * bytes;
      sum += isFloat ? data.readFloatLE(o) : data.readInt16LE(o) / 32768;
    }
    out[i] = sum / channels;
  }
  return { audio: out, sampling_rate: rate };
}

/** OpenAI-compatible speech endpoint, e.g. http://127.0.0.1:8880/v1 (base URL, without /audio/speech). */
export function createHttpTts({ url, model = "tts", apiKey = "", timeoutMs = 120_000, fetchImpl = fetch }) {
  if (!url) throw new Error("http TTS backend needs --tts-url (or TTS_URL).");
  const endpoint = `${url.replace(/\/+$/, "")}/audio/speech`;
  return {
    async generate(text, { voice, speed }) {
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({ model, input: text, voice, speed, response_format: "wav" }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`TTS server ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return parseWav(Buffer.from(await res.arrayBuffer()));
    },
    /** Pinyin with tone marks for Chinese text from the local server (/v1/pinyin); null when the server cannot do it. */
    async pinyin(text) {
      try {
        const res = await fetchImpl(`${url.replace(/\/+$/, "")}/pinyin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(30_000) });
        return res.ok ? String((await res.json()).pinyin ?? "") || null : null;
      } catch { return null; }
    },
  };
}

export async function createKokoroTts() {
  let KokoroTTS;
  try {
    ({ KokoroTTS } = await import("kokoro-js"));
  } catch {
    throw new Error("kokoro-js is not installed. Run `pnpm install` in the repo root.");
  }
  return KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });
}

export function createTts(opts) {
  if (opts.backend === "http") {
    return createHttpTts({ url: opts.ttsUrl ?? process.env.TTS_URL, model: opts.ttsModel ?? process.env.TTS_MODEL ?? "tts", apiKey: process.env.TTS_API_KEY ?? "" });
  }
  if (opts.backend === "kokoro" || !opts.backend) return createKokoroTts();
  throw new Error(`Unknown TTS backend "${opts.backend}" (use kokoro or http).`);
}
