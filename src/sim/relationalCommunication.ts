/**
 * RZX — Relational Communication & Information Ecology
 * Local speech, acoustic propagation, semantic comprehension, rumor chains,
 * deception/lie exposure, meme transmission, multi-dimensional social relations,
 * card explanation & joint plans (without global mind-reading or cloud LLM calls).
 *
 * Strictly preserves RP-03 principles:
 * - No agent reads another agent's private memory or limbic state directly.
 * - Observation and speech are separate complementary channels.
 * - Objective WorldEventRecord is NEVER mutated by rumors or lies.
 * - Listeners independently evaluate reports, card proposals, and memes via RZX.
 */

import {
  RESONANT_TOKEN_IDS,
  type AsymmetricRelation,
  type MemoryTrace,
  type MirrorEstimate,
  type ResonantTokenId,
  type SpeciesId,
  type Subject,
  type Vec2,
  type WorldState,
} from './types';
import { hashString } from './rzx';
import { getNpcActionCardById } from './actionCards';
import {
  ensurePoliticsAndArmiesState,
  getOrCreateRelationEdge,
} from './politicsAndArmies';

// === 1. Types ===

export type SpeechStyle =
  | 'whisper'
  | 'quiet'
  | 'normal'
  | 'loud'
  | 'shout'
  | 'small_group'
  | 'public_address'
  | 'battle_cry';

export type MessageCategory =
  | 'past_event'
  | 'present_action'
  | 'knowledge_discovery'
  | 'future_intent'
  | 'request_offer'
  | 'self_report_emotion'
  | 'card_proposal'
  | 'meme_teaching'
  | 'trade_intel'
  | 'diplomacy_gossip'
  | 'army_alert';

export type SpeechActKind =
  | 'tell'
  | 'warn'
  | 'explain'
  | 'invite'
  | 'propose'
  | 'ask'
  | 'persuade'
  | 'argue'
  | 'refuse'
  | 'lie'
  | 'exaggerate'
  | 'withhold'
  | 'boast'
  | 'accuse'
  | 'praise'
  | 'share_rumor';

export type KnowledgeOriginKind =
  | 'direct_observation'
  | 'secondhand_report'
  | 'rumor'
  | 'deduction'
  | 'fabricated';

export type EmotionTone =
  | 'neutral'
  | 'calm'
  | 'alarmed'
  | 'angry'
  | 'fearful'
  | 'warm'
  | 'skeptical'
  | 'secretive'
  | 'triumphant'
  | 'weary';

export type ComprehensionStatus =
  | 'unheard'
  | 'sound_only'
  | 'speech_detected'
  | 'partial'
  | 'general_meaning'
  | 'detailed'
  | 'misconstrued'
  | 'unknown_source';

export type MemeAdoptionState =
  | 'absent'
  | 'detected'
  | 'partial'
  | 'acquired'
  | 'practiced'
  | 'mastered'
  | 'forgotten';

export interface SemanticComponents {
  actorId?: string;
  targetId?: string;
  eventKind?: string;
  commodity?: string;
  hubId?: string;
  cardId?: string;
  cardName?: string;
  motive?: string;
  plannedAction?: string;
  durationHint?: string;
  riskHint?: number;
  resourceNeed?: string;
  claimedCount?: number;
  emotionSelfReport?: string;
  memeTag?: string;
  memeRuleRu?: string;
  memeRuleEn?: string;
  withheldKey?: string;
}

export interface SemanticMessage {
  id: string;
  originEventId?: string;
  originatorId: string;
  speakerId: string;
  transmissionChain: string[];
  hopCount: number;
  category: MessageCategory;
  speechAct: SpeechActKind;
  style: SpeechStyle;
  location: Vec2;
  createdTick: number;
  eventTick: number;
  sourceKind: KnowledgeOriginKind;
  emotionTone: EmotionTone;
  urgency: number; // 0..1
  confidence: number; // speaker's expressed confidence 0..1
  distortionLevel: number; // 0..1 accumulated drift
  isLie: boolean;
  truthValue: boolean; // objective truth (hidden from listener!)
  claimedFactKey?: string; // for contradiction/lie detection
  claimedValue?: string;
  dominantToken?: ResonantTokenId;
  tags: string[];
  components: SemanticComponents;
  summaryRu: string;
  summaryEn: string;
  cardRefId?: string;
  memeRefId?: string;
}

export interface WorldEventRecord {
  id: string;
  tick: number;
  kind: string;
  actorIds: string[];
  hubId?: string;
  location: Vec2;
  factKey: string;
  factValue: string;
  summaryRu: string;
  witnessIds: string[];
}

export interface ReportedInformation {
  id: string;
  messageId: string;
  originEventId?: string;
  fromSpeakerId: string;
  toListenerId: string;
  tick: number;
  location: Vec2;
  style: SpeechStyle;
  canSeeSpeaker: boolean;
  canHearSpeaker: boolean;
  audibility: number; // 0..1
  comprehension: ComprehensionStatus;
  understoodRatio: number; // 0..1
  heardTextRu: string;
  understoodTags: string[];
  missedTags: string[];
  believed: boolean;
  believeScore: number; // 0..1
  reasonSummary: string;
  cardProposalEvaluated?: {
    cardId: string;
    accepted: boolean;
    alternativeAction?: string;
    score: number;
  };
  rzxDelta?: {
    threatDelta: number;
    valenceDelta: number;
    planRevised: boolean;
    memoryUpdated: boolean;
  };
}

export interface RumorChain {
  id: string;
  originEventId?: string;
  originatorId: string;
  originalSummaryRu: string;
  currentSummaryRu: string;
  factKey?: string;
  trueValue?: string;
  hops: Array<{
    tick: number;
    fromId: string;
    toId: string;
    messageId: string;
    distortion: number;
    mutated: boolean;
    summaryRu: string;
  }>;
  maxDistortion: number;
  isFalseOrigin: boolean;
  exposedTick?: number;
  exposedById?: string;
  credibility: number;
  createdTick: number;
  lastSpreadTick: number;
}

export interface NpcBelief {
  id: string;
  factKey: string;
  value: string;
  sourceId: string;
  originEventId?: string;
  messageId?: string;
  hopCount: number;
  confidence: number;
  salience: number;
  updatedTick: number;
  location?: Vec2;
  isRumor: boolean;
  contradictsBeliefId?: string;
  summaryRu: string;
}

export interface NpcPromise {
  id: string;
  promiserId: string;
  promiseeId: string;
  summaryRu: string;
  actionKind: string;
  dueTick: number;
  status: 'active' | 'kept' | 'broken' | 'expired';
  createdTick: number;
}

export interface JointPlan {
  id: string;
  initiatorId: string;
  cardId?: string;
  goalRu: string;
  location: Vec2;
  participantIds: string[];
  roles: Record<string, string>;
  status: 'proposed' | 'forming' | 'active' | 'cancelled' | 'completed';
  createdTick: number;
}

export interface LieRecord {
  id: string;
  liarId: string;
  victimIds: string[];
  messageId: string;
  factKey: string;
  falseValue: string;
  trueValue: string;
  toldTick: number;
  exposed: boolean;
  exposedTick?: number;
  exposedById?: string;
  exposureReason?: string;
}

export interface MemeRecord {
  id: string;
  tag: string;
  ruleRu: string;
  ruleEn: string;
  domain: 'trade' | 'combat' | 'governance' | 'survival' | 'social' | 'undead';
  tokenBias: Partial<Record<ResonantTokenId, number>>;
  state: MemeAdoptionState;
  strength: number; // 0..1
  sourceId: string;
  exposures: number;
  applications: number;
  lastTick: number;
}

export interface NpcCommRelation {
  targetId: string;
  trust: number;
  respect: number;
  affection: number;
  fear: number;
  irritation: number;
  resentment: number;
  gratitude: number;
  obligation: number;
  perceivedReliability: number;
  perceivedCompetence: number;
  sharedInterest: number;
  sharedHistory: number;
  liesCaught: number;
  warningsHelped: number;
  lastTalkTick: number;
}

export interface SpeechIntentChannel {
  speechIntent: string | null;
  physicalActionIntent: string;
  communicationTargetId?: string;
  conversationState: 'idle' | 'speaking' | 'listening' | 'arguing' | 'inviting' | 'interrupted';
  speechExecution: 'none' | 'concurrent' | 'blocking';
  communicationFeedback: string;
  lastStyle: SpeechStyle;
  lastUpdatedTick: number;
}

export interface ActorCommState {
  npcId: string;
  channel: SpeechIntentChannel;
  beliefs: NpcBelief[];
  receivedReports: ReportedInformation[];
  sentMessageIds: string[];
  memes: Record<string, MemeRecord>;
  relations: Record<string, NpcCommRelation>;
  sourceReputation: Record<string, number>;
  lastSpeakTick: number;
  lastListenTick: number;
  activeGroupId?: string;
  talkativeness: number; // emergent trait 0.15..0.95
  deceptiveness: number; // emergent trait 0.05..0.85
  secrecy: number; // emergent trait 0.05..0.85
}

export interface ConversationGroup {
  id: string;
  center: Vec2;
  memberIds: string[];
  lastTick: number;
  messageIds: string[];
}

export interface CommunicationTelemetry {
  infoAvailable: number;
  communicationAttempts: number;
  messagesSpoken: number;
  messagesHeard: number;
  messagesSoundOnly: number;
  messagesPartial: number;
  messagesGeneral: number;
  messagesDetailed: number;
  messagesMisconstrued: number;
  messagesUnheard: number;
  messagesBelieved: number;
  messagesDoubted: number;
  memoryUpdates: number;
  rzxChanges: number;
  cardSelectionChanges: number;
  actionChanges: number;
  rumorsCreated: number;
  rumorHops: number;
  rumorDistortions: number;
  liesTold: number;
  liesExposed: number;
  jointPlansFormed: number;
  plansRevised: number;
  invitationsSent: number;
  invitationsAccepted: number;
  warningsImpactedBehavior: number;
  relationUpdates: number;
  crossFactionTransfers: number;
  memeTransmissions: number;
  memAdoptedCount: number;
  tradeIntelShared: number;
  diplomacyGossipShared: number;
  armyAlertsShared: number;
  totalPropagationDelayTicks: number;
  propagationSamples: number;
  cpuMsTotal: number;
  lastTickCpuMs: number;
  ttsCalls: number;
  ttsCacheHits: number;
}

