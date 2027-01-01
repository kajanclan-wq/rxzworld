/**
 * RZX — Population, Settlement & Material Civilization Reconstruction
 *
 * Single non-duplicating extension anchored strictly on RZX Core, Subject,
 * SettlementHub, and existing world subsystems:
 *  - Phase B: Species-specific Age/Biology lifecycle & 6 independent RZX cognitive age dimensions
 *  - Phase B/C: Distributed Population (9 categories), Overcrowding, Individual Migration,
 *               Settlement Collapse Resilience & Organic Settlement Founding
 *  - Phase C: Autonomous Expedition lifecycle with rejection tracking & Loss-of-Contact resilience
 *  - Phase D: Settlement Lifecycle (active -> declining -> abandoned -> ruined -> depleted -> archived),
 *             History Preservation, Recolonization, RZX-driven Physical Repair & Dismantling
 *  - Phase E: Multi-hop Physical Messenger Relay Chains (existing NPCs only, never spawns fake couriers)
 *  - Phase F: RZX-motivated Smithy, Weapon & Armor crafting/equipping awareness (never free items)
 *  - Phase G: Localized Body-Part Injuries, Living Biological Regeneration, Undead Physical Repair,
 *             and Universal Treatment/Recovery Lifecycle (including NPC-to-NPC healing)
 *  - Phase H: 8-Domain Observatory Snapshot, RZX Causal Trace & Save/Load Migration
 */

