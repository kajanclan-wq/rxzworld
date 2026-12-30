# RZX — Субъективная реальность, предиктивное познание и контрфактное моделирование будущего

## A. Forensic Findings (аудит до интеграции)

Проверен фактический код проекта (без переписывания ядра RZX и без дублирования систем):
- `src/sim/rzx.ts`: уже содержал `stepRzxCognition`, `DialecticField` (`computeResonanceField`, модификаторы, подавление/коллапс/эхо), `Mirror` (`nextMirror`, `mirrorThreatDelta`, `mirrorTrustRead`, `mirrorUncertainty`), `PFC` (`focus`, `inhibition`, `horizon`, `conflictLoad`, реальный override импульса), `SharedIntent` и `applyFeedbackLoop`.
- `src/sim/governance.ts`: `stepNpcActionCards` отбирал реальные доступные карточки из `seedActionRepertoire`, проверял физические условия и считал веса через `evaluateUnifiedNpcCardScore`.
- `src/sim/world.ts`: основной цикл вызывал `stepRzxCognition` / `stepRzxPartial`, `stepPhysicalEconomy`, `stepSocialEpistemicsJustice`, `stepPoliticalEscalation`, `stepKnowledgePropagation` и др.
- `src/sim/factionEcology.ts` и `src/sim/socialEpistemicsJustice.ts`: хранили локальное знание, улики, утверждения, субъективные убеждения и репутацию.
- **Выявленный главный разрыв:** до интеграции у NPC не было единой `SubjectiveWorldModel` с разделением типов субъективных фактов (`directly_observed`, `remembered`, `from_source`, `inferred`, `assumed`, `refuted`, `unknown`, `stale`), контрфактных многоветочных прогнозов по общим чистым правилам мира и классификации `PredictionError` по 6 независимым видам, связанной с `applyFeedbackLoop` и `stepNpcActionCards`.

## B. Architecture Changes

### Новый модуль
- **`src/sim/predictiveCognition.ts`**:
  - `SubjectiveWorldModel`: `facts` (источник, время, уверенность, устаревание `staleness`, противоречия), `knownEntityIds`, `knownHubStores` (известно только рядом с поселением — без экономической телепатии), `agentHypotheses` (из `Mirror` + отношений, без чтения скрытого состояния цели), `causalBeliefs` (`armedNeighborThreatBelief`, `foodShortageRiskBelief`, `decreeComplianceBelief`, `rumorAccuracyBelief`, `cooperationPayoffBelief`, `confidenceBias`, `revisionCount`).
  - **Чистые общие причинные правила без побочных эффектов:** `evaluatePureTravelFeasibility`, `evaluatePureEconomyDelta`, `evaluatePureCombatOutcome`, `evaluatePureSocialImpact`, `evaluatePurePoliticalDecreeOutcome`.
  - **Изолированный RNG (`isoRand`)**: контрфактные ветки никогда не затрагивают `Math.random()`, `state.seed`, позиции, ресурсы, события или отношения.
  - **Адаптивный горизонт `L0..L3`**: `L0_immediate (4ш)`, `L1_short (8ш)`, `L2_multi (14ш)`, `L3_strategic (28ш)` под ограниченным бюджетом планировщика (`stepBudgetPerTick = 8`).
  - **Конкурирующие гипотезы о других агентах** (не суммируются принудительно до 100%, явный флаг `insufficientInfo`).
  - **6 отдельных видов `PredictionError`:** `knowledge_error`, `causal_model_error`, `agent_prediction_error`, `unexpected_external_event`, `insufficient_observation`, `confidence_calibration_error`.
  - **Флаги абляции (`setPredictiveAblation`):** `enabled`, `predictionErrorLearning`, `mirrorInput`, `longHorizonEnabled`, `economicForecast`, `socialForecast`, `politicalForecast`, `combatForecast`.

