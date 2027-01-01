/**
 * RZX WORLD — Objective Physical Reality & Autonomous Simulation Engine.
 * Zero rendering dependencies. Deterministic seeded state.
 */

import {
  ACTION_CONCEPT_LEXICON,
  actionLabelRu,
  createInitialRzxState,
  evaluateRzxRaidOrConflictDeliberation,
  hashString,
  mutateRumorText,
  stepRzxCognition,
  stepRzxPartial,
  type RzxCoreAblationOptions,
  type RzxStimulus,
} from './rzx';
import {
  commitExecutionFeedback,
  encodeMemory,
  ingestCognitiveSignal,
  recordMemeApplication,
  requestNpcDirective,
  stepMemoryLifecycle,
  triggerEmergencyReflex,
  updateActiveExecutionTarget,
} from './brainCore';
import {
  ensureHesolState,
  reactivateEmotionalMemories,
  stepHesolEmotionalDynamics,
} from './hesolEmotions';
import {
  createInitialSearchTelemetry,
  stepIntentSearch,
} from './intentSearch';
import {
  createInitialIntegratedBehaviorState,
  ensureIntegratedBehaviorState,
  evaluatePhysiologyCapabilities,
  evaluateViolenceMotivation,
  initiateWeaponSearchForIntent,
  resolveDirectionalStrike,
  stepPhysiologyAndCollisions,
} from './physiologyCombat';
import { stepSocialNetworkAndDialogue } from './socialNetworkDialogue';
import { ensureCoEvolutionTelemetry, getActiveCoEvolutionProfile } from './rzxCoEvolution';
import {
  broadcastRzxEvent,
  computeAdaptiveFullInterval,
  computeNpcBehaviorState,
  createEmptySubsystemTiming,
  createInitialFrequencyLabState,
  enqueueRzxEvent,
  ensureFrequencyLabState,
  ensureSubjectCardScheduler,
  ensureSubjectScheduler,
  nowMs,
  recordTelemetrySample,
} from './frequencyLab';
import {
  distanceToRiver,
  riverCenterZ,
  riverHalfWidth,
  roadLength,
  samplePolyline,
  terrainHeightAt,
  terrainSlope,
  WATER_LEVEL,
} from './terrain';
import {
  createInitialGovernanceState,
  getActiveDecreeModifiersForHub,
  seedInitialGuardsAndKnowledge,
  stepGovernanceSystem,
} from './governance';
import { createInitialAdvisorState, stepAdvisorSystem } from './advisor';
import {
  buildFactionIdentity,
  CASTLE_NAMES_BY_SPECIES,
  closeOathCulturalChannel,
  createEmptyRemainsPool,
  createInitialCulturalProfile,
  createInitialOrgProfile,
  createSubjectBiologyState,
  getEffectiveCombatStats,
  getEffectiveSpeciesFoodMult,
  getEffectiveSpeedMult,
  placeFactionCastles,
  recordSubjectDeathForUndead,
  registerOathCulturalChannel,
  resolveOpponentSpecies,
  resolvePlayerSpecies,
  SPECIES_BIOLOGY,
  SPECIES_NAMES_POOL,
  stepCulturalTransmissionAndResistance,
  stepOrganizationalTransformation,
  stepSpeciesBiology,
} from './multifaction';
import {
  attemptReanimation,
  calculateDynamicExpeditionRange,
  canAcceptMissionWithinBudget,
  checkDuplicateOrMergeMission,
  computeRouteKey,
  deliverNpcIntelToFaction,
  ensureFactionEcologyState,
  evaluateSettlementEcologySupport,
  stepOrcCorpseAndPreyEcology,
  performCorpseAction,
  recordBattlefieldCasualty,
  recordNpcDirectObservation,
  registerCorpseFromDeath,
  registerNecromanticInterestFromKnowledge,
  resolveSettlementCaptureOrDestroy,
  stepBattleChallenges,
  stepCorpseEcology,
  stepKnowledgePropagation,
  stepTerritorialDegradation,
} from './factionEcology';
import { ensureBoosterEntities, stepAllBoosterEntities } from './worldEntities';
import { ensureSpeciesHostilityState, stepSpeciesHostility } from './speciesHostility';
import { ensureWorldEcologyState, extractHubResourcesFromEcology, stepWorldEcology } from './worldEcology';
import {
  boostFieldsFromBumperWeather,
  createPhysicalTaskForNpc,
  ensurePhysicalEconomy,
  getOrInitFoodProcessing,
  isLegacyResourceEconomyEnabled,
  isPhysicalEconomyEnabled,
  resolveWorldGenParams,
  seedPhysicalEconomy,
  stepPhysicalEconomy,
  stepPhysicalFoodProcessing,
} from './physicalEconomy';
import {
  ensureSettlementEconomy,
  getEquippedCombatBonuses,
  isLegacyWeaponBonusEnabled,
  stepSettlementEconomy,
  wearEquippedGear,
} from './settlementEconomy';
import {
  ensureNpcSurvivalProfile,
  ensureSurvivalState,
  isSurvivalAutonomyEnabled,
  planExpeditionLogistics,
  recordDeathDiagnostic,
  registerExpeditionLogisticsReport,
  resolveBalancedCombatExchange,
  stepExpeditionLogistics,
  stepNpcSurvivalMetabolism,
  SURVIVAL_RATES,
} from './survivalAndCombat';
import {
  ensureWorldAutonomyState,
  removeCentralStartingHub,
  stepWorldAutonomyRework,
} from './worldAutonomyRework';
import {
  dropAllNpcCargoOnDeath,
  ensureCargoOwnershipState,
  finalizeNpcDeathCleanup,
  stepPhysicalCargoAndOwnership,
} from './physicalCargoAndOwnership';
import {
  ensurePoliticsAndArmiesState,
  registerDiscoveredHubForSettlement,
  stepPoliticsAndArmies,
} from './politicsAndArmies';
import {
  emitSemanticMessage,
  ensureRelationalCommState,
  stepRelationalCommunication,
} from './relationalCommunication';
import {
  ensureEraState,
  stepEraIntegration,
} from './eraIntegration';
import {
  applyLocalizedCombatInjury,
  ensureCivilizationState,
  ensureNpcAgeProfile,
  stepCivilizationReconstruction,
} from './civilizationReconstruction';
import { PLAYABLE_WORLD_HALF } from './terrain';
import {
  RESONANT_TOKEN_IDS,
  type AblationConfig,
  type ActiveSkirmish,
  type AsymmetricRelation,
  type CausalEvent,
  type CombatKind,
  type DiplomaticStance,
  type EmergentCluster,
  type EmergentFaction,
  type EmergentNorm,
  type EmergentTreaty,
  type Expedition,
  type ExpeditionMissionType,
  type ExpeditionTier,
  type FieldBeacon,
  type HubRelation,
  type Mandate,
  type MarketFair,
  type MaterialBundle,
  type MemoryTrace,
  type PendingEnvoy,
  type PendingRoadRepair,
  type RiverBarge,
  type RoadSegment,
  type Season,
  type SettlementHub,
  type SilhouetteVariant,
  type Subject,
  type SupplyCart,
  type Vec2,
  type WeatherKind,
  type WorldEvent,
  type WorldEventKind,
  type WorldMetrics,
  type WorldState,
  type WorldGenConfig,
  type SpeciesId,
} from './types';
import {
  bumpHubContextVersion,
  ensurePoliticalEscalationState,
  getOrCreateLeaderRelation,
  recordConflictOrigin,
  stepPoliticalEscalation,
  type ConflictOriginCategory,
} from './politicalEscalation';
import { ensureSocialEpistemicsState, stepSocialEpistemicsJustice } from './socialEpistemicsJustice';
import { ensurePredictiveState, getLatestPredictiveAdjustments, stepPredictiveCognition } from './predictiveCognition';
import { ensureConstructionSkillsState, stepConstructionAndSkills } from './programmableSkills';
import {
  ensureMaterialCultureState,
  evaluatePriceForObserver,
  proposeTradeOffer,
  respondToTradeOffer,
  stepMaterialCulture,
} from './materialCulture';
import {
  buildSpatialPerceptionField,
  completeActiveTaskAndMaybeResume,
  computeNpcPackWeight,
  computePredictiveMovementProfile,
  emitSocialPredictiveSignal,
  ensurePredictiveIntegrationState,
  evaluateNeedAcquisitionStrategy,
  evaluatePredictiveMotivation,
  getPredictiveIntegrationConfig,
  perceiveSocialPredictiveSignals,
  recordPerceivedEntity,
  reportEntityLocationViaSpeech,
  stepPerceptionDecay,
  transitionNpcTask,
} from './rzxPredictiveMotivation';

export const SAVE_STORAGE_KEY = 'rzx-world-save-v3';
const MAX_MEMORIES = 28;
const MAX_CAUSAL_LOG = 120;
const HEARING_RADIUS = 16;
const VISION_DAY_RADIUS = 56;
const VISION_NIGHT_RADIUS = 24;
const FULL_LOD_RADIUS = 54;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

export function formatSimTime(day: number, hourOfDay: number): string {
  const h = Math.floor(hourOfDay) % 24;
  const m = Math.floor((hourOfDay - Math.floor(hourOfDay)) * 60);
  return `День ${day}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function seasonLabelRu(season: Season): string {
  const map: Record<Season, string> = {
    spring: 'Весна',
    summer: 'Лето',
    autumn: 'Осень',
    winter: 'Зима',
  };
  return map[season] ?? 'Весна';
}

export function weatherLabelRu(weather: WeatherKind): string {
  const map: Record<WeatherKind, string> = {
    'clear-mist': 'тихий туман',
    'heavy-fog': 'густая мгла',
    overcast: 'пасмурно',
    'amber-dusk': 'янтарные сумерки',
    rain: 'дождь',
    snow: 'снегопад',
  };
  return map[weather] ?? weather;
}

export function hubRelationKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function updateHubRelation(
  state: WorldState,
  hubA: string,
  hubB: string,
  trustDelta: number,
  frictionDelta: number,
  deliveryInc = 0,
): HubRelation {
  const key = hubRelationKey(hubA, hubB);
  const existing: HubRelation = state.hubRelations[key] ?? {
    key,
    hubA: hubA < hubB ? hubA : hubB,
    hubB: hubA < hubB ? hubB : hubA,
    trust: 0.5,
    friction: 0.2,
    deliveries: 0,
    embargo: false,
    lastUpdatedTick: state.tick,
  };
  const prevEmbargo = existing.embargo;
  existing.trust = clamp01(existing.trust + trustDelta);
  existing.friction = clamp01(existing.friction + frictionDelta);
  existing.deliveries += deliveryInc;
  existing.lastUpdatedTick = state.tick;

  if (!existing.embargo && existing.friction >= 0.65) {
    existing.embargo = true;
    const nameA = getHubById(state, existing.hubA)?.name ?? existing.hubA;
    const nameB = getHubById(state, existing.hubB)?.name ?? existing.hubB;
    pushCausal(state, {
      kind: 'conflict',
      actorIds: [],
      location: { x: 0, z: 0 },
      causeIds: [],
      objectiveSummary: `Торговый разрыв: «${nameA}» и «${nameB}» приостановили обмен обозами из-за трений.`,
      perceivedSummary: 'Возницы не загружают грузы в сторону недружественного узла.',
      mechanism: 'Эмерджентная дипломатия поселений (порог трений 0.65)',
    });
  } else if (existing.embargo && existing.friction <= 0.42 && prevEmbargo) {
    existing.embargo = false;
  }

  state.hubRelations[key] = existing;
  return existing;
}

export function exportChronicleJson(state: WorldState): string {
  const metrics = computeWorldMetrics(state);
  return JSON.stringify(
    {
      world: 'RZX WORLD',
      exportedAt: new Date().toISOString(),
      seed: state.seed,
      day: state.day,
      hourOfDay: Number(state.hourOfDay.toFixed(2)),
      season: state.season,
      weather: state.weather,
      metrics,
      hubs: state.hubs.map((h) => ({
        id: h.id,
        name: h.name,
        kind: h.kind,
        isEmergent: Boolean(h.isEmergent),
        stores: h.stores,
      })),
      hubRelations: Object.values(state.hubRelations),
      expeditions: state.expeditions,
      norms: state.norms ?? [],
      roads: state.roads.map((r) => ({ id: r.id, from: r.fromHubId, to: r.toHubId, blocked: r.blocked, wear: Number(r.wear.toFixed(2)), isDynamic: Boolean(r.isDynamic) })),
      clusters: state.clusters.map((c) => ({ label: c.label, members: c.memberIds.length, cohesion: c.cohesion })),
      chronicle: state.causalLog,
    },
    null,
    2,
  );
}

export function createInitialWorld(seed = 20261221, genConfig?: WorldGenConfig): WorldState {
  const rng = mulberry32(seed);
  let nextId = 1;
  const uid = (prefix: string): string => `${prefix}-${nextId++}`;
  const playerSpecies: SpeciesId = resolvePlayerSpecies(genConfig, seed);

  const hubs: SettlementHub[] = [
    {
      id: 'castle-central',
      name: 'Цитадель Ольха',
      kind: 'keep',
      pos: { x: 0, z: 0 },
      radius: 14,
      stores: { grain: 82, timber: 64, stone: 90, water: 120, tools: 18 },
      productionRate: { water: 0.4 },
      shelterLevel: 0.92,
      beaconLit: true,
      beaconFuel: 0.88,
      constructionProgress: 0.72,
      scaffoldingActive: true,
      description: 'Центральный каменный замок с дозорной башней, двором и складами снабжения.',
      workshopLevel: 0.9,
      beaconAlert: 0,
    },
    {
      id: 'hamlet-north',
      name: 'Поляна Севера',
      kind: 'hamlet',
      pos: { x: -24, z: -42 },
      radius: 11,
      stores: { grain: 96, timber: 28, stone: 12, water: 70, tools: 7 },
      productionRate: { grain: 0.55, water: 0.25 },
      shelterLevel: 0.65,
      beaconLit: false,
      beaconFuel: 0.45,
      constructionProgress: 0.45,
      scaffoldingActive: false,
      description: 'Зерновые поля, амбар, огороженные загоны и малая мельница у северной дороги.',
    },
    {
      id: 'waystation-east',
      name: 'Восточная Застава',
      kind: 'waystation',
      pos: { x: 40, z: -18 },
      radius: 10,
      stores: { grain: 44, timber: 38, stone: 24, water: 52, tools: 10 },
      productionRate: { water: 0.15 },
      shelterLevel: 0.58,
      beaconLit: true,
      beaconFuel: 0.76,
      constructionProgress: 0.52,
      scaffoldingActive: true,
      description: 'Перекрёсток обозов с сигнальной вышкой, факелом и межевыми камнями.',
    },
    {
      id: 'timber-south',
      name: 'Лесной Починок',
      kind: 'timber-camp',
      pos: { x: -24, z: 36 },
      radius: 10,
      stores: { grain: 36, timber: 88, stone: 22, water: 64, tools: 9 },
      productionRate: { timber: 0.48 },
      shelterLevel: 0.52,
      beaconLit: false,
      beaconFuel: 0.5,
      constructionProgress: 0.38,
      scaffoldingActive: true,
      description: 'Фахверковые избы, штабеля брёвен, строительные леса и подъёмный кран.',
    },
    {
      id: 'quarry-west',
      name: 'Западный Карьер',
      kind: 'quarry',
      pos: { x: -58, z: -10 },
      radius: 10,
      stores: { grain: 26, timber: 22, stone: 104, water: 36, tools: 11 },
      productionRate: { stone: 0.42 },
      shelterLevel: 0.4,
      beaconLit: false,
      beaconFuel: 0.35,
      constructionProgress: 0.3,
      scaffoldingActive: false,
      description: 'Ступенчатые уступы скалы, тёсаные блоки и телега для перевозки камня.',
    },
    {
      id: 'rival-keep',
      name: 'Северный Бастион',
      kind: 'rival-keep',
      pos: { x: 64, z: -64 },
      radius: 12,
      stores: { grain: 68, timber: 52, stone: 84, water: 80, tools: 14 },
      productionRate: { grain: 0.25, stone: 0.2 },
      shelterLevel: 0.88,
      beaconLit: true,
      beaconFuel: 0.92,
      constructionProgress: 0.85,
      scaffoldingActive: false,
      description: 'Дальнее укрепление на гребне за туманом. Сохраняет собственную автономию.',
    },
    {
      id: 'river-crossing',
      name: 'Речная Переправа',
      kind: 'crossing',
      pos: { x: 18, z: -30 },
      radius: 10,
      stores: { grain: 38, timber: 46, stone: 30, water: 140, tools: 8 },
      productionRate: { water: 0.65, grain: 0.14 },
      shelterLevel: 0.56,
      beaconLit: true,
      beaconFuel: 0.72,
      constructionProgress: 0.58,
      scaffoldingActive: true,
      description: 'Деревянный мост через реку долины, пристань для тюков и пост наблюдения за бродом.',
    },
    {
      id: 'deep-woods',
      name: 'Дальний Лес',
      kind: 'timber-camp',
      pos: { x: -46, z: 32 },
      radius: 10,
      stores: { grain: 28, timber: 96, stone: 18, water: 58, tools: 9 },
      productionRate: { timber: 0.52, grain: 0.12 },
      shelterLevel: 0.48,
      beaconLit: false,
      beaconFuel: 0.4,
      constructionProgress: 0.42,
      scaffoldingActive: true,
      description: 'Отдалённое лесосечное поселение на юго-западном склоне у границы тумана.',
    },
  ];

  const roads: RoadSegment[] = [
    {
      id: 'road-castle-north',
      fromHubId: 'castle-central',
      toHubId: 'hamlet-north',
      waypoints: [
        { x: -3, z: -12 },
        { x: -9, z: -22 },
        { x: -16, z: -31 },
        { x: -22, z: -40 },
      ],
      blocked: false,
      wear: 0.55,
    },
    {
      id: 'road-castle-east',
      fromHubId: 'castle-central',
      toHubId: 'waystation-east',
      waypoints: [
        { x: 12, z: -3 },
        { x: 21, z: -8 },
        { x: 30, z: -13 },
        { x: 39, z: -17 },
      ],
      blocked: false,
      wear: 0.72,
    },
    {
      id: 'road-castle-south',
      fromHubId: 'castle-central',
      toHubId: 'timber-south',
      waypoints: [
        { x: -2, z: 12 },
        { x: -10, z: 20 },
        { x: -18, z: 28 },
        { x: -23, z: 34 },
      ],
      blocked: false,
      wear: 0.48,
    },
    {
      id: 'road-castle-west',
      fromHubId: 'castle-central',
      toHubId: 'quarry-west',
      waypoints: [
        { x: -13, z: -1 },
        { x: -27, z: -4 },
        { x: -42, z: -7 },
        { x: -55, z: -10 },
      ],
      blocked: false,
      wear: 0.4,
    },
    {
      id: 'road-east-rival',
      fromHubId: 'waystation-east',
      toHubId: 'rival-keep',
      waypoints: [
        { x: 43, z: -25 },
        { x: 49, z: -38 },
        { x: 56, z: -50 },
        { x: 62, z: -60 },
      ],
      blocked: false,
      wear: 0.35,
    },
    {
      id: 'road-north-east',
      fromHubId: 'hamlet-north',
      toHubId: 'waystation-east',
      waypoints: [
        { x: -14, z: -39 },
        { x: 4, z: -33 },
        { x: 21, z: -26 },
        { x: 36, z: -19 },
      ],
      blocked: false,
      wear: 0.3,
    },
    {
      id: 'road-castle-crossing',
      fromHubId: 'castle-central',
      toHubId: 'river-crossing',
      waypoints: [
        { x: 4, z: -11 },
        { x: 9, z: -18 },
        { x: 14, z: -24 },
        { x: 18, z: -29 },
      ],
      blocked: false,
      wear: 0.64,
    },
    {
      id: 'road-crossing-rival',
      fromHubId: 'river-crossing',
      toHubId: 'rival-keep',
      waypoints: [
        { x: 22, z: -34 },
        { x: 34, z: -44 },
        { x: 48, z: -54 },
        { x: 60, z: -61 },
      ],
      blocked: false,
      wear: 0.42,
    },
    {
      id: 'road-south-woods',
      fromHubId: 'timber-south',
      toHubId: 'deep-woods',
      waypoints: [
        { x: -29, z: 36 },
        { x: -35, z: 35 },
        { x: -41, z: 33 },
        { x: -45, z: 32 },
      ],
      blocked: false,
      wear: 0.38,
    },
  ];

  // Names and starting silhouette descriptors (visual attire, NOT rigid class locks)
  const roster: Array<{
    name: string;
    hubId: string;
    silhouette: SilhouetteVariant;
    vocab: Subject['rzx']['leftChannel']['vocabStyle'];
    initialExp: Record<string, number>;
    offset: Vec2;
  }> = [
    { name: 'Алесь', hubId: 'castle-central', silhouette: 'advisor', vocab: 'metaphorical', initialExp: { observe: 0.65, converse: 0.72 }, offset: { x: 4, z: 6 } },
    { name: 'Мирон', hubId: 'castle-central', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.78, build: 0.35 }, offset: { x: 6, z: -5 } },
    { name: 'Ярослав', hubId: 'castle-central', silhouette: 'courier', vocab: 'observant', initialExp: { deliver: 0.8, haul: 0.4 }, offset: { x: 1, z: 11 } },
    { name: 'Варвара', hubId: 'castle-central', silhouette: 'scout', vocab: 'observant', initialExp: { observe: 0.75, forage: 0.45 }, offset: { x: -6, z: 7 } },
    { name: 'Тимофей', hubId: 'castle-central', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { haul: 0.7, build: 0.42 }, offset: { x: -7, z: -4 } },
    { name: 'Евдокия', hubId: 'hamlet-north', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { forage: 0.76, converse: 0.48 }, offset: { x: -4, z: 3 } },
    { name: 'Семён', hubId: 'hamlet-north', silhouette: 'traveler', vocab: 'terse', initialExp: { forage: 0.68, haul: 0.62 }, offset: { x: 5, z: -2 } },
    { name: 'Настя', hubId: 'hamlet-north', silhouette: 'courier', vocab: 'hesitant', initialExp: { deliver: 0.52, forage: 0.54 }, offset: { x: 2, z: 6 } },
    { name: 'Григорий', hubId: 'hamlet-north', silhouette: 'advisor', vocab: 'metaphorical', initialExp: { observe: 0.58, forage: 0.44 }, offset: { x: -6, z: -5 } },
    { name: 'Олег', hubId: 'waystation-east', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.74, observe: 0.56 }, offset: { x: 3, z: -4 } },
    { name: 'Рада', hubId: 'waystation-east', silhouette: 'scout', vocab: 'observant', initialExp: { observe: 0.82, deliver: 0.48 }, offset: { x: -5, z: 4 } },
    { name: 'Захар', hubId: 'waystation-east', silhouette: 'courier', vocab: 'pragmatic', initialExp: { deliver: 0.76, haul: 0.5 }, offset: { x: 4, z: 5 } },
    { name: 'Макар', hubId: 'timber-south', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { build: 0.82, haul: 0.56 }, offset: { x: -3, z: -4 } },
    { name: 'Любава', hubId: 'timber-south', silhouette: 'scout', vocab: 'metaphorical', initialExp: { forage: 0.6, build: 0.52 }, offset: { x: 5, z: 2 } },
    { name: 'Демид', hubId: 'timber-south', silhouette: 'traveler', vocab: 'terse', initialExp: { build: 0.7, haul: 0.64 }, offset: { x: -5, z: 5 } },
    { name: 'Клим', hubId: 'quarry-west', silhouette: 'guard', vocab: 'terse', initialExp: { haul: 0.66, build: 0.62 }, offset: { x: 3, z: -3 } },
    { name: 'Ульяна', hubId: 'quarry-west', silhouette: 'scout', vocab: 'hesitant', initialExp: { observe: 0.54, haul: 0.45 }, offset: { x: -4, z: 4 } },
    { name: 'Борис', hubId: 'rival-keep', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.8, observe: 0.55 }, offset: { x: -4, z: 3 } },
    { name: 'Станислава', hubId: 'rival-keep', silhouette: 'advisor', vocab: 'metaphorical', initialExp: { converse: 0.7, observe: 0.64 }, offset: { x: 4, z: -2 } },
    { name: 'Фёдор', hubId: 'rival-keep', silhouette: 'courier', vocab: 'observant', initialExp: { deliver: 0.74, patrol: 0.4 }, offset: { x: 2, z: 5 } },
    // Scaled regional inhabitants (24 additional distinct individuals -> 44 total)
    { name: 'Святослав', hubId: 'river-crossing', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.76, haul: 0.5 }, offset: { x: -4, z: -2 } },
    { name: 'Марфа', hubId: 'river-crossing', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { haul: 0.72, forage: 0.55 }, offset: { x: 3, z: 3 } },
    { name: 'Никита', hubId: 'river-crossing', silhouette: 'courier', vocab: 'observant', initialExp: { deliver: 0.78, observe: 0.52 }, offset: { x: 2, z: -4 } },
    { name: 'Зоя', hubId: 'river-crossing', silhouette: 'scout', vocab: 'metaphorical', initialExp: { observe: 0.74, converse: 0.6 }, offset: { x: -3, z: 4 } },
    { name: 'Егор', hubId: 'deep-woods', silhouette: 'traveler', vocab: 'terse', initialExp: { build: 0.8, haul: 0.6 }, offset: { x: -4, z: 2 } },
    { name: 'Пелагея', hubId: 'deep-woods', silhouette: 'scout', vocab: 'hesitant', initialExp: { forage: 0.7, observe: 0.5 }, offset: { x: 4, z: -2 } },
    { name: 'Иван', hubId: 'deep-woods', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { build: 0.74, forage: 0.48 }, offset: { x: 1, z: 4 } },
    { name: 'Вера', hubId: 'deep-woods', silhouette: 'advisor', vocab: 'metaphorical', initialExp: { converse: 0.68, observe: 0.62 }, offset: { x: -2, z: -4 } },
    { name: 'Платон', hubId: 'castle-central', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { build: 0.65, haul: 0.68 }, offset: { x: 8, z: 2 } },
    { name: 'Арина', hubId: 'castle-central', silhouette: 'scout', vocab: 'observant', initialExp: { observe: 0.72, deliver: 0.46 }, offset: { x: -8, z: 3 } },
    { name: 'Даниил', hubId: 'castle-central', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.72, build: 0.44 }, offset: { x: 3, z: -8 } },
    { name: 'Глафира', hubId: 'hamlet-north', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { forage: 0.82, converse: 0.5 }, offset: { x: -7, z: -2 } },
    { name: 'Прохор', hubId: 'hamlet-north', silhouette: 'traveler', vocab: 'terse', initialExp: { forage: 0.74, haul: 0.58 }, offset: { x: 6, z: 3 } },
    { name: 'Таисия', hubId: 'hamlet-north', silhouette: 'advisor', vocab: 'hesitant', initialExp: { observe: 0.55, converse: 0.62 }, offset: { x: -1, z: -7 } },
    { name: 'Савва', hubId: 'waystation-east', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { haul: 0.76, build: 0.42 }, offset: { x: -6, z: -3 } },
    { name: 'Ксения', hubId: 'waystation-east', silhouette: 'courier', vocab: 'observant', initialExp: { deliver: 0.82, observe: 0.48 }, offset: { x: 6, z: -1 } },
    { name: 'Ефим', hubId: 'timber-south', silhouette: 'traveler', vocab: 'terse', initialExp: { build: 0.78, haul: 0.58 }, offset: { x: 2, z: -6 } },
    { name: 'Софья', hubId: 'timber-south', silhouette: 'scout', vocab: 'metaphorical', initialExp: { forage: 0.64, converse: 0.54 }, offset: { x: -6, z: -1 } },
    { name: 'Тарас', hubId: 'quarry-west', silhouette: 'traveler', vocab: 'terse', initialExp: { haul: 0.78, build: 0.64 }, offset: { x: 6, z: 2 } },
    { name: 'Меланья', hubId: 'quarry-west', silhouette: 'advisor', vocab: 'hesitant', initialExp: { observe: 0.6, converse: 0.52 }, offset: { x: -2, z: -6 } },
    { name: 'Всеволод', hubId: 'rival-keep', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.84, haul: 0.42 }, offset: { x: -6, z: -2 } },
    { name: 'Злата', hubId: 'rival-keep', silhouette: 'scout', vocab: 'observant', initialExp: { observe: 0.8, deliver: 0.52 }, offset: { x: 6, z: 2 } },
    { name: 'Лука', hubId: 'rival-keep', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { build: 0.66, forage: 0.5 }, offset: { x: -1, z: 7 } },
    { name: 'Ольга', hubId: 'castle-central', silhouette: 'advisor', vocab: 'metaphorical', initialExp: { converse: 0.78, observe: 0.66 }, offset: { x: -4, z: -8 } },
    // Frontier & regional scaling (+12 inhabitants -> 56 starting)
    { name: 'Илья', hubId: 'castle-central', silhouette: 'scout', vocab: 'observant', initialExp: { observe: 0.72, deliver: 0.56 }, offset: { x: 8, z: -6 } },
    { name: 'Марьяна', hubId: 'hamlet-north', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { forage: 0.8, build: 0.4 }, offset: { x: -3, z: 8 } },
    { name: 'Корней', hubId: 'hamlet-north', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.7, haul: 0.55 }, offset: { x: 8, z: -4 } },
    { name: 'Устинья', hubId: 'waystation-east', silhouette: 'advisor', vocab: 'metaphorical', initialExp: { converse: 0.74, observe: 0.62 }, offset: { x: -3, z: -7 } },
    { name: 'Родион', hubId: 'waystation-east', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { haul: 0.75, build: 0.48 }, offset: { x: 7, z: 4 } },
    { name: 'Анисья', hubId: 'timber-south', silhouette: 'courier', vocab: 'observant', initialExp: { deliver: 0.74, forage: 0.52 }, offset: { x: 6, z: -5 } },
    { name: 'Лавр', hubId: 'timber-south', silhouette: 'guard', vocab: 'terse', initialExp: { patrol: 0.72, build: 0.6 }, offset: { x: -8, z: 2 } },
    { name: 'Фёкла', hubId: 'quarry-west', silhouette: 'traveler', vocab: 'hesitant', initialExp: { haul: 0.7, forage: 0.46 }, offset: { x: -6, z: -2 } },
    { name: 'Мокей', hubId: 'quarry-west', silhouette: 'scout', vocab: 'observant', initialExp: { observe: 0.68, build: 0.54 }, offset: { x: 2, z: 6 } },
    { name: 'Добрыня', hubId: 'river-crossing', silhouette: 'traveler', vocab: 'pragmatic', initialExp: { haul: 0.82, build: 0.52 }, offset: { x: -6, z: 3 } },
    { name: 'Ефросинья', hubId: 'deep-woods', silhouette: 'scout', vocab: 'metaphorical', initialExp: { forage: 0.74, observe: 0.68 }, offset: { x: 6, z: 4 } },
    { name: 'Архип', hubId: 'rival-keep', silhouette: 'advisor', vocab: 'terse', initialExp: { converse: 0.64, patrol: 0.76 }, offset: { x: 5, z: -6 } },
  ];

  const subjects: Subject[] = roster.map((r, idx) => {
    const hub = hubs.find((h) => h.id === r.hubId)!;
    const id = `subj-${idx + 1}`;
    const rzx = createInitialRzxState(seed * 0.001 + idx * 13.7, r.vocab);
    const startMemory: MemoryTrace = {
      id: uid('mem'),
      tick: 0,
      channel: 'episodic',
      summary:
        r.hubId === 'rival-keep'
          ? 'У ворот бастиона утром видели дым восточного маяка.'
          : r.hubId === 'hamlet-north'
            ? 'Урожай собран под навес, но дорога размыта туманом.'
            : 'В долине стоит тихий туман, обозы выходят по расписанию.',
      sourceId: 'self',
      hopCount: 0,
      confidence: 0.86,
      emotionalCharge: r.hubId === 'rival-keep' ? -0.1 : 0.12,
      salience: 0.6,
      location: { x: hub.pos.x, z: hub.pos.z },
      mutated: false,
    };
    return {
      id,
      name: r.name,
      silhouette: r.silhouette,
      homeHubId: r.hubId,
      pos: { x: hub.pos.x + r.offset.x, z: hub.pos.z + r.offset.z },
      vel: { x: 0, z: 0 },
      heading: rng() * Math.PI * 2,
      speed: 2.3 + rng() * 0.7,
      targetHubId: r.hubId,
      targetPos: { x: hub.pos.x + (rng() - 0.5) * 14, z: hub.pos.z + (rng() - 0.5) * 14 },
      energy: 0.68 + rng() * 0.28,
      hydration: 0.72 + rng() * 0.25,
      fatigue: 0.08 + rng() * 0.22,
      warmth: 0.76 + rng() * 0.2,
      integrity: 0.9 + rng() * 0.1,
      alive: true,
      experience: { ...r.initialExp },
      pack: { grain: Math.floor(rng() * 4), timber: 0, stone: 0, water: 2, tools: r.silhouette === 'guard' || r.silhouette === 'advisor' ? 1 : 0 },
      carriedMessageIds: [],
      rzx,
      memories: [startMemory],
      relations: {},
      recentActions: ['observe'],
      gaitPhase: rng() * Math.PI * 2,
      dwellTimer: 0.5 + rng() * 2.5,
      lastConverseTick: -10,
      talkPulse: 0,
      observedTendency: describeTendency(r.initialExp),
      cognitionLod: 'full',
    };
  });

  // Seed asymmetric local relations between subjects sharing a hub (never omniscient)
  for (const a of subjects) {
    for (const b of subjects) {
      if (a.id === b.id) continue;
      const sameHub = a.homeHubId === b.homeHubId;
      if (sameHub || rng() < 0.16) {
        a.relations[b.id] = {
          targetId: b.id,
          familiarity: sameHub ? 0.55 + rng() * 0.3 : 0.15 + rng() * 0.2,
          trust: sameHub ? 0.45 + rng() * 0.38 : 0.22 + rng() * 0.28,
          reliance: sameHub ? 0.3 + rng() * 0.4 : 0.08 + rng() * 0.15,
          wariness: a.homeHubId === 'rival-keep' || b.homeHubId === 'rival-keep' ? 0.38 + rng() * 0.3 : 0.06 + rng() * 0.18,
          obligation: (rng() - 0.5) * 0.3,
          sharedEvents: sameHub ? 2 + Math.floor(rng() * 4) : 0,
          lastInteractionTick: 0,
        };
      }
    }
  }

  const carts: SupplyCart[] = [
    createCart('cart-1', 'Хлебный обоз', 'hamlet-north', 'castle-central', roads[0], { grain: 14, timber: 0, stone: 0, water: 4, tools: 0 }, 0.36, 'subj-7'),
    createCart('cart-2', 'Повозка заставы', 'castle-central', 'waystation-east', roads[1], { grain: 8, timber: 6, stone: 0, water: 4, tools: 1 }, 0.52, 'subj-12'),
    createCart('cart-3', 'Лесная телега', 'timber-south', 'castle-central', roads[2], { grain: 0, timber: 16, stone: 0, water: 2, tools: 0 }, 0.28, 'subj-15'),
    createCart('cart-4', 'Каменный воз', 'quarry-west', 'castle-central', roads[3], { grain: 0, timber: 0, stone: 14, water: 2, tools: 1 }, 0.61, 'subj-16'),
    createCart('cart-5', 'Мостовой обоз', 'river-crossing', 'castle-central', roads[6], { grain: 6, timber: 4, stone: 4, water: 6, tools: 0 }, 0.44, 'subj-22'),
    createCart('cart-6', 'Дальний лесовоз', 'deep-woods', 'timber-south', roads[8], { grain: 0, timber: 18, stone: 0, water: 2, tools: 1 }, 0.55, 'subj-25'),
  ];

  const barges: RiverBarge[] = [
    {
      id: 'barge-1',
      name: 'Речной плот',
      x: 10,
      minX: -12,
      maxX: 34,
      direction: 1,
      speed: 2.1,
      cargo: { grain: 8, timber: 10, stone: 0, water: 4, tools: 0 },
      fromHubId: 'river-crossing',
      toHubId: 'waystation-east',
      captainId: 'subj-23',
      status: 'moving',
      ownerFactionId: 'faction-player',
    },
    {
      id: 'barge-2',
      name: 'Баржа зерна',
      x: -24,
      minX: -48,
      maxX: 8,
      direction: 1,
      speed: 1.75,
      cargo: { grain: 12, timber: 0, stone: 4, water: 4, tools: 0 },
      fromHubId: 'hamlet-north',
      toHubId: 'river-crossing',
      captainId: 'subj-19',
      status: 'moving',
      ownerFactionId: 'faction-player',
    },
    {
      id: 'barge-3',
      name: 'Дальний струг',
      x: 56,
      minX: 28,
      maxX: 112,
      direction: -1,
      speed: 2.3,
      cargo: { grain: 6, timber: 12, stone: 6, water: 4, tools: 1 },
      fromHubId: 'waystation-east',
      toHubId: 'rival-keep',
      captainId: 'subj-24',
      status: 'moving',
      ownerFactionId: 'faction-player',
    },
  ];

  const hubRelations: Record<string, HubRelation> = {};
  const seedPair = (a: string, b: string, trust: number, friction: number) => {
    const key = hubRelationKey(a, b);
    hubRelations[key] = {
      key,
      hubA: a < b ? a : b,
      hubB: a < b ? b : a,
      trust,
      friction,
      deliveries: 0,
      embargo: false,
      lastUpdatedTick: 0,
    };
  };
  seedPair('castle-central', 'hamlet-north', 0.72, 0.12);
  seedPair('castle-central', 'waystation-east', 0.64, 0.18);
  seedPair('castle-central', 'timber-south', 0.68, 0.14);
  seedPair('castle-central', 'quarry-west', 0.61, 0.2);
  seedPair('castle-central', 'river-crossing', 0.66, 0.16);
  seedPair('castle-central', 'rival-keep', 0.32, 0.44);
  seedPair('waystation-east', 'rival-keep', 0.38, 0.4);
  seedPair('river-crossing', 'rival-keep', 0.35, 0.46);
  seedPair('timber-south', 'deep-woods', 0.7, 0.1);

  const causalLog: CausalEvent[] = [
    {
      id: uid('ev'),
      tick: 0,
      day: 1,
      timeLabel: formatSimTime(1, 7.5),
      kind: 'environment',
      actorIds: [],
      location: { x: 0, z: 0 },
      causeIds: [],
      objectiveSummary: 'Утренний туман опустился в долину. Маяки Цитадели и Восточной Заставы зажжены.',
      perceivedSummary: 'С башни замка видна дорога к северному полю и дым над заставой.',
      mechanism: 'Инициализация физической среды и локальных полей видимости',
    },
  ];

  const ablation: AblationConfig = {
    rzxEnabled: true,
    memoryEnabled: true,
    infoLocalityEnabled: true,
    feedbackEnabled: true,
    grainScarcity: false,
    eastRoadBlocked: false,
    mistDensity: 0.72,
    timeSpeed: 1,
    manualHour: null,
    manualWeather: null,
    decreeSystemEnabled: true,
    decreeRzxEnabled: true,
    decreeHistoryFeedbackEnabled: true,
    decreeDistortionEnabled: true,
    advisorRzxEnabled: true,
    culturalSpreadEnabled: true,
    hybridizationEnabled: true,
    orgTransformEnabled: true,
    oathCultureEnabled: true,
    culturalResistanceEnabled: true,
    npcCardAcquisitionEnabled: true,
    culturalMemoryEnabled: true,
    physicalEconomyEnabled: true,
    legacyResourceEconomyEnabled: false,
    settlementEconomyEnabled: true,
    legacyWeaponBonusesEnabled: false,
    survivalAutonomyEnabled: true,
    worldAutonomyEnabled: true,
    autoBuildingEnabled: false,
    politicsAndArmiesEnabled: true,
    relationalCommunicationEnabled: true,
    eraIntegrationEnabled: true,
    hesolEnabled: true,
    ucolAoeEnabled: true,
    hesolCardInfluenceEnabled: true,
    hesolEmotionalMemoryEnabled: true,
    ucolAdaptiveVolumeEnabled: true,
    ucolAttentionGatingEnabled: true,
    ucolAcousticCompetitionEnabled: true,
    ucolSpeechRzxFeedbackEnabled: true,
    ucolNonverbalEnabled: true,
    intentSearchEnabled: true,
    integratedBehaviorEnabled: true,
  };

  const state: WorldState = {
    searchTelemetry: createInitialSearchTelemetry(),
    integratedBehavior: createInitialIntegratedBehaviorState(),
    seed,
    tick: 0,
    elapsedSeconds: 0,
    day: 1,
    hourOfDay: 7.5, // Golden misty morning from reference sheet!
    season: 'spring',
    weather: 'clear-mist',
    hubs,
    hubRelations,
    roads,
    subjects,
    carts,
    barges,
    mandates: [],
    expeditions: [],
    clusters: [],
    norms: [],
    treaties: [],
    factions: [],
    skirmishes: [],
    worldEvents: [],
    activeFairs: [],
    fieldBeacons: [],
    envoys: [],
    pendingRepairs: [],
    riverFloodLevel: 0,
    combatCasualties: 0,
    foodRaidsCount: 0,
    schismsCount: 0,
    cargoRaidsCount: 0,
    toolsCraftedCount: 0,
    beaconsTendedCount: 0,
    causalLog,
    ablation,
    player: {
      // Elevated castle watchtower vista facing east/south-east across courtyard, hamlet, river, beacon & distant keep
      pos: { x: -5.5, z: 13.8 },
      y: terrainHeightAt(0, 0) + 15.2,
      yaw: -0.62,
      pitch: -0.22,
      cameraPreset: 'tower',
    },
    nextId,
    baselineMetrics: null,
    autoStats: {
      expeditions: 0,
      beacons: 0,
      fairs: 0,
      repairs: 0,
      mediations: 0,
      roads: 0,
      fieldBeacons: 0,
      settlers: 0,
      crafts: 0,
      beaconTends: 0,
      aidRuns: 0,
    },
    governance: createInitialGovernanceState(seed),
    advisor: createInitialAdvisorState(seed),
    genConfig,
    playerSpecies,
    globalHybridPractices: [],
    culturalHistory: [],
    saveVersion: 4,
  };

  // Tag base valley hubs & subjects with species biology, cultural identity & org state
  for (const h of state.hubs) {
    const sp: SpeciesId = h.id === 'rival-keep' && !genConfig ? 'human' : playerSpecies;
    h.foundingSpecies = sp;
    h.orgProfile = createInitialOrgProfile(sp);
    h.remainsPool = createEmptyRemainsPool();
    h.hybridPractices = [];
    h.oathConsequences = [];
  }
  for (let idx = 0; idx < state.subjects.length; idx++) {
    const s = state.subjects[idx];
    const sp: SpeciesId = playerSpecies;
    s.species = sp;
    s.biology = createSubjectBiologyState(sp, seed + idx * 11.3);
    s.culture = createInitialCulturalProfile(sp, seed + idx * 7.9);
    s.speed = Number((s.speed * getEffectiveSpeedMult(s)).toFixed(2));
  }

  ensureInitialFactions(state);
  for (const f of state.factions) {
    const capHub = state.hubs.find((h) => h.id === (f.capitalHubId ?? f.hubIds[0]));
    const sp = f.id === 'faction-player' ? playerSpecies : (capHub?.foundingSpecies ?? 'human');
    f.primarySpecies = sp;
    if (!f.orgProfile) f.orgProfile = createInitialOrgProfile(sp);
  }
  const playerFaction = state.factions.find((f) => f.id === 'faction-player');
  if (playerFaction) {
    playerFaction.primarySpecies = playerSpecies;
    playerFaction.orgProfile = createInitialOrgProfile(playerSpecies);
    if (genConfig) {
      const idn = buildFactionIdentity(playerSpecies, 0);
      playerFaction.name = idn.name;
      playerFaction.color = idn.color;
      playerFaction.motto = idn.motto;
    }
  }

  // Multifaction New Game world generation: geography-aware non-center player castle + 0..8 autonomous opponent castles
  const resolvedGenParams = resolveWorldGenParams(genConfig);
  state.activeMapHalf = resolvedGenParams.activeMapHalf;
  if (genConfig) {
    const oppCount = Math.max(0, Math.min(8, Math.floor(genConfig.opponentCount)));
    const oppSpeciesList = resolveOpponentSpecies(playerSpecies, oppCount, genConfig.distributionMode, seed);
    const placements = placeFactionCastles(1 + oppCount, seed, false, Math.round(resolvedGenParams.activeMapHalf * 0.72));

    // If player castle is placed away from (0,0) (or symmetric non-central start is active), relocate keep hub
    const pSpot = placements[0];
    const noCentral = genConfig.noCentralStart !== false;
    let playerOutpostId: string | null = null;
    const keepHub = state.hubs.find((h) => h.id === 'castle-central');
    if (keepHub) {
      keepHub.name = CASTLE_NAMES_BY_SPECIES[playerSpecies][0];
      if (noCentral || oppCount > 0 || Math.hypot(pSpot.x, pSpot.z) > 40) {
        const dx = Math.hypot(pSpot.x, pSpot.z) < 60 && noCentral ? Math.round(resolvedGenParams.activeMapHalf * 0.42) : pSpot.x;
        const dz = Math.hypot(pSpot.x, pSpot.z) < 60 && noCentral ? Math.round(-resolvedGenParams.activeMapHalf * 0.28) : pSpot.z;
        playerOutpostId = `keep-player-${state.nextId++}`;
        const pBio = SPECIES_BIOLOGY[playerSpecies];
        const playerKeep: SettlementHub = {
          id: playerOutpostId,
          name: CASTLE_NAMES_BY_SPECIES[playerSpecies][0],
          kind: 'keep',
          pos: { x: dx, z: dz },
          radius: 14,
          stores: {
            grain: pBio.usesRegularHunger ? Math.round(92 * pBio.foodRateMult) : 34,
            timber: 78,
            stone: 94,
            water: 110,
            tools: 20,
          },
          productionRate: {
            grain: pBio.usesRegularHunger ? 0.55 * pBio.foodRateMult : 0.12,
            timber: 0.38,
            stone: 0.25,
            water: 0.35,
          },
          shelterLevel: 0.88,
          beaconLit: true,
          beaconFuel: 0.9,
          constructionProgress: 0.82,
          scaffoldingActive: false,
          description: `Стартовый замок вида «${pBio.nameRu}», размещённый с учётом географии мира.`,
          factionId: 'faction-player',
          workshopLevel: 0.8,
          beaconAlert: 0,
          isEmergent: true,
          foundedTick: 0,
          foundingSpecies: playerSpecies,
          orgProfile: createInitialOrgProfile(playerSpecies),
          remainsPool: createEmptyRemainsPool(),
          hybridPractices: [],
          oathConsequences: [],
        };
        state.hubs.push(playerKeep);
        if (playerFaction) {
          playerFaction.capitalHubId = playerOutpostId;
          playerFaction.hubIds.push(playerOutpostId);
        }
        // Spawn 6 founding residents of player's species at the non-center castle
        const pNames = SPECIES_NAMES_POOL[playerSpecies];
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          const sid = `subj-${state.nextId++}`;
          const subj: Subject = {
            id: sid,
            name: `${pNames[k % pNames.length]}`,
            silhouette: k === 0 ? 'advisor' : k === 1 ? 'guard' : k === 2 ? 'courier' : 'traveler',
            homeHubId: playerOutpostId,
            factionId: 'faction-player',
            loyalty: 0.8,
            aggression: 0.16,
            kills: 0,
            pos: { x: dx + Math.cos(ang) * 5.5, z: dz + Math.sin(ang) * 5.5 },
            vel: { x: 0, z: 0 },
            heading: ang,
            speed: Number((2.35 * pBio.speedMult).toFixed(2)),
            targetHubId: playerOutpostId,
            targetPos: { x: dx, z: dz },
            energy: 0.88,
            hydration: 0.9,
            fatigue: 0.06,
            warmth: 0.86,
            integrity: 1,
            alive: true,
            experience: { observe: 0.35, forage: 0.3 },
            pack: { grain: pBio.usesRegularHunger ? 3 : 0, timber: 1, stone: 1, water: 2, tools: 0 },
            carriedMessageIds: [],
            rzx: createInitialRzxState(seed + state.nextId * 9.7, k === 0 ? 'observant' : 'pragmatic'),
            memories: [],
            relations: {},
            recentActions: ['observe'],
            gaitPhase: k * 0.8,
            dwellTimer: 1.0,
            lastConverseTick: -10,
            talkPulse: 0.3,
            observedTendency: k === 1 ? 'охранник' : 'старожил',
            cognitionLod: 'full',
            species: playerSpecies,
            biology: createSubjectBiologyState(playerSpecies, seed + state.nextId),
            culture: createInitialCulturalProfile(playerSpecies, seed + state.nextId),
            decreeKnowledge: {},
            actionCooldowns: {},
            disobedienceScore: 0,
          };
          state.subjects.push(subj);
        }
        // Frame player camera onto their non-center castle overlooking the basin
        state.player.pos = { x: dx - 6, z: dz + 16 };
        state.player.y = terrainHeightAt(dx, dz) + 16;
      }
    }

    // Spawn 0..8 autonomous opponent faction castles
    for (let oi = 0; oi < oppSpeciesList.length; oi++) {
      const sp = oppSpeciesList[oi];
      const spot = placements[1 + oi];
      const bio = SPECIES_BIOLOGY[sp];
      const facId = `faction-ai-${oi + 1}-${sp}`;
      const hubId = `keep-ai-${oi + 1}-${sp}`;
      const idn = buildFactionIdentity(sp, oi + 1);
      const castleName = CASTLE_NAMES_BY_SPECIES[sp][oi % CASTLE_NAMES_BY_SPECIES[sp].length];

      const oppHub: SettlementHub = {
        id: hubId,
        name: `${castleName} ${oi + 1}`,
        kind: 'rival-keep',
        pos: { x: spot.x, z: spot.z },
        radius: 13,
        stores: {
          grain: bio.usesRegularHunger ? Math.round(78 * bio.foodRateMult) : 28,
          timber: 66,
          stone: 74,
          water: 86,
          tools: 14,
        },
        productionRate: {
          grain: bio.usesRegularHunger ? 0.42 * bio.foodRateMult : 0.1,
          timber: 0.34,
          stone: 0.24,
          water: 0.3,
        },
        shelterLevel: 0.8,
        beaconLit: true,
        beaconFuel: 0.85,
        constructionProgress: 0.72,
        scaffoldingActive: false,
        description: `Автономный замок фракции «${idn.name}» (${bio.nameRu}).`,
        factionId: facId,
        isEmergent: true,
        isFarRegion: Math.hypot(spot.x, spot.z) > 210,
        foundedTick: 0,
        foundingSpecies: sp,
        orgProfile: createInitialOrgProfile(sp),
        remainsPool: createEmptyRemainsPool(),
        hybridPractices: [],
        oathConsequences: [],
      };
      state.hubs.push(oppHub);

      const oppMemberIds: string[] = [];
      const names = SPECIES_NAMES_POOL[sp];
      for (let m = 0; m < 6; m++) {
        const ang = (m / 6) * Math.PI * 2 + oi * 0.4;
        const sid = `subj-${state.nextId++}`;
        const subj: Subject = {
          id: sid,
          name: names[(oi * 3 + m) % names.length],
          silhouette: m === 0 ? 'advisor' : m === 1 ? 'guard' : 'traveler',
          homeHubId: hubId,
          factionId: facId,
          loyalty: 0.72,
          aggression: sp === 'undead' ? 0.86 : sp === 'orc' ? 0.56 : sp === 'elf' ? 0.2 : 0.24,
          kills: 0,
          pos: { x: spot.x + Math.cos(ang) * 5, z: spot.z + Math.sin(ang) * 5 },
          vel: { x: 0, z: 0 },
          heading: ang,
          speed: Number((2.25 * bio.speedMult).toFixed(2)),
          targetHubId: hubId,
          targetPos: { x: spot.x, z: spot.z },
          energy: 0.86,
          hydration: 0.88,
          fatigue: 0.08,
          warmth: 0.82,
          integrity: 1,
          alive: true,
          experience: { observe: 0.3 },
          pack: { grain: bio.usesRegularHunger ? 2 : 0, timber: 1, stone: 0, water: 2, tools: 0 },
          carriedMessageIds: [],
          rzx: createInitialRzxState(seed + state.nextId * 13.1, m === 0 ? 'terse' : 'pragmatic'),
          memories: [],
          relations: {},
          recentActions: ['observe'],
          gaitPhase: m * 0.7,
          dwellTimer: 1.2,
          lastConverseTick: -10,
          talkPulse: 0.2,
          observedTendency: m === 1 ? 'охранник' : 'поселенец',
          cognitionLod: 'full',
          species: sp,
          biology: createSubjectBiologyState(sp, seed + state.nextId * 2.1),
          culture: createInitialCulturalProfile(sp, seed + state.nextId * 3.7),
          decreeKnowledge: {},
          actionCooldowns: {},
          disobedienceScore: 0,
        };
        state.subjects.push(subj);
        oppMemberIds.push(sid);
      }

      const oppFaction: EmergentFaction = {
        id: facId,
        name: `${idn.name} (${oi + 1})`,
        control: 'autonomous',
        color: idn.color,
        leaderId: oppMemberIds[0],
        capitalHubId: hubId,
        hubIds: [hubId],
        memberIds: oppMemberIds,
        aggression: sp === 'undead' ? 0.86 : sp === 'orc' ? 0.58 : sp === 'elf' ? 0.2 : 0.24,
        cohesion: oppHub.orgProfile!.cohesion,
        loyaltyToPlayer: 0.35,
        grainHeld: oppHub.stores.grain,
        kills: 0,
        formedTick: 0,
        motto: idn.motto,
        diplomacy: { 'faction-player': 'neutral' },
        vassalIds: [],
        primarySpecies: sp,
        orgProfile: oppHub.orgProfile,
      };
      state.factions.push(oppFaction);
      if (playerFaction) {
        if (!playerFaction.diplomacy) playerFaction.diplomacy = {};
        playerFaction.diplomacy[facId] = 'neutral';
      }
    }
    if (noCentral && playerOutpostId) {
      removeCentralStartingHub(state, playerOutpostId);
    }
  }

  ensureTransportCrew(state);
  electSettlementLeaders(state);
  seedInitialGuardsAndKnowledge(state);
  ensureBoosterEntities(state);
  ensureSpeciesHostilityState(state);
  ensureWorldEcologyState(state);
  seedPhysicalEconomy(state, genConfig);
  ensureSettlementEconomy(state);
  ensureSurvivalState(state);
  ensureWorldAutonomyState(state);
  ensurePoliticsAndArmiesState(state);
  ensureRelationalCommState(state);
  ensureEraState(state);
  stepCulturalTransmissionAndResistance(state);
  stepOrganizationalTransformation(state);
  state.clusters = discoverEmergentClusters(state);
  state.norms = discoverEmergentNorms(state);
  state.treaties = discoverEmergentTreaties(state);
  stepStateDiplomacy(state);
  syncFactionMetrics(state);
  state.baselineMetrics = computeWorldMetrics(state);
  return state;
}

function createCart(
  id: string,
  name: string,
  fromHubId: string,
  toHubId: string,
  road: RoadSegment,
  cargo: MaterialBundle,
  progress: number,
  driverId?: string,
): SupplyCart {
  const forwardOrder = road.fromHubId === fromHubId ? progress : 1 - progress;
  const sample = samplePolyline(road.waypoints, forwardOrder);
  return {
    id,
    name,
    fromHubId,
    toHubId,
    routeProgress: progress,
    direction: 1,
    pos: { ...sample.pos },
    heading: sample.heading,
    speed: 2.4,
    cargo,
    driverId,
    status: 'moving',
    wheelPhase: 0,
    waitTimer: 0,
  };
}

function describeTendency(exp: Record<string, number>): string {
  const entries = Object.entries(exp).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return 'наблюдатель';
  const labels: Record<string, string> = {
    forage: 'земледелие и сбор',
    'fell-timber': 'лесоповал и плотник',
    'quarry-stone': 'камнеломня',
    'draw-water': 'водовоз и колодец',
    'craft-tools': 'кузнечное ремесло',
    'tend-beacon': 'смотритель маяков',
    'repair-road': 'дорожный мастер',
    'escort-envoy': 'посольская служба',
    'pilot-transport': 'возница и кормчий',
    'trade-fair': 'торг и обмен',
    migrate: 'странник',
    haul: 'снабжение и обоз',
    build: 'плотницкий труд',
    observe: 'дозор и разведка',
    converse: 'связь и совет',
    deliver: 'доставка вестей',
    patrol: 'охрана рубежа',
  };
  return labels[entries[0][0]] ?? entries[0][0];
}

function pushCausal(state: WorldState, ev: Omit<CausalEvent, 'id' | 'tick' | 'day' | 'timeLabel'>): string {
  const id = `ev-${state.nextId++}`;
  // Infer genuine chronological parent links when caller passed empty causeIds
  let causeIds = ev.causeIds;
  if (causeIds.length === 0 && state.causalLog.length > 0) {
    const inferred: string[] = [];
    const actorSet = new Set(ev.actorIds);
    for (let i = state.causalLog.length - 1; i >= Math.max(0, state.causalLog.length - 48) && inferred.length < 3; i--) {
      const prev = state.causalLog[i];
      if (prev.tick > state.tick || state.tick - prev.tick > 180) continue;
      const sharedActor = ev.actorIds.length > 0 && prev.actorIds.some((aid) => actorSet.has(aid));
      const nearby =
        state.tick - prev.tick <= 90 &&
        Math.hypot(prev.location.x - ev.location.x, prev.location.z - ev.location.z) <= 65;
      if (sharedActor || nearby) {
        inferred.push(prev.id);
      }
    }
    causeIds = inferred;
  }
  const entry: CausalEvent = {
    ...ev,
    id,
    causeIds,
    tick: state.tick,
    day: state.day,
    timeLabel: formatSimTime(state.day, state.hourOfDay),
  };
  state.causalLog.push(entry);
  if (state.causalLog.length > MAX_CAUSAL_LOG) {
    state.causalLog.shift();
  }
  return id;
}

function pushMemory(subject: Subject, mem: Omit<MemoryTrace, 'id'>, memoryEnabled: boolean, idCounter: () => string): void {
  encodeMemory(subject, mem, memoryEnabled, idCounter);
}

export function getVisibilityRange(state: WorldState): number {
  const nightFactor = state.hourOfDay < 5.5 || state.hourOfDay > 20.5 ? 1 : state.hourOfDay < 7.5 || state.hourOfDay > 18 ? 0.45 : 0;
  const base = VISION_DAY_RADIUS * (1 - nightFactor) + VISION_NIGHT_RADIUS * nightFactor;
  const mistScale = Math.max(0.42, 1.25 - state.ablation.mistDensity * 0.42);
  return base * mistScale;
}

function getHubById(state: WorldState, id?: string): SettlementHub | undefined {
  return state.hubs.find((h) => h.id === id) ?? state.hubs[0];
}

function findRoadBetween(state: WorldState, a: string, b: string): RoadSegment | undefined {
  return state.roads.find(
    (r) => (r.fromHubId === a && r.toHubId === b) || (r.fromHubId === b && r.toHubId === a),
  );
}

/**
 * Dynamic cluster discovery based strictly on interaction frequency, shared events,
 * and spatial co-presence. No hardcoded factions or professions!
 */
export function discoverEmergentClusters(state: WorldState): EmergentCluster[] {
  const alive = state.subjects.filter((s) => s.alive);
  if (alive.length === 0) return [];

  const visited = new Set<string>();
  const clusters: EmergentCluster[] = [];

  for (const start of alive) {
    if (visited.has(start.id)) continue;
    const queue = [start.id];
    const group: Subject[] = [];
    visited.add(start.id);

    while (queue.length > 0) {
      const curId = queue.shift()!;
      const cur = alive.find((s) => s.id === curId);
      if (!cur) continue;
      group.push(cur);

      for (const other of alive) {
        if (visited.has(other.id)) continue;
        const d = dist2(cur.pos, other.pos);
        const rel = cur.relations[other.id];
        const edgeWeight =
          (d < 19 ? 0.45 : 0) +
          (rel ? rel.trust * 0.35 + Math.min(0.4, rel.sharedEvents * 0.08) : 0);
        if (edgeWeight >= 0.58) {
          visited.add(other.id);
          queue.push(other.id);
        }
      }
    }

    if (group.length >= 2) {
      const cx = group.reduce((a, s) => a + s.pos.x, 0) / group.length;
      const cz = group.reduce((a, s) => a + s.pos.z, 0) / group.length;
      let trustSum = 0;
      let pairs = 0;
      const conceptCounts: Record<string, number> = {};
      const actCounts: Record<string, number> = {};

      for (const a of group) {
        actCounts[a.rzx.sharedIntent.actionKind] = (actCounts[a.rzx.sharedIntent.actionKind] ?? 0) + 1;
        for (const c of a.rzx.leftChannel.activeConcepts) {
          conceptCounts[c] = (conceptCounts[c] ?? 0) + 1;
        }
        for (const b of group) {
          if (a.id === b.id) continue;
          trustSum += a.relations[b.id]?.trust ?? 0.3;
          pairs++;
        }
      }

      const cohesion = pairs > 0 ? clamp01(trustSum / pairs) : 0.4;
      const domAct = Object.entries(actCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'observe';
      const sharedConcepts = Object.entries(conceptCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k]) => k);

      const nearestHub = [...state.hubs].sort((a, b) => dist2(a.pos, { x: cx, z: cz }) - dist2(b.pos, { x: cx, z: cz }))[0];
      const kind: EmergentCluster['kind'] =
        group.length === 2
          ? 'solitary-pair'
          : domAct === 'haul' || domAct === 'deliver'
            ? 'convoy'
            : domAct === 'build' || domAct === 'forage'
              ? 'work-group'
              : domAct === 'converse' || domAct === 'observe'
                ? 'council'
                : 'circle';

      clusters.push({
        id: `cl-${nearestHub?.id ?? 'valley'}-${group[0].id}`,
        label: `Группа у «${nearestHub?.name ?? 'долины'}»`,
        memberIds: group.map((g) => g.id),
        center: { x: cx, z: cz },
        cohesion,
        dominantActivity: actionLabelRu(domAct as Subject['rzx']['sharedIntent']['actionKind']),
        sharedConcepts,
        formedTick: state.tick,
        kind,
      });
    }
  }

  return clusters;
}

/**
 * Discover emergent cultural norms per settlement purely from observed stores,
 * trade history, diplomatic friction, and beacon alerts.
 */
export function discoverEmergentNorms(state: WorldState): EmergentNorm[] {
  const norms: EmergentNorm[] = [];
  for (const hub of state.hubs) {
    const rels = Object.values(state.hubRelations ?? {}).filter((r) => r.hubA === hub.id || r.hubB === hub.id);
    const totalDeliv = rels.reduce((a, r) => a + r.deliveries, 0);
    const avgTrust = rels.length > 0 ? rels.reduce((a, r) => a + r.trust, 0) / rels.length : 0.5;
    const maxFriction = rels.length > 0 ? Math.max(...rels.map((r) => r.friction)) : 0;

    if (hub.stores.grain < 34 || state.ablation.grainScarcity) {
      norms.push({
        id: `norm-${hub.id}-hoarding`,
        hubId: hub.id,
        label: 'Бережливость запасов',
        kind: 'hoarding',
        strength: clamp01(1 - hub.stores.grain / 50),
        formedTick: state.tick,
        evidence: `зерно ${Math.round(hub.stores.grain)} ед.`,
      });
    }
    if ((hub.beaconAlert ?? 0) > 0.25 || maxFriction >= 0.44) {
      norms.push({
        id: `norm-${hub.id}-vigilance`,
        hubId: hub.id,
        label: 'Бдительный дозор',
        kind: 'vigilance',
        strength: clamp01(Math.max(hub.beaconAlert ?? 0, maxFriction)),
        formedTick: state.tick,
        evidence: `трение ${Math.round(maxFriction * 100)}%`,
      });
    }
    if (totalDeliv >= 2 || (avgTrust >= 0.65 && rels.length > 0)) {
      norms.push({
        id: `norm-${hub.id}-barter`,
        hubId: hub.id,
        label: 'Открытый обмен',
        kind: 'barter',
        strength: clamp01(avgTrust * 0.7 + Math.min(0.3, totalDeliv * 0.08)),
        formedTick: state.tick,
        evidence: `доставки ${totalDeliv}, дов. ${Math.round(avgTrust * 100)}%`,
      });
    }
    if (hub.stores.water >= 90 && avgTrust >= 0.6) {
      norms.push({
        id: `norm-${hub.id}-hospitality`,
        hubId: hub.id,
        label: 'Гостеприимство путникам',
        kind: 'hospitality',
        strength: clamp01(avgTrust * 0.85),
        formedTick: state.tick,
        evidence: `вода ${Math.round(hub.stores.water)} ед.`,
      });
    }
    const localResidents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (localResidents.length >= 4 && localResidents.some((s) => s.memories.length >= 3)) {
      norms.push({
        id: `norm-${hub.id}-mutual`,
        hubId: hub.id,
        label: 'Круговая взаимопомощь',
        kind: 'mutual-aid',
        strength: clamp01(localResidents.reduce((a, s) => a + s.energy, 0) / localResidents.length),
        formedTick: state.tick,
        evidence: `${localResidents.length} жит., общая память`,
      });
    }
  }
  return norms;
}

/**
 * Trigger an optical fire-and-smoke alert signal at a hub's beacon tower.
 * Deducts real timber fuel; nearby lit beacons within visual fog range relay the signal!
 */
export function triggerBeaconSignal(
  state: WorldState,
  hubId: string,
  reason = 'Тревога с вышки',
  actor: 'player' | 'autonomous' = 'player',
): boolean {
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) return false;
  if (actor === 'player' && !isHubPlayerControlled(state, hubId)) return false;
  if (hub.stores.timber < 3) return false;

  const keeper = state.subjects
    .filter((s) => s.alive && s.homeHubId === hub.id && !s.expeditionId)
    .sort((a, b) => dist2(a.pos, hub.pos) - dist2(b.pos, hub.pos))[0];
  if (!keeper && state.subjects.some((s) => s.alive && s.homeHubId === hub.id)) {
    return false;
  }

  hub.stores.timber -= 3;
  hub.beaconLit = true;
  hub.beaconFuel = Math.min(1, Math.max(0.75, hub.beaconFuel + 0.35));
  hub.beaconAlert = 1.0;
  hub.beaconAlertTick = state.tick;
  state.beaconsTendedCount = (state.beaconsTendedCount ?? 0) + 1;

  if (keeper) {
    keeper.experience['tend-beacon'] = clamp01((keeper.experience['tend-beacon'] ?? 0) + 0.08);
    keeper.observedTendency = describeTendency(keeper.experience);
    keeper.activeConceptId = ACTION_CONCEPT_LEXICON['tend-beacon'].id;
    keeper.rzx.lastUtterance = `Поднял огонь маяка «${hub.name}»: ${reason}.`;
    keeper.rzx.lastUtteranceTick = state.tick;
    keeper.talkPulse = 1.0;
    recordDeed(keeper, `Поднял маяк «${hub.name}»`, 0.45);
  }

  // Nearby subjects react cognitively to the sudden flare
  for (const s of state.subjects) {
    if (!s.alive) continue;
    if (dist2(s.pos, hub.pos) <= 28) {
      ingestCognitiveSignal(
        s,
        {
          kind: 'BeaconAlert',
          tick: state.tick,
          intensity: 0.72,
          valence: -0.25,
          sourceId: keeper?.id ?? hub.id,
          location: { ...hub.pos },
          summary: `Сигнал маяка «${hub.name}»: ${reason}`,
        },
        state.ablation.rzxLimbicEnabled !== false,
      );
      s.talkPulse = Math.max(s.talkPulse, 0.7);
      pushMemory(
        s,
        {
          tick: state.tick,
          channel: 'episodic',
          summary: `Маяк «${hub.name}» вспыхнул высоким огнём: ${reason}.`,
          sourceId: keeper?.id ?? 'self',
          hopCount: 0,
          confidence: 0.94,
          emotionalCharge: -0.25,
          salience: 0.88,
          location: { ...hub.pos },
          mutated: false,
        },
        state.ablation.memoryEnabled,
        () => `mem-${state.nextId++}`,
      );
    }
  }

  pushCausal(state, {
    kind: 'signal',
    actorIds: keeper ? [keeper.id] : [],
    location: { ...hub.pos },
    causeIds: [],
    objectiveSummary: keeper
      ? `${keeper.name} поднял сигнальный маяк «${hub.name}» (−3 лес): ${reason}.`
      : `Сигнальный маяк «${hub.name}» поднят (−3 лес): ${reason}.`,
    perceivedSummary: 'Огонь виден соседям в пределах тумана и может передаваться по цепи.',
    mechanism: 'Оптическая сигнальная связь силами смотрителя огня',
  });
  return true;
}

/**
 * Physical diplomatic mediation: dispatches a real living envoy carrying grain & water gifts
 * in their pack to hubB. Trust rises and embargo lifts ONLY when the envoy arrives!
 */
export function dispatchMediation(
  state: WorldState,
  fromHubId: string,
  toHubId: string,
  actor: 'player' | 'autonomous' = 'player',
): boolean {
  const fromHub = state.hubs.find((h) => h.id === fromHubId);
  const toHub = state.hubs.find((h) => h.id === toHubId);
  if (!fromHub || !toHub || fromHub.id === toHub.id) return false;
  if (actor === 'player' && !isHubPlayerControlled(state, fromHubId)) return false;
  if (fromHub.stores.grain < 6 || fromHub.stores.water < 4) return false;

  if (!Array.isArray(state.envoys)) state.envoys = [];
  // Avoid duplicating an already active envoy on the exact same diplomatic route
  if (state.envoys.some((e) => e.status === 'traveling' && e.fromHubId === fromHubId && e.toHubId === toHubId)) {
    return false;
  }

  const envoy = state.subjects
    .filter((s) => s.alive && s.homeHubId === fromHub.id && !s.expeditionId && !s.pilotingTransportId && s.carriedMessageIds.length === 0)
    .sort((a, b) => dist2(a.pos, fromHub.pos) - dist2(b.pos, fromHub.pos))[0];
  if (!envoy) return false;

  fromHub.stores.grain -= 6;
  fromHub.stores.water -= 4;
  envoy.pack.grain += 6;
  envoy.pack.water += 4;
  envoy.targetHubId = toHub.id;
  requestNpcDirective(state, envoy, {
    proposerModule: 'world:dispatchMediation',
    actionKind: 'escort-envoy',
    intentCategory: 'diplomatic',
    targetId: toHub.id,
    targetPos: { ...toHub.pos },
    priority: 0.86,
    expectedOutcome: 0.76,
    risk: 0.22,
    reasonRu: `посольство с даром в «${toHub.name}»`,
    interruptible: false,
    forceOnCrisisReflex: true,
  });
  envoy.activeConceptId = ACTION_CONCEPT_LEXICON['escort-envoy'].id;
  envoy.experience['escort-envoy'] = clamp01((envoy.experience['escort-envoy'] ?? 0) + 0.08);
  envoy.observedTendency = describeTendency(envoy.experience);
  envoy.rzx.lastUtterance = `Несу посольский дар в «${toHub.name}» — зерно и воду ради мира.`;
  envoy.rzx.lastUtteranceTick = state.tick;
  envoy.talkPulse = 0.9;

  const pending: PendingEnvoy = {
    id: `envoy-${state.nextId++}`,
    envoyId: envoy.id,
    fromHubId: fromHub.id,
    toHubId: toHub.id,
    cargo: { grain: 6, timber: 0, stone: 0, water: 4, tools: 0 },
    startedTick: state.tick,
    status: 'traveling',
  };
  state.envoys.push(pending);

  pushCausal(state, {
    kind: 'communication',
    actorIds: [envoy.id],
    location: { ...fromHub.pos },
    causeIds: [],
    objectiveSummary: `Посольство в пути: ${envoy.name} вышел из «${fromHub.name}» в «${toHub.name}» с даром (зерно 6, вода 4).`,
    perceivedSummary: 'Трение и эмбарго снимутся только после личного вручения дара.',
    mechanism: 'Физическая посольская доставка по RZX без мгновенного переноса',
  });
  return true;
}

const SETTLER_NAMES = [
  'Агафья', 'Елисей', 'Любовь', 'Кондрат', 'Феврония', 'Игнат', 'Василиса', 'Степан',
  'Клавдия', 'Кузьма', 'Надежда', 'Арсений', 'Дарья', 'Пётр', 'Матрёна', 'Филипп',
  'Серафима', 'Лаврентий', 'Прасковья', 'Тихон',
];

export const MAX_ALIVE_POP = 480;

/**
 * Deterministic tier roll for procedural expeditions:
 * short (60%) are frequent, medium (30%) are rarer, far (10%) are very rare.
 */
export function rollExpeditionTier(seed: number): ExpeditionTier {
  const n = (Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1);
  if (n < 0.60) return 'short';
  if (n < 0.90) return 'medium';
  return 'far';
}

/**
 * Real demographic growth: when a hub sustains grain/water and shelter,
 * a new settler joins the valley (capped at MAX_ALIVE_POP) carrying distinct RZX state.
 */
export function trySpawnSettler(state: WorldState, hubId: string): Subject | null {
  const aliveCount = state.subjects.filter((s) => s.alive).length;
  if (aliveCount >= MAX_ALIVE_POP) return null;
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) return null;
  const hubLiving = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id).length;
  const isBottleneck = hubLiving > 0 && hubLiving <= 4;
  const minGrain = isBottleneck ? 20 : 34;
  const minWater = isBottleneck ? 14 : 24;
  const minShelter = isBottleneck ? 0.25 : 0.35;
  if (hub.stores.grain < minGrain || hub.stores.water < minWater || hub.shelterLevel < minShelter) return null;

  hub.stores.grain -= isBottleneck ? 4 : 6;
  const idx = state.nextId++;
  const name = SETTLER_NAMES[idx % SETTLER_NAMES.length];
  const silhouettes: SilhouetteVariant[] = ['traveler', 'scout', 'courier', 'advisor', 'guard'];
  const vocabs: Array<Subject['rzx']['leftChannel']['vocabStyle']> = ['pragmatic', 'observant', 'terse', 'metaphorical', 'hesitant'];
  const sil = silhouettes[idx % silhouettes.length];
  const angle = (idx * 2.3999) % (Math.PI * 2);
  const pos = { x: hub.pos.x + Math.cos(angle) * 5, z: hub.pos.z + Math.sin(angle) * 5 };
  const newId = `subj-${idx}`;
  const rzx = createInitialRzxState(state.seed * 0.001 + idx * 17.3, vocabs[idx % vocabs.length]);
  const hubFactionId = hub.factionId ?? (hub.id === 'rival-keep' ? 'faction-rival-keep' : 'faction-player');
  const sp: SpeciesId = hub.foundingSpecies ?? state.playerSpecies ?? 'human';
  const bio = SPECIES_BIOLOGY[sp];
  // Undead cannot reproduce naturally; they restore fallen undead or convert living corpses!
  if (!bio.canReproduceNaturally) return null;
  const spNames = SPECIES_NAMES_POOL[sp];
  const settler: Subject = {
    id: newId,
    name: sp === 'human' ? name : spNames[idx % spNames.length],
    silhouette: sil,
    homeHubId: hub.id,
    factionId: hubFactionId,
    loyalty: hubFactionId === 'faction-player' ? 0.74 : 0.35,
    aggression: sp === 'orc' ? 0.28 : 0.16,
    kills: 0,
    pos,
    vel: { x: 0, z: 0 },
    heading: angle,
    speed: Number((2.45 * bio.speedMult).toFixed(2)),
    species: sp,
    biology: createSubjectBiologyState(sp, state.seed + idx),
    culture: createInitialCulturalProfile(sp, state.seed + idx * 1.7),
    targetHubId: hub.id,
    targetPos: { ...hub.pos },
    energy: 0.85,
    hydration: 0.86,
    fatigue: 0.08,
    warmth: 0.84,
    integrity: 1.0,
    alive: true,
    experience: { forage: 0.35, observe: 0.3 },
    pack: { grain: 2, timber: 0, stone: 0, water: 2, tools: 0 },
    carriedMessageIds: [],
    rzx,
    memories: [
      {
        id: `mem-${state.nextId++}`,
        tick: state.tick,
        channel: 'episodic',
        summary: `Родился/прибыл в «${hub.name}» при достатке зерна и крова.`,
        sourceId: 'self',
        hopCount: 0,
        confidence: 0.92,
        emotionalCharge: 0.35,
        salience: 0.8,
        location: { ...pos },
        mutated: false,
      },
    ],
    relations: {},
    recentActions: ['observe'],
    gaitPhase: 0,
    dwellTimer: 1.2,
    lastConverseTick: -10,
    talkPulse: 0.5,
    observedTendency: 'новопоселенец',
    cognitionLod: 'full',
    migrations: 0,
    arrivedTick: state.tick,
  };

  for (const peer of state.subjects) {
    if (peer.alive && peer.homeHubId === hub.id) {
      updateAsymmetricRelation(settler, peer.id, state.tick, 0.12, 0.35);
      updateAsymmetricRelation(peer, settler.id, state.tick, 0.08, 0.25);
    }
  }

  state.subjects.push(settler);
  const host = state.subjects
    .filter((s) => s.alive && s.homeHubId === hub.id && s.id !== settler.id)
    .sort((a, b) => dist2(a.pos, hub.pos) - dist2(b.pos, hub.pos))[0];
  if (host) {
    host.talkPulse = 0.7;
    host.activeConceptId = ACTION_CONCEPT_LEXICON.converse.id;
  }
  pushCausal(state, {
    kind: 'cluster',
    actorIds: host ? [host.id, settler.id] : [settler.id],
    location: { ...pos },
    causeIds: [],
    objectiveSummary: host
      ? `${host.name} принял нового жителя ${settler.name} в «${hub.name}» (−8 зерно).`
      : `Новый житель ${settler.name} прибыл в «${hub.name}» (−8 зерно).`,
    perceivedSummary: 'Население долины растёт к пределу кормовой базы.',
    mechanism: 'Ускоренный демографический рост и поручительство земляка',
  });
  return settler;
}

/**
 * Host a seasonal market fair on a procedurally chosen flat meadow near the hub
 * (zero fixed fairground slot); attracts neighbors, exchanges rumors/trust, and eases friction.
 */
export function tryStartMarketFair(
  state: WorldState,
  hubId: string,
  siteOverride?: { pos: Vec2; name: string },
  actor: 'player' | 'autonomous' = 'player',
): MarketFair | null {
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) return null;
  if (actor === 'player' && !isHubPlayerControlled(state, hubId)) return null;
  if (hub.stores.grain < 48) return null;
  if ((state.activeFairs ?? []).some((f) => f.hubId === hubId && f.endsTick > state.tick)) return null;

  const site = siteOverride ?? findProceduralFairSite(state, hubId, state.tick);
  const fairPos = site ? { ...site.pos } : { x: hub.pos.x + 8, z: hub.pos.z + 6 };
  const placeName = site?.name;

  const attendees = state.subjects
    .filter((s) => s.alive && !s.expeditionId)
    .sort((a, b) => dist2(a.pos, fairPos) - dist2(b.pos, fairPos))
    .slice(0, 6);

  const fair: MarketFair = {
    id: `fair-${state.nextId++}`,
    hubId: hub.id,
    label: placeName ? `Ярмарка «${placeName}»` : `Ярмарка «${hub.name}»`,
    pos: fairPos,
    placeName,
    startedTick: state.tick,
    endsTick: state.tick + 64,
    attendeeIds: attendees.map((a) => a.id),
    tradesCompleted: 0,
  };

  for (const a of attendees) {
    requestNpcDirective(state, a, {
      proposerModule: 'world:tryStartMarketFair',
      actionKind: 'trade-fair',
      intentCategory: 'trade',
      targetId: fair.id,
      targetPos: {
        x: fairPos.x + Math.cos(hashString(a.id)) * 4.5,
        z: fairPos.z + Math.sin(hashString(a.id)) * 4.5,
      },
      priority: 0.72,
      expectedOutcome: 0.78,
      risk: 0.1,
      reasonRu: `участие в ${fair.label}`,
      interruptible: true,
      forceOnCrisisReflex: true,
    });
    a.activeConceptId = ACTION_CONCEPT_LEXICON['trade-fair'].id;
    a.rzx.lastUtterance = `Иду на ${fair.label} — обменяться товарами и новостями.`;
    a.rzx.lastUtteranceTick = state.tick;
    a.talkPulse = 0.8;
  }

  // Trades now accrue organically in stepWorld as real attendees physically arrive at fairPos!
  if (!Array.isArray(state.activeFairs)) state.activeFairs = [];
  state.activeFairs.push(fair);
  pushCausal(state, {
    kind: 'communication',
    actorIds: fair.attendeeIds,
    location: { ...fairPos },
    causeIds: [],
    objectiveSummary: `Открыта ${fair.label} (${Math.round(fairPos.x)}, ${Math.round(fairPos.z)}; созвано уч.: ${fair.attendeeIds.length}).`,
    perceivedSummary: 'Жители и возницы сходятся на выбранный луг — сделки начнутся по их прибытии.',
    mechanism: 'Процедурная сезонная ярмарка с живым обменом участников',
  });
  return fair;
}

/**
 * Dispatch a living roadworker carrying 2 timber to physically repair a road segment.
 * Used by the autonomous RZX loop so roads never mend themselves magically.
 */
export function dispatchRoadRepair(
  state: WorldState,
  hubId: string,
  roadId: string,
): boolean {
  const road = state.roads.find((r) => r.id === roadId);
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!road || !hub || hub.stores.timber < 2) return false;
  if (!Array.isArray(state.pendingRepairs)) state.pendingRepairs = [];
  if (state.pendingRepairs.some((p) => p.status === 'traveling' && p.roadId === roadId)) return false;

  const worker = state.subjects
    .filter((s) => s.alive && s.homeHubId === hub.id && !s.expeditionId && !s.pilotingTransportId && s.carriedMessageIds.length === 0 && !s.pendingRoadId)
    .sort((a, b) => dist2(a.pos, hub.pos) - dist2(b.pos, hub.pos))[0];
  if (!worker) return false;

  const mid = samplePolyline(road.waypoints, 0.5).pos;
  hub.stores.timber -= 2;
  worker.pack.timber += 2;
  worker.pendingRoadId = road.id;
  requestNpcDirective(state, worker, {
    proposerModule: 'world:dispatchRoadRepair',
    actionKind: 'repair-road',
    intentCategory: 'build',
    targetId: road.id,
    targetPos: { ...mid },
    priority: 0.78,
    expectedOutcome: 0.8,
    risk: 0.14,
    reasonRu: 'ремонт разбитого тракта',
    interruptible: false,
    forceOnCrisisReflex: true,
  });
  worker.activeConceptId = ACTION_CONCEPT_LEXICON['repair-road'].id;
  worker.rzx.lastUtterance = 'Несу брёвна к разбитой колее — пора выровнять тракт.';
  worker.rzx.lastUtteranceTick = state.tick;
  worker.talkPulse = 0.75;

  state.pendingRepairs.push({
    id: `rep-${state.nextId++}`,
    workerId: worker.id,
    hubId: hub.id,
    roadId: road.id,
    targetPos: { ...mid },
    timberCarried: 2,
    startedTick: state.tick,
    status: 'traveling',
  });
  return true;
}

/**
 * Physical road maintenance: deducts real timber from an adjacent hub, assigns a living
 * roadworker from that hub, restores wear and clears blockades on the road segment.
 */
export function repairRoad(
  state: WorldState,
  roadId: string,
  actor: 'player' | 'autonomous' = 'player',
): boolean {
  const road = state.roads.find((r) => r.id === roadId);
  if (!road) return false;
  const hubA = state.hubs.find((h) => h.id === road.fromHubId);
  const hubB = state.hubs.find((h) => h.id === road.toHubId);
  const canPay = (h: SettlementHub | undefined) =>
    Boolean(h && h.stores.timber >= 2 && (actor === 'autonomous' || isHubPlayerControlled(state, h.id)));
  const payer = canPay(hubA) ? hubA! : canPay(hubB) ? hubB! : null;
  if (!payer) return false;

  const worker = state.subjects
    .filter((s) => s.alive && s.homeHubId === payer.id && !s.expeditionId)
    .sort((a, b) => dist2(a.pos, payer.pos) - dist2(b.pos, payer.pos))[0];

  payer.stores.timber -= 2;
  road.wear = 0.08;
  road.blocked = false;
  if (road.id === 'road-castle-east') state.ablation.eastRoadBlocked = false;

  if (worker) {
    worker.experience['repair-road'] = clamp01((worker.experience['repair-road'] ?? 0) + 0.08);
    worker.observedTendency = describeTendency(worker.experience);
    worker.activeConceptId = ACTION_CONCEPT_LEXICON['repair-road'].id;
    worker.talkPulse = 0.7;
    recordDeed(worker, `Починил дорогу у «${payer.name}»`, 0.45);
  }

  pushCausal(state, {
    kind: 'material',
    actorIds: worker ? [worker.id] : [],
    location: { ...payer.pos },
    causeIds: [],
    objectiveSummary: worker
      ? `${worker.name} починил дорогу (${hubA?.name ?? road.fromHubId} — ${hubB?.name ?? road.toHubId}) за счёт «${payer.name}» (−2 лес).`
      : `Ремонт дороги (${hubA?.name ?? road.fromHubId} — ${hubB?.name ?? road.toHubId}) за счёт «${payer.name}» (−2 лес).`,
    perceivedSummary: 'Колея выровнена, обозы снова идут полной скоростью.',
    mechanism: 'Обслуживание физической инфраструктуры силами дорожного мастера',
  });
  return true;
}

/** Snapshot the current metrics as the new experimental baseline for ablation comparison. */
export function resetBaseline(state: WorldState): void {
  state.baselineMetrics = computeWorldMetrics(state);
  pushCausal(state, {
    kind: 'perturbation',
    actorIds: [],
    location: { x: 0, z: 0 },
    causeIds: [],
    objectiveSummary: 'Базовая линия метрик обновлена по текущему состоянию долины.',
    perceivedSummary: 'Дальнейшие отклонения будут сравниваться с этой точкой отсчёта.',
    mechanism: 'Контрольный срез исследования (ERE)',
  });
}

/**
 * Compute aggregate research metrics for baseline vs ablation comparison.
 */
export function computeWorldMetrics(state: WorldState): WorldMetrics {
  const alive = state.subjects.filter((s) => s.alive);
  const totalGrain = state.hubs.reduce((a, h) => a + h.stores.grain, 0);
  const totalTimber = state.hubs.reduce((a, h) => a + h.stores.timber, 0);
  const totalStone = state.hubs.reduce((a, h) => a + h.stores.stone, 0);
  const avgEnergy = alive.length > 0 ? alive.reduce((a, s) => a + s.energy, 0) / alive.length : 0;

  let trustSum = 0;
  let trustCount = 0;
  let memTransmitted = 0;
  let memMutated = 0;
  const tokenMeans = new Array(RESONANT_TOKEN_IDS.length).fill(0);

  for (const s of alive) {
    for (const r of Object.values(s.relations)) {
      trustSum += r.trust;
      trustCount++;
    }
    for (const m of s.memories) {
      if (m.hopCount > 0) {
        memTransmitted++;
        if (m.mutated) memMutated++;
      }
    }
    RESONANT_TOKEN_IDS.forEach((id, i) => {
      tokenMeans[i] += s.rzx.tokens[id].activation / Math.max(1, alive.length);
    });
  }

  let varianceSum = 0;
  for (const s of alive) {
    RESONANT_TOKEN_IDS.forEach((id, i) => {
      const d = s.rzx.tokens[id].activation - tokenMeans[i];
      varianceSum += d * d;
    });
  }
  const cognitiveDivergence =
    alive.length > 0 ? Math.sqrt(varianceSum / (alive.length * RESONANT_TOKEN_IDS.length)) : 0;

  const resolvedMandates = state.mandates.filter((m) =>
    ['accepted', 'adapted', 'refused', 'delegated', 'completed'].includes(m.status),
  );
  const positiveMandates = resolvedMandates.filter((m) => ['accepted', 'completed', 'adapted'].includes(m.status));

  let fullLodCount = 0;
  let bgLodCount = 0;
  let crossWarinessSum = 0;
  let crossWarinessCount = 0;
  for (const s of alive) {
    fullLodCount++;
    for (const r of Object.values(s.relations)) {
      const other = state.subjects.find((x) => x.id === r.targetId);
      if (other && other.homeHubId !== s.homeHubId) {
        crossWarinessSum += r.wariness;
        crossWarinessCount++;
      }
    }
  }
  const avgCrossWariness = crossWarinessCount > 0 ? crossWarinessSum / crossWarinessCount : 0.25;
  const relValues = Object.values(state.hubRelations ?? {});
  const avgHubFriction = relValues.length > 0 ? relValues.reduce((a, r) => a + r.friction, 0) / relValues.length : 0.2;
  const scarcityFactor = totalGrain < 220 ? 0.35 : totalGrain < 340 ? 0.14 : 0;
  const politicalTension = clamp01(
    avgCrossWariness * 0.42 + avgHubFriction * 0.4 + scarcityFactor + (state.ablation.eastRoadBlocked ? 0.16 : 0),
  );

  return {
    aliveCount: alive.length,
    deathsCount: state.subjects.filter((s) => !s.alive).length,
    totalGrain: Math.round(totalGrain),
    totalTimber: Math.round(totalTimber),
    totalStone: Math.round(totalStone),
    avgEnergy,
    avgTrust: trustCount > 0 ? trustSum / trustCount : 0,
    cognitiveDivergence,
    rumorMutationRate: memTransmitted > 0 ? memMutated / memTransmitted : 0,
    mandateCompliance: resolvedMandates.length > 0 ? positiveMandates.length / resolvedMandates.length : 1,
    clusterCount: state.clusters.length,
    messagesInTransit: state.mandates.filter((m) => m.status === 'in-transit').length,
    fullLodCount,
    bgLodCount,
    outpostCount: state.hubs.filter((h) => h.isEmergent || h.kind === 'outpost').length,
    farRegionHubsCount: state.hubs.filter((h) => h.isFarRegion).length,
    activeExpeditions: state.expeditions.filter((e) => e.status === 'traveling' || e.status === 'building').length,
    expeditionsByTier: {
      short: state.expeditions.filter((e) => (e.tier ?? 'short') === 'short').length,
      medium: state.expeditions.filter((e) => e.tier === 'medium').length,
      far: state.expeditions.filter((e) => e.tier === 'far').length,
    },
    politicalTension,
    embargoCount: relValues.filter((r) => r.embargo).length,
    tradeDeliveries: relValues.reduce((a, r) => a + r.deliveries, 0),
    totalTools: Math.round(state.hubs.reduce((a, h) => a + h.stores.tools, 0)),
    normCount: (state.norms ?? []).length,
    activeBeaconAlerts:
      state.hubs.filter((h) => (h.beaconAlert ?? 0) > 0.25).length +
      (state.fieldBeacons ?? []).filter((b) => b.alert > 0.25).length,
    dynamicRoadCount: state.roads.filter((r) => r.isDynamic).length,
    activeFairsCount: (state.activeFairs ?? []).filter((f) => f.endsTick > state.tick).length,
    migrationsCount: state.subjects.reduce((a, s) => a + (s.migrations ?? 0), 0),
    avgRoadWear: state.roads.length > 0 ? state.roads.reduce((a, r) => a + r.wear, 0) / state.roads.length : 0,
    autoActionsTotal:
      (state.autoStats?.expeditions ?? 0) +
      (state.autoStats?.beacons ?? 0) +
      (state.autoStats?.fairs ?? 0) +
      (state.autoStats?.repairs ?? 0) +
      (state.autoStats?.mediations ?? 0) +
      (state.autoStats?.roads ?? 0) +
      (state.autoStats?.fieldBeacons ?? 0) +
      (state.autoStats?.settlers ?? 0) +
      (state.autoStats?.crafts ?? 0) +
      (state.autoStats?.beaconTends ?? 0) +
      (state.autoStats?.aidRuns ?? 0),
    treatyCount: (state.treaties ?? []).length,
    activeEventsCount: (state.worldEvents ?? []).filter((e) => e.endsTick > state.tick).length,
    topInfluence: alive.reduce((max, s) => Math.max(max, s.influence ?? 0), 0),
    fieldBeaconCount: (state.fieldBeacons ?? []).length,
    factionCount: (state.factions ?? []).length,
    autonomousFactionCount: (state.factions ?? []).filter((f) => f.control === 'autonomous').length,
    activeSkirmishCount: (state.skirmishes ?? []).filter((k) => k.endsTick > state.tick).length,
    combatCasualties: state.combatCasualties ?? 0,
    foodRaidsCount: state.foodRaidsCount ?? 0,
    schismsCount: state.schismsCount ?? 0,
    unmannedTransportsCount:
      state.carts.filter((c) => c.status === 'unmanned').length +
      (state.barges ?? []).filter((b) => b.status === 'unmanned').length,
    cargoRaidsCount: state.cargoRaidsCount ?? 0,
    allianceCount: (() => {
      const seen = new Set<string>();
      for (const f of state.factions ?? []) {
        for (const [other, stance] of Object.entries(f.diplomacy ?? {})) {
          if (stance === 'alliance') seen.add(f.id < other ? `${f.id}::${other}` : `${other}::${f.id}`);
        }
      }
      return seen.size;
    })(),
    warCount: (() => {
      const seen = new Set<string>();
      for (const f of state.factions ?? []) {
        for (const [other, stance] of Object.entries(f.diplomacy ?? {})) {
          if (stance === 'war') seen.add(f.id < other ? `${f.id}::${other}` : `${other}::${f.id}`);
        }
      }
      return seen.size;
    })(),
    vassalStatesCount: (state.factions ?? []).filter((f) => Boolean(f.suzerainId)).length,
    activeEnvoysCount: (state.envoys ?? []).filter((e) => e.status === 'traveling').length,
    activeRepairsCount: (state.pendingRepairs ?? []).filter((p) => p.status === 'traveling').length,
    toolsCraftedCount: state.toolsCraftedCount ?? 0,
    beaconsTendedCount: state.beaconsTendedCount ?? 0,
    // Governance & card system metrics
    activeDecreesCount: (state.governance?.decrees ?? []).filter(
      (d) => d.status !== 'revoked' && d.status !== 'expired' && d.status !== 'superseded',
    ).length,
    decreeCouriersInTransit: (state.governance?.transmissions ?? []).filter(
      (t) => t.status === 'in_transit' || t.status === 'delayed',
    ).length,
    decreeObligationsActive: (state.governance?.obligations ?? []).filter(
      (o) => o.status === 'pending' || o.status === 'partial',
    ).length,
    decreeViolationsCount: state.governance?.totalViolations ?? 0,
    derivedDecreesCount: (state.governance?.decrees ?? []).filter((d) => Boolean(d.parentDecreeId)).length,
    contestedKnowledgeCount: alive.reduce(
      (acc, s) =>
        acc +
        Object.values(s.decreeKnowledge ?? {}).filter((k) => k.believedStatus === 'contested').length,
      0,
    ),
    revocationsIssuedCount: (state.governance?.revocations ?? []).length,
    arrestsCount: state.governance?.totalArrests ?? 0,
    activeDetaineesCount: alive.filter((s) => Boolean(s.detainedUntilTick && s.detainedUntilTick > state.tick)).length,
    npcActionCardsExecuted: state.governance?.totalNpcActions ?? 0,
    guardsCount: alive.filter((s) => Boolean(s.isGuard)).length,
    playerDecreesIssued: state.governance?.playerDecreesIssued ?? 0,
    npcDecreesIssued: state.governance?.npcDecreesIssued ?? 0,
  };
}

/** True iff the settlement belongs to a player-controlled faction. */
export function isHubPlayerControlled(state: WorldState, hubId: string): boolean {
  const hub = getHubById(state, hubId);
  if (!hub) return false;
  const fid = hub.factionId ?? (hub.id === 'rival-keep' ? 'faction-rival-keep' : 'faction-player');
  const fac = (state.factions ?? []).find((f) => f.id === fid);
  return fac ? fac.control === 'player' : hub.id !== 'rival-keep';
}

/** True iff the subject belongs to a player-controlled faction. */
export function isSubjectPlayerControlled(state: WorldState, subjectId: string): boolean {
  const subj = state.subjects.find((s) => s.id === subjectId);
  if (!subj) return false;
  const fid = subj.factionId ?? (subj.homeHubId === 'rival-keep' ? 'faction-rival-keep' : 'faction-player');
  const fac = (state.factions ?? []).find((f) => f.id === fid);
  return fac ? fac.control === 'player' : subj.homeHubId !== 'rival-keep';
}

/**
 * Guarantee carts and river barges are only driven by living, loyal faction members.
 * Dead/defected/expedition drivers are stripped so abandoned transports halt as 'unmanned',
 * and idle nearby crewmates physically walk over to take the reins.
 */
export function ensureTransportCrew(state: WorldState): void {
  ensureInitialFactions(state);
  const usedPilots = new Set<string>();

  for (const s of state.subjects) {
    s.pilotingTransportId = undefined;
  }

  const carts = Array.isArray(state.carts) ? state.carts : [];
  const barges = Array.isArray(state.barges) ? state.barges : [];

  // Pass 1: preserve ALL existing living, loyal drivers and captains before assigning new ones
  // so a passing cart can never steal a captain off a barge (or vice versa).
  for (const cart of carts) {
    if (!cart.ownerFactionId) {
      const fromHub = getHubById(state, cart.fromHubId);
      cart.ownerFactionId = fromHub?.factionId ?? 'faction-player';
    }
    const existing = cart.driverId
      ? state.subjects.find((s) => s.id === cart.driverId)
      : undefined;
    if (
      existing &&
      existing.alive &&
      !existing.expeditionId &&
      existing.factionId === cart.ownerFactionId &&
      !usedPilots.has(existing.id)
    ) {
      existing.pilotingTransportId = cart.id;
      usedPilots.add(existing.id);
      if (cart.status === 'unmanned') cart.status = 'moving';
    } else {
      cart.driverId = undefined;
    }
  }

  for (const barge of barges) {
    if (!barge.ownerFactionId) {
      const fromHub = getHubById(state, barge.fromHubId);
      barge.ownerFactionId = fromHub?.factionId ?? 'faction-player';
    }
    const existing = barge.captainId
      ? state.subjects.find((s) => s.id === barge.captainId)
      : undefined;
    if (
      existing &&
      existing.alive &&
      !existing.expeditionId &&
      existing.factionId === barge.ownerFactionId &&
      !usedPilots.has(existing.id)
    ) {
      existing.pilotingTransportId = barge.id;
      usedPilots.add(existing.id);
      if (!barge.status || barge.status === 'unmanned') barge.status = 'moving';
    } else {
      barge.captainId = undefined;
    }
  }

  // Pass 2: staff unmanned carts & barges with nearby idle faction mates (or walk them over)
  for (const cart of carts) {
    if (cart.driverId) continue;
    const eligible = state.subjects
      .filter(
        (s) =>
          s.alive &&
          !s.expeditionId &&
          !usedPilots.has(s.id) &&
          s.carriedMessageIds.length === 0 &&
          s.factionId === cart.ownerFactionId,
      )
      .sort((a, b) => dist2(a.pos, cart.pos) - dist2(b.pos, cart.pos));
    const candidate = eligible[0];
    if (candidate && dist2(candidate.pos, cart.pos) <= 18) {
      cart.driverId = candidate.id;
      candidate.pilotingTransportId = cart.id;
      usedPilots.add(candidate.id);
      cart.status = 'moving';
    } else {
      cart.status = 'unmanned';
      if (candidate) {
        requestNpcDirective(state, candidate, {
          proposerModule: 'world:assignTransportPilots',
          actionKind: 'pilot-transport',
          intentCategory: 'logistics',
          targetId: cart.id,
          targetPos: { ...cart.pos },
          priority: 0.74,
          expectedOutcome: 0.74,
          risk: 0.14,
          reasonRu: `подход к бесхозной телеге «${cart.name}»`,
          forceOnCrisisReflex: true,
        });
      }
    }
  }

  for (const barge of barges) {
    if (barge.captainId) continue;
    const bargePos = { x: barge.x, z: riverCenterZ(barge.x) };
    const eligible = state.subjects
      .filter(
        (s) =>
          s.alive &&
          !s.expeditionId &&
          !usedPilots.has(s.id) &&
          s.carriedMessageIds.length === 0 &&
          s.factionId === barge.ownerFactionId,
      )
      .sort((a, b) => dist2(a.pos, bargePos) - dist2(b.pos, bargePos));
    const candidate = eligible[0];
    if (candidate && dist2(candidate.pos, bargePos) <= 22) {
      barge.captainId = candidate.id;
      candidate.pilotingTransportId = barge.id;
      usedPilots.add(candidate.id);
      barge.status = 'moving';
    } else {
      barge.status = 'unmanned';
      if (candidate) {
        requestNpcDirective(state, candidate, {
          proposerModule: 'world:assignTransportPilots',
          actionKind: 'pilot-transport',
          intentCategory: 'logistics',
          targetId: barge.id,
          targetPos: { ...bargePos },
          priority: 0.74,
          expectedOutcome: 0.74,
          risk: 0.14,
          reasonRu: `подход к барже «${barge.name}»`,
          forceOnCrisisReflex: true,
        });
      }
    }
  }
}

/**
 * Physically raid a supply cart or river barge. Strictly conserves every looted unit
 * of grain, timber, stone, water, and tools by transferring them into the raider's pack
 * (and setting course back to the raider's settlement store).
 */
export function raidTransport(
  state: WorldState,
  transportId: string,
  raiderId?: string,
): { looted: MaterialBundle; totalLoot: number } | null {
  ensureInitialFactions(state);
  const cart = state.carts.find((c) => c.id === transportId);
  const barge = !cart ? (state.barges ?? []).find((b) => b.id === transportId) : undefined;
  const transport = cart ?? barge;
  if (!transport) return null;

  const tPos: Vec2 = cart ? { ...cart.pos } : { x: barge!.x, z: riverCenterZ(barge!.x) };
  const ownerFacId = transport.ownerFactionId ?? 'faction-player';
  const totalAvailable =
    transport.cargo.grain +
    transport.cargo.timber +
    transport.cargo.stone +
    transport.cargo.water +
    transport.cargo.tools;
  if (totalAvailable <= 0) return null;

  let raider: Subject | undefined;
  if (raiderId) {
    raider = state.subjects.find((s) => s.id === raiderId && s.alive);
  } else {
    // Player-triggered interception picks closest alive player-faction subject
    raider = state.subjects
      .filter((s) => s.alive && s.factionId === 'faction-player' && !s.expeditionId)
      .sort((a, b) => dist2(a.pos, tPos) - dist2(b.pos, tPos))[0];
  }
  if (!raider) return null;

  // Prevent friendly fire looting inside same faction
  if (raider.factionId === ownerFacId) return null;

  const looted: MaterialBundle = { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 };
  for (const key of ['grain', 'timber', 'stone', 'water', 'tools'] as const) {
    const avail = transport.cargo[key];
    if (avail > 0) {
      const take = key === 'tools' ? Math.min(avail, 1) : Math.max(1, Math.ceil(avail * 0.65));
      const actual = Math.min(avail, take);
      transport.cargo[key] -= actual;
      raider.pack[key] += actual;
      looted[key] = actual;
    }
  }
  const totalLoot = looted.grain + looted.timber + looted.stone + looted.water + looted.tools;
  if (totalLoot <= 0) return null;

  transport.lastRaidedTick = state.tick;
  state.cargoRaidsCount = (state.cargoRaidsCount ?? 0) + 1;
  state.foodRaidsCount = (state.foodRaidsCount ?? 0) + (looted.grain > 0 ? 1 : 0);

  // Driver/captain confrontation: hurt defender, maybe knock them off so transport halts!
  const pilotId = cart ? cart.driverId : barge?.captainId;
  const pilot = pilotId ? state.subjects.find((s) => s.id === pilotId && s.alive) : undefined;
  if (pilot) {
    pilot.integrity = clamp01(pilot.integrity - 0.34);
    pilot.talkPulse = 1.0;
    updateAsymmetricRelation(pilot, raider.id, state.tick, -0.45, -0.1, 0.5);
    updateAsymmetricRelation(raider, pilot.id, state.tick, -0.25, -0.05, 0.3);
    if (pilot.integrity <= 0.02) {
      finalizeNpcDeathCleanup(state, pilot, `Погиб при налёте на обоз от руки ${raider.name}`);
      recordSubjectDeathForUndead(state, pilot);
      recordDeathDiagnostic(state, pilot, 'combat', `Погиб при налёте на обоз от руки ${raider.name}`);
      registerCorpseFromDeath(state, pilot, `Погиб при налёте на обоз от руки ${raider.name}`, raider.id, raider.factionId);
      state.combatCasualties = (state.combatCasualties ?? 0) + 1;
      raider.kills = (raider.kills ?? 0) + 1;
      const rFac = state.factions.find((f) => f.id === raider!.factionId);
      if (rFac) rFac.kills += 1;
    }
    if (!pilot.alive || pilot.integrity < 0.45) {
      if (cart) {
        cart.driverId = undefined;
        cart.status = 'unmanned';
      } else if (barge) {
        barge.captainId = undefined;
        barge.status = 'unmanned';
      }
      pilot.pilotingTransportId = undefined;
    }
  }

  // Send raider straight home to deposit looted cargo into their own faction settlement stores
  const raiderHome = getHubById(state, raider.homeHubId);
  if (raiderHome) {
    if (dist2(raider.pos, raiderHome.pos) <= raiderHome.radius + 8) {
      for (const key of ['grain', 'timber', 'stone', 'water', 'tools'] as const) {
        if (looted[key] > 0) {
          const dep = Math.min(raider.pack[key], looted[key]);
          raider.pack[key] -= dep;
          raiderHome.stores[key] += dep;
        }
      }
    } else {
      raider.targetHubId = raiderHome.id;
      requestNpcDirective(state, raider, {
        proposerModule: 'world:raidTransport',
        actionKind: 'haul',
        intentCategory: 'logistics',
        targetId: raiderHome.id,
        targetPos: { ...raiderHome.pos },
        priority: 0.82,
        expectedOutcome: 0.75,
        risk: 0.25,
        reasonRu: 'доставка трофеев домой',
        forceOnCrisisReflex: true,
      });
    }
  }

  // Diplomatic fallout between owner and raider factions
  const ownerFac = state.factions.find((f) => f.id === ownerFacId);
  const raiderFac = state.factions.find((f) => f.id === raider!.factionId);
  if (ownerFac && raiderFac) {
    if (!ownerFac.diplomacy) ownerFac.diplomacy = {};
    if (!raiderFac.diplomacy) raiderFac.diplomacy = {};
    ownerFac.diplomacy[raiderFac.id] = 'war';
    raiderFac.diplomacy[ownerFac.id] = 'war';
  }
  const victimHub = getHubById(state, transport.fromHubId);
  if (raiderHome && victimHub && raiderHome.id !== victimHub.id) {
    updateHubRelation(state, raiderHome.id, victimHub.id, -0.18, 0.25);
  }
  recordDeed(raider, `Ограбил «${transport.name}» (+${Math.round(totalLoot)})`, 1.2);
  pushCausal(state, {
    kind: 'conflict',
    actorIds: pilot ? [raider.id, pilot.id] : [raider.id],
    location: tPos,
    causeIds: [],
    objectiveSummary: `Грабеж обоза: ${raider.name} (${raiderFac?.name ?? '?'}) перехватил «${transport.name}» и забрал зерно ${looted.grain}, лес ${looted.timber}, камень ${looted.stone}, воду ${looted.water}.`,
    perceivedSummary: pilot && !pilot.alive
      ? 'Возница погиб в стычке, транспорт брошен без управления.'
      : 'Добыча унесена в сторону поселения захватчиков; между фракциями вспыхнула война.',
    mechanism: 'Физический перехват и разграбление транспорта',
  });
  syncFactionMetrics(state);
  return { looted, totalLoot };
}

/**
 * Elect living settlement leaders purely from earned influence, deeds, and RZX focus/horizon.
 * Also keeps each faction's capitalHubId and leaderId synced to its strongest settlement.
 */
export function electSettlementLeaders(state: WorldState, preserveExisting = false): void {
  ensureInitialFactions(state);
  for (const hub of state.hubs) {
    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (residents.length === 0) {
      hub.leaderId = undefined;
      continue;
    }
    if (preserveExisting && hub.leaderId && residents.some((s) => s.id === hub.leaderId)) {
      continue;
    }
    const prevLeaderId = hub.leaderId;
    const scored = [...residents].sort((a, b) => {
      const sa = (a.influence ?? 0) * 1.4 + (a.deeds?.length ?? 0) * 0.4 + a.rzx.prefrontal.focus * 0.9 + a.rzx.prefrontal.horizon * 0.6 + a.energy * 0.5;
      const sb = (b.influence ?? 0) * 1.4 + (b.deeds?.length ?? 0) * 0.4 + b.rzx.prefrontal.focus * 0.9 + b.rzx.prefrontal.horizon * 0.6 + b.energy * 0.5;
      return sb - sa;
    });
    const nextLeader = scored[0];
    hub.leaderId = nextLeader.id;
    if (prevLeaderId && prevLeaderId !== nextLeader.id && state.tick > 0) {
      recordDeed(nextLeader, `Избран лидером «${hub.name}»`, 1.0);
      pushCausal(state, {
        kind: 'cluster',
        actorIds: [nextLeader.id],
        location: { ...hub.pos },
        causeIds: [],
        objectiveSummary: `Смена власти: ${nextLeader.name} избран лидером поселения «${hub.name}».`,
        perceivedSummary: 'Жители признали авторитет самого влиятельного и собранного земляка.',
        mechanism: 'Выборы лидера поселения по влиянию и RZX',
      });
    }
  }

  for (const fac of state.factions) {
    const facHubs = state.hubs.filter((h) => h.factionId === fac.id);
    if (facHubs.length > 0) {
      const bestHub = [...facHubs].sort((a, b) => {
        const popA = state.subjects.filter((s) => s.alive && s.homeHubId === a.id).length;
        const popB = state.subjects.filter((s) => s.alive && s.homeHubId === b.id).length;
        return popB * 10 + b.stores.grain - (popA * 10 + a.stores.grain);
      })[0];
      fac.capitalHubId = bestHub.id;
      if (bestHub.leaderId) fac.leaderId = bestHub.leaderId;
    }
  }
}

/**
 * Dynamic RZX-driven state diplomacy: elected settlement & faction leaders evaluate
 * trust, threat, empathy tokens, friction, and relative power to form alliances,
 * swear fealty into vassal states, maintain neutrality, or declare open war.
 */
export function stepStateDiplomacy(state: WorldState): string[] {
  ensureInitialFactions(state);
  electSettlementLeaders(state);
  const events: string[] = [];

  for (const f of state.factions) {
    if (!f.diplomacy) f.diplomacy = {};
    if (!Array.isArray(f.vassalIds)) f.vassalIds = [];
  }

  const getPower = (f: EmergentFaction) =>
    f.memberIds.length * 10 + f.hubIds.length * 18 + f.grainHeld * 0.25;

  const setStance = (a: EmergentFaction, b: EmergentFaction, stanceA: DiplomaticStance, stanceB: DiplomaticStance, reason: string) => {
    const prev = a.diplomacy![b.id];
    if (prev === stanceA && b.diplomacy![a.id] === stanceB) return;
    a.diplomacy![b.id] = stanceA;
    b.diplomacy![a.id] = stanceB;
    if (stanceA === 'vassal') {
      a.suzerainId = b.id;
      if (!b.vassalIds!.includes(a.id)) b.vassalIds!.push(a.id);
      registerOathCulturalChannel(state, a, b);
    } else if (prev === 'vassal') {
      if (a.suzerainId === b.id) a.suzerainId = undefined;
      b.vassalIds = (b.vassalIds ?? []).filter((id) => id !== a.id);
      closeOathCulturalChannel(state, a.id, b.id);
    }
    if (stanceB === 'vassal') {
      b.suzerainId = a.id;
      if (!a.vassalIds!.includes(b.id)) a.vassalIds!.push(b.id);
      registerOathCulturalChannel(state, b, a);
    } else if (b.suzerainId === a.id && stanceA !== 'suzerain') {
      b.suzerainId = undefined;
      a.vassalIds = (a.vassalIds ?? []).filter((id) => id !== b.id);
      closeOathCulturalChannel(state, b.id, a.id);
    }
    const line =
      stanceA === 'vassal'
        ? `Присяга: «${a.name}» стал вассалом державы «${b.name}» (${reason}).`
        : stanceA === 'alliance'
          ? `Альянс: «${a.name}» и «${b.name}» заключили союз (${reason}).`
          : stanceA === 'war'
            ? `Война: «${a.name}» и «${b.name}» объявили войну (${reason}).`
            : `Нейтралитет: «${a.name}» и «${b.name}» сложили оружие (${reason}).`;
    events.push(line);
    pushCausal(state, {
      kind: stanceA === 'war' ? 'conflict' : 'communication',
      actorIds: [a.leaderId, b.leaderId].filter(Boolean) as string[],
      location: getHubById(state, a.capitalHubId ?? a.hubIds[0])?.pos ?? { x: 0, z: 0 },
      causeIds: [],
      objectiveSummary: line,
      perceivedSummary: 'Лидеры поселений изменили отношения между фракциями по своему состоянию RZX.',
      mechanism: 'Дипломатия лидеров и формирование государств по RZX',
    });
  };

  for (let i = 0; i < state.factions.length; i++) {
    const a = state.factions[i];
    for (let j = i + 1; j < state.factions.length; j++) {
      const b = state.factions[j];
      const leadA = state.subjects.find((s) => s.id === a.leaderId && s.alive);
      const leadB = state.subjects.find((s) => s.id === b.leaderId && s.alive);

      const pairRels = Object.values(state.hubRelations ?? {}).filter(
        (r) =>
          (a.hubIds.includes(r.hubA) && b.hubIds.includes(r.hubB)) ||
          (b.hubIds.includes(r.hubA) && a.hubIds.includes(r.hubB)),
      );
      const avgTrust = pairRels.length > 0 ? pairRels.reduce((acc, r) => acc + r.trust, 0) / pairRels.length : 0.45;
      const maxFriction = pairRels.length > 0 ? Math.max(...pairRels.map((r) => r.friction)) : 0.25;
      const hasEmbargo = pairRels.some((r) => r.embargo);

      const empA = leadA ? leadA.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation : 0.4;
      const empB = leadB ? leadB.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation : 0.4;
      const threatA = leadA ? leadA.rzx.limbic.threat : 0.25;
      const threatB = leadB ? leadB.rzx.limbic.threat : 0.25;
      const avgEmp = (empA + empB) * 0.5;
      const maxThreat = Math.max(threatA, threatB);

      const powA = getPower(a);
      const powB = getPower(b);
      const current = a.diplomacy![b.id] ?? 'neutral';

      // War declaration when friction, embargo, or RZX threat + hostility spike
      if (maxFriction >= 0.56 || hasEmbargo || (maxThreat >= 0.58 && avgTrust <= 0.42)) {
        setStance(a, b, 'war', 'war', hasEmbargo ? 'торговый разрыв' : `тревога ${Math.round(maxThreat * 100)}%`);
        continue;
      }

      // Fealty oath: weaker autonomous leader with calm trust & empathy swears fealty to stronger state
      if (avgTrust >= 0.62 && maxThreat < 0.44 && avgEmp >= 0.45) {
        if (a.control === 'autonomous' && powA < powB * 0.68 && !a.suzerainId) {
          setStance(a, b, 'vassal', 'suzerain', `признал силу и доверие ${Math.round(avgTrust * 100)}%`);
          continue;
        }
        if (b.control === 'autonomous' && powB < powA * 0.68 && !b.suzerainId) {
          setStance(b, a, 'vassal', 'suzerain', `признал силу и доверие ${Math.round(avgTrust * 100)}%`);
          continue;
        }
      }

      // Formal Alliance between peers on mutual trust + RZX empathy
      if (avgTrust >= 0.6 && maxFriction <= 0.3 && avgEmp >= 0.48 && current !== 'vassal' && current !== 'suzerain') {
        setStance(a, b, 'alliance', 'alliance', `созвучие RZX и доверие ${Math.round(avgTrust * 100)}%`);
        continue;
      }

      // Cool down from war into neutrality
      if (current === 'war' && maxFriction < 0.38 && avgTrust >= 0.48) {
        setStance(a, b, 'neutral', 'neutral', 'снижение трений');
      } else if (!a.diplomacy![b.id]) {
        a.diplomacy![b.id] = 'neutral';
        b.diplomacy![a.id] = 'neutral';
      }
    }
  }

  return events;
}

const AUTONOMOUS_FACTION_COLORS = ['#c26a52', '#a85ea6', '#d67838', '#4e8ca8', '#b84c5c', '#8a6f42'];
const FACTION_PREFIXES = ['Вольница', 'Дружина', 'Братство', 'Рать', 'Сход', 'Круг'];

/**
 * Initialize founding player faction and independent rival keep faction if absent.
 * Guarantees every hub and subject holds a live factionId and baseline loyalty.
 */
export function ensureInitialFactions(state: WorldState): void {
  if (!Array.isArray(state.factions)) state.factions = [];
  if (!Array.isArray(state.skirmishes)) state.skirmishes = [];
  if (typeof state.combatCasualties !== 'number') state.combatCasualties = 0;
  if (typeof state.foodRaidsCount !== 'number') state.foodRaidsCount = 0;
  if (typeof state.schismsCount !== 'number') state.schismsCount = 0;

  if (!state.factions.some((f) => f.id === 'faction-player')) {
    state.factions.push({
      id: 'faction-player',
      name: 'Союз Ольхи',
      control: 'player',
      color: '#82966a',
      hubIds: state.hubs.filter((h) => h.id !== 'rival-keep').map((h) => h.id),
      memberIds: [],
      aggression: 0.14,
      cohesion: 0.72,
      loyaltyToPlayer: 1.0,
      grainHeld: 0,
      kills: 0,
      formedTick: 0,
      motto: 'Единство двора и дороги',
    });
  }
  if (!state.factions.some((f) => f.id === 'faction-rival-keep') && state.hubs.some((h) => h.id === 'rival-keep')) {
    state.factions.push({
      id: 'faction-rival-keep',
      name: 'Северная Дружина',
      control: 'autonomous',
      color: '#c26a52',
      hubIds: ['rival-keep'],
      memberIds: [],
      aggression: 0.42,
      cohesion: 0.68,
      loyaltyToPlayer: 0.22,
      grainHeld: 0,
      kills: 0,
      formedTick: 0,
      motto: 'Хлеб и камень за северным валом',
    });
  }

  for (const h of state.hubs) {
    if (!h.factionId) {
      h.factionId = h.id === 'rival-keep' ? 'faction-rival-keep' : 'faction-player';
    }
  }
  for (const s of state.subjects) {
    if (!s.factionId) {
      const home = getHubById(state, s.homeHubId);
      s.factionId = home?.factionId ?? (s.homeHubId === 'rival-keep' ? 'faction-rival-keep' : 'faction-player');
    }
    if (typeof s.loyalty !== 'number') {
      s.loyalty = s.factionId === 'faction-player' ? 0.78 : 0.34;
    }
    if (typeof s.aggression !== 'number') s.aggression = 0.18;
    if (typeof s.kills !== 'number') s.kills = 0;
  }
}

export function syncFactionMetrics(state: WorldState): void {
  ensureInitialFactions(state);
  for (const f of state.factions) {
    const members = state.subjects.filter((s) => s.alive && s.factionId === f.id);
    const hubs = state.hubs.filter((h) => h.factionId === f.id);
    f.memberIds = members.map((m) => m.id);
    f.hubIds = hubs.map((h) => h.id);
    f.grainHeld = Math.round(
      hubs.reduce((a, h) => a + h.stores.grain, 0) + members.reduce((a, m) => a + m.pack.grain, 0),
    );
    f.aggression = members.length > 0
      ? Number((members.reduce((a, m) => a + (m.aggression ?? 0.15), 0) / members.length).toFixed(2))
      : f.aggression;
    if (!f.leaderId || !members.some((m) => m.id === f.leaderId)) {
      const top = [...members].sort((a, b) => (b.influence ?? 0) - (a.influence ?? 0))[0];
      f.leaderId = top?.id;
    }
  }
  // Remove dead empty autonomous factions except rival-keep if hub still exists
  state.factions = state.factions.filter(
    (f) => f.control === 'player' || f.memberIds.length > 0 || f.hubIds.length > 0,
  );
}

/**
 * Evaluate emergent faction schisms: starving, distant, or distrustful hubs AND
 * disaffected wandering clusters splinter into autonomous non-player-controlled factions.
 */
export function evaluateFactionSplinters(state: WorldState): EmergentFaction[] {
  ensureInitialFactions(state);
  const created: EmergentFaction[] = [];
  if (state.factions.length >= 28) return created;

  const castle = state.hubs.find((h) => h.id === 'castle-central');
  const playerFaction = state.factions.find((f) => f.id === 'faction-player');

  // 1. Hub/outpost secession into an autonomous faction
  for (const hub of state.hubs) {
    if (hub.id === 'castle-central' || hub.factionId !== 'faction-player') continue;
    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (residents.length < 2) continue;
    const avgLoyalty = residents.reduce((a, s) => a + (s.loyalty ?? 0.75), 0) / residents.length;
    const avgEnergy = residents.reduce((a, s) => a + s.energy, 0) / residents.length;
    const distCastle = castle ? dist2(hub.pos, castle.pos) : 0;
    const frictionMax = Math.max(
      0,
      ...Object.values(state.hubRelations ?? {})
        .filter((r) => r.hubA === hub.id || r.hubB === hub.id)
        .map((r) => r.friction),
    );
    const shouldSplit =
      avgLoyalty < 0.44 ||
      (hub.stores.grain < 24 && avgEnergy < 0.56) ||
      (hub.isEmergent && distCastle > 46 && avgLoyalty < 0.62) ||
      frictionMax >= 0.52;
    if (!shouldSplit) continue;

    const fid = `faction-auto-${state.nextId++}`;
    const prefix = FACTION_PREFIXES[(state.factions.length + state.schismsCount) % FACTION_PREFIXES.length];
    const color = AUTONOMOUS_FACTION_COLORS[state.factions.length % AUTONOMOUS_FACTION_COLORS.length];
    const leader = [...residents].sort((a, b) => (b.influence ?? 0) - (a.influence ?? 0))[0];
    const faction: EmergentFaction = {
      id: fid,
      name: `${prefix} «${hub.name}»`,
      control: 'autonomous',
      color,
      leaderId: leader?.id,
      hubIds: [hub.id],
      memberIds: residents.map((r) => r.id),
      aggression: clamp01(0.45 + (1 - avgEnergy) * 0.4 + frictionMax * 0.25),
      cohesion: 0.68,
      loyaltyToPlayer: clamp01(avgLoyalty * 0.45),
      grainHeld: Math.round(hub.stores.grain),
      kills: 0,
      formedTick: state.tick,
      motto: hub.stores.grain < 26 ? 'Добудем хлеб силой' : 'Сами себе хозяева',
    };
    hub.factionId = fid;
    for (const r of residents) {
      r.factionId = fid;
      r.loyalty = 0.58;
      // Do NOT inject suicidal rage when granary still holds food!
      r.aggression = clamp01((r.aggression ?? 0.2) + (hub.stores.grain < 24 ? 0.16 : 0.06));
    }
    if (playerFaction) {
      playerFaction.cohesion = clamp01(playerFaction.cohesion - 0.06);
    }
    if (leader) recordDeed(leader, `Отколол «${faction.name}»`, 2.0);
    state.factions.push(faction);
    state.schismsCount = (state.schismsCount ?? 0) + 1;
    created.push(faction);
    bumpHubContextVersion(state, hub.id);
    bumpHubContextVersion(state, 'castle-central');
    recordConflictOrigin(state, {
      categories: ['local_internal', 'political'],
      hubA: hub.id,
      hubB: 'castle-central',
      actorIds: residents.map((r) => r.id).slice(0, 6),
      immediateReason: hub.stores.grain < 26 ? 'раскол из-за дефицита зерна' : 'раскол и провозглашение независимости',
      politicalMotives: ['secession', 'autonomy'],
      resolution: 'split',
      outcomeNote: `Образована автономная фракция «${faction.name}»`,
    });

    pushCausal(state, {
      kind: 'conflict',
      actorIds: residents.map((r) => r.id),
      location: { ...hub.pos },
      causeIds: [],
      objectiveSummary: `Раскол: образована новая неподконтрольная фракция «${faction.name}» (${residents.length} бойцов).`,
      perceivedSummary: hub.stores.grain < 26
        ? 'Из-за нехватки зерна поселение вышло из-под контроля союза и готово к набегам.'
        : 'Дальний узел провозгласил независимость и перестал подчиняться центру.',
      mechanism: 'Эмерджентное отделение автономной фракции',
    });
    if (state.factions.length >= 28) break;
  }

  // 2. Disaffected rogue band split — ONLY from established factions with real cooldown (NEVER endlessly re-splitting existing rebel bands!)
  if (state.factions.length < 24) {
    const dissidents = state.subjects.filter((s) => {
      if (!s.alive || s.expeditionId) return false;
      if ((s.loyalty ?? 0.7) >= 0.44 || (s.energy >= 0.62 && (s.aggression ?? 0) < 0.44)) return false;
      const curFac = state.factions.find((f) => f.id === s.factionId);
      // Do NOT recycle members who already broke away into a young rogue band!
      if (s.factionId?.startsWith('faction-band-') && (!curFac || state.tick - curFac.formedTick < 240)) return false;
      return true;
    });
    if (dissidents.length >= 3) {
      const sourceFac = dissidents[0].factionId;
      const recentFromSameSource = state.factions.some(
        (f) => f.id.startsWith('faction-band-') && state.tick - f.formedTick < 140 && f.motto.includes(sourceFac ?? ''),
      );
      const sameSource = dissidents.filter((d) => d.factionId === sourceFac);
      if (sameSource.length >= 3 && !recentFromSameSource) {
        const bandCap = state.subjects.filter((s) => s.alive).length >= 120 ? 6 : 4;
        const band = sameSource.slice(0, bandCap);
        const fid = `faction-band-${state.nextId++}`;
        const leader = band[0];
        const homeHub = getHubById(state, leader.homeHubId);
        const place = homeHub?.name ?? generateProceduralPlaceName(leader.pos, state.seed + 211, state.tick);
        const faction: EmergentFaction = {
          id: fid,
          name: `Вольница «${place}»`,
          control: 'autonomous',
          color: AUTONOMOUS_FACTION_COLORS[state.factions.length % AUTONOMOUS_FACTION_COLORS.length],
          leaderId: leader.id,
          hubIds: [],
          memberIds: band.map((b) => b.id),
          aggression: 0.64,
          cohesion: 0.64,
          loyaltyToPlayer: 0.14,
          grainHeld: Math.round(band.reduce((a, b) => a + b.pack.grain, 0)),
          kills: 0,
          formedTick: state.tick,
          motto: `Голод не знает клятв (${sourceFac ?? 'неизвестно'})`,
        };
        for (const b of band) {
          b.factionId = fid;
          b.loyalty = 0.56; // cohesive inside their new band until new grievances arise!
          b.aggression = clamp01((b.aggression ?? 0.3) + 0.25);
        }
        recordDeed(leader, `Возглавил мятежную «${faction.name}»`, 1.8);
        state.factions.push(faction);
        state.schismsCount = (state.schismsCount ?? 0) + 1;
        created.push(faction);
        pushCausal(state, {
          kind: 'conflict',
          actorIds: band.map((b) => b.id),
          location: { ...leader.pos },
          causeIds: [],
          objectiveSummary: `Мятеж: от ${sourceFac ?? 'союза'} откололась банда «${faction.name}» (${band.length} чел.).`,
          perceivedSummary: 'Голодные и недовольные жители объединились вокруг нового предводителя.',
          mechanism: 'Внутрифракционный раскол (однократный для новых причин)',
        });
      }
    }
  }

  syncFactionMetrics(state);
  return created;
}

/**
 * Resolve real physical interfaction & intrafaction combat over food and territory,
 * conserving grain via looting, applying tool bonuses, mortality, and vengeance memories.
 */
export function stepCombatAndRaids(state: WorldState, _dt: number): ActiveSkirmish[] {
  ensureInitialFactions(state);
  state.skirmishes = state.skirmishes.filter((k) => k.endsTick > state.tick);

  const alive = state.subjects.filter((s) => s.alive);
  const newSkirmishes: ActiveSkirmish[] = [];

  // Update each subject's live aggression, starvation duration & loyalty from RZX + hunger + local grain scarcity
  for (const s of alive) {
    const home = getHubById(state, s.homeHubId);
    const localGrain = home?.stores.grain ?? 20;
    const hungerDrive = Math.max(0, 0.72 - s.energy);
    if ((s.species ?? 'human') !== 'undead' && s.energy < 0.28 && localGrain < 6) {
      s.starvationTicks = (s.starvationTicks ?? 0) + 6;
    } else if (s.energy > 0.45) {
      s.starvationTicks = Math.max(0, (s.starvationTicks ?? 0) - 4);
    }
    const sp = s.species ?? s.biology?.species ?? 'human';
    const isControlledUndead =
      sp === 'undead' &&
      Boolean(
        state.undeadControlBonds?.some(
          (b) =>
            b.undeadId === s.id &&
            (b.stage === 'bond_formed' || b.stage === 'partial_obedience' || b.stage === 'stable_control' || b.stage === 'group_control'),
        ),
      );
    const rzxDrive =
      s.rzx.limbic.threat * 0.42 +
      s.rzx.limbic.arousal * 0.25 +
      Math.max(0, -s.rzx.limbic.valence) * 0.28 +
      (s.rzx.activeOperators.includes('NOISE') || s.rzx.activeOperators.includes('GLITCH') ? 0.12 : 0);
    const scarcityDrive = sp === 'undead' ? 0 : (localGrain < 48 ? clamp01((48 - localGrain) / 48) * 0.44 : 0);
    const speciesFloor =
      sp === 'undead' ? (isControlledUndead ? 0.25 : 0.84) : sp === 'orc' ? 0.48 : sp === 'elf' ? 0.16 : 0.2;
    s.aggression = clamp01(Math.max(speciesFloor, rzxDrive * 0.58 + (sp === 'undead' ? 0 : hungerDrive * 0.72) + scarcityDrive));
    if (sp !== 'undead' && (localGrain < 40 || s.energy < 0.54)) {
      s.loyalty = clamp01((s.loyalty ?? 0.7) - 0.028);
    } else if (s.factionId === 'faction-player' && localGrain > 74 && s.energy > 0.76) {
      s.loyalty = clamp01((s.loyalty ?? 0.7) + 0.006);
    }
  }

  // Hungry autonomous faction members evaluate raids via RZX (Mirror + PFC + DialecticField + Memory)
  // rather than blunt energy thresholds — preserving full species conflict potential!
  for (const s of alive) {
    const fac = state.factions.find((f) => f.id === s.factionId);
    if (!fac || fac.control !== 'autonomous' || s.expeditionId || s.pilotingTransportId) continue;
    const isHostile = (ownerFacId: string) =>
      ownerFacId !== s.factionId &&
      (fac.diplomacy?.[ownerFacId] === 'war' ||
        ((s.aggression ?? 0) >= 0.48 &&
          s.rzx.prefrontal.inhibition < 0.72 &&
          s.rzx.limbic.threat >= 0.28));

    // 1. Check nearby hostile supply carts & river barges to intercept and loot
    const targetCart = state.carts.find((c) => {
      const hasCargo = c.cargo.grain + c.cargo.timber + c.cargo.stone + c.cargo.water > 0;
      return hasCargo && isHostile(c.ownerFactionId ?? 'faction-player') && dist2(s.pos, c.pos) <= 95;
    });
    const targetBarge = !targetCart
      ? (state.barges ?? []).find((b) => {
          const hasCargo = b.cargo.grain + b.cargo.timber + b.cargo.stone + b.cargo.water > 0;
          return hasCargo && isHostile(b.ownerFactionId ?? 'faction-player') && dist2(s.pos, { x: b.x, z: riverCenterZ(b.x) }) <= 95;
        })
      : undefined;
    if (targetCart || targetBarge) {
      const tPos = targetCart ? targetCart.pos : { x: targetBarge!.x, z: riverCenterZ(targetBarge!.x) };
      requestNpcDirective(state, s, {
        proposerModule: 'world:stepCombatAndRaids',
        actionKind: 'patrol',
        intentCategory: 'combat',
        targetId: (targetCart ?? targetBarge)!.id,
        targetPos: { ...tPos },
        priority: 0.78,
        expectedOutcome: 0.65,
        risk: 0.42,
        reasonRu: 'перехват вражеского обоза',
        forceOnCrisisReflex: true,
      });
      if (dist2(s.pos, tPos) <= 10.5) {
        raidTransport(state, (targetCart ?? targetBarge)!.id, s.id);
      }
      continue;
    }

    // 2. Otherwise deliberate raiding rich hostile settlement granaries — OR undead actively hunt living hubs!
    const sSp = s.species ?? s.biology?.species ?? 'human';
    const isControlled =
      sSp === 'undead' &&
      Boolean(
        state.undeadControlBonds?.some(
          (b) =>
            b.undeadId === s.id &&
            (b.stage === 'bond_formed' || b.stage === 'partial_obedience' || b.stage === 'stable_control' || b.stage === 'group_control'),
        ),
      );
    const undeadHuntTrigger = sSp === 'undead' && !isControlled && (s.aggression ?? 0) >= 0.6;
    const candidateHub = state.hubs
      .filter((h) => {
        if (h.factionId === s.factionId) return false;
        if (undeadHuntTrigger) return (h.foundingSpecies ?? 'human') !== 'undead';
        return fac.diplomacy?.[h.factionId ?? ''] !== 'alliance' && fac.suzerainId !== h.factionId && h.stores.grain >= 14;
      })
      .sort((a, b) => dist2(a.pos, s.pos) - dist2(b.pos, s.pos))[0];

    let allowHubRaid = undeadHuntTrigger;
    if (!undeadHuntTrigger && candidateHub && ((s.aggression ?? 0) >= 0.34 || s.energy < 0.72 || fac.diplomacy?.[candidateHub.factionId ?? ''] === 'war')) {
      const defenders = alive.filter((o) => o.homeHubId === candidateHub.id).length;
      const allies = alive.filter((o) => o.factionId === s.factionId && dist2(o.pos, s.pos) <= 55).length || 1;
      const strengthRatio = defenders / Math.max(1, allies);
      const trustVals = alive
        .filter((o) => o.homeHubId === candidateHub.id)
        .map((o) => s.relations[o.id]?.trust ?? 0.38);
      const avgTrust = trustVals.length > 0 ? trustVals.reduce((acc, v) => acc + v, 0) / trustVals.length : 0.38;
      const delib = evaluateRzxRaidOrConflictDeliberation(
        s,
        candidateHub.id,
        candidateHub.stores.grain,
        fac.diplomacy?.[candidateHub.factionId ?? ''],
        avgTrust,
        strengthRatio,
        state.ablation.memoryEnabled,
        state.ablation.rzxPfcEnabled !== false,
        state.ablation.rzxMirrorEnabled !== false,
      );
      allowHubRaid = delib.allowRaid;
      if (s.rzx.lastDecisionTrace) {
        s.rzx.lastDecisionTrace.pfcReason = delib.reason;
      }
      if (!allowHubRaid && delib.chosenStrategy === 'forage' && dist2(s.pos, candidateHub.pos) > 30) {
        const home = getHubById(state, s.homeHubId);
        if (home) {
          requestNpcDirective(state, s, {
            proposerModule: 'world:raidDeliberationFallback',
            actionKind: 'forage',
            intentCategory: 'economic',
            targetId: home.id,
            targetPos: { ...home.pos },
            priority: 0.62,
            expectedOutcome: 0.7,
            risk: 0.12,
            reasonRu: 'отказ PFC от рейда → сбор у дома',
          });
        }
      }
    }

    if (allowHubRaid && candidateHub) {
      const targetHub = candidateHub;
      // Tactical movement diversity for undead: solo stalk, pack hunt, horde push, or flanking offset
      const allyCountNear = undeadHuntTrigger
        ? alive.filter((p) => p.id !== s.id && p.factionId === s.factionId && dist2(p.pos, s.pos) <= 45).length
        : 0;
      const flankAng = ((hashString(s.id) + Math.floor(state.tick / 12)) % 12) * ((Math.PI * 2) / 12);
      const offsetR = undeadHuntTrigger && allyCountNear < 2 ? 9 : allyCountNear >= 4 ? 0 : 4.5;
      s.targetHubId = targetHub.id;
      requestNpcDirective(state, s, {
        proposerModule: 'world:stepCombatAndRaids',
        actionKind: 'patrol',
        intentCategory: 'combat',
        targetId: targetHub.id,
        targetPos: { x: targetHub.pos.x + Math.cos(flankAng) * offsetR, z: targetHub.pos.z + Math.sin(flankAng) * offsetR },
        priority: 0.82,
        expectedOutcome: 0.64,
        risk: 0.45,
        reasonRu: `рейд на «${targetHub.name}»`,
        forceOnCrisisReflex: true,
      });
      if (dist2(s.pos, targetHub.pos) <= targetHub.radius + 4.5) {
        if (undeadHuntTrigger) {
          // Undead pressure defenders & contaminate stores rather than eating grain
          targetHub.shelterLevel = clamp01(targetHub.shelterLevel - 0.015);
          continue;
        }
        const loot = Math.min(targetHub.stores.grain, 6);
        targetHub.stores.grain -= loot;
        s.pack.grain += loot;
        if (s.energy < 0.6 && s.pack.grain >= 1) {
          s.pack.grain -= 1;
          s.energy = clamp01(s.energy + 0.35);
        }
        state.foodRaidsCount = (state.foodRaidsCount ?? 0) + 1;
        commitExecutionFeedback(state, s, {
          expected: 0.62,
          actual: loot >= 3 ? 0.78 : 0.25,
          outcomeKind: loot >= 3 ? 'success' : 'partial',
          selfCaused: true,
          actionKind: 'patrol',
          intentCategory: 'combat',
          note: `рейд на «${targetHub.name}» (+${loot} зерна)`,
          location: { ...targetHub.pos },
        });
        pushCausal(state, {
          kind: 'conflict',
          actorIds: [s.id],
          location: { ...targetHub.pos },
          causeIds: [],
          objectiveSummary: `Набег за едой: ${s.name} (${fac.name}) вынес ${loot} зерна из «${targetHub.name}».`,
          perceivedSummary: 'Автономный рейд по итогам оценки RZX (Mirror/PFC/DialecticField).',
          mechanism: 'RZX-осознанный рейд автономной фракции',
        });
      }
    }
  }

  // Pairwise physical clashes (both interfaction and intrafaction brawls for food)
  let battlesThisTick = 0;
  const engagedThisTick = new Set<string>();
  for (let i = 0; i < alive.length && battlesThisTick < 8; i++) {
    const a = alive[i];
    if (!a.alive || engagedThisTick.has(a.id)) continue;
    const facA = state.factions.find((f) => f.id === a.factionId);
    const homeA = getHubById(state, a.homeHubId);
    const aTools = (homeA?.stores.tools ?? 0) > 0 ? 1 : 0;

    for (let j = i + 1; j < alive.length; j++) {
      const b = alive[j];
      if (!b.alive || engagedThisTick.has(b.id) || engagedThisTick.has(a.id)) continue;
      if ((a.aggression ?? 0) < 0.38 && (b.aggression ?? 0) < 0.38) continue;
      const d = dist2(a.pos, b.pos);
      if (d > 14.0) continue;

      const spA = a.species ?? a.biology?.species ?? 'human';
      const spB = b.species ?? b.biology?.species ?? 'human';
      const sameFaction = a.factionId === b.factionId;
      const facB = state.factions.find((f) => f.id === b.factionId);
      const rel = a.relations[b.id];
      const homeGrain = Math.min(homeA?.stores.grain ?? 25, getHubById(state, b.homeHubId)?.stores.grain ?? 25);

      const intentMap = (state as unknown as { worldAutonomy?: { conflictIntents?: Record<string, { intent?: string; tick?: number }> } }).worldAutonomy?.conflictIntents;
      const intA = intentMap?.[a.id];
      const intB = intentMap?.[b.id];
      const aAttacking = intA && state.tick - (intA.tick ?? 0) <= 18 && intA.intent === 'attack';
      const bAttacking = intB && state.tick - (intB.tick ?? 0) <= 18 && intB.intent === 'attack';

      // Gravely wounded living NPCs try to disengage and fall back home unless an aggressive foe is already pressing them
      const aPressing = aAttacking || (a.integrity >= 0.3 && (a.aggression ?? 0) >= 0.38 && !sameFaction && d <= 8.0);
      const bPressing = bAttacking || (b.integrity >= 0.3 && (b.aggression ?? 0) >= 0.38 && !sameFaction && d <= 8.0);
      if (spA !== 'undead' && a.integrity < 0.3 && !bPressing) {
        if (homeA) {
          triggerEmergencyReflex(state, a, 'world:combatDisengage', 'withdraw', 'retreat', { ...homeA.pos }, 'тяжёлое ранение — отход домой');
        }
        continue;
      }
      if (spB !== 'undead' && b.integrity < 0.3 && !aPressing) {
        const homeB = getHubById(state, b.homeHubId);
        if (homeB) {
          triggerEmergencyReflex(state, b, 'world:combatDisengage', 'withdraw', 'retreat', { ...homeB.pos }, 'тяжёлое ранение — отход домой');
        }
        continue;
      }

      const mirrorA = state.ablation.rzxMirrorEnabled !== false ? a.rzx.mirror[b.id] : undefined;
      const mirrorB = state.ablation.rzxMirrorEnabled !== false ? b.rzx.mirror[a.id] : undefined;
      const trustAB = mirrorA?.perceivedTrustworthiness ?? rel?.trust ?? 0.42;
      const trustBA = mirrorB?.perceivedTrustworthiness ?? b.relations[a.id]?.trust ?? 0.42;
      const dipAB = facA?.diplomacy?.[b.factionId ?? ''];
      const dipBA = facB?.diplomacy?.[a.factionId ?? ''];
      const atWarAB = dipAB === 'war' || dipBA === 'war';
      const treatyPeace =
        !atWarAB &&
        (dipAB === 'alliance' || dipAB === 'suzerain' || dipAB === 'vassal' || dipBA === 'alliance' || dipBA === 'suzerain' || dipBA === 'vassal');
      const pfcRestraintA = state.ablation.rzxPfcEnabled !== false ? a.rzx.prefrontal.inhibition * (1 - clamp01(a.rzx.limbic.threat) * 0.48) : 0;
      const pfcRestraintB = state.ablation.rzxPfcEnabled !== false ? b.rzx.prefrontal.inhibition * (1 - clamp01(b.rzx.limbic.threat) * 0.48) : 0;

      // Active economic work competes fairly with casual non-war aggression (never blocks real wars or direct attacks!)
      const aAct = a.rzx?.sharedIntent?.actionKind;
      const bAct = b.rzx?.sharedIntent?.actionKind;
      const aWorking = aAct === 'forage' || aAct === 'fell-timber' || aAct === 'quarry-stone' || aAct === 'haul' || aAct === 'build' || aAct === 'craft-tools';
      const bWorking = bAct === 'forage' || bAct === 'fell-timber' || bAct === 'quarry-stone' || bAct === 'haul' || bAct === 'build' || bAct === 'craft-tools';
      const bothWorkingPeacefully = !atWarAB && !aAttacking && !bAttacking && aWorking && bWorking && (spA === 'human' || spA === 'elf') && (spB === 'human' || spB === 'elf') && homeGrain >= 10;
      if (bothWorkingPeacefully) continue;

      // Interfaction skirmishes require real hostility/war OR uninhibited threat-driven RZX escalation (respecting active treaties!)
      const interfactionTrigger =
        !sameFaction &&
        (!treatyPeace || spA === 'undead' || spB === 'undead' || aAttacking || bAttacking) &&
        (atWarAB ||
          ((a.aggression ?? 0) >= 0.44 && pfcRestraintA < 0.6 && trustAB < 0.52) ||
          ((b.aggression ?? 0) >= 0.44 && pfcRestraintB < 0.6 && trustBA < 0.52));

      const intrafactionGrainGate = spA === 'human' || spB === 'human' ? 16 : spA === 'elf' || spB === 'elf' ? 12 : 34;
      const intrafactionTrigger =
        sameFaction &&
        d <= 10.0 &&
        (homeGrain < intrafactionGrainGate || a.energy < 0.42 || b.energy < 0.42) &&
        ((a.aggression ?? 0) >= 0.58 || (b.aggression ?? 0) >= 0.58) &&
        ((rel?.wariness ?? 0) >= 0.35 || (rel?.trust ?? 0.5) <= 0.35 || (a.loyalty ?? 0.7) < 0.45 || (b.loyalty ?? 0.7) < 0.45);

      const bothDeescalating =
        !aAttacking &&
        !bAttacking &&
        intA &&
        intB &&
        (intA.intent === 'flee' || intA.intent === 'retreat' || intA.intent === 'negotiate') &&
        (intB.intent === 'flee' || intB.intent === 'retreat' || intB.intent === 'negotiate');
      if (bothDeescalating) continue;

      if (!interfactionTrigger && !intrafactionTrigger && !aAttacking && !bAttacking) continue;

      const ibEnabled = state.ablation?.integratedBehaviorEnabled !== false;
      const aUnconscious = a.physiology?.consciousness === 'unconscious' || a.physiology?.posture === 'incapacitated';
      const bUnconscious = b.physiology?.consciousness === 'unconscious' || b.physiology?.posture === 'incapacitated';
      if (aUnconscious && bUnconscious) continue;

      let vmA: ReturnType<typeof evaluateViolenceMotivation> | null = null;
      let vmB: ReturnType<typeof evaluateViolenceMotivation> | null = null;
      if (ibEnabled) {
        vmA = aUnconscious ? null : evaluateViolenceMotivation(state, a, b);
        vmB = bUnconscious ? null : evaluateViolenceMotivation(state, b, a);
        const aWantsAttack = vmA?.recommendedStrategy === 'attack_armed' || vmA?.recommendedStrategy === 'attack_unarmed';
        const bWantsAttack = vmB?.recommendedStrategy === 'attack_armed' || vmB?.recommendedStrategy === 'attack_unarmed';
        // 5-layer violence motivation filter: anger alone without combat commitment does not force a fight!
        const activeMeleeEngaged = a.physiology?.lastAttackerId === b.id || b.physiology?.lastAttackerId === a.id;
        const acuteCloseClash = d <= 5.0 && (activeMeleeEngaged || a.rzx.limbic.threat >= 0.82 || b.rzx.limbic.threat >= 0.82);
        if (!atWarAB && !aAttacking && !bAttacking && !acuteCloseClash) {
          if (vmA?.recommendedStrategy === 'search_weapon' && vmA.harmIntentLevel === 'kill') {
            initiateWeaponSearchForIntent(state, a, b, vmA.reasonRu);
          }
          if (vmB?.recommendedStrategy === 'search_weapon' && vmB.harmIntentLevel === 'kill') {
            initiateWeaponSearchForIntent(state, b, a, vmB.reasonRu);
          }
          if (!aWantsAttack && !bWantsAttack) continue;
        }
      }

      const kind: CombatKind = sameFaction ? 'intrafaction' : 'interfaction';
      const useLegacy = isLegacyWeaponBonusEnabled(state);
      let eqADmg = 0;
      let eqBDmg = 0;
      let eqARes = 0;
      let eqBRes = 0;
      if (useLegacy) {
        eqADmg = aTools * 3.0;
        eqBDmg = ((getHubById(state, b.homeHubId)?.stores.tools ?? 0) > 0 ? 1 : 0) * 2.6;
      } else {
        const eqA = getEquippedCombatBonuses(state, a);
        const eqB = getEquippedCombatBonuses(state, b);
        eqADmg = eqA.damageBonus;
        eqBDmg = eqB.damageBonus;
        eqARes = eqA.defenseBonus;
        eqBRes = eqB.defenseBonus;
        wearEquippedGear(state, a, 1.5);
        wearEquippedGear(state, b, 1.5);
      }

      const unarmedA = !useLegacy && eqADmg <= 0;
      const unarmedB = !useLegacy && eqBDmg <= 0;

      // Mark both participants engaged this tick so one NPC cannot be pile-on killed in a single tick
      engagedThisTick.add(a.id);
      engagedThisTick.add(b.id);

      // Routine intra-faction food brawls among living faction-mates yield non-lethally unless extreme aggression
      const lethalAllowed =
        !sameFaction ||
        spA === 'undead' ||
        spB === 'undead' ||
        (a.aggression ?? 0) >= 0.78 ||
        (b.aggression ?? 0) >= 0.78 ||
        vmA?.harmIntentLevel === 'kill' ||
        vmB?.harmIntentLevel === 'kill';
      const dmgFloor = lethalAllowed ? 0 : 0.14;

      let attackerWonExchange = true;
      if (ibEnabled && d <= 4.2) {
        // Authoritative directional melee strike physics with facing cone, reach, armor, bleeding, knockdown & witness traces
        if (!aUnconscious) {
          a.heading = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z);
        }
        if (!bUnconscious) {
          b.heading = Math.atan2(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
        }
        const strikeA = !aUnconscious
          ? resolveDirectionalStrike(state, {
              attacker: a,
              defender: b,
              nearbyActors: alive,
              violenceIntent: vmA && vmA.harmIntentLevel !== 'none' ? vmA.harmIntentLevel : lethalAllowed ? 'kill' : 'inflict_pain',
              forceUseWeapon: !unarmedA && ((vmA?.willingnessToUseWeapon ?? 0.6) >= 0.4),
            })
          : null;
        if (b.integrity < dmgFloor) b.integrity = dmgFloor;
        const strikeB =
          b.alive && !bUnconscious && b.physiology?.consciousness !== 'unconscious'
            ? resolveDirectionalStrike(state, {
                attacker: b,
                defender: a,
                nearbyActors: alive,
                violenceIntent: vmB && vmB.harmIntentLevel !== 'none' ? vmB.harmIntentLevel : lethalAllowed ? 'kill' : 'inflict_pain',
                forceUseWeapon: !unarmedB && ((vmB?.willingnessToUseWeapon ?? 0.6) >= 0.4),
              })
            : null;
        if (a.integrity < dmgFloor) a.integrity = dmgFloor;
        if (eqARes >= 0.1 || eqBRes >= 0.1) {
          ensureCivilizationState(state).telemetry.armorMitigatedHits += 1;
        }
        attackerWonExchange = (strikeA?.incident.damage ?? 0) >= (strikeB?.incident.damage ?? 0);
      } else {
        const exch = resolveBalancedCombatExchange({
          attackerSpecies: spA,
          defenderSpecies: spB,
          attackerIntegrity: a.integrity,
          defenderIntegrity: b.integrity,
          attackerEnergy: a.energy,
          defenderEnergy: b.energy,
          attackerHydration: a.hydration,
          defenderHydration: b.hydration,
          attackerFatigue: a.fatigue,
          defenderFatigue: b.fatigue,
          attackerAggression: a.aggression ?? 0.4,
          defenderAggression: b.aggression ?? 0.4,
          attackerWeaponDamage: eqADmg,
          defenderWeaponDamage: eqBDmg,
          attackerArmorBonus: eqARes,
          defenderArmorBonus: eqBRes,
          attackerUnarmed: unarmedA,
          defenderUnarmed: unarmedB,
          seed: state.seed + state.tick * 131 + i * 37 + j * 17 + Math.round((a.integrity + b.integrity) * 1000),
        });
        if (eqARes >= 0.1 || eqBRes >= 0.1) {
          ensureCivilizationState(state).telemetry.armorMitigatedHits += 1;
        }
        b.integrity = Math.max(dmgFloor, clamp01(b.integrity - exch.damageToDefender));
        a.integrity = Math.max(dmgFloor, clamp01(a.integrity - exch.damageToAttacker));
        applyLocalizedCombatInjury(state, b, exch.damageToDefender, { isUnarmed: unarmedA, isWeapon: !unarmedA && eqADmg > 0, attackerName: a.name });
        applyLocalizedCombatInjury(state, a, exch.damageToAttacker, { isUnarmed: unarmedB, isWeapon: !unarmedB && eqBDmg > 0, attackerName: b.name });
        if (spA !== 'undead') a.fatigue = clamp01(a.fatigue + exch.attackerFatigueDelta);
        else a.fatigue = 0;
        if (spB !== 'undead') b.fatigue = clamp01(b.fatigue + exch.defenderFatigueDelta);
        else b.fatigue = 0;
        attackerWonExchange = exch.attackerWonExchange;
      }

      const victor =
        b.integrity <= 0.02 && a.integrity > 0.02
          ? a
          : a.integrity <= 0.02 && b.integrity > 0.02
            ? b
            : attackerWonExchange
              ? a
              : b;
      const loser = victor.id === a.id ? b : a;
      const victorFac = victor.id === a.id ? facA : facB;
      if (spA !== 'undead') a.energy = clamp01(a.energy - 0.025);
      if (spB !== 'undead') b.energy = clamp01(b.energy - 0.025);

      // Conserved grain looting from defeated unit (or enemy hub nearby)
      let grainLooted = 0;
      if (loser.pack.grain > 0) {
        grainLooted = Math.min(loser.pack.grain, 2);
        loser.pack.grain -= grainLooted;
        victor.pack.grain += grainLooted;
      } else {
        const loserHub = getHubById(state, loser.homeHubId);
        if (loserHub && loserHub.stores.grain >= 2 && !sameFaction) {
          grainLooted = 2;
          loserHub.stores.grain -= 2;
          victor.pack.grain += 2;
        }
      }
      if (grainLooted > 0 && victor.energy < 0.65 && getEffectiveSpeciesFoodMult(victor) > 0) {
        victor.pack.grain -= 1;
        victor.energy = clamp01(victor.energy + 0.32);
      }

      const casualties: string[] = [];
      if (victor.integrity <= 0.02 && victor.alive) {
        finalizeNpcDeathCleanup(state, victor, `Погиб в ответном ударе от руки ${loser.name}`);
        recordSubjectDeathForUndead(state, victor);
        recordDeathDiagnostic(state, victor, 'combat', `Погиб в ответном ударе от руки ${loser.name}`);
        registerCorpseFromDeath(state, victor, `Погиб в ответном ударе от руки ${loser.name}`, loser.id, loser.factionId);
        casualties.push(victor.id);
        state.combatCasualties = (state.combatCasualties ?? 0) + 1;
      }
      if (loser.integrity <= 0.02 && loser.alive) {
        finalizeNpcDeathCleanup(state, loser, `Погиб в схватке от руки ${victor.name}`);
        recordSubjectDeathForUndead(state, loser);
        recordDeathDiagnostic(state, loser, 'combat', `Погиб в схватке от руки ${victor.name}`);
        const corpse = registerCorpseFromDeath(
          state,
          loser,
          `Погиб в схватке от руки ${victor.name}`,
          victor.id,
          victor.factionId,
        );
        recordBattlefieldCasualty(state, corpse, [
          a.factionId ?? 'faction-player',
          b.factionId ?? 'faction-player',
        ]);
        casualties.push(loser.id);
        state.combatCasualties = (state.combatCasualties ?? 0) + 1;
        victor.kills = (victor.kills ?? 0) + 1;
        if (victorFac) victorFac.kills += 1;
        recordDeed(victor, `Победил ${loser.name} в схватке`, 1.4);
      }

      // Cognitive aftermath: heightened threat, broken trust, local witness memories + event-driven RZX signals
      enqueueRzxEvent(state, loser, 'damage_taken', victor.id, `удар ${victor.name}`);
      enqueueRzxEvent(state, victor, 'attack', loser.id, `схватка с ${loser.name}`);
      if (casualties.length > 0) {
        broadcastRzxEvent(state, loser.pos, 42, 'ally_death', loser.id, loser.name, 20);
      }
      updateAsymmetricRelation(victor, loser.id, state.tick, -0.22, -0.15, 0.35);
      updateAsymmetricRelation(loser, victor.id, state.tick, -0.35, -0.28, 0.45);
      victor.talkPulse = 1.0;
      loser.talkPulse = 1.0;
      if (!sameFaction && a.homeHubId !== b.homeHubId) {
        updateHubRelation(state, a.homeHubId, b.homeHubId, -0.06, 0.12);
      }

      const summary =
        kind === 'intrafaction'
          ? `Внутрифракц. бой: ${victor.name} vs ${loser.name} (${facA?.name ?? 'община'})${grainLooted > 0 ? `, отнято зерна: ${grainLooted}` : ''}${casualties.length ? ', гибель' : ''}.`
          : `Межфракц. бой: ${victor.name} (${victorFac?.name ?? '?'}) vs ${loser.name}${grainLooted > 0 ? `, добыча: ${grainLooted} зерна` : ''}${casualties.length ? ', гибель' : ''}.`;

      const skirmish: ActiveSkirmish = {
        id: `sk-${state.nextId++}`,
        kind,
        attackerId: a.id,
        defenderId: b.id,
        attackerFactionId: a.factionId ?? 'faction-player',
        defenderFactionId: b.factionId ?? 'faction-player',
        location: { x: (a.pos.x + b.pos.x) * 0.5, z: (a.pos.z + b.pos.z) * 0.5 },
        startedTick: state.tick,
        endsTick: state.tick + 22,
        grainLooted,
        casualties,
        summary,
      };
      state.skirmishes.push(skirmish);
      if (state.skirmishes.length > 18) state.skirmishes.shift();
      newSkirmishes.push(skirmish);
      if (grainLooted > 0) state.foodRaidsCount = (state.foodRaidsCount ?? 0) + 1;

      // Multi-label Conflict Origin Attribution (never forces a single bucket!)
      {
        const pe = ensurePoliticalEscalationState(state);
        const hubAObj = getHubById(state, a.homeHubId);
        const hubBObj = getHubById(state, b.homeHubId);
        const hubDist = hubAObj && hubBObj && hubAObj.id !== hubBObj.id ? dist2(hubAObj.pos, hubBObj.pos) : 0;
        const cats: ConflictOriginCategory[] = [];
        if (sameFaction) {
          cats.push('local_internal', 'personal');
        } else {
          if (hubAObj?.id === hubBObj?.id) cats.push('local_internal');
          else cats.push(hubDist < 85 ? 'neighbor_settlement' : 'distant_settlement');
          if ((a.aggression ?? 0) >= 0.55 || grainLooted > 0) cats.push('personal');
        }
        const paRels = ((state.politicsAndArmies as { relations?: Record<string, { hubA: string; hubB: string; tags: string[] }> } | undefined)?.relations) ?? {};
        const atWarAB =
          Boolean(facA && facB && facA.diplomacy?.[facB.id] === 'war') ||
          Object.values(paRels).some(
            (e) =>
              ((e.hubA === a.homeHubId && e.hubB === b.homeHubId) ||
                (e.hubA === b.homeHubId && e.hubB === a.homeHubId)) &&
              e.tags.includes('war'),
          );
        const lRel = !sameFaction && a.homeHubId !== b.homeHubId
          ? getOrCreateLeaderRelation(state, a.homeHubId, b.homeHubId)
          : undefined;
        const violatedBel = (pe.hubBeliefs[a.homeHubId] ?? []).find(
          (bel) => bel.otherHubId === b.homeHubId && (bel.perceivedStatus === 'violated' || bel.perceivedStatus === 'disputed'),
        );
        const desyncMsg = pe.messages.find(
          (m) =>
            ((m.fromHubId === a.homeHubId && m.toHubId === b.homeHubId) ||
              (m.fromHubId === b.homeHubId && m.toHubId === a.homeHubId)) &&
            (m.status === 'delivered_late' || m.status === 'distorted' || m.status === 'misinterpreted' || m.status === 'context_changed'),
        );
        if (atWarAB || (lRel && (lRel.historicalGrudge >= 0.4 || lRel.suspicion >= 0.5))) cats.push('political');
        if (lRel && 1 - lRel.culturalAffinity >= 0.3) cats.push('cultural_gap');
        if (violatedBel) cats.push('broken_obligation');
        if (desyncMsg) cats.push('info_desync');
        recordConflictOrigin(state, {
          categories: cats,
          hubA: a.homeHubId,
          hubB: b.homeHubId,
          actorIds: [a.id, b.id],
          immediateReason: summary,
          precedingEventIds: violatedBel ? [violatedBel.eventId] : [],
          brokenObligation: Boolean(violatedBel),
          infoDelayTicks: desyncMsg?.deliveredTick ? Math.max(0, desyncMsg.deliveredTick - desyncMsg.expectedTick) : 0,
          infoDistortion: desyncMsg?.distortionAmount ?? 0,
          politicalMotives: atWarAB ? ['active_war'] : lRel && lRel.historicalGrudge >= 0.4 ? ['historical_grudge'] : [],
          resolution: atWarAB ? 'war' : 'local_brawl',
          outcomeNote: casualties.length ? 'схватка с потерями' : 'схватка завершена',
        });
      }

      pushCausal(state, {
        kind: casualties.length ? 'death' : 'conflict',
        actorIds: [a.id, b.id],
        location: { ...skirmish.location },
        causeIds: [],
        objectiveSummary: summary,
        perceivedSummary: kind === 'intrafaction'
          ? 'Даже внутри одной фракции голод и подозрительность доводят до крови.'
          : 'Отряды фракций столкнулись за пищу и влияние.',
        mechanism: kind === 'intrafaction' ? 'Внутрифракционный конфликт за ресурсы' : 'Межфракционное боестолкновение за еду',
      });

      battlesThisTick++;
      break;
    }
  }

  syncFactionMetrics(state);
  return newSkirmishes;
}

function recordDeed(subject: Subject, deed: string, gain: number): void {
  subject.influence = Number(((subject.influence ?? 0) + gain).toFixed(2));
  if (!Array.isArray(subject.deeds)) subject.deeds = [];
  subject.deeds.push(deed);
  if (subject.deeds.length > 6) subject.deeds.shift();
}

/**
 * Discover emergent diplomatic treaties and standoffs purely from real pairwise
 * hub trust, friction, deliveries, and embargo status (zero scripted factions).
 */
export function discoverEmergentTreaties(state: WorldState): EmergentTreaty[] {
  const treaties: EmergentTreaty[] = [];
  for (const rel of Object.values(state.hubRelations ?? {})) {
    const a = getHubById(state, rel.hubA);
    const b = getHubById(state, rel.hubB);
    if (!a || !b) continue;
    if (rel.trust >= 0.72 && rel.friction <= 0.28 && rel.deliveries >= 2) {
      treaties.push({
        id: `tr-${rel.key}-pact`,
        hubA: rel.hubA,
        hubB: rel.hubB,
        kind: 'pact',
        label: 'Пакт взаимопомощи',
        strength: clamp01(rel.trust * 0.7 + (1 - rel.friction) * 0.3),
        formedTick: state.tick,
        evidence: `дов. ${Math.round(rel.trust * 100)}%, дост. ${rel.deliveries}`,
      });
    } else if (rel.trust >= 0.6 && rel.friction <= 0.35 && rel.deliveries >= 1) {
      treaties.push({
        id: `tr-${rel.key}-charter`,
        hubA: rel.hubA,
        hubB: rel.hubB,
        kind: 'trade-charter',
        label: 'Торговая грамота',
        strength: clamp01(rel.trust * 0.65 + (1 - rel.friction) * 0.25),
        formedTick: state.tick,
        evidence: `дов. ${Math.round(rel.trust * 100)}%, трение ${Math.round(rel.friction * 100)}%`,
      });
    } else if (rel.embargo || rel.friction >= 0.6) {
      treaties.push({
        id: `tr-${rel.key}-standoff`,
        hubA: rel.hubA,
        hubB: rel.hubB,
        kind: 'rival-standoff',
        label: 'Пограничное противостояние',
        strength: clamp01(rel.friction),
        formedTick: state.tick,
        evidence: rel.embargo ? 'торговый разрыв' : `трение ${Math.round(rel.friction * 100)}%`,
      });
    }
  }
  return treaties;
}

/**
 * Chart and construct a real procedural polyline road between two unconnected hubs,
 * consuming timber from the payer hub and assigning a supply cart when capacity allows.
 */
export function tryBuildProceduralRoad(state: WorldState, fromHubId: string, toHubId: string): RoadSegment | null {
  if (fromHubId === toHubId) return null;
  if (findRoadBetween(state, fromHubId, toHubId)) return null;
  const hubA = state.hubs.find((h) => h.id === fromHubId);
  const hubB = state.hubs.find((h) => h.id === toHubId);
  if (!hubA || !hubB) return null;
  const payer = hubA.stores.timber >= 4 ? hubA : hubB.stores.timber >= 4 ? hubB : null;
  if (!payer) return null;

  payer.stores.timber -= 4;
  const d = dist2(hubA.pos, hubB.pos);
  const steps = Math.max(3, Math.min(7, Math.round(d / 14)));
  const dx = hubB.pos.x - hubA.pos.x;
  const dz = hubB.pos.z - hubA.pos.z;
  const nx = -dz / Math.max(1, d);
  const nz = dx / Math.max(1, d);
  const curve = ((hashString(`${hubA.id}:${hubB.id}`) % 11) - 5) * 0.9;
  const waypoints: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bend = Math.sin(t * Math.PI) * curve;
    waypoints.push({
      x: Math.round((hubA.pos.x + dx * t + nx * bend) * 10) / 10,
      z: Math.round((hubA.pos.z + dz * t + nz * bend) * 10) / 10,
    });
  }

  const road: RoadSegment = {
    id: `road-proc-${state.nextId++}`,
    fromHubId: hubA.id,
    toHubId: hubB.id,
    waypoints,
    blocked: false,
    wear: 0.14,
    isDynamic: true,
  };
  state.roads.push(road);
  updateHubRelation(state, hubA.id, hubB.id, 0.08, -0.06, 0);

  if (state.carts.length < 24) {
    state.carts.push(
      createCart(
        `cart-proc-${state.nextId++}`,
        `Тракт «${hubB.name}»`,
        hubA.id,
        hubB.id,
        road,
        { grain: 6, timber: 4, stone: 0, water: 2, tools: 0 },
        0.2,
      ),
    );
  }

  pushCausal(state, {
    kind: 'material',
    actorIds: [],
    location: { ...payer.pos },
    causeIds: [],
    objectiveSummary: `Проложен новый тракт «${hubA.name}» — «${hubB.name}» за счёт «${payer.name}» (−4 лес).`,
    perceivedSummary: 'Связаны новые узлы долины; обозы могут ходить напрямую.',
    mechanism: 'Процедурное развитие дорожной сети',
  });
  return road;
}

/**
 * Spawn a localized physical climate/frontier event (flood, windfall, harvest, frost, caravan)
 * that ripples strictly through nearby hubs and witnesses.
 */
export function spawnProceduralWorldEvent(state: WorldState, forcedKind?: WorldEventKind): WorldEvent | null {
  if (!Array.isArray(state.worldEvents)) state.worldEvents = [];
  const kinds: WorldEventKind[] = ['flood', 'windfall', 'bumper-harvest', 'frost-snap', 'caravan'];
  const kind = forcedKind ?? kinds[hashString(`${state.seed}:${state.tick}:${state.day}`) % kinds.length];
  const hub = state.hubs[hashString(`${state.tick}:${kind}`) % state.hubs.length];
  if (!hub) return null;

  let ev: WorldEvent;
  if (kind === 'flood') {
    const fx = Math.round(((hashString(`flood:${state.tick}`) % 90) - 45));
    const fz = Math.round(riverCenterZ(fx));
    state.riverFloodLevel = Math.min(0.7, (state.riverFloodLevel ?? 0) + 0.45);
    ev = {
      id: `wev-${state.nextId++}`,
      kind,
      label: 'Весенний паводок',
      summary: 'Река вышла к кромке берегов; баржи идут осторожнее.',
      location: { x: fx, z: fz },
      radius: 28,
      startedTick: state.tick,
      endsTick: state.tick + 72,
      severity: 0.72,
    };
  } else if (kind === 'windfall') {
    const outerRoad =
      state.roads.find((r) => !r.blocked && r.id !== 'road-castle-east') ??
      state.roads.find((r) => !r.blocked);
    if (outerRoad) outerRoad.wear = Math.min(1, outerRoad.wear + 0.28);
    ev = {
      id: `wev-${state.nextId++}`,
      kind,
      label: 'Бурелом на тракте',
      summary: outerRoad ? `Порывы ветра повредили участок пути.` : 'Ветер ломает ветви в лесах.',
      location: outerRoad?.waypoints[1] ?? { ...hub.pos },
      radius: 24,
      startedTick: state.tick,
      endsTick: state.tick + 56,
      severity: 0.55,
    };
  } else if (kind === 'bumper-harvest') {
    let summaryText = `В «${hub.name}» благоприятная погода ускорила рост посевов.`;
    if (isPhysicalEconomyEnabled(state)) {
      const boosted = boostFieldsFromBumperWeather(state, hub.id);
      summaryText = boosted > 0
        ? `В «${hub.name}» погода ускорила созревание ${boosted} участков поля.`
        : `В «${hub.name}» прошёл тёплый дождь, но активных посевов не оказалось.`;
    } else {
      hub.stores.grain = Math.min(180, hub.stores.grain + 18);
      summaryText = `В «${hub.name}» снято дополнительно +18 зерна.`;
    }
    ev = {
      id: `wev-${state.nextId++}`,
      kind,
      label: 'Богатый урожай',
      summary: summaryText,
      location: { ...hub.pos },
      radius: 20,
      startedTick: state.tick,
      endsTick: state.tick + 60,
      severity: 0.35,
    };
  } else if (kind === 'frost-snap') {
    for (const s of state.subjects) {
      if (s.alive && dist2(s.pos, hub.pos) <= 32) {
        s.warmth = clamp01(s.warmth - 0.14);
      }
    }
    ev = {
      id: `wev-${state.nextId++}`,
      kind,
      label: 'Внезапные заморозки',
      summary: `Холодный фронт прошёл возле «${hub.name}», усиливая тягу к теплу.`,
      location: { ...hub.pos },
      radius: 32,
      startedTick: state.tick,
      endsTick: state.tick + 58,
      severity: 0.65,
    };
  } else {
    hub.stores.tools = Math.min(24, hub.stores.tools + 2);
    hub.stores.grain = Math.min(180, hub.stores.grain + 8);
    ev = {
      id: `wev-${state.nextId++}`,
      kind,
      label: 'Дальний караван',
      summary: `Странствующий обоз привёз в «${hub.name}» +2 инстр. и +8 зерна.`,
      location: { ...hub.pos },
      radius: 18,
      startedTick: state.tick,
      endsTick: state.tick + 48,
      severity: 0.3,
    };
  }

  state.worldEvents.push(ev);
  if (state.worldEvents.length > 8) state.worldEvents.shift();

  // Only residents within local visibility witness the event directly
  for (const s of state.subjects) {
    if (s.alive && dist2(s.pos, ev.location) <= ev.radius + 14) {
      pushMemory(
        s,
        {
          tick: state.tick,
          channel: 'episodic',
          summary: `${ev.label}: ${ev.summary}`,
          sourceId: 'self',
          hopCount: 0,
          confidence: 0.9,
          emotionalCharge: kind === 'bumper-harvest' || kind === 'caravan' ? 0.3 : -0.25,
          salience: 0.82,
          location: { ...ev.location },
          mutated: false,
        },
        state.ablation.memoryEnabled,
        () => `mem-${state.nextId++}`,
      );
    }
  }

  pushCausal(state, {
    kind: 'environment',
    actorIds: [],
    location: { ...ev.location },
    causeIds: [],
    objectiveSummary: `${ev.label}: ${ev.summary}`,
    perceivedSummary: 'Последствия почувствовали только ближайшие жители и склады.',
    mechanism: 'Процедурное событие физической среды',
  });
  return ev;
}

/**
 * Derive a grounded Russian settlement name purely from real physical coordinates,
 * river proximity, terrain height, and world seed (zero hardcoded site lists).
 */
export function generateProceduralPlaceName(pos: Vec2, seed: number, salt = 0): string {
  const h = terrainHeightAt(pos.x, pos.z);
  const rDist = distanceToRiver(pos.x, pos.z) - riverHalfWidth(pos.x);
  const slope = terrainSlope(pos.x, pos.z);

  const absX = Math.abs(pos.x);
  const absZ = Math.abs(pos.z);
  const dirPrefixes =
    absX > absZ * 1.25
      ? pos.x >= 0
        ? ['Восточный', 'Дальневост.', 'Утренний', 'Заречный']
        : ['Западный', 'Вечерний', 'Крайний', 'Хвойный']
      : pos.z < 0
        ? ['Северный', 'Ветреный', 'Студёный', 'Верхний']
        : ['Южный', 'Тёплый', 'Тихий', 'Нижний'];

  const riverNouns = ['Брод', 'Плёс', 'Заводь', 'Берег', 'Излучина'];
  const highNouns = ['Гребень', 'Уступ', 'Курган', 'Взгорье', 'Дозор'];
  const forestNouns = ['Починок', 'Опушка', 'Клин', 'Сруб', 'Посад'];
  const plainNouns = ['Поляна', 'Прогалина', 'Стан', 'Поселок', 'Рубеж'];

  const nouns =
    rDist < 14
      ? riverNouns
      : h >= 6.8 || slope >= 0.22
        ? highNouns
        : Math.hypot(pos.x, pos.z) >= 74
          ? forestNouns
          : plainNouns;

  const hIdx = Math.abs(Math.floor(Math.sin(seed * 0.13 + pos.x * 0.71 + pos.z * 0.37 + salt * 11.7) * 997));
  const prefix = dirPrefixes[hIdx % dirPrefixes.length];
  const noun = nouns[(Math.floor(hIdx / 7) + salt) % nouns.length];
  const feminine = noun.endsWith('а') || noun.endsWith('ь');
  const agreedPrefix = feminine
    ? prefix
        .replace(/ый$/, 'ая')
        .replace(/ий$/, 'яя')
    : prefix;
  return `${agreedPrefix} ${noun}`;
}

/**
 * Procedurally discover an elevated ridge site for a standalone optical field beacon
 * anywhere in the expanded basin — zero preset tower coordinates.
 */
export function findProceduralBeaconSite(
  state: WorldState,
  originHubId: string,
  seedOffset = 0,
): { pos: Vec2; name: string; elevation: number; score: number } | null {
  const origin = getHubById(state, originHubId) ?? state.hubs[0];
  let best: { pos: Vec2; name: string; elevation: number; score: number } | null = null;
  const maxFrontier = 520;
  const samples = 140;
  const startPhase = hashString(`beacon:${state.seed}:${originHubId}:${(state.fieldBeacons ?? []).length}:${seedOffset}`) * 0.019;

  for (let i = 0; i < samples; i++) {
    const angle = startPhase + i * 2.3999632;
    const rad = 26 + ((i * 41) % 150) * 1.15;
    const cx = origin.pos.x + Math.cos(angle) * rad;
    const cz = origin.pos.z + Math.sin(angle) * rad;
    const worldDist = Math.hypot(cx, cz);
    if (worldDist > maxFrontier || worldDist < 22) continue;

    const h = terrainHeightAt(cx, cz);
    if (h < WATER_LEVEL + 2.0 || h > 24.0) continue;

    const rClear = distanceToRiver(cx, cz) - riverHalfWidth(cx);
    if (rClear < 5.5) continue;

    const slope = terrainSlope(cx, cz);
    if (slope > 0.58) continue;

    let minHubDist = Infinity;
    for (const hub of state.hubs) {
      minHubDist = Math.min(minHubDist, Math.hypot(cx - hub.pos.x, cz - hub.pos.z));
    }
    if (minHubDist < 18) continue;

    let minBeaconDist = Infinity;
    for (const fb of state.fieldBeacons ?? []) {
      minBeaconDist = Math.min(minBeaconDist, Math.hypot(cx - fb.pos.x, cz - fb.pos.z));
    }
    if (minBeaconDist < 34) continue;

    const distFromOrigin = Math.hypot(cx - origin.pos.x, cz - origin.pos.z);
    // Favor high elevation ridges with optical coverage between settlements and frontier
    const score =
      h * 4.2 +
      Math.min(20, minBeaconDist * 0.25) +
      Math.min(18, minHubDist * 0.22) +
      (distFromOrigin <= 125 ? 12 : -Math.max(0, (distFromOrigin - 125) * 0.3)) +
      (slope < 0.32 ? 6 : 0);

    if (!best || score > best.score) {
      const baseName = generateProceduralPlaceName({ x: cx, z: cz }, state.seed + 71, seedOffset + (state.fieldBeacons ?? []).length);
      best = {
        pos: { x: Math.round(cx), z: Math.round(cz) },
        name: `Огонь ${baseName}`,
        elevation: h,
        score,
      };
    }
  }
  return best;
}

/**
 * Construct and ignite a real standalone optical beacon tower on a procedurally selected ridge.
 * Consumes timber and stone from the origin hub and alerts nearby witnesses & optical chain.
 */
export function buildProceduralBeacon(
  state: WorldState,
  originHubId: string,
  reason = 'Дозорный сигнал',
  siteOverride?: { pos: Vec2; name: string },
  builderId?: string,
  actor: 'player' | 'autonomous' = 'player',
): FieldBeacon | null {
  if (!Array.isArray(state.fieldBeacons)) state.fieldBeacons = [];
  if (state.fieldBeacons.length >= 12) return null;
  const hub = getHubById(state, originHubId);
  if (!hub || hub.stores.timber < 3 || hub.stores.stone < 2) return null;
  if (actor === 'player' && !isHubPlayerControlled(state, originHubId)) return null;

  const site = siteOverride ?? findProceduralBeaconSite(state, originHubId, state.tick);
  if (!site) return null;

  hub.stores.timber -= 3;
  hub.stores.stone -= 2;

  const fb: FieldBeacon = {
    id: `fbeacon-${state.nextId++}`,
    name: site.name,
    pos: { x: site.pos.x, z: site.pos.z },
    originHubId: hub.id,
    builtById: builderId,
    lit: true,
    fuel: 0.92,
    alert: 1.0,
    createdTick: state.tick,
    alertTick: state.tick,
    reason,
  };
  state.fieldBeacons.push(fb);

  for (const s of state.subjects) {
    if (!s.alive) continue;
    if (dist2(s.pos, fb.pos) <= 34) {
      ingestCognitiveSignal(
        s,
        {
          kind: 'BeaconAlert',
          tick: state.tick,
          intensity: 0.62,
          valence: -0.15,
          sourceId: builderId ?? fb.id,
          location: { ...fb.pos },
          summary: `Зажжён полевой маяк «${fb.name}»`,
        },
        state.ablation.rzxLimbicEnabled !== false,
      );
      s.talkPulse = Math.max(s.talkPulse, 0.65);
    }
  }

  pushCausal(state, {
    kind: 'signal',
    actorIds: builderId ? [builderId] : [],
    location: { ...fb.pos },
    causeIds: [],
    objectiveSummary: `Полевой маяк «${fb.name}» возведён на гребне (${fb.pos.x}, ${fb.pos.z}; −3 лес, −2 кам.): ${reason}.`,
    perceivedSummary: 'Высотный огонь расширяет оптическую видимость через туман и соединяет окраины.',
    mechanism: 'Процедурное возведение сигнального рубежа',
  });
  return fb;
}

/**
 * Procedurally discover a flat, scenic meadow near a hub (outside its center walls and away from water)
 * for hosting a seasonal market fair without preset fairground coordinates.
 */
export function findProceduralFairSite(
  state: WorldState,
  originHubId: string,
  seedOffset = 0,
): { pos: Vec2; name: string; score: number } | null {
  const origin = getHubById(state, originHubId) ?? state.hubs[0];
  let best: { pos: Vec2; name: string; score: number } | null = null;
  const startPhase = hashString(`fair:${state.seed}:${originHubId}:${seedOffset}`) * 0.023;

  // Prefer midway meadow toward a trusted neighbor when available
  const partner = state.hubs
    .filter((h) => h.id !== origin.id && dist2(h.pos, origin.pos) <= 92)
    .sort((a, b) => dist2(a.pos, origin.pos) - dist2(b.pos, origin.pos))[0];

  for (let i = 0; i < 42; i++) {
    const angle = startPhase + i * 2.3999632;
    const rad = 11 + (i % 10) * 3.1;
    const cx = origin.pos.x + Math.cos(angle) * rad;
    const cz = origin.pos.z + Math.sin(angle) * rad;
    if (Math.hypot(cx, cz) > 220) continue;

    const h = terrainHeightAt(cx, cz);
    if (h < WATER_LEVEL + 1.0 || h > 16.0) continue;

    const rClear = distanceToRiver(cx, cz) - riverHalfWidth(cx);
    if (rClear < 5.5) continue;

    const slope = terrainSlope(cx, cz);
    if (slope > 0.34) continue;

    let minHubDist = Infinity;
    for (const hb of state.hubs) {
      minHubDist = Math.min(minHubDist, Math.hypot(cx - hb.pos.x, cz - hb.pos.z));
    }
    if (minHubDist < 9) continue;

    const busyFair = (state.activeFairs ?? []).some(
      (f) => f.endsTick > state.tick && f.pos && Math.hypot(cx - f.pos.x, cz - f.pos.z) < 16,
    );
    if (busyFair) continue;

    const towardPartnerBonus = partner ? Math.max(0, 22 - dist2({ x: cx, z: cz }, partner.pos) * 0.25) : 0;
    const score = (1 - slope / 0.34) * 30 + towardPartnerBonus + (rClear < 22 ? 8 : 0);
    if (!best || score > best.score) {
      best = {
        pos: { x: Math.round(cx), z: Math.round(cz) },
        name: generateProceduralPlaceName({ x: cx, z: cz }, state.seed + 137, seedOffset + i),
        score,
      };
    }
  }
  return best;
}

/**
 * Procedurally discover a buildable, dry, gentle-slope frontier site without
 * any hardcoded coordinate list across the expanded WORLD_RADIUS=7800 basin.
 * Supports 3 length tiers: 'short' (280..750m), 'medium' (850..1850m), 'far' (2100..4400m).
 */
export function findProceduralOutpostSite(
  state: WorldState,
  originHubId: string,
  seedOffset = 0,
  tier?: ExpeditionTier,
): { pos: Vec2; name: string; score: number; tier: ExpeditionTier; distance: number } | null {
  const origin = getHubById(state, originHubId) ?? state.hubs[0];
  let best: { pos: Vec2; name: string; score: number; tier: ExpeditionTier; distance: number } | null = null;
  const maxFrontier = 5400;
  const minRad = tier === 'far' ? 2100 : tier === 'medium' ? 680 : 115;
  const maxRad = tier === 'far' ? 4400 : tier === 'medium' ? 1650 : tier === 'short' ? 480 : 1450;
  const maxSlope = tier === 'far' ? 0.48 : 0.42;
  const minHubSpacing = origin.foundingSpecies === 'elf' ? 120 : 84;

  // Deterministic golden-angle radial sweep over the requested distance band
  const samples = tier === 'far' ? 180 : 140;
  const startPhase = hashString(`${state.seed}:${originHubId}:${state.hubs.length}:${seedOffset}:${tier ?? 'auto'}`) * 0.017;
  for (let i = 0; i < samples; i++) {
    const angle = startPhase + i * 2.3999632;
    const tRad = ((i * 37 + Math.abs(seedOffset)) % samples) / samples;
    const rad = minRad + tRad * (maxRad - minRad);
    const cx = origin.pos.x + Math.cos(angle) * rad;
    const cz = origin.pos.z + Math.sin(angle) * rad;
    const worldDist = Math.hypot(cx, cz);
    if (worldDist > maxFrontier || worldDist < 22) continue;

    const h = terrainHeightAt(cx, cz);
    if (h < WATER_LEVEL + 1.3 || h > (tier === 'far' ? 22.0 : 16.5)) continue;

    const rClear = distanceToRiver(cx, cz) - riverHalfWidth(cx);
    if (rClear < 6.0) continue;

    const slope = terrainSlope(cx, cz);
    if (slope > maxSlope) continue;

    let minHubDist = Infinity;
    for (const hub of state.hubs) {
      minHubDist = Math.min(minHubDist, Math.hypot(cx - hub.pos.x, cz - hub.pos.z));
    }
    if (minHubDist < minHubSpacing) continue;

    const conflictsExp = state.expeditions.some(
      (e) =>
        (e.status === 'traveling' || e.status === 'building') &&
        Math.hypot(cx - e.targetPos.x, cz - e.targetPos.z) < 20,
    );
    if (conflictsExp) continue;

    // Score favors gentle slope, scenic river proximity, good frontier spread, and requested tier band
    const distFromOrigin = Math.hypot(cx - origin.pos.x, cz - origin.pos.z);
    const score =
      (1 - slope / maxSlope) * 32 +
      Math.min(20, minHubDist * 0.035) +
      (rClear < 26 ? 12 : 4) +
      (tier === 'far' ? distFromOrigin * 0.004 : distFromOrigin <= 1250 ? 16 : -Math.max(0, (distFromOrigin - 1250) * 0.024)) +
      (worldDist > 850 ? 12 : 0);

    const resolvedTier: ExpeditionTier =
      tier ?? (distFromOrigin >= 2100 ? 'far' : distFromOrigin >= 850 ? 'medium' : 'short');

    if (!best || score > best.score) {
      best = {
        pos: { x: Math.round(cx), z: Math.round(cz) },
        name: generateProceduralPlaceName({ x: cx, z: cz }, state.seed, seedOffset + state.hubs.length),
        score,
        tier: resolvedTier,
        distance: Math.round(distFromOrigin),
      };
    }
  }
  return best;
}

export type AutonomousDecisionKind =
  | 'expedition'
  | 'beacon'
  | 'field-beacon'
  | 'fair'
  | 'repair'
  | 'mediate'
  | 'build-road'
  | 'recruit-settler';

export interface AutonomousDecision {
  kind: AutonomousDecisionKind;
  subjectId: string;
  hubId: string;
  targetHubId?: string;
  roadId?: string;
  targetPos?: Vec2;
  placeName?: string;
  expeditionTier?: ExpeditionTier;
  missionType?: ExpeditionMissionType;
  rzxReason: string;
}

/**
 * Pure RZX decision evaluator: examines a living subject's resonant tokens,
 * operators, limbic/prefrontal state, and local physical reality to choose
 * whether they autonomously trigger a settlement-level action.
 */
export function evaluateRzxAutonomousAction(
  state: WorldState,
  subject: Subject,
  hub: SettlementHub,
): AutonomousDecision | null {
  if (!subject.alive || subject.expeditionId || subject.carriedMessageIds.length > 0) return null;
  if (!state.ablation.rzxEnabled) return null;

  const { tokens, activeOperators, limbic, prefrontal } = subject.rzx;
  const opSet = new Set(activeOperators);

  // 1. Optical beacon alert driven by threat/arousal + ambiguity/noise resonance
  const threatScore =
    limbic.threat * 0.55 +
    limbic.arousal * 0.25 +
    tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.3 +
    (opSet.has('NOISE') || opSet.has('GLITCH') ? 0.12 : 0);
  const recentAlert = hub.beaconAlertTick !== undefined && state.tick - hub.beaconAlertTick < 90;
  const hasCrisisContext =
    hub.stores.grain < 24 ||
    state.ablation.eastRoadBlocked ||
    Object.values(state.hubRelations ?? {}).some(
      (r) => (r.hubA === hub.id || r.hubB === hub.id) && (r.embargo || r.friction >= 0.48),
    );
  if (
    threatScore >= 0.62 &&
    hasCrisisContext &&
    !recentAlert &&
    hub.stores.timber >= 4 &&
    (hub.beaconAlert ?? 0) < 0.25
  ) {
    return {
      kind: 'beacon',
      subjectId: subject.id,
      hubId: hub.id,
      rzxReason: `угроза ${Math.round(limbic.threat * 100)}%, ενσυναισθητικη-ασαφεια ${Math.round(tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 100)}%, опер. [${activeOperators.join('/')}]`,
    };
  }

  // 2. Diplomatic mediation driven by empathic/reflective resonance when friction/embargo exists
  const diplomacyScore =
    tokens['προλεκτικη-κοινοτητα-υφης'].activation * 0.38 +
    tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation * 0.32 +
    Math.max(0, limbic.valence + 0.5) * 0.25 +
    (opSet.has('RESONATE') ? 0.14 : 0) -
    limbic.threat * 0.22;
  if (diplomacyScore >= 0.6 && hub.stores.grain >= 28 && hub.stores.water >= 16) {
    const tenseRel = Object.values(state.hubRelations ?? {}).find(
      (r) =>
        (r.hubA === hub.id || r.hubB === hub.id) &&
        (r.embargo || r.friction >= 0.62) &&
        state.tick - r.lastUpdatedTick >= 20,
    );
    if (tenseRel) {
      const otherId = tenseRel.hubA === hub.id ? tenseRel.hubB : tenseRel.hubA;
      return {
        kind: 'mediate',
        subjectId: subject.id,
        hubId: hub.id,
        targetHubId: otherId,
        rzxReason: `проλεκτ-κοινοτητα ${Math.round(tokens['προλεκτικη-κοινοτητα-υφης'].activation * 100)}%, эмпат. резонанс, опер. [${activeOperators.join('/')}]`,
      };
    }
  }

  // 3. Road repair driven by focus + inhibitory duty/flow resonance on worn or blocked roads
  const dutyScore =
    prefrontal.focus * 0.45 +
    tokens['ανασταλτικη-συνενοηση'].activation * 0.35 +
    (opSet.has('DEPTH') || opSet.has('FLOW') ? 0.15 : 0) +
    (1 - subject.fatigue) * 0.2;
  if (dutyScore >= 0.66 && hub.stores.timber >= 6) {
    const wornRoad = state.roads.find(
      (r) => (r.fromHubId === hub.id || r.toHubId === hub.id) && !r.blocked && r.wear >= 0.62,
    );
    const blockedRoad =
      dutyScore >= 0.78 && hub.stores.timber >= 12 && state.tick >= 140
        ? state.roads.find((r) => (r.fromHubId === hub.id || r.toHubId === hub.id) && r.blocked)
        : undefined;
    const badRoad = blockedRoad ?? wornRoad;
    if (badRoad) {
      return {
        kind: 'repair',
        subjectId: subject.id,
        hubId: hub.id,
        roadId: badRoad.id,
        rzxReason: `фокус PFC ${Math.round(prefrontal.focus * 100)}%, ανασταλτικη-συνενοηση ${Math.round(tokens['ανασταλτικη-συνενοηση'].activation * 100)}%, опер. [${activeOperators.join('/')}]`,
      };
    }
  }

  // 4. Seasonal market fair driven by positive valence + meta-dialectic resonance
  const fairScore =
    Math.max(0, limbic.valence + 0.35) * 0.35 +
    tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.42 +
    (opSet.has('RESONATE') || opSet.has('RHYTHM') ? 0.16 : 0);
  const fairOpenHere = (state.activeFairs ?? []).some((f) => f.hubId === hub.id && f.endsTick > state.tick);
  if (
    fairScore >= 0.58 &&
    !fairOpenHere &&
    (state.activeFairs ?? []).filter((f) => f.endsTick > state.tick).length < 2 &&
    hub.stores.grain >= 56 &&
    state.hourOfDay >= 8 &&
    state.hourOfDay <= 18
  ) {
    return {
      kind: 'fair',
      subjectId: subject.id,
      hubId: hub.id,
      rzxReason: `μεταδιαλεκτικος ${Math.round(tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 100)}%, валентность ${Math.round((limbic.valence + 1) * 50)}%, опер. [${activeOperators.join('/')}]`,
    };
  }

  // 5. Autonomous procedural frontier expedition driven by opportunity + horizon + overcrowding + multifocal exploration
  const hubAliveCount = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id && !s.expeditionId).length;
  const overcrowdingBonus = hubAliveCount >= 8 ? Math.min(0.24, (hubAliveCount - 6) * 0.04) : 0;
  const exploreScore =
    limbic.opportunity * 0.38 +
    prefrontal.horizon * 0.32 +
    tokens['πολυεστιακη-ημιφωτιση'].activation * 0.28 +
    (opSet.has('FRACTALIZE') || opSet.has('SEED') ? 0.14 : 0) +
    overcrowdingBonus;
  const emergentCount = state.hubs.filter((h) => h.isEmergent).length;
  const activeExpCount = state.expeditions.filter((e) => e.status === 'traveling' || e.status === 'building').length;
  const isUndeadHub = (hub.foundingSpecies ?? 'human') === 'undead';
  const paRaw = state.politicsAndArmies as unknown as { settlements?: Record<string, { knownHubIds?: string[] }> } | undefined;
  const knownCount = paRaw?.settlements?.[hub.id]?.knownHubIds?.length ?? 1;
  const canColonizeStores = isUndeadHub || (hub.stores.timber >= 14 && hub.stores.grain >= 16);
  const canReconStores = isUndeadHub || hub.stores.grain >= 10;
  if (
    exploreScore >= 0.52 &&
    hubAliveCount >= 5 &&
    emergentCount + activeExpCount < 42 &&
    activeExpCount < 16 &&
    (canColonizeStores || (canReconStores && knownCount < Math.min(state.hubs.length, 4)))
  ) {
    const expSeed = hashString(subject.id) + state.tick;
    const chosenMission: ExpeditionMissionType =
      !canColonizeStores || (knownCount < 3 && (expSeed % 2 === 0))
        ? 'recon'
        : 'colonization';
    let rolledTier: ExpeditionTier = chosenMission === 'recon' ? 'short' : rollExpeditionTier(expSeed);
    if (rolledTier === 'far' && hub.stores.timber < 40) {
      rolledTier = 'medium';
    }
    if (rolledTier === 'medium' && hub.stores.timber < 20) {
      rolledTier = 'short';
    }
    const site = findProceduralOutpostSite(state, hub.id, expSeed, rolledTier);
    if (site) {
      const tierLabel = site.tier === 'far' ? 'дальний' : site.tier === 'medium' ? 'средний' : 'ближний';
      return {
        kind: 'expedition',
        subjectId: subject.id,
        hubId: hub.id,
        targetPos: site.pos,
        placeName: site.name,
        expeditionTier: site.tier,
        missionType: chosenMission,
        rzxReason: `${chosenMission === 'recon' ? 'разведка' : 'поход'} ${tierLabel} (${site.distance}м), возможность ${Math.round(limbic.opportunity * 100)}%, горизонт ${Math.round(prefrontal.horizon * 100)}%, опер. [${activeOperators.join('/')}]`,
      };
    }
  }

  // 6. Autonomous inter-hub road charting driven by planning horizon + FLOW/interweaving resonance
  const roadScore =
    prefrontal.horizon * 0.4 +
    tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation * 0.32 +
    (opSet.has('FLOW') || opSet.has('RHYTHM') ? 0.18 : 0);
  if (roadScore >= 0.62 && hub.stores.timber >= 14 && state.roads.length < 32) {
    const unconnected = state.hubs.find(
      (other) => other.id !== hub.id && dist2(hub.pos, other.pos) <= 120 && !findRoadBetween(state, hub.id, other.id),
    );
    if (unconnected) {
      return {
        kind: 'build-road',
        subjectId: subject.id,
        hubId: hub.id,
        targetHubId: unconnected.id,
        rzxReason: `горизонт ${Math.round(prefrontal.horizon * 100)}%, συνυφανση ${Math.round(tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation * 100)}%, опер. [${activeOperators.join('/')}]`,
      };
    }
  }

  // 7. Autonomous procedural field beacon construction on elevated frontier ridges
  const ridgeWatchScore =
    limbic.arousal * 0.3 +
    tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.34 +
    prefrontal.horizon * 0.28 +
    (opSet.has('DEPTH') || opSet.has('SEED') ? 0.14 : 0);
  if (
    ridgeWatchScore >= 0.64 &&
    (state.fieldBeacons ?? []).length < 12 &&
    hub.stores.timber >= 18 &&
    hub.stores.stone >= 10
  ) {
    const site = findProceduralBeaconSite(state, hub.id, hashString(subject.id) + state.tick);
    if (site) {
      return {
        kind: 'field-beacon',
        subjectId: subject.id,
        hubId: hub.id,
        targetPos: site.pos,
        placeName: site.name,
        rzxReason: `бдительность ${Math.round(limbic.arousal * 100)}%, горизонт ${Math.round(prefrontal.horizon * 100)}%, опер. [${activeOperators.join('/')}]`,
      };
    }
  }

  // 8. Autonomous community settler invitation from thriving hubs with strong empathic resonance
  const hospitalityScore =
    tokens['προλεκτικη-κοινοτητα-υφης'].activation * 0.42 +
    Math.max(0, limbic.valence + 0.4) * 0.34 +
    (opSet.has('RESONATE') ? 0.16 : 0);
  if (
    hospitalityScore >= 0.64 &&
    hub.stores.grain >= 88 &&
    hub.stores.water >= 76 &&
    hub.shelterLevel >= 0.55 &&
    state.subjects.filter((s) => s.alive).length < MAX_ALIVE_POP
  ) {
    return {
      kind: 'recruit-settler',
      subjectId: subject.id,
      hubId: hub.id,
      rzxReason: `προλεκτ-κοινοτητα ${Math.round(tokens['προλεκτικη-κοινοτητα-υφης'].activation * 100)}%, валентность ${Math.round((limbic.valence + 1) * 50)}%, опер. [${activeOperators.join('/')}]`,
    };
  }

  return null;
}

/**
 * Launch a physical expedition carrying real timber/stone/grain drawn from origin hub.
 * Once members reach targetPos and finish construction, a real new outpost hub emerges!
 */
export function launchExpedition(
  state: WorldState,
  originHubId: string,
  targetPos: Vec2,
  name = 'Новое становище',
  preferredMemberIds?: string[],
  actor: 'player' | 'autonomous' = 'player',
  tierOverride?: ExpeditionTier,
  missionType: ExpeditionMissionType = 'colonization',
  options: {
    targetHubId?: string;
    targetCorpseClusterId?: string;
    targetBattlefieldId?: string;
    battleChallengeId?: string;
    reason?: string;
    bypassBudget?: boolean;
    outFailure?: { reason: string };
  } = {},
): Expedition | null {
  ensureFactionEcologyState(state);
  const origin = getHubById(state, originHubId);
  if (!origin) {
    if (options.outFailure) options.outFailure.reason = 'origin_not_found';
    return null;
  }
  if (actor === 'player' && !isHubPlayerControlled(state, originHubId)) {
    if (options.outFailure) options.outFailure.reason = 'not_player_hub';
    return null;
  }

  const clampedTarget = {
    x: Math.max(-PLAYABLE_WORLD_HALF, Math.min(PLAYABLE_WORLD_HALF, targetPos.x)),
    z: Math.max(-PLAYABLE_WORLD_HALF, Math.min(PLAYABLE_WORLD_HALF, targetPos.z)),
  };
  const distance = Math.round(Math.hypot(clampedTarget.x - origin.pos.x, clampedTarget.z - origin.pos.z));
  const originSpecies = origin.foundingSpecies ?? 'human';

  // Anti-spam: suppress duplicates or merge compatible missions (only for autonomous scheduling)
  if (actor === 'autonomous') {
    const dupCheck = checkDuplicateOrMergeMission(state, originHubId, missionType, clampedTarget);
    if (dupCheck.duplicate) {
      state.suppressedDuplicateMissions = (state.suppressedDuplicateMissions ?? 0) + 1;
      if (options.outFailure) options.outFailure.reason = 'duplicate_mission';
      return null;
    }
    if (dupCheck.shouldMerge) {
      dupCheck.shouldMerge.isMerged = true;
      dupCheck.shouldMerge.mergedTaskCount = (dupCheck.shouldMerge.mergedTaskCount ?? 1) + 1;
      state.mergedTasksCount = (state.mergedTasksCount ?? 0) + 1;
      return dupCheck.shouldMerge;
    }
    if (!options.bypassBudget && !canAcceptMissionWithinBudget(state, missionType)) {
      if (options.outFailure) options.outFailure.reason = 'budget_full';
      return null;
    }
  }

  const candidates = (preferredMemberIds?.length
    ? state.subjects.filter((s) => preferredMemberIds.includes(s.id) && s.alive && !s.expeditionId)
    : state.subjects.filter((s) => s.alive && !s.expeditionId && s.homeHubId === origin.id)
  ).slice(0, 3);
  if (candidates.length === 0) {
    if (options.outFailure) options.outFailure.reason = 'no_candidates';
    return null;
  }

  // Dynamic faction range check (undead very far, orc far, human medium, elf short)
  const maxRange = calculateDynamicExpeditionRange(state, origin, missionType, candidates);
  if (actor === 'autonomous' && distance > maxRange) {
    if (options.outFailure) options.outFailure.reason = 'out_of_range';
    return null;
  }

  const tier: ExpeditionTier =
    tierOverride ?? (distance >= 2100 ? 'far' : distance >= 850 ? 'medium' : 'short');

  const logPlan = planExpeditionLogistics(state, origin, clampedTarget, candidates, tier);
  const isColony = missionType === 'colonization';
  const maxTimber = isColony ? (tier === 'far' ? 24 : tier === 'medium' ? 20 : 16) : 6;
  const maxStone = isColony ? (tier === 'far' ? 14 : tier === 'medium' ? 12 : 10) : 2;
  const maxGrain = originSpecies === 'undead' ? 0 : Math.max(tier === 'far' ? 22 : tier === 'medium' ? 16 : 12, logPlan.recommendedGrain);
  const waterDesired = originSpecies === 'undead' ? 0 : Math.max(tier === 'far' ? 16 : tier === 'medium' ? 10 : 7, logPlan.recommendedWater);
  const memberGrain = originSpecies === 'undead' ? 0 : tier === 'far' ? 5 : tier === 'medium' ? 4 : 3;
  const memberWater = originSpecies === 'undead' ? 0 : tier === 'far' ? 5 : tier === 'medium' ? 4 : 3;

  const timberTake = isColony
    ? origin.stores.timber >= 10
      ? Math.min(maxTimber, Math.max(6, Math.floor(origin.stores.timber * 0.45)))
      : Math.floor(origin.stores.timber * 0.45)
    : Math.min(maxTimber, Math.floor(origin.stores.timber * 0.1));
  const stoneTake = isColony ? Math.min(maxStone, Math.floor(origin.stores.stone * 0.25)) : Math.min(maxStone, Math.floor(origin.stores.stone * 0.08));
  const grainTake = originSpecies === 'undead' ? 0 : Math.min(maxGrain, Math.floor(origin.stores.grain * 0.35));
  const waterPack = originSpecies === 'undead' ? 0 : Math.min(waterDesired, Math.floor(origin.stores.water * 0.35));
  if (isColony && originSpecies !== 'undead' && timberTake < 6) {
    if (options.outFailure) options.outFailure.reason = 'insufficient_timber';
    return null; // physical constraint: insufficient timber
  }

  origin.stores.timber = Math.max(0, origin.stores.timber - timberTake);
  origin.stores.stone = Math.max(0, origin.stores.stone - stoneTake);
  origin.stores.grain = Math.max(0, origin.stores.grain - grainTake);
  origin.stores.water = Math.max(0, origin.stores.water - waterPack);

  // Route reuse tracking
  const routeKey = computeRouteKey(origin.id, clampedTarget);
  if (state.knownRoutes?.[routeKey]) {
    state.knownRoutes[routeKey].uses += 1;
    state.knownRoutes[routeKey].lastUsedTick = state.tick;
    state.reusedRoutesCount = (state.reusedRoutesCount ?? 0) + 1;
  } else if (state.knownRoutes) {
    state.knownRoutes[routeKey] = {
      routeKey,
      fromHubId: origin.id,
      toKey: routeKey.split('->')[1] ?? '',
      distance,
      uses: 1,
      lastUsedTick: state.tick,
    };
  }

  const expectedOutcomeMap: Record<ExpeditionMissionType, string> = {
    colonization: originSpecies === 'undead' ? 'Возведение кургана' : originSpecies === 'orc' ? 'Закладка лагеря' : originSpecies === 'elf' ? 'Укреплённый шпиль' : 'Основание поселения',
    recon: 'Разведка и доставка сведений',
    military: 'Военная операция',
    corpse_recovery: originSpecies === 'undead' ? 'Сбор и оживление останков' : 'Уборка/захоронение павших',
    hunting: 'Добыча мяса и трофеев',
    courier: 'Доставка сообщения',
    patrol: 'Охрана периметра',
    diplomacy: 'Переговоры и обмен',
    supply: 'Доставка припасов',
    battlefield_challenge: 'Выход на согласованное поле битвы',
  };

  const exp: Expedition = {
    id: `exp-${state.nextId++}`,
    name,
    originHubId: origin.id,
    targetPos: clampedTarget,
    memberIds: candidates.map((c) => c.id),
    cargo: { grain: grainTake, timber: timberTake, stone: stoneTake, water: waterPack, tools: isColony ? 1 : 0 },
    status: 'traveling',
    progress: 0,
    createdTick: state.tick,
    tier,
    distance,
    missionType,
    factionId: origin.factionId ?? 'faction-player',
    initiatorId: candidates[0]?.id,
    reason: options.reason ?? (isColony ? 'Расширение территории' : expectedOutcomeMap[missionType]),
    routeKey,
    expectedOutcome: expectedOutcomeMap[missionType],
    targetHubId: options.targetHubId,
    targetCorpseClusterId: options.targetCorpseClusterId,
    targetBattlefieldId: options.targetBattlefieldId,
    battleChallengeId: options.battleChallengeId,
    etaTicks: Math.max(15, Math.round(distance / Math.max(2, candidates[0]?.speed ?? 3.5))),
    intelConfidence: actor === 'player' ? 0.9 : 0.72,
    originActor: actor,
  };

  for (const m of candidates) {
    m.expeditionId = exp.id;
    requestNpcDirective(state, m, {
      proposerModule: 'world:launchExpedition',
      actionKind: 'observe',
      intentCategory: 'explore',
      targetId: exp.id,
      targetPos: { ...exp.targetPos },
      priority: 0.84,
      expectedOutcome: 0.72,
      risk: 0.3,
      reasonRu: `участие в экспедиции «${exp.name}»`,
      interruptible: false,
      forceOnCrisisReflex: true,
    });
    const prof = ensureNpcSurvivalProfile(state, m);
    const ration = Math.min(memberGrain, Math.floor(origin.stores.grain));
    if (ration > 0) {
      origin.stores.grain -= ration;
      m.pack.grain += ration;
    }
    const wRation = Math.min(memberWater, Math.max(0, prof.waterCanteenCapacity - m.pack.water), Math.floor(origin.stores.water));
    if (wRation > 0) {
      origin.stores.water -= wRation;
      m.pack.water += wRation;
    }
  }
  registerExpeditionLogisticsReport(
    state,
    exp,
    logPlan.readiness,
    distance,
    logPlan.estimatedSeconds,
    logPlan.expectedFoodBurn,
    logPlan.expectedWaterBurn,
    logPlan.knownWaterSourcesAlongRoute,
  );

  const tierLabel = tier === 'far' ? 'дальняя' : tier === 'medium' ? 'средняя' : 'ближняя';
  state.expeditions.push(exp);
  pushCausal(state, {
    kind: 'material',
    actorIds: exp.memberIds,
    location: { ...origin.pos },
    causeIds: [],
    objectiveSummary: `Миссия [${missionType}] (${tierLabel}, ${distance}м) «${exp.name}» (${candidates.length} уч.) вышла из «${origin.name}».`,
    perceivedSummary: exp.expectedOutcome ?? 'Отряд движется по маршруту.',
    mechanism: `Типизированная экспедиция (${missionType}) с бюджетом и логистикой`,
  });
  return exp;
}

/**
 * Issue an indirect player mandate. It NEVER teleports or forces obedience!
 * If the target is within HEARING_RADIUS of the player, it arrives directly;
 * otherwise a physical courier is assigned to carry it across the terrain.
 */
export function issueIndirectMandate(
  state: WorldState,
  targetSubjectId: string,
  text: string,
  intentKind: Mandate['intentKind'],
  targetHubId?: string,
): Mandate | null {
  const target = state.subjects.find((s) => s.id === targetSubjectId && s.alive);
  if (!target) return null;
  if (!isSubjectPlayerControlled(state, targetSubjectId)) return null;

  const distToPlayer = dist2(state.player.pos, target.pos);
  const isDirect = distToPlayer <= HEARING_RADIUS;
  let carrier: Subject | undefined;

  if (!isDirect) {
    // Pick nearest available runner/subject near player (preferring experience in deliver)
    const candidates = state.subjects
      .filter((s) => s.alive && s.id !== target.id)
      .sort((a, b) => dist2(a.pos, state.player.pos) - dist2(b.pos, state.player.pos));
    carrier = candidates[0];
  }

  const mandate: Mandate = {
    id: `mnd-${state.nextId++}`,
    createdTick: state.tick,
    issuer: 'player',
    targetSubjectId: target.id,
    targetHubId: targetHubId ?? target.homeHubId,
    text: text.trim() || 'Проверить обстановку у перекрёстка',
    intentKind,
    channel: isDirect ? 'direct' : 'courier',
    carrierId: carrier?.id,
    status: isDirect ? 'received' : 'in-transit',
    pos: { ...state.player.pos },
    interpretationNote: isDirect
      ? 'Услышано напрямую от игрока — осмысливается адресатом.'
      : `Передано гонцу (${carrier?.name ?? 'посыльный'}) — в пути к ${target.name}.`,
    updatedTick: state.tick,
    perceivedText: isDirect ? text : undefined,
    hopCount: isDirect ? 0 : 1,
  };

  if (carrier) {
    carrier.carriedMessageIds.push(mandate.id);
    carrier.targetHubId = target.homeHubId;
    requestNpcDirective(state, carrier, {
      proposerModule: 'world:issueIndirectMandate',
      actionKind: 'deliver',
      intentCategory: 'logistics',
      targetId: target.id,
      targetPos: { ...target.pos },
      priority: 0.85,
      expectedOutcome: 0.78,
      risk: 0.12,
      reasonRu: `доставка поручения для ${target.name}`,
      interruptible: false,
      forceOnCrisisReflex: true,
    });
  }

  state.mandates.push(mandate);

  pushCausal(state, {
    kind: 'mandate',
    actorIds: carrier ? [carrier.id, target.id] : [target.id],
    location: { ...state.player.pos },
    causeIds: [],
    objectiveSummary: isDirect
      ? `Игрок обратился напрямую к ${target.name}: «${mandate.text}».`
      : `Игрок отправил гонца (${carrier?.name ?? '—'}) к ${target.name} с поручением «${mandate.text}».`,
    perceivedSummary: isDirect
      ? `${target.name} расслышал обращение.`
      : `${target.name} ещё не знает о поручении — весть в пути.`,
    mechanism: isDirect ? 'Речевой канал (дистанция слышимости)' : 'Физическая доставка гонцом',
  });

  if (isDirect) {
    resolveMandateAtRecipient(state, mandate, target);
  }

  return mandate;
}

function resolveMandateAtRecipient(state: WorldState, mandate: Mandate, target: Subject): void {
  const hub = getHubById(state, target.homeHubId);
  const mutation =
    mandate.hopCount > 0 && state.ablation.infoLocalityEnabled
      ? mutateRumorText(mandate.text, mandate.hopCount, hashString(target.id) + state.tick)
      : { text: mandate.text, mutated: false };
  mandate.perceivedText = mutation.text;

  // Player trust approximation: derived from target's general trust & wariness in valley
  const relVals = Object.values(target.relations);
  const socialTrust = relVals.length > 0 ? relVals.reduce((a, r) => a + r.trust, 0) / relVals.length : 0.5;
  const stimulus = buildStimulusForSubject(state, target, hub, mandate);
  const cognitive = stepRzxCognition(
    target,
    stimulus,
    state.ablation.rzxEnabled,
    state.ablation.memoryEnabled,
    undefined,
    { ...getRzxAblationOpts(state), coEvolution: getActiveCoEvolutionProfile(state) },
  );
  target.rzx = cognitive.state;

  const affinity =
    socialTrust * 0.42 +
    (1 - target.fatigue) * 0.34 +
    target.energy * 0.24 -
    target.rzx.limbic.threat * 0.32 -
    target.rzx.prefrontal.conflictLoad * 0.22;

  if (affinity < 0.22) {
    mandate.status = 'refused';
    mandate.interpretationNote = `${target.name} отказался: усталость ${Math.round(target.fatigue * 100)}%, угроза ${Math.round(target.rzx.limbic.threat * 100)}%.`;
  } else if (affinity < 0.36) {
    mandate.status = 'delayed';
    mandate.interpretationNote = `${target.name} отложил исполнение до восстановления сил.`;
  } else if (mutation.mutated || target.rzx.prefrontal.conflictLoad > 0.52) {
    mandate.status = 'adapted';
    mandate.interpretationNote = `${target.name} переиначил поручение под местные условия («${mutation.text}»).`;
  } else {
    mandate.status = 'accepted';
    mandate.interpretationNote = `${target.name} принял поручение и перенаправляет усилия (${cognitive.decisionSummary}).`;
    if (mandate.intentKind === 'expedition') {
      const site = findProceduralOutpostSite(state, target.homeHubId, hashString(target.id) + state.tick);
      if (site) {
        const exp = launchExpedition(state, target.homeHubId, site.pos, site.name, [target.id]);
        if (exp) {
          mandate.interpretationNote = `${target.name} выбрал место по рельефу и собрал экспедицию «${exp.name}».`;
        }
      } else {
        mandate.interpretationNote = `${target.name} не нашёл подходящего сухого склона для нового становища.`;
      }
    } else if (mandate.targetHubId) {
      target.targetHubId = mandate.targetHubId;
      const destHub = getHubById(state, mandate.targetHubId);
      if (destHub) {
        requestNpcDirective(state, target, {
          proposerModule: 'world:resolveMandateAtRecipient',
          actionKind:
            mandate.intentKind === 'build'
              ? 'build'
              : mandate.intentKind === 'scout'
                ? 'patrol'
                : mandate.intentKind === 'beacon'
                  ? 'tend-beacon'
                  : mandate.intentKind === 'gather'
                    ? 'forage'
                    : mandate.intentKind === 'report'
                      ? 'converse'
                      : 'deliver',
          intentCategory: mandate.intentKind === 'scout' ? 'defend' : 'logistics',
          targetId: destHub.id,
          targetPos: { x: destHub.pos.x + (Math.sin(state.tick) * 4), z: destHub.pos.z + (Math.cos(state.tick) * 4) },
          priority: 0.8,
          expectedOutcome: 0.72,
          risk: 0.18,
          reasonRu: `принятое поручение: ${mandate.text.slice(0, 32)}`,
          forceOnCrisisReflex: true,
        });
      }
    }
  }
  mandate.updatedTick = state.tick;

  const uid = () => `mem-${state.nextId++}`;
  pushMemory(
    target,
    {
      tick: state.tick,
      channel: mandate.hopCount > 0 ? 'rumor' : 'social',
      summary: `Получено поручение: «${mutation.text}» → ${mandate.status}.`,
      sourceId: mandate.carrierId ?? 'player',
      hopCount: mandate.hopCount,
      confidence: clamp01(0.88 - mandate.hopCount * 0.16),
      emotionalCharge: mandate.status === 'refused' ? -0.35 : 0.18,
      salience: 0.85,
      location: { ...target.pos },
      mutated: mutation.mutated,
    },
    state.ablation.memoryEnabled,
    uid,
  );

  // FeedbackLoop reacts to accepting vs refusing a demanding order
  commitExecutionFeedback(state, target, {
    expected: 0.65,
    actual: mandate.status === 'accepted' ? 0.72 : mandate.status === 'adapted' ? 0.52 : 0.25,
    outcomeKind: mandate.status === 'accepted' ? 'success' : mandate.status === 'adapted' ? 'partial' : 'failure',
    selfCaused: mandate.status !== 'refused',
    externalFactor: mandate.status === 'refused' ? 'высокая усталость/угроза' : undefined,
    actionKind: target.rzx.sharedIntent.actionKind,
    note: `реакция на поручение (${mandate.status})`,
    location: { ...target.pos },
  });

  pushCausal(state, {
    kind: 'mandate',
    actorIds: [target.id],
    location: { ...target.pos },
    causeIds: [],
    objectiveSummary: `${target.name} обработал поручение «${mandate.text}» → статус: ${mandate.status}.`,
    perceivedSummary: mandate.interpretationNote,
    mechanism: 'RZX интерпретация намерения (Limbic + PFC + доверие)',
  });
}

function getRzxAblationOpts(state: WorldState): RzxCoreAblationOptions {
  return {
    mirrorEnabled: state.ablation.rzxMirrorEnabled !== false,
    dialecticsEnabled: state.ablation.rzxDialecticsEnabled !== false,
    pfcEnabled: state.ablation.rzxPfcEnabled !== false,
    memesEnabled: state.ablation.rzxMemesEnabled !== false,
    metaSyntaxEnabled: state.ablation.rzxMetaSyntaxEnabled !== false,
    leftChannelEnabled: state.ablation.rzxLeftChannelEnabled !== false,
    rightChannelEnabled: state.ablation.rzxRightChannelEnabled !== false,
    synthesisEnabled: state.ablation.rzxSynthesisEnabled !== false,
    limbicEnabled: state.ablation.rzxLimbicEnabled !== false,
    tokensEnabled: state.ablation.rzxTokensEnabled !== false,
    operatorsEnabled: state.ablation.rzxOperatorsEnabled !== false,
    modesEnabled: state.ablation.rzxModesEnabled !== false,
    disabledOperator: state.ablation.rzxDisabledOperator ?? null,
    hesolEnabled: state.ablation.hesolEnabled !== false,
    ucolNonverbalEnabled: state.ablation.ucolNonverbalEnabled !== false,
  };
}

function buildStimulusForSubject(
  state: WorldState,
  subject: Subject,
  nearestHub: SettlementHub | undefined,
  pendingMandate?: Mandate,
): RzxStimulus {
  const piCfg = getPredictiveIntegrationConfig(state);
  const visRange = state.ablation.infoLocalityEnabled ? getVisibilityRange(state) : 200;

  // Multi-object, continuous 4-component spatial perception field (vision + hearing + occlusion + gaze + traits)
  const spatialField = buildSpatialPerceptionField(state, subject, nearestHub, visRange, HEARING_RADIUS);
  const domThreat = spatialField.dominantThreat;
  const domSocial = spatialField.dominantSocial;
  const softScanRange = Math.max(visRange, spatialField.profile.visionRadius * 2.2, spatialField.profile.hearingRadius * 2.2);

  let nearestOther: Subject | undefined;
  let nearestDist = 999;
  let nearbyCount = 0;

  for (const other of state.subjects) {
    if (!other.alive || other.id === subject.id) continue;
    const d = dist2(subject.pos, other.pos);
    if (d < spatialField.profile.visionRadius * 0.72) nearbyCount++;
    if (piCfg.perceptionStrictLocality && d > softScanRange) {
      continue;
    }
    if (d < nearestDist) {
      nearestDist = d;
      nearestOther = other;
    }
  }

  // Prefer the perceptually dominant perceived NPC (threat or social) when nearbyOther is purely a passive bystander
  const salientNpcId =
    domThreat && domThreat.kind === 'threat_npc' && domThreat.perceptualStrength >= 0.14
      ? domThreat.id
      : domSocial && (domSocial.kind === 'social_npc' || domSocial.kind === 'retreating_ally') && domSocial.perceptualStrength >= 0.14
        ? domSocial.id
        : nearestOther?.id;
  const salientOther =
    (salientNpcId && salientNpcId !== nearestOther?.id
      ? state.subjects.find((o) => o.alive && o.id === salientNpcId)
      : nearestOther) ?? nearestOther;
  const salientDist = salientOther ? dist2(subject.pos, salientOther.pos) : nearestDist;

  const rel = salientOther ? subject.relations[salientOther.id] : undefined;
  const hub = nearestHub ?? state.hubs[0];
  const localGrain = hub.stores.grain;
  const visibility = clamp01(spatialField.profile.lightingFactor * (0.45 + 0.55 * clamp01(visRange / VISION_DAY_RADIUS)));

  const isEnvoy = (state.envoys ?? []).some((e) => e.status === 'traveling' && e.envoyId === subject.id);
  const beaconFuelLow =
    (hub.beaconLit && hub.beaconFuel < 0.36) ||
    (state.fieldBeacons ?? []).some((fb) => fb.lit && fb.originHubId === hub.id && fb.fuel < 0.32);
  const wornRoadNearby = state.roads.some(
    (r) => (r.fromHubId === hub.id || r.toHubId === hub.id) && (r.wear >= 0.52 || r.blocked),
  );
  const fairOpenNearby =
    spatialField.fairAttraction >= 0.12 ||
    (state.activeFairs ?? []).some((f) => f.endsTick > state.tick && dist2(f.pos ?? hub.pos, subject.pos) <= 55);

  // Pull active memes from BOTH RelationalComm and CulturalProfile (unified meme bridge) + active concepts
  const activeMemes: string[] = [];
  if (state.ablation.rzxMemesEnabled !== false) {
    if (state.relationalComm) {
      const rcActor = ensureRelationalCommState(state).actors[subject.id];
      if (rcActor?.memes) {
        for (const m of Object.values(rcActor.memes)) {
          if (m.state === 'acquired' || m.state === 'practiced' || m.state === 'mastered') {
            if (!activeMemes.includes(m.tag)) activeMemes.push(m.tag);
          }
          if (activeMemes.length >= 6) break;
        }
      }
    }
    if (subject.culture?.memes) {
      for (const cm of Object.values(subject.culture.memes)) {
        if ((cm.stage === 'acquired' || cm.stage === 'understood') && !activeMemes.includes(cm.memeId)) {
          activeMemes.push(cm.memeId);
        }
        if (activeMemes.length >= 8) break;
      }
    }
    // Bridge acquired cultural cards into playable action card repertoire (without overriding existing cards)
    if (subject.culture?.acquiredCulturalCards && subject.culture.acquiredCulturalCards.length > 0) {
      if (!subject.actionCardRepertoire) subject.actionCardRepertoire = [];
      for (const cardId of subject.culture.acquiredCulturalCards) {
        if (!subject.actionCardRepertoire.includes(cardId)) {
          subject.actionCardRepertoire.push(cardId);
        }
      }
    }
    for (const c of subject.rzx.leftChannel.activeConcepts) {
      if (activeMemes.length < 10 && !activeMemes.includes(c)) activeMemes.push(c);
    }
  }

  // Pull recent high-salience perceived events for DialecticField grounding
  const perceivedEvents: string[] = [];
  if (localGrain < 18) perceivedEvents.push('deficit:grain');
  if (subject.energy < 0.35) perceivedEvents.push('need:hunger');
  if (hub.stores.timber < 8 || hub.stores.stone < 6) perceivedEvents.push('deficit:materials');
  if (spatialField.fairAttraction >= 0.14) perceivedEvents.push('social:fair');
  if (wornRoadNearby) perceivedEvents.push('infra:road_worn');
  if (beaconFuelLow) perceivedEvents.push('infra:beacon_low');
  if (spatialField.retreatingAlly && spatialField.retreatingAlly.perceptualStrength >= 0.15) {
    perceivedEvents.push('social:ally_retreat');
  }
  const myFac = state.factions.find((f) => f.id === subject.factionId);
  const otherFacId = salientOther?.factionId;
  const atWar = Boolean(otherFacId && otherFacId !== subject.factionId && myFac?.diplomacy?.[otherFacId] === 'war');
  // Continuous spatially-weighted hostility (NOT a flat 0.85 cliff regardless of distance!)
  const rawHostility = salientOther
    ? clamp01((atWar ? 0.85 : 0) + (rel?.wariness ?? 0) * 0.55 + ((salientOther.aggression ?? 0) > 0.5 ? 0.25 : 0))
    : 0;
  const threatPerceptWeight = domThreat
    ? clamp01(0.2 + 0.8 * domThreat.perceptualStrength * (0.45 + 0.55 * domThreat.motivationalRelevance))
    : clamp01(spatialField.proximityResonance);
  const nearestOtherHostility = clamp01(rawHostility * Math.max(threatPerceptWeight, domThreat ? domThreat.perceptualStrength : 0.15));
  if (atWar && (domThreat?.perceptualStrength ?? 0) >= 0.15) perceivedEvents.push('conflict:war');

  // Strictly observable cues from salient perceived other (zero telepathy into other's inner RZX!)
  let nearestOtherApproaching = domThreat?.approaching ?? domSocial?.approaching ?? false;
  let nearestOtherArmed = domThreat?.armed ?? domSocial?.armed ?? false;
  if (salientOther && !domThreat && !domSocial && salientDist < softScanRange) {
    const dxToMe = subject.pos.x - salientOther.pos.x;
    const dzToMe = subject.pos.z - salientOther.pos.z;
    const dotVel = salientOther.vel.x * dxToMe + salientOther.vel.z * dzToMe;
    nearestOtherApproaching = dotVel > 0.25;
    nearestOtherArmed = Boolean(
      salientOther.silhouette === 'guard' ||
      (salientOther.pack?.tools ?? 0) > 0 ||
      salientOther.rzx.sharedIntent.actionKind === 'patrol',
    );
  }
  const nearestOtherResentment = clamp01(rel?.resentment ?? 0);

  // Local decree pressure known to subject (only locally known / enforced decrees in own hub/faction)
  const activeDecrees = (state.governance?.decrees ?? []).filter(
    (d) =>
      (d.status === 'locally_known' || d.status === 'partially_enforced' || d.status === 'actively_enforced') &&
      (d.targetHubId === undefined || d.targetHubId === hub.id || d.targetHubId === subject.homeHubId) &&
      (d.issuerFactionId === undefined || d.issuerFactionId === subject.factionId),
  );
  const activeDecreeCount = activeDecrees.length;
  const decreeCompliancePressure = clamp01(
    activeDecrees.reduce((acc, d) => acc + (0.22 + (d.effectParams?.guardStrictnessDelta ?? 0) * 0.6 + (d.effectParams?.laborDrag ?? 0) * 0.4), 0),
  );

  // Own pack load ratio (strictly internal body proprioception)
  const packWeight = computeNpcPackWeight(subject);
  const packLoadRatio = clamp01(packWeight / (subject.pilotingTransportId ? 95 : 26));

  // Local belief contradiction from subject's OWN subjective beliefs (zero global omniscience!)
  let beliefContradiction = 0;
  const ownBeliefs = ensureSocialEpistemicsState(state).beliefs[subject.id];
  if (ownBeliefs && ownBeliefs.length > 0) {
    let contested = 0;
    for (let i = Math.max(0, ownBeliefs.length - 12); i < ownBeliefs.length; i++) {
      const b = ownBeliefs[i];
      if (b.stance === 'doubt' || b.stance === 'reject' || b.stance === 'misunderstood') contested++;
    }
    beliefContradiction = clamp01(contested * 0.24);
  }

  // Wire SubjectiveWorldModel / PredictiveCognition adjustments directly into RZX stimulus!
  const predAdj = getLatestPredictiveAdjustments(state, subject.id);

  const localAllies = nearbyCount + 1;
  const otherNearby = salientOther
    ? (state.subjects.filter(
        (o) =>
          o.alive &&
          o.factionId === salientOther!.factionId &&
          dist2(o.pos, salientOther!.pos) <= 45 &&
          (!piCfg.perceptionStrictLocality || dist2(subject.pos, o.pos) <= softScanRange),
      ).length || 1)
    : 1;
  const nearestOtherStrengthRatio = otherNearby / Math.max(1, localAllies);

  return {
    tick: state.tick,
    energy: subject.energy,
    hydration: subject.hydration,
    fatigue: subject.fatigue,
    warmth: subject.warmth,
    integrity: subject.integrity,
    packLoadRatio,
    localGrain,
    localTimber: hub.stores.timber,
    localStone: hub.stores.stone,
    localWater: hub.stores.water,
    localTools: hub.stores.tools,
    workshopLevel: hub.workshopLevel ?? 0.45,
    beaconFuelLow,
    wornRoadNearby,
    fairOpenNearby,
    pilotingTransport: Boolean(subject.pilotingTransportId),
    migrating: Boolean(subject.pendingMigrationHubId),
    isEnvoy,
    hasTimberRate: Boolean(hub.productionRate.timber),
    hasStoneRate: Boolean(hub.productionRate.stone),
    hasWaterRate: Boolean(hub.productionRate.water),
    nearbySubjectCount: nearbyCount,
    nearestOtherId: salientOther?.id,
    nearestOtherDist: salientDist,
    nearestOtherTrust: rel?.trust ?? 0.35,
    nearestOtherWariness: rel?.wariness ?? 0.15,
    nearestOtherResentment,
    nearestOtherSpeaking: salientOther ? salientOther.talkPulse > 0.2 : false,
    nearestOtherApproaching,
    nearestOtherArmed,
    beaconNearbyLit: hub.beaconLit,
    visibility,
    noiseLevel: clamp01(
      (state.weather === 'heavy-fog' ? 0.55 : state.weather === 'amber-dusk' ? 0.35 : 0.2) +
        spatialField.profile.ambientNoise * 0.4,
    ),
    inCrisis: localGrain < 16 || subject.energy < 0.25 || subject.warmth < 0.3,
    pendingMandateText: pendingMandate?.perceivedText ?? pendingMandate?.text,
    pendingMandateKind: pendingMandate?.intentKind,
    pendingMandateTrust: rel?.trust ?? 0.52,
    memories: subject.memories,
    homeDist: dist2(subject.pos, (getHubById(state, subject.homeHubId) ?? hub).pos),
    targetHubPos: hub.pos,
    targetHubId: hub.id,
    activeMemes,
    perceivedEvents,
    nearestOtherHostility,
    nearestOtherStrengthRatio,
    activeDecreeCount,
    decreeCompliancePressure,
    beliefContradiction,
    predictionAdjustments: predAdj?.adjustments,
    predictionSummary: predAdj?.summary,
    sensoryProfile: spatialField.profile,
    spatialPercepts: spatialField.percepts,
    dominantPercept: spatialField.dominantPercept,
    dominantThreatPercept: spatialField.dominantThreat,
    dominantOpportunityPercept: spatialField.dominantOpportunity,
    dominantSocialPercept: spatialField.dominantSocial,
    retreatingAllyPercept: spatialField.retreatingAlly,
    spatialSocialDensity: spatialField.socialDensity,
    spatialProximityResonance: spatialField.proximityResonance,
    spatialPerceptualAmbiguity: spatialField.perceptualAmbiguity,
    fairAttraction: spatialField.fairAttraction,
    beaconPresence: spatialField.beaconPresence,
    // Strictly observable displayed nonverbal expression of salientOther (NEVER masked internal feeling!)
    nearestOtherDisplayedEmotion:
      salientOther && salientDist <= visRange ? salientOther.rzx?.hesol?.regulation.displayedEmotion : undefined,
    nearestOtherDisplayedValence:
      salientOther && salientDist <= visRange && salientOther.rzx?.hesol
        ? (() => {
            const f = salientOther.rzx.hesol.nonverbal.facialExpression;
            const i = salientOther.rzx.hesol.nonverbal.intensity;
            if (f === 'smile' || f === 'affectionate' || f === 'proud' || f === 'confident') return i * 0.8;
            if (f === 'frown' || f === 'irritated' || f === 'sad' || f === 'startled') return -i * 0.8;
            return 0;
          })()
        : undefined,
    nearestOtherDisplayedTension:
      salientOther && salientDist <= visRange && salientOther.rzx?.hesol
        ? salientOther.rzx.hesol.nonverbal.isMasked
          ? 0.18
          : salientOther.rzx.hesol.nonverbal.posture === 'defensive' || salientOther.rzx.hesol.nonverbal.posture === 'arguing' || salientOther.rzx.hesol.nonverbal.posture === 'nervous_fidget'
            ? salientOther.rzx.hesol.nonverbal.intensity
            : 0.2
        : undefined,
    nearestOtherDisplayedPosture:
      salientOther && salientDist <= visRange ? salientOther.rzx?.hesol?.nonverbal.posture : undefined,
    nearestOtherDisplayedGesture:
      salientOther && salientDist <= visRange ? salientOther.rzx?.hesol?.nonverbal.gestureIntent : undefined,
  };
}

/**
 * Toggle counterfactual perturbations cleanly (grain scarcity, road blockade, etc.)
 * and log them into the causal history.
 */
export function applyCounterfactual(
  state: WorldState,
  patch: Partial<AblationConfig>,
  label: string,
): void {
  Object.assign(state.ablation, patch);

  if (patch.eastRoadBlocked !== undefined) {
    const road = state.roads.find((r) => r.id === 'road-castle-east');
    if (road) road.blocked = patch.eastRoadBlocked;
  }

  if (patch.grainScarcity === true) {
    for (const h of state.hubs) {
      h.stores.grain = Math.max(4, Math.round(h.stores.grain * 0.28));
    }
  } else if (patch.grainScarcity === false) {
    for (const h of state.hubs) {
      h.stores.grain = Math.min(110, h.stores.grain + 35);
    }
  }

  pushCausal(state, {
    kind: 'perturbation',
    actorIds: [],
    location: { x: 0, z: 0 },
    causeIds: [],
    objectiveSummary: `Экспериментальное вмешательство: ${label}.`,
    perceivedSummary: 'Изменения почувствуют только те субъекты, кто столкнётся с последствиями.',
    mechanism: 'Контрфактический эксперимент (ERE)',
  });
}

/**
 * Advance the autonomous world simulation by `dt` real seconds (scaled by timeSpeed).
 * World runs identically regardless of where the player camera is looking.
 */
export function stepWorld(state: WorldState, realDt: number): void {
  const speed = state.ablation.timeSpeed;
  if (speed <= 0) return;

  const tStepStart = nowMs();
  const lab = ensureFrequencyLabState(state);
  const cfg = lab.config;
  const tel = lab.telemetry;
  const subTiming = createEmptySubsystemTiming();
  tel.lastSubsystems = subTiming;
  lab.lastTickTasksProcessed = 0;
  lab.lastTickTasksDeferred = 0;
  lab.lastTickEventsProcessed = 0;
  lab.lastTickCardSelections = 0;

  const dt = Math.min(0.1, realDt) * speed;
  state.elapsedSeconds += dt;

  // Time-of-day cycle (~4 minutes real at 1x per full day)
  if (state.ablation.manualHour !== null) {
    state.hourOfDay = state.ablation.manualHour;
  } else {
    state.hourOfDay += dt * 0.1;
    if (state.hourOfDay >= 24) {
      state.hourOfDay -= 24;
      state.day += 1;
    }
  }

  // Dynamic 4-season cycle (3 in-game days per season)
  const seasonOrder: Season[] = ['spring', 'summer', 'autumn', 'winter'];
  const seasonIdx = Math.floor(((state.day - 1) / 3) % 4);
  state.season = seasonOrder[seasonIdx];

  if (state.ablation.manualWeather) {
    state.weather = state.ablation.manualWeather;
  } else if (state.season === 'winter' && (state.day % 2 === 0 || state.hourOfDay < 10)) {
    state.weather = 'snow';
  } else if (state.season === 'autumn' && state.hourOfDay > 10 && state.hourOfDay < 16) {
    state.weather = 'rain';
  } else if (state.hourOfDay >= 17.5 && state.hourOfDay <= 20.5) {
    state.weather = 'amber-dusk';
  } else if (state.ablation.mistDensity > 1.1) {
    state.weather = 'heavy-fog';
  } else if (state.hourOfDay < 6.5 || state.hourOfDay > 21) {
    state.weather = 'overcast';
  } else {
    state.weather = 'clear-mist';
  }

  // Discrete cognitive/economic tick every ~0.55 simulated seconds
  const targetTick = Math.floor(state.elapsedSeconds * 1.8);
  const runCognitiveTick = targetTick > state.tick;
  if (runCognitiveTick) {
    state.tick = targetTick;
  }

  // Step universal decree governance, physical couriers, guards & autonomous NPC action cards
  const tGov0 = nowMs();
  if (state.governance) {
    stepGovernanceSystem(state, dt, (st, hId, tPos, nm, members, mType, reason, tHubId) =>
      launchExpedition(st, hId, tPos, nm, members, 'autonomous', undefined, mType, {
        targetHubId: tHubId,
        reason,
      }),
    );
    const tAdv0 = nowMs();
    stepAdvisorSystem(state);
    subTiming.advisor += nowMs() - tAdv0;
  }
  subTiming.governance += nowMs() - tGov0;

  // Step multifaction species biology (aging, undead non-hunger maintenance, corpse decay)
  const tBio0 = nowMs();
  stepSpeciesBiology(state, dt);
  subTiming.biology += nowMs() - tBio0;

  const tPhys0 = nowMs();
  const seasonGrainMult = state.season === 'summer' ? 1.25 : state.season === 'winter' ? 0.35 : state.season === 'autumn' ? 0.88 : 1.0;
  const rainWaterBoost = state.weather === 'rain' ? 0.45 : state.weather === 'snow' ? 0.12 : 0;

  // O(N + H) precomputed maps replacing O(H*N) and O(N^2) per-tick scans!
  const hubById = new Map<string, SettlementHub>();
  const hubWorkerCounts = new Map<string, number>();
  const homePopCounts = new Map<string, number>();
  for (const h of state.hubs) {
    hubById.set(h.id, h);
    hubWorkerCounts.set(h.id, 0);
    homePopCounts.set(h.id, 0);
  }
  for (const s of state.subjects) {
    if (!s.alive) continue;
    homePopCounts.set(s.homeHubId, (homePopCounts.get(s.homeHubId) ?? 0) + 1);
    if (!s.expeditionId && !s.pilotingTransportId && !s.pendingMigrationHubId) {
      const home = hubById.get(s.homeHubId);
      if (home && dist2(s.pos, home.pos) <= home.radius + 14) {
        hubWorkerCounts.set(home.id, (hubWorkerCounts.get(home.id) ?? 0) + 1);
      }
    }
  }

  // 1. Update hubs: labor-backed extraction (0 living workers = 0 harvest!), beacon burn (zero magic refuel!) & optical relay propagation
  const signalVisRange = state.ablation.infoLocalityEnabled ? 76 * Math.max(0.45, 1.25 - state.ablation.mistDensity * 0.42) : 220;
  for (const hub of state.hubs) {
    const presentCount = hubWorkerCounts.get(hub.id) ?? 0;
    const workerFactor = presentCount === 0 ? 0 : Math.min(1.35, 0.38 + presentCount * 0.18);
    const toolFactor = hub.stores.tools >= 2 ? 1.0 : 0.62;
    const decMods = getActiveDecreeModifiersForHub(state, hub.id);
    const laborPenalty = Math.max(0.35, 1 - decMods.laborDrag);
    const harvestMult = decMods.freezesHarvest ? 0.08 : decMods.grainMult;
    const grainFactor = (state.ablation.grainScarcity ? 0.18 : 1.0) * seasonGrainMult * toolFactor * harvestMult * laborPenalty;
    if (isLegacyResourceEconomyEnabled(state)) {
      const extracted = extractHubResourcesFromEcology(
        state,
        hub,
        workerFactor > 0 ? (hub.productionRate.grain ?? 0) : 0,
        workerFactor > 0 ? (hub.productionRate.timber ?? 0) : 0,
        workerFactor > 0 ? (hub.productionRate.stone ?? 0) : 0,
        dt,
      );
      if (extracted.grain > 0) {
        hub.stores.grain = Math.min(180, hub.stores.grain + extracted.grain * grainFactor * workerFactor);
      }
      if (extracted.timber > 0) {
        hub.stores.timber = Math.min(180, hub.stores.timber + extracted.timber * toolFactor * workerFactor * decMods.timberMult * laborPenalty);
      }
      if (extracted.stone > 0) {
        hub.stores.stone = Math.min(180, hub.stores.stone + extracted.stone * toolFactor * workerFactor * decMods.stoneMult * laborPenalty);
      }
    } else if (state.physicalEconomy) {
      state.physicalEconomy.telemetry.legacyFaucetBlockedCount += 1;
    }
    // Rain collection is pure physics; well-drawing requires physical 'draw-water' when physical economy is enabled!
    if (rainWaterBoost > 0) {
      hub.stores.water = Math.min(200, hub.stores.water + rainWaterBoost * dt);
    }
    if (!isPhysicalEconomyEnabled(state) && hub.productionRate.water && workerFactor > 0) {
      hub.stores.water = Math.min(200, hub.stores.water + hub.productionRate.water * dt * workerFactor);
    }

    // Beacon fuel burns physically; refueled ONLY by a living watchman executing 'tend-beacon' (no magic teleport!)
    if (hub.beaconLit) {
      hub.beaconFuel = Math.max(0, hub.beaconFuel - dt * 0.002);
      if (hub.beaconFuel <= 0.01) {
        hub.beaconLit = false;
      }
    }

    // Decay active optical beacon alert flare smoothly
    if ((hub.beaconAlert ?? 0) > 0) {
      hub.beaconAlert = Math.max(0, (hub.beaconAlert ?? 0) - dt * 0.032);
    }
  }

  // Maintain standalone procedural field beacons: burn down naturally until a watchman walks out to tend them
  if (!Array.isArray(state.fieldBeacons)) state.fieldBeacons = [];
  for (const fb of state.fieldBeacons) {
    if (fb.lit) {
      fb.fuel = Math.max(0, fb.fuel - dt * 0.0005);
      if (fb.fuel <= 0.01) {
        fb.lit = false;
      }
    }
    if (fb.alert > 0) fb.alert = Math.max(0, fb.alert - dt * 0.03);
  }

  // Optical beacon relay chain across both fixed hubs and standalone procedural field beacons
  if (runCognitiveTick) {
    type RelayNode = { id: string; name: string; pos: Vec2; lit: boolean; alert: number; alertTick?: number; setAlert: (v: number, t: number) => void };
    const nodes: RelayNode[] = [
      ...state.hubs.map((h) => ({
        id: h.id,
        name: h.name,
        pos: h.pos,
        lit: h.beaconLit,
        alert: h.beaconAlert ?? 0,
        alertTick: h.beaconAlertTick,
        setAlert: (v: number, t: number) => {
          h.beaconAlert = v;
          h.beaconAlertTick = t;
        },
      })),
      ...state.fieldBeacons.map((fb) => ({
        id: fb.id,
        name: fb.name,
        pos: fb.pos,
        lit: fb.lit,
        alert: fb.alert,
        alertTick: fb.alertTick,
        setAlert: (v: number, t: number) => {
          fb.alert = v;
          fb.alertTick = t;
        },
      })),
    ];

    for (const src of nodes) {
      if (src.alert < 0.55 || src.alertTick === undefined) continue;
      if (state.tick - src.alertTick < 6) continue;
      for (const dst of nodes) {
        if (dst.id === src.id || !dst.lit) continue;
        if (dst.alert > 0.25) continue;
        if (dst.alertTick !== undefined && state.tick - dst.alertTick < 28) continue;
        const d = dist2(src.pos, dst.pos);
        if (d <= signalVisRange + 16) {
          dst.setAlert(0.86, state.tick);
          pushCausal(state, {
            kind: 'signal',
            actorIds: [],
            location: { ...dst.pos },
            causeIds: [],
            objectiveSummary: `Эстафета огня: маяк «${dst.name}» принял и повторил сигнал от «${src.name}» (${Math.round(d)} м).`,
            perceivedSummary: 'Дозорные у соседнего рубежа заметили высокий огонь сквозь туман.',
            mechanism: 'Локальная оптическая ретрансляция между маяками',
          });
        }
      }
    }
  }

  // 2. Ensure crewed transport ownership; unmanned carts and barges stay parked!
  ensureTransportCrew(state);

  // Move supply carts physically along road polylines ONLY when driven by a living driver
  for (const cart of state.carts) {
    const road = findRoadBetween(state, cart.fromHubId, cart.toHubId);
    if (!road) continue;
    if (road.blocked) {
      cart.status = 'stalled';
      continue;
    }
    const driver = cart.driverId
      ? state.subjects.find((s) => s.id === cart.driverId && s.alive && !s.expeditionId)
      : undefined;
    if (!driver) {
      cart.driverId = undefined;
      cart.status = 'unmanned';
      continue;
    }
    if (cart.waitTimer > 0) {
      cart.waitTimer -= dt;
      driver.pos.x = cart.pos.x;
      driver.pos.z = cart.pos.z;
      driver.heading = cart.heading;
      continue;
    }

    const fromHub = getHubById(state, cart.fromHubId)!;
    const toHub = getHubById(state, cart.toHubId)!;
    const slope = terrainSlope(cart.pos.x, cart.pos.z);
    const loadWeight = (cart.cargo.grain + cart.cargo.timber + cart.cargo.stone) / 30;
    const weatherSlow = state.weather === 'rain' ? 0.8 : state.weather === 'snow' ? 0.68 : 1.0;
    const wearSlow = 1 - road.wear * 0.28;
    const effectiveSpeed = Math.max(0.85, cart.speed * weatherSlow * wearSlow * (1 - slope * 0.45) * (1 - loadWeight * 0.18));
    const len = Math.max(10, roadLength(road.waypoints));

    cart.status = 'moving';
    cart.routeProgress += (cart.direction * effectiveSpeed * dt) / len;
    cart.wheelPhase += effectiveSpeed * dt * 1.4;
    road.wear = clamp01(road.wear + dt * (state.weather === 'rain' ? 0.004 : 0.0012));

    if (cart.routeProgress >= 1 || cart.routeProgress <= 0) {
      const arrivedAt = cart.routeProgress >= 1 ? toHub : fromHub;
      const reverseTarget = cart.routeProgress >= 1 ? fromHub : toHub;
      cart.routeProgress = cart.routeProgress >= 1 ? 1 : 0;
      cart.direction = cart.direction === 1 ? -1 : 1;
      cart.waitTimer = 3.5;

      // Real material transfer: unload cargo into arrived hub, update inter-settlement trust!
      const deliveredSummary: string[] = [];
      for (const key of ['grain', 'timber', 'stone', 'water', 'tools'] as const) {
        if (cart.cargo[key] > 0) {
          arrivedAt.stores[key] += cart.cargo[key];
          deliveredSummary.push(`${key}:${Math.round(cart.cargo[key])}`);
          cart.cargo[key] = 0;
        }
      }
      if (deliveredSummary.length > 0) {
        updateHubRelation(state, arrivedAt.id, reverseTarget.id, 0.035, -0.025, 1);
      }

      if (deliveredSummary.length > 0 && runCognitiveTick) {
        pushCausal(state, {
          kind: 'material',
          actorIds: [driver.id],
          location: { ...arrivedAt.pos },
          causeIds: [],
          objectiveSummary: `${driver.name} доставил груз (${cart.name}: ${deliveredSummary.join(', ')}) в «${arrivedAt.name}».`,
          perceivedSummary: `На складе «${arrivedAt.name}» прибавилось припасов.`,
          mechanism: 'Физическая доставка возницей по маршруту',
        });
      }

      // Respect trade embargo & state war when reloading
      const rel = state.hubRelations[hubRelationKey(arrivedAt.id, reverseTarget.id)];
      const facA = state.factions.find((f) => f.id === arrivedAt.factionId);
      const atWar = facA?.diplomacy?.[reverseTarget.factionId ?? ''] === 'war';
      const underEmbargo = Boolean(rel?.embargo) || atWar;
      if (!underEmbargo) {
        if (arrivedAt.stores.grain > 40 && reverseTarget.stores.grain < 90) {
          const amt = Math.min(14, Math.floor(arrivedAt.stores.grain - 30));
          arrivedAt.stores.grain -= amt;
          cart.cargo.grain = amt;
        } else if (arrivedAt.stores.timber > 40) {
          const amt = Math.min(14, Math.floor(arrivedAt.stores.timber - 30));
          arrivedAt.stores.timber -= amt;
          cart.cargo.timber = amt;
        } else if (arrivedAt.stores.stone > 40) {
          const amt = Math.min(12, Math.floor(arrivedAt.stores.stone - 30));
          arrivedAt.stores.stone -= amt;
          cart.cargo.stone = amt;
        }
        cart.cargo.water = Math.min(4, Math.floor(arrivedAt.stores.water * 0.08));
        arrivedAt.stores.water = Math.max(0, arrivedAt.stores.water - cart.cargo.water);
      }
    }

    const forwardOrder = road.fromHubId === cart.fromHubId ? cart.routeProgress : 1 - cart.routeProgress;
    const sample = samplePolyline(road.waypoints, forwardOrder);
    cart.pos.x = sample.pos.x;
    cart.pos.z = sample.pos.z;
    cart.heading = cart.direction === 1 ? sample.heading : sample.heading + Math.PI;
    // Physically keep the living driver seated on the moving cart
    driver.pos.x = cart.pos.x;
    driver.pos.z = cart.pos.z;
    driver.heading = cart.heading;
    driver.gaitPhase = cart.wheelPhase * 0.5;
  }

  // 2b. Move river barges along the winding river channel ONLY when piloted by a living captain
  for (const barge of state.barges ?? []) {
    const captain = barge.captainId
      ? state.subjects.find((s) => s.id === barge.captainId && s.alive && !s.expeditionId)
      : undefined;
    if (!captain) {
      barge.captainId = undefined;
      barge.status = 'unmanned';
      continue;
    }
    barge.status = 'moving';
    const weatherSlow = state.weather === 'rain' ? 0.85 : state.weather === 'snow' ? 0.72 : 1.0;
    barge.x += barge.direction * barge.speed * weatherSlow * dt;
    if (barge.x >= barge.maxX || barge.x <= barge.minX) {
      barge.x = Math.max(barge.minX, Math.min(barge.maxX, barge.x));
      barge.direction = barge.direction === 1 ? -1 : 1;
      const destId = barge.direction === -1 ? barge.toHubId : barge.fromHubId;
      const srcId = barge.direction === -1 ? barge.fromHubId : barge.toHubId;
      const dest = getHubById(state, destId);
      const src = getHubById(state, srcId);
      if (dest && src) {
        const facDest = state.factions.find((f) => f.id === dest.factionId);
        const atWar = facDest?.diplomacy?.[src.factionId ?? ''] === 'war';
        for (const k of ['grain', 'timber', 'stone', 'water', 'tools'] as const) {
          if (barge.cargo[k] > 0) {
            dest.stores[k] += barge.cargo[k];
            barge.cargo[k] = 0;
          }
        }
        updateHubRelation(state, dest.id, src.id, 0.03, -0.02, 1);
        if (!atWar) {
          if (dest.stores.timber > 36) {
            barge.cargo.timber = 8;
            dest.stores.timber -= 8;
          } else if (dest.stores.grain > 42) {
            barge.cargo.grain = 10;
            dest.stores.grain -= 10;
          }
        }
      }
    }
    // Keep the living captain physically standing aboard the river barge
    captain.pos.x = barge.x;
    captain.pos.z = riverCenterZ(barge.x);
    if (captain.rzx.sharedIntent.actionKind !== 'pilot-transport') {
      requestNpcDirective(state, captain, {
        proposerModule: 'world:bargePilot',
        actionKind: 'pilot-transport',
        intentCategory: 'logistics',
        targetId: barge.id,
        priority: 0.8,
        expectedOutcome: 0.78,
        risk: 0.12,
        reasonRu: `управление баржей «${barge.name}»`,
        interruptible: false,
        forceOnCrisisReflex: true,
      });
    }
    captain.activeConceptId = ACTION_CONCEPT_LEXICON['pilot-transport'].id;
  }

  // 2c. Step physical diplomatic envoys & road repair workers (zero teleportation!)
  if (!Array.isArray(state.envoys)) state.envoys = [];
  for (const env of state.envoys) {
    if (env.status !== 'traveling') continue;
    const subject = state.subjects.find((s) => s.id === env.envoyId && s.alive);
    const toHub = getHubById(state, env.toHubId);
    if (!subject || !toHub) {
      env.status = 'lost';
      continue;
    }
    updateActiveExecutionTarget(subject, { ...toHub.pos }, toHub.id);
    subject.activeConceptId = ACTION_CONCEPT_LEXICON['escort-envoy'].id;
    if (dist2(subject.pos, toHub.pos) <= toHub.radius + 6) {
      for (const k of ['grain', 'timber', 'stone', 'water', 'tools'] as const) {
        const gift = Math.min(subject.pack[k], env.cargo[k]);
        if (gift > 0) {
          subject.pack[k] -= gift;
          toHub.stores[k] += gift;
        }
      }
      env.status = 'delivered';
      const rel = updateHubRelation(state, env.fromHubId, env.toHubId, 0.14, -0.28, 1);
      recordDeed(subject, `Вручил мирный дар «${toHub.name}»`, 0.9);
      commitExecutionFeedback(state, subject, {
        expected: 0.75,
        actual: 0.9,
        outcomeKind: 'success',
        selfCaused: true,
        actionKind: 'escort-envoy',
        intentCategory: 'diplomatic',
        note: `посольский дар доставлен в «${toHub.name}»`,
        location: { ...toHub.pos },
      });
      recordMemeApplication(state, subject, ['diplomacy', 'escort-envoy', 'trade'], true);
      subject.rzx.lastUtterance = `Дар передан в «${toHub.name}».`;
      subject.rzx.lastUtteranceTick = state.tick;
      subject.talkPulse = 0.9;
      pushCausal(state, {
        kind: 'communication',
        actorIds: [subject.id],
        location: { ...toHub.pos },
        causeIds: [],
        objectiveSummary: `${subject.name} лично вручил дар «${toHub.name}» (зерно ${env.cargo.grain}, вода ${env.cargo.water}).`,
        perceivedSummary: rel.embargo
          ? 'Трения ослабли, но торговый разрыв пока сохраняется.'
          : 'Торговый путь восстановлен, доверие между узлами выросло.',
        mechanism: 'Физическое посольство и снятие эмбарго',
      });
    }
  }
  state.envoys = state.envoys.filter((e) => e.status === 'traveling' || state.tick - e.startedTick < 120);

  if (!Array.isArray(state.pendingRepairs)) state.pendingRepairs = [];
  for (const rep of state.pendingRepairs) {
    if (rep.status !== 'traveling') continue;
    const worker = state.subjects.find((s) => s.id === rep.workerId && s.alive);
    const road = state.roads.find((r) => r.id === rep.roadId);
    if (!worker || !road) {
      rep.status = 'aborted';
      if (worker) worker.pendingRoadId = undefined;
      continue;
    }
    updateActiveExecutionTarget(worker, { ...rep.targetPos }, road.id);
    worker.activeConceptId = ACTION_CONCEPT_LEXICON['repair-road'].id;
    if (dist2(worker.pos, rep.targetPos) <= 10) {
      const used = Math.min(worker.pack.timber, rep.timberCarried);
      worker.pack.timber -= used;
      road.wear = 0.08;
      road.blocked = false;
      if (road.id === 'road-castle-east') state.ablation.eastRoadBlocked = false;
      worker.pendingRoadId = undefined;
      worker.experience['repair-road'] = clamp01((worker.experience['repair-road'] ?? 0) + 0.08);
      worker.observedTendency = describeTendency(worker.experience);
      recordDeed(worker, 'Починил разбитый тракт', 0.65);
      worker.rzx.lastUtterance = 'Колея выровнена, обозы пройдут спокойно.';
      worker.rzx.lastUtteranceTick = state.tick;
      worker.talkPulse = 0.75;
      rep.status = 'repaired';
      pushCausal(state, {
        kind: 'material',
        actorIds: [worker.id],
        location: { ...rep.targetPos },
        causeIds: [],
        objectiveSummary: `${worker.name} лично починил участок тракта (−${used} лес).`,
        perceivedSummary: 'Дорога выровнена и снова открыта для обозов.',
        mechanism: 'Физический ремонт пути дорожным мастером',
      });
    }
  }
  state.pendingRepairs = state.pendingRepairs.filter((p) => p.status === 'traveling' || state.tick - p.startedTick < 80);

  // 3. Move & update autonomous subjects (Physics decoupled from Cognitive Scheduler!)
  const weatherCold = state.season === 'winter' || state.weather === 'snow' ? 0.015 : state.weather === 'rain' ? 0.006 : 0;
  const nightCold = (state.hourOfDay < 6 || state.hourOfDay > 20 ? 0.014 : 0.004) + weatherCold;
  const uidMem = () => `mem-${state.nextId++}`;

  // Precompute active skirmish centers once per tick instead of scanning per subject
  const activeSkirmishes = (state.skirmishes ?? []).filter((sk) => sk.endsTick > state.tick);
  // Spatial buckets (60m cells) for fast O(1) hearing/social neighbor lookup
  const spatialCells = new Map<string, Subject[]>();
  const CELL_SIZE = 60;
  for (const subj of state.subjects) {
    if (!subj.alive) continue;
    const key = `${Math.floor(subj.pos.x / CELL_SIZE)},${Math.floor(subj.pos.z / CELL_SIZE)}`;
    const bucket = spatialCells.get(key);
    if (bucket) bucket.push(subj);
    else spatialCells.set(key, [subj]);
  }
  const activeExpeditionMap = new Map<string, Expedition>();
  for (const e of state.expeditions) {
    if (e.status === 'traveling' || e.status === 'building') activeExpeditionMap.set(e.id, e);
  }
  const subjectById = new Map<string, Subject>();
  for (const subj of state.subjects) subjectById.set(subj.id, subj);
  const activeEnvoySubjectIds = new Set<string>();
  for (const e of state.envoys ?? []) {
    if (e.status === 'traveling') activeEnvoySubjectIds.add(e.envoyId);
  }

  // Update subjective predictions BEFORE RZX cognition consumes them (eliminates 1-cycle lag!)
  stepPredictiveCognition(state, dt);

  // Cognitive Scheduler budgets for this tick (strictly separate from physics!)
  const cpuLoadFactor = Math.min(1.5, Math.max(0, tel.lastFrameTimeMs / 33.3));
  let urgentBudgetLeft = cfg.urgentCognitiveBudget;
  let partialBudgetLeft = cfg.partialCognitiveBudget;
  let bgBudgetLeft = cfg.backgroundCognitiveBudget;
  let eventBudgetLeft = cfg.eventQueueBudget;
  let fullLodAssigned = 0;
  let nonMilitaryLodViolationsThisTick = 0;
  let backlogThisTick = 0;
  const deferredFullCandidates: Array<{ s: Subject; nearestHub: SettlementHub; priority: number }> = [];
  const tPhysLoopStart = nowMs();

  for (const s of state.subjects) {
    if (!s.alive) continue;

    // Decay talk pulse for speech bubbles / visual indication
    s.talkPulse = Math.max(0, s.talkPulse - dt * 0.28);

    // Physical cart driver intent tag
    if (s.pilotingTransportId) {
      if (s.rzx.sharedIntent.actionKind !== 'pilot-transport') {
        requestNpcDirective(state, s, {
          proposerModule: 'world:cartPilot',
          actionKind: 'pilot-transport',
          intentCategory: 'logistics',
          targetId: s.pilotingTransportId,
          priority: 0.8,
          expectedOutcome: 0.78,
          risk: 0.12,
          reasonRu: 'ведение повозки',
          interruptible: false,
          forceOnCrisisReflex: true,
        });
      }
      s.activeConceptId = ACTION_CONCEPT_LEXICON['pilot-transport'].id;
    }

    // Complete physical migration ONLY upon actually arriving at the destination hub!
    if (s.pendingMigrationHubId) {
      const destHub = getHubById(state, s.pendingMigrationHubId);
      if (!destHub) {
        s.pendingMigrationHubId = undefined;
      } else {
        updateActiveExecutionTarget(s, { ...destHub.pos }, destHub.id);
        s.activeConceptId = ACTION_CONCEPT_LEXICON.migrate.id;
        if (dist2(s.pos, destHub.pos) <= destHub.radius + 6) {
          s.homeHubId = destHub.id;
          s.pendingMigrationHubId = undefined;
          s.arrivedTick = state.tick;
          recordDeed(s, `Переселился в «${destHub.name}»`, 0.35);
          commitExecutionFeedback(state, s, {
            expected: 0.7,
            actual: 0.85,
            outcomeKind: 'success',
            selfCaused: true,
            actionKind: 'migrate',
            intentCategory: 'explore',
            note: `переселение в «${destHub.name}» завершено`,
            location: { ...destHub.pos },
          });
        }
      }
    }

    // Physical pact mutual-aid grain carrier dropoff upon arriving at allied settlement
    if (s.pendingAidHubId) {
      const aidHub = getHubById(state, s.pendingAidHubId);
      if (!aidHub) {
        s.pendingAidHubId = undefined;
      } else {
        updateActiveExecutionTarget(s, { ...aidHub.pos }, aidHub.id);
        if (dist2(s.pos, aidHub.pos) <= aidHub.radius + 6) {
          const aidGrain = Math.max(0, s.pack.grain - 2);
          if (aidGrain > 0) {
            s.pack.grain -= aidGrain;
            aidHub.stores.grain += aidGrain;
            updateHubRelation(state, s.homeHubId, aidHub.id, 0.05, -0.04, 1);
            recordDeed(s, `Принёс союзный хлеб в «${aidHub.name}»`, 0.5);
          }
          s.pendingAidHubId = undefined;
        }
      }
    }

    // Deposit raided or hauled pack goods when returning to home settlement (skip if carrying active envoy/repair/aid pack!)
    const homeForDrop = hubById.get(s.homeHubId);
    const hasMissionPack =
      Boolean(s.pendingRoadId) ||
      Boolean(s.pendingAidHubId) ||
      activeEnvoySubjectIds.has(s.id);
    if (!hasMissionPack && homeForDrop && dist2(s.pos, homeForDrop.pos) <= homeForDrop.radius + 4) {
      for (const k of ['timber', 'stone', 'tools'] as const) {
        if (s.pack[k] > 0) {
          homeForDrop.stores[k] += s.pack[k];
          s.pack[k] = 0;
        }
      }
      if (s.pack.water > 2) {
        const extraWater = s.pack.water - 2;
        homeForDrop.stores.water += extraWater;
        s.pack.water = 2;
      }
      if (s.pack.grain > 2) {
        const extra = s.pack.grain - 2;
        homeForDrop.stores.grain += extra;
        s.pack.grain = 2;
      }
    }

    // Physical metabolism (O(H) scan with zero allocation, replacing sort!)
    let nearestHub = state.hubs[0];
    let nearestHubDist = Infinity;
    for (let hi = 0; hi < state.hubs.length; hi++) {
      const h = state.hubs[hi];
      const hd = dist2(s.pos, h.pos);
      if (hd < nearestHubDist) {
        nearestHubDist = hd;
        nearestHub = h;
      }
    }
    const activeExpObj = s.expeditionId ? activeExpeditionMap.get(s.expeditionId) : undefined;
    const homePopCount = homePopCounts.get(s.homeHubId) ?? 1;
    const foodMult = getEffectiveSpeciesFoodMult(s);
    const useSurvivalAutonomy = isSurvivalAutonomyEnabled(state);
    const survProf = useSurvivalAutonomy ? ensureNpcSurvivalProfile(state, s) : null;

    if (useSurvivalAutonomy) {
      stepNpcSurvivalMetabolism(state, s, dt, nearestHub, foodMult, nightCold, activeExpObj);
    } else {
      const drainRate = (homePopCount >= 12 ? 0.0066 : 0.0048) * foodMult;
      if (foodMult > 0) {
        s.energy = clamp01(s.energy - dt * drainRate);
        s.hydration = clamp01(s.hydration - dt * 0.0045 * Math.max(0.5, foodMult));
      }
      const hubWarmth =
        dist2(s.pos, nearestHub.pos) < nearestHub.radius
          ? nearestHub.shelterLevel * 0.026 + (nearestHub.beaconLit ? 0.012 : 0)
          : 0;
      const campWarmth = activeExpObj && activeExpObj.cargo.timber > 0 ? 0.016 : 0;
      if ((s.species ?? 'human') === 'undead') s.warmth = 1;
      else s.warmth = clamp01(s.warmth - dt * (nightCold - Math.max(hubWarmth, campWarmth)));

      if (foodMult > 0 && s.energy < 0.45) {
        const mealSize = Number((1.5 * foodMult).toFixed(2));
        if (s.pack.grain > 0) {
          s.pack.grain -= 1;
          s.energy = clamp01(s.energy + 0.34);
        } else if (activeExpObj && activeExpObj.cargo.grain >= 1) {
          activeExpObj.cargo.grain = Math.max(0, activeExpObj.cargo.grain - 1);
          s.energy = clamp01(s.energy + 0.34);
        } else if (dist2(s.pos, nearestHub.pos) < nearestHub.radius + 4 && nearestHub.stores.grain >= mealSize) {
          nearestHub.stores.grain -= mealSize;
          s.energy = clamp01(s.energy + 0.32);
        }
      }
      if (foodMult > 0 && s.hydration < 0.45) {
        if (activeExpObj && activeExpObj.cargo.water >= 1) {
          activeExpObj.cargo.water = Math.max(0, activeExpObj.cargo.water - 1);
          s.hydration = clamp01(s.hydration + 0.4);
        } else if (dist2(s.pos, nearestHub.pos) < nearestHub.radius + 4 && nearestHub.stores.water >= 1) {
          nearestHub.stores.water -= 1;
          s.hydration = clamp01(s.hydration + 0.4);
        }
      }
    }

    // Physical movement toward current target (UNBLOCKED field rest & expedition camp sleep!)
    const isResting =
      s.rzx.sharedIntent.actionKind === 'rest' ||
      s.rzx.sharedIntent.actionKind === 'seek-shelter' ||
      Boolean(survProf && survProf.restMode !== 'none');
    if (s.carriedMessageIds.length > 0) {
      const mId = s.carriedMessageIds[0];
      const mandate = state.mandates.find((m) => m.id === mId && m.status === 'in-transit');
      if (mandate) {
        const dest = state.subjects.find((x) => x.id === mandate.targetSubjectId && x.alive);
        if (dest) {
          updateActiveExecutionTarget(s, { ...dest.pos }, dest.id);
          mandate.pos = { ...s.pos };
          if (dist2(s.pos, dest.pos) < 5.5) {
            s.carriedMessageIds.shift();
            mandate.status = 'received';
            resolveMandateAtRecipient(state, mandate, dest);
          }
        } else {
          s.carriedMessageIds.shift();
          mandate.status = 'expired';
        }
      } else {
        s.carriedMessageIds.shift();
      }
    }

    const physCaps =
      state.ablation?.integratedBehaviorEnabled !== false
        ? evaluatePhysiologyCapabilities(state, s)
        : null;
    const canWalkPhys = !physCaps || physCaps.moveMult > 0.01;
    const canWalkNow = canWalkPhys && (useSurvivalAutonomy ? !isResting : (!isResting || dist2(s.pos, nearestHub.pos) > 7));
    if (!s.pilotingTransportId && s.targetPos && canWalkNow) {
      const dx = s.targetPos.x - s.pos.x;
      const dz = s.targetPos.z - s.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.2) {
        const piCfgMove = getPredictiveIntegrationConfig(state);
        const expPace = activeExpObj
          ? piCfgMove.expeditionRangeRecalibrated
            ? activeExpObj.tier === 'far'
              ? 3.0
              : activeExpObj.tier === 'medium'
                ? 2.4
                : 1.8
            : activeExpObj.tier === 'far'
              ? 8.5
              : activeExpObj.tier === 'medium'
                ? 6.5
                : 4.5
          : 1.0;
        const moveProfile = computePredictiveMovementProfile(state, s, {
          onCart: Boolean(s.pilotingTransportId),
          threatNear: s.rzx.limbic.threat > 0.45,
        });
        const moveSpeed = moveProfile.effectiveSpeed * expPace * (physCaps ? physCaps.moveMult : 1.0);
        // Physically-grounded movement & turning inertia (NO cognitive decision locking!):
        // heavy pack / fatigue slows braking & acceleration so sudden intent shifts curve smoothly
        // instead of snapping velocity 180° in a single tick.
        const desiredVx = (dx / d) * moveSpeed;
        const desiredVz = (dz / d) * moveSpeed;
        const packRatio = clamp01(moveProfile.carriedWeight / Math.max(1, moveProfile.effectiveCapacity));
        const accelRate = Math.max(1.2, 3.6 - packRatio * 1.15 - s.fatigue * 0.85);
        const blend = clamp01(1 - Math.exp(-accelRate * dt));
        const curSpeed = Math.hypot(s.vel.x, s.vel.z);
        if (curSpeed < 0.05) {
          // Starting from standstill accelerates smoothly from rest
          const startBlend = clamp01(blend * 1.15);
          s.vel.x = desiredVx * startBlend;
          s.vel.z = desiredVz * startBlend;
        } else {
          s.vel.x = s.vel.x + (desiredVx - s.vel.x) * blend;
          s.vel.z = s.vel.z + (desiredVz - s.vel.z) * blend;
        }
        const nextSpeed = Math.hypot(s.vel.x, s.vel.z);
        if (nextSpeed > moveSpeed * 1.05) {
          const clampScale = moveSpeed / nextSpeed;
          s.vel.x *= clampScale;
          s.vel.z *= clampScale;
        }
        s.pos.x += s.vel.x * dt;
        s.pos.z += s.vel.z * dt;
        if (nextSpeed > 0.08) {
          const desiredHeading = Math.atan2(s.vel.x, s.vel.z);
          let dh = desiredHeading - (s.heading ?? desiredHeading);
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          const maxTurn = Math.max(0.45, (4.4 - packRatio * 1.3) * dt);
          s.heading = (s.heading ?? desiredHeading) + Math.max(-maxTurn, Math.min(maxTurn, dh));
        }
        s.gaitPhase += nextSpeed * dt * 2.8;
        if (!useSurvivalAutonomy) {
          s.fatigue = clamp01(s.fatigue + dt * moveProfile.energyDrainPerTick);
        }
      } else {
        // Gentle physical deceleration at waypoint
        s.vel.x *= 0.35;
        s.vel.z *= 0.35;
        if (Math.hypot(s.vel.x, s.vel.z) < 0.05) {
          s.vel.x = 0;
          s.vel.z = 0;
        }
        s.dwellTimer -= dt;
        if (!useSurvivalAutonomy) s.fatigue = clamp01(s.fatigue - dt * 0.025);
        if (s.dwellTimer <= 0 && runCognitiveTick) {
          // Execute localized material effect on arrival & choose next waypoint
          const act = s.rzx.sharedIntent.actionKind;
          s.experience[act] = clamp01((s.experience[act] ?? 0) + 0.04);
          s.observedTendency = describeTendency(s.experience);
          s.activeConceptId = ACTION_CONCEPT_LEXICON[act].id;
          let expected = 0.6;
          let actual = 0.65;
          const toolBonus = nearestHub && nearestHub.stores.tools >= 2 ? 1.0 : 0.65;

          if (act === 'forage' && nearestHub) {
            if (isPhysicalEconomyEnabled(state)) {
              const res = createPhysicalTaskForNpc(state, s, nearestHub, 'forage');
              actual = res.created ? 0.78 : 0.28;
            } else {
              const harvest = state.ablation.grainScarcity ? 0.5 : 2.6 * seasonGrainMult * toolBonus;
              nearestHub.stores.grain = Math.min(180, nearestHub.stores.grain + harvest);
              actual = state.ablation.grainScarcity ? 0.25 : 0.78;
            }
          } else if (act === 'fell-timber' && nearestHub) {
            if (isPhysicalEconomyEnabled(state)) {
              const res = createPhysicalTaskForNpc(state, s, nearestHub, 'fell-timber');
              actual = res.created ? 0.76 : 0.26;
            } else if (nearestHub.productionRate.timber) {
              nearestHub.stores.timber = Math.min(180, nearestHub.stores.timber + 2.2 * toolBonus);
              actual = 0.76;
            }
          } else if (act === 'quarry-stone' && nearestHub) {
            if (isPhysicalEconomyEnabled(state)) {
              const res = createPhysicalTaskForNpc(state, s, nearestHub, 'quarry-stone');
              actual = res.created ? 0.74 : 0.25;
            } else if (nearestHub.productionRate.stone) {
              nearestHub.stores.stone = Math.min(180, nearestHub.stores.stone + 1.8 * toolBonus);
              actual = 0.74;
            }
          } else if (act === 'draw-water' && nearestHub && nearestHub.productionRate.water) {
            if (dist2(s.pos, nearestHub.pos) <= nearestHub.radius + 18 || distanceToRiver(s.pos.x, s.pos.z) <= 22) {
              nearestHub.stores.water = Math.min(200, nearestHub.stores.water + 2.6);
              actual = 0.78;
            } else {
              updateActiveExecutionTarget(s, { ...nearestHub.pos }, nearestHub.id);
              actual = 0.35;
            }
          } else if (act === 'craft-tools' && nearestHub) {
            const atWorkshop = dist2(s.pos, nearestHub.pos) <= nearestHub.radius + 18;
            if (atWorkshop && (nearestHub.workshopLevel ?? 0.45) > 0.3 && nearestHub.stores.tools < 16 && nearestHub.stores.timber >= 14 && nearestHub.stores.stone >= 10) {
              nearestHub.stores.timber -= 2;
              nearestHub.stores.stone -= 1;
              nearestHub.stores.tools += 1;
              state.toolsCraftedCount = (state.toolsCraftedCount ?? 0) + 1;
              if (state.autoStats) state.autoStats.crafts = (state.autoStats.crafts ?? 0) + 1;
              recordDeed(s, `Выковал орудие в «${nearestHub.name}»`, 0.4);
              s.talkPulse = 0.6;
              actual = 0.88;
            } else {
              if (!atWorkshop) updateActiveExecutionTarget(s, { ...nearestHub.pos }, nearestHub.id);
              actual = 0.28;
            }
          } else if (act === 'tend-beacon' && nearestHub) {
            const atHubBeacon = dist2(s.pos, nearestHub.pos) <= nearestHub.radius + 20;
            const lowFb = (state.fieldBeacons ?? []).find(
              (fb) => fb.lit && fb.originHubId === nearestHub.id && fb.fuel < 0.38 && dist2(s.pos, fb.pos) <= 24,
            );
            if (atHubBeacon && nearestHub.beaconLit && nearestHub.beaconFuel < 0.45 && nearestHub.stores.timber >= 2) {
              nearestHub.stores.timber -= 2;
              nearestHub.beaconFuel = Math.min(1, nearestHub.beaconFuel + 0.65);
              state.beaconsTendedCount = (state.beaconsTendedCount ?? 0) + 1;
              if (state.autoStats) state.autoStats.beaconTends = (state.autoStats.beaconTends ?? 0) + 1;
              actual = 0.84;
            } else if (lowFb && nearestHub.stores.timber >= 2) {
              nearestHub.stores.timber -= 2;
              lowFb.fuel = Math.min(1, lowFb.fuel + 0.68);
              state.beaconsTendedCount = (state.beaconsTendedCount ?? 0) + 1;
              if (state.autoStats) state.autoStats.beaconTends = (state.autoStats.beaconTends ?? 0) + 1;
              actual = 0.82;
            } else {
              if (!atHubBeacon) updateActiveExecutionTarget(s, { ...nearestHub.pos }, nearestHub.id);
              actual = 0.32;
            }
          } else if (act === 'trade-fair') {
            const openFair = (state.activeFairs ?? []).find(
              (f) => f.endsTick > state.tick && dist2(s.pos, f.pos ?? nearestHub.pos) <= 18,
            );
            if (openFair) {
              openFair.tradesCompleted += 1;
              // Real physical item exchange attempt when a nearby participant holds a spare carried item
              const seFair = ensureSettlementEconomy(state);
              const sInvFair = seFair.inventories[s.id];
              const spareItem = sInvFair?.items.find((it) => it.lifecycleState === 'carried' && it.durability > 0);
              const buyerFair = spareItem
                ? state.subjects.find((o) => o.alive && o.id !== s.id && dist2(o.pos, s.pos) <= 18)
                : undefined;
              if (spareItem && buyerFair) {
                const ask = evaluatePriceForObserver(state, s, buyerFair, spareItem);
                const prop = proposeTradeOffer(state, s, buyerFair, spareItem.instanceId, { requestedGold: ask });
                if (prop.ok && prop.offer) {
                  const buyerMax = evaluatePriceForObserver(state, buyerFair, s, spareItem);
                  respondToTradeOffer(state, prop.offer.id, ask <= buyerMax * 1.15);
                }
              }
              const fairHub = getHubById(state, openFair.hubId);
              if (fairHub && nearestHub.id !== fairHub.id) {
                updateHubRelation(state, fairHub.id, nearestHub.id, 0.04, -0.03, 1);
              } else if (fairHub) {
                const neighbor = state.hubs.find((h) => h.id !== fairHub.id && dist2(h.pos, openFair.pos ?? fairHub.pos) <= 80);
                if (neighbor) updateHubRelation(state, fairHub.id, neighbor.id, 0.04, -0.03, 1);
              }
              actual = 0.86;
            }
          } else if (act === 'build' && nearestHub) {
            const atHubSite = dist2(s.pos, nearestHub.pos) <= nearestHub.radius + 20;
            if (atHubSite && nearestHub.stores.timber >= 2 && nearestHub.stores.stone >= 1) {
              nearestHub.stores.timber -= 2;
              nearestHub.stores.stone -= 1;
              const hasTools = nearestHub.stores.tools >= 1;
              if (hasTools && state.tick % 4 === 0) nearestHub.stores.tools = Math.max(0, nearestHub.stores.tools - 1);
              nearestHub.constructionProgress = clamp01(nearestHub.constructionProgress + (hasTools ? 0.045 : 0.02));
              nearestHub.shelterLevel = clamp01(nearestHub.shelterLevel + (hasTools ? 0.015 : 0.006));
              // Passing builders slowly repair worn roads connected to this hub
              for (const rd of state.roads) {
                if ((rd.fromHubId === nearestHub.id || rd.toHubId === nearestHub.id) && rd.wear > 0.2) {
                  rd.wear = Math.max(0.2, rd.wear - 0.04);
                }
              }
              actual = hasTools ? 0.85 : 0.45;
            } else {
              if (!atHubSite) updateActiveExecutionTarget(s, { ...nearestHub.pos }, nearestHub.id);
              actual = 0.22; // material deficit or not at build site!
            }
          } else if (act === 'rest') {
            s.fatigue = clamp01(s.fatigue - 0.35);
            actual = 0.8;
          }

          const externalSurprise =
            (act === 'forage' && Boolean(state.ablation.grainScarcity)) ||
            (act === 'build' && actual < 0.3);
          commitExecutionFeedback(state, s, {
            expected,
            actual,
            outcomeKind: actual >= 0.6 ? 'success' : actual >= 0.35 ? 'partial' : externalSurprise ? 'world_surprise' : 'failure',
            selfCaused: !externalSurprise,
            externalFactor: externalSurprise ? 'локальный дефицит ресурсов' : undefined,
            actionKind: act,
            note: `${actionLabelRu(act)}: ожид. ${Math.round(expected * 100)}% / факт ${Math.round(actual * 100)}%`,
            location: { ...s.pos },
          });
          recordMemeApplication(state, s, [act, ACTION_CONCEPT_LEXICON[act].id], actual >= 0.5);
          completeActiveTaskAndMaybeResume(state, s, actual >= 0.35 ? 'completed' : 'cancelled');

          // Pick next contextual destination around home or neighbor hub (unless committed to an active expedition)
          const activeExp = s.expeditionId
            ? state.expeditions.find((e) => e.id === s.expeditionId && (e.status === 'traveling' || e.status === 'building'))
            : undefined;
          if (activeExp) {
            const activeCamp = useSurvivalAutonomy ? ensureSurvivalState(state).camps[activeExp.id] : undefined;
            if (!activeCamp?.active) updateActiveExecutionTarget(s, { ...activeExp.targetPos }, activeExp.id);
            s.dwellTimer = 0.8;
          } else {
            const home = getHubById(state, s.homeHubId) ?? nearestHub;
            if (act === 'haul' || act === 'deliver') {
              const otherHub = state.hubs[(hashString(s.id) + state.tick) % state.hubs.length];
              updateActiveExecutionTarget(
                s,
                { x: otherHub.pos.x + (Math.sin(state.tick * 0.7) * 5), z: otherHub.pos.z + (Math.cos(state.tick * 0.7) * 5) },
                otherHub.id,
              );
            } else {
              const angle = hashString(s.id) * 0.1 + state.tick * 0.9;
              const r = act === 'patrol' || act === 'observe' ? home.radius * 0.92 : home.radius * 0.52;
              updateActiveExecutionTarget(s, { x: home.pos.x + Math.cos(angle) * r, z: home.pos.z + Math.sin(angle) * r }, home.id);
            }
            s.dwellTimer = 2.0 + ((hashString(s.id) + state.tick) % 5);
          }
        }
      }
    } else {
      s.vel.x = 0;
      s.vel.z = 0;
      if (!useSurvivalAutonomy) s.fatigue = clamp01(s.fatigue - dt * 0.032);
    }

    // Architectural Invariant: Non-military LOD is strictly forbidden.
    // Every ordinary NPC ALWAYS keeps full individual RZX simulation.
    // If an external mutation or corrupted state ever puts a non-military NPC into LOD,
    // record a violation in telemetry and immediately restore 'full'.
    const distPlayer = dist2(s.pos, state.player.pos);
    if (s.cognitionLod !== 'full') {
      const prevLod = s.cognitionLod;
      const paTyped = state.politicsAndArmies as { npcToArmyId?: Record<string, string> } | undefined;
      const inArmy = Boolean(paTyped?.npcToArmyId?.[s.id]);
      if (!inArmy) {
        nonMilitaryLodViolationsThisTick++;
        if (tel.nonMilitaryLodViolations.length < 100) {
          tel.nonMilitaryLodViolations.push({
            tick: state.tick,
            npcId: s.id,
            system: 'world_step',
            previousLod: prevLod,
            reason: 'Невоенный NPC обнаружен в упрощённом LOD — принудительно восстановлен в full',
          });
        }
      }
      s.cognitionLod = 'full';
    }
    fullLodAssigned++;

    // Physical mortality continuity when energy, hydration, warmth, or exhaustion stay critically depleted
    const isStarving = (s.species ?? 'human') !== 'undead' && s.energy <= 0.02;
    const isDehydrated = (s.species ?? 'human') !== 'undead' && s.hydration <= 0.02;
    const isFreezing = (s.species ?? 'human') !== 'undead' && s.warmth <= 0.03;
    const isExhausted = (s.species ?? 'human') !== 'undead' && s.fatigue >= 0.99;
    if (isStarving || isDehydrated || isFreezing || isExhausted) {
      if ((isStarving || isDehydrated) && runCognitiveTick) {
        enqueueRzxEvent(state, s, 'immediate_danger', 'metabolism', isDehydrated ? 'критическое обезвоживание' : 'критическое истощение');
      }
      const dmgRate = useSurvivalAutonomy
        ? (isDehydrated ? SURVIVAL_RATES.dehydrationIntegrityDmgPerSec : 0) +
          (isStarving ? SURVIVAL_RATES.starvationIntegrityDmgPerSec : 0) +
          (isFreezing ? 0.004 : 0) +
          (isExhausted ? SURVIVAL_RATES.exhaustionIntegrityDmgPerSec : 0)
        : 0.012;
      s.integrity = clamp01(s.integrity - dt * dmgRate);
      if (s.integrity <= 0.01) {
        const dCat = isDehydrated ? 'dehydration' : isStarving ? 'starvation' : isExhausted ? 'exhaustion' : 'other';
        const dLabel = isDehydrated ? 'обезвоживания' : isStarving ? 'голода' : isExhausted ? 'истощения' : 'холода';
        finalizeNpcDeathCleanup(state, s, `Погиб от ${dLabel}`);
        recordSubjectDeathForUndead(state, s);
        registerCorpseFromDeath(state, s, `Погиб от ${dLabel} возле «${nearestHub.name}».`);
        recordDeathDiagnostic(
          state,
          s,
          dCat,
          `${s.name} погиб от ${dLabel} возле «${nearestHub.name}».`,
          [isDehydrated ? 'нет воды' : '', isStarving ? 'нет еды' : '', isExhausted ? 'нет отдыха' : ''].filter(Boolean),
          s.rzx.sharedIntent.actionKind,
        );
        pushCausal(state, {
          kind: 'death',
          actorIds: [s.id],
          location: { ...s.pos },
          causeIds: [],
          objectiveSummary: `${s.name} погиб от ${dLabel} возле «${nearestHub.name}».`,
          perceivedSummary: 'Находившиеся рядом свидетели запомнят утрату и усилят осторожность.',
          mechanism: 'Физическая непрерывность состояния организма',
        });
        for (const peer of state.subjects) {
          if (peer.alive && peer.relations[s.id] && dist2(peer.pos, s.pos) <= 44) {
            enqueueRzxEvent(state, peer, 'ally_death', s.id, s.name);
            pushMemory(
              peer,
              {
                tick: state.tick,
                channel: 'episodic',
                summary: `Утрата: ${s.name} не выдержал нехватки сил.`,
                sourceId: peer.id,
                hopCount: 0,
                confidence: 0.9,
                emotionalCharge: -0.65,
                salience: 0.95,
                location: { ...s.pos },
                mutated: false,
              },
              state.ablation.memoryEnabled,
              uidMem,
            );
          }
        }
        continue;
      }
    }

    if (!runCognitiveTick) continue;

    // ------------------------------------------------------------------------
    // MULTI-FREQUENCY RZX SCHEDULER (Events -> Partial -> Full -> Memory)
    // ------------------------------------------------------------------------
    const sched = ensureSubjectScheduler(s, state.seed, state.tick, cfg);
    ensureSubjectCardScheduler(s, state.seed, state.tick, cfg);
    const inSkirmishNear = activeSkirmishes.some((sk) => dist2(sk.location, s.pos) <= 45);
    sched.behaviorState = computeNpcBehaviorState(s, inSkirmishNear, distPlayer, cfg);

    // 1. Drain event-driven queue (priority 1..8, TTL, coalescing, delay metrics)
    let triggerImmediateFull = false;
    let triggerImmediatePartial = false;
    const affectedComps = new Set<import('./types').RzxCognitiveComponent>();
    if (s.pendingEvents && s.pendingEvents.length > 0) {
      const tEvt0 = nowMs();
      // Drop expired events cleanly so queue never grows unbounded
      const liveEvents = [];
      for (const ev of s.pendingEvents) {
        if (ev.expiresTick < state.tick) {
          tel.totalEventsExpired += 1;
          tel.windowMissedDeadlines += 1;
        } else {
          liveEvents.push(ev);
        }
      }
      liveEvents.sort((a, b) => a.priority - b.priority || a.createdTick - b.createdTick);

      const keepEvents = [];
      for (const ev of liveEvents) {
        const age = state.tick - ev.createdTick;
        const canProcessNow =
          cfg.eventProcessingMode !== 'scheduled_only' &&
          (eventBudgetLeft > 0 || ev.priority === 1 || age >= cfg.maxEventQueueDelay);
        if (canProcessNow) {
          if (eventBudgetLeft > 0) eventBudgetLeft--;
          tel.windowEventsProcessed += 1;
          tel.windowEventDelaysSum += age;
          tel.windowEventDelayCount += 1;
          if (age > tel.windowMaxEventDelay) tel.windowMaxEventDelay = age;
          lab.lastTickEventsProcessed += 1;
          sched.processedEventsCount += 1;
          for (const c of ev.affectedComponents) affectedComps.add(c);
          if (ev.priority <= 2 && cfg.immediateFullUpdate) triggerImmediateFull = true;
          else if (ev.priority <= 5 && cfg.immediatePartialUpdate) triggerImmediatePartial = true;
          else if (cfg.eventProcessingMode === 'event_first' && ev.priority <= 6) triggerImmediatePartial = true;
        } else {
          keepEvents.push(ev);
        }
      }
      s.pendingEvents = keepEvents;
      subTiming.eventProcessing += nowMs() - tEvt0;
    }

    // 2. Partial cognitive update (scheduled OR triggered by events)
    const partialDue = state.tick - sched.lastPartialUpdateTick >= cfg.partialCognitiveInterval;
    if ((triggerImmediatePartial || partialDue) && (triggerImmediatePartial || partialBudgetLeft > 0)) {
      if (!triggerImmediatePartial) partialBudgetLeft--;
      const tPerc0 = nowMs();
      const comps = affectedComps.size > 0
        ? Array.from(affectedComps)
        : (['motivation', 'emotion', 'perception'] as import('./types').RzxCognitiveComponent[]);
      if (state.tick - sched.lastPerceptionTick >= cfg.perceptionUpdateInterval) {
        sched.lastPerceptionTick = state.tick;
        comps.push('perception');
      }
      const stimP = buildStimulusForSubject(state, s, nearestHub);
      subTiming.perception += nowMs() - tPerc0;
      s.rzx = stepRzxPartial(s, stimP, comps, state.ablation.memoryEnabled, subTiming);
      sched.lastPartialUpdateTick = state.tick;
      sched.processedPartialCount += 1;
      tel.windowPartialUpdates += 1;
      tel.windowProcessedTasks += 1;
      lab.lastTickTasksProcessed += 1;
    }

    // 3. Full RZX cognitive cycle (staggered deterministic phase + adaptive interval + max state age)
    const adaptiveInterval = computeAdaptiveFullInterval(cfg, s, cpuLoadFactor, sched.behaviorState);
    const stateAge = state.tick - sched.lastFullUpdateTick;
    const isMaxAgeExceeded = stateAge >= cfg.maxCognitiveStateAge;
    const isHardStarvationLimit = stateAge >= cfg.maxCognitiveStateAge + 2;
    if (stateAge > tel.windowMaxCognitiveStateAge) {
      tel.windowMaxCognitiveStateAge = stateAge;
    }
    const phaseReady = cfg.staggeredScheduling
      ? state.tick >= sched.nextFullUpdateTick
      : stateAge >= adaptiveInterval;
    const isUrgentFull = triggerImmediateFull || Boolean(sched.pendingUrgentReason) || isMaxAgeExceeded;

    if (isUrgentFull || phaseReady) {
      const canRunUrgent = isUrgentFull && (urgentBudgetLeft > 0 || isHardStarvationLimit);
      const canRunBg = !isUrgentFull && bgBudgetLeft > 0;
      if (canRunUrgent || canRunBg) {
        if (canRunUrgent && urgentBudgetLeft > 0) urgentBudgetLeft--;
        else if (!canRunUrgent) bgBudgetLeft--;
        const tStim0 = nowMs();
        const stimulus = buildStimulusForSubject(state, s, nearestHub);
        subTiming.perception += nowMs() - tStim0;

        const prevActionKind = s.rzx.sharedIntent.actionKind;
        stepPerceptionDecay(state, s);
        perceiveSocialPredictiveSignals(state, s, HEARING_RADIUS, getVisibilityRange(state));
        if (state.ablation.hesolEnabled !== false) {
          stepHesolEmotionalDynamics(state, s, dt * Math.max(1, stateAge));
          if (stimulus.nearestOtherId && stimulus.nearestOtherDist <= getVisibilityRange(state) * 0.85) {
            reactivateEmotionalMemories(state, s, {
              cueActorId: stimulus.nearestOtherId,
              cueTags: [nearestHub.id],
            });
          }
        }
        const res = stepRzxCognition(
          s,
          stimulus,
          state.ablation.rzxEnabled,
          state.ablation.memoryEnabled,
          subTiming,
          { ...getRzxAblationOpts(state), coEvolution: getActiveCoEvolutionProfile(state), ageCognitive: ensureNpcAgeProfile(state, s).cognitive },
        );
        s.rzx = res.state;
        if (res.state.lastDecisionTrace?.pfcInhibited) {
          ensureCoEvolutionTelemetry(state).pfcOverridesObserved += 1;
        }
        const chosenAct = res.state.sharedIntent.actionKind;
        // Propagate spatially-grounded RZX target smoothly into physical navigation when no expedition/reflex overrides it
        if (
          res.state.sharedIntent.targetPos &&
          !s.expeditionId &&
          !s.pilotingTransportId &&
          s.carriedMessageIds.length === 0 &&
          (!s.rzx.activeExecutionPlan?.isReflex || state.tick - s.rzx.activeExecutionPlan.startedTick > 10)
        ) {
          if (
            chosenAct === 'withdraw' ||
            chosenAct === 'observe' ||
            chosenAct === 'trade-fair' ||
            chosenAct === 'converse' ||
            (chosenAct === 'patrol' && Boolean(stimulus.dominantThreatPercept))
          ) {
            updateActiveExecutionTarget(s, { ...res.state.sharedIntent.targetPos }, res.state.sharedIntent.targetId, state.tick);
          }
        }
        const threatScale = stimulus.dominantThreatPercept
          ? stimulus.dominantThreatPercept.perceptualStrength * stimulus.dominantThreatPercept.motivationalRelevance
          : stimulus.nearestOtherWariness * (stimulus.spatialProximityResonance ?? 0.4);
        const predMot = evaluatePredictiveMotivation(state, s, {
          subjectAction: chosenAct,
          contextLabelRu: actionLabelRu(chosenAct),
          expectedResourceGain: chosenAct === 'forage' || chosenAct === 'fell-timber' || chosenAct === 'quarry-stone' ? 3.5 : 0,
          expectedDamage: clamp01((stimulus.inCrisis ? 0.25 : 0) + threatScale * 0.55),
          expectedSocialGain: chosenAct === 'converse' || chosenAct === 'trade-fair' || chosenAct === 'escort-envoy' ? 0.4 : 0,
          informationQuality: stimulus.dominantPercept?.perceptualConfidence ?? clamp01(stimulus.visibility),
          isDuelOrSpectacle: chosenAct === 'patrol' && ((s.aggression ?? 0) > 0.65 || threatScale > 0.42),
        });
        if (predMot.direction === 'withdraw_avoid') {
          // Emit observable retreat posture/warning so nearby peers perceive and react individually via RZX!
          emitSocialPredictiveSignal(state, s, predMot, 'gesture');
          if (chosenAct !== 'withdraw' && chosenAct !== 'rest' && (s.rzx.limbic.threat > 0.58 || s.integrity < 0.45)) {
            requestNpcDirective(state, s, {
              proposerModule: 'world:predictiveMotivation',
              actionKind: 'withdraw',
              intentCategory: 'retreat',
              targetPos: res.state.sharedIntent.targetPos,
              priority: 0.84,
              expectedOutcome: 0.65,
              risk: 0.2,
              reasonRu: predMot.selectedReaction,
              forceOnCrisisReflex: true,
            });
          }
        } else if (predMot.direction === 'support_stimulate' || predMot.direction === 'initiate_provoke' || predMot.direction === 'warn_dissuade') {
          if (res.utterance || chosenAct === 'converse' || chosenAct === 'patrol' || chosenAct === 'trade-fair') {
            emitSocialPredictiveSignal(state, s, predMot, 'speech');
          }
        }
        // Wire Need Acquisition Strategy into autonomous food/tool need arbitration
        if ((s.energy < 0.42 || nearestHub.stores.grain < 14) && getPredictiveIntegrationConfig(state).needAcquisitionStrategy) {
          const se = state.settlementEconomy as { inventories?: Record<string, { gold?: number }> } | undefined;
          const ownGold = se?.inventories?.[s.id]?.gold ?? 0;
          const needDec = evaluateNeedAcquisitionStrategy(state, s, 'grain', {
            freeAvailable: nearestHub.stores.grain >= 6,
            sellerAvailable: Boolean(stimulus.fairOpenNearby || stimulus.nearbySubjectCount >= 2),
            goldAvailable: ownGold,
            price: 6,
            canCraft: false,
            craftTimeTicks: 24,
            ownerPresent: stimulus.nearbySubjectCount > 0,
            targetStrengthRatio: stimulus.nearestOtherStrengthRatio ?? 1,
            trustInSeller: stimulus.nearestOtherTrust,
          });
          if (needDec.chosenMethod === 'buy' && stimulus.fairOpenNearby) {
            requestNpcDirective(state, s, {
              proposerModule: 'world:needAcquisition',
              actionKind: 'trade-fair',
              intentCategory: 'trade',
              priority: 0.68,
              expectedOutcome: 0.72,
              risk: 0.12,
              reasonRu: 'стратегия добычи пищи: покупка',
            });
          }
        }
        if (s.rzx.sharedIntent.actionKind !== prevActionKind) {
          transitionNpcTask(state, s, s.rzx.sharedIntent.actionKind, {
            origin: 'predictive_motivation',
            targetPos: s.targetPos,
            motivationRu: predMot.selectedReaction,
            priority: clamp01(0.45 + Math.abs(predMot.desirability) * 0.45),
            expectedOutcome: clamp01(0.5 + predMot.desirability * 0.45),
            interruptReasonRu: `новое решение RZX (${predMot.direction})`,
          });
        }
        s.activeConceptId = ACTION_CONCEPT_LEXICON[s.rzx.sharedIntent.actionKind].id;
        s.recentActions = [...s.recentActions.slice(-5), s.rzx.sharedIntent.actionKind];

        const latency = Math.max(0, state.tick - sched.nextFullUpdateTick);
        sched.lastDecisionLatencyTicks = latency;
        tel.windowDecisionLatencySum += latency;
        tel.windowDecisionLatencyCount += 1;
        tel.windowIntervalSum += stateAge;
        tel.windowIntervalCount += 1;
        if (isUrgentFull) tel.windowUrgentUpdates += 1;
        if (isMaxAgeExceeded) tel.windowMissedDeadlines += 1;
        sched.lastFullUpdateTick = state.tick;
        sched.overdueTicks = 0;
        sched.pendingUrgentReason = undefined;
        sched.processedFullCount += 1;
        // Return smoothly to staggered phase schedule after any urgent event!
        const phaseSlot = cfg.staggeredScheduling ? sched.phaseOffset % adaptiveInterval : 0;
        sched.nextFullUpdateTick = state.tick + adaptiveInterval + (phaseSlot === 0 ? 0 : Math.min(phaseSlot, Math.floor(adaptiveInterval * 0.25)));
        tel.windowFullUpdates += 1;
        tel.windowProcessedTasks += 1;
        lab.lastTickTasksProcessed += 1;

        if (res.utterance) {
          s.talkPulse = 1.0;
          // Fast spatial cell lookup replacing O(N^2) listeners filter!
          const tSoc0 = nowMs();
          let listener: Subject | undefined;
          const socialDue = state.tick - sched.lastSocialTick >= cfg.socialUpdateInterval;
          if (socialDue && state.tick - s.lastConverseTick > 10) {
            sched.lastSocialTick = state.tick;
            const cx = Math.floor(s.pos.x / CELL_SIZE);
            const cz = Math.floor(s.pos.z / CELL_SIZE);
            for (let ox = -1; ox <= 1 && !listener; ox++) {
              for (let oz = -1; oz <= 1 && !listener; oz++) {
                const bucket = spatialCells.get(`${cx + ox},${cz + oz}`);
                if (!bucket) continue;
                for (let bi = 0; bi < bucket.length; bi++) {
                  const o = bucket[bi];
                  if (o.id === s.id) continue;
                  if (!state.ablation.infoLocalityEnabled || dist2(s.pos, o.pos) <= HEARING_RADIUS) {
                    listener = o;
                    break;
                  }
                }
              }
            }
            if (listener) {
              s.lastConverseTick = state.tick;
              const useUcolAoe =
                state.ablation.relationalCommunicationEnabled !== false &&
                state.ablation.ucolAoeEnabled !== false;

              const shareMem = s.memories[s.memories.length - 1];
              if (useUcolAoe) {
                // Physical UCOL Spatial AOE emission — NO direct 1-to-1 bypass!
                const hesolTone = s.rzx.hesol?.regulation.displayedEmotion;
                const mappedTone: 'calm' | 'alarmed' | 'angry' | 'joyful' | 'mocking' | 'sad' | 'neutral' =
                  hesolTone === 'joy' || hesolTone === 'delight' || hesolTone === 'amusement' || hesolTone === 'euphoria'
                    ? 'joyful'
                    : hesolTone === 'anger' || hesolTone === 'irritation' || hesolTone === 'contempt'
                      ? 'angry'
                      : hesolTone === 'fear' || hesolTone === 'anxiety' || hesolTone === 'panic' || hesolTone === 'shock'
                        ? 'alarmed'
                        : hesolTone === 'sadness' || hesolTone === 'grief' || hesolTone === 'loneliness'
                          ? 'sad'
                          : s.rzx.limbic.threat > 0.48
                            ? 'alarmed'
                            : s.rzx.limbic.valence > 0.25
                              ? 'calm'
                              : 'neutral';
                const hasShareableMem = Boolean(
                  shareMem && state.ablation.memoryEnabled && (shareMem.salience >= 0.48 || shareMem.channel === 'rumor') && shareMem.hopCount < 5,
                );
                const drifted = hasShareableMem && shareMem
                  ? (state.ablation.infoLocalityEnabled
                      ? mutateRumorText(shareMem.summary, shareMem.hopCount + 1, hashString(s.id) + state.tick)
                      : { text: shareMem.summary, mutated: false })
                  : undefined;
                const stableFactKey = hasShareableMem && shareMem
                  ? (shareMem.objectiveEventId
                      ? `ev:${shareMem.objectiveEventId}`
                      : `sum:${hashString(shareMem.summary.replace(/^Говорят, что |^Пересказывают: /i, '').slice(0, 48))}`)
                  : undefined;
                emitSemanticMessage(state, s, {
                  category: hasShareableMem ? 'past_event' : 'emotion_expression',
                  speechAct: hasShareableMem ? (drifted?.mutated ? 'share_rumor' : 'tell') : 'tell',
                  style: s.rzx.limbic.threat > 0.62 ? 'shout' : 'normal',
                  intendedTargetIds: [listener.id],
                  originEventId: shareMem?.objectiveEventId,
                  originatorId: shareMem?.sourceId ?? s.id,
                  transmissionChain: shareMem ? [shareMem.sourceId, s.id] : [s.id],
                  hopCount: shareMem ? shareMem.hopCount + 1 : 0,
                  sourceKind: hasShareableMem ? 'rumor' : 'direct',
                  distortionLevel: drifted?.mutated ? 0.26 : 0.04,
                  claimedFactKey: stableFactKey,
                  claimedValue: drifted?.text ?? res.utterance,
                  confidence: shareMem ? clamp01(shareMem.confidence * 0.86) : clamp01(s.rzx.sharedIntent.confidence),
                  tags: hasShareableMem ? ['слух', 'пересказ', drifted?.mutated ? 'искажение' : 'память'] : ['речь', 'rzx'],
                  summaryRu: drifted?.text ?? res.utterance,
                  emotionTone: mappedTone,
                  urgency: clamp01(Math.max(s.rzx.limbic.threat, s.rzx.limbic.arousal * 0.7)),
                });
              } else {
                // Legacy non-AOE path strictly preserved for ablation comparison (ucolAoeEnabled: false)
                updateAsymmetricRelation(s, listener.id, state.tick, 0.04, 0.02);
                updateAsymmetricRelation(listener, s.id, state.tick, 0.05, 0.015);
                enqueueRzxEvent(state, listener, 'social_interaction', s.id);
                if (stimulus.nearestOtherId && stimulus.nearestOtherId !== listener.id) {
                  reportEntityLocationViaSpeech(state, s, listener, stimulus.nearestOtherId);
                }
                if (shareMem && state.ablation.memoryEnabled) {
                  const drifted = state.ablation.infoLocalityEnabled
                    ? mutateRumorText(shareMem.summary, shareMem.hopCount + 1, hashString(listener.id) + state.tick)
                    : { text: shareMem.summary, mutated: false };
                  pushMemory(
                    listener,
                    {
                      tick: state.tick,
                      channel: drifted.mutated ? 'rumor' : 'social',
                      summary: drifted.text,
                      objectiveEventId: shareMem.objectiveEventId,
                      sourceId: s.id,
                      hopCount: shareMem.hopCount + 1,
                      confidence: clamp01(shareMem.confidence * 0.84),
                      emotionalCharge: shareMem.emotionalCharge * 0.9,
                      salience: shareMem.salience * 0.85,
                      location: shareMem.location,
                      mutated: drifted.mutated,
                    },
                    state.ablation.memoryEnabled,
                    uidMem,
                  );
                  if (drifted.mutated && state.causalLog.length > 0 && (state.tick % 8 === 0)) {
                    pushCausal(state, {
                      kind: 'rumor',
                      actorIds: [s.id, listener.id],
                      location: { ...s.pos },
                      causeIds: [],
                      objectiveSummary: `${s.name} передал сведение ${listener.name} (перескок #${shareMem.hopCount + 1}) — смысл исказился.`,
                      perceivedSummary: `${listener.name} запомнил: «${drifted.text}»`,
                      mechanism: 'Информационная локальность и мутация слуха (единый канал)',
                    });
                  }
                }
              }
            }
          }
          subTiming.socialRelations += nowMs() - tSoc0;
        }
      } else {
        // Budget exhausted — defer task and escalate overdue priority to prevent starvation!
        sched.overdueTicks += 1;
        sched.deferredCount += 1;
        backlogThisTick += 1;
        tel.windowDeferredTasks += 1;
        lab.lastTickTasksDeferred += 1;
        if (backlogThisTick <= cfg.maxBacklog) {
          deferredFullCandidates.push({ s, nearestHub, priority: isUrgentFull ? 1 : 2 + sched.overdueTicks });
        } else {
          // Bounded backlog protection: push next slot slightly forward so queue cannot grow infinitely
          sched.nextFullUpdateTick = state.tick + 1 + (sched.phaseOffset % 4);
        }
      }
    }

    // 4. Independent Memory Integration cadence (unified lifecycle: decay, consolidation, forgetting)
    if (state.ablation.memoryEnabled && state.tick - sched.lastMemoryTick >= cfg.memoryIntegrationInterval) {
      const tMem0 = nowMs();
      sched.lastMemoryTick = state.tick;
      stepMemoryLifecycle(s, state.tick, state.ablation.memoryEnabled);
      subTiming.memory += nowMs() - tMem0;
    }
  }
  // Real bounded retry priority escalation for deferred cognitive updates (replacing dead `void`)
  if (deferredFullCandidates.length > 0) {
    deferredFullCandidates.sort((a, b) => a.priority - b.priority);
    const maxRetryPromote = Math.min(deferredFullCandidates.length, Math.max(4, Math.ceil(cfg.maxBacklog * 0.25)));
    for (let di = 0; di < maxRetryPromote; di++) {
      const ds = ensureSubjectScheduler(deferredFullCandidates[di].s, state.seed, state.tick, cfg);
      ds.pendingUrgentReason = 'budget_deferred';
      ds.nextFullUpdateTick = Math.min(ds.nextFullUpdateTick, state.tick + 1);
    }
  }
  void subjectById;
  lab.lastFullLodCount = fullLodAssigned;
  lab.lastBgLodCount = 0;
  lab.lastAbstractLodCount = 0;
  lab.lastNonMilitaryLodCount = nonMilitaryLodViolationsThisTick;
  lab.backlogCount = Math.min(cfg.maxBacklog, backlogThisTick);
  subTiming.physics += nowMs() - tPhys0 + (nowMs() - tPhysLoopStart) * 0.15;

  // Update active expeditions — ONLY 'colonization' missions found new sites (ecological self-regulation)!
  for (const exp of state.expeditions) {
    if (exp.status === 'founded' || exp.status === 'completed' || exp.status === 'abandoned' || exp.status === 'failed') continue;
    const members = exp.memberIds.map((id) => state.subjects.find((s) => s.id === id && s.alive)).filter((x): x is Subject => Boolean(x));
    if (members.length === 0) {
      exp.status = 'abandoned';
      exp.failureReason = 'Все участники погибли или выбыли';
      continue;
    }
    if (isSurvivalAutonomyEnabled(state) && exp.status === 'traveling') {
      stepExpeditionLogistics(state, exp, members);
    }
    const activeExpCamp = isSurvivalAutonomyEnabled(state) ? ensureSurvivalState(state).camps[exp.id] : undefined;
    if (!activeExpCamp?.active) {
      for (const m of members) {
        const plan = m.rzx?.activeExecutionPlan;
        const inActiveReflex = Boolean(plan?.isReflex && state.tick - plan.startedTick <= (plan.expectedDurationTicks || 14));
        if (!inActiveReflex && (!m.targetPos || dist2(m.targetPos, exp.targetPos) > 12)) {
          updateActiveExecutionTarget(m, { ...exp.targetPos }, exp.id, state.tick);
        }
      }
    }
    const arrivedCount = members.filter((m) => dist2(m.pos, exp.targetPos) < 14).length;
    if (exp.status === 'traveling' && arrivedCount >= 1) {
      exp.status = 'building';
    }
    if (exp.status === 'building') {
      const mType = exp.missionType ?? 'colonization';
      exp.progress = clamp01(exp.progress + dt * (mType === 'colonization' ? 0.085 : 0.16) * Math.max(1, arrivedCount));
      if (exp.progress >= 1) {
        const originHub = getHubById(state, exp.originHubId);
        const ownerSpecies = originHub?.foundingSpecies ?? members[0]?.species ?? 'human';

        // Non-colonizing missions perform their domain task and NEVER auto-create a settlement!
        if (mType !== 'colonization') {
          if (mType === 'recon') {
            for (const hub of state.hubs) {
              if (dist2(hub.pos, exp.targetPos) <= 360) {
                recordNpcDirectObservation(
                  state,
                  members[0],
                  hub.id,
                  hub.siteType === 'barrow' ? 'barrow' : hub.siteType === 'orc-camp' ? 'camp' : 'hub',
                  hub.name,
                  hub.pos,
                  { factionIdHint: hub.factionId, statusHint: hub.lifecycleStatus ?? 'stable' },
                );
                // Populate real political memory (`knownHubIds`) for the dispatching settlement so diplomacy & trade can begin!
                registerDiscoveredHubForSettlement(state, exp.originHubId, hub.id, false);
              }
            }
            for (const bf of state.battlefields ?? []) {
              if (dist2(bf.pos, exp.targetPos) <= 280) {
                recordNpcDirectObservation(state, members[0], bf.id, 'battlefield', bf.name, bf.pos, {
                  statusHint: bf.burned ? 'destroyed' : 'active',
                  estimatedCount: bf.corpseIds.length,
                });
                if (ownerSpecies === 'undead' && exp.factionId) {
                  registerNecromanticInterestFromKnowledge(state, exp.factionId, 'battlefield', bf.id, bf.pos, bf.corpseIds.length, 'scout');
                }
              }
            }
            if (exp.factionId) deliverNpcIntelToFaction(state, members[0], exp.factionId, 'scout');
          } else if (mType === 'corpse_recovery') {
            const corpseScan = getPredictiveIntegrationConfig(state).perceptionStrictLocality
              ? Math.min(72, getVisibilityRange(state) * 1.4)
              : 220;
            const nearbyCorpses = (state.corpses ?? []).filter(
              (c) => dist2(c.pos, exp.targetPos) <= corpseScan && c.bodyState !== 'DESTROYED_REMAINS' && c.bodyState !== 'REANIMATED',
            );
            for (const c of nearbyCorpses.slice(0, 3)) {
              if (ownerSpecies === 'undead') {
                attemptReanimation(state, c.id, members[0]);
              } else if (ownerSpecies === 'orc') {
                performCorpseAction(state, c.id, 'butcher', members[0]);
              } else {
                performCorpseAction(state, c.id, 'bury', members[0]);
              }
            }
          } else if (mType === 'hunting' && originHub) {
            // Physically load hunted meat onto living hunters instead of teleporting straight to originHub!
            const share = 6 / Math.max(1, members.length);
            if (getPredictiveIntegrationConfig(state).physicalLogisticsAndRuinRepair) {
              for (const m of members) {
                m.pack.grain = Number((m.pack.grain + share).toFixed(2));
                requestNpcDirective(state, m, {
                  proposerModule: 'world:huntingReturn',
                  actionKind: 'haul',
                  intentCategory: 'logistics',
                  targetId: originHub.id,
                  targetPos: { ...originHub.pos },
                  priority: 0.78,
                  expectedOutcome: 0.82,
                  risk: 0.14,
                  reasonRu: 'возвращение с охотничьей добычей',
                  forceOnCrisisReflex: true,
                });
              }
            } else {
              originHub.trophyMeat = (originHub.trophyMeat ?? 0) + 6;
            }
          } else if (mType === 'military' && exp.targetHubId) {
            const targetHub = getHubById(state, exp.targetHubId);
            if (targetHub && targetHub.factionId !== exp.factionId) {
              resolveSettlementCaptureOrDestroy(state, targetHub, exp.factionId ?? 'faction-player', ownerSpecies, members[0]?.id);
            }
          }
          for (const m of members) m.expeditionId = undefined;
          exp.status = 'completed';
          continue;
        }

        // Colonization ecological carrying-capacity & faction-type check
        if (originHub) {
          const eco = evaluateSettlementEcologySupport(state, originHub, exp.targetPos, ownerSpecies, exp.originActor !== 'player');
          if (!eco.allowed) {
            for (const m of members) m.expeditionId = undefined;
            exp.status = 'failed';
            exp.failureReason = eco.reason;
            continue;
          }
        }

        const newSiteType =
          ownerSpecies === 'undead'
            ? 'barrow'
            : ownerSpecies === 'orc'
              ? 'orc-camp'
              : ownerSpecies === 'elf'
                ? 'elf-settlement'
                : 'human-settlement';
        const newHubId = `outpost-${state.nextId++}`;
        const newHub: SettlementHub = {
          id: newHubId,
          name: exp.name,
          kind: 'outpost',
          siteType: newSiteType,
          lifecycleStatus: 'founded',
          degradationLevel: 0,
          canCaptureNormally: newSiteType !== 'barrow',
          isFortification: newSiteType === 'elf-settlement',
          foundingSpecies: ownerSpecies,
          pos: { ...exp.targetPos },
          radius: newSiteType === 'orc-camp' ? 8 : newSiteType === 'barrow' ? 9 : 10,
          stores: { ...exp.cargo },
          productionRate: newSiteType === 'barrow' ? {} : newSiteType === 'orc-camp' ? { timber: 0.1 } : { timber: 0.18, grain: 0.14 },
          shelterLevel: newSiteType === 'elf-settlement' ? 0.72 : 0.46,
          beaconLit: newSiteType !== 'barrow',
          beaconFuel: 0.8,
          constructionProgress: 0.65,
          scaffoldingActive: true,
          description: `Фракционный объект (${newSiteType}), основанный экспедицией.`,
          isEmergent: true,
          foundedTick: state.tick,
          factionId: originHub?.factionId ?? 'faction-player',
          leaderId: members[0]?.id,
          isFarRegion: dist2(exp.targetPos, getHubById(state, 'castle-central')?.pos ?? { x: 0, z: 0 }) >= 2100,
        };
        if (newSiteType === 'barrow') state.barrowsBuiltCount = (state.barrowsBuiltCount ?? 0) + 1;
        if (newSiteType === 'orc-camp') state.orcCampsBuiltCount = (state.orcCampsBuiltCount ?? 0) + 1;
        state.hubs.push(newHub);
        exp.status = 'founded';
        exp.foundedHubId = newHubId;
        ensurePoliticsAndArmiesState(state);
        ensureSettlementEconomy(state);
        ensurePhysicalEconomy(state);
        if (originHub) {
          registerDiscoveredHubForSettlement(state, originHub.id, newHubId, true);
        }

        // Dynamically connect the emergent site back to its origin with a real physical road & cart (not for undead barrows)
        if (originHub && newSiteType !== 'barrow') {
          const midX = (originHub.pos.x + newHub.pos.x) * 0.5 + (Math.sin(state.tick) * 2.5);
          const midZ = (originHub.pos.z + newHub.pos.z) * 0.5 + (Math.cos(state.tick) * 2.5);
          const dynRoad: RoadSegment = {
            id: `road-dyn-${state.nextId++}`,
            fromHubId: originHub.id,
            toHubId: newHub.id,
            waypoints: [
              { x: originHub.pos.x, z: originHub.pos.z },
              { x: midX, z: midZ },
              { x: newHub.pos.x, z: newHub.pos.z },
            ],
            blocked: false,
            wear: 0.18,
            isDynamic: true,
          };
          state.roads.push(dynRoad);
          updateHubRelation(state, originHub.id, newHub.id, 0.22, -0.05, 0);
          const piCfgCart = getPredictiveIntegrationConfig(state);
          if (state.carts.length < 48 && (!piCfgCart.physicalLogisticsAndRuinRepair || originHub.stores.timber >= 12)) {
            if (piCfgCart.physicalLogisticsAndRuinRepair) originHub.stores.timber -= 12;
            const newCart = createCart(
              `cart-dyn-${state.nextId++}`,
              `Обоз «${newHub.name}»`,
              originHub.id,
              newHub.id,
              dynRoad,
              piCfgCart.physicalLogisticsAndRuinRepair
                ? { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 }
                : { grain: 6, timber: 4, stone: 0, water: 2, tools: 0 },
              0.25,
              members[0]?.id,
            );
            state.carts.push(newCart);
          }
        }

        const castleRef = getHubById(state, 'castle-central');
        const distCastle = castleRef ? dist2(newHub.pos, castleRef.pos) : 0;
        const loyaltyPenalty = Math.min(0.45, 0.1 + distCastle / 5200);
        for (const m of members) {
          m.homeHubId = newHubId;
          m.expeditionId = undefined;
          // Physical distance organically lowers center loyalty — far colonies naturally secede via splinter/leader/diplomacy!
          m.loyalty = clamp01((m.loyalty ?? 0.72) - loyaltyPenalty);
        }
        pushCausal(state, {
          kind: 'cluster',
          actorIds: exp.memberIds,
          location: { ...newHub.pos },
          causeIds: [],
          objectiveSummary: `${newHub.isFarRegion ? 'Открыт дальний регион: ' : ''}основано поселение «${newHub.name}» (${Math.round(distCastle)}м от центра) и проложена дорога от «${originHub?.name ?? 'долины'}».`,
          perceivedSummary: newHub.isFarRegion
            ? 'Дальний край оторван от центра — местные жители всё слабее хранят верность союзу.'
            : 'На склоне долины вырос новый лагерь с костром, навесом и наезженной колеёй.',
          mechanism: 'Эмерджентное основание поселения и динамическая логистика',
        });
      }
    }
  }

  // Periodic inter-settlement friction drift from blockades/scarcity + autonomous outpost pressure
  if (runCognitiveTick && state.tick % 20 === 0) {
    if (state.ablation.eastRoadBlocked) {
      updateHubRelation(state, 'castle-central', 'waystation-east', -0.02, 0.06);
      updateHubRelation(state, 'castle-central', 'rival-keep', -0.015, 0.05);
    }
    if (state.ablation.grainScarcity) {
      updateHubRelation(state, 'castle-central', 'rival-keep', -0.02, 0.055);
      updateHubRelation(state, 'hamlet-north', 'waystation-east', -0.01, 0.04);
    }

    // Autonomous RZX-driven world decisions (expeditions, beacons, fairs, repairs, mediations)
    if (!Array.isArray(state.activeFairs)) state.activeFairs = [];
    state.activeFairs = state.activeFairs.filter((f) => f.endsTick > state.tick);
    if (!state.autoStats) {
      state.autoStats = { expeditions: 0, beacons: 0, fairs: 0, repairs: 0, mediations: 0 };
    }

    if (state.tick >= 20) {
      // Rotate a deterministic sample of residents so every hub gets autonomous initiative over time
      const aliveSubjects = state.subjects.filter((s) => s.alive && !s.expeditionId);
      const startIdx = (state.tick * 3) % Math.max(1, aliveSubjects.length);
      let decisionsMade = 0;
      for (let i = 0; i < Math.min(10, aliveSubjects.length) && decisionsMade < 2; i++) {
        const actor = aliveSubjects[(startIdx + i) % aliveSubjects.length];
        const hub = getHubById(state, actor.homeHubId);
        if (!hub) continue;
        const decision = evaluateRzxAutonomousAction(state, actor, hub);
        if (!decision) continue;

        if (decision.kind === 'beacon' && triggerBeaconSignal(state, hub.id, `инициатива ${actor.name}`, 'autonomous')) {
          state.autoStats.beacons += 1;
          recordDeed(actor, `Поднял маяк в «${hub.name}»`, 1.0);
          actor.talkPulse = 1.0;
          pushCausal(state, {
            kind: 'signal',
            actorIds: [actor.id],
            location: { ...hub.pos },
            causeIds: [],
            objectiveSummary: `Авто-решение RZX: ${actor.name} зажёг сигнальный маяк «${hub.name}».`,
            perceivedSummary: `Причина: ${decision.rzxReason}.`,
            mechanism: 'Автономная воля RZX (маяк тревоги)',
          });
          decisionsMade++;
        } else if (decision.kind === 'mediate' && decision.targetHubId && dispatchMediation(state, hub.id, decision.targetHubId, 'autonomous')) {
          state.autoStats.mediations += 1;
          recordDeed(actor, `Посредничал из «${hub.name}»`, 1.25);
          actor.talkPulse = 0.9;
          pushCausal(state, {
            kind: 'communication',
            actorIds: [actor.id],
            location: { ...hub.pos },
            causeIds: [],
            objectiveSummary: `Авто-решение RZX: ${actor.name} направил посольский дар из «${hub.name}».`,
            perceivedSummary: `Причина: ${decision.rzxReason}.`,
            mechanism: 'Автономная воля RZX (посольская дипломатия)',
          });
          decisionsMade++;
        } else if (decision.kind === 'repair' && decision.roadId && dispatchRoadRepair(state, hub.id, decision.roadId)) {
          state.autoStats.repairs += 1;
          recordDeed(actor, `Выслал ремонт пути у «${hub.name}»`, 0.75);
          actor.talkPulse = 0.7;
          pushCausal(state, {
            kind: 'material',
            actorIds: [actor.id],
            location: { ...hub.pos },
            causeIds: [],
            objectiveSummary: `Авто-решение RZX: ${actor.name} направил мастера с лесом к дороге у «${hub.name}».`,
            perceivedSummary: `Причина: ${decision.rzxReason}.`,
            mechanism: 'Автономная воля RZX (ремонт пути рабочим)',
          });
          decisionsMade++;
        } else if (decision.kind === 'fair') {
          const fair = tryStartMarketFair(state, hub.id, undefined, 'autonomous');
          if (fair) {
            state.autoStats.fairs += 1;
            recordDeed(actor, `Созвал ${fair.label}`, 1.1);
            actor.talkPulse = 1.0;
            pushCausal(state, {
              kind: 'communication',
              actorIds: [actor.id],
              location: { ...(fair.pos ?? hub.pos) },
              causeIds: [],
              objectiveSummary: `Авто-решение RZX: ${actor.name} созвал ${fair.label}.`,
              perceivedSummary: `Причина: ${decision.rzxReason}. Луг выбран процедурно.`,
              mechanism: 'Автономная воля RZX (процедурная ярмарка)',
            });
            decisionsMade++;
          }
        } else if (decision.kind === 'field-beacon' && decision.targetPos && decision.placeName) {
          const fb = buildProceduralBeacon(
            state,
            hub.id,
            `инициатива ${actor.name}`,
            { pos: decision.targetPos, name: decision.placeName },
            actor.id,
            'autonomous',
          );
          if (fb) {
            state.autoStats.fieldBeacons = (state.autoStats.fieldBeacons ?? 0) + 1;
            recordDeed(actor, `Воздвиг маяк «${fb.name}»`, 1.35);
            actor.talkPulse = 1.0;
            pushCausal(state, {
              kind: 'signal',
              actorIds: [actor.id],
              location: { ...fb.pos },
              causeIds: [],
              objectiveSummary: `Авто-решение RZX: ${actor.name} поставил полевой маяк «${fb.name}» (${fb.pos.x}, ${fb.pos.z}).`,
              perceivedSummary: `Причина: ${decision.rzxReason}. Гребень выбран процедурно.`,
              mechanism: 'Автономная воля RZX (полевой сигнальный рубеж)',
            });
            decisionsMade++;
          }
        } else if (decision.kind === 'recruit-settler') {
          const settler = trySpawnSettler(state, hub.id);
          if (settler) {
            state.autoStats.settlers = (state.autoStats.settlers ?? 0) + 1;
            recordDeed(actor, `Пригласил жителя ${settler.name}`, 0.9);
            actor.talkPulse = 0.85;
            pushCausal(state, {
              kind: 'cluster',
              actorIds: [actor.id, settler.id],
              location: { ...hub.pos },
              causeIds: [],
              objectiveSummary: `Авто-решение RZX: ${actor.name} принял нового жителя ${settler.name} в «${hub.name}».`,
              perceivedSummary: `Причина: ${decision.rzxReason}.`,
              mechanism: 'Автономная воля RZX (приглашение поселенца)',
            });
            decisionsMade++;
          }
        } else if (decision.kind === 'build-road' && decision.targetHubId) {
          const built = tryBuildProceduralRoad(state, hub.id, decision.targetHubId);
          if (built) {
            state.autoStats.roads = (state.autoStats.roads ?? 0) + 1;
            recordDeed(actor, `Проложил тракт от «${hub.name}»`, 1.4);
            actor.talkPulse = 0.9;
            pushCausal(state, {
              kind: 'material',
              actorIds: [actor.id],
              location: { ...hub.pos },
              causeIds: [],
              objectiveSummary: `Авто-решение RZX: ${actor.name} проложил новый тракт от «${hub.name}».`,
              perceivedSummary: `Причина: ${decision.rzxReason}.`,
              mechanism: 'Автономная воля RZX (дорожная сеть)',
            });
            decisionsMade++;
          }
        } else if (decision.kind === 'expedition' && decision.targetPos && decision.placeName) {
          const party = [
            actor.id,
            ...aliveSubjects
              .filter((s) => s.id !== actor.id && s.homeHubId === hub.id)
              .slice(0, 2)
              .map((s) => s.id),
          ];
          const exp = launchExpedition(
            state,
            hub.id,
            decision.targetPos,
            decision.placeName,
            party,
            'autonomous',
            decision.expeditionTier,
            decision.missionType ?? 'colonization',
          );
          if (exp) {
            state.autoStats.expeditions += 1;
            recordDeed(actor, `Возглавил поход «${exp.name}»`, 1.6);
            actor.talkPulse = 1.0;
            pushCausal(state, {
              kind: 'material',
              actorIds: exp.memberIds,
              location: { ...hub.pos },
              causeIds: [],
              objectiveSummary: `Авто-решение RZX: ${actor.name} повёл экспедицию в «${exp.name}» (${exp.targetPos.x}, ${exp.targetPos.z}, ${exp.distance ?? 0}м).`,
              perceivedSummary: `Причина: ${decision.rzxReason}. Место выбрано процедурно по рельефу.`,
              mechanism: 'Автономная воля RZX (процедурная колонизация)',
            });
            decisionsMade++;
          }
        }
      }
    }

    // Natural scarcity-driven migration: sets pendingMigrationHubId so homeHubId flips ONLY upon physical arrival!
    const starvingHub = state.hubs.find((h) => h.stores.grain < 14);
    const richHub = state.hubs.find((h) => h.stores.grain > 65);
    if (starvingHub && richHub && starvingHub.id !== richHub.id) {
      const migrant = state.subjects.find(
        (s) => s.alive && !s.expeditionId && !s.pilotingTransportId && !s.pendingMigrationHubId && s.homeHubId === starvingHub.id,
      );
      if (migrant) {
        migrant.pendingMigrationHubId = richHub.id;
        migrant.targetHubId = richHub.id;
        requestNpcDirective(state, migrant, {
          proposerModule: 'world:scarcityMigration',
          actionKind: 'migrate',
          intentCategory: 'explore',
          targetId: richHub.id,
          targetPos: { ...richHub.pos },
          priority: 0.82,
          expectedOutcome: 0.74,
          risk: 0.2,
          reasonRu: `переселение из «${starvingHub.name}» в «${richHub.name}»`,
          interruptible: false,
          forceOnCrisisReflex: true,
        });
        migrant.migrations = (migrant.migrations ?? 0) + 1;
        migrant.activeConceptId = ACTION_CONCEPT_LEXICON.migrate.id;
        migrant.rzx.lastUtterance = `Ухожу пешком из «${starvingHub.name}» к «${richHub.name}» — дома зерна не осталось.`;
        migrant.rzx.lastUtteranceTick = state.tick;
        migrant.talkPulse = 0.85;
        pushCausal(state, {
          kind: 'cluster',
          actorIds: [migrant.id],
          location: { ...starvingHub.pos },
          causeIds: [],
          objectiveSummary: `Переселение: ${migrant.name} вышел из «${starvingHub.name}» в «${richHub.name}» из-за нехватки зерна.`,
          perceivedSummary: 'Сменит приписку только когда физически дойдёт до нового крова.',
          mechanism: 'Пешее переселение от локального дефицита',
        });
      }
    }
  }

  // Accelerated carrying-capacity birthrate & primary war regulator (every 6 ticks)
  if (runCognitiveTick && state.tick % 6 === 0) {
    if (state.tick >= 12) {
      const thrivingHubs = state.hubs.filter((h) => {
        if (h.stores.grain >= 34 && h.stores.water >= 24 && h.shelterLevel >= 0.35) return true;
        // Real bottleneck recovery: depleted hubs (1..4 survivors) can recover with smaller surplus
        const n = state.subjects.filter((s) => s.alive && s.homeHubId === h.id).length;
        return n > 0 && n <= 4 && h.stores.grain >= 20 && h.stores.water >= 14 && h.shelterLevel >= 0.25;
      });
      for (const th of thrivingHubs.slice(0, 12)) {
        const sp = th.foundingSpecies ?? state.playerSpecies ?? 'human';
        const bio = SPECIES_BIOLOGY[sp];
        if (!bio.canReproduceNaturally) continue;
        // Orcs reproduce fast (every 6 ticks), humans balanced (every 6 ticks), elves slowly (every 30 ticks)
        const stride = sp === 'elf' ? 30 : sp === 'orc' ? 6 : 6;
        if (state.tick % stride !== 0) continue;
        trySpawnSettler(state, th.id);
        if (th.stores.grain >= 68 && (sp === 'orc' || sp === 'human')) {
          trySpawnSettler(state, th.id);
        }
      }
    }
    stepCombatAndRaids(state, dt);
  }

  // Re-evaluate emergent collective clusters, norms, treaties, autonomous factions & world events
  if (runCognitiveTick && state.tick % Math.max(6, Math.min(24, Math.round(cfg.longTermStrategyInterval * 0.4))) === 0) {
    const prevCount = state.clusters.length;
    state.clusters = discoverEmergentClusters(state);
    state.norms = discoverEmergentNorms(state);
    state.treaties = discoverEmergentTreaties(state);
    evaluateFactionSplinters(state);
    stepStateDiplomacy(state);

    // Smooth decay of active river flood surge & pruning expired events
    state.riverFloodLevel = Math.max(0, (state.riverFloodLevel ?? 0) - 0.04);
    if (!Array.isArray(state.worldEvents)) state.worldEvents = [];
    state.worldEvents = state.worldEvents.filter((e) => e.endsTick > state.tick);

    // Pact mutual aid via real living carrier (zero teleportation of grain!)
    for (const tr of state.treaties) {
      if (tr.kind !== 'pact') continue;
      const a = getHubById(state, tr.hubA);
      const b = getHubById(state, tr.hubB);
      if (!a || !b) continue;
      const donor = a.stores.grain > 72 && b.stores.grain < 28 ? a : b.stores.grain > 72 && a.stores.grain < 28 ? b : null;
      const needy = donor === a ? b : donor === b ? a : null;
      if (donor && needy) {
        const carrier = state.subjects.find(
          (s) => s.alive && s.homeHubId === donor.id && !s.expeditionId && !s.pilotingTransportId && !s.pendingAidHubId && !s.pendingMigrationHubId,
        );
        if (carrier) {
          donor.stores.grain -= 4;
          carrier.pack.grain += 4;
          carrier.pendingAidHubId = needy.id;
          carrier.targetHubId = needy.id;
          requestNpcDirective(state, carrier, {
            proposerModule: 'world:pactMutualAid',
            actionKind: 'haul',
            intentCategory: 'logistics',
            targetId: needy.id,
            targetPos: { ...needy.pos },
            priority: 0.78,
            expectedOutcome: 0.78,
            risk: 0.14,
            reasonRu: `доставка союзного хлеба в «${needy.name}»`,
            interruptible: false,
            forceOnCrisisReflex: true,
          });
          carrier.activeConceptId = ACTION_CONCEPT_LEXICON.haul.id;
          if (state.autoStats) state.autoStats.aidRuns = (state.autoStats.aidRuns ?? 0) + 1;
        }
      }
    }

    // Spawn periodic localized climate/frontier events
    if (state.tick >= 96 && state.tick % 108 === 0 && state.worldEvents.length < 3) {
      const spawned = spawnProceduralWorldEvent(state);
      if (spawned) {
        broadcastRzxEvent(state, spawned.location, spawned.radius, 'mass_incident', spawned.id, spawned.label, 30);
      }
    }

    if (state.clusters.length !== prevCount) {
      pushCausal(state, {
        kind: 'cluster',
        actorIds: state.clusters[0]?.memberIds.slice(0, 3) ?? [],
        location: state.clusters[0]?.center ?? { x: 0, z: 0 },
        causeIds: [],
        objectiveSummary: `Обнаружено изменение коллективных структур: ${prevCount} → ${state.clusters.length} устойчивых групп.`,
        perceivedSummary: 'Совместная деятельность и доверие переформировали связи в долине.',
        mechanism: 'Эмерджентная кластеризация по взаимодействиям',
      });
    }
  }

  // Long-term cultural & organizational adaptation on its own independent rare cadence
  if (runCognitiveTick && state.tick % Math.max(4, cfg.culturalAdaptationInterval) === 0) {
    const tMeme0 = nowMs();
    stepCulturalTransmissionAndResistance(state);
    subTiming.memeSystem += nowMs() - tMeme0;
  }
  if (runCognitiveTick && state.tick % Math.max(6, cfg.longTermStrategyInterval) === 0) {
    const tOrg0 = nowMs();
    stepOrganizationalTransformation(state);
    subTiming.memeSystem += nowMs() - tOrg0;
  }

  // Species hostility friction, mixed-settlement schisms, undead control upkeep & animation decay
  if (state.tick % 12 === 0) {
    stepSpeciesHostility(state);
  }

  // Event-driven physical resource economy step (real crop growth, labor, depletion & delivery across ALL hubs!)
  stepPhysicalEconomy(state, dt);
  stepPhysicalFoodProcessing(state, dt);
  stepSettlementEconomy(state, dt);
  stepConstructionAndSkills(state, dt);
  stepMaterialCulture(state, dt);
  if (state.ablation?.worldAutonomyEnabled !== false) {
    stepWorldAutonomyRework(state, dt);
  }
  stepPhysicalCargoAndOwnership(state, dt);
  if (state.ablation?.politicsAndArmiesEnabled !== false) {
    stepPoliticsAndArmies(state, dt, (st, hId, tPos, nm, mType, opts) =>
      launchExpedition(st, hId, tPos, nm, opts?.preferredMemberIds, 'autonomous', undefined, mType, {
        targetHubId: opts?.targetHubId,
        reason: opts?.reason,
        outFailure: opts?.outFailure,
      }),
    );
    stepPoliticalEscalation(state);
  }
  stepSocialEpistemicsJustice(state, dt);
  if (state.ablation?.relationalCommunicationEnabled !== false) {
    stepRelationalCommunication(state, dt);
  }
  if (state.ablation?.intentSearchEnabled !== false) {
    stepIntentSearch(state, dt);
  }
  if (state.ablation?.integratedBehaviorEnabled !== false) {
    stepPhysiologyAndCollisions(state, dt);
    stepSocialNetworkAndDialogue(state, dt);
  }
  if (state.ablation?.eraIntegrationEnabled !== false) {
    stepEraIntegration(state, dt);
  }

  // Event-driven corpse decay, territorial degradation, ELVEN_CUSTODIAL_CONTROL, battlefield challenges & local knowledge
  if (state.tick % 24 === 0) {
    ensureFactionEcologyState(state);
    stepCorpseEcology(state);
    stepOrcCorpseAndPreyEcology(state);
    stepTerritorialDegradation(state);
    stepBattleChallenges(state);
    stepKnowledgePropagation(state);
    stepAllBoosterEntities(state);
    stepWorldEcology(state);
  }
  stepCivilizationReconstruction(state, dt, (st, hId, tPos, nm, mType, opts) =>
    launchExpedition(st, hId, tPos, nm, opts?.preferredMemberIds, 'autonomous', undefined, mType, {
      reason: opts?.reason,
      outFailure: opts?.outFailure,
    }),
  );

  // Real total step duration & rolling telemetry flush
  subTiming.totalStepMs = nowMs() - tStepStart;
  recordTelemetrySample(state, subTiming, subTiming.totalStepMs);
}

function updateAsymmetricRelation(
  a: Subject,
  targetId: string,
  tick: number,
  trustDelta: number,
  famDelta: number,
  warinessBoost = 0,
): void {
  const existing: AsymmetricRelation = a.relations[targetId] ?? {
    targetId,
    familiarity: 0.12,
    trust: 0.35,
    reliance: 0.1,
    wariness: 0.18,
    obligation: 0,
    sharedEvents: 0,
    lastInteractionTick: tick,
  };
  existing.familiarity = clamp01(existing.familiarity + famDelta);
  existing.trust = clamp01(existing.trust + trustDelta);
  existing.wariness = clamp01(existing.wariness - trustDelta * 0.4 + warinessBoost);
  existing.sharedEvents += 1;
  existing.lastInteractionTick = tick;
  a.relations[targetId] = existing;
}

export function serializeWorld(state: WorldState): string {
  return JSON.stringify(state);
}

export function deserializeWorld(raw: string): WorldState | null {
  try {
    const parsed = JSON.parse(raw) as WorldState;
    if (!parsed || !Array.isArray(parsed.subjects) || !Array.isArray(parsed.hubs) || !Array.isArray(parsed.roads)) {
      return null;
    }
    if (!Array.isArray(parsed.expeditions)) parsed.expeditions = [];
    if (!Array.isArray(parsed.carts)) parsed.carts = [];
    if (!Array.isArray(parsed.barges)) parsed.barges = [];
    if (!Array.isArray(parsed.causalLog)) parsed.causalLog = [];
    if (!Array.isArray(parsed.norms)) parsed.norms = [];
    if (!Array.isArray(parsed.activeFairs)) parsed.activeFairs = [];
    if (!Array.isArray(parsed.fieldBeacons)) parsed.fieldBeacons = [];
    if (!Array.isArray(parsed.envoys)) parsed.envoys = [];
    if (!Array.isArray(parsed.pendingRepairs)) parsed.pendingRepairs = [];
    if (!Array.isArray(parsed.treaties)) parsed.treaties = [];
    if (!Array.isArray(parsed.factions)) parsed.factions = [];
    if (!Array.isArray(parsed.skirmishes)) parsed.skirmishes = [];
    if (!Array.isArray(parsed.worldEvents)) parsed.worldEvents = [];
    if (!parsed.hubRelations || typeof parsed.hubRelations !== 'object') parsed.hubRelations = {};
    if (typeof parsed.riverFloodLevel !== 'number') parsed.riverFloodLevel = 0;
    if (typeof parsed.combatCasualties !== 'number') parsed.combatCasualties = 0;
    if (typeof parsed.foodRaidsCount !== 'number') parsed.foodRaidsCount = 0;
    if (typeof parsed.schismsCount !== 'number') parsed.schismsCount = 0;
    if (typeof parsed.cargoRaidsCount !== 'number') parsed.cargoRaidsCount = 0;
    if (typeof parsed.toolsCraftedCount !== 'number') parsed.toolsCraftedCount = 0;
    if (typeof parsed.beaconsTendedCount !== 'number') parsed.beaconsTendedCount = 0;
    ensureInitialFactions(parsed);
    ensureTransportCrew(parsed);
    electSettlementLeaders(parsed, true);
    syncFactionMetrics(parsed);
    if (!parsed.autoStats || typeof parsed.autoStats !== 'object') {
      parsed.autoStats = {
        expeditions: 0,
        beacons: 0,
        fairs: 0,
        repairs: 0,
        mediations: 0,
        roads: 0,
        fieldBeacons: 0,
        settlers: 0,
        crafts: 0,
        beaconTends: 0,
        aidRuns: 0,
      };
    } else {
      if (typeof parsed.autoStats.roads !== 'number') parsed.autoStats.roads = 0;
      if (typeof parsed.autoStats.fieldBeacons !== 'number') parsed.autoStats.fieldBeacons = 0;
      if (typeof parsed.autoStats.settlers !== 'number') parsed.autoStats.settlers = 0;
      if (typeof parsed.autoStats.crafts !== 'number') parsed.autoStats.crafts = 0;
      if (typeof parsed.autoStats.beaconTends !== 'number') parsed.autoStats.beaconTends = 0;
      if (typeof parsed.autoStats.aidRuns !== 'number') parsed.autoStats.aidRuns = 0;
    }
    if (!parsed.hubRelations || typeof parsed.hubRelations !== 'object') parsed.hubRelations = {};
    if (!parsed.season) parsed.season = 'spring';
    if (!parsed.governance || typeof parsed.governance !== 'object') {
      parsed.governance = createInitialGovernanceState(parsed.seed ?? 20261221);
    } else {
      if (!Array.isArray(parsed.governance.decrees)) parsed.governance.decrees = [];
      if (!Array.isArray(parsed.governance.revocations)) parsed.governance.revocations = [];
      if (!Array.isArray(parsed.governance.transmissions)) parsed.governance.transmissions = [];
      if (!Array.isArray(parsed.governance.obligations)) parsed.governance.obligations = [];
      if (!Array.isArray(parsed.governance.arrests)) parsed.governance.arrests = [];
      if (!Array.isArray(parsed.governance.npcActionLog)) parsed.governance.npcActionLog = [];
      if (!Array.isArray(parsed.governance.playerDecreeHistory)) parsed.governance.playerDecreeHistory = [];
      if (!parsed.governance.playerRejectedCardIds) parsed.governance.playerRejectedCardIds = {};
      if (!Array.isArray(parsed.governance.lastHandCardIds)) parsed.governance.lastHandCardIds = [];
      if (typeof parsed.governance.rerollCooldownTick !== 'number') parsed.governance.rerollCooldownTick = 0;
      if (typeof parsed.governance.totalBribes !== 'number') parsed.governance.totalBribes = 0;
      if (typeof parsed.governance.couriersLostCount !== 'number') parsed.governance.couriersLostCount = 0;
      if (typeof parsed.governance.learnedActionCardsCount !== 'number') parsed.governance.learnedActionCardsCount = 0;
      if (typeof parsed.governance.comboActionCount !== 'number') parsed.governance.comboActionCount = 0;
      if (typeof parsed.governance.cascadeRevocationsCount !== 'number') parsed.governance.cascadeRevocationsCount = 0;
      if (typeof parsed.governance.informalChallengesCount !== 'number') parsed.governance.informalChallengesCount = 0;
      if (typeof parsed.governance.lastRumorPropTick !== 'number') parsed.governance.lastRumorPropTick = 0;
      if (typeof parsed.governance.lastInfluenceCheckTick !== 'number') parsed.governance.lastInfluenceCheckTick = 0;
      if (!parsed.governance.playerRzx) parsed.governance.playerRzx = createInitialGovernanceState(parsed.seed ?? 20261221).playerRzx;
    }
    if (parsed.ablation) {
      if (parsed.ablation.decreeSystemEnabled === undefined) parsed.ablation.decreeSystemEnabled = true;
      if (parsed.ablation.decreeRzxEnabled === undefined) parsed.ablation.decreeRzxEnabled = true;
      if (parsed.ablation.decreeHistoryFeedbackEnabled === undefined) parsed.ablation.decreeHistoryFeedbackEnabled = true;
      if (parsed.ablation.decreeDistortionEnabled === undefined) parsed.ablation.decreeDistortionEnabled = true;
      if (parsed.ablation.advisorRzxEnabled === undefined) parsed.ablation.advisorRzxEnabled = true;
      if (parsed.ablation.culturalSpreadEnabled === undefined) parsed.ablation.culturalSpreadEnabled = true;
      if (parsed.ablation.hybridizationEnabled === undefined) parsed.ablation.hybridizationEnabled = true;
      if (parsed.ablation.orgTransformEnabled === undefined) parsed.ablation.orgTransformEnabled = true;
      if (parsed.ablation.oathCultureEnabled === undefined) parsed.ablation.oathCultureEnabled = true;
      if (parsed.ablation.culturalResistanceEnabled === undefined) parsed.ablation.culturalResistanceEnabled = true;
      if (parsed.ablation.npcCardAcquisitionEnabled === undefined) parsed.ablation.npcCardAcquisitionEnabled = true;
      if (parsed.ablation.culturalMemoryEnabled === undefined) parsed.ablation.culturalMemoryEnabled = true;
      if (parsed.ablation.physicalEconomyEnabled === undefined) parsed.ablation.physicalEconomyEnabled = true;
      if (parsed.ablation.legacyResourceEconomyEnabled === undefined) parsed.ablation.legacyResourceEconomyEnabled = false;
      if (parsed.ablation.settlementEconomyEnabled === undefined) parsed.ablation.settlementEconomyEnabled = true;
      if (parsed.ablation.legacyWeaponBonusesEnabled === undefined) parsed.ablation.legacyWeaponBonusesEnabled = false;
      if (parsed.ablation.survivalAutonomyEnabled === undefined) parsed.ablation.survivalAutonomyEnabled = true;
      if (parsed.ablation.worldAutonomyEnabled === undefined) parsed.ablation.worldAutonomyEnabled = true;
      if (parsed.ablation.autoBuildingEnabled === undefined) parsed.ablation.autoBuildingEnabled = false;
      if (parsed.ablation.politicsAndArmiesEnabled === undefined) parsed.ablation.politicsAndArmiesEnabled = true;
      if (parsed.ablation.relationalCommunicationEnabled === undefined) parsed.ablation.relationalCommunicationEnabled = true;
      if (parsed.ablation.eraIntegrationEnabled === undefined) parsed.ablation.eraIntegrationEnabled = true;
      if (parsed.ablation.authorityDelegationEnabled === undefined) parsed.ablation.authorityDelegationEnabled = true;
      if (parsed.ablation.guardPhysicalChainEnabled === undefined) parsed.ablation.guardPhysicalChainEnabled = true;
      if (parsed.ablation.punishmentSocialReactionEnabled === undefined) parsed.ablation.punishmentSocialReactionEnabled = true;
      if (parsed.ablation.hesolEnabled === undefined) parsed.ablation.hesolEnabled = true;
      if (parsed.ablation.ucolAoeEnabled === undefined) parsed.ablation.ucolAoeEnabled = true;
      if (parsed.ablation.hesolCardInfluenceEnabled === undefined) parsed.ablation.hesolCardInfluenceEnabled = true;
      if (parsed.ablation.hesolEmotionalMemoryEnabled === undefined) parsed.ablation.hesolEmotionalMemoryEnabled = true;
      if (parsed.ablation.ucolAdaptiveVolumeEnabled === undefined) parsed.ablation.ucolAdaptiveVolumeEnabled = true;
      if (parsed.ablation.ucolAttentionGatingEnabled === undefined) parsed.ablation.ucolAttentionGatingEnabled = true;
      if (parsed.ablation.ucolAcousticCompetitionEnabled === undefined) parsed.ablation.ucolAcousticCompetitionEnabled = true;
      if (parsed.ablation.ucolSpeechRzxFeedbackEnabled === undefined) parsed.ablation.ucolSpeechRzxFeedbackEnabled = true;
      if (parsed.ablation.ucolNonverbalEnabled === undefined) parsed.ablation.ucolNonverbalEnabled = true;
      if (parsed.ablation.intentSearchEnabled === undefined) parsed.ablation.intentSearchEnabled = true;
      if (parsed.ablation.integratedBehaviorEnabled === undefined) parsed.ablation.integratedBehaviorEnabled = true;
    }
    if (!parsed.searchTelemetry) parsed.searchTelemetry = createInitialSearchTelemetry();
    ensureIntegratedBehaviorState(parsed);
    if (!parsed.playerSpecies) parsed.playerSpecies = 'human';
    if (!Array.isArray(parsed.globalHybridPractices)) parsed.globalHybridPractices = [];
    if (!Array.isArray(parsed.culturalHistory)) parsed.culturalHistory = [];
    if (!parsed.saveVersion) parsed.saveVersion = 4;
    if (!parsed.advisor) {
      parsed.advisor = createInitialAdvisorState(parsed.seed ?? 20261221);
    } else {
      if (!Array.isArray(parsed.advisor.queue)) parsed.advisor.queue = [];
      if (!Array.isArray(parsed.advisor.history)) parsed.advisor.history = [];
      if (!parsed.advisor.lastOfferedTickByCard) parsed.advisor.lastOfferedTickByCard = {};
      if (!parsed.advisor.recentOfferCountsByCard) parsed.advisor.recentOfferCountsByCard = {};
      if (!parsed.advisor.eventCooldowns) parsed.advisor.eventCooldowns = {};
      if (!parsed.advisor.settings) {
        parsed.advisor.settings = createInitialAdvisorState(parsed.seed ?? 20261221).settings;
      }
    }
    for (const h of parsed.hubs) {
      const sp: SpeciesId = h.foundingSpecies ?? parsed.playerSpecies ?? 'human';
      if (!h.foundingSpecies) h.foundingSpecies = sp;
      if (!h.orgProfile) h.orgProfile = createInitialOrgProfile(sp);
      if (!h.remainsPool) h.remainsPool = createEmptyRemainsPool();
      if (!Array.isArray(h.hybridPractices)) h.hybridPractices = [];
      if (!Array.isArray(h.oathConsequences)) h.oathConsequences = [];
    }
    if (!parsed.freqLab) parsed.freqLab = createInitialFrequencyLabState();
    else ensureFrequencyLabState(parsed);
    let migratedFromLodCount = 0;
    let resetBehaviorStateCount = 0;
    const incompleteHistoryWarnings: string[] = [];
    for (const s of parsed.subjects) {
      if (s.cognitionLod && s.cognitionLod !== 'full') {
        migratedFromLodCount += 1;
        if (!Array.isArray(s.memories) || s.memories.length === 0) {
          incompleteHistoryWarnings.push(`${s.id}: восстановлен из ${s.cognitionLod} без эпизодической памяти (история не выдумана)`);
        }
      }
      s.cognitionLod = 'full';
      if (!s.decreeKnowledge) s.decreeKnowledge = {};
      if (!s.actionCooldowns) s.actionCooldowns = {};
      if (typeof s.disobedienceScore !== 'number') s.disobedienceScore = 0;
      const sp: SpeciesId = s.species ?? parsed.playerSpecies ?? 'human';
      if (!s.species) s.species = sp;
      if (!s.biology) s.biology = createSubjectBiologyState(sp, hashString(s.id));
      if (!s.culture) s.culture = createInitialCulturalProfile(sp, hashString(s.id));
      if (s.rzx && !s.rzx.hesol) ensureHesolState(s, parsed.tick ?? 0);
      if (!Array.isArray(s.pendingEvents)) s.pendingEvents = [];
      const sch = ensureSubjectScheduler(s, parsed.seed ?? 20261221, parsed.tick ?? 0, parsed.freqLab.config);
      if (sch.behaviorState === 'background' || sch.behaviorState === 'abstract') {
        sch.behaviorState = 'routine';
        resetBehaviorStateCount += 1;
      }
      ensureSubjectCardScheduler(s, parsed.seed ?? 20261221, parsed.tick ?? 0, parsed.freqLab.config);
    }
    if (migratedFromLodCount > 0 || resetBehaviorStateCount > 0) {
      parsed.freqLab.migrationReport = {
        migratedAtTick: parsed.tick ?? 0,
        migratedFromLodCount,
        resetBehaviorStateCount,
        incompleteHistoryWarnings: incompleteHistoryWarnings.slice(0, 50),
      };
    }
    seedInitialGuardsAndKnowledge(parsed);
    ensureFactionEcologyState(parsed);
    ensureBoosterEntities(parsed);
    ensureSpeciesHostilityState(parsed);
    ensureWorldEcologyState(parsed);
    ensurePhysicalEconomy(parsed);
    getOrInitFoodProcessing(parsed);
    ensureCargoOwnershipState(parsed);
    ensureSettlementEconomy(parsed);
    ensureSurvivalState(parsed);
    ensureWorldAutonomyState(parsed);
    ensurePoliticsAndArmiesState(parsed);
    ensureRelationalCommState(parsed);
    ensureEraState(parsed);
    ensurePoliticalEscalationState(parsed);
    ensureSocialEpistemicsState(parsed);
    ensurePredictiveState(parsed);
    ensureConstructionSkillsState(parsed);
    ensureMaterialCultureState(parsed);
    ensureCivilizationState(parsed);
    if (!Array.isArray(parsed.activeNpcAnimations)) parsed.activeNpcAnimations = [];
    for (const s of parsed.subjects) ensureNpcAgeProfile(parsed, s);
    // Sanitize dead-NPC references on active tasks/transports after load without erasing valid in-progress work
    const aliveIdsAfterLoad = new Set(parsed.subjects.filter((s) => s.alive).map((s) => s.id));
    if (parsed.physicalEconomy) {
      const pe = parsed.physicalEconomy;
      for (const t of pe.farmTasks) {
        if ((t.status === 'pending' || t.status === 'in_progress') && t.assignedNpcId && !aliveIdsAfterLoad.has(t.assignedNpcId)) t.status = 'failed';
      }
      for (const t of pe.harvestTasks) {
        if (t.status === 'in_progress' && t.assignedNpcId && !aliveIdsAfterLoad.has(t.assignedNpcId)) t.status = 'failed';
      }
      for (const t of pe.treeTasks) {
        if (t.status === 'in_progress' && t.assignedNpcId && !aliveIdsAfterLoad.has(t.assignedNpcId)) {
          t.status = 'failed';
          const tree = pe.trees.find((tr) => tr.id === t.treeId);
          if (tree && tree.reservedByNpcId === t.assignedNpcId) tree.reservedByNpcId = undefined;
        }
      }
      for (const t of pe.stoneTasks) {
        if (t.status === 'in_progress' && t.assignedNpcId && !aliveIdsAfterLoad.has(t.assignedNpcId)) {
          t.status = 'failed';
          const rock = pe.rocks.find((rk) => rk.id === t.rockId);
          if (rock && rock.reservedByNpcId === t.assignedNpcId) rock.reservedByNpcId = undefined;
        }
      }
      for (const tr of pe.transfers) {
        if (tr.status === 'in_transit' && tr.carrierNpcId && !aliveIdsAfterLoad.has(tr.carrierNpcId)) {
          tr.status = 'lost';
        }
      }
    }
    for (const c of parsed.carts ?? []) {
      if (c.driverId && !aliveIdsAfterLoad.has(c.driverId)) {
        c.driverId = undefined;
        c.status = 'unmanned';
      }
    }
    for (const b of parsed.barges ?? []) {
      if (b.captainId && !aliveIdsAfterLoad.has(b.captainId)) {
        b.captainId = undefined;
        b.status = 'unmanned';
      }
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveWorldToStorage(state: WorldState): boolean {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, serializeWorld(state));
    return true;
  } catch {
    return false;
  }
}

export function loadWorldFromStorage(): WorldState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    return deserializeWorld(raw);
  } catch {
    return null;
  }
}
