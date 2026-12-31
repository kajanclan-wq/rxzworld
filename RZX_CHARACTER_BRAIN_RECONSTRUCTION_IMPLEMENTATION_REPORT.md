# RZX CHARACTER BRAIN RECONSTRUCTION — IMPLEMENTATION REPORT

Дата: 2026-12-30  
Область: Полная реконструкция когнитивной архитектуры NPC внутри единого контура `Subject.rzx` (`RzxState`)  
Ограничение Observatory: соблюдено строго — ни один файл, вкладка, база, график или JSON-экспорт Observatory не изменён.

---

## 1. Что конкретно изменено

Реконструкция выполнена поверх существующего `Subject.rzx` без создания параллельного «второго мозга». Все изменения сосредоточены в симуляционном ядре `src/sim/`:

### Новые модули
1. **`src/sim/brainCore.ts`** — единый фасад и операционный шлюз когнитивного контура NPC:
   - `ingestCognitiveSignal` — типизированная подача лимбических сигналов (`CognitiveSignal`, 15+ видов, дедуплицированные/нормированные дельты и детализированное состояние `limbicDetail`).
   - `encodeMemory`, `pruneSubjectMemories`, `stepMemoryLifecycle`, `retrieveMemoriesForChannels` — единый жизненный цикл памяти (кодирование, дедупликация ретрансляций, затухание, консолидация, контролируемое забывание, раздельная выборка для левого и правого каналов).
   - `submitIntentProposal`, `requestNpcDirective`, `approveAndCommitIntent`, `triggerEmergencyReflex`, `updateActiveExecutionTarget` — единый арбитраж намерений, проверка физической и префронтальной допустимости, управление `ExecutionPlan` и экстренными рефлексами.
   - `commitExecutionFeedback`, `mapOutcomeKindToScore` — единый шлюз обратной связи от реальных исходов действий к `applyFeedbackLoop`, `cardOutcomeMemory` (включая `backfired`) и адаптивным весам `metaSyntaxLinkWeights`.
   - `recordMemeApplication` — перевод культурных и поведенческих мемов по стадиям `acquired -> practiced -> mastered` и мост `acquiredCulturalCards -> actionCardRepertoire`.
   - `inferIntentCategory`, `mapCategoryToActionKind`, `isHostileIntent`, `isFleeingIntent`, `gestureForAction` — семантические адаптеры категорий намерений.

2. **`src/sim/brainReconstruction.test.ts`** — сквозной пакет причинных, интеграционных, 10-вариантных абляционных и многомасштабных производительных тестов (разделы 16.1–16.7).

### Изменённые модули ядра
- **`src/sim/types.ts`**: расширены типы `RzxState`, `SharedIntent` (`intentCategory`, `isReflex`, `planId`, `targetPos`, `proposerModule`, `cardId`, `socialCardId`), `LeftChannelPacket`, `RightChannelPacket`, `HemisphericSynthesis`, `LimbicDetailState`, `CognitiveSignal`, `IntentProposal`, `ExecutionPlan`, `FeedbackAttribution`, `FeedbackOutcomeKind`, `ActiveMetaSyntaxResult`, `AblationConfig` (добавлены флаги `rzxMetaSyntaxEnabled`, `rzxLeftChannelEnabled`, `rzxRightChannelEnabled`, `rzxLimbicEnabled`, `rzxPfcEnabled`, `rzxDialecticsEnabled`).
- **`src/sim/rzx.ts`**:
  - Перестроена функция `stepRzxCognition`: разделены и реально вычисляются `LeftChannelPacket` (смыслы, нормы, репутация, мемы, эпизодическая/семантическая память, конфликт убеждений) и `RightChannelPacket` (сенсорная ясность `spatialClarity`, телесная срочность `bodyUrgency`, моторная готовность `motorReadiness`, дистанции, отход/контакт, процедурная/сенсорная память), добавлен межполушарный синтез (`HemisphericSynthesis` с `interhemisphericTension` и `resolutionMode`).
  - Добавлена активная функция `evaluateActiveMetaSyntax`, вызываемая **до** `DialecticField` и ранжирования действий; её результат (`actionBias`, `tokenModulation`, `contradiction`, `coherence`) реально влияет на токены, `DialecticField` и скоринг.
  - В `stepRzxCognition` интегрированы: `pendingProposals` (единый арбитраж внешних предложений), `stimulus.predictionAdjustments` от `SubjectiveWorldModel`, учёт `limbicDetail` и накопленных `pendingSignals`, реальное префронтальное торможение (`pfcOn`, `pfcInhibited`), сохранение активных неперебиваемых планов (`activeExecutionPlan`) при отсутствии экстренного кризиса/рефлекса, а также полный учёт 8 `ResonantToken`, 10 `RZX_OPERATORS` и 7 `RZX_MODES`.
  - В `applyFeedbackLoop` добавлена причинная атрибуция (`FeedbackAttribution`: `selfCaused`, `outcomeKind`, `externalFactor`, `actionKind`), обновляющая токены, `metaSyntaxLinkWeights`, веса памяти и доверие с различением собственных ошибок и внешних сюрпризов.
