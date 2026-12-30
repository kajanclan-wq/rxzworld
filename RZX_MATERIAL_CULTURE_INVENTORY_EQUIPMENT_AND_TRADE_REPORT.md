# RZX — Отчёт об интеграции материальной культуры, инвентаря, экипировки, торговли и социального статуса

## 1. Форензик-аудит и исходный baseline (до изменений)
Повторные базы предметов, дублирующиеся инвентари и второй когнитивный движок **не создавались** — расширены существующие модули:
- `/src/sim/settlementCatalogs.ts` (`ITEM_CATALOG`, `RECIPE_CATALOG`, `RESOURCE_CATALOG`, `EquipmentSlot`, `ItemCategory`).
- `/src/sim/settlementEconomy.ts` (`InventoryItemInstance`, `EquipmentLoadout`, `NpcInventory`, `transferItemBetweenNpcs`, `equipItemFromInventory`, `damageItemDurability`, `repairItem`, `executeCraftRecipe`).
- `/src/sim/physicalCargoAndOwnership.ts` (`ResourceLot`, `DroppedCargo` — сохранены без изменений для сыпучих грузов).
- `/src/sim/programmableSkills.ts` (`NpcKnowledgeBank`, `executeSkillProgram`, `transmitSkillProgram`).
- `/src/sim/rzx.ts` и `/src/sim/types.ts` (нативные греческие токены RZX, `AsymmetricRelation`).
- `/src/world/engine.ts` и `/src/world/assets.ts` (3D-фигуры NPC).

### Базовый замер `Seed 115769` (до правок)
- `npcs: 56`, `withItems: 6`, `eqW: 0`, `eqA: 0`, `totalItems: 53`, `projects: 10`, `hubToolsSum: 86`.

### Обнаруженные разрывы и ошибки
1. **Заглушка торговли (`world.ts:5427-5441`)**: `trade-fair` лишь увеличивал `openFair.tradesCompleted += 1` без передачи предметов и золота.
2. **Жёсткий `maxWeight` (`settlementEconomy.ts:483`)**: лимит веса был статическим (`25/32/22`), не связанным с одеждой и контейнерами.
3. **Только 3 слота экипировки (`weapon`, `offhand`, `armor`)**: не было одежды, обуви, пояса, плаща, украшений и рюкзаков/контейнеров.
4. **Отсутствие стартовой базовой одежды**: у 50 из 56 NPC не было вообще ни одного предмета.
5. **Разрыв между симуляцией и визуалом (`src/world/assets.ts:805-841`)**: рюкзаки/копья зависели от строки `silhouette`, а не от реального инвентаря.
6. **Отсутствие социального восприятия одежды/инструментов**: ни один из 6 токенов RZX не влиял на субъективную оценку статуса/мастерства наблюдателя.

## 2. Реализованная единая архитектура
### A. Каноническая модель предметов и 2-слойный инвентарь
- **`/src/sim/settlementCatalogs.ts`**:
  - Расширены `EquipmentSlot` (12 слотов: `weapon, offhand, armor, headwear, bodyClothing, legClothing, footwear, gloves, belt, cloak, jewelry, backContainer`) и `ItemCategory`.
  - Добавлены `constructionForm`, `functions`, `capacityWeightBonus`, `capacitySlotsBonus`, `warmthBonus`, `luxuryLevel`, раздельные базовые ценности (`baseUtility`, `baseExchangeValue`, `baseSymbolic`, `basePrestige`).
  - Добавлены базовые и ремесленные предметы и рецепты (общий каталог вырос с `21` до **`35` рецептов**): примитивная туника, рубаха, рабочий фартук, купеческое одеяние, штаны, сандалии, сапоги, рукавицы, капюшон, плащ, пояс, украшение знати, малый мешочек, поясная сумка, пояс для инструментов, простой мешок, плетёная корзина, наплечная сумка, походный рюкзак, каменный топор, простой нож, верёвка, чертёж ремесла.
