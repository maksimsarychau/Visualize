#!/usr/bin/env bash
# One-command setup of the fully local pipeline: project dependencies, a Python environment for the local TTS server,
# the voice models (Russian, Hungarian, Chinese, English), the skill install and (optionally) Ollama models.
# Idempotent: finished downloads are skipped, an interrupted one resumes. Nothing is sent anywhere; it only downloads.
#
#   scripts/setup-local.sh                     plan + licence notes, asks once, then installs everything below
#   scripts/setup-local.sh --yes               same without the question (after you read the notes)
#   scripts/setup-local.sh --dry-run           print every command, change nothing
#   scripts/setup-local.sh --check             verify an existing install (files, Python packages, a real synthesis test); changes nothing
#   scripts/setup-local.sh --pull qwen4:35b-a3b [--pull MODEL ...]     also `ollama pull` these models (large: tens of GB)
#   scripts/setup-local.sh --all-voices        also the extra Piper voices (ru irina/denis/dmitri, hu anna, zh huayan)
#   scripts/setup-local.sh --dir ~/tts-ru      where the Python environment and models go (default ~/tts-ru, or $TTS_HOME)
#   scripts/setup-local.sh --python PATH       use an existing Python environment instead of creating venv-tts (e.g. with --check)
#   scripts/setup-local.sh --no-skill          do not symlink this repo into ~/.claude/skills/visualize
# Steps: 1 prerequisites  2 project dependencies (pnpm)  3 Python 3.10-3.12 environment (venv-tts)  4 downloads  5 skill link  6 Ollama models  7 test
# Needs: Node 24+, curl, Python 3.10-3.12 (or `uv`, which can fetch one), about 6 GB of disk for the default set. Details: docs/install.md
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="${TTS_HOME:-$HOME/tts-ru}"; PYARG=""; YES=0; DRY=0; CHECK=0; ALL=0; SKILL=1; PULL=()
HF="https://huggingface.co/rhasspy/piper-voices/resolve/main"
SILERO_URL="https://models.silero.ai/models/tts/ru/v5_ru.pt"
PIP_PKGS=(torch piper-tts scipy soundfile numpy kokoro "misaki[zh]" pypinyin)
SMOKE_PORT="${SETUP_TEST_PORT:-8899}"
TTS_PID=""
FAILS=0

say()  { printf '%s\n' "$*"; }
step() { printf '\n== %s ==\n' "$*"; }
die()  { printf 'setup-local: %s\n' "$*" >&2; exit 1; }
warn() { printf 'setup-local: warning: %s\n' "$*" >&2; }
bad()  { FAILS=$((FAILS + 1)); printf '  MISSING  %s\n' "$*"; }
okay() { printf '  ok       %s\n' "$*"; }
run()  { printf '+ %s\n' "$*"; [ "$DRY" = 1 ] || "$@"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --yes|-y) YES=1; shift ;;
    --dry-run) DRY=1; shift ;;
    --check) CHECK=1; shift ;;
    --all-voices) ALL=1; shift ;;
    --no-skill) SKILL=0; shift ;;
    --dir) [ $# -ge 2 ] || die "--dir needs a folder"; DIR="$2"; shift 2 ;;
    --python) [ $# -ge 2 ] || die "--python needs the path of an existing environment's python"; PYARG="$2"; shift 2 ;;
    --pull) [ $# -ge 2 ] || die "--pull needs a model name"; PULL+=("$2"); shift 2 ;;
    -h|--help) N=$(grep -n '^set -euo' "${BASH_SOURCE[0]}" | head -1 | cut -d: -f1); sed -n "2,$((N-1))p" "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) die "unknown option $1 (try --help)" ;;
  esac
done
DIR="${DIR/#\~/$HOME}"
VENV="$DIR/venv-tts"; MODELS="$DIR/models"; PY="${PYARG:-$VENV/bin/python}"; [ -z "$PYARG" ] || VENV="$(dirname "$(dirname "$PY")")"

cleanup() { [ -z "$TTS_PID" ] || kill "$TTS_PID" 2>/dev/null || true; }
trap cleanup EXIT

# piper voice -> "<lang>/<locale>"
piper_path() { case "$1" in ruslan|irina|denis|dmitri) echo "ru/ru_RU";; anna|berta|imre) echo "hu/hu_HU";; huayan) echo "zh/zh_CN";; *) return 1;; esac; }
piper_locale() { piper_path "$1" | cut -d/ -f2; }
PIPER_DEFAULT=(ruslan berta imre)
PIPER_EXTRA=(irina denis dmitri anna huayan)

