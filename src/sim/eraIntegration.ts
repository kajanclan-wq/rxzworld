/**
 * RZX — Emergent Reality Architecture (ERA) Integration Layer
 *
 * Strictly an INTEGRATION & OBSERVABILITY ADAPTER over existing domain systems.
 * - NEVER replaces RZX as the cognitive core.
 * - NEVER creates resources, modifies physical reality by fiat, or executes NPC actions.
 * - NEVER duplicates single sources of truth (all Possibility Fields are read-only derived views).
 *
 * Organizes existing systems into 3 interacting worlds + RZX Cognitive Core:
 *   WORLD 1: Physical Reality (terrain, biomes, resources, buildings, roads, corpses, infections)
 *   WORLD 2: Biological Reality (individual NPCs, species physiology, needs, mortality, populations)
 *   WORLD 3: Informational Reality (memes, knowledge, rumors, technologies, laws, treaties, prices)
 *   RZX:     Cognitive & Feedback Core (Perception -> Token/Dialectic -> PFC -> SharedIntent -> FeedbackLoop)
 */

import type {
  ResonantTokenId,
  SpeciesId,
  Subject,
  Vec2,
  WorldState,
} from './types';
import { ensurePhysicalEconomy } from './physicalEconomy';
import { ensureWorldEcologyState } from './worldEcology';
import { ensureSettlementEconomy } from './settlementEconomy';
import { ensureSurvivalState } from './survivalAndCombat';
import { ensureWorldAutonomyState } from './worldAutonomyRework';
import { ensurePoliticsAndArmiesState, getOrCreateRelationEdge } from './politicsAndArmies';
import { ensureRelationalCommState, ensureActorCommState } from './relationalCommunication';

// === 1. ERA Domain Types & System Registry ===

export type EraWorldDomain =
  | 'physical'
  | 'biological'
  | 'informational'
  | 'rzx_cognitive'
  | 'collective';

export type EraCausalDirection =
  | 'physical->biological'
  | 'biological->physical'
  | 'biological->informational'
  | 'informational->biological'
  | 'informational->physical'
  | 'collective->individual'
  | 'individual->collective';

export type EraIntegrationStatus =
  | 'integrated'
  | 'partial'
  | 'duplicated'
  | 'isolated';

export type EraScale =
  | 'individual'
  | 'local'
  | 'settlement'
  | 'faction'
  | 'institutional'
  | 'population';

export interface EraSystemEntry {
  id: string;
  modulePath: string;
  worldDomain: EraWorldDomain;
  sourceOfTruth: string;
  owner: string;
  updateCadence: string;
  status: EraIntegrationStatus;
  linksTo: string[];
  notes: string;
}

export interface EraCausalContract {
  id: string;
  direction: EraCausalDirection;
  sourceSystem: string;
  targetSystem: string;
  mechanism: string;
  precondition: string;
  failureMode: string;
  status: EraIntegrationStatus;
  duplicationRisk: 'none' | 'low' | 'medium';
}

