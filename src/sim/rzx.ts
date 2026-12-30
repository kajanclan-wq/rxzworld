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
  type FeedbackRecord,
  type MemoryTrace,
  type MetaSyntaxNode,
  type ResonantTokenId,
  type ResonantTokenState,
  type RzxCognitiveComponent,
  type RzxDecisionTrace,
  type RzxMode,
  type RzxOperator,
  type RzxState,
  type RzxSubsystemTiming,
  type SharedIntent,
  type Subject,
  type Vec2,
} from './types';

import type { CoEvolutionProfileConfig } from './rzxCoEvolution';

export interface RzxCoreAblationOptions {
  mirrorEnabled?: boolean;
  dialecticsEnabled?: boolean;
  pfcEnabled?: boolean;
  memesEnabled?: boolean;
  disabledOperator?: RzxOperator | null;
  coEvolution?: CoEvolutionProfileConfig;
  ageCognitive?: {
    stimulusSensitivity: number;
    beliefStability: number;
    learningPlasticity: number;
  };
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
  const disabledOp = ablationOpts?.disabledOperator ?? null;
  const prev = subject.rzx;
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

  // 1. Limbic appraisal: salience, threat, opportunity, emotional valence
  const tLimbic0 = timing ? nowMs() : 0;
  const hungerPressure = clamp01(1 - stimulus.energy);
  const thirstPressure = clamp01(1 - stimulus.hydration);
  const coldPressure = clamp01(1 - stimulus.warmth);
  const scarcityPressure = clamp01(1 - stimulus.localGrain / 55);
  const threatMem = memoryEnabled
    ? stimulus.memories
        .slice(-10)
        .reduce((acc, m) => acc + (m.emotionalCharge < -0.25 ? Math.abs(m.emotionalCharge) * m.confidence * 0.16 : 0), 0)
    : 0;

  const coEvo = ablationOpts?.coEvolution;
  const threatGain = coEvo?.homeostaticDialecticField ? coEvo.threatGain : 1.0;
  const rawThreat =
    hungerPressure * 0.34 +
    coldPressure * 0.25 +
    scarcityPressure * 0.24 +
    stimulus.nearestOtherWariness * 0.22 +
    threatMem +
    (coEvo?.homeostaticDialecticField ? stimulus.noiseLevel * 0.14 + (1 - stimulus.visibility) * 0.08 : 0);
  const threat = clamp01(rawThreat * threatGain);
  const opportunity = clamp01(
    (1 - stimulus.fatigue) * 0.35 +
      stimulus.nearestOtherTrust * 0.28 +
      (stimulus.beaconNearbyLit ? 0.15 : 0) +
      (stimulus.localTimber > 20 || stimulus.localStone > 15 ? 0.22 : 0),
  );
  const ageCog = ablationOpts?.ageCognitive;
  const stimSens = ageCog ? ageCog.stimulusSensitivity : 1;
  const beliefStab = ageCog ? ageCog.beliefStability : 0.5;
  const arousal = clamp01(
    0.22 +
      (threat * 0.48 +
        (stimulus.pendingMandateText ? 0.22 : 0) +
        (stimulus.nearestOtherSpeaking ? 0.16 : 0) +
        (1 - stimulus.visibility) * 0.12) *
        stimSens,
  );
  const valenceInertia = ageCog ? 0.58 + beliefStab * 0.28 : 0.72;
  const valence = clamp11(prev.limbic.valence * valenceInertia + (opportunity - threat) * (0.48 * stimSens) - stimulus.fatigue * 0.18);
  if (timing) timing.limbic = (timing.limbic ?? 0) + (nowMs() - tLimbic0);

