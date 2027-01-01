/**
 * Unified Character Brain Core — single cognitive pipeline operating directly on Subject.rzx.
 *
 * Provides:
 * 1. Canonical Intent semantics & predicates (isHostileIntent, isFleeingIntent, mapping)
 * 2. Typed Limbic CognitiveSignal ingestion (replacing chaotic external rzx.limbic.* writes)
 * 3. Unified Memory lifecycle (Encoding -> Activation -> Reinforcement -> Decay -> Consolidation -> Forgetting)
 * 4. Unified Intent Proposal, Arbitration & Execution Interface (requestNpcDirective, triggerEmergencyReflex,
 *    updateActiveExecutionTarget) eliminating silent targetPos / sharedIntent bypasses
 * 5. Causal FeedbackLoop gateway (commitExecutionFeedback) with self-caused vs external attribution
 * 6. Unified Meme practice/mastery progression (recordMemeApplication)
 */

import type {
  CognitiveSignal,
  CognitiveSignalKind,
  ExecutionOutcomeKind,
  ExecutionPlan,
  FeedbackAttribution,
  IntentCategory,
  IntentProposal,
  MemoryTrace,
  SharedIntent,
  Subject,
  Vec2,
  WorldState,
} from './types';
import { applyFeedbackLoop, hashString } from './rzx';
import { triggerEmotionalReaction } from './hesolEmotions';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));

export const MAX_SUBJECT_MEMORIES = 36;
export const MAX_PENDING_SIGNALS = 16;
export const MAX_PENDING_PROPOSALS = 12;

// ============================================================================
// 1. INTENT SEMANTIC PREDICATES & MAPPERS
// ============================================================================

export function inferIntentCategory(
  actionKind: SharedIntent['actionKind'],
  origin?: SharedIntent['origin'],
): IntentCategory {
  switch (actionKind) {
    case 'forage':
    case 'fell-timber':
    case 'quarry-stone':
    case 'draw-water':
    case 'craft-tools':
    case 'tend-beacon':
    case 'repair-road':
      return 'work';
    case 'haul':
    case 'pilot-transport':
    case 'deliver':
    case 'escort-envoy':
      return 'deliver';
    case 'build':
      return 'build';
    case 'trade-fair':
      return 'trade';
    case 'migrate':
      return 'migrate';
    case 'observe':
      return 'explore';
    case 'converse':
      return 'communicate';
    case 'rest':
      return 'rest';
    case 'patrol':
      return origin === 'crisis' ? 'defend' : 'defend';
    case 'seek-shelter':
    case 'withdraw':
      return 'retreat';
    default:
      return 'work';
  }
}

export function mapCategoryToActionKind(category: IntentCategory): SharedIntent['actionKind'] {
  switch (category) {
    case 'work':
    case 'economic':
      return 'forage';
    case 'move':
    case 'logistics':
      return 'haul';
    case 'rest':
      return 'rest';
    case 'communicate':
    case 'social':
    case 'political':
    case 'diplomatic':
      return 'converse';
    case 'trade':
      return 'trade-fair';
    case 'build':
      return 'build';
    case 'explore':
      return 'observe';
    case 'defend':
    case 'combat':
    case 'arrest':
      return 'patrol';
    case 'retreat':
    case 'reflex':
      return 'withdraw';
    case 'shelter':
      return 'seek-shelter';
    case 'rescue':
    case 'deliver':
      return 'deliver';
    case 'migrate':
      return 'migrate';
  }
}

export function isHostileIntent(intent: SharedIntent | undefined): boolean {
  if (!intent) return false;
  if (intent.intentCategory === 'combat') return true;
  if ((intent.actionKind as string) === 'attack' || (intent.actionKind as string) === 'raid') return true;
  if (intent.actionKind === 'patrol' && (intent.risk ?? 0) >= 0.72 && intent.origin === 'crisis') return true;
  const g = (intent.goal ?? '').toLowerCase();
  if (g.includes('набег') || g.includes('атак') || g.includes('штурм') || g.includes('бой') || g.includes('raid') || g.includes('attack')) {
    return true;
  }
  return false;
}

export function isFleeingIntent(intent: SharedIntent | undefined): boolean {
  if (!intent) return false;
  if (intent.intentCategory === 'retreat' || intent.intentCategory === 'reflex') return true;
  if (intent.actionKind === 'withdraw' || intent.actionKind === 'seek-shelter') return true;
  if ((intent.actionKind as string) === 'flee' || (intent.actionKind as string) === 'retreat') return true;
  const g = (intent.goal ?? '').toLowerCase();
  return g.includes('бегств') || g.includes('отход') || g.includes('укрыт') || g.includes('flee');
}

export function gestureForAction(action: SharedIntent['actionKind']): SharedIntent['gesture'] {
  switch (action) {
    case 'forage':
    case 'fell-timber':
    case 'quarry-stone':
    case 'draw-water':
    case 'craft-tools':
    case 'repair-road':
    case 'build':
      return 'point';
    case 'tend-beacon':
    case 'observe':
      return 'lantern-raise';
    case 'escort-envoy':
    case 'haul':
    case 'deliver':
      return 'beckon';
    case 'pilot-transport':
    case 'patrol':
      return 'guard';
    case 'trade-fair':
    case 'converse':
      return 'nod';
    case 'migrate':
    case 'withdraw':
      return 'shrug';
    case 'rest':
    case 'seek-shelter':
      return 'pause';
  }
}

// ============================================================================
// 2. TYPED LIMBIC COGNITIVE SIGNALS (Replaces chaotic external rzx.limbic.* writes)
// ============================================================================

export type CognitiveSignalInput = Omit<
  CognitiveSignal,
  'id' | 'sourceId' | 'sourceModule' | 'confidence' | 'contextTag'
> & {
  id?: string;
  sourceId?: string;
  sourceModule?: string;
  confidence?: number;
  contextTag?: string;
  valence?: number;
  location?: Vec2;
  summary?: string;
};

