/**
 * HESOL — Hierarchical Emotional State & Organism Layer integrated directly into RZX.
 *
 * Strictly operates ON Subject.rzx.hesol, Subject.rzx.limbic, Subject.rzx.prefrontal,
 * Subject.memories, and Subject.relations (zero duplicate brain or parallel storage).
 *
 * Provides:
 * 1. Level-1 Instantaneous Reactions (positive, negative, complex/mixed blends)
 * 2. Level-2 Enduring Emotional States (causal reinforcement/attenuation, NOT timers)
 * 3. Level-3 Slowly-Evolving Emotional Tendencies (shaped by lived history)
 * 4. Psychophysiological Dimensions synchronized with RZX Limbic & Physiology
 * 5. PFC Emotional Regulation (express, suppress, reframe, delay, mask, impulsive_slip)
 * 6. Emotional Memory Encoding, Cue-Driven Reactivation & Reappraisal
 * 7. Nonverbal Expression Layer (felt vs displayed, synced to SharedIntent.gesture)
 * 8. Contextual Emotional Profiles & Consequences for ALL Action Cards & Social Cards
 */

import type {
  AsymmetricRelation,
  HesolEmotionalState,
  HesolEnduringState,
  HesolEnduringStateKind,
  HesolPsychophysiology,
  HesolReaction,
  HesolReactionKind,
  HesolRegulationStrategy,
  HesolTendencies,
  MemoryTrace,
  NonverbalExpressionState,
  NonverbalFacialKind,
  NonverbalGestureKind,
  NonverbalPostureKind,
  NpcActionCardDefinition,
  SharedIntent,
  Subject,
  WorldState,
} from './types';
import { hashString } from './rzx';
import { encodeMemory } from './brainCore';
import type { SocialBehaviorCard } from './socialFriendshipCards';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));

function unitRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 1. REACTION TAXONOMY & CAUSAL PROFILES
// ============================================================================

interface ReactionSpec {
  valence: number; // -1..1
  arousal: number; // 0..1
  decayRate: number;
  tensionDelta: number;
  approachDelta: number;
  avoidanceDelta: number;
  controlDelta: number;
  socialSafetyDelta: number;
  enduringMap?: Array<{ kind: HesolEnduringStateKind; weight: number; minIntensity: number }>;
  facial: NonverbalFacialKind;
  posture: NonverbalPostureKind;
  gesture: NonverbalGestureKind;
}

