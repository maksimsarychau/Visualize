# Choosing a local model, and the config file

Language: English | [Русский](ru/choosing-a-model.md)

Short version: run `scripts/viz-ru.sh doctor`. It reads your RAM and `ollama list`, checks each model against the rules below and prints a ranking; `doctor --write` saves the winner as the profile `auto` in `viz.config.json`. The ranking applies rules, it does not measure quality: the measurements are in the table further down.

## What the skill asks of a model

`/visualize` is a long agent job (the Bloom run was about 70 steps, the Chinese-for-kids lesson about 200), not a chat. A model must:

| Need | Why | How to check |
|---|---|---|
| **Tool calling** | Claude Code reads, writes and runs files through tools. Without them nothing is built. | `ollama show <model>` lists `tools` under Capabilities. `doctor` marks others `NO`. |
| **Context of 64k tokens or more** | the skill text, the scene code and the tool output fill the window. A 16k window loses the plan halfway. | `ollama show` -> `context length` is only the maximum; a Modelfile `num_ctx` is what is actually used (`doctor` shows that one). Fix: `OLLAMA_CONTEXT_LENGTH=65536 ollama serve`, or a derived model (below). |
| **File size up to ~65 % of RAM** | the context cache needs room next to the weights; beyond that the machine swaps and a step takes minutes. | `doctor` shows the share. |
| **Speed** | every step is a model call. Mixture-of-experts models (`a3b`, `a22b`, `moe` in the name) are several times faster than a dense model of the same size. | name, then your own stopwatch. |

Roles are separate. The **agent** builds the page and needs all of the above. The **translator** (narration and every on-screen label into other languages) does short, independent jobs: a smaller, faster multilingual model is enough, but it must handle Russian, Hungarian and Chinese properly. Set them apart in the config (`models.agent`, `models.translate`) or with `-m` and `--translate-model`.

If no installed model qualifies as the agent (small machine), build the page with a hosted agent (Claude Code or Codex as in the README) and use the local models only for the second half: `scripts/viz-ru.sh --finish <project>` translates, voices and checks an existing project fully offline.

## What was measured (2026-12-12, M5 Max, 64 GB, Ollama 0.40.22)

| Model | Size / runner | Context used | Translation test (3 steps) | Whole `/visualize` run |
|---|---|---|---|---|
| `qwen4:35b-a3b` | MoE, MLX | 131072 | 18 s, kept markers and facts. Best of three. | **done twice**: Bloom filter (about 70 min over two sessions, 7 steps of page), Chinese for kids (7 steps, about 200 agent steps) |
| `qwen3.8:27b-mlx` | MLX | 262144 max | 49 s, changed a fact ("40 атмосфер") and duplicated a word | not run |
| `qwen4-uncensored:iq4_xs` | llama.cpp | **16384** (Modelfile) | 17 s, left a linked phrase in English | not run; 16k is too small |

Everything else `doctor` lists (`qwen3-coder:30b`, `gemma4`, `qwen3.5` ...) passes the checks but **has not been tried here**: treat its score as "fits and has tools", nothing more. Time of the part after the agent (translate, voice, page dictionary, checks) on `qwen4:35b-a3b`, Bloom page, 7 steps: 2 languages 2.6 min, 4 languages about 8 min (translation 4, voices 3). Translation dominates.

### Raising the context of a model whose Modelfile is too small
```sh
printf 'FROM qwen4-uncensored:iq4_xs\nPARAMETER num_ctx 65536\n' > /tmp/Modelfile
ollama create qwen4-uncensored-64k -f /tmp/Modelfile      # shares the weights; this recipe is untested here
```
or start the server with `OLLAMA_CONTEXT_LENGTH=65536 ollama serve` (restart the Ollama app after setting it).

### A rough guide by memory (rules, not measurements)
| RAM | Agent | Translator |
|---|---|---|
| 64 GB or more | MoE of 25-35 GB (the measured `qwen4:35b-a3b`) | same model, or a 9-18 GB one to save time |
| 32 GB | a 12-20 GB tool-capable model with 64k context; expect weaker, longer runs | 8-12 GB |
| 16 GB or less | do not run the agent locally; hosted agent + `--finish` | 4-8 GB multilingual |

## `viz.config.json`

Looked up in this order: `--config FILE`, `$VIZ_CONFIG`, `./viz.config.json`, `~/src/visualize/viz.config.json`, `~/.config/visualize/viz.config.json` (the first one that exists; they are not merged). Create one with `node scripts/viz-config.mjs init` or copy `viz.config.example.json`.

```json
{
  "outDir": "~/src/visualize",
  "defaultProfile": "quality",
  "langs": ["ru", "en", "hu", "zh"],
  "timeoutMin": 180,
  "models": { "agent": "qwen4:35b-a3b", "translate": "qwen4:35b-a3b" },
  "profiles": {
    "quality": { "models": { "agent": "qwen4:35b-a3b", "translate": "qwen4:35b-a3b" } },
    "fast":    { "models": { "agent": "qwen4:35b-a3b" }, "langs": ["ru", "en"], "timeoutMin": 180 }
  }
}
```

| Key | Meaning | Default |
|---|---|---|
| `outDir` | where projects are created | `~/src/visualize` |
| `models.agent` / `.translate` / `.describe` | model per role; empty translate/describe = the agent's | `qwen4:35b-a3b` |
| `langs` | languages of the page (`ru en hu zh`) | all four |
| `voices` | override, `"ru=silero-xenia;zh=kokoro-zf_xiaoyi,kokoro-zm_yunjian"` | per-language defaults |
| `timeoutMin` | kill an item of a batch after this long | 180 |
| `ttsPort`, `ttsPython`, `ttsModels` | the local TTS server | 8880, auto (`~/tts-ru/venv-tts`, else `venv-xtts`), `~/tts-ru/models` |
| `profiles.<name>` | any of the keys above, applied over the top level | none |
| `defaultProfile` | profile used when none is named | none |

Precedence, later wins: built-in defaults, config file, profile, environment (`VIZ_MODEL`, `VIZ_TRANSLATE_MODEL`, `VIZ_OUT`, `VIZ_LANGS`, `VIZ_VOICES`, `VIZ_TIMEOUT_MIN`, `TTS_PORT`, `TTS_PY`, `TTS_MODELS`), batch defaults, batch item, command line. `scripts/viz-ru.sh config [--profile NAME]` prints what is in effect. Unknown keys produce a warning, an unknown profile is an error.

```sh
scripts/viz-ru.sh doctor                    # advice for this machine
scripts/viz-ru.sh doctor --write            # save it as profile "auto" in ~/src/visualize/viz.config.json
scripts/viz-ru.sh --auto --profile fast "как работает замок"
scripts/viz-ru.sh --auto -m qwen3.8:27b-mlx --translate-model qwen3.5:9b "how a lock works"
```

## When something goes wrong
| Symptom | Likely cause and fix |
|---|---|
| `model '...' is not pulled` | `ollama pull <model>`; `doctor` lists what you have |
| the agent forgets the plan, repeats itself | context too small: see above |
| Claude Code prints "doesn't recognize the model ... assumes 1m context" | harmless for Ollama models; the real window is Ollama's |
| a step takes minutes, the Mac is slow | the model is too big for RAM (over 65 %): pick a smaller one or a MoE |
| `fetch failed` during translation | the local server was restarted or a very long request timed out; batches are 20 strings with automatic retry, rerun `--finish` |
| `fetch failed` and no sound | the TTS server was stopped while a run used it; do not kill servers of another run, give your own run a different `TTS_PORT` |
| no page after a timeout | `viz-ru.sh --auto --continue`, then it finishes the page |
