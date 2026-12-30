# RZX — PHYSICAL ECONOMY, RESOURCE OWNERSHIP & COLLECTIVE SURVIVAL REPORT

**Режим:** аудит, физическая реконструкция ресурсов/собственности/обороны, сценарные и масштабные тесты.
**Ограничения соблюдены:** ядро RZX не переписывалось, параллельный когнитивный движок не создавался, бессмертие/таймерные спавны/квоты/отключение конфликтов/глобальное знание о собственности не вводились.

---

## 1. Что было обнаружено в существующей реализации (Этап 0)

1. **`physicalEconomy.ts` ↔ `settlementEconomy.ts` были разорваны:**
   `createTransfer()` создавал абстрактный `ResourceTransferTask`, который линейно интерполировал `progress` и вносил ресурс напрямую в `hub.stores[material]`, **не загружая его в `NpcInventory`, не проверяя грузоподъёмность (`maxWeight`) и доставляя даже после смерти перевозчика**.
2. **Не существовало физических партий (`ResourceLot`) и брошенного груза (`DroppedCargo`):**
   потерянный/брошенный ресурс не оставался лежать в мире с владельцем, историей, состоянием и возможностью кражи, возврата или порчи.
3. **Не существовало реконструктивной памяти места потери груза:**
   NPC не запоминал координаты и содержимое брошенного мешка и не мог вернуться проверить его позже.
4. **Не существовало локального восприятия собственности (`своё / чужое`):**
   отсутствовало разделение `self / family / friend / ally / settlement / ruler / other_faction / specific_npc / unknown` на основе памяти, отношений и фракции (без глобального всеведения).
5. **Оборонный цикл не отслеживал отказы и спасение союзников:**
   `worldAutonomyRework.ts` отправлял гонца и проводил кризисный совет, но не регистрировал единый `DefenseIncident` (`discovered → informed → messenger → council → joined/refused`), не давал раненым/напуганным NPC осознанно отказаться от приказа и не моделировал спасение/прикрытие союзников.

---

## 2. Какие старые и новые механизмы конфликтовали

- **Абстрактная доставка (`ResourceTransferTask`):** ранее двигалась независимо от состояния `carrierNpcId` (жив/мёртв, перегружен/лёгкий). Теперь привязана к реальному `NpcInventory`, `lotId` и скорости от веса (`getCarrySpeedMultiplier`); при гибели перевозчика груз выпадает на землю как `DroppedCargo`.
- **`worldAutonomy.fieldInfections`:** хранится как словарь `Record<string, FieldInfection>`, а не массив — исправлена проверка заражения зерна через `Object.values(...)` при сборе урожая.
- **Сценарий «кражи при нулевой вместимости»:** первичная версия `applyForeignCargoInteraction` содержала fallback `taken = loaded > 0 ? loaded : cargo.amount`, что дало 113 фиктивных краж на `t=108`; исправлено на строгую проверку `if (taken <= 0.1) return leave_alone` (снизило кражи до реальных `11` на `t=108`).
- **Скрытый пропуск проверки памяти (`activeCargos.length > 0`):** проверка своей памяти о потерянном грузе ранее пропускалась, если последний груз на земле уже украли; вынесена наружу, чтобы возвращающийся NPC честно фиксировал пропажу (`verifiedAbsent`).

---

## 3. Что было исправлено

Создан единый модуль **`src/sim/physicalCargoAndOwnership.ts`** (подключён в `WorldState.cargoOwnership`), интегрированный с:
- `src/sim/types.ts` — добавлены `WorldState.cargoOwnership` и `ResourceTransferTask.lotId`.
- `src/sim/physicalEconomy.ts` — привязка `createTransfer` к `ResourceLot`, `NpcInventory` (`maxWeight`), сброс излишка (`overflow`) на поле, проверка заражения полей, реальная скорость переноски и выпадение груза при гибели перевозчика вместо телепортации на склад.
- `src/sim/worldAutonomyRework.ts` — запись `DefenseIncident` при обнаружении угрозы патрулём, обновление `messengerOutcome` при доставке/перехвате, индивидуальная RZX-оценка согласия/отказа (`joinedNpcIds` / `refusedNpcIds`) в кризисном совете.
- `src/sim/world.ts` — `dropAllNpcCargoOnDeath` при боевых и метаболических смертях, ежетиковый вызов `stepPhysicalCargoAndOwnership(state, dt)`.
- `src/components/ObservatoryModal.tsx` — новая вкладка **`20. Грузы и оборона`** (Resource Lifecycle, DroppedCargo, Farming & Production, Defense Incidents, Ally Rescues).