- **`/src/sim/settlementEconomy.ts`**:
  - `InventoryItemInstance` расширен полями `locationKind`, `containerInstanceId`, `lifecycleState`, `materialQuality`, `craftingQuality`, `ergonomics`, `cleanliness`, `ornamentation`, `rarity`, `values` (4 раздельных значения), `previousOwnerIds`, `provenanceNote`, `stolenFlag`.
  - `NpcInventory` получил `baseWeightCap`, `baseSlotsCap`, `maxSlots`, `gold` (сохраняемая валюта, без «воздушных» богатств: `0` у нежити, `5..14` у живых).
  - `initNpcInventory` выдаёт только примитивную видовую одежду (туника + сандалии, у орков без сандалий, у нежити капюшон) — **0 бесплатных рюкзаков и 0 бесплатного оружия**.
  - `syncNpcEffectiveCapacity` вычисляет `maxWeight` и `maxSlots` строго из реально надетых контейнеров и одежды.
  - `unequipItemToInventory`, `transferItemBetweenNpcs` и `damageItemDurability` никогда не удаляют содержимое контейнера при снятии/поломке/передаче.

### B. Новый интегрирующий модуль `/src/sim/materialCulture.ts`
- **4 раздельных ценности (`evaluateItemFourValues`)**: `utility`, `exchange`, `symbolic`, `socialPrestige` + субъективная цена наблюдателя (`evaluatePriceForObserver`).
- **Граф зависимостей инструментов и материалов (`TOOL_DEPENDENCY_GRAPH`)**: `18` узлов (от tier 0 `simple_stick`/`rope` до tier 3 `builder_hammer`/`axe`/`merchant_robe`/`silk_ornament`).
- **Потеря и восстановление предметов (`dropItemToWorld`, `pickupWorldItem`)**: при потере рюкзака содержимое рассыпается рядом на землю (`containerSpills`), при подборе чужого предмета ставится `stolenFlag`.
- **Реальная торговля и бартер (`proposeTradeOffer`, `respondToTradeOffer`, `stepTradeDeliveries`)**: проверяет владение, золото, бартер, вместимость, дистанцию (`> 28м` создаёт `in_transit` обязательство вместо телепорта!), переносит предмет и золото **ровно один раз**. В `world.ts` обработчик `trade-fair` теперь вызывает реальную попытку сделки между ближайшими участниками.
- **Аудит 6 токенов RZX (точные имена из `src/sim/types.ts:20-29` и `src/sim/rzx.ts:39-48`)**:
  - `πολυεστιακη-ημιφωτιση` (+0.10) — точность наблюдения деталей одежды/инструментов.
  - `ελασματικη-συνυφανση-καθρεπτισμου` (+0.25) — восхищение/зеркалирование престижа.
  - `ανασταλτικη-συνενοηση` (−0.62) — сдержанность к показной роскоши и осторожность в торге.
  - `ενσυναισθητικη-ασαφεια-ενεργοποιησης` (−0.45) — подозрительность к происхождению богатства.
  - `εντροπικη-πληροφορικοτητα-καθρεπτισμου` (−0.22) — неопределённость оценки истинной цены/владения (невсезнание).
  - `μεταδιαλεκτικος-συναισθητικος-συντονισμος` (+0.78) — смещение уважения к ремесленному мастерству и скромности.
- **Автономная мотивация (`stepMaterialCulture`)**: автоэкипировка принадлежащих предметов (ничего бесплатного), ремонт изношенных вместо замены, самостоятельный пошив/плетение мешка/корзины при нехватке контейнера, наблюдение статуса соседа, полные причинные трассы.
- **Визуальная синхронизация (`src/world/engine.ts`)**: добавлены меши рюкзака и знака роскошного одеяния на 3D-риге NPC, управляемые строго через `getNpcVisualEquipmentSummary(w, subj)` из авторитетного инвентаря.
- **Observatory**: добавлена вкладка **`26. Материальная культура и торговля`** (`material_culture`).