import type { DiplomaticStance, Expedition, ExpeditionMissionType, SettlementHub, SpeciesId, Subject, Vec2, WorldState } from './types';
import {
  commitExecutionFeedback,
  requestNpcDirective,
  triggerEmergencyReflex,
  updateActiveExecutionTarget,
} from './brainCore';
import { ensureSettlementEconomy, equipItemFromInventory, executeCraftRecipe, proposeConstructionProject } from './settlementEconomy';
import { ITEM_CATALOG, RECIPE_CATALOG } from './settlementCatalogs';
import { demolishBuilding, ensureWorldAutonomyState, repairOrMaintainBuilding } from './worldAutonomyRework';
import { ensureConstructionSkillsState } from './programmableSkills';
import { ensureMaterialCultureState } from './materialCulture';
import { ensurePhysicalEconomy } from './physicalEconomy';
import { finalizeNpcDeathCleanup } from './physicalCargoAndOwnership';
import { ensurePoliticsAndArmiesState } from './politicsAndArmies';
import { distanceToRiver, riverHalfWidth, terrainHeightAt, WATER_LEVEL } from './terrain';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function hashNum(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

// ============================================================================
// PHASE B: AGE, SPECIES-SPECIFIC BIOLOGY & 6 RZX COGNITIVE DIMENSIONS
// ============================================================================

export type LifeStage =
  | 'infant'
  | 'early_childhood'
  | 'child'
  | 'adolescent'
  | 'young_adult'
  | 'adult'
  | 'elder'
  | 'old';

export interface SpeciesAgeSchedule {
  species: SpeciesId;
  earlyChildhood: number;
  child: number;
  adolescent: number;
  youngAdult: number;
  adult: number;
  elder: number;
  old: number;
  naturalMaxAge: number;
  yearsPerTick: number;
}

export const SPECIES_AGE_SCHEDULES: Record<SpeciesId, SpeciesAgeSchedule> = {
  human: {
    species: 'human',
    earlyChildhood: 2,
    child: 6,
    adolescent: 13,
    youngAdult: 18,
    adult: 28,
    elder: 54,
    old: 68,
    naturalMaxAge: 84,
    yearsPerTick: 0.0024,
  },
  orc: {
    species: 'orc',
    earlyChildhood: 1.5,
    child: 4,
    adolescent: 9,
    youngAdult: 14,
    adult: 22,
    elder: 40,
    old: 52,
    naturalMaxAge: 64,
    yearsPerTick: 0.003,
  },
  elf: {
    species: 'elf',
    earlyChildhood: 6,
    child: 18,
    adolescent: 42,
    youngAdult: 75,
    adult: 130,
    elder: 340,
    old: 480,
    naturalMaxAge: 620,
    yearsPerTick: 0.0018,
  },
  undead: {
    species: 'undead',
    earlyChildhood: 0.1,
    child: 0.2,
    adolescent: 0.4,
    youngAdult: 1,
    adult: 5,
    elder: 80,
    old: 250,
    naturalMaxAge: 9999,
    yearsPerTick: 0.002,
  },
};

export interface AgeBodyMultipliers {
  bodyScale: number;
  heightMult: number;
  massMult: number;
  strengthMult: number;
  staminaMult: number;
  speedMult: number;
  recoveryMult: number;
  coordinationMult: number;
  damageResilienceMult: number;
  needRateMult: number;
  carryCapMult: number;
  combatMult: number;
}

export interface AgeCognitiveProfile {
  /** Physical perception range factor (distinct from cognitive receptivity!) */
  perceptualRange: number;
  /** Sensitivity to novel RZX stimuli (children highest) */
  stimulusSensitivity: number;
  /** Receptivity to new information */
  cognitiveReceptivity: number;
  /** Rate of acquiring skills/memories */
  learningPlasticity: number;
  /** Speed of adapting to other NPCs' behavior */
  adaptationRate: number;
  /** Resistance to changing entrenched beliefs (elders highest) */
  beliefStability: number;
}

export interface NpcAgeProfile {
  ageYears: number;
  species: SpeciesId;
  stage: LifeStage;
  body: AgeBodyMultipliers;
  cognitive: AgeCognitiveProfile;
  culturalLessonsReceived: number;
  parentIds?: string[];
  lastStageTick: number;
}

function smoothstep(a: number, b: number, x: number): number {
  if (b <= a) return x >= b ? 1 : 0;
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function classifyLifeStage(species: SpeciesId, ageYears: number): LifeStage {
  if (species === 'undead') return ageYears > 180 ? 'elder' : 'adult';
  const s = SPECIES_AGE_SCHEDULES[species];
  if (ageYears < s.earlyChildhood) return 'infant';
  if (ageYears < s.child) return 'early_childhood';
  if (ageYears < s.adolescent) return 'child';
  if (ageYears < s.youngAdult) return 'adolescent';
  if (ageYears < s.adult) return 'young_adult';
  if (ageYears < s.elder) return 'adult';
  if (ageYears < s.old) return 'elder';
  return 'old';
}

export function computeAgeBodyMultipliers(species: SpeciesId, ageYears: number): AgeBodyMultipliers {
  if (species === 'undead') {
    const wear = clamp01(ageYears / 800) * 0.14;
    return {
      bodyScale: 1.0,
      heightMult: 1.0,
      massMult: 0.72,
      strengthMult: 1.02 - wear * 0.5,
      staminaMult: 1.0,
      speedMult: 0.94 - wear * 0.3,
      recoveryMult: 0.0, // undead do NOT biologically regenerate!
      coordinationMult: 0.85,
      damageResilienceMult: 1.05,
      needRateMult: 0.0,
      carryCapMult: 1.0,
      combatMult: 1.0,
    };
  }
  const s = SPECIES_AGE_SCHEDULES[species];
  const mat = smoothstep(0, s.youngAdult, ageYears);
  const prime = smoothstep(s.child, s.adult, ageYears);
  const decline = smoothstep(s.elder, s.naturalMaxAge, ageYears);
  const lateDecline = smoothstep(s.old, s.naturalMaxAge, ageYears);

  const bodyScale = 0.42 + 0.58 * smoothstep(0, s.youngAdult * 1.05, ageYears) - 0.04 * lateDecline;
  const heightMult = 0.4 + 0.6 * mat - 0.05 * lateDecline;
  const massMult = 0.18 + 0.82 * smoothstep(0, s.adult * 0.9, ageYears) - 0.12 * lateDecline;
  const strengthMult = 0.2 + 0.85 * prime - 0.38 * decline;
  const staminaMult = 0.52 + 0.52 * smoothstep(s.earlyChildhood, s.youngAdult * 1.1, ageYears) - 0.4 * decline;
  const speedMult = 0.35 + 0.72 * smoothstep(s.earlyChildhood * 0.8, s.adolescent * 1.25, ageYears) - 0.38 * decline;
  const recoveryMult = 1.28 - 0.78 * smoothstep(s.youngAdult, s.naturalMaxAge, ageYears);
  const coordinationMult = 0.32 + 0.72 * smoothstep(s.earlyChildhood, s.adult * 0.85, ageYears) - 0.24 * lateDecline;
  const damageResilienceMult = 0.48 + 0.58 * prime - 0.34 * decline;
  const needRateMult = 0.65 + 0.45 * smoothstep(s.earlyChildhood, s.adolescent, ageYears) - 0.18 * lateDecline;
  const carryCapMult = Math.max(0.18, strengthMult * 0.95);
  const combatMult = Math.max(0.15, strengthMult * 0.55 + coordinationMult * 0.45);

  return {
    bodyScale: Number(bodyScale.toFixed(3)),
    heightMult: Number(heightMult.toFixed(3)),
    massMult: Number(massMult.toFixed(3)),
    strengthMult: Number(Math.max(0.18, strengthMult).toFixed(3)),
    staminaMult: Number(Math.max(0.32, staminaMult).toFixed(3)),
    speedMult: Number(Math.max(0.28, speedMult).toFixed(3)),
    recoveryMult: Number(Math.max(0.25, recoveryMult).toFixed(3)),
    coordinationMult: Number(Math.max(0.25, coordinationMult).toFixed(3)),
    damageResilienceMult: Number(Math.max(0.4, damageResilienceMult).toFixed(3)),
    needRateMult: Number(Math.max(0.5, needRateMult).toFixed(3)),
    carryCapMult: Number(carryCapMult.toFixed(3)),
    combatMult: Number(combatMult.toFixed(3)),
  };
}

export function computeAgeCognitiveProfile(species: SpeciesId, ageYears: number): AgeCognitiveProfile {
  if (species === 'undead') {
    return {
      perceptualRange: 0.9,
      stimulusSensitivity: 0.45,
      cognitiveReceptivity: 0.3,
      learningPlasticity: 0.22,
      adaptationRate: 0.24,
      beliefStability: 0.92,
    };
  }
  const s = SPECIES_AGE_SCHEDULES[species];
  const youth = 1 - smoothstep(s.child * 0.7, s.elder * 1.05, ageYears);
  const maturity = smoothstep(s.child, s.adult, ageYears);
  const late = smoothstep(s.elder, s.naturalMaxAge, ageYears);

  return {
    perceptualRange: Number((0.68 + 0.34 * maturity - 0.22 * late).toFixed(3)),
    stimulusSensitivity: Number((0.62 + 0.78 * youth).toFixed(3)), // children up to ~1.4x more sensitive!
    cognitiveReceptivity: Number((0.36 + 0.64 * youth).toFixed(3)),
    learningPlasticity: Number((0.28 + 0.72 * youth).toFixed(3)),
    adaptationRate: Number((0.3 + 0.68 * youth).toFixed(3)),
    beliefStability: Number((0.18 + 0.76 * smoothstep(s.child, s.old, ageYears)).toFixed(3)),
  };
}

export function createNpcAgeProfile(species: SpeciesId, ageYears: number, tick = 0, parentIds?: string[]): NpcAgeProfile {
  const safeAge = Math.max(0.1, ageYears);
  return {
    ageYears: Number(safeAge.toFixed(2)),
    species,
    stage: classifyLifeStage(species, safeAge),
    body: computeAgeBodyMultipliers(species, safeAge),
    cognitive: computeAgeCognitiveProfile(species, safeAge),
    culturalLessonsReceived: 0,
    parentIds,
    lastStageTick: tick,
  };
}

export function ensureNpcAgeProfile(state: WorldState, npc: Subject): NpcAgeProfile {
  const civ = ensureCivilizationState(state);
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  let prof = civ.ageProfiles[npc.id];
  if (!prof) {
    const sched = SPECIES_AGE_SCHEDULES[sp];
    const h = hashNum(`${state.seed}:${npc.id}:age`);
    // Realistic initial age distribution (mostly young_adult/adult with children & elders)
    const initAge =
      sp === 'undead'
        ? 10 + h * 140
        : h < 0.14
          ? sched.child + h * (sched.adolescent - sched.child) * 6
          : h < 0.84
            ? sched.youngAdult + ((h - 0.14) / 0.7) * (sched.elder - sched.youngAdult)
            : sched.elder + ((h - 0.84) / 0.16) * (sched.old - sched.elder);
    prof = createNpcAgeProfile(sp, initAge, state.tick);
    civ.ageProfiles[npc.id] = prof;
  }
  return prof;
}

export function stepAgeAndBiology(state: WorldState, dt: number): void {
  const civ = ensureCivilizationState(state);
  for (const npc of state.subjects) {
    if (!npc.alive) continue;
    const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
    const prof = ensureNpcAgeProfile(state, npc);
    const sched = SPECIES_AGE_SCHEDULES[sp];
    prof.ageYears = Number((prof.ageYears + sched.yearsPerTick * Math.max(0.25, dt)).toFixed(4));
    const nextStage = classifyLifeStage(sp, prof.ageYears);
    if (nextStage !== prof.stage) {
      prof.stage = nextStage;
      prof.lastStageTick = state.tick;
      pushCivTrace(civ, {
        tick: state.tick,
        domain: 'population',
        actorId: npc.id,
        stimulus: `взросление/старение (${prof.ageYears.toFixed(1)} л.)`,
        decision: `переход в стадию ${nextStage}`,
        outcome: 'обновлены биомеханика и пластичность RZX',
      });
    }
    prof.body = computeAgeBodyMultipliers(sp, prof.ageYears);
    prof.cognitive = computeAgeCognitiveProfile(sp, prof.ageYears);
    // Aging NEVER erases accumulated skills (npc.experience preserved intact!)
    // Natural senescence death only beyond species max age
    if (sp !== 'undead' && prof.ageYears >= sched.naturalMaxAge) {
      npc.deathInfo = {
        tick: state.tick,
        cause: `старость (${Math.round(prof.ageYears)} лет)`,
        pos: { ...npc.pos },
        killerId: undefined,
        formerFactionId: npc.factionId ?? 'faction-player',
        formerSpecies: sp,
        formerHomeHubId: npc.homeHubId,
        postDeathLog: [],
      };
      finalizeNpcDeathCleanup(state, npc, `старость (${Math.round(prof.ageYears)} лет)`);
      civ.telemetry.naturalAgeDeaths += 1;
    }
  }
}

/**
 * Age-gated cultural/meme learning: children never inherit knowledge automatically;
 * they perceive, imitate, and absorb via their own learningPlasticity & trust.
 */
export function transmitCulturalMemeWithAge(
  state: WorldState,
  teacher: Subject,
  learner: Subject,
  skillKey: string,
  method: 'observe' | 'imitate' | 'teach' | 'co_work' | 'language',
): { learned: boolean; gain: number; reasonRu: string } {
  if (!teacher.alive || !learner.alive) return { learned: false, gain: 0, reasonRu: 'участник недоступен' };
  const d = dist2(teacher.pos, learner.pos);
  if (d > 18) return { learned: false, gain: 0, reasonRu: 'слишком далеко для передачи знания' };

  const civ = ensureCivilizationState(state);
  const teacherSkill = teacher.experience[skillKey] ?? 0;
  const learnerSkill = learner.experience[skillKey] ?? 0;
  if (teacherSkill <= learnerSkill + 0.04) {
    return { learned: false, gain: 0, reasonRu: 'у наставника нет преимущества в навыке' };
  }

  const lAge = ensureNpcAgeProfile(state, learner);
  const rel = learner.relations[teacher.id];
  const trustFactor = 0.45 + (rel?.trust ?? 0.5) * 0.55;
  const methodFactor =
    method === 'co_work' ? 1.0 : method === 'teach' ? 0.92 : method === 'imitate' ? 0.8 : method === 'language' ? 0.72 : 0.6;
  const gain = Number(
    Math.min(0.18, (teacherSkill - learnerSkill) * 0.25 * lAge.cognitive.learningPlasticity * trustFactor * methodFactor).toFixed(4),
  );
  if (gain <= 0.004) return { learned: false, gain: 0, reasonRu: 'слишком низкая пластичность/доверие' };

  learner.experience[skillKey] = Number(clamp01(learnerSkill + gain).toFixed(4));
  lAge.culturalLessonsReceived += 1;
  civ.telemetry.culturalTransfers += 1;
  return { learned: true, gain, reasonRu: `передано «${skillKey}» (${method}, +${gain.toFixed(3)})` };
}

// ============================================================================
// PHASE B/C: DISTRIBUTED POPULATION, MIGRATION, COLLAPSE & SETTLEMENT FOUNDING
// ============================================================================

export type PopulationCategory =
  | 'affiliated'
  | 'present'
  | 'away'
  | 'expedition_member'
  | 'temporary_camp'
  | 'settler'
  | 'independent'
  | 'displaced'
  | 'unaffiliated';

export interface PopulationSnapshot {
  totalAlive: number;
  bySpecies: Record<string, number>;
  byAgeStage: Record<LifeStage, number>;
  byCategory: Record<PopulationCategory, number>;
  perHub: Array<{
    hubId: string;
    name: string;
    lifecycle: HubLifecycleStatus;
    affiliated: number;
    present: number;
    away: number;
    housingCap: number;
  }>;
}

export type HubLifecycleStatus =
  | 'active'
  | 'declining'
  | 'abandoned'
  | 'ruined'
  | 'resource_depleted'
  | 'archived';

export interface ArchivedHubRecord {
  hubId: string;
  name: string;
  factionId?: string;
  foundingSpecies: SpeciesId;
  pos: Vec2;
  archivedTick: number;
  reasonRu: string;
  historicalPeakPop: number;
  remainingSalvage: { timber: number; stone: number; metal: number };
}

export interface MigrationEvent {
  tick: number;
  npcId: string;
  fromHubId?: string;
  toHubId?: string;
  kind: 'leave' | 'join' | 'return' | 'independent' | 'displaced' | 'founded_settlement';
  reasonRu: string;
}

export interface FoundingEffort {
  id: string;
  leaderId: string;
  memberIds: string[];
  factionId: string;
  species: SpeciesId;
  targetPos: Vec2;
  stage:
    | 'assessing_site'
    | 'gathering'
    | 'traveling'
    | 'securing_supplies'
    | 'building_shelter'
    | 'forming_ties'
    | 'storing'
    | 'producing'
    | 'established'
    | 'abandoned';
  progress: number;
  startedTick: number;
  hubId?: string;
  reasonRu: string;
  isIndependentGroup?: boolean;
}

// ============================================================================
// PHASE D: BUILDING REPAIR & DISMANTLE TASK LINKS
// ============================================================================

export interface ActiveInfraTask {
  id: string;
  npcId: string;
  hubId: string;
  projectId: string;
  kind: 'repair' | 'dismantle';
  targetPos: Vec2;
  startedTick: number;
  status: 'traveling' | 'working' | 'completed' | 'aborted';
  workTicks: number;
  reasonRu: string;
}

// ============================================================================
// PHASE E: MULTI-HOP PHYSICAL MESSENGER RELAY CHAINS
// ============================================================================

export interface RelayMessage {
  id: string;
  originLeaderId: string;
  finalRecipientId: string;
  currentCarrierId: string;
  nextRecipientId: string;
  hops: string[];
  contentRu: string;
  originalContentRu: string;
  distorted: boolean;
  confidence: number;
  createdTick: number;
  lastHopTick: number;
  status: 'traveling' | 'delivered' | 'refused' | 'lost' | 'delayed';
  reasonRu: string;
}

// ============================================================================
// PHASE G: LOCALIZED INJURIES, RECOVERY & UNIVERSAL TREATMENT LIFECYCLE
// ============================================================================

export type BodyPartId = 'head' | 'torso' | 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg';

export interface BodyInjuryState {
  parts: Record<BodyPartId, number>; // 0 = healthy, 1 = severely crippled
  bleeding: number; // 0..1
  pain: number; // 0..1
  lastInjuryTick: number;
  lastRecoveryTick: number;
}

export type TreatmentMethod =
  | 'herbs'
  | 'tincture'
  | 'bandage'
  | 'medical_procedure'
  | 'care'
  | 'rest'
  | 'bone_setting'
  | 'undead_bone_repair';

export type TreatmentStatus =
  | 'proposed'
  | 'preparing'
  | 'in_progress'
  | 'completed'
  | 'failed';

export interface TreatmentCase {
  id: string;
  patientId: string;
  healerId: string; // same as patientId for self-care
  method: TreatmentMethod;
  targetPart?: BodyPartId;
  status: TreatmentStatus;
  progress: number; // 0..1
  durationTicks: number;
  requiredTimber?: number;
  requiredGrain?: number;
  createdTick: number;
  lastTick: number;
  reasonRu: string;
}

export interface CivCausalTrace {
  tick: number;
  domain: 'population' | 'migration' | 'expedition' | 'settlement' | 'economy' | 'communication' | 'material' | 'health_combat';
  actorId?: string;
  stimulus: string;
  decision: string;
  rejectedReason?: string;
  outcome: string;
}

export interface CivilizationTelemetry {
  naturalAgeDeaths: number;
  culturalTransfers: number;
  migrationsLeave: number;
  migrationsJoin: number;
  migrationsReturn: number;
  becameIndependent: number;
  displacedCount: number;
  settlementsFounded: number;
  independentFoundingAttempts?: number;
  independentSettlementsFounded?: number;
  settlementsAbandoned: number;
  settlementsRecolonized: number;
  settlementsArchived: number;
  autonomousExpeditionsProposed: number;
  autonomousExpeditionsLaunched: number;
  autonomousExpeditionsRefused: number;
  consentRefusals?: number;
  consentAcceptances?: number;
  expeditionRejectionReasons: Record<string, number>;
  expeditionsAutonomousDetach: number;
  infraRepairsAssigned: number;
  infraRepairsDone: number;
  infraDismantlesAssigned: number;
  infraDismantlesDone: number;
  relayMessagesSent: number;
  relayMessagesDelivered: number;
  relayMessagesDistorted: number;
  relayMessagesRefused: number;
  relayMessagesLost: number;
  forgingProposals: number;
  itemsEquippedFromCiv: number;
  localizedInjuries: number;
  unarmedBruises: number;
  weaponCriticalHits: number;
  armorMitigatedHits: number;
  naturalRecoveries: number;
  undeadRepairs: number;
  treatmentsProposed: number;
  treatmentsCompleted: number;
  treatmentsFailed: number;
}

export interface CivilizationReconstructionState {
  ageProfiles: Record<string, NpcAgeProfile>;
  demographicRoles: Record<string, 'affiliated' | 'independent' | 'displaced' | 'temporary_camp' | 'settler'>;
  hubLifecycle: Record<string, { status: HubLifecycleStatus; emptyTicks: number; peakPop: number; abandonedTick?: number }>;
  archivedHubs: ArchivedHubRecord[];
  migrationEvents: MigrationEvent[];
  foundingEfforts: FoundingEffort[];
  infraTasks: ActiveInfraTask[];
  relayMessages: RelayMessage[];
  injuries: Record<string, BodyInjuryState>;
  treatments: TreatmentCase[];
  traces: CivCausalTrace[];
  telemetry: CivilizationTelemetry;
  lastStepTick: number;
}

function emptyTelemetry(): CivilizationTelemetry {
  return {
    naturalAgeDeaths: 0,
    culturalTransfers: 0,
    migrationsLeave: 0,
    migrationsJoin: 0,
    migrationsReturn: 0,
    becameIndependent: 0,
    displacedCount: 0,
    settlementsFounded: 0,
    settlementsAbandoned: 0,
    settlementsRecolonized: 0,
    settlementsArchived: 0,
    autonomousExpeditionsProposed: 0,
    autonomousExpeditionsLaunched: 0,
    autonomousExpeditionsRefused: 0,
    expeditionRejectionReasons: {},
    expeditionsAutonomousDetach: 0,
    infraRepairsAssigned: 0,
    infraRepairsDone: 0,
    infraDismantlesAssigned: 0,
    infraDismantlesDone: 0,
    relayMessagesSent: 0,
    relayMessagesDelivered: 0,
    relayMessagesDistorted: 0,
    relayMessagesRefused: 0,
    relayMessagesLost: 0,
    forgingProposals: 0,
    itemsEquippedFromCiv: 0,
    localizedInjuries: 0,
    unarmedBruises: 0,
    weaponCriticalHits: 0,
    armorMitigatedHits: 0,
    naturalRecoveries: 0,
    undeadRepairs: 0,
    treatmentsProposed: 0,
    treatmentsCompleted: 0,
    treatmentsFailed: 0,
  };
}

function pushCivTrace(civ: CivilizationReconstructionState, entry: CivCausalTrace): void {
  civ.traces.push(entry);
  if (civ.traces.length > 90) civ.traces.splice(0, civ.traces.length - 90);
}

export function ensureCivilizationState(state: WorldState): CivilizationReconstructionState {
  const holder = state as unknown as { civilization?: CivilizationReconstructionState };
  if (!holder.civilization) {
    holder.civilization = {
      ageProfiles: {},
      demographicRoles: {},
      hubLifecycle: {},
      archivedHubs: [],
      migrationEvents: [],
      foundingEfforts: [],
      infraTasks: [],
      relayMessages: [],
      injuries: {},
      treatments: [],
      traces: [],
      telemetry: emptyTelemetry(),
      lastStepTick: -1,
    };
  }
  const c = holder.civilization;
  if (!c.ageProfiles) c.ageProfiles = {};
  if (!c.demographicRoles) c.demographicRoles = {};
  if (!c.hubLifecycle) c.hubLifecycle = {};
  if (!Array.isArray(c.archivedHubs)) c.archivedHubs = [];
  if (!Array.isArray(c.migrationEvents)) c.migrationEvents = [];
  if (!Array.isArray(c.foundingEfforts)) c.foundingEfforts = [];
  if (!Array.isArray(c.infraTasks)) c.infraTasks = [];
  if (!Array.isArray(c.relayMessages)) c.relayMessages = [];
  if (!c.injuries) c.injuries = {};
  if (!Array.isArray(c.treatments)) c.treatments = [];
  if (!Array.isArray(c.traces)) c.traces = [];
  if (!c.telemetry) c.telemetry = emptyTelemetry();
  return c;
}

export function ensureInjuryState(civ: CivilizationReconstructionState, npcId: string): BodyInjuryState {
  let inj = civ.injuries[npcId];
  if (!inj) {
    inj = {
      parts: { head: 0, torso: 0, left_arm: 0, right_arm: 0, left_leg: 0, right_leg: 0 },
      bleeding: 0,
      pain: 0,
      lastInjuryTick: -1,
      lastRecoveryTick: -1,
    };
    civ.injuries[npcId] = inj;
  }
  return inj;
}

export function getFunctionalBodyPenalties(state: WorldState, npcId: string): {
  moveMult: number;
  workMult: number;
  carryMult: number;
  combatMult: number;
  pain: number;
} {
  const civ = ensureCivilizationState(state);
  const inj = civ.injuries[npcId];
  const age = civ.ageProfiles[npcId];
  const armDamage = inj ? Math.max(inj.parts.left_arm, inj.parts.right_arm) : 0;
  const legDamage = inj ? Math.max(inj.parts.left_leg, inj.parts.right_leg) : 0;
  const torsoDamage = inj ? inj.parts.torso : 0;
  const headDamage = inj ? inj.parts.head : 0;
  const pain = inj ? inj.pain : 0;

  return {
    moveMult: Math.max(0.28, (1 - legDamage * 0.55 - pain * 0.16) * (age?.body.speedMult ?? 1)),
    workMult: Math.max(0.22, (1 - armDamage * 0.6 - torsoDamage * 0.25 - pain * 0.15) * (age?.body.strengthMult ?? 1)),
    carryMult: Math.max(0.2, (1 - armDamage * 0.48 - legDamage * 0.22) * (age?.body.carryCapMult ?? 1)),
    combatMult: Math.max(0.18, (1 - armDamage * 0.42 - headDamage * 0.35 - torsoDamage * 0.25 - pain * 0.14) * (age?.body.combatMult ?? 1)),
    pain,
  };
}

export function applyLocalizedCombatInjury(
  state: WorldState,
  npc: Subject,
  damageFraction: number,
  options: { isUnarmed?: boolean; hitLocation?: BodyPartId; isWeapon?: boolean; attackerName?: string } = {},
): BodyInjuryState {
  const civ = ensureCivilizationState(state);
  const inj = ensureInjuryState(civ, npc.id);
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const loc: BodyPartId =
    options.hitLocation ??
    (['torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg', 'head'][
      Math.floor(hashNum(`${state.tick}:${npc.id}:${damageFraction}`) * 6)
    ] as BodyPartId);

  const severity = clamp01(damageFraction * (options.isUnarmed ? 0.55 : options.isWeapon ? 1.25 : 0.9));
  inj.parts[loc] = clamp01(inj.parts[loc] + severity);
  inj.pain = sp === 'undead' ? 0 : clamp01(inj.pain + (options.isUnarmed ? severity * 0.55 : severity * 0.85));
  if (sp !== 'undead' && !options.isUnarmed && severity > 0.12) {
    inj.bleeding = clamp01(inj.bleeding + severity * 0.45);
  }
  inj.lastInjuryTick = state.tick;
  civ.telemetry.localizedInjuries += 1;
  if (options.isUnarmed) civ.telemetry.unarmedBruises += 1;
  if (options.isWeapon && severity >= 0.45) civ.telemetry.weaponCriticalHits += 1;

  pushCivTrace(civ, {
    tick: state.tick,
    domain: 'health_combat',
    actorId: npc.id,
    stimulus: options.isUnarmed ? 'безоружный удар' : `удар (${loc}, сила=${severity.toFixed(2)})`,
    decision: sp === 'undead' ? 'повреждение костей/ткани' : 'боль и локальная травма',
    outcome: `${loc}=${inj.parts[loc].toFixed(2)}, боль=${inj.pain.toFixed(2)}, кровь=${inj.bleeding.toFixed(2)}`,
  });
  return inj;
}

export function classifyPopulationCategories(state: WorldState): PopulationSnapshot {
  const civ = ensureCivilizationState(state);
  const alive = state.subjects.filter((s) => s.alive);
  const bySpecies: Record<string, number> = {};
  const byAgeStage: Record<LifeStage, number> = {
    infant: 0,
    early_childhood: 0,
    child: 0,
    adolescent: 0,
    young_adult: 0,
    adult: 0,
    elder: 0,
    old: 0,
  };
  const byCategory: Record<PopulationCategory, number> = {
    affiliated: 0,
    present: 0,
    away: 0,
    expedition_member: 0,
    temporary_camp: 0,
    settler: 0,
    independent: 0,
    displaced: 0,
    unaffiliated: 0,
  };

  const hubMap = new Map(state.hubs.map((h) => [h.id, h]));
  const perHubAcc = new Map<string, { affiliated: number; present: number; away: number }>();
  for (const h of state.hubs) perHubAcc.set(h.id, { affiliated: 0, present: 0, away: 0 });

  for (const s of alive) {
    const sp = s.species ?? s.biology?.species ?? 'human';
    bySpecies[sp] = (bySpecies[sp] ?? 0) + 1;
    const age = ensureNpcAgeProfile(state, s);
    byAgeStage[age.stage] += 1;

    const role = civ.demographicRoles[s.id];
    if (s.expeditionId) {
      byCategory.expedition_member += 1;
    }
    if (role === 'temporary_camp') byCategory.temporary_camp += 1;
    if (role === 'settler') byCategory.settler += 1;
    if (role === 'independent') {
      byCategory.independent += 1;
      byCategory.unaffiliated += 1;
    } else if (role === 'displaced') {
      byCategory.displaced += 1;
      byCategory.unaffiliated += 1;
    } else {
      const hub = hubMap.get(s.homeHubId);
      if (!hub) {
        byCategory.unaffiliated += 1;
      } else {
        byCategory.affiliated += 1;
        const acc = perHubAcc.get(hub.id)!;
        acc.affiliated += 1;
        if (dist2(s.pos, hub.pos) <= 45) {
          byCategory.present += 1;
          acc.present += 1;
        } else {
          byCategory.away += 1;
          acc.away += 1;
        }
      }
    }
  }

  const cs = ensureConstructionSkillsState(state);
  const perHub = state.hubs.map((h) => {
    const acc = perHubAcc.get(h.id) ?? { affiliated: 0, present: 0, away: 0 };
    const housingCap = Math.max(
      6,
      Object.values(cs.occupancy)
        .filter((o) => o.hubId === h.id && o.status !== 'ruined')
        .reduce((sum, o) => sum + (o.housingCapacity || 0), 0),
    );
    return {
      hubId: h.id,
      name: h.name,
      lifecycle: civ.hubLifecycle[h.id]?.status ?? 'active',
      affiliated: acc.affiliated,
      present: acc.present,
      away: acc.away,
      housingCap,
    };
  });

  return {
    totalAlive: alive.length,
    bySpecies,
    byAgeStage,
    byCategory,
    perHub,
  };
}

/**
 * Settlement collapse NEVER kills affiliated residents who survive or are away!
 * Transitions them to 'displaced' so they seek a surviving hub or found a new camp.
 */
export function handleSettlementCollapse(state: WorldState, hub: SettlementHub, reasonRu: string): number {
  const civ = ensureCivilizationState(state);
  let displaced = 0;
  for (const s of state.subjects) {
    if (!s.alive || s.homeHubId !== hub.id) continue;
    civ.demographicRoles[s.id] = 'displaced';
    civ.telemetry.displacedCount += 1;
    displaced += 1;
    commitExecutionFeedback(state, s, {
      expected: 0.72,
      actual: 0.2,
      outcomeKind: 'world_surprise',
      selfCaused: false,
      externalFactor: `утрата поселения «${hub.name}»: ${reasonRu}`,
      actionKind: 'seek-shelter',
      intentCategory: 'shelter',
      note: `утрачено поселение «${hub.name}»: ${reasonRu}`,
      location: { ...hub.pos },
    });
    civ.migrationEvents.push({
      tick: state.tick,
      npcId: s.id,
      fromHubId: hub.id,
      kind: 'displaced',
      reasonRu: `дом разрушен/заброшен: ${reasonRu}`,
    });
    // Redirect displaced NPC toward nearest living allied hub OR safe open area
    const altHub = state.hubs
      .filter((h) => h.id !== hub.id && (civ.hubLifecycle[h.id]?.status ?? 'active') === 'active' && h.factionId === s.factionId)
      .sort((a, b) => dist2(a.pos, s.pos) - dist2(b.pos, s.pos))[0];
    if (altHub) {
      triggerEmergencyReflex(state, s, 'civilization:collapseDisplacement', 'migrate', 'retreat', { ...altHub.pos }, `эвакуация в «${altHub.name}»`);
    } else {
      const ang = hashNum(`${state.tick}:${s.id}:escape`) * Math.PI * 2;
      triggerEmergencyReflex(
        state,
        s,
        'civilization:collapseEscape',
        'withdraw',
        'retreat',
        { x: s.pos.x + Math.cos(ang) * 90, z: s.pos.z + Math.sin(ang) * 90 },
        'уход из разрушенного поселения',
      );
    }
  }
  const lc = civ.hubLifecycle[hub.id] ?? { status: 'active' as HubLifecycleStatus, emptyTicks: 0, peakPop: displaced };
  lc.status = 'abandoned';
  lc.abandonedTick = state.tick;
  civ.hubLifecycle[hub.id] = lc;
  hub.lifecycleStatus = 'abandoned';
  civ.telemetry.settlementsAbandoned += 1;

  if (civ.migrationEvents.length > 100) civ.migrationEvents.splice(0, civ.migrationEvents.length - 100);
  pushCivTrace(civ, {
    tick: state.tick,
    domain: 'population',
    stimulus: `утрата поселения «${hub.name}» (${reasonRu})`,
    decision: `перевод ${displaced} жителей в displaced (без автогибели)`,
    outcome: 'жители ищут убежище или основывают новый лагерь',
  });
  return displaced;
}

export function evaluateHubOvercrowding(
  state: WorldState,
  hub: SettlementHub,
): { overcrowded: boolean; ratio: number; affiliated: number; housingCap: number; surplus: number } {
  const cs = ensureConstructionSkillsState(state);
  const affiliated = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id).length;
  const housingCap = Math.max(
    6,
    Object.values(cs.occupancy)
      .filter((o) => o.hubId === hub.id && o.status !== 'ruined')
      .reduce((sum, o) => sum + (o.housingCapacity || 0), 0),
  );
  const ratio = affiliated / housingCap;
  const surplus = Math.max(0, affiliated - Math.max(4, Math.floor(housingCap * 0.85)));
  return { overcrowded: ratio > 1.1 && affiliated >= 7, ratio: Number(ratio.toFixed(2)), affiliated, housingCap, surplus };
}

export function evaluateIndividualMigration(state: WorldState, npc: Subject): MigrationEvent | null {
  if (!npc.alive || npc.expeditionId || npc.pilotingTransportId) return null;
  const civ = ensureCivilizationState(state);
  const role = civ.demographicRoles[npc.id];
  const home = state.hubs.find((h) => h.id === npc.homeHubId);
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';

  // Already part of an active organic founding effort -> do NOT pull them back into an existing hub!
  const inActiveFounding = civ.foundingEfforts.some(
    (e) => e.stage !== 'established' && e.stage !== 'abandoned' && e.memberIds.includes(npc.id),
  );
  if (inActiveFounding) return null;

  // Displaced or struggling independent NPCs seek refuge in a viable surviving hub (including newly founded independent ones!).
  // Healthy, self-driven independent/settler NPCs remain autonomous so they can coalesce and found their own settlement!
  if (role === 'displaced' || !home || (role === 'independent' && (npc.energy < 0.42 || npc.rzx.limbic.threat > 0.68))) {
    const candidate = state.hubs
      .filter((h) => h.id !== npc.homeHubId && (civ.hubLifecycle[h.id]?.status ?? 'active') === 'active')
      .filter((h) => {
        if (role === 'displaced' && (h.factionId === npc.factionId || dist2(h.pos, npc.pos) <= 36)) return true;
        const cCrowd = evaluateHubOvercrowding(state, h);
        return !cCrowd.overcrowded && (h.factionId === npc.factionId || h.isEmergent || (h.stores.grain ?? 0) >= 8);
      })
      .sort((a, b) => {
        const aCrowd = evaluateHubOvercrowding(state, a).overcrowded ? 1 : 0;
        const bCrowd = evaluateHubOvercrowding(state, b).overcrowded ? 1 : 0;
        if (aCrowd !== bCrowd && dist2(a.pos, npc.pos) > 36 && dist2(b.pos, npc.pos) > 36) return aCrowd - bCrowd;
        return dist2(a.pos, npc.pos) - dist2(b.pos, npc.pos);
      })[0];
    if (candidate) {
      requestNpcDirective(state, npc, {
        proposerModule: 'civilization:displacedJoin',
        actionKind: 'migrate',
        intentCategory: 'explore',
        targetId: candidate.id,
        targetPos: { ...candidate.pos },
        priority: 0.78,
        expectedOutcome: 0.76,
        risk: 0.16,
        reasonRu: `поиск убежища в «${candidate.name}»`,
        forceOnCrisisReflex: true,
      });
      if (dist2(npc.pos, candidate.pos) <= 32) {
        const fromId = npc.homeHubId;
        const wasAbandoned = (civ.hubLifecycle[candidate.id]?.status ?? 'active') === 'abandoned';
        npc.homeHubId = candidate.id;
        npc.factionId = candidate.factionId ?? npc.factionId;
        civ.demographicRoles[npc.id] = 'affiliated';
        civ.telemetry.migrationsJoin += 1;
        if (wasAbandoned) {
          civ.hubLifecycle[candidate.id].status = 'active';
          candidate.lifecycleStatus = 'stable';
          civ.telemetry.settlementsRecolonized += 1;
        }
        const ev: MigrationEvent = {
          tick: state.tick,
          npcId: npc.id,
          fromHubId: fromId,
          toHubId: candidate.id,
          kind: 'join',
          reasonRu: wasAbandoned ? 'повторное заселение заброшенного центра' : 'присоединение к живому поселению',
        };
        civ.migrationEvents.push(ev);
        return ev;
      }
    }
    return null;
  }
  if (role === 'independent' || role === 'settler') return null;

  // Preserve minimal core of 4 living residents in small hubs unless starving/under acute threat
  const hubAlive = state.subjects.filter((s) => s.alive && s.homeHubId === home.id && !s.expeditionId).length;
  const crowd = evaluateHubOvercrowding(state, home);
  const threat = npc.rzx.limbic.threat;
  const hunger = sp === 'undead' ? 0 : 1 - npc.energy;
  const distrust = 1 - (npc.loyalty ?? 0.7);
  const inSchism = (state.schismGroups ?? []).some(
    (g) => g.hubId === home.id && g.status !== 'resolved' && g.memberIds.includes(npc.id),
  );
  const crowdPressure = crowd.overcrowded ? 0.24 + Math.min(0.24, Math.max(0, crowd.ratio - 1.1) * 0.14) : 0;
  const prospectAmbition = npc.rzx.limbic.opportunity * 0.14 + npc.rzx.prefrontal.horizon * 0.08;
  const leaveScore =
    threat * 0.28 +
    hunger * 0.26 +
    distrust * 0.28 +
    crowdPressure +
    (inSchism ? 0.24 : 0) +
    (npc.rzx.limbic.valence < -0.25 ? 0.14 : 0) +
    prospectAmbition;

  const totalAlive = state.subjects.filter((s) => s.alive).length;
  const currentIndep = state.subjects.filter((s) => s.alive && civ.demographicRoles[s.id] === 'independent').length;
  if (hubAlive <= 5 && threat < 0.7 && hunger < 0.65) return null;
  if (leaveScore < 0.66) return null;
  if (currentIndep >= Math.max(8, Math.floor(totalAlive * 0.16)) && threat < 0.7 && hunger < 0.65) return null;

  // Check if there is a clearly less crowded friendly settlement to join, OR if NPC prefers independence
  const prefersIndependence =
    distrust >= 0.35 || inSchism || (crowd.overcrowded && npc.rzx.limbic.opportunity >= 0.45);
  const alt = !prefersIndependence
    ? state.hubs
        .filter((h) => h.id !== home.id && (civ.hubLifecycle[h.id]?.status ?? 'active') === 'active' && h.factionId === npc.factionId)
        .filter((h) => !evaluateHubOvercrowding(state, h).overcrowded && (h.stores.grain ?? 0) > (home.stores.grain ?? 0))
        .sort((a, b) => dist2(a.pos, npc.pos) - dist2(b.pos, npc.pos))[0]
    : undefined;

  if (alt) {
    civ.demographicRoles[npc.id] = 'settler';
    requestNpcDirective(state, npc, {
      proposerModule: 'civilization:individualMigration',
      actionKind: 'migrate',
      intentCategory: 'explore',
      targetId: alt.id,
      targetPos: { ...alt.pos },
      priority: 0.8,
      expectedOutcome: 0.74,
      risk: 0.2,
      reasonRu: `переселение в «${alt.name}»`,
      forceOnCrisisReflex: true,
    });
    civ.telemetry.migrationsLeave += 1;
    const ev: MigrationEvent = {
      tick: state.tick,
      npcId: npc.id,
      fromHubId: home.id,
      toHubId: alt.id,
      kind: 'leave',
      reasonRu: `уход из перенаселённого/опасного «${home.name}» (score=${leaveScore.toFixed(2)})`,
    };
    civ.migrationEvents.push(ev);
    if (civ.migrationEvents.length > 100) civ.migrationEvents.splice(0, civ.migrationEvents.length - 100);
    pushCivTrace(civ, {
      tick: state.tick,
      domain: 'migration',
      actorId: npc.id,
      stimulus: `стресс/голод/теснота=${leaveScore.toFixed(2)}`,
      decision: `физический переход к «${alt.name}»`,
      outcome: 'направлен без телепортации',
    });
    return ev;
  }

  // Pack real personal travel rations from home hub if physically nearby (zero free magic resources!)
  if (dist2(npc.pos, home.pos) <= home.radius + 28) {
    if (sp !== 'undead' && home.stores.grain >= 8 && npc.pack.grain < 3) {
      const takeG = Math.min(3, Math.floor(home.stores.grain * 0.15));
      if (takeG > 0) {
        home.stores.grain -= takeG;
        npc.pack.grain += takeG;
      }
    }
    if (home.stores.timber >= 8 && npc.pack.timber < 3) {
      const takeT = Math.min(3, Math.floor(home.stores.timber * 0.15));
      if (takeT > 0) {
        home.stores.timber -= takeT;
        npc.pack.timber += takeT;
      }
    }
  }

  civ.demographicRoles[npc.id] = 'independent';
  civ.telemetry.becameIndependent += 1;
  civ.telemetry.migrationsLeave += 1;
  const ang = hashNum(`${state.tick}:${npc.id}:indep`) * Math.PI * 2;
  requestNpcDirective(state, npc, {
    proposerModule: 'civilization:becomeIndependent',
    actionKind: 'observe',
    intentCategory: 'explore',
    targetPos: { x: npc.pos.x + Math.cos(ang) * 70, z: npc.pos.z + Math.sin(ang) * 70 },
    priority: 0.78,
    expectedOutcome: 0.68,
    risk: 0.26,
    reasonRu: crowd.overcrowded ? 'выход в автономию из-за перенаселения' : 'выход в автономию по RZX-мотиву',
  });
  const ev: MigrationEvent = {
    tick: state.tick,
    npcId: npc.id,
    fromHubId: home.id,
    kind: 'independent',
    reasonRu: `выход в автономию (score=${leaveScore.toFixed(2)}, over=${crowd.overcrowded})`,
  };
  civ.migrationEvents.push(ev);
  return ev;
}

/**
 * 10-step organic settlement founding process (never spawns instant buildings!).
 */
export function startOrganicSettlementFounding(
  state: WorldState,
  founders: Subject[],
  targetPos: Vec2,
  reasonRu: string,
  options: { isIndependentGroup?: boolean } = {},
): FoundingEffort | null {
  const living = founders.filter((f) => f.alive && !f.expeditionId && !f.pilotingTransportId);
  if (living.length < 2) return null;
  const civ = ensureCivilizationState(state);
  // Elect most influential / highest-horizon founder as organic group leader
  const sorted = [...living].sort(
    (a, b) =>
      ((b.influence ?? 0) + b.rzx.prefrontal.horizon * 0.4) -
      ((a.influence ?? 0) + a.rzx.prefrontal.horizon * 0.4),
  );
  const leader = sorted[0];
  const sp: SpeciesId = leader.species ?? leader.biology?.species ?? 'human';

  // Anti-spam check: ensure minimum spacing from existing active hubs & ongoing efforts
  const tooCloseHub = state.hubs.some((h) => h.lifecycleStatus !== 'ruins' && dist2(h.pos, targetPos) < 68);
  const tooCloseEffort = civ.foundingEfforts.some(
    (e) => e.stage !== 'established' && e.stage !== 'abandoned' && dist2(e.targetPos, targetPos) < 68,
  );
  if (tooCloseHub || tooCloseEffort) return null;

  const eff: FoundingEffort = {
    id: `found-${state.nextId++}`,
    leaderId: leader.id,
    memberIds: sorted.map((f) => f.id),
    factionId: options.isIndependentGroup ? `faction-indep-${state.nextId++}` : (leader.factionId ?? 'faction-player'),
    species: sp,
    targetPos: { ...targetPos },
    stage: options.isIndependentGroup ? 'gathering' : 'traveling',
    progress: 0.08,
    startedTick: state.tick,
    reasonRu,
    isIndependentGroup: Boolean(options.isIndependentGroup),
  };
  for (const f of sorted) {
    civ.demographicRoles[f.id] = 'settler';
    requestNpcDirective(state, f, {
      proposerModule: 'civilization:organicFounding',
      actionKind: 'observe',
      intentCategory: 'build',
      targetId: eff.id,
      targetPos: { ...targetPos },
      priority: 0.82,
      expectedOutcome: 0.75,
      risk: 0.22,
      reasonRu: `основание общины: ${reasonRu}`,
      interruptible: false,
      forceOnCrisisReflex: true,
    });
  }
  civ.foundingEfforts.push(eff);
  pushCivTrace(civ, {
    tick: state.tick,
    domain: 'settlement',
    actorId: leader.id,
    stimulus: reasonRu,
    decision: `основание новой общины (${sorted.length} уч., независ=${Boolean(options.isIndependentGroup)})`,
    outcome: `этап: ${eff.stage} (без мгновенных зданий)`,
  });
  return eff;
}

function findDryFrontierSite(state: WorldState, originPos: Vec2, seedStr: string, minRad = 85, maxRad = 210): Vec2 | null {
  const baseAng = hashNum(seedStr) * Math.PI * 2;
  const maxHalf = (state.activeMapHalf ?? 1400) * 0.92;
  for (let i = 0; i < 16; i++) {
    const ang = baseAng + i * 2.3999632;
    const rad = minRad + ((i * 5 + Math.floor(hashNum(`${seedStr}:${i}`) * 11)) % 11) * ((maxRad - minRad) / 10);
    const cand: Vec2 = {
      x: Math.round(Math.max(-maxHalf, Math.min(maxHalf, originPos.x + Math.cos(ang) * rad))),
      z: Math.round(Math.max(-maxHalf, Math.min(maxHalf, originPos.z + Math.sin(ang) * rad))),
    };
    const h = terrainHeightAt(cand.x, cand.z);
    if (h < WATER_LEVEL + 1.2 || h > 19) continue;
    if (distanceToRiver(cand.x, cand.z) - riverHalfWidth(cand.x) < 5.5) continue;
    const nearHub = state.hubs.some((hb) => hb.lifecycleStatus !== 'ruins' && dist2(hb.pos, cand) < 78);
    if (nearHub) continue;
    return cand;
  }
  return null;
}

/**
 * Independent & schism groups voluntarily coalesce, gather real starter supplies,
 * select a dry frontier site, and launch an organic settlement founding effort —
 * completely independent of existing settlement leaders or factions!
 */
export function stepIndependentGroupFormationAndFounding(state: WorldState): void {
  const civ = ensureCivilizationState(state);
  const activeEfforts = civ.foundingEfforts.filter((e) => e.stage !== 'established' && e.stage !== 'abandoned');
  if (activeEfforts.length >= 4) return;

  const busyIds = new Set<string>();
  for (const e of activeEfforts) for (const mid of e.memberIds) busyIds.add(mid);

  // Eligible independent/displaced/schism founders (must be alive, healthy enough, not on official expedition)
  const schismMemberIds = new Set<string>();
  for (const grp of state.schismGroups ?? []) {
    if (grp.status !== 'resolved' && grp.memberIds.length >= 2) {
      for (const mid of grp.memberIds) schismMemberIds.add(mid);
    }
  }
  const pool = state.subjects.filter((s) => {
    if (!s.alive || s.expeditionId || s.pilotingTransportId || busyIds.has(s.id)) return false;
    if (s.energy < 0.36 || s.integrity < 0.45) return false;
    const role = civ.demographicRoles[s.id];
    return role === 'independent' || role === 'displaced' || schismMemberIds.has(s.id);
  });
  if (pool.length < 2) return;

  // Group compatible nearby independent peers (physical proximity <= 140m, mutual non-hostility)
  const used = new Set<string>();
  for (const seedNpc of pool) {
    if (used.has(seedNpc.id)) continue;
    const seedSp = seedNpc.species ?? seedNpc.biology?.species ?? 'human';
    const companions = pool
      .filter((o) => {
        if (o.id === seedNpc.id || used.has(o.id)) return false;
        const oSp = o.species ?? o.biology?.species ?? 'human';
        if (oSp !== seedSp && (seedSp === 'undead' || oSp === 'undead')) return false;
        const trust = seedNpc.relations[o.id]?.trust ?? 0.45;
        return dist2(seedNpc.pos, o.pos) <= 140 && trust >= 0.28;
      })
      .sort((a, b) => dist2(seedNpc.pos, a.pos) - dist2(seedNpc.pos, b.pos))
      .slice(0, 3);
    if (companions.length < 1) continue;

    const group = [seedNpc, ...companions];
    const site = findDryFrontierSite(state, seedNpc.pos, `${state.seed}:${seedNpc.id}:${state.tick}:indepSite`, 85, 220);
    if (!site) continue;

    civ.telemetry.independentFoundingAttempts = (civ.telemetry.independentFoundingAttempts ?? 0) + 1;
    const eff = startOrganicSettlementFounding(
      state,
      group,
      site,
      schismMemberIds.has(seedNpc.id) ? 'раскольная группа ушла основать вольное поселение' : 'независимая группа переселенцев',
      { isIndependentGroup: true },
    );
    if (eff) {
      for (const m of group) used.add(m.id);
      if (activeEfforts.length + 1 >= 6) break;
    }
  }
}

export function stepFoundingEfforts(state: WorldState): void {
  const civ = ensureCivilizationState(state);
  const pe = ensurePhysicalEconomy(state);
  for (const eff of civ.foundingEfforts) {
    if (eff.stage === 'established' || eff.stage === 'abandoned') continue;
    const members = eff.memberIds.map((id) => state.subjects.find((s) => s.id === id && s.alive)).filter((x): x is Subject => Boolean(x));
    if (members.length < 1) {
      eff.stage = 'abandoned';
      eff.reasonRu = 'нет выживших основателей';
      continue;
    }

    // Physical gathering stage: independent settlers gather ONLY real local resources (trees/hub stores) — ZERO magic conjuring!
    if (eff.stage === 'gathering') {
      const needTimber = eff.species === 'undead' ? 0 : 4;
      const needGrain = eff.species === 'undead' ? 0 : 3;
      let totalTimber = members.reduce((sum, m) => sum + m.pack.timber, 0);
      let totalGrain = members.reduce((sum, m) => sum + m.pack.grain, 0);
      for (const m of members.slice(0, 3)) {
        if (totalTimber < needTimber) {
          const nearbyTree = pe.trees.find((tr) => tr.state !== 'felled' && tr.woodStock >= 1.5 && dist2(tr.pos, m.pos) <= 260);
          if (nearbyTree) {
            const cut = Math.min(2, nearbyTree.woodStock);
            nearbyTree.woodStock = Number((nearbyTree.woodStock - cut).toFixed(2));
            if (nearbyTree.woodStock <= 0.1) nearbyTree.state = 'felled';
            m.pack.timber = Number((m.pack.timber + cut).toFixed(2));
            m.fatigue = clamp01(m.fatigue + 0.03);
            totalTimber += cut;
          } else {
            const nearTimberHub = state.hubs.find((h) => h.stores.timber >= 4 && dist2(h.pos, m.pos) <= h.radius + 48);
            if (nearTimberHub) {
              const take = Math.min(2, Math.floor(nearTimberHub.stores.timber * 0.2));
              if (take > 0) {
                nearTimberHub.stores.timber -= take;
                m.pack.timber = Number((m.pack.timber + take).toFixed(2));
                totalTimber += take;
              }
            }
          }
        }
        if (totalGrain < needGrain) {
          const nearGrainHub = state.hubs.find((h) => h.stores.grain >= 6 && dist2(h.pos, m.pos) <= h.radius + 48);
          if (nearGrainHub) {
            const take = Math.min(2, Math.floor(nearGrainHub.stores.grain * 0.15));
            if (take > 0) {
              nearGrainHub.stores.grain -= take;
              m.pack.grain = Number((m.pack.grain + take).toFixed(2));
              totalGrain += take;
            }
          }
        }
      }
      eff.progress = clamp01(eff.progress + 0.08);
      if (totalTimber >= needTimber && totalGrain >= needGrain) {
        eff.stage = 'traveling';
        eff.progress = 0.22;
        for (const m of members) {
          updateActiveExecutionTarget(m, { ...eff.targetPos }, eff.id);
        }
      } else if (state.tick - eff.startedTick >= 48) {
        if (eff.species === 'undead' || (totalTimber >= 2 && totalGrain >= 1)) {
          eff.stage = 'traveling';
          eff.progress = 0.22;
          for (const m of members) {
            updateActiveExecutionTarget(m, { ...eff.targetPos }, eff.id);
          }
        } else {
          eff.stage = 'abandoned';
          eff.reasonRu = 'не удалось собрать реальные древесину и припасы для основания поселения';
          for (const m of members) {
            if (civ.demographicRoles[m.id] === 'settler') civ.demographicRoles[m.id] = 'independent';
          }
        }
      }
      continue;
    }

    const arrived = members.filter((m) => dist2(m.pos, eff.targetPos) <= 28);
    if (eff.stage === 'traveling') {
      for (const m of members) {
        if (dist2(m.pos, eff.targetPos) > 20) updateActiveExecutionTarget(m, { ...eff.targetPos }, eff.id);
      }
      if (arrived.length > 0) {
        eff.stage = 'securing_supplies';
        eff.progress = 0.3;
      }
      continue;
    }
    if (eff.stage === 'securing_supplies') {
      eff.progress += 0.14;
      if (eff.progress >= 0.45) eff.stage = 'building_shelter';
    } else if (eff.stage === 'building_shelter') {
      eff.progress += 0.12;
      if (eff.progress >= 0.65) eff.stage = 'forming_ties';
    } else if (eff.stage === 'forming_ties') {
      eff.progress += 0.12;
      if (eff.progress >= 0.8) eff.stage = 'storing';
    } else if (eff.stage === 'storing') {
      eff.progress += 0.12;
      if (eff.progress >= 0.92) eff.stage = 'producing';
    } else if (eff.stage === 'producing') {
      // Establish real SettlementHub starting with modest carried supplies only (zero magic buildings!)
      const hubId = `hub-org-${state.nextId++}`;
      const carryGrain = Number(members.reduce((s, m) => s + m.pack.grain, 0).toFixed(1));
      const carryTimber = Number(members.reduce((s, m) => s + m.pack.timber, 0).toFixed(1));
      const carryWater = Number(members.reduce((s, m) => s + m.pack.water, 0).toFixed(1));
      const leaderObj = members.find((m) => m.id === eff.leaderId) ?? members[0];

      // Independent groups form their own autonomous faction & political leadership!
      let finalFactionId = eff.factionId;
      if (eff.isIndependentGroup) {
        const existingFac = state.factions.find((f) => f.id === finalFactionId);
        if (!existingFac) {
          const diplomacy: Record<string, DiplomaticStance> = {};
          for (const f of state.factions) {
            diplomacy[f.id] = 'neutral';
            if (!f.diplomacy) f.diplomacy = {};
            f.diplomacy[finalFactionId] = 'neutral';
          }
          state.factions.push({
            id: finalFactionId,
            name: eff.species === 'orc' ? `Вольная орда ${state.hubs.length + 1}` : eff.species === 'elf' ? `Вольный круг ${state.hubs.length + 1}` : `Вольная община ${state.hubs.length + 1}`,
            color: eff.species === 'orc' ? '#b85c28' : eff.species === 'elf' ? '#3a9b7e' : '#7b8fa8',
            control: 'autonomous',
            capitalHubId: hubId,
            leaderId: leaderObj.id,
            hubIds: [hubId],
            memberIds: members.map((m) => m.id),
            aggression: eff.species === 'orc' ? 0.55 : eff.species === 'undead' ? 0.5 : 0.28,
            cohesion: 0.72,
            loyaltyToPlayer: 0.35,
            grainHeld: carryGrain,
            kills: 0,
            formedTick: state.tick,
            motto: eff.reasonRu || 'Вольное поселение новых земель',
            diplomacy,
            primarySpecies: eff.species,
          });
        }
      }

      const newHub: SettlementHub = {
        id: hubId,
        name: eff.species === 'orc' ? `Стоянка ${state.hubs.length + 1}` : eff.species === 'elf' ? `Роща ${state.hubs.length + 1}` : `Слобода ${state.hubs.length + 1}`,
        kind: 'outpost',
        pos: { ...eff.targetPos },
        radius: 14,
        stores: { grain: Math.max(0, carryGrain), timber: Math.max(0, carryTimber), stone: 0, water: Math.max(4, carryWater), tools: 0 },
        productionRate: { grain: 0.1, timber: 0.12, water: 0.15 },
        shelterLevel: 0.24,
        beaconLit: eff.species !== 'undead',
        beaconFuel: 0.35,
        constructionProgress: 0.25,
        scaffoldingActive: false,
        description: `Основано ${members.length} ${eff.isIndependentGroup ? 'независимыми переселенцами' : 'переселенцами'} без мгновенных построек.`,
        isEmergent: true,
        foundedTick: state.tick,
        factionId: finalFactionId,
        foundingSpecies: eff.species,
        leaderId: leaderObj.id,
        lifecycleStatus: 'founded',
      };
      state.hubs.push(newHub);
      leaderObj.influence = Math.max(leaderObj.influence ?? 0, 0.55);
      for (const m of members) {
        m.homeHubId = hubId;
        m.factionId = finalFactionId;
        m.loyalty = Math.max(0.65, m.loyalty ?? 0.65);
        m.pack.grain = 0;
        m.pack.timber = 0;
        m.pack.water = 0;
        civ.demographicRoles[m.id] = 'affiliated';
      }
      // Invite up to 2 nearby independent/displaced peers within 150m to migrate to the newborn settlement
      const nearbyInvitees = state.subjects
        .filter(
          (s) =>
            s.alive &&
            !s.expeditionId &&
            !eff.memberIds.includes(s.id) &&
            (civ.demographicRoles[s.id] === 'independent' || civ.demographicRoles[s.id] === 'displaced') &&
            dist2(s.pos, newHub.pos) <= 150,
        )
        .slice(0, 2);
      for (const inv of nearbyInvitees) {
        requestNpcDirective(state, inv, {
          proposerModule: 'civilization:newSettlementInvite',
          actionKind: 'migrate',
          intentCategory: 'explore',
          targetId: hubId,
          targetPos: { ...newHub.pos },
          priority: 0.76,
          expectedOutcome: 0.74,
          risk: 0.16,
          reasonRu: `приглашение в новую общину «${newHub.name}»`,
        });
      }

      // Register newborn settlement into politics, economy & storages immediately
      const pa = ensurePoliticsAndArmiesState(state);
      ensureSettlementEconomy(state);
      ensurePhysicalEconomy(state);
      const newPs = pa.settlements[hubId];
      if (newPs) {
        newPs.leaderId = leaderObj.id;
        for (const other of state.hubs) {
          if (other.id !== hubId && dist2(other.pos, newHub.pos) <= 220) {
            if (!newPs.knownHubIds.includes(other.id)) newPs.knownHubIds.push(other.id);
            const oPs = pa.settlements[other.id];
            if (oPs && !oPs.knownHubIds.includes(hubId)) oPs.knownHubIds.push(hubId);
          }
        }
      }

      civ.hubLifecycle[hubId] = { status: 'active', emptyTicks: 0, peakPop: members.length };
      eff.hubId = hubId;
      eff.stage = 'established';
      eff.progress = 1;
      civ.telemetry.settlementsFounded += 1;
      if (eff.isIndependentGroup) {
        civ.telemetry.independentSettlementsFounded = (civ.telemetry.independentSettlementsFounded ?? 0) + 1;
      }
      pushCivTrace(civ, {
        tick: state.tick,
        domain: 'settlement',
        actorId: leaderObj.id,
        stimulus: 'завершены этапы основания',
        decision: `создана ${eff.isIndependentGroup ? 'независимая ' : ''}община «${newHub.name}» (лидер: ${leaderObj.name})`,
        outcome: `жителей=${members.length}, перенесено зерна=${carryGrain}, дерева=${carryTimber}`,
      });
    }
  }
}

// ============================================================================
// PHASE C: AUTONOMOUS EXPEDITIONS, RZX CONSENT & LOSS-OF-CONTACT RESILIENCE
// ============================================================================

export type ExpeditionCreatorFn = (
  state: WorldState,
  originHubId: string,
  targetPos: Vec2,
  name: string,
  missionType: ExpeditionMissionType,
  options?: {
    actor?: 'player' | 'ai';
    reason?: string;
    minMembers?: number;
    preferredMemberIds?: string[];
    outFailure?: { reason: string };
  },
) => Expedition | null;

/**
 * Genuine RZX participant consent evaluation for an expedition invitation.
 * Returns { accepted, reason } based on real overcrowding, ambition, trust in organizer,
 * fear/threat, fatigue, and home attachment — never decorative!
 */
export function evaluateExpeditionParticipantConsent(
  initiator: Subject,
  candidate: Subject,
  missionType: ExpeditionMissionType,
  crowd: { overcrowded: boolean; ratio: number },
  hubHungry: boolean,
): { accepted: boolean; score: number; refusalReason?: string } {
  if (candidate.energy < 0.42 || candidate.integrity < 0.55) {
    return { accepted: false, score: 0, refusalReason: 'low_energy_or_wounded' };
  }
  const trustInInit = candidate.relations[initiator.id]?.trust ?? 0.5;
  const initAuthority = Math.min(0.25, (initiator.influence ?? 0.25) * 0.35);
  const crowdDrive = crowd.overcrowded ? 0.22 + Math.min(0.22, Math.max(0, crowd.ratio - 1.1) * 0.14) : 0;
  const hungerDrive = hubHungry ? 0.16 : 0;
  const rzxDrive =
    candidate.rzx.limbic.opportunity * 0.24 +
    candidate.rzx.prefrontal.horizon * 0.16 +
    (missionType === 'recon' ? 0.12 : 0);
  const loyaltySupport = (candidate.loyalty ?? 0.65) * 0.16;

  const fearPenalty = candidate.rzx.limbic.threat * (missionType === 'colonization' ? 0.36 : 0.28);
  const fatiguePenalty = candidate.fatigue * 0.25;
  const distrustPenalty = Math.max(0, 0.45 - trustInInit) * 0.45;
  const comfortAttachment = !crowd.overcrowded && !hubHungry ? 0.14 : 0;

  const score = Number(
    (trustInInit * 0.28 + initAuthority + crowdDrive + hungerDrive + rzxDrive + loyaltySupport - fearPenalty - fatiguePenalty - distrustPenalty - comfortAttachment).toFixed(3),
  );
  const threshold = missionType === 'colonization' ? 0.42 : 0.36;
  if (score >= threshold) return { accepted: true, score };

  // Record specific, meaningful refusal cause so next attempts can adapt!
  if (fearPenalty >= 0.2) return { accepted: false, score, refusalReason: 'refused_high_fear' };
  if (distrustPenalty >= 0.1) return { accepted: false, score, refusalReason: 'refused_low_trust' };
  if (fatiguePenalty >= 0.15) return { accepted: false, score, refusalReason: 'refused_fatigue' };
  return { accepted: false, score, refusalReason: 'refused_home_attachment' };
}

export function stepAutonomousExpeditionsCycle(
  state: WorldState,
  createExpFn: ExpeditionCreatorFn,
): void {
  const civ = ensureCivilizationState(state);
  const refusalMemHolder = state as unknown as {
    __hubExpRefusalMem?: Record<string, { lastReason: string; lastTick: number; count: number }>;
  };
  refusalMemHolder.__hubExpRefusalMem ??= {};
  const refusalMem = refusalMemHolder.__hubExpRefusalMem;

  const reject = (reason: string, hubId?: string) => {
    civ.telemetry.autonomousExpeditionsRefused += 1;
    civ.telemetry.expeditionRejectionReasons[reason] = (civ.telemetry.expeditionRejectionReasons[reason] ?? 0) + 1;
    if (hubId) {
      const prev = refusalMem[hubId];
      refusalMem[hubId] = {
        lastReason: reason,
        lastTick: state.tick,
        count: prev && prev.lastReason === reason ? prev.count + 1 : 1,
      };
    }
  };

  // Loss-of-contact resilience: far expeditions with broken origin hub detach autonomously instead of dying
  for (const exp of state.expeditions ?? []) {
    if (exp.status !== 'traveling') continue;
    const origin = state.hubs.find((h) => h.id === exp.originHubId);
    const originDead = !origin || (civ.hubLifecycle[origin.id]?.status ?? 'active') === 'abandoned';
    if (originDead && (exp.distance ?? 0) > 180) {
      const members = exp.memberIds.map((id) => state.subjects.find((s) => s.id === id && s.alive)).filter((x): x is Subject => Boolean(x));
      if (members.length >= 2) {
        startOrganicSettlementFounding(state, members, exp.targetPos, 'потеря связи с исходным поселением — автономный лагерь', { isIndependentGroup: true });
        civ.telemetry.expeditionsAutonomousDetach += 1;
      }
      exp.status = 'completed';
    }
  }

  // Evaluate autonomous proposals per active hub (preserving minimal sedentary core!)
  for (const hub of state.hubs) {
    if ((civ.hubLifecycle[hub.id]?.status ?? 'active') !== 'active') continue;
    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id && !s.expeditionId && !s.pilotingTransportId);
    if (residents.length < 5) continue;

    const crowd = evaluateHubOvercrowding(state, hub);
    const activeFromHub = (state.expeditions ?? []).filter((e) => e.originHubId === hub.id && (e.status === 'traveling' || e.status === 'building')).length;
    if (activeFromHub >= 2) continue;

    const sp = hub.foundingSpecies ?? 'human';
    const hungry = sp !== 'undead' && (hub.stores.grain ?? 0) < residents.length * 1.4;
    const rich = sp === 'undead' || (hub.stores.grain ?? 0) >= residents.length * 2.0;
    const paSett = (state.politicsAndArmies as { settlements?: Record<string, { knownHubIds?: string[] }> } | undefined)?.settlements;
    const knownCount = paSett?.[hub.id]?.knownHubIds?.length ?? 1;
    const needsRecon = knownCount < Math.min(state.hubs.length, 4);
    const shouldPropose = crowd.overcrowded || hungry || needsRecon || rich || state.tick % 60 === 0;
    if (!shouldPropose) continue;

    // Adaptive backoff after recent resource or budget refusal (avoid blind refusal spam!)
    const prevRef = refusalMem[hub.id];
    if (prevRef && state.tick - prevRef.lastTick < 18 && (prevRef.lastReason === 'insufficient_timber' || prevRef.lastReason === 'insufficient_food' || prevRef.lastReason === 'budget_full')) {
      continue;
    }

    // Decide mission type causally — adapting if prior colonization attempt was refused due to fear or missing timber!
    let missionType: ExpeditionMissionType = crowd.overcrowded
      ? 'colonization'
      : needsRecon
        ? 'recon'
        : hungry
          ? 'hunting'
          : rich
            ? 'recon'
            : 'supply';
    if (missionType === 'colonization') {
      if (sp !== 'undead' && (hub.stores.timber ?? 0) < 10) {
        // Real adaptation: if overcrowded but timber isn't stockpiled yet, scout nearby timber/sites instead of failing blindly!
        missionType = needsRecon ? 'recon' : 'hunting';
      } else if (prevRef && prevRef.lastReason === 'refused_high_fear' && state.tick - prevRef.lastTick < 48) {
        // Real adaptation to fear refusal: send a lower-risk recon scout first to explore safely!
        missionType = 'recon';
      }
    }

    civ.telemetry.autonomousExpeditionsProposed += 1;
    if (sp !== 'undead' && (hub.stores.grain ?? 0) < (missionType === 'colonization' ? 10 : 5)) {
      reject('insufficient_food', hub.id);
      continue;
    }
    if (residents.length - 2 < 3) {
      reject('core_needed', hub.id);
      continue;
    }

    // Pick organizer: if previous attempt failed from low trust, pick highest-influence/trusted resident instead of default leader!
    const organizer =
      (prevRef?.lastReason === 'refused_low_trust'
        ? [...residents].sort((a, b) => (b.influence ?? 0) - (a.influence ?? 0))[0]
        : residents.find((r) => r.id === hub.leaderId)) ??
      [...residents].sort((a, b) => ((b.influence ?? 0) + b.rzx.prefrontal.horizon * 0.3) - ((a.influence ?? 0) + a.rzx.prefrontal.horizon * 0.3))[0];

    // Real RZX consent evaluation among eligible hub residents!
    const willing: Subject[] = [];
    const localRefusals: Record<string, number> = {};
    for (const cand of residents) {
      if (cand.id === organizer.id && missionType === 'colonization') continue; // keep hub leader home while sending settlers unless tiny group
      const res = evaluateExpeditionParticipantConsent(organizer, cand, missionType, crowd, hungry);
      if (res.accepted) {
        willing.push(cand);
        civ.telemetry.consentAcceptances = (civ.telemetry.consentAcceptances ?? 0) + 1;
      } else if (res.refusalReason) {
        localRefusals[res.refusalReason] = (localRefusals[res.refusalReason] ?? 0) + 1;
        civ.telemetry.consentRefusals = (civ.telemetry.consentRefusals ?? 0) + 1;
      }
    }
    const minNeeded = missionType === 'colonization' ? 2 : 1;
    if (willing.length < minNeeded) {
      // Attribute refusal to the dominant real NPC refusal reason!
      const topReason = Object.entries(localRefusals).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'too_few_volunteers';
      reject(topReason, hub.id);
      continue;
    }

    const partyIds = willing.slice(0, missionType === 'colonization' ? 3 : 2).map((s) => s.id);
    const minR = missionType === 'recon' ? 160 : missionType === 'colonization' ? 105 : 85;
    const maxR = missionType === 'recon' ? 340 : missionType === 'colonization' ? 240 : 170;
    const targetPos = findDryFrontierSite(state, hub.pos, `${state.seed}:${hub.id}:${state.tick}:${missionType}`, minR, maxR);
    if (!targetPos) {
      reject('no_suitable_site', hub.id);
      continue;
    }

    const outFailure = { reason: '' };
    const created = createExpFn(
      state,
      hub.id,
      targetPos,
      `${missionType === 'recon' ? 'Разведка' : missionType === 'colonization' ? 'Переселенцы' : 'Охота'} из ${hub.name}`,
      missionType,
      {
        actor: 'ai',
        preferredMemberIds: partyIds,
        outFailure,
        reason: crowd.overcrowded
          ? 'перенаселение поселения'
          : needsRecon
            ? 'разведка неизвестных окрестностей'
            : hungry
              ? 'поиск продовольствия'
              : 'автономная разведка окрестностей',
      },
    );
    if (created) {
      delete refusalMem[hub.id];
      civ.telemetry.autonomousExpeditionsLaunched += 1;
      pushCivTrace(civ, {
        tick: state.tick,
        domain: 'expedition',
        actorId: created.initiatorId,
        stimulus: created.reason ?? missionType,
        decision: `сформирована экспедиция [${missionType}] (согласны: ${partyIds.length})`,
        outcome: `участников=${created.memberIds.length}, дальность=${created.distance}м`,
      });
    } else {
      reject(outFailure.reason || 'proposal_rejected_by_validator', hub.id);
    }
  }
}

