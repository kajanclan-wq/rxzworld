# RZX — Intent-Oriented Search, Knowledge Acquisition, Guidance & Social Navigation

## Технический отчёт по полной реализации и верификации (§34)

---

## 1. Исходное состояние архитектуры (Phase 1 — Forensic Audit)

На момент аудита в репозитории уже функционировала единая когнитивно-социальная архитектура NPC:

- **RZX Core (`src/sim/rzx.ts`)**: `stepRzxCognition`, `DialecticField` (6 операторов), `ResonantToken`, 10 RZX-операторов, 7 когнитивных режимов, левый/правый каналы, `FeedbackLoop`, 672 карточки действий (`NPC_ACTION_CARDS.length === 672`) и 137 социальных карточек (`ALL_SOCIAL_CARDS.length === 137`).
- **Мозг и память (`src/sim/brainCore.ts`)**: `evaluateDirective`, `requestNpcDirective`, `stepBrainCore`, `addNpcMemory`, `memoryRetentionScore`, `Mirror System`, `PFC`, `Predictive Cognition`, `SharedIntent`.
- **Эмоциональная система HESOL (`src/sim/hesolEmotions.ts`)**: `triggerHesolEmotionEvent`, `stepHesolEmotions`, `getHesolModifiers`, 21+ эмоций, appraisal, маска ПФК и прорывы эмоций.
- **Физическая акустическая речь UCOL (`src/sim/relationalCommunication.ts`, `src/sim/ucolAcoustics.ts`)**: `emitSemanticMessage` (строго физический AOE-радиус, затухание звука, cocktail-party masking, слышимость → понимание → интерпретация), `JointPlan`, `KnownPersonRecord`, `Rumor`/claims, `stepRelationalCommunication`.
- **Социальная эпистемика и юстиция (`src/sim/socialEpistemicsJustice.ts`)**: `SubjectiveBelief`, `WorldEvidence`, `ClaimRecord` с `sourceChain` и дедупликацией не-независимых источников.
- **Институт стражи (`src/sim/governance.ts`)**: `stepGuardInstitution` (цепочка ордер → приближение → сопротивление → конвоирование → задержание).
- **Observatory (`src/sim/observatory.ts`, `src/components/ObservatoryModal.tsx`)**: строго read-only сборщик телеметрии и UI из 31 раздела, проверенный на бит-точное отсутствие влияния (`observatory.test.ts`).
- **Инварианты масштабирования (`src/sim/lodRestriction.test.ts`, `src/sim/world.ts`)**: `nonMilitaryLod === 0`, полный детерминизм без `Math.random()`.

---

## 2. Найденные проблемы и разрывы причинных цепочек

Аудит выявил 6 системных эпистемических разрывов до начала реализации:

1. **Отсутствие структуры пробела знаний (Knowledge Gap) внутри RZX**: NPC не различали «объект отсутствует в мире» и «я не знаю, где находится объект / маршрут / кто знает».
2. **Незащищённая пространственная память**: критически важные воспоминания о еде, воде, убежище и поселениях конкурировали в общем пуле `brain.memory` и могли вытесняться бытовым шумом без разделения на `primary / alternative / historical` и без отслеживания устаревания (`perceivedExists`, `believedDestroyed`, `failedChecks`).
3. **Скрытая всеведущность стражи (`src/sim/governance.ts`)**: в `stepGuardInstitution` (Stage 2 и Stage 3) стражники могли двигаться напрямую к объективным координатам `suspect.pos`, даже когда подозреваемый находился вне зоны их реальной видимости.
4. **Отсутствие навигационных речевых актов UCOL**: `SpeechActKind` не содержал актов для вопросов о местоположении, маршрутах, информационных посредниках и запросах/отказах сопровождения.
5. **Отсутствие независимой модели проводника и сопровождающего**: `JointPlan` не поддерживал раздельную мотивацию `guide` и `follower`, а также добровольное расхождение при обнаружении альтернативной цели.
6. **Отсутствие трассировки причин поиска в Observatory**: в снимке Observatory не было видно досье поиска, альтернативных стратегий, истории опросов, ошибок идентификации (одинаковые имена/поселения) и пар сопровождения.

