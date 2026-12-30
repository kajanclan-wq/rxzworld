# RZX — PHASE A FORENSIC DIAGNOSTIC AUDIT
## Predictive Motivation, Autonomous Task Management & Physical World Integration

**Дата:** 2026-12-30  
**Режим прохода:** строго **диагностический** (Phase A — **0 изменений** в исходном коде `src/`).  
**Базовые прогоны:** `Seed 115769` (`tick=200`, `alive=86`), `Seed 115769` & `Seed 4201` (`tick=28`, `alive=69/70`).

---

## 1. Карта фактического runtime-порядка выполнения (`src/sim/world.ts`)

```text
stepWorld(state, dt)
  ├─ [4923..5057] Carts & River Barges (physics + auto-load at hubs; snaps driver.pos = cart.pos)
  ├─ [5060..5139] Envoys & Road Repairs (physical walking; consumes pack at arrival)
  ├─ [5181..5524] Subject Physics, Metabolism & Movement
  │     ├─ [5354] moveSpeed = speed * energy * fatigue * (msg?1.38:1) * expPace(4.5/6.5/8.5)
  │     ├─ [5369..5486] dwell-expiry actions: forage/timber/stone/draw-water/craft-tools/trade-fair/build/rest
  │     └─ [5508] haul/deliver picks destination by (hash + tick) % hubs.length
  ├─ [5645..5766] Staggered RZX Cognition Loop
  │     ├─ [5682/5712] buildStimulusForSubject()  <-- OMNISCIENT nearestOther BUG (no visRange guard!)
  │     ├─ [5684] stepRzxPartial()
  │     └─ [5715] stepRzxCognition(..., coEvolution)
  ├─ [5903..6077] stepExpeditionLogistics()  <-- hunting +6 meat teleport & free cart spawn on founding
  ├─ [6386] stepPhysicalEconomy()
  ├─ [6387] stepPhysicalFoodProcessing()
  ├─ [6388] stepSettlementEconomy()  <-- directly mutates actor.pos (dt*5.0), bypasses speed/weight controller
  ├─ [6389] stepConstructionAndSkills()  <-- ignores ruined buildings, instant hub-timber repair
  ├─ [6390] stepMaterialCulture()  <-- stepTradeDeliveries never assigns a carrier
  ├─ [6392] stepWorldAutonomyRework()  <-- separate parallel repairOrMaintainBuilding() path
  ├─ [6394] stepPhysicalCargoAndOwnership()  <-- dropped cargos, memory return, theft
  ├─ [6397] stepPoliticsAndArmies() / stepPoliticalEscalation()
  ├─ [6399] stepSocialEpistemicsJustice()
  ├─ [6400] stepPredictiveCognition()  <-- RUNS LAST (1-cycle lag behind RZX & cards!)
  ├─ [6402] stepRelationalCommunication()
  └─ [6405] stepEraIntegration()
```

---

## 2. Статус подсистем и разрывов (Разделы 1–12 Master Prompt)