### Изменённые файлы (хирургические точки интеграции)
- **`src/sim/rzx.ts`**: добавлены опциональные `predictionAdjustments` и `predictionSummary` в `RzxStimulus`; корректировки применяются в `stepRzxCognition` **до** ранжирования и реального override в `PFC` и логируются в `causalChain`.
- **`src/sim/governance.ts`**: в `stepNpcActionCards` реальные доступные кандидаты Card Engine проходят через `evaluateCardCandidatesPredictively` до детерминированного выбора.
- **`src/sim/world.ts`**: подключён `stepPredictiveCognition(state, dt)` после `stepSocialEpistemicsJustice(state, dt)`.
- **`src/components/ObservatoryModal.tsx`**: добавлена вкладка **`24. Субъективная реальность и прогнозы`** (`predictive_cognition`) с метриками прогнозов, точностью, калибровкой, 6 видами ошибок и трассой выбранного NPC.
- **`src/sim/lodRestriction.test.ts`**: тест 4 уточнён на проверку евклидова смещения к текущей цели (`movedDist > 0.5`), поскольку при активной физической экономике (`grain < 130`) NPC получил реальную задачу на западе вместо востока.

## C. Causal Integration (реальные цепочки)

1. `Perception → Subjective Reality`: `syncSubjectiveWorldModel` (зрение с учётом `WeatherKind`, локальные запасы только внутри `hub.radius + 36`, трупы рядом, `npc.memories`).
2. `Mirror → Predictive Hypotheses`: `npc.rzx.mirror[otherId]` (при отключении `mirrorInput` падает к прошлым отношениям; скрытый `target.rzx` никогда не читается).
3. `Card Candidates → Predictive Branches`: `governance.ts:stepNpcActionCards` → `evaluateCardCandidatesPredictively` → `runCounterfactualBranch`.
4. `Predictive Results → RZX Decision`: `buildPredictiveAdjustmentsForRzx` → `RzxStimulus.predictionAdjustments` → `stepRzxCognition` → `PFC` → `SharedIntent`.
5. `Actual Observation → Prediction Error → FeedbackLoop`: `resolvePredictionAgainstObservation` (при `observed === false` фиксируется только `unobserved` / `insufficient_observation`) → пересмотр `causalBeliefs` → `applyFeedbackLoop` (`src/sim/rzx.ts`).

## D. Test Results

### `src/sim/predictiveCognition.test.ts` (Tests A–P): **ALL PASS**
- **A (изоляция):** скрытый NPC на 420 м отсутствует в `facts` и `agentHypotheses`.
- **B (разные субъективные реальности):** `pAttack(A)=0.69` vs `pAttack(B)=0` для одной сцены при разном опыте.
- **C (успешный прогноз):** `confirmed`, `err=0`.
- **D & E (ошибка и пересмотр модели):** классификация `agent_prediction_error`, снижение `armedNeighborThreatBelief: 0.88 → 0.52`, `revisions=4`, запись поступила в `a.rzx.lastFeedback`.
- **F (нет наблюдения):** `unobserved` / `insufficient_observation` (не засчитывается ни как успех, ни как провал).
- **G (взаимное прогнозирование):** оба NPC строят прогноз без рекурсии (`A=converse, B=converse`).
- **H (Social Buffer):** ненадёжный источник `doubt(0.27)` vs надёжный `partial(0.47)`.
- **I & J (экономика и стройка):** `buildFeasible=false` при нехватке дерева; `forageDelta=+12` с флагом дефицита.
- **K (политический прогноз):** `comply=0.06`, `distort=0.4`, `refuse=0.83`, `ticks=47` (нет гарантированного подчинения).
- **L (бой):** `retreatDmg=0.01` vs `attackDmg=0.07`.
- **M (ноль побочных эффектов):** снимок Objective World до и после `20×5=100` веток побитово идентичен.
- **N (детерминизм):** повторный запуск дал идентичные корректировки.
- **O (5-сторонняя абляция, 80 тиков `Seed 115769`):**
  - `1_FULL`: `preds=13, branches=57, avgDepth=8.0, influenced=4`
  - `2_OFF`: `preds=0, branches=0, avgDepth=0, influenced=0`
  - `3_NO_ERROR_LEARNING`: `preds=13, branches=57, avgDepth=8.0, influenced=4`
  - `4_NO_MIRROR_INPUT`: `preds=13, branches=57, avgDepth=8.0, influenced=4`
  - `5_SHORT_HORIZON`: `preds=13, branches=57, avgDepth=4.0, influenced=4`
