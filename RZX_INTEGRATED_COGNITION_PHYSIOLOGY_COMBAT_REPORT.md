# RZX — Integrated Cognition, Physiology, Combat, Social Navigation & Emergent Behavior Update
## Финальный технический отчёт (все 18 пунктов §28)

---

### 1. Общая архитектура интеграции (без параллельного мозга)

Все новые механизмы интегрированы **внутрь существующего когнитивно-физического контура RZX** (`src/sim/brainCore.ts`, `src/sim/world.ts`, `src/sim/intentSearch.ts`, `src/sim/relationalCommunication.ts`, `src/sim/civilizationReconstruction.ts`) без замены RZX, без параллельного планировщика и без телепатического чтения глобального состояния:

- **Единый когнитивный шлюз**: произвольные действия проходят через `requestNpcDirective` (`src/sim/brainCore.ts`), который теперь дополнительно блокирует любые волевые решения при `physiology.consciousness === 'unconscious'` или `posture === 'incapacitated'` (с сохранением инерции/пассивной физиологии).
- **Жизненный цикл намерения (`SharedIntent`)**: расширен полями `lifecycleStatus`, `originalTargetId`, `originalMotive`, `subGoalKind`, `violenceLevel`, `willingnessToUseWeapon`, `suspendedReason`, `revisedTick` и функциями `evaluateCompetingMotivations`, `reviseSharedIntent`, `suspendSharedIntent`, `resumeSharedIntent`, `abandonSharedIntent` (`src/sim/brainCore.ts`).
- **Речь и социальный канал**: все новые речевые акты (13 актов управления очередью диалога, знакомства, передача достижений/хвастовства, просьба о перевязке, обвинения в нападении) проходят строго через физическую UCOL AOE-акустику `emitSemanticMessage` (`src/sim/relationalCommunication.ts`) с подпиской через post-AOE listener `registerSocialDialogueListener`.
- **Казуальный журнал**: единый `state.causalLog` дополнен событиями `physiology`, `combat_strike`, `social_intro`, `brokerage`, `reputation`, `dialogue_floor`.
- **Модульная декомпозиция**:
  - `src/sim/physiologyCombat.ts` (1586 строк) — кровь/кровотечение, ступени ослабления, сознание, перевязка, падения/вставание, O(local-cell) коллизии, направленный ближний бой, 5-слойный фильтр мотивации насилия, поиск оружия, пост-боевые реакции и субъективные мнения свидетелей.
  - `src/sim/socialNetworkDialogue.ts` (1023 строки) — знакомства через UCOL AOE, социальное посредничество и неформальное влияние, 2nd-order эпистемика (`knownLinksByNpc`), достижения/гордость/зависть/хвастовство/ложь-против-правды, управление очередью диалога (`DialogueFloorChannel`).

---

### 2. Расширения типов и контрактов (`src/sim/types.ts`)

В `src/sim/types.ts` добавлены и сериализуются/десериализуются:
- `BodyPhysiologyState` (`bloodVolume`, `bleedRate`, `weaknessTier`, `consciousness`, `posture`, `balance`, `bandagingProgress`, `bandagedTick`, `lastRiseAttemptTick`, `riseFailures`, `droppedWeaponId`, `lastStrikeTick`, `lastStrikeDir`, `lastStrikeHitZone`, `lastAttackerId`, `combatShock`).
- `CombatIncidentRecord` (направление, дальность, `hit`, `missReason`, `incidentalBystanderId`, `damage`, `armorMitigated`, `bleedAdded`, `balanceDelta`, `causedFall`, `defenderWasProne`, `attackerCountOnTarget`, `hitZone`, `violenceIntent`, `weaponUsed`).
- `SocialInteractionMemoryEntry` (локальная структурированная память о встречах, отказах, помощи, посредничестве и ударах).
- `KnownSocialLink` (ограниченные субъективные связи 2-го порядка `holder -> knows -> target` с `confidence`, `sourceId`, `lastConfirmedTick`, `isAccurateSubjectively`).
- `SocialIntroductionRecord`, `BrokerageProfile`, `AchievementStoryRecord`, `DialogueFloorChannel`, `DialogueFloorEvent`.
- `IntegratedBehaviorState` и флаг абляции `AblationConfig.integratedBehaviorEnabled` (по умолчанию `true`, инициализируется в `createInitialWorld` и `deserializeWorld`).
- `SearchCategory` расширена категориями `'weapon'` и `'healer'`.

