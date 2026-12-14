# How to use it: all commands

Language: English | [Русский](ru/usage.md)

A reference for running the skill on local models: a single request, a batch of requests, settings, the catalog, languages and voices, and working with finished projects. Everything described exists in the repository; places that have not been run on a real model are marked.

Contents: [quick start](#1-quick-start) · [one request](#2-one-request-viz-rush) · [batch of requests](#3-batch-of-requests-batch) · [settings and models](#4-settings-models-profiles) · [catalog](#5-catalog-of-all-visualizations) · [languages, voices, mixed languages](#6-languages-voices-mixed-mode) · [finished project](#7-working-with-a-finished-project) · [scripts one by one](#8-scripts-one-by-one) · [TTS server](#9-tts-server-by-hand) · [where things live](#10-where-things-live) · [problems](#11-problems-and-fixes)

## 1. Quick start

Once (details in [ollama.md](ollama.md) and [local-russian-voice.md](local-russian-voice.md)):
```sh
cd ~/src/video/Visualize
corepack pnpm install --frozen-lockfile --ignore-scripts      # dependencies
scripts/viz-claude.sh --install-skill                           # ~/.claude/skills/visualize -> this repository
ollama pull qwen4:35b-a3b                                      # model with tool support
scripts/viz-ru.sh doctor                                       # check hardware and models
```
Required: Node 24+, a running Ollama, the `claude` CLI, the TTS environment `~/tts-ru/venv-tts` (or the older `venv-xtts`) with models in `~/tts-ru/models` (how to create it is described in local-russian-voice.md).

No manual setup: `scripts/setup-local.sh` (alias `viz-ru.sh setup`) does all of the above and downloads the voices: [install.md](install.md).

**English-first variant: `scripts/viz-local.sh`.** The same pipeline, options and subcommands as `viz-ru.sh` (`batch`, `index`, `doctor`, `config`, `setup`), but the page is written in English, opens in English and by default has **only English** (no translation, the quickest run), regardless of the language of the question. Other languages are switched on per run: `--fast` = en + ru, `--all-languages` = en + ru + hu + zh, `--langs en,zh` = any set (English always stays first). `-l ru` changes the base language for one run. The two flags also work in `viz-ru.sh`. It is a thin wrapper around `viz-ru.sh` (it sets `VIZ_LANG_FIRST=en`), so both always behave the same. Claude Code itself on a local model (no translation or voices) is `scripts/viz-claude.sh`.
```sh
scripts/viz-local.sh --auto "how a lock works"                 # English only
scripts/viz-local.sh --fast --auto "how a lock works"          # English + Russian
scripts/viz-local.sh --all-languages --auto "how a lock works" # en, ru, hu, zh
scripts/viz-local.sh --fast batch topics.txt                   # a batch, English + Russian
```

After that, three commands cover almost everything:
```sh
scripts/viz-ru.sh --auto "как работает фильтр Блума"           # one visualization, every step visible
scripts/viz-ru.sh batch topics.txt                             # many topics in a row
scripts/viz-ru.sh index                                        # refresh the catalog ~/src/visualize/index.html
```

## 2. One request: `viz-ru.sh`

```sh
scripts/viz-ru.sh [опции] "тема"
```
What happens: 1) a local model builds the page in the language of the question; 2) a local model translates the narration lines and all the page's labels into the other languages; 3) each voice narrates every step; 4) the page is rebuilt, with a summary of time and tokens written into it; 5) a check in headless Chrome (all languages, nothing left untranslated); 6) the catalog is updated and the page is opened. The script starts and stops the TTS server by itself.