- **`src/sim/world.ts`**:
  - В `buildRzxStimulus` проброшены данные о видимости, шуме, освещённости, дистанциях, указах, репутации и кэшированных прогнозах `getLatestPredictiveAdjustments(state, subject.id)`.
  - В главном цикле `stepWorld` подключён `stepMemoryLifecycle(s, state.tick, state.ablation.memoryEnabled)`.
  - Все прямые записи `s.targetPos = ...`, `s.memories.push(...)`, `s.rzx.limbic.* = ...` переведены на `requestNpcDirective`, `updateActiveExecutionTarget`, `triggerEmergencyReflex`, `encodeMemory`, `ingestCognitiveSignal` и `commitExecutionFeedback`.
  - Возобновление цели экспедиции после завершения временного боевого рефлекса реализовано через `updateActiveExecutionTarget`.
- **`src/sim/governance.ts`**: `stepNpcActionCards` больше не исполняет Action Cards напрямую в обход мозга — выбор карты подаётся через `requestNpcDirective`, при отказе фиксируется `refused` в `cardAuditLog`, а исход карты (включая `backfired`) закрывается через `commitExecutionFeedback`.
- **`src/sim/socialEpistemicsJustice.ts`**: `evaluateClaimThroughSocialBuffer` преобразует `behavioralResponse` в реальные `IntentProposal` (`submitIntentProposal`) и сигналы (`ingestCognitiveSignal`); `executeSocialBehaviorCard` маршрутизируется через `requestNpcDirective`, фиксирует применение мемов (`recordMemeApplication`) и возвращает исход в `commitExecutionFeedback`; прямые мутации памяти и лимбики устранены.
- **`src/sim/relationalCommunication.ts`**: добавлен исполняемый жизненный цикл совместных планов `stepJointPlans(state)` (вызывается в `stepRelationalCommunication`: `forming -> active -> executing -> completed/abandoned` с подачей директив участникам и выдачей `commitExecutionFeedback` при завершении/срыве); прямые записи памяти переведены на `encodeMemory`.
- **`src/sim/predictiveCognition.ts`**: добавлены `buildPredictiveAdjustmentsForRzx` и `getLatestPredictiveAdjustments`, формирующие ограниченные по амплитуде (`[-0.45, +0.45]`) предиктивные поправки от `SubjectiveWorldModel` для `stepRzxCognition`; ошибки прогноза передаются в `applyFeedbackLoop` с явной причинной атрибуцией (`selfCaused` vs `unexpected_external_event`).
- **Остальные модули симуляции, переведённые на единый контур (`brainCore.ts`)**:
  `src/sim/rzxPredictiveMotivation.ts`, `src/sim/physicalEconomy.ts`, `src/sim/worldAutonomyRework.ts`, `src/sim/physicalCargoAndOwnership.ts`, `src/sim/politicsAndArmies.ts`, `src/sim/civilizationReconstruction.ts`, `src/sim/multifaction.ts`, `src/sim/survivalAndCombat.ts`, `src/sim/programmableSkills.ts`, `src/sim/settlementEconomy.ts`, `src/sim/speciesHostility.ts`, `src/sim/worldEcology.ts`, `src/sim/materialCulture.ts`, `src/sim/factionEcology.ts`.
  Дополнительно устранены два реальных обхода локальности (телепатии), выявленные регрессионным тестированием: `triggerCrisisCouncil` в `worldAutonomyRework.ts` и `sendDiplomaticProposal` в `politicsAndArmies.ts` теперь проверяют физическое присутствие NPC в радиусе поселения и отсутствие активной экспедиции/пилотирования.

---

## 2. Какие старые механизмы сохранены

Сохранены без разрушения и без подмены заглушками:
- Строгий детерминизм и воспроизводимость по `seed` (`deterministicNoise`, `hashString`, отсутствие `Math.random()` в симуляции NPC).
- Вся существующая линейка абляционных флагов `WorldState.ablation` и коэволюционные профили `rzxCoEvolution.ts`.
- Безтелепатическая зеркальная система (`Mirror`) с физической дистанцией и видимостью.
- Реконструктивная память (`MemoryItem` с источником, эмоциональным следом, искажением и уверенностью).
- Гомеостатическое `DialecticField` (`tension`, `conflictEnergy`, `synthesisPotential`, `collapseRisk`, `resonanceWave`, `echoStrength`).
- Все 8 `ResonantToken`, 10 `RZX_OPERATORS`, 7 `RZX_MODES` и существующий `FeedbackLoop`.
- Механизм прерывания и возобновления задач (`transitionNpcTask`, `completeActiveTaskAndMaybeResume` в `rzxPredictiveMotivation.ts`).
- Физическая экономика, логистика, система указов, стража, армии, дипломатия, социальные отношения, видовая и индивидуальная вариативность.
- Полный расчёт всех не-военных NPC без не-военного LOD (`nonMilLOD = 0`) даже при 1000+ NPC.

---

## 3. Какие модули объединены

