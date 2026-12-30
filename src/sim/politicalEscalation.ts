/**
 * RZX — Conflict Origin, Multi-Dimensional Leader Politics, Divergent Collective Memory,
 * Mutable Cultural Lenses & Political Courier Desynchronization Engine.
 *
 * Strictly complements existing modules without rewriting RZX Core or forcing outcomes:
 * - Zero scripted wars, zero fixed enemy/ally pairs, zero percentage quotas, zero timers forcing war.
 * - Leaders do NOT flip every citizen's opinion instantaneously: local NPCs retain individual RZX states.
 * - Political escalation emerges strictly from divergent memories, cultural misinterpretation,
 *   multi-axis leader relations, broken obligations, and delayed/distorted/overloaded couriers.
 */

import { hashString } from './rzx';
import type { SpeciesId, Subject, Vec2, WorldState } from './types';

// ============================================================================
// 1. MULTI-DIMENSIONAL LEADER RELATIONS (14 distinct axes — NOT one scalar!)
// ============================================================================

export interface LeaderRelationVector {
  key: string; // `${hubA}::${hubB}`
  fromHubId: string;
  toHubId: string;
  fromLeaderId?: string;
  toLeaderId?: string;
  trust: number; // 0..1
  respect: number; // 0..1
  fear: number; // 0..1
  legitimacyRecognition: number; // 0..1
  mutualObligations: number; // 0..1
  gratitude: number; // 0..1
  dependency: number; // 0..1
  suspicion: number; // 0..1
  influenceRivalry: number; // 0..1
  historicalGrudge: number; // 0..1
  reliabilityRating: number; // 0..1
  culturalAffinity: number; // 0..1
  fairnessView: number; // 0..1
  stanceTowardRuler: number; // -1..1 (personal posture, distinct from population!)
  lastUpdatedTick: number;
  notes: string[];
}

// ============================================================================
// 2. DIVERGENT COLLECTIVE MEMORY (NO SINGLE SHARED TRUTH!)
// ============================================================================

export type PerceivedTreatyStatus =
  | 'active'
  | 'preliminary'
  | 'expired'
  | 'violated'
  | 'unknown'
  | 'disputed';

export interface ObjectivePoliticalEvent {
  id: string;
  tick: number;
  kind: 'treaty' | 'promise' | 'levy_demand' | 'refusal' | 'raid' | 'border_claim' | 'aid_request' | 'succession';
  hubA: string;
  hubB: string;
  summary: string;
  witnessLeaderAId?: string;
  witnessLeaderBId?: string;
}

export interface SubjectiveHubBelief {
  id: string;
  eventId: string;
  holderHubId: string;
  otherHubId: string;
  perceivedStatus: PerceivedTreatyStatus;
  perceivedSummary: string;
  certainty: number; // 0..1 (can be HIGH even when WRONG!)
  distortionLevel: number; // 0..1
  originalWitnessAlive: boolean;
  sourceChannel: 'direct_witness' | 'institutional_record' | 'courier_message' | 'rumor' | 'successor_interpretation';
  recordedTick: number;
  lastReinforcedTick: number;
}

// ============================================================================
// 3. MUTABLE CULTURAL PROFILES (NOT HARD-CODED TO SPECIES!)
// ============================================================================

export interface HubCulturalProfile {
  hubId: string;
  propertyNorm: number; // 0=communal, 1=strict personal/tribute
  territoryNorm: number; // 0=open frontier, 1=rigid sovereign border
  authorityNorm: number; // 0=egalitarian council, 1=absolute hierarchy
  obligationNorm: number; // 0=flexible contextual, 1=sacred binding oath
  deathNorm: number; // 0=utilitarian/necromantic, 1=sacred burial taboo
  hospitalityNorm: number; // 0=guarded xenophobic, 1=sacred guest right
  honorNorm: number; // 0=pragmatic yield, 1=proud retaliation
  disputeNorm: number; // 0=arbitration/trade, 1=forceful settlement
  tradeNorm: number; // 0=suspicious autarky, 1=commercial reciprocity
  driftHistory: Array<{ tick: number; note: string }>;
}

export interface CulturalInterpretation {
  actionKind: string;
  interpreterHubId: string;
  sourceHubId: string;
  labelRu: string;
  perceivedOffense: number; // 0..1
  perceivedFairness: number; // 0..1
  culturalGap: number; // 0..1
}

// ============================================================================
// 4. POLITICAL COURIERS, QUEUES & DESYNCHRONIZATION STATES
// ============================================================================

export type CourierDeliveryStatus =
  | 'in_transit'
  | 'delivered_on_time'
  | 'delivered_late'
  | 'lost'
  | 'intercepted'
  | 'partial'
  | 'distorted'
  | 'misinterpreted'
  | 'unconfirmed'
  | 'superseded'
  | 'context_changed';

export type PoliticalMessageKind =
  | 'mobilization_order'
  | 'treaty_reminder'
  | 'levy_demand'
  | 'clarification_request'
  | 'peace_overture'
  | 'border_protest'
  | 'alliance_offer'
  | 'obligation_check'
  | 'succession_notice'
  | 'confirmation';

export interface PoliticalMessage {
  id: string;
  kind: PoliticalMessageKind;
  fromHubId: string;
  toHubId: string;
  courierNpcId?: string;
  sentTick: number;
  expectedTick: number;
  deliveredTick?: number;
  progress: number; // 0..1
  status: CourierDeliveryStatus;
  originalSummary: string;
  deliveredSummary?: string;
  distortionAmount: number; // 0..1
  worldVersionAtSend: number; // detects context change during transit!
  requiresConfirmation: boolean;
  confirmed: boolean;
  supersededById?: string;
  relatedEventId?: string;
  notes: string;
}

export interface HubInboxLoad {
  hubId: string;
  pendingCount: number;
  processingCapacity: number; // rises with roads, autonomy, trusted couriers
  overloadRatio: number; // pending / capacity
  processedTotal: number;
  delayedTotal: number;
  lastProcessedTick: number;
}

// ============================================================================
// 5. MULTI-LABEL CONFLICT ORIGIN ATTRIBUTION
// ============================================================================

export type ConflictOriginCategory =
  | 'personal'
  | 'local_internal'
  | 'neighbor_settlement'
  | 'distant_settlement'
  | 'political'
  | 'cultural_gap'
  | 'info_desync'
  | 'broken_obligation'
  | 'mixed';

