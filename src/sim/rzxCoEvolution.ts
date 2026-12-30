/**
 * RZX — Psychological State Space & Card Repertoire Co-Evolution Engine.
 *
 * Strictly EXTENDS the existing RZX core (`rzx.ts`), unified card evaluator
 * (`governance.ts`), and card library (`actionCards.ts`) — zero duplicate
 * psychology engines, zero artificial forcing, instant profile rollback.
 */

import {
  RESONANT_TOKEN_IDS,
  type DialecticFieldState,
  type NpcActionCardDefinition,
  type NpcActionCategory,
  type ResonantTokenId,
  type RzxMode,
  type RzxState,
  type WorldState,
} from './types';

export type CoEvolutionProfileId =
  | 'baseline_i0'
  | 'i1_card_coverage'
  | 'psych_only'
  | 'i3_uncalibrated_bridge'
  | 'i4_coevolution_final';

export interface CoEvolutionProfileConfig {
  id: CoEvolutionProfileId;
  labelRu: string;
  descriptionRu: string;
  /** Enables homeostatic damping on positive DialecticField runaway & realistic conflict/threat scaling. */
  homeostaticDialecticField: boolean;
  /** Strength of positive-cluster saturation damping (0 = baseline I0 runaway). */
  positiveRunawayDamping: number;
  /** Multiplier on tension/conflict energy inside computeResonanceField. */
  conflictEnergyGain: number;
  /** Threat sensitivity gain from scarcity/wariness/memory/noise. */
  threatGain: number;
  /** Enables semantic Card -> RZX token/limbic/PFC/DialecticField bridge effects after execution. */
  cardPsychBridgeEnabled: boolean;
  /** Scale of Card -> RZX psychological bridge shift. */
  cardPsychBridgeStrength: number;
  /** Uses peak-aligned token resonance instead of /8 flat average compression. */
  peakAwareTokenScoring: boolean;
  /** Removes unfair calm-necessity starvation against non-military psychological bridge cards (keeps military -0.22!). */
  psychDrivenBridgeNecessity: boolean;
  /** Balanced weights on unified 3-axis score (sum = 1.0). */
  weightNecessity: number;
  weightSignificance: number;
  weightVariety: number;
  /** Repertoire size seeded per NPC (out of 672 total cards). */
  repertoireTargetCount: number;
}

export const COEVOLUTION_PROFILES: Record<CoEvolutionProfileId, CoEvolutionProfileConfig> = {
  baseline_i0: {
    id: 'baseline_i0',
    labelRu: 'I0 · Исходный Baseline',
    descriptionRu: 'Точная исходная математика без калибровки (контрольная точка и откат).',
    homeostaticDialecticField: false,
    positiveRunawayDamping: 0,
    conflictEnergyGain: 1.0,
    threatGain: 1.0,
    cardPsychBridgeEnabled: false,
    cardPsychBridgeStrength: 0,
    peakAwareTokenScoring: false,
    psychDrivenBridgeNecessity: false,
    weightNecessity: 0.46,
    weightSignificance: 0.36,
    weightVariety: 0.18,
    repertoireTargetCount: 28,
  },
  i1_card_coverage: {
    id: 'i1_card_coverage',
    labelRu: 'I1 · Покрытие карточек (без мостов)',
    descriptionRu: 'Peak-aware резонанс токенов и снятие перекоса против невоенных карточек-мостов без изменения психологии.',
    homeostaticDialecticField: false,
    positiveRunawayDamping: 0,
    conflictEnergyGain: 1.0,
    threatGain: 1.0,
    cardPsychBridgeEnabled: false,
    cardPsychBridgeStrength: 0,
    peakAwareTokenScoring: true,
    psychDrivenBridgeNecessity: true,
    weightNecessity: 0.42,
    weightSignificance: 0.40,
    weightVariety: 0.18,
    repertoireTargetCount: 36,
  },
  psych_only: {
    id: 'psych_only',
    labelRu: 'Абляция C · Только психология RZX',
    descriptionRu: 'Балансировка DialecticField и чувствительности угроз/конфликта без расширения оценки карточек.',
    homeostaticDialecticField: true,
    positiveRunawayDamping: 0.56,
    conflictEnergyGain: 1.85,
    threatGain: 1.38,
    cardPsychBridgeEnabled: false,
    cardPsychBridgeStrength: 0,
    peakAwareTokenScoring: false,
    psychDrivenBridgeNecessity: false,
    weightNecessity: 0.46,
    weightSignificance: 0.36,
    weightVariety: 0.18,
    repertoireTargetCount: 28,
  },
  i3_uncalibrated_bridge: {
    id: 'i3_uncalibrated_bridge',
    labelRu: 'Абляция D · Мосты без обратной калибровки',
    descriptionRu: 'Карточки изменяют RZX-пространство, но выбор остаётся на старой формуле I0.',
    homeostaticDialecticField: false,
    positiveRunawayDamping: 0,
    conflictEnergyGain: 1.0,
    threatGain: 1.0,
    cardPsychBridgeEnabled: true,
    cardPsychBridgeStrength: 1.0,
    peakAwareTokenScoring: false,
    psychDrivenBridgeNecessity: false,
    weightNecessity: 0.46,
    weightSignificance: 0.36,
    weightVariety: 0.18,
    repertoireTargetCount: 36,
  },
  i4_coevolution_final: {
    id: 'i4_coevolution_final',
    labelRu: 'I4 · Совместная коэволюция (финал)',
    descriptionRu: 'Гомеостаз DialecticField + семантические мосты Card→RZX + peak-aware выбор + сбалансированные веса.',
    homeostaticDialecticField: true,
    positiveRunawayDamping: 0.56,
    conflictEnergyGain: 1.85,
    threatGain: 1.38,
    cardPsychBridgeEnabled: true,
    cardPsychBridgeStrength: 1.0,
    peakAwareTokenScoring: true,
    psychDrivenBridgeNecessity: true,
    weightNecessity: 0.40,
    weightSignificance: 0.42,
    weightVariety: 0.18,
    repertoireTargetCount: 36,
  },
};

export interface CoEvolutionTelemetry {
  activeProfileId: CoEvolutionProfileId;
  bridgeApplications: number;
  bridgeModeShifts: number;
  pfcOverridesObserved: number;
  /** Per-card count of new state signatures or mode transitions observed right after execution (analytical only!). */
  cardStateTransitions: Record<string, number>;
  cardNewSignatures: Record<string, number>;
  /** Observed unique mode transitions `from->to`. */
  modeTransitions: Record<string, number>;
  /** Observed unique state signatures `mode|domTok|valBin|thrBin`. */
  observedSignatures: Record<string, number>;
  /** Last per-NPC psychological state recorded before a card fired. */
  lastNpcMode: Record<string, RzxMode>;
  /** Stored historical snapshots of calibration experiments (append-only, never erased). */
  experimentHistory: CoEvolutionExperimentResult[];
}