const REACTION_SPECS: Record<string, ReactionSpec> = {
  // Positive
  joy: {
    valence: 0.78, arousal: 0.62, decayRate: 0.08, tensionDelta: -0.18, approachDelta: 0.28, avoidanceDelta: -0.18, controlDelta: 0.12, socialSafetyDelta: 0.16,
    enduringMap: [{ kind: 'euphoria', weight: 0.28, minIntensity: 0.58 }, { kind: 'belonging', weight: 0.18, minIntensity: 0.4 }],
    facial: 'smile', posture: 'approaching', gesture: 'wave',
  },
  relief: {
    valence: 0.62, arousal: 0.28, decayRate: 0.09, tensionDelta: -0.34, approachDelta: 0.1, avoidanceDelta: -0.22, controlDelta: 0.18, socialSafetyDelta: 0.2,
    enduringMap: [{ kind: 'sustained_safety', weight: 0.24, minIntensity: 0.42 }],
    facial: 'smile', posture: 'relaxed', gesture: 'pause',
  },
  positive_surprise: {
    valence: 0.55, arousal: 0.72, decayRate: 0.14, tensionDelta: -0.05, approachDelta: 0.24, avoidanceDelta: -0.08, controlDelta: 0.02, socialSafetyDelta: 0.08,
    enduringMap: [{ kind: 'inspiration', weight: 0.22, minIntensity: 0.45 }],
    facial: 'smile', posture: 'approaching', gesture: 'nod',
  },
  delight: {
    valence: 0.88, arousal: 0.74, decayRate: 0.1, tensionDelta: -0.22, approachDelta: 0.34, avoidanceDelta: -0.22, controlDelta: 0.14, socialSafetyDelta: 0.2,
    enduringMap: [{ kind: 'euphoria', weight: 0.36, minIntensity: 0.55 }, { kind: 'infatuation', weight: 0.18, minIntensity: 0.52 }],
    facial: 'smile', posture: 'demonstrative', gesture: 'applaud',
  },
  pleasure: {
    valence: 0.66, arousal: 0.38, decayRate: 0.08, tensionDelta: -0.2, approachDelta: 0.2, avoidanceDelta: -0.14, controlDelta: 0.1, socialSafetyDelta: 0.14,
    enduringMap: [{ kind: 'attachment', weight: 0.18, minIntensity: 0.38 }],
    facial: 'smile', posture: 'relaxed', gesture: 'nod',
  },
  inspiration: {
    valence: 0.74, arousal: 0.68, decayRate: 0.06, tensionDelta: -0.1, approachDelta: 0.36, avoidanceDelta: -0.18, controlDelta: 0.22, socialSafetyDelta: 0.12,
    enduringMap: [{ kind: 'inspiration', weight: 0.38, minIntensity: 0.4 }, { kind: 'pride', weight: 0.18, minIntensity: 0.45 }],
    facial: 'confident', posture: 'demonstrative', gesture: 'lantern_raise',
  },
  admiration: {
    valence: 0.72, arousal: 0.52, decayRate: 0.07, tensionDelta: -0.08, approachDelta: 0.28, avoidanceDelta: -0.12, controlDelta: 0.04, socialSafetyDelta: 0.16,
    enduringMap: [{ kind: 'deep_respect', weight: 0.34, minIntensity: 0.38 }, { kind: 'infatuation', weight: 0.24, minIntensity: 0.48 }],
    facial: 'affectionate', posture: 'approaching', gesture: 'applaud',
  },
  gratitude: {
    valence: 0.74, arousal: 0.42, decayRate: 0.06, tensionDelta: -0.2, approachDelta: 0.26, avoidanceDelta: -0.18, controlDelta: 0.08, socialSafetyDelta: 0.24,
    enduringMap: [{ kind: 'gratitude', weight: 0.4, minIntensity: 0.35 }, { kind: 'attachment', weight: 0.24, minIntensity: 0.4 }],
    facial: 'affectionate', posture: 'approaching', gesture: 'nod',
  },
  excitement: {
    valence: 0.68, arousal: 0.84, decayRate: 0.11, tensionDelta: 0.06, approachDelta: 0.38, avoidanceDelta: -0.16, controlDelta: 0.08, socialSafetyDelta: 0.1,
    enduringMap: [{ kind: 'euphoria', weight: 0.3, minIntensity: 0.55 }, { kind: 'inspiration', weight: 0.24, minIntensity: 0.45 }],
    facial: 'smile', posture: 'demonstrative', gesture: 'wave',
  },
  amusement: {
    valence: 0.65, arousal: 0.56, decayRate: 0.11, tensionDelta: -0.24, approachDelta: 0.24, avoidanceDelta: -0.16, controlDelta: 0.1, socialSafetyDelta: 0.18,
    enduringMap: [{ kind: 'belonging', weight: 0.22, minIntensity: 0.38 }],
    facial: 'smile', posture: 'relaxed', gesture: 'applaud',
  },
  // Negative
  fear: {
    valence: -0.74, arousal: 0.82, decayRate: 0.08, tensionDelta: 0.34, approachDelta: -0.28, avoidanceDelta: 0.4, controlDelta: -0.28, socialSafetyDelta: -0.26,
    enduringMap: [{ kind: 'prolonged_anxiety', weight: 0.32, minIntensity: 0.45 }, { kind: 'distrust', weight: 0.2, minIntensity: 0.42 }],
    facial: 'startled', posture: 'defensive', gesture: 'guard',
  },
  fright: {
    valence: -0.82, arousal: 0.94, decayRate: 0.16, tensionDelta: 0.4, approachDelta: -0.34, avoidanceDelta: 0.46, controlDelta: -0.34, socialSafetyDelta: -0.24,
    enduringMap: [{ kind: 'prolonged_anxiety', weight: 0.24, minIntensity: 0.5 }],
    facial: 'startled', posture: 'distancing', gesture: 'guard',
  },
  irritation: {
    valence: -0.44, arousal: 0.56, decayRate: 0.09, tensionDelta: 0.22, approachDelta: 0.04, avoidanceDelta: 0.12, controlDelta: -0.06, socialSafetyDelta: -0.12,
    enduringMap: [{ kind: 'resentment', weight: 0.22, minIntensity: 0.4 }],
    facial: 'irritated', posture: 'arguing', gesture: 'scoff',
  },
  anger: {
    valence: -0.68, arousal: 0.8, decayRate: 0.08, tensionDelta: 0.34, approachDelta: 0.24, avoidanceDelta: -0.06, controlDelta: 0.04, socialSafetyDelta: -0.24,
    enduringMap: [{ kind: 'resentment', weight: 0.36, minIntensity: 0.42 }, { kind: 'distrust', weight: 0.22, minIntensity: 0.45 }],
    facial: 'frown', posture: 'arguing', gesture: 'point',
  },
  rage: {
    valence: -0.92, arousal: 0.96, decayRate: 0.1, tensionDelta: 0.46, approachDelta: 0.36, avoidanceDelta: -0.14, controlDelta: -0.18, socialSafetyDelta: -0.34,
    enduringMap: [{ kind: 'resentment', weight: 0.45, minIntensity: 0.5 }],
    facial: 'frown', posture: 'pushing_away', gesture: 'push_away',
  },
  sadness: {
    valence: -0.62, arousal: 0.24, decayRate: 0.06, tensionDelta: 0.08, approachDelta: -0.2, avoidanceDelta: 0.22, controlDelta: -0.16, socialSafetyDelta: -0.12,
    enduringMap: [{ kind: 'prolonged_sadness', weight: 0.34, minIntensity: 0.4 }, { kind: 'depression', weight: 0.22, minIntensity: 0.5 }, { kind: 'loneliness', weight: 0.18, minIntensity: 0.42 }],
    facial: 'sad', posture: 'distancing', gesture: 'pause',
  },
  disappointment: {
    valence: -0.52, arousal: 0.32, decayRate: 0.07, tensionDelta: 0.12, approachDelta: -0.16, avoidanceDelta: 0.18, controlDelta: -0.14, socialSafetyDelta: -0.16,
    enduringMap: [{ kind: 'disillusionment', weight: 0.32, minIntensity: 0.42 }, { kind: 'resentment', weight: 0.18, minIntensity: 0.46 }],
    facial: 'frown', posture: 'distancing', gesture: 'shrug',
  },
  embarrassment: {
    valence: -0.38, arousal: 0.62, decayRate: 0.12, tensionDelta: 0.22, approachDelta: -0.14, avoidanceDelta: 0.26, controlDelta: -0.16, socialSafetyDelta: -0.14,
    enduringMap: [{ kind: 'prolonged_anxiety', weight: 0.12, minIntensity: 0.55 }],
    facial: 'blush_embarrassed', posture: 'nervous_fidget', gesture: 'pause',
  },
  shame: {
    valence: -0.72, arousal: 0.54, decayRate: 0.06, tensionDelta: 0.28, approachDelta: -0.26, avoidanceDelta: 0.34, controlDelta: -0.26, socialSafetyDelta: -0.26,
    enduringMap: [{ kind: 'depression', weight: 0.24, minIntensity: 0.5 }, { kind: 'loneliness', weight: 0.2, minIntensity: 0.45 }],
    facial: 'blush_embarrassed', posture: 'distancing', gesture: 'pause',
  },
  disgust: {
    valence: -0.66, arousal: 0.58, decayRate: 0.1, tensionDelta: 0.2, approachDelta: -0.26, avoidanceDelta: 0.32, controlDelta: 0.02, socialSafetyDelta: -0.18,
    enduringMap: [{ kind: 'distrust', weight: 0.24, minIntensity: 0.45 }],
    facial: 'frown', posture: 'pushing_away', gesture: 'scoff',
  },
  annoyance: {
    valence: -0.36, arousal: 0.46, decayRate: 0.11, tensionDelta: 0.16, approachDelta: -0.04, avoidanceDelta: 0.12, controlDelta: -0.04, socialSafetyDelta: -0.08,
    enduringMap: [{ kind: 'resentment', weight: 0.14, minIntensity: 0.45 }],
    facial: 'irritated', posture: 'distancing', gesture: 'scoff',
  },
  anxiety: {
    valence: -0.48, arousal: 0.68, decayRate: 0.07, tensionDelta: 0.3, approachDelta: -0.14, avoidanceDelta: 0.26, controlDelta: -0.22, socialSafetyDelta: -0.18,
    enduringMap: [{ kind: 'prolonged_anxiety', weight: 0.36, minIntensity: 0.4 }],
    facial: 'startled', posture: 'nervous_fidget', gesture: 'pause',
  },
  worry: {
    valence: -0.4, arousal: 0.52, decayRate: 0.07, tensionDelta: 0.22, approachDelta: -0.06, avoidanceDelta: 0.16, controlDelta: -0.14, socialSafetyDelta: -0.12,
    enduringMap: [{ kind: 'prolonged_anxiety', weight: 0.26, minIntensity: 0.4 }],
    facial: 'frown', posture: 'nervous_fidget', gesture: 'pause',
  },
  // Complex & Mixed
  fascination: {
    valence: 0.56, arousal: 0.64, decayRate: 0.07, tensionDelta: 0.04, approachDelta: 0.32, avoidanceDelta: -0.12, controlDelta: 0.02, socialSafetyDelta: 0.08,
    enduringMap: [{ kind: 'infatuation', weight: 0.28, minIntensity: 0.45 }, { kind: 'inspiration', weight: 0.26, minIntensity: 0.4 }],
    facial: 'affectionate', posture: 'approaching', gesture: 'lantern_raise',
  },
  awkwardness: {
    valence: -0.2, arousal: 0.5, decayRate: 0.11, tensionDelta: 0.18, approachDelta: -0.06, avoidanceDelta: 0.16, controlDelta: -0.12, socialSafetyDelta: -0.08,
    facial: 'blush_embarrassed', posture: 'nervous_fidget', gesture: 'shrug',
  },
  pride: {
    valence: 0.72, arousal: 0.58, decayRate: 0.06, tensionDelta: -0.1, approachDelta: 0.24, avoidanceDelta: -0.18, controlDelta: 0.26, socialSafetyDelta: 0.16,
    enduringMap: [{ kind: 'pride', weight: 0.42, minIntensity: 0.38 }],
    facial: 'proud', posture: 'demonstrative', gesture: 'lantern_raise',
  },
  guilt: {
    valence: -0.56, arousal: 0.48, decayRate: 0.06, tensionDelta: 0.24, approachDelta: 0.06, avoidanceDelta: 0.14, controlDelta: -0.16, socialSafetyDelta: -0.14,
    enduringMap: [{ kind: 'prolonged_sadness', weight: 0.18, minIntensity: 0.48 }],
    facial: 'sad', posture: 'nervous_fidget', gesture: 'shrug',
  },
  relief_after_fear: {
    valence: 0.52, arousal: 0.58, decayRate: 0.1, tensionDelta: -0.26, approachDelta: 0.14, avoidanceDelta: -0.16, controlDelta: 0.16, socialSafetyDelta: 0.18,
    enduringMap: [{ kind: 'sustained_safety', weight: 0.28, minIntensity: 0.4 }, { kind: 'gratitude', weight: 0.22, minIntensity: 0.42 }],
    facial: 'smile', posture: 'relaxed', gesture: 'pause',
  },
  joy_with_anxiety: {
    valence: 0.24, arousal: 0.72, decayRate: 0.08, tensionDelta: 0.16, approachDelta: 0.18, avoidanceDelta: 0.14, controlDelta: -0.06, socialSafetyDelta: 0.04,
    enduringMap: [{ kind: 'infatuation', weight: 0.26, minIntensity: 0.42 }, { kind: 'prolonged_anxiety', weight: 0.14, minIntensity: 0.48 }],
    facial: 'blush_embarrassed', posture: 'nervous_fidget', gesture: 'wave',
  },
  envy_with_admiration: {
    valence: -0.06, arousal: 0.62, decayRate: 0.07, tensionDelta: 0.18, approachDelta: 0.16, avoidanceDelta: 0.08, controlDelta: -0.08, socialSafetyDelta: -0.06,
    enduringMap: [{ kind: 'envy', weight: 0.3, minIntensity: 0.4 }, { kind: 'deep_respect', weight: 0.22, minIntensity: 0.4 }],
    facial: 'frown', posture: 'approaching', gesture: 'nod',
  },
  love_with_jealousy: {
    valence: 0.08, arousal: 0.78, decayRate: 0.06, tensionDelta: 0.3, approachDelta: 0.3, avoidanceDelta: 0.12, controlDelta: -0.14, socialSafetyDelta: -0.12,
    enduringMap: [{ kind: 'infatuation', weight: 0.28, minIntensity: 0.38 }, { kind: 'jealousy', weight: 0.42, minIntensity: 0.36 }],
    facial: 'irritated', posture: 'approaching', gesture: 'point',
  },
  respect_with_fear: {
    valence: -0.14, arousal: 0.66, decayRate: 0.07, tensionDelta: 0.26, approachDelta: -0.04, avoidanceDelta: 0.24, controlDelta: -0.16, socialSafetyDelta: -0.1,
    enduringMap: [{ kind: 'deep_respect', weight: 0.28, minIntensity: 0.4 }, { kind: 'prolonged_anxiety', weight: 0.2, minIntensity: 0.42 }],
    facial: 'startled', posture: 'defensive', gesture: 'nod',
  },
  anger_with_affection: {
    valence: -0.18, arousal: 0.72, decayRate: 0.07, tensionDelta: 0.28, approachDelta: 0.22, avoidanceDelta: 0.1, controlDelta: -0.08, socialSafetyDelta: -0.06,
    enduringMap: [{ kind: 'attachment', weight: 0.22, minIntensity: 0.38 }, { kind: 'resentment', weight: 0.28, minIntensity: 0.4 }],
    facial: 'frown', posture: 'arguing', gesture: 'point',
  },
  // Extended emotional nuances used by speech, feedback, and social card triggers
  offense: {
    valence: -0.68, arousal: 0.66, decayRate: 0.06, tensionDelta: 0.28, approachDelta: -0.1, avoidanceDelta: 0.22, controlDelta: -0.14, socialSafetyDelta: -0.24,
    enduringMap: [{ kind: 'resentment', weight: 0.42, minIntensity: 0.35 }, { kind: 'distrust', weight: 0.22, minIntensity: 0.42 }],
    facial: 'frown', posture: 'distancing', gesture: 'scoff',
  },
  warmth: {
    valence: 0.64, arousal: 0.36, decayRate: 0.07, tensionDelta: -0.18, approachDelta: 0.24, avoidanceDelta: -0.16, controlDelta: 0.08, socialSafetyDelta: 0.22,
    enduringMap: [{ kind: 'belonging', weight: 0.24, minIntensity: 0.36 }, { kind: 'attachment', weight: 0.2, minIntensity: 0.42 }],
    facial: 'smile', posture: 'approaching', gesture: 'wave',
  },
  tenderness: {
    valence: 0.76, arousal: 0.34, decayRate: 0.06, tensionDelta: -0.22, approachDelta: 0.28, avoidanceDelta: -0.22, controlDelta: 0.06, socialSafetyDelta: 0.26,
    enduringMap: [{ kind: 'attachment', weight: 0.34, minIntensity: 0.36 }, { kind: 'infatuation', weight: 0.26, minIntensity: 0.45 }],
    facial: 'affectionate', posture: 'embracing', gesture: 'touch',
  },
  frustration: {
    valence: -0.5, arousal: 0.62, decayRate: 0.09, tensionDelta: 0.24, approachDelta: 0.02, avoidanceDelta: 0.14, controlDelta: -0.18, socialSafetyDelta: -0.1,
    enduringMap: [{ kind: 'disillusionment', weight: 0.2, minIntensity: 0.46 }],
    facial: 'irritated', posture: 'nervous_fidget', gesture: 'shrug',
  },
  unease: {
    valence: -0.34, arousal: 0.52, decayRate: 0.09, tensionDelta: 0.2, approachDelta: -0.1, avoidanceDelta: 0.18, controlDelta: -0.12, socialSafetyDelta: -0.14,
    enduringMap: [{ kind: 'prolonged_anxiety', weight: 0.2, minIntensity: 0.45 }],
    facial: 'frown', posture: 'nervous_fidget', gesture: 'pause',
  },
  contempt: {
    valence: -0.62, arousal: 0.44, decayRate: 0.07, tensionDelta: 0.14, approachDelta: -0.18, avoidanceDelta: 0.22, controlDelta: 0.12, socialSafetyDelta: -0.2,
    enduringMap: [{ kind: 'distrust', weight: 0.28, minIntensity: 0.42 }, { kind: 'resentment', weight: 0.2, minIntensity: 0.45 }],
    facial: 'irritated', posture: 'pushing_away', gesture: 'scoff',
  },
  panic: {
    valence: -0.88, arousal: 0.96, decayRate: 0.13, tensionDelta: 0.46, approachDelta: -0.38, avoidanceDelta: 0.5, controlDelta: -0.38, socialSafetyDelta: -0.32,
    enduringMap: [{ kind: 'prolonged_anxiety', weight: 0.36, minIntensity: 0.48 }],
    facial: 'startled', posture: 'defensive', gesture: 'guard',
  },
  curiosity: {
    valence: 0.42, arousal: 0.54, decayRate: 0.1, tensionDelta: -0.04, approachDelta: 0.26, avoidanceDelta: -0.12, controlDelta: 0.08, socialSafetyDelta: 0.08,
    enduringMap: [{ kind: 'inspiration', weight: 0.22, minIntensity: 0.42 }],
    facial: 'confident', posture: 'approaching', gesture: 'nod',
  },
  boredom: {
    valence: -0.22, arousal: 0.18, decayRate: 0.07, tensionDelta: 0.06, approachDelta: 0.14, avoidanceDelta: 0.04, controlDelta: -0.06, socialSafetyDelta: -0.04,
    facial: 'neutral', posture: 'relaxed', gesture: 'shrug',
  },
  shock: {
    valence: -0.64, arousal: 0.9, decayRate: 0.15, tensionDelta: 0.36, approachDelta: -0.22, avoidanceDelta: 0.34, controlDelta: -0.28, socialSafetyDelta: -0.2,
    facial: 'startled', posture: 'defensive', gesture: 'pause',
  },
};

const ENDURING_META: Record<
  HesolEnduringStateKind,
  {
    reinforcement: string[];
    attenuation: string[];
    tendencies: string[];
    valenceBias: number;
    arousalBias: number;
  }
