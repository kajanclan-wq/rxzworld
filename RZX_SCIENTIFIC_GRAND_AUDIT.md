# RZX SCIENTIFIC GRAND AUDIT
# МЕЖДИСЦИПЛИНАРНОЕ ИССЛЕДОВАТЕЛЬСКОЕ ДОСЬЕ ПРОЕКТА

**Дата составления:** 2027-01-01  
**Режим аудита:** Строго только чтение и живые диагностические прогоны (исходный код, архитектура, механики и баланс не изменялись).  
**Масштаб исследованной кодовой базы:** 116 217 строк TypeScript/TSX (`56` не-тестовых модулей в `src/sim/`, `37` тестовых наборов с `167` тест-кейсами в `src/sim/*.test.ts`, `3` 3D-модуля в `src/world/`, `1` аудио-модуль в `src/audio/`, `11` UI-компонентов + `src/App.tsx`), плюс `19` ранее созданных проектных отчётов `RZX_*.md`.

---

## Связанные приложения досье

Для предотвращения дублирования и перегрузки основного текста детальные технические справочники вынесены в 5 приложений:
1. [RZX_ARCHITECTURE_MAP.md](./RZX_ARCHITECTURE_MAP.md) — полное дерево исходников, инвентаризация всех 110 файлов со строками, порядок исполнения `stepWorld`, LOD, 3D-адаптеры, сохранение/загрузка и карта 37 тестовых наборов.
2. [RZX_CAUSAL_DEPENDENCY_MAP.md](./RZX_CAUSAL_DEPENDENCY_MAP.md) — таблицы межсистемных причинно-следственных связей, аудит 92 точек вызова `requestNpcDirective`, 4 прямых обхода `.targetPos`, разрывы, «мёртвые» производители данных и осиротевшие модули.
3. [RZX_DATA_MODEL_CATALOG.md](./RZX_DATA_MODEL_CATALOG.md) — каталог ключевых структур и контрактов (`WorldState`, `Subject`, `RzxState`, `DialecticField`, `SharedIntent`, `BodyPhysiologyState`, `HesolEmotionalState`, `SemanticMessage`, `AblationConfig`, `ObservatorySnapshot`) и измеренный профиль памяти (байты сериализации).
4. [RZX_RUNTIME_EVIDENCE.md](./RZX_RUNTIME_EVIDENCE.md) — воспроизводимые команды, точные протоколы и необработанные таблицы экспериментов `A`, `B1–B7` (абляции), `C` (мульти-сид), `D` (длинный горизонт 600 шагов), проверки детерминизма `DET_60` и разбора сериализации `SER_600`.
5. [RZX_OPEN_QUESTIONS.md](./RZX_OPEN_QUESTIONS.md) — структурированный банк вопросов для 11 академических направлений, 8 нестандартных/критических экспертов и критерии проверки/опровержения Unknown Unknowns.

*(Ранее существовавшие в репозитории 19 узкопрофильных отчётов `RZX_*.md` не дублируются и рассматриваются только как документация со статусом `DOCUMENTED ONLY` до независимой проверки по коду и прогонам.)*

---

## Легенда статусов достоверности (§12) и эпистемических категорий (§10)

**Статусы доказательности:**
- `CONFIRMED` — подтверждено прямым чтением кода, графом вызовов и/или живым прогоном симуляции.
- `PARTIALLY CONFIRMED` — механизм реализован и вызывается, но покрывает лишь часть заявленного контура, имеет жёсткие эвристики или срабатывает не во всех сценариях.
- `DOCUMENTED ONLY` — заявлено в комментариях/отчётах/типах, но в реальном исполнении не найдено или не вызывается.
- `INFERRED` — выведено аналитически из архитектуры, уравнений или побочных эффектов.
- `UNVERIFIED` — не проверено живым прогоном на достаточном временном горизонте или не прочитано построчно.
- `MISSING` — не обнаружено в исследованных файлах (с указанием того, где именно искалось).

**Эпистемическая классификация (§10):**
- **[A: Эмпирическая наука]** — научные концепции, которые проект использует как вдохновение/ориентир (не утверждается буквальное соответствие биологии).
- **[B: Инженерное решение]** — конкретный программный механизм в коде.
- **[C: Научная гипотеза]** — проверяемое предположение о динамике системы.
- **[D: Философская позиция]** — интерпретация личности, автономии, морали.
- **[E: Художественное / игровое решение]** — условности ради выразительности (фэнтези-виды, нежить, указы игрока, греческие символы RZX).
- **[F: Неизвестная область]** — дефицит данных, длинных прогонов или реализации.

**Условные обозначения в Mermaid-диаграммах (§14):**
- Сплошная стрелка `-->` — **существующая, подтверждённая кодом связь (`CONFIRMED`)**.
- Пунктирная стрелка `-.->` — **частичная, эвристическая, условная или обходящая контур связь (`PARTIALLY CONFIRMED`)**.
- Стрелка с крестом `--x` или узлы с префиксом `[MISSING]` / `[BROKEN]` — **отсутствующая или разорванная связь (`MISSING` / `BROKEN`)**.

---

## 1. Краткое описание проекта

Проект представляет собой клиентское веб-приложение на TypeScript + React + Three.js (`Vite`), реализующее детерминированную (по динамике состояния мира, но не по сериализованной телеметрии — см. §19, §24) многоагентную симуляцию живого общества в 3D-мире **[B]**. Начальный мир (`createInitialWorld`, `src/sim/world.ts:392`) генерирует 8 поселений-хабов, 2 фракции (включая автономную), сеть дорог, экономические ресурсы (зерно, древесина, камень, инструменты, вода), дикую фауну, погодные/суточные циклы и 56–67 автономных персонажей (`Subject`) нескольких фэнтези-видов (люди, эльфы, орки, гномы, нежить — **[E]**).

Центральной инженерной ставкой проекта является когнитивная архитектура **RZX** (`src/sim/rzx.ts`, 3 093 строки), дополненная подсистемами:
- централизованной маршрутизации намерений и префронтальной фильтрации (`src/sim/brainCore.ts`, 1 412 строк);
- иерархической эмоциональной модели **HESOL** (`src/sim/hesolEmotions.ts`, 1 678 строк) и акустико-невербального слоя **UCOL** (`src/sim/ucolAcoustics.ts`, 668 строк);
- телесной физиологии, травм, кровопотери, поз, ближнего боя и поиска оружия (`src/sim/physiologyCombat.ts`, 1 581 строка);
- реляционной и сетевой коммуникации (`src/sim/relationalCommunication.ts`, 3 728 строк; `src/sim/socialNetworkDialogue.ts`, 1 022 строки);
- целенаправленного пространственно-социального поиска (`src/sim/intentSearch.ts`, 3 456 строк);
- субъективной модели мира и предиктивного мышления (`src/sim/predictiveCognition.ts`, 1 471 строка; `src/sim/rzxPredictiveMotivation.ts`, 2 137 строк);
- каталога из **672 карточек действий NPC** и управления/указов (`src/sim/governance.ts`, 4 974 строки; `src/sim/actionCards.ts` и тематические каталоги);
- социальной эпистемики, репутации, страха и правосудия (`src/sim/socialEpistemicsJustice.ts`, 1 663 строки);
- физической экономики, владения грузами, логистики, армий, экспедиций и смены эпох (`physicalEconomy.ts`, `settlementEconomy.ts`, `physicalCargoAndOwnership.ts`, `politicsAndArmies.ts`, `civilizationReconstruction.ts`, `worldAutonomyRework.ts`, `eraIntegration.ts`);
- встроенной исследовательской лаборатории и обсерватории (`src/sim/observatory.ts`, 2 090 строк; `src/sim/frequencyLab.ts`, 1 499 строк).

**Ключевой итог предварительного среза (`CONFIRMED`):** проект — это не «игрушечная заглушка», а реально работающая, очень плотная инженерная система со множеством активных подсистем и 167 автотестами. Однако её реальная работа существенно отличается от идеальной концептуальной схемы: наряду с рабочими контурами выявлены жёсткая конкуренция контроллеров (55,4% команд обходят PFC через `forceOnCrisisReflex: true`), потеря полей `SharedIntent` при каждом когнитивном такте `stepRzxCognition`, схлопывание 98,5% NPC в один режим RZX (`translogical`) из-за насыщения `conflictEnergy ≈ 0.95`, неиспользование ~95% из 672 карточек действий на горизонте 150–600 шагов, взрывной рост сериализации мира до 14,66 МБ уже к 108-му тику (превышающий лимит браузерного `localStorage`) и осиротевший модуль `worldCoherence.ts`, вызываемый только тестами.

---

## 2. Реальная архитектура

### 2.1. Различение уровней реальности (§1)

| Слой системы | Концепция / Документация | Реализовано в коде | Вызывается в `stepWorld` | Влияет на решения / мир | Возвращает обратную связь | Видно в 3D | Покрыто тестами |
|---|---|---|---|---|---|---|---|
| **RZX Core (`rzx.ts`)** | Полная диалектическая когнитивная машина | `CONFIRMED` (3 093 стр.) | `CONFIRMED` (`world.ts:4870+`) | `CONFIRMED` (абляция B2 меняет метрики) | `CONFIRMED` (`applyFeedbackLoop`), но теряет поля `SharedIntent` | Частично (через позу/действие) | `CONFIRMED` (`rzxIntegration.test.ts` и др.) |
| **BrainCore PFC (`brainCore.ts`)** | Единый центр арбитража всех действий | `CONFIRMED` (1 412 стр.) | `CONFIRMED` (92 точки входа) | `PARTIALLY CONFIRMED` (51/92 обходят PFC; мягкий порог `<0.12`) | `CONFIRMED` (`commitExecutionFeedback`) | Косвенно | `CONFIRMED` (`brainReconstruction.test.ts`) |
| **HESOL Emotions (`hesolEmotions.ts`)** | 3-уровневая эмоциональная система | `CONFIRMED` (1 678 стр.) | `CONFIRMED` (704 триггера за 600 шагов) | `CONFIRMED` (инъекция в `DialecticField`, абляция B4) | `PARTIALLY CONFIRMED` (аномалия двойного +/- `pleasure`) | Косвенно (через UCOL/позы) | `CONFIRMED` (`hesolUcol.test.ts`) |
| **UCOL Acoustics (`ucolAcoustics.ts`)** | Реальная акустика, слух, невербалика | `CONFIRMED` (668 стр.) | `CONFIRMED` | `PARTIALLY CONFIRMED` (используется Mirror & Dialogue) | `PARTIALLY CONFIRMED` | `PARTIALLY CONFIRMED` (`talkPulse`, `localTts.ts`) | `CONFIRMED` (`hesolUcol.test.ts`) |
| **Physiology & Combat (`physiologyCombat.ts`)** | Травмы, кровь, шок, перевязка, коллизии | `CONFIRMED` (1 581 стр.) | `CONFIRMED` (`EXP_D`: 45 ослаблены, 18 кровотечений, 12 боёв) | `CONFIRMED` (абляция B5 обнуляет `weakened`) | `CONFIRMED` (влияет на энергию, скорость, намерения) | `PARTIALLY CONFIRMED` (позы `prone`/`bandaging`, без крови/оружия на земле) | `CONFIRMED` (`integratedBehavior.test.ts`) |
| **672 Action Cards (`governance.ts` + каталоги)** | Богатое разнообразие поведения NPC | `CONFIRMED` (672 шт.) | `CONFIRMED` (жёсткий темп: 40/90/180 шт.) | `PARTIALLY CONFIRMED` (638–645 карт = 95% ни разу не сработали) | `PARTIALLY CONFIRMED` (`cardOutcomeMemory`) | Косвенно | `CONFIRMED` (`actionCardCalibrationAudit.test.ts`) |
| **IntentSearch (`intentSearch.ts`)** | Многошаговый поиск + социальные расспросы | `CONFIRMED` (3 456 стр.) | `CONFIRMED` (`inquiriesAnswered=255` за 600 шагов) | `PARTIALLY CONFIRMED` (`searchesStarted=0` при 255 ответах!) | `CONFIRMED` (`spatialMem=991`, `personMem=556`) | Нет спец. визуализации | `CONFIRMED` (`intentSearch.test.ts`) |
| **SocialNetwork & Dialogue (`socialNetworkDialogue.ts`)** | Знакомства, брокеры, гордость, очередь речи | `CONFIRMED` (1 022 стр.) | `CONFIRMED` | `PARTIALLY CONFIRMED` (`intros=7`, но `achievements=0`, `dialogueEvents=0` на 600 шагах) | `PARTIALLY CONFIRMED` | Нет спец. индикации | `CONFIRMED` (`integratedBehavior.test.ts`) |
| **Social Epistemics & Justice (`socialEpistemicsJustice.ts`)** | Слухи, доказательства, суды, коррупция, страх | `CONFIRMED` (1 663 стр.) | `CONFIRMED` (`cases=1`, `panic=4`, `judges=9`) | `PARTIALLY CONFIRMED` (`corrupt=0`, `liesExposed=0`, `verifications=0` за 600 шагов) | `PARTIALLY CONFIRMED` | Нет визуализации суда | `CONFIRMED` (`socialEpistemicsJustice.test.ts`) |
| **WorldCoherence (`worldCoherence.ts`)** | Диагностика когерентности мира | `CONFIRMED` (393 стр.) | **`MISSING` (0 импортов в `src/` вне тестов!)** | **`MISSING`** | **`MISSING`** | **`MISSING`** | `CONFIRMED` (`worldCoherenceReconstruction.test.ts`) |

