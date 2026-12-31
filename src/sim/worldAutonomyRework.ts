/**
 * RZX World Autonomy Rework Engine.
 *
 * Unified causal engine covering:
 *   1. Undead field infection ecology (10-stage infected fields, infected grain,
 *      living exposure -> incubation -> conversion preserving NPC identity,
 *      bounded undead spawning, living cleansing/isolation/burning reactions).
 *   2. Building lifecycle, wear/decay, maintenance, repair, demolition & salvage
 *      (unused/unmaintained buildings decay faster; species durability profiles).
 *   3. ElvenRemoteInteraction (distance-, knowledge-, focus- & cost-bounded
 *      telekinetic/remote actions exclusive to elves — zero free teleportation!).
 *   4. Physical territorial Patrols, ThreatObservation, physical MessengerTask
 *      delivery, and CrisisResponse council with competing advisor options.
 *   5. Distributed emergent conflict via LocalConflictIntent & Emergent Intent
 *      Propagation — NO global Battle entity forcing everyone into scripted combat!
 *   6. Random non-central player faction assignment helper & save migration.
 */

import { hashString } from './rzx';
import {
  encodeMemory,
  ingestCognitiveSignal,
  requestNpcDirective,
  triggerEmergencyReflex,
  updateActiveExecutionTarget,
} from './brainCore';
import {
  ensureCargoOwnershipState,
  recordDefenseIncident,
} from './physicalCargoAndOwnership';
import type {
  Field,
  SettlementHub,
  SpeciesId,
  Subject,
  Vec2,
  WorldState,
} from './types';
import {
  BUILDING_CATALOG,
  type EconomyResourceId,
} from './settlementCatalogs';
import {
  chooseAutonomousBuildingProposal,
  computeSettlementNeeds,
  getSettlementEconomy,
  proposeConstructionProject,
  type ConstructionProject,
} from './settlementEconomy';
import {
  ensurePoliticsAndArmiesState,
  formFractionalArmy,
} from './politicsAndArmies';
import {
  computeGazeAlignment,
  computeNpcSensoryProfile,
  evaluateLineOcclusion,
  smoothSpatialDecay,
} from './rzxPredictiveMotivation';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 0. SHARED AUTONOMY CONTRACTS (§54)
// ============================================================================

export interface WorldAction {
  id: string;
  actorId: string;
  kind: string;
  targetId?: string;
  pos: Vec2;
  tick: number;
  cause: string;
  outcome: 'pending' | 'completed' | 'failed' | 'blocked';
}

export interface ResourceTransfer {
  id: string;
  actorId: string;
  resourceId: EconomyResourceId | 'grain' | 'timber' | 'stone' | 'water';
  amount: number;
  fromId: string;
  toId: string;
  tick: number;
  method: 'physical_carry' | 'cart' | 'elven_remote';
}

export interface ProductionAction {
  id: string;
  workerId: string;
  buildingId: string;
  hubId: string;
  tick: number;
  inputsConsumed: Partial<Record<EconomyResourceId, number>>;
  outputsProduced: Partial<Record<EconomyResourceId, number>>;
  method: 'physical' | 'elven_remote';
}

// ============================================================================
// 1. UNDEAD FIELD INFECTION ECOLOGY (§1–§7)
// ============================================================================

export type InfectionStage =
  | 'clean'
  | 'exposed'
  | 'suspected'
  | 'contaminated'
  | 'actively_spreading'
  | 'heavily_infected'
  | 'overrun'
  | 'contained'
  | 'cleansed'
  | 'abandoned';

export interface InfectionSource {
  id: string;
  fieldId: string;
  pos: Vec2;
  plantedByNpcId: string;
  plantedTick: number;
  potency: number; // 0..1
  active: boolean;
}

export interface InfectedGrain {
  hubId: string;
  sourceFieldId: string;
  amount: number;
  contaminationRatio: number; // 0..1
  recordedTick: number;
}

export interface FieldContaminationEvent {
  id: string;
  tick: number;
  fieldId: string;
  actorId?: string;
  fromStage: InfectionStage;
  toStage: InfectionStage;
  reason: string;
}

export interface InfectionSpreadTask {
  id: string;
  undeadNpcId: string;
  targetFieldId: string;
  status: 'traveling' | 'infecting' | 'completed' | 'aborted';
  createdTick: number;
}

export interface FieldContainmentTask {
  id: string;
  hubId: string;
  fieldId: string;
  assignedNpcIds: string[];
  kind: 'isolate' | 'guard' | 'ban_grain';
  status: 'active' | 'completed';
  createdTick: number;
}

export interface FieldCleansingTask {
  id: string;
  hubId: string;
  fieldId: string;
  assignedNpcIds: string[];
  kind: 'cleanse' | 'burn_crops' | 'destroy_infra';
  progress: number;
  status: 'active' | 'completed';
  createdTick: number;
}

export interface InfectionExposure {
  npcId: string;
  fieldId?: string;
  source: 'field_work' | 'infected_grain' | 'undead_contact';
  exposureLevel: number; // 0..1
  incubationTicksRemaining: number;
  exposedTick: number;
  detected: boolean;
  converted: boolean;
  originalSpecies: SpeciesId;
  originalName: string;
}

export interface InfectionResistance {
  npcId: string;
  baseResistance: number; // 0..1
  knowledgeBonus: number;
  hygieneBonus: number;
}

export interface FieldInfection {
  fieldId: string;
  hubId: string;
  pos: Vec2;
  stage: InfectionStage;
  intensity: number; // 0..1
  infectedGrainRatio: number; // 0..1
  spawnedUndeadIds: string[];
  spawnCooldownTicks: number;
  maxSpawnsPerField: number;
  knownByFactionIds: string[];
  knownByLivingHubIds: string[];
  sources: InfectionSource[];
  history: FieldContaminationEvent[];
  lastActivityTick: number;
  quarantined: boolean;
  grainBanned: boolean;
}

export type InfectedField = FieldInfection;

// ============================================================================
// 2. BUILDING LIFECYCLE, DECAY, MAINTENANCE & DEMOLITION (§14–§17, §24–§29)
// ============================================================================

export type BuildingLifecycleStatus =
  | 'new'
  | 'operational'
  | 'worn'
  | 'damaged'
  | 'severely_damaged'
  | 'abandoned'
  | 'structurally_unsafe'
  | 'ruined'
  | 'collapsed';

export interface BuildingMaintenance {
  lastMaintenanceTick: number;
  maintainedByNpcId?: string;
  maintenanceCount: number;
  toolsUsed: number;
  materialsSpent: Partial<Record<EconomyResourceId, number>>;
}

export interface BuildingDecay {
  weatherExposure: number; // 0..1
  usageIntensity: number; // 0..1
  abandonmentDuration: number; // ticks without user/maintainer
  decayRate: number; // integrity loss per decay step
  remainingLifetime: number; // estimated steps
}

export interface BuildingState {
  projectId: string;
  hubId: string;
  buildingType: string;
  speciesStyle: SpeciesId;
  constructionQuality: number; // 0.4..1.3
  structuralIntegrity: number; // 0..1
  materialDurability: number; // 0.5..1.5
  status: BuildingLifecycleStatus;
  maintenance: BuildingMaintenance;
  decay: BuildingDecay;
  infected: boolean;
  repurposedAs?: string;
  salvageRecovered?: Partial<Record<EconomyResourceId, number>>;
}

export interface FactionInfraProfile {
  species: SpeciesId;
  durabilityMult: number;
  decayRateMult: number;
  maintenanceAffinity: number;
  demolitionSalvageMult: number;
  prefersTemporary: boolean;
  canRemoteInteract: boolean;
  usesAgriculture: boolean;
  descriptionRu: string;
}

export const FACTION_INFRA_PROFILES: Record<SpeciesId, FactionInfraProfile> = {
  human: {
    species: 'human',
    durabilityMult: 1.0,
    decayRateMult: 1.0,
    maintenanceAffinity: 0.72,
    demolitionSalvageMult: 0.45,
    prefersTemporary: false,
    canRemoteInteract: false,
    usesAgriculture: true,
    descriptionRu: 'Разнообразные поселения, сельское хозяйство, ремонт и перестройка чужих зданий.',
  },
  orc: {
    species: 'orc',
    durabilityMult: 0.78,
    decayRateMult: 1.28,
    maintenanceAffinity: 0.34,
    demolitionSalvageMult: 0.65,
    prefersTemporary: true,
    canRemoteInteract: false,
    usesAgriculture: true,
    descriptionRu: 'Быстрые лагеря и укрепления, разборка захваченных зданий на ресурсы, слабый уход.',
  },
  undead: {
    species: 'undead',
    durabilityMult: 1.12,
    decayRateMult: 0.65,
    maintenanceAffinity: 0.52,
    demolitionSalvageMult: 0.25,
    prefersTemporary: false,
    canRemoteInteract: false,
    usesAgriculture: false,
    descriptionRu: 'Нет собственного земледелия: заражение чужих полей, курганы и захват инфраструктуры.',
  },
  elf: {
    species: 'elf',
    durabilityMult: 1.32,
    decayRateMult: 0.62,
    maintenanceAffinity: 0.88,
    demolitionSalvageMult: 0.40,
    prefersTemporary: false,
    canRemoteInteract: true,
    usesAgriculture: true,
    descriptionRu: 'Долговечные сооружения, башни наблюдения и ограниченное дистанционное воздействие.',
  },
};

// ============================================================================
// 3. ELVEN REMOTE INTERACTION (§22–§23)
// ============================================================================

export type ElvenRemoteActionKind =
  | 'move_resource'
  | 'operate_building'
  | 'harvest_field'
  | 'build_step'
  | 'cleanse_remote';

export interface ElvenRemoteInteraction {
  id: string;
  actorId: string;
  kind: ElvenRemoteActionKind;
  targetPos: Vec2;
  targetId: string;
  distance: number;
  mass: number;
  focusCost: number;
  energyCost: number;
  tick: number;
  succeeded: boolean;
  reason: string;
}

export const ELVEN_REMOTE_LIMITS = {
  maxRange: 145, // strictly local, NOT whole-map teleport!
  maxMassPerCast: 12,
  minFocus: 0.25,
  focusCost: 0.14,
  energyCost: 0.06,
};

// ============================================================================
// 4. TERRITORIAL PATROLS, MESSENGERS & CRISIS COUNCIL (§30–§34)
// ============================================================================

export interface Patrol {
  id: string;
  hubId: string;
  factionId: string;
  memberIds: string[];
  leaderId: string;
  waypoints: Vec2[];
  currentWaypointIdx: number;
  status: 'active' | 'engaging' | 'returning' | 'disbanded';
  authoritySource: 'commander' | 'ruler_order' | 'self_organized';
  lastReportTick: number;
  createdTick: number;
}

export type ThreatReaction =
  | 'observe'
  | 'approach'
  | 'hail'
  | 'demand_halt'
  | 'warn'
  | 'escort'
  | 'detain'
  | 'retreat'
  | 'attack'
  | 'send_messenger'
  | 'stalk';

export interface ThreatObservation {
  id: string;
  tick: number;
  observerId: string;
  patrolId?: string;
  hubId: string;
  strangerIds: string[];
  pos: Vec2;
  distance: number;
  visibility: number;
  perceivedThreat: number; // 0..1
  knownFactionId?: string;
  reaction: ThreatReaction;
  reason: string;
}

export interface MessengerTask {
  id: string;
  messengerId: string;
  fromPatrolId?: string;
  originPos: Vec2;
  targetHubId: string;
  payload: {
    observationId: string;
    threatLevel: number;
    strangerCount: number;
    pos: Vec2;
    summary: string;
  };
  status: 'traveling' | 'delivered' | 'intercepted' | 'delayed' | 'failed';
  startedTick: number;
  deliveredTick?: number;
  errorDistortion?: string;
}

export type CrisisOptionKind =
  | 'send_warriors'
  | 'reinforce_patrol'
  | 'rally_militia'
  | 'warn_population'
  | 'shelter_peasants'
  | 'close_gates'
  | 'evacuate'
  | 'prepare_defense'
  | 'request_aid'
  | 'send_negotiators'
  | 'observe'
  | 'ambush'
  | 'retreat'
  | 'ignore'
  | 'negotiate';

export interface CrisisResponse {
  id: string;
  hubId: string;
  tick: number;
  messengerTaskId: string;
  threatLevel: number;
  proposedOptions: Array<{ advisorId: string; option: CrisisOptionKind; confidence: number; reason: string }>;
  chosenOption: CrisisOptionKind;
  assignedNpcIds: string[];
  status: 'deliberating' | 'executing' | 'completed' | 'aborted';
  summary: string;
}

