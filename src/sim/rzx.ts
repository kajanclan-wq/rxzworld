/**
 * RZX Cognitive Architecture — pure, engine-independent runtime.
 * MetaSyntax -> ResonantToken -> FeedbackLoop.
 * Zero external LLM dependency.
 */

import {
  RESONANT_TOKEN_GLOSS,
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type DialecticFieldState,
  type DialecticModifier,
  type DialecticNodeState,
  type ExecutionPlan,
  type FeedbackAttribution,
  type FeedbackRecord,
  type HemisphericSynthesis,
  type IntentProposal,
  type LeftChannelPacket,
  type MemoryTrace,
  type MetaSyntaxNode,
  type NpcSensoryProfile,
  type ResonantTokenId,
  type ResonantTokenState,
  type RightChannelPacket,
  type RzxCognitiveComponent,
  type RzxDecisionTrace,
  type RzxMode,
  type RzxOperator,
  type RzxState,
  type RzxSubsystemTiming,
  type SharedIntent,
  type SpatialPercept,
  type Subject,
  type Vec2,
} from './types';

import type { CoEvolutionProfileConfig } from './rzxCoEvolution';

export interface RzxCoreAblationOptions {
  mirrorEnabled?: boolean;
  dialecticsEnabled?: boolean;
  pfcEnabled?: boolean;
  memesEnabled?: boolean;
  metaSyntaxEnabled?: boolean;
  leftChannelEnabled?: boolean;
  rightChannelEnabled?: boolean;
  synthesisEnabled?: boolean;
  limbicEnabled?: boolean;
  tokensEnabled?: boolean;
  operatorsEnabled?: boolean;
  modesEnabled?: boolean;
  disabledOperator?: RzxOperator | null;
  coEvolution?: CoEvolutionProfileConfig;
  ageCognitive?: {
    stimulusSensitivity: number;
    beliefStability: number;
    learningPlasticity: number;
  };
  hesolEnabled?: boolean;
  ucolNonverbalEnabled?: boolean;
}

export const TOKEN_DEFAULT_POLARITY: Record<ResonantTokenId, number> = {
  'αορατη-πυκνωση-επικοινωνιας': 0.35, // latent social density
  'προλεκτικη-κοινοτητα-υφης': 0.58, // preverbal shared warmth/trust
  'ελασματικη-συνυφανση-καθρεπτισμου': 0.25, // reflective social mirroring
  'ενσυναισθητικη-ασαφεια-ενεργοποιησης': -0.45, // empathetic ambiguity / alert tension
  'εντροπικη-πληροφορικοτητα-καθρεπτισμου': -0.22, // rumor entropy / epistemic noise
  'ανασταλτικη-συνενοηση': -0.62, // inhibitory restraint / silence
  'πολυεστιακη-ημιφωτιση': 0.1, // multifocal observation / twilight watch
  'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.78, // cooperative resonance
};

export const MODE_EFFECT_DESCRIPTION: Record<RzxMode, string> = {
  'perceptive-dialectics': 'расширяет окно внимания и снижает порог наблюдения/поиска',
  'quantum-resonance': 'усиливает конструктивный резонанс совместимой пары и эхо-перенос',
  'nonverbal-reflection': 'повышает вес телесного присутствия и оценки Mirror вместо речи',
  translogical: 'снимает взаимное подавление противоположных полярностей при конфликте',
  'polyphonic-state': 'усиливает социальный резонанс и многостороннюю координацию',
  'meta-token-overlap': 'усиливает перекрёстное связывание токенов и усвоение мемов',
  'entangled-silence': 'поднимает торможение PFC и подавляет необязательную речь',
};

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));
const smoothDecay = (distance: number, radius: number, exponent = 2.0): number =>
  distance <= 0 ? 1 : 1 / (1 + Math.pow(distance / Math.max(0.5, radius), exponent));

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

export interface RzxStimulus {
  tick: number;
  energy: number;
  hydration: number;
  fatigue: number;
  warmth: number;
  localGrain: number;
  localTimber: number;
  localStone: number;
  localWater?: number;
  localTools?: number;
  workshopLevel?: number;
  beaconFuelLow?: boolean;
  wornRoadNearby?: boolean;
  fairOpenNearby?: boolean;
  pilotingTransport?: boolean;
  migrating?: boolean;
  isEnvoy?: boolean;
  hasTimberRate?: boolean;
  hasStoneRate?: boolean;
  hasWaterRate?: boolean;
  nearbySubjectCount: number;
  nearestOtherId?: string;
  nearestOtherDist: number;
  nearestOtherTrust: number;
  nearestOtherWariness: number;
  nearestOtherSpeaking: boolean;
  beaconNearbyLit: boolean;
  visibility: number; // 0..1 (affected by mist and night)
  noiseLevel: number; // 0..1
  inCrisis: boolean;
  pendingMandateText?: string;
  pendingMandateKind?: 'gather' | 'deliver' | 'scout' | 'build' | 'beacon' | 'report' | 'expedition';
  pendingMandateTrust?: number;
  memories: MemoryTrace[];
  homeDist: number;
  targetHubPos: Vec2;
  targetHubId: string;
  activeMemes?: string[];
  perceivedEvents?: string[];
  nearestOtherHostility?: number;
  nearestOtherStrengthRatio?: number;
  /** Optional bounded shifts from Predictive Cognition counterfactual branches (never bypasses PFC!). */
  predictionAdjustments?: Partial<Record<SharedIntent['actionKind'], number>>;
  predictionSummary?: string;
  /** Enriched observable perception & social-norm context for Left & Right channels (zero telepathy). */
  integrity?: number; // 0..1 physical body health
  packLoadRatio?: number; // 0..1 carried cargo load ratio
  nearestOtherApproaching?: boolean; // purely kinematic closing velocity
  nearestOtherArmed?: boolean; // purely observable equipped weapon
  nearestOtherResentment?: number; // 0..1 from subject's own relations
  activeDecreeCount?: number;
  decreeCompliancePressure?: number; // 0..1 from subject's own decreeKnowledge
  beliefContradiction?: number; // 0..1 from subject's own beliefs/rumors
  /** Continuous 4-component spatially-weighted perception & multi-object competition */
  sensoryProfile?: NpcSensoryProfile;
  spatialPercepts?: SpatialPercept[];
  dominantPercept?: SpatialPercept;
  dominantThreatPercept?: SpatialPercept;
  dominantOpportunityPercept?: SpatialPercept;
  dominantSocialPercept?: SpatialPercept;
  retreatingAllyPercept?: SpatialPercept;
  spatialSocialDensity?: number; // 0..1 continuous spatially-weighted presence of others
  spatialProximityResonance?: number; // 0..1 continuous proximity resonance for Mirror/empathy
  spatialPerceptualAmbiguity?: number; // 0..1 strong-but-low-confidence perceptual tension
  fairAttraction?: number; // 0..1 continuous fair pull
  beaconPresence?: number; // 0..1 continuous lit beacon visibility/warmth
  /** Strictly observable external nonverbal cues of salient other (NEVER masked internal feeling!) */
  nearestOtherDisplayedEmotion?: string;
  nearestOtherDisplayedValence?: number;
  nearestOtherDisplayedTension?: number;
  nearestOtherDisplayedPosture?: string;
  nearestOtherDisplayedGesture?: string;
}

export interface ActionConceptEntry {
  id: string;
  label: string;
  words: string[];
  gloss: string;
}

/**
 * Grounded linguistic concepts pairing every simulated physical action with
 * domain Russian vocabulary that subjects perceive, speak, and transmit as rumors.
 */
export const ACTION_CONCEPT_LEXICON: Record<SharedIntent['actionKind'], ActionConceptEntry> = {
  forage: { id: 'жатвенный-сбор', label: 'жатвенный сбор', words: ['зерно', 'колос', 'мешок'], gloss: 'добыча хлеба руками' },
  'fell-timber': { id: 'лесоповал', label: 'лесоповал', words: ['лес', 'топор', 'поленья'], gloss: 'заготовка брёвен и дров' },
  'quarry-stone': { id: 'камнеломня', label: 'камнеломня', words: ['камень', 'кирка', 'кладка'], gloss: 'добыча строительного камня' },
  'draw-water': { id: 'водопой', label: 'водопой', words: ['колодец', 'бадья', 'ключ'], gloss: 'подъём воды в закрома' },
  'craft-tools': { id: 'ремесло', label: 'ремесло', words: ['кузня', 'горн', 'орудие'], gloss: 'ковка рабочих орудий из леса и камня' },
  'tend-beacon': { id: 'смотритель-огня', label: 'смотритель огня', words: ['маяк', 'пламя', 'смольё'], gloss: 'поддержание живого сигнального костра' },
  'repair-road': { id: 'починка-тракта', label: 'починка тракта', words: ['колея', 'гать', 'завал'], gloss: 'выравнивание и расчистка пути' },
  'escort-envoy': { id: 'посольство', label: 'посольство', words: ['дар', 'посол', 'перемирие'], gloss: 'личная доставка мирного дара' },
  'pilot-transport': { id: 'извоз', label: 'извоз', words: ['обоз', 'возница', 'баржа'], gloss: 'управление телегой или речным судном' },
  'trade-fair': { id: 'торг', label: 'торг', words: ['ярмарка', 'ряд', 'сделка'], gloss: 'живой обмен товарами и вестями' },
  migrate: { id: 'переселение', label: 'переселение', words: ['переход', 'новый-дом', 'доля'], gloss: 'пеший уход в более сытый кров' },
  haul: { id: 'переноска', label: 'переноска', words: ['вьюк', 'груз', 'тропа'], gloss: 'доставка припасов между узлами' },
  build: { id: 'стройка', label: 'стройка', words: ['настил', 'балка', 'кров'], gloss: 'укрепление стен и навесов' },
  observe: { id: 'дозор', label: 'дозор', words: ['гребень', 'дым', 'след'], gloss: 'наблюдение за дорогой и горизонтом' },
  converse: { id: 'совет', label: 'совет', words: ['молва', 'договор', 'голос'], gloss: 'обмен вестями и сверка доверия' },
  deliver: { id: 'гонец', label: 'гонец', words: ['весть', 'грамота', 'путь'], gloss: 'личная передача поручения' },
  rest: { id: 'передышка', label: 'передышка', words: ['очаг', 'дыхание', 'пауза'], gloss: 'восстановление сил у стены' },
  patrol: { id: 'обход', label: 'обход', words: ['ворота', 'рубеж', 'стража'], gloss: 'охрана подходов и границ' },
  'seek-shelter': { id: 'укрытие', label: 'укрытие', words: ['крыша', 'тепло', 'сырость'], gloss: 'уход от холода и непогоды' },
  withdraw: { id: 'отход', label: 'отход', words: ['тень', 'риск', 'бережение'], gloss: 'сдержанное ожидание вне схватки' },
};

export interface RzxCycleResult {
  state: RzxState;
  utterance: string | null;
  decisionSummary: string;
  appliedOperators: RzxOperator[];
  dominantToken: ResonantTokenId;
}

function deterministicNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// === DialecticField Core Implementation (6 explicit, non-destructive operations) ===

export function createInitialDialecticField(
  tokens: Record<ResonantTokenId, ResonantTokenState>,
  tick = 0,
): DialecticFieldState {
  const nodes = {} as Record<ResonantTokenId, DialecticNodeState>;
  for (const id of RESONANT_TOKEN_IDS) {
    const t = tokens[id];
    const pol = t.polarity ?? TOKEN_DEFAULT_POLARITY[id];
    nodes[id] = {
      id,
      form: t.form ?? id,
      meaning: t.meaning ?? RESONANT_TOKEN_GLOSS[id],
      polarity: pol,
      activation: t.activation,
      resonanceLevel: t.activation,
      salience: t.activation,
      active: t.activation >= 0.25,
      suppressed: false,
      attentionDisplaced: false,
      blockedUntilTick: 0,
      source: t.source ?? 'init',
      ageTicks: 0,
      lastActivatedTick: tick,
      decayRate: 0.08,
      echoCharge: 0,
      interactions: [],
    };
  }
  return {
    nodes,
    modifiers: [],
    coherence: 0.5,
    conflictEnergy: 0.15,
    dominantTokenId: RESONANT_TOKEN_IDS[0],
    secondaryTokenId: RESONANT_TOKEN_IDS[1],
    dominantSynthesis: `${RESONANT_TOKEN_GLOSS[RESONANT_TOKEN_IDS[0]].split(' ')[0]} · ${RESONANT_TOKEN_GLOSS[RESONANT_TOKEN_IDS[1]].split(' ')[0]}`,
    tensionPairs: [],
    suppressedIds: [],
    collapsedIds: [],
    echoIds: [],
    lastComputedTick: tick,
    lastOperatorsApplied: [],
  };
}

/** DialecticField op 1: introduce or refresh a token node with explicit semantics & polarity. */
export function introduceToken(
  field: DialecticFieldState,
  id: ResonantTokenId,
  opts: { activation: number; polarity?: number; source: string; tick: number; meaning?: string },
): DialecticNodeState {
  const prev = field.nodes[id];
  const node: DialecticNodeState = {
    id,
    form: id,
    meaning: opts.meaning ?? prev?.meaning ?? RESONANT_TOKEN_GLOSS[id],
    polarity: clamp11(opts.polarity ?? prev?.polarity ?? TOKEN_DEFAULT_POLARITY[id]),
    activation: clamp01(opts.activation),
    resonanceLevel: clamp01(Math.max(opts.activation, (prev?.echoCharge ?? 0) * 0.5)),
    salience: clamp01(opts.activation * 0.8 + Math.abs(opts.polarity ?? TOKEN_DEFAULT_POLARITY[id]) * 0.2),
    active: opts.activation >= 0.22,
    suppressed: false,
    suppressionReason: undefined,
    attentionDisplaced: false,
    blockedUntilTick: prev?.blockedUntilTick ?? 0,
    source: opts.source,
    ageTicks: prev ? Math.max(0, opts.tick - prev.lastActivatedTick) : 0,
    lastActivatedTick: opts.tick,
    decayRate: prev?.decayRate ?? 0.08,
    echoCharge: prev?.echoCharge ?? 0,
    interactions: [],
  };
  field.nodes[id] = node;
  return node;
}

/** DialecticField op 2: attach a contextual/memory/meme/mirror modifier without mutating raw memory. */
export function addModifier(
  field: DialecticFieldState,
  modifier: DialecticModifier,
): void {
  field.modifiers = field.modifiers.filter((m) => m.id !== modifier.id && m.expiresTick >= modifier.expiresTick - 240);
  field.modifiers.push(modifier);
  if (field.modifiers.length > 36) {
    field.modifiers.splice(0, field.modifiers.length - 36);
  }
}

/** DialecticField op 3: constructively amplify a compatible cluster of tokens. */
export function amplify(
  field: DialecticFieldState,
  tokenIds: ResonantTokenId[],
  factor: number,
  source: string,
): number {
  let totalDelta = 0;
  for (const id of tokenIds) {
    const node = field.nodes[id];
    if (!node || node.suppressed) continue;
    const before = node.resonanceLevel;
    node.resonanceLevel = clamp01(node.resonanceLevel * (1 + Math.max(0, factor)));
    node.activation = clamp01(Math.max(node.activation, node.resonanceLevel * 0.92));
    node.source = `${node.source}+amp:${source}`;
    totalDelta += node.resonanceLevel - before;
  }
  return totalDelta;
}

/**
 * DialecticField op 4: non-destructive attentional collapse.
 * Explicitly distinguishes attentional displacement / transient suppression from
 * forgetting or memory deletion — memories remain untouched!
 */
export function collapse(
  field: DialecticFieldState,
  threshold: number,
  maxActive: number,
  tick: number,
  reason: string,
): ResonantTokenId[] {
  const ordered = RESONANT_TOKEN_IDS.map((id) => field.nodes[id]).sort((a, b) => b.resonanceLevel - a.resonanceLevel);
  const collapsed: ResonantTokenId[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const node = ordered[i];
    const overCap = i >= maxActive;
    const belowFloor = node.resonanceLevel < threshold && i >= 2;
    if (overCap || belowFloor) {
      node.attentionDisplaced = true;
      node.suppressed = true;
      node.active = false;
      node.suppressionReason = reason;
      node.blockedUntilTick = Math.max(node.blockedUntilTick, tick + 1);
      // Preserve latent energy as faint echo instead of deleting!
      node.echoCharge = Math.max(node.echoCharge, node.resonanceLevel * 0.38);
      collapsed.push(node.id);
    } else {
      node.attentionDisplaced = false;
      node.suppressed = false;
      node.active = true;
    }
  }
  field.collapsedIds = collapsed;
  return collapsed;
}

/** DialecticField op 5: propagate decaying temporal reverberation into subsequent cycles. */
export function echo(
  field: DialecticFieldState,
  tokenIds: ResonantTokenId[],
  strength: number,
  tick: number,
  source: string,
): ResonantTokenId[] {
  const echoed: ResonantTokenId[] = [];
  for (const id of tokenIds) {
    const node = field.nodes[id];
    if (!node) continue;
    const nextEcho = clamp01(node.echoCharge * 0.55 + Math.max(0, strength) * 0.45);
    node.echoCharge = nextEcho;
    if (nextEcho >= 0.08) {
      echoed.push(id);
      addModifier(field, {
        id: `echo-${id}-${tick}`,
        targetId: id,
        kind: 'echo',
        magnitude: nextEcho * 0.25,
        polarityShift: 0,
        source,
        expiresTick: tick + 4,
      });
    }
  }
  field.echoIds = echoed;
  return echoed;
}

/**
 * DialecticField op 6: compute full pairwise resonance, mutual inhibition,
 * contradiction tension, coherence, and emergent synthesis label.
 */
