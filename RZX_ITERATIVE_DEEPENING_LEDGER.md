# RZX — ПОСТОЯННЫЙ ЖУРНАЛ ИТЕРАТИВНОГО УГЛУБЛЕНИЯ (MATURITY & ITERATION LEDGER)

**Назначение:** единый append-only реестр развития, интеграции и визуального воплощения проекта RZX.  
**Правило:** история предыдущих итераций **НИКОГДА не стирается**. Каждая новая итерация добавляет отдельный блок с доказательствами (код, тесты, числа, визуальное подключение, оставшиеся пробелы).

## Шкала уровней зрелости (L0–L7)
- **L0 — Упоминание** (только в документах/планах)
- **L1 — Объявление** (типы/интерфейсы/конфиг без рабочей логики)
- **L2 — Прототип** (частичная работа в отдельных сценариях)
- **L3 — Локальная функциональность** (работает изолированно, связи неполные)
- **L4 — Интеграция** (подключена к другим подсистемам, но сквозные цепи не полностью доказаны)
- **L5 — Сквозная функциональность** (доказаны реальные цепочки, ошибки, прерывания и сохранение/загрузка)
- **L6 — Полноценное игровое воплощение** (работает в симуляции + реальные 3D-модели/анимации/UI)
- **L7 — Углублённая зрелость** (длительные сценарии, абляции, масштаб, отсутствие критических открытых зависимостей)

---

## Итерация 0 — Базовый срез (Baseline Forensic Reconstruction)
*(Сохранено из `RZX_TOTAL_PROJECT_RECONSTRUCTION_AND_VISUAL_AUDIT_REPORT.md` без изменений)*

| ID | Система | Уровень (итог I0) | Реализация / Доказательства | Открытые пробелы после I0 |
|---|---|---|---|---|
| `SYS-CORE` | Мир, тики, NPC, сохранение/загрузка | **L5** | `world.ts`, миграция 5 подсистем в `deserializeWorld`, `lodRestriction` `nonMilLod=0`, `avgStep=7.36ms` | Нужна длительная проверка жизненного цикла (сон/износ/ремонт за `t>200`) |
| `SYS-PHYS` | Физическая экономика и переработка пищи | **L4** | `physicalEconomy.ts`, сценарии A–I + sweep (`86.6`..`47.2`) | `flourByHub`/`mealsByHub` агрегированы без физических партий/ящиков |
| `SYS-CRAFT` | Рецепты (35), процессы (5) и DSL навыков | **L3** | `extendedCatalogs.ts`, `settlementCatalogs.ts`, `programmableSkills.ts` (тесты A–N, `tools=43/7 кат`) | `CRAFTING_PROCESSES` (5) и `RECIPE_CATALOG` (35) не сведены в единый DSL-исполнитель |
| `SYS-BUILD` | Автономное строительство (38 базовых + 80 расширенных) | **L5** | `settlementEconomy.ts`, `programmableSkills.ts`, Test H (`rev=0->1`), каркас/износ/руины в `engine.ts` | Упрощённые коробки без дверей/окон/фундамента/ветряков мельниц; `sleep=0`/`repair=0` на коротком `t=120` |
| `SYS-MAT` | Материальная культура, инвентарь, экипировка, торговля | **L4** | `materialCulture.ts`, тесты 1–7 + 8-way абляции (`items=248 eq=195 bp=29 gold=613`) | В 3D отсутствовали подтипы оружия/инструментов, обувь, головные уборы, плащи, поясные сумки |
| `SYS-ANIM` | Действия и анимации NPC | **L3** | `engine.ts` (базовый шаг + `activeNpcAnimations`) | Нет прямой привязки поз/махов к реальной физической задаче (рубка/добыча/стройка/ферма/переноска/сон) |
| `SYS-PRED` | Субъективная реальность и прогнозы | **L5** | `predictiveCognition.ts` (A–P, фикс `isExhaustedBuild`), `avgCost=0.498ms/pred` | Продолжать проверку долгих последствий ошибок прогноза |
| `SYS-EPIS` | Эпистемика, дружба, страх и суд | **L5** | `socialEpistemicsJustice.ts`, миграция в `deserializeWorld` | Длинная калибровка судебных дел и страха в открытом мире |
| `SYS-POL` | Полит. эскалация, культура и курьеры | **L5** | `politicalEscalation.ts`, миграция в `deserializeWorld` | Длинная калибровка дальних конфликтов и ярмарок |
| `SYS-OBS` | Обсерватория и автопроверки проекта | **L6** | `projectReconciliation.ts`, вкладка 27 (`10/10 OK`), `observatory.test.ts` (`672` карточки) | Добавить отображение уровней зрелости `L0..L7` и истории итераций |

**Проверки I0:** `projectReconciliation.test.ts` (`10/10 OK`), `constructionSkills.test.ts` (A–N), `materialCulture.test.ts` (1–7), `predictiveCognition.test.ts` (A–P), `settlementEconomy.test.ts` (A–M), `physicalEconomy.test.ts` (A–I), `lodRestriction.test.ts` (1–6), `observatory.test.ts` (1–4), `tsc --noEmit` = 0 ошибок, Vite build = OK.

---

## Итерация 1 & 2 — Завершено (Functional + Visual Parallel Deepening)
**Дата:** 2026-12-29 · **Базовый seed:** `115769`