export const ERA_SYSTEM_REGISTRY: EraSystemEntry[] = [
  {
    id: 'world_core',
    modulePath: 'src/sim/world.ts',
    worldDomain: 'physical',
    sourceOfTruth: 'WorldState (hubs, roads, carts, barges, subjects, weather, riverFloodLevel)',
    owner: 'world.ts',
    updateCadence: 'every tick',
    status: 'integrated',
    linksTo: ['physical_economy', 'rzx_core', 'survival', 'politics_armies', 'relational_comm'],
    notes: 'Основной цикл симуляции и владелец субъектов/хабов.',
  },
  {
    id: 'physical_economy',
    modulePath: 'src/sim/physicalEconomy.ts',
    worldDomain: 'physical',
    sourceOfTruth: 'WorldState.physicalEconomy (fields, forests, quarries, wells, transfers, gatherJobs)',
    owner: 'physicalEconomy.ts',
    updateCadence: 'every tick (stepPhysicalEconomy)',
    status: 'integrated',
    linksTo: ['world_autonomy', 'settlement_economy', 'politics_armies'],
    notes: 'Единый источник истины по добыче, росту культур и физическим переносам грузов (legacy выключен).',
  },
  {
    id: 'world_ecology',
    modulePath: 'src/sim/worldEcology.ts',
    worldDomain: 'physical',
    sourceOfTruth: 'WorldState.worldEcology (biomes, deposits, agriculturalFields)',
    owner: 'worldEcology.ts',
    updateCadence: 'every 24 ticks',
    status: 'partial',
    linksTo: ['physical_economy', 'faction_ecology'],
    notes: 'Частичное пересечение полей с physicalEconomy.fields; переносы уже направлены в physicalEconomy.transfers.',
  },
  {
    id: 'settlement_economy',
    modulePath: 'src/sim/settlementEconomy.ts',
    worldDomain: 'physical',
    sourceOfTruth: 'WorldState.settlementEconomy (buildings, recipes, items, equipment)',
    owner: 'settlementEconomy.ts',
    updateCadence: 'every tick (stepSettlementEconomy)',
    status: 'integrated',
    linksTo: ['physical_economy', 'world_autonomy', 'survival'],
    notes: 'Производственные цепочки (мука, еда, инструменты), инвентарь и экипировка.',
  },
  {
    id: 'world_autonomy',
    modulePath: 'src/sim/worldAutonomyRework.ts',
    worldDomain: 'physical',
    sourceOfTruth: 'WorldState.worldAutonomy (fieldInfections, buildingStates, patrols, crisisCouncils, localConflictIntents)',
    owner: 'worldAutonomyRework.ts',
    updateCadence: 'every tick (stepWorldAutonomyRework)',
    status: 'integrated',
    linksTo: ['physical_economy', 'settlement_economy', 'relational_comm'],
    notes: 'Заражение полей нежитью, старение/ремонт построек, патрули и распределённые стычки.',
  },
  {
    id: 'survival_biology',
    modulePath: 'src/sim/survivalAndCombat.ts',
    worldDomain: 'biological',
    sourceOfTruth: 'WorldState.survivalState (waterSources, expeditionCamps, profiles, deathDiagnostics)',
    owner: 'survivalAndCombat.ts',
    updateCadence: 'every tick / per expedition',
    status: 'integrated',
    linksTo: ['world_core', 'settlement_economy', 'physical_economy'],
    notes: 'Метаболизм видов, нулевые потребности нежити, вода и автономные привалы экспедиций.',
  },
  {
    id: 'faction_ecology',
    modulePath: 'src/sim/factionEcology.ts',
    worldDomain: 'biological',
    sourceOfTruth: 'WorldState (corpses, cemeteries, battlefields, knowledgeByActor, playerKnowledge)',
    owner: 'factionEcology.ts',
    updateCadence: 'every 24 ticks',
    status: 'integrated',
    linksTo: ['world_autonomy', 'relational_comm'],
    notes: 'Экология тел/кладбищ и 5-уровневое локальное знание.',
  },
  {
    id: 'rzx_core',
    modulePath: 'src/sim/rzx.ts',
    worldDomain: 'rzx_cognitive',
    sourceOfTruth: 'Subject.rzx (tokens, metaSyntax, limbic, prefrontal, mirror, sharedIntent, lastFeedback)',
    owner: 'rzx.ts',
    updateCadence: 'staggered / event-driven',
    status: 'integrated',
    linksTo: ['action_cards', 'relational_comm', 'politics_armies'],
    notes: 'Незаменяемое когнитивное ядро: восприятие, диалектика, PFC, SharedIntent, обратная связь.',
  },
  {
    id: 'action_cards',
    modulePath: 'src/sim/actionCards.ts',
    worldDomain: 'informational',
    sourceOfTruth: 'NPC_ACTION_CARDS (672 нейтрально оцениваемые карточки RZX)',
    owner: 'actionCards.ts',
    updateCadence: 'read-only catalog + per-NPC cooldowns',
    status: 'integrated',
    linksTo: ['rzx_core', 'politics_armies', 'relational_comm'],
    notes: 'Единый каталог карточек без скрытых квот категорий.',
  },
  {
    id: 'relational_comm',
    modulePath: 'src/sim/relationalCommunication.ts',
    worldDomain: 'informational',
    sourceOfTruth: 'WorldState.relationalComm (worldEvents, messages, rumorChains, lies, jointPlans, actors)',
    owner: 'relationalCommunication.ts',
    updateCadence: 'rotated every 8-10 ticks, decay every 48',
    status: 'integrated',
    linksTo: ['rzx_core', 'politics_armies', 'world_core'],
    notes: 'Локальная речь, акустика, слухи, ложь, мемы и параллельный SpeechIntent. Пересекается по смыслу с legacy state.rumors.',
  },
  {
    id: 'legacy_rumors',
    modulePath: 'src/sim/worldEntities.ts',
    worldDomain: 'informational',
    sourceOfTruth: 'WorldState.rumors (RumorRecord[])',
    owner: 'worldEntities.ts',
    updateCadence: 'every 24 ticks',
    status: 'duplicated',
    linksTo: ['relational_comm'],
    notes: 'Legacy-список слухов от booster-карточек; сохранён для обратной совместимости, канонический граф слухов — relationalComm.rumorChains.',
  },
  {
    id: 'politics_armies',
    modulePath: 'src/sim/politicsAndArmies.ts',
    worldDomain: 'collective',
    sourceOfTruth: 'WorldState.politicsAndArmies (hubs, relations, proposals, obligations, markets, deals, roadProjects, fortifications, armies)',
    owner: 'politicsAndArmies.ts',
    updateCadence: 'every tick (stepPoliticsAndArmies)',
    status: 'integrated',
    linksTo: ['world_core', 'physical_economy', 'relational_comm', 'rzx_core'],
    notes: 'Независимые поселения, ацикличный вассалитет, сохраняемая монетная масса, сделки, дороги и фрактальные армии с обратимым LOD.',
  },
];

export const ERA_CAUSAL_MAP: EraCausalContract[] = [
  {
    id: 'cc_drought_hunger',
    direction: 'physical->biological',
    sourceSystem: 'physical_economy',
    targetSystem: 'survival_biology',
    mechanism: 'Истощение запасов воды/зерна повышает голод, жажду и мотивацию к поиску/торговле.',
    precondition: 'Живой вид (нежить невосприимчива к голоду/жажде).',
    failureMode: 'Скрытый дефицит, пока NPC не посетил склад или не услышал сообщение.',
    status: 'integrated',
    duplicationRisk: 'none',
  },
  {
    id: 'cc_blight_ecology',
    direction: 'biological->physical',
    sourceSystem: 'world_autonomy',
    targetSystem: 'physical_economy',
    mechanism: 'Нежить физически заражает поля, снижая продуктивность и меняя состояние почвы.',
    precondition: 'Обнаружение поля нежитью и физический контакт.',
    failureMode: 'Поле уже выжжено/очищено либо нежить отогнана.',
    status: 'integrated',
    duplicationRisk: 'none',
  },
  {
    id: 'cc_labor_construction',
    direction: 'biological->physical',
    sourceSystem: 'settlement_economy',
    targetSystem: 'world_autonomy',
    mechanism: 'Строительство, ремонт и снос зданий выполняются рабочими с материалами и инструментами.',
    precondition: 'Мотивация NPC, материалы, рабочее время, доступ к месту.',
    failureMode: 'Нехватка ресурсов/инструментов или отсутствие рабочих.',
    status: 'integrated',
    duplicationRisk: 'low',
  },
  {
    id: 'cc_speech_knowledge',
    direction: 'biological->informational',
    sourceSystem: 'relational_comm',
    targetSystem: 'relational_comm',
    mechanism: 'Очевидец формулирует семантическое сообщение и передаёт его локально с акустикой и искажениями.',
    precondition: 'Наличие слушателя в радиусе слуха и понятного языка/контекста.',
    failureMode: 'Не услышано, шум, языковой барьер, скепсис.',
    status: 'integrated',
    duplicationRisk: 'medium',
  },
  {
    id: 'cc_info_motivation',
    direction: 'informational->biological',
    sourceSystem: 'relational_comm',
    targetSystem: 'rzx_core',
    mechanism: 'Принятые слухи, предупреждения, мемы и предложения карточек меняют limbic/tokens/beliefs через RZX.',
    precondition: 'Доверие, репутация источника и отсутствие опровергающих фактов.',
    failureMode: 'Отказ верить, противоречие прямому наблюдению, разоблачение лжи.',
    status: 'integrated',
    duplicationRisk: 'none',
  },
  {
    id: 'cc_knowledge_physical',
    direction: 'informational->physical',
    sourceSystem: 'politics_armies',
    targetSystem: 'physical_economy',
    mechanism: 'Торговые договорённости, проекты дорог и военные приказы приводят к физическим перемещениям только при наличии ресурсов и исполнителей.',
    precondition: 'Монеты/материалы/работники/курьер в пути.',
    failureMode: 'Ограбление каравана, перехват гонца, блокада или нехватка дерева/камня.',
    status: 'integrated',
    duplicationRisk: 'none',
  },
  {
    id: 'cc_artifact_continuity',
    direction: 'individual->collective',
    sourceSystem: 'era_integration',
    targetSystem: 'relational_comm',
    mechanism: 'Знания, технологии, слухи и институты продолжают существовать после гибели исходного носителя.',
    precondition: 'Хотя бы один вторичный носитель, документ или коллективная запись.',
    failureMode: 'Потеря знания, если единственный носитель погиб до передачи.',
    status: 'partial',
    duplicationRisk: 'none',
  },
];

