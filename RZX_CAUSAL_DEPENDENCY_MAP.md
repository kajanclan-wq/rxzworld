# RZX_CAUSAL_DEPENDENCY_MAP.md
# Карта межсистемных причинно-следственных зависимостей, разрывов и конкурирующих контроллеров

*Приложение №2 к [RZX_SCIENTIFIC_GRAND_AUDIT.md](./RZX_SCIENTIFIC_GRAND_AUDIT.md).*  
*Все утверждения ниже основаны на прямом чтении графа вызовов и живых диагностических прогонах (`EXP_A`, `EXP_B1–B7`, `EXP_C`, `EXP_D`).*

---

## 1. Матрица ключевых межсистемных взаимодействий (§6)

| # | Источник | Получатель | Передаваемые данные | Условие передачи | Задержка | Риск отказа / Ошибки | Последствия | Обратная связь | Статус |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `world.ts` (окружение/дистанция) | `rzx.ts` (`RightChannel`) | 4D-пространственный вес (`Strength`, `Confidence`, `Relevance`, `Accessibility`) | Локальная видимость (`getVisibilityRange`), `infoLocalityEnabled` | 0–1 когнитивный такт | Потеря цели в тумане/ночью | Сглаживает синхронные колебания толпы | Снижает хаотичные метания | `CONFIRMED` |
| 2 | `hesolEmotions.ts` | `rzx.ts` (`DialecticField`) | Модификаторы `hesol-pos-*` / `hesol-neg-*` | `hesolEnabled !== false` | 1 когнитивный такт | **Баг/артефакт:** одновременная инъекция `+` и `-` от `hesol:pleasure` | Разгоняет `conflictEnergy → 0.95` | Загоняет 98.5% NPC в `translogical` | `CONFIRMED` |
| 3 | `hesolEmotions.ts` (`nonverbal`) | `ucolAcoustics.ts` → `rzx.ts` (`Mirror`) | Наблюдаемые невербальные признаки (`posture`, напряжение, голос) | Дистанция восприятия, `rzxMirrorEnabled` | 0–1 такт | Детерминированная ошибка оценки; 1 цель/такт; нет затухания кэша | Нетелепатическое чтение чужой угрозы | Вводит `mirror:*` в `DialecticField` | `CONFIRMED` |
| 4 | `rzx.ts` (`LeftChannel`) | `rzx.ts` (`MetaSyntax` → `DialecticField`) | `workingMemory`, `normPressure`, `memeGuidance` | `rzxLeftChannelEnabled` & `rzxMetaSyntaxEnabled` | 0 тактов | Подстрочная эвристика мемов (`includes('coop')`) | Формирует `tokenModifiers` и `actionBias*0.78` | Обновляется через `metaSyntaxLinkWeights` | `PARTIALLY CONFIRMED` |
| 5 | `rzx.ts` (`stepRzxCognition`) | `Subject.rzx.sharedIntent` | Новый объект `SharedIntent` | Каждый когнитивный такт NPC | 0 тактов | **ПОТЕРЯ СОСТОЯНИЯ (`rzx.ts:2572–2595`):** стирает `revisionHistory`, `originalMotive`, `violenceLevel`, `willingnessToUseWeapon`, `competingMotivations` | Обрывает историю пересмотра намерений и боевую мотивацию | `brainCore` и `physiologyCombat` теряют контекст | `CONFIRMED` (BROKEN) |
| 6 | 17 модулей (`world`, `autonomy`, `search`, `civ`, `epistemics`, `combat`, `comm`, `politics`, `cargo`, `governance`...) | `brainCore.ts` (`requestNpcDirective`) | Директива (`actionKind`, `priority`, `urgency`, `forceOnCrisisReflex`) | **92 точки вызова** в коде | 0 тактов | **51 из 92 (55.4%) ставят `forceOnCrisisReflex: true`**, обходя PFC; порог отказа PFC `< 0.12` | Конкуренция контроллеров; перебивание когнитивного плана RZX | `commitExecutionFeedback` вызывается не для всех обходов | `CONFIRMED` |
| 7 | `worldAutonomyRework`, `politicsAndArmies`, `physicalCargoAndOwnership`, `intentSearch` | `Subject.targetPos` (напрямую) | Координаты цели `(x, z)` | **4 прямых записи** вне `brainCore.ts` | 0 тактов | Полный обход PFC, `SharedIntent` и логирования директив | Скрытая смена траектории NPC | Отсутствует в `brainCore` | `CONFIRMED` (BYPASS) |
| 8 | `physiologyCombat.ts` (`BodyPhysiologyState`) | `rzx.ts`, `brainCore.ts`, `world.ts` | `bloodVolume`, `bleedRate`, `weaknessTier`, `combatShock`, `posture`, `balance` | `integratedBehaviorEnabled !== false` | Каждый шаг | В `EXP_D`: 45/67 ослаблены, 18 кровоточат при 0 смертях | Снижает скорость, принуждает к перевязке/падению | `B5_NO_INTEGRATED` обнуляет `weakened` (`14→0`) | `CONFIRMED` |
| 9 | `governance.ts` (планировщик 672 карточек) | `brainCore.ts` → `WorldState` | Выбранная карточка действия (`NPC_ACTION_CARDS`) | Фиксированная периодическая квота | Каждые N тиков | 95% карточек (638–645 из 672) не используются; ровно 40 исполнений/150 шагов во всех абляциях | Создаёт социальные/бытовые действия независимо от RZX | Пишет в `cardOutcomeMemory` | `PARTIALLY CONFIRMED` |
| 10 | `intentSearch.ts` + `ucolAcoustics.ts` | `Subject` (`spatialMemory`, `personMemory`) | Ответы на расспросы (`inquiriesAnswered=255`), слухи (`rumorSearchInfluences=255`) | Локальный контакт + `infoLocalityEnabled` | Задержка подхода и разговора | `searchesStarted=0` при `inquiriesAnswered=255`; при `B6_NO_INFO_LOCALITY` и `B2_NO_RZX` падает до `0` | Обновляет субъективные координаты ресурсов/людей | Перенаправляет маршруты (`navigationRedirects`) | `PARTIALLY CONFIRMED` |
| 11 | `relationalCommunication.ts` | `Subject.memories`, `rumors` | Структурированные `SemanticMessage` (260) и `reports` (360) | Близость + акустика UCOL | 1–N тактов | Мутация слухов `23–47%`; обнуляется при `B3_NO_MEMORY` | Распространение знаний и искажённых слухов | Влияет на `DialecticField` и доверие | `CONFIRMED` |
| 12 | `socialNetworkDialogue.ts` | `Subject.relations`, `personMemory` | Знакомства через брокеров (`intros=7`, `knownLinks=5`), достижения (`0`), очередь речи (`0`) | `integratedBehaviorEnabled` | При совместном присутствии | `achievements=0` и `dialogueEvents=0` на горизонте 600 шагов | Расширяет граф знакомств | Увеличивает `personMemory` | `PARTIALLY CONFIRMED` |
| 13 | `socialEpistemicsJustice.ts` | `WorldState.socialEpistemics`, `Subject` | `claims`, `cases` (1), `verdicts` (1 оправдан), `corruptDecisions` (0), `collectivePanic` (4) | Периодический шаг эпистемики | 6–24 тика | Коррупция/ложь/проверки/традиции = 0 на 600 шагах | Вспышки паники, судебные разбирательства, дружеские акты (18) | Меняет репутацию и страх | `PARTIALLY CONFIRMED` |
| 14 | `physicalEconomy.ts` + `cargoOwnership.ts` | `WorldState.hubs`, `politicsAndArmies` | Запасы (`grain 172→85`, `timber 145→42`), доставки (`7–20`), рейды | Добыча, потребление, транспорт | Время пути обозов/барж + износ дорог (`~0.42`) | Дефицит ускоряет `politicalTension` (`0.51→0.60`) и `skirmishes` (`1→18`) | Каскад ресурсного сжатия | Повышает мотивацию экспедиций и стычек | `CONFIRMED` |
| 15 | `worldAutonomyRework.ts` | `WorldState.hubs` / `expeditions` | Экспедиции (`12–14` коротких) → новый аванпост (`1` @ 600 шагов) | Перенаселение / дефицит / инициатива | Длительность похода | `medium=0`, `far=0`, `migrations=0` за 600 шагов | Территориальная экспансия | Снижает локальное давление | `CONFIRMED` |
| 16 | `predictiveCognition.ts` | `rzxPredictiveMotivation.ts` → `RZX` | Субъективные прогнозы (`__predictiveCognition`: 3.46 МБ) | Бюджет шагов за тик | Несколько тиков | На 60 шагах `confirmedCount=0`, `refutedCount=0`; огромный вес в сейве | Предиктивная корректировка мотивации | При подтверждении/опровержении меняет уверенность | `PARTIALLY CONFIRMED` |
| 17 | `world.ts` (7 подсистем) | `serializeWorld` → `localStorage` | Весь `WorldState` + wall-clock телеметрия (`performance.now()`, `Date.now()`) | Сохранение игры / диагностика | Синхронно | **14.66 МБ** @ tick 108 (> лимита `localStorage`); ломает побитовое сравнение сейвов | Срыв автосохранения в браузере | Нет автоматической очистки/компрессии | `CONFIRMED` (BROKEN) |

