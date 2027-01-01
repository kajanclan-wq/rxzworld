# RZX — HESOL & UCOL: Пространственная AOE-коммуникация и иерархическая эмоциональная архитектура

**Отчёт о полном аудите, интеграции, абляциях и верификации**

---

## 1. Исходное состояние системы до изменений

До интеграции HESOL и UCOL в проекте уже существовала развитая, модульная когнитивная архитектура NPC, построенная вокруг единого ядра RZX (`Subject.rzx`):

- **Мозг RZX (`src/sim/rzx.ts`, `src/sim/brainCore.ts`)**: два полушария (`LeftChannel`, `RightChannel`), лимбическая система с базовыми осями (`valence`, `arousal`, `threat`, `opportunity`), префронтальная кора (`PrefrontalState`: `focus`, `inhibition`, `planHorizon`, `narrativeCoherence`), 8 резонансных токенов (`ResonantToken`), 10 операторов, 7 когнитивных режимов, `MetaSyntax`, `DialecticField`, `Mirror` (`MirrorEstimate`), интегрированная память (`MemoryTrace[]`), `SharedIntent`, единый арбитр намерений (`IntentArbitrator`) и каузальный `FeedbackLoop`.
- **Карточная система (`src/sim/governance.ts`, `src/sim/socialFriendshipCards.ts`, `src/sim/socialEpistemicsJustice.ts`)**: 672 карточки действий `NPC_ACTION_CARDS` и 137 социальных карточек `ALL_SOCIAL_CARDS`, но эмоциональное влияние сводилось к грубым лимбическим осям (`valence`/`threat`/`arousal`), из-за чего досуговые (`leisure`), социальные (`social`), абсурдные (`absurd`), примирительные и эмоционально-импульсивные карточки недополучали мотивацию при спокойном или эмоционально насыщенном состоянии NPC.
- **Коммуникация (`src/sim/relationalCommunication.ts`)**: уже содержала `SemanticMessage`, многостадийное понимание (`comprehendMessage`), слухи (`RumorChain`), ложь (`LieRecord`), мемы (`MemeRecord`) и `JointPlan`, но имела критические архитектурные разрывы:
  1. Отсутствовала динамическая акустическая конкуренция толпы (коктейльный шум, нелинейное маскирование, голосовой потолок и усталость голоса).
  2. Отсутствовала адаптивная громкость на основе субъективного восприятия говорящего и его несовершенной оценки слуха собеседника.
  3. Не существовало строгого протокола имён и знакомства: при обращениях использовалось системное поле `Subject.name` даже для незнакомцев.
  4. Отдельные коммуникационные карточки (`comm_share_knowledge`, `comm_report_danger`, `comm_praise`, `comm_accuse`) и амбиентная речь в `world.ts` обходили физическую AOE-доставку, напрямую мутируя память, сигналы или отношения адресата.
  5. Ответ на сообщение проверялся без гарантии, что исходный говорящий физически услышал и уловил ответную реплику в своём AOE.
  6. Отсутствовали иерархические эмоции (кратковременные реакции → длительные состояния → склонности, эмоциональная регуляция PFC с маскировкой и импульсивными срывами, реактивация и переосмысление эмоциональных воспоминаний).

---

## 2. Архитектура после изменений

HESOL и UCOL **встроены непосредственно в существующий RZX-мозг и физическую симуляцию** без создания параллельного «эмоционального мозга» или отдельного «диалогового ИИ»:

```text
Внешнее событие / Восприятие / Речь (AOE)
        │
        ▼
[Spatial Perception + UCOL Acoustics + Crowd Masking + Attention Gating]
        │  (физическая слышимость, шум толпы, распознавание лица/голоса/имени)
        ▼
[HESOL внутри Subject.rzx.hesol]
  ├─ Уровень 1: Мгновенные реакции (HesolReaction) + PFC-регуляция (express/suppress/reframe/delay/mask/impulsive_slip)
  ├─ Уровень 2: Устойчивые состояния (HesolEnduringState: обида, влюблённость, ревность, эйфория, депрессия, тревога...)
  ├─ Уровень 3: Медленный дрейф склонностей (HesolTendencies) + психофизиология (HesolPsychophysiology)
  └─ Эмоциональная память (MemoryTrace.emotionTags/relatedActorIds/reappraisalCount) + реактивация и переосмысление
        │
        ▼
[RZX: Left/Right Channels + Limbic + DialecticField + Mirror (только видимые cues!) + PFC + Predictive Cognition]
        │
        ▼
[Unified Intent Arbitration + Карточки (672 NPC_ACTION_CARDS + 137 ALL_SOCIAL_CARDS) + SpeechIntent]
        │
        ▼
[UCOL AOE Cast (emitSemanticMessage) + Невербальное выражение (SharedIntent.gesture / NonverbalExpressionState) + LocalTtsAdapter]
        │
        ▼
[Наблюдение последствий → FeedbackLoop → обновление отношений, памяти, слуховых гипотез и склонностей]
```