// === 2. Causal Transition Graph ===

export interface EraCausalTransition {
  id: string;
  tick: number;
  direction: EraCausalDirection;
  sourceWorld: EraWorldDomain;
  targetWorld: EraWorldDomain;
  sourceSystem: string;
  targetSystem: string;
  actorId?: string;
  hubId?: string;
  armyId?: string;
  factKey?: string;
  mechanism: string;
  preconditionMet: boolean;
  delayTicks: number;
  outcome: 'succeeded' | 'partial' | 'blocked';
  failureReason?: string;
  summaryRu: string;
  feedbackRu?: string;
  parentIds: string[];
}

export interface InformationalArtifact {
  id: string;
  kind: 'technology' | 'doctrine' | 'tradition' | 'rumor' | 'institution';
  label: string;
  originatorId: string;
  originatorAlive: boolean;
  holderIds: string[];
  createdTick: number;
  lastActiveTick: number;
  persistenceScore: number; // 0..1
}

export interface EraTelemetry {
  transitionsRecorded: number;
  transitionsByDirection: Record<EraCausalDirection, number>;
  failedTransitions: number;
  missingDependencyBlocks: number;
  propagationSamples: number;
  totalDelayTicks: number;
  possibilityChecks: number;
  objectivePossibleCount: number;
  subjectivelyKnownCount: number;
  artifactsSurvivedCarrierDeath: number;
  lastStepTick: number;
  cpuMsTotal: number;
  lastTickCpuMs: number;
}

export interface EraIntegrationState {
  version: number;
  nextId: number;
  transitions: EraCausalTransition[];
  artifacts: InformationalArtifact[];
  lastSeenSnapshot: {
    infectedFields: number;
    deadNpcIds: string[];
    roadProjectsCompleted: number;
    dealsDelivered: number;
    warsDeclared: number;
    rumorsCreated: number;
    liesExposed: number;
    shortageHubIds: string[];
  };
  telemetry: EraTelemetry;
}

// === 3. Derived Possibility Fields (STRICTLY READ-ONLY, ZERO DUPLICATED TRUTH!) ===

export interface PhysicalPossibilityField {
  scale: EraScale;
  location: Vec2;
  hubId?: string;
  hasGrain: boolean;
  hasWater: boolean;
  hasTimber: boolean;
  hasStone: boolean;
  hasTools: boolean;
  activeFieldsCount: number;
  infectedFieldsCount: number;
  operationalBuildings: string[];
  passableRoads: number;
  degradedBuildingsCount: number;
  blockers: string[];
}

export interface BiologicalPossibilityField {
  scale: EraScale;
  npcId?: string;
  species?: SpeciesId;
  alive: boolean;
  isUndead: boolean;
  canWork: boolean;
  canTravelLong: boolean;
  canFight: boolean;
  canCommunicate: boolean;
  needsFoodOrWater: boolean;
  fatigueLevel: number;
  energyLevel: number;
  integrityLevel: number;
  availableLaborCount: number;
  blockers: string[];
}

export interface InformationalPossibilityField {
  scale: EraScale;
  npcId?: string;
  hubId?: string;
  knownTechCount: number;
  acquiredMemesCount: number;
  knownBeliefsCount: number;
  knownWaterSourcesCount: number;
  knowsActiveInfection: boolean;
  knowsTradeShortage: boolean;
  hasLegalAuthority: boolean;
  activeNormsCount: number;
  blockers: string[];
}

export interface PossibilityIntersectionResult {
  actionGoal: string;
  scale: EraScale;
  physical: PhysicalPossibilityField;
  biological: BiologicalPossibilityField;
  informational: InformationalPossibilityField;
  objectivePossible: boolean;
  subjectivelyKnown: boolean;
  missingDependencies: string[];
  rzxNote: string;
}

export interface CollectiveLinkageVector {
  hubA: string;
  hubB: string;
  physical: number; // road / distance connectivity 0..1
  informational: number; // shared messages / knowledge / rumor flow 0..1
  economic: number; // active trade deals / caravan history 0..1
  political: number; // formal diplomacy / alliance / vassalage 0..1
  military: number; // mutual defense / war antagonism 0..1 (higher = active military link/threat)
  cultural: number; // shared species / memes 0..1
  summaryRu: string;
}

