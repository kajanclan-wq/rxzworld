/**
 * RZX — Intent-Oriented Search, Knowledge Acquisition, Guidance & Social Navigation.
 *
 * Architectural contract:
 * - SEARCH is a cognitive knowledge-gap resolution process inside Subject.rzx (NO parallel brain).
 * - Strict epistemic separation: Objective WorldState != Evidence != Claims != Beliefs != Memory != Hypotheses.
 * - Zero global omniscience: NPCs and guards NEVER read unknown coordinates from WorldState.
 * - Zero direct speech bypass: every inquiry, answer, rumor, guidance request/reply travels via UCOL AOE emitSemanticMessage.
 * - Independent guides & followers: shared via JointPlan without merging physiological needs or forcing control.
 * - Deterministic: zero Math.random(), bounded per-NPC structures, O(local-cell) spatial lookup for 1000+ NPCs.
 */

import {
  type AskedNpcRecord,
  type GuardArrestRecord,
  type GuidanceParticipation,
  type KnowledgeGap,
  type KnownRouteRecord,
  type NpcSearchState,
  type PersonLocationMemory,
  type ProtectedSpatialCategory,
  type ProtectedSpatialMemoryEntry,
  type SearchCategory,
  type SearchCausalStep,
  type SearchDossier,
  type SearchHypothesis,
  type SearchStageKind,
  type SearchStrategyKind,
  type SearchSystemTelemetry,
  type SearchTelemetryEvent,
  type SettlementHub,
  type Subject,
  type Vec2,
  type WorldState,
} from './types';
import { hashString } from './rzx';
import {
  commitExecutionFeedback,
  encodeMemory,
  ingestCognitiveSignal,
  requestNpcDirective,
} from './brainCore';
import { triggerEmotionalReaction } from './hesolEmotions';
import {
  emitSemanticMessage,
  ensureActorCommState,
  ensureRelationalCommState,
  exposeLie,
  getOrCreateCommRelation,
  registerSearchSpeechListener,
  type JointPlan,
  type SearchSpeechListenerContext,
  type SemanticComponents,
  type SpeechActKind,
} from './relationalCommunication';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const PROTECTED_SURVIVAL_CATEGORIES = new Set<ProtectedSpatialCategory>([
  'FOOD_SOURCE',
  'WATER_SOURCE',
  'SHELTER',
  'SLEEP_LOCATION',
  'WARMTH_SOURCE',
  'HOME',
  'SOCIAL_REFUGE',
]);

const MAX_DOSSIERS_PER_NPC = 8;
const MAX_SPATIAL_MEMORIES = 28;
const MAX_ROUTES_PER_NPC = 16;
const MAX_PERSON_MEMORIES = 28;
const MAX_CAUSAL_TRACE_STEPS = 24;
const MAX_TELEMETRY_EVENTS = 120;
const BASE_VISUAL_RANGE = 32;
const SPEECH_INQUIRY_RANGE = 22;

// === 1. Initialization, Telemetry & Serialization Helpers ===

export function createInitialSearchTelemetry(): SearchSystemTelemetry {
  return {
    searchesStarted: 0,
    searchesResolved: 0,
    searchesAbandoned: 0,
    inquiriesSent: 0,
    inquiriesAnswered: 0,
    inquiriesReaskedWithNewContext: 0,
    intermediaryChains: 0,
    guidanceRequests: 0,
    guidanceAccepted: 0,
    guidanceRefused: 0,
    guidanceDivergedAlternative: 0,
    deceptionsDetected: 0,
    misidentificationsOccurred: 0,
    misidentificationsCorrected: 0,
    rumorSearchInfluences: 0,
    guardInvestigationsStarted: 0,
    guardIndependentVersions: 0,
    staleMemoryChecks: 0,
    protectedMemoriesPreserved: 0,
    strategySwitches: 0,
    recentEvents: [],
  };
}

export function ensureSearchTelemetry(state: WorldState): SearchSystemTelemetry {
  if (!state.searchTelemetry) {
    state.searchTelemetry = createInitialSearchTelemetry();
  } else if (!Array.isArray(state.searchTelemetry.recentEvents)) {
    state.searchTelemetry.recentEvents = [];
  }
  return state.searchTelemetry;
}

function logSearchEvent(state: WorldState, ev: SearchTelemetryEvent): void {
  const tel = ensureSearchTelemetry(state);
  tel.recentEvents.push(ev);
  if (tel.recentEvents.length > MAX_TELEMETRY_EVENTS) {
    tel.recentEvents.splice(0, tel.recentEvents.length - MAX_TELEMETRY_EVENTS);
  }
}

export function createInitialNpcSearchState(): NpcSearchState {
  return {
    dossiers: [],
    spatialMemory: [],
    routes: [],
    personMemory: {},
    knowledgeGapMotivation: 0,
    lastSearchStepTick: -100,
    totalSearchesStarted: 0,
    totalSearchesResolved: 0,
    totalInquiriesAsked: 0,
    totalGuidanceCompleted: 0,
    totalDeceptionsUncovered: 0,
  };
}

export function ensureNpcSearchState(npc: Subject): NpcSearchState {
  if (!npc.rzx.searchState) {
    npc.rzx.searchState = createInitialNpcSearchState();
  } else {
    const ss = npc.rzx.searchState;
    if (!Array.isArray(ss.dossiers)) ss.dossiers = [];
    if (!Array.isArray(ss.spatialMemory)) ss.spatialMemory = [];
    if (!Array.isArray(ss.routes)) ss.routes = [];
    if (!ss.personMemory || typeof ss.personMemory !== 'object') ss.personMemory = {};
    if (typeof ss.knowledgeGapMotivation !== 'number') ss.knowledgeGapMotivation = 0;
  }
  return npc.rzx.searchState;
}

function nextSearchId(state: WorldState, prefix: string): string {
  const id = `${prefix}-${state.nextId++}`;
  return id;
}

function pushCausalStep(dossier: SearchDossier, step: SearchCausalStep): void {
  dossier.causalTrace.push(step);
  if (dossier.causalTrace.length > MAX_CAUSAL_TRACE_STEPS) {
    dossier.causalTrace.splice(0, dossier.causalTrace.length - MAX_CAUSAL_TRACE_STEPS);
  }
}

function normalizeLabel(text?: string): string {
  return (text ?? '').trim().toLowerCase();
}

