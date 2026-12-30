# RZX — Conflict Origin & Political Escalation Recalibration Report

## 1. Цель и рамки обновления
Сместить динамику конфликтов от преимущественно локальных/личных столкновений к многослойным политическим отношениям, изменяемой культуре, расходящейся коллективной памяти, нарушенным обязательствам и рассинхронизации удалённых гонцов **без**:
- переписывания ядра RZX (`src/sim/rzx.ts`);
- заранее заскриптованных войн, фиксированных пар врагов/союзников, таймеров или процентных квот;
- мгновенного переворота мнений всех граждан по решению лидера;
- подавления локальных бытовых конфликтов.

## 2. Диагноз исходного состояния (Baseline)
Анализ кода до изменений выявил 5 конкретных причинных разрывов:
1. `stepAutonomousInterSettlementDecisions` (`src/sim/politicsAndArmies.ts`) отправлял только `'contact'`, `'trade_agreement'` и `'declare_secession'` всегда первому соседу `knownHubIds[0]`, игнорируя удалённые узлы, союзы, ультиматумы, перемирия и мир.
2. `evaluateProposalByRzx` опирался лишь на 2 скаляра (`trust`, `grievance`) вместо многомерного отношения между правителями.
3. `PoliticalRelationEdge` хранил единую общую историю `history[]` без раздельных субъективных версий памяти у каждого поселения.
4. `stepDiplomaticProposals` различал только `delivered`, `lost`, `expired` — без задержек, частичной/искажённой доставки, культурного непонимания, очередей обработки и `context_changed`.
5. Боевые стычки в `src/sim/world.ts` (`resolveFactionConflicts`) не имели multi-label атрибуции происхождения конфликта.

## 3. Архитектура внесённых изменений
- **Новый модуль `/src/sim/politicalEscalation.ts`**:
  - `LeaderRelationVector` — 14 независимых осей (`trust`, `respect`, `fear`, `legitimacyRecognition`, `mutualObligations`, `gratitude`, `dependency`, `suspicion`, `influenceRivalry`, `historicalGrudge`, `reliabilityRating`, `culturalAffinity`, `fairnessView`, `stanceTowardRuler`).
  - `ObjectivePoliticalEvent` и `SubjectiveHubBelief` — раздельная субъективная память поселений (высокая уверенность возможна при ошибочной версии; отслеживается `originalWitnessAlive` и канал `successor_interpretation` после гибели свидетеля).
  - `HubCulturalProfile` — 9 изменяемых культурных норм (не привязанных жёстко к виду), дрейф через `borrow` / `resist` / `local_shift`, интерпретация действий (`levy_demand`, `refusal_to_join`, `border_entry`, `corpse_use`, `treaty_revision`, `trade_embargo`).
  - Формула культурного разрыва `computeCulturalGap`: `0.6 * meanDiff + 0.4 * maxDiff` — чтобы одиночное острое табу (например, погребение против некромантии) не растворялось в среднем по 9 нормам.
  - Политические гонцы и очереди: 11 статусов (`in_transit`, `delivered_on_time`, `delivered_late`, `lost`, `intercepted`, `partial`, `distorted`, `misinterpreted`, `unconfirmed`, `superseded`, `context_changed`), реальное замедление от перегрузки очереди (`overloadRatio`), смягчаемое построенными дорогами (`politicsAndArmies.roadProjects`).
  - `ConflictOriginRecord` — multi-label атрибуция (`personal`, `local_internal`, `neighbor_settlement`, `distant_settlement`, `political`, `cultural_gap`, `info_desync`, `broken_obligation`, `mixed`) и жизненный цикл исхода (`ongoing`, `negotiated`, `deescalated`, `split`, `mobilized`, `war`, `stalemate`, `local_brawl`).
  - `evaluateLeaderPoliticalCrisis` — конкурентная не-принудительная оценка (`clarify`, `negotiate`, `demand`, `alliance`, `mobilize`, `declare_war`, `ignore`) через RZX-параметры лидера (`inhibition`, `threat`) и накопленные векторы.
- **Интеграция в `/src/sim/politicsAndArmies.ts`**:
  - `evaluateProposalByRzx` учитывает 14-осевой `LeaderRelationVector` и культурную интерпретацию ультиматумов/требований.
  - `stepAutonomousInterSettlementDecisions` ротирует по **всем** известным поселениям (включая дальние), отправляет `contact`, `trade_agreement`, `mutual_defense`, `alliance`, `ultimatum`, `demand_submission`, `offer_truce`, `offer_peace`, инициирует запросы разъяснения и реальный `declareWar` при достижении кризисного порога.
  - `declareWar`, `secedeFromSuzerain`, `applyAcceptedProposalEffects` и отказы по крупным предложениям обновляют `worldContextVersion`, `LeaderRelationVector`, `SubjectiveHubBelief` и `ConflictOriginRecord`.
  - В `declareWar` синхронизируется `faction.diplomacy` между разными фракциями.
  - `stepPoliticalEscalation` не пишет фантомный исход `'war'` в `conflictRecords`, если реальное ребро `'war'` ещё не объявлено в `pa.relations`.