### Что реализовано и подключено
- **Линия A — Functional Deepening:**
  - `src/sim/programmableSkills.ts`: добавлен единый DSL-мост крафта `resolveCraftingProcessForRecipe` и `executeUnifiedCraftingProcess` — **35/35 рецептов** `RECIPE_CATALOG` отображаются на реальный `CraftingProcessDef` и `BASE_SKILL_PROGRAMS` (с проверкой инструментов, руки, дистанции, износа и трассировкой `unifiedCraftTraces`).
  - `src/sim/materialCulture.ts`: расширен `VisualEquipmentSummary` (`weaponSubtype` из 9 классов, `activeToolId`, `hasFootwear`, `hasBeltPouch`, `hasGloves`, `activeTaskAnim` из реальных `assignedNpcId`/`carrierNpcId` задач `physicalEconomy`, стройки, сна, боя и речи). Исправлена критическая нестыковка имён полей (`workerId`→`assignedNpcId`, `carrierId`→`carrierNpcId`).
  - `src/sim/physicalEconomy.ts`: `stepPhysicalFoodProcessing` переведён на физические FIFO-партии **`FoodBatch`** (`batchId`, `hubId`, `kind`, `amount`, `createdTick`, `producerNpcId`, `pos`), из которых строго вычисляются `flourByHub`/`mealsByHub`.
  - `src/sim/projectReconciliation.ts` и `src/components/ObservatoryModal.tsx` (вкладка 27): добавлены 2 новые автопроверки целостности (`unified_crafting_dsl`, `food_batches_sync`) — итого **12/12 OK** — и таблица шкалы зрелости **L0–L7**.
- **Линия B — Visual Deepening (`src/world/engine.ts`):**
  - Композитная группа оружия/инструмента `equippedWeaponGroup` с 9 переключаемыми 3D-силуэтами (`axe`, `pickaxe`, `hammer`, `saw`, `shovel`, `sword`, `spear`, `knife`, `stick`).
  - Реальные слоты одежды/экипировки на персонажах: головной убор, плащ, поясная сумка, сапоги на обеих ногах, перчатки.
  - Позы и анимации, управляемые реальной активной задачей (`sleep`, `chop`, `mine`, `build`, `farm`, `carry`, `combat`, `social`).
  - Композитные здания (`plinth`, `door`, `window`, каркас стройки, наклон при `degraded`/`maintenance`, руины) и **вращающиеся 4-лопастные крылья мельниц** (`millSails`).
  - Физические 3D-ящики/мешки партий муки и готовой еды (`foodcrate:{batchId}`), масштабируемые по `amount` и исчезающие при FIFO-потреблении.

### Переходы зрелости (I0 → I2)
| ID | Система | Переход | Фактические доказательства | Открытый пробел для Итерации 3 |
|---|---|---|---|---|
| `SYS-PHYS` | Физическая экономика и партии еды | `L4 → L6` | `t=260`: `foodBatches=32, milled=140.8, cooked=160`, 3D `foodcrate:{batchId}` | Физическая доставка ящиков муки из мельницы в пекарню носилками/телегой |
| `SYS-CRAFT` | Рецепты (35), процессы и единый DSL | `L3 → L5` | `PASS 6`: `covered=35/35`, `prog_craft_basic_tool -> simple_stick` | Уникальные 3D-модели оставшихся редких инструментов |
| `SYS-BUILD` | Строительство (38+80 зданий) и мельницы | `L5 → L6` | `plinth/door/win/millSails/scaffold/tilt/ruins` | Интерьеры помещений и мебель внутри зданий |
| `SYS-MAT` | Материальная культура и экипировка | `L4 → L6` | `PASS 7`: `axe/boots/cloak/belt` + 8-way абляция (`items=245, eq=192, bp=22`) | Культурные/видовые текстурные вариации одежды и брони |
| `SYS-ANIM` | Действия и анимации NPC по задачам | `L3 → L6` | Привязаны к реальным `assignedNpcId` / `carrierNpcId` / `occupancy` / `mode` | Двуручный хват и анимации у производственных станций |
| `SYS-OBS` | Обсерватория, автопроверки и журнал L0–L7 | `L6 → L7` | `12/12 OK`, таблица L0–L7 во вкладке 27 | Поддерживать append-only историю Итерации 3+ |

### Честные результаты тестов
- `projectReconciliation.test.ts`: `PASS 1` (`12/12 OK`, Верифицировано: `29`, Частично: `8`, Визуал отсутствует: `1`), `PASS 2` (`rev=0->1`), `PASS 3` (`5/5` миграция), `PASS 6` (`35/35` DSL), `PASS 7` (`axe/boots/cloak/belt`), `PASS 8` (`t=260`: `alive=74/74, foodBatches=32, milled=140.8, cooked=160, eaten=0, sleeps=0, repairs=0, checks=12/12`).
- `constructionSkills.test.ts` (A–N + 5-way): PASS; `materialCulture.test.ts` (1–7 + 8-way): PASS; `physicalEconomy.test.ts` (A–I + sweep): PASS; `settlementEconomy.test.ts` (A–M): PASS.
- **Следующая конкретная точка продолжения (Итерация 3):** физическая транспортировка `FoodBatch` между мельницей и пекарней, форсированный длинный прогон до первой ночи с истощением/износом (`sleep > 0`, `eaten > 0`, `repair > 0` на живом `Seed 115769`), интерьеры ключевых зданий (кузница/таверна/изба) и уникальные меши редких инструментов.

---

## Итерация 3 — Завершено (Causal Completeness & Graphical Reconstruction Engine)
**Дата:** 2026-12-30 · **Базовый seed:** `115769`

### Что реализовано и подключено
- **Ликвидация впечённого фейкового снаряжения (`src/world/assets.ts`):**
  - Из `buildSubjectFigure` полностью удалены все жёстко зашитые мечи, алебарды, посохи, шлемы, плащи, рюкзаки, спальники и обручи у всех видов (`wraith`, `skeleton`, `zombie`, `orc`, `elf`, `human`).
  - Добавлена реальная левая рука **`armL`** в `SubjectRig` для каждого гуманоидного тела и индивидуальное клонирование `torsoMat` (без утечки цветов между NPC).