---

## 3. Реальные механизмы, которые удалось переиспользовать

- **`RzxState` (`src/sim/types.ts`, `src/sim/rzx.ts`)**: `searchState` встроен прямо в `Subject.rzx` (единый мозг, автоматическое сохранение/загрузка и влияние на `signalUncertainty`, `signalArousalDelta` и `leftChannel.activeConcepts`).
- **`requestNpcDirective` и `memoryRetentionScore` (`src/sim/brainCore.ts`)**: все поисковые действия (подход к информатору, опрос, навигация к гипотезе, исследование сектора, следование за проводником, патрулирование подозреваемого) подаются как директивы в единый контур принятия решений мозга; защищённая пространственная память использует тег `'protected_spatial'` в существующей `memoryRetentionScore`.
- **Физическая речь UCOL (`emitSemanticMessage` в `src/sim/relationalCommunication.ts`)**: каждый вопрос, ответ, рекомендация посредника, согласие или отказ в сопровождении и обман проходят через реальную физическую акустическую доставку AOE (`ucolAcoustics.ts`), проверку слышимости, понимания и речевую реализацию `realizeSemanticMessage`.
- **HESOL (`triggerHesolEmotionEvent`, `getHesolModifiers` в `src/sim/hesolEmotions.ts`)**: отказ в помощи, вскрытие обмана, находка цели и кооперация изменяют реальные эмоциональные состояния (`anger`, `resentment`, `frustration`, `relief`, `trust`/relations), а эмоции влияют на выбор стратегии и готовность помочь.
- **`JointPlan` (`src/sim/relationalCommunication.ts`)**: расширен для сопровождения (`kind: 'guidance'`) и совместного поиска (`kind: 'joint_search'`) без создания дублирующей системы планов.
- **Эпистемика слухов и источник-цепочек (`sourceChain`, `hopCount`, `originId`)**: переиспользована для дедупликации не-независимых подтверждений слухов и затухания уверенности при пересказах.
- **Observatory (`src/sim/observatory.ts`, `src/components/ObservatoryModal.tsx`)**: расширен новый раздел `32. Поиск, знания и навигация (RZX)` внутри существующей read-only архитектуры без создания сторонних панелей.

---

## 4. Новые структуры, которые пришлось создать (с обоснованием)

В `src/sim/types.ts` добавлены минимально необходимые типы, которых ранее не существовало в проекте:

- **`ProtectedSpatialMemoryEntry` (`ProtectedSpatialCategory`, роли `primary | alternative | historical`)**: необходим для отделения субъективного пространственного знания от `WorldState` и для защиты жизненных источников (еда, вода, укрытие, поселения, ориентиры) от вытеснения бытовым шумом.
- **`KnownRouteRecord`**: субъективный маршрут с ориентирами, стоимостью, риском и числом провалов (отдельно от геометрии карты).
- **`PersonLocationMemory`**: субъективная память о человеке по имени/описанию отдельно от реального `Entity ID`, что делает возможными устаревшие сведения и путаницу между тёзками.
- **`SearchDossier`, `KnowledgeGap`, `SearchHypothesis`, `AskedNpcRecord`, `SearchCausalStep`**: накопительное рабочее досье поиска внутри `Subject.rzx.searchState` с версией контекста (`contextVersion`), позволяющее возвращаться к прежним собеседникам при появлении новых сведений и сохранять полную причинную трассу.
- **`GuidanceParticipation`**: индивидуальное состояние роли `guide` или `follower` для каждого независимого агента без объединения физиологических потребностей.
- **`NpcSearchState` и `SearchSystemTelemetry` / `SearchTelemetryEvent`**: агрегат поискового состояния NPC (внутри `RzxState`) и read-only телеметрия для Observatory.

---

## 5. Изменённые файлы