> = {
  infatuation: {
    reinforcement: ['shared_positive_experience', 'compliment', 'mutual_help', 'proximity_attention', 'memory_reactivation'],
    attenuation: ['repeated_rejection', 'prolonged_separation', 'betrayal', 'reappraisal'],
    tendencies: ['seek_proximity', 'flirt_impress', 'prefer_meeting_over_routine', 'jealousy_vulnerability'],
    valenceBias: 0.42, arousalBias: 0.32,
  },
  attachment: {
    reinforcement: ['mutual_help', 'shared_danger', 'consistent_trust', 'comfort_received'],
    attenuation: ['betrayal', 'prolonged_abandonment', 'severe_humiliation'],
    tendencies: ['protect_other', 'seek_company', 'forgive_minor_slights', 'grief_on_loss'],
    valenceBias: 0.34, arousalBias: 0.08,
  },
  resentment: {
    reinforcement: ['perceived_humiliation', 'broken_expectation', 'ignored_repeatedly', 'lack_of_apology', 'unfairness'],
    attenuation: ['sincere_apology', 'compensation', 'mediation', 'positive_reappraisal'],
    tendencies: ['refuse_help', 'sarcasm_tease', 'cold_distance', 'demand_apology'],
    valenceBias: -0.44, arousalBias: 0.22,
  },
  jealousy: {
    reinforcement: ['rival_attention_to_beloved', 'exclusion', 'uncertainty_in_bond'],
    attenuation: ['reassurance', 'exclusive_attention', 'reappraisal'],
    tendencies: ['intervene_in_others_conversation', 'possessive_approach', 'provocation'],
    valenceBias: -0.36, arousalBias: 0.38,
  },
  envy: {
    reinforcement: ['others_public_praise', 'status_gap', 'skill_display_by_rival'],
    attenuation: ['own_achievement', 'cooperation', 'mentorship'],
    tendencies: ['compete_status', 'undermine_or_outperform', 'demonstrate_skill'],
    valenceBias: -0.26, arousalBias: 0.22,
  },
  pride: {
    reinforcement: ['public_recognition', 'craft_success', 'victory', 'admiration_received'],
    attenuation: ['public_failure', 'humiliation'],
    tendencies: ['demonstrate_skill', 'boast', 'lead_group', 'defend_honor'],
    valenceBias: 0.38, arousalBias: 0.2,
  },
  loneliness: {
    reinforcement: ['prolonged_isolation', 'ignored_by_peers', 'unanswered_calls'],
    attenuation: ['warm_conversation', 'group_ritual', 'comfort_received'],
    tendencies: ['seek_company', 'seek_attention', 'withdraw_if_rejected'],
    valenceBias: -0.34, arousalBias: -0.14,
  },
  depression: {
    reinforcement: ['repeated_failure', 'loss', 'chronic_loneliness', 'lack_of_support', 'negative_rumination'],
    attenuation: ['sustained_support', 'meaningful_success', 'rest_and_warmth', 'reappraisal'],
    tendencies: ['seek_solitude', 'seek_comfort', 'reduced_routine_drive', 'quiet_speech'],
    valenceBias: -0.52, arousalBias: -0.32,
  },
  prolonged_sadness: {
    reinforcement: ['loss_reminder', 'disappointment', 'isolation'],
    attenuation: ['comfort_received', 'time_and_reappraisal', 'shared_joy'],
    tendencies: ['seek_comfort', 'quiet_reflection', 'avoid_conflict'],
    valenceBias: -0.4, arousalBias: -0.2,
  },
  inspiration: {
    reinforcement: ['creative_discovery', 'admired_skill', 'encouragement', 'successful_experiment'],
    attenuation: ['exhaustion', 'harsh_ridicule'],
    tendencies: ['create_craft', 'improvise', 'teach_or_show', 'start_initiative'],
    valenceBias: 0.42, arousalBias: 0.3,
  },
  euphoria: {
    reinforcement: ['major_success', 'celebration', 'relief_from_danger', 'mutual_joy', 'social_recognition'],
    attenuation: ['fatigue', 'new_threat', 'natural_settling'],
    tendencies: ['dance_sing', 'celebrate', 'joke_play', 'generous_sharing', 'bold_absurd_stunt'],
    valenceBias: 0.56, arousalBias: 0.42,
  },
  emotional_exhaustion: {
    reinforcement: ['chronic_tension', 'repeated_conflict', 'high_fatigue', 'constant_suppression'],
    attenuation: ['rest', 'solitude', 'calm_support'],
    tendencies: ['avoid_conversation', 'seek_solitude', 'short_terse_speech', 'low_patience'],
    valenceBias: -0.32, arousalBias: -0.26,
  },
  prolonged_anxiety: {
    reinforcement: ['uncertain_threat', 'ambiguous_rumors', 'crowd_stress', 'unresolved_danger'],
    attenuation: ['verified_safety', 'reassurance', 'successful_check'],
    tendencies: ['observe_and_warn', 'verify_rumors', 'cautious_distance'],
    valenceBias: -0.34, arousalBias: 0.34,
  },
  distrust: {
    reinforcement: ['exposed_lie', 'betrayal', 'suspicious_behavior'],
    attenuation: ['consistent_honesty', 'kept_promises'],
    tendencies: ['verify_claims', 'refuse_cooperation', 'keep_distance'],
    valenceBias: -0.3, arousalBias: 0.12,
  },
  gratitude: {
    reinforcement: ['help_received', 'gift_received', 'saved_from_danger', 'comfort_received'],
    attenuation: ['repaid_obligation', 'subsequent_betrayal'],
    tendencies: ['repay_kindness', 'praise_other', 'defend_benefactor'],
    valenceBias: 0.36, arousalBias: 0.1,
  },
  belonging: {
    reinforcement: ['group_ritual', 'shared_celebration', 'mutual_work', 'accepted_introduction'],
    attenuation: ['exclusion', 'ostracism'],
    tendencies: ['join_group_activity', 'celebrate_together', 'support_peers'],
    valenceBias: 0.36, arousalBias: 0.12,
  },
  grief: {
    reinforcement: ['death_of_attached_person', 'loss_memory_reactivation'],
    attenuation: ['mourning_ritual', 'social_comfort', 'gradual_integration'],
    tendencies: ['mourn', 'seek_comfort_or_solitude', 'remember_lost'],
    valenceBias: -0.58, arousalBias: -0.18,
  },
  disillusionment: {
    reinforcement: ['broken_trust', 'unmet_expectation', 'exposed_hypocrisy'],
    attenuation: ['sincere_redemption', 'new_positive_evidence'],
    tendencies: ['withdraw_loyalty', 'skeptical_speech', 'avoid_target'],
    valenceBias: -0.38, arousalBias: -0.08,
  },
  deep_respect: {
    reinforcement: ['witnessed_mastery', 'courage', 'fair_leadership', 'kept_word'],
    attenuation: ['cowardice', 'exposed_lie'],
    tendencies: ['listen_attentively', 'ask_to_learn', 'publicly_support'],
    valenceBias: 0.32, arousalBias: 0.1,
  },
  emotional_dependence: {
    reinforcement: ['high_attachment_plus_uncertainty', 'fear_of_rejection', 'repeated_reassurance_seeking'],
    attenuation: ['growing_confidence', 'broad_belonging'],
    tendencies: ['stay_near_target', 'high_sensitivity_to_ignoring', 'seek_validation'],
    valenceBias: 0.04, arousalBias: 0.24,
  },
  sustained_safety: {
    reinforcement: ['calm_settlement', 'trusted_neighbors', 'resolved_threat', 'warm_shelter'],
    attenuation: ['raid', 'conflict', 'starvation'],
    tendencies: ['play_and_leisure', 'open_introductions', 'creative_craft'],
    valenceBias: 0.3, arousalBias: -0.12,
  },
};

// ============================================================================
// 2. INITIALIZATION (Embedded inside Subject.rzx.hesol)
// ============================================================================

export function ensureHesolState(subject: Subject, seed = 4242): HesolEmotionalState {
  if (subject.rzx.hesol) return subject.rzx.hesol;

  const h = hashString(`${subject.id}:${seed}:hesol`);
  const sp = subject.species ?? subject.biology?.species ?? 'human';
  const ext = subject.rzx.tokens['προλεκτικη-κοινοτητα-υφης']?.activation ?? 0.45;
  const ret = subject.rzx.tokens['αορατη-πυκνωση-επικοινωνιας']?.activation ?? 0.4;
  const inh = subject.rzx.prefrontal.inhibition ?? 0.5;
  const agg = subject.aggression ?? 0.25;

  const tendencies: HesolTendencies = {
    openness: clamp01(0.32 + ext * 0.42 - ret * 0.18 + unitRand(h + 1) * 0.22 + (sp === 'undead' ? -0.14 : 0)),
    withdrawnness: clamp01(0.2 + ret * 0.44 - ext * 0.2 + unitRand(h + 2) * 0.22 + (sp === 'undead' ? 0.18 : 0)),
    wariness: clamp01(0.24 + (subject.rzx.limbic.threat ?? 0.1) * 0.3 + unitRand(h + 3) * 0.24),
    optimism: clamp01(0.38 + (subject.rzx.limbic.valence ?? 0) * 0.2 + unitRand(h + 4) * 0.34 + (sp === 'undead' ? -0.12 : 0)),
    irritability: clamp01(0.18 + agg * 0.42 + unitRand(h + 5) * 0.24 + (sp === 'orc' ? 0.1 : 0)),
    rejectionSensitivity: clamp01(0.22 + unitRand(h + 6) * 0.48),
    impulsivity: clamp01(0.58 - inh * 0.45 + unitRand(h + 7) * 0.24 + (sp === 'orc' ? 0.08 : sp === 'elf' ? -0.08 : 0)),
    confidence: clamp01(0.35 + (subject.influence ?? 0) * 0.08 + unitRand(h + 8) * 0.36),
    socialAnxiety: clamp01(0.16 + ret * 0.28 + unitRand(h + 9) * 0.3),
    supportSeeking: clamp01(0.25 + ext * 0.36 + unitRand(h + 10) * 0.26),
    resilience: clamp01(0.35 + inh * 0.25 + unitRand(h + 11) * 0.3),
    riskTaking: clamp01(0.22 + agg * 0.28 - inh * 0.2 + unitRand(h + 12) * 0.32),
    conflictAvoidance: clamp01(0.56 - agg * 0.4 + unitRand(h + 13) * 0.26),
    empathyContagion: clamp01(0.26 + ext * 0.36 + unitRand(h + 14) * 0.28 + (sp === 'undead' ? -0.16 : 0)),
  };

  const psychophys: HesolPsychophysiology = {
    tension: clamp01(subject.rzx.limbic.threat * 0.65 + (subject.fatigue ?? 0) * 0.25),
    control: clamp01(0.45 + tendencies.confidence * 0.35 - subject.rzx.limbic.threat * 0.3),
    uncertainty: clamp01(subject.rzx.limbicDetail?.uncertaintyLoad ?? 0.22),
    approach: clamp01(0.35 + subject.rzx.limbic.opportunity * 0.4 + tendencies.openness * 0.2),
    avoidance: clamp01(0.18 + subject.rzx.limbic.threat * 0.55 + tendencies.wariness * 0.2),
    socialSafety: clamp01(0.52 + tendencies.optimism * 0.2 - tendencies.socialAnxiety * 0.25),
    attentionalFocus: clamp01(subject.rzx.prefrontal.focus ?? 0.55),
    socialExposure: 0.15,
  };

  const hesol: HesolEmotionalState = {
    reactions: [],
    states: [],
    tendencies,
    psychophys,
    regulation: {
      strategy: 'express',
      feltEmotion: 'neutral',
      displayedEmotion: 'neutral',
      isMasked: false,
      regretLoad: 0,
      selfControlReserve: clamp01(0.55 + inh * 0.35),
      lastRegulatedTick: 0,
    },
    nonverbal: {
      eyeContact: false,
      avertingGaze: false,
      facialExpression: 'neutral',
      posture: 'relaxed',
      gestureIntent: 'none',
      socialDistanceIntent: 'normal',
      isMasked: false,
      intensity: 0.15,
      lastUpdatedTick: 0,
    },
    contradictionLevel: 0,
    lastSocialContactTick: 0,
    lastEmotionalStepTick: 0,
    totalReactionsTriggered: 0,
    totalReappraisals: 0,
  };

  subject.rzx.hesol = hesol;
  return hesol;
}

