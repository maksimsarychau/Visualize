<p align="center"><a href="README.md">English</a> | Русский</p>

<h1 align="center">Visualize</h1>

<p align="center">
  <b>Превратите запрос в одну строку в интерактивное 3D-сечение или тактильное объяснение с голосом, которому можно доверять.</b><br>
  Объёмный WebGL 3D CAD для физических машин и устройств · тактильные приборы в стиле Braun/Rams для алгоритмов и систем.<br>
  Работает на проверенной симуляционной модели, прогоняется в headless Chrome и заверяется двумя независимыми рецензентами со свежим контекстом.
</p>

<p align="center">
  <a href="#подключение-к-агенту"><img src="https://img.shields.io/badge/Claude_Code-skill-1b1b19?style=flat-square&logo=claude&logoColor=white" alt="Claude Code skill"></a>
  <a href="#подключение-к-агенту"><img src="https://img.shields.io/badge/Codex-skill-1b1b19?style=flat-square" alt="Codex skill"></a>
  <a href="#подключение-к-агенту"><img src="https://img.shields.io/badge/Antigravity-skill-1b1b19?style=flat-square" alt="Antigravity skill"></a>
  <a href="https://agentskills.io"><img src="https://img.shields.io/badge/Agent_Skills-open_standard-1b1b19?style=flat-square" alt="Agent Skills open standard"></a>
  <a href="#требования"><img src="https://img.shields.io/badge/node-%E2%89%A5%2024-1b1b19?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node 24 or later"></a>
  <a href="SKILL.md"><img src="https://img.shields.io/badge/version-3.2.0-c85a17?style=flat-square" alt="Version 3.2.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-1b1b19?style=flat-square" alt="MIT license"></a>
  <a href="https://github.com/Aaryan1524/Visualize/actions/workflows/ci.yml"><img src="https://github.com/Aaryan1524/Visualize/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

<p align="center">
  <a href="#полностью-локально-установка">Полностью локально</a> ·
  <a href="#быстрый-старт-за-30-секунд">Быстрый старт</a> ·
  <a href="#примеры-работ">Примеры</a> ·
  <a href="#архитектура">Архитектура</a> ·
  <a href="#почему-он-не-галлюцинирует">Проверка</a> ·
  <a href="#подключение-к-агенту">Подключение</a> ·
  <a href="#примеры-запросов">Запросы</a> ·
  <a href="#требования">Требования</a>
</p>

<p align="center">
  <a href="https://github.com/Aaryan1524/Visualize/releases/download/v3.1.0/turbofan-studio-demo.mp4"><img src=".github/assets/turbofan-studio.gif" width="820" alt="High-Bypass Turbofan Jet Engine complete 7-step 3D cutaway demo: spinning matte-clay blades, diffused volumetric blue bypass air, flickering annular combustor flames, blazing red-orange exhaust, Airliner 8:1 to Fighter 1:1 morph, and Dark Obsidian studio mode."></a>
</p>

<p align="center"><sub><b>Двухконтурный турбореактивный двигатель — полная демонстрация из 7 шагов</b> — создана из запроса <code>/visualize explain how a jet engine works</code>.<br>Ортографический матовый «глиняный» 3D CAD, процедурный GLSL-воздушный поток и реактивная струя в объёме, облёт камеры в стиле Dim &amp; Illuminate, морфинг Airliner (8:1) ↔ Fighter (1:1), светлая и тёмная темы.<br><a href="https://github.com/Aaryan1524/Visualize/releases/download/v3.1.0/turbofan-studio-demo.mp4"><b>▶ Смотреть полную демонстрацию в HD (MP4, 1280×800)</b></a> · <a href="https://github.com/Aaryan1524/Visualize/releases/download/v3.1.0/turbofan-studio-tour.mp4"><b>▶ Тур с голосом (MP4, со звуком)</b></a></sub></p>

## Полностью локально (установка)

