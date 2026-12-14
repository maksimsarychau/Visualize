// Language registry shared by the voice, translation and dictionary scripts.
// Adding a language = one entry here + a normalizer (spoken-*.mjs) + UI strings in src/studio/director.mjs.
//   backend  kokoro = in-process kokoro-js (English); http = the local TTS server (tools/tts-server)
//   voices   default voices, first one is the default of that language
//   decimal  decimal separator used when numbers are filled into translated text
export const LANGS = {
  ru: { label: "Русский", short: "RU", name: "Russian", backend: "http", voices: ["silero-xenia", "silero-eugene"], decimal: "," },
  en: { label: "English", short: "EN", name: "English", backend: "kokoro", voices: ["af_heart", "am_michael"], decimal: "." },
  hu: { label: "Magyar", short: "HU", name: "Hungarian", backend: "http", voices: ["piper-berta", "piper-imre"], decimal: "," },
  zh: { label: "中文", short: "中文", name: "Chinese (Simplified, Mandarin)", backend: "http", voices: ["kokoro-zf_xiaobei", "kokoro-zf_xiaoyi", "kokoro-zm_yunjian"], decimal: ".", pinyin: true },
};

export const VOICE_LABELS = {
  "silero-xenia": "Ксения", "silero-eugene": "Евгений", "silero-aidar": "Айдар", "silero-baya": "Бая", "silero-kseniya": "Ксения 2",
  "piper-ruslan": "Руслан", "piper-irina": "Ирина", "piper-denis": "Денис", "piper-dmitri": "Дмитрий",
  af_heart: "Heart (F)", am_michael: "Michael (M)", af_bella: "Bella (F)", am_fenrir: "Fenrir (M)",
  "piper-berta": "Berta (F)", "piper-anna": "Anna (F)", "piper-imre": "Imre (M)", "say-tunde": "Tünde (F, macOS)",
  "kokoro-zf_xiaoyi": "小艺 Xiaoyi (F)", "kokoro-zf_xiaobei": "小贝 Xiaobei (F)", "kokoro-zf_xiaoni": "小妮 Xiaoni (F)", "kokoro-zf_xiaoxiao": "晓晓 Xiaoxiao (F)",
  "kokoro-zm_yunjian": "云健 Yunjian (M)", "kokoro-zm_yunxi": "云希 Yunxi (M)", "piper-huayan": "华艳 Huayan (F)", "say-tingting": "婷婷 Tingting (F, macOS)", "say-meijia": "美佳 Meijia (F, macOS)",
};

export const langName = (code) => LANGS[code]?.name ?? code;
export const isKnownLang = (code) => Object.hasOwn(LANGS, code);
export const decimalOf = (code) => LANGS[code]?.decimal ?? ".";
