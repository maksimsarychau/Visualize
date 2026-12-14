# Installing the fully local setup (models, voices, tools)

Language: English | [Русский](ru/install.md)

Everything needed to go from a clean machine to "ask a question, get a page with voices in four languages", using only local models. One command does it, and every step it performs is also listed by hand below, so you can see what happens or do it piece by piece.

Contents: [one command](#1-one-command) · [what you need first](#2-what-you-need-first) · [the steps by hand](#3-the-steps-by-hand) · [check that it works](#4-check-that-it-works) · [licences](#5-licences) · [disk and time](#6-disk-and-time) · [optional extras](#7-optional-extras) · [uninstall](#8-uninstall) · [troubleshooting](#9-troubleshooting)

Status: macOS on Apple Silicon is what this was built and tested on (the installer itself was run from scratch into an empty folder, see [section 6](#6-disk-and-time)). Linux should work with the same commands but was **not tested**; Windows is not supported (the scripts are bash; WSL is untested).

## 1. One command

```sh
git clone https://github.com/maksimsarychau/Visualize.git && cd Visualize         # or open your existing copy
scripts/setup-local.sh                               # prints the plan and the licences, asks once, installs
scripts/viz-ru.sh setup                              # the same command through the main entry point
```
What it does, in order: checks the prerequisites; installs the project dependencies; creates a Python environment (`~/tts-ru/venv-tts`) with the TTS packages; downloads the voice models; links the skill into `~/.claude/skills/visualize`; optionally pulls Ollama models; finally runs a real synthesis test (Russian, Hungarian, Chinese, pinyin, English) on its own temporary server and stops it. It is safe to run again: finished downloads are skipped and an interrupted one resumes.

| Option | Meaning |
|---|---|
| `--yes` | do not ask (after you have read the plan and licence notes it prints) |
| `--dry-run` | print every command, change nothing |
| `--check` | only verify an existing install (files, Python modules, a real synthesis test) |
| `--pull MODEL` | also `ollama pull MODEL`; can be repeated. Large downloads (tens of GB): see [choosing-a-model.md](choosing-a-model.md) |
| `--all-voices` | also the extra Piper voices (ru irina, denis, dmitri; hu anna; zh huayan) |
| `--dir FOLDER` | where the Python environment and models go (default `~/tts-ru`, or `$TTS_HOME`) |
| `--python PATH` | use an existing Python environment instead of creating `venv-tts` (useful with `--check`) |
| `--no-skill` | do not create the `~/.claude/skills/visualize` link |

Typical runs:
```sh
scripts/setup-local.sh --dry-run                                     # look first
scripts/setup-local.sh --yes --pull qwen4:35b-a3b                    # everything, plus the measured model
scripts/setup-local.sh --check                                       # later: is everything still there?
scripts/viz-ru.sh doctor                                             # which of your Ollama models fits this machine
```
Which Ollama model to pull is a decision of its own: [choosing-a-model.md](choosing-a-model.md). The default set of voices is Russian (Silero xenia and eugene, Piper ruslan), Hungarian (Piper berta and imre), Chinese (Kokoro xiaobei, xiaoyi, yunjian) and English (Kokoro af_heart, am_michael).

After a successful install `viz-ru.sh` finds the environment by itself (it looks for `~/tts-ru/venv-tts`, then the older `~/tts-ru/venv-xtts`). To use another one set `TTS_PY` or `ttsPython` in `viz.config.json` ([choosing-a-model.md](choosing-a-model.md)).

## 2. What you need first

| Need | macOS | Linux (untested) |
|---|---|---|
| Node 24 or newer, with `corepack` | `brew install node` | your package manager or <https://nodejs.org> |
| `curl` | included | `apt install curl` |
| Python 3.10, 3.11 or 3.12 (**not 3.13**: Kokoro has no wheels for it) or `uv`, which fetches one | `brew install python@3.10` or `brew install uv` | `apt install python3.10 python3.10-venv` or install `uv` |
| Ollama, to run LLMs | `brew install --cask ollama` or <https://ollama.com/download> | <https://ollama.com/download> |
| Claude Code CLI, for the agent step | `npm install -g @anthropic-ai/claude-code` | same |
| Chrome or Chromium (browser checks and catalog previews; set `CHROME_PATH` for a custom location) | Google Chrome | `chromium` |
| `ffmpeg` | not needed (macOS has `afconvert`) | needed, otherwise audio is stored as large WAV |

Apple Silicon is assumed for the MLX models mentioned in the docs; on other machines use GGUF models and check [choosing-a-model.md](choosing-a-model.md).

## 3. The steps by hand

These are the commands `scripts/setup-local.sh` runs. Replace `~/tts-ru` if you want another folder.

**3.1 Project dependencies**
```sh
cd Visualize
corepack pnpm install --frozen-lockfile --ignore-scripts
```

**3.2 Python environment for the local TTS server**
```sh
python3.10 -m venv ~/tts-ru/venv-tts                  # or: uv venv --python 3.10 ~/tts-ru/venv-tts
~/tts-ru/venv-tts/bin/python -m pip install --upgrade pip
~/tts-ru/venv-tts/bin/python -m pip install torch piper-tts scipy soundfile numpy kokoro "misaki[zh]" pypinyin
# with uv instead of pip:  uv pip install --python ~/tts-ru/venv-tts/bin/python torch piper-tts scipy soundfile numpy kokoro "misaki[zh]" pypinyin
```
What each package is for: `piper-tts` (Piper voices: Russian, Hungarian), `torch` and `scipy` (Silero), `kokoro` and `misaki[zh]` (Chinese Kokoro voices and their text frontend), `pypinyin` (pinyin with tones), `soundfile` and `numpy` (audio).

**3.3 Voice models**
```sh
HF=https://huggingface.co/rhasspy/piper-voices/resolve/main
M=~/tts-ru/models/piper; mkdir -p $M ~/tts-ru/models/silero

# Piper (63 MB each plus a small .json). Default set: ruslan (ru), berta and imre (hu)
for v in ru/ru_RU/ruslan hu/hu_HU/berta hu/hu_HU/imre; do
  loc=$(basename $(dirname $v)); name=$(basename $v)
  for ext in onnx onnx.json; do curl -fL -C - -o $M/$loc-$name-medium.$ext $HF/$v/medium/$loc-$name-medium.$ext; done
done
# Extra voices if you want them: ru/ru_RU/irina ru/ru_RU/denis ru/ru_RU/dmitri hu/hu_HU/anna zh/zh_CN/huayan

# Silero v5: Russian voices xenia, eugene, aidar, baya, kseniya (145 MB). Use only this official URL: the file is a Python pickle.
curl -fL -C - -o ~/tts-ru/models/silero/v5_ru.pt https://models.silero.ai/models/tts/ru/v5_ru.pt

# Kokoro-82M, Chinese voices only (downloaded into the Hugging Face cache, ~/.cache/huggingface)
~/tts-ru/venv-tts/bin/python -c 'from huggingface_hub import snapshot_download as s; print(s("hexgrad/Kokoro-82M", allow_patterns=["config.json","kokoro-v1_0.pth","voices/zf_*.pt","voices/zm_*.pt"]))'

# Kokoro, English voices (kokoro-js: one download into the node cache)
node scripts/lib/probe-kokoro.mjs warm
```
After this the TTS server runs offline: it sets `HF_HUB_OFFLINE=1` unless you start it with `TTS_ALLOW_DOWNLOAD=1`.

**3.4 The skill, and the models**
```sh
scripts/viz-claude.sh --install-skill                  # ~/.claude/skills/visualize -> this repository (a symlink)
ollama pull qwen4:35b-a3b                             # the model all the docs' measurements are for; see choosing-a-model.md
```
The model names in these docs are the ones installed on the machine they were measured on. If a name is not in your Ollama library, `scripts/viz-ru.sh doctor` and [choosing-a-model.md](choosing-a-model.md) tell you what to look for instead (tool calling, a 64k context, fits in memory).

**3.5 Start the server by hand, and try it** (only needed for debugging; `viz-ru.sh` does this itself)
```sh
TTS_MODELS=~/tts-ru/models ~/tts-ru/venv-tts/bin/python tools/tts-server/server.py --port 8880 &
curl -s localhost:8880/health
curl -s localhost:8880/v1/audio/speech -d '{"input":"Szia, ez egy teszt.","voice":"piper-berta"}' -o /tmp/hu.wav && afplay /tmp/hu.wav   # Linux: aplay
curl -s localhost:8880/v1/pinyin -d '{"text":"你好"}'
kill %1                                               # stop the server you just started
```

## 4. Check that it works
```sh
scripts/setup-local.sh --check          # files, Python modules and a real synthesis in every language
scripts/viz-ru.sh doctor                # Ollama models ranked for this machine
scripts/viz-ru.sh config                # the settings in effect (TTS python found, models, folders)
scripts/viz-ru.sh --auto "how a lock works"      # the first real page: docs/usage.md
```
`--check` starts its own server on port 8899 (change with `SETUP_TEST_PORT`) and stops it again; it does not touch a server you run on 8880.

## 5. Licences

Downloading a model means accepting its licence; the installer prints this and asks first. It does not decide for you.

| Component | Licence, as far as we know | Note |
|---|---|---|
| Kokoro-82M (English and Chinese voices) | Apache-2.0 | |
| Piper voices | per voice, see its model card at <https://huggingface.co/rhasspy/piper-voices> | check the voices you keep |
| Silero v5 (Russian xenia, eugene ...) | Silero's own licence, believed to be CC BY-NC-SA 4.0 (non-commercial); **not verified here** | read <https://github.com/snakers4/silero-models> before commercial use. Without it you still have Piper ruslan for Russian |
| XTTS-v2 (optional, section 7) | Coqui Public Model License, non-commercial | not installed by default |
| LLMs pulled with Ollama | per model | see each model's page |

## 6. Disk and time

Measured on this machine, from an empty folder with an empty Hugging Face cache (`HF_HOME` pointing at a new folder), default set, `--no-skill`:

| Part | Size |
|---|---|
| Python environment (`venv-tts`) | 2.0 GB |
| Piper voices (3) | 183 MB |
| Silero v5 | 144 MB |
| Kokoro Chinese weights (Hugging Face cache) | 316 MB |
| Total time of the run | not timed precisely; roughly 10 to 20 minutes on a normal connection, mostly the torch and Silero downloads |

LLMs are separate and large (a 35B mixture-of-experts model is tens of GB). Extra Piper voices are about 63 MB each.

## 7. Optional extras

- **More voices:** `scripts/setup-local.sh --all-voices`; macOS system voices (`say-tunde`, `say-tingting`, `say-meijia`) need nothing installed.
- **XTTS-v2** (a multilingual cloning model, slower, non-commercial licence): only for experiments, not used by the pipeline. `~/tts-ru/venv-tts/bin/python -m pip install "coqui-tts[codec]"`, then you accept the licence yourself when it asks (the benchmark script sets `COQUI_TOS_AGREED=1` only because its author had accepted it; do not copy that line unless you have).
- **Voice benchmark** (`tools/tts-bench`): compares voices by speech-to-text round trip. Needs `mlx-whisper jiwer num2words` in a separate environment (Apple Silicon): `python3 -m venv ~/tts-ru/venv-asr && ~/tts-ru/venv-asr/bin/pip install mlx-whisper jiwer num2words`. Usage is in [local-russian-voice.md](local-russian-voice.md).

## 8. Uninstall
```sh
rm -rf ~/tts-ru                                       # Python environment and voice models
rm -rf ~/.cache/huggingface/hub/models--hexgrad--Kokoro-82M      # Kokoro Chinese weights
rm ~/.claude/skills/visualize                         # the skill link (a symlink; the repository stays)
ollama rm qwen4:35b-a3b                               # any model you pulled
```

## 9. Troubleshooting
| Symptom | Cause and fix |
|---|---|
| `No matching distribution found for kokoro` | Python 3.13 or newer: use 3.10 to 3.12 (`brew install python@3.10`, or `uv`) |
| `torch` install is huge or slow | normal, about 2 GB; the pip cache makes the second install fast |
| `Python 3.10-3.12 or uv` is MISSING | install one of them ([section 2](#2-what-you-need-first)) and run again |
| `Silero ... MISSING` after a failed download | run the script again: the download resumes |
| the Chinese voice fails offline with a Hugging Face error | the weights are not in the cache: run `scripts/setup-local.sh`, or start the server once with `TTS_ALLOW_DOWNLOAD=1` |
| `port 8899 is busy` in `--check` | another test server is running: `SETUP_TEST_PORT=8898 scripts/setup-local.sh --check` |
| English voice fails in `--check` | the first English run downloads its model from the internet once: `node scripts/lib/probe-kokoro.mjs warm` |
| `not interactive: ... re-run with --yes` | you piped the script; read the plan (`--dry-run`) and add `--yes` |
| Chrome not found | install Chrome/Chromium or set `CHROME_PATH`; only the browser checks and catalog previews need it |
| a model name from the docs is not found by `ollama pull` | use `scripts/viz-ru.sh doctor` and [choosing-a-model.md](choosing-a-model.md) to pick an equivalent |
