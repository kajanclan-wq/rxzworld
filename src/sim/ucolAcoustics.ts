/**
 * UCOL — Unified Communication & Acoustic Layer (Physical AOE, Crowd Competition,
 * Adaptive Volume with Imperfect Hearing Estimation, Attention Gating, Social Names & Identity).
 *
 * Strictly enforces:
 * - Zero direct sender -> recipient delivery bypasses.
 * - Zero mind-reading: speakers NEVER read target's true hearing acuity or masked emotion;
 *   listeners NEVER read speaker's private Subject.name without acquaintance/hearing.
 * - Deterministic (zero Math.random()).
 */

import type { Subject, Vec2, WorldState } from './types';
import { hashString } from './rzx';
import {
  computeNpcSensoryProfile,
  evaluateLineOcclusion,
  smoothSpatialDecay,
} from './rzxPredictiveMotivation';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function detUnit(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 1. UCOL DATA STRUCTURES (Stored inside RelationalCommState / ActorCommState)
// ============================================================================

export type UcolSpeechStyle =
  | 'whisper'
  | 'quiet'
  | 'normal'
  | 'loud'
  | 'shout'
  | 'small_group'
  | 'public_address'
  | 'battle_cry';

export interface ActiveAcousticEvent {
  id: string;
  speakerId: string;
  pos: Vec2;
  tick: number;
  expiresTick: number;
  loudness: number; // 0..1 effective physical loudness
  radius: number; // base acoustic radius
  style: UcolSpeechStyle;
  speechAct: string;
  calledName?: string;
  emotionTone: string;
}

export interface PersonRecognitionRecord {
  personId: string;
  knownByFace: boolean;
  faceFamiliarity: number; // 0..1
  voiceFamiliarity: number; // 0..1
  knownName?: string;
  nickname?: string;
  misrememberedName?: string;
  nameConfidence: number; // 0..1
  nameSource?: 'self_intro' | 'third_party' | 'overheard' | 'nickname' | 'community';
  /** Speaker's subjective uncertain belief about target's hearing acuity (NEVER reads target's true acuity!) */
  assumedHearingAcuity: number; // 0.3..1.25
  hearingEstimateConfidence: number; // 0..1
  ignoredCount: number;
  failedAudibilityCount: number;
  confusedWithIds?: string[];
  lastSeenTick: number;
  lastHeardTick: number;
}

export interface AdaptiveVoiceHabits {
  /** True physical hearing acuity of THIS actor (private to self; others must estimate via experience) */
  ownHearingAcuity: number; // 0.32..1.22
  /** Emergent habitual volume bias: hard-of-hearing speaks louder (+), sharp-hearing speaks quieter (-) */
  baselineVolumeBias: number; // -0.35..+0.45
  /** Physical vocal fatigue from shouting/loud speech (caps loudness ceiling) */
  vocalFatigue: number; // 0..1
  lastShoutTick: number;
  adaptationCount: number;
}

export interface PendingResponseTracker {
  id: string;
  messageId: string;
  speakerId: string;
  intendedTargetId?: string;
  calledName?: string;
  styleUsed: UcolSpeechStyle;
  sentTick: number;
  deadlineTick: number;
  retryCount: number;
  observedResponderIds: string[];
  resolved: boolean;
  resolution?:
    | 'expected_replied'
    | 'wrong_person_replied'
    | 'multiple_replied'
    | 'no_response_silence'
    | 'approaching_retry'
    | 'gesture_fallback';
}

export interface CrowdAcousticFieldSample {
  crowdNoise: number; // 0..1 non-linear masking noise from competing simultaneous utterances
  competingSpeakers: number;
  overloaded: boolean;
  effectiveDensityPressure: number; // 0..1
}

export interface AdaptiveVolumePlan {
  plannedStyle: UcolSpeechStyle;
  predictedAudibility: number;
  loudnessMultiplier: number; // 0.25..1.05
  effectiveLoudnessCeiling: number;
  shouldApproachFirst: boolean;
  preferGestureFallback: boolean;
  reasonRu: string;
}

export interface AttentionGateResult {
  attentionScore: number; // 0..1
  attended: boolean;
  nameMatched: boolean;
  distractionReason?: string;
}

// ============================================================================
// 2. INITIALIZATION & HEARING PHYSIOLOGY
// ============================================================================

export function createInitialVoiceHabits(npc: Subject): AdaptiveVoiceHabits {
  const seed = hashString(npc.id);
  const speciesBase =
    npc.species === 'elf' ? 1.12
      : npc.species === 'orc' ? 0.96
        : npc.species === 'undead' ? 0.84
          : 1.0;
  // Deterministic natural variation (some NPCs are naturally keen-eared, some slightly hard-of-hearing)
  const r = detUnit(seed + 41.7);
  const variation = r < 0.14 ? -0.34 - detUnit(seed + 43.1) * 0.22 : (r - 0.5) * 0.24;
  const agePenalty = (npc.biology?.ageYears ?? 25) > 55 ? 0.16 : 0;
  const ownHearingAcuity = clamp(speciesBase + variation - agePenalty, 0.32, 1.22);

  // Hard-of-hearing NPCs naturally start with higher volume bias; keen-hearing NPCs start quieter!
  const baselineVolumeBias = clamp((0.92 - ownHearingAcuity) * 0.72, -0.32, 0.44);

  return {
    ownHearingAcuity: Number(ownHearingAcuity.toFixed(3)),
    baselineVolumeBias: Number(baselineVolumeBias.toFixed(3)),
    vocalFatigue: 0,
    lastShoutTick: -100,
    adaptationCount: 0,
  };
}

export function getOrCreatePersonRecord(
  knownPersons: Record<string, PersonRecognitionRecord>,
  selfHabits: AdaptiveVoiceHabits,
  targetId: string,
  tick: number,
): PersonRecognitionRecord {
  let rec = knownPersons[targetId];
  if (!rec) {
    // Anchor-and-adjust: before experience, speaker assumes others hear roughly like themselves!
    rec = {
      personId: targetId,
      knownByFace: false,
      faceFamiliarity: 0,
      voiceFamiliarity: 0,
      nameConfidence: 0,
      assumedHearingAcuity: clamp(0.45 + selfHabits.ownHearingAcuity * 0.55, 0.35, 1.2),
      hearingEstimateConfidence: 0.15,
      ignoredCount: 0,
      failedAudibilityCount: 0,
      lastSeenTick: tick,
      lastHeardTick: tick,
    };
    knownPersons[targetId] = rec;
  }
  return rec;
}

// ============================================================================
// 3. CROWD ACOUSTIC COMPETITION & VOCAL CEILING (O(local active), Grid-Ready)
// ============================================================================

const ACOUSTIC_CELL_SIZE = 20;

export function buildAcousticSpatialIndex(
  activeAcoustics: ActiveAcousticEvent[],
  currentTick: number,
): Map<string, ActiveAcousticEvent[]> {
  const index = new Map<string, ActiveAcousticEvent[]>();
  for (let i = 0; i < activeAcoustics.length; i++) {
    const ev = activeAcoustics[i];
    if (ev.expiresTick < currentTick) continue;
    const cx = Math.floor(ev.pos.x / ACOUSTIC_CELL_SIZE);
    const cz = Math.floor(ev.pos.z / ACOUSTIC_CELL_SIZE);
    const key = `${cx},${cz}`;
    let bucket = index.get(key);
    if (!bucket) {
      bucket = [];
      index.set(key, bucket);
    }
    bucket.push(ev);
  }
  return index;
}

/**
 * Non-linear cocktail-party masking field:
 * Multiple simultaneous speakers within hearing range mask each other non-linearly:
 *   crowdNoise = 1 - Π (1 - contribution_i * 0.64)
 * Scales cleanly to 1000+ NPCs via spatial cell lookup.
 */
export function computeCrowdAcousticField(
  state: WorldState,
  activeAcoustics: ActiveAcousticEvent[],
  listenerPos: Vec2,
  excludeSpeakerId: string,
  acousticIndex?: Map<string, ActiveAcousticEvent[]>,
  listenerId?: string,
): CrowdAcousticFieldSample {
  if (state.ablation?.ucolAcousticCompetitionEnabled === false || activeAcoustics.length === 0) {
    return { crowdNoise: 0, competingSpeakers: 0, overloaded: false, effectiveDensityPressure: 0 };
  }

  const currentTick = state.tick;
  let clearProb = 1.0;
  let competingSpeakers = 0;
  let energySum = 0;

  const processEvent = (ev: ActiveAcousticEvent) => {
    if (ev.expiresTick < currentTick || ev.speakerId === excludeSpeakerId) return;
    // A listener's own finished/just-spoken utterance should not deafen them at 0m distance
    if (listenerId && ev.speakerId === listenerId) return;
    const d = dist2(listenerPos, ev.pos);
    const reach = Math.max(8, ev.radius * 1.15);
    if (d > reach) return;
    const atten = smoothSpatialDecay(d, Math.max(4, ev.radius * 0.55), 1.85);
    const contrib = clamp01(ev.loudness * atten);
    if (contrib < 0.05) return;
    competingSpeakers += 1;
    energySum += contrib;
    // Non-linear masking probability (3+ overlapping voices rapidly degrade SNR)
    clearProb *= 1 - contrib * 0.66;
  };

  if (acousticIndex) {
    const cx = Math.floor(listenerPos.x / ACOUSTIC_CELL_SIZE);
    const cz = Math.floor(listenerPos.z / ACOUSTIC_CELL_SIZE);
    // Scan 3-cell radius (60m covers shout/battle_cry)
    for (let ox = -3; ox <= 3; ox++) {
      for (let oz = -3; oz <= 3; oz++) {
        const bucket = acousticIndex.get(`${cx + ox},${cz + oz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          processEvent(bucket[i]);
        }
      }
    }
  } else {
    for (let i = 0; i < activeAcoustics.length; i++) {
      processEvent(activeAcoustics[i]);
    }
  }

  // Additional penalty when 3+ distinct voices overlap simultaneously (cocktail-party ceiling)
  const overlapBoost = competingSpeakers >= 3 ? Math.min(0.28, (competingSpeakers - 2) * 0.09) : 0;
  const crowdNoise = clamp01((1 - clearProb) + overlapBoost);
  const overloaded = competingSpeakers >= 3 && crowdNoise >= 0.48;
  const effectiveDensityPressure = clamp01(energySum * 0.35 + (competingSpeakers / 8) * 0.45);

  return {
    crowdNoise: Number(crowdNoise.toFixed(3)),
    competingSpeakers,
    overloaded,
    effectiveDensityPressure: Number(effectiveDensityPressure.toFixed(3)),
  };
}

/**
 * Physical vocal loudness ceiling (0.42..1.0): shouting fatigues the voice, and low energy/health
 * prevents infinite volume escalation.
 */
export function computeEffectiveVocalCeiling(speaker: Subject, habits: AdaptiveVoiceHabits): number {
  const healthFactor = 0.65 + 0.35 * clamp01(speaker.integrity ?? 1);
  const energyFactor = 0.72 + 0.28 * clamp01(speaker.energy ?? 1);
  const fatiguePenalty = (speaker.fatigue ?? 0) * 0.16 + habits.vocalFatigue * 0.32;
  return clamp(healthFactor * energyFactor - fatiguePenalty, 0.42, 1.0);
}

// ============================================================================
// 4. ADAPTIVE VOLUME & PREDICTIVE AUDIBILITY (ZERO MIND-READING!)
// ============================================================================

const STYLE_LADDER: UcolSpeechStyle[] = ['whisper', 'quiet', 'normal', 'loud', 'shout'];
const STYLE_BASE_RADIUS: Record<UcolSpeechStyle, number> = {
  whisper: 4.5,
  quiet: 9,
  normal: 18,
  small_group: 14,
  loud: 32,
  public_address: 44,
  shout: 52,
  battle_cry: 60,
};
const STYLE_BASE_LOUDNESS: Record<UcolSpeechStyle, number> = {
  whisper: 0.2,
  quiet: 0.42,
  normal: 0.65,
  small_group: 0.58,
  loud: 0.85,
  public_address: 0.92,
  shout: 0.98,
  battle_cry: 1.0,
};

/**
 * Predictive volume planning using ONLY the speaker's OWN perception, OWN hearing acuity,
 * uncertain belief about the target's hearing, perceived distance/noise/occlusion, privacy,
 * urgency, and retry count. NEVER peeks at target's true hearing!
 */
export function planAdaptiveSpeechVolume(
  state: WorldState,
  speaker: Subject,
  habits: AdaptiveVoiceHabits,
  knownPersons: Record<string, PersonRecognitionRecord>,
  opts: {
    intendedTargetPos?: Vec2;
    intendedTargetId?: string;
    urgency: number;
    isPrivateOrSecret: boolean;
    isPublicGroup: boolean;
    ambientNoise: number;
    retryCount?: number;
    forcedStyle?: UcolSpeechStyle;
  },
): AdaptiveVolumePlan {
  const ceiling = computeEffectiveVocalCeiling(speaker, habits);

  if (opts.forcedStyle) {
    return {
      plannedStyle: opts.forcedStyle,
      predictedAudibility: clamp01(STYLE_BASE_LOUDNESS[opts.forcedStyle] * ceiling * (1 - opts.ambientNoise * 0.35)),
      loudnessMultiplier: clamp(ceiling, 0.45, 1.0),
      effectiveLoudnessCeiling: ceiling,
      shouldApproachFirst: false,
      preferGestureFallback: false,
      reasonRu: `заданный стиль (${opts.forcedStyle})`,
    };
  }

  if (state.ablation?.ucolAdaptiveVolumeEnabled === false) {
    const fallback: UcolSpeechStyle = opts.urgency > 0.78 ? 'shout' : opts.isPrivateOrSecret ? 'whisper' : 'normal';
    return {
      plannedStyle: fallback,
      predictedAudibility: 0.65,
      loudnessMultiplier: 1.0,
      effectiveLoudnessCeiling: ceiling,
      shouldApproachFirst: false,
      preferGestureFallback: false,
      reasonRu: 'адаптивная громкость отключена',
    };
  }

  const targetRec = opts.intendedTargetId ? knownPersons[opts.intendedTargetId] : undefined;
  // Speaker's subjective belief about target hearing (NEVER reads target's real hearing!)
  const believedTargetHearing = targetRec
    ? targetRec.assumedHearingAcuity
    : clamp(0.42 + habits.ownHearingAcuity * 0.58, 0.35, 1.2);

  // Perceived distance (with slight sensory estimation error when fog/night/far)
  const trueDist = opts.intendedTargetPos ? dist2(speaker.pos, opts.intendedTargetPos) : 8;
  const occ = opts.intendedTargetPos ? evaluateLineOcclusion(state, speaker.pos, opts.intendedTargetPos) : { audioTransmission: 1, visionOcclusion: 0 };
  const percSeed = hashString(`${speaker.id}:${opts.intendedTargetId ?? 'area'}:${Math.floor(state.tick / 8)}`);
  const distErr = (detUnit(percSeed) - 0.5) * Math.min(4, trueDist * 0.14);
  const perceivedDist = Math.max(1, trueDist + distErr);

  // Perceived noise is ALSO colored by speaker's own hearing acuity!
  // Hard-of-hearing speakers perceive less ambient quiet detail but speak louder via baselineVolumeBias.
  const perceivedNoise = clamp01(opts.ambientNoise * (0.65 + habits.ownHearingAcuity * 0.35));
  const retryBoost = Math.min(0.45, (opts.retryCount ?? 0) * 0.2 + (targetRec?.failedAudibilityCount ?? 0) * 0.08);
  const spDom = speaker.rzx?.hesol?.dominantReaction ?? speaker.rzx?.hesol?.dominantEnduringState;
  const emotionalLoudnessBias =
    speaker.rzx?.hesol
      ? ((speaker.rzx.limbic.arousal + speaker.rzx.hesol.psychophys.tension * 0.5) * 0.67 - 0.45) * 0.24 +
        (spDom === 'anger' || spDom === 'panic' || spDom === 'fear' ? 0.22 : 0) +
        (spDom === 'embarrassment' || spDom === 'sadness' || spDom === 'shame' ? -0.18 : 0)
      : 0;

  // Target desired perceived audibility
  const desiredAudibility = opts.isPrivateOrSecret ? 0.34 : opts.urgency > 0.72 ? 0.78 : 0.56;

  // Evaluate styles along ladder to find lowest-effort style predicted to reach target
  let chosenIdx = opts.isPrivateOrSecret ? 0 : 2;
  let bestPredAud = 0;

  for (let i = 0; i < STYLE_LADDER.length; i++) {
    const st = STYLE_LADDER[i];
    // Respect privacy unless retry forces raising voice
    if (opts.isPrivateOrSecret && i > 1 + (opts.retryCount ?? 0)) break;

    const baseRad = STYLE_BASE_RADIUS[st];
    const effRad = Math.max(2, baseRad * believedTargetHearing * occ.audioTransmission * (1 - perceivedNoise * 0.35));
    const estLoud = clamp01(STYLE_BASE_LOUDNESS[st] * ceiling + habits.baselineVolumeBias * 0.28 + emotionalLoudnessBias * 0.2);
    const predAud = clamp01(
      (smoothSpatialDecay(perceivedDist, effRad * 0.62, 1.85) * 0.6 + clamp01(1 - perceivedDist / Math.max(1, effRad * 1.08)) * 0.4) *
        estLoud *
        occ.audioTransmission *
        (1 - perceivedNoise * 0.4),
    );
    chosenIdx = i;
    bestPredAud = predAud;
    if (predAud >= desiredAudibility) break;
  }

  // Apply speaker's habitual bias (hard-of-hearing speaks louder than strictly needed; sharp-hearing speaks quieter!)
  const biasShift = Math.round((habits.baselineVolumeBias + retryBoost + emotionalLoudnessBias * 0.5) * 2.1);
  if (!opts.isPrivateOrSecret || (opts.retryCount ?? 0) > 0) {
    chosenIdx = clamp(chosenIdx + biasShift, 0, STYLE_LADDER.length - 1);
  }
  if (opts.urgency >= 0.85 && chosenIdx < 3) chosenIdx = 4;

  let plannedStyle: UcolSpeechStyle = STYLE_LADDER[chosenIdx];
  if (opts.isPublicGroup && chosenIdx >= 2 && opts.urgency < 0.85) {
    plannedStyle = chosenIdx >= 3 ? 'public_address' : 'small_group';
  }

  // If even maximum voice (or fatigued voice) is predicted to fail in loud crowd or long distance -> approach or gesture!
  const shouldApproachFirst = bestPredAud < 0.26 && perceivedDist > 8 && !opts.isPublicGroup;
  const preferGestureFallback =
    (ceiling < 0.58 && perceivedNoise > 0.45) ||
    (perceivedNoise >= 0.65 && bestPredAud < 0.32 && perceivedDist <= 18);

  // Subtle loudness multiplier reflecting individual habit & vocal ceiling
  const loudnessMultiplier = clamp(
    ceiling * (1 + habits.baselineVolumeBias * 0.32 + retryBoost * 0.25),
    0.35,
    1.08,
  );

  const reasonRu =
    preferGestureFallback
      ? 'шум/усталость голоса — переход на жест и сближение'
      : shouldApproachFirst
        ? 'прогноз плохой слышимости — требуется сближение'
        : habits.baselineVolumeBias > 0.16
          ? `привычно громкий голос (собств. слух=${habits.ownHearingAcuity.toFixed(2)})`
          : habits.baselineVolumeBias < -0.14
            ? `привычно тихий голос (острый слух=${habits.ownHearingAcuity.toFixed(2)})`
            : `адаптивный подбор громкости (${plannedStyle}, дист=${perceivedDist.toFixed(1)}м)`;

  return {
    plannedStyle,
    predictedAudibility: Number(bestPredAud.toFixed(3)),
    loudnessMultiplier: Number(loudnessMultiplier.toFixed(3)),
    effectiveLoudnessCeiling: Number(ceiling.toFixed(3)),
    shouldApproachFirst,
    preferGestureFallback,
    reasonRu,
  };
}

// ============================================================================
// 5. SOCIAL IDENTITY, NAMES, RECOGNITION & DUPLICATE-NAME CALL MATCHING
// ============================================================================

export function recognizePerson(
  knownPersons: Record<string, PersonRecognitionRecord>,
  selfHabits: AdaptiveVoiceHabits,
  other: Subject,
  canSee: boolean,
  canHear: boolean,
  audibility: number,
  tick: number,
): PersonRecognitionRecord {
  const rec = getOrCreatePersonRecord(knownPersons, selfHabits, other.id, tick);
  if (canSee) {
    rec.knownByFace = true;
    rec.faceFamiliarity = clamp01(rec.faceFamiliarity + 0.12);
    rec.lastSeenTick = tick;
  }
  if (canHear) {
    rec.voiceFamiliarity = clamp01(rec.voiceFamiliarity + 0.08 * Math.max(0.3, audibility));
    rec.lastHeardTick = tick;
  }
  return rec;
}

function distortNameHearing(name: string, seed: number): string {
  const clean = name.trim();
  if (clean.length <= 3) return `${clean}а`;
  const mid = Math.floor(clean.length / 2);
  const swapChars = ['а', 'о', 'е', 'и', 'н', 'р', 'л', 'с'];
  const replacement = swapChars[Math.floor(detUnit(seed) * swapChars.length)];
  return `${clean.slice(0, mid)}${replacement}${clean.slice(mid + 1)}`;
}

export function recordNameAcquisition(
  knownPersons: Record<string, PersonRecognitionRecord>,
  selfHabits: AdaptiveVoiceHabits,
  personId: string,
  spokenName: string,
  source: PersonRecognitionRecord['nameSource'],
  comprehensionRatio: number,
  tick: number,
  seed: number,
): { acquired: boolean; misheard: boolean; storedName?: string } {
  const clean = spokenName.trim();
  if (!clean) return { acquired: false, misheard: false };
  const rec = getOrCreatePersonRecord(knownPersons, selfHabits, personId, tick);

  if (source === 'nickname') {
    rec.nickname = clean;
    rec.lastHeardTick = tick;
    return { acquired: true, misheard: false, storedName: clean };
  }

  // Poor comprehension can produce a misremembered/misheard name (which can later be corrected!)
  if (comprehensionRatio < 0.48 && detUnit(seed + 19.3) > comprehensionRatio + 0.18) {
    const misheard = distortNameHearing(clean, seed + 31.7);
    rec.misrememberedName = misheard;
    if (!rec.knownName || rec.nameConfidence < 0.45) {
      rec.knownName = misheard;
      rec.nameConfidence = clamp01(comprehensionRatio * 0.72);
      rec.nameSource = source;
    }
    rec.lastHeardTick = tick;
    return { acquired: true, misheard: true, storedName: misheard };
  }

  // Clear hearing sets or corrects the true name!
  rec.knownName = clean;
  rec.misrememberedName = undefined;
  rec.nameConfidence = clamp01(Math.max(rec.nameConfidence, 0.45 + comprehensionRatio * 0.52));
  rec.nameSource = source;
  rec.lastHeardTick = tick;
  return { acquired: true, misheard: false, storedName: clean };
}

export function getKnownDisplayNameFor(
  knownPersons: Record<string, PersonRecognitionRecord>,
  targetId: string,
): { label: string; knowsName: boolean; confidence: number } {
  const rec = knownPersons[targetId];
  if (rec?.nickname && !rec.knownName) {
    return { label: rec.nickname, knowsName: false, confidence: 0.5 };
  }
  if (rec?.knownName && rec.nameConfidence >= 0.28) {
    return { label: rec.knownName, knowsName: true, confidence: rec.nameConfidence };
  }
  if (rec?.knownByFace) {
    return { label: 'знакомый по лицу', knowsName: false, confidence: 0.15 };
  }
  return { label: 'незнакомец', knowsName: false, confidence: 0 };
}

/**
 * Checks whether an AOE name call ("Эй, Алекс!") matches THIS listener!
 * Naturally triggers ALL listeners in AOE who share that name or nickname!
 */
export function evaluateNameCallMatch(
  listener: Subject,
  calledName?: string,
  listenerNickname?: string,
): { matched: boolean; confidence: number } {
  if (!calledName) return { matched: false, confidence: 0 };
  const targetNorm = calledName.trim().toLowerCase();
  if (!targetNorm) return { matched: false, confidence: 0 };

  const selfFull = listener.name.trim().toLowerCase();
  const selfFirst = selfFull.split(/\s+/)[0] ?? selfFull;
  if (selfFull === targetNorm || selfFirst === targetNorm || selfFull.startsWith(targetNorm) || targetNorm.startsWith(selfFirst)) {
    return { matched: true, confidence: 0.94 };
  }
  if (listenerNickname && listenerNickname.trim().toLowerCase() === targetNorm) {
    return { matched: true, confidence: 0.88 };
  }
  // Fuzzy match (1-char difference when misheard/similar name)
  if (Math.abs(selfFirst.length - targetNorm.length) <= 1 && selfFirst.length >= 4 && selfFirst.slice(0, 3) === targetNorm.slice(0, 3)) {
    return { matched: true, confidence: 0.62 };
  }
  return { matched: false, confidence: 0 };
}

// ============================================================================
// 6. LISTENER ATTENTION GATING (Busy / Focused / Cocktail-Party / Name-Call)
// ============================================================================

export function evaluateAttentionGating(
  state: WorldState,
  speaker: Subject,
  listener: Subject,
  opts: {
    audibility: number;
    urgency: number;
    canSee: boolean;
    calledName?: string;
    voiceFamiliarity: number;
    relationSalience: number; // trust + affection + fear + resentment
    crowdNoise: number;
    competingSpeakers: number;
    expectingReply?: boolean;
  },
): AttentionGateResult {
  const nameCheck = evaluateNameCallMatch(listener, opts.calledName);

  if (state.ablation?.ucolAttentionGatingEnabled === false) {
    return { attentionScore: 0.85, attended: true, nameMatched: nameCheck.matched };
  }

  const busyAction = listener.rzx.sharedIntent.actionKind;
  const isDeeplyBusy =
    busyAction === 'craft-tools' ||
    busyAction === 'build' ||
    busyAction === 'patrol' ||
    busyAction === 'withdraw' ||
    busyAction === 'pilot-transport';
  const focusDistraction = isDeeplyBusy ? 0.22 : 0.06;
  const cogLoadPenalty = (listener.rzx.attentionLoad ?? 0.25) * 0.28 + (listener.fatigue ?? 0) * 0.16;
  const crowdPenalty = opts.crowdNoise * 0.26 + Math.min(0.18, Math.max(0, opts.competingSpeakers - 1) * 0.06);

  const nameBoost = nameCheck.matched ? 0.44 * nameCheck.confidence : 0;
  const replyListenBoost = opts.expectingReply ? 0.26 : 0;
  const visualDirectBoost = opts.canSee ? 0.14 : 0;
  const socialPull = clamp01(opts.voiceFamiliarity * 0.18 + opts.relationSalience * 0.22);
  const urgencyPull = opts.urgency * 0.34;
  const audPull = opts.audibility * 0.38;

  const attentionScore = clamp01(
    0.26 +
      audPull +
      urgencyPull +
      nameBoost +
      replyListenBoost +
      visualDirectBoost +
      socialPull -
      focusDistraction -
      cogLoadPenalty -
      crowdPenalty,
  );

  // Threshold: name calls & high urgency easily break through; quiet unrelated chatter while busy is missed!
  const threshold = nameCheck.matched ? 0.24 : opts.urgency >= 0.72 ? 0.28 : 0.38;
  const attended = attentionScore >= threshold;

  const distractionReason = attended
    ? undefined
    : opts.crowdNoise >= 0.45
      ? 'перегрузка речи в толпе'
      : isDeeplyBusy
        ? `поглощён делом (${busyAction})`
        : 'рассеянное внимание / усталость';

  return {
    attentionScore: Number(attentionScore.toFixed(3)),
    attended,
    nameMatched: nameCheck.matched,
    distractionReason,
  };
}