// ============================================================================
// PHASE D: SETTLEMENT LIFECYCLE, AUTONOMOUS REPAIR & DISMANTLING
// ============================================================================

export function stepSettlementLifecycleAndInfra(state: WorldState): void {
  const civ = ensureCivilizationState(state);
  const wa = ensureWorldAutonomyState(state);
  const se = ensureSettlementEconomy(state);

  // 1. Hub lifecycle progression (active -> declining -> abandoned -> ruined -> resource_depleted -> archived)
  for (const hub of [...state.hubs]) {
    const affiliated = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    const lc = civ.hubLifecycle[hub.id] ?? { status: 'active' as HubLifecycleStatus, emptyTicks: 0, peakPop: affiliated.length };
    lc.peakPop = Math.max(lc.peakPop, affiliated.length);

    if (affiliated.length === 0) {
      lc.emptyTicks += 1;
      if (lc.status === 'active' && lc.emptyTicks >= 24) lc.status = 'declining';
      if (lc.status === 'declining' && lc.emptyTicks >= 60) {
        lc.status = 'abandoned';
        lc.abandonedTick = state.tick;
        hub.lifecycleStatus = 'abandoned';
        civ.telemetry.settlementsAbandoned += 1;
      }
      if (lc.status === 'abandoned' && lc.emptyTicks >= 160) lc.status = 'ruined';
      const totalRes = (hub.stores.timber ?? 0) + (hub.stores.stone ?? 0) + (hub.stores.grain ?? 0);
      if (lc.status === 'ruined' && totalRes <= 1) lc.status = 'resource_depleted';
      if (lc.status === 'resource_depleted' && lc.emptyTicks >= 260) {
        lc.status = 'archived';
        civ.archivedHubs.push({
          hubId: hub.id,
          name: hub.name,
          factionId: hub.factionId,
          foundingSpecies: hub.foundingSpecies ?? 'human',
          pos: { ...hub.pos },
          archivedTick: state.tick,
          reasonRu: 'исчерпаны ресурсы и население',
          historicalPeakPop: lc.peakPop,
          remainingSalvage: { timber: hub.stores.timber ?? 0, stone: hub.stores.stone ?? 0, metal: se.settlementInventories[hub.id]?.stocks.metal ?? 0 },
        });
        civ.telemetry.settlementsArchived += 1;
        state.hubs = state.hubs.filter((h) => h.id !== hub.id);
      }
    } else {
      lc.emptyTicks = 0;
      if (lc.status === 'abandoned' || lc.status === 'declining' || lc.status === 'ruined') {
        lc.status = 'active';
        hub.lifecycleStatus = 'stable';
        civ.telemetry.settlementsRecolonized += 1;
      }
    }
    civ.hubLifecycle[hub.id] = lc;
  }

  // 2. Advance active physical repair/dismantle tasks (MUST physically reach building!)
  for (const task of civ.infraTasks) {
    if (task.status !== 'traveling' && task.status !== 'working') continue;
    const npc = state.subjects.find((s) => s.id === task.npcId && s.alive);
    if (!npc) {
      task.status = 'aborted';
      continue;
    }
    const d = dist2(npc.pos, task.targetPos);
    if (d > 22) {
      task.status = 'traveling';
      updateActiveExecutionTarget(npc, { ...task.targetPos }, task.projectId);
      continue;
    }
    task.status = 'working';
    task.workTicks += 1;
    if (task.workTicks >= 2) {
      if (task.kind === 'repair') {
        const res = repairOrMaintainBuilding(state, npc, task.projectId);
        task.status = res.ok ? 'completed' : 'aborted';
        if (res.ok) civ.telemetry.infraRepairsDone += 1;
      } else {
        const res = demolishBuilding(state, npc, task.projectId, 'dismantle');
        task.status = res.ok ? 'completed' : 'aborted';
        if (res.ok) civ.telemetry.infraDismantlesDone += 1;
      }
    }
  }
  if (civ.infraTasks.length > 60) {
    civ.infraTasks = civ.infraTasks.filter((t) => t.status === 'traveling' || t.status === 'working').concat(
      civ.infraTasks.filter((t) => t.status === 'completed' || t.status === 'aborted').slice(-20),
    );
  }

  // 3. Assign RZX-motivated repair or dismantling to idle living residents (never without NPC!)
  for (const bs of Object.values(wa.buildingStates)) {
    if (bs.status !== 'damaged' && bs.status !== 'severely_damaged' && bs.status !== 'structurally_unsafe' && bs.status !== 'ruined') continue;
    const alreadyAssigned = civ.infraTasks.some((t) => t.projectId === bs.projectId && (t.status === 'traveling' || t.status === 'working'));
    if (alreadyAssigned) continue;
    const hub = state.hubs.find((h) => h.id === bs.hubId);
    const proj = se.projects.find((p) => p.projectId === bs.projectId);
    if (!hub || !proj) continue;
    const worker = state.subjects.find(
      (s) => s.alive && s.homeHubId === hub.id && !s.expeditionId && s.energy >= 0.35 && s.integrity >= 0.45,
    );
    if (!worker) continue;

    const canRepair = (hub.stores.timber ?? 0) >= 2 && bs.structuralIntegrity >= 0.14;
    const kind: 'repair' | 'dismantle' = canRepair ? 'repair' : 'dismantle';
    civ.infraTasks.push({
      id: `infra-${state.nextId++}`,
      npcId: worker.id,
      hubId: hub.id,
      projectId: bs.projectId,
      kind,
      targetPos: { ...proj.location },
      startedTick: state.tick,
      status: 'traveling',
      workTicks: 0,
      reasonRu: canRepair ? 'восстановление повреждённого здания' : 'разборка невыгодной руины на материалы',
    });
    requestNpcDirective(state, worker, {
      proposerModule: 'civilization:infraTask',
      actionKind: 'build',
      intentCategory: 'build',
      targetId: bs.projectId,
      targetPos: { ...proj.location },
      priority: 0.72,
      expectedOutcome: 0.78,
      risk: 0.14,
      reasonRu: canRepair ? 'ремонт здания' : 'разборка руины',
      forceOnCrisisReflex: true,
    });
    if (kind === 'repair') civ.telemetry.infraRepairsAssigned += 1;
    else civ.telemetry.infraDismantlesAssigned += 1;
  }
}

