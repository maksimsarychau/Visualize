# Running Visualize fully locally with Ollama

Language: English | [Русский](ru/ollama.md)

Everything can run on your machine: the agent (Claude Code or Codex driven by an Ollama model), the narration translation (a local LLM) and the voice (Kokoro for English, a local server for Russian). Nothing in this guide sends your prompt or narration to a hosted service.

> Status: the Ollama launch steps come from the Ollama docs (checked 2026-12-12). The Visualize-side scripts are unit-tested with stubs. Full `/visualize` runs were done on `qwen4:35b-a3b` only (Bloom filter, a Chinese-for-kids lesson); other models have just the short tests below. Quality depends heavily on the model: see [choosing-a-model.md](choosing-a-model.md). Several topics in a row and the catalog page: [batch-and-catalog.md](batch-and-catalog.md).

## 0. Prerequisites
- Node 24+, `npm install` in the skill folder (see the README install section).
- Ollama installed and running (`ollama serve`, or the desktop app).
- A **context window of at least 64k**, which both the Claude Code and Codex integrations require. Set it before starting the server:
  ```sh
  OLLAMA_CONTEXT_LENGTH=65536 ollama serve
  ```
  If Ollama runs as an app/service, set the variable in its environment and restart it.

## 1. Use the skill from Claude Code on an Ollama model
Install the skill as in the README (`~/.claude/skills/visualize`), then:

```sh
ollama pull qwen3-coder          # any tool-capable model, see "Choosing a model"
ollama launch claude             # quickest: picks the model and sets everything up
```
Or by hand:
```sh
export ANTHROPIC_AUTH_TOKEN=ollama
export ANTHROPIC_API_KEY=""
export ANTHROPIC_BASE_URL=http://localhost:11434
claude --model qwen3-coder
```
Inside the session run `/status` to confirm the base URL, then `/visualize explain how a V6 engine works`. Claude settings files can override these variables; check them if the connection fails.

### Shortcut: `scripts/viz-claude.sh`
```sh
scripts/viz-claude.sh --install-skill                      # once: symlinks this repo to ~/.claude/skills/visualize
scripts/viz-claude.sh "explain how a V6 engine works"      # interactive Claude Code on your Ollama model
scripts/viz-claude.sh -m qwen3-coder:30b "how a lock works"
scripts/viz-claude.sh -p "how a bloom filter works"        # one-shot, non-interactive
```
It checks that Ollama is running, the model is pulled, the skill is installed and dependencies exist, then calls `ollama launch claude --model <model>`. Default model: `$VIZ_MODEL` or `qwen4:35b-a3b`. It does not set the context window: start Ollama with `OLLAMA_CONTEXT_LENGTH=65536`. Its checks and error messages were tested; **the actual launch has not been run.**

## 2. Use the skill from Codex on an Ollama model
Install the skill into `~/.agents/skills/visualize`, then:
```sh
ollama launch codex          # or: codex --oss -m <model>
```
Use `$visualize ...` in Codex. A persistent profile is documented at https://docs.ollama.com/integrations/codex.

## 3. Differences from a hosted model that matter for this skill
- **Verifier subagents.** `SKILL.md` Step 4 asks for two read-only fresh-context verifiers "on a separate model family when available". With Ollama every subagent uses the same local model, so the independence is weaker. If you have memory for it, run the verifiers on a second, different local model, or review `verify` output yourself.
- **Long multi-step workflow.** The pipeline is dozens of tool calls (scene, sim model, headless Chrome QA, review). Small models lose the thread; expect retries and keep sessions short.
- **No hosted web search** in this setup; give the agent the facts or documents it needs.
- Headless Chrome QA still needs Google Chrome/Chromium locally.

## 4. Narration with a local LLM (works independently of the agent)
Draft or translate narration without leaving your machine:
```sh
node scripts/narrate-llm.mjs steps.json --out steps.ru.json --lang ru --model qwen3:14b
# defaults: --url http://127.0.0.1:11434/v1 (Ollama). Env: LLM_URL, LLM_MODEL, LLM_API_KEY
```
The script keeps every `[phrase|id]` and `{X}` marker intact, retrying and then failing if the model drops one. Review the Russian text yourself; a local model can mistranslate technical terms.