  // 2. Build raw token excitation from perception, social context & memory
  const tDialectic0 = timing ? nowMs() : 0;
  const vector = RESONANT_TOKEN_IDS.map((id) => {
    const t = prev.tokens[id];
    const hBal = Boolean(coEvo?.homeostaticDialecticField);
    let drive = t.activation * (hBal ? 0.54 : 0.58) + t.bias * 0.35;
    switch (id) {
      case 'αορατη-πυκνωση-επικοινωνιας':
        drive += stimulus.nearbySubjectCount > 0 ? (hBal ? 0.28 : 0.26) : 0.08;
        drive += stimulus.pendingMandateText ? 0.2 : 0;
        break;
      case 'προλεκτικη-κοινοτητα-υφης':
        drive += stimulus.beaconNearbyLit ? (hBal ? 0.11 : 0.2) : 0.05;
        drive += stimulus.nearestOtherTrust * (hBal ? 0.16 : 0.28);
        break;
      case 'ελασματικη-συνυφανση-καθρεπτισμου':
        drive += stimulus.nearestOtherDist < 16 ? (hBal ? 0.28 : 0.26) : 0.06;
        break;
      case 'ενσυναισθητικη-ασαφεια-ενεργοποιησης':
        drive += threat * (hBal ? 0.44 : 0.32) + Math.abs(valence) * 0.14 + (hBal ? scarcityPressure * 0.12 : 0);
        break;
      case 'εντροπικη-πληροφορικοτητα-καθρεπτισμου':
        drive += stimulus.noiseLevel * (hBal ? 0.36 : 0.28) + (memoryEnabled ? Math.min(0.26, stimulus.memories.filter((m) => m.mutated).length * 0.09) : 0);
        break;
      case 'ανασταλτικη-συνενοηση':
        drive += stimulus.fatigue * (hBal ? 0.38 : 0.3) + prev.prefrontal.inhibition * (hBal ? 0.28 : 0.24);
        break;
      case 'πολυεστιακη-ημιφωτιση':
        drive += (1 - stimulus.visibility) * (hBal ? 0.48 : 0.38) + (hBal ? 0.08 : 0);
        break;
      case 'μεταδιαλεκτικος-συναισθητικος-συντονισμος':
        drive += stimulus.nearestOtherTrust * (hBal ? 0.24 : 0.32) + opportunity * 0.16 - threat * 0.14;
        break;
    }
    return clamp01(drive);
  });

  // 3. Select & apply 2 RZX Operators based on cognitive pressure (respecting ablation disabledOperator)
  const opTrace: Array<{ op: RzxOperator; reason: string; targetSummary: string; deltaEnergy: number }> = [];
  const rawOps: Array<{ op: RzxOperator; reason: string }> = [];
  if (threat > 0.55) rawOps.push({ op: 'DEPTH', reason: `threat=${threat.toFixed(2)}>0.55` });
  else if (stimulus.visibility < 0.52) rawOps.push({ op: 'FRACTALIZE', reason: `visibility=${stimulus.visibility.toFixed(2)}<0.52` });
  else if (stimulus.nearestOtherTrust > 0.58) rawOps.push({ op: 'RESONATE', reason: `trust=${stimulus.nearestOtherTrust.toFixed(2)}>0.58` });
  else rawOps.push({ op: 'RHYTHM', reason: 'baseline oscillation' });

  if (stimulus.fatigue > 0.65) rawOps.push({ op: 'VOID', reason: `fatigue=${stimulus.fatigue.toFixed(2)}>0.65` });
  else if (stimulus.noiseLevel > 0.5) rawOps.push({ op: 'NOISE', reason: `noise=${stimulus.noiseLevel.toFixed(2)}>0.50` });
  else if (stimulus.pendingMandateText) rawOps.push({ op: 'FLOW', reason: 'pending mandate' });
  else if (stimulus.noiseLevel > 0.34 && deterministicNoise(seed + stimulus.tick * 0.61) > 0.68) rawOps.push({ op: 'MUTATE', reason: 'ambient entropy shift' });
  else if (deterministicNoise(seed + stimulus.tick * 0.43) > 0.78) rawOps.push({ op: 'GLITCH', reason: 'perceptual dissonance' });
  else rawOps.push({ op: 'SEED', reason: 'dormant exploration' });

  const appliedOperators: RzxOperator[] = [];
  let transformed = vector;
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

  // 3b. Reconstruct & compute DialecticField (introduce -> modify via Memory/Meme/Mirror -> resonate -> amplify/echo/collapse)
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

  // Retrieve memory traces (left=semantic/rumor, right=spatial/episodic, integrated=social)
  const retrievedMemories = memoryEnabled ? stimulus.memories.slice(-8) : [];
  const retrievedMemoryIds = retrievedMemories.map((m) => m.id);
  const retrievedMemorySummaries = retrievedMemories.slice(-4).map((m) => `${m.channel}(conf=${m.confidence.toFixed(2)},hop=${m.hopCount}): ${m.summary.slice(0, 48)}`);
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