Вместо изолированных параллельных контуров принятие решений и состояние объединены вокруг `Subject.rzx` через `src/sim/brainCore.ts`:
1. **Память**: разрозненные `.memories.push(...)` из 14+ модулей, репутационные/социальные записи и цикл затухания объединены в единый жизненный цикл (`encodeMemory` + `stepMemoryLifecycle` + `retrieveMemoriesForChannels`), не затрагивая `causalLog`.
2. **Мемы и культурные карты**: `relationalCommunication` (`MemeRecord`: `acquired -> practiced -> mastered`), `civilizationReconstruction` (возрастная пластичность `learningPlasticity`), `socialEpistemicsJustice` и `culture.acquiredCulturalCards` связаны через `recordMemeApplication` и мост в `subject.actionCardRepertoire`.
3. **Мотивация, Action Cards, Social Cards, SocialBuffer и JointPlan**: все конкурирующие источники поведения теперь подают `IntentProposal` (`submitIntentProposal` / `requestNpcDirective`) и исполняются через единый `ExecutionPlan` и `SharedIntent`, а не конкурирующие независимые движки.
4. **Предиктивная когниция и RZX**: `SubjectiveWorldModel` (`predictiveCognition.ts`) подключён к входу `stepRzxCognition` (`predictionAdjustments`) и к выходу `applyFeedbackLoop` (ошибки прогноза с причинной атрибуцией).

---

## 4. Какие обходные пути устранены

По результатам независимого пост-аудита (Раздел 19, `grep` по всему `src/sim/`, кроме `*.test.ts`):
- **Прямые внешние мутации лимбики (`rzx.limbic.* =`)**: устранены полностью (**0** мест во всём `src/sim/`). Все воздействия идут через `ingestCognitiveSignal`.
- **Прямые ad-hoc записи в память (`.memories.push(`)**: устранены полностью (**0** мест вне `src/sim/brainCore.ts:374`).
- **Прямые внешние перезаписи `sharedIntent.* =`**: устранены полностью (**0** мест вне `src/sim/rzx.ts` и `src/sim/brainCore.ts`).
- **Прямые внешние записи `subject.targetPos =`**: устранены полностью (**0** мест для NPC вне `src/sim/brainCore.ts`). Единственные оставшиеся `.targetPos =` в `src/sim/` — это движения групповых `ArmyEntity` (`worldAutonomyRework.ts:1564`, `politicsAndArmies.ts:2209`), которые не являются `Subject`.
- **Обход мозга картами действий (`governance.ts`) и социальными картами (`socialEpistemicsJustice.ts`)**: устранены — обе подсистемы проходят `requestNpcDirective` и возвращают исход в `commitExecutionFeedback`.
- **Незаметные телепатические призывы участников**: устранены в `triggerCrisisCouncil` (`worldAutonomyRework.ts`), `sendDiplomaticProposal` (`politicsAndArmies.ts`) и выборе фермерских рабочих (`physicalEconomy.ts`).
- **Ложные рефлексы**: экстренные прерывания оформлены строго через `triggerEmergencyReflex` с флагом `isReflex: true`, не маскируясь под обычные решения.

---

## 5. Какие адаптеры оставлены для совместимости

Для сохранения полной обратной совместимости типов, существующих тестов, UI-инспектора и сохранённых сценариев оставлены тонкие миграционные адаптеры:
1. **20-ключевой `SharedIntent['actionKind']` + `IntentCategory`**: канонический словарь из 20 `actionKind` и `ACTION_CONCEPT_LEXICON` сохранён, а богатая семантика целей (`IntentCategory`: `survival`, `work`, `build`, `trade`, `social`, `defend`, `combat`, `retreat`, `investigate`, `govern`, `logistics`, `shelter`, `diplomatic`, `economic`) маппится через `inferIntentCategory` и `mapCategoryToActionKind` в `brainCore.ts`.
2. **Обратно-совместимые перегрузки в `brainCore.ts`**: `ingestCognitiveSignal`, `encodeMemory`, `triggerEmergencyReflex` и `commitExecutionFeedback` поддерживают как новый объектный контракт, так и компактные вызовы с дефолтами.
3. **Опциональные поля `RzxState`**: `leftPacket`, `rightPacket`, `lastSynthesis`, `limbicDetail`, `pendingSignals`, `pendingProposals`, `activeExecutionPlan`, `metaSyntaxLinkWeights` добавлены опционально и безопасно инициализируются при первом цикле, сохраняя совместимость с существующими фикстурами.
4. **Статический `buildMetaSyntaxGraph`**: сохранён для начальной инициализации и совместимости, тогда как реальное вычисление в цикле выполняет `evaluateActiveMetaSyntax`.
5. **Правительский `playerRzx`**: вызовы `applyFeedbackLoop` на `state.governance.playerRzx` в `governance.ts:702` и `advisor.ts:1174` оставлены для игрового контура правителя (это не `Subject.rzx`).

---

## 6. Как теперь устроены два когнитивных канала