Все ключевые инварианты сохранены:
- `NPC_ACTION_CARDS.length === 672` (точно).
- `ALL_SOCIAL_CARDS.length === 137` (точно).
- `nonMilitaryLod === 0` (проверено до 1050 NPC).
- Детерминизм (`Math.random()` не используется; все стохастические сдвиги вычисляются через хеш и `detUnit`).
- Данные `Observatory` не модифицируются и не подгоняются.

---

## 3. Использованные существующие компоненты

Ни одна рабочая подсистема не была снесена или заменена заглушкой; все новые механизмы подключены к существующим модулям:

- `src/sim/types.ts` — расширены `MemoryTrace`, `AsymmetricRelation`, `RzxState`, `AblationConfig`.
- `src/sim/rzx.ts` — `stepRzxCognition` интегрирован с `Subject.rzx.hesol` (каналы, лимбика, `DialecticField`, `Mirror`, `PFC`, `SharedIntent.gesture`, `decisionTrace`).
- `src/sim/brainCore.ts` — `encodeMemory`, `retrieveMemoriesForChannels`, `commitExecutionFeedback` интегрированы с эмоциональной значимостью, конгруэнтным настроению извлечением и каузальными реакциями HESOL.
- `src/sim/relationalCommunication.ts` — расширен до полного AOE-конвейера UCOL, убраны прямые 1-to-1 обходы, добавлена синхронизация `PendingResponseTracker` исключительно внутри физического цикла прослушивания.
- `src/sim/governance.ts` — `buildContextualCardCandidates`, `evaluateUnifiedNpcCardScore`, исполнение карточек дополнены эмоциональными драйверами и последствиями HESOL.
- `src/sim/socialEpistemicsJustice.ts` — `selectBestSocialCard` и `executeSocialCard` подключены к `evaluateHesolSocialCardBonus`, проверке знакомства/имени и AOE-актам речи.
- `src/sim/world.ts` — `createInitialWorld`, `buildStimulusForSubject`, когнитивный цикл, `serializeWorld`/`deserializeWorld` дополнены шагом динамики HESOL, реактивацией эмоциональной памяти, видимыми невербальными cues и 9 новыми флагами абляций.
- `src/audio/localTts.ts` — существующий адаптер локального TTS расширен просодией, пространственным затуханием, тембром и прерываниями.

---

## 4. Новые компоненты

Созданы два специализированных модуля, строго подчинённых ядру RZX и `relationalCommunication`:

1. **`src/sim/hesolEmotions.ts`** — иерархический эмоциональный слой внутри `Subject.rzx.hesol`:
   - `ensureHesolState`, `ensureMultiDimRelation`
   - `triggerEmotionalReaction`, `reinforceEnduringState`, `attenuateEnduringState`
   - `evaluatePfcEmotionalRegulation`, `stepHesolEmotionalDynamics`
   - `reactivateEmotionalMemories`, `syncHesolToLimbicAndNonverbal`
   - `computeCardEmotionalProfile`, `evaluateHesolCardEmotionalDrive`, `evaluateHesolSocialCardBonus`, `applyCardEmotionalConsequences`
2. **`src/sim/ucolAcoustics.ts`** — физико-акустический и идентификационный слой UCOL:
   - `createInitialVoiceHabits`, `getOrCreatePersonRecord`
   - `buildAcousticSpatialIndex`, `computeCrowdAcousticField`, `computeEffectiveVocalCeiling`
   - `planAdaptiveSpeechVolume`
   - `recognizePerson`, `recordNameAcquisition`, `getKnownDisplayNameFor`, `evaluateNameCallMatch`
   - `evaluateAttentionGating`
3. **`src/sim/hesolUcol.test.ts`** — полная автоматизированная верификация частей XIV–XV (§45–§52).

---

## 5. Механизм кратковременных и длительных эмоций

HESOL разделяет эмоции на **три соподчинённых временных масштаба** (внутри `Subject.rzx.hesol`):

- **Уровень 1 — Кратковременные реакции (`reactions: HesolReaction[]`)**:
  - Поддержаны реакции (`joy`, `delight`, `amusement`, `warmth`, `tenderness`, `relief`, `gratitude`, `pride`, `curiosity`, `surprise`, `shock`, `sadness`, `grief`, `fear`, `panic`, `anxiety`, `unease`, `anger`, `rage`, `irritation`, `offense`, `frustration`, `jealousy`, `envy`, `shame`, `embarrassment`, `guilt`, `contempt`, `disgust`, `boredom` и др.).
  - Каждая реакция имеет `valence`, `arousal`, `intensity`, `decayRate`, `origin`, `targetId`, возможную смешанную эмоцию (`blendedWith`) и проходит индивидуальную оценку (`appraisal`) через личные склонности NPC (`resilience`, `rejectionSensitivity`, `irritability`, `optimism`, `empathy`). Одно и то же событие даёт разную силу и окраску реакции у разных NPC.
  - Интенсивность плавно затухает в `stepHesolEmotionalDynamics`.
