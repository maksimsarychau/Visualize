# Как этим пользоваться: все команды

Язык: [English](../usage.md) | Русский

Справочник по запуску навыка на локальных моделях: один запрос, пакет запросов, настройки, каталог, языки и голоса, работа с готовыми проектами. Всё, что описано, существует в репозитории; места, которые не запускались на реальной модели, помечены.

Содержание: [быстрый старт](#1-быстрый-старт) · [один запрос](#2-один-запрос-viz-rush) · [пакет запросов](#3-пакет-запросов-batch) · [настройки и модели](#4-настройки-модели-профили) · [каталог](#5-каталог-всех-визуализаций) · [языки, голоса, смешанные языки](#6-языки-голоса-смешанный-режим) · [готовый проект](#7-работа-с-готовым-проектом) · [скрипты по отдельности](#8-скрипты-по-отдельности) · [TTS-сервер](#9-tts-сервер-вручную) · [где что лежит](#10-где-что-лежит) · [проблемы](#11-проблемы-и-решения)

## 1. Быстрый старт

Один раз (подробности в [ollama.md](ollama.md) и [local-russian-voice.md](local-russian-voice.md)):
```sh
cd ~/src/video/Visualize
corepack pnpm install --frozen-lockfile --ignore-scripts      # зависимости
scripts/viz-claude.sh --install-skill                           # ~/.claude/skills/visualize -> этот репозиторий
ollama pull qwen4:35b-a3b                                      # модель с поддержкой инструментов
scripts/viz-ru.sh doctor                                       # проверка железа и моделей
```
Нужны: Node 24+, запущенный Ollama, CLI `claude`, окружение TTS `~/tts-ru/venv-tts` (или старое `venv-xtts`) с моделями в `~/tts-ru/models` (создание описано в local-russian-voice.md).

Без ручной настройки: `scripts/setup-local.sh` (алиас `viz-ru.sh setup`) делает всё перечисленное и скачивает голоса: [install.md](install.md).

**Вариант с английским первым: `scripts/viz-local.sh`.** Тот же конвейер, опции и подкоманды, что у `viz-ru.sh` (`batch`, `index`, `doctor`, `config`, `setup`), но страница пишется по-английски, открывается на английском и по умолчанию содержит **только английский** (без перевода, самый быстрый запуск) независимо от языка вопроса. Остальные языки включаются на запуск: `--fast` = en + ru, `--all-languages` = en + ru + hu + zh, `--langs en,zh` = любой набор (английский всегда первый). `-l ru` меняет базовый язык на один запуск. Оба флага работают и в `viz-ru.sh`. Это тонкая обёртка над `viz-ru.sh` (задаёт `VIZ_LANG_FIRST=en`), поэтому оба скрипта всегда ведут себя одинаково. Сам Claude Code на локальной модели (без перевода и озвучки) это `scripts/viz-claude.sh`.
```sh
scripts/viz-local.sh --auto "how a lock works"                 # только английский
scripts/viz-local.sh --fast --auto "how a lock works"          # английский + русский
scripts/viz-local.sh --all-languages --auto "how a lock works" # en, ru, hu, zh
scripts/viz-local.sh --fast batch topics.txt                   # батч, английский + русский
```

Дальше три команды покрывают почти всё:
```sh
scripts/viz-ru.sh --auto "как работает фильтр Блума"           # одна визуализация, видно каждый шаг
scripts/viz-ru.sh batch topics.txt                             # много тем подряд
scripts/viz-ru.sh index                                        # обновить каталог ~/src/visualize/index.html
```

## 2. Один запрос: `viz-ru.sh`

```sh
scripts/viz-ru.sh [опции] "тема"
```
Что происходит: 1) локальная модель строит страницу на языке вопроса; 2) локальная модель переводит реплики и все подписи страницы на остальные языки; 3) каждый голос озвучивает каждый шаг; 4) страница пересобирается, в неё записывается итог по времени и токенам; 5) проверка в headless Chrome (все языки, ничего не осталось непереведённым); 6) каталог обновляется, страница открывается. TTS-сервер скрипт сам запускает и сам останавливает.

