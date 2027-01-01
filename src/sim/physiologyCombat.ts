/**
 * RZX — Integrated Physiology, Directional Combat, Collisions, Violence Filter & Post-Combat Behavior
 *
 * Parts III, IV, V, XII & XIV (§4–9, §16, §18–19):
 * - Independent blood pool (`bloodVolume`), active bleeding (`bleedRate`), controlled ~10x slower natural regen,
 *   extensible bandaging/treatment lifecycle, weakening tiers, consciousness (`alert`..`unconscious`).
 * - Falls, knockdown, prone vulnerability (geometry + hit zone + repeat strikes), rising attempts & prone actions.
 * - Directional melee strike geometry (facing cone, reach, misses, incidental bystander hits), multi-factor strike
 *   power (body + HESOL anger force vs control trade-off + skill), physical character separation/collisions,
 *   and physical multi-attacker encirclement & balance suppression (unarmed crowd vs armored warrior).
 * - 5-layer RZX violence motivation filter, weapon search via existing `intentSearch.ts`, dynamic intent
 *   re-evaluation when target moves/escapes, and post-combat emergent behavior with divergent witness opinions.
 *
 * Architectural Invariants:
 * - Zero parallel decision brains: all voluntary actions commit via `requestNpcDirective` / `SharedIntent` / `intentSearch`.
 * - Zero `Math.random()`: 100% deterministic.
 * - Zero non-military LOD (`nonMilitaryLod === 0`), O(local-cell) spatial grid for collisions at 1000+ NPCs.
 */

