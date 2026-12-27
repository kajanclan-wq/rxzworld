# RZX_AI_FORENSIC_DOSSIER
Schema Version: 1.0.0 | Generated: 2026-12-27T19:14:51.202Z
Audience: Next-stage AI analyst | Mode: STRICTLY READ-ONLY (zero simulation parameters modified)
Evidence Tags: CONFIRMED_IN_CODE | CONFIRMED_IN_RUNTIME | CONFIRMED_BY_TEST | OBSERVED_IN_RUN | INFERRED | UNVERIFIED | UNKNOWN | CONTRADICTED_BY_EVIDENCE

## 1. Executive Smoking Guns (Explaining Prior Run Observations)
- **[CONFIRMED_IN_CODE] Why ~240 evals / 60 selections out of 672 cards:** `seedActionRepertoire` (`src/sim/actionCards.ts:576`) caps each NPC at **18 cards** (`5` universal everyday + up to `10` role-matched + max `2` species-capable; `isControlCard` excluded). `stepNpcActionCards` (`src/sim/governance.ts:1823-1835`) runs under `minGlobalGate = clamp(1..6, cardEvalFrequency)`, `budget = cardDecisionBudget` (`high_fidelity=24, balanced=10, high_population=8, extreme_optimization=4`), `scanLimit = max(budget*4, 16)`.
- **[CONFIRMED_IN_CODE] Why `armies = 0` / `armyMembers = 0`:** `formFractionalArmy` (`src/sim/politicsAndArmies.ts:1555`) has **ZERO autonomous callers** anywhere in `src/` (tests only). `stepPoliticsAndArmies` (`politicsAndArmies.ts:1986-2002`) only triggers markets, proposals, trade deals, road projects, and orders on already-existing armies.
- **[CONFIRMED_IN_CODE] Why `jointPlans = 0`:** `joinOrCreateJointPlan` (`src/sim/relationalCommunication.ts:1571`) is ONLY called inside `if (canProcessContent && msg.cardRefId)` (`line 1429`). **None** of the 5 autonomous `emitSemanticMessage` calls in `stepRelationalCommunication` (`lines 1873-1937`) pass `cardRefId`.
- **[CONFIRMED_IN_CODE] Why `rumors = 0` in `relationalCommunication`:** Two disconnected rumor pipelines exist (`world.ts:5473-5508` writes `s.memories` via `mutateRumorText`; `relationalCommunication.ts:1245` writes `rc.rumorChains`). In `stepRelationalCommunication`, max **2 speakers per tick world-wide** (0.2%/tick at 1008 NPCs!), 24-tick cooldown, range 26m, first autonomous messages have `sourceKind="direct_observation"` & `hopCount=0` so line 1245 never spawns a `RumorChain`, and `retellBelief` requires non-empty `actor.beliefs` + `talkRoll < 0.4`.
- **[CONFIRMED_IN_CODE] Why `forage` / hunger / raids dominate:** `stepRzxCognition` (`src/sim/rzx.ts:813`) adds flat **`+0.34`** to `forage` whenever `localGrain < 65` (+ `scarcity*0.92 + hunger*0.72 + thirst*0.28`). `stepCombatAndRaids` (`src/sim/world.ts:2816`) computes `s.aggression = clamp01(max(speciesFloor, rzxDrive*0.58 + hungerDrive*0.72 + scarcityDrive))` and triggers autonomous raids at `world.ts:2830` whenever `aggression >= 0.40 && energy < 0.78` — bypassing `SharedIntent` and cards completely!
- **[CONFIRMED_IN_CODE] Why `activeBuildings = 0`:** `state.ablation.autoBuildingEnabled` defaults to `false` (`world.ts:6200`), and `executeWorldAutonomyCard` `bld_*` (`worldAutonomyRework.ts:1812`) only repairs/demolishes already existing non-collapsed buildings.
- **[CONFIRMED_IN_CODE] Why `Mirror` leaves no behavioral trace:** `stepRzxCognition` (`rzx.ts:789-799`) DOES populate `rzx.mirror[nearestOtherId]` when `dist < 22` (and `observatory.ts:816` counts it), but **no action or card scorer reads `rzx.mirror`**. It is write-only for UI/inspection.
- **[CONTRADICTED_BY_EVIDENCE] Spec vs Code (`DialecticField`):** `DialecticField`, `introduce_token`, `add_modifier`, `compute_resonance_field`, `resonance_level`, `amplify`, `collapse`, `echo`, and `polarity` do NOT exist in `src/`. All **10** `RZX_OPERATORS` DO exist mathematically in `applyRzxOperator` (`rzx.ts:208-300`). `MetaSyntaxNode[]` is display-only.
- **[CONFIRMED_IN_CODE] Scheduler discard:** `src/sim/world.ts:5539` executes `void deferredFullCandidates;` — deferred entries are populated then dropped; retries rely strictly on `overdueTicks`/`nextFullUpdateTick`.
- **[CONFIRMED_IN_CODE] Unused card metadata:** `evaluateUnifiedNpcCardScore` (`governance.ts:1699-1808`) computes `finalWeight = clamp01(necessity*0.46 + significance*0.36 + variety*0.18)`. `rzxProfile.operatorAffinity` and metadata (`risk`, `disruption`, `absurdity`, `rarity`, `ambiguity`, etc.) are NOT read by this formula.

