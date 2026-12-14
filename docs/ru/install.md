# Установка полностью локального окружения (модели, голоса, инструменты)

Язык: [English](../install.md) | Русский

Всё, что нужно, чтобы пройти путь от чистой машины до «задал вопрос, получил страницу с голосами на четырёх языках», используя только локальные модели. Это делает одна команда, а каждый её шаг также перечислен ниже вручную, так что можно увидеть, что происходит, или выполнить всё по частям.

Содержание: [одна команда](#1-одна-команда) · [что нужно заранее](#2-что-нужно-заранее) · [шаги вручную](#3-шаги-вручную) · [проверка работы](#4-проверка-работы) · [лицензии](#5-лицензии) · [диск и время](#6-диск-и-время) · [дополнительные опции](#7-дополнительные-опции) · [удаление](#8-удаление) · [решение проблем](#9-решение-проблем)

Статус: система создавалась и тестировалась на macOS с Apple Silicon (сам установщик запускали с нуля в пустую папку, см. [раздел 6](#6-диск-и-время)). Linux должен работать с теми же командами, но **не тестировался**; Windows не поддерживается (скрипты написаны на bash; WSL не проверялся).

## 1. Одна команда

```sh
git clone https://github.com/maksimsarychau/Visualize.git && cd Visualize         # или откройте уже имеющуюся копию
scripts/setup-local.sh                               # выводит план и лицензии, спрашивает один раз, устанавливает
scripts/viz-ru.sh setup                              # та же команда через основную точку входа
```
Что она делает, по порядку: проверяет предварительные требования; устанавливает зависимости проекта; создаёт окружение Python (`~/tts-ru/venv-tts`) с пакетами TTS; скачивает модели голосов; подключает навык как ссылку в `~/.claude/skills/visualize`; при желании загружает модели Ollama; в конце выполняет настоящий тест синтеза (русский, венгерский, китайский, пиньинь, английский) на собственном временном сервере и останавливает его. Команду безопасно запускать повторно: завершённые загрузки пропускаются, прерванная продолжается.

| Опция | Значение |
|---|---|
| `--yes` | не спрашивать (после того как вы прочитали выведенный план и замечания о лицензиях) |
| `--dry-run` | вывести каждую команду, ничего не менять |
| `--check` | только проверить существующую установку (файлы, модули Python, настоящий тест синтеза) |
| `--pull MODEL` | дополнительно выполнить `ollama pull MODEL`; можно повторять. Большие загрузки (десятки ГБ): см. [choosing-a-model.md](choosing-a-model.md) |
| `--all-voices` | также дополнительные голоса Piper (ru irina, denis, dmitri; hu anna; zh huayan) |
| `--dir FOLDER` | куда помещать окружение Python и модели (по умолчанию `~/tts-ru` или `$TTS_HOME`) |
| `--python PATH` | использовать существующее окружение Python вместо создания `venv-tts` (удобно с `--check`) |
| `--no-skill` | не создавать ссылку `~/.claude/skills/visualize` |

Типичные запуски:
```sh
scripts/setup-local.sh --dry-run                                     # сначала посмотреть
scripts/setup-local.sh --yes --pull qwen4:35b-a3b                    # всё, плюс измеренная модель
scripts/setup-local.sh --check                                       # позже: всё ли на месте?
scripts/viz-ru.sh doctor                                             # какая из ваших моделей Ollama подходит этой машине
```
Какую модель Ollama загружать, это отдельное решение: [choosing-a-model.md](choosing-a-model.md). Набор голосов по умолчанию: русские (Silero xenia и eugene, Piper ruslan), венгерские (Piper berta и imre), китайские (Kokoro xiaobei, xiaoyi, yunjian) и английские (Kokoro af_heart, am_michael).

После успешной установки `viz-ru.sh` находит окружение сам (он ищет `~/tts-ru/venv-tts`, затем более старое `~/tts-ru/venv-xtts`). Чтобы использовать другое, задайте `TTS_PY` или `ttsPython` в `viz.config.json` ([choosing-a-model.md](choosing-a-model.md)).

## 2. Что нужно заранее

| Что нужно | macOS | Linux (не тестировалось) |
|---|---|---|
| Node 24 или новее, с `corepack` | `brew install node` | ваш менеджер пакетов или <https://nodejs.org> |
| `curl` | входит в систему | `apt install curl` |
| Python 3.10, 3.11 или 3.12 (**не 3.13**: для него у Kokoro нет wheel-пакетов) или `uv`, который скачает нужную версию | `brew install python@3.10` или `brew install uv` | `apt install python3.10 python3.10-venv` или установите `uv` |
| Ollama, для запуска LLM | `brew install --cask ollama` или <https://ollama.com/download> | <https://ollama.com/download> |
| Claude Code CLI, для шага с агентом | `npm install -g @anthropic-ai/claude-code` | так же |
| Chrome или Chromium (проверки в браузере и превью каталога; для нестандартного расположения задайте `CHROME_PATH`) | Google Chrome | `chromium` |
| `ffmpeg` | не нужен (в macOS есть `afconvert`) | нужен, иначе звук хранится в виде больших WAV |

Для упоминаемых в документации моделей MLX предполагается Apple Silicon; на других машинах используйте модели GGUF и смотрите [choosing-a-model.md](choosing-a-model.md).

## 3. Шаги вручную

Это команды, которые выполняет `scripts/setup-local.sh`. Замените `~/tts-ru`, если хотите другую папку.

**3.1 Зависимости проекта**
```sh
cd Visualize
corepack pnpm install --frozen-lockfile --ignore-scripts
```

**3.2 Окружение Python для локального сервера TTS**
```sh
python3.10 -m venv ~/tts-ru/venv-tts                  # или: uv venv --python 3.10 ~/tts-ru/venv-tts
~/tts-ru/venv-tts/bin/python -m pip install --upgrade pip
~/tts-ru/venv-tts/bin/python -m pip install torch piper-tts scipy soundfile numpy kokoro "misaki[zh]" pypinyin
# с uv вместо pip:  uv pip install --python ~/tts-ru/venv-tts/bin/python torch piper-tts scipy soundfile numpy kokoro "misaki[zh]" pypinyin
```
Для чего нужен каждый пакет: `piper-tts` (голоса Piper: русский, венгерский), `torch` и `scipy` (Silero), `kokoro` и `misaki[zh]` (китайские голоса Kokoro и их текстовый фронтенд), `pypinyin` (пиньинь с тонами), `soundfile` и `numpy` (звук).

**3.3 Модели голосов**
```sh
HF=https://huggingface.co/rhasspy/piper-voices/resolve/main
M=~/tts-ru/models/piper; mkdir -p $M ~/tts-ru/models/silero

# Piper (по 63 МБ каждый плюс небольшой .json). Набор по умолчанию: ruslan (ru), berta и imre (hu)
for v in ru/ru_RU/ruslan hu/hu_HU/berta hu/hu_HU/imre; do
  loc=$(basename $(dirname $v)); name=$(basename $v)
  for ext in onnx onnx.json; do curl -fL -C - -o $M/$loc-$name-medium.$ext $HF/$v/medium/$loc-$name-medium.$ext; done
done
# Дополнительные голоса, если нужны: ru/ru_RU/irina ru/ru_RU/denis ru/ru_RU/dmitri hu/hu_HU/anna zh/zh_CN/huayan

# Silero v5: русские голоса xenia, eugene, aidar, baya, kseniya (145 МБ). Используйте только этот официальный URL: файл является pickle Python.
curl -fL -C - -o ~/tts-ru/models/silero/v5_ru.pt https://models.silero.ai/models/tts/ru/v5_ru.pt

# Kokoro-82M, только китайские голоса (загружается в кэш Hugging Face, ~/.cache/huggingface)
~/tts-ru/venv-tts/bin/python -c 'from huggingface_hub import snapshot_download as s; print(s("hexgrad/Kokoro-82M", allow_patterns=["config.json","kokoro-v1_0.pth","voices/zf_*.pt","voices/zm_*.pt"]))'

# Kokoro, английские голоса (kokoro-js: одна загрузка в кэш node)
node scripts/lib/probe-kokoro.mjs warm
```
После этого сервер TTS работает офлайн: он выставляет `HF_HUB_OFFLINE=1`, если только вы не запустите его с `TTS_ALLOW_DOWNLOAD=1`.

**3.4 Навык и модели**
```sh
scripts/viz-claude.sh --install-skill                  # ~/.claude/skills/visualize -> этот репозиторий (символическая ссылка)
ollama pull qwen4:35b-a3b                             # модель, для которой сделаны все измерения в документации; см. choosing-a-model.md
```
Названия моделей в этой документации соответствуют тем, что установлены на машине, где проводились измерения. Если названия нет в вашей библиотеке Ollama, `scripts/viz-ru.sh doctor` и [choosing-a-model.md](choosing-a-model.md) подскажут, что искать вместо неё (вызов инструментов, контекст 64k, помещается в память).

**3.5 Запуск сервера вручную и проба** (нужно только для отладки; `viz-ru.sh` делает это сам)
```sh
TTS_MODELS=~/tts-ru/models ~/tts-ru/venv-tts/bin/python tools/tts-server/server.py --port 8880 &
curl -s localhost:8880/health
curl -s localhost:8880/v1/audio/speech -d '{"input":"Szia, ez egy teszt.","voice":"piper-berta"}' -o /tmp/hu.wav && afplay /tmp/hu.wav   # Linux: aplay
curl -s localhost:8880/v1/pinyin -d '{"text":"你好"}'
kill %1                                               # остановить только что запущенный сервер
```

## 4. Проверка работы
```sh
scripts/setup-local.sh --check          # файлы, модули Python и настоящий синтез на каждом языке
scripts/viz-ru.sh doctor                # модели Ollama, ранжированные для этой машины
scripts/viz-ru.sh config                # действующие настройки (найденный Python для TTS, модели, папки)
scripts/viz-ru.sh --auto "how a lock works"      # первая настоящая страница: docs/usage.md
```
`--check` запускает собственный сервер на порту 8899 (меняется через `SETUP_TEST_PORT`) и снова его останавливает; сервер, который вы запустили на 8880, он не трогает.

## 5. Лицензии

Загрузка модели означает согласие с её лицензией; установщик выводит это и спрашивает заранее. Решение за вас он не принимает.

| Компонент | Лицензия, насколько нам известно | Примечание |
|---|---|---|
| Kokoro-82M (английские и китайские голоса) | Apache-2.0 | |
| Голоса Piper | у каждого голоса своя, см. его карточку модели на <https://huggingface.co/rhasspy/piper-voices> | проверьте голоса, которые оставляете |
| Silero v5 (русские xenia, eugene ...) | собственная лицензия Silero, предположительно CC BY-NC-SA 4.0 (некоммерческая); **здесь не проверялась** | прочитайте <https://github.com/snakers4/silero-models> перед коммерческим использованием. Без неё для русского у вас остаётся Piper ruslan |
| XTTS-v2 (необязательно, раздел 7) | Coqui Public Model License, некоммерческая | по умолчанию не устанавливается |
| LLM, загруженные через Ollama | у каждой своя | см. страницу каждой модели |

## 6. Диск и время

Измерено на этой машине, из пустой папки с пустым кэшем Hugging Face (`HF_HOME` указывает на новую папку), набор по умолчанию, `--no-skill`:

| Часть | Размер |
|---|---|
| Окружение Python (`venv-tts`) | 2,0 ГБ |
| Голоса Piper (3) | 183 МБ |
| Silero v5 | 144 МБ |
| Китайские веса Kokoro (кэш Hugging Face) | 316 МБ |
| Общее время запуска | точно не измерялось; примерно от 10 до 20 минут при обычном соединении, в основном загрузки torch и Silero |

LLM отдельные и большие (35B-модель типа mixture-of-experts занимает десятки ГБ). Дополнительные голоса Piper занимают около 63 МБ каждый.

## 7. Дополнительные опции

- **Больше голосов:** `scripts/setup-local.sh --all-voices`; системные голоса macOS (`say-tunde`, `say-tingting`, `say-meijia`) ничего устанавливать не требуют.
- **XTTS-v2** (многоязычная модель клонирования голоса, медленнее, некоммерческая лицензия): только для экспериментов, конвейер её не использует. `~/tts-ru/venv-tts/bin/python -m pip install "coqui-tts[codec]"`, затем вы сами принимаете лицензию, когда она спросит (скрипт бенчмарка выставляет `COQUI_TOS_AGREED=1` только потому, что его автор лицензию принял; не копируйте эту строку, если вы её не принимали).
- **Бенчмарк голосов** (`tools/tts-bench`): сравнивает голоса по обратному преобразованию речи в текст. Требует `mlx-whisper jiwer num2words` в отдельном окружении (Apple Silicon): `python3 -m venv ~/tts-ru/venv-asr && ~/tts-ru/venv-asr/bin/pip install mlx-whisper jiwer num2words`. Использование описано в [local-russian-voice.md](local-russian-voice.md).

## 8. Удаление
```sh
rm -rf ~/tts-ru                                       # окружение Python и модели голосов
rm -rf ~/.cache/huggingface/hub/models--hexgrad--Kokoro-82M      # китайские веса Kokoro
rm ~/.claude/skills/visualize                         # ссылка на навык (символическая; репозиторий остаётся)
ollama rm qwen4:35b-a3b                               # любая загруженная вами модель
```

## 9. Решение проблем
| Симптом | Причина и решение |
|---|---|
| `No matching distribution found for kokoro` | Python 3.13 или новее: используйте 3.10–3.12 (`brew install python@3.10` или `uv`) |
| установка `torch` огромная или медленная | это нормально, около 2 ГБ; кэш pip делает вторую установку быстрой |
| `Python 3.10-3.12 or uv` is MISSING | установите что-то одно из этого ([раздел 2](#2-что-нужно-заранее)) и запустите снова |
| `Silero ... MISSING` после неудачной загрузки | запустите скрипт снова: загрузка продолжится |
| китайский голос офлайн падает с ошибкой Hugging Face | весов нет в кэше: запустите `scripts/setup-local.sh` или один раз запустите сервер с `TTS_ALLOW_DOWNLOAD=1` |
| `port 8899 is busy` в `--check` | работает другой тестовый сервер: `SETUP_TEST_PORT=8898 scripts/setup-local.sh --check` |
| английский голос падает в `--check` | при первом английском запуске модель один раз скачивается из интернета: `node scripts/lib/probe-kokoro.mjs warm` |
| `not interactive: ... re-run with --yes` | вы передали скрипт через конвейер; прочитайте план (`--dry-run`) и добавьте `--yes` |
| Chrome не найден | установите Chrome/Chromium или задайте `CHROME_PATH`; он нужен только для проверок в браузере и превью каталога |
| имя модели из документации не находится через `ollama pull` | используйте `scripts/viz-ru.sh doctor` и [choosing-a-model.md](choosing-a-model.md), чтобы подобрать эквивалент |