Полностью локальный вариант (Ollama + локальные голоса, без облачных сервисов). English: [docs/install.md](docs/install.md). Для Claude Code / Codex / Antigravity без локальных моделей см. [Подключение к агенту](#подключение-к-агенту) ниже.

```sh
git clone https://github.com/maksimsarychau/Visualize.git && cd Visualize   # или откройте свою копию
scripts/setup-local.sh --dry-run          # посмотреть план, ничего не меняя
scripts/setup-local.sh                    # установка: зависимости, окружение ~/tts-ru, голоса, skill (спросит один раз, покажет лицензии)
scripts/setup-local.sh --check            # проверить уже установленное
scripts/viz-ru.sh doctor                  # какая из ваших моделей Ollama подходит этой машине
scripts/viz-ru.sh --auto "как работает замок"          # первая страница: ru, en, hu, zh с озвучкой
scripts/viz-local.sh --auto "how a lock works"         # то же, но только английский (быстрее); --fast = en+ru, --all-languages = все четыре
```

Скрипт установки: [`scripts/setup-local.sh`](scripts/setup-local.sh) (короткая форма: `scripts/viz-ru.sh setup`). Голоса и окружение он кладёт в `~/tts-ru` (другое место: `--dir`), модель Ollama скачивается флагом `--pull MODEL`. Нужны Node 24+, Python 3.10 до 3.12 (или `uv`), Ollama и CLI `claude`. Проверено на macOS (Apple Silicon); Linux не проверялся, Windows не поддерживается.

Подробнее: [установка](docs/ru/install.md) · [все команды](docs/ru/usage.md) · [выбор модели](docs/ru/choosing-a-model.md) · [батч и каталог](docs/ru/batch-and-catalog.md).

---

## Примеры работ

По одному превью на каждый урок. Выберите картинку со ссылкой, чтобы открыть интерактивный урок.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/raptor-engine.html"><img src="gallery/previews/raptor-engine.webp" width="380" alt="Cutaway of the rocket combustion chamber and propellant plumbing."></a><br>
      <b>Ракетный двигатель Raptor</b>
    </td>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/turbofan-studio.html"><img src="gallery/previews/turbofan-studio.webp" width="380" alt="Airflow through the fan, bypass duct, and engine core."></a><br>
      <b>Двухконтурный турбовентиляторный двигатель</b>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/assets/showcase-helion-polaris.jpg" width="380" alt="Cutaway of the pulsed-fusion chamber and magnets."><br>
      <b>Импульсный термоядерный реактор Helion Polaris</b>
    </td>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/v6-engine.html"><img src="gallery/previews/v6-engine.webp" width="380" alt="Six cylinders driving a shared crankshaft."></a><br>
      <b>Двигатель внутреннего сгорания V6</b>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/asml-euv.html"><img src="gallery/previews/asml-euv.webp" width="380" alt="The light path through an EUV lithography machine."></a><br>
      <b>EUV-литография ASML</b>
    </td>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/mechazilla-catch.html"><img src="gallery/previews/mechazilla-catch.webp" width="380" alt="A launch tower catching a returning booster."></a><br>
      <b>Поимка ускорителя Mechazilla</b>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/assets/showcase-neuralink-n1.jpg" width="380" alt="The implant and electrode threads beneath the skull."><br>
      <b>Neuralink N1</b>
    </td>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/nvidia-rubin-nvl72.html"><img src="gallery/previews/nvidia-rubin-nvl72.webp" width="380" alt="Inside a rack-scale computing system."></a><br>
      <b>NVIDIA Vera Rubin NVL72</b>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/morphing-evtol.html"><img src="gallery/previews/morphing-evtol.webp" width="380" alt="The aircraft and its movable flight surfaces."></a><br>
      <b>Трансформируемый eVTOL</b>
    </td>
    <td width="50%" valign="top">
      <a href="https://aaryan1524.github.io/Visualize/lessons/tesla-roadster-thrusters.html"><img src="gallery/previews/tesla-roadster-thrusters.webp" width="380" alt="An illustrative thruster layout on a Roadster."></a><br>
      <b>Концепт реактивных движителей Tesla Roadster</b>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/assets/showcase-concert-grand-piano.jpg" width="380" alt="The piano and the mechanism that strikes its strings."><br>
      <b>Концертный рояль</b>
    </td>
    <td width="50%" valign="top">
      <img src=".github/assets/showcase-mitochondria-atp.jpg" width="380" alt="ATP synthase embedded in the inner mitochondrial membrane."><br>
      <b>Как митохондрии производят АТФ</b>
    </td>
  </tr>
</table>

---

## Быстрый старт за 30 секунд

Работает «из коробки» в **Claude Code**, **Codex** и **Antigravity** (и в любом агенте, совместимом с [Agent Skills](https://agentskills.io)).

**1. Клонируйте в папку skills вашего агента и установите зависимости один раз:**

```sh
# Claude Code
git clone https://github.com/Aaryan1524/Visualize.git ~/.claude/skills/visualize && cd ~/.claude/skills/visualize && npm install

# Codex
git clone https://github.com/Aaryan1524/Visualize.git ~/.agents/skills/visualize && cd ~/.agents/skills/visualize && npm install

# Antigravity (CLI)
git clone https://github.com/Aaryan1524/Visualize.git ~/.gemini/config/skills/visualize && cd ~/.gemini/config/skills/visualize && npm install
```

**2. Откройте новую сессию и попросите любую машину, явление, алгоритм или систему:**

```text
/visualize explain how a V6 engine works
```

*(В Codex вводите `$visualize ...`.)*

> **Полностью локально?** Одна команда ставит голоса и инструменты ([docs/ru/install.md](docs/ru/install.md)). Запускайте на своих моделях через Ollama (Claude Code или Codex), с локальной LLM для закадрового текста и русским голосом: см. [docs/ru/usage.md](docs/ru/usage.md) (все команды, с готовым примером батча), [docs/ru/ollama.md](docs/ru/ollama.md), [docs/ru/choosing-a-model.md](docs/ru/choosing-a-model.md) (какая модель, `viz.config.json`), [docs/ru/batch-and-catalog.md](docs/ru/batch-and-catalog.md) (несколько тем подряд, страница-каталог всего построенного) и [docs/ru/local-russian-voice.md](docs/ru/local-russian-voice.md) (голоса: русский, английский, венгерский, китайский). Все документы есть и по-английски: [docs/](docs/).

На выходе вы получаете **один автономный офлайн HTML-файл**: интерактивная 3D-орбита или тактильный 2D-прибор, светлая и тёмная темы, живая моноширинная телеметрия, офлайн-озвучка Kokoro, варианты What-If, ползунки Tune и проверенное моделью задание **Now You Try**.

---

## Архитектура

Visualize автоматически направляет каждый запрос (`src/studio/router.mjs`) в один из двух детерминированных движков отрисовки с жёстко заданной палитрой, обёрнутых в единую **Unified Frameless Director Shell** (`src/studio/director.mjs`):

| Движок | Визуальный язык | Для чего | Ключевые примитивы |
|---|---|---|---|
| **Engine A — 3D Physical CAD Studio** (`src/studio/engine-a.ts`) | Three.js Orthographic Matte-Clay + `EdgesGeometry` + `RoomEnvironment` + процедурные объёмные GLSL-шейдеры + демпфированные `OrbitControls` | **Любые физические объекты, машины, гидравлические/тепловые/оптические устройства, аппаратура, органы** | `cutawayCylinder`, `bladeRing`, `combustorRing`, `shaft`, `pipe`, `spring`, `gear`, `glassVessel`, `liquidVolume`, `gasVolume`, `pistonPlunger`, `mistCone`, `airVolume`, `jetPlume`, `flowRibbon`, `boxPlate`, `baseMount` |
| **Engine C — 2D Tactile Conceptual Studio** (`src/studio/engine-c.ts`) | Тактильные приборы Braun/Rams на тёплой чертёжной бумаге (`#f6f5f0`) / тёмном обсидиане (`#111317`) | **Алгоритмы, структуры данных, протоколы, распределённые системы, ML/трансформеры, математика, финансы, схемы** | `strip` (ступени/клавиши коммутатора), `track` (фрезерованная направляющая с пружинной дугой перестановки и вытеснением), `flowPipe` (линии пакетов), `arcLink` (единственная активная дуга Безье), `stageNode` |

### Встроенные ограничения
- **Color Lock:** конструкции используют строго 4 монохромных токена (`clayLight`, `clayMid`, `clayDark`, `graphite`). Насыщенные акценты (`orange`, `cobalt`, `ember`, `teal`, `gold`) зарезервированы для активных подсветок `focus[]` и невидимых сил (воздушный поток, пламя, давление, жидкости, активные пакеты).
- **Объёмный WebGL вместо жёстких трубок:** невидимые физические силы рисуются настоящими процедурными GLSL-шейдерами (дымка `airVolume` на fBM, выхлоп `jetPlume` с ромбами Маха, объёмное пламя `combustorRing`) с автоматической адаптацией к светлой/тёмной теме через `uDarkMode`.
- **Единый источник истины (`simModel`):** одна чистая функция управляет 3D/2D-анимацией, ненавязчивой телеметрией в правом верхнем углу и живой проверкой заданий `Now You Try` — без расхождений в арифметике.
- **Кинематографичный минимализм интерфейса:** не менее 85% холста свободно, Dim & Illuminate, Progressive Reveal, жёсткий бюджет выносок (не более 2 на шаг, без наложений), плавающая полоса субтитров и компактная нижняя панель-«таблетка».

---

## Почему он не галлюцинирует

Visualize выполняет строгий **6-шаговый студийный конвейер** в **Claude Code, Codex и Antigravity**:

```text
  Prompt ──▶ 1. ROUTE & SCAFFOLD  Auto-select Engine A (3D CAD) or Engine C (2D Tactile) via `new-studio.mjs`
         ──▶ 2. BUILD & TEST      Write tested `simModel()`, 60–140 line `scene.mjs`, and 5–7 step `build.mjs`
         ──▶ 3. CHROME GATE       `check-studio.mjs` verifies zero errors, valid telemetry, callouts, variants & themes
         ──▶ 4. DUAL VERIFIERS    2 parallel read-only fresh-context reviewers (Concept Auditor + Visual Director)
         ──▶ 5. REVIEW SEAL       `studio-review.mjs verify` enforces SHA-256 locks + passing Chrome stamp
         ──▶ 6. VOICE & SHIP      Offline Kokoro TTS narration (`studio-voice.mjs`) + final standalone HTML build
```

- **Никакой самооценки:** `studio-review.mjs` формирует два непересекающихся брифа для проверяющих со свежим контекстом (один проверяет `model.mjs` и конфигурацию без скриншотов; другой проверяет **только** 4 новых PNG без кода) и заверяет их SHA-256-хэшами, привязанными к HTML и штампу проверки Chrome.
- **Никаких проглоченных ошибок выполнения:** `check-studio.mjs` сразу падает при необработанных ошибках, неизвестных целях focus/camera, телеметрии `NaN` или `?`, а также при пересекающихся или обрезанных выносках.

---

## Подключение к агенту

Visualize следует открытому стандарту [Agent Skills](https://agentskills.io): этот репозиторий *и есть* папка skill.

| Агент | Команда установки | Вызов |
|---|---|---|
| **Claude Code** | `git clone https://github.com/Aaryan1524/Visualize.git ~/.claude/skills/visualize` | `/visualize …` |
| **Codex** | `git clone https://github.com/Aaryan1524/Visualize.git ~/.agents/skills/visualize` | `$visualize …` |
| **Antigravity (CLI)** | `git clone https://github.com/Aaryan1524/Visualize.git ~/.gemini/config/skills/visualize` | `/visualize …` |
| **Antigravity (App)** | `git clone https://github.com/Aaryan1524/Visualize.git ~/.gemini/antigravity/skills/visualize` | `/visualize …` |
| **Один проект** | Клонируйте в `.claude/skills/visualize` или `.agents/skills/visualize` внутри своего репозитория | как выше |

Установите зависимости один раз внутри клонированной папки:

```sh
cd <your-visualize-folder> && npm install
```

Запустите новую сессию агента, и всё готово. Обновляйте в любой момент командой `git pull`.

<details>
<summary><b>Устранение проблем: песочница Codex и headless-разрешения Antigravity</b></summary>

<br>

- **Codex:** headless-проверки Chrome (`check-studio.mjs`) могут блокироваться песочницей Codex, при этом HTML всё равно собирается без ошибок. Разрешите запуск `check-studio.mjs` вне песочницы, когда появится запрос, или выполните в терминале `node ~/.agents/skills/visualize/scripts/check-studio.mjs dist/<slug>.html --shots <dir>`.
- **Antigravity (`agy -p`):** добавьте правила allow для `~/.gemini/config/skills/visualize` и `node ~/.gemini/config/skills/visualize/scripts/` в `permissions.allow` файла `settings.json`, чтобы запускать без подтверждений.

</details>

---

## Примеры запросов

```text
# Engine A — 3D Physical CAD & Volumetric WebGL
/visualize explain how a jet engine works
/visualize explain how a V6 internal combustion engine works
/visualize explain how a perfume atomizer sprays mist
/visualize explain how a lithium-ion battery charges and discharges
/visualize explain how a mechanical watch escapement keeps time

# Engine C — 2D Tactile Conceptual Instruments
/visualize explain how multi-agent orchestration works
/visualize explain how an LRU cache achieves O(1) lookup and eviction
/visualize explain how a TCP 3-way handshake and fast retransmit work
/visualize explain how transformer self-attention routes context across tokens
```

---

## Структура репозитория

<details>
<summary><b>Структура проекта и команды разработчика</b></summary>

<br>

```text
visualize/
├── SKILL.md                     Studio v3.1 pipeline, 2-Engine split & guardrails
├── src/studio/
│   ├── engine-a.ts              Engine A: Three.js Orthographic Matte-Clay 3D CAD + Volumetric WebGL shaders
│   ├── engine-c.ts              Engine C: 2D Tactile Conceptual Studio (strip, track, flowPipe, arcLink, stageNode)
│   ├── director.mjs             Unified Frameless Director Shell (telemetry, focus/reveal, callouts, challenges)
│   ├── studio-page.mjs          Standalone offline HTML bundler
│   └── router.mjs               Deterministic 2-Engine topic router
├── scripts/
│   ├── new-studio.mjs           Route & scaffold a new Engine A or Engine C studio project
│   ├── check-studio.mjs         Headless Chrome runtime, telemetry, callout & visual screenshot gate
│   ├── studio-review.mjs        Dual fresh-context verifier brief generator & SHA-256 verification gate
│   └── studio-voice.mjs         Offline Kokoro TTS narration with technical-token normalization
├── references/
│   ├── studio-engines.md        Type-exact Engine A (17 primitives) & Engine C (5 primitives) cheat-sheets
│   ├── studio-director.md       Storyboard schema, simModel contract, challenges & diagnostics
│   └── studio-qa.md             QA pipeline, verifier schema & recovery triage
└── examples/
    ├── turbofan-studio/         Flagship Engine A: High-bypass turbofan with airVolume + jetPlume
    ├── venturi-atomizer/        Flagship Engine A: Cutaway glass Bernoulli atomizer with mistCone
    └── lru-studio/              Flagship Engine C: Tactile O(1) LRU cache with lift-arc spring rail
```

```sh
npm test                                                  # Полный набор модульных и интеграционных тестов (690+ тестов)
npm run typecheck                                         # Строгая проверка TypeScript
node examples/turbofan-studio/build.mjs                   # Собрать dist/turbofan-studio.html
node scripts/check-studio.mjs dist/turbofan-studio.html --shots /tmp/shots --fast
```

</details>

---

## Требования

| Требование | Для чего нужно | Примечания |
|---|---|---|
| **[Claude Code](https://code.claude.com/docs/en/overview)**, **[Codex](https://developers.openai.com/codex/skills)** или **[Antigravity](https://antigravity.google)** | Запуск skill | Следует открытому формату Agent Skills; проверено во всех трёх. |
| **Node.js 24+** | Сборка и проверки | Запускает TypeScript напрямую через встроенное удаление типов. |
| **Chrome или Chromium** | Визуальная и runtime-проверка | Определяется автоматически на macOS, Linux и Windows (поддерживается переопределение через `CHROME_PATH`). |
| **~90 МБ (один раз)** | Офлайн-озвучка | Kokoro TTS скачивается один раз при первом запуске озвучки, затем работает полностью офлайн. |

## Ограничения

- **Сначала десктоп.** Автономные страницы открываются и на мобильных, но интерактивная 3D-орбита и панель управления рассчитаны в первую очередь на десктопные окна (`1280×800` и больше).
- **Тщательность по замыслу.** Построение проверенной симуляционной модели, 3D CAD или тактильной 2D-сцены, QA в headless Chrome, двойная рецензия со свежим контекстом и офлайн-озвучка занимают реальное многошаговое время, а не мгновенную выгрузку SVG.

## Участие в разработке

Вклад приветствуется! Загляните в [открытые issues](https://github.com/Aaryan1524/Visualize/issues) с пунктами дорожной карты (поршневые примитивы для Engine A, lifelines/brackets для Engine C, числовой аудит «озвучка против модели»), либо см. [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) и [SECURITY.md](SECURITY.md).

## Лицензия

[MIT](LICENSE) © 2026 Aaryan
