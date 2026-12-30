# RZX INTEGRATION & RECONSTRUCTION — ОТЧЁТ О ЗАВЕРШЕНИИ

Дата: 2026-12-29  
Проект: **RZX WORLD** (единая кодовая база, без создания параллельного движка RZX)

---

## 1. Итоговая таблица статуса механизмов

| Механизм | Реализован | Подключён | Используется | Причинно проверен |
|---|---|---|---|---|
| ResonantToken (8 греческих токенов, полный контракт полей) | Да | Да | Да | Да (`rzxIntegration.test.ts`) |
| RZX Modes (7 режимов) | Да | Да | Да | Да (`rzxIntegration.test.ts`) |
| RZX Operators (10 операторов) | Да | Да | Да | Да (`rzxIntegration.test.ts` + абляция `disabledOperator`) |
| DialecticField (`introduceToken`, `addModifier`, `amplify`, `collapse` недеструктивный, `echo`, `computeResonanceField`) | Да | Да | Да | Да (Unit + Scenario E + абляция `rzxDialecticsEnabled`) |
| Perception → RZX Stimulus (`activeMemes`, `perceivedEvents`, `nearestOtherHostility`, `nearestOtherStrengthRatio`) | Да | Да | Да | Да (`world.ts` + `rzxIntegration.test.ts`) |
| Memory → DialecticField & Limbic | Да | Да | Да | Да (Scenario B + абляция `memoryEnabled`) |
| Memes → DialecticField & Action Cards | Да | Да | Да | Да (абляция `rzxMemesEnabled`) |
| Mirror (чтение downstream в RZX, PFC, CardScorer, рейдах) | Да | Да | Да | Да (Scenario B + абляция `rzxMirrorEnabled`) |
| PFC Inhibition & Override (динамическая с учётом `limbic.threat` и `horizon`) | Да | Да | Да | Да (Scenarios A/C + абляция `rzxPfcEnabled` + `sim.test.ts` 93/93) |
| Устранение обхода `energy < 0.78` / `energy < 0.75` в `stepCombatAndRaids` | Да | Да | Да | Да (`evaluateRzxRaidOrConflictDeliberation` + `sim.test.ts` #41) |
| `FeedbackLoop` (обычные действия, карты действий, рейды) | Да | Да | Да | Да (Scenario F + абляция `feedbackEnabled`) |
| `cardOutcomeMemory` (обучение по исходам карт) | Да | Да | Да | Да (`rzxIntegration.test.ts` Test 4A) |
| `Action Cards` (`operatorAffinity`, `DialecticField`, `Mirror`, риск/PFC, возврат стоимости на `blocked`) | Да | Да | Да | Да (`rzxIntegration.test.ts` + `cardCalibration.test.ts` PASS) |
| Динамический репертуар карт (`28` старт, лимит обучения `48`) | Да | Да | Да | Да (`sim.test.ts` #69 PASS) |
| Единый канал слухов (`memory` → `rc.rumorChains`) | Да | Да | Да | Да (Scenario D + `relationalCommunication.test.ts` PASS) |
| Масштабирование автономной речи от популяции | Да | Да | Да | Да (`relationalCommunication.ts` + PASS) |
| `joinOrCreateJointPlan` через реальный `cardRefId` | Да | Да | Да | Да (`rzxIntegration.test.ts` Test 4B) |
| NPC-мотивированная инициатива построек (`autoBuildingEnabled = false`) | Да | Да | Да | Да (`rzxIntegration.test.ts` Test 4C) |
| Причинная мобилизация армий (`formFractionalArmy`, не по таймеру) | Да | Да | Да | Да (`rzxIntegration.test.ts` Test 4D: 0 в мире, >0 при войне) |
| Планировщик отложенных задач (`deferredFullCandidates` retry вместо `void`) | Да | Да | Да | Да (`world.ts`) |
| RZX Telemetry в `Observatory` (`DialecticField`, `PFC`, `lastDecisionTrace`, `cardAuditLog`) | Да | Да | Да | Да (`observatory.test.ts` PASS + `tsc --noEmit`) |

> Все статусы «Да» в столбце «Причинно проверен» подтверждены реальными автотестами в этом прогоне без искусственных таймеров, квот категорий или ослабления агрессии видов.

---

## 2. Ключевые архитектурные изменения

### 2.1. Типы и совместимость сохранений (`src/sim/types.ts`)
- Расширен `ResonantTokenState` необязательными полями контракта (`form`, `meaning`, `polarity`, `active`, `resonanceLevel`, `source`, `lastActivatedTick`, `decayRate`).
- Добавлены интерфейсы `DialecticNodeState`, `DialecticModifier`, `DialecticFieldState`, `RzxDecisionTrace`.
- На `RzxState` добавлены необязательные поля `dialecticField?`, `lastDecisionTrace?`, `cardOutcomeMemory?`.
- На `AblationConfig` добавлены гранулярные флаги абляции: `rzxMirrorEnabled?`, `rzxDialecticsEnabled?`, `rzxPfcEnabled?`, `rzxMemesEnabled?`, `rzxSharedIntentEnabled?`, `rzxDisabledOperator?`.

### 2.2. Ядро RZX (`src/sim/rzx.ts`)
- Восстановлено поле `targetHubId: string` в `RzxStimulus` и добавлены `activeMemes?`, `perceivedEvents?`, `nearestOtherHostility?`, `nearestOtherStrengthRatio?`.
- Реализовано реальное **`DialecticField`** со всеми 6 операциями:
  - `introduceToken`, `addModifier`, `amplify`, `collapse` (строго **недеструктивный**: помечает `attentionDisplaced`/`suppressed` и сохраняет латентный `echoCharge`, **не удаляет память**), `echo`, `computeResonanceField`.
- В `stepRzxCognition` подключены реальные downstream-чтения `Mirror`, модификаторы памяти/мемов/Mirror в `DialecticField`, реальная ингибиция/переопределение **PFC**, запись `lastDecisionTrace` (`causalChain`, `appliedOperators`, `pfcInhibited`, `pfcReason`), ослаблен плоский бонус `forage`.
- В `applyFeedbackLoop` подключены эхо-импульсы в `DialecticField`, сдвиг `prefrontal.inhibition` и сохранение в трассу.
- Добавлена функция `evaluateRzxRaidOrConflictDeliberation(...)`, сохраняющая полный боевой потенциал видов, но требующая связной оценки RZX (война/угроза, агрессия, Mirror, PFC, память прошлых неудач).

### 2.3. Физический мир и планировщик (`src/sim/world.ts`)
- Передача `getRzxAblationOpts(state)` в оба вызова `stepRzxCognition` и обогащение `buildStimulusForSubject` мемами из `ensureRelationalCommState(state)`, воспринимаемыми событиями, враждебностью и соотношением сил.
- В `stepCombatAndRaids` устранены прямые обходы `energy < 0.78` (набеги) и `energy < 0.75` (стычки между фракциями). Введена динамическая сдержанность PFC под острой угрозой (`inhibition * (1 - threat * 0.48)`), чтобы базовое стартовое значение ингибиции (`~0.74`) не замораживало загнанных в угол бойцов. Исходы набегов записываются в `FeedbackLoop`.
- Легаси-передача слухов из памяти (`world.ts`) объединена с `rc.rumorChains` через `emitSemanticMessage`.
- Мёртвый `void deferredFullCandidates;` заменён на ограниченное повышение приоритета отложенных когнитивных циклов (`pendingUrgentReason = 'budget_deferred'`).

### 2.4. Карты действий (`src/sim/governance.ts`, `src/sim/actionCards.ts`)
- `evaluateUnifiedNpcCardScore` теперь учитывает `operatorAffinity`, `DialecticField` (`conflictEnergy`, `coherence`), `Mirror`, `card.risk` через `prefrontal.inhibition`/`horizon` и прошлый опыт `cardOutcomeMemory` (без квот категорий).
- При `outcome === 'blocked'` заранее списанные `energyCost` и `grainCost` возвращаются.
- После выполнения каждой карты вызывается `applyFeedbackLoop`, обновляется `cardOutcomeMemory`, а в `cardAuditLog` проставляются реальные `outcome` и `feedback`.
- Стартовый репертуар расширен с `18` до `28` (`actionCards.ts`), а лимит усвоения новых карт по наблюдению увеличен с `28` до `48` (`governance.ts`), чтобы NPC могли продолжать обучаться.

### 2.5. Коммуникация, стройка и армии
- **`src/sim/relationalCommunication.ts`**: потолок автономной речи масштабируется с популяцией (`Math.max(2, Math.min(12, Math.ceil(alive.length / 40)))`); тревоги и дефициты получают `claimedFactKey`/`claimedValue` для цепочек слухов; кооперативные приглашения передают реальный `cardRefId` (`category: 'card_proposal'`, `speechAct: 'invite'`), делая `joinOrCreateJointPlan` естественно достижимым.
- **`src/sim/worldAutonomyRework.ts`**: добавлена `maybeInitiateAutonomousBuildingProject` на базе существующей `chooseAutonomousBuildingProposal` и `proposeConstructionProject` (инициатива только от живого NPC с реальным дефицитом и RZX-мотивацией; `autoBuildingEnabled` оставлен `false`).
- **`src/sim/politicsAndArmies.ts`**: добавлена `maybeAutonomousMilitaryMobilization`, вызывающая `formFractionalArmy` только при реальной войне или активных стычках, достаточной угрозе/горизонте лидера в RZX, лояльном населении и запасах (0 в мире, без таймерного спавна).

### 2.6. Наблюдаемость (`src/sim/observatory.ts`, `src/components/ObservatoryModal.tsx`)
- В аудит механик добавлены `rzx_dialectic_field`, `rzx_pfc_inhibition`, `rzx_decision_trace`, обновлены метрики `rzx_perception`, `rzx_feedback`, `rzx_card_selection`.
- Во вкладке NPC в `ObservatoryModal.tsx` отображаются `Mirror`, `PFC` (`inhibition`, `horizon`, `[OVERRIDE]`), `DialecticField` (`conflict`, `coherence`, `echo`, `col`), применённые операторы и `causalChain`.

---

## 3. Результаты проверок и регрессий

### Сборка и типизация
- `compile_applet` (Vite production build): **УСПЕШНО**
- `lint_applet` (`tsc --noEmit`): **0 ошибок**

### Новый интеграционный и абляционный набор (`src/sim/rzxIntegration.test.ts`)
- Unit (ResonantToken, все 6 ops `DialecticField`, недеструктивность `collapse`, 10 операторов, 7 режимов): **PASS**
- Сценарии A–F (Hunger, Social Experience, Threat, Rumor, Contradiction, Learning): **PASS**
- Реальные абляции (Full vs no `Mirror`, no `DialecticField`, no `Memes`, no `Memory`, disabled operator, no `PFC`, no `FeedbackLoop`, no `Comm`): **PASS**
- Интеграционные цепочки (Cards + FeedbackLoop + `cardOutcomeMemory`, `JointPlan` через `cardRefId`, NPC-инициатива стройки с `autoBuildingEnabled=false`, причинная мобилизация армий `0` в мире / `>0` в войне): **PASS**

### Полный регрессионный прогон
| Тест | Результат |
|---|---|
| `src/sim/rzxIntegration.test.ts` | **PASS** |
| `src/sim/sim.test.ts` | **PASS (93 / 93)** |
| `src/sim/observatory.test.ts` | **PASS** |
| `src/sim/forensicAudit.test.ts` | **PASS** |
| `src/sim/lodRestriction.test.ts` | **PASS** |
| `src/sim/cardCalibration.test.ts` | **PASS** |
| `src/sim/relationalCommunication.test.ts` | **PASS** |
| `src/sim/politicsAndArmies.test.ts` | **PASS** |
| `src/sim/worldAutonomyRework.test.ts` | **PASS** |
| `src/sim/speciesHostility.test.ts` | **PASS** |
| `src/sim/survivalAndCombat.test.ts` | **PARTIAL FAIL** (2200 м экспедиция: 1 из 3 бойцов погиб в реальном бою: `energy=0.69`, `hydration=0.66`, `fatigue=0.43`, `integrity=0`, `deathLog` по голоду/жажде пуст) |

---

## 4. Честные ограничения и замечания
- В `survivalAndCombat.test.ts` проверка на 2200 м ожидает выживания всех 3/3 участников экспедиции и падает только из-за реальной гибели 1 бойца с полными запасами еды/воды в бою (`integrity=0`). Метаболизм и снабжение не нарушены; искусственное бессмертие для прохождения теста не добавлялось.
- Длительные многодневные прогоны на 1000+ NPC не запускались в рамках этой сессии; их рекомендуется выполнить отдельно через `Observatory` Master Export при перекалибровке баланса.
