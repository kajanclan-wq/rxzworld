# RZX_ARCHITECTURE_MAP.md
# Техническая карта исходников, модулей, точек входа, `stepWorld`, LOD, сохранения и тестов

*Приложение №1 к [RZX_SCIENTIFIC_GRAND_AUDIT.md](./RZX_SCIENTIFIC_GRAND_AUDIT.md).*  
*Статус всех числовых данных ниже: `CONFIRMED` (извлечено прямым подсчётом строк `wc -l`, `grep` и анализом импортов в репозитории).*

---

## 1. Дерево исходников и статистика объёма

- **Всего TypeScript / TSX кода в `src/`:** `116 217` строк.
- **Рабочие модули симуляции (`src/sim/*.ts`, кроме `*.test.ts`):** `56` файлов.
- **Тестовые наборы (`src/sim/*.test.ts`):** `37` файлов, `167` тест-кейсов (`test(` / `it(`).
- **3D-рендеринг (`src/world/`):** `3` файла (`4 502` строки).
- **Аудио/просодия (`src/audio/`):** `1` файл (`355` строк).
- **UI и оболочка (`src/App.tsx` + `src/components/`):** `12` файлов (`12 091` строка).
- **Предсуществующие проектные отчёты (`RZX_*.md`):** `19` файлов в корне репозитория.

---

## 2. Полный реестр модулей `src/sim/` (56 рабочих файлов)