## 5. Voice
- **English:** unchanged, offline Kokoro (`node scripts/studio-voice.mjs --from-html dist/page.html --out voice.json`).
- **Russian:** Kokoro has no Russian voice. Run a local TTS server that exposes an OpenAI-compatible `POST /v1/audio/speech` returning WAV, then:
  ```sh
  node scripts/studio-voice.mjs steps.ru.json --out voice.json \
    --lang ru --backend http --tts-url http://127.0.0.1:8880/v1 --voice <speaker>
  ```
  Ollama does not serve speech models, so this server is separate. Candidate models and the evaluation plan are in [local-russian-voice.md](local-russian-voice.md). The repo ships one: `tools/tts-server/server.py` (Piper, Silero, Kokoro Chinese, localhost only; voices and benchmark in [local-russian-voice.md](local-russian-voice.md)); `scripts/viz-ru.sh` starts and stops it for you.

## 6. End-to-end offline recipe
1. `OLLAMA_CONTEXT_LENGTH=65536 ollama serve`
2. `ollama launch claude`, then `/visualize <topic>` produces `dist/<slug>.html` with English narration.
3. Extract/export the steps, translate with `narrate-llm.mjs --lang ru`.
4. Start your local Russian TTS server and run `studio-voice.mjs --lang ru --backend http ...`.
5. Rebuild the page with the new `voice.json`.

Steps 3-5 can be done by hand as above, but `scripts/viz-ru.sh` now does them all in one command (translation, every voice, rebuild, page-text dictionary, browser check): see [usage.md](usage.md).

## Choosing a model
Measured on 2026-12-12 on an M5 Max (64 GB) with Ollama 0.40.22 and Claude Code. Test A: translate 3 narration steps to Russian with `narrate-llm.mjs`. Test B: Claude Code through Ollama, with the Read tool, asked to return the first line of `CLAUDE.md`. **Neither test is a full `/visualize` run**, so these say nothing yet about how well a model handles the whole skill.

| Model | Size / quant / runner | Tools | Context Ollama used | A: time, quality | B: Claude Code |
|---|---|---|---|---|---|
| `qwen4:35b-a3b` | 56.8B MoE, nvfp4, MLX | yes | 131072 | 18 s. Kept all markers and the "40x" fact, O(1) and 8:1 intact. **Best of the three.** | worked, 32 s |
| `qwen3.8:27b-mlx` | 27.8B, nvfp4, MLX | yes | 262144 max | 49 s. Wrote "40 атмосфер" (changed the fact) and duplicated a word ("Компрессор [компрессор|hpc]") | worked, 34 s |
| `qwen4-uncensored:iq4_xs` | 56.4B, IQ4_XS, llama.cpp | yes | **16384 (Modelfile default, too small)** | 17 s. Left `[compressor|hpc]` in English and mistranslated "core" as "сердечник" | worked, 19 s (small prompt only) |

Notes:
- `qwen4-uncensored` runs with a 16k window because its Modelfile sets `num_ctx 16384`. The skill needs 64k or more. Either start Ollama with `OLLAMA_CONTEXT_LENGTH=65536`, or make a derived copy (shares the weights; **not tested here**): `printf 'FROM qwen4-uncensored:iq4_xs\nPARAMETER num_ctx 65536\n' > /tmp/Modelfile && ollama create qwen4-uncensored-64k -f /tmp/Modelfile`.
- Claude Code prints "doesn't recognize the model ... assumes a context window of 1m tokens" for every Ollama model. It still works, but it will not compact the conversation at the model's real window. See https://code.claude.com/docs/en/model-config for how to set the window.
- `narrate-llm.mjs` now rejects (and retries) a Russian output whose linked phrase stayed in English. This came from the `qwen4-uncensored` result.
- Recommendation from this data only: `qwen4:35b-a3b` for translation and as the agent; try `qwen3.8:27b-mlx` as a second model for the verifier steps; use the uncensored build only with a larger context and review its text.