import {
  type BodyHitZone,
  type BodyPhysiologyState,
  type CausalEvent,
  type CombatIncidentRecord,
  type IntegratedBehaviorState,
  type SocialInteractionMemoryEntry,
  type SpeciesId,
  type Subject,
  type Vec2,
  type WorldState,
} from './types';
import {
  abandonSharedIntent,
  commitExecutionFeedback,
  encodeMemory,
  evaluateCompetingMotivations,
  ingestCognitiveSignal,
  requestNpcDirective,
  reviseSharedIntent,
  suspendSharedIntent,
} from './brainCore';
import { ensureMultiDimRelation, triggerEmotionalReaction } from './hesolEmotions';
import { emitSemanticMessage } from './relationalCommunication';
import { getOrCreateReputation } from './socialEpistemicsJustice';
import {
  applyLocalizedCombatInjury,
  ensureCivilizationState,
  ensureInjuryState,
  proposeTreatment,
} from './civilizationReconstruction';
import { getEquippedCombatBonuses, wearEquippedGear } from './settlementEconomy';
import { getSearchVisualRange, startSearchDossier } from './intentSearch';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function getHesolEmotionIntensity(npc: Subject, kind: string): number {
  const reactions = npc.rzx?.hesol?.reactions;
  if (!reactions) return 0;
  let maxI = 0;
  for (let i = 0; i < reactions.length; i++) {
    if (reactions[i].kind === kind && reactions[i].intensity > maxI) {
      maxI = reactions[i].intensity;
    }
  }
  return maxI;
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

// === 1. Integrated Behavior State & Physiology Initializers ===

export function createInitialIntegratedBehaviorState(): IntegratedBehaviorState {
  return {
    combatIncidents: [],
    introductions: [],
    brokerageByNpc: {},
    achievementStories: [],
    socialMemoryByNpc: {},
    knownLinksByNpc: {},
    dialogueChannels: [],
    dialogueEvents: [],
    telemetry: {
      fallsTotal: 0,
      unconsciousTotal: 0,
      riseAttemptsTotal: 0,
      riseSuccessTotal: 0,
      bandagesCompleted: 0,
      directionalStrikesTotal: 0,
      directionalMissesTotal: 0,
      incidentalHitsTotal: 0,
      proneStrikesTotal: 0,
      multiAttackerSuppressions: 0,
      collisionSeparations: 0,
      weaponSearchesStarted: 0,
      intentRevisionsTotal: 0,
      introductionsTotal: 0,
      achievementsShared: 0,
      boastBacklashes: 0,
      truthWorsenedRelations: 0,
      lieTemporarilyImproved: 0,
      floorInterruptions: 0,
      floorYields: 0,
      groupAddresses: 0,
      refusalsToListen: 0,
      postCombatHealerSearches: 0,
      postCombatRevengeIntents: 0,
      witnessDivergences: 0,
    },
  };
}

export function ensureIntegratedBehaviorState(state: WorldState): IntegratedBehaviorState {
  if (!state.integratedBehavior) {
    state.integratedBehavior = createInitialIntegratedBehaviorState();
  }
  return state.integratedBehavior;
}

export function createInitialPhysiologyState(species: SpeciesId = 'human'): BodyPhysiologyState {
  const isUndead = species === 'undead';
  return {
    bloodVolume: isUndead ? 0 : 1.0,
    bleedRate: 0,
    balance: 1.0,
    posture: 'standing',
    consciousness: 'alert',
    weaknessTier: 'normal',
    fallCount: 0,
    lastFallTick: -100,
    riseAttempts: 0,
    lastRiseAttemptTick: -100,
    bandagedTick: -100,
    bandageQuality: 0,
    bandagingProgress: 0,
    lastStrikeTick: -100,
    combatShock: 0,
    naturalRegenRatePerSec: 0,
    physicalLimits: [],
  };
}

export function ensurePhysiologyState(npc: Subject): BodyPhysiologyState {
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  if (!npc.physiology) {
    npc.physiology = createInitialPhysiologyState(sp);
  }
  return npc.physiology;
}

export function recordSocialMemoryEntry(
  state: WorldState,
  observerId: string,
  entry: Omit<SocialInteractionMemoryEntry, 'id'>,
): SocialInteractionMemoryEntry {
  const ib = ensureIntegratedBehaviorState(state);
  if (!ib.socialMemoryByNpc[observerId]) ib.socialMemoryByNpc[observerId] = [];
  const full: SocialInteractionMemoryEntry = {
    ...entry,
    id: `smem-${state.nextId++}`,
  };
  ib.socialMemoryByNpc[observerId].push(full);
  if (ib.socialMemoryByNpc[observerId].length > 48) {
    ib.socialMemoryByNpc[observerId].splice(0, ib.socialMemoryByNpc[observerId].length - 48);
  }
  return full;
}

export function registerUnifiedCausalEvent(
  state: WorldState,
  ev: Omit<CausalEvent, 'id' | 'tick' | 'day' | 'timeLabel'>,
): CausalEvent {
  const h = Math.floor(state.hourOfDay) % 24;
  const m = Math.floor((state.hourOfDay - Math.floor(state.hourOfDay)) * 60);
  const full: CausalEvent = {
    ...ev,
    id: `cev-${state.nextId++}`,
    tick: state.tick,
    day: state.day,
    timeLabel: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  };
  state.causalLog.push(full);
  if (state.causalLog.length > 160) {
    state.causalLog.splice(0, state.causalLog.length - 160);
  }
  return full;
}

// === 2. Physiology: Blood, Weakening, Consciousness & Controlled Natural Recovery ===

export interface PhysiologyCapabilities {
  moveMult: number;
  combatMult: number;
  canActVoluntarily: boolean;
  canStand: boolean;
  weaknessTier: BodyPhysiologyState['weaknessTier'];
  limits: string[];
}

export function evaluatePhysiologyCapabilities(state: WorldState, npc: Subject): PhysiologyCapabilities {
  const phys = ensurePhysiologyState(npc);
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const isUndead = sp === 'undead';
  const civ = ensureCivilizationState(state);
  const inj = ensureInjuryState(civ, npc.id);

  const limits: string[] = [];
  if (!isUndead) {
    if (phys.bleedRate >= 0.12) limits.push('bleeding');
    if (phys.bloodVolume < 0.72) limits.push('blood_loss');
    if (npc.energy < 0.28) limits.push('hungry');
    if (npc.hydration < 0.28) limits.push('dehydrated');
    if (npc.fatigue > 0.78) limits.push('exhausted');
    if (inj.pain > 0.35) limits.push('pain');
  }
  if (inj.parts.left_leg > 0.35 || inj.parts.right_leg > 0.35) limits.push('leg_injury');
  if (inj.parts.left_arm > 0.35 || inj.parts.right_arm > 0.35) limits.push('arm_injury');
  if (phys.posture === 'prone' || phys.posture === 'trying_to_rise') limits.push('prone');
  if (phys.posture === 'incapacitated') limits.push('incapacitated');
  if (phys.consciousness === 'unconscious') limits.push('unconscious');
  else if (phys.consciousness === 'semiconscious') limits.push('semiconscious');
  else if (phys.consciousness === 'dazed') limits.push('dazed');

  phys.physicalLimits = limits;

  if (phys.consciousness === 'unconscious' || phys.posture === 'incapacitated') {
    phys.weaknessTier = 'collapsed';
    return {
      moveMult: 0,
      combatMult: 0,
      canActVoluntarily: false,
      canStand: false,
      weaknessTier: 'collapsed',
      limits,
    };
  }

  const bloodFactor = isUndead ? 1 : clamp01(0.25 + phys.bloodVolume * 0.75);
  const hungerFactor = isUndead ? 1 : clamp01(0.45 + npc.energy * 0.55);
  const thirstFactor = isUndead ? 1 : clamp01(0.42 + npc.hydration * 0.58);
  const fatigueFactor = isUndead ? 1 : clamp01(1 - npc.fatigue * 0.48);
  const painFactor = isUndead ? 1 : clamp01(1 - inj.pain * 0.35);
  const postureMoveMult =
    phys.posture === 'prone'
      ? 0.22 // crawling
      : phys.posture === 'trying_to_rise'
        ? 0.1
        : phys.posture === 'staggered'
          ? 0.62
          : 1.0;
  const postureCombatMult =
    phys.posture === 'prone'
      ? 0.38
      : phys.posture === 'trying_to_rise'
        ? 0.25
        : phys.posture === 'staggered'
          ? 0.72
          : 1.0;

  const combined =
    bloodFactor *
    hungerFactor *
    thirstFactor *
    fatigueFactor *
    painFactor *
    clamp01(0.35 + npc.integrity * 0.65);

  const weaknessTier: BodyPhysiologyState['weaknessTier'] =
    combined < 0.34 || (!isUndead && phys.bloodVolume < 0.38)
      ? 'critical'
      : combined < 0.66 || (!isUndead && phys.bloodVolume < 0.68)
        ? 'weakened'
        : 'normal';
  phys.weaknessTier = weaknessTier;

  return {
    moveMult: Math.max(0.08, combined * postureMoveMult),
    combatMult: Math.max(0.12, combined * postureCombatMult),
    canActVoluntarily: phys.consciousness === 'alert' || phys.consciousness === 'dazed',
    canStand:
      phys.consciousness !== 'semiconscious' &&
      (isUndead || (phys.bloodVolume >= 0.28 && npc.fatigue < 0.94 && inj.pain < 0.88)),
    weaknessTier,
    limits,
  };
}

/**
 * Apply physical knockdown / fall as a real physical event (Part III §5).
 */
export function applyKnockdownOrFall(
  state: WorldState,
  npc: Subject,
  causeRu: string,
  impactSeverity = 0.25,
  attackerId?: string,
): void {
  const phys = ensurePhysiologyState(npc);
  const ib = ensureIntegratedBehaviorState(state);
  const wasStanding = phys.posture === 'standing' || phys.posture === 'staggered';
  phys.posture = 'prone';
  phys.balance = 0;
  phys.lastFallTick = state.tick;
  phys.lastFallCause = causeRu;
  if (wasStanding) {
    phys.fallCount += 1;
    ib.telemetry.fallsTotal += 1;
  }

  // Minor physical impact damage from hitting the ground
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const fallDmg = clamp01(impactSeverity * 0.12);
  if (fallDmg > 0.01) {
    npc.integrity = Math.max(0.02, clamp01(npc.integrity - fallDmg));
  }
  phys.combatShock = clamp01(phys.combatShock + impactSeverity * 0.45);
  if (sp !== 'undead' && impactSeverity >= 0.55 && phys.consciousness === 'alert') {
    phys.consciousness = 'dazed';
  }

  // Chance to lose grip on weapon on hard fall while dazed/exhausted
  const se = state.settlementEconomy as
    | { inventories?: Record<string, { equipment?: { weaponInstanceId?: string } }> }
    | undefined;
  const inv = se?.inventories?.[npc.id];
  if (inv?.equipment?.weaponInstanceId && impactSeverity >= 0.65 && (phys.consciousness !== 'alert' || npc.fatigue > 0.65)) {
    phys.droppedWeaponId = inv.equipment.weaponInstanceId;
  }

  if (npc.rzx) {
    ingestCognitiveSignal(
      npc,
      {
        kind: 'PhysicalInjuryReceived',
        sourceId: attackerId ?? 'fall',
        sourceModule: 'physiologyCombat:fall',
        intensity: clamp01(0.45 + impactSeverity * 0.5),
        confidence: 0.95,
        valenceHint: -0.6,
        threatHint: 0.55,
        arousalHint: 0.5,
        contextTag: `fell:${causeRu}`,
        tick: state.tick,
      },
      state.ablation?.rzxLimbicEnabled !== false,
    );
  }
}

/**
 * Attempt to rise from prone posture (§5.2) — evaluates body state, pain, blood, nearby threats & crowding.
 * Never endlessly loops a broken rise animation: records attempts & falls back to incapacitated/crawl/cry_for_help.
 */
export function attemptRiseFromProne(
  state: WorldState,
  npc: Subject,
  nearbyActors: Subject[],
): { succeeded: boolean; outcome: 'stood_up' | 'blocked_by_crowd' | 'too_weak' | 'incapacitated' | 'unconscious' } {
  const phys = ensurePhysiologyState(npc);
  const ib = ensureIntegratedBehaviorState(state);
  if (phys.consciousness === 'unconscious') {
    return { succeeded: false, outcome: 'unconscious' };
  }
  const caps = evaluatePhysiologyCapabilities(state, npc);
  phys.riseAttempts += 1;
  phys.lastRiseAttemptTick = state.tick;
  ib.telemetry.riseAttemptsTotal += 1;

  if (!caps.canStand) {
    phys.posture = phys.riseAttempts >= 3 ? 'incapacitated' : 'prone';
    commitExecutionFeedback(state, npc, {
      expected: 0.5,
      actual: 0.08,
      outcomeKind: 'blocked',
      selfCaused: false,
      actionKind: 'rest',
      intentCategory: 'retreat',
      note: 'Недостаточно сил или крови, чтобы подняться',
      externalFactor: 'physiological_weakness',
    });
    return { succeeded: false, outcome: phys.posture === 'incapacitated' ? 'incapacitated' : 'too_weak' };
  }

  // Check physical crowding / hostile pressure right on top of the downed NPC
  const pressingHostiles = nearbyActors.filter(
    (o) =>
      o.alive &&
      o.id !== npc.id &&
      dist2(o.pos, npc.pos) <= 2.4 &&
      (o.id === phys.lastAttackerId || (o.factionId !== npc.factionId && (o.aggression ?? 0) >= 0.45)),
  ).length;

  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const isUndead = sp === 'undead';
  const civ = ensureCivilizationState(state);
  const inj = ensureInjuryState(civ, npc.id);
  const legPenalty = (inj.parts.left_leg + inj.parts.right_leg) * 0.28;
  const riseChance = clamp01(
    0.78 -
      pressingHostiles * 0.22 -
      legPenalty -
      (isUndead ? 0 : (1 - phys.bloodVolume) * 0.35 + npc.fatigue * 0.25 + inj.pain * 0.22),
  );
  const roll = detRand(state.seed + state.tick * 19 + hashId(npc.id) + phys.riseAttempts * 7);

  if (pressingHostiles >= 3 || roll > riseChance) {
    phys.posture = pressingHostiles >= 2 ? 'prone' : 'trying_to_rise';
    if (!isUndead) npc.fatigue = clamp01(npc.fatigue + 0.03);
    return { succeeded: false, outcome: pressingHostiles >= 2 ? 'blocked_by_crowd' : 'too_weak' };
  }

  phys.posture = 'standing';
  phys.balance = clamp01(0.55 + (isUndead ? 0.3 : phys.bloodVolume * 0.25));
  phys.riseAttempts = 0;
  ib.telemetry.riseSuccessTotal += 1;
  commitExecutionFeedback(state, npc, {
    expected: 0.65,
    actual: 0.88,
    outcomeKind: 'success',
    selfCaused: true,
    actionKind: 'rest',
    intentCategory: 'retreat',
    note: 'Удалось подняться на ноги',
  });
  return { succeeded: true, outcome: 'stood_up' };
}

/**
 * Timed physical bandaging action (self or ally) — stops/reduces bleeding & stabilizes blood (§8).
 * Extensible to herbs, tinctures, medic skills, and future species mechanics.
 */
export function performBandagingStep(
  state: WorldState,
  healer: Subject,
  patient: Subject,
  dt: number,
  opts?: { method?: 'bandage' | 'herbs' | 'tincture'; hasMedicalSupplies?: boolean },
): { status: 'in_progress' | 'completed' | 'blocked'; progress: number; bleedAfter: number; reasonRu?: string } {
  const healerPhys = ensurePhysiologyState(healer);
  const patientPhys = ensurePhysiologyState(patient);
  const ib = ensureIntegratedBehaviorState(state);
  const spPatient: SpeciesId = patient.species ?? patient.biology?.species ?? 'human';

  if (!healer.alive || !patient.alive) {
    return { status: 'blocked', progress: 0, bleedAfter: patientPhys.bleedRate, reasonRu: 'участник мёртв' };
  }
  if (healerPhys.consciousness === 'unconscious' || healerPhys.posture === 'incapacitated') {
    return { status: 'blocked', progress: healerPhys.bandagingProgress, bleedAfter: patientPhys.bleedRate, reasonRu: 'лекарь без сознания' };
  }
  if (healer.id !== patient.id && dist2(healer.pos, patient.pos) > 4.5) {
    return { status: 'blocked', progress: healerPhys.bandagingProgress, bleedAfter: patientPhys.bleedRate, reasonRu: 'слишком далеко для перевязки' };
  }
  if (spPatient === 'undead') {
    return { status: 'blocked', progress: 0, bleedAfter: 0, reasonRu: 'нежить требует ремонта костей, а не перевязки' };
  }

  healerPhys.bandagingTargetId = patient.id;
  const durationSec = opts?.method === 'tincture' ? 3.5 : opts?.method === 'herbs' ? 4.5 : 4.0;
  const skillBonus = 1 + Math.min(0.4, (healer.experience?.heal ?? 0) * 0.08);
  healerPhys.bandagingProgress = clamp01(healerPhys.bandagingProgress + (dt * skillBonus) / durationSec);

  if (healerPhys.bandagingProgress < 1) {
    return { status: 'in_progress', progress: healerPhys.bandagingProgress, bleedAfter: patientPhys.bleedRate };
  }

  // Completed timed bandaging!
  const hasSupplies =
    opts?.hasMedicalSupplies ??
    ((healer.pack.grain ?? 0) >= 1 || (healer.pack.tools ?? 0) >= 1 || (state.hubs.find((h) => dist2(h.pos, healer.pos) <= h.radius + 14)?.stores.timber ?? 0) >= 1);
  const quality = clamp01((hasSupplies ? 0.86 : 0.62) + Math.min(0.14, (healer.experience?.heal ?? 0) * 0.03));

  const civ = ensureCivilizationState(state);
  const inj = ensureInjuryState(civ, patient.id);
  const bleedReduction = quality * (opts?.method === 'herbs' ? 0.88 : 0.82);
  patientPhys.bleedRate = Math.max(0, patientPhys.bleedRate * (1 - bleedReduction) - 0.08);
  inj.bleeding = patientPhys.bleedRate;
  patientPhys.bandagedTick = state.tick;
  patientPhys.bandageQuality = Math.max(patientPhys.bandageQuality, quality);
  // Modest stabilization (NOT instant full HP heal!)
  inj.pain = Math.max(0, inj.pain - 0.14 * quality);
  if (opts?.method === 'herbs' || opts?.method === 'tincture') {
    patient.integrity = clamp01(patient.integrity + 0.06 * quality);
  }
  healerPhys.bandagingProgress = 0;
  healerPhys.bandagingTargetId = undefined;
  healer.experience.heal = (healer.experience.heal ?? 0) + 1;
  ib.telemetry.bandagesCompleted += 1;

  if (healer.id !== patient.id) {
    const rel = ensureMultiDimRelation(patient, healer.id, state.tick);
    rel.trust = clamp01(rel.trust + 0.14);
    rel.familiarity = clamp01(rel.familiarity + 0.1);
    rel.resentment = clamp01((rel.resentment ?? 0) - 0.12);
    rel.lastInteractionTick = state.tick;
    rel.sharedEvents += 1;

    if (state.ablation?.hesolEnabled !== false) {
      triggerEmotionalReaction(state, patient, {
        kind: 'gratitude',
        blendedWith: 'relief',
        intensity: 0.65,
        origin: `bandaged_by:${healer.id}`,
        targetId: healer.id,
      });
    }
    recordSocialMemoryEntry(state, patient.id, {
      tick: state.tick,
      kind: 'bandaged',
      actorId: healer.id,
      targetId: patient.id,
      valence: 0.8,
      confidence: 0.96,
      sourceId: 'self',
      summaryRu: `${healer.name} перевязал рану и остановил кровотечение`,
    });
    recordSocialMemoryEntry(state, healer.id, {
      tick: state.tick,
      kind: 'helped',
      actorId: healer.id,
      targetId: patient.id,
      valence: 0.55,
      confidence: 0.96,
      sourceId: 'self',
      summaryRu: `Помог перевязать раненого ${patient.name}`,
    });
  }

  commitExecutionFeedback(state, healer, {
    expected: 0.75,
    actual: quality,
    outcomeKind: 'success',
    selfCaused: true,
    actionKind: 'rest',
    intentCategory: 'rescue',
    note: healer.id === patient.id ? 'Перевязал собственную рану' : `Перевязал рану ${patient.name}`,
  });

  return { status: 'completed', progress: 1, bleedAfter: patientPhys.bleedRate };
}

/**
 * Step physiological continuity for one NPC: bleeding -> blood loss -> weakening -> unconsciousness -> death,
 * plus strictly gated slow biological blood & integrity recovery (~10x slower than legacy regen).
 */
export function stepSubjectPhysiology(
  state: WorldState,
  npc: Subject,
  nearbyActors: Subject[],
  dt: number,
): void {
  if (!npc.alive) return;
  const phys = ensurePhysiologyState(npc);
  const ib = ensureIntegratedBehaviorState(state);
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const isUndead = sp === 'undead';
  const civ = ensureCivilizationState(state);
  const inj = ensureInjuryState(civ, npc.id);

  // Sync bleeding rate bidirectionally with CivilizationReconstruction localized injuries
  const syncedBleed = Math.max(phys.bleedRate, inj.bleeding);
  phys.bleedRate = clamp01(syncedBleed);
  inj.bleeding = phys.bleedRate;

  // Combat shock decays gradually
  phys.combatShock = Math.max(0, phys.combatShock - 0.045 * dt);

  if (!isUndead) {
    // 1. Active bleeding drains independent Blood Volume!
    if (phys.bleedRate > 0.005) {
      const bandageMitigation = state.tick - phys.bandagedTick < 180 ? 1 - phys.bandageQuality * 0.72 : 1;
      const effectiveBleed = phys.bleedRate * bandageMitigation;
      phys.bloodVolume = clamp01(phys.bloodVolume - effectiveBleed * 0.036 * dt);
      // Severe bleeding increases fatigue and pain
      npc.fatigue = clamp01(npc.fatigue + effectiveBleed * 0.015 * dt);
      // Minor cuts (< 0.22) clot slowly on their own; arterial/heavy bleeding (>= 0.22) barely clots without bandaging!
      const clotRate = phys.bleedRate < 0.22 ? 0.0045 : 0.0005;
      phys.bleedRate = Math.max(0, phys.bleedRate - clotRate * dt);
      inj.bleeding = phys.bleedRate;
    }

    // 2. Consciousness transitions from distinct physiological causes (blood, pain, head trauma, dehydration, starvation)
    const prevConsc = phys.consciousness;
    const headTrauma = inj.parts.head ?? 0;
    const consciousnessScore = clamp01(
      phys.bloodVolume * 0.44 +
        npc.integrity * 0.26 +
        npc.hydration * 0.12 +
        npc.energy * 0.1 +
        (1 - npc.fatigue) * 0.08 -
        headTrauma * 0.28 -
        inj.pain * 0.14 -
        phys.combatShock * 0.18,
    );

    if (phys.bloodVolume <= 0.22 || npc.integrity <= 0.14 || consciousnessScore <= 0.22) {
      phys.consciousness = 'unconscious';
    } else if (phys.bloodVolume <= 0.36 || consciousnessScore <= 0.38) {
      phys.consciousness = 'semiconscious';
    } else if (phys.bloodVolume <= 0.54 || phys.combatShock >= 0.45 || consciousnessScore <= 0.55) {
      phys.consciousness = 'dazed';
    } else {
      phys.consciousness = 'alert';
    }

    if (phys.consciousness === 'unconscious' && prevConsc !== 'unconscious') {
      ib.telemetry.unconsciousTotal += 1;
      if (phys.posture === 'standing' || phys.posture === 'staggered') {
        applyKnockdownOrFall(state, npc, phys.bloodVolume <= 0.25 ? 'кровопотеря' : 'потеря сознания', 0.35);
      }
      suspendSharedIntent(npc, 'потеря сознания');
      registerUnifiedCausalEvent(state, {
        kind: 'signal',
        actorIds: [npc.id],
        initiatorId: npc.id,
        location: { ...npc.pos },
        causeIds: [],
        action: 'loss_of_consciousness',
        physicalResult: `blood=${phys.bloodVolume.toFixed(2)}, integrity=${npc.integrity.toFixed(2)}`,
        objectiveSummary: `${npc.name} потерял сознание (кровь ${Math.round(phys.bloodVolume * 100)}%, здоровье ${Math.round(npc.integrity * 100)}%).`,
        perceivedSummary: 'Физиологический коллапс остановил обычный цикл RZX.',
        mechanism: 'Физиология крови, травм и сознания',
      });
    }

    // 3. Fatal exsanguination check (distinct from raw HP)
    if (phys.bloodVolume <= 0.06 && npc.alive) {
      npc.integrity = 0;
      npc.alive = false;
      registerUnifiedCausalEvent(state, {
        kind: 'death',
        actorIds: [npc.id],
        initiatorId: phys.lastAttackerId ?? npc.id,
        location: { ...npc.pos },
        causeIds: [],
        action: 'exsanguination',
        physicalResult: 'bloodVolume <= 0.06',
        objectiveSummary: `${npc.name} скончался от тяжёлой кровопотери.`,
        perceivedSummary: 'Неостановленное кровотечение привело к гибели.',
        mechanism: 'Физиологическая система крови',
      });
      return;
    }

    // 4. Controlled slow blood regeneration (ONLY when well-fed, hydrated, safe, conscious, and NOT bleeding!)
    const canRegenBlood =
      phys.bleedRate < 0.03 &&
      phys.bloodVolume < 0.995 &&
      npc.energy >= 0.48 &&
      npc.hydration >= 0.5 &&
      phys.consciousness !== 'unconscious';
    if (canRegenBlood) {
      const restBonus = npc.rzx?.sharedIntent?.actionKind === 'rest' ? 1.6 : 1.0;
      const bloodRate = 0.00085 * restBonus * dt;
      phys.bloodVolume = clamp01(phys.bloodVolume + bloodRate);
      // Blood synthesis consumes real metabolic hydration & energy!
      npc.hydration = clamp01(npc.hydration - bloodRate * 0.15);
      npc.energy = clamp01(npc.energy - bloodRate * 0.1);
      phys.naturalRegenRatePerSec = Number((bloodRate / Math.max(0.01, dt)).toFixed(5));
    } else {
      phys.naturalRegenRatePerSec = 0;
    }
  } else {
    // Undead: no blood, no biological regen, posture & balance still physical
    phys.bloodVolume = 0;
    phys.bleedRate = 0;
    phys.consciousness = npc.integrity <= 0.1 ? 'dazed' : 'alert';
    phys.naturalRegenRatePerSec = 0;
  }

  // 5. Balance recovery while standing/staggered
  if (phys.posture === 'standing' || phys.posture === 'staggered') {
    const balRec = isUndead ? 0.12 : 0.09 * clamp01(0.4 + phys.bloodVolume * 0.6) * clamp01(1 - npc.fatigue * 0.5);
    phys.balance = clamp01(phys.balance + balRec * dt);
    if (phys.posture === 'staggered' && phys.balance >= 0.45) {
      phys.posture = 'standing';
    }
  }

  // 6. Prone behavior: attempt to rise if able and not spamming every single tick
  if (
    (phys.posture === 'prone' || phys.posture === 'trying_to_rise') &&
    phys.consciousness !== 'unconscious' &&
    state.tick - phys.lastRiseAttemptTick >= 4
  ) {
    const caps = evaluatePhysiologyCapabilities(state, npc);
    if (caps.canStand) {
      attemptRiseFromProne(state, npc, nearbyActors);
    } else if (phys.bleedRate >= 0.18 && state.tick % 10 === 0) {
      // Downed & bleeding NPC cries out for bandaging via physical UCOL AOE!
      emitSemanticMessage(state, npc, {
        category: 'request_offer',
        speechAct: 'ask_for_bandage',
        style: 'loud',
        emotionTone: 'fearful',
        urgency: 0.88,
        summaryRu: `${npc.name} просит о помощи и перевязке`,
        components: { woundSeverityHint: clamp01(1 - phys.bloodVolume + phys.bleedRate) },
      });
    }
  }

  // 7. Active self-bandaging progression if bleeding and conscious
  if (
    !isUndead &&
    phys.bleedRate >= 0.16 &&
    phys.consciousness !== 'unconscious' &&
    phys.posture !== 'incapacitated' &&
    (npc.rzx?.limbic?.threat ?? 0) < 0.65
  ) {
    performBandagingStep(state, npc, npc, dt, { method: 'bandage' });
  }

  evaluatePhysiologyCapabilities(state, npc);
}

// === 3. Physical Character Collisions & Crowd Separation (O(local-cell)) ===

const COLLISION_CELL = 8;
const MIN_SEPARATION_DIST = 1.65;

export function stepCharacterCollisions(state: WorldState, aliveSubjects: Subject[]): number {
  const ib = ensureIntegratedBehaviorState(state);
  const grid = new Map<string, Subject[]>();
  for (const s of aliveSubjects) {
    const cx = Math.floor(s.pos.x / COLLISION_CELL);
    const cz = Math.floor(s.pos.z / COLLISION_CELL);
    const key = `${cx},${cz}`;
    let arr = grid.get(key);
    if (!arr) {
      arr = [];
      grid.set(key, arr);
    }
    arr.push(s);
  }

  let separations = 0;
  for (let i = 0; i < aliveSubjects.length; i++) {
    const a = aliveSubjects[i];
    const cx = Math.floor(a.pos.x / COLLISION_CELL);
    const cz = Math.floor(a.pos.z / COLLISION_CELL);
    let crowdPress = 0;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cell = grid.get(`${cx + dx},${cz + dz}`);
        if (!cell) continue;
        // Cap per-cell scan in extreme crowd overlap so 1000 NPCs stay fast
        const lim = Math.min(cell.length, 18);
        for (let k = 0; k < lim; k++) {
          const b = cell[k];
          if (b.id <= a.id) continue;
          const rx = b.pos.x - a.pos.x;
          const rz = b.pos.z - a.pos.z;
          const dSq = rx * rx + rz * rz;
          if (dSq >= MIN_SEPARATION_DIST * MIN_SEPARATION_DIST) continue;

          let d = Math.sqrt(dSq);
          let nx: number;
          let nz: number;
          if (d < 0.001) {
            const ang = ((hashId(a.id) + hashId(b.id) + state.tick) % 360) * (Math.PI / 180);
            nx = Math.cos(ang);
            nz = Math.sin(ang);
            d = 0.01;
          } else {
            nx = rx / d;
            nz = rz / d;
          }

          const overlap = (MIN_SEPARATION_DIST - d) * 0.52;
          const physA = ensurePhysiologyState(a);
          const physB = ensurePhysiologyState(b);
          const wA = physA.posture === 'prone' || physA.consciousness === 'unconscious' ? 0.25 : 0.5;
          const wB = physB.posture === 'prone' || physB.consciousness === 'unconscious' ? 0.25 : 0.5;
          const sumW = Math.max(0.1, wA + wB);

          a.pos.x -= nx * overlap * (wA / sumW) * 2;
          a.pos.z -= nz * overlap * (wA / sumW) * 2;
          b.pos.x += nx * overlap * (wB / sumW) * 2;
          b.pos.z += nz * overlap * (wB / sumW) * 2;
          separations += 1;
          crowdPress += 1;

          // Physical crowd shove drains balance on densely packed actors
          if (overlap > 0.32) {
            physA.balance = clamp01(physA.balance - 0.035);
            physB.balance = clamp01(physB.balance - 0.035);
          }
        }
      }
    }

    // Heavy crowd crush can destabilize a weakened NPC
    if (crowdPress >= 4) {
      const physA = ensurePhysiologyState(a);
      physA.balance = clamp01(physA.balance - 0.08);
      if (physA.balance <= 0.14 && physA.posture === 'standing') {
        applyKnockdownOrFall(state, a, 'давка толпы', 0.28);
      }
    }
  }

  ib.telemetry.collisionSeparations += separations;
  return separations;
}

