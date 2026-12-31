/**
 * RZX — Unified Social Epistemics, Asymmetric Reputation, Emergent Justice,
 * Graduated L1-L4 Escalation, Cultural Tradition Learning, Fear Imprints,
 * 4-Channel Fear Propagation & Social Information Buffer.
 *
 * Strictly coupled to the existing RZX causal cycle:
 * World Event -> Perception -> Memory -> Claim/Evidence -> Epistemic & Emotional Buffer
 *   -> RZX State -> Card Selection (with asymmetric compatibility) -> Action -> Feedback.
 */

import { hashString } from './rzx';
import {
  commitExecutionFeedback,
  ingestCognitiveSignal,
  isFleeingIntent,
  recordMemeApplication,
  requestNpcDirective,
  submitIntentProposal,
} from './brainCore';
import {
  ALL_SOCIAL_CARDS,
  SOCIAL_CARD_BY_ID,
  resolveCardCompatibility,
  type CardRelationKind,
  type SocialBehaviorCard,
  type TraditionAcquisitionState,
} from './socialFriendshipCards';
import type { SpeciesId, Subject, Vec2, WorldState } from './types';
import { finalizeNpcDeathCleanup } from './physicalCargoAndOwnership';
import {
  evaluateHesolSocialCardBonus,
  triggerEmotionalReaction,
} from './hesolEmotions';
import {
  emitSemanticMessage,
  ensureActorCommState,
  ensureRelationalCommState,
  performIntroductionAct,
} from './relationalCommunication';
import { getKnownDisplayNameFor } from './ucolAcoustics';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const detRand = (seed: number): number => {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

// ============================================================================
// 1. FOUR REALITY LEVELS: OBJECTIVE RECORD, EVIDENCE, CLAIMS, BELIEFS
// ============================================================================

export type EvidenceKind =
  | 'direct_observation'
  | 'physical_trace'
  | 'corpse_wound'
  | 'stolen_item'
  | 'document'
  | 'witness_testimony'
  | 'message';

export interface EpistemicEvidence {
  id: string;
  worldEventId: string;
  kind: EvidenceKind;
  location: Vec2;
  createdTick: number;
  reliability: number; // 0..1
  integrity: number; // 0..1 (decays / can be destroyed)
  discoveredByNpcIds: string[];
  summaryRu: string;
}

export type ClaimKind =
  | 'theft'
  | 'murder'
  | 'lying'
  | 'betrayal'
  | 'treaty_breach'
  | 'corruption'
  | 'cowardice'
  | 'insult'
  | 'threat_warning'
  | 'friendly_intent'
  | 'correction';

export interface SocialClaim {
  id: string;
  worldEventId?: string;
  kind: ClaimKind;
  authorNpcId: string;
  sourceNpcId: string; // direct sender in this hop
  subjectNpcId?: string;
  targetNpcIds: string[];
  contentRu: string;
  createdTick: number;
  hopChain: string[]; // provenance trail — 10 hops of 1 rumor != 10 independent witnesses!
  independentWitnessIds: string[];
  sourceConfidence: number; // 0..1
  distortionLevel: number; // 0..1
  emotionalCharge: number; // 0..1
  isTrueObjectively: boolean; // stored strictly for simulation audit — NEVER read directly by NPCs!
  evidenceIds: string[];
  retracted: boolean;
  exposedAsLie: boolean;
}

export type ClaimStance = 'believe' | 'doubt' | 'reject' | 'partial' | 'misunderstood' | 'forgotten';

export interface SubjectiveClaimBelief {
  claimId: string;
  holderNpcId: string;
  stance: ClaimStance;
  confidence: number; // 0..1
  emotionalImpact: number; // 0..1
  behavioralImpact: number; // 0..1
  verifiedByNpc: boolean;
  updatedTick: number;
}

export interface NpcEpistemicProfile {
  npcId: string;
  cognitiveReceptivity: number; // independent axis 1
  epistemicSkepticism: number; // independent axis 2
  sourceCredibility: Record<string, number>; // independent axis 3 (per source NPC!)
  falseAlarmsHeardFrom: Record<string, number>;
  confirmedWarningsFrom: Record<string, number>;
}

// ============================================================================
// 2. 10-AXIS ASYMMETRIC INDIVIDUAL REPUTATION
// ============================================================================

export interface NpcReputationVector {
  honesty: number;
  reliability: number;
  violence: number;
  courage: number;
  fairness: number;
  betrayal: number;
  competence: number;
  keepsPromises: number;
  aggression: number;
  generosity: number;
}

// ============================================================================
// 3. EMERGENT JUSTICE & L1-L4 GRADUATED ESCALATION
// ============================================================================

export type EscalationLevel = 'L1_personal' | 'L2_social' | 'L3_crime' | 'L4_political';

export type VerdictKind =
  | 'guilty'
  | 'acquitted'
  | 'insufficient_evidence'
  | 'unresolved'
  | 'mutual_accusation'
  | 'postponed'
  | 'retrial_required';

export type PunishmentKind =
  | 'warning'
  | 'compensation'
  | 'fine'
  | 'confiscation'
  | 'community_labor'
  | 'forced_labor'
  | 'imprisonment'
  | 'exile'
  | 'execution';

export type JusticeCaseStatus =
  | 'reported'
  | 'summons_issued'
  | 'defendant_refused'
  | 'defendant_fled'
  | 'escorting'
  | 'detained'
  | 'trial'
  | 'verdict_issued'
  | 'appealed'
  | 'closed';

export interface JusticeCase {
  id: string;
  hubId: string;
  level: EscalationLevel;
  objectiveSeverity: number; // 0..1 (independent from socialSalience!)
  socialSalience: number; // 0..1
  accuserId: string;
  defendantId: string;
  judgeId?: string;
  claimId: string;
  evidenceIds: string[];
  status: JusticeCaseStatus;
  verdict?: VerdictKind;
  punishment?: PunishmentKind;
  judgeCorrupted: boolean;
  verdictCorrectObjectively?: boolean; // audit only
  openedTick: number;
  resolvedTick?: number;
  prisonUntilTick?: number;
  appealCount: number;
  notes: string[];
}

export interface JudgeProfile {
  npcId: string;
  hubId: string;
  corruptionSusceptibility: number; // 0..1
  loyaltyToRuler: number; // 0..1
  biasBySpecies: Partial<Record<SpeciesId, number>>;
  casesDecided: number;
  wrongfulVerdicts: number;
}

// ============================================================================
// 4. FEAR IMPRINTS, 4-CHANNEL PROPAGATION & 4-LEVEL FEAR
// ============================================================================

export type FearChannel = 'verbal' | 'behavioral' | 'environmental' | 'collective';

export interface FearImprint {
  id: string;
  holderNpcId: string;
  threatTargetId: string; // specific NPC, hub, species, or event kind
  eventRef: string;
  sourceProvenance: string;
  initialIntensity: number;
  currentIntensity: number;
  emotionalValence: number; // -1..0
  threatAssociation: number; // 0..1
  recallFrequency: number;
  independentSourceIds: string[];
  sourceConfidence: number;
  recencyTick: number;
  socialReinforcement: number;
  fearPersistence: number;
  habituationLevel: number;
  interpretationHistory: string[];
}

export interface NpcFearState {
  individualFear: number;
  socialFear: number;
  collectivePanic: number;
  historicalFear: number;
  imprints: FearImprint[];
}

export interface CulturalTraditionMemory {
  cardId: string;
  state: TraditionAcquisitionState;
  originSourceId: string;
  confidence: number;
  timesUsed: number;
  timesRejected: number;
  lastUsedTick: number;
}

export interface SocialBufferOutcome {
  beliefUpdate: ClaimStance;
  beliefDelta: number;
  emotionalDelta: number;
  behavioralResponse: 'flee' | 'investigate' | 'warn_others' | 'defend' | 'ignore' | 'reassure';
  bufferReasonRu: string;
}

export interface SocialCausalTraceEntry {
  tick: number;
  npcId: string;
  stage: 'event' | 'claim' | 'belief' | 'accusation' | 'defense' | 'justice' | 'friendship' | 'undead_hazard' | 'fear' | 'panic' | 'tradition';
  summaryRu: string;
}

export interface SocialEpistemicsAblation {
  culturalCompatibility?: boolean;
  cardConflictRelations?: boolean;
  friendshipCards?: boolean;
  socialEpistemics?: boolean;
  rumorPropagation?: boolean;
  fearImprint?: boolean;
  behavioralFear?: boolean;
  collectivePanic?: boolean;
  judicialSystem?: boolean;
  reputationFeedback?: boolean;
  rzxSocialIntegration?: boolean;
}

export interface SocialEpistemicsState {
  version: number;
  epistemicProfiles: Record<string, NpcEpistemicProfile>;
  reputation: Record<string, Record<string, NpcReputationVector>>; // observerId -> subjectId -> vec
  claims: SocialClaim[];
  evidence: EpistemicEvidence[];
  beliefs: Record<string, SubjectiveClaimBelief[]>; // npcId -> beliefs
  judges: Record<string, JudgeProfile>; // hubId -> judge
  cases: JusticeCase[];
  fearByNpc: Record<string, NpcFearState>;
  traditionsByNpc: Record<string, Record<string, CulturalTraditionMemory>>; // npcId -> cardId -> mem
  recentCardsByNpc: Record<string, string[]>;
  causalTraces: SocialCausalTraceEntry[];
  telemetry: {
    claimsCreated: number;
    claimsRetelled: number;
    liesExposed: number;
    verificationsPerformed: number;
    accusationsMade: number;
    defensesMade: number;
    casesOpened: number;
    verdictsGuilty: number;
    verdictsAcquitted: number;
    wrongfulVerdicts: number;
    corruptDecisions: number;
    appealsFiled: number;
    imprisonments: number;
    exiles: number;
    executions: number;
    friendshipActions: number;
    undeadHazardInjuries: number;
    undeadHazardDeaths: number;
    traditionsLearned: number;
    compatibilityConflicts: number;
    fearImprintsCreated: number;
    fearPropagatedVerbal: number;
    fearPropagatedBehavioral: number;
    fearPropagatedEnvironmental: number;
    collectivePanicEpisodes: number;
  };
  lastStepTick: number;
}

function emptyReputation(): NpcReputationVector {
  return {
    honesty: 0.5,
    reliability: 0.5,
    violence: 0.2,
    courage: 0.5,
    fairness: 0.5,
    betrayal: 0.05,
    competence: 0.5,
    keepsPromises: 0.5,
    aggression: 0.25,
    generosity: 0.5,
  };
}

export function ensureSocialEpistemicsState(state: WorldState): SocialEpistemicsState {
  const holder = state as unknown as { socialEpistemics?: SocialEpistemicsState };
  if (!holder.socialEpistemics) {
    holder.socialEpistemics = {
      version: 1,
      epistemicProfiles: {},
      reputation: {},
      claims: [],
      evidence: [],
      beliefs: {},
      judges: {},
      cases: [],
      fearByNpc: {},
      traditionsByNpc: {},
      recentCardsByNpc: {},
      causalTraces: [],
      telemetry: {
        claimsCreated: 0,
        claimsRetelled: 0,
        liesExposed: 0,
        verificationsPerformed: 0,
        accusationsMade: 0,
        defensesMade: 0,
        casesOpened: 0,
        verdictsGuilty: 0,
        verdictsAcquitted: 0,
        wrongfulVerdicts: 0,
        corruptDecisions: 0,
        appealsFiled: 0,
        imprisonments: 0,
        exiles: 0,
        executions: 0,
        friendshipActions: 0,
        undeadHazardInjuries: 0,
        undeadHazardDeaths: 0,
        traditionsLearned: 0,
        compatibilityConflicts: 0,
        fearImprintsCreated: 0,
        fearPropagatedVerbal: 0,
        fearPropagatedBehavioral: 0,
        fearPropagatedEnvironmental: 0,
        collectivePanicEpisodes: 0,
      },
      lastStepTick: 0,
    };
  }
  return holder.socialEpistemics;
}

function getAblation(state: WorldState): SocialEpistemicsAblation {
  return ((state.ablation as unknown as { socialEpistemics?: SocialEpistemicsAblation })?.socialEpistemics) ?? {};
}

function pushTrace(se: SocialEpistemicsState, tick: number, npcId: string, stage: SocialCausalTraceEntry['stage'], summaryRu: string): void {
  se.causalTraces.push({ tick, npcId, stage, summaryRu });
  if (se.causalTraces.length > 180) se.causalTraces.splice(0, se.causalTraces.length - 120);
}

export function ensureEpistemicProfile(state: WorldState, npc: Subject): NpcEpistemicProfile {
  const se = ensureSocialEpistemicsState(state);
  if (!se.epistemicProfiles[npc.id]) {
    const r1 = detRand(state.seed + hashString(npc.id) + 17);
    const r2 = detRand(state.seed + hashString(npc.id) + 31);
    se.epistemicProfiles[npc.id] = {
      npcId: npc.id,
      cognitiveReceptivity: Number(clamp01(0.32 + r1 * 0.56).toFixed(2)),
      epistemicSkepticism: Number(clamp01(0.22 + r2 * 0.62).toFixed(2)),
      sourceCredibility: {},
      falseAlarmsHeardFrom: {},
      confirmedWarningsFrom: {},
    };
  }
  return se.epistemicProfiles[npc.id];
}

export function getOrCreateReputation(state: WorldState, observerId: string, subjectId: string): NpcReputationVector {
  const se = ensureSocialEpistemicsState(state);
  se.reputation[observerId] ??= {};
  if (!se.reputation[observerId][subjectId]) {
    se.reputation[observerId][subjectId] = emptyReputation();
  }
  return se.reputation[observerId][subjectId];
}

export function ensureNpcFear(state: WorldState, npcId: string): NpcFearState {
  const se = ensureSocialEpistemicsState(state);
  if (!se.fearByNpc[npcId]) {
    se.fearByNpc[npcId] = {
      individualFear: 0,
      socialFear: 0,
      collectivePanic: 0,
      historicalFear: 0,
      imprints: [],
    };
  }
  return se.fearByNpc[npcId];
}

// ============================================================================
// 5. CLAIMS, EVIDENCE, SOCIAL INFORMATION BUFFER & VERIFICATION
// ============================================================================

export function registerEvidence(
  state: WorldState,
  opts: {
    worldEventId: string;
    kind: EvidenceKind;
    location: Vec2;
    reliability: number;
    summaryRu: string;
    discovererId?: string;
  },
): EpistemicEvidence {
  const se = ensureSocialEpistemicsState(state);
  const ev: EpistemicEvidence = {
    id: `ev-${state.nextId++}`,
    worldEventId: opts.worldEventId,
    kind: opts.kind,
    location: { ...opts.location },
    createdTick: state.tick,
    reliability: clamp01(opts.reliability),
    integrity: 1,
    discoveredByNpcIds: opts.discovererId ? [opts.discovererId] : [],
    summaryRu: opts.summaryRu,
  };
  se.evidence.push(ev);
  if (se.evidence.length > 140) se.evidence.shift();
  return ev;
}

export function emitSocialClaim(
  state: WorldState,
  opts: {
    kind: ClaimKind;
    authorNpcId: string;
    sourceNpcId?: string;
    subjectNpcId?: string;
    targetNpcIds: string[];
    contentRu: string;
    worldEventId?: string;
    isTrueObjectively: boolean;
    sourceConfidence?: number;
    distortionLevel?: number;
    emotionalCharge?: number;
    evidenceIds?: string[];
    hopChain?: string[];
    independentWitnessIds?: string[];
  },
): SocialClaim {
  const se = ensureSocialEpistemicsState(state);
  const srcId = opts.sourceNpcId ?? opts.authorNpcId;
  const claim: SocialClaim = {
    id: `clm-${state.nextId++}`,
    worldEventId: opts.worldEventId,
    kind: opts.kind,
    authorNpcId: opts.authorNpcId,
    sourceNpcId: srcId,
    subjectNpcId: opts.subjectNpcId,
    targetNpcIds: opts.targetNpcIds,
    contentRu: opts.contentRu,
    createdTick: state.tick,
    hopChain: opts.hopChain ? [...opts.hopChain] : [opts.authorNpcId],
    independentWitnessIds: opts.independentWitnessIds ? [...opts.independentWitnessIds] : [opts.authorNpcId],
    sourceConfidence: clamp01(opts.sourceConfidence ?? 0.78),
    distortionLevel: clamp01(opts.distortionLevel ?? 0),
    emotionalCharge: clamp01(opts.emotionalCharge ?? (opts.kind === 'murder' || opts.kind === 'threat_warning' ? 0.75 : 0.4)),
    isTrueObjectively: opts.isTrueObjectively,
    evidenceIds: opts.evidenceIds ?? [],
    retracted: false,
    exposedAsLie: false,
  };
  se.claims.push(claim);
  if (se.claims.length > 160) se.claims.shift();
  se.telemetry.claimsCreated += 1;
  pushTrace(se, state.tick, opts.authorNpcId, opts.kind === 'theft' || opts.kind === 'murder' || opts.kind === 'betrayal' ? 'accusation' : 'claim', opts.contentRu);
  return claim;
}

/**
 * Unified Social Information Buffer + Epistemic Evaluation.
 * Produces 3 INDEPENDENT outcomes: beliefUpdate, emotionalDelta, behavioralResponse!
 */
export function evaluateClaimThroughSocialBuffer(
  state: WorldState,
  recipient: Subject,
  claim: SocialClaim,
  localContradictoryWitness = false,
): SocialBufferOutcome {
  const se = ensureSocialEpistemicsState(state);
  const abl = getAblation(state);
  const prof = ensureEpistemicProfile(state, recipient);
  const rep = getOrCreateReputation(state, recipient.id, claim.sourceNpcId);
  const rel = recipient.relations[claim.sourceNpcId];
  const baseCred = prof.sourceCredibility[claim.sourceNpcId] ?? (rel?.trust ?? 0.5);
  const falseAlarms = prof.falseAlarmsHeardFrom[claim.sourceNpcId] ?? 0;
  const confirmed = prof.confirmedWarningsFrom[claim.sourceNpcId] ?? 0;
  const cred = clamp01(baseCred * 0.65 + rep.honesty * 0.2 + rep.reliability * 0.15 + confirmed * 0.08 - falseAlarms * 0.14);

  // Deduplicate provenance: 10 retellings of 1 rumor != 10 independent witnesses!
  const indepCount = new Set(claim.independentWitnessIds).size;
  const witnessBoost = Math.min(0.4, (indepCount - 1) * 0.14);
  const evBoost = claim.evidenceIds.length > 0 ? Math.min(0.28, claim.evidenceIds.length * 0.14) : 0;
  const contraPenalty = localContradictoryWitness ? 0.34 : 0;
  const rzxOpen = abl.rzxSocialIntegration === false ? 0.5 : (recipient.rzx?.prefrontal?.focus ?? 0.5);

  const beliefScore = clamp01(
    cred * 0.45 +
    claim.sourceConfidence * 0.22 +
    witnessBoost +
    evBoost +
    prof.cognitiveReceptivity * 0.18 -
    prof.epistemicSkepticism * 0.28 -
    claim.distortionLevel * 0.2 -
    contraPenalty,
  );

  // Emotional impact stays SEPARATE from epistemic belief!
  // Low-credibility frightening claims can STILL scare the recipient.
  const emotionalDelta = clamp01(
    claim.emotionalCharge * (0.35 + prof.cognitiveReceptivity * 0.35 + cred * 0.25 + (indepCount > 1 ? 0.18 : 0)) -
    (localContradictoryWitness ? 0.15 : 0),
  );

  let stance: ClaimStance;
  if (abl.socialEpistemics === false) {
    stance = 'believe';
  } else if (beliefScore >= 0.62) {
    stance = 'believe';
  } else if (beliefScore >= 0.42) {
    stance = 'partial';
  } else if (beliefScore >= 0.25) {
    stance = 'doubt';
  } else {
    stance = 'reject';
  }

  let behavioralResponse: SocialBufferOutcome['behavioralResponse'];
  if (claim.kind === 'threat_warning' && emotionalDelta >= 0.62 && (stance === 'believe' || indepCount >= 2)) {
    behavioralResponse = 'flee';
  } else if (stance === 'doubt' || (localContradictoryWitness && claim.emotionalCharge > 0.45)) {
    behavioralResponse = 'investigate';
  } else if (stance === 'believe' && claim.kind === 'threat_warning' && rzxOpen >= 0.5) {
    behavioralResponse = 'warn_others';
  } else if (claim.kind === 'theft' || claim.kind === 'murder' || claim.kind === 'betrayal') {
    behavioralResponse = stance === 'believe' ? 'defend' : 'investigate';
  } else if (claim.kind === 'correction') {
    behavioralResponse = 'reassure';
  } else {
    behavioralResponse = 'ignore';
  }

  se.beliefs[recipient.id] ??= [];
  const existing = se.beliefs[recipient.id].find((b) => b.claimId === claim.id);
  const bel: SubjectiveClaimBelief = {
    claimId: claim.id,
    holderNpcId: recipient.id,
    stance,
    confidence: Number(beliefScore.toFixed(2)),
    emotionalImpact: Number(emotionalDelta.toFixed(2)),
    behavioralImpact: behavioralResponse === 'ignore' ? 0 : 0.6,
    verifiedByNpc: false,
    updatedTick: state.tick,
  };
  if (existing) Object.assign(existing, bel);
  else se.beliefs[recipient.id].push(bel);
  if (se.beliefs[recipient.id].length > 36) se.beliefs[recipient.id].shift();

  // Apply independent emotional update (fear!) via typed CognitiveSignal even when factual belief is low
  if (claim.kind === 'threat_warning' || claim.kind === 'murder') {
    const fState = ensureNpcFear(state, recipient.id);
    fState.socialFear = clamp01(fState.socialFear + emotionalDelta * 0.42);
    if (abl.rzxSocialIntegration !== false && recipient.rzx?.limbic) {
      ingestCognitiveSignal(
        recipient,
        {
          kind: 'SocialWarningReceived',
          sourceId: claim.authorNpcId,
          sourceModule: 'socialEpistemicsJustice',
          intensity: clamp01(emotionalDelta),
          confidence: beliefScore,
          threatHint: emotionalDelta * 0.28,
          arousalHint: emotionalDelta * 0.22,
          valenceHint: -emotionalDelta * 0.18,
          contextTag: `claim:${claim.kind}`,
          tick: state.tick,
        },
        state.ablation?.rzxLimbicEnabled !== false,
      );
    }
  }

  // Route SocialBuffer behavioralResponse directly into unified Intent Proposal / Arbitration!
  if (abl.rzxSocialIntegration !== false && behavioralResponse !== 'ignore' && recipient.rzx) {
    const proposalByResp: Record<
      Exclude<SocialBufferOutcome['behavioralResponse'], 'ignore'>,
      { actionKind: Subject['rzx']['sharedIntent']['actionKind']; cat: 'retreat' | 'explore' | 'communicate' | 'defend' | 'social'; goal: string; urg: number }
    > = {
      flee: { actionKind: 'withdraw', cat: 'retreat', goal: `Уход от угрозы (${claim.contentRu.slice(0, 36)})`, urg: 0.85 },
      investigate: { actionKind: 'observe', cat: 'explore', goal: `Проверка сведений (${claim.contentRu.slice(0, 36)})`, urg: 0.56 },
      warn_others: { actionKind: 'converse', cat: 'communicate', goal: `Предупредить соседей (${claim.contentRu.slice(0, 36)})`, urg: 0.68 },
      defend: { actionKind: 'patrol', cat: 'defend', goal: `Охрана и готовность (${claim.contentRu.slice(0, 36)})`, urg: 0.72 },
      reassure: { actionKind: 'converse', cat: 'social', goal: `Успокоить соседей (${claim.contentRu.slice(0, 36)})`, urg: 0.48 },
    };
    const spec = proposalByResp[behavioralResponse];
    submitIntentProposal(recipient, {
      proposerModule: 'socialBuffer',
      actionKind: spec.actionKind,
      intentCategory: spec.cat,
      goal: spec.goal,
      targetId: claim.subjectNpcId ?? claim.authorNpcId,
      urgency: spec.urg,
      priority: clamp01(0.45 + emotionalDelta * 0.4),
      risk: behavioralResponse === 'defend' ? 0.45 : 0.15,
      confidence: clamp01(beliefScore),
      expectedOutcome: 0.7,
      interruptible: true,
      motivationBasis: `social-buffer:${behavioralResponse}`,
      origin: behavioralResponse === 'flee' || behavioralResponse === 'defend' ? 'crisis' : 'social',
      createdTick: state.tick,
      expiresTick: state.tick + 24,
    });
  }

  // Asymmetric reputation update — ONLY through propagated claims/beliefs, never global World Record!
  if (abl.reputationFeedback !== false && claim.subjectNpcId && (stance === 'believe' || stance === 'partial')) {
    const sRep = getOrCreateReputation(state, recipient.id, claim.subjectNpcId);
    const w = stance === 'believe' ? 0.14 : 0.06;
    if (claim.kind === 'theft') sRep.honesty = clamp01(sRep.honesty - w);
    else if (claim.kind === 'murder') sRep.violence = clamp01(sRep.violence + w * 1.4);
    else if (claim.kind === 'lying') sRep.honesty = clamp01(sRep.honesty - w * 1.2);
    else if (claim.kind === 'betrayal') sRep.betrayal = clamp01(sRep.betrayal + w * 1.3);
    else if (claim.kind === 'friendly_intent') sRep.generosity = clamp01(sRep.generosity + w * 0.8);
  }

  pushTrace(
    se,
    state.tick,
    recipient.id,
    'belief',
    `Убежд=${stance} (${Math.round(beliefScore * 100)}%), эмоции=${Math.round(emotionalDelta * 100)}%, реакция=${behavioralResponse} [${claim.contentRu}]`,
  );

  return {
    beliefUpdate: stance,
    beliefDelta: Number(beliefScore.toFixed(2)),
    emotionalDelta: Number(emotionalDelta.toFixed(2)),
    behavioralResponse,
    bufferReasonRu: `cred=${cred.toFixed(2)}, indep=${indepCount}, falseAlarms=${falseAlarms}, contra=${localContradictoryWitness}`,
  };
}

export function retellSocialClaim(
  state: WorldState,
  reteller: Subject,
  originalClaimId: string,
  toNpc: Subject,
  addIndependentWitness = false,
): SocialClaim | null {
  const se = ensureSocialEpistemicsState(state);
  if (getAblation(state).rumorPropagation === false) return null;
  const orig = se.claims.find((c) => c.id === originalClaimId);
  if (!orig || orig.hopChain.length >= 6) return null; // prevent infinite rumor loops!
  if (orig.hopChain.includes(toNpc.id)) return null;

  const newIndep = addIndependentWitness
    ? Array.from(new Set([...orig.independentWitnessIds, reteller.id]))
    : [...orig.independentWitnessIds]; // retelling does NOT create an independent witness!
  const nextClaim = emitSocialClaim(state, {
    kind: orig.kind,
    authorNpcId: orig.authorNpcId,
    sourceNpcId: reteller.id,
    subjectNpcId: orig.subjectNpcId,
    targetNpcIds: [toNpc.id],
    contentRu: orig.contentRu,
    worldEventId: orig.worldEventId,
    isTrueObjectively: orig.isTrueObjectively,
    sourceConfidence: clamp01(orig.sourceConfidence * 0.92),
    distortionLevel: clamp01(orig.distortionLevel + 0.08),
    emotionalCharge: orig.emotionalCharge,
    evidenceIds: [...orig.evidenceIds],
    hopChain: [...orig.hopChain, reteller.id],
    independentWitnessIds: newIndep,
  });
  se.telemetry.claimsRetelled += 1;
  evaluateClaimThroughSocialBuffer(state, toNpc, nextClaim);
  return nextClaim;
}

export function verifyClaimWithEvidence(state: WorldState, verifier: Subject, claimId: string): { verified: boolean; outcomeRu: string } {
  const se = ensureSocialEpistemicsState(state);
  const claim = se.claims.find((c) => c.id === claimId);
  if (!claim) return { verified: false, outcomeRu: 'утверждение не найдено' };
  se.telemetry.verificationsPerformed += 1;

  const availEv = se.evidence.filter(
    (e) =>
      e.worldEventId === claim.worldEventId ||
      claim.evidenceIds.includes(e.id),
  );
  const strongEv = availEv.some((e) => e.integrity > 0.4 && e.reliability > 0.55);
  const prof = ensureEpistemicProfile(state, verifier);

  if (!claim.isTrueObjectively && strongEv) {
    claim.exposedAsLie = true;
    se.telemetry.liesExposed += 1;
    prof.falseAlarmsHeardFrom[claim.authorNpcId] = (prof.falseAlarmsHeardFrom[claim.authorNpcId] ?? 0) + 1;
    const rep = getOrCreateReputation(state, verifier.id, claim.authorNpcId);
    rep.honesty = clamp01(rep.honesty - 0.28);
    rep.reliability = clamp01(rep.reliability - 0.2);
    pushTrace(se, state.tick, verifier.id, 'belief', `Разоблачена ложь автора ${claim.authorNpcId} по утверждению ${claim.id}`);
    return { verified: true, outcomeRu: 'ложь разоблачена по доказательствам' };
  }
  if (claim.isTrueObjectively && strongEv) {
    prof.confirmedWarningsFrom[claim.authorNpcId] = (prof.confirmedWarningsFrom[claim.authorNpcId] ?? 0) + 1;
    const rep = getOrCreateReputation(state, verifier.id, claim.authorNpcId);
    rep.honesty = clamp01(rep.honesty + 0.16);
    rep.reliability = clamp01(rep.reliability + 0.12);
    return { verified: true, outcomeRu: 'утверждение подтверждено доказательствами' };
  }
  return { verified: false, outcomeRu: 'недостаточно доказательств для окончательной проверки' };
}

// ============================================================================
// 6. EMERGENT JUSTICE (JUDGE, TRIAL, 7 VERDICTS, 9 PUNISHMENTS, L1-L4)
// ============================================================================

export function appointHubJudge(state: WorldState, hubId: string, candidateId?: string): JudgeProfile | null {
  const se = ensureSocialEpistemicsState(state);
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) return null;
  const npc = candidateId
    ? state.subjects.find((s) => s.id === candidateId && s.alive)
    : state.subjects.find((s) => s.alive && s.homeHubId === hubId && s.id !== hub.leaderId);
  if (!npc) return null;
  const r = detRand(state.seed + hashString(npc.id) + 55);
  const judge: JudgeProfile = {
    npcId: npc.id,
    hubId,
    corruptionSusceptibility: Number(clamp01(r * 0.75).toFixed(2)),
    loyaltyToRuler: Number(clamp01(0.35 + (npc.loyalty ?? 0.6) * 0.5).toFixed(2)),
    biasBySpecies: {},
    casesDecided: 0,
    wrongfulVerdicts: 0,
  };
  se.judges[hubId] = judge;
  return judge;
}