export function ingestCognitiveSignal(
  subject: Subject,
  signal: CognitiveSignalInput,
  limbicEnabled = true,
): CognitiveSignal {
  const sourceId = signal.sourceId ?? 'world';
  const contextTag = signal.contextTag ?? signal.summary ?? signal.kind;
  const fullSignal: CognitiveSignal = {
    kind: signal.kind,
    sourceId,
    sourceModule: signal.sourceModule ?? 'sim',
    intensity: clamp01(signal.intensity),
    confidence: clamp01(signal.confidence ?? 0.78),
    valenceHint: signal.valenceHint ?? signal.valence,
    threatHint: signal.threatHint,
    opportunityHint: signal.opportunityHint,
    arousalHint: signal.arousalHint,
    contextTag,
    tick: signal.tick,
    id: signal.id ?? `sig-${signal.tick}-${signal.kind}-${sourceId}-${hashString(contextTag)}`,
  };

  if (!subject.rzx) return fullSignal;

  if (!subject.rzx.pendingSignals) subject.rzx.pendingSignals = [];
  // Coalesce duplicate signal of same kind+source+context on same tick
  const existingIdx = subject.rzx.pendingSignals.findIndex(
    (s) => s.kind === fullSignal.kind && s.sourceId === fullSignal.sourceId && s.tick === fullSignal.tick && s.contextTag === fullSignal.contextTag,
  );
  if (existingIdx >= 0) {
    const ex = subject.rzx.pendingSignals[existingIdx];
    ex.intensity = Math.max(ex.intensity, fullSignal.intensity);
    ex.confidence = Math.max(ex.confidence, fullSignal.confidence);
  } else {
    subject.rzx.pendingSignals.push(fullSignal);
    if (subject.rzx.pendingSignals.length > MAX_PENDING_SIGNALS) {
      subject.rzx.pendingSignals.splice(0, subject.rzx.pendingSignals.length - MAX_PENDING_SIGNALS);
    }
  }

  // Bounded immediate physiological transduction inside Limbic ownership (respects rzxLimbicEnabled ablation!)
  if (!limbicEnabled) return fullSignal;

  const weight = fullSignal.intensity * (0.35 + fullSignal.confidence * 0.65);
  const limbic = subject.rzx.limbic;
  const detail = subject.rzx.limbicDetail ?? {
    physicalDanger: 0,
    expectedThreat: 0,
    socialTension: 0,
    uncertaintyLoad: 0,
    memoryThreat: 0,
    lastSignalCount: 0,
  };

  switch (fullSignal.kind) {
    case 'PhysicalInjuryReceived':
      detail.physicalDanger = clamp01(detail.physicalDanger + weight * 0.55);
      limbic.threat = clamp01(limbic.threat + weight * 0.36);
      limbic.arousal = clamp01(limbic.arousal + weight * 0.32);
      limbic.valence = clamp11(limbic.valence - weight * 0.3);
      break;
    case 'ThreatPerceived':
    case 'ThreatCue':
    case 'BeaconAlert':
    case 'ConflictObserved':
      detail.expectedThreat = clamp01(detail.expectedThreat + weight * 0.42);
      limbic.threat = clamp01(limbic.threat + (fullSignal.threatHint ?? weight * 0.26));
      limbic.arousal = clamp01(limbic.arousal + (fullSignal.arousalHint ?? weight * 0.22));
      if (fullSignal.valenceHint !== undefined) {
        limbic.valence = clamp11(limbic.valence + fullSignal.valenceHint * 0.25);
      } else {
        limbic.valence = clamp11(limbic.valence - weight * 0.14);
      }
      break;
    case 'SocialWarningReceived':
      detail.socialTension = clamp01(detail.socialTension + weight * 0.35);
      detail.uncertaintyLoad = clamp01(detail.uncertaintyLoad + (1 - fullSignal.confidence) * 0.25);
      limbic.threat = clamp01(limbic.threat + weight * 0.2);
      limbic.arousal = clamp01(limbic.arousal + weight * 0.18);
      if (fullSignal.valenceHint !== undefined) {
        limbic.valence = clamp11(limbic.valence + fullSignal.valenceHint * 0.22);
      }
      break;
    case 'ResourceShortageObserved':
    case 'ResourceDeficit':
    case 'EnvironmentalShock':
      detail.expectedThreat = clamp01(detail.expectedThreat + weight * 0.28);
      limbic.threat = clamp01(limbic.threat + weight * 0.18);
      limbic.arousal = clamp01(limbic.arousal + weight * 0.14);
      limbic.valence = clamp11(limbic.valence - weight * 0.14);
      break;
    case 'PositiveInteractionExperienced':
    case 'SocialReassurance':
    case 'OpportunityCue':
      detail.socialTension = clamp01(detail.socialTension - weight * 0.25);
      limbic.valence = clamp11(limbic.valence + (fullSignal.valenceHint ?? weight * 0.22));
      limbic.opportunity = clamp01(limbic.opportunity + (fullSignal.opportunityHint ?? weight * 0.18));
      limbic.threat = clamp01(limbic.threat - weight * 0.12);
      break;
    case 'DecreeReceived':
    case 'DutyTriggered':
    case 'AuthorityPressure':
      detail.socialTension = clamp01(detail.socialTension + weight * 0.16);
      limbic.arousal = clamp01(limbic.arousal + weight * 0.16);
      if (fullSignal.valenceHint !== undefined) {
        limbic.valence = clamp11(limbic.valence + fullSignal.valenceHint * 0.2);
      }
      if (fullSignal.threatHint !== undefined) {
        limbic.threat = clamp01(limbic.threat + fullSignal.threatHint * 0.22);
      }
      if (fullSignal.opportunityHint !== undefined) {
        limbic.opportunity = clamp01(limbic.opportunity + fullSignal.opportunityHint * 0.22);
      }
      break;
    case 'PredictionFailed':
      detail.uncertaintyLoad = clamp01(detail.uncertaintyLoad + weight * 0.35);
      limbic.arousal = clamp01(limbic.arousal + weight * 0.18);
      limbic.valence = clamp11(limbic.valence - weight * 0.16);
      break;
  }

  detail.lastSignalCount += 1;
  subject.rzx.limbicDetail = detail;
  return fullSignal;
}

// ============================================================================
// 3. UNIFIED MEMORY LIFECYCLE MANAGER
// ============================================================================

export function encodeMemory(
  subject: Subject,
  trace: Omit<MemoryTrace, 'id'> & { id?: string },
  memoryEnabled = true,
  idGen?: () => string,
): MemoryTrace | null {
  if (!memoryEnabled) return null;
  if (!Array.isArray(subject.memories)) subject.memories = [];

  const summaryClean = (trace.summary || '').trim();
  if (!summaryClean) return null;

  // Non-independent retelling & duplicate reinforcement guard:
  // If same objectiveEventId or nearly identical summary from same source exists, reinforce/update rather than cloning!
  const existing = subject.memories.find(
    (m) =>
      (trace.objectiveEventId && m.objectiveEventId === trace.objectiveEventId) ||
      (m.channel === trace.channel &&
        m.sourceId === trace.sourceId &&
        m.summary === summaryClean &&
        Math.abs(trace.tick - m.tick) <= 60),
  );

  if (existing) {
    // Same source repeating the same rumor is NOT independent confirmation (no false confidence inflation!)
    const isIndependentSource = existing.sourceId !== trace.sourceId && trace.hopCount <= existing.hopCount;
    existing.reinforcementCount = (existing.reinforcementCount ?? 1) + 1;
    existing.lastAccessedTick = trace.tick;
    if (isIndependentSource) {
      existing.confidence = clamp01(existing.confidence + 0.12 * trace.confidence);
      existing.salience = clamp01(Math.max(existing.salience, trace.salience) + 0.08);
    } else {
      // Refresh recency slightly without fabricating confidence from repeated same-source hearsay
      existing.salience = clamp01(Math.max(existing.salience, trace.salience * 0.92));
    }
    if ((existing.reinforcementCount ?? 1) >= 3 && existing.salience >= 0.55) {
      existing.consolidated = true;
    }
    return existing;
  }

  const full: MemoryTrace = {
    ...trace,
    id: trace.id ?? (idGen ? idGen() : `mem-${trace.tick}-${subject.id}-${hashString(summaryClean)}-${subject.memories.length}`),
    summary: summaryClean,
    confidence: clamp01(trace.confidence),
    emotionalCharge: clamp11(trace.emotionalCharge),
    salience: clamp01(trace.salience),
    reinforcementCount: trace.reinforcementCount ?? 1,
    lastAccessedTick: trace.tick,
    consolidated: trace.consolidated ?? (trace.hopCount === 0 && trace.salience >= 0.85),
    distortionCount: trace.distortionCount ?? (trace.mutated ? 1 : 0),
  };

  subject.memories.push(full);
  pruneSubjectMemories(subject, trace.tick);
  return full;
}