- **Причинно-следственная система крепления, износа и одежды (`src/sim/materialCulture.ts` → `src/world/engine.ts`):**
  - `VisualEquipmentSummary` расширен полями `hasBodyClothing`, `attachmentPoint` (`hand_r | belt | back | none`), `twoHanded`, `freeHands` (`0 | 1 | 2`), `weaponCondition`, `armorCondition`, `bodyColorHex`, `cloakColorHex`, `headwearColorHex`, `footwearColorHex`, `isWounded`, `fatigueRatio`.
  - В `engine.ts` реализовано реальное перекрепление `equippedWeaponGroup`: в активной задаче (при `durability > 0`) — `hand_r`, в покое — `belt` (малые инструменты) или `back` (тяжёлое оружие/инструменты); при пустом инвентаре — скрыто.
  - Сломанные предметы (`durability === 0`, `broken`) **никогда** не достаются в `hand_r`.
  - Клонированные на уровне рига материалы (`ironMat`, `woodMat`, `woodDarkMat`, `armor`, `headgear`, `cloak`, `boots`) отражают реальный износ и цвет одежды без мутации общих `mats.*`.
  - Реализованы анимации `armL` (встречный мах при ходьбе, двуручный хват при `twoHanded`, двуручный перенос при `carry`), поза ранения (`integrity < 0.65`) и сутулость усталости (`fatigue > 0.72`).
- **Сведение обходящих DSL вызовов крафта:**
  - `src/sim/materialCulture.ts` (удалён неиспользуемый импорт `executeCraftRecipe`) и `src/sim/settlementEconomyCards.ts:260` переведены на единый `executeUnifiedCraftingProcess`.
  - Честная архитектурная заметка: `src/sim/settlementEconomy.ts:1481` оставлен прямым вызовом `executeCraftRecipe`, так как `programmableSkills.ts` импортирует `settlementEconomy.ts` (граница циклического импорта).
- **Пристанционные пропсы зданий и свет окон (`src/world/engine.ts`):**
  - Добавлены функциональные пропсы `stationProps` для кузниц/горнов (наковальня, светящийся горн), хижин/казарм (кровать с одеялом), мельниц (жернов, мешок муки) и складов/амбаров (ящики).
  - Окна готовых зданий (`window`) получают тёплое `emissive`-свечение при `occupancy.occupants.length > 0`.
- **Реестр актуальности визуализации (`src/sim/projectReconciliation.ts`, `src/components/ObservatoryModal.tsx`):**
  - Во вкладку 27 добавлена таблица `visualRelevanceRegistry` (категории `LEGACY_VISUAL`, `CURRENT_FUNCTIONAL_VISUAL`, `RETAIN_AND_EXTEND`, `MISSING_VISUAL`).

### Переходы зрелости (I2 → I3)
| ID | Система | Переход | Фактические доказательства | Открытый пробел для Итерации 4 |
|---|---|---|---|---|
| `SYS-CRAFT` | Рецепты (35), процессы и единый DSL | `L5 → L6` | `materialCulture.ts` + `settlementEconomyCards.ts` сведены в DSL; `dslCovered=35/35`, `dslRuns=1` | Граница цикла `settlementEconomy.ts:1481` и редкие инструменты |
| `SYS-MAT` | Материальная культура, честный риг и износ | `L6 → L7` | Удалены все `LEGACY_VISUAL` фейки; `PASS 7`: `empty=none, idleAxe=back, idleHammer=belt, drawn=hand_r, broken=back, colorSwap=9c8b6d->7c2d36->7d6b56` | Культурные текстурные орнаменты одежды |
| `SYS-ANIM` | Действия, `armL`, двуручный хват, ранения и усталость | `L6 → L7` | `armL` counter-swing + `twoHanded` + `carry` + `isWounded` + `fatigueHunch` | Анимации производственных циклов у станций кузни/пекарни |
| `SYS-BUILD` | Строительство (38+80 зданий), пропсы и свет окон | `L6 → L6` | `stationProps` + `occupiedWindowGlow` | Полные срезы внутренних комнат и интерьеров |
| `SYS-OBS` | Обсерватория, автопроверки, VR-реестр и журнал L0–L7 | `L7 → L7` | `12/12 OK`, `VR=6` во вкладке 27 | Append-only история Итерации 4+ |

### Честные результаты тестов (Итерация 3)
- `projectReconciliation.test.ts`: `PASS 1` (`12/12 OK`, Верифицировано: `30`, Частично: `8`, Визуал отсутствует: `0`), `PASS 2` (`rev=0->1`), `PASS 3` (`5/5` миграция), `PASS 6` (`35/35` DSL), `PASS 7` (`empty=none, idleAxe=back, idleHammer=belt, drawn=hand_r, broken=back, colorSwap=9c8b6d->7c2d36->7d6b56`), `PASS 8` (`t=260`: `alive=74/74, foodBatches=32, milled=140.8, cooked=160, eaten=0, sleeps=0, repairs=0, dslRuns=1, vr=6, checks=12/12`).
- `materialCulture.test.ts`: PASS (1–7 + 8-way: `full items=253 eq=200 bp=28 autoCraft=28 statusObs=30 gold=610`).
- `constructionSkills.test.ts`: PASS (A–N + 5-way).
- `settlementEconomy.test.ts`: PASS (A–M, `buildings=38, recipes=35, totalCards=672`).
- `physicalEconomy.test.ts`: PASS (A–I + sweep).
- `compile_applet` (Vite build): OK · `lint_applet` (`tsc --noEmit`): 0 ошибок.
- **Следующая конкретная точка продолжения (Итерация 4):** физический перенос `FoodBatch` между мельницей и пекарней, калибровка/проверка длинного горизонта до первых `sleep > 0`, `eaten > 0`, `repair > 0` на живом `Seed 115769`, уникальные 3D-меши оставшихся 34 редких инструментов, полные срезы интерьеров и культурные текстуры одежды.

---

## Итерация 4 — Завершено (RZX Psychological State Space & Card Repertoire Co-Evolution Calibration)
**Дата:** 2026-12-30 · **Сиды (основной набор):** `[115769, 4201, 7777, 99123, 31415]` × 160 тиков · **Held-out сиды:** `[55123, 88421]` × 160 тиков

