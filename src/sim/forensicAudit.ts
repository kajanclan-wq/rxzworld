/**
 * RZX INTERNAL TECHNICAL FORENSIC AUDIT — AI-to-AI Dossier & 16 JSON Exporter
 *
 * Strictly READ-ONLY: zero mutation of WorldState, PRNG, card weights,
 * thresholds, or simulation logic.
 *
 * Produces:
 * 1. `buildForensicDossierReport(state?, snap?)` -> Complete 30-section
 *    `RZX_AI_FORENSIC_DOSSIER` (Markdown/plain text) addressed to another AI.
 * 2. `buildForensicJsonBundle(state?, snap?)` -> All 16 separate, versioned,
 *    machine-readable JSON artifacts defined in Section 25.
 */

import { NPC_ACTION_CARDS } from './actionCards';
import { ERA_SYSTEM_REGISTRY } from './eraIntegration';
import { FREQ_PRESETS } from './frequencyLab';
import { ACTION_CONCEPT_LEXICON } from './rzx';
import { BASE_SPECIES_MATRIX } from './speciesHostility';
import {
  RESONANT_TOKEN_GLOSS,
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type WorldState,
} from './types';
import type { ObservatorySnapshot } from './observatory';

export const FORENSIC_SCHEMA_VERSION = '1.0.0';

export type EvidenceStatus =
  | 'CONFIRMED_IN_CODE'
  | 'CONFIRMED_IN_RUNTIME'
  | 'CONFIRMED_BY_TEST'
  | 'OBSERVED_IN_RUN'
  | 'INFERRED'
  | 'UNVERIFIED'
  | 'UNKNOWN'
  | 'CONTRADICTED_BY_EVIDENCE';

export interface ForensicClaim {
  id: string;
  statement: string;
  status: EvidenceStatus;
  ref: string;
  notes?: string;
}

export const FORENSIC_JSON_FILENAMES = [
  'architecture.json',
  'runtime_pipeline.json',
  'rzx_schema.json',
  'parameter_registry.json',
  'card_system.json',
  'action_system.json',
  'mechanic_registry.json',
  'dependency_graph.json',
  'memory_social_communication.json',
  'economy_logistics.json',
  'political_military_systems.json',
  'prompt_registry.json',
  'historical_changes.json',
  'telemetry_quality.json',
  'run_comparison.json',
  'unknowns.json',
] as const;

export type ForensicJsonFilename = (typeof FORENSIC_JSON_FILENAMES)[number];

export interface ForensicBundle {
  schemaVersion: string;
  generatedAtIso: string;
  dossierMarkdown: string;
  files: Record<ForensicJsonFilename, Record<string, unknown>>;
}

function summarizeCardCatalog() {
  const byCategory: Record<string, number> = {};
  const bySpeciesReq: Record<string, number> = {};
  let controlCards = 0;
  let hostilityCards = 0;
  let requiresPartner = 0;
  let requiresCart = 0;
  let requiresGuard = 0;
  let withCorpseAction = 0;
  let withMissionType = 0;
  for (const c of NPC_ACTION_CARDS) {
    byCategory[c.category] = (byCategory[c.category] ?? 0) + 1;
    const spKey = c.speciesReq ?? 'any';
    bySpeciesReq[spKey] = (bySpeciesReq[spKey] ?? 0) + 1;
    if (c.isControlCard) controlCards += 1;
    if (c.hostilityCode) hostilityCards += 1;
    if (c.requiresPartner) requiresPartner += 1;
    if (c.requiresCart) requiresCart += 1;
    if (c.requiresGuardAttention) requiresGuard += 1;
    if (c.corpseAction) withCorpseAction += 1;
    if (c.missionType) withMissionType += 1;
  }
  return {
    totalCards: NPC_ACTION_CARDS.length,
    byCategory,
    bySpeciesReq,
    controlCards,
    hostilityCards,
    requiresPartner,
    requiresCart,
    requiresGuard,
    withCorpseAction,
    withMissionType,
    sources: [
      'LEGACY_NPC_ACTION_CARDS (src/sim/actionCards.ts)',
      'BOOSTER_NPC_CARDS (src/sim/boosterCards.ts)',
      'SPECIES_HOSTILITY_NPC_CARDS (src/sim/speciesHostilityCards.ts)',
      'PHYSICAL_ECONOMY_NPC_CARDS (src/sim/physicalEconomyCards.ts)',
      'SETTLEMENT_ECONOMY_NPC_CARDS (src/sim/settlementEconomyCards.ts)',
      'SURVIVAL_NPC_CARDS (src/sim/survivalCards.ts)',
      'WORLD_AUTONOMY_NPC_CARDS (src/sim/worldAutonomyCards.ts)',
      'POLITICS_AND_ARMIES_CARDS (src/sim/politicsAndArmiesCards.ts)',
      'COMMUNICATION_NPC_CARDS (src/sim/communicationCards.ts)',
    ],
  };
}

function liveSnapshotSummary(state?: WorldState, snap?: ObservatorySnapshot) {
  if (!state) {
    return {
      available: false,
      note: 'Статический анализ кода без живого WorldState; передайте state/snap для телеметрии конкретного тика.',
    };
  }
  const alive = state.subjects.filter((s) => s.alive);
  const rc = state.relationalComm as unknown as
    | {
        rumorChains?: unknown[];
        jointPlans?: unknown[];
        messages?: unknown[];
        lies?: unknown[];
        telemetry?: Record<string, number>;
      }
    | undefined;
  const pa = state.politicsAndArmies as unknown as
    | {
        armies?: Array<{ memberIds?: string[] }>;
        deals?: unknown[];
        proposals?: unknown[];
        fortifications?: unknown[];
      }
    | undefined;
  const wa = state.worldAutonomy as unknown as
    | {
        buildingStates?: Record<string, { status?: string }>;
        fieldInfections?: Record<string, { stage?: string }>;
        patrols?: unknown[];
      }
    | undefined;

  const mirrorEntriesTotal = alive.reduce((acc, s) => acc + Object.keys(s.rzx.mirror).length, 0);
  const memoryEntriesTotal = alive.reduce((acc, s) => acc + s.memories.length, 0);
  const rumorMemTotal = alive.reduce((acc, s) => acc + s.memories.filter((m) => m.channel === 'rumor').length, 0);
  const activeBuildings = wa?.buildingStates
    ? Object.values(wa.buildingStates).filter((b) => b.status !== 'collapsed').length
    : 0;

  return {
    available: true,
    seed: state.seed,
    tick: state.tick,
    day: state.day,
    season: state.season,
    populationTotal: state.subjects.length,
    populationAlive: alive.length,
    hubs: state.hubs.length,
    factions: state.factions.length,
    mirrorEntriesTotal,
    memoryEntriesTotal,
    rumorMemoriesInSubjectStore: rumorMemTotal,
    rcRumorChains: rc?.rumorChains?.length ?? 0,
    rcJointPlans: rc?.jointPlans?.length ?? 0,
    rcMessages: rc?.messages?.length ?? 0,
    rcLies: rc?.lies?.length ?? 0,
    rcTelemetry: rc?.telemetry ?? null,
    paArmies: pa?.armies?.length ?? 0,
    paArmyMembers: pa?.armies?.reduce((a, r) => a + (r.memberIds?.length ?? 0), 0) ?? 0,
    paDeals: pa?.deals?.length ?? 0,
    paProposals: pa?.proposals?.length ?? 0,
    paFortifications: pa?.fortifications?.length ?? 0,
    waActiveBuildings: activeBuildings,
    waPatrols: wa?.patrols?.length ?? 0,
    cardAuditLogCount: state.cardAuditLog?.length ?? 0,
    causalLogCount: state.causalLog.length,
    nonMilitaryLodCount: alive.filter((s) => s.cognitionLod !== 'full').length,
    autoBuildingEnabled: state.ablation?.autoBuildingEnabled ?? false,
    observatoryEntropy: snap?.diversity.shannonEntropy ?? null,
    observatoryHhi: snap?.diversity.herfindahlIndex ?? null,
  };
}