export function pruneSubjectMemories(subject: Subject, currentTick: number): void {
  if (!Array.isArray(subject.memories) || subject.memories.length <= MAX_SUBJECT_MEMORIES) return;
  subject.memories.sort((a, b) => {
    const scoreA = memoryRetentionScore(a, currentTick);
    const scoreB = memoryRetentionScore(b, currentTick);
    return scoreB - scoreA;
  });
  subject.memories.length = MAX_SUBJECT_MEMORIES;
  // Restore chronological ordering for predictable slice(-N) readers
  subject.memories.sort((a, b) => a.tick - b.tick);
}

function memoryRetentionScore(m: MemoryTrace, currentTick: number): number {
  const age = Math.max(0, currentTick - (m.lastAccessedTick ?? m.tick));
  const recency = 1 / (1 + age / 140);
  const protectedSpatialBonus = m.tags?.includes('protected_spatial') ? 0.65 : 0;
  const consolidatedBonus = m.consolidated ? 0.35 : 0;
  const reinforceBonus = Math.min(0.25, ((m.reinforcementCount ?? 1) - 1) * 0.08);
  const emotionSalienceBonus = Math.min(0.24, (m.emotionIntensity ?? Math.abs(m.emotionalCharge) * 0.5) * 0.24);
  const hopPenalty = Math.min(0.22, m.hopCount * 0.06);
  return m.salience * 0.4 + m.confidence * 0.32 + recency * 0.22 + protectedSpatialBonus + consolidatedBonus + reinforceBonus + emotionSalienceBonus - hopPenalty;
}

/**
 * Periodic Memory Lifecycle step:
 * Applies time-based confidence decay, consolidates strongly reinforced memories,
 * and forgets decayed low-confidence rumors without deleting world objective history.
 */
export function stepMemoryLifecycle(subject: Subject, currentTick: number, memoryEnabled: boolean): void {
  if (!memoryEnabled || !Array.isArray(subject.memories) || subject.memories.length === 0) return;
  const lastRun = subject.rzx?.lastMemoryLifecycleTick ?? 0;
  const elapsed = currentTick - lastRun;
  if (elapsed < 12) return;
  if (subject.rzx) subject.rzx.lastMemoryLifecycleTick = currentTick;

  const kept: MemoryTrace[] = [];
  for (const m of subject.memories) {
    const age = Math.max(0, currentTick - m.tick);
    const idleAge = Math.max(0, currentTick - (m.lastAccessedTick ?? m.tick));

    // Consolidation: frequently accessed or highly emotionally charged direct memories consolidate
    if (
      !m.consolidated &&
      ((m.reinforcementCount ?? 1) >= 3 ||
        (m.hopCount === 0 && (Math.abs(m.emotionalCharge) >= 0.7 || (m.emotionIntensity ?? 0) >= 0.65) && m.salience >= 0.65))
    ) {
      m.consolidated = true;
    }

    // Time-based confidence decay (faster for unverified rumors & high hopCount; slower for consolidated memories)
    // Strong emotion increases salience persistence, NOT accuracy/confidence!
    const baseDecayPer100Ticks = m.consolidated
      ? 0.018
      : m.channel === 'rumor' || m.hopCount > 0
        ? 0.095 + m.hopCount * 0.025
        : 0.045;
    const decayStep = (elapsed / 100) * baseDecayPer100Ticks * (idleAge > 40 ? 1.15 : 0.7);
    m.confidence = clamp01(m.confidence - decayStep);

    // Salience slowly relaxes toward emotional baseline
    const emotionFloor = Math.max(Math.abs(m.emotionalCharge) * 0.35, (m.emotionIntensity ?? 0) * 0.42);
    if (m.salience > emotionFloor) {
      m.salience = clamp01(m.salience - (elapsed / 100) * (m.consolidated ? 0.012 : 0.035));
    }

    // Forgetting threshold: unconsolidated, heavily decayed old rumors/minor traces fade out
    const shouldForget =
      !m.consolidated &&
      age > 90 &&
      m.confidence < 0.1 &&
      m.salience < 0.28;
    if (!shouldForget) {
      kept.push(m);
    }
  }
  subject.memories = kept;
  pruneSubjectMemories(subject, currentTick);
}

/**
 * Retrieve active memories partitioned for Left (semantic/social/rumor/episodic)
 * and Right (spatial/procedural/hazard-location) cognitive channels.
 * Marks retrieved traces as accessed (real activation + reinforcement).
 */
export function retrieveMemoriesForChannels(
  subject: Subject,
  currentTick: number,
  memoryEnabled: boolean,
  targetPos?: Vec2,
): {
  leftMemories: MemoryTrace[];
  rightMemories: MemoryTrace[];
  allRetrieved: MemoryTrace[];
  contradictionLevel: number;
} {
  if (!memoryEnabled || !Array.isArray(subject.memories) || subject.memories.length === 0) {
    return { leftMemories: [], rightMemories: [], allRetrieved: [], contradictionLevel: 0 };
  }

  const hesolReactions = subject.rzx?.hesol?.reactions;
  const currentValence =
    hesolReactions && hesolReactions.length > 0
      ? hesolReactions.reduce((acc, r) => acc + r.valence * r.intensity, 0) / hesolReactions.length
      : (subject.rzx?.limbic.valence ?? 0);
  const scored = subject.memories.map((m) => {
    let spatialBoost = 0;
    if (targetPos && m.location) {
      const dx = m.location.x - targetPos.x;
      const dz = m.location.z - targetPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 42) spatialBoost = 0.28 * (1 - dist / 42);
    }
    // Mood-congruent retrieval boost (emotional memories resurface more easily in congruent states)
    const congruence =
      Math.abs(currentValence) > 0.18 && Math.sign(currentValence) === Math.sign(m.emotionalCharge)
        ? Math.min(0.18, Math.abs(m.emotionalCharge) * Math.abs(currentValence) * 0.22)
        : 0;
    return { m, score: memoryRetentionScore(m, currentTick) + spatialBoost + congruence };
  });
  scored.sort((a, b) => b.score - a.score);

  const leftMemories: MemoryTrace[] = [];
  const rightMemories: MemoryTrace[] = [];

  for (const { m } of scored) {
    if (
      leftMemories.length < 5 &&
      (m.channel === 'semantic' || m.channel === 'social' || m.channel === 'rumor' || m.channel === 'episodic')
    ) {
      leftMemories.push(m);
    }
    if (
      rightMemories.length < 4 &&
      (m.channel === 'spatial' || m.channel === 'procedural' || (m.channel === 'episodic' && Boolean(m.location)))
    ) {
      rightMemories.push(m);
    }
    if (leftMemories.length >= 5 && rightMemories.length >= 4) break;
  }

  const allSet = new Map<string, MemoryTrace>();
  for (const m of [...leftMemories, ...rightMemories]) {
    m.lastAccessedTick = currentTick;
    allSet.set(m.id, m);
  }
  const allRetrieved = Array.from(allSet.values());

  // Detect emotional/epistemic contradiction among retrieved memories (e.g., positive direct memory vs negative rumor)
  let hasPos = false;
  let hasNeg = false;
  let mutatedCount = 0;
  for (const m of leftMemories) {
    if (m.emotionalCharge > 0.22 && m.confidence > 0.35) hasPos = true;
    if (m.emotionalCharge < -0.22 && m.confidence > 0.35) hasNeg = true;
    if (m.mutated || m.channel === 'rumor') mutatedCount++;
  }
  const contradictionLevel = clamp01((hasPos && hasNeg ? 0.45 : 0) + Math.min(0.45, mutatedCount * 0.16));

  return { leftMemories, rightMemories, allRetrieved, contradictionLevel };
}

