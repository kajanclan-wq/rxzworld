# RZX_RUNTIME_EVIDENCE.md
# Протоколы и полные результаты живых диагностических прогонов

*Приложение №4 к [RZX_SCIENTIFIC_GRAND_AUDIT.md](./RZX_SCIENTIFIC_GRAND_AUDIT.md).*  
*Среда выполнения: Node.js v22.24.0, `npx tsx -e`, рабочая директория `/app/applet`, код без каких-либо модификаций. Все числа ниже сняты непосредственно из живого исполнения (`CONFIRMED`).*

---

## 1. Общие условия воспроизведения

- **Точка входа:** `createInitialWorld(seed)` и `stepWorld(state, dt)` из `./src/sim/world.ts`.
- **Метрики:** `computeWorldMetrics(state)` (`./src/sim/world.ts`) и `buildObservatorySnapshot(state)` (`./src/sim/observatory.ts`).
- **Сериализация:** `serializeWorld(state)` и `deserializeWorld(json)` (`./src/sim/world.ts`).
- **Ограничения наблюдения (§8):**
  - Внутренний счётчик `state.tick` инкрементируется не на каждом вызове `stepWorld`, а по внутреннему аккумулятору: при `dt=0.5` `150` вызовов дают `tick=26` (`Day 1, 09:00`), `300` вызовов — `tick=54` (`Day 1, 10:30`), `600` вызовов — `tick=108` (`Day 1, 13:30`).
  - Все прогоны охватывают первые 4–6 игровых часов (`Day 1`); многодневные процессы (смертность от старости, рождаемость, войны, смена эпох, дальние экспедиции) на этом окне не достигают фазы активации.

---

## 2. Эксперименты A (300 шагов) и D (600 шагов) — `seed=993013`, `dt=0.5`

| Параметр | `EXP_A_300` | `EXP_D_600` |
|---|---:|---:|
| Шагов `stepWorld(w, 0.5)` / `tick` / Игровое время | `300` / `54` / `Day 1, 10.5h` | `600` / `108` / `Day 1, 13.5h` |
| Время расчёта (`ms`) | `5 349` | `13 098` |
| Популяция (`alive` / `deaths`) | `67 / 0` | `67 / 0` |
| Ресурсы (`grain` / `timber` / `stone`) | `109 / 89 / 256` | `85 / 42 / 248` |
| `avgEnergy` / `avgTrust` / `politicalTension` | `0.812 / 0.479 / 0.512` | `0.752 / 0.468 / 0.599` |
| `cognitiveDivergence` / `rumorMutationRate` | `0.152 / 0.436` | `0.172 / 0.466` |
| `tradeDeliveries` / `activeExpeditions` / `outposts` / `migrations` | `12 / 14 / 0 / 0` | `20 / 14 / 1 / 0` |
| `normCount` / `npcActionCardsExecuted` / `neverUsedCards` (из 672) | `28 / 90 / 638` | `28 / 180 / 640` |
| `suppressedMechanics` / `anomalies` | `2` / `anom-dup-rumors`, `anom-low-card-coverage` | `2` / `anom-dup-rumors`, `anom-low-card-coverage` |
| `activeSkirmishCount` / `combatCasualties` / `arrests` | `1 / 0 / 0` | `18 / 0 / 0` |
| `integratedBehavior`: `weakened` / `bleeding` / `unconscious` / `combatIncidents` | `14 / 1 / 0 / 0` | `45 / 18 / 0 / 12` |
| `socialNetwork`: `knownLinks` / `memEntries` / `intros` / `achievements` / `dialogueEvents` | `1 / 2 / 1 / 0 / 0` | `5 / 21 / 7 / 0 / 0` |
| `intentSearch`: `searchesStarted` / `resolved` / `inquiriesAnswered` / `rumorInf` / `spatialMem` / `personMem` | `0 / 0 / 116 / 116 / 916 / 518` | `0 / 0 / 255 / 255 / 991 / 556` |
| Память (`memories`) / Отношения (`relations`) / Пересмотры `SharedIntent` / Активных `mirror` | `1 734 / 1 504 / 69 / 66` | `2 184 / 1 688 / 102 / 67` |
| Режимы RZX | `translogical: 65`, `entangled-silence: 1`, `quantum-resonance: 1` | `translogical: 66`, `entangled-silence: 1` |
| Активные действия (`tasks`) | `converse: 17`, `observe: 16`, `patrol: 11`, `withdraw: 11`, `pilot-transport: 7`, `deliver: 3`, `forage: 1`, `draw-water: 1` | `withdraw: 18`, `observe: 17`, `deliver: 11`, `patrol: 8`, `converse: 5`, `haul: 4`, `seek-shelter: 2`, `forage: 1`, `migrate: 1` |