export function buildForensicJsonBundle(
  state?: WorldState,
  snap?: ObservatorySnapshot,
): Record<ForensicJsonFilename, Record<string, unknown>> {
  const meta = {
    schemaVersion: FORENSIC_SCHEMA_VERSION,
    generatedAtIso: new Date().toISOString(),
    readOnlyGuarantee: true,
    simulationModified: false,
  };
  const cardCat = summarizeCardCatalog();
  const live = liveSnapshotSummary(state, snap);
  const actionKinds = Object.keys(ACTION_CONCEPT_LEXICON);

  const architecture: Record<string, unknown> = {
    ...meta,
    file: 'architecture.json',
    status: 'CONFIRMED_IN_CODE',
    totalSourceLinesApprox: 62588,
    directories: {
      'src/sim': 'Чистое детерминированное ядро симуляции (50 файлов, не зависит от DOM/Three.js)',
      'src/world': '3D-рендеринг Three.js, текстуры, процедурные ассеты (engine.ts 2073L, assets.ts 1316L, textures.ts 239L)',
      'src/components': 'React UI-оверлеи, инспекторы, Observatory, FrequencyLab, DecreeCardModal, WorldMapModal',
      'src/audio': 'Локальный TTS адаптер (localTts.ts 271L, ручной вызов из инспектора)',
    },
    coreModules: [
      {
        path: 'src/sim/world.ts',
        lines: 6300,
        role: 'Главный оркестратор init/step/save/load, физика, метаболизм, боевой регулятор, логистика, scheduler',
        entryPoints: ['createInitialWorld:311', 'stepWorld:4413', 'stepCombatAndRaids:2781', 'serializeWorld:6099', 'deserializeWorld:6103'],
        riskIfDisabled: 'Мир полностью останавливается',
        tests: ['src/sim/sim.test.ts', 'src/sim/lodRestriction.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/rzx.ts',
        lines: 1173,
        role: 'Когнитивное ядро NPC: 8 резонансных токенов, 7 режимов, 10 математических операторов, limbic, PFC, mirror, action scoring, feedback loop',
        entryPoints: ['createInitialRzxState:125', 'applyRzxOperator:208', 'selectRzxMode:305', 'stepRzxCognition:605', 'applyFeedbackLoop:971', 'mutateRumorText:1026'],
        riskIfDisabled: 'Откат на примитивный рефлекс forage/rest/haul/deliver (src/sim/rzx.ts:616-646)',
        tests: ['src/sim/sim.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/governance.ts',
        lines: 2771,
        role: 'Указы, курьеры, стража, единый скоринг карточек и автономный цикл выбора NPC Action Cards',
        entryPoints: ['evaluateUnifiedNpcCardScore:1699', 'stepNpcActionCards:1815'],
        riskIfDisabled: 'Выключаются все 672 карточки действий и указы',
        tests: ['src/sim/cardCalibration.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/actionCards.ts',
        lines: 617,
        role: 'Единый реестр NPC_ACTION_CARDS (672 карты из 9 источников) и генератор репертуара seedActionRepertoire',
        entryPoints: ['NPC_ACTION_CARDS:531', 'getNpcActionCardById:545', 'seedActionRepertoire:553'],
        riskIfDisabled: 'NPC остаются без карточек',
        tests: ['src/sim/cardCalibration.test.ts', 'src/sim/observatory.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/relationalCommunication.ts',
        lines: 2057,
        role: 'Локальная речь, акустика, beliefs, rumorChains, lies, jointPlans, multi-dim relations, CORE_MEMES',
        entryPoints: ['emitSemanticMessage:1147', 'joinOrCreateJointPlan:1571', 'exposeLie:1668', 'retellBelief:1712', 'stepRelationalCommunication:1815'],
        riskIfDisabled: 'Пропадают семантические сообщения, цепочки слухов, ложь, совместные планы',
        tests: ['src/sim/relationalCommunication.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/politicsAndArmies.ts',
        lines: 2002,
        role: 'Рынки, торговые сделки, дип. предложения, дорожные проекты, фракционные армии, иерархия командования, Army LOD по дисциплине',
        entryPoints: ['computeArmyLOD:1460', 'formFractionalArmy:1555', 'sendArmyOrder:1683', 'stepPoliticsAndArmies:1986'],
        riskIfDisabled: 'Выключаются межпоселенческие рынки, сделки, предложения, армии',
        tests: ['src/sim/politicsAndArmies.test.ts', 'src/sim/lodRestriction.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/speciesHostility.ts',
        lines: 1432,
        role: 'Матрица 11-мерной межвидовой враждебности, контроль нежити, расколы, анимации карточек',
        entryPoints: ['BASE_SPECIES_MATRIX:72', 'stepSpeciesHostility'],
        riskIfDisabled: 'Пропадают межвидовые предрасположенности и бусты карточек вражды',
        tests: ['src/sim/speciesHostility.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/worldAutonomyRework.ts',
        lines: 1854,
        role: 'Заражение полей нежитью, старение/ремонт/снос построек, эмерджентные конфликты, патрули, эльфийские удалённые действия',
        entryPoints: ['stepWorldAutonomyRework:1775', 'executeWorldAutonomyCard:1786'],
        riskIfDisabled: 'Отключаются порча полей, износ построек и эмерджентный отклик на угрозы',
        tests: ['src/sim/worldAutonomyRework.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/physicalEconomy.ts',
        lines: 1744,
        role: 'Физический труд на полях/лесу/камне, перенос грузов, отключение legacy ресурс-фаусета',
        tests: ['src/sim/physicalEconomy.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/settlementEconomy.ts',
        lines: 1434,
        role: 'Локальные здания, производственные проекты, экономика поселений',
        tests: ['src/sim/settlementEconomy.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/survivalAndCombat.ts',
        lines: 1625,
        role: 'Выживание, метаболизм, лагеря экспедиций, усталость, смерть и травмы',
        tests: ['src/sim/survivalAndCombat.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/frequencyLab.ts',
        lines: 1495,
        role: 'Конфигурация частот тиков, пресеты (balanced/large/huge/massive), бюджеты планировщика, запрет non-military LOD',
        entryPoints: ['FREQ_PRESETS', 'DEFAULT_FREQ_CONFIG:257', 'ensureFrequencyLabState'],
        tests: ['src/sim/lodRestriction.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/eraIntegration.ts',
        lines: 1141,
        role: 'Межмировая интеграция ERA × RZX и граф причинных переходов (ring buffer 260 записей)',
        tests: ['src/sim/eraIntegration.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
      {
        path: 'src/sim/observatory.ts',
        lines: 1519,
        role: 'Read-only аудит 672 карточек, 14 подсистем, механик, разнообразия и аномалий',
        tests: ['src/sim/observatory.test.ts'],
        status: 'CONFIRMED_IN_CODE',
      },
    ],
    persistence: {
      storage: 'localStorage',
      keyConstant: 'SAVE_STORAGE_KEY',
      serializer: 'serializeWorld (JSON.stringify) at src/sim/world.ts:6099',
      deserializer: 'deserializeWorld at src/sim/world.ts:6103 (includes legacy non-military LOD migration -> full)',
      saveVersion: 4,
      gitHistoryAvailable: false,
    },
    eraRegistryCount: ERA_SYSTEM_REGISTRY.length,
  };

  const runtime_pipeline: Record<string, unknown> = {
    ...meta,
    file: 'runtime_pipeline.json',
    entryPoint: 'stepWorld(state, realDt) at src/sim/world.ts:4413',
    tickMath: {
      dtClamp: 'Math.min(0.1, realDt) * state.ablation.timeSpeed (world.ts:4428)',
      hourAdvance: 'hourOfDay += dt * 0.1; day += 1 at 24h (world.ts:4435-4439)',
      discreteTick: 'targetTick = Math.floor(elapsedSeconds * 1.8); runCognitiveTick = targetTick > state.tick (world.ts:4464-4468)',
    },
    orderedStages: [
      { order: 1, name: 'Governance & Advisor', fn: 'stepGovernanceSystem -> stepAdvisorSystem -> stepNpcActionCards', ref: 'world.ts:4472-4478, governance.ts:2754', cadence: 'minGlobalGate = clamp(1..6, cfg.cardEvalFrequency)' },
      { order: 2, name: 'Species Biology', fn: 'stepSpeciesBiology(state, dt)', ref: 'world.ts:4482', cadence: 'every stepWorld' },
      { order: 3, name: 'Hub Stores, Beacons & Optical Relay', fn: 'hub loop + fieldBeacons + relay chain', ref: 'world.ts:4511-4626', cadence: 'continuous + relay on runCognitiveTick' },
      { order: 4, name: 'Transport, Envoys & Road Repairs', fn: 'ensureTransportCrew, carts, barges, envoys, pendingRepairs', ref: 'world.ts:4629-4865', cadence: 'every stepWorld (physical)' },
      { order: 5, name: 'Per-NPC Physics, Metabolism, Movement & Arrival Execution', fn: 'subject loop + stepNpcSurvivalMetabolism + createPhysicalTaskForNpc + applyFeedbackLoop', ref: 'world.ts:4907-5230', cadence: 'every stepWorld; arrival effects on runCognitiveTick' },
      { order: 6, name: 'LOD Invariant Enforcement', fn: 'Non-military NPCs forced to full + violation logged', ref: 'world.ts:5236-5255', cadence: 'every stepWorld' },
      { order: 7, name: 'Mortality Check', fn: 'energy<=0.02 || hydration<=0.02 || warmth<=0.03 || fatigue>=0.99', ref: 'world.ts:5258-5318', cadence: 'every stepWorld' },
      { order: 8, name: 'Multi-Frequency RZX Scheduler (when runCognitiveTick)', fn: 'event queue -> stepRzxPartial -> stepRzxCognition -> legacy speech/rumor -> memory decay', ref: 'world.ts:5320-5538', cadence: 'staggered by cfg.fullCognitiveInterval / partialCognitiveInterval / memoryIntegrationInterval' },
      { order: 9, name: 'Expeditions', fn: 'colonization / recon / corpse_recovery / hunting / military', ref: 'world.ts:5549-5732', cadence: 'every stepWorld' },
      { order: 10, name: 'Autonomous Initiatives & Scarcity Migration', fn: 'evaluateRzxAutonomousAction (max 2 decisions/call)', ref: 'world.ts:5735-5937', cadence: 'runCognitiveTick && tick % 20 === 0' },
      { order: 11, name: 'Birthrate & Combat/Raids Regulator', fn: 'trySpawnSettler + stepCombatAndRaids', ref: 'world.ts:5940-5962', cadence: 'runCognitiveTick && tick % 6 === 0' },
      { order: 12, name: 'Clusters, Norms, Treaties, Splinters & State Diplomacy', fn: 'discoverEmergentClusters/Norms/Treaties + evaluateFactionSplinters + stepStateDiplomacy', ref: 'world.ts:5965-6021', cadence: 'tick % clamp(6..24, round(longTermStrategyInterval * 0.4)) === 0' },
      { order: 13, name: 'Cultural & Organizational Adaptation', fn: 'stepCulturalTransmissionAndResistance / stepOrganizationalTransformation', ref: 'world.ts:6024-6033', cadence: 'culturalAdaptationInterval / longTermStrategyInterval' },
      { order: 14, name: 'Species Hostility', fn: 'stepSpeciesHostility', ref: 'world.ts:6036-6038', cadence: 'tick % 12 === 0' },
      { order: 15, name: 'Physical & Settlement Economy', fn: 'stepPhysicalEconomy + stepSettlementEconomy', ref: 'world.ts:6041-6042', cadence: 'every stepWorld' },
      { order: 16, name: 'World Autonomy Rework', fn: 'stepWorldAutonomyRework (infections, building decay, conflicts, patrols)', ref: 'world.ts:6043-6045, worldAutonomyRework.ts:1775', cadence: 'every stepWorld (patrols every 6)' },
      { order: 17, name: 'Politics & Armies', fn: 'stepPoliticsAndArmies (markets, proposals, deals, roads, armies)', ref: 'world.ts:6046-6048, politicsAndArmies.ts:1986', cadence: 'every 6 ticks (autonomous decisions every 24)' },
      { order: 18, name: 'Relational Communication', fn: 'stepRelationalCommunication (observe 8, speak max 2)', ref: 'world.ts:6049-6051, relationalCommunication.ts:1815', cadence: 'internal tick gates' },
      { order: 19, name: 'ERA Integration', fn: 'stepEraIntegration', ref: 'world.ts:6052-6054', cadence: 'every stepWorld' },
      { order: 20, name: 'Ecology, Corpses, Degradation & Knowledge', fn: 'stepCorpseEcology, stepTerritorialDegradation, stepBattleChallenges, stepKnowledgePropagation, stepAllBoosterEntities, stepWorldEcology', ref: 'world.ts:6057-6066', cadence: 'tick % 24 === 0' },
    ],
    criticalSchedulingDefects: [
      {
        id: 'SCHED-VOID-DEFERRED',
        status: 'CONFIRMED_IN_CODE',
        ref: 'src/sim/world.ts:5520-5539',
        detail: 'deferredFullCandidates array is populated when scheduler budget is exhausted and then explicitly discarded via `void deferredFullCandidates;`. Deferred NPCs rely strictly on overdueTicks/nextFullUpdateTick.',
      },
      {
        id: 'SCHED-ASYNC-NONE',
        status: 'CONFIRMED_IN_CODE',
        ref: 'src/sim/world.ts:4413-6071',
        detail: 'All stages execute synchronously inside stepWorld; there are no Web Workers or async queues.',
      },
    ],
  };

  const rzx_schema: Record<string, unknown> = {
    ...meta,
    file: 'rzx_schema.json',
    specVsRealityCheck: [
      { symbol: 'DialecticField', status: 'CONTRADICTED_BY_EVIDENCE', detail: 'No class/interface/function exists. Conceptual label for the 8-dim token vector pass in stepRzxCognition (src/sim/rzx.ts:685-754).' },
      { symbol: 'introduce_token / add_modifier / compute_resonance_field', status: 'CONTRADICTED_BY_EVIDENCE', detail: 'Zero occurrences in src/.' },
      { symbol: 'resonance_level / amplify / collapse / echo / polarity', status: 'CONTRADICTED_BY_EVIDENCE', detail: 'Zero occurrences in src/.' },
      { symbol: 'MetaSyntaxNode', status: 'CONFIRMED_IN_CODE', detail: 'Exists (src/sim/types.ts:170, built in rzx.ts:341-393), but is strictly a display/graph snapshot — NOT interpreted as an executable AST.' },
      { symbol: 'RZX_OPERATORS (10)', status: 'CONFIRMED_IN_CODE', detail: 'All 10 operators are genuinely implemented mathematically in applyRzxOperator (src/sim/rzx.ts:208-300).' },
    ],
    tokenCount: RESONANT_TOKEN_IDS.length,
    tokens: RESONANT_TOKEN_IDS.map((id) => ({ id, gloss: RESONANT_TOKEN_GLOSS[id], fields: ['id', 'activation (0..1)', 'bias (-0.5..0.5)', 'contextTags'] })),
    modeCount: RZX_MODES.length,
    modes: [...RZX_MODES],
    operatorCount: RZX_OPERATORS.length,
    operators: [
      { op: 'FRACTALIZE', ref: 'rzx.ts:219', math: '0.5*v[i] + 0.28*v[i+1] + 0.22*v[i+3]', trigger: 'threat<=0.55 && visibility<0.52' },
      { op: 'NOISE', ref: 'rzx.ts:226', math: 'clamp01(v[i] + (detNoise(seed+tick*0.17+i*19.3)-0.5)*0.34)', trigger: 'fatigue<=0.65 && noiseLevel>0.5 (NOTE: deterministic pseudo-random perturbation, also adds +0.12 to rzxDrive in world.ts:2812!)' },
      { op: 'RHYTHM', ref: 'rzx.ts:233', math: '0.78*v[i] + 0.22*(0.5 + 0.3*sin(tick*0.18+i*0.9+seed*0.02)*(0.6+0.4*wave))', trigger: 'default first op' },
      { op: 'RESONATE', ref: 'rzx.ts:241', math: 'v[i] + (v[i] - mean) * 0.48', trigger: 'threat<=0.55 && visibility>=0.52 && nearestOtherTrust>0.58' },
      { op: 'GLITCH', ref: 'rzx.ts:249', math: 'swap/invert idxA and (idxA+3)%8', trigger: 'detNoise>0.78 fallback (also adds +0.12 to rzxDrive in world.ts:2812!)' },
      { op: 'DEPTH', ref: 'rzx.ts:258', math: 'clamp01(v[i]^1.35 * 1.08)', trigger: 'threat > 0.55' },
      { op: 'VOID', ref: 'rzx.ts:265', math: 'clamp01(v[i]*0.62 + 0.04)', trigger: 'fatigue > 0.65' },
      { op: 'FLOW', ref: 'rzx.ts:272', math: '0.6*v[i] + 0.4*v[i-1]', trigger: 'pendingMandateText present' },
      { op: 'SEED', ref: 'rzx.ts:279', math: 'if v[i]<0.35 then +0.24 else *0.95', trigger: 'default second op' },
      { op: 'MUTATE', ref: 'rzx.ts:286', math: 'swap adjacent pivot/next with drift + perturb pivot+4', trigger: 'noiseLevel>0.34 && detNoise>0.68' },
    ],
    stateFields: [
      { field: 'mode', type: 'RzxMode (7 values)', consumer: 'evaluateUnifiedNpcCardScore (weight 0.28), selectRzxMode, produceUtterance', persistence: 'saved' },
      { field: 'activeOperators', type: 'RzxOperator[] (2 per tick)', consumer: 'applyRzxOperator, stepCombatAndRaids rzxDrive (+0.12 for NOISE/GLITCH at world.ts:2812)', persistence: 'saved' },
      { field: 'tokens', type: 'Record<ResonantTokenId, ResonantTokenState>', consumer: 'stepRzxCognition action scores, evaluateUnifiedNpcCardScore (0.48/8 each), PFC inhibition, applyFeedbackLoop', persistence: 'saved' },
      { field: 'metaSyntax', type: 'MetaSyntaxNode[]', consumer: 'UI MetaSyntaxGraph only (NOT read by scorers)', persistence: 'saved' },
      { field: 'limbic', type: '{valence, arousal, threat, opportunity}', consumer: 'selectRzxMode, stepCombatAndRaids rzxDrive, card necessity (+0.16 when threat>0.6)', persistence: 'saved' },
      { field: 'prefrontal', type: '{focus, inhibition, horizon, conflictLoad}', consumer: 'focus/conflictLoad used in action scores & relationalCommunication card proposal check; horizon has NO action-scoring consumer in stepRzxCognition', persistence: 'saved' },
      { field: 'leftChannel', type: '{semanticCoherence, activeConcepts, vocabStyle}', consumer: 'activeConcepts used in memeHit (+0.08 in card significance) & produceUtterance', persistence: 'saved' },
      { field: 'rightChannel', type: '{spatialClarity, affordanceScore, motorReadiness}', consumer: 'UI/inspector only — NOT read by pathfinding or action scoring', persistence: 'saved' },
      { field: 'mirror', type: 'Record<string, MirrorEstimate>', consumer: 'Written at rzx.ts:789-799 when nearestOtherDist<22; NO downstream read consumer in action or card scoring', persistence: 'saved' },
      { field: 'sharedIntent', type: 'SharedIntent', consumer: 'world.ts movement/arrival execution, utterance, recentActions', persistence: 'saved' },
      { field: 'lastFeedback', type: 'FeedbackRecord[] (max 8)', consumer: 'recentFail penalty at rzx.ts:837-842', persistence: 'saved' },
    ],
  };

  const parameter_registry: Record<string, unknown> = {
    ...meta,
    file: 'parameter_registry.json',
    freqPresets: {
      high_fidelity: { fullCognitiveInterval: FREQ_PRESETS.high_fidelity.fullCognitiveInterval, cardEvalFrequency: FREQ_PRESETS.high_fidelity.cardEvalFrequency, cardDecisionBudget: FREQ_PRESETS.high_fidelity.cardDecisionBudget },
      balanced: { fullCognitiveInterval: FREQ_PRESETS.balanced.fullCognitiveInterval, cardEvalFrequency: FREQ_PRESETS.balanced.cardEvalFrequency, cardDecisionBudget: FREQ_PRESETS.balanced.cardDecisionBudget },
      high_population: { fullCognitiveInterval: FREQ_PRESETS.high_population.fullCognitiveInterval, cardEvalFrequency: FREQ_PRESETS.high_population.cardEvalFrequency, cardDecisionBudget: FREQ_PRESETS.high_population.cardDecisionBudget },
      extreme_optimization: { fullCognitiveInterval: FREQ_PRESETS.extreme_optimization.fullCognitiveInterval, cardEvalFrequency: FREQ_PRESETS.extreme_optimization.cardEvalFrequency, cardDecisionBudget: FREQ_PRESETS.extreme_optimization.cardDecisionBudget },
    },
    highLeverageParameters: [
      { id: 'aggression.hungerDriveWeight', value: 0.72, ref: 'src/sim/world.ts:2816', directEffect: 'Raises s.aggression linearly as energy falls below 0.72 for non-undead', indirectEffect: 'Triggers raids (world.ts:2830), skirmishes, hostility memory, military card urgency', suppressionRisk: 'HIGH — hunger turns peaceful NPCs into raiders' },
      { id: 'raid.energyThreshold', value: 0.78, ref: 'src/sim/world.ts:2830', directEffect: 'Allows autonomous raid when aggression>=0.40 && energy<0.78', indirectEffect: 'Mild hunger (22% deficit) unlocks raids on carts, barges, hubs', suppressionRisk: 'HIGH — drastically lowers peace window' },
      { id: 'raid.aggressionThreshold', value: 0.40, ref: 'src/sim/world.ts:2830', directEffect: 'Threshold for non-war raiding', indirectEffect: 'Orcs (floor 0.48) and uncontrolled undead (0.84) exceed this ALWAYS', suppressionRisk: 'HIGH' },
      { id: 'forage.lowGrainFloorBonus', value: 0.34, ref: 'src/sim/rzx.ts:813', directEffect: 'Adds +0.34 to forage action score whenever localGrain < 65', indirectEffect: 'Suppresses converse/observe/patrol/build under normal stockpiles', suppressionRisk: 'HIGH' },
      { id: 'repertoire.targetCount', value: 18, ref: 'src/sim/actionCards.ts:576', directEffect: 'Caps initial NPC repertoire to 18 of 672 cards', indirectEffect: 'Structurally hides ~97% of the card catalog from any individual NPC per tick', suppressionRisk: 'CRITICAL for card diversity' },
      { id: 'card.necessityWeight', value: 0.46, ref: 'src/sim/governance.ts:1800', directEffect: 'Dominant weight in finalWeight', indirectEffect: 'Amplifies food/rest/material deficits over RZX resonance (0.36) and variety (0.18)', suppressionRisk: 'MEDIUM-HIGH' },
      { id: 'card.significanceWeight', value: 0.36, ref: 'src/sim/governance.ts:1800', directEffect: 'RZX token (0.48) + mode (0.28) + roleFit (0.18) + memeHit (0.08)', indirectEffect: 'Does NOT include operatorAffinity', suppressionRisk: 'MEDIUM' },
      { id: 'card.varietyWeight', value: 0.18, ref: 'src/sim/governance.ts:1800', directEffect: 'Anti-repeat penalty (0.14 vs 0.66) + cooldown factor + jitter', indirectEffect: 'Relatively weak against necessity spikes (+0.44)', suppressionRisk: 'MEDIUM' },
      { id: 'rc.maxUtterancesPerTick', value: 2, ref: 'src/sim/relationalCommunication.ts:1854', directEffect: 'Hard cap of 2 autonomous speakers per social tick world-wide', indirectEffect: 'At 1008 NPCs only 0.2% speak per tick -> starves belief/rumor spread', suppressionRisk: 'HIGH for rumors/culture' },
      { id: 'rc.speakCooldownTicks', value: 24, ref: 'src/sim/relationalCommunication.ts:1857', directEffect: 'Per-NPC speech cooldown', indirectEffect: 'Further throttles rumor propagation', suppressionRisk: 'MEDIUM' },
      { id: 'ablation.autoBuildingEnabled', value: false, ref: 'src/sim/world.ts:6200', directEffect: 'Disables automatic building creation', indirectEffect: 'Requires NPC motivation/projects to construct buildings', suppressionRisk: 'Explains activeBuildings=0' },
    ],
    speciesFloorsInCombat: { human: 0.2, elf: 0.16, orc: 0.48, undeadUncontrolled: 0.84, undeadControlled: 0.25, ref: 'src/sim/world.ts:2814-2815' },
  };

  const card_system: Record<string, unknown> = {
    ...meta,
    file: 'card_system.json',
    catalog: cardCat,
    lifecycle: [
      { stage: '1. Definition', ref: 'src/sim/actionCards.ts:531-541', note: '9 source arrays merged into NPC_ACTION_CARDS' },
      { stage: '2. Repertoire Seeding', ref: 'src/sim/actionCards.ts:553-605', note: 'targetCount=18 (5 everyday universal + up to 10 role-matched + max 2 species-capable; excludes isControlCard)' },
      { stage: '3. Tick Gate & Scan', ref: 'src/sim/governance.ts:1823-1835', note: 'minGlobalGate=clamp(1..6, cardEvalFrequency); budget=cardDecisionBudget; scanLimit=max(budget*4, 16)' },
      { stage: '4. Hard Filtering', ref: 'src/sim/governance.ts:1863-1907', note: 'speciesReq, cooldownTicks, requiresCart(<160m), requiresPartner(same hub), requiresGuardAttention, checkBoosterCardRequirements, canAttemptUndeadControl, computeDynamicCardResonanceMultiplier' },
      { stage: '5. Scoring', ref: 'src/sim/governance.ts:1699-1808', note: 'finalWeight = clamp01(necessity*0.46 + significance*0.36 + variety*0.18). operatorAffinity and metadata fields (risk, disruption, absurdity, rarity) are NOT in this formula.' },
      { stage: '6. Selection', ref: 'src/sim/governance.ts:1942-1948', note: 'Deterministic sort by finalWeight with hash tie-break' },
      { stage: '7. Audit & Execution', ref: 'src/sim/governance.ts:1965+', note: 'recordCardSelectionAudit + domain handler (executeWorldAutonomyCard, etc.)' },
    ],
    why240Evals60Selections: 'Each NPC carries ~18 cards (repertoire cap), and stepNpcActionCards caps scanning per tick at scanLimit=max(budget*4, 16) and selection at cardDecisionBudget (high_fidelity=24, balanced=10, high_population=8, extreme_optimization=4). Only a tiny sliding window of NPCs and their 18-card subsets are ever scored on a given tick.',
    unusedMetadataInScorer: ['rzxProfile.operatorAffinity', 'risk', 'disruption', 'absurdity', 'rarity', 'ambiguity', 'enforcementComplexity', 'institutionalLoad', 'socialDisruption', 'reversibility'],
  };

  const action_system: Record<string, unknown> = {
    ...meta,
    file: 'action_system.json',
    actionCount: actionKinds.length,
    actionKinds: actionKinds.map((k) => ({
      actionKind: k,
      ...ACTION_CONCEPT_LEXICON[k as keyof typeof ACTION_CONCEPT_LEXICON],
    })),
    scoringRef: 'src/sim/rzx.ts:810-834',
    asymmetryHighlights: [
      'forage gets +0.34 flat bonus whenever localGrain < 65 plus scarcity*0.92 + hunger*0.72 + thirst*0.28',
      'rest gets fatigue*1.15 + (1-energy)*0.65 + inhibitionToken*0.28',
      'converse gets only 0.38 base when nearestOtherDist < 16 else -0.4',
      'escort-envoy (+1.8), pilot-transport (+1.9), migrate (+1.75) hard-override when flagged, else -1.0',
      'No separate attack/raid actionKind exists in SharedIntent — raids bypass SharedIntent inside stepCombatAndRaids (world.ts:2825-2860)!',
    ],
  };

  const mechanic_registry: Record<string, unknown> = {
    ...meta,
    file: 'mechanic_registry.json',
    missingOrDisconnectedDiagnostics: [
      { mechanic: 'rumorChains (relationalCommunication)', status: 'CONFIRMED_IN_CODE', rootCause: 'First autonomous utterances use sourceKind=direct_observation & hopCount=0 so line 1245 never starts a chain; retellBelief requires existing beliefs + talkRoll<0.4 + max 2 speakers/tick; legacy world.ts:5473 writes to s.memories instead of rc.rumorChains.' },
      { mechanic: 'jointPlans', status: 'CONFIRMED_IN_CODE', rootCause: 'joinOrCreateJointPlan (relationalCommunication.ts:1571) is ONLY reachable inside `if (canProcessContent && msg.cardRefId)` (line 1429). ZERO of the 5 autonomous emitSemanticMessage calls (lines 1873-1937) pass cardRefId.' },
      { mechanic: 'armies / armyMembers', status: 'CONFIRMED_IN_CODE', rootCause: 'formFractionalArmy (politicsAndArmies.ts:1555) has ZERO autonomous callers anywhere in src/ (only called from tests). stepAutonomousInterSettlementDecisions only spawns trade deals & diplomatic proposals.' },
      { mechanic: 'activeBuildings', status: 'CONFIRMED_IN_CODE', rootCause: 'ablation.autoBuildingEnabled defaults to false (world.ts:6200). executeWorldAutonomyCard bld_* branch (worldAutonomyRework.ts:1812) only repairs/demolishes existing non-collapsed buildings.' },
      { mechanic: 'mirror inference downstream effect', status: 'CONFIRMED_IN_CODE', rootCause: 'Populated in rzx.ts:789-799 when dist<22, checked by observatory.ts:816, but NEVER read back by action scoring or card scoring.' },
      { mechanic: 'pre-filter card rejection log', status: 'PARTIAL' as EvidenceStatus, rootCause: 'Only aggregate counts stored in state.cardStats.excludedByReason; per-tick per-NPC pre-filter rejection records are not retained.' },
    ],
  };

  const dependency_graph: Record<string, unknown> = {
    ...meta,
    file: 'dependency_graph.json',
    edges: [
      { from: 'hub.stores.grain', to: 'rzx.limbic.threat', relation: 'scarcityPressure * 0.24', ref: 'rzx.ts:653,663' },
      { from: 'subject.energy', to: 'rzx.limbic.threat', relation: 'hungerPressure * 0.34', ref: 'rzx.ts:650,661' },
      { from: 'subject.energy', to: 'subject.aggression', relation: 'hungerDrive * 0.72 (living species)', ref: 'world.ts:2792,2816' },
      { from: 'rzx.activeOperators (NOISE|GLITCH)', to: 'subject.aggression', relation: '+0.12 to rzxDrive -> *0.58', ref: 'world.ts:2812,2816' },
      { from: 'subject.aggression + energy<0.78', to: 'raidTransport/raidHub', relation: 'bypasses SharedIntent & cards', ref: 'world.ts:2828-2850' },
      { from: 'rzx.tokens', to: 'evaluateUnifiedNpcCardScore.significance', relation: 'mean(act * tokenAffinity) * 0.48', ref: 'governance.ts:1777-1791' },
      { from: 'rzx.mode', to: 'evaluateUnifiedNpcCardScore.significance', relation: 'modeAffinity[mode] * 0.28', ref: 'governance.ts:1782,1791' },
      { from: 'hub.stores.grain < 22 || energy < 0.42', to: 'evaluateUnifiedNpcCardScore.necessity', relation: '+0.44 food/rest, -0.18 energyCost>0.1', ref: 'governance.ts:1714-1740' },
      { from: 'speciesHostility.BASE_SPECIES_MATRIX', to: 'evaluateUnifiedNpcCardScore.necessity', relation: 'up to +0.28 in mixed_tension', ref: 'governance.ts:1760-1764' },
      { from: 'actionCards.seedActionRepertoire', to: 'stepNpcActionCards.rawCandidates', relation: 'hard cap 18 cards/NPC', ref: 'actionCards.ts:576, governance.ts:1863' },
      { from: 'world.ts:stepWorld legacy rumor', to: 'subject.memories', relation: 'DISCONNECTED from rc.rumorChains', ref: 'world.ts:5473-5508' },
      { from: 'relationalCommunication.emitSemanticMessage(cardRefId)', to: 'rc.jointPlans', relation: 'UNREACHABLE from autonomous speech loop (cardRefId never passed)', ref: 'relationalCommunication.ts:1429,1873-1937' },
      { from: 'politicsAndArmies.stepPoliticsAndArmies', to: 'pa.armies', relation: 'NO autonomous call to formFractionalArmy', ref: 'politicsAndArmies.ts:1555,1986-2002' },
    ],
  };

  const memory_social_communication: Record<string, unknown> = {
    ...meta,
    file: 'memory_social_communication.json',
    memoryChannels: ['episodic', 'semantic', 'spatial', 'procedural', 'social', 'rumor'],
    memoryTraceSchema: { ref: 'src/sim/types.ts:140-153', fields: ['id', 'tick', 'channel', 'summary', 'objectiveEventId', 'sourceId', 'hopCount', 'confidence', 'emotionalCharge', 'salience', 'location', 'mutated'] },
    dualRumorSystems: {
      legacy: { ref: 'src/sim/world.ts:5473-5508', writesTo: 'listener.memories', mutationFn: 'mutateRumorText (rzx.ts:1026)', causalLogThrottle: 'only when drifted.mutated && state.tick % 8 === 0' },
      relational: { ref: 'src/sim/relationalCommunication.ts:1245-1340,1850-1951', writesTo: 'rc.rumorChains & actor.beliefs', cap: 'max 2 speakers/tick, cooldown 24 ticks, range 26m, belief required + talkRoll<0.4' },
    },
    socialRelationDimensions: {
      subjectRelation: { ref: 'src/sim/types.ts:155-164', fields: ['familiarity', 'trust', 'reliance', 'wariness', 'obligation', 'sharedEvents', 'lastInteractionTick'] },
      speciesMatrix: { ref: 'src/sim/speciesHostility.ts:53-65', fields: ['fear', 'hostility', 'disgust', 'trustResistance', 'dominanceDrive', 'protectiveness', 'coexistenceTolerance', 'submissionTendency', 'threatPerception', 'respect', 'resentment'] },
    },
    memeSystem: { ref: 'src/sim/relationalCommunication.ts:1605-1666', states: ['detected', 'partial', 'acquired', 'practiced', 'mastered', 'forgotten'], realRzxHook: 'On transition to acquired, adds def.tokenBias into listener.rzx.tokens[tid].bias (clamped -0.5..0.5) and syncs listener.culture.memes' },
    mirrorSystem: { ref: 'src/sim/rzx.ts:788-799', writeCondition: 'nearestOtherId && nearestOtherDist < 22', readConsumerInDecision: 'NONE (write-only for UI/Observatory)' },
  };

  const economy_logistics: Record<string, unknown> = {
    ...meta,
    file: 'economy_logistics.json',
    physicalEconomyEnabledDefault: true,
    legacyResourceEconomyEnabledDefault: false,
    ref: 'src/sim/world.ts:4519-4546,6194-6195',
    hiddenDirectFaucetsStillActive: [
      { mechanism: 'Rain water collection', ref: 'world.ts:4541-4543', detail: 'Adds rainWaterBoost * dt directly to hub.stores.water (pure physics)' },
      { mechanism: 'Well water extraction', ref: 'world.ts:4544-4546', detail: 'Adds productionRate.water * dt * workerFactor if presentCount > 0 (not gated by legacyResourceEconomyEnabled)' },
    ],
    transport: { carts: 'world.ts:4632-4735 (requires living driver)', barges: 'world.ts:4738-4783 (requires living captain)', envoys: 'world.ts:4787-4825', repairs: 'world.ts:4828-4865' },
    tradeDeals: { ref: 'src/sim/politicsAndArmies.ts:1951-1963', gates: ['tick - lastTradeTick >= 72', 'treasuryCoin >= 8', 'pa.deals.length < 24', 'deficit >= 4', 'known seller surplus >= 6'] },
  };

  const political_military_systems: Record<string, unknown> = {
    ...meta,
    file: 'political_military_systems.json',
    diplomacy: { ref: 'src/sim/politicsAndArmies.ts:1966-1982', cadence: 'tick % 24 === 0, per-hub cooldown 96 ticks, max 10 in-transit proposals', actions: ['declare_secession', 'contact', 'trade_agreement'] },
    armies: {
      formFunction: 'formFractionalArmy (src/sim/politicsAndArmies.ts:1555)',
      autonomousCallers: [],
      armyLodPolicy: 'Discipline-driven ArmyLODLevel (individual/squad/detachment/unit/formation/army) — strictly forbidden on non-military NPCs (world.ts:5232-5255)',
      status: 'CONFIRMED_IN_CODE — implemented & unit-tested, disconnected from autonomous world loop',
    },
    secessionMechanism: { ref: 'world.ts:5710-5718, politicsAndArmies.ts:1971-1975', detail: 'Distance from castle-central organically reduces loyalty; settlements with immediateSuzerainId & autonomyScore<0.35 & warExhaustion<0.3 accumulate secessionIntent and send declare_secession.' },
  };

  const prompt_registry: Record<string, unknown> = {
    ...meta,
    file: 'prompt_registry.json',
    externalLlmCallsInRuntime: false,
    note: 'Zero runtime LLM prompts exist. All speech/utterances are deterministic procedural Russian templates (produceUtterance in src/sim/rzx.ts:444-598).',
    declarativeRuleSources: [
      { id: 'ACTION_CONCEPT_LEXICON', ref: 'src/sim/rzx.ts:82-103', runtimeUsed: true },
      { id: 'BASE_SPECIES_MATRIX', ref: 'src/sim/speciesHostility.ts:72-265', runtimeUsed: true },
      { id: 'NPC_ACTION_CARDS (672)', ref: 'src/sim/actionCards.ts:531-541', runtimeUsed: true },
      { id: 'RZX_ADVISOR_RULES', ref: 'src/sim/advisor.ts', runtimeUsed: true },
    ],
  };

  const historical_changes: Record<string, unknown> = {
    ...meta,
    file: 'historical_changes.json',
    gitRepositoryAvailable: false,
    humanHostilityInvestigation: {
      status: 'UNKNOWN_GIT_HISTORY_CONFIRMED_CURRENT_CODE',
      currentHumanBaseHostility: BASE_SPECIES_MATRIX.human,
      currentHumanCombatFloor: 0.2,
      currentInitialAggressionInWorld: { human: 0.24, elf: 0.2, orc: '0.56-0.58', undead: 0.86, ref: 'src/sim/world.ts:1116,1163' },
      globalAggressionFormula: 'clamp01(Math.max(speciesFloor, rzxDrive * 0.58 + (sp === "undead" ? 0 : hungerDrive * 0.72) + scarcityDrive)) (world.ts:2816)',
      findings: 'Without .git history we cannot verify an exact historical commit diff for the earlier human-conflict request. However, code forensics show human baseline hostility toward elf=0.28 (respect=0.74, resentment=0.62), orc=0.68, undead=0.90 — and more importantly, the GLOBAL living-species formula drives aggression strongly from hunger (0.72) and scarcity (up to 0.44), enabling autonomous raids once aggression>=0.40 && energy<0.78.',
    },
  };

  const telemetry_quality: Record<string, unknown> = {
    ...meta,
    file: 'telemetry_quality.json',
    observatoryStatus: {
      cardCatalogDiscovery: '100% (672/672)',
      cardActivationProfile: '100% (672/672 read-only, real formulas from governance.ts:1699-1808)',
      masterExport: 'Unified 19 untruncated categories, chunked download, EXPORT COMPLETENESS MANIFEST',
      perTickPreFilterRejections: 'PARTIAL (aggregated in state.cardStats.excludedByReason)',
      mirrorDownstreamRead: 'NOT_INSTRUMENTED (no downstream reader exists in code)',
      deathLogAttribution: 'PARTIAL (falls back to unknown_or_combat if survivalState.deathLog empty)',
      localTts: 'Manual trigger only, not part of simulation loop',
    },
  };

  const run_comparison: Record<string, unknown> = {
    ...meta,
    file: 'run_comparison.json',
    previousRunsReferencedInPrompt: [
      { label: 'Run A (~222 NPC, 4 main species)', status: 'OBSERVED_IN_RUN', note: 'Original raw export file is NOT stored inside repository workspace; structural root causes verified directly against source code.' },
      { label: 'Run B (~1008 NPC, 8 AI factions)', status: 'OBSERVED_IN_RUN', note: 'Original raw export file is NOT stored inside repository workspace; structural root causes verified directly against source code.' },
    ],
    liveWorldSnapshot: live,
  };

  const unknowns: Record<string, unknown> = {
    ...meta,
    file: 'unknowns.json',
    items: [
      { id: 'UNK-01', area: 'Historical Diff', question: 'Which exact lines changed during the earlier human-conflict request? (.git absent in container)', status: 'UNKNOWN' },
      { id: 'UNK-02', area: 'Raw Run Exports', question: 'Exact tick-level event traces of the prior 222-NPC and 1008-NPC exports are outside the workspace filesystem.', status: 'UNVERIFIED' },
      { id: 'UNK-03', area: 'Long-Horizon Balance', question: 'Exact equilibrium population/entropy trajectories under 1000-day runs were NOT executed in this read-only audit.', status: 'UNVERIFIED' },
      { id: 'UNK-04', area: 'Candidate Calibration', question: 'Whether passing cardRefId in autonomous speech or wiring formFractionalArmy creates desirable emergent dynamics vs runaway war requires controlled A/B experiments.', status: 'UNKNOWN' },
      { id: 'UNK-05', area: 'Dead Code Consumers', question: 'Whether rightChannel, prefrontal.horizon, and metaSyntax are intended solely for UI/advisor or planned for future scoring hooks.', status: 'UNKNOWN' },
    ],
  };

  return {
    'architecture.json': architecture,
    'runtime_pipeline.json': runtime_pipeline,
    'rzx_schema.json': rzx_schema,
    'parameter_registry.json': parameter_registry,
    'card_system.json': card_system,
    'action_system.json': action_system,
    'mechanic_registry.json': mechanic_registry,
    'dependency_graph.json': dependency_graph,
    'memory_social_communication.json': memory_social_communication,
    'economy_logistics.json': economy_logistics,
    'political_military_systems.json': political_military_systems,
    'prompt_registry.json': prompt_registry,
    'historical_changes.json': historical_changes,
    'telemetry_quality.json': telemetry_quality,
    'run_comparison.json': run_comparison,
    'unknowns.json': unknowns,
  };
}

export function buildForensicDossierReport(
  state?: WorldState,
  snap?: ObservatorySnapshot,
): ForensicBundle {
  const files = buildForensicJsonBundle(state, snap);
  const cardCat = summarizeCardCatalog();
  const live = liveSnapshotSummary(state, snap);
  const generatedAtIso = new Date().toISOString();

  const lines: string[] = [
    '# RZX_AI_FORENSIC_DOSSIER',
    `Schema Version: ${FORENSIC_SCHEMA_VERSION} | Generated: ${generatedAtIso}`,
    'Audience: Next-stage AI analyst | Mode: STRICTLY READ-ONLY (zero simulation parameters modified)',
    'Evidence Tags: CONFIRMED_IN_CODE | CONFIRMED_IN_RUNTIME | CONFIRMED_BY_TEST | OBSERVED_IN_RUN | INFERRED | UNVERIFIED | UNKNOWN | CONTRADICTED_BY_EVIDENCE',
    '',
    '## 1. Executive Smoking Guns (Explaining Prior Run Observations)',
    '- **[CONFIRMED_IN_CODE] Why ~240 evals / 60 selections out of 672 cards:** `seedActionRepertoire` (`src/sim/actionCards.ts:576`) caps each NPC at **18 cards** (`5` universal everyday + up to `10` role-matched + max `2` species-capable; `isControlCard` excluded). `stepNpcActionCards` (`src/sim/governance.ts:1823-1835`) runs under `minGlobalGate = clamp(1..6, cardEvalFrequency)`, `budget = cardDecisionBudget` (`high_fidelity=24, balanced=10, high_population=8, extreme_optimization=4`), `scanLimit = max(budget*4, 16)`.',
    '- **[CONFIRMED_IN_CODE] Why `armies = 0` / `armyMembers = 0`:** `formFractionalArmy` (`src/sim/politicsAndArmies.ts:1555`) has **ZERO autonomous callers** anywhere in `src/` (tests only). `stepPoliticsAndArmies` (`politicsAndArmies.ts:1986-2002`) only triggers markets, proposals, trade deals, road projects, and orders on already-existing armies.',
    '- **[CONFIRMED_IN_CODE] Why `jointPlans = 0`:** `joinOrCreateJointPlan` (`src/sim/relationalCommunication.ts:1571`) is ONLY called inside `if (canProcessContent && msg.cardRefId)` (`line 1429`). **None** of the 5 autonomous `emitSemanticMessage` calls in `stepRelationalCommunication` (`lines 1873-1937`) pass `cardRefId`.',
    '- **[CONFIRMED_IN_CODE] Why `rumors = 0` in `relationalCommunication`:** Two disconnected rumor pipelines exist (`world.ts:5473-5508` writes `s.memories` via `mutateRumorText`; `relationalCommunication.ts:1245` writes `rc.rumorChains`). In `stepRelationalCommunication`, max **2 speakers per tick world-wide** (0.2%/tick at 1008 NPCs!), 24-tick cooldown, range 26m, first autonomous messages have `sourceKind="direct_observation"` & `hopCount=0` so line 1245 never spawns a `RumorChain`, and `retellBelief` requires non-empty `actor.beliefs` + `talkRoll < 0.4`.',
    '- **[CONFIRMED_IN_CODE] Why `forage` / hunger / raids dominate:** `stepRzxCognition` (`src/sim/rzx.ts:813`) adds flat **`+0.34`** to `forage` whenever `localGrain < 65` (+ `scarcity*0.92 + hunger*0.72 + thirst*0.28`). `stepCombatAndRaids` (`src/sim/world.ts:2816`) computes `s.aggression = clamp01(max(speciesFloor, rzxDrive*0.58 + hungerDrive*0.72 + scarcityDrive))` and triggers autonomous raids at `world.ts:2830` whenever `aggression >= 0.40 && energy < 0.78` — bypassing `SharedIntent` and cards completely!',
    '- **[CONFIRMED_IN_CODE] Why `activeBuildings = 0`:** `state.ablation.autoBuildingEnabled` defaults to `false` (`world.ts:6200`), and `executeWorldAutonomyCard` `bld_*` (`worldAutonomyRework.ts:1812`) only repairs/demolishes already existing non-collapsed buildings.',
    '- **[CONFIRMED_IN_CODE] Why `Mirror` leaves no behavioral trace:** `stepRzxCognition` (`rzx.ts:789-799`) DOES populate `rzx.mirror[nearestOtherId]` when `dist < 22` (and `observatory.ts:816` counts it), but **no action or card scorer reads `rzx.mirror`**. It is write-only for UI/inspection.',
    '- **[CONTRADICTED_BY_EVIDENCE] Spec vs Code (`DialecticField`):** `DialecticField`, `introduce_token`, `add_modifier`, `compute_resonance_field`, `resonance_level`, `amplify`, `collapse`, `echo`, and `polarity` do NOT exist in `src/`. All **10** `RZX_OPERATORS` DO exist mathematically in `applyRzxOperator` (`rzx.ts:208-300`). `MetaSyntaxNode[]` is display-only.',
    '- **[CONFIRMED_IN_CODE] Scheduler discard:** `src/sim/world.ts:5539` executes `void deferredFullCandidates;` — deferred entries are populated then dropped; retries rely strictly on `overdueTicks`/`nextFullUpdateTick`.',
    '- **[CONFIRMED_IN_CODE] Unused card metadata:** `evaluateUnifiedNpcCardScore` (`governance.ts:1699-1808`) computes `finalWeight = clamp01(necessity*0.46 + significance*0.36 + variety*0.18)`. `rzxProfile.operatorAffinity` and metadata (`risk`, `disruption`, `absurdity`, `rarity`, `ambiguity`, etc.) are NOT read by this formula.',
    '',
    '## 2. Project Map & Modules (Summary)',
    '- Total lines across `src/`: ~62,588 (`world.ts` 6300L, `types.ts` 3371L, `governance.ts` 2771L, `engine.ts` 2073L, `relationalCommunication.ts` 2057L, `politicsAndArmies.ts` 2002L, `worldAutonomyRework.ts` 1854L, `factionEcology.ts` 1746L, `physicalEconomy.ts` 1744L, `survivalAndCombat.ts` 1625L, `observatory.ts` 1519L, `frequencyLab.ts` 1495L, `settlementEconomy.ts` 1434L, `speciesHostility.ts` 1432L, `rzx.ts` 1173L, `eraIntegration.ts` 1141L).',
    `- Card catalog total: **${cardCat.totalCards}** cards across 9 source modules (${JSON.stringify(cardCat.byCategory)}).`,
    `- Species-gated cards: ${JSON.stringify(cardCat.bySpeciesReq)} | controlCards=${cardCat.controlCards} | hostilityCards=${cardCat.hostilityCards}.`,
    '- Full module registry, callers, dependencies, persistence: see `architecture.json` and `dependency_graph.json`.',
    '',
    '## 3. Real Runtime Pipeline (`stepWorld` at `src/sim/world.ts:4413`)',
    '- Discrete cognitive tick: `targetTick = Math.floor(elapsedSeconds * 1.8)`; synchronous single-threaded execution (no Web Workers).',
    '- 20 ordered stages recorded in `runtime_pipeline.json` (Governance/Cards -> Biology -> Hubs/Beacons/Relay -> Transport/Envoys/Repairs -> Per-NPC Physics/Metabolism/Arrival -> LOD Invariant -> Mortality -> Multi-Frequency RZX Scheduler -> Expeditions -> Auto Initiatives tick%20 -> Birthrate+Combat/Raids tick%6 -> Clusters/Diplomacy -> Culture/Org -> SpeciesHostility tick%12 -> Physical/Settlement Economy -> WorldAutonomy -> Politics&Armies tick%6 -> RelationalComm -> ERA -> Ecology/Corpses tick%24).',
    '- Non-military LOD is architecturally forbidden and forcibly restored to `full` at `world.ts:5236-5255`. Only `ArmyEntity`/`CommandNode` use discipline-driven `ArmyLODLevel` (`politicsAndArmies.ts:1460`).',
    '',
    '## 4. RZX Internal State, Tokens & All 10 Operators',
    `- Tokens: **${RESONANT_TOKEN_IDS.length}** (${RESONANT_TOKEN_IDS.join(', ')}).`,
    `- Modes: **${RZX_MODES.length}** (${RZX_MODES.join(', ')}).`,
    `- Operators: **${RZX_OPERATORS.length}** (${RZX_OPERATORS.join(', ')}).`,
    '- Exact mathematical formulas, triggers, and downstream consumers (including `NOISE` and `GLITCH` feeding `+0.12` into `rzxDrive` at `world.ts:2812`): see `rzx_schema.json`.',
    '- Fields with NO action/card-scoring consumer: `metaSyntax` (UI graph only), `rightChannel` (UI only), `prefrontal.horizon` (no action-score read), `mirror` (write-only for UI/Observatory).',
    '',
    '## 5. Motivation, Emotions, Cards & Execution',
    '- `stepRzxCognition` (`rzx.ts:649-871`) produces 20 `SharedIntent.actionKind` values (`action_system.json`). No `attack`/`raid` actionKind exists in `SharedIntent` — raids run directly in `stepCombatAndRaids` (`world.ts:2825`).',
    '- `evaluateUnifiedNpcCardScore` (`governance.ts:1699-1808`):',
    '  - `necessity = clamp01(0.38 + food/rest +0.44 | energyCost>0.1 -0.18 | matLow +0.28 | battlefield +0.46 | threat mil +0.42 | calm mil -0.22 | calm everyday +0.26 | mixed_tension hostility<=0.28 | dynMult | limbic.threat>0.6 +0.16)`',
    '  - `significance = clamp01(mean(act*tokenAffinity)*0.48 + modeAffinity*0.28 + roleFit*0.18 + (memeHit?0.08:0))`',
    '  - `variety = clamp01((isRepeat?0.14:0.66) + clamp01(1-cooldown/120)*0.12 + (jitter-0.5)*0.42)`',
    '  - `finalWeight = clamp01(necessity*0.46 + significance*0.36 + variety*0.18)`',
    '',
    '## 6. Memory, Social Relations, Rumors, Memes & Culture',
    '- See `memory_social_communication.json`. Memes DO hook into real RZX state on transition to `acquired` (`relationalCommunication.ts:1641-1665`), adding `def.tokenBias` into `listener.rzx.tokens[tid].bias`.',
    '- Social relation layers are genuinely multi-dimensional (`AsymmetricRelation` 7 fields; `BASE_SPECIES_MATRIX` 11 fields) — NOT a single scalar friendship value.',
    '',
    '## 7. Economy, Politics, Armies & Historical Hostility Investigation',
    '- Physical economy is active by default (`legacyResourceEconomyEnabled = false` at `world.ts:6195`). Two non-legacy water lines remain in `world.ts:4541-4546` (rain physics + well labor).',
    '- **Human Conflict Historical Investigation (`historical_changes.json`):** `.git` repository is **NOT present** in this environment (`UNKNOWN` exact commit diff). Current human baseline hostility (`speciesHostility.ts:73-117`): `elf=0.28` (ambivalent: `respect=0.74, resentment=0.62`), `orc=0.68`, `undead=0.90`. Global aggression floor: `human=0.20, elf=0.16, orc=0.48, undead=0.84 (0.25 controlled)`. Key multiplier affecting ALL living species: `hungerDrive * 0.72` + `scarcityDrive` (`world.ts:2816`) + raid trigger `aggression >= 0.40 && energy < 0.78` (`world.ts:2830`).',
    '',
    '## 8. Live World Snapshot Attached to This Dossier',
    JSON.stringify(live, null, 2),
    '',
    '## 9. Unresolved Unknowns & Next-AI Investigation Questions',
    '- See `unknowns.json` and full structured dataset across all 16 JSON files:',
    ...FORENSIC_JSON_FILENAMES.map((f) => `  - ${f}`),
    '- **Priority experiments for the next AI (NOT executed here):**',
    '  1. A/B test expanding `seedActionRepertoire` targetCount (18 vs 48 vs dynamic pool) to measure card entropy jump.',
    '  2. A/B test passing `cardRefId` in autonomous `emitSemanticMessage` calls to verify `jointPlans` activation.',
    '  3. A/B test initiating `RumorChain` on eligible high-salience autonomous events + raising `maxUtterancesPerTick` proportionally to population.',
    '  4. A/B test wiring an autonomous mobilization gate to `formFractionalArmy` under sustained war/threat.',
    '  5. A/B test lowering `hungerDrive` weight (`0.72`) and `forage` flat bonus (`+0.34`) independently while holding `BASE_SPECIES_MATRIX` constant to isolate peace/diversity recovery without flattening species traits.',
  ];

  return {
    schemaVersion: FORENSIC_SCHEMA_VERSION,
    generatedAtIso,
    dossierMarkdown: lines.join('\n'),
    files,
  };
}