- **Уровень 2 — Длительные и устойчивые состояния (`states: HesolEnduringState[]`)**:
  - `resentment` (обида), `infatuation` (влюблённость), `jealousy` (ревность), `depression` (подавленность), `euphoria` (эйфория), `prolonged_anxiety` (длительная тревога), `loneliness` (одиночество), `belonging` (принадлежность), `grief_state` (скорбь), `exhaustion` (истощение) и др.
  - Имеют существенно меньшую скорость распада, накапливают счётчик подкреплений (`reinforcements`) и ослабляются только реальными контр-событиями (например, `attenuateEnduringState` при искреннем извинении или утешении).
- **Уровень 3 — Медленный дрейф склонностей (`tendencies: HesolTendencies`) и психофизиология (`psychophys: HesolPsychophysiology`)**:
  - Длительно активные состояния медленно сдвигают `optimism`, `irritability`, `trustPropensity`, `rejectionSensitivity`, `resilience`, `impulsivity`, `conflictAvoidance`.
  - Психофизиология непрерывно агрегирует `tension`, `control`, `uncertainty`, `approach`, `avoidance`, `socialSafety`, `attentionalFocus`, `socialExposure`.
- **Регуляция PFC (`evaluatePfcEmotionalRegulation`)**:
  - Префронтальная кора оценивает `inhibition`, `focus`, `selfControlReserve`, `fatigue`, `impulsivity` и `socialExposure`, выбирая одну из стратегий: `express`, `suppress`, `reframe`, `delay`, `mask` (расхождение `feltEmotion` и `displayedEmotion`!) или `impulsive_slip` (при истощении контроля с ростом `regretLoad`).
- **Смешанные эмоции**: одновременное присутствие противоположных по валентности реакций повышает `contradictionLevel`, усиливая внутреннее напряжение в `DialecticField`.

---

## 6. Формирование устойчивых состояний

Устойчивые состояния не назначаются жёсткими скриптами и не сбрасываются после одного тика:
1. Повторяющиеся или интенсивные реакции (например, `offense` при публичном оскорблении, `warmth` при длительной взаимопомощи, потеря, конфликт) вызывают `reinforceEnduringState`.
2. События с достаточной значимостью кодируются в `MemoryTrace` с полями `emotionTags`, `emotionIntensity`, `relatedActorIds`, `emotionOrigin`.
3. При повторной встрече с участником или контекстом `reactivateEmotionalMemories` реактивирует след, заново подпитывая соответствующее переживание.
4. При поступлении сильных позитивных или опровергающих свидетельств (`reappraisalPositiveEvidence`) запускается переосмысление (`reappraisalCount++`, `totalReappraisals++`), постепенно снижающее эмоциональный заряд воспоминания и устойчивой обиды/тревоги.

---

## 7. Влияние эмоций на карточки

Эмоциональная мотивация работает по принципу **многие-ко-многим** без жёстких таблиц «1 эмоция = 1 карточка»:
- `computeCardEmotionalProfile(card)` формирует контекстный эмоциональный профиль карточки по её категории, риску, социальному и культурному тегу.
- `evaluateHesolCardEmotionalDrive(state, actor, card)` в `src/sim/governance.ts` добавляет взвешенный эмоциональный вклад в `evaluateUnifiedNpcCardScore` на основе текущих реакций, устойчивых состояний, психофизиологии (`approach`/`avoidance`/`tension`), `regretLoad` и `boredom`.
- В `buildContextualCardCandidates` (`src/sim/governance.ts`) добавлен контекстный вывод эмоционально-релевантных кандидатов (`leisure`, `social`, `absurd`, `competition`, `sabotage`) в пул рассмотрения, чтобы при эйфории, скуке, одиночестве или обиде они реально попадали в арбитраж наряду с хозяйственными карточками.
- `evaluateHesolSocialCardBonus(state, actor, target, socialCard)` в `src/sim/socialEpistemicsJustice.ts` оценивает все 137 социальных карточек с учётом влюблённости, эйфории, обиды, сожаления (`regretLoad`), ревности и многомерных отношений (`AsymmetricRelation`).
- После выполнения карточки `applyCardEmotionalConsequences` порождает реальные эмоциональные последствия и обновляет память/отношения.

---

## 8. Реально восстановленные категории карточной активности

По результатам верификационного прогона (§46, 160 тиков, `seed=4242`, без подгонки частот и без изменения каталогов `672 / 137`):

| Метрика (160 тиков, seed=4242) | HESOL ON | HESOL OFF |
|---|---:|---:|
| Всего выполнено карточек `npcActionLog` | 40 | 40 |
| `social` | **30** | 25 |
| `leisure` | **2** | 1 |
| `conflict` (`competition` + `sabotage`) | 2 | 3 |
| `absurd` (в этом окне 160 тиков) | 0 | 0 |
| Сумма эмоционально-насыщенных категорий | **34** | 29 |
| Уникальных карточек | 29 | 32 |

Прицельные проверки драйверов (§46) подтвердили положительный каузальный вклад `evaluateHesolCardEmotionalDrive` для `leisure`, `absurd` и `social`, усиление `fr_apologize` при высоком `regretLoad`, усиление `fr_hold_hands` при влюблённости и `fr_circle_dance` при эйфории. При этом `absurd` в 160-тиковом спокойном окне не доминирует искусственно — частоты возникают естественно из контекста, без подгонки под заданные проценты.

---

## 9. Семантическая архитектура UCOL

