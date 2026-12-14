#!/usr/bin/env bash
# Run /visualize through Claude Code driven by a local Ollama model.
#
#   scripts/viz-claude.sh "explain how a V6 engine works"            interactive session, starts with the request
#   scripts/viz-claude.sh -m qwen4:35b-a3b "how a lock works"        choose the model
#   scripts/viz-claude.sh -p "how a bloom filter works"              one-shot, non-interactive (prints and exits)
#   scripts/viz-claude.sh --install-skill                            symlink this repo into ~/.claude/skills/visualize
#
# Env: VIZ_MODEL (default model). Needs Ollama running and the `claude` CLI. Nothing is sent to a hosted model.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SKILL_DIR="${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}/visualize"
MODEL="${VIZ_MODEL:-qwen4:35b-a3b}"
PRINT=0
TOPIC=()

die() { echo "viz-claude: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    -m|--model) [ $# -ge 2 ] || die "$1 needs a model name"; MODEL="$2"; shift 2 ;;
    -p|--print) PRINT=1; shift ;;
    --install-skill)
      mkdir -p "$(dirname "$SKILL_DIR")"
      if [ -e "$SKILL_DIR" ] || [ -L "$SKILL_DIR" ]; then echo "already present: $SKILL_DIR"; else ln -s "$REPO" "$SKILL_DIR" && echo "linked $SKILL_DIR -> $REPO"; fi
      exit 0 ;;
    -h|--help) sed -n '2,9p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    --) shift; TOPIC+=("$@"); break ;;
    -*) die "unknown option $1 (try --help)" ;;
    *) TOPIC+=("$1"); shift ;;
  esac
done

command -v ollama >/dev/null || die "ollama is not installed"
command -v claude >/dev/null || die "the claude CLI is not installed"
curl -fsS --max-time 3 http://localhost:11434/api/version >/dev/null 2>&1 || die "Ollama is not running. Start it with: OLLAMA_CONTEXT_LENGTH=65536 ollama serve"
ollama list | awk 'NR>1 {print $1}' | grep -qxF "$MODEL" || die "model '$MODEL' is not pulled. Installed: $(ollama list | awk 'NR>1{printf "%s ",$1}')"
[ -e "$SKILL_DIR" ] || die "the visualize skill is not installed. Run: $0 --install-skill"
[ -d "$REPO/node_modules" ] || die "dependencies missing. Run: (cd '$REPO' && pnpm install)"
[ ${#TOPIC[@]} -gt 0 ] || [ "$PRINT" = 0 ] || die "-p needs a topic"

if [ ${#TOPIC[@]} -gt 0 ]; then PROMPT="/visualize ${TOPIC[*]}"; else PROMPT=""; fi

echo "viz-claude: model=$MODEL skill=$SKILL_DIR (needs a >=64k context window; set OLLAMA_CONTEXT_LENGTH=65536 on the server)" >&2
if [ "$PRINT" = 1 ]; then
  exec ollama launch claude --model "$MODEL" --yes -- -p "$PROMPT"
elif [ -n "$PROMPT" ]; then
  exec ollama launch claude --model "$MODEL" -- "$PROMPT"
else
  exec ollama launch claude --model "$MODEL"
fi