// === 4. Directional Strike Geometry, Multi-Factor Strike Power & Encirclement ===

export interface DirectionalStrikeInput {
  attacker: Subject;
  defender: Subject;
  strikeDir?: Vec2; // optional explicit facing vector; defaults to attacker.heading
  violenceIntent?: 'stop_threat' | 'inflict_pain' | 'wound' | 'kill';
  nearbyActors?: Subject[];
  attackerCountOnTarget?: number;
  forceUseWeapon?: boolean;
}

export interface DirectionalStrikeResult {
  incident: CombatIncidentRecord;
  defenderFell: boolean;
  incidentalHit?: { bystanderId: string; damage: number };
}

export function resolveDirectionalStrike(
  state: WorldState,
  input: DirectionalStrikeInput,
): DirectionalStrikeResult {
  const { attacker, defender } = input;
  const ib = ensureIntegratedBehaviorState(state);
  const physA = ensurePhysiologyState(attacker);
  const physD = ensurePhysiologyState(defender);
  const spA: SpeciesId = attacker.species ?? attacker.biology?.species ?? 'human';
  const spD: SpeciesId = defender.species ?? defender.biology?.species ?? 'human';
  const civ = ensureCivilizationState(state);
  const injA = ensureInjuryState(civ, attacker.id);
  const eqA = getEquippedCombatBonuses(state, attacker);
  const eqD = getEquippedCombatBonuses(state, defender);

  const hasWeapon = eqA.damageBonus > 0 && !physA.droppedWeaponId;
  const violenceIntent = input.violenceIntent ?? (attacker.rzx?.sharedIntent?.violenceLevel && attacker.rzx.sharedIntent.violenceLevel !== 'none'
    ? attacker.rzx.sharedIntent.violenceLevel
    : 'inflict_pain');
  const useWeapon = hasWeapon && (input.forceUseWeapon ?? (violenceIntent === 'wound' || violenceIntent === 'kill'));
  const reach = useWeapon ? 3.5 : 2.5;
  const weaponLabel = useWeapon ? `оружие (+${eqA.damageBonus.toFixed(1)})` : 'без оружия';

  // Direction vector from attacker heading unless explicitly supplied
  const dirLen = input.strikeDir ? Math.hypot(input.strikeDir.x, input.strikeDir.z) : 0;
  const dir: Vec2 =
    dirLen > 0.001
      ? { x: input.strikeDir!.x / dirLen, z: input.strikeDir!.z / dirLen }
      : { x: Math.sin(attacker.heading), z: Math.cos(attacker.heading) };

  const dx = defender.pos.x - attacker.pos.x;
  const dz = defender.pos.z - attacker.pos.z;
  const dist = Math.hypot(dx, dz);
  const toDefX = dist > 0.001 ? dx / dist : dir.x;
  const toDefZ = dist > 0.001 ? dz / dist : dir.z;
  const cosAngle = dir.x * toDefX + dir.z * toDefZ;

  physA.lastStrikeTick = state.tick;
  physA.lastStrikeDir = { ...dir };
  ib.telemetry.directionalStrikesTotal += 1;

  // Multi-factor emotional & physiological strike profile (NO single angerMultiplier!)
  const anger = clamp01(getHesolEmotionIntensity(attacker, 'anger') + (attacker.aggression ?? 0.35) * 0.4);
  const fear = clamp01(getHesolEmotionIntensity(attacker, 'fear') + (attacker.rzx?.limbic?.threat ?? 0) * 0.4);
  const pfcControl = attacker.rzx?.prefrontal?.inhibition ?? 0.45;
  const capsA = evaluatePhysiologyCapabilities(state, attacker);
  const skill = Math.min(0.45, ((attacker.experience?.combat ?? 0) + (attacker.experience?.patrol ?? 0) * 0.4) * 0.04);

  // Anger boosts kinetic force slightly while simultaneously REDUCING precision/control!
  const kineticForce = clamp01(
    (0.55 + (useWeapon ? Math.min(0.42, eqA.damageBonus * 0.12) : 0) + anger * 0.24 - fear * 0.22) *
      capsA.combatMult *
      (1 + skill * 0.45),
  );
  const strikeControl = clamp01(
    0.72 + skill * 0.3 + pfcControl * 0.16 - anger * 0.22 - fear * 0.18 - (injA.pain ?? 0) * 0.22 - (attacker.fatigue ?? 0) * 0.18,
  );

  // Count physical attackers actively surrounding defender (if not provided)
  const nearby = input.nearbyActors ?? [];
  const surroundingAttackers =
    input.attackerCountOnTarget ??
    Math.max(
      1,
      nearby.filter(
        (o) =>
          o.alive &&
          o.id !== defender.id &&
          dist2(o.pos, defender.pos) <= 4.6 &&
          (o.id === attacker.id || (o.factionId === attacker.factionId && (o.aggression ?? 0) >= 0.4)),
      ).length,
    );

  // 1. Check directional geometry & reach (misses if outside cone or beyond reach!)
  const coneThreshold = 0.38; // ~68 degrees forward arc
  let missReason: string | undefined;
  if (dist > reach) {
    missReason = 'out_of_reach';
  } else if (cosAngle < coneThreshold) {
    missReason = 'out_of_arc';
  } else if (!capsA.canActVoluntarily) {
    missReason = 'attacker_incapacitated';
  }

  // Check if an incidental bystander stands directly inside the narrow swing trajectory!
  let incidentalHit: { bystanderId: string; damage: number } | undefined;
  let incidentalBystanderName: string | undefined;
  if (!missReason || missReason === 'out_of_arc') {
    const bystander = nearby.find((o) => {
      if (!o.alive || o.id === attacker.id || o.id === defender.id) return false;
      const bd = dist2(attacker.pos, o.pos);
      if (bd > reach * 0.95 || bd < 0.1) return false;
      const bDot = ((o.pos.x - attacker.pos.x) / bd) * dir.x + ((o.pos.z - attacker.pos.z) / bd) * dir.z;
      return bDot >= 0.78 && bd <= dist + 0.4;
    });
    if (bystander && (missReason === 'out_of_arc' || strikeControl < 0.62)) {
      const glanceDmg = clamp01(kineticForce * 0.11 * (1 - Math.min(0.75, getEquippedCombatBonuses(state, bystander).defenseBonus)));
      bystander.integrity = Math.max(0.04, clamp01(bystander.integrity - glanceDmg));
      const bPhys = ensurePhysiologyState(bystander);
      bPhys.balance = clamp01(bPhys.balance - 0.16);
      incidentalHit = { bystanderId: bystander.id, damage: Number(glanceDmg.toFixed(3)) };
      incidentalBystanderName = bystander.name;
      ib.telemetry.incidentalHitsTotal += 1;
    }
  }

  // Evasion check (standing alert defender can evade clumsy strikes; prone/surrounded defenders evade much less)
  const defenderWasProne = physD.posture === 'prone' || physD.posture === 'trying_to_rise' || physD.posture === 'incapacitated';
  if (!missReason && !defenderWasProne && physD.consciousness === 'alert') {
    const woundedDodgeScale = defender.integrity < 0.4 ? clamp01(defender.integrity * 1.6) : 1.0;
    const dodgeChance = clamp01(
      (0.24 - (surroundingAttackers - 1) * 0.08 - strikeControl * 0.16 + (1 - defender.fatigue) * 0.08) * woundedDodgeScale,
    );
    const roll = detRand(state.seed + state.tick * 29 + state.nextId * 13 + hashId(attacker.id) + hashId(defender.id));
    if (roll < dodgeChance) {
      missReason = 'evaded';
    }
  }

  // Hit zone selection (prone target exposes head & torso more readily)
  const zoneRoll = detRand(state.seed + state.tick * 41 + state.nextId * 17 + hashId(attacker.id) * 3 + hashId(defender.id));
  const hitZone: BodyHitZone = defenderWasProne
    ? zoneRoll < 0.35
      ? 'head'
      : zoneRoll < 0.72
        ? 'torso'
        : zoneRoll < 0.86
          ? 'arm_l'
          : 'leg_l'
    : zoneRoll < 0.16
      ? 'head'
      : zoneRoll < 0.56
        ? 'torso'
        : zoneRoll < 0.72
          ? 'arm_l'
          : zoneRoll < 0.84
            ? 'arm_r'
            : zoneRoll < 0.92
              ? 'leg_l'
              : 'leg_r';

  if (missReason) {
    ib.telemetry.directionalMissesTotal += 1;
    if (spA !== 'undead') attacker.fatigue = clamp01(attacker.fatigue + 0.025);
    const incident: CombatIncidentRecord = {
      id: `cmb-${state.nextId++}`,
      tick: state.tick,
      attackerId: attacker.id,
      attackerName: attacker.name,
      defenderId: defender.id,
      defenderName: defender.name,
      direction: dir,
      reach,
      hit: false,
      missReason,
      incidentalBystanderId: incidentalHit?.bystanderId,
      incidentalBystanderName,
      damage: 0,
      armorMitigated: 0,
      bleedAdded: 0,
      balanceDelta: 0,
      causedFall: false,
      defenderWasProne,
      attackerCountOnTarget: surroundingAttackers,
      hitZone,
      violenceIntent,
      weaponUsed: weaponLabel,
    };
    ib.combatIncidents.push(incident);
    if (ib.combatIncidents.length > 80) ib.combatIncidents.splice(0, ib.combatIncidents.length - 80);
    return { incident, defenderFell: false, incidentalHit };
  }

  // 2. Compute realistic damage, armor mitigation, bleeding & balance impact
  const intentScale =
    violenceIntent === 'kill'
      ? 1.18
      : violenceIntent === 'wound'
        ? 1.0
        : violenceIntent === 'inflict_pain'
          ? 0.74
          : 0.55;
  const zoneMult = hitZone === 'head' ? 1.32 : hitZone === 'torso' ? 1.05 : 0.82;
  // Prone vulnerability comes from real geometry (reduced defense + exposed head/torso + repeated hits), NOT instant kill!
  const proneGeometryMult = defenderWasProne ? (hitZone === 'head' ? 1.55 : 1.32) : 1.0;

  const baseRawDamage = (useWeapon ? 0.24 + eqA.damageBonus * 0.036 : 0.168) * kineticForce * intentScale * zoneMult * proneGeometryMult;

  // Armor substantially protects against cuts & blows (up to 78% reduction), EXCEPT encirclement/prone/critically-wounded openings still allow blunt/balance pressure!
  const armorRating = clamp01(eqD.defenseBonus);
  const woundedGuardLoss = defender.integrity < 0.35 ? (0.35 - defender.integrity) * 1.1 : 0;
  const armorBypassByProneOrFlank = clamp01(
    (defenderWasProne ? 0.22 : Math.min(0.2, Math.max(0, surroundingAttackers - 1) * 0.06)) + woundedGuardLoss,
  );
  const effectiveArmor = clamp01(armorRating * (1 - armorBypassByProneOrFlank));
  const armorMitigated = baseRawDamage * effectiveArmor;
  const finalDamage = Math.max(0.015, baseRawDamage - armorMitigated);

  // Balance depletion: multi-attacker encirclement + impact force drains balance even through heavy armor!
  const encirclementBalanceDrain = Math.max(0, surroundingAttackers - 1) * 0.14;
  const balanceDelta = clamp01(
    (useWeapon ? 0.24 : 0.2) * kineticForce * (hitZone === 'leg_l' || hitZone === 'leg_r' || hitZone === 'head' ? 1.3 : 1.0) +
      encirclementBalanceDrain * (1 - effectiveArmor * 0.35),
  );

  // Apply physical impact to defender
  defender.integrity = Math.max(0.01, clamp01(defender.integrity - finalDamage));
  physD.balance = clamp01(physD.balance - balanceDelta);
  physD.lastAttackerId = attacker.id;
  physD.lastStrikeHitZone = hitZone;
  physD.combatShock = clamp01(physD.combatShock + finalDamage * 0.9);

  // Bleeding: sharp weapons cause serious bleeding; repeated unarmed head/prone hits can also bleed lightly
  let bleedAdded = 0;
  if (spD !== 'undead') {
    if (useWeapon) {
      bleedAdded = clamp01(finalDamage * 1.15 * (1 - effectiveArmor * 0.5));
    } else if (defenderWasProne || hitZone === 'head') {
      bleedAdded = clamp01(finalDamage * 0.32);
    }
    if (bleedAdded > 0.01) {
      physD.bleedRate = clamp01(physD.bleedRate + bleedAdded);
      physD.bloodVolume = clamp01(physD.bloodVolume - bleedAdded * 0.12);
    }
  }

  // Apply localized injury into CivilizationReconstruction
  applyLocalizedCombatInjury(state, defender, finalDamage, {
    isUnarmed: !useWeapon,
    isWeapon: useWeapon,
    attackerName: attacker.name,
  });

  if (useWeapon) wearEquippedGear(state, attacker, 1.2);
  if (armorRating > 0.05) {
    wearEquippedGear(state, defender, 1.4);
    civ.telemetry.armorMitigatedHits += 1;
  }

  if (defenderWasProne) ib.telemetry.proneStrikesTotal += 1;

  // Knockdown / Stagger check from physical balance loss
  let defenderFell = false;
  if (!defenderWasProne && physD.balance <= 0.18) {
    applyKnockdownOrFall(
      state,
      defender,
      surroundingAttackers >= 2 ? `подавление группой (${surroundingAttackers})` : `удар (${attacker.name})`,
      clamp01(finalDamage * 2.2 + balanceDelta * 0.5),
      attacker.id,
    );
    defenderFell = true;
    if (surroundingAttackers >= 2) {
      ib.telemetry.multiAttackerSuppressions += 1;
    }
  } else if (!defenderWasProne && physD.balance <= 0.42) {
    physD.posture = 'staggered';
  }

  // Physical exertion for attacker
  if (spA !== 'undead') attacker.fatigue = clamp01(attacker.fatigue + (useWeapon ? 0.032 : 0.024));
  attacker.experience.combat = (attacker.experience.combat ?? 0) + 1;

  const incident: CombatIncidentRecord = {
    id: `cmb-${state.nextId++}`,
    tick: state.tick,
    attackerId: attacker.id,
    attackerName: attacker.name,
    defenderId: defender.id,
    defenderName: defender.name,
    direction: dir,
    reach,
    hit: true,
    incidentalBystanderId: incidentalHit?.bystanderId,
    incidentalBystanderName,
    damage: Number(finalDamage.toFixed(3)),
    armorMitigated: Number(armorMitigated.toFixed(3)),
    bleedAdded: Number(bleedAdded.toFixed(3)),
    balanceDelta: Number(balanceDelta.toFixed(3)),
    causedFall: defenderFell,
    defenderWasProne,
    attackerCountOnTarget: surroundingAttackers,
    hitZone,
    violenceIntent,
    weaponUsed: weaponLabel,
  };
  ib.combatIncidents.push(incident);
  if (ib.combatIncidents.length > 80) ib.combatIncidents.splice(0, ib.combatIncidents.length - 80);

  // Record victim's personal memory of attacker
  recordSocialMemoryEntry(state, defender.id, {
    tick: state.tick,
    kind: 'beat',
    actorId: attacker.id,
    targetId: defender.id,
    valence: -0.85,
    confidence: 0.96,
    sourceId: 'self',
    summaryRu: `${attacker.name} нанёс удар (${hitZone}, урон ${(finalDamage * 100).toFixed(0)}%)`,
  });

  // Trigger post-combat reactions & witness divergent interpretations on significant blows
  if (finalDamage >= 0.06 || defenderFell || defender.integrity < 0.55) {
    triggerPostCombatReactions(state, attacker, defender, incident, nearby);
  }

  return { incident, defenderFell, incidentalHit };
}