Каждое речевое событие проходит через структурированное представление `SemanticMessage` (`src/sim/relationalCommunication.ts`):
- **Смысловое ядро**: `category` (включая `social_acquaintance`, `emotion_expression`, `card_proposal`, `army_alert`, `diplomacy_gossip`, `trade_intel` и др.), `speechAct` (включая `introduce_self`, `ask_name`, `give_name`, `repeat_name`, `clarify_name`, `correct_misheard_name`, `introduce_third_party`, `give_nickname`, `call_out`, `greet_by_name`, `address_stranger`, `tease`, `joke`, `insult`, `apologize`, `comfort`, `rally` и др.), `components`, `tags`, `originEventId`, `hopCount`, `isLie`, `truthValue`, `emotionTone`, `urgency`, `confidence`.
- **Процедурная реализация языка (`realizeSemanticMessage`)**: формирует контекстные фразы на RU/EN с учётом `speechAct`, эмоционального состояния HESOL (`displayedEmotion`), словарного стиля (`vocabStyle`: `terse`, `hesitant`, `metaphorical` и др.), акустического стиля (`whisper`, `shout`, `battle_cry`) и слухов (`hopCount > 0`), без облачных LLM.
- **Параллельность речи и действия**: `ActorCommState.channel` обновляет `speechIntent` параллельно с физическим `SharedIntent.actionKind` (`concurrent` vs `blocking`), не парализуя движение или работу NPC.

---

## 10. AOE-механизм распространения речи

Вся речь NPC проходит через единый физический AOE-броадкаст `emitSemanticMessage`:
1. Прямые 1-to-1 обходы в `comm_share_knowledge`, `comm_report_danger`, `comm_praise`, `comm_accuse` и амбиентных репликах `world.ts` удалены (старый путь сохранён исключительно под флагом абляции `ucolAoeEnabled === false`).
2. Каждое высказывание регистрирует физическое событие `ActiveAcousticEvent` в `rc.activeAcoustics` (позиция, эффективная громкость, радиус, срок жизни `expiresTick`).
3. Кандидаты-слушатели отбираются строго по физическому радиусу `maxReach = spec.radius * 1.25` вокруг позиции говорящего.
4. Для каждого слушателя индивидуально вызывается `evaluateAcoustics`: расстояние (`smoothSpatialDecay` + линейная граница), преграды (`evaluateLineOcclusion`: рельеф/хабы/стены пропускают звук лучше, чем зрение), погода (`rain`, `snow`, `heavy-fog`), локальные стычки, динамический шум толпы (`computeCrowdAcousticField`), личная острота слуха слушателя (`ownHearingAcuity`), его усталость и состояние здоровья.
5. Далее выполняется `evaluateAttentionGating` и многостадийное понимание `comprehendMessage` (`unheard` → `sound_only` → `speech_detected` → `unknown_source` → `misconstrued` → `partial` → `general_meaning` → `detailed`).

---

## 11. Разделение Intended Addressee и фактического восприятия

Архитектурно разделены четыре независимых сущности:
1. **`intendedTargetIds` (внутреннее намерение говорящего)**: кого говорящий *хочет* достичь. Не гарантирует доставку.
2. **Физическое распространение (AOE)**: любой посторонний NPC в радиусе может подслушать реплику (`overheardCount`, `telemetry.overheardEvents`), а ближайший слушатель слышит отчётливее дальнего.
3. **Фактическое восприятие и внимание (`ReportedInformation`)**: каждый слушатель независимо определяет `canHearSpeaker`, `audibility`, `attended`, `nameMatched`, `comprehension`, `believed`.
4. **Наблюдаемый ответ (`PendingResponseTracker`)**: говорящий **не получает** телепатического уведомления о том, что собеседник ответил. Обновление `observedResponderIds` происходит **строго внутри физического AOE-цикла прослушивания** (`emitSemanticMessage`, когда ответная реплика физически долетает до исходного говорящего, проходит его слух и `attGate.attended`). Если говорящий отошёл или отвлёкся — он пропускает ответ. Если ответили двое — фиксируется `multiple_replied`; если ответил не тот — `wrong_person_replied`; при истечении `deadlineTick` без ответа `stepPendingResponsesAndAdaptation` запускает громкий повтор (`silenceRetries`), физическое сближение (`approaching_retry`), переход на жест (`gesture_fallback`) или эмоциональную обиду/раздражение при необъяснимом молчании вблизи.

---

## 12. Механизм имён и знакомства