// === 4. State Lifecycle & Helpers ===

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function emptyTelemetry(): EraTelemetry {
  return {
    transitionsRecorded: 0,
    transitionsByDirection: {
      'physical->biological': 0,
      'biological->physical': 0,
      'biological->informational': 0,
      'informational->biological': 0,
      'informational->physical': 0,
      'collective->individual': 0,
      'individual->collective': 0,
    },
    failedTransitions: 0,
    missingDependencyBlocks: 0,
    propagationSamples: 0,
    totalDelayTicks: 0,
    possibilityChecks: 0,
    objectivePossibleCount: 0,
    subjectivelyKnownCount: 0,
    artifactsSurvivedCarrierDeath: 0,
    lastStepTick: 0,
    cpuMsTotal: 0,
    lastTickCpuMs: 0,
  };
}

export function ensureEraState(state: WorldState): EraIntegrationState {
  const existing = state.eraState as unknown as EraIntegrationState | undefined;
  if (existing && typeof existing === 'object' && Array.isArray(existing.transitions) && existing.telemetry) {
    if (!Array.isArray(existing.artifacts)) existing.artifacts = [];
    if (!existing.lastSeenSnapshot) {
      existing.lastSeenSnapshot = {
        infectedFields: 0,
        deadNpcIds: [],
        roadProjectsCompleted: 0,
        dealsDelivered: 0,
        warsDeclared: 0,
        rumorsCreated: 0,
        liesExposed: 0,
        shortageHubIds: [],
      };
    }
    return existing;
  }

  const created: EraIntegrationState = {
    version: 1,
    nextId: 1,
    transitions: [],
    artifacts: [],
    lastSeenSnapshot: {
      infectedFields: 0,
      deadNpcIds: state.subjects.filter((s) => !s.alive).map((s) => s.id),
      roadProjectsCompleted: 0,
      dealsDelivered: 0,
      warsDeclared: 0,
      rumorsCreated: 0,
      liesExposed: 0,
      shortageHubIds: [],
    },
    telemetry: emptyTelemetry(),
  };
  state.eraState = created as unknown as Record<string, unknown>;
  return created;
}

function directionToWorlds(dir: EraCausalDirection): [EraWorldDomain, EraWorldDomain] {
  switch (dir) {
    case 'physical->biological': return ['physical', 'biological'];
    case 'biological->physical': return ['biological', 'physical'];
    case 'biological->informational': return ['biological', 'informational'];
    case 'informational->biological': return ['informational', 'biological'];
    case 'informational->physical': return ['informational', 'physical'];
    case 'collective->individual': return ['collective', 'biological'];
    case 'individual->collective': return ['biological', 'collective'];
  }
}

export function recordCausalTransition(
  state: WorldState,
  input: Omit<EraCausalTransition, 'id' | 'tick' | 'sourceWorld' | 'targetWorld'> & {
    tick?: number;
    sourceWorld?: EraWorldDomain;
    targetWorld?: EraWorldDomain;
  },
): EraCausalTransition {
  const era = ensureEraState(state);
  const [defSrc, defTgt] = directionToWorlds(input.direction);
  const rec: EraCausalTransition = {
    id: `ect-${era.nextId++}`,
    tick: input.tick ?? state.tick,
    direction: input.direction,
    sourceWorld: input.sourceWorld ?? defSrc,
    targetWorld: input.targetWorld ?? defTgt,
    sourceSystem: input.sourceSystem,
    targetSystem: input.targetSystem,
    actorId: input.actorId,
    hubId: input.hubId,
    armyId: input.armyId,
    factKey: input.factKey,
    mechanism: input.mechanism,
    preconditionMet: input.preconditionMet,
    delayTicks: Math.max(0, input.delayTicks),
    outcome: input.outcome,
    failureReason: input.failureReason,
    summaryRu: input.summaryRu,
    feedbackRu: input.feedbackRu,
    parentIds: input.parentIds ?? [],
  };
  era.transitions.push(rec);
  if (era.transitions.length > 260) {
    era.transitions.splice(0, era.transitions.length - 260);
  }

  era.telemetry.transitionsRecorded += 1;
  era.telemetry.transitionsByDirection[rec.direction] += 1;
  if (rec.outcome === 'blocked') era.telemetry.failedTransitions += 1;
  if (!rec.preconditionMet) era.telemetry.missingDependencyBlocks += 1;
  if (rec.delayTicks > 0) {
    era.telemetry.totalDelayTicks += rec.delayTicks;
    era.telemetry.propagationSamples += 1;
  }
  return rec;
}

// === 5. Derived Possibility Fields (zero duplication, reads live owners!) ===

export function computePhysicalPossibilityField(
  state: WorldState,
  hubId?: string,
  scale: EraScale = 'settlement',
): PhysicalPossibilityField {
  const hub = hubId ? state.hubs.find((h) => h.id === hubId) : state.hubs[0];
  const loc = hub ? { ...hub.pos } : { x: 0, z: 0 };
  const blockers: string[] = [];

  const stores = hub?.stores ?? { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 };
  const hasGrain = (stores.grain ?? 0) >= 2;
  const hasWater = (stores.water ?? 0) >= 2;
  const hasTimber = (stores.timber ?? 0) >= 2;
  const hasStone = (stores.stone ?? 0) >= 2;
  const hasTools = (stores.tools ?? 0) >= 1;

  if (!hasGrain) blockers.push('дефицит зерна');
  if (!hasWater) blockers.push('дефицит воды');
  if (!hasTimber) blockers.push('нет дерева');
  if (!hasStone) blockers.push('нет камня');

  const pe = ensurePhysicalEconomy(state);
  const fieldsForHub = (pe.fields ?? []).filter((f) => !hub || f.hubId === hub.id);
  const activeFieldsCount = fieldsForHub.length;

  const wa = ensureWorldAutonomyState(state);
  const infectedFieldsCount = Object.values(wa.fieldInfections ?? {}).filter(
    (fi) => (fi.stage === 'contaminated' || fi.stage === 'actively_spreading' || fi.stage === 'heavily_infected' || fi.stage === 'overrun') &&
      (!hub || fieldsForHub.some((f) => f.id === fi.fieldId)),
  ).length;
  if (infectedFieldsCount > 0) blockers.push(`заражено полей: ${infectedFieldsCount}`);

  const se = ensureSettlementEconomy(state) as { buildings?: Array<{ hubId?: string; buildingType?: string; operational?: boolean }> };
  const operationalBuildings = (se.buildings ?? [])
    .filter((b) => (!hub || b.hubId === hub.id) && b.operational !== false && b.buildingType)
    .map((b) => String(b.buildingType));

  const degradedBuildingsCount = Object.values(wa.buildingStates ?? {}).filter(
    (bs) => (!hub || bs.hubId === hub.id) && (bs.structuralIntegrity ?? 1) < 0.45,
  ).length;

  const pa = ensurePoliticsAndArmiesState(state);
  const passableRoads =
    state.roads.filter((r) => !hub || r.fromHubId === hub.id || r.toHubId === hub.id).length +
    pa.roadProjects.filter((rp) => rp.status === 'completed' && (!hub || rp.fromHubId === hub.id || rp.toHubId === hub.id)).length;

  return {
    scale,
    location: loc,
    hubId: hub?.id,
    hasGrain,
    hasWater,
    hasTimber,
    hasStone,
    hasTools,
    activeFieldsCount,
    infectedFieldsCount,
    operationalBuildings: [...new Set(operationalBuildings)],
    passableRoads,
    degradedBuildingsCount,
    blockers,
  };
}

