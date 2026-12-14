#!/usr/bin/env bash
# /visualize on a LOCAL model -> a page with a Russian/English/Hungarian/Chinese switcher, 2-3 voices per language, and a time/token summary.
#
#   scripts/viz-ru.sh "как работает фильтр Блума"                    interactive Claude Code session (asks before each action)
#   scripts/viz-ru.sh --auto "how a lock works"                      non-interactive, live step log (base language follows the question)
#   scripts/viz-ru.sh --auto --continue                              resume the last session after a timeout, then finish the page
#   scripts/viz-ru.sh --finish ~/src/visualize/bloom-filter          no agent: (re)do translation + voices + stats for an existing project
#   scripts/viz-ru.sh batch topics.txt | "тема 1" "тема 2"            several topics in a row (resume with: batch --resume)  -> scripts/viz-batch.mjs
#   scripts/viz-ru.sh doctor | config | index                        model advice for this machine | resolved settings | rebuild OUT/index.html
#
# Options: -m MODEL (default $VIZ_MODEL or qwen4:35b-a3b)   -o OUTDIR (default ~/src/visualize)   -l ru|en|hu|zh (base language; default: by the question)
#          --langs ru,en,hu,zh (languages of the page, default all four)   --fast (= en,ru)   --all-languages (= en,ru,hu,zh)   --voices "ru=silero-xenia,silero-eugene;zh=kokoro-zf_xiaobei,kokoro-zf_xiaoyi"
#          --profile NAME / --config FILE (viz.config.json)   --translate-model M (default: same as -m)
#          --no-i18n (agent only)   --no-open   --auto   --continue
# Mixed languages: ask for it in the question ("объясни по-русски китайские слова ..."); the model marks foreign words as <zh>你好|перевод</zh>,
#          each such word is voiced by its own language voice in every page language, shown with pinyin, with a "repeat word" button.
# Pipeline: 1 the model builds the page in the base language  2 a local LLM translates the narration AND every visible label to the other language
#           3 every voice reads every step  4 rebuild + stats written into the page  5 browser check of the switcher  6 summary
# Result:  OUTDIR/<slug>/dist/<slug>.html  (opened at the end), OUTDIR/<slug>/stats.json. The TTS server is started/stopped here.
# Env:     TTS_PY (default: auto, ~/tts-ru/venv-tts/bin/python, else venv-xtts; made by scripts/setup-local.sh)  TTS_MODELS (default ~/tts-ru/models)  TTS_PORT (default 8880)
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# subcommands: setup (download and install everything), batch (several topics in a row), index (rebuild the catalog page), doctor / config (model choice and settings)
case "${1:-}" in
  batch) shift; exec node "$REPO/scripts/viz-batch.mjs" "$@" ;;
  index) shift; exec node "$REPO/scripts/viz-index.mjs" "$@" ;;
  setup) shift; exec bash "$REPO/scripts/setup-local.sh" "$@" ;;
  doctor) shift; exec node "$REPO/scripts/viz-config.mjs" doctor "$@" ;;
  config) shift; case "${1:-}" in ""|--*) exec node "$REPO/scripts/viz-config.mjs" show "$@" ;; *) exec node "$REPO/scripts/viz-config.mjs" "$@" ;; esac ;;
esac
SKILL_DIR="${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}/visualize"
LANG_BASE=""; AUTO=0; OPEN=1; CONT=0; I18N=1; FINISH=""; TOPIC=()
# settings: built-in < viz.config.json (+ --profile) < env (VIZ_MODEL, VIZ_OUT, TTS_PORT ...) < command line. See docs/choosing-a-model.md.
PROFILE_ARG=(); CFG_ARG=(); _prev=""
for _a in "$@"; do
  [ "$_prev" = "--profile" ] && PROFILE_ARG=(--profile "$_a"); [ "$_prev" = "--config" ] && CFG_ARG=(--config "$_a"); _prev="$_a"