Реализован строгий запрет на утечку приватного `Subject.name` до знакомства:
- Каждый актёр хранит субъективную таблицу `ActorCommState.knownPersons: Record<string, PersonRecognitionRecord>` (`knownByFace`, `faceFamiliarity`, `voiceFamiliarity`, `knownName`, `nickname`, `misrememberedName`, `nameConfidence`, `nameSource`).
- `getKnownDisplayNameFor` возвращает `'незнакомец'` или `'знакомый по лицу'` до тех пор, пока имя не получено через речевой акт знакомства (`introduce_self`, `give_name`, `introduce_third_party`, подслушивание оклика или `give_nickname`).
- При низкой разборчивости (`comprehensionRatio < 0.48`) `recordNameAcquisition` может сохранить искажённое имя (`misrememberedName`, `telemetry.nameMishearings`), которое затем исправляется через `correct_misheard_name` / `clarify_name`.
- Знакомство через посредника (`introduce_third_party`) передаёт имя с низким `faceFamiliarity` (знание имени без уверенного узнавания лица).
- Пространственный оклик `callOutByName` проверяет совпадение (`evaluateNameCallMatch`) у **всех** слушателей в AOE: несколько NPC с одинаковым именем (`Алекс`, `Мирослав`) реагируют одновременно (`telemetry.nameCallMultiResponses`).
- В `socialEpistemicsJustice.ts` выбор социальной карточки проверяет знание имени (незнакомец не выбирает `fr_greet_by_name`, предпочитая `fr_exchange_names`).

---

## 13. Адаптивная громкость

`planAdaptiveSpeechVolume` (`src/sim/ucolAcoustics.ts`) планирует стиль (`whisper` → `quiet` → `normal` → `loud` → `shout` / `small_group` / `public_address`) и `loudnessMultiplier` без «чтения мыслей»:
- Учитывает воспринимаемую дистанцию (с малой сенсорной погрешностью), преграды, воспринимаемый шум, срочность, приватность (`isPrivateOrSecret`), количество повторных попыток (`retryCount`), эмоциональное возбуждение HESOL (гнев/паника усиливают голос, смущение/грусть приглушают) и физический потолок голоса `computeEffectiveVocalCeiling` (зависит от здоровья, энергии, общей усталости и `vocalFatigue`).
- Привычный сдвиг громкости `baselineVolumeBias` порождается собственной физиологией слуха (`ownHearingAcuity`): тугоухий NPC естественно говорит громче, острослышащий — тише.
- При невозможности прокричаться сквозь шум или усталость голоса план выставляет флаги `shouldApproachFirst` / `preferGestureFallback`.

---

## 14. Оценка слуховых возможностей других NPC

Говорящий **никогда** не обращается к `targetActor.voiceHabits.ownHearingAcuity`:
- В `PersonRecognitionRecord` хранится субъективная гипотеза `assumedHearingAcuity` и `hearingEstimateConfidence`.
- Изначально используется якорение на собственный слух (`0.45 + ownHearingAcuity * 0.55`).
- При неудачном обращении (тишина после `deadlineTick` в `stepPendingResponsesAndAdaptation`) говорящий снижает `assumedHearingAcuity` для этого собеседника, наращивает `failedAudibilityCount` и при повторении неудач постепенно корректирует собственную привычку `baselineVolumeBias` (`adaptationCount++`).
- При успешно услышанном ответе `hearingEstimateConfidence` возрастает, а `failedAudibilityCount` снижается.

---

## 15. Акустическая конкуренция и толпа

Вместо глобальной «эмоции толпы» реализована физическая конкуренция независимых голосов:
- `buildAcousticSpatialIndex` раскладывает активные речевые события по пространственным ячейкам (`20м × 20м`), обеспечивая локальный запрос `O(local)` без парного перебора `O(N²)`.
- `computeCrowdAcousticField` вычисляет нелинейное коктейльное маскирование:
  `crowdNoise = clamp01(1 - Π(1 - contrib_i * 0.66) + overlapBoost)` (при 3+ перекрывающихся голосах SNR резко деградирует и наступает акустическая перегрузка `overloaded = true`).
- Собственная только что произнесённая фраза слушателя исключается из самомаскирования в точке `d = 0`, чтобы говорящий не «глох» от собственного эха при приёме ответа.
- При перегрузке (`overloaded`) разборчивость падает (`* 0.62`), `telemetry.aoeOverloadEvents` растёт, а говорящие переключаются на сближение и жесты (`gestureFallbacks`, `SharedIntent.gesture = 'beckon'`). После истечения `expiresTick` акустическое поле восстанавливается естественным образом.

---

## 16. Обратное влияние речи на RZX

Реализован полный каузальный цикл без прямого назначения ответных карточек:
1. Услышанная и прошедшая `AttentionGating` фраза проходит оценку доверия (`believeScore`), обновляет `MemoryTrace` (с субъективной меткой говорящего, без утечки имени незнакомца) и `ActorCommState.beliefs`.
2. Предупреждения, похвала и обвинения посылают типизированные `CognitiveSignal` в `brainCore` и могут инициировать пересмотр плана строго через `requestNpcDirective` (`IntentArbitrator`).
3. Речевые акты (`praise`, `compliment`, `thank`, `apologize`, `joke`, `tease`, `insult`, `mock`, `accuse`, `threaten`, `warn`, `comfort`, `reassure`, `introduce_self`, `greet_by_name`, `lament`) порождают индивидуальные реакции HESOL с учётом текущих многомерных отношений (как `ActorCommState.relations`, так и `Subject.relations`). Одна и та же фраза (`tease`) у друга вызывает `amusement`, а у обиженного соперника — `irritation`.
4. Речевой сигнал модулирует активный `ResonantToken`, `LeftChannel.activeConcepts` и обновляет многомерные отношения.

---