// === 5. 5-Layer Violence Motivation Filter & Weapon Search (Part V §9) ===

export interface ViolenceMotivationAssessment {
  harmIntentLevel: 'none' | 'stop_threat' | 'inflict_pain' | 'wound' | 'kill';
  willingnessToUseWeapon: number;
  willingnessToKill: number;
  moralSocialRestraint: number;
  physicalFeasibility: number;
  hasWeapon: boolean;
  recommendedStrategy: 'refrain' | 'attack_unarmed' | 'attack_armed' | 'search_weapon' | 'retreat';
  reasonRu: string;
}

export function evaluateViolenceMotivation(
  state: WorldState,
  actor: Subject,
  target: Subject,
  nearbyWitnesses: Subject[] = [],
): ViolenceMotivationAssessment {
  const rel = actor.relations[target.id];
  const trust = rel?.trust ?? 0.45;
  const resentment = rel?.resentment ?? 0;
  const anger = clamp01(getHesolEmotionIntensity(actor, 'anger') + (actor.aggression ?? 0.3) * 0.35);
  const fear = clamp01(getHesolEmotionIntensity(actor, 'fear') + (actor.rzx?.limbic?.threat ?? 0) * 0.35);
  const pfcInhib = actor.rzx?.prefrontal?.inhibition ?? 0.48;

  const guardsNear = nearbyWitnesses.filter((w) => w.alive && w.isGuard && w.id !== actor.id).length;
  const friendsOfTargetNear = nearbyWitnesses.filter(
    (w) => w.alive && w.id !== actor.id && w.id !== target.id && (w.relations[target.id]?.trust ?? 0) >= 0.6,
  ).length;

  const moralSocialRestraint = clamp01(
    pfcInhib * 0.52 +
      (actor.factionId === target.factionId ? 0.24 : 0) +
      Math.min(0.28, guardsNear * 0.16) +
      Math.min(0.18, friendsOfTargetNear * 0.09) +
      trust * 0.25 -
      resentment * 0.35,
  );

  const caps = evaluatePhysiologyCapabilities(state, actor);
  const eqActor = getEquippedCombatBonuses(state, actor);
  const eqTarget = getEquippedCombatBonuses(state, target);
  const hasWeapon = eqActor.damageBonus > 0 && !ensurePhysiologyState(actor).droppedWeaponId;

  const physicalFeasibility = clamp01(
    caps.combatMult * (hasWeapon ? 1.05 : 0.78) - eqTarget.defenseBonus * 0.22 - fear * 0.2,
  );

  // Competing physiological need check: extreme hunger/bleeding competes with violence!
  const competing = evaluateCompetingMotivations(state, actor);
  const topMotive = competing[0];
  const survivalOverrides =
    topMotive &&
    (topMotive.motive === 'wounds_blood' || topMotive.motive === 'hunger' || topMotive.motive === 'thirst') &&
    topMotive.weight > 0.72 &&
    resentment < 0.75;

  const hostilityDrive = clamp01(anger * 0.48 + resentment * 0.52 + (1 - trust) * 0.25 - moralSocialRestraint * 0.62);
  const willingnessToKill = clamp01(resentment * 0.55 + anger * 0.35 - moralSocialRestraint * 0.65 - (actor.factionId === target.factionId ? 0.18 : 0));
  const willingnessToUseWeapon = clamp01(hostilityDrive * 0.7 + willingnessToKill * 0.45 - pfcInhib * 0.25);

  let harmIntentLevel: ViolenceMotivationAssessment['harmIntentLevel'] = 'none';
  if (!survivalOverrides && hostilityDrive >= 0.18) {
    if (willingnessToKill >= 0.56) harmIntentLevel = 'kill';
    else if (hostilityDrive >= 0.48) harmIntentLevel = 'wound';
    else if (hostilityDrive >= 0.32) harmIntentLevel = 'inflict_pain';
    else harmIntentLevel = 'stop_threat';
  }

  let recommendedStrategy: ViolenceMotivationAssessment['recommendedStrategy'] = 'refrain';
  let reasonRu = 'ПФК и социальные ограничения сдерживают насилие';

  if (survivalOverrides) {
    recommendedStrategy = 'refrain';
    reasonRu = `приоритет физиологии (${topMotive.motive}) перевешивает насилие`;
  } else if (harmIntentLevel === 'none') {
    recommendedStrategy = 'refrain';
    reasonRu = 'гнев недостаточен для физического нападения при текущем самоконтроле';
  } else if (physicalFeasibility < 0.26) {
    recommendedStrategy = 'retreat';
    reasonRu = 'физическое состояние не позволяет вступить в бой';
  } else if (hasWeapon && willingnessToUseWeapon >= 0.42) {
    recommendedStrategy = 'attack_armed';
    reasonRu = `решение применить оружие (${harmIntentLevel})`;
  } else if (!hasWeapon && (harmIntentLevel === 'kill' || (harmIntentLevel === 'wound' && eqTarget.defenseBonus >= 0.25)) && willingnessToUseWeapon >= 0.48) {
    recommendedStrategy = 'search_weapon';
    reasonRu = `намерение (${harmIntentLevel}) требует найти оружие перед атакой на ${target.name}`;
  } else {
    recommendedStrategy = 'attack_unarmed';
    reasonRu = `рукопашное воздействие (${harmIntentLevel})`;
  }

  if (actor.rzx?.sharedIntent) {
    actor.rzx.sharedIntent.violenceLevel = harmIntentLevel;
    actor.rzx.sharedIntent.willingnessToUseWeapon = Number(willingnessToUseWeapon.toFixed(3));
  }

  return {
    harmIntentLevel,
    willingnessToUseWeapon: Number(willingnessToUseWeapon.toFixed(3)),
    willingnessToKill: Number(willingnessToKill.toFixed(3)),
    moralSocialRestraint: Number(moralSocialRestraint.toFixed(3)),
    physicalFeasibility: Number(physicalFeasibility.toFixed(3)),
    hasWeapon,
    recommendedStrategy,
    reasonRu,
  };
}