- `src/sim/types.ts` — типы подсистемы поиска, `RzxState.searchState`, `AblationConfig.intentSearchEnabled`, `WorldState.searchTelemetry`.
- `src/sim/relationalCommunication.ts` — категория `'search_navigation'`, 11 навигационных `SpeechActKind`, навигационные поля `SemanticComponents`, расширение `JointPlan`, RU/EN речевая реализация `realizeSemanticMessage`, хук `registerSearchSpeechListener` после физического цикла AOE в `emitSemanticMessage`.
- `src/sim/brainCore.ts` — приоритетное удержание `'protected_spatial'` в `memoryRetentionScore` (+0.65).
- `src/sim/rzx.ts` — подача `knowledgeGapMotivation` и сигнала неопределённости поиска в `signalUncertainty` / `signalArousalDelta` и `leftChannel.activeConcepts`, сохранение `searchState` через `...prev`.
- `src/sim/governance.ts` — интеграция `ensureGuardInvestigationDossier` и `canGuardVisuallySeeSuspect` в `stepGuardInstitution` (Stage 2/3) для устранения глобального знания координат подозреваемого вне видимости.
- `src/sim/world.ts` — инициализация `intentSearchEnabled: true` и `searchTelemetry: createInitialSearchTelemetry()` в `createInitialWorld` и `deserializeWorld`, вызов `stepIntentSearch(state, dt)` в `stepWorld` сразу после `stepRelationalCommunication`.
- `src/sim/observatory.ts` — строго read-only сборка секции `intentSearch` в `ObservatorySnapshot`.
- `src/components/ObservatoryModal.tsx` — вкладка `32. Поиск, знания и навигация (RZX)` с отображением сводных счётчиков, активных досье, оценённых стратегий, причинных трасс, пар сопровождения и событий.

---

## 6. Новые файлы

- `src/sim/intentSearch.ts` (3370 строк) — единый движок целеориентированного поиска, защищённой пространственной памяти, маршрутов, памяти о людях, многофакторной оценки стратегий RZX, обработки UCOL-опросов/отказов/обмана/посредников, локальной верификации, независимого сопровождения, детективных досье стражи, совместного поиска и пространственной сетки (`CELL_SIZE = 32`).
- `src/sim/intentSearch.test.ts` (1084 строки) — полный набор из 20 интеграционных, детерминистических и масштабируемых тестов (§27).
- `RZX_INTENT_ORIENTED_SEARCH_AND_SOCIAL_NAVIGATION_REPORT.md` — настоящий итоговый технический отчёт (§34).

---

## 7. Изменённые интерфейсы

- `RzxState` (`src/sim/types.ts`): добавлено `searchState?: NpcSearchState`.
- `AblationConfig` (`src/sim/types.ts`): добавлено `intentSearchEnabled?: boolean`.
- `WorldState` (`src/sim/types.ts`): добавлено `searchTelemetry?: SearchSystemTelemetry`.
- `MessageCategory` (`src/sim/relationalCommunication.ts`): добавлено `'search_navigation'`.
- `SpeechActKind` (`src/sim/relationalCommunication.ts`): добавлены `'ask_location' | 'ask_who_knows' | 'ask_route' | 'request_guidance' | 'inform_location' | 'report_last_seen' | 'explain_route' | 'recommend_contact' | 'offer_guidance' | 'accept_guidance' | 'refuse_guidance'`.
- `SemanticComponents` (`src/sim/relationalCommunication.ts`): добавлены поля `searchDossierId`, `searchCategory`, `searchTargetLabel`, `searchPlaceLabel`, `searchLandmarkHint`, `searchApproxPos`, `searchDirectionHint`, `recommendedContactId`, `recommendedContactName`, `recommendedContactPos`, `searchContextVersion`, `searchObjectDestroyed`, `searchPersonDescription`, `guidanceRefusalReason`, `guidanceJointPlanId`, `searchIsFalseLead`.
- `JointPlan` (`src/sim/relationalCommunication.ts`): добавлены `kind?: 'general' | 'guidance' | 'joint_search'`, `guideId?`, `targetLabel?`, `participantGoals?`, `divergedIds?`.
- `ObservatorySnapshot` (`src/sim/observatory.ts`): добавлена read-only секция `intentSearch`.

---

## 8. Подключённые причинные цепочки

