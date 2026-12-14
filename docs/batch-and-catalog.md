# Batch builds and the catalog page

Language: English | [Русский](ru/batch-and-catalog.md)

## Batch: several topics, built one after another

```sh
scripts/viz-ru.sh batch topics.txt                       # list file (.txt, .json or .yaml)
scripts/viz-ru.sh batch "как работает замок" "how DNS works"      # topics straight on the command line
scripts/viz-ru.sh batch topics.yaml --profile fast       # a profile from viz.config.json for every item
scripts/viz-ru.sh batch topics.txt --dry-run             # show agent/translator/languages per item, run nothing
scripts/viz-ru.sh batch --resume                         # continue the last unfinished batch
```
Each item is a normal `viz-ru.sh --auto --no-open` run, one at a time, so one model is loaded at a time. The live step log of every item is printed with a `[2/5]` prefix and also saved. Items do not influence each other: an item that fails is logged, the queue goes on (`--stop-on-error` changes that), and the end summary shows time, tokens and status per item.

### Input formats (all three give the same result)

**Text list**: one topic per line, `#` comments, per-line options in brackets in front of the topic:
```
# topics.txt
как работает фильтр Блума
[model=qwen3.8:27b-mlx langs=ru,en] how a lock works
[profile=fast] как устроен DNS
```
**JSON**: an array of topics, or `{ "defaults": {...}, "items": ["topic", { "topic": "...", "langs": "ru,en" }] }`.
**YAML** (a small subset: `defaults:` with `key: value`, `items:` with `- topic` or `- topic: ...` plus indented keys; lists as `ru, en` or `[ru, en]`):
```yaml
defaults:
  profile: fast
items:
  - как работает замок
  - topic: how DNS works
    model: qwen3.8:27b-mlx
    langs: [ru, en]
```
Item keys: `topic`, `model` (agent), `translate`, `langs`, `voices`, `base` (language of the question), `profile`, `out`, `timeout` (minutes). Everything else comes from `viz.config.json` ([choosing-a-model.md](choosing-a-model.md)): config < profile < environment < batch defaults < item < command line.

### Failures, timeouts, Ctrl-C, resume
- State: `<outDir>/.viz-batch/<id>.json` (the queue) and `<id>/<n>-<topic>.log` (full output of each item).
- If an item timed out but its page already exists (`<out>/<slug>/dist/*.html`), do not rerun the agent: finish only the translation and voices with `for d in <slug1> <slug2>; do scripts/viz-ru.sh --finish ~/src/visualize/$d; done`. `batch --resume` starts failed items from the beginning.
- An item is killed after `timeoutMin` (default 180) and marked failed.
- Ctrl-C stops the running item cleanly, marks it pending and exits with 130. `batch --resume` (or `--resume <id>`) skips finished items and retries failed and pending ones. `--only 2,3` runs only those numbers of a queue.
- Exit code 1 when something failed, so a script or cron can react.
- Overnight tip: put the topics in a file and run it with `caffeinate -i scripts/viz-ru.sh batch topics.txt` so the Mac does not sleep.

Status: parsing, precedence, queueing, failure, timeout path, Ctrl-C and resume are tested with a stub in place of `viz-ru.sh` (set `VIZ_RU_CMD` to use your own); **a real multi-topic batch on a model has not been run**, the single-topic pipeline it calls has.

## Catalog page: `index.html` in the output folder

```sh
scripts/viz-ru.sh index                  # rebuild ~/src/visualize/index.html (also done after every finished viz-ru.sh run)
scripts/viz-ru.sh index --no-preview     # skip the headless-Chrome screenshots
scripts/viz-ru.sh index --describe qwen4:35b-a3b     # a local model writes a description for pages that have none
```
It scans `<outDir>/<project>/dist/*.html` and writes
- `index.html`: one self-contained page, with the data embedded, so it opens straight from disk (`file://`);
- `index.json`: the same data, which the page refetches when it is served over http(s), so a static host (GitHub Pages) always shows the current list;
- `<project>/viz-meta.json` and `<project>/preview.jpg` (screenshot of the first step): small files that make the folder self-describing.

Each card shows preview, title, description, languages, steps, size, build time, tokens, model and date. Search, language filter, sort, an RU/EN switch. A card links to the page by a relative path, so the whole folder can be moved or cloned.

**Choose folder...** (Chrome and Edge): scans the subfolders live with the File System Access API, no rebuild needed, e.g. after copying a project in by hand. It reads `viz-meta.json` when present, otherwise the `<title>` of the page. The folder is only read by your browser, nothing is uploaded. Without that API (Firefox, Safari) the button is hidden and the embedded index is used.

Why an index file at all: a web page cannot list folders on its own, neither from `file://` nor on GitHub Pages. The index is regenerated automatically; the live scan is the fallback.

### Putting the folder on GitHub
1. Commit `index.html`, `index.json`, each `<project>/dist/*.html`, `viz-meta.json` and `preview.jpg`. Add to `.gitignore`: `.viz-batch/` and `*/voice.json` (the audio is already inside the page, `voice.json` would double the size).
2. Enable GitHub Pages for the branch; `https://<user>.github.io/<repo>/` shows the catalog.
3. After building new ones, `scripts/viz-ru.sh index`, commit, push.

**Size**: a page with 4 languages and 2-3 voices each is 8-20 MB (the chinese-for-kids lesson is 19 MB). GitHub warns above 50 MB and refuses files above 100 MB; the card marks files over 50 MB. To shrink: `--langs ru,en` (about half), fewer voices (`--voices`), or Git LFS for the pages. The catalog only reads small files, so it does not care.