/**
 * Launch weapon search through the existing universal RZX SEARCH engine while preserving
 * the original target & motive on SharedIntent (§9.1–9.2).
 */
export function initiateWeaponSearchForIntent(
  state: WorldState,
  actor: Subject,
  target: Subject,
  motiveRu = 'месть',
): { dossierId: string } {
  const ib = ensureIntegratedBehaviorState(state);
  const dossier = startSearchDossier(state, actor, {
    category: 'weapon',
    originalIntentRu: `Найти оружие для намерения «${motiveRu}» против ${target.name}`,
    triggerReasonRu: `нет оружия при намерении (${actor.rzx?.sharedIntent?.violenceLevel ?? 'kill'})`,
    targetLabel: 'оружие',
    priority: 0.82,
    urgency: 0.76,
  });

  reviseSharedIntent(state, actor, `Найти оружие против ${target.name}`, `нет оружия — запуск SEARCH`, {
    originalMotive: motiveRu,
    originalTargetId: target.id,
    desiredOutcome: `разобраться с ${target.name}`,
    violenceLevel: 'kill',
    lifecycleStatus: 'active',
  });
  ib.telemetry.weaponSearchesStarted += 1;
  return { dossierId: dossier.id };
}

/**
 * Dynamic re-evaluation of a violent/revenge intent when target moves, escapes, dies,
 * or attacker's emotions/body change (§3.2, §9.2).
 */