// ============================================================================
// 3. RELATION HELPER (Multi-dimensional AsymmetricRelation)
// ============================================================================

export function ensureMultiDimRelation(subject: Subject, targetId: string, tick: number): AsymmetricRelation {
  let rel = subject.relations[targetId];
  if (!rel) {
    rel = {
      targetId,
      familiarity: 0.08,
      trust: 0.45,
      reliance: 0.25,
      wariness: 0.18,
      obligation: 0,
      sharedEvents: 0,
      lastInteractionTick: tick,
      respect: 0.45,
      affection: 0.4,
      attachment: 0.08,
      love: 0,
      fear: 0.06,
      jealousy: 0,
      gratitude: 0.05,
      irritation: 0.04,
      resentment: 0.03,
      envy: 0.02,
      contempt: 0.02,
    };
    subject.relations[targetId] = rel;
  } else {
    if (rel.respect === undefined) rel.respect = clamp01(rel.trust * 0.8 + 0.1);
    if (rel.affection === undefined) rel.affection = clamp01(rel.trust * 0.75 + 0.1);
    if (rel.attachment === undefined) rel.attachment = clamp01(rel.familiarity * rel.trust * 0.6);
    if (rel.love === undefined) rel.love = 0;
    if (rel.fear === undefined) rel.fear = clamp01(rel.wariness * 0.5);
    if (rel.jealousy === undefined) rel.jealousy = 0;
    if (rel.gratitude === undefined) rel.gratitude = 0.05;
    if (rel.irritation === undefined) rel.irritation = 0.04;
    if (rel.resentment === undefined) rel.resentment = 0.03;
    if (rel.envy === undefined) rel.envy = 0.02;
    if (rel.contempt === undefined) rel.contempt = 0.02;
  }
  return rel;
}

// ============================================================================
// 4. LEVEL 1 -> LEVEL 2 -> MEMORY -> PFC REGULATION -> LEVEL 3 CAUSAL ENGINE
// ============================================================================

export interface EmotionalTriggerInput {
  kind: HesolReactionKind | string;
  intensity: number; // 0..1 raw event intensity
  origin: string;
  targetId?: string;
  blendedWith?: HesolReactionKind | string;
  memorySummary?: string;
  memoryTags?: string[];
  reinforceEnduring?: HesolEnduringStateKind;
  attenuateEnduring?: HesolEnduringStateKind;
  isPublic?: boolean;
  bypassPersonalModulation?: boolean;
}

export function triggerEmotionalReaction(
  state: WorldState,
  subject: Subject,
  input: EmotionalTriggerInput,
): HesolReaction | null {
  if (!subject.alive) return null;
  if (state.ablation?.hesolEnabled === false) return null;
  const hesol = ensureHesolState(subject, state.seed);
  const spec = REACTION_SPECS[input.kind] ?? REACTION_SPECS.joy;
  const blendSpec = input.blendedWith ? REACTION_SPECS[input.blendedWith] : undefined;

  // Individualized emotional appraisal (character + current state + relations + physiology!)
  let mult = 1.0;
  if (!input.bypassPersonalModulation) {
    const t = hesol.tendencies;
    const rel = input.targetId ? ensureMultiDimRelation(subject, input.targetId, state.tick) : undefined;
    const relWeight = rel ? 0.78 + rel.familiarity * 0.35 + (rel.attachment ?? 0) * 0.32 : 1.0;
    const fatigueAmp = spec.valence < 0 ? 1 + (subject.fatigue ?? 0) * 0.25 : 1 - (subject.fatigue ?? 0) * 0.14;
    if (spec.valence > 0) {
      mult = (0.76 + t.optimism * 0.32 + t.openness * 0.18) * relWeight * fatigueAmp;
    } else {
      const sens =
        input.kind === 'irritation' || input.kind === 'anger' || input.kind === 'rage'
          ? 0.74 + t.irritability * 0.42
          : input.kind === 'embarrassment' || input.kind === 'shame' || input.kind === 'disappointment' || input.kind === 'offense'
            ? 0.72 + t.rejectionSensitivity * 0.44 - t.resilience * 0.14 + (input.isPublic ? 0.18 : 0)
            : input.kind === 'fear' || input.kind === 'fright' || input.kind === 'anxiety' || input.kind === 'panic' || input.kind === 'unease'
              ? 0.74 + t.wariness * 0.38 - t.resilience * 0.16
              : 0.78 + (1 - t.resilience) * 0.32;
      mult = sens * relWeight * fatigueAmp;
    }
  }

  const effectiveIntensity = clamp01(input.intensity * mult);
  if (effectiveIntensity < 0.06) return null;

  const valence = blendSpec ? clamp11((spec.valence + blendSpec.valence) * 0.5) : spec.valence;
  const arousal = blendSpec ? clamp01(Math.max(spec.arousal, blendSpec.arousal)) : spec.arousal;

  const reaction: HesolReaction = {
    id: `emo-${state.tick}-${subject.id}-${hesol.totalReactionsTriggered++}`,
    kind: input.kind,
    intensity: Number(effectiveIntensity.toFixed(3)),
    valence: Number(valence.toFixed(3)),
    arousal: Number(arousal.toFixed(3)),
    targetId: input.targetId,
    origin: input.origin,
    createdTick: state.tick,
    decayRate: spec.decayRate,
    blendedWith: input.blendedWith,
  };

  // Merge or push into active reactions (keeps simultaneous contradictory emotions alive!)
  const existingIdx = hesol.reactions.findIndex((r) => r.kind === reaction.kind && r.targetId === reaction.targetId);
  if (existingIdx >= 0) {
    const ex = hesol.reactions[existingIdx];
    ex.intensity = Number(clamp01(Math.max(ex.intensity, reaction.intensity) + reaction.intensity * 0.25).toFixed(3));
    ex.createdTick = state.tick;
    ex.origin = reaction.origin;
    if (reaction.blendedWith) ex.blendedWith = reaction.blendedWith;
  } else {
    hesol.reactions.push(reaction);
    if (hesol.reactions.length > 10) {
      hesol.reactions.sort((a, b) => b.intensity - a.intensity);
      hesol.reactions.length = 10;
    }
  }

  // Update psychophysiology immediately
  const pp = hesol.psychophys;
  pp.tension = clamp01(pp.tension + spec.tensionDelta * effectiveIntensity);
  pp.approach = clamp01(pp.approach + spec.approachDelta * effectiveIntensity);
  pp.avoidance = clamp01(pp.avoidance + spec.avoidanceDelta * effectiveIntensity);
  pp.control = clamp01(pp.control + spec.controlDelta * effectiveIntensity);
  pp.socialSafety = clamp01(pp.socialSafety + spec.socialSafetyDelta * effectiveIntensity);
  if (input.isPublic) pp.socialExposure = clamp01(pp.socialExposure + 0.22 * effectiveIntensity);

  // Encode emotional memory directly into Subject.memories (when emotional memory enabled)
  let linkedMemoryId: string | undefined;
  if (
    state.ablation?.memoryEnabled !== false &&
    state.ablation?.hesolEmotionalMemoryEnabled !== false &&
    effectiveIntensity >= 0.26
  ) {
    const memTags = [
      'hesol',
      String(input.kind),
      ...(input.blendedWith ? [String(input.blendedWith)] : []),
      ...(input.memoryTags ?? []),
    ];
    const encoded = encodeMemory(
      subject,
      {
        tick: state.tick,
        channel: input.targetId ? 'social' : 'episodic',
        summary: input.memorySummary ?? `Переживание (${input.kind}): ${input.origin}`,
        sourceId: input.targetId ?? 'self',
        hopCount: 0,
        confidence: clamp01(0.62 + effectiveIntensity * 0.24 - pp.uncertainty * 0.22), // strong emotion != 100% accuracy!
        emotionalCharge: clamp11(valence * effectiveIntensity),
        salience: clamp01(0.38 + effectiveIntensity * 0.56), // emotionally charged events recall easier
        location: { ...subject.pos },
        mutated: false,
        tags: memTags,
        emotionTags: input.blendedWith ? [String(input.kind), String(input.blendedWith)] : [String(input.kind)],
        emotionIntensity: Number(effectiveIntensity.toFixed(3)),
        relatedActorIds: input.targetId ? [input.targetId] : undefined,
        emotionOrigin: input.origin,
        reappraisalCount: 0,
      },
      true,
    );
    linkedMemoryId = encoded?.id;
  }

  // Causal formation / reinforcement of Level-2 enduring states (NOT timers!)
  if (spec.enduringMap) {
    for (const m of spec.enduringMap) {
      if (effectiveIntensity >= m.minIntensity) {
        reinforceEnduringState(state, subject, m.kind, effectiveIntensity * m.weight, input.origin, input.targetId, linkedMemoryId);
      }
    }
  }
  if (input.reinforceEnduring) {
    reinforceEnduringState(state, subject, input.reinforceEnduring, effectiveIntensity * 0.42, input.origin, input.targetId, linkedMemoryId);
  }
  if (input.attenuateEnduring) {
    attenuateEnduringState(hesol, input.attenuateEnduring, effectiveIntensity * 0.45, input.targetId, `ослаблено: ${input.origin}`);
  }

  // Update multi-dimensional AsymmetricRelation when targetId present
  if (input.targetId) {
    const rel = ensureMultiDimRelation(subject, input.targetId, state.tick);
    rel.lastInteractionTick = state.tick;
    if (input.kind === 'gratitude') rel.gratitude = clamp01((rel.gratitude ?? 0) + 0.14 * effectiveIntensity);
    if (input.kind === 'admiration' || input.kind === 'respect_with_fear') rel.respect = clamp01((rel.respect ?? 0.45) + 0.12 * effectiveIntensity);
    if (input.kind === 'joy' || input.kind === 'delight' || input.kind === 'amusement' || input.kind === 'fascination') {
      rel.affection = clamp01((rel.affection ?? 0.4) + 0.1 * effectiveIntensity);
    }
    if (input.kind === 'irritation' || input.kind === 'annoyance') rel.irritation = clamp01((rel.irritation ?? 0) + 0.14 * effectiveIntensity);
    if (input.kind === 'anger' || input.kind === 'rage' || input.kind === 'anger_with_affection') {
      rel.resentment = clamp01((rel.resentment ?? 0) + 0.12 * effectiveIntensity);
      rel.irritation = clamp01((rel.irritation ?? 0) + 0.12 * effectiveIntensity);
    }
    if (input.kind === 'fear' || input.kind === 'fright' || input.kind === 'respect_with_fear') {
      rel.fear = clamp01((rel.fear ?? 0) + 0.14 * effectiveIntensity);
      rel.wariness = clamp01(rel.wariness + 0.1 * effectiveIntensity);
    }
    if (input.kind === 'disgust') rel.contempt = clamp01((rel.contempt ?? 0) + 0.12 * effectiveIntensity);
    if (input.kind === 'love_with_jealousy') {
      rel.jealousy = clamp01((rel.jealousy ?? 0) + 0.18 * effectiveIntensity);
      rel.love = clamp01((rel.love ?? 0) + 0.08 * effectiveIntensity);
    }
    if (input.kind === 'envy_with_admiration') {
      rel.envy = clamp01((rel.envy ?? 0) + 0.14 * effectiveIntensity);
      rel.respect = clamp01((rel.respect ?? 0.45) + 0.08 * effectiveIntensity);
    }
  }

  // Recompute contradiction, PFC regulation, Limbic sync & nonverbal expression
  evaluatePfcEmotionalRegulation(state, subject, hesol);
  syncHesolToLimbicAndNonverbal(state, subject, hesol);
  return reaction;
}