## 17. Интеграция с памятью, Mirror, Predictive Cognition, SharedIntent и FeedbackLoop

- **Integrated Memory (`src/sim/brainCore.ts`)**: `MemoryTrace` сохраняет `emotionTags`, `emotionIntensity`, `relatedActorIds`, `emotionOrigin`, `reappraisalCount`. Эмоционально насыщенные следы получают повышенный порог консолидации, а `retrieveMemoriesForChannels` учитывает конгруэнтность текущему эмоциональному состоянию.
- **Mirror System (`src/sim/rzx.ts`, `src/sim/world.ts`)**: `buildStimulusForSubject` передаёт в стимул **только внешне наблюдаемые невербальные сигналы** (`facialExpression`, `posture`, `gestureIntent`, `displayedEmotion`). Если у наблюдаемого NPC активна PFC-маскировка (`regulation.isMasked`), `Mirror` считывает `displayedEmotion`, а не скрытое `feltEmotion`.
- **Predictive Cognition (`src/sim/ucolAcoustics.ts`, `src/sim/relationalCommunication.ts`)**: прогнозирование слышимости до речи (`planAdaptiveSpeechVolume`), ожидание ответа (`PendingResponseTracker`), пересмотр слуховых гипотез и прогноза социальной реакции.
- **SharedIntent (`src/sim/rzx.ts`, `src/sim/relationalCommunication.ts`)**: невербальные жесты (`SharedIntent.gesture`) синхронизируются с `NonverbalExpressionState`, а речевой канал `ActorCommState.channel` работает параллельно с физическим действием.
- **FeedbackLoop (`src/sim/brainCore.ts`)**: `commitExecutionFeedback` вызывает каузальные реакции HESOL на успех, неудачу и блокировку действий, замыкая контур на долгосрочные состояния и склонности.

---

## 18. Подготовка локального TTS

Модуль `src/audio/localTts.ts` подготовлен как независимый презентационный адаптер (`LocalTtsAdapter`) со сменным провайдером (`LocalTtsProvider`):
- Реализовано `computeTtsProsody`: расчёт `pitch`, `rate`, `volume` по индивидуальному тембру (`timbre`), акустическому стилю (`whisper`..`battle_cry`), эмоциональной окраске (`emotion` / `hesolEmotion`) и пространственному затуханию от дистанции (`speakerPos` → `listenerPos`).
- Поддержаны приоритет (`urgent`), прерывание текущей реплики (`interruptCurrent`, учёт `interruptionsCount`), кеширование, rate-limiting и заглушка `NoopTtsProvider` для headless/Node-сред.
- В браузере подключается `WebSpeechTtsProvider` (`window.speechSynthesis`), при этом отсутствие TTS никак не влияет на семантическую коммуникацию.
- **Честный статус (§34 / §53)**: аудиосинтез в браузере опирается на встроенный Web Speech API (отдельный оффлайн-нейросинтезатор вроде Piper/ONNX локально не встроен); проверен контракт сменного провайдера, расчёт просодии и механизм прерываний.

---

## 19. Результаты тестов

Все тесты выполнены реально командой `npx tsx` после финальных правок:

### Новая верификационная батарея `src/sim/hesolUcol.test.ts` — **ALL PASSED**
- **§45 (11 эмоциональных тестов HESOL)**: `PASS` — кратковременная радость и затухание, долгосрочная обида и ослабление при извинении, влюблённость, ревность, подавленность, эйфория, противоречивые смешанные эмоции (`contradictionLevel`), реактивация и переосмысление эмоциональной памяти, PFC-регуляция (маскировка vs импульсивный срыв с `regretLoad`), индивидуальные реакции на идентичное событие.
- **§46 (карточная активность 672/137 и HESOL ON vs OFF)**: `PASS` — `ON(tot=40, leis=2, soc=30, abs=0, conf=2, uniq=29)` vs `OFF(tot=40, leis=1, soc=25, abs=0, conf=3, uniq=32)`.
- **§47 (20 пространственных AOE-сценариев UCOL)**: `PASS` — AOE-доставка с подслушиванием, градиент разборчивости по дистанции, одновременный отклик тёзок (`Алекс`), тихий голос не доходит на 28м, повтор и физическое сближение, крик доходит на 28м, тугоухий vs острослышащий говорящий, адаптация `assumedHearingAcuity`, эмоциональная реакция на молчание вблизи, пропущенный шёпот при уходе говорящего (zero telepathy), множественный и ошибочный ответ, деградация от дождя/шума, коктейльная перегрузка толпы, переход на жест и последующее восстановление слышимости.
- **§48 (11 тестов знакомства и имён)**: `PASS` — приватность имени незнакомца, узнавание лица без имени, самопредставление в AOE (включая подслушавшего), запрос+ответ имени, ослышка имени в шуме, исправление имени, тёзки (`Мирослав`), затухание уверенности в имени, знакомство через посредника (имя при низком `faceFamiliarity`), прозвище (`Искра`).
- **§49 (10 коллективных/толповых тестов + TTS)**: `PASS` — малая группа, нелинейный рост шума толпы (`crowdNoise=[1: 0.50, 3: 0.94, 6: 1.00]`), реакция свидетелей на оскорбление, пробивание внимания тревогой, коллективный клич, просодия и прерывания TTS (`ttsInterrupts=1`), потеря сообщения на дальней дистанции, пересказ слухов, противоположные реакции на идентичную подколку (`amusement` у друга vs `irritation` у соперника), потолок усталости голоса.
- **§52 (Persistence Save/Load)**: `PASS` — сохранение и восстановление устойчивых состояний HESOL, эмоциональных воспоминаний, многомерных отношений (`gratitude`, `jealousy`), `knownPersons`, `voiceHabits`, флагов абляции и непрерывное продолжение шагов симуляции после загрузки.