export interface RelationalCommState {
  version: number;
  nextId: number;
  worldEvents: WorldEventRecord[];
  messages: SemanticMessage[];
  reports: ReportedInformation[];
  rumorChains: RumorChain[];
  lies: LieRecord[];
  promises: NpcPromise[];
  jointPlans: JointPlan[];
  groups: ConversationGroup[];
  actors: Record<string, ActorCommState>;
  telemetry: CommunicationTelemetry;
}

export interface AcousticEvaluation {
  distance: number;
  effectiveRadius: number;
  occluded: boolean;
  noiseLevel: number;
  audibility: number;
  canHear: boolean;
  canSee: boolean;
  alertRadius: number;
}

export interface BroadcastResult {
  message: SemanticMessage;
  realizedRu: string;
  realizedEn: string;
  reports: ReportedInformation[];
  rumorChain?: RumorChain;
  lieRecord?: LieRecord;
}

export interface NpcInfoTrace {
  npcId: string;
  name: string;
  channel: SpeechIntentChannel;
  received: Array<ReportedInformation & { message?: SemanticMessage; fromName: string }>;
  sent: Array<{ message: SemanticMessage; recipients: Array<{ toId: string; toName: string; comprehension: ComprehensionStatus; believed: boolean }> }>;
  beliefs: NpcBelief[];
  memes: MemeRecord[];
  relations: NpcCommRelation[];
  relatedRumors: RumorChain[];
  liesExposed: LieRecord[];
  jointPlans: JointPlan[];
}

// === 2. Constants & Helpers ===

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));

const SPEECH_ACOUSTICS: Record<SpeechStyle, { radius: number; loudness: number; alertRadius: number }> = {
  whisper: { radius: 4.5, loudness: 0.2, alertRadius: 3 },
  quiet: { radius: 9, loudness: 0.42, alertRadius: 6 },
  normal: { radius: 18, loudness: 0.65, alertRadius: 12 },
  small_group: { radius: 14, loudness: 0.58, alertRadius: 10 },
  loud: { radius: 32, loudness: 0.85, alertRadius: 26 },
  public_address: { radius: 44, loudness: 0.92, alertRadius: 38 },
  shout: { radius: 52, loudness: 0.98, alertRadius: 52 },
  battle_cry: { radius: 60, loudness: 1.0, alertRadius: 60 },
};

const CORE_MEMES: Array<Omit<MemeRecord, 'state' | 'strength' | 'sourceId' | 'exposures' | 'applications' | 'lastTick'>> = [
  {
    id: 'meme_east_merchants',
    tag: 'осторожность_торг',
    ruleRu: 'Не доверяй торговцам с восточной дороги без проверки товара.',
    ruleEn: 'Do not trust merchants from the eastern road without checking the goods.',
    domain: 'trade',
    tokenBias: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.08 },
  },
  {
    id: 'meme_grain_allies',
    tag: 'союз_голод',
    ruleRu: 'Если у поселения нет зерна, нужно искать союзников и торговые сделки.',
    ruleEn: 'When a settlement runs short of grain, seek allies and trade deals.',
    domain: 'survival',
    tokenBias: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.1 },
  },
  {
    id: 'meme_burn_blight',
    tag: 'нежить_поля',
    ruleRu: 'При появлении нежити нужно проверять и очищать заражённые поля.',
    ruleEn: 'When undead appear, inspect and purge blighted fields.',
    domain: 'undead',
    tokenBias: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.09 },
  },
  {
    id: 'meme_ruler_duty',
    tag: 'долг_правителя',
    ruleRu: 'Хороший правитель обязан защищать своих людей и держать слово.',
    ruleEn: 'A good ruler must protect their people and keep their word.',
    domain: 'governance',
    tokenBias: { 'ανασταλτικη-συνενοηση': 0.08 },
  },
  {
    id: 'meme_help_kin',
    tag: 'взаимовыручка',
    ruleRu: 'Нужно помогать своим в трудную минуту — долг памяти возвращается.',
    ruleEn: 'Help your kin in hardship; debts of memory are repaid.',
    domain: 'social',
    tokenBias: { 'προλεκτικη-κοινοτητα-υφης': 0.09 },
  },
  {
    id: 'meme_raid_caravans',
    tag: 'грабёж_выгода',
    ruleRu: 'Караваны порой выгоднее перехватить, чем охранять.',
    ruleEn: 'Caravans are sometimes more profitable to ambush than to escort.',
    domain: 'trade',
    tokenBias: { 'αορατη-πυκνωση-επικοινωνιας': 0.07 },
  },
  {
    id: 'meme_share_spoils',
    tag: 'вождь_добыча',
    ruleRu: 'Сильный военачальник должен делиться добычей с отрядом.',
    ruleEn: 'A strong commander shares spoils with the detachment.',
    domain: 'combat',
    tokenBias: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.07 },
  },
  {
    id: 'meme_bury_dead',
    tag: 'погребение',
    ruleRu: 'Нельзя оставлять павших без погребения рядом с жилыми стенами.',
    ruleEn: 'Never leave the fallen unburied near inhabited walls.',
    domain: 'undead',
    tokenBias: { 'πολυεστιακη-ημιφωτιση': 0.08 },
  },
];

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function pointToSegmentDist(p: Vec2, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const wx = p.x - a.x;
  const wz = p.z - a.z;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(wx, wz);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  return Math.hypot(p.x - (a.x + vx * t), p.z - (a.z + vz * t));
}

function defaultTelemetry(): CommunicationTelemetry {
  return {
    infoAvailable: 0,
    communicationAttempts: 0,
    messagesSpoken: 0,
    messagesHeard: 0,
    messagesSoundOnly: 0,
    messagesPartial: 0,
    messagesGeneral: 0,
    messagesDetailed: 0,
    messagesMisconstrued: 0,
    messagesUnheard: 0,
    messagesBelieved: 0,
    messagesDoubted: 0,
    memoryUpdates: 0,
    rzxChanges: 0,
    cardSelectionChanges: 0,
    actionChanges: 0,
    rumorsCreated: 0,
    rumorHops: 0,
    rumorDistortions: 0,
    liesTold: 0,
    liesExposed: 0,
    jointPlansFormed: 0,
    plansRevised: 0,
    invitationsSent: 0,
    invitationsAccepted: 0,
    warningsImpactedBehavior: 0,
    relationUpdates: 0,
    crossFactionTransfers: 0,
    memeTransmissions: 0,
    memAdoptedCount: 0,
    tradeIntelShared: 0,
    diplomacyGossipShared: 0,
    armyAlertsShared: 0,
    totalPropagationDelayTicks: 0,
    propagationSamples: 0,
    cpuMsTotal: 0,
    lastTickCpuMs: 0,
    ttsCalls: 0,
    ttsCacheHits: 0,
  };
}

function nextCommId(rc: RelationalCommState, prefix: string): string {
  return `${prefix}-${rc.nextId++}`;
}

export function ensureRelationalCommState(state: WorldState): RelationalCommState {
  const existing = state.relationalComm as unknown as RelationalCommState | undefined;
  if (existing && typeof existing === 'object' && Array.isArray(existing.messages) && existing.actors) {
    if (!existing.telemetry) existing.telemetry = defaultTelemetry();
    if (!Array.isArray(existing.worldEvents)) existing.worldEvents = [];
    if (!Array.isArray(existing.reports)) existing.reports = [];
    if (!Array.isArray(existing.rumorChains)) existing.rumorChains = [];
    if (!Array.isArray(existing.lies)) existing.lies = [];
    if (!Array.isArray(existing.promises)) existing.promises = [];
    if (!Array.isArray(existing.jointPlans)) existing.jointPlans = [];
    if (!Array.isArray(existing.groups)) existing.groups = [];
    return existing;
  }

  const created: RelationalCommState = {
    version: 1,
    nextId: 1,
    worldEvents: [],
    messages: [],
    reports: [],
    rumorChains: [],
    lies: [],
    promises: [],
    jointPlans: [],
    groups: [],
    actors: {},
    telemetry: defaultTelemetry(),
  };
  state.relationalComm = created as unknown as Record<string, unknown>;
  return created;
}

export function ensureActorCommState(rc: RelationalCommState, npc: Subject): ActorCommState {
  let actor = rc.actors[npc.id];
  if (!actor) {
    const seed = hashString(npc.id);
    const extraversion = npc.rzx.tokens['προλεκτικη-κοινοτητα-υφης']?.activation ?? 0.4;
    const reticence = npc.rzx.tokens['αορατη-πυκνωση-επικοινωνιας']?.activation ?? 0.4;
    const drift = npc.rzx.tokens['εντροπικη-πληροφορικοτητα-καθρεπτισμου']?.activation ?? 0.3;
    actor = {
      npcId: npc.id,
      channel: {
        speechIntent: null,
        physicalActionIntent: npc.rzx.sharedIntent.actionKind,
        conversationState: 'idle',
        speechExecution: 'none',
        communicationFeedback: '',
        lastStyle: 'normal',
        lastUpdatedTick: 0,
      },
      beliefs: [],
      receivedReports: [],
      sentMessageIds: [],
      memes: {},
      relations: {},
      sourceReputation: {},
      lastSpeakTick: -100,
      lastListenTick: -100,
      talkativeness: clamp01(0.28 + extraversion * 0.45 - reticence * 0.25 + detRand(seed + 1) * 0.22),
      deceptiveness: clamp01(0.06 + drift * 0.22 + (npc.species === 'undead' ? 0.12 : 0) + detRand(seed + 2) * 0.18),
      secrecy: clamp01(0.15 + reticence * 0.45 + detRand(seed + 3) * 0.2),
    };
    // Seed 1 initial cultural meme per NPC based on species/role so memes can genuinely travel
    const seedMeme = CORE_MEMES[seed % CORE_MEMES.length];
    actor.memes[seedMeme.id] = {
      ...seedMeme,
      state: 'acquired',
      strength: 0.62,
      sourceId: 'culture',
      exposures: 2,
      applications: 0,
      lastTick: 0,
    };
    rc.actors[npc.id] = actor;
  }
  return actor;
}

export function getOrCreateCommRelation(actor: ActorCommState, targetId: string, tick: number): NpcCommRelation {
  let rel = actor.relations[targetId];
  if (!rel) {
    rel = {
      targetId,
      trust: 0.48,
      respect: 0.48,
      affection: 0.45,
      fear: 0.08,
      irritation: 0.05,
      resentment: 0.04,
      gratitude: 0.08,
      obligation: 0,
      perceivedReliability: 0.52,
      perceivedCompetence: 0.5,
      sharedInterest: 0.35,
      sharedHistory: 0.05,
      liesCaught: 0,
      warningsHelped: 0,
      lastTalkTick: tick,
    };
    actor.relations[targetId] = rel;
  }
  return rel;
}