// ============================================================================
// PHASE E: MULTI-HOP PHYSICAL MESSENGER RELAY CHAINS (NEVER SPAWNS FAKE NPCs)
// ============================================================================

export function dispatchPhysicalRelayChain(
  state: WorldState,
  leader: Subject,
  finalRecipientId: string,
  contentRu: string,
): RelayMessage | null {
  const civ = ensureCivilizationState(state);
  const recipient = state.subjects.find((s) => s.id === finalRecipientId && s.alive);
  if (!leader.alive || !recipient) return null;

  // Choose an EXISTING living messenger scored by loyalty, trust, reliability, availability & distance
  const candidates = state.subjects
    .filter((s) => s.alive && s.id !== leader.id && s.id !== finalRecipientId && !s.expeditionId && !s.pilotingTransportId)
    .map((s) => {
      const rel = leader.relations[s.id];
      const d = dist2(leader.pos, s.pos);
      const score = (s.loyalty ?? 0.6) * 0.35 + (rel?.trust ?? 0.5) * 0.35 + s.energy * 0.2 - Math.min(0.4, d / 240);
      return { s, score };
    })
    .sort((a, b) => b.score - a.score);

  const chosen = candidates[0]?.s;
  if (!chosen) return null; // Message waits; NEVER spawns a fake NPC courier!

  const msg: RelayMessage = {
    id: `relay-${state.nextId++}`,
    originLeaderId: leader.id,
    finalRecipientId,
    currentCarrierId: chosen.id,
    nextRecipientId: finalRecipientId,
    hops: [leader.id, chosen.id],
    contentRu,
    originalContentRu: contentRu,
    distorted: false,
    confidence: 0.9,
    createdTick: state.tick,
    lastHopTick: state.tick,
    status: 'traveling',
    reasonRu: 'в пути к адресату',
  };
  requestNpcDirective(state, chosen, {
    proposerModule: 'civilization:relayChain',
    actionKind: 'deliver',
    intentCategory: 'logistics',
    targetId: recipient.id,
    targetPos: { ...recipient.pos },
    priority: 0.84,
    expectedOutcome: 0.78,
    risk: 0.16,
    reasonRu: 'эстафетная доставка сообщения',
    interruptible: false,
    forceOnCrisisReflex: true,
  });
  civ.relayMessages.push(msg);
  civ.telemetry.relayMessagesSent += 1;
  return msg;
}

