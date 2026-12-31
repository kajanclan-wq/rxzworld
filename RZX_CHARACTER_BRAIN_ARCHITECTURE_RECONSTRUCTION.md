# ПОЛНАЯ ТЕХНИЧЕСКАЯ РЕКОНСТРУКЦИЯ МОЗГА ПЕРСОНАЖА И ИНТЕГРАЦИИ RZX

> **Тип документа:** Исследовательско-криминалистическая реконструкция фактического состояния кодовой базы (read-only аудит)  
> **Объект исследования:** Когнитивная архитектура NPC и интеграция метаязыка RZX в текущем проекте (`src/sim/*`)  
> **Ограничение:** Исходный код, тесты, конфигурации и подсистема Observatory не модифицировались. Документ описывает **фактически исполняемый код**, строго отделяя его от проектных комментариев, JSDoc и устаревших аудитных снимков (в частности, `src/sim/forensicAudit.ts`).

---

## Легенда статусов и уровней доказательности

### Статусы реализации механизмов
- **Реализовано** — логика и структуры данных действительно существуют в коде.
- **Подключено** — механизм вызывается из рабочего цикла симуляции (`stepWorld` или активных обработчиков).
- **Используется** — результат работы механизма реально изменяет последующие вычисления, состояние или поведение NPC.
- **Частично реализовано** — реализована лишь часть заявленной функции, либо отсутствуют ключевые связи/переходы.
- **Изолировано** — код/функция существует и экспортируется, но не имеет рабочего пути вызова в продакшен-цикле симуляции (может вызываться только тестами).
- **Заглушка** — имеется интерфейс, поле, счётчик телеметрии или декоративное/фиктивное вычисление без реального каузального эффекта.
- **Не обнаружено** — сущность или механизм в текущей кодовой базе отсутствует.

### Уровни доказательности
- `[Код+Цепочка]` — **Подтверждено кодом и цепочкой вызовов** (прослежены точные файлы, функции, строки, входы и выходы).
- `[Тест]` — **Подтверждено тестом** (в дополнение к коду имеется явная проверка в `*.test.ts`).
- `[Частично]` — **Подтверждено частично** (механизм вызывается, но сквозной поведенческий эффект опосредован или не покрыт динамическим прогоном в рамках этого аудита).
- `[Предположение]` — **Предположение на основании структуры кода** (помечено явно там, где без инструментального прогона невозможно дать абсолютную количественную оценку).
- `[Не подтверждено]` — **Не удалось подтвердить** (отсутствуют достаточные основания в коде).

---

## Оглавление