done
eval "$(node "$REPO/scripts/viz-config.mjs" env ${PROFILE_ARG[@]+"${PROFILE_ARG[@]}"} ${CFG_ARG[@]+"${CFG_ARG[@]}"})" || exit 1
T_START=$(date +%s)
PROG="${VIZ_PROG:-viz-ru}"   # viz-local.sh sets VIZ_PROG=viz-local and VIZ_LANG_FIRST=en (English-first variant)
FIRST="${VIZ_LANG_FIRST:-}"; LANGS_SET=""
die() { echo "$PROG: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    -m|--model) [ $# -ge 2 ] || die "$1 needs a value"; MODEL="$2"; [ -n "${TR_SET:-}" ] || TR_MODEL="$2"; shift 2 ;;
    --translate-model) [ $# -ge 2 ] || die "$1 needs a value"; TR_MODEL="$2"; TR_SET=1; shift 2 ;;
    --profile|--config) [ $# -ge 2 ] || die "$1 needs a value"; shift 2 ;; # already applied above
    -o|--out) [ $# -ge 2 ] || die "$1 needs a value"; OUT="$2"; shift 2 ;;
    -l|--lang) [ $# -ge 2 ] || die "$1 needs a value"; LANG_BASE="$2"; shift 2 ;;
    --langs) [ $# -ge 2 ] || die "$1 needs a value"; LANGS="$2"; LANGS_SET=1; shift 2 ;;
    --fast) LANGS="en,ru"; LANGS_SET=1; shift ;;                     # two languages: English + Russian
    --all-languages) LANGS="en,ru,hu,zh"; LANGS_SET=1; shift ;;      # all four
    --voices) [ $# -ge 2 ] || die "$1 needs a value"; VOICES="$2"; shift 2 ;;
    --finish) [ $# -ge 2 ] || die "$1 needs a project folder"; FINISH="$2"; shift 2 ;;
    --auto) AUTO=1; shift ;;
    --no-open) OPEN=0; shift ;;
    --no-i18n) I18N=0; shift ;;
    -c|--continue) CONT=1; shift ;;
    -h|--help) sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) die "unknown option $1 (try --help)" ;;
    *) TOPIC+=("$1"); shift ;;
  esac
done
[ -n "$FINISH" ] || [ ${#TOPIC[@]} -gt 0 ] || [ "$CONT" = 1 ] || die "give a topic, e.g.: $0 \"как работает фильтр Блума\""
if [ -z "$LANG_BASE" ] && [ -n "$FIRST" ]; then LANG_BASE="$FIRST"   # English-first: the page is written in, and opens in, English unless -l is given
elif [ -z "$LANG_BASE" ]; then
  if printf '%s' "${TOPIC[*]:-}" | grep -q '[А-Яа-яЁё]'; then LANG_BASE=ru; elif [ -n "${TOPIC[*]:-}" ]; then LANG_BASE=en; else LANG_BASE=ru; fi
fi
case "$LANG_BASE" in ru|en|hu|zh) ;; *) die "base language must be ru, en, hu or zh" ;; esac
case ",$LANGS," in *",$LANG_BASE,"*) ;; *) LANGS="$LANG_BASE,$LANGS" ;; esac
[ -z "$FIRST" ] || [ -n "$LANGS_SET" ] || LANGS="$LANG_BASE"   # viz-local.sh: English only unless --fast, --all-languages or --langs says otherwise
if [ -n "$FIRST" ] && case ",$LANGS," in *",$FIRST,"*) true ;; *) false ;; esac; then   # put the first language at the head of the list (the switcher order)
  _rest="$(printf '%s' "$LANGS" | tr ',' '\n' | grep -vx "$FIRST" | paste -sd, -)"; LANGS="$FIRST${_rest:+,$_rest}"
fi

command -v node >/dev/null || die "node is not installed"
curl -fsS --max-time 3 http://localhost:11434/api/version >/dev/null 2>&1 || die "Ollama is not running (open the Ollama app or run: ollama serve)"
for _m in "$MODEL" "$TR_MODEL"; do ollama list | awk 'NR>1 {print $1}' | grep -qxF "$_m" || die "model '$_m' is not pulled (ollama list; scripts/viz-ru.sh doctor suggests one)"; done
[ -d "$REPO/node_modules" ] || die "dependencies missing. Run: (cd '$REPO' && corepack pnpm install --frozen-lockfile --ignore-scripts)"
if [ -z "$FINISH" ]; then
  command -v claude >/dev/null || die "the claude CLI is not installed"
  [ -e "$SKILL_DIR" ] || die "skill not installed. Run: scripts/viz-claude.sh --install-skill"
fi
[ "$I18N" = 0 ] || [ -x "$TTS_PY" ] || die "TTS python not found: $TTS_PY (install it with: scripts/setup-local.sh; docs/install.md)"