have() { command -v "$1" >/dev/null 2>&1; }

# ---------- 1. prerequisites ----------
node_ok() { have node && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 24 ]; }
find_python() { # a Python 3.10-3.12 (Kokoro and torch wheels need < 3.13)
  for c in python3.10 python3.11 python3.12 python3; do
    have "$c" || continue
    v="$("$c" -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null || true)"
    case "$v" in 3.10|3.11|3.12) command -v "$c"; return 0 ;; esac
  done
  return 1
}

prereqs() {
  step "1. Prerequisites"
  node_ok && okay "Node $(node -v)" || bad "Node 24+  (macOS: brew install node; or https://nodejs.org)"
  have curl && okay "curl" || bad "curl"
  have corepack && okay "corepack (pnpm)" || bad "corepack (comes with Node 24)"
  if p="$(find_python)"; then okay "Python $("$p" -V 2>&1 | cut -d' ' -f2) at $p"
  elif have uv; then okay "uv $(uv --version | cut -d' ' -f2) (will fetch Python 3.10)"
  else bad "Python 3.10-3.12 or uv  (macOS: brew install python@3.10  or  brew install uv)"; fi
  have ollama && okay "ollama" || warn "ollama not found: install from https://ollama.com/download (macOS: brew install --cask ollama). Only needed to run LLMs."
  have claude && okay "claude CLI" || warn "claude CLI not found: npm install -g @anthropic-ai/claude-code (needed for the agent step of viz-ru.sh)"
  if [ "$(uname)" != "Darwin" ]; then have ffmpeg && okay "ffmpeg" || warn "ffmpeg not found: audio would be stored as large WAV (afconvert exists only on macOS)"; fi
  { [ -x "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" ] || have google-chrome || have chromium || have chromium-browser || [ -n "${CHROME_PATH:-}" ]; } \
    && okay "Chrome/Chromium (browser checks)" || warn "Chrome/Chromium not found: pages still build, the browser checks and catalog previews need it (set CHROME_PATH)"
}

# ---------- 4. file checks (shared by install and --check) ----------
file_ok() { [ -s "$1" ]; }
voices_wanted() { printf '%s\n' "${PIPER_DEFAULT[@]}"; [ "$ALL" = 1 ] && printf '%s\n' "${PIPER_EXTRA[@]}"; return 0; }

check_files() {
  step "Installed files ($DIR)"
  [ -x "$PY" ] && okay "Python environment $VENV" || bad "Python environment $VENV"
  if [ -x "$PY" ]; then
    for m in piper torch scipy soundfile kokoro misaki pypinyin; do "$PY" -c "import $m" >/dev/null 2>&1 && okay "python module $m" || bad "python module $m"; done
  fi
  for v in $(voices_wanted); do file_ok "$MODELS/piper/$(piper_locale "$v")-$v-medium.onnx" && okay "Piper voice $v" || bad "Piper voice $v"; done
  file_ok "$MODELS/silero/v5_ru.pt" && okay "Silero v5 (silero-xenia, silero-eugene ...)" || bad "Silero v5 model"
  if [ -x "$PY" ]; then
    HF_HUB_OFFLINE=1 "$PY" -c "from huggingface_hub import try_to_load_from_cache as t; import sys; sys.exit(0 if isinstance(t('hexgrad/Kokoro-82M','voices/zf_xiaobei.pt'), str) else 1)" 2>/dev/null \
      && okay "Kokoro Chinese weights (HF cache)" || bad "Kokoro Chinese weights (HF cache)"
  fi
  [ -d "$REPO/node_modules" ] && okay "project dependencies (node_modules)" || bad "project dependencies (run: corepack pnpm install --frozen-lockfile --ignore-scripts)"
}

