/**
 * Fundamental ontology and data contracts for RZX WORLD.
 * Derived structures (clusters, roles/attire, norms) are discovered from
 * interactions rather than hardcoded as fixed gameplay classes.
 */

export const RESONANT_TOKEN_IDS = [
  'αορατη-πυκνωση-επικοινωνιας',
  'προλεκτικη-κοινοτητα-υφης',
  'ελασματικη-συνυφανση-καθρεπτισμου',
  'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
  'εντροπικη-πληροφορικοτητα-καθρεπτισμου',
  'ανασταλτικη-συνενοηση',
  'πολυεστιακη-ημιφωτιση',
  'μεταδιαλεκτικος-συναισθητικος-συντονισμος',
] as const;

export type ResonantTokenId = (typeof RESONANT_TOKEN_IDS)[number];

export const RESONANT_TOKEN_GLOSS: Record<ResonantTokenId, string> = {
  'αορατη-πυκνωση-επικοινωνιας': 'невидимая плотность коммуникации',
  'προλεκτικη-κοινοτητα-υφης': 'доязыковая тканевая общность',
  'ελασματικη-συνυφανση-καθρεπτισμου': 'пластинчатое переплетение отражения',
  'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 'эмпатическая неясность активации',
  'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 'энтропийная информативность отражения',
  'ανασταλτικη-συνενοηση': 'тормозящая коммуникация',
  'πολυεστιακη-ημιφωτιση': 'многофокусная полутень',
  'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 'метадиалектический эмпатический резонанс',
};

export const RZX_MODES = [
  'perceptive-dialectics',
  'quantum-resonance',
  'nonverbal-reflection',
  'translogical',
  'polyphonic-state',
  'meta-token-overlap',
  'entangled-silence',
] as const;

export type RzxMode = (typeof RZX_MODES)[number];

export const RZX_OPERATORS = [
  'FRACTALIZE',
  'NOISE',
  'RHYTHM',
  'RESONATE',
  'GLITCH',
  'DEPTH',
  'VOID',
  'FLOW',
  'SEED',
  'MUTATE',
] as const;

export type RzxOperator = (typeof RZX_OPERATORS)[number];

export type MaterialKind = 'grain' | 'timber' | 'stone' | 'water' | 'tools';