---

## 2. Аудит конкурирующих контроллеров (`requestNpcDirective` — 92 точки вызова)

Прямой аудит всех вызовов `requestNpcDirective` по `src/sim/` (`CONFIRMED`):
- **Всего вызовов:** `92` в `17` модулях.
- **С обходом PFC (`forceOnCrisisReflex: true`):** **`51` из `92` (`55.4%`)**.
- **Распределение по модулям:**
  - `world.ts`: `20`
  - `worldAutonomyRework.ts`: `11`
  - `intentSearch.ts`: `9`
  - `civilizationReconstruction.ts`: `9`
  - `socialEpistemicsJustice.ts`: `6`
  - `survivalAndCombat.ts`: `5`
  - `relationalCommunication.ts`: `5`
  - `politicsAndArmies.ts`: `4`
  - `physicalCargoAndOwnership.ts`: `4`
  - `governance.ts`: `4`
  - `programmableSkills.ts`: `3`
  - `settlementEconomy.ts`, `rzxPredictiveMotivation.ts`, `physiologyCombat.ts`, `materialCulture.ts`, `factionEcology.ts`, `brainCore.ts`: по `2` вызова каждый.
- **Прямые записи `targetPos =` в обход `brainCore.ts` (`4` места):** `worldAutonomyRework.ts`, `politicsAndArmies.ts`, `physicalCargoAndOwnership.ts`, `intentSearch.ts`.
- **Порог отклонения PFC в `brainCore.ts:726`:** отклоняет директиву только если `approvalScore < 0.12 && priority < 0.82 && urgency < 0.82` (крайне либеральный фильтр даже для оставшихся 44.6% вызовов).