export function computeBiologicalPossibilityField(
  state: WorldState,
  npcId?: string,
  hubId?: string,
  scale: EraScale = 'individual',
): BiologicalPossibilityField {
  const npc = npcId ? state.subjects.find((s) => s.id === npcId) : undefined;
  const blockers: string[] = [];

  if (npc) {
    const isUndead = npc.species === 'undead';
    const alive = npc.alive;
    if (!alive) blockers.push('организм погиб');
    const canWork = alive && (isUndead || (npc.fatigue < 0.85 && npc.energy > 0.18));
    const canTravelLong = alive && (isUndead || (npc.energy > 0.3 && npc.hydration > 0.28 && npc.fatigue < 0.72));
    const canFight = alive && npc.integrity > 0.2 && (isUndead || npc.fatigue < 0.88);
    const canCommunicate = alive && npc.integrity > 0.1;

    if (!canWork && alive) blockers.push('истощение/усталость');
    if (!canTravelLong && alive) blockers.push('не готов к долгому переходу');
    if (!canFight && alive) blockers.push('низкая боеспособность');

    return {
      scale,
      npcId: npc.id,
      species: npc.species,
      alive,
      isUndead,
      canWork,
      canTravelLong,
      canFight,
      canCommunicate,
      needsFoodOrWater: !isUndead,
      fatigueLevel: isUndead ? 0 : npc.fatigue,
      energyLevel: isUndead ? 1 : npc.energy,
      integrityLevel: npc.integrity,
      availableLaborCount: canWork ? 1 : 0,
      blockers,
    };
  }

  // Collective / settlement biological capacity
  const members = state.subjects.filter((s) => s.alive && (!hubId || s.homeHubId === hubId));
  const laborers = members.filter((s) => s.species === 'undead' || (s.fatigue < 0.82 && s.energy > 0.2));
  if (laborers.length === 0) blockers.push('нет доступной рабочей силы');
  return {
    scale,
    alive: members.length > 0,
    isUndead: members.length > 0 && members.every((s) => s.species === 'undead'),
    canWork: laborers.length > 0,
    canTravelLong: members.some((s) => s.species === 'undead' || (s.energy > 0.35 && s.hydration > 0.3)),
    canFight: members.some((s) => s.integrity > 0.25),
    canCommunicate: members.length > 0,
    needsFoodOrWater: members.some((s) => s.species !== 'undead'),
    fatigueLevel: members.length ? members.reduce((a, b) => a + b.fatigue, 0) / members.length : 0,
    energyLevel: members.length ? members.reduce((a, b) => a + b.energy, 0) / members.length : 0,
    integrityLevel: members.length ? members.reduce((a, b) => a + b.integrity, 0) / members.length : 0,
    availableLaborCount: laborers.length,
    blockers,
  };
}

export function computeInformationalPossibilityField(
  state: WorldState,
  npcId?: string,
  hubId?: string,
  scale: EraScale = 'individual',
): InformationalPossibilityField {
  const rc = ensureRelationalCommState(state);
  const ss = ensureSurvivalState(state);
  const npc = npcId ? state.subjects.find((s) => s.id === npcId) : undefined;
  const targetHubId = hubId ?? npc?.homeHubId;
  const hub = targetHubId ? state.hubs.find((h) => h.id === targetHubId) : undefined;
  const blockers: string[] = [];

  const actor = npc ? ensureActorCommState(rc, npc) : undefined;
  const acquiredMemesCount = actor
    ? Object.values(actor.memes).filter((m) => m.state === 'acquired' || m.state === 'practiced' || m.state === 'mastered').length
    : Object.values(rc.actors).reduce(
        (acc, a) => acc + Object.values(a.memes).filter((m) => m.state === 'acquired' || m.state === 'mastered').length,
        0,
      );

  const knownBeliefsCount = actor ? actor.beliefs.length : 0;
  const knowsActiveInfection = actor
    ? actor.beliefs.some((b) => /зараж|нежит|порч/i.test(b.summaryRu))
    : rc.rumorChains.some((r) => /зараж|нежит|порч/i.test(r.currentSummaryRu));
  const knowsTradeShortage = actor
    ? actor.beliefs.some((b) => /дефицит|не хвата|цен|зерн/i.test(b.summaryRu))
    : rc.messages.some((m) => m.category === 'trade_intel');

  const knownWaterSourcesCount = npc ? (ss.profiles?.[npc.id]?.knownWaterSourceIds?.length ?? 0) : (ss.waterSources?.length ?? 0);
  const hasLegalAuthority = npc ? Boolean(hub && hub.leaderId === npc.id) : true;
  const knownTechCount = npc ? (npc.culture?.acquiredCulturalCards?.length ?? 0) : (state.globalHybridPractices?.length ?? 0);
  const activeNormsCount = (state.norms ?? []).length;

  if (npc && knownBeliefsCount === 0) blockers.push('нет актуальных сведений/убеждений');
  if (npc && acquiredMemesCount === 0) blockers.push('нет усвоенных мемов/практик');

  return {
    scale,
    npcId: npc?.id,
    hubId: hub?.id,
    knownTechCount,
    acquiredMemesCount,
    knownBeliefsCount,
    knownWaterSourcesCount,
    knowsActiveInfection,
    knowsTradeShortage,
    hasLegalAuthority,
    activeNormsCount,
    blockers,
  };
}

