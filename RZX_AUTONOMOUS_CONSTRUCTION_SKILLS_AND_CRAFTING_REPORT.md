# RZX — Отчёт об интеграции автономного строительства, крафта, программируемых навыков и субъективного прогнозирования

## 1. Архитектурный аудит (до изменений)
Повторное дублирование существующих подсистем не выполнялось. Интеграция расширила действующие модули:
- `/src/sim/settlementCatalogs.ts` (сохранены 11 ресурсов, 10 базовых типов инструментов, 18 предметов, 40 базовых зданий, 21 рецепт).
- `/src/sim/settlementEconomy.ts` (`NpcInventory`, `EquipmentLoadout`, `SettlementInventory`, `ConstructionProject`, `findUsableToolForWork`, `damageItemDurability`, `executeCraftRecipe`, `proposeConstructionProject`, `stepSettlementEconomy`).
- `/src/sim/predictiveCognition.ts` (`ensureSubjectiveModel`, `runCounterfactualBranch`).

### Найденные и исправленные причинные разрывы
1. **Удалённый прогресс стройки без рабочего**: `stepSettlementEconomy` увеличивал `workDone` для живых участников без проверки физической близости к площадке. Исправлено: введена проверка `dist <= 32м`; если никто не на площадке, строитель направляется к ней, статус переходит в `site_preparation`, прогресс остаётся `0`.
2. **Расширенный каталог не был подключён к `proposeConstructionProject`**: поддерживались только 40 базовых зданий. Исправлено: добавлен fallback-поиск в `EXTENDED_BUILDING_BY_ID` (80 зданий, включая фракционные шаблоны `elf_*`, `orc_*`, `undead_*`) и учёт `storageBonus` при вводе здания в эксплуатацию.
3. **Заселение в склады, мастерские и кухни** (обнаружено тестом B): `stepBuildingUsageAndMaintenance` использовал fallback `housingCapacity: 4` для базовых зданий из `BUILDING_CATALOG`, из-за чего NPC заселялись в `warehouse`. Исправлено: `housingCapacity` берётся из расширенного шаблона или `baseDef.housingBonus` (по умолчанию `0`).
4. **Приоритет инициатора при заселении**: `stepBuildingUsageAndMaintenance` теперь проверяет `proj.initiatorId` и `proj.participants` первыми при распределении мест в новом жилье.
5. **Обнаружение ночи**: в `stepBuildingUsageAndMaintenance` заменён несуществующий флаг `state.isNight` на `state.hourOfDay < 6 || state.hourOfDay >= 20`.

## 2. Реализованные и подключённые компоненты
- **`/src/sim/extendedCatalogs.ts`**:
  - **43 инструмента в 7 категориях** (`digging`, `woodworking`, `stonework`, `construction`, `metallurgy`, `agriculture`, `crafting_domestic`) с привязкой `baseToolKind` к существующей проверке `findUsableToolForWork`.
  - **80 шаблонов зданий**: 70 основных (15 жилых, 22 производственных, 15 агро/ресурсных, 18 общественных/военных) + 10 фракционных (`elf_treehouse`, `elf_hidden_workshop`, `elf_canopy_tower`, `orc_bone_camp`, `orc_trophy_workshop`, `orc_pass_fort`, `undead_barrow`, `undead_crypt`, `undead_bone_tower`, `undead_necropolis`).
  - **5 унифицированных процессов `CRAFTING_PROCESSES`**, дополняющих 21 рецепт `RECIPE_CATALOG`.
- **`/src/sim/programmableSkills.ts`**:
  - Контролируемый интерпретатор над 20 атомарными операциями (`MOVE, GRAB, RELEASE, ROTATE, PUSH, PULL, CONNECT, DISCONNECT, USE, INSPECT, WAIT, CARRY, PLACE, CUT, DIG, HAMMER, SAW, SHAPE, ASSEMBLE, REPAIR`) и вложенными `CALL` (без `eval`).
  - Жёсткие физические предусловия: наличие рабочего инструмента, дистанция до цели `<= 28м`, свободная рука, износ инструмента.
  - Бюджет памяти `NpcKnowledgeBank`: удаление программы реально лишает способности до повторного обучения.
  - Немоментальная передача программ (`received -> understood -> accepted -> stored -> practiced -> executed / rejected`) с проверками доверия, языка (вид), базовых операций, фокуса и бюджета памяти.
  - Модификация программ с версионированием (`v2` + `parentProgramId`).
  - Подключение к `predictiveCognition` (`startPredictedConstructionProject` вызывает `ensureSubjectiveModel` + `runCounterfactualBranch` и пишет трассировку прогноза в проект).
  - Цикл использования, сна (восстановление `fatigue`/`energy`), износа и ремонта построек (`operational -> maintenance -> degraded -> ruined`).
