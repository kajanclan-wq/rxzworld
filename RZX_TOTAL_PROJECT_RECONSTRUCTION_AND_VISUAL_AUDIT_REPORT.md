# RZX — СВОДНЫЙ ОТЧЁТ ПО РЕКОНСТРУКЦИИ, ЗАВЕРШЕНИЮ ИНТЕГРАЦИИ И ВИЗУАЛЬНОМУ АУДИТУ

**Статус:** проверено живыми тестами, автоматическими проверками целостности, `tsc --noEmit` и сборкой Vite.  
**Базовый прогон проверки:** `Seed 115769` (`t=60` для `projectReconciliation.test.ts`, `t=120` для абляций `constructionSkills` и `materialCulture`).

---

## 1. Выявленные и реально исправленные разрывы

1. **Прогноз истощения строителя (`src/sim/predictiveCognition.ts`)**
   - **Проблема (бывший пробел Test H):** `failureProb` и `physicalFeasible` для `actionKind === 'build'` не учитывали `!econ.feasible` и критическое истощение (`energy < 0.18 || fatigue > 0.88`).
   - **Исправление:** добавлены `+0.52` при `!econ.feasible` и `+0.68` при `isExhaustedBuild` (устойчиво превышает порог `0.7` даже с учётом шума), а также явная причина `«строитель критически истощён (нужен отдых/пища)»`.
   - **Проверка:**
     - `constructionSkills.test.ts` Test H: `PASS`, `revisions=1`, проект отложен.
     - `projectReconciliation.test.ts` PASS 2: `started=false, rev=0->1, reason="отложено по субъективному прогнозу: строитель критически истощён (нужен отдых/пища)"`.

2. **Миграция сохранений 5 новых подсистем (`src/sim/world.ts`)**
   - **Проблема:** `deserializeWorld` не вызывал `ensurePoliticalEscalationState`, `ensureSocialEpistemicsState`, `ensurePredictiveState`, `ensureConstructionSkillsState` и `ensureMaterialCultureState` при загрузке старых сохранений.
   - **Исправление:** все 5 `ensure*`-инициализаторов подключены в `deserializeWorld`.
   - **Проверка:** `projectReconciliation.test.ts` PASS 3 (искусственно удалены все 5 ключей из JSON): все 5 подсистем корректно восстановлены, критические проверки целостности `OK`.

3. **Синхронизация 3D-мира с реальным состоянием (`src/world/engine.ts`)**
   - Добавлены меши экипировки `equippedWeaponMesh` (на `rig.armR`) и `equippedArmorMesh` (на `rig.group`), синхронизируемые из `getNpcVisualEquipmentSummary(w, subj)` наряду с `equippedBackpackMesh` и `luxuryBadgeMesh`.
   - Рендеринг `sbuild:` расширен на **`EXTENDED_BUILDING_BY_ID`** (все 80 расширенных зданий с видовыми цветами/высотами): добавлен проволочный каркас (стройка), оттенок износа для `maintenance`/`degraded`/`damaged` и тёмные завалы/руины (`pScale=0.22, 0x35322e`) вместо скрытия разрушенных зданий.
   - Добавлена синхронизация реально брошенных предметов на земле (`drop:{dropId}` из `__materialCulture.droppedItems` со статусом `on_ground`).

4. **Живая сверка и вкладка Обсерватории `27. Реконструкция и аудит проекта`**
   - Создан модуль `src/sim/projectReconciliation.ts` (без хардкода фиктивных процентов) и подключён в `src/components/ObservatoryModal.tsx` как вкладка `27`.
   - Выполняет 10 автоматических живых проверок: каталоги, цикл/ссылки `TOOL_DEPENDENCY_GRAPH`, уникальность `InventoryItemInstance.instanceId`, висячие `containerInstanceId`, висячие ссылки слотов экипировки, координаты предметов на земле, инициализацию 7 подсистем, покрытие расширенных каталогов, соответствие зданий каталогу (38 базовых + 80 расширенных), запрет LOD для мирных NPC.

---

## 2. Итоги автоматических тестов (фактический вывод)