export function reinforceEnduringState(
  state: WorldState,
  subject: Subject,
  kind: HesolEnduringStateKind,
  delta: number,
  reason: string,
  targetId?: string,
  linkedMemoryId?: string,
): HesolEnduringState | null {
  if (state.ablation?.hesolEnabled === false || delta <= 0.01) return null;
  const hesol = ensureHesolState(subject, state.seed);
  const meta = ENDURING_META[kind];

  let existing = hesol.states.find((s) => s.kind === kind && (s.targetId ?? '') === (targetId ?? ''));
  if (!existing) {
    existing = {
      id: `est-${kind}-${targetId ?? 'self'}-${state.tick}`,
      kind,
      intensity: Number(clamp01(delta).toFixed(3)),
      targetId,
      origin: reason,
      history: [`+${delta.toFixed(2)}: ${reason}`],
      startedTick: state.tick,
      lastUpdatedTick: state.tick,
      durationTicks: 0,
      reinforcementTriggers: [...meta.reinforcement],
      attenuationTriggers: [...meta.attenuation],
      linkedMemoryIds: linkedMemoryId ? [linkedMemoryId] : [],
      behavioralTendencies: [...meta.tendencies],
    };
    hesol.states.push(existing);
    if (hesol.states.length > 12) {
      hesol.states.sort((a, b) => b.intensity - a.intensity);
      hesol.states.length = 12;
    }
  } else {
    existing.intensity = Number(clamp01(existing.intensity + delta * (1 - existing.intensity * 0.25)).toFixed(3));
    existing.lastUpdatedTick = state.tick;
    existing.history.push(`+${delta.toFixed(2)}: ${reason}`);
    if (existing.history.length > 10) existing.history.shift();
    if (linkedMemoryId && !existing.linkedMemoryIds.includes(linkedMemoryId)) {
      existing.linkedMemoryIds.push(linkedMemoryId);
      if (existing.linkedMemoryIds.length > 8) existing.linkedMemoryIds.shift();
    }
  }

  // Sync enduring interpersonal states directly onto multi-dimensional AsymmetricRelation
  if (targetId) {
    const rel = ensureMultiDimRelation(subject, targetId, state.tick);
    if (kind === 'infatuation') {
      rel.love = clamp01(Math.max(rel.love ?? 0, existing.intensity * 0.85));
      rel.affection = clamp01(Math.max(rel.affection ?? 0.4, 0.45 + existing.intensity * 0.5));
    } else if (kind === 'attachment' || kind === 'emotional_dependence') {
      rel.attachment = clamp01(Math.max(rel.attachment ?? 0, existing.intensity));
    } else if (kind === 'resentment' || kind === 'disillusionment') {
      rel.resentment = clamp01(Math.max(rel.resentment ?? 0, existing.intensity));
      rel.trust = clamp01(rel.trust - delta * 0.2);
    } else if (kind === 'jealousy') {
      rel.jealousy = clamp01(Math.max(rel.jealousy ?? 0, existing.intensity));
    } else if (kind === 'envy') {
      rel.envy = clamp01(Math.max(rel.envy ?? 0, existing.intensity));
    } else if (kind === 'deep_respect') {
      rel.respect = clamp01(Math.max(rel.respect ?? 0.45, 0.45 + existing.intensity * 0.52));
    } else if (kind === 'gratitude') {
      rel.gratitude = clamp01(Math.max(rel.gratitude ?? 0, existing.intensity));
    } else if (kind === 'distrust') {
      rel.trust = clamp01(rel.trust - delta * 0.28);
      rel.wariness = clamp01(rel.wariness + delta * 0.25);
    }
  }

  return existing;
}

export function attenuateEnduringState(
  hesol: HesolEmotionalState,
  kind: HesolEnduringStateKind,
  delta: number,
  targetId?: string,
  reason?: string,
): boolean {
  const st = hesol.states.find((s) => s.kind === kind && (!targetId || s.targetId === targetId));
  if (!st) return false;
  st.intensity = Number(clamp01(st.intensity - delta).toFixed(3));
  if (reason) {
    st.history.push(`-${delta.toFixed(2)}: ${reason}`);
    if (st.history.length > 10) st.history.shift();
  }
  if (st.intensity < 0.05) {
    hesol.states = hesol.states.filter((x) => x.id !== st.id);
  }
  return true;
}

/**
 * Cue-driven reactivation of emotional memories (seeing/hearing a person, place, or topic).
 * Emotionally charged memories recall more easily, reactivating past feelings or triggering reappraisal.
 */
export function reactivateEmotionalMemories(
  state: WorldState,
  subject: Subject,
  opts: { cueActorId?: string; cueTags?: string[]; reappraisalPositiveEvidence?: number },
): MemoryTrace[] {
  if (
    state.ablation?.memoryEnabled === false ||
    state.ablation?.hesolEnabled === false ||
    state.ablation?.hesolEmotionalMemoryEnabled === false
  ) {
    return [];
  }
  const hesol = ensureHesolState(subject, state.seed);
  const matched: MemoryTrace[] = [];

  for (const m of subject.memories) {
    const actorHit = opts.cueActorId && (m.sourceId === opts.cueActorId || m.relatedActorIds?.includes(opts.cueActorId));
    const tagHit = opts.cueTags && opts.cueTags.some((t) => m.tags?.includes(t) || m.emotionTags?.includes(t));
    if (!actorHit && !tagHit) continue;
    const emoInt = m.emotionIntensity ?? Math.abs(m.emotionalCharge);
    if (emoInt < 0.2) continue;

    m.lastAccessedTick = state.tick;
    m.reinforcementCount = (m.reinforcementCount ?? 1) + 1;
    matched.push(m);

    // Reappraisal when new positive evidence contradicts an old negative memory
    if ((opts.reappraisalPositiveEvidence ?? 0) > 0.45 && m.emotionalCharge < -0.25) {
      m.emotionalCharge = clamp11(m.emotionalCharge * 0.78);
      m.reappraisalCount = (m.reappraisalCount ?? 0) + 1;
      hesol.totalReappraisals += 1;
      attenuateEnduringState(hesol, 'resentment', 0.14, opts.cueActorId, 'переосмысление прошлого опыта');
      attenuateEnduringState(hesol, 'distrust', 0.1, opts.cueActorId, 'переосмысление прошлого опыта');
    } else if (m.emotionTags && m.emotionTags.length > 0 && matched.length <= 2) {
      // Echo reactivation (softer than original event, keeps emotional continuity alive!)
      const echoKind = m.emotionTags[0];
      const echoIntensity = clamp01(emoInt * 0.42 * m.confidence);
      if (echoIntensity >= 0.12) {
        const spec = REACTION_SPECS[echoKind];
        if (spec) {
          hesol.reactions.push({
            id: `echo-${state.tick}-${m.id}`,
            kind: echoKind,
            intensity: Number(echoIntensity.toFixed(3)),
            valence: spec.valence,
            arousal: spec.arousal * 0.7,
            targetId: opts.cueActorId ?? m.relatedActorIds?.[0],
            origin: `воспоминание: ${m.summary.slice(0, 48)}`,
            createdTick: state.tick,
            decayRate: spec.decayRate * 1.25,
          });
          if (hesol.reactions.length > 10) {
            hesol.reactions.sort((a, b) => b.intensity - a.intensity);
            hesol.reactions.length = 10;
          }
        }
      }
    }
  }

  if (matched.length > 0) {
    syncHesolToLimbicAndNonverbal(state, subject, hesol);
  }
  return matched;
}

// ============================================================================
// 5. PFC EMOTIONAL REGULATION (Self-Control, Masking, Reframing vs Impulsive Slip)
// ============================================================================

export function evaluatePfcEmotionalRegulation(
  state: WorldState,
  subject: Subject,
  hesol: HesolEmotionalState,
): HesolRegulationStrategy {
  const pfcEnabled = state.ablation?.rzxPfcEnabled !== false;
  const top = hesol.reactions.slice().sort((a, b) => b.intensity - a.intensity)[0];
  const felt = top ? String(top.kind) : (hesol.dominantEnduringState ?? 'neutral');

  if (!pfcEnabled || !top) {
    hesol.regulation = {
      ...hesol.regulation,
      strategy: 'express',
      feltEmotion: felt,
      displayedEmotion: felt,
      isMasked: false,
      lastRegulatedTick: state.tick,
    };
    return 'express';
  }

  const inh = subject.rzx.prefrontal.inhibition ?? 0.5;
  const focus = subject.rzx.prefrontal.focus ?? 0.5;
  const imp = hesol.tendencies.impulsivity;
  const fatigue = subject.fatigue ?? 0;
  const reserve = hesol.regulation.selfControlReserve;
  const socialPressure = clamp01(hesol.psychophys.socialExposure * 0.65 + (subject.rzx.leftPacket?.normPressure ?? 0.25) * 0.55);

  const regulationCapacity = clamp01(inh * 0.45 + focus * 0.25 + reserve * 0.3 - fatigue * 0.28 - imp * 0.3);
  const impulsePressure = clamp01(top.intensity * top.arousal + imp * 0.32 - regulationCapacity * 0.48);

  let strategy: HesolRegulationStrategy = 'express';
  let displayed = felt;
  let isMasked = false;
  let note = 'прямое выражение переживания';

  if (impulsePressure > 0.68 && top.valence < -0.35 && regulationCapacity < 0.48) {
    // Impulsive slip! NPC says too much / snaps / acts rashly, accumulating regret later
    strategy = 'impulsive_slip';
    hesol.regulation.regretLoad = clamp01(hesol.regulation.regretLoad + 0.16 * top.intensity);
    hesol.regulation.selfControlReserve = clamp01(reserve - 0.14);
    note = `импульсивный срыв (${felt})`;
  } else if (top.valence < -0.25 && regulationCapacity > 0.58 && socialPressure > 0.42) {
    // Masking: internal feeling stays active, external face/posture displays calm!
    strategy = 'mask';
    displayed = 'masked_calm';
    isMasked = true;
    hesol.regulation.selfControlReserve = clamp01(reserve - 0.08);
    hesol.psychophys.tension = clamp01(hesol.psychophys.tension + 0.06); // masking costs tension!
    note = `сдерживание и маска спокойствия (внутри: ${felt})`;
  } else if (top.valence < -0.3 && regulationCapacity > 0.66 && top.intensity < 0.72) {
    // Cognitive reframing via PFC: softens intensity & creates reappraisal
    strategy = 'reframe';
    top.intensity = Number(clamp01(top.intensity * 0.76).toFixed(3));
    displayed = 'neutral';
    hesol.totalReappraisals += 1;
    hesol.regulation.selfControlReserve = clamp01(reserve - 0.06);
    note = `когнитивное переосмысление (${felt})`;
  } else if (top.valence < -0.25 && regulationCapacity > 0.52 && hesol.tendencies.conflictAvoidance > 0.55) {
    strategy = 'suppress';
    top.intensity = Number(clamp01(top.intensity * 0.85).toFixed(3));
    displayed = 'masked_calm';
    isMasked = true;
    hesol.regulation.selfControlReserve = clamp01(reserve - 0.07);
    note = `подавление реакции ради избегания конфликта`;
  } else if (top.intensity > 0.4 && hesol.tendencies.socialAnxiety > 0.62 && top.valence > 0.2) {
    // Shyness/delay: holds back positive impulse briefly
    strategy = 'delay';
    displayed = 'awkwardness';
    isMasked = true;
    note = `откладывание выражения из-за социальной тревожности`;
  } else {
    // Natural expression recovers self-control reserve slightly
    hesol.regulation.selfControlReserve = clamp01(reserve + 0.04);
  }

  hesol.regulation = {
    strategy,
    feltEmotion: felt,
    displayedEmotion: displayed,
    isMasked,
    regretLoad: Number(hesol.regulation.regretLoad.toFixed(3)),
    selfControlReserve: Number(hesol.regulation.selfControlReserve.toFixed(3)),
    lastRegulatedTick: state.tick,
    lastNote: note,
  };
  return strategy;
}