export interface MaterialBundle {
  grain: number;
  timber: number;
  stone: number;
  water: number;
  tools: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface MetaSyntaxNode {
  id: string;
  label: string;
  layer: 'perception' | 'token' | 'memory' | 'drive' | 'intent';
  weight: number;
  links: string[];
}

export interface ResonantTokenState {
  id: ResonantTokenId;
  activation: number; // 0..1 dynamic resonance
  bias: number; // -0.5..0.5 learned drift from FeedbackLoop
  contextTags: string[];
  // Reconstructed core token contract (optional for save compatibility)
  form?: string;
  meaning?: string;
  polarity?: number; // -1..1 (negative=inhibitory/threat, positive=constructive/social)
  active?: boolean;
  resonanceLevel?: number; // 0..1 post-DialecticField effective resonance
  source?: string;
  lastActivatedTick?: number;
  decayRate?: number;
}

export interface DialecticNodeState {
  id: ResonantTokenId;
  form: string;
  meaning: string;
  polarity: number; // -1..1
  activation: number; // 0..1 raw energy
  resonanceLevel: number; // 0..1 net field-coupled resonance
  salience: number; // 0..1 attentional weight
  active: boolean;
  suppressed: boolean; // transient suppression (NOT deletion from memory!)
  suppressionReason?: string;
  attentionDisplaced: boolean;
  blockedUntilTick: number;
  source: string;
  ageTicks: number;
  lastActivatedTick: number;
  decayRate: number;
  echoCharge: number; // 0..1 temporal reverberation carried across ticks
  interactions: Array<{ peerId: ResonantTokenId; kind: 'amplify' | 'inhibit' | 'compete' | 'resonate'; strength: number }>;
}

export interface DialecticModifier {
  id: string;
  targetId: ResonantTokenId;
  kind: 'amplify' | 'suppress' | 'bias' | 'context' | 'echo';
  magnitude: number; // 0..1
  polarityShift: number; // -0.5..0.5
  source: string; // e.g. 'memory:mem-12', 'meme:cooperation', 'mirror:sub-4', 'mode:polyphonic'
  expiresTick: number;
}

export interface DialecticFieldState {
  nodes: Record<ResonantTokenId, DialecticNodeState>;
  modifiers: DialecticModifier[];
  coherence: number; // 0..1 field harmony
  conflictEnergy: number; // 0..1 dialectic tension
  dominantTokenId: ResonantTokenId;
  secondaryTokenId: ResonantTokenId;
  dominantSynthesis: string; // emergent label from top interacting pair
  tensionPairs: Array<{ a: ResonantTokenId; b: ResonantTokenId; tension: number; reason: string }>;
  suppressedIds: ResonantTokenId[];
  collapsedIds: ResonantTokenId[]; // transiently collapsed from attention (memories preserved!)
  echoIds: ResonantTokenId[];
  lastComputedTick: number;
  lastOperatorsApplied: Array<{ op: RzxOperator; reason: string; targetSummary: string; deltaEnergy: number }>;
}

export interface RzxDecisionTrace {
  tick: number;
  stimulusSummary: string;
  perceivedEvents: string[];
  retrievedMemoryIds: string[];
  retrievedMemorySummaries: string[];
  activatedMemes: string[];
  activeMode: RzxMode;
  modeEffect: string;
  appliedOperators: Array<{ op: RzxOperator; reason: string; targetSummary: string; deltaEnergy: number }>;
  dialecticConflict: number;
  dialecticCoherence: number;
  dialecticSynthesis: string;
  suppressedTokens: ResonantTokenId[];
  collapsedTokens: ResonantTokenId[];
  echoedTokens: ResonantTokenId[];
  mirrorSummary: string[];
  pfcImpulseAction: SharedIntent['actionKind'];
  pfcFinalAction: SharedIntent['actionKind'];
  pfcInhibited: boolean;
  pfcReason: string;
  competingIntents: Array<{ action: SharedIntent['actionKind']; score: number; reason: string }>;
  chosenIntent: SharedIntent['actionKind'];
  chosenOrigin: SharedIntent['origin'];
  lastCardConsidered?: string;
  lastCardOutcome?: string;
  lastFeedbackDelta?: number;
  lastFeedbackNote?: string;
  causalChain: string[];
}

export interface MirrorEstimate {
  subjectId: string;
  perceivedValence: number; // -1..1 (estimated, can be wrong)
  perceivedTrustworthiness: number; // 0..1
  perceivedIntent: string;
  uncertainty: number; // 0..1
  lastUpdatedTick: number;
}

export type IntentCategory =
  | 'work'
  | 'move'
  | 'rest'
  | 'communicate'
  | 'trade'
  | 'build'
  | 'explore'
  | 'social'
  | 'defend'
  | 'combat'
  | 'retreat'
  | 'arrest'
  | 'rescue'
  | 'deliver'
  | 'migrate'
  | 'political'
  | 'reflex'
  | 'logistics'
  | 'shelter'
  | 'diplomatic'
  | 'economic';

export type CognitiveSignalKind =
  | 'ThreatPerceived'
  | 'SocialWarningReceived'
  | 'ResourceShortageObserved'
  | 'PositiveInteractionExperienced'
  | 'PhysicalInjuryReceived'
  | 'DecreeReceived'
  | 'ConflictObserved'
  | 'PredictionFailed'
  | 'DutyTriggered'
  | 'EnvironmentalShock'
  | 'BeaconAlert'
  | 'ThreatCue'
  | 'OpportunityCue'
  | 'SocialReassurance'
  | 'AuthorityPressure'
  | 'ResourceDeficit'
  | 'UncertaintyDetected';

export interface CognitiveSignal {
  id: string;
  kind: CognitiveSignalKind;
  sourceId: string;
  sourceModule: string;
  intensity: number; // 0..1
  confidence: number; // 0..1
  valenceHint?: number; // -1..1
  threatHint?: number; // 0..1
  opportunityHint?: number; // 0..1
  arousalHint?: number; // 0..1
  contextTag: string;
  tick: number;
}

export type ExecutionOutcomeKind =
  | 'success'
  | 'partial_success'
  | 'failure'
  | 'blocked'
  | 'refused'
  | 'intervened'
  | 'interrupted'
  | 'retreated'
  | 'unexpected'
  | 'neutral'
  | 'unobserved';

export interface FeedbackAttribution {
  outcomeKind: ExecutionOutcomeKind;
  selfCaused: boolean; // true if action/plan itself failed; false if external surprise/ambush/weather
  externalFactor?: string;
  actionKind?: SharedIntent['actionKind'];
  intentCategory?: IntentCategory;
  cardId?: string;
  socialCardId?: string;
  jointPlanId?: string;
  targetId?: string;
  assumptionsBroken?: string[];
}

export interface IntentProposal {
  id: string;
  proposerModule: string;
  actionKind: SharedIntent['actionKind'];
  intentCategory: IntentCategory;
  goal: string;
  targetId?: string;
  targetPos?: Vec2;
  targetHubId?: string;
  cardId?: string;
  socialCardId?: string;
  jointPlanId?: string;
  mandateId?: string;
  urgency: number; // 0..1
  priority: number; // 0..1
  risk: number; // 0..1
  confidence: number; // 0..1
  expectedOutcome: number; // 0..1
  expectedDurationTicks?: number;
  resourceRequirements?: Partial<MaterialBundle>;
  socialImpact?: number; // -1..1
  interruptible: boolean;
  isReflex?: boolean;
  motivationBasis: string;
  reasonRu?: string;
  origin: SharedIntent['origin'];
  createdTick: number;
  expiresTick: number;
}

export interface ExecutionPlan {
  intentId: string;
  proposalId?: string;
  proposerModule: string;
  actionKind: SharedIntent['actionKind'];
  intentCategory: IntentCategory;
  targetPos?: Vec2;
  targetId?: string;
  targetHubId?: string;
  cardId?: string;
  socialCardId?: string;
  jointPlanId?: string;
  startedTick: number;
  expectedDurationTicks: number;
  expectedOutcome: number;
  interruptible: boolean;
  isReflex: boolean;
  status: 'active' | 'completed' | 'interrupted' | 'blocked' | 'refused' | 'failed';
  lastUpdatedTick: number;
  note?: string;
}

export interface LeftChannelPacket {
  tick: number;
  enabled: boolean;
  semanticCoherence: number;
  activeConcepts: string[];
  workingMemory: string[];
  hypotheses: Array<{ label: string; confidence: number; valence: number; source: string }>;
  normPressure: number; // 0..1 from decrees / authority / social rules
  socialValence: number; // -1..1 from trust/resentment/relations
  contradictionSignal: number; // 0..1 from conflicting beliefs/rumors/memories
  memeGuidance: string[];
  preferredActionBias: Partial<Record<SharedIntent['actionKind'], number>>;
}

export type SpatialPerceptKind =
  | 'threat_npc'
  | 'social_npc'
  | 'retreating_ally'
  | 'skirmish'
  | 'fair'
  | 'beacon'
  | 'resource_site'
  | 'hub';

export interface NpcSensoryProfile {
  /** Characteristic vision distance (m) where visual decay = 0.5, individualized per NPC. */
  visionRadius: number;
  /** Characteristic hearing distance (m) where acoustic decay = 0.5, individualized per NPC. */
  hearingRadius: number;
  /** Smooth rational vision decay exponent (typically 1.9..2.35). */
  visionExponent: number;
  /** Smooth rational hearing decay exponent (typically 1.45..1.8). */
  hearingExponent: number;
  /** Environmental visual clarity multiplier (lighting, weather, mist). */
  lightingFactor: number;
  /** Ambient acoustic masking (0..1). */
  ambientNoise: number;
  /** Personal physical acuity factor (species, role, experience, age, fatigue, wounds). */
  acuityFactor: number;
}

export interface SpatialPercept {
  id: string;
  kind: SpatialPerceptKind;
  label: string;
  pos: Vec2;
  distance: number;
  /** Sensory channel breakdown */
  visualStrength: number; // 0..1 (affected by distance, gaze angle, lighting, terrain/building occlusion)
  audioStrength: number; // 0..1 (omnidirectional, louder sources carry further, partially passes obstacles)
  dominantChannel: 'vision' | 'hearing' | 'multimodal';
  visionOcclusion: number; // 0..1 (0 = clear LOS, 1 = fully blocked visually)
  audioTransmission: number; // 0..1 (fraction of sound passing obstacles)
  /** 4 distinct interacting components of spatial perception */
  perceptualStrength: number; // A: 0..1 presence in current perception
  perceptualConfidence: number; // B: 0..1 identification & interpretation accuracy
  motivationalRelevance: number; // C: 0..1 impact on motivation, fear, interest, opportunity & RZX
  actionAccessibility: number; // D: 0..1 physical feasibility of reaching/acting on target
  /** Intrinsic non-spatial salience (0..1) before spatial competition */
  intrinsicSalience: number;
  /** Valence polarity (-1 = threat/danger, +1 = opportunity/ally, 0 = ambiguous/neutral) */
  valencePolarity: number;
  /** Composite spatial competition pull for ranking competing percepts */
  effectivePull: number;
  /** Optional observable kinematic/social hints (strictly non-telepathic!) */
  approaching?: boolean;
  retreating?: boolean;
  armed?: boolean;
  speaking?: boolean;
  suggestedAction?: SharedIntent['actionKind'];
}

export interface RightChannelPacket {
  tick: number;
  enabled: boolean;
  spatialClarity: number; // 0..1 consumed downstream in uncertainty, risk, pathing & synthesis
  affordanceScore: number; // 0..1
  motorReadiness: number; // 0..1
  bodyUrgency: number; // 0..1 physiological + integrity urgency
  contactFeasibility: number; // 0..1 physical feasibility of approaching/acting on target
  retreatFeasibility: number; // 0..1 physical feasibility of withdrawal/shelter
  spatialThreatCue: number; // 0..1 strictly kinematic/observable physical cue (never omniscient enemy label!)
  nonverbalCue: 'calm' | 'tense' | 'approaching' | 'speaking' | 'distant' | 'obscured';
  preferredActionBias: Partial<Record<SharedIntent['actionKind'], number>>;
  /** Optional 4-component spatial perception summary for downstream RZX & inspection */
  dominantPerceptId?: string;
  dominantPerceptStrength?: number;
  dominantPerceptConfidence?: number;
  dominantPerceptRelevance?: number;
  dominantPerceptAccessibility?: number;
  competingPerceptCount?: number;
  perceptualAmbiguity?: number;
}

export interface HemisphericSynthesis {
  tick: number;
  leftWeight: number; // 0..1
  rightWeight: number; // 0..1
  interhemisphericTension: number; // 0..1 conflict between Left & Right channels
  metaSyntaxCoherence: number; // 0..1 structural coherence of active MetaSyntax
  metaSyntaxContradiction: number; // 0..1
  dominantBiasSummary: string;
  resolvedConflictNote: string;
}

export interface SharedIntent {
  id: string;
  goal: string;
  targetPos?: Vec2;
  targetId?: string;
  actionKind:
    | 'forage'
    | 'fell-timber'
    | 'quarry-stone'
    | 'draw-water'
    | 'craft-tools'
    | 'tend-beacon'
    | 'repair-road'
    | 'escort-envoy'
    | 'pilot-transport'
    | 'trade-fair'
    | 'migrate'
    | 'haul'
    | 'build'
    | 'observe'
    | 'converse'
    | 'deliver'
    | 'rest'
    | 'patrol'
    | 'seek-shelter'
    | 'withdraw';
  speechDraft: string;
  gesture: 'nod' | 'beckon' | 'point' | 'guard' | 'pause' | 'shrug' | 'lantern-raise';
  channelAlignment: number; // 0..1 (conflicts when low)
  confidence: number; // 0..1
  origin: 'autonomous' | 'mandate' | 'social' | 'crisis';
  mandateId?: string;
  // Unified brain intent metadata (optional for save compatibility)
  intentCategory?: IntentCategory;
  proposalId?: string;
  proposerModule?: string;
  cardId?: string;
  socialCardId?: string;
  jointPlanId?: string;
  isReflex?: boolean;
  interruptible?: boolean;
  expectedOutcome?: number;
  priority?: number;
  risk?: number;
  // Extended Intent Lifecycle & Dynamic Re-evaluation (Part II §3 + Part V §9)
  lifecycleStatus?: 'forming' | 'active' | 'waiting' | 'suspended' | 'interrupted' | 'revised' | 'abandoned' | 'completed';
  originalMotive?: string;
  originalTargetId?: string;
  desiredOutcome?: string;
  attemptCount?: number;
  suspendedReason?: string;
  violenceLevel?: 'none' | 'stop_threat' | 'inflict_pain' | 'wound' | 'kill';
  willingnessToUseWeapon?: number;
  competingMotivations?: Array<{ motive: string; weight: number; chosen: boolean }>;
  revisionHistory?: Array<{ tick: number; prevGoal: string; newGoal: string; reasonRu: string }>;
}

export interface FeedbackRecord {
  tick: number;
  expectedOutcome: number; // 0..1
  actualOutcome: number; // 0..1
  divergence: number; // actual - expected
  emotionalShift: number;
  note: string;
  outcomeKind?: ExecutionOutcomeKind;
  selfCaused?: boolean;
  externalFactor?: string;
  actionKind?: SharedIntent['actionKind'];
  intentCategory?: IntentCategory;
}

export interface MemoryTrace {
  id: string;
  tick: number;
  channel: 'episodic' | 'semantic' | 'spatial' | 'procedural' | 'social' | 'rumor';
  summary: string;
  objectiveEventId?: string;
  sourceId: string; // 'self' or another subject id
  hopCount: number; // 0 = direct observation, >0 = transmitted
  confidence: number; // 0..1 decays over time and hops
  emotionalCharge: number; // -1..1
  salience: number; // 0..1
  location?: Vec2;
  mutated: boolean;
  // Unified memory lifecycle fields (optional for backward compatibility)
  reinforcementCount?: number;
  lastAccessedTick?: number;
  consolidated?: boolean;
  distortionCount?: number;
  tags?: string[];
  // HESOL emotional memory integration (optional for save compatibility)
  emotionTags?: string[];
  emotionIntensity?: number; // 0..1
  relatedActorIds?: string[];
  emotionOrigin?: string;
  reappraisalCount?: number;
}

export interface AsymmetricRelation {
  targetId: string;
  familiarity: number; // 0..1
  trust: number; // 0..1
  reliance: number; // 0..1
  wariness: number; // 0..1
  obligation: number; // -1..1 (positive = owes target)
  sharedEvents: number;
  lastInteractionTick: number;
  // Distinct authority/social perception axes (optional for save compatibility; never collapsed into one scalar)
  legitimacyBelief?: number; // 0..1 perceived rightfulness of authority
  fearOfAuthority?: number; // 0..1 fear of enforcement consequences
  resentment?: number; // 0..1 accumulated grievance against this actor/authority
  powerIdentification?: number; // 0..1 desire to belong to or serve this authority structure
  compliance?: number; // 0..1 observed willingness to execute orders (distinct from loyalty!)
  // HESOL multi-dimensional emotional relationship axes (never collapsed into one label)
  respect?: number; // 0..1
  affection?: number; // 0..1 sympathy/warmth
  attachment?: number; // 0..1 enduring emotional bond
  love?: number; // 0..1 romantic/deep devotion
  fear?: number; // 0..1 personal fear of this actor
  jealousy?: number; // 0..1
  gratitude?: number; // 0..1
  irritation?: number; // 0..1
  envy?: number; // 0..1
  contempt?: number; // 0..1
}

// === HESOL Multi-Level Emotional Architecture (embedded inside RzxState — single unified brain) ===

export type HesolReactionKind =
  // Positive
  | 'joy'
  | 'relief'
  | 'positive_surprise'
  | 'delight'
  | 'pleasure'
  | 'inspiration'
  | 'admiration'
  | 'gratitude'
  | 'excitement'
  | 'amusement'
  // Negative
  | 'fear'
  | 'fright'
  | 'irritation'
  | 'anger'
  | 'rage'
  | 'sadness'
  | 'disappointment'
  | 'embarrassment'
  | 'shame'
  | 'disgust'
  | 'annoyance'
  | 'anxiety'
  | 'worry'
  // Complex & mixed
  | 'fascination'
  | 'awkwardness'
  | 'pride'
  | 'guilt'
  | 'relief_after_fear'
  | 'joy_with_anxiety'
  | 'envy_with_admiration'
  | 'love_with_jealousy'
  | 'respect_with_fear'
  | 'anger_with_affection';

export interface HesolReaction {
  id: string;
  kind: HesolReactionKind | string;
  intensity: number; // 0..1
  valence: number; // -1..1
  arousal: number; // 0..1
  targetId?: string;
  origin: string;
  createdTick: number;
  decayRate: number; // per cognitive step
  blendedWith?: string;
}

export type HesolEnduringStateKind =
  | 'infatuation'
  | 'attachment'
  | 'resentment'
  | 'jealousy'
  | 'envy'
  | 'pride'
  | 'loneliness'
  | 'depression'
  | 'prolonged_sadness'
  | 'inspiration'
  | 'euphoria'
  | 'emotional_exhaustion'
  | 'prolonged_anxiety'
  | 'distrust'
  | 'gratitude'
  | 'belonging'
  | 'grief'
  | 'disillusionment'
  | 'deep_respect'
  | 'emotional_dependence'
  | 'sustained_safety';

export interface HesolEnduringState {
  id: string;
  kind: HesolEnduringStateKind;
  intensity: number; // 0..1
  targetId?: string;
  origin: string;
  history: string[];
  startedTick: number;
  lastUpdatedTick: number;
  durationTicks: number;
  reinforcementTriggers: string[];
  attenuationTriggers: string[];
  linkedMemoryIds: string[];
  behavioralTendencies: string[];
}

export interface HesolTendencies {
  openness: number; // 0..1 emotional openness
  withdrawnness: number; // 0..1
  wariness: number; // 0..1
  optimism: number; // 0..1
  irritability: number; // 0..1
  rejectionSensitivity: number; // 0..1
  impulsivity: number; // 0..1
  confidence: number; // 0..1
  socialAnxiety: number; // 0..1
  supportSeeking: number; // 0..1
  resilience: number; // 0..1
  riskTaking: number; // 0..1
  conflictAvoidance: number; // 0..1
  empathyContagion: number; // 0..1
}

export interface HesolPsychophysiology {
  tension: number; // 0..1
  control: number; // 0..1 perceived agency/control
  uncertainty: number; // 0..1
  approach: number; // 0..1 approach drive
  avoidance: number; // 0..1 avoidance drive
  socialSafety: number; // 0..1
  attentionalFocus: number; // 0..1
  socialExposure: number; // 0..1 perceived scrutiny / crowd exposure
}

export type HesolRegulationStrategy =
  | 'express'
  | 'suppress'
  | 'reframe'
  | 'delay'
  | 'mask'
  | 'impulsive_slip';

export interface HesolRegulationState {
  strategy: HesolRegulationStrategy;
  feltEmotion: string;
  displayedEmotion: string;
  isMasked: boolean;
  regretLoad: number; // 0..1
  selfControlReserve: number; // 0..1
  lastRegulatedTick: number;
  lastNote?: string;
}

export type NonverbalFacialKind =
  | 'neutral'
  | 'smile'
  | 'frown'
  | 'blush_embarrassed'
  | 'confident'
  | 'startled'
  | 'irritated'
  | 'sad'
  | 'proud'
  | 'affectionate'
  | 'masked_calm';

export type NonverbalPostureKind =
  | 'relaxed'
  | 'approaching'
  | 'distancing'
  | 'defensive'
  | 'demonstrative'
  | 'nervous_fidget'
  | 'conversing'
  | 'arguing'
  | 'embracing'
  | 'pushing_away';

export type NonverbalGestureKind =
  | 'none'
  | 'nod'
  | 'shrug'
  | 'point'
  | 'wave'
  | 'beckon'
  | 'touch'
  | 'hug'
  | 'push_away'
  | 'guard'
  | 'lantern_raise'
  | 'pause'
  | 'applaud'
  | 'scoff';

export interface NonverbalExpressionState {
  gazeTargetId?: string;
  eyeContact: boolean;
  avertingGaze: boolean;
  facialExpression: NonverbalFacialKind;
  posture: NonverbalPostureKind;
  gestureIntent: NonverbalGestureKind;
  socialDistanceIntent: 'close' | 'normal' | 'distant' | 'avoid';
  isMasked: boolean;
  intensity: number; // 0..1
  lastUpdatedTick: number;
}

export interface HesolEmotionalState {
  reactions: HesolReaction[];
  states: HesolEnduringState[];
  tendencies: HesolTendencies;
  psychophys: HesolPsychophysiology;
  regulation: HesolRegulationState;
  nonverbal: NonverbalExpressionState;
  dominantReaction?: string;
  dominantEnduringState?: HesolEnduringStateKind;
  contradictionLevel: number; // 0..1 simultaneous opposing feelings
  lastSocialContactTick: number;
  lastEmotionalStepTick: number;
  totalReactionsTriggered: number;
  totalReappraisals: number;
}

// === RZX Intent-Oriented Search, Spatial/Person Memory & Social Navigation (embedded in RzxState) ===

export type ProtectedSpatialCategory =
  | 'FOOD_SOURCE'
  | 'WATER_SOURCE'
  | 'SHELTER'
  | 'SLEEP_LOCATION'
  | 'WARMTH_SOURCE'
  | 'HOME'
  | 'SOCIAL_REFUGE'
  | 'SETTLEMENT'
  | 'WORKPLACE'
  | 'LANDMARK'
  | 'RESOURCE';

export interface ProtectedSpatialMemoryEntry {
  id: string;
  category: ProtectedSpatialCategory;
  role: 'primary' | 'alternative' | 'historical';
  protectedSlot: boolean;
  placeName: string;
  objectLabel: string;
  /** Subjective reference to a world entity (may be undefined when known by name only, or stale/misidentified). */
  entityRefId?: string;
  /** Approximate remembered position (undefined when NPC knows name/association only, NOT coordinates!). */
  approxPos?: Vec2;
  landmarkHint?: string;
  directionHint?: string;
  perceivedExists: boolean;
  believedDestroyed?: boolean;
  confidence: number; // 0..1
  sourceId: string; // 'self' or another NPC id
  originatorId?: string;
  hopCount: number;
  isRumor?: boolean;
  observedTick: number;
  lastVerifiedTick?: number;
  failedChecks: number;
  /** Strictly read-only Observatory diagnostic tag (NEVER read by NPC cognition!). */
  misidentifiedFromId?: string;
}

export interface KnownRouteRecord {
  id: string;
  fromLabel: string;
  toLabel: string;
  targetSpatialId?: string;
  waypoints: Vec2[];
  landmarks: string[];
  directionHint?: string;
  confidence: number; // 0..1
  sourceId: string;
  learnedTick: number;
  failedAttempts: number;
  lastOutcome?: 'success' | 'blocked' | 'wrong_route' | 'missing_target' | 'abandoned';
  obstaclesNoted?: string[];
}

export type PersonLocationKind =
  | 'HOME'
  | 'WORKPLACE'
  | 'USUAL_LOCATION'
  | 'LAST_SEEN'
  | 'LAST_KNOWN_ROUTE'
  | 'ASSOCIATED_LOCATION'
  | 'SOCIAL_HUB'
  | 'KNOWN_CONTACTS'
  | 'POSSIBLE_CONTACTS';

export interface PersonLocationMemory {
  id: string;
  /** Subjective entity link (may be undefined or point to wrong same-named person until corrected!). */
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
  associatedPlaceLabels: string[];
  knownContactIds: string[];
  possibleContactIds: string[];
  confidence: number; // 0..1
  sourceId: string;
  originatorId?: string;
  hopCount: number;
  updatedTick: number;
  isStale?: boolean;
  believedMoved?: boolean;
  misidentificationHistory?: Array<{
    tick: number;
    confusedWithEntityId: string;
    corrected: boolean;
    reasonRu: string;
  }>;
}

export type SearchCategory =
  | 'food'
  | 'water'
  | 'shelter'
  | 'resource'
  | 'place'
  | 'person'
  | 'informant'
  | 'guide'
  | 'information'
  | 'suspect'
  | 'route'
  | 'weapon'
  | 'healer';

export type SearchStrategyKind =
  | 'direct_search'
  | 'search_for_people'
  | 'information_search'
  | 'guidance_search'
  | 'exploratory_search'
  | 'follow_guide'
  | 'verify_contradiction'
  | 'alternative_strategy'
  | 'return_to_known';

export type SearchStageKind =
  | 'detect_gap'
  | 'memory_check'
  | 'evaluate_options'
  | 'approach_informant'
  | 'inquire'
  | 'await_response'
  | 'navigate_lead'
  | 'explore_sector'
  | 'follow_guide'
  | 'verify_local'
  | 'reassess'
  | 'resolved'
  | 'deferred'
  | 'abandoned';

export interface SearchHypothesis {
  id: string;
  summaryRu: string;
  kind: 'location' | 'person_location' | 'intermediary' | 'route' | 'status' | 'guide_offer' | 'alternative';
  targetLabel: string;
  placeLabel?: string;
  approxPos?: Vec2;
  landmarkHint?: string;
  directionHint?: string;
  recommendedContactId?: string;
  recommendedContactName?: string;
  entityRefId?: string;
  sourceId: string;
  originatorId?: string;
  hopCount: number;
  observedPersonally: boolean;
  isRumor: boolean;
  isLieSuspected?: boolean;
  confidence: number; // 0..1
  createdTick: number;
  verifiedStatus: 'unverified' | 'confirmed' | 'refuted' | 'stale' | 'contradicted';
  contradictsHypothesisId?: string;
  rumorChainId?: string;
}

export interface KnowledgeGap {
  id: string;
  kind:
    | 'missing_location'
    | 'missing_place'
    | 'missing_route'
    | 'missing_person'
    | 'missing_intermediary'
    | 'missing_guide'
    | 'unverified_claim'
    | 'contradiction'
    | 'ambiguous_identity';
  descriptionRu: string;
  targetLabel: string;
  resolved: boolean;
  createdTick: number;
  resolvedTick?: number;
}

export interface AskedNpcRecord {
  targetNpcId: string;
  targetName: string;
  questionKind: string;
  topicSummaryRu: string;
  contextVersion: number;
  askedTick: number;
  heard: boolean;
  understood: boolean;
  outcome:
    | 'no_response'
    | 'unknown'
    | 'partial_info'
    | 'full_info'
    | 'recommended_contact'
    | 'guidance_accepted'
    | 'refused'
    | 'evaded'
    | 'suspected_lie'
    | 'contradiction';
  answerSummaryRu?: string;
  messageId?: string;
}

export interface SearchCausalStep {
  tick: number;
  phase:
    | 'world_event'
    | 'perception'
    | 'memory'
    | 'knowledge_gap'
    | 'motivation'
    | 'rzx_evaluation'
    | 'strategy'
    | 'communication'
    | 'movement'
    | 'outcome'
    | 'feedback';
  summaryRu: string;
  alternativesConsidered?: string[];
  chosenReasonRu?: string;
}

export interface SearchDossier {
  id: string;
  ownerId: string;
  originalIntentRu: string;
  currentGoalRu: string;
  triggerReasonRu: string;
  category: SearchCategory;
  targetLabel: string;
  targetPlaceName?: string;
  /** Optional warrant/subject clue id; NEVER used to read coordinates from WorldState! */
  targetEntityHintId?: string;
  status: 'active' | 'resolved' | 'deferred' | 'abandoned';
  priority: number; // 0..1
  motivationalSalience: number; // 0..1
  urgency: number; // 0..1
  strategy: SearchStrategyKind;
  stage: SearchStageKind;
  expansionTier: 'local' | 'spatial' | 'social' | 'informational' | 'strategic';
  /** Increments when genuinely new context (landmark, intermediary, contradiction) arrives, enabling meaningful re-asking. */
  contextVersion: number;
  startedTick: number;
  lastUpdatedTick: number;
  resolvedTick?: number;
  gaps: KnowledgeGap[];
  hypotheses: SearchHypothesis[];
  askedHistory: AskedNpcRecord[];
  checkedPositions: Array<{ pos: Vec2; tick: number; result: string }>;
  failedRouteIds: string[];
  refusalIds: string[];
  deceptionsDetected: Array<{ liarId: string; tick: number; reasonRu: string }>;
  activeTargetNpcId?: string;
  activeWaypoint?: Vec2;
  exploreAngleIdx: number;
  exploreRadius: number;
  guideId?: string;
  jointPlanId?: string;
  arrestId?: string;
  lastEvaluatedOptions?: Array<{ strategy: SearchStrategyKind; score: number; reasonRu: string }>;
  causalTrace: SearchCausalStep[];
}

export interface GuidanceParticipation {
  role: 'guide' | 'follower';
  jointPlanId: string;
  partnerId: string;
  destinationLabel: string;
  /** Known to guide (from guide's own memory); follower relies on visual tracking of guide! */
  destinationPos?: Vec2;
  ownMotiveRu: string;
  startedTick: number;
  lastVisualContactTick: number;
  lastSeenGuidePos?: Vec2;
  status: 'active' | 'arrived' | 'diverged_alternative' | 'lost_sight' | 'guide_stopped' | 'cancelled';
  statusReasonRu?: string;
}

export interface NpcSearchState {
  dossiers: SearchDossier[];
  spatialMemory: ProtectedSpatialMemoryEntry[];
  routes: KnownRouteRecord[];
  personMemory: Record<string, PersonLocationMemory>;
  guidance?: GuidanceParticipation;
  knowledgeGapMotivation: number; // 0..1
  lastSearchStepTick: number;
  totalSearchesStarted: number;
  totalSearchesResolved: number;
  totalInquiriesAsked: number;
  totalGuidanceCompleted: number;
  totalDeceptionsUncovered: number;
}

export interface SearchTelemetryEvent {
  tick: number;
  npcId: string;
  npcName: string;
  kind:
    | 'search_started'
    | 'strategy_changed'
    | 'inquiry_sent'
    | 'inquiry_answered'
    | 'reasked_with_context'
    | 'intermediary_found'
    | 'guidance_accepted'
    | 'guidance_refused'
    | 'guidance_diverged'
    | 'deception_exposed'
    | 'misidentification'
    | 'misidentification_corrected'
    | 'stale_source_verified'
    | 'guard_lead'
    | 'search_resolved'
    | 'search_abandoned';
  summaryRu: string;
  dossierId?: string;
  otherNpcId?: string;
}

export interface SearchSystemTelemetry {
  searchesStarted: number;
  searchesResolved: number;
  searchesAbandoned: number;
  inquiriesSent: number;
  inquiriesAnswered: number;
  inquiriesReaskedWithNewContext: number;
  intermediaryChains: number;
  guidanceRequests: number;
  guidanceAccepted: number;
  guidanceRefused: number;
  guidanceDivergedAlternative: number;
  deceptionsDetected: number;
  misidentificationsOccurred: number;
  misidentificationsCorrected: number;
  rumorSearchInfluences: number;
  guardInvestigationsStarted: number;
  guardIndependentVersions: number;
  staleMemoryChecks: number;
  protectedMemoriesPreserved: number;
  strategySwitches: number;
  recentEvents: SearchTelemetryEvent[];
}

export interface RzxState {
  mode: RzxMode;
  activeOperators: RzxOperator[];
  tokens: Record<ResonantTokenId, ResonantTokenState>;
  metaSyntax: MetaSyntaxNode[];
  limbic: {
    valence: number; // -1..1
    arousal: number; // 0..1
    threat: number; // 0..1
    opportunity: number; // 0..1
  };
  prefrontal: {
    focus: number; // 0..1
    inhibition: number; // 0..1
    horizon: number; // planning depth proxy 0..1
    conflictLoad: number; // 0..1
  };
  leftChannel: {
    semanticCoherence: number;
    activeConcepts: string[];
    vocabStyle: 'terse' | 'observant' | 'metaphorical' | 'pragmatic' | 'hesitant';
  };
  rightChannel: {
    spatialClarity: number;
    affordanceScore: number;
    motorReadiness: number;
  };
  mirror: Record<string, MirrorEstimate>;
  sharedIntent: SharedIntent;
  lastFeedback: FeedbackRecord[];
  lastUtterance: string;
  lastUtteranceTick: number;
  attentionLoad: number; // 0..1
  voicePitch: number;
  voiceRate: number;
  // Reconstructed core state (optional for backward save compatibility)
  dialecticField?: DialecticFieldState;
  lastDecisionTrace?: RzxDecisionTrace;
  cardOutcomeMemory?: Record<string, { attempts: number; successes: number; failures: number; lastOutcome: string; lastTick: number }>;
  // Unified brain cognitive pipeline state (lives inside RzxState — single brain, zero parallel shadow brain)
  pendingSignals?: CognitiveSignal[];
  pendingProposals?: IntentProposal[];
  activeExecutionPlan?: ExecutionPlan;
  leftPacket?: LeftChannelPacket;
  rightPacket?: RightChannelPacket;
  lastSynthesis?: HemisphericSynthesis;
  metaSyntaxLinkWeights?: Record<string, number>;
  limbicDetail?: {
    physicalDanger: number;
    expectedThreat: number;
    socialTension: number;
    uncertaintyLoad: number;
    memoryThreat: number;
    lastSignalCount: number;
  };
  lastMemoryLifecycleTick?: number;
  // HESOL multi-level emotional state (embedded directly inside RzxState — single brain!)
  hesol?: HesolEmotionalState;
  // Intent-Oriented Search, Protected Spatial Memory & Person Location Memory (embedded directly inside RzxState!)
  searchState?: NpcSearchState;
}

export type SilhouetteVariant = 'scout' | 'courier' | 'advisor' | 'guard' | 'traveler';

export interface Subject {
  id: string;
  name: string;
  silhouette: SilhouetteVariant; // emergent appearance based on gear/habits
  homeHubId: string;
  pos: Vec2;
  vel: Vec2;
  heading: number;
  speed: number;
  targetHubId?: string;
  targetPos?: Vec2;
  // Physical organism state (causal, not decorative)
  energy: number; // 0..1
  hydration: number; // 0..1
  fatigue: number; // 0..1
  warmth: number; // 0..1
  integrity: number; // 0..1
  alive: boolean;
  // Extended physical body state: blood, bleeding, balance, posture, consciousness, bandaging (Part III §4-5, §8)
  physiology?: BodyPhysiologyState;
  // Acquired practical experience (emergent from repeated actions, not RPG class)
  experience: Record<string, number>;
  // Physical possessions
  pack: MaterialBundle;
  carriedMessageIds: string[];
  // Cognitive & historical state
  rzx: RzxState;
  memories: MemoryTrace[];
  relations: Record<string, AsymmetricRelation>;
  recentActions: string[];
  gaitPhase: number;
  dwellTimer: number;
  lastConverseTick: number;
  talkPulse: number; // 0..1 visual indicator when speaking
  // Emergent role label computed purely from recent experience/behavior
  observedTendency: string;
  // Always 'full' for ordinary NPCs and non-military groups (retained strictly for save-load migration compatibility).
  // Collective LOD is permitted EXCLUSIVELY on military ArmyEntity / CommandNode structures driven by discipline.
  cognitionLod: 'full' | 'background' | 'abstract';
  // Expedition linkage if participating in an active settlement expedition
  expeditionId?: string;
  migrations?: number;
  arrivedTick?: number;
  influence?: number; // emergent leadership earned strictly from real deeds (0..10+)
  deeds?: string[]; // short personal milestone history
  factionId?: string;
  loyalty?: number; // 0..1 loyalty to current faction / founding domain
  aggression?: number; // 0..1 emergent combat drive from RZX/hunger/wariness
  kills?: number;
  pilotingTransportId?: string; // active cart or barge currently driven by this subject
  pendingMigrationHubId?: string; // destination hub while physically migrating (homeHubId flips ONLY on arrival)
  pendingAidHubId?: string; // allied hub to deposit pack grain aid upon arrival
  pendingBeaconId?: string; // hub or field beacon id being physically refueled with carried timber
  pendingRoadId?: string; // road segment being physically repaired by this worker
  activeConceptId?: string; // latest domain language concept articulated for current real action
  // Governance, distributed decree knowledge, guard institution & autonomous action cards
  isGuard?: boolean;
  detainedUntilTick?: number;
  escortedByGuardId?: string;
  detainedAtHubId?: string;
  disobedienceScore?: number; // accumulated non-compliance 0..1+ (never replaces RZX!)
  decreeKnowledge?: Record<string, DecreeKnowledge>;
  actionCardRepertoire?: string[]; // known NPC action card ids acquired via role/experience/memes
  lastActionCardId?: string;
  lastActionCardTick?: number;
  lastActionCardCombo?: string;
  actionCooldowns?: Record<string, number>;
  // Multifaction layers: biology is strictly separated from culture and organization
  species?: SpeciesId;
  biology?: SubjectBiologyState;
  culture?: IndividualCulturalProfile;
  // RZX Frequency Lab: persistent deterministic scheduler, card timer & event queue
  scheduler?: SubjectSchedulerState;
  cardScheduler?: SubjectCardSchedulerState;
  pendingEvents?: RzxCognitiveEvent[];
  // Faction ecology, death identity preservation, undead forms & local knowledge
  undeadForm?: UndeadForm;
  reanimatedFromId?: string;
  bodyId?: string;
  deathInfo?: DeathRecord;
  starvationTicks?: number;
  knowledge?: ActorKnowledgeStore;
}

export interface SettlementHub {
  id: string;
  name: string;
  kind: 'keep' | 'hamlet' | 'waystation' | 'timber-camp' | 'quarry' | 'rival-keep' | 'crossing' | 'outpost';
  pos: Vec2;
  radius: number;
  stores: MaterialBundle;
  productionRate: Partial<MaterialBundle>;
  shelterLevel: number; // 0..1
  beaconLit: boolean;
  beaconFuel: number; // 0..1
  constructionProgress: number; // 0..1
  scaffoldingActive: boolean;
  description: string;
  isEmergent?: boolean;
  foundedTick?: number;
  beaconAlert?: number; // 0..1 active optical alert flare
  beaconAlertTick?: number;
  workshopLevel?: number; // 0..1 artisan tool-making capability
  factionId?: string;
  leaderId?: string; // elected living leader of this settlement
  isFarRegion?: boolean; // settled in a distant frontier region (>210m from center)
  // Multifaction settlement layers
  foundingSpecies?: SpeciesId;
  cultureProfile?: SettlementCulturalProfile;
  orgProfile?: RZXOrganizationalProfile;
  remainsPool?: UndeadRemainsPool;
  hybridPractices?: HybridPractice[];
  oathConsequences?: OathCulturalRecord[];
  // Territorial ecology, lifecycle, degradation & ELVEN_CUSTODIAL_CONTROL
  siteType?: SiteType;
  lifecycleStatus?: SiteLifecycleStatus;
  degradationLevel?: number; // 0 (intact) .. 1 (collapsed ruins)
  originalFactionId?: string;
  capturedTick?: number;
  isFortification?: boolean;
  canCaptureNormally?: boolean; // false for barrows — must be damaged/looted/destroyed
  custodialControl?: ElvenCustodialControl;
  corpseCount?: number;
  graveCount?: number;
  trophyMeat?: number;
  campMobilityScore?: number;
  lastMaintenanceTick?: number;
}

export type ExpeditionTier = 'short' | 'medium' | 'far';

export type ExpeditionMissionType =
  | 'colonization'
  | 'recon'
  | 'military'
  | 'corpse_recovery'
  | 'hunting'
  | 'courier'
  | 'patrol'
  | 'diplomacy'
  | 'supply'
  | 'battlefield_challenge';

export interface Expedition {
  id: string;
  name: string;
  originHubId: string;
  targetPos: Vec2;
  memberIds: string[];
  cargo: MaterialBundle;
  status: 'traveling' | 'building' | 'completed' | 'founded' | 'abandoned' | 'returning' | 'failed';
  progress: number; // 0..1 founding/task progress once arrived
  createdTick: number;
  foundedHubId?: string;
  tier?: ExpeditionTier;
  distance?: number;
  missionType?: ExpeditionMissionType;
  factionId?: string;
  initiatorId?: string;
  reason?: string;
  routeKey?: string;
  expectedOutcome?: string;
  delayReason?: string;
  targetHubId?: string;
  targetCorpseClusterId?: string;
  targetBattlefieldId?: string;
  battleChallengeId?: string;
  etaTicks?: number;
  failureReason?: string;
  isMerged?: boolean;
  mergedTaskCount?: number;
  intelConfidence?: number; // 0..1 knowledge confidence when launched
  originActor?: 'player' | 'autonomous';
}

export interface SupplyCart {
  id: string;
  name: string;
  fromHubId: string;
  toHubId: string;
  routeProgress: number; // 0..1 along road segment
  direction: 1 | -1;
  pos: Vec2;
  heading: number;
  speed: number;
  cargo: MaterialBundle;
  driverId?: string;
  status: 'moving' | 'loading' | 'unloading' | 'stalled' | 'unmanned';
  wheelPhase: number;
  waitTimer: number;
  ownerFactionId?: string;
  lastRaidedTick?: number;
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherKind = 'clear-mist' | 'heavy-fog' | 'overcast' | 'amber-dusk' | 'rain' | 'snow';

export interface HubRelation {
  key: string; // sorted `${hubA}::${hubB}`
  hubA: string;
  hubB: string;
  trust: number; // 0..1
  friction: number; // 0..1
  deliveries: number;
  embargo: boolean;
  lastUpdatedTick: number;
}

export interface RiverBarge {
  id: string;
  name: string;
  x: number;
  minX: number;
  maxX: number;
  direction: 1 | -1;
  speed: number;
  cargo: MaterialBundle;
  fromHubId: string;
  toHubId: string;
  captainId?: string;
  status?: 'moving' | 'loading' | 'unmanned';
  ownerFactionId?: string;
  lastRaidedTick?: number;
}

export interface RoadSegment {
  id: string;
  fromHubId: string;
  toHubId: string;
  waypoints: Vec2[];
  blocked: boolean;
  wear: number; // 0..1
  isDynamic?: boolean;
}

export interface EmergentNorm {
  id: string;
  hubId: string;
  label: string;
  kind: 'hospitality' | 'hoarding' | 'vigilance' | 'mutual-aid' | 'barter';
  strength: number; // 0..1
  formedTick: number;
  evidence: string;
}

export interface MarketFair {
  id: string;
  hubId: string;
  label: string;
  pos?: Vec2;
  placeName?: string;
  startedTick: number;
  endsTick: number;
  attendeeIds: string[];
  tradesCompleted: number;
}

export interface FieldBeacon {
  id: string;
  name: string;
  pos: Vec2;
  originHubId: string;
  builtById?: string;
  lit: boolean;
  fuel: number; // 0..1
  alert: number; // 0..1 optical flare strength
  createdTick: number;
  alertTick?: number;
  reason?: string;
}

export type FactionControl = 'player' | 'autonomous';
export type DiplomaticStance = 'neutral' | 'alliance' | 'war' | 'vassal' | 'suzerain';

export interface EmergentFaction {
  id: string;
  name: string;
  control: FactionControl;
  color: string;
  leaderId?: string;
  capitalHubId?: string;
  hubIds: string[];
  memberIds: string[];
  aggression: number; // 0..1
  cohesion: number; // 0..1
  loyaltyToPlayer: number; // 0..1
  grainHeld: number;
  kills: number;
  formedTick: number;
  motto: string;
  suzerainId?: string;
  vassalIds?: string[];
  diplomacy?: Record<string, DiplomaticStance>;
  primarySpecies?: SpeciesId; // founding biological basis (NOT a hard cultural lock)
  orgProfile?: RZXOrganizationalProfile;
}

export type CombatKind = 'interfaction' | 'intrafaction';

export interface ActiveSkirmish {
  id: string;
  kind: CombatKind;
  attackerId: string;
  defenderId: string;
  attackerFactionId: string;
  defenderFactionId: string;
  location: Vec2;
  startedTick: number;
  endsTick: number;
  grainLooted: number;
  casualties: string[];
  summary: string;
}

export interface EmergentTreaty {
  id: string;
  hubA: string;
  hubB: string;
  kind: 'pact' | 'trade-charter' | 'rival-standoff';
  label: string;
  strength: number; // 0..1
  formedTick: number;
  evidence: string;
}

export type WorldEventKind = 'flood' | 'windfall' | 'bumper-harvest' | 'frost-snap' | 'caravan';

export interface WorldEvent {
  id: string;
  kind: WorldEventKind;
  label: string;
  summary: string;
  location: Vec2;
  radius: number;
  startedTick: number;
  endsTick: number;
  severity: number; // 0..1
}

export type MandateOutcome =
  | 'drafted'
  | 'in-transit'
  | 'received'
  | 'accepted'
  | 'adapted'
  | 'delegated'
  | 'delayed'
  | 'refused'
  | 'expired'
  | 'completed';

export interface Mandate {
  id: string;
  createdTick: number;
  issuer: 'player' | string;
  targetSubjectId: string;
  targetHubId?: string;
  text: string;
  intentKind: 'gather' | 'deliver' | 'scout' | 'build' | 'beacon' | 'report' | 'expedition';
  channel: 'direct' | 'courier' | 'beacon-signal';
  carrierId?: string;
  status: MandateOutcome;
  pos: Vec2;
  interpretationNote: string;
  updatedTick: number;
  perceivedText?: string;
  hopCount: number;
}

export interface EmergentCluster {
  id: string;
  label: string;
  memberIds: string[];
  center: Vec2;
  cohesion: number; // 0..1
  dominantActivity: string;
  sharedConcepts: string[];
  formedTick: number;
  kind: 'circle' | 'work-group' | 'convoy' | 'council' | 'solitary-pair';
}

export interface CausalEvent {
  id: string;
  tick: number;
  day: number;
  timeLabel: string;
  kind:
    | 'perception'
    | 'mandate'
    | 'material'
    | 'communication'
    | 'rumor'
    | 'feedback'
    | 'cluster'
    | 'environment'
    | 'perturbation'
    | 'conflict'
    | 'signal'
    | 'death';
  actorIds: string[];
  location: Vec2;
  causeIds: string[];
  objectiveSummary: string;
  perceivedSummary: string;
  mechanism: string;
  // Unified causal registration fields (Part XIV §18-19)
  initiatorId?: string;
  targetIds?: string[];
  action?: string;
  intentId?: string;
  physicalResult?: string;
  observerIds?: string[];
  subjectiveInterpretations?: Array<{
    observerId: string;
    roleAssigned: 'hero' | 'criminal' | 'victim' | 'provoked' | 'bystander' | 'uncertain';
    summaryRu: string;
  }>;
  consequenceNotes?: string[];
}

export interface AblationConfig {
  rzxEnabled: boolean;
  memoryEnabled: boolean;
  infoLocalityEnabled: boolean;
  feedbackEnabled: boolean;
  grainScarcity: boolean;
  eastRoadBlocked: boolean;
  mistDensity: number; // 0.2..1.6
  timeSpeed: number; // 0 = paused, 1..8
  manualHour: number | null; // null = auto cycle
  manualWeather?: WeatherKind | null; // null/undefined = dynamic seasonal weather
  // Decree system ablation flags (all default true)
  decreeSystemEnabled?: boolean;
  decreeRzxEnabled?: boolean;
  decreeHistoryFeedbackEnabled?: boolean;
  decreeDistortionEnabled?: boolean;
  advisorRzxEnabled?: boolean;
  // Multifaction cultural & organizational ablation flags (all default true)
  culturalSpreadEnabled?: boolean;
  hybridizationEnabled?: boolean;
  orgTransformEnabled?: boolean;
  oathCultureEnabled?: boolean;
  culturalResistanceEnabled?: boolean;
  npcCardAcquisitionEnabled?: boolean;
  culturalMemoryEnabled?: boolean;
  // Global economic geography & ecology ablation flags (all default true)
  resourceGeographyEnabled?: boolean;
  localResourceKnowledgeEnabled?: boolean;
  // Physical Resource Economy Rebuild (new conserved loop ON by default, legacy faucet OFF by default)
  physicalEconomyEnabled?: boolean;
  legacyResourceEconomyEnabled?: boolean;
  // Autonomous Settlement Economy & Equipment Rebuild (real items ON, legacy tool combat bonus OFF)
  settlementEconomyEnabled?: boolean;
  legacyWeaponBonusesEnabled?: boolean;
  // Survival Autonomy, Field Rest & Expedition Logistics
  survivalAutonomyEnabled?: boolean;
  // World Autonomy Rework (undead infection, building decay, patrols, emergent combat, no auto-building)
  worldAutonomyEnabled?: boolean;
  autoBuildingEnabled?: boolean;
  politicsAndArmiesEnabled?: boolean;
  relationalCommunicationEnabled?: boolean;
  eraIntegrationEnabled?: boolean;
  // Granular RZX Core ablation flags (all default true / null)
  rzxMirrorEnabled?: boolean;
  rzxDialecticsEnabled?: boolean;
  rzxPfcEnabled?: boolean;
  rzxMemesEnabled?: boolean;
  rzxSharedIntentEnabled?: boolean;
  rzxMetaSyntaxEnabled?: boolean;
  rzxLeftChannelEnabled?: boolean;
  rzxRightChannelEnabled?: boolean;
  rzxSynthesisEnabled?: boolean;
  rzxLimbicEnabled?: boolean;
  rzxTokensEnabled?: boolean;
  rzxOperatorsEnabled?: boolean;
  rzxModesEnabled?: boolean;
  rzxDisabledOperator?: RzxOperator | null;
  // Authority, Loyalty & Enforcement ablation flags (all default true)
  authorityDelegationEnabled?: boolean;
  guardPhysicalChainEnabled?: boolean;
  punishmentSocialReactionEnabled?: boolean;
  // HESOL & UCOL ablation flags (all default true)
  hesolEnabled?: boolean;
  ucolAoeEnabled?: boolean;
  hesolCardInfluenceEnabled?: boolean;
  hesolEmotionalMemoryEnabled?: boolean;
  ucolAdaptiveVolumeEnabled?: boolean;
  ucolAttentionGatingEnabled?: boolean;
  ucolAcousticCompetitionEnabled?: boolean;
  ucolSpeechRzxFeedbackEnabled?: boolean;
  ucolNonverbalEnabled?: boolean;
  // Intent-Oriented Search & Social Navigation ablation flag (default true)
  intentSearchEnabled?: boolean;
  // Integrated Cognition, Physiology, Combat, Social Networks & Dialogue ablation flag (default true)
  integratedBehaviorEnabled?: boolean;
}

export interface PlayerState {
  pos: Vec2;
  y: number;
  yaw: number;
  pitch: number;
  cameraPreset: 'tower' | 'courtyard' | 'valley' | 'beacon' | 'crossing' | 'bastion' | 'free';
}

export interface PendingEnvoy {
  id: string;
  envoyId: string;
  fromHubId: string;
  toHubId: string;
  cargo: MaterialBundle;
  startedTick: number;
  status: 'traveling' | 'delivered' | 'lost';
}

export interface PendingRoadRepair {
  id: string;
  workerId: string;
  hubId: string;
  roadId: string;
  targetPos: Vec2;
  timberCarried: number;
  startedTick: number;
  status: 'traveling' | 'repaired' | 'aborted';
}

export interface AutonomousActionStats {
  expeditions: number;
  beacons: number;
  fairs: number;
  repairs: number;
  mediations: number;
  roads?: number;
  fieldBeacons?: number;
  settlers?: number;
  crafts?: number;
  beaconTends?: number;
  aidRuns?: number;
}

export interface WorldMetrics {
  aliveCount: number;
  deathsCount: number;
  totalGrain: number;
  totalTimber: number;
  totalStone: number;
  avgEnergy: number;
  avgTrust: number;
  cognitiveDivergence: number; // variance of token activation across subjects
  rumorMutationRate: number; // fraction of transmitted memories that drifted
  mandateCompliance: number; // accepted+completed / resolved
  clusterCount: number;
  messagesInTransit: number;
  fullLodCount: number;
  bgLodCount: number;
  outpostCount: number;
  activeExpeditions: number;
  politicalTension: number; // 0..1 emergent wariness/friction across settlements
  embargoCount: number;
  tradeDeliveries: number;
  totalTools: number;
  normCount: number;
  activeBeaconAlerts: number;
  dynamicRoadCount: number;
  activeFairsCount: number;
  migrationsCount: number;
  avgRoadWear: number;
  autoActionsTotal: number;
  treatyCount: number;
  activeEventsCount: number;
  topInfluence: number;
  fieldBeaconCount: number;
  factionCount: number;
  autonomousFactionCount: number;
  activeSkirmishCount: number;
  combatCasualties: number;
  foodRaidsCount: number;
  schismsCount: number;
  unmannedTransportsCount: number;
  cargoRaidsCount: number;
  allianceCount: number;
  warCount: number;
  vassalStatesCount: number;
  activeEnvoysCount: number;
  activeRepairsCount: number;
  toolsCraftedCount: number;
  beaconsTendedCount: number;
  farRegionHubsCount: number;
  expeditionsByTier: { short: number; medium: number; far: number };
  // Governance & card system metrics
  activeDecreesCount: number;
  decreeCouriersInTransit: number;
  decreeObligationsActive: number;
  decreeViolationsCount: number;
  derivedDecreesCount: number;
  contestedKnowledgeCount: number;
  revocationsIssuedCount: number;
  arrestsCount: number;
  activeDetaineesCount: number;
  npcActionCardsExecuted: number;
  guardsCount: number;
  playerDecreesIssued: number;
  npcDecreesIssued: number;
}

export type DecreeCategory =
  | 'agriculture'
  | 'food'
  | 'labor'
  | 'construction'
  | 'trade'
  | 'household'
  | 'guard'
  | 'taxation'
  | 'roads'
  | 'diplomacy'
  | 'military'
  | 'social';

export type DecreeTargetScope =
  | 'realm'
  | 'castle'
  | 'own-hub'
  | 'foreign-hub'
  | 'military'
  | 'vassals';

export type DecreeMessageKind = 'directive' | 'request' | 'proclamation';

export type DecreeLifecycleStatus =
  | 'draft'
  | 'issued'
  | 'in_transit'
  | 'locally_known'
  | 'partially_enforced'
  | 'actively_enforced'
  | 'contested'
  | 'revocation_issued'
  | 'revocation_in_transit'
  | 'partially_revoked'
  | 'revoked'
  | 'superseded'
  | 'expired';

export type DecreeDeviationClass =
  | 'direct'
  | 'selective'
  | 'formal'
  | 'reinterpret'
  | 'resist'
  | 'conflict'
  | 'self-interest'
  | 'unintentional'
  | 'collective';

export interface RZXCardProfile {
  tokenAffinity: Record<ResonantTokenId, number>;
  modeAffinity: Record<RzxMode, number>;
  operatorAffinity: Record<RzxOperator, number>;
  absurdity: number; // 0..1
  rarity: number; // 0..1 (higher = rarer)
  ambiguity: number; // 0..1
  enforcementComplexity: number; // 0..1
  institutionalLoad: number; // 0..1
  socialDisruption: number; // 0..1
  reversibility: number; // 0..1
}

export interface DecreeEffectParams {
  grainRateDelta?: number; // multiplier delta e.g. -0.18
  timberRateDelta?: number;
  stoneRateDelta?: number;
  laborDrag?: number; // 0..0.5
  roadLoadDelta?: number; // extra wear per tick
  tradeFrictionDelta?: number;
  courierSpeedMult?: number; // e.g. 0.72
  guardStrictnessDelta?: number;
  taxGrainPerTick?: number;
  rumorRateDelta?: number;
  trustDriftDelta?: number;
  bansRainShelter?: boolean;
  requiresWitness?: boolean;
  freezesHarvest?: boolean;
  restrictsFoodAccess?: boolean;
  militaryMobilize?: boolean;
  declaresHostility?: boolean;
  seeksAlliance?: boolean;
}

export interface DecreeCardDefinition {
  id: string;
  code: number; // 1..120
  title: string;
  category: DecreeCategory;
  description: string;
  formalText: string;
  messageKind: DecreeMessageKind;
  durationKind: 'one-off' | 'temporary' | 'permanent' | 'conditional';
  rzxProfile: RZXCardProfile;
  targetTypes: DecreeTargetScope[];
  prerequisites: string[];
  immediateEffects: string[];
  newObligations: string[];
  enforcementConsequences: string[];
  evasionConsequences: string[];
  affectedSystems: string[];
  implementationContract: string;
  reversalConditions: string[];
  historicalFeedbackTags: string[];
  effectParams: DecreeEffectParams;
  emblem: string; // semantic SVG motif id
  // Optional multifaction organizational metadata (never a hard biological lock!)
  orgTradition?: SpeciesId;
  orgReq?: Partial<RZXOrganizationalProfile>;
  speciesBonus?: SpeciesId;
  hybridTags?: string[];
  // Species Hostility & Dominance Booster leader card metadata
  leaderCode?: string; // e.g. 'HL-01', 'OL-01', 'UL-01', 'EL-01'
  factionProfile?: SpeciesId;
  speciesHostilityTags?: string[];
  animationProfile?: NpcCardAnimationProfile;
}

export interface DecreeCompatibility {
  cardId: string;
  rulerResonance: number;
  targetResonance: number;
  contextResonance: number;
  historicalResonance: number;
  capabilityFit: number;
  contradictionPressure: number;
  noveltyPressure: number;
  effectiveRarity: number;
  finalScore: number;
  topTokenMatches: ResonantTokenId[];
  reasons: string[];
}

export interface DecreeKnowledge {
  decreeId: string;
  rememberedNumber: number;
  rememberedTitle: string;
  rememberedContent: string;
  believedStatus: 'active' | 'revoked' | 'contested' | 'unknown';
  sourceId: string;
  sourceType: 'document' | 'courier' | 'witness' | 'rumor' | 'observation';
  confidence: number; // 0..1
  comprehension: number; // 0..1
  receivedTick: number;
  lastReinforcedTick: number;
  memoryIntegrity: number; // 0..1
  distortionHistory: string[];
  relatedRevocationId?: string;
}

export interface DecreeRecord {
  id: string;
  number: number; // visible sequential edict number
  cardId: string;
  title: string;
  category: DecreeCategory;
  messageKind: DecreeMessageKind;
  durationKind: 'one-off' | 'temporary' | 'permanent' | 'conditional';
  formalText: string;
  issuerId: string; // 'player' or subjectId
  issuerFactionId: string;
  targetScope: DecreeTargetScope;
  targetHubId?: string;
  parentDecreeId?: string; // non-null if derived local law / legislative contagion
  rootDecreeId: string; // tracks ultimate origin
  status: DecreeLifecycleStatus;
  createdTick: number;
  expiresTick?: number;
  revocationId?: string;
  effectParams: DecreeEffectParams;
  distortionNote?: string;
  distortionSeverity: number; // 0..1
  enforcedHubIds: string[];
  revokedHubIds: string[];
  obligationsCount: number;
  violationsCount: number;
  evasionsCount: number;
  enforcementsCount: number;
  derivedDecreeIds: string[];
  revisionOfId?: string;
  revisionKind?: 'amend' | 'clarify' | 'suspend' | 'reaffirm';
  compatibilitySnapshot?: DecreeCompatibility;
}

export interface DecreeRevocationRecord {
  id: string;
  targetDecreeId: string;
  claimedNumber: number;
  issuerId: string;
  reason: string;
  createdTick: number;
  targetScope: DecreeTargetScope;
  targetHubId?: string;
  urgency: number; // 0..1 (higher = faster courier)
  misidentified?: boolean;
}

export interface DecreeTransmission {
  id: string;
  kind: 'directive' | 'revocation' | 'clarification' | 'reply' | 'rumor';
  decreeId: string;
  revocationId?: string;
  claimedNumber: number;
  title: string;
  payloadText: string;
  issuerId: string;
  courierId?: string;
  fromHubId: string;
  toHubId: string;
  pos: Vec2;
  speed: number; // m/s scaled by road wear, weather, urgency
  progress: number; // 0..1
  startedTick: number;
  etaTicks: number;
  status: 'in_transit' | 'delivered' | 'delayed' | 'intercepted' | 'lost' | 'oral_fallback';
  isOralFallback?: boolean;
  claimedNumberConfusion?: boolean;
  distortionLevel: number; // 0..1 accumulated in transit
}

export interface DecreeObligation {
  id: string;
  decreeId: string;
  subjectId: string;
  hubId: string;
  label: string;
  createdTick: number;
  dueTick: number;
  status:
    | 'pending'
    | 'fulfilled'
    | 'partial'
    | 'evaded'
    | 'violated'
    | 'refused'
    | 'impossible'
    | 'revoked';
  deviationClass: DecreeDeviationClass;
  reactionLabel: string;
  reason: string;
}

export interface GuardArrestRecord {
  id: string;
  guardId: string;
  suspectId: string;
  hubId: string;
  decreeId?: string;
  reason: string;
  startedTick: number;
  resolvedTick?: number;
  bribePaid?: number;
  status:
    | 'reported'
    | 'ordered'
    | 'approaching'
    | 'warning'
    | 'resisting'
    | 'escorting'
    | 'detained'
    | 'escaped'
    | 'released'
    | 'bribed'
    | 'refused'
    | 'leaked'
    | 'exiled'
    | 'executed';
  // Causal enforcement chain fields (optional for backward save compatibility)
  orderedByLeaderId?: string;
  leaderDecisionTick?: number;
  physicalArrivalTick?: number;
  resistanceLevel?: number; // 0..1
  forceUsed?: boolean;
  observerIds?: string[];
  failureReason?: string;
  disclosedToId?: string; // if a disloyal guard leaked the report/order
  punishmentKind?: 'warning' | 'fine' | 'revoke_office' | 'imprisonment' | 'exile' | 'execution';
  severity?: number; // 0..1
  targetExitPos?: { x: number; z: number };
}

export type NpcActionCategory =
  | 'craft'
  | 'leisure'
  | 'absurd'
  | 'sabotage'
  | 'social'
  | 'competition'
  | 'risk'
  | 'memes'
  | 'initiatives';

export type NpcActionWorldEffect =
  | 'craft-boost'
  | 'work-help'
  | 'rest-recover'
  | 'social-gather'
  | 'absurd-stunt'
  | 'absurd-procession'
  | 'cart-prank'
  | 'tool-hide'
  | 'noise-disrupt'
  | 'road-obstacle'
  | 'rumor-spread'
  | 'faction-organize'
  | 'rival-poach'
  | 'risk-injury'
  | 'illegal-trade'
  | 'meme-tradition'
  | 'personal-project'
  | 'challenge-leader'
  | 'corpse-action'
  | 'necromancy-ritual'
  | 'expedition-mission'
  | 'territorial-action'
  | 'battlefield-challenge'
  | 'war-operation'
  | 'custodial-action'
  | 'hunting-prey'
  | 'cannibalism-action'
  | 'camp-lifecycle'
  | 'prisoner-action'
  | 'caravan-action'
  | 'office-action'
  | 'workshop-action'
  | 'fund-action'
  | 'stash-action'
  | 'trophy-action'
  | 'bone-vault-action'
  | 'watchtower-action'
  | 'project-action'
  | 'herd-action'
  | 'rumor-action'
  | 'obligation-action'
  | 'challenge-action'
  | 'raid-action'
  | 'species-hostility'
  | 'undead-control'
  | 'physical-resource'
  | 'settlement-economy'
  | 'survival-autonomy'
  | 'world-autonomy';

export interface NpcActionCardDefinition {
  id: string;
  code: number; // 1..248+
  name: string;
  category: NpcActionCategory;
  description: string;
  actionIntent: string;
  rzxProfile: RZXCardProfile;
  energyCost: number;
  grainCost: number;
  risk: number; // 0..1
  disruption: number; // 0..1
  worldEffect: NpcActionWorldEffect;
  directEffects: string[];
  secondaryEffects: string[];
  memeTag: string;
  combinableTags: string[];
  cooldownTicks: number;
  requiresCart?: boolean;
  requiresPartner?: boolean;
  requiresGuardAttention?: boolean;
  // Optional multifaction biological / cultural metadata
  speciesReq?: SpeciesId; // biological prerequisite (strictly for physical biology cards)
  cultureSource?: SpeciesId; // cultural origin (transmissible across ALL species!)
  transmissible?: boolean;
  hybridTags?: string[];
  undeadAction?: 'restore' | 'convert' | 'maintain';
  // Faction ecology, corpse, expedition & warfare metadata
  factionProfile?: SpeciesId;
  requiresCorpse?: boolean;
  requiresBattlefield?: boolean;
  requiresCemetery?: boolean;
  requiresFort?: boolean;
  requiresCustodial?: boolean;
  requiresHostileHub?: boolean;
  missionType?: ExpeditionMissionType;
  corpseAction?: CorpseActionKind;
  undeadFormTarget?: UndeadForm;
  warAction?: string;
  custodialAction?: ElvenEscalationStage | 'appoint_curator' | 'establish_custody';
  // Unified §3.1 Booster Card Schema fields (populated for all 350 cards)
  boosterCode?: string; // e.g. 'H-01', 'O-13', 'U-14', 'E-07'
  boosterActionKey?: string;
  scope?: CardActionScope;
  authorityReq?: CardAuthorityLevel;
  knowledgeReq?: string[];
  skillReq?: string[];
  targetReq?: string[];
  resourceReq?: Partial<MaterialBundle>;
  durationType?: 'instant' | 'timed' | 'ongoing' | 'staged';
  durationTicks?: number;
  physicalProcesses?: string[];
  possibleDeviations?: string[];
  failureConditions?: string[];
  feedbackEffects?: string[];
  relatedEntities?: RealWorldEntityKind[];
  causalDependencies?: string[];
  // Species Hostility & Dominance Booster metadata
  hostilityCode?: string; // e.g. 'HN-01', 'HO-01', 'HE-01', 'OO-01', 'ON-01', 'EN-01', 'UN-01', 'DC-01'
  targetSpecies?: SpeciesId | 'living' | 'any';
  isControlCard?: boolean;
  animationProfile?: NpcCardAnimationProfile;
}

export interface NpcActionEvent {
  id: string;
  cardId: string;
  comboCardId?: string;
  actorId: string;
  targetId?: string;
  hubId: string;
  tick: number;
  label: string;
  outcome: 'completed' | 'partial' | 'blocked' | 'guard-intervened' | 'backfired';
  summary: string;
}

export interface GovernanceState {
  playerRzx: RzxState;
  playerDecreeHistory: Array<{ cardId: string; tick: number; targetScope: DecreeTargetScope; outcome: string }>;
  playerRejectedCardIds: Record<string, number>;
  decrees: DecreeRecord[];
  revocations: DecreeRevocationRecord[];
  transmissions: DecreeTransmission[];
  obligations: DecreeObligation[];
  arrests: GuardArrestRecord[];
  npcActionLog: NpcActionEvent[];
  nextDecreeNumber: number;
  totalViolations: number;
  totalArrests: number;
  totalNpcActions: number;
  playerDecreesIssued: number;
  npcDecreesIssued: number;
  lastNpcDecreeTick: number;
  lastGuardTick: number;
  lastActionCardTick: number;
  lastHandCardIds: string[];
  rerollCooldownTick?: number;
  totalBribes?: number;
  couriersLostCount?: number;
  learnedActionCardsCount?: number;
  comboActionCount?: number;
  cascadeRevocationsCount?: number;
  informalChallengesCount?: number;
  lastRumorPropTick?: number;
  lastInfluenceCheckTick?: number;
  cachedHand?: {
    scope: DecreeTargetScope;
    targetHubId?: string;
    tick: number;
    items: DecreeCompatibility[];
  };
}

export interface WorldState {
  seed: number;
  tick: number;
  elapsedSeconds: number;
  day: number;
  hourOfDay: number; // 0..24
  season: Season;
  weather: WeatherKind;
  hubs: SettlementHub[];
  hubRelations: Record<string, HubRelation>;
  roads: RoadSegment[];
  subjects: Subject[];
  carts: SupplyCart[];
  barges: RiverBarge[];
  mandates: Mandate[];
  expeditions: Expedition[];
  clusters: EmergentCluster[];
  norms: EmergentNorm[];
  treaties: EmergentTreaty[];
  factions: EmergentFaction[];
  skirmishes: ActiveSkirmish[];
  worldEvents: WorldEvent[];
  activeFairs: MarketFair[];
  fieldBeacons: FieldBeacon[];
  envoys: PendingEnvoy[];
  pendingRepairs: PendingRoadRepair[];
  riverFloodLevel: number; // 0..0.75 dynamic physical river surge
  combatCasualties: number;
  foodRaidsCount: number;
  schismsCount: number;
  cargoRaidsCount: number;
  toolsCraftedCount: number;
  beaconsTendedCount: number;
  causalLog: CausalEvent[];
  ablation: AblationConfig;
  player: PlayerState;
  nextId: number;
  baselineMetrics: WorldMetrics | null;
  autoStats: AutonomousActionStats;
  governance: GovernanceState;
  advisor?: AdvisorState;
  genConfig?: WorldGenConfig;
  playerSpecies?: SpeciesId;
  globalHybridPractices?: HybridPractice[];
  culturalHistory?: CulturalExchangeEvent[];
  saveVersion?: number;
  freqLab?: RzxFrequencyLabState;
  worldAutonomy?: Record<string, unknown>;
  politicsAndArmies?: Record<string, unknown>;
  relationalComm?: Record<string, unknown>;
  eraState?: Record<string, unknown>;
  supercalibrationParams?: Record<string, unknown>;
  // Faction ecology, corpse lifecycle, cemeteries, battlefields, challenges & 5-level local knowledge
  corpses?: CorpseEntity[];
  cemeteries?: CemeterySite[];
  battlefields?: BattlefieldSite[];
  corpseClusters?: CorpseCluster[];
  necromanticInterests?: NecromanticInterest[];
  corpseMissions?: CorpseRecoveryMission[];
  battleChallenges?: BattleChallenge[];
  knowledgeByActor?: Record<string, ActorKnowledgeStore>;
  playerKnowledge?: ActorKnowledgeStore;
  expeditionBudgets?: ExpeditionBudgetState;
  suppressedDuplicateMissions?: number;
  mergedTasksCount?: number;
  reusedRoutesCount?: number;
  // Booster Pack 13 real persistent world entities
  prisoners?: PrisonerRecord[];
  caravans?: CaravanEntity[];
  publicOffices?: PublicOffice[];
  workshops?: WorkshopEntity[];
  funds?: DonationFund[];
  stashes?: HiddenStash[];
  trophies?: TrophyStructure[];
  boneVaults?: BoneVault[];
  watchtowers?: WatchtowerNode[];
  longProjects?: LongTermProject[];
  preyHerds?: PreyHerd[];
  rumors?: RumorRecord[];
  obligations?: FormalDebt[];
  knownRoutes?: Record<string, { routeKey: string; fromHubId: string; toKey: string; distance: number; uses: number; lastUsedTick: number }>;
  cardAuditLog?: CardSelectionAuditRecord[];
  cardStats?: CardSelectionStats;
  cargoOwnership?: import('./physicalCargoAndOwnership').PhysicalCargoOwnershipState;
  politicalEscalation?: import('./politicalEscalation').PoliticalEscalationState;
  cannibalismEventsCount?: number;
  graveyardBurialsCount?: number;
  cremationsCount?: number;
  reanimationsCount?: number;
  destroyedSettlementsCount?: number;
  barrowsBuiltCount?: number;
  orcCampsBuiltCount?: number;
  // Species Hostility & Dominance Booster persistent world entities
  necromanticObjects?: NecromanticObject[];
  segregatedZones?: SegregatedZone[];
  schismGroups?: LocalSchismGroup[];
  undeadControlBonds?: UndeadControlBond[];
  activeNpcAnimations?: NpcCardAnimationState[];
  speciesMemory?: Record<string, Partial<Record<SpeciesId, SpeciesMemoryStats>>>;
  speciesConflictEventsCount?: number;
  controlAttemptsCount?: number;
  controlInterceptsCount?: number;
  // Global Economic Geography, Biomes, Deposits, Agricultural Fields & Trade Flows
  worldEcology?: WorldEcologyState;
  // Physical Resource Economy Rebuild (active session map half & conserved entities)
  activeMapHalf?: number;
  physicalEconomy?: PhysicalEconomyState;
  // Autonomous Settlement Economy, Construction, Inventory, Crafting & Equipment
  settlementEconomy?: Record<string, unknown>;
  // Survival Autonomy, Water Sources, Expedition Camps & Death Diagnostics
  survivalState?: Record<string, unknown>;
  // Intent-Oriented Search & Social Navigation telemetry (serialized with WorldState)
  searchTelemetry?: SearchSystemTelemetry;
  // Integrated Physiology, Directional Combat, Social Network, Reputation/Pride & Dialogue Floor state
  integratedBehavior?: IntegratedBehaviorState;
}

export type AdvisorEventCategory =
  | 'political'
  | 'economic'
  | 'military'
  | 'social'
  | 'personal'
  | 'unexpected';

export type AdvisorEventStatus =
  | 'queued'
  | 'active'
  | 'acted'
  | 'deferred'
  | 'dismissed'
  | 'failed'
  | 'unavailable'
  | 'auto_resolved'
  | 'stale';

export type AdvisorFrequency = 'standard' | 'reduced' | 'critical';
export type AdvisorTimeMode = 'pause' | 'slow' | 'unchanged';

export interface AdvisorSettings {
  frequency: AdvisorFrequency;
  timeMode: AdvisorTimeMode;
  showResonanceExplanation: boolean;
  autoCloseStale: boolean;
  enableJournal: boolean;
  selectionMode?: 'manual' | 'rzx_auto';
}

export interface AdvisorEpistemicFact {
  text: string;
  source: 'direct' | 'courier' | 'rumor' | 'memory' | 'unknown';
  reliability: number; // 0..1
  stale?: boolean;
}

export interface AdvisorEvent {
  id: string;
  signature: string; // dedup key for cooldown/episode merging
  category: AdvisorEventCategory;
  title: string;
  narration: string;
  detectedTick: number;
  updatedTick: number;
  significance: number; // 0..1
  urgency: number; // 0..1
  threatLevel: number; // 0..1
  affectedHubIds: string[];
  affectedSubjectIds: string[];
  relatedEventIds: string[];
  facts: AdvisorEpistemicFact[];
  uncertainties: string[];
  status: AdvisorEventStatus;
  version: number; // incremented when situation materially changes
  changedWhileOpen?: boolean;
  staleNote?: string;
  cooldownUntilTick?: number;
  episodeCount: number;
  outcomeNote?: string;
  lastOffer?: AdvisorOffer;
}

export interface RulerCognitiveSnapshot {
  tick: number;
  rulerId: string;
  mode: RzxMode;
  activeOperators: RzxOperator[];
  tokenActivations: Record<ResonantTokenId, number>;
  tokenBiases: Record<ResonantTokenId, number>;
  limbic: {
    valence: number;
    arousal: number;
    threat: number;
    opportunity: number;
  };
  prefrontal: {
    focus: number;
    inhibition: number;
    horizon: number;
    conflictLoad: number;
  };
  leftChannel: {
    semanticCoherence: number;
    activeConcepts: string[];
    vocabStyle: RzxState['leftChannel']['vocabStyle'];
  };
  rightChannel: {
    spatialClarity: number;
    affordanceScore: number;
    motorReadiness: number;
  };
  dialecticTension: number; // 0..1 derived from opposing token/limbic pairs
  activeMemes: string[];
  avgMirrorTrust: number; // 0..1
  avgMirrorWariness: number; // 0..1
  leftMemoryCount: number;
  rightMemoryCount: number;
  integratedMemoryCount: number;
  recentFeedbackValence: number; // -1..1
  recentCategories: Record<string, number>;
  contradictionLoad: number; // 0..1
  needsSummary: {
    controlNeed: number;
    recognitionNeed: number;
    securityNeed: number;
    noveltyNeed: number;
    materialNeed: number;
    symbolicNeed: number;
  };
}

export interface AdvisorCardScore {
  cardId: string;
  title: string;
  category: DecreeCategory;
  resonanceScore: number; // 0..1 final ranking score
  rzxComponent: number; // 0..1 pure RZX resonance
  contextModifier: number; // small secondary modifier (0..0.08 when RZX on)
  noveltyAdjust: number; // recency/repetition adjustment
  thematicRelevance: number; // 0..1 diagnostic only (primary only when advisorRzxEnabled=false)
  availabilityConfidence: number; // 0..1
  available: boolean;
  targetScope: DecreeTargetScope;
  targetHubId?: string;
  constraints: string[];
  knownCosts: string[];
  knownConsequences: string[];
  matchedParams: string[];
  conflictingParams: string[];
  exclusionReason?: string;
  selectionReason: string;
}

export interface AdvisorOffer {
  id: string;
  eventId: string;
  eventVersion: number;
  createdTick: number;
  snapshot: RulerCognitiveSnapshot;
  modeUsed: 'rzx' | 'thematic_ablation';
  cards: AdvisorCardScore[]; // up to 3 selected cards
  consideredCount: number;
  topConsidered: AdvisorCardScore[]; // top 12 for diagnostics
  excludedSamples: Array<{ cardId: string; title: string; reason: string }>;
  rationaleSummary: string;
}

export interface AdvisorHistoryEntry {
  id: string;
  eventId: string;
  eventTitle: string;
  category: AdvisorEventCategory;
  tick: number;
  status: AdvisorEventStatus;
  offeredCardIds: string[];
  chosenCardId?: string;
  chosenTitle?: string;
  decreeId?: string;
  outcomeNote: string;
  modeUsed: 'rzx' | 'thematic_ablation';
  resonanceScore?: number;
}

export interface AdvisorState {
  queue: AdvisorEvent[];
  activeEventId: string | null;
  history: AdvisorHistoryEntry[];
  settings: AdvisorSettings;
  lastScanTick: number;
  lastOfferedTickByCard: Record<string, number>;
  recentOfferCountsByCard: Record<string, number>;
  eventCooldowns: Record<string, number>;
  totalEventsDetected: number;
  totalOffersPresented: number;
  totalChoicesMade: number;
  totalDeferrals: number;
  totalDismissals: number;
  lastKnownGrainTotal: number;
  lastKnownCasualties: number;
  lastKnownSchisms: number;
  lastKnownArrests: number;
  lastKnownContested: number;
  lastKnownNpcActions: number;
  lastKnownInformalChallenges: number;
  lastKnownRulerConflict: number;
  lastAutoDecision?: {
    eventId: string;
    cardId: string;
    cardTitle: string;
    tick: number;
    rzxMode: RzxMode;
    resonanceScore: number;
    reason: string;
    unavailable?: boolean;
  };
  autoChoiceHistory?: Array<{
    eventId: string;
    cardId: string;
    cardTitle: string;
    tick: number;
    rzxMode: RzxMode;
    resonanceScore: number;
    reason: string;
  }>;
}

// ============================================================================
// RZX MULTIFACTION SYSTEM — Biology / Culture / Organization (3 Strict Layers)
// ============================================================================

export type SpeciesId = 'human' | 'undead' | 'orc' | 'elf';

export type OpponentDistributionMode =
  | 'pure_random'
  | 'random_repeats'
  | 'max_diversity'
  | 'mixed';

export type MapSizePreset = 'tiny' | 'small' | 'medium' | 'large' | 'custom';

export type ResourceRichnessPreset = 'scarce' | 'low' | 'standard' | 'rich' | 'very_rich' | 'custom';

export type BiomeDiversityPreset = 'low' | 'standard' | 'high' | 'very_high' | 'custom';

export type ResourceDistributionMode = 'uniform' | 'specialized' | 'heterogeneous' | 'procedural';

export interface WorldGenConfig {
  playerSpecies: SpeciesId | 'random';
  opponentCount: number; // 0..8
  distributionMode: OpponentDistributionMode;
  seed?: number;
  // Physical world sizing & ecological generation parameters
  mapSizePreset?: MapSizePreset;
  customMapHalf?: number; // 600..7600
  resourceRichness?: ResourceRichnessPreset;
  customResourceRichness?: number; // 0.3..2.5
  biomeDiversity?: BiomeDiversityPreset;
  customBiomeDiversity?: number; // 0.25..2.0
  resourceDistribution?: ResourceDistributionMode;
  noCentralStart?: boolean;
}

export interface SpeciesBiologyProfile {
  id: SpeciesId;
  nameRu: string;
  taglineRu: string;
  descriptionRu: string;
  traitsRu: string[];
  limitsRu: string[];
  maxHp: number;
  damage: number;
  damageResistance: number; // 0..0.6
  speedMult: number; // relative to human 1.0
  foodRateMult: number; // relative to human 1.0 (0 for undead normal hunger)
  usesRegularHunger: boolean;
  maintenanceCostPerTick: number; // undead body/existence maintenance
  maturityYears: number;
  lifespanYears: number; // 0 = no natural aging
  canAge: boolean;
  reproCooldownYears: number; // 0 = no natural reproduction
  canReproduceNaturally: boolean;
  canRestoreFallen: boolean;
  canConvertCorpse: boolean;
  carryCapacityMult: number;
  recoveryRateMult: number;
  tintHex: string;
  accentHex: string;
}

export interface SubjectBiologyState {
  species: SpeciesId;
  ageYears: number;
  lifespanYears: number;
  hp: number;
  maxHp: number;
  maintenance: number; // 0..1 for undead integrity/existence maintenance (1.0 for living)
  lastReproYear: number;
  offspringCount: number;
  isRestored?: boolean; // true if restored from previously fallen undead (not new pop)
  convertedFromSpecies?: SpeciesId; // if originally a living creature converted to undead
  restorationCount?: number;
}

export type CulturalLearningStage =
  | 'noticed'
  | 'understood'
  | 'acquired'
  | 'practiced'
  | 'mastered'
  | 'forgotten';

export interface MemeExposureRecord {
  memeId: string;
  sourceSpecies: SpeciesId;
  label: string;
  stage: CulturalLearningStage;
  familiarity: number; // 0..1
  adoption: number; // 0..1
  distortion: number; // 0..1
  exposures: number;
  lastTick: number;
  originHubId?: string;
}

export interface IndividualCulturalProfile {
  weights: Record<SpeciesId, number>; // normalized cultural influence blend (sums to ~1)
  resistance: number; // 0..1 resistance to foreign cultural drift
  openness: number; // 0..1 willingness to borrow practices
  memes: Record<string, MemeExposureRecord>;
  acquiredCulturalCards: string[];
  distortionTendency: number; // 0..1
  lastDriftTick: number;
}

export interface SettlementCulturalProfile {
  weights: Record<SpeciesId, number>; // aggregated from living residents
  diversityIndex: number; // Shannon/Simpson 0..1 diversity among individuals
  activeMemes: Array<{ memeId: string; label: string; sourceSpecies: SpeciesId; adoptionAvg: number; carriers: number }>;
  resistanceAvg: number;
  lastUpdatedTick: number;
}

export interface RZXOrganizationalProfile {
  cohesion: number; // 0..1 collective solidarity & mutual coordination
  commitmentStability: number; // 0..1 persistence of long-term obligations
  institutionStrength: number; // 0..1 ability to maintain institutions & offices
  internalConflict: number; // 0..1 frequency of infighting/power struggles
  projectCapacity: number; // 0..1 ability to sustain multi-year projects
  authorityCentralization: number; // 0..1 dispersed vs centralized rule
  driftHistory: Array<{ tick: number; note: string; cohesion: number; conflict: number }>;
}

export interface UndeadRemainsPool {
  fallenUndead: Array<{
    id: string;
    name: string;
    previousMemoriesCount: number;
    lostTick: number;
    restorationCost: number;
    sourceSubjectId: string;
  }>;
  livingCorpses: Array<{
    id: string;
    originalSpecies: SpeciesId;
    originalName: string;
    diedTick: number;
    pos: Vec2;
    conversionCost: number;
    conversionProgress: number; // 0..1
    decay: number; // 0..1
  }>;
}

export interface HybridPractice {
  id: string;
  name: string;
  description: string;
  sourceMemeA: string;
  sourceMemeB: string;
  originSpeciesA: SpeciesId;
  originSpeciesB: SpeciesId;
  originHubId: string;
  formedTick: number;
  strength: number; // 0..1
  carriersCount: number;
  effectsSummary: string;
  reinterpretable: boolean;
}

export interface OathCulturalRecord {
  id: string;
  hubId: string;
  vassalFactionId: string;
  suzerainFactionId: string;
  vassalSpecies: SpeciesId;
  suzerainSpecies: SpeciesId;
  swornTick: number;
  endedTick?: number;
  culturalExposureAccum: number;
  resistanceEvents: number;
  reverseInfluenceAccum: number;
  active: boolean;
  summary: string;
}

export interface CulturalExchangeEvent {
  id: string;
  tick: number;
  fromHubId: string;
  toHubId: string;
  memeId: string;
  label: string;
  kind: 'borrowed' | 'resisted' | 'distorted' | 'hybridized' | 'forgotten' | 'reverse' | 'org_shift';
  summary: string;
}

// ============================================================================
// RZX FREQUENCY LAB — Adaptive Cognitive Scheduler, Events & Telemetry
// ============================================================================

export type RzxFreqPresetId =
  | 'high_fidelity'
  | 'balanced'
  | 'high_population'
  | 'extreme_optimization'
  | 'custom';

export type RzxEventProcessingMode = 'hybrid' | 'event_first' | 'scheduled_only';

export type RzxEventKind =
  | 'critical_threat'
  | 'damage_taken'
  | 'attack'
  | 'ally_death'
  | 'decree_received'
  | 'message_received'
  | 'object_spotted'
  | 'resource_changed'
  | 'immediate_danger'
  | 'obligation_breached'
  | 'action_condition_changed'
  | 'social_interaction'
  | 'minor_observation'
  | 'mass_incident';

export type RzxCognitiveComponent =
  | 'motivation'
  | 'emotion'
  | 'threat'
  | 'intent'
  | 'availability'
  | 'perception'
  | 'social'
  | 'memory';

export interface RzxCognitiveEvent {
  id: string;
  kind: RzxEventKind;
  sourceId: string;
  recipientId: string;
  createdTick: number;
  expiresTick: number;
  significance: number; // 0..1
  urgency: number; // 0..1
  priority: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8; // 1 = highest (critical threat)
  radius: number;
  affectedComponents: RzxCognitiveComponent[];
  coalesceKey: string;
  coalescedCount: number;
  payload?: string;
}

export type NpcBehaviorState =
  | 'routine'
  | 'free'
  | 'social'
  | 'conflict'
  | 'combat'
  | 'background'
  | 'abstract';

export type CardDecisionStatus =
  | 'ready'
  | 'executing'
  | 'waiting'
  | 'interrupted'
  | 'impossible'
  | 'urgent_reaction'
  | 'incapacitated';

export interface SubjectSchedulerState {
  phaseOffset: number; // deterministic phase derived from (subjectId, seed)
  lastFullUpdateTick: number;
  lastPartialUpdateTick: number;
  lastPerceptionTick: number;
  lastMemoryTick: number;
  lastSocialTick: number;
  lastCulturalTick: number;
  lastStrategyTick: number;
  nextFullUpdateTick: number;
  overdueTicks: number;
  behaviorState: NpcBehaviorState;
  pendingUrgentReason?: string;
  deferredCount: number;
  lastDecisionLatencyTicks: number;
  processedFullCount: number;
  processedPartialCount: number;
  processedEventsCount: number;
}

export interface SubjectCardSchedulerState {
  status: CardDecisionStatus;
  lastEvalTick: number;
  lastSelectionTick: number;
  mandatorySelectDueTick: number; // NEVER reset infinitely by RZX updates!
  currentCardId?: string;
  currentCardEndTick: number;
  interruptible: boolean;
  lastInterruptReason?: string;
  interruptedCount: number;
  impossibleCount: number;
  selectionDelayTicks: number;
}

export interface AdaptiveStatePolicy {
  routine: number;
  free: number;
  social: number;
  conflict: number;
  combat: number;
  background: number;
  abstract: number;
}

export interface RzxFrequencyConfig {
  presetId: RzxFreqPresetId;
  // 7.1 Population controls
  targetPopulation: number;
  maxActiveNpc: number;
  populationDensity: number; // 0.2..3.0
  adaptivePopThreshold: number;
  fullLodThreshold: number; // max NPC kept in Full LOD
  backgroundLodThreshold: number; // max NPC kept in Background LOD before Abstract
  fullLodRadius: number; // world meters near player
  backgroundLodRadius: number; // world meters before abstract
  // 7.2 RZX component frequencies (in ticks)
  fullCognitiveInterval: number;
  partialCognitiveInterval: number;
  perceptionUpdateInterval: number;
  memoryIntegrationInterval: number;
  socialUpdateInterval: number;
  culturalAdaptationInterval: number;
  longTermStrategyInterval: number;
  // 7.3 Card controls
  minCardSelectionInterval: number;
  maxCardSelectionDelay: number;
  cardEvalFrequency: number;
  cardCooldownMultiplier: number;
  actionInterruptionSensitivity: number; // 0..1
  emergencyCardSelection: boolean;
  // 7.4 Event controls
  eventProcessingMode: RzxEventProcessingMode;
  eventPrioritySensitivity: number; // 0.2..2.0
  immediatePartialUpdate: boolean;
  immediateFullUpdate: boolean;
  eventQueueBudget: number;
  maxEventQueueDelay: number; // ticks
  eventCoalescing: boolean;
  // 7.5 Scheduler controls
  adaptiveScheduling: boolean;
  staggeredScheduling: boolean;
  backgroundCognitiveBudget: number; // tasks per tick
  urgentCognitiveBudget: number; // tasks per tick
  partialCognitiveBudget: number; // tasks per tick
  cardDecisionBudget: number; // tasks per tick
  adaptationBudget: number; // tasks per tick
  maxBacklog: number;
  maxCognitiveStateAge: number; // ticks
  // Adaptive policy table
  stateIntervals: AdaptiveStatePolicy;
}

export interface RzxSubsystemTiming {
  physics: number;
  perception: number;
  memory: number;
  limbic: number;
  pfc: number;
  leftChannel: number;
  rightChannel: number;
  mirror: number;
  dialecticField: number;
  feedbackLoop: number;
  memeSystem: number;
  socialRelations: number;
  cardEvaluation: number;
  cardExecution: number;
  eventProcessing: number;
  governance: number;
  advisor: number;
  biology: number;
  totalStepMs: number;
}

export interface RzxTelemetrySample {
  tick: number;
  timestamp: number;
  totalNpc: number;
  aliveNpc: number;
  fullLodNpc: number;
  backgroundLodNpc: number;
  abstractLodNpc: number;
  rzxUpdatesPerSec: number;
  partialUpdatesPerSec: number;
  fullUpdatesPerSec: number;
  cardSelectionsPerSec: number;
  eventsProcessedPerSec: number;
  avgCpuMsPerNpc: number;
  stepMs: number;
  fps: number;
  frameTimeMs: number;
  memoryMb: number | null;
  backlog: number;
  deferredTasks: number;
  processedTasks: number;
  maxEventDelayTicks: number;
  avgEventDelayTicks: number;
  avgDecisionLatencyTicks: number;
  missedDeadlines: number;
  interruptedActions: number;
  // §8 LOD Restriction & Tick-Based Scheduling telemetry
  nonLodNpcCount: number;
  nonMilitaryLodCount: number; // Architectural invariant: MUST always be 0
  militaryParticipantCount: number;
  armyGroupCount: number;
  urgentUpdates: number;
  avgUpdateIntervalTicks: number;
  maxCognitiveStateAgeTicks: number;
  subsystems: RzxSubsystemTiming;
}

export interface NonMilitaryLodViolation {
  tick: number;
  npcId: string;
  system: string;
  previousLod: string;
  reason: string;
}

export interface LodMigrationReport {
  migratedAtTick: number;
  migratedFromLodCount: number;
  resetBehaviorStateCount: number;
  incompleteHistoryWarnings: string[];
}

export interface RzxTelemetryState {
  history: RzxTelemetrySample[];
  latest: RzxTelemetrySample;
  windowStartTick: number;
  windowStartMs: number;
  windowFullUpdates: number;
  windowPartialUpdates: number;
  windowUrgentUpdates: number;
  windowCardSelections: number;
  windowEventsProcessed: number;
  windowDeferredTasks: number;
  windowProcessedTasks: number;
  windowMissedDeadlines: number;
  windowInterruptedActions: number;
  windowEventDelaysSum: number;
  windowEventDelayCount: number;
  windowMaxEventDelay: number;
  windowDecisionLatencySum: number;
  windowDecisionLatencyCount: number;
  windowIntervalSum: number;
  windowIntervalCount: number;
  windowMaxCognitiveStateAge: number;
  lastSubsystems: RzxSubsystemTiming;
  lastFps: number;
  lastFrameTimeMs: number;
  totalEventsDropped: number;
  totalEventsExpired: number;
  totalEventsCoalesced: number;
  nonMilitaryLodViolations: NonMilitaryLodViolation[];
}

export interface RzxFrequencyLabState {
  devModeEnabled: boolean;
  config: RzxFrequencyConfig;
  telemetry: RzxTelemetryState;
  lastFullLodCount: number;
  lastBgLodCount: number;
  lastAbstractLodCount: number;
  lastNonMilitaryLodCount: number; // Must always be 0
  backlogCount: number;
  lastTickTasksProcessed: number;
  lastTickTasksDeferred: number;
  lastTickEventsProcessed: number;
  lastTickCardSelections: number;
  migrationReport?: LodMigrationReport;
}

export type RzxStressScenario =
  | 'calm_settlement'
  | 'social_activity'
  | 'mass_construction'
  | 'major_conflict'
  | 'mass_battle'
  | 'decree_spread'
  | 'cultural_shift'
  | 'mixed_factions'
  | 'mass_death';

export interface RzxStressLevelResult {
  targetNpc: number;
  actualNpc: number;
  ticksRun: number;
  avgStepMs: number;
  peakStepMs: number;
  estimatedFps: number;
  avgCpuPerNpcUs: number;
  memoryMb: number | null;
  fullLod: number;
  bgLod: number;
  abstractLod: number;
  fullUpdatesPerTick: number;
  partialUpdatesPerTick: number;
  eventsProcessedPerTick: number;
  avgEventDelayTicks: number;
  avgBacklog: number;
  abortedSlow: boolean;
}

export interface RzxDegradationScenarioResult {
  scenarioId: string;
  labelRu: string;
  baselineReactionTicks: number;
  testReactionTicks: number;
  deltaTicks: number;
  baselineProtectedRate: number;
  testProtectedRate: number;
  uselessContinuationRate: number;
  intentConflicts: number;
  interruptedActions: number;
  cardDelayTicks: number;
  lostOrExpiredEvents: number;
  collectiveStability: number;
  socialQuality: number;
  degraded: boolean;
}

export interface RzxIntervalSweepPoint {
  interval: number;
  eventDrivenReactionTicks: number;
  scheduledOnlyReactionTicks: number;
  updatesPerNpc: number;
  cpuMs: number;
}

export interface RzxBehavioralBenchmarkResult {
  seed: number;
  baselinePreset: RzxFreqPresetId;
  testPreset: RzxFreqPresetId;
  scenarios: RzxDegradationScenarioResult[];
  intervalSweep: RzxIntervalSweepPoint[];
  summary: {
    avgReactionDeltaTicks: number;
    maxReactionDeltaTicks: number;
    degradedScenariosCount: number;
    totalScenarios: number;
    avgCollectiveStability: number;
    totalLostEvents: number;
    verdictRu: string;
  };
}

export interface RzxExperimentRecord {
  id: string;
  name: string;
  createdAt: string;
  scenario: string;
  seed: number;
  initialPopulation: number;
  durationTicks: number;
  config: RzxFrequencyConfig;
  hardwareHint: string;
  performance: {
    avgStepMs: number;
    fps: number;
    memoryMb: number | null;
    avgCpuMsPerNpc: number;
    rzxUpdatesPerSec: number;
    avgBacklog: number;
    avgEventDelayTicks: number;
    fullLod: number;
    bgLod: number;
    abstractLod: number;
  };
  behavior: {
    avgDecisionLatencyTicks: number;
    missedDeadlines: number;
    interruptedActions: number;
    collectiveStability: number;
    socialQuality: number;
    degradedScenariosCount?: number;
  };
}

// === Faction Ecology, Corpse Lifecycle, Necromancy, Battlefield Challenges & 5-Level Knowledge ===

export type UndeadForm = 'skeleton' | 'zombie' | 'wraith';

export type CorpseBodyState =
  | 'FRESH_CORPSE'
  | 'DECOMPOSING'
  | 'PARTIALLY_CONSUMED'
  | 'BURNT'
  | 'BURIED'
  | 'DISMEMBERED'
  | 'SKELETAL_REMAINS'
  | 'DESTROYED_REMAINS'
  | 'REANIMATED';

export type CorpseActionKind =
  | 'bury'
  | 'individual_grave'
  | 'mass_grave'
  | 'establish_cemetery'
  | 'cremate'
  | 'burn_battlefield'
  | 'collect'
  | 'transport'
  | 'butcher'
  | 'eat'
  | 'leave'
  | 'loot'
  | 'guard'
  | 'exhume'
  | 'destroy_remains';

export type SiteType =
  | 'human-settlement'
  | 'orc-camp'
  | 'elf-settlement'
  | 'barrow'
  | 'castle'
  | 'fort'
  | 'tower'
  | 'camp'
  | 'military-base'
  | 'abandoned'
  | 'ruins'
  | 'cemetery'
  | 'battlefield';

export type SiteLifecycleStatus =
  | 'proposed'
  | 'founded'
  | 'developing'
  | 'stable'
  | 'degrading'
  | 'abandoned'
  | 'captured'
  | 'occupied'
  | 'custodial'
  | 'integrated'
  | 'destroyed'
  | 'ruins';

export type ElvenEscalationStage =
  | 'stable'
  | 'warning'
  | 'negotiation'
  | 'surveillance'
  | 'intervention'
  | 'blockade'
  | 'recapture'
  | 'destruction';

export interface ElvenCustodialControl {
  mode: 'ELVEN_CUSTODIAL_CONTROL';
  curatorFactionId: string;
  curatorIds: string[];
  localLeaderRetained: boolean;
  localCulturePreserved: boolean;
  compliance: number; // 0..1
  communicationActive: boolean;
  warningCount: number;
  lastContactTick: number;
  escalationStage: ElvenEscalationStage;
  history: Array<{ tick: number; stage: ElvenEscalationStage; note: string }>;
}

export interface DeathRecord {
  cause: string;
  tick: number;
  pos: Vec2;
  killerId?: string;
  killerFactionId?: string;
  formerFactionId: string;
  formerSpecies: SpeciesId;
  formerHomeHubId: string;
  postDeathLog: Array<{ tick: number; action: string; actorId?: string }>;
}

export interface CorpseEntity {
  id: string;
  characterId: string; // link to original DEAD Subject (never deleted!)
  characterName: string;
  formerFactionId: string;
  species: SpeciesId;
  pos: Vec2;
  deathTick: number;
  causeOfDeath: string;
  bodyState: CorpseBodyState;
  integrity: number; // 0..1 structural preservation
  boneQuality: number; // 0..1 usable skeleton material
  fleshAmount: number; // 0..1 edible/zombie mass
  lastStateChangeTick: number;
  nextDecayCheckTick: number;
  buriedAtGraveId?: string;
  cemeteryId?: string;
  battlefieldId?: string;
  clusterId?: string;
  guardedByIds?: string[];
  looted?: boolean;
  inventorySnapshot?: Partial<MaterialBundle>;
  reanimatedEntityId?: string;
  reanimatedForm?: UndeadForm;
  history: Array<{ tick: number; event: string; actorId?: string }>;
}

export interface GraveSite {
  id: string;
  corpseId: string;
  characterName: string;
  pos: Vec2;
  createdTick: number;
  createdById?: string;
  exhumed?: boolean;
}

export interface MassBurialSite {
  id: string;
  corpseIds: string[];
  pos: Vec2;
  createdTick: number;
  createdById?: string;
  exhumedCount: number;
}

export interface CemeterySite {
  id: string;
  name: string;
  pos: Vec2;
  ownerFactionId?: string;
  hubId?: string;
  graves: GraveSite[];
  massBurials: MassBurialSite[];
  condition: number; // 0..1
  guarded: boolean;
  foundedTick: number;
  knownByFactionIds: string[];
  history: Array<{ tick: number; note: string }>;
}

export interface BattlefieldSite {
  id: string;
  name: string;
  pos: Vec2;
  startedTick: number;
  lastSkirmishTick: number;
  factionIds: string[];
  corpseIds: string[];
  totalCasualties: number;
  active: boolean;
  burned?: boolean;
  guardedByFactionId?: string;
  necromanticThreat: number; // 0..1
  knownByFactionIds: string[];
  history: Array<{ tick: number; note: string }>;
}

export interface CorpseCluster {
  id: string;
  pos: Vec2;
  corpseIds: string[];
  availableForReanimation: number;
  availableForMeat: number;
  battlefieldId?: string;
  cemeteryId?: string;
  lastUpdatedTick: number;
}

export interface NecromanticInterest {
  id: string;
  factionId: string;
  targetKind: 'battlefield' | 'cemetery' | 'cluster' | 'abandoned';
  targetId: string;
  pos: Vec2;
  estimatedRemains: number;
  discoveredTick: number;
  confidence: number; // 0..1 (strictly local knowledge, never omniscient!)
  source: IntelSourceKind;
  priority: number; // 0..1
  assignedMissionId?: string;
}

export interface CorpseRecoveryMission {
  id: string;
  expeditionId: string;
  factionId: string;
  clusterId?: string;
  battlefieldId?: string;
  cemeteryId?: string;
  goal: 'collect' | 'reanimate' | 'bury' | 'cremate' | 'guard' | 'butcher';
  status: 'planned' | 'traveling' | 'working' | 'completed' | 'failed';
  createdTick: number;
  collectedCount: number;
  reanimatedCount: number;
}

export type BattleChallengeStatus =
  | 'proposed'
  | 'countered'
  | 'accepted'
  | 'rejected'
  | 'marching'
  | 'camped'
  | 'negotiating'
  | 'skirmishing'
  | 'battle'
  | 'retreat'
  | 'pursuit'
  | 'betrayed'
  | 'ceasefire'
  | 'resolved';

export interface BattleChallenge {
  id: string;
  proposerFactionId: string;
  targetFactionId: string;
  proposerHubId: string;
  targetHubId: string;
  proposedPos: Vec2;
  agreedPos?: Vec2;
  envoyId?: string;
  status: BattleChallengeStatus;
  createdTick: number;
  updatedTick: number;
  terms: string;
  battlefieldId?: string;
  proposerForceIds: string[];
  targetForceIds: string[];
  history: Array<{ tick: number; status: BattleChallengeStatus; note: string }>;
}

export type IntelSourceKind =
  | 'direct_observation'
  | 'scout'
  | 'courier'
  | 'trader'
  | 'traveler'
  | 'survivor'
  | 'diplomat'
  | 'rumor';

export type KnowledgeObjectKind =
  | 'hub'
  | 'camp'
  | 'barrow'
  | 'army'
  | 'battlefield'
  | 'cemetery'
  | 'corpse_cluster'
  | 'deposit';

export interface KnowledgeEntry {
  objectId: string;
  objectKind: KnowledgeObjectKind;
  label: string;
  pos: Vec2; // possibly distorted/stale position!
  factionIdHint?: string;
  statusHint?: SiteLifecycleStatus | 'active' | 'unknown';
  estimatedCount?: number;
  lastSeenTick: number;
  receivedTick: number;
  source: IntelSourceKind;
  confidence: number; // 0..1
  distortion: number; // 0..1 positional/factual drift
  reporterId?: string;
  rumorNote?: string;
  isStale?: boolean;
}

export interface ActorKnowledgeStore {
  actorId: string; // subjectId, hubId, factionId, or 'player'
  entries: Record<string, KnowledgeEntry>;
  lastSyncTick: number;
}

export interface ExpeditionBudgetState {
  limits: Record<ExpeditionMissionType, number>;
  activeCounts: Record<ExpeditionMissionType, number>;
  rejectedByBudget: Record<ExpeditionMissionType, number>;
}

export type CardSituationType = 'calm' | 'hunger' | 'scarcity' | 'threat' | 'battlefield' | 'mixed_tension';

export interface CardSelectionAuditRecord {
  tick: number;
  subjectId: string;
  subjectName: string;
  species: SpeciesId;
  factionId: string;
  role?: string;
  situationType?: CardSituationType;
  cardId: string;
  cardName: string;
  category: NpcActionCategory;
  isFactionSpecific: boolean;
  availabilityReason: string;
  rzxResonance: number;
  necessityScore?: number;
  significanceScore?: number;
  varietyScore?: number;
  finalWeight: number;
  isRepeat?: boolean;
  competitors: Array<{ cardId: string; cardName: string; weight: number; rejectedReason: string }>;
  outcome?: string;
  feedback?: string;
}

export interface CardSelectionStats {
  totalSelections: number;
  factionSpecificSelections: number;
  universalSelections: number;
  rejectedUnavailable: number;
  availableFactionTotal?: number;
  availableUniversalTotal?: number;
  consideredFactionTotal?: number;
  consideredUniversalTotal?: number;
  repeatSelections?: number;
  universalScoreSum?: number;
  factionScoreSum?: number;
  universalPreferredCount?: number;
  factionPreferredCount?: number;
  excludedByReason?: Record<string, number>;
  bySpecies: Record<SpeciesId, { faction: number; universal: number }>;
  byCategory: Record<string, number>;
  byRole?: Record<string, { faction: number; universal: number }>;
  bySituation?: Record<string, { faction: number; universal: number }>;
}

export interface FactionEcologyRow {
  species: SpeciesId;
  aliveCount: number;
  deadCount: number;
  undeadForms: Record<UndeadForm, number>;
  humanSettlements: number;
  orcCamps: number;
  elfSettlements: number;
  barrows: number;
  capturedCount: number;
  abandonedCount: number;
  ruinedCount: number;
  custodialCount: number;
  custodialEscalations: number;
  totalFood: number;
  foodPerCapita: number;
  internalConflicts: number;
  knownCorpseClusters: number;
}

export interface FactionEcologySnapshot {
  tick: number;
  factions: FactionEcologyRow[];
  corpsesTotal: number;
  corpsesByState: Record<CorpseBodyState, number>;
  cemeteriesCount: number;
  battlefieldsCount: number;
  revivableRemainsCount: number;
  activeChallengesCount: number;
  suppressedDuplicates: number;
  mergedTasks: number;
  reusedRoutes: number;
  cannibalismEvents: number;
  graveyardBurials: number;
  cremations: number;
  reanimations: number;
}

// === Unified Booster Card Schema & 13 Real Persistent World Entities ===

export type CardActionScope = 'state' | 'settlement' | 'army' | 'group' | 'personal';
export type CardAuthorityLevel = 'any' | 'organizer' | 'commander' | 'hub_leader' | 'ruler';

export type RealWorldEntityKind =
  | 'hub'
  | 'subject'
  | 'road'
  | 'cart'
  | 'expedition'
  | 'corpse'
  | 'cemetery'
  | 'battlefield'
  | 'battle_challenge'
  | 'custodial_control'
  | 'knowledge'
  | 'prisoner'
  | 'caravan'
  | 'public_office'
  | 'workshop'
  | 'donation_fund'
  | 'hidden_stash'
  | 'trophy_structure'
  | 'bone_vault'
  | 'watchtower'
  | 'long_project'
  | 'prey_herd'
  | 'rumor'
  | 'obligation'
  | 'undead_control'
  | 'necromantic_object'
  | 'segregated_zone'
  | 'schism_group';

export interface PrisonerRecord {
  id: string;
  subjectId: string;
  subjectName: string;
  captorFactionId: string;
  originHubId?: string;
  hubId: string;
  capturedTick: number;
  foodNeed: number; // 0..1 hunger pressure
  morale: number; // 0..1
  escapeRisk: number; // 0..1
  terms?: string;
  status: 'detained' | 'ransomed' | 'exchanged' | 'escaped' | 'released' | 'executed';
  resolvedTick?: number;
}

export interface CaravanEntity {
  id: string;
  name: string;
  originHubId: string;
  targetHubId: string;
  factionId: string;
  driverId?: string;
  escortIds: string[];
  cargo: MaterialBundle;
  tradeValue: number;
  progress: number; // 0..1 along route
  routeKey: string;
  threatEncountered: boolean;
  status: 'loading' | 'traveling' | 'arrived' | 'raided' | 'returning' | 'completed';
  createdTick: number;
  resolvedTick?: number;
}

export type DelegatedActionKind =
  | 'patrol'
  | 'detain'
  | 'escort'
  | 'punish'
  | 'tax_collect'
  | 'issue_local_order'
  | 'recruit_guard'
  | 'replace_deputy'
  | 'sub_delegate'
  | 'diplomatic_negotiate';

export interface PublicOffice {
  id: string;
  hubId: string;
  factionId: string;
  title: string;
  holderId?: string;
  authorityScope: 'local_admin' | 'treasury' | 'militia' | 'observer' | 'keeper_circle' | 'council_seat';
  stipendGrain: number;
  trust: number; // 0..1
  corruptionRisk: number; // 0..1
  obligations: string;
  active: boolean;
  appointedTick: number;
  termTicks: number;
  // Authority delegation chain metadata (optional for save compatibility)
  grantedById?: string;
  allowedActions?: DelegatedActionKind[];
  scopeHubIds?: string[];
  canSubDelegate?: boolean;
  parentOfficeId?: string;
  sourceKind?: 'direct_ruler' | 'sub_delegated' | 'council' | 'emergency';
  delegationStatus?: 'active' | 'revoked' | 'expired' | 'resigned' | 'suspended';
  revokedTick?: number;
  revocationReason?: string;
  abusesCount?: number;
  ordersExecuted?: number;
  ordersRefused?: number;
}

export interface WorkshopEntity {
  id: string;
  hubId: string;
  ownerId: string;
  workerIds: string[];
  name: string;
  kind: 'smithy' | 'carpentry' | 'mill' | 'boneworks' | 'elven_artifice' | 'apothecary';
  stockMaterials: { timber: number; stone: number };
  outputTools: number;
  efficiency: number; // 0.3..1.6
  condition: number; // 0..1
  profitGrain: number;
  isGuild: boolean;
  status: 'active' | 'idle' | 'competing' | 'closed';
  createdTick: number;
}

export interface DonationFund {
  id: string;
  hubId: string;
  creatorId: string;
  purpose: string;
  targetGrain: number;
  collectedGrain: number;
  contributors: Array<{ subjectId: string; amount: number }>;
  status: 'collecting' | 'funded' | 'spent' | 'embezzled' | 'expired';
  createdTick: number;
  expiresTick: number;
}

export interface HiddenStash {
  id: string;
  hubId: string;
  ownerId: string;
  pos: Vec2;
  bundle: MaterialBundle;
  concealment: number; // 0..1
  discoveredByIds: string[];
  status: 'hidden' | 'discovered' | 'confiscated' | 'consumed';
  createdTick: number;
}

export interface TrophyStructure {
  id: string;
  hubId: string;
  factionId: string;
  creatorId: string;
  pos: Vec2;
  name: string;
  bonesCount: number;
  meatCount: number;
  materialsUsed: { timber: number; stone: number };
  prestige: number; // 0..1
  decay: number; // 0..1
  status: 'standing' | 'admired' | 'looted' | 'destroyed';
  createdTick: number;
}

export interface BoneVault {
  id: string;
  hubId: string;
  factionId: string;
  pos: Vec2;
  name: string;
  capacity: number;
  bonesStored: number;
  freshBodiesStored: number;
  damagedStored: number;
  condition: number; // 0..1
  guardedByIds: string[];
  storedCorpseIds: string[];
  status: 'active' | 'full' | 'fortified' | 'raided' | 'ruined';
  createdTick: number;
}

export interface WatchtowerNode {
  id: string;
  hubId: string;
  factionId: string;
  pos: Vec2;
  name: string;
  visionRadius: number;
  garrisonIds: string[];
  condition: number; // 0..1
  concealment: number; // 0..1
  linkedTowerIds: string[];
  corridorTag?: string;
  detectionsCount: number;
  status: 'building' | 'active' | 'damaged' | 'abandoned' | 'destroyed';
  createdTick: number;
}

export type LongProjectKind =
  | 'barrow'
  | 'siege_work'
  | 'watchtower'
  | 'bone_vault'
  | 'trophy_wall'
  | 'workshop'
  | 'cemetery'
  | 'corridor'
  | 'tradition_hall'
  | 'evacuation_route'
  | 'camp_relocation';

export interface LongTermProject {
  id: string;
  hubId: string;
  factionId: string;
  initiatorId: string;
  name: string;
  kind: LongProjectKind;
  targetPos: Vec2;
  requiredResources: MaterialBundle;
  investedResources: MaterialBundle;
  stage: number; // 0..3
  progress: number; // 0..1
  workerIds: string[];
  status: 'planning' | 'building' | 'stalled' | 'completed' | 'sabotaged' | 'abandoned';
  createdTick: number;
  completedTick?: number;
}

export interface PreyHerd {
  id: string;
  speciesKind: 'deer' | 'boar' | 'wild_cattle';
  pos: Vec2;
  homePos: Vec2;
  count: number;
  maxCount: number;
  meatPerUnit: number;
  regenRate: number;
  claimedByFactionId?: string;
  pressure: number; // 0..1 hunting depletion pressure
  status: 'thriving' | 'depleted' | 'migrating' | 'captured';
}

export interface RumorRecord {
  id: string;
  originatorId: string;
  targetSubjectId?: string;
  factionId: string;
  topic: string;
  distortion: number; // 0..1
  credibility: number; // 0..1
  hops: number;
  carrierIds: string[];
  isFalseFlag: boolean;
  createdTick: number;
  lastSpreadTick: number;
}

export interface FormalDebt {
  id: string;
  creditorId: string;
  debtorId: string;
  kind:
    | 'favor'
    | 'patronage'
    | 'bribe'
    | 'tribute'
    | 'truce_term'
    | 'warning'
    | 'sanctuary_claim'
    | 'ambush_trap'
    | 'buffer_pact';
  summary: string;
  magnitude: number; // 0..1
  dueTick: number;
  status: 'active' | 'fulfilled' | 'broken' | 'expired';
  createdTick: number;
}

export interface CardAuditRow {
  cardId: string;
  cardName: string;
  boosterCode?: string;
  species?: SpeciesId;
  category: NpcActionCategory;
  referencedEntities: RealWorldEntityKind[];
  entityExists: boolean;
  functionalState: boolean;
  economicIntegration: boolean;
  resourceIntegration: boolean;
  rzxIntegration: boolean;
  physicalIntegration: boolean;
  missingDependencies: string[];
  requiredImplementation: string;
  validation: 'valid' | 'partial' | 'needs_entity';
}

export interface EntityCoverageSummary {
  kind: RealWorldEntityKind;
  labelRu: string;
  count: number;
  activeCount: number;
  cardsReferencing: number;
}

// === RZX Species Hostility & Dominance Booster Types ===

export interface SpeciesAttitudeVector {
  fear: number; // 0..1 species_fear
  hostility: number; // 0..1 species_hostility
  disgust: number; // 0..1 species_disgust
  trustResistance: number; // 0..1 species_trust_resistance
  dominanceDrive: number; // 0..1 species_dominance_drive
  protectiveness: number; // 0..1 species_protectiveness
  coexistenceTolerance: number; // 0..1 species_coexistence_tolerance
  submissionTendency: number; // 0..1 species_submission_tendency
  threatPerception: number; // 0..1 species_threat_perception
  // Independent dual axes (so Human→Elf holds respect AND resentment simultaneously!)
  respect: number; // 0..1
  resentment: number; // 0..1
}

export interface SpeciesMemoryStats {
  attacksReceived: number;
  conflictsWitnessed: number;
  successfulCoop: number;
  lastInteractionTick: number;
}

export type UndeadControlStage =
  | 'contact_attempt'
  | 'bond_formed'
  | 'partial_obedience'
  | 'stable_control'
  | 'group_control';

export interface UndeadControlBond {
  id: string;
  controllerId: string;
  undeadId: string;
  stage: UndeadControlStage;
  strength: number; // 0..1
  resistance: number; // 0..1
  upkeepEnergyPerCycle: number;
  maxRange: number;
  priorityTargetSpecies?: SpeciesId | 'living';
  priorityTargetFactionId?: string;
  priorityTargetHubId?: string;
  orderMode: 'attack' | 'guard' | 'retreat' | 'follow' | 'gather';
  establishedTick: number;
  lastMaintainedTick: number;
  contestCount: number;
  status: 'active' | 'unstable' | 'broken' | 'intercepted';
}

export type NecromanticObjectKind = 'barrow_totem' | 'bone_altar' | 'soul_lantern' | 'curse_stone';

export interface NecromanticObject {
  id: string;
  kind: NecromanticObjectKind;
  name: string;
  hubId?: string;
  ownerFactionId: string;
  creatorId?: string;
  pos: Vec2;
  auraRadius: number;
  power: number; // 0..1
  integrity: number; // 0..1
  status: 'active' | 'damaged' | 'cleansed' | 'destroyed';
  createdTick: number;
}

export interface SegregatedZone {
  id: string;
  hubId: string;
  name: string;
  restrictedSpecies: SpeciesId[];
  allowedSpecies: SpeciesId[];
  centerOffset: Vec2;
  radius: number;
  kind: 'housing' | 'work' | 'dining' | 'burial' | 'border';
  enforcedBy: string;
  compliance: number; // 0..1
  violations: number;
  status: 'active' | 'contested' | 'lifted';
  createdTick: number;
}

export interface LocalSchismGroup {
  id: string;
  hubId: string;
  name: string;
  species: SpeciesId;
  targetSpecies: SpeciesId;
  demand:
    | 'expel_undead'
    | 'segregate_orcs'
    | 'protect_graves'
    | 'equal_rights_elves'
    | 'claim_undead_weapon'
    | 'restrict_orcs'
    | 'purge_necromancy';
  memberIds: string[];
  tension: number; // 0..1
  pressureScore: number; // 0..1
  actionsCount: number;
  status: 'forming' | 'active' | 'escalating' | 'suppressed' | 'resolved';
  createdTick: number;
  lastActivityTick: number;
}

export type NpcAnimationTag =
  | 'retreat_step'
  | 'alarm_wave'
  | 'threat_lunge'
  | 'ward_stance'
  | 'rally_arms'
  | 'necro_channel'
  | 'proclaim_decree'
  | 'chase_lean'
  | 'refuse_shake'
  | 'guard_block'
  | 'steal_swipe'
  | 'observe_watch'
  | 'council_talk'
  | 'idle_neutral';

export interface NpcCardAnimationProfile {
  primaryTag: NpcAnimationTag;
  variants: NpcAnimationTag[];
  fallback: NpcAnimationTag;
  movementProfile: 'hold' | 'retreat' | 'approach' | 'chase' | 'patrol' | 'gather';
  durationTicks: number;
  interruptOnDamage?: boolean;
  interruptOnLossOfTarget?: boolean;
  requiresSuccessForPrimary?: boolean;
}

export interface NpcCardAnimationState {
  actorId: string;
  cardId: string;
  tag: NpcAnimationTag;
  movementProfile: NpcCardAnimationProfile['movementProfile'];
  targetId?: string;
  targetPos?: Vec2;
  startedTick: number;
  expiresTick: number;
  outcome: 'intent' | 'active' | 'completed' | 'failed' | 'interrupted';
}

// === Global World Ecology, Biomes, Deposits, Fields & Economic Flows ===

export type BiomeKind =
  | 'dense_forest'
  | 'woodland'
  | 'open_plains'
  | 'fertile_plains'
  | 'rocky_hills'
  | 'mountains'
  | 'river_valley'
  | 'wetlands'
  | 'arid_steppe'
  | 'mixed_frontier';

export type DepositKind =
  | 'forest'
  | 'stone_quarry'
  | 'iron_vein'
  | 'clay_pit'
  | 'water_spring'
  | 'prey_habitat';

export type SoilType = 'loam' | 'clay' | 'sandy' | 'peat' | 'rocky';

export type AlternativeMaterialKind = 'wood' | 'stone' | 'clay' | 'straw' | 'bone' | 'metal' | 'debris';

export interface BiomeProfile {
  kind: BiomeKind;
  labelRu: string;
  colorHex: string;
  timberDensity: number; // 0..1
  stoneDensity: number; // 0..1
  ironDensity: number; // 0..1
  clayDensity: number; // 0..1
  soilFertility: number; // 0..1
  moisture: number; // 0..1
  arableSpace: number; // 0..1
  preyDensity: number; // 0..1
  clearingCost: number; // 0..1 labor/tool difficulty to clear for farming
  defenseBonus: number; // 0..1
}

export interface EcologyRegionCell {
  cx: number; // 0..gridSize-1
  cz: number; // 0..gridSize-1
  center: Vec2;
  biome: BiomeKind;
  elevationAvg: number;
  moisture: number;
  fertility: number;
  timberIndex: number; // live 0..1 adjusted by deforestation/regen
  stoneIndex: number; // live 0..1 adjusted by mining
  arableIndex: number; // live 0..1 adjusted by clearing
  depositIds: string[];
}

export interface ResourceDeposit {
  id: string;
  kind: DepositKind;
  name: string;
  biome: BiomeKind;
  pos: Vec2;
  regionKey: string;
  stock: number;
  maxStock: number;
  regenRate: number; // per ecology cycle (0 for non-renewable stone/iron)
  extractionRate: number; // base units per worker cycle
  depletionLevel: number; // 0..1
  ownerFactionId?: string;
  discoveredByFactionIds: string[];
  status: 'abundant' | 'active' | 'scarce' | 'depleted' | 'regenerating';
}

export interface AgriculturalField {
  id: string;
  hubId: string;
  pos: Vec2;
  area: number; // hectares equivalent
  soilType: SoilType;
  fertility: number; // 0..1
  waterAccess: number; // 0..1
  clearingProgress: number; // 0..1 (<1 requires forest clearing!)
  cropKind: 'wheat' | 'barley' | 'roots';
  workedByIds: string[];
  condition: number; // 0..1 soil health
  yieldPerCycle: number;
  totalHarvested: number;
  fallowTicks: number;
  status: 'clearing' | 'active' | 'fallow' | 'abandoned' | 'poor_soil';
}

export interface EconomicFlowRecord {
  id: string;
  tick: number;
  kind: 'extraction' | 'harvest' | 'clearing' | 'trade_caravan' | 'substitution' | 'depletion';
  material: string;
  amount: number;
  fromId: string;
  toId: string;
  note: string;
}

export interface WorldEcologyState {
  gridSize: number; // e.g. 20 (covers [-7600, +7600])
  cellSize: number;
  regions: Record<string, EcologyRegionCell>;
  deposits: ResourceDeposit[];
  fields: AgriculturalField[];
  altMaterialsByHub: Record<string, Record<AlternativeMaterialKind, number>>;
  economicFlows: EconomicFlowRecord[];
  spatialQueriesCount: number;
  depletionEventsCount: number;
  substitutionsCount: number;
  tradeCaravansTriggered: number;
  lastEcologyTick: number;
  lastEcologyMs: number;
}

// ============================================================================
// PHYSICAL RESOURCE ECONOMY REBUILD — Zero Air-Resources, Observable Ecology
// ============================================================================

export type CropKind = 'wheat' | 'barley' | 'roots' | 'oats';

export type CropGrowthState =
  | 'fallow'
  | 'prepared'
  | 'sown'
  | 'growing'
  | 'mature'
  | 'harvested';

export interface Crop {
  kind: CropKind;
  nameRu: string;
  growthTicksRequired: number;
  baseYield: number;
  waterDemand: number;
  fertilityDemand: number;
}

export interface FieldPlot {
  id: string;
  fieldId: string;
  hubId: string;
  index: number;
  pos: Vec2;
  cropKind: CropKind;
  state: CropGrowthState;
  growthProgress: number; // 0..1
  tillProgress: number; // 0..1
  moisture: number; // 0..1
  fertility: number; // 0..1
  weedLevel: number; // 0..1
  yieldReady: number; // exact grain physically available on this plot
  lastWorkedTick: number;
  harvestedCount: number;
  assignedNpcId?: string;
}

export interface Field {
  id: string;
  hubId: string;
  name: string;
  pos: Vec2;
  radius: number;
  areaSqM: number;
  biome: BiomeKind;
  soilType: SoilType;
  fertility: number; // 0..1
  waterAccess: number; // 0..1
  clearingProgress: number; // 0..1 (<1 means trees/brush must be cleared first)
  requiresClearing: boolean;
  plots: FieldPlot[];
  status: 'clearing' | 'active' | 'fallow' | 'abandoned' | 'poor_soil';
  createdTick: number;
  totalHarvested: number;
}

export type FarmWorkTaskKind = 'clear_land' | 'till_soil' | 'sow_crop' | 'tend_crop' | 'expand_field';

export interface FarmWorkTask {
  id: string;
  kind: FarmWorkTaskKind;
  hubId: string;
  fieldId: string;
  plotId?: string;
  targetPos: Vec2;
  assignedNpcId?: string;
  progress: number; // 0..1
  workRequired: number; // labor seconds
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  createdTick: number;
  startedTick?: number;
  completedTick?: number;
  reason?: string;
}

export interface HarvestTask {
  id: string;
  hubId: string;
  fieldId: string;
  plotId: string;
  targetPos: Vec2;
  assignedNpcId?: string;
  progress: number; // 0..1
  workRequired: number;
  expectedYield: number;
  harvestedAmount: number;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  createdTick: number;
  startedTick?: number;
  completedTick?: number;
}

export interface AgriculturalStorage {
  hubId: string;
  grain: number; // mirror synced to hub.stores.grain (single source of truth)
  food: number; // edible reserve metric derived from grain
  capacity: number;
  totalDeposited: number;
  totalConsumed: number;
  lastDepositTick: number;
}

export interface FoodResource {
  amount: number;
  sourcePlotId?: string;
  harvestedTick: number;
}

export interface GrainResource {
  cropKind: CropKind;
  amount: number;
  sourceFieldId: string;
  sourcePlotId: string;
  harvestedTick: number;
}

export type TreeEntityState = 'healthy' | 'damaged' | 'partially_felled' | 'felled' | 'regrowing';

export interface TreeEntity {
  id: string;
  patchId: string;
  pos: Vec2;
  species: 'pine' | 'oak' | 'birch' | 'ash';
  scale: number;
  height: number;
  rotation: number;
  state: TreeEntityState;
  woodStock: number;
  maxWoodStock: number;
  chopProgress: number; // 0..1
  regrowthProgress: number; // 0..1 when regrowing
  reservedByNpcId?: string;
  felledTick?: number;
}

export interface ForestPatch {
  id: string;
  name: string;
  pos: Vec2;
  radius: number;
  biome: BiomeKind;
  ownerHubId?: string;
  density: number; // 0..1
  treeIds: string[];
  regrowRate: number;
  initialTreeCount: number;
}

export interface WoodSource {
  treeId: string;
  patchId: string;
  pos: Vec2;
  availableWood: number;
}

export interface TreeHarvestTask {
  id: string;
  kind: 'fell_tree' | 'process_timber' | 'reforest';
  hubId: string;
  patchId: string;
  treeId: string;
  targetPos: Vec2;
  assignedNpcId?: string;
  progress: number; // 0..1
  workRequired: number;
  extractedWood: number;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  createdTick: number;
  startedTick?: number;
  completedTick?: number;
}

export interface WoodResource {
  amount: number;
  sourceTreeId: string;
  processed: boolean;
  extractedTick: number;
}

export interface TimberStorage {
  hubId: string;
  timber: number; // mirror synced to hub.stores.timber
  capacity: number;
  totalDeposited: number;
  totalConsumed: number;
  lastDepositTick: number;
}

export type RockEntityState = 'intact' | 'chipped' | 'quarried' | 'depleted';

export interface RockEntity {
  id: string;
  depositId: string;
  pos: Vec2;
  scale: number;
  rotation: number;
  state: RockEntityState;
  stoneStock: number;
  maxStoneStock: number;
  mineProgress: number; // 0..1
  reservedByNpcId?: string;
  depletedTick?: number;
}

export interface StoneDeposit {
  id: string;
  name: string;
  pos: Vec2;
  radius: number;
  biome: BiomeKind;
  ownerHubId?: string;
  hardness: number; // 0.5..1.5
  quality: number; // 0.5..1.3
  rockIds: string[];
  initialTotalStone: number;
}

export interface Quarry {
  id: string;
  depositId: string;
  hubId: string;
  name: string;
  pos: Vec2;
  status: 'opening' | 'active' | 'depleted' | 'abandoned';
  extractionEfficiency: number;
  totalExtracted: number;
  openedTick: number;
  abandonedTick?: number;
}

export interface StoneHarvestTask {
  id: string;
  kind: 'open_quarry' | 'extract_stone' | 'dress_stone';
  hubId: string;
  depositId: string;
  quarryId?: string;
  rockId?: string;
  targetPos: Vec2;
  assignedNpcId?: string;
  progress: number; // 0..1
  workRequired: number;
  extractedStone: number;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  createdTick: number;
  startedTick?: number;
  completedTick?: number;
}

export interface StoneResource {
  amount: number;
  sourceRockId: string;
  dressed: boolean;
  extractedTick: number;
}

export interface StoneStorage {
  hubId: string;
  stone: number; // mirror synced to hub.stores.stone
  capacity: number;
  totalDeposited: number;
  totalConsumed: number;
  lastDepositTick: number;
}

export interface ResourceTransferTask {
  id: string;
  hubId: string;
  material: 'grain' | 'timber' | 'stone';
  amount: number;
  fromPos: Vec2;
  toPos: Vec2;
  carrierNpcId?: string;
  lotId?: string;
  sourceEntityId: string;
  currentPos: Vec2;
  speed: number;
  progress: number; // 0..1
  status: 'pending' | 'in_transit' | 'delivered' | 'lost';
  createdTick: number;
  deliveredTick?: number;
  travelTicks: number;
}

export interface PhysicalEconomyTelemetry {
  nonPhysicalResourceGranted: number; // TARGET: strictly 0!
  legacyFaucetBlockedCount: number;
  grainProduced: number;
  grainHarvested: number;
  grainDelivered: number;
  timberExtracted: number;
  timberDelivered: number;
  stoneExtracted: number;
  stoneDelivered: number;
  treesFelled: number;
  treesRegrown: number;
  rocksDepleted: number;
  quarriesOpened: number;
  quarriesAbandoned: number;
  fieldsCreated: number;
  fieldsCleared: number;
  plotsSown: number;
  plotsHarvested: number;
  tasksCreated: number;
  tasksCompleted: number;
  tasksFailed: number;
  totalDeliveryTicks: number;
  deliveryCount: number;
  busyNpcCount: number;
  idleNpcCount: number;
  idleReasons: Record<string, number>;
  avgNearestResourceDist: number;
  lastStepMs: number;
}

export interface PhysicalEconomyState {
  initialized: boolean;
  activeMapHalf: number;
  resourceRichness: number;
  biomeDiversity: number;
  resourceDistribution: ResourceDistributionMode;
  fields: Field[];
  farmTasks: FarmWorkTask[];
  harvestTasks: HarvestTask[];
  agriStorages: Record<string, AgriculturalStorage>;
  forestPatches: ForestPatch[];
  trees: TreeEntity[];
  treeTasks: TreeHarvestTask[];
  timberStorages: Record<string, TimberStorage>;
  stoneDeposits: StoneDeposit[];
  rocks: RockEntity[];
  quarries: Quarry[];
  stoneTasks: StoneHarvestTask[];
  stoneStorages: Record<string, StoneStorage>;
  transfers: ResourceTransferTask[];
  discoveredByHub: Record<string, string[]>; // hubId -> list of patch/deposit/field IDs known locally
  telemetry: PhysicalEconomyTelemetry;
  lastStepTick: number;
}

// === Integrated Physiology, Combat, Social Network, Reputation/Pride & Dialogue Floor ===

export type BodyPosture = 'standing' | 'staggered' | 'prone' | 'trying_to_rise' | 'incapacitated';
export type ConsciousnessState = 'alert' | 'dazed' | 'semiconscious' | 'unconscious';
export type WeaknessTier = 'normal' | 'weakened' | 'critical' | 'collapsed';
export type BodyHitZone = 'head' | 'torso' | 'arm_l' | 'arm_r' | 'leg_l' | 'leg_r';

export interface BodyPhysiologyState {
  bloodVolume: number; // 0..1 (independent blood pool, open to future mechanics)
  bleedRate: number; // 0..1 (active loss per sec before clotting/bandaging)
  balance: number; // 0..1 (knocked down when <= 0.18)
  posture: BodyPosture;
  consciousness: ConsciousnessState;
  weaknessTier: WeaknessTier;
  fallCount: number;
  lastFallTick: number;
  lastFallCause?: string;
  riseAttempts: number;
  lastRiseAttemptTick: number;
  bandagedTick: number;
  bandageQuality: number; // 0..1
  bandagingProgress: number; // 0..1
  bandagingTargetId?: string;
  droppedWeaponId?: string;
  lastStrikeTick: number;
  lastStrikeDir?: Vec2;
  lastStrikeHitZone?: BodyHitZone;
  lastAttackerId?: string;
  combatShock: number; // 0..1
  naturalRegenRatePerSec: number;
  physicalLimits: string[];
}

export interface CombatIncidentRecord {
  id: string;
  tick: number;
  attackerId: string;
  attackerName: string;
  defenderId: string;
  defenderName: string;
  direction: Vec2;
  reach: number;
  hit: boolean;
  missReason?: string;
  incidentalBystanderId?: string;
  incidentalBystanderName?: string;
  damage: number;
  armorMitigated: number;
  bleedAdded: number;
  balanceDelta: number;
  causedFall: boolean;
  defenderWasProne: boolean;
  attackerCountOnTarget: number;
  hitZone: BodyHitZone;
  violenceIntent: 'stop_threat' | 'inflict_pain' | 'wound' | 'kill';
  weaponUsed: string;
}

export type SocialInteractionEventKind =
  | 'introduced'
  | 'helped'
  | 'betrayed'
  | 'deceived'
  | 'defended'
  | 'beat'
  | 'saved'
  | 'refused'
  | 'praised_or_slandered'
  | 'found_person'
  | 'brokered'
  | 'spread_info'
  | 'intervened_conflict'
  | 'interrupted_speech'
  | 'yielded_floor'
  | 'bandaged';

export interface SocialInteractionMemoryEntry {
  id: string;
  tick: number;
  kind: SocialInteractionEventKind;
  actorId: string;
  targetId?: string;
  thirdPartyId?: string;
  valence: number; // -1..1
  confidence: number; // 0..1
  sourceId: string; // 'self' if directly perceived
  summaryRu: string;
}

export interface KnownSocialLink {
  subjectAId: string;
  subjectBId: string;
  believedRelation: 'friend' | 'ally' | 'enemy' | 'acquaintance' | 'broker' | 'unknown';
  confidence: number; // 0..1
  sourceId: string;
  tick: number;
  isFalseBelief?: boolean;
}

export interface SocialIntroductionRecord {
  id: string;
  tick: number;
  introducerId: string;
  introducerName: string;
  personAId: string;
  personAName: string;
  personBId: string;
  personBName: string;
  motive: 'help' | 'friendship' | 'trade' | 'alliance' | 'influence' | 'manipulation';
  framing: 'honest' | 'flattering' | 'hostile' | 'fabricated';
  trustShiftA: number;
  trustShiftB: number;
  summaryRu: string;
}

export interface BrokerageProfile {
  npcId: string;
  npcName: string;
  introductionsMade: number;
  infoRelayed: number;
  distinctGroupBridges: number;
  bridgeScore: number; // 0..1+
  informalInfluence: number; // 0..1+
  credibilityPenalty: number; // 0..1
  active: boolean;
  lastActivityTick: number;
}

export interface AchievementStoryRecord {
  id: string;
  tick: number;
  tellerId: string;
  tellerName: string;
  heroId: string;
  heroName: string;
  titleRu: string;
  isSelf: boolean;
  isObjectiveTruth: boolean;
  associationClaim?: string;
  boastLevel: number; // 0..1
  listenerReactions: Array<{
    listenerId: string;
    listenerName: string;
    believed: boolean;
    prideDelta: number;
    envyDelta: number;
    respectHeroDelta: number;
    respectTellerDelta: number;
    bragIrritation: number;
    relationDelta: number;
    reasonRu: string;
  }>;
}

export interface DialogueFloorChannel {
  id: string;
  location: Vec2;
  activeSpeakerId: string;
  activeSpeakerName: string;
  startedTick: number;
  lastActivityTick: number;
  requesters: Array<{ npcId: string; npcName: string; tick: number }>;
  listeners: string[];
  refusedListeners: string[];
  interruptedByIds: string[];
  isGroupAddress: boolean;
}

export interface DialogueFloorEvent {
  tick: number;
  kind:
    | 'request_floor'
    | 'claim_floor'
    | 'hold_floor'
    | 'yield_floor'
    | 'interrupt'
    | 'request_listening'
    | 'demand_silence'
    | 'invite_response'
    | 'invite_turn'
    | 'refuse_to_listen'
    | 'acknowledge_listening'
    | 'address_group'
    | 'address_person';
  speakerId: string;
  speakerName: string;
  targetId?: string;
  heardCount: number;
  understoodCount: number;
  interruptedSpeakerId?: string;
  summaryRu: string;
}

export interface IntegratedBehaviorState {
  combatIncidents: CombatIncidentRecord[];
  introductions: SocialIntroductionRecord[];
  brokerageByNpc: Record<string, BrokerageProfile>;
  achievementStories: AchievementStoryRecord[];
  socialMemoryByNpc: Record<string, SocialInteractionMemoryEntry[]>;
  knownLinksByNpc: Record<string, KnownSocialLink[]>;
  dialogueChannels: DialogueFloorChannel[];
  dialogueEvents: DialogueFloorEvent[];
  telemetry: {
    fallsTotal: number;
    unconsciousTotal: number;
    riseAttemptsTotal: number;
    riseSuccessTotal: number;
    bandagesCompleted: number;
    directionalStrikesTotal: number;
    directionalMissesTotal: number;
    incidentalHitsTotal: number;
    proneStrikesTotal: number;
    multiAttackerSuppressions: number;
    collisionSeparations: number;
    weaponSearchesStarted: number;
    intentRevisionsTotal: number;
    introductionsTotal: number;
    achievementsShared: number;
    boastBacklashes: number;
    truthWorsenedRelations: number;
    lieTemporarilyImproved: number;
    floorInterruptions: number;
    floorYields: number;
    groupAddresses: number;
    refusalsToListen: number;
    postCombatHealerSearches: number;
    postCombatRevengeIntents: number;
    witnessDivergences: number;
  };
}