export function reevaluateCombatIntentDynamically(
  state: WorldState,
  actor: Subject,
): { status: 'unchanged' | 'lost_target_searching' | 'revised_to_survival' | 'abandoned'; reasonRu: string } {
  const si = actor.rzx?.sharedIntent;
  if (!si || !si.originalTargetId || (si.violenceLevel !== 'kill' && si.violenceLevel !== 'wound' && si.originalMotive !== 'месть')) {
    return { status: 'unchanged', reasonRu: 'нет активного боевого намерения' };
  }
  const target = state.subjects.find((s) => s.id === si.originalTargetId);
  if (!target || !target.alive) {
    abandonSharedIntent(state, actor, 'цель больше не жива');
    return { status: 'abandoned', reasonRu: 'цель погибла — намерение прекращено' };
  }

  // 1. Check competing physiological crisis (bleeding/hunger/unconscious)
  const phys = ensurePhysiologyState(actor);
  if (phys.bloodVolume < 0.45 || actor.energy < 0.2 || actor.integrity < 0.3) {
    reviseSharedIntent(state, actor, 'Сначала выжить и восстановить силы', 'тяжёлое состояние тела перевесило месть', {
      violenceLevel: 'none',
      lifecycleStatus: 'suspended',
      suspendedReason: 'физиологический кризис',
    });
    return { status: 'revised_to_survival', reasonRu: 'физиология перевесила боевое намерение' };
  }

  // 2. Check if anger cooled & fear/restraint rose
  const anger = getHesolEmotionIntensity(actor, 'anger');
  const fear = getHesolEmotionIntensity(actor, 'fear');
  const resent = actor.relations[target.id]?.resentment ?? 0;
  if (anger < 0.15 && resent < 0.3 && fear > 0.45) {
    abandonSharedIntent(state, actor, 'гнев утих, страх последствий перевесил');
    return { status: 'abandoned', reasonRu: 'гнев утих — отказ от преследования' };
  }

  // 3. Target moved out of visual range while actor was searching for weapon -> launch PERSON search (NO omniscience!)
  const visRange = getSearchVisualRange(state);
  const d = dist2(actor.pos, target.pos);
  const existingPersonSearch = actor.rzx?.searchState?.dossiers.find(
    (dos) => dos.status === 'active' && (dos.category === 'person' || dos.category === 'suspect') && dos.targetEntityHintId === target.id,
  );
  if (d > visRange && !existingPersonSearch) {
    startSearchDossier(state, actor, {
      category: 'person',
      originalIntentRu: `Разыскать ${target.name} после потери из виду`,
      triggerReasonRu: `${target.name} скрылся, пока ${actor.name} готовился`,
      targetLabel: target.name,
      targetEntityHintId: target.id,
      priority: 0.78,
      urgency: 0.7,
    });
    reviseSharedIntent(state, actor, `Искать пропавшую цель: ${target.name}`, 'цель переместилась за пределы видимости', {
      lifecycleStatus: 'revised',
    });
    return { status: 'lost_target_searching', reasonRu: `${target.name} скрылся — запущен поиск человека через свидетелей` };
  }

  return { status: 'unchanged', reasonRu: 'намерение актуально' };
}