| Область | Статус | Фактический модуль / строки | Диагностированный разрыв / первопричина |
|---|---|---|---|
| **RZX Core + Co-Evolution** | `VERIFIED` | `rzx.ts`, `rzxCoEvolution.ts`, `governance.ts` | Работает как центральный мозг, но не получает свежий `stepPredictiveCognition` до следующего цикла (`world.ts:6400`). |
| **Predictive Motivation (Desirability × Confidence)** | `PARTIALLY VERIFIED` | `predictiveCognition.ts:761-768, 846` | Сворачивает прогноз в **один скаляр `netUtilityForRzx`**. Нет двух независимых осей (`Desirability`, `Confidence`) и нет 4 поведенческих направлений (support / provoke / withdraw / dissuade) с социальной передачей через восприятие. |
| **Perception / Subject Knowledge** | `PARTIALLY VERIFIED` | `world.ts:4538-4546, 4598`, `predictiveCognition.ts:508-615` | `SubjectiveWorldModel` честный, **НО `buildStimulusForSubject` (`world.ts:4538-4546`) выбирает `nearestOther` без фильтра `d <= visRange` (`nearestDist = 999`)**, читает его `aggression`, `talkPulse`, `factionId` и считает `otherNearby` по всему миру (`world.ts:4598`). |
| **Predictive Movement & Speed** | `PARTIALLY VERIFIED` | `world.ts:5341-5361` | Нет влияния переносимого веса на скорость/выносливость; нет динамического выбора скорости от срочности/угрозы/желательности/уверенности; только бинарный `carriedMessageIds > 0 ? 1.38 : 1` и жёсткий `expPace (4.5/6.5/8.5)`. |
| **Task Continuity (прерванные намерения)** | `NOT IMPLEMENTED` | `types.ts:184`, `world.ts:5727` | За `tick=200` зафиксировано **`1523` переключений `sharedIntent.actionKind`**; нет стека приостановленных намерений, причины прерывания, истории приоритетов и возврата после отвлечения. |
| **Physical Cargo & Logistics** | `PARTIALLY VERIFIED` | `physicalCargoAndOwnership.ts`, `materialCulture.ts:555-642`, `world.ts:4980-5006, 5957-5958, 6040-6052` | (a) `stepTradeDeliveries` (`materialCulture.ts:624-642`) не назначает перевозчика — `in_transit` сделки зависают, пока продавец и покупатель случайно не окажутся в `<=28м`; (b) `world.ts:4980-4996` авто-грузит обоз из склада и привязывает `driver.pos = cart.pos`; (c) `world.ts:5957-5958` телепортирует `+6 trophyMeat` в `originHub` при прибытии охотников к цели; (d) `world.ts:6040-6052` спавнит бесплатную телегу с грузом `{grain:6, timber:4, water:2}` при основании аванпоста; (e) `governance.ts:2193` `cart-prank` использует fallback `?? state.carts[0]` по всей карте. |
| **Physical Actions (присутствие & прогресс)** | `PARTIALLY VERIFIED` | `world.ts:5402-5486`, `settlementEconomy.ts:1487-1507` | (a) `world.ts:5402` `draw-water` добавляет воду прямо в хаб без переноса; (b) `world.ts:5406` `craft-tools` создаёт инструменты в обход `executeUnifiedCraftingProcess`; (c) `world.ts:5465-5478` `build` чинит все дороги хаба без похода к ним; (d) `settlementEconomy.ts:1495` двигает `actor.pos` напрямую (`dt*5.0`) в обход физики `world.ts`; (e) `settlementEconomy.ts:1481` обходит единый DSL крафта (циклическая граница импорта). |
| **Construction & Ruin Repair** | `PARTIALLY VERIFIED` | `settlementEconomy.ts:1506`, `programmableSkills.ts:832-861`, `worldAutonomyRework.ts:1144-1176` | (a) `settlementEconomy.ts:1506` умножает один абстрактный счётчик (`dt*(1.2 + workerCount*0.45)`) вместо координации ролей/позиций; (b) **Два рассинхронизированных состояния руин:** `worldAutonomyRework.ts:1144` помечает здания `ruined`, а `programmableSkills.ts:832` делает `continue` (не ремонтирует руины и показывает `ruinedBuildings: 0` при 2 реальных руинах в `se.projects`!). |
| **Temporal Occupancy (сон, очереди)** | `PARTIALLY VERIFIED` | `programmableSkills.ts:863-891`, `world.ts:5484` | `world.ts:5484` `rest` восстанавливает `0.35 fatigue` на месте без кровати. В `programmableSkills.ts:882` сон срабатывает только если NPC сам случайно оказался в `<=32м` от дома (`sleepSessions = 0` на `tick=200` и `t=260`). Нет модели очереди с оценкой времени ожидания/ухода. |
| **Need Acquisition Strategy** | `NOT IMPLEMENTED` | `settlementEconomy.ts:678-710`, `physicalCargoAndOwnership.ts:819` | Нет единого выбора и переоценки стратегии `free → buy → craft → steal → force` через RZX (есть только разрозненные эвристики кражи в двух модулях). |
| **Expedition Range** | `PARTIALLY VERIFIED` | `factionEcology.ts:89-107`, `world.ts:5347-5353` | Радиусы завышены: `undead: 4600`, `orc: 3400`, `human: 2100`, `elf: 1050` (с множителем `courier=1.4` до **`6440м`**) при расстояниях между базовыми хабами всего **`22..146м`**; `expPace` ускоряет отряды в `4.5× / 6.5× / 8.5×`. |

