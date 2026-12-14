# Deep review, local LLM and Russian voice

Language: English | [Русский](ru/local-russian-voice.md)

Basis: graphify AST graph of the code (294 files, 3,314 nodes, 131 communities; docs, images and videos were not semantically extracted), plus a read of the voice pipeline. **Dependencies are not installed on this machine and nothing was downloaded, so Kokoro, the 3D scenes and `pnpm test` were not run.** The new code was tested only with stubs (14 node:test tests pass).

## Review findings
1. **No language concept anywhere.** `<html lang="en">` is hard-coded in `src/studio/director.mjs:1288`, `src/drawing/page.mjs:120`, `scripts/build.mjs`; UI chrome strings and `voice.json` carry no `lang`. Russian pages would get wrong hyphenation, screen-reader pronunciation and font fallback. *Follow-up:* thread `config.lang` into those templates and check the font stack covers Cyrillic.
2. **Voice code is duplicated.** `scripts/voice.mjs` and `studio-voice.mjs` each carry their own `LETTER` table and WAV encoder, and 10 `examples/*/voice.mjs` are near-copies. Fixes (e.g. the m4a fallback to ffmpeg exists only in `studio-voice.mjs`) do not reach the others.
3. **Word timing is a heuristic.** `voice.mjs` spreads link times over letters with pause weights. Acceptable for Kokoro; for other engines (different pacing) highlight sync will drift. A backend that returns word timestamps should be preferred later.
4. **`voice.json` embeds base64 audio** per step and variant, so it bloats the repo and the HTML; `clipCache` only dedupes within one run.
5. **Shared temp names** in `encodeWavCompact` use `pid-Date.now()-tag`; same-millisecond clips with the same tag could collide. Low risk (sequential loop), fix with `mkdtemp`.
6. **`afconvert` is macOS-only;** `studio-voice.mjs` falls back to ffmpeg then WAV (good), `voice.mjs` goes straight to WAV, giving ~10x larger files on Linux/CI.
7. **Config extraction** (`extractStudioConfigFromHtml`) parses a JSON literal by brace counting; it handles strings correctly but is coupled to the exact `const STUDIO_CONFIG =` text emitted by the director.
8. **Hosted-model assumptions in `SKILL.md`:** the verifier step names Claude `Agent`, Codex `spawn_agent` and Antigravity `invoke_subagent`; a local agent will not have these (see below).
9. Positives: dedicated tests next to code, graph shows no import cycles, voice text stays local, sensitive-file skipping clean.

## What was added (this branch, uncommitted)
- `scripts/lib/tts.mjs` – pluggable TTS backends: `kokoro` (default, unchanged behaviour) and `http` (any OpenAI-compatible `/v1/audio/speech` returning WAV) with a WAV parser.
- `scripts/lib/spoken-ru.mjs` – Russian counterpart of the spoken-text normalizer.
- `scripts/narrate-llm.mjs` – translates narration through a local OpenAI-compatible LLM, verifying that every `[phrase|id]`/`{X}` marker survives (retry, then fail loudly; strips `<think>`).
- `scripts/studio-voice.mjs` – new flags `--lang`, `--backend`, `--tts-url`, `--tts-model`; `lang` written to `voice.json`; cache key includes backend and language.

Usage:
```
ollama pull <model>
node scripts/narrate-llm.mjs steps.json --out steps.ru.json --model <model>          # LLM_URL defaults to Ollama
node scripts/studio-voice.mjs steps.ru.json --out voice.json --lang ru --backend http --tts-url http://127.0.0.1:8880/v1 --voice <speaker>
```

## Local LLM: two levels
- **Text steps (works now):** translation/rewrite via `narrate-llm.mjs`. Suggested starting models on 64 GB Apple Silicon: Qwen3 14B/32B or Gemma 3 27B for Russian quality (unverified here: pick by running a few steps and reading the output).
- **Full agent brain (not verified):** the skill needs reliable tool calling over a long multi-step workflow plus two independent verifier subagents. Local models are the weak link; try Claude Code or Codex pointed at a local OpenAI-compatible endpoint, expect to replace the "separate model family" verifier with a second local model, and treat the first runs as an evaluation.

## Russian TTS: candidates (none tested yet, since downloads were declined)
| Model | Runs in | Notes to verify |
|---|---|---|
| Silero TTS v4/v5 ru | Python/PyTorch | Small, fast, speakers aiya/baya/kseniya/xenia/eugeny, built-in stress; check licence terms (non-commercial restrictions have applied to some releases) |
| Piper ru voices | ONNX/CLI | Very fast, modest naturalness, permissive-ish licences per voice |
| XTTS-v2 | PyTorch | Most natural, voice cloning, slow on MPS, Coqui Public Model License (non-commercial) |
| F5-TTS (ru fine-tunes) | PyTorch/MLX | High quality, needs reference audio, community checkpoints vary |