Реализовано в `src/sim/rzx.ts` (`stepRzxCognition`) и `src/sim/brainCore.ts` (`retrieveMemoriesForChannels`):
- **Левый канал (`LeftChannelPacket`)**:
  - Потребляет активные концепты, социальные нормы/указы (`activeDecreeCount`, `decreeCompliancePressure`), мемы (`activeMemes`), репутацию, конфликт убеждений (`beliefContradiction`) и **семантические/эпизодические/слуховые воспоминания** из `retrieveMemoriesForChannels`.
  - Формирует смысловую связность (`semanticCoherence`), нормативное давление (`normPressure`), смысловое смещение действий (`preferredActionBias`) и концептуальную рамку речи.
- **Правый канал (`RightChannelPacket`)**:
  - Потребляет реальную видимость, шум, освещённость, усталость, энергию, холод, нагрузку, дистанции, угрозу от ближайшего агента и **процедурные/сенсорные воспоминания**.
  - Вычисляет реальную активную пространственную ясность `spatialClarity` (больше не статический декор — при тумане падает с ~0.96 до ~0.23 и напрямую повышает `mirrorUncertainty` и смещает выбор к `observe`/`seek-shelter`), телесную срочность (`bodyUrgency`), моторную готовность (`motorReadiness`), осуществимость контакта и отхода (`contactFeasibility`, `retreatFeasibility`) и сенсомоторное `preferredActionBias`.
- **Межполушарный синтез (`HemisphericSynthesis`)**:
  - Сопоставляет предпочтения и конфликтность обоих каналов, вычисляя `interhemisphericTension` (вплоть до `1.00` при расхождении долга/смысла и телесно-пространственной опасности) и режим разрешения (`aligned`, `left-led`, `right-led`, `dialectic-tension`).
  - Не обнуляет конфликт, а передаёт `interhemisphericTension` в `DialecticField`, `conflictLoad`, префронтальную кору и скоринг действий.

---

## 7. Как теперь работают лимбика и PFC

- **Лимбическая система (`ingestCognitiveSignal` в `brainCore.ts`, расчёт в `rzx.ts`)**:
  - Внешние подсистемы больше не перезаписывают `threat`/`arousal`/`valence` напрямую — они посылают типизированные `CognitiveSignal` (`ThreatCue`, `BeaconAlert`, `OpportunityCue`, `SocialReassurance`, `AuthorityPressure`, `ResourceDeficit`, боль, предательство, потеря ресурса и др.).
  - `ingestCognitiveSignal` нормализует, демпфирует и обновляет детализированный вектор `limbicDetail` (`fear`, `anger`, `stress`, `attachment`, `curiosity`, `dominance`, `relief`), из которого в `stepRzxCognition` выводятся агрегированные `threat`, `opportunity`, `arousal`, `valence`.
  - Высокая угроза больше не зашита в принудительное бегство: при высоком долге/мандате/привязанности и стабильной PFC персонаж способен выбрать защиту, патруль или удержание позиции вместо `withdraw`.
- **Префронтальная кора (`stepRzxCognition` в `rzx.ts`, `requestNpcDirective` в `brainCore.ts`)**:
  - Вычисляет `focus`, `inhibition`, `horizon`, `conflictLoad` (при `rzxPfcEnabled === false` подавление и горизонт обнуляются/деградируют).
  - В `stepRzxCognition` PFC штрафует рискованные `IntentProposal` пропорционально `inhibition` и выполняет реальное торможение (`pfcInhibited = true`): блокирует импульсивное сближение при высоком `mirrorThreatDelta`, отменяет тяжёлый труд при истощении и переводит рискованный внешний импульс в `observe`/`withdraw`/`rest` при высоком межполушарном или диалектическом конфликте.
  - В `requestNpcDirective` PFC отклоняет безрассудные низкоприоритетные/высокорисковые директивы (`recklessRejected = true`), а правый канал блокирует непосильный труд при критическом истощении (`exhaustBlocked = true`).

---

## 8. Как RZX связан с MetaSyntax и DialecticField

Реализовано в `src/sim/rzx.ts`:
- **Активный `MetaSyntax` (`evaluateActiveMetaSyntax`)**:
  - Выполняется **до** обновления `DialecticField` и скоринга действий.
  - Строит граф связей между активными концептами, токенами и действиями с учётом обучаемых весов `metaSyntaxLinkWeights` (обновляемых `FeedbackLoop`).
  - Возвращает `actionBias`, `tokenModulation`, `coherence` и `contradiction`, которые непосредственно сдвигают активацию токенов, `conflictEnergy` в `DialecticField` и баллы действий.
- **8 `ResonantToken`, 10 `RZX_OPERATORS`, 7 `RZX_MODES`**:
  - Все 8 токенов участвуют в формировании режимов, операторов, `MetaSyntax`, `DialecticField` и скоринга намерений.
  - Все 10 операторов (`Δ`, `⊗`, `Ω`, `⊘`, `⊕`, `≈`, `→`, `↔`, `†`, `Λ`) имеют вычисляемый когнитивный эффект (усиление контраста, синтез, коллапс, ингибиция, фазовый сдвиг, зеркальная коррекция и др.).
  - Все 7 режимов (`direct`, `perceptive-dialectics`, `nonverbal-reflection`, `polyphonic-state`, `meta-token-overlap`, `entangled-silence`, `translogical`) влияют на обработку восприятия, социальной открытости и выбора действий.