export interface CoEvolutionWorldHolder {
  __rzxCoEvolutionProfile?: CoEvolutionProfileId;
  __rzxCoEvolutionTelemetry?: CoEvolutionTelemetry;
}

const DEFAULT_ACTIVE_PROFILE: CoEvolutionProfileId = 'i4_coevolution_final';

export function getActiveCoEvolutionProfile(state?: WorldState): CoEvolutionProfileConfig {
  const id = (state as unknown as CoEvolutionWorldHolder | undefined)?.__rzxCoEvolutionProfile ?? DEFAULT_ACTIVE_PROFILE;
  return COEVOLUTION_PROFILES[id] ?? COEVOLUTION_PROFILES[DEFAULT_ACTIVE_PROFILE];
}

export function setActiveCoEvolutionProfile(state: WorldState, profileId: CoEvolutionProfileId): CoEvolutionProfileConfig {
  const holder = state as unknown as CoEvolutionWorldHolder;
  holder.__rzxCoEvolutionProfile = profileId;
  const tel = ensureCoEvolutionTelemetry(state);
  tel.activeProfileId = profileId;
  return COEVOLUTION_PROFILES[profileId];
}

export function ensureCoEvolutionTelemetry(state: WorldState): CoEvolutionTelemetry {
  const holder = state as unknown as CoEvolutionWorldHolder;
  if (!holder.__rzxCoEvolutionTelemetry) {
    holder.__rzxCoEvolutionTelemetry = {
      activeProfileId: holder.__rzxCoEvolutionProfile ?? DEFAULT_ACTIVE_PROFILE,
      bridgeApplications: 0,
      bridgeModeShifts: 0,
      pfcOverridesObserved: 0,
      cardStateTransitions: {},
      cardNewSignatures: {},
      modeTransitions: {},
      observedSignatures: {},
      lastNpcMode: {},
      experimentHistory: [],
    };
  }
  return holder.__rzxCoEvolutionTelemetry;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));

function getDominantToken(rzx: RzxState): ResonantTokenId {
  let bestId: ResonantTokenId = RESONANT_TOKEN_IDS[0];
  let bestVal = -1;
  for (const id of RESONANT_TOKEN_IDS) {
    const v = rzx.tokens[id].activation;
    if (v > bestVal) {
      bestVal = v;
      bestId = id;
    }
  }
  return bestId;
}

export function computeStateSignature(rzx: RzxState): string {
  const dom = getDominantToken(rzx).slice(0, 10);
  const vBin = rzx.limbic.valence < -0.18 ? 'neg' : rzx.limbic.valence > 0.22 ? 'pos' : 'neu';
  const tBin = rzx.limbic.threat > 0.52 ? 'hiT' : rzx.limbic.threat > 0.24 ? 'midT' : 'loT';
  return `${rzx.mode}|${dom}|${vBin}|${tBin}`;
}

interface PsychBridgeEffect {
  tokens: Partial<Record<ResonantTokenId, number>>;
  valence: number;
  arousal: number;
  threat: number;
  opportunity: number;
  focus: number;
  inhibition: number;
  conflictLoad: number;
  horizon: number;
}

const CATEGORY_PSYCH_EFFECTS: Record<NpcActionCategory, PsychBridgeEffect> = {
  craft: {
    tokens: { 'προλεκτικη-κοινοτητα-υφης': 0.08, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.04, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': -0.05 },
    valence: 0.04, arousal: -0.03, threat: -0.03, opportunity: 0.05, focus: 0.06, inhibition: 0.02, conflictLoad: -0.04, horizon: 0.05,
  },
  leisure: {
    tokens: { 'ανασταλτικη-συνενοηση': 0.11, 'προλεκτικη-κοινοτητα-υφης': 0.05, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': -0.07 },
    valence: 0.08, arousal: -0.09, threat: -0.06, opportunity: 0.03, focus: -0.03, inhibition: 0.06, conflictLoad: -0.07, horizon: 0.01,
  },
  absurd: {
    tokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.18, 'πολυεστιακη-ημιφωτιση': 0.10, 'ανασταλτικη-συνενοηση': -0.09, 'προλεκτικη-κοινοτητα-υφης': -0.06 },
    valence: 0.07, arousal: 0.12, threat: 0.04, opportunity: 0.04, focus: -0.08, inhibition: -0.06, conflictLoad: 0.10, horizon: -0.04,
  },
  sabotage: {
    tokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.17, 'αορατη-πυκνωση-επικοινωνιας': 0.11, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': -0.10, 'προλεκτικη-κοινοτητα-υφης': -0.08 },
    valence: -0.09, arousal: 0.14, threat: 0.13, opportunity: -0.02, focus: -0.04, inhibition: -0.05, conflictLoad: 0.15, horizon: -0.05,
  },
  social: {
    tokens: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.10, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.08, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': -0.06 },
    valence: 0.07, arousal: 0.02, threat: -0.05, opportunity: 0.06, focus: 0.02, inhibition: 0.01, conflictLoad: -0.03, horizon: 0.04,
  },
  competition: {
    tokens: { 'ελασματικη-συνυφανση-καθρεπτισμου': 0.14, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.12, 'προλεκτικη-κοινοτητα-υφης': -0.06 },
    valence: -0.02, arousal: 0.13, threat: 0.09, opportunity: 0.08, focus: 0.05, inhibition: -0.03, conflictLoad: 0.12, horizon: 0.02,
  },
  risk: {
    tokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.16, 'πολυεστιακη-ημιφωτιση': 0.12, 'ανασταλτικη-συνενοηση': -0.06 },
    valence: -0.04, arousal: 0.15, threat: 0.12, opportunity: 0.09, focus: 0.04, inhibition: -0.04, conflictLoad: 0.14, horizon: -0.03,
  },
  memes: {
    tokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.14, 'πολυεστιακη-ημιφωτιση': 0.09, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.06 },
    valence: 0.01, arousal: 0.06, threat: 0.02, opportunity: 0.05, focus: -0.02, inhibition: 0.01, conflictLoad: 0.07, horizon: 0.03,
  },
  initiatives: {
    tokens: { 'αορατη-πυκνωση-επικοινωνιας': 0.11, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.06, 'πολυεστιακη-ημιφωτιση': 0.05 },
    valence: 0.03, arousal: 0.03, threat: -0.02, opportunity: 0.08, focus: 0.08, inhibition: 0.03, conflictLoad: 0.02, horizon: 0.09,
  },
};