// ============================================================================
// 6. PERIODIC HESOL STEP (Level-1 decay, Level-2 causal dynamics, Level-3 drift)
// ============================================================================

export function stepHesolEmotionalDynamics(state: WorldState, subject: Subject, dt = 0.25): void {
  if (!subject.alive || state.ablation?.hesolEnabled === false) return;
  const hesol = ensureHesolState(subject, state.seed);
  const elapsed = Math.max(1, state.tick - hesol.lastEmotionalStepTick);
  hesol.lastEmotionalStepTick = state.tick;
  const stepScale = Math.min(2.5, Math.max(0.25, elapsed * 0.25 * (dt / 0.25)));

  // 1. Decay Level-1 reactions smoothly
  const keptReactions: HesolReaction[] = [];
  for (const r of hesol.reactions) {
    r.intensity = Number(clamp01(r.intensity - r.decayRate * stepScale).toFixed(3));
    if (r.intensity >= 0.06) keptReactions.push(r);
  }
  hesol.reactions = keptReactions;

  // 2. Causal Level-2 enduring state conditions (NOT timers!)
  const ticksSinceSocial = Math.max(0, state.tick - hesol.lastSocialContactTick);
  const nearbyCount = subject.rzx.rightPacket?.competingPerceptCount ?? 0;
  if (nearbyCount > 0 && (subject.rzx.sharedIntent.actionKind === 'converse' || subject.talkPulse > 0.2)) {
    hesol.lastSocialContactTick = state.tick;
  }

  // Isolation -> loneliness; prolonged loneliness + low energy/failures -> depression
  if (ticksSinceSocial > 140 && hesol.tendencies.openness > 0.35 && subject.species !== 'undead') {
    reinforceEnduringState(state, subject, 'loneliness', 0.03 * stepScale, 'длительное отсутствие общения');
  }
  // Chronic tension + fatigue + repeated masking -> emotional_exhaustion
  if (hesol.psychophys.tension > 0.62 && (subject.fatigue > 0.6 || hesol.regulation.selfControlReserve < 0.28)) {
    reinforceEnduringState(state, subject, 'emotional_exhaustion', 0.04 * stepScale, 'длительное напряжение и усталость');
  }
  // Calm settlement + positive valence -> sustained_safety
  if (subject.rzx.limbic.threat < 0.22 && subject.energy > 0.55 && subject.rzx.limbic.valence > 0.1) {
    reinforceEnduringState(state, subject, 'sustained_safety', 0.022 * stepScale, 'спокойная обстановка и защищённость');
  }

  // Evolve existing enduring states based on causal reinforcement vs natural homeostatic settling
  const keptStates: HesolEnduringState[] = [];
  for (const st of hesol.states) {
    st.durationTicks = Math.max(0, state.tick - st.startedTick);
    // Natural settling is VERY slow for deep interpersonal states (attachment, grief, resentment, infatuation)
    // and faster for peak arousal states (euphoria) — real weakening comes from attenuation triggers!
    let settleRate =
      st.kind === 'euphoria'
        ? 0.018
        : st.kind === 'inspiration' || st.kind === 'sustained_safety'
          ? 0.008
          : st.kind === 'grief' || st.kind === 'attachment' || st.kind === 'resentment' || st.kind === 'infatuation'
            ? 0.0022
            : 0.0045;
    // High resilience settles negative states slightly faster; negative rumination slows settling
    if (ENDURING_META[st.kind].valenceBias < 0) {
      settleRate *= 0.72 + hesol.tendencies.resilience * 0.65;
    }
    // Loneliness + failure reinforces depression causally!
    if (st.kind === 'loneliness' && st.intensity > 0.55 && subject.rzx.limbic.valence < -0.2) {
      reinforceEnduringState(state, subject, 'depression', 0.02 * stepScale, 'затяжное одиночество и спад настроения');
    }
    // Rest attenuates emotional_exhaustion
    if (st.kind === 'emotional_exhaustion' && subject.rzx.sharedIntent.actionKind === 'rest') {
      settleRate += 0.04;
    }
    st.intensity = Number(clamp01(st.intensity - settleRate * stepScale).toFixed(3));
    if (st.intensity >= 0.05) keptStates.push(st);
  }
  hesol.states = keptStates;

  // Regret & self-control recovery
  if (hesol.regulation.regretLoad > 0.02) {
    hesol.regulation.regretLoad = Number(clamp01(hesol.regulation.regretLoad - 0.006 * stepScale).toFixed(3));
  }
  hesol.regulation.selfControlReserve = Number(
    clamp01(hesol.regulation.selfControlReserve + (subject.rzx.sharedIntent.actionKind === 'rest' ? 0.05 : 0.012) * stepScale).toFixed(3),
  );

  // 3. Level-3 slow tendency drift from sustained enduring states (experience reshapes personality!)
  const t = hesol.tendencies;
  const drift = 0.0025 * stepScale;
  for (const st of hesol.states) {
    if (st.intensity < 0.35) continue;
    if (st.kind === 'resentment' || st.kind === 'distrust' || st.kind === 'disillusionment') {
      t.wariness = clamp01(t.wariness + drift * st.intensity);
      t.openness = clamp01(t.openness - drift * 0.7 * st.intensity);
      t.irritability = clamp01(t.irritability + drift * 0.6 * st.intensity);
    } else if (st.kind === 'belonging' || st.kind === 'sustained_safety' || st.kind === 'gratitude') {
      t.openness = clamp01(t.openness + drift * st.intensity);
      t.optimism = clamp01(t.optimism + drift * st.intensity);
      t.socialAnxiety = clamp01(t.socialAnxiety - drift * 0.7 * st.intensity);
    } else if (st.kind === 'loneliness' || st.kind === 'depression' || st.kind === 'grief') {
      t.withdrawnness = clamp01(t.withdrawnness + drift * st.intensity);
      t.optimism = clamp01(t.optimism - drift * 0.8 * st.intensity);
      t.supportSeeking = clamp01(t.supportSeeking + drift * 0.4 * st.intensity);
    } else if (st.kind === 'pride' || st.kind === 'euphoria' || st.kind === 'inspiration') {
      t.confidence = clamp01(t.confidence + drift * st.intensity);
      t.riskTaking = clamp01(t.riskTaking + drift * 0.5 * st.intensity);
    } else if (st.kind === 'prolonged_anxiety') {
      t.wariness = clamp01(t.wariness + drift * st.intensity);
      t.conflictAvoidance = clamp01(t.conflictAvoidance + drift * 0.5 * st.intensity);
    }
  }

  // Relax psychophysiology smoothly toward baseline + current states
  const pp = hesol.psychophys;
  pp.tension = clamp01(pp.tension * (1 - 0.08 * stepScale) + subject.rzx.limbic.threat * 0.1);
  pp.socialExposure = clamp01(pp.socialExposure * (1 - 0.12 * stepScale) + Math.min(0.4, nearbyCount * 0.05));
  pp.uncertainty = clamp01(pp.uncertainty * 0.85 + (subject.rzx.limbicDetail?.uncertaintyLoad ?? 0.18) * 0.15);
  pp.attentionalFocus = clamp01(subject.rzx.prefrontal.focus * 0.7 + (1 - pp.tension * 0.4) * 0.3);

  evaluatePfcEmotionalRegulation(state, subject, hesol);
  syncHesolToLimbicAndNonverbal(state, subject, hesol);
}

// ============================================================================
// 7. SYNC HESOL -> RZX LIMBIC + NONVERBAL EXPRESSION + SHARED INTENT GESTURE
// ============================================================================

export function syncHesolToLimbicAndNonverbal(
  state: WorldState,
  subject: Subject,
  hesol: HesolEmotionalState,
): void {
  let posEnergy = 0;
  let negEnergy = 0;
  let netValence = 0;
  let peakArousal = 0;

  let topReact: HesolReaction | undefined;
  for (const r of hesol.reactions) {
    if (!topReact || r.intensity > topReact.intensity) topReact = r;
    netValence += r.valence * r.intensity * 0.45;
    peakArousal = Math.max(peakArousal, r.arousal * r.intensity);
    if (r.valence >= 0.15) posEnergy += r.intensity;
    else if (r.valence <= -0.15) negEnergy += r.intensity;
    else {
      // Mixed reactions inherently contribute to both sides of contradiction!
      posEnergy += r.intensity * 0.45;
      negEnergy += r.intensity * 0.45;
    }
  }

  let topState: HesolEnduringState | undefined;
  for (const st of hesol.states) {
    if (!topState || st.intensity > topState.intensity) topState = st;
    const meta = ENDURING_META[st.kind];
    netValence += meta.valenceBias * st.intensity * 0.55;
    peakArousal = Math.max(peakArousal, clamp01(0.35 + meta.arousalBias) * st.intensity);
    if (meta.valenceBias >= 0.1) posEnergy += st.intensity * 0.7;
    else if (meta.valenceBias <= -0.1) negEnergy += st.intensity * 0.7;
  }

  hesol.dominantReaction = topReact ? String(topReact.kind) : undefined;
  hesol.dominantEnduringState = topState?.kind;
  hesol.contradictionLevel = Number(clamp01(Math.min(posEnergy, negEnergy) * 1.15).toFixed(3));

  // Softly couple HESOL into existing RZX Limbic & PFC conflictLoad (preserving rzxLimbicEnabled ablation!)
  if (state.ablation?.rzxLimbicEnabled !== false && (topReact || topState)) {
    subject.rzx.limbic.valence = clamp11(subject.rzx.limbic.valence * 0.76 + clamp11(netValence) * 0.24);
    subject.rzx.limbic.arousal = clamp01(subject.rzx.limbic.arousal * 0.8 + peakArousal * 0.2);
    if (hesol.contradictionLevel > 0.2) {
      subject.rzx.prefrontal.conflictLoad = clamp01(Math.max(subject.rzx.prefrontal.conflictLoad, hesol.contradictionLevel * 0.75));
    }
  }

  // Nonverbal Expression Layer (respecting ucolNonverbalEnabled ablation & PFC masking!)
  if (state.ablation?.ucolNonverbalEnabled === false) return;
  const displayed = hesol.regulation.displayedEmotion;
  const isMasked = hesol.regulation.isMasked;
  const dispSpec = REACTION_SPECS[displayed];

  let facial: NonverbalFacialKind = isMasked ? 'masked_calm' : (dispSpec?.facial ?? 'neutral');
  let posture: NonverbalPostureKind = isMasked ? 'relaxed' : (dispSpec?.posture ?? 'relaxed');
  let gesture: NonverbalGestureKind = isMasked ? 'pause' : (dispSpec?.gesture ?? 'none');
  let distIntent: NonverbalExpressionState['socialDistanceIntent'] = 'normal';

  if (!isMasked && !dispSpec && topState) {
    if (topState.kind === 'infatuation' || topState.kind === 'attachment') {
      facial = 'affectionate'; posture = 'approaching'; gesture = 'wave'; distIntent = 'close';
    } else if (topState.kind === 'euphoria' || topState.kind === 'inspiration') {
      facial = 'smile'; posture = 'demonstrative'; gesture = 'applaud'; distIntent = 'close';
    } else if (topState.kind === 'pride') {
      facial = 'proud'; posture = 'demonstrative'; gesture = 'lantern_raise'; distIntent = 'normal';
    } else if (topState.kind === 'resentment' || topState.kind === 'jealousy') {
      facial = 'irritated'; posture = 'arguing'; gesture = 'scoff'; distIntent = topState.kind === 'jealousy' ? 'close' : 'distant';
    } else if (topState.kind === 'depression' || topState.kind === 'prolonged_sadness' || topState.kind === 'grief' || topState.kind === 'loneliness') {
      facial = 'sad'; posture = 'distancing'; gesture = 'pause'; distIntent = topState.kind === 'loneliness' ? 'normal' : 'avoid';
    } else if (topState.kind === 'prolonged_anxiety' || topState.kind === 'distrust') {
      facial = 'startled'; posture = 'defensive'; gesture = 'guard'; distIntent = 'distant';
    }
  }

  if (hesol.psychophys.approach > hesol.psychophys.avoidance + 0.22) distIntent = 'close';
  else if (hesol.psychophys.avoidance > hesol.psychophys.approach + 0.22) distIntent = 'avoid';
  else if (hesol.psychophys.avoidance > hesol.psychophys.approach + 0.1) distIntent = 'distant';

  const gazeTargetId = topReact?.targetId ?? topState?.targetId ?? subject.rzx.sharedIntent.targetId;
  const avertingGaze =
    facial === 'blush_embarrassed' ||
    facial === 'sad' ||
    hesol.tendencies.socialAnxiety > 0.65 ||
    (isMasked && hesol.psychophys.tension > 0.55);
  const eyeContact = Boolean(gazeTargetId && !avertingGaze && distIntent !== 'avoid');

  hesol.nonverbal = {
    gazeTargetId,
    eyeContact,
    avertingGaze,
    facialExpression: facial,
    posture,
    gestureIntent: gesture,
    socialDistanceIntent: distIntent,
    isMasked,
    intensity: Number(clamp01(Math.max(topReact?.intensity ?? 0, topState?.intensity ?? 0.15)).toFixed(3)),
    lastUpdatedTick: state.tick,
  };

  // Sync compatible gesture onto SharedIntent.gesture (zero parallel animation system!)
  const mappedGesture: SharedIntent['gesture'] =
    gesture === 'point'
      ? 'point'
      : gesture === 'wave' || gesture === 'beckon' || gesture === 'applaud'
        ? 'beckon'
        : gesture === 'guard' || gesture === 'push_away'
          ? 'guard'
          : gesture === 'lantern_raise'
            ? 'lantern-raise'
            : gesture === 'shrug' || gesture === 'scoff'
              ? 'shrug'
              : gesture === 'pause'
                ? 'pause'
                : 'nod';
  subject.rzx.sharedIntent.gesture = mappedGesture;
}

