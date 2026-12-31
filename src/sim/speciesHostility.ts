/**
 * RZX Species Hostility, Dominance, Undead Control & Animation Layer.
 *
 * Implements:
 * - 9-dimension (+ independent dual respect/resentment) contextual species attitude matrix
 * - High-priority RZX hostility resonance grounded in local perception, memory & memes
 * - Rare multi-stage universal undead control system (upkeep, cap, range, interception, loss on death)
 * - Mixed-settlement friction & informal schism groups (political unity != species unity)
 * - Persistent necromantic objects & segregated hub zones
 * - Shared faction-leader card rebalancing helper (used identically for player & NPC leaders)
 * - Intent-driven NPC card animation state lifecycle (interrupt-safe, LOD-safe, never fakes success)
 */

import { hashString } from './rzx';
import { ingestCognitiveSignal } from './brainCore';
import { getOrCreateActorKnowledge, recordKnowledgeEntry } from './factionEcology';
import { finalizeNpcDeathCleanup } from './physicalCargoAndOwnership';

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
import {
  type DecreeCardDefinition,
  type LocalSchismGroup,
  type NecromanticObject,
  type NecromanticObjectKind,
  type NpcActionCardDefinition,
  type NpcAnimationTag,
  type NpcCardAnimationProfile,
  type NpcCardAnimationState,
  type SegregatedZone,
  type SettlementHub,
  type SpeciesAttitudeVector,
  type SpeciesId,
  type SpeciesMemoryStats,
  type Subject,
  type UndeadControlBond,
  type UndeadControlStage,
  type WorldState,
} from './types';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

export const SPECIES_LABEL_RU: Record<SpeciesId, string> = {
  human: 'Люди',
  orc: 'Орки',
  undead: 'Нежить',
  elf: 'Эльфы',
};

const SAME_SPECIES_BASE: SpeciesAttitudeVector = {
  fear: 0.06,
  hostility: 0.08,
  disgust: 0.04,
  trustResistance: 0.16,
  dominanceDrive: 0.22,
  protectiveness: 0.72,
  coexistenceTolerance: 0.88,
  submissionTendency: 0.18,
  threatPerception: 0.08,
  respect: 0.56,
  resentment: 0.08,
};

/**
 * §2 Fundamental species predisposition matrix.
 * Individual memories, RZX, memes & treaties modulate these values,
 * but never effortlessly erase the deep baseline divergence.
 */
export const BASE_SPECIES_MATRIX: Record<SpeciesId, Record<SpeciesId, SpeciesAttitudeVector>> = {
  human: {
    human: { ...SAME_SPECIES_BASE },
    // Extreme fear, disgust, hostility & purge drive toward undead
    undead: {
      fear: 0.92,
      hostility: 0.9,
      disgust: 0.94,
      trustResistance: 0.97,
      dominanceDrive: 0.42,
      protectiveness: 0.88,
      coexistenceTolerance: 0.04,
      submissionTendency: 0.08,
      threatPerception: 0.96,
      respect: 0.02,
      resentment: 0.85,
    },
    // Strong distrust/fear, yet pragmatic trade/truce remains possible with friction
    orc: {
      fear: 0.66,
      hostility: 0.68,
      disgust: 0.54,
      trustResistance: 0.76,
      dominanceDrive: 0.38,
      protectiveness: 0.72,
      coexistenceTolerance: 0.28,
      submissionTendency: 0.18,
      threatPerception: 0.74,
      respect: 0.18,
      resentment: 0.64,
    },
    // Dual ambivalent relation: HIGH respect AND HIGH resentment/envy simultaneously!
    elf: {
      fear: 0.18,
      hostility: 0.28,
      disgust: 0.14,
      trustResistance: 0.48,
      dominanceDrive: 0.46,
      protectiveness: 0.34,
      coexistenceTolerance: 0.58,
      submissionTendency: 0.24,
      threatPerception: 0.36,
      respect: 0.74,
      resentment: 0.62,
    },
  },
  orc: {
    orc: { ...SAME_SPECIES_BASE, dominanceDrive: 0.64, hostility: 0.22, protectiveness: 0.62 },
    // Hatred, predation, weak targets & territory competition
    human: {
      fear: 0.12,
      hostility: 0.82,
      disgust: 0.52,
      trustResistance: 0.82,
      dominanceDrive: 0.88,
      protectiveness: 0.2,
      coexistenceTolerance: 0.18,
      submissionTendency: 0.06,
      threatPerception: 0.42,
      respect: 0.12,
      resentment: 0.68,
    },
    // Hatred, irritation at elven fortifications & superiority
    elf: {
      fear: 0.2,
      hostility: 0.86,
      disgust: 0.62,
      trustResistance: 0.88,
      dominanceDrive: 0.9,
      protectiveness: 0.14,
      coexistenceTolerance: 0.12,
      submissionTendency: 0.04,
      threatPerception: 0.72,
      respect: 0.2,
      resentment: 0.84,
    },
    // Distinctly more tolerant: viewed as weapon/force to subjugate!
    undead: {
      fear: 0.28,
      hostility: 0.26,
      disgust: 0.22,
      trustResistance: 0.62,
      dominanceDrive: 0.84,
      protectiveness: 0.22,
      coexistenceTolerance: 0.54,
      submissionTendency: 0.08,
      threatPerception: 0.52,
      respect: 0.42,
      resentment: 0.18,
    },
  },
  undead: {
    // Low intra-species conflict; can cooperate around barrows & remains
    undead: {
      ...SAME_SPECIES_BASE,
      fear: 0.02,
      hostility: 0.1,
      disgust: 0.02,
      trustResistance: 0.22,
      protectiveness: 0.55,
      coexistenceTolerance: 0.86,
    },
    // Extreme baseline aggression toward ALL living species when uncontrolled
    human: {
      fear: 0.02,
      hostility: 0.96,
      disgust: 0.68,
      trustResistance: 0.98,
      dominanceDrive: 0.82,
      protectiveness: 0.02,
      coexistenceTolerance: 0.02,
      submissionTendency: 0.04,
      threatPerception: 0.94,
      respect: 0.04,
      resentment: 0.78,
    },
    orc: {
      fear: 0.04,
      hostility: 0.94,
      disgust: 0.62,
      trustResistance: 0.96,
      dominanceDrive: 0.8,
      protectiveness: 0.02,
      coexistenceTolerance: 0.03,
      submissionTendency: 0.12,
      threatPerception: 0.92,
      respect: 0.08,
      resentment: 0.72,
    },
    elf: {
      fear: 0.03,
      hostility: 0.95,
      disgust: 0.72,
      trustResistance: 0.98,
      dominanceDrive: 0.84,
      protectiveness: 0.02,
      coexistenceTolerance: 0.02,
      submissionTendency: 0.03,
      threatPerception: 0.95,
      respect: 0.06,
      resentment: 0.8,
    },
  },
  elf: {
    elf: { ...SAME_SPECIES_BASE, respect: 0.74, protectiveness: 0.84, coexistenceTolerance: 0.9 },
    // Protective guardianship mixed with distance/authority
    human: {
      fear: 0.08,
      hostility: 0.18,
      disgust: 0.2,
      trustResistance: 0.44,
      dominanceDrive: 0.44,
      protectiveness: 0.72,
      coexistenceTolerance: 0.64,
      submissionTendency: 0.06,
      threatPerception: 0.22,
      respect: 0.34,
      resentment: 0.22,
    },
    // Intolerant of orc aggression & camps
    orc: {
      fear: 0.28,
      hostility: 0.8,
      disgust: 0.74,
      trustResistance: 0.9,
      dominanceDrive: 0.56,
      protectiveness: 0.82,
      coexistenceTolerance: 0.12,
      submissionTendency: 0.02,
      threatPerception: 0.84,
      respect: 0.06,
      resentment: 0.74,
    },
    // Extreme intolerance toward undead threat
    undead: {
      fear: 0.38,
      hostility: 0.9,
      disgust: 0.86,
      trustResistance: 0.96,
      dominanceDrive: 0.62,
      protectiveness: 0.9,
      coexistenceTolerance: 0.05,
      submissionTendency: 0.01,
      threatPerception: 0.92,
      respect: 0.03,
      resentment: 0.82,
    },
  },
};