1. **Физиологический и автономный поиск**:
   `Need (hunger/thirst/shelter/goal)` → `detectAutonomousKnowledgeGaps` → `startSearchDossier` (проверка `ProtectedSpatialMemoryEntry` / `KnownRouteRecord`) → `RZX knowledgeGapMotivation` → `evaluateSearchStrategies` → `executeDossierStep` (физическое движение или подход к информатору) → `observeLocalEnvironmentForSearch` / `verifyActiveDossiersLocally` → обновление защищённой памяти и завершение досье → передача доступа к действию (`forage`/`eat`) и обратная связь.
2. **Социальный информационный поиск и посредники**:
   `Intent` → `scoreInformantCandidate` → физическое сближение (`SPEECH_INQUIRY_RANGE = 22`) → `sendSearchInquiry` → `emitSemanticMessage` (UCOL AOE) → физическая слышимость и понимание (`understood`) → `onSearchSpeechReceived` → `evaluateCooperationDecision` → `buildResponderAnswer` → ответный `emitSemanticMessage` → `integrateReceivedNavigationKnowledge` (новая гипотеза / посредник / рост `contextVersion` / эмоции HESOL / сдвиг доверия).
3. **Независимое сопровождение**:
   `request_guidance` (UCOL AOE) → оценка стоимости, риска, доверия и собственной занятости проводника → `accept_guidance` или `refuse_guidance` → создание `JointPlan(kind='guidance')` и независимых `GuidanceParticipation` → `stepGuidanceParticipation` (проводник движется по собственной мотивации, ведомый самостоятельно следует в пределах видимости и может переключиться на альтернативную цель, пока проводник продолжает путь).
4. **Детективное расследование стражи**:
   Ордер в `stepGuardInstitution` → `canGuardVisuallySeeSuspect === false` → `ensureGuardInvestigationDossier` → опрос свидетелей через UCOL AOE → отказы/уклонения/ложь друзей подозреваемого → независимые досье и гипотезы разных стражников без синхронизации памяти → физическая проверка улик и корректировка убеждений.

---

## 9. Связь с RZX Core

- `Subject.rzx.searchState` хранится непосредственно внутри `RzxState` и переносится через `stepRzxCognition` (`src/sim/rzx.ts`).
- Активный пробел знаний (`knowledgeGapMotivation`) повышает `signalUncertainty` и `signalArousalDelta`, а цель поиска добавляется в `leftChannel.activeConcepts` внутри `stepRzxCognition`.
- `evaluateSearchStrategies` учитывает текущую когнитивную нагрузку, диссонанс/определённость RZX, оценки ПФК (стоимость/риск/ожидаемый выигрыш) и модификаторы HESOL; выбранное действие оформляется через `requestNpcDirective` без обхода RZX и без изменения количества карточек (`672 / 137`).

---

## 10. Связь с HESOL

- В `evaluateCooperationDecision` и `evaluateSearchStrategies` читаются реальные модификаторы `getHesolModifiers(npc)` (страх, гнев, обида, доверие, эмпатия, усталость/подавленность).
- Отказ в помощи вызывает реальное событие `triggerHesolEmotionEvent` у просителя и изменяет отношения (`trust`, `resentment`).
- Раскрытие намеренного обмана при локальной проверке пустой/ложной точки (`verifyActiveDossiersLocally`) запускает эмоциональную реакцию гнева/предательства (`triggerHesolEmotionEvent`) и снижает `relations[sourceId].trust` с ростом `resentment`.

---

## 11. Связь с UCOL

- Вся коммуникация поиска идёт исключительно через `emitSemanticMessage` (`src/sim/relationalCommunication.ts`) и физическую акустическую модель (`src/sim/ucolAcoustics.ts`).
- Регистрация обработчика выполнена через `registerSearchSpeechListener(onSearchSpeechReceived)` без циклических зависимостей и срабатывает только для слушателей, прошедших физический расчёт дистанции, окклюзии, слышимости и `understood === true`.
- Для предотвращения акустического шторма в людных хабах автоответ в `onSearchSpeechReceived` (Part A) срабатывает только для `intendedTargetIds` (с защитой глубины рекурсии `searchSpeechHookDepth`), в то время как случайные прохожие в радиусе AOE (Part B) могут пассивно подслушивать ответы и слухи с проверкой слышимости.
- Все 11 новых `SpeechActKind` поддержаны в процедурном генераторе фраз `realizeSemanticMessage` (RU/EN).