export function stepPhysicalRelayChains(state: WorldState): void {
  const civ = ensureCivilizationState(state);
  for (const msg of civ.relayMessages) {
    if (msg.status !== 'traveling') continue;
    const carrier = state.subjects.find((s) => s.id === msg.currentCarrierId && s.alive);
    const target = state.subjects.find((s) => s.id === msg.nextRecipientId && s.alive);
    if (!carrier) {
      msg.status = 'lost';
      msg.reasonRu = 'гонец погиб или пропал';
      civ.telemetry.relayMessagesLost += 1;
      continue;
    }
    if (!target) {
      msg.status = 'lost';
      msg.reasonRu = 'получатель недоступен';
      civ.telemetry.relayMessagesLost += 1;
      continue;
    }
    // Check refusal via loyalty & threat
    if ((carrier.loyalty ?? 0.7) < 0.2 && carrier.rzx.limbic.threat > 0.6) {
      msg.status = 'refused';
      msg.reasonRu = 'гонец отказался из-за опасности и недоверия';
      civ.telemetry.relayMessagesRefused += 1;
      continue;
    }
    updateActiveExecutionTarget(carrier, { ...target.pos }, target.id);
    if (dist2(carrier.pos, target.pos) <= 22) {
      // Chance of distortion increases with distance/stress
      if (carrier.rzx.limbic.arousal > 0.65 && !msg.distorted) {
        msg.distorted = true;
        msg.confidence = Number(Math.max(0.35, msg.confidence * 0.72).toFixed(2));
        msg.contentRu = `${msg.contentRu} [пересказано с искажением]`;
        civ.telemetry.relayMessagesDistorted += 1;
      }
      msg.hops.push(target.id);
      msg.lastHopTick = state.tick;
      if (target.id === msg.finalRecipientId) {
        msg.status = 'delivered';
        msg.reasonRu = `доставлено физически (${msg.hops.length - 1} пер.)`;
        civ.telemetry.relayMessagesDelivered += 1;
      }
    }
  }
  if (civ.relayMessages.length > 60) {
    civ.relayMessages = civ.relayMessages.filter((m) => m.status === 'traveling').concat(
      civ.relayMessages.filter((m) => m.status !== 'traveling').slice(-20),
    );
  }
}