## Troubleshooting
- *Agent ignores the skill or loops:* model too small or context truncated; raise `OLLAMA_CONTEXT_LENGTH`, try a larger model.
- *`401`/connection refused from Claude Code:* check `ANTHROPIC_BASE_URL` has no `/v1` suffix and `/status` shows it.
- *`narrate-llm` "changed the markers":* lower temperature is already used; try a bigger model or translate that step by hand.
- *`TTS server ... did not return a WAV`:* make sure the server honours `response_format: "wav"`.

## Security and privacy notes (static audit, 2026-12-12)
A read-through and grep audit of the repo's own code found no credential reading, no telemetry, no obfuscated or minified-payload code, no `shell: true`/`sh -c` execution, no tracked binaries, no install/postinstall hooks (`pnpm-workspace.yaml` also blocks `onnxruntime-node`, `sharp` and `protobufjs` build scripts), and no remote scripts, fonts or fetches in the generated HTML. This is not a guarantee: the dependency tree was not scanned (`npm audit` needs a network and installed packages) and the video/image assets were not inspected.

The only places where data can leave your machine:
- `npm install` downloads packages from the npm registry; the first Kokoro run downloads the model weights from Hugging Face (about 90 MB). After that, narration runs offline.
- `scripts/publish.mjs` (`/visualize publish`) uploads a built lesson, and optionally your prompt, as a **public pull request** to `Aaryan1524/Visualize` using your `gh` login. It only runs when you ask, and `--dry-run` shows the result first.
- `narrate-llm.mjs` and `studio-voice.mjs --backend http` talk only to the URL you configure (default `127.0.0.1`). Keep it on loopback if the narration is private.
- Headless Chrome is launched with `--allow-file-access-from-files`, so only open pages you built yourself in those checks.
- `new Function(...)` in `src/studio/director.mjs` and `scripts/check-studio.mjs` evaluates expressions embedded in a studio page's own config. Treat a `.html` page from an untrusted source like any other untrusted web page.

## Command cheat sheet (local models)

### Ollama
```sh
ollama list                                   # installed models
ollama show qwen4:35b-a3b                     # architecture, context length, capabilities (need "tools"), default params
ollama ps                                     # what is loaded now, its context window and how long it stays
ollama run qwen4:35b-a3b                      # plain chat only: no tools, no skills, so /visualize does not work here
ollama stop qwen4:35b-a3b                     # unload from memory
OLLAMA_CONTEXT_LENGTH=65536 ollama serve      # server with a 64k default window (if you run it by hand, not as the app)
curl -s localhost:11434/api/version           # is the server up
```

### One command: question -> page with RU/EN switcher, voices, and a time/token summary
```sh
scripts/viz-ru.sh --auto "как работает фильтр Блума"     # live step log; the base language follows the question (ru here)
scripts/viz-ru.sh --auto "how a lock works"              # English question -> English base, Russian is added by translation
scripts/viz-ru.sh "как работает замок"                   # interactive session (asks before each action; agent tokens not collected)
scripts/viz-ru.sh --auto --continue                      # resume the last session after a timeout, then finish the page
scripts/viz-ru.sh --finish ~/src/visualize/bloom-filter  # no agent: redo translation + voices + stats for an existing project
scripts/viz-ru.sh -m qwen3.8:27b-mlx -l ru --voices "ru=silero-eugene,piper-ruslan;en=am_michael" "..."
```
Options: `-m` model (default `$VIZ_MODEL` or `qwen4:35b-a3b`), `-o` output base folder (default `~/src/visualize`), `-l ru|en` base language, `--voices`, `--no-i18n` (agent only), `--no-open`.