export function evaluatePossibilityIntersection(
  state: WorldState,
  opts: {
    actionGoal: 'build_mill' | 'trade_expedition' | 'cleanse_field' | 'military_march' | 'general';
    npcId?: string;
    hubId?: string;
    scale?: EraScale;
  },
): PossibilityIntersectionResult {
  const era = ensureEraState(state);
  const scale: EraScale = opts.scale ?? (opts.npcId ? 'individual' : 'settlement');
  const npc = opts.npcId ? state.subjects.find((s) => s.id === opts.npcId) : undefined;
  const hubId = opts.hubId ?? npc?.homeHubId;

  const physical = computePhysicalPossibilityField(state, hubId, scale);
  const biological = computeBiologicalPossibilityField(state, opts.npcId, hubId, scale);
  const informational = computeInformationalPossibilityField(state, opts.npcId, hubId, scale);

  const missing: string[] = [];
  let objectivePossible = true;
  let subjectivelyKnown = true;

  if (opts.actionGoal === 'build_mill') {
    if (!physical.hasTimber || !physical.hasStone) {
      objectivePossible = false;
      missing.push('Физич.: не хватает дерева или камня');
    }
    if (!physical.hasTools) {
      objectivePossible = false;
      missing.push('Физич.: нужны инструменты');
    }
    if (!biological.canWork) {
      objectivePossible = false;
      missing.push('Биолог.: нет трудоспособного исполнителя');
    }
    if (informational.acquiredMemesCount === 0 && informational.knownTechCount === 0) {
      subjectivelyKnown = false;
      missing.push('Информ.: не освоен навык/мем строительства');
    }
  } else if (opts.actionGoal === 'trade_expedition') {
    if (!physical.hasGrain && !physical.hasTimber && !physical.hasStone) {
      objectivePossible = false;
      missing.push('Физич.: нет излишков товара для вывоза');
    }
    if (!biological.canTravelLong) {
      objectivePossible = false;
      missing.push('Биолог.: низкая выносливость для перехода');
    }
    if (!informational.knowsTradeShortage && !informational.hasLegalAuthority) {
      subjectivelyKnown = false;
      missing.push('Информ.: неизвестен спрос/дефицит соседа');
    }
  } else if (opts.actionGoal === 'cleanse_field') {
    if (physical.infectedFieldsCount === 0) {
      objectivePossible = false;
      missing.push('Физич.: нет заражённых полей в зоне');
    }
    if (!biological.canWork) {
      objectivePossible = false;
      missing.push('Биолог.: нет трудоспособных людей');
    }
    if (!informational.knowsActiveInfection) {
      subjectivelyKnown = false;
      missing.push('Информ.: носитель ещё не знает о заражении');
    }
  } else if (opts.actionGoal === 'military_march') {
    if (biological.needsFoodOrWater && (!physical.hasGrain || !physical.hasWater)) {
      objectivePossible = false;
      missing.push('Физич.: недостаточно провизии/воды (нежити не требуется)');
    }
    if (!biological.canFight) {
      objectivePossible = false;
      missing.push('Биолог.: низкая боеспособность');
    }
  } else {
    objectivePossible = biological.alive && (physical.hasGrain || biological.isUndead);
    subjectivelyKnown = informational.knownBeliefsCount > 0 || informational.acquiredMemesCount > 0;
  }

  era.telemetry.possibilityChecks += 1;
  if (objectivePossible) era.telemetry.objectivePossibleCount += 1;
  if (subjectivelyKnown) era.telemetry.subjectivelyKnownCount += 1;

  // Read-only summary: NEVER auto-forces RZX choice!
  const rzxNote =
    objectivePossible && subjectivelyKnown
      ? 'Пересечение открыто: RZX вправе выбрать действие при достаточной мотивации.'
      : objectivePossible && !subjectivelyKnown
        ? 'Объективно возможно, но субъективно не осознано — требуется наблюдение/разговор/обучение.'
        : 'Заблокировано физическими или биологическими ограничениями.';

  return {
    actionGoal: opts.actionGoal,
    scale,
    physical,
    biological,
    informational,
    objectivePossible,
    subjectivelyKnown,
    missingDependencies: missing,
    rzxNote,
  };
}

// === 6. 6-Dimensional Collective Connectivity Matrix ===