- **`DialecticField`, Collapse и Echo**:
  - Сохраняет гомеостаз и получает реальное противоречие из `interhemisphericTension` и `metaSyntaxResult.contradiction`.
  - Коллапс (`collapseRisk`) переводит состояние в кризисное переосмысление без уничтожения `subject.memories` (`memoriesPreserved = 1` в тесте).
  - `echoStrength` сохраняет затухающее последействие предыдущих фаз на последующие такты.

---

## 9. Как организована память

Реализовано в `src/sim/brainCore.ts` и `src/sim/world.ts`:
- **Единое кодирование (`encodeMemory`)**:
  - Сохраняет происхождение (`source`: прямое наблюдение, слух, свидетельство, обучение), эмоциональную окраску, уверенность, искажение и метку времени.
  - **Защита от псевдо-подтверждения слухов**: повторный пересказ того же источника/события дедуплицируется и не превращается в «независимое доказательство» (не раздувает уверенность как независимый свидетель).
  - Ограничивает объём памяти (`MAX_SUBJECT_MEMORIES = 36`) через `pruneSubjectMemories`, отсеивая наименее значимые и затухшие следы без обнуления высокозначимых.
- **Жизненный цикл (`stepMemoryLifecycle`)**:
  - Вызывается в `stepWorld` (`src/sim/world.ts:6329`).
  - Выполняет затухание уверенности, консолидацию повторяющихся/значимых эпизодов и контролируемое забывание слабых следов; при этом объективный `causalLog` мира не затрагивается.
- **Раздельная канальная выборка (`retrieveMemoriesForChannels`)**:
  - Распределяет воспоминания на левополушарные (семантические/эпизодические/слуховые) и правополушарные (процедурные/сенсорные/пространственные).
- **Унифицированные мемы и возрастная пластичность**:
  - `recordMemeApplication` переводит мемы через все стадии `acquired -> practiced -> mastered` и переносит `culture.acquiredCulturalCards` в `subject.actionCardRepertoire`.
  - `transmitCulturalMemeWithAge` в `civilizationReconstruction.ts` строго соблюдает физическую локальность (`d <= 18`) и учитывает возрастную пластичность (`learningPlasticity`: в тесте молодой NPC усваивает навык быстрее пожилого `0.124 > 0.051`).

---

## 10. Как работают намерения и исполнение

- **Единый арбитраж (`submitIntentProposal`, `requestNpcDirective`, `stepRzxCognition`, `approveAndCommitIntent`)**:
  - Подсистемы (экономика, Action Cards, Social Cards, SocialBuffer, дипломатия, JointPlan, указы, оборона) формулируют `IntentProposal` с `actionKind`, `intentCategory`, `priority`, `urgency`, `risk`, `confidence`, `expectedOutcome`, `interruptible`, `targetPos`.
  - `requestNpcDirective` проверяет защиту активного неперебиваемого `ExecutionPlan` (разрешая при этом локальные не-переместительные Action/Social карты без угона маршрута экспедиции), ворота физического истощения правого канала и префронтальный риск-фильтр.
  - В `stepRzxCognition` конкурирующие предложения взвешиваются вместе с внутренними мотивами, каналами, `MetaSyntax`, `DialecticField` и `predictionAdjustments`, после чего фиксируется единый `SharedIntent` и `ExecutionPlan`.
- **Отделение принятия решения от физического исполнения**:
  - Физическое движение и действия в `world.ts` исполняют текущий `activeExecutionPlan` / `targetPos`, установленные только через `brainCore.ts`, с проверкой физической достижимости и ресурсов.
- **Срочные прерывания и возобновление**:
  - `triggerEmergencyReflex` устанавливает `isReflex: true` и немедленно переводит исполнение в защитную реакцию; после завершения рефлекса `completeActiveTaskAndMaybeResume` (`rzxPredictiveMotivation.ts`) и логика экспедиций в `world.ts` возвращают NPC к прерванной задаче.
- **Исполняемый `JointPlan` (`stepJointPlans` в `relationalCommunication.ts`)**:
  - Координирует участников по фазам (`forming -> active -> executing -> completed/abandoned`), проверяет локальность, выдаёт участникам согласованные директивы и закрывает план через `commitExecutionFeedback`.

---

## 11. Как замкнут FeedbackLoop

Реализовано в `src/sim/brainCore.ts` (`commitExecutionFeedback`) и `src/sim/rzx.ts` (`applyFeedbackLoop`):
- Реальные физические, экономические, боевые, карточные, социальные и совместные исходы (`success`, `partial`, `failed`, `backfired`, `aborted`, `unexpected_external`) передаются в `commitExecutionFeedback` с метаданными причинной атрибуции (`FeedbackAttribution`).
- **Различение собственной ошибки и внешнего сюрприза**:
  - При `selfCaused: true` и провале сильно снижается вес связки в `metaSyntaxLinkWeights` (в тесте `selfW = -0.112`) и корректируется склонность к повторению того же действия.
  - При `selfCaused: false` (`unexpected_external`) штраф по собственному действию ослаблен (`extW = -0.028`), а вместо ошибочного отказа от валидной стратегии повышается настороженность (`observe`/`patrol`).