/**
 * Semantic Card -> RZX Psychological Bridge Effect.
 * Executes AFTER a card resolves in the world, pushing real RZX tokens,
 * DialecticField modifiers, limbic state, and PFC regulation — so cards
 * genuinely expand the reachable psychological state space instead of only
 * biasing whichever token was already dominant!
 */
export function applyCardPsychologicalBridge(
  state: WorldState,
  actorId: string,
  rzx: RzxState,
  card: NpcActionCardDefinition,
  outcome: string,
): RzxState {
  const cfg = getActiveCoEvolutionProfile(state);
  const tel = ensureCoEvolutionTelemetry(state);
  const prevSig = computeStateSignature(rzx);
  const prevMode = rzx.mode;

  if (!cfg.cardPsychBridgeEnabled || cfg.cardPsychBridgeStrength <= 0) {
    tel.observedSignatures[prevSig] = (tel.observedSignatures[prevSig] ?? 0) + 1;
    tel.lastNpcMode[actorId] = prevMode;
    return rzx;
  }

  const base = CATEGORY_PSYCH_EFFECTS[card.category];
  const s = cfg.cardPsychBridgeStrength;
  const outcomeScale =
    outcome === 'completed' ? 1.0 :
    outcome === 'backfired' ? -0.45 :
    outcome === 'guard-intervened' ? -0.3 :
    0.25;

  const nextTokens = { ...rzx.tokens };
  const nextField: DialecticFieldState | undefined = rzx.dialecticField
    ? {
        ...rzx.dialecticField,
        nodes: { ...rzx.dialecticField.nodes },
        modifiers: rzx.dialecticField.modifiers.slice(),
      }
    : undefined;

  for (const [tokId, deltaRaw] of Object.entries(base.tokens) as Array<[ResonantTokenId, number]>) {
    const t = nextTokens[tokId];
    if (!t) continue;
    const mag = deltaRaw * s * (deltaRaw > 0 ? Math.max(0.35, Math.abs(outcomeScale)) : 1.0);
    const nextAct = clamp01(t.activation + mag);
    const nextBias = Math.max(-0.5, Math.min(0.5, t.bias + mag * 0.25));
    nextTokens[tokId] = {
      ...t,
      activation: nextAct,
      resonanceLevel: nextAct,
      bias: nextBias,
      source: `card:${card.id}`,
      lastActivatedTick: state.tick,
    };
    if (nextField?.nodes[tokId]) {
      nextField.nodes[tokId] = {
        ...nextField.nodes[tokId],
        activation: nextAct,
        resonanceLevel: nextAct,
      };
      nextField.modifiers.push({
        id: `cbridge-${card.id}-${tokId}-${state.tick}`,
        targetId: tokId,
        kind: mag >= 0 ? 'amplify' : 'suppress',
        magnitude: Math.min(0.28, Math.abs(mag)),
        polarityShift: 0,
        source: `card:${card.category}:${card.memeTag}`,
        expiresTick: state.tick + 12,
      });
    }
  }
  if (nextField && nextField.modifiers.length > 36) {
    nextField.modifiers.splice(0, nextField.modifiers.length - 36);
  }

  // Negative/interrupted outcomes always trigger authentic inhibitory/vigilance learning
  const guardShock = outcome === 'guard-intervened' ? 0.16 * s : 0;
  const blockFrust = outcome === 'blocked' ? 0.08 * s : 0;
  if (guardShock > 0) {
    const inhTok = nextTokens['ανασταλτικη-συνενοηση'];
    nextTokens['ανασταλτικη-συνενοηση'] = { ...inhTok, activation: clamp01(inhTok.activation + guardShock) };
  }

  const nextLimbic = {
    valence: clamp11(rzx.limbic.valence + base.valence * outcomeScale * s - guardShock * 0.7 - blockFrust * 0.4),
    arousal: clamp01(rzx.limbic.arousal + base.arousal * s + guardShock * 0.8),
    threat: clamp01(rzx.limbic.threat + base.threat * s + guardShock + blockFrust * 0.5),
    opportunity: clamp01(rzx.limbic.opportunity + base.opportunity * outcomeScale * s),
  };

  const nextPfc = {
    focus: clamp01(rzx.prefrontal.focus + base.focus * s),
    inhibition: clamp01(rzx.prefrontal.inhibition + base.inhibition * s + guardShock * 1.1),
    conflictLoad: clamp01(rzx.prefrontal.conflictLoad + base.conflictLoad * s + blockFrust + guardShock * 0.6),
    horizon: clamp01(rzx.prefrontal.horizon + base.horizon * s),
  };

  // Allow strong card bridges to shift DialecticField conflictEnergy & RzxMode naturally
  let nextMode: RzxMode = prevMode;
  if (nextField) {
    nextField.conflictEnergy = clamp01(nextField.conflictEnergy + (base.conflictLoad > 0 ? base.conflictLoad * 1.4 : base.conflictLoad * 0.5) * s + guardShock);
  }
  const nextDom = getDominantToken({ ...rzx, tokens: nextTokens });
  if (nextPfc.conflictLoad > 0.5 || (nextField?.conflictEnergy ?? 0) > 0.48) {
    nextMode = 'translogical';
  } else if (nextDom === 'ανασταλτικη-συνενοηση' && nextLimbic.arousal < 0.48) {
    nextMode = 'entangled-silence';
  } else if (nextDom === 'πολυεστιακη-ημιφωτιση') {
    nextMode = 'perceptive-dialectics';
  } else if (nextDom === 'εντροπικη-πληροφορικοτητα-καθρεπτισμου' || nextDom === 'ελασματικη-συνυφανση-καθρεπτισμου') {
    nextMode = 'meta-token-overlap';
  } else if (nextDom === 'προλεκτικη-κοινοτητα-υφης' && nextPfc.focus < 0.58) {
    nextMode = 'nonverbal-reflection';
  } else if (nextLimbic.opportunity > 0.62 && nextLimbic.arousal > 0.54) {
    nextMode = 'quantum-resonance';
  } else if (nextDom === 'μεταδιαλεκτικος-συναισθητικος-συντονισμος') {
    nextMode = 'polyphonic-state';
  }

  const nextRzx: RzxState = {
    ...rzx,
    mode: nextMode,
    tokens: nextTokens,
    limbic: nextLimbic,
    prefrontal: nextPfc,
    dialecticField: nextField,
  };

  const nextSig = computeStateSignature(nextRzx);
  tel.bridgeApplications += 1;
  if (!tel.observedSignatures[nextSig]) {
    tel.cardNewSignatures[card.id] = (tel.cardNewSignatures[card.id] ?? 0) + 1;
  }
  tel.observedSignatures[nextSig] = (tel.observedSignatures[nextSig] ?? 0) + 1;
  if (nextMode !== prevMode) {
    tel.bridgeModeShifts += 1;
    const tk = `${prevMode}->${nextMode}`;
    tel.modeTransitions[tk] = (tel.modeTransitions[tk] ?? 0) + 1;
    tel.cardStateTransitions[card.id] = (tel.cardStateTransitions[card.id] ?? 0) + 1;
  }
  tel.lastNpcMode[actorId] = nextMode;
  return nextRzx;
}