export function resolveSpecies(subject: Subject | undefined, state?: WorldState): SpeciesId {
  if (!subject) return 'human';
  if (subject.species) return subject.species;
  if (state && subject.factionId) {
    const fac = state.factions.find((f) => f.id === subject.factionId);
    if (fac?.primarySpecies) return fac.primarySpecies;
  }
  return 'human';
}

export function ensureSpeciesHostilityState(state: WorldState): void {
  if (!Array.isArray(state.necromanticObjects)) state.necromanticObjects = [];
  if (!Array.isArray(state.segregatedZones)) state.segregatedZones = [];
  if (!Array.isArray(state.schismGroups)) state.schismGroups = [];
  if (!Array.isArray(state.undeadControlBonds)) state.undeadControlBonds = [];
  if (!Array.isArray(state.activeNpcAnimations)) state.activeNpcAnimations = [];
  if (!state.speciesMemory) state.speciesMemory = {};
  if (typeof state.speciesConflictEventsCount !== 'number') state.speciesConflictEventsCount = 0;
  if (typeof state.controlAttemptsCount !== 'number') state.controlAttemptsCount = 0;
  if (typeof state.controlInterceptsCount !== 'number') state.controlInterceptsCount = 0;

  // Seed physical necromantic objects at existing undead/barrow hubs so cleansing & control interact with real structures
  if (state.necromanticObjects.length === 0) {
    for (const hub of state.hubs) {
      if (hub.siteType === 'barrow' || hub.foundingSpecies === 'undead') {
        state.necromanticObjects.push({
          id: `necro-obj-${state.nextId++}`,
          kind: 'barrow_totem',
          name: `Курганный алтарь «${hub.name}»`,
          hubId: hub.id,
          ownerFactionId: hub.factionId ?? 'faction-undead',
          pos: { x: Math.round(hub.pos.x + 12), z: Math.round(hub.pos.z - 8) },
          auraRadius: 68,
          power: 0.72,
          integrity: 1,
          status: 'active',
          createdTick: state.tick,
        });
      }
    }
  }
}

export function recordSpeciesMemory(
  state: WorldState,
  actorId: string,
  targetSpecies: SpeciesId,
  event: 'attack' | 'conflict' | 'coop',
): void {
  ensureSpeciesHostilityState(state);
  const store = (state.speciesMemory![actorId] ??= {});
  const cur: SpeciesMemoryStats = store[targetSpecies] ?? {
    attacksReceived: 0,
    conflictsWitnessed: 0,
    successfulCoop: 0,
    lastInteractionTick: state.tick,
  };
  if (event === 'attack') cur.attacksReceived += 1;
  else if (event === 'conflict') cur.conflictsWitnessed += 1;
  else cur.successfulCoop += 1;
  cur.lastInteractionTick = state.tick;
  store[targetSpecies] = cur;
}

export function getActiveControlBond(state: WorldState, undeadId: string): UndeadControlBond | undefined {
  return (state.undeadControlBonds ?? []).find(
    (b) => b.undeadId === undeadId && (b.status === 'active' || b.status === 'unstable'),
  );
}

export function isUndeadControlled(state: WorldState, undeadId: string): boolean {
  return Boolean(getActiveControlBond(state, undeadId));
}

/**
 * §3 Contextual 9-dimension (+ dual respect/resentment) attitude vector for a specific NPC.
 * Never reduces attitudes to a single number; respects control override on undead targets.
 */
export function getSpeciesAttitude(
  state: WorldState,
  actor: Subject,
  targetSpecies: SpeciesId,
): SpeciesAttitudeVector {
  const actorSpecies = resolveSpecies(actor, state);
  const base = BASE_SPECIES_MATRIX[actorSpecies][targetSpecies];
  const vec: SpeciesAttitudeVector = { ...base };

  // Controlled undead soften default aggression toward same-species/allied targets of controller
  if (actorSpecies === 'undead') {
    const bond = getActiveControlBond(state, actor.id);
    if (bond) {
      const controller = state.subjects.find((s) => s.id === bond.controllerId && s.alive);
      if (controller) {
        const ctrlSpecies = resolveSpecies(controller, state);
        if (bond.priorityTargetSpecies && bond.priorityTargetSpecies !== 'living' && bond.priorityTargetSpecies === targetSpecies) {
          vec.hostility = clamp01(0.92);
          vec.threatPerception = clamp01(0.92);
        } else if (targetSpecies === ctrlSpecies && bond.orderMode !== 'attack') {
          const damp = 0.72 * bond.strength;
          vec.hostility = clamp01(vec.hostility * (1 - damp));
          vec.coexistenceTolerance = clamp01(vec.coexistenceTolerance + damp * 0.6);
        } else if (bond.orderMode === 'retreat' || bond.orderMode === 'guard') {
          vec.hostility = clamp01(vec.hostility * (1 - 0.55 * bond.strength));
        }
      }
    }
  }

  // Individual RZX modulation
  const threat = actor.rzx?.limbic?.threat ?? 0.25;
  const arousal = actor.rzx?.limbic?.arousal ?? 0.3;
  const inhibition = actor.rzx?.prefrontal?.inhibition ?? 0.45;
  const focus = actor.rzx?.prefrontal?.focus ?? 0.45;

  if (actorSpecies !== targetSpecies) {
    vec.fear = clamp01(vec.fear + (threat - 0.3) * 0.22);
    vec.hostility = clamp01(vec.hostility + (arousal - 0.3) * 0.16 - (inhibition - 0.5) * 0.1);
    vec.threatPerception = clamp01(vec.threatPerception + (threat - 0.25) * 0.2);
    vec.coexistenceTolerance = clamp01(vec.coexistenceTolerance + (inhibition - 0.45) * 0.12 + (focus - 0.5) * 0.06);
  }

  // Personal memory adjustments (capped so single positive event never erases deep matrix!)
  const mem = state.speciesMemory?.[actor.id]?.[targetSpecies];
  if (mem) {
    const attackBoost = Math.min(0.28, mem.attacksReceived * 0.09);
    const conflictBoost = Math.min(0.18, mem.conflictsWitnessed * 0.05);
    const coopRelief = Math.min(0.18, mem.successfulCoop * 0.04); // capped!
    vec.hostility = clamp01(vec.hostility + attackBoost + conflictBoost - coopRelief * 0.7);
    vec.fear = clamp01(vec.fear + attackBoost * 0.8 - coopRelief * 0.4);
    vec.trustResistance = clamp01(vec.trustResistance + conflictBoost * 0.6 - coopRelief * 0.5);
    vec.coexistenceTolerance = clamp01(vec.coexistenceTolerance - attackBoost * 0.6 + coopRelief * 0.8);
    // Notice for Human->Elf: cooperation raises respect without wiping resentment!
    if (actorSpecies === 'human' && targetSpecies === 'elf') {
      vec.respect = clamp01(vec.respect + coopRelief * 0.5);
      vec.resentment = clamp01(vec.resentment + conflictBoost * 0.4 - coopRelief * 0.12);
    }
  }

  // Cultural meme sensitivity
  const memes = Object.values(actor.culture?.memes ?? {});
  if (memes.some((m) => /чист|очищ|чужак|страх|мертв/i.test(m.label))) {
    vec.hostility = clamp01(vec.hostility + 0.08);
    vec.coexistenceTolerance = clamp01(vec.coexistenceTolerance - 0.08);
  }
  if (memes.some((m) => /некро|повелит|свит/i.test(m.label)) && targetSpecies === 'undead') {
    vec.dominanceDrive = clamp01(vec.dominanceDrive + 0.16);
    vec.fear = clamp01(vec.fear - 0.12);
  }

  // Local schism tension escalates hostility inside mixed settlements
  const activeSchism = (state.schismGroups ?? []).find(
    (g) => g.hubId === actor.homeHubId && g.species === actorSpecies && g.targetSpecies === targetSpecies && g.status !== 'resolved',
  );
  if (activeSchism) {
    vec.hostility = clamp01(vec.hostility + activeSchism.tension * 0.18);
    vec.coexistenceTolerance = clamp01(vec.coexistenceTolerance - activeSchism.tension * 0.18);
  }

  return vec;
}

/**
 * Check what target priority a controlled undead inherits from its controller.
 * Returns null if uncontrolled (so caller uses base undead aggression toward ALL living).
 */