### Дополнительный срез `EXP_D_600` (HESOL, DialecticField, SocialEpistemics, RelationalComm)

- **HESOL (67/67 NPC):** `totalReactionsTriggered = 704`, `totalReappraisals = 3`, `avgContradictionLevel = 0.160`.
  - `dominantReaction`: `joy (36)`, `null (12)`, `pleasure (6)`, `fear (5)`, `frustration (3)`, `pride (2)`, `inspiration (1)`, `envy_with_admiration (1)`, `warmth (1)`.
  - `dominantEnduringState`: `belonging (49)`, `pride (8)`, `attachment (7)`, `prolonged_anxiety (3)`.
- **DialecticField (67/67 NPC):** `avgConflictEnergy = 0.950`, `avgCoherence = 0.155`, `avgModifiersPerNpc = 21.5`.
  - В `subjects[0].rzx.dialecticField` зафиксировано: `coherence = 0.114`, `conflictEnergy = 1.0`, `lastOperatorsApplied = [DEPTH (threat=1.00>0.55), NOISE (noise/contradiction=0.79)]`, и одновременное присутствие `hesol-pos-pleasure` (`magnitude=0.24, polarityShift=+0.08`) и `hesol-neg-pleasure` (`magnitude=0.184, polarityShift=-0.09`).
- **SocialEpistemics (`w.socialEpistemics`):** `judges = 9`, `casesOpened = 1`, `verdictsAcquitted = 1`, `verdictsGuilty = 0`, `claimsCreated = 1`, `evidence = 0`, `friendshipActions = 18`, `collectivePanicEpisodes = 4`, `liesExposed = 0`, `verificationsPerformed = 0`, `corruptDecisions = 0`, `wrongfulVerdicts = 0`, `traditionsLearned = 0`, `fearImprintsCreated = 0`.
- **RelationalComm (`w.relationalComm`):** `messages = 260`, `reports = 360`, `worldEvents = 0`.

---

## 3. Эксперимент B — 7-факторная абляция (`seed=993013`, 150 шагов, `dt=0.5`, `tick=26`)

| Конфигурация | `ms` | Живых | Зерно | Древ. | `avgEnergy` | `avgTrust` | `cogDiv` | `rumorMut` | `polTens` | Торг. | Эксп. | Норм | Карт | Неисп. карт | `weakened` | `inquiriesAns` | `spatialMem` | Доля `translogical` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `B1_FULL` | 2092 | 64 | 172 | 145 | 0.809 | 0.481 | 0.153 | 0.295 | 0.527 | 8 | 12 | 20 | 40 | 644 | 14 | 19 | 800 | `47/64 (73.4%)` |
| `B2_NO_RZX` | 1617 | 64 | 162 | 169 | 0.819 | 0.480 | 0.172 | 0.132 | 0.531 | 7 | 14 | 21 | 40 | 639 | 12 | 0 | 812 | `7/64 (10.9%)` |
| `B3_NO_MEMORY` | 1694 | 64 | 158 | 150 | 0.808 | 0.481 | 0.124 | 0.000 | 0.528 | 7 | 12 | 12 | 40 | 645 | 14 | 0 | 780 | `50/64 (78.1%)` |
| `B4_NO_HESOL` | 1666 | 64 | 162 | 153 | 0.799 | 0.483 | 0.131 | 0.267 | 0.527 | 7 | 13 | 21 | 40 | 641 | 13 | 17 | 804 | `50/64 (78.1%)` |
| `B5_NO_INTEGRATED` | 1434 | 63 | 146 | 153 | 0.803 | 0.482 | 0.136 | 0.234 | 0.526 | 7 | 13 | 22 | 40 | 645 | 0 | 22 | 808 | `43/63 (68.3%)` |
| `B6_NO_INFO_LOCALITY` | 1654 | 63 | 153 | 156 | 0.806 | 0.481 | 0.140 | 0.136 | 0.526 | 8 | 13 | 21 | 40 | 642 | 15 | 0 | 780 | `57/63 (90.5%)` |
| `B7_NO_PFC` | 1488 | 64 | 175 | 157 | 0.806 | 0.481 | 0.143 | 0.380 | 0.527 | 7 | 11 | 20 | 40 | 643 | 15 | 17 | 792 | `48/64 (75.0%)` |