export function openJusticeCase(
  state: WorldState,
  opts: {
    hubId: string;
    accuserId: string;
    defendantId: string;
    claimId: string;
    objectiveSeverity: number;
    socialSalience: number;
    evidenceIds?: string[];
  },
): JusticeCase {
  const se = ensureSocialEpistemicsState(state);
  const level: EscalationLevel =
    opts.objectiveSeverity >= 0.8 || opts.socialSalience >= 0.88
      ? 'L4_political'
      : opts.objectiveSeverity >= 0.55
        ? 'L3_crime'
        : opts.socialSalience >= 0.35 || opts.objectiveSeverity >= 0.25
          ? 'L2_social'
          : 'L1_personal';
  const judge = se.judges[opts.hubId] ?? appointHubJudge(state, opts.hubId);
  const jc: JusticeCase = {
    id: `case-${state.nextId++}`,
    hubId: opts.hubId,
    level,
    objectiveSeverity: clamp01(opts.objectiveSeverity),
    socialSalience: clamp01(opts.socialSalience),
    accuserId: opts.accuserId,
    defendantId: opts.defendantId,
    judgeId: judge?.npcId,
    claimId: opts.claimId,
    evidenceIds: opts.evidenceIds ?? [],
    status: level === 'L1_personal' ? 'reported' : 'summons_issued',
    judgeCorrupted: false,
    openedTick: state.tick,
    appealCount: 0,
    notes: [`Дело открыто (${level}), sev=${opts.objectiveSeverity.toFixed(2)}, sal=${opts.socialSalience.toFixed(2)}`],
  };
  se.cases.push(jc);
  if (se.cases.length > 90) se.cases.shift();
  se.telemetry.casesOpened += 1;
  pushTrace(se, state.tick, opts.defendantId, 'justice', `Открыто судебное дело ${jc.id} (${level})`);
  return jc;
}