---

## 4. Какие зависимости были подключены

`FieldPlot (mature)` → `HarvestTask` → `loadResourceIntoNpcInventory` (`maxWeight`) → *излишек → `DroppedCargo` на поле* → `ResourceLot (carried_by_npc)` → `ResourceTransferTask (carrierNpcId, carrySpeedMult)` → *(при гибели/угрозе → `DroppedCargo` + `CargoMemoryRecord`)* → `unloadResourceFromNpcInventory` → `hub.stores.*` + `ResourceLot (stored_in_hub)`.

`Patrol` → `ThreatObservation` → `DefenseIncident` → `MessengerTask` → *(перехват → `missed_warning`)* / *(доставка → `triggerCrisisCouncil`)* → `joinedNpcIds` / `refusedNpcIds` (через RZX) → `formFractionalArmy` → `stepPhysicalCargoAndOwnership` (`evaluateAllyRescue`).

---

## 5. Как работает физическое владение ресурсами

Каждая партия (`ResourceLot`) хранит: `material`, `initialAmount`, `amount`, `state` (`growing`, `mature`, `harvested_on_field`, `carried_by_npc`, `in_cart`, `dropped_on_ground`, `hidden`, `stored_in_hub`, `processing`, `consumed`, `spoiled`, `contaminated`, `destroyed`), `originKind`, `originEntityId`, `pos`, `ownerId`, `ownerHubId`, `ownerFactionId`, `currentCarrierId`, `storageHubId`, `claimStatus` (`personal`, `public_settlement`, `disputed`, `abandoned`, `stolen`, `captured`), `contaminated` и упорядоченный журнал переходов `history[]`.

---

## 6. Как работает переноска, потеря и обнаружение груза

- При угрозе рядом с несущим ресурс NPC (`stepPhysicalCargoAndOwnership`) через RZX (`limbic.threat`, `prefrontal.inhibition/focus`, `aggression`, `loyalty`, `relations`, вид) выбирается одно из: `drop_and_flee | hide_cargo | transfer_to_ally | hold_and_run | stand_and_fight`. Нежить никогда не бросает груз из страха.
- Брошенный груз остаётся на земле как `DroppedCargo` (или `hidden` с меньшим радиусом обнаружения `14 м` против `34 м`), подвержен естественной порче под дождём/временем.
- Любой живой NPC в пределах `discoverableRadius` (без глобального знания) может обнаружить чужой груз.

---

## 7. Как NPC запоминает место потери

При самостоятельном сбросе создаётся `CargoMemoryRecord` (плюс зеркало в `npc.memories` для RZX): `perceivedPos` смещается от реальных координат на реконструктивную ошибку `errMag = stress * 14` (при слухе — `18 + stress * 22`), хранятся `confidence`, `approxAmount`, `reasonDropped`, `verifiedAbsent`, `recovered`. После снижения угрозы (`threat < 0.55`) NPC возвращается к `perceivedPos`; если груз на месте — подбирает его; если украден/испорчен — фиксирует `verifiedAbsent` и `cargoMemoryMisses`.

---

## 8. Как определяется своё и чужое имущество

`perceiveCargoOwnership(state, observer, cargo)` **не** использует глобальное знание: незнакомец без отношений и общей фракции видит `unknown`; сосед по поселению — `settlement`; друг (`trust >= 0.72`, `sharedEvents >= 2`) — `friend`; правитель — `ruler`; другая фракция — `other_faction`. Реакции (`evaluateForeignCargoReaction`): `leave_alone | return_to_owner | deliver_to_hub | report_to_guard | hide_safekeep | steal | appropriate | emergency_use`. Свидетели кражи/присвоения снижают `trust` (-0.28), повышают `wariness` (+0.34) и получают эпизодическую память (`theftsDiscoveredCount`).

---

## 9. Как работает сельскохозяйственная цепочка

`stepPhysicalEconomy` выращивает культуры на реальных участках (`Field` → `FieldPlot`), запускает `FarmWorkTask` / `HarvestTask`, при завершении сбора физически переносит урожай в `NpcInventory` с учётом `maxWeight` и оставляет излишек на поле. Фактическая разгрузка в амбар (`hub.stores.grain`) происходит только после прибытия живого перевозчика. Заражённые поля из `worldAutonomy.fieldInfections` помечают собранное зерно флагом `contaminated`.

---

## 10. Как работает коллективная оборона