---

### 3. Физиология тела, кровопотеря, ослабление, сознание и перевязка (`src/sim/physiologyCombat.ts`, `src/sim/civilizationReconstruction.ts`)

- **Независимая кровь и кровотечение**: `bloodVolume` (`0..1`) и `bleedRate` (`0..1`) отделены от `integrity`. Тяжёлое кровотечение быстро истощает `bloodVolume`, вызывает ступени ослабления (`none -> light -> moderate -> severe -> critical`), затем `dazed -> unconscious`, а при критическом истощении (`bloodVolume <= 0.12`) приводит к реальной смерти (`finalizeNpcDeathCleanup`, категория `'bleeding'`).
- **Остановка волевых действий без сознания**: при `consciousness === 'unconscious'` или `posture === 'incapacitated'` `evaluatePhysiologyCapabilities` возвращает `canActVoluntarily: false`, `moveMult: 0`, а `requestNpcDirective` отклоняет волевые директивы (`accepted: false`).
- **Перевязка со временем**: `performBandagingStep` требует физической близости (`<= 2.6m`) и нескольких тиков прогресса (`bandagingProgress: 0 -> 1`). Завершение перевязки снижает `bleedRate` на ~80% и ставит `bandagedTick`, **не** выдавая мгновенного полного исцеления HP. Сознательный раненый в безопасности может сам постепенно перевязаться; под активной угрозой (`limbic.threat >= 0.65`) самоперевязка невозможна.
- **Замедленная естественная регенерация (~10x)**: в `src/sim/civilizationReconstruction.ts` (`stepHealthRecoveryAndTreatments`) базовая скорость снижена с `0.006 * dt` до `0.00055 * dt` и строго требует: сытость (`energy >= 0.45`), гидратацию (`hydration >= 0.45`), покой (`threat < 0.4`, `fatigue < 0.65`), остановленное кровотечение (`bleedRate < 0.04`), достаточный объём крови (`bloodVolume >= 0.45`) и наличие сознания.
- **Раздельные эффекты голода и жажды**: `evaluatePhysiologyCapabilities` отдельно добавляет `'hungry'` (при `energy < 0.32`) и `'dehydrated'` (при `hydration < 0.32`) с раздельными коэффициентами снижения выносливости, точности и скорости.

---

### 4. Падения, лежачее положение, вставание и коллизии персонажей (`src/sim/physiologyCombat.ts`, `src/sim/world.ts`)

- **Падения и потеря равновесия**: `applyKnockdownOrFall` переводит персонажа в `posture = 'prone'`, снижает `balance`, при сильном падении может выронить оружие (`droppedWeaponId`) и наносит ушиб.
- **Уязвимость лежачего без «магического ваншота»**: геометрия лежачего (`defenderWasProne`) повышает вероятность попадания в голову/торс, уменьшает шанс уклонения и даёт частичный обход защиты (`proneGeometryMult`), но не убивает мгновенно одним тычком.
- **Попытки встать без бесконечного зацикливания**: `attemptRiseFromProne` проверяет кулдаун (`lastRiseAttemptTick`), усталость, объём крови и физическое давление рядом стоящих нападающих (`pressingAttackers`). При блокировке увеличивает `riseFailures` и не спамит повторными попытками в том же тике (`outcome: 'cooldown'`).
- **Коллизии персонажей `O(local-cell)`**: `stepCharacterCollisions` строит локальную пространственную сетку (`cellSize = 2.4`), выталкивая перекрывающихся живых персонажей с минимальным зазором (`0.78m`) и детерминированным направлением при точном совпадении координат. Работает для **всех** NPC при `nonMilitaryLod === 0`.

---

### 5. Направленный ближний бой, броня, случайные попадания и окружение толпой (`src/sim/physiologyCombat.ts`, `src/sim/world.ts`)