export function getControlledUndeadTargetPriority(
  state: WorldState,
  undead: Subject,
): { controllerId: string; mode: UndeadControlBond['orderMode']; targetSpecies?: SpeciesId | 'living'; targetFactionId?: string; targetHubId?: string } | null {
  const bond = getActiveControlBond(state, undead.id);
  if (!bond) return null;
  const ctrl = state.subjects.find((s) => s.id === bond.controllerId && s.alive);
  if (!ctrl) return null;
  return {
    controllerId: ctrl.id,
    mode: bond.orderMode,
    targetSpecies: bond.priorityTargetSpecies,
    targetFactionId: bond.priorityTargetFactionId,
    targetHubId: bond.priorityTargetHubId,
  };
}

/**
 * §5 Rare Universal Undead Control Check.
 * Ordinary NPCs NEVER gain control cards without genuine knowledge, aptitude, or site/object access.
 */
export function canAttemptUndeadControl(
  state: WorldState,
  actor: Subject,
  undead?: Subject,
): { ok: boolean; reason: string; score: number; controlCap: number } {
  if (!actor.alive) return { ok: false, reason: 'персонаж мёртв', score: 0, controlCap: 0 };
  const actorSpecies = resolveSpecies(actor, state);
  const roleStr = `${actor.observedTendency ?? ''} ${actor.name}`.toLowerCase();
  const hasNecroMeme = Object.values(actor.culture?.memes ?? {}).some((m) => /некро|кости|прах|мертв|повелит|курган/i.test(m.label));
  const hasNecroExp =
    (actor.experience?.['reanimate'] ?? 0) > 0.15 ||
    (actor.experience?.['necro-control'] ?? 0) > 0.1 ||
    (actor.experience?.['bone-ritual'] ?? 0) > 0.15;
  const isNecroRole = /некро|жрец|шаман|колдун|архимаг|повелит|лидер|вождь/i.test(roleStr);
  const nearNecroObj = (state.necromanticObjects ?? []).some(
    (o) => o.status === 'active' && dist2(o.pos, actor.pos) <= o.auraRadius + 30,
  );
  const hasVaultInHub = (state.boneVaults ?? []).some((v) => v.hubId === actor.homeHubId && v.status === 'active');

  const focus = actor.rzx?.prefrontal?.focus ?? 0.4;
  const horizon = actor.rzx?.prefrontal?.horizon ?? 0.4;
  const isLeader = state.hubs.some((h) => h.leaderId === actor.id) || state.factions.some((f) => f.leaderId === actor.id);

  // Strict rarity gate: commoner with none of these cannot attempt undead control!
  const qualification =
    (hasNecroMeme ? 0.35 : 0) +
    (hasNecroExp ? 0.35 : 0) +
    (isNecroRole ? 0.25 : 0) +
    (nearNecroObj ? 0.25 : 0) +
    (hasVaultInHub ? 0.18 : 0) +
    (actorSpecies === 'orc' && (isLeader || isNecroRole) ? 0.15 : 0) +
    (actorSpecies === 'undead' && isLeader ? 0.28 : 0);

  if (qualification < 0.34) {
    return { ok: false, reason: 'нет некромантических знаний, мемов или объекта связи', score: qualification, controlCap: 0 };
  }

  if (actor.energy < 0.28) {
    return { ok: false, reason: 'недостаточно сил для удержания связи', score: qualification, controlCap: 0 };
  }

  if (undead) {
    if (resolveSpecies(undead, state) !== 'undead' || !undead.alive) {
      return { ok: false, reason: 'цель не является активной нежитью', score: qualification, controlCap: 0 };
    }
    if (dist2(actor.pos, undead.pos) > 180) {
      return { ok: false, reason: 'цель вне дистанции связи', score: qualification, controlCap: 0 };
    }
  }

  const controlCap = Math.min(5, 1 + Math.floor((qualification + focus * 0.4 + horizon * 0.4) * 1.4));
  const currentCount = (state.undeadControlBonds ?? []).filter(
    (b) => b.controllerId === actor.id && (b.status === 'active' || b.status === 'unstable'),
  ).length;
  if (currentCount >= controlCap && undead && !getActiveControlBond(state, undead.id)?.controllerId.includes(actor.id)) {
    return { ok: false, reason: `достигнут предел контроля (${currentCount}/${controlCap})`, score: qualification, controlCap };
  }

  return {
    ok: true,
    reason: 'редкие условия подчинения соблюдены',
    score: clamp01(qualification + focus * 0.25),
    controlCap,
  };
}

const STAGE_ORDER: UndeadControlStage[] = [
  'contact_attempt',
  'bond_formed',
  'partial_obedience',
  'stable_control',
  'group_control',
];

export function attemptUndeadControl(
  state: WorldState,
  controller: Subject,
  undead: Subject,
  forceContest = false,
): { ok: boolean; outcome: 'completed' | 'partial' | 'blocked' | 'backfired'; bond?: UndeadControlBond; summary: string } {
  ensureSpeciesHostilityState(state);
  state.controlAttemptsCount = (state.controlAttemptsCount ?? 0) + 1;

  const check = canAttemptUndeadControl(state, controller, undead);
  if (!check.ok) {
    triggerNpcCardAnimation(state, controller.id, 'dc-01', 'refuse_shake', 'hold', 8, 'failed', undead.id, undead.pos);
    return { ok: false, outcome: 'blocked', summary: `Подчинение нежити невозможно: ${check.reason}.` };
  }

  // Real energy cost (never free!)
  controller.energy = clamp01(controller.energy - 0.16);
  controller.fatigue = clamp01((controller.fatigue ?? 0.2) + 0.12);

  const existing = getActiveControlBond(state, undead.id);
  if (existing && existing.controllerId !== controller.id) {
    if (!forceContest) {
      return contestUndeadControl(state, controller, undead);
    }
    existing.contestCount += 1;
  }

  const resistance = clamp01(0.32 + (undead.energy ?? 0.5) * 0.25 + (undead.rzx?.prefrontal?.inhibition ?? 0.4) * 0.28);
  const roll = detRand(hashString(`${controller.id}:${undead.id}:${state.tick}:${state.seed}`));
  const successMargin = check.score - resistance + (roll - 0.42) * 0.4;

  // Trigger channeling intent animation
  triggerNpcCardAnimation(state, controller.id, 'dc-01', 'necro_channel', 'hold', 16, successMargin >= 0 ? 'completed' : 'failed', undead.id, undead.pos);

  if (successMargin < -0.05) {
    // Backfire: uncontrolled undead turns aggressively toward failed caster
    undead.aggression = clamp01((undead.aggression ?? 0.7) + 0.22);
    recordSpeciesMemory(state, controller.id, 'undead', 'conflict');
    return {
      ok: false,
      outcome: 'backfired',
      summary: `${controller.name} не удержал связь с ${undead.name} — мертвец сорвался в агрессию.`,
    };
  }

  if (existing && existing.controllerId === controller.id) {
    const idx = STAGE_ORDER.indexOf(existing.stage);
    const nextStage = STAGE_ORDER[Math.min(STAGE_ORDER.length - 1, idx + 1)];
    existing.stage = nextStage;
    existing.strength = clamp01(existing.strength + 0.22);
    existing.status = existing.strength >= 0.45 ? 'active' : 'unstable';
    existing.lastMaintainedTick = state.tick;
    controller.experience['necro-control'] = clamp01((controller.experience['necro-control'] ?? 0) + 0.14);
    return {
      ok: true,
      outcome: 'completed',
      bond: existing,
      summary: `${controller.name} усилил связь с ${undead.name} до стадии «${nextStage}».`,
    };
  }

  const stage: UndeadControlStage =
    successMargin >= 0.35 ? 'stable_control' : successMargin >= 0.16 ? 'partial_obedience' : 'bond_formed';
  const ctrlSpecies = resolveSpecies(controller, state);
  const defaultEnemy: SpeciesId | 'living' =
    ctrlSpecies === 'orc' ? 'human' : ctrlSpecies === 'human' ? 'orc' : ctrlSpecies === 'elf' ? 'orc' : 'living';

  const bond: UndeadControlBond = {
    id: `ubond-${state.nextId++}`,
    controllerId: controller.id,
    undeadId: undead.id,
    stage,
    strength: clamp01(0.38 + Math.max(0, successMargin)),
    resistance,
    upkeepEnergyPerCycle: 0.04,
    maxRange: 260,
    priorityTargetSpecies: defaultEnemy,
    priorityTargetFactionId: controller.factionId,
    orderMode: stage === 'stable_control' ? 'follow' : 'guard',
    establishedTick: state.tick,
    lastMaintainedTick: state.tick,
    contestCount: 0,
    status: stage === 'bond_formed' ? 'unstable' : 'active',
  };
  state.undeadControlBonds!.push(bond);
  controller.experience['necro-control'] = clamp01((controller.experience['necro-control'] ?? 0) + 0.12);

  return {
    ok: true,
    outcome: stage === 'bond_formed' ? 'partial' : 'completed',
    bond,
    summary: `${controller.name} подчинил нежить ${undead.name} (${stage}, цель: ${defaultEnemy}).`,
  };
}