При обнаружении угрозы патрульный создаёт `DefenseIncident` и по необходимости отправляет физического гонца (`MessengerTask`). Если гонец гибнет/перехватывается — инцидент помечается `missed_warning`. При доставке созывается кризисный совет, каждый назначенный NPC сам решает через RZX: присоединиться (`joinedNpcIds`) или отказаться из-за ранений/страха/низкой лояльности (`refusedNpcIds`). Поблизости от раненого союзника под угрозой срабатывает `evaluateAllyRescue` (`cover_retreat | help_wounded | share_food_water | warn_flank | refuse_too_risky`).

---

## 11. Как работают кризисные советы и мобилизация

Сохранён и расширен сквозной цикл `Threat → Observation → Messenger → CrisisCouncil → Joined/Refused → formFractionalArmy`. В живом 4-видовом прогоне `Seed 115769` (`t=539`, Day 2) зафиксировано: **39** оборонительных инцидентов, **454** вступления, **23** отказа, **137** выполненных спасений и **723** отказа из-за чрезмерного риска.

---

## 12. Какие карточки реально исполняются

- `forage`, `fell-timber`, `quarry-stone` → создают реальные физические задачи и `ResourceLot`.
- `haul`, `deliver`, `patrol`, `observe`, `craft-tools`, `tend-beacon` → работают через существующий цикл RZX + `physicalEconomy` / `settlementEconomy`.
- Все 672 карточки остаются зарегистрированными и прозрачными в `observatory.test.ts` (битово-точный детерминизм, 7.93 МБ Master Export).

---

## 13. Какие цепочки всё ещё не работают или требуют доработки

1. В перенаселённом хабе (`Seed 115769`, Day 2) **`cargoRecoveredByOwner` = 0** при `cargoMemoryMisses = 1369`: прохожие соседи/воры замечают и забирают мешок в радиусе 34 м раньше, чем убежавший владелец успевает успокоиться и вернуться (в изолированном Тесте B владелец успешно возвращает груз).
2. **`overweightSlowdowns` = 0**: стартовая грузоподъёмность `NpcInventory.maxWeight` редко превышается обычным размером партии (1–4 ед.), хотя принудительный Тест A подтверждает корректную работу лимита и переполнения.
3. **`def.status` в `DefenseIncident`:** пока не закрывается автоматически в `repelled` / `overrun` после завершения боя (остаётся `active` либо `missed_warning`).
4. **Прямые UI-карточки для «поднять/спрятать/вернуть мешок»**: сейчас поведение запускается эмерджентно через `stepPhysicalCargoAndOwnership` (на основе RZX-состояния `threat/inhibition/loyalty/trust`), без отдельных карточек из 672-каталога.

---

## 14. Результаты каждого теста

### Новый сценарный набор `src/sim/physicalCargoAndOwnership.test.ts` — **ALL PASS**
- **Test A (Вместимость, излишек, гибель перевозчика):** `loaded=5.32, overflow=4.68, grainUnchanged=82` (0 телепортаций при смерти).
- **Test B (Сброс, реконструктивная память, возврат/промах):** `posErr=8, recovered=true, missVerified=true`.
- **Test C (Не-всеведение собственности и социальная цена кражи):** `strangerSaw=unknown, decision=appropriate, trust=0.65->0.37`.
- **Test D/E/F (Разные решения RZX и спасение):** `brave=stand_and_fight, fearful=drop_and_flee, loyal=transfer_to_ally, rescueBrave=cover_retreat, rescueFear=refuse_too_risky`.
- **Test G (Живой 4-видовой мир `Seed 115769`, `t=108`):** `lots=125, picked=129, dropped=19, hidden=3, thefts=11, defInc=9, joined=60, refused=1` (6.5 с).

### Регрессионный набор — **10 / 10 PASS**
- `sim.test.ts`: **93 / 93 PASS**
- `physicalEconomy.test.ts`: **PASS** (A–I)
- `settlementEconomy.test.ts`: **PASS** (A–M)
- `worldAutonomyRework.test.ts`: **PASS**
- `observatory.test.ts`: **PASS**
- `rzxIntegration.test.ts`: **PASS**
- `politicsAndArmies.test.ts`: **PASS**
- `relationalCommunication.test.ts`: **PASS**
- `factionEcology.test.ts`: **PASS**
- `lodRestriction.test.ts`: **PASS** (`nonMilLod=0`)

---

## 15. Производительность и ограничения масштаба (Тест H)