function syncCommRelationToSubject(subj: Subject, rel: NpcCommRelation, tick: number): void {
  const existing: AsymmetricRelation = subj.relations[rel.targetId] ?? {
    targetId: rel.targetId,
    familiarity: 0.1,
    trust: 0.5,
    reliance: 0.3,
    wariness: 0.2,
    obligation: 0,
    sharedEvents: 0,
    lastInteractionTick: tick,
  };
  existing.trust = clamp01(existing.trust * 0.45 + rel.trust * 0.55);
  existing.reliance = clamp01(existing.reliance * 0.5 + rel.perceivedReliability * 0.5);
  existing.wariness = clamp01(existing.wariness * 0.5 + Math.max(rel.fear, rel.resentment, rel.irritation * 0.7) * 0.5);
  existing.familiarity = clamp01(existing.familiarity + 0.04);
  existing.obligation = clamp11(rel.obligation);
  existing.sharedEvents += 1;
  existing.lastInteractionTick = tick;
  subj.relations[rel.targetId] = existing;
}

function pushNpcMemory(npc: Subject, tick: number, trace: Omit<MemoryTrace, 'id' | 'tick'>): void {
  const mem: MemoryTrace = {
    id: `cmem-${tick}-${hashString(`${npc.id}:${trace.summary}:${npc.memories.length}`)}`,
    tick,
    ...trace,
  };
  npc.memories.push(mem);
  if (npc.memories.length > 64) {
    npc.memories.splice(0, npc.memories.length - 64);
  }
}

// === 3. Objective World Event Recording (NEVER mutated by rumors/lies) ===

export function recordWorldEvent(
  state: WorldState,
  event: Omit<WorldEventRecord, 'id' | 'tick'> & { tick?: number },
): WorldEventRecord {
  const rc = ensureRelationalCommState(state);
  const rec: WorldEventRecord = {
    id: nextCommId(rc, 'wev'),
    tick: event.tick ?? state.tick,
    kind: event.kind,
    actorIds: event.actorIds,
    hubId: event.hubId,
    location: { ...event.location },
    factKey: event.factKey,
    factValue: event.factValue,
    summaryRu: event.summaryRu,
    witnessIds: event.witnessIds,
  };
  rc.worldEvents.push(rec);
  if (rc.worldEvents.length > 180) rc.worldEvents.splice(0, rc.worldEvents.length - 180);
  rc.telemetry.infoAvailable += 1;

  // Witnesses form direct episodic observation beliefs (hopCount = 0)
  for (const wid of event.witnessIds) {
    const npc = state.subjects.find((s) => s.id === wid && s.alive);
    if (!npc) continue;
    const actor = ensureActorCommState(rc, npc);
    upsertBelief(actor, {
      id: nextCommId(rc, 'blf'),
      factKey: rec.factKey,
      value: rec.factValue,
      sourceId: 'self',
      originEventId: rec.id,
      hopCount: 0,
      confidence: 0.92,
      salience: 0.85,
      updatedTick: rec.tick,
      location: { ...rec.location },
      isRumor: false,
      summaryRu: rec.summaryRu,
    });
    pushNpcMemory(npc, rec.tick, {
      channel: 'episodic',
      summary: rec.summaryRu,
      objectiveEventId: rec.id,
      sourceId: 'self',
      hopCount: 0,
      confidence: 0.92,
      emotionalCharge: event.kind.includes('raid') || event.kind.includes('attack') ? -0.5 : 0.15,
      salience: 0.82,
      location: { ...rec.location },
      mutated: false,
    });
    rc.telemetry.memoryUpdates += 1;
  }
  return rec;
}

function upsertBelief(actor: ActorCommState, belief: NpcBelief): { contradiction?: NpcBelief } {
  const existing = actor.beliefs.find((b) => b.factKey === belief.factKey);
  if (existing && existing.value !== belief.value) {
    // Contradiction detected! Do NOT silently erase higher-confidence direct evidence
    if (belief.confidence > existing.confidence + 0.08) {
      belief.contradictsBeliefId = existing.id;
      const idx = actor.beliefs.indexOf(existing);
      actor.beliefs[idx] = belief;
      return { contradiction: existing };
    }
    existing.contradictsBeliefId = belief.id;
    return { contradiction: belief };
  }
  if (existing) {
    existing.confidence = clamp01(Math.max(existing.confidence, belief.confidence) + (belief.sourceId !== existing.sourceId ? 0.06 : 0));
    existing.updatedTick = belief.updatedTick;
    existing.salience = Math.max(existing.salience, belief.salience);
    return {};
  }
  actor.beliefs.push(belief);
  if (actor.beliefs.length > 48) {
    actor.beliefs.sort((a, b) => b.salience * b.confidence - a.salience * a.confidence);
    actor.beliefs.length = 48;
  }
  return {};
}

// === 4. Channel 1: External Observation (NO private memory reading!) ===

export function observeActor(
  state: WorldState,
  observer: Subject,
  target: Subject,
): MirrorEstimate | null {
  if (!observer.alive || !target.alive || observer.id === target.id) return null;
  const dist = dist2(observer.pos, target.pos);
  const visRange = getVisibilityRange(state, observer);
  if (dist > visRange) return null;

  const isDarkOrFog = visRange < 24;
  const noise = clamp01(dist / Math.max(1, visRange) + (isDarkOrFog ? 0.2 : 0));
  const uncertainty = clamp01(0.18 + noise * 0.65);

  // Strictly infer from EXTERNALLY observable cues only:
  const action = target.rzx.sharedIntent.actionKind;
  const hasCargo = (target.pack.grain ?? 0) + (target.pack.timber ?? 0) + (target.pack.stone ?? 0) > 1;
  const isSpeaking = target.talkPulse > 0.2;
  const inferredIntent = isSpeaking
    ? 'общается с кем-то рядом'
    : hasCargo
      ? `несёт груз (${action})`
      : action === 'patrol'
        ? 'держит дозор'
        : action === 'build' || action === 'repair-road'
          ? 'ведёт починку'
          : action === 'forage'
            ? 'собирает припасы'
            : action === 'rest'
              ? 'отдыхает'
              : 'наблюдает / идёт к цели';

  // External valence inference can legitimately be WRONG (no peeking at target.rzx.limbic!)
  const seed = hashString(`${observer.id}:${target.id}:${Math.floor(state.tick / 12)}`);
  const perceivedThreatCue = action === 'patrol' && target.factionId !== observer.factionId ? -0.35 : 0.1;
  const estimate: MirrorEstimate = {
    subjectId: target.id,
    perceivedValence: clamp11(perceivedThreatCue + (detRand(seed) - 0.5) * uncertainty * 0.8),
    perceivedTrustworthiness: clamp01((observer.relations[target.id]?.trust ?? 0.5) * 0.7 + (hasCargo ? 0.12 : 0)),
    perceivedIntent: inferredIntent,
    uncertainty,
    lastUpdatedTick: state.tick,
  };
  observer.rzx.mirror[target.id] = estimate;
  return estimate;
}

function getVisibilityRange(state: WorldState, _viewer: Subject): number {
  const hour = state.hourOfDay ?? 12;
  const nightFactor = hour < 6 || hour > 20 ? 0.45 : hour < 8 || hour > 18 ? 0.75 : 1.0;
  const weatherFactor =
    state.weather === 'heavy-fog' ? 0.35
      : state.weather === 'snow' || state.weather === 'rain' ? 0.65
        : state.weather === 'overcast' ? 0.82
          : 1.0;
  const mist = Math.max(0.25, 1.15 - (state.ablation?.mistDensity ?? 0.5) * 0.42);
  return Math.max(6, 48 * nightFactor * weatherFactor * mist);
}

// === 5. Acoustic Propagation & Visibility vs Audibility Separation ===

export function evaluateAcoustics(
  state: WorldState,
  speaker: Subject,
  listener: Subject,
  style: SpeechStyle,
  ambientNoiseOverride?: number,
): AcousticEvaluation {
  const spec = SPEECH_ACOUSTICS[style];
  const distance = dist2(speaker.pos, listener.pos);
  const weatherNoise =
    state.weather === 'rain' ? 0.28
      : state.weather === 'snow' ? 0.16
        : state.weather === 'heavy-fog' ? 0.08
          : 0.04;
  const skirmishNearby = (state.skirmishes ?? []).some((sk) => dist2(sk.location, listener.pos) < 35) ? 0.26 : 0;
  const noiseLevel = clamp01(ambientNoiseOverride ?? (weatherNoise + skirmishNearby));

  // Wall / hub structure occlusion between speaker and listener (sound passes faintly around walls, sight is blocked!)
  let occluded = false;
  for (const hub of state.hubs) {
    if (dist2(hub.pos, speaker.pos) < 4 || dist2(hub.pos, listener.pos) < 4) continue;
    if (pointToSegmentDist(hub.pos, speaker.pos, listener.pos) < 3.6) {
      occluded = true;
      break;
    }
  }
  // Check built autonomous structures if available
  const aut = state.worldAutonomy as { buildings?: Array<{ pos?: Vec2; integrity?: number }> } | undefined;
  if (!occluded && aut?.buildings) {
    for (const b of aut.buildings) {
      if (!b.pos || (b.integrity ?? 1) <= 0.15) continue;
      if (dist2(b.pos, speaker.pos) < 1.5 || dist2(b.pos, listener.pos) < 1.5) continue;
      if (pointToSegmentDist(b.pos, speaker.pos, listener.pos) < 1.8) {
        occluded = true;
        break;
      }
    }
  }

  const visRange = getVisibilityRange(state, listener);
  const canSee = !occluded && distance <= visRange;

  const listenerHearing = clamp01(
    (listener.species === 'elf' ? 1.15 : listener.species === 'orc' ? 0.96 : listener.species === 'undead' ? 0.85 : 1.0) *
      (1 - (listener.fatigue ?? 0) * 0.28) *
      Math.max(0.45, listener.integrity ?? 1),
  );
  const occlusionAtten = occluded ? (style === 'whisper' ? 0.22 : style === 'shout' || style === 'battle_cry' ? 0.68 : 0.48) : 1.0;
  const effectiveRadius = Math.max(2, spec.radius * listenerHearing * occlusionAtten * (1 - noiseLevel * 0.35));

  const distAtten = clamp01(1 - distance / Math.max(1, effectiveRadius));
  const audibility = clamp01(distAtten * spec.loudness * occlusionAtten * (1 - noiseLevel * 0.4));
  const canHear = distance <= effectiveRadius && audibility > 0.05;

  return {
    distance,
    effectiveRadius,
    occluded,
    noiseLevel,
    audibility,
    canHear,
    canSee,
    alertRadius: spec.alertRadius,
  };
}