// ============================================================================
// 4. UNIFIED INTENT PROPOSAL, ARBITRATION & EXECUTION INTERFACE
// ============================================================================

export function submitIntentProposal(
  subject: Subject,
  proposal: Omit<IntentProposal, 'id'> & { id?: string },
): IntentProposal {
  const full: IntentProposal = {
    ...proposal,
    id: proposal.id ?? `prop-${proposal.createdTick}-${proposal.proposerModule}-${proposal.actionKind}-${hashString(proposal.goal)}`,
    urgency: clamp01(proposal.urgency),
    priority: clamp01(proposal.priority),
    risk: clamp01(proposal.risk),
    confidence: clamp01(proposal.confidence),
    expectedOutcome: clamp01(proposal.expectedOutcome),
  };

  if (!subject.rzx) return full;
  if (!subject.rzx.pendingProposals) subject.rzx.pendingProposals = [];

  // Prune expired proposals
  subject.rzx.pendingProposals = subject.rzx.pendingProposals.filter((p) => p.expiresTick >= full.createdTick);

  // Replace existing proposal from the same proposer for the same actionKind/target
  const idx = subject.rzx.pendingProposals.findIndex(
    (p) => p.proposerModule === full.proposerModule && p.actionKind === full.actionKind && p.targetId === full.targetId,
  );
  if (idx >= 0) {
    subject.rzx.pendingProposals[idx] = full;
  } else {
    subject.rzx.pendingProposals.push(full);
    if (subject.rzx.pendingProposals.length > MAX_PENDING_PROPOSALS) {
      subject.rzx.pendingProposals.sort((a, b) => (b.priority + b.urgency) - (a.priority + a.urgency));
      subject.rzx.pendingProposals.length = MAX_PENDING_PROPOSALS;
    }
  }
  return full;
}

/**
 * Unified cognitive gate for ALL external directives, Action Cards, Social Cards,
 * JointPlans, economic tasks, patrols, raids, arrests, and military orders.
 *
 * The NPC's own brain (Limbic + PFC + RightChannel feasibility + LeftChannel norms/trust
 * + active ExecutionPlan interruptibility) decides whether to ACCEPT, DEFER, or REFUSE.
 * NEVER silently teleports targetPos without cognitive arbitration!
 */
export type DirectiveProposalInput = Omit<
  IntentProposal,
  | 'id'
  | 'createdTick'
  | 'expiresTick'
  | 'goal'
  | 'urgency'
  | 'priority'
  | 'risk'
  | 'confidence'
  | 'expectedOutcome'
  | 'interruptible'
  | 'motivationBasis'
  | 'origin'
> & {
  id?: string;
  createdTick?: number;
  expiresTick?: number;
  goal?: string;
  urgency?: number;
  priority?: number;
  risk?: number;
  confidence?: number;
  expectedOutcome?: number;
  interruptible?: boolean;
  motivationBasis?: string;
  origin?: SharedIntent['origin'];
  forceOnCrisisReflex?: boolean;
};

export function requestNpcDirective(
  state: WorldState,
  subject: Subject,
  proposalInput: DirectiveProposalInput,
): {
  accepted: boolean;
  reason: string;
  effectiveAction: SharedIntent['actionKind'];
  proposal: IntentProposal;
} {
  const tick = proposalInput.createdTick ?? state.tick;
  const priority = proposalInput.priority ?? 0.65;
  const proposal = submitIntentProposal(subject, {
    ...proposalInput,
    goal: proposalInput.goal ?? proposalInput.reasonRu ?? `${proposalInput.proposerModule}:${proposalInput.actionKind}`,
    urgency: proposalInput.urgency ?? priority,
    priority,
    risk: proposalInput.risk ?? 0.25,
    confidence: proposalInput.confidence ?? 0.72,
    expectedOutcome: proposalInput.expectedOutcome ?? 0.65,
    interruptible: proposalInput.interruptible ?? true,
    motivationBasis: proposalInput.motivationBasis ?? proposalInput.reasonRu ?? proposalInput.proposerModule,
    origin: proposalInput.origin ?? (proposalInput.forceOnCrisisReflex ? 'crisis' : 'autonomous'),
    createdTick: tick,
    expiresTick: proposalInput.expiresTick ?? tick + 25,
  });

  if (!subject.rzx) {
    if (proposal.targetPos) subject.targetPos = { ...proposal.targetPos };
    return { accepted: true, reason: 'legacy-no-rzx', effectiveAction: proposal.actionKind, proposal };
  }

  // 0. Physical Consciousness Gate (Part III §4.3): unconscious NPC halts voluntary decision cycle!
  if (subject.physiology?.consciousness === 'unconscious' && !proposal.isReflex) {
    return {
      accepted: false,
      reason: 'unconscious: voluntary RZX decision cycle halted by physiology',
      effectiveAction: subject.rzx.sharedIntent.actionKind,
      proposal,
    };
  }

  const rzx = subject.rzx;
  const pfcEnabled = state.ablation?.rzxPfcEnabled !== false;
  const rightEnabled = state.ablation?.rzxRightChannelEnabled !== false;
  const leftEnabled = state.ablation?.rzxLeftChannelEnabled !== false;
  const activePlan = rzx.activeExecutionPlan;

  // 1. Check active non-interruptible plan protection (unless incoming is a higher-priority reflex/crisis
  // or a non-movement local Action/Social card that does not hijack targetPos)
  const isLocalCardWithoutMove = Boolean((proposal.cardId || proposal.socialCardId) && !proposal.targetPos);
  if (
    activePlan &&
    activePlan.status === 'active' &&
    !activePlan.interruptible &&
    activePlan.lastUpdatedTick >= tick - 18 &&
    !proposal.isReflex &&
    !(isLocalCardWithoutMove && !activePlan.isReflex) &&
    proposal.priority + proposal.urgency < 1.55
  ) {
    return {
      accepted: false,
      reason: `active non-interruptible plan (${activePlan.actionKind}) holds execution`,
      effectiveAction: rzx.sharedIntent.actionKind,
      proposal,
    };
  }

  // 2. Right Channel physical feasibility check (motorReadiness + spatialClarity + survival floor)
  const motorReadiness = rightEnabled ? (rzx.rightPacket?.motorReadiness ?? rzx.rightChannel.motorReadiness) : 0.7;
  const spatialClarity = rightEnabled ? (rzx.rightPacket?.spatialClarity ?? rzx.rightChannel.spatialClarity) : 0.7;
  const isStrenuous =
    proposal.intentCategory === 'combat' ||
    proposal.intentCategory === 'work' ||
    proposal.intentCategory === 'build' ||
    proposal.intentCategory === 'deliver';
  if (
    !proposal.isReflex &&
    isStrenuous &&
    subject.fatigue > 0.92 &&
    subject.energy < 0.14 &&
    proposal.urgency < 0.85 &&
    motorReadiness < 0.32
  ) {
    ingestCognitiveSignal(
      subject,
      {
        kind: 'DutyTriggered',
        sourceId: proposal.targetId ?? proposal.proposerModule,
        sourceModule: proposal.proposerModule,
        intensity: 0.35,
        confidence: 0.8,
        valenceHint: -0.15,
        contextTag: `exhausted-refusal:${proposal.actionKind}`,
        tick,
      },
      state.ablation?.rzxLimbicEnabled !== false,
    );
    return {
      accepted: false,
      reason: `right-channel exhaustion gate (motor=${motorReadiness.toFixed(2)}, fatigue=${subject.fatigue.toFixed(2)})`,
      effectiveAction: rzx.sharedIntent.actionKind,
      proposal,
    };
  }

  // 3. PFC risk / inhibition / norm evaluation (high-risk non-reflex proposals can be inhibited!)
  if (pfcEnabled && !proposal.isReflex && !proposalInput.forceOnCrisisReflex) {
    const inhib = rzx.prefrontal.inhibition;
    const horizon = rzx.prefrontal.horizon;
    const threat = rzx.limbic.threat;
    const normPressure = leftEnabled ? (rzx.leftPacket?.normPressure ?? 0.35) : 0.35;
    const uncertaintyPenalty = rightEnabled ? (1 - spatialClarity) * 0.18 : 0;

    const approvalScore =
      proposal.priority * 0.45 +
      proposal.urgency * 0.38 +
      proposal.confidence * 0.22 +
      proposal.expectedOutcome * 0.2 +
      (proposal.origin === 'mandate' ? normPressure * 0.24 : 0) -
      proposal.risk * (0.28 + inhib * 0.32 + horizon * 0.16) -
      (proposal.intentCategory === 'combat' ? inhib * 0.22 : 0) -
      uncertaintyPenalty -
      (threat > 0.75 && proposal.intentCategory !== 'retreat' && proposal.intentCategory !== 'defend' && proposal.intentCategory !== 'combat' ? 0.22 : 0);

    // Threshold allows reasonable proposals while genuinely rejecting reckless ones under high inhibition
    if (approvalScore < 0.12 && proposal.priority < 0.82 && proposal.urgency < 0.82) {
      if (rzx.lastDecisionTrace) {
        rzx.lastDecisionTrace.causalChain = [
          ...rzx.lastDecisionTrace.causalChain.slice(-6),
          `PFC DEFER[${proposal.proposerModule}:${proposal.actionKind}] score=${approvalScore.toFixed(2)}`,
        ];
      }
      return {
        accepted: false,
        reason: `PFC inhibited risky/low-value proposal (${approvalScore.toFixed(2)})`,
        effectiveAction: rzx.sharedIntent.actionKind,
        proposal,
      };
    }
  }

  // 4. Approved by the brain: commit SharedIntent + ExecutionPlan + confirmed targetPos
  approveAndCommitIntent(subject, proposal, tick);
  return {
    accepted: true,
    reason: `brain-approved (${proposal.proposerModule}:${proposal.intentCategory})`,
    effectiveAction: proposal.actionKind,
    proposal,
  };
}