---

## 3. Таблица фактических параметров (Аудит 1.3)

| Параметр | Фактическое значение | Файл и строка | Эффект / замечание |
|---|---|---|---|
| `VISION_DAY_RADIUS` | `56 м` | `src/sim/world.ts:211` | >2.5× минимального расстояния между хабами (`22м`), создаёт сильную локальную проницаемость. |
| `VISION_NIGHT_RADIUS` | `24 м` | `src/sim/world.ts:212` | Срезает зрение ночью, но не ограничивает `nearestOther` в `buildStimulusForSubject`. |
| `HEARING_RADIUS` | `16 м` | `src/sim/world.ts:210` | Относительно сбалансирован для локальной речи. |
| `watchtower.visionRadius` | `190..300 м` | `src/sim/worldEntities.ts:206, 761, 913` | Покрывает всю центральную долину целиком (`hubDistMax=146м`). |
| `corpse_recovery` scan radius | `220 м` | `src/sim/world.ts:5946` | ~4× дневного зрения. |
| `cart-prank` search radius | `160 м` + fallback `carts[0]` | `src/sim/governance.ts:2193` | При отсутствии телеги рядом телепортирует/сдвигает случайную первую телегу карты. |
| `cargoMemory` return trigger | `<= 160 м` | `src/sim/physicalCargoAndOwnership.ts:1174` | Возвращается по памяти на 160м, но на `tick=200` `recovered=0` из `106 dropped`. |
| `trade` direct handoff dist | `<= 28 м` | `src/sim/materialCulture.ts:556, 637` | При `>28м` ставит `in_transit`, но **без назначения перевозчика**. |
| `FACTION_BASE_EXPEDITION_RANGE` | `undead:4600, orc:3400, human:2100, elf:1050` | `src/sim/factionEcology.ts:89-94` | Умножается на `0.55..1.40` (до `6440м`!). |
| `expPace` (скорость каравана) | `4.5 / 6.5 / 8.5×` | `src/sim/world.ts:5347-5353` | Компенсирует огромные радиусы искусственным ускорением движения. |
| `movement` weight factor | отсутствует (`1.0`) | `src/sim/world.ts:5354` | Переносимый вес вообще не влияет на скорость движения и расход энергии. |
| `construction` multi-worker | `dt * (1.2 + workers * 0.45)` | `src/sim/settlementEconomy.ts:1506` | Линейный множитель одного абстрактного счётчика. |
| `settlementEconomy` direct step | `dt * 5.0` | `src/sim/settlementEconomy.ts:1494` | Прямое движение `actor.pos` в обход основного контроллера. |
| `predictive` utility shift | `netUtilityForRzx * 0.28` | `src/sim/predictiveCognition.ts:846` | Смешивает желательность и уверенность в одном числе. |
| `fact.staleness` decay | `age / 180` | `src/sim/predictiveCognition.ts:516` | Переходит в `stale` при `>0.72` (~130 тиков). |
| `sleep` trigger radius | `<= 32 м`, `fatigue > 0.55 || night` | `src/sim/programmableSkills.ts:882` | Нет активной навигации уставшего NPC к кровати. |

---

## 4. Живые базовые метрики (`Seed 115769`, `tick=200`)