// ============================================================================
// 8. CONTEXTUAL EMOTIONAL PROFILES FOR ACTION CARDS & SOCIAL CARDS
//    (Never 1:1 fixed emotion->card; multiple motivations per card!)
// ============================================================================

export interface CardEmotionalProfile {
  /** Enduring states or reactions that can motivate this card (many-to-many!) */
  attractingStates: Array<HesolEnduringStateKind | HesolReactionKind>;
  /** States that discourage this card */
  repellingStates: Array<HesolEnduringStateKind | HesolReactionKind>;
  socialDirectedness: number; // 0..1
  emotionalCost: number; // 0..1
  expectedSatisfaction: number; // 0..1
  catharsisPotential: number; // 0..1 tension release potential
  attentionPotential: number; // 0..1 chance to gain attention/recognition
  relationshipImpact: number; // -1..1
}

export function computeCardEmotionalProfile(card: NpcActionCardDefinition): CardEmotionalProfile {
  const id = card.id;
  const name = card.name.toLowerCase();
  const cat = card.category;

  // Dance / Sing / Feast / Celebration / Game / Stunt -> MULTIPLE distinct motives!
  if (
    name.includes('петь') ||
    name.includes('праздник') ||
    name.includes('застолье') ||
    name.includes('игру') ||
    name.includes('процесс') ||
    name.includes('трюк') ||
    cat === 'leisure'
  ) {
    const isRest = card.worldEffect === 'rest-recover' || name.includes('посидеть') || name.includes('спать') || name.includes('гулять');
    if (isRest) {
      return {
        attractingStates: ['depression', 'emotional_exhaustion', 'prolonged_sadness', 'loneliness', 'relief', 'sustained_safety'],
        repellingStates: ['rage', 'fright', 'excitement'],
        socialDirectedness: 0.15,
        emotionalCost: 0.05,
        expectedSatisfaction: 0.62,
        catharsisPotential: 0.58,
        attentionPotential: 0.1,
        relationshipImpact: 0.05,
      };
    }
    return {
      attractingStates: ['euphoria', 'joy', 'delight', 'excitement', 'infatuation', 'pride', 'belonging', 'inspiration', 'amusement', 'loneliness'],
      repellingStates: ['grief', 'fright', 'fear'],
      socialDirectedness: 0.78,
      emotionalCost: 0.14,
      expectedSatisfaction: 0.78,
      catharsisPotential: 0.68,
      attentionPotential: 0.82,
      relationshipImpact: 0.35,
    };
  }

  // Absurd & physical stunts -> euphoria, amusement, attention-seeking, tension release, defiance!
  if (cat === 'absurd') {
    return {
      attractingStates: ['euphoria', 'amusement', 'excitement', 'inspiration', 'pride', 'irritation', 'infatuation', 'loneliness'],
      repellingStates: ['grief', 'fear', 'fright', 'shame'],
      socialDirectedness: 0.65,
      emotionalCost: 0.18,
      expectedSatisfaction: 0.72,
      catharsisPotential: 0.74,
      attentionPotential: 0.92,
      relationshipImpact: 0.1,
    };
  }

  // Teasing / Sabotage / Mockery / Provocation / Accusation
  if (cat === 'sabotage' || id === 'comm_accuse' || id === 'comm_express_distrust' || id === 'comm_refuse_cooperation') {
    return {
      attractingStates: ['resentment', 'anger', 'irritation', 'jealousy', 'envy', 'amusement', 'anger_with_affection', 'disillusionment'],
      repellingStates: ['gratitude', 'sustained_safety', 'guilt', 'deep_respect'],
      socialDirectedness: 0.75,
      emotionalCost: 0.25,
      expectedSatisfaction: 0.55,
      catharsisPotential: 0.6,
      attentionPotential: 0.65,
      relationshipImpact: -0.45,
    };
  }

  // Reconciliation / Mediation / Praise / Cooperation / Social gathering
  if (
    cat === 'social' ||
    id === 'comm_praise' ||
    id === 'comm_invite_join' ||
    id === 'comm_offer_cooperation' ||
    id === 'comm_ask_help' ||
    name.includes('посредник') ||
    name.includes('взаимопомощ') ||
    name.includes('компан')
  ) {
    return {
      attractingStates: ['infatuation', 'attachment', 'belonging', 'gratitude', 'loneliness', 'guilt', 'joy', 'admiration', 'deep_respect', 'prolonged_sadness'],
      repellingStates: ['rage', 'disgust', 'emotional_exhaustion'],
      socialDirectedness: 0.92,
      emotionalCost: 0.16,
      expectedSatisfaction: 0.74,
      catharsisPotential: 0.52,
      attentionPotential: 0.66,
      relationshipImpact: 0.55,
    };
  }

  // Competition / Status / Skill demonstration
  if (cat === 'competition' || name.includes('мастерств')) {
    return {
      attractingStates: ['pride', 'envy', 'jealousy', 'inspiration', 'envy_with_admiration', 'infatuation', 'anger'],
      repellingStates: ['depression', 'emotional_exhaustion', 'fear'],
      socialDirectedness: 0.7,
      emotionalCost: 0.24,
      expectedSatisfaction: 0.7,
      catharsisPotential: 0.45,
      attentionPotential: 0.88,
      relationshipImpact: -0.1,
    };
  }

  // Verification / Clarification / Warning (fearful/anxious NPCs observe & warn instead of blindly fleeing!)
  if (id.includes('verify') || id.includes('clarify') || id.includes('warn') || id.includes('caution') || id.includes('report_danger')) {
    return {
      attractingStates: ['prolonged_anxiety', 'anxiety', 'worry', 'fear', 'distrust', 'attachment', 'gratitude'],
      repellingStates: ['euphoria', 'amusement'],
      socialDirectedness: 0.72,
      emotionalCost: 0.15,
      expectedSatisfaction: 0.58,
      catharsisPotential: 0.42,
      attentionPotential: 0.55,
      relationshipImpact: 0.25,
    };
  }

  // Memes / Nicknames / Storytelling / Rumors
  if (cat === 'memes') {
    return {
      attractingStates: ['amusement', 'fascination', 'inspiration', 'belonging', 'jealousy', 'resentment', 'loneliness', 'pride'],
      repellingStates: ['fright', 'emotional_exhaustion'],
      socialDirectedness: 0.78,
      emotionalCost: 0.1,
      expectedSatisfaction: 0.64,
      catharsisPotential: 0.4,
      attentionPotential: 0.74,
      relationshipImpact: 0.15,
    };
  }

  // Craft / Initiatives / Everyday work
  return {
    attractingStates: ['inspiration', 'pride', 'sustained_safety', 'gratitude', 'deep_respect'],
    repellingStates: ['depression', 'emotional_exhaustion', 'grief', 'fright'],
    socialDirectedness: 0.28,
    emotionalCost: 0.22,
    expectedSatisfaction: 0.52,
    catharsisPotential: 0.28,
    attentionPotential: 0.34,
    relationshipImpact: 0.12,
  };
}

/**
 * Evaluates how THIS NPC's current HESOL emotional state, enduring feelings,
 * tendencies, and partner relationship shape the relative attractiveness of a card.
 * Competes alongside physiology, skills, resources, obligations & RZX — never a rigid 1:1 rule!
 */