/**
 * Commit an already-arbitrated IntentProposal onto Subject.rzx.sharedIntent,
 * Subject.rzx.activeExecutionPlan, and confirmed physical targetPos.
 */
export function approveAndCommitIntent(
  subject: Subject,
  proposal: IntentProposal,
  tick: number,
): SharedIntent {
  const prev = subject.rzx?.sharedIntent;
  const isRevision = Boolean(prev && prev.goal && prev.goal !== proposal.goal);
  const revisionHistory = [...(prev?.revisionHistory ?? [])];
  if (isRevision && prev) {
    revisionHistory.push({
      tick,
      prevGoal: prev.goal,
      newGoal: proposal.goal,
      reasonRu: proposal.reasonRu ?? proposal.motivationBasis,
    });
    if (revisionHistory.length > 10) revisionHistory.splice(0, revisionHistory.length - 10);
  }
  const sameTargetContinuation = Boolean(prev?.originalTargetId && prev.originalTargetId === proposal.targetId);
  const nextIntent: SharedIntent = {
    id: proposal.id,
    goal: proposal.goal,
    actionKind: proposal.actionKind,
    targetPos: proposal.targetPos ? { x: proposal.targetPos.x, z: proposal.targetPos.z } : prev?.targetPos,
    targetId: proposal.targetId ?? prev?.targetId,
    speechDraft: prev?.speechDraft ?? '',
    gesture: gestureForAction(proposal.actionKind),
    channelAlignment: prev?.channelAlignment ?? 0.72,
    confidence: proposal.confidence,
    origin: proposal.origin,
    mandateId: proposal.mandateId ?? prev?.mandateId,
    intentCategory: proposal.intentCategory,
    proposalId: proposal.id,
    proposerModule: proposal.proposerModule,
    cardId: proposal.cardId,
    socialCardId: proposal.socialCardId,
    jointPlanId: proposal.jointPlanId,
    isReflex: Boolean(proposal.isReflex),
    interruptible: proposal.interruptible,
    expectedOutcome: proposal.expectedOutcome,
    priority: proposal.priority,
    risk: proposal.risk,
    lifecycleStatus: isRevision ? 'revised' : 'active',
    originalMotive: sameTargetContinuation ? (prev?.originalMotive ?? proposal.motivationBasis) : proposal.motivationBasis,
    originalTargetId: proposal.targetId ?? prev?.originalTargetId,
    desiredOutcome: proposal.reasonRu ?? prev?.desiredOutcome ?? proposal.goal,
    attemptCount: (sameTargetContinuation ? (prev?.attemptCount ?? 0) : 0) + 1,
    violenceLevel: prev?.violenceLevel,
    willingnessToUseWeapon: prev?.willingnessToUseWeapon,
    competingMotivations: prev?.competingMotivations,
    revisionHistory,
  };

  if (subject.rzx) {
    subject.rzx.sharedIntent = nextIntent;
    const prevPlan = subject.rzx.activeExecutionPlan;
    const preserveTravelPlan =
      Boolean((proposal.cardId || proposal.socialCardId) && !proposal.targetPos) &&
      Boolean(prevPlan && prevPlan.status === 'active' && !prevPlan.interruptible && prevPlan.targetPos);
    if (!preserveTravelPlan) {
      const plan: ExecutionPlan = {
        intentId: nextIntent.id,
        proposalId: proposal.id,
        proposerModule: proposal.proposerModule,
        actionKind: proposal.actionKind,
        intentCategory: proposal.intentCategory,
        targetPos: proposal.targetPos ? { x: proposal.targetPos.x, z: proposal.targetPos.z } : undefined,
        targetId: proposal.targetId,
        targetHubId: proposal.targetHubId,
        cardId: proposal.cardId,
        socialCardId: proposal.socialCardId,
        jointPlanId: proposal.jointPlanId,
        startedTick: tick,
        expectedDurationTicks: proposal.expectedDurationTicks ?? 24,
        expectedOutcome: proposal.expectedOutcome,
        interruptible: proposal.interruptible,
        isReflex: Boolean(proposal.isReflex),
        status: 'active',
        lastUpdatedTick: tick,
        note: proposal.motivationBasis,
      };
      subject.rzx.activeExecutionPlan = plan;
    }
    // Consume the winning proposal from pending queue
    if (subject.rzx.pendingProposals) {
      subject.rzx.pendingProposals = subject.rzx.pendingProposals.filter((p) => p.id !== proposal.id);
    }
  }

  if (proposal.targetPos) {
    subject.targetPos = { x: proposal.targetPos.x, z: proposal.targetPos.z };
  }
  if (proposal.targetHubId) {
    subject.targetHubId = proposal.targetHubId;
  }

  return nextIntent;
}

/**
 * Evaluate competing contextual motivations (hunger, thirst, pain/blood, fear, anger,
 * attachment/help, duty, reputation/pride) without hardcoded global hierarchy tables (§3.3).
 */