Modes:
| Command | What it does |
|---|---|
| `viz-ru.sh "тема"` | interactive Claude Code session (asks for permissions); agent tokens are not counted |
| `viz-ru.sh --auto "тема"` | no prompts, a live numbered step log, full statistics. The main mode |
| `viz-ru.sh --auto --continue` | continue the last agent session (after a timeout or a stop) and finish the page |
| `viz-ru.sh --finish FOLDER` | no agent: re-translate, re-voice and re-collect statistics for a finished project (see [section 7](#7-working-with-a-finished-project)) |

Options (all optional):
| Option | Meaning |
|---|---|
| `-m, --model MODEL` | agent model (and the translation model, if `--translate-model` is not set) |
| `--translate-model MODEL` | a separate model for translation |
| `-o, --out FOLDER` | where to put projects (default `~/src/visualize`) |
| `-l, --lang ru\|en\|hu\|zh` | the language the agent writes the page in; by default detected from the question (Cyrillic present: `ru`, otherwise `en`) |
| `--langs ru,en,hu,zh` | languages of the finished page (four by default); the base language is added automatically |
| `--fast` / `--all-languages` | shortcuts: `en,ru` / `en,ru,hu,zh`. Also for `batch`. In `viz-local.sh` the default is English only |
| `--voices "ru=silero-xenia,silero-eugene;zh=kokoro-zf_xiaoyi"` | custom voices per language |
| `--profile NAME`, `--config FILE` | profile and settings file ([section 4](#4-settings-models-profiles)) |
| `--no-i18n` | agent only: no translation and no voice-over |
| `--no-open` | do not open the page at the end |

Examples:
```sh
scripts/viz-ru.sh --auto "как работает замок"                              # all defaults, 4 languages
scripts/viz-ru.sh --auto --langs ru,en "как работает замок"                # half the work, much faster
scripts/viz-ru.sh --auto -l en "how a lock works"                          # the page is written in English
scripts/viz-ru.sh --auto --profile fast "как работает замок"               # profile from the config
scripts/viz-ru.sh --auto -m qwen3.8:27b-mlx --translate-model qwen3.5:9b "how a lock works"
scripts/viz-ru.sh --auto --no-i18n "как устроен компилятор"                # later: --finish
```
Result: `~/src/visualize/<slug>/dist/<slug>.html` (a single file, works offline) and `stats.json` next to it. Time: the agent itself takes from tens of minutes to over an hour (Bloom: about 70 minutes on `qwen4:35b-a3b`); the stage after the agent takes about 8 minutes for 7 steps and 4 languages (translation 4, voice-over 3), and about 2.6 minutes for 2 languages.

Interrupting: Ctrl-C stops the run; after a timeout or a stop, `viz-ru.sh --auto --continue` resumes from where it left off.

Running without translation and voice-over, but in Claude Code on a local model: `scripts/viz-claude.sh "тема"` (interactive), `-m MODEL`, `-p` (one-shot, no dialog), `--install-skill`.

## 3. Batch of requests: `batch`

```sh
scripts/viz-ru.sh batch topics.txt                          # file: .txt, .json or .yaml
scripts/viz-ru.sh batch "как работает замок" "how DNS works"  # topics on the command line
scripts/viz-ru.sh batch topics.yaml --profile fast
scripts/viz-ru.sh batch topics.txt --dry-run                # only show the plan
scripts/viz-ru.sh batch --resume                            # continue the last unfinished batch
scripts/viz-ru.sh batch --resume 20261213-170644            # a specific batch
scripts/viz-ru.sh batch topics.txt --only 2,3               # run only items 2 and 3
scripts/viz-ru.sh batch topics.txt --stop-on-error --timeout 90
```
### An example you can show and run

The repository contains a ready-made batch of four topics in three formats: `docs/examples/batch/topics.txt` (different settings on the lines), `topics.yaml`, `topics.json`. The batch has an ordinary topic, a light version in two languages, a mixed Russian-Chinese lesson with pronunciation, and an English topic with a different profile.
```sh
cd ~/src/video/Visualize

# 1. look at the plan without running anything (seconds)
scripts/viz-ru.sh batch docs/examples/batch/topics.txt --dry-run

# 2. build the whole batch on local models (hours; overnight under caffeinate)
caffeinate -i scripts/viz-ru.sh batch docs/examples/batch/topics.txt 2>&1 | tee ~/batch.log

# 3. if something failed or you interrupted with Ctrl-C: continue from where it stopped
scripts/viz-ru.sh batch --resume

# 4. open the catalog with all the results
open ~/src/visualize/index.html
```
A short version without a file (two topics right on the command line, two languages, fast profile):
```sh
scripts/viz-ru.sh batch --profile fast \
  "как работает замок с цилиндровым механизмом" \
  "как устроен DNS: что происходит, когда вводишь адрес сайта"
```
The same batch from YAML or JSON: `scripts/viz-ru.sh batch docs/examples/batch/topics.yaml` (or `.json`). Check the first runs on one or two topics: the time for one topic depends on the model (over an hour on `qwen4:35b-a3b`).

Topics are run strictly one after another (one model in memory). Each topic is an ordinary `viz-ru.sh --auto --no-open`. A failed topic does not stop the queue unless `--stop-on-error` is set.

Options: `--profile`, `--config`, `--timeout MIN` (per topic, default 180), `--only N,M`, `--dry-run`, `--stop-on-error`, `--resume [ID]`. The output folder is set in the config or by the item's `out` option.

**Format 1: text list.** One topic per line, `#` comments, and before a topic you can set that line's options in square brackets:
```
# topics.txt
как работает фильтр Блума
[model=qwen3.8:27b-mlx langs=ru,en] how a lock works
[profile=fast base=ru] как устроен DNS
[translate=qwen3.5:9b langs=ru,zh] объясни по-русски китайские слова про семью
```
**Format 2: JSON.** An array of topics or an object:
```json
{
  "defaults": { "profile": "fast" },
  "items": [
    "как работает замок",
    { "topic": "how DNS works", "model": "qwen3.8:27b-mlx", "langs": ["ru", "en"] }
  ]
}
```
**Format 3: YAML** (a subset: `defaults:` with `key: value`, `items:` with lines `- topic` or `- topic: ...` and nested keys; lists `ru, en` or `[ru, en]`; write anything more complex in JSON):
```yaml
defaults:
  profile: fast
items:
  - как работает замок
  - topic: how DNS works
    model: qwen3.8:27b-mlx
    langs: [ru, en]
```
Item keys: `topic`, `model` (agent), `translate`, `langs`, `voices`, `base` (language of the question), `profile`, `out`, `timeout` (minutes). Precedence: config < profile < environment variables < batch `defaults` < item < command line.

What you get at the end: a table of `OK / FAIL / WAIT` with the time and tokens for each topic, and exit code 1 if anything failed. State: `<output folder>/.viz-batch/<id>.json`, the full log of each topic: `<id>/<N>-<topic>.log`.

Ctrl-C: the current topic is stopped, the item stays "waiting", exit code 130; `batch --resume` skips finished items and repeats failed and waiting ones.

An overnight batch, so the Mac does not fall asleep:
```sh
caffeinate -i scripts/viz-ru.sh batch topics.txt > ~/batch.log 2>&1
```
Verification status: format parsing, settings precedence, the queue, failure, Ctrl-C and resume were checked against a stub in place of `viz-ru.sh` (the `VIZ_RU_CMD` variable substitutes the script); **a real batch has not been run on a model**.

## 4. Settings, models, profiles

The file `viz.config.json` (yours lives at `~/src/visualize/viz.config.json`; sample: `viz.config.example.json`):
```sh
scripts/viz-ru.sh config                    # what is in effect now and from which file
scripts/viz-ru.sh config --profile fast     # with a profile
scripts/viz-ru.sh doctor                    # rank your models by the rules
scripts/viz-ru.sh doctor --write            # write the best one as the "auto" profile
node scripts/viz-config.mjs init --out ./viz.config.json     # create a sample file
```
Keys: `outDir`, `models.agent|translate|describe`, `langs`, `voices`, `timeoutMin`, `ttsPort`, `ttsPython`, `ttsModels`, `profiles.<name>`, `defaultProfile`. Where the file is looked up, the table of keys, the model selection rules and the table of measurements: [choosing-a-model.md](choosing-a-model.md).

Environment variables (above the config, below the command line): `VIZ_MODEL`, `VIZ_TRANSLATE_MODEL`, `VIZ_DESCRIBE_MODEL`, `VIZ_OUT`, `VIZ_LANGS`, `VIZ_VOICES`, `VIZ_TIMEOUT_MIN`, `VIZ_CONFIG` (path to the file), `TTS_PORT`, `TTS_PY`, `TTS_MODELS`.

## 5. Catalog of all visualizations

```sh
scripts/viz-ru.sh index                     # rebuild ~/src/visualize/index.html (this also happens after every viz-ru.sh)
scripts/viz-ru.sh index ПАПКА               # another folder
scripts/viz-ru.sh index --no-preview        # without screenshots (faster)
scripts/viz-ru.sh index --describe qwen4:35b-a3b    # a local model writes a description where there is none
```
Open `index.html` with a double click (the data is embedded, it works from disk). Search, language filter, sorting, an RU/EN switch. The "Choose folder…" button (Chrome/Edge) reads subfolders live without a rebuild. On GitHub Pages the page fetches a fresh `index.json` by itself. Publishing to GitHub, sizes, what to commit: [batch-and-catalog.md](batch-and-catalog.md).

## 6. Languages, voices, mixed mode

Languages: `ru`, `en`, `hu`, `zh`. Default voices (the first is the main one):
| Language | Voices |
|---|---|
| ru | `silero-xenia`, `silero-eugene` (also: `piper-ruslan`, `piper-irina`, `piper-denis`, `piper-dmitri`, `silero-aidar`, `silero-baya`, `silero-kseniya`) |
| en | `af_heart`, `am_michael` (Kokoro, built in) |
| hu | `piper-berta`, `piper-imre` (also: `piper-anna`, `say-tunde` macOS only) |
| zh | `kokoro-zf_xiaobei`, `kokoro-zf_xiaoyi`, `kokoro-zm_yunjian` (also: `kokoro-zf_xiaoni`, `kokoro-zf_xiaoxiao`, `kokoro-zm_yunxi`, `piper-huayan`, `say-tingting`, `say-meijia` macOS only) |

Custom voices: `--voices "ru=piper-ruslan,silero-xenia;zh=kokoro-zf_xiaoyi"` (the first in the list is the default) or the `voices` key in the config.

In the player: language buttons and a voice drop-down at the top right; the choice is remembered in the browser. Switching changes the voice-over, subtitles, player labels and all the scene text. Dictionary limitations: the strings that appeared during the automatic walk through all steps and variants are translated; text drawn on a canvas and messages for rare slider values may stay in the original language; the translation is done by a local model, so short labels are worth reviewing by eye.

**Mixed languages** (for example, an explanation in Russian with Chinese words and pronunciation). It is enough to say so in the question:
```sh
scripts/viz-ru.sh --auto "объясни по-русски 10 китайских слов про семью: иероглифы, значение и произношение"
```
The agent gets a rule to wrap foreign words in the tag `<zh>characters|translation</zh>` (for Hungarian `<hu>szó|translation</hu>`). The text before `|` is read by the voice of that language, and the part after `|` is the meaning for the caption. In the player: pinyin with tones above the characters in the subtitles, chips "▶ 你好 nǐ hǎo — hello" above the subtitles, and a click on a chip repeats the word. On the page's other languages Chinese stays Chinese, and only the meaning is translated. If you write the page by hand, put the tags in the step's `narration`. Demo example: `~/src/visualize/zh-words-demo`. Limitations: pinyin for polyphonic characters comes from the pypinyin dictionary, and tone sandhi is not marked.

## 7. Working with a finished project

All the operations below run without an agent, offline:
```sh
# re-translate and re-voice (all languages, voices, dictionary, statistics, check)
scripts/viz-ru.sh --finish ~/src/visualize/bloom-filter

# only two languages and other voices
scripts/viz-ru.sh --finish ~/src/visualize/bloom-filter --langs ru,en --voices "ru=piper-ruslan;en=af_heart"

# page in English as the base
scripts/viz-ru.sh --finish ~/src/visualize/some-lesson -l en

# you updated the player (src/studio/director.mjs): rebuild without re-translating (the dictionary and statistics are kept)
node scripts/studio-rebuild.mjs ~/src/visualize/bloom-filter

# check the language switcher in Chrome (screenshots optional)
node scripts/check-i18n.mjs ~/src/visualize/bloom-filter/dist/bloom-filter.html --shots /tmp/shots
```
`--finish` always re-translates and re-voices everything from scratch (you cannot add a single language to a finished page without re-translating the others). By default the base language for `--finish` is Russian; for another one, pass `-l`. If translation fails during `--finish`, see [section 11](#11-problems-and-fixes).

## 8. Scripts one by one

Needed if you want to run a single step by hand. The TTS server must be running for them ([section 9](#9-tts-server-by-hand)).
| Script | Purpose, main flags |
|---|---|
| `scripts/studio-i18n.mjs` | translation of the narration lines and voice-over of all languages and voices into `voice.json` v2. `--from-html PAGE --out voice.json --base ru --langs ru,en,hu,zh --voices "..." --llm-model M --tts-url http://127.0.0.1:8880/v1 --stats-out f.json` |
| `scripts/studio-dict.mjs` | walk through the page in Chrome, translate all visible strings, put the dictionary inside the page. `--html PAGE --base ru --langs ... --llm-model M [--dump f.json]` |
| `scripts/studio-stats.mjs finish` | time and tokens into the page and `stats.json`. `--project FOLDER --html PAGE --wall SEC [--agent f --i18n f --dict f]` |
| `scripts/studio-rebuild.mjs FOLDER` | rebuild the page while keeping the dictionary and statistics |
| `scripts/studio-voice.mjs` | voice-over of one language into `voice.json` v1 (the old path, English Kokoro by default). `--from-html PAGE --out voice.json [--lang ru] [--voice NAME]` |
| `scripts/narrate-llm.mjs` | translation of the narration lines by a local model into the steps file. `STEPS.json --out out.json --model M --lang ru\|en\|hu\|zh` |
| `scripts/check-i18n.mjs PAGE` | check of languages and voices in Chrome, `--shots FOLDER` |
| `scripts/viz-progress.mjs` | turns the `claude -p --output-format stream-json --verbose` stream into a readable step log (`--stats-out f.json`) |
| `scripts/viz-index.mjs`, `viz-batch.mjs`, `viz-config.mjs` | the same as `viz-ru.sh index`, `batch`, `config/doctor`; each has `--help` or a usage note in the file header |
| `tools/tts-bench/` | voice comparison (`synth.py`, `synth_lang.py`, `score.py`, `report.py`), see local-russian-voice.md |

Addresses and models can be set with flags (`--llm-url`, `--tts-url`) or the variables `LLM_URL`, `LLM_MODEL`, `LLM_API_KEY`, `TTS_URL`. Everything is local by default: Ollama `http://127.0.0.1:11434/v1` and TTS `http://127.0.0.1:8880/v1`; the narration text is not sent to external services.

## 9. TTS server by hand

`viz-ru.sh` starts and stops the server by itself. By hand (for the individual scripts):
```sh
TTS_MODELS=~/tts-ru/models ~/tts-ru/venv-tts/bin/python tools/tts-server/server.py --port 8880 &
curl -s localhost:8880/health                                   # list of voices
curl -s localhost:8880/v1/audio/speech -d '{"input":"Привет","voice":"silero-xenia"}' -o /tmp/t.wav
curl -s localhost:8880/v1/pinyin -d '{"text":"你好"}'            # {"pinyin": "nǐ hǎo"}
```
It listens only on `127.0.0.1`. It is better to start your own on another port (`--port 8890`, and `TTS_PORT=8890` for `viz-ru.sh`) so as not to share a server with another run. Stop only what you started yourself: if you stop a server that another run is using, that run gets `fetch failed` and the page is left without sound.

## 10. Where things live

```
~/src/visualize/                 output folder (outDir)
  viz.config.json                settings
  index.html, index.json         catalog
  .viz-batch/                    batch queues and logs
  <project>/
    build.mjs, scene.mjs, model.mjs   page sources (written by the agent)
    dist/<project>.html          the finished page, a single file
    voice.json                   voice-over (duplicates the audio from the page, not needed in git)
    stats.json                   time and tokens per run
    viz-meta.json, preview.jpg   catalog card data
    shots/                       check screenshots
/tmp/viz-ru-<time>.jsonl         raw agent log of the last run (for debugging)
~/tts-ru/                        TTS environments and models
```

## 11. Problems and fixes
| Symptom | What to do |
|---|---|
| `model '...' is not pulled` | `ollama pull MODEL`; `viz-ru.sh doctor` will show what you have |
| `Ollama is not running` | start the Ollama app or `ollama serve` |
| `skill not installed` | `scripts/viz-claude.sh --install-skill` |
| `TTS python not found` | run `scripts/setup-local.sh` ([install.md](install.md)) or set `TTS_PY` |
| `TTS server did not start` | look at `/tmp/viz-ru-tts.log` |
| no sound on the page | `voice.json` was not created: the voice-over step failed. Run `viz-ru.sh --finish FOLDER` and look at the error |
| `fetch failed` during translation or voice-over | the local server (Ollama or TTS) was stopped or restarted at that moment; repeat `--finish` |
| the agent stopped on a timeout, no page | `viz-ru.sh --auto --continue` |
| the agent forgets the plan, repeats itself | the model's context is too small: you need 64k or more ([choosing-a-model.md](choosing-a-model.md)) |
| a step takes minutes, the Mac slows down | the model is too big for memory (over 65% of RAM): a smaller model or an MoE |
| `check-i18n` complains about Cyrillic in another language | either a string did not make it into the dictionary (a rare scene state), or it is quoted lesson data; look at the list of strings in the output |
| `unknown key` / `profile ... is not defined` | a typo in `viz.config.json` or in `--profile` |
| the catalog does not show a new project | `viz-ru.sh index`; the project folder needs a `dist/*.html` |

Where else to look: [ollama.md](ollama.md) (Ollama, Claude Code, Codex, security), [choosing-a-model.md](choosing-a-model.md), [batch-and-catalog.md](batch-and-catalog.md), [local-russian-voice.md](local-russian-voice.md), `CLAUDE.md` (code map).