# --- local TTS server (Russian voices); started here, stopped on exit, only if we started it ---
STARTED=""
cleanup() { [ -z "$STARTED" ] || kill "$STARTED" 2>/dev/null || true; }
trap cleanup EXIT
if [ "$I18N" = 1 ]; then
  if curl -fsS --max-time 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then echo "$PROG: TTS server already running on :$PORT" >&2
  else
    TTS_MODELS="$TTS_MODELS" "$TTS_PY" "$REPO/tools/tts-server/server.py" --port "$PORT" >/tmp/viz-ru-tts.log 2>&1 &
    STARTED=$!
    for _ in $(seq 1 30); do curl -fsS --max-time 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break; sleep 1; done
    curl -fsS --max-time 2 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 || die "TTS server did not start (see /tmp/viz-ru-tts.log)"
  fi
fi

mkdir -p "$OUT"; cd "$OUT"
START_MARK="$(mktemp)"; STAMP="$(date +%Y%m%d-%H%M%S)"
AGENT_STATS="/tmp/viz-ru-$STAMP.agent.json"; I18N_STATS="/tmp/viz-ru-$STAMP.i18n.json"; DICT_STATS="/tmp/viz-ru-$STAMP.dict.json"; RAW="/tmp/viz-ru-$STAMP.jsonl"
rm -f "$AGENT_STATS" "$I18N_STATS" "$DICT_STATS"
export ANTHROPIC_BASE_URL=http://localhost:11434 ANTHROPIC_AUTH_TOKEN=ollama ANTHROPIC_API_KEY=""

# --- 1. agent builds the page ---
if [ -z "$FINISH" ]; then
  if [ "$LANG_BASE" = ru ]; then
    LANGRULE="ЯЗЫК: русский. Всё, что видит и слышит пользователь (tab, title, narration, callouts, tryOut, подписи сцены), пиши по-русски. Числа в narration пиши словами, где это коротко. Идентификаторы и slug — латиницей."
  elif [ "$LANG_BASE" = en ]; then
    LANGRULE="LANGUAGE: English. Write everything the user sees or hears (tab, title, narration, callouts, tryOut, scene labels) in English. Identifiers and slug in Latin."
  else
    LANGRULE="LANGUAGE: $LANG_BASE (hu = Hungarian, zh = Simplified Chinese). Write everything the user sees or hears in that language. Identifiers and slug in Latin."
  fi
  PROMPT="/visualize ${TOPIC[*]:-}

Требования к этому запуску (важнее общих правил навыка там, где они расходятся):
1. $LANGRULE
2. ПАПКА: проект создавай в $OUT/<slug> (параметр --dir у new-studio.mjs); итоговый файл — $OUT/<slug>/dist/<slug>.html.
3. ШАГ 6 (озвучка) НЕ ВЫПОЛНЯЙ: перевод на второй язык, озвучку всеми голосами и пересборку сделает скрипт после тебя. Не запускай studio-voice.mjs и не создавай voice.json.
4. Надписи интерфейса плеера (Play, Dark, Sound, Tune, Challenge и т.п.) НЕ переводи и не подменяй в HTML: плеер сам переключает их по языку. Не делай постобработку HTML.
5. ИНОСТРАННЫЕ СЛОВА: если тема учит словам/фразам другого языка (например китайского или венгерского), в narration оборачивай каждое такое слово тегом <zh>иероглифы|перевод</zh> (или <hu>szó|перевод</hu>): текст до | озвучит голос того языка, после | — перевод для подписи. Не пиши транскрипцию в самом тексте: пиньинь добавится сам. В остальных случаях тегов не используй.
6. Веб-поиска нет: на шаге 1.25 опирайся на то, что уверенно знаешь, и честно пометь неуверенные числа в VERIFIED_ARCHITECTURE."
  ARGS=(--model "$MODEL")
  [ "$AUTO" = 1 ] && ARGS+=(--permission-mode acceptEdits --allowedTools "Bash(node:*)" "Bash(ls:*)" "Bash(mkdir:*)" "Read" "Write" "Edit" "Glob" "Grep" -p --output-format stream-json --verbose)
  if [ "$CONT" = 1 ]; then
    ARGS+=(--continue)
    PROMPT="Продолжай с того места, где остановился. Требования прежние: язык, папка проекта; шаг 6 (озвучку) не выполняй, её сделает скрипт; надписи плеера не переводи. Дойди до собранной и проверенной страницы."
  fi
  echo "$PROG: agent=$MODEL translate=$TR_MODEL langs=$LANGS base=$LANG_BASE out=$OUT${PROFILE:+ profile=$PROFILE} auto=$AUTO" >&2
  if [ "$AUTO" = 1 ]; then
    echo "$PROG: raw log: $RAW" >&2
    claude "${ARGS[@]}" "$PROMPT" </dev/null 2>/dev/null | tee "$RAW" | node "$REPO/scripts/viz-progress.mjs" --stats-out "$AGENT_STATS" || echo "$PROG: claude exited with an error" >&2
  else
    echo "$PROG: interactive mode: agent tokens are not collected (use --auto for the full summary)" >&2
    claude "${ARGS[@]}" "$PROMPT" || echo "$PROG: claude exited with an error" >&2
  fi