// === 6. Post-Combat Emergent Behavior & Divergent Witness Interpretations (Part XII §16) ===

export function triggerPostCombatReactions(
  state: WorldState,
  attacker: Subject,
  defender: Subject,
  incident: CombatIncidentRecord,
  nearbyActors: Subject[],
): void {
  const ib = ensureIntegratedBehaviorState(state);
  const physD = ensurePhysiologyState(defender);
  const visRange = getSearchVisualRange(state);

  // 1. Victim's emergent post-combat response via RZX + HESOL + SEARCH
  if (defender.alive && physD.consciousness !== 'unconscious') {
    const rel = defender.relations[attacker.id] ?? {
      targetId: attacker.id,
      familiarity: 0.2,
      trust: 0.4,
      wariness: 0.2,
      resentment: 0,
      lastInteractionTick: state.tick,
      sharedEvents: 0,
    };
    rel.trust = clamp01(rel.trust - 0.22);
    rel.wariness = clamp01(rel.wariness + 0.26);
    rel.resentment = clamp01((rel.resentment ?? 0) + 0.28);
    rel.lastInteractionTick = state.tick;
    defender.relations[attacker.id] = rel;

    if (state.ablation?.hesolEnabled !== false) {
      triggerEmotionalReaction(state, defender, {
        kind: defender.integrity < 0.45 ? 'fear' : 'anger',
        blendedWith: 'resentment',
        intensity: 0.65,
        origin: `attacked_by:${attacker.id}`,
        targetId: attacker.id,
      });
    }

    // Wounded / bleeding victim searches for a healer or asks nearby ally for bandaging!
    if (physD.bleedRate >= 0.14 || defender.integrity < 0.6) {
      const hasHealerSearch = defender.rzx?.searchState?.dossiers.some(
        (dos) => dos.status === 'active' && dos.category === 'healer',
      );
      if (!hasHealerSearch) {
        startSearchDossier(state, defender, {
          category: 'healer',
          originalIntentRu: `Найти лекаря или помощь для перевязки ран после нападения ${attacker.name}`,
          triggerReasonRu: 'ранение и кровопотеря после боя',
          targetLabel: 'лекарь',
          priority: 0.88,
          urgency: 0.86,
        });
        ib.telemetry.postCombatHealerSearches += 1;
      }
      // Also try proposing treatment with a trusted nearby ally
      const friendlyAlly = nearbyActors.find(
        (o) =>
          o.alive &&
          o.id !== defender.id &&
          o.id !== attacker.id &&
          dist2(o.pos, defender.pos) <= 18 &&
          (o.relations[defender.id]?.trust ?? 0.4) >= 0.45,
      );
      if (friendlyAlly) {
        proposeTreatment(state, defender, friendlyAlly, 'bandage');
      }
    }

    // Revenge intent formation when victim has high resentment & sufficient courage (low fear / high aggression)
    if ((rel.resentment ?? 0) >= 0.5 && (defender.aggression ?? 0.35) >= 0.42 && defender.rzx?.sharedIntent?.originalMotive !== 'месть') {
      reviseSharedIntent(state, defender, `Отомстить ${attacker.name}`, 'формирование намерения мести после избиения', {
        originalMotive: 'месть',
        originalTargetId: attacker.id,
        desiredOutcome: `наказать ${attacker.name}`,
        violenceLevel: 'wound',
      });
      ib.telemetry.postCombatRevengeIntents += 1;
    }
  }

  // 2. Divergent Witness Interpretations (NO global hero/criminal label!)
  const witnesses = nearbyActors.filter(
    (w) => w.alive && w.id !== attacker.id && w.id !== defender.id && dist2(w.pos, defender.pos) <= visRange,
  );
  const subjectiveInterpretations: NonNullable<CausalEvent['subjectiveInterpretations']> = [];
  const roleSet = new Set<string>();

  for (const w of witnesses.slice(0, 12)) {
    const trustAtt = w.relations[attacker.id]?.trust ?? 0.45;
    const trustDef = w.relations[defender.id]?.trust ?? 0.45;
    const sameFacAtt = w.factionId === attacker.factionId;
    const sameFacDef = w.factionId === defender.factionId;
    const repAtt = getOrCreateReputation(state, w.id, attacker.id);
    const repDef = getOrCreateReputation(state, w.id, defender.id);

    let roleAssigned: 'hero' | 'criminal' | 'victim' | 'provoked' | 'bystander' | 'uncertain' = 'uncertain';
    let summaryRu = `${w.name} видел стычку ${attacker.name} и ${defender.name}, но не понял, кто начал`;

    if (trustAtt - trustDef >= 0.15 || (sameFacAtt && !sameFacDef)) {
      roleAssigned = 'hero';
      summaryRu = `${w.name} считает ${attacker.name} правым защитником/героем`;
      repAtt.courage = clamp01(repAtt.courage + 0.08);
      repAtt.reliability = clamp01(repAtt.reliability + 0.05);
      repDef.aggression = clamp01(repDef.aggression + 0.06);
    } else if (trustDef - trustAtt >= 0.15 || incident.defenderWasProne || (sameFacDef && !sameFacAtt)) {
      roleAssigned = 'criminal';
      summaryRu = `${w.name} считает ${attacker.name} жестоким нападавшим, а ${defender.name} — жертвой`;
      repAtt.violence = clamp01(repAtt.violence + 0.14);
      repAtt.honesty = clamp01(repAtt.honesty - 0.12);
      repAtt.aggression = clamp01(repAtt.aggression + 0.12);
      if (w.relations[attacker.id]) {
        w.relations[attacker.id].trust = clamp01(w.relations[attacker.id].trust - 0.12);
      }
    } else if (dist2(w.pos, defender.pos) > visRange * 0.65) {
      roleAssigned = 'uncertain';
    } else {
      roleAssigned = 'provoked';
      summaryRu = `${w.name} решил, что обе стороны сами довели до драки`;
    }

    roleSet.add(roleAssigned);
    subjectiveInterpretations.push({ observerId: w.id, roleAssigned, summaryRu });

    recordSocialMemoryEntry(state, w.id, {
      tick: state.tick,
      kind: 'intervened_conflict',
      actorId: attacker.id,
      targetId: defender.id,
      valence: roleAssigned === 'hero' ? 0.35 : roleAssigned === 'criminal' ? -0.55 : -0.1,
      confidence: 0.85,
      sourceId: 'self',
      summaryRu,
    });
    encodeMemory(w, {
      tick: state.tick,
      channel: 'episodic',
      summary: summaryRu,
      sourceId: 'self',
      hopCount: 0,
      mutated: false,
      confidence: 0.85,
      emotionalCharge: roleAssigned === 'criminal' ? -0.5 : 0.15,
      salience: 0.72,
      location: { ...defender.pos },
      tags: ['combat_witness', attacker.id, defender.id, roleAssigned],
    });
  }

  if (roleSet.size >= 2) {
    ib.telemetry.witnessDivergences += 1;
  }

  registerUnifiedCausalEvent(state, {
    kind: 'conflict',
    actorIds: [attacker.id, defender.id],
    initiatorId: attacker.id,
    targetIds: [defender.id],
    location: { ...defender.pos },
    causeIds: [],
    action: `strike:${incident.violenceIntent}`,
    intentId: attacker.rzx?.sharedIntent?.id,
    physicalResult: `hit=${incident.hit}, dmg=${incident.damage}, bleed=${incident.bleedAdded}, fell=${incident.causedFall}`,
    observerIds: witnesses.map((w) => w.id),
    subjectiveInterpretations,
    objectiveSummary: `${attacker.name} ударил ${defender.name} (${incident.hitZone}${incident.causedFall ? ', сбил с ног' : ''}).`,
    perceivedSummary: `${witnesses.length} свидетелей сформировали собственные оценки (${Array.from(roleSet).join('/') || 'нет'}).`,
    mechanism: 'Направленный физический бой и субъективное свидетельство',
  });
}