// ============================================================================
// 5. DISTRIBUTED EMERGENT CONFLICT (§35–§46 — NO GLOBAL BATTLE ENTITY!)
// ============================================================================

export type ConflictIntentKind =
  | 'attack'
  | 'threaten'
  | 'hold_distance'
  | 'defend'
  | 'retreat'
  | 'flee'
  | 'negotiate'
  | 'call_backup'
  | 'protect_ally'
  | 'hide'
  | 'observe'
  | 'wait_allies';

export interface LocalConflictIntent {
  npcId: string;
  tick: number;
  targetId?: string;
  intent: ConflictIntentKind;
  confidence: number;
  perceivedAllies: string[];
  perceivedEnemies: string[];
  saw: string;
  heard: string;
  dangerReason: string;
  consideredActions: ConflictIntentKind[];
  communicatedTo: string[];
  reactionsFromOthers: string[];
  escalationLevel: 'tension' | 'verbal' | 'threat' | 'brawl' | 'organized_aggression';
}

export interface CombatInteraction {
  id: string;
  tick: number;
  actorId: string;
  targetId: string;
  intent: ConflictIntentKind;
  pos: Vec2;
  outcome: 'engaged' | 'retreated' | 'deescalated' | 'backup_called' | 'blocked';
  note: string;
}

export interface EmergentGroupResponse {
  id: string;
  tick: number;
  initiatorId: string;
  originPos: Vec2;
  joinedAttackIds: string[];
  retreatedIds: string[];
  fledIds: string[];
  negotiatingIds: string[];
  intervenedPeaceIds: string[];
  calledBackupIds: string[];
  summary: string;
}

// ============================================================================
// 6. ROOT STATE & INITIALIZATION
// ============================================================================

export interface WorldAutonomyTelemetry {
  fieldsInfectedTotal: number;
  fieldsCleansedTotal: number;
  fieldsBurnedTotal: number;
  grainBatchesContaminated: number;
  livingExposedCount: number;
  livingConvertedToUndead: number;
  undeadSpawnedFromFields: number;
  buildingsDecayedToRuins: number;
  buildingsMaintainedCount: number;
  buildingsDemolishedCount: number;
  elvenRemoteActionsCount: number;
  elvenRemoteRejectedCount: number;
  patrolsDispatched: number;
  threatsObserved: number;
  messengersSent: number;
  messengersDelivered: number;
  messengersIntercepted: number;
  crisisResponsesCount: number;
  conflictIntentsEvaluated: number;
  emergentDeescalations: number;
  emergentRetreats: number;
  emergentGroupClashes: number;
  nonCausalBuildingsCreated: number; // TARGET: 0!
}

export interface WorldAutonomyState {
  initialized: boolean;
  fieldInfections: Record<string, FieldInfection>;
  infectedGrain: InfectedGrain[];
  exposures: Record<string, InfectionExposure>;
  spreadTasks: InfectionSpreadTask[];
  containmentTasks: FieldContainmentTask[];
  cleansingTasks: FieldCleansingTask[];
  buildingStates: Record<string, BuildingState>;
  elvenRemoteLog: ElvenRemoteInteraction[];
  patrols: Patrol[];
  observations: ThreatObservation[];
  messengers: MessengerTask[];
  crisisResponses: CrisisResponse[];
  conflictIntents: Record<string, LocalConflictIntent>;
  combatInteractions: CombatInteraction[];
  groupResponses: EmergentGroupResponse[];
  worldActions: WorldAction[];
  resourceTransfers: ResourceTransfer[];
  productionActions: ProductionAction[];
  telemetry: WorldAutonomyTelemetry;
  lastDecayTick: number;
  lastPatrolTick: number;
  maxGlobalFieldSpawns: number;
}

function makeEmptyTelemetry(): WorldAutonomyTelemetry {
  return {
    fieldsInfectedTotal: 0,
    fieldsCleansedTotal: 0,
    fieldsBurnedTotal: 0,
    grainBatchesContaminated: 0,
    livingExposedCount: 0,
    livingConvertedToUndead: 0,
    undeadSpawnedFromFields: 0,
    buildingsDecayedToRuins: 0,
    buildingsMaintainedCount: 0,
    buildingsDemolishedCount: 0,
    elvenRemoteActionsCount: 0,
    elvenRemoteRejectedCount: 0,
    patrolsDispatched: 0,
    threatsObserved: 0,
    messengersSent: 0,
    messengersDelivered: 0,
    messengersIntercepted: 0,
    crisisResponsesCount: 0,
    conflictIntentsEvaluated: 0,
    emergentDeescalations: 0,
    emergentRetreats: 0,
    emergentGroupClashes: 0,
    nonCausalBuildingsCreated: 0,
  };
}

export function ensureWorldAutonomyState(state: WorldState): WorldAutonomyState {
  const raw = (state as unknown as { worldAutonomy?: WorldAutonomyState }).worldAutonomy;
  if (raw && raw.initialized) return raw;
  const wa: WorldAutonomyState = {
    initialized: true,
    fieldInfections: {},
    infectedGrain: [],
    exposures: {},
    spreadTasks: [],
    containmentTasks: [],
    cleansingTasks: [],
    buildingStates: {},
    elvenRemoteLog: [],
    patrols: [],
    observations: [],
    messengers: [],
    crisisResponses: [],
    conflictIntents: {},
    combatInteractions: [],
    groupResponses: [],
    worldActions: [],
    resourceTransfers: [],
    productionActions: [],
    telemetry: makeEmptyTelemetry(),
    lastDecayTick: state.tick,
    lastPatrolTick: state.tick,
    maxGlobalFieldSpawns: 24,
  };
  (state as unknown as { worldAutonomy?: WorldAutonomyState }).worldAutonomy = wa;
  syncFieldInfectionEntries(state, wa);
  syncBuildingStatesFromProjects(state, wa);
  return wa;
}

export function isAutoBuildingEnabled(state: WorldState): boolean {
  return Boolean((state.ablation as unknown as { autoBuildingEnabled?: boolean })?.autoBuildingEnabled);
}

// ============================================================================
// 7. UNDEAD FIELD INFECTION IMPLEMENTATION
// ============================================================================

function getPhysicalFields(state: WorldState): Field[] {
  return (state.physicalEconomy?.fields ?? []) as Field[];
}

export function syncFieldInfectionEntries(state: WorldState, wa: WorldAutonomyState): void {
  const fields = getPhysicalFields(state);
  for (const f of fields) {
    if (!wa.fieldInfections[f.id]) {
      wa.fieldInfections[f.id] = {
        fieldId: f.id,
        hubId: f.hubId,
        pos: { ...f.pos },
        stage: 'clean',
        intensity: 0,
        infectedGrainRatio: 0,
        spawnedUndeadIds: [],
        spawnCooldownTicks: 0,
        maxSpawnsPerField: 4,
        knownByFactionIds: [],
        knownByLivingHubIds: [f.hubId],
        sources: [],
        history: [],
        lastActivityTick: state.tick,
        quarantined: false,
        grainBanned: false,
      };
    }
  }
}

export function undeadDiscoverField(state: WorldState, undead: Subject, fieldId: string): boolean {
  const wa = ensureWorldAutonomyState(state);
  syncFieldInfectionEntries(state, wa);
  const fi = wa.fieldInfections[fieldId];
  if (!fi) return false;
  const fId = undead.factionId ?? 'undead';
  if (!fi.knownByFactionIds.includes(fId)) fi.knownByFactionIds.push(fId);
  if (fi.stage === 'clean') {
    transitionFieldStage(state, wa, fi, 'exposed', undead.id, `${undead.name} обнаружил поле`);
  }
  return true;
}

function transitionFieldStage(
  state: WorldState,
  wa: WorldAutonomyState,
  fi: FieldInfection,
  toStage: InfectionStage,
  actorId: string | undefined,
  reason: string,
): void {
  if (fi.stage === toStage) return;
  const fromStage = fi.stage;
  fi.stage = toStage;
  fi.lastActivityTick = state.tick;
  fi.history.push({
    id: `fev-${state.nextId++}`,
    tick: state.tick,
    fieldId: fi.fieldId,
    actorId,
    fromStage,
    toStage,
    reason,
  });
  if (fi.history.length > 40) fi.history.shift();
}

export function infectFieldByUndead(
  state: WorldState,
  undead: Subject,
  fieldId: string,
  potency = 0.45,
): { ok: boolean; stage: InfectionStage; reason: string } {
  const sp = undead.species ?? undead.biology?.species ?? 'human';
  if (sp !== 'undead') return { ok: false, stage: 'clean', reason: 'только нежить заражает поля' };
  const wa = ensureWorldAutonomyState(state);
  syncFieldInfectionEntries(state, wa);
  const fi = wa.fieldInfections[fieldId];
  if (!fi) return { ok: false, stage: 'clean', reason: 'поле не найдено' };

  const d = dist2(undead.pos, fi.pos);
  if (d > 48) {
    // Queue physical spread task instead of magically infecting across the map!
    if (!wa.spreadTasks.some((t) => t.undeadNpcId === undead.id && t.targetFieldId === fieldId && t.status === 'traveling')) {
      wa.spreadTasks.push({
        id: `ispr-${state.nextId++}`,
        undeadNpcId: undead.id,
        targetFieldId: fieldId,
        status: 'traveling',
        createdTick: state.tick,
      });
      requestNpcDirective(state, undead, {
        proposerModule: 'worldAutonomy:fieldInfection',
        actionKind: 'observe',
        intentCategory: 'combat',
        targetId: fieldId,
        targetPos: { ...fi.pos },
        priority: 0.78,
        expectedOutcome: 0.72,
        risk: 0.28,
        reasonRu: 'заражение поля нежитью',
        forceOnCrisisReflex: true,
      });
    }
    return { ok: false, stage: fi.stage, reason: 'нежить направлена к полю (далеко для мгновенного заражения)' };
  }

  const wasClean = fi.stage === 'clean' || fi.stage === 'exposed' || fi.stage === 'cleansed';
  fi.intensity = clamp01(fi.intensity + potency);
  fi.infectedGrainRatio = clamp01(fi.infectedGrainRatio + potency * 0.65);
  fi.sources.push({
    id: `isrc-${state.nextId++}`,
    fieldId,
    pos: { ...fi.pos },
    plantedByNpcId: undead.id,
    plantedTick: state.tick,
    potency,
    active: true,
  });
  const nextStage: InfectionStage =
    fi.intensity >= 0.85
      ? 'overrun'
      : fi.intensity >= 0.62
        ? 'heavily_infected'
        : fi.intensity >= 0.36
          ? 'actively_spreading'
          : 'contaminated';
  transitionFieldStage(state, wa, fi, nextStage, undead.id, `${undead.name} заразил почву и посевы`);
  if (wasClean) wa.telemetry.fieldsInfectedTotal += 1;

  // Contaminate a real batch of hub grain if grain sits in the field's hub storage!
  const hub = state.hubs.find((h) => h.id === fi.hubId);
  if (hub && hub.stores.grain >= 1) {
    const batch = Math.min(hub.stores.grain, Number((2 + fi.intensity * 4).toFixed(1)));
    wa.infectedGrain.push({
      hubId: hub.id,
      sourceFieldId: fieldId,
      amount: batch,
      contaminationRatio: fi.infectedGrainRatio,
      recordedTick: state.tick,
    });
    wa.telemetry.grainBatchesContaminated += 1;
  }

  return { ok: true, stage: fi.stage, reason: `поле заражено (${fi.stage}, ${Math.round(fi.intensity * 100)}%)` };
}