- **Физическая геометрия удара (`resolveDirectionalStrike`)**: проверяет реальную дистанцию до цели (`reach`), угол в переднем конусе (`cosAngle >= 0.38`) и дееспособность бьющего. Удары «в спину от себя» (`out_of_arc`) или вне дистанции (`out_of_reach`) **промахиваются**.
- **Случайное попадание в прохожего**: если посторонний NPC стоит прямо на линии замаха (`bDot >= 0.78`) при промахе или сниженном контроле (`strikeControl < 0.62`), удар задевает его (`incidentalHit`, счётчик `incidentalHitsTotal`).
- **Многофакторное влияние эмоций (без одного `angerMultiplier`)**: гнев одновременно немного увеличивает `kineticForce` и **снижает** `strikeControl` (растёт риск промаха и задевания прохожих); страх снижает и силу, и контроль; навык и ПФК повышают контроль.
- **Реальная работа брони и окружение безоружной толпой**: экипированная броня (`getEquippedCombatBonuses`) поглощает значимую долю урона (`armorMitigated`), но при численном окружении (`surroundingAttackers >= 3..5`) удары безоружной толпы с разных сторон истощают `balance` (`encirclementBalanceDrain`), сбивают закованного в латы бойца с ног и подавляют его в лежачем положении (подтверждено Сценарием F).
- **Интеграция в `stepCombatAndRaids`**: ближние столкновения (`d <= 4.2`) переведены на `resolveDirectionalStrike`, сохраняя совместимость с 1v1..100v100 балансом и острыми столкновениями выживания (`activeMeleeEngaged` / `acuteCloseClash`).

---

### 6. 5-слойный фильтр мотивации насилия, поиск оружия и динамическая переоценка (`src/sim/physiologyCombat.ts`, `src/sim/intentSearch.ts`)

- **5 слоёв (`evaluateViolenceMotivation`)**:
  1. Целевой уровень вреда (`harmIntentLevel`: `none | stop_threat | inflict_pain | wound | kill`);
  2. Готовность применить оружие (`willingnessToUseWeapon`);
  3. Готовность убить (`willingnessToKill`);
  4. Морально-социальное сдерживание (`moralSocialRestraint`: ПФК, одна фракция, стражники и друзья цели рядом, доверие);
  5. Физическая осуществимость (`physicalFeasibility`) и конкурирующие потребности (`evaluateCompetingMotivations`).
- **Гнев ≠ авто-атака**: при высоком ПФК и страже рядом даже гневный NPC выбирает `'refrain'`.
- **Поиск оружия при сохранении исходного мотива**: безоружный NPC с летальным намерением выбирает `'search_weapon'`, вызывает `initiateWeaponSearchForIntent` (категория `'weapon'` в универсальной поисковой системе `intentSearch.ts`), сохраняя `originalTargetId` и `originalMotive`.
- **Динамическая переоценка цели (`reevaluateCombatIntentDynamically`)**: если цель ушла из поля зрения, пока атакующий искал оружие, NPC **не** получает всеведущих координат цели — он переходит к субъективному поиску человека (`category: 'person'`) через `intentSearch.ts` (подтверждено Сценарием A).
- **Универсальные категории `'weapon'` и `'healer'` в `src/sim/intentSearch.ts`**: подключены в `categoryToProtectedSpatial`, `buildResponderAnswer` и `verifyActiveDossiersLocally`.

---

### 7. Пост-боевые реакции и расходящиеся субъективные мнения свидетелей (`src/sim/physiologyCombat.ts`)

- После значимых ударов или падений `triggerPostCombatReactions`:
  - Инициирует поиск лекаря (`category: 'healer'`) или просьбу о перевязке (`ask_for_bandage`) для тяжело раненого.
  - Записывает субъективные оценки **каждого** локального свидетеля (`nearby`) в зависимости от его собственных отношений и фракции: один и тот же бой воспринимается союзником жертвы как преступное нападение (`criminal`, обвинение `accuse_assault`, падение доверия), а союзником победителя — как доблесть (`hero`, рост репутации храбрости).
  - Формирует мотив мести у жертвы/союзника, ведущий к последующему циклу RZX-намерений (подтверждено Сценарием E).

---

### 8. Социальные знакомства, 2nd-order эпистемика, посредничество и смена брокера (`src/sim/socialNetworkDialogue.ts`)