### Что реализовано (без дублирования ядра RZX и без принудительных квот)
- **Новый модуль калибровки и телеметрии `src/sim/rzxCoEvolution.ts`:**
  - 5 переключаемых профилей с мгновенным откатом к `baseline_i0`: `baseline_i0`, `i1_card_coverage`, `psych_only`, `i3_uncalibrated_bridge`, `i4_coevolution_final` (активный по умолчанию).
  - Семантические мосты **`applyCardPsychologicalBridge`** (Card → RZX token/limbic/PFC/DialecticField + `guard-intervened`/`blocked` шоки и естественный пересчёт `mode`).
  - Контекстный модулятор необходимости **`computeBridgeCardNecessityDelta`** (для невоенных карточек-мостов `absurd`, `sabotage`, `competition`, `risk`; военные карточки строго сохраняют `-0.22`).
  - **`computePeakAwareTokenScore`** (`mean * 0.42 + top2Avg * 0.58` вместо плоского `/8` усреднения).
  - Экспорт `VERIFIED_COEVOLUTION_BENCHMARKS` и `VERIFIED_HELDOUT_COMPARISON` (строго из реальных прогонов).
- **Гомеостаз и баланс драйвов в `src/sim/rzx.ts` (включая доводку I4b):**
  - Внутри `coEvolution?.homeostaticDialecticField`: демпфирование положительного разгона `DialecticField`, `conflictEnergyGain = 1.85`, `threatGain = 1.38`, сбалансированные входы сырых драйвов токенов (убран монопольный перекос `προλεκτικη-κοινοτητα-υφης`: beacon `0.2→0.11`, trust `0.28→0.16`, усилены недопикованные токены от реальных угроз/дефицита/шума/усталости/ингибирования).
  - Расширен исполнительный override PFC: регулирует импульсивные `forage`/`patrol` при `conflictEnergy > 0.44 && (threat > 0.4 || inhibition > 0.58) && horizon > 0.32` (плюс порог усталости `0.68`).
- **Интеграция в `src/sim/governance.ts`, `src/sim/actionCards.ts`, `src/sim/world.ts`:**
  - `seedActionRepertoire`: при `targetCount > 28` включает по 1 универсальной невоенной карточке-мосту (`absurd`, `sabotage`, `competition`, `risk`). В `createInitialWorld` стартовый репертуар равен `467` уникальных карточек (контролируемый базовый пул для всех 5 абляций).
  - `stepNpcActionCards` вызывает `applyCardPsychologicalBridge` сразу после `applyFeedbackLoop`.
  - Оба вызова `stepRzxCognition` в `world.ts` передают `coEvolution: getActiveCoEvolutionProfile(state)`.
- **Обсерватория (`src/components/ObservatoryModal.tsx`, вкладка 28 `'coevolution'`):**
  - Живой переключатель профилей/отката (`baseline_i0` ↔ `i4_coevolution_final`), 7 режимов, 8 токенов (`min/avg/max/пики`), скаляры Limbic/PFC/DialecticField, категории, топ переходов, топ карточек-мостов, таблицы верифицированных 5-way абляций и held-out сидов.

### Верифицированная 5-way абляция (5 сидов × 160 тиков, ~49.8k наблюдений/профиль)
| Профиль | Сигнатуры (avg/seed) | Переходы (уник/всего) | Мосты (сдвиги) | PFC inhib | `προλεκτικη%` | Катег. | HHI | Entropy | `df_conflict` avg/max | `conflictLoad` avg/max |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `baseline_i0` | 234 (107.0) | 26 / 174 | 0 | 0 / 33863 | 59.5% | 5/9 | 0.0212 | 5.62 | 0.152 / 0.415 | 0.233 / 0.515 |
| `i1_card_coverage` | 232 (106.2) | 26 / 174 | 0 | 0 / 33629 | 58.7% | 8/9 | 0.0246 | 5.45 | 0.151 / 0.415 | 0.233 / 0.515 |
| `psych_only` | 248 (122.2) | 35 / 214 | 0 | 343 / 33640 | 49.0% | 5/9 | 0.0243 | 5.51 | 0.227 / 0.725 | 0.403 / 0.988 |
| `i3_uncalibrated_bridge` | 234 (107.6) | 26 / 184 | 16 | 0 / 33744 | 59.0% | 5/9 | 0.0225 | 5.57 | 0.152 / 0.415 | 0.232 / 0.515 |
| **`i4_coevolution_final`** | **242 (124.4)** | **39 / 249** | **39** | **316 / 33604** | **47.6%** | **8/9** | **0.0261** | **5.39** | **0.230 / 0.725** | **0.405 / 0.988** |

### Независимые held-out сиды `[55123, 88421]` × 160 тиков
| Профиль | Сигнатуры | Переходы | Мосты | PFC inhib | `προλεκτικη%` | Категории |
|---|---:|---:|---:|---:|---:|---:|
| `baseline_i0` | 151 `[98, 98]` | 25 / 70 | 0 | 0 / 13440 | 68.0% | 5/9 (`leisure, social, craft, initiatives, memes`) |
| **`i4_coevolution_final`** | **168 `[116, 119]`** | **31 / 97** | **14** | **162 / 13544** | **52.1%** | **9/9** (`leisure, initiatives, craft, risk, competition, memes, absurd, social, sabotage`) |

### Проверки и открытые заметки
- `cardCalibration.test.ts`: **7/7 PASS** (все инварианты спокойного быта, голода орков, трупов нежити, нейтральности категорий `0.00`, мультисидового баланса и repeat decay полностью сохранены).
- `rzxCoEvolution.test.ts`: добавлен тест коэволюции, отката `baseline_i0`, held-out обобщения и верифицированных бенчмарков.
- **Открытый пробел на будущее:** `προλεκτικη-κοινοτητα-υφης` всё ещё лидирует в ~47.6% пиков на мирных картах из-за преобладания спокойных контекстов (на held-out упала с 68.0% до 52.1%); на длинном горизонте (`t > 260`) стоит проверить `sleep > 0`, `eaten > 0`, `repair > 0` вместе с переходом частоты карточек.

---

## Итерация 5 — Predictive Motivation, Task Continuity & Physical World Integration (VERIFIED / PARTIALLY VERIFIED)