export function exposeLivingNpcToInfection(
  state: WorldState,
  npc: Subject,
  source: InfectionExposure['source'],
  intensity: number,
  fieldId?: string,
): { exposed: boolean; convertedNow: boolean; exposure?: InfectionExposure } {
  const sp = npc.species ?? npc.biology?.species ?? 'human';
  if (sp === 'undead' || !npc.alive) return { exposed: false, convertedNow: false };
  const wa = ensureWorldAutonomyState(state);

  const resist = clamp01(0.28 + (npc.energy * 0.25) + (npc.rzx?.prefrontal?.focus ?? 0.4) * 0.12);
  const effectiveChance = clamp01(intensity * (1 - resist * 0.65));
  const roll = detRand(state.seed + state.tick * 13 + hashString(npc.id));
  if (roll > effectiveChance && !wa.exposures[npc.id]) {
    return { exposed: false, convertedNow: false };
  }

  let exp = wa.exposures[npc.id];
  if (!exp) {
    exp = {
      npcId: npc.id,
      fieldId,
      source,
      exposureLevel: clamp01(intensity * 0.6),
      incubationTicksRemaining: Math.max(12, Math.round(40 * (1 - intensity * 0.5))),
      exposedTick: state.tick,
      detected: false,
      converted: false,
      originalSpecies: sp,
      originalName: npc.name,
    };
    wa.exposures[npc.id] = exp;
    wa.telemetry.livingExposedCount += 1;
  } else {
    exp.exposureLevel = clamp01(exp.exposureLevel + intensity * 0.35);
    exp.incubationTicksRemaining = Math.max(1, exp.incubationTicksRemaining - 4);
  }
  return { exposed: true, convertedNow: false, exposure: exp };
}

export function convertExposedNpcToUndead(state: WorldState, npc: Subject, exp: InfectionExposure): boolean {
  if (!npc.alive || exp.converted) return false;
  const wa = ensureWorldAutonomyState(state);
  exp.converted = true;
  // Preserve identity, ID, name & memories — only biology transitions!
  npc.species = 'undead';
  if (npc.biology) {
    npc.biology.species = 'undead';
    npc.biology.hp = Math.round(npc.integrity * 94);
    npc.biology.maxHp = 94;
  }
  npc.energy = 1.0;
  npc.hydration = 1.0;
  npc.fatigue = 0.0;
  encodeMemory(
    npc,
    {
      tick: state.tick,
      channel: 'episodic',
      summary: `Обращён заражением (${exp.source}) из «${exp.originalSpecies}» в нежить.`,
      sourceId: npc.id,
      hopCount: 0,
      confidence: 1,
      emotionalCharge: -0.9,
      salience: 1.0,
      location: { ...npc.pos },
      mutated: false,
    },
    state.ablation?.memoryEnabled !== false,
    () => `mem-conv-${state.nextId++}`,
  );
  wa.telemetry.livingConvertedToUndead += 1;
  return true;
}

export function performLivingFieldReaction(
  state: WorldState,
  actor: Subject,
  fieldId: string,
  action: 'detect' | 'ban_grain' | 'isolate' | 'cleanse' | 'burn_crops',
): { ok: boolean; stage: InfectionStage; summary: string } {
  const wa = ensureWorldAutonomyState(state);
  const fi = wa.fieldInfections[fieldId];
  if (!fi) return { ok: false, stage: 'clean', summary: 'поле не найдено' };

  if (action === 'detect') {
    if (!fi.knownByLivingHubIds.includes(actor.homeHubId)) fi.knownByLivingHubIds.push(actor.homeHubId);
    if (fi.stage === 'exposed') transitionFieldStage(state, wa, fi, 'suspected', actor.id, `${actor.name} заподозрил заражение`);
    return { ok: true, stage: fi.stage, summary: `${actor.name} осмотрел поле (${fi.stage})` };
  }
  if (action === 'ban_grain') {
    fi.grainBanned = true;
    wa.infectedGrain = wa.infectedGrain.filter((g) => g.sourceFieldId !== fieldId);
    return { ok: true, stage: fi.stage, summary: `${actor.name} запретил заражённое зерно` };
  }
  if (action === 'isolate') {
    fi.quarantined = true;
    transitionFieldStage(state, wa, fi, 'contained', actor.id, `${actor.name} изолировал поле`);
    wa.containmentTasks.push({
      id: `icont-${state.nextId++}`,
      hubId: actor.homeHubId,
      fieldId,
      assignedNpcIds: [actor.id],
      kind: 'isolate',
      status: 'active',
      createdTick: state.tick,
    });
    return { ok: true, stage: fi.stage, summary: `${actor.name} установил карантин на поле` };
  }
  if (action === 'cleanse') {
    fi.intensity = clamp01(fi.intensity - 0.55);
    fi.infectedGrainRatio = clamp01(fi.infectedGrainRatio - 0.65);
    if (fi.intensity <= 0.12) {
      fi.sources.forEach((s) => { s.active = false; });
      fi.quarantined = false;
      transitionFieldStage(state, wa, fi, 'cleansed', actor.id, `${actor.name} очистил поле`);
      wa.telemetry.fieldsCleansedTotal += 1;
    }
    return { ok: true, stage: fi.stage, summary: `${actor.name} провёл очистку (интенсивность ${Math.round(fi.intensity * 100)}%)` };
  }
  // burn_crops: stops spread completely and removes active sources
  fi.intensity = 0;
  fi.infectedGrainRatio = 0;
  fi.sources.forEach((s) => { s.active = false; });
  fi.quarantined = false;
  fi.grainBanned = true;
  wa.infectedGrain = wa.infectedGrain.filter((g) => g.sourceFieldId !== fieldId);
  transitionFieldStage(state, wa, fi, 'abandoned', actor.id, `${actor.name} сжёг заражённые посевы`);
  wa.telemetry.fieldsBurnedTotal += 1;
  return { ok: true, stage: fi.stage, summary: `${actor.name} уничтожил заражённые посевы` };
}

function stepFieldInfections(state: WorldState, wa: WorldAutonomyState): void {
  syncFieldInfectionEntries(state, wa);
  const allFields = Object.values(wa.fieldInfections);
  const totalFieldSpawns = allFields.reduce((a, f) => a + f.spawnedUndeadIds.length, 0);
  const undeadFactionFallback = state.factions.find((f) => f.primarySpecies === 'undead')?.id ?? 'undead';

  // Autonomous undead field discovery & physical expedition dispatch
  const activeSpreadCount = wa.spreadTasks.filter((t) => t.status === 'traveling').length;
  if (activeSpreadCount < 6 && allFields.length > 0 && state.tick % 12 === 0) {
    const busyIds = new Set(wa.spreadTasks.filter((t) => t.status === 'traveling').map((t) => t.undeadNpcId));
    const freeUndead = state.subjects.filter((s) => {
      if (!s.alive || (s.species ?? s.biology?.species) !== 'undead' || busyIds.has(s.id)) return false;
      const controlled = state.undeadControlBonds?.some(
        (b) =>
          b.undeadId === s.id &&
          (b.stage === 'bond_formed' || b.stage === 'partial_obedience' || b.stage === 'stable_control' || b.stage === 'group_control'),
      );
      return !controlled;
    });
    for (const undead of freeUndead.slice(0, 4)) {
      const target = allFields
        .filter((f) => (f.stage === 'clean' || f.stage === 'exposed' || f.stage === 'suspected' || f.stage === 'cleansed') && dist2(undead.pos, f.pos) <= 680)
        .sort((a, b) => dist2(a.pos, undead.pos) - dist2(b.pos, undead.pos))[0];
      if (!target) continue;
      undeadDiscoverField(state, undead, target.fieldId);
      wa.spreadTasks.push({
        id: `ispr-${state.nextId++}`,
        undeadNpcId: undead.id,
        targetFieldId: target.fieldId,
        status: 'traveling',
        createdTick: state.tick,
      });
      requestNpcDirective(state, undead, {
        proposerModule: 'worldAutonomy:fieldSpread',
        actionKind: 'observe',
        intentCategory: 'combat',
        targetId: target.fieldId,
        targetPos: { ...target.pos },
        priority: 0.78,
        expectedOutcome: 0.72,
        risk: 0.25,
        reasonRu: 'поход нежити к полю для заражения',
        forceOnCrisisReflex: true,
      });
      if (wa.spreadTasks.filter((t) => t.status === 'traveling').length >= 6) break;
    }
  }

  // Advance physical undead spread tasks
  for (const task of wa.spreadTasks) {
    if (task.status !== 'traveling') continue;
    const undead = state.subjects.find((s) => s.id === task.undeadNpcId && s.alive);
    const fi = wa.fieldInfections[task.targetFieldId];
    if (!undead || !fi) {
      task.status = 'aborted';
      continue;
    }
    updateActiveExecutionTarget(undead, { ...fi.pos }, fi.fieldId);
    if (dist2(undead.pos, fi.pos) <= 48) {
      infectFieldByUndead(state, undead, fi.fieldId, 0.42);
      task.status = 'completed';
    }
  }
  if (wa.spreadTasks.length > 60) {
    wa.spreadTasks = wa.spreadTasks.filter((t) => t.status === 'traveling').concat(wa.spreadTasks.filter((t) => t.status !== 'traveling').slice(-20));
  }

  // Living NPC exposure near active infected fields + autonomous living faction reactions
  const activeInfected = allFields.filter(
    (f) => f.stage === 'contaminated' || f.stage === 'actively_spreading' || f.stage === 'heavily_infected' || f.stage === 'overrun',
  );
  if (activeInfected.length > 0 && state.tick % 6 === 0) {
    const living = state.subjects.filter((s) => s.alive && (s.species ?? s.biology?.species ?? 'human') !== 'undead');
    for (const fi of activeInfected) {
      for (const npc of living) {
        const d = dist2(npc.pos, fi.pos);
        if (d <= 42 && !fi.quarantined && !wa.exposures[npc.id]) {
          exposeLivingNpcToInfection(state, npc, 'field_work', fi.intensity * 0.45, fi.fieldId);
        }
        if (d <= 90) {
          if (!fi.knownByLivingHubIds.includes(npc.homeHubId)) {
            performLivingFieldReaction(state, npc, fi.fieldId, 'detect');
          } else if (state.tick - fi.lastActivityTick >= 36) {
            if (fi.stage === 'overrun' && fi.quarantined) {
              performLivingFieldReaction(state, npc, fi.fieldId, 'burn_crops');
            } else if (fi.infectedGrainRatio >= 0.35 && !fi.grainBanned) {
              performLivingFieldReaction(state, npc, fi.fieldId, 'ban_grain');
            } else if (fi.intensity >= 0.42 && !fi.quarantined) {
              performLivingFieldReaction(state, npc, fi.fieldId, 'isolate');
            } else if (fi.intensity >= 0.25 && npc.rzx?.prefrontal?.focus >= 0.45) {
              performLivingFieldReaction(state, npc, fi.fieldId, 'cleanse');
            }
          }
          break;
        }
      }
    }
  }

  // Advance living exposures (incubation -> conversion!)
  for (const exp of Object.values(wa.exposures)) {
    if (exp.converted) continue;
    const npc = state.subjects.find((s) => s.id === exp.npcId && s.alive);
    if (!npc) continue;
    exp.incubationTicksRemaining -= 1;
    if (exp.incubationTicksRemaining <= 0) {
      const resist = clamp01(0.22 + npc.energy * 0.25);
      if (exp.exposureLevel >= resist * 0.9) {
        convertExposedNpcToUndead(state, npc, exp);
      } else {
        // Survived mild exposure
        exp.exposureLevel = 0;
        exp.incubationTicksRemaining = 9999;
      }
    }
  }

  // Bounded field growth & rare undead spawn (capped per field AND globally!)
  for (const fi of allFields) {
    if (fi.stage === 'clean' || fi.stage === 'cleansed' || fi.stage === 'abandoned' || fi.stage === 'contained') continue;
    if (fi.sources.some((s) => s.active)) {
      fi.intensity = clamp01(fi.intensity + 0.008);
      fi.infectedGrainRatio = clamp01(fi.infectedGrainRatio + 0.005);
    }
    if (fi.intensity >= 0.85 && fi.stage !== 'overrun') {
      transitionFieldStage(state, wa, fi, 'overrun', undefined, 'заражение полностью охватило поле');
      fi.spawnCooldownTicks = Math.max(fi.spawnCooldownTicks, 60);
    } else if (fi.intensity >= 0.62 && fi.stage === 'actively_spreading') {
      transitionFieldStage(state, wa, fi, 'heavily_infected', undefined, 'заражение усилилось');
      fi.spawnCooldownTicks = Math.max(fi.spawnCooldownTicks, 60);
    }

    if (fi.spawnCooldownTicks > 0) {
      fi.spawnCooldownTicks -= 1;
    } else if (
      (fi.stage === 'heavily_infected' || fi.stage === 'overrun') &&
      fi.spawnedUndeadIds.length < fi.maxSpawnsPerField &&
      totalFieldSpawns < wa.maxGlobalFieldSpawns &&
      state.subjects.length < 180
    ) {
      // Spawn 1 bounded undead entity physically at the infected field (full identity & RZX!)
      const template = state.subjects.find((s) => (s.species ?? 'human') === 'undead') ?? state.subjects[0];
      if (template) {
        const id = `subj-u-${state.nextId++}`;
        const spawned: Subject = {
          ...template,
          id,
          name: `Восставший поля #${fi.spawnedUndeadIds.length + 1}`,
          homeHubId: fi.hubId,
          factionId: fi.knownByFactionIds.find((fid) => state.factions.some((f) => f.id === fid && f.primarySpecies === 'undead')) ?? undeadFactionFallback,
          species: 'undead',
          alive: true,
          integrity: 1,
          energy: 1,
          hydration: 1,
          fatigue: 0,
          aggression: 0.86,
          pos: { x: fi.pos.x + (detRand(state.seed + state.nextId) - 0.5) * 8, z: fi.pos.z + (detRand(state.seed + state.nextId + 7) - 0.5) * 8 },
          vel: { x: 0, z: 0 },
          targetPos: { ...fi.pos },
          pack: { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 },
          memories: [],
          relations: {},
          carriedMessageIds: [],
          expeditionId: undefined,
        };
        if (spawned.biology) {
          spawned.biology = { ...spawned.biology, species: 'undead', hp: 94, maxHp: 94 };
        }
        state.subjects.push(spawned);
        fi.spawnedUndeadIds.push(id);
        fi.spawnCooldownTicks = 120;
        wa.telemetry.undeadSpawnedFromFields += 1;
      }
    }
  }
}

