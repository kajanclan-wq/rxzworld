# RZX_DATA_MODEL_CATALOG.md
# Каталог ключевых структур данных, контрактов и профиля памяти

*Приложение №3 к [RZX_SCIENTIFIC_GRAND_AUDIT.md](./RZX_SCIENTIFIC_GRAND_AUDIT.md).*  
*Источник определений: `src/sim/types.ts` (4 682 строки) и профильные модули; размеры в байтах измерены напрямую в `SER_600` (`seed=993013`, 600 шагов, `tick=108`, 67 живых NPC).*

---

## 1. Профиль памяти `WorldState` (`SER_600`: `14 662 808` байт = `14.66 МБ`)

| Ключ в `WorldState` (`src/sim/types.ts:2240`) | Размер (байт) | Доля сейва | Содержание и причина роста |
|---|---:|---:|---|
| `subjects` (`67` объектов `Subject`) | `4 682 726` | `31.9%` | ~`98.5 КБ` на 1 NPC (у `subjects[0]`: `rzx` = 55.4 КБ, `memories` = 18.4 КБ, `relations` = 16.7 КБ) |
| `__predictiveCognition` | `3 459 159` | `23.6%` | Субъективные модели мира `models`, `records`, `lastTraceByNpc` (+ `costMsSum` телеметрия) |
| `relationalComm` | `2 643 879` | `18.0%` | История `messages` (260), `reports` (360), графы передачи (+ `cpuMsTotal` телеметрия) |
| `__rzxPredictiveIntegration` | `2 166 954` | `14.8%` | Связующие кэши предиктивной мотивации (`rzxPredictiveMotivation.ts`) |
| `worldEcology` | `256 005` | `1.7%` | Сетка регионов, месторождений, полей (+ `lastEcologyMs`) |
| `cargoOwnership` | `212 374` | `1.4%` | Реестр собственности грузов и транспорта |
| `settlementEconomy` | `209 404` | `1.4%` | Балансы, рецепты и проекты 8 поселений |
| `__constructionSkills` | `133 533` | `0.9%` | Программируемые навыки и стройпроекты |
| `worldAutonomy` | `120 776` | `0.8%` | Экспедиции, аванпосты, некротический слой |
| `physicalEconomy` | `107 842` | `0.7%` | Физическая экономика и переработка (`__foodProcessing`, + `lastStepMs`) |
| Остальные поля (`hubs`, `factions`, `socialEpistemics`, `politicsAndArmies`, `freqLab`, `eraState`, `ablation` и др.) | `~670 156` | `4.6%` | Инфраструктура мира, правосудие, дипломатия, настройки абляций |

---

## 2. Профиль одного `Subject` (`subjects[0]`: `98 544` байт в `SER_600`)

| Поле `Subject` (`src/sim/types.ts:1178`) | Размер (байт) | Назначение |
|---|---:|---|
| `rzx` (`RzxState`) | `55 360` | 8 токенов, `metaSyntax`, `dialecticField` (~21.5 модификаторов с греческими UTF-8 ID), `mirror`, `limbic`, `left/rightChannel`, `sharedIntent`, `hesol`, `cardOutcomeMemory` |
| `memories` (`MemoryTrace[]`) | `18 362` | Эпизодические и социальные следы памяти (~32.6 записи/NPC в среднем в `EXP_D`) |
| `relations` (`Record<string, Relation>`) | `16 650` | Направленный граф доверия, страха, симпатии, репутации (~25.2 связей/NPC) |
| `knowledge` | `2 518` | Пространственные и предметные знания NPC |
| `culture` | `1 260` | Мемы, нормы, культурная принадлежность |
| `decreeKnowledge` | `1 012` | Известные персонажу указы, обязательства и статус исполнения |
| `actionCardRepertoire` | `806` | Индивидуальные веса/доступность карточек действий |
| `scheduler` / `cardScheduler` | `372` / `277` | Индивидуальные таймеры когнитивных тактов и карточек |
| `physiology` | `338` | `energy`, `hunger`, `thirst`, `fatigue`, `bodyPhysiology` (`bloodVolume`, `bleedRate`, `weaknessTier`, `consciousness`, `posture`, `balance`, `combatShock`, `bandageQuality`) |