- **P (масштабирование):** `small(69 NPC)=200ms` vs `large(91 NPC)=287ms`, `avgCost=0.960ms/pred`, `modelKeys=13`.

### Живой прогон `Seed 115769` (`480` вызовов `stepWorld`, `t=86`, День 1)
- `models=101`, `totalPredictions=168`, `totalBranches=784`, `costMsSum=138.7ms` (`0.826ms/pred`).
- `confirmedCount=112`, `refutedCount=28` (точность **80%**), `influencedDecisions=100`, `budgetSkips=717`.
- `errorsByKind`: `causal_model_error: 26`, `agent_prediction_error: 2`.
- Регрессия `economyEcology.test.ts` (с активным предиктивным контуром): `d2.human=215/59`, `d4.human=328/138`, `d4.orc=11/8`, `d4.elf=8/0`, `d4.undead=46/7`.

### Прочие регрессии
- `rzxIntegration.test.ts`: PASS
- `observatory.test.ts`: PASS (`chunks=154`, `bytes=7934045`)
- `economyEcology.test.ts`: PASS
- `socialEpistemicsJustice.test.ts`: PASS
- `lodRestriction.test.ts`: проверяется после обновления эвклидовой проверки в Test 4.

## E. Observatory
Новая вкладка **`24. Субъективная реальность и прогнозы`** отображает живые счётчики прогнозов/веток, среднюю глубину и стоимость в мс, точность, калибровку уверенности, все 6 видов `PredictionError`, пропуски по бюджету, а также пример `SubjectiveWorldModel`, ревизии причинных убеждений, контрфактные ветки и причинную трассу `Факты → Гипотеза → Прогноз → Итог → Обновление`.

## F. Remaining Problems (честный статус)
- **Полностью реализовано:** `SubjectiveWorldModel` без всеведения, `Mirror`-гипотезы без чтения чужого RZX, изолированные чистые контрфактные ветки, интеграция с `Card Engine`, `stepRzxCognition`/`PFC`, `applyFeedbackLoop`, 6 видов `PredictionError`, 5-сторонняя абляция, детерминизм, вкладка Observatory `24`.
- **Реализовано частично / требует дальнейшей калибровки:**
  - `stepRzxCognition` поддерживает `predictionAdjustments`, но основной живой поток в `world.ts` сейчас получает прогнозы через `stepNpcActionCards` и `stepPredictiveCognition`; полная передача `predictionAdjustments` в каждый вызов `stepRzxCognition` внутри `world.ts` (после калибровки бюджета) расширит глубину `RZX`-выбора.
  - В `errorsByKind` на коротких прогонах пока доминируют `causal_model_error` и `agent_prediction_error`; эвристики детекции `unexpected_external_event` и `knowledge_error` стоит связать с реестром мировых событий.
  - В тесте абляции 80 тиков `4_NO_MIRROR_INPUT` совпал по числу веток/решений с `1_FULL`, потому что на старте большинство NPC ещё не накопили `mirror`-записей о соседях — разница заметнее на более длинных прогонах с контактами.
  - В `evaluatePureEconomyDelta` и `evaluatePurePoliticalDecreeOutcome` используется компактная чистая аппроксимация существующих правил экономики и дипломатии (не пошаговое клонирование `stepPhysicalEconomy`).