// === 6. Language Realization (RU / EN, zero cloud LLM) ===

export function realizeSemanticMessage(
  msg: SemanticMessage,
  speaker: Subject,
  lang: 'ru' | 'en' = 'ru',
): string {
  if (lang === 'en') {
    if (msg.summaryEn) return msg.summaryEn;
    const c = msg.components;
    if (msg.category === 'card_proposal' && c.cardName) {
      return `I intend to use "${c.cardName}". Will you join?`;
    }
    if (msg.category === 'meme_teaching' && c.memeRuleEn) {
      return `Remember: ${c.memeRuleEn}`;
    }
    if (msg.category === 'army_alert') {
      return `Alert! ${c.eventKind ?? 'enemy'} spotted nearby!`;
    }
    return `Report (${msg.category}): ${msg.tags.join(', ')}`;
  }

  const style = speaker.rzx.leftChannel.vocabStyle;
  let text = msg.summaryRu;
  if (msg.speechAct === 'exaggerate' && !text.includes('огромн') && !text.includes('десятки')) {
    text = `Слушай, дело серьёзное: ${text.charAt(0).toLowerCase()}${text.slice(1)} И это ещё не всё!`;
  } else if (msg.speechAct === 'withhold' && msg.components.withheldKey) {
    text = `${text} (подробностей пока не скажу).`;
  } else if (msg.hopCount > 0 && msg.sourceKind === 'rumor' && !/^говорят|^по слухам/i.test(text)) {
    text = `По слухам, ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  } else if (style === 'terse' && text.length > 90) {
    text = text.split('.')[0] + '.';
  } else if (style === 'hesitant' && msg.confidence < 0.65 && !text.startsWith('Кажется')) {
    text = `Кажется… ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
  }
  return text;
}

// === 7. Multi-Stage Comprehension ===

function computeLanguageFamiliarity(speaker: Subject, listener: Subject, listenerActor: ActorCommState): number {
  if (speaker.species === listener.species) return 1.0;
  const rel = listenerActor.relations[speaker.id];
  const sharedHist = rel ? rel.sharedHistory : 0;
  const sharedMemes = Object.values(listenerActor.memes).filter((m) => m.state === 'acquired' || m.state === 'mastered').length;
  // Different species have partial mutual intelligibility that improves through contact & shared memes
  const base = speaker.species === 'undead' || listener.species === 'undead' ? 0.56 : 0.72;
  return clamp01(base + sharedHist * 0.22 + Math.min(0.16, sharedMemes * 0.03));
}

function buildPartialFragment(text: string, ratio: number, seed: number): string {
  const words = text.replace(/[«»().,!?;:]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);
  if (words.length === 0) return '…неразборчивый шум…';
  const keepCount = Math.max(1, Math.min(words.length, Math.round(words.length * ratio)));
  const kept: string[] = [];
  for (let i = 0; i < words.length && kept.length < keepCount; i++) {
    if (detRand(seed + i * 7.13) < ratio + 0.18 || i === words.length - 1) {
      kept.push(words[i]);
    }
  }
  if (kept.length === 0) kept.push(words[0]);
  return `…${kept.join('… ')}…`;
}

export function comprehendMessage(
  msg: SemanticMessage,
  realizedRu: string,
  speaker: Subject,
  listener: Subject,
  listenerActor: ActorCommState,
  acoustics: AcousticEvaluation,
  seed: number,
): {
  status: ComprehensionStatus;
  ratio: number;
  heardTextRu: string;
  understoodTags: string[];
  missedTags: string[];
} {
  if (!acoustics.canHear) {
    return { status: 'unheard', ratio: 0, heardTextRu: '', understoodTags: [], missedTags: [...msg.tags] };
  }
  if (acoustics.audibility < 0.12) {
    return { status: 'sound_only', ratio: 0.05, heardTextRu: '…глухой голос вдалеке…', understoodTags: [], missedTags: [...msg.tags] };
  }
  if (acoustics.audibility < 0.2) {
    return { status: 'speech_detected', ratio: 0.12, heardTextRu: '…кто-то говорит, слов не разобрать…', understoodTags: [], missedTags: [...msg.tags] };
  }

  const langFam = computeLanguageFamiliarity(speaker, listener, listenerActor);
  const focus = listener.rzx.prefrontal.focus ?? 0.5;
  const fatiguePenalty = (listener.fatigue ?? 0) * 0.22;
  const attentionPenalty = (listener.rzx.attentionLoad ?? 0.2) * 0.15;
  const urgencyBoost = msg.urgency * 0.18;
  const score = clamp01(
    acoustics.audibility * 0.58 +
      langFam * 0.34 +
      focus * 0.14 +
      urgencyBoost -
      fatiguePenalty -
      attentionPenalty,
  );

  // Determine unknown source when speaker is out of sight and unfamiliar
  const knownVoice = (listenerActor.relations[speaker.id]?.sharedHistory ?? 0) > 0.12 || acoustics.canSee;
  if (!knownVoice && score < 0.36) {
    return {
      status: 'unknown_source',
      ratio: score,
      heardTextRu: buildPartialFragment(realizedRu, 0.35, seed),
      understoodTags: msg.tags.slice(0, 1),
      missedTags: msg.tags.slice(1),
    };
  }

  if (score >= 0.72) {
    return {
      status: 'detailed',
      ratio: score,
      heardTextRu: realizedRu,
      understoodTags: [...msg.tags],
      missedTags: [],
    };
  }
  if (score >= 0.52) {
    const keep = Math.max(1, Math.ceil(msg.tags.length * 0.75));
    return {
      status: 'general_meaning',
      ratio: score,
      heardTextRu: realizedRu,
      understoodTags: msg.tags.slice(0, keep),
      missedTags: msg.tags.slice(keep),
    };
  }
  if (score >= 0.32) {
    const keep = Math.max(1, Math.ceil(msg.tags.length * 0.45));
    return {
      status: 'partial',
      ratio: score,
      heardTextRu: buildPartialFragment(realizedRu, 0.45, seed),
      understoodTags: msg.tags.slice(0, keep),
      missedTags: msg.tags.slice(keep),
    };
  }
  return {
    status: 'misconstrued',
    ratio: score,
    heardTextRu: buildPartialFragment(realizedRu, 0.3, seed + 17),
    understoodTags: msg.tags.slice(0, 1),
    missedTags: msg.tags.slice(1),
  };
}

// === 8. Broadcast, Evaluation, RZX Pipeline, Card Proposals, Rumors & Lies ===

export interface EmitMessageInput {
  targetId?: string;
  category: MessageCategory;
  speechAct: SpeechActKind;
  style?: SpeechStyle;
  emotionTone?: EmotionTone;
  urgency?: number;
  confidence?: number;
  originEventId?: string;
  originatorId?: string;
  transmissionChain?: string[];
  hopCount?: number;
  eventTick?: number;
  sourceKind?: KnowledgeOriginKind;
  distortionLevel?: number;
  isLie?: boolean;
  claimedFactKey?: string;
  claimedValue?: string;
  trueValue?: string;
  tags: string[];
  components?: SemanticComponents;
  summaryRu: string;
  summaryEn?: string;
  cardRefId?: string;
  memeRefId?: string;
  ambientNoiseOverride?: number;
  forceListeners?: string[]; // strictly optional for targeted test scenarios with real acoustic evaluation
}