| Кластер | Файл (`src/sim/`) | Строк | Вызывается в `world.ts` / живом цикле? | Назначение |
|---|---|---:|---|---|
| **Ядро мира** | `world.ts` | 7 588 | Точка входа (`createInitialWorld`, `stepWorld`) | Главный цикл мира, оркестрация подсистем, сохранение/загрузка, метрики |
| **Ядро мира** | `types.ts` | 4 682 | Импортируется везде | Центральные интерфейсы (`WorldState`, `Subject`, `RzxState`, `AblationConfig` и др.) |
| **Ядро мира** | `worldEntities.ts` | 1 521 | `CONFIRMED` | Спавн/конструкторы сущностей, поселений, хабов, фауны, предметов |
| **Ядро мира** | `terrain.ts` | 155 | `CONFIRMED` | Высотная карта, биомы, проходимость ландшафта |
| **RZX и мозг** | `rzx.ts` | 3 093 | `CONFIRMED` (`world.ts:4870+`) | Ядро RZX: 8 токенов, MetaSyntax, DialecticField (6 оп.), 10 операторов, 7 режимов, Mirror, Limbic, PFC, Left/Right, FeedbackLoop |
| **RZX и мозг** | `rzxPredictiveMotivation.ts` | 2 137 | `CONFIRMED` | Интеграция предиктивных моделей с мотивацией RZX (`__rzxPredictiveIntegration`) |
| **RZX и мозг** | `hesolEmotions.ts` | 1 678 | `CONFIRMED` | Трёхуровневая эмоциональная система HESOL (реакции, состояния, тенденции, регуляция, невербалика) |
| **RZX и мозг** | `predictiveCognition.ts` | 1 471 | `CONFIRMED` | Субъективная модель мира, генерация и проверка прогнозов (`__predictiveCognition`) |
| **RZX и мозг** | `brainCore.ts` | 1 412 | `CONFIRMED` (92 точки вызова) | Центральный маршрутизатор директив (`requestNpcDirective`), PFC-арбитраж, конкуренция мотиваций |
| **RZX и мозг** | `rzxCoEvolution.ts` | 1 008 | `CONFIRMED` | Гомеостатическое демпфирование `DialecticField`, коэволюция когнитивных структур |
| **Коммуникация и поиск** | `relationalCommunication.ts` | 3 728 | `CONFIRMED` | Структурированные речевые акты, отчёты, разговоры, передача сведений (`relationalComm`) |
| **Коммуникация и поиск** | `intentSearch.ts` | 3 456 | `CONFIRMED` | Пространственная память с защищёнными слотами, персональная память, социальные расспросы и перенаправления |
| **Коммуникация и поиск** | `socialEpistemicsJustice.ts` | 1 663 | `CONFIRMED` | Эпистемические профили, улики, ложь, суды, судьи, коррупция, страх, 137 социальных карточек |
| **Коммуникация и поиск** | `socialNetworkDialogue.ts` | 1 022 | `CONFIRMED` | Знакомства через посредников, брокеры связей, репутационная гордость, очередь реплик (`dialogueFloor`) |
| **Коммуникация и поиск** | `ucolAcoustics.ts` | 668 | `CONFIRMED` | Физическое затухание звука, AOE-подслушивание, шум среды, невербальный канал |
| **Физиология, бой и экология** | `factionEcology.ts` | 1 892 | `CONFIRMED` | Экология фракций и межфракционные ресурсные ниши |
| **Физиология, бой и экология** | `survivalAndCombat.ts` | 1 780 | `CONFIRMED` | Базовое выживание (голод, жажда, холод, укрытие) и боевые столкновения |
| **Физиология, бой и экология** | `physiologyCombat.ts` | 1 581 | `CONFIRMED` | Кровопотеря, шок, слабость, сознание, позы, перевязка, коллизии толпы, поиск оружия |
| **Физиология, бой и экология** | `speciesHostility.ts` | 1 448 | `CONFIRMED` | Межвидовая настороженность, конфликты и эскалация видов |
| **Физиология, бой и экология** | `worldEcology.ts` | 921 | `CONFIRMED` | Экологическая сетка, месторождения, поля, восстановление природы |
| **Экономика и ремёсла** | `physicalEconomy.ts` | 2 266 | `CONFIRMED` | Добыча, переработка (мука и др.), дефициты, логистика ресурсов |
| **Экономика и ремёсла** | `settlementEconomy.ts` | 1 754 | `CONFIRMED` | Внутренняя экономика поселений, запасы и проекты хабов |
| **Экономика и ремёсла** | `physicalCargoAndOwnership.ts` | 1 527 | `CONFIRMED` | Баржи, телеги, физический груз, учёт собственности, рейды на грузы |
| **Экономика и ремёсла** | `materialCulture.ts` | 1 323 | `CONFIRMED` | Инвентарь, крафт инструментов/экипировки, материальные артефакты |
| **Экономика и ремёсла** | `programmableSkills.ts` | 1 058 | `CONFIRMED` | Строительство, ремесленные программы и распространение навыков |
| **Управление и политика** | `governance.ts` | 4 974 | `CONFIRMED` | 672 карточки действий NPC, указы, гонцы, лояльность, стража, делегирование/отзыв власти |
| **Управление и политика** | `politicsAndArmies.ts` | 3 313 | `CONFIRMED` | Дипломатия, договоры, обязательства, армии, военные походы |
| **Управление и политика** | `civilizationReconstruction.ts` | 2 404 | `CONFIRMED` | Развитие поселений, инфраструктура, дороги, ярмарки, коллективные проекты |
| **Управление и политика** | `worldAutonomyRework.ts` | 2 341 | `CONFIRMED` | Автономные экспедиции, аванпосты, некротическое заражение/нежить |
| **Управление и политика** | `multifaction.ts` | 1 430 | `CONFIRMED` | Многофракционная динамика, расколы, автономные фракции |
| **Управление и политика** | `eraIntegration.ts` | 1 141 | `CONFIRMED` | Переходы исторических эпох и цивилизационные вехи |
| **Управление и политика** | `politicalEscalation.ts` | 1 098 | `CONFIRMED` | Зарождение конфликтов и политическая эскалация |
| **Каталоги карточек (13)** | `actionCards.ts` | 851 | `CONFIRMED` (реестр в `governance.ts`) | Базовый каталог карточек действий NPC |
| **Каталоги карточек** | `decreeCards.ts` | 561 | `CONFIRMED` | Каталог указов игрока и лидеров |
| **Каталоги карточек** | `socialFriendshipCards.ts` | 432 | `CONFIRMED` | Карточки дружбы, шуток, поддержки и социальных взаимодействий |
| **Каталоги карточек** | `settlementCatalogs.ts` | 386 | `CONFIRMED` | Каталоги построек и ролей поселений |
| **Каталоги карточек** | `boosterCards.ts` | 375 | `CONFIRMED` | Карточки-усилители и кризисные интервенции |
| **Каталоги карточек** | `speciesHostilityCards.ts` | 327 | `CONFIRMED` | Карточки межвидовой дипломатии и вражды |
| **Каталоги карточек** | `extendedCatalogs.ts` | 301 | `CONFIRMED` | Расширенные таблицы сущностей и действий |
| **Каталоги карточек** | `settlementEconomyCards.ts` | 287 | `CONFIRMED` | Карточки экономики поселений |
| **Каталоги карточек** | `physicalEconomyCards.ts` | 250 | `CONFIRMED` | Карточки физической экономики |
| **Каталоги карточек** | `politicsAndArmiesCards.ts` | 210 | `CONFIRMED` | Карточки политики и армий |
| **Каталоги карточек** | `worldAutonomyCards.ts` | 177 | `CONFIRMED` | Карточки экспедиций и автономии |
| **Каталоги карточек** | `communicationCards.ts` | 162 | `CONFIRMED` | Карточки коммуникации |
| **Каталоги карточек** | `survivalCards.ts` | 149 | `CONFIRMED` | Карточки выживания |
| **Диагностика и аналитика** | `observatory.ts` | 2 090 | Вызывается из UI (`ObservatoryModal`) | Снимки `buildObservatorySnapshot`, аномалии, покрытие карточек, 33+ секции метрик |
| **Диагностика и аналитика** | `frequencyLab.ts` | 1 499 | `CONFIRMED` (в `WorldState.freqLab` + UI) | Конфигурация частот/LOD, телеметрия, запись экспериментов (содержит `Math.random()` только для ID записи `exp-...`) |
| **Диагностика и аналитика** | `advisor.ts` | 1 435 | Вызывается из UI (`RzxAdvisorModal`) | Интерпретатор состояния мира для игрока (rule-based, без LLM API) |
| **Диагностика и аналитика** | `populationSupercalibration.ts` | 1 388 | UI / диагностическая утилита (`inWorld=0`) | Инструмент калибровки популяционных параметров |
| **Диагностика и аналитика** | `observatoryCardProfile.ts` | 915 | Вызывается из `observatory.ts` | Профилирование использования 672 карточек |
| **Диагностика и аналитика** | `projectReconciliation.ts` | 846 | Утилита/тест (`inWorld=0`) | Сверка архитектурных инвариантов |
| **Диагностика и аналитика** | `observatoryExport.ts` | 801 | Вызывается из `observatory.ts` / UI | Экспорт отчётов Observatory (JSON/Markdown) |
| **Диагностика и аналитика** | `forensicAudit.ts` | 740 | Утилита/тест (`inWorld=0`) | Форензик-аудит карточек и контуров |
| **Диагностика и аналитика** | `emergentStories.ts` | 170 | UI-утилита (`inWorld=0`) | Извлечение нарративных сводок событий |
| **Диагностика и аналитика** | `cardPipelineDiagnostics.ts` | 158 | Утилита/тест (`inWorld=0`) | Диагностика воронки отбора карточек |
| **ОСИРОТЕВШИЙ МОДУЛЬ** | **`worldCoherence.ts`** | **393** | **`MISSING` (`inSrcNonTest = 0`!)** | Импортируется **ТОЛЬКО** в `worldCoherenceReconstruction.test.ts`; в рабочем приложении не выполняется |