## 2. Project Map & Modules (Summary)
- Total lines across `src/`: ~62,588 (`world.ts` 6300L, `types.ts` 3371L, `governance.ts` 2771L, `engine.ts` 2073L, `relationalCommunication.ts` 2057L, `politicsAndArmies.ts` 2002L, `worldAutonomyRework.ts` 1854L, `factionEcology.ts` 1746L, `physicalEconomy.ts` 1744L, `survivalAndCombat.ts` 1625L, `observatory.ts` 1519L, `frequencyLab.ts` 1495L, `settlementEconomy.ts` 1434L, `speciesHostility.ts` 1432L, `rzx.ts` 1173L, `eraIntegration.ts` 1141L).
- Card catalog total: **672** cards across 9 source modules ({"craft":115,"leisure":28,"absurd":20,"sabotage":27,"social":228,"competition":48,"risk":103,"memes":34,"initiatives":69}).
- Species-gated cards: {"any":441,"human":32,"orc":66,"undead":71,"elf":62} | controlCards=6 | hostilityCards=62.
- Full module registry, callers, dependencies, persistence: see `architecture.json` and `dependency_graph.json`.

## 3. Real Runtime Pipeline (`stepWorld` at `src/sim/world.ts:4413`)
- Discrete cognitive tick: `targetTick = Math.floor(elapsedSeconds * 1.8)`; synchronous single-threaded execution (no Web Workers).
- 20 ordered stages recorded in `runtime_pipeline.json` (Governance/Cards -> Biology -> Hubs/Beacons/Relay -> Transport/Envoys/Repairs -> Per-NPC Physics/Metabolism/Arrival -> LOD Invariant -> Mortality -> Multi-Frequency RZX Scheduler -> Expeditions -> Auto Initiatives tick%20 -> Birthrate+Combat/Raids tick%6 -> Clusters/Diplomacy -> Culture/Org -> SpeciesHostility tick%12 -> Physical/Settlement Economy -> WorldAutonomy -> Politics&Armies tick%6 -> RelationalComm -> ERA -> Ecology/Corpses tick%24).
- Non-military LOD is architecturally forbidden and forcibly restored to `full` at `world.ts:5236-5255`. Only `ArmyEntity`/`CommandNode` use discipline-driven `ArmyLODLevel` (`politicsAndArmies.ts:1460`).

## 4. RZX Internal State, Tokens & All 10 Operators
- Tokens: **8** (αορατη-πυκνωση-επικοινωνιας, προλεκτικη-κοινοτητα-υφης, ελασματικη-συνυφανση-καθρεπτισμου, ενσυναισθητικη-ασαφεια-ενεργοποιησης, εντροπικη-πληροφορικοτητα-καθρεπτισμου, ανασταλτικη-συνενοηση, πολυεστιακη-ημιφωτιση, μεταδιαλεκτικος-συναισθητικος-συντονισμος).
- Modes: **7** (perceptive-dialectics, quantum-resonance, nonverbal-reflection, translogical, polyphonic-state, meta-token-overlap, entangled-silence).
- Operators: **10** (FRACTALIZE, NOISE, RHYTHM, RESONATE, GLITCH, DEPTH, VOID, FLOW, SEED, MUTATE).
- Exact mathematical formulas, triggers, and downstream consumers (including `NOISE` and `GLITCH` feeding `+0.12` into `rzxDrive` at `world.ts:2812`): see `rzx_schema.json`.
- Fields with NO action/card-scoring consumer: `metaSyntax` (UI graph only), `rightChannel` (UI only), `prefrontal.horizon` (no action-score read), `mirror` (write-only for UI/Observatory).

## 5. Motivation, Emotions, Cards & Execution
- `stepRzxCognition` (`rzx.ts:649-871`) produces 20 `SharedIntent.actionKind` values (`action_system.json`). No `attack`/`raid` actionKind exists in `SharedIntent` — raids run directly in `stepCombatAndRaids` (`world.ts:2825`).
- `evaluateUnifiedNpcCardScore` (`governance.ts:1699-1808`):
  - `necessity = clamp01(0.38 + food/rest +0.44 | energyCost>0.1 -0.18 | matLow +0.28 | battlefield +0.46 | threat mil +0.42 | calm mil -0.22 | calm everyday +0.26 | mixed_tension hostility<=0.28 | dynMult | limbic.threat>0.6 +0.16)`
  - `significance = clamp01(mean(act*tokenAffinity)*0.48 + modeAffinity*0.28 + roleFit*0.18 + (memeHit?0.08:0))`
  - `variety = clamp01((isRepeat?0.14:0.66) + clamp01(1-cooldown/120)*0.12 + (jitter-0.5)*0.42)`
  - `finalWeight = clamp01(necessity*0.46 + significance*0.36 + variety*0.18)`