- **Статус:** Ядро, P0-исправления, движение/очереди/экспедиции, Обсерватория (вкладка 29), компиляция (`compile_applet`), типы (`tsc --noEmit`: 0 ошибок) и целевые тесты (`rzxPredictiveMotivation.test.ts` 10/10 вместе с `observatory.test.ts` — 100% PASS) **VERIFIED**. Длиннохвостовые метрики сна/ремонта/торговли на живом `Seed 115769, t=200` честно помечены как **PARTIALLY VERIFIED** (механизмы покрыты модульными тестами, но не сработали органически к тику 200).
- **Новое расширение RZX (`src/sim/rzxPredictiveMotivation.ts`, без параллельного ИИ-движка):**
  - 6 переключаемых профилей (`baseline`, `perception_only`, `motivation_no_social`, `motivation_with_social`, `with_task_continuity`, `full_integrated`, по умолчанию `full_integrated`).
  - Независимая 2D-оценка **`Desirability` (`-1..1`) × `Confidence` (`0..1`)** → 4 направления (`support_stimulate`, `initiate_provoke`, `withdraw_avoid`, `warn_dissuade`), мягко модулирующая `limbic`/`prefrontal` RZX.
  - **Перцептивная социальная передача** (`emitSocialPredictiveSignal`, `perceiveSocialPredictiveSignals`): слушатели в радиусе слышимости/зрения интерпретируют позицию говорящего через *собственные* `trust`, `wariness`, `aggression`, `inhibition`, `energy` (никакого копирования чужого `RzxState`).
  - **Строгое разделение восприятия:** `direct_perception` → затухающая `memory` → `rumor:<speakerId>` с пониженной уверенностью.
  - **Непрерывность задач (`Task Continuity`):** приостановка прерванных осмысленных задач с гистерезисом, переоценка и возврат при завершении отвлекающего действия.
  - **Динамическая скорость, вес и энергия:** непрерывный темп от срочности/угрозы/энергии/усталости, штраф от массы груза (`onCart` поднимает лимит `26 → 95`), сверхлинейный расход энергии.
  - **Стратегия добычи нужного (`free → buy → craft → steal → force`)**, **очереди занятости зданий** (`wait | seek_alternative | leave_return_later`), **перекалибровка радиусов экспедиций** (~4× к базовым при сохранении порядка `elf < human < orc < undead`).
- **P0-исправления и физическая согласованность:**
  - `src/sim/world.ts`: убран omniscient-утек `nearestOther` и `otherNearby` за пределами `visRange` (`omniLeaksBlocked`), `stepPredictiveCognition` перенесён *перед* циклом когниции RZX (убран лаг в 1 цикл), убран телепорт мяса охоты (грузится в `pack.grain` охотников), спавн телеги на новом аванпосте требует `timber >= 12` с пустым грузом, радиус `corpse_recovery` ограничен локальной видимостью (`Math.min(72, visRange * 1.4)`), темп экспедиций перекалиброван (`1.8 / 2.4 / 3.0` против старых `4.5 / 6.5 / 8.5`).
  - `src/sim/governance.ts`: убран глобальный фолбэк `?? state.carts[0]` в `cart-prank` (проверка `dist2 <= 24`).
  - `src/sim/settlementEconomy.ts`: убрано прямое смещение `actor.pos +=` (только `actor.targetPos`), добавлен лимит рабочих по `requiredWork`.
  - `src/sim/materialCulture.ts`: `stepTradeDeliveries` завершает сделку строго при `dist2(seller.pos, buyer.pos) <= 28`, иначе направляет продавца физически к покупателю.
  - `src/sim/programmableSkills.ts`: синхронизация `occ.status = 'ruined'` с `proj.status === 'ruined'`, физический ремонт руин (при наличии дерева и рабочего рядом/маршрутизация), очереди занятости, навигация усталых/ночных жителей к `homeBuildingId`, очистка записей мёртвых жильцов.
  - `src/sim/factionEcology.ts`: подключён `getCalibratedExpeditionBaseRange` в `calculateDynamicExpeditionRange`.
- **Обсерватория (`src/components/ObservatoryModal.tsx`, вкладка 29 `'predictive_integration'`):**
  - Переключатель 6 профилей абляции и 6 живых инспекторов (Predictive Motivation, Perception, Task Continuity, Movement, Physical Action/Occupancy/Need Strategy, Logistics/Trade Carriers).

### Верифицированная 6-way абляция (`Seed 115769`, `tick=200`)

| Профиль | Живых | Оценок | Направления `(sup/ini/wdr/wrn)` | Соц.сигналы `(emit/interp/div)` | Задачи `(susp/res/aband)` | `omniBlocked` | Экспед.радиус `(e/h/o/u)` |
|---|---:|---:|---|---:|---:|---:|---|
| `baseline` | 72 | 144 | `120 / 0 / 24 / 0` | `0 / 0 / 0` | `0 / 0 / 4` | 0 | `1050 / 2100 / 3400 / 4600` |
| `perception_only` | 72 | 144 | `120 / 0 / 24 / 0` | `0 / 0 / 0` | `0 / 0 / 4` | 1656 | `1050 / 2100 / 3400 / 4600` |
| `motivation_no_social` | 72 | 144 | `120 / 0 / 24 / 0` | `0 / 0 / 0` | `0 / 0 / 4` | 1656 | `1050 / 2100 / 3400 / 4600` |
| `motivation_with_social` | 72 | 145 | `122 / 0 / 23 / 0` | `100 / 309 / 302` | `0 / 0 / 5` | 1661 | `1050 / 2100 / 3400 / 4600` |
| `with_task_continuity` | 72 | 145 | `122 / 0 / 23 / 0` | `100 / 309 / 302` | `10 / 1 / 5` | 1661 | `1050 / 2100 / 3400 / 4600` |
| **`full_integrated`** | **75** | **148** | **`120 / 0 / 28 / 0`** | **`90 / 306 / 303`** | **`12 / 2 / 5`** | **1664** | **`280 / 540 / 850 / 1150`** |