---

## 3. Модули визуализации, аудио и UI

- `src/world/engine.ts` (`2 933` стр.) — Three.js сцена, камера, рельеф, хабы, дороги, маяки, ярмарки, знамёна армий, трупы, лучи нежити (`undead tether`), рендер NPC с позами (`standing`, `prone`, `unconscious`, `trying_to_rise`, `bandaging`, `strike`, `weakness`) и `talkPulse`.
- `src/world/assets.ts` (`1 330` стр.) — процедурные 3D-геометрии персонажей, построек, транспорта и окружения.
- `src/world/textures.ts` (`239` стр.) — процедурные канвас-текстуры ландшафта и поверхностей.
- `src/audio/localTts.ts` (`355` стр.) — локальный синтез речи через браузерный Web Speech API с модуляцией высоты/темпа от эмоциональной просодии UCOL/HESOL.
- `src/App.tsx` (`1 112` стр.) — корневой хост `requestAnimationFrame`, управление `WorldState`, сохранение/загрузка, подключение всех модальных панелей:
  - `ObservatoryModal.tsx` (`2 735` стр.) — 33-секционная исследовательская панель (вкл. Integrated Cognition/Physiology/Combat/SocialNetwork);
  - `SimulationInspector.tsx` (`1 744` стр.) — инспектор отдельного NPC (RZX, память, физиология, отношения);
  - `WorldMapModal.tsx` (`1 553` стр.) — стратегическая 2D-карта;
  - `EcologyInspectorModal.tsx` (`1 376` стр.) — инспектор экологии и видов;
  - `DecreeCardModal.tsx` (`1 029` стр.) — издание указов игрока;
  - `FrequencyLabModal.tsx` (`957` стр.) — управление частотами, LOD и абляциями;
  - `RzxAdvisorModal.tsx` (`693` стр.), `TitleScreen.tsx` (`470` стр.), `MandateDialog.tsx` (`261` стр.), `MetaSyntaxGraph.tsx` (`110` стр.).

---

## 4. Точки входа и порядок исполнения `stepWorld(state, dt)` (`src/sim/world.ts:5206–7290`)