export function evaluateCollectiveLinkages(
  state: WorldState,
  hubAId: string,
  hubBId: string,
): CollectiveLinkageVector {
  const hubA = state.hubs.find((h) => h.id === hubAId);
  const hubB = state.hubs.find((h) => h.id === hubBId);
  const pa = ensurePoliticsAndArmiesState(state);
  const rc = ensureRelationalCommState(state);

  // 1. Physical connectivity (real roads & completed roadProjects)
  const hasBaseRoad = state.roads.some(
    (r) => (r.fromHubId === hubAId && r.toHubId === hubBId) || (r.fromHubId === hubBId && r.toHubId === hubAId),
  );
  const completedProjects = pa.roadProjects.filter(
    (rp) => rp.status === 'completed' && ((rp.fromHubId === hubAId && rp.toHubId === hubBId) || (rp.fromHubId === hubBId && rp.toHubId === hubAId)),
  ).length;
  const dist = hubA && hubB ? Math.hypot(hubA.pos.x - hubB.pos.x, hubA.pos.z - hubB.pos.z) : 999;
  const physical = clamp01((hasBaseRoad ? 0.6 : 0) + completedProjects * 0.25 + (dist < 120 ? 0.25 : dist < 240 ? 0.1 : 0));

  // 2. Informational connectivity (cross-hub messages / rumors / proposals delivered)
  const aIds = new Set(state.subjects.filter((s) => s.homeHubId === hubAId).map((s) => s.id));
  const bIds = new Set(state.subjects.filter((s) => s.homeHubId === hubBId).map((s) => s.id));
  const crossMsgs = rc.reports.filter(
    (r) => (aIds.has(r.fromSpeakerId) && bIds.has(r.toListenerId)) || (bIds.has(r.fromSpeakerId) && aIds.has(r.toListenerId)),
  ).length;
  const deliveredProps = pa.proposals.filter(
    (p) => p.status !== 'in_transit' && ((p.fromHubId === hubAId && p.toHubId === hubBId) || (p.fromHubId === hubBId && p.toHubId === hubAId)),
  ).length;
  const informational = clamp01(crossMsgs * 0.12 + deliveredProps * 0.22);

  // 3. Economic connectivity (real trade deals & carts)
  const deals = pa.deals.filter(
    (d) => (d.sellerHubId === hubAId && d.buyerHubId === hubBId) || (d.sellerHubId === hubBId && d.buyerHubId === hubAId),
  );
  const economic = clamp01(deals.length * 0.25 + deals.filter((d) => d.status === 'delivered').length * 0.15);

  // 4. Political connectivity (formal relation tags, vassalage, treaties)
  const edge = getOrCreateRelationEdge(state, pa, hubAId, hubBId);
  const polTrust = (edge.trustAtoB + edge.trustBtoA) * 0.5;
  const hasTreaty = edge.tags.some((t) => t === 'military_alliance' || t === 'friendship' || t === 'vassalage' || t === 'trade_agreement');
  const isHostile = edge.tags.includes('war') || edge.tags.includes('hostility');
  const political = clamp01((hasTreaty ? 0.45 : 0.1) + polTrust * 0.4 - (isHostile ? 0.4 : 0));

  // 5. Military connectivity (shared wars/armies or direct conflict)
  const sharedArmies = pa.armies.filter(
    (ar) => ar.contingents.some((c) => c.hubId === hubAId) && ar.contingents.some((c) => c.hubId === hubBId),
  ).length;
  const military = clamp01((edge.tags.includes('war') ? 0.85 : 0) + (edge.tags.includes('mutual_defense') ? 0.5 : 0) + sharedArmies * 0.35);

  // 6. Cultural connectivity (species compatibility + shared acquired memes)
  const sameSpecies = hubA?.foundingSpecies && hubB?.foundingSpecies && hubA.foundingSpecies === hubB.foundingSpecies;
  const cultural = clamp01((sameSpecies ? 0.55 : 0.2) + Math.min(0.45, crossMsgs * 0.04));

  const summaryRu = `Физ ${Math.round(physical * 100)}% · Инф ${Math.round(informational * 100)}% · Эко ${Math.round(economic * 100)}% · Пол ${Math.round(political * 100)}% · Воен ${Math.round(military * 100)}% · Кул ${Math.round(cultural * 100)}%`;

  return { hubA: hubAId, hubB: hubBId, physical, informational, economic, political, military, cultural, summaryRu };
}

// === 7. Informational Artifact Continuity (outlives original carrier NPC) ===

export function registerInformationalArtifact(
  state: WorldState,
  input: Omit<InformationalArtifact, 'id' | 'originatorAlive' | 'createdTick' | 'lastActiveTick'>,
): InformationalArtifact {
  const era = ensureEraState(state);
  const orig = state.subjects.find((s) => s.id === input.originatorId);
  const art: InformationalArtifact = {
    id: `art-${era.nextId++}`,
    kind: input.kind,
    label: input.label,
    originatorId: input.originatorId,
    originatorAlive: Boolean(orig?.alive),
    holderIds: [...new Set(input.holderIds)],
    createdTick: state.tick,
    lastActiveTick: state.tick,
    persistenceScore: clamp01(input.persistenceScore),
  };
  era.artifacts.push(art);
  if (era.artifacts.length > 80) era.artifacts.splice(0, era.artifacts.length - 80);
  return art;
}

export function auditArtifactContinuity(state: WorldState): { survivingAfterDeath: number; extinct: number } {
  const era = ensureEraState(state);
  const aliveSet = new Set(state.subjects.filter((s) => s.alive).map((s) => s.id));
  let survivingAfterDeath = 0;
  let extinct = 0;
  for (const art of era.artifacts) {
    art.originatorAlive = aliveSet.has(art.originatorId);
    const livingHolders = art.holderIds.filter((id) => aliveSet.has(id));
    if (!art.originatorAlive && (livingHolders.length > 0 || art.kind === 'institution' || art.kind === 'rumor')) {
      survivingAfterDeath += 1;
      art.lastActiveTick = state.tick;
    } else if (!art.originatorAlive && livingHolders.length === 0) {
      extinct += 1;
      art.persistenceScore = Math.max(0, art.persistenceScore - 0.05);
    }
  }
  era.telemetry.artifactsSurvivedCarrierDeath = survivingAfterDeath;
  return { survivingAfterDeath, extinct };
}

// === 8. Chain Traversal for Causal Inspector ===

export function traceCausalChain(
  state: WorldState,
  transitionId: string,
): {
  node?: EraCausalTransition;
  ancestors: EraCausalTransition[];
  descendants: EraCausalTransition[];
} {
  const era = ensureEraState(state);
  const node = era.transitions.find((t) => t.id === transitionId);
  if (!node) return { ancestors: [], descendants: [] };

  const byId = new Map(era.transitions.map((t) => [t.id, t]));
  const ancestors: EraCausalTransition[] = [];
  const seenAnc = new Set<string>();
  const qAnc = [...node.parentIds];
  while (qAnc.length > 0 && ancestors.length < 16) {
    const pid = qAnc.shift()!;
    if (seenAnc.has(pid)) continue;
    seenAnc.add(pid);
    const p = byId.get(pid);
    if (p) {
      ancestors.push(p);
      qAnc.push(...p.parentIds);
    }
  }

  const descendants = era.transitions.filter((t) => t.parentIds.includes(node.id)).slice(0, 16);
  return { node, ancestors: ancestors.reverse(), descendants };
}