export function evaluateCompetingMotivations(
  state: WorldState,
  subject: Subject,
): Array<{ motive: string; weight: number; chosen: boolean }> {
  const sp = subject.species ?? subject.biology?.species ?? 'human';
  const isUndead = sp === 'undead';
  const phys = subject.physiology;
  const lim = subject.rzx?.limbic;
  const pfc = subject.rzx?.prefrontal;

  const hungerW = isUndead ? 0 : clamp01((1 - subject.energy) * 1.15);
  const thirstW = isUndead ? 0 : clamp01((1 - subject.hydration) * 1.25);
  const woundBloodW = isUndead
    ? clamp01((1 - subject.integrity) * 0.65)
    : clamp01((1 - subject.integrity) * 0.8 + (phys ? (1 - phys.bloodVolume) * 0.9 + phys.bleedRate * 0.85 : 0));
  const fatigueW = isUndead ? 0 : clamp01(subject.fatigue * 0.9);
  const fearW = clamp01((lim?.threat ?? 0) * 0.9 + (phys?.combatShock ?? 0) * 0.35);
  const angerRevengeW = clamp01((subject.aggression ?? 0.3) * 0.65 + (lim?.arousal ?? 0) * 0.35 - (pfc?.inhibition ?? 0.4) * 0.25);
  const socialDutyW = clamp01((lim?.opportunity ?? 0.3) * 0.45 + (subject.loyalty ?? 0.5) * 0.45);
  const reputationW = clamp01((subject.influence ?? 0) * 0.08 + Math.max(0, lim?.valence ?? 0.25) * 0.45);

  const list = [
    { motive: 'hunger', weight: Number(hungerW.toFixed(3)), chosen: false },
    { motive: 'thirst', weight: Number(thirstW.toFixed(3)), chosen: false },
    { motive: 'wounds_blood', weight: Number(woundBloodW.toFixed(3)), chosen: false },
    { motive: 'fatigue', weight: Number(fatigueW.toFixed(3)), chosen: false },
    { motive: 'fear_safety', weight: Number(fearW.toFixed(3)), chosen: false },
    { motive: 'anger_revenge', weight: Number(angerRevengeW.toFixed(3)), chosen: false },
    { motive: 'social_duty', weight: Number(socialDutyW.toFixed(3)), chosen: false },
    { motive: 'reputation_pride', weight: Number(reputationW.toFixed(3)), chosen: false },
  ].sort((a, b) => b.weight - a.weight);

  if (list.length > 0) list[0].chosen = true;
  if (subject.rzx?.sharedIntent) {
    subject.rzx.sharedIntent.competingMotivations = list;
  }
  void state;
  return list;
}

/**
 * Dynamically revise an active SharedIntent when circumstances change (§3.2).
 */
export function reviseSharedIntent(
  state: WorldState,
  subject: Subject,
  newGoal: string,
  reasonRu: string,
  patch?: Partial<SharedIntent>,
): void {
  const si = subject.rzx?.sharedIntent;
  if (!si) return;
  const prevGoal = si.goal;
  si.goal = newGoal;
  si.lifecycleStatus = 'revised';
  if (patch) Object.assign(si, patch);
  si.revisionHistory = [
    ...(si.revisionHistory ?? []).slice(-9),
    { tick: state.tick, prevGoal, newGoal, reasonRu },
  ];
  if (state.integratedBehavior) {
    state.integratedBehavior.telemetry.intentRevisionsTotal += 1;
  }
}

export function suspendSharedIntent(subject: Subject, reasonRu: string): void {
  const si = subject.rzx?.sharedIntent;
  if (!si) return;
  si.lifecycleStatus = 'suspended';
  si.suspendedReason = reasonRu;
}

export function resumeSharedIntent(subject: Subject): void {
  const si = subject.rzx?.sharedIntent;
  if (!si) return;
  if (si.lifecycleStatus === 'suspended' || si.lifecycleStatus === 'waiting') {
    si.lifecycleStatus = 'active';
    si.suspendedReason = undefined;
  }
}

export function abandonSharedIntent(state: WorldState, subject: Subject, reasonRu: string): void {
  const si = subject.rzx?.sharedIntent;
  if (!si) return;
  const prevGoal = si.goal;
  si.lifecycleStatus = 'abandoned';
  si.suspendedReason = reasonRu;
  si.violenceLevel = 'none';
  si.revisionHistory = [
    ...(si.revisionHistory ?? []).slice(-9),
    { tick: state.tick, prevGoal, newGoal: 'отказ от намерения', reasonRu },
  ];
  if (subject.rzx.activeExecutionPlan) {
    subject.rzx.activeExecutionPlan.status = 'interrupted';
  }
}

/**
 * Authorized emergency physical reflex (immediate combat danger, survival collapse, flood/shelter).
 * Explicitly marked `isReflex: true`, emits a typed CognitiveSignal, encodes an episodic trace,
 * and stays interruptible so cognitive resumption works cleanly.
 */
export interface EmergencyReflexParams {
  proposerModule: string;
  actionKind: SharedIntent['actionKind'];
  intentCategory: IntentCategory;
  goal: string;
  targetPos?: Vec2;
  targetId?: string;
  targetHubId?: string;
  signalKind?: CognitiveSignalKind;
  intensity?: number;
  motivationBasis: string;
}

export function triggerEmergencyReflex(
  state: WorldState,
  subject: Subject,
  params: EmergencyReflexParams,
): SharedIntent;
export function triggerEmergencyReflex(
  state: WorldState,
  subject: Subject,
  proposerModule: string,
  actionKind: SharedIntent['actionKind'],
  intentCategory: IntentCategory,
  targetPos: Vec2 | undefined,
  motivationBasis: string,
): SharedIntent;
export function triggerEmergencyReflex(
  state: WorldState,
  subject: Subject,
  paramsOrModule: EmergencyReflexParams | string,
  actionKindArg?: SharedIntent['actionKind'],
  intentCategoryArg?: IntentCategory,
  targetPosArg?: Vec2,
  motivationBasisArg?: string,
): SharedIntent {
  const params: EmergencyReflexParams =
    typeof paramsOrModule === 'string'
      ? {
          proposerModule: paramsOrModule,
          actionKind: actionKindArg ?? 'withdraw',
          intentCategory: intentCategoryArg ?? 'retreat',
          goal: motivationBasisArg ?? paramsOrModule,
          targetPos: targetPosArg,
          motivationBasis: motivationBasisArg ?? paramsOrModule,
        }
      : paramsOrModule;
  const tick = state.tick;
  ingestCognitiveSignal(
    subject,
    {
      kind: params.signalKind ?? 'ThreatPerceived',
      sourceId: params.targetId ?? params.proposerModule,
      sourceModule: params.proposerModule,
      intensity: params.intensity ?? 0.78,
      confidence: 0.9,
      threatHint: params.intentCategory === 'retreat' || params.intentCategory === 'reflex' ? 0.35 : 0.2,
      arousalHint: 0.32,
      contextTag: `reflex:${params.actionKind}`,
      tick,
    },
    state.ablation?.rzxLimbicEnabled !== false,
  );

  const proposal: IntentProposal = {
    id: `reflex-${tick}-${params.proposerModule}-${subject.id}`,
    proposerModule: params.proposerModule,
    actionKind: params.actionKind,
    intentCategory: params.intentCategory,
    goal: params.goal,
    targetPos: params.targetPos,
    targetId: params.targetId,
    targetHubId: params.targetHubId,
    urgency: 0.96,
    priority: 0.95,
    risk: 0.45,
    confidence: 0.82,
    expectedOutcome: 0.65,
    expectedDurationTicks: 14,
    interruptible: true,
    isReflex: true,
    motivationBasis: params.motivationBasis,
    origin: 'crisis',
    createdTick: tick,
    expiresTick: tick + 14,
  };

  return approveAndCommitIntent(subject, proposal, tick);
}