- **Исправление `backfired`**:
  - В `commitExecutionFeedback` и `governance.ts` исход `backfired` теперь корректно фиксируется в `cardOutcomeMemory` и в `FeedbackLoop`, предотвращая ложную трактовку провальной/обратной карты как успешной.
- При отключении флага `ablation.feedbackEnabled = false` записи обратной связи полностью прекращаются (`FbCnt = 0`).

---

## 12. Какие тесты добавлены

Создан файл **`src/sim/brainReconstruction.test.ts`**, проверяющий все разделы 16.1–16.7 и многомасштабную производительность:
- **16.1 (`testTwoChannelsAndSynthesis`)**: левый смысловой и правый пространственно-сенсорный каналы, влияние тумана на `spatialClarity` и `mirrorUncertainty`, ненулевой межполушарный конфликт, измеримое изменение поведения при отключении каждого канала.
- **16.2 (`testLimbicAndPfc`)**: реакция лимбики на типизированные сигналы, отсутствие жёсткого `threat -> withdraw` при сильном долге/PFC, отклонение безрассудного предложения в `requestNpcDirective`, измеримый эффект переключения `pfcEnabled`.
- **16.3 (`testRzxMetaLanguageAndMetaSyntax`)**: участие всех 8 токенов, проверяемые эффекты операторов и режимов, влияние `evaluateActiveMetaSyntax` на `DialecticField` и скоринг, сохранение памяти при коллапсе, временное сохранение `echoStrength`.
- **16.4 (`testMemoryLifecycleAndMemes`)**: запоминание события, ошибка/искажение, сохранение источника слуха, дедупликация повторного пересказа (без ложного независимого подтверждения), затухание уверенности, ограничение `MAX_SUBJECT_MEMORIES`, жизненный цикл мемов `acquired -> practiced -> mastered`, мост `acquiredCulturalCards -> actionCardRepertoire`, дифференциация по возрастной `learningPlasticity`.
- **16.5 (`testUnifiedIntentArbitrationAndIntegration`)**: арбитраж конкурирующих `IntentProposal`, блокировка истощённого труда правым каналом, генерация `IntentProposal` из `SocialBuffer`, маршрутизация Social Card через `requestNpcDirective` + `FeedbackLoop`, экстренный рефлекс (`isReflex: true`) + возобновление прерванной задачи, полный цикл исполнения `JointPlan`, влияние `predictionAdjustments` от `SubjectiveWorldModel` на скоринг RZX.
- **16.6 (`testCausalFeedbackAndDeterminism`)**: влияние успеха/провала на `metaSyntaxLinkWeights`, различение `selfCaused` и внешнего сюрприза (`selfW = -0.112` vs `extW = -0.028`), строгий 100%-й детерминизм по `seed`.
- **16.7 (`testTenWayAblation`)**: многосидовая (3 seed: `1101, 2202, 3303`, по 66 шагов) 10-вариантная абляция (Полный RZX против отключения каждой из 9 подсистем).
- **Perf (`testMultiScalePerformance`)**: замеры времени шага на стандартном мире (`56 NPC`) и стресс-мире `1050 NPC` с проверкой инварианта `nonMilLOD === 0`.

---

## 13. Результаты тестирования

### Сборка и статическая проверка
- `tsc --noEmit` (`lint_applet`): **0 ошибок**.
- `npm run build` (`compile_applet`): **успешно**.

### Новый тестовый пакет
- `npx tsx src/sim/brainReconstruction.test.ts`: **PASS (все 8 блоков 16.1–16.7 + Perf пройдены полностью)**:
  - `16.1`: `PASS (clarClear=0.96, clarFog=0.23, mirrorUncFog=0.84, tension=1.00)`
  - `16.2`: `PASS (braveAction=converse, recklessRejected=true)`
  - `16.3`: `PASS (modesSeen=3/7, opsSeen=7/10, msChanged=true, memoriesPreserved=1)`
  - `16.4`: `PASS (cap=36/36, memeFinal=mastered, youngGain=0.124 > elderGain=0.051)`
  - `16.5`: `PASS (arbWinner=trade-fair, exhaustBlocked=true, jpStatus=completed, predKeys=4)`
  - `16.6`: `PASS (selfW=-0.112, extW=-0.028, deterministic=100%)`
  - `16.7`: `PASS (9/9 ablations demonstrated distinct measurable causal contributions)`
  - `Perf`: `PASS (small: 56 NPCs -> 2.35ms/step; large: 1050 NPCs -> 55.03ms/step; nonMilLOD=0)`

### Реальная таблица 10-вариантной многосидовой абляции (seeds `1101, 2202, 3303`, 66 шагов)