| Метрика | Значение на baseline | Интерпретация |
|---|---:|---|
| `alive` | `86` | Живая популяция с 8 хабами (`hubDistRange = [22, 146 м]`). |
| `intentSwitches` | `1523` | ~18 переключений `actionKind` на NPC без стека сохранения прерванных задач. |
| `omniLeaks` (central valley) | `0 / 14962` (`maxNearestDist=37м`) | В тесной долине соседи в `<=37м`, **латентная дыра `world.ts:4538` открывается на дальних одиночках (`crossFacPct=20.56%`)**. |
| `predictive` | `429` прогнозов / `2017` веток / `174` оценено / `362` ошибок | Контур работает, но не разделяет `Desirability` и `Confidence` и запаздывает на 1 цикл. |
| `trades` (NPC↔NPC) | `total=0, inTransit=0, completed=0` | Автономная торговля предметами фактически не запускается. |
| `cargo` | `dropped=106, stolen=15, recovered=0` | Грузы массово сбрасываются и иногда крадутся, но ни разу не возвращаются владельцами. |
| `economy` | `harvested=168.6, delivered=160.4, freeProd=0, batches=47, eaten=15` | Физическая экономика зерна/еды работает стабильно без бесплатного производства. |
| `construction & occupancy` | `projects=41, completed=22, occupied=36, sleep=0, repairs=0` | При наличии **2 реальных `ruined`** зданий (`granary`, `forest_camp`) `cs.telemetry.ruinedBuildings` показывает `0`! |
| `expeditions` | `1 traveling (colonization, medium, 943м)` | В 6.5× дальше максимального расстояния между базовыми хабами (`146м`). |

---

## 5. Рекомендуемый порядок реализации (Phase B → Phase K)

1. **P0 (Критические баги без риска регрессии):**
   - Убрать `omniLeak` в `world.ts:4538-4546` & `4598` (строго `d <= visRange`).
   - Убрать `?? state.carts[0]` в `governance.ts:2193`.
   - Убрать телепорт `+6 trophyMeat` в `world.ts:5957-5958` (класть в `pack` участников охоты).
   - Убрать прямое `actor.pos +=` из `settlementEconomy.ts:1495` (писать только `actor.targetPos`).
   - Синхронизировать статус `ruined` и разрешить физический ремонт руин между `worldAutonomyRework.ts` и `programmableSkills.ts`.
2. **P1 (Ядро RZX: Phase B–D):**
   - Переставить `stepPredictiveCognition` **перед** `stepRzxCognition`/оценкой карточек (или запускать прогноз по событию внутри цикла) без создания второго мозга.
   - Разделить прогноз в `predictiveCognition.ts` на **`desirability`** (`-1..1`) и **`confidence`** (`0..1`) с 4 направлениями мотивации и каналом социального восприятия (зрители/поддержка/провокация/отказ/убеждение).
   - Добавить стек `suspendedIntents` поверх `SharedIntent` для честного сохранения, переоценки и возврата к прерванным задачам (`Task Continuity`).
3. **P2 (Физическая среда: Phase E–J):**
   - Подключить вес груза (`s.pack` / `Inventory`) и динамический выбор скорости/энергии в `world.ts:5354`.
   - Назначать реального перевозчика для `in_transit` сделок в `materialCulture.ts:624`.
   - Заменить `world.ts:5484` мгновенный `rest`, `5402` `draw-water`, `5406` `craft-tools`, `5465` ремонт дорог на физические задачи, маршруты к кроватям и очереди с оценкой ожидания.
   - Добавить единую контекстную оценку стратегии `free → buy → craft → steal → force` через RZX.
   - Откалибровать `FACTION_BASE_EXPEDITION_RANGE` и `expPace` со сравнительными прогонами до/после.
4. **P3 (Обсерватория + полные тесты + абляции):**
   - Расширить существующий `ObservatoryModal` инспекторами (Predictive Motivation, Perception, Task, Movement, Physical Action, Logistics).
   - Добавить целевые unit/integration/scenario/ablation-тесты по всем разделам 14–15.