### 2.2. Диаграмма №1: Общая архитектура проекта

```mermaid
flowchart TB
    subgraph UI["Frontend & Visualization (React + Three.js)"]
        APP["src/App.tsx (1112 LOC)\nLoop & State Host"]
        ENG["src/world/engine.ts (2933 LOC)\nThree.js 3D Renderer"]
        TTS["src/audio/localTts.ts (355 LOC)\nWeb Speech Prosody"]
        MODALS["UI Modals: Observatory, FreqLab,\nInspector, WorldMap, Decree, Advisor"]
    end

    subgraph SIM["Simulation Core (src/sim/ — 56 non-test modules)"]
        WORLD["world.ts (7588 LOC)\nstepWorld(state, dt)"]
        RZX["rzx.ts (3093 LOC)\nRZX Cognition + Modes + Field"]
        BRAIN["brainCore.ts (1412 LOC)\nDirective Router + PFC Gate"]
        HESOL["hesolEmotions.ts (1678 LOC)\n3-Layer Emotions"]
        UCOL["ucolAcoustics.ts (668 LOC)\nAcoustics & Nonverbal"]
        PHYS["physiologyCombat.ts (1581 LOC)\nInjuries, Bleed, Collisions, Combat"]
        COMM["relationalCommunication.ts (3728 LOC)\n+ socialNetworkDialogue.ts (1022 LOC)"]
        SEARCH["intentSearch.ts (3456 LOC)\nSpatial Memory & Social Inquiry"]
        PRED["predictiveCognition.ts (1471 LOC)\n+ rzxPredictiveMotivation.ts (2137 LOC)"]
        GOV["governance.ts (4974 LOC)\n672 Cards, Decrees, Loyalty"]
        EPIST["socialEpistemicsJustice.ts (1663 LOC)\nClaims, Trials, Fear, 137 Social Cards"]
        ECON["physicalEconomy.ts + settlementEconomy.ts\n+ cargoOwnership.ts + materialCulture.ts"]
        POL["politicsAndArmies.ts + civilizationReconstruction.ts\n+ worldAutonomyRework.ts + eraIntegration.ts"]
        OBS["observatory.ts (2090 LOC)\n+ frequencyLab.ts (1499 LOC)"]
        ORPHAN["[BROKEN/ORPHAN] worldCoherence.ts (393 LOC)\nOnly imported in unit tests"]
    end

    subgraph PERSIST["Persistence (Browser)"]
        LS["localStorage\n(5-10 MB browser quota)"]
    end

    APP -->|"dt per frame"| WORLD
    APP -->|"WorldState ref"| ENG
    APP -->|"speech events"| TTS
    APP -->|"buildObservatorySnapshot"| OBS
    OBS --> MODALS
    WORLD --> RZX
    WORLD --> HESOL
    WORLD --> UCOL
    WORLD --> PHYS
    WORLD --> COMM
    WORLD --> SEARCH
    WORLD --> PRED
    WORLD --> GOV
    WORLD --> EPIST
    WORLD --> ECON
    WORLD --> POL
    RZX -->|"intent proposal"| BRAIN
    GOV -.->|"51/92 bypass PFC\nforceOnCrisisReflex"| BRAIN
    POL -.->|"4 direct .targetPos writes"| WORLD
    WORLD -.->|"serializeWorld\n(14.66 MB @ tick 108!)"| LS
    WORLD --x|"never called"| ORPHAN
```

---

## 3. Полная карта модулей

Вся кодовая база включает **56 рабочих модулей симуляции** (`src/sim/*.ts`), **37 тестовых наборов** (`src/sim/*.test.ts`, 167 тест-кейсов), **3 модуля 3D-рендеринга** (`src/world/*.ts`), **1 аудио-модуль** (`src/audio/localTts.ts`) и **12 React-файлов UI** (`src/App.tsx` + `src/components/*.tsx`). Полная пофайловая таблица с точными строками, экспортами и входящими связями приведена в [RZX_ARCHITECTURE_MAP.md](./RZX_ARCHITECTURE_MAP.md).

Ключевые архитектурные кластеры по объёму кода (`CONFIRMED`):
1. **Ядро мира и оркестрация:** `world.ts` (7 588 стр.), `types.ts` (4 682 стр.), `worldEntities.ts` (1 521 стр.), `terrain.ts` (155 стр.).
2. **Когнитивно-эмоциональное ядро:** `rzx.ts` (3 093 стр.), `rzxPredictiveMotivation.ts` (2 137 стр.), `hesolEmotions.ts` (1 678 стр.), `predictiveCognition.ts` (1 471 стр.), `brainCore.ts` (1 412 стр.), `rzxCoEvolution.ts` (1 008 стр.).
3. **Коммуникация, поиск и социум:** `relationalCommunication.ts` (3 728 стр.), `intentSearch.ts` (3 456 стр.), `socialEpistemicsJustice.ts` (1 663 стр.), `socialNetworkDialogue.ts` (1 022 стр.), `ucolAcoustics.ts` (668 стр.).
4. **Управление, политика, войны и цивилизация:** `governance.ts` (4 974 стр.), `politicsAndArmies.ts` (3 313 стр.), `civilizationReconstruction.ts` (2 404 стр.), `worldAutonomyRework.ts` (2 341 стр.), `multifaction.ts` (1 430 стр.), `eraIntegration.ts` (1 141 стр.), `politicalEscalation.ts` (1 098 стр.).
5. **Физиология, бой и экология:** `survivalAndCombat.ts` (1 780 стр.), `factionEcology.ts` (1 892 стр.), `physiologyCombat.ts` (1 581 стр.), `speciesHostility.ts` (1 448 стр.), `worldEcology.ts` (921 стр.).
6. **Экономика, логистика и ремёсла:** `physicalEconomy.ts` (2 266 стр.), `settlementEconomy.ts` (1 754 стр.), `physicalCargoAndOwnership.ts` (1 527 стр.), `materialCulture.ts` (1 323 стр.), `programmableSkills.ts` (1 058 стр.).
7. **Каталоги карточек и указов (13 модулей):** `actionCards.ts` (851), `decreeCards.ts` (561), `socialFriendshipCards.ts` (432), `settlementCatalogs.ts` (386), `boosterCards.ts` (375), `speciesHostilityCards.ts` (327), `extendedCatalogs.ts` (301), `settlementEconomyCards.ts` (287), `physicalEconomyCards.ts` (250), `politicsAndArmiesCards.ts` (210), `worldAutonomyCards.ts` (177), `communicationCards.ts` (162), `survivalCards.ts` (149).
8. **Инструменты диагностики и UI-аналитики:** `observatory.ts` (2 090), `frequencyLab.ts` (1 499), `advisor.ts` (1 435), `populationSupercalibration.ts` (1 388), `observatoryCardProfile.ts` (915), `projectReconciliation.ts` (846), `observatoryExport.ts` (801), `forensicAudit.ts` (740), `emergentStories.ts` (170), `cardPipelineDiagnostics.ts` (158), плюс осиротевший `worldCoherence.ts` (393).

---

## 4. Подробное описание RZX (§3)

RZX (`src/sim/rzx.ts`, 3 093 строки) — центральный когнитивный движок каждого NPC **[B]**. Он вызывается из `stepWorld` (`world.ts:4870+`) по планировщику когнитивных тактов с учётом флагов абляции `WorldState.ablation.rzx*`. Ниже приведён аудит всех 24 компонентов из §3 спецификации.

### 4.1. Компонентная таблица RZX (Назначение → Вход → Выход → Логика → Ограничения)