| Набор | Статус | Ключевые измеренные факты |
|---|---|---|
| `src/sim/projectReconciliation.test.ts` | PASS | `10/10 OK` (0 крит. ошибок), Test 2 `rev=0->1`, миграция 5/5 подсистем, full roundtrip |
| `src/sim/constructionSkills.test.ts` | PASS | Тесты A–N + 5-way абляции; Test H `revisions=1`; `tools=43/7 cats`, `buildings=80`, `processes=5`, `occ=31` |
| `src/sim/materialCulture.test.ts` | PASS | Тесты 1–7 + 8-way абляции; `t=120`: `full` = `items=248 eq=195 bp=29 avgW=21.2 autoCraft=29 statusObs=30 gold=613` vs `noRzxMotivation` `bp=0 autoCraft=0 avgW=17` |
| `src/sim/predictiveCognition.test.ts` | PASS | Тесты A–P; `avgCost=0.498ms/pred`, 0 побочных эффектов на 100 контрфактуальных ветвях |
| `src/sim/settlementEconomy.test.ts` | PASS | Тесты A–M; `buildings=38, recipes=35, totalCards=672`, сохранение/загрузка `projects=11, orders=1` |
| `src/sim/physicalEconomy.test.ts` | PASS | Сценарии A–I + калибровочный прогон (лучшая `86.6`, худшая `47.2`), `totalCatalog=672` |
| `src/sim/lodRestriction.test.ts` | PASS | Тесты 1–6; `alive=220, nonMilLod=0`, `10_steps=73.6ms, avgStep=7.36ms` |
| `src/sim/observatory.test.ts` | PASS | Тесты 1–4; `systems=14, totalCards=672, chunks=154, bytes=7934044` |

*(Примечание: на раннем `t=60` в `projectReconciliation.test.ts` мир ещё находится на примитивном старте: `backpack=0, weapon=0, armor=0, pol=0, claims=0, banks=0, drops=0`; к `t=120` в `materialCulture.test.ts` и `constructionSkills.test.ts` накоплены реальные предметы, экипировка, оценки статуса и передачи программ.)*

---

## 3. Сводка живого реестра сущностей (на `Seed 115769, t=60`)

- **Проверок целостности:** `10/10 OK` (0 критических ошибок).
- **Распределение статусов в реестре:** `FUNCTIONAL_VERIFIED: 27` · `PARTIALLY_IMPLEMENTED: 10` · `VISUAL_MISSING: 1` (подробнее вживую во вкладке 27 Обсерватории).
- **Исправленные неточности учёта:** в `projectReconciliation.ts` и настоящем отчёте зафиксировано фактическое число базовых зданий `38` (по выводу `settlementEconomy.test.ts`), а не `40`.

---

## 4. Честно оставшиеся ограничения (НЕ выданы за завершённые)

1. **`CRAFTING_PROCESSES` (5) vs `RECIPE_CATALOG` (35):** процессы верхнего уровня ещё не полностью сведены в единый DSL-исполнитель поверх `ProgramInstruction`.
2. **Переработка пищи по хабу (`stepPhysicalFoodProcessing`):** мука и готовые блюда частично агрегируются по поселению, а не как отдельные физические ящики `DroppedCargo`.
3. **Индивидуальные 3D-подмеши (`VISUAL_MISSING`):** в Three.js синхронизируются рюкзак/сумка, знак роскоши, обобщённые меши оружия и брони, все 38+80 зданий (с каркасом, износом и руинами) и брошенные предметы на земле; **отдельные 3D-подмеши для каждого подтипа обуви, пояса, плаща и всех 43 видов инструментов отсутствуют.**
4. **Длительная калибровка редких событий:**
   - в коротком окне `t=120` `sleep=0` и `repair=0` (первая ночь и заметный износ ещё не накопились),
   - частота торговых ярмарок и собирательства трупов орками в открытом мире остаётся предметом длительного прогона,
   - в 5-way абляции `constructionSkills` на `t=120` различается `withoutTransmission` (`txAtt=0` vs `5`), остальные флаги требуют более длинной горизонтальной дистанции прогона.

---

## 5. Проверка сборки и типов

- `compile_applet` (Vite production build): **успешно**.
- `lint_applet` (`tsc --noEmit`): **0 ошибок**.
- `projectReconciliation.ts` проверен на отсутствие фиктивных констант: все счётчики вычисляются напрямую из `WorldState` и реальных каталогов.