  // Activate memes into DialecticField (strictly gated by memesOn!)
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

  // Mirror System update + real downstream feedback into DialecticField!
  const tMirror0 = timing ? nowMs() : 0;
  const nextMirror = mirrorOn ? { ...prev.mirror } : {};
  const mirrorSummary: string[] = [];
  let mirrorThreatDelta = 0;
  let mirrorTrustRead = stimulus.nearestOtherTrust;
  let mirrorUncertainty = 0.5;
  if (mirrorOn && stimulus.nearestOtherId && stimulus.nearestOtherDist < 24) {
    const estimationError = (deterministicNoise(seed + stimulus.tick * 0.29) - 0.5) * (1 - stimulus.visibility) * 0.55;
    const estTrust = clamp01(stimulus.nearestOtherTrust + estimationError * 0.5);
    const estValence = clamp11((stimulus.nearestOtherTrust - stimulus.nearestOtherWariness) * 0.8 + estimationError);
    const estUnc = clamp01(0.22 + (1 - stimulus.visibility) * 0.45 + stimulus.nearestOtherDist / 48);
    nextMirror[stimulus.nearestOtherId] = {
      subjectId: stimulus.nearestOtherId,
      perceivedValence: estValence,
      perceivedTrustworthiness: estTrust,
      perceivedIntent: stimulus.nearestOtherSpeaking
        ? 'передать сведения'
        : stimulus.nearestOtherWariness > 0.5
          ? 'избегать контакта'
          : 'заняться делом',
      uncertainty: estUnc,
      lastUpdatedTick: stimulus.tick,
    };
    mirrorTrustRead = estTrust;
    mirrorUncertainty = estUnc;
    mirrorThreatDelta = clamp01(stimulus.nearestOtherWariness * (1 - estTrust) * (1 - estUnc * 0.4));
    mirrorSummary.push(`${stimulus.nearestOtherId}: trust=${estTrust.toFixed(2)}, val=${estValence.toFixed(2)}, unc=${estUnc.toFixed(2)}`);
    if (dialecticsOn) {
      addModifier(field, {
        id: `mirror-${stimulus.nearestOtherId}`,
        targetId: estTrust >= 0.5 ? 'ελασματικη-συνυφανση-καθρεπτισμου' : 'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
        kind: 'context',
        magnitude: Math.min(0.28, (estTrust >= 0.5 ? estTrust : mirrorThreatDelta) * 0.34),
        polarityShift: estTrust >= 0.5 ? 0.08 : -0.1,
        source: `mirror:${stimulus.nearestOtherId}`,
        expiresTick: stimulus.tick + 2,
      });
    }
  } else if (mirrorOn && stimulus.nearestOtherId && prev.mirror[stimulus.nearestOtherId]) {
    const oldEst = prev.mirror[stimulus.nearestOtherId];
    mirrorTrustRead = oldEst.perceivedTrustworthiness;
    mirrorUncertainty = oldEst.uncertainty;
    mirrorThreatDelta = oldEst.perceivedValence < -0.15 ? clamp01(Math.abs(oldEst.perceivedValence) * 0.5) : 0;
    mirrorSummary.push(`cached:${stimulus.nearestOtherId} trust=${oldEst.perceivedTrustworthiness.toFixed(2)}`);
  }
  if (timing) timing.mirror = (timing.mirror ?? 0) + (nowMs() - tMirror0);

  // Mode selection (pre-field uses raw peak; post-field uses resonanceLevel!)
  const rawPeakIdx = transformed.reduce((best, val, idx, arr) => (val > arr[best] ? idx : best), 0);
  const mode = selectRzxMode(
    { valence, arousal, threat, opportunity },
    prev.prefrontal,
    stimulus.visibility,
    stimulus.noiseLevel,
    stimulus.nearbySubjectCount,
    RESONANT_TOKEN_IDS[rawPeakIdx],
    prev.mode,
  );

  computeResonanceField(field, mode, stimulus.tick, dialecticsOn, coEvo);
  if (dialecticsOn) {
    if (mode === 'quantum-resonance') {
      amplify(field, [field.dominantTokenId, field.secondaryTokenId], 0.14, 'mode:quantum-resonance');
      echo(field, [field.dominantTokenId, field.secondaryTokenId], 0.45, stimulus.tick, 'mode:quantum-resonance');
    } else if (appliedOperators.includes('RESONATE')) {
      echo(field, [field.dominantTokenId], 0.32, stimulus.tick, 'op:RESONATE');
    }
  }
  field.lastOperatorsApplied = opTrace;