export type ConflictResolutionKind =
  | 'ongoing'
  | 'negotiated'
  | 'deescalated'
  | 'split'
  | 'mobilized'
  | 'war'
  | 'stalemate'
  | 'local_brawl';

export interface ConflictOriginRecord {
  id: string;
  tick: number;
  categories: ConflictOriginCategory[]; // MULTI-LABEL — never forced single bucket!
  hubA?: string;
  hubB?: string;
  actorIds: string[];
  immediateReason: string;
  precedingEventIds: string[];
  leaderRelationSnapshot?: {
    trust: number;
    respect: number;
    suspicion: number;
    historicalGrudge: number;
    legitimacy: number;
    culturalAffinity: number;
  };
  culturalGap: number;
  infoDelayTicks: number;
  infoDistortion: number;
  brokenObligation: boolean;
  politicalMotives: string[];
  cardsUsed: string[];
  resolution: ConflictResolutionKind;
  spreadToHubIds: string[];
  outcomeNote: string;
}

export interface PoliticalEscalationTelemetry {
  leaderRelationsTracked: number;
  objectiveEventsRecorded: number;
  divergentBeliefPairs: number;
  culturalInterpretations: number;
  culturalMisunderstandings: number;
  messagesSent: number;
  deliveredOnTime: number;
  deliveredLate: number;
  messagesLost: number;
  messagesIntercepted: number;
  messagesDistorted: number;
  messagesPartial: number;
  messagesMisinterpreted: number;
  messagesUnconfirmed: number;
  messagesSuperseded: number;
  messagesContextChanged: number;
  queueOverloadEvents: number;
  conflictsRecorded: number;
  conflictsByCategory: Record<ConflictOriginCategory, number>;
  conflictsStartedLocal: number;
  conflictsAcquiredPolitical: number;
  conflictsSpreadToOtherHubs: number;
  conflictsStoppedByNegotiation: number;
  conflictsEndedInSplit: number;
  conflictsEndedInMobilization: number;
  conflictsEndedInWar: number;
  conflictsResolvedWithoutWar: number;
  autonomousEscalationChecks: number;
  deescalationsWithoutWar: number;
}

