#!/usr/bin/env bash
# English-first twin of viz-ru.sh: the same pipeline, options, subcommands (batch, index, doctor, config, setup) and settings,
# but the page is written in English, opens in English, and by default has ONLY English (no translation, quickest).
# Other languages are switched on per run:   --fast  = en + ru     --all-languages  = en + ru + hu + zh     --langs en,zh  = any set (English stays first)
# -l ru (or any of en|ru|hu|zh) changes the base language for one run.
#
#   scripts/viz-local.sh --auto "how a lock works"          scripts/viz-local.sh batch topics.txt          scripts/viz-local.sh --help
#
# It is a thin wrapper, not a copy, so a fix in viz-ru.sh reaches both. Run Claude Code itself on a local model: scripts/viz-claude.sh.
export VIZ_PROG=viz-local VIZ_LANG_FIRST=en
exec bash "$(dirname "${BASH_SOURCE[0]}")/viz-ru.sh" "$@"