export function computeResonanceField(
  field: DialecticFieldState,
  mode: RzxMode,
  tick: number,
  enabled = true,
  coEvolution?: CoEvolutionProfileConfig,
): DialecticFieldState {
  if (!enabled) {
    const ranked = RESONANT_TOKEN_IDS.map((id) => field.nodes[id]).sort((a, b) => b.activation - a.activation);
    field.dominantTokenId = ranked[0].id;
    field.secondaryTokenId = ranked[1].id;
    field.coherence = 0.5;
    field.conflictEnergy = 0;
    field.tensionPairs = [];
    field.suppressedIds = [];
    field.collapsedIds = [];
    field.echoIds = [];
    field.dominantSynthesis = 'dialectics-disabled';
    field.lastComputedTick = tick;
    return field;
  }

  // Prune expired modifiers cleanly
  field.modifiers = field.modifiers.filter((m) => m.expiresTick >= tick);

  // Start from raw activation + lingering echo + active modifiers
  for (const id of RESONANT_TOKEN_IDS) {
    const node = field.nodes[id];
    let eff = node.activation + node.echoCharge * 0.22;
    let pol = TOKEN_DEFAULT_POLARITY[id];
    node.interactions = [];
    node.suppressed = node.blockedUntilTick > tick;
    for (const m of field.modifiers) {
      if (m.targetId !== id) continue;
      if (m.kind === 'amplify') eff += m.magnitude;
      else if (m.kind === 'suppress') eff -= m.magnitude;
      else if (m.kind === 'bias') eff += m.magnitude * 0.5;
      else if (m.kind === 'context') eff += m.magnitude * 0.35;
      else if (m.kind === 'echo') eff += m.magnitude * 0.4;
      pol += m.polarityShift;
    }
    node.polarity = clamp11(pol);
    node.resonanceLevel = clamp01(eff);
    // Gentle echo decay each computation
    node.echoCharge = Math.max(0, node.echoCharge * (mode === 'quantum-resonance' ? 0.72 : 0.52));
  }

  // Pairwise coupling: same polarity resonates; opposite polarity creates tension/inhibition
  const translogical = mode === 'translogical';
  const overlapBoost = mode === 'meta-token-overlap' ? 1.35 : 1.0;
  const polyBoost = mode === 'polyphonic-state' ? 1.28 : 1.0;
  const deltas: Record<ResonantTokenId, number> = {} as Record<ResonantTokenId, number>;
  for (const id of RESONANT_TOKEN_IDS) deltas[id] = 0;

  let harmonySum = 0;
  let tensionSum = 0;
  let pairCount = 0;
  const tensions: Array<{ a: ResonantTokenId; b: ResonantTokenId; tension: number; reason: string }> = [];

  for (let i = 0; i < RESONANT_TOKEN_IDS.length; i++) {
    const idA = RESONANT_TOKEN_IDS[i];
    const a = field.nodes[idA];
    for (let j = i + 1; j < RESONANT_TOKEN_IDS.length; j++) {
      const idB = RESONANT_TOKEN_IDS[j];
      const b = field.nodes[idB];
      const polProd = a.polarity * b.polarity;
      const coAct = a.resonanceLevel * b.resonanceLevel;
      pairCount += 1;

      if (polProd >= 0) {
        const satFactor = coEvolution?.homeostaticDialecticField
          ? Math.max(0.18, 1 - Math.max(a.resonanceLevel, b.resonanceLevel) * coEvolution.positiveRunawayDamping)
          : 1.0;
        const res = coAct * (0.08 + polProd * 0.14) * overlapBoost * (a.polarity > 0 ? polyBoost : 1) * satFactor;
        deltas[idA] += res * 0.5;
        deltas[idB] += res * 0.5;
        harmonySum += res;
        if (res >= 0.04) {
          a.interactions.push({ peerId: idB, kind: 'resonate', strength: Number(res.toFixed(3)) });
          b.interactions.push({ peerId: idA, kind: 'resonate', strength: Number(res.toFixed(3)) });
        }
      } else {
        const tension = coAct * Math.abs(polProd);
        // Translogical mode explicitly holds opposing polarities simultaneously instead of erasing them
        const inhibitScale = translogical ? 0.05 : 0.16;
        const inhib = tension * inhibitScale;
        if (a.resonanceLevel >= b.resonanceLevel) {
          deltas[idB] -= inhib;
          deltas[idA] -= inhib * 0.35;
        } else {
          deltas[idA] -= inhib;
          deltas[idB] -= inhib * 0.35;
        }
        tensionSum += tension;
        if (tension >= 0.11) {
          const reason = `${RESONANT_TOKEN_GLOSS[idA].split(' ')[0]} ↔ ${RESONANT_TOKEN_GLOSS[idB].split(' ')[0]}`;
          tensions.push({ a: idA, b: idB, tension: Number(tension.toFixed(3)), reason });
          a.interactions.push({ peerId: idB, kind: 'compete', strength: Number(tension.toFixed(3)) });
          b.interactions.push({ peerId: idA, kind: 'compete', strength: Number(tension.toFixed(3)) });
        }
      }
    }
  }

  for (const id of RESONANT_TOKEN_IDS) {
    const n = field.nodes[id];
    let nextRes = n.resonanceLevel + deltas[id];
    if (coEvolution?.homeostaticDialecticField) {
      // Gentle homeostatic pull prevents positive-cluster pinning at 1.00 while preserving real peaks
      if (nextRes > 0.72) nextRes -= (nextRes - 0.72) * 0.28;
      else if (nextRes < 0.24) nextRes += (0.24 - nextRes) * 0.16;
    }
    n.resonanceLevel = clamp01(nextRes);
    n.salience = clamp01(n.resonanceLevel * 0.78 + Math.abs(n.polarity) * 0.22);
    n.active = n.resonanceLevel >= 0.24 && !n.suppressed;
  }

  tensions.sort((x, y) => y.tension - x.tension);
  const ranked = RESONANT_TOKEN_IDS.map((id) => field.nodes[id]).sort((a, b) => b.resonanceLevel - a.resonanceLevel);
  const maxActive = mode === 'perceptive-dialectics' ? 6 : mode === 'polyphonic-state' ? 5 : mode === 'entangled-silence' ? 3 : 4;
  const collapseThresh = mode === 'entangled-silence' ? 0.34 : mode === 'perceptive-dialectics' ? 0.18 : 0.25;
  collapse(field, collapseThresh, maxActive, tick, `mode:${mode}`);

  const conflictGain = coEvolution?.homeostaticDialecticField ? coEvolution.conflictEnergyGain : 1.0;
  field.dominantTokenId = ranked[0].id;
  field.secondaryTokenId = ranked[1].id;
  field.coherence = clamp01(0.25 + (harmonySum / Math.max(1, pairCount)) * 4.5 - (tensionSum / Math.max(1, pairCount)) * 1.4);
  field.conflictEnergy = clamp01((tensionSum / Math.max(1, pairCount)) * 4.2 * conflictGain + (translogical ? 0.18 : 0));
  field.tensionPairs = tensions.slice(0, 4);
  field.suppressedIds = RESONANT_TOKEN_IDS.filter((id) => field.nodes[id].suppressed);
  field.dominantSynthesis = `${RESONANT_TOKEN_GLOSS[ranked[0].id].split(' ')[0]} + ${RESONANT_TOKEN_GLOSS[ranked[1].id].split(' ')[0]} (${mode})`;
  field.lastComputedTick = tick;
  return field;
}

/**
 * Initialize a distinct RZX cognitive state seeded per subject so individuals
 * interpret identical physical signals differently from tick 0.
 */
export function createInitialRzxState(seed: number, vocabStyle: RzxState['leftChannel']['vocabStyle']): RzxState {
  const tokens = {} as Record<ResonantTokenId, ResonantTokenState>;
  const contextPool: Record<ResonantTokenId, string[]> = {
    'αορατη-πυκνωση-επικοινωνιας': ['тишина', 'намек', 'дистанция', 'сеть'],
    'προλεκτικη-κοινοτητα-υφης': ['присутствие', 'ритм', 'очаг', 'совместность'],
    'ελασματικη-συνυφανση-καθρεπτισμου': ['зеркало', 'отражение', 'жест', 'догадка'],
    'ενσυναισθητικη-ασαφεια-ενεργοποιησης': ['сомнение', 'тревога', 'импульс', 'напряжение'],
    'εντροπικη-πληροφορικοτητα-καθρεπτισμου': ['слух', 'дрейф', 'помеха', 'догадка'],
    'ανασταλτικη-συνενοηση': ['сдержанность', 'пауза', 'торможение', 'долг'],
    'πολυεστιακη-ημιφωτιση': ['туман', 'сумерки', 'наблюдение', 'полутень'],
    'μεταδιαλεκτικος-συναισθητικος-συντονισμος': ['согласие', 'сотрудничество', 'общий шаг', 'резонанс'],
  };

  RESONANT_TOKEN_IDS.forEach((id, idx) => {
    const r = deterministicNoise(seed + idx * 17.3);
    const bias = (deterministicNoise(seed * 1.7 + idx * 31.1) - 0.5) * 0.42;
    tokens[id] = {
      id,
      activation: clamp01(0.22 + r * 0.55),
      bias,
      contextTags: contextPool[id],
      form: id,
      meaning: RESONANT_TOKEN_GLOSS[id],
      polarity: TOKEN_DEFAULT_POLARITY[id],
      active: r > 0.2,
      resonanceLevel: clamp01(0.22 + r * 0.55),
      source: 'init',
      lastActivatedTick: 0,
      decayRate: 0.08,
    };
  });

  const modeIdx = Math.floor(deterministicNoise(seed * 3.1) * RZX_MODES.length);
  const opA = RZX_OPERATORS[Math.floor(deterministicNoise(seed * 5.7) * RZX_OPERATORS.length)];
  const opB = RZX_OPERATORS[Math.floor(deterministicNoise(seed * 7.3) * RZX_OPERATORS.length)];

  const baseIntent: SharedIntent = {
    id: `init-${Math.round(seed)}`,
    goal: 'Осмотреться и оценить обстановку в долине',
    actionKind: 'observe',
    speechDraft: 'Погода держит туман над дорогой.',
    gesture: 'pause',
    channelAlignment: 0.78,
    confidence: 0.62,
    origin: 'autonomous',
  };

  const state: RzxState = {
    mode: RZX_MODES[modeIdx],
    activeOperators: opA === opB ? [opA] : [opA, opB],
    tokens,
    metaSyntax: buildMetaSyntaxGraph(tokens, 'observe', ['туман', 'дорога'], 0.2),
    limbic: {
      valence: (deterministicNoise(seed + 91) - 0.45) * 0.6,
      arousal: 0.35 + deterministicNoise(seed + 101) * 0.35,
      threat: 0.1 + deterministicNoise(seed + 111) * 0.2,
      opportunity: 0.3 + deterministicNoise(seed + 121) * 0.4,
    },
    prefrontal: {
      focus: 0.45 + deterministicNoise(seed + 131) * 0.4,
      inhibition: 0.35 + deterministicNoise(seed + 141) * 0.45,
      horizon: 0.3 + deterministicNoise(seed + 151) * 0.5,
      conflictLoad: 0.15,
    },
    leftChannel: {
      semanticCoherence: 0.6 + deterministicNoise(seed + 161) * 0.3,
      activeConcepts: ['дорога', 'зерно', 'очаг'],
      vocabStyle,
    },
    rightChannel: {
      spatialClarity: 0.65,
      affordanceScore: 0.55,
      motorReadiness: 0.7,
    },
    mirror: {},
    sharedIntent: baseIntent,
    lastFeedback: [],
    lastUtterance: 'Пока в долине тихо.',
    lastUtteranceTick: 0,
    attentionLoad: 0.28,
    voicePitch: 0.8 + deterministicNoise(seed + 211) * 0.42,
    voiceRate: 0.88 + deterministicNoise(seed + 221) * 0.24,
    dialecticField: createInitialDialecticField(tokens, 0),
    cardOutcomeMemory: {},
  };

  return state;
}

/**
 * Apply an RZX operator mathematically to the 8-dimensional token resonance vector.
 * Each operator has distinct, measurable spectral/structural effects.
 */
export function applyRzxOperator(
  vector: number[],
  op: RzxOperator,
  seed: number,
  tick: number,
): number[] {
  const n = vector.length;
  const out = vector.slice();
  const mean = out.reduce((a, b) => a + b, 0) / Math.max(1, n);

  switch (op) {
    case 'FRACTALIZE': {
      // Self-similar folding: mixes each token with neighbors at two scales
      for (let i = 0; i < n; i++) {
        out[i] = clamp01(out[i] * 0.5 + vector[(i + 1) % n] * 0.28 + vector[(i + 3) % n] * 0.22);
      }
      break;
    }
    case 'NOISE': {
      for (let i = 0; i < n; i++) {
        const delta = (deterministicNoise(seed + tick * 0.17 + i * 19.3) - 0.5) * 0.34;
        out[i] = clamp01(out[i] + delta);
      }
      break;
    }
    case 'RHYTHM': {
      const wave = Math.sin(tick * 0.18 + seed * 0.05);
      for (let i = 0; i < n; i++) {
        const phase = Math.sin(tick * 0.18 + i * 0.9 + seed * 0.02);
        out[i] = clamp01(out[i] * 0.78 + (0.5 + 0.3 * phase * (0.6 + 0.4 * wave)) * 0.22);
      }
      break;
    }
    case 'RESONATE': {
      // Amplifies peaks above mean, damps weak tails (constructive interference)
      for (let i = 0; i < n; i++) {
        const diff = out[i] - mean;
        out[i] = clamp01(out[i] + diff * 0.48);
      }
      break;
    }
    case 'GLITCH': {
      // Sudden sparse inversion/swap simulating perceptual dissonance
      const idxA = Math.floor(deterministicNoise(seed + tick * 0.31) * n);
      const idxB = (idxA + 3) % n;
      const tmp = out[idxA];
      out[idxA] = clamp01(1 - out[idxB] * 0.85);
      out[idxB] = clamp01(tmp * 0.9 + 0.08);
      break;
    }
    case 'DEPTH': {
      // Power sharpening emphasizing the dominant conceptual axis
      for (let i = 0; i < n; i++) {
        out[i] = clamp01(Math.pow(out[i], 1.35) * 1.08);
      }
      break;
    }
    case 'VOID': {
      // Inhibition / silence — drains overall activation toward quiet baseline
      for (let i = 0; i < n; i++) {
        out[i] = clamp01(out[i] * 0.62 + 0.04);
      }
      break;
    }
    case 'FLOW': {
      // Smooth advection forward around the token ring
      for (let i = 0; i < n; i++) {
        out[i] = clamp01(vector[i] * 0.6 + vector[(i + n - 1) % n] * 0.4);
      }
      break;
    }
    case 'SEED': {
      // Gentle boost to dormant tokens to spark exploration
      for (let i = 0; i < n; i++) {
        out[i] = out[i] < 0.35 ? clamp01(out[i] + 0.24) : clamp01(out[i] * 0.95);
      }
      break;
    }
    case 'MUTATE': {
      // Controlled structural mutation: shifts/swaps two adjacent resonant axes and perturbs the seam
      const pivot = Math.floor(deterministicNoise(seed * 1.37 + tick * 0.23) * n);
      const next = (pivot + 1) % n;
      const drift = (deterministicNoise(seed * 2.11 + tick * 0.41) - 0.5) * 0.28;
      const tmp = out[pivot];
      out[pivot] = clamp01(out[next] * 0.88 + 0.08 + drift);
      out[next] = clamp01(tmp * 0.88 + 0.08 - drift * 0.7);
      const far = (pivot + 4) % n;
      out[far] = clamp01(out[far] * 0.82 + mean * 0.18 + drift * 0.5);
      break;
    }
  }
  return out;
}

/**
 * Select the emergent cognitive mode from current physiological/social/token state.
 */
export function selectRzxMode(
  limbic: RzxState['limbic'],
  prefrontal: RzxState['prefrontal'],
  visibility: number,
  noiseLevel: number,
  nearbyCount: number,
  dominantToken: ResonantTokenId,
  prevMode: RzxMode,
): RzxMode {
  if (dominantToken === 'ανασταλτικη-συνενοηση' && limbic.arousal < 0.45) {
    return 'entangled-silence';
  }
  if (visibility < 0.48 || dominantToken === 'πολυεστιακη-ημιφωτιση') {
    return 'perceptive-dialectics';
  }
  if (prefrontal.conflictLoad > 0.58 || noiseLevel > 0.65) {
    return 'translogical';
  }
  if (nearbyCount >= 2 && dominantToken === 'μεταδιαλεκτικος-συναισθητικος-συντονισμος') {
    return 'polyphonic-state';
  }
  if (dominantToken === 'προλεκτικη-κοινοτητα-υφης' && prefrontal.focus < 0.55) {
    return 'nonverbal-reflection';
  }
  if (dominantToken === 'ελασματικη-συνυφανση-καθρεπτισμου' || dominantToken === 'εντροπικη-πληροφορικοτητα-καθρεπτισμου') {
    return 'meta-token-overlap';
  }
  if (limbic.opportunity > 0.62 && limbic.arousal > 0.55) {
    return 'quantum-resonance';
  }
  return prevMode;
}

/**
 * Build an interpretable MetaSyntax graph (overlapping, multi-layer, non-tree).
 * Retained for initialization & compatibility, while `evaluateActiveMetaSyntax`
 * executes BEFORE DialecticField and decision selection inside `stepRzxCognition`.
 */
export function buildMetaSyntaxGraph(
  tokens: Record<ResonantTokenId, ResonantTokenState>,
  actionKind: SharedIntent['actionKind'],
  concepts: string[],
  threat: number,
): MetaSyntaxNode[] {
  const sortedTokens = RESONANT_TOKEN_IDS.map((id) => tokens[id])
    .sort((a, b) => b.activation - a.activation)
    .slice(0, 3);

  const nodes: MetaSyntaxNode[] = [
    {
      id: 'p-env',
      label: threat > 0.5 ? 'угроза/дефицит' : 'контекст среды',
      layer: 'perception',
      weight: clamp01(0.45 + threat * 0.5),
      links: [sortedTokens[0].id, sortedTokens[1].id],
    },
    ...sortedTokens.map((t) => ({
      id: t.id,
      label: RESONANT_TOKEN_GLOSS[t.id].split(' ').slice(0, 2).join(' '),
      layer: 'token' as const,
      weight: t.activation,
      links: [
        'm-ctx',
        'intent-main',
        t.id === sortedTokens[0].id ? sortedTokens[2].id : 'd-core',
      ],
    })),
    {
      id: 'm-ctx',
      label: concepts[0] ? `память: ${concepts[0]}` : 'эпизод памяти',
      layer: 'memory',
      weight: clamp01(0.35 + sortedTokens[0].activation * 0.45),
      links: ['d-core', 'intent-main'],
    },
    {
      id: 'd-core',
      label: threat > 0.45 ? 'сохранение' : 'вовлечение',
      layer: 'drive',
      weight: clamp01(0.4 + Math.max(threat, sortedTokens[1].activation) * 0.5),
      links: ['intent-main'],
    },
    {
      id: 'intent-main',
      label: actionLabelRu(actionKind),
      layer: 'intent',
      weight: clamp01(0.5 + sortedTokens[0].activation * 0.42),
      links: [],
    },
  ];
  return nodes;
}

interface ActiveMetaSyntaxResult {
  nodes: MetaSyntaxNode[];
  coherence: number;
  contradiction: number;
  tokenModifiers: Array<{ targetId: ResonantTokenId; magnitude: number; polarityShift: number; source: string }>;
  actionBias: Partial<Record<SharedIntent['actionKind'], number>>;
}

/**
 * ACTIVE MetaSyntax: runs BEFORE DialecticField & Intent selection!
 * Connects Right-channel spatial/body perception, Left-channel semantic/norm/meme nodes,
 * retrieved memories, Limbic drives, and learned FeedbackLoop link weights into a live
 * structural graph that genuinely steers DialecticField resonance and action scoring.
 */