// ============================================================================
// PHASE F: RZX SMITHY, WEAPON & ARMOR DESIRE (NEVER FREE ITEMS!)
// ============================================================================

export function stepRzxForgingAndEquipmentDesire(state: WorldState): void {
  const civ = ensureCivilizationState(state);
  const se = ensureSettlementEconomy(state);
  const living = state.subjects.filter((s) => s.alive);

  for (const hub of state.hubs) {
    if ((civ.hubLifecycle[hub.id]?.status ?? 'active') !== 'active') continue;
    const sp: SpeciesId = hub.foundingSpecies ?? 'human';
    if (sp === 'undead') continue;
    const residents = living.filter((s) => s.homeHubId === hub.id);
    if (residents.length === 0) continue;

    const avgThreat = residents.reduce((a, r) => a + r.rzx.limbic.threat, 0) / residents.length;
    const hasSmithy = se.projects.some(
      (p) => p.hubId === hub.id && (p.buildingType === 'smithy' || p.buildingType === 'great_smithy') && p.status !== 'ruined' && p.status !== 'abandoned',
    );
    // Propose smithy when hub faces threat or needs metallic tools/weapons
    if (!hasSmithy && avgThreat >= 0.34 && (hub.stores.timber ?? 0) >= 18 && (hub.stores.stone ?? 0) >= 16) {
      const proposer = residents[0];
      const projRes = proposeConstructionProject(
        state,
        hub,
        proposer,
        'smithy',
        'autonomous_npc',
        'угроза и потребность в оружии/броне',
        {
          need: 'вооружение и защита поселения',
          perception: `средняя угроза=${avgThreat.toFixed(2)}`,
          memoryOrKnowledge: 'smithing',
          rzxState: `threat=${avgThreat.toFixed(2)}`,
          intent: 'построить кузницу для инструментов, оружия и брони',
          resourceRequest: 'дерево и камень со склада',
          projectNote: 'наличие материалов при растущей угрозе',
        },
      );
      if (projRes.ok && projRes.project) {
        civ.telemetry.forgingProposals += 1;
        pushCivTrace(civ, {
          tick: state.tick,
          domain: 'material',
          actorId: proposer.id,
          stimulus: `средняя угроза=${avgThreat.toFixed(2)}`,
          decision: 'проект строительства кузницы',
          outcome: `создан проект ${projRes.project.projectId}`,
        });
      }
    }

    // Encourage unarmed threatened residents to craft primitive/iron gear & equip owned items
    for (const npc of residents.slice(0, 6)) {
      const inv = se.inventories[npc.id];
      if (!inv) continue;
      if (!inv.equipment.weaponInstanceId && (npc.rzx.limbic.threat >= 0.3 || (npc.aggression ?? 0) >= 0.45)) {
        const recipeId =
          hasSmithy && (se.settlementInventories[hub.id]?.stocks.metal ?? 0) >= 1 && RECIPE_CATALOG.craft_iron_dagger
            ? 'craft_iron_dagger'
            : (hub.stores.timber ?? 0) >= 2 && RECIPE_CATALOG.craft_wooden_club
              ? 'craft_wooden_club'
              : null;
        if (recipeId) {
          const crafted = executeCraftRecipe(state, npc, hub, recipeId);
          if (crafted.ok) {
            civ.telemetry.forgingProposals += 1;
            const createdItem = inv.items[inv.items.length - 1];
            if (createdItem && ITEM_CATALOG[createdItem.itemId]?.slot) {
              const eq = equipItemFromInventory(state, npc.id, createdItem.instanceId);
              if (eq.ok) civ.telemetry.itemsEquippedFromCiv += 1;
            }
          }
        }
      }
    }
  }
}