1. **Инициализация:** `createInitialWorld(seed = 20261221, genConfig?)` (`world.ts:392`) → создаёт рельеф, 8 хабов, 2 фракции, 56–67 субъектов, `ablation` (`AblationConfig`), `freqLab`, `worldEcology`, `physicalEconomy`, `settlementEconomy`, `cargoOwnership`, `politicsAndArmies`, `relationalComm`, `socialEpistemics`, `worldAutonomy`, `eraState`, `__predictiveCognition`, `__rzxPredictiveIntegration`.
2. **Каждый кадр (`stepWorld`, `world.ts:5206`):**
   - Масштабирует `dt` на `ablation.timeSpeed`, обновляет часы суток (`hourOfDay`), день, сезон, погоду, туман и дальность видимости (`getVisibilityRange`).
   - Обновляет физическую кинематику и перемещение NPC, транспорта (`carts`, `barge-1`) и гонцов указов.
   - Обновляет физиологию выживания, травмы, кровопотерю, перевязку и физические коллизии (`stepPhysiologyAndCollisions` / `physiologyCombat.ts`).
   - На дискретных тиках (`tick` инкрементируется по внутреннему аккумулятору; при `dt=0.5`: 150 шагов ≈ `tick 26`, 300 шагов ≈ `tick 54`, 600 шагов ≈ `tick 108`):
     - Запускает когнитивный цикл RZX (`stepRzxCognition`, `rzx.ts`) с учётом LOD (`fullLod` vs `bgLod`) и планировщика частот;
     - Обновляет HESOL-эмоции, UCOL-акустику и реляционную коммуникацию (`relationalComm`);
     - Выполняет поиск, пространственную память и социальные расспросы (`intentSearch.ts`);
     - Выполняет социальные знакомства, репутационную гордость и очередь диалогов (`socialNetworkDialogue.ts`);
     - По периодическим интервалам (`% 6`, `% 12`, `% 20`, `% 24`, `culturalAdaptationInterval`, `longTermStrategyInterval`): обновляет `governance` (квотированный планировщик карточек действий и указы), `socialEpistemicsJustice` (улики, суды, паника, социальные карточки), `physicalEconomy`, `settlementEconomy`, `cargoOwnership`, `materialCulture`, `programmableSkills`, `worldAutonomyRework` (экспедиции, аванпосты, некротическое заражение), `politicsAndArmies`, `civilizationReconstruction`, `worldEcology`, `eraIntegration`, `__predictiveCognition`.
     - Пишет сэмпл телеметрии в `freqLab.telemetry.history` (по таймеру `Date.now()`).

---

## 5. Механизмы сохранения, загрузки и LOD

- **Сохранение (`serializeWorld` / `saveWorldToStorage`, `src/sim/world.ts`):** сериализует весь объект `WorldState` в единую JSON-строку в `localStorage` под ключом `SAVE_STORAGE_KEY`.
- **Измеренный критический риск (`CONFIRMED` в `SER_600`):** размер JSON растёт от `3.84 МБ` (60 шагов × `dt=0.25`) до `8.39 МБ` (180 шагов × `dt=0.25`) и **`14.66 МБ`** (600 шагов × `dt=0.5`, Day 1 13:30), что превышает стандартный лимит браузерного `localStorage` (5–10 МБ).
- **Загрузка (`deserializeWorld` / `loadWorldFromStorage`):** восстанавливает `WorldState` из JSON (`deserOk: tick=10, subjects=56` подтверждено на 60 шагах × `dt=0.25`).
- **LOD (`FrequencyLab` / `world.ts`):** разделяет NPC на `fullLodCount` (ближние к камере / активные) и `bgLodCount` (фоновые с пониженной частотой). В стандартной популяции 64–67 NPC все 100% работают в `fullLodCount`, поэтому поведение `bgLod` на массовых популяциях проверено лишь модульным тестом (`lodRestriction.test.ts`, 192 стр.).

---

## 6. Тестовая инфраструктура (37 файлов, 167 тест-кейсов)

Все тесты расположены в `src/sim/*.test.ts` и запускаются на `node:test` через `npx tsx --test`. Наиболее крупные наборы (`CONFIRMED`):
- `sim.test.ts` (2 553 стр.) — сквозные регрессии ядра;
- `hesolUcol.test.ts` (1 144 стр.) — эмоции HESOL и акустика UCOL;
- `intentSearch.test.ts` (1 084 стр.) — поиск, расспросы, обман и пространственная память;
- `brainReconstruction.test.ts` (1 018 стр.) — маршрутизация `brainCore`, PFC, мотивации;
- `integratedBehavior.test.ts` (940 стр.) — интегрированные физиология, бой, перевязка, соцсети, репутация, очередь речи;
- `authorityEnforcement.test.ts` (892 стр.) — указы, лояльность, стража, отзыв полномочий;
- `worldCoherenceReconstruction.test.ts` (770 стр.) — тестирует осиротевший `worldCoherence.ts`;
- `spatialPerception.test.ts` (732 стр.) — пространственное затухание восприятия и гашение осцилляций;
- `actionCardCalibrationAudit.test.ts` (553 стр.) и `rzxIntegration.test.ts` (552 стр.);
- Ещё 27 специализированных тестов покрывают экономику, экологию, правосудие, политику, автономию, ремёсла, абляции, LOD и Observatory.