function evaluateActiveMetaSyntax(
  left: LeftChannelPacket,
  right: RightChannelPacket,
  limbic: RzxState['limbic'],
  tokens: Record<ResonantTokenId, ResonantTokenState>,
  retrievedMemories: MemoryTrace[],
  activatedMemes: string[],
  linkWeights: Record<string, number>,
  pendingProposals: IntentProposal[],
  enabled: boolean,
): ActiveMetaSyntaxResult {
  if (!enabled) {
    return {
      nodes: buildMetaSyntaxGraph(tokens, 'observe', left.activeConcepts, limbic.threat),
      coherence: 0.5,
      contradiction: 0,
      tokenModifiers: [],
      actionBias: {},
    };
  }

  const tokenModifiers: Array<{ targetId: ResonantTokenId; magnitude: number; polarityShift: number; source: string }> = [];
  const actionBias: Partial<Record<SharedIntent['actionKind'], number>> = {};
  const addBias = (act: SharedIntent['actionKind'], delta: number) => {
    actionBias[act] = (actionBias[act] ?? 0) + delta;
  };

  // Structural link 1: Right-channel spatial clarity & threat cue <-> Vigilance/Restraint tokens
  if (right.enabled) {
    if (right.spatialClarity < 0.52) {
      tokenModifiers.push({
        targetId: 'πολυεστιακη-ημιφωτιση',
        magnitude: (0.55 - right.spatialClarity) * 0.36,
        polarityShift: 0.04,
        source: 'metasyntax:right:low-clarity',
      });
      addBias('observe', (0.55 - right.spatialClarity) * 0.42);
    }
    if (right.spatialThreatCue > 0.32) {
      tokenModifiers.push({
        targetId: 'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
        magnitude: right.spatialThreatCue * 0.28,
        polarityShift: -0.08,
        source: 'metasyntax:right:kinematic-threat',
      });
      addBias('patrol', right.spatialThreatCue * 0.24);
      addBias('withdraw', right.spatialThreatCue * (1 - right.motorReadiness * 0.45) * 0.26);
    }
    if (right.bodyUrgency > 0.55) {
      tokenModifiers.push({
        targetId: 'ανασταλτικη-συνενοηση',
        magnitude: right.bodyUrgency * 0.24,
        polarityShift: -0.05,
        source: 'metasyntax:right:body-urgency',
      });
      addBias('rest', right.bodyUrgency * 0.28);
      addBias('seek-shelter', right.bodyUrgency * 0.16);
    }
  }

  // Structural link 2: Left-channel social valence, norm pressure & memes <-> Cooperative/Norm tokens
  if (left.enabled) {
    if (left.socialValence > 0.18) {
      tokenModifiers.push({
        targetId: 'μεταδιαλεκτικος-συναισθητικος-συντονισμος',
        magnitude: left.socialValence * 0.26,
        polarityShift: 0.07,
        source: 'metasyntax:left:social-valence',
      });
      addBias('converse', left.socialValence * 0.28);
      addBias('trade-fair', left.socialValence * 0.22);
    } else if (left.socialValence < -0.18) {
      tokenModifiers.push({
        targetId: 'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
        magnitude: Math.abs(left.socialValence) * 0.22,
        polarityShift: -0.07,
        source: 'metasyntax:left:social-friction',
      });
      addBias('converse', left.socialValence * 0.24);
      addBias('observe', Math.abs(left.socialValence) * 0.2);
    }
    if (left.normPressure > 0.35) {
      tokenModifiers.push({
        targetId: 'αορατη-πυκνωση-επικοινωνιας',
        magnitude: left.normPressure * 0.22,
        polarityShift: 0.05,
        source: 'metasyntax:left:norms',
      });
      addBias('patrol', left.normPressure * 0.18);
      addBias('deliver', left.normPressure * 0.16);
      addBias('build', left.normPressure * 0.14);
    }
    if (left.contradictionSignal > 0.3) {
      tokenModifiers.push({
        targetId: 'εντροπικη-πληροφορικοτητα-καθρεπτισμου',
        magnitude: left.contradictionSignal * 0.28,
        polarityShift: -0.06,
        source: 'metasyntax:left:contradiction',
      });
      addBias('observe', left.contradictionSignal * 0.32);
    }
  }

  // Structural link 3: Adaptive FeedbackLoop link weights directly shape candidate intent attraction!
  for (const [key, w] of Object.entries(linkWeights)) {
    if (!key.startsWith('act:') || Math.abs(w) < 0.02) continue;
    const act = key.slice(4) as SharedIntent['actionKind'];
    addBias(act, Math.max(-0.32, Math.min(0.32, w * 0.45)));
  }

  // Structural link 4: Cross-channel coherence vs contradiction
  const rightNegative = right.enabled ? clamp01(right.spatialThreatCue * 0.65 + right.bodyUrgency * 0.35) : 0.2;
  const leftPositive = left.enabled ? clamp01(0.5 + left.socialValence * 0.5) : 0.5;
  const crossChannelConflict =
    left.enabled && right.enabled
      ? clamp01(Math.abs(rightNegative - (1 - leftPositive)) * 0.8 + left.contradictionSignal * 0.45)
      : left.contradictionSignal * 0.4;

  const coherence = clamp01(
    0.38 +
      (left.enabled ? left.semanticCoherence * 0.26 : 0) +
      (right.enabled ? right.spatialClarity * 0.22 : 0) +
      Math.min(0.18, retrievedMemories.length * 0.03 + activatedMemes.length * 0.02) -
      crossChannelConflict * 0.38,
  );

  // Construct interpretable multi-layer MetaSyntax graph from live Left, Right, Memory, Meme, Drive & Proposal nodes
  const sortedTokens = RESONANT_TOKEN_IDS.map((id) => tokens[id])
    .sort((a, b) => b.activation - a.activation)
    .slice(0, 3);

  const topProposal = pendingProposals[0];
  const nodes: MetaSyntaxNode[] = [
    {
      id: 'p-right-spatial',
      label: `пространство (ясн=${right.spatialClarity.toFixed(2)}, мот=${right.motorReadiness.toFixed(2)})`,
      layer: 'perception',
      weight: clamp01(right.spatialClarity * 0.5 + right.spatialThreatCue * 0.5),
      links: [sortedTokens[0].id, 'd-core', 'intent-main'],
    },
    {
      id: 'p-left-semantic',
      label: left.activeConcepts.slice(0, 2).join(' · ') || 'смысловой фон',
      layer: 'perception',
      weight: clamp01(left.semanticCoherence * 0.7 + left.normPressure * 0.3),
      links: [sortedTokens[1].id, 'm-ctx', 'intent-main'],
    },
    ...sortedTokens.map((t) => ({
      id: t.id,
      label: RESONANT_TOKEN_GLOSS[t.id].split(' ').slice(0, 2).join(' '),
      layer: 'token' as const,
      weight: t.activation,
      links: ['m-ctx', 'intent-main', t.id === sortedTokens[0].id ? sortedTokens[2].id : 'd-core'],
    })),
    {
      id: 'm-ctx',
      label:
        retrievedMemories[0]
          ? `память[${retrievedMemories[0].channel}]: ${retrievedMemories[0].summary.slice(0, 26)}`
          : activatedMemes[0]
            ? `мем: ${activatedMemes[0]}`
            : 'эпизод памяти',
      layer: 'memory',
      weight: clamp01(0.32 + Math.min(0.5, retrievedMemories.length * 0.08) + left.contradictionSignal * 0.18),
      links: ['d-core', 'intent-main'],
    },
    {
      id: 'd-core',
      label: limbic.threat > 0.45 ? 'сохранение/настороженность' : 'вовлечение/действие',
      layer: 'drive',
      weight: clamp01(0.35 + Math.max(limbic.threat, limbic.opportunity) * 0.55),
      links: ['intent-main'],
    },
    {
      id: 'intent-main',
      label: topProposal ? `кандидат: ${actionLabelRu(topProposal.actionKind)}` : 'синтез намерения',
      layer: 'intent',
      weight: clamp01(coherence),
      links: [],
    },
  ];

  return {
    nodes,
    coherence,
    contradiction: crossChannelConflict,
    tokenModifiers,
    actionBias,
  };
}

export function actionLabelRu(action: SharedIntent['actionKind']): string {
  switch (action) {
    case 'forage':
      return 'сбор зерна';
    case 'fell-timber':
      return 'заготовка леса';
    case 'quarry-stone':
      return 'добыча камня';
    case 'draw-water':
      return 'подъём воды';
    case 'craft-tools':
      return 'ковка орудий';
    case 'tend-beacon':
      return 'уход за маяком';
    case 'repair-road':
      return 'починка тракта';
    case 'escort-envoy':
      return 'посольский дар';
    case 'pilot-transport':
      return 'ведение обоза';
    case 'trade-fair':
      return 'торг на ярмарке';
    case 'migrate':
      return 'переселение';
    case 'haul':
      return 'доставка груза';
    case 'build':
      return 'укрепление построек';
    case 'observe':
      return 'наблюдение';
    case 'converse':
      return 'обмен сведениями';
    case 'deliver':
      return 'передача вести';
    case 'rest':
      return 'отдых у очага';
    case 'patrol':
      return 'обход рубежа';
    case 'seek-shelter':
      return 'укрытие от холода';
    case 'withdraw':
      return 'отход и выжидание';
  }
}

/**
 * Synthesize procedural Russian speech directly from SharedIntent & cognitive context.
 * No external LLM calls. Each subject exhibits distinct vocabStyle and hesitation.
 */
export function produceUtterance(
  intent: SharedIntent,
  rzx: RzxState,
  stimulus: RzxStimulus,
  seed: number,
): string {
  const style = rzx.leftChannel.vocabStyle;
  const pick = (arr: string[]): string => {
    const idx = Math.floor(deterministicNoise(seed + stimulus.tick * 0.73 + arr.length * 3.1) * arr.length);
    return arr[idx % arr.length];
  };

  if (rzx.mode === 'entangled-silence' && stimulus.pendingMandateText === undefined && rzx.limbic.threat < 0.55) {
    return pick(['...', 'Лучше пока помолчу и послушаю дорогу.', 'Слова лишние, пока туман не сошёл.']);
  }

  const scarcityNote =
    stimulus.localGrain < 18
      ? pick(['зерно на исходе', 'в закромах пусто', 'запас хлеба тает'])
      : stimulus.energy < 0.35
        ? pick(['сил почти не осталось', 'ноги не держат', 'нужна передышка'])
        : null;

  const mistNote =
    stimulus.visibility < 0.5
      ? pick(['туман скрывает гребень', 'из долины едва виден маяк', 'в полутени дороги легко ошибиться'])
      : null;

  if (intent.origin === 'mandate' && stimulus.pendingMandateText) {
    if (intent.actionKind === 'withdraw' || intent.actionKind === 'rest') {
      return style === 'terse'
        ? `Не могу выполнить «${stimulus.pendingMandateText}». ${scarcityNote ?? 'Сил нет.'}`
        : `Передай в замок: с поручением «${stimulus.pendingMandateText}» придётся повременить — ${scarcityNote ?? 'обстановка неясная'}.`;
    }
    return style === 'metaphorical'
      ? `Слова дошли сквозь сырость. Попробую взяться за «${stimulus.pendingMandateText}», если дорога не подведёт.`
      : `Принял весть: «${stimulus.pendingMandateText}». Сделаю так, как позволяют силы и припасы.`;
  }

  const baseByAction: Record<SharedIntent['actionKind'], string[]> = {
    forage: [
      'Соберу зерно, пока сырость не побила колосья.',
      'Надо пополнить мешки у поля и вернуть к навесу.',
      'Запас сам не вырастет — иду к жатвенным рядам.',
    ],
    'fell-timber': [
      'Срублю сухие стволы на балки и дрова для маяка.',
      'Беру топор — без поленьев ни кров не починить, ни огонь не удержать.',
      'Вывезу пару брёвен из чащи к дровянику.',
    ],
    'quarry-stone': [
      'Пора наломать камня на кладку и наковальню.',
      'Без тёсаного камня стены осыплются к зиме.',
      'Иду в карьер за плотным плитняком.',
    ],
    'draw-water': [
      'Наберу бадью студёной воды из колодца — закрома сохнут.',
      'Пока ведро цело, принесу воды к двору.',
      'Пора пополнить бочки у навеса.',
    ],
    'craft-tools': [
      'Разожгу горн: из леса и камня выправлю новые орудия.',
      'Рукам нужен исправный инструмент — встаю к кузне.',
      'Перекую лом и топорище, чтобы труд шёл вдвое спорее.',
    ],
    'tend-beacon': [
      'Подкину смолья в маяк — без смотрителя огонь погаснет.',
      'Несу дрова на вышку, чтобы сигнал не оборвался в тумане.',
      'Проверю жар на гребне, пока ветер не залил поленья.',
    ],
    'repair-road': [
      'Подсыплю гать и уберу завал — иначе обозы встанут.',
      'Несу лес к разбитой колее, надо выровнять тракт.',
      'Без починки дороги соседи останутся без зерна.',
    ],
    'escort-envoy': [
      'Несу мирный дар в руках — слово посла крепче пустых слухов.',
      'Доставлю зерно и воду соседям, чтобы снять застарелое трение.',
      'Иду с посольским вьюком, пока вражда не вспыхнула в открытую.',
    ],
    'pilot-transport': [
      'Держу вожжи и смотрю за колеёй: без возницы телега мертва.',
      'Веду груз к пристани и слежу, чтобы мешки не сползли.',
      'Пока рука на руле, обоз дойдёт в целости.',
    ],
    'trade-fair': [
      'Загляну на меновой ряд: там и товар, и живые вести.',
      'Пора сговориться с соседями на лугу о честном обмене.',
      'Ярмарка сводит дороги — пойду поторговаться.',
    ],
    migrate: [
      'Здесь зерна не осталось — иду пешком искать новый кров.',
      'Собрал узел и выхожу к сытому поселению.',
      'Переход долгий, но сидеть у пустых закромов хуже.',
    ],
    haul: [
      'Груз тяжелее обычного, но вьюк должен дойти.',
      'Понесу припасы к воротам, пока тропа сухая.',
      'Надо переправить мешки туда, где их ждут.',
    ],
    build: [
      'Поправлю настил и леса — зима не спросит, готовы ли мы.',
      'Стоит укрепить балки у двора, дерево как раз под рукой.',
      'Пока камня хватает, подлатать кладку — верное дело.',
    ],
    observe: [
      'Приглядываю за дорогой: дым над заставой тянет на восток.',
      'С башни и с пригорка виднее, кто движется по тракту.',
      'Слушаю шаги и ветер — в долине снова что-то меняется.',
    ],
    converse: [
      'Расскажи, что видел у перекрёстка — вести нынче расходятся.',
      'Люди говорят разное про обоз. Лучше сверить вживую.',
      'Не всякий слух правдив, но в каждом есть след чьего-то страха.',
    ],
    deliver: [
      'Несу весть напрямую, пока она не исказилась в пути.',
      'Послание важное — не стоит оставлять его на словах у костра.',
      'Передам в руки, как только доберусь до цели.',
    ],
    rest: [
      'Переведу дух у стены, иначе до заката не дотяну.',
      'Сяду ненадолго — тело само требует паузы.',
      'Отдохну, пока руки не перестали слушаться.',
    ],
    patrol: [
      'Обойду ворота и межевые камни — спокойно, но глаз не свожу.',
      'Проверю подходы со стороны бастиона.',
      'Пока факел горит, пройду вдоль стен.',
    ],
    'seek-shelter': [
      'Холодает, надо ближе к очагу и стенам.',
      'Сырой ветер пробирает — пойду под крышу.',
      'Зайду к костру согреться и обсохнуть.',
    ],
    withdraw: [
      'Не нравится мне эта спешка — отступлю и посмотрю со стороны.',
      'Лучше поберечь себя и переждать суматоху.',
      'Не всякое дело стоит слепого риска.',
    ],
  };

  let line = pick(baseByAction[intent.actionKind]);
  if (scarcityNote && intent.actionKind !== 'rest') {
    line = style === 'terse' ? `${line} (${scarcityNote}).` : `${line} Да и ${scarcityNote}.`;
  } else if (mistNote && rzx.limbic.arousal > 0.35 && deterministicNoise(seed + stimulus.tick) > 0.45) {
    line = `${line} ${mistNote.charAt(0).toUpperCase()}${mistNote.slice(1)}.`;
  }

  if (style === 'hesitant' && rzx.prefrontal.conflictLoad > 0.4) {
    line = `Кажется… ${line.charAt(0).toLowerCase()}${line.slice(1)}`;
  }

  return line;
}

/**
 * Execute one full RZX cognitive cycle for a subject.
 * When `rzxEnabled` is false (ablation mode), falls back to a blunt reactive reflex
 * so ablation experiments measurably prove RZX's causal contribution.
 */