- **Знакомства через UCOL AOE (`performSocialIntroduction`)**: требуют физического присутствия и слышимости. Поддерживают мотивы (`alliance`, `trade`, `help`, `manipulate`, `status`, `conflict`) и подачу (`honest`, `flattering`, `hostile`, `fabricated`).
- **Нет автоматической дружбы**: разовое знакомство повышает `familiarity` и слегка сдвигает начальную оценку в зависимости от доверия к посреднику, но никогда не создаёт мгновенной дружбы (`trust <= 0.62`).
- **Ограниченные 2nd-order связи (`knownLinksByNpc`)**: «A считает, что B знает/поддерживает C» — хранятся локально у каждого NPC (с ограничением размера и давности), используются в социальной навигации и могут быть субъективно устаревшими.
- **Посредничество и неформальное влияние (`recomputeBrokerageForNpc`, `penalizeBrokerCredibility`)**: `bridgeScore` и `informalInfluence` эмерджентно растут у NPC, соединяющего несвязанные группы. При разоблачении лжи доверие и влияние посредника постепенно падают, открывая нишу для надёжного конкурента-брокера (подтверждено Сценарием C).
- **Синхронизация `NpcCommRelation` (`src/sim/relationalCommunication.ts`)**: исправлен баг инициализации `getOrCreateCommRelation`, когда при первой беседе существующее доверие из `Subject.relations` усреднялось с константой `0.48`. Теперь новая коммуникационная связь наследует реальные начальные значения из `Subject.relations`.

---

### 9. Достижения, заражение гордостью/завистью, хвастовство и декупл правды/лжи (`src/sim/socialNetworkDialogue.ts`)

Разделены три независимых механизма в `shareAchievementStory`:
1. **Физическая передача факта/утверждения** через UCOL AOE (`emitSemanticMessage`) + регистрация субъективного утверждения в `socialEpistemicsJustice` (`emitSocialClaim`, без мутации объективной истины мира).
2. **Эмоциональная реакция слушателя**: друг героя испытывает **гордость** (`prideDelta > 0`, HESOL `pride`), соперник с обидой испытывает **зависть** (`envyDelta > 0`, HESOL `envy`), равнодушный — только когнитивную оценку.
3. **Статус через ассоциацию vs откат за хвастовство**: упоминание связи с уважаемым героем (`associationClaim`) повышает престиж рассказчика; чрезмерное самовосхваление (`boastLevel >= 0.72`) вызывает раздражение (`bragIrritation`, HESOL `annoyance`) и падение доверия (`boastBacklashes`).
4. **Субъективная оценка правды и лжи**: слушатель **никогда** не читает `isObjectiveTruth`. Объективно правдивое, но неприятное/задевающее слушателя сообщение (`embarrassingOrHarshToListener`) может **ухудшить** отношения (`truthWorsenedRelations`); правдоподобная ложь способна временно улучшить престиж (`lieTemporarilyImproved`), пока не будет разоблачена (`exposeAchievementLie`), после чего доверие и честность обваливаются (подтверждено Юнитом 5 и Сценарием D).

---

### 10. Неблокирующее управление очередью диалога (`DialogueFloorChannel`, `src/sim/socialNetworkDialogue.ts`)

- Реализованы все 13 речевых актов управления очередью через UCOL AOE (`emitDialogueFloorAct`): `request_floor`, `claim_floor`, `hold_floor`, `yield_floor`, `interrupt`, `request_listening`, `demand_silence`, `invite_response`, `invite_turn`, `refuse_to_listen`, `acknowledge_listening`, `address_group`, `address_person`.
- **Отсутствие жёсткой блокировки**: `DialogueFloorChannel` координирует текущую очередь (`activeSpeakerId`, `pendingRequests`, `refusedListeners`), но никогда не замораживает других NPC: любой может перебить (`interrupt` — с реальным социальным штрафом к доверию перебитого), уступить слово (`yield_floor` — с ростом доверия) или отказаться слушать (`refuse_to_listen`) (подтверждено Юнитом 5 и Сценарием G).

---

### 11. 3D-визуализация поз и действий (`src/world/engine.ts`)

В цикл рендера NPC добавлена наглядная физическая визуализация состояний тела:
- `unconscious` / `incapacitated` — горизонтальное положение на земле (`rotation.x = Math.PI * 0.48`, прижато к поверхности).
- `prone` — лежачее/поваленное положение (`rotation.x = Math.PI * 0.44`).
- `trying_to_rise` — наклонённая промежуточная поза подъёма с усилием.
- `bandagingProgress > 0` — характерный наклон и движение рук перевязки.
- `lastStrikeTick` — направленный замах в сторону `lastStrikeDir`.
- `weaknessTier` (`moderate`/`severe`/`critical`) — визуально заметная сутулость/ослабленная походка.

---

### 12. Строго read-only диагностика в Observatory — Секция 33 (`src/sim/observatory.ts`, `src/components/ObservatoryModal.tsx`)