What it does, in order:
1. Claude Code on your Ollama model builds the page in the base language (`/visualize` + Russian/English instructions; it is told to skip the voice step and not to translate the player's buttons).
2. `scripts/studio-i18n.mjs`: a local LLM translates the narration into the other language (markers kept, retried if a marker or a linked phrase is lost).
3. Every voice reads every step: Russian `silero-xenia`, `silero-eugene` (via `tools/tts-server`, started and stopped by the script), English `af_heart`, `am_michael` (offline Kokoro). Defaults can be changed with `--voices`. Variants with identical clips are stored once.
4. The page is rebuilt with the new `voice.json` (v2). Then `scripts/studio-dict.mjs` opens it in headless Chrome, visits every variant and step (Tune and Challenge panels open), collects every visible string (tiles, diagram labels, callouts, telemetry, step names, challenge text, tooltips), translates them in batches with the local LLM and writes the dictionary into the page. Finally `scripts/studio-stats.mjs` writes total time and tokens into the page and into `<project>/stats.json`.
5. `scripts/check-i18n.mjs` opens the page in headless Chrome and checks the switcher: labels, subtitles, voice list, audio changes with the voice, and **completeness**: after switching to English no Cyrillic may remain anywhere (all variants and steps, the player's own labels included), and switching back must restore the original text exactly.
6. The summary is printed (and shown inside the page, under the title, in the selected language).

In the page: a `RU | EN` switch and a voice dropdown at the top right. Switching changes **all visible text**: the voice, the subtitles, the player's labels (Play/Pause, Sound, Dark/Light, Tune, Challenge, Now you try...) and the scene's own text (title, step names, tiles, diagram labels, callouts, telemetry, challenge prompts, tooltips). The choice is remembered in the browser. A page of 7 steps with 4 voices is about 3.7 MB.

How the scene text is translated: scene code is written by the model with literal strings, so the player keeps a dictionary (`<script id="viz-dict">`) and swaps text nodes and `title`/`aria-label` attributes, also for text the scene draws later (a MutationObserver). Numbers are templated (`{0} bits`), so live values from the sliders keep working, and capitals are kept (`БИТОВЫЙ МАССИВ` -> `BIT ARRAY`). Limits, honestly: a string that never appears while the harvester walks the steps and variants (for example a message that only shows for an unusual slider value) stays in the original language; text drawn into a canvas instead of the DOM cannot be swapped; short labels are translated by a local LLM without seeing the picture, so check them. The harvester reports strings the model could not translate.

Time and tokens: time is real elapsed time (waiting included), summed over runs of the same project. Tokens are what the runtime reported: Claude Code's usage for the agent (input includes cached reads) and Ollama's usage for translation. Voice synthesis uses no LLM tokens. The summary looks like:
```
==== Итог создания ====
Всего времени: 47 мин 12 с (запусков: 2)
  агент (модель строит страницу): 44 мин 30 с, шагов: 112
  перевод локальной моделью (реплики и все надписи страницы): 1 мин 3 с
  озвучка (все языки и голоса): 1 мин 8 с
Токены всего: 1 204 330 (ввод 1 190 000, вывод 14 330)
```

Tested here: the whole post-agent part on the real Bloom-filter page (narration + 58 page strings translated by `qwen4:35b-a3b`, 4 voices, dictionary, rebuild, stats, Chrome check; 2 min 36 s; 87 strings in RU and 113 in EN, 0 Cyrillic left in English, text restored after switching back), the stats flow with a replayed agent stream, and the switcher in headless Chrome. **A complete agent run with the new instructions (skip voice, no chrome translation) was not repeated**; the previous run took about 70 minutes and 67+ steps on `qwen4:35b-a3b`. Caveats: the first-language narration is whatever the model wrote; the second is an LLM translation, so read it. The Bloom page's stats cover only the translation and voice steps, because its agent run happened before accounting existed.

### Run /visualize on a local model (agent = Claude Code on Ollama)
```sh
scripts/viz-claude.sh --install-skill                                   # once
scripts/viz-claude.sh "explain how a V6 engine works"                   # default model qwen4:35b-a3b
scripts/viz-claude.sh -m qwen3.8:27b-mlx "how a lock works"
scripts/viz-claude.sh -m qwen4-uncensored:iq4_xs "how a lock works"     # raise its context first (see above)
scripts/viz-claude.sh -p "how a bloom filter works"                     # one-shot, non-interactive
VIZ_MODEL=qwen3.8:27b-mlx scripts/viz-claude.sh "how DNS works"         # model through an env var

# what viz-claude.sh calls (Ollama's own launcher):
ollama launch claude --model qwen4:35b-a3b
ollama launch claude --model qwen4:35b-a3b --yes -- -p "/visualize explain how a turbofan works"

# manual, no launcher, per-process env only (this is what I tested with a Read-tool prompt)
ANTHROPIC_BASE_URL=http://localhost:11434 ANTHROPIC_AUTH_TOKEN=ollama ANTHROPIC_API_KEY="" \
  claude --model qwen4:35b-a3b
```
Inside the session: `/status` shows the endpoint, then `/visualize <topic>`.

### Narration translation with a local LLM
```sh
node scripts/narrate-llm.mjs steps.json --out steps.ru.json --lang ru --model qwen4:35b-a3b
LLM_MODEL=qwen4:35b-a3b node scripts/narrate-llm.mjs steps.json --out steps.ru.json     # model via env
LLM_URL=http://127.0.0.1:1234/v1 ...                                                    # another OpenAI-compatible server (LM Studio)
```
Always read the Russian text: models still change facts and terms.

### Russian voice (default `silero-xenia`)
```sh
# 1. start the local TTS server (Piper + Silero v5, localhost only)
TTS_MODELS=~/tts-ru/models ~/tts-ru/venv-silero/bin/python tools/tts-server/server.py --port 8880
curl -s localhost:8880/health                                 # lists voices

# 2. synthesize (defaults for --lang ru: backend http, server http://127.0.0.1:8880/v1, voice silero-xenia)
node scripts/studio-voice.mjs steps.ru.json --out voice.json --lang ru
node scripts/studio-voice.mjs steps.ru.json --out voice.json --lang ru --voice silero-eugene    # or piper-ruslan, silero-kseniya, ...
node scripts/studio-voice.mjs steps.ru.json --out voice.json --lang ru --tts-url http://host:8880/v1   # or env TTS_URL
node scripts/studio-voice.mjs --from-html dist/page.html --out voice.json --lang ru                 # steps read from a built page

# English stays Kokoro (offline, no server): af_heart by default
node scripts/studio-voice.mjs --from-html dist/page.html --out voice.json

# 3. stop the server when done
kill $(lsof -ti tcp:8880 -sTCP:LISTEN)
```

### Compare voices again
```sh
cd ~/tts-ru
./venv/bin/python        ~/path/to/Visualize/tools/tts-bench/synth.py --engine piper  --out ~/tts-ru/samples --models ~/tts-ru/models/piper
./venv-silero/bin/python ~/path/to/Visualize/tools/tts-bench/synth.py --engine silero --out ~/tts-ru/samples --models ~/tts-ru/models/silero
./venv-asr/bin/python    ~/path/to/Visualize/tools/tts-bench/score.py --samples ~/tts-ru/samples
./venv/bin/python        ~/path/to/Visualize/tools/tts-bench/report.py --samples ~/tts-ru/samples && open ~/tts-ru/samples/index.html
```

### Repo checks
```sh
corepack pnpm install --frozen-lockfile --ignore-scripts
corepack pnpm typecheck && corepack pnpm test
```

## Four languages and mixed-language lessons

`viz-ru.sh` now builds Russian, English, Hungarian and Chinese by default (`--langs ru,en` to limit) and supports foreign words inside a narration (`<zh>你好|привет</zh>`). Voices, benchmark, setup and limits: [local-russian-voice.md](local-russian-voice.md#languages-russian-english-hungarian-chinese-and-mixing-them). The TTS server now runs from `~/tts-ru/venv-xtts` (Python 3.10).