Recommended evaluation, about an hour once you allow downloads: a venv outside the repo, a ~40-line FastAPI wrapper exposing `/v1/audio/speech` (WAV) for each candidate, then synthesize the same 5 narration steps from `examples/turbofan` (translated) and compare listening quality, real-time factor, stress errors on technical terms and licence. My prior is Silero for default (speed, stress, offline simplicity) and XTTS/F5 as an optional quality tier, but that is a hypothesis, not a result.

## Tested on 2026-12-12 (M5 Max, 64 GB)
- Repo: `pnpm install --frozen-lockfile --ignore-scripts`, `pnpm typecheck` clean, **731/731 tests pass**, `pnpm audit --prod` clean.
- **Piper** (`ru_RU` irina/denis/dmitri/ruslan, medium) via `tools/tts-server/server.py` (OpenAI-compatible, 127.0.0.1 only): about 0.2 s to synthesize an 8 s sentence. Setup: venv outside the repo (`pip install piper-tts`), voices from `rhasspy/piper-voices` on Hugging Face, `TTS_MODELS=<dir> python tools/tts-server/server.py`.
- **Local LLM** (`qwen3.8:27b-mlx` through Ollama): 3 steps translated in about 35 s, all `[phrase|id]` and `{X}` markers preserved. **It also changed a fact** ("40 times ambient pressure" became "40 атмосфер"), so always review translations.
- **Chain:** `narrate-llm.mjs` -> `studio-voice.mjs --lang ru --backend http` produced a valid `voice.json` with 3 AAC clips (7-8.5 s each).
- **Not verified:** how the voices sound (nobody listened), stress and pronunciation of technical terms, Silero/XTTS/F5, running the whole skill through `ollama launch claude`.

## Voice benchmark (2026-12-12, `tools/tts-bench/`)
Same 5 Russian technical sentences through every engine on an M5 Max (CPU). Speed is the real-time factor (synthesis time / audio time). WER/CER come from a Whisper `large-v3-turbo` round trip: they measure whether the words are recognisable, **not** how natural the voice sounds. With about 70 words, one word is 0.014 WER, so small gaps are noise.

| Engine | Voices tested | Speed | Best / worst WER | Weights | Licence |
|---|---|---|---|---|---|
| macOS Milena | 1 | 0.13 | 0.043 | built in | system voice, local use |
| Silero v4 | aidar, baya, kseniya, xenia, eugene | 0.006-0.02 | 0.043 (kseniya) / 0.072 | 40 MB | CC BY-NC-SA, non-commercial (verify) |
| Silero v5 | same five | 0.006 | 0.072 / 0.101 | 145 MB | same |
| Piper medium | irina, denis, dmitri, ruslan | 0.013 | 0.072 (irina) / 0.101 | 63 MB each | per voice model card |
| XTTS-v2 | claribel, gitta, andrew | 0.46 | 0.058 (gitta) / 0.101 | ~1.8 GB | Coqui Public Model License, non-commercial |

Most word errors are shared by every engine (Whisper writes "одному" as "один", "шестисот" as "шестьсот", "бэ" as "б"), so intelligibility is roughly a tie. Real differences: the Piper male voices mishear "турбовентиляторный", and XTTS voices vary the most between speakers.

**Reading of the data:** Silero v4 kseniya and Piper irina are the fast, simple defaults (Piper's ONNX weights also avoid pickle loading, unlike Silero's `.pt` packages); XTTS is about 40x slower and heavier. Naturalness was not measured. Open `~/tts-ru/samples/index.html` and listen before choosing.

Reproduce: `tools/tts-bench/synth.py` (per engine), `score.py`, `report.py`. Silero and XTTS weights are loaded from files downloaded from their official hosts; Silero's `.pt` files are `torch.package` pickles, so only load ones you downloaded yourself from `models.silero.ai`.