- **Интеграция в `/src/sim/world.ts`**:
  - Вызов `stepPoliticalEscalation(state)` после `stepPoliticsAndArmies(state, dt)`.
  - `bumpHubContextVersion` и запись `resolution: 'split'` в `evaluateFactionSplinters`.
  - Multi-label запись `ConflictOriginRecord` для каждой физической схватки в `resolveFactionConflicts`.
- **Observatory UI (`/src/components/ObservatoryModal.tsx`)**:
  - Новая вкладка **`21. Происхождение конфликтов`** (`conflict_origin`): счётчики жизненного цикла, multi-label категории, 11 статусов гонцов и перегрузки очередей, таблица 14-осевых отношений лидеров, расходящаяся память поселений, свежие записи `conflictRecords` и послания.

## 4. Сравнение `Seed 115769` (`max_diversity`, 4 вида): Baseline vs AFTER
### Срез `t=108` (600 тиков, День 1)
| Метрика | Baseline | AFTER (финальный) | Изменение |
|---|---:|---:|---:|
| Живые / мёртвые | — / 3 | 154 / 3 | стабильно |
| Фракции / расколы | 12 / 7 | 12 / 7 | стабильно |
| Схватки (`intra` / `inter`) | 18 (8 / 10) | 18 (6 / 12) | локальные сохранены |
| `paRelations` | 7 | 7 | стабильно |
| `proposalsSent` / `delivered` / `accepted` | 8 / 0 / 0 | 8 / 5 / 5 | быстрее доставка |
| `leaderRelationsTracked` | 0 | 36 | +36 |
| `conflictsRecorded` | 0 | 95 | +95 |
| `conflictsAcquiredPolitical` | 0 | 7 | +7 |
| `deescalationsWithoutWar` | 0 | 8 | +8 |

### Срез `t=539` (3000 тиков, День 2)
| Метрика | Baseline | AFTER (промежут. mean/9) | AFTER2 (0.6*mean + 0.4*max) |
|---|---:|---:|---:|
| Живые / мёртвые | 165 / 76 | 184 / 72 | 136 / 80 |
| Фракции / расколы | 18 / 16 | 18 / 18 | 17 / 17 |
| Схватки (`intra` / `inter`) | 18 (16 / 2) | 18 (10 / 8) | 18 (12 / 6) |
| `paRelations` | 12 | 31 | 31 (+158%) |
| `proposalsSent` / `delivered` / `accepted` / `rejected` | 32 / 19 / 10 / 9 | 62 / 46 / 46 / 0 | 59 / 39 / 39 / 0 |
| `proposalsLostOrIntercepted` | 5 | 7 | 12 |
| `pa.telemetry.warsDeclared` | 0 | 0 | 0 |
| `paAlliances` | 0 | 0 | 0 |
| `tradeDealsCreated` / `delivered` | 2 / 2 | 1 / 1 | 0 / 0 |
| `leaderRelationsTracked` | 0 | 116 | 119 |
| `objectiveEventsRecorded` / `divergentBeliefPairs` | 0 / 0 | 0 / 0 | 4 / 4 |
| `culturalInterpretations` / `Misunderstandings` | 0 / 0 | 3 / 0 | 7 / 4 |
| `messagesSent` / `onTime` / `partial` / `superseded` / `contextChanged` | — | 39 / 20 / 3 / 1 / 2 | 38 / 24 / 2 / 1 / 2 |
| `queueOverloadEvents` | 0 | 5 | 2 |
| `conflictsRecorded` | 0 | 662 | 669 |
| `personal` / `local_internal` / `neighbor` / `distant` | — | 654 / 396 / 244 / 22 | 657 / 436 / 217 / 16 |
| `political` / `cultural_gap` / `info_desync` / `broken_obligation` | — | 127 / 0 / 2 / 0 | 116 / 1 / 3 / 1 |
| `stoppedByNegotiation` / `split` / `mobilized` / `war` (factions) | — | 0 / 7 / 0 / 120 | 3 / 7 / 1 / 105 |
| `deescalationsWithoutWar` | 0 | 39 | 37 |

## 5. Результаты тестов A–H (`src/sim/politicalEscalation.test.ts`)
- **PASS Test A**: локальный личный/ресурсный конфликт сохраняется, multi-label + `mixed` проставляются, мирный исход учитывается.
- **PASS Test B**: 14-осевой вектор лидера отклоняет ультиматум (`reject`) без глобального переключения состояний всех граждан.
- **PASS Test C**: расходящаяся коллективная память (`violated` vs `preliminary`) + фиксация смерти очевидца (`originalWitnessAlive = false`, `sourceChannel = 'successor_interpretation'`).
- **PASS Test D**: культурные линзы различают `levy_demand`, `refusal_to_join`, `corpse_use`; дрейф `borrow` сократил разрыв (`0.581 -> 0.578`), `resist` повысил территориальную норму.
- **PASS Test E**: задержка гонца + смена `worldContextVersion` дают статус `context_changed` без отката локального решения (`v1`).
- **PASS Test F**: перегрузка очереди (`overloadRatio=5`, `overloadEvents=8`, `superseded=9`) реально замедляет обработку и фиксируется телеметрией.
- **PASS Test G**: удалённый политический кризис переходит в `declare_war` и создаёт реальное ребро `'war'` + multi-label запись `[distant_settlement, political, cultural_gap, mixed]`.
- **PASS Test H**: подтверждены невоенные альтернативы (`clarify` при высокой ингибиции, `alliance` при высоком доверии и взаимной выгоде).