// === 9. Lightweight Staggered Cross-World Observer ===

export function stepEraIntegration(state: WorldState, _dt: number): void {
  if (state.ablation?.eraIntegrationEnabled === false) return;
  // Staggered cadence: run every 16 ticks — zero heavy per-tick full graph recompute!
  if (state.tick % 16 !== 0) return;

  const t0 = nowMs();
  const era = ensureEraState(state);
  const snap = era.lastSeenSnapshot;

  const wa = ensureWorldAutonomyState(state);
  const pa = ensurePoliticsAndArmiesState(state);
  const rc = ensureRelationalCommState(state);

  // 1. Biological -> Physical: field infection changes detected
  const infectedFields = Object.values(wa.fieldInfections ?? {}).filter(
    (fi) => fi.stage === 'contaminated' || fi.stage === 'actively_spreading' || fi.stage === 'heavily_infected' || fi.stage === 'overrun',
  ).length;
  if (infectedFields > snap.infectedFields) {
    recordCausalTransition(state, {
      direction: 'biological->physical',
      sourceSystem: 'world_autonomy',
      targetSystem: 'physical_economy',
      mechanism: 'Заражение поля нежитью снизило плодородие',
      preconditionMet: true,
      delayTicks: 0,
      outcome: 'succeeded',
      summaryRu: `Нежить заразила поле (всего заражено: ${infectedFields}).`,
      parentIds: [],
    });
  }
  snap.infectedFields = infectedFields;

  // 2. Physical -> Biological: hub food shortages emerge
  const shortageHubs = state.hubs.filter((h) => (h.stores.grain ?? 0) < 12).map((h) => h.id);
  for (const hid of shortageHubs) {
    if (!snap.shortageHubIds.includes(hid)) {
      const h = state.hubs.find((x) => x.id === hid);
      const infectParent = era.transitions.filter((t) => t.direction === 'biological->physical').slice(-1)[0];
      recordCausalTransition(state, {
        direction: 'physical->biological',
        sourceSystem: 'physical_economy',
        targetSystem: 'survival_biology',
        hubId: hid,
        mechanism: 'Истощение зерна повышает голодное давление на жителей',
        preconditionMet: true,
        delayTicks: infectParent ? state.tick - infectParent.tick : 0,
        outcome: 'succeeded',
        summaryRu: `Дефицит зерна в ${h?.name ?? hid} — жители начинают экономить/искать провизию.`,
        parentIds: infectParent ? [infectParent.id] : [],
      });
    }
  }
  snap.shortageHubIds = shortageHubs;

  // 3. Biological -> Informational: new rumors / exposed lies
  if (rc.telemetry.rumorsCreated > snap.rumorsCreated) {
    recordCausalTransition(state, {
      direction: 'biological->informational',
      sourceSystem: 'relational_comm',
      targetSystem: 'relational_comm',
      mechanism: 'Пересказ между NPC породил цепочку слуха',
      preconditionMet: true,
      delayTicks: 1,
      outcome: 'succeeded',
      summaryRu: `Создан новый слух (всего: ${rc.telemetry.rumorsCreated}).`,
      parentIds: [],
    });
  }
  snap.rumorsCreated = rc.telemetry.rumorsCreated;

  if (rc.telemetry.liesExposed > snap.liesExposed) {
    recordCausalTransition(state, {
      direction: 'informational->biological',
      sourceSystem: 'relational_comm',
      targetSystem: 'rzx_core',
      mechanism: 'Противоречие с прямым наблюдением раскрыло ложь и снизило доверие',
      preconditionMet: true,
      delayTicks: 2,
      outcome: 'succeeded',
      summaryRu: `Ложь разоблачена (всего: ${rc.telemetry.liesExposed}) — репутация снижена.`,
      parentIds: [],
    });
  }
  snap.liesExposed = rc.telemetry.liesExposed;

  // 4. Informational -> Physical: completed road projects / delivered trade deals
  const roadsDone = pa.roadProjects.filter((rp) => rp.status === 'completed').length;
  if (roadsDone > snap.roadProjectsCompleted) {
    recordCausalTransition(state, {
      direction: 'informational->physical',
      sourceSystem: 'politics_armies',
      targetSystem: 'world_core',
      mechanism: 'Проект дороги завершён реальными материалами и трудом',
      preconditionMet: true,
      delayTicks: 16,
      outcome: 'succeeded',
      summaryRu: `Построена межпоселенческая дорога (всего: ${roadsDone}).`,
      parentIds: [],
    });
  }
  snap.roadProjectsCompleted = roadsDone;

  const dealsDelivered = pa.deals.filter((d) => d.status === 'delivered').length;
  if (dealsDelivered > snap.dealsDelivered) {
    recordCausalTransition(state, {
      direction: 'informational->physical',
      sourceSystem: 'politics_armies',
      targetSystem: 'physical_economy',
      mechanism: 'Торговый контракт завершился физической доставкой и оплатой',
      preconditionMet: true,
      delayTicks: 8,
      outcome: 'succeeded',
      summaryRu: `Доставлена торговая партия (всего: ${dealsDelivered}).`,
      parentIds: [],
    });
  }
  snap.dealsDelivered = dealsDelivered;

  // 5. Audit death continuity of informational artifacts
  const curDead = state.subjects.filter((s) => !s.alive).map((s) => s.id);
  if (curDead.length > snap.deadNpcIds.length) {
    auditArtifactContinuity(state);
    snap.deadNpcIds = curDead;
  }

  // Ensure ecology & survival state are touched cleanly without writing
  void ensureWorldEcologyState;
  void (Object.keys({} as Record<ResonantTokenId, number>));

  era.telemetry.lastStepTick = state.tick;
  const dtMs = nowMs() - t0;
  era.telemetry.cpuMsTotal += dtMs;
  era.telemetry.lastTickCpuMs = dtMs;
}