Режимы:
| Команда | Что делает |
|---|---|
| `viz-ru.sh "тема"` | интерактивная сессия Claude Code (спрашивает разрешения); токены агента не считаются |
| `viz-ru.sh --auto "тема"` | без вопросов, живой пронумерованный лог шагов, полная статистика. Основной режим |
| `viz-ru.sh --auto --continue` | продолжить последнюю сессию агента (после таймаута или остановки) и довести страницу |
| `viz-ru.sh --finish ПАПКА` | без агента: заново перевести, озвучить, собрать статистику для готового проекта (см. [раздел 7](#7-работа-с-готовым-проектом)) |

Опции (все необязательны):
| Опция | Значение |
|---|---|
| `-m, --model МОДЕЛЬ` | модель-агент (и перевода, если не задан `--translate-model`) |
| `--translate-model МОДЕЛЬ` | отдельная модель для перевода |
| `-o, --out ПАПКА` | куда класть проекты (по умолчанию `~/src/visualize`) |
| `-l, --lang ru\|en\|hu\|zh` | язык, на котором агент пишет страницу; по умолчанию определяется по вопросу (есть кириллица: `ru`, иначе `en`) |
| `--langs ru,en,hu,zh` | языки готовой страницы (по умолчанию четыре); базовый язык добавляется сам |
| `--fast` / `--all-languages` | сокращения: `en,ru` / `en,ru,hu,zh`. Работают и в `batch`. В `viz-local.sh` по умолчанию только английский |
| `--voices "ru=silero-xenia,silero-eugene;zh=kokoro-zf_xiaoyi"` | свои голоса по языкам |
| `--profile ИМЯ`, `--config ФАЙЛ` | профиль и файл настроек ([раздел 4](#4-настройки-модели-профили)) |
| `--no-i18n` | только агент: без перевода и озвучки |
| `--no-open` | не открывать страницу в конце |

Примеры:
```sh
scripts/viz-ru.sh --auto "как работает замок"                              # всё по умолчанию, 4 языка
scripts/viz-ru.sh --auto --langs ru,en "как работает замок"                # вдвое легче и быстрее
scripts/viz-ru.sh --auto -l en "how a lock works"                          # страница пишется по-английски
scripts/viz-ru.sh --auto --profile fast "как работает замок"               # профиль из конфига
scripts/viz-ru.sh --auto -m qwen3.8:27b-mlx --translate-model qwen3.5:9b "how a lock works"
scripts/viz-ru.sh --auto --no-i18n "как устроен компилятор"                # потом: --finish
```
Результат: `~/src/visualize/<slug>/dist/<slug>.html` (один файл, работает офлайн) и `stats.json` рядом. Время: сам агент от десятков минут до часа с лишним (Bloom: около 70 минут на `qwen4:35b-a3b`); этап после агента на 7 шагах и 4 языках около 8 минут (перевод 4, озвучка 3), на 2 языках около 2,6 минут.

Прерывание: Ctrl-C останавливает; при таймауте или остановке `viz-ru.sh --auto --continue` продолжит с того места.

Запуск без перевода и озвучки, но в Claude Code на локальной модели: `scripts/viz-claude.sh "тема"` (интерактивно), `-m МОДЕЛЬ`, `-p` (разово, без диалога), `--install-skill`.

## 3. Пакет запросов: `batch`

```sh
scripts/viz-ru.sh batch topics.txt                          # файл: .txt, .json или .yaml
scripts/viz-ru.sh batch "как работает замок" "how DNS works"  # темы в командной строке
scripts/viz-ru.sh batch topics.yaml --profile fast
scripts/viz-ru.sh batch topics.txt --dry-run                # только показать план
scripts/viz-ru.sh batch --resume                            # продолжить последний незавершённый пакет
scripts/viz-ru.sh batch --resume 20261213-170644            # конкретный пакет
scripts/viz-ru.sh batch topics.txt --only 2,3               # выполнить только пункты 2 и 3
scripts/viz-ru.sh batch topics.txt --stop-on-error --timeout 90
```
### Пример, который можно показать и запустить

В репозитории лежит готовый пакет из четырёх тем в трёх форматах: `docs/examples/batch/topics.txt` (разные настройки в строках), `topics.yaml`, `topics.json`. В пакете обычная тема, лёгкая версия на двух языках, смешанный русско-китайский урок с произношением и тема на английском с другим профилем.
```sh
cd ~/src/video/Visualize

# 1. посмотреть план, ничего не запуская (секунды)
scripts/viz-ru.sh batch docs/examples/batch/topics.txt --dry-run

# 2. собрать весь пакет на локальных моделях (часы; ночью под caffeinate)
caffeinate -i scripts/viz-ru.sh batch docs/examples/batch/topics.txt 2>&1 | tee ~/batch.log

# 3. если что-то упало или прервали Ctrl-C: продолжить с места остановки
scripts/viz-ru.sh batch --resume

# 4. открыть каталог со всеми результатами
open ~/src/visualize/index.html
```
Короткая версия без файла (две темы прямо в командной строке, два языка, быстрый профиль):
```sh
scripts/viz-ru.sh batch --profile fast \
  "как работает замок с цилиндровым механизмом" \
  "как устроен DNS: что происходит, когда вводишь адрес сайта"
```
Тот же пакет из YAML или JSON: `scripts/viz-ru.sh batch docs/examples/batch/topics.yaml` (или `.json`). Первые прогоны проверьте на одной-двух темах: время одной темы зависит от модели (до часа с лишним на `qwen4:35b-a3b`).

Темы выполняются строго по очереди (одна модель в памяти). Каждая тема это обычный `viz-ru.sh --auto --no-open`. Упавшая тема не останавливает очередь, если нет `--stop-on-error`.

Опции: `--profile`, `--config`, `--timeout МИН` (на одну тему, по умолчанию 180), `--only N,M`, `--dry-run`, `--stop-on-error`, `--resume [ID]`. Папка вывода задаётся в конфиге или опцией `out` пункта.

**Формат 1: текстовый список.** Одна тема на строку, `#` комментарии, перед темой в квадратных скобках можно задать опции этой строки:
```
# topics.txt
как работает фильтр Блума
[model=qwen3.8:27b-mlx langs=ru,en] how a lock works
[profile=fast base=ru] как устроен DNS
[translate=qwen3.5:9b langs=ru,zh] объясни по-русски китайские слова про семью
```
**Формат 2: JSON.** Массив тем или объект:
```json
{
  "defaults": { "profile": "fast" },
  "items": [
    "как работает замок",
    { "topic": "how DNS works", "model": "qwen3.8:27b-mlx", "langs": ["ru", "en"] }
  ]
}
```
**Формат 3: YAML** (подмножество: `defaults:` с `ключ: значение`, `items:` со строками `- тема` или `- topic: ...` и вложенными ключами; списки `ru, en` или `[ru, en]`; всё сложнее пишите в JSON):
```yaml
defaults:
  profile: fast
items:
  - как работает замок
  - topic: how DNS works
    model: qwen3.8:27b-mlx
    langs: [ru, en]
```
Ключи пункта: `topic`, `model` (агент), `translate`, `langs`, `voices`, `base` (язык вопроса), `profile`, `out`, `timeout` (минуты). Приоритет: конфиг < профиль < переменные окружения < `defaults` пакета < пункт < командная строка.

Что получаете в конце: таблица `OK / FAIL / WAIT` с временем и токенами по каждой теме, код возврата 1, если что-то упало. Состояние: `<папка вывода>/.viz-batch/<id>.json`, полный лог каждой темы: `<id>/<N>-<тема>.log`.

Ctrl-C: текущая тема останавливается, пункт остаётся «ожидает», код 130; `batch --resume` пропускает готовые и повторяет упавшие и ожидающие.

Ночной пакет, чтобы Mac не засыпал:
```sh
caffeinate -i scripts/viz-ru.sh batch topics.txt > ~/batch.log 2>&1
```
Статус проверки: разбор форматов, приоритет настроек, очередь, сбой, Ctrl-C, возобновление проверены на заглушке вместо `viz-ru.sh` (переменная `VIZ_RU_CMD` подменяет скрипт); **реальный пакет на модели не запускался**.

## 4. Настройки, модели, профили

Файл `viz.config.json` (у вас лежит в `~/src/visualize/viz.config.json`; образец: `viz.config.example.json`):
```sh
scripts/viz-ru.sh config                    # что действует сейчас и из какого файла
scripts/viz-ru.sh config --profile fast     # с профилем
scripts/viz-ru.sh doctor                    # ранжирование ваших моделей по правилам
scripts/viz-ru.sh doctor --write            # записать лучшую как профиль "auto"
node scripts/viz-config.mjs init --out ./viz.config.json     # создать файл-образец
```
Ключи: `outDir`, `models.agent|translate|describe`, `langs`, `voices`, `timeoutMin`, `ttsPort`, `ttsPython`, `ttsModels`, `profiles.<имя>`, `defaultProfile`. Где ищется файл, таблица ключей, правила выбора модели и таблица измерений: [choosing-a-model.md](choosing-a-model.md).

Переменные окружения (выше конфига, ниже командной строки): `VIZ_MODEL`, `VIZ_TRANSLATE_MODEL`, `VIZ_DESCRIBE_MODEL`, `VIZ_OUT`, `VIZ_LANGS`, `VIZ_VOICES`, `VIZ_TIMEOUT_MIN`, `VIZ_CONFIG` (путь к файлу), `TTS_PORT`, `TTS_PY`, `TTS_MODELS`.

## 5. Каталог всех визуализаций

```sh
scripts/viz-ru.sh index                     # пересобрать ~/src/visualize/index.html (и так происходит после каждого viz-ru.sh)
scripts/viz-ru.sh index ПАПКА               # другая папка
scripts/viz-ru.sh index --no-preview        # без скриншотов (быстрее)
scripts/viz-ru.sh index --describe qwen4:35b-a3b    # локальная модель пишет описание там, где его нет
```
Открывайте `index.html` двойным щелчком (данные встроены, работает с диска). Поиск, фильтр по языку, сортировка, переключатель RU/EN. Кнопка «Выбрать папку…» (Chrome/Edge) читает подпапки вживую без пересборки. На GitHub Pages страница сама подтягивает свежий `index.json`. Выкладка на GitHub, размеры, что коммитить: [batch-and-catalog.md](batch-and-catalog.md).

## 6. Языки, голоса, смешанный режим

Языки: `ru`, `en`, `hu`, `zh`. Голоса по умолчанию (первый основной):
| Язык | Голоса |
|---|---|
| ru | `silero-xenia`, `silero-eugene` (ещё: `piper-ruslan`, `piper-irina`, `piper-denis`, `piper-dmitri`, `silero-aidar`, `silero-baya`, `silero-kseniya`) |
| en | `af_heart`, `am_michael` (Kokoro, встроенный) |
| hu | `piper-berta`, `piper-imre` (ещё: `piper-anna`, `say-tunde` только macOS) |
| zh | `kokoro-zf_xiaobei`, `kokoro-zf_xiaoyi`, `kokoro-zm_yunjian` (ещё: `kokoro-zf_xiaoni`, `kokoro-zf_xiaoxiao`, `kokoro-zm_yunxi`, `piper-huayan`, `say-tingting`, `say-meijia` только macOS) |

Свои голоса: `--voices "ru=piper-ruslan,silero-xenia;zh=kokoro-zf_xiaoyi"` (первый в списке по умолчанию) либо ключ `voices` в конфиге.

В плеере: кнопки языков и выпадающий список голосов справа сверху; выбор запоминается в браузере. Переключение меняет озвучку, субтитры, подписи плеера и весь текст сцены. Ограничения словаря: переводятся строки, которые появились при автоматическом обходе всех шагов и вариантов; текст, нарисованный на canvas, и сообщения для редких значений ползунков могут остаться на исходном языке; перевод делает локальная модель, короткие подписи стоит просмотреть глазами.

**Смешанные языки** (например, объяснение по-русски, китайские слова с произношением). Достаточно сказать это в вопросе:
```sh
scripts/viz-ru.sh --auto "объясни по-русски 10 китайских слов про семью: иероглифы, значение и произношение"
```
Агент получает правило оборачивать иностранные слова тегом `<zh>иероглифы|перевод</zh>` (для венгерского `<hu>szó|перевод</hu>`). Текст до `|` читает голос того языка, часть после `|` это значение для подписи. В плеере: пиньинь с тонами над иероглифами в субтитрах, чипы «▶ 你好 nǐ hǎo — здравствуйте» над субтитрами, клик по чипу повторяет слово. На других языках страницы китайский остаётся китайским, переводится только значение. Если пишете страницу вручную, теги кладёте в `narration` шага. Пример-демо: `~/src/visualize/zh-words-demo`. Ограничения: пиньинь многозначных иероглифов берётся из словаря pypinyin, тоны сандхи не отмечаются.

## 7. Работа с готовым проектом

Все операции ниже идут без агента, офлайн:
```sh
# заново перевести и озвучить (все языки, голоса, словарь, статистика, проверка)
scripts/viz-ru.sh --finish ~/src/visualize/bloom-filter

# только два языка и другие голоса
scripts/viz-ru.sh --finish ~/src/visualize/bloom-filter --langs ru,en --voices "ru=piper-ruslan;en=af_heart"

# страница на английском в основе
scripts/viz-ru.sh --finish ~/src/visualize/some-lesson -l en

# обновили плеер (src/studio/director.mjs): пересобрать, не переводя заново (словарь и статистика сохраняются)
node scripts/studio-rebuild.mjs ~/src/visualize/bloom-filter

# проверить переключатель языков в Chrome (скриншоты по желанию)
node scripts/check-i18n.mjs ~/src/visualize/bloom-filter/dist/bloom-filter.html --shots /tmp/shots
```
`--finish` всегда переводит и озвучивает заново целиком (добавить один язык к готовой странице без повторного перевода остальных нельзя). По умолчанию базовый язык при `--finish` русский, для другого укажите `-l`. Если во время `--finish` падает перевод, смотрите [раздел 11](#11-проблемы-и-решения).

## 8. Скрипты по отдельности

Нужны, если хотите выполнить один шаг вручную. TTS-сервер для них должен быть запущен ([раздел 9](#9-tts-сервер-вручную)).
| Скрипт | Назначение, главные флаги |
|---|---|
| `scripts/studio-i18n.mjs` | перевод реплик и озвучка всех языков и голосов в `voice.json` v2. `--from-html СТРАНИЦА --out voice.json --base ru --langs ru,en,hu,zh --voices "..." --llm-model М --tts-url http://127.0.0.1:8880/v1 --stats-out f.json` |
| `scripts/studio-dict.mjs` | обход страницы в Chrome, перевод всех видимых строк, словарь внутрь страницы. `--html СТРАНИЦА --base ru --langs ... --llm-model М [--dump f.json]` |
| `scripts/studio-stats.mjs finish` | время и токены в страницу и `stats.json`. `--project ПАПКА --html СТРАНИЦА --wall СЕК [--agent f --i18n f --dict f]` |
| `scripts/studio-rebuild.mjs ПАПКА` | пересборка страницы с сохранением словаря и статистики |
| `scripts/studio-voice.mjs` | озвучка одного языка в `voice.json` v1 (старый путь, английский Kokoro по умолчанию). `--from-html СТРАНИЦА --out voice.json [--lang ru] [--voice ИМЯ]` |
| `scripts/narrate-llm.mjs` | перевод реплик локальной моделью в файл шагов. `ШАГИ.json --out out.json --model М --lang ru\|en\|hu\|zh` |
| `scripts/check-i18n.mjs СТРАНИЦА` | проверка языков и голосов в Chrome, `--shots ПАПКА` |
| `scripts/viz-progress.mjs` | превращает поток `claude -p --output-format stream-json --verbose` в читаемый лог шагов (`--stats-out f.json`) |
| `scripts/viz-index.mjs`, `viz-batch.mjs`, `viz-config.mjs` | то же, что `viz-ru.sh index`, `batch`, `config/doctor`; у каждого есть `--help` или usage в шапке файла |
| `tools/tts-bench/` | сравнение голосов (`synth.py`, `synth_lang.py`, `score.py`, `report.py`), см. local-russian-voice.md |

Адреса и модели можно задать флагами (`--llm-url`, `--tts-url`) или переменными `LLM_URL`, `LLM_MODEL`, `LLM_API_KEY`, `TTS_URL`. Всё по умолчанию локально: Ollama `http://127.0.0.1:11434/v1` и TTS `http://127.0.0.1:8880/v1`; текст озвучки на внешние сервисы не уходит.

## 9. TTS-сервер вручную

`viz-ru.sh` сам запускает и останавливает сервер. Вручную (для отдельных скриптов):
```sh
TTS_MODELS=~/tts-ru/models ~/tts-ru/venv-tts/bin/python tools/tts-server/server.py --port 8880 &
curl -s localhost:8880/health                                   # список голосов
curl -s localhost:8880/v1/audio/speech -d '{"input":"Привет","voice":"silero-xenia"}' -o /tmp/t.wav
curl -s localhost:8880/v1/pinyin -d '{"text":"你好"}'            # {"pinyin": "nǐ hǎo"}
```
Слушает только `127.0.0.1`. Свой запуск лучше делать на другом порту (`--port 8890`, и `TTS_PORT=8890` для `viz-ru.sh`), чтобы не делить сервер с другим прогоном. Останавливайте только то, что запустили сами: если остановить сервер, которым пользуется другой прогон, у него будет `fetch failed` и страница останется без звука.

## 10. Где что лежит

```
~/src/visualize/                 папка вывода (outDir)
  viz.config.json                настройки
  index.html, index.json         каталог
  .viz-batch/                    очереди и логи пакетов
  <проект>/
    build.mjs, scene.mjs, model.mjs   исходники страницы (пишет агент)
    dist/<проект>.html           готовая страница, один файл
    voice.json                   озвучка (дублирует аудио из страницы, в git не нужен)
    stats.json                   время и токены по запускам
    viz-meta.json, preview.jpg   данные карточки каталога
    shots/                       скриншоты проверки
/tmp/viz-ru-<время>.jsonl        сырой лог агента последнего запуска (для отладки)
~/tts-ru/                        окружения и модели TTS
```

## 11. Проблемы и решения
| Симптом | Что делать |
|---|---|
| `model '...' is not pulled` | `ollama pull МОДЕЛЬ`; `viz-ru.sh doctor` покажет, что есть |
| `Ollama is not running` | запустить приложение Ollama или `ollama serve` |
| `skill not installed` | `scripts/viz-claude.sh --install-skill` |
| `TTS python not found` | выполнить `scripts/setup-local.sh` ([install.md](install.md)) или задать `TTS_PY` |
| `TTS server did not start` | смотреть `/tmp/viz-ru-tts.log` |
| на странице нет звука | `voice.json` не создан: шаг озвучки упал. Запустите `viz-ru.sh --finish ПАПКА`, посмотрите ошибку |
| `fetch failed` при переводе или озвучке | локальный сервер (Ollama или TTS) был остановлен или перезапущен в этот момент; повторите `--finish` |
| агент остановился по таймауту, страницы нет | `viz-ru.sh --auto --continue` |
| агент забывает план, повторяется | мал контекст модели: нужно 64k и больше ([choosing-a-model.md](choosing-a-model.md)) |
| шаг занимает минуты, Mac тормозит | модель слишком большая для памяти (больше 65% RAM): меньшая модель или MoE |
| `check-i18n` ругается на кириллицу в другом языке | либо строка не попала в словарь (редкое состояние сцены), либо это данные урока в кавычках; смотрите список строк в выводе |
| `unknown key` / `profile ... is not defined` | опечатка в `viz.config.json` или в `--profile` |
| каталог не показывает новый проект | `viz-ru.sh index`; нужен `dist/*.html` в папке проекта |

Где ещё смотреть: [ollama.md](ollama.md) (Ollama, Claude Code, Codex, безопасность), [choosing-a-model.md](choosing-a-model.md), [batch-and-catalog.md](batch-and-catalog.md), [local-russian-voice.md](local-russian-voice.md), `CLAUDE.md` (карта кода).