export function stepRzxCognition(
  subject: Subject,
  stimulus: RzxStimulus,
  rzxEnabled: boolean,
  memoryEnabled: boolean,
  timing?: Partial<RzxSubsystemTiming>,
  ablationOpts?: RzxCoreAblationOptions,
): RzxCycleResult {
  const mirrorOn = ablationOpts?.mirrorEnabled !== false;
  const dialecticsOn = ablationOpts?.dialecticsEnabled !== false;
  const pfcOn = ablationOpts?.pfcEnabled !== false;
  const memesOn = ablationOpts?.memesEnabled !== false;
  const metaSyntaxOn = ablationOpts?.metaSyntaxEnabled !== false;
  const leftChannelOn = ablationOpts?.leftChannelEnabled !== false;
  const rightChannelOn = ablationOpts?.rightChannelEnabled !== false;
  const synthesisOn = ablationOpts?.synthesisEnabled !== false;
  const limbicOn = ablationOpts?.limbicEnabled !== false;
  const tokensOn = ablationOpts?.tokensEnabled !== false;
  const operatorsOn = ablationOpts?.operatorsEnabled !== false;
  const modesOn = ablationOpts?.modesEnabled !== false;
  const hesolOn = ablationOpts?.hesolEnabled !== false;
  const ucolNonverbalOn = ablationOpts?.ucolNonverbalEnabled !== false;
  const disabledOp = ablationOpts?.disabledOperator ?? null;
  const prev = subject.rzx;
  const hesol = hesolOn ? prev.hesol : undefined;
  const seed = hashString(subject.id);

  // Blunt reflex fallback strictly for ablation comparison
  if (!rzxEnabled) {
    let actionKind: SharedIntent['actionKind'] = 'observe';
    if (stimulus.energy < 0.32 || stimulus.fatigue > 0.72) actionKind = 'rest';
    else if (stimulus.localGrain < 22) actionKind = 'forage';
    else if (stimulus.pendingMandateKind) actionKind = 'deliver';
    else actionKind = (stimulus.tick + Math.floor(seed)) % 2 === 0 ? 'haul' : 'forage';

    const flatIntent: SharedIntent = {
      id: `reflex-${stimulus.tick}-${subject.id}`,
      goal: 'Рефлексивное действие (RZX отключён)',
      actionKind,
      targetPos: stimulus.targetHubPos,
      targetId: stimulus.targetHubId,
      speechDraft: 'Выполняю базовый рефлекс.',
      gesture: 'pause',
      channelAlignment: 1,
      confidence: 0.5,
      origin: 'autonomous',
    };
    return {
      state: {
        ...prev,
        sharedIntent: flatIntent,
        lastUtterance: flatIntent.speechDraft,
      },
      utterance: null,
      decisionSummary: `Абляция RZX: прямой рефлекс → ${actionLabelRu(actionKind)}`,
      appliedOperators: [],
      dominantToken: RESONANT_TOKEN_IDS[0],
    };
  }

  const coEvo = ablationOpts?.coEvolution;
  const ageCog = ablationOpts?.ageCognitive;
  const stimSens = ageCog ? ageCog.stimulusSensitivity : 1;
  const beliefStab = ageCog ? ageCog.beliefStability : 0.5;

  // 0. Partition retrieved memories for BOTH cognitive channels (Left=semantic/social/rumor, Right=spatial/procedural)
  const rawMemories = memoryEnabled ? stimulus.memories : [];
  const leftMemories = rawMemories
    .filter((m) => m.channel === 'semantic' || m.channel === 'social' || m.channel === 'rumor' || m.channel === 'episodic')
    .slice(-6);
  const rightMemories = rawMemories
    .filter((m) => m.channel === 'spatial' || m.channel === 'procedural' || (m.channel === 'episodic' && Boolean(m.location)))
    .slice(-5);
  const retrievedMemories = memoryEnabled ? rawMemories.slice(-8) : [];
  const retrievedMemoryIds = retrievedMemories.map((m) => m.id);
  const retrievedMemorySummaries = retrievedMemories
    .slice(-4)
    .map((m) => `${m.channel}(conf=${m.confidence.toFixed(2)},hop=${m.hopCount}): ${m.summary.slice(0, 48)}`);

  // Activate memes (strictly gated by memesOn; merges RelationalComm + Cultural memes!)
  const activatedMemes = memesOn
    ? Array.from(
        new Set([
          ...(stimulus.activeMemes ?? []),
          ...Object.values(subject.culture?.memes ?? {})
            .filter((m) => m.stage === 'acquired' || m.stage === 'understood')
            .map((m) => m.memeId),
        ]),
      ).slice(0, 6)
    : [];

  const hungerPressure = clamp01(1 - stimulus.energy);
  const thirstPressure = clamp01(1 - stimulus.hydration);
  const coldPressure = clamp01(1 - stimulus.warmth);
  const scarcityPressure = clamp01(1 - stimulus.localGrain / 55);
  const integrityVal = stimulus.integrity ?? subject.integrity ?? 1;
  const packLoad = stimulus.packLoadRatio ?? clamp01((subject.pack.grain + subject.pack.timber + subject.pack.stone + subject.pack.water) / 20);

  // 1. RIGHT COGNITIVE CHANNEL (Spatial, Physical, Motor, Affordances, Nonverbal — runs BEFORE decision!)
  // Uses continuous 4-component spatial perception (Strength, Confidence, Relevance, Accessibility)
  // with smooth rational fallbacks when synthetic stimuli omit spatialPercepts.
  const tRight0 = timing ? nowMs() : 0;
  const spatialHazardMem = rightMemories.reduce(
    (acc, m) => acc + (m.emotionalCharge < -0.25 ? Math.abs(m.emotionalCharge) * m.confidence * 0.18 : 0),
    0,
  );
  const domPercept = stimulus.dominantPercept ?? stimulus.spatialPercepts?.[0];
  const domThreat = stimulus.dominantThreatPercept;
  const domOpp = stimulus.dominantOpportunityPercept;
  const domSocial = stimulus.dominantSocialPercept;
  const retreatAlly = stimulus.retreatingAllyPercept;

  // Smooth continuous fallbacks when called from unit tests with synthetic RzxStimulus
  const fallbackSocialDist = stimulus.nearestOtherId ? stimulus.nearestOtherDist : 999;
  const fallbackSocialStr = stimulus.nearestOtherId
    ? clamp01(smoothDecay(fallbackSocialDist, 24, 2.0) * (0.35 + 0.65 * stimulus.visibility))
    : 0;
  const fallbackSocialConf = clamp01(fallbackSocialStr * (0.45 + 0.55 * stimulus.visibility));
  const fallbackSocialAccess = stimulus.nearestOtherId ? smoothDecay(fallbackSocialDist, 18, 1.75) : 0;

  const socialStrength = domSocial?.perceptualStrength ?? fallbackSocialStr;
  const socialConfidence = domSocial?.perceptualConfidence ?? fallbackSocialConf;
  const socialAccessibility = domSocial?.actionAccessibility ?? fallbackSocialAccess;

  const fallbackThreatStr =
    stimulus.nearestOtherId && ((stimulus.nearestOtherHostility ?? 0) > 0.35 || stimulus.nearestOtherWariness > 0.45)
      ? fallbackSocialStr
      : 0;
  const threatStrength = domThreat?.perceptualStrength ?? fallbackThreatStr;
  const threatConfidence = domThreat?.perceptualConfidence ?? (fallbackThreatStr > 0 ? fallbackSocialConf : 0);
  const threatRelevance =
    domThreat?.motivationalRelevance ??
    clamp01(
      fallbackThreatStr *
        ((stimulus.nearestOtherHostility ?? 0) * 0.6 +
          stimulus.nearestOtherWariness * 0.45 +
          (stimulus.nearestOtherApproaching ? 0.2 : 0) +
          (stimulus.nearestOtherArmed ? 0.16 : 0)),
    );
  const threatAccessibility = domThreat?.actionAccessibility ?? (fallbackThreatStr > 0 ? fallbackSocialAccess : 0);

  const oppStrength =
    domOpp?.perceptualStrength ??
    clamp01((stimulus.fairOpenNearby ? 0.65 : 0) + (stimulus.beaconNearbyLit ? 0.45 : 0) * stimulus.visibility);
  const oppRelevance =
    domOpp?.motivationalRelevance ??
    clamp01((stimulus.fairOpenNearby ? 0.55 : 0) + (stimulus.localTimber > 20 || stimulus.localStone > 15 ? 0.35 : 0.15));
  const oppAccessibility = domOpp?.actionAccessibility ?? clamp01(smoothDecay(stimulus.homeDist, 42, 1.5));

  const retreatAllyCue = retreatAlly ? clamp01(retreatAlly.perceptualStrength * retreatAlly.motivationalRelevance) : 0;
  const beaconPresence =
    stimulus.beaconPresence ?? (stimulus.beaconNearbyLit ? clamp01(0.45 + 0.55 * smoothDecay(stimulus.homeDist, 45, 1.7)) : 0);
  const fairAttraction = stimulus.fairAttraction ?? (stimulus.fairOpenNearby ? 0.62 : 0);
  const perceptualAmbiguity =
    stimulus.spatialPerceptualAmbiguity ??
    clamp01(
      Math.max(
        threatStrength * (1 - threatConfidence),
        socialStrength * (1 - socialConfidence),
        domPercept ? domPercept.perceptualStrength * (1 - domPercept.perceptualConfidence) : 0,
      ),
    );

  const rawSpatialClarity = clamp01(
    stimulus.visibility * 0.64 +
      (1 - stimulus.noiseLevel) * 0.16 +
      beaconPresence * 0.1 +
      (domPercept ? (domPercept.perceptualConfidence - 0.5) * 0.18 : 0) -
      perceptualAmbiguity * 0.14 -
      (rightMemories.some((m) => m.channel === 'spatial' && m.mutated) ? 0.08 : 0),
  );
  const spatialClarity = rightChannelOn ? rawSpatialClarity : 0.5;
  const hesolTension = hesol?.psychophys.tension ?? 0;
  const hesolFatigueLoad = hesol?.states.find((e) => e.kind === 'emotional_exhaustion')?.intensity ?? 0;
  const hesolApproach = hesol?.psychophys.approach ?? 0;
  const hesolAvoid = hesol?.psychophys.avoidance ?? 0;
  const hesolValence = hesol && hesol.reactions.length > 0
    ? clamp11(hesol.reactions.reduce((acc, r) => acc + r.valence * r.intensity, 0) / Math.max(1, hesol.reactions.length))
    : 0;
  const hesolArousal = hesol && hesol.reactions.length > 0
    ? clamp01(hesol.reactions.reduce((acc, r) => Math.max(acc, r.arousal * r.intensity), hesolTension * 0.6))
    : hesolTension * 0.6;
  const hesolDomLabel = hesol?.dominantReaction ?? hesol?.dominantEnduringState ?? 'neutral';
  const motorReadiness = rightChannelOn
    ? clamp01(1 - stimulus.fatigue * 0.52 - (1 - integrityVal) * 0.34 - packLoad * 0.14 - hesolFatigueLoad * 0.12 - Math.max(0, hesolTension - 0.65) * 0.14)
    : 0.65;
  const bodyUrgency = rightChannelOn
    ? clamp01(hungerPressure * 0.36 + thirstPressure * 0.22 + coldPressure * 0.22 + (1 - integrityVal) * 0.32 + stimulus.fatigue * 0.18 + hesolFatigueLoad * 0.1)
    : 0.25;
  const rawOpportunity = clamp01(
    (1 - stimulus.fatigue) * 0.3 +
      stimulus.nearestOtherTrust * (0.12 + 0.22 * socialStrength) +
      beaconPresence * 0.14 +
      (stimulus.localTimber > 20 || stimulus.localStone > 15 ? 0.18 : 0) +
      oppStrength * oppRelevance * 0.28 +
      fairAttraction * 0.16 +
      hesolApproach * 0.12,
  );
  const affordanceScore = rightChannelOn
    ? clamp01(
        rawOpportunity * 0.48 +
          motorReadiness * 0.22 +
          spatialClarity * 0.14 +
          oppAccessibility * 0.12 +
          (fairAttraction * 0.12 + (stimulus.wornRoadNearby || (stimulus.workshopLevel ?? 0.45) > 0.4 ? 0.08 : 0)),
      )
    : 0.5;

  // Strictly kinematic/observable physical cue — smooth continuous spatial decay (NO hard 16m cliff!)
  const closeKinematicWeight = domThreat
    ? domThreat.perceptualStrength * (0.42 + 0.58 * domThreat.actionAccessibility)
    : stimulus.nearestOtherId
      ? smoothDecay(stimulus.nearestOtherDist, 14, 2.0)
      : 0;
  const threatApproaching = domThreat?.approaching ?? Boolean(stimulus.nearestOtherApproaching);
  const threatArmed = domThreat?.armed ?? Boolean(stimulus.nearestOtherArmed);
  const kinematicApproach = clamp01(
    closeKinematicWeight * (0.44 + (threatApproaching ? 0.3 : 0) + (threatArmed ? 0.22 : 0)) +
      threatStrength * threatRelevance * 0.34 +
      retreatAllyCue * 0.35 +
      spatialHazardMem,
  );
  const spatialThreatCue = rightChannelOn ? kinematicApproach : 0;
  const contactFeasibility = rightChannelOn
    ? clamp01(spatialClarity * 0.36 + motorReadiness * 0.32 + socialAccessibility * 0.32)
    : 0.5;
  const homeAccessibility = smoothDecay(stimulus.homeDist, 48, 1.55);
  const retreatFeasibility = rightChannelOn
    ? clamp01(motorReadiness * 0.5 + spatialClarity * 0.26 + homeAccessibility * 0.24)
    : 0.5;
  const nonverbalCue: RightChannelPacket['nonverbalCue'] = !rightChannelOn
    ? 'calm'
    : spatialClarity < 0.35 || (domPercept && domPercept.visionOcclusion > 0.65 && domPercept.audioStrength > 0.2)
      ? 'obscured'
      : socialStrength < 0.22 && threatStrength < 0.22
        ? 'distant'
        : (domSocial?.speaking ?? stimulus.nearestOtherSpeaking)
          ? 'speaking'
          : threatApproaching && closeKinematicWeight > 0.38
            ? 'approaching'
            : spatialThreatCue > 0.42 || stimulus.nearestOtherWariness * socialStrength > 0.36 || threatArmed
              ? 'tense'
              : 'calm';

  const rightBias: Partial<Record<SharedIntent['actionKind'], number>> = {};
  if (rightChannelOn) {
    if (spatialClarity < 0.55) rightBias.observe = (0.55 - spatialClarity) * 0.44;
    if (perceptualAmbiguity > 0.16) {
      rightBias.observe = (rightBias.observe ?? 0) + perceptualAmbiguity * 0.34;
    }
    if (bodyUrgency > 0.52) {
      rightBias.rest = (bodyUrgency - 0.4) * 0.36;
      if (coldPressure > 0.45) rightBias['seek-shelter'] = coldPressure * 0.32;
      if (hungerPressure > 0.48) rightBias.forage = hungerPressure * 0.28;
      if (thirstPressure > 0.48) rightBias['draw-water'] = thirstPressure * 0.28;
    }
    if (motorReadiness > 0.62 && affordanceScore > 0.52) {
      rightBias['fell-timber'] = affordanceScore * 0.16;
      rightBias['quarry-stone'] = affordanceScore * 0.16;
      rightBias.build = affordanceScore * 0.18;
      rightBias.haul = motorReadiness * 0.14;
    }
    if (spatialThreatCue > 0.18) {
      rightBias.observe = (rightBias.observe ?? 0) + spatialThreatCue * (0.2 + perceptualAmbiguity * 0.16);
      rightBias.withdraw = spatialThreatCue * retreatFeasibility * (0.28 + (1 - (subject.aggression ?? 0.3)) * 0.16);
      rightBias.patrol = spatialThreatCue * motorReadiness * threatAccessibility * (0.14 + (subject.aggression ?? 0.3) * 0.32);
    }
  }
  const rightPacket: RightChannelPacket = {
    tick: stimulus.tick,
    enabled: rightChannelOn,
    spatialClarity,
    affordanceScore,
    motorReadiness,
    bodyUrgency,
    contactFeasibility,
    retreatFeasibility,
    spatialThreatCue,
    nonverbalCue,
    preferredActionBias: rightBias,
    dominantPerceptId: domPercept?.id,
    dominantPerceptStrength: domPercept?.perceptualStrength ?? socialStrength,
    dominantPerceptConfidence: domPercept?.perceptualConfidence ?? socialConfidence,
    dominantPerceptRelevance: domPercept?.motivationalRelevance ?? Math.max(threatRelevance, oppRelevance),
    dominantPerceptAccessibility: domPercept?.actionAccessibility ?? Math.max(socialAccessibility, oppAccessibility),
    competingPerceptCount: stimulus.spatialPercepts?.length ?? (stimulus.nearestOtherId ? 1 : 0),
    perceptualAmbiguity: Number(perceptualAmbiguity.toFixed(3)),
  };
  if (timing) timing.rightChannel = (timing.rightChannel ?? 0) + (nowMs() - tRight0);

  // 2. LEFT COGNITIVE CHANNEL (Semantic, Social, Normative, Beliefs, Rumors, Memes — runs BEFORE decision!)
  const tLeft0 = timing ? nowMs() : 0;
  const hasPosLeftMem = leftMemories.some((m) => m.emotionalCharge > 0.2 && m.confidence > 0.3);
  const hasNegLeftMem = leftMemories.some((m) => m.emotionalCharge < -0.2 && m.confidence > 0.3);
  const mutatedMemCount = leftMemories.filter((m) => m.mutated || m.channel === 'rumor').length;
  const hasMixedHesolEmotion = Boolean(
    hesol &&
      (hesol.contradictionLevel >= 0.35 ||
        (hesol.reactions.some((r) => r.valence > 0.25) && hesol.reactions.some((r) => r.valence < -0.25)) ||
        hesol.reactions.some((r) => Boolean(r.blendedWith))),
  );
  const contradictionSignal = leftChannelOn
    ? clamp01(
        (hasPosLeftMem && hasNegLeftMem ? 0.38 : 0) +
          Math.min(0.36, mutatedMemCount * 0.14) +
          (stimulus.beliefContradiction ?? 0) * 0.42 +
          stimulus.noiseLevel * 0.12 +
          perceptualAmbiguity * 0.2 +
          (hasMixedHesolEmotion ? 0.22 : 0),
      )
    : 0;
  const normPressure = leftChannelOn
    ? clamp01(
        (stimulus.pendingMandateText ? 0.44 : 0) +
          (stimulus.decreeCompliancePressure ?? Math.min(0.45, (stimulus.activeDecreeCount ?? 0) * 0.12)) +
          (subject.loyalty ?? 0.5) * 0.18,
      )
    : 0;
  const socialPresenceScale = clamp01(0.28 + 0.72 * Math.max(socialStrength, threatStrength));
  const socialValence = leftChannelOn
    ? clamp11(
        ((stimulus.nearestOtherTrust - stimulus.nearestOtherWariness) * 0.72 -
          (stimulus.nearestOtherResentment ?? 0) * 0.42) *
          socialPresenceScale -
          threatStrength * threatRelevance * 0.38 -
          retreatAllyCue * 0.24 +
          (nonverbalCue === 'speaking' ? 0.12 * socialStrength : nonverbalCue === 'tense' ? -0.14 * Math.max(socialStrength, threatStrength) : 0) +
          leftMemories.reduce((acc, m) => acc + (m.channel === 'social' ? m.emotionalCharge * m.confidence * 0.12 : 0), 0),
      )
    : 0;

  const workingMemory: string[] = leftChannelOn
    ? [
        ...(stimulus.perceivedEvents ?? []).slice(0, 3),
        ...leftMemories.slice(-3).map((m) => m.summary.slice(0, 36)),
        ...(stimulus.pendingMandateText ? [`поручение:${stimulus.pendingMandateText.slice(0, 28)}`] : []),
      ].slice(0, 6)
    : [];

  // Competing semantic hypotheses (interpretive, fallible — continuously weighted by perceptualConfidence!)
  const hypotheses: LeftChannelPacket['hypotheses'] = [];
  if (leftChannelOn) {
    if (socialStrength > 0.14 && socialValence >= 0.12) {
      hypotheses.push({
        label: 'вероятный-союзник-или-сосед',
        confidence: clamp01(0.22 + socialConfidence * 0.52 + stimulus.nearestOtherTrust * 0.24),
        valence: 0.55 * socialStrength,
        source: 'left:relation+spatial',
      });
    }
    if (threatStrength > 0.14 || (socialStrength > 0.14 && (stimulus.nearestOtherWariness > 0.35 || spatialThreatCue > 0.32))) {
      hypotheses.push({
        label: 'возможная-угроза-или-конфликт',
        confidence: clamp01(0.18 + Math.max(threatConfidence, socialConfidence) * 0.48 + spatialThreatCue * 0.28),
        valence: -clamp01(0.35 + threatRelevance * 0.55),
        source: 'left:threat+spatial',
      });
    }
    if (retreatAlly && retreatAlly.perceptualStrength > 0.15) {
      hypotheses.push({
        label: 'союзник-отступает-от-опасности',
        confidence: clamp01(0.24 + retreatAlly.perceptualConfidence * 0.62),
        valence: -0.5,
        source: 'left:observed-retreat',
      });
    }
    if (perceptualAmbiguity > 0.24) {
      hypotheses.push({
        label: 'неопределённый-сигнал-вдали',
        confidence: clamp01(0.22 + perceptualAmbiguity * 0.45),
        valence: -0.15,
        source: 'left:low-confidence-percept',
      });
    }
    if (scarcityPressure > 0.45) {
      hypotheses.push({ label: 'риск-голода-в-узле', confidence: clamp01(0.5 + scarcityPressure * 0.4), valence: -0.45, source: 'left:scarcity' });
    }
    if (contradictionSignal > 0.32) {
      hypotheses.push({ label: 'противоречивые-сведения', confidence: clamp01(0.4 + contradictionSignal * 0.4), valence: -0.2, source: 'left:rumor-drift' });
    }
  }

  const preConcepts: string[] = [];
  if (leftChannelOn) {
    if (scarcityPressure > 0.42) preConcepts.push('дефицит');
    if (normPressure > 0.38) preConcepts.push('долг');
    if (socialValence > 0.22) preConcepts.push('согласие');
    else if (socialValence < -0.22) preConcepts.push('настороженность');
    if (contradictionSignal > 0.32) preConcepts.push('молва');
    if (spatialClarity < 0.52 || perceptualAmbiguity > 0.28) preConcepts.push('полутень');
    if (hesol) {
      if (hesolDomLabel === 'joy' || hesolDomLabel === 'delight' || hesolDomLabel === 'euphoria') preConcepts.push('радость');
      else if (hesolDomLabel === 'inspiration' || hesolDomLabel === 'curiosity') preConcepts.push('вдохновение');
      else if (hesolDomLabel === 'resentment' || hesolDomLabel === 'offense' || hesolDomLabel === 'anger') preConcepts.push('обида');
      else if (hesolDomLabel === 'anxiety' || hesolDomLabel === 'fear' || hesolDomLabel === 'unease' || hesolDomLabel === 'prolonged_anxiety') preConcepts.push('тревога');
      else if (hesolDomLabel === 'boredom' || hesolDomLabel === 'depression' || hesolDomLabel === 'loneliness') preConcepts.push('тоска');
      else if (hesolDomLabel === 'infatuation' || hesolDomLabel === 'attachment' || hesolDomLabel === 'tenderness') preConcepts.push('теплота');
    }
    for (const m of activatedMemes.slice(0, 2)) {
      if (!preConcepts.includes(m)) preConcepts.push(m);
    }
  }
  if (preConcepts.length === 0) preConcepts.push('дорога', 'очаг');

  const leftBias: Partial<Record<SharedIntent['actionKind'], number>> = {};
  if (leftChannelOn) {
    if (socialValence > 0.14 && socialStrength > 0.14) {
      leftBias.converse = socialValence * socialStrength * (0.4 + 0.6 * socialAccessibility) * 0.42;
      if (fairAttraction > 0.15) leftBias['trade-fair'] = socialValence * fairAttraction * 0.34;
    } else if (socialValence < -0.16) {
      const negScale = Math.abs(socialValence) * (0.35 + 0.65 * Math.max(socialStrength, threatStrength));
      leftBias.converse = -negScale * 0.32;
      leftBias.patrol = negScale * (0.14 + (subject.aggression ?? 0.3) * 0.22) * (0.35 + 0.65 * threatAccessibility);
      leftBias.withdraw = negScale * (0.14 + (1 - (subject.aggression ?? 0.3)) * 0.18);
    }
    if (retreatAllyCue > 0.15) {
      leftBias.observe = (leftBias.observe ?? 0) + retreatAllyCue * 0.22;
      leftBias.withdraw = (leftBias.withdraw ?? 0) + retreatAllyCue * (0.28 - (subject.aggression ?? 0.3) * 0.14);
    }
    if (normPressure > 0.32) {
      leftBias.deliver = normPressure * 0.22;
      leftBias.build = normPressure * 0.16;
      leftBias['repair-road'] = normPressure * 0.16;
      leftBias.patrol = (leftBias.patrol ?? 0) + normPressure * 0.16;
    }
    if (contradictionSignal > 0.32) {
      leftBias.observe = (leftBias.observe ?? 0) + contradictionSignal * 0.34;
    }
    // Memes actively guide Left-channel semantic action preference!
    for (const mid of activatedMemes) {
      const mLow = mid.toLowerCase();
      if (mLow.includes('coop') || mLow.includes('trade') || mLow.includes('mutual') || mLow.includes('trust') || mLow.includes('сотруд')) {
        leftBias.converse = (leftBias.converse ?? 0) + 0.14;
        leftBias['trade-fair'] = (leftBias['trade-fair'] ?? 0) + 0.14;
      } else if (mLow.includes('guard') || mLow.includes('vigil') || mLow.includes('warn') || mLow.includes('defense')) {
        leftBias.patrol = (leftBias.patrol ?? 0) + 0.15;
        leftBias.observe = (leftBias.observe ?? 0) + 0.12;
      } else if (mLow.includes('craft') || mLow.includes('build') || mLow.includes('tool') || mLow.includes('forge')) {
        leftBias.build = (leftBias.build ?? 0) + 0.14;
        leftBias['craft-tools'] = (leftBias['craft-tools'] ?? 0) + 0.16;
      } else if (mLow.includes('forag') || mLow.includes('harvest') || mLow.includes('grain')) {
        leftBias.forage = (leftBias.forage ?? 0) + 0.14;
      }
    }
  }
  const leftSemanticCoherence = leftChannelOn
    ? clamp01(0.45 + prev.prefrontal.focus * 0.38 - contradictionSignal * 0.24 - stimulus.noiseLevel * 0.12)
    : 0.4;
  const leftPacket: LeftChannelPacket = {
    tick: stimulus.tick,
    enabled: leftChannelOn,
    semanticCoherence: leftSemanticCoherence,
    activeConcepts: preConcepts.slice(0, 5),
    workingMemory,
    hypotheses,
    normPressure,
    socialValence,
    contradictionSignal,
    memeGuidance: activatedMemes.slice(0, 4),
    preferredActionBias: leftBias,
  };
  if (timing) timing.leftChannel = (timing.leftChannel ?? 0) + (nowMs() - tLeft0);

  // 3. LIMBIC SYSTEM: drains typed CognitiveSignals + physiological/memory/hemispheric appraisal
  const tLimbic0 = timing ? nowMs() : 0;
  const freshSignals = (prev.pendingSignals ?? []).filter((s) => stimulus.tick - s.tick <= 24);
  let signalPhysicalDanger = 0;
  let signalExpectedThreat = 0;
  let signalSocialTension = 0;
  let signalUncertainty = 0;
  let signalValenceDelta = 0;
  let signalOppDelta = 0;
  let signalArousalDelta = 0;

  for (const sig of freshSignals) {
    const recency = clamp01(1 - (stimulus.tick - sig.tick) / 26);
    const w = sig.intensity * (0.35 + sig.confidence * 0.65) * recency;
    if (sig.kind === 'PhysicalInjuryReceived') {
      signalPhysicalDanger += w * 0.48;
      signalValenceDelta -= w * 0.28;
      signalArousalDelta += w * 0.26;
    } else if (sig.kind === 'ThreatPerceived' || sig.kind === 'ConflictObserved') {
      signalExpectedThreat += (sig.threatHint ?? w * 0.34) * recency;
      signalArousalDelta += (sig.arousalHint ?? w * 0.22) * recency;
      signalValenceDelta += (sig.valenceHint ?? -w * 0.16) * recency;
    } else if (sig.kind === 'SocialWarningReceived' || sig.kind === 'DecreeReceived' || sig.kind === 'DutyTriggered') {
      signalSocialTension += w * 0.28;
      signalUncertainty += (1 - sig.confidence) * w * 0.24;
      signalArousalDelta += w * 0.16;
      if (sig.valenceHint !== undefined) signalValenceDelta += sig.valenceHint * recency * 0.22;
      if (sig.threatHint !== undefined) signalExpectedThreat += sig.threatHint * recency * 0.22;
      if (sig.opportunityHint !== undefined) signalOppDelta += sig.opportunityHint * recency * 0.22;
    } else if (sig.kind === 'PositiveInteractionExperienced') {
      signalValenceDelta += (sig.valenceHint ?? w * 0.24) * recency;
      signalOppDelta += (sig.opportunityHint ?? w * 0.22) * recency;
      signalSocialTension = Math.max(0, signalSocialTension - w * 0.18);
    } else if (sig.kind === 'PredictionFailed') {
      signalUncertainty += w * 0.34;
      signalArousalDelta += w * 0.18;
      signalValenceDelta -= w * 0.14;
    } else if (sig.kind === 'ResourceShortageObserved' || sig.kind === 'EnvironmentalShock') {
      signalExpectedThreat += w * 0.26;
      signalValenceDelta -= w * 0.14;
      signalArousalDelta += w * 0.14;
    } else if (sig.kind === 'UncertaintyDetected') {
      signalUncertainty += w * 0.28;
      signalArousalDelta += (sig.arousalHint ?? w * 0.12) * recency;
      signalOppDelta += (sig.opportunityHint ?? w * 0.08) * recency;
    }
  }
  const activeSearchGap = prev.searchState?.knowledgeGapMotivation ?? 0;
  if (activeSearchGap > 0.12) {
    signalUncertainty += activeSearchGap * 0.22;
    signalArousalDelta += activeSearchGap * 0.08;
  }

  const threatMem = memoryEnabled
    ? retrievedMemories.reduce(
        (acc, m) => acc + (m.emotionalCharge < -0.25 ? Math.abs(m.emotionalCharge) * m.confidence * 0.16 : 0),
        0,
      )
    : 0;

  const threatGain = coEvo?.homeostaticDialecticField ? coEvo.threatGain : 1.0;
  const spatialThreatPressure = clamp01(threatStrength * threatRelevance * (0.45 + 0.55 * threatAccessibility));
  const physicalDanger = clamp01(
    hungerPressure * 0.32 +
      coldPressure * 0.24 +
      (1 - integrityVal) * 0.36 +
      spatialThreatCue * 0.28 +
      spatialThreatPressure * 0.34 +
      signalPhysicalDanger,
  );
  const expectedThreat = clamp01(
    scarcityPressure * 0.24 +
      stimulus.nearestOtherWariness * (0.08 + 0.18 * Math.max(socialStrength, threatStrength)) +
      threatStrength * threatRelevance * 0.32 +
      retreatAllyCue * 0.22 +
      threatMem +
      signalExpectedThreat +
      (coEvo?.homeostaticDialecticField ? stimulus.noiseLevel * 0.14 + (1 - spatialClarity) * 0.1 : (1 - spatialClarity) * 0.06),
  );
  const rawThreat = physicalDanger * 0.56 + expectedThreat * 0.58 + (hesol ? Math.max(0, hesolTension - 0.35) * 0.18 + hesolAvoid * 0.12 : 0);
  const threat = limbicOn ? clamp01(rawThreat * threatGain) : 0.15;
  const opportunity = limbicOn
    ? clamp01(rawOpportunity + signalOppDelta + (leftChannelOn ? Math.max(0, socialValence) * 0.1 : 0) + (hesol ? hesolApproach * 0.1 : 0))
    : 0.45;
  const arousal = limbicOn
    ? clamp01(
        0.22 +
          (threat * 0.46 +
            (stimulus.pendingMandateText ? 0.2 : 0) +
            ((domSocial?.speaking ?? stimulus.nearestOtherSpeaking) ? 0.14 * Math.max(0.25, socialStrength) : 0) +
            (1 - spatialClarity) * 0.14 +
            perceptualAmbiguity * 0.14 +
            signalArousalDelta +
            (hesol ? (hesolArousal - 0.35) * 0.22 : 0)) *
            stimSens,
      )
    : 0.35;
  const valenceInertia = ageCog ? 0.58 + beliefStab * 0.28 : 0.72;
  const valence = limbicOn
    ? clamp11(
        prev.limbic.valence * valenceInertia +
          (opportunity - threat) * (0.46 * stimSens) +
          signalValenceDelta * 0.35 +
          (hesol ? hesolValence * 0.18 : 0) -
          stimulus.fatigue * 0.16,
      )
    : 0;
  const limbicDetail = {
    physicalDanger: Number(physicalDanger.toFixed(3)),
    expectedThreat: Number(expectedThreat.toFixed(3)),
    socialTension: Number(clamp01(signalSocialTension + Math.max(0, -socialValence) * 0.4).toFixed(3)),
    uncertaintyLoad: Number(clamp01(signalUncertainty + contradictionSignal * 0.42 + (1 - spatialClarity) * 0.3 + perceptualAmbiguity * 0.36).toFixed(3)),
    memoryThreat: Number(clamp01(threatMem).toFixed(3)),
    lastSignalCount: freshSignals.length,
  };
  if (timing) timing.limbic = (timing.limbic ?? 0) + (nowMs() - tLimbic0);

  // 4. ACTIVE MetaSyntax evaluation (BEFORE DialecticField & Decision!)
  const pendingProposals = (prev.pendingProposals ?? []).filter((p) => p.expiresTick >= stimulus.tick);
  const metaSyntaxResult = evaluateActiveMetaSyntax(
    leftPacket,
    rightPacket,
    { valence, arousal, threat, opportunity },
    prev.tokens,
    retrievedMemories,
    activatedMemes,
    prev.metaSyntaxLinkWeights ?? {},
    pendingProposals,
    metaSyntaxOn,
  );

  // 5. Interhemispheric Tension & Synthesis (Left <-> Right genuine conflict preserved!)
  const interhemisphericTension =
    synthesisOn && leftChannelOn && rightChannelOn
      ? clamp01(
          (spatialThreatCue > 0.28 && socialValence > 0.16 ? (spatialThreatCue + socialValence) * 0.55 : 0) +
            (threatRelevance > 0.32 && oppRelevance > 0.32 ? Math.min(threatRelevance, oppRelevance) * 0.48 : 0) +
            (bodyUrgency > 0.55 && normPressure > 0.4 ? (bodyUrgency + normPressure) * 0.38 : 0) +
            metaSyntaxResult.contradiction * 0.45,
        )
      : 0;

  // 6. Build raw token excitation from continuous spatially-weighted perception, Left/Right channels, Limbic & memory
  const tDialectic0 = timing ? nowMs() : 0;
  const socialDensity =
    stimulus.spatialSocialDensity ??
    clamp01(stimulus.nearbySubjectCount > 0 ? Math.min(1, stimulus.nearbySubjectCount * 0.32) : socialStrength * 0.45);
  const proximityResonance =
    stimulus.spatialProximityResonance ??
    clamp01(socialStrength * (0.45 + 0.55 * socialAccessibility));
  const vector = RESONANT_TOKEN_IDS.map((id) => {
    const t = prev.tokens[id];
    const hBal = Boolean(coEvo?.homeostaticDialecticField);
    let drive = t.activation * (hBal ? 0.54 : 0.58) + t.bias * 0.35;
    switch (id) {
      case 'αορατη-πυκνωση-επικοινωνιας':
        drive += 0.06 + socialDensity * (hBal ? 0.26 : 0.24);
        drive += stimulus.pendingMandateText ? 0.2 : 0;
        drive += leftChannelOn ? normPressure * 0.14 : 0;
        break;
      case 'προλεκτικη-κοινοτητα-υφης':
        drive += 0.04 + beaconPresence * (hBal ? 0.14 : 0.2);
        drive += stimulus.nearestOtherTrust * (0.3 + 0.7 * socialStrength) * (hBal ? 0.16 : 0.28);
        break;
      case 'ελασματικη-συνυφανση-καθρεπτισμου':
        drive += 0.05 + proximityResonance * (hBal ? 0.28 : 0.26);
        break;
      case 'ενσυναισθητικη-ασαφεια-ενεργοποιησης':
        drive += threat * (hBal ? 0.44 : 0.32) + Math.abs(valence) * 0.14 + (hBal ? scarcityPressure * 0.12 : 0) + interhemisphericTension * 0.16 + threatStrength * threatRelevance * 0.14;
        break;
      case 'εντροπικη-πληροφορικοτητα-καθρεπτισμου':
        drive += stimulus.noiseLevel * (hBal ? 0.34 : 0.26) + perceptualAmbiguity * 0.24 + contradictionSignal * 0.2 + (memoryEnabled ? Math.min(0.24, stimulus.memories.filter((m) => m.mutated).length * 0.08) : 0);
        break;
      case 'ανασταλτικη-συνενοηση':
        drive += stimulus.fatigue * (hBal ? 0.38 : 0.3) + prev.prefrontal.inhibition * (hBal ? 0.28 : 0.24);
        break;
      case 'πολυεστιακη-ημιφωτιση':
        drive += (1 - spatialClarity) * (hBal ? 0.46 : 0.36) + perceptualAmbiguity * 0.22 + (hBal ? 0.06 : 0);
        break;
      case 'μεταδιαλεκτικος-συναισθητικος-συντονισμος':
        drive += stimulus.nearestOtherTrust * (0.3 + 0.7 * socialStrength) * (hBal ? 0.24 : 0.32) + opportunity * 0.16 - threat * 0.14 + (leftChannelOn ? Math.max(0, socialValence) * 0.12 : 0);
        break;
    }
    return clamp01(drive);
  });

  // 7. Select & apply 2 RZX Operators based on cognitive pressure (respecting ablation disabledOperator)
  const opTrace: Array<{ op: RzxOperator; reason: string; targetSummary: string; deltaEnergy: number }> = [];
  const rawOps: Array<{ op: RzxOperator; reason: string }> = [];
  if (threat > 0.55) rawOps.push({ op: 'DEPTH', reason: `threat=${threat.toFixed(2)}>0.55` });
  else if (spatialClarity < 0.54) rawOps.push({ op: 'FRACTALIZE', reason: `spatialClarity=${spatialClarity.toFixed(2)}<0.54` });
  else if (stimulus.nearestOtherTrust > 0.58) rawOps.push({ op: 'RESONATE', reason: `trust=${stimulus.nearestOtherTrust.toFixed(2)}>0.58` });
  else rawOps.push({ op: 'RHYTHM', reason: 'baseline oscillation' });

  if (stimulus.fatigue > 0.65) rawOps.push({ op: 'VOID', reason: `fatigue=${stimulus.fatigue.toFixed(2)}>0.65` });
  else if (stimulus.noiseLevel > 0.5 || contradictionSignal > 0.45) rawOps.push({ op: 'NOISE', reason: `noise/contradiction=${Math.max(stimulus.noiseLevel, contradictionSignal).toFixed(2)}` });
  else if (stimulus.pendingMandateText) rawOps.push({ op: 'FLOW', reason: 'pending mandate' });
  else if (stimulus.noiseLevel > 0.34 && deterministicNoise(seed + stimulus.tick * 0.61) > 0.68) rawOps.push({ op: 'MUTATE', reason: 'ambient entropy shift' });
  else if (deterministicNoise(seed + stimulus.tick * 0.43) > 0.78) rawOps.push({ op: 'GLITCH', reason: 'perceptual dissonance' });
  else rawOps.push({ op: 'SEED', reason: 'dormant exploration' });

  const appliedOperators: RzxOperator[] = [];
  let transformed = tokensOn ? vector : RESONANT_TOKEN_IDS.map(() => 0.35);
  if (operatorsOn) {
    for (const entry of rawOps) {
      if (disabledOp && entry.op === disabledOp) continue;
      const beforeSum = transformed.reduce((a, b) => a + b, 0);
      transformed = applyRzxOperator(transformed, entry.op, seed, stimulus.tick);
      const afterSum = transformed.reduce((a, b) => a + b, 0);
      appliedOperators.push(entry.op);
      opTrace.push({
        op: entry.op,
        reason: entry.reason,
        targetSummary: '8-token resonance vector',
        deltaEnergy: Number((afterSum - beforeSum).toFixed(3)),
      });
    }
  }

  // 8. Reconstruct & compute DialecticField (introduce -> modify via MetaSyntax, Memory, Meme, Mirror -> resonate -> amplify/echo/collapse)
  const field: DialecticFieldState = prev.dialecticField
    ? {
        ...prev.dialecticField,
        nodes: { ...prev.dialecticField.nodes },
        modifiers: prev.dialecticField.modifiers.slice(),
      }
    : createInitialDialecticField(prev.tokens, stimulus.tick);

  for (let i = 0; i < RESONANT_TOKEN_IDS.length; i++) {
    const id = RESONANT_TOKEN_IDS[i];
    introduceToken(field, id, {
      activation: clamp01(transformed[i]),
      polarity: TOKEN_DEFAULT_POLARITY[id],
      source: `cycle:${appliedOperators.join('+') || 'none'}`,
      tick: stimulus.tick,
    });
  }

  // Inject ACTIVE MetaSyntax modifiers into DialecticField!
  if (dialecticsOn && metaSyntaxOn) {
    for (const mod of metaSyntaxResult.tokenModifiers) {
      addModifier(field, {
        id: `ms-${mod.source}-${mod.targetId}`,
        targetId: mod.targetId,
        kind: 'context',
        magnitude: Math.min(0.28, mod.magnitude),
        polarityShift: mod.polarityShift,
        source: mod.source,
        expiresTick: stimulus.tick + 2,
      });
    }
  }

  // Memory modifiers into DialecticField
  if (dialecticsOn && memoryEnabled) {
    for (const m of retrievedMemories) {
      if (m.emotionalCharge < -0.25) {
        addModifier(field, {
          id: `mem-threat-${m.id}`,
          targetId: 'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
          kind: 'amplify',
          magnitude: Math.min(0.28, Math.abs(m.emotionalCharge) * m.confidence * 0.35),
          polarityShift: -0.08,
          source: `memory:${m.channel}:${m.id}`,
          expiresTick: stimulus.tick + 2,
        });
      } else if (m.emotionalCharge > 0.25) {
        addModifier(field, {
          id: `mem-coop-${m.id}`,
          targetId: 'μεταδιαλεκτικος-συναισθητικος-συντονισμος',
          kind: 'amplify',
          magnitude: Math.min(0.24, m.emotionalCharge * m.confidence * 0.3),
          polarityShift: 0.06,
          source: `memory:${m.channel}:${m.id}`,
          expiresTick: stimulus.tick + 2,
        });
      }
      if (m.mutated || m.channel === 'rumor') {
        addModifier(field, {
          id: `mem-rumor-${m.id}`,
          targetId: 'εντροπικη-πληροφορικοτητα-καθρεπτισμου',
          kind: 'context',
          magnitude: Math.min(0.22, m.confidence * 0.26),
          polarityShift: -0.05,
          source: `rumor:${m.sourceId}`,
          expiresTick: stimulus.tick + 2,
        });
      }
    }
  }

  // Meme modifiers into DialecticField (strictly gated by memesOn!)
  if (dialecticsOn && memesOn && activatedMemes.length > 0) {
    for (const mid of activatedMemes) {
      const mLow = mid.toLowerCase();
      if (mLow.includes('coop') || mLow.includes('trust') || mLow.includes('trade') || mLow.includes('mutual') || mLow.includes('сотруд')) {
        addModifier(field, {
          id: `meme-${mid}`,
          targetId: 'μεταδιαλεκτικος-συναισθητικος-συντονισμος',
          kind: 'amplify',
          magnitude: 0.16,
          polarityShift: 0.08,
          source: `meme:${mid}`,
          expiresTick: stimulus.tick + 3,
        });
      } else if (mLow.includes('guard') || mLow.includes('warn') || mLow.includes('caution') || mLow.includes('vigil')) {
        addModifier(field, {
          id: `meme-${mid}`,
          targetId: 'πολυεστιακη-ημιφωτιση',
          kind: 'amplify',
          magnitude: 0.15,
          polarityShift: -0.05,
          source: `meme:${mid}`,
          expiresTick: stimulus.tick + 3,
        });
      } else {
        addModifier(field, {
          id: `meme-${mid}`,
          targetId: 'προλεκτικη-κοινοτητα-υφης',
          kind: 'bias',
          magnitude: 0.12,
          polarityShift: 0.04,
          source: `meme:${mid}`,
          expiresTick: stimulus.tick + 3,
        });
      }
    }
  }

  // HESOL emotional state modifiers into DialecticField (strictly inside existing RZX field!)
  if (dialecticsOn && hesol) {
    if (hesolValence > 0.25 || hesolApproach > 0.45) {
      addModifier(field, {
        id: `hesol-pos-${hesolDomLabel}`,
        targetId: 'μεταδιαλεκτικος-συναισθητικος-συντονισμος',
        kind: 'amplify',
        magnitude: Math.min(0.24, Math.max(hesolValence, hesolApproach) * 0.28),
        polarityShift: 0.08,
        source: `hesol:${hesolDomLabel}`,
        expiresTick: stimulus.tick + 2,
      });
    }
    if (hesolTension > 0.42 || hesolValence < -0.25) {
      addModifier(field, {
        id: `hesol-neg-${hesolDomLabel}`,
        targetId: 'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
        kind: 'amplify',
        magnitude: Math.min(0.26, Math.max(hesolTension, -hesolValence) * 0.28),
        polarityShift: -0.09,
        source: `hesol:${hesolDomLabel}`,
        expiresTick: stimulus.tick + 2,
      });
    }
    const lonelyOrBored = hesol.states.find((e) => e.kind === 'loneliness' && e.intensity >= 0.3);
    const boredReact = hesol.reactions.find((r) => r.kind === 'boredom' && r.intensity >= 0.3);
    if (lonelyOrBored || boredReact) {
      const k = lonelyOrBored ? 'loneliness' : 'boredom';
      const mag = lonelyOrBored ? lonelyOrBored.intensity : boredReact!.intensity;
      addModifier(field, {
        id: `hesol-drive-${k}`,
        targetId: k === 'loneliness' ? 'προλεκτικη-κοινοτητα-υφης' : 'πολυεστιακη-ημιφωτιση',
        kind: 'bias',
        magnitude: Math.min(0.22, mag * 0.26),
        polarityShift: 0.05,
        source: `hesol:${k}`,
        expiresTick: stimulus.tick + 2,
      });
    }
  }

  // Mirror System update (non-telepathic! reads ONLY observable external nonverbal cues + perceptualConfidence!)
  const tMirror0 = timing ? nowMs() : 0;
  const nextMirror = mirrorOn ? { ...prev.mirror } : {};
  const mirrorSummary: string[] = [];
  let mirrorThreatDelta = 0;
  let mirrorTrustRead = stimulus.nearestOtherTrust;
  let mirrorUncertainty = clamp01(1 - spatialClarity * 0.65);
  const mirrorPercept =
    domThreat && domThreat.kind === 'threat_npc' && domThreat.effectivePull >= (domSocial?.effectivePull ?? 0) * 0.75
      ? domThreat
      : domSocial && (domSocial.kind === 'social_npc' || domSocial.kind === 'retreating_ally' || domSocial.kind === 'threat_npc')
        ? domSocial
        : undefined;
  const mirrorTargetId = mirrorPercept?.id ?? stimulus.nearestOtherId;
  const mirrorStrength = mirrorPercept?.perceptualStrength ?? socialStrength;
  const mirrorConf = mirrorPercept?.perceptualConfidence ?? socialConfidence;

  if (mirrorOn && mirrorTargetId && mirrorStrength >= 0.12) {
    const estUnc = clamp01(0.14 + (1 - mirrorConf) * 0.72 + (1 - spatialClarity) * 0.14);
    const estimationError = (deterministicNoise(seed + stimulus.tick * 0.29) - 0.5) * estUnc * 0.62;
    const baseTrust = mirrorPercept?.kind === 'threat_npc' ? Math.min(stimulus.nearestOtherTrust, 0.22) : stimulus.nearestOtherTrust;
    const baseWariness = mirrorPercept?.kind === 'threat_npc' ? Math.max(stimulus.nearestOtherWariness, 0.55) : stimulus.nearestOtherWariness;
    // Read ONLY observable displayed nonverbal expression (NEVER masked internal emotion!)
    const obsNonverbalVal = ucolNonverbalOn && typeof stimulus.nearestOtherDisplayedValence === 'number'
      ? stimulus.nearestOtherDisplayedValence * mirrorConf * 0.42
      : 0;
    const obsNonverbalTension = ucolNonverbalOn && typeof stimulus.nearestOtherDisplayedTension === 'number'
      ? stimulus.nearestOtherDisplayedTension * mirrorConf
      : 0;
    const estTrust = clamp01(baseTrust + estimationError * 0.5 + obsNonverbalVal * 0.22 - obsNonverbalTension * 0.14);
    const estValence = clamp11((baseTrust - baseWariness) * 0.72 + obsNonverbalVal + estimationError);
    nextMirror[mirrorTargetId] = {
      subjectId: mirrorTargetId,
      perceivedValence: estValence,
      perceivedTrustworthiness: estTrust,
      perceivedIntent: (mirrorPercept?.retreating ?? false)
        ? 'отступает от угрозы'
        : (mirrorPercept?.speaking ?? stimulus.nearestOtherSpeaking)
          ? 'передать сведения'
          : (mirrorPercept?.approaching ?? stimulus.nearestOtherApproaching) && (mirrorPercept?.armed ?? stimulus.nearestOtherArmed)
            ? 'напряжённое сближение'
            : ucolNonverbalOn && stimulus.nearestOtherDisplayedPosture === 'defensive'
              ? 'напряжённая защита'
              : ucolNonverbalOn && stimulus.nearestOtherDisplayedPosture === 'withdrawn'
                ? 'замкнутость / избегание'
                : ucolNonverbalOn && stimulus.nearestOtherDisplayedPosture === 'demonstrative'
                  ? 'демонстративное проявление'
                  : mirrorConf < 0.35
                    ? 'неясный силуэт / шум'
                    : baseWariness > 0.5
                      ? 'избегать контакта'
                      : 'заняться делом',
      uncertainty: estUnc,
      lastUpdatedTick: stimulus.tick,
    };
    mirrorTrustRead = estTrust;
    mirrorUncertainty = estUnc;
    mirrorThreatDelta = clamp01(
      (baseWariness * (1 - estTrust) + spatialThreatCue * 0.35 + threatRelevance * 0.22) *
        (0.28 + 0.72 * mirrorStrength) *
        (1 - estUnc * 0.32),
    );
    mirrorSummary.push(`${mirrorTargetId}: trust=${estTrust.toFixed(2)}, val=${estValence.toFixed(2)}, unc=${estUnc.toFixed(2)}, str=${mirrorStrength.toFixed(2)}`);
    if (dialecticsOn) {
      addModifier(field, {
        id: `mirror-${mirrorTargetId}`,
        targetId: estTrust >= 0.5 ? 'ελασματικη-συνυφανση-καθρεπτισμου' : 'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
        kind: 'context',
        magnitude: Math.min(0.28, (estTrust >= 0.5 ? estTrust : mirrorThreatDelta) * (0.35 + 0.65 * mirrorStrength) * 0.34),
        polarityShift: estTrust >= 0.5 ? 0.08 : -0.1,
        source: `mirror:${mirrorTargetId}`,
        expiresTick: stimulus.tick + 2,
      });
    }
  } else if (mirrorOn && mirrorTargetId && prev.mirror[mirrorTargetId]) {
    const oldEst = prev.mirror[mirrorTargetId];
    mirrorTrustRead = oldEst.perceivedTrustworthiness;
    mirrorUncertainty = oldEst.uncertainty;
    mirrorThreatDelta = oldEst.perceivedValence < -0.15 ? clamp01(Math.abs(oldEst.perceivedValence) * 0.45) : 0;
    mirrorSummary.push(`cached:${mirrorTargetId} trust=${oldEst.perceivedTrustworthiness.toFixed(2)}`);
  }
  if (timing) timing.mirror = (timing.mirror ?? 0) + (nowMs() - tMirror0);

  // Mode selection (uses spatialClarity + Limbic + PFC + raw peak token)
  const rawPeakIdx = transformed.reduce((best, val, idx, arr) => (val > arr[best] ? idx : best), 0);
  const mode: RzxMode = modesOn
    ? selectRzxMode(
        { valence, arousal, threat, opportunity },
        prev.prefrontal,
        spatialClarity,
        stimulus.noiseLevel,
        stimulus.nearbySubjectCount,
        RESONANT_TOKEN_IDS[rawPeakIdx],
        prev.mode,
      )
    : 'perceptive-dialectics';

  computeResonanceField(field, mode, stimulus.tick, dialecticsOn && tokensOn, coEvo);
  if (dialecticsOn && tokensOn) {
    if (modesOn && mode === 'quantum-resonance') {
      amplify(field, [field.dominantTokenId, field.secondaryTokenId], 0.14, 'mode:quantum-resonance');
      echo(field, [field.dominantTokenId, field.secondaryTokenId], 0.45, stimulus.tick, 'mode:quantum-resonance');
    } else if (operatorsOn && appliedOperators.includes('RESONATE')) {
      echo(field, [field.dominantTokenId], 0.32, stimulus.tick, 'op:RESONATE');
    }
  }
  field.lastOperatorsApplied = opTrace;

  const nextTokens = {} as Record<ResonantTokenId, ResonantTokenState>;
  const dominantToken: ResonantTokenId = field.dominantTokenId;
  for (let i = 0; i < RESONANT_TOKEN_IDS.length; i++) {
    const id = RESONANT_TOKEN_IDS[i];
    const node = field.nodes[id];
    const effective = !tokensOn ? 0.35 : dialecticsOn ? node.resonanceLevel : clamp01(transformed[i]);
    nextTokens[id] = {
      ...prev.tokens[id],
      activation: effective,
      resonanceLevel: effective,
      polarity: node.polarity,
      active: node.active,
      form: node.form,
      meaning: node.meaning,
      source: node.source,
      lastActivatedTick: stimulus.tick,
      decayRate: node.decayRate,
    };
  }
  if (timing) timing.dialecticField = (timing.dialecticField ?? 0) + (nowMs() - tDialectic0);

  // 9. Prefrontal Cortex regulation (bounded rationality, interhemispheric conflict, inhibition & horizon!)
  const tPfc0 = timing ? nowMs() : 0;
  const attentionLoad = clamp01(
    stimulus.nearbySubjectCount * 0.11 +
      (stimulus.pendingMandateText ? 0.26 : 0) +
      threat * 0.3 +
      stimulus.noiseLevel * 0.2 +
      field.conflictEnergy * 0.18 +
      interhemisphericTension * 0.16,
  );
  const conflictLoad = clamp01(
    Math.min(threat, opportunity) * (coEvo?.homeostaticDialecticField ? 1.28 : 1.15) +
      field.conflictEnergy * (coEvo?.homeostaticDialecticField ? 0.58 : 0.45) +
      interhemisphericTension * 0.32 +
      metaSyntaxResult.contradiction * 0.2 +
      (stimulus.pendingMandateText && stimulus.fatigue > 0.55 ? 0.32 : 0) +
      (dominantToken === 'ενσυναισθητικη-ασαφεια-ενεργοποιησης' ? 0.2 : 0),
  );
  const hesolSelfControl = hesol?.regulation.selfControlReserve ?? 0.72;
  const hesolImpulsivity = hesol?.tendencies.impulsivity ?? 0.2;
  const hesolSuppressionCost = hesol?.regulation.isMasked ? 0.22 : 0;
  const focus = pfcOn
    ? clamp01(prev.prefrontal.focus * 0.65 + (1 - attentionLoad * 0.45) * 0.35 - stimulus.fatigue * 0.16 - hesolSuppressionCost * 0.12)
    : 0.3;
  const inhibition = pfcOn
    ? clamp01(
        prev.prefrontal.inhibition * 0.58 +
          nextTokens['ανασταλτικη-συνενοηση'].activation * 0.36 +
          (mode === 'entangled-silence' ? 0.16 : 0) +
          (interhemisphericTension > 0.45 ? 0.08 : 0) +
          (hesol ? (hesolSelfControl - 0.5) * 0.14 - Math.max(0, hesolImpulsivity - 0.55) * 0.2 : 0),
      )
    : 0;
  const horizon = pfcOn ? clamp01(0.25 + focus * 0.55 - threat * 0.2 + (leftChannelOn ? leftSemanticCoherence * 0.1 : 0)) : 0.1;

  // 10. Unified Action Intent Scoring (Left + Right + MetaSyntax + DialecticField + Mirror + Predictive + Proposals)
  const timberNeed = stimulus.hasTimberRate ? clamp01(1 - stimulus.localTimber / 95) : 0;
  const stoneNeed = stimulus.hasStoneRate ? clamp01(1 - stimulus.localStone / 90) : 0;
  const waterNeed = stimulus.hasWaterRate ? clamp01(1 - (stimulus.localWater ?? 80) / 110) : 0;
  const canCraft = (stimulus.workshopLevel ?? 0.45) > 0.3 && stimulus.localTimber >= 14 && stimulus.localStone >= 10 && (stimulus.localTools ?? 0) < 16;

  const forageFloor = stimulus.localGrain < 30 ? 0.32 : stimulus.localGrain < 50 ? 0.14 : 0.04;
  const modeSocialBonus = mode === 'polyphonic-state' ? 0.24 : mode === 'meta-token-overlap' ? 0.12 : 0;
  const modeObserveBonus = mode === 'perceptive-dialectics' ? 0.22 : mode === 'nonverbal-reflection' ? 0.14 : 0;
  const modeSilencePenalty = mode === 'entangled-silence' ? 0.18 : 0;

  const socialConverseCurve =
    -0.35 + 0.82 * clamp01(socialStrength * (0.45 + 0.55 * socialAccessibility));
  const ownAgg = clamp01(subject.aggression ?? 0.25);
  const fairScore =
    fairAttraction > 0.08 || stimulus.fairOpenNearby
      ? 0.22 + fairAttraction * 0.56 + nextTokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.28 + mirrorTrustRead * 0.16 + modeSocialBonus
      : -1.0;

  const scores: Record<SharedIntent['actionKind'], number> = {
    rest: stimulus.fatigue * 1.15 + (1 - stimulus.energy) * 0.6 + nextTokens['ανασταλτικη-συνενοηση'].activation * 0.24 + (1 - motorReadiness) * 0.22,
    'seek-shelter': coldPressure * 1.1 + (1 - spatialClarity) * 0.32,
    forage: scarcityPressure * 0.88 + hungerPressure * 0.68 + thirstPressure * 0.22 + (subject.experience.forage ?? 0) * 0.14 + forageFloor,
    'fell-timber': stimulus.hasTimberRate ? timberNeed * 0.85 + 0.32 + (subject.experience['fell-timber'] ?? 0) * 0.14 + affordanceScore * 0.1 : -1.0,
    'quarry-stone': stimulus.hasStoneRate ? stoneNeed * 0.82 + 0.28 + (subject.experience['quarry-stone'] ?? 0) * 0.14 + affordanceScore * 0.1 : -1.0,
    'draw-water': stimulus.hasWaterRate ? waterNeed * 0.78 + thirstPressure * 0.42 + 0.2 + (subject.experience['draw-water'] ?? 0) * 0.12 : -1.0,
    'craft-tools': canCraft ? 0.38 + ((stimulus.localTools ?? 0) < 6 ? 0.34 : 0.06) + focus * 0.22 + horizon * 0.12 + (subject.experience['craft-tools'] ?? 0) * 0.14 : -1.0,
    'tend-beacon': stimulus.beaconFuelLow && stimulus.localTimber >= 2 ? 0.96 + nextTokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.28 : -1.0,
    'repair-road': stimulus.wornRoadNearby && stimulus.localTimber >= 2 ? 0.56 + focus * 0.24 + horizon * 0.14 + (subject.experience['repair-road'] ?? 0) * 0.12 : -1.0,
    'escort-envoy': stimulus.isEnvoy ? 1.8 : -1.0,
    'pilot-transport': stimulus.pilotingTransport ? 1.9 : -1.0,
    'trade-fair': fairScore,
    migrate: stimulus.migrating ? 1.75 : -1.0,
    haul: (stimulus.localGrain > 30 || stimulus.localTimber > 24 ? 0.34 : 0.14) + (subject.experience.haul ?? 0) * 0.16 + nextTokens['αορατη-πυκνωση-επικοινωνιας'].activation * 0.18,
    build: (stimulus.localTimber > 18 && stimulus.localStone > 10 ? 0.46 : 0.12) + (subject.experience.build ?? 0) * 0.16 + nextTokens['προλεκτικη-κοινοτητα-υφης'].activation * 0.18 + horizon * 0.16,
    observe: (1 - spatialClarity) * 0.42 + perceptualAmbiguity * 0.36 + nextTokens['πολυεστιακη-ημιφωτιση'].activation * 0.34 + (subject.experience.observe ?? 0) * 0.12 + modeObserveBonus + mirrorUncertainty * 0.14 + interhemisphericTension * 0.18,
    converse:
      socialConverseCurve +
      nextTokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.34 +
      nextTokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation * 0.24 +
      mirrorTrustRead * 0.22 -
      mirrorThreatDelta * 0.28 +
      modeSocialBonus -
      modeSilencePenalty +
      (contactFeasibility - 0.5) * 0.18,
    deliver: stimulus.pendingMandateKind === 'report' ? 0.78 : (subject.carriedMessageIds.length > 0 ? 1.55 : -0.5),
    patrol:
      nextTokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.28 +
      (subject.experience.patrol ?? 0) * 0.18 +
      threat * (0.24 + ownAgg * 0.28) +
      threatRelevance * threatAccessibility * (0.18 + ownAgg * 0.34) +
      mirrorThreatDelta * 0.24,
    withdraw:
      threat * 0.64 +
      threatStrength * threatRelevance * (0.28 - ownAgg * 0.16) +
      retreatAllyCue * 0.2 +
      inhibition * 0.24 +
      mirrorThreatDelta * 0.24 +
      Math.max(0, -valence) * 0.24 +
      (retreatFeasibility - 0.5) * 0.16 -
      0.18,
  };

  // Multi-object spatial competition subtly boosts the suggested actions of top competing percepts
  if (stimulus.spatialPercepts && stimulus.spatialPercepts.length > 0) {
    for (let pi = 0; pi < Math.min(3, stimulus.spatialPercepts.length); pi++) {
      const p = stimulus.spatialPercepts[pi];
      if (!p.suggestedAction || !(p.suggestedAction in scores) || scores[p.suggestedAction] <= -0.95) continue;
      const rankWeight = pi === 0 ? 0.32 : pi === 1 ? 0.16 : 0.08;
      scores[p.suggestedAction] += p.effectivePull * rankWeight;
    }
  }

  // Apply Left Channel, Right Channel, and Active MetaSyntax biases BEFORE PFC arbitration!
  const applyChannelBias = (biasMap: Partial<Record<SharedIntent['actionKind'], number>>, scale: number) => {
    for (const [k, delta] of Object.entries(biasMap)) {
      const actKey = k as SharedIntent['actionKind'];
      if (typeof delta === 'number' && actKey in scores && scores[actKey] > -0.95) {
        scores[actKey] += delta * scale;
      }
    }
  };
  const leftWeight = leftChannelOn ? (rightChannelOn ? clamp01(0.45 + leftSemanticCoherence * 0.25 - bodyUrgency * 0.2) : 1) : 0;
  const rightWeight = rightChannelOn ? (leftChannelOn ? clamp01(1 - leftWeight) : 1) : 0;

  if (leftChannelOn) applyChannelBias(leftPacket.preferredActionBias, 0.55 + leftWeight * 0.45);
  if (rightChannelOn) applyChannelBias(rightPacket.preferredActionBias, 0.55 + rightWeight * 0.45);
  if (metaSyntaxOn) applyChannelBias(metaSyntaxResult.actionBias, 0.78);

  // HESOL emotional action tendencies (bounded motivational shifts — never bypasses PFC!)
  if (hesol) {
    const hesolBias: Partial<Record<SharedIntent['actionKind'], number>> = {};
    if (hesolApproach > 0.35 && socialStrength > 0.12) {
      hesolBias.converse = (hesolBias.converse ?? 0) + hesolApproach * 0.22;
      if (fairAttraction > 0.08 || stimulus.fairOpenNearby) {
        hesolBias['trade-fair'] = (hesolBias['trade-fair'] ?? 0) + hesolApproach * 0.2;
      }
    }
    if (hesolAvoid > 0.42) {
      hesolBias.withdraw = (hesolBias.withdraw ?? 0) + hesolAvoid * 0.22;
      hesolBias.rest = (hesolBias.rest ?? 0) + hesolAvoid * 0.14;
    }
    for (const es of hesol.states) {
      if (es.intensity < 0.25) continue;
      if (es.kind === 'inspiration' || es.kind === 'pride') {
        hesolBias['craft-tools'] = (hesolBias['craft-tools'] ?? 0) + es.intensity * 0.18;
        hesolBias.build = (hesolBias.build ?? 0) + es.intensity * 0.14;
      } else if (es.kind === 'loneliness' || es.kind === 'belonging' || es.kind === 'infatuation' || es.kind === 'attachment') {
        hesolBias.converse = (hesolBias.converse ?? 0) + es.intensity * 0.22;
      } else if (es.kind === 'grief' || es.kind === 'depression' || es.kind === 'emotional_exhaustion') {
        hesolBias.rest = (hesolBias.rest ?? 0) + es.intensity * 0.22;
        hesolBias.withdraw = (hesolBias.withdraw ?? 0) + es.intensity * 0.14;
      } else if (es.kind === 'prolonged_anxiety') {
        hesolBias.observe = (hesolBias.observe ?? 0) + es.intensity * 0.18;
        hesolBias.patrol = (hesolBias.patrol ?? 0) + es.intensity * 0.12;
      }
    }
    applyChannelBias(hesolBias, 0.72);
  }

  // Bias by memory of recent self-caused failures (FeedbackLoop carryover with causal attribution!)
  const recentSelfFail = memoryEnabled
    ? prev.lastFeedback.slice(-4).filter((f) => f.divergence < -0.22 && f.selfCaused !== false).length
    : 0;
  const recentExtFail = memoryEnabled
    ? prev.lastFeedback.slice(-4).filter((f) => f.divergence < -0.22 && f.selfCaused === false).length
    : 0;
  if (recentSelfFail >= 2) {
    scores.observe += 0.22;
    scores.withdraw += 0.16;
    scores[prev.sharedIntent.actionKind] -= 0.26;
  } else if (recentExtFail >= 1) {
    // External surprise triggers heightened vigilance without falsely discarding a valid economic action
    scores.observe += 0.2;
    scores.patrol += 0.12;
  }

  // Factor pending indirect mandate — never guaranteed!
  let origin: SharedIntent['origin'] = stimulus.inCrisis ? 'crisis' : 'autonomous';
  if (stimulus.pendingMandateKind) {
    const mandateAffinity =
      (stimulus.pendingMandateTrust ?? 0.5) * 0.52 +
      normPressure * 0.2 +
      opportunity * 0.26 -
      stimulus.fatigue * 0.42 -
      conflictLoad * 0.25;
    if (mandateAffinity > 0.18) {
      const mapped: Record<NonNullable<RzxStimulus['pendingMandateKind']>, SharedIntent['actionKind']> = {
        gather: 'forage',
        deliver: 'haul',
        scout: 'observe',
        build: 'build',
        beacon: 'tend-beacon',
        report: 'deliver',
        expedition: 'build',
      };
      scores[mapped[stimulus.pendingMandateKind]] += 0.72 + mandateAffinity * 0.4;
      origin = 'mandate';
    }
  }

  // Factor queued IntentProposals from external modules (Action Cards, Social Cards, JointPlans, Directives)
  let winningProposal: IntentProposal | undefined;
  let winningProposalBonus = -999;
  for (const prop of pendingProposals) {
    const propScore =
      prop.priority * 0.55 +
      prop.urgency * 0.45 +
      prop.confidence * 0.2 -
      prop.risk * (pfcOn ? 0.24 + inhibition * 0.28 : 0.05) +
      (prop.isReflex ? 0.65 : 0);
    if (prop.actionKind in scores) {
      // Allow proposal to compete cleanly against autonomous drives
      const baseFloor = scores[prop.actionKind] <= -0.95 ? 0.1 : scores[prop.actionKind];
      scores[prop.actionKind] = baseFloor + Math.max(0, propScore * 0.55);
      if (propScore > winningProposalBonus) {
        winningProposalBonus = propScore;
        winningProposal = prop;
      }
    }
  }

  // Apply bounded Predictive Cognition branch adjustments BEFORE PFC ranking & override!
  if (stimulus.predictionAdjustments) {
    for (const [k, delta] of Object.entries(stimulus.predictionAdjustments)) {
      const actKey = k as SharedIntent['actionKind'];
      if (typeof delta === 'number' && actKey in scores && scores[actKey] > -0.95) {
        scores[actKey] += Math.max(-0.45, Math.min(0.45, delta));
      }
    }
  }

  // Rank competing intents (impulse BEFORE PFC inhibition; bounded low-amplitude tie-break jitter so spatial gradients dominate)
  const rankedIntents = (Object.entries(scores) as [SharedIntent['actionKind'], number][])
    .map(([action, score]) => {
      const jitter = (deterministicNoise(seed + Math.floor(stimulus.tick / 3) * 0.17 + hashString(action)) - 0.5) * 0.036;
      return { action, score: Number((score + jitter).toFixed(3)) };
    })
    .sort((a, b) => b.score - a.score);

  const pfcImpulseAction = rankedIntents[0].action;
  let bestAction = pfcImpulseAction;
  let pfcInhibited = false;
  let pfcReason = 'PFC подтвердил первичный импульс';

  // Real PFC override: inhibit impulsive risky/exhausting actions under high threat, mirror danger, or dialectic/interhemispheric conflict!
  if (pfcOn) {
    const isRiskyExternal =
      bestAction === 'haul' ||
      bestAction === 'build' ||
      bestAction === 'quarry-stone' ||
      bestAction === 'fell-timber' ||
      bestAction === 'trade-fair' ||
      (coEvo?.homeostaticDialecticField && (bestAction === 'forage' || bestAction === 'patrol'));
    const isSocialApproach = bestAction === 'converse';
    const conflictGate = coEvo?.homeostaticDialecticField ? 0.44 : 0.58;
    const threatGate = coEvo?.homeostaticDialecticField ? 0.4 : 0.6;
    const fatigueGate = coEvo?.homeostaticDialecticField ? 0.68 : 0.82;
    const combinedConflict = Math.max(field.conflictEnergy, interhemisphericTension);

    if (isSocialApproach && mirrorOn && mirrorThreatDelta > 0.55 && inhibition > 0.42) {
      bestAction = threat > 0.5 ? 'withdraw' : 'observe';
      pfcInhibited = true;
      pfcReason = `PFC подавил сближение: mirrorThreat=${mirrorThreatDelta.toFixed(2)}, inhibition=${inhibition.toFixed(2)}`;
    } else if (isRiskyExternal && stimulus.fatigue > fatigueGate && inhibition > 0.35) {
      bestAction = 'rest';
      pfcInhibited = true;
      pfcReason = `PFC подавил тяжёлый труд при усталости=${stimulus.fatigue.toFixed(2)}`;
    } else if (
      isRiskyExternal &&
      combinedConflict > conflictGate &&
      (threat > threatGate || (coEvo?.homeostaticDialecticField && inhibition > 0.58) || spatialClarity < 0.32) &&
      horizon > 0.32
    ) {
      bestAction = 'observe';
      pfcInhibited = true;
      pfcReason = `PFC приостановил импульс из-за конфликта=${combinedConflict.toFixed(2)}, угр=${threat.toFixed(2)}, ясн=${spatialClarity.toFixed(2)}`;
    }
  }
  if (timing) timing.pfc = (timing.pfc ?? 0) + (nowMs() - tPfc0);

  const channelAlignment = clamp01(1 - conflictLoad * 0.48 - interhemisphericTension * 0.35 - (mode === 'translogical' ? 0.16 : 0));
  const gestureMap: Record<SharedIntent['actionKind'], SharedIntent['gesture']> = {
    forage: 'point',
    'fell-timber': 'point',
    'quarry-stone': 'point',
    'draw-water': 'point',
    'craft-tools': 'point',
    'tend-beacon': 'lantern-raise',
    'repair-road': 'point',
    'escort-envoy': 'beckon',
    'pilot-transport': 'guard',
    'trade-fair': 'nod',
    migrate: 'shrug',
    haul: 'beckon',
    build: 'point',
    observe: 'lantern-raise',
    converse: 'nod',
    deliver: 'beckon',
    rest: 'pause',
    patrol: 'guard',
    'seek-shelter': 'pause',
    withdraw: 'shrug',
  };

  // Merge pre-decision Left concepts with chosen action lexicon (Left channel already participated BEFORE decision!)
  const conceptEntry = ACTION_CONCEPT_LEXICON[bestAction];
  const activeConcepts = leftChannelOn
    ? Array.from(
        new Set([
          ...leftPacket.activeConcepts.slice(0, 2),
          conceptEntry.words[0],
          scarcityPressure > 0.45 ? 'дефицит' : conceptEntry.words[1],
          spatialClarity < 0.55 ? 'полутень' : RESONANT_TOKEN_GLOSS[dominantToken].split(' ')[0],
        ]),
      ).slice(0, 5)
    : [conceptEntry.words[0], conceptEntry.words[1]];

  const matchedProposal = winningProposal && winningProposal.actionKind === bestAction ? winningProposal : undefined;
  const finalOrigin: SharedIntent['origin'] = matchedProposal ? matchedProposal.origin : origin;

  // Bind spatial target coherently to the winning competing percept when no external proposal overrides it
  let resolvedTargetPos: Vec2 = matchedProposal?.targetPos ?? stimulus.targetHubPos;
  let resolvedTargetId: string | undefined = matchedProposal?.targetId ?? stimulus.targetHubId;
  if (!matchedProposal?.targetPos) {
    if (bestAction === 'withdraw' && domThreat) {
      const dx = subject.pos.x - domThreat.pos.x;
      const dz = subject.pos.z - domThreat.pos.z;
      const len = Math.max(0.5, Math.hypot(dx, dz));
      resolvedTargetPos = {
        x: subject.pos.x + (dx / len) * 20 + (stimulus.targetHubPos.x - subject.pos.x) * 0.25,
        z: subject.pos.z + (dz / len) * 20 + (stimulus.targetHubPos.z - subject.pos.z) * 0.25,
      };
      resolvedTargetId = stimulus.targetHubId;
    } else if (bestAction === 'patrol' && domThreat && domThreat.perceptualStrength >= 0.25 && ownAgg >= 0.42) {
      resolvedTargetPos = { ...domThreat.pos };
      resolvedTargetId = domThreat.id;
    } else if (bestAction === 'trade-fair' && domOpp && domOpp.kind === 'fair') {
      resolvedTargetPos = { ...domOpp.pos };
      resolvedTargetId = domOpp.id;
    } else if (bestAction === 'converse' && domSocial && domSocial.kind === 'social_npc') {
      resolvedTargetPos = { ...domSocial.pos };
      resolvedTargetId = domSocial.id;
    } else if (bestAction === 'observe' && domPercept && domPercept.perceptualStrength >= 0.16) {
      // Keep cautious standoff distance while orienting toward the observed percept
      const dx = domPercept.pos.x - subject.pos.x;
      const dz = domPercept.pos.z - subject.pos.z;
      const d = Math.max(0.5, Math.hypot(dx, dz));
      const standoff = domPercept.valencePolarity < -0.2 ? 16 : 8;
      if (d > standoff + 2) {
        resolvedTargetPos = {
          x: domPercept.pos.x - (dx / d) * standoff,
          z: domPercept.pos.z - (dz / d) * standoff,
        };
      } else {
        resolvedTargetPos = { ...subject.pos };
      }
      resolvedTargetId = domPercept.id;
    } else if (
      domOpp &&
      (bestAction === 'forage' || bestAction === 'build' || bestAction === 'tend-beacon' || bestAction === 'seek-shelter') &&
      domOpp.effectivePull >= 0.22
    ) {
      resolvedTargetPos = { ...domOpp.pos };
      resolvedTargetId = domOpp.id;
    }
  }

  // Synchronize observable SharedIntent.gesture with HESOL nonverbal displayed gesture when intense
  let resolvedGesture: SharedIntent['gesture'] = gestureMap[bestAction];
  if (ucolNonverbalOn && hesol && hesol.nonverbal.intensity >= 0.42) {
    const dg = hesol.nonverbal.gestureIntent;
    if (dg === 'wave' || dg === 'beckon' || dg === 'hug' || dg === 'touch') resolvedGesture = 'beckon';
    else if (dg === 'guard' || dg === 'push_away') resolvedGesture = 'guard';
    else if (dg === 'nod' || dg === 'applaud') resolvedGesture = 'nod';
    else if (dg === 'lantern_raise') resolvedGesture = 'lantern-raise';
    else if (dg === 'shrug' || dg === 'scoff') resolvedGesture = 'shrug';
    else if (dg === 'pause') resolvedGesture = 'pause';
  }

  const sharedIntent: SharedIntent = {
    id: matchedProposal ? matchedProposal.id : `int-${stimulus.tick}-${subject.id}`,
    goal: matchedProposal ? matchedProposal.goal : `${actionLabelRu(bestAction)} (${mode})`,
    actionKind: bestAction,
    targetPos: resolvedTargetPos,
    targetId: resolvedTargetId,
    speechDraft: '',
    gesture: resolvedGesture,
    channelAlignment,
    confidence: clamp01(0.32 + focus * 0.42 + spatialClarity * 0.14 - conflictLoad * 0.22),
    origin: finalOrigin,
    intentCategory: matchedProposal?.intentCategory,
    proposalId: matchedProposal?.id,
    proposerModule: matchedProposal?.proposerModule ?? 'rzx-core',
    cardId: matchedProposal?.cardId,
    socialCardId: matchedProposal?.socialCardId,
    jointPlanId: matchedProposal?.jointPlanId,
    isReflex: matchedProposal?.isReflex ?? false,
    interruptible: matchedProposal?.interruptible ?? true,
    expectedOutcome: matchedProposal?.expectedOutcome ?? clamp01(0.5 + opportunity * 0.35 - threat * 0.2),
    priority: matchedProposal?.priority ?? 0.5,
    risk: matchedProposal?.risk ?? clamp01(threat * 0.6),
  };

  // Finalize intent node label on the ALREADY-EVALUATED active MetaSyntax graph
  const finalMetaSyntaxNodes = metaSyntaxResult.nodes.map((node) =>
    node.id === 'intent-main'
      ? { ...node, label: actionLabelRu(bestAction), weight: clamp01(0.45 + nextTokens[dominantToken].activation * 0.45) }
      : node,
  );

  const lastSynthesis: HemisphericSynthesis = {
    tick: stimulus.tick,
    leftWeight: Number(leftWeight.toFixed(3)),
    rightWeight: Number(rightWeight.toFixed(3)),
    interhemisphericTension: Number(interhemisphericTension.toFixed(3)),
    metaSyntaxCoherence: Number(metaSyntaxResult.coherence.toFixed(3)),
    metaSyntaxContradiction: Number(metaSyntaxResult.contradiction.toFixed(3)),
    dominantBiasSummary: `L=${leftPacket.activeConcepts.slice(0, 2).join('/')} | R=clar:${spatialClarity.toFixed(2)},mot:${motorReadiness.toFixed(2)}`,
    resolvedConflictNote:
      interhemisphericTension > 0.35
        ? `напряжение каналов (${interhemisphericTension.toFixed(2)}) → ${actionLabelRu(bestAction)}`
        : `согласованный синтез → ${actionLabelRu(bestAction)}`,
  };

  const keepLockedPlan =
    Boolean(prev.activeExecutionPlan) &&
    prev.activeExecutionPlan!.status === 'active' &&
    prev.activeExecutionPlan!.interruptible === false &&
    !sharedIntent.isReflex &&
    finalOrigin !== 'crisis' &&
    bestAction !== 'withdraw' &&
    bestAction !== 'seek-shelter';

  const nextExecutionPlan: ExecutionPlan = keepLockedPlan
    ? {
        ...prev.activeExecutionPlan!,
        lastUpdatedTick: stimulus.tick,
      }
    : {
        intentId: sharedIntent.id,
        proposalId: matchedProposal?.id,
        proposerModule: sharedIntent.proposerModule ?? 'rzx-core',
        actionKind: bestAction,
        intentCategory: sharedIntent.intentCategory ?? 'work',
        targetPos: sharedIntent.targetPos,
        targetId: sharedIntent.targetId,
        targetHubId: matchedProposal?.targetHubId ?? stimulus.targetHubId,
        cardId: matchedProposal?.cardId,
        socialCardId: matchedProposal?.socialCardId,
        jointPlanId: matchedProposal?.jointPlanId,
        startedTick: stimulus.tick,
        expectedDurationTicks: matchedProposal?.expectedDurationTicks ?? 20,
        expectedOutcome: sharedIntent.expectedOutcome ?? 0.65,
        interruptible: sharedIntent.interruptible ?? true,
        isReflex: Boolean(sharedIntent.isReflex),
        status: 'active',
        lastUpdatedTick: stimulus.tick,
        note: matchedProposal?.motivationBasis ?? lastSynthesis.resolvedConflictNote,
      };

  const decisionTrace: RzxDecisionTrace = {
    tick: stimulus.tick,
    stimulusSummary: `E=${stimulus.energy.toFixed(2)} G=${Math.round(stimulus.localGrain)} T=${threat.toFixed(2)} O=${opportunity.toFixed(2)} V=${spatialClarity.toFixed(2)}`,
    perceivedEvents: stimulus.perceivedEvents ?? [],
    retrievedMemoryIds,
    retrievedMemorySummaries,
    activatedMemes,
    activeMode: mode,
    modeEffect: MODE_EFFECT_DESCRIPTION[mode],
    appliedOperators: opTrace,
    dialecticConflict: Number(field.conflictEnergy.toFixed(3)),
    dialecticCoherence: Number(field.coherence.toFixed(3)),
    dialecticSynthesis: field.dominantSynthesis,
    suppressedTokens: field.suppressedIds,
    collapsedTokens: field.collapsedIds,
    echoedTokens: field.echoIds,
    mirrorSummary,
    pfcImpulseAction,
    pfcFinalAction: bestAction,
    pfcInhibited,
    pfcReason,
    competingIntents: rankedIntents.slice(0, 5).map((r) => ({
      action: r.action,
      score: r.score,
      reason: r.action === bestAction ? (pfcInhibited ? pfcReason : 'выбран по суммарному мотиву') : 'уступил в конкуренции',
    })),
    chosenIntent: bestAction,
    chosenOrigin: finalOrigin,
    lastFeedbackDelta: prev.lastFeedback.length > 0 ? prev.lastFeedback[prev.lastFeedback.length - 1].divergence : undefined,
    lastFeedbackNote: prev.lastFeedback.length > 0 ? prev.lastFeedback[prev.lastFeedback.length - 1].note : undefined,
    causalChain: [
      `L(${leftChannelOn ? leftPacket.activeConcepts.slice(0, 2).join(',') : 'off'}) ↔ R(${rightChannelOn ? `clar=${spatialClarity.toFixed(2)},mot=${motorReadiness.toFixed(2)}` : 'off'})`,
      `MetaSyntax(${metaSyntaxOn ? `coh=${metaSyntaxResult.coherence.toFixed(2)},mods=${metaSyntaxResult.tokenModifiers.length}` : 'off'})`,
      retrievedMemories.length > 0 ? `память(${retrievedMemories.length})` : 'память(пусто)',
      activatedMemes.length > 0 ? `мемы(${activatedMemes.join(',')})` : 'мемы(0)',
      `DialecticField[${field.dominantSynthesis}, conflict=${field.conflictEnergy.toFixed(2)}]`,
      hesol ? `HESOL(${hesolDomLabel}, reg=${hesol.regulation.strategy}, val=${hesolValence.toFixed(2)})` : 'HESOL(off)',
      mirrorSummary.length > 0 ? `Mirror(${mirrorSummary[0]})` : 'Mirror(нет контакта)',
      stimulus.predictionSummary ? `Forecast(${stimulus.predictionSummary})` : 'Forecast(нет веток)',
      pfcInhibited ? `PFC OVERRIDE: ${pfcImpulseAction}→${bestAction}` : `PFC OK: ${bestAction}`,
    ],
  };

  // Clear consumed signals & matched proposal cleanly
  const remainingProposals = matchedProposal
    ? pendingProposals.filter((p) => p.id !== matchedProposal.id)
    : pendingProposals;

  const nextState: RzxState = {
    ...prev,
    mode,
    activeOperators: appliedOperators,
    tokens: nextTokens,
    metaSyntax: finalMetaSyntaxNodes,
    limbic: { valence, arousal, threat, opportunity },
    limbicDetail,
    prefrontal: { focus, inhibition, horizon, conflictLoad },
    leftChannel: {
      ...prev.leftChannel,
      semanticCoherence: leftSemanticCoherence,
      activeConcepts: (() => {
        const activeDos = prev.searchState?.dossiers.find((d) => d.status === 'active');
        if (!activeDos) return activeConcepts;
        const tag = `поиск:${activeDos.targetLabel.slice(0, 18)}`;
        return activeConcepts.includes(tag) ? activeConcepts : [tag, ...activeConcepts].slice(0, 6);
      })(),
    },
    rightChannel: {
      spatialClarity,
      affordanceScore,
      motorReadiness,
    },
    leftPacket,
    rightPacket,
    lastSynthesis,
    mirror: nextMirror,
    sharedIntent,
    activeExecutionPlan: nextExecutionPlan,
    pendingSignals: [], // drained into Limbic appraisal
    pendingProposals: remainingProposals,
    attentionLoad,
    dialecticField: field,
    lastDecisionTrace: decisionTrace,
    cardOutcomeMemory: prev.cardOutcomeMemory ?? {},
  };

  const tUtter0 = timing ? nowMs() : 0;
  const utterance = produceUtterance(sharedIntent, nextState, stimulus, seed);
  sharedIntent.speechDraft = utterance;
  if (timing) timing.leftChannel = (timing.leftChannel ?? 0) + (nowMs() - tUtter0);

  const shouldSpeak =
    stimulus.pendingMandateText !== undefined ||
    bestAction === 'converse' ||
    stimulus.tick - prev.lastUtteranceTick > 18 + (seed % 14);

  if (shouldSpeak) {
    nextState.lastUtterance = utterance;
    nextState.lastUtteranceTick = stimulus.tick;
  }

  return {
    state: nextState,
    utterance: shouldSpeak ? utterance : null,
    decisionSummary: `${mode} [${appliedOperators.join('+')}] → ${actionLabelRu(bestAction)}`,
    appliedOperators,
    dominantToken,
  };
}