export interface PoliticalEscalationState {
  version: number;
  worldContextVersion: Record<string, number>; // hubId -> increments on leadership/war/schism/crisis
  leaderRelations: Record<string, LeaderRelationVector>;
  objectiveEvents: ObjectivePoliticalEvent[];
  hubBeliefs: Record<string, SubjectiveHubBelief[]>; // hubId -> beliefs
  cultures: Record<string, HubCulturalProfile>; // hubId -> mutable culture
  messages: PoliticalMessage[];
  inboxes: Record<string, HubInboxLoad>;
  conflictRecords: ConflictOriginRecord[];
  lastStepTick: number;
  telemetry: PoliticalEscalationTelemetry;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clamp11(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function relKey(a: string, b: string): string {
  return `${a}::${b}`;
}

export function createEmptyPoliticalEscalationState(): PoliticalEscalationState {
  return {
    version: 1,
    worldContextVersion: {},
    leaderRelations: {},
    objectiveEvents: [],
    hubBeliefs: {},
    cultures: {},
    messages: [],
    inboxes: {},
    conflictRecords: [],
    lastStepTick: 0,
    telemetry: {
      leaderRelationsTracked: 0,
      objectiveEventsRecorded: 0,
      divergentBeliefPairs: 0,
      culturalInterpretations: 0,
      culturalMisunderstandings: 0,
      messagesSent: 0,
      deliveredOnTime: 0,
      deliveredLate: 0,
      messagesLost: 0,
      messagesIntercepted: 0,
      messagesDistorted: 0,
      messagesPartial: 0,
      messagesMisinterpreted: 0,
      messagesUnconfirmed: 0,
      messagesSuperseded: 0,
      messagesContextChanged: 0,
      queueOverloadEvents: 0,
      conflictsRecorded: 0,
      conflictsByCategory: {
        personal: 0,
        local_internal: 0,
        neighbor_settlement: 0,
        distant_settlement: 0,
        political: 0,
        cultural_gap: 0,
        info_desync: 0,
        broken_obligation: 0,
        mixed: 0,
      },
      conflictsStartedLocal: 0,
      conflictsAcquiredPolitical: 0,
      conflictsSpreadToOtherHubs: 0,
      conflictsStoppedByNegotiation: 0,
      conflictsEndedInSplit: 0,
      conflictsEndedInMobilization: 0,
      conflictsEndedInWar: 0,
      conflictsResolvedWithoutWar: 0,
      autonomousEscalationChecks: 0,
      deescalationsWithoutWar: 0,
    },
  };
}

export function ensureHubCulture(state: WorldState, pe: PoliticalEscalationState, hubId: string): HubCulturalProfile {
  if (pe.cultures[hubId]) return pe.cultures[hubId];
  const hub = state.hubs.find((h) => h.id === hubId);
  const sp: SpeciesId = hub?.foundingSpecies ?? 'human';
  const j = (salt: number) => (detRand(state.seed + hashString(hubId) + salt) - 0.5) * 0.24;
  // Base tendencies influenced by founding culture — NOT locked to species!
  const base =
    sp === 'elf'
      ? { prop: 0.42, terr: 0.68, auth: 0.45, obl: 0.82, death: 0.9, hosp: 0.55, hon: 0.65, disp: 0.28, trd: 0.62 }
      : sp === 'orc'
        ? { prop: 0.35, terr: 0.55, auth: 0.68, obl: 0.58, death: 0.35, hosp: 0.35, hon: 0.84, disp: 0.72, trd: 0.42 }
        : sp === 'undead'
          ? { prop: 0.25, terr: 0.78, auth: 0.85, obl: 0.72, death: 0.05, hosp: 0.1, hon: 0.3, disp: 0.85, trd: 0.1 }
          : { prop: 0.62, terr: 0.56, auth: 0.52, obl: 0.62, death: 0.78, hosp: 0.6, hon: 0.56, disp: 0.46, trd: 0.72 };
  const profile: HubCulturalProfile = {
    hubId,
    propertyNorm: clamp01(base.prop + j(11)),
    territoryNorm: clamp01(base.terr + j(19)),
    authorityNorm: clamp01(base.auth + j(29)),
    obligationNorm: clamp01(base.obl + j(37)),
    deathNorm: clamp01(base.death + j(47)),
    hospitalityNorm: clamp01(base.hosp + j(59)),
    honorNorm: clamp01(base.hon + j(71)),
    disputeNorm: clamp01(base.disp + j(83)),
    tradeNorm: clamp01(base.trd + j(97)),
    driftHistory: [],
  };
  pe.cultures[hubId] = profile;
  return profile;
}

export function computeCulturalGap(a: HubCulturalProfile, b: HubCulturalProfile): number {
  const diffs = [
    Math.abs(a.propertyNorm - b.propertyNorm),
    Math.abs(a.territoryNorm - b.territoryNorm),
    Math.abs(a.authorityNorm - b.authorityNorm),
    Math.abs(a.obligationNorm - b.obligationNorm),
    Math.abs(a.deathNorm - b.deathNorm),
    Math.abs(a.hospitalityNorm - b.hospitalityNorm),
    Math.abs(a.honorNorm - b.honorNorm),
    Math.abs(a.disputeNorm - b.disputeNorm),
    Math.abs(a.tradeNorm - b.tradeNorm),
  ];
  const meanDiff = diffs.reduce((acc, d) => acc + d, 0) / diffs.length;
  const maxDiff = Math.max(...diffs);
  return Number(clamp01(meanDiff * 0.6 + maxDiff * 0.4).toFixed(3));
}

export function interpretPoliticalActionCulturally(
  state: WorldState,
  sourceHubId: string,
  interpreterHubId: string,
  actionKind: 'levy_demand' | 'refusal_to_join' | 'border_entry' | 'corpse_use' | 'treaty_revision' | 'trade_embargo',
): CulturalInterpretation {
  const pe = ensurePoliticalEscalationState(state);
  const src = ensureHubCulture(state, pe, sourceHubId);
  const interp = ensureHubCulture(state, pe, interpreterHubId);
  const gap = computeCulturalGap(src, interp);

  let labelRu: string = actionKind;
  let perceivedOffense = gap * 0.45;
  let perceivedFairness = clamp01(0.65 - gap * 0.5);

  if (actionKind === 'levy_demand') {
    if (interp.propertyNorm > 0.58 && interp.authorityNorm < 0.55) {
      labelRu = 'вымогательство и грабёж вместо законного налога';
      perceivedOffense = clamp01(0.55 + gap * 0.4 + (1 - interp.authorityNorm) * 0.25);
      perceivedFairness = clamp01(0.25 - gap * 0.2);
    } else {
      labelRu = 'суровое, но допустимое требование дани/налога';
      perceivedOffense = clamp01(0.22 + gap * 0.25);
      perceivedFairness = clamp01(0.6 - gap * 0.2);
    }
  } else if (actionKind === 'refusal_to_join') {
    if (interp.obligationNorm > 0.65) {
      labelRu = 'предательство священной клятвы';
      perceivedOffense = clamp01(0.62 + interp.honorNorm * 0.28);
      perceivedFairness = 0.14;
    } else {
      labelRu = 'осторожная защита собственного поселения';
      perceivedOffense = clamp01(0.2 + gap * 0.2);
      perceivedFairness = 0.58;
    }
  } else if (actionKind === 'border_entry') {
    labelRu = interp.territoryNorm > 0.6 ? 'нарушение суверенитета границ' : 'свободный проход по фронтиру';
    perceivedOffense = clamp01(interp.territoryNorm * 0.72 + gap * 0.25);
    perceivedFairness = clamp01(0.7 - interp.territoryNorm * 0.55);
  } else if (actionKind === 'corpse_use') {
    labelRu = interp.deathNorm > 0.6 ? 'непростительное осквернение мёртвых' : 'прагматичное использование останков';
    perceivedOffense = clamp01(interp.deathNorm * 0.92);
    perceivedFairness = clamp01(0.5 - interp.deathNorm * 0.45);
  } else if (actionKind === 'treaty_revision') {
    labelRu = interp.obligationNorm > 0.7 ? 'попытка растоптать договор' : 'обычный пересмотр условий';
    perceivedOffense = clamp01(interp.obligationNorm * 0.5 + gap * 0.3);
    perceivedFairness = clamp01(0.6 - interp.obligationNorm * 0.35);
  } else if (actionKind === 'trade_embargo') {
    labelRu = interp.tradeNorm > 0.6 ? 'враждебная экономическая блокада' : 'допустимое закрытие границ';
    perceivedOffense = clamp01(interp.tradeNorm * 0.58 + gap * 0.25);
    perceivedFairness = clamp01(0.5 - interp.tradeNorm * 0.3);
  }

  pe.telemetry.culturalInterpretations += 1;
  if (perceivedOffense >= 0.55) pe.telemetry.culturalMisunderstandings += 1;

  return {
    actionKind,
    interpreterHubId,
    sourceHubId,
    labelRu,
    perceivedOffense: Number(perceivedOffense.toFixed(2)),
    perceivedFairness: Number(perceivedFairness.toFixed(2)),
    culturalGap: gap,
  };
}

export function driftHubCulture(
  state: WorldState,
  hubId: string,
  otherHubId: string,
  kind: 'borrow' | 'resist' | 'local_shift',
  note: string,
): void {
  const pe = ensurePoliticalEscalationState(state);
  const a = ensureHubCulture(state, pe, hubId);
  const b = ensureHubCulture(state, pe, otherHubId);
  const step = kind === 'borrow' ? 0.06 : kind === 'resist' ? -0.04 : 0.03;
  a.obligationNorm = clamp01(a.obligationNorm + (b.obligationNorm - a.obligationNorm) * step);
  a.tradeNorm = clamp01(a.tradeNorm + (b.tradeNorm - a.tradeNorm) * step);
  a.territoryNorm = clamp01(a.territoryNorm + (kind === 'resist' ? 0.05 : (b.territoryNorm - a.territoryNorm) * step));
  a.honorNorm = clamp01(a.honorNorm + (kind === 'resist' ? 0.04 : (b.honorNorm - a.honorNorm) * step * 0.5));
  a.driftHistory.push({ tick: state.tick, note });
  if (a.driftHistory.length > 16) a.driftHistory.shift();
}

export function ensurePoliticalEscalationState(state: WorldState): PoliticalEscalationState {
  if (!state.politicalEscalation) {
    state.politicalEscalation = createEmptyPoliticalEscalationState();
  }
  const pe = state.politicalEscalation;
  if (!pe.worldContextVersion) pe.worldContextVersion = {};
  if (!pe.leaderRelations) pe.leaderRelations = {};
  if (!pe.objectiveEvents) pe.objectiveEvents = [];
  if (!pe.hubBeliefs) pe.hubBeliefs = {};
  if (!pe.cultures) pe.cultures = {};
  if (!pe.messages) pe.messages = [];
  if (!pe.inboxes) pe.inboxes = {};
  if (!pe.conflictRecords) pe.conflictRecords = [];
  if (!pe.telemetry) pe.telemetry = createEmptyPoliticalEscalationState().telemetry;
  return pe;
}

export function getOrCreateLeaderRelation(
  state: WorldState,
  fromHubId: string,
  toHubId: string,
): LeaderRelationVector {
  const pe = ensurePoliticalEscalationState(state);
  const key = relKey(fromHubId, toHubId);
  if (pe.leaderRelations[key]) return pe.leaderRelations[key];
  const fromHub = state.hubs.find((h) => h.id === fromHubId);
  const toHub = state.hubs.find((h) => h.id === toHubId);
  const cultA = ensureHubCulture(state, pe, fromHubId);
  const cultB = ensureHubCulture(state, pe, toHubId);
  const affinity = Number((1 - computeCulturalGap(cultA, cultB)).toFixed(2));
  const sameFac = Boolean(fromHub?.factionId && fromHub.factionId === toHub?.factionId);
  const j = (s: number) => (detRand(state.seed + hashString(key) + s) - 0.5) * 0.22;
  const vec: LeaderRelationVector = {
    key,
    fromHubId,
    toHubId,
    fromLeaderId: fromHub?.leaderId,
    toLeaderId: toHub?.leaderId,
    trust: clamp01((sameFac ? 0.62 : 0.44) + j(1)),
    respect: clamp01(0.48 + j(2)),
    fear: clamp01(0.22 + j(3)),
    legitimacyRecognition: clamp01((sameFac ? 0.68 : 0.42) + j(4)),
    mutualObligations: clamp01((sameFac ? 0.45 : 0.14) + j(5)),
    gratitude: clamp01(0.18 + j(6)),
    dependency: clamp01(0.2 + j(7)),
    suspicion: clamp01((sameFac ? 0.22 : 0.36) + (1 - affinity) * 0.25),
    influenceRivalry: clamp01(0.32 + j(9)),
    historicalGrudge: clamp01(0.08 + (1 - affinity) * 0.14),
    reliabilityRating: clamp01(0.56 + j(11)),
    culturalAffinity: affinity,
    fairnessView: clamp01(0.5 + (affinity - 0.5) * 0.3),
    stanceTowardRuler: clamp11((sameFac ? 0.25 : 0.0) + (affinity - 0.5) * 0.4),
    lastUpdatedTick: state.tick,
    notes: [],
  };
  pe.leaderRelations[key] = vec;
  pe.telemetry.leaderRelationsTracked = Object.keys(pe.leaderRelations).length;
  return vec;
}

export function bumpHubContextVersion(state: WorldState, hubId: string): number {
  const pe = ensurePoliticalEscalationState(state);
  const next = (pe.worldContextVersion[hubId] ?? 0) + 1;
  pe.worldContextVersion[hubId] = next;
  return next;
}

// ============================================================================
// 6. RECORD OBJECTIVE EVENT & CREATE DIVERGENT PER-HUB BELIEFS
// ============================================================================

export function recordDivergentPoliticalEvent(
  state: WorldState,
  opts: {
    kind: ObjectivePoliticalEvent['kind'];
    hubA: string;
    hubB: string;
    summary: string;
    beliefA: PerceivedTreatyStatus;
    beliefB: PerceivedTreatyStatus;
    certaintyA?: number;
    certaintyB?: number;
    distortionB?: number;
    sourceB?: SubjectiveHubBelief['sourceChannel'];
  },
): ObjectivePoliticalEvent {
  const pe = ensurePoliticalEscalationState(state);
  const hubAObj = state.hubs.find((h) => h.id === opts.hubA);
  const hubBObj = state.hubs.find((h) => h.id === opts.hubB);
  const ev: ObjectivePoliticalEvent = {
    id: `pev-${state.nextId++}`,
    tick: state.tick,
    kind: opts.kind,
    hubA: opts.hubA,
    hubB: opts.hubB,
    summary: opts.summary,
    witnessLeaderAId: hubAObj?.leaderId,
    witnessLeaderBId: hubBObj?.leaderId,
  };
  pe.objectiveEvents.push(ev);
  if (pe.objectiveEvents.length > 80) pe.objectiveEvents.shift();
  pe.telemetry.objectiveEventsRecorded += 1;

  const belA: SubjectiveHubBelief = {
    id: `bel-${state.nextId++}`,
    eventId: ev.id,
    holderHubId: opts.hubA,
    otherHubId: opts.hubB,
    perceivedStatus: opts.beliefA,
    perceivedSummary: `${opts.summary} [версия ${hubAObj?.name ?? opts.hubA}: ${opts.beliefA}]`,
    certainty: clamp01(opts.certaintyA ?? 0.88),
    distortionLevel: 0.05,
    originalWitnessAlive: Boolean(hubAObj?.leaderId && state.subjects.some((s) => s.id === hubAObj.leaderId && s.alive)),
    sourceChannel: 'direct_witness',
    recordedTick: state.tick,
    lastReinforcedTick: state.tick,
  };
  const belB: SubjectiveHubBelief = {
    id: `bel-${state.nextId++}`,
    eventId: ev.id,
    holderHubId: opts.hubB,
    otherHubId: opts.hubA,
    perceivedStatus: opts.beliefB,
    perceivedSummary: `${opts.summary} [версия ${hubBObj?.name ?? opts.hubB}: ${opts.beliefB}]`,
    certainty: clamp01(opts.certaintyB ?? 0.78),
    distortionLevel: clamp01(opts.distortionB ?? (opts.beliefA !== opts.beliefB ? 0.38 : 0.1)),
    originalWitnessAlive: Boolean(hubBObj?.leaderId && state.subjects.some((s) => s.id === hubBObj.leaderId && s.alive)),
    sourceChannel: opts.sourceB ?? (opts.beliefA !== opts.beliefB ? 'courier_message' : 'direct_witness'),
    recordedTick: state.tick,
    lastReinforcedTick: state.tick,
  };
  pe.hubBeliefs[opts.hubA] ??= [];
  pe.hubBeliefs[opts.hubB] ??= [];
  pe.hubBeliefs[opts.hubA].push(belA);
  pe.hubBeliefs[opts.hubB].push(belB);
  if (pe.hubBeliefs[opts.hubA].length > 24) pe.hubBeliefs[opts.hubA].shift();
  if (pe.hubBeliefs[opts.hubB].length > 24) pe.hubBeliefs[opts.hubB].shift();
  if (opts.beliefA !== opts.beliefB) pe.telemetry.divergentBeliefPairs += 1;
  return ev;
}

// ============================================================================
// 7. POLITICAL COURIERS, QUEUE LOAD & REAL DESYNCHRONIZATION
// ============================================================================

export function ensureHubInbox(state: WorldState, pe: PoliticalEscalationState, hubId: string): HubInboxLoad {
  if (!pe.inboxes[hubId]) {
    const hub = state.hubs.find((h) => h.id === hubId);
    const roadProjects = ((state.politicsAndArmies as { roadProjects?: Array<{ status: string; fromHubId: string; toHubId: string }> } | undefined)?.roadProjects) ?? [];
    const roadCount = roadProjects.filter(
      (r) => r.status === 'completed' && (r.fromHubId === hubId || r.toHubId === hubId),
    ).length;
    const baseCap = 2 + Math.min(3, roadCount) + (hub?.kind === 'keep' ? 1 : 0);
    pe.inboxes[hubId] = {
      hubId,
      pendingCount: 0,
      processingCapacity: baseCap,
      overloadRatio: 0,
      processedTotal: 0,
      delayedTotal: 0,
      lastProcessedTick: state.tick,
    };
  }
  return pe.inboxes[hubId];
}

export function dispatchPoliticalMessage(
  state: WorldState,
  opts: {
    kind: PoliticalMessageKind;
    fromHubId: string;
    toHubId: string;
    summary: string;
    courierNpcId?: string;
    relatedEventId?: string;
    requiresConfirmation?: boolean;
  },
): PoliticalMessage {
  const pe = ensurePoliticalEscalationState(state);
  const fromHub = state.hubs.find((h) => h.id === opts.fromHubId);
  const toHub = state.hubs.find((h) => h.id === opts.toHubId);
  const dist = fromHub && toHub ? dist2(fromHub.pos, toHub.pos) : 180;
  const roadProjects = ((state.politicsAndArmies as { roadProjects?: Array<{ status: string; fromHubId: string; toHubId: string }> } | undefined)?.roadProjects) ?? [];
  const roadBonus = roadProjects.some(
    (r) =>
      r.status === 'completed' &&
      ((r.fromHubId === opts.fromHubId && r.toHubId === opts.toHubId) ||
        (r.fromHubId === opts.toHubId && r.toHubId === opts.fromHubId)),
  )
    ? 0.65
    : 1.0;
  const travelTicks = Math.max(12, Math.round((dist / 7.5) * roadBonus));

  // Mark older unconfirmed same-kind message from A->B as superseded
  const prior = pe.messages.find(
    (m) => m.status === 'in_transit' && m.fromHubId === opts.fromHubId && m.toHubId === opts.toHubId && m.kind === opts.kind,
  );
  const msg: PoliticalMessage = {
    id: `pmsg-${state.nextId++}`,
    kind: opts.kind,
    fromHubId: opts.fromHubId,
    toHubId: opts.toHubId,
    courierNpcId: opts.courierNpcId,
    sentTick: state.tick,
    expectedTick: state.tick + travelTicks,
    progress: 0,
    status: 'in_transit',
    originalSummary: opts.summary,
    distortionAmount: 0,
    worldVersionAtSend: pe.worldContextVersion[opts.toHubId] ?? 0,
    requiresConfirmation: opts.requiresConfirmation ?? (opts.kind === 'mobilization_order' || opts.kind === 'levy_demand'),
    confirmed: false,
    relatedEventId: opts.relatedEventId,
    notes: 'в пути',
  };
  if (prior) {
    prior.status = 'superseded';
    prior.supersededById = msg.id;
    prior.notes = `заменено более поздним сообщением ${msg.id}`;
    pe.telemetry.messagesSuperseded += 1;
  }
  pe.messages.push(msg);
  pe.telemetry.messagesSent += 1;
  const inbox = ensureHubInbox(state, pe, opts.toHubId);
  inbox.pendingCount += 1;
  inbox.overloadRatio = Number((inbox.pendingCount / Math.max(1, inbox.processingCapacity)).toFixed(2));
  if (inbox.overloadRatio > 1.2) pe.telemetry.queueOverloadEvents += 1;
  if (pe.messages.length > 140) {
    const active = pe.messages.filter((m) => m.status === 'in_transit');
    const done = pe.messages.filter((m) => m.status !== 'in_transit').slice(-60);
    pe.messages = active.concat(done);
  }
  return msg;
}

export function stepPoliticalCouriers(state: WorldState): void {
  const pe = ensurePoliticalEscalationState(state);
  const weatherDrag = state.weather === 'snow' || state.weather === 'heavy-fog' ? 0.65 : state.weather === 'rain' ? 0.82 : 1.0;

  for (const msg of pe.messages) {
    if (msg.status !== 'in_transit') continue;
    const inbox = ensureHubInbox(state, pe, msg.toHubId);

    // Check courier survival if assigned to a physical NPC
    if (msg.courierNpcId) {
      const npc = state.subjects.find((s) => s.id === msg.courierNpcId);
      if (!npc || !npc.alive) {
        msg.status = 'intercepted';
        msg.notes = 'гонец погиб в пути';
        pe.telemetry.messagesIntercepted += 1;
        inbox.pendingCount = Math.max(0, inbox.pendingCount - 1);
        continue;
      }
    }

    const totalExpected = Math.max(10, msg.expectedTick - msg.sentTick);
    // Queue overload genuinely slows processing/dispatch without fixed faction-size bans!
    const overloadDrag = inbox.overloadRatio > 1 ? 1 / Math.min(2.6, inbox.overloadRatio) : 1.0;
    msg.progress += (6 / totalExpected) * weatherDrag * overloadDrag;
    if (msg.progress < 1) continue;

    msg.deliveredTick = state.tick;
    inbox.pendingCount = Math.max(0, inbox.pendingCount - 1);
    inbox.processedTotal += 1;
    inbox.lastProcessedTick = state.tick;
    inbox.overloadRatio = Number((inbox.pendingCount / Math.max(1, inbox.processingCapacity)).toFixed(2));

    const delay = state.tick - msg.expectedTick;
    const curVersion = pe.worldContextVersion[msg.toHubId] ?? 0;
    const rng = detRand(state.seed + hashString(msg.id) + state.tick);
    const rel = getOrCreateLeaderRelation(state, msg.toHubId, msg.fromHubId);

    // Distinct non-collapsed delivery outcomes!
    if (rng < 0.04) {
      msg.status = 'lost';
      msg.notes = 'потеряно на маршруте';
      pe.telemetry.messagesLost += 1;
      continue;
    }
    if (curVersion > msg.worldVersionAtSend) {
      msg.status = 'context_changed';
      msg.deliveredSummary = msg.originalSummary;
      msg.notes = `ситуация изменилась за время пути (v${msg.worldVersionAtSend}→v${curVersion}); локальное решение НЕ откатывается`;
      pe.telemetry.messagesContextChanged += 1;
      rel.suspicion = clamp01(rel.suspicion + 0.08);
      rel.reliabilityRating = clamp01(rel.reliabilityRating - 0.06);
      continue;
    }
    if (delay > 18) {
      msg.status = 'delivered_late';
      msg.deliveredSummary = msg.originalSummary;
      msg.notes = `доставлено с опозданием (+${delay} тиков)`;
      pe.telemetry.deliveredLate += 1;
      inbox.delayedTotal += 1;
      rel.reliabilityRating = clamp01(rel.reliabilityRating - 0.04);
    } else if (rng < 0.14) {
      msg.status = 'distorted';
      msg.distortionAmount = Number((0.25 + rng * 0.45).toFixed(2));
      msg.deliveredSummary = `[искажено] ${msg.originalSummary}`;
      msg.notes = `искажено при передаче (${Math.round(msg.distortionAmount * 100)}%)`;
      pe.telemetry.messagesDistorted += 1;
      rel.suspicion = clamp01(rel.suspicion + 0.1);
    } else if (rng < 0.2) {
      msg.status = 'partial';
      msg.deliveredSummary = msg.originalSummary.slice(0, Math.max(16, Math.round(msg.originalSummary.length * 0.55))) + '…';
      msg.notes = 'доставлено частично';
      pe.telemetry.messagesPartial += 1;
    } else if (rel.culturalAffinity < 0.65 && rng < 0.34) {
      msg.status = 'misinterpreted';
      msg.deliveredSummary = msg.originalSummary;
      msg.notes = `неверно истолковано из-за культурного разрыва (близость ${Math.round(rel.culturalAffinity * 100)}%)`;
      pe.telemetry.messagesMisinterpreted += 1;
      rel.suspicion = clamp01(rel.suspicion + 0.12);
      rel.historicalGrudge = clamp01(rel.historicalGrudge + 0.06);
    } else if (msg.requiresConfirmation && rng < 0.44) {
      msg.status = 'unconfirmed';
      msg.deliveredSummary = msg.originalSummary;
      msg.notes = 'получено без обратного подтверждения';
      pe.telemetry.messagesUnconfirmed += 1;
    } else {
      msg.status = 'delivered_on_time';
      msg.deliveredSummary = msg.originalSummary;
      msg.confirmed = true;
      msg.notes = 'доставлено вовремя и подтверждено';
      pe.telemetry.deliveredOnTime += 1;
      rel.reliabilityRating = clamp01(rel.reliabilityRating + 0.03);
    }
  }
}

// ============================================================================
// 8. MULTI-LABEL CONFLICT ORIGIN RECORDING
// ============================================================================

export function recordConflictOrigin(
  state: WorldState,
  opts: {
    categories: ConflictOriginCategory[];
    hubA?: string;
    hubB?: string;
    actorIds: string[];
    immediateReason: string;
    precedingEventIds?: string[];
    brokenObligation?: boolean;
    infoDelayTicks?: number;
    infoDistortion?: number;
    politicalMotives?: string[];
    cardsUsed?: string[];
    resolution?: ConflictResolutionKind;
    spreadToHubIds?: string[];
    outcomeNote?: string;
  },
): ConflictOriginRecord {
  const pe = ensurePoliticalEscalationState(state);
  const rel = opts.hubA && opts.hubB ? getOrCreateLeaderRelation(state, opts.hubA, opts.hubB) : undefined;
  const cultGap = rel ? Number((1 - rel.culturalAffinity).toFixed(2)) : 0;
  const cats = Array.from(new Set(opts.categories));
  if (cats.length >= 2 && !cats.includes('mixed')) cats.push('mixed');

  const rec: ConflictOriginRecord = {
    id: `corg-${state.nextId++}`,
    tick: state.tick,
    categories: cats,
    hubA: opts.hubA,
    hubB: opts.hubB,
    actorIds: opts.actorIds.slice(0, 8),
    immediateReason: opts.immediateReason,
    precedingEventIds: opts.precedingEventIds ?? [],
    leaderRelationSnapshot: rel
      ? {
          trust: Number(rel.trust.toFixed(2)),
          respect: Number(rel.respect.toFixed(2)),
          suspicion: Number(rel.suspicion.toFixed(2)),
          historicalGrudge: Number(rel.historicalGrudge.toFixed(2)),
          legitimacy: Number(rel.legitimacyRecognition.toFixed(2)),
          culturalAffinity: Number(rel.culturalAffinity.toFixed(2)),
        }
      : undefined,
    culturalGap: cultGap,
    infoDelayTicks: opts.infoDelayTicks ?? 0,
    infoDistortion: opts.infoDistortion ?? 0,
    brokenObligation: Boolean(opts.brokenObligation),
    politicalMotives: opts.politicalMotives ?? [],
    cardsUsed: opts.cardsUsed ?? [],
    resolution: opts.resolution ?? 'ongoing',
    spreadToHubIds: opts.spreadToHubIds ?? [],
    outcomeNote: opts.outcomeNote ?? opts.immediateReason,
  };
  pe.conflictRecords.push(rec);
  if (pe.conflictRecords.length > 90) pe.conflictRecords.shift();

  const tel = pe.telemetry;
  tel.conflictsRecorded += 1;
  for (const c of cats) tel.conflictsByCategory[c] = (tel.conflictsByCategory[c] ?? 0) + 1;
  if (cats.includes('personal') || cats.includes('local_internal')) tel.conflictsStartedLocal += 1;
  if (cats.includes('political') || cats.includes('broken_obligation') || cats.includes('cultural_gap')) {
    tel.conflictsAcquiredPolitical += 1;
  }
  if ((opts.spreadToHubIds?.length ?? 0) > 0) tel.conflictsSpreadToOtherHubs += 1;
  if (rec.resolution === 'negotiated' || rec.resolution === 'deescalated') {
    tel.conflictsStoppedByNegotiation += 1;
    tel.conflictsResolvedWithoutWar += 1;
  } else if (rec.resolution === 'split') {
    tel.conflictsEndedInSplit += 1;
  } else if (rec.resolution === 'mobilized') {
    tel.conflictsEndedInMobilization += 1;
  } else if (rec.resolution === 'war') {
    tel.conflictsEndedInWar += 1;
  }
  return rec;
}

// ============================================================================
// 9. NON-FORCED AUTONOMOUS POLITICAL ESCALATION / DE-ESCALATION LOOP
// ============================================================================

export function evaluateLeaderPoliticalCrisis(
  state: WorldState,
  hubAId: string,
  hubBId: string,
): { outcome: 'clarify' | 'negotiate' | 'demand' | 'alliance' | 'mobilize' | 'declare_war' | 'ignore'; reason: string } {
  const pe = ensurePoliticalEscalationState(state);
  const rel = getOrCreateLeaderRelation(state, hubAId, hubBId);
  const hubA = state.hubs.find((h) => h.id === hubAId);
  const leaderA = hubA?.leaderId ? state.subjects.find((s) => s.id === hubA.leaderId && s.alive) : undefined;
  const belA = (pe.hubBeliefs[hubAId] ?? []).find((b) => b.otherHubId === hubBId && (b.perceivedStatus === 'violated' || b.perceivedStatus === 'disputed'));
  const belB = (pe.hubBeliefs[hubBId] ?? []).find((b) => b.otherHubId === hubAId);
  const divergent = Boolean(belA && (!belB || belA.perceivedStatus !== belB.perceivedStatus));

  const fear = leaderA?.rzx?.limbic?.threat ?? 0.3;
  const inhibition = leaderA?.rzx?.prefrontal?.inhibition ?? 0.55;
  const grudge = rel.historicalGrudge;
  const susp = rel.suspicion;
  const cultGap = 1 - rel.culturalAffinity;
  const trust = rel.trust;
  const mutualGain = rel.dependency * 0.4 + rel.respect * 0.3 + rel.fairnessView * 0.3;

  const warDrive = grudge * 0.45 + susp * 0.28 + cultGap * 0.2 + (divergent ? 0.22 : 0) - inhibition * 0.35 - fear * 0.2;
  const peaceDrive = trust * 0.45 + mutualGain * 0.35 + inhibition * 0.3 + fear * 0.15 - grudge * 0.25;

  if (divergent && inhibition >= 0.55 && susp < 0.72) {
    return { outcome: 'clarify', reason: `расхождение версий (${belA!.perceivedStatus} vs ${belB?.perceivedStatus ?? 'unknown'}), лидер запрашивает разъяснение` };
  }
  if (warDrive >= 0.62 && grudge >= 0.48) {
    return { outcome: 'declare_war', reason: `накоплены обиды (${Math.round(grudge * 100)}%), подозрения (${Math.round(susp * 100)}%) и культурный разрыв` };
  }
  if (warDrive >= 0.46) {
    return { outcome: 'mobilize', reason: `высокая напряжённость между правителями (warDrive=${warDrive.toFixed(2)})` };
  }
  if (rel.influenceRivalry >= 0.55 && rel.legitimacyRecognition < 0.45) {
    return { outcome: 'demand', reason: `спор о легитимности и влиянии (rival=${rel.influenceRivalry.toFixed(2)})` };
  }
  if (peaceDrive >= 0.65 && trust >= 0.55) {
    return { outcome: 'alliance', reason: `взаимное уважение и выгода (peaceDrive=${peaceDrive.toFixed(2)})` };
  }
  if (peaceDrive >= 0.45) {
    return { outcome: 'negotiate', reason: `дипломатический компромисс (peaceDrive=${peaceDrive.toFixed(2)})` };
  }
  return { outcome: 'ignore', reason: 'недостаточный приоритет на фоне текущих дел' };
}

export function stepPoliticalEscalation(state: WorldState): void {
  const pe = ensurePoliticalEscalationState(state);
  if (state.tick - pe.lastStepTick < 6) return;
  pe.lastStepTick = state.tick;

  // 1. Advance political couriers & real queues
  stepPoliticalCouriers(state);

  // 2. Periodically evaluate distant hub pairs for genuine divergent-memory / cultural / obligation dynamics
  if (state.tick % 36 !== 0 || state.hubs.length < 2) return;
  pe.telemetry.autonomousEscalationChecks += 1;

  // Leadership succession check: if a witness leader died, mark their hub beliefs!
  for (const hub of state.hubs) {
    const belList = pe.hubBeliefs[hub.id] ?? [];
    for (const b of belList) {
      if (b.originalWitnessAlive && hub.leaderId && !state.subjects.some((s) => s.id === hub.leaderId && s.alive)) {
        b.originalWitnessAlive = false;
        b.sourceChannel = 'successor_interpretation';
        b.distortionLevel = clamp01(b.distortionLevel + 0.22);
      }
    }
  }

  // Evaluate at most 3 distant/interesting hub pairs per cycle (zero global all-pairs war spam!)
  let evaluated = 0;
  for (let i = 0; i < state.hubs.length && evaluated < 3; i++) {
    const hubA = state.hubs[(i + Math.floor(state.tick / 36)) % state.hubs.length];
    // Pick a NON-adjacent/distant known hub when possible!
    const candidates = state.hubs.filter((h) => h.id !== hubA.id && dist2(h.pos, hubA.pos) >= 85);
    if (candidates.length === 0) continue;
    const hubB = candidates[(hashString(hubA.id) + Math.floor(state.tick / 36)) % candidates.length];
    evaluated += 1;

    const rel = getOrCreateLeaderRelation(state, hubA.id, hubB.id);
    const gap = 1 - rel.culturalAffinity;

    // Interpret a recent realistic context event through cultural lens if gap exists
    if (gap >= 0.24 && (pe.hubBeliefs[hubA.id] ?? []).length < 4 && detRand(state.seed + state.tick + i * 13) < 0.42) {
      const interp = interpretPoliticalActionCulturally(state, hubB.id, hubA.id, gap > 0.45 ? 'border_entry' : 'levy_demand');
      if (interp.perceivedOffense >= 0.5) {
        rel.suspicion = clamp01(rel.suspicion + 0.14);
        rel.historicalGrudge = clamp01(rel.historicalGrudge + 0.1);
        rel.fairnessView = clamp01(rel.fairnessView - 0.12);
        recordDivergentPoliticalEvent(state, {
          kind: gap > 0.45 ? 'border_claim' : 'levy_demand',
          hubA: hubA.id,
          hubB: hubB.id,
          summary: `${hubB.name}: ${interp.labelRu}`,
          beliefA: 'violated',
          beliefB: 'preliminary',
          distortionB: 0.42,
        });
      }
    }

    // Cultural borrowing or resistance between connected hubs
    if (rel.trust >= 0.62) driftHubCulture(state, hubA.id, hubB.id, 'borrow', `заимствование норм у «${hubB.name}»`);
    else if (rel.historicalGrudge >= 0.45) driftHubCulture(state, hubA.id, hubB.id, 'resist', `культурное отторжение «${hubB.name}»`);

    const decision = evaluateLeaderPoliticalCrisis(state, hubA.id, hubB.id);
    if (decision.outcome === 'clarify') {
      dispatchPoliticalMessage(state, {
        kind: 'clarification_request',
        fromHubId: hubA.id,
        toHubId: hubB.id,
        summary: `Запрос разъяснения от «${hubA.name}» по спорному обязательству`,
      });
      pe.telemetry.deescalationsWithoutWar += 1;
      recordConflictOrigin(state, {
        categories: ['distant_settlement', 'political', 'info_desync'],
        hubA: hubA.id,
        hubB: hubB.id,
        actorIds: [hubA.leaderId, hubB.leaderId].filter(Boolean) as string[],
        immediateReason: decision.reason,
        brokenObligation: true,
        politicalMotives: ['clarify_treaty'],
        resolution: 'negotiated',
      });
    } else if (decision.outcome === 'negotiate' || decision.outcome === 'alliance') {
      dispatchPoliticalMessage(state, {
        kind: decision.outcome === 'alliance' ? 'alliance_offer' : 'peace_overture',
        fromHubId: hubA.id,
        toHubId: hubB.id,
        summary: decision.outcome === 'alliance' ? `Предложение союза от «${hubA.name}»` : `Предложение переговоров от «${hubA.name}»`,
      });
      pe.telemetry.deescalationsWithoutWar += 1;
    } else if (decision.outcome === 'demand') {
      dispatchPoliticalMessage(state, {
        kind: 'levy_demand',
        fromHubId: hubA.id,
        toHubId: hubB.id,
        summary: `Политическое требование от «${hubA.name}» к «${hubB.name}»`,
      });
      recordConflictOrigin(state, {
        categories: ['distant_settlement', 'political', ...(gap >= 0.3 ? (['cultural_gap'] as ConflictOriginCategory[]) : [])],
        hubA: hubA.id,
        hubB: hubB.id,
        actorIds: [hubA.leaderId, hubB.leaderId].filter(Boolean) as string[],
        immediateReason: decision.reason,
        politicalMotives: ['influence_rivalry', 'legitimacy_dispute'],
        resolution: 'ongoing',
      });
    } else if (decision.outcome === 'mobilize') {
      dispatchPoliticalMessage(state, {
        kind: 'mobilization_order',
        fromHubId: hubA.id,
        toHubId: hubB.id,
        summary: `Предупреждение о мобилизации «${hubA.name}»`,
      });
      recordConflictOrigin(state, {
        categories: ['distant_settlement', 'political', ...(gap >= 0.3 ? (['cultural_gap'] as ConflictOriginCategory[]) : []), 'broken_obligation'],
        hubA: hubA.id,
        hubB: hubB.id,
        actorIds: [hubA.leaderId, hubB.leaderId].filter(Boolean) as string[],
        immediateReason: decision.reason,
        brokenObligation: true,
        politicalMotives: ['deterrence', 'grudge'],
        resolution: 'mobilized',
      });
    } else if (decision.outcome === 'declare_war') {
      const paRels = ((state.politicsAndArmies as { relations?: Record<string, { hubA: string; hubB: string; tags: string[] }> } | undefined)?.relations) ?? {};
      const alreadyAtWar = Object.values(paRels).some(
        (e) =>
          ((e.hubA === hubA.id && e.hubB === hubB.id) || (e.hubA === hubB.id && e.hubB === hubA.id)) &&
          e.tags.includes('war'),
      );
      if (alreadyAtWar) continue;
      bumpHubContextVersion(state, hubA.id);
      bumpHubContextVersion(state, hubB.id);
      dispatchPoliticalMessage(state, {
        kind: 'mobilization_order',
        fromHubId: hubA.id,
        toHubId: hubB.id,
        summary: `Ультимативная мобилизация «${hubA.name}» против «${hubB.name}»`,
      });
      const cats: ConflictOriginCategory[] = ['distant_settlement', 'political', 'broken_obligation'];
      if (gap >= 0.3) cats.push('cultural_gap');
      const hasDesync = pe.messages.some(
        (m) =>
          ((m.fromHubId === hubA.id && m.toHubId === hubB.id) || (m.fromHubId === hubB.id && m.toHubId === hubA.id)) &&
          (m.status === 'delivered_late' || m.status === 'distorted' || m.status === 'misinterpreted' || m.status === 'context_changed'),
      );
      if (hasDesync) cats.push('info_desync');
      recordConflictOrigin(state, {
        categories: cats,
        hubA: hubA.id,
        hubB: hubB.id,
        actorIds: [hubA.leaderId, hubB.leaderId].filter(Boolean) as string[],
        immediateReason: decision.reason,
        brokenObligation: true,
        politicalMotives: ['historical_grudge', 'leader_conflict'],
        resolution: 'mobilized',
        outcomeNote: `Политическая напряжённость достигла предвоенной мобилизации между «${hubA.name}» и «${hubB.name}»`,
      });
    }
  }
}