- В `captureObservatorySnapshot` добавлен полностью read-only срез `integratedBehavior` (копирует только агрегаты и недавние записи, не мутирует `WorldState` — доказано битовым тестом zero-interference!).
- В `ObservatoryModal.tsx` добавлена вкладка **`33. Интегрированное поведение (RZX)`** с 6 инспекторами:
  1. Намерения и 5-слойный фильтр насилия (пересмотры, паузы, отказы, поиски оружия/лекаря);
  2. Физиология (объём крови, кровотечения, ступени ослабления, бессознательные, лежачие, перевязки);
  3. Направленный бой и коллизии (попадания/промахи, случайные попадания, поглощение бронёй, падения, журнал инцидентов);
  4. Социальная сеть, знакомства и посредничество (2nd-order связи, лидеры-брокеры, падение доверия);
  5. Достижения, гордость/зависть и правда vs ложь (откаты хвастовства, временный выигрыш лжи, разоблачения);
  6. Очередь диалога (активные каналы, перебивания, уступки слова, отказы слушать).

---

### 13. Результаты юнит- и сценарного тестирования (`src/sim/integratedBehavior.test.ts`)

Команда: `npx tsx --test --test-reporter=spec src/sim/integratedBehavior.test.ts`  
Результат: **18 / 18 PASS (0 fail, ~4.78 s)**:
- **Unit 1**: кровопотеря, тяжёлое vs лёгкое кровотечение, ослабление, блокировка RZX при бессознательном состоянии, перевязка со временем, ~10x медленная регенерация — **PASS**.
- **Unit 2**: падения, уязвимость лежачего, вставание с кулдауном (без бесконечных циклов), раздельный голод и жажда — **PASS**.
- **Unit 3**: направленный удар (промах вне конуса / вне дистанции), случайное попадание в прохожего, поглощение бронёй, разделение коллизий — **PASS**.
- **Unit 4**: 5-слойный фильтр насилия (сдержанный гнев -> отказ; летальный безоружный мотив -> поиск оружия -> уход цели -> субъективный поиск человека), пауза/возобновление/отказ `SharedIntent` — **PASS**.
- **Unit 5**: знакомства без авто-дружбы + 2nd-order связи, посредничество и падение влияния при лжи, достижения (гордость друга vs зависть соперника vs откат хвастовства vs болезненная правда vs временный выигрыш лжи и разоблачение), очередь диалога (`address_group`, `interrupt`, `yield_floor`, `refuse_to_listen`) — **PASS**.
- **Сценарии A–J (все 10 каскадов)**:
  - **A**: Оскорбление/конфликт → гнев → летальная месть → поиск оружия → уход цели → динамическая переоценка и поиск человека — **PASS**.
  - **B**: Стражник расследует подозреваемого → друг отказывает/уклоняется → стражник идёт по альтернативной зацепке — **PASS**.
  - **C**: Посредник связывает разрозненные группы → получает влияние → теряет доверие → появляется конкурент — **PASS**.
  - **D**: Ложное хвастовство временно растит престиж до разоблачения vs болезненная правда ухудшает отношения — **PASS**.
  - **E**: Драка → падение → перевязка союзником → расхождение мнений свидетелей (герой vs преступник) → мотив мести — **PASS**.
  - **F**: Безоружная толпа (5 нападающих) физически окружает, выбивает равновесие, валит и подавляет воина в латах — **PASS**.
  - **G**: Коллективный диалог с запросом слова, перебиванием, обращением к группе и отказом слушать — **PASS**.
  - **H**: Цепочка социальной навигации к человеку через рекомендацию посредника — **PASS**.
  - **I**: Раненый NPC ищет лекаря, получает отказ и находит помощь у доверенного союзника — **PASS**.
  - **J**: Полный интегрированный мульти-тиковый каскад по поселениям (0 NaN, `nonMilitaryLod === 0`, единый `causalLog`) — **PASS**.

---

### 14. Диагностическая регрессия `seed=993013` и инварианты каталогов

- `NPC_ACTION_CARDS.length === 672` — **подтверждено**.
- `ALL_SOCIAL_CARDS.length === 137` — **подтверждено**.
- `nonMilitaryLod === 0` на всём прогоне `seed=993013` — **подтверждено**.
- Выживаемость, разнообразие действий, передача мемов и отсутствие `NaN` в координатах/физиологии — **PASS**.

---

### 15. Детерминизм, Save/Load и нулевое вмешательство Observatory