---

## 12. Связь с памятью

- `ProtectedSpatialMemoryEntry` хранит субъективные записи по категориям (`FOOD_SOURCE`, `WATER_SOURCE`, `SHELTER`, `SETTLEMENT`, `LANDMARK`, `RESOURCE`, `DANGER`) с ролями `primary / alternative / historical`, признаками `perceivedExists`, `believedDestroyed`, `failedChecks`, `sourceId`, `hopCount`, `sourceChain`.
- Каждая важная пространственная запись дублируется как защищённый след `'protected_spatial'` в `brain.memory`, а `memoryRetentionScore` в `src/sim/brainCore.ts` даёт ему бонус `+0.65`, предотвращая случайное вытеснение бытовым шумом.
- При физическом уничтожении/истощении ресурса в мире память NPC **не обновляется магически**: персонаж помнит прежний источник, может прийти к нему, и только после визуального наблюдения (`observeLocalEnvironmentForSearch`) помечает запись `perceivedExists = false, believedDestroyed = true, role = 'historical'` и начинает поиск альтернативы (доказано в TEST 17).
- `PersonLocationMemory` отделяет имя/описание от `suspectedEntityId`, позволяя устаревание (`isStale`) и путаницу между двумя тёзками с последующим исправлением (TEST 11, TEST 12).

---

## 13. Связь с Mirror и Predictive Cognition

- Выбор потенциального информатора (`scoreInformantCandidate`) и решение о сотрудничестве/отказе/обмане (`evaluateCooperationDecision`) используют социальную модель собеседника (`relations`, `trust`, `fear`, `resentment`, `familiarity`, роль/профессия, репутация, знание о прошлом обмане).
- Оценка стратегий (`evaluateSearchStrategies`) рассчитывает ожидаемую полезность, стоимость маршрута, риск и вероятность успеха каждого кандидата (`direct_known`, `information_search`, `guidance_search`, `exploratory_search`, `verify_contradiction`, `alternative_strategy`, `follow_guide`, `wait_or_defer`), записывая все рассмотренные опции в `dossier.evaluatedOptions` для трассировки в Observatory.
- Повторный опрос того же собеседника штрафуется при неизменном `contextVersion`, но снова становится перспективным при появлении нового контекста/ориентира (`contextVersion` увеличивается — доказано в TEST 4 и TEST 18).

---

## 14. Связь с SharedIntent и JointPlan

- Согласие на сопровождение создаёт реальный `JointPlan` (`kind: 'guidance'`, `guideId`, `targetLabel`, `participantGoals`, `divergedIds`) в `state.relationalComm.jointPlans`.
- Проводник и сопровождающий сохраняют полностью независимые физиологические потребности, память и намерения. Если ведомый по пути замечает подходящую альтернативу (например, еду ближе), он выходит из сопровождения (`divergedIds.push(follower.id)`, `guidance.status = 'diverged'`), а проводник продолжает свой маршрут самостоятельно (доказано в TEST 6 и TEST 7).
- `tryCoordinateJointSearch` объединяет двух NPC с пересекающимися, но не идентичными целями в `JointPlan(kind: 'joint_search')`, обеспечивая обмен гипотезами и последующее независимое расхождение (доказано в TEST 19).

---

## 15. Связь с Guard System

- В `src/sim/governance.ts` (`stepGuardInstitution`, Stage 2 и Stage 3) добавлена проверка `canGuardVisuallySeeSuspect(state, guard, suspect)`.
- Если подозреваемый находится за пределами визуальной видимости (`d > 42 && !canGuardVisuallySeeSuspect`), стражник **не получает** объективные координаты `suspect.pos` — вместо этого вызывается `ensureGuardInvestigationDossier`, и стражник ведёт расследование через опрос свидетелей, обработку противоречивых/ложных показаний и независимую проверку гипотез.
- Друзья подозреваемого при опросе стражником оценивают лояльность/страх/доверие и могут отказать, уклониться или намеренно дезинформировать, а два стражника, опрашивающие разных свидетелей, формируют независимые и расходящиеся версии без синхронизации памяти (доказано в TEST 13, 14, 15; при этом `authorityEnforcement.test.ts` Test B со стартовой дистанцией `~34u` полностью сохранил обратную совместимость).