// ============================================================================
// 8. BUILDING LIFECYCLE, DECAY, MAINTENANCE & DEMOLITION
// ============================================================================

export function syncBuildingStatesFromProjects(state: WorldState, wa: WorldAutonomyState): void {
  const se = getSettlementEconomy(state);
  for (const proj of se.projects) {
    if (proj.status !== 'operational' && proj.status !== 'completed' && proj.status !== 'ruined') continue;
    if (!wa.buildingStates[proj.projectId]) {
      const hub = state.hubs.find((h) => h.id === proj.hubId);
      const sp: SpeciesId = hub?.foundingSpecies ?? 'human';
      const prof = FACTION_INFRA_PROFILES[sp];
      wa.buildingStates[proj.projectId] = {
        projectId: proj.projectId,
        hubId: proj.hubId,
        buildingType: proj.buildingType,
        speciesStyle: sp,
        constructionQuality: 0.9,
        structuralIntegrity: proj.status === 'ruined' ? 0 : (proj.condition ?? 1),
        materialDurability: prof.durabilityMult,
        status: proj.status === 'ruined' ? 'ruined' : 'new',
        maintenance: {
          lastMaintenanceTick: state.tick,
          maintenanceCount: 0,
          toolsUsed: 0,
          materialsSpent: {},
        },
        decay: {
          weatherExposure: state.weather === 'rain' || state.weather === 'snow' ? 0.75 : 0.35,
          usageIntensity: 0.5,
          abandonmentDuration: 0,
          decayRate: Number((0.012 * prof.decayRateMult).toFixed(4)),
          remainingLifetime: 90,
        },
        infected: false,
      };
    }
  }
}

function classifyBuildingStatus(integrity: number, abandonmentDuration: number): BuildingLifecycleStatus {
  if (integrity <= 0.02) return 'collapsed';
  if (integrity <= 0.18) return 'ruined';
  if (integrity <= 0.32) return 'structurally_unsafe';
  if (abandonmentDuration > 180 && integrity < 0.72) return 'abandoned';
  if (integrity <= 0.48) return 'severely_damaged';
  if (integrity <= 0.68) return 'damaged';
  if (integrity <= 0.86) return 'worn';
  return integrity >= 0.95 ? 'new' : 'operational';
}

export function stepBuildingDecay(state: WorldState, wa: WorldAutonomyState, forceStep = false): void {
  syncBuildingStatesFromProjects(state, wa);
  if (!forceStep && state.tick - wa.lastDecayTick < 24) return;
  wa.lastDecayTick = state.tick;
  const se = getSettlementEconomy(state);
  const weatherMult = state.weather === 'rain' || state.weather === 'snow' ? 1.45 : state.weather === 'heavy-fog' ? 1.15 : 1.0;

  for (const bs of Object.values(wa.buildingStates)) {
    if (bs.status === 'collapsed' || bs.status === 'ruined') continue;
    const livingUsers = state.subjects.filter((s) => s.alive && s.homeHubId === bs.hubId).length;
    const abandoned = livingUsers === 0;
    bs.decay.abandonmentDuration = abandoned ? bs.decay.abandonmentDuration + 24 : Math.max(0, bs.decay.abandonmentDuration - 6);
    bs.decay.usageIntensity = abandoned ? 0 : Math.min(1, livingUsers / 10);
    bs.decay.weatherExposure = weatherMult * 0.4;

    const prof = FACTION_INFRA_PROFILES[bs.speciesStyle];
    // Unused / unmaintained buildings decay ~2.2× faster!
    const abandonmentMult = abandoned ? 2.2 : bs.decay.abandonmentDuration > 90 ? 1.6 : 1.0;
    const ageNoMaint = state.tick - bs.maintenance.lastMaintenanceTick;
    const unmaintainedMult = ageNoMaint > 180 ? 1.35 : 1.0;
    const loss = (0.012 * prof.decayRateMult * weatherMult * abandonmentMult * unmaintainedMult) / Math.max(0.5, bs.materialDurability * bs.constructionQuality);

    bs.decay.decayRate = Number(loss.toFixed(4));
    bs.structuralIntegrity = clamp01(bs.structuralIntegrity - loss);
    bs.decay.remainingLifetime = loss > 0 ? Math.round(bs.structuralIntegrity / loss) : 999;

    const prevStatus = bs.status;
    bs.status = classifyBuildingStatus(bs.structuralIntegrity, bs.decay.abandonmentDuration);
    const proj = se.projects.find((p) => p.projectId === bs.projectId);
    if (proj) {
      proj.condition = bs.structuralIntegrity;
      if (bs.status === 'ruined' || bs.status === 'collapsed') {
        proj.status = 'ruined';
        wa.telemetry.buildingsDecayedToRuins += 1;
      }
      void prevStatus;
    }
  }
}

export function repairOrMaintainBuilding(
  state: WorldState,
  actor: Subject,
  projectId: string,
): { ok: boolean; integrity: number; status: BuildingLifecycleStatus; reason: string } {
  const wa = ensureWorldAutonomyState(state);
  syncBuildingStatesFromProjects(state, wa);
  const bs = wa.buildingStates[projectId];
  const hub = bs ? state.hubs.find((h) => h.id === bs.hubId) : undefined;
  if (!bs || !hub) return { ok: false, integrity: 0, status: 'collapsed', reason: 'здание не найдено' };
  if (bs.status === 'collapsed') return { ok: false, integrity: 0, status: 'collapsed', reason: 'здание обрушилось' };
  if (hub.stores.timber < 2) return { ok: false, integrity: bs.structuralIntegrity, status: bs.status, reason: 'не хватает дерева для ремонта' };

  hub.stores.timber = Math.max(0, hub.stores.timber - 2);
  bs.structuralIntegrity = clamp01(bs.structuralIntegrity + 0.32);
  bs.maintenance.lastMaintenanceTick = state.tick;
  bs.maintenance.maintainedByNpcId = actor.id;
  bs.maintenance.maintenanceCount += 1;
  bs.maintenance.materialsSpent.timber = (bs.maintenance.materialsSpent.timber ?? 0) + 2;
  bs.decay.abandonmentDuration = 0;
  bs.status = classifyBuildingStatus(bs.structuralIntegrity, 0);
  const proj = getSettlementEconomy(state).projects.find((p) => p.projectId === projectId);
  if (proj) {
    proj.condition = bs.structuralIntegrity;
    if (proj.status === 'ruined' && bs.structuralIntegrity >= 0.4) proj.status = 'operational';
  }
  wa.telemetry.buildingsMaintainedCount += 1;
  return { ok: true, integrity: bs.structuralIntegrity, status: bs.status, reason: `отремонтировано (${Math.round(bs.structuralIntegrity * 100)}%)` };
}

export function demolishBuilding(
  state: WorldState,
  actor: Subject,
  projectId: string,
  kind: 'dismantle' | 'burn' | 'destroy_infected',
): { ok: boolean; salvageTimber: number; salvageStone: number; reason: string } {
  const wa = ensureWorldAutonomyState(state);
  syncBuildingStatesFromProjects(state, wa);
  const bs = wa.buildingStates[projectId];
  const hub = bs ? state.hubs.find((h) => h.id === bs.hubId) : undefined;
  const proj: ConstructionProject | undefined = getSettlementEconomy(state).projects.find((p) => p.projectId === projectId);
  if (!bs || !hub || !proj) return { ok: false, salvageTimber: 0, salvageStone: 0, reason: 'здание не найдено' };

  const sp = actor.species ?? actor.biology?.species ?? 'human';
  const mult = kind === 'burn' ? 0 : kind === 'destroy_infected' ? 0.15 : FACTION_INFRA_PROFILES[sp].demolitionSalvageMult;
  const def = BUILDING_CATALOG[proj.buildingType];
  const salvageTimber = Math.floor((def?.cost.timber ?? 6) * mult * Math.max(0.25, bs.structuralIntegrity));
  const salvageStone = Math.floor((def?.cost.stone ?? 2) * mult * Math.max(0.25, bs.structuralIntegrity));

  hub.stores.timber += salvageTimber;
  hub.stores.stone += salvageStone;
  bs.structuralIntegrity = 0;
  bs.status = 'collapsed';
  bs.salvageRecovered = { timber: salvageTimber, stone: salvageStone };
  proj.status = 'ruined';
  proj.condition = 0;
  wa.telemetry.buildingsDemolishedCount += 1;
  return { ok: true, salvageTimber, salvageStone, reason: `${kind}: +${salvageTimber} дер., +${salvageStone} кам.` };
}

// ============================================================================
// 9. ELVEN REMOTE INTERACTION (§22–§23)
// ============================================================================

export function executeElvenRemoteInteraction(
  state: WorldState,
  actor: Subject,
  kind: ElvenRemoteActionKind,
  targetPos: Vec2,
  targetId: string,
  mass = 4,
): ElvenRemoteInteraction {
  const wa = ensureWorldAutonomyState(state);
  const sp = actor.species ?? actor.biology?.species ?? 'human';
  const d = dist2(actor.pos, targetPos);
  const focus = actor.rzx?.prefrontal?.focus ?? 0.4;

  let succeeded = true;
  let reason = 'выполнено дистанционно';

  if (sp !== 'elf') {
    succeeded = false;
    reason = 'дистанционное воздействие доступно только эльфам';
  } else if (d > ELVEN_REMOTE_LIMITS.maxRange) {
    succeeded = false;
    reason = `вне дистанции (${Math.round(d)}м > ${ELVEN_REMOTE_LIMITS.maxRange}м)`;
  } else if (mass > ELVEN_REMOTE_LIMITS.maxMassPerCast) {
    succeeded = false;
    reason = `превышена масса (${mass} > ${ELVEN_REMOTE_LIMITS.maxMassPerCast})`;
  } else if (focus < ELVEN_REMOTE_LIMITS.minFocus) {
    succeeded = false;
    reason = 'недостаточная концентрация';
  } else if (actor.energy < ELVEN_REMOTE_LIMITS.energyCost + 0.05) {
    succeeded = false;
    reason = 'недостаточно сил';
  } else {
    actor.energy = clamp01(actor.energy - ELVEN_REMOTE_LIMITS.energyCost);
    if (actor.rzx?.prefrontal) {
      actor.rzx.prefrontal.focus = clamp01(actor.rzx.prefrontal.focus - ELVEN_REMOTE_LIMITS.focusCost);
    }
    if (kind === 'cleanse_remote') {
      performLivingFieldReaction(state, actor, targetId, 'cleanse');
    }
  }

  const rec: ElvenRemoteInteraction = {
    id: `elvr-${state.nextId++}`,
    actorId: actor.id,
    kind,
    targetPos: { ...targetPos },
    targetId,
    distance: Math.round(d),
    mass,
    focusCost: succeeded ? ELVEN_REMOTE_LIMITS.focusCost : 0,
    energyCost: succeeded ? ELVEN_REMOTE_LIMITS.energyCost : 0,
    tick: state.tick,
    succeeded,
    reason,
  };
  wa.elvenRemoteLog.push(rec);
  if (wa.elvenRemoteLog.length > 60) wa.elvenRemoteLog.shift();
  if (succeeded) wa.telemetry.elvenRemoteActionsCount += 1;
  else wa.telemetry.elvenRemoteRejectedCount += 1;
  return rec;
}