- Два независимых прогона с одинаковым `seed` дают битово-идентичное состояние `subjects`, `hubs`, `integratedBehavior`, `searchTelemetry`, `causalLog` (0 `Math.random()` в новых модулях).
- `serializeWorld` -> `deserializeWorld` полностью сохраняет и восстанавливает `physiology`, `integratedBehavior` (инциденты, знакомства, брокерские профили, 2nd-order связи, истории достижений, каналы диалога) и `ablation.integratedBehaviorEnabled`.
- `captureObservatorySnapshot(world)` не вносит **ни одной** мутации в `WorldState` (подтверждено сравнением `JSON.stringify` до и после снимка + прогоном `observatory.test.ts` 4/4 PASS).

---

### 16. Масштабирование производительности (100 / 500 / 1000 NPC, `nonMilitaryLod === 0`)

Реальные замеры из бенчмарка `integratedBehavior.test.ts` (`stepSubjectPhysiology` + `stepCharacterCollisions` на всех живых NPC, `nonMilitaryLod === 0`):

| Население | Время physiology + collisions (ms / tick) | `nonMilitaryLod` |
|---:|---:|---:|
| 100 NPC | **0.95 – 1.08 ms** | `0` |
| 500 NPC | **6.22 – 11.38 ms** | `0` |
| 1000 NPC | **8.76 – 20.09 ms** | `0` |

Линейная сложность `O(N)` за счёт локального пространственного хеширования (`cellSize = 2.4`) без квадратичного перебора пар.

---

### 17. Регрессионный прогон существующих наборов тестов

Пройдены без регрессий (100% PASS):
- `src/sim/integratedBehavior.test.ts` — **18/18 PASS**
- `src/sim/intentSearch.test.ts` — **20/20 PASS**
- `src/sim/hesolUcol.test.ts` — **PASS** (включая 12-way ablation matrix и 52 проверки)
- `src/sim/relationalCommunication.test.ts` — **5/5 PASS**
- `src/sim/socialEpistemicsJustice.test.ts` — **PASS**
- `src/sim/brainReconstruction.test.ts` — **PASS**
- `src/sim/rzxIntegration.test.ts` — **PASS**
- `src/sim/observatory.test.ts` — **4/4 PASS**
- `src/sim/lodRestriction.test.ts` — **6/6 PASS**
- `src/sim/spatialPerception.test.ts` — **10/10 PASS**
- `src/sim/cardCalibration.test.ts` — **PASS**
- `src/sim/authorityEnforcement.test.ts` — **PASS**
- `src/sim/civilizationReconstruction.test.ts` — **7/7 PASS**
- `src/sim/survivalAndCombat.test.ts` — **9/9 PASS**
- `src/sim/sim.test.ts` (`stepCombatAndRaids resolves interfaction and intrafaction grain-looting battles with real casualties`) — **PASS** (устранена обнаруженная в ходе регрессии проблема с калибровкой урона безоружного ближнего боя и сохранением боевого контакта между раундами).

*Честное примечание по `src/sim/sim.test.ts`*: в старом монолитном наборе `sim.test.ts` (111 тестов) 6 давних тестов из предыдущих этапов (до этого обновления: `diplomatic mediation`, `unmanned carts`, `empty abandoned hub`, `untended beacons`, `demographic overshoot peak 69 vs 56`, направление `actor.pos.x` в `Frequency Lab`) имели предсуществующие расхождения, не связанные с данным обновлением. Все 14 профильных и интеграционных наборов, а также боевая регрессия `sim.test.ts`, проходят на 100%.

---

### 18. Сборка, статическая проверка и живая браузерная верификация

- `npm run build` (`compile_applet`) — **успешно (0 ошибок)**.
- `tsc --noEmit` (`lint_applet`) — **0 ошибок**.
- Проведена живая проверка в Chromium (`playwright-cli`, `1440×900`): вход в симуляцию, открытие Observatory → Секция **`33. Интегрированное поведение (RZX)`**, визуальная инспекция скриншота всех 6 диагностических блоков и проверка `0` критических ошибок консоли.
- Известные ограничения / направления дальнейшего углубления:
  - Автоматический спавн спонтанных диалоговых очередей между >3 NPC в мирное время можно дополнительно обогатить специальными карточками собраний (сейчас события очереди возникают через `stepSocialNetworkAndDialogue` и прямые социальные сценарии).
  - Визуализацию повязок и выроненного оружия на земле в `engine.ts` можно в будущем дополнить отдельными 3D-мешами предметов на земле.