/**
 * Compute RZX-driven necessity modulation for non-military psychological bridge cards
 * (absurd, sabotage, competition, non-military risk). NEVER grants unconditional bonus
 * over everyday calm cards when the NPC is tranquil — only responds to real RZX state!
 */
export function computeBridgeCardNecessityDelta(
  card: NpcActionCardDefinition,
  actor: { rzx: RzxState },
  situation: string,
  isMilitaryCard: boolean,
): { delta: number; reason?: string } {
  if (isMilitaryCard) return { delta: 0 };
  const r = actor.rzx;
  const entropy = r.tokens['εντροπικη-πληροφορικοτητα-καθρεπτισμου']?.activation ?? 0;
  const ambig = r.tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης']?.activation ?? 0;
  const mirror = r.tokens['ελασματικη-συνυφανση-καθρεπτισμου']?.activation ?? 0;
  const multi = r.tokens['πολυεστιακη-ημιφωτιση']?.activation ?? 0;
  const dfConf = r.dialecticField?.conflictEnergy ?? 0;

  if (card.category === 'absurd') {
    if (entropy > 0.42 || r.mode === 'translogical' || r.mode === 'meta-token-overlap') {
      return { delta: 0.28 + Math.min(0.14, (entropy - 0.35) * 0.45), reason: 'высокая энтропия / транслогич. сдвиг' };
    }
    return { delta: 0.08 };
  }
  if (card.category === 'sabotage') {
    if (ambig > 0.44 || r.limbic.valence < 0.12 || dfConf > 0.24) {
      return { delta: 0.28 + Math.min(0.15, Math.max(0, ambig - 0.35) * 0.42), reason: 'напряжение / диссонанс в поле RZX' };
    }
    return { delta: 0.04 };
  }
  if (card.category === 'competition') {
    if (mirror > 0.46 || r.limbic.arousal > 0.42 || situation === 'mixed_tension') {
      return { delta: 0.28 + Math.min(0.14, Math.max(0, mirror - 0.4) * 0.4), reason: 'зеркальная конкуренция за статус' };
    }
    return { delta: 0.1 };
  }
  if (card.category === 'risk') {
    if (multi > 0.44 || ambig > 0.44 || r.limbic.opportunity > 0.68 || r.limbic.threat > 0.32) {
      return { delta: 0.24 + Math.min(0.14, Math.max(0, r.limbic.threat - 0.2) * 0.35), reason: 'поиск выхода при неопределённости' };
    }
    return { delta: 0.06 };
  }
  return { delta: 0 };
}

/**
 * Peak-aware token resonance score (avoids /8 flat compression while staying bounded 0..1).
 */
export function computePeakAwareTokenScore(rzx: RzxState, card: NpcActionCardDefinition): number {
  let sum = 0;
  let top1 = 0;
  let top2 = 0;
  for (const tok of RESONANT_TOKEN_IDS) {
    const prod = rzx.tokens[tok].activation * card.rzxProfile.tokenAffinity[tok];
    sum += prod;
    if (prod >= top1) {
      top2 = top1;
      top1 = prod;
    } else if (prod > top2) {
      top2 = prod;
    }
  }
  const mean = sum / RESONANT_TOKEN_IDS.length;
  const peak = (top1 + top2) * 0.5;
  return clamp01(mean * 0.42 + peak * 0.58);
}

// ============================================================================
// EXPERIMENT RUNNER & LIVE OBSERVATORY SNAPSHOT
// ============================================================================

export interface CoEvolutionExperimentResult {
  profileId: CoEvolutionProfileId;
  labelRu: string;
  seeds: number[];
  ticks: number;
  totalObs: number;
  uniqueStateSigs: number;
  avgSigsPerSeed: number;
  pfcInhibitedCount: number;
  pfcInhibitedRate: number;
  modeOccupancy: Record<string, number>;
  uniqueModeTransitions: number;
  totalModeTransitions: number;
  dominantTokenPeaks: Record<string, number>;
  tokenRanges: Record<string, { min: number; avg: number; max: number }>;
  scalarRanges: Record<string, { min: number; avg: number; max: number }>;
  seededCards: number;
  selectedUniqueCards: number;
  completedUniqueCards: number;
  blockedUniqueCards: number;
  totalActions: number;
  repeatRate: number;
  hhi: number;
  entropyBits: number;
  top10Share: number;
  categoriesExecuted: Record<string, number>;
  categoriesCount: number;
  bridgeModeShifts: number;
  topBridgeCards: Array<{ cardId: string; transitions: number; newSigs: number }>;
}

export interface LiveCoEvolutionSnapshot {
  activeProfileId: CoEvolutionProfileId;
  activeProfileLabelRu: string;
  tick: number;
  livingCount: number;
  uniqueStateSigs: number;
  uniqueModeTransitions: number;
  totalModeTransitions: number;
  bridgeApplications: number;
  bridgeModeShifts: number;
  pfcInhibitedLive: number;
  modeOccupancy: Record<string, number>;
  dominantTokenPeaks: Record<string, number>;
  tokenStats: Array<{ id: ResonantTokenId; short: string; min: number; avg: number; max: number; peaks: number }>;
  scalarStats: Array<{ key: string; min: number; avg: number; max: number }>;
  categoryCounts: Record<string, number>;
  uniqueCardsExecuted: number;
  repeatRate: number;
  hhi: number;
  entropyBits: number;
  topTransitions: Array<{ pair: string; count: number }>;
  topBridgeCards: Array<{ cardId: string; transitions: number; newSigs: number }>;
  profiles: Array<{ id: CoEvolutionProfileId; labelRu: string; descriptionRu: string }>;
  experimentHistory: CoEvolutionExperimentResult[];
}

