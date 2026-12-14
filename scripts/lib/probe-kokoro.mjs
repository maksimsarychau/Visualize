// Downloads (first run) and tests the English Kokoro voice used by studio-voice.mjs. Run by scripts/setup-local.sh.
//   node scripts/lib/probe-kokoro.mjs [warm|test]
import { createKokoroTts } from "./tts.mjs";

try {
  const tts = await createKokoroTts();
  if (process.argv[2] === "test") {
    const a = await tts.generate("Hello, this is a test.", { voice: "af_heart" });
    if (!(a.audio.length > 1000)) throw new Error("Kokoro returned almost no audio");
    console.log(`kokoro-js: ${a.audio.length} samples at ${a.sampling_rate} Hz`);
  } else console.log("kokoro-js: model ready");
  process.exitCode = 0;
} catch (e) {
  console.error(`kokoro-js: ${e?.message ?? e}`);
  process.exitCode = 1;
}