export function resolveJusticeTrial(
  state: WorldState,
  caseId: string,
  opts: { bribeAmount?: number; forceBias?: boolean; defendantResponse?: 'appear' | 'refuse' | 'flee' } = {},
): JusticeCase | null {
  const se = ensureSocialEpistemicsState(state);
  if (getAblation(state).judicialSystem === false) return null;
  const jc = se.cases.find((c) => c.id === caseId);
  if (!jc) return null;
  const claim = se.claims.find((c) => c.id === jc.claimId);
  const judge = se.judges[jc.hubId] ?? appointHubJudge(state, jc.hubId);
  const def = state.subjects.find((s) => s.id === jc.defendantId);
  const hub = state.hubs.find((h) => h.id === jc.hubId);

  if (opts.defendantResponse === 'flee') {
    jc.status = 'defendant_fled';
    jc.notes.push('обвиняемый скрылся от охраны');
    return jc;
  }
  if (opts.defendantResponse === 'refuse') {
    jc.status = 'defendant_refused';
    jc.notes.push('обвиняемый отказался явиться (не считается автоматическим доказательством вины)');
    return jc;
  }

  const accRep = judge ? getOrCreateReputation(state, judge.npcId, jc.accuserId).honesty : 0.5;
  const defRep = judge ? getOrCreateReputation(state, judge.npcId, jc.defendantId).honesty : 0.5;
  const corrupted = Boolean(
    opts.forceBias || (judge && (opts.bribeAmount ?? 0) > 0 && judge.corruptionSusceptibility * 1.2 + (opts.bribeAmount ?? 0) * 0.05 > 0.55),
  );
  jc.judgeCorrupted = corrupted;
  if (corrupted) se.telemetry.corruptDecisions += 1;

  const evScore = Math.min(0.65, jc.evidenceIds.length * 0.25);
  // Judge decides from subjective beliefs, evidence & reputation — NEVER reads claim.isTrueObjectively directly!
  const guiltScore = clamp01(evScore + (accRep - defRep) * 0.45 + (corrupted ? -0.45 : 0.1));

  let verdict: VerdictKind;
  if (corrupted && claim?.isTrueObjectively) verdict = 'acquitted';
  else if (corrupted && !claim?.isTrueObjectively) verdict = 'guilty';
  else if (guiltScore >= 0.52) verdict = 'guilty';
  else if (guiltScore <= 0.24) verdict = 'acquitted';
  else verdict = 'insufficient_evidence';

  jc.verdict = verdict;
  jc.status = 'verdict_issued';
  jc.resolvedTick = state.tick;
  jc.verdictCorrectObjectively = claim
    ? (verdict === 'guilty' && claim.isTrueObjectively) || (verdict === 'acquitted' && !claim.isTrueObjectively)
    : undefined;

  if (judge) {
    judge.casesDecided += 1;
    if (jc.verdictCorrectObjectively === false) {
      judge.wrongfulVerdicts += 1;
      se.telemetry.wrongfulVerdicts += 1;
    }
  }

  if (verdict === 'guilty') {
    se.telemetry.verdictsGuilty += 1;
    const pun: PunishmentKind =
      jc.objectiveSeverity >= 0.85
        ? 'execution'
        : jc.objectiveSeverity >= 0.65
          ? 'imprisonment'
          : jc.objectiveSeverity >= 0.48
            ? 'exile'
            : jc.objectiveSeverity >= 0.25
              ? 'compensation'
              : 'warning';
    jc.punishment = pun;
    if (def && def.alive) {
      const nearestGuard = state.subjects.find(
        (g) => g.alive && g.isGuard && g.homeHubId === jc.hubId && !g.detainedUntilTick && g.id !== def.id,
      );
      if (pun === 'imprisonment') {
        const alreadyAtHolding = hub ? dist2(def.pos, hub.pos) <= 10 : true;
        if (alreadyAtHolding) {
          jc.prisonUntilTick = state.tick + 120;
          jc.status = 'detained';
          def.detainedUntilTick = jc.prisonUntilTick;
          def.detainedAtHubId = jc.hubId;
          se.telemetry.imprisonments += 1;
        } else if (nearestGuard && state.governance?.arrests) {
          jc.status = 'escorting';
          jc.notes.push(`Ожидается физическое задержание и конвой стражником ${nearestGuard.name}`);
          state.governance.arrests.push({
            id: `arr-j-${state.nextId++}`,
            guardId: nearestGuard.id,
            suspectId: def.id,
            hubId: jc.hubId,
            reason: `Приговор суда ${jc.id}: заключение`,
            startedTick: state.tick,
            status: 'approaching',
            orderedByLeaderId: jc.judgeId,
            leaderDecisionTick: state.tick,
            punishmentKind: 'imprisonment',
            severity: jc.objectiveSeverity,
          });
          requestNpcDirective(state, nearestGuard, {
            proposerModule: 'socialEpistemicsJustice',
            actionKind: 'patrol',
            intentCategory: 'arrest',
            goal: `Исполнение приговора суда: ${def.name}`,
            targetId: def.id,
            targetPos: { ...def.pos },
            urgency: 0.82,
            priority: 0.85,
            risk: 0.3,
            confidence: 0.85,
            expectedOutcome: 0.78,
            interruptible: true,
            motivationBasis: `justice-imprison:${jc.id}`,
            origin: 'mandate',
            forceOnCrisisReflex: true,
          });
          se.telemetry.imprisonments += 1;
        } else {
          jc.status = 'defendant_refused';
          jc.notes.push('Приговор вынесен, но нет свободной стражи для физического задержания');
        }
      } else if (pun === 'exile') {
        const exitPos = hub ? { x: hub.pos.x + 180, z: hub.pos.z + 140 } : { x: def.pos.x + 180, z: def.pos.z + 140 };
        if (nearestGuard && state.governance?.arrests) {
          jc.status = 'escorting';
          requestNpcDirective(state, def, {
            proposerModule: 'socialEpistemicsJustice',
            actionKind: 'migrate',
            intentCategory: 'migrate',
            goal: `Изгнание из поселения (${jc.id})`,
            targetPos: exitPos,
            urgency: 0.88,
            priority: 0.9,
            risk: 0.25,
            confidence: 0.8,
            expectedOutcome: 0.55,
            interruptible: true,
            motivationBasis: `justice-exile:${jc.id}`,
            origin: 'mandate',
            forceOnCrisisReflex: true,
          });
          state.governance.arrests.push({
            id: `arr-ex-${state.nextId++}`,
            guardId: nearestGuard.id,
            suspectId: def.id,
            hubId: jc.hubId,
            reason: `Приговор суда ${jc.id}: изгнание`,
            startedTick: state.tick,
            status: 'approaching',
            orderedByLeaderId: jc.judgeId,
            leaderDecisionTick: state.tick,
            punishmentKind: 'exile',
            severity: jc.objectiveSeverity,
            targetExitPos: exitPos,
          });
          requestNpcDirective(state, nearestGuard, {
            proposerModule: 'socialEpistemicsJustice',
            actionKind: 'patrol',
            intentCategory: 'arrest',
            goal: `Конвоирование в изгнание: ${def.name}`,
            targetId: def.id,
            targetPos: { ...def.pos },
            urgency: 0.82,
            priority: 0.85,
            risk: 0.28,
            confidence: 0.85,
            expectedOutcome: 0.78,
            interruptible: true,
            motivationBasis: `justice-exile-escort:${jc.id}`,
            origin: 'mandate',
            forceOnCrisisReflex: true,
          });
          se.telemetry.exiles += 1;
        } else {
          requestNpcDirective(state, def, {
            proposerModule: 'socialEpistemicsJustice',
            actionKind: 'migrate',
            intentCategory: 'migrate',
            goal: `Уход в изгнание (${jc.id})`,
            targetPos: exitPos,
            urgency: 0.85,
            priority: 0.88,
            risk: 0.25,
            confidence: 0.78,
            expectedOutcome: 0.55,
            interruptible: true,
            motivationBasis: `justice-exile-self:${jc.id}`,
            origin: 'mandate',
            forceOnCrisisReflex: true,
          });
          jc.notes.push('Приговор к изгнанию объявлен: осуждённый должен покинуть поселение пешком (без телепортации)');
          se.telemetry.exiles += 1;
        }
      } else if (pun === 'execution') {
        if (nearestGuard || (hub && dist2(def.pos, hub.pos) <= 12)) {
          finalizeNpcDeathCleanup(state, def, `Казнь по приговору (дело ${jc.id})`);
          se.telemetry.executions += 1;
        } else {
          jc.status = 'defendant_fled';
          jc.notes.push('Нет стражи рядом для физического исполнения казни');
        }
      }

      // Localized observation only — distant uninformed NPCs are NOT touched!
      const refPos = hub?.pos ?? def.pos;
      const observers = state.subjects.filter(
        (s) => s.alive && s.id !== def.id && dist2(s.pos, refPos) <= 46,
      );
      if (observers.length > 0 && state.ablation?.punishmentSocialReactionEnabled !== false) {
        const punClaim = emitSocialClaim(state, {
          kind: jc.judgeCorrupted ? 'corruption' : 'threat_warning',
          authorNpcId: jc.judgeId ?? observers[0].id,
          subjectNpcId: def.id,
          targetNpcIds: observers.map((o) => o.id),
          contentRu: `Наказание ${pun} над ${def.name} (дело ${jc.id}${jc.judgeCorrupted ? ', подозрение в несправедливости' : ''})`,
          worldEventId: `justice:${jc.id}`,
          isTrueObjectively: true,
          sourceConfidence: 0.9,
          emotionalCharge: pun === 'execution' ? 0.85 : pun === 'imprisonment' || pun === 'exile' ? 0.65 : 0.35,
        });
        for (const obs of observers.slice(0, 10)) {
          evaluateClaimThroughSocialBuffer(state, obs, punClaim);
        }
      }
    }
  } else if (verdict === 'acquitted') {
    se.telemetry.verdictsAcquitted += 1;
  }

  pushTrace(se, state.tick, jc.defendantId, 'justice', `Вердикт: ${verdict}${jc.punishment ? `, наказание: ${jc.punishment}` : ''}${corrupted ? ' (коррупция/предвзятость)' : ''}`);
  return jc;
}