| Масштаб | Начало / Живы / Мертвы | Тик | Время | мс / вызов | Lots | Picked | Dropped / Hidden | Defense (join/ref) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 20 NPC (300 вызовов) | 20 / 56 / 0 | `t=54` | 1.15 с | **3.84** | 33 | 33 | 0 / 0 | 3 (6 / 0) |
| 50 NPC (300 вызовов) | 50 / 99 / 0 | `t=54` | 2.33 с | **7.75** | 58 | 57 | 1 / 0 | 5 (11 / 0) |
| 100 NPC (300 вызовов) | 80 / 135 / 0 | `t=54` | 2.80 с | **9.34** | 75 | 74 | 0 / 4 | 5 (12 / 0) |
| 250 NPC (120 вызовов) | 98 / 124 / 0 | `t=21` | 1.14 с | **9.53** | 35 | 35 | 0 / 0 | 0 (0 / 0) |
| 500 NPC (60 вызовов) | 110 / 112 / 0 | `t=10` | 0.36 с | **5.98** | 10 | 10 | 0 / 0 | 0 (0 / 0) |

*(Ограничение `createInitialWorld` и отсутствие невоенного LOD: 1000-NPC прогон в рамках короткого CLI-теста не запускался, на 250–500 стартовый генератор формирует 98–110 начальных юнитов и быстро растёт с поселениями.)*

---

## 16. Сравнение baseline и новой версии (`Seed 115769`, 4 вида, Day 2, `t=539`)

| Показатель | До этого этапа (после прошлой реконструкции) | После этого этапа |
| --- | ---: | ---: |
| Живы / Мертвы (`max_diversity`, `t=539`) | 108 / 60 | **165 / 76** (`human 128/67, elf 11/0, orc 12/9, undead 14/0`) |
| Физических партий (`ResourceLot`) | 0 | **855** (`889` переходов) |
| Загрузок в `NpcInventory` | 0 | **914** |
| Брошено / спрятано грузов при угрозе | 0 | **476 / 106** |
| Возвращено владельцу / сдано на склад / украдено / присвоено | 0 | **13 / 275 / 114 / 214** |
| Передано союзнику / излишков на поле | 0 | **16 / 3** |
| Промахов памяти о потерянном грузе | 0 | **1369** |
| Оборонительные инциденты (вступили / отказались) | не отслеживалось | **39** (`454` / `23`) |
| Спасение союзников (успешно / отказ по риску) | не отслеживалось | **137** / **723** |

---

## 17. Примеры реальных историй NPC и ресурсов (`Seed 115769`, Day 2)

- **Партия зерна `lot-14159` (`2.93`):** `[t228] origin→carried_by_npc (сбор и погрузка в инвентарь, Вера)` → `[t239] carried_by_npc→stored_in_hub (разгрузка в «Дальний Лес»)`.
- **Партия зерна `lot-14165` (`2.24`):** `[t228] origin→carried_by_npc (Урза, орк)` → `[t240] stored_in_hub («Бастион Железа 2»)`.
- **Спрятанный груз `cargo-40219` (`grain 14.96`):** `[t534] hide: замечена угроза (Степан, human)`.
- **Брошенный груз `cargo-40223` (`grain 2.71`):** `[t534] drop: замечена угроза (Любовь, human)`.
- **Отказы спасать под угрозой:** `[t528] subj-20→subj-505`, `subj-16732→subj-1061`, `subj-5569→subj-1573`: `refuse_too_risky — чрезмерный риск для спасателя`.
- **Лидерские истории (`mineEmergentLifeStories`):**
  - **Морг** (`orc`, `Орда Камня (2)`, жив, `leadership: 34.6`): «Предводитель фракции „Орда Камня (2)“ (Победил Бруг в схватке)».
  - **Елисей** (`human`, `Круг «Речная Переправа»`, жив, `leadership: 33.5`): «Предводитель фракции (Ограбил „Тракт «Поляна Севера»“ (+3))».
  - **Игнат** (`human`, `Вольница «Северный Бастион»`, жив, `leadership: 30.8`): «Поднял маяк в „Северный Бастион“».
  - **Агафья** (`human`, `Круг «Речная Переправа»`, жив, `habit: 29.4`): «Победил Прасковья в схватке».

---

## 18. Оставшиеся проблемы и следующий приоритет

1. Автоматически закрывать `DefenseIncident.status` (`repelled` / `overrun` / `evaded`) после исхода схватки вокруг точки угрозы.
2. Дать более точный приоритет возврату владельца к спрятанному/брошенному грузу (снизить радиус случайного обнаружения на поле боя или учитывать скрытность/погодные условия).
3. Подключить прямую картографию/карточки действий к `drop_cargo`, `hide_cargo`, `recover_cargo`, `cover_retreat`, `help_wounded`, чтобы они конкурировали внутри единого 672-карточного скорера RZX.
4. Передать реальную статистику `cargoOwnership` в текстовый Master Export (`observatoryExport.ts`).