export function emitSemanticMessage(
  state: WorldState,
  speaker: Subject,
  input: EmitMessageInput,
): BroadcastResult {
  const t0 = nowMs();
  const rc = ensureRelationalCommState(state);
  const spActor = ensureActorCommState(rc, speaker);
  const style: SpeechStyle = input.style ?? (input.urgency && input.urgency > 0.78 ? 'shout' : 'normal');
  const originEvent = input.originEventId ? rc.worldEvents.find((e) => e.id === input.originEventId) : undefined;
  const isLie = Boolean(input.isLie);
  const truthValue = isLie ? false : originEvent ? (input.claimedValue ? originEvent.factValue === input.claimedValue : true) : true;

  const dominantToken = (Object.values(speaker.rzx.tokens).sort((a, b) => b.activation - a.activation)[0]?.id) as ResonantTokenId | undefined;
  const msg: SemanticMessage = {
    id: nextCommId(rc, 'msg'),
    originEventId: input.originEventId,
    originatorId: input.originatorId ?? speaker.id,
    speakerId: speaker.id,
    transmissionChain: input.transmissionChain ? [...input.transmissionChain, speaker.id] : [speaker.id],
    hopCount: input.hopCount ?? 0,
    category: input.category,
    speechAct: input.speechAct,
    style,
    location: { ...speaker.pos },
    createdTick: state.tick,
    eventTick: input.eventTick ?? originEvent?.tick ?? state.tick,
    sourceKind: isLie ? 'fabricated' : (input.sourceKind ?? (input.hopCount && input.hopCount > 0 ? 'rumor' : 'direct_observation')),
    emotionTone: input.emotionTone ?? 'neutral',
    urgency: clamp01(input.urgency ?? 0.4),
    confidence: clamp01(input.confidence ?? 0.75),
    distortionLevel: clamp01(input.distortionLevel ?? 0),
    isLie,
    truthValue,
    claimedFactKey: input.claimedFactKey,
    claimedValue: input.claimedValue,
    dominantToken,
    tags: input.tags,
    components: input.components ?? {},
    summaryRu: input.summaryRu,
    summaryEn: input.summaryEn ?? '',
    cardRefId: input.cardRefId,
    memeRefId: input.memeRefId,
  };

  rc.messages.push(msg);
  if (rc.messages.length > 260) rc.messages.splice(0, rc.messages.length - 260);
  spActor.sentMessageIds.push(msg.id);
  if (spActor.sentMessageIds.length > 40) spActor.sentMessageIds.splice(0, spActor.sentMessageIds.length - 40);
  spActor.lastSpeakTick = state.tick;

  // Update SpeechIntent channel in parallel with physical action (never forcibly blocks movement/work!)
  const phys = speaker.rzx.sharedIntent.actionKind;
  spActor.channel = {
    speechIntent: `${msg.speechAct}:${msg.category}`,
    physicalActionIntent: phys,
    communicationTargetId: input.targetId,
    conversationState: input.speechAct === 'argue' ? 'arguing' : input.speechAct === 'invite' ? 'inviting' : 'speaking',
    speechExecution: phys === 'converse' ? 'blocking' : 'concurrent',
    communicationFeedback: msg.summaryRu.slice(0, 80),
    lastStyle: style,
    lastUpdatedTick: state.tick,
  };
  speaker.talkPulse = 1.0;

  const realizedRu = realizeSemanticMessage(msg, speaker, 'ru');
  const realizedEn = realizeSemanticMessage(msg, speaker, 'en');
  speaker.rzx.lastUtterance = realizedRu;
  speaker.rzx.lastUtteranceTick = state.tick;

  rc.telemetry.communicationAttempts += 1;
  rc.telemetry.messagesSpoken += 1;
  if (input.speechAct === 'invite') rc.telemetry.invitationsSent += 1;
  if (msg.category === 'trade_intel') rc.telemetry.tradeIntelShared += 1;
  if (msg.category === 'diplomacy_gossip') rc.telemetry.diplomacyGossipShared += 1;
  if (msg.category === 'army_alert') rc.telemetry.armyAlertsShared += 1;

  // Track lie record (truth stays hidden from listeners until independently exposed!)
  let lieRecord: LieRecord | undefined;
  if (isLie && input.claimedFactKey) {
    lieRecord = {
      id: nextCommId(rc, 'lie'),
      liarId: speaker.id,
      victimIds: [],
      messageId: msg.id,
      factKey: input.claimedFactKey,
      falseValue: input.claimedValue ?? 'false',
      trueValue: input.trueValue ?? originEvent?.factValue ?? 'unknown',
      toldTick: state.tick,
      exposed: false,
    };
    rc.lies.push(lieRecord);
    if (rc.lies.length > 80) rc.lies.splice(0, rc.lies.length - 80);
    rc.telemetry.liesTold += 1;
  }

  // Track or advance RumorChain when hopCount > 0 or explicit rumor
  let rumorChain: RumorChain | undefined;
  if (msg.hopCount > 0 || msg.sourceKind === 'rumor' || isLie) {
    // Prune stale low-credibility rumors so old noise does not drown fresh information
    if (rc.rumorChains.length > 40) {
      rc.rumorChains = rc.rumorChains.filter(
        (r) => !(r.credibility < 0.14 && state.tick - r.lastSpreadTick > 160),
      );
    }
    rumorChain = rc.rumorChains.find(
      (r) =>
        (msg.claimedFactKey && r.factKey === msg.claimedFactKey) ||
        (msg.originEventId && r.originEventId === msg.originEventId) ||
        (msg.originatorId === r.originatorId && r.originalSummaryRu === msg.summaryRu),
    );
    if (!rumorChain) {
      rumorChain = {
        id: nextCommId(rc, 'rch'),
        originEventId: msg.originEventId,
        originatorId: msg.originatorId,
        originalSummaryRu: originEvent?.summaryRu ?? msg.summaryRu,
        currentSummaryRu: realizedRu,
        factKey: msg.claimedFactKey,
        trueValue: input.trueValue ?? originEvent?.factValue,
        hops: [],
        maxDistortion: msg.distortionLevel,
        isFalseOrigin: isLie,
        credibility: clamp01(msg.confidence * (isLie ? 0.72 : 0.86)),
        createdTick: state.tick,
        lastSpreadTick: state.tick,
      };
      rc.rumorChains.push(rumorChain);
      if (rc.rumorChains.length > 90) rc.rumorChains.splice(0, rc.rumorChains.length - 90);
      rc.telemetry.rumorsCreated += 1;
    } else {
      rumorChain.lastSpreadTick = state.tick;
      rumorChain.maxDistortion = Math.max(rumorChain.maxDistortion, msg.distortionLevel);
      rumorChain.currentSummaryRu = realizedRu;
    }
  }

  // Determine candidate listeners within acoustic range
  const spec = SPEECH_ACOUSTICS[style];
  const candidatePool = input.forceListeners
    ? state.subjects.filter((s) => s.alive && s.id !== speaker.id && input.forceListeners!.includes(s.id))
    : state.subjects.filter((s) => s.alive && s.id !== speaker.id && dist2(s.pos, speaker.pos) <= spec.radius * 1.2);

  const reports: ReportedInformation[] = [];
  for (const listener of candidatePool) {
    const acoustics = evaluateAcoustics(state, speaker, listener, style, input.ambientNoiseOverride);
    const lActor = ensureActorCommState(rc, listener);
    const seed = hashString(`${msg.id}:${listener.id}:${state.tick}`);
    const comp = comprehendMessage(msg, realizedRu, speaker, listener, lActor, acoustics, seed);

    if (!acoustics.canHear) {
      rc.telemetry.messagesUnheard += 1;
      continue;
    }

    rc.telemetry.messagesHeard += 1;
    if (comp.status === 'sound_only' || comp.status === 'speech_detected') rc.telemetry.messagesSoundOnly += 1;
    else if (comp.status === 'partial') rc.telemetry.messagesPartial += 1;
    else if (comp.status === 'general_meaning') rc.telemetry.messagesGeneral += 1;
    else if (comp.status === 'detailed') rc.telemetry.messagesDetailed += 1;
    else if (comp.status === 'misconstrued') rc.telemetry.messagesMisconstrued += 1;

    // Cross-faction metric
    if (listener.factionId !== speaker.factionId) rc.telemetry.crossFactionTransfers += 1;
    rc.telemetry.totalPropagationDelayTicks += Math.max(0, state.tick - msg.eventTick);
    rc.telemetry.propagationSamples += 1;

    // Source Evaluation & Belief decision (listener does NOT blindly believe!)
    const rel = getOrCreateCommRelation(lActor, speaker.id, state.tick);
    const spRep = lActor.sourceReputation[speaker.id] ?? 0.55;
    const existingConflict = msg.claimedFactKey
      ? lActor.beliefs.find((b) => b.factKey === msg.claimedFactKey && b.value !== msg.claimedValue)
      : undefined;
    const conflictPenalty = existingConflict ? existingConflict.confidence * 0.55 : 0;
    const lieSuspectPenalty = rel.liesCaught * 0.14;
    const trustFactor = rel.trust * 0.36 + spRep * 0.28 + rel.perceivedReliability * 0.18;
    const compFactor = comp.ratio * 0.24;
    const beliefThreshold = 0.42;
    const believeScore = clamp01(trustFactor + compFactor + msg.confidence * 0.14 - conflictPenalty - lieSuspectPenalty - msg.distortionLevel * 0.15);
    const canProcessContent = comp.status === 'partial' || comp.status === 'general_meaning' || comp.status === 'detailed' || comp.status === 'misconstrued';
    const believed = canProcessContent && believeScore >= beliefThreshold;

    if (believed) rc.telemetry.messagesBelieved += 1;
    else rc.telemetry.messagesDoubted += 1;

    if (lieRecord && believed && !lieRecord.victimIds.includes(listener.id)) {
      lieRecord.victimIds.push(listener.id);
    }

    // Track RumorChain hop
    if (rumorChain && canProcessContent) {
      rumorChain.hops.push({
        tick: state.tick,
        fromId: speaker.id,
        toId: listener.id,
        messageId: msg.id,
        distortion: msg.distortionLevel,
        mutated: msg.distortionLevel > 0.08,
        summaryRu: comp.heardTextRu,
      });
      rumorChain.maxDistortion = Math.max(rumorChain.maxDistortion, msg.distortionLevel);
      rumorChain.currentSummaryRu = comp.heardTextRu;
      rumorChain.lastSpreadTick = state.tick;
      rc.telemetry.rumorHops += 1;
      if (msg.distortionLevel > 0.08) rc.telemetry.rumorDistortions += 1;
    }

    // Pipeline step: Memory Integration
    let memoryUpdated = false;
    if (canProcessContent) {
      pushNpcMemory(listener, state.tick, {
        channel: msg.hopCount > 0 || msg.sourceKind === 'rumor' ? 'rumor' : 'social',
        summary: believed ? `Услышал от ${speaker.name}: «${comp.heardTextRu}»` : `Сомневается в словах ${speaker.name}: «${comp.heardTextRu}»`,
        objectiveEventId: msg.originEventId,
        sourceId: speaker.id,
        hopCount: msg.hopCount + 1,
        confidence: believed ? believeScore : believeScore * 0.45,
        emotionalCharge: msg.emotionTone === 'alarmed' || msg.emotionTone === 'fearful' ? -0.35 : msg.emotionTone === 'angry' ? -0.25 : 0.1,
        salience: clamp01(0.35 + msg.urgency * 0.45),
        location: { ...msg.location },
        mutated: msg.distortionLevel > 0.08 || comp.status === 'partial' || comp.status === 'misconstrued',
      });
      memoryUpdated = true;
      rc.telemetry.memoryUpdates += 1;
    }

    // Belief update & Lie Exposure via contradicting direct observation!
    if (believed && msg.claimedFactKey && msg.claimedValue) {
      const res = upsertBelief(lActor, {
        id: nextCommId(rc, 'blf'),
        factKey: msg.claimedFactKey,
        value: msg.claimedValue,
        sourceId: speaker.id,
        originEventId: msg.originEventId,
        messageId: msg.id,
        hopCount: msg.hopCount + 1,
        confidence: believeScore,
        salience: clamp01(0.4 + msg.urgency * 0.4),
        updatedTick: state.tick,
        location: { ...msg.location },
        isRumor: msg.hopCount > 0 || msg.sourceKind === 'rumor',
        summaryRu: comp.heardTextRu,
      });
      if (res.contradiction && msg.isLie) {
        exposeLie(state, speaker.id, msg.claimedFactKey, listener.id, 'противоречит ранее известному факту');
      }
    } else if (!believed && existingConflict && existingConflict.hopCount === 0 && msg.isLie) {
      // Listener had DIRECT eyewitness observation contradicting the speaker's lie -> expose immediately!
      exposeLie(state, speaker.id, msg.claimedFactKey!, listener.id, 'прямое наблюдение очевидца опровергло ложь');
    }

    // Meme transmission (separate from one-off facts!)
    if (canProcessContent && msg.memeRefId) {
      applyMemeExposure(rc, listener, lActor, msg.memeRefId, speaker.id, believeScore, state.tick);
    }

    // DialecticField / RZX Limbic & PFC update
    let threatDelta = 0;
    let valenceDelta = 0;
    let planRevised = false;
    if (believed && canProcessContent) {
      const rzx = listener.rzx;
      if (msg.emotionTone === 'alarmed' || msg.emotionTone === 'fearful' || msg.category === 'army_alert' || msg.speechAct === 'warn') {
        threatDelta = clamp01(0.18 * believeScore * (0.6 + msg.urgency * 0.6));
        rzx.limbic.threat = clamp01(rzx.limbic.threat + threatDelta);
        rzx.limbic.arousal = clamp01(rzx.limbic.arousal + threatDelta * 0.7);
        valenceDelta = -threatDelta * 0.4;
        rzx.limbic.valence = clamp11(rzx.limbic.valence + valenceDelta);
        if (threatDelta > 0.08) {
          rc.telemetry.warningsImpactedBehavior += 1;
          if (rzx.sharedIntent.actionKind === 'forage' || rzx.sharedIntent.actionKind === 'haul') {
            planRevised = true;
            rc.telemetry.plansRevised += 1;
            rc.telemetry.actionChanges += 1;
          }
        }
      } else if (msg.emotionTone === 'warm' || msg.speechAct === 'praise') {
        valenceDelta = 0.14 * believeScore;
        rzx.limbic.valence = clamp11(rzx.limbic.valence + valenceDelta);
      } else if (msg.emotionTone === 'angry' || msg.speechAct === 'accuse') {
        valenceDelta = -0.16 * believeScore;
        rzx.limbic.valence = clamp11(rzx.limbic.valence + valenceDelta);
        rzx.limbic.arousal = clamp01(rzx.limbic.arousal + 0.12);
      }
      if (msg.dominantToken && rzx.tokens[msg.dominantToken]) {
        rzx.tokens[msg.dominantToken].activation = clamp01(rzx.tokens[msg.dominantToken].activation + 0.08 * believeScore);
      }
      rzx.leftChannel.activeConcepts = [...new Set([...comp.understoodTags, ...rzx.leftChannel.activeConcepts])].slice(0, 6);
      rc.telemetry.rzxChanges += 1;
    }

    // Card Proposal Evaluation — listener NEVER inherits/executes speaker's card directly; evaluates independently via RZX!
    let cardProposalEvaluated: ReportedInformation['cardProposalEvaluated'];
    if (canProcessContent && msg.cardRefId) {
      const card = getNpcActionCardById(msg.cardRefId);
      const personalFocus = listener.rzx.prefrontal.focus ?? 0.5;
      const riskAversion = listener.rzx.limbic.threat * 0.5 + (listener.rzx.prefrontal.inhibition ?? 0.4) * 0.3;
      const cardRisk = card?.risk ?? 0.3;
      const evalScore = clamp01(believeScore * 0.55 + personalFocus * 0.35 + (rel.trust - 0.5) * 0.25 - Math.max(0, cardRisk - 0.25) * riskAversion);
      const accepted = believed && evalScore >= 0.5 && (listener.energy ?? 1) > 0.22;
      cardProposalEvaluated = {
        cardId: msg.cardRefId,
        accepted,
        score: evalScore,
        alternativeAction: accepted ? undefined : listener.rzx.sharedIntent.actionKind,
      };
      if (accepted) {
        rc.telemetry.cardSelectionChanges += 1;
        if (msg.speechAct === 'invite') rc.telemetry.invitationsAccepted += 1;
        joinOrCreateJointPlan(rc, speaker, listener, msg, state.tick);
      }
    }

    // Update multi-dimensional relation (NOT a single friendship scalar!)
    updateCommRelationsOnSpeech(rel, lActor, msg, believed, comp.status, state.tick);
    syncCommRelationToSubject(listener, rel, state.tick);
    rc.telemetry.relationUpdates += 1;

    // Cross-system integration hooks: diplomacy gossip & trade intel (informal — does NOT replace official couriers/treaties!)
    if (believed && msg.category === 'diplomacy_gossip' && msg.components.hubId) {
      hookDiplomacyGossip(state, listener, msg);
    }

    // Listener channel update
    lActor.lastListenTick = state.tick;
    lActor.channel = {
      ...lActor.channel,
      conversationState: msg.speechAct === 'argue' ? 'arguing' : 'listening',
      communicationTargetId: speaker.id,
      communicationFeedback: comp.heardTextRu.slice(0, 80),
      lastUpdatedTick: state.tick,
    };

    const report: ReportedInformation = {
      id: nextCommId(rc, 'rpt'),
      messageId: msg.id,
      originEventId: msg.originEventId,
      fromSpeakerId: speaker.id,
      toListenerId: listener.id,
      tick: state.tick,
      location: { ...listener.pos },
      style,
      canSeeSpeaker: acoustics.canSee,
      canHearSpeaker: acoustics.canHear,
      audibility: acoustics.audibility,
      comprehension: comp.status,
      understoodRatio: comp.ratio,
      heardTextRu: comp.heardTextRu,
      understoodTags: comp.understoodTags,
      missedTags: comp.missedTags,
      believed,
      believeScore,
      reasonSummary: believed
        ? `Принято (${Math.round(believeScore * 100)}%): доверие ${Math.round(rel.trust * 100)}%, репутация ${Math.round(spRep * 100)}%`
        : existingConflict
          ? `Отклонено: противоречит убеждению «${existingConflict.summaryRu.slice(0, 42)}»`
          : `Сомнение (${Math.round(believeScore * 100)}%): низкое доверие/разборчивость`,
      cardProposalEvaluated,
      rzxDelta: { threatDelta, valenceDelta, planRevised, memoryUpdated },
    };

    reports.push(report);
    rc.reports.push(report);
    if (rc.reports.length > 360) rc.reports.splice(0, rc.reports.length - 360);
    lActor.receivedReports.push(report);
    if (lActor.receivedReports.length > 36) lActor.receivedReports.splice(0, lActor.receivedReports.length - 36);
  }

  // Group conversation tracking (local radius, NO shared global mind!)
  if (reports.length >= 2) {
    let grp = rc.groups.find((g) => dist2(g.center, speaker.pos) < 16 && state.tick - g.lastTick < 40);
    if (!grp) {
      grp = { id: nextCommId(rc, 'grp'), center: { ...speaker.pos }, memberIds: [speaker.id], lastTick: state.tick, messageIds: [] };
      rc.groups.push(grp);
      if (rc.groups.length > 30) rc.groups.splice(0, rc.groups.length - 30);
    }
    grp.lastTick = state.tick;
    if (!grp.memberIds.includes(speaker.id)) grp.memberIds.push(speaker.id);
    for (const r of reports) {
      if (!grp.memberIds.includes(r.toListenerId)) grp.memberIds.push(r.toListenerId);
    }
    grp.messageIds.push(msg.id);
    if (grp.messageIds.length > 20) grp.messageIds.splice(0, grp.messageIds.length - 20);
    spActor.activeGroupId = grp.id;
  }

  const dtMs = nowMs() - t0;
  rc.telemetry.cpuMsTotal += dtMs;
  rc.telemetry.lastTickCpuMs = dtMs;

  return { message: msg, realizedRu, realizedEn, reports, rumorChain, lieRecord };
}