---

## 3. Разорванные связи, «мёртвые» производители и изолированные системы

1. **Осиротевший модуль:** `src/sim/worldCoherence.ts` (393 стр.) — `0` импортов в рабочем коде (`src/` вне `*.test.ts`).
2. **Разрыв `SharedIntent` (`rzx.ts:2572–2595`):** `stepRzxCognition` пересоздаёт объект `SharedIntent`, сбрасывая `revisionHistory`, `originalMotive`, `originalTargetId`, `lifecycleStatus`, `violenceLevel`, `willingnessToUseWeapon`, `competingMotivations`.
3. **Недоиспользуемый каталог карточек (`governance.ts`):** `638–645` из `672` карточек (`~95%`) ни разу не исполняются за 150–600 шагов; Observatory фиксирует постоянную аномалию `anom-low-card-coverage`.
4. **Несогласованные хранилища убеждений:** `Subject.memories`, `intentSearch.spatialMemory/personMemory`, `socialEpistemics.beliefs/claims`, `__predictiveCognition.models` и `socialNetworkDialogue` ведутся параллельно без единой таблицы истинности и без механизма консолидации.
5. **Нулевые/неактивированные ветки на горизонте 600 шагов (`EXP_D`):** `reputationPride.achievements = 0`, `dialogueFloor.recentEvents = 0`, `searchesStarted = 0`, `liesExposed = 0`, `verificationsPerformed = 0`, `corruptDecisions = 0`, `wrongfulVerdicts = 0`, `traditionsLearned = 0`, `fearImprintsCreated = 0`, `armies = 0`, `warCount = 0`, `migrations = 0`.
6. **Избыточное накопление данных, слабо читаемых потребителями:** `__predictiveCognition` (`3.46 МБ`) и `dialecticField.modifiers` (`21.5` модификаторов/NPC с длинными греческими строками в `55.4 КБ` объекте `rzx` на одного NPC) раздувают память непропорционально доказанному вкладу на коротком горизонте.