  const nextTokens = {} as Record<ResonantTokenId, ResonantTokenState>;
  let dominantToken: ResonantTokenId = field.dominantTokenId;
  for (let i = 0; i < RESONANT_TOKEN_IDS.length; i++) {
    const id = RESONANT_TOKEN_IDS[i];
    const node = field.nodes[id];
    const effective = dialecticsOn ? node.resonanceLevel : clamp01(transformed[i]);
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

  // 4. Prefrontal Cortex regulation (bounded rationality, conflict, inhibition & horizon!)
  const tPfc0 = timing ? nowMs() : 0;
  const attentionLoad = clamp01(
    stimulus.nearbySubjectCount * 0.12 +
      (stimulus.pendingMandateText ? 0.28 : 0) +
      threat * 0.32 +
      stimulus.noiseLevel * 0.22 +
      field.conflictEnergy * 0.18,
  );
  const conflictLoad = clamp01(
    Math.min(threat, opportunity) * (coEvo?.homeostaticDialecticField ? 1.28 : 1.15) +
      field.conflictEnergy * (coEvo?.homeostaticDialecticField ? 0.58 : 0.45) +
      (stimulus.pendingMandateText && stimulus.fatigue > 0.55 ? 0.32 : 0) +
      (dominantToken === 'ενσυναισθητικη-ασαφεια-ενεργοποιησης' ? 0.2 : 0),
  );
  const focus = pfcOn
    ? clamp01(prev.prefrontal.focus * 0.65 + (1 - attentionLoad * 0.45) * 0.35 - stimulus.fatigue * 0.16)
    : 0.3;
  const inhibition = pfcOn
    ? clamp01(
        prev.prefrontal.inhibition * 0.58 +
          nextTokens['ανασταλτικη-συνενοηση'].activation * 0.36 +
          (mode === 'entangled-silence' ? 0.16 : 0),
      )
    : 0;
  const horizon = pfcOn ? clamp01(0.25 + focus * 0.55 - threat * 0.2) : 0.1;
  if (timing) timing.pfc = (timing.pfc ?? 0) + (nowMs() - tPfc0);

  // 5. Right Action Channel computed BEFORE scoring so motorReadiness & affordanceScore genuinely steer choices!
  const tChannels0 = timing ? nowMs() : 0;
  const spatialClarity = clamp01(stimulus.visibility * 0.85 + 0.15);
  const affordanceScore = clamp01(opportunity * 0.7 + (1 - stimulus.fatigue) * 0.3);
  const motorReadiness = clamp01(1 - stimulus.fatigue * 0.65);

  // 6. Action intent scoring (competing motives modulated by DialecticField, Mirror, Memes, RightChannel, PFC & Feedback!)
  const timberNeed = stimulus.hasTimberRate ? clamp01(1 - stimulus.localTimber / 95) : 0;
  const stoneNeed = stimulus.hasStoneRate ? clamp01(1 - stimulus.localStone / 90) : 0;
  const waterNeed = stimulus.hasWaterRate ? clamp01(1 - (stimulus.localWater ?? 80) / 110) : 0;
  const canCraft = (stimulus.workshopLevel ?? 0.45) > 0.3 && stimulus.localTimber >= 14 && stimulus.localStone >= 10 && (stimulus.localTools ?? 0) < 16;

  // Mild grain (<65) no longer adds a giant permanent +0.34 forage monopoly; real shortage (<30) still surges!
  const forageFloor = stimulus.localGrain < 30 ? 0.32 : stimulus.localGrain < 50 ? 0.14 : 0.04;
  const modeSocialBonus = mode === 'polyphonic-state' ? 0.24 : mode === 'meta-token-overlap' ? 0.12 : 0;
  const modeObserveBonus = mode === 'perceptive-dialectics' ? 0.22 : mode === 'nonverbal-reflection' ? 0.14 : 0;
  const modeSilencePenalty = mode === 'entangled-silence' ? 0.18 : 0;

  const scores: Record<SharedIntent['actionKind'], number> = {
    rest: stimulus.fatigue * 1.15 + (1 - stimulus.energy) * 0.6 + nextTokens['ανασταλτικη-συνενοηση'].activation * 0.24 + (1 - motorReadiness) * 0.18,
    'seek-shelter': coldPressure * 1.1 + (1 - stimulus.visibility) * 0.3,
    forage: scarcityPressure * 0.88 + hungerPressure * 0.68 + thirstPressure * 0.22 + (subject.experience.forage ?? 0) * 0.14 + forageFloor,
    'fell-timber': stimulus.hasTimberRate ? timberNeed * 0.85 + 0.32 + (subject.experience['fell-timber'] ?? 0) * 0.14 + affordanceScore * 0.08 : -1.0,
    'quarry-stone': stimulus.hasStoneRate ? stoneNeed * 0.82 + 0.28 + (subject.experience['quarry-stone'] ?? 0) * 0.14 + affordanceScore * 0.08 : -1.0,
    'draw-water': stimulus.hasWaterRate ? waterNeed * 0.78 + thirstPressure * 0.42 + 0.2 + (subject.experience['draw-water'] ?? 0) * 0.12 : -1.0,
    'craft-tools': canCraft ? 0.38 + ((stimulus.localTools ?? 0) < 6 ? 0.34 : 0.06) + focus * 0.22 + horizon * 0.12 + (subject.experience['craft-tools'] ?? 0) * 0.14 : -1.0,
    'tend-beacon': stimulus.beaconFuelLow && stimulus.localTimber >= 2 ? 0.96 + nextTokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.28 : -1.0,
    'repair-road': stimulus.wornRoadNearby && stimulus.localTimber >= 2 ? 0.56 + focus * 0.24 + horizon * 0.14 + (subject.experience['repair-road'] ?? 0) * 0.12 : -1.0,
    'escort-envoy': stimulus.isEnvoy ? 1.8 : -1.0,
    'pilot-transport': stimulus.pilotingTransport ? 1.9 : -1.0,
    'trade-fair': stimulus.fairOpenNearby ? 0.56 + nextTokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.3 + mirrorTrustRead * 0.16 + modeSocialBonus : -1.0,
    migrate: stimulus.migrating ? 1.75 : -1.0,
    haul: (stimulus.localGrain > 30 || stimulus.localTimber > 24 ? 0.34 : 0.14) + (subject.experience.haul ?? 0) * 0.16 + nextTokens['αορατη-πυκνωση-επικοινωνιας'].activation * 0.18,
    build: (stimulus.localTimber > 18 && stimulus.localStone > 10 ? 0.46 : 0.12) + (subject.experience.build ?? 0) * 0.16 + nextTokens['προλεκτικη-κοινοτητα-υφης'].activation * 0.18 + horizon * 0.16,
    observe: (1 - stimulus.visibility) * 0.42 + nextTokens['πολυεστιακη-ημιφωτιση'].activation * 0.34 + (subject.experience.observe ?? 0) * 0.12 + modeObserveBonus + mirrorUncertainty * 0.12,
    converse:
      (stimulus.nearestOtherId && stimulus.nearestOtherDist < 18 ? 0.44 : -0.35) +
      nextTokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.34 +
      nextTokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation * 0.24 +
      mirrorTrustRead * 0.22 -
      mirrorThreatDelta * 0.28 +
      modeSocialBonus -
      modeSilencePenalty,
    deliver: stimulus.pendingMandateKind === 'report' ? 0.78 : (subject.carriedMessageIds.length > 0 ? 1.55 : -0.5),
    patrol: nextTokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.3 + (subject.experience.patrol ?? 0) * 0.18 + (threat > 0.35 ? 0.22 : 0) + mirrorThreatDelta * 0.26,
    withdraw: threat * 0.65 + inhibition * 0.24 + mirrorThreatDelta * 0.24 + (valence < -0.35 ? 0.2 : 0) - 0.18,
  };

  // Bias by memory of recent failures (FeedbackLoop carryover)
  const recentFail = memoryEnabled ? prev.lastFeedback.slice(-3).filter((f) => f.divergence < -0.25).length : 0;
  if (recentFail >= 2) {
    scores.observe += 0.22;
    scores.withdraw += 0.18;
    scores[prev.sharedIntent.actionKind] -= 0.24;
  }

  // Factor pending indirect mandate — never guaranteed!
  let origin: SharedIntent['origin'] = stimulus.inCrisis ? 'crisis' : 'autonomous';
  if (stimulus.pendingMandateKind) {
    const mandateAffinity = (stimulus.pendingMandateTrust ?? 0.5) * 0.55 + opportunity * 0.3 - stimulus.fatigue * 0.42 - conflictLoad * 0.25;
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

  // Apply bounded Predictive Cognition branch adjustments BEFORE PFC ranking & override!
  if (stimulus.predictionAdjustments) {
    for (const [k, delta] of Object.entries(stimulus.predictionAdjustments)) {
      const actKey = k as SharedIntent['actionKind'];
      if (typeof delta === 'number' && actKey in scores) {
        scores[actKey] += Math.max(-0.45, Math.min(0.45, delta));
      }
    }
  }

  // Rank competing intents (impulse BEFORE PFC inhibition)
  const rankedIntents = (Object.entries(scores) as [SharedIntent['actionKind'], number][])
    .map(([action, score]) => {
      const jitter = (deterministicNoise(seed + stimulus.tick * 0.11 + hashString(action)) - 0.5) * 0.12;
      return { action, score: Number((score + jitter).toFixed(3)) };
    })
    .sort((a, b) => b.score - a.score);

  const pfcImpulseAction = rankedIntents[0].action;
  let bestAction = pfcImpulseAction;
  let pfcInhibited = false;
  let pfcReason = 'PFC подтвердил первичный импульс';

  // Real PFC override: inhibit impulsive risky/exhausting actions under high threat, mirror danger, or dialectic conflict!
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
    if (isSocialApproach && mirrorOn && mirrorThreatDelta > 0.55 && inhibition > 0.42) {
      bestAction = threat > 0.5 ? 'withdraw' : 'observe';
      pfcInhibited = true;
      pfcReason = `PFC подавил сближение: mirrorThreat=${mirrorThreatDelta.toFixed(2)}, inhibition=${inhibition.toFixed(2)}`;
    } else if (isRiskyExternal && stimulus.fatigue > fatigueGate && inhibition > 0.35) {
      bestAction = 'rest';
      pfcInhibited = true;
      pfcReason = `PFC подавил тяжёлый труд при усталости=${stimulus.fatigue.toFixed(2)}`;
    } else if (isRiskyExternal && field.conflictEnergy > conflictGate && (threat > threatGate || (coEvo?.homeostaticDialecticField && inhibition > 0.58)) && horizon > 0.32) {
      bestAction = 'observe';
      pfcInhibited = true;
      pfcReason = `PFC приостановил импульс из-за диалект. конфликта=${field.conflictEnergy.toFixed(2)}, угр=${threat.toFixed(2)}, торм=${inhibition.toFixed(2)}`;
    }
  }

  const channelAlignment = clamp01(1 - conflictLoad * 0.55 - (mode === 'translogical' ? 0.2 : 0));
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

  const conceptEntry = ACTION_CONCEPT_LEXICON[bestAction];
  const activeConcepts = [
    conceptEntry.words[0],
    scarcityPressure > 0.45 ? 'дефицит' : conceptEntry.words[1],
    stimulus.visibility < 0.55 ? 'полутень' : RESONANT_TOKEN_GLOSS[dominantToken].split(' ')[0],
  ];

  const sharedIntent: SharedIntent = {
    id: `int-${stimulus.tick}-${subject.id}`,
    goal: `${actionLabelRu(bestAction)} (${mode})`,
    actionKind: bestAction,
    targetPos: stimulus.targetHubPos,
    targetId: stimulus.targetHubId,
    speechDraft: '',
    gesture: gestureMap[bestAction],
    channelAlignment,
    confidence: clamp01(0.35 + focus * 0.45 - conflictLoad * 0.22),
    origin,
  };

  const decisionTrace: RzxDecisionTrace = {
    tick: stimulus.tick,
    stimulusSummary: `E=${stimulus.energy.toFixed(2)} G=${Math.round(stimulus.localGrain)} T=${threat.toFixed(2)} O=${opportunity.toFixed(2)} V=${stimulus.visibility.toFixed(2)}`,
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
    chosenOrigin: origin,
    lastFeedbackDelta: prev.lastFeedback.length > 0 ? prev.lastFeedback[prev.lastFeedback.length - 1].divergence : undefined,
    lastFeedbackNote: prev.lastFeedback.length > 0 ? prev.lastFeedback[prev.lastFeedback.length - 1].note : undefined,
    causalChain: [
      stimulus.energy < 0.45 ? 'низкая энергия' : stimulus.localGrain < 30 ? 'дефицит зерна' : 'обычный фон',
      retrievedMemories.length > 0 ? `память(${retrievedMemories.length})` : 'память(пусто)',
      activatedMemes.length > 0 ? `мемы(${activatedMemes.join(',')})` : 'мемы(0)',
      `DialecticField[${field.dominantSynthesis}, conflict=${field.conflictEnergy.toFixed(2)}]`,
      mirrorSummary.length > 0 ? `Mirror(${mirrorSummary[0]})` : 'Mirror(нет контакта)',
      stimulus.predictionSummary ? `Forecast(${stimulus.predictionSummary})` : 'Forecast(нет веток)',
      pfcInhibited ? `PFC OVERRIDE: ${pfcImpulseAction}→${bestAction}` : `PFC OK: ${bestAction}`,
    ],
  };

  const nextState: RzxState = {
    ...prev,
    mode,
    activeOperators: appliedOperators,
    tokens: nextTokens,
    metaSyntax: buildMetaSyntaxGraph(nextTokens, bestAction, activeConcepts, threat),
    limbic: { valence, arousal, threat, opportunity },
    prefrontal: { focus, inhibition, horizon, conflictLoad },
    leftChannel: {
      ...prev.leftChannel,
      semanticCoherence: clamp01(0.4 + focus * 0.48 - stimulus.noiseLevel * 0.18),
      activeConcepts,
    },
    rightChannel: {
      spatialClarity,
      affordanceScore,
      motorReadiness,
    },
    mirror: nextMirror,
    sharedIntent,
    attentionLoad,
    dialecticField: field,
    lastDecisionTrace: decisionTrace,
    cardOutcomeMemory: prev.cardOutcomeMemory ?? {},
  };

  const utterance = produceUtterance(sharedIntent, nextState, stimulus, seed);
  sharedIntent.speechDraft = utterance;
  if (timing) {
    const chElapsed = nowMs() - tChannels0;
    timing.leftChannel = (timing.leftChannel ?? 0) + chElapsed * 0.55;
    timing.rightChannel = (timing.rightChannel ?? 0) + chElapsed * 0.45;
  }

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
 * emotional state, confidence, and learned ResonantToken biases.
 */
export function applyFeedbackLoop(
  rzx: RzxState,
  tick: number,
  expectedOutcome: number,
  actualOutcome: number,
  note: string,
  feedbackEnabled: boolean,
): RzxState {
  if (!feedbackEnabled) return rzx;

  const divergence = clamp11(actualOutcome - expectedOutcome);
  const emotionalShift = divergence * 0.35;

  const record: FeedbackRecord = {
    tick,
    expectedOutcome,
    actualOutcome,
    divergence,
    emotionalShift,
    note,
  };

  // Shift biases of the currently strongest tokens based on outcome surprise
  const tokens = { ...rzx.tokens };
  RESONANT_TOKEN_IDS.forEach((id) => {
    const t = tokens[id];
    const influence = (t.activation - 0.35) * divergence * 0.08;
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
      echo(nextField, ['ανασταλτικη-συνενοηση', 'πολυεστιακη-ημιφωτιση'], Math.min(0.65, Math.abs(divergence) * 0.85), tick, 'feedback:negative');
    } else if (divergence > 0.2) {
      echo(nextField, [domId], Math.min(0.55, divergence * 0.75), tick, 'feedback:positive');
    }
  }

  const nextInhibition =
    divergence < -0.25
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
      threat: clamp01(rzx.limbic.threat + (divergence < 0 ? -divergence * 0.25 : -0.04)),
      opportunity: clamp01(rzx.limbic.opportunity + (divergence > 0 ? divergence * 0.22 : -0.03)),
    },
    prefrontal: {
      ...rzx.prefrontal,
      inhibition: nextInhibition,
    },
    sharedIntent: {
      ...rzx.sharedIntent,
      confidence: clamp01(rzx.sharedIntent.confidence + divergence * 0.16),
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