function updateCommRelationsOnSpeech(
  rel: NpcCommRelation,
  lActor: ActorCommState,
  msg: SemanticMessage,
  believed: boolean,
  comp: ComprehensionStatus,
  tick: number,
): void {
  rel.lastTalkTick = tick;
  rel.sharedHistory = clamp01(rel.sharedHistory + 0.04);
  if (comp === 'sound_only' || comp === 'speech_detected' || comp === 'unheard') return;

  if (msg.speechAct === 'warn' && believed) {
    rel.trust = clamp01(rel.trust + 0.06);
    rel.gratitude = clamp01(rel.gratitude + 0.08);
    rel.perceivedReliability = clamp01(rel.perceivedReliability + 0.05);
    rel.warningsHelped += 1;
  } else if (msg.speechAct === 'praise') {
    rel.affection = clamp01(rel.affection + 0.07);
    rel.respect = clamp01(rel.respect + 0.03);
  } else if (msg.speechAct === 'accuse') {
    rel.resentment = clamp01(rel.resentment + 0.12);
    rel.irritation = clamp01(rel.irritation + 0.1);
    rel.trust = clamp01(rel.trust - 0.09);
  } else if (msg.speechAct === 'invite' && !believed) {
    rel.irritation = clamp01(rel.irritation + 0.04);
  } else if (msg.category === 'knowledge_discovery' || msg.category === 'trade_intel') {
    rel.perceivedCompetence = clamp01(rel.perceivedCompetence + 0.05);
    rel.sharedInterest = clamp01(rel.sharedInterest + 0.06);
    rel.trust = clamp01(rel.trust + (believed ? 0.04 : 0));
  } else if (msg.speechAct === 'argue') {
    rel.irritation = clamp01(rel.irritation + 0.06);
    rel.respect = clamp01(rel.respect + 0.02);
  } else if (msg.emotionTone === 'fearful' && msg.style === 'shout') {
    rel.fear = clamp01(rel.fear + 0.04);
  }

  // Reputation nudge toward perceived reliability
  const prevRep = lActor.sourceReputation[msg.speakerId] ?? 0.55;
  lActor.sourceReputation[msg.speakerId] = clamp01(prevRep * 0.85 + rel.perceivedReliability * 0.15);
}

function joinOrCreateJointPlan(
  rc: RelationalCommState,
  initiator: Subject,
  joiner: Subject,
  msg: SemanticMessage,
  tick: number,
): JointPlan {
  let plan = rc.jointPlans.find(
    (p) => p.initiatorId === initiator.id && p.cardId === msg.cardRefId && p.status !== 'cancelled' && p.status !== 'completed',
  );
  if (!plan) {
    plan = {
      id: nextCommId(rc, 'jpl'),
      initiatorId: initiator.id,
      cardId: msg.cardRefId,
      goalRu: msg.components.cardName ?? msg.summaryRu.slice(0, 64),
      location: { ...initiator.pos },
      participantIds: [initiator.id],
      roles: { [initiator.id]: 'инициатор' },
      status: 'forming',
      createdTick: tick,
    };
    rc.jointPlans.push(plan);
    if (rc.jointPlans.length > 40) rc.jointPlans.splice(0, rc.jointPlans.length - 40);
    rc.telemetry.jointPlansFormed += 1;
  }
  if (!plan.participantIds.includes(joiner.id)) {
    plan.participantIds.push(joiner.id);
    plan.roles[joiner.id] = joiner.rzx.sharedIntent.actionKind === 'patrol' ? 'охрана' : 'содействие';
    plan.status = 'active';
  }
  return plan;
}