| # | Компонент | Статус | Файл / Функция | Вход → Внутренняя логика → Выход | Реальные ограничения и разрывы |
|---|---|---|---|---|---|
| 1 | **ResonantToken (8 осей)** | `CONFIRMED` | `rzx.ts` (`RESONANT_TOKEN_IDS`) | 8 фиксированных токенов с греческими ID; непрерывные `activation ∈ [0,1]` и обучаемый `bias ∈ [-0.5, 0.5]`. Выход: 8D-вектор когнитивной активации. | Фиксированный алфавит из 8 осей; новые символические токены в рантайме не порождаются. |
| 2 | **MetaSyntax** | `CONFIRMED` | `rzx.ts:1817` (`evaluateActiveMetaSyntax`) | Вход: стимулы каналов, мемы, `metaSyntaxLinkWeights`. Логика: граф правил запускается **ДО** `DialecticField`, генерирует `tokenModifiers` и `actionBias (*0.78)`. | Правила фиксированы топологически; обучаются только веса рёбер (`metaSyntaxLinkWeights`), не структура графа. |
| 3 | **DialecticField** | `CONFIRMED` | `rzx.ts` (`createInitialDialecticField`, `computeResonanceField`) | 6 явных неразрушающих операций: `introduceToken`, `addModifier`, `amplify`, `collapse`, `echo`, `computeResonanceField`. Попарный резонанс одинаковой полярности и взаимное подавление противоположной. | **Критическое ограничение (`CONFIRMED` в `EXP_D`):** `conflictEnergy` насыщается к `0.95–1.00`, `coherence` падает к `0.155`, а массив `modifiers` раздувается (~21.5 шт./NPC), делая `subj.rzx` = 55.4 КБ! |
| 4 | **Операторы (10 шт.)** | `CONFIRMED` | `rzx.ts:1886–1898` (`applyRzxOperator`) | `FRACTALIZE`, `NOISE`, `RHYTHM`, `RESONATE`, `GLITCH`, `DEPTH`, `VOID`, `FLOW`, `SEED`, `MUTATE`. Математически трансформируют 8D-вектор; пороговые правила выбирают 2 оператора за цикл. | Выбор операторов — жёсткий `if/else` по порогам (`threat > 0.55` → `DEPTH`, шум/противоречие → `NOISE`); нет мета-обучения выбора операторов. |
| 5 | **Режимы (7 шт.)** | `CONFIRMED` | `rzx.ts:728` (`selectRzxMode`) | `translogical`, `perceptive-dialectics`, `quantum-resonance`, `meta-token-overlap`, `polyphonic-state`, `entangled-silence`, `nonverbal-reflection`. Управляют ёмкостью `collapse`, затуханием `echo`, торможением и бонусами действий. | **Схлопывание аттрактора (`CONFIRMED`):** в `EXP_A` 65/67 (97%) и в `EXP_D` 66/67 (98.5%) NPC залипают в `translogical` из-за насыщения `conflictEnergy`. |
| 6 | **Резонанс / Подавление / Активация / Конкуренция / Композиция** | `CONFIRMED` | `rzx.ts` (`computeResonanceField`, `homeostaticDialecticField`) | Матричное усиление сополярных пар, взаимное гашение противополярных, `collapse` вытесняет слабые в `collapsedIds`/`suppressedIds`, `echo` хранит след; `rzxCoEvolution.ts` добавляет гомеостатическое демпфирование. | При сильном притоке модификаторов от памяти+мемов+HESOL+MetaSyntax гомеостаз не удерживает `conflictEnergy` ниже порога `translogical`. |
| 7 | **FeedbackLoop** | `CONFIRMED` | `rzx.ts` (`applyFeedbackLoop`), `brainCore.ts` (`commitExecutionFeedback`) | Вход: исход действия (успех/провал, изменение энергии/доверия/боли). Логика: сдвигает `token.bias`, веса `metaSyntaxLinkWeights` и `cardOutcomeMemory`. | Зависит от того, вернул ли исполнитель `commitExecutionFeedback`; обходы через `forceOnCrisisReflex` и прямые `.targetPos` ослабляют цикл обучения. |
| 8 | **Mirror System** | `CONFIRMED` | `rzx.ts` (`stepMirrorSystem`), `world.ts:3242` | **Не телепатична (`CONFIRMED`):** читает только наблюдаемые невербальные признаки (`UCOL` / `hesol.nonverbal`) с `perceptualConfidence` и детерминированной ошибкой оценки. Выход: модель намерения/угрозы цели. | Моделирует только **одну** доминирующую/ближайшую цель за цикл (`mirrorTargetId`); старые записи в `rzx.mirror` кэшируются без активного забывания/деградации. |
| 9 | **Limbic System** | `CONFIRMED` | `rzx.ts`, `world.ts:1634,4026` | Вход: голод, энергия, усталость, боль, угроза, HESOL-стресс. Выход: `limbic.threat`, `limbic.urgency`, `limbic.reward`, `limbicDetail`. | Связана с HESOL, но при отключении `rzxLimbicEnabled` часть телесных драйвов всё равно поступает через кризисные рефлексы в `world.ts`. |
| 10 | **PFC (Prefrontal Cortex)** | `PARTIALLY CONFIRMED` | `rzx.ts:2452–2469`, `brainCore.ts:726` | Внутри `rzx.ts` перебивает первичный импульс только в **3 явных случаях** (социальный подход при высокой mirror-угрозе; тяжёлая работа при крайнем истощении; рискованное внешнее действие при высоком конфликте). В `brainCore.ts` оценивает `approvalScore`. | **Критическая слабость (`CONFIRMED`):** 51 из 92 вызовов `requestNpcDirective` (55.4%) передают `forceOnCrisisReflex: true`, полностью минуя PFC; а порог отказа PFC крайне мягок (`approvalScore < 0.12 && priority < 0.82 && urgency < 0.82`). |
| 11 | **Right Action Channel** | `CONFIRMED` | `rzx.ts` (`rightChannel`, `rightPacket`) | Вычисляет 4-компонентное непрерывное пространственное восприятие (`Strength`, `Confidence`, `Relevance`, `Accessibility`), `motorReadiness`, `bodyUrgency`, `affordanceScore`. | Хорошо работает против синхронных толповых колебаний, но при локальных кризисах перебивается директивами `world.ts` / `worldAutonomyRework.ts`. |
| 12 | **Left Cognitive Channel** | `PARTIALLY CONFIRMED` | `rzx.ts` (`leftChannel`, `leftPacket`) | Рабочая память (`workingMemory`), конкурирующие гипотезы (`hypotheses`), `normPressure`, `socialValence`, `contradictionSignal`, `memeGuidance`. | **Эвристика строк (`CONFIRMED`):** `memeGuidance` маршрутизирует мемы простым поиском подстрок (`mLow.includes('coop')` и т.д.), а не семантическим выводом. |
| 13 | **Integrated Memory** | `CONFIRMED` | `rzx.ts`, `world.ts`, `intentSearch.ts` | Эпизодические (`memories[]`), пространственные (`spatialMemory` с защищёнными слотами: 590–671 слот в прогонах), персональные (`personMemory`: 479–556), социальные (`relations`), исходы карт (`cardOutcomeMemory`). | Память раздроблена минимум на 5 разных структур (`Subject.memories`, `intentSearch`, `predictiveCognition`, `socialEpistemics`, `socialNetworkDialogue`), между которыми нет единого индекса консолидации. |
| 14 | **Meme System** | `PARTIALLY CONFIRMED` | `rzx.ts`, `world.ts:4953` | Мемы распространяются при общении, мутируют (`rumorMutationRate` = 0.23–0.47 в прогонах) и добавляют `bias`-модификаторы в `DialecticField`. | Маршрутизация влияния мемов на выбор действий — подстрочная эвристика; отсутствует композиционная семантика мемов. |
| 15 | **Predictive Cognition & Subjective World Model** | `CONFIRMED` | `predictiveCognition.ts` (1 471), `rzxPredictiveMotivation.ts` (2 137) | Ведёт субъективные модели мира и прогнозы по NPC с бюджетом шагов (`stepBudgetPerTick`). Сравнивает ожидания с фактами (`confirmedCount`, `refutedCount`). | **Огромный вес памяти (`CONFIRMED`):** `__predictiveCognition` (3.46 МБ) + `__rzxPredictiveIntegration` (2.17 МБ) = **5.63 МБ** (38.4% всего сейва!) уже к 108-му тику; в `DET_60` `confirmedCount=0, refutedCount=0` на коротком горизонте. |
| 16 | **SharedIntent** | `PARTIALLY CONFIRMED` | `rzx.ts:2572–2595`, `brainCore.ts`, `physiologyCombat.ts` | Центральный контракт намерения: `actionKind`, `goal`, `originalMotive`, `originalTargetId`, `lifecycleStatus`, `violenceLevel`, `willingnessToUseWeapon`, `revisionHistory`, `competingMotivations`. | **ПОДТВЕРЖДЁННЫЙ РАЗРЫВ СОСТОЯНИЯ (`CONFIRMED`):** `stepRzxCognition` (`rzx.ts:2572–2595`) создаёт свежий объект `SharedIntent` без переноса `prev.sharedIntent.revisionHistory`, `originalMotive`, `originalTargetId`, `lifecycleStatus`, `violenceLevel`, `willingnessToUseWeapon`, `competingMotivations`! Это периодически стирает историю пересмотров намерений. |
| 17 | **ActionPrograms & Action Cards** | `PARTIALLY CONFIRMED` | `governance.ts` (672 карты), `socialEpistemicsJustice.ts` (137 карт), `programmableSkills.ts` | Планы многошагового исполнения, программы строительства/ремесла и каталог из 672 карточек действий. | Жёстко квотированный планировщик (строго 40/90/180 исполнений при 150/300/600 шагах вне зависимости от абляций); ~95% каталога (638–645 карт) не запускаются. |

### 4.2. Взаимосвязь когнитивных компонентов (§3.1)

Реально подтверждённая цепь передачи данных (`CONFIRMED` с указанием разрывов):
1. **Физиология → Мотивация:** `Subject.physiology` (`energy`, `hunger`, `thirst`, `fatigue`, `bodyPhysiology.bloodVolume/pain/weaknessTier`) читается в `stepRzxCognition` (`limbic` + `rightChannel.bodyUrgency`), а также напрямую триггерит экстренные директивы в `survivalAndCombat.ts` и `world.ts`.
2. **Эмоции → Оценка ситуации:** `hesolEmotions.ts` инжектирует модификаторы в `DialecticField` (`source: "hesol:*"`) и задаёт `hesol.nonverbal`, который считывает `Mirror System` других NPC.
3. **Память → Интерпретация → Убеждения:** эпизодические записи (`memory:episodic:*`, `memory:social:*`, `rumor:*`) добавляются как модификаторы в `DialecticField`; одновременно `socialEpistemicsJustice.ts` хранит `claims`/`evidence`/`beliefs`, а `predictiveCognition.ts` — субъективные ожидания. **Разрыв:** эти три слоя убеждений слабо синхронизированы между собой.
4. **Конкурирующие намерения → Разрешение:** `evaluateCompetingMotivations` (`brainCore.ts`) и взвешивание действий в `rzx.ts` формируют кандидатов; `approveAndCommitIntent` проверяет через PFC. **Разрыв:** 55.4% вызовов `requestNpcDirective` обходят PFC флагом `forceOnCrisisReflex: true`, а `stepRzxCognition` перезаписывает часть полей `SharedIntent`.
5. **Исполнение → Последствия → Память/Эмоции/Опыт:** физическое перемещение, сбор, обмен, бой и диалог меняют `WorldState` → записывают события в `memories`, `hesol`, `cardOutcomeMemory`, `applyFeedbackLoop` (сдвиг `token.bias` и `metaSyntaxLinkWeights`).

### 4.3. Диаграмма №2: Архитектура RZX

```mermaid
flowchart LR
    PERC["Spatial Perception\n(Strength, Confidence,\nRelevance, Accessibility)"] --> RIGHT["Right Action Channel\n(motorReadiness, affordance)"]
    MEM["Integrated Memory\n& Memes (substring bias)"] --> LEFT["Left Cognitive Channel\n(workingMemory, hypotheses,\nnormPressure)"]
    UCOL["UCOL Nonverbal\n(observable cues only)"] --> MIRROR["Mirror System\n(1 target/cycle,\nno decay cache)"]
    PHYS["Physiology & HESOL\n(limbic threat/urgency,\nhesol:* modifiers)"] --> LIMBIC["Limbic System"]

    LEFT --> MS["MetaSyntax Graph\n(evaluateActiveMetaSyntax\nruns BEFORE field)"]
    RIGHT --> MS
    MS -->|"tokenModifiers\n& actionBias*0.78"| DF["DialecticField\n(6 ops: introduce, modify,\namplify, collapse, echo, compute)"]
    MIRROR -->|"mirror:* modifier"| DF
    LIMBIC -->|"threat / hesol:*"| DF

    DF --> OPS["10 RZX Operators\n(threshold selects 2/cycle:\ne.g. DEPTH + NOISE)"]
    OPS --> MODE["7 RZX Modes\n(selectRzxMode;\n98.5% -> translogical!)"]
    MODE --> PROP["Primary Action Impulse"]
    PROP --> PFC["RZX PFC Filter\n(only 3 override rules)"]
    PFC -->|"overwrites SharedIntent\nwithout prev history!"| SI["[PARTIAL BREAK] SharedIntent"]
    SI --> BC["brainCore.requestNpcDirective"]
    BC -->|"commitExecutionFeedback"| FB["applyFeedbackLoop\n(updates token.bias &\nmetaSyntaxLinkWeights)"]
    FB --> MS
    FB --> DF
    LIMBIC --x|"no meta-learning\nof operator rules"| OPS
```

### 4.4. Диаграмма №3: Цикл принятия решений NPC

```mermaid
flowchart TD
    IN["World Tick (stepWorld)\nLocal Sensory Window + Distance Decay"] --> RZXSTEP["RZX Cognitive Cycle\n(per scheduler cadence)"]
    RZXSTEP --> CAND["Candidate Intent & Action Score"]
    CARDS["Governance Card Scheduler\n(672 cards, fixed quota: 40/90/180)"] --> DIR["brainCore.requestNpcDirective\n(92 callsites across 17 modules)"]
    CRISIS["Crisis/Autonomy/Combat/Politics\nSubsystems"] -.->|"51/92 calls:\nforceOnCrisisReflex=true\n(BYPASSES PFC!)"| DIR
    CAND --> DIR

    DIR --> GATE{"PFC Gate\n(approvalScore < 0.12\n&& prio < 0.82)?"}
    GATE -->|"Rejected (rare)"| FALLBACK["Fallback / Withdraw / Defer"]
    GATE -->|"Approved or Bypassed"| EXEC["Execution Layer\n(Move, Work, Converse, Fight,\nSearch, Haul, Bandage)"]
    BYPASS4["4 Direct .targetPos Writes\n(autonomy, politics, cargo, search)"] -.->|"skips brainCore entirely"| EXEC

    EXEC --> WORLDCHG["WorldState Mutation\n(resources, HP, blood, relations, rumors)"]
    WORLDCHG --> MEMUPD["Memory, HESOL & Epistemics Update"]
    WORLDCHG --> FB["FeedbackLoop\n(token.bias, cardOutcomeMemory)"]
    MEMUPD --> IN
    FB --> RZXSTEP
    RZXSTEP --x|"loses revisionHistory &\nviolenceLevel on recreate"| CAND
```

---

## 5. Описание физиологии (§4.2)

Физиология разделена на два состыкованных слоя (`CONFIRMED`):
1. **Базовые гомеостатические параметры** (`Subject.physiology` в `world.ts`, `survivalAndCombat.ts`): `energy`, `hunger`, `thirst`, `fatigue`, `warmth`/холод ночи, `hp`/жизнеспособность, возрастные и видовые модификаторы.
2. **Детализированная телесная физиология и травматология** (`src/sim/physiologyCombat.ts`, 1 581 строка, `BodyPhysiologyState`):
   - **Кровь и кровопотеря:** `bloodVolume ∈ [0,1]`, `bleedRate`, перевязка (`performBandagingStep`, `bandageQuality`). В `EXP_D` (600 шагов) зафиксировано `18` активно кровоточащих NPC.
   - **Истощение и слабость:** ступени `weaknessTier` (`normal` → `weakened` → `critical`). В `EXP_D` — `45` ослабленных NPC (67% живых); при отключении `integratedBehaviorEnabled` (`B5_NO_INTEGRATED`) показатель падает строго до `0` (`CONFIRMED`).
   - **Сознание, шок и позы:** `consciousness` (`alert`, `dazed`, `unconscious`), `combatShock`, `balance`, `posture` (`standing`, `crouching`, `prone`, `trying_to_rise`, `bandaging`).
   - **Физические коллизии и столкновения:** `stepCharacterCollisions` — плотность толпы, сбивание с ног, падение баланса.
   - **Поиск и использование оружия:** `evaluateViolenceMotivation`, `initiateWeaponSearchForIntent`, интеграция с инвентарём/экипировкой.