// ============================================================================
// 10. TERRITORIAL PATROLS, MESSENGERS & CRISIS COUNCIL (§30–§34)
// ============================================================================

export function createPatrol(
  state: WorldState,
  hub: SettlementHub,
  memberIds: string[],
  waypoints?: Vec2[],
  authoritySource: Patrol['authoritySource'] = 'commander',
): Patrol | null {
  const wa = ensureWorldAutonomyState(state);
  const aliveMembers = memberIds.filter((id) => state.subjects.some((s) => s.id === id && s.alive));
  if (aliveMembers.length === 0) return null;
  const route = waypoints?.length
    ? waypoints
    : [
        { x: hub.pos.x + 55, z: hub.pos.z },
        { x: hub.pos.x, z: hub.pos.z + 55 },
        { x: hub.pos.x - 55, z: hub.pos.z },
        { x: hub.pos.x, z: hub.pos.z - 55 },
      ];
  const patrol: Patrol = {
    id: `patrol-${state.nextId++}`,
    hubId: hub.id,
    factionId: hub.factionId ?? 'faction-player',
    memberIds: aliveMembers,
    leaderId: aliveMembers[0],
    waypoints: route,
    currentWaypointIdx: 0,
    status: 'active',
    authoritySource,
    lastReportTick: state.tick,
    createdTick: state.tick,
  };
  wa.patrols.push(patrol);
  wa.telemetry.patrolsDispatched += 1;
  return patrol;
}

export function dispatchPatrolMessenger(
  state: WorldState,
  patrol: Patrol,
  observation: ThreatObservation,
): MessengerTask | null {
  const wa = ensureWorldAutonomyState(state);
  const messenger = state.subjects.find((s) => s.id === patrol.memberIds[0] && s.alive);
  if (!messenger) return null;
  const task: MessengerTask = {
    id: `msg-${state.nextId++}`,
    messengerId: messenger.id,
    fromPatrolId: patrol.id,
    originPos: { ...messenger.pos },
    targetHubId: patrol.hubId,
    payload: {
      observationId: observation.id,
      threatLevel: observation.perceivedThreat,
      strangerCount: observation.strangerIds.length,
      pos: { ...observation.pos },
      summary: `Обнаружено ${observation.strangerIds.length} чужак(ов), угроза ${Math.round(observation.perceivedThreat * 100)}%`,
    },
    status: 'traveling',
    startedTick: state.tick,
  };
  const hub = state.hubs.find((h) => h.id === patrol.hubId);
  if (hub) {
    requestNpcDirective(state, messenger, {
      proposerModule: 'worldAutonomy:patrolMessenger',
      actionKind: 'deliver',
      intentCategory: 'logistics',
      targetId: hub.id,
      targetPos: { ...hub.pos },
      priority: 0.88,
      expectedOutcome: 0.78,
      risk: 0.2,
      reasonRu: 'срочное донесение об угрозе',
      interruptible: false,
      forceOnCrisisReflex: true,
    });
  }
  wa.messengers.push(task);
  wa.telemetry.messengersSent += 1;
  return task;
}

function triggerCrisisCouncil(state: WorldState, wa: WorldAutonomyState, msg: MessengerTask): CrisisResponse {
  const hub = state.hubs.find((h) => h.id === msg.targetHubId);
  // Strictly local mobilization: council can only summon residents physically near the hub, NOT expeditionaries hundreds of meters away!
  const residents = hub
    ? state.subjects.filter((s) => s.alive && s.homeHubId === hub.id && !s.expeditionId && dist2(s.pos, hub.pos) <= 95)
    : [];
  const advisors = residents.slice(0, 3);
  const proposedOptions = advisors.map((a, idx) => {
    const fear = a.rzx?.limbic?.threat ?? 0.3;
    const option: CrisisOptionKind =
      msg.payload.threatLevel >= 0.72
        ? fear > 0.6 ? 'shelter_peasants' : 'send_warriors'
        : msg.payload.threatLevel >= 0.42
          ? idx === 0 ? 'reinforce_patrol' : 'observe'
          : 'negotiate';
    return {
      advisorId: a.id,
      option,
      confidence: Number((0.5 + detRand(state.seed + state.tick + idx * 17) * 0.4).toFixed(2)),
      reason: `угроза ${Math.round(msg.payload.threatLevel * 100)}%, чужаков: ${msg.payload.strangerCount}`,
    };
  });
  const chosenOption: CrisisOptionKind = proposedOptions[0]?.option ?? 'observe';
  const warriors = residents.filter((s) => s.silhouette === 'guard' || (s.aggression ?? 0) >= 0.35);
  const civilians = residents.filter((s) => s.silhouette !== 'guard');
  const assignedNpcs =
    chosenOption === 'send_warriors' || chosenOption === 'reinforce_patrol'
      ? (warriors.length > 0 ? warriors : residents).slice(0, 3)
      : chosenOption === 'shelter_peasants'
        ? (civilians.length > 0 ? civilians : residents).slice(0, 4)
        : residents.slice(0, 2);

  // ACTUALLY execute physical council orders on NPCs (march to intercept / shelter inside keep / negotiate!)
  // Each NPC individually evaluates willingness via RZX (fear, loyalty, wounds) — never forced mindless obedience!
  const joinedIds: string[] = [];
  const refused: Array<{ npcId: string; reason: string }> = [];
  for (const npc of assignedNpcs) {
    if (chosenOption === 'send_warriors' || chosenOption === 'reinforce_patrol') {
      const spNpc = npc.species ?? 'human';
      const fear = npc.rzx?.limbic?.threat ?? 0.35;
      const loy = npc.loyalty ?? 0.65;
      const wounded = npc.integrity < 0.38;
      if (spNpc !== 'undead' && ((wounded && fear > 0.45) || (loy < 0.3 && fear > 0.55))) {
        refused.push({
          npcId: npc.id,
          reason: wounded ? `тяжёлое ранение (${Math.round(npc.integrity * 100)}%)` : `низкая лояльность (${Math.round(loy * 100)}%) и страх`,
        });
        const home = hub;
        if (home) {
          triggerEmergencyReflex(state, npc, 'worldAutonomy:crisisRefusal', 'withdraw', 'retreat', { ...home.pos }, 'отказ от боевого приказа — отход');
        }
        continue;
      }
      joinedIds.push(npc.id);
      requestNpcDirective(state, npc, {
        proposerModule: 'worldAutonomy:crisisCouncil',
        actionKind: 'patrol',
        intentCategory: 'defend',
        targetPos: { ...msg.payload.pos },
        priority: 0.86,
        expectedOutcome: 0.68,
        risk: 0.4,
        reasonRu: `перехват угрозы по решению совета (${chosenOption})`,
        forceOnCrisisReflex: true,
      });
      npc.aggression = clamp01(Math.max(npc.aggression ?? 0.3, 0.62));
      if (npc.rzx?.prefrontal) npc.rzx.prefrontal.focus = clamp01(npc.rzx.prefrontal.focus + 0.14);
      encodeMemory(
        npc,
        {
          tick: state.tick,
          channel: 'episodic',
          summary: `Совет направил на перехват угрозы (${msg.payload.strangerCount} чужаков).`,
          sourceId: hub?.id ?? npc.id,
          hopCount: 1,
          confidence: 0.9,
          emotionalCharge: -0.2,
          salience: 0.82,
          location: { ...msg.payload.pos },
          mutated: false,
        },
        state.ablation?.memoryEnabled !== false,
        () => `mem-cr-${state.nextId++}`,
      );
    } else if (chosenOption === 'shelter_peasants' && hub) {
      joinedIds.push(npc.id);
      requestNpcDirective(state, npc, {
        proposerModule: 'worldAutonomy:crisisShelter',
        actionKind: 'seek-shelter',
        intentCategory: 'shelter',
        targetId: hub.id,
        targetPos: { x: hub.pos.x, z: hub.pos.z },
        priority: 0.88,
        expectedOutcome: 0.82,
        risk: 0.12,
        reasonRu: `укрытие в «${hub.name}» по решению совета`,
        forceOnCrisisReflex: true,
      });
      ingestCognitiveSignal(
        npc,
        {
          kind: 'ThreatCue',
          tick: state.tick,
          intensity: 0.45,
          valence: -0.35,
          sourceId: hub.id,
          location: { ...hub.pos },
          summary: `Тревога совета: укрыться в «${hub.name}»`,
        },
        state.ablation?.rzxLimbicEnabled !== false,
      );
      encodeMemory(
        npc,
        {
          tick: state.tick,
          channel: 'episodic',
          summary: `Укрылся в «${hub.name}» по решению совета.`,
          sourceId: hub.id,
          hopCount: 1,
          confidence: 0.9,
          emotionalCharge: -0.35,
          salience: 0.78,
          location: { ...hub.pos },
          mutated: false,
        },
        state.ablation?.memoryEnabled !== false,
        () => `mem-sh-${state.nextId++}`,
      );
    } else if (chosenOption === 'negotiate') {
      joinedIds.push(npc.id);
      requestNpcDirective(state, npc, {
        proposerModule: 'worldAutonomy:crisisNegotiate',
        actionKind: 'converse',
        intentCategory: 'diplomatic',
        targetPos: { ...msg.payload.pos },
        priority: 0.78,
        expectedOutcome: 0.65,
        risk: 0.25,
        reasonRu: 'переговоры по решению совета',
        forceOnCrisisReflex: true,
      });
      npc.aggression = clamp01(Math.min(npc.aggression ?? 0.25, 0.22));
    }
  }

  // Connect Crisis Council defense decisions directly to causal Army mobilization:
  // Threat -> Report -> Council -> Decision -> Mobilization -> Recruitment -> Army
  let councilNote = '';
  if (
    hub &&
    (chosenOption === 'send_warriors' || chosenOption === 'reinforce_patrol') &&
    msg.payload.threatLevel >= 0.48
  ) {
    const pa = ensurePoliticsAndArmiesState(state);
    const hasArmy = pa.armies.some((a) => a.ownerHubId === hub.id && a.memberIds.length > 0);
    const loyalAvail = state.subjects.filter(
      (s) => s.alive && s.homeHubId === hub.id && !pa.npcToArmyId[s.id] && (s.loyalty ?? 0.65) >= 0.35,
    );
    const isUndeadHub = (hub.foundingSpecies ?? 'human') === 'undead';
    if (!hasArmy && loyalAvail.length >= 4 && (isUndeadHub || hub.stores.grain >= 14)) {
      const mRes = formFractionalArmy(
        state,
        hub.id,
        `Дружина «${hub.name}»`,
        [hub.id],
        0.4,
      );
      if (mRes.ok && mRes.army) {
        mRes.army.targetPos = { ...msg.payload.pos };
        councilNote = ` · созвана ${mRes.army.name} (${mRes.army.memberIds.length} бойцов)`;
      }
    }
  }

  const cr: CrisisResponse = {
    id: `crisis-${state.nextId++}`,
    hubId: msg.targetHubId,
    tick: state.tick,
    messengerTaskId: msg.id,
    threatLevel: msg.payload.threatLevel,
    proposedOptions,
    chosenOption,
    assignedNpcIds: assignedNpcs.map((s) => s.id),
    status: 'executing',
    summary: `Совет выбрал: ${chosenOption} (присоединилось ${joinedIds.length}, отказалось ${refused.length})${councilNote}`,
  };
  wa.crisisResponses.push(cr);
  if (wa.crisisResponses.length > 30) wa.crisisResponses.shift();
  wa.telemetry.crisisResponsesCount += 1;

  // Update linked DefenseIncident with council decision and real joined/refused counts
  const co = ensureCargoOwnershipState(state);
  const inc = co.defenseIncidents.find((d) => d.messengerTaskId === msg.id || (d.hubId === msg.targetHubId && d.status === 'active'));
  if (inc) {
    inc.councilId = cr.id;
    inc.chosenOption = chosenOption;
    inc.messengerOutcome = 'delivered';
    for (const a of advisors) if (!inc.informedNpcIds.includes(a.id)) inc.informedNpcIds.push(a.id);
    inc.mobilizedNpcIds = assignedNpcs.map((s) => s.id);
    for (const id of joinedIds) {
      if (!inc.joinedNpcIds.includes(id)) inc.joinedNpcIds.push(id);
      co.telemetry.defenseJoinedCount += 1;
    }
    for (const rf of refused) {
      inc.refusedNpcIds.push(rf);
      co.telemetry.defenseRefusedCount += 1;
    }
    inc.outcomeNote = cr.summary;
  }
  return cr;
}

