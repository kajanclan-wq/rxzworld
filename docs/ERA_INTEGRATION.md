# ERA × RZX — Архитектура интеграции

Интеграционный слой (`src/sim/eraIntegration.ts`) организует существующие подсистемы RZX WORLD в три взаимосвязанных мира без замены когнитивного ядра RZX и без создания дублирующих источников истины.

## Три мира и когнитивное ядро

- **WORLD 1 — Physical Reality:** `world.ts` (`hubs`, `roads`, `carts`, `barges`, `weather`, `riverFloodLevel`), `physicalEconomy.ts` (`fields`, `forests`, `quarries`, `wells`, `transfers`, `gatherJobs`), `worldEcology.ts` (`biomes`, `deposits`, `agriculturalFields`), `settlementEconomy.ts` (`buildings`, `recipes`, `items`), `worldAutonomyRework.ts` (`fieldInfections`, `buildingStates`, `patrols`), `survivalAndCombat.ts` (`waterSources`, `expeditionCamps`), `factionEcology.ts` (`corpses`, `cemeteries`, `battlefields`).
- **WORLD 2 — Biological Reality:** `world.ts` (`subjects`), `multifaction.ts` (`SPECIES_BIOLOGY`), `survivalAndCombat.ts` (метаболизм видов, нулевые потребности нежити).
- **WORLD 3 — Informational Reality:** `actionCards.ts` (672 карточки), `relationalCommunication.ts` (`worldEvents`, `messages`, `rumorChains`, `lies`, `jointPlans`, `memes`, `beliefs`), `worldEntities.ts` (legacy `rumors`), `politicsAndArmies.ts` (дипломатические соглашения, обязательства, цены, рынки, монеты, армии и приказы).
- **RZX Cognitive Core:** `src/sim/rzx.ts` (`Perception → ResonantToken → DialecticField → limbic/PFC → MirrorEstimate → SharedIntent → FeedbackLoop`).

## Единственные источники истины и выявленные дублирования

| Система | Владелец | Статус | Заметка |
|---|---|---|---|
| `physicalEconomy` | `physicalEconomy.ts` | `integrated` | Единственный активный контур ресурсов (`legacyResourceEconomyEnabled = false`). |
| `worldEcology` | `worldEcology.ts` | `partial` | Пересечение описания полей с `physicalEconomy.fields`; переносы уже идут через `physicalEconomy.transfers`. |
| `settlementEconomy` | `settlementEconomy.ts` | `integrated` | Строительные и производственные цепочки. |
| `worldAutonomy` | `worldAutonomyRework.ts` | `integrated` | Заражение полей, старение/ремонт построек, патрули, локальные стычки. |
| `survivalState` | `survivalAndCombat.ts` | `integrated` | Метаболизм, вода, привалы экспедиций, нулевой расход нежити. |
| `relationalComm` | `relationalCommunication.ts` | `integrated` | Каноническая система речи, слухов, лжи, мемов и `SpeechIntent`. |
| `rumors` (legacy) | `worldEntities.ts` | `duplicated` | Сохранён для совместимости с booster-карточками; канонический граф слухов — `relationalComm.rumorChains`. |
| `politicsAndArmies` | `politicsAndArmies.ts` | `integrated` | Поселения, вассалитет, монетная масса, сделки, дороги, фрактальные армии и обратимый `ArmyLOD`. |

## Новые контракты (`src/sim/eraIntegration.ts`)

1. **`ERA_SYSTEM_REGISTRY` / `ERA_CAUSAL_MAP`** — машинно-читаемый реестр систем, владельцев истины, частот и причинных контрактов.
2. **Derived Possibility Fields (строго read-only):**
   - `computePhysicalPossibilityField`
   - `computeBiologicalPossibilityField`
   - `computeInformationalPossibilityField`
   - `evaluatePossibilityIntersection` (разделяет `objectivePossible` и `subjectivelyKnown`, возвращает `missingDependencies`, не принуждает RZX).
3. **6-мерная связанность хабов:** `evaluateCollectiveLinkages` (`physical`, `informational`, `economic`, `political`, `military`, `cultural`).
4. **Непрерывность информационных артефактов:** `registerInformationalArtifact` / `auditArtifactContinuity` (технологии/слухи/институты переживают смерть исходного носителя).
5. **Причинный граф (`EraCausalTransition`):** `recordCausalTransition` и `traceCausalChain` (предки → событие → следствия).

## Частота обновлений, LOD и абляции

- `stepEraIntegration` выполняется каждые **16 тиков**, наблюдая реальные изменения состояний без создания ресурсов и без вмешательства в решения RZX.
- При переходе NPC между `full`/`background`/`abstract` LOD и армиями между уровнями `ArmyLOD` индивидуальные ID, память, отношения и материальные последствия не уничтожаются.
- Для будущих абляций предусмотрен флаг `ablation.eraIntegrationEnabled` (по умолчанию `true`, мигрируется автоматически в `deserializeWorld`).

## Ограничения

- `worldEcology.agriculturalFields` и `worldEntities.rumors` остаются частично пересекающимися с каноническими источниками (`physicalEconomy.fields` и `relationalComm.rumorChains`) — полное слияние отложено во избежание поломки старых тестов и booster-карточек.
- Длительные многодневные эксперименты и автоматическая калибровка параметров не запускаются на данном этапе.