// === 7. Main Tick Orchestrator for Physiology, Collisions & Dynamic Intent Re-evaluation ===

export function stepPhysiologyAndCollisions(state: WorldState, dt: number): void {
  if (state.ablation?.integratedBehaviorEnabled === false) return;
  const alive = state.subjects.filter((s) => s.alive);
  if (alive.length === 0) return;
  ensureIntegratedBehaviorState(state);

  // 1. Physical body separation & crowd pressure (O(local-cell))
  stepCharacterCollisions(state, alive);

  // 2. Build lightweight spatial lookup for prone rising & local physiology checks
  const CELL = 24;
  const grid = new Map<string, Subject[]>();
  for (const s of alive) {
    const key = `${Math.floor(s.pos.x / CELL)},${Math.floor(s.pos.z / CELL)}`;
    let arr = grid.get(key);
    if (!arr) {
      arr = [];
      grid.set(key, arr);
    }
    arr.push(s);
  }

  const pop = alive.length;
  const evalInterval = pop > 500 ? 6 : pop > 200 ? 3 : 1;

  for (let i = 0; i < alive.length; i++) {
    const npc = alive[i];
    const phys = ensurePhysiologyState(npc);
    const hasActiveCondition =
      phys.bleedRate > 0.01 ||
      phys.bloodVolume < 0.96 ||
      phys.posture !== 'standing' ||
      phys.consciousness !== 'alert' ||
      phys.bandagingProgress > 0;
    const isDue = hasActiveCondition || (state.tick + i) % evalInterval === 0;
    if (!isDue) continue;

    const cx = Math.floor(npc.pos.x / CELL);
    const cz = Math.floor(npc.pos.z / CELL);
    const nearby: Subject[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const cell = grid.get(`${cx + dx},${cz + dz}`);
        if (cell) {
          for (let k = 0; k < Math.min(cell.length, 16); k++) nearby.push(cell[k]);
        }
      }
    }

    stepSubjectPhysiology(state, npc, nearby, dt * (hasActiveCondition ? 1 : evalInterval));

    // Periodic competing motivation update + dynamic combat intent re-evaluation
    if ((state.tick + i) % 5 === 0) {
      evaluateCompetingMotivations(state, npc);
      reevaluateCombatIntentDynamically(state, npc);
    }
  }
}