**Отсутствующие или крайне упрощённые биологические механизмы (`MISSING` / `PARTIALLY CONFIRMED`):**
- **Сон и циркадная нейрофизиология (`MISSING`):** нет фаз сна (NREM/REM), сновидений, консолидации памяти во сне или депривации сна; существует только `fatigue` + действие `rest` + ночное похолодание/снижение видимости.
- **Инфекционная эпидемиология и иммунитет (`MISSING` для общих болезней):** нет патогенов, иммунного ответа, инкубационных периодов или хронических заболеваний; единственная инфекционная механика — фэнтезийное некротическое заражение в `worldAutonomyRework.ts` (`exposeLivingNpcToInfection` → `convertExposedNpcToUndead`) **[E]**.
- **Гормональная и эндокринная система (`MISSING`):** стресс/возбуждение моделируются числовыми переменными в `limbic` и `hesol.psychophys`, без кинетики кортизола/адреналина.
- **Метаболизм, микронутриенты, беременность/генетика (`PARTIALLY CONFIRMED` / `MISSING`):** питание сведено к скалярным `hunger`/`thirst` и общим ресурсам (`grain`/`food`/`water`); старение и размножение есть на популяционном/демографическом уровне, но без генетического наследования, беременности или детской онтогенетики.

### 5.1. Диаграмма №4: Взаимодействие физиологии и когнитивной системы

```mermaid
flowchart LR
    ENV["Environment\n(Night Cold, Food/Water,\nCombat Hits, Crowd Push)"] --> BASE["Subject.physiology\n(energy, hunger, thirst, fatigue)"]
    ENV --> BODY["BodyPhysiologyState\n(bloodVolume, bleedRate, pain,\ncombatShock, balance, posture)"]

    BASE --> LIMBIC["RZX Limbic & RightChannel\n(bodyUrgency, threat)"]
    BODY -->|"weaknessTier, speed mult,\ncapability caps"| CAP["evaluatePhysiologyCapabilities"]
    BODY -->|"shock/pain/bleed"| HESOL["HESOL Psychophys\n(arousal, fear, distress)"]
    CAP -->|"constrains actions\n& forces bandage/crawl"| BRAIN["brainCore & RZX Action Selection"]
    HESOL -->|"hesol:* modifiers"| DF["RZX DialecticField"]
    LIMBIC --> DF
    DF --> BRAIN
    BRAIN -->|"bandaging, rest, eat,\ndrink, flee, fight"| ACT["Physical Execution"]
    ACT -->|"heals / consumes / injures"| BASE
    ACT -->|"bandageQuality / strike"| BODY

    BODY --x|"MISSING: sleep/REM\nmemory consolidation"| MEM["Long-Term Memory"]
    ENV --x|"MISSING: pathogen /\nimmune dynamics"| BODY
```

---

## 6. Описание когнитивных механизмов (§4.1, §4.3)

### 6.1. Оценка с точки зрения нейробиологии и когнитивной науки (§4.1)

Не утверждается, что код воспроизводит человеческий мозг **[A vs B]**; это функциональная символико-векторная абстракция:
- **Внимание и восприятие (`CONFIRMED`):** пространственно-взвешенное восприятие (`RightChannel` с 4 факторами расстояния/видимости + `infoLocalityEnabled`) — непрерывное затухание стимулов реально снижает массовые синхронные переключения.
- **Рабочая vs долговременная память (`PARTIALLY CONFIRMED`):** рабочая память представлена `leftChannel.workingMemory` (короткий буфер цикла) и активными `dialecticField.modifiers` (с `expiresTick`); долговременная — `Subject.memories`, `intentSearch` (`spatialMemory` с защищёнными слотами + `personMemory`), `cardOutcomeMemory`, `relations`. **Забывание** реализовано через лимиты буферов, истечение `expiresTick` и затухание значимости, но без физиологической кривой Эббингауза или консолидации во сне.
- **Обучение и устойчивые тенденции (`PARTIALLY CONFIRMED`):** `token.bias`, `metaSyntaxLinkWeights`, `cardOutcomeMemory`, `programmableSkills` и `hesol.tendencies` реально меняются от опыта. Однако обучение строго локально-ассоциативное (скалярные сдвиги весов); нет переноса абстрактных понятий или причинно-следственного вывода (causal inference).
- **Социальное познание и ошибки интерпретации (`CONFIRMED`):** `Mirror System` строит модель чужого состояния только из наблюдаемых невербальных сигналов с намеренной перцептивной ошибкой (`perceptualConfidence`), а слухи реально мутируют (`rumorMutationRate` = 0.295–0.466).

### 6.2. Психология, психофизиология и HESOL (§4.3)

`src/sim/hesolEmotions.ts` (1 678 строк) реализует трёхуровневую эмоциональную систему (`CONFIRMED` в `EXP_D`: присутствует у 67/67 NPC, `704` срабатывания реакций, `3` переоценки, `avgContradictionLevel = 0.160`):
1. **Уровень 1 — Кратковременные реакции (`reactions`):** `joy`, `pleasure`, `fear`, `anger`, `frustration`, `pride`, `shame`, `guilt`, `envy`, `envy_with_admiration`, `jealousy`, `warmth`, `inspiration`, `amusement`, `boredom`, `grief` и др. В `EXP_D` доминировали: `joy (36)`, `null (12)`, `pleasure (6)`, `fear (5)`, `frustration (3)`, `pride (2)`, `inspiration (1)`, `envy_with_admiration (1)`, `warmth (1)`.
2. **Уровень 2 — Длительные состояния (`states`):** `belonging (49)`, `pride (8)`, `attachment (7)`, `prolonged_anxiety (3)` в `EXP_D`.
3. **Уровень 3 — Устойчивые черты/тенденции (`tendencies`)** + психофизиология (`psychophys`) + когнитивная регуляция/переоценка (`regulation`, `totalReappraisals = 3`).

**Где эмоции реально влияют на поведение vs где остаются в основном метками (`CONFIRMED` / `PARTIALLY CONFIRMED`):**
- **Реальное влияние (`CONFIRMED`):** отключение `hesolEnabled` (`B4_NO_HESOL`) изменило `cognitiveDivergence` (`0.153 → 0.131`), `rumorMutationRate` (`0.295 → 0.267`), `tradeDeliveries` (`8 → 7`), `inquiriesAnswered` (`19 → 17`), `expeditions` (`12 → 13`). Эмоции реально вводят модификаторы в `DialecticField` и формируют невербальный вектор `hesol.nonverbal` для чужой `Mirror System`.
- **Аномалия (`CONFIRMED`):** в дампе `Subject[0].rzx.dialecticField.modifiers` обнаружена одновременная инъекция `hesol-pos-pleasure` (`polarityShift: +0.08`) и `hesol-neg-pleasure` (`polarityShift: -0.09`) от одного источника `hesol:pleasure`, искусственно накачивающая `conflictEnergy`!
- **Слабое поведенческое покрытие (`PARTIALLY CONFIRMED`):** тонкие социальные эмоции (`shame`, `jealousy`, `envy`, `boredom`, `amusement`) определены в типах и вычисляются в `hesolEmotions.ts`, но имеют значительно более узкие каналы специализированного поведенческого выхода, чем `fear`/`anger`/`joy`/`belonging`.

### 6.3. Диаграмма №5: Система памяти и убеждений

```mermaid
flowchart TB
    EXP["Direct Experience\n(Actions, Combat, Trade, Sight)"] --> EP["Subject.memories[]\n(Episodic/Social Traces:\n1734-2184 entries)"]
    EXP --> SP["intentSearch.spatialMemory\n(916-991 entries;\n590-671 protected slots)"]
    EXP --> PM["intentSearch.personMemory\n(479-556 entries)"]
    EXP --> COM["rzx.cardOutcomeMemory\n(Card Reinforcement)"]

    SPEECH["Heard Speech & Rumors\n(RelationalComm + UCOL)"] --> EP
    SPEECH --> CLAIM["socialEpistemics\n(claims, evidence, beliefs)"]
    SPEECH -.->|"rumorSearchInfluences\n(116-255 hits)"| SP

    EP -->|"mem-coop / mem-threat /\nmem-rumor modifiers"| DF["RZX DialecticField"]
    PRED["__predictiveCognition\n(3.46 MB subjective models)"] -.->|"expectations &\nprediction error"| DF
    SN["socialNetworkDialogue\n(knownLinks, intros, memory)"] -.->|"social routing"| PM

    CLAIM --x|"weak/missing sync\nwith predictiveCognition"| PRED
    COM --x|"isolated from\nsocialEpistemics beliefs"| CLAIM
    EP --x|"no sleep/offline\nconsolidation pipeline"| SP
```

---

## 7. Описание социальной архитектуры (§4.4)

Социальный слой распределён по пяти основным модулям (`CONFIRMED`):
1. **Отношения (`Subject.relations`):** направленные связи с доверием (`trust`), уважением, страхом, враждой/симпатией (`1 504` связи на 300 шагах, `1 688` на 600 шагах).
2. **Социальная сеть, знакомства и репутационная гордость (`src/sim/socialNetworkDialogue.ts`, 1 022 стр.):** моделирует явные знакомства через посредников (`introductions`), брокеров связей (`topBrokers`), личные достижения (`reputationPride.achievements`) и очередь реплик (`dialogueFloor`). **Факт прогона `EXP_D` (600 шагов):** знакомства реально запускаются (`knownLinks = 5`, `intros = 7`, `memEntries = 21`), но `achievements = 0` и `dialogueEvents = 0` — пороги активации этих контуров на дневном отрезке 13:30 не достигаются.
3. **Социальная эпистемика, страх и правосудие (`src/sim/socialEpistemicsJustice.ts`, 1 663 стр., 137 карточек `ALL_SOCIAL_CARDS`):**
   - Реализует утверждения (`claims`), улики (`evidence`), судей (`judges = 9`), судебные дела (`casesOpened = 1`, `verdictsAcquitted = 1` в `EXP_D`), коррумпированные решения (`corruptDecisions`), неправомерные приговоры (`wrongfulVerdicts`), коллективную панику (`collectivePanicEpisodes = 4`), дружбу (`friendshipActions = 18`), обучение традициям (`traditionsLearned`).
   - **Различение эмерджентного и скриптового (§4.4):** эмерджентно возникают графы доверия/вражды, кластеры, мутация слухов, вспышки паники и неформальный авторитет; жёстко правилами заданы роли судей/стражи, шаблоны судебных процедур и условия срабатывания социальных карточек.
4. **Авторитет, лидерство и неформальная власть (`governance.ts`, `politicalEscalation.ts`):** `evaluatePowerSeekingDrive`, делегирование и отзыв полномочий (`revocationsIssuedCount`), аресты (`arrestsCount`), неформальное влияние (`topInfluence = 1.45–2.40`).
5. **Культура, нормы и фракции (`multifaction.ts`, `world.ts`):** в `EXP_A/D` активно формируется `20–28` норм (`normCount`), поддерживаются 2 фракции и 4–6 социальных кластеров (`clusterCount`).

### 7.1. Диаграмма №7: Социальная сеть

```mermaid
flowchart LR
    A["NPC A"] -->|"relations[B]\n(trust, fear, affinity)"| B["NPC B"]
    B -->|"relations[A]\n(asymmetric)"| A
    A -.->|"introduction via broker\n(intros=7 @ 600 steps)"| C["NPC C"]
    B -.->|"broker bridge"| C

    A -->|"social cards\n(137 cards; friendship=18)"| GRP["Social Cluster / Faction\n(4-6 clusters, 20-28 norms)"]
    GRP -->|"normPressure"| A
    GRP -->|"informal influence\n(topInfluence 1.45-2.40)"| LEAD["Formal / Informal Leader"]
    LEAD -->|"decrees / obligations /\nrevocations"| A

    A -->|"claim / accusation"| COURT["Justice System\n(9 judges, cases=1 @ 600 steps)"]
    COURT -.->|"corruptDecisions /\nwrongfulVerdicts\n(0 fired @ 600 steps)"| PUN["Punishment / Acquittal"]
    A --x|"achievements=0\n@ 600 steps"| PRIDE["Reputation Pride Broadcast"]
```

---

## 8. Описание коммуникации (§4.5)

Коммуникация реализована через `src/sim/ucolAcoustics.ts` (668 стр.), `src/sim/relationalCommunication.ts` (3 728 стр.), `src/sim/socialNetworkDialogue.ts` (1 022 стр.), `src/sim/intentSearch.ts` (социальные расспросы) и `src/audio/localTts.ts` (355 стр.).