export function appealJusticeCase(state: WorldState, caseId: string): JusticeCase | null {
  const se = ensureSocialEpistemicsState(state);
  const jc = se.cases.find((c) => c.id === caseId);
  if (!jc) return null;
  jc.appealCount += 1;
  jc.status = 'appealed';
  jc.verdict = 'retrial_required';
  se.telemetry.appealsFiled += 1;
  jc.notes.push(`Апелляция #${jc.appealCount} подана на тике ${state.tick}`);
  return jc;
}

// ============================================================================
// 7. FRIENDSHIP EXECUTION, UNDEAD BIOLOGICAL DANGER & TRADITION LEARNING
// ============================================================================

export function executeSocialBehaviorCard(
  state: WorldState,
  actor: Subject,
  target: Subject,
  cardId: string,
): {
  ok: boolean;
  compatibility: { aToB: CardRelationKind; bToA: CardRelationKind; noteRu: string };
  damageDealt: number;
  targetDied: boolean;
  outcomeRu: string;
} {
  const se = ensureSocialEpistemicsState(state);
  const abl = getAblation(state);
  const card = SOCIAL_CARD_BY_ID[cardId];
  if (!card || abl.friendshipCards === false) {
    return { ok: false, compatibility: { aToB: 'contextual', bToA: 'contextual', noteRu: 'отключено' }, damageDealt: 0, targetDied: false, outcomeRu: 'карточка недоступна' };
  }

  const spA = actor.species ?? actor.biology?.species ?? 'human';
  const spB = target.species ?? target.biology?.species ?? 'human';
  const targetDefaultNorm: SocialBehaviorCard['baseCulturalNorm'] =
    spB === 'undead' ? 'necrotic' : spB === 'elf' ? 'bow' : spB === 'orc' ? 'strength' : 'handshake';

  const compat = abl.culturalCompatibility === false
    ? { aToB: 'compatible' as CardRelationKind, bToA: 'compatible' as CardRelationKind, noteRu: 'отключено' }
    : resolveCardCompatibility(card.id, `norm:${targetDefaultNorm}`, card.baseCulturalNorm, targetDefaultNorm);

  if (compat.bToA === 'offending' || compat.bToA === 'hostile_interpretation' || compat.bToA === 'contradictory') {
    se.telemetry.compatibilityConflicts += 1;
  }

  // Record recent card for anti-spam diversity (with ritualException!)
  se.recentCardsByNpc[actor.id] ??= [];
  se.recentCardsByNpc[actor.id].push(card.id);
  if (se.recentCardsByNpc[actor.id].length > 12) se.recentCardsByNpc[actor.id].shift();

  // Cultural tradition acquisition progression!
  se.traditionsByNpc[target.id] ??= {};
  const tMem = se.traditionsByNpc[target.id][card.id] ?? {
    cardId: card.id,
    state: 'absent' as TraditionAcquisitionState,
    originSourceId: actor.id,
    confidence: 0,
    timesUsed: 0,
    timesRejected: 0,
    lastUsedTick: state.tick,
  };
  if (compat.bToA === 'compatible' || compat.bToA === 'complementary' || compat.bToA === 'asymmetric_acceptance' || compat.bToA === 'alternative') {
    tMem.timesUsed += 1;
    tMem.confidence = clamp01(tMem.confidence + 0.25);
    const nextState: TraditionAcquisitionState =
      tMem.timesUsed >= 6 ? 'mastered' : tMem.timesUsed >= 4 ? 'practiced' : tMem.timesUsed >= 2 ? 'acquired' : tMem.confidence >= 0.4 ? 'partial' : 'detected';
    if (nextState !== tMem.state && nextState === 'acquired') se.telemetry.traditionsLearned += 1;
    tMem.state = nextState;
  } else {
    tMem.timesRejected += 1;
    if (tMem.state === 'absent') tMem.state = 'detected';
  }
  tMem.lastUsedTick = state.tick;
  se.traditionsByNpc[target.id][card.id] = tMem;

  // CRITICAL: Sincere undead friendship gestures physically harm living targets!
  let damageDealt = 0;
  let targetDied = false;
  if (card.biologicalDamageToLiving > 0 && spB !== 'undead') {
    damageDealt = card.biologicalDamageToLiving;
    target.integrity = clamp01(target.integrity - damageDealt);
    se.telemetry.undeadHazardInjuries += 1;
    if (target.integrity <= 0.02 && target.alive) {
      finalizeNpcDeathCleanup(state, target, `Гибель от некротического контакта (${card.id}) с ${actor.name}`);
      targetDied = true;
      se.telemetry.undeadHazardDeaths += 1;
    }
    registerFearImprint(state, target.id, actor.id, `card:${card.id}`, actor.id, Math.min(1, damageDealt * 2.2), 'behavioral');
    ingestCognitiveSignal(
      target,
      {
        kind: 'PhysicalInjuryReceived',
        sourceId: actor.id,
        sourceModule: 'socialEpistemicsJustice',
        intensity: clamp01(damageDealt * 2.4),
        confidence: 1,
        threatHint: Math.min(0.6, damageDealt * 1.8),
        valenceHint: -0.5,
        contextTag: `social-card-injury:${card.id}`,
        tick: state.tick,
      },
      state.ablation?.rzxLimbicEnabled !== false,
    );
    commitExecutionFeedback(state, actor, 0.72, 0.18, `Дружеский жест «${card.labelRu}» нанёс вред ${target.name}`, {
      outcomeKind: 'unexpected',
      selfCaused: false,
      externalFactor: 'biological_incompatibility',
      actionKind: 'converse',
      intentCategory: 'social',
      socialCardId: card.id,
      targetId: target.id,
    });
    pushTrace(
      se,
      state.tick,
      actor.id,
      'undead_hazard',
      `${actor.name} (${spA}) применил искренний дружеский жест «${card.labelRu}» к ${target.name} (${spB}): урон=${damageDealt.toFixed(2)}${targetDied ? ' (СМЕРТЬ!)' : ''}`,
    );
  } else {
    se.telemetry.friendshipActions += 1;
    const isOffense = compat.bToA === 'offending' || compat.bToA === 'hostile_interpretation';
    const relMod = isOffense ? -0.08 : card.trustDelta;
    if (target.relations[actor.id]) target.relations[actor.id].trust = clamp01(target.relations[actor.id].trust + relMod);
    if (actor.relations[target.id]) actor.relations[target.id].trust = clamp01(actor.relations[target.id].trust + card.trustDelta * 0.6);
    ingestCognitiveSignal(
      target,
      {
        kind: isOffense ? 'ConflictObserved' : 'PositiveInteractionExperienced',
        sourceId: actor.id,
        sourceModule: 'socialEpistemicsJustice',
        intensity: isOffense ? 0.35 : 0.3,
        confidence: 0.85,
        valenceHint: isOffense ? -0.18 : 0.16,
        opportunityHint: isOffense ? 0 : 0.12,
        contextTag: `social-card:${card.id}`,
        tick: state.tick,
      },
      state.ablation?.rzxLimbicEnabled !== false,
    );
    commitExecutionFeedback(state, actor, 0.68, isOffense ? 0.24 : 0.82, `Соц. жест «${card.labelRu}» → ${compat.bToA}`, {
      outcomeKind: isOffense ? 'refused' : 'success',
      selfCaused: true,
      actionKind: 'converse',
      intentCategory: 'social',
      socialCardId: card.id,
      targetId: target.id,
    });
    recordMemeApplication(state, actor, ['social', 'coop', card.baseCulturalNorm, card.id], !isOffense);
    // HESOL emotional consequences for BOTH actor and target on social/friendship card execution
    if (state.ablation?.hesolEnabled !== false) {
      if (isOffense) {
        triggerEmotionalReaction(state, target, {
          kind: compat.bToA === 'hostile_interpretation' ? 'anger' : 'offense',
          blendedWith: 'unease',
          intensity: 0.48,
          origin: `social_card:${card.id}`,
          targetId: actor.id,
          memorySummary: `Обидный жест «${card.labelRu}» от ${actor.name}`,
        });
        triggerEmotionalReaction(state, actor, {
          kind: 'embarrassment',
          blendedWith: 'disappointment',
          intensity: 0.36,
          origin: `social_card_rejected:${card.id}`,
          targetId: target.id,
        });
      } else {
        const isHumor = card.id.includes('funny') || card.id.includes('laugh') || card.id.includes('joke');
        const isApology = card.id.includes('apolog');
        const isIntimate = card.id.includes('hug') || card.id.includes('kiss') || card.id.includes('hand') || card.id.includes('dance');
        const isCompliment = card.id.includes('compliment') || card.id.includes('praise') || card.id.includes('thank');
        triggerEmotionalReaction(state, target, {
          kind: isApology ? 'relief' : isHumor ? 'amusement' : isCompliment ? 'gratitude' : isIntimate ? 'tenderness' : 'joy',
          intensity: clamp01(0.34 + card.trustDelta * 2.2),
          origin: `social_card:${card.id}`,
          targetId: actor.id,
          memorySummary: `Тёплый жест «${card.labelRu}»`,
          attenuateEnduring: isApology ? 'resentment' : undefined,
        });
        triggerEmotionalReaction(state, actor, {
          kind: isApology ? 'relief' : isHumor ? 'amusement' : isIntimate ? 'tenderness' : 'warmth',
          intensity: clamp01(0.28 + card.trustDelta * 1.8),
          origin: `social_card_performed:${card.id}`,
          targetId: target.id,
        });
      }
    }
    // Verbal / Name-acquaintance social cards physically emit through UCOL Spatial AOE!
    if (state.ablation?.relationalCommunicationEnabled !== false && state.ablation?.ucolAoeEnabled !== false) {
      if (card.id === 'fr_exchange_names') {
        performIntroductionAct(state, actor, target, 'introduce_self');
      } else if (card.id === 'fr_introduce_someone') {
        const third = state.subjects.find(
          (s) => s.alive && s.id !== actor.id && s.id !== target.id && dist2(s.pos, actor.pos) <= 28,
        );
        if (third) {
          performIntroductionAct(state, actor, target, 'introduce_third_party', {
            thirdParty: third,
          });
        } else {
          performIntroductionAct(state, actor, target, 'introduce_self');
        }
      } else if (
        card.id === 'fr_greet_by_name' ||
        card.id === 'fr_apologize' ||
        card.id === 'fr_sincere_compliment' ||
        card.id === 'fr_tell_funny_story' ||
        card.id === 'fr_make_laugh'
      ) {
        const rc = ensureRelationalCommState(state);
        const spComm = ensureActorCommState(rc, actor);
        const known = getKnownDisplayNameFor(spComm.knownPersons, target.id);
        emitSemanticMessage(state, actor, {
          category: card.id === 'fr_greet_by_name' ? 'social_acquaintance' : 'emotion_expression',
          speechAct:
            card.id === 'fr_greet_by_name'
              ? 'greet_by_name'
              : card.id === 'fr_apologize'
                ? 'apologize'
                : card.id === 'fr_sincere_compliment'
                  ? 'compliment'
                  : 'joke',
          intendedTargetIds: [target.id],
          calledName: known.knowsName ? known.label : undefined,
          emotionTone: card.id === 'fr_apologize' ? 'calm' : card.id === 'fr_tell_funny_story' || card.id === 'fr_make_laugh' ? 'joyful' : 'warm',
          urgency: 0.34,
          confidence: 0.8,
          tags: ['social', card.id],
          components: {
            actorId: actor.id,
            targetId: target.id,
            calledName: known.knowsName ? known.label : undefined,
          },
          summaryRu:
            card.id === 'fr_greet_by_name' && known.knowsName
              ? `Здравствуй, ${known.label}!`
              : card.id === 'fr_apologize'
                ? 'Прости, я был неправ.'
                : card.id === 'fr_sincere_compliment'
                  ? 'Ты отлично справляешься!'
                  : card.labelRu,
        });
      }
    }
    pushTrace(se, state.tick, actor.id, 'friendship', `Жест «${card.labelRu}» → ${target.name} (совместимость: ${compat.bToA})`);
  }

  return {
    ok: true,
    compatibility: compat,
    damageDealt,
    targetDied,
    outcomeRu: damageDealt > 0 ? `нанесён биологический урон (${damageDealt.toFixed(2)}) при искреннем дружеском жесте` : `совместимость=${compat.bToA}`,
  };
}