### Регрессионная проверка существующих батарей — **8/8 PASSED**
- `src/sim/relationalCommunication.test.ts` — **PASSED**
- `src/sim/socialEpistemicsJustice.test.ts` — **PASSED** (137 социальных карточек)
- `src/sim/brainReconstruction.test.ts` — **PASSED** (16.1–16.7, 9/9 абляций мозга, 1050 NPC `nonMilLOD=0`)
- `src/sim/rzxIntegration.test.ts` — **PASSED**
- `src/sim/observatory.test.ts` — **PASSED** (672 карточки, побитовый детерминизм, `zero-interference`)
- `src/sim/lodRestriction.test.ts` — **PASSED** (`nonMilLod=0`)
- `src/sim/spatialPerception.test.ts` — **PASSED** (10/10 сценариев)
- `src/sim/cardCalibration.test.ts` — **PASSED** (7/7 тестов)

---

## 20. Абляции (12-вариантная матрица, §50)

Прогон 75 тиков (`seed=9001`, идентичный мир, изменяются только флаги `WorldState.ablation`):

| Вариант абляции | HReact | EndSt | EmoCrd | TotCrd | AOE | Ovh | AttDrp | AdVol | UniqAct |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `1_BASE_NO_HESOL_NO_UCOL` | 0 | 0 | 17 | 20 | 15 | 91 | 36 | 9 | 10 |
| `2_HESOL_ONLY` | 62 | 76 | 19 | 20 | 17 | 88 | 45 | 9 | 9 |
| `3_UCOL_ONLY` | 0 | 0 | 17 | 20 | 24 | 125 | 69 | 9 | 10 |
| `4_FULL_HESOL_UCOL` | **62** | **75** | **19** | **20** | **24** | **129** | **76** | **8** | **9** |
| `5_NO_CARD_EMO_INFLUENCE` | 54 | 59 | 17 | 20 | 22 | 114 | 57 | 9 | 8 |
| `6_NO_EMO_MEMORY` | 62 | 76 | 19 | 20 | 25 | 133 | 80 | 9 | 9 |
| `7_NO_ADAPTIVE_VOLUME` | 62 | 75 | 19 | 20 | 24 | 81 | 52 | **0** | 9 |
| `8_NO_SPATIAL_AOE` | 62 | 76 | 19 | 20 | **17** | **88** | 45 | 9 | 9 |
| `9_NO_ATTENTION_GATING` | 62 | 74 | 19 | 20 | 25 | 133 | **0** | 9 | 9 |
| `10_NO_ACOUSTIC_COMP` | 66 | 78 | 19 | 20 | 24 | **144** | **54** | 8 | 9 |
| `11_NO_SPEECH_RZX_FB` | **45** | **42** | 19 | 20 | 26 | 127 | 74 | 9 | 9 |
| `12_NO_NONVERBAL` | **55** | **62** | 19 | 20 | 23 | 120 | 63 | 9 | 9 |

**Ключевые каузальные наблюдения**:
- Отключение `hesolCardInfluenceEnabled` снижает долю эмоциональных карточек (`19 → 17`), разнообразие действий (`9 → 8`) и каскадно уменьшает порождаемые реакции (`62 → 54`).
- Отключение `ucolAdaptiveVolumeEnabled` обнуляет адаптации громкости (`8 → 0`) и резко снижает радиус/подслушивание (`Ovh 129 → 81`).
- Отключение `ucolAttentionGatingEnabled` обнуляет фильтрацию отвлечённых слушателей (`AttDrp 76 → 0`).
- Отключение `ucolAcousticCompetitionEnabled` снимает коктейльное маскирование: подслушивание раздувается (`129 → 144`), а отсев по вниманию падает (`76 → 54`).
- Отключение `ucolSpeechRzxFeedbackEnabled` заметно снижает эмоциональные реакции (`62 → 45`) и устойчивые состояния (`75 → 42`), доказывая реальное влияние речи на эмоциональную жизнь.
- Отключение `ucolNonverbalEnabled` уменьшает эмоциональный отклик (`HReact 62 → 55`, `EndSt 75 → 62`), подтверждая каузальную роль невербального канала `Mirror`.

---

## 21. Производительность и масштабируемость (§51)

Измерения на реальном `stepWorld` и серии из 10 AOE-высказываний (`emitSemanticMessage`) при сохранении инварианта `nonMilitaryLod === 0`:

| Население (живых NPC) | `stepWorld` (мс / тик) | `emitSemanticMessage` AOE (мс / сообщ.) | `nonMilitaryLod` |
|---:|---:|---:|---:|
| 100 | 10.44 мс | 0.348 мс | 0 |
| 500 | 98.41 мс | 1.123 мс | 0 |
| 1050 | 168.17 мс | 1.284 мс | 0 |

Пространственный индекс `buildAcousticSpatialIndex` (ячейки `20м × 20м`) удерживает стоимость одного AOE-сообщения около **~1.28 мс даже при 1050 NPC**, не допуская квадратичного взрыва `O(N²)`.

---

## 22. Нерешённые проблемы и честные ограничения

В соответствии с §34, §38 и §53 фиксируются реальные ограничения текущей реализации:

1. **Визуальная мимика и 3D-анимации тела**: `NonverbalExpressionState` и `SharedIntent.gesture` полностью рассчитываются когнитивно и воспринимаются `Mirror`-системой других NPC, но процедурные 3D-меши персонажей в сцене пока не имеют отдельных скелетных morph-targets для мимики лица (улыбка, нахмуривание, отведение взгляда, объятие/отталкивание) — визуально отображаются поза/движение/речевой импульс, а не полноценная лицевая анимация.
2. **Локальный нейросинтезатор TTS**: подключён модульный `LocalTtsAdapter` с просодией, тембром, пространственным затуханием, прерываниями и `WebSpeechTtsProvider` (браузерный `speechSynthesis`) + `NoopTtsProvider`. Автономная нейросетевая озвучка (например, локальный Piper/ONNX/WASM) не встроена и требует подключения конкретного движка через `localTts.setProvider(...)`.
3. **Прямой сканер `state.subjects` внутри `emitSemanticMessage`**: индекс `buildAcousticSpatialIndex` уже ускоряет расчёт шума толпы до `O(local)`, но отбор кандидатов-слушателей в `emitSemanticMessage` по-прежнему делает быстрый AABB-проход по `state.subjects`. При 1050 NPC это занимает 1.28 мс/сообщ., однако при 3000–5000 NPC стоит перевести отбор слушателей на общий пространственный грид агентов.
4. **Долгосрочное забывание имён**: поля `lastSeenTick`, `lastHeardTick` и `nameConfidence` сохраняются и тестируются, но автоматический фоновый распад `nameConfidence` спустя многие игровые недели без встреч можно углубить в периодическом тике памяти.
5. **Абсурдные карточки в коротких прогонах**: эмоциональный драйвер `absurd` работает (подтверждено модульным тестом §46), но в спокойных 75–160-тиковых окнах без выраженной скуки/эйфории абсурдные карточки срабатывают редко, что естественно, но стоит перепроверить на длительных прогонах (1000+ тиков).

---

## 23. Подготовка следующего этапа: обучение и передача карточек (§44)

Проведён аудит существующих связей между HESOL, UCOL, `Meme System`, `Memory`, `Mirror`, `Observation` и `NPC_ACTION_CARDS` / `ALL_SOCIAL_CARDS`. Обнаруженные разрывы, которые потребуется закрыть на следующем этапе:

1. **Нет реестра владения/мастерства карточек у отдельного NPC**: сейчас любой NPC потенциально оценивает карточки из общего каталога `NPC_ACTION_CARDS` по контекстным фильтрам (`governance.ts`), а не по личному списку известных/освоенных умений (`knownCards: Record<cardId, { stage: 'unheard' | 'seen' | 'explained' | 'practicing' | 'mastered', familiarity, practiceAttempts, successRate, lastUsedTick }>`).
2. **Наблюдение не создаёт след «увиденного приёма»**: `observeActor` (`relationalCommunication.ts`) выводит грубый `perceivedIntent` по `actionKind`, но не фиксирует наблюдение конкретной исполняемой карточки (`cardId`), эмоциональное восхищение (`delight`/`curiosity` в HESOL) и желание расспросить автора.
3. **Разрыв между `MemeRecord` и `NpcActionCardDefinition`**: мемы уже проходят стадии `unheard → exposed → acquired → mastered` и передаются через AOE (`applyMemeExposure`), но карточка действия и её `memeTag` ещё не связаны двунаправленным мостом обучения (услышанное название карточки ≠ навык; нужна цепочка: *наблюдение → эмоциональный интерес → вопрос в UCOL → инструкция → неудачная/частичная попытка → практика → освоение → забывание при неиспользовании*).
4. **Отсутствие дидактических речевых актов**: UCOL уже поддерживает `ask`, `explain`, `propose`, `demonstrate`-намерения, но для полноценной культурной передачи карточек понадобятся структурированные компоненты `instructedCardId`, `stepClarity`, `demonstrationVisibility`, чтобы шум/недопонимание при обучении вызывали реальные ошибки исполнения на практике.
5. **Совместимость уже обеспечена**: эмоциональный отклик HESOL (`curiosity`, `delight`, `frustration`, `pride`), физическая видимость/слышимость UCOL (`canSee`, `comprehension.ratio`), доверие к источнику (`Social Epistemics`) и `FeedbackLoop` (различение личной ошибки и внешней помехи) уже готовы стать фундаментом для следующего этапа без переписывания ядра.