function stepPatrolsAndMessengers(state: WorldState, wa: WorldAutonomyState): void {
  // Autonomously form up to 1 active patrol per settlement with living guards/advisors
  const activePatrolHubIds = new Set(wa.patrols.filter((p) => p.status !== 'disbanded').map((p) => p.hubId));
  if (activePatrolHubIds.size < 12) {
    for (const hub of state.hubs) {
      if (activePatrolHubIds.has(hub.id)) continue;
      const candidates = state.subjects.filter(
        (s) => s.alive && s.homeHubId === hub.id && (s.silhouette === 'guard' || s.silhouette === 'advisor') && !s.expeditionId,
      );
      if (candidates.length >= 1) {
        const patrol = createPatrol(state, hub, candidates.slice(0, 2).map((c) => c.id));
        if (patrol) activePatrolHubIds.add(hub.id);
      }
      if (activePatrolHubIds.size >= 12) break;
    }
  }

  // Move patrols physically along their waypoints & scan for strangers
  for (const p of wa.patrols) {
    if (p.status === 'disbanded') continue;
    const alive = p.memberIds.map((id) => state.subjects.find((s) => s.id === id && s.alive)).filter((x): x is Subject => Boolean(x));
    if (alive.length === 0) {
      p.status = 'disbanded';
      continue;
    }
    const wp = p.waypoints[p.currentWaypointIdx];
    const lead = alive[0];
    if (dist2(lead.pos, wp) <= 12) {
      p.currentWaypointIdx = (p.currentWaypointIdx + 1) % p.waypoints.length;
    }
    for (const m of alive) {
      if (!wa.messengers.some((mt) => mt.messengerId === m.id && mt.status === 'traveling')) {
        const hasActiveConflict = wa.conflictIntents[m.id]?.intent === 'attack' || wa.conflictIntents[m.id]?.intent === 'flee' || wa.conflictIntents[m.id]?.intent === 'retreat';
        if (!hasActiveConflict) {
          requestNpcDirective(state, m, {
            proposerModule: 'worldAutonomy:patrolRoute',
            actionKind: 'patrol',
            intentCategory: 'defend',
            targetId: p.id,
            targetPos: { ...p.waypoints[p.currentWaypointIdx] },
            priority: 0.68,
            expectedOutcome: 0.76,
            risk: 0.18,
            reasonRu: 'патрулирование границы',
            forceOnCrisisReflex: true,
          });
        }
      }
    }

    // Detect nearby strangers (NOT auto-enemy!)
    const strangers = state.subjects.filter((s) => s.alive && s.factionId !== p.factionId && dist2(s.pos, lead.pos) <= 58);
    if (strangers.length > 0 && state.tick - p.lastReportTick >= 24) {
      p.lastReportTick = state.tick;
      const threat = clamp01(strangers.length * 0.22 + (strangers[0].aggression ?? 0.3) * 0.5);
      const reaction: ThreatReaction = threat >= 0.68 ? 'send_messenger' : threat >= 0.42 ? 'hail' : 'observe';
      const obs: ThreatObservation = {
        id: `obs-${state.nextId++}`,
        tick: state.tick,
        observerId: lead.id,
        patrolId: p.id,
        hubId: p.hubId,
        strangerIds: strangers.map((s) => s.id),
        pos: { ...strangers[0].pos },
        distance: Math.round(dist2(lead.pos, strangers[0].pos)),
        visibility: state.weather === 'heavy-fog' ? 0.45 : 0.9,
        perceivedThreat: Number(threat.toFixed(2)),
        knownFactionId: strangers[0].factionId,
        reaction,
        reason: `обнаружено ${strangers.length} чужак(ов) на маршруте`,
      };
      wa.observations.push(obs);
      if (wa.observations.length > 60) wa.observations.shift();
      wa.telemetry.threatsObserved += 1;
      if (reaction === 'send_messenger') {
        const msgTask = dispatchPatrolMessenger(state, p, obs);
        recordDefenseIncident(state, {
          hubId: p.hubId,
          factionId: p.factionId,
          threatPos: obs.pos,
          threatActorIds: obs.strangerIds,
          threatLevel: obs.perceivedThreat,
          discoveredByNpcId: lead.id,
          messengerTaskId: msgTask?.id,
          causeIds: [obs.id],
        });
      }
    }
  }

  // Advance physical messenger tasks
  for (const mt of wa.messengers) {
    if (mt.status !== 'traveling') continue;
    const npc = state.subjects.find((s) => s.id === mt.messengerId && s.alive);
    const hub = state.hubs.find((h) => h.id === mt.targetHubId);
    if (!npc || !hub) {
      mt.status = 'intercepted';
      wa.telemetry.messengersIntercepted += 1;
      const co = ensureCargoOwnershipState(state);
      const inc = co.defenseIncidents.find((d) => d.messengerTaskId === mt.id);
      if (inc) {
        inc.messengerOutcome = 'intercepted';
        inc.status = 'missed_warning';
        inc.outcomeNote = 'Гонец погиб или перехвачен — поселение не получило предупреждение';
      }
      continue;
    }
    updateActiveExecutionTarget(npc, { ...hub.pos }, hub.id);
    if (dist2(npc.pos, hub.pos) <= hub.radius + 12) {
      mt.status = 'delivered';
      mt.deliveredTick = state.tick;
      wa.telemetry.messengersDelivered += 1;
      triggerCrisisCouncil(state, wa, mt);
    }
  }
  if (wa.messengers.length > 50) {
    wa.messengers = wa.messengers.filter((m) => m.status === 'traveling').concat(wa.messengers.filter((m) => m.status !== 'traveling').slice(-18));
  }
}

// ============================================================================
// 11. DISTRIBUTED EMERGENT CONFLICT (§35–§46 — NO GLOBAL BATTLE ENTITY!)
// ============================================================================

export function evaluateLocalConflictIntent(
  state: WorldState,
  actor: Subject,
  nearbyRadius = 42,
): LocalConflictIntent {
  const wa = ensureWorldAutonomyState(state);
  const profile = computeNpcSensoryProfile(state, actor);
  const softScan = Math.max(nearbyRadius * 1.45, profile.visionRadius * 2.2, profile.hearingRadius * 2.2);

  const perceivedAlliesList: Array<{ subj: Subject; strength: number; access: number }> = [];
  const perceivedEnemiesList: Array<{ subj: Subject; strength: number; confidence: number; access: number; pull: number; dist: number }> = [];

  for (const s of state.subjects) {
    if (!s.alive || s.id === actor.id) continue;
    const d = dist2(s.pos, actor.pos);
    if (d > softScan) continue;

    const occ = evaluateLineOcclusion(state, actor.pos, s.pos);
    const gaze = computeGazeAlignment(actor, s.pos);
    const loudness = (s.aggression ?? 0) > 0.55 || s.talkPulse > 0.2 ? 1.05 : 0.45;
    const visStr = clamp01(
      smoothSpatialDecay(d, Math.min(profile.visionRadius, nearbyRadius * 0.9), profile.visionExponent) *
        gaze *
        (0.25 + 0.75 * profile.lightingFactor) *
        (1 - occ.visionOcclusion * 0.92),
    );
    const audStr = clamp01(
      smoothSpatialDecay(d, Math.min(profile.hearingRadius, nearbyRadius * 0.95) * loudness, profile.hearingExponent) *
        Math.min(1, loudness * 0.85) *
        occ.audioTransmission *
        (1 - profile.ambientNoise * 0.35),
    );
    const strength = clamp01(1 - (1 - visStr) * (1 - audStr));
    if (strength < 0.12) continue;

    const confidence = clamp01(Math.max(visStr * (1 - occ.visionOcclusion * 0.75), audStr * 0.72));
    const access = smoothSpatialDecay(d * (1 + occ.visionOcclusion * 0.3), Math.max(12, nearbyRadius * 0.65), 1.6);

    if (s.factionId === actor.factionId) {
      perceivedAlliesList.push({ subj: s, strength, access });
    } else if ((s.aggression ?? 0) > 0.35 || (actor.relations[s.id]?.wariness ?? 0) > 0.5) {
      const pull = strength * (0.35 + 0.65 * access) * (0.5 + (s.aggression ?? 0.4) * 0.5);
      perceivedEnemiesList.push({ subj: s, strength, confidence, access, pull, dist: d });
    }
  }

  perceivedEnemiesList.sort((a, b) => b.pull - a.pull || a.dist - b.dist);

  const considered: ConflictIntentKind[] = ['observe', 'hold_distance', 'negotiate', 'retreat', 'attack', 'call_backup', 'flee'];
  let intent: ConflictIntentKind = 'observe';
  let dangerReason = 'угроз рядом нет';
  let targetId: string | undefined;
  let targetConfidence = 0.5;

  if (perceivedEnemiesList.length > 0) {
    const top = perceivedEnemiesList[0];
    targetId = top.subj.id;
    targetConfidence = top.confidence;
    const weightedAllies = perceivedAlliesList.reduce((acc, a) => acc + a.strength * (0.4 + 0.6 * a.access), 0);
    const weightedEnemies = perceivedEnemiesList.reduce((acc, e) => acc + e.strength * (0.4 + 0.6 * e.access), 0);
    const ratio = (weightedAllies + 1) / Math.max(0.45, weightedEnemies);
    // Spatially-modulated subjective threat & engagement drive (smooth gradient with distance!)
    const rawFear = actor.rzx?.limbic?.threat ?? 0.35;
    const spatialFear = clamp01(rawFear * (0.42 + 0.58 * top.strength) + top.strength * (1 - top.confidence) * 0.12);
    const agg = clamp01((actor.aggression ?? 0.35) * (0.45 + 0.55 * top.access));
    const wounded = actor.integrity < 0.38;

    if (wounded && spatialFear > 0.45) {
      intent = 'flee';
      dangerReason = `тяжёлое ранение (${Math.round(actor.integrity * 100)}%) и близкая угроза (d=${top.dist.toFixed(0)}м)`;
    } else if (top.strength < 0.32 && top.confidence < 0.35) {
      intent = 'observe';
      dangerReason = `далёкий или неясный сигнал (d=${top.dist.toFixed(0)}м, ясн=${top.confidence.toFixed(2)})`;
    } else if (ratio < 0.6 && spatialFear > 0.4) {
      intent = weightedAllies < 0.5 ? 'retreat' : 'call_backup';
      dangerReason = `невыгодное локальное соотношение сил (${(weightedAllies + 1).toFixed(1)} против ${weightedEnemies.toFixed(1)})`;
    } else if (agg >= 0.46 && ratio >= 0.72 && top.access >= 0.25) {
      intent = 'attack';
      dangerReason = `высокая решимость (${Math.round(agg * 100)}%) и досягаемость цели (d=${top.dist.toFixed(0)}м)`;
    } else if (agg >= 0.32 && spatialFear < 0.52 && top.strength >= 0.35) {
      intent = 'threaten';
      dangerReason = `напряжение с чужаками (d=${top.dist.toFixed(0)}м)`;
    } else if (spatialFear < 0.58) {
      intent = 'negotiate';
      dangerReason = 'стремление избежать боя';
    } else {
      intent = 'hold_distance';
      dangerReason = 'настороженное наблюдение на дистанции';
    }
  }

  const lci: LocalConflictIntent = {
    npcId: actor.id,
    tick: state.tick,
    targetId,
    intent,
    confidence: Number(clamp01(0.25 + (actor.rzx?.prefrontal?.focus ?? 0.5) * 0.35 + targetConfidence * 0.4).toFixed(2)),
    perceivedAllies: perceivedAlliesList.map((a) => a.subj.id),
    perceivedEnemies: perceivedEnemiesList.map((e) => e.subj.id),
    saw:
      perceivedEnemiesList.length > 0
        ? `${perceivedEnemiesList.length} враг(ов) [ближ. ${perceivedEnemiesList[0].dist.toFixed(0)}м], ${perceivedAlliesList.length} союзн.`
        : 'спокойно',
    heard: perceivedEnemiesList.some((e) => e.confidence < 0.4) ? 'приглушённые звуки за преградой/вдали' : 'локальные звуки',
    dangerReason,
    consideredActions: considered,
    communicatedTo: [],
    reactionsFromOthers: [],
    escalationLevel:
      intent === 'attack'
        ? perceivedAlliesList.length >= 2 ? 'organized_aggression' : 'brawl'
        : intent === 'threaten'
          ? 'threat'
          : intent === 'negotiate'
            ? 'verbal'
            : 'tension',
  };
  wa.conflictIntents[actor.id] = lci;
  wa.telemetry.conflictIntentsEvaluated += 1;
  return lci;
}