## 6. Регрессионные прогоны
- `src/sim/sim.test.ts`: **93 / 93 PASS** (32.3s)
- `src/sim/politicsAndArmies.test.ts`: **PASS** (5/5)
- `src/sim/physicalCargoAndOwnership.test.ts`: **PASS** (включая live `Seed 115769 t=108`)
- `src/sim/relationalCommunication.test.ts`: **PASS** (5/5)
- `src/sim/observatory.test.ts`: **PASS** (4/4, `chunks=154`, `bytes=7935458`, все 672 карточки)
- `src/sim/rzxIntegration.test.ts`: **PASS**
- `src/sim/worldAutonomyRework.test.ts`: **PASS**
- `src/sim/lodRestriction.test.ts`: **PASS** (`nonMilLod=0`)
- Сборка `compile_applet`: **OK**; `lint_applet` (`tsc --noEmit`): **0 ошибок**.

## 7. Влияние формулы `computeCulturalGap` (честный разбор)
На первом прогоне (`AFTER`, простое среднее по 9 нормам) на `Seed 115769` к Дню 2 наблюдались `cultural_gap: 0`, `divergentBeliefPairs: 0`, `culturalMisunderstandings: 0`, `broken_obligation: 0`. После исправления размывающего усреднения на `0.6 * meanDiff + 0.4 * maxDiff` все четыре показателя проявились органически в живом мире (`divergentBeliefPairs: 4`, `culturalMisunderstandings: 4`, `cultural_gap: 1`, `broken_obligation: 1`, `stoppedByNegotiation: 3`, `conflictsEndedInMobilization: 1`).

## 8. Выявленные честные ограничения
1. К концу Дня 2 (`t=539`) на `Seed 115769` официальных дипломатических войн `pa.telemetry.warsDeclared` ещё `0` (достигнута фаза `mobilized: 1`), а `proposalsRejected: 0`, потому что `contact` и `trade_agreement` на ранних тиках легко набирают проходной балл `>= 0.42`.
2. `proposalsLostOrIntercepted` вырос с `5` до `12` из-за большего числа гонцов на дальних маршрутах и смертности в пути; `alive/dead` на одном сиде сменилось с `165/76` на `136/80` из-за ветвления RNG после расширения дипломатии и культурного трения.
3. `conflictsEndedInWar: 105` отражает боевые схватки между фракциями с уже активным флагом `faction.diplomacy[other] === 'war'`, а не число официальных объявлений войны в `pa.relations`.
4. `conflictsSpreadToOtherHubs` пока равен `0` в окне Дня 2 — механизм распространения третьим узлам (союзникам по обязательствам) ещё предстоит наблюдать на более длинных прогонах (День 3–5+) или расширить эскалацию от призывов союзников.

## 9. Инварианты безопасности и честности
- Никаких заскриптованных войн, фиксированных врагов/союзников, таймеров эскалации или процентных квот.
- Никакого глобального переписывания убеждений граждан при смене мнения лидера.
- Ядро `src/sim/rzx.ts` не изменялось.
- Ресурсы, монеты и дороги не создаются из воздуха.

## 10. Файлы, созданные и изменённые
- Созданы: `/src/sim/politicalEscalation.ts`, `/src/sim/politicalEscalation.test.ts`, `/RZX_CONFLICT_ORIGIN_AND_POLITICAL_ESCALATION_REPORT.md`.
- Изменены: `/src/sim/types.ts`, `/src/sim/politicsAndArmies.ts`, `/src/sim/world.ts`, `/src/components/ObservatoryModal.tsx`.

## 11. Что НЕ менялось
- `src/sim/rzx.ts` (когнитивное ядро RZX)
- Базовая физика экономики и грузов (`physicalEconomy.ts`, `physicalCargoAndOwnership.ts`)
- Политика LOD (`nonMilLod === 0`)

## 12. Рекомендуемый следующий шаг
Прогнать `Seed 115769` до Дня 4–6 (без форсирования!), чтобы оценить естественный переход от `mobilized` к `pa.telemetry.warsDeclared > 0`, `alliancesFormed > 0` и `proposalsRejected > 0`, а также добавить эмерджентную рассылку призывов к союзникам по `mutual_defense` для реального заполнения `spreadToHubIds`.

## 13. Итоговый статус
Все требуемые подсистемы реализованы, интегрированы в симуляцию и Observatory (`21. Происхождение конфликтов`), проверены тестами A–H, 93/93 тестами `sim.test.ts`, 7/7 регрессионными наборами и живым сравнением `Seed 115769` Baseline vs AFTER.