// ============================================================================
// PHASE G: NATURAL RECOVERY, UNDEAD REPAIR & UNIVERSAL TREATMENT LIFECYCLE
// ============================================================================

export function proposeTreatment(
  state: WorldState,
  patient: Subject,
  healer: Subject,
  method: TreatmentMethod,
  targetPart?: BodyPartId,
): TreatmentCase | null {
  if (!patient.alive || !healer.alive) return null;
  const civ = ensureCivilizationState(state);
  const existing = civ.treatments.find((t) => t.patientId === patient.id && (t.status === 'proposed' || t.status === 'preparing' || t.status === 'in_progress'));
  if (existing) return null;

  const isUndead = (patient.species ?? patient.biology?.species ?? 'human') === 'undead';
  if (isUndead && method !== 'undead_bone_repair' && method !== 'bone_setting') return null;

  const tc: TreatmentCase = {
    id: `treat-${state.nextId++}`,
    patientId: patient.id,
    healerId: healer.id,
    method,
    targetPart,
    status: 'proposed',
    progress: 0,
    durationTicks: method === 'undead_bone_repair' ? 10 : method === 'bone_setting' ? 12 : method === 'herbs' ? 8 : 6,
    requiredTimber: method === 'undead_bone_repair' ? 1 : 0,
    requiredGrain: method === 'herbs' || method === 'tincture' ? 0.5 : 0,
    createdTick: state.tick,
    lastTick: state.tick,
    reasonRu: healer.id === patient.id ? 'самопомощь' : `помощь от ${healer.name}`,
  };
  civ.treatments.push(tc);
  civ.telemetry.treatmentsProposed += 1;
  return tc;
}