## Chosen voices (picked by listening, 2026-12-12)
**Default for `--lang ru` is `silero-xenia`** (backend `http`, server `http://127.0.0.1:8880/v1`); `--voice`, `--tts-url` and `TTS_URL` override it. The finished page can switch between Russian and English and between two voices per language ([ollama.md](ollama.md#one-command-question---page-with-ruen-switcher-voices-and-a-timetoken-summary)). Full command list: [ollama.md](ollama.md#command-cheat-sheet-local-models).

Your three picks: **`silero-xenia`** (female), **`silero-eugene`** and **`piper-ruslan`** (male). Their round-trip WER was in the middle or lower part of the table, but with 5 sentences that gap is a word or two, and you preferred how they sound.

One server serves all of them (`tools/tts-server/server.py`, localhost only, `speed` is ignored for Silero):
```sh
# one-time setup (venv outside the repo)
python3 -m venv ~/tts-ru/venv-silero && ~/tts-ru/venv-silero/bin/pip install torch numpy scipy piper-tts
# expected layout: ~/tts-ru/models/piper/ru_RU-ruslan-medium.onnx(.json) and ~/tts-ru/models/silero/v5_ru.pt
TTS_MODELS=~/tts-ru/models ~/tts-ru/venv-silero/bin/python tools/tts-server/server.py --port 8880

node scripts/studio-voice.mjs steps.ru.json --out voice.json --lang ru \
  --backend http --tts-url http://127.0.0.1:8880/v1 --voice silero-xenia      # or silero-eugene / piper-ruslan
```
Tested end to end on 3 translated steps with each of the three voices (valid `voice.json`, AAC clips of 4.4-7.2 s); the server rejects voice names that are not plain identifiers. Silero's `v5_ru.pt` is a `torch.package` pickle, so use only the copy downloaded from `models.silero.ai`.

## Not done
Server wrappers for Silero/XTTS (only Piper has one); F5-TTS not tested; `lang` in HTML templates; deduplicating `voice.mjs` copies; `pnpm test` / `pnpm typecheck` on the full repo.

## Languages: Russian, English, Hungarian, Chinese (and mixing them)

The page switcher offers four languages; each has its own voices. Chosen after listening (Whisper round trip + ears):

| Language | Voices (first = default) | Engine |
|---|---|---|
| Russian | silero-xenia, silero-eugene | Silero v5 |
| English | af_heart, am_michael | Kokoro (kokoro-js) |
| Hungarian | piper-berta, piper-imre | Piper |
| Chinese | kokoro-zf_xiaobei, kokoro-zf_xiaoyi, kokoro-zm_yunjian | Kokoro-82M zh (python `kokoro` + `misaki[zh]`) |

Benchmark (5 sentences, Whisper large-v3-turbo; Hungarian WER, Chinese CER; small sample, naturalness not measured): Hungarian Piper berta/imre 0.071 (anna 0.186), macOS Tünde 0.071, XTTS gitta 0.043; Chinese Kokoro xiaoyi CER 0.052, yunjian 0.069, xiaobei 0.095, macOS Meijia 0.043, Piper huayan 0.121, XTTS 0.095-0.112. Piper is about 100x faster than real time, Kokoro zh about 13x, XTTS 2x. Extra voices selectable with `--voices` (`say-tunde`, `say-tingting`, `say-meijia` on macOS; `piper-anna`; `kokoro-zf_xiaoni`, `kokoro-zm_yunxi`). Licences: Kokoro is Apache-2.0; check each Piper voice card; XTTS is non-commercial.

Setup (one time): `~/tts-ru/venv-xtts/bin/pip install piper-tts scipy kokoro "misaki[zh]" pypinyin soundfile`; Piper voices `hu_HU-berta-medium`, `hu_HU-imre-medium` (and `zh_CN-huayan-medium`) from `rhasspy/piper-voices` into `~/tts-ru/models/piper/`. The Kokoro zh weights are downloaded once into the Hugging Face cache; afterwards the server runs offline (`HF_HUB_OFFLINE=1`, unless `TTS_ALLOW_DOWNLOAD=1`).

Hungarian and Chinese numbers, units and letters are normalized for speech (`scripts/lib/spoken-hu.mjs`, `spoken-zh.mjs`); Hungarian has no case agreement ("8:1" is read "nyolc per egy").

Commands: `scripts/viz-ru.sh --auto "как работает фильтр Блума"` builds all four languages (`--langs ru,en` for fewer). Time grows with languages: Bloom, 7 steps, 4 languages: about 8 min after the model has built the page (translation 4 min, voices 3 min).

### Mixed-language narration (e.g. Russian explanation + Chinese words)

Write foreign words as `<zh>你好|здравствуйте</zh>` (text before `|` is spoken by the Chinese voice, the part after is the meaning shown to the reader). `viz-ru.sh` tells the model to do this when the topic teaches foreign words. In the page: pinyin with tones above the characters in the subtitle, chips "▶ 你好 nǐ hǎo - здравствуйте" above it, a click repeats the word with the Chinese voice. In other page languages the Chinese stays Chinese and only the meaning is translated. Hungarian works the same with `<hu>szia|привет</hu>`. Pinyin is generated by `pypinyin` through the local TTS server (`POST /v1/pinyin`), no network. Demo: `~/src/visualize/zh-words-demo`. Limits: pinyin of polyphonic characters follows pypinyin's phrase dictionary; tone sandhi is not marked; only the narration and the vocabulary chips are multi-voice, text drawn inside scenes is translated as a whole.