/**
 * Authorized physical execution waypoint update for an ALREADY-approved intent/plan
 * (e.g., steering toward a moving target, road waypoint, transport, or home hub).
 * Does NOT swap or overwrite sharedIntent.actionKind.
 */
export function updateActiveExecutionTarget(
  subject: Subject,
  pos: Vec2 | undefined,
  targetHubId?: string,
  tick?: number,
): void {
  if (pos) {
    subject.targetPos = { x: pos.x, z: pos.z };
  } else {
    subject.targetPos = undefined;
  }
  if (targetHubId !== undefined) {
    subject.targetHubId = targetHubId || undefined;
  }
  if (subject.rzx?.activeExecutionPlan) {
    subject.rzx.activeExecutionPlan.targetPos = pos ? { x: pos.x, z: pos.z } : undefined;
    if (tick !== undefined) subject.rzx.activeExecutionPlan.lastUpdatedTick = tick;
  }
  if (subject.rzx?.sharedIntent && pos) {
    subject.rzx.sharedIntent.targetPos = { x: pos.x, z: pos.z };
  }
}

// ============================================================================
// 5. CAUSAL FEEDBACKLOOP GATEWAY (Self-caused vs External Surprise Attribution)
// ============================================================================

export interface ExecutionFeedbackObjectInput {
  expected: number;
  actual: number;
  outcomeKind: ExecutionOutcomeKind | 'partial' | 'world_surprise';
  selfCaused: boolean;
  note: string;
  actionKind?: SharedIntent['actionKind'];
  intentCategory?: IntentCategory;
  externalFactor?: string;
  cardId?: string;
  socialCardId?: string;
  jointPlanId?: string;
  targetId?: string;
  location?: Vec2;
  assumptionsBroken?: string[];
}

export function commitExecutionFeedback(
  state: WorldState,
  subject: Subject,
  expectedOutcome: number,
  actualOutcome: number,
  note: string,
  attribution: FeedbackAttribution,
): void;
export function commitExecutionFeedback(
  state: WorldState,
  subject: Subject,
  input: ExecutionFeedbackObjectInput,
): void;
export function commitExecutionFeedback(
  state: WorldState,
  subject: Subject,
  expectedOrInput: number | ExecutionFeedbackObjectInput,
  actualOutcomeArg?: number,
  noteArg?: string,
  attributionArg?: FeedbackAttribution,
): void {
  if (!subject.rzx) return;
  const isObj = typeof expectedOrInput === 'object';
  const expectedOutcome = isObj ? expectedOrInput.expected : expectedOrInput;
  const actualOutcome = isObj ? expectedOrInput.actual : (actualOutcomeArg ?? 0.5);
  const note = isObj ? expectedOrInput.note : (noteArg ?? '');
  const attribution: FeedbackAttribution = isObj
    ? {
        outcomeKind:
          expectedOrInput.outcomeKind === 'partial'
            ? 'partial_success'
            : expectedOrInput.outcomeKind === 'world_surprise'
              ? 'unexpected'
              : expectedOrInput.outcomeKind,
        selfCaused: expectedOrInput.selfCaused,
        externalFactor: expectedOrInput.externalFactor,
        actionKind: expectedOrInput.actionKind,
        intentCategory: expectedOrInput.intentCategory,
        cardId: expectedOrInput.cardId,
        socialCardId: expectedOrInput.socialCardId,
        jointPlanId: expectedOrInput.jointPlanId,
        targetId: expectedOrInput.targetId,
        assumptionsBroken: expectedOrInput.assumptionsBroken,
      }
    : (attributionArg ?? { outcomeKind: 'neutral', selfCaused: true });

  const feedbackEnabled = state.ablation?.feedbackEnabled !== false;
  const memoryEnabled = state.ablation?.memoryEnabled !== false;
  const limbicEnabled = state.ablation?.rzxLimbicEnabled !== false;

  // Apply RZX FeedbackLoop with full causal attribution
  subject.rzx = applyFeedbackLoop(
    subject.rzx,
    state.tick,
    expectedOutcome,
    actualOutcome,
    note,
    feedbackEnabled,
    attribution,
  );

  // Update activeExecutionPlan terminal status if matching
  const plan = subject.rzx.activeExecutionPlan;
  if (
    plan &&
    ((attribution.cardId && plan.cardId === attribution.cardId) ||
      (attribution.socialCardId && plan.socialCardId === attribution.socialCardId) ||
      (attribution.jointPlanId && plan.jointPlanId === attribution.jointPlanId) ||
      (attribution.actionKind && plan.actionKind === attribution.actionKind))
  ) {
    if (attribution.outcomeKind === 'success' || attribution.outcomeKind === 'partial_success') {
      plan.status = 'completed';
    } else if (attribution.outcomeKind === 'blocked') {
      plan.status = 'blocked';
    } else if (attribution.outcomeKind === 'refused') {
      plan.status = 'refused';
    } else if (attribution.outcomeKind === 'interrupted' || attribution.outcomeKind === 'intervened') {
      plan.status = 'interrupted';
    } else if (attribution.outcomeKind === 'failure') {
      plan.status = 'failed';
    }
    plan.lastUpdatedTick = state.tick;
  }

  // Update MetaSyntax adaptive link weights based on causal outcome (only when feedbackEnabled)
  if (feedbackEnabled) {
    const weights = (subject.rzx.metaSyntaxLinkWeights ??= {});
    const div = clamp11(actualOutcome - expectedOutcome);
    const key = attribution.cardId
      ? `card:${attribution.cardId}`
      : attribution.socialCardId
        ? `social:${attribution.socialCardId}`
        : `act:${attribution.actionKind ?? subject.rzx.sharedIntent.actionKind}`;
    // External surprises dampen penalty on the action itself (causal attribution!)
    const lr = attribution.selfCaused ? 0.16 : 0.04;
    const prevW = weights[key] ?? 0;
    weights[key] = Number(clamp11(prevW + div * lr).toFixed(3));

    // If externally caused surprise (e.g., ambush/weather/blockade), emit typed hazard/surprise signal & spatial memory
    if (!attribution.selfCaused && div < -0.18) {
      ingestCognitiveSignal(
        subject,
        {
          kind: 'PredictionFailed',
          sourceId: attribution.targetId ?? attribution.externalFactor ?? 'environment',
          sourceModule: 'feedbackLoop',
          intensity: Math.min(0.85, Math.abs(div)),
          confidence: 0.85,
          valenceHint: div * 0.4,
          threatHint: Math.abs(div) * 0.35,
          contextTag: `external:${attribution.externalFactor ?? attribution.outcomeKind}`,
          tick: state.tick,
        },
        limbicEnabled,
      );
      if (memoryEnabled) {
        encodeMemory(
          subject,
          {
            tick: state.tick,
            channel: 'spatial',
            summary: `Внешняя помеха (${attribution.externalFactor ?? attribution.outcomeKind}): ${note.slice(0, 64)}`,
            sourceId: 'self',
            hopCount: 0,
            confidence: 0.84,
            emotionalCharge: clamp11(div * 0.7),
            salience: clamp01(0.48 + Math.abs(div) * 0.4),
            location: { x: subject.pos.x, z: subject.pos.z },
            mutated: false,
            tags: ['external-surprise', attribution.outcomeKind],
            emotionTags: ['shock', 'frustration'],
            emotionIntensity: clamp01(Math.abs(div)),
          },
          memoryEnabled,
        );
      }
    }

    // Causal HESOL emotional reaction from FeedbackLoop outcome (respects hesolEnabled & limbicEnabled!)
    if (state.ablation?.hesolEnabled !== false && limbicEnabled && Math.abs(div) >= 0.14) {
      if (attribution.outcomeKind === 'success' || div >= 0.16) {
        const highTensionBefore = (subject.rzx.hesol?.psychophys.tension ?? 0) > 0.55;
        triggerEmotionalReaction(state, subject, {
          kind: highTensionBefore ? 'relief' : attribution.targetId ? 'gratitude' : attribution.selfCaused ? 'joy' : 'positive_surprise',
          intensity: clamp01(0.32 + Math.abs(div) * 0.7),
          origin: `feedback:${attribution.cardId ?? attribution.socialCardId ?? attribution.actionKind ?? 'action'}`,
          targetId: attribution.targetId,
          memorySummary: `Успех (${note.slice(0, 48)})`,
          reinforceEnduring: attribution.selfCaused && div > 0.25 ? 'pride' : undefined,
        });
      } else if (attribution.outcomeKind === 'refused') {
        triggerEmotionalReaction(state, subject, {
          kind: attribution.targetId ? 'offense' : 'frustration',
          intensity: clamp01(0.38 + Math.abs(div) * 0.65),
          origin: `feedback:refused:${note.slice(0, 32)}`,
          targetId: attribution.targetId,
          memorySummary: `Отказ: ${note.slice(0, 48)}`,
        });
      } else if (attribution.outcomeKind === 'blocked' || attribution.outcomeKind === 'interrupted') {
        triggerEmotionalReaction(state, subject, {
          kind: attribution.selfCaused ? 'frustration' : 'irritation',
          intensity: clamp01(0.34 + Math.abs(div) * 0.58),
          origin: `feedback:${attribution.outcomeKind}`,
          targetId: attribution.targetId,
          memorySummary: `Препятствие: ${note.slice(0, 48)}`,
        });
      } else if (attribution.outcomeKind === 'failure' || div <= -0.18) {
        triggerEmotionalReaction(state, subject, {
          kind: attribution.selfCaused ? (attribution.socialCardId ? 'embarrassment' : 'disappointment') : 'shock',
          blendedWith: attribution.selfCaused ? 'frustration' : 'anger',
          intensity: clamp01(0.38 + Math.abs(div) * 0.72),
          origin: `feedback:${attribution.outcomeKind}:${attribution.externalFactor ?? 'self'}`,
          targetId: attribution.targetId,
          memorySummary: `Неудача: ${note.slice(0, 48)}`,
        });
      }
    }
  }
}