/**
 * Anti-spam card evaluation respecting RZX, cultural norms, biology & ritual exceptions.
 */
export function selectBestSocialCard(state: WorldState, actor: Subject, target: Subject): SocialBehaviorCard {
  const se = ensureSocialEpistemicsState(state);
  const spA = actor.species ?? actor.biology?.species ?? 'human';
  const recent = se.recentCardsByNpc[actor.id] ?? [];
  const learned = se.traditionsByNpc[actor.id] ?? {};

  const rcActors = (
    state.relationalComm as
      | { actors?: Record<string, { knownPersons?: Record<string, { knownName?: string; nameConfidence?: number }> }> }
      | undefined
  )?.actors;
  const knownRec = rcActors?.[actor.id]?.knownPersons?.[target.id];
  const knowsTargetName = Boolean(knownRec?.knownName && (knownRec.nameConfidence ?? 0) >= 0.35);

  let best = ALL_SOCIAL_CARDS[0];
  let bestScore = -999;
  for (const c of ALL_SOCIAL_CARDS) {
    if (c.family === 'accusation' || c.family === 'defense' || c.family === 'verification') continue;
    let score = 0.25;
    if (c.preferredSpecies.includes(spA)) score += 0.35;
    const mem = learned[c.id];
    if (mem && (mem.state === 'acquired' || mem.state === 'practiced' || mem.state === 'mastered')) score += 0.22;
    const repeats = recent.filter((id) => id === c.id).length;
    if (repeats > 0 && !c.ritualException) score -= repeats * 0.22;
    if (c.physicalContact && spA === 'elf') score -= 0.08;
    // Social name acquaintance awareness (never greet by name before knowing it!)
    if (c.id === 'fr_exchange_names' || c.id === 'fr_introduce_someone') {
      score += knowsTargetName ? -0.18 : 0.26;
    } else if (c.id === 'fr_greet_by_name') {
      score += knowsTargetName ? 0.18 : -0.35;
    }
    // HESOL emotional motivation for social cards (warmth, playfulness, amusement, apology, romance, rivalry)
    if (state.ablation?.hesolEnabled !== false && state.ablation?.hesolCardInfluenceEnabled !== false) {
      score += evaluateHesolSocialCardBonus(state, actor, target, c);
    }
    // Slight deterministic diversity from actor+target+tick so NPCs express varied traditions
    score += detRand(state.seed + hashString(actor.id) + hashString(target.id) + hashString(c.id) + Math.floor(state.tick / 12)) * 0.16;
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

// ============================================================================
// 8. FEAR IMPRINTS, REPEATED IMPRESSIONS & 4-CHANNEL PROPAGATION
// ============================================================================

export function registerFearImprint(
  state: WorldState,
  npcId: string,
  threatTargetId: string,
  eventRef: string,
  sourceProvenance: string,
  intensity: number,
  channel: FearChannel,
): FearImprint {
  const se = ensureSocialEpistemicsState(state);
  const abl = getAblation(state);
  const fState = ensureNpcFear(state, npcId);
  const existing = fState.imprints.find((im) => im.eventRef === eventRef && im.threatTargetId === threatTargetId);
  if (existing) {
    existing.recallFrequency += 1;
    existing.recencyTick = state.tick;
    if (!existing.independentSourceIds.includes(sourceProvenance)) {
      existing.independentSourceIds.push(sourceProvenance);
    }
    // Bounded reinforcement with habituation (NEVER infinite fear runaway!)
    const indBoost = existing.independentSourceIds.length > 1 ? 0.1 : 0.04;
    if (existing.recallFrequency > 5) {
      existing.habituationLevel = clamp01(existing.habituationLevel + 0.08);
      existing.currentIntensity = clamp01(existing.currentIntensity * 0.92);
    } else {
      existing.currentIntensity = clamp01(existing.currentIntensity + indBoost);
    }
    existing.interpretationHistory.push(`повтор #${existing.recallFrequency} (${channel})`);
    if (existing.interpretationHistory.length > 8) existing.interpretationHistory.shift();
    fState.individualFear = clamp01(Math.max(fState.individualFear, existing.currentIntensity));
    return existing;
  }

  const imp: FearImprint = {
    id: `fimp-${state.nextId++}`,
    holderNpcId: npcId,
    threatTargetId,
    eventRef,
    sourceProvenance,
    initialIntensity: clamp01(intensity),
    currentIntensity: clamp01(intensity),
    emotionalValence: -clamp01(intensity),
    threatAssociation: clamp01(intensity),
    recallFrequency: 1,
    independentSourceIds: [sourceProvenance],
    sourceConfidence: 0.72,
    recencyTick: state.tick,
    socialReinforcement: 0,
    fearPersistence: clamp01(0.45 + intensity * 0.45),
    habituationLevel: 0,
    interpretationHistory: [`первое впечатление (${channel})`],
  };
  fState.imprints.push(imp);
  if (fState.imprints.length > 18) fState.imprints.shift();
  se.telemetry.fearImprintsCreated += 1;

  if (abl.fearImprint !== false) {
    if (channel === 'verbal') {
      fState.socialFear = clamp01(fState.socialFear + intensity * 0.55);
      se.telemetry.fearPropagatedVerbal += 1;
    } else if (channel === 'behavioral') {
      fState.socialFear = clamp01(fState.socialFear + intensity * 0.5);
      se.telemetry.fearPropagatedBehavioral += 1;
    } else if (channel === 'environmental') {
      fState.individualFear = clamp01(fState.individualFear + intensity * 0.65);
      se.telemetry.fearPropagatedEnvironmental += 1;
    } else {
      fState.collectivePanic = clamp01(fState.collectivePanic + intensity * 0.6);
    }
    const npc = state.subjects.find((s) => s.id === npcId && s.alive);
    if (npc && abl.rzxSocialIntegration !== false) {
      const targetThreat = clamp01(fState.individualFear * 0.7 + fState.socialFear * 0.5);
      ingestCognitiveSignal(
        npc,
        {
          kind: channel === 'verbal' ? 'SocialWarningReceived' : channel === 'environmental' ? 'EnvironmentalShock' : 'ThreatPerceived',
          sourceId: sourceProvenance,
          sourceModule: 'socialEpistemicsJustice',
          intensity: clamp01(intensity),
          confidence: 0.85,
          threatHint: Math.max(0.08, targetThreat - npc.rzx.limbic.threat),
          arousalHint: intensity * 0.35,
          valenceHint: -intensity * 0.25,
          contextTag: `fear-imprint:${channel}`,
          tick: state.tick,
        },
        state.ablation?.rzxLimbicEnabled !== false,
      );
    }
  }
  pushTrace(se, state.tick, npcId, 'fear', `Отпечаток страха к «${threatTargetId}» (${channel}, int=${intensity.toFixed(2)})`);
  return imp;
}

export function stepFearPropagation(state: WorldState): void {
  const se = ensureSocialEpistemicsState(state);
  const abl = getAblation(state);
  // Uses unified isFleeingIntent (fixes dead actionKind === 'flee' check!)
  const fleeing = state.subjects.filter((s) => s.alive && isFleeingIntent(s.rzx?.sharedIntent));

  // Behavioral channel: observing fleeing NPCs propagates fear (without knowing original cause!)
  if (abl.behavioralFear !== false && fleeing.length > 0) {
    let panicTriggered = false;
    for (const f of fleeing.slice(0, 6)) {
      for (const observer of state.subjects) {
        if (!observer.alive || observer.id === f.id) continue;
        if (dist2(observer.pos, f.pos) > 36) continue;
        const fState = ensureNpcFear(state, observer.id);
        fState.socialFear = clamp01(fState.socialFear + 0.14);
        if (fState.socialFear >= 0.62 && abl.collectivePanic !== false) {
          fState.collectivePanic = clamp01(fState.collectivePanic + 0.25);
          panicTriggered = true;
          pushTrace(se, state.tick, observer.id, 'panic', `Коллективная паника от наблюдения бегства ${f.name}`);
        }
      }
    }
    if (panicTriggered) se.telemetry.collectivePanicEpisodes += 1;
  }

  // Environmental channel: nearby corpses create fear impressions in living observers
  const corpses = state.corpses ?? [];
  if (corpses.length > 0 && state.tick % 48 === 0) {
    for (const c of corpses.slice(-8)) {
      const obs = state.subjects.find(
        (s) => s.alive && (s.species ?? s.biology?.species ?? 'human') !== 'undead' && dist2(s.pos, c.pos) <= 26,
      );
      if (obs) {
        registerFearImprint(state, obs.id, 'corpse_site', `corpse:${c.id}`, obs.id, 0.42, 'environmental');
      }
    }
  }

  // Gradual decay & transition into historical fear memory
  for (const fState of Object.values(se.fearByNpc)) {
    fState.individualFear = clamp01(fState.individualFear * 0.96);
    fState.socialFear = clamp01(fState.socialFear * 0.94);
    fState.collectivePanic = clamp01(fState.collectivePanic * 0.9);
    if (fState.individualFear > 0.55) {
      fState.historicalFear = clamp01(fState.historicalFear + 0.01);
    }
  }
}

export function stepSocialEpistemicsJustice(state: WorldState, _dt: number): void {
  const se = ensureSocialEpistemicsState(state);
  if (state.tick - se.lastStepTick < 18) return;
  se.lastStepTick = state.tick;

  // 1. Ensure each living hub has an appointed judge NPC (ordinary citizen, non-omniscient)
  for (const hub of state.hubs) {
    const j = se.judges[hub.id];
    if (!j || !state.subjects.some((s) => s.id === j.npcId && s.alive)) {
      appointHubJudge(state, hub.id);
    }
  }

  // 2. Release imprisoned NPCs whose physical sentence expired
  for (const jc of se.cases) {
    if (jc.status === 'detained' && jc.prisonUntilTick && state.tick >= jc.prisonUntilTick) {
      jc.status = 'closed';
      jc.notes.push(`Освобождён после отбытия срока на тике ${state.tick}`);
    }
  }

  // 3. Advance 4-channel fear propagation & decay
  stepFearPropagation(state);

  // 4. Emergent social interactions grounded in real proximity, corpses & distrust (zero spam)
  if (state.tick % 18 === 0 && state.subjects.length >= 2) {
    const alive = state.subjects.filter((s) => s.alive);
    if (alive.length >= 2) {
      const sampleCount = Math.min(3, Math.floor(alive.length / 8) + 1);
      for (let k = 0; k < sampleCount; k++) {
        const idx = Math.floor(detRand(state.seed + state.tick * 7 + k * 31) * alive.length);
        const actor = alive[idx];
        const partner = alive.find((s) => s.id !== actor.id && dist2(s.pos, actor.pos) <= 22);
        if (!partner) continue;

        const card = selectBestSocialCard(state, actor, partner);
        // Route autonomous Social Card selection through unified Intent Proposal & Arbitration!
        const socialDecision = requestNpcDirective(state, actor, {
          proposerModule: 'socialCards',
          actionKind: 'converse',
          intentCategory: 'social',
          goal: `Соц. взаимодействие: ${card.labelRu}`,
          targetId: partner.id,
          socialCardId: card.id,
          urgency: 0.45,
          priority: 0.55,
          risk: card.biologicalDamageToLiving > 0 ? 0.25 : 0.1,
          confidence: 0.72,
          expectedOutcome: 0.7,
          interruptible: true,
          motivationBasis: `social-card:${card.id}`,
          origin: 'social',
        });
        if (socialDecision.accepted) {
          executeSocialBehaviorCard(state, actor, partner, card.id);
        }

        // Grounded claim emission: nearby fresh corpse -> real threat_warning claim!
        const nearbyCorpse = (state.corpses ?? []).find(
          (c) => c.bodyState === 'FRESH_CORPSE' && dist2(c.pos, actor.pos) <= 36,
        );
        if (nearbyCorpse && se.claims.filter((c) => c.worldEventId === `corpse:${nearbyCorpse.id}` && c.authorNpcId === actor.id).length === 0) {
          const ev = registerEvidence(state, {
            worldEventId: `corpse:${nearbyCorpse.id}`,
            kind: 'corpse_wound',
            location: nearbyCorpse.pos,
            reliability: 0.9,
            summaryRu: `Обнаружено тело: ${nearbyCorpse.characterName} (${nearbyCorpse.causeOfDeath})`,
            discovererId: actor.id,
          });
          const claim = emitSocialClaim(state, {
            kind: 'threat_warning',
            authorNpcId: actor.id,
            targetNpcIds: [partner.id],
            contentRu: `Рядом пал ${nearbyCorpse.characterName}: ${nearbyCorpse.causeOfDeath}!`,
            worldEventId: `corpse:${nearbyCorpse.id}`,
            isTrueObjectively: true,
            evidenceIds: [ev.id],
            emotionalCharge: 0.72,
          });
          evaluateClaimThroughSocialBuffer(state, partner, claim);
          registerFearImprint(state, actor.id, `corpse:${nearbyCorpse.id}`, `corpse:${nearbyCorpse.id}`, actor.id, 0.48, 'environmental');
          continue;
        }

        // Grounded low-trust dispute -> accusation claim & L2/L3 judicial check
        const rel = actor.relations[partner.id];
        if (k === 0 && rel && rel.trust < 0.28 && actor.homeHubId) {
          const claim = emitSocialClaim(state, {
            kind: 'theft',
            authorNpcId: actor.id,
            subjectNpcId: partner.id,
            targetNpcIds: [partner.id],
            contentRu: `Спор о доверии и пропаже припасов с ${partner.name}`,
            isTrueObjectively: detRand(state.seed + state.tick + hashString(partner.id)) > 0.45,
            sourceConfidence: 0.62,
            emotionalCharge: 0.52,
          });
          evaluateClaimThroughSocialBuffer(state, partner, claim);
          const existingOpen = se.cases.some((c) => c.defendantId === partner.id && c.status !== 'closed');
          if (!existingOpen) {
            const jc = openJusticeCase(state, {
              hubId: actor.homeHubId,
              accuserId: actor.id,
              defendantId: partner.id,
              claimId: claim.id,
              objectiveSeverity: 0.48,
              socialSalience: 0.56,
            });
            resolveJusticeTrial(state, jc.id);
          }
        }
      }
    }
  }
}

export function getNpcSocialCausalTrace(state: WorldState, npcId: string) {
  const se = ensureSocialEpistemicsState(state);
  return {
    npcId,
    epistemic: se.epistemicProfiles[npcId] ?? null,
    beliefs: se.beliefs[npcId] ?? [],
    fear: se.fearByNpc[npcId] ?? null,
    traditions: Object.values(se.traditionsByNpc[npcId] ?? {}),
    recentCards: se.recentCardsByNpc[npcId] ?? [],
    reputationHeldAboutOthers: se.reputation[npcId] ?? {},
    casesInvolved: se.cases.filter((c) => c.accuserId === npcId || c.defendantId === npcId || c.judgeId === npcId),
    traces: se.causalTraces.filter((t) => t.npcId === npcId).slice(-20),
  };
}