/**
 * FeedbackLoop update: compares expected vs actual action result, adjusting
 * emotional state, confidence, MetaSyntax weights, DialecticField echoes, and learned
 * ResonantToken biases — with causal attribution (self-caused vs external surprise!).
 */
export function applyFeedbackLoop(
  rzx: RzxState,
  tick: number,
  expectedOutcome: number,
  actualOutcome: number,
  note: string,
  feedbackEnabled: boolean,
  attribution?: FeedbackAttribution,
): RzxState {
  if (!feedbackEnabled) return rzx;

  const divergence = clamp11(actualOutcome - expectedOutcome);
  const selfCaused = attribution ? attribution.selfCaused : true;
  // External surprise modulates emotion moderately without blaming the chosen action unfairly
  const emotionalShift = divergence * (selfCaused ? 0.35 : 0.24);

  const record: FeedbackRecord = {
    tick,
    expectedOutcome,
    actualOutcome,
    divergence,
    emotionalShift,
    note,
    outcomeKind: attribution?.outcomeKind,
    selfCaused,
    externalFactor: attribution?.externalFactor,
    actionKind: attribution?.actionKind ?? rzx.sharedIntent.actionKind,
    intentCategory: attribution?.intentCategory ?? rzx.sharedIntent.intentCategory,
  };

  // Shift biases of the currently strongest tokens based on outcome surprise (attenuated when externally caused!)
  const biasScale = selfCaused ? 0.08 : 0.03;
  const tokens = { ...rzx.tokens };
  RESONANT_TOKEN_IDS.forEach((id) => {
    const t = tokens[id];
    const influence = (t.activation - 0.35) * divergence * biasScale;
    tokens[id] = {
      ...t,
      bias: Math.max(-0.5, Math.min(0.5, t.bias + influence)),
    };
  });

  const lastFeedback = [...rzx.lastFeedback.slice(-7), record];

  // Propagate real FeedbackLoop echo & PFC inhibition adjustment into DialecticField
  let nextField = rzx.dialecticField;
  if (nextField) {
    nextField = {
      ...nextField,
      nodes: { ...nextField.nodes },
      modifiers: nextField.modifiers.slice(),
    };
    const domId = nextField.dominantTokenId;
    if (divergence < -0.2) {
      if (selfCaused) {
        echo(nextField, ['ανασταλτικη-συνενοηση', 'πολυεστιακη-ημιφωτιση'], Math.min(0.65, Math.abs(divergence) * 0.85), tick, 'feedback:negative-self');
      } else {
        // External surprise heightens watchfulness & entropy awareness rather than self-inhibition
        echo(nextField, ['πολυεστιακη-ημιφωτιση', 'εντροπικη-πληροφορικοτητα-καθρεπτισμου'], Math.min(0.6, Math.abs(divergence) * 0.78), tick, 'feedback:external-surprise');
      }
    } else if (divergence > 0.2) {
      echo(nextField, [domId], Math.min(0.55, divergence * 0.75), tick, 'feedback:positive');
    }
  }

  const nextInhibition =
    divergence < -0.25 && selfCaused
      ? clamp01(rzx.prefrontal.inhibition + Math.min(0.14, Math.abs(divergence) * 0.18))
      : clamp01(rzx.prefrontal.inhibition - (divergence > 0.25 ? 0.04 : 0));

  const nextTrace = rzx.lastDecisionTrace
    ? {
        ...rzx.lastDecisionTrace,
        lastFeedbackDelta: Number(divergence.toFixed(3)),
        lastFeedbackNote: note,
      }
    : undefined;

  return {
    ...rzx,
    tokens,
    limbic: {
      ...rzx.limbic,
      valence: clamp11(rzx.limbic.valence + emotionalShift),
      threat: clamp01(rzx.limbic.threat + (divergence < 0 ? -divergence * (selfCaused ? 0.25 : 0.3) : -0.04)),
      opportunity: clamp01(rzx.limbic.opportunity + (divergence > 0 ? divergence * 0.22 : selfCaused ? -0.03 : -0.01)),
    },
    prefrontal: {
      ...rzx.prefrontal,
      inhibition: nextInhibition,
    },
    sharedIntent: {
      ...rzx.sharedIntent,
      confidence: clamp01(rzx.sharedIntent.confidence + divergence * (selfCaused ? 0.16 : 0.08)),
    },
    lastFeedback,
    dialecticField: nextField,
    lastDecisionTrace: nextTrace,
  };
}