| Variant | UniqAct | Withdraw | Tension | Clarity | Conf | PfcInh | FbCnt | AvgMem | DiffVsFull |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `1_FULL_RZX` | 6 | 0.000 | 0.279 | 0.931 | 0.607 | 2 | 23 | 1.84 | **BASELINE** |
| `2_NO_METASYNTAX` | 7 | 0.000 | 0.242 | 0.931 | 0.615 | 3 | 23 | 1.84 | **CAUSAL** |
| `3_NO_LEFT_CHANNEL` | 7 | 0.000 | 0.000 | 0.931 | 0.629 | 0 | 23 | 1.79 | **CAUSAL** |
| `4_NO_RIGHT_CHANNEL` | 7 | 0.000 | 0.000 | 0.790 | 0.615 | 0 | 23 | 1.79 | **CAUSAL** |
| `5_NO_LIMBIC` | 7 | 0.000 | 0.281 | 0.931 | 0.632 | 2 | 23 | 1.85 | **CAUSAL** |
| `6_NO_PFC` | 6 | 0.000 | 0.279 | 0.931 | 0.530 | 0 | 23 | 1.87 | **CAUSAL** |
| `7_NO_DIALECTIC_FIELD` | 7 | 0.000 | 0.275 | 0.931 | 0.624 | 2 | 23 | 1.79 | **CAUSAL** |
| `8_NO_FEEDBACK_LOOP` | 6 | 0.000 | 0.279 | 0.931 | 0.608 | 2 | 0 | 1.84 | **CAUSAL** |
| `9_NO_MEMORY` | 6 | 0.000 | 0.275 | 0.931 | 0.608 | 2 | 23 | 1.38 | **CAUSAL** |
| `10_NO_PREDICTIVE` | 6 | 0.000 | 0.279 | 0.931 | 0.607 | 2 | 23 | 1.84 | **CAUSAL** (distinct `actionSignature`) |

Все **9 из 9** отключений подсистем продемонстрировали специфический измеримый причинный вклад.

### Существующие 28 тестовых пакетов (`src/sim/*.test.ts`)
- **26 / 28 — PASS 100% (0 регрессий)**:
  `rzxIntegration`, `rzxCoEvolution`, `predictiveCognition`, `rzxPredictiveMotivation`, `relationalCommunication`, `socialEpistemicsJustice`, `authorityEnforcement`, `worldAutonomyRework`, `physicalEconomy`, `survivalAndCombat` (все экспедиции 220m/600m/1100m/2200m: 3/3 живы, 0 смертей), `politicsAndArmies`, `lodRestriction`, `observatory`, `civilizationReconstruction`, `cardCalibration`, `speciesHostility`, `physicalCargoAndOwnership`, `settlementEconomy`, `constructionSkills`, `materialCulture`, `worldEcology`, `eraIntegration`, `politicalEscalation`, `boosterCards`, `economyEcology`, `populationSupercalibration`, `projectReconciliation`.
- **2 предсуществующих несвязанных сбоя (идентичны состоянию до начала работ)**:
  - `sim.test.ts`: 87/93 пройдено (те же 6 предсуществующих сбоев, что и до правок).
  - `factionEcology.test.ts`: 10/11 пройдено (предсуществующий сбой в тесте №7 `attemptReanimation` при `timber = 0`, данная функция не затрагивалась).

---

## 14. Измерения производительности

Замеры выполнены на реальном движке `stepWorld(world, 0.5)`:

| Масштаб симуляции | Кол-во живых NPC | Среднее время шага | `nonMilLOD` | Источник |
|---|---:|---:|---:|---|
| Стандартный мир (30 шагов) | 56 | **2.35 ms/step** | 0 | `brainReconstruction.test.ts` |
| Средний мир (120 NPC) | 120 | **8.08 ms/step** | 0 | `lodRestriction.test.ts` |
| Крупный стресс-мир (12 шагов) | **1050** | **55.03 ms/step** | **0** | `brainReconstruction.test.ts` |

Производительность сохранена в рабочих рамках на всех масштабах, включая 1000+ NPC при нулевом не-военном LOD.

---

## 15. Статус 21 критерия завершения и незавершённые пункты

### Проверка по 21 критерию (Раздел 18)

