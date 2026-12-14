# Visualize — working notes for Claude

An Agent Skill (see `SKILL.md`) that turns a one-line request into a standalone offline HTML explainer
(3D CAD "Studio" engine or 2D tactile engine) with Kokoro voiceover, a verified sim model and a "Now You Try" challenge.

## Commands (Node >= 24, pnpm; runs TypeScript directly, no build step for tests)
- `pnpm install` once. `pnpm test` (node:test over `src`, `examples`, `scripts`), `pnpm typecheck`, `pnpm build`, `pnpm verify` (headless Chrome QA).
- Single test: `node --test scripts/studio-voice.test.mjs`.
- Voice: `node scripts/studio-voice.mjs --from-html dist/page.html --out examples/<name>/voice.json`; legacy per-scene `scripts/voice.mjs`.

## Layout
- `src/core` scene compiler/types · `src/studio` director shell (`director.mjs` emits the HTML player) · `src/drawing` 2D engine · `src/render|rig|parts|unfold|iso|claims` 3D/mech/claims helpers.
- `examples/<topic>/` one folder per explainer (scene/model/figure, `voice.json` embedded audio, tests). `scripts/` build, verify, shoot, publish, voice. `gallery/` public library site. `references/` docs the agent reads.

## Conventions
- ESM only; plain `.mjs` in scripts, `.ts` in `src/core` & scenes. Tests are colocated `*.test.{ts,mjs}`.
- `voice.json` holds base64 audio: large, generated, never hand-edit.
- Narration markers: `[phrase|id id]` links spoken words to parts, `{X}` spells a letter. Any text transform (translation, normalization) must preserve them.
- Local/offline by design: narration text must never be sent to a hosted service.

## Local LLM + Russian voice (see docs/local-russian-voice.md)
`scripts/narrate-llm.mjs` (OpenAI-compatible local LLM translation) -> `scripts/studio-voice.mjs --lang ru` (defaults: local server on :8880, voice `silero-xenia`; start it with `tools/tts-server/server.py`). Commands: docs/ollama.md.
`scripts/viz-local.sh` is the English-first twin of `viz-ru.sh` (thin wrapper: `VIZ_LANG_FIRST=en`, `VIZ_PROG`); `scripts/viz-claude.sh` runs plain Claude Code on an Ollama model; `scripts/setup-local.sh` (`viz-ru.sh setup`) installs everything, docs/install.md. TTS python is auto-detected (`~/tts-ru/venv-tts`, else `venv-xtts`).
`scripts/viz-ru.sh` is the one-command pipeline: agent -> `studio-i18n.mjs` (RU/EN/HU/ZH, 2-3 voices each, voice.json v2) -> rebuild -> `studio-dict.mjs` (headless Chrome harvests every visible string, local LLM translates, dictionary embedded as `viz-dict`) -> `studio-stats.mjs` (time/tokens) -> `check-i18n.mjs`. The player's language/voice switcher and button dictionary live in `src/studio/director.mjs` (`UI`, `MULTI`, `DICT`). Kokoro stays the English default.

## Gotchas
- `graphify-out/` is a generated knowledge graph (`/graphify`); it is not source, do not commit it unless the team wants it.
- Several `examples/*/voice.mjs` are near-copies of `scripts/voice.mjs`; fix shared logic in `scripts/`, then check the copies.

## Languages and mixed-language narration (ru, en, hu, zh)
`scripts/lib/langs.mjs` is the language registry (labels, default voices, backend); add a language there + a `spoken-*.mjs` normalizer + `UI.<code>` in `director.mjs`.
Mixed narration: `<zh>你好|здравствуйте</zh>` in a step's narration is voiced by that language's own voice in every page language, shown with pinyin (ruby) in the subtitle and as a "repeat word" chip (`clip.parts` / `clip.words` in voice.json). Parsing: `scripts/lib/embed.mjs`; the translator keeps the foreign text and translates only the gloss.
The TTS server needs Python 3.10 (`~/tts-ru/venv-xtts`: piper, silero, kokoro + misaki[zh], pypinyin). `scripts/studio-rebuild.mjs <project>` rebuilds a page after a player update and keeps its dictionary and stats.

## Config, batch, catalog
`viz.config.json` (see `viz.config.example.json`, `docs/choosing-a-model.md`; code in `scripts/lib/config.mjs`) sets models per role (agent / translate / describe), languages and profiles; `viz-ru.sh doctor` ranks installed Ollama models for this machine (`scripts/lib/models.mjs`). `viz-ru.sh batch` (`scripts/viz-batch.mjs`, `scripts/lib/batch.mjs`) builds a queue of topics from a txt/json/yaml file or arguments, with resume. `viz-ru.sh index` (`scripts/viz-index.mjs`, `tools/index/index.template.html`) writes `<outDir>/index.html` + `index.json` + per-project `viz-meta.json`/`preview.jpg`; the page also has a live "Choose folder" scan. Details: `docs/batch-and-catalog.md`. Note: `gallery/` is the upstream public site, unrelated to this local catalog.

## Docs are bilingual
Every doc in `docs/` (usage, ollama, choosing-a-model, batch-and-catalog, local-russian-voice) has an English original in `docs/` and a Russian version in `docs/ru/`, linked from line 3 of each. When you change one, change the other (code blocks stay identical; only comments and prose are translated).
