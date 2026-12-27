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
  type FeedbackRecord,
  type MemoryTrace,
  type MetaSyntaxNode,
  type ResonantTokenId,
  type ResonantTokenState,
  type RzxCognitiveComponent,
  type RzxMode,
  type RzxOperator,
  type RzxState,
  type RzxSubsystemTiming,
  type SharedIntent,
  type Subject,
  type Vec2,
} from './types';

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

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));

function deterministicNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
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
): RzxCycleResult {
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
    0.22 +
      threat * 0.48 +
      (stimulus.pendingMandateText ? 0.22 : 0) +
      (stimulus.nearestOtherSpeaking ? 0.16 : 0) +
      (1 - stimulus.visibility) * 0.12,
  );
  const valence = clamp11(prev.limbic.valence * 0.72 + (opportunity - threat) * 0.48 - stimulus.fatigue * 0.18);
  if (timing) timing.limbic = (timing.limbic ?? 0) + (nowMs() - tLimbic0);

  // 2. Build raw token excitation from perception, social context & memory
  const tDialectic0 = timing ? nowMs() : 0;
  const vector = RESONANT_TOKEN_IDS.map((id) => {
    const t = prev.tokens[id];
    let drive = t.activation * 0.58 + t.bias * 0.35;
    switch (id) {
      case 'αορατη-πυκνωση-επικοινωνιας':
        drive += stimulus.nearbySubjectCount > 0 ? 0.26 : 0.08;
        drive += stimulus.pendingMandateText ? 0.2 : 0;
        break;
      case 'προλεκτικη-κοινοτητα-υφης':
        drive += stimulus.beaconNearbyLit ? 0.2 : 0.06;
        drive += stimulus.nearestOtherTrust * 0.28;
        break;
      case 'ελασματικη-συνυφανση-καθρεπτισμου':
        drive += stimulus.nearestOtherDist < 16 ? 0.26 : 0.06;
        break;
      case 'ενσυναισθητικη-ασαφεια-ενεργοποιησης':
        drive += threat * 0.32 + Math.abs(valence) * 0.12;
        break;
      case 'εντροπικη-πληροφορικοτητα-καθρεπτισμου':
        drive += stimulus.noiseLevel * 0.28 + (memoryEnabled ? Math.min(0.24, stimulus.memories.filter((m) => m.mutated).length * 0.08) : 0);
        break;
      case 'ανασταλτικη-συνενοηση':
        drive += stimulus.fatigue * 0.3 + prev.prefrontal.inhibition * 0.24;
        break;
      case 'πολυεστιακη-ημιφωτιση':
        drive += (1 - stimulus.visibility) * 0.38;
        break;
      case 'μεταδιαλεκτικος-συναισθητικος-συντονισμος':
        drive += stimulus.nearestOtherTrust * 0.32 + opportunity * 0.18 - threat * 0.14;
        break;
    }
    return clamp01(drive);
  });

  // 3. Select & apply 2 RZX Operators based on cognitive pressure
  const appliedOperators: RzxOperator[] = [];
  if (threat > 0.55) appliedOperators.push('DEPTH');
  else if (stimulus.visibility < 0.52) appliedOperators.push('FRACTALIZE');
  else if (stimulus.nearestOtherTrust > 0.58) appliedOperators.push('RESONATE');
  else appliedOperators.push('RHYTHM');

  if (stimulus.fatigue > 0.65) appliedOperators.push('VOID');
  else if (stimulus.noiseLevel > 0.5) appliedOperators.push('NOISE');
  else if (stimulus.pendingMandateText) appliedOperators.push('FLOW');
  else if (stimulus.noiseLevel > 0.34 && deterministicNoise(seed + stimulus.tick * 0.61) > 0.68) appliedOperators.push('MUTATE');
  else if (deterministicNoise(seed + stimulus.tick * 0.43) > 0.78) appliedOperators.push('GLITCH');
  else appliedOperators.push('SEED');

  let transformed = vector;
  for (const op of appliedOperators) {
    transformed = applyRzxOperator(transformed, op, seed, stimulus.tick);
  }

  const nextTokens = {} as Record<ResonantTokenId, ResonantTokenState>;
  let dominantToken: ResonantTokenId = RESONANT_TOKEN_IDS[0];
  let bestAct = -1;
  for (let i = 0; i < RESONANT_TOKEN_IDS.length; i++) {
    const id = RESONANT_TOKEN_IDS[i];
    const activation = clamp01(transformed[i]);
    nextTokens[id] = {
      ...prev.tokens[id],
      activation,
    };
    if (activation > bestAct) {
      bestAct = activation;
      dominantToken = id;
    }
  }

  if (timing) timing.dialecticField = (timing.dialecticField ?? 0) + (nowMs() - tDialectic0);

  // 4. Prefrontal Cortex regulation (bounded, non-perfect rationality)
  const tPfc0 = timing ? nowMs() : 0;
  const attentionLoad = clamp01(
    stimulus.nearbySubjectCount * 0.12 +
      (stimulus.pendingMandateText ? 0.28 : 0) +
      threat * 0.32 +
      stimulus.noiseLevel * 0.22,
  );
  const conflictLoad = clamp01(
    Math.min(threat, opportunity) * 1.3 +
      (stimulus.pendingMandateText && stimulus.fatigue > 0.55 ? 0.32 : 0) +
      (dominantToken === 'ενσυναισθητικη-ασαφεια-ενεργοποιησης' ? 0.22 : 0),
  );
  const focus = clamp01(prev.prefrontal.focus * 0.65 + (1 - attentionLoad * 0.45) * 0.35 - stimulus.fatigue * 0.16);
  const inhibition = clamp01(prev.prefrontal.inhibition * 0.6 + nextTokens['ανασταλτικη-συνενοηση'].activation * 0.38);
  const horizon = clamp01(0.25 + focus * 0.55 - threat * 0.2);

  // 5. Mode transition
  const mode = selectRzxMode(
    { valence, arousal, threat, opportunity },
    { focus, inhibition, horizon, conflictLoad },
    stimulus.visibility,
    stimulus.noiseLevel,
    stimulus.nearbySubjectCount,
    dominantToken,
    prev.mode,
  );

  if (timing) timing.pfc = (timing.pfc ?? 0) + (nowMs() - tPfc0);

  // 6. Mirror System reconstruction (probabilistic, imperfect estimate of nearest subject)
  const tMirror0 = timing ? nowMs() : 0;
  const nextMirror = { ...prev.mirror };
  if (stimulus.nearestOtherId && stimulus.nearestOtherDist < 22) {
    const estimationError = (deterministicNoise(seed + stimulus.tick * 0.29) - 0.5) * (1 - stimulus.visibility) * 0.55;
    nextMirror[stimulus.nearestOtherId] = {
      subjectId: stimulus.nearestOtherId,
      perceivedValence: clamp11((stimulus.nearestOtherTrust - stimulus.nearestOtherWariness) * 0.8 + estimationError),
      perceivedTrustworthiness: clamp01(stimulus.nearestOtherTrust + estimationError * 0.5),
      perceivedIntent: stimulus.nearestOtherSpeaking ? 'передать сведения' : stimulus.nearestOtherWariness > 0.5 ? 'избегать контакта' : 'заняться делом',
      uncertainty: clamp01(0.22 + (1 - stimulus.visibility) * 0.45 + stimulus.nearestOtherDist / 48),
      lastUpdatedTick: stimulus.tick,
    };
  }

  if (timing) timing.mirror = (timing.mirror ?? 0) + (nowMs() - tMirror0);

  // 7. Action intent scoring (competing motives modulated by RZX tokens, NOT scripted trees)
  const tChannels0 = timing ? nowMs() : 0;
  const timberNeed = stimulus.hasTimberRate ? clamp01(1 - stimulus.localTimber / 95) : 0;
  const stoneNeed = stimulus.hasStoneRate ? clamp01(1 - stimulus.localStone / 90) : 0;
  const waterNeed = stimulus.hasWaterRate ? clamp01(1 - (stimulus.localWater ?? 80) / 110) : 0;
  const canCraft = (stimulus.workshopLevel ?? 0.45) > 0.3 && stimulus.localTimber >= 14 && stimulus.localStone >= 10 && (stimulus.localTools ?? 0) < 16;

  const scores: Record<SharedIntent['actionKind'], number> = {
    rest: stimulus.fatigue * 1.15 + (1 - stimulus.energy) * 0.65 + nextTokens['ανασταλτικη-συνενοηση'].activation * 0.28,
    'seek-shelter': coldPressure * 1.1 + (1 - stimulus.visibility) * 0.32,
    forage: scarcityPressure * 0.92 + hungerPressure * 0.72 + thirstPressure * 0.28 + (subject.experience.forage ?? 0) * 0.14 + (stimulus.localGrain < 65 ? 0.34 : 0.08),
    'fell-timber': stimulus.hasTimberRate ? timberNeed * 0.85 + 0.34 + (subject.experience['fell-timber'] ?? 0) * 0.14 : -1.0,
    'quarry-stone': stimulus.hasStoneRate ? stoneNeed * 0.82 + 0.3 + (subject.experience['quarry-stone'] ?? 0) * 0.14 : -1.0,
    'draw-water': stimulus.hasWaterRate ? waterNeed * 0.78 + thirstPressure * 0.42 + 0.2 + (subject.experience['draw-water'] ?? 0) * 0.12 : -1.0,
    'craft-tools': canCraft ? 0.36 + ((stimulus.localTools ?? 0) < 6 ? 0.36 : 0.04) + prev.prefrontal.focus * 0.22 + (subject.experience['craft-tools'] ?? 0) * 0.14 : -1.0,
    'tend-beacon': stimulus.beaconFuelLow && stimulus.localTimber >= 2 ? 0.98 + nextTokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.28 : -1.0,
    'repair-road': stimulus.wornRoadNearby && stimulus.localTimber >= 2 ? 0.56 + prev.prefrontal.focus * 0.25 + (subject.experience['repair-road'] ?? 0) * 0.12 : -1.0,
    'escort-envoy': stimulus.isEnvoy ? 1.8 : -1.0,
    'pilot-transport': stimulus.pilotingTransport ? 1.9 : -1.0,
    'trade-fair': stimulus.fairOpenNearby ? 0.54 + nextTokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.3 : -1.0,
    migrate: stimulus.migrating ? 1.75 : -1.0,
    haul: (stimulus.localGrain > 30 || stimulus.localTimber > 24 ? 0.32 : 0.14) + (subject.experience.haul ?? 0) * 0.16 + nextTokens['αορατη-πυκνωση-επικοινωνιας'].activation * 0.18,
    build: (stimulus.localTimber > 18 && stimulus.localStone > 10 ? 0.42 : 0.1) + (subject.experience.build ?? 0) * 0.16 + nextTokens['προλεκτικη-κοινοτητα-υφης'].activation * 0.18,
    observe: (1 - stimulus.visibility) * 0.45 + nextTokens['πολυεστιακη-ημιφωτιση'].activation * 0.32 + (subject.experience.observe ?? 0) * 0.12,
    converse:
      (stimulus.nearestOtherId && stimulus.nearestOtherDist < 16 ? 0.38 : -0.4) +
      nextTokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation * 0.36 +
      nextTokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation * 0.22,
    deliver: stimulus.pendingMandateKind === 'report' ? 0.78 : (subject.carriedMessageIds.length > 0 ? 1.55 : -0.5),
    patrol: nextTokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation * 0.3 + (subject.experience.patrol ?? 0) * 0.18 + (threat > 0.35 ? 0.2 : 0),
    withdraw: threat * 0.7 + inhibition * 0.2 + (valence < -0.35 ? 0.22 : 0) - 0.22,
  };

  // Bias slightly by memory of recent failures (FeedbackLoop carryover)
  const recentFail = memoryEnabled ? prev.lastFeedback.slice(-3).filter((f) => f.divergence < -0.25).length : 0;
  if (recentFail >= 2) {
    scores.observe += 0.22;
    scores.withdraw += 0.18;
    scores[prev.sharedIntent.actionKind] -= 0.22;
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

  let bestAction: SharedIntent['actionKind'] = 'observe';
  let bestScore = -99;
  for (const [k, v] of Object.entries(scores) as [SharedIntent['actionKind'], number][]) {
    const jitter = (deterministicNoise(seed + stimulus.tick * 0.11 + hashString(k)) - 0.5) * 0.14;
    if (v + jitter > bestScore) {
      bestScore = v + jitter;
      bestAction = k;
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
      spatialClarity: clamp01(stimulus.visibility * 0.85 + 0.15),
      affordanceScore: clamp01(opportunity * 0.7 + (1 - stimulus.fatigue) * 0.3),
      motorReadiness: clamp01(1 - stimulus.fatigue * 0.65),
    },
    mirror: nextMirror,
    sharedIntent,
    attentionLoad,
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

  return {
    ...rzx,
    tokens,
    limbic: {
      ...rzx.limbic,
      valence: clamp11(rzx.limbic.valence + emotionalShift),
      threat: clamp01(rzx.limbic.threat + (divergence < 0 ? -divergence * 0.25 : -0.04)),
      opportunity: clamp01(rzx.limbic.opportunity + (divergence > 0 ? divergence * 0.22 : -0.03)),
    },
    sharedIntent: {
      ...rzx.sharedIntent,
      confidence: clamp01(rzx.sharedIntent.confidence + divergence * 0.16),
    },
    lastFeedback,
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