### 8.1. Аудит 8-ступенчатой лестницы коммуникации (§4.5)

| Ступень | Статус | Реальная реализация в коде |
|---|---|---|
| **1. Услышать (акустика)** | `CONFIRMED` | `ucolAcoustics.ts` рассчитывает громкость, затухание по расстоянию, погодный/средовой шум и преграды, разделяя прямого адресата и случайных слушателей (AOE). |
| **2. Распознать слова** | `PARTIALLY CONFIRMED` | Структурированный `SemanticMessage` + шаблонная генерация русскоязычного текста; искажение моделируется потерей/шумом полей, а не распознаванием фонем/лексем. |
| **3. Понять смысл** | `PARTIALLY CONFIRMED` | Получатель читает структурированные `SemanticComponents` (тема, акторы, координаты, намерение), без настоящего синтаксического парсинга естественного языка. |
| **4. Поверить** | `CONFIRMED` | Фильтрация через доверие к источнику (`relations[sender].trust`), `epistemicProfiles`, скептицизм и проверку противоречий с собственной памятью. |
| **5. Согласиться** | `CONFIRMED` | Принятие руководства/просьбы/указа проходит через `intentSearch` (`guidanceAccepted` / `guidanceRefused` / `guidanceDivergedAlternative`) и `governance` (`mandateCompliance`). |
| **6. Запомнить** | `CONFIRMED` | Запись в `memories`, `spatialMemory`, `personMemory` и `relationalComm.messages/reports` (`260` сообщений и `360` отчётов в `EXP_D`). |
| **7. Усвоить понятие** | `PARTIALLY CONFIRMED` | Ограничено усвоением ID мемов, фактов о локациях/персонах и карточками обучения традициям (`traditionsLearned = 0` в `EXP_D`); новых понятий/грамматики NPC не изобретают. |
| **8. Научиться действовать на основе информации** | `CONFIRMED` (частично) | `rumorSearchInfluences = 116–255` реально меняют пространственные ориентиры поиска, а передача мемов меняет `DialecticField`; но глубокое процедурное обучение со слов ограничено `programmableSkills.ts`. |

**Ложь, ирония, сарказм (`PARTIALLY CONFIRMED` / `MISSING`):** намеренный обман и детекция лжи (`deceptionsDetected`, `liesExposed`) заложены в `intentSearch.ts` и `socialEpistemicsJustice.ts` (но на 600 шагах `EXP_D` оба счётчика равны `0`). **Ирония и сарказм (`MISSING`):** прагматическая инверсия смысла высказывания в контексте не моделируется.

### 8.2. Диаграмма №6: Система коммуникации

```mermaid
flowchart LR
    SPK["Speaker NPC\n(Intent + HESOL + Memory)"] --> PROD["produceUtterance /\nrelationalCommunication.ts\n(Structured SemanticComponents\n+ RU Templates)"]
    PROD --> ACOUST["ucolAcoustics.ts\n(Volume, Distance Decay,\nNoise, Nonverbal Cues)"]
    ACOUST -->|"Direct Target"| HEAR["Listener Perception\n(Audibility & Confidence)"]
    ACOUST -.->|"AOE Eavesdroppers"| HEAR
    ACOUST -.->|"UI audio only"| TTS["localTts.ts\n(Web Speech Prosody)"]

    HEAR --> TRUST["Epistemic Filter\n(Trust, Contradiction,\nRumor Mutation 23-47%)"]
    TRUST --> MEM["Memory / SpatialMap /\nClaims Update"]
    TRUST -->|"inquiriesAnswered=255"| SEARCH["intentSearch Redirects"]
    MEM --> RZX["Listener RZX\n(LeftChannel & DialecticField)"]

    SPK -.->|"dialogueFloor\n(0 events @ 600 steps)"| FLOOR["Turn-Taking Floor\n(socialNetworkDialogue.ts)"]
    PROD --x|"MISSING: compositional\nNLP / irony / sarcasm"| HEAR
```

---

## 9. Описание экономики (§4.6)

Экономика реализована на стыке 4 модулей (`CONFIRMED`): `physicalEconomy.ts` (2 266 стр.), `settlementEconomy.ts` (1 754 стр.), `physicalCargoAndOwnership.ts` (1 527 стр.) и `materialCulture.ts` (1 323 стр.):
- **Материальные ресурсы vs информация о них (`CONFIRMED`):** физические запасы (`grain`, `timber`, `stone`, `tools`, `water`, переработка муки `__foodProcessing`) хранятся в хабах, на баржах/телегах (`barge-1`, `carts`) и у NPC; информация о дефицитах и местонахождении ресурсов хранится отдельно в субъективной `spatialMemory` и `reports`, что допускает устаревшие сведения (`staleMemoryChecks`).
- **Производство, логистика и транспорт:** активное управление баржами/обозами (`pilot-transport`), торговые доставки (`tradeDeliveries = 7–20` в прогонах), износ дорог (`avgRoadWear ≈ 0.42`), крафт инструментов (`toolsCraftedCount = 0–3`), маяки (`fieldBeaconCount`, `beaconsTendedCount`).
- **Собственность, обязательства и дефицит:** `cargoOwnership` отслеживает владельцев грузов и кражи/рейды (`cargoRaidsCount`, `foodRaidsCount`); `politicsAndArmies` ведёт `obligations` и `treatyCount`.
- **Институциональные ограничения (`PARTIALLY CONFIRMED` / `MISSING`):** нет свободного рыночного ценообразования через книгу заявок/денежную эмиссию/инфляцию/кредит с процентами; налоги, долги и неравенство моделируются через квоты/указы/перераспределение запасов хабов и владение предметами, а не через макроэкономический денежный цикл.

### 9.1. Диаграмма №8: Экономические процессы

```mermaid
flowchart LR
    DEPO["World Ecology Deposits\n(Grain, Timber, Stone, Water)"] --> GATH["Forage / Harvest / Draw Water"]
    GATH --> HUB["Settlement Hub Stores\n(grain: 172->85, timber: 145->42)"]
    HUB --> CRAFT["Material Culture & Processing\n(Flour, Tools, Equipment)"]
    HUB --> CARGO["Physical Cargo & Ownership\n(Carts, Barges, Ownership Ledger)"]
    CARGO -->|"Road Wear (~0.42)\n& Logistics Delay"| TRADE["Trade Deliveries (7-20)\n& Redistribution"]
    TRADE --> HUB
    HUB --> CONS["NPC Consumption\n(Hunger / Thirst Relief)"]
    CARGO -.->|"Unmanned / Scarcity"| RAID["Cargo & Food Raids"]

    HUB -.->|"Subjective Info\n(Can Be Stale)"| MEM["NPC Spatial Memory & Rumors"]
    MEM --> MOT["Economic Motivation\n(Search / Trade / Migrate)"]
    MOT --> GATH

    HUB --x|"MISSING: Monetary Supply,\nInterest/Credit, Dynamic Price Book"| TRADE
```

---

## 10. Описание коллективных систем

Коллективный уровень объединяет (`CONFIRMED`):
- **Управление и указы (`governance.ts`, `decreeCards.ts`):** иерархические приказы игрока и лидеров NPC (`playerDecreesIssued`, `npcDecreesIssued`), доставка гонцами (`decreeCouriersInTransit`), активные обязательства (`decreeObligationsActive`), нарушения (`decreeViolationsCount`), отзыв полномочий (`revocationsIssuedCount`), стража (`guardsCount = 11`).
- **Экспедиции и территориальная экспансия (`worldAutonomyRework.ts`, `civilizationReconstruction.ts`):** в прогонах активно формируется `12–14` коротких экспедиций (`expeditionsByTier.short = 13–14`, `medium = 0`, `far = 0`), и к 600-му шагу (`EXP_D`) реально возникает `1` новый аванпост (`outposts = 1`), хотя `migrationsCount = 0`.
- **Политика, дипломатия, армии и войны (`politicsAndArmies.ts`, `politicalEscalation.ts`, `multifaction.ts`):** договоры (`treatyCount = 1`), политическая напряжённость (`politicalTension: 0.51 → 0.60`), стычки (`skirmishes: 1 → 18` к 600-му шагу), но на горизонте 108 тиков полноценные армии (`armies = 0`), войны (`warCount = 0`) и расколы (`schismsCount = 0`) ещё не успели развернуться.
- **Смена эпох (`eraIntegration.ts`, 1 141 стр.):** отслеживает фазовые переходы цивилизации и артефакты (`transitions`, `artifacts`), запускается в `stepWorld`.

### 10.1. Диаграмма №9: Коллективное управление

```mermaid
flowchart TB
    PLAYER["Player / NPC Leader"] -->|"Decree Card"| COURIER["Physical Couriers\n(Info Locality Delay)"]
    COURIER -->|"Delivered Mandate"| SUBJ["Subject NPC\n(decreeKnowledge)"]
    SUBJ -->|"Compliance vs Violation\n(RZX + Trust + Fear)"| EXEC["Local Action / Refusal"]
    EXEC -->|"Violation Detected"| GUARD["Guards (11)\n& Justice Cases"]

    PRESS["Local Scarcity / Crowding /\nTension (0.51 -> 0.60)"] --> EXPED["Expeditions (12-14 short)\n-> Outposts (1 @ 600 steps)"]
    PRESS --> POL["Politics & Armies\n(Treaties, Envoys, Skirmishes=18)"]
    POL -.->|"Longer Horizon:\nWars / Alliances / Armies=0 @ tick 108"| ERA["Era Integration\n(Civilizational Transitions)"]
    GUARD -.->|"Corruption / Wrongful Verdict\n(0 @ tick 108)"| LEGIT["Institutional Legitimacy"]
    LEGIT -.-> SUBJ
```

---

## 11. Описание биологических механизмов (§4.9)

- **Виды и межвидовая динамика (`factionEcology.ts`, `speciesHostility.ts`, `worldEcology.ts`):** несколько видов с различными параметрами выживания, межвидовой настороженностью/враждой и ресурсными нишами **[E]**.
- **Демография и расселение:** `aliveCount` в прогонах 63–67; при `seed=993013` за 600 шагов `deaths = 0`, `outposts = 1`. Рождаемость, старение и смертность реализованы в `world.ts` / `worldEcology.ts`, но их динамика проявляется на многодневных горизонтах (`UNVERIFIED` на масштабе >10 игровых дней).
- **Экологическая обратная связь:** истощение запасов в прогонах наглядно подтверждено (`grain: 172 → 109 → 85`, `timber: 145 → 89 → 42` за 150 → 300 → 600 шагов!).
- **Культурная эволюция vs биологическая:** культурная эволюция (мемы, нормы, навыки) реально работает на коротком горизонте; биологическая эволюция (генотипы, мутации, естественный отбор наследуемых черт) — **`MISSING`**.

---

## 12. Описание физических систем

- **Ландшафт и навигация (`terrain.ts`, `world.ts`):** 2D/3D-карта высот, поселения, дороги с динамическим износом (`avgRoadWear`), поиск пути и локальные перенаправления (`navigationRedirects`).
- **Механика столкновений и боя (`physiologyCombat.ts`, `survivalAndCombat.ts`):** радиусы тел, отталкивание в толпе, потеря равновесия (`balance`), падение (`prone`), попытка встать (`trying_to_rise`), дальность и сила ударов.
- **Среда, время и акустика:** смена дня и ночи (`hourOfDay`), сезоны, погода, плотность тумана (`mistDensity`), дальность видимости (`getVisibilityRange`), акустическое затухание (`ucolAcoustics.ts`).
- **Чего нет (`MISSING`):** нет твёрдотельной 3D-физики (нет движка типа Rapier/Bullet), нет баллистики снарядов с ветром, нет тепловой динамики зданий/пожаров, нет гидравлики воды.

---

## 13. Описание графики и анимаций

Реализовано в `src/world/engine.ts` (2 933 стр.), `src/world/assets.ts` (1 330 стр.), `src/world/textures.ts` (239 стр.) и `src/audio/localTts.ts` (355 стр.) (`CONFIRMED`):
- **Что реально отображается в 3D:** процедурный рельеф, здания хабов, дороги, маяки, ярмарки, маркеры стычек, трупы, знамёна армий, лучи контроля нежити (`undead tether`), модели NPC с позами (`standing`, `prone`, `unconscious`, `trying_to_rise`, `bandaging`, `strike`, `weakness`), импульсы речи (`talkPulse`) и синтез просодии через Web Speech API (`localTts.ts`).
- **Что НЕ отображается визуально (`MISSING` в 3D-адаптере):** нет следов/брызг крови на земле или теле, нет визуально лежащего/подбираемого оружия на местности, нет видимых повязок, нет мимики лица (для HESOL-эмоций), нет визуальной смены одежды по погоде/статусу, нет 3D-индикации судов/слухов/когнитивных режимов непосредственно на сцене (они доступны только в инспекторах/модалках).