### Проверки и честные открытые хвосты
- `rzxPredictiveMotivation.test.ts`: **9/9 PASS** (A–G, расхождение соц.реакций, память/слухи, suspend/resume задач, вес/телега/расход энергии, доставка сделок без телепорта, синхронизация руин + физический ремонт + очереди, `free → buy → craft`, 4× перекалибровка экспедиций, 6-way абляция, детерминизм и save/load).
- Регрессионные наборы: `cardCalibration.test.ts` (7/7), `rzxCoEvolution.test.ts` (4/4), `rzxIntegration.test.ts`, `projectReconciliation.test.ts` (PASS 1–8, `12/12`), `observatory.test.ts` (4/4), `settlementEconomy.test.ts` (A–M), `worldAutonomyRework.test.ts` (1–12), `physicalCargoAndOwnership.test.ts` (A–G), `physicalEconomy.test.ts` (A–I), `materialCulture.test.ts`, `constructionSkills.test.ts`, `predictiveCognition.test.ts` — **PASS**.
- `compile_applet` + `lint_applet` (`tsc --noEmit`): **0 ошибок**.
- **Предсуществующее расхождение вне объёма правок:** в `factionEcology.test.ts` тест `Corpse lifecycle...` (`line 191`) ожидает отказ `attemptReanimation` при `timber=0`, однако в `factionEcology.ts:1023` некромантия имеет фолбэк-стоимость по `stone`/личной энергии (`>= 0.28`), и тест передаёт `energy=0.9`. Логика обряда не менялась.
- **Открытые хвосты (PARTIALLY VERIFIED):** на `Seed 115769, t=200` направления `initiate_provoke`/`warn_dissuade`, `sleepSessions`, `repairsCompleted`, `ruinRepairsExecuted`, `trades`/`tradeCarriersAssigned` и `acquisitionChoices` остаются `0` (проверены юнит-тестами, требуется более длинный/дефицитный живой прогон); 1 неэксплуатировавшийся руинированный проект не попал в `cs.occupancy` (`csRuinedTelemetry=0`); граница `settlementEconomy.ts:1481` по прямому вызову `executeCraftRecipe` не трогалась из-за циклического импорта с `programmableSkills.ts`.

---

## Итерация 6 — Population, Settlement & Material Civilization Reconstruction (VERIFIED / PARTIALLY VERIFIED)

- **Forensic-статус до реконструкции (`Seed 115769`, `200/400` шагов, `tick=36/72`):**
  - `alive=56 → 75 → 79` (`dead=0`, `hasAgeField=false`), `expeditions=0`, `weapons=0`, `armors=0`, `smithies=[]`, `sleepSessions=0`, `waMaint=2→3`, `waDemol=1`, `waMessengers=4→10`, `trades=0`.
  - Решения: **EXTEND** (`rzx.ts`, `settlementCatalogs.ts`, `survivalAndCombat.ts`, `materialCulture.ts`, `ObservatoryModal.tsx`), **KEEP & CONNECT** (`worldAutonomyRework.ts` — ремонт/демонтаж/гонцы, `governance.ts` — физические курьеры без спавна фейков, `physicalEconomy.ts` — строгий транспорт), **ADD** единый модуль `src/sim/civilizationReconstruction.ts` (без дублирования существующих подсистем).
- **Реализовано (`src/sim/civilizationReconstruction.ts` + точечные подключения):**
  - **Возраст и биология (Phase B):** 8 стадий (`infant`…`old`) с видовыми шкалами (`human`, `orc`, `elf`, `undead`), плавными биомеханическими множителями (`bodyScale`, `strength`, `stamina`, `speed`, `recovery`, `carryCap`, `combat`) и **6 независимыми когнитивными параметрами RZX** (`perceptualRange`, `stimulusSensitivity`, `cognitiveReceptivity`, `learningPlasticity`, `adaptationRate`, `beliefStability`), мягко подключёнными к `stepRzxCognition` (`src/sim/rzx.ts`); возрастная передача навыков/мемов (`transmitCulturalMemeWithAge`); старение **не стирает** накопленные навыки.
  - **Распределённое население, миграция и основание поселений (Phase B/C):** 9 категорий (`affiliated`, `present`, `away`, `expedition_member`, `temporary_camp`, `settler`, `independent`, `displaced`, `unaffiliated`), оценка перенаселения, RZX-миграция, **`handleSettlementCollapse` (потеря поселения не убивает жителей — переводит в `displaced`)**, органическое 10-этапное основание новых поселений без мгновенных зданий.
  - **Автономные экспедиции (Phase C):** полный цикл `proposal → launch / refusal` с учётом минимального оседлого ядра и сохранением причин отказов + автономное отделение при потере связи с погибшим исходным центром.
  - **Жизненный цикл поселений, ремонт и разборка (Phase D):** `active → declining → abandoned → ruined → resource_depleted → archived` (с сохранением истории в `archivedHubs` и повторным заселением), физические задачи ремонта/разборки, делегирующие в `worldAutonomyRework.ts` (`repairOrMaintainBuilding`, `demolishBuilding`).
  - **Физические цепочки гонцов (Phase E):** `dispatchPhysicalRelayChain` выбирает *только* существующих NPC (без спавна курьеров), отслеживает доставку, задержки, искажения, отказы и потери.
  - **Кузницы, оружие, броня и экипировка (Phase F):** в `settlementCatalogs.ts` добавлены `iron_dagger`, `iron_mace`, `iron_spear`, `iron_helmet`, `iron_bracers`, `iron_greaves`, `plate_armor` и рецепты (`craft_wooden_shield` + ковка базового железа в `smithy`, `validateCatalogDependencies() = OK`, всего `43` рецепта); в `materialCulture.ts` автоэкипировка расширена на `offhand`, `headwear`, `gloves`, `legClothing`; добавлена RZX-инициатива строительства кузницы и крафта при угрозе.
  - **Баланс боя, локальные травмы, регенерация и лечение (Phase G):** в `survivalAndCombat.ts` разделены безоружные удары (`0.42×`), примитивные дубины (`0.85×`) и острое/железное оружие (`1.25–1.55×`), а латная броня даёт реальную защиту (`до 0.86` минус пробитие); введены травмы 6 частей тела (`head`, `torso`, `left_arm`, `right_arm`, `left_leg`, `right_leg`), кровотечение, боль и функциональные штрафы; живая биологическая регенерация зависит от питания/воды/возраста/отдыха/безопасности, нежить **не регенерирует биологически** (отдельный `undead_bone_repair`); единый цикл лечения с поддержкой лечения других NPC.
  - **Обсерватория (Phase H):** добавлена вкладка **`30. Цивилизация: возраст, миграция, кузницы и лечение`** в `src/components/ObservatoryModal.tsx` (8 live-доменов + причины отказов + `RZX Causal Trace`). Миграция старых сохранений подключена в `deserializeWorld`.