// ============================================================================
// 6. UNIFIED MEME PRACTICE, MASTERY & CULTURAL CARD BRIDGE
// ============================================================================

/**
 * Record real practical application of a meme (speech, card, cooperative act, craft, patrol).
 * Fixes the dead `applications` counter in ActorCommState.memes so memes reach
 * `acquired -> practiced -> mastered`, AND bridges `Subject.culture.acquiredCulturalCards`
 * into `subject.actionCardRepertoire`!
 */
export function recordMemeApplication(
  state: WorldState,
  subject: Subject,
  tags: string[],
  success = true,
): void {
  if (state.ablation?.rzxMemesEnabled === false || tags.length === 0) return;
  const tagSet = new Set(tags.map((t) => t.toLowerCase()));

  // 1. Progress RelationalCommunication memes (detected -> partial -> acquired -> practiced -> mastered)
  type RcMemeShape = {
    id?: string;
    tag?: string;
    state: string;
    exposures: number;
    applications?: number;
    strength: number;
    lastTick: number;
  };
  const rcActors = (state.relationalComm as { actors?: Record<string, { memes?: Record<string, RcMemeShape> }> } | undefined)?.actors;
  const rcActor = rcActors?.[subject.id];
  if (rcActor?.memes) {
    for (const meme of Object.values(rcActor.memes)) {
      const mTag = (meme.tag ?? '').toLowerCase();
      const mId = (meme.id ?? '').toLowerCase();
      const matched =
        tagSet.has(mTag) ||
        tagSet.has(mId) ||
        Array.from(tagSet).some((t) => mTag.includes(t) || t.includes(mTag) || mId.includes(t));
      if (!matched) continue;

      if (meme.state === 'absent') {
        meme.state = 'detected';
        meme.exposures = Math.max(1, meme.exposures + 1);
      } else if (meme.state === 'detected' || meme.state === 'partial') {
        meme.exposures += 1;
        meme.strength = clamp01(meme.strength + (success ? 0.14 : 0.05));
        if (meme.strength >= 0.48) meme.state = 'acquired';
      } else if (meme.state === 'acquired' || meme.state === 'practiced' || meme.state === 'mastered') {
        meme.applications = (meme.applications ?? 0) + 1;
        meme.strength = clamp01(meme.strength + (success ? 0.08 : 0.02));
        meme.lastTick = state.tick;
        if (meme.state === 'acquired' && meme.applications >= 1) {
          meme.state = 'practiced';
        }
        if (meme.state === 'practiced' && meme.applications >= 3 && meme.strength >= 0.78) {
          meme.state = 'mastered';
        }
      }
    }
  }

  // 2. Progress Cultural memes & unlock acquiredCulturalCards into actionCardRepertoire (without instant max mastery!)
  if (subject.culture?.memes) {
    for (const cm of Object.values(subject.culture.memes)) {
      const mid = cm.memeId.toLowerCase();
      const matched = Array.from(tagSet).some((t) => mid.includes(t) || t.includes(mid));
      if (matched && (cm.stage === 'understood' || cm.stage === 'acquired')) {
        cm.familiarity = clamp01(cm.familiarity + (success ? 0.08 : 0.03));
        cm.adoption = clamp01(cm.adoption + (success ? 0.07 : 0.02));
        cm.lastTick = state.tick;
        if (cm.familiarity >= 0.65 && cm.adoption >= 0.55) {
          cm.stage = 'acquired';
        }
      }
    }
  }

  // 3. Bridge Subject.culture.acquiredCulturalCards -> Subject.actionCardRepertoire
  if (
    state.ablation?.npcCardAcquisitionEnabled !== false &&
    subject.culture?.acquiredCulturalCards &&
    subject.culture.acquiredCulturalCards.length > 0
  ) {
    if (!subject.actionCardRepertoire) subject.actionCardRepertoire = [];
    for (const cardId of subject.culture.acquiredCulturalCards) {
      if (!subject.actionCardRepertoire.includes(cardId)) {
        subject.actionCardRepertoire.push(cardId);
      }
    }
  }
}

export function mapOutcomeKindToScore(kind: ExecutionOutcomeKind): number {
  switch (kind) {
    case 'success':
      return 0.88;
    case 'partial_success':
      return 0.62;
    case 'neutral':
    case 'unobserved':
      return 0.5;
    case 'interrupted':
    case 'retreated':
      return 0.36;
    case 'blocked':
    case 'refused':
    case 'intervened':
      return 0.28;
    case 'unexpected':
      return 0.24;
    case 'failure':
      return 0.14;
  }
}