export function contestUndeadControl(
  state: WorldState,
  challenger: Subject,
  undead: Subject,
): { ok: boolean; outcome: 'completed' | 'partial' | 'blocked' | 'backfired'; bond?: UndeadControlBond; summary: string } {
  ensureSpeciesHostilityState(state);
  const existing = getActiveControlBond(state, undead.id);
  if (!existing) return attemptUndeadControl(state, challenger, undead, true);
  if (existing.controllerId === challenger.id) return attemptUndeadControl(state, challenger, undead, true);

  const check = canAttemptUndeadControl(state, challenger, undead);
  if (!check.ok) {
    return { ok: false, outcome: 'blocked', summary: `Перехват контроля невозможен: ${check.reason}.` };
  }

  challenger.energy = clamp01(challenger.energy - 0.18);
  existing.contestCount += 1;
  const defender = state.subjects.find((s) => s.id === existing.controllerId && s.alive);
  const defScore = defender ? existing.strength * 0.7 + (defender.rzx?.prefrontal?.focus ?? 0.4) * 0.4 : 0.1;
  const roll = detRand(hashString(`contest:${challenger.id}:${undead.id}:${state.tick}`));
  const win = check.score + roll * 0.35 > defScore;

  if (win) {
    existing.status = 'intercepted';
    state.controlInterceptsCount = (state.controlInterceptsCount ?? 0) + 1;
    const newBond: UndeadControlBond = {
      id: `ubond-${state.nextId++}`,
      controllerId: challenger.id,
      undeadId: undead.id,
      stage: 'partial_obedience',
      strength: clamp01(0.42 + check.score * 0.3),
      resistance: existing.resistance,
      upkeepEnergyPerCycle: 0.045,
      maxRange: 260,
      priorityTargetSpecies: resolveSpecies(challenger, state) === 'orc' ? 'human' : 'orc',
      priorityTargetFactionId: challenger.factionId,
      orderMode: 'attack',
      establishedTick: state.tick,
      lastMaintainedTick: state.tick,
      contestCount: existing.contestCount,
      status: 'active',
    };
    state.undeadControlBonds!.push(newBond);
    triggerNpcCardAnimation(state, challenger.id, 'dc-04', 'necro_channel', 'hold', 16, 'completed', undead.id, undead.pos);
    return {
      ok: true,
      outcome: 'completed',
      bond: newBond,
      summary: `${challenger.name} перехватил контроль над нежитью ${undead.name}.`,
    };
  }

  existing.strength = clamp01(existing.strength - 0.12);
  if (existing.strength < 0.25) existing.status = 'unstable';
  triggerNpcCardAnimation(state, challenger.id, 'dc-04', 'refuse_shake', 'hold', 10, 'failed', undead.id, undead.pos);
  return {
    ok: false,
    outcome: 'backfired',
    bond: existing,
    summary: `${challenger.name} не смог перехватить контроль над ${undead.name}, но ослабил чужую связь.`,
  };
}

export function commandControlledUndead(
  state: WorldState,
  controller: Subject,
  undead: Subject,
  orderMode: UndeadControlBond['orderMode'],
  targetSpecies?: SpeciesId | 'living',
): boolean {
  const bond = getActiveControlBond(state, undead.id);
  if (!bond || bond.controllerId !== controller.id) return false;
  bond.orderMode = orderMode;
  if (targetSpecies) bond.priorityTargetSpecies = targetSpecies;
  bond.lastMaintainedTick = state.tick;
  triggerNpcCardAnimation(state, controller.id, 'dc-06', 'proclaim_decree', 'hold', 10, 'completed', undead.id, undead.pos);
  return true;
}

/**
 * Maintain undead control bonds: upkeep energy cost, max range, and IMMEDIATE release
 * if controller dies or collapses — undead reverts to native aggression against ALL living!
 */
export function stepUndeadControlBonds(state: WorldState): void {
  ensureSpeciesHostilityState(state);
  for (const bond of state.undeadControlBonds!) {
    if (bond.status !== 'active' && bond.status !== 'unstable') continue;
    const ctrl = state.subjects.find((s) => s.id === bond.controllerId);
    const undead = state.subjects.find((s) => s.id === bond.undeadId);
    if (!ctrl || !ctrl.alive || !undead || !undead.alive) {
      bond.status = 'broken';
      if (undead && undead.alive) {
        // Reverting to native aggressive living-hatred!
        undead.aggression = clamp01(Math.max(0.82, (undead.aggression ?? 0.5) + 0.35));
      }
      continue;
    }

    const d = dist2(ctrl.pos, undead.pos);
    if (d > bond.maxRange * 1.4) {
      bond.strength = clamp01(bond.strength - 0.14);
      bond.status = 'unstable';
    } else if (ctrl.energy > bond.upkeepEnergyPerCycle + 0.08) {
      ctrl.energy = clamp01(ctrl.energy - bond.upkeepEnergyPerCycle);
      bond.lastMaintainedTick = state.tick;
    } else {
      bond.strength = clamp01(bond.strength - 0.18);
      bond.status = 'unstable';
    }

    if (bond.strength <= 0.08) {
      bond.status = 'broken';
      undead.aggression = clamp01(Math.max(0.85, (undead.aggression ?? 0.6) + 0.3));
    }
  }
}

// === Necromantic Objects, Segregated Zones & Local Schisms ===

export function createNecromanticObject(
  state: WorldState,
  pos: { x: number; z: number },
  ownerFactionId: string,
  kind: NecromanticObjectKind,
  hubId?: string,
  creatorId?: string,
): NecromanticObject {
  ensureSpeciesHostilityState(state);
  const labelMap: Record<NecromanticObjectKind, string> = {
    barrow_totem: 'Курганный тотем',
    bone_altar: 'Костяной алтарь',
    soul_lantern: 'Фонарь праха',
    curse_stone: 'Камень проклятия',
  };
  const obj: NecromanticObject = {
    id: `necro-obj-${state.nextId++}`,
    kind,
    name: `${labelMap[kind]} #${state.nextId}`,
    hubId,
    ownerFactionId,
    creatorId,
    pos: { x: Math.round(pos.x), z: Math.round(pos.z) },
    auraRadius: kind === 'barrow_totem' ? 72 : 48,
    power: 0.65,
    integrity: 1,
    status: 'active',
    createdTick: state.tick,
  };
  state.necromanticObjects!.push(obj);
  return obj;
}

export function createSegregatedZone(
  state: WorldState,
  hub: SettlementHub,
  restrictedSpecies: SpeciesId[],
  kind: SegregatedZone['kind'],
  enforcedBy: string,
): SegregatedZone {
  ensureSpeciesHostilityState(state);
  const existing = state.segregatedZones!.find(
    (z) => z.hubId === hub.id && z.kind === kind && z.status === 'active' && z.restrictedSpecies.some((s) => restrictedSpecies.includes(s)),
  );
  if (existing) {
    existing.compliance = clamp01(existing.compliance + 0.1);
    return existing;
  }
  const allowed: SpeciesId[] = (['human', 'orc', 'elf', 'undead'] as SpeciesId[]).filter((s) => !restrictedSpecies.includes(s));
  const zone: SegregatedZone = {
    id: `seg-${state.nextId++}`,
    hubId: hub.id,
    name: `Раздельная зона (${restrictedSpecies.map((s) => SPECIES_LABEL_RU[s]).join('/')})`,
    restrictedSpecies,
    allowedSpecies: allowed,
    centerOffset: { x: kind === 'burial' ? 14 : -10, z: kind === 'housing' ? 8 : -8 },
    radius: kind === 'border' ? 42 : 24,
    kind,
    enforcedBy,
    compliance: 0.65,
    violations: 0,
    status: 'active',
    createdTick: state.tick,
  };
  state.segregatedZones!.push(zone);
  return zone;
}