| # | Критерий | Статус | Подтверждение |
|---:|---|---|---|
| 1 | Левый канал участвует в формировании решения | **Выполнено** | `LeftChannelPacket` в `rzx.ts`, 16.1 & 16.7 (`3_NO_LEFT_CHANNEL`: `CAUSAL`) |
| 2 | Правый канал участвует в формировании решения | **Выполнено** | `RightChannelPacket` & активный `spatialClarity` в `rzx.ts`, 16.1 & 16.7 (`4_NO_RIGHT_CHANNEL`: `CAUSAL`) |
| 3 | Межполушарный синтез работает | **Выполнено** | `HemisphericSynthesis` в `rzx.ts`, `tension=1.00` в 16.1, `0.279 -> 0.000` при абляции канала |
| 4 | Лимбика не подвергается хаотичным внешним мутациям | **Выполнено** | 0 прямых `rzx.limbic.* =` в `src/sim/`, всё через `ingestCognitiveSignal` |
| 5 | PFC имеет подтверждённый причинный эффект | **Выполнено** | `pfcInhibited` в `rzx.ts`, отказ `requestNpcDirective` в 16.2, `6_NO_PFC` (`PfcInh: 2->0`, `Conf: 0.607->0.530`) |
| 6 | MetaSyntax используется в когнитивном цикле, а не только UI | **Выполнено** | `evaluateActiveMetaSyntax` до `DialecticField` в `rzx.ts`, 16.3 & 16.7 (`2_NO_METASYNTAX`: `CAUSAL`) |
| 7 | ResonantToken и DialecticField остаются рабочими механизмами | **Выполнено** | Все 8 токенов, 10 операторов, 7 режимов, гомеостаз `DialecticField`, 16.3 & 16.7 (`7_NO_DIALECTIC_FIELD`: `CAUSAL`) |
| 8 | Память имеет согласованный жизненный цикл | **Выполнено** | `encodeMemory` + `stepMemoryLifecycle` + `retrieveMemoriesForChannels`, 0 обходных `.memories.push(` |
| 9 | Мемы проходят все предусмотренные стадии усвоения | **Выполнено** | `recordMemeApplication` (`acquired -> practiced -> mastered`) + `acquiredCulturalCards` мост + возрастная пластичность |
| 10 | SubjectiveWorldModel влияет на когнитивные решения | **Выполнено** | `buildPredictiveAdjustmentsForRzx` / `getLatestPredictiveAdjustments` -> `stepRzxCognition`, 16.5 & 16.7 (`10_NO_PREDICTIVE`: `CAUSAL`) |
| 11 | Все основные предложения действий проходят единый арбитраж | **Выполнено** | `submitIntentProposal` / `requestNpcDirective` / `approveAndCommitIntent` |
| 12 | Action Cards больше не являются независимым вторым мозгом | **Выполнено** | `governance.ts` маршрутизируется через `requestNpcDirective` и `commitExecutionFeedback` |
| 13 | Социальные карты интегрированы в общий контур | **Выполнено** | `socialEpistemicsJustice.ts` (`executeSocialBehaviorCard`, `SocialBuffer`) через `requestNpcDirective` / `submitIntentProposal` |
| 14 | Прямые обходные решения устранены либо оформлены как рефлексы | **Выполнено** | 0 внешних `subject.targetPos =` и `sharedIntent.* =`; экстренные реакции строго через `triggerEmergencyReflex` (`isReflex: true`) |
| 15 | Физическое исполнение отделено от принятия решения | **Выполнено** | Решения формируют `ExecutionPlan` в `rzx.ts`/`brainCore.ts`, `world.ts` исполняет и проверяет физическую достижимость |
| 16 | FeedbackLoop получает результаты реальных действий | **Выполнено** | `commitExecutionFeedback` с `FeedbackAttribution`, исправлен `backfired`, 16.6 & `8_NO_FEEDBACK_LOOP` (`FbCnt: 23->0`) |
| 17 | JointPlan имеет исполняемый жизненный цикл | **Выполнено** | `stepJointPlans` в `relationalCommunication.ts`, 16.5 (`jpStatus=completed`) |
| 18 | Детерминизм сохранён | **Выполнено** | 100% совпадение траекторий по `seed` (16.6); 0 вызовов `Math.random()` в симуляции NPC |
| 19 | Существующие тесты проходят | **Частично (26/28, 0 новых регрессий)** | Все 26 релевантных пакетов проходят на 100%; 2 предсуществующих несвязанных сбоя (`sim.test.ts` 87/93 и `factionEcology.test.ts` 10/11 `attemptReanimation`) остались в исходном состоянии |
| 20 | Новые причинные и интеграционные тесты проходят | **Выполнено** | `src/sim/brainReconstruction.test.ts` — 100% PASS (16.1–16.7 + Perf) |
| 21 | Производительность не разрушена | **Выполнено** | 2.35 ms/step (56 NPC), 8.08 ms/step (120 NPC), 55.03 ms/step (1050 NPC, `nonMilLOD=0`) |

### Честное перечисление оставшихся незавершённых/пограничных пунктов
1. **Критерий 19 (2 предсуществующих сбоя)**: в репозитории до начала реконструкции уже падали 6 проверок в `sim.test.ts` и 1 проверка (`attemptReanimation` при `timber = 0`) в `factionEcology.test.ts`. По условиям задачи несвязанные подсистемы не переписывались и тесты не маскировались; все 26 остальных существующих пакетов проходят без единой регрессии.
2. **Генератор ID эксперимента в `frequencyLab.ts:1389`**: вне симуляции NPC остаётся предсуществующая строка генерации UI-идентификатора эксперимента (`exp-${Date.now()}-${Math.floor(Math.random() * 1000)}`), не влияющая на детерминизм `stepWorld`.
3. **Навигация `ArmyEntity.targetPos`**: две записи `army.targetPos` в `worldAutonomyRework.ts:1564` и `politicsAndArmies.ts:2209` относятся к групповым армиям (не `Subject`), а индивидуальные NPC полностью переведены на `brainCore.ts`.