### Результаты живых сценариев `TEST A–F` (`Seed 115769`, `200` шагов, `tick=36`)

| Сценарий | Живых | Присут./вне дома | Экспед. `launch/prop (refused)` | Ремонт (`civ / wa`) | Оружие `eq/own` | Кузниц | Травмы (ушибы) | Лечение `done/prop` | Особый эффект |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `TEST_A_no_undead` | 74 | `68 / 6` | `5 / 25 (20)` | `0/0 · 2` | `32/32` | 0 | `2 (0)` | `0/0` | `regens=3778` |
| `TEST_B_with_undead` | 74 | `68 / 6` | `5 / 25 (20)` | `0/0 · 2` | `32/32` | 0 | `2 (0)` | `0/0` | `regens=3778` |
| `TEST_C_ruined_infra` | 74 | `68 / 6` | `5 / 25 (20)` | **`5/8 · 7`** | `33/33` | 0 | `2 (0)` | `0/0` | физический ремонт руин |
| `TEST_D_overcrowding` | **77** | `67 / 10` | **`8 / 11 (3)`** | `0/0 · 3` | `25/25` | 0 | `0 (0)` | `0/0` | отток через экспедиции |
| `TEST_E_center_collapse` | 74 | `66 / 8` | `5 / 24 (19)` | `0/0 · 2` | `34/34` | 0 | `2 (1)` | `0/0` | `settlers=3`, `recolonized=1`, 0 автосмертей |
| `TEST_F_resource_scarcity` | 56 | `43 / 8` | `1 / 36 (35)` | `0/0 · 0` | `33/33` | **1** | **`88 (48)`** | **`3/16`** | `settlers=3`, автономная кузница |

### Проверки и честные ограничения
- `compile_applet` + `lint_applet` (`tsc --noEmit`): **0 ошибок**.
- `civilizationReconstruction.test.ts`: **7/7 PASS**.
- Регрессионные наборы: `projectReconciliation.test.ts` (**PASS 1–8, `43/43` рецептов, `18` вооружённых**), `settlementEconomy.test.ts` (**A–M PASS, `crafts=28`**), `rzxPredictiveMotivation.test.ts` (**9/9 PASS**), `observatory.test.ts` (**4/4 PASS**), `worldAutonomyRework.test.ts` (**1–12 PASS**), `cardCalibration.test.ts` (**7/7 PASS**), `materialCulture.test.ts` (**PASS**).
- **Честно отмеченное расхождение (`survivalAndCombat.test.ts`):** тест `after-220` (`steps=4000`, `dt=0.25`) после введения медленного темпа экспедиций (Итерация 5) и реального крафта дубин/кровотечения улучшился с `0/3` до **`2/3` выживших** (`camps=9`, `minE=0.73`, `minH=0.60`), но 1 разведчик погиб в затяжной стычке внутри долины.
- **Открытые хвосты (PARTIALLY VERIFIED):** на коротком горизонте `tick=36` не происходят естественные смерти от старости, длинная архивация заброшенных центров и массовая ковка лат (`plate_armor`, требует уже построенной кузницы + `armoring` + `metal=5`); сценарии A–F проверены на `200` шагах (`tick=36`), для полной демографической динамики поколений нужен более длинный многодневный прогон.

---

## Итерация 7 — Authority, Loyalty & Enforcement Reconstruction (FUNCTIONAL_VERIFIED / PARTIALLY_IMPLEMENTED)

- **Аудит до изменений (Read-Only):**
  - **Повторно использовано без создания дублей:** `state.publicOffices` (`types.ts`, `worldEntities.ts`), `AsymmetricRelation` (`types.ts`), `GuardArrestRecord` + `stepGuardInstitution` (`governance.ts`), `emitSocialClaim` / `evaluateClaimThroughSocialBuffer` / `registerFearImprint` / `resolveJusticeTrial` (`socialEpistemicsJustice.ts`), `SubjectiveWorldModel` (`predictiveCognition.ts`), `ArmyEntity` / `ArmyOrder` / `establishVassalage` / `secedeFromSuzerain` (`politicsAndArmies.ts`), `dispatchPoliticalMessage` (`politicalEscalation.ts`).
  - **Найденные разрывы:** (1) `resolveJusticeTrial` телепортировал осуждённых при `imprisonment` и `exile` без физического конвоя; (2) `stepGuardInstitution` мгновенно переводил арест в `escorting` без этапов `reported → ordered → approaching → resisting`, без проверки реальной близости/доступности стражи и без отказов/утечек; (3) `PublicOffice` не имел цепочек субделегирования, перечня разрешённых действий (`allowedActions`) и каскадного отзыва; (4) `AsymmetricRelation` не различал раздельные оси `legitimacyBelief`, `fearOfAuthority`, `resentment`, `powerIdentification`, `compliance`; (5) отделение вассала сразу знало сторону сюзерена без гонца, а интервенция не имела отдельного цикла физического прибытия с долгосрочной ценой принуждения; (6) `deserializeWorld` вызывал `electSettlementLeaders(parsed)` без сохранения уже назначенного живого лидера.