## 6. Memory, Social Relations, Rumors, Memes & Culture
- See `memory_social_communication.json`. Memes DO hook into real RZX state on transition to `acquired` (`relationalCommunication.ts:1641-1665`), adding `def.tokenBias` into `listener.rzx.tokens[tid].bias`.
- Social relation layers are genuinely multi-dimensional (`AsymmetricRelation` 7 fields; `BASE_SPECIES_MATRIX` 11 fields) — NOT a single scalar friendship value.

## 7. Economy, Politics, Armies & Historical Hostility Investigation
- Physical economy is active by default (`legacyResourceEconomyEnabled = false` at `world.ts:6195`). Two non-legacy water lines remain in `world.ts:4541-4546` (rain physics + well labor).
- **Human Conflict Historical Investigation (`historical_changes.json`):** `.git` repository is **NOT present** in this environment (`UNKNOWN` exact commit diff). Current human baseline hostility (`speciesHostility.ts:73-117`): `elf=0.28` (ambivalent: `respect=0.74, resentment=0.62`), `orc=0.68`, `undead=0.90`. Global aggression floor: `human=0.20, elf=0.16, orc=0.48, undead=0.84 (0.25 controlled)`. Key multiplier affecting ALL living species: `hungerDrive * 0.72` + `scarcityDrive` (`world.ts:2816`) + raid trigger `aggression >= 0.40 && energy < 0.78` (`world.ts:2830`).

## 8. Live World Snapshot Attached to This Dossier
{
  "available": true,
  "seed": 20261227,
  "tick": 2,
  "day": 1,
  "season": "spring",
  "populationTotal": 56,
  "populationAlive": 56,
  "hubs": 8,
  "factions": 2,
  "mirrorEntriesTotal": 13,
  "memoryEntriesTotal": 63,
  "rumorMemoriesInSubjectStore": 0,
  "rcRumorChains": 0,
  "rcJointPlans": 0,
  "rcMessages": 5,
  "rcLies": 0,
  "rcTelemetry": {
    "infoAvailable": 0,
    "communicationAttempts": 5,
    "messagesSpoken": 5,
    "messagesHeard": 14,
    "messagesSoundOnly": 7,
    "messagesPartial": 0,
    "messagesGeneral": 7,
    "messagesDetailed": 0,
    "messagesMisconstrued": 0,
    "messagesUnheard": 14,
    "messagesBelieved": 7,
    "messagesDoubted": 7,
    "memoryUpdates": 7,
    "rzxChanges": 7,
    "cardSelectionChanges": 0,
    "actionChanges": 0,
    "rumorsCreated": 0,
    "rumorHops": 0,
    "rumorDistortions": 0,
    "liesTold": 0,
    "liesExposed": 0,
    "jointPlansFormed": 0,
    "plansRevised": 0,
    "invitationsSent": 0,
    "invitationsAccepted": 0,
    "warningsImpactedBehavior": 0,
    "relationUpdates": 14,
    "crossFactionTransfers": 0,
    "memeTransmissions": 0,
    "memAdoptedCount": 0,
    "tradeIntelShared": 0,
    "diplomacyGossipShared": 0,
    "armyAlertsShared": 0,
    "totalPropagationDelayTicks": 0,
    "propagationSamples": 14,
    "cpuMsTotal": 12.09578099999976,
    "lastTickCpuMs": 0.008027000000083717,
    "ttsCalls": 0,
    "ttsCacheHits": 0
  },
  "paArmies": 0,
  "paArmyMembers": 0,
  "paDeals": 0,
  "paProposals": 0,
  "paFortifications": 0,
  "waActiveBuildings": 10,
  "waPatrols": 0,
  "cardAuditLogCount": 0,
  "causalLogCount": 1,
  "nonMilitaryLodCount": 0,
  "autoBuildingEnabled": false,
  "observatoryEntropy": 1.403,
  "observatoryHhi": 0.518
}

## 9. Unresolved Unknowns & Next-AI Investigation Questions
- See `unknowns.json` and full structured dataset across all 16 JSON files:
  - architecture.json
  - runtime_pipeline.json
  - rzx_schema.json
  - parameter_registry.json
  - card_system.json
  - action_system.json
  - mechanic_registry.json
  - dependency_graph.json
  - memory_social_communication.json
  - economy_logistics.json
  - political_military_systems.json
  - prompt_registry.json
  - historical_changes.json
  - telemetry_quality.json
  - run_comparison.json
  - unknowns.json
- **Priority experiments for the next AI (NOT executed here):**
  1. A/B test expanding `seedActionRepertoire` targetCount (18 vs 48 vs dynamic pool) to measure card entropy jump.
  2. A/B test passing `cardRefId` in autonomous `emitSemanticMessage` calls to verify `jointPlans` activation.
  3. A/B test initiating `RumorChain` on eligible high-salience autonomous events + raising `maxUtterancesPerTick` proportionally to population.
  4. A/B test wiring an autonomous mobilization gate to `formFractionalArmy` under sustained war/threat.
  5. A/B test lowering `hungerDrive` weight (`0.72`) and `forage` flat bonus (`+0.34`) independently while holding `BASE_SPECIES_MATRIX` constant to isolate peace/diversity recovery without flattening species traits.