---

## 14. Описание обратных связей (§4.7 — Кибернетика и теория управления)

### 14.1. Инвентаризация контуров обратной связи

| Контур | Тип ОС | Статус | Реальный механизм и риск устойчивости |
|---|---|---|---|
| **RZX `applyFeedbackLoop` → `token.bias` / `metaSyntaxLinkWeights`** | Адаптивная (смешанная) | `CONFIRMED` | Корректирует когнитивные смещения по итогам действий; медленный контур, устойчивый при ограничении `[-0.5, 0.5]`. |
| **`DialecticField` модификаторы → `conflictEnergy` → `selectRzxMode`** | **Положительная (разгоняющаяся!)** | `CONFIRMED` | Накопление модификаторов (21.5/NPC) + двойная инъекция `hesol:pleasure` (+/-) загоняет `conflictEnergy → 0.95` и запирает 98.5% NPC в `translogical` (потеря разнообразия режимов). |
| **`homeostaticDialecticField` (`rzxCoEvolution.ts`)** | Отрицательная (демпфирующая) | `PARTIALLY CONFIRMED` | Призвана гасить разгон поля, но на живых прогонах (`EXP_A/D`) не справляется с притоком модификаторов. |
| **Пространственное затухание восприятия (`RightChannel`)** | Отрицательная (стабилизирующая) | `CONFIRMED` | Сглаживает реакцию по расстоянию, подавляя синхронные массовые колебания толпы. |
| **Конкурирующие контроллеры (`92` вызова `requestNpcDirective` + `4` `.targetPos`)** | **Конфликт регуляторов** | `CONFIRMED` | 51/92 вызова с `forceOnCrisisReflex: true` способны вырывать управление у RZX и PFC, создавая риск циклических переключений между кризисным рефлексом и когнитивным планом. |
| **Слухи → Поиск (`rumorSearchInfluences`) → Движение → Новые слухи** | Информационная с задержкой и шумом | `CONFIRMED` | Мутация слухов 23–47% + информационная локальность создают реальное запаздывание и накопление ошибок навигации. |
| **Истощение ресурсов → Напряжённость → Стычки → Травмы → Слабость → Падение добычи** | **Положительная (каскад упадка)** | `CONFIRMED` | В `EXP_D`: зерно падает `172→85`, древесина `145→42`, стычки растут `1→18`, ослабленных `14→45` (67% населения). |
| **Наблюдаемость (`Observatory` + `FrequencyLab`)** | Внешняя диагностическая | `CONFIRMED` | Хорошая наблюдаемость агрегатов; **дефект:** сама телеметрия записывается внутрь `WorldState` (`lastStepMs`, `cpuMsTotal`), нарушая побитовую повторяемость сейвов. |

### 14.2. Диаграмма №10: Общая карта обратных связей

```mermaid
flowchart TB
    RZX["RZX Cognition\n(DialecticField + Modes)"] -->|"+ modifiers (21.5/NPC)\n+ dual HESOL +/-"| SAT["[INSTABILITY] conflictEnergy -> 0.95\n(98.5% translogical lock-in)"]
    SAT -.->|"weak negative feedback:\nhomeostaticDialecticField"| RZX

    RZX -->|"intent"| PFC["brainCore PFC Gate"]
    CRISIS["17 Modules (51/92 forceOnCrisisReflex)"] -.->|"competing controller\nbypass"| EXEC["NPC Execution"]
    PFC --> EXEC

    EXEC -->|"Resource Depletion\n(grain 172->85)"| TENS["Political Tension (0.51->0.60)\n& Skirmishes (1->18)"]
    TENS -->|"Combat & Bleed (18)"| WEAK["Physiological Weakness\n(45/67 NPCs = 67%)"]
    WEAK -->|"Reduced Output & Urgency"| CRISIS

    EXEC -->|"Outcomes"| FB["FeedbackLoop\n(token.bias & cardOutcomeMemory)"]
    FB -->|"adaptive negative/positive"| RZX

    EXEC -->|"Speech + Rumor Mutation (47%)"| RUMOR["Delayed & Noisy Info Flow"]
    RUMOR -->|"Spatial Decay (stabilizing)"| RZX

    EXEC --x|"MISSING: Closed-loop\nPopulation/Economy Homeostat"| TENS
```

---

## 15. Межсистемная карта зависимостей (§6)

Ниже — три сквозные трассировки из §6 (полная матрица всех 24 ключевых межсистемных связей с задержками, вероятностью отказа и ошибками вынесена в [RZX_CAUSAL_DEPENDENCY_MAP.md](./RZX_CAUSAL_DEPENDENCY_MAP.md)):

1. **Цепочка голода и поиска пищи:**
   `Hunger (Subject.physiology)` → `Limbic Motivation (rzx.ts)` → `Spatial Memory (intentSearch.ts, 991 слот)` → `[ЧАСТИЧНЫЙ РАЗРЫВ: searchesStarted=0, но inquiriesAnswered=255]` → `Social Inquiry (intentSearch + UCOL)` → `Perception (ucolAcoustics)` → `Belief/Map Update (rumorSearchInfluences=255)` → `Intent (brainCore)` → `Movement (world.ts)` → `Food Acquisition / Consumption` → `FeedbackLoop (rzx.ts)`. **Статус:** `PARTIALLY CONFIRMED` (работает, но минует формальный счётчик старта досье `searchesStarted` в большинстве бытовых циклов).
2. **Цепочка оскорбления, боя и мести:**
   `Insult/Hostility` → `UCOL Perception` → `HESOL Interpretation (anger/fear, 704 триггера)` → `evaluateViolenceMotivation (physiologyCombat.ts)` → `PFC Evaluation (brainCore.ts — может быть обойдён forceOnCrisisReflex)` → `[РАЗРЫВ: stepRzxCognition перезаписывает SharedIntent.violenceLevel и revisionHistory]` → `Combat (12 инцидентов, 18 стычек в EXP_D)` → `Injury/Bleed (18)` → `Social Memory (memories + relations)` → `Rumor (rumorMutation=0.466)` → `Reputation / Justice (cases=1)` → `Retaliation`. **Статус:** `PARTIALLY CONFIRMED`.
3. **Цепочка достижения, гордости и неформального лидерства:**
   `Achievement` → `[РАЗРЫВ НА ГОРИЗОНТЕ 600 ШАГОВ: reputationPride.achievements = 0]` → `HESOL Pride (domS.pride = 8, domR.pride = 2 — приходит из других триггеров)` → `Speech (relationalComm messages = 260)` → `Social Perception` → `Admiration/Envy (envy_with_admiration = 1)` → `Status / Informal Influence (topInfluence = 1.45–2.40)`. **Статус:** `PARTIALLY CONFIRMED` (неформальное влияние возникает, но именно контур `reputationPride.achievements` в `socialNetworkDialogue.ts` за 600 шагов не сработал).

---

## 16. Доказательства реальной реализации

| Подсистема | Кодовые доказательства | Тестовые доказательства (`src/sim/*.test.ts`) | Живые прогоны (`EXP_A/B/C/D`, `DET_60`, `SER_600`) |
|---|---|---|---|
| **RZX Core** | `src/sim/rzx.ts` (3 093 стр.), вызов в `world.ts:4870+` | `rzxIntegration.test.ts`, `rzxCoEvolution.test.ts`, `spatialPerception.test.ts` | `B2_NO_RZX` меняет `rumorMut` `0.295→0.132`, `inquiriesAns` `19→0`, `cogDiv` `0.153→0.172` |
| **Memory** | `Subject.memories`, `intentSearch`, `world.ts:4843` | `intentSearch.test.ts`, `predictiveCognition.test.ts` | `B3_NO_MEMORY` обнуляет `rumorMut` (`0.295→0`), режет `norms` (`20→12`) и `inquiriesAns` (`19→0`) |
| **HESOL & UCOL** | `hesolEmotions.ts` (1 678), `ucolAcoustics.ts` (668) | `hesolUcol.test.ts` (1 144 стр.) | `EXP_D`: 67/67 NPC, `704` триггера, `3` переоценки; `B4_NO_HESOL` снижает `cogDiv` `0.153→0.131` |
| **Physiology & Combat** | `physiologyCombat.ts` (1 581), `survivalAndCombat.ts` (1 780) | `integratedBehavior.test.ts` (940 стр.), `survivalAndCombat.test.ts` | `EXP_D`: `45` ослаблены, `18` кровотечений, `12` боёв; `B5_NO_INTEGRATED` обнуляет `weakened` (`14→0`) |
| **PFC & Info Locality** | `brainCore.ts:726`, `world.ts:4748,4897` | `brainReconstruction.test.ts`, `authorityEnforcement.test.ts` | `B7_NO_PFC` повышает `rumorMut` `0.295→0.380`; `B6_NO_INFO_LOCALITY` обнуляет `inquiriesAns` (`19→0`) |
| **Governance & Economy** | `governance.ts` (4 974), `physicalEconomy.ts` (2 266) | `actionCardCalibrationAudit.test.ts`, `physicalEconomy.test.ts` | `EXP_D`: `180` карточек, `20` торговых доставок, `14` экспедиций, `1` новый аванпост |
| **Social Epistemics** | `socialEpistemicsJustice.ts` (1 663) | `socialEpistemicsJustice.test.ts` | `EXP_D`: `9` судей, `1` судебное дело (оправдание), `18` дружеских актов, `4` вспышки паники |

---

## 17. Список неполных механизмов (`PARTIALLY CONFIRMED`)

1. **Каталог из 672 карточек действий (`governance.ts`):** в живых прогонах (150–600 шагов) не используется `638–645` карточек (`94.9–96.0%`), а темп исполнения жёстко квотирован (`40/90/180`), игнорируя даже отключение RZX и памяти.
2. **Социальная сеть и гордость (`socialNetworkDialogue.ts`):** знакомства работают (`intros=7`), но `reputationPride.achievements = 0` и `dialogueFloor.recentEvents = 0` на горизонте 600 шагов.
3. **Правосудие и коррупция (`socialEpistemicsJustice.ts`):** инфраструктура судов, коррупции, лжи и проверок есть в коде, но в 600-шаговом прогоне `liesExposed=0`, `verificationsPerformed=0`, `corruptDecisions=0`, `wrongfulVerdicts=0`, `traditionsLearned=0`, `fearImprintsCreated=0`.
4. **Предиктивная когниция (`predictiveCognition.ts`):** потребляет 3.46 МБ памяти сейва, но на 60 шагах `confirmedCount=0`, `refutedCount=0` (слишком медленный цикл верификации прогнозов относительно объёма хранимых структур).
5. **Маршрутизация мемов (`rzx.ts`):** сведена к поиску подстрок (`includes('coop')` и т.п.), без семантической модели содержания мема.
6. **Mirror System (`rzx.ts`):** отслеживает только 1 цель за такт и не имеет механизма затухания/забывания устаревших кэшей других NPC.
7. **3D-визуализация (`engine.ts`):** позы тела и речь отображаются, но кровь, оружие на земле, повязки, мимика эмоций и судебные сцены отсутствуют.

---

## 18. Список разрывов (`BROKEN` / `MISSING`)

1. **Потеря состояния `SharedIntent` (`src/sim/rzx.ts:2572–2595`, `CONFIRMED`):** `stepRzxCognition` конструирует новый объект `SharedIntent`, не перенося `revisionHistory`, `originalMotive`, `originalTargetId`, `lifecycleStatus`, `violenceLevel`, `willingnessToUseWeapon` и `competingMotivations` из предыдущего `SharedIntent`, записанного `brainCore.ts` / `physiologyCombat.ts`.
2. **Осиротевший модуль `src/sim/worldCoherence.ts` (393 стр., `CONFIRMED`):** `inSrcNonTest = 0` — импортируется только в `worldCoherenceReconstruction.test.ts` и никогда не вызывается ни в `stepWorld`, ни в UI.
3. **Несогласованность счётчиков `intentSearch` (`CONFIRMED`):** в `EXP_D` `inquiriesAnswered = 255` и `rumorSearchInfluences = 255`, но `searchesStarted = 0` и `activeDossiersCount = 0` — социальные расспросы работают в обход формального жизненного цикла поисковых досье.
4. **Разрыв между тремя базами убеждений (`PARTIALLY CONFIRMED`):** `Subject.memories`, `socialEpistemics.beliefs/claims` и `__predictiveCognition.models` не имеют единого протокола реконсиляции противоречий.
5. **Разрыв сохранения в браузере (`CONFIRMED`):** `serializeWorld` достигает **3.84 МБ** за 60 тиков (`dt=0.25`), **8.39 МБ** за 180 тиков и **14.66 МБ** за 600 шагов (`tick=108`), что гарантированно пробивает лимит `localStorage` (5–10 МБ) уже в первые игровые полдня.
6. **Отсутствующие системные домены (`MISSING`):** религия/богословие/ритуал (как системный слой), сон/REM, общая эпидемиология/иммунитет, биологическая генетика/эволюция, генеративный язык/ирония/сарказм, денежно-ценовая рыночная экономика, искусство/музыка/эстетика/юмор.