/**
 * Emergent Intent Propagation: when one NPC shouts/attacks/retreats/negotiates,
 * nearby NPCs perceive the event continuously by distance, hearing/vision & occlusion
 * and individually react through their own RZX state — NO lockstep group broadcast!
 */
export function propagateEmergentConflictIntent(
  state: WorldState,
  initiator: Subject,
  radius = 48,
): EmergentGroupResponse {
  const wa = ensureWorldAutonomyState(state);
  const initIntent = evaluateLocalConflictIntent(state, initiator, radius);
  const softHorizon = radius * 1.4;
  const nearby = state.subjects.filter((s) => s.alive && s.id !== initiator.id && dist2(s.pos, initiator.pos) <= softHorizon);

  const joinedAttackIds: string[] = [];
  const retreatedIds: string[] = [];
  const fledIds: string[] = [];
  const negotiatingIds: string[] = [];
  const intervenedPeaceIds: string[] = [];
  const calledBackupIds: string[] = [];

  const isLoudAction =
    initIntent.intent === 'attack' ||
    initIntent.intent === 'threaten' ||
    initIntent.intent === 'call_backup' ||
    initIntent.intent === 'flee';
  const actionLoudness = isLoudAction ? 1.25 : 0.72;

  for (const peer of nearby) {
    const d = dist2(peer.pos, initiator.pos);
    const peerProfile = computeNpcSensoryProfile(state, peer);
    const occ = evaluateLineOcclusion(state, peer.pos, initiator.pos);
    const gaze = computeGazeAlignment(peer, initiator.pos);
    const visStr = clamp01(
      smoothSpatialDecay(d, Math.min(peerProfile.visionRadius, radius * 0.95), peerProfile.visionExponent) *
        gaze *
        (0.25 + 0.75 * peerProfile.lightingFactor) *
        (1 - occ.visionOcclusion * 0.92),
    );
    const audStr = clamp01(
      smoothSpatialDecay(d, Math.min(peerProfile.hearingRadius, radius) * actionLoudness, peerProfile.hearingExponent) *
        Math.min(1, actionLoudness * 0.85) *
        occ.audioTransmission *
        (1 - peerProfile.ambientNoise * 0.35),
    );
    const pStrength = clamp01(1 - (1 - visStr) * (1 - audStr));
    if (pStrength < 0.14) continue;
    const pConfidence = clamp01(Math.max(visStr * (1 - occ.visionOcclusion * 0.75), audStr * 0.74));

    initIntent.communicatedTo.push(peer.id);
    const sameFac = peer.factionId === initiator.factionId;
    const trust = peer.relations[initiator.id]?.trust ?? 0.45;
    const fear = clamp01((peer.rzx?.limbic?.threat ?? 0.35) * (0.45 + 0.55 * pStrength));
    const peerAgg = peer.aggression ?? 0.35;

    // Distant or heavily occluded peers receive a continuous CognitiveSignal into their OWN RZX
    // instead of being synchronously stamped into lockstep attack/flee!
    if (pStrength < 0.42) {
      ingestCognitiveSignal(
        peer,
        {
          kind: initIntent.intent === 'retreat' || initIntent.intent === 'flee' ? 'SocialWarningReceived' : 'ConflictObserved',
          tick: state.tick,
          intensity: clamp01(pStrength * 0.55),
          confidence: pConfidence,
          valence: -0.25 * pStrength,
          sourceId: initiator.id,
          location: { ...initiator.pos },
          summary: `${initiator.name}: ${initIntent.intent} (d=${d.toFixed(0)}м, ясн=${pConfidence.toFixed(2)})`,
        },
        state.ablation?.rzxLimbicEnabled !== false,
      );
      initIntent.reactionsFromOthers.push(`${peer.name}: уловил далёкий сигнал (сила=${pStrength.toFixed(2)})`);
      continue;
    }

    if (initIntent.intent === 'attack' || initIntent.intent === 'threaten') {
      if (sameFac && trust >= 0.44 && peerAgg >= 0.32 && peer.integrity >= 0.4 && pStrength >= 0.48) {
        joinedAttackIds.push(peer.id);
        initIntent.reactionsFromOthers.push(`${peer.name}: поддержал атаку (d=${d.toFixed(0)}м)`);
      } else if (fear >= 0.62 || peer.integrity < 0.35) {
        fledIds.push(peer.id);
        initIntent.reactionsFromOthers.push(`${peer.name}: бежал (d=${d.toFixed(0)}м)`);
      } else if (sameFac && peerAgg < 0.3) {
        intervenedPeaceIds.push(peer.id);
        initIntent.reactionsFromOthers.push(`${peer.name}: попытался остановить драку`);
      } else if (!sameFac && fear >= 0.42) {
        retreatedIds.push(peer.id);
        initIntent.reactionsFromOthers.push(`${peer.name}: отступил`);
      } else {
        calledBackupIds.push(peer.id);
        initIntent.reactionsFromOthers.push(`${peer.name}: позвал охрану`);
      }
    } else if (initIntent.intent === 'retreat' || initIntent.intent === 'flee') {
      // Observing a retreating ally feeds into each peer's RZX individually:
      // fearful peers retreat too, brave/trusting peers observe or warn!
      ingestCognitiveSignal(
        peer,
        {
          kind: 'SocialWarningReceived',
          tick: state.tick,
          intensity: clamp01(pStrength * (0.4 + trust * 0.4)),
          confidence: pConfidence,
          valence: -0.35 * pStrength,
          sourceId: initiator.id,
          location: { ...initiator.pos },
          summary: `${initiator.name} отступает`,
        },
        state.ablation?.rzxLimbicEnabled !== false,
      );
      if (sameFac && (fear >= 0.4 || (trust >= 0.55 && peerAgg < 0.45))) {
        retreatedIds.push(peer.id);
        initIntent.reactionsFromOthers.push(`${peer.name}: отходит вслед за ${initiator.name}`);
      } else if (sameFac && peerAgg >= 0.55) {
        calledBackupIds.push(peer.id);
        initIntent.reactionsFromOthers.push(`${peer.name}: остаётся прикрыть / выяснить причину`);
      }
    } else if (initIntent.intent === 'negotiate') {
      negotiatingIds.push(peer.id);
      initIntent.reactionsFromOthers.push(`${peer.name}: слушает предложение`);
    }
  }

  const grp: EmergentGroupResponse = {
    id: `egrp-${state.nextId++}`,
    tick: state.tick,
    initiatorId: initiator.id,
    originPos: { ...initiator.pos },
    joinedAttackIds,
    retreatedIds,
    fledIds,
    negotiatingIds,
    intervenedPeaceIds,
    calledBackupIds,
    summary: `${initiator.name} (${initIntent.intent}): в бой ${joinedAttackIds.length}, отступ. ${retreatedIds.length}, бегство ${fledIds.length}, перегов. ${negotiatingIds.length}`,
  };
  wa.groupResponses.push(grp);
  if (wa.groupResponses.length > 40) wa.groupResponses.shift();
  if (joinedAttackIds.length > 0) wa.telemetry.emergentGroupClashes += 1;
  if (retreatedIds.length + fledIds.length > 0) wa.telemetry.emergentRetreats += 1;
  if (negotiatingIds.length + intervenedPeaceIds.length > 0) wa.telemetry.emergentDeescalations += 1;
  return grp;
}

// ============================================================================
// 12. RANDOM NON-CENTRAL PLAYER START (§8–§10)
// ============================================================================

export function assignRandomFactionToPlayer(state: WorldState, seed: number): string | null {
  if (!state.factions.length) return null;
  const idx = Math.floor(detRand(seed * 19.3 + 41.7) * state.factions.length);
  const chosen = state.factions[idx];
  for (const f of state.factions) {
    f.control = f.id === chosen.id ? 'player' : 'autonomous';
  }
  state.playerSpecies = chosen.primarySpecies ?? 'human';
  return chosen.id;
}

/**
 * Physically removes the legacy fixed central hub ('castle-central') when starting
 * a symmetric non-central world, rehoming any orphaned residents/roads/carts to
 * the player's actual placed starting keep!
 */
export function removeCentralStartingHub(state: WorldState, playerKeepId: string): boolean {
  const central = state.hubs.find((h) => h.id === 'castle-central');
  const keep = state.hubs.find((h) => h.id === playerKeepId);
  if (!central || !keep || central.id === keep.id) return false;

  state.hubs = [keep, ...state.hubs.filter((h) => h.id !== 'castle-central' && h.id !== keep.id)];
  for (const s of state.subjects) {
    if (s.homeHubId === 'castle-central') {
      s.homeHubId = keep.id;
      s.pos = { x: keep.pos.x + (detRand(hashString(s.id)) - 0.5) * 14, z: keep.pos.z + (detRand(hashString(s.id) + 5) - 0.5) * 14 };
      updateActiveExecutionTarget(s, { ...keep.pos }, keep.id);
    }
  }
  for (const r of state.roads) {
    if (r.fromHubId === 'castle-central') r.fromHubId = keep.id;
    if (r.toHubId === 'castle-central') r.toHubId = keep.id;
  }
  for (const c of state.carts) {
    if (c.fromHubId === 'castle-central') c.fromHubId = keep.id;
    if (c.toHubId === 'castle-central') c.toHubId = keep.id;
  }
  for (const f of state.factions) {
    if (f.capitalHubId === 'castle-central') f.capitalHubId = keep.id;
    f.hubIds = f.hubIds.map((id) => (id === 'castle-central' ? keep.id : id));
  }
  state.player.pos = { x: keep.pos.x + 18, z: keep.pos.z + 24 };
  return true;
}

// ============================================================================
// 13. MAIN STEP, CARD EXECUTOR & INSPECTOR
// ============================================================================

function stepEmergentConflicts(state: WorldState, wa: WorldAutonomyState): void {
  const alive = state.subjects.filter((s) => s.alive);
  const visited = new Set<string>();
  let encounters = 0;

  const startOffset = alive.length > 0 ? state.tick % alive.length : 0;
  for (let k = 0; k < alive.length && encounters < 12; k++) {
    const a = alive[(startOffset + k) % alive.length];
    if (visited.has(a.id)) continue;
    const prev = wa.conflictIntents[a.id];
    if (prev && state.tick - prev.tick < 8) continue;

    const enemy = alive.find((b) => b.id !== a.id && b.factionId !== a.factionId && dist2(a.pos, b.pos) <= 44);
    if (!enemy) continue;

    visited.add(a.id);
    encounters += 1;
    const grp = propagateEmergentConflictIntent(state, a, 46);
    const lci = wa.conflictIntents[a.id];
    if (!lci) continue;

    // Physically steer initiator according to its individual emergent intent (NO synchronized lockstep reflex stamp!)
    const applySteering = (npc: Subject, intent: ConflictIntentKind, foePos: Vec2) => {
      const distToFoe = dist2(npc.pos, foePos);
      const proxWeight = smoothSpatialDecay(distToFoe, 24, 1.6);
      const immediateClose = distToFoe <= 20;
      if (intent === 'attack') {
        requestNpcDirective(state, npc, {
          proposerModule: 'worldAutonomy:emergentConflict',
          actionKind: 'patrol',
          intentCategory: 'combat',
          targetPos: { ...foePos },
          priority: clamp01(0.54 + proxWeight * 0.34),
          expectedOutcome: 0.62,
          risk: 0.48,
          reasonRu: `локальное боевое сближение (d=${distToFoe.toFixed(0)}м)`,
          forceOnCrisisReflex: immediateClose,
        });
        npc.aggression = clamp01(Math.max(npc.aggression ?? 0.4, 0.48 + proxWeight * 0.16));
      } else if (intent === 'retreat' || intent === 'flee') {
        const dx = npc.pos.x - foePos.x;
        const dz = npc.pos.z - foePos.z;
        const len = Math.max(1, Math.hypot(dx, dz));
        const home = state.hubs.find((h) => h.id === npc.homeHubId);
        const retreatTarget =
          home && dist2(npc.pos, home.pos) > 16
            ? { x: npc.pos.x + (dx / len) * 24 + (home.pos.x - npc.pos.x) * 0.35, z: npc.pos.z + (dz / len) * 24 + (home.pos.z - npc.pos.z) * 0.35 }
            : { x: npc.pos.x + (dx / len) * 28, z: npc.pos.z + (dz / len) * 28 };
        if (intent === 'flee' && (immediateClose || npc.integrity < 0.38)) {
          triggerEmergencyReflex(state, npc, 'worldAutonomy:emergentFlee', 'withdraw', 'retreat', retreatTarget, 'бегство из локального столкновения');
        } else {
          requestNpcDirective(state, npc, {
            proposerModule: 'worldAutonomy:emergentRetreat',
            actionKind: 'withdraw',
            intentCategory: 'retreat',
            targetPos: retreatTarget,
            priority: clamp01(0.55 + proxWeight * 0.32),
            expectedOutcome: 0.72,
            risk: 0.22,
            reasonRu: `организованный отход (d=${distToFoe.toFixed(0)}м)`,
            forceOnCrisisReflex: immediateClose && intent === 'flee',
          });
        }
      } else if (intent === 'negotiate' || intent === 'hold_distance') {
        npc.aggression = clamp01(Math.min(npc.aggression ?? 0.25, 0.32));
      }
    };

    applySteering(a, lci.intent, enemy.pos);
    for (const id of grp.joinedAttackIds) {
      const p = state.subjects.find((s) => s.id === id && s.alive);
      if (p) applySteering(p, 'attack', enemy.pos);
    }
    for (const id of grp.retreatedIds) {
      const p = state.subjects.find((s) => s.id === id && s.alive);
      if (p) applySteering(p, 'retreat', enemy.pos);
    }
    for (const id of grp.fledIds) {
      const p = state.subjects.find((s) => s.id === id && s.alive);
      if (p) applySteering(p, 'flee', enemy.pos);
    }
  }
}