---

## 16. Изменения Observatory

- В `src/sim/observatory.ts` добавлена read-only секция `snapshot.intentSearch`, агрегирующая:
  - общие счётчики (`activeDossiersCount`, `totalSearchesStarted`, `totalSearchesResolved`, `totalSearchesAbandoned`, `totalInquiries`, `totalAnswers`, `totalRefusals`, `totalDeceptions`, `totalDeceptionsUncovered`, `totalMisidentifications`, `totalGuidanceStarted`, `totalGuidanceCompleted`, `totalGuidanceDiverged`, `totalJointSearches`, `totalStaleChecks`, `totalProtectedSpatialEntries`, `totalKnownRoutes`, `totalPersonMemories`);
  - подробные активные досье (`activeDossiers`): `npcId`, `originalIntentRu`, `currentGoalRu`, `category`, `strategy`, `stage`, `priority`, `salience`, `contextVersion`, `hypothesesCount`, `contradictionsCount`, `askedCount`, `evaluatedOptions`, `causalTrace`;
  - активные пары сопровождения (`guidancePairs`) и журнал последних поисковых событий (`recentEvents`).
- В `src/components/ObservatoryModal.tsx` добавлена вкладка **`32. Поиск, знания и навигация (RZX)`** (`intent_search`), отображающая все указанные метрики, досье, причинные цепочки и пары сопровождения.
- В TEST 20 доказано бит-точное нулевое влияние `collectObservatorySnapshot` на состояние симуляции (идентичные позиции, память и досье после шагов с Observatory и без него).

---

## 17. Результаты каждого интеграционного теста

### Новый набор из 20 тестов (`npx tsx src/sim/intentSearch.test.ts`) — **20/20 PASS**

| Тест | Сценарий | Результат и наблюдаемое доказательство |
|---|---|---|
| TEST 1 | Голодный NPC не знает, где еда | **PASS** — физическое перемещение `moved=20.2u`, обнаружение источника, обновление защищённой памяти, переход к `action=forage`, отсутствие зависания в наблюдении |
| TEST 2 | Известен объект, неизвестно поселение | **PASS** — NPC знает про кухню в Слободе, не знает где Слобода, через UCOL-опрос получает направление/координаты и обновляет гипотезу |
| TEST 3 | Информационный посредник | **PASS** — первый информатор рекомендует второго (`recommend_contact`), искатель подходит ко второму, получает знание через UCOL и продолжает поиск |
| TEST 4 | Повторный вопрос с новым контекстом | **PASS** — после неудачного первого разговора и получения новой зацепки (`contextVersion` вырос) искатель возвращается к первому собеседнику и получает ответ |
| TEST 5 | Неизвестное поселение и маршрут | **PASS** — получение сведений о поселении и запись `KnownRouteRecord` с ориентирами через разговор и наблюдение |
| TEST 6 | Независимый проводник и сопровождающий | **PASS** — `guideX=14.6`, `followerX=5.4`, независимое движение через `JointPlan(kind='guidance')` без телепортации и слияния потребностей |
| TEST 7 | Расхождение к альтернативной цели | **PASS** — ведомый замечает близкую еду, прекращает следование (`diverged`), проводник продолжает собственный маршрут |
| TEST 8 | Отказ в помощи и последствия | **PASS** — отказ через UCOL (`refuse_guidance`), рост негативных эмоций HESOL / падение доверия, переключение стратегии искателя |
| TEST 9 | Намеренный обман и разоблачение | **PASS** — ложная наводка (`searchIsFalseLead`), физическая проверка пустого места, вскрытие обмана, падение доверия и рост обиды к лжецу |
| TEST 10 | Две одинаково названные Слободы | **PASS** — неоднозначное сообщение вызывает ошибочную привязку к другой Слободе (misidentification), ошибка сохраняется до физического опровержения |
| TEST 11 | Поиск человека и устаревшая локация | **PASS** — опрос о последнем появлении, получение устаревших данных (`report_last_seen`), физическая проверка пустого места, пометка `isStale` |
| TEST 12 | Два NPC с одинаковыми именами | **PASS** — неполное описание приводит к путанице тёзок, последующая визуальная встреча выявляет ошибку и корректирует досье |
| TEST 13 | Детективное расследование стражника | **PASS** — стражник без доступа к `suspect.pos` опрашивает свидетелей, получает противоречивые показания и строит гипотезы |
| TEST 14 | Социальный отказ/ложь стражнику от друга | **PASS** — друг подозреваемого на основе отношений/HESOL отказывает или дезинформирует стражника, стражник фиксирует реакцию |
| TEST 15 | Два независимых стражника | **PASS** — два стражника получают разные показания и приходят к разным гипотезам без синхронизации памяти |
| TEST 16 | Многоходовые слухи и дедупликация | **PASS** — затухание уверенности по `hopCount`, искажение координат и отказ считать повтор слуха из того же `originId` независимым подтверждением |
| TEST 17 | Защищённая память и уничтоженный источник | **PASS** — уничтоженный источник сохраняется в защищённой памяти до личного прихода NPC, после наблюдения помечается `believedDestroyed` и запускается поиск альтернативы |
| TEST 18 | Отсутствие бессмысленных циклов | **PASS** — после серии отказов и пустых проверок искатель снижает ценность повторения и переключается на `exploratory_search` |
| TEST 19 | Совместный поиск | **PASS** — кооперация двух NPC с пересекающимися целями (`JointPlan(kind='joint_search')`), обмен гипотезами и сохранение индивидуальных мотивов |
| TEST 20 | Save/Load, детерминизм, Observatory и масштаб 100/500/1000 | **PASS** — бит-точный детерминизм при одном seed, полная сохранность досье/памяти после Save/Load, нулевое влияние Observatory, `nonMilitaryLod === 0` на всех масштабах |