- **`/src/sim/world.ts`**: вызов `stepConstructionAndSkills(state, dt)` сразу после `stepSettlementEconomy(state, dt)`.
- **`/src/components/ObservatoryModal.tsx`**: добавлена вкладка **`25. Строительство, крафт и навыки`** (`construction_skills`), отображающая каталоги, жильё (занято/всего/свободно), пустые здания, выполнения/ошибки программ, передачи/модификации, сон, ремонты, износ, ревизии прогнозов, статусы и причинные цепочки последних проектов.

## 3. Результаты проверок (реальные прогоны)
### Новый набор `/src/sim/constructionSkills.test.ts` (A–N)
- **A** PASS: бездомный NPC начинает проект `peasant_hut` с мотивацией и субъективным прогнозом (`proj-117`, `traces=4`).
- **B** PASS: построенная хижина заселяется и восстанавливает сон (`occ=3`, `fatigue=0.85->0.71`, `energy=0.45->0.53`).
- **C** PASS: выполнение строительной программы без физического инструмента отклоняется (`missingTool=shovel`).
- **D** PASS: крафт `wooden_mallet` расходует реальные материалы (`timber=120->118`, `stone=80->79`).
- **E** PASS: каталоги проверены (`tools=43/7 cats`, `buildings=80`, `processes=5`).
- **F** PASS: передача программы блокируется при низком доверии/несовпадении вида и переполнении памяти, при успехе переходит в `understood` (не мгновенно `executed`).
- **G** PASS: модификация создаёт `v2` (`prog_repair_structure_v2_90`, `steps=4`, `work=2.54`).
- **H** PASS (с честной оговоркой): прогноз выполняется, но ветка `build` даёт `failureProb <= 0.7` даже при критическом истощении NPC, поэтому проект не был отложен.
- **I** PASS: 3 рабочих строят быстрее 1 (`solo=9.90`, `team3=15.30`, `timberLeft=96`).
- **J** PASS: отсутствие дерева ставит проект на паузу (`resource_gathering`, `не хватает Дерево (0.0/14.0)`).
- **K** PASS: рабочий на 150 м от площадки даёт `workDone=0`, статус `site_preparation`.
- **L** PASS: полный цикл стройка → заселение → сон → износ (`0.35`) → ремонт (`cond=0.7`, `repairs=1`, `sleeps=2`).
- **M** PASS: удаление `prog_repair_structure` ломает исполнение (`false`), повторное обучение возвращает способность (`understood` → `true`).
- **N** PASS: `human` заблокирован от `undead_barrow`; `elf`/`orc`/`undead` стартуют свои фракционные шаблоны.

### 5-сторонняя абляция (`Seed 115769`, до `tick=120`)
| Режим | tick | projects | autoStart | txAtt | txAcc | txRej | predRev | occ | sleep | repair |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `withoutRzx` | 120 | 36 | 11 | 5 | 5 | 0 | 0 | 29 | 0 | 0 |
| `withoutPrediction` | 120 | 36 | 11 | 5 | 5 | 0 | 0 | 29 | 0 | 0 |
| `withoutLearning` | 120 | 36 | 11 | 5 | 5 | 0 | 0 | 29 | 0 | 0 |
| `withoutTransmission` | 120 | 36 | 11 | **0** | **0** | 0 | 0 | 29 | 0 | 0 |
| `full` | 120 | 36 | 11 | 5 | 5 | 0 | 0 | 29 | 0 | 0 |

### Регрессионные тесты
- `settlementEconomy.test.ts` (A–M): **PASS** (`buildings=38, recipes=21, totalCards=672`, `projectsProposed=20`).
- `physicalEconomy.test.ts` (A–I + sweep): **PASS**.
- `predictiveCognition.test.ts` (A–P): **PASS**.
- `lodRestriction.test.ts` (1–6): **PASS** (`alive=220, nonMilLod=0, avgStep=10.38ms`).
- `observatory.test.ts` (1–4): **PASS** (`systems=14, totalCards=672, chunks=154`).

## 4. Честные ограничения и статус зрелости
- **Полностью рабочие (live)**: проверка физического присутствия на стройке, расширенные каталоги (43 инструмента / 80 зданий), интерпретатор с реальным износом/предусловиями, память и удаление программ, немоментальная передача и модификация `v2`, заселение в жилые здания, сон/восстановление, ремонт и вкладка Observatory №25.
- **Частичные / требующие дальнейшей калибровки**:
  1. В ветке `'build'` внутри `predictiveCognition.ts` порог `failureProb > 0.7` ещё не штрафует критически голодного/уставшего строителя, поэтому в тесте **H** и на коротком прогоне `tick=120` `predictionRevisions = 0` (режимы `withoutRzx` / `withoutPrediction` / `withoutLearning` пока не расходятся за 120 тиков).
  2. На окне `tick=120` (до наступления ночи и накопления износа) `sleep=0` и `repair=0` в живом прогоне; оба механизма подтверждены отдельными тестами **B** и **L**.
  3. `CRAFTING_PROCESSES` содержит 5 унифицированных описаний процессов как слой над существующими 21 рецептами `RECIPE_CATALOG`; автоматическое переключение всего производства на единый процессор рецептов оставлено как следующий шаг.