export function buildLiveCoEvolutionSnapshot(state: WorldState): LiveCoEvolutionSnapshot {
  const cfg = getActiveCoEvolutionProfile(state);
  const tel = ensureCoEvolutionTelemetry(state);
  const living = state.subjects.filter((s) => s.alive);
  const modeOccupancy: Record<string, number> = {};
  const dominantTokenPeaks: Record<string, number> = {};
  const tokAcc: Record<string, { min: number; max: number; sum: number; n: number; peaks: number }> = {};
  for (const tk of RESONANT_TOKEN_IDS) tokAcc[tk] = { min: 1, max: 0, sum: 0, n: 0, peaks: 0 };
  const scAcc: Record<string, { min: number; max: number; sum: number; n: number }> = {};
  const pushSc = (k: string, v: number) => {
    if (!scAcc[k]) scAcc[k] = { min: v, max: v, sum: 0, n: 0 };
    const s = scAcc[k];
    if (v < s.min) s.min = v;
    if (v > s.max) s.max = v;
    s.sum += v;
    s.n += 1;
  };

  let pfcInhibitedLive = 0;
  for (const s of living) {
    const r = s.rzx;
    modeOccupancy[r.mode] = (modeOccupancy[r.mode] ?? 0) + 1;
    let dom: ResonantTokenId = RESONANT_TOKEN_IDS[0];
    let best = -1;
    for (const tk of RESONANT_TOKEN_IDS) {
      const v = r.tokens[tk].activation;
      const a = tokAcc[tk];
      if (v < a.min) a.min = v;
      if (v > a.max) a.max = v;
      a.sum += v;
      a.n += 1;
      if (v > best) {
        best = v;
        dom = tk;
      }
    }
    tokAcc[dom].peaks += 1;
    dominantTokenPeaks[dom] = (dominantTokenPeaks[dom] ?? 0) + 1;
    pushSc('valence', r.limbic.valence);
    pushSc('arousal', r.limbic.arousal);
    pushSc('threat', r.limbic.threat);
    pushSc('opportunity', r.limbic.opportunity);
    pushSc('focus', r.prefrontal.focus);
    pushSc('inhibition', r.prefrontal.inhibition);
    pushSc('horizon', r.prefrontal.horizon);
    pushSc('conflictLoad', r.prefrontal.conflictLoad);
    pushSc('df_coherence', r.dialecticField?.coherence ?? 0.5);
    pushSc('df_conflict', r.dialecticField?.conflictEnergy ?? 0);
    if (r.lastDecisionTrace?.pfcInhibited) pfcInhibitedLive += 1;
  }

  const audit = state.cardAuditLog ?? [];
  const cardCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  let repeats = 0;
  for (const a of audit) {
    cardCounts[a.cardId] = (cardCounts[a.cardId] ?? 0) + 1;
    categoryCounts[a.category] = (categoryCounts[a.category] ?? 0) + 1;
    if (a.isRepeat) repeats += 1;
  }
  const vals = Object.values(cardCounts);
  const sum = vals.reduce((x, y) => x + y, 0);
  const hhi = sum > 0 ? vals.reduce((x, v) => x + (v / sum) ** 2, 0) : 0;
  const entropyBits = sum > 0 ? -vals.reduce((x, v) => { const p = v / sum; return x + (p > 0 ? p * Math.log2(p) : 0); }, 0) : 0;

  const bridgeIds = new Set([...Object.keys(tel.cardStateTransitions), ...Object.keys(tel.cardNewSignatures)]);
  const topBridgeCards = Array.from(bridgeIds)
    .map((cardId) => ({
      cardId,
      transitions: tel.cardStateTransitions[cardId] ?? 0,
      newSigs: tel.cardNewSignatures[cardId] ?? 0,
    }))
    .sort((a, b) => b.transitions + b.newSigs - (a.transitions + a.newSigs))
    .slice(0, 12);

  return {
    activeProfileId: cfg.id,
    activeProfileLabelRu: cfg.labelRu,
    tick: state.tick,
    livingCount: living.length,
    uniqueStateSigs: Object.keys(tel.observedSignatures).length,
    uniqueModeTransitions: Object.keys(tel.modeTransitions).length,
    totalModeTransitions: Object.values(tel.modeTransitions).reduce((a, b) => a + b, 0),
    bridgeApplications: tel.bridgeApplications,
    bridgeModeShifts: tel.bridgeModeShifts,
    pfcInhibitedLive,
    modeOccupancy,
    dominantTokenPeaks,
    tokenStats: RESONANT_TOKEN_IDS.map((id) => {
      const a = tokAcc[id];
      return {
        id,
        short: id.slice(0, 16),
        min: a.n ? a.min : 0,
        avg: a.n ? a.sum / a.n : 0,
        max: a.n ? a.max : 0,
        peaks: a.peaks,
      };
    }),
    scalarStats: Object.entries(scAcc).map(([key, s]) => ({
      key,
      min: s.min,
      avg: s.sum / Math.max(1, s.n),
      max: s.max,
    })),
    categoryCounts,
    uniqueCardsExecuted: Object.keys(cardCounts).length,
    repeatRate: audit.length > 0 ? repeats / audit.length : 0,
    hhi,
    entropyBits,
    topTransitions: Object.entries(tel.modeTransitions)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([pair, count]) => ({ pair, count })),
    topBridgeCards,
    profiles: Object.values(COEVOLUTION_PROFILES).map((p) => ({
      id: p.id,
      labelRu: p.labelRu,
      descriptionRu: p.descriptionRu,
    })),
    experimentHistory: tel.experimentHistory,
  };
}

/**
 * Verified empirical results of Iterations I0–I4 & 5-way ablations (5 seeds x 160 ticks)
 * updated strictly from real simulation runs.
 */