### Регрессионная проверка всех 10 существующих тестовых наборов — **10/10 PASS**

- `src/sim/hesolUcol.test.ts` — **PASS**
- `src/sim/relationalCommunication.test.ts` — **PASS**
- `src/sim/socialEpistemicsJustice.test.ts` — **PASS**
- `src/sim/brainReconstruction.test.ts` — **PASS** (9/9 абляций CAUSAL; 56 NPC → 4.90 ms/step; 1050 NPC → 344.29 ms/step; `nonMilLOD=0`)
- `src/sim/rzxIntegration.test.ts` — **PASS**
- `src/sim/observatory.test.ts` — **PASS** (672 карточки, `bytes=7932775`, zero-interference)
- `src/sim/lodRestriction.test.ts` — **PASS** (`nonMilLod=0`)
- `src/sim/spatialPerception.test.ts` — **PASS** (10/10 сценариев)
- `src/sim/cardCalibration.test.ts` — **PASS** (7/7 subtests)
- `src/sim/authorityEnforcement.test.ts` — **PASS** (Tests A–H + 5-way ablation)

---

## 18. Результаты сборки, проверки типов и живой UI-верификации

- `compile_applet` (`npm run build`) — **PASS** (сборка Vite успешна без ошибок).
- `lint_applet` (`tsc --noEmit`) — **PASS** (`0` ошибок TypeScript по всему проекту).
- Живая проверка в headless Chromium (`http://localhost:3000`, `1440×900`): вход в мир, открытие Observatory → вкладка **`32. Поиск, знания и навигация (RZX)`** — `0` ошибок консоли, `0` предупреждений, мгновенное отображение реальной телеметрии (`412` пространственных записей, `369` защищённых слотов, `72` записей памяти о людях при 81 NPC, время аудита `19.9 мс`).
- Инварианты сохранены: `NPC_ACTION_CARDS.length === 672`, `ALL_SOCIAL_CARDS.length === 137`, `Math.random()` в новом коде отсутствует (`0` вызовов).

---

## 19. Производительность (TEST 20, `nonMilitaryLod === 0`)

Измерено для `stepIntentSearch` с пространственной хеш-сеткой (`CELL_SIZE = 32`), детерминированным локальным окном внимания в плотных хабах (до 24 соседей с обязательным сохранением активных целей/проводников) и масштабируемым фоновым периодом (`bgInterval = 3 / 8 / 14`):