---

## 3. Ключевые контракты и форматы данных

1. **`RzxState` (подтверждённые ключи в рантайме):**
   `tokens`, `metaSyntax`, `metaSyntaxLinkWeights`, `limbic`, `limbicDetail`, `leftChannel`, `leftPacket`, `rightChannel`, `rightPacket`, `mirror`, `sharedIntent`, `dialecticField`, `cardOutcomeMemory`, `hesol`, `mode`, `prefrontal`.
2. **`DialecticField` (подтверждённая структура из `DF_SAMPLE`):**
   - `modifiers[]`: `{ id, targetId (греческий ID токена), kind ('bias'|'context'|'amplify'), magnitude, polarityShift, source ('metasyntax:*'|'memory:*'|'rumor:*'|'meme:*'|'hesol:*'|'mirror:*'), expiresTick }`;
   - `coherence ∈ [0,1]`, `conflictEnergy ∈ [0,1]`, `dominantTokenId`, `secondaryTokenId`, `dominantSynthesis`;
   - `tensionPairs[]`: `{ a, b, tension, reason }`;
   - `suppressedIds[]`, `collapsedIds[]`, `echoIds[]`;
   - `lastComputedTick`, `lastOperatorsApplied[]`: `{ op, reason, targetSummary, deltaEnergy }`.
3. **`SharedIntent` (контракт намерения):**
   - `actionKind`, `goal`, `originalMotive`, `originalTargetId`, `lifecycleStatus` (`active`, `revised`, `abandoned`, `completed`), `violenceLevel`, `willingnessToUseWeapon`, `attemptCount`, `competingMotivations`, `revisionHistory`.
   - **Известный дефект контракта (`CONFIRMED`):** `stepRzxCognition` (`rzx.ts:2572–2595`) пересоздаёт `SharedIntent` без переноса полей жизненного цикла и насилия из предыдущего такта.
4. **`HesolEmotionalState` (`Subject.rzx.hesol`, подтверждённые ключи):**
   `reactions`, `states`, `tendencies`, `psychophys`, `regulation`, `nonverbal`, `contradictionLevel`, `lastSocialContactTick`, `lastEmotionalStepTick`, `totalReactionsTriggered`, `totalReappraisals`, `dominantReaction`, `dominantEnduringState`.
5. **`SocialEpistemicsState` (`WorldState.socialEpistemics`, подтверждённые ключи):**
   `version`, `epistemicProfiles`, `reputation`, `claims`, `evidence`, `beliefs`, `judges`, `cases`, `fearByNpc`, `traditionsByNpc`, `recentCardsByNpc`, `causalTraces`, `telemetry`, `lastStepTick`.
6. **`AblationConfig` (`src/sim/types.ts:1609–1675`, `world.ts:884`):**
   Содержит гранулярные флаги экспериментального отключения: `rzxEnabled`, `memoryEnabled`, `infoLocalityEnabled`, `hesolEnabled`, `ucolNonverbalEnabled`, `integratedBehaviorEnabled`, а также покомпонентные флаги RZX (`rzxMirrorEnabled`, `rzxDialecticsEnabled`, `rzxPfcEnabled`, `rzxMemesEnabled`, `rzxMetaSyntaxEnabled`, `rzxLeftChannelEnabled`, `rzxRightChannelEnabled`, `rzxSynthesisEnabled`, `rzxLimbicEnabled`, `rzxTokensEnabled`, `rzxOperatorsEnabled`, `rzxModesEnabled`, `rzxDisabledOperator`), флаги указов, мультифракций, экологии и экономики.
7. **`ObservatorySnapshot` (`src/sim/observatory.ts:647`):**
   34 верхнеуровневых ключа: `id`, `runId`, `capturedAtIso`, `profile`, `seed`, `tick`, `day`, `hourOfDay`, `season`, `weather`, `coverage`, `overview`, `systems`, `mechanics`, `suppressedMechanics`, `dominantMechanics`, `cards`, `neverUsedCards`, `dominantCards`, `actions`, `loops`, `survival`, `population`, `economy`, `social`, `combat`, `diversity`, `performance`, `timeline`, `anomalies`, `calibration`, `intentSearch`, `integratedBehavior`, `auditLatencyMs`.