---

## 4. Эксперимент C — Мульти-сид чувствительность (`seeds = [101, 202, 303]`, 150 шагов, `dt=0.5`, `tick=26`)

| Метрика | `seed=101` | `seed=202` | `seed=303` |
|---|---:|---:|---:|
| Живых / Хабов / Фракций | `67 / 8 / 2` | `65 / 8 / 2` | `64 / 8 / 2` |
| Зерно / Древесина / Камень / Инструменты | `— / — / — / —` *(часть усечена буфером)* | `165 / 154 / 272 / 146` | `147 / 142 / 280 / 143` |
| `avgEnergy` / `avgTrust` / `cognitiveDivergence` | `—` | `0.795 / 0.485 / 0.153` | `0.819 / 0.479 / 0.136` |
| `rumorMutationRate` / `politicalTension` | `—` | `0.228 / 0.530` | `0.310 / 0.523` |
| `activeExpeditions` (все `short`) / `tradeDeliveries` | `—` | `12 (13 short) / 8` | `14 (14 short) / 7` |
| `normCount` / `topInfluence` / `guardsCount` | `— / 1.45 / 11` | `22 / 2.35 / 11` | `19 / 2.40 / 11` |
| `npcActionCardsExecuted` / `neverUsedCards` (из 672) | `40 / 638` | `40 / 643` | `40 / 643` |
| `inquiriesAnswered` / `spatialMem` / `personMem` | `19 / 876 / 502` | `25 / 768 / 479` | `34 / 776 / 476` |
| `weakened` / `revs` (`SharedIntent`) / `rels` | `9 / 68 / 1 151` | `17 / 50 / 1 113` | `10 / 57 / 1 076` |
| Режим `translogical` | `46 / 67 (68.7%)` | `45 / 65 (69.2%)` | `43 / 64 (67.2%)` |

*(Честное примечание по `seed=101`: начало строки `SEED_101` было усечено 20-килобайтным буфером stdout при пакетном выводе, поэтому нечитаемые поля честно помечены `—` и не додумывались.)*

---

## 5. Проверка детерминизма `DET_60` и динамики роста сериализации

- **Протокол `DET_60`:** два независимых вызова `createInitialWorld(993013)` + `60` шагов `stepWorld(w, 0.5)`, побайтовое сравнение всех ключей `JSON.parse(serializeWorld(w))`.
- **Результат (`CONFIRMED`):**
  - **Идентичны побитово:** `subjects`, `hubs`, `factions`, `expeditions`, `roads`, `socialEpistemics`, `worldAutonomy`, `cargoOwnership`, `settlementEconomy`, `__rzxPredictiveIntegration`, `ablation`, `logs`, `tick` и все игровые сущности.
  - **Различаются ровно 7 ключей — и исключительно в полях wall-clock телеметрии:**
    1. `worldEcology.lastEcologyMs` (`1.356` vs `1.246`)
    2. `physicalEconomy.telemetry.lastStepMs` (`1.097` vs `1.112`)
    3. `politicsAndArmies.telemetry.lastStepMs` (`2.058` vs `0.175`)
    4. `relationalComm.cpuMsTotal` (`58.91` vs `35.77`) & `lastTickCpuMs`
    5. `eraState.cpuMsTotal` (`1.04` vs `0.58`) & `lastTickCpuMs`
    6. `freqLab.telemetry.history` (семплируется по `Date.now()`: `[tick: 2, ts: ...720]` vs `[tick: 4, ts: ...848]`)
    7. `__predictiveCognition.costMsSum` (`11.03` vs `4.85`)
- **Рост `serializeWorld(w)` (`CONFIRMED`):**
  - 60 шагов × `dt=0.25` (`tick=10`, 56 NPC): **`3 843 821` байт (`3.84 МБ`)**; `deserializeWorld` валиден.
  - 180 шагов × `dt=0.25`: **`8 386 979` байт (`8.39 МБ`)**.
  - 600 шагов × `dt=0.5` (`tick=108`, 67 NPC): **`14 662 808` байт (`14.66 МБ`)**.
- **Grep по не-тестовым файлам `src/sim/` на `Math.random`:** обнаружено ровно **1 вхождение** — `src/sim/frequencyLab.ts:1393` (только для генерации ID записи эксперимента `exp-${Date.now()}-${Math.floor(Math.random()*1000)}`, не влияет на симуляцию).