export function upsertSchismGroup(
  state: WorldState,
  hubId: string,
  species: SpeciesId,
  targetSpecies: SpeciesId,
  demand: LocalSchismGroup['demand'],
  memberId: string,
): LocalSchismGroup {
  ensureSpeciesHostilityState(state);
  let grp = state.schismGroups!.find(
    (g) => g.hubId === hubId && g.species === species && g.targetSpecies === targetSpecies && g.status !== 'resolved',
  );
  if (!grp) {
    const demandLabel: Record<LocalSchismGroup['demand'], string> = {
      expel_undead: 'Требование изгнания нежити',
      segregate_orcs: 'Требование отделения орков',
      protect_graves: 'Стража могил',
      equal_rights_elves: 'За равноправие с эльфами',
      claim_undead_weapon: 'За подчинение мертвецов',
      restrict_orcs: 'Против орочьего влияния',
      purge_necromancy: 'Очищение от некромантии',
    };
    grp = {
      id: `schism-${state.nextId++}`,
      hubId,
      name: demandLabel[demand],
      species,
      targetSpecies,
      demand,
      memberIds: [memberId],
      tension: 0.45,
      pressureScore: 0.35,
      actionsCount: 1,
      status: 'forming',
      createdTick: state.tick,
      lastActivityTick: state.tick,
    };
    state.schismGroups!.push(grp);
  } else {
    if (!grp.memberIds.includes(memberId)) grp.memberIds.push(memberId);
    grp.tension = clamp01(grp.tension + 0.08);
    grp.pressureScore = clamp01(grp.pressureScore + 0.07);
    grp.actionsCount += 1;
    grp.lastActivityTick = state.tick;
    if (grp.memberIds.length >= 2 && grp.tension >= 0.55) grp.status = 'active';
    if (grp.tension >= 0.8) grp.status = 'escalating';
  }
  return grp;
}

// === §10 NPC Card Animation Lifecycle (Intent -> Select -> Execute -> Feedback) ===

export function selectCardAnimationProfile(card: NpcActionCardDefinition): NpcCardAnimationProfile {
  if (card.animationProfile) return card.animationProfile;
  if (card.isControlCard || card.worldEffect === 'undead-control') {
    return { primaryTag: 'necro_channel', variants: ['necro_channel', 'ward_stance'], fallback: 'refuse_shake', movementProfile: 'hold', durationTicks: 16, requiresSuccessForPrimary: true, interruptOnDamage: true };
  }
  if (card.category === 'risk' || card.worldEffect === 'raid-action' || card.worldEffect === 'challenge-action') {
    return { primaryTag: 'threat_lunge', variants: ['threat_lunge', 'chase_lean'], fallback: 'refuse_shake', movementProfile: 'approach', durationTicks: 12, interruptOnLossOfTarget: true };
  }
  if (card.category === 'social' || card.worldEffect === 'rumor-action') {
    return { primaryTag: 'rally_arms', variants: ['rally_arms', 'council_talk'], fallback: 'observe_watch', movementProfile: 'gather', durationTicks: 10 };
  }
  return { primaryTag: 'observe_watch', variants: ['observe_watch', 'council_talk'], fallback: 'idle_neutral', movementProfile: 'hold', durationTicks: 8 };
}

export function triggerNpcCardAnimation(
  state: WorldState,
  actorId: string,
  cardId: string,
  tag: NpcAnimationTag,
  movementProfile: NpcCardAnimationProfile['movementProfile'],
  durationTicks: number,
  outcome: NpcCardAnimationState['outcome'],
  targetId?: string,
  targetPos?: { x: number; z: number },
): void {
  ensureSpeciesHostilityState(state);
  const anims = state.activeNpcAnimations!;
  const existingIdx = anims.findIndex((a) => a.actorId === actorId);
  const entry: NpcCardAnimationState = {
    actorId,
    cardId,
    tag,
    movementProfile,
    targetId,
    targetPos: targetPos ? { x: targetPos.x, z: targetPos.z } : undefined,
    startedTick: state.tick,
    expiresTick: state.tick + Math.max(4, durationTicks),
    outcome,
  };
  if (existingIdx >= 0) anims[existingIdx] = entry;
  else anims.push(entry);
  // Cap active list to avoid unbounded memory with huge populations
  if (anims.length > 260) anims.splice(0, anims.length - 260);
}

export function interruptNpcAnimation(state: WorldState, actorId: string): void {
  const anims = state.activeNpcAnimations;
  if (!anims) return;
  const found = anims.find((a) => a.actorId === actorId);
  if (found) {
    found.outcome = 'interrupted';
    found.expiresTick = state.tick;
  }
}

export function stepNpcAnimations(state: WorldState): void {
  if (!state.activeNpcAnimations || state.activeNpcAnimations.length === 0) return;
  state.activeNpcAnimations = state.activeNpcAnimations.filter(
    (a) => a.expiresTick > state.tick && a.outcome !== 'interrupted',
  );
}

// === §3.1 High-Priority RZX Resonance Boost for Species Hostility Cards ===

export function computeSpeciesHostilityCardBoost(
  state: WorldState,
  actor: Subject,
  card: NpcActionCardDefinition,
): { mult: number; reason: string; target?: Subject } {
  if (!card.hostilityCode && !card.isControlCard) return { mult: 1, reason: '' };
  const actorSpecies = resolveSpecies(actor, state);

  // Find locally perceived non-same-species subjects (strict local knowledge <= 68m OR same hub!)
  const nearby = state.subjects.filter(
    (other) =>
      other.id !== actor.id &&
      other.alive &&
      resolveSpecies(other, state) !== actorSpecies &&
      (other.homeHubId === actor.homeHubId || dist2(other.pos, actor.pos) <= 68),
  );

  // Control cards are strictly gated by rarity!
  if (card.isControlCard) {
    const undeadTarget = nearby.find((o) => resolveSpecies(o, state) === 'undead');
    const check = canAttemptUndeadControl(state, actor, undeadTarget);
    if (!check.ok || !undeadTarget) return { mult: 0.05, reason: check.reason };
    return { mult: 1.9 + check.score * 0.7, reason: 'редкий резонанс подчинения нежити', target: undeadTarget };
  }

  if (nearby.length === 0) return { mult: 0.25, reason: 'нет чужого вида поблизости' };

  const matchTarget =
    card.targetSpecies === 'living'
      ? nearby.find((o) => resolveSpecies(o, state) !== 'undead')
      : card.targetSpecies && card.targetSpecies !== 'any'
        ? nearby.find((o) => resolveSpecies(o, state) === card.targetSpecies)
        : nearby[0];

  if (!matchTarget) return { mult: 0.2, reason: 'целевой вид не обнаружен локально' };

  const targetSpecies = resolveSpecies(matchTarget, state);
  const att = getSpeciesAttitude(state, actor, targetSpecies);

  // Uncontrolled undead gain MASSIVE priority boost to attack living!
  if (actorSpecies === 'undead' && !isUndeadControlled(state, actor.id) && targetSpecies !== 'undead') {
    return { mult: 2.8 + att.hostility * 0.9, reason: 'агрессия неподчинённой нежити к живому', target: matchTarget };
  }
  // Human encountering undead -> extreme priority boost!
  if (actorSpecies === 'human' && targetSpecies === 'undead') {
    return { mult: 2.45 + att.fear * 0.75, reason: 'экстремальный страх и неприязнь к нежити', target: matchTarget };
  }
  // Human dual attitude toward elf
  if (actorSpecies === 'human' && targetSpecies === 'elf') {
    return { mult: 1.45 + Math.max(att.respect, att.resentment) * 0.65, reason: 'противоречивое отношение к эльфам', target: matchTarget };
  }
  // Orc encountering undead -> subjugation drive
  if (actorSpecies === 'orc' && targetSpecies === 'undead') {
    return { mult: 1.75 + att.dominanceDrive * 0.7, reason: 'тяга орков к подчинению нежити', target: matchTarget };
  }
  return {
    mult: 1.65 + att.hostility * 0.95 + att.threatPerception * 0.45,
    reason: `видовая неприязнь (${SPECIES_LABEL_RU[actorSpecies]} → ${SPECIES_LABEL_RU[targetSpecies]})`,
    target: matchTarget,
  };
}