## 3. Результаты тестов и сравнение до/после
### `/src/sim/materialCulture.test.ts` — ALL PASS
- **Test 1 (Примитивный старт)**: `npcs=56, clothing=56, freeBackpacks=0, freeWeapons=0`.
- **Test 2 (Контейнеры, рассыпание, подбор)**: `cap=17->45, spilled=1, stolen=true`.
- **Test 3 (4 ценности и расхождение цен)**: `ornU=12/P=89`, `malU=50/Sym=30`, `priceA=74 vs B=94.8`.
- **Test 4 (Крафт, передача без дублей, ремонт)**: `id=item-229, owners=subj-1->subj-2`.
- **Test 5 (7 контрастных сценариев статуса A–G)**: `admA=0.74 vs B=0, suspB=0.95, poorRespect=1, afterTheft=0.14`.
- **Test 6 (Торговля, сохранение золота, доставка)**: `goldSum=35, farStatus=in_transit->completed`.
- **Test 7 (Визуальная синхронизация)**: `before=2 -> after=3, bp=true, lux=true`.

### 8-сторонняя абляция (`Seed 115769`, `tick=120`)
| Режим | items | eq | bp | avgW | autoCraft | statusObs | gold |
|---|---:|---:|---:|---:|---:|---:|---:|
| `full` | 248 | 195 | 29 | 21.2 | 29 | 30 | 613 |
| `noRzxMotivation` | 223 | 170 | **0** | **17.0** | **0** | 29 | 593 |
| `noEquipmentCap` | 248 | 195 | 29 | 21.2 | 29 | 30 | 613 |
| `noPhysicalCraft` | 223 | 170 | **0** | **17.0** | **0** | 29 | 593 |
| `noStatusPercep` | 248 | 195 | 29 | 21.2 | 29 | **0** | 613 |
| `noReputFeedback` | 248 | 195 | 29 | 21.2 | 29 | 30 | 613 |
| `noTrade` | 248 | 195 | 29 | 21.2 | 29 | 30 | 613 |
| `noTransmission` | 248 | 195 | 29 | 21.2 | 29 | 30 | 613 |

Сравнение с исходным baseline `Seed 115769`:
- Предметов в мире: `53` → **`248`** (из них `29` реально сшитых/сплетённых сумок и корзин).
- Экипировано: `0` оруж./брони → **`195`** надетых слотов (включая `29` контейнеров на спине).
- Средняя грузоподъёмность выросла с базовых **`17.0`** до **`21.2 кг`**.

### Регрессионные наборы и сборка
- `settlementEconomy.test.ts` (A–M): **PASS** (`recipes=35, crafts=1, totalCards=672`).
- `constructionSkills.test.ts` (A–N + 5-way ablation): **PASS** (`occ=31`).
- `physicalEconomy.test.ts` (A–I + calibration sweep): **PASS**.
- `lodRestriction.test.ts` (1–6): **PASS** (`alive=220, nonMilLod=0, avgStep=12.91ms`).
- `compile_applet` + `lint_applet`: **0 ошибок**.

## 4. Честные ограничения и что осталось частичным
- **Полностью реализовано и подтверждено**: единый `InventoryItemInstance`, 12 слотов экипировки, вместимость от надетых контейнеров, безопасное рассыпание без удаления предметов, примитивный старт, 4 ценности, 7 контрастных сценариев статуса на 6 нативных токенах RZX, реальная торговля/бартер/закон сохранения золота/доставка `in_transit`, визуальная привязка рюкзака и знака роскоши в `engine.ts`, вкладка Observatory №26.
- **Частично / требует более длинных прогонов или следующих этапов**:
  1. На коротком окне `tick=120` в `Seed 115769` ярмарки `trade-fair` ещё не успевают массово открыться, поэтому `noTrade` и `noReputFeedback` не показывают расхождения на 120 тиках (при этом механика сделок, доставки и изменения доверия полностью подтверждена в Test 5 и Test 6).
  2. 3D-привязка в `engine.ts` сейчас отображает надетый рюкзак (`backContainer`) и золотой знак роскошного одеяния (`merchant_robe`/`jewelry`); отдельные 3D-меши для каждого типа обуви, пояса, плаща и инструмента пока не моделируются (отражено честно, авторитетный стейт хранится в `NpcInventory.equipment`).
  3. Прямая привязка всех 35 рецептов к многошаговому DSL `executeSkillProgram` и генерация полноценных ярмарочных переговоров через реплики `relationalCommunication.ts` остаются перспективным развитием.