fi

# --- find the page ---
if [ -n "$FINISH" ]; then PROJECT="$(cd "$FINISH" && pwd)"; RESULT="$(ls "$PROJECT"/dist/*.html 2>/dev/null | head -1 || true)"
else # the project this run created = the one whose scene.mjs is newer than the start mark (other pages may be rebuilt meanwhile)
  NEWSCENE="$(find "$OUT" -maxdepth 2 -name scene.mjs -newer "$START_MARK" -print 2>/dev/null | head -1 || true)"
  [ -z "$NEWSCENE" ] || RESULT="$(ls "$(dirname "$NEWSCENE")"/dist/*.html 2>/dev/null | head -1 || true)"
  [ -n "${RESULT:-}" ] || RESULT="$(find "$OUT" -path '*/dist/*.html' -newer "$START_MARK" -print 2>/dev/null | head -1 || true)"
  [ -n "$RESULT" ] || RESULT="$(ls -t "$OUT"/*/dist/*.html 2>/dev/null | head -1 || true)"
  [ -n "$RESULT" ] && PROJECT="$(dirname "$(dirname "$RESULT")")" || PROJECT=""; fi
rm -f "$START_MARK"
[ -n "$RESULT" ] || { echo "$PROG: no page found under $OUT/*/dist/ (the model may not have finished; try --continue)" >&2; exit 1; }
echo "$PROG: page: $RESULT" >&2

# --- 2-4. translate, voice every language/voice, rebuild, write stats into the page ---
if [ "$I18N" = 1 ]; then
  VARGS=(); [ -z "$VOICES" ] || VARGS=(--voices "$VOICES")
  echo "$PROG: translating and voicing (base=$LANG_BASE)..." >&2
  node "$REPO/scripts/studio-i18n.mjs" --from-html "$RESULT" --out "$PROJECT/voice.json" --base "$LANG_BASE" --langs "$LANGS" --llm-model "$TR_MODEL" --tts-url "http://127.0.0.1:$PORT/v1" --stats-out "$I18N_STATS" ${VARGS[@]+"${VARGS[@]}"} 2>&1 | grep -v -i warn >&2 || die "translation/voice step failed"
  node "$PROJECT/build.mjs" 2>&1 | tail -2 >&2 || die "rebuild failed"
  # every visible string of the page (tiles, labels, callouts, telemetry, challenge) -> dictionary, so the switch translates EVERYTHING
  if [ "$LANGS" != "$LANG_BASE" ]; then
  echo "$PROG: collecting and translating all page text..." >&2
  node "$REPO/scripts/studio-dict.mjs" --html "$RESULT" --base "$LANG_BASE" --langs "$LANGS" --llm-model "$TR_MODEL" --stats-out "$DICT_STATS" 2>&1 | grep -v -i warn >&2 || die "page-text translation failed"
  fi
fi
WALL=$(( $(date +%s) - T_START ))
node "$REPO/scripts/studio-stats.mjs" finish --project "$PROJECT" --html "$RESULT" --wall "$WALL" --agent "$AGENT_STATS" --i18n "$I18N_STATS" --dict "$DICT_STATS"

# --- 5. browser check of the switcher ---
[ "$I18N" = 0 ] || [ "$LANGS" = "$LANG_BASE" ] || node "$REPO/scripts/check-i18n.mjs" "$RESULT" 2>&1 | tail -3 >&2 || echo "$PROG: the language/voice check reported problems (see above)" >&2
node "$REPO/scripts/viz-index.mjs" "$OUT" --quiet 2>&1 | tail -1 >&2 || true   # keep the catalog page (OUT/index.html) current
echo "$PROG: result: $RESULT" >&2
[ "$OPEN" = 1 ] && open "$RESULT" || true