- [Часть I. Общая карта мозга персонажа и структурные подсистемы](#часть-i-общая-карта-мозга-персонажа-и-структурные-подсистемы)
  - [2. Главная карта когнитивной архитектуры и точки входа](#2-главная-карта-когнитивной-архитектуры-и-точки-входа)
  - [3. Структурная карта основных узлов мозга](#3-структурная-карта-основных-узлов-мозга)
    - [3.1. Левое когнитивное полушарие (`leftChannel`)](#31-левое-когнитивное-полушарие-leftchannel)
    - [3.2. Правое когнитивное полушарие (`rightChannel`)](#32-правое-когнитивное-полушарие-rightchannel)
    - [3.3. Лимбическая система (`limbic`)](#33-лимбическая-система-limbic)
    - [3.4. Префронтальная кора (`prefrontal`, PFC)](#34-префронтальная-кора-prefrontal-pfc)
- [Часть II. Память, восприятие, субъективный мир и зеркальная система](#часть-ii-память-восприятие-субъективный-мир-и-зеркальная-система)
  - [4. Полная архитектура памяти персонажа](#4-полная-архитектура-памяти-персонажа)
  - [5. Восприятие, `SubjectiveWorldModel`, предиктивное познание и предиктивная мотивация](#5-восприятие-subjectiveworldmodel-предиктивное-познание-и-предиктивная-мотивация)
  - [6. Зеркальная система (`Mirror System`)](#6-зеркальная-система-mirror-system)
- [Часть III. Ядро RZX: токены, метасинтаксис, DialecticField, операторы и режимы](#часть-iii-ядро-rzx-токены-метасинтаксис-dialecticfield-операторы-и-режимы)
  - [7. Полная реконструкция ядра RZX](#7-полная-реконструкция-ядра-rzx)
    - [7.1. `ResonantToken` и 8-мерное пространство активации](#71-resonanttoken-и-8-мерное-пространство-активации)
    - [7.2. `MetaSyntax`](#72-metasyntax)
    - [7.3. `DialecticField`](#73-dialecticfield)
    - [7.4. Все 10 операторов `RZX_OPERATORS`](#74-все-10-операторов-rzx_operators)
    - [7.5. Все 7 режимов `RZX_MODES`](#75-все-7-режимов-rzx_modes)
    - [7.6. `collapse`, `echo`, `resonance` vs забывание и удаление памяти](#76-collapse-echo-resonance-vs-забывание-и-удаление-памяти)
- [Часть IV. Обратная связь и культурно-меметический слой](#часть-iv-обратная-связь-и-культурно-меметический-слой)
  - [8. `FeedbackLoop` — обучение vs числовая регистрация](#8-feedbackloop--обучение-vs-числовая-регистрация)
  - [9. Меметическая система (`Meme System`)](#9-меметическая-система-meme-system)
- [Часть V. Намерения, карты действий и речевая система](#часть-v-намерения-карты-действий-и-речевая-система)
  - [10. `SharedIntent` и непрерывность задач](#10-sharedintent-и-непрерывность-задач)
  - [11. Карты действий NPC (`Action Cards`)](#11-карты-действий-npc-action-cards)
  - [12. Речь, язык и социальная коммуникация](#12-речь-язык-и-коммуникация)
- [Часть VI. Сквозной когнитивный цикл и трассировка реальных сценариев](#часть-vi-сквозной-когнитивный-цикл-и-трассировка-реальных-сценариев)
  - [13. Фактический end-to-end цикл и диаграммы архитектуры (Mermaid)](#13-фактический-end-to-end-цикл-и-диаграммы-архитектуры-mermaid)
  - [14. Трассировка 5 реальных сценариев по коду](#14-трассировка-5-реальных-сценариев-по-коду)
- [Часть VII. Структурные разрывы, обходные пути и верификация фактов](#часть-vii-структурные-разрывы-обходные-пути-и-верификация-фактов)
  - [15. Каталог мёртвых полей, сломанных условий, параллельных контуров и bypass-путей](#15-каталог-мёртвых-полей-сломанных-условий-параллельных-контуров-и-bypass-путей)
  - [16. Сводная таблица «Факты vs Предположения» и доказательная база](#16-сводная-таблица-факты-vs-предположения-и-доказательная-база)
- [Часть VIII. Итоговые выводы для будущей фундаментальной реконструкции (A–E)](#часть-viii-итоговые-выводы-для-будущей-фундаментальной-реконструкции-ae)

---

# Часть I. Общая карта мозга персонажа и структурные подсистемы

## 2. Главная карта когнитивной архитектуры и точки входа

### 2.1. Где живёт «мозг» NPC
В текущей кодовой базе мозг персонажа **не инкапсулирован в единый модуль**. Он распределён между:
1. **Ядром RZX** (`src/sim/rzx.ts`, 1949 строк) — хранит состояние `Subject.rzx: RzxState` (`src/sim/types.ts:242–302`) и исполняет функции `stepRzxCognition`, `stepRzxPartial`, `applyFeedbackLoop`, `evaluateRzxRaidOrConflictDeliberation`.
2. **Оркестратором тика и физического исполнения** (`src/sim/world.ts`, 6784 строк) — формирует сенсорный стимул (`buildStimulusForSubject`), управляет расписанием когнитивных тиков, двигает NPC к `targetPos`, исполняет прибытие по `sharedIntent.actionKind`, обрабатывает мандаты (`resolveMandateAtRecipient`) и рейды (`stepCombatAndRaids`).
3. **Многочастотным планировщиком и очередью событий** (`src/sim/frequencyLab.ts`, 1496 строк) — управляет `Subject.scheduler` (`SubjectSchedulerState`), `Subject.cardScheduler` (`SubjectCardSchedulerState`) и очередью `Subject.pendingEvents` (`enqueueRzxEvent`, приоритеты `1..8`). Важно: **невоенный LOD полностью отключён** (`assignAdaptiveLod` в `frequencyLab.ts:784–792` всегда возвращает `'full'`).
4. **Движком карт действий и указов** (`src/sim/governance.ts`, 3732 строк) — запускает независимый цикл `stepNpcActionCards`, интерпретацию указов (`interpretDecreeForSubject`, `classifyDeviation`) и принуждение стражей.
5. **Коэволюцией психологического пространства и карт** (`src/sim/rzxCoEvolution.ts`, 1009 строк) — по умолчанию активен профиль `i4_coevolution_final` (`rzxCoEvolution.ts:166`), меняющий математику `DialecticField` (гомеостаз), оценку токенов карт (`computePeakAwareTokenScore`) и вносящий обратные психологические сдвиги после исполнения карт (`applyCardPsychologicalBridge`).
6. **Предиктивным познанием и субъективной моделью мира** (`src/sim/predictiveCognition.ts`, 1410 строк) — ведёт `SubjectiveWorldModel` (`state.__predictiveCognition.models[npcId]`), контрфактические ветки (`runCounterfactualBranch`), коррекцию карт (`evaluateCardCandidatesPredictively`), политический прогноз лидеров (`evaluateLeaderPoliticalOptions`) и разрешение ошибок прогноза (`resolvePredictionAgainstObservation`).
7. **Предиктивной мотивацией, восприятием и стеком задач** (`src/sim/rzxPredictiveMotivation.ts`, 1154 строк) — ведёт `state.__rzxPredictiveIntegration` (по умолчанию профиль `full_integrated`, `rzxPredictiveMotivation.ts:296`): 2D-оценку `Desirability × Confidence`, социальные предиктивные сигналы, стек прерванных намерений (`tasksByNpc`), перцептивную память (`perceptionMemoryByNpc`) и расчёт скорости/энергозатрат движения (`computePredictiveMovementProfile`).
8. **Реляционной коммуникацией и экологией информации** (`src/sim/relationalCommunication.ts`, 2096 строк) — ведёт `WorldState.relationalComm`: акустику, многоступенчатое понимание речи, убеждения (`ActorCommState.beliefs`), цепочки слухов (`rumorChains`), ложь (`lies`), речевые мемы (`ActorCommState.memes`) и `jointPlans`.
9. **Социальной эпистемикой, буфером слухов, страхом и правосудием** (`src/sim/socialEpistemicsJustice.ts`, 1337 строк) — ведёт `SocialEpistemicsState`: `SocialClaim`, `evaluateClaimThroughSocialBuffer`, `FearImprint`, суды (`JusticeCase`) и собственный мини-движок 137 социальных карт (`selectBestSocialCard`/`executeSocialBehaviorCard`).
10. **Культурной трансмиссией и возрастной когнитивной пластичностью** (`src/sim/multifaction.ts:975–1208`, `src/sim/civilizationReconstruction.ts:137–260`).

> **Важное разграничение: мозг NPC vs мозг Правителя/Советника (`src/sim/advisor.ts`)**  
> В `WorldState.governance.playerRzx` хранится отдельный объект `RzxState` для правителя (игрока). Функция `buildRulerCognitiveSnapshot` (`src/sim/advisor.ts:168–279`) вычисляет для него сводку (в том числе поля `leftMemoryCount`, `rightMemoryCount`, `integratedMemoryCount` в `advisor.ts:219–221`, которые **являются счётчиками истории указов и отклонённых карточек игрока**, а НЕ банками памяти NPC). Этот контур обслуживает советника/указы игрока и не является когнитивным движком обычного NPC. `[Код+Цепочка]`

### 2.2. Главные точки входа в мозг NPC в рамках одного тика `stepWorld` (`src/sim/world.ts:4742–6544`)
Порядок вызова когнитивных и смежных подсистем внутри `stepWorld(state, realDt)`:

| Этап | Где вызывается | Каденс / триггер | Что делает с мозгом NPC |
|---|---|---|---|
| 1 | `world.ts:5225` | Раз в 12 тиков (`predictiveCognition.ts:1332`), бюджет 8 NPC/тик | `stepPredictiveCognition`: разрешает зрелые `PredictionRecord` (через `applyFeedbackLoop` при опровержении), синхронизирует `SubjectiveWorldModel`, строит ветки (`buildPredictiveAdjustmentsForRzx`), **но отбрасывает `adjustments`** |
| 2 | `world.ts:5360–5590` | Каждый тик для всех живых NPC | Физическое движение (`computePredictiveMovementProfile`), прибытие к `targetPos`, исполнение `sharedIntent.actionKind`, вызов `applyFeedbackLoop` (`world.ts:5500, 5650`), `completeActiveTaskAndMaybeResume` |
| 3 | `world.ts:5690–5761` | Каждый тик, по очереди `pendingEvents` + `partialCognitiveInterval` (в `balanced`: 6 тиков, бюджет 48/тик) | Дренаж `pendingEvents` → `stepRzxPartial(s, stimP, comps)` — быстрое частичное обновление `limbic`, `prefrontal`, `mirror`, `rightChannel`, `tokens` без полного пересчёта `DialecticField` |
| 4 | `world.ts:5764–5850` | Адаптивный разнесённый интервал (`balanced`: `combat=2`, `conflict=4`, `social=10`, `free=18`, `routine=32`, maxAge=60; бюджеты urgent=32, bg=24) | `buildStimulusForSubject` → `stepPerceptionDecay` → `perceiveSocialPredictiveSignals` → **`stepRzxCognition`** → **`evaluatePredictiveMotivation`** (может пост-перезаписать `sharedIntent.actionKind = 'withdraw'`) → `emitSocialPredictiveSignal` → `transitionNpcTask` |
| 5 | `world.ts:5852–5920` | Сразу после `stepRzxCognition`, если есть `res.utterance` и прошёл `socialUpdateInterval` | Обычный речевой канал (`world.ts`): поиск 1 ближайшего слушателя в `HEARING_RADIUS`, `updateAsymmetricRelation`, мутация слуха (`mutateRumorText`), `pushMemory`, мост в `emitSemanticMessage` |
| 6 | `world.ts` (`stepGovernanceSystem` → `stepNpcActionCards`, `governance.ts:2707`) | Глобальный гейт `min(6, cardEvalFrequency)` + независимый `SubjectCardSchedulerState` (в `balanced`: `min=28`, `maxDelay=120`, бюджет 10 карт/тик) | Оценка карт (`evaluateUnifiedNpcCardScore` + `evaluateCardCandidatesPredictively`), мгновенное исполнение `switch(card.worldEffect)` в обход `SharedIntent`, запись `cardOutcomeMemory`, `applyFeedbackLoop`, `applyCardPsychologicalBridge` |
| 7 | `world.ts` (`stepCombatAndRaids`, `world.ts:2950–3050`) | При рейде / столкновении фракций | Для живых NPC вызывает `evaluateRzxRaidOrConflictDeliberation` (`rzx.ts:1735`) + `applyFeedbackLoop` (`world.ts:3043`); для неконтролируемой нежити — **обход** через `undeadHuntTrigger` (`world.ts:2957`) |
| 8 | `world.ts` (`resolveMandateAtRecipient`, `world.ts:4435–4545`) | Событийно при доставке мандата гонцом | Немедленный внеочередной `stepRzxCognition` с `pendingMandate`, затем `applyFeedbackLoop` (`world.ts:4504`) и `pushMemory` (`world.ts:4508`) |
| 9 | `world.ts` (`stepRelationalCommunication`, `relationalCommunication.ts:1805`) | Наблюдение: %10 тиков (8 NPC); речь: %8 тиков (2–12 NPC); затухание: %48 тиков | Наблюдение (`observeActor`), автономная речь (`emitSemanticMessage`, `retellBelief`), обновление `beliefs`, `memes`, `rumorChains`, `jointPlans`, прямая мутация `listener.rzx.limbic` / `tokens` / `leftChannel.activeConcepts` |
| 10 | `world.ts` (`stepSocialEpistemicsJustice`, `socialEpistemicsJustice.ts:1225`) | Раз в 18 тиков | Назначение судей, `stepFearPropagation`, 1–3 пары случайных соседей: мини-движок `selectBestSocialCard` / `executeSocialBehaviorCard`, эмиссия `SocialClaim`, буфер `evaluateClaimThroughSocialBuffer`, `openJusticeCase`/`resolveJusticeTrial` |
| 11 | `world.ts:6490` | По `culturalAdaptationInterval` (в `balanced`: 24 тика) | `stepCulturalTransmissionAndResistance` (`multifaction.ts:975`): распространение видовых мемов в `Subject.culture.memes`, гибридные практики, `acquiredCulturalCards` |

---

## 3. Структурная карта основных узлов мозга

### 3.1. Левое когнитивное полушарие (`leftChannel`)

- **Статус:** **Частично реализовано / Редуцировано до выходного дескриптора** (отдельного модуля левого полушария и отдельного банка левой памяти для NPC **не обнаружено**). `[Код+Цепочка]`
- **Структура данных** (`src/sim/types.ts:276–280`):
  ```ts
  leftChannel: {
    semanticCoherence: number; // 0..1
    activeConcepts: string[];  // до 3..6 строк-тегов
    vocabStyle: 'terse' | 'figurative' | 'ritual' | 'hesitant';
  };
  ```
- **Где вычисляется:**
  - В `stepRzxCognition` (`src/sim/rzx.ts:1519–1524`, сборка итогового состояния `rzx.ts:1588–1592`) — **строго ПОСЛЕ** того, как `bestAction` и PFC-перехват уже завершились!
    - `semanticCoherence = clamp01(0.35 + focus * 0.45 - noiseLevel * 0.25 - conflictEnergy * 0.15)` (`rzx.ts:1519`).
    - `vocabStyle`: выбирается по порогам `mode`, `limbic.threat`, `semanticCoherence` (`rzx.ts:1520–1524`).
    - `activeConcepts`: массив из 3 элементов `[ACTION_CONCEPT_LEXICON[finalAction].label, ...topTokens.slice(0, 2)]` (`rzx.ts:1590`).
  - Также перезаписывается/дополняется извне:
    - `governance.ts:3246–3248`: добавляет `card.memeTag` в начало `leftChannel.activeConcepts` (обрезка до 3).
    - `relationalCommunication.ts:1434`: добавляет `comp.understoodTags` в начало `leftChannel.activeConcepts` (обрезка до 6).
- **Где реально используется (читатели):**
  1. `produceUtterance` (`rzx.ts:773–855`) — читает `vocabStyle` для выбора стиля реплики.
  2. `realizeSemanticMessage` (`relationalCommunication.ts:985, 993–997`) — читает `vocabStyle` (`'terse'` обрезает до первого предложения, `'hesitant'` добавляет «Кажется…»).
  3. `interpretDecreeForSubject` (`governance.ts:1339`) — читает `semanticCoherence * 0.5` в формуле понимания указа (`comprehension`).
  4. `evaluateUnifiedNpcCardScore` (`governance.ts:2664`) — проверяет `activeConcepts` на совпадение с `card.memeTag`/`card.combinableTags` (`memeHit ? +0.08 : 0`).
  5. `buildStimulusForSubject` (`world.ts:4623–4625`) — передаёт `leftChannel.activeConcepts` в `stimulus.activeMemes` (откуда они влияют на модификаторы `DialecticField` в следующем цикле `stepRzxCognition`).
  6. `discoverEmergentClusters` (`world.ts:1420`) — агрегирует `sharedConcepts` кластера (аналитика/метаданные).
- **Чего НЕТ:** Нет отдельного левополушарного процессора логического вывода, нет собственной рабочей памяти, нет отдельной левой ветви оценки действий до синтеза. В тайминге `rzx.ts:1610` `subTiming.leftChannel` получает синтетические `55%` одного общего замера `dtCognition`.

### 3.2. Правое когнитивное полушарие (`rightChannel`)

- **Статус:** **Частично реализовано / Редуцировано (1 поле write-only)** (выделенного правополушарного пространственно-моторного модуля **не обнаружено**). `[Код+Цепочка]`
- **Структура данных** (`src/sim/types.ts:281–285`):
  ```ts
  rightChannel: {
    spatialClarity: number;  // 0..1
    affordanceScore: number; // 0..1
    motorReadiness: number;  // 0..1
  };
  ```
- **Где вычисляется:**
  - В `stepRzxCognition` (`rzx.ts:1370–1374`):
    - `spatialClarity = clamp01(stimulus.visibility * (1 - stimulus.noiseLevel * 0.35))`
    - `affordanceScore = clamp01(0.25 + (localGrain > 10 ? 0.2 : 0) + (localTimber > 6 ? 0.15 : 0) + (localWater > 10 ? 0.15 : 0) + (beaconNearbyLit ? 0.15 : 0))`
    - `motorReadiness = clamp01(stimulus.energy * 0.65 + (1 - stimulus.fatigue) * 0.35)`
  - В `stepRzxPartial` (`rzx.ts:1883–1887`): пересчитываются все 3 поля при компоненте `'availability' | 'perception'`.
- **Где реально используется:**
  - `affordanceScore` и `motorReadiness` читаются **локально внутри того же вызова `stepRzxCognition`** (`rzx.ts:1388–1392`) как надбавки к скорам рабочих действий (`forage`, `fell-timber`, `quarry-stone`, `build`, `haul`).
  - `spatialClarity` — **Write-Only / Мёртвое поле!** Ни поиск пути (`world.ts`), ни зрение (`buildStimulusForSubject`, `syncSubjectiveWorldModel`), ни скоринг действий, ни карты не читают `rzx.rightChannel.spatialClarity`. Единственное внешнее чтение `rightChannel` — `advisor.ts:275` (`affordanceScore` для `materialNeed` правителя).
  - Реальное пространственное восприятие и моторика размазаны по `world.ts` (`dist2`, `spatialCells`, движение к `targetPos`), `predictiveCognition.ts` (`syncSubjectiveWorldModel`), `rzxPredictiveMotivation.ts` (`computePredictiveMovementProfile`, `perceptionMemoryByNpc`).
  - В телеметрии `rzx.ts:1611` `subTiming.rightChannel` получает синтетические `45%` общего времени.

### 3.3. Лимбическая система (`limbic`)

- **Статус:** **Реализовано, Подключено, Активно Используется** (центральный эмоционально-мотивационный хаб, но подвержен массовым прямым мутациям извне). `[Код+Цепочка][Тест]`
- **Структура данных** (`src/sim/types.ts:264–269`):
  - `valence` (`-1..+1`): эмоциональная валентность.
  - `arousal` (`0..1`): уровень возбуждения/активации.
  - `threat` (`0..1`): воспринимаемая угроза.
  - `opportunity` (`0..1`): воспринимаемая возможность/ресурсная выгода.
- **Обновление внутри ядра RZX (`rzx.ts:1030–1070`):**
  - Зависит от `energy`, `hydration`, `fatigue`, `warmth`, `localGrain`, `inCrisis`, `noiseLevel`, `nearestOtherWariness`, `nearestOtherHostility`, `nearestOtherStrengthRatio`, негативных/позитивных воспоминаний (`memThreat`, `memTrust`), профиля `coEvolution.threatGain` (`1.38` в `i4_coevolution_final`) и возрастных коэффициентов `ageCognitive.stimulusSensitivity` (до `1.4×` у детей, `0.45` у нежити) и `ageCognitive.beliefStability` (сглаживание старого значения vs нового: пожилые меняют лимбику инерционнее).
  - Также обновляется в `stepRzxPartial` (`rzx.ts:1848–1879` при компонентах `'threat'`/`'emotion'`), в `applyFeedbackLoop` (`rzx.ts:1704–1709`), и в `applyCardPsychologicalBridge` (`rzxCoEvolution.ts:359–364`).
- **Реестр внешних прямых мутаций `rzx.limbic` (11 модулей в обход `stepRzxCognition`):**
  - `world.ts:1581–1582, 3792` (маяк/события: `+arousal`, `+threat`)
  - `governance.ts:1975, 2364, 2992, 2997–2998, 3054, 3444` (свидетели арестов, стража, социальные/абсурдные/вызывающие карты, оспаривание лидерства)
  - `relationalCommunication.ts:1411–1430` (услышанные предупреждения, похвала, обвинения)
  - `socialEpistemicsJustice.ts:602, 1170` (`evaluateClaimThroughSocialBuffer`, `registerFearImprint`)
  - `rzxPredictiveMotivation.ts:464–478, 587–596` (`evaluatePredictiveMotivation`, `perceiveSocialPredictiveSignals`)
  - `speciesHostility.ts:1337` (межвидовые нападения)
  - `settlementEconomy.ts:1178` (срочность хозяйственных задач)
  - `politicsAndArmies.ts:1096` (военная/политическая угроза)
  - `physicalCargoAndOwnership.ts:1091` (угроза при переноске груза)
  - `worldEcology.ts:827` (экологические угрозы)
  - `worldAutonomyRework.ts:1417` (тревожные гонцы)
- **Влияние на поведение:** Управляет драйвами токенов (`rzx.ts:1075–1105`), режимом `selectRzxMode`, скорингом `SharedIntent` (`withdraw`, `patrol`, `converse`, `trade-fair`), делиберацией рейдов (`rzx.ts:1740–1795`), экстренным прерыванием карт (`frequencyLab.ts:814`), скорингом карт (`governance.ts:2593`), скоростью бегства (`rzxPredictiveMotivation.ts:870, 928`), классификацией отклонений от указов (`governance.ts:1274, 1308, 1343`) и срочностью в планировщике (`frequencyLab.ts:729`).

### 3.4. Префронтальная кора (`prefrontal`, PFC)

- **Статус:** **Реализовано, Подключено, Используется** (при отключении `ablation.rzxPfcEnabled = false` поведение измеримо меняется). `[Код+Цепочка][Тест]`
- **Структура данных** (`src/sim/types.ts:270–275`):
  - `focus` (`0..1`): когнитивная концентрация.
  - `inhibition` (`0..1`): тормозной контроль импульсов.
  - `horizon` (`0..1`): горизонт планирования (долгосрочность).
  - `conflictLoad` (`0..1`): нагрузка внутреннего конфликта/противоречий.
- **Где вычисляется:**
  - `stepRzxCognition` (`rzx.ts:1355–1369`): вычисляется **ПОСЛЕ** `computeResonanceField` — зависит от `fatigue`, `energy`, `dialecticField.conflictEnergy`, `dialecticField.coherence`, режима `entangled-silence` (поднимает `inhibition`), `noiseLevel`, `limbic.threat`, и `ageCognitive`.
  - Внешние сдвиги: `applyFeedbackLoop` (`rzx.ts:1707–1709`), `applyCardPsychologicalBridge` (`rzxCoEvolution.ts:366–371`), `rzxPredictiveMotivation.ts:465, 477, 591, 594`, `settlementEconomy.ts:1179`, `worldAutonomyRework.ts:1250, 1400`.
- **Где реально управляет решениями:**
  1. **Торможение импульсов в `stepRzxCognition` (`rzx.ts:1468–1493`):**
     - Если `bestAction === 'converse'` при высоком `threat` / низком доверии / высоком `inhibition` или негативном `mirrorThreatDelta` → перехват на `'withdraw'` или `'observe'` (`pfcInhibited = true`).
     - Если выбрана тяжёлая работа (`build`, `quarry-stone`, `fell-timber`, `haul`) при высокой усталости/истощении и достаточном `inhibition`/`horizon` → перехват на `'rest'`.
     - Если `dialecticField.conflictEnergy` и `conflictLoad` высоки при рискованном действии → перехват на `'observe'`.
     - По верифицированным тестам (`rzxCoEvolution.ts:895, 993`): в `baseline_i0` перехватов PFC было `0`, а в активном `i4_coevolution_final` — `316` на 5 сидах (`~0.94%` циклов) и `162` на held-out сидах.
  2. **Горизонт планирования `prefrontal.horizon`:** реально используется в `rzx.ts:1394, 1396, 1402, 1488` (повышает приоритет `build`, `craft-tools`, `repair-road`, `tend-beacon`), в `evaluateRzxRaidOrConflictDeliberation` (`rzx.ts:1762, 1771` — снижает импульсивные рейды при невыгодном соотношении сил), в `governance.ts:2645–2647` (`+horizon * 0.12` для карт `settlement-economy`), в `predictiveCognition.ts:514, 990` и `rzxPredictiveMotivation.ts:445`.
  3. **Оценка карт (`governance.ts:2641–2644`):** `pfcRiskPenalty = Math.max(0, card.risk - 0.25) * inhibition * 0.35`.
  4. **Понимание речи и указов:** `focus` участвует в `comprehendMessage` (`relationalCommunication.ts:1053`), `interpretDecreeForSubject` (`governance.ts:1340`), `classifyDeviation` (`governance.ts:1288, 1291`), `evaluateClaimThroughSocialBuffer` (`socialEpistemicsJustice.ts:533`).
  5. **Адаптивная частота планировщика (`frequencyLab.ts:730, 762`):** высокий `conflictLoad > 0.54` переводит NPC в состояние `'conflict'` и сокращает интервал полного RZX на `×0.65`.

---

# Часть II. Память, восприятие, субъективный мир и зеркальная система

## 4. Полная архитектура памяти персонажа

### 4.1. Фактическое устройство: плоский массив + 9 фрагментированных хранилищ
В коде **НЕТ** физически разделённых «Левой памяти», «Правой памяти» и «Интегрированной памяти» для NPC. Вместо этого существует **единый плоский массив** `Subject.memories: MemoryTrace[]` (`src/sim/types.ts:227–240`), где тип памяти задаётся строковым тегом `channel: 'episodic' | 'semantic' | 'spatial' | 'procedural' | 'social' | 'rumor'`, **плюс 9 параллельных несинхронизированных хранилищ** в смежных подсистемах:

| # | Хранилище | Где хранится | Тип содержимого | Кто пишет | Кто читает в принятии решений | Лимит / затухание |
|---|---|---|---|---|---|---|
| 1 | `Subject.memories` | `Subject` (`types.ts:227`) | Эпизоды, слухи, аресты, мандаты, события мира | `world.ts`, `governance.ts`, `relationalCommunication.ts`, `worldEntities.ts`, `physicalCargoAndOwnership.ts`, `worldAutonomyRework.ts` | `rzx.ts` (limbic + DialecticField модификаторы + noise token + raid deliberation), `predictiveCognition.ts:549, 829` | **Несогласованные лимиты:** `world.ts:1348` = 28 (по `salience*0.6 + recency*0.4`), `relationalCommunication.ts:744` = 64 (FIFO), `governance.ts:2011,3043,3242` = 24 (FIFO), `physicalCargoAndOwnership.ts` & `worldAutonomyRework.ts` = **без лимита и без проверки `memoryEnabled`!** |
| 2 | `Subject.rzx.cardOutcomeMemory` | `Subject.rzx` (`types.ts:296`) | Статистика исходов карт (`attempts`, `successes`, `failures`, `lastOutcome`, `lastTick`) | `governance.ts:3276` | `governance.ts:2650–2655` (`outcomeShift` до ±0.14) | Не ограничено по числу ключей; нет затухания по времени |
| 3 | `Subject.rzx.lastFeedback` | `Subject.rzx` (`types.ts:290`) | Последние `FeedbackRecord` (до 8 записей) | `applyFeedbackLoop` (`rzx.ts:1722`) | Только инспектор/телеметрия и `advisor.ts:223` (для правителя). **Сам `stepRzxCognition` его НЕ читает** (эффект идёт через мутацию `token.bias`, `limbic`, `prefrontal`) | Хвост из 8 записей |
| 4 | `Subject.decreeKnowledge` | `Subject` (`types.ts`) | Знание об указах, отменах, искажениях, статусе | `governance.ts` (`interpretDecreeForSubject`, `recordDirectKnowledge`) | `governance.ts` (проверка обязательств, стража `2356`) | Без автозатухания |
| 5 | `Subject.knowledge` (`ActorKnowledgeStore`) | `Subject` (`types.ts:2518`) | Локальные знания о трупах, полях боя, ресурсах | `factionEcology.ts`, `worldEntities.ts` | `factionEcology.ts:429, 545`, `governance.ts` (через `computeDynamicCardResonanceMultiplier`) | Собственный кэш записей |
| 6 | `Subject.culture.memes` | `Subject.culture` (`multifaction.ts`) | Видовые культурные мемы (`noticed..internalized`), `acquiredCulturalCards` | `multifaction.ts:1024–1195`, `relationalCommunication.ts:1663`, `speciesHostility.ts:1243` | `multifaction.ts` (гибридизация); **НЕ читается в `buildStimulusForSubject` и `stepRzxCognition`!** | Затухание чужих мемов после 160 тиков (`multifaction.ts:1152`) |
| 7 | `SubjectiveWorldModel` (`facts`, `knownHubStores`, `causalBeliefs`) | `state.__predictiveCognition.models[npcId]` (`predictiveCognition.ts:101`) | Наблюдаемые факты (`directly_observed`, `remembered`, `stale`, `refuted`), запасы хаба, 5 каузальных убеждений | `syncSubjectiveWorldModel`, `resolvePredictionAgainstObservation` | `runCounterfactualBranch`, `evaluateCardCandidatesPredictively`, `evaluateLeaderPoliticalOptions` | Кап 48 фактов (вытеснение по `lastUpdatedTick`), старение `staleness = age / 180`, переход в `'stale'` при `> 0.72` |
| 8 | `ActorCommState.beliefs` & `.memes` & `.sourceReputation` | `state.relationalComm.actors[npcId]` (`relationalCommunication.ts`) | Пропозициональные убеждения (`factKey/value`), речевые мемы `CORE_MEMES`, репутация источников | `observeActor`, `emitSemanticMessage`, `exposeLie`, `applyMemeExposure` | `emitSemanticMessage` (проверка противоречий и лжи), `retellBelief`, `buildStimulusForSubject` (`world.ts:4616` читает `rcActor.memes`) | Затухание раз в 48 тиков (`relationalCommunication.ts:1992–2004`): `confidence -= 0.015` (слух) / `0.005` (факт), удаление при `< 0.08`; мемы слабеют после 900 тиков |
| 9 | `SocialEpistemicsState` (`beliefs`, `fearByNpc`, `reputations`) | `state.__socialEpistemics` (`socialEpistemicsJustice.ts`) | Убеждения по `SocialClaim`, отпечатки страха `FearImprint` (до 18), векторы репутации | `evaluateClaimThroughSocialBuffer`, `registerFearImprint`, `stepFearPropagation` | `socialEpistemicsJustice.ts` (суды, социальные карты, пуш в `rzx.limbic.threat:602, 1170`) | Кап 36 `beliefs`, 18 `imprints`; экспоненциальный распад страха (`×0.96 / ×0.94 / ×0.90` раз в 18 тиков) + переход в `historicalFear` |
| 10 | `perceptionMemoryByNpc` | `state.__rzxPredictiveIntegration` (`rzxPredictiveMotivation.ts:265`) | Пространственная память позиций сущностей (`direct_perception → memory`) | `world.ts:4584`, `rzxPredictiveMotivation.ts:600, 671` | `stepPerceptionDecay` (`world.ts:5787`); **ограниченное чтение** (главным образом диагностика/тесты; навигация `world.ts` по-прежнему чаще берёт прямые `pos`) | Распад `confidence *= 0.992` на каждом RZX-обновлении |

### 4.2. Как `Subject.memories` реально влияет на когнитивный цикл
Внутри `stepRzxCognition` (`src/sim/rzx.ts`) `stimulus.memories` (`Subject.memories`) используется в **четырёх** конкретных точках:
1. **Эмоциональный фон лимбики (`rzx.ts:1032–1039`):** подсчёт недавних негативных (`emotionalCharge < -0.15`) и позитивных (`> 0.15`) следов сдвигает `limbic.threat` и `limbic.valence` (если `memoryEnabled = true`).
2. **Энтропия/шум (`rzx.ts:1094`):** число мутировавших воспоминаний (`m.mutated`) усиливает драйв токена `εντροπικη-πληροφορικοτητα-καθρεπτισμου` (`+min(0.26, count * 0.09)`).
3. **Ввод модификаторов в `DialecticField` (`rzx.ts:1165–1197`):** до 3 наиболее значимых (`salience`) записей порождают `DialecticModifier` (`kind: 'context' | 'amplify' | 'suppress'`), сдвигая резонанс токенов и фиксируясь в `lastDecisionTrace.retrievedMemoryIds`.
4. **Делиберация рейдов (`rzx.ts:1742–1745`):** негативный опыт прошлых провалов/атак в `memories` снижает склонность к рейду.

### 4.3. Затухание, искажение слухов и ложные воспоминания
- **В самом `Subject.memories` нет периодического затухания `confidence`/`salience` по тикам!** Поле `confidence` в `types.ts:235` имеет комментарий `// 0..1 decays over time and hops`, однако в реальном коде оно **уменьшается только при передаче по хопам**, а не с течением тиков; старые следы исчезают лишь при вытеснении лимитом (`MAX_MEMORIES = 28` в `world.ts:1348`, или жёстким `shift()` до 24 в `governance.ts`). `[Код+Цепочка]`
- **Искажение слухов работает в двух параллельных местах:**
  1. Устаревший/базовый канал в `world.ts:5880–5896`: при разговоре `mutateRumorText` сдвигает текст и пишет в `Subject.memories` с `channel: 'rumor'`, `mutated: true`, `hopCount + 1`.
  2. Полноценный канал в `relationalCommunication.ts:1723–1780` (`retellBelief`): вероятностный дрейф на `hopCount >= 1` (`roll > 0.56` → смягчение чисел/локаций или преувеличение `speechAct = 'exaggerate'`), накопление `distortionLevel`, ведение `RumorChain`, а также умышленная ложь (`isLie: true`, `LieRecord`) и её разоблачение (`exposeLie`, `relationalCommunication.ts:1679–1719`) только при прямом противоречащем наблюдении очевидца.
  3. Третий параллельный канал слухов в `socialEpistemicsJustice.ts:634–669` (`retellSocialClaim`): `sourceConfidence *= 0.92`, `distortionLevel += 0.08`, максимум 6 хопов, без изобретения независимых свидетелей (`independentWitnessIds` не растёт от пересказа).

---

## 5. Восприятие, `SubjectiveWorldModel`, предиктивное познание и предиктивная мотивация

### 5.1. Восприятие (`buildStimulusForSubject`, `src/sim/world.ts:4557–4699`)
- **Статус:** **Реализовано, Подключено, Используется.** `[Код+Цепочка]`
- Вычисляет `visRange` (`getVisibilityRange(state)` — зависит от времени суток `hourOfDay` и `ablation.mistDensity`, или `200` при выключенной локальности).
- При `piCfg.perceptionStrictLocality === true` (включено по умолчанию в `full_integrated`) фильтрует всех NPC далее `visRange`, записывая ближайшего видимого в `perceptionMemoryByNpc` (`world.ts:4584`).
- **Важный нюанс утечки локальности:** параметры `localGrain`, `localTimber`, `localStone`, `localWater`, `localTools`, `workshopLevel`, `wornRoadNearby`, `beaconFuelLow` в `buildStimulusForSubject` (`world.ts:4596–4609`) читаются напрямую из `nearestHub` (без проверки, заходил ли NPC на склад), а `atWar` (`world.ts:4638`) читается из `myFac.diplomacy[otherFacId]`.

### 5.2. `SubjectiveWorldModel` и контрфактический прогноз (`src/sim/predictiveCognition.ts`)
- **Статус:** **Частично подключено (Критический разрыв в контуре `SharedIntent`, но рабочая интеграция в Картах и Политике!).** `[Код+Цепочка][Тест]`
- **Что реально работает:**
  1. `syncSubjectiveWorldModel` (`predictiveCognition.ts:735–912`): собирает локально видимых агентов, стражников (`guard:<id>`), трупы, запасы домашнего хаба (только если NPC внутри `homeHub.radius + 36`), 4 последних `Subject.memories`, и строит **конкурирующие ненормированные гипотезы поведения** (`attack`, `pass_by`, `cooperate`, `unknown`) на основе `npc.rzx.mirror[otherId]` и `CausalBeliefState` — **никогда не читая чужой `target.rzx`!**
  2. `runCounterfactualBranch` (`predictiveCognition.ts:932–1046`): чистая, детерминированная (свой `isoRand`) симуляция ветки действия на горизонтах `L0_immediate (4)`, `L1_short (8)`, `L2_multi (14)`, `L3_strategic (28)` без побочных эффектов на `WorldState`.
  3. **`evaluateCardCandidatesPredictively` (`predictiveCognition.ts:1130–1209`, вызывается в `governance.ts:2836`):** реально пересчитывает веса топ-5 карт действий (`weight += b.netUtilityForRzx * 0.22`) и создаёт `PredictionRecord`.
  4. **`evaluateLeaderPoliticalOptions` (`predictiveCognition.ts:495–533`, вызывается в `politicsAndArmies.ts:2449`):** реально оценивает политические сценарии лидера (`secede`, `negotiate`, `intervene`, и т.д.) на основе `SubjectiveWorldModel` и `prefrontal.horizon/inhibition`.
  5. **`resolvePredictionAgainstObservation` (`predictiveCognition.ts:1215–1322`, вызывается в `stepPredictiveCognition:1340–1370`):** классифицирует 6 типов ошибок (`knowledge_error`, `causal_model_error`, `agent_prediction_error`, `unexpected_external_event`, `insufficient_observation`, `confidence_calibration_error`), **строго отличает ненаблюдение (`unobserved`) от подтверждения/опровержения**, корректирует `causalBeliefs` и вызывает `applyFeedbackLoop` (`predictiveCognition.ts:1301`).
- **ДВА КРИТИЧЕСКИХ РАЗРЫВА В `stepPredictiveCognition` (`predictiveCognition.ts:1328–1397`):**
  1. **Отброшенный выход `predictionAdjustments`:** в `rzx.ts:118` и `rzx.ts:1445–1449` реализован приём `stimulus.predictionAdjustments` для сдвига оценок `SharedIntent['actionKind']`. Однако `buildStimulusForSubject` (`world.ts:4557–4699`) **НИКОГДА не заполняет `predictionAdjustments`**. А в `stepPredictiveCognition` (`predictiveCognition.ts:1382–1393`) вызывается `buildPredictiveAdjustmentsForRzx(...)`, после чего **`res.adjustments` никуда не сохраняется и не применяется**, а при обнаружении более выгодной ветки (`> 0.35`) лишь инкрементируется счётчик `ps.telemetry.reconsideredActions` и пишется текстовая заметка `res.record.behaviorChangedNoteRu`!
  2. **Сломанная проверка враждебности (`predictiveCognition.ts:1355`):**
     ```ts
     const hostileNow = (target.rzx?.sharedIntent?.actionKind as string | undefined) === 'attack';
     ```
     В типе `SharedIntent['actionKind']` (`types.ts:189–209`) **НЕТ значения `'attack'`** (все 20 значений мирные/патруль/отступление, бои идут через `stepCombatAndRaids`/`worldAutonomyRework`). Следовательно, `hostileNow` в `stepPredictiveCognition` **всегда `false`**!
  3. **Изолированная функция:** `estimatePerceivedGuardEnforcementRisk` (`predictiveCognition.ts:540–568`) экспортирована, но не имеет ни одного вызова в продакшен-коде.

### 5.3. Предиктивная мотивация и непрерывность задач (`src/sim/rzxPredictiveMotivation.ts`)
- **Статус:** **Реализовано, Подключено, Используется (с двумя изолированными функциями и пост-перезаписью `SharedIntent`).** `[Код+Цепочка][Тест]`
- **Реально работает в `world.ts:5787–5829`:**
  - `stepPerceptionDecay` (`world.ts:5787`) и `perceiveSocialPredictiveSignals` (`world.ts:5788`) исполняются перед `stepRzxCognition`.
  - `evaluatePredictiveMotivation` (`world.ts:5802`) запускается **сразу ПОСЛЕ `stepRzxCognition`**: вычисляет две независимые оси `desirability (-1..+1)` и `confidence (0..1)` → 4 направления (`support_stimulate`, `initiate_provoke`, `withdraw_avoid`, `warn_dissuade`), мягко сдвигает `rzx.limbic` и `rzx.prefrontal` (`462–482`), а в `world.ts:5811–5814` при `withdraw_avoid` + `(threat > 0.58 || integrity < 0.45)` **принудительно перезаписывает `s.rzx.sharedIntent.actionKind = 'withdraw'` поверх уже принятого решения `stepRzxCognition` и PFC!**
  - `emitSocialPredictiveSignal` (`world.ts:5817`) публикует речевой/жестовый сигнал (без копирования чужого RZX; слушатели интерпретируют его индивидуально в `perceiveSocialPredictiveSignals`, `548–610`).
  - `transitionNpcTask` (`world.ts:5821`) и `completeActiveTaskAndMaybeResume` (`world.ts:5509, 5659`) реализуют **стек прерванных задач** (до 4 `suspendedTasks`, автосброс по возрасту `> 180` тиков или `threat > 0.72`, восстановление `npc.rzx.sharedIntent.actionKind` и `npc.targetPos`).
  - `computePredictiveMovementProfile` (`rzxPredictiveMotivation.ts:859–933`, вызывается в `world.ts`) реально рассчитывает скорость и энергозатраты с учётом веса рюкзака, телеги, срочности и угрозы.
  - `evaluateOccupancyQueueDecision` (`rzxPredictiveMotivation.ts:1027`, вызывается в `programmableSkills.ts:925`) оценивает ожидание в очереди на станцию/проект.
- **Изолированные функции (0 вызовов в продакшен-коде):**
  - `evaluateNeedAcquisitionStrategy` (`rzxPredictiveMotivation.ts:939–1021`: выбор `free → buy → craft → steal → force`) — проверена только тестом `rzxPredictiveMotivation.test.ts:205`.
  - `reportEntityLocationViaSpeech` (`rzxPredictiveMotivation.ts:660–681`) — проверена только тестом `rzxPredictiveMotivation.test.ts:88`.

---

## 6. Зеркальная система (`Mirror System`)

- **Статус:** **Реализовано, Подключено, Используется** (в отличие от устаревших данных `forensicAudit.ts`, в текущем коде Mirror реально влияет на решения). `[Код+Цепочка][Тест]`
- **Структура данных** (`src/sim/types.ts:175–182`): `Subject.rzx.mirror: Record<string, MirrorEstimate>`, где для каждого наблюдаемого `subjectId` хранятся `perceivedValence (-1..1)`, `perceivedTrustworthiness (0..1)`, `perceivedIntent (string)`, `uncertainty (0..1)`, `lastUpdatedTick`.
- **Как формируется оценка (без телепатии чужого мозга):**
  - В `stepRzxCognition` (`rzx.ts:1249–1294`) и `stepRzxPartial` (`rzx.ts:1890–1911`), при `ablation.rzxMirrorEnabled !== false` и наличии `stimulus.nearestOtherId`:
    - Опирается строго на внешние сигналы: `nearestOtherTrust`, `nearestOtherWariness`, `nearestOtherHostility`, `nearestOtherSpeaking`, `nearestOtherDist`, `visibility`, и активацию токена `ελασματικη-συνυφανση-καθρεπτισμου`.
    - Вычисляет `perceivedIntent` (напр., `'враждебное намерение'`, `'осторожное сближение'`, `'мирный разговор'`, `'нейтральное присутствие'`) и `uncertainty` (растёт с расстоянием и падением видимости).
    - Хранит до 12 записей (`rzx.ts:1291–1294`).
- **Реальные потребители (5 точек влияния на поведение):**
  1. **`DialecticField` (`rzx.ts:1278–1288`):** добавляет модификатор (`amplify` или `suppress`) на токен `ελασματικη-συνυφανση-καθρεπτισμου` / `ενσυναισθητικη-ασαφεια-ενεργοποιησης` в зависимости от `mirrorThreatDelta` и `mirrorUncertainty`.
  2. **Скоринг `SharedIntent` (`rzx.ts:1399–1414`):** `mirrorTrustRead`, `mirrorThreatDelta` и `mirrorUncertainty` напрямую сдвигают веса `converse`, `trade-fair`, `observe`, `patrol`, `withdraw`.
  3. **PFC-перехват (`rzx.ts:1480`):** высокий `mirrorThreatDelta` при намерении `converse` заставляет PFC подавить контакт (`→ withdraw/observe`).
  4. **Делиберация рейдов (`rzx.ts:1747`):** читает среднюю настороженность/доверие по записям `mirror`.
  5. **Карты действий (`governance.ts:2630–2638`) и `SubjectiveWorldModel` (`predictiveCognition.ts:855–908`) и приглашения к кооперации (`relationalCommunication.ts:1955`):** `avgMirrorTrust` модулирует кооперативные и военные карты, формирует вероятности гипотез `attack/cooperate/unknown` и фильтрует партнёров для `card_proposal`.
- **Ограничения:** Mirror обновляется в основном только для **одного** ближайшего видимого NPC за когнитивный цикл (`nearestOtherId`), а не для группы; отсутствует рекурсивная модель 2-го порядка («что он думает о том, что думаю я»).

---

# Часть III. Ядро RZX: токены, метасинтаксис, DialecticField, операторы и режимы

## 7. Полная реконструкция ядра RZX

### 7.1. `ResonantToken` и 8-мерное пространство активации
- **Статус:** **Реализовано, Подключено, Используется.** `[Код+Цепочка][Тест]`
- **Набор токенов (`RESONANT_TOKEN_IDS`, `src/sim/types.ts:7–29`):** ровно **8** фиксированных греческих резонансных токенов (не расширяемый динамически словарь):

| # | `ResonantTokenId` | Глосса (`RESONANT_TOKEN_GLOSS`) | Базовая полярность (`rzx.ts:52–61`) | Основные драйверы в `stepRzxCognition` (`rzx.ts:1075–1105`) |
|---|---|---|---|---|
| 1 | `αορατη-πυκνωση-επικοινωνιας` | невидимая плотность коммуникации | `+0.45` | `nearbySubjectCount`, `nearestOtherSpeaking`, `pendingMandateText` |
| 2 | `προλεκτικη-κοινοτητα-υφης` | доязыковая тканевая общность | `+0.65` | `nearestOtherTrust`, `fairOpenNearby`, `beaconNearbyLit`, `energy` |
| 3 | `ελασματικη-συνυφανση-καθρεπτισμου` | пластинчатое переплетение отражения | `+0.30` | `nearestOtherId`, `nearestOtherDist`, `nearestOtherWariness`, `nearestOtherSpeaking` |
| 4 | `ενσυναισθητικη-ασαφεια-ενεργοποιησης` | эмпатическая неясность активации | `-0.55` | `limbic.threat`, `nearestOtherHostility`, `nearestOtherWariness`, `inCrisis` |
| 5 | `εντροπικη-πληροφορικοτητα-καθρεπτισμου` | энтропийная информативность отражения | `-0.35` | `noiseLevel`, число `memories.filter(m => m.mutated)`, `1 - visibility` |
| 6 | `ανασταλτικη-συνενοηση` | тормозящая коммуникация | `-0.45` | `fatigue`, `limbic.threat`, низкая `energy`, `nearestOtherWariness` |
| 7 | `πολυεστιακη-ημιφωτιση` | многофокусная полутень | `+0.15` | `visibility`, `homeDist`, `isEnvoy`, `migrating`, `wornRoadNearby` |
| 8 | `μεταδιαλεκτικος-συναισθητικος-συντονισμος` | метадиалектический эмпатический резонанс | `+0.75` | `limbic.valence`, `limbic.opportunity`, позитивные воспоминания, `localGrain` |

- **Контракт `ResonantTokenState` (`types.ts:81–95`):** `activation (0..1)`, `bias (-0.5..0.5, накапливается через FeedbackLoop, мемы и CardBridge)`, `contextTags`, `form`, `meaning`, `polarity (-1..1)`, `active`, `resonanceLevel (0..1)`, `source`, `lastActivatedTick`, `decayRate (0.08)`.
- **Гомеостаз (`rzxCoEvolution.ts`, профиль `i4_coevolution_final`):** В исходном `baseline_i0` позитивный кластер (`προλεκτικη-κοινοτητα-υφης`) доминировал в ~60–68% наблюдений; в активном профиле `i4_coevolution_final` (`homeostaticDialecticField: true`, `positiveRunawayDamping: 0.56`, `conflictEnergyGain: 1.85`, `threatGain: 1.38`) введено демпфирование насыщения позитивных токенов (`rzx.ts:360–425`).

### 7.2. `MetaSyntax`
- **Статус:** **Заглушка / Постфактум-визуализация для UI (0 влияния на симуляцию).** `[Код+Цепочка]`
- **Реализация:** `buildMetaSyntaxGraph` (`src/sim/rzx.ts:716–768`) строит граф из узлов слоёв `'perception' | 'token' | 'memory' | 'drive' | 'intent'`.
- **Точка вызова:** `rzx.ts:1585` — вызывается **ПОСЛЕ** того, как `DialecticField`, `PFC`, `bestAction`, `sharedIntent` и `utterance` уже полностью вычислены.
- **Потребители:** По результатам поиска по всей кодовой базе (`src/`) **ни один модуль симуляции не читает `rzx.metaSyntax`**. Единственный читатель — UI-компонент `src/components/SimulationInspector.tsx:411`.

### 7.3. `DialecticField`
- **Статус:** **Реализовано, Подключено, Используется** (при отключении `ablation.rzxDialecticsEnabled = false` поле обходится). `[Код+Цепочка][Тест]`
- **Реализация (`src/sim/rzx.ts:171–484`):** полноценная графово-резонансная структура `DialecticFieldState` (`types.ts:128–142`) с **6 явными операциями**:
  1. `createInitialDialecticField` (`rzx.ts:171`) — инициализация 8 узлов с базовой матрицей попарных взаимодействий (`amplify`, `inhibit`, `compete`, `resonate`).
  2. `introduceToken` (`rzx.ts:218`) — ввод/обновление узла с источником, полярностью и активацией (в `stepRzxCognition:1151` сюда подаются результаты `applyRzxOperator`).
  3. `addModifier` (`rzx.ts:253`) — добавление временных контекстных модификаторов (`expiresTick`) от памяти (`rzx.ts:1165–1197`), мемов (`rzx.ts:1200–1225`), Mirror (`rzx.ts:1278–1288`), и карточных мостов (`rzxCoEvolution.ts:336`).
  4. `amplify` (`rzx.ts:276`) — усиление выбранных узлов (вызывается для доминирующих/режимных узлов, `rzx.ts:1310`).
  5. `collapse` (`rzx.ts:292`) — вытеснение слабых узлов из окна внимания (`attentionDisplaced = true`, `suppressed = true`, сохранение `echoCharge`).
  6. `echo` (`rzx.ts:316`) — создание затухающего временного эхо-модификатора на последующие циклы.
  7. `computeResonanceField` (`rzx.ts:340–484`) — проход взаимодействия узлов с учётом модификаторов, `RzxMode`, гомеостаза `coEvolution`, расчёт `coherence`, `conflictEnergy`, `tensionPairs`, `dominantTokenId`, `secondaryTokenId`, `dominantSynthesis` и запуск `collapse` по лимиту активных узлов (`maxActive`).
- **Потребители:**
  - `stepRzxCognition`: формирует `nextTokens` (эффективный `resonanceLevel`), сдвигает `prefrontal.conflictLoad`, `prefrontal.focus`, `leftChannel.semanticCoherence`, инициирует PFC-перехват при высоком `conflictEnergy`, и влияет на скоринг действий (`rzx.ts:1320–1493`).
  - `evaluateUnifiedNpcCardScore` (`governance.ts:2621–2626`): `conflictEnergy > 0.45` штрафует разрушительные карты (`-0.06`), `coherence > 0.55` усиливает `social/initiatives/craft` (`+0.06`).
  - `applyCardPsychologicalBridge` (`rzxCoEvolution.ts:308–377`): добавляет модификаторы и сдвигает `conflictEnergy`.

### 7.4. Все 10 операторов `RZX_OPERATORS`
- **Статус:** **Все 10 Реализованы, Подключены и Используются** (влияют на вектор `transformed`, которым засеивается `DialecticField`, и на `opScore` в скоринге карт `governance.ts:2611–2618`). `[Код+Цепочка][Тест]`
- **Механизм выбора в `stepRzxCognition` (`rzx.ts:1110–1138`):** На каждом полном цикле выбирается **пара операторов** `[op1, op2]` (если `ablation.rzxOperatorsEnabled !== false`):
  - `op1` выбирается из `{DEPTH, FRACTALIZE, RESONATE, RHYTHM}`;
  - `op2` выбирается из `{VOID, NOISE, FLOW, MUTATE, GLITCH, SEED}`.
  - При `rzxOperatorsEnabled = false` вектор остаётся без преобразований.

| # | Оператор | Математическое действие на 8D-вектор (`applyRzxOperator`, `rzx.ts:583–675`) | Условие выбора в `stepRzxCognition` (`rzx.ts:1110–1138`) | Использование вне `rzx.ts` |
|---|---|---|---|---|
| 1 | `FRACTALIZE` | Самоподобное расщепление: `clamp01(v * 0.72 + vec[(i*2+1)%n] * 0.34 + 0.05 * sin(seed+i))` | `op1`: когда `nearestOtherWariness > 0.42` или `noiseLevel > 0.4` | `card.rzxProfile.operatorAffinity['FRACTALIZE']` (`governance.ts:2615`) |
| 2 | `NOISE` | Детерминированная стохастическая пертурбация: `v + (detRand(...) - 0.5) * 0.24` | `op2`: при высоком `noiseLevel > 0.4` или плохой видимости `< 0.5` | `operatorAffinity['NOISE']` |
| 3 | `RHYTHM` | Периодическая синусоидальная модуляция по тику: `v * (0.88 + 0.2 * sin(tick*0.25 + i*0.9))` | `op1`: фоновый/рутинный режим по умолчанию | `operatorAffinity['RHYTHM']` |
| 4 | `RESONATE` | Соседская синхронизация: `0.62*v + 0.19*left + 0.19*right` (сглаживание к когерентности) | `op1`: когда `limbic.valence > 0.2` и `nearbySubjectCount > 0` | `operatorAffinity['RESONATE']` |
| 5 | `GLITCH` | Точечная инверсия/скачок одного псевдослучайного индекса `idx`: `1 - v` с блендом | `op2`: при наличии мутировавших воспоминаний или резком `threat > 0.65` | `operatorAffinity['GLITCH']` |
| 6 | `DEPTH` | Нелинейное углубление контраста (степенная/сигмоидальная поляризация: сильные растут, слабые падают) | `op1`: при `limbic.threat > 0.5` или `inCrisis` или `pendingMandateText` | `operatorAffinity['DEPTH']` |
| 7 | `VOID` | Затухание слабых компонент ниже порога к нулю (`v < 0.38 ? v*0.55 : v*0.92`) — «обнуление шума» | `op2`: при `fatigue > 0.72` или `energy < 0.28` | `operatorAffinity['VOID']` |
| 8 | `FLOW` | Односторонний переток энергии по кольцу (`0.72*v + 0.28*prev`) | `op2`: при `limbic.opportunity > 0.55` и спокойной обстановке | `operatorAffinity['FLOW']` |
| 9 | `SEED` | Засев латентного/минимального канала (`minIdx` получает `+0.22`) — генерация нового импульса | `op2`: по умолчанию при отсутствии кризиса/шума/усталости | `operatorAffinity['SEED']` |
| 10 | `MUTATE` | Комбинаторная мутация с инверсией полярного соседа (`0.68*v + 0.32*(1 - vec[(i+3)%n])`) | `op2`: при `pendingMandateText` или активных мемах (`activeMemes.length > 0`) | `operatorAffinity['MUTATE']` |

### 7.5. Все 7 режимов `RZX_MODES`
- **Статус:** **Все 7 Реализованы, Подключены и Используются** (выбираются в `selectRzxMode` `rzx.ts:680–711` и `applyCardPsychologicalBridge` `rzxCoEvolution.ts:379–393`; реально меняют динамику `DialecticField`, `PFC`, `SharedIntent`, речи, указов и карт). `[Код+Цепочка][Тест]`

| # | `RzxMode` | Основные условия входа (`selectRzxMode`, `rzx.ts:680–711` + `rzxCoEvolution.ts:379–393`) | Фактические runtime-эффекты в коде |
|---|---|---|---|
| 1 | `perceptive-dialectics` | Базовый/аналитический режим или доминирование `πολυεστιακη-ημιφωτιση` | Стандартное взаимное подавление противоположностей в `DialecticField` (`inhibitScale = 1.0`), `modeObserveBonus` в `rzx.ts:1384`, `modeAffinity` в картах |
| 2 | `quantum-resonance` | Высокие `opportunity` и `arousal` при положительном резонансе | Сниженный распад `echoCharge`, вызов `amplify` + `echo` (`rzx.ts:1310`), усиление когерентности поля, повышенный `channelAlignment` |
| 3 | `nonverbal-reflection` | Доминирование `προλεκτικη-κοινοτητα-υφης` при умеренном `focus` и низкой тревоге | Склонность к невербальным/тихим жестам, снижение речевой болтливости (`produceUtterance`), `modeObserveBonus` |
| 4 | `translogical` | Высокий `conflictLoad > 0.5` / `conflictEnergy > 0.48` (внутреннее противоречие) | **Ослабляет взаимное подавление противоположностей** в `DialecticField` (`inhibitScale` снижен — позволяет удерживать противоречивые токены одновременно!), переводит интерпретацию указов в `deviationClass: 'reinterpret'` (`governance.ts:1279`), усиливает абсурдные карты (`rzxCoEvolution.ts:440`) |
| 5 | `polyphonic-state` | Несколько сильных активных узлов (`activeCount >= 4`) или доминирование `μεταδιαλεκτικος-συναισθητικος-συντονισμος` | `polyBoost` и расширенный `maxActive` в `DialecticField` (`rzx.ts:470`), `modeSocialBonus` в скоринге (`rzx.ts:1383`), многоголосная социализация |
| 6 | `meta-token-overlap` | Доминирование `εντροπικη-...` или `ελασματικη-...` / перекрытие конкурирующих токенов | `overlapBoost` в `DialecticField`, повышенная энтропийная пластичность, бонус абсурдным картам (`rzxCoEvolution.ts:440`) |
| 7 | `entangled-silence` | Доминирование `ανασταλτικη-συνενοηση` при низком `arousal` или высоком торможении | **Увеличивает `prefrontal.inhibition`** (`rzx.ts:1363`), накладывает `modeSilencePenalty` на `converse` (`rzx.ts:1385`), подавляет вербальный вывод в `produceUtterance` (`rzx.ts:831` — возвращает `null` / молчание), снижает `channelAlignment` (`rzx.ts:1495`) |

### 7.6. `collapse`, `echo`, `resonance` vs забывание и удаление памяти
- **Подтверждено кодом и тестом (`rzx.ts:292–338`, `rzxIntegration.test.ts:101–115`):**
  - `collapse(...)` **НЕ удаляет и НЕ изменяет** записи в `Subject.memories` или `ActorCommState.beliefs`. Он действует строго на оперативное окно внимания `DialecticField`: помечает вытесненные узлы флагами `attentionDisplaced = true`, `suppressed = true`, задаёт `blockedUntilTick` и **сохраняет `echoCharge`**, позволяя токену вернуться позже.
  - `echo(...)` создаёт затухающий `DialecticModifier` (`kind: 'echo'`) с `expiresTick`, переносящий след эмоционального/смыслового импульса на следующие когнитивные циклы.
  - `resonanceLevel` отражает текущую интенсивность узла после межтокенной матрицы и модификаторов и определяет, какие токены доминируют в текущем цикле.

---

# Часть IV. Обратная связь и культурно-меметический слой

## 8. `FeedbackLoop` — обучение vs числовая регистрация

- **Статус:** **Реализовано, Подключено, Используется (реальное локальное обучение существует, но ограничено 3 контурами и имеет слепые зоны).** `[Код+Цепочка][Тест]`
- **Реализация (`applyFeedbackLoop`, `src/sim/rzx.ts:1693–1730`):**
  - При `feedbackEnabled = false` возвращает `rzx` без изменений.
  - Вычисляет `divergence = actualOutcome - expectedOutcome`.
  - **Что реально меняется (настоящее обучение / адаптация):**
    1. **Сдвиг `token.bias` (`-0.5..+0.5`)** для наиболее активных токенов (доминирующих в момент события): положительный `divergence` закрепляет их смещение, отрицательный — подавляет, меняя будущие активации в `stepRzxCognition` (`rzx.ts:1075–1105`).
    2. **Лимбическая и PFC-коррекция (`rzx.ts:1704–1709`):** `valence += divergence * 0.25`, при провале (`divergence < -0.15`) растут `threat`, `prefrontal.inhibition` и `conflictLoad`; при успехе (`divergence > 0.1`) растёт `opportunity` и `focus`.
    3. **Эхо в `DialecticField`:** при сильном расхождении создаёт модификатор обратной связи.
    4. **Дополнительно на уровне карт (`governance.ts:3268–3282`):** `actor.rzx.cardOutcomeMemory[card.id]` копит `attempts / successes / failures`, что напрямую сдвигает `significance` этой карты на `±0.14` (`governance.ts:2653–2655`).
    5. **Дополнительно в предиктивном модуле (`predictiveCognition.ts:1283–1309`):** опровергнутый прогноз корректирует `model.causalBeliefs` (`armedNeighborThreatBelief`, `confidenceBias`, `cooperationPayoffBelief`) и вызывает `applyFeedbackLoop`.
- **Все точки вызова `applyFeedbackLoop` в продакшен-коде:**
  1. `world.ts:3043` — исход рейда/столкновения.
  2. `world.ts:4504` — реакция на доставленный мандат.
  3. `world.ts:5500, 5650` — завершение физического действия `SharedIntent` по прибытии.
  4. `governance.ts:3284` — после исполнения каждой карты действий NPC.
  5. `predictiveCognition.ts:1301` — при опровержении прогноза (`PredictionRecord`).
  6. `advisor.ts` — для `playerRzx` правителя.
- **Где обучение НЕ происходит (числовая регистрация / слепые зоны):**
  - `rzx.lastFeedback` (массив до 8 `FeedbackRecord`) сам по себе **не читается** алгоритмом принятия решений NPC (служит журналом для UI/Observatory).
  - В `governance.ts:3279` при исходе карты `outcome === 'backfired'` (например, `'risk-injury'` в `governance.ts:3058`) счётчик `failures` **НЕ инкрементируется** (проверяется только `outcome === 'blocked' || outcome === 'guard-intervened'`), а `actualOutcome` равен нейтральным `0.5`.
  - Все 14 обходных подсистем, напрямую двигающих NPC через `targetPos` (см. Раздел 15), **не вызывают `applyFeedbackLoop`** по завершении своих действий.

## 9. Меметическая система (`Meme System`)

- **Статус:** **Частично реализовано / Разорвана на 3 слабо связанных слоя.** `[Код+Цепочка]`
  1. **Слой A — Речевые мемы `CORE_MEMES` (`src/sim/relationalCommunication.ts:1616–1677`):**
     - **Подключено и Используется** в ядре RZX: передаётся при `emitSemanticMessage(..., { memeRefId })`; при переходе в `'acquired'` (`strength >= 0.48`) **напрямую модифицирует `listener.rzx.tokens[tid].bias`** (`1658`), копируется в `listener.culture.memes[memeId]` (`1663`) и читается в `buildStimulusForSubject` (`world.ts:4616–4621`) для подачи в `DialecticField`.
     - **Обнаруженный баг/разрыв:** переходы `'acquired' → 'practiced'` (`1649`) и `'practiced' → 'mastered'` (`1650`) требуют `m.applications >= 1`, однако **ни одна строка во всей кодовой базе не инкрементирует `m.applications`**! Таким образом, стадии `'practiced'` и `'mastered'` недостижимы в живой симуляции (если только не заданы стартово).
  2. **Слой B — Видовые культурные мемы `SPECIES_CULTURAL_MEMES` (`src/sim/multifaction.ts:975–1208`):**
     - **Подключено (обновляет `Subject.culture.memes` и `hub.cultureProfile`), но Изолировано от ядра RZX!**
     - Распространяется через вассальные клятвы, пары жителей хаба и дороги; поддерживает `resistance`, `openness`, `distortionTendency`, гибридизацию (`composeHybridPractice`) и забывание чужих мемов через 160 тиков.
     - **Разрыв:** `buildStimulusForSubject` (`world.ts:4613–4626`) **не читает `subject.culture.memes`** (читает только `rcActor.memes` и `leftChannel.activeConcepts`)! Более того, массив `Subject.culture.acquiredCulturalCards` (`multifaction.ts:1049, 1133`) **никогда не добавляется в `Subject.actionCardRepertoire`** и не читается движком карт (`eraIntegration.ts:742` читает только `.length` как `knownTechCount`).
  3. **Слой C — Возрастная передача мемов (`src/sim/civilizationReconstruction.ts:339`, `transmitCulturalMemeWithAge`):**
     - **Изолировано:** экспортируется, но имеет **0 вызовов** в продакшен-коде. (При этом сам профиль `ensureNpcAgeProfile(state, s).cognitive` — `stimulusSensitivity`, `beliefStability`, `learningPlasticity` — **подключён** к `stepRzxCognition` в `world.ts:5795`!)

---

# Часть V. Намерения, карты действий и речевая система

## 10. `SharedIntent` и непрерывность задач

- **Статус:** **Реализовано, Подключено, Используется, но не является единым узким горлышком (множественные обходы).** `[Код+Цепочка][Тест]`
- **Структура (`src/sim/types.ts:184–216`):** содержит 20 фиксированных значений `actionKind`:
  `'forage' | 'fell-timber' | 'quarry-stone' | 'draw-water' | 'craft-tools' | 'tend-beacon' | 'repair-road' | 'escort-envoy' | 'pilot-transport' | 'trade-fair' | 'migrate' | 'haul' | 'build' | 'observe' | 'converse' | 'deliver' | 'rest' | 'patrol' | 'seek-shelter' | 'withdraw'`.
  > **Критическая особенность:** в `SharedIntent['actionKind']` **НЕТ** значений `'attack'`, `'raid'`, `'flee'`, `'arrest'`, `'trade'`, `'steal'`. Из-за этого ряд модулей либо работает в обход `SharedIntent`, либо ошибочно сравнивает `actionKind` с несуществующими строками `'attack'`/`'flee'` (см. Раздел 15).
- **Речевой vs физический канал:**
  - Внутри `SharedIntent`: `actionKind` + `targetPos` (физика) и `speechDraft` + `gesture` + `channelAlignment` (коммуникация). При низком `channelAlignment` (`rzx.ts:1495`) речь и действие могут расходиться.
  - В `relationalCommunication.ts:1199–1209`: `ActorCommState.channel` явно разделяет `speechIntent` и `physicalActionIntent` (`speechExecution: phys === 'converse' ? 'blocking' : 'concurrent'`), позволяя NPC говорить на ходу без принудительной остановки физического действия.
- **Прерывание и возобновление (`rzxPredictiveMotivation.ts:702–841`):**
  - При смене `sharedIntent.actionKind` после `stepRzxCognition` (`world.ts:5820`) вызывается `transitionNpcTask`, сохраняя прежнюю значимую задачу (`priority >= 0.35`, не `'observe'`/`'rest'`) в `suspendedTasks` (до 4).
  - При завершении текущей задачи (`world.ts:5509, 5659`) вызывается `completeActiveTaskAndMaybeResume`, который перепроверяет отложенные задачи (отбрасывая старше 180 тиков или опасные при `threat > 0.72`) и восстанавливает лучшую, записывая обратно `npc.rzx.sharedIntent.actionKind` и `npc.targetPos`.
- **Прямые перезаписи `sharedIntent.actionKind` вне `stepRzxCognition`:**
  - `world.ts:1654` (`'escort-envoy'`), `1860` (`'trade-fair'`), `1907` (`'repair-road'`), `5110` (`'pilot-transport'`), `5126` (`'escort-envoy'`), `5168` (`'repair-road'`), `5247` (`'pilot-transport'`), `5258` (`'migrate'`), `5813` (`'withdraw'` — пост-перехват `evaluatePredictiveMotivation`), `6386` (`'migrate'`), и `rzxPredictiveMotivation.ts:837` (возобновление задачи).

## 11. Карты действий NPC (`Action Cards`)

- **Статус:** **Реализовано, Подключено, Используется — параллельный контур исполнения, тесно читающий RZX, но обходящий `SharedIntent`.** `[Код+Цепочка][Тест]`
- **Независимый планировщик (`frequencyLab.ts:798–872`):** `SubjectCardSchedulerState` имеет жёсткий дедлайн `mandatorySelectDueTick`, который **не сбрасывается** тиками RZX, а при `pendingEvents.priority <= 2` или `limbic.threat >= interruptThreshold` переходит в `'urgent_reaction'` и прерывает текущую карту.
- **Формула оценки (`evaluateUnifiedNpcCardScore`, `governance.ts:2550–2700`):**
  $$\text{finalWeight} = \text{necessity} \cdot w_N + \text{significance} \cdot w_S + \text{variety} \cdot w_V$$
  (в активном профиле `i4_coevolution_final`: $w_N = 0.40$, $w_S = 0.42$, $w_V = 0.18$; без категорийных множителей).
  - **`necessity`:** голод/отдых, дефицит материалов, ситуация (`calm | threat | battlefield | mixed_tension`), `limbic.threat > 0.6`, `computeBridgeCardNecessityDelta` (`rzxCoEvolution.ts:425`), `dynMult`, `hostMult`.
  - **`significance` (полный охват RZX!):** `tokScore * 0.34` (`computePeakAwareTokenScore` в `i4`), `modeScore * 0.20`, `opScore * 0.18` (по `activeOperators`), `roleFit * 0.16`, `memeHit (+0.08 по leftChannel.activeConcepts)`, `dialecticShift (±0.06)`, `mirrorShift (по avgMirrorTrust)`, `horizonBoost (+horizon*0.12)`, `outcomeShift (±0.14 из cardOutcomeMemory)`, минус `pfcRiskPenalty`.
  - **`variety`:** анти-повтор (`isRepeat ? 0.14 : 0.66`), свежесть кулдауна, детерминированный джиттер.
  - **Предиктивный слой (`governance.ts:2835–2841`):** топ-5 кандидатов дополнительно прогоняются через `evaluateCardCandidatesPredictively` (`weight += netUtilityForRzx * 0.22`).
- **Критический архитектурный факт:** выбранная карта **НЕ попадает в `SharedIntent` и не требует перемещения к цели через контур RZX**. Она исполняется **мгновенно в том же тике** через `switch (card.worldEffect)` (`governance.ts:2944–3199`), может образовать 2-карточное комбо (`comboCard`), передаться партнёру через наблюдение (`partner.actionCardRepertoire.push(card.id)`, `3228`), вызвать реакцию стражи (`3202–3218` + `enqueueRzxEvent`), после чего возвращает обратную связь в RZX тремя путями: `cardOutcomeMemory`, `applyFeedbackLoop` (`3284`) и `applyCardPsychologicalBridge` (`3293`).
- **Второй, отдельный мини-движок карт:** `socialEpistemicsJustice.ts:1068, 1260–1261` (`selectBestSocialCard` / `executeSocialBehaviorCard` из 137 карточек дружбы/обвинений/защиты) работает раз в 18 тиков полностью отдельно от `stepNpcActionCards`, `SubjectCardSchedulerState` и `SharedIntent`.

## 12. Речь, язык и коммуникация

- **Статус:** **Реализовано, Подключено, Используется — но раздроблено на 4 перекрывающихся канала речи/сигналов.** `[Код+Цепочка][Тест]`
  1. **Канал 1 — RZX-реплика (`produceUtterance`, `rzx.ts:773–855` → `world.ts:5852–5920`):**
     - Генерирует краткую русскую реплику на основе `SharedIntent`, `vocabStyle`, `mode` (молчит при `entangled-silence`) и `limbic`.
     - В `world.ts:5852–5920` ищет 1 слушателя в `HEARING_RADIUS`, обновляет `relations`, мутирует слух в `Subject.memories`, а затем пробрасывает событие в `emitSemanticMessage`.
  2. **Канал 2 — Реляционная семантическая коммуникация (`relationalCommunication.ts`):**
     - Полноценный конвейер: физическая акустика (`evaluateAcoustics`: громкость `whisper..battle_cry`, окклюзия, шум, усталость/вид слушателя) → языковая реализация (`realizeSemanticMessage`, использует `leftChannel.vocabStyle`) → многоступенчатое понимание (`comprehendMessage`: `unheard | sound_only | speech_detected | unknown_source | misconstrued | partial | general_meaning | detailed`, зависит от `langFam`, `prefrontal.focus`, `fatigue`, `attentionLoad`) → проверка доверия и противоречий (`believeScore >= 0.42`) → обновление `Subject.memories`, `ActorCommState.beliefs`, `RumorChain`, `LieRecord`, `memes`, `relations`, и прямая мутация `listener.rzx.limbic`, `tokens`, `leftChannel.activeConcepts`.
     - **Два разрыва внутри канала:**
       - При принятии тревожного предупреждения (`relationalCommunication.ts:1417–1421`) ставится `planRevised = true` и инкрементируются `rc.telemetry.plansRevised` и `actionChanges`, **но `rzx.sharedIntent.actionKind` не меняется**!
       - При принятии `card_proposal` создаётся `JointPlan` (`joinOrCreateJointPlan`, `1582–1614`), но **`rc.jointPlans` не читается ни одним исполнительным движком** (существует только в телеметрии и инспекторе).
  3. **Канал 3 — Социальные утверждения и буфер (`socialEpistemicsJustice.ts:460–670`):**
     - `emitSocialClaim` → `evaluateClaimThroughSocialBuffer` — выдаёт **3 независимых исхода** (`beliefUpdate`, `emotionalDelta`, `behavioralResponse`), дедуплицирует `independentWitnessIds`, обновляет `socialFear` и `recipient.rzx.limbic.threat` (`602`), но возвращаемое `behavioralResponse` (`'flee' | 'investigate' | 'warn_others' | 'defend'`) **не маршрутизируется в `SharedIntent`!**
  4. **Канал 4 — Предиктивные социальные сигналы (`rzxPredictiveMotivation.ts:513–610`):**
     - `emitSocialPredictiveSignal` → `perceiveSocialPredictiveSignals` — передаёт выраженную позицию (`expressedDesirability`, `expressedConfidence`), слушатели интерпретируют через свои `trust/wariness/aggression/inhibition/energy` и получают прямые сдвиги в `rzx.limbic`/`prefrontal`.
  5. **Указы и мандаты (`governance.ts:1255–1380`, `world.ts:4435–4545`):**
     - `interpretDecreeForSubject` использует `leftChannel.semanticCoherence`, `prefrontal.focus`, `limbic.valence/threat/arousal`, `rzx.mode === 'translogical'`, и токен `ανασταλτικη-συνενοηση` для выбора одного из классов реакции (`direct`, `formal`, `selective`, `reinterpret`, `self-interest`, `resist`, `conflict`, `collective`, `unintentional`).

---

# Часть VI. Сквозной когнитивный цикл и трассировка реальных сценариев

## 13. Фактический end-to-end цикл и диаграммы архитектуры (Mermaid)

### Диаграмма 1. Четыре параллельных контура принятия решений в одном тике `stepWorld`

```mermaid
flowchart TD
    W[stepWorld — тик симуляции] --> P[Контур 1: Предиктивный<br/>stepPredictiveCognition раз в 12т]
    W --> R[Контур 2: Ядро RZX + SharedIntent<br/>FrequencyLab scheduler + pendingEvents]
    W --> C[Контур 3: Карты действий<br/>stepNpcActionCards — независимый таймер]
    W --> B[Контур 4: Обходные и параллельные подсистемы<br/>14 модулей: world, physicalEconomy, worldAutonomy,<br/>survivalAndCombat, politicsAndArmies, socialEpistemics...]

    P -->|resolvePrediction| FB[applyFeedbackLoop]
    P -.->|res.adjustments ОТБРАСЫВАЕТСЯ!| R
    P -->|evaluateCardCandidatesPredictively| C

    R --> STIM[buildStimulusForSubject<br/>без predictionAdjustments]
    STIM --> PART[stepRzxPartial<br/>события pri 1..8]
    STIM --> FULL[stepRzxCognition<br/>Limbic → Tokens → 2 Ops → DialecticField → Mirror → PFC]
    FULL --> PMOT[evaluatePredictiveMotivation<br/>может перезаписать actionKind='withdraw']
    PMOT --> SI[SharedIntent + TaskContinuity]
    SI --> MOVE[Физическое движение → прибытие → эффект]
    MOVE --> FB

    C -->|читает RZX: tokens, mode, ops,<br/>DF, mirror, PFC, cardOutcomeMemory| EXEC[Мгновенный switch card.worldEffect<br/>В ОБХОД SharedIntent!]
    EXEC --> FB
    EXEC --> BRIDGE[applyCardPsychologicalBridge<br/>прямой сдвиг RZX + DialecticField]

    B -->|прямая запись targetPos /<br/>sharedIntent.actionKind / rzx.limbic| MOVE
    B -.->|БЕЗ PFC и БЕЗ FeedbackLoop| MOVE
```

### Диаграмма 2. Внутренний конвейер `stepRzxCognition` (`src/sim/rzx.ts:1010–1620`)

```mermaid
flowchart LR
    IN[RzxStimulus + ageCognitive + coEvolution] --> LIM[1. Limbic Update<br/>valence, arousal, threat, opportunity<br/>+ влияние memories]
    LIM --> DRV[2. 8D Token Drives<br/>8 ResonantTokens + token.bias]
    DRV --> OPS[3. 2 RZX Operators<br/>op1 из 4 + op2 из 6<br/>applyRzxOperator]
    OPS --> DF[4. DialecticField<br/>introduceToken + modifiers от<br/>memories, memes, mirror<br/>→ computeResonanceField → collapse/echo]
    DF --> MODE[5. selectRzxMode<br/>7 режимов RZX_MODES]
    MODE --> PFC_S[6. PFC & RightChannel<br/>focus, inhibition, horizon, conflictLoad<br/>spatialClarity/affordance/motorReadiness]
    PFC_S --> SCORE[7. Скоринг 20 действий<br/>tokens + limbic + mode + mirror +<br/>rightChannel + horizon<br/>predictionAdjustments=undefined]
    SCORE --> PFC_G[8. PFC Override Gate<br/>converse→withdraw/observe<br/>heavy→rest · conflict→observe]
    PFC_G --> OUT[9. SharedIntent + Utterance]
    OUT --> POST1[10a. leftChannel ПОСТФАКТУМ<br/>semanticCoherence, vocabStyle, activeConcepts]
    OUT --> POST2[10b. MetaSyntax ПОСТФАКТУМ<br/>только для SimulationInspector UI]
```

### Диаграмма 3. Фрагментированная карта памяти, знаний и обратной связи NPC

```mermaid
flowchart TB
    subgraph CoreRZX [Состояние Subject.rzx]
        TBIAS[tokens.bias]
        DFM[dialecticField.modifiers / echoCharge]
        COM[cardOutcomeMemory]
        LFB[lastFeedback — журнал 8 шт]
    end

    subgraph SubjectMem [На объекте Subject]
        MEM[Subject.memories<br/>плоский массив, лимит 24/28/64/∞!]
        DEC[decreeKnowledge]
        KNW[knowledge / ActorKnowledgeStore]
        CMEM[culture.memes + acquiredCulturalCards]
    end

    subgraph ExternalStores [Внешние хранилища на WorldState]
        SWM[__predictiveCognition.models<br/>SubjectiveWorldModel.facts + causalBeliefs]
        RCM[relationalComm.actors<br/>beliefs + CORE_MEMES + sourceReputation]
        SEM[__socialEpistemics<br/>beliefs + fearByNpc.imprints + reputations]
        PIM[__rzxPredictiveIntegration<br/>perceptionMemoryByNpc + tasksByNpc]
    end

    MEM -->|limbic + DF modifiers + noise| CoreRZX
    RCM -->|CORE_MEMES → token.bias & activeMemes| CoreRZX
    COM -->|outcomeShift ±0.14| CARDS[stepNpcActionCards]
    CARDS -->|applyFeedbackLoop + Bridge| CoreRZX
    SWM -->|evaluateCardCandidatesPredictively| CARDS
    SWM -->|resolvePrediction → applyFeedbackLoop| CoreRZX
    SEM -->|socialFear → limbic.threat| CoreRZX
    CMEM -.->|НЕ читается в stepRzxCognition!| CoreRZX
    LFB -.->|НЕ читается в stepRzxCognition!| CoreRZX
```

---

## 14. Трассировка 5 реальных сценариев по коду

### Сценарий 1. Восприятие угрозы, рейд и реакция на опасность
1. **Обнаружение угрозы в мирном цикле (`world.ts:4636–4655`):** `buildStimulusForSubject` видит ближайшего враждебного NPC в пределах `visRange`, вычисляет `nearestOtherHostility` и `nearestOtherStrengthRatio`, добавляет `'conflict:war'` в `perceivedEvents`.
2. **Внутренний цикл (`rzx.ts:1040–1493`):** растёт `limbic.threat` (усилено `coEvolution.threatGain = 1.38`), активируются `ενσυναισθητικη-ασαφεια-ενεργοποιησης` и `ανασταλτικη-συνενοηση`, выбирается пара операторов (`DEPTH` + `GLITCH`/`NOISE`), в `DialecticField` растёт `conflictEnergy`, `Mirror` формирует `mirrorThreatDelta > 0`, PFC либо перехватывает `converse → withdraw/observe` (`rzx.ts:1480`), либо побеждает `'withdraw'`/`'patrol'`.
3. **Пост-мотивация (`world.ts:5802–5814`):** `evaluatePredictiveMotivation` при `withdraw_avoid` и `(threat > 0.58 || integrity < 0.45)` дополнительно принудительно выставляет `s.rzx.sharedIntent.actionKind = 'withdraw'`.
4. **Параллельный контур рейда (`world.ts:2950–3050`):**
   - Обычный NPC вызывает `evaluateRzxRaidOrConflictDeliberation` (`rzx.ts:1735–1795`) — учитывает `limbic`, `prefrontal.inhibition/horizon`, `mirror`, `memories`, и по итогам боя вызывает `applyFeedbackLoop` (`world.ts:3043`).
   - Неконтролируемая нежить (`world.ts:2957`, `undeadHuntTrigger`) **полностью обходит** делиберацию RZX и сразу получает `targetPos` на живых.
5. **Сломанные каскады:** когда живой NPC реально отступает (`actionKind = 'withdraw'`), `stepFearPropagation` (`socialEpistemicsJustice.ts:1180`) ищет `actionKind === 'flee'` и **не замечает беглеца** (поведенческое заражение паникой не срабатывает). Аналогично, при атаке `stepPredictiveCognition` (`predictiveCognition.ts:1355`) проверяет `actionKind === 'attack'` и **всегда получает `hostileNow = false`**. `[Код+Цепочка]`

### Сценарий 2. Слух, предупреждение, ложь и проверка через социальный буфер
1. **Эмиссия (`relationalCommunication.ts:1884–1910` или `world.ts:5880`):** при `limbic.threat > 0.62` NPC кричит (`style: 'shout'`, `speechAct: 'warn'`) через `emitSemanticMessage` (или пересказывает убеждение через `retellBelief` с вероятностным искажением при `hopCount >= 1`).
2. **Акустика и понимание (`relationalCommunication.ts:897–1114`):** оцениваются дистанция, окклюзия, шум, слух вида и усталость → `comprehendMessage` с учётом `langFam`, `prefrontal.focus`, `attentionLoad` выдаёт статус (`detailed`, `partial`, `misconstrued`, `sound_only`).
3. **Оценка источника (`1314–1335`):** `believeScore` складывается из `rel.trust`, `sourceReputation`, `perceivedReliability`, `comp.ratio` минус штраф за `existingConflict` и `rel.liesCaught`. Если слушатель имел прямое наблюдение (`hopCount === 0`), противоречащее лжи, вызывается `exposeLie` (`1395`), обрушивая репутацию лжеца у всех жертв.
4. **Эффект на мозг слушателя (`1354–1436`):**
   - Запись в `Subject.memories` (`channel: 'rumor' | 'social'`, лимит 64) и в `ActorCommState.beliefs`.
   - Прямая мутация `listener.rzx.limbic.threat/arousal/valence`, усиление `dominantToken`, добавление `understoodTags` в `leftChannel.activeConcepts`.
   - **Разрыв:** на `1417–1421` ставится флаг `planRevised = true` без реальной смены `sharedIntent.actionKind`.
5. **Параллельный буфер (`socialEpistemicsJustice.ts:512–632`):** при поступлении `SocialClaim` (например, о свежем трупе на тике `%18`) `evaluateClaimThroughSocialBuffer` разделяет `beliefUpdate` и `emotionalDelta` (даже не поверив слуху, NPC получает рост `socialFear` и `rzx.limbic.threat` в строке `602`), но `behavioralResponse` (`'flee'/'investigate'`) остаётся в записи буфера без прямой передачи в `SharedIntent`. `[Код+Цепочка][Тест]`

### Сценарий 3. Получение, интерпретация и сопротивление указу правителя
1. **Доставка мандата (`world.ts:4435–4545`, `resolveMandateAtRecipient`):** гонец физически добирается до адресата → формируется стимул с `pendingMandateText/Kind` → вызывается внеочередной `stepRzxCognition` → `applyFeedbackLoop` (`world.ts:4504`) + `pushMemory` (`4508`).
2. **Многоосевая интерпретация указа (`governance.ts:1324–1380`, `interpretDecreeForSubject`):**
   - `comprehension = leftChannel.semanticCoherence * 0.5 + prefrontal.focus * 0.35 - effectiveDistortion * 0.55`.
   - `trust = 0.5 + limbic.valence * 0.3 - disobedienceScore * 0.4`.
   - `classifyDeviation` (`governance.ts:1255–1318`): проверяет выживание (`warmth < 0.55` при запрете укрытий → `resist/conflict`), искажение (`distortion > 0.42` → `unintentional`), `limbic.threat > 0.58` при голоде → `collective/resist`, **`rzx.mode === 'translogical'` → `reinterpret`**, **`tokens['ανασταλτικη-συνενοηση'].activation > 0.62` → `formal`**, `prefrontal.focus < 0.42` → `selective`.
3. **Исполнение и принуждение (`governance.ts:2333–2434`):** стража проверяет своё собственное `guard.decreeKnowledge` (если знает об отмене и `guard.rzx.limbic.threat < 0.65`, не наказывает), при нарушении повышает `sub.rzx.limbic.threat += 0.06` и напрямую задаёт `guard.targetPos = sub.pos` (в обход `SharedIntent`). `[Код+Цепочка][Тест]`

### Сценарий 4. Выбор, исполнение и психологический мост карты действий NPC
1. **Таймер (`governance.ts:2731` → `frequencyLab.ts:798–850`):** `evaluateCardSchedulerReadiness` проверяет `mandatorySelectDueTick` или экстренное прерывание (`priority <= 2` / `limbic.threat >= interruptThreshold`).
2. **Скоринг (`governance.ts:2550–2848`):** для всех доступных карт репертуара (36 карт в `i4_coevolution_final`) вычисляются `necessity`, `significance` (читает все 8 токенов, `mode`, `activeOperators`, `DialecticField`, `Mirror`, `PFC`, `cardOutcomeMemory`, `leftChannel.activeConcepts`) и `variety`. Топ-5 уточняются через `evaluateCardCandidatesPredictively` (`2836`, ±0.22).
3. **Мгновенное исполнение (`governance.ts:2944–3248`):** победившая карта (и опциональная `comboCard`) выполняется сразу в `switch (card.worldEffect)` без смены `SharedIntent`. При `outcome === 'blocked'` потраченные `energy` и `grain` возвращаются (`3258–3261`). При высоком риске может вмешаться стража (`outcome = 'guard-intervened'`, `enqueueRzxEvent('obligation_breached')`).
4. **Обратная связь и мост (`governance.ts:3264–3294`):**
   - Обновляется `actor.rzx.cardOutcomeMemory[card.id]` (но `backfired` не засчитывается в `failures`).
   - Вызывается `applyFeedbackLoop` (`3284`).
   - Вызывается `applyCardPsychologicalBridge` (`rzxCoEvolution.ts:281–418`): сдвигает целевые токены категории карты, добавляет модификатор в `DialecticField`, сдвигает `limbic` и `prefrontal` и может переключить `rzx.mode` (напр., саботаж/риск → `translogical`, отдых → `entangled-silence`), расширяя достижимое пространство состояний RZX. `[Код+Цепочка][Тест]`

### Сценарий 5. Повседневная работа, прерывание задачи и возобновление
1. **Запуск задачи (`world.ts:5789–5829`):** на плановом тике `stepRzxCognition` выбирает `'forage'` или `'build'` → `transitionNpcTask` (`rzxPredictiveMotivation.ts:702`) фиксирует `activeTask` с `priority >= 0.35`.
2. **Прерывание:** на следующем событии (`enqueueRzxEvent` → `stepRzxPartial` / срочный `stepRzxCognition` или пост-перехват `evaluatePredictiveMotivation`) `actionKind` переключается на `'withdraw'` или `'rest'`. `transitionNpcTask` (`753–768`) **не удаляет** прежнюю задачу, а переводит её в `status = 'suspended'` и кладёт в `suspendedTasks`.
3. **Физическое исполнение и завершение (`world.ts:5360–5665`):** NPC движется со скоростью от `computePredictiveMovementProfile` (зависит от веса груза, телеги, срочности и угрозы), прибывает в точку, получает `applyFeedbackLoop` (`world.ts:5500 / 5650`) и вызывает `completeActiveTaskAndMaybeResume` (`rzxPredictiveMotivation.ts:791–841`).
4. **Возобновление:** если угроза спала (`threat <= 0.72`) и отложенная задача не старше 180 тиков, она переводится в `status = 'resumed'`, а `npc.rzx.sharedIntent.actionKind` и `npc.targetPos` восстанавливаются на прежнюю цель. `[Код+Цепочка][Тест]`

---

# Часть VII. Структурные разрывы, обходные пути и верификация фактов

## 15. Каталог мёртвых полей, сломанных условий, параллельных контуров и bypass-путей

### 15.1. Мёртвые / Write-Only поля, сломанные условия и изолированные функции

| Элемент | Файл и строка | Статус | Фактическая проблема |
|---|---|---|---|
| `RzxState.metaSyntax` | `rzx.ts:716–768, 1585` | **Заглушка (UI-only)** | Строится после финализации `bestAction`; 0 читателей в симуляции; используется только в `SimulationInspector.tsx:411`. |
| `rightChannel.spatialClarity` | `rzx.ts:1371, 1884` | **Write-Only** | Вычисляется, но никогда не читается ни в `rzx.ts`, ни в навигации, ни в восприятии. |
| `RzxStimulus.predictionAdjustments` | `rzx.ts:118, 1445`; `predictiveCognition.ts:1382` | **Разорванная связка** | В `stepRzxCognition` приёмник есть, но `buildStimulusForSubject` его не передаёт, а `stepPredictiveCognition` вычисляет `res.adjustments` и отбрасывает. |
| `actionKind === 'attack'` | `predictiveCognition.ts:1355`; `physicalEconomy.ts:1734, 2190` | **Сломанное условие** | `'attack'` отсутствует в enum `SharedIntent['actionKind']` (`types.ts:189–209`) → условие всегда `false`. |
| `actionKind === 'flee'` | `socialEpistemicsJustice.ts:1180`; `physicalEconomy.ts:1734, 2190` | **Сломанное условие** | В enum используется `'withdraw'`, а не `'flee'` → поведенческое заражение паникой в `stepFearPropagation` не срабатывает! |
| `ActorCommState.memes[id].applications` | `relationalCommunication.ts:1649` | **Недостижимая стадия** | Переход `acquired → practiced → mastered` проверяет `applications >= 1`, но поле нигде не инкрементируется. |
| `RelationalCommState.jointPlans` | `relationalCommunication.ts:1582–1614` | **Изолировано от исполнения** | Планы создаются и считаются в телеметрии, но ни один движок не ведёт участников к выполнению `JointPlan`. |
| `planRevised = true` при тревоге | `relationalCommunication.ts:1417–1421` | **Ложная телеметрия** | Инкрементирует `plansRevised`/`actionChanges`, не изменяя `sharedIntent.actionKind`. |
| `Subject.culture.acquiredCulturalCards` | `multifaction.ts:1049, 1133` | **Не подключено к картам** | Не добавляется в `actionCardRepertoire`; читается только `.length` в `eraIntegration.ts:742`. |
| `Subject.culture.memes` | `multifaction.ts:975–1208` | **Изолировано от RZX** | Не читается в `buildStimulusForSubject` (`world.ts:4613–4626`) и `stepRzxCognition`. |
| `outcome === 'backfired'` | `governance.ts:3058, 3266, 3279` | **Дефект учёта провала** | Не увеличивает `cardOutcomeMemory.failures` и получает `actualOutcome = 0.5`. |
| `evaluateNeedAcquisitionStrategy` | `rzxPredictiveMotivation.ts:939` | **Изолировано** | 0 вызовов в продакшен-коде (только unit-тест). |
| `reportEntityLocationViaSpeech` | `rzxPredictiveMotivation.ts:660` | **Изолировано** | 0 вызовов в продакшен-коде (только unit-тест). |
| `estimatePerceivedGuardEnforcementRisk` | `predictiveCognition.ts:540` | **Изолировано** | 0 вызовов в продакшен-коде. |
| `transmitCulturalMemeWithAge` | `civilizationReconstruction.ts:339` | **Изолировано** | 0 вызовов в продакшен-коде. |
| `behavioralResponse` соц. буфера | `socialEpistemicsJustice.ts:566–579` | **Не подключено к действию** | Классифицирует `'flee'/'investigate'/'warn_others'/'defend'`, но не передаёт в `SharedIntent`. |
| `Subject.memories` decay | `types.ts:235` vs `world.ts:1345` | **Отсутствует** | Вопреки комментарию в `types.ts`, затухания по тикам нет; 4 разные стратегии обрезки (24 / 28 / 64 / без лимита). |

### 15.2. Полный реестр обходных путей (Bypasses) и параллельных контуров
Четырнадцать модулей напрямую перехватывают физическое поведение NPC (записывая `npc.targetPos = ...`) **в обход `stepRzxCognition`, `PFC`, `SharedIntent` и `FeedbackLoop`**:
1. `src/sim/world.ts` (`1650, 1855, 1905, 2273, 2300, 2408, 2939, 2992, 3005, 3075, 4333, 4421, 4502, 5124, 5166, 5257, 5275, 5382, 5574–5584, 6069, 6383, 6459`) — гонцы, ярмарки, ремонт дорог, транспорт, рейды (в т.ч. `undeadHuntTrigger`), экспедиции, миграция, продпомощь.
2. `src/sim/worldAutonomyRework.ts` (`720, 926, 940, 1343, 1394–1433, 1539, 1601, 1796, 1843–1850`) — охота нежити, патрули, курьеры, эмерджентные конфликты (`conflictIntents` — отдельная мини-машина намерений `'attack'/'flee'/'retreat'`).
3. `src/sim/civilizationReconstruction.ts` (`893–1098, 1336, 1386, 1436, 1467, 1673`) — бегство, переселение, разведка, стройка, целители, курьеры.
4. `src/sim/physicalEconomy.ts` (`1381, 1432, 1476, 1547, 1577, 1648`) — физический цикл земледелия, лесозаготовки, добычи камня, переноски.
5. `src/sim/survivalAndCombat.ts` (`1201, 1397, 1408, 1432, 1461, 1564, 1619`) — питьё, лагеря, экспедиции.
6. `src/sim/physicalCargoAndOwnership.ts` (`941, 1111, 1122, 1175, 1216–1218`) — сброс груза и бегство, подбор потерянного, эвакуация раненых.
7. `src/sim/politicsAndArmies.ts` (`1177, 2183, 2254, 2318`) — армейские приказы, дезертирство, дипломатические гонцы.
8. `src/sim/governance.ts` (`2165, 2185, 2434` + весь `stepNpcActionCards` `2707–3320`) — погоня стражи/аресты и мгновенное исполнение карт действий.
9. `src/sim/socialEpistemicsJustice.ts` (`877–905` + мини-движок 137 социальных карт `1260–1261`) — судебные аресты/изгнание и автономные социальные карточки.
10. `src/sim/programmableSkills.ts` (`892, 938`) — перемещение к станциям проектов/навыков.
11. `src/sim/settlementEconomy.ts` (`1491`) — отправка на стройку поселения.
12. `src/sim/materialCulture.ts` (`645`) — физическая доставка сделки продавцом.
13. `src/sim/factionEcology.ts` (`1426`) — движение орков к пище/останкам.
14. `src/sim/rzxPredictiveMotivation.ts` (`838`) — восстановление `targetPos` прерванной задачи.

### 15.3. Предупреждение об устаревшем `src/sim/forensicAudit.ts`
Файл `src/sim/forensicAudit.ts` содержит статический аудит **предыдущего поколения кода** (до итераций 3–7). В текущей живой кодовой базе `DialecticField`, `Mirror`, `prefrontal.horizon`, `FeedbackLoop` и `applyCardPsychologicalBridge` **уже подключены и реально работают** — опираться на выводы `forensicAudit.ts` без сверки с живыми файлами нельзя. `[Код+Цепочка]`

---

## 16. Сводная таблица «Факты vs Предположения» и доказательная база

| Подсистема / Механизм | Фактический статус | Уровень доказательности | Подтверждающие файлы и тесты |
|---|---|---|---|
| 8 `ResonantToken`, 10 `RZX_OPERATORS`, 7 `RZX_MODES` | **Реализовано · Подключено · Используется** | `[Код+Цепочка][Тест]` | `rzx.ts`, `governance.ts:2600–2618`, `rzxIntegration.test.ts:54–138` |
| `DialecticField` (6 операций + гомеостаз `i4`) | **Реализовано · Подключено · Используется** | `[Код+Цепочка][Тест]` | `rzx.ts:171–484, 1141–1317`, `rzxCoEvolution.ts`, `rzxIntegration.test.ts`, `rzxCoEvolution.test.ts` |
| `Mirror System` (оценка без телепатии) | **Реализовано · Подключено · Используется** | `[Код+Цепочка][Тест]` | `rzx.ts:1249–1294, 1399–1414, 1480, 1747`, `governance.ts:2631`, `predictiveCognition.ts:855`, `rzxIntegration.test.ts` |
| `Limbic System` (4 скаляра) | **Реализовано · Подключено · Используется** (но мутируется из 11 модулей) | `[Код+Цепочка][Тест]` | `rzx.ts:1030–1070`, `world.ts`, `governance.ts`, `socialEpistemicsJustice.ts`, `rzxIntegration.test.ts` |
| `Prefrontal Cortex (PFC)` + реальный перехват импульсов | **Реализовано · Подключено · Используется** | `[Код+Цепочка][Тест]` | `rzx.ts:1355–1369, 1468–1493, 1752–1795`, `governance.ts:2641–2647`, `rzxCoEvolution.ts:895, 993`, `rzxIntegration.test.ts` |
| Левое и правое полушария как отдельные когнитивные модули | **Не обнаружено** (`leftChannel`/`rightChannel` — 3-польные структуры, таймер 55/45% синтетический, `spatialClarity` write-only) | `[Код+Цепочка]` | `types.ts:276–285`, `rzx.ts:1370–1374, 1519–1524, 1610–1611` |
| `MetaSyntax` как рабочий граф вывода | **Заглушка (UI-only)** | `[Код+Цепочка]` | `rzx.ts:716–768, 1585`, единственный читатель `SimulationInspector.tsx:411` |
| Раздельные Левый/Правый/Интегрированный банки памяти NPC | **Не обнаружено** (плоский `Subject.memories` + 9 параллельных хранилищ с лимитами 24/28/64/∞) | `[Код+Цепочка]` | `types.ts:227`, `world.ts:1345`, `governance.ts:2011`, `relationalCommunication.ts:744`, `advisor.ts:219–221` |
| `FeedbackLoop` + `cardOutcomeMemory` + `applyCardPsychologicalBridge` | **Реализовано · Подключено · Используется** (дефект с `backfired`) | `[Код+Цепочка][Тест]` | `rzx.ts:1693–1730`, `governance.ts:3264–3294`, `rzxCoEvolution.ts:281–418`, `rzxIntegration.test.ts`, `rzxCoEvolution.test.ts` |
| `SubjectiveWorldModel` → Карты и Политика | **Реализовано · Подключено · Используется** | `[Код+Цепочка][Тест]` | `predictiveCognition.ts:495, 1130`, `governance.ts:2836`, `politicsAndArmies.ts:2449`, `predictiveCognition.test.ts` (A–P) |
| `SubjectiveWorldModel` → `stepRzxCognition` (`predictionAdjustments`) | **Частично реализовано / Разорвано** (`res.adjustments` отбрасывается; `actionKind === 'attack'` всегда `false`) | `[Код+Цепочка]` | `rzx.ts:118, 1445`, `world.ts:4557–4699`, `predictiveCognition.ts:1355, 1382–1393` |
| Предиктивная мотивация + Стек прерванных задач + Предиктивное движение | **Реализовано · Подключено · Используется** (`evaluateNeedAcquisitionStrategy` и `reportEntityLocationViaSpeech` изолированы) | `[Код+Цепочка][Тест]` | `rzxPredictiveMotivation.ts`, `world.ts:5787–5829, 5509, 5659`, `rzxPredictiveMotivation.test.ts` (1–9) |
| Реляционная коммуникация, слухи, ложь, `CORE_MEMES` | **Реализовано · Подключено · Используется** (`JointPlan` не исполняется, `planRevised` фиктивен, `m.applications` не растёт) | `[Код+Цепочка][Тест]` | `relationalCommunication.ts`, `relationalCommunication.test.ts` (1–5) |
| Социальный буфер, `FearImprint`, правосудие, 137 соц. карт | **Реализовано · Подключено · Частично используется** (`actionKind === 'flee'` сломан, `behavioralResponse` не идёт в `SharedIntent`) | `[Код+Цепочка][Тест]` | `socialEpistemicsJustice.ts`, `socialEpistemicsJustice.test.ts` |
| Культурные мемы `multifaction.ts` и `acquiredCulturalCards` | **Подключено к культуре хаба · Изолировано от RZX и карт** | `[Код+Цепочка]` | `multifaction.ts:975–1208`, `world.ts:4613–4626` |
| Многочастотный планировщик `FrequencyLab` + `stepRzxPartial` + запрет невоенного LOD | **Реализовано · Подключено · Используется** | `[Код+Цепочка]` | `frequencyLab.ts`, `world.ts:5690–5850`, `rzx.ts:1840–1949` |
| Количественный вклад каждого из 14 bypass-модулей в долю тиков движения реального NPC | **Не удалось точно измерить статическим анализом** | `[Предположение]` | Требует инструментального прогона с профилированием записей `targetPos` (запрещено менять код в этом аудите) |

---

# Часть VIII. Итоговые выводы для будущей фундаментальной реконструкции (A–E)

## A. Что уже реально работает и участвует в поведении NPC
1. **Ядро RZX (`src/sim/rzx.ts` + `rzxCoEvolution.ts`):** полноценный детерминированный цикл `Limbic → 8 ResonantTokens → пара из 10 RZX_OPERATORS → DialecticField (6 операций + неразрушительный collapse + echo + гомеостаз i4) → 7 RZX_MODES → Mirror → PFC (реальный перехват импульсов и горизонт планирования) → SharedIntent`.
2. **Многочастотный событийный планировщик (`frequencyLab.ts`):** приоритетная очередь `pendingEvents (1..8)`, коалесцирование, быстрый `stepRzxPartial`, разнесённый по фазам `stepRzxCognition`, независимый `SubjectCardSchedulerState` с гарантией отсутствия бесконечного сброса, и 100% индивидуальная симуляция невоенных NPC.
3. **Замкнутый контур карт действий (`governance.ts` + `rzxCoEvolution.ts` + `predictiveCognition.ts`):** 3-осевая оценка, читающая все основные узлы RZX + предиктивную оценку топ-5 кандидатов + обучение через `cardOutcomeMemory`, `applyFeedbackLoop` и семантические мосты `applyCardPsychologicalBridge`.
4. **Субъективная локальность в коммуникации и политике:** физическая акустика и многоступенчатое понимание речи (`relationalCommunication.ts`), разоблачение лжи только по фактам, разделение веры и страха в `SocialBuffer` (`socialEpistemicsJustice.ts`), не-телепатический `Mirror` и `SubjectiveWorldModel`, стек прерванных задач (`rzxPredictiveMotivation.ts`), а также возрастная когнитивная пластичность (`ageCognitive`).

## B. Что реализовано частично, декоративно или изолированно
1. **Полушария (`leftChannel` / `rightChannel`)** сведены к 3-польным структурам; `leftChannel` вычисляется постфактум после выбора действия, `rightChannel.spatialClarity` — write-only, а распределение времени `55%/45%` синтетическое.
2. **`MetaSyntax`** — исключительно постфактум-граф для UI (`SimulationInspector.tsx`), не участвующий ни в одном вычислении.
3. **Предиктивный контур `stepPredictiveCognition`** реально влияет на карты и политику, но **разорван** с `stepRzxCognition` (`predictionAdjustments` не передаётся и отбрасывается), а проверка враждебности сломана из-за несуществующего `'attack'`.
4. **Поведенческая паника (`stepFearPropagation`)** сломана из-за проверки `actionKind === 'flee'` вместо `'withdraw'`.
5. **Меметика раздроблена:** `CORE_MEMES` застревают на стадии `'acquired'` (`applications` не растёт), `Subject.culture.memes` и `acquiredCulturalCards` не подключены к ядру RZX и репертуару карт, `transmitCulturalMemeWithAge` изолирована.
6. **Неподключённые выходы и изолированные модули:** `JointPlan` (не исполняется), `planRevised` (фиктивная телеметрия), `behavioralResponse` соц. буфера, `evaluateNeedAcquisitionStrategy`, `reportEntityLocationViaSpeech`, `estimatePerceivedGuardEnforcementRisk`.

## C. Главные архитектурные разрывы и обходные пути (Bypasses)
1. **Четыре несогласованных «руля» одного NPC:** `SharedIntent` (`world.ts`), мгновенные `Action Cards` (`governance.ts`), мини-движок 137 социальных карт (`socialEpistemicsJustice.ts`) и 14 подсистем, напрямую перезаписывающих `npc.targetPos` и `sharedIntent.actionKind` без прохождения через `PFC` и без закрытия через `FeedbackLoop`.
2. **Фрагментация памяти на 10 хранилищ:** отсутствие единого менеджера памяти, 4 несовместимых правила усечения `Subject.memories` (24 / 28 / 64 / без лимита), отсутствие временного затухания `Subject.memories.confidence`, и рассинхронизация между `Subject.memories`, `SubjectiveWorldModel.facts`, `ActorCommState.beliefs`, `SocialEpistemicsState.beliefs` и `perceptionMemoryByNpc`.
3. **Рассогласование онтологии намерений:** `SharedIntent['actionKind']` не содержит боевых/экстренных действий (`attack`, `raid`, `flee`, `arrest`), что вынудило подсистемы либо создавать параллельные машины состояний (`conflictIntents` в `worldAutonomyRework.ts`), либо делать неработающие строковые сравнения.
4. **Прямые мутации `rzx.limbic` из 11 внешних файлов** в обход сенсорного буфера и `DialecticField`, что размывает причинную трассируемость эмоциональных состояний.

## D. Что критично сохранить при будущей реконструкции
1. **Детерминизм и абляционная управляемость:** воспроизводимость по `seed` (детерминированные хэши `hashString`/`detRand`/`isoRand`, отсутствие `Math.random()`) и полноценные флаги `ablation` для доказуемой проверки вклада каждой подсистемы.
2. **Принцип строгой субъективности (Zero Omniscience):** запрет чтения чужих внутренних `rzx`-состояний (только `Mirror` и внешние сигналы), неразрушительность `DialecticField.collapse` по отношению к памяти, отличие `unobserved` от подтверждения/опровержения прогноза, и дедупликация `independentWitnessIds`.
3. **Индивидуальная симуляция без невоенного LOD + многочастотность `FrequencyLab`:** разделение физики, событийных прерываний (`priority 1..8`), частичных и полных когнитивных циклов и независимого таймера карт.
4. **Гомеостаз `DialecticField` и коэволюционную связку (`i4_coevolution_final`):** `positiveRunawayDamping`, реальную частоту срабатывания PFC-торможения и двунаправленный мост «состояние RZX ↔ выбор действия ↔ сдвиг RZX».
5. **Стек прерванных намерений (`TaskContinuity`) и параллельность речи/движения:** способность NPC говорить на ходу и возвращаться к прерванной важной задаче после устранения отвлекающего фактора.

## E. Открытые вопросы и риски для будущей фундаментальной реконструкции
1. **Унификация исполнительного контура (SharedIntent vs Action Cards vs 14 bypass-модулей):** как перевести мгновенные Action Cards и прямые записи `targetPos` в единый арбитр намерений (с общим PFC-фильтром и обязательным `FeedbackLoop`), не сломав существующую экономику, логистику, армии и производительность на 1000+ NPC?
2. **Реальная двуполушарная архитектура vs единый пайплайн:** нужно ли проектировать действительно параллельные Левый (вербально-семантический/нормативный) и Правый (пространственно-моторный/образный) контуры с точкой межполушарного синтеза в `DialecticField`, или отказаться от метафоры полушарий в пользу явных функциональных слоёв (Восприятие → Эпистемика → Оценка → Арбитраж)?
3. **Консолидация 10 хранилищ памяти без потери специализированных механик:** как объединить `Subject.memories`, `SubjectiveWorldModel.facts`, `ActorCommState.beliefs`, `SocialEpistemicsState`, `perceptionMemoryByNpc`, `decreeKnowledge` и `ActorKnowledgeStore` под единым контрактом жизненного цикла (кодирование → затухание → консолидация → искажение → извлечение) без регрессии в существующих 7+ тестовых наборах?
4. **Замыкание разорванных петель без осцилляций:** подключение `predictionAdjustments` в `stepRzxCognition`, починка `'withdraw'`/`'flee'` и боевого статуса вместо `'attack'`, а также активация `JointPlan` и `behavioralResponse` соц. буфера могут резко усилить петли обратной связи (риск лавинной паники или «паралича анализа» в `DialecticField`) — потребуется обязательная перекалибровка на multi-seed прогонах.
5. **Производительность и бюджет CPU:** при замене 14 дешёвых прямых записей `targetPos` на полноценную когнитивную маршрутизацию через RZX/PFC критично сохранить укладывание в тиковый бюджет `FrequencyLab` за счёт событийного пробуждения (`enqueueRzxEvent`) и частичных обновлений (`stepRzxPartial`).