// === §8 SHARED Faction Leader Card Rebalancing Helper (Player & NPC Identical!) ===

export function computeFactionLeaderCardBoost(
  card: DecreeCardDefinition,
  state: WorldState,
  issuerId: string,
  targetHub?: SettlementHub,
): { boost: number; reason?: string } {
  // Identify issuer species uniformly for both player and NPC leaders
  let issuerSpecies: SpeciesId = 'human';
  if (issuerId === 'player') {
    issuerSpecies = state.playerSpecies ?? state.hubs.find((h) => h.factionId === 'faction-player')?.foundingSpecies ?? 'human';
  } else {
    const subj = state.subjects.find((s) => s.id === issuerId);
    issuerSpecies = subj ? resolveSpecies(subj, state) : (targetHub?.foundingSpecies ?? 'human');
  }

  let boost = 0;
  let reason: string | undefined;

  // Neutral baseline: own-faction policies start at 0.00 just like universal policies!
  // Only genuine rival-doctrine incompatibility penalizes cross-species policies.
  if (card.factionProfile && card.factionProfile !== issuerSpecies) {
    boost -= 0.14;
    reason = `чужая доктрина (${SPECIES_LABEL_RU[card.factionProfile]})`;
  }

  // Purely situational relevance when active inter-species friction or real threats exist
  const hasMixed = state.hubs.some((h) => {
    const sp = new Set(state.subjects.filter((s) => s.alive && s.homeHubId === h.id).map((s) => resolveSpecies(s, state)));
    return sp.size >= 2;
  });
  const hasSchism = (state.schismGroups ?? []).some((g) => g.status !== 'resolved');
  const hasNecroObj = (state.necromanticObjects ?? []).some((o) => o.status === 'active');

  if (card.speciesHostilityTags && card.speciesHostilityTags.length > 0) {
    if (hasMixed || hasSchism) {
      boost += 0.07;
      reason = reason ?? 'межвидовой конфликт в поселениях';
    }
    if (hasNecroObj && card.speciesHostilityTags.includes('undead')) {
      boost += 0.06;
    }
  }

  // Scarcity/conflict situational relevance for leader policy cards matching real hub state
  const lowFood = targetHub ? targetHub.stores.grain < 24 : false;
  if (lowFood && (card.category === 'food' || card.category === 'agriculture' || card.category === 'trade')) {
    boost += 0.06;
    reason = reason ?? 'актуальная нехватка продовольствия';
  }
  if (state.skirmishes.length > 0 && (card.category === 'military' || card.category === 'guard')) {
    boost += 0.06;
    reason = reason ?? 'активные столкновения';
  }

  return { boost, reason };
}

// === Execute Everyday Hostility & Control Cards ===