/**
 * Unified RZX deliberation for raid / conflict choices (replaces raw energy<0.78 bypass!).
 * Preserves full species conflict potential (humans, orcs, undead, elves) while requiring
 * coherent cognitive evaluation across hunger, local grain, Mirror threat/trust, PFC
 * inhibition/horizon, DialecticField tension, memories of past raids, and diplomacy.
 */
export function evaluateRzxRaidOrConflictDeliberation(
  actor: Subject,
  targetHubId: string,
  targetGrain: number,
  diplomacyStance: string | undefined,
  trustToTarget: number,
  targetStrengthRatio: number, // >1 means target stronger
  memoryEnabled: boolean,
  pfcEnabled = true,
  mirrorEnabled = true,
): { allowRaid: boolean; chosenStrategy: 'raid' | 'forage' | 'trade' | 'migrate' | 'withdraw'; scoreRaid: number; scorePeace: number; reason: string } {
  const rzx = actor.rzx;
  const sp = actor.species ?? actor.biology?.species ?? 'human';
  const hunger = clamp01(1 - actor.energy);
  const pastRaidFails = memoryEnabled
    ? rzx.lastFeedback.slice(-5).filter((f) => f.note.includes('рейд') && f.divergence < -0.15).length
    : 0;
  const mirrorEst = mirrorEnabled ? rzx.mirror[targetHubId] : undefined;
  const perceivedTrust = mirrorEst ? mirrorEst.perceivedTrustworthiness : trustToTarget;
  const isAtWar = diplomacyStance === 'war';

  const dialecticConflict = rzx.dialecticField?.conflictEnergy ?? 0;
  const inhib = pfcEnabled ? rzx.prefrontal.inhibition : 0;
  const horizon = pfcEnabled ? rzx.prefrontal.horizon : 0.1;

  // Raid appeal retains full aggression/desperation/species drive — NOT artificially nerfed!
  const scoreRaid =
    (isAtWar ? 0.52 : 0) +
    (actor.aggression ?? 0.25) * 0.62 +
    hunger * 0.44 +
    clamp01(targetGrain / 60) * 0.2 -
    perceivedTrust * 0.38 -
    Math.max(0, targetStrengthRatio - 0.85) * 0.34 * (0.5 + horizon) -
    pastRaidFails * 0.24 -
    inhib * 0.28 -
    (sp === 'elf' ? 0.12 : 0);

  const scorePeace =
    perceivedTrust * 0.42 +
    (rzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.36) +
    inhib * 0.24 +
    horizon * 0.2 +
    dialecticConflict * 0.12 +
    pastRaidFails * 0.2;

  const allowRaid = isAtWar ? scoreRaid > 0.28 : scoreRaid > scorePeace + 0.14 && scoreRaid >= 0.42;
  if (allowRaid) {
    return {
      allowRaid: true,
      chosenStrategy: 'raid',
      scoreRaid: Number(scoreRaid.toFixed(3)),
      scorePeace: Number(scorePeace.toFixed(3)),
      reason: isAtWar
        ? `RZX одобрил набег (война, raid=${scoreRaid.toFixed(2)})`
        : `RZX выбрал набег (${scoreRaid.toFixed(2)} > ${scorePeace.toFixed(2)})`,
    };
  }
  const chosenStrategy: 'forage' | 'trade' | 'migrate' | 'withdraw' =
    perceivedTrust > 0.45 ? 'trade' : actor.energy < 0.38 ? 'forage' : targetStrengthRatio > 1.25 ? 'withdraw' : 'migrate';
  return {
    allowRaid: false,
    chosenStrategy,
    scoreRaid: Number(scoreRaid.toFixed(3)),
    scorePeace: Number(scorePeace.toFixed(3)),
    reason: `PFC/Mirror предпочёл «${chosenStrategy}» (peace=${scorePeace.toFixed(2)} vs raid=${scoreRaid.toFixed(2)})`,
  };
}