/**
 * NPC-motivated building project initiation (Need → Initiative → Project → Site → Resources → Workers → Construction).
 * Keeps autoBuildingEnabled === false: NEVER spawns anonymous timer buildings! Only runs when a real living
 * resident perceives a concrete hub deficit AND their RZX motivation/horizon supports initiating a project.
 */
export function maybeInitiateAutonomousBuildingProject(
  state: WorldState,
  _wa: WorldAutonomyState,
): ConstructionProject | null {
  const se = getSettlementEconomy(state);
  let initiated: ConstructionProject | null = null;
  for (const hub of state.hubs) {
    if ((hub.foundingSpecies ?? 'human') === 'undead') continue;
    const openProjects = se.projects.filter(
      (p) => p.hubId === hub.id && !['operational', 'completed', 'abandoned', 'rejected', 'ruined'].includes(p.status),
    );
    if (openProjects.length >= 2) continue;

    const needs = computeSettlementNeeds(state, hub);
    const highestUrgency = Math.max(
      needs.foodUrgency,
      needs.housingUrgency,
      needs.storageUrgency,
      needs.defenseUrgency,
      needs.toolUrgency,
    );
    if (highestUrgency < 0.5) continue;

    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id && !s.expeditionId);
    if (residents.length === 0) continue;

    // Pick a motivated resident whose RZX focus + horizon + intent actually favor building/planning
    const candidate = residents
      .map((s) => ({
        s,
        score:
          (s.rzx.sharedIntent.actionKind === 'build' || s.rzx.sharedIntent.actionKind === 'craft-tools' ? 0.35 : 0) +
          s.rzx.prefrontal.horizon * 0.3 +
          s.rzx.prefrontal.focus * 0.25 +
          (1 - s.fatigue) * 0.2,
      }))
      .sort((a, b) => b.score - a.score)[0];
    if (!candidate || candidate.score < 0.48) continue;

    const proposal = chooseAutonomousBuildingProposal(state, candidate.s, hub);
    if (!proposal) continue;

    const spec = BUILDING_CATALOG[proposal.buildingType];
    const minTimber = spec?.cost?.timber ?? 4;
    if (hub.stores.timber < Math.min(2, minTimber * 0.25)) continue;

    const res = proposeConstructionProject(
      state,
      hub,
      candidate.s,
      proposal.buildingType,
      proposal.orderId ? 'ruler_order' : 'autonomous_npc',
      proposal.reason,
      {
        need: `${proposal.reason} (срочность=${highestUrgency.toFixed(2)})`,
        perception: `${candidate.s.name} оценил дефицит в «${hub.name}»`,
        memoryOrKnowledge: `опыт RZX (${candidate.s.memories.length} воспом.)`,
        rzxState: `mode=${candidate.s.rzx.mode}, horizon=${candidate.s.rzx.prefrontal.horizon.toFixed(2)}, focus=${candidate.s.rzx.prefrontal.focus.toFixed(2)}`,
        intent: `инициировать ${spec?.nameRu ?? proposal.buildingType}`,
        resourceRequest: JSON.stringify(spec?.cost ?? {}),
        projectNote: 'мотивированная инициатива жителя (autoBuildingEnabled=false)',
      },
      proposal.orderId,
    );
    if (res.project) {
      initiated = res.project;
      break; // At most 1 new project per hub check interval to stay organic
    }
  }
  return initiated;
}

export function stepWorldAutonomyRework(state: WorldState, _dt: number): void {
  const wa = ensureWorldAutonomyState(state);
  stepFieldInfections(state, wa);
  stepBuildingDecay(state, wa);
  stepEmergentConflicts(state, wa);
  if (state.tick - wa.lastPatrolTick >= 6) {
    wa.lastPatrolTick = state.tick;
    stepPatrolsAndMessengers(state, wa);
  }
  if (state.tick > 0 && state.tick % 36 === 0) {
    maybeInitiateAutonomousBuildingProject(state, wa);
  }
}

export function executeWorldAutonomyCard(
  state: WorldState,
  actor: Subject,
  hub: SettlementHub,
  cardId: string,
): { ok: boolean; summary: string } {
  const wa = ensureWorldAutonomyState(state);
  const fields = Object.values(wa.fieldInfections);
  const nearestField = fields.sort((a, b) => dist2(a.pos, actor.pos) - dist2(b.pos, actor.pos))[0];
  const infectedField = fields.find((f) => f.stage !== 'clean' && f.stage !== 'cleansed' && f.stage !== 'abandoned');
  const hubBuilding = Object.values(wa.buildingStates).find((b) => b.hubId === hub.id && b.status !== 'collapsed');

  if (cardId.startsWith('inf_u_')) {
    if (!nearestField) return { ok: false, summary: `${actor.name}: нет известных полей для действия нежити` };
    if (cardId.includes('discover') || cardId.includes('scout') || cardId.includes('find_next')) {
      undeadDiscoverField(state, actor, nearestField.fieldId);
      return { ok: true, summary: `${actor.name} разведал поле ${nearestField.fieldId}` };
    }
    const res = infectFieldByUndead(state, actor, nearestField.fieldId, 0.38);
    return { ok: res.ok, summary: res.reason };
  }
  if (cardId.startsWith('inf_l_')) {
    const tf = infectedField ?? nearestField;
    if (!tf) return { ok: false, summary: `${actor.name}: поблизости нет поля для проверки/очистки` };
    const act = cardId.includes('burn') ? 'burn_crops' : cardId.includes('cleanse') || cardId.includes('restore') ? 'cleanse' : cardId.includes('isolate') ? 'isolate' : cardId.includes('ban') ? 'ban_grain' : 'detect';
    const res = performLivingFieldReaction(state, actor, tf.fieldId, act);
    return { ok: res.ok, summary: res.summary };
  }
  if (cardId.startsWith('bld_')) {
    if (!hubBuilding) return { ok: false, summary: `${actor.name}: в «${hub.name}» нет построек для обслуживания` };
    if (cardId.includes('demolish') || cardId.includes('dismantle') || cardId.includes('burn')) {
      const res = demolishBuilding(state, actor, hubBuilding.projectId, cardId.includes('burn') ? 'burn' : 'dismantle');
      return { ok: res.ok, summary: res.reason };
    }
    if (cardId === 'bld_inspect' || cardId === 'bld_spot_damage') {
      hubBuilding.maintenance.lastMaintenanceTick = state.tick;
      return { ok: true, summary: `${actor.name} осмотрел постройку ${hubBuilding.projectId} (состояние ${Math.round(hubBuilding.structuralIntegrity * 100)}%)` };
    }
    if (cardId === 'bld_abandon') {
      hubBuilding.status = 'abandoned';
      return { ok: true, summary: `${actor.name} пометил постройку ${hubBuilding.projectId} как заброшенную` };
    }
    const res = repairOrMaintainBuilding(state, actor, hubBuilding.projectId);
    return { ok: res.ok, summary: res.reason };
  }
  if (cardId.startsWith('elvr_')) {
    const tgt = nearestField ? nearestField.pos : hub.pos;
    const res = executeElvenRemoteInteraction(state, actor, cardId.includes('cleanse') ? 'cleanse_remote' : 'move_resource', tgt, nearestField?.fieldId ?? hub.id, 4);
    return { ok: res.succeeded, summary: res.reason };
  }
  if (cardId.startsWith('pat_')) {
    if (cardId === 'pat_shelter_peasants' || cardId === 'pat_evacuate' || cardId === 'pat_close_gates') {
      hub.shelterLevel = clamp01(hub.shelterLevel + 0.05);
      return { ok: true, summary: `${actor.name} усилил защиту укрытия/ворот «${hub.name}» (${cardId})` };
    }
    if (cardId === 'pat_observe' || cardId === 'pat_hail' || cardId === 'pat_negotiators') {
      actor.experience.observe = (actor.experience.observe ?? 0) + 0.04;
      return { ok: true, summary: `${actor.name} провёл дозорный контакт/наблюдение (${cardId})` };
    }
    const p = createPatrol(state, hub, [actor.id]);
    return { ok: Boolean(p), summary: p ? `${actor.name} начал патрулирование` : 'патруль не создан' };
  }
  if (cardId.startsWith('cfl_')) {
    if (cardId === 'cfl_flee' || cardId === 'cfl_retreat') {
      const dx = hub.pos.x - actor.pos.x;
      const dz = hub.pos.z - actor.pos.z;
      const len = Math.max(1, Math.hypot(dx, dz));
      requestNpcDirective(state, actor, {
        proposerModule: 'worldAutonomy:retreat',
        actionKind: 'withdraw',
        intentCategory: 'retreat',
        targetPos: { x: actor.pos.x + (dx / len) * 24, z: actor.pos.z + (dz / len) * 24 },
        cardId,
        priority: 0.85,
        urgency: 0.82,
        risk: 0.12,
        reasonRu: `отступление по карточке ${cardId}`,
      });
      return { ok: true, summary: `${actor.name} отступил к безопасному рубежу (${cardId})` };
    }
    if (cardId === 'cfl_negotiate' || cardId === 'cfl_stop_fight') {
      actor.aggression = clamp01((actor.aggression ?? 0.3) - 0.05);
      return { ok: true, summary: `${actor.name} попытался остановить конфликт переговорами` };
    }
    const grp = propagateEmergentConflictIntent(state, actor);
    return { ok: true, summary: grp.summary };
  }
  return { ok: false, summary: `${actor.name}: неподдерживаемая карточка автономии (${cardId})` };
}

export function inspectWorldAutonomy(state: WorldState) {
  const wa = ensureWorldAutonomyState(state);
  const fields = Object.values(wa.fieldInfections);
  const buildings = Object.values(wa.buildingStates);
  return {
    fieldsTotal: fields.length,
    infectedFields: fields.filter((f) => f.stage !== 'clean' && f.stage !== 'cleansed' && f.stage !== 'abandoned'),
    buildingsTotal: buildings.length,
    decayedBuildings: buildings.filter((b) => b.status !== 'new' && b.status !== 'operational').slice(0, 12),
    activePatrols: wa.patrols.filter((p) => p.status !== 'disbanded'),
    travelingMessengers: wa.messengers.filter((m) => m.status === 'traveling'),
    recentCrises: wa.crisisResponses.slice(-8),
    recentIntents: Object.values(wa.conflictIntents).slice(-12),
    recentGroupResponses: wa.groupResponses.slice(-8),
    recentElvenRemote: wa.elvenRemoteLog.slice(-8),
    telemetry: wa.telemetry,
    infraProfiles: FACTION_INFRA_PROFILES,
  };
}