export function executeSpeciesHostilityAction(
  state: WorldState,
  card: NpcActionCardDefinition,
  actor: Subject,
  hub: SettlementHub,
  partner?: Subject,
): { outcome: 'completed' | 'partial' | 'blocked' | 'guard-intervened' | 'backfired'; summary: string; targetId?: string } {
  ensureSpeciesHostilityState(state);
  const code = card.hostilityCode ?? '';
  const actorSpecies = resolveSpecies(actor, state);
  const animProf = selectCardAnimationProfile(card);

  // Resolve real nearby target matching card targetSpecies
  const target =
    partner && (!card.targetSpecies || card.targetSpecies === 'any' || (card.targetSpecies === 'living' ? resolveSpecies(partner, state) !== 'undead' : resolveSpecies(partner, state) === card.targetSpecies))
      ? partner
      : state.subjects.find(
          (o) =>
            o.id !== actor.id &&
            o.alive &&
            (o.homeHubId === hub.id || dist2(o.pos, actor.pos) <= 90) &&
            (card.targetSpecies === 'living'
              ? resolveSpecies(o, state) !== 'undead'
              : card.targetSpecies && card.targetSpecies !== 'any'
                ? resolveSpecies(o, state) === card.targetSpecies
                : resolveSpecies(o, state) !== actorSpecies),
        );

  // Universal Control Cards (DC-01..DC-06)
  if (card.isControlCard) {
    if (!target || resolveSpecies(target, state) !== 'undead') {
      triggerNpcCardAnimation(state, actor.id, card.id, animProf.fallback, 'hold', 8, 'failed');
      return { outcome: 'blocked', summary: `${actor.name} не нашёл нежить в пределах досягаемости.` };
    }
    if (code === 'DC-04') {
      const r = contestUndeadControl(state, actor, target);
      return { outcome: r.outcome, summary: r.summary, targetId: target.id };
    }
    if (code === 'DC-06') {
      const ok = commandControlledUndead(state, actor, target, 'retreat');
      return {
        outcome: ok ? 'completed' : 'blocked',
        summary: ok ? `${actor.name} приказал подконтрольной нежити ${target.name} отступить.` : 'Связь контроля не принадлежит этому персонажу.',
        targetId: target.id,
      };
    }
    const r = attemptUndeadControl(state, actor, target, code === 'DC-05');
    return { outcome: r.outcome, summary: r.summary, targetId: target.id };
  }

  state.speciesConflictEventsCount = (state.speciesConflictEventsCount ?? 0) + 1;
  const targetSpecies = target ? resolveSpecies(target, state) : (card.targetSpecies && card.targetSpecies !== 'living' && card.targetSpecies !== 'any' ? card.targetSpecies : 'human');

  // Specific physical effects per hostility card group
  if (code.startsWith('HN-')) {
    if (code === 'HN-01' || code === 'HN-05' || code === 'HN-08') {
      if (target) {
        const dx = actor.pos.x - target.pos.x;
        const dz = actor.pos.z - target.pos.z;
        const d = Math.max(0.1, Math.hypot(dx, dz));
        actor.pos.x += (dx / d) * 6;
        actor.pos.z += (dz / d) * 6;
        recordSpeciesMemory(state, actor.id, 'undead', 'conflict');
      }
      if (code === 'HN-05' || code === 'HN-08') {
        upsertSchismGroup(state, hub.id, 'human', 'undead', 'expel_undead', actor.id);
      }
      triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, 'completed', target?.id, target?.pos);
      return { outcome: 'completed', summary: `${actor.name} избегает нежити и отказывается делить пространство в «${hub.name}».`, targetId: target?.id };
    }
    if (code === 'HN-02' || code === 'HN-04' || code === 'HN-07') {
      if (target) {
        const kStore = getOrCreateActorKnowledge(state, actor.factionId ?? 'faction-player');
        recordKnowledgeEntry(kStore, {
          objectId: target.id,
          objectKind: 'army',
          label: `Замечена нежить: ${target.name}`,
          pos: { ...target.pos },
          factionIdHint: target.factionId,
          statusHint: 'active',
          estimatedCount: 1,
          lastSeenTick: state.tick,
          receivedTick: state.tick,
          source: 'direct_observation',
          confidence: 0.85,
          distortion: 0.05,
          reporterId: actor.id,
        });
      }
      triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, 'completed', target?.id, target?.pos);
      return { outcome: 'completed', summary: `${actor.name} поднял тревогу и отслеживает перемещения нежити.`, targetId: target?.id };
    }
    if (code === 'HN-03' || code === 'HN-09') {
      upsertSchismGroup(state, hub.id, 'human', 'undead', 'expel_undead', actor.id);
      triggerNpcCardAnimation(state, actor.id, card.id, 'rally_arms', 'gather', 12, 'completed', target?.id, target?.pos);
      return { outcome: 'completed', summary: `${actor.name} собирает соседей с требованием изгнать нежить из «${hub.name}».`, targetId: target?.id };
    }
    if (code === 'HN-06') {
      createSegregatedZone(state, hub, ['undead'], 'burial', actor.id);
      upsertSchismGroup(state, hub.id, 'human', 'undead', 'protect_graves', actor.id);
      triggerNpcCardAnimation(state, actor.id, card.id, 'guard_block', 'patrol', 12, 'completed');
      return { outcome: 'completed', summary: `${actor.name} выставил защиту вокруг могил в «${hub.name}».` };
    }
    if (code === 'HN-10') {
      const obj = (state.necromanticObjects ?? []).find((o) => o.status === 'active' && dist2(o.pos, hub.pos) <= 120);
      if (obj) {
        obj.integrity = clamp01(obj.integrity - 0.38);
        if (obj.integrity <= 0.05) obj.status = 'destroyed';
        else obj.status = 'damaged';
        triggerNpcCardAnimation(state, actor.id, card.id, 'threat_lunge', 'approach', 14, 'completed', obj.id, obj.pos);
        return { outcome: 'completed', summary: `${actor.name} поджёг и повредил «${obj.name}» (целостность ${Math.round(obj.integrity * 100)}%).`, targetId: obj.id };
      }
      triggerNpcCardAnimation(state, actor.id, card.id, animProf.fallback, 'hold', 8, 'failed');
      return { outcome: 'blocked', summary: `${actor.name} не нашёл некромантического объекта рядом с «${hub.name}».` };
    }
  }

  if (code.startsWith('HO-')) {
    upsertSchismGroup(state, hub.id, 'human', 'orc', 'segregate_orcs', actor.id);
    if (code === 'HO-04') {
      createSegregatedZone(state, hub, ['orc'], 'housing', actor.id);
    } else if (code === 'HO-05' && hub.stores.grain >= 2) {
      hub.stores.grain = Math.max(0, hub.stores.grain - 1);
      state.stashes = state.stashes ?? [];
      state.stashes.push({
        id: `stash-${state.nextId++}`,
        hubId: hub.id,
        ownerId: actor.id,
        pos: { x: Math.round(actor.pos.x), z: Math.round(actor.pos.z) },
        bundle: { grain: 1, timber: 0, stone: 0, water: 0, tools: 0 },
        concealment: 0.75,
        discoveredByIds: [],
        status: 'hidden',
        createdTick: state.tick,
      });
    }
    if (target) recordSpeciesMemory(state, actor.id, 'orc', 'conflict');
    triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, 'completed', target?.id, target?.pos);
    return { outcome: 'completed', summary: `${actor.name}: «${card.name}» усилило напряжение против орков в «${hub.name}».`, targetId: target?.id };
  }

  if (code.startsWith('HE-')) {
    // Dual respect + resentment toward elves!
    if (code === 'HE-01' || code === 'HE-04') {
      actor.experience['elven-craft'] = clamp01((actor.experience['elven-craft'] ?? 0) + 0.08);
      if (target) recordSpeciesMemory(state, actor.id, 'elf', 'coop');
    } else {
      upsertSchismGroup(state, hub.id, 'human', 'elf', 'equal_rights_elves', actor.id);
      if (target) recordSpeciesMemory(state, actor.id, 'elf', 'conflict');
    }
    triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, 'completed', target?.id, target?.pos);
    return { outcome: 'completed', summary: `${actor.name} проявил двойственное отношение к эльфам («${card.name}»).`, targetId: target?.id };
  }

  if (code.startsWith('OO-')) {
    if (target) {
      target.energy = clamp01(target.energy - 0.08);
      actor.aggression = clamp01((actor.aggression ?? 0.4) + 0.1);
      recordSpeciesMemory(state, target.id, 'orc', 'attack');
      if (code === 'OO-02' && hub.stores.grain >= 1) {
        hub.stores.grain = Math.max(0, hub.stores.grain - 1);
        state.stashes = state.stashes ?? [];
        state.stashes.push({
          id: `stash-${state.nextId++}`,
          hubId: hub.id,
          ownerId: actor.id,
          pos: { x: Math.round(actor.pos.x), z: Math.round(actor.pos.z) },
          bundle: { grain: 1, timber: 0, stone: 0, water: 0, tools: 0 },
          concealment: 0.35,
          discoveredByIds: [],
          status: 'hidden',
          createdTick: state.tick,
        });
      }
    }
    triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, target ? 'completed' : 'failed', target?.id, target?.pos);
    return { outcome: target ? 'completed' : 'partial', summary: `${actor.name} спровоцировал ${target?.name ?? SPECIES_LABEL_RU[targetSpecies]} («${card.name}»).`, targetId: target?.id };
  }

  if (code.startsWith('ON-')) {
    if (code === 'ON-02' || code === 'ON-03' || code === 'ON-06') {
      if (target && resolveSpecies(target, state) === 'undead') {
        const res = code === 'ON-06' ? contestUndeadControl(state, actor, target) : attemptUndeadControl(state, actor, target);
        return { outcome: res.outcome, summary: res.summary, targetId: target.id };
      }
      upsertSchismGroup(state, hub.id, 'orc', 'undead', 'claim_undead_weapon', actor.id);
    } else if (code === 'ON-04') {
      if (!actor.culture) {
        actor.culture = {
          weights: { human: 0.1, orc: 0.8, elf: 0.05, undead: 0.05 },
          resistance: 0.45,
          openness: 0.55,
          memes: {},
          acquiredCulturalCards: [],
          distortionTendency: 0.2,
          lastDriftTick: state.tick,
        };
      }
      if (!Object.values(actor.culture.memes).some((m) => m.label.includes('некро'))) {
        const mid = `meme-necro-${state.nextId++}`;
        actor.culture.memes[mid] = {
          memeId: mid,
          sourceSpecies: 'undead',
          label: 'некро-контроль',
          stage: 'acquired',
          familiarity: 0.65,
          adoption: 0.55,
          distortion: 0.1,
          exposures: 1,
          lastTick: state.tick,
          originHubId: hub.id,
        };
      }
    }
    triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, 'completed', target?.id, target?.pos);
    return { outcome: 'completed', summary: `${actor.name}: «${card.name}» усилило тягу орков подчинить нежить.`, targetId: target?.id };
  }

  if (code.startsWith('EN-')) {
    if (target && resolveSpecies(target, state) === 'undead' && (code === 'EN-01' || code === 'EN-03' || code === 'EN-08')) {
      target.integrity = clamp01(target.integrity - 0.2);
      if (target.integrity <= 0 && target.alive) {
        finalizeNpcDeathCleanup(state, target, `Уничтожен эльфийским барьером (${code}) от ${actor.name}`);
      }
      recordSpeciesMemory(state, target.id, 'elf', 'attack');
    }
    if (code === 'EN-04' || code === 'EN-05' || code === 'EN-06') {
      createSegregatedZone(state, hub, ['orc', 'undead'], 'border', actor.id);
      upsertSchismGroup(state, hub.id, 'elf', 'orc', 'restrict_orcs', actor.id);
    }
    if (code === 'EN-02') {
      createSegregatedZone(state, hub, ['undead'], 'burial', actor.id);
    }
    triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, 'completed', target?.id, target?.pos);
    return { outcome: 'completed', summary: `${actor.name}: «${card.name}» усилило эльфийский барьер против ${SPECIES_LABEL_RU[targetSpecies]}.`, targetId: target?.id };
  }

  if (code.startsWith('UN-')) {
    // Uncontrolled undead attack/pursue living!
    if (isUndeadControlled(state, actor.id)) {
      const bond = getActiveControlBond(state, actor.id)!;
      if (bond.orderMode === 'retreat' || (target && bond.priorityTargetSpecies && bond.priorityTargetSpecies !== 'living' && resolveSpecies(target, state) !== bond.priorityTargetSpecies)) {
        triggerNpcCardAnimation(state, actor.id, card.id, 'observe_watch', 'hold', 8, 'failed');
        return { outcome: 'blocked', summary: `${actor.name} удерживается контролем от атаки на ${target?.name ?? 'живых'}.` };
      }
    }
    if (target && resolveSpecies(target, state) !== 'undead') {
      const dx = target.pos.x - actor.pos.x;
      const dz = target.pos.z - actor.pos.z;
      const d = Math.max(0.1, Math.hypot(dx, dz));
      actor.pos.x += (dx / d) * Math.min(4.5, d * 0.4);
      actor.pos.z += (dz / d) * Math.min(4.5, d * 0.4);
      if (d <= 28) {
        target.integrity = clamp01(target.integrity - 0.14);
        target.energy = clamp01(target.energy - 0.08);
        recordSpeciesMemory(state, target.id, 'undead', 'attack');
      }
      triggerNpcCardAnimation(state, actor.id, card.id, 'chase_lean', 'chase', 14, 'completed', target.id, target.pos);
      return { outcome: 'completed', summary: `${actor.name} преследует и атакует живую цель ${target.name}.`, targetId: target.id };
    }
    triggerNpcCardAnimation(state, actor.id, card.id, animProf.fallback, 'patrol', 8, 'failed');
    return { outcome: 'partial', summary: `${actor.name} высматривает живых нарушителей.` };
  }

  triggerNpcCardAnimation(state, actor.id, card.id, animProf.primaryTag, animProf.movementProfile, animProf.durationTicks, 'completed', target?.id, target?.pos);
  return { outcome: 'completed', summary: `${actor.name} применил «${card.name}».`, targetId: target?.id };
}