/**
 * Mutate a memory summary slightly when transmitted across subjects (rumor drift).
 */
export function mutateRumorText(original: string, hopCount: number, seed: number): { text: string; mutated: boolean } {
  const driftRoll = deterministicNoise(seed + hopCount * 41.9);
  if (driftRoll < 0.42) {
    return { text: original, mutated: false };
  }
  const distortions = [
    (s: string) => s.replace(/зерн[оа]/i, 'хлебные мешки на грани').replace(/нехватк/i, 'острую нужду'),
    (s: string) => `Говорят, что ${s.charAt(0).toLowerCase()}${s.slice(1)} (источник не подтверждён)`,
    (s: string) => `${s} — по слухам, потери больше прежнего.`,
    (s: string) => `${s.replace(/застав/i, 'дальний гребень')} — кто-то видел дым.`,
    (s: string) => `${s.replace(/кузн[яи]/i, 'остывший горн').replace(/маяк/i, 'погасший огонь')} — люди тревожатся.`,
    (s: string) => `${s.replace(/дар/i, 'посольский вьюк')} — поговаривают, его могут перехватить.`,
  ];
  const fn = distortions[Math.floor(deterministicNoise(seed * 2.3 + hopCount * 13.7) * distortions.length)];
  return { text: fn(original), mutated: true };
}

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0) % 10000;
}