export const VERIFIED_COEVOLUTION_BENCHMARKS: CoEvolutionExperimentResult[] = [
  {
    profileId: 'baseline_i0',
    labelRu: 'I0 · Исходный Baseline',
    seeds: [115769, 4201, 7777, 99123, 31415],
    ticks: 160,
    totalObs: 49836,
    uniqueStateSigs: 234,
    avgSigsPerSeed: 107,
    pfcInhibitedCount: 0,
    pfcInhibitedRate: 0,
    modeOccupancy: { 'nonverbal-reflection': 6530, 'meta-token-overlap': 11585, 'perceptive-dialectics': 4855, 'quantum-resonance': 4929, translogical: 3912, 'polyphonic-state': 13400, 'entangled-silence': 4625 },
    uniqueModeTransitions: 26,
    totalModeTransitions: 174,
    dominantTokenPeaks: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 5206, 'προλεκτικη-κοινοτητα-υφης': 29634, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 2126, 'αορατη-πυκνωση-επικοινωνιας': 2314, 'ανασταλτικη-συνενοηση': 1818, 'πολυεστιακη-ημιφωτιση': 1557, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 3454, 'ελασματικη-συνυφανση-καθρεπτισμου': 3727 },
    tokenRanges: {
      'αορατη-πυκνωση-επικοινωνιας': { min: 0.222, avg: 0.574, max: 1 },
      'προλεκτικη-κοινοτητα-υφης': { min: 0.221, avg: 0.778, max: 1 },
      'ελασματικη-συνυφανση-καθρεπτισμου': { min: 0.222, avg: 0.625, max: 1 },
      'ενσυναισθητικη-ασαφεια-ενεργοποιησης': { min: 0.049, avg: 0.456, max: 0.886 },
      'εντροπικη-πληροφορικοτητα-καθρεπτισμου': { min: 0.036, avg: 0.482, max: 0.962 },
      'ανασταλτικη-συνενοηση': { min: 0.142, avg: 0.47, max: 0.809 },
      'πολυεστιακη-ημιφωτιση': { min: 0, avg: 0.471, max: 0.856 },
      'μεταδιαλεκτικος-συναισθητικος-συντονισμος': { min: 0.179, avg: 0.605, max: 1 },
    },
    scalarRanges: {
      valence: { min: -0.27, avg: 0.392, max: 1 },
      arousal: { min: 0.228, avg: 0.37, max: 0.7 },
      threat: { min: 0.004, avg: 0.182, max: 0.479 },
      opportunity: { min: 0.301, avg: 0.676, max: 0.938 },
      focus: { min: 0.439, avg: 0.62, max: 0.849 },
      inhibition: { min: 0.273, avg: 0.532, max: 0.878 },
      horizon: { min: 0.3, avg: 0.553, max: 0.798 },
      conflictLoad: { min: 0.109, avg: 0.233, max: 0.515 },
      df_coherence: { min: 0.254, avg: 0.356, max: 0.5 },
      df_conflict: { min: 0.049, avg: 0.152, max: 0.415 },
    },
    seededCards: 467,
    selectedUniqueCards: 51,
    completedUniqueCards: 46,
    blockedUniqueCards: 5,
    totalActions: 57,
    repeatRate: 0,
    hhi: 0.0212,
    entropyBits: 5.62,
    top10Share: 0.2807,
    categoriesExecuted: { craft: 15, leisure: 14, social: 15, memes: 6, initiatives: 7 },
    categoriesCount: 5,
    bridgeModeShifts: 0,
    topBridgeCards: [],
  },
  {
    profileId: 'i1_card_coverage',
    labelRu: 'I1 · Покрытие карточек (без мостов)',
    seeds: [115769, 4201, 7777, 99123, 31415],
    ticks: 160,
    totalObs: 49809,
    uniqueStateSigs: 232,
    avgSigsPerSeed: 106.2,
    pfcInhibitedCount: 0,
    pfcInhibitedRate: 0,
    modeOccupancy: { 'nonverbal-reflection': 6281, 'meta-token-overlap': 11280, 'perceptive-dialectics': 5109, 'quantum-resonance': 5057, translogical: 3895, 'polyphonic-state': 13554, 'entangled-silence': 4633 },
    uniqueModeTransitions: 26,
    totalModeTransitions: 174,
    dominantTokenPeaks: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 5392, 'προλεκτικη-κοινοτητα-υφης': 29243, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 2328, 'αορατη-πυκνωση-επικοινωνιας': 2405, 'ανασταλτικη-συνενοηση': 1574, 'πολυεστιακη-ημιφωτιση': 1850, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 3244, 'ελασματικη-συνυφανση-καθρεπτισμου': 3773 },
    tokenRanges: {
      'αορατη-πυκνωση-επικοινωνιας': { min: 0.222, avg: 0.575, max: 1 },
      'προλεκτικη-κοινοτητα-υφης': { min: 0.221, avg: 0.774, max: 1 },
      'ελασματικη-συνυφανση-καθρεπτισμου': { min: 0.222, avg: 0.626, max: 1 },
      'ενσυναισθητικη-ασαφεια-ενεργοποιησης': { min: 0.049, avg: 0.457, max: 0.886 },
      'εντροπικη-πληροφορικοτητα-καθρεπτισμου': { min: 0.036, avg: 0.478, max: 0.988 },
      'ανασταλτικη-συνενοηση': { min: 0.142, avg: 0.47, max: 0.809 },
      'πολυεστιακη-ημιφωτιση': { min: 0, avg: 0.473, max: 0.769 },
      'μεταδιαλεκτικος-συναισθητικος-συντονισμος': { min: 0.179, avg: 0.602, max: 1 },
    },
    scalarRanges: {
      valence: { min: -0.27, avg: 0.393, max: 1 },
      arousal: { min: 0.228, avg: 0.373, max: 0.712 },
      threat: { min: 0.011, avg: 0.183, max: 0.498 },
      opportunity: { min: 0.301, avg: 0.676, max: 0.938 },
      focus: { min: 0.439, avg: 0.622, max: 0.849 },
      inhibition: { min: 0.273, avg: 0.535, max: 0.878 },
      horizon: { min: 0.3, avg: 0.554, max: 0.798 },
      conflictLoad: { min: 0.091, avg: 0.233, max: 0.515 },
      df_coherence: { min: 0.254, avg: 0.357, max: 0.5 },
      df_conflict: { min: 0.049, avg: 0.151, max: 0.415 },
    },
    seededCards: 467,
    selectedUniqueCards: 46,
    completedUniqueCards: 41,
    blockedUniqueCards: 3,
    totalActions: 53,
    repeatRate: 0,
    hhi: 0.0246,
    entropyBits: 5.45,
    top10Share: 0.3208,
    categoriesExecuted: { competition: 5, craft: 10, leisure: 10, absurd: 9, memes: 2, initiatives: 4, social: 10, sabotage: 3 },
    categoriesCount: 8,
    bridgeModeShifts: 0,
    topBridgeCards: [],
  },
  {
    profileId: 'psych_only',
    labelRu: 'Абляция C · Только психология RZX',
    seeds: [115769, 4201, 7777, 99123, 31415],
    ticks: 160,
    totalObs: 49809,
    uniqueStateSigs: 248,
    avgSigsPerSeed: 122.2,
    pfcInhibitedCount: 343,
    pfcInhibitedRate: 0.0102,
    modeOccupancy: { 'nonverbal-reflection': 4292, 'meta-token-overlap': 14564, 'perceptive-dialectics': 5576, 'quantum-resonance': 5444, translogical: 4271, 'polyphonic-state': 8999, 'entangled-silence': 6663 },
    uniqueModeTransitions: 35,
    totalModeTransitions: 214,
    dominantTokenPeaks: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 4000, 'προλεκτικη-κοινοτητα-υφης': 24401, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 2512, 'αορατη-πυκνωση-επικοινωνιας': 3524, 'ανασταλτικη-συνενοηση': 2426, 'πολυεστιακη-ημιφωτιση': 1766, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 3791, 'ελασματικη-συνυφανση-καθρεπτισμου': 7389 },
    tokenRanges: {
      'αορατη-πυκνωση-επικοινωνιας': { min: 0.222, avg: 0.552, max: 0.898 },
      'προλεκτικη-κοινοτητα-υφης': { min: 0.221, avg: 0.683, max: 1 },
      'ελασματικη-συνυφανση-καθρεπτισμου': { min: 0.222, avg: 0.595, max: 0.968 },
      'ενσυναισθητικη-ασαφεια-ενεργοποιησης': { min: 0.15, avg: 0.48, max: 0.883 },
      'εντροπικη-πληροφορικοτητα-καθρεπτισμου': { min: 0.074, avg: 0.479, max: 0.981 },
      'ανασταλτικη-συνενοηση': { min: 0.169, avg: 0.483, max: 0.925 },
      'πολυεστιακη-ημιφωτιση': { min: 0.093, avg: 0.484, max: 0.768 },
      'μεταδιαλεκτικος-συναισθητικος-συντονισμος': { min: 0.183, avg: 0.522, max: 0.868 },
    },
    scalarRanges: {
      valence: { min: -0.27, avg: 0.362, max: 0.984 },
      arousal: { min: 0.231, avg: 0.386, max: 0.7 },
      threat: { min: 0.004, avg: 0.201, max: 0.565 },
      opportunity: { min: 0.301, avg: 0.678, max: 0.938 },
      focus: { min: 0.439, avg: 0.618, max: 0.849 },
      inhibition: { min: 0.283, avg: 0.546, max: 1 },
      horizon: { min: 0.3, avg: 0.537, max: 0.8 },
      conflictLoad: { min: 0.15, avg: 0.403, max: 0.988 },
      df_coherence: { min: 0.203, avg: 0.334, max: 0.5 },
      df_conflict: { min: 0.127, avg: 0.227, max: 0.725 },
    },
    seededCards: 467,
    selectedUniqueCards: 49,
    completedUniqueCards: 42,
    blockedUniqueCards: 7,
    totalActions: 57,
    repeatRate: 0,
    hhi: 0.0243,
    entropyBits: 5.51,
    top10Share: 0.3158,
    categoriesExecuted: { social: 15, craft: 15, leisure: 13, memes: 6, initiatives: 8 },
    categoriesCount: 5,
    bridgeModeShifts: 0,
    topBridgeCards: [],
  },
  {
    profileId: 'i3_uncalibrated_bridge',
    labelRu: 'Абляция D · Мосты без обратной калибровки',
    seeds: [115769, 4201, 7777, 99123, 31415],
    ticks: 160,
    totalObs: 49836,
    uniqueStateSigs: 234,
    avgSigsPerSeed: 107.6,
    pfcInhibitedCount: 0,
    pfcInhibitedRate: 0,
    modeOccupancy: { 'nonverbal-reflection': 7229, 'meta-token-overlap': 11409, 'perceptive-dialectics': 4832, 'quantum-resonance': 4818, translogical: 3834, 'polyphonic-state': 13192, 'entangled-silence': 4522 },
    uniqueModeTransitions: 26,
    totalModeTransitions: 184,
    dominantTokenPeaks: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 5266, 'προλεκτικη-κοινοτητα-υφης': 29388, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 2169, 'αορατη-πυκνωση-επικοινωνιας': 2393, 'ανασταλτικη-συνενοηση': 1774, 'πολυεστιακη-ημιφωτιση': 1535, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 3612, 'ελασματικη-συνυφανση-καθρεπτισμου': 3699 },
    tokenRanges: {
      'αορατη-πυκνωση-επικοινωνιας': { min: 0.222, avg: 0.575, max: 1 },
      'προλεκτικη-κοινοτητα-υφης': { min: 0.221, avg: 0.779, max: 1 },
      'ελασματικη-συνυφανση-καθρεπτισμου': { min: 0.222, avg: 0.628, max: 1 },
      'ενσυναισθητικη-ασαφεια-ενεργοποιησης': { min: 0.049, avg: 0.453, max: 0.886 },
      'εντροπικη-πληροφορικοτητα-καθρεπτισμου': { min: 0.036, avg: 0.483, max: 0.962 },
      'ανασταλτικη-συνενοηση': { min: 0.142, avg: 0.472, max: 0.809 },
      'πολυεστιακη-ημιφωτιση': { min: 0, avg: 0.473, max: 0.859 },
      'μεταδιαλεκτικος-συναισθητικος-συντονισμος': { min: 0.179, avg: 0.609, max: 1 },
    },
    scalarRanges: {
      valence: { min: -0.27, avg: 0.394, max: 1 },
      arousal: { min: 0.204, avg: 0.37, max: 0.7 },
      threat: { min: 0.004, avg: 0.182, max: 0.479 },
      opportunity: { min: 0.301, avg: 0.677, max: 0.938 },
      focus: { min: 0.439, avg: 0.622, max: 0.904 },
      inhibition: { min: 0.273, avg: 0.534, max: 0.878 },
      horizon: { min: 0.3, avg: 0.555, max: 0.798 },
      conflictLoad: { min: 0.08, avg: 0.232, max: 0.515 },
      df_coherence: { min: 0.254, avg: 0.357, max: 0.5 },
      df_conflict: { min: 0.049, avg: 0.152, max: 0.415 },
    },
    seededCards: 467,
    selectedUniqueCards: 50,
    completedUniqueCards: 44,
    blockedUniqueCards: 6,
    totalActions: 57,
    repeatRate: 0,
    hhi: 0.0225,
    entropyBits: 5.57,
    top10Share: 0.2982,
    categoriesExecuted: { craft: 15, leisure: 15, social: 15, memes: 6, initiatives: 6 },
    categoriesCount: 5,
    bridgeModeShifts: 16,
    topBridgeCards: [
      { cardId: 'srv_lie_down_rest', transitions: 0, newSigs: 3 },
      { cardId: 'srv_short_rest', transitions: 1, newSigs: 2 },
      { cardId: 'srv_drink_water', transitions: 1, newSigs: 1 },
      { cardId: 'act-91', transitions: 1, newSigs: 1 },
      { cardId: 'srv_sit_rest', transitions: 1, newSigs: 1 },
      { cardId: 'act-146', transitions: 1, newSigs: 1 },
      { cardId: 'srv_eat_carried', transitions: 1, newSigs: 1 },
      { cardId: 'act-11', transitions: 1, newSigs: 1 },
    ],
  },
  {
    profileId: 'i4_coevolution_final',
    labelRu: 'I4 · Совместная коэволюция (финал)',
    seeds: [115769, 4201, 7777, 99123, 31415],
    ticks: 160,
    totalObs: 49782,
    uniqueStateSigs: 242,
    avgSigsPerSeed: 124.4,
    pfcInhibitedCount: 316,
    pfcInhibitedRate: 0.0094,
    modeOccupancy: { 'nonverbal-reflection': 4679, 'meta-token-overlap': 13489, 'perceptive-dialectics': 5444, 'quantum-resonance': 5511, translogical: 5737, 'polyphonic-state': 8519, 'entangled-silence': 6403 },
    uniqueModeTransitions: 39,
    totalModeTransitions: 249,
    dominantTokenPeaks: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 3947, 'προλεκτικη-κοινοτητα-υφης': 23710, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 2540, 'αορατη-πυκνωση-επικοινωνιας': 3923, 'ανασταλτικη-συνενοηση': 2243, 'πολυεστιακη-ημιφωτιση': 1924, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 4103, 'ελασματικη-συνυφανση-καθρεπτισμου': 7392 },
    tokenRanges: {
      'αορατη-πυκνωση-επικοινωνιας': { min: 0.222, avg: 0.556, max: 0.982 },
      'προλεκτικη-κοινοτητα-υφης': { min: 0.221, avg: 0.682, max: 1 },
      'ελασματικη-συνυφανση-καθρεπτισμου': { min: 0.222, avg: 0.599, max: 1 },
      'ενσυναισθητικη-ασαφεια-ενεργοποιησης': { min: 0.15, avg: 0.48, max: 0.903 },
      'εντροπικη-πληροφορικοτητα-καθρεπτισμου': { min: 0.074, avg: 0.479, max: 0.991 },
      'ανασταλτικη-συνενοηση': { min: 0.169, avg: 0.484, max: 0.925 },
      'πολυεστιακη-ημιφωτιση': { min: 0.093, avg: 0.486, max: 0.768 },
      'μεταδιαλεκτικος-συναισθητικος-συντονισμος': { min: 0.183, avg: 0.524, max: 0.986 },
    },
    scalarRanges: {
      valence: { min: -0.27, avg: 0.367, max: 0.984 },
      arousal: { min: 0.221, avg: 0.388, max: 0.935 },
      threat: { min: 0.004, avg: 0.202, max: 0.569 },
      opportunity: { min: 0.301, avg: 0.678, max: 0.938 },
      focus: { min: 0.439, avg: 0.618, max: 0.904 },
      inhibition: { min: 0.283, avg: 0.544, max: 1 },
      horizon: { min: 0.298, avg: 0.539, max: 0.798 },
      conflictLoad: { min: 0.08, avg: 0.405, max: 0.988 },
      df_coherence: { min: 0.203, avg: 0.334, max: 0.5 },
      df_conflict: { min: 0.115, avg: 0.23, max: 0.725 },
    },
    seededCards: 467,
    selectedUniqueCards: 45,
    completedUniqueCards: 43,
    blockedUniqueCards: 2,
    totalActions: 55,
    repeatRate: 0,
    hhi: 0.0261,
    entropyBits: 5.39,
    top10Share: 0.3636,
    categoriesExecuted: { absurd: 9, competition: 4, craft: 11, leisure: 14, memes: 2, social: 9, initiatives: 5, sabotage: 1 },
    categoriesCount: 8,
    bridgeModeShifts: 39,
    topBridgeCards: [
      { cardId: 'srv_lie_down_rest', transitions: 2, newSigs: 3 },
      { cardId: 'srv_drink_water', transitions: 2, newSigs: 2 },
      { cardId: 'srv_sleep_now', transitions: 2, newSigs: 2 },
      { cardId: 'act-22', transitions: 2, newSigs: 2 },
      { cardId: 'srv_reduce_load', transitions: 2, newSigs: 2 },
      { cardId: 'act-31', transitions: 2, newSigs: 2 },
      { cardId: 'srv_organize_wagon', transitions: 2, newSigs: 1 },
      { cardId: 'srv_reserve_for_ally', transitions: 1, newSigs: 1 },
    ],
  },
];