function labelsMatch(a?: string, b?: string): boolean {
  const na = normalizeLabel(a);
  const nb = normalizeLabel(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

function directionHintBetween(from: Vec2, to: Vec2): string {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const ns = dz < -6 ? 'север' : dz > 6 ? 'юг' : '';
  const ew = dx > 6 ? 'восток' : dx < -6 ? 'запад' : '';
  if (ns && ew) return `на ${ns}о-${ew}`;
  if (ns) return `на ${ns}`;
  if (ew) return `на ${ew}`;
  return 'совсем рядом';
}

export function getSearchVisualRange(state: WorldState): number {
  const mist = state.ablation?.mistDensity ?? 0.6;
  const weatherPenalty = state.weather === 'heavy-fog' ? 0.65 : state.weather === 'rain' || state.weather === 'snow' ? 0.72 : 1.0;
  const nightPenalty = state.hourOfDay < 6 || state.hourOfDay > 20 ? 0.75 : 1.0;
  return Math.max(16, BASE_VISUAL_RANGE * clamp01(1.15 - mist * 0.25) * weatherPenalty * nightPenalty);
}

// === 2. Protected Spatial Memory & Route Memory ===

export function recordProtectedSpatialMemory(
  state: WorldState,
  npc: Subject,
  input: Omit<ProtectedSpatialMemoryEntry, 'id' | 'protectedSlot' | 'role' | 'failedChecks'> & {
    id?: string;
    role?: ProtectedSpatialMemoryEntry['role'];
    protectedSlot?: boolean;
    failedChecks?: number;
  },
): ProtectedSpatialMemoryEntry {
  const ss = ensureNpcSearchState(npc);
  const isProtected = input.protectedSlot ?? PROTECTED_SURVIVAL_CATEGORIES.has(input.category);

  // Match existing subjective memory entry by entityRefId (when both known) OR same category + placeName + objectLabel
  const existing = ss.spatialMemory.find(
    (e) =>
      e.category === input.category &&
      ((input.entityRefId && e.entityRefId && e.entityRefId === input.entityRefId) ||
        (labelsMatch(e.placeName, input.placeName) && labelsMatch(e.objectLabel, input.objectLabel))),
  );

  if (existing) {
    // Non-independent rumor dedup: same originator does NOT artificially stack confidence!
    const sameOrigin =
      Boolean(input.originatorId && existing.originatorId && input.originatorId === existing.originatorId) &&
      input.sourceId !== 'self';
    if (input.sourceId === 'self') {
      existing.perceivedExists = input.perceivedExists;
      existing.believedDestroyed = input.believedDestroyed;
      existing.confidence = clamp01(Math.max(existing.confidence, input.confidence));
      existing.lastVerifiedTick = state.tick;
      existing.observedTick = input.observedTick;
      if (input.approxPos) existing.approxPos = { ...input.approxPos };
      if (input.entityRefId) existing.entityRefId = input.entityRefId;
      existing.sourceId = 'self';
      existing.hopCount = 0;
      existing.isRumor = false;
    } else if (!sameOrigin || input.confidence > existing.confidence) {
      if (input.approxPos && !existing.approxPos) existing.approxPos = { ...input.approxPos };
      if (input.landmarkHint) existing.landmarkHint = input.landmarkHint;
      if (input.directionHint) existing.directionHint = input.directionHint;
      if (input.believedDestroyed !== undefined) {
        existing.believedDestroyed = input.believedDestroyed;
        existing.perceivedExists = !input.believedDestroyed;
      }
      existing.confidence = sameOrigin
        ? existing.confidence
        : clamp01(existing.confidence * 0.55 + input.confidence * 0.45);
      existing.observedTick = Math.max(existing.observedTick, input.observedTick);
    }
    if (input.misidentifiedFromId) existing.misidentifiedFromId = input.misidentifiedFromId;
    return existing;
  }

  // Determine slot role (primary / alternative / historical)
  const sameCatActive = ss.spatialMemory.filter(
    (e) => e.category === input.category && e.perceivedExists && !e.believedDestroyed,
  );
  const role: ProtectedSpatialMemoryEntry['role'] =
    input.role ??
    (input.believedDestroyed || !input.perceivedExists
      ? 'historical'
      : sameCatActive.length === 0
        ? 'primary'
        : 'alternative');

  const entry: ProtectedSpatialMemoryEntry = {
    id: input.id ?? nextSearchId(state, 'spm'),
    category: input.category,
    role,
    protectedSlot: isProtected,
    placeName: input.placeName,
    objectLabel: input.objectLabel,
    entityRefId: input.entityRefId,
    approxPos: input.approxPos ? { ...input.approxPos } : undefined,
    landmarkHint: input.landmarkHint,
    directionHint: input.directionHint,
    perceivedExists: input.perceivedExists,
    believedDestroyed: input.believedDestroyed,
    confidence: clamp01(input.confidence),
    sourceId: input.sourceId,
    originatorId: input.originatorId ?? (input.sourceId === 'self' ? npc.id : input.sourceId),
    hopCount: input.hopCount,
    isRumor: input.isRumor,
    observedTick: input.observedTick,
    lastVerifiedTick: input.lastVerifiedTick,
    failedChecks: input.failedChecks ?? 0,
    misidentifiedFromId: input.misidentifiedFromId,
  };

  ss.spatialMemory.push(entry);
  if (isProtected) {
    ensureSearchTelemetry(state).protectedMemoriesPreserved += 1;
  }
  pruneSpatialMemoriesPreservingProtected(ss);

  // Mirror into unified Subject.memories (channel: 'spatial') so existing RZX memory retrieval sees it!
  encodeMemory(
    npc,
    {
      tick: state.tick,
      channel: 'spatial',
      summary: `${entry.objectLabel} (${entry.placeName})${entry.believedDestroyed ? ' — считается разрушенным' : ''}`,
      sourceId: entry.sourceId,
      hopCount: entry.hopCount,
      confidence: entry.confidence,
      emotionalCharge: entry.believedDestroyed ? -0.35 : 0.15,
      salience: isProtected ? 0.88 : 0.56,
      location: entry.approxPos ? { ...entry.approxPos } : undefined,
      mutated: Boolean(entry.isRumor && entry.hopCount > 1),
      consolidated: isProtected,
      tags: [
        entry.category.toLowerCase(),
        normalizeLabel(entry.placeName),
        normalizeLabel(entry.objectLabel),
        isProtected ? 'protected_spatial' : 'spatial_note',
      ],
    },
    state.ablation?.memoryEnabled !== false,
  );

  return entry;
}

function pruneSpatialMemoriesPreservingProtected(ss: NpcSearchState): void {
  if (ss.spatialMemory.length <= MAX_SPATIAL_MEMORIES) return;
  // NEVER evict protected survival slots while non-protected casual entries exist!
  const protectedEntries = ss.spatialMemory.filter((e) => e.protectedSlot);
  const regularEntries = ss.spatialMemory.filter((e) => !e.protectedSlot);
  regularEntries.sort((a, b) => b.confidence * 0.6 + (b.observedTick / 10000) * 0.4 - (a.confidence * 0.6 + (a.observedTick / 10000) * 0.4));
  const allowedRegular = Math.max(0, MAX_SPATIAL_MEMORIES - protectedEntries.length);
  ss.spatialMemory = [...protectedEntries.slice(-MAX_SPATIAL_MEMORIES), ...regularEntries.slice(0, allowedRegular)];
}

export function recordKnownRoute(
  state: WorldState,
  npc: Subject,
  input: Omit<KnownRouteRecord, 'id' | 'failedAttempts'> & { id?: string; failedAttempts?: number },
): KnownRouteRecord {
  const ss = ensureNpcSearchState(npc);
  const existing = ss.routes.find(
    (r) => labelsMatch(r.toLabel, input.toLabel) && labelsMatch(r.fromLabel, input.fromLabel),
  );
  if (existing) {
    existing.waypoints = input.waypoints.length > 0 ? input.waypoints.map((p) => ({ ...p })) : existing.waypoints;
    existing.landmarks = [...new Set([...existing.landmarks, ...input.landmarks])].slice(0, 8);
    if (input.directionHint) existing.directionHint = input.directionHint;
    existing.confidence = clamp01(Math.max(existing.confidence, input.confidence));
    existing.learnedTick = Math.max(existing.learnedTick, input.learnedTick);
    return existing;
  }
  const rec: KnownRouteRecord = {
    id: input.id ?? nextSearchId(state, 'rte'),
    fromLabel: input.fromLabel,
    toLabel: input.toLabel,
    targetSpatialId: input.targetSpatialId,
    waypoints: input.waypoints.map((p) => ({ ...p })),
    landmarks: [...input.landmarks],
    directionHint: input.directionHint,
    confidence: clamp01(input.confidence),
    sourceId: input.sourceId,
    learnedTick: input.learnedTick,
    failedAttempts: input.failedAttempts ?? 0,
    lastOutcome: input.lastOutcome,
    obstaclesNoted: input.obstaclesNoted ? [...input.obstaclesNoted] : undefined,
  };
  ss.routes.push(rec);
  if (ss.routes.length > MAX_ROUTES_PER_NPC) {
    ss.routes.sort((a, b) => b.confidence - a.failedAttempts * 0.15 - (a.confidence - a.failedAttempts * 0.15));
    ss.routes.length = MAX_ROUTES_PER_NPC;
  }
  return rec;
}

/**
 * Seeds ONLY the NPC's own home settlement (immediate local familiarity) — NEVER other hubs or unknown world objects!
 */
export function seedInitialLocalSpatialMemory(state: WorldState, npc: Subject): void {
  const ss = ensureNpcSearchState(npc);
  if (ss.spatialMemory.length > 0) return;
  const homeHub = state.hubs.find((h) => h.id === npc.homeHubId);
  if (!homeHub) return;
  const dHome = dist2(npc.pos, homeHub.pos);
  // Only seed local home knowledge if NPC actually starts in/near their home settlement
  if (dHome > homeHub.radius + 45) return;

  recordProtectedSpatialMemory(state, npc, {
    category: 'HOME',
    placeName: homeHub.name,
    objectLabel: `дом (${homeHub.name})`,
    entityRefId: homeHub.id,
    approxPos: { ...homeHub.pos },
    landmarkHint: homeHub.name,
    perceivedExists: true,
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    observedTick: state.tick,
    lastVerifiedTick: state.tick,
  });

  if ((homeHub.stores.grain ?? 0) >= 4) {
    recordProtectedSpatialMemory(state, npc, {
      category: 'FOOD_SOURCE',
      placeName: homeHub.name,
      objectLabel: `амбар и кухня (${homeHub.name})`,
      entityRefId: homeHub.id,
      approxPos: { ...homeHub.pos },
      landmarkHint: homeHub.name,
      perceivedExists: true,
      confidence: 0.85,
      sourceId: 'self',
      hopCount: 0,
      observedTick: state.tick,
      lastVerifiedTick: state.tick,
    });
  }
  if ((homeHub.stores.water ?? 0) >= 4) {
    recordProtectedSpatialMemory(state, npc, {
      category: 'WATER_SOURCE',
      placeName: homeHub.name,
      objectLabel: `колодец (${homeHub.name})`,
      entityRefId: homeHub.id,
      approxPos: { ...homeHub.pos },
      landmarkHint: homeHub.name,
      perceivedExists: true,
      confidence: 0.84,
      sourceId: 'self',
      hopCount: 0,
      observedTick: state.tick,
      lastVerifiedTick: state.tick,
    });
  }
  if ((homeHub.shelterLevel ?? 0) >= 0.3) {
    recordProtectedSpatialMemory(state, npc, {
      category: 'SHELTER',
      placeName: homeHub.name,
      objectLabel: `кров (${homeHub.name})`,
      entityRefId: homeHub.id,
      approxPos: { ...homeHub.pos },
      landmarkHint: homeHub.name,
      perceivedExists: true,
      confidence: 0.84,
      sourceId: 'self',
      hopCount: 0,
      observedTick: state.tick,
      lastVerifiedTick: state.tick,
    });
  }
}

// === 3. Person Location Memory (Subjective — separate from Entity ID!) ===

export function recordPersonLocationMemory(
  state: WorldState,
  npc: Subject,
  input: {
    key?: string;
    suspectedEntityId?: string;
    nameLabel: string;
    nickname?: string;
    professionHint?: string;
    descriptionHint?: string;
    homeHubName?: string;
    homePos?: Vec2;
    workplaceLabel?: string;
    workplacePos?: Vec2;
    usualLocationLabel?: string;
    usualPos?: Vec2;
    lastSeenPos?: Vec2;
    lastSeenPlaceLabel?: string;
    lastSeenTick?: number;
    lastKnownRouteHint?: string;
    associatedPlaceLabel?: string;
    knownContactId?: string;
    possibleContactId?: string;
    confidence: number;
    sourceId: string;
    originatorId?: string;
    hopCount: number;
    isStale?: boolean;
    believedMoved?: boolean;
  },
): PersonLocationMemory {
  const ss = ensureNpcSearchState(npc);
  // Match by explicit key or suspectedEntityId or nameLabel (allowing ambiguous same-name merging!)
  let key = input.key;
  if (!key) {
    const byEntity = input.suspectedEntityId
      ? Object.entries(ss.personMemory).find(([, p]) => p.suspectedEntityId === input.suspectedEntityId)
      : undefined;
    const byName = Object.entries(ss.personMemory).find(
      ([, p]) =>
        labelsMatch(p.nameLabel, input.nameLabel) &&
        (!input.professionHint || !p.professionHint || labelsMatch(p.professionHint, input.professionHint)),
    );
    key = byEntity?.[0] ?? byName?.[0] ?? (input.suspectedEntityId ? `p:${input.suspectedEntityId}` : `name:${normalizeLabel(input.nameLabel)}`);
  }

  let rec = ss.personMemory[key];
  if (!rec) {
    rec = {
      id: key,
      suspectedEntityId: input.suspectedEntityId,
      nameLabel: input.nameLabel,
      nickname: input.nickname,
      professionHint: input.professionHint,
      descriptionHint: input.descriptionHint,
      associatedPlaceLabels: [],
      knownContactIds: [],
      possibleContactIds: [],
      confidence: clamp01(input.confidence),
      sourceId: input.sourceId,
      originatorId: input.originatorId ?? (input.sourceId === 'self' ? npc.id : input.sourceId),
      hopCount: input.hopCount,
      updatedTick: state.tick,
    };
    ss.personMemory[key] = rec;
  }

  if (input.suspectedEntityId && !rec.suspectedEntityId) rec.suspectedEntityId = input.suspectedEntityId;
  if (input.nickname) rec.nickname = input.nickname;
  if (input.professionHint) rec.professionHint = input.professionHint;
  if (input.descriptionHint) rec.descriptionHint = input.descriptionHint;
  if (input.homeHubName) rec.homeHubName = input.homeHubName;
  if (input.homePos) rec.homePos = { ...input.homePos };
  if (input.workplaceLabel) rec.workplaceLabel = input.workplaceLabel;
  if (input.workplacePos) rec.workplacePos = { ...input.workplacePos };
  if (input.usualLocationLabel) rec.usualLocationLabel = input.usualLocationLabel;
  if (input.usualPos) rec.usualPos = { ...input.usualPos };

  const incomingSeenTick = input.lastSeenTick ?? state.tick;
  if (input.lastSeenPos && (!rec.lastSeenTick || incomingSeenTick >= rec.lastSeenTick || input.sourceId === 'self')) {
    rec.lastSeenPos = { ...input.lastSeenPos };
    rec.lastSeenTick = incomingSeenTick;
    if (input.lastSeenPlaceLabel) rec.lastSeenPlaceLabel = input.lastSeenPlaceLabel;
    rec.isStale = input.isStale ?? false;
  }
  if (input.lastKnownRouteHint) rec.lastKnownRouteHint = input.lastKnownRouteHint;
  if (input.associatedPlaceLabel && !rec.associatedPlaceLabels.includes(input.associatedPlaceLabel)) {
    rec.associatedPlaceLabels.push(input.associatedPlaceLabel);
  }
  if (input.knownContactId && !rec.knownContactIds.includes(input.knownContactId)) {
    rec.knownContactIds.push(input.knownContactId);
  }
  if (input.possibleContactId && !rec.possibleContactIds.includes(input.possibleContactId)) {
    rec.possibleContactIds.push(input.possibleContactId);
  }
  if (input.believedMoved !== undefined) rec.believedMoved = input.believedMoved;
  rec.confidence =
    input.sourceId === 'self'
      ? clamp01(Math.max(rec.confidence, input.confidence))
      : clamp01(rec.confidence * 0.55 + input.confidence * 0.45);
  rec.updatedTick = state.tick;

  const keys = Object.keys(ss.personMemory);
  if (keys.length > MAX_PERSON_MEMORIES) {
    keys.sort((a, b) => (ss.personMemory[b].updatedTick ?? 0) - (ss.personMemory[a].updatedTick ?? 0));
    for (const dropKey of keys.slice(MAX_PERSON_MEMORIES)) {
      delete ss.personMemory[dropKey];
    }
  }
  return rec;
}

// === 4. Dossier Creation & Management ===

export function startSearchDossier(
  state: WorldState,
  npc: Subject,
  input: {
    originalIntentRu: string;
    currentGoalRu?: string;
    triggerReasonRu: string;
    category: SearchCategory;
    targetLabel: string;
    targetPlaceName?: string;
    targetEntityHintId?: string;
    priority?: number;
    urgency?: number;
    arrestId?: string;
    initialGaps?: Array<Omit<KnowledgeGap, 'id' | 'resolved' | 'createdTick'>>;
  },
): SearchDossier {
  const ss = ensureNpcSearchState(npc);
  const existing = ss.dossiers.find(
    (d) =>
      d.status === 'active' &&
      d.category === input.category &&
      labelsMatch(d.targetLabel, input.targetLabel) &&
      (!input.arrestId || d.arrestId === input.arrestId),
  );
  if (existing) {
    existing.priority = Math.max(existing.priority, input.priority ?? existing.priority);
    existing.urgency = Math.max(existing.urgency, input.urgency ?? existing.urgency);
    existing.lastUpdatedTick = state.tick;
    return existing;
  }

  const gaps: KnowledgeGap[] = (input.initialGaps ?? []).map((g) => ({
    ...g,
    id: nextSearchId(state, 'gap'),
    resolved: false,
    createdTick: state.tick,
  }));

  if (gaps.length === 0) {
    gaps.push({
      id: nextSearchId(state, 'gap'),
      kind:
        input.category === 'person' || input.category === 'suspect'
          ? 'missing_person'
          : input.category === 'place'
            ? 'missing_place'
            : input.category === 'route'
              ? 'missing_route'
              : 'missing_location',
      descriptionRu: input.targetPlaceName
        ? `Неизвестно местоположение «${input.targetPlaceName}» для «${input.targetLabel}»`
        : `Неизвестно, где найти «${input.targetLabel}»`,
      targetLabel: input.targetPlaceName ?? input.targetLabel,
      resolved: false,
      createdTick: state.tick,
    });
  }

  const seed = hashString(`${npc.id}:${input.targetLabel}:${state.tick}`);
  const dossier: SearchDossier = {
    id: nextSearchId(state, 'sdos'),
    ownerId: npc.id,
    originalIntentRu: input.originalIntentRu,
    currentGoalRu: input.currentGoalRu ?? input.originalIntentRu,
    triggerReasonRu: input.triggerReasonRu,
    category: input.category,
    targetLabel: input.targetLabel,
    targetPlaceName: input.targetPlaceName,
    targetEntityHintId: input.targetEntityHintId,
    status: 'active',
    priority: clamp01(input.priority ?? 0.68),
    motivationalSalience: clamp01((input.priority ?? 0.68) * 0.65 + (input.urgency ?? 0.6) * 0.35),
    urgency: clamp01(input.urgency ?? 0.6),
    strategy: 'information_search',
    stage: 'detect_gap',
    expansionTier: 'local',
    contextVersion: 1,
    startedTick: state.tick,
    lastUpdatedTick: state.tick,
    gaps,
    hypotheses: [],
    askedHistory: [],
    checkedPositions: [],
    failedRouteIds: [],
    refusalIds: [],
    deceptionsDetected: [],
    exploreAngleIdx: seed % 8,
    exploreRadius: 24,
    arrestId: input.arrestId,
    causalTrace: [
      {
        tick: state.tick,
        phase: 'knowledge_gap',
        summaryRu: `Осознан пробел знаний: ${gaps[0].descriptionRu} (${input.triggerReasonRu})`,
      },
      {
        tick: state.tick,
        phase: 'motivation',
        summaryRu: `Сформирована мотивация поиска для намерения «${input.originalIntentRu}» (срочность=${(input.urgency ?? 0.6).toFixed(2)})`,
      },
    ],
  };

  // Pull any matching clues already inside THIS NPC's OWN memory (NEVER global WorldState!)
  hydrateDossierFromOwnMemory(state, npc, dossier);

  ss.dossiers.push(dossier);
  if (ss.dossiers.length > MAX_DOSSIERS_PER_NPC) {
    const active = ss.dossiers.filter((d) => d.status === 'active');
    const done = ss.dossiers.filter((d) => d.status !== 'active').slice(-Math.max(1, MAX_DOSSIERS_PER_NPC - active.length));
    ss.dossiers = [...active.slice(-MAX_DOSSIERS_PER_NPC), ...done].slice(-MAX_DOSSIERS_PER_NPC);
  }

  ss.totalSearchesStarted += 1;
  ss.knowledgeGapMotivation = clamp01(Math.max(ss.knowledgeGapMotivation, dossier.motivationalSalience));

  const tel = ensureSearchTelemetry(state);
  tel.searchesStarted += 1;
  if (input.category === 'suspect') tel.guardInvestigationsStarted += 1;
  logSearchEvent(state, {
    tick: state.tick,
    npcId: npc.id,
    npcName: npc.name,
    kind: 'search_started',
    summaryRu: `${npc.name} начал поиск «${dossier.targetLabel}» (${dossier.triggerReasonRu})`,
    dossierId: dossier.id,
  });

  ingestCognitiveSignal(
    npc,
    {
      kind: 'UncertaintyDetected',
      sourceId: npc.id,
      sourceModule: 'intentSearch',
      intensity: clamp01(0.35 + dossier.urgency * 0.45),
      confidence: 0.8,
      arousalHint: 0.14 * dossier.urgency,
      opportunityHint: 0.12,
      contextTag: `search_gap:${dossier.category}`,
      tick: state.tick,
    },
    state.ablation?.rzxLimbicEnabled !== false,
  );

  return dossier;
}

function categoryToProtectedSpatial(cat: SearchCategory): ProtectedSpatialCategory[] {
  if (cat === 'food') return ['FOOD_SOURCE', 'SETTLEMENT'];
  if (cat === 'water') return ['WATER_SOURCE', 'SETTLEMENT'];
  if (cat === 'shelter') return ['SHELTER', 'SLEEP_LOCATION', 'WARMTH_SOURCE', 'HOME'];
  if (cat === 'place') return ['SETTLEMENT', 'LANDMARK', 'HOME', 'WORKPLACE'];
  if (cat === 'resource' || cat === 'weapon') return ['WORKPLACE', 'RESOURCE', 'SETTLEMENT'];
  if (cat === 'healer') return ['SETTLEMENT', 'HOME', 'WORKPLACE'];
  return ['SETTLEMENT', 'LANDMARK', 'WORKPLACE', 'FOOD_SOURCE'];
}

function hydrateDossierFromOwnMemory(state: WorldState, npc: Subject, dossier: SearchDossier): void {
  const ss = ensureNpcSearchState(npc);
  const matchingCats = categoryToProtectedSpatial(dossier.category);

  // 1. Check Protected Spatial Memory
  for (const mem of ss.spatialMemory) {
    if (mem.believedDestroyed || !mem.perceivedExists) continue;
    const catOk = matchingCats.includes(mem.category);
    const labelOk =
      labelsMatch(mem.objectLabel, dossier.targetLabel) ||
      labelsMatch(mem.placeName, dossier.targetLabel) ||
      (dossier.targetPlaceName && labelsMatch(mem.placeName, dossier.targetPlaceName));
    if (!catOk && !labelOk) continue;

    if (mem.approxPos) {
      dossier.hypotheses.push({
        id: nextSearchId(state, 'shyp'),
        summaryRu: `Из памяти: «${mem.objectLabel}» в «${mem.placeName}»`,
        kind: 'location',
        targetLabel: mem.objectLabel,
        placeLabel: mem.placeName,
        approxPos: { ...mem.approxPos },
        landmarkHint: mem.landmarkHint,
        directionHint: mem.directionHint,
        entityRefId: mem.entityRefId,
        sourceId: mem.sourceId,
        originatorId: mem.originatorId,
        hopCount: mem.hopCount,
        observedPersonally: mem.sourceId === 'self',
        isRumor: Boolean(mem.isRumor),
        confidence: mem.confidence,
        createdTick: state.tick,
        verifiedStatus: 'unverified',
      });
    } else if (mem.placeName && !dossier.targetPlaceName) {
      // NPC knows the place name association (e.g. "кухня в Слободе"), NOT coordinates -> creates sub-gap for place!
      dossier.targetPlaceName = mem.placeName;
      if (!dossier.gaps.some((g) => g.kind === 'missing_place' && labelsMatch(g.targetLabel, mem.placeName))) {
        dossier.gaps.push({
          id: nextSearchId(state, 'gap'),
          kind: 'missing_place',
          descriptionRu: `Известно, что «${dossier.targetLabel}» находится в «${mem.placeName}», но расположение «${mem.placeName}» неизвестно`,
          targetLabel: mem.placeName,
          resolved: false,
          createdTick: state.tick,
        });
      }
    }
  }

  // 2. Check Person Location Memory when searching for a person/suspect
  if (dossier.category === 'person' || dossier.category === 'suspect' || dossier.category === 'informant') {
    for (const pm of Object.values(ss.personMemory)) {
      const nameHit =
        labelsMatch(pm.nameLabel, dossier.targetLabel) ||
        (dossier.targetEntityHintId && pm.suspectedEntityId === dossier.targetEntityHintId);
      if (!nameHit) continue;
      const pos = pm.lastSeenPos ?? pm.usualPos ?? pm.workplacePos ?? pm.homePos;
      const place = pm.lastSeenPlaceLabel ?? pm.usualLocationLabel ?? pm.workplaceLabel ?? pm.homeHubName;
      if (pos || place) {
        dossier.hypotheses.push({
          id: nextSearchId(state, 'shyp'),
          summaryRu: `Из памяти о человеке: ${pm.nameLabel}${place ? ` возле «${place}»` : ''}${pm.isStale ? ' (устарело)' : ''}`,
          kind: 'person_location',
          targetLabel: pm.nameLabel,
          placeLabel: place,
          approxPos: pos ? { ...pos } : undefined,
          entityRefId: pm.suspectedEntityId,
          sourceId: pm.sourceId,
          originatorId: pm.originatorId,
          hopCount: pm.hopCount,
          observedPersonally: pm.sourceId === 'self',
          isRumor: pm.hopCount > 0,
          confidence: clamp01(pm.confidence * (pm.isStale ? 0.6 : 1)),
          createdTick: state.tick,
          verifiedStatus: pm.isStale ? 'stale' : 'unverified',
        });
      }
      for (const cid of [...pm.knownContactIds, ...pm.possibleContactIds]) {
        dossier.hypotheses.push({
          id: nextSearchId(state, 'shyp'),
          summaryRu: `Возможный свидетель/знакомый ${pm.nameLabel}: ${cid}`,
          kind: 'intermediary',
          targetLabel: dossier.targetLabel,
          recommendedContactId: cid,
          sourceId: pm.sourceId,
          originatorId: pm.originatorId,
          hopCount: pm.hopCount,
          observedPersonally: pm.sourceId === 'self',
          isRumor: pm.hopCount > 0,
          confidence: clamp01(pm.confidence * 0.78),
          createdTick: state.tick,
          verifiedStatus: 'unverified',
        });
      }
    }
  }

  dossier.stage = 'memory_check';
  pushCausalStep(dossier, {
    tick: state.tick,
    phase: 'memory',
    summaryRu:
      dossier.hypotheses.length > 0
        ? `Проверка памяти дала ${dossier.hypotheses.length} гипотез(ы)`
        : 'Проверка собственной памяти не дала готовых координат — требуется внешний поиск',
  });
}

// === 5. Mirror / Predictive Informant Selection & RZX Strategy Evaluation ===

function scoreInformantCandidate(
  state: WorldState,
  asker: Subject,
  candidate: Subject,
  dossier: SearchDossier,
): { score: number; reasonRu: string; isReaskWithNewContext: boolean } {
  const rel = asker.relations[candidate.id];
  const trust = rel?.trust ?? 0.45;
  const wariness = rel?.wariness ?? 0.2;
  const d = dist2(asker.pos, candidate.pos);
  const distFactor = 1 / (1 + d / 26);

  // Check askedHistory for pointless-loop prevention vs context-justified re-asking!
  const priorAsks = dossier.askedHistory.filter((a) => a.targetNpcId === candidate.id);
  const askedAtCurrentContext = priorAsks.some((a) => a.contextVersion >= dossier.contextVersion);
  const refusedBefore = dossier.refusalIds.includes(candidate.id);
  const knownLiar = dossier.deceptionsDetected.some((x) => x.liarId === candidate.id);

  // Mirror heuristic based strictly on EXTERNALLY observable role/silhouette/recommended intermediary!
  let mirrorBonus = 0;
  let mirrorReason = 'ближайший прохожий';
  const recommendedHyp = dossier.hypotheses.find(
    (h) => h.kind === 'intermediary' && h.recommendedContactId === candidate.id && h.verifiedStatus !== 'refuted',
  );
  if (recommendedHyp) {
    mirrorBonus += 0.48;
    mirrorReason = 'рекомендованный информатор/посредник';
  } else if (dossier.category === 'place' && (candidate.silhouette === 'courier' || candidate.silhouette === 'traveler' || candidate.silhouette === 'scout')) {
    mirrorBonus += 0.22;
    mirrorReason = 'путник/разведчик может знать дороги';
  } else if (dossier.category === 'suspect' && (candidate.silhouette === 'guard' || candidate.homeHubId === asker.homeHubId)) {
    mirrorBonus += 0.16;
    mirrorReason = 'местный житель/свидетель';
  } else if (dossier.category === 'food' && candidate.homeHubId === asker.homeHubId) {
    mirrorBonus += 0.14;
    mirrorReason = 'местный житель может знать источники еды';
  }

  let score = 0.28 + trust * 0.28 - wariness * 0.2 + distFactor * 0.28 + mirrorBonus;
  let isReaskWithNewContext = false;

  if (knownLiar) {
    score -= 0.72;
    mirrorReason = 'уличён в обмане';
  }
  if (refusedBefore && askedAtCurrentContext) {
    score -= 0.65;
    mirrorReason = 'уже отказал при текущем контексте';
  } else if (askedAtCurrentContext) {
    // Lowers expected utility WITHOUT a hard ban so pointless loops stop naturally!
    score -= 0.52;
    mirrorReason = 'уже спрашивал без новых сведений';
  } else if (priorAsks.length > 0 && !askedAtCurrentContext) {
    // New contextVersion arrived! Re-asking now has meaningful value!
    score += 0.3;
    isReaskWithNewContext = true;
    mirrorReason = `повторный вопрос с новым контекстом (v${dossier.contextVersion})`;
  }

  // HESOL anxiety / distrust nuance
  const hesol = asker.rzx.hesol;
  if (hesol?.dominantEnduringState === 'distrust') {
    score -= 0.12;
  }

  // Predictive Cognition heuristic: guard anticipates suspect's known close friend may be reluctant
  if (dossier.category === 'suspect' && asker.isGuard) {
    const pm = Object.values(ensureNpcSearchState(asker).personMemory).find((p) =>
      labelsMatch(p.nameLabel, dossier.targetLabel),
    );
    if (pm?.knownContactIds.includes(candidate.id)) {
      score += 0.18; // Still very valuable to question, though risky!
      mirrorReason = 'вероятный знакомый подозреваемого (прогноз: может уклоняться)';
    }
  }

  // Tie-break deterministically
  score += detRand(hashString(`${asker.id}:${candidate.id}:${state.tick}`)) * 0.03;

  return { score: clamp01(score), reasonRu: mirrorReason, isReaskWithNewContext };
}

export function evaluateSearchStrategies(
  state: WorldState,
  npc: Subject,
  dossier: SearchDossier,
  nearbyActors: Subject[],
): {
  chosen: SearchStrategyKind;
  targetNpc?: Subject;
  targetPos?: Vec2;
  hypothesis?: SearchHypothesis;
  options: Array<{ strategy: SearchStrategyKind; score: number; reasonRu: string }>;
} {
  const ss = ensureNpcSearchState(npc);
  const pfcFocus = npc.rzx.prefrontal.focus ?? 0.5;
  const pfcHorizon = npc.rzx.prefrontal.horizon ?? 0.5;
  const hesol = npc.rzx.hesol;
  const anxiety = hesol?.reactions.find((r) => r.kind === 'anxiety' || r.kind === 'worry')?.intensity ?? 0;
  const frustration = hesol?.reactions.find((r) => r.kind === 'disappointment' || r.kind === 'irritation')?.intensity ?? 0;

  const options: Array<{
    strategy: SearchStrategyKind;
    score: number;
    reasonRu: string;
    targetNpc?: Subject;
    targetPos?: Vec2;
    hypothesis?: SearchHypothesis;
  }> = [];

  // 1. Follow active guide
  if (ss.guidance && ss.guidance.role === 'follower' && ss.guidance.status === 'active') {
    const guide = state.subjects.find((s) => s.id === ss.guidance!.partnerId && s.alive);
    if (guide) {
      options.push({
        strategy: 'follow_guide',
        score: clamp01(0.84 + pfcFocus * 0.12),
        reasonRu: `следовать за проводником ${guide.name}`,
        targetNpc: guide,
        targetPos: ss.guidance.lastSeenGuidePos ? { ...ss.guidance.lastSeenGuidePos } : { ...guide.pos },
      });
    }
  }

  // 2. Direct search / navigate best unverified hypothesis with coordinates
  const navigableHyps = dossier.hypotheses
    .filter((h) => h.approxPos && h.verifiedStatus !== 'refuted' && !h.isLieSuspected)
    .sort((a, b) => {
      const aChecked = dossier.checkedPositions.some((c) => dist2(c.pos, a.approxPos!) < 12) ? 0.45 : 0;
      const bChecked = dossier.checkedPositions.some((c) => dist2(c.pos, b.approxPos!) < 12) ? 0.45 : 0;
      return b.confidence - bChecked - (a.confidence - aChecked);
    });
  if (navigableHyps.length > 0) {
    const best = navigableHyps[0];
    const alreadyChecked = dossier.checkedPositions.some((c) => dist2(c.pos, best.approxPos!) < 12);
    const hasConflict = Boolean(best.contradictsHypothesisId);
    const score = clamp01(
      (alreadyChecked ? 0.18 : 0.62) +
        best.confidence * 0.28 +
        (best.observedPersonally ? 0.1 : 0) -
        (best.verifiedStatus === 'stale' ? 0.14 : 0) +
        pfcFocus * 0.08,
    );
    options.push({
      strategy: hasConflict ? 'verify_contradiction' : best.observedPersonally ? 'return_to_known' : 'direct_search',
      score,
      reasonRu: hasConflict
        ? `проверить противоречивую версию: ${best.summaryRu}`
        : `проверить точку по гипотезе (${Math.round(best.confidence * 100)}%): ${best.summaryRu}`,
      targetPos: { ...best.approxPos! },
      hypothesis: best,
    });
  }

  // 3. Information search / guidance request among nearby visible/audible people
  let bestInformant: Subject | undefined;
  let bestInfEval: { score: number; reasonRu: string; isReaskWithNewContext: boolean } | undefined;
  for (const cand of nearbyActors) {
    if (!cand.alive || cand.id === npc.id) continue;
    const ev = scoreInformantCandidate(state, npc, cand, dossier);
    if (!bestInfEval || ev.score > bestInfEval.score) {
      bestInfEval = ev;
      bestInformant = cand;
    }
  }
  if (bestInformant && bestInfEval) {
    const needsLocation = dossier.gaps.some((g) => !g.resolved);
    const infScore = clamp01(bestInfEval.score + (needsLocation ? 0.14 : 0) + pfcHorizon * 0.08);
    options.push({
      strategy: 'information_search',
      score: infScore,
      reasonRu: `спросить ${bestInformant.name} (${bestInfEval.reasonRu})`,
      targetNpc: bestInformant,
      targetPos: { ...bestInformant.pos },
    });

    // If we know the person might know the place and we still lack a clear route, consider requesting guidance!
    const alreadyRefusedGuide = dossier.refusalIds.includes(bestInformant.id);
    if (
      !alreadyRefusedGuide &&
      (dossier.category === 'food' || dossier.category === 'place' || dossier.category === 'shelter' || dossier.category === 'person') &&
      (dossier.askedHistory.some((a) => a.targetNpcId === bestInformant!.id && a.outcome === 'partial_info') ||
        (npc.relations[bestInformant.id]?.trust ?? 0.45) >= 0.58)
    ) {
      options.push({
        strategy: 'guidance_search',
        score: clamp01(infScore - 0.04 + (npc.relations[bestInformant.id]?.trust ?? 0.45) * 0.14),
        reasonRu: `попросить ${bestInformant.name} провести к «${dossier.targetPlaceName ?? dossier.targetLabel}»`,
        targetNpc: bestInformant,
        targetPos: { ...bestInformant.pos },
      });
    }
  }

  // 4. Search for an intermediary or people (when recommendedContactId is known or no unasked people nearby)
  const recIntermediaryHyp = dossier.hypotheses.find(
    (h) =>
      h.kind === 'intermediary' &&
      h.recommendedContactId &&
      h.verifiedStatus !== 'refuted' &&
      !dossier.askedHistory.some((a) => a.targetNpcId === h.recommendedContactId && a.contextVersion >= dossier.contextVersion),
  );
  if (recIntermediaryHyp?.recommendedContactId) {
    // Look up intermediary's remembered position ONLY in npc's own personMemory or hypothesis approxPos!
    const pm = Object.values(ss.personMemory).find(
      (p) => p.suspectedEntityId === recIntermediaryHyp.recommendedContactId || labelsMatch(p.nameLabel, recIntermediaryHyp.recommendedContactName),
    );
    const interPos = recIntermediaryHyp.approxPos ?? pm?.lastSeenPos ?? pm?.workplacePos ?? pm?.homePos;
    options.push({
      strategy: 'search_for_people',
      score: clamp01(0.74 + recIntermediaryHyp.confidence * 0.18),
      reasonRu: `найти посредника ${recIntermediaryHyp.recommendedContactName ?? recIntermediaryHyp.recommendedContactId}`,
      targetPos: interPos ? { ...interPos } : undefined,
      hypothesis: recIntermediaryHyp,
    });
  }

  // 5. Exploratory physical search (always available — prevents endless observe stasis!)
  const sectorAngle = (dossier.exploreAngleIdx * Math.PI) / 4 + detRand(hashString(dossier.id)) * 0.4;
  const exploreTarget: Vec2 = {
    x: npc.pos.x + Math.cos(sectorAngle) * dossier.exploreRadius,
    z: npc.pos.z + Math.sin(sectorAngle) * dossier.exploreRadius,
  };
  const noGoodSocial = !bestInfEval || bestInfEval.score < 0.42;
  const exploreScore = clamp01(
    0.46 +
      (noGoodSocial ? 0.24 : 0) +
      dossier.urgency * 0.16 +
      anxiety * 0.08 +
      (dossier.refusalIds.length > 0 ? 0.12 : 0) -
      (npc.fatigue ?? 0) * 0.18,
  );
  options.push({
    strategy: 'exploratory_search',
    score: exploreScore,
    reasonRu: `физическое исследование сектора (${Math.round(dossier.exploreRadius)}м, ${directionHintBetween(npc.pos, exploreTarget)})`,
    targetPos: exploreTarget,
  });

  // 6. Strategic expansion / alternative strategy after failures or refusals
  const totalFailures = dossier.refusalIds.length + dossier.checkedPositions.length + dossier.failedRouteIds.length;
  if (totalFailures >= 2 && dossier.expansionTier !== 'strategic' && (dossier.category === 'food' || dossier.category === 'water' || dossier.category === 'shelter')) {
    options.push({
      strategy: 'alternative_strategy',
      score: clamp01(0.64 + frustration * 0.16 + totalFailures * 0.06),
      reasonRu: `стратегическое расширение: искать любой альтернативный источник для «${dossier.originalIntentRu}»`,
      targetPos: exploreTarget,
    });
  }

  options.sort((a, b) => b.score - a.score);
  const top = options[0];

  const prevStrategy = dossier.strategy;
  if (top.strategy !== prevStrategy) {
    dossier.strategy = top.strategy;
    ensureSearchTelemetry(state).strategySwitches += 1;
    logSearchEvent(state, {
      tick: state.tick,
      npcId: npc.id,
      npcName: npc.name,
      kind: 'strategy_changed',
      summaryRu: `${npc.name} сменил стратегию поиска «${dossier.targetLabel}»: ${prevStrategy} -> ${top.strategy} (${top.reasonRu})`,
      dossierId: dossier.id,
    });
  }

  dossier.lastEvaluatedOptions = options.slice(0, 5).map((o) => ({
    strategy: o.strategy,
    score: Number(o.score.toFixed(2)),
    reasonRu: o.reasonRu,
  }));

  pushCausalStep(dossier, {
    tick: state.tick,
    phase: 'rzx_evaluation',
    summaryRu: `RZX/PFC выбрал стратегию «${top.strategy}» (${top.score.toFixed(2)})`,
    alternativesConsidered: options.slice(0, 4).map((o) => `${o.strategy}:${o.score.toFixed(2)}`),
    chosenReasonRu: top.reasonRu,
  });

  return {
    chosen: top.strategy,
    targetNpc: top.targetNpc,
    targetPos: top.targetPos,
    hypothesis: top.hypothesis,
    options: dossier.lastEvaluatedOptions,
  };
}

// === 6. UCOL Adaptive Inquiry & Physical AOE Speech Exchange ===

export function sendSearchInquiry(
  state: WorldState,
  asker: Subject,
  target: Subject,
  dossier: SearchDossier,
  act: 'ask_location' | 'ask_who_knows' | 'ask_route' | 'request_guidance',
  extra?: { customSummaryRu?: string; landmarkHint?: string; personDescription?: string },
): { messageId: string; heardByTarget: boolean; isReaskWithNewContext: boolean } {
  const ss = ensureNpcSearchState(asker);
  const prior = dossier.askedHistory.filter((a) => a.targetNpcId === target.id);
  const isReaskWithNewContext = prior.length > 0 && prior.every((a) => a.contextVersion < dossier.contextVersion);

  const subjectLabel = dossier.targetPlaceName ?? dossier.targetLabel;
  const knownHint = extra?.landmarkHint ?? dossier.hypotheses.find((h) => h.landmarkHint)?.landmarkHint;
  const summaryRu =
    extra?.customSummaryRu ??
    (act === 'request_guidance'
      ? `Проведи меня, пожалуйста, к «${subjectLabel}» (${dossier.originalIntentRu}).`
      : act === 'ask_who_knows'
        ? `Кто может знать, где находится «${subjectLabel}»?`
        : act === 'ask_route'
          ? `Как пройти к «${subjectLabel}»${knownHint ? ` (знаю ориентир: ${knownHint})` : ''}?`
          : isReaskWithNewContext
            ? `Я узнал новое${knownHint ? ` про «${knownHint}»` : ''} — подскажи теперь точнее, где «${subjectLabel}»?`
            : `Подскажи, не знаешь ли ты, где найти «${subjectLabel}»?`);

  const components: SemanticComponents = {
    actorId: asker.id,
    targetId: target.id,
    intendedTargetIds: [target.id],
    searchDossierId: dossier.id,
    searchCategory: dossier.category,
    searchTargetLabel: dossier.targetLabel,
    searchPlaceLabel: dossier.targetPlaceName,
    searchLandmarkHint: knownHint,
    searchContextVersion: dossier.contextVersion,
    searchPersonDescription: extra?.personDescription,
  };

  // Record in askedHistory BEFORE emitting so listener reply handler can update outcome accurately!
  const askedRec: AskedNpcRecord = {
    targetNpcId: target.id,
    targetName: target.name,
    questionKind: act,
    topicSummaryRu: summaryRu,
    contextVersion: dossier.contextVersion,
    askedTick: state.tick,
    heard: false,
    understood: false,
    outcome: 'no_response',
  };
  dossier.askedHistory.push(askedRec);
  if (dossier.askedHistory.length > 24) {
    dossier.askedHistory.splice(0, dossier.askedHistory.length - 24);
  }

  ss.totalInquiriesAsked += 1;
  const tel = ensureSearchTelemetry(state);
  tel.inquiriesSent += 1;
  if (act === 'request_guidance') tel.guidanceRequests += 1;
  if (isReaskWithNewContext) {
    tel.inquiriesReaskedWithNewContext += 1;
    logSearchEvent(state, {
      tick: state.tick,
      npcId: asker.id,
      npcName: asker.name,
      kind: 'reasked_with_context',
      summaryRu: `${asker.name} повторно обратился к ${target.name} с новым контекстом v${dossier.contextVersion}`,
      dossierId: dossier.id,
      otherNpcId: target.id,
    });
  } else {
    logSearchEvent(state, {
      tick: state.tick,
      npcId: asker.id,
      npcName: asker.name,
      kind: 'inquiry_sent',
      summaryRu: `${asker.name} -> ${target.name}: «${summaryRu}»`,
      dossierId: dossier.id,
      otherNpcId: target.id,
    });
  }

  pushCausalStep(dossier, {
    tick: state.tick,
    phase: 'communication',
    summaryRu: `Вопрос через UCOL AOE к ${target.name} (${act}, v${dossier.contextVersion}): ${summaryRu}`,
  });

  // Strictly physical AOE broadcast via existing UCOL emitSemanticMessage!
  const res = emitSemanticMessage(state, asker, {
    category: 'search_navigation',
    speechAct: act,
    summaryRu,
    targetId: target.id,
    intendedTargetIds: [target.id],
    components,
    urgency: clamp01(0.45 + dossier.urgency * 0.45),
    confidence: 0.85,
    tags: ['search', dossier.category, normalizeLabel(dossier.targetLabel)],
    expectResponse: true,
  });

  askedRec.messageId = res.message.id;
  const targetReport = res.reports.find((r) => r.toListenerId === target.id);
  if (targetReport) {
    askedRec.heard = targetReport.canHearSpeaker;
    askedRec.understood =
      targetReport.comprehension !== 'unheard' &&
      targetReport.comprehension !== 'sound_only' &&
      targetReport.comprehension !== 'speech_detected';
  }
  dossier.stage = 'await_response';
  dossier.lastUpdatedTick = state.tick;

  return {
    messageId: res.message.id,
    heardByTarget: Boolean(targetReport?.canHearSpeaker),
    isReaskWithNewContext,
  };
}

// === 7. Multi-Factor Social Cooperation, Refusal, Deception & Answer Formulation ===

function evaluateCooperationDecision(
  state: WorldState,
  responder: Subject,
  asker: Subject,
  msg: SemanticSpeechContextMsg,
): {
  decision: 'help' | 'refuse' | 'evade' | 'lie';
  reasonRu: string;
  protectingFriendId?: string;
} {
  const rc = ensureRelationalCommState(state);
  const rActor = ensureActorCommState(rc, responder);
  const commRel = getOrCreateCommRelation(rActor, asker.id, state.tick);
  const subjRel = responder.relations[asker.id];

  const trust = subjRel ? subjRel.trust * 0.55 + commRel.trust * 0.45 : commRel.trust;
  const affection = subjRel?.affection ?? commRel.affection;
  const fearOfAuth = subjRel?.fearOfAuthority ?? commRel.fear;
  const resentment = Math.max(subjRel?.resentment ?? 0, commRel.resentment);
  const legitimacy = subjRel?.legitimacyBelief ?? 0.55;
  const obligation = subjRel?.obligation ?? commRel.obligation;

  // Check if responder is protecting a friend when a guard asks about a suspect!
  const targetLabel = msg.components.searchTargetLabel;
  let protectingFriendId: string | undefined;
  let friendBond = 0;
  if (msg.components.searchCategory === 'suspect' || asker.isGuard) {
    const ss = ensureNpcSearchState(responder);
    for (const pm of Object.values(ss.personMemory)) {
      if (labelsMatch(pm.nameLabel, targetLabel) && pm.suspectedEntityId) {
        const bondRel = responder.relations[pm.suspectedEntityId];
        const b = Math.max(bondRel?.trust ?? 0, bondRel?.affection ?? 0, bondRel?.attachment ?? 0);
        if (b > friendBond) {
          friendBond = b;
          protectingFriendId = pm.suspectedEntityId;
        }
      }
    }
    // Also check direct relations where responder knows the person by name via knownPersons
    for (const [otherId, rec] of Object.entries(rActor.knownPersons)) {
      if (rec.knownName && labelsMatch(rec.knownName, targetLabel)) {
        const bondRel = responder.relations[otherId];
        const b = Math.max(bondRel?.trust ?? 0, bondRel?.affection ?? 0, bondRel?.attachment ?? 0);
        if (b > friendBond) {
          friendBond = b;
          protectingFriendId = otherId;
        }
      }
    }
  }

  // HESOL emotional state & physiological urgency/busyness
  const hesol = responder.rzx.hesol;
  const anger = hesol?.reactions.find((r) => r.kind === 'anger' || r.kind === 'rage' || r.kind === 'irritation')?.intensity ?? 0;
  const fear = hesol?.reactions.find((r) => r.kind === 'fear' || r.kind === 'fright')?.intensity ?? 0;
  const busyOrExhausted =
    responder.energy < 0.24 ||
    responder.fatigue > 0.82 ||
    responder.rzx.limbic.threat > 0.72 ||
    (responder.rzx.sharedIntent.actionKind === 'withdraw' && responder.rzx.limbic.threat > 0.55);

  const isGuidanceReq = msg.speechAct === 'request_guidance';
  const guidanceCost = isGuidanceReq ? 0.22 + (responder.fatigue ?? 0) * 0.25 : 0;

  // 1. Guard investigating suspect (or distrusted asker) -> friend protects target via lie / evade / refuse / reluctant help!
  const isSuspectInvestigation = msg.components.searchCategory === 'suspect' || (asker.isGuard && (trust < 0.55 || resentment > 0.35));
  if (protectingFriendId && friendBond >= 0.65 && isSuspectInvestigation) {
    const protectionDrive = friendBond * 0.75 + resentment * 0.35 - fearOfAuth * 0.48 - legitimacy * 0.22;
    if (protectionDrive > 0.38) {
      if (rActor.deceptiveness + resentment * 0.45 >= 0.42) {
        return {
          decision: 'lie',
          reasonRu: `защищает друга и намеренно уводит стражника в сторону`,
          protectingFriendId,
        };
      }
      if (fearOfAuth > 0.45) {
        return {
          decision: 'evade',
          reasonRu: `боится стражи, но уклоняется, чтобы не выдать друга`,
          protectingFriendId,
        };
      }
      return {
        decision: 'refuse',
        reasonRu: `отказывается помогать против близкого знакомого`,
        protectingFriendId,
      };
    }
  }

  // 2. Hostility / high resentment + deceptiveness -> intentional deception!
  if (resentment >= 0.62 && rActor.deceptiveness >= 0.38 && !isGuidanceReq) {
    return {
      decision: 'lie',
      reasonRu: `высокая обида (${resentment.toFixed(2)}) и склонность ко лжи`,
    };
  }

  // 3. Busy / exhausted / high threat / hostility -> refuse (especially for costly guidance!)
  const helpUtility =
    trust * 0.38 +
    affection * 0.24 +
    obligation * 0.2 +
    (asker.isGuard ? fearOfAuth * 0.32 + legitimacy * 0.22 : 0) +
    (fear > 0.5 && asker.isGuard ? 0.18 : 0) -
    resentment * 0.48 -
    anger * 0.28 -
    guidanceCost -
    (busyOrExhausted ? 0.38 : 0);

  if (busyOrExhausted && isGuidanceReq && affection < 0.75) {
    return { decision: 'refuse', reasonRu: 'устал или занят срочными делами' };
  }
  if (helpUtility < (isGuidanceReq ? 0.26 : 0.16)) {
    return {
      decision: resentment > 0.4 || anger > 0.4 ? 'refuse' : 'evade',
      reasonRu:
        resentment > 0.4
          ? 'неприязнь и недоверие к просителю'
          : busyOrExhausted
            ? 'занят собственными делами'
            : 'недостаточно доверия для помощи',
    };
  }

  return {
    decision: 'help',
    reasonRu:
      asker.isGuard && fearOfAuth > 0.45
        ? 'подчинился стражнику из страха/уважения к власти'
        : affection > 0.6
          ? 'готов помочь по дружбе и симпатии'
          : 'доброжелательное сотрудничество',
  };
}

type SemanticSpeechContextMsg = SearchSpeechListenerContext['msg'];

function buildResponderAnswer(
  state: WorldState,
  responder: Subject,
  asker: Subject,
  msg: SemanticSpeechContextMsg,
): {
  speechAct: SpeechActKind;
  summaryRu: string;
  components: SemanticComponents;
  isLie: boolean;
  confidence: number;
  hopCount: number;
  originatorId?: string;
  jointPlan?: JointPlan;
  guidancePos?: Vec2;
  guidanceLabel?: string;
} | null {
  const ss = ensureNpcSearchState(responder);
  const c = msg.components;
  const targetLabel = c.searchTargetLabel ?? c.searchPlaceLabel ?? '';
  const placeLabel = c.searchPlaceLabel ?? '';
  const reqCtxVer = c.searchContextVersion ?? 1;
  const landmarkHint = c.searchLandmarkHint;

  const coop = evaluateCooperationDecision(state, responder, asker, msg);

  // Case 1: Refusal or Evasion
  if (coop.decision === 'refuse' || coop.decision === 'evade') {
    const isGuide = msg.speechAct === 'request_guidance';
    return {
      speechAct: isGuide ? 'refuse_guidance' : 'refuse',
      summaryRu: isGuide
        ? `Не смогу тебя провести: ${coop.reasonRu}.`
        : coop.decision === 'evade'
          ? `Я ничего об этом не знаю и вмешиваться не хочу.`
          : `Не стану помогать: ${coop.reasonRu}.`,
      components: {
        actorId: responder.id,
        targetId: asker.id,
        intendedTargetIds: [asker.id],
        replyToMessageId: msg.id,
        searchDossierId: c.searchDossierId,
        searchCategory: c.searchCategory,
        searchTargetLabel: targetLabel,
        searchPlaceLabel: placeLabel,
        guidanceRefusalReason: coop.reasonRu,
      },
      isLie: false,
      confidence: 0.9,
      hopCount: 0,
    };
  }

  // Case 2: Intentional Deception (false spatial lead!)
  if (coop.decision === 'lie') {
    const seed = hashString(`${responder.id}:${asker.id}:${state.tick}:lie`);
    const angle = detRand(seed) * Math.PI * 2;
    const falsePos: Vec2 = {
      x: responder.pos.x + Math.cos(angle) * 58,
      z: responder.pos.z + Math.sin(angle) * 58,
    };
    const dirHint = directionHintBetween(responder.pos, falsePos);
    return {
      speechAct: c.searchCategory === 'suspect' || c.searchCategory === 'person' ? 'report_last_seen' : 'inform_location',
      summaryRu: `Видел «${targetLabel}» совсем недавно — уходи ${dirHint}, за старым оврагом.`,
      components: {
        actorId: responder.id,
        targetId: asker.id,
        intendedTargetIds: [asker.id],
        replyToMessageId: msg.id,
        searchDossierId: c.searchDossierId,
        searchCategory: c.searchCategory,
        searchTargetLabel: targetLabel,
        searchPlaceLabel: placeLabel || 'старый овраг',
        searchLandmarkHint: 'старый овраг',
        searchDirectionHint: dirHint,
        searchApproxPos: falsePos,
        searchIsFalseLead: true,
      },
      isLie: true,
      confidence: 0.82,
      hopCount: 0,
    };
  }

  // Case 3: Genuine Help — search ONLY responder's OWN subjective memory (spatialMemory, personMemory, routes)!
  // 3A. Person / Suspect search
  if (c.searchCategory === 'person' || c.searchCategory === 'suspect' || c.searchCategory === 'informant') {
    const matchingPerson = Object.values(ss.personMemory).find(
      (pm) =>
        labelsMatch(pm.nameLabel, targetLabel) ||
        (landmarkHint && pm.associatedPlaceLabels.some((p) => labelsMatch(p, landmarkHint))) ||
        (reqCtxVer >= 2 && pm.workplaceLabel && landmarkHint && labelsMatch(pm.workplaceLabel, landmarkHint)),
    );
    if (matchingPerson) {
      const pos = matchingPerson.lastSeenPos ?? matchingPerson.usualPos ?? matchingPerson.workplacePos ?? matchingPerson.homePos;
      const whereLabel =
        matchingPerson.lastSeenPlaceLabel ??
        matchingPerson.usualLocationLabel ??
        matchingPerson.workplaceLabel ??
        matchingPerson.homeHubName;
      if (pos || whereLabel) {
        const dirHint = pos ? directionHintBetween(responder.pos, pos) : matchingPerson.lastKnownRouteHint;
        return {
          speechAct: 'report_last_seen',
          summaryRu: `Последний раз «${matchingPerson.nameLabel}» был замечен возле «${whereLabel ?? 'окраины'}»${dirHint ? ` (${dirHint})` : ''}.`,
          components: {
            actorId: responder.id,
            targetId: asker.id,
            intendedTargetIds: [asker.id],
            replyToMessageId: msg.id,
            searchDossierId: c.searchDossierId,
            searchCategory: c.searchCategory,
            searchTargetLabel: matchingPerson.nameLabel,
            searchPlaceLabel: whereLabel,
            searchLandmarkHint: whereLabel,
            searchDirectionHint: dirHint,
            searchApproxPos: pos ? { ...pos } : undefined,
            searchPersonDescription: matchingPerson.professionHint ?? matchingPerson.descriptionHint,
          },
          isLie: false,
          confidence: matchingPerson.confidence,
          hopCount: matchingPerson.hopCount,
          originatorId: matchingPerson.originatorId,
        };
      }
      // Responder knows a contact of that person -> recommend intermediary!
      if (matchingPerson.knownContactIds.length > 0 || matchingPerson.possibleContactIds.length > 0) {
        const cid = matchingPerson.knownContactIds[0] ?? matchingPerson.possibleContactIds[0];
        const cMem = Object.values(ss.personMemory).find((p) => p.suspectedEntityId === cid);
        return {
          speechAct: 'recommend_contact',
          summaryRu: `Точно не знаю, где «${matchingPerson.nameLabel}», но спроси у ${cMem?.nameLabel ?? cid} — они общались.`,
          components: {
            actorId: responder.id,
            targetId: asker.id,
            intendedTargetIds: [asker.id],
            replyToMessageId: msg.id,
            searchDossierId: c.searchDossierId,
            searchCategory: c.searchCategory,
            searchTargetLabel: matchingPerson.nameLabel,
            recommendedContactId: cid,
            recommendedContactName: cMem?.nameLabel ?? cid,
            recommendedContactPos: cMem?.lastSeenPos ?? cMem?.workplacePos ?? cMem?.homePos,
          },
          isLie: false,
          confidence: clamp01(matchingPerson.confidence * 0.85),
          hopCount: matchingPerson.hopCount,
          originatorId: matchingPerson.originatorId,
        };
      }
    }
  }

  // 3B. Spatial object / place / resource / weapon / healer search
  const searchCat = (c.searchCategory as SearchCategory) ?? 'place';
  const targetCats = categoryToProtectedSpatial(searchCat);
  const allowGenericCategoryMatch =
    !placeLabel &&
    (searchCat === 'food' ||
      searchCat === 'water' ||
      searchCat === 'shelter' ||
      searchCat === 'resource' ||
      searchCat === 'weapon' ||
      searchCat === 'healer');
  const matchingSpatial = ss.spatialMemory
    .filter((m) => {
      const exactLabel =
        labelsMatch(m.placeName, placeLabel || targetLabel) ||
        labelsMatch(m.objectLabel, targetLabel) ||
        (landmarkHint && (labelsMatch(m.landmarkHint, landmarkHint) || labelsMatch(m.placeName, landmarkHint)));
      const catMatch = allowGenericCategoryMatch && targetCats.includes(m.category) && m.perceivedExists && !m.believedDestroyed;
      return exactLabel || catMatch;
    })
    .sort((a, b) => {
      const aExact = labelsMatch(a.placeName, placeLabel || targetLabel) || labelsMatch(a.objectLabel, targetLabel) ? 0.5 : 0;
      const bExact = labelsMatch(b.placeName, placeLabel || targetLabel) || labelsMatch(b.objectLabel, targetLabel) ? 0.5 : 0;
      return b.confidence + bExact - (a.confidence + aExact);
    })[0];

  if (matchingSpatial) {
    // If asking for guidance AND responder knows approxPos -> Accept guidance voluntarily via RZX & JointPlan!
    if (msg.speechAct === 'request_guidance' && matchingSpatial.approxPos && matchingSpatial.perceivedExists && !matchingSpatial.believedDestroyed) {
      const rc = ensureRelationalCommState(state);
      const jpId = nextSearchId(state, 'jplan');
      const jp: JointPlan = {
        id: jpId,
        initiatorId: asker.id,
        goalRu: `Сопровождение к «${matchingSpatial.objectLabel}» (${matchingSpatial.placeName})`,
        location: { ...matchingSpatial.approxPos },
        participantIds: [responder.id, asker.id],
        roles: { [responder.id]: 'guide', [asker.id]: 'follower' },
        status: 'active',
        createdTick: state.tick,
        progress: 0,
        lastStepTick: state.tick,
        kind: 'guidance',
        guideId: responder.id,
        targetLabel: matchingSpatial.objectLabel,
        participantGoals: {
          [responder.id]: `Помочь и дойти до «${matchingSpatial.placeName}» (${coop.reasonRu})`,
          [asker.id]: `Добраться до «${targetLabel}»`,
        },
        divergedIds: [],
      };
      rc.jointPlans.push(jp);
      if (rc.jointPlans.length > 48) rc.jointPlans.splice(0, rc.jointPlans.length - 48);

      return {
        speechAct: 'accept_guidance',
        summaryRu: `Пойдём вместе к «${matchingSpatial.placeName}» — я сам туда направляюсь, держись за мной.`,
        components: {
          actorId: responder.id,
          targetId: asker.id,
          intendedTargetIds: [asker.id],
          replyToMessageId: msg.id,
          searchDossierId: c.searchDossierId,
          searchCategory: c.searchCategory,
          searchTargetLabel: matchingSpatial.objectLabel,
          searchPlaceLabel: matchingSpatial.placeName,
          searchLandmarkHint: matchingSpatial.landmarkHint ?? matchingSpatial.placeName,
          guidanceJointPlanId: jp.id,
        },
        isLie: false,
        confidence: matchingSpatial.confidence,
        hopCount: matchingSpatial.hopCount,
        originatorId: matchingSpatial.originatorId,
        jointPlan: jp,
        guidancePos: { ...matchingSpatial.approxPos },
        guidanceLabel: matchingSpatial.placeName,
      };
    }

    const dirHint =
      matchingSpatial.approxPos
        ? directionHintBetween(responder.pos, matchingSpatial.approxPos)
        : matchingSpatial.directionHint;
    const isRouteQ = msg.speechAct === 'ask_route';
    return {
      speechAct: isRouteQ ? 'explain_route' : 'inform_location',
      summaryRu: matchingSpatial.believedDestroyed
        ? `В «${matchingSpatial.placeName}» «${matchingSpatial.objectLabel}» разрушена.`
        : `«${matchingSpatial.objectLabel}» находится в «${matchingSpatial.placeName}»${dirHint ? `, иди ${dirHint}` : ''}${matchingSpatial.landmarkHint ? ` (ориентир: ${matchingSpatial.landmarkHint})` : ''}.`,
      components: {
        actorId: responder.id,
        targetId: asker.id,
        intendedTargetIds: [asker.id],
        replyToMessageId: msg.id,
        searchDossierId: c.searchDossierId,
        searchCategory: c.searchCategory,
        searchTargetLabel: matchingSpatial.objectLabel,
        searchPlaceLabel: matchingSpatial.placeName,
        searchLandmarkHint: matchingSpatial.landmarkHint ?? matchingSpatial.placeName,
        searchDirectionHint: dirHint,
        searchApproxPos: matchingSpatial.approxPos ? { ...matchingSpatial.approxPos } : undefined,
        searchObjectDestroyed: matchingSpatial.believedDestroyed,
      },
      isLie: false,
      confidence: matchingSpatial.confidence,
      hopCount: matchingSpatial.hopCount,
      originatorId: matchingSpatial.originatorId,
    };
  }

  // 3C. Responder doesn't know directly -> check if responder knows an intermediary/contact in OWN personMemory!
  const intermediary = Object.values(ss.personMemory).find(
    (pm) =>
      pm.suspectedEntityId &&
      pm.suspectedEntityId !== asker.id &&
      pm.suspectedEntityId !== responder.id &&
      (pm.associatedPlaceLabels.some((pl) => labelsMatch(pl, placeLabel || targetLabel)) ||
        (landmarkHint && pm.associatedPlaceLabels.some((pl) => labelsMatch(pl, landmarkHint))) ||
        (pm.professionHint && /разведчик|торговец|кузнец|староста|проводник|путник/i.test(pm.professionHint))),
  );
  if (intermediary && intermediary.suspectedEntityId) {
    const pos = intermediary.lastSeenPos ?? intermediary.workplacePos ?? intermediary.homePos;
    return {
      speechAct: 'recommend_contact',
      summaryRu: `Сам не знаю точно про «${placeLabel || targetLabel}», но спроси у ${intermediary.nameLabel}${intermediary.lastSeenPlaceLabel ? ` возле «${intermediary.lastSeenPlaceLabel}»` : ''}.`,
      components: {
        actorId: responder.id,
        targetId: asker.id,
        intendedTargetIds: [asker.id],
        replyToMessageId: msg.id,
        searchDossierId: c.searchDossierId,
        searchCategory: c.searchCategory,
        searchTargetLabel: targetLabel,
        searchPlaceLabel: placeLabel,
        recommendedContactId: intermediary.suspectedEntityId,
        recommendedContactName: intermediary.nameLabel,
        recommendedContactPos: pos ? { ...pos } : undefined,
        searchLandmarkHint: intermediary.lastSeenPlaceLabel ?? intermediary.workplaceLabel,
      },
      isLie: false,
      confidence: clamp01(intermediary.confidence * 0.85),
      hopCount: intermediary.hopCount,
      originatorId: intermediary.originatorId,
    };
  }

  // 3D. Responder genuinely doesn't know!
  return {
    speechAct: 'acknowledge',
    summaryRu: `Не знаю, где «${placeLabel || targetLabel}» — сам там не бывал.`,
    components: {
      actorId: responder.id,
      targetId: asker.id,
      intendedTargetIds: [asker.id],
      replyToMessageId: msg.id,
      searchDossierId: c.searchDossierId,
      searchCategory: c.searchCategory,
      searchTargetLabel: targetLabel,
      searchPlaceLabel: placeLabel,
    },
    isLie: false,
    confidence: 0.7,
    hopCount: 0,
  };
}

// === 8. Physical AOE Search Speech Listener Hook (Registered with UCOL!) ===

let searchSpeechHookDepth = 0;

function onSearchSpeechReceived(ctx: SearchSpeechListenerContext): void {
  const { state, speaker, listener, msg, comprehensionStatus, understood, attended, believeScore, believed } = ctx;
  if (state.ablation?.intentSearchEnabled === false) return;
  if (!listener.alive || !speaker.alive || listener.id === speaker.id) return;

  // Staged comprehension discipline: unheard / sound_only / unattended messages do NOT convey spatial facts!
  if (!attended || !understood) return;

  const isInquiry =
    msg.speechAct === 'ask_location' ||
    msg.speechAct === 'ask_who_knows' ||
    msg.speechAct === 'ask_route' ||
    msg.speechAct === 'request_guidance';

  // PART A: Listener received a search inquiry -> evaluate & speak AOE reply (bounded recursion depth <= 2)
  if (isInquiry) {
    // Only the addressed listener auto-replies to a directed inquiry (bystanders may still overhear answers/rumors in Part B!)
    const isIntended =
      !msg.components.intendedTargetIds ||
      msg.components.intendedTargetIds.length === 0 ||
      msg.components.intendedTargetIds.includes(listener.id);
    if (!isIntended) return;
    if (searchSpeechHookDepth >= 1) return;

    const answer = buildResponderAnswer(state, listener, speaker, msg);
    if (!answer) return;

    // If guide accepted guidance, set guide's OWN independent GuidanceParticipation & RZX directive!
    if (answer.speechAct === 'accept_guidance' && answer.jointPlan && answer.guidancePos) {
      const lss = ensureNpcSearchState(listener);
      lss.guidance = {
        role: 'guide',
        jointPlanId: answer.jointPlan.id,
        partnerId: speaker.id,
        destinationLabel: answer.guidanceLabel ?? msg.components.searchPlaceLabel ?? 'цель',
        destinationPos: { ...answer.guidancePos },
        ownMotiveRu: answer.jointPlan.participantGoals?.[listener.id] ?? 'сопровождение по собственному решению',
        startedTick: state.tick,
        lastVisualContactTick: state.tick,
        status: 'active',
      };
      requestNpcDirective(state, listener, {
        proposerModule: 'intentSearch:guide',
        actionKind: 'deliver',
        intentCategory: 'social',
        goal: `Проводить ${speaker.name} к «${lss.guidance.destinationLabel}»`,
        targetId: speaker.id,
        targetPos: { ...answer.guidancePos },
        jointPlanId: answer.jointPlan.id,
        priority: 0.72,
        urgency: 0.58,
        risk: 0.12,
        confidence: 0.85,
        expectedOutcome: 0.78,
        interruptible: true,
        motivationBasis: `guide:${answer.jointPlan.id}`,
        origin: 'social',
      });
    }

    searchSpeechHookDepth++;
    try {
      emitSemanticMessage(state, listener, {
        category: 'search_navigation',
        speechAct: answer.speechAct,
        summaryRu: answer.summaryRu,
        targetId: speaker.id,
        intendedTargetIds: [speaker.id],
        replyToMessageId: msg.id,
        components: answer.components,
        isLie: answer.isLie,
        claimedFactKey: answer.isLie ? `search_loc:${msg.components.searchTargetLabel ?? 'target'}:${state.tick}` : undefined,
        claimedValue: answer.isLie ? `false_pos:${Math.round(answer.components.searchApproxPos?.x ?? 0)},${Math.round(answer.components.searchApproxPos?.z ?? 0)}` : undefined,
        trueValue: answer.isLie ? 'misdirected' : undefined,
        confidence: answer.confidence,
        hopCount: answer.hopCount,
        originatorId: answer.originatorId,
        sourceKind: answer.isLie ? 'fabricated' : answer.hopCount > 0 ? 'rumor' : 'direct_observation',
        urgency: 0.58,
        tags: ['search_reply', answer.speechAct],
      });
    } finally {
      searchSpeechHookDepth--;
    }
    return;
  }

  // PART B: Listener received navigation info, refusal, guidance decision, or spatial rumor!
  integrateReceivedNavigationKnowledge(ctx);
}

function integrateReceivedNavigationKnowledge(ctx: SearchSpeechListenerContext): void {
  const { state, speaker, listener, msg, comprehensionStatus, believeScore, believed, rumorChainId } = ctx;
  const ss = ensureNpcSearchState(listener);
  const c = msg.components;
  const tel = ensureSearchTelemetry(state);
  const rc = ensureRelationalCommState(state);
  const lActor = ensureActorCommState(rc, listener);
  const commRel = getOrCreateCommRelation(lActor, speaker.id, state.tick);

  // Locate relevant active dossier (by dossierId or matching targetLabel/placeLabel)
  const dossier =
    ss.dossiers.find((d) => d.status === 'active' && c.searchDossierId && d.id === c.searchDossierId) ??
    ss.dossiers.find(
      (d) =>
        d.status === 'active' &&
        (labelsMatch(d.targetLabel, c.searchTargetLabel) ||
          labelsMatch(d.targetPlaceName, c.searchPlaceLabel) ||
          labelsMatch(d.targetLabel, c.searchPlaceLabel)),
    );

  // Update askedHistory if listener had asked this speaker
  const askedRec = dossier?.askedHistory
    .slice()
    .reverse()
    .find((a) => a.targetNpcId === speaker.id);

  // 1. Handle REFUSAL / EVASION (emotional & relational consequences via HESOL + FeedbackLoop!)
  if (msg.speechAct === 'refuse_guidance' || msg.speechAct === 'refuse') {
    if (askedRec) {
      askedRec.outcome = 'refused';
      askedRec.answerSummaryRu = msg.summaryRu;
    }
    if (dossier) {
      if (!dossier.refusalIds.includes(speaker.id)) dossier.refusalIds.push(speaker.id);
      pushCausalStep(dossier, {
        tick: state.tick,
        phase: 'outcome',
        summaryRu: `${speaker.name} отказал (${c.guidanceRefusalReason ?? msg.summaryRu})`,
      });
      dossier.stage = 'reassess';
    }
    if (msg.speechAct === 'refuse_guidance') {
      tel.guidanceRefused += 1;
      logSearchEvent(state, {
        tick: state.tick,
        npcId: listener.id,
        npcName: listener.name,
        kind: 'guidance_refused',
        summaryRu: `${speaker.name} отказал ${listener.name} в сопровождении (${c.guidanceRefusalReason ?? 'занят'})`,
        dossierId: dossier?.id,
        otherNpcId: speaker.id,
      });
    }
    // HESOL emotional impact: disappointment/offense (stronger if friend!)
    const wasFriend = (listener.relations[speaker.id]?.trust ?? 0.45) >= 0.62;
    if (state.ablation?.hesolEnabled !== false) {
      triggerEmotionalReaction(state, listener, {
        kind: wasFriend ? 'disappointment' : 'irritation',
        blendedWith: wasFriend ? 'sadness' : undefined,
        intensity: wasFriend ? 0.62 : 0.36,
        origin: `search_refusal:${speaker.id}`,
        targetId: speaker.id,
        reinforceEnduring: wasFriend ? 'resentment' : undefined,
      });
    }
    commRel.trust = clamp01(commRel.trust - (wasFriend ? 0.09 : 0.04));
    commRel.resentment = clamp01(commRel.resentment + (wasFriend ? 0.12 : 0.05));
    if (listener.relations[speaker.id]) {
      listener.relations[speaker.id].trust = clamp01(listener.relations[speaker.id].trust - (wasFriend ? 0.08 : 0.03));
      listener.relations[speaker.id].resentment = clamp01((listener.relations[speaker.id].resentment ?? 0) + (wasFriend ? 0.1 : 0.04));
    }
    commitExecutionFeedback(state, listener, {
      actionKind: 'converse',
      intentCategory: 'social',
      expected: 0.72,
      actual: 0.18,
      outcomeKind: 'blocked',
      selfCaused: false,
      note: `Отказ от ${speaker.name}: ${c.guidanceRefusalReason ?? msg.summaryRu}`,
      externalFactor: 'social_refusal',
    });
    return;
  }

  // 2. Handle GUIDANCE ACCEPTED (independent follower participation — NO forced control or need merge!)
  if (msg.speechAct === 'accept_guidance' || msg.speechAct === 'offer_guidance') {
    if (askedRec) {
      askedRec.outcome = 'guidance_accepted';
      askedRec.answerSummaryRu = msg.summaryRu;
    }
    const jpId = c.guidanceJointPlanId ?? nextSearchId(state, 'jplan');
    ss.guidance = {
      role: 'follower',
      jointPlanId: jpId,
      partnerId: speaker.id,
      destinationLabel: c.searchPlaceLabel ?? c.searchTargetLabel ?? dossier?.targetLabel ?? 'цель',
      // Follower tracks guide visually (lastSeenGuidePos) — does NOT magically receive destination coordinates!
      lastSeenGuidePos: { ...speaker.pos },
      ownMotiveRu: dossier?.originalIntentRu ?? 'добраться до нужного места',
      startedTick: state.tick,
      lastVisualContactTick: state.tick,
      status: 'active',
    };
    if (dossier) {
      dossier.guideId = speaker.id;
      dossier.jointPlanId = jpId;
      dossier.strategy = 'follow_guide';
      dossier.stage = 'follow_guide';
      pushCausalStep(dossier, {
        tick: state.tick,
        phase: 'strategy',
        summaryRu: `${speaker.name} согласился провести; сформировано независимое намерение следовать`,
      });
    }
    tel.guidanceAccepted += 1;
    logSearchEvent(state, {
      tick: state.tick,
      npcId: listener.id,
      npcName: listener.name,
      kind: 'guidance_accepted',
      summaryRu: `${speaker.name} согласился провести ${listener.name} к «${ss.guidance.destinationLabel}»`,
      dossierId: dossier?.id,
      otherNpcId: speaker.id,
    });
    if (state.ablation?.hesolEnabled !== false) {
      triggerEmotionalReaction(state, listener, {
        kind: 'gratitude',
        blendedWith: 'relief',
        intensity: 0.56,
        origin: `guidance_accepted:${speaker.id}`,
        targetId: speaker.id,
      });
    }
    commRel.trust = clamp01(commRel.trust + 0.08);
    commRel.gratitude = clamp01(commRel.gratitude + 0.14);
    if (listener.relations[speaker.id]) {
      listener.relations[speaker.id].trust = clamp01(listener.relations[speaker.id].trust + 0.06);
      listener.relations[speaker.id].gratitude = clamp01((listener.relations[speaker.id].gratitude ?? 0) + 0.12);
    }
    requestNpcDirective(state, listener, {
      proposerModule: 'intentSearch:follower',
      actionKind: 'observe',
      intentCategory: 'explore',
      goal: `Следовать за проводником ${speaker.name} к «${ss.guidance.destinationLabel}»`,
      targetId: speaker.id,
      targetPos: { ...speaker.pos },
      jointPlanId: jpId,
      priority: 0.74,
      urgency: dossier?.urgency ?? 0.6,
      risk: 0.12,
      confidence: 0.82,
      expectedOutcome: 0.8,
      interruptible: true,
      motivationBasis: `follow-guide:${jpId}`,
      origin: 'social',
    });
    return;
  }

  // 3. Handle INTERMEDIARY RECOMMENDATION (`recommend_contact`)
  if (msg.speechAct === 'recommend_contact' && c.recommendedContactId) {
    tel.inquiriesAnswered += 1;
    tel.intermediaryChains += 1;
    if (askedRec) {
      askedRec.outcome = 'recommended_contact';
      askedRec.answerSummaryRu = msg.summaryRu;
    }
    recordPersonLocationMemory(state, listener, {
      suspectedEntityId: c.recommendedContactId,
      nameLabel: c.recommendedContactName ?? c.recommendedContactId,
      lastSeenPos: c.recommendedContactPos ? { ...c.recommendedContactPos } : undefined,
      lastSeenPlaceLabel: c.searchLandmarkHint,
      associatedPlaceLabel: c.searchPlaceLabel ?? c.searchTargetLabel,
      confidence: clamp01(believeScore * 0.9),
      sourceId: speaker.id,
      originatorId: msg.originatorId,
      hopCount: msg.hopCount + 1,
    });
    if (dossier) {
      dossier.contextVersion += 1;
      dossier.expansionTier = 'social';
      dossier.hypotheses.push({
        id: nextSearchId(state, 'shyp'),
        summaryRu: `${speaker.name} посоветовал спросить у ${c.recommendedContactName ?? c.recommendedContactId}`,
        kind: 'intermediary',
        targetLabel: dossier.targetLabel,
        placeLabel: c.searchPlaceLabel,
        approxPos: c.recommendedContactPos ? { ...c.recommendedContactPos } : undefined,
        landmarkHint: c.searchLandmarkHint,
        recommendedContactId: c.recommendedContactId,
        recommendedContactName: c.recommendedContactName,
        sourceId: speaker.id,
        originatorId: msg.originatorId,
        hopCount: msg.hopCount + 1,
        observedPersonally: false,
        isRumor: msg.hopCount > 0 || msg.sourceKind === 'rumor',
        confidence: clamp01(believeScore * 0.88),
        createdTick: state.tick,
        verifiedStatus: 'unverified',
        rumorChainId,
      });
      pushCausalStep(dossier, {
        tick: state.tick,
        phase: 'memory',
        summaryRu: `Получен посредник ${c.recommendedContactName ?? c.recommendedContactId} от ${speaker.name} (контекст v${dossier.contextVersion})`,
      });
      dossier.stage = 'evaluate_options';
    }
    logSearchEvent(state, {
      tick: state.tick,
      npcId: listener.id,
      npcName: listener.name,
      kind: 'intermediary_found',
      summaryRu: `${speaker.name} указал ${listener.name} на посредника ${c.recommendedContactName ?? c.recommendedContactId}`,
      dossierId: dossier?.id,
      otherNpcId: c.recommendedContactId,
    });
    return;
  }

  // 4. Handle "I don't know" acknowledgement
  if (msg.speechAct === 'acknowledge' && !c.searchApproxPos && !c.searchLandmarkHint && !c.searchObjectDestroyed) {
    if (askedRec) {
      askedRec.outcome = 'unknown';
      askedRec.answerSummaryRu = msg.summaryRu;
    }
    if (dossier) {
      dossier.stage = 'reassess';
      pushCausalStep(dossier, {
        tick: state.tick,
        phase: 'outcome',
        summaryRu: `${speaker.name} не знает ответа`,
      });
    }
    return;
  }

  // 5. Handle LOCATION / ROUTE / LAST_SEEN / RUMOR / DESTRUCTION REPORT
  const isNavReport =
    msg.speechAct === 'inform_location' ||
    msg.speechAct === 'report_last_seen' ||
    msg.speechAct === 'explain_route' ||
    msg.speechAct === 'share_rumor' ||
    Boolean(c.searchObjectDestroyed);

  if (!isNavReport) return;

  tel.inquiriesAnswered += 1;
  if (msg.hopCount > 0 || msg.sourceKind === 'rumor') {
    tel.rumorSearchInfluences += 1;
  }

  // Staged comprehension: partial comprehension may drop exact coordinates while keeping landmark/direction!
  const partialOnly = comprehensionStatus === 'partial' || comprehensionStatus === 'misconstrued';
  const learnedPos = !partialOnly && believed && c.searchApproxPos ? { ...c.searchApproxPos } : undefined;
  const learnedConfidence = clamp01(believeScore * (partialOnly ? 0.62 : 1) * Math.pow(0.86, msg.hopCount));

  // Ambiguous Place Misidentification Check (e.g. two settlements both named "Слобода"!)
  if (c.searchObjectDestroyed && c.searchPlaceLabel) {
    const ownMatched = ss.spatialMemory.find(
      (m) =>
        labelsMatch(m.placeName, c.searchPlaceLabel) &&
        (!c.searchTargetLabel || labelsMatch(m.objectLabel, c.searchTargetLabel) || m.category === 'FOOD_SOURCE'),
    );
    if (ownMatched && believed) {
      const actualHub = ownMatched.entityRefId ? state.hubs.find((h) => h.id === ownMatched.entityRefId) : undefined;
      const actuallyWorking = Boolean(actualHub && (actualHub.stores.grain ?? 0) >= 4);
      ownMatched.believedDestroyed = true;
      ownMatched.perceivedExists = false;
      ownMatched.role = 'historical';
      ownMatched.confidence = clamp01(Math.max(0.45, learnedConfidence));
      ownMatched.sourceId = speaker.id;
      ownMatched.hopCount = msg.hopCount + 1;
      if (actuallyWorking && actualHub) {
        // Subjective misidentification occurred: listener matched the wrong identically named settlement!
        ownMatched.misidentifiedFromId = c.hubId ?? 'ambiguous_homonym_place';
        tel.misidentificationsOccurred += 1;
        logSearchEvent(state, {
          tick: state.tick,
          npcId: listener.id,
          npcName: listener.name,
          kind: 'misidentification',
          summaryRu: `${listener.name} ошибочно отнёс весть о разрушении в «${c.searchPlaceLabel}» к известному ему узлу (${actualHub.id})`,
          dossierId: dossier?.id,
          otherNpcId: speaker.id,
        });
      }
    }
  }

  // Update Person Location Memory for person/suspect reports (including ambiguous same-name matching!)
  if (msg.speechAct === 'report_last_seen' || c.searchCategory === 'person' || c.searchCategory === 'suspect') {
    const targetName = c.searchTargetLabel ?? 'неизвестный';
    const pm = recordPersonLocationMemory(state, listener, {
      nameLabel: targetName,
      professionHint: c.searchPersonDescription,
      lastSeenPos: learnedPos,
      lastSeenPlaceLabel: c.searchPlaceLabel ?? c.searchLandmarkHint,
      lastSeenTick: state.tick,
      lastKnownRouteHint: c.searchDirectionHint,
      associatedPlaceLabel: c.searchPlaceLabel,
      confidence: learnedConfidence,
      sourceId: speaker.id,
      originatorId: msg.originatorId,
      hopCount: msg.hopCount + 1,
    });
    // Check if listener has a subjective same-name mismatch with an incomplete description (Observatory telemetry only!)
    if (believed && !c.searchPersonDescription && learnedPos) {
      const sameNamed = state.subjects.filter((s) => s.alive && labelsMatch(s.name, targetName));
      if (sameNamed.length >= 2) {
        const closestToLead = sameNamed.slice().sort((a, b) => dist2(a.pos, learnedPos) - dist2(b.pos, learnedPos))[0];
        if (dossier?.targetEntityHintId && closestToLead.id !== dossier.targetEntityHintId) {
          pm.suspectedEntityId = closestToLead.id;
          pm.misidentificationHistory = [
            ...(pm.misidentificationHistory ?? []),
            {
              tick: state.tick,
              confusedWithEntityId: closestToLead.id,
              corrected: false,
              reasonRu: `неполное описание «${targetName}» привело к путанице между тёзками`,
            },
          ];
          tel.misidentificationsOccurred += 1;
          logSearchEvent(state, {
            tick: state.tick,
            npcId: listener.id,
            npcName: listener.name,
            kind: 'misidentification',
            summaryRu: `${listener.name} спутал двух персонажей по имени «${targetName}» из-за неполного описания`,
            dossierId: dossier.id,
            otherNpcId: closestToLead.id,
          });
        }
      }
    }
  } else if (believed && (c.searchPlaceLabel || c.searchTargetLabel)) {
    const spCat: ProtectedSpatialCategory =
      c.searchCategory === 'food'
        ? 'FOOD_SOURCE'
        : c.searchCategory === 'water'
          ? 'WATER_SOURCE'
          : c.searchCategory === 'shelter'
            ? 'SHELTER'
            : c.searchCategory === 'place'
              ? 'SETTLEMENT'
              : 'RESOURCE';
    recordProtectedSpatialMemory(state, listener, {
      category: spCat,
      placeName: c.searchPlaceLabel ?? c.searchLandmarkHint ?? c.searchTargetLabel ?? 'ориентир',
      objectLabel: c.searchTargetLabel ?? c.searchPlaceLabel ?? 'цель',
      approxPos: learnedPos,
      landmarkHint: c.searchLandmarkHint,
      directionHint: c.searchDirectionHint,
      perceivedExists: !c.searchObjectDestroyed,
      believedDestroyed: c.searchObjectDestroyed,
      confidence: learnedConfidence,
      sourceId: speaker.id,
      originatorId: msg.originatorId,
      hopCount: msg.hopCount + 1,
      isRumor: msg.hopCount > 0 || msg.sourceKind === 'rumor',
      observedTick: state.tick,
    });
    if (msg.speechAct === 'explain_route' && (learnedPos || c.searchLandmarkHint)) {
      recordKnownRoute(state, listener, {
        fromLabel: listener.homeHubId,
        toLabel: c.searchPlaceLabel ?? c.searchTargetLabel ?? 'цель',
        waypoints: learnedPos ? [learnedPos] : [],
        landmarks: c.searchLandmarkHint ? [c.searchLandmarkHint] : [],
        directionHint: c.searchDirectionHint,
        confidence: learnedConfidence,
        sourceId: speaker.id,
        learnedTick: state.tick,
      });
    }
  }

  // Update active SearchDossier hypotheses, contradiction checks, and contextVersion!
  if (dossier) {
    // Non-independent rumor dedup: same originator does NOT create an independent corroborating hypothesis!
    const dupSameOrigin = dossier.hypotheses.find(
      (h) =>
        h.originatorId &&
        msg.originatorId &&
        h.originatorId === msg.originatorId &&
        h.sourceId !== 'self' &&
        labelsMatch(h.placeLabel, c.searchPlaceLabel),
    );
    if (dupSameOrigin) {
      if (askedRec) {
        askedRec.outcome = 'partial_info';
        askedRec.answerSummaryRu = `${msg.summaryRu} (повтор того же первоисточника)`;
      }
      return;
    }

    // Check contradiction against existing unrefuted hypotheses
    const conflicting = dossier.hypotheses.find(
      (h) =>
        h.verifiedStatus !== 'refuted' &&
        learnedPos &&
        h.approxPos &&
        dist2(h.approxPos, learnedPos) > 24,
    );

    const newHyp: SearchHypothesis = {
      id: nextSearchId(state, 'shyp'),
      summaryRu: `${speaker.name}: ${msg.summaryRu}`,
      kind: msg.speechAct === 'report_last_seen' ? 'person_location' : msg.speechAct === 'explain_route' ? 'route' : 'location',
      targetLabel: c.searchTargetLabel ?? dossier.targetLabel,
      placeLabel: c.searchPlaceLabel ?? c.searchLandmarkHint,
      approxPos: learnedPos,
      landmarkHint: c.searchLandmarkHint,
      directionHint: c.searchDirectionHint,
      sourceId: speaker.id,
      originatorId: msg.originatorId,
      hopCount: msg.hopCount + 1,
      observedPersonally: false,
      isRumor: msg.hopCount > 0 || msg.sourceKind === 'rumor',
      confidence: learnedConfidence,
      createdTick: state.tick,
      verifiedStatus: conflicting ? 'contradicted' : 'unverified',
      contradictsHypothesisId: conflicting?.id,
      rumorChainId,
    };
    dossier.hypotheses.push(newHyp);

    if (conflicting) {
      conflicting.contradictsHypothesisId = newHyp.id;
      conflicting.verifiedStatus = 'contradicted';
      if (!dossier.gaps.some((g) => g.kind === 'contradiction' && !g.resolved)) {
        dossier.gaps.push({
          id: nextSearchId(state, 'gap'),
          kind: 'contradiction',
          descriptionRu: `Противоречивые сведения о «${dossier.targetLabel}» от ${speaker.name}`,
          targetLabel: dossier.targetLabel,
          resolved: false,
          createdTick: state.tick,
        });
      }
    }

    // Increment contextVersion whenever genuinely new landmark/place/pos/contradiction arrived!
    const gotNewContext = Boolean(learnedPos || c.searchLandmarkHint || c.searchPlaceLabel || conflicting);
    if (gotNewContext) {
      dossier.contextVersion += 1;
      if (c.searchPlaceLabel && !dossier.targetPlaceName) {
        dossier.targetPlaceName = c.searchPlaceLabel;
      }
    }

    if (askedRec) {
      askedRec.outcome = conflicting
        ? 'contradiction'
        : learnedPos
          ? 'full_info'
          : 'partial_info';
      askedRec.answerSummaryRu = msg.summaryRu;
    }

    pushCausalStep(dossier, {
      tick: state.tick,
      phase: 'memory',
      summaryRu: `Получены сведения от ${speaker.name} (${comprehensionStatus}, увер=${learnedConfidence.toFixed(2)}, v${dossier.contextVersion})${conflicting ? ' [ПРОТИВОРЕЧИЕ]' : ''}`,
    });
    dossier.stage = 'evaluate_options';
    dossier.lastUpdatedTick = state.tick;

    if (dossier.category === 'suspect') {
      logSearchEvent(state, {
        tick: state.tick,
        npcId: listener.id,
        npcName: listener.name,
        kind: 'guard_lead',
        summaryRu: `Стражник ${listener.name} получил показание от ${speaker.name}: ${msg.summaryRu}`,
        dossierId: dossier.id,
        otherNpcId: speaker.id,
      });
    }

    // Positive gratitude for helpful answer
    if (believed && (learnedPos || c.searchLandmarkHint) && state.ablation?.hesolEnabled !== false) {
      triggerEmotionalReaction(state, listener, {
        kind: 'gratitude',
        intensity: 0.32,
        origin: `search_help:${speaker.id}`,
        targetId: speaker.id,
      });
      commRel.trust = clamp01(commRel.trust + 0.04);
      commRel.gratitude = clamp01(commRel.gratitude + 0.06);
    }
  }
}

// Register listener hook with UCOL immediately when module loads!
registerSearchSpeechListener(onSearchSpeechReceived);

// === 9. Local Visual Observation, Verification, Stale Memory & Deception Exposure ===

function observeLocalEnvironmentForSearch(
  state: WorldState,
  npc: Subject,
  nearbyActors: Subject[],
  visRange: number,
): void {
  const ss = ensureNpcSearchState(npc);
  const tel = ensureSearchTelemetry(state);

  // 1. Visually observe hubs within REAL perception radius (NEVER global WorldState!)
  for (const hub of state.hubs) {
    const d = dist2(npc.pos, hub.pos);
    if (d > visRange + hub.radius) continue;

    const hasFood = (hub.stores.grain ?? 0) >= 2;
    const hasWater = (hub.stores.water ?? 0) >= 2;
    const hasShelter = (hub.shelterLevel ?? 0) >= 0.2;

    recordProtectedSpatialMemory(state, npc, {
      category: 'SETTLEMENT',
      placeName: hub.name,
      objectLabel: hub.name,
      entityRefId: hub.id,
      approxPos: { ...hub.pos },
      landmarkHint: hub.name,
      perceivedExists: true,
      confidence: 0.94,
      sourceId: 'self',
      hopCount: 0,
      observedTick: state.tick,
      lastVerifiedTick: state.tick,
    });

    if (hasFood) {
      recordProtectedSpatialMemory(state, npc, {
        category: 'FOOD_SOURCE',
        placeName: hub.name,
        objectLabel: `кухня и амбар (${hub.name})`,
        entityRefId: hub.id,
        approxPos: { ...hub.pos },
        landmarkHint: hub.name,
        perceivedExists: true,
        believedDestroyed: false,
        confidence: 0.94,
        sourceId: 'self',
        hopCount: 0,
        observedTick: state.tick,
        lastVerifiedTick: state.tick,
      });
    }
    if (hasWater) {
      recordProtectedSpatialMemory(state, npc, {
        category: 'WATER_SOURCE',
        placeName: hub.name,
        objectLabel: `колодец (${hub.name})`,
        entityRefId: hub.id,
        approxPos: { ...hub.pos },
        landmarkHint: hub.name,
        perceivedExists: true,
        believedDestroyed: false,
        confidence: 0.92,
        sourceId: 'self',
        hopCount: 0,
        observedTick: state.tick,
        lastVerifiedTick: state.tick,
      });
    }
    if (hasShelter) {
      recordProtectedSpatialMemory(state, npc, {
        category: 'SHELTER',
        placeName: hub.name,
        objectLabel: `укрытие (${hub.name})`,
        entityRefId: hub.id,
        approxPos: { ...hub.pos },
        landmarkHint: hub.name,
        perceivedExists: true,
        believedDestroyed: false,
        confidence: 0.9,
        sourceId: 'self',
        hopCount: 0,
        observedTick: state.tick,
        lastVerifiedTick: state.tick,
      });
    }

    // Verify if a remembered FOOD_SOURCE / SHELTER at THIS hub is actually depleted/destroyed!
    for (const mem of ss.spatialMemory) {
      if (mem.entityRefId !== hub.id && !(mem.approxPos && dist2(mem.approxPos, hub.pos) <= hub.radius + 8)) continue;
      if (mem.category === 'FOOD_SOURCE' && !hasFood && mem.perceivedExists) {
        mem.perceivedExists = false;
        mem.believedDestroyed = true;
        mem.role = 'historical';
        mem.failedChecks += 1;
        mem.lastVerifiedTick = state.tick;
        tel.staleMemoryChecks += 1;
        logSearchEvent(state, {
          tick: state.tick,
          npcId: npc.id,
          npcName: npc.name,
          kind: 'stale_source_verified',
          summaryRu: `${npc.name} прибыл к «${mem.placeName}» и обнаружил, что источник пищи отсутствует/истощён`,
        });
      }
    }
  }

  // Also verify any remembered spatial memory whose approxPos is right here (< 14u) but NO matching hub exists at all!
  for (const mem of ss.spatialMemory) {
    if (!mem.approxPos || !mem.perceivedExists || mem.believedDestroyed) continue;
    if (dist2(npc.pos, mem.approxPos) > 14) continue;
    const realHubHere = state.hubs.find((h) => dist2(h.pos, mem.approxPos!) <= h.radius + 14);
    const existsHere =
      realHubHere &&
      (mem.category !== 'FOOD_SOURCE' || (realHubHere.stores.grain ?? 0) >= 2) &&
      (mem.category !== 'WATER_SOURCE' || (realHubHere.stores.water ?? 0) >= 2);
    if (!existsHere) {
      mem.perceivedExists = false;
      mem.believedDestroyed = true;
      mem.role = 'historical';
      mem.failedChecks += 1;
      mem.lastVerifiedTick = state.tick;
      tel.staleMemoryChecks += 1;
      logSearchEvent(state, {
        tick: state.tick,
        npcId: npc.id,
        npcName: npc.name,
        kind: 'stale_source_verified',
        summaryRu: `${npc.name} проверил «${mem.objectLabel}» (${mem.placeName}) — объект отсутствует или разрушен`,
      });
    }
  }

  // 2. Visually observe nearby NPCs -> update PersonLocationMemory (only within visRange!)
  const rc = ensureRelationalCommState(state);
  const actor = ensureActorCommState(rc, npc);
  const maxObserveActors = nearbyActors.length > 16 ? 12 : nearbyActors.length;
  const startOffset =
    nearbyActors.length > maxObserveActors
      ? (state.tick * 7 + npc.id.length * 13) % nearbyActors.length
      : 0;
  for (let k = 0; k < maxObserveActors; k++) {
    const other = nearbyActors[(startOffset + k) % nearbyActors.length];
    if (!other.alive || other.id === npc.id) continue;
    if (Math.abs(npc.pos.x - other.pos.x) > visRange || Math.abs(npc.pos.z - other.pos.z) > visRange) continue;
    if (dist2(npc.pos, other.pos) > visRange) continue;
    const knownRec = actor.knownPersons[other.id];
    const knownName =
      knownRec?.knownName ?? ((npc.relations[other.id]?.familiarity ?? 0) >= 0.35 ? other.name : undefined);
    if (!knownName) continue;
    const prevSeen = ss.personMemory[other.id];
    if (
      prevSeen &&
      prevSeen.lastSeenTick !== undefined &&
      state.tick - prevSeen.lastSeenTick <= 4 &&
      prevSeen.lastSeenPos &&
      dist2(prevSeen.lastSeenPos, other.pos) < 4
    ) {
      continue;
    }
    const nearHub = state.hubs.find((h) => dist2(other.pos, h.pos) <= h.radius + 18);
    recordPersonLocationMemory(state, npc, {
      suspectedEntityId: other.id,
      nameLabel: knownName,
      professionHint: other.observedTendency || other.silhouette,
      lastSeenPos: { ...other.pos },
      lastSeenPlaceLabel: nearHub?.name,
      lastSeenTick: state.tick,
      confidence: 0.92,
      sourceId: 'self',
      hopCount: 0,
      isStale: false,
    });
  }
}

function verifyActiveDossiersLocally(
  state: WorldState,
  npc: Subject,
  nearbyActors: Subject[],
  visRange: number,
): void {
  const ss = ensureNpcSearchState(npc);
  const tel = ensureSearchTelemetry(state);
  const rc = ensureRelationalCommState(state);
  const actor = ensureActorCommState(rc, npc);

  for (const dossier of ss.dossiers) {
    if (dossier.status !== 'active') continue;

    // A. Check if target FOOD / WATER / SHELTER / PLACE is physically visible right now!
    if (dossier.category === 'food' || dossier.category === 'water' || dossier.category === 'shelter' || dossier.category === 'place') {
      const foundHub = state.hubs.find((h) => {
        if (dist2(npc.pos, h.pos) > visRange + h.radius) return false;
        if (dossier.category === 'food') return (h.stores.grain ?? 0) >= 2;
        if (dossier.category === 'water') return (h.stores.water ?? 0) >= 2;
        if (dossier.category === 'shelter') return (h.shelterLevel ?? 0) >= 0.25;
        if (dossier.category === 'place') {
          return labelsMatch(h.name, dossier.targetLabel) || labelsMatch(h.name, dossier.targetPlaceName);
        }
        return false;
      });

      if (foundHub) {
        dossier.status = 'resolved';
        dossier.stage = 'resolved';
        dossier.resolvedTick = state.tick;
        for (const g of dossier.gaps) {
          g.resolved = true;
          g.resolvedTick = state.tick;
        }
        ss.totalSearchesResolved += 1;
        tel.searchesResolved += 1;
        pushCausalStep(dossier, {
          tick: state.tick,
          phase: 'outcome',
          summaryRu: `Цель найдена физически: «${foundHub.name}» (зерно=${Math.round(foundHub.stores.grain)})`,
        });
        logSearchEvent(state, {
          tick: state.tick,
          npcId: npc.id,
          npcName: npc.name,
          kind: 'search_resolved',
          summaryRu: `${npc.name} обнаружил «${foundHub.name}» и завершил поиск «${dossier.targetLabel}»`,
          dossierId: dossier.id,
        });
        if (state.ablation?.hesolEnabled !== false) {
          triggerEmotionalReaction(state, npc, {
            kind: 'relief',
            blendedWith: 'joy',
            intensity: 0.55,
            origin: `search_resolved:${dossier.category}`,
            attenuateEnduring: 'prolonged_anxiety',
          });
        }
        commitExecutionFeedback(state, npc, {
          actionKind: dossier.category === 'food' ? 'forage' : 'observe',
          intentCategory: dossier.category === 'food' ? 'work' : 'explore',
          expected: 0.72,
          actual: 0.94,
          outcomeKind: 'success',
          selfCaused: true,
          note: `Поиск «${dossier.targetLabel}» успешно завершён у «${foundHub.name}»`,
        });
        // Route directly to physical action (forage/draw-water/seek-shelter) via RZX IntentArbitrator!
        if (dossier.category === 'food' || dossier.category === 'water' || dossier.category === 'shelter') {
          const physAct =
            dossier.category === 'food'
              ? 'forage'
              : dossier.category === 'water'
                ? 'draw-water'
                : 'seek-shelter';
          requestNpcDirective(state, npc, {
            proposerModule: 'intentSearch:resolved',
            actionKind: physAct,
            intentCategory: dossier.category === 'shelter' ? 'shelter' : 'work',
            goal: `Использовать найденный источник: ${foundHub.name}`,
            targetId: foundHub.id,
            targetPos: { ...foundHub.pos },
            priority: 0.84,
            urgency: clamp01(dossier.urgency + 0.12),
            risk: 0.08,
            confidence: 0.94,
            expectedOutcome: 0.88,
            interruptible: true,
            motivationBasis: `search-found:${dossier.id}`,
            origin: 'autonomous',
          });
        }
        continue;
      }
    }

    // A2. Check if target WEAPON is locally available (settlement stores/smithy/workshop or own pack)
    if (dossier.category === 'weapon') {
      const weaponHub = state.hubs.find(
        (h) => dist2(npc.pos, h.pos) <= visRange + h.radius && (h.stores.tools ?? 0) >= 1,
      );
      if (weaponHub) {
        if ((npc.pack.tools ?? 0) < 1 && weaponHub.stores.tools >= 1) {
          weaponHub.stores.tools = Math.max(0, weaponHub.stores.tools - 1);
          npc.pack.tools = (npc.pack.tools ?? 0) + 1;
        }
        dossier.status = 'resolved';
        dossier.stage = 'resolved';
        dossier.resolvedTick = state.tick;
        for (const g of dossier.gaps) {
          g.resolved = true;
          g.resolvedTick = state.tick;
        }
        ss.totalSearchesResolved += 1;
        tel.searchesResolved += 1;
        pushCausalStep(dossier, {
          tick: state.tick,
          phase: 'outcome',
          summaryRu: `Оружие/инструмент физически найдено в «${weaponHub.name}»`,
        });
        logSearchEvent(state, {
          tick: state.tick,
          npcId: npc.id,
          npcName: npc.name,
          kind: 'search_resolved',
          summaryRu: `${npc.name} добыл оружие/инструмент в «${weaponHub.name}»`,
          dossierId: dossier.id,
        });
        continue;
      }
    }

    // A3. Check if target HEALER / conscious trusted ally is physically visible
    if (dossier.category === 'healer') {
      const visibleHealer = nearbyActors.find(
        (other) =>
          other.alive &&
          other.id !== npc.id &&
          other.physiology?.consciousness !== 'unconscious' &&
          dist2(npc.pos, other.pos) <= visRange &&
          ((other.experience?.heal ?? 0) > 0 ||
            (other.factionId === npc.factionId && (other.relations[npc.id]?.trust ?? 0.4) >= 0.42)),
      );
      if (visibleHealer) {
        dossier.status = 'resolved';
        dossier.stage = 'resolved';
        dossier.resolvedTick = state.tick;
        for (const g of dossier.gaps) {
          g.resolved = true;
          g.resolvedTick = state.tick;
        }
        ss.totalSearchesResolved += 1;
        tel.searchesResolved += 1;
        pushCausalStep(dossier, {
          tick: state.tick,
          phase: 'outcome',
          summaryRu: `Лекарь/помощник ${visibleHealer.name} найден в пределах видимости`,
        });
        logSearchEvent(state, {
          tick: state.tick,
          npcId: npc.id,
          npcName: npc.name,
          kind: 'search_resolved',
          summaryRu: `${npc.name} нашёл лекаря/помощника ${visibleHealer.name}`,
          dossierId: dossier.id,
          otherNpcId: visibleHealer.id,
        });
        continue;
      }
    }

    // B. Check if target PERSON / SUSPECT is physically visible right now!
    if (dossier.category === 'person' || dossier.category === 'suspect') {
      const visibleMatches = nearbyActors.filter(
        (other) =>
          other.alive &&
          other.id !== npc.id &&
          dist2(npc.pos, other.pos) <= visRange &&
          (labelsMatch(other.name, dossier.targetLabel) ||
            (dossier.targetEntityHintId && other.id === dossier.targetEntityHintId)),
      );
      for (const seen of visibleMatches) {
        // Check if this is the right person or a misidentified namesake!
        const isWrongNamesake =
          Boolean(dossier.targetEntityHintId && seen.id !== dossier.targetEntityHintId) &&
          labelsMatch(seen.name, dossier.targetLabel);
        if (isWrongNamesake) {
          // Discovered subjective misidentification upon visual inspection!
          const pm = Object.values(ss.personMemory).find((p) => p.suspectedEntityId === seen.id);
          if (pm?.misidentificationHistory) {
            for (const mh of pm.misidentificationHistory) {
              if (!mh.corrected) {
                mh.corrected = true;
                tel.misidentificationsCorrected += 1;
                logSearchEvent(state, {
                  tick: state.tick,
                  npcId: npc.id,
                  npcName: npc.name,
                  kind: 'misidentification_corrected',
                  summaryRu: `${npc.name} при личной встрече понял, что ${seen.name} (${seen.id}) — другой человек, и продолжил поиск`,
                  dossierId: dossier.id,
                  otherNpcId: seen.id,
                });
              }
            }
          }
          dossier.contextVersion += 1;
          dossier.checkedPositions.push({ pos: { ...seen.pos }, tick: state.tick, result: 'wrong_namesake' });
          pushCausalStep(dossier, {
            tick: state.tick,
            phase: 'outcome',
            summaryRu: `Обнаружена ошибка идентификации: встречен другой «${seen.name}», контекст обновлён (v${dossier.contextVersion})`,
          });
          continue;
        }

        // Right person found!
        dossier.status = 'resolved';
        dossier.stage = 'resolved';
        dossier.resolvedTick = state.tick;
        for (const g of dossier.gaps) {
          g.resolved = true;
          g.resolvedTick = state.tick;
        }
        ss.totalSearchesResolved += 1;
        tel.searchesResolved += 1;
        recordPersonLocationMemory(state, npc, {
          suspectedEntityId: seen.id,
          nameLabel: seen.name,
          lastSeenPos: { ...seen.pos },
          lastSeenTick: state.tick,
          confidence: 0.96,
          sourceId: 'self',
          hopCount: 0,
          isStale: false,
        });
        pushCausalStep(dossier, {
          tick: state.tick,
          phase: 'outcome',
          summaryRu: `Персонаж ${seen.name} физически обнаружен на расстоянии ${dist2(npc.pos, seen.pos).toFixed(1)}м`,
        });
        logSearchEvent(state, {
          tick: state.tick,
          npcId: npc.id,
          npcName: npc.name,
          kind: 'search_resolved',
          summaryRu: `${npc.name} нашёл ${seen.name}`,
          dossierId: dossier.id,
          otherNpcId: seen.id,
        });
        commitExecutionFeedback(state, npc, {
          actionKind: dossier.category === 'suspect' ? 'patrol' : 'observe',
          intentCategory: dossier.category === 'suspect' ? 'arrest' : 'explore',
          expected: 0.7,
          actual: 0.95,
          outcomeKind: 'success',
          selfCaused: true,
          note: `Обнаружен ${seen.name}`,
        });
        break;
      }
      if (dossier.status !== 'active') continue;
    }

    // C. Check if NPC arrived at a hypothesis `approxPos` and found NOTHING there -> refute & detect deception!
    for (const hyp of dossier.hypotheses) {
      if (!hyp.approxPos || hyp.verifiedStatus === 'refuted' || hyp.verifiedStatus === 'confirmed') continue;
      if (dist2(npc.pos, hyp.approxPos) > 13) continue;

      // Arrived at hypothesized position, yet target wasn't found above -> refute hypothesis!
      hyp.verifiedStatus = 'refuted';
      dossier.checkedPositions.push({ pos: { ...hyp.approxPos }, tick: state.tick, result: 'not_found' });
      dossier.contextVersion += 1;
      dossier.stage = 'reassess';

      if (hyp.sourceId !== 'self') {
        // Expose lie / lose trust in unreliable source!
        const commRel = getOrCreateCommRelation(actor, hyp.sourceId, state.tick);
        commRel.trust = clamp01(commRel.trust - 0.24);
        commRel.perceivedReliability = clamp01(commRel.perceivedReliability - 0.28);
        commRel.resentment = clamp01(commRel.resentment + 0.22);
        commRel.liesCaught += 1;
        if (npc.relations[hyp.sourceId]) {
          npc.relations[hyp.sourceId].trust = clamp01(npc.relations[hyp.sourceId].trust - 0.22);
          npc.relations[hyp.sourceId].wariness = clamp01(npc.relations[hyp.sourceId].wariness + 0.24);
          npc.relations[hyp.sourceId].resentment = clamp01((npc.relations[hyp.sourceId].resentment ?? 0) + 0.22);
        }
        hyp.isLieSuspected = true;
        dossier.deceptionsDetected.push({
          liarId: hyp.sourceId,
          tick: state.tick,
          reasonRu: `указанное место «${hyp.placeLabel ?? 'точка'}» оказалось пустым`,
        });
        ss.totalDeceptionsUncovered += 1;
        tel.deceptionsDetected += 1;

        // Also notify existing RelationalComm lie tracker if a LieRecord exists!
        const matchingLie = rc.lies.find((l) => l.liarId === hyp.sourceId && !l.exposed);
        if (matchingLie) {
          exposeLie(state, hyp.sourceId, matchingLie.factKey, npc.id, 'проверка на местности опровергла указанное местоположение');
        }

        if (state.ablation?.hesolEnabled !== false) {
          triggerEmotionalReaction(state, npc, {
            kind: 'anger',
            blendedWith: 'disappointment',
            intensity: 0.65,
            origin: `search_deception:${hyp.sourceId}`,
            targetId: hyp.sourceId,
            reinforceEnduring: 'distrust',
          });
        }
        logSearchEvent(state, {
          tick: state.tick,
          npcId: npc.id,
          npcName: npc.name,
          kind: 'deception_exposed',
          summaryRu: `${npc.name} обнаружил ложную наводку от ${hyp.sourceId} (пусто на месте «${hyp.placeLabel ?? 'цели'}»)`,
          dossierId: dossier.id,
          otherNpcId: hyp.sourceId,
        });
      }

      pushCausalStep(dossier, {
        tick: state.tick,
        phase: 'feedback',
        summaryRu: `Проверка гипотезы «${hyp.summaryRu}» на местности не подтвердилась — пересмотр стратегии`,
      });
      commitExecutionFeedback(state, npc, {
        actionKind: 'observe',
        intentCategory: 'explore',
        expected: hyp.confidence,
        actual: 0.1,
        outcomeKind: 'failure',
        selfCaused: false,
        note: `На точке «${hyp.placeLabel ?? 'гипотеза'}» цель не найдена`,
        externalFactor: hyp.sourceId !== 'self' ? 'false_or_stale_lead' : 'stale_memory',
      });
    }
  }
}

// === 10. Independent Guide & Follower Execution ===

function stepGuidanceParticipation(
  state: WorldState,
  npc: Subject,
  visRange: number,
  dt: number,
): void {
  const ss = ensureNpcSearchState(npc);
  const gp = ss.guidance;
  if (!gp || gp.status !== 'active') return;

  const rc = ensureRelationalCommState(state);
  const jp = rc.jointPlans.find((p) => p.id === gp.jointPlanId);
  const partner = state.subjects.find((s) => s.id === gp.partnerId && s.alive);
  const tel = ensureSearchTelemetry(state);

  if (gp.role === 'guide') {
    // Guide moves on OWN destinationPos and OWN RZX priorities!
    if (!gp.destinationPos) {
      gp.status = 'cancelled';
      return;
    }
    // Guide can independently abandon if own physiological crisis strikes!
    if (npc.energy < 0.15 || npc.rzx.limbic.threat > 0.82) {
      gp.status = 'guide_stopped';
      gp.statusReasonRu = 'собственная срочная потребность прервала сопровождение';
      if (jp) jp.status = 'cancelled';
      return;
    }
    const dDest = dist2(npc.pos, gp.destinationPos);
    if (dDest <= 10) {
      gp.status = 'arrived';
      gp.statusReasonRu = 'проводник прибыл к цели';
      ss.totalGuidanceCompleted += 1;
      if (jp) {
        jp.status = 'completed';
        jp.completedTick = state.tick;
        jp.progress = 1;
      }
      return;
    }
    // Guide advances smoothly toward own destination
    moveNpcStep(npc, gp.destinationPos, dt, 1.0);
    requestNpcDirective(state, npc, {
      proposerModule: 'intentSearch:guideStep',
      actionKind: 'deliver',
      intentCategory: 'social',
      goal: `Веду к «${gp.destinationLabel}»`,
      targetPos: { ...gp.destinationPos },
      jointPlanId: gp.jointPlanId,
      priority: 0.72,
      urgency: 0.56,
      risk: 0.1,
      confidence: 0.85,
      expectedOutcome: 0.8,
      interruptible: true,
      motivationBasis: `guide:${gp.jointPlanId}`,
      origin: 'social',
    });
    return;
  }

  // FOLLOWER ROLE: completely independent agent!
  const activeDossier = ss.dossiers.find((d) => d.status === 'active' && d.jointPlanId === gp.jointPlanId)
    ?? ss.dossiers.find((d) => d.status === 'active');

  // 1. Alternative Goal Divergence Check (e.g. hungry follower spots a closer working kitchen/food hub!)
  if (activeDossier && (activeDossier.category === 'food' || activeDossier.category === 'water' || activeDossier.category === 'shelter')) {
    const altHub = state.hubs.find((h) => {
      const d = dist2(npc.pos, h.pos);
      if (d > visRange + h.radius) return false;
      if (labelsMatch(h.name, gp.destinationLabel)) return false; // must be an ALTERNATIVE source!
      if (activeDossier.category === 'food') return (h.stores.grain ?? 0) >= 2;
      if (activeDossier.category === 'water') return (h.stores.water ?? 0) >= 2;
      return (h.shelterLevel ?? 0) >= 0.25;
    });
    if (altHub) {
      gp.status = 'diverged_alternative';
      gp.statusReasonRu = `обнаружен более близкий альтернативный источник «${altHub.name}»`;
      if (jp) {
        jp.divergedIds = [...(jp.divergedIds ?? []), { npcId: npc.id, tick: state.tick, reasonRu: gp.statusReasonRu }];
      }
      activeDossier.guideId = undefined;
      activeDossier.jointPlanId = undefined;
      activeDossier.strategy = 'alternative_strategy';
      pushCausalStep(activeDossier, {
        tick: state.tick,
        phase: 'strategy',
        summaryRu: `Прекращено следование за проводником: найден альтернативный источник «${altHub.name}» (проводник продолжает свой путь независимо)`,
      });
      tel.guidanceDivergedAlternative += 1;
      logSearchEvent(state, {
        tick: state.tick,
        npcId: npc.id,
        npcName: npc.name,
        kind: 'guidance_diverged',
        summaryRu: `${npc.name} прекратил следование и переключился на альтернативный источник «${altHub.name}»`,
        dossierId: activeDossier.id,
        otherNpcId: gp.partnerId,
      });
      // Guide is NOT mutated — guide keeps walking their own route!
      return;
    }
  }

  // 2. Visual tracking of guide (NO teleport, NO magical coordinate sync when out of sight!)
  if (!partner) {
    gp.status = 'lost_sight';
    gp.statusReasonRu = 'проводник исчез';
    return;
  }
  const dGuide = dist2(npc.pos, partner.pos);
  if (dGuide <= visRange * 1.15) {
    gp.lastVisualContactTick = state.tick;
    gp.lastSeenGuidePos = { ...partner.pos };
    if (partner.rzx.searchState?.guidance?.status === 'arrived' && dGuide <= 14) {
      gp.status = 'arrived';
      gp.statusReasonRu = 'прибыл вслед за проводником';
      ss.totalGuidanceCompleted += 1;
      return;
    }
    if (dGuide > 4.5) {
      moveNpcStep(npc, partner.pos, dt, 0.96);
    }
    requestNpcDirective(state, npc, {
      proposerModule: 'intentSearch:followStep',
      actionKind: 'observe',
      intentCategory: 'explore',
      goal: `Следовать за ${partner.name} к «${gp.destinationLabel}»`,
      targetId: partner.id,
      targetPos: { ...partner.pos },
      jointPlanId: gp.jointPlanId,
      priority: 0.72,
      urgency: activeDossier?.urgency ?? 0.55,
      risk: 0.1,
      confidence: 0.8,
      expectedOutcome: 0.78,
      interruptible: true,
      motivationBasis: `follow:${gp.jointPlanId}`,
      origin: 'social',
    });
  } else if (state.tick - gp.lastVisualContactTick <= 18 && gp.lastSeenGuidePos) {
    // Move toward LAST SEEN position of guide to catch up!
    moveNpcStep(npc, gp.lastSeenGuidePos, dt, 1.0);
  } else {
    // Lost sight -> stop following and resume autonomous search from last known area!
    gp.status = 'lost_sight';
    gp.statusReasonRu = 'потерял проводника из виду';
    if (activeDossier) {
      activeDossier.guideId = undefined;
      activeDossier.strategy = 'exploratory_search';
      activeDossier.stage = 'reassess';
      pushCausalStep(activeDossier, {
        tick: state.tick,
        phase: 'outcome',
        summaryRu: `Проводник ${partner.name} потерян из виду — возврат к самостоятельному поиску`,
      });
    }
  }
}

function moveNpcStep(npc: Subject, target: Vec2, dt: number, speedFactor = 1.0): void {
  const dx = target.x - npc.pos.x;
  const dz = target.z - npc.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.25) return;
  const effSpeed = Math.max(1.8, (npc.speed || 3.4) * speedFactor * clamp01(0.45 + npc.energy * 0.55));
  const step = Math.min(d, effSpeed * Math.max(0.15, Math.min(1.5, dt)));
  npc.pos.x += (dx / d) * step;
  npc.pos.z += (dz / d) * step;
  npc.heading = Math.atan2(dx, dz);
  npc.targetPos = { ...target };
}

// === 11. Autonomous Need -> Knowledge Gap Detection ===

function detectAutonomousKnowledgeGaps(state: WorldState, npc: Subject): void {
  const ss = ensureNpcSearchState(npc);
  if (ss.dossiers.some((d) => d.status === 'active')) return;
  if (npc.detainedUntilTick && npc.detainedUntilTick > state.tick) return;

  // Hungry OR anticipatory food shortage WITHOUT a verified known food source in OWN spatialMemory!
  const hungry = npc.energy < 0.54 || (npc.energy < 0.65 && (npc.pack.grain ?? 0) < 0.5);
  if (hungry) {
    const knownFood = ss.spatialMemory.find(
      (m) => m.category === 'FOOD_SOURCE' && m.perceivedExists && !m.believedDestroyed && Boolean(m.approxPos),
    );
    // Check if knownFood is actually close & already known, or if NPC lacks any verified food location!
    if (!knownFood) {
      const knownByNameOnly = ss.spatialMemory.find(
        (m) => m.category === 'FOOD_SOURCE' && m.perceivedExists && !m.believedDestroyed && !m.approxPos,
      );
      startSearchDossier(state, npc, {
        originalIntentRu: 'Найти еду для утоления голода',
        triggerReasonRu: npc.energy < 0.45 ? `голод (energy=${npc.energy.toFixed(2)}) при отсутствии известного источника` : 'упреждающий поиск источника пищи',
        category: 'food',
        targetLabel: knownByNameOnly?.objectLabel ?? 'источник еды',
        targetPlaceName: knownByNameOnly?.placeName,
        priority: clamp01(0.68 + (0.6 - npc.energy) * 0.6),
        urgency: clamp01(0.55 + (0.6 - npc.energy) * 0.8),
      });
      return;
    }
  }

  // Thirsty without verified known water source
  if (npc.hydration < 0.48) {
    const knownWater = ss.spatialMemory.find(
      (m) => m.category === 'WATER_SOURCE' && m.perceivedExists && !m.believedDestroyed && Boolean(m.approxPos),
    );
    if (!knownWater) {
      startSearchDossier(state, npc, {
        originalIntentRu: 'Найти источник питьевой воды',
        triggerReasonRu: `жажда (hydration=${npc.hydration.toFixed(2)}) без известного водопоя`,
        category: 'water',
        targetLabel: 'источник воды',
        priority: 0.78,
        urgency: clamp01(0.62 + (0.5 - npc.hydration) * 0.7),
      });
    }
  }
}

// === 12. Guard Investigation Integration (Universal Search, ZERO WorldState Omniscience!) ===

/**
 * Called by stepGuardInstitution when a guard has an arrest order for a suspect who is NOT directly visible.
 * Uses the exact same SearchDossier inside THIS guard's rzx.searchState — NEVER syncs across two guards!
 */
export function ensureGuardInvestigationDossier(
  state: WorldState,
  guard: Subject,
  arrest: GuardArrestRecord,
  suspectName: string,
  suspectDescription?: string,
): SearchDossier {
  const ss = ensureNpcSearchState(guard);
  const existing = ss.dossiers.find((d) => d.status === 'active' && d.arrestId === arrest.id);
  if (existing) return existing;

  const dossier = startSearchDossier(state, guard, {
    originalIntentRu: `Расследование и поиск подозреваемого: ${suspectName}`,
    currentGoalRu: `Установить местонахождение подозреваемого «${suspectName}»`,
    triggerReasonRu: `служебный приказ (${arrest.reason}) без прямого визуального контакта`,
    category: 'suspect',
    targetLabel: suspectName,
    targetEntityHintId: arrest.suspectId,
    priority: 0.84,
    urgency: clamp01(0.66 + (arrest.severity ?? 0.5) * 0.25),
    arrestId: arrest.id,
    initialGaps: [
      {
        kind: 'missing_person',
        descriptionRu: `Неизвестно текущее местонахождение подозреваемого «${suspectName}»${suspectDescription ? ` (${suspectDescription})` : ''}`,
        targetLabel: suspectName,
      },
    ],
  });

  // Track independent multi-guard investigations for Observatory!
  const otherGuardsSearchingSame = state.subjects.filter(
    (s) =>
      s.alive &&
      s.id !== guard.id &&
      s.rzx.searchState?.dossiers.some(
        (d) => d.status === 'active' && d.category === 'suspect' && d.targetEntityHintId === arrest.suspectId,
      ),
  );
  if (otherGuardsSearchingSame.length > 0) {
    ensureSearchTelemetry(state).guardIndependentVersions += 1;
  }

  return dossier;
}

/**
 * Checks whether a guard currently has direct visual perception of a suspect (NO magic WorldState coords!).
 */
export function canGuardVisuallySeeSuspect(state: WorldState, guard: Subject, suspect: Subject): boolean {
  if (!guard.alive || !suspect.alive) return false;
  return dist2(guard.pos, suspect.pos) <= getSearchVisualRange(state) * 1.15;
}

// === 13. Fast Spatial Grid Index (O(1) local lookup for 1000+ NPCs, nonMilitaryLod === 0!) ===

const CELL_SIZE = 32;

function buildSubjectSpatialGrid(subjects: Subject[]): Map<string, Subject[]> {
  const grid = new Map<string, Subject[]>();
  for (const s of subjects) {
    if (!s.alive) continue;
    const cx = Math.floor(s.pos.x / CELL_SIZE);
    const cz = Math.floor(s.pos.z / CELL_SIZE);
    const key = `${cx},${cz}`;
    let arr = grid.get(key);
    if (!arr) {
      arr = [];
      grid.set(key, arr);
    }
    arr.push(s);
  }
  return grid;
}

function queryNearbySubjects(grid: Map<string, Subject[]>, pos: Vec2, radiusCells = 1): Subject[] {
  const cx = Math.floor(pos.x / CELL_SIZE);
  const cz = Math.floor(pos.z / CELL_SIZE);
  const out: Subject[] = [];
  for (let dx = -radiusCells; dx <= radiusCells; dx++) {
    for (let dz = -radiusCells; dz <= radiusCells; dz++) {
      const cell = grid.get(`${cx + dx},${cz + dz}`);
      if (cell) {
        for (const s of cell) out.push(s);
      }
    }
  }
  return out;
}

// === 14. Main Tick Orchestrator (called from stepWorld) ===

export function stepIntentSearch(state: WorldState, dt: number): void {
  if (state.ablation?.intentSearchEnabled === false) return;
  const aliveSubjects = state.subjects.filter((s) => s.alive);
  if (aliveSubjects.length === 0) return;

  const visRange = getSearchVisualRange(state);
  const grid = buildSubjectSpatialGrid(aliveSubjects);
  const pop = aliveSubjects.length;
  // Scale background cadence gracefully for 500–1000+ NPCs while keeping active searchers/guides responsive!
  const bgInterval = pop > 600 ? 14 : pop > 200 ? 8 : 3;

  for (let i = 0; i < aliveSubjects.length; i++) {
    const npc = aliveSubjects[i];
    const ss = ensureNpcSearchState(npc);

    // Seed basic home familiarity once on early ticks (only local home hub, never global world!)
    if (ss.spatialMemory.length === 0 && state.tick <= 2) {
      seedInitialLocalSpatialMemory(state, npc);
    }

    const activeDossierIdx = ss.dossiers.findIndex((d) => d.status === 'active');
    const hasActiveDossier = activeDossierIdx !== -1;
    const hasActiveGuidance = ss.guidance?.status === 'active';
    const isDue =
      hasActiveDossier ||
      hasActiveGuidance ||
      (state.tick + (i % bgInterval)) % bgInterval === 0;

    if (!isDue) continue;
    ss.lastSearchStepTick = state.tick;

    const rawNearby = queryNearbySubjects(grid, npc.pos, 1);
    // In dense 500-1000 NPC hubs, focus local attention on a deterministically rotated local neighborhood window
    // while ALWAYS retaining active search targets / guides — preserves 100% individual causality with O(1) crowd cost!
    let nearby = rawNearby;
    if (rawNearby.length > 24) {
      const activeDossierRef = hasActiveDossier ? ss.dossiers[activeDossierIdx] : undefined;
      const picked: Subject[] = [];
      const seen = new Set<string>();
      const mustIncludeIds = [
        activeDossierRef?.activeTargetNpcId,
        activeDossierRef?.targetEntityHintId,
        ss.guidance?.partnerId,
      ].filter((x): x is string => Boolean(x));
      for (const id of mustIncludeIds) {
        const found = rawNearby.find((s) => s.id === id);
        if (found && !seen.has(found.id)) {
          picked.push(found);
          seen.add(found.id);
        }
      }
      const strideOffset = (state.tick * 5 + i * 3) % rawNearby.length;
      for (let k = 0; k < rawNearby.length && picked.length < 24; k++) {
        const cand = rawNearby[(strideOffset + k) % rawNearby.length];
        if (!seen.has(cand.id)) {
          picked.push(cand);
          seen.add(cand.id);
        }
      }
      nearby = picked;
    }

    // 1. Local visual observation (always strictly bounded by visRange!)
    observeLocalEnvironmentForSearch(state, npc, nearby, visRange);

    // 2. Step independent guide / follower behavior
    if (hasActiveGuidance) {
      stepGuidanceParticipation(state, npc, visRange, dt);
    }

    // 3. Detect autonomous knowledge gaps (e.g. hungry NPC without known food source!)
    detectAutonomousKnowledgeGaps(state, npc);

    // 4. Verify active dossiers locally (find target, refute empty leads, expose lies!)
    verifyActiveDossiersLocally(state, npc, nearby, visRange);

    // 5. Execute active dossier step via RZX strategy evaluation + UCOL AOE + physical movement
    const activeDossier = ss.dossiers.find((d) => d.status === 'active');
    if (!activeDossier) {
      ss.knowledgeGapMotivation = clamp01(ss.knowledgeGapMotivation * 0.8);
      continue;
    }

    ss.knowledgeGapMotivation = clamp01(activeDossier.motivationalSalience);

    // Check abandonment / deferral if excessively exhausted or stalled too long
    const age = state.tick - activeDossier.startedTick;
    if (age > 260 && activeDossier.urgency < 0.72) {
      activeDossier.status = 'abandoned';
      activeDossier.stage = 'abandoned';
      ensureSearchTelemetry(state).searchesAbandoned += 1;
      logSearchEvent(state, {
        tick: state.tick,
        npcId: npc.id,
        npcName: npc.name,
        kind: 'search_abandoned',
        summaryRu: `${npc.name} прекратил поиск «${activeDossier.targetLabel}» после длительных безуспешных попыток`,
        dossierId: activeDossier.id,
      });
      continue;
    }

    executeDossierStep(state, npc, activeDossier, nearby, dt);
  }
}

function executeDossierStep(
  state: WorldState,
  npc: Subject,
  dossier: SearchDossier,
  nearbyActors: Subject[],
  dt: number,
): void {
  const evalRes = evaluateSearchStrategies(state, npc, dossier, nearbyActors);
  dossier.lastUpdatedTick = state.tick;

  if (evalRes.chosen === 'follow_guide') {
    dossier.stage = 'follow_guide';
    return;
  }

  // Strategic expansion: broaden target to any accessible alternative matching original need
  if (evalRes.chosen === 'alternative_strategy') {
    dossier.expansionTier = 'strategic';
    dossier.targetPlaceName = undefined;
    dossier.contextVersion += 1;
    dossier.currentGoalRu = `Найти альтернативный источник для: ${dossier.originalIntentRu}`;
    pushCausalStep(dossier, {
      tick: state.tick,
      phase: 'strategy',
      summaryRu: `Переход к стратегическому расширению (v${dossier.contextVersion}): поиск любого доступного альтернативного источника`,
    });
  }

  // Information Search or Guidance Search -> approach informant & ask via UCOL AOE!
  if ((evalRes.chosen === 'information_search' || evalRes.chosen === 'guidance_search') && evalRes.targetNpc) {
    const target = evalRes.targetNpc;
    const d = dist2(npc.pos, target.pos);
    dossier.activeTargetNpcId = target.id;

    if (d <= SPEECH_INQUIRY_RANGE) {
      const lastAskThis = dossier.askedHistory
        .slice()
        .reverse()
        .find((a) => a.targetNpcId === target.id);
      const recentlyAskedSameCtx =
        lastAskThis &&
        lastAskThis.contextVersion >= dossier.contextVersion &&
        state.tick - lastAskThis.askedTick < 14;

      if (!recentlyAskedSameCtx) {
        const act: 'ask_location' | 'ask_who_knows' | 'ask_route' | 'request_guidance' =
          evalRes.chosen === 'guidance_search'
            ? 'request_guidance'
            : dossier.gaps.some((g) => g.kind === 'missing_route' && !g.resolved)
              ? 'ask_route'
              : dossier.askedHistory.length >= 2 && dossier.hypotheses.length === 0
                ? 'ask_who_knows'
                : 'ask_location';

        dossier.stage = 'inquire';
        requestNpcDirective(state, npc, {
          proposerModule: 'intentSearch:inquire',
          actionKind: 'converse',
          intentCategory: 'social',
          goal: `Расспросить ${target.name} о «${dossier.targetPlaceName ?? dossier.targetLabel}»`,
          targetId: target.id,
          targetPos: { ...target.pos },
          priority: clamp01(dossier.priority + 0.08),
          urgency: dossier.urgency,
          risk: 0.08,
          confidence: 0.78,
          expectedOutcome: 0.74,
          interruptible: true,
          motivationBasis: `search-inquire:${dossier.id}`,
          origin: 'social',
        });
        sendSearchInquiry(state, npc, target, dossier, act);
        return;
      }
    } else {
      // Physically walk toward informant
      dossier.stage = 'approach_informant';
      moveNpcStep(npc, target.pos, dt, 1.0);
      requestNpcDirective(state, npc, {
        proposerModule: 'intentSearch:approachInformant',
        actionKind: 'converse',
        intentCategory: 'social',
        goal: `Подойти к ${target.name} и спросить о «${dossier.targetPlaceName ?? dossier.targetLabel}»`,
        targetId: target.id,
        targetPos: { ...target.pos },
        priority: dossier.priority,
        urgency: dossier.urgency,
        risk: 0.1,
        confidence: 0.75,
        expectedOutcome: 0.72,
        interruptible: true,
        motivationBasis: `search-approach:${dossier.id}`,
        origin: 'social',
      });
      return;
    }
  }

  // Direct Search / Return to Known / Verify Contradiction / Search for People -> physically walk to waypoint!
  if (evalRes.targetPos) {
    dossier.activeWaypoint = { ...evalRes.targetPos };
    const isExplore = evalRes.chosen === 'exploratory_search' || evalRes.chosen === 'alternative_strategy';
    dossier.stage = isExplore ? 'explore_sector' : 'navigate_lead';

    const dWay = dist2(npc.pos, evalRes.targetPos);
    if (isExplore && dWay <= 8) {
      // Advance structured spiral sector so NPC expands search instead of oscillating in place!
      dossier.exploreAngleIdx = (dossier.exploreAngleIdx + 1) % 8;
      dossier.exploreRadius = Math.min(140, dossier.exploreRadius + 14);
      dossier.expansionTier = dossier.exploreRadius > 60 ? 'spatial' : dossier.expansionTier;
    }

    moveNpcStep(npc, evalRes.targetPos, dt, 1.0);
    pushCausalStep(dossier, {
      tick: state.tick,
      phase: 'movement',
      summaryRu: `Физическое перемещение (${evalRes.chosen}) к (${Math.round(evalRes.targetPos.x)}, ${Math.round(evalRes.targetPos.z)})`,
    });

    requestNpcDirective(state, npc, {
      proposerModule: 'intentSearch:navigate',
      actionKind: dossier.category === 'suspect' ? 'patrol' : 'observe',
      intentCategory: dossier.category === 'suspect' ? 'arrest' : 'explore',
      goal: `Поиск (${evalRes.chosen}): ${dossier.targetPlaceName ?? dossier.targetLabel}`,
      targetPos: { ...evalRes.targetPos },
      priority: clamp01(dossier.priority + 0.06),
      urgency: dossier.urgency,
      risk: 0.14,
      confidence: evalRes.hypothesis?.confidence ?? 0.62,
      expectedOutcome: 0.72,
      interruptible: true,
      motivationBasis: `search-move:${dossier.id}`,
      origin: dossier.category === 'suspect' ? 'mandate' : 'autonomous',
    });
  }
}

// === 15. Joint Search Cooperation Helper ===

export function tryCoordinateJointSearch(
  state: WorldState,
  npcA: Subject,
  npcB: Subject,
): JointPlan | null {
  const ssA = ensureNpcSearchState(npcA);
  const ssB = ensureNpcSearchState(npcB);
  const dA = ssA.dossiers.find((d) => d.status === 'active');
  const dB = ssB.dossiers.find((d) => d.status === 'active');
  if (!dA || !dB) return null;
  if (dist2(npcA.pos, npcB.pos) > SPEECH_INQUIRY_RANGE) return null;

  // Exchange best unshared spatial clue via physical AOE speech!
  const bestA = dA.hypotheses.find((h) => h.approxPos && h.verifiedStatus !== 'refuted');
  if (bestA) {
    emitSemanticMessage(state, npcA, {
      category: 'search_navigation',
      speechAct: 'inform_location',
      summaryRu: `Я тоже ищу «${dA.targetLabel}» — знаю наводку возле «${bestA.placeLabel ?? 'ориентира'}».`,
      targetId: npcB.id,
      intendedTargetIds: [npcB.id],
      components: {
        actorId: npcA.id,
        targetId: npcB.id,
        intendedTargetIds: [npcB.id],
        searchDossierId: dB.id,
        searchCategory: dB.category,
        searchTargetLabel: dB.targetLabel,
        searchPlaceLabel: bestA.placeLabel,
        searchLandmarkHint: bestA.landmarkHint,
        searchApproxPos: bestA.approxPos ? { ...bestA.approxPos } : undefined,
      },
      confidence: bestA.confidence,
      hopCount: bestA.hopCount,
      originatorId: bestA.originatorId,
      urgency: 0.55,
      tags: ['joint_search', dA.category],
    });
  }

  const rc = ensureRelationalCommState(state);
  const loc = bestA?.approxPos ?? dB.activeWaypoint ?? dA.activeWaypoint ?? { ...npcA.pos };
  const jp: JointPlan = {
    id: nextSearchId(state, 'jplan'),
    initiatorId: npcA.id,
    goalRu: `Совместный поиск: ${dA.targetLabel} / ${dB.targetLabel}`,
    location: { ...loc },
    participantIds: [npcA.id, npcB.id],
    roles: { [npcA.id]: 'co_searcher', [npcB.id]: 'co_searcher' },
    status: 'active',
    createdTick: state.tick,
    progress: 0,
    lastStepTick: state.tick,
    kind: 'joint_search',
    targetLabel: dA.targetLabel,
    participantGoals: {
      [npcA.id]: dA.originalIntentRu,
      [npcB.id]: dB.originalIntentRu,
    },
    divergedIds: [],
  };
  rc.jointPlans.push(jp);
  dA.jointPlanId = jp.id;
  dB.jointPlanId = jp.id;
  return jp;
}