/**
 * Partial, event-driven RZX cognitive update: recomputes ONLY the components
 * affected by an event or partial schedule slot without paying for a full
 * DialecticField + MetaSyntax + utterance pass.
 */
export function stepRzxPartial(
  subject: Subject,
  stimulus: RzxStimulus,
  components: RzxCognitiveComponent[],
  memoryEnabled: boolean,
  timing?: Partial<RzxSubsystemTiming>,
): RzxState {
  const prev = subject.rzx;
  const compSet = new Set<RzxCognitiveComponent>(components);
  let limbic = prev.limbic;
  let prefrontal = prev.prefrontal;
  let rightChannel = prev.rightChannel;
  let mirror = prev.mirror;
  let sharedIntent = prev.sharedIntent;
  let attentionLoad = prev.attentionLoad;

  if (compSet.has('emotion') || compSet.has('threat') || compSet.has('motivation')) {
    const t0 = timing ? nowMs() : 0;
    const hungerPressure = clamp01(1 - stimulus.energy);
    const coldPressure = clamp01(1 - stimulus.warmth);
    const scarcityPressure = clamp01(1 - stimulus.localGrain / 55);
    const threatMem =
      memoryEnabled && compSet.has('memory')
        ? stimulus.memories
            .slice(-6)
            .reduce((acc, m) => acc + (m.emotionalCharge < -0.25 ? Math.abs(m.emotionalCharge) * m.confidence * 0.14 : 0), 0)
        : 0;
    const threat = clamp01(
      hungerPressure * 0.34 +
        coldPressure * 0.25 +
        scarcityPressure * 0.24 +
        stimulus.nearestOtherWariness * 0.22 +
        threatMem,
    );
    const opportunity = clamp01(
      (1 - stimulus.fatigue) * 0.35 +
        stimulus.nearestOtherTrust * 0.28 +
        (stimulus.beaconNearbyLit ? 0.15 : 0) +
        (stimulus.localTimber > 20 || stimulus.localStone > 15 ? 0.22 : 0),
    );
    const arousal = clamp01(
      prev.limbic.arousal * 0.45 +
        (0.2 + threat * 0.55 + (stimulus.inCrisis ? 0.2 : 0)) * 0.55,
    );
    const valence = clamp11(prev.limbic.valence * 0.78 + (opportunity - threat) * 0.36);
    limbic = { valence, arousal, threat, opportunity };
    if (timing) timing.limbic = (timing.limbic ?? 0) + (nowMs() - t0);
  }

  if (compSet.has('perception') || compSet.has('availability')) {
    const t0 = timing ? nowMs() : 0;
    rightChannel = {
      spatialClarity: clamp01(stimulus.visibility * 0.85 + 0.15),
      affordanceScore: clamp01(limbic.opportunity * 0.7 + (1 - stimulus.fatigue) * 0.3),
      motorReadiness: clamp01(1 - stimulus.fatigue * 0.65),
    };
    attentionLoad = clamp01(
      stimulus.nearbySubjectCount * 0.1 +
        (stimulus.pendingMandateText ? 0.26 : 0) +
        limbic.threat * 0.32 +
        stimulus.noiseLevel * 0.2,
    );
    if (timing) timing.rightChannel = (timing.rightChannel ?? 0) + (nowMs() - t0);
  }

  if (compSet.has('social') && stimulus.nearestOtherId && stimulus.nearestOtherDist < 24) {
    const t0 = timing ? nowMs() : 0;
    mirror = {
      ...prev.mirror,
      [stimulus.nearestOtherId]: {
        subjectId: stimulus.nearestOtherId,
        perceivedValence: clamp11((stimulus.nearestOtherTrust - stimulus.nearestOtherWariness) * 0.8),
        perceivedTrustworthiness: clamp01(stimulus.nearestOtherTrust),
        perceivedIntent: stimulus.nearestOtherSpeaking
          ? 'передать сведения'
          : stimulus.nearestOtherWariness > 0.5
            ? 'избегать контакта'
            : 'заняться делом',
        uncertainty: clamp01(0.2 + (1 - stimulus.visibility) * 0.4 + stimulus.nearestOtherDist / 50),
        lastUpdatedTick: stimulus.tick,
      },
    };
    if (timing) timing.mirror = (timing.mirror ?? 0) + (nowMs() - t0);
  }

  if (compSet.has('intent') || compSet.has('threat')) {
    const t0 = timing ? nowMs() : 0;
    const conflictLoad = clamp01(Math.min(limbic.threat, limbic.opportunity) * 1.25 + (stimulus.inCrisis ? 0.22 : 0));
    const focus = clamp01(prev.prefrontal.focus * 0.75 + (1 - attentionLoad * 0.4) * 0.25);
    prefrontal = { ...prev.prefrontal, focus, conflictLoad };
    // Immediate defensive/rest shift ONLY when threat spikes or energy collapses
    if (limbic.threat > 0.78 && stimulus.inCrisis && prev.sharedIntent.actionKind !== 'withdraw') {
      sharedIntent = {
        ...prev.sharedIntent,
        confidence: clamp01(prev.sharedIntent.confidence * 0.78),
        origin: 'crisis',
      };
    } else if (compSet.has('intent')) {
      sharedIntent = {
        ...prev.sharedIntent,
        confidence: clamp01(prev.sharedIntent.confidence * 0.9 + focus * 0.1),
      };
    }
    if (timing) timing.pfc = (timing.pfc ?? 0) + (nowMs() - t0);
  }

  return {
    ...prev,
    limbic,
    prefrontal,
    rightChannel,
    mirror,
    sharedIntent,
    attentionLoad,
  };
}