# ---------- 7. real synthesis test ----------
smoke() {
  step "Synthesis test (own server on 127.0.0.1:$SMOKE_PORT, stopped afterwards)"
  [ -x "$PY" ] || { bad "no Python environment, test skipped"; return; }
  if curl -fsS --max-time 2 "http://127.0.0.1:$SMOKE_PORT/health" >/dev/null 2>&1; then bad "port $SMOKE_PORT is busy (set SETUP_TEST_PORT)"; return; fi
  TTS_MODELS="$MODELS" "$PY" "$REPO/tools/tts-server/server.py" --port "$SMOKE_PORT" >"${TMPDIR:-/tmp}/setup-local-tts.log" 2>&1 &
  TTS_PID=$!
  for _ in $(seq 1 40); do curl -fsS --max-time 2 "http://127.0.0.1:$SMOKE_PORT/health" >/dev/null 2>&1 && break; sleep 1; done
  curl -fsS --max-time 2 "http://127.0.0.1:$SMOKE_PORT/health" >/dev/null 2>&1 || { bad "TTS server did not start (see ${TMPDIR:-/tmp}/setup-local-tts.log)"; return; }
  for item in "silero-xenia|Привет, это проверка." "piper-ruslan|Привет, это проверка." "piper-berta|Szia, ez egy teszt." "kokoro-zf_xiaobei|你好，这是一个测试。"; do
    voice="${item%%|*}"; text="${item#*|}"; out="$(mktemp)"
    code="$(curl -s -o "$out" -w '%{http_code}' "http://127.0.0.1:$SMOKE_PORT/v1/audio/speech" -d "{\"input\":\"$text\",\"voice\":\"$voice\"}" || true)"
    if [ "$code" = 200 ] && [ "$(head -c 4 "$out")" = "RIFF" ] && [ "$(wc -c <"$out")" -gt 4000 ]; then okay "$voice: $(wc -c <"$out" | tr -d ' ') bytes of WAV"; else bad "$voice (HTTP $code)"; fi
    rm -f "$out"
  done
  pin="$(curl -s "http://127.0.0.1:$SMOKE_PORT/v1/pinyin" -d '{"text":"你好"}' || true)"
  case "$pin" in *"nǐ hǎo"*) okay "pinyin: $pin" ;; *) bad "pinyin endpoint: $pin" ;; esac
  kill "$TTS_PID" 2>/dev/null || true; TTS_PID=""
  if node_ok && [ -d "$REPO/node_modules" ]; then
    node "$REPO/scripts/lib/probe-kokoro.mjs" test >/dev/null 2>&1 \
      && okay "English voice af_heart (kokoro-js, in-process)" || bad "English voice af_heart (kokoro-js; the first run downloads the model, needs internet once)"
  fi
}

if [ "$CHECK" = 1 ]; then
  prereqs; check_files; smoke
  [ "$FAILS" -eq 0 ] && { say; say "setup-local: everything is in place."; exit 0; }
  say; say "setup-local: $FAILS problem(s). Fix with: scripts/setup-local.sh   (see docs/install.md)"; exit 1
fi