function applyMemeExposure(
  rc: RelationalCommState,
  listener: Subject,
  lActor: ActorCommState,
  memeId: string,
  sourceId: string,
  believeScore: number,
  tick: number,
): void {
  const def = CORE_MEMES.find((m) => m.id === memeId);
  if (!def) return;
  rc.telemetry.memeTransmissions += 1;

  let m = lActor.memes[memeId];
  if (!m) {
    m = {
      ...def,
      state: 'detected',
      strength: clamp01(0.18 + believeScore * 0.2),
      sourceId,
      exposures: 1,
      applications: 0,
      lastTick: tick,
    };
    lActor.memes[memeId] = m;
    return;
  }
  m.exposures += 1;
  m.lastTick = tick;
  m.strength = clamp01(m.strength + believeScore * 0.16);
  const prevState = m.state;
  if (m.state === 'detected' || m.state === 'forgotten') m.state = 'partial';
  else if (m.state === 'partial' && m.strength >= 0.48) m.state = 'acquired';
  else if (m.state === 'acquired' && m.applications >= 1) m.state = 'practiced';
  else if (m.state === 'practiced' && m.strength >= 0.85) m.state = 'mastered';

  if (prevState !== 'acquired' && m.state === 'acquired') {
    rc.telemetry.memAdoptedCount += 1;
    // Apply meme ResonantToken bias into real RZX state
    for (const [tid, delta] of Object.entries(def.tokenBias)) {
      const tok = listener.rzx.tokens[tid as ResonantTokenId];
      if (tok && typeof delta === 'number') {
        tok.bias = Math.max(-0.5, Math.min(0.5, tok.bias + delta));
      }
    }
    // Sync into Subject's cultural profile (exact IndividualCulturalProfile.memes contract)
    if (listener.culture?.memes && !listener.culture.memes[memeId]) {
      listener.culture.memes[memeId] = {
        memeId,
        sourceSpecies: listener.species ?? 'human',
        label: def.tag,
        stage: m.state === 'acquired' || m.state === 'practiced' || m.state === 'mastered' ? 'acquired' : 'understood',
        familiarity: m.strength,
        adoption: m.strength,
        distortion: 0,
        exposures: m.exposures,
        lastTick: tick,
        originHubId: listener.homeHubId,
      };
    }
  }
}

export function exposeLie(
  state: WorldState,
  liarId: string,
  factKey: string,
  exposerId: string,
  reason: string,
): LieRecord | null {
  const rc = ensureRelationalCommState(state);
  const lie = rc.lies.find((l) => l.liarId === liarId && l.factKey === factKey && !l.exposed);
  if (!lie) return null;

  lie.exposed = true;
  lie.exposedTick = state.tick;
  lie.exposedById = exposerId;
  lie.exposureReason = reason;
  rc.telemetry.liesExposed += 1;

  // Mark rumor chain exposed without mutating objective WorldEventRecord
  const chain = rc.rumorChains.find((r) => r.factKey === factKey && r.isFalseOrigin);
  if (chain) {
    chain.exposedTick = state.tick;
    chain.exposedById = exposerId;
    chain.credibility = 0.05;
  }

  // Slash liar's trust & reliability among victims and exposer
  const affected = new Set<string>([exposerId, ...lie.victimIds]);
  for (const vid of affected) {
    const npc = state.subjects.find((s) => s.id === vid && s.alive);
    if (!npc) continue;
    const vActor = ensureActorCommState(rc, npc);
    const rel = getOrCreateCommRelation(vActor, liarId, state.tick);
    rel.liesCaught += 1;
    rel.trust = clamp01(rel.trust - 0.34);
    rel.perceivedReliability = clamp01(rel.perceivedReliability - 0.38);
    rel.resentment = clamp01(rel.resentment + 0.28);
    vActor.sourceReputation[liarId] = clamp01((vActor.sourceReputation[liarId] ?? 0.5) - 0.35);
    syncCommRelationToSubject(npc, rel, state.tick);
  }
  return lie;
}

// === 9. Retelling / Rumor Drift ===

export function retellBelief(
  state: WorldState,
  speaker: Subject,
  belief: NpcBelief,
  options?: { intentionalLie?: boolean; fakeValue?: string; style?: SpeechStyle },
): BroadcastResult {
  const rc = ensureRelationalCommState(state);
  const spActor = ensureActorCommState(rc, speaker);
  const seed = hashString(`${speaker.id}:${belief.id}:${state.tick}`);

  let distortedSummary = belief.summaryRu;
  let distortionAdd = 0;
  let speechAct: SpeechActKind = options?.intentionalLie ? 'lie' : 'share_rumor';
  const roll = detRand(seed);

  if (!options?.intentionalLie) {
    // Simple stable claims can pass accurately; drift is probabilistic, NOT forced on every hop!
    if (belief.hopCount >= 1 && roll > 0.56) {
      distortionAdd = 0.14 + roll * 0.14;
      if (roll > 0.82) {
        distortedSummary = `Говорят, что ${belief.summaryRu.charAt(0).toLowerCase()}${belief.summaryRu.slice(1)} — и будто всё вдвое хуже.`;
        speechAct = 'exaggerate';
      } else {
        distortedSummary = belief.summaryRu.replace(/один|двое|трое/i, 'несколько').replace(/у реки|на тракте/i, 'где-то неподалёку');
        if (distortedSummary === belief.summaryRu) {
          distortedSummary = `Пересказывают: ${belief.summaryRu.charAt(0).toLowerCase()}${belief.summaryRu.slice(1)}`;
        }
      }
    }
  } else {
    distortedSummary = `На самом деле ${belief.factKey}: ${options.fakeValue ?? 'ложные сведения'}.`;
  }

  const prevChain = belief.messageId ? rc.messages.find((m) => m.id === belief.messageId)?.transmissionChain : undefined;
  const origMsg = belief.messageId ? rc.messages.find((m) => m.id === belief.messageId) : undefined;
  const memBoost = spActor.relations[belief.sourceId]?.trust ?? 0.5;

  return emitSemanticMessage(state, speaker, {
    category: belief.isRumor ? 'past_event' : 'knowledge_discovery',
    speechAct,
    style: options?.style ?? 'normal',
    originEventId: belief.originEventId,
    originatorId: origMsg?.originatorId ?? (belief.sourceId === 'self' ? speaker.id : belief.sourceId),
    transmissionChain: prevChain ?? [belief.sourceId === 'self' ? speaker.id : belief.sourceId],
    hopCount: belief.hopCount + 1,
    sourceKind: options?.intentionalLie ? 'fabricated' : 'rumor',
    distortionLevel: clamp01((origMsg?.distortionLevel ?? 0) + distortionAdd),
    isLie: Boolean(options?.intentionalLie),
    claimedFactKey: belief.factKey,
    claimedValue: options?.intentionalLie ? (options.fakeValue ?? 'fabricated') : belief.value,
    trueValue: rc.worldEvents.find((e) => e.id === belief.originEventId)?.factValue,
    confidence: clamp01(belief.confidence * (0.86 + memBoost * 0.14)),
    tags: origMsg?.tags ?? ['пересказ', 'слух'],
    summaryRu: distortedSummary,
    emotionTone: speechAct === 'exaggerate' ? 'alarmed' : 'neutral',
    urgency: speechAct === 'exaggerate' ? 0.65 : 0.42,
  });
}

// === 10. Cross-System Hook (Diplomacy Gossip) ===

function hookDiplomacyGossip(state: WorldState, listener: Subject, msg: SemanticMessage): void {
  const hubId = msg.components.hubId;
  if (!hubId || !listener.homeHubId || listener.homeHubId === hubId) return;
  const home = state.hubs.find((h) => h.id === listener.homeHubId);
  if (!home || home.leaderId !== listener.id) return;
  const pa = ensurePoliticsAndArmiesState(state);
  const edge = getOrCreateRelationEdge(state, pa, home.id, hubId);
  // Rumor nudges political grievance/trust slightly — NEVER replaces official treaties, vassalage or couriers!
  if (msg.emotionTone === 'alarmed' || msg.emotionTone === 'angry') {
    if (edge.hubA === home.id) {
      edge.grievanceAtoB = Math.min(1, edge.grievanceAtoB + 0.04);
      edge.trustAtoB = Math.max(0, edge.trustAtoB - 0.03);
    } else {
      edge.grievanceBtoA = Math.min(1, edge.grievanceBtoA + 0.04);
      edge.trustBtoA = Math.max(0, edge.trustBtoA - 0.03);
    }
  }
}

// === 11. Periodic Autonomous Communication Step ===