| Популяция | Время `stepIntentSearch` (ms/tick) | `nonMilLod` | Активных досье | UCOL-опросов | Память поиска (`SearchMemKB`) |
|---:|---:|---:|---:|---:|---:|
| **100 NPC** | **1.88 ms/tick** | **0** | 2 | 1 | 450 KB |
| **500 NPC** | **34.40 ms/tick** | **0** | 23 | 71 | 1277 KB |
| **1000 NPC** | **73.93 ms/tick** | **0** | 39 | 141 | 1760 KB |

Дополнительная оптимизация локального окна внимания в плотных хабах и O(1)-поиска `personMemory[id]` сократила время на 1000 NPC со 126.18 ms/tick до 73.93 ms/tick (-41%) и объём памяти с 2792 KB до 1760 KB (-37%) без отключения индивидуальной причинности и при `nonMilitaryLod === 0`.

---

## 20. Сохранение и загрузка

- Все структуры (`searchState`, `dossiers`, `spatialMemory`, `routes`, `personMemory`, `guidance`, `searchTelemetry`, расширенный `JointPlan`) хранятся в JSON-сериализуемых полях `WorldState` и `Subject.rzx`.
- `deserializeWorld` в `src/sim/world.ts` гарантирует обратную совместимость со старыми сохранениями (`ensureNpcSearchState`, `createInitialSearchTelemetry`, `intentSearchEnabled`).
- В TEST 20 подтверждено: после `serializeWorld` → `deserializeWorld` сохраняются исходная цель, гипотезы, история опросов, защищённая память, маршруты и стратегия, а два независимых прогона с одинаковым `seed` дают бит-идентичный результат.

---

## 21. Оставшиеся ограничения

1. **Пространственная навигация по маршруту**: `KnownRouteRecord` оперирует последовательностью ориентиров и промежуточных координат (waypoints), а не полноценным A*-графом обхода узких интерьеров зданий.
2. **Окно локального внимания при сверхплотном скоплении (>24 NPC в одной ячейке 32×32)**: для сохранения O(1)-стоимости в хабах на 1000 NPC применяется детерминированная ротация 24 ближайших соседей за тик (при этом активная цель опроса, разыскиваемый и проводник всегда включаются гарантированно).
3. **Упреждающий поиск при низких запасах**: `detectAutonomousKnowledgeGaps` запускает упреждающий поиск еды/воды/укрытия при приближении порогов потребностей или приближении ночи, но пока не строит многодневных экономических планов логистики караванов.

---

## 22. Нереализованные части

- Все 20 обязательных интеграционных сценариев (§27), защищённая пространственная память, UCOL-навигация, независимое сопровождение, детективные расследования стражи, сохранение/загрузка и раздел 32 в Observatory реализованы и проверены.
- Отдельные узкоспециализированные расширения, выходящие за рамки ядра поиска (например, физическое рисование карт на бумажных предметах инвентаря или судебный перекрёстный допрос в здании суда), сознательно не добавлялись как избыточные подсистемы (§30 п. 22).

---

## 23. Обнаруженные проблемы, которые требуют отдельной работы

1. **Акустическая перегрузка UCOL в плотных хабах (500–1000 NPC)**: при одновременных разговорах десятков NPC в одном хабе `activeAcoustics` в `ucolAcoustics.ts` естественно вызывает сильное коктейльное маскирование (`understood = false`). В `intentSearch.ts` автоответ ограничен целевым адресатом (`intendedTargetIds`), однако в будущем полезно добавить адаптивное повышение громкости или отход в сторону при шумном хабе на уровне самого `ucolAcoustics.ts`.
2. **Доступ и физический перенос еды в экономике хаба**: поисковая подсистема честно доводит голодного NPC до найденного источника и переводит его к `forage`/доступу, но в сценариях жёсткого нормирования складов доступ к зерну по-прежнему зависит от существующих правил доступа/распределения в `world.ts` и `governance.ts`.
3. **Многозвенные торговые/караванные маршруты между далёкими поселениями**: `KnownRouteRecord` уже готова к хранению цепочек ориентиров, и её стоит дополнительно связать с системой экспедиций и караванов в `world.ts` в отдельной итерации.