export function stepHealthRecoveryAndTreatments(state: WorldState, dt: number): void {
  const civ = ensureCivilizationState(state);
  const living = state.subjects.filter((s) => s.alive);

  // 1. Living biological natural regeneration (NO regeneration when starving/exhausted! NO undead regen!)
  for (const s of living) {
    const sp: SpeciesId = s.species ?? s.biology?.species ?? 'human';
    const inj = ensureInjuryState(civ, s.id);
    if (sp === 'undead') continue;

    // Bleeding slowly worsens integrity if untreated
    if (inj.bleeding > 0.02) {
      s.integrity = clamp01(s.integrity - inj.bleeding * 0.008 * dt);
      inj.bleeding = Math.max(0, inj.bleeding - 0.004 * dt);
    }
    const age = ensureNpcAgeProfile(state, s);
    const phys = s.physiology;
    const wellFed = s.energy >= 0.45 && s.hydration >= 0.45;
    const safeAndRested = s.rzx.limbic.threat < 0.4 && s.fatigue < 0.65;
    const physStable =
      !phys ||
      (phys.bleedRate < 0.04 &&
        phys.bloodVolume >= 0.45 &&
        phys.consciousness !== 'unconscious');
    if (
      wellFed &&
      safeAndRested &&
      physStable &&
      (s.integrity < 0.99 || inj.pain > 0.02 || Object.values(inj.parts).some((v) => v > 0.02))
    ) {
      // Calibrated ~10x slower than legacy 0.006/dt — natural healing requires nourishment, hydration, rest, and stopped bleeding.
      const bandageBonus = phys && phys.bandagedTick !== undefined && state.tick - phys.bandagedTick <= 180 ? 1.35 : 1.0;
      const rate =
        0.00055 *
        age.body.recoveryMult *
        (s.rzx.sharedIntent.actionKind === 'rest' ? 1.75 : 1.0) *
        bandageBonus *
        dt;
      s.integrity = clamp01(s.integrity + rate);
      inj.pain = Math.max(0, inj.pain - rate * 2.0);
      for (const k of Object.keys(inj.parts) as BodyPartId[]) {
        inj.parts[k] = Math.max(0, inj.parts[k] - rate * 1.35);
      }
      inj.lastRecoveryTick = state.tick;
      civ.telemetry.naturalRecoveries += 1;
    }

    // Propose treatment automatically when injured & helper/self can act
    const worstPart = (Object.entries(inj.parts) as Array<[BodyPartId, number]>).sort((a, b) => b[1] - a[1])[0];
    if ((s.integrity < 0.72 || (worstPart && worstPart[1] > 0.25) || inj.bleeding > 0.15) && !civ.treatments.some((t) => t.patientId === s.id && t.status !== 'completed' && t.status !== 'failed')) {
      const healer = living
        .filter((h) => h.id !== s.id && h.factionId === s.factionId && dist2(h.pos, s.pos) <= 28 && h.energy >= 0.4 && h.rzx.limbic.threat < 0.5 && h.physiology?.consciousness !== 'unconscious')
        .sort((a, b) => ((s.relations[b.id]?.trust ?? 0.5) - (s.relations[a.id]?.trust ?? 0.5)))[0];
      if (healer) {
        proposeTreatment(state, s, healer, worstPart && worstPart[1] > 0.45 ? 'bone_setting' : 'bandage', worstPart?.[0]);
      } else if (s.physiology?.consciousness !== 'unconscious') {
        proposeTreatment(state, s, s, 'rest', worstPart?.[0]);
      }
    }
  }

  // Undead bone/part repair proposal (strictly requires ally or timber/stone!)
  for (const u of living.filter((s) => (s.species ?? s.biology?.species) === 'undead')) {
    if (u.integrity >= 0.75) continue;
    const ally = living.find((o) => o.id !== u.id && (o.species ?? o.biology?.species) === 'undead' && dist2(o.pos, u.pos) <= 24);
    if (ally) proposeTreatment(state, u, ally, 'undead_bone_repair');
  }

  // 2. Step unified Treatment/Recovery lifecycle (requires physical proximity & time!)
  for (const tc of civ.treatments) {
    if (tc.status === 'completed' || tc.status === 'failed') continue;
    const patient = state.subjects.find((s) => s.id === tc.patientId && s.alive);
    const healer = state.subjects.find((s) => s.id === tc.healerId && s.alive);
    if (!patient || !healer || healer.physiology?.consciousness === 'unconscious') {
      tc.status = 'failed';
      tc.reasonRu = 'пациент или лекарь погиб / без сознания';
      civ.telemetry.treatmentsFailed += 1;
      continue;
    }
    if (patient.id !== healer.id && dist2(patient.pos, healer.pos) > 18) {
      requestNpcDirective(state, healer, {
        proposerModule: 'civilization:treatment',
        actionKind: 'converse',
        intentCategory: 'rescue',
        targetId: patient.id,
        targetPos: { ...patient.pos },
        priority: 0.84,
        expectedOutcome: 0.82,
        risk: 0.14,
        reasonRu: `лечение ${patient.name}`,
        forceOnCrisisReflex: true,
      });
      tc.status = 'preparing';
      continue;
    }
    // Check material cost once before starting
    if (tc.status === 'proposed' || tc.status === 'preparing') {
      const hub = state.hubs.find((h) => h.id === healer.homeHubId);
      if ((tc.requiredTimber ?? 0) > 0 && (!hub || (hub.stores.timber ?? 0) < (tc.requiredTimber ?? 0))) {
        tc.status = 'failed';
        tc.reasonRu = 'нет дерева для ремонта костей/шины';
        civ.telemetry.treatmentsFailed += 1;
        continue;
      }
      if ((tc.requiredTimber ?? 0) > 0 && hub) hub.stores.timber -= tc.requiredTimber!;
      tc.status = 'in_progress';
    }
    tc.progress = clamp01(tc.progress + dt / Math.max(2, tc.durationTicks));
    tc.lastTick = state.tick;
    if (tc.progress >= 1) {
      const inj = ensureInjuryState(civ, patient.id);
      const isUndead = tc.method === 'undead_bone_repair';
      patient.integrity = clamp01(patient.integrity + (isUndead ? 0.28 : 0.14));
      inj.bleeding = Math.max(0, inj.bleeding - 0.55);
      inj.pain = Math.max(0, inj.pain - 0.35);
      if (tc.targetPart) inj.parts[tc.targetPart] = Math.max(0, inj.parts[tc.targetPart] - 0.45);
      if (patient.physiology && !isUndead) {
        patient.physiology.bleedRate = Math.max(0, patient.physiology.bleedRate * (tc.method === 'bandage' ? 0.15 : 0.45));
        if (tc.method === 'bandage' || tc.method === 'herbs' || tc.method === 'tincture') {
          patient.physiology.bandagedTick = state.tick;
          patient.physiology.bandageQuality = Math.max(patient.physiology.bandageQuality, tc.method === 'tincture' ? 0.92 : 0.78);
        }
      }
      tc.status = 'completed';
      civ.telemetry.treatmentsCompleted += 1;
      if (isUndead) civ.telemetry.undeadRepairs += 1;
    }
  }
  if (civ.treatments.length > 60) {
    civ.treatments = civ.treatments.filter((t) => t.status !== 'completed' && t.status !== 'failed').concat(
      civ.treatments.filter((t) => t.status === 'completed' || t.status === 'failed').slice(-20),
    );
  }
}

// ============================================================================
// UNIFIED STEP & 8-DOMAIN OBSERVATORY SNAPSHOT
// ============================================================================

export function stepCivilizationReconstruction(
  state: WorldState,
  dt: number,
  createExpFn: ExpeditionCreatorFn,
): void {
  const civ = ensureCivilizationState(state);
  stepAgeAndBiology(state, dt);
  stepFoundingEfforts(state);
  stepPhysicalRelayChains(state);
  stepHealthRecoveryAndTreatments(state, dt);

  if (state.tick - civ.lastStepTick < 6 && civ.lastStepTick >= 0) return;
  civ.lastStepTick = state.tick;

  stepSettlementLifecycleAndInfra(state);
  stepAutonomousExpeditionsCycle(state, createExpFn);
  stepRzxForgingAndEquipmentDesire(state);

  // Sampled individual migration evaluation (keep high performance at large scale)
  const living = state.subjects.filter((s) => s.alive);
  const sampleCount = Math.min(living.length, 20);
  const offset = living.length > 0 ? (state.tick * 7) % living.length : 0;
  for (let i = 0; i < sampleCount; i++) {
    evaluateIndividualMigration(state, living[(offset + i) % living.length]);
  }
  // Independent & schism groups organically coalesce, gather starter supplies, and found settlements!
  stepIndependentGroupFormationAndFounding(state);

  // Active age-gated cultural/skill meme transmission between nearby hub peers
  if (state.tick % 12 === 0 && living.length >= 2) {
    const teacherSample = Math.min(living.length, 6);
    for (let i = 0; i < teacherSample; i++) {
      const teacher = living[(offset + i * 3) % living.length];
      const learner = living.find(
        (o) => o.id !== teacher.id && o.homeHubId === teacher.homeHubId && dist2(o.pos, teacher.pos) <= 18,
      );
      if (!learner) continue;
      let bestSkill = 'forage';
      let bestVal = 0;
      for (const [k, v] of Object.entries(teacher.experience)) {
        if ((v ?? 0) > bestVal) {
          bestVal = v ?? 0;
          bestSkill = k;
        }
      }
      if (bestVal > 0.12) {
        transmitCulturalMemeWithAge(state, teacher, learner, bestSkill, 'co_work');
      }
    }
  }
}

export function buildCivilizationReconstructionSnapshot(state: WorldState) {
  const civ = ensureCivilizationState(state);
  const se = ensureSettlementEconomy(state);
  const pe = ensurePhysicalEconomy(state);
  const mc = ensureMaterialCultureState(state);
  const wa = ensureWorldAutonomyState(state);
  const pop = classifyPopulationCategories(state);

  let weaponsOwned = 0;
  let weaponsEquipped = 0;
  let armorOwned = 0;
  let armorEquipped = 0;
  for (const inv of Object.values(se.inventories ?? {})) {
    for (const it of inv.items) {
      const cat = ITEM_CATALOG[it.itemId]?.category;
      if (cat === 'weapon') weaponsOwned += 1;
      if (cat === 'armor') armorOwned += 1;
    }
    if (inv.equipment.weaponInstanceId) weaponsEquipped += 1;
    if (inv.equipment.armorInstanceId) armorEquipped += 1;
  }

  return {
    tick: state.tick,
    population: pop,
    settlements: {
      active: state.hubs.filter((h) => (civ.hubLifecycle[h.id]?.status ?? 'active') === 'active').length,
      declining: Object.values(civ.hubLifecycle).filter((l) => l.status === 'declining').length,
      abandoned: Object.values(civ.hubLifecycle).filter((l) => l.status === 'abandoned').length,
      ruined: Object.values(civ.hubLifecycle).filter((l) => l.status === 'ruined').length,
      archivedCount: civ.archivedHubs.length,
      foundedTotal: civ.telemetry.settlementsFounded,
      recolonizedTotal: civ.telemetry.settlementsRecolonized,
      activeFoundingEfforts: civ.foundingEfforts.filter((e) => e.stage !== 'established' && e.stage !== 'abandoned').length,
      infraRepairs: `${civ.telemetry.infraRepairsDone}/${civ.telemetry.infraRepairsAssigned}`,
      infraDismantles: `${civ.telemetry.infraDismantlesDone}/${civ.telemetry.infraDismantlesAssigned}`,
      waMaintained: wa.telemetry.buildingsMaintainedCount,
      waDemolished: wa.telemetry.buildingsDemolishedCount,
    },
    expeditions: {
      total: state.expeditions?.length ?? 0,
      traveling: (state.expeditions ?? []).filter((e) => e.status === 'traveling').length,
      proposed: civ.telemetry.autonomousExpeditionsProposed,
      launched: civ.telemetry.autonomousExpeditionsLaunched,
      refused: civ.telemetry.autonomousExpeditionsRefused,
      detached: civ.telemetry.expeditionsAutonomousDetach,
      rejectionReasons: { ...civ.telemetry.expeditionRejectionReasons },
    },
    economy: {
      grainHarvested: Number((pe.telemetry.grainHarvested ?? 0).toFixed(1)),
      grainDelivered: Number((pe.telemetry.grainDelivered ?? 0).toFixed(1)),
      freeProdAttempts: pe.telemetry.legacyFaucetBlockedCount ?? 0,
      trades: mc.trades.length,
      craftsCompleted: se.telemetry.craftsCompleted ?? 0,
    },
    communication: {
      relaySent: civ.telemetry.relayMessagesSent,
      relayDelivered: civ.telemetry.relayMessagesDelivered,
      relayDistorted: civ.telemetry.relayMessagesDistorted,
      relayRefused: civ.telemetry.relayMessagesRefused,
      relayLost: civ.telemetry.relayMessagesLost,
      activeRelays: civ.relayMessages.filter((m) => m.status === 'traveling').length,
    },
    materialCulture: {
      weaponsOwned,
      weaponsEquipped,
      armorOwned,
      armorEquipped,
      forgingProposals: civ.telemetry.forgingProposals,
      itemsEquippedFromCiv: civ.telemetry.itemsEquippedFromCiv,
      smithies: se.projects.filter((p) => p.buildingType === 'smithy' || p.buildingType === 'great_smithy').length,
    },
    healthAndCombat: {
      localizedInjuries: civ.telemetry.localizedInjuries,
      unarmedBruises: civ.telemetry.unarmedBruises,
      weaponCriticalHits: civ.telemetry.weaponCriticalHits,
      armorMitigatedHits: civ.telemetry.armorMitigatedHits,
      naturalRecoveries: civ.telemetry.naturalRecoveries,
      undeadRepairs: civ.telemetry.undeadRepairs,
      treatmentsProposed: civ.telemetry.treatmentsProposed,
      treatmentsCompleted: civ.telemetry.treatmentsCompleted,
      treatmentsFailed: civ.telemetry.treatmentsFailed,
      activeTreatments: civ.treatments.filter((t) => t.status === 'in_progress' || t.status === 'preparing').length,
    },
    telemetry: { ...civ.telemetry },
    recentMigrations: civ.migrationEvents.slice(-8).reverse(),
    recentTraces: civ.traces.slice(-14).reverse(),
  };
}