export function evaluateHesolCardEmotionalDrive(
  state: WorldState,
  actor: Subject,
  card: NpcActionCardDefinition,
  partner?: Subject,
): { delta: number; reasonRu?: string } {
  if (state.ablation?.hesolEnabled === false || state.ablation?.hesolCardInfluenceEnabled === false) {
    return { delta: 0 };
  }
  const hesol = ensureHesolState(actor, state.seed);
  const prof = computeCardEmotionalProfile(card);
  const t = hesol.tendencies;

  let attraction = 0;
  let repulsion = 0;
  let topReason: string | undefined;
  let topPull = 0;

  for (const r of hesol.reactions) {
    if (prof.attractingStates.includes(r.kind as HesolReactionKind)) {
      const pull = r.intensity * 0.24;
      attraction += pull;
      if (pull > topPull) {
        topPull = pull;
        topReason = `эмоц. импульс (${r.kind})`;
      }
    }
    if (prof.repellingStates.includes(r.kind as HesolReactionKind)) {
      repulsion += r.intensity * 0.2;
    }
  }

  for (const st of hesol.states) {
    if (prof.attractingStates.includes(st.kind)) {
      const pull = st.intensity * 0.32;
      attraction += pull;
      if (pull > topPull) {
        topPull = pull;
        topReason = `стойкое состояние (${st.kind})`;
      }
    }
    if (prof.repellingStates.includes(st.kind)) {
      repulsion += st.intensity * 0.24;
    }
  }

  // Specific rich behavioral interactions (competing naturally, never forced):
  const isWorkCard = card.category === 'craft' || card.worldEffect === 'physical-resource' || card.worldEffect === 'settlement-economy';
  const isHelpCard = card.worldEffect === 'work-help' || card.id === 'comm_offer_cooperation' || card.id === 'comm_ask_help';
  const isSocialOrFun = card.category === 'social' || card.category === 'leisure' || card.category === 'absurd';

  // 1. Infatuated NPC may prefer meeting/impressing over routine work
  const infat = hesol.states.find((s) => s.kind === 'infatuation');
  if (infat && infat.intensity > 0.35) {
    if (isSocialOrFun && (!partner || !infat.targetId || partner.id === infat.targetId)) {
      attraction += infat.intensity * 0.26;
      topReason = 'влюблённость тянет к встрече и вниманию';
    } else if (isWorkCard) {
      repulsion += infat.intensity * 0.14;
    }
  }

  // 2. Resentful NPC may refuse helping the offending partner or prefer verbal dispute/tease
  const resent = partner ? hesol.states.find((s) => s.kind === 'resentment' && s.targetId === partner.id) : hesol.states.find((s) => s.kind === 'resentment');
  if (resent && resent.intensity > 0.35) {
    if (isHelpCard) {
      repulsion += resent.intensity * 0.34;
      topReason = 'обида мешает помогать';
    } else if (card.id === 'comm_refuse_cooperation' || card.id === 'comm_accuse' || card.category === 'sabotage') {
      attraction += resent.intensity * 0.22;
      topReason = 'обида толкает к отказу или упрёку';
    }
  }

  // 3. Jealous NPC drawn to intervene in conversation or compete for attention
  const jeal = hesol.states.find((s) => s.kind === 'jealousy');
  if (jeal && jeal.intensity > 0.35 && (card.category === 'competition' || card.id === 'comm_deflect_attention' || card.code === 47 || card.category === 'social')) {
    attraction += jeal.intensity * 0.24;
    topReason = 'ревность побуждает вмешаться';
  }

  // 4. Catharsis under high tension (e.g., singing, joking, absurd release, or rest)
  if (hesol.psychophys.tension > 0.55 && prof.catharsisPotential > 0.55) {
    attraction += (hesol.psychophys.tension - 0.45) * prof.catharsisPotential * 0.24;
  }

  // 5. Tendencies modulate expression (openness, impulsivity, riskTaking, supportSeeking)
  if (card.category === 'absurd') {
    attraction += (t.impulsivity * 0.12 + t.riskTaking * 0.1) * (1 - hesol.psychophys.tension * 0.3);
  } else if (card.category === 'leisure' || card.category === 'social') {
    attraction += (t.openness * 0.12 + t.supportSeeking * 0.08) - t.withdrawnness * 0.1;
  }

  // 6. Regret from recent impulsive slip boosts reconciliation/apology/social repair
  if (hesol.regulation.regretLoad > 0.22 && (card.id === 'comm_praise' || card.code === 51 || card.id === 'comm_explain_motive')) {
    attraction += hesol.regulation.regretLoad * 0.28;
    topReason = 'сожаление после срыва ищет примирения';
  }

  const delta = Math.max(-0.38, Math.min(0.42, attraction - repulsion));
  return { delta: Number(delta.toFixed(3)), reasonRu: topReason };
}

/**
 * Evaluates HESOL emotional preference for SocialBehaviorCard (137 friendship/ritual/dance/name/apology cards).
 */
export function evaluateHesolSocialCardBonus(
  state: WorldState,
  actor: Subject,
  target: Subject,
  card: SocialBehaviorCard,
): number {
  if (state.ablation?.hesolEnabled === false || state.ablation?.hesolCardInfluenceEnabled === false) return 0;
  const hesol = ensureHesolState(actor, state.seed);
  const rel = ensureMultiDimRelation(actor, target.id, state.tick);
  let bonus = 0;

  const hasState = (k: HesolEnduringStateKind, targetOnly = false): number => {
    const s = hesol.states.find((x) => x.kind === k && (!targetOnly || x.targetId === target.id));
    return s?.intensity ?? 0;
  };
  const hasReact = (k: HesolReactionKind): number => hesol.reactions.find((x) => x.kind === k)?.intensity ?? 0;

  if (card.group === 'C_affection') {
    bonus += (hasState('infatuation', true) * 0.45 + hasState('attachment', true) * 0.35 + (rel.love ?? 0) * 0.3) - (rel.resentment ?? 0) * 0.45;
  } else if (card.group === 'D_ritual' || card.id === 'fr_circle_dance' || card.id === 'fr_shared_dance' || card.id === 'fr_sing_together' || card.id === 'fr_organize_celebration') {
    bonus += hasState('euphoria') * 0.48 + hasReact('joy') * 0.34 + hasState('belonging') * 0.28 + hasState('infatuation') * 0.22 - hasState('depression') * 0.35;
  } else if (card.group === 'B_reconciliation') {
    bonus += hesol.regulation.regretLoad * 0.42 + hasReact('guilt') * 0.38 + (rel.attachment ?? 0) * (rel.resentment ?? 0) * 0.5;
  } else if (card.group === 'F_care_support') {
    bonus += hasState('attachment', true) * 0.36 + hasState('gratitude', true) * 0.32 + hesol.tendencies.empathyContagion * 0.16 - hasState('resentment', true) * 0.48;
  } else if (card.group === 'I_competition' || card.id === 'fr_demonstrate_skill') {
    bonus += hasState('pride') * 0.4 + hasState('envy') * 0.3 + hasState('infatuation') * 0.2;
  } else if (card.group === 'G_communication' || card.id === 'fr_tell_funny_story' || card.id === 'fr_make_laugh') {
    bonus += hasReact('amusement') * 0.32 + hasState('loneliness') * 0.28 + hasState('euphoria') * 0.26;
  } else if (card.group === 'A_greeting') {
    bonus += (1 - rel.familiarity) * 0.35 + hesol.tendencies.openness * 0.18;
  }

  return Number(Math.max(-0.4, Math.min(0.55, bonus)).toFixed(3));
}

/**
 * Context-dependent emotional consequences after an Action Card executes.
 * Never fixed: a tease can cause laughter, offense, counter-tease, or indifference;
 * a stunt/dance can bring joy, admiration, embarrassment, or mockery!
 */
export function applyCardEmotionalConsequences(
  state: WorldState,
  actor: Subject,
  card: NpcActionCardDefinition,
  outcome: 'completed' | 'partial' | 'blocked',
  partner?: Subject,
): void {
  if (state.ablation?.hesolEnabled === false) return;
  const seed = hashString(`${actor.id}:${card.id}:${state.tick}:${partner?.id ?? ''}`);
  const roll = unitRand(seed);

  if (outcome === 'blocked') {
    triggerEmotionalReaction(state, actor, {
      kind: roll > 0.5 ? 'disappointment' : 'annoyance',
      intensity: 0.32,
      origin: `действие «${card.name}» не удалось`,
      targetId: partner?.id,
    });
    return;
  }

  const name = card.name.toLowerCase();
  if (card.category === 'leisure' || card.category === 'absurd') {
    const isRest = card.worldEffect === 'rest-recover';
    if (isRest) {
      triggerEmotionalReaction(state, actor, {
        kind: 'relief',
        intensity: 0.44,
        origin: `передышка: ${card.name}`,
        attenuateEnduring: 'emotional_exhaustion',
      });
    } else {
      triggerEmotionalReaction(state, actor, {
        kind: roll > 0.35 ? 'amusement' : 'joy',
        intensity: 0.52,
        origin: `развлечение: ${card.name}`,
        targetId: partner?.id,
        reinforceEnduring: roll > 0.65 ? 'euphoria' : 'belonging',
      });
      if (partner && partner.alive) {
        const pHesol = ensureHesolState(partner, state.seed);
        const rel = ensureMultiDimRelation(partner, actor.id, state.tick);
        // Context-dependent partner reaction: laughter/admiration vs annoyance/embarrassment/offense!
        if (card.code === 22 || card.code === 23) {
          // Crude prank: depends on partner's irritability, affection, and openness!
          const amusedScore = rel.affection! * 0.5 + pHesol.tendencies.openness * 0.4 - pHesol.tendencies.irritability * 0.5;
          triggerEmotionalReaction(state, partner, {
            kind: amusedScore > 0.25 ? 'amusement' : pHesol.tendencies.irritability > 0.55 ? 'anger' : 'disgust',
            intensity: 0.54,
            origin: `${actor.name}: «${card.name}»`,
            targetId: actor.id,
            reinforceEnduring: amusedScore <= 0.25 ? 'resentment' : undefined,
            isPublic: true,
          });
        } else {
          const likes = rel.trust > 0.35 && pHesol.tendencies.irritability < 0.7;
          triggerEmotionalReaction(state, partner, {
            kind: likes ? (roll > 0.5 ? 'admiration' : 'amusement') : 'annoyance',
            intensity: 0.44,
            origin: `наблюдал «${card.name}» (${actor.name})`,
            targetId: actor.id,
          });
        }
      }
    }
  } else if (card.category === 'sabotage') {
    triggerEmotionalReaction(state, actor, {
      kind: roll > 0.45 ? 'amusement' : 'excitement',
      intensity: 0.42,
      origin: `выходка: ${card.name}`,
      targetId: partner?.id,
    });
    if (partner && partner.alive) {
      const pHesol = ensureHesolState(partner, state.seed);
      const rel = ensureMultiDimRelation(partner, actor.id, state.tick);
      if (rel.trust > 0.7 && pHesol.tendencies.irritability < 0.35 && roll > 0.65) {
        triggerEmotionalReaction(state, partner, {
          kind: 'amusement',
          intensity: 0.36,
          origin: `воспринял «${card.name}» от ${actor.name} как шутку`,
          targetId: actor.id,
        });
      } else {
        triggerEmotionalReaction(state, partner, {
          kind: pHesol.tendencies.irritability > 0.5 ? 'anger' : 'irritation',
          intensity: 0.58,
          origin: `пострадал от «${card.name}» (${actor.name})`,
          targetId: actor.id,
          reinforceEnduring: 'resentment',
        });
      }
    }
  } else if (card.category === 'social') {
    const isMediate = card.code === 51 || name.includes('посредник');
    triggerEmotionalReaction(state, actor, {
      kind: isMediate ? 'relief' : 'joy',
      intensity: 0.48,
      origin: `социальное действие: ${card.name}`,
      targetId: partner?.id,
      reinforceEnduring: 'belonging',
      attenuateEnduring: isMediate ? 'resentment' : 'loneliness',
    });
    if (partner && partner.alive) {
      triggerEmotionalReaction(state, partner, {
        kind: isMediate ? 'gratitude' : 'pleasure',
        intensity: 0.46,
        origin: `совместно с ${actor.name}: «${card.name}»`,
        targetId: actor.id,
        reinforceEnduring: isMediate ? 'gratitude' : 'attachment',
        attenuateEnduring: isMediate ? 'resentment' : 'loneliness',
      });
    }
  } else if (card.category === 'competition') {
    triggerEmotionalReaction(state, actor, {
      kind: 'pride',
      intensity: 0.5,
      origin: `соперничество: ${card.name}`,
      targetId: partner?.id,
      reinforceEnduring: 'pride',
    });
    if (partner && partner.alive) {
      triggerEmotionalReaction(state, partner, {
        kind: roll > 0.5 ? 'envy_with_admiration' : 'irritation',
        intensity: 0.46,
        origin: `вызов от ${actor.name}: «${card.name}»`,
        targetId: actor.id,
      });
    }
  } else if (card.category === 'craft' || card.category === 'initiatives') {
    triggerEmotionalReaction(state, actor, {
      kind: roll > 0.5 ? 'pride' : 'inspiration',
      intensity: 0.42,
      origin: `успех в деле: ${card.name}`,
      reinforceEnduring: 'pride',
      attenuateEnduring: 'depression',
    });
  }
}