# ---------- plan, licences, confirmation ----------
step "Plan"
cat <<EOF
Folder for Python environment and models: $DIR   (change with --dir)
  - project dependencies: corepack pnpm install --frozen-lockfile --ignore-scripts      (in $REPO)
  - Python environment $VENV with: ${PIP_PKGS[*]}   (about 2.5 GB, mostly torch)
  - Piper voices: $(voices_wanted | tr '\n' ' ')   from huggingface.co/rhasspy/piper-voices   (63 MB each)
  - Silero v5 (Russian voices xenia, eugene ...): $SILERO_URL   (145 MB)
  - Kokoro-82M Chinese voices (zf_xiaobei, zf_xiaoyi, zm_yunjian ...): huggingface.co/hexgrad/Kokoro-82M, into the Hugging Face cache
  - Kokoro English (kokoro-js): downloaded by the first run into the node cache
  - skill link: $([ "$SKILL" = 1 ] && echo "~/.claude/skills/visualize -> $REPO" || echo "skipped (--no-skill)")
  - Ollama models: $([ ${#PULL[@]} -gt 0 ] && echo "${PULL[*]}" || echo "none (use --pull MODEL; see docs/choosing-a-model.md)")

Licences you are accepting by downloading (read them; this script does not decide for you):
  - Kokoro-82M: Apache-2.0.
  - Piper voices: each voice has its own licence on its model card at huggingface.co/rhasspy/piper-voices.
  - Silero models: published by Silero (github.com/snakers4/silero-models) under their own licence, which we believe is CC BY-NC-SA 4.0
    (non-commercial). Check it before commercial use.
  - Not installed: XTTS-v2 (Coqui non-commercial licence); the benchmark tools in tools/tts-bench need extra packages (docs/install.md).
Downloads come only from the hosts above, plus PyPI for Python packages and npm for the project. Nothing about your content is sent.
EOF
if [ "$DRY" = 0 ] && [ "$YES" = 0 ]; then
  [ -t 0 ] || die "not interactive: read the notes above and re-run with --yes"
  printf '\nContinue? [y/N] '; read -r a; case "$a" in y|Y|yes|YES) ;; *) die "cancelled" ;; esac
fi

prereqs
[ "$FAILS" -eq 0 ] || [ "$DRY" = 1 ] || die "fix the MISSING items above and run again"

# ---------- 2. project dependencies ----------
step "2. Project dependencies"
if [ -d "$REPO/node_modules" ]; then okay "node_modules already present"; else (cd "$REPO" && run corepack pnpm install --frozen-lockfile --ignore-scripts); fi

# ---------- 3. Python environment ----------
step "3. Python environment"
USE_UV=0
if [ -x "$PY" ]; then okay "$VENV exists"; "$PY" -m pip --version >/dev/null 2>&1 || USE_UV=1
else
  [ -z "$PYARG" ] || die "--python $PYARG does not exist"
  run mkdir -p "$DIR"
  if p="$(find_python)"; then run "$p" -m venv "$VENV"; else USE_UV=1; run uv venv --python 3.10 "$VENV"; fi
fi
if [ "$DRY" = 1 ] || ! "$PY" -c "import piper, torch, kokoro, misaki, pypinyin, scipy, soundfile" >/dev/null 2>&1; then
  if [ "$USE_UV" = 0 ]; then run "$PY" -m pip install --upgrade pip
    run "$PY" -m pip install "${PIP_PKGS[@]}"
  else run uv pip install --python "$PY" "${PIP_PKGS[@]}"; fi
else okay "Python packages already installed"; fi
[ "$DRY" = 1 ] || { { "$PY" -m pip freeze 2>/dev/null || uv pip freeze --python "$PY"; } > "$DIR/requirements-installed.txt" 2>/dev/null || true; }

# ---------- 4. downloads ----------
download() { # url dest   (resumable; skips a finished file)
  if file_ok "$2"; then okay "$(basename "$2") already downloaded"; return; fi
  run mkdir -p "$(dirname "$2")"
  run curl -fL --retry 3 --retry-delay 2 -C - -o "$2.part" "$1"
  [ "$DRY" = 1 ] || mv "$2.part" "$2"
}
step "4. Voice models"
for v in $(voices_wanted); do
  p="$(piper_path "$v")"; loc="$(piper_locale "$v")"
  for ext in onnx onnx.json; do download "$HF/$p/$v/medium/$loc-$v-medium.$ext" "$MODELS/piper/$loc-$v-medium.$ext"; done
done
download "$SILERO_URL" "$MODELS/silero/v5_ru.pt"
say "Kokoro Chinese weights (Hugging Face cache):"
if [ "$DRY" = 1 ]; then say "+ $PY -c 'snapshot_download(\"hexgrad/Kokoro-82M\", allow_patterns=[config.json, kokoro-v1_0.pth, voices/zf_*.pt, voices/zm_*.pt])'"
else "$PY" -c 'from huggingface_hub import snapshot_download as s; print(s("hexgrad/Kokoro-82M", allow_patterns=["config.json","kokoro-v1_0.pth","voices/zf_*.pt","voices/zm_*.pt"]))'; fi
say "Kokoro English model (kokoro-js, downloaded once into the node cache):"
if [ "$DRY" = 1 ]; then say "+ node $REPO/scripts/lib/probe-kokoro.mjs warm"
else node "$REPO/scripts/lib/probe-kokoro.mjs" warm || warn "could not fetch the English model now; it is fetched on first use"; fi

# ---------- 5. skill link ----------
if [ "$SKILL" = 1 ]; then step "5. Skill"; run "$REPO/scripts/viz-claude.sh" --install-skill; fi

# ---------- 6. Ollama models ----------
if [ ${#PULL[@]} -gt 0 ]; then
  step "6. Ollama models"
  have ollama || die "ollama is not installed (https://ollama.com/download)"
  curl -fsS --max-time 3 http://localhost:11434/api/version >/dev/null 2>&1 || die "Ollama is not running (open the app or run: ollama serve)"
  for m in "${PULL[@]}"; do run ollama pull "$m"; done
fi

# ---------- 7. test ----------
if [ "$DRY" = 0 ]; then FAILS=0; check_files; smoke; fi
step "Done"
if [ "$DRY" = 1 ]; then say "Dry run: nothing was changed."; exit 0; fi
if [ "$FAILS" -eq 0 ]; then
  cat <<EOF
Installed. Next:
  scripts/viz-ru.sh doctor                         which of your Ollama models fits this machine
  scripts/viz-ru.sh --auto "как работает замок"    build a page (docs/usage.md)
Your TTS python: $PY   (viz-ru.sh finds $VENV by itself; set TTS_PY or ttsPython in viz.config.json to use another)
EOF
else say "setup-local: $FAILS check(s) failed, see MISSING above and docs/install.md (Troubleshooting)."; exit 1; fi