---

## 19. Список противоречий (`CONFIRMED`)

1. **Единый когнитивный центр vs 92 конкурирующих вызова:** документация описывает `brainCore.ts` как единый PFC-арбитр, но **51 из 92** вызовов `requestNpcDirective` (`55.4%`) передают `forceOnCrisisReflex: true` (обходя PFC), порог отказа PFC сверхмягкий (`< 0.12`), плюс существуют **4 прямых записи `.targetPos =`** вне `brainCore.ts` (`worldAutonomyRework.ts`, `politicsAndArmies.ts`, `physicalCargoAndOwnership.ts`, `intentSearch.ts`).
2. **Семирежимная диалектика RZX vs 98.5%-ное залипание в `translogical`:** архитектура декларирует 7 динамических режимов, но из-за насыщения `conflictEnergy ≈ 0.95` и падения `coherence ≈ 0.155` уже к 54–108 тику 97–98.5% живых NPC застревают в одном режиме (`translogical`).
3. **Двойная полярность одной эмоции HESOL:** в `Subject[0].rzx.dialecticField.modifiers` одновременно присутствуют `hesol-pos-pleasure` (`+0.08`) и `hesol-neg-pleasure` (`-0.09`) от одного источника `hesol:pleasure`, искусственно усиливая внутренний конфликт поля.
4. **Детерминизм симуляции vs недетерминизм сериализации (`DET_60`):** динамика мира 100% детерминирована (0 `Math.random()` в ядре; `subjects`, `hubs`, `factions`, `expeditions`, `socialEpistemics` побитово идентичны), но `serializeWorld(w1) !== serializeWorld(w2)` из-за того, что в 7 разделов `WorldState` (`worldEcology`, `physicalEconomy`, `politicsAndArmies`, `relationalComm`, `eraState`, `freqLab`, `__predictiveCognition`) встроены wall-clock замеры `performance.now()` / `Date.now()`, а `freqLab.telemetry.history` ещё и семплируется по системным часам!
5. **Квантованность карточек действий:** `npcActionCardsExecuted` равен ровно `40` на 150 шагах во ВСЕХ 7 абляциях (`B1–B7`) и во ВСЕХ 3 сидах (`101, 202, 303`), то есть частота исполнения карточек определяется не когнитивным спросом, а внешним жёстким лимитом планировщика.

---

## 20. Известные ограничения

- **Память и сериализация:** `14.66 МБ` на 67 NPC за 108 тиков (~`98.5 КБ`/NPC в `subjects` + `8.27 МБ` в `__predictiveCognition`, `relationalComm`, `__rzxPredictiveIntegration`). При масштабировании до 500–1 000 NPC сериализация и GC станут критическим узким местом.
- **Производительность:** 600 шагов `stepWorld(w, 0.5)` на 67 NPC заняли `13.1 с` (~`21.8 мс/шаг`) в Node/tsx; на 60 FPS в браузере (бюджет 16.6 мс вместе с Three.js) при росте популяции неизбежен переход в `bgLod` (в прогонах `fullLodCount = 64–67, bgLodCount = 0`).
- **Горизонт наблюдений:** все проведённые живые прогоны охватывают `Day 1, 09:00–13:30` (`tick 26–108`); многодневные процессы (смена эпох, войны, вымирание, рождаемость, коррупционные сети, длинные экспедиции `medium`/`far`) не успели проявиться и остаются `UNVERIFIED` на длинном горизонте.
- **Статистическая мощность (§4.8):** в прогонах протестировано 4 сида (`993013`, `101`, `202`, `303`) и 7 абляций — этого достаточно для обнаружения структурных дефектов, но недостаточно для оценки распределений тяжёлых хвостов, фазовых переходов и статистической значимости редких событий.

---

## 21. Неизвестные области, эпистемическая матрица (§10) и UNKNOWN UNKNOWNs (§11)

### 21.1. Разделение науки, инженерии и мнения (§10)

| Категория | Конкретные примеры в проекте |
|---|---|
| **[A] Эмпирические научные ориентиры** | Нетелепатичность восприятия (Mirror System читает только наблюдаемые признаки), пространственное затухание стимулов, ограниченная рациональность и информационная локальность, разделение кратковременных эмоций и длительных настроений (HESOL), кровопотеря/шок/слабость. |
| **[B] Инженерные решения** | 8D-вектор `ResonantToken`, граф `MetaSyntax`, 10 пороговых операторов, `brainCore` с 92 вызовами, 672 карточки с фиксированной квотой, детерминированный PRNG без `Math.random()`, `Observatory` и 7+ встроенных флагов абляции. |
| **[C] Научные гипотезы (требуют проверки)** | Гипотеза 1: диалектическое поле RZX порождает более богатое адаптивное поведение, чем классический utility AI (пока оспаривается 98.5%-ным залипанием в `translogical`). Гипотеза 2: локальная передача слухов с мутацией рождает реалистичную социальную поляризацию без глобальных скриптов. |
| **[D] Философские позиции (§4.10)** | «Личность» NPC здесь = вектор весов/памяти/отношений/травм; «автономия» = отсутствие прямого внешнего приказа, но при жёстком детерминизме; «ответственность» и «справедливость» операционализированы через `socialEpistemicsJustice.ts` (улики/судьи/приговоры), а не через субъективную квалиа-мораль. Может ли NPC действовать вопреки убеждениям? Да — через `forceOnCrisisReflex`, страх, приказы, усталость и конфликт `DialecticField`. |
| **[E] Художественные / игровые условности** | Фэнтези-виды (эльфы, орки, гномы, нежить), некротическое заражение, греческие наименования токенов RZX, прямое издание указов игроком, ускоренный масштаб дня и расстояний. |
| **[F] Неизвестные области** | Долгосрочная устойчивость на 10 000+ тиках, поведение при 500–2 000 NPC в смешанном `fullLod`/`bgLod`, реальная причинная роль каждого из 10 операторов RZX по отдельности. |

### 21.2. Материал для §4.11 (Искусство, культура и абсурд)

Система **не имеет** модулей генерации искусства, музыки, театра, эстетических оценок или распознавания юмора (`MISSING` — проверено по всем 56 модулям `src/sim/`). Имеются лишь точечные лексические/карточные упоминания (шутки/розыгрыши в `socialFriendshipCards.ts`, эмоции `amusement`/`boredom`/`inspiration` в `hesolEmotions.ts`, просодия речи в `localTts.ts`). При этом архитектура **уже способна порождать нелепое/абсурдное поведение** (`CONFIRMED` / `INFERRED`) за счёт: (1) мутации слухов 47% → навигация по ложным координатам; (2) насыщения `conflictEnergy=1.0` → зацикливание в `translogical` и `withdraw`; (3) противоречивой инъекции `hesol:pleasure` (+/-); (4) конкуренции кризисных рефлексов и когнитивных намерений.

### 21.3. UNKNOWN UNKNOWNs — Возможные неизвестные неизвестные (§11)

| # | Потенциальная слепая зона | Почему разработчики могут её не замечать | Что подтвердит или опровергнет |
|---|---|---|---|
| **U1** | **Скрытый фазовый коллапс на длинной дистанции (1000+ тиков):** каскад «дефицит → стычки → 67% ослабленных → крах добычи» может приводить к необратимому вымиранию или вечному ступору мира. | Юнит-тесты и ручные сессии идут 20–300 шагов; уже к 600-му шагу зерно упало вдвое, а 45/67 NPC ослаблены. | Прогон 10 сидов на 3 000–10 000 шагов с фиксацией кривых населения, запасов и смертности. |
| **U2** | **Иллюзия сложности (эпифеноменальность RZX):** часть видимой «живости» мира может создаваться фиксированным карточным планировщиком (40 карт/150 шагов) и 51 кризисным обходом PFC, а не тонкой диалектикой 8 токенов и 10 операторов. | В `B2_NO_RZX` мир продолжает торговать (7 vs 8), отправлять экспедиции (14 vs 12) и выполнять ровно 40 карточек. | Покомпонентная абляция `rzxTokensEnabled`, `rzxOperatorsEnabled`, `rzxModesEnabled`, `rzxDialecticsEnabled` на 20 сидах с замером энтропии траекторий и взаимной информации. |
| **U3** | **Расхождение поведения между `fullLod` и `bgLod`:** при >100–200 NPC часть мира перейдёт в фоновый LOD, где часть когнитивных/физиологических контуров упрощается, порождая «приграничные артефакты» вокруг камеры. | В стандартном старте 64–67 NPC все 100% находятся в `fullLodCount`. | Тест с 300–1 000 NPC (принудительный `bgLod`) и сравнение динамики поселений внутри и вне зоны `fullLod`. |
| **U4** | **Отсутствие мезо-временных циклов (сон, сезонность урожая, взросление поколений, память институтов):** в системе есть секундные рефлексы и эпохальные маркеры, но слаб средний масштаб недель/сезонов/поколений. | Короткие прогоны показывают активность на уровне минут/часов. | Сквозной прогон на 4 полных игровых сезона с аудитом воспроизводства ресурсов и смены поколений. |
| **U5** | **Семантическая слепота мемов и традиций:** мемы работают как строковые теги с эвристическим `includes(...)`, поэтому «эволюция культуры» не может порождать принципиально новые нормы, табу, религии или идеологии за пределами зашитых шаблонов. | Наличие счётчиков `normCount=28` и `rumorMutationRate=0.47` создаёт ощущение живой культуры. | Анализ всех порождённых мемов и норм за 5 000 шагов на предмет выхода за пределы предзаданного словаря действий. |
| **U6** | **Утечка памяти и деградация GC из-за неограниченных буферов:** `dialecticField.modifiers`, `__predictiveCognition`, `relationalComm.messages/reports` и `memories` растут линейно/сверхлинейно (`14.66 МБ` уже к 108-му тику). | Короткие тесты в Node не упираются в квоту `localStorage` и не измеряют профили GC через 2 часа игры. | Замер размера `serializeWorld` и времени тика на тиках 100, 500, 1000, 2000, 5000. |
| **U7** | **Маскировка багов под «живую иррациональность»:** например, потеря `SharedIntent.revisionHistory` в `rzx.ts:2572` или двойной +/- `hesol:pleasure` визуально выглядят как «колебания и сомнения персонажа». | Без пошаговой трассировки полей внутренний сбой неотличим от «глубокой психологии». | Инвариантные тесты сохранности полей `SharedIntent` и полярности `HESOL` между соседними тиками. |

---

## 22. Междисциплинарные вопросы (§9)

Ниже — ключевые стартовые вопросы для консилиума (полный банк из 90+ вопросов по всем 11 академическим и 8 критическим направлениям находится в [RZX_OPEN_QUESTIONS.md](./RZX_OPEN_QUESTIONS.md)):
- **Нейробиолог / Когнитивист:** Является ли насыщение `conflictEnergy → 0.95` следствием неверной нормировки возбуждения/торможения? Может ли система считаться имеющей рабочую и долговременную память без консолидации и при 5 изолированных хранилищах?
- **Биолог / Медик:** Насколько реалистично, что 67% популяции ослаблены и 18 кровоточат при 0 смертях к середине 1-го дня? Какие критические петли обратной связи теряются без сна и инфекций?
- **Психолог:** Не является ли одновременная генерация `+pleasure` и `-pleasure` артефактом? Какие из 15+ эмоций HESOL реально дифференцируют поведение, а не только статистику?
- **Социолог / Антрополог:** Как отличить подлинную самоорганизацию норм (`normCount=28`) от артефакта карточного планировщика? Почему `traditionsLearned=0` и `achievements=0` при высокой плотности контактов?
- **Лингвист:** Является ли передача структурированных `SemanticComponents` «пониманием» или это просто RPC-обмен фактами с декоративным русским шаблоном?
- **Экономист:** Может ли существовать институциональная экономика без ценового сигнала, денег и кредита, только на физических запасах и указах?
- **Кибернетик:** Устойчива ли система при 92 конкурирующих точках ввода директив, 55.4% обходов PFC и положительном контуре `conflictEnergy`?
- **Математик:** Какие инварианты и распределения нужно снять на 50+ сидах и 5 000+ тиках, чтобы доказать наличие/отсутствие фазовых переходов и статистическую значимость вклада RZX?
- **Философ / Этический эксперт:** Где граница между детерминированным перебором 672 карточек и подлинной агентной автономией?
- **Специалист по абсурду:** Какие из наблюдаемых странностей (навигация по 47%-мутировавшим слухам, залипание в `translogical`, 255 расспросов при 0 стартованных поисках) обогащают мир, а какие являются чистыми багами?