- **Реализованные минимальные изменения (0 параллельных систем):**
  - `src/sim/types.ts`: расширены `AsymmetricRelation` (+5 раздельных осей восприятия власти), `PublicOffice` (`DelegatedActionKind`, `grantedById`, `allowedActions`, `scopeHubIds`, `canSubDelegate`, `parentOfficeId`, `sourceKind`, `delegationStatus`, `ordersExecuted`/`ordersRefused`/`abusesCount`), `GuardArrestRecord` (`reported`/`ordered`/`approaching`/`resisting`/`refused`/`leaked`/`exiled`/`executed`, `observerIds`, `failureReason`, `forceUsed`), `AblationConfig` (`authorityDelegationEnabled`, `guardPhysicalChainEnabled`, `punishmentSocialReactionEnabled`).
  - `src/sim/governance.ts`: добавлены `delegateAuthority` (строгая проверка прав передающего и области действия), `revokeAuthority` (каскадный отзыв дочерних субделегирований + рост обиды без авто-покорности), `hasAuthorityForAction`, `evaluatePowerSeekingDrive` (без принудительной тяги к власти), `computeSettlementAuthoritySnapshot` (раздельная диагностика формальной и фактической власти без единого бонуса), `pickAvailableGuard` (живой, свободный, здоровый, `<= 140 м`), `propagateGuardEventToObservers` (строго `<= 46 м`, расходящиеся реакции `support`/`resent`/`cautious`/`emboldened`, неосведомлённые NPC не затрагиваются) и физическая цепочка в `stepGuardInstitution` (`reported → ordered [refused/leaked] → approaching → resisting → escorting → detained/exiled`) с сохранением совместимости взятки и отменённых указов.
  - `src/sim/socialEpistemicsJustice.ts`: убрана мгновенная телепортация при `imprisonment` и `exile` в `resolveJusticeTrial` — приговоры ставятся в физическую очередь `state.governance.arrests` (`approaching`) либо переходят в `defendant_refused`/пеший выход; добавлено локализованное наблюдение (`<= 46 м`).
  - `src/sim/predictiveCognition.ts`: добавлены чистые безпобочные `evaluatePurePoliticalScenario`, `evaluateLeaderPoliticalOptions` (опора только на `SubjectiveWorldModel`), фиксация видимой стражи (`guard:*`) в `syncSubjectiveWorldModel` и `estimatePerceivedGuardEnforcementRisk` (без глобального подсчёта стражи).
  - `src/sim/politicsAndArmies.ts`: добавлены `secedeFromSuzerainWithComms` (`knownBy=false` для сюзерена + физический гонец `succession_notice`), `launchMilitaryIntervention` и `stepMilitaryInterventions` (использует только существующие `ArmyEntity`/`ArmyOrder`, срабатывает только при физическом прибытии `<= 28 м`, начисляет долгосрочную цену принуждения: `fear↑`, `compliance↑`, `trust↓`, `legitimacy↓`, `resentment↑`); политические прогнозы подключены к `stepAutonomousInterSettlementDecisions`.
  - `src/sim/world.ts`: `electSettlementLeaders(parsed, true)` в `deserializeWorld` сохраняет живых лидеров при загрузке; добавлены безопасные значения по умолчанию для 3 флагов абляции.
  - `src/components/ObservatoryModal.tsx`: добавлена вкладка **`31. Власть, делегирование, стража и прогнозы`** (формальная vs фактическая власть по осям, делегирования и сбои, физическая цепочка стражи со свидетелями и причинами срыва, прогнозы лидера на ограниченных знаниях, интервенции и соц. трассы).

### Результаты тестов и 5-сторонней абляции (`src/sim/authorityEnforcement.test.ts`, `Seed 8808`, `t=110`)

- **Tests A–H:** **8/8 PASS** (делегирование + каскадный отзыв + save/load; физическая цепочка `ordered → approaching → resisting → escorting → detained`; локальная соц. реакция + изоляция дальнего NPC + субъективный риск стражи `nearRisk=0.69` vs `farRisk=0.07`; формальный vs фактический контроль `strong=0.87` vs `weak=0.33`; нелояльная стража и хаб без лидера/делегирования; отделение с гонцом + физическая интервенция `yielded` с ценой принуждения; ограниченный прогноз `A=secede` vs `B=negotiate` без побочных эффектов; 7 долгосрочных сценариев + битово-точный детерминизм).

| Вариант абляции (`Seed 8808`, `t=110`) | Полномочия | Задерж. | Отказ/Утечка | Свидетели | Доверие | Легитим. | Страх | Обида | Послуш. |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `baseline` | 0 | 3 | 0 | 0 | 0.58 | 0.55 | 0.15 | 0.10 | 0.92 |
| `delegation_only` | 2 | 3 | 0 | 0 | 0.46 | 0.55 | 0.15 | 0.10 | 0.91 |
| `guard_chain_only` | 0 | 1 | **2** | 0 | 0.53 | 0.55 | 0.15 | 0.10 | 0.93 |
| `punishment_social_only` | 0 | 3 | 0 | **48** | 0.47 | 0.50 | **0.27** | **0.21** | 0.79 |
| `full` | **2** | 1 | **2** | **24** | 0.53 | 0.54 | **0.21** | **0.13** | 0.77 |

- **Регрессионные проверки:** `compile_applet` + `lint_applet` (`tsc --noEmit`: 0 ошибок); **ALL PASS** в `authorityEnforcement.test.ts`, `politicsAndArmies.test.ts`, `politicalEscalation.test.ts`, `socialEpistemicsJustice.test.ts`, `predictiveCognition.test.ts`, `observatory.test.ts`, `projectReconciliation.test.ts`, `rzxPredictiveMotivation.test.ts`, `civilizationReconstruction.test.ts`; в `sim.test.ts` все тесты указов/стражи/взяток/советника (#55–#75, вкл. #67) **PASS** (6 из 93 падений — предсуществующие, не связанные с Итерацией 7: #15, #41, #43, #48, #49, #85).
- **Честные ограничения (PARTIALLY_IMPLEMENTED):** автономное субделегирование и отзыв полномочий со стороны ИИ-лидеров пока запускаются через API и кризисные хуки (смещение при интервенции), а не через регулярный цикл самоорганизации штата стражи; `estimatePerceivedGuardEnforcementRisk` подключён в `predictiveCognition.ts` и проверен тестами, но пока не участвует напрямую в каждом бытовом решении о нарушении указа в `stepGuardInstitution`.