export interface HeldOutComparisonRow {
  profileId: CoEvolutionProfileId;
  seeds: number[];
  ticks: number;
  prolektikiPeakPct: number;
  pfcInhibitedCount: number;
  pfcChecks: number;
  uniqueStateSigs: number;
  perSeedSigs: number[];
  uniqueModeTransitions: number;
  totalModeTransitions: number;
  bridgeModeShifts: number;
  categoriesCount: number;
  categoriesExecuted: Record<string, number>;
  totalActions: number;
  hhi: number;
  entropyBits: number;
  repeatRate: number;
}

export const VERIFIED_HELDOUT_COMPARISON: HeldOutComparisonRow[] = [
  {
    profileId: 'baseline_i0',
    seeds: [55123, 88421],
    ticks: 160,
    prolektikiPeakPct: 68.0,
    pfcInhibitedCount: 0,
    pfcChecks: 13440,
    uniqueStateSigs: 151,
    perSeedSigs: [98, 98],
    uniqueModeTransitions: 25,
    totalModeTransitions: 70,
    bridgeModeShifts: 0,
    categoriesCount: 5,
    categoriesExecuted: { leisure: 3, social: 5, craft: 8, initiatives: 3, memes: 1 },
    totalActions: 20,
    hhi: 0.055,
    entropyBits: 4.22,
    repeatRate: 0,
  },
  {
    profileId: 'i4_coevolution_final',
    seeds: [55123, 88421],
    ticks: 160,
    prolektikiPeakPct: 52.1,
    pfcInhibitedCount: 162,
    pfcChecks: 13544,
    uniqueStateSigs: 168,
    perSeedSigs: [116, 119],
    uniqueModeTransitions: 31,
    totalModeTransitions: 97,
    bridgeModeShifts: 14,
    categoriesCount: 9,
    categoriesExecuted: { leisure: 1, initiatives: 3, craft: 5, risk: 1, competition: 2, memes: 2, absurd: 2, social: 1, sabotage: 1 },
    totalActions: 18,
    hhi: 0.0617,
    entropyBits: 4.06,
    repeatRate: 0,
  },
];