/**
 * §6 Core Mixed-Settlement Hostility Tick.
 * Runs inside stepWorld: political unity or peace decrees do NOT suppress deep species friction!
 */
export function stepSpeciesHostility(state: WorldState): void {
  ensureSpeciesHostilityState(state);
  stepUndeadControlBonds(state);
  stepNpcAnimations(state);

  for (const hub of state.hubs) {
    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (residents.length < 2) continue;

    const bySpecies: Partial<Record<SpeciesId, Subject[]>> = {};
    for (const r of residents) {
      const sp = resolveSpecies(r, state);
      (bySpecies[sp] ??= []).push(r);
    }
    const presentSpecies = Object.keys(bySpecies) as SpeciesId[];
    if (presentSpecies.length < 2) continue;

    // 1. Uncontrolled undead actively pursue nearby living inside the same hub
    for (const undead of bySpecies.undead ?? []) {
      if (isUndeadControlled(state, undead.id)) continue;
      const livingTarget = residents.find((r) => resolveSpecies(r, state) !== 'undead' && dist2(r.pos, undead.pos) <= 52);
      if (livingTarget) {
        undead.aggression = clamp01(Math.max(0.84, (undead.aggression ?? 0.6) + 0.12));
        recordSpeciesMemory(state, livingTarget.id, 'undead', 'conflict');
        ingestCognitiveSignal(
          livingTarget,
          {
            kind: 'ThreatCue',
            tick: state.tick,
            intensity: 0.52,
            valence: -0.45,
            sourceId: undead.id,
            location: { ...undead.pos },
            summary: `Неконтролируемая нежить (${undead.name}) рядом`,
          },
          state.ablation?.rzxLimbicEnabled !== false,
        );
        state.speciesConflictEventsCount = (state.speciesConflictEventsCount ?? 0) + 1;
        triggerNpcCardAnimation(state, undead.id, 'un-04', 'chase_lean', 'chase', 12, 'active', livingTarget.id, livingTarget.pos);
        triggerNpcCardAnimation(state, livingTarget.id, 'hn-01', 'retreat_step', 'retreat', 10, 'active', undead.id, undead.pos);
        if (resolveSpecies(livingTarget, state) === 'human') {
          upsertSchismGroup(state, hub.id, 'human', 'undead', 'expel_undead', livingTarget.id);
        }
      }
    }

    // 2. Humans & Orcs friction even under a shared ruler!
    if ((bySpecies.human?.length ?? 0) > 0 && (bySpecies.orc?.length ?? 0) > 0) {
      const h0 = bySpecies.human![state.tick % bySpecies.human!.length];
      const o0 = bySpecies.orc![state.tick % bySpecies.orc!.length];
      if (dist2(h0.pos, o0.pos) <= 48) {
        const attHO = getSpeciesAttitude(state, h0, 'orc');
        if (attHO.hostility > 0.55) {
          recordSpeciesMemory(state, h0.id, 'orc', 'conflict');
          recordSpeciesMemory(state, o0.id, 'human', 'conflict');
          upsertSchismGroup(state, hub.id, 'human', 'orc', 'segregate_orcs', h0.id);
          state.speciesConflictEventsCount = (state.speciesConflictEventsCount ?? 0) + 1;
          triggerNpcCardAnimation(state, o0.id, 'oo-01', 'threat_lunge', 'approach', 10, 'active', h0.id, h0.pos);
          triggerNpcCardAnimation(state, h0.id, 'ho-01', 'ward_stance', 'retreat', 10, 'active', o0.id, o0.pos);
        }
      }
    }

    // 3. Elves & Orcs strong intolerance
    if ((bySpecies.elf?.length ?? 0) > 0 && (bySpecies.orc?.length ?? 0) > 0) {
      const e0 = bySpecies.elf![0];
      const o0 = bySpecies.orc![0];
      upsertSchismGroup(state, hub.id, 'elf', 'orc', 'restrict_orcs', e0.id);
      recordSpeciesMemory(state, e0.id, 'orc', 'conflict');
      triggerNpcCardAnimation(state, e0.id, 'en-05', 'guard_block', 'patrol', 10, 'active', o0.id, o0.pos);
    }

    // 4. Humans & Elves dual admiration/resentment tension
    if ((bySpecies.human?.length ?? 0) > 0 && (bySpecies.elf?.length ?? 0) > 0) {
      const h0 = bySpecies.human![0];
      const e0 = bySpecies.elf![0];
      const att = getSpeciesAttitude(state, h0, 'elf');
      if (att.respect > 0.55 && att.resentment > 0.5 && state.tick % 48 === 0) {
        upsertSchismGroup(state, hub.id, 'human', 'elf', 'equal_rights_elves', h0.id);
        triggerNpcCardAnimation(state, h0.id, 'he-02', 'council_talk', 'hold', 8, 'active', e0.id, e0.pos);
      }
    }
  }
}

/**
 * Helper to execute faction leader policy decree effects when issued via governance/advisor.
 */
export function applyLeaderPolicyDecreeEffect(
  state: WorldState,
  card: DecreeCardDefinition,
  hub: SettlementHub,
  issuerId: string,
): void {
  if (!card.leaderCode) return;
  ensureSpeciesHostilityState(state);
  const lc = card.leaderCode;

  if (lc === 'HL-01' || lc === 'HL-04') {
    createSegregatedZone(state, hub, ['undead'], 'housing', issuerId);
  } else if (lc === 'HL-03') {
    createSegregatedZone(state, hub, ['undead'], 'burial', issuerId);
  } else if (lc === 'HL-11') {
    createSegregatedZone(state, hub, ['orc', 'undead'], 'housing', issuerId);
  } else if (lc === 'HL-02') {
    for (const o of state.necromanticObjects ?? []) {
      if (o.status === 'active' && dist2(o.pos, hub.pos) <= 180) {
        o.integrity = clamp01(o.integrity - 0.45);
        if (o.integrity <= 0.05) o.status = 'cleansed';
      }
    }
  } else if (lc === 'OL-01' || lc === 'OL-03' || lc === 'OL-04') {
    const caster = state.subjects.find((s) => s.alive && s.homeHubId === hub.id && resolveSpecies(s, state) === 'orc')
      ?? state.subjects.find((s) => s.alive && s.homeHubId === hub.id);
    const undead = state.subjects.find((s) => s.alive && resolveSpecies(s, state) === 'undead');
    if (caster && undead) {
      if (lc === 'OL-04') contestUndeadControl(state, caster, undead);
      else attemptUndeadControl(state, caster, undead);
    }
  } else if (lc === 'UL-03') {
    createNecromanticObject(state, { x: hub.pos.x + 28, z: hub.pos.z - 22 }, hub.factionId ?? 'faction-undead', 'barrow_totem', hub.id, issuerId);
  } else if (lc === 'EL-02' || lc === 'EL-03') {
    createSegregatedZone(state, hub, ['orc', 'undead'], 'border', issuerId);
  } else if (lc === 'EL-01') {
    for (const o of state.necromanticObjects ?? []) {
      if (o.status === 'active' && dist2(o.pos, hub.pos) <= 220) {
        o.integrity = clamp01(o.integrity - 0.55);
        if (o.integrity <= 0.05) o.status = 'cleansed';
      }
    }
  }
}