export function stepRelationalCommunication(state: WorldState, _dt: number): void {
  if (state.ablation?.relationalCommunicationEnabled === false) return;
  const rc = ensureRelationalCommState(state);
  const t0 = nowMs();

  const alive = state.subjects.filter((s) => s.alive);
  if (alive.length < 2) return;

  // Event-driven cadence: process a rotated small slice each tick to keep CPU flat
  const runSocial = state.tick % 8 === 0;
  const runObservation = state.tick % 10 === 0;
  const runDecay = state.tick % 48 === 0;

  // Fast spatial grid (cell size 20)
  const cellSize = 20;
  const grid = new Map<string, Subject[]>();
  if (runSocial || runObservation) {
    for (const s of alive) {
      const key = `${Math.floor(s.pos.x / cellSize)},${Math.floor(s.pos.z / cellSize)}`;
      let b = grid.get(key);
      if (!b) {
        b = [];
        grid.set(key, b);
      }
      b.push(s);
    }
  }

  const getNeighbors = (s: Subject): Subject[] => {
    const cx = Math.floor(s.pos.x / cellSize);
    const cz = Math.floor(s.pos.z / cellSize);
    const out: Subject[] = [];
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const b = grid.get(`${cx + ox},${cz + oz}`);
        if (!b) continue;
        for (const o of b) if (o.id !== s.id) out.push(o);
      }
    }
    return out;
  };

  // Channel 1: External observation (rotated window of 8 NPCs)
  if (runObservation) {
    const start = (state.tick * 3) % alive.length;
    const count = Math.min(8, alive.length);
    for (let i = 0; i < count; i++) {
      const obs = alive[(start + i) % alive.length];
      const neighbors = getNeighbors(obs);
      if (neighbors.length > 0) {
        observeActor(state, obs, neighbors[i % neighbors.length]);
      }
    }
  }

  // Channel 2: Autonomous local speech (population-scaled, bounded to protect perf)
  if (runSocial) {
    const start = (state.tick * 5) % alive.length;
    const speechCap = Math.max(2, Math.min(12, Math.ceil(alive.length / 40)));
    let spokenThisTick = 0;
    const pa = state.politicsAndArmies ? ensurePoliticsAndArmiesState(state) : null;
    for (let i = 0; i < Math.min(speechCap * 6, alive.length) && spokenThisTick < speechCap; i++) {
      const sp = alive[(start + i) % alive.length];
      const actor = ensureActorCommState(rc, sp);
      if (state.tick - actor.lastSpeakTick < 24) continue;

      const neighbors = getNeighbors(sp);
      if (neighbors.length === 0) continue;

      const nearest = neighbors[0];
      const d = dist2(sp.pos, nearest.pos);
      if (d > 26) continue;

      // Utility check: silent NPCs talk less unless urgent!
      const urgentThreat = sp.rzx.limbic.threat > 0.62;
      const talkRoll = detRand(hashString(`${sp.id}:talk:${state.tick}`));
      if (!urgentThreat && talkRoll > actor.talkativeness) continue;

      // Select highest-value semantic message to emit
      if (urgentThreat) {
        emitSemanticMessage(state, sp, {
          category: 'army_alert',
          speechAct: 'warn',
          style: 'shout',
          emotionTone: 'alarmed',
          urgency: 0.88,
          confidence: 0.78,
          sourceKind: 'direct_observation',
          claimedFactKey: `threat:${sp.homeHubId}:${Math.floor(state.tick / 30)}`,
          claimedValue: 'danger_nearby',
          tags: ['опасность', 'тревога', 'позиция'],
          components: { actorId: sp.id, eventKind: 'threat_spotted' },
          summaryRu: `Осторожно! Рядом замечена опасность — держитесь вместе!`,
          summaryEn: 'Watch out! Danger spotted nearby — stay together!',
        });
        spokenThisTick += 1;
        continue;
      }

      // Retell a high-salience belief/rumor if known
      const topBelief = actor.beliefs.sort((a, b) => b.salience - a.salience)[0];
      if (topBelief && talkRoll < 0.4) {
        retellBelief(state, sp, topBelief);
        spokenThisTick += 1;
        continue;
      }

      // Share trade intel if merchant/hub shortage detected
      const homeHub = state.hubs.find((h) => h.id === sp.homeHubId);
      if (pa && homeHub && pa.markets[homeHub.id] && homeHub.stores.grain < 20) {
        emitSemanticMessage(state, sp, {
          category: 'trade_intel',
          speechAct: 'tell',
          style: 'normal',
          emotionTone: 'skeptical',
          urgency: 0.62,
          confidence: 0.8,
          claimedFactKey: `deficit:grain:${homeHub.id}`,
          claimedValue: 'low',
          tags: ['зерно', 'рынок', 'дефицит'],
          components: { commodity: 'grain', hubId: homeHub.id, resourceNeed: 'grain' },
          summaryRu: `В ${homeHub.name} не хватает зерна — там сейчас выгодная цена для подвоза.`,
          summaryEn: `${homeHub.name} is short on grain — delivery pays well.`,
        });
        spokenThisTick += 1;
        continue;
      }

      // Share meme teaching occasionally
      const meme = Object.values(actor.memes).find((m) => m.state === 'acquired' || m.state === 'mastered');
      if (meme && talkRoll < 0.25) {
        emitSemanticMessage(state, sp, {
          category: 'meme_teaching',
          speechAct: 'explain',
          style: 'quiet',
          emotionTone: 'calm',
          urgency: 0.3,
          confidence: 0.72,
          tags: [meme.tag, 'опыт'],
          memeRefId: meme.id,
          components: { memeTag: meme.tag, memeRuleRu: meme.ruleRu, memeRuleEn: meme.ruleEn },
          summaryRu: `Запомни: ${meme.ruleRu}`,
          summaryEn: `Remember: ${meme.ruleEn}`,
        });
        spokenThisTick += 1;
        continue;
      }

      // Invite nearby ally to cooperate on speaker's real active action card when eligible (enables natural JointPlan!)
      const activeCard = sp.lastActionCardId ? getNpcActionCardById(sp.lastActionCardId) : undefined;
      const mirrorTrust = nearest ? (sp.rzx.mirror[nearest.id]?.perceivedTrustworthiness ?? sp.relations[nearest.id]?.trust ?? 0.45) : 0.45;
      if (activeCard && mirrorTrust >= 0.44 && (activeCard.requiresPartner || activeCard.category === 'social' || activeCard.category === 'craft' || activeCard.category === 'initiatives')) {
        emitSemanticMessage(state, sp, {
          category: 'card_proposal',
          speechAct: 'invite',
          style: d < 8 ? 'quiet' : 'normal',
          emotionTone: sp.fatigue > 0.6 ? 'weary' : 'warm',
          urgency: 0.46,
          confidence: sp.rzx.sharedIntent.confidence,
          cardRefId: activeCard.id,
          tags: ['кооперация', 'план', activeCard.memeTag],
          components: { actorId: sp.id, plannedAction: activeCard.name },
          summaryRu: `Присоединяйся: «${activeCard.name}» — вместе справимся быстрее.`,
          summaryEn: `Join me on: ${activeCard.name}.`,
        });
        spokenThisTick += 1;
        continue;
      }

      // Default: explain current action & intent (complementing observation!)
      emitSemanticMessage(state, sp, {
        category: 'present_action',
        speechAct: 'explain',
        style: d < 8 ? 'quiet' : 'normal',
        emotionTone: sp.fatigue > 0.6 ? 'weary' : 'calm',
        urgency: 0.25,
        confidence: sp.rzx.sharedIntent.confidence,
        tags: ['действие', sp.rzx.sharedIntent.actionKind],
        components: { actorId: sp.id, plannedAction: sp.rzx.sharedIntent.actionKind },
        summaryRu: `Сейчас выполняю: ${sp.rzx.sharedIntent.goal}.`,
        summaryEn: `Currently doing: ${sp.rzx.sharedIntent.actionKind}.`,
      });
      spokenThisTick += 1;
    }
  }

  // Reconstructive memory & belief decay
  if (runDecay) {
    for (const actor of Object.values(rc.actors)) {
      for (const b of actor.beliefs) {
        b.confidence = clamp01(b.confidence - (b.isRumor ? 0.015 : 0.005));
      }
      actor.beliefs = actor.beliefs.filter((b) => b.confidence > 0.08);
      for (const m of Object.values(actor.memes)) {
        if (state.tick - m.lastTick > 900 && m.state !== 'mastered') {
          m.strength = clamp01(m.strength - 0.04);
          if (m.strength < 0.14) m.state = 'forgotten';
        }
      }
    }
    for (const p of rc.promises) {
      if (p.status === 'active' && state.tick > p.dueTick) {
        p.status = 'expired';
      }
    }
  }

  const dtMs = nowMs() - t0;
  rc.telemetry.cpuMsTotal += dtMs;
  rc.telemetry.lastTickCpuMs = dtMs;
}

// === 12. Diagnostics & Information Inspector Queries ===

export function getNpcInformationTrace(state: WorldState, npcId: string): NpcInfoTrace | null {
  const npc = state.subjects.find((s) => s.id === npcId);
  if (!npc) return null;
  const rc = ensureRelationalCommState(state);
  const actor = ensureActorCommState(rc, npc);
  const nameOf = (id: string) => state.subjects.find((s) => s.id === id)?.name ?? id;

  const received = actor.receivedReports
    .slice()
    .reverse()
    .slice(0, 20)
    .map((r) => ({
      ...r,
      message: rc.messages.find((m) => m.id === r.messageId),
      fromName: nameOf(r.fromSpeakerId),
    }));

  const sent = actor.sentMessageIds
    .slice()
    .reverse()
    .slice(0, 14)
    .map((mid) => {
      const message = rc.messages.find((m) => m.id === mid);
      if (!message) return null;
      const recipients = rc.reports
        .filter((r) => r.messageId === mid)
        .map((r) => ({
          toId: r.toListenerId,
          toName: nameOf(r.toListenerId),
          comprehension: r.comprehension,
          believed: r.believed,
        }));
      return { message, recipients };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const relatedRumors = rc.rumorChains
    .filter((ch) => ch.originatorId === npcId || ch.hops.some((h) => h.fromId === npcId || h.toId === npcId))
    .slice(-10)
    .reverse();

  const liesExposed = rc.lies.filter((l) => l.exposed && (l.liarId === npcId || l.exposedById === npcId || l.victimIds.includes(npcId)));
  const jointPlans = rc.jointPlans.filter((jp) => jp.participantIds.includes(npcId));

  return {
    npcId,
    name: npc.name,
    channel: actor.channel,
    received,
    sent,
    beliefs: actor.beliefs.slice().sort((a, b) => b.updatedTick - a.updatedTick).slice(0, 16),
    memes: Object.values(actor.memes).sort((a, b) => b.strength - a.strength),
    relations: Object.values(actor.relations).sort((a, b) => b.sharedHistory - a.sharedHistory).slice(0, 10),
    relatedRumors,
    liesExposed,
    jointPlans,
  };
}

export function traceMessageLineage(
  state: WorldState,
  messageId: string,
): {
  message?: SemanticMessage;
  worldEvent?: WorldEventRecord;
  rumorChain?: RumorChain;
  lieRecord?: LieRecord;
  reports: ReportedInformation[];
} {
  const rc = ensureRelationalCommState(state);
  const message = rc.messages.find((m) => m.id === messageId);
  const worldEvent = message?.originEventId ? rc.worldEvents.find((e) => e.id === message.originEventId) : undefined;
  const rumorChain = rc.rumorChains.find((r) => r.hops.some((h) => h.messageId === messageId) || (message?.originEventId && r.originEventId === message.originEventId));
  const lieRecord = rc.lies.find((l) => l.messageId === messageId);
  const reports = rc.reports.filter((r) => r.messageId === messageId);
  return { message, worldEvent, rumorChain, lieRecord, reports };
}