---

## 23. Необычные и критические экспертные перспективы (§5)

Фактическая почва из кода для 8 нестандартных участников консилиума:
1. **Циничный политик (§5.1):** В коде существуют `evaluatePowerSeekingDrive` (`governance.ts`), асимметрия информации (`infoLocalityEnabled`), физические гонцы указов (`decreeCouriersInTransit`), неформальное влияние (`topInfluence = 2.40`) и отзыв полномочий (`revocationsIssuedCount`). **Почва для эксплуатации:** персонаж с высоким влиянием может перехватывать/искажать слухи (мутация до 47%), делегировать и отзывать роли и опираться на стражу (`11` стражников), однако полноценный шантаж, подкуп элит и предвыборные коалиции системно не реализованы.
2. **Коррумпированный чиновник (§5.2):** `socialEpistemicsJustice.ts` **явно содержит** механику `corruptDecisions` и `wrongfulVerdicts` в судебных делах (при `9` судьях), а `governance.ts` отслеживает нарушения указов и отчёты (`reports = 360`). **Ограничение:** за 600 шагов `corruptDecisions = 0` — отсутствуют финансовые взятки (нет денежной системы!), фиктивные списания запасов со складов и устойчивые коррупционные синдикаты.
3. **Преступник и манипулятор (§5.3):** Имеются кражи/рейды грузов (`cargoRaidsCount`, `foodRaidsCount`), обман в расспросах (`deceptionsDetected`), ложные обвинения (`accusationsMade`, `liesExposed`), эксплуатация `Mirror System` (она читает только внешние невербальные сигналы, без телепатии!). **Слепая зона:** у NPC нет намеренной «актёрской игры» — они не умеют сознательно фальсифицировать свой `hesol.nonverbal`, чтобы обмануть чужую `Mirror System`.
4. **Военный стратег (§5.4):** Есть армии, стычки (`18` в `EXP_D`), позы/шок/кровопотеря/перевязка (`physiologyCombat.ts`), поиск оружия, линии снабжения (`cargoOwnership`), информационные задержки гонцов и коллективная паника (`4` эпизода). **Слабости:** нет тактического командования флангами/резервами, нет разведки с туманом войны на уровне штаба, нет фортификационной баллистики, а `armies = 0` на коротком горизонте.
5. **Комик и сатирик (§5.5):** Золотая жила абсурда уже есть в коде: 98.5% населения к обеду первого дня впадают в «транслогический» режим на фоне переизбытка внутреннего конфликта от... одновременного положительного и отрицательного удовольствия (`hesol:pleasure`); 45 из 67 жителей ослаблены и 18 истекают кровью, но при этом 36 испытывают доминирующую радость (`joy`) и 49 чувство принадлежности (`belonging`)!
6. **Музыкант и металлист (§5.6):** Есть эмоциональный накал (`hesol`), коллективная паника (`4` вспышки), массовые стычки (`18`), нежить (`undead tether`), просодия речи (`localTts.ts`) и субкластеры (`clusterCount = 4–6`). **Чего остро не хватает:** нет ритмической синхронизации толпы, нет музыки/песен/боевых кличей как коллективного регулятора эмоций и катарсиса, нет субкультурных символов и эстетического бунта.
7. **Религиозные деятели разных традиций (§5.7 — без унификации):**
   - *Институционально-общинная / традиционная перспектива:* видит зачатки общинности (`belonging = 49`), норм (`28`) и судов, но фиксирует полное отсутствие сакрального, храмов, молитвы, ритуалов погребения (трупы лежат на карте без обряда), покаяния и духовного авторитета (`MISSING`).
   - *Мистическая / созерцательная перспектива:* может заинтересоваться режимами RZX (`entangled-silence`, `translogical`), но увидит, что в коде они сводятся к числовым порогам `conflictEnergy`, а не к смысловому созерцанию или отречению.
   - *Скептико-реформаторская / антропологическая перспектива:* спросит, почему в мире с реальной нежитью и смертью у жителей не возникают страх смерти, табу, культы предков, ереси и религиозные конфликты.
8. **Специалист по человеческой глупости (§5.8):** Находит сразу два класса явлений:
   - *«Полезная/живая» иррациональность (кандидат на сохранение):* вера искажённым слухам (`47%` мутации), упрямство при низкой когнитивной гибкости, неверные догадки `Mirror System`, коллективная паника.
   - *Техническая «глупость» (кандидат на экспертизу как баг):* забвение собственной истории намерения из-за перезаписи `SharedIntent` в `rzx.ts:2572`, 95% мёртвых карточек действий, перебивание продуманных решений 55%-ми кризисными обходами.

---

## 24. Результаты диагностических прогонов (§8)

Все прогоны выполнены напрямую против реального кода через `npx tsx` (`createInitialWorld`, `stepWorld`, `buildObservatorySnapshot`, `computeWorldMetrics`, `serializeWorld`). Полные необработанные таблицы и команды воспроизведения приведены в [RZX_RUNTIME_EVIDENCE.md](./RZX_RUNTIME_EVIDENCE.md).

### 24.1. Сводка экспериментов A (300 шагов) и D (600 шагов) — `seed=993013`, `dt=0.5`

| Метрика | `EXP_A` (300 шагов, tick 54, Day 1 10:30) | `EXP_D` (600 шагов, tick 108, Day 1 13:30) |
|---|---|---|
| Время расчёта (`ms`) | `5 349` | `13 098` |
| Живые / Смерти | `67 / 0` | `67 / 0` |
| Запасы: Зерно / Древесина / Камень | `109 / 89 / 256` | `85 / 42 / 248` |
| Средн. энергия / Доверие / Напряжённость | `0.812 / 0.479 / 0.512` | `0.752 / 0.468 / 0.599` |
| Когнитивная дивергенция / Мутация слухов | `0.152 / 0.436` | `0.172 / 0.466` |
| Доставки торговли / Экспедиции / Аванпосты | `12 / 14 / 0` | `20 / 14 / 1` |
| Стычки / Боевые инциденты / Ослабленные / Кровотечение | `1 / 0 / 14 / 1` | `18 / 12 / 45 / 18` |
| Карточек выполнено / Ни разу не использовано (из 672) | `90 / 638` | `180 / 640` |
| Режим RZX `translogical` (доля живых) | `65 / 67 (97.0%)` | `66 / 67 (98.5%)` |
| Средн. `conflictEnergy` / `coherence` / модификаторов на NPC | — | `0.950 / 0.155 / 21.5` |
| Память (`memories`) / Отношения / Пересмотры `SharedIntent` | `1 734 / 1 504 / 69` | `2 184 / 1 688 / 102` |
| Расспросы (`inquiriesAnswered` / `searchesStarted`) | `116 / 0` | `255 / 0` |
| Соцсеть: `knownLinks` / `intros` / `achievements` / `dialogueEvents` | `1 / 1 / 0 / 0` | `5 / 7 / 0 / 0` |
| Эпистемика: дела / паника / коррупция / ложь разоблачена | — | `1 (оправдан) / 4 / 0 / 0` |
| Размер `serializeWorld` | — (`8.39 МБ` @ 180×0.25) | **`14 662 808` байт (`14.66 МБ`)** |

### 24.2. Семифакторная абляция `EXP_B` (`seed=993013`, 150 шагов, `dt=0.5`, tick 26)

| Вариант абляции | Время (мс) | Зерно | Древ. | `cogDiv` | `rumorMut` | Торговля | Экспед. | Нормы | Карты | `weakened` | `inquiriesAns` | `translogical` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`B1_FULL`** (база) | 2092 | 172 | 145 | 0.153 | 0.295 | 8 | 12 | 20 | 40 | 14 | 19 | 47 / 64 |
| **`B2_NO_RZX`** (`rzxEnabled=false`) | 1617 | 162 | 169 | 0.172 | 0.132 | 7 | 14 | 21 | 40 | 12 | **0** | 7 / 64 |
| **`B3_NO_MEMORY`** (`memoryEnabled=false`) | 1694 | 158 | 150 | 0.124 | **0.000** | 7 | 12 | **12** | 40 | 14 | **0** | 50 / 64 |
| **`B4_NO_HESOL`** (`hesolEnabled=false`) | 1666 | 162 | 153 | 0.131 | 0.267 | 7 | 13 | 21 | 40 | 13 | 17 | 50 / 64 |
| **`B5_NO_INTEGRATED`** (`integratedBehavior=false`) | 1434 | 146 | 153 | 0.136 | 0.234 | 7 | 13 | 22 | 40 | **0** | 22 | 43 / 63 |
| **`B6_NO_INFO_LOCALITY`** (`infoLocality=false`) | 1654 | 153 | 156 | 0.140 | 0.136 | 8 | 13 | 21 | 40 | 15 | **0** | 57 / 63 |
| **`B7_NO_PFC`** (`rzxPfcEnabled=false`) | 1488 | 175 | 157 | 0.143 | **0.380** | 7 | 11 | 20 | 40 | 15 | 17 | 48 / 64 |

### 24.3. Мульти-сид чувствительность `EXP_C` (150 шагов, `dt=0.5`, tick 26) и проверка детерминизма `DET_60`

- **Сиды `101 / 202 / 303`:** живых `67 / 65 / 64`, зерно `165 / 165 / 147` (при 101-м также `tradeDeliv` и `inquiriesAnswered = 19 / 25 / 34`), `rumorMut = 0.228–0.310`, `neverUsedCards = 638 / 643 / 643`, `cardsExec = 40 / 40 / 40`, аномалии `Observatory` во всех 3 сидах идентичны (`anom-dup-rumors`, `anom-low-card-coverage`).
- **Детерминизм `DET_60` (`seed=993013`, 60 шагов × 2):** динамическое состояние мира (все NPC, хабы, фракции, экспедиции, социальная эпистемика) **побитово идентично**, но `serializeWorld` расходится ровно в **7 телеметрических ветках** (`worldEcology`, `physicalEconomy`, `politicsAndArmies`, `relationalComm`, `eraState`, `freqLab`, `__predictiveCognition`) из-за встроенных `performance.now()` / `Date.now()`.

---

## 25. Перечень данных, необходимых для дальнейшей экспертизы

Чтобы внешний консилиум смог перейти от структурного аудита к статистически строгой научной экспертизе, необходимо дополнительно собрать (на следующем этапе, после согласования протокола):
1. **Длинные прогоны (3 000–10 000 шагов, 5–20 игровых дней)** на выборке из ≥30 случайных сидов — для проверки демографической устойчивости, смены эпох, войн, коррупции, правосудия, средних/дальних экспедиций и каскада истощения ресурсов.
2. **Полную покомпонентную абляционную матрицу RZX:** отдельные прогоны для `rzxTokensEnabled`, `rzxOperatorsEnabled`, `rzxModesEnabled`, `rzxDialecticsEnabled`, `rzxMetaSyntaxEnabled`, `rzxMirrorEnabled`, `rzxLeftChannelEnabled`, `rzxRightChannelEnabled`, `rzxSynthesisEnabled`, `rzxMemesEnabled` и поштучного отключения каждого из 10 операторов (`rzxDisabledOperator`).
3. **Пошаговую трассировку (микролог) 5–10 отдельных NPC** на 200 тактах: входные стимулы → `DialecticField` → `SharedIntent` до и после `stepRzxCognition` → `brainCore` (принято/отклонено/обойдено) → действие → обратная связь — для точной количественной оценки частоты перебивания решений и потери `SharedIntent`.
4. **Стресс-тест масштабирования и LOD:** прогоны на 200, 500 и 1 000 NPC с замером расхождения поведения между `fullLod` и `bgLod`, времени тика, потребления RAM и скорости роста `serializeWorld`.
5. **Повешенную статистику по всем 672 карточкам действий:** причины неисполнения для каждой из ~640 неактивированных карточек (недоступные предусловия vs низкий приоритет vs квота планировщика).
6. **Семантический дамп всех сгенерированных слухов, сообщений, мемов и норм** за 2 000+ шагов для качественного анализа лингвистами, социологами и специалистами по культурной эволюции.
