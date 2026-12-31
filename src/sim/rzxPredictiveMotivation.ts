/**
 * RZX — Predictive Motivation, Task Continuity, Predictive Movement,
 * Perception Separation, Temporal Occupancy & Need Acquisition Extension.
 *
 * Strictly EXTENDS the existing RZX brain (`rzx.ts`, `predictiveCognition.ts`,
 * `world.ts`, `governance.ts`, `materialCulture.ts`, `programmableSkills.ts`).
 * Zero parallel AI engines, zero direct RZX copying between NPCs, zero
 * global omniscience, zero magic teleports.
 */

import type {
  NpcSensoryProfile,
  SettlementHub,
  SharedIntent,
  SpatialPercept,
  SpatialPerceptKind,
  SpeciesId,
  Subject,
  Vec2,
  WorldState,
} from './types';
import { inferIntentCategory, ingestCognitiveSignal, requestNpcDirective } from './brainCore';
import { distanceToRiver, terrainHeightAt, terrainSlope } from './terrain';

// ============================================================================
// 1. ABLATION & CONFIGURATION (6-way reproducible ablation harness)
// ============================================================================

export type PredictiveIntegrationProfileId =
  | 'baseline'
  | 'perception_only'
  | 'motivation_no_social'
  | 'motivation_with_social'
  | 'with_task_continuity'
  | 'full_integrated';

export interface PredictiveIntegrationConfig {
  id: PredictiveIntegrationProfileId;
  labelRu: string;
  perceptionStrictLocality: boolean;
  predictiveMotivationEnabled: boolean;
  socialPredictiveTransmission: boolean;
  taskContinuityEnabled: boolean;
  predictiveMovementAndWeight: boolean;
  physicalLogisticsAndRuinRepair: boolean;
  temporalOccupancyQueues: boolean;
  needAcquisitionStrategy: boolean;
  expeditionRangeRecalibrated: boolean;
}

export const PREDICTIVE_INTEGRATION_PROFILES: Record<
  PredictiveIntegrationProfileId,
  PredictiveIntegrationConfig
> = {
  baseline: {
    id: 'baseline',
    labelRu: '1. Baseline (до обновления)',
    perceptionStrictLocality: false,
    predictiveMotivationEnabled: false,
    socialPredictiveTransmission: false,
    taskContinuityEnabled: false,
    predictiveMovementAndWeight: false,
    physicalLogisticsAndRuinRepair: false,
    temporalOccupancyQueues: false,
    needAcquisitionStrategy: false,
    expeditionRangeRecalibrated: false,
  },
  perception_only: {
    id: 'perception_only',
    labelRu: '2. Восприятие (без предиктивной мотивации)',
    perceptionStrictLocality: true,
    predictiveMotivationEnabled: false,
    socialPredictiveTransmission: false,
    taskContinuityEnabled: false,
    predictiveMovementAndWeight: false,
    physicalLogisticsAndRuinRepair: false,
    temporalOccupancyQueues: false,
    needAcquisitionStrategy: false,
    expeditionRangeRecalibrated: false,
  },
  motivation_no_social: {
    id: 'motivation_no_social',
    labelRu: '3. Предиктивная мотивация (без соц. канала)',
    perceptionStrictLocality: true,
    predictiveMotivationEnabled: true,
    socialPredictiveTransmission: false,
    taskContinuityEnabled: false,
    predictiveMovementAndWeight: false,
    physicalLogisticsAndRuinRepair: false,
    temporalOccupancyQueues: false,
    needAcquisitionStrategy: false,
    expeditionRangeRecalibrated: false,
  },
  motivation_with_social: {
    id: 'motivation_with_social',
    labelRu: '4. Предиктивная мотивация + соц. передача',
    perceptionStrictLocality: true,
    predictiveMotivationEnabled: true,
    socialPredictiveTransmission: true,
    taskContinuityEnabled: false,
    predictiveMovementAndWeight: false,
    physicalLogisticsAndRuinRepair: false,
    temporalOccupancyQueues: false,
    needAcquisitionStrategy: false,
    expeditionRangeRecalibrated: false,
  },
  with_task_continuity: {
    id: 'with_task_continuity',
    labelRu: '5. + Стек прерванных намерений',
    perceptionStrictLocality: true,
    predictiveMotivationEnabled: true,
    socialPredictiveTransmission: true,
    taskContinuityEnabled: true,
    predictiveMovementAndWeight: false,
    physicalLogisticsAndRuinRepair: false,
    temporalOccupancyQueues: false,
    needAcquisitionStrategy: false,
    expeditionRangeRecalibrated: false,
  },
  full_integrated: {
    id: 'full_integrated',
    labelRu: '6. Полная система (движение, логистика, ремонт, очереди, стратегии)',
    perceptionStrictLocality: true,
    predictiveMotivationEnabled: true,
    socialPredictiveTransmission: true,
    taskContinuityEnabled: true,
    predictiveMovementAndWeight: true,
    physicalLogisticsAndRuinRepair: true,
    temporalOccupancyQueues: true,
    needAcquisitionStrategy: true,
    expeditionRangeRecalibrated: true,
  },
};

// ============================================================================
// 2. DATA STRUCTURES (attached cleanly to WorldState)
// ============================================================================

export type PredictiveDirection =
  | 'support_stimulate'  // desirability > 0, confidence high -> rally/support others
  | 'initiate_provoke'   // desirability > 0, confidence low  -> push/act oneself to make it happen
  | 'withdraw_avoid'     // desirability < 0, confidence high -> refuse/flee/abort own action
  | 'warn_dissuade';     // desirability < 0, confidence low  -> warn/plead/dissuade others

export interface PredictiveMotivationEval {
  npcId: string;
  tick: number;
  subjectAction: SharedIntent['actionKind'];
  contextLabelRu: string;
  /** Independent axis A: -1 (critically undesirable) .. +1 (strongly desirable). */
  desirability: number;
  /** Independent axis B: 0 (uncertain) .. 1 (high certainty). */
  confidence: number;
  direction: PredictiveDirection;
  desirabilityReasons: string[];
  confidenceReasons: string[];
  recommendedReactions: string[];
  selectedReaction: string;
  pfcModulated: boolean;
  resultingRzxShiftRu?: string;
}

export interface SocialPredictiveSignal {
  id: string;
  tick: number;
  expiresTick: number;
  speakerId: string;
  speakerPos: Vec2;
  channel: 'speech' | 'gesture' | 'demonstration';
  direction: PredictiveDirection;
  topicAction: SharedIntent['actionKind'];
  /** Expressed stance (-1..+1), NOT a copy of speaker's RZX state! */
  expressedDesirability: number;
  expressedConfidence: number;
  summaryRu: string;
  perceivedByIds: string[];
}

export interface PerceivedEntityMemory {
  entityId: string;
  kind: 'direct_perception' | 'memory' | 'predicted';
  lastKnownPos: Vec2;
  predictedPos?: Vec2;
  sourceId: string; // 'self:vision' | 'self:hearing' | 'self:multimodal' | 'rumor:<speakerId>'
  observedTick: number;
  confidence: number; // decays over age
  ageTicks: number;
  revisionCount: number;
  /** Optional 4-component spatial perception snapshot from last direct/relayed observation */
  perceptualStrength?: number;
  perceptualConfidence?: number;
  motivationalRelevance?: number;
  actionAccessibility?: number;
  dominantChannel?: 'vision' | 'hearing' | 'multimodal';
  visionOcclusion?: number;
  distance?: number;
}

export type TaskStatus =
  | 'active'
  | 'pending'
  | 'suspended'
  | 'interrupted'
  | 'reevaluated'
  | 'resumed'
  | 'cancelled'
  | 'completed'
  | 'impossible';

export interface IntentTaskRecord {
  id: string;
  actionKind: SharedIntent['actionKind'];
  origin: SharedIntent['origin'] | 'predictive_motivation' | 'need_strategy';
  targetId?: string;
  targetPos?: Vec2;
  motivationRu: string;
  expectedOutcome: number;
  status: TaskStatus;
  progress: number; // 0..1
  remainingSteps: number;
  continueConditionRu: string;
  interruptReasonRu?: string;
  dependencies: string[];
  priority: number; // 0..1
  createdTick: number;
  lastEvalTick: number;
  priorityHistory: Array<{ tick: number; priority: number; reasonRu: string }>;
}

export interface NpcTaskContinuityState {
  activeTask: IntentTaskRecord | null;
  suspendedTasks: IntentTaskRecord[];
  completedCount: number;
  resumedCount: number;
  abandonedCount: number;
  lastInterruptTick: number;
}

export interface PredictiveMovementTelemetry {
  npcId: string;
  tick: number;
  targetPos?: Vec2;
  baseSpeed: number;
  effectiveSpeed: number;
  speedMin: number;
  speedMax: number;
  carriedWeight: number;
  effectiveCapacity: number;
  onCart: boolean;
  energyDrainPerTick: number;
  speedReasonRu: string;
  threatDetected: boolean;
  rerouted: boolean;
  fleeing: boolean;
  cargoDropped: boolean;
}

export type NeedAcquisitionMethod = 'free' | 'buy' | 'craft' | 'steal' | 'force';

export interface NeedAcquisitionDecision {
  npcId: string;
  tick: number;
  resource: 'grain' | 'timber' | 'stone' | 'water' | 'tools';
  chosenMethod: NeedAcquisitionMethod;
  rankedOptions: Array<{ method: NeedAcquisitionMethod; score: number; feasible: boolean; reasonRu: string }>;
  switchedFrom?: NeedAcquisitionMethod;
  reasonRu: string;
}

export interface OccupancyQueueEntry {
  npcId: string;
  stationId: string;
  enqueuedTick: number;
  estimatedWaitTicks: number;
  maxPatienceTicks: number;
  decision: 'wait' | 'seek_alternative' | 'leave_return_later';
  reasonRu: string;
}

export interface PredictiveIntegrationState {
  profileId: PredictiveIntegrationProfileId;
  motivationsByNpc: Record<string, PredictiveMotivationEval>;
  recentMotivations: PredictiveMotivationEval[];
  signals: SocialPredictiveSignal[];
  perceptionMemoryByNpc: Record<string, Record<string, PerceivedEntityMemory>>;
  tasksByNpc: Record<string, NpcTaskContinuityState>;
  movementByNpc: Record<string, PredictiveMovementTelemetry>;
  acquisitionByNpc: Record<string, NeedAcquisitionDecision>;
  occupancyQueues: Record<string, OccupancyQueueEntry[]>;
  telemetry: {
    evaluations: number;
    directionCounts: Record<PredictiveDirection, number>;
    socialSignalsEmitted: number;
    socialSignalsInterpreted: number;
    socialDivergentInterpretations: number;
    tasksSuspended: number;
    tasksResumed: number;
    tasksAbandoned: number;
    movementReroutes: number;
    movementFlees: number;
    cargoDroppedOnThreat: number;
    acquisitionChoices: Record<NeedAcquisitionMethod, number>;
    acquisitionSwitches: number;
    queueWaits: number;
    queueLeaves: number;
    omniLeaksBlocked: number;
    ruinRepairsExecuted: number;
    tradeCarriersAssigned: number;
  };
}

interface Holder {
  __rzxPredictiveIntegration?: PredictiveIntegrationState;
}

const DEFAULT_PROFILE: PredictiveIntegrationProfileId = 'full_integrated';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const clamp11 = (v: number): number => Math.max(-1, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

export function ensurePredictiveIntegrationState(state: WorldState): PredictiveIntegrationState {
  const holder = state as unknown as Holder;
  if (!holder.__rzxPredictiveIntegration) {
    holder.__rzxPredictiveIntegration = {
      profileId: DEFAULT_PROFILE,
      motivationsByNpc: {},
      recentMotivations: [],
      signals: [],
      perceptionMemoryByNpc: {},
      tasksByNpc: {},
      movementByNpc: {},
      acquisitionByNpc: {},
      occupancyQueues: {},
      telemetry: {
        evaluations: 0,
        directionCounts: {
          support_stimulate: 0,
          initiate_provoke: 0,
          withdraw_avoid: 0,
          warn_dissuade: 0,
        },
        socialSignalsEmitted: 0,
        socialSignalsInterpreted: 0,
        socialDivergentInterpretations: 0,
        tasksSuspended: 0,
        tasksResumed: 0,
        tasksAbandoned: 0,
        movementReroutes: 0,
        movementFlees: 0,
        cargoDroppedOnThreat: 0,
        acquisitionChoices: { free: 0, buy: 0, craft: 0, steal: 0, force: 0 },
        acquisitionSwitches: 0,
        queueWaits: 0,
        queueLeaves: 0,
        omniLeaksBlocked: 0,
        ruinRepairsExecuted: 0,
        tradeCarriersAssigned: 0,
      },
    };
  }
  return holder.__rzxPredictiveIntegration;
}

export function getPredictiveIntegrationConfig(state?: WorldState): PredictiveIntegrationConfig {
  const id = (state as unknown as Holder | undefined)?.__rzxPredictiveIntegration?.profileId ?? DEFAULT_PROFILE;
  return PREDICTIVE_INTEGRATION_PROFILES[id] ?? PREDICTIVE_INTEGRATION_PROFILES[DEFAULT_PROFILE];
}

export function setPredictiveIntegrationProfile(
  state: WorldState,
  profileId: PredictiveIntegrationProfileId,
): PredictiveIntegrationConfig {
  const pi = ensurePredictiveIntegrationState(state);
  pi.profileId = profileId;
  return PREDICTIVE_INTEGRATION_PROFILES[profileId];
}

// ============================================================================
// 3. INDEPENDENT DESIRABILITY x CONFIDENCE EVALUATION (4 MOTIVATIONAL DIRECTIONS)
// ============================================================================

export function classifyPredictiveDirection(desirability: number, confidence: number): PredictiveDirection {
  if (desirability >= 0) {
    return confidence >= 0.55 ? 'support_stimulate' : 'initiate_provoke';
  }
  return confidence >= 0.55 ? 'withdraw_avoid' : 'warn_dissuade';
}

export function evaluatePredictiveMotivation(
  state: WorldState,
  npc: Subject,
  opts: {
    subjectAction: SharedIntent['actionKind'];
    contextLabelRu: string;
    expectedResourceGain?: number;
    expectedDamage?: number;
    expectedSocialGain?: number;
    informationQuality?: number; // 0..1 (direct sight > rumor > guess)
    priorAccuracy?: number;      // 0..1
    contradictions?: number;     // 0..1
    staleness?: number;          // 0..1
    isDuelOrSpectacle?: boolean;
  },
): PredictiveMotivationEval {
  const pi = ensurePredictiveIntegrationState(state);
  const cfg = getPredictiveIntegrationConfig(state);
  const rzx = npc.rzx;
  const hunger = clamp01(1 - npc.energy);
  const thirst = clamp01(1 - (npc.hydration ?? 0.8));
  const wound = clamp01(1 - npc.integrity);
  const threat = rzx?.limbic?.threat ?? 0.1;
  const aggression = npc.aggression ?? 0.25;
  const inhibition = rzx?.prefrontal?.inhibition ?? 0.5;
  const valence = rzx?.limbic?.valence ?? 0;

  // --- Axis A: Desirability (-1..+1), strictly independent from Confidence! ---
  let desirability = 0;
  const dReasons: string[] = [];
  const resGain = opts.expectedResourceGain ?? 0;
  const dmg = opts.expectedDamage ?? 0;
  const socGain = opts.expectedSocialGain ?? 0;

  if (resGain !== 0) {
    const d = (resGain / 10) * (0.45 + hunger * 0.9 + thirst * 0.5);
    desirability += d;
    dReasons.push(`ресурс ${resGain > 0 ? '+' : ''}${resGain.toFixed(1)} (голод=${hunger.toFixed(2)})`);
  }
  if (dmg > 0) {
    const fearMult = 1.0 + wound * 0.9 + inhibition * 0.5 - aggression * 0.45;
    desirability -= dmg * 1.15 * Math.max(0.4, fearMult);
    dReasons.push(`риск урона ${dmg.toFixed(2)} (ранен=${wound.toFixed(2)})`);
  }
  if (socGain !== 0) {
    desirability += socGain * (0.6 + (valence > 0 ? 0.25 : 0));
    dReasons.push(`соц.эффект ${socGain > 0 ? '+' : ''}${socGain.toFixed(2)}`);
  }
  if (opts.isDuelOrSpectacle) {
    const duelTaste = (aggression - 0.35) * 1.1 + (0.45 - inhibition) * 0.55 - wound * 0.8 - hunger * 0.7;
    desirability += duelTaste;
    dReasons.push(`отношение к дуэли (${duelTaste >= 0 ? 'интересно' : 'нежелательно'})`);
  }
  if (hunger > 0.7 || thirst > 0.7 || wound > 0.55) {
    if (opts.subjectAction === 'patrol' || opts.isDuelOrSpectacle) {
      desirability -= 0.45;
      dReasons.push('критическая биологическая потребность снижает желательность');
    }
  }
  desirability = clamp11(desirability + (threat > 0.5 && opts.subjectAction === 'withdraw' ? 0.55 : 0));
  if (dReasons.length === 0) dReasons.push(`нейтральный контекст (valence=${valence.toFixed(2)})`);

  // --- Axis B: Confidence (0..1), strictly independent from Desirability! ---
  const infoQ = opts.informationQuality ?? 0.65;
  const priorAcc = opts.priorAccuracy ?? 0.6;
  const contra = opts.contradictions ?? 0;
  const stale = opts.staleness ?? 0;
  const cReasons: string[] = [
    `качество данных=${infoQ.toFixed(2)}`,
    `точность опыта=${priorAcc.toFixed(2)}`,
  ];
  if (contra > 0.05) cReasons.push(`противоречия=-${(contra * 0.35).toFixed(2)}`);
  if (stale > 0.05) cReasons.push(`устаревание=-${(stale * 0.3).toFixed(2)}`);

  const confidence = clamp01(
    infoQ * 0.5 + priorAcc * 0.42 - contra * 0.35 - stale * 0.3 + (rzx?.prefrontal?.horizon ?? 0.5) * 0.12,
  );

  // --- Map 2D (Desirability x Confidence) -> 4 behavioral directions ---
  const direction = classifyPredictiveDirection(desirability, confidence);
  const reactionsByDir: Record<PredictiveDirection, string[]> = {
    support_stimulate: ['поддержать участников', 'пригласить зрителей', 'усилить коллективное настроение'],
    initiate_provoke: ['самостоятельно подтолкнуть', 'предложить условия', 'показать готовность действовать'],
    withdraw_avoid: ['отказаться от действия', 'сменить маршрут', 'отступить к безопасности/потребности'],
    warn_dissuade: ['предупредить об опасности', 'попытаться отговорить', 'распространить предостережение'],
  };
  const recommendedReactions = reactionsByDir[direction];
  const selectedReaction = recommendedReactions[0];

  // Modulate existing RZX limbic/PFC through typed signals without bypassing RZX core!
  let pfcModulated = false;
  let resultingRzxShiftRu: string | undefined;
  const limbicEnabled = state.ablation?.rzxLimbicEnabled !== false;
  if (cfg.predictiveMotivationEnabled && rzx) {
    if (direction === 'withdraw_avoid' && (rzx.prefrontal.inhibition > 0.35 || wound > 0.3 || hunger > 0.65)) {
      ingestCognitiveSignal(
        npc,
        {
          kind: 'ThreatCue',
          tick: state.tick,
          intensity: clamp01(0.28 * confidence),
          valence: -0.35,
          summary: `предиктивная угроза (${opts.contextLabelRu})`,
        },
        limbicEnabled,
      );
      rzx.prefrontal.inhibition = clamp01(rzx.prefrontal.inhibition + 0.06);
      pfcModulated = true;
      resultingRzxShiftRu = 'усилена осторожность PFC → отказ/уход';
    } else if (direction === 'support_stimulate') {
      ingestCognitiveSignal(
        npc,
        {
          kind: 'OpportunityCue',
          tick: state.tick,
          intensity: clamp01(0.24 * Math.abs(desirability)),
          valence: 0.25,
          summary: `предиктивная возможность (${opts.contextLabelRu})`,
        },
        limbicEnabled,
      );
      resultingRzxShiftRu = 'усилена готовность поддерживать/стимулировать';
    } else if (direction === 'initiate_provoke') {
      ingestCognitiveSignal(
        npc,
        {
          kind: 'OpportunityCue',
          tick: state.tick,
          intensity: 0.26,
          valence: 0.1,
          summary: `инициатива при неопределённости (${opts.contextLabelRu})`,
        },
        limbicEnabled,
      );
      resultingRzxShiftRu = 'активация собственной инициативы при низкой уверенности';
    } else if (direction === 'warn_dissuade') {
      rzx.prefrontal.conflictLoad = clamp01(rzx.prefrontal.conflictLoad + 0.06);
      ingestCognitiveSignal(
        npc,
        {
          kind: 'ThreatCue',
          tick: state.tick,
          intensity: 0.16,
          valence: -0.2,
          summary: `предостережение (${opts.contextLabelRu})`,
        },
        limbicEnabled,
      );
      pfcModulated = true;
      resultingRzxShiftRu = 'сформировано намерение предупредить/отговорить других';
    }
  }

  const evalRec: PredictiveMotivationEval = {
    npcId: npc.id,
    tick: state.tick,
    subjectAction: opts.subjectAction,
    contextLabelRu: opts.contextLabelRu,
    desirability: Number(desirability.toFixed(3)),
    confidence: Number(confidence.toFixed(3)),
    direction,
    desirabilityReasons: dReasons,
    confidenceReasons: cReasons,
    recommendedReactions,
    selectedReaction,
    pfcModulated,
    resultingRzxShiftRu,
  };

  pi.motivationsByNpc[npc.id] = evalRec;
  pi.recentMotivations.push(evalRec);
  if (pi.recentMotivations.length > 160) pi.recentMotivations.shift();
  pi.telemetry.evaluations += 1;
  pi.telemetry.directionCounts[direction] += 1;

  return evalRec;
}

// ============================================================================
// 4. PERCEPTUAL SOCIAL TRANSMISSION (ZERO DIRECT RZX COPYING!)
// ============================================================================

export function emitSocialPredictiveSignal(
  state: WorldState,
  speaker: Subject,
  evalRec: PredictiveMotivationEval,
  channel: SocialPredictiveSignal['channel'] = 'speech',
): SocialPredictiveSignal | null {
  const cfg = getPredictiveIntegrationConfig(state);
  if (!cfg.socialPredictiveTransmission) return null;
  // A retreating NPC still emits an observable visual flight posture ('gesture'),
  // or a warning shout if panicked/urgent, rather than silently vanishing from peers' perception.
  const effectiveChannel: SocialPredictiveSignal['channel'] =
    evalRec.direction === 'withdraw_avoid'
      ? (speaker.rzx.limbic.arousal > 0.65 ? 'speech' : 'gesture')
      : channel;

  const pi = ensurePredictiveIntegrationState(state);
  const sig: SocialPredictiveSignal = {
    id: `psig-${state.tick}-${speaker.id}-${pi.telemetry.socialSignalsEmitted + 1}`,
    tick: state.tick,
    expiresTick: state.tick + 12,
    speakerId: speaker.id,
    speakerPos: { ...speaker.pos },
    channel: effectiveChannel,
    direction: evalRec.direction,
    topicAction: evalRec.subjectAction,
    expressedDesirability: evalRec.desirability,
    expressedConfidence: evalRec.confidence,
    summaryRu: `${speaker.name}: ${evalRec.selectedReaction} (${evalRec.contextLabelRu})`,
    perceivedByIds: [],
  };
  pi.signals.push(sig);
  if (pi.signals.length > 80) pi.signals.shift();
  pi.telemetry.socialSignalsEmitted += 1;
  return sig;
}

/**
 * Listeners interpret perceived signals through continuous distance attenuation,
 * obstacle occlusion (hearing bends around walls/hills more than vision),
 * and their OWN trust, needs, aggression, inhibition & RZX state —
 * two listeners at different distances or dispositions can react very differently!
 */
export function perceiveSocialPredictiveSignals(
  state: WorldState,
  listener: Subject,
  hearingRadius: number,
  visionRadius: number,
): Array<{
  signalId: string;
  ownReaction: PredictiveDirection;
  trust: number;
  shiftRu: string;
  perceptualStrength?: number;
  perceptualConfidence?: number;
}> {
  const cfg = getPredictiveIntegrationConfig(state);
  if (!cfg.socialPredictiveTransmission) return [];
  const pi = ensurePredictiveIntegrationState(state);
  const profile = computeNpcSensoryProfile(state, listener, visionRadius, hearingRadius);
  const out: Array<{
    signalId: string;
    ownReaction: PredictiveDirection;
    trust: number;
    shiftRu: string;
    perceptualStrength?: number;
    perceptualConfidence?: number;
  }> = [];

  for (const sig of pi.signals) {
    if (sig.expiresTick < state.tick || sig.speakerId === listener.id) continue;
    if (sig.perceivedByIds.includes(listener.id)) continue;

    const d = dist2(listener.pos, sig.speakerPos);
    const softHorizon = Math.max(profile.hearingRadius, profile.visionRadius) * 3.2;
    if (d > softHorizon) continue;

    const occ = evaluateLineOcclusion(state, listener.pos, sig.speakerPos);
    const gazeAlign = computeGazeAlignment(listener, sig.speakerPos);
    const isUrgentVocal =
      sig.channel === 'speech' &&
      (sig.direction === 'warn_dissuade' || sig.direction === 'withdraw_avoid' || sig.direction === 'initiate_provoke');
    const loudness = sig.channel === 'speech' ? (isUrgentVocal ? 1.25 : 0.95) : 0.22;

    const visualStrength = clamp01(
      smoothSpatialDecay(d, profile.visionRadius * (sig.channel === 'demonstration' ? 1.1 : 0.95), profile.visionExponent) *
        gazeAlign *
        profile.lightingFactor *
        (1 - occ.visionOcclusion * 0.92),
    );
    const audioStrength =
      sig.channel === 'speech'
        ? clamp01(
            smoothSpatialDecay(d, profile.hearingRadius * loudness, profile.hearingExponent) *
              occ.audioTransmission *
              (1 - profile.ambientNoise * 0.35),
          )
        : clamp01(
            smoothSpatialDecay(d, profile.hearingRadius * 0.42, profile.hearingExponent) *
              occ.audioTransmission *
              0.35,
          );

    const perceptualStrength = clamp01(1 - (1 - visualStrength) * (1 - audioStrength));
    // Soft continuous perceptual floor (no abrupt step jump at a fixed meter cutoff)
    if (perceptualStrength < 0.08) continue;

    const visualClarity = clamp01(visualStrength * (0.55 + profile.lightingFactor * 0.45) * (1 - occ.visionOcclusion * 0.75));
    const audioClarity = clamp01(audioStrength * (0.65 + occ.audioTransmission * 0.35) * (1 - profile.ambientNoise * 0.4));
    const perceptualConfidence = clamp01(
      Math.max(visualClarity, audioClarity * 0.86) * (0.72 + 0.28 * profile.acuityFactor),
    );

    sig.perceivedByIds.push(listener.id);
    const rel = listener.relations[sig.speakerId];
    const trust = clamp01(rel?.trust ?? 0.35);
    const wariness = clamp01(rel?.wariness ?? 0.2);

    // Individual subjective interpretation modulated continuously by perceptualStrength & perceptualConfidence!
    // Distant or muffled signals carry higher misinterpretation drift and weaker pull.
    const distAmbiguity = clamp01(1 - perceptualConfidence);
    const misreadSeed = spatialHash(`${listener.id}:${sig.id}:${Math.floor(state.tick / 6)}`);
    const misreadNoise = ((misreadSeed % 1000) / 1000 - 0.5) * distAmbiguity * 0.55;
    const trustWeight = (trust * 0.7 - wariness * 0.45) * (0.35 + 0.65 * perceptualStrength);
    const ownBias =
      (listener.aggression ?? 0.25) * 0.35 -
      (listener.rzx.prefrontal.inhibition ?? 0.5) * 0.3 -
      (1 - listener.energy) * 0.4;
    const perceivedDesir = clamp11(sig.expressedDesirability * trustWeight + ownBias + misreadNoise);
    const perceivedConf = clamp01(
      sig.expressedConfidence * (0.38 + trust * 0.42) * (0.32 + 0.68 * perceptualConfidence),
    );
    const ownReaction = classifyPredictiveDirection(perceivedDesir, perceivedConf);

    if (ownReaction !== sig.direction) {
      pi.telemetry.socialDivergentInterpretations += 1;
    }
    pi.telemetry.socialSignalsInterpreted += 1;

    // Apply bounded, spatially-attenuated shift strictly through listener's own typed signal pathway
    const limbicEnabled = state.ablation?.rzxLimbicEnabled !== false;
    const impactScale = clamp01(0.22 + 0.78 * perceptualStrength);
    if (ownReaction === 'support_stimulate') {
      ingestCognitiveSignal(
        listener,
        {
          kind: 'SocialReassurance',
          tick: state.tick,
          intensity: clamp01(0.28 * trust * impactScale),
          confidence: perceptualConfidence,
          valence: 0.26 * trust * impactScale,
          sourceId: sig.speakerId,
          location: { ...sig.speakerPos },
          summary: sig.summaryRu,
        },
        limbicEnabled,
      );
    } else if (ownReaction === 'withdraw_avoid') {
      ingestCognitiveSignal(
        listener,
        {
          kind: 'ThreatCue',
          tick: state.tick,
          intensity: clamp01(0.3 * impactScale),
          confidence: perceptualConfidence,
          valence: -0.32 * impactScale,
          sourceId: sig.speakerId,
          location: { ...sig.speakerPos },
          summary: sig.summaryRu,
        },
        limbicEnabled,
      );
      listener.rzx.prefrontal.inhibition = clamp01(listener.rzx.prefrontal.inhibition + 0.05 * impactScale);
    } else if (ownReaction === 'warn_dissuade') {
      ingestCognitiveSignal(
        listener,
        {
          kind: 'SocialWarningReceived',
          tick: state.tick,
          intensity: clamp01(0.22 * impactScale),
          confidence: perceptualConfidence,
          valence: -0.2 * impactScale,
          sourceId: sig.speakerId,
          location: { ...sig.speakerPos },
          summary: sig.summaryRu,
        },
        limbicEnabled,
      );
      listener.rzx.prefrontal.conflictLoad = clamp01(listener.rzx.prefrontal.conflictLoad + 0.05 * impactScale);
    } else {
      ingestCognitiveSignal(
        listener,
        {
          kind: 'OpportunityCue',
          tick: state.tick,
          intensity: clamp01(0.24 * impactScale),
          confidence: perceptualConfidence,
          valence: 0.1 * impactScale,
          sourceId: sig.speakerId,
          location: { ...sig.speakerPos },
          summary: sig.summaryRu,
        },
        limbicEnabled,
      );
    }

    // Store heard/seen position as memory with spatial metadata (NOT direct omniscient observation!)
    const sourceTag = visualStrength >= audioStrength ? `self:vision` : `rumor:${sig.speakerId}`;
    recordPerceivedEntity(
      state,
      listener.id,
      sig.speakerId,
      sig.speakerPos,
      visualStrength > 0.35 ? 'direct_perception' : 'memory',
      sourceTag,
      clamp01(0.25 + perceptualConfidence * 0.5 + trust * 0.25),
      undefined,
      {
        perceptualStrength,
        perceptualConfidence,
        motivationalRelevance: clamp01(Math.abs(perceivedDesir) * impactScale),
        actionAccessibility: smoothSpatialDecay(d, 26, 1.5),
        dominantChannel: visualStrength > audioStrength * 1.25 ? 'vision' : audioStrength > visualStrength * 1.25 ? 'hearing' : 'multimodal',
        visionOcclusion: occ.visionOcclusion,
        distance: d,
      },
    );

    out.push({
      signalId: sig.id,
      ownReaction,
      trust,
      shiftRu: `d=${d.toFixed(0)}м, сила=${perceptualStrength.toFixed(2)}, ясн=${perceptualConfidence.toFixed(2)}, дов=${trust.toFixed(2)} → ${ownReaction}`,
      perceptualStrength,
      perceptualConfidence,
    });
  }
  return out;
}

// ============================================================================
// 5. PERCEPTION SEPARATION & 4-COMPONENT CONTINUOUS SPATIAL PERCEPTION
// ============================================================================

function spatialHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

/**
 * Smooth, strictly continuous spatial decay without step discontinuities:
 *   f(d) = 1 / (1 + (d / r)^p)
 * Equals 1.0 at d=0, 0.5 at d=r, and approaches 0 smoothly as d -> infinity.
 */
export function smoothSpatialDecay(distance: number, characteristicRadius: number, exponent = 2.0): number {
  if (distance <= 0) return 1;
  const r = Math.max(0.5, characteristicRadius);
  const ratio = distance / r;
  return 1 / (1 + Math.pow(ratio, exponent));
}

/**
 * Facing / gaze alignment (0.24 behind .. 0.62 peripheral .. 1.0 frontal cone).
 * Uses strictly the NPC's own physical heading — no omniscient 360° laser sight!
 */
export function computeGazeAlignment(observer: Subject, targetPos: Vec2): number {
  const dx = targetPos.x - observer.pos.x;
  const dz = targetPos.z - observer.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 1.5) return 1.0;
  // heading in world.ts is atan2(vel.x, vel.z) => forward vector is (sin(h), cos(h))
  const fx = Math.sin(observer.heading ?? 0);
  const fz = Math.cos(observer.heading ?? 0);
  const cosAngle = clamp11((dx * fx + dz * fz) / d);
  // Smooth continuous curve: frontal (+1) -> 1.0, side (0) -> 0.72, rear (-1) -> 0.28
  return clamp01(0.64 + 0.36 * cosAngle);
}

/**
 * Per-NPC individualized sensory profile: species, silhouette/role, experience,
 * fatigue, injury, age stage, lighting/weather, and deterministic individual variance.
 * Guarantees that no two NPCs share identical perception cutoffs or curves.
 */
export function computeNpcSensoryProfile(
  state: WorldState,
  subject: Subject,
  baseVisionOverride?: number,
  baseHearingOverride?: number,
): NpcSensoryProfile {
  const h = spatialHash(subject.id);
  const indivVis = 0.9 + ((h % 200) / 1000); // 0.90..1.10
  const indivHear = 0.92 + (((h >> 8) % 160) / 1000); // 0.92..1.08
  const indivExpShift = (((h >> 16) % 100) / 100 - 0.5) * 0.26; // -0.13..+0.13

  const sp = subject.species ?? subject.biology?.species ?? 'human';
  const spVis = sp === 'elf' ? 1.24 : sp === 'orc' ? 0.94 : sp === 'undead' ? 0.88 : 1.0;
  const spHear = sp === 'elf' ? 1.16 : sp === 'orc' ? 1.05 : sp === 'undead' ? 0.82 : 1.0;

  const roleVis =
    subject.silhouette === 'scout'
      ? 1.18
      : subject.silhouette === 'guard'
        ? 1.14
        : subject.silhouette === 'advisor'
          ? 1.06
          : subject.silhouette === 'courier'
            ? 1.04
            : 0.96;
  const roleHear = subject.silhouette === 'scout' || subject.silhouette === 'guard' ? 1.08 : subject.silhouette === 'advisor' ? 1.04 : 1.0;

  const obsExp = clamp01(subject.experience?.observe ?? 0);
  const patExp = clamp01(subject.experience?.patrol ?? 0);
  const expBonus = 1 + obsExp * 0.2 + patExp * 0.1;

  const bioAge = subject.biology?.ageYears;
  const bioSpan = Math.max(1, subject.biology?.lifespanYears ?? 70);
  const ageRatio = bioAge !== undefined ? bioAge / bioSpan : 0.45;
  const ageFactor = ageRatio > 0.72 ? 0.9 : ageRatio < 0.28 ? 1.04 : 1.0;

  const fatigue = clamp01(subject.fatigue ?? 0);
  const integrity = clamp01(subject.integrity ?? 1);
  const bodyVisFactor = clamp01((1 - fatigue * 0.26) * (0.68 + integrity * 0.32));
  const bodyHearFactor = clamp01((1 - fatigue * 0.16) * (0.78 + integrity * 0.22));

  // Environmental lighting & weather affect vision strongly, hearing only via ambient noise
  const hour = state.hourOfDay ?? 12;
  const nightDepth = hour < 5.5 || hour > 20.5 ? 1 : hour < 7.5 || hour > 18 ? 0.45 : 0;
  const nightVisMult =
    sp === 'orc'
      ? 1 - nightDepth * 0.26
      : sp === 'undead'
        ? 1 - nightDepth * 0.18
        : sp === 'elf'
          ? 1 - nightDepth * 0.32
          : 1 - nightDepth * 0.48;
  const weatherVisMult =
    state.weather === 'heavy-fog'
      ? 0.48
      : state.weather === 'snow' || state.weather === 'rain'
        ? 0.72
        : state.weather === 'overcast'
          ? 0.86
          : 1.0;
  const mistMult = Math.max(0.45, 1.18 - (state.ablation?.mistDensity ?? 0.5) * 0.36);
  const lightingFactor = clamp01(nightVisMult * weatherVisMult * mistMult);

  const weatherNoise =
    state.weather === 'rain'
      ? 0.26
      : state.weather === 'snow'
        ? 0.15
        : state.weather === 'heavy-fog'
          ? 0.08
          : 0.04;
  const skirmishNoise = (state.skirmishes ?? []).some((sk) => dist2(sk.location, subject.pos) < 42) ? 0.22 : 0;
  const ambientNoise = clamp01(weatherNoise + skirmishNoise);

  const baseVis = baseVisionOverride !== undefined ? baseVisionOverride * 0.68 : 34;
  const baseHear = baseHearingOverride !== undefined ? baseHearingOverride * 0.82 : 30;
  const localityOpen = state.ablation?.infoLocalityEnabled === false;

  const acuityFactor = clamp01(bodyVisFactor * ageFactor * Math.min(1.15, spVis * 0.92));
  const visionRadius = Math.max(
    8,
    (localityOpen ? 95 : baseVis) * spVis * roleVis * expBonus * ageFactor * bodyVisFactor * indivVis * (0.45 + 0.55 * lightingFactor),
  );
  const hearingRadius = Math.max(
    10,
    (localityOpen ? 95 : baseHear) * spHear * roleHear * ageFactor * bodyHearFactor * indivHear * (1 - ambientNoise * 0.28),
  );

  return {
    visionRadius: Number(visionRadius.toFixed(2)),
    hearingRadius: Number(hearingRadius.toFixed(2)),
    visionExponent: Number(Math.max(1.75, Math.min(2.4, 2.05 + indivExpShift)).toFixed(2)),
    hearingExponent: Number(Math.max(1.35, Math.min(1.85, 1.58 + indivExpShift * 0.7)).toFixed(2)),
    lightingFactor: Number(lightingFactor.toFixed(3)),
    ambientNoise: Number(ambientNoise.toFixed(3)),
    acuityFactor: Number(acuityFactor.toFixed(3)),
  };
}

function pointToSegDist2D(p: Vec2, a: Vec2, b: Vec2): { dist: number; t: number } {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const len2 = vx * vx + vz * vz;
  if (len2 < 1e-6) return { dist: dist2(p, a), t: 0 };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / len2));
  return { dist: Math.hypot(p.x - (a.x + t * vx), p.z - (a.z + t * vz)), t };
}

export interface LineOcclusionResult {
  /** 0 = completely clear line of sight, 1 = fully occluded visually */
  visionOcclusion: number;
  /** 1 = unobstructed sound, 0.35..0.75 = muffled/diffracted around obstacles */
  audioTransmission: number;
  occludedBy: 'none' | 'terrain' | 'building' | 'hub';
}

/**
 * Evaluates physical line-of-sight vs acoustic transmission across terrain ridges,
 * settlement hub walls/structures, and constructed buildings.
 * Crucially: walls/hills block VISION strongly while SOUND partially bends/penetrates!
 */
export function evaluateLineOcclusion(state: WorldState, fromPos: Vec2, toPos: Vec2): LineOcclusionResult {
  const d = dist2(fromPos, toPos);
  if (d < 3.0) {
    return { visionOcclusion: 0, audioTransmission: 1, occludedBy: 'none' };
  }

  let visionOcclusion = 0;
  let audioTransmission = 1;
  let occludedBy: LineOcclusionResult['occludedBy'] = 'none';

  // 1. Terrain ridge line-of-sight sampling (3 intermediate samples)
  const hFrom = terrainHeightAt(fromPos.x, fromPos.z) + 1.65;
  const hTo = terrainHeightAt(toPos.x, toPos.z) + 1.65;
  if (d >= 10) {
    for (const frac of [0.25, 0.5, 0.75]) {
      const sx = fromPos.x + (toPos.x - fromPos.x) * frac;
      const sz = fromPos.z + (toPos.z - fromPos.z) * frac;
      const chordH = hFrom + (hTo - hFrom) * frac;
      const groundH = terrainHeightAt(sx, sz);
      const excess = groundH - chordH;
      if (excess > 0.45) {
        const ridgeBlock = clamp01((excess - 0.45) / 2.2);
        if (ridgeBlock > visionOcclusion) {
          visionOcclusion = ridgeBlock;
          audioTransmission = Math.min(audioTransmission, 1 - ridgeBlock * 0.32);
          occludedBy = 'terrain';
        }
      }
    }
  }

  // 2. Hub structures / central walls between observer and target
  for (const hub of state.hubs) {
    if (dist2(hub.pos, fromPos) < 4.5 || dist2(hub.pos, toPos) < 4.5) continue;
    const seg = pointToSegDist2D(hub.pos, fromPos, toPos);
    if (seg.t > 0.08 && seg.t < 0.92 && seg.dist < 4.0) {
      const block = clamp01(0.72 + (1 - seg.dist / 4.0) * 0.24);
      if (block > visionOcclusion) {
        visionOcclusion = block;
        audioTransmission = Math.min(audioTransmission, 0.62);
        occludedBy = 'hub';
      }
    }
  }

  // 3. Autonomous / settlement buildings between observer and target
  const aut = state.worldAutonomy as { buildings?: Array<{ pos?: Vec2; integrity?: number; radius?: number }> } | undefined;
  if (aut?.buildings) {
    for (const b of aut.buildings) {
      if (!b.pos || (b.integrity ?? 1) <= 0.15) continue;
      const bRad = Math.max(2.0, b.radius ?? 2.4);
      if (dist2(b.pos, fromPos) < bRad * 0.7 || dist2(b.pos, toPos) < bRad * 0.7) continue;
      const seg = pointToSegDist2D(b.pos, fromPos, toPos);
      if (seg.t > 0.05 && seg.t < 0.95 && seg.dist < bRad) {
        const block = clamp01(0.8 + (1 - seg.dist / bRad) * 0.18);
        if (block > visionOcclusion) {
          visionOcclusion = block;
          audioTransmission = Math.min(audioTransmission, 0.56);
          occludedBy = 'building';
        }
      }
    }
  }

  const se = state.settlementEconomy as { buildings?: Array<{ pos?: Vec2; integrity?: number }> } | undefined;
  if (se?.buildings && visionOcclusion < 0.9) {
    for (const b of se.buildings) {
      if (!b.pos || (b.integrity ?? 1) <= 0.15) continue;
      if (dist2(b.pos, fromPos) < 1.8 || dist2(b.pos, toPos) < 1.8) continue;
      const seg = pointToSegDist2D(b.pos, fromPos, toPos);
      if (seg.t > 0.05 && seg.t < 0.95 && seg.dist < 2.2) {
        const block = clamp01(0.78 + (1 - seg.dist / 2.2) * 0.18);
        if (block > visionOcclusion) {
          visionOcclusion = block;
          audioTransmission = Math.min(audioTransmission, 0.58);
          occludedBy = 'building';
        }
      }
    }
  }

  return {
    visionOcclusion: Number(visionOcclusion.toFixed(3)),
    audioTransmission: Number(clamp01(audioTransmission).toFixed(3)),
    occludedBy,
  };
}

export interface SpatialPerceptInput {
  id: string;
  kind: SpatialPerceptKind;
  label: string;
  pos: Vec2;
  /** Intrinsic visual size / brightness multiplier (e.g. beacon=1.6, hub=1.4, person=1.0) */
  visualSalience: number;
  /** Acoustic emission loudness (0 = silent, 0.4 = footsteps, 0.95 = speech, 1.35 = combat/alarm) */
  acousticLoudness: number;
  /** Intrinsic non-spatial motivational salience for THIS NPC (0..1) */
  intrinsicSalience: number;
  /** Valence polarity (-1 = threat, +1 = opportunity/ally, 0 = neutral) */
  valencePolarity: number;
  /** Action-specific effective reach radius (m) for computing actionAccessibility */
  actionReachRadius: number;
  approaching?: boolean;
  retreating?: boolean;
  armed?: boolean;
  speaking?: boolean;
  suggestedAction?: SharedIntent['actionKind'];
}

/**
 * Computes ALL 4 distinct interacting components of spatial perception for one target:
 *  A. perceptualStrength   — continuous visual + acoustic presence
 *  B. perceptualConfidence — identification/interpretation accuracy (lower when distant/foggy/occluded)
 *  C. motivationalRelevance — personal salience modulated by slower motivational distance curve
 *  D. actionAccessibility  — physical reachability given distance, slope, obstacle detour & motor readiness
 */
export function evaluateSpatialPercept(
  state: WorldState,
  observer: Subject,
  input: SpatialPerceptInput,
  profileArg?: NpcSensoryProfile,
): SpatialPercept {
  const profile = profileArg ?? computeNpcSensoryProfile(state, observer);
  const d = dist2(observer.pos, input.pos);
  const occ = evaluateLineOcclusion(state, observer.pos, input.pos);
  const gaze = computeGazeAlignment(observer, input.pos);

  // Vision channel: smooth rational decay * gaze * lighting * (1 - occlusion)
  const visScale = Math.max(0.5, input.visualSalience);
  const visualRaw = smoothSpatialDecay(d, profile.visionRadius * visScale, profile.visionExponent);
  const visualStrength = clamp01(visualRaw * gaze * (0.25 + 0.75 * profile.lightingFactor) * (1 - occ.visionOcclusion * 0.94));

  // Hearing channel: omnidirectional, slower decay, partially passes walls/hills
  const audioStrength =
    input.acousticLoudness > 0.02
      ? clamp01(
          smoothSpatialDecay(d, profile.hearingRadius * input.acousticLoudness, profile.hearingExponent) *
            Math.min(1, input.acousticLoudness * 0.88) *
            occ.audioTransmission *
            (1 - profile.ambientNoise * 0.36),
        )
      : 0;

  // Component A: Perceptual Strength (probabilistic multimodal presence)
  const perceptualStrength = clamp01(1 - (1 - visualStrength) * (1 - audioStrength));

  // Component B: Perceptual Confidence (accuracy of reading identity/intent)
  // High up close in clear frontal view; drops sharply at distance, low light, peripheral angle, or when only heard behind an obstacle!
  const visualConfidence = clamp01(
    visualStrength * (0.45 + 0.55 * profile.lightingFactor) * (0.55 + 0.45 * gaze) * (1 - occ.visionOcclusion * 0.82),
  );
  const audioConfidence = clamp01(
    audioStrength * (0.42 + 0.38 * occ.audioTransmission) * (1 - profile.ambientNoise * 0.45) * 0.76,
  );
  const multimodalBonus = visualStrength > 0.25 && audioStrength > 0.25 ? 0.12 * Math.min(visualStrength, audioStrength) : 0;
  const perceptualConfidence = clamp01(
    (Math.max(visualConfidence, audioConfidence) + multimodalBonus) * (0.72 + 0.28 * profile.acuityFactor),
  );

  // Component C: Motivational Relevance (intrinsic salience + slower spatial proximity curve)
  // A burning beacon or war band far away can still matter; a close mundane object with low intrinsicSalience stays low!
  const motRadius = Math.max(input.actionReachRadius * 1.45, profile.visionRadius * 1.15);
  const motSpatialCurve = 0.2 + 0.8 * smoothSpatialDecay(d, motRadius, 1.32);
  const approachUrgencyBoost = input.approaching && input.valencePolarity < -0.15 ? 0.14 * perceptualStrength : 0;
  const motivationalRelevance = clamp01(
    input.intrinsicSalience * motSpatialCurve * (0.28 + 0.72 * Math.sqrt(Math.max(0.001, perceptualStrength))) +
      approachUrgencyBoost,
  );

  // Component D: Action Accessibility (physical feasibility of reaching/acting on this target)
  const packWeight =
    (observer.pack?.grain ?? 0) * 1.0 +
    (observer.pack?.timber ?? 0) * 1.5 +
    (observer.pack?.stone ?? 0) * 1.8 +
    (observer.pack?.water ?? 0) * 1.1 +
    (observer.pack?.tools ?? 0) * 1.2;
  const packLoad = clamp01(packWeight / (observer.pilotingTransportId ? 95 : 26));
  const motorReadiness = clamp01(1 - (observer.fatigue ?? 0) * 0.46 - (1 - (observer.integrity ?? 1)) * 0.34 - packLoad * 0.2);
  const midX = (observer.pos.x + input.pos.x) * 0.5;
  const midZ = (observer.pos.z + input.pos.z) * 0.5;
  const slopeCost = Math.min(0.6, terrainSlope(midX, midZ) * 0.85);
  const riverCrossPenalty =
    distanceToRiver(midX, midZ) < 6 && distanceToRiver(observer.pos.x, observer.pos.z) > 6 ? 0.22 : 0;
  const detourPenalty = occ.visionOcclusion * 0.35;
  const effectiveTravelDist = d * (1 + slopeCost + riverCrossPenalty + detourPenalty);
  const actionAccessibility = clamp01(
    smoothSpatialDecay(effectiveTravelDist, Math.max(6, input.actionReachRadius), 1.65) * (0.38 + 0.62 * motorReadiness),
  );

  const dominantChannel: SpatialPercept['dominantChannel'] =
    visualStrength > audioStrength * 1.3
      ? 'vision'
      : audioStrength > visualStrength * 1.3
        ? 'hearing'
        : 'multimodal';

  // Composite spatial competition pull (interacts all 4 components without collapsing them!)
  const effectivePull = clamp01(
    motivationalRelevance *
      (0.32 + 0.68 * perceptualStrength) *
      (0.26 + 0.54 * actionAccessibility + 0.2 * perceptualConfidence),
  );

  return {
    id: input.id,
    kind: input.kind,
    label: input.label,
    pos: { ...input.pos },
    distance: Number(d.toFixed(2)),
    visualStrength: Number(visualStrength.toFixed(3)),
    audioStrength: Number(audioStrength.toFixed(3)),
    dominantChannel,
    visionOcclusion: occ.visionOcclusion,
    audioTransmission: occ.audioTransmission,
    perceptualStrength: Number(perceptualStrength.toFixed(3)),
    perceptualConfidence: Number(perceptualConfidence.toFixed(3)),
    motivationalRelevance: Number(motivationalRelevance.toFixed(3)),
    actionAccessibility: Number(actionAccessibility.toFixed(3)),
    intrinsicSalience: Number(clamp01(input.intrinsicSalience).toFixed(3)),
    valencePolarity: Number(clamp11(input.valencePolarity).toFixed(3)),
    effectivePull: Number(effectivePull.toFixed(3)),
    approaching: input.approaching,
    retreating: input.retreating,
    armed: input.armed,
    speaking: input.speaking,
    suggestedAction: input.suggestedAction,
  };
}

export interface SpatialPerceptionField {
  profile: NpcSensoryProfile;
  /** Top competing percepts sorted by effectivePull (multi-object competition!) */
  percepts: SpatialPercept[];
  dominantPercept?: SpatialPercept;
  dominantThreat?: SpatialPercept;
  dominantOpportunity?: SpatialPercept;
  dominantSocial?: SpatialPercept;
  retreatingAlly?: SpatialPercept;
  /** Continuous spatially-weighted social presence (replaces binary nearbySubjectCount > 0) */
  socialDensity: number;
  /** Continuous proximity resonance for Mirror/empathy (replaces binary dist < 16) */
  proximityResonance: number;
  /** Continuous perceptual ambiguity: strong-but-low-confidence percepts (fog, distance, behind wall) */
  perceptualAmbiguity: number;
  /** Continuous attractive fair weight (replaces binary fairOpenNearby <= 55) */
  fairAttraction: number;
  /** Continuous lit beacon warmth/landmark weight */
  beaconPresence: number;
}

/**
 * Builds the NPC's continuous, multi-object, spatially-weighted perception field
 * for the current tick and updates PerceivedEntityMemory for directly perceived entities.
 * Eliminates single-target tunnel vision and binary inside/outside radius cliffs.
 */
export function buildSpatialPerceptionField(
  state: WorldState,
  subject: Subject,
  nearestHub?: SettlementHub,
  visRangeHint?: number,
  hearRangeHint?: number,
): SpatialPerceptionField {
  const profile = computeNpcSensoryProfile(state, subject, visRangeHint, hearRangeHint);
  const softHorizon = Math.max(profile.visionRadius, profile.hearingRadius) * 3.6;
  const myFac = state.factions.find((f) => f.id === subject.factionId);
  const hunger = clamp01(1 - subject.energy);
  const cold = clamp01(1 - subject.warmth);
  const agg = clamp01(subject.aggression ?? 0.25);
  const piCfg = getPredictiveIntegrationConfig(state);
  const piState = ensurePredictiveIntegrationState(state);

  const candidates: SpatialPercept[] = [];
  let socialDensity = 0;
  let proximityResonance = 0;

  // 1. Other living NPCs (threats, retreating allies, speaking/social peers — strictly observable cues!)
  for (const other of state.subjects) {
    if (!other.alive || other.id === subject.id) continue;
    const d = dist2(subject.pos, other.pos);
    if (d > softHorizon) {
      if (piCfg.perceptionStrictLocality && d < softHorizon * 1.4) {
        piState.telemetry.omniLeaksBlocked += 1;
      }
      continue;
    }

    const sameFaction = other.factionId === subject.factionId;
    const atWar = Boolean(other.factionId && !sameFaction && myFac?.diplomacy?.[other.factionId] === 'war');
    const rel = subject.relations[other.id];
    const trust = clamp01(rel?.trust ?? (sameFaction ? 0.48 : 0.26));
    const wariness = clamp01(rel?.wariness ?? (atWar ? 0.72 : sameFaction ? 0.1 : 0.3));
    const resentment = clamp01(rel?.resentment ?? 0);

    // Strictly observable kinematics & posture (ZERO telepathy!)
    const dxToMe = subject.pos.x - other.pos.x;
    const dzToMe = subject.pos.z - other.pos.z;
    const speedOther = Math.hypot(other.vel.x, other.vel.z);
    const closingDot = d > 0.1 ? (other.vel.x * dxToMe + other.vel.z * dzToMe) / d : 0;
    const approaching = closingDot > 0.22;
    const movingAwayFast = closingDot < -0.35 && speedOther > 0.6;
    const armed = Boolean(
      other.silhouette === 'guard' ||
        (other.pack?.tools ?? 0) > 0 ||
        other.rzx.sharedIntent.actionKind === 'patrol',
    );
    const speaking = other.talkPulse > 0.2;
    const isVisiblyRetreating =
      sameFaction &&
      (other.rzx.sharedIntent.actionKind === 'withdraw' ||
        other.rzx.sharedIntent.gesture === 'shrug' ||
        (movingAwayFast && (other.integrity ?? 1) < 0.72));

    // Acoustic emission depends on observable physical activity
    const loudness = speaking
      ? 1.05
      : isVisiblyRetreating
        ? 0.88
        : approaching && armed
          ? 0.78
          : speedOther > 0.5
            ? 0.48
            : 0.2;
    const visualSalience = armed || speaking || isVisiblyRetreating ? 1.15 : 0.98;

    // Classify observable percept role
    const threatIndex = clamp01(
      (atWar ? 0.68 : 0) +
        (!sameFaction ? 0.16 : 0) +
        wariness * 0.48 +
        resentment * 0.25 +
        (approaching ? 0.18 : 0) +
        (armed && !sameFaction ? 0.2 : 0) +
        ((other.aggression ?? 0) > 0.55 && !sameFaction ? 0.18 : 0) -
        trust * 0.35,
    );

    let kind: SpatialPerceptKind = 'social_npc';
    let intrinsicSalience = clamp01(0.28 + trust * 0.36 + (speaking ? 0.22 : 0) + (rel?.familiarity ?? 0) * 0.16);
    let valencePolarity = clamp11(trust - wariness - resentment * 0.5);
    let actionReachRadius = 18;
    let suggestedAction: SharedIntent['actionKind'] = 'converse';

    if (isVisiblyRetreating) {
      kind = 'retreating_ally';
      intrinsicSalience = clamp01(0.55 + trust * 0.3 + (1 - (other.integrity ?? 1)) * 0.25);
      valencePolarity = -0.52;
      actionReachRadius = 26;
      suggestedAction = agg > 0.55 && subject.integrity > 0.65 ? 'observe' : 'withdraw';
    } else if (!sameFaction && threatIndex >= 0.42) {
      kind = 'threat_npc';
      intrinsicSalience = clamp01(0.36 + threatIndex * 0.58 + (atWar ? 0.14 : 0));
      valencePolarity = -clamp01(0.35 + threatIndex * 0.65);
      actionReachRadius = 24;
      suggestedAction = agg >= 0.52 && subject.integrity > 0.5 ? 'patrol' : 'withdraw';
    } else if (wariness >= 0.55 && trust < 0.35) {
      kind = 'threat_npc';
      intrinsicSalience = clamp01(0.34 + wariness * 0.5);
      valencePolarity = -clamp01(0.3 + wariness * 0.55);
      actionReachRadius = 22;
      suggestedAction = 'observe';
    }

    const percept = evaluateSpatialPercept(
      state,
      subject,
      {
        id: other.id,
        kind,
        label: other.name,
        pos: other.pos,
        visualSalience,
        acousticLoudness: loudness,
        intrinsicSalience,
        valencePolarity,
        actionReachRadius,
        approaching,
        retreating: isVisiblyRetreating,
        armed,
        speaking,
        suggestedAction,
      },
      profile,
    );

    if (percept.perceptualStrength >= 0.06) {
      candidates.push(percept);
      socialDensity += percept.perceptualStrength * (sameFaction ? 0.42 : 0.32);
      proximityResonance = Math.max(
        proximityResonance,
        percept.perceptualStrength * (0.45 + 0.55 * percept.actionAccessibility),
      );
    }
  }

  // 2. Active Skirmishes (loud combat events audible even behind obstacles!)
  for (const sk of state.skirmishes ?? []) {
    if (sk.endsTick < state.tick && state.tick - sk.startedTick > 18) continue;
    const d = dist2(subject.pos, sk.location);
    if (d > softHorizon * 1.25) continue;
    const p = evaluateSpatialPercept(
      state,
      subject,
      {
        id: sk.id,
        kind: 'skirmish',
        label: 'стычка',
        pos: sk.location,
        visualSalience: 1.35,
        acousticLoudness: 1.45,
        intrinsicSalience: clamp01(0.72 + (1 - subject.integrity) * 0.2),
        valencePolarity: -0.85,
        actionReachRadius: 28,
        suggestedAction: agg > 0.56 && subject.integrity > 0.6 ? 'patrol' : 'withdraw',
      },
      profile,
    );
    if (p.perceptualStrength >= 0.07) candidates.push(p);
  }

  // 3. Active Fairs (attractive social/economic opportunity)
  let fairAttraction = 0;
  for (const fair of state.activeFairs ?? []) {
    if (fair.endsTick <= state.tick) continue;
    const fairPos = fair.pos ?? nearestHub?.pos;
    if (!fairPos) continue;
    const d = dist2(subject.pos, fairPos);
    if (d > softHorizon * 1.2) continue;
    const p = evaluateSpatialPercept(
      state,
      subject,
      {
        id: fair.id,
        kind: 'fair',
        label: fair.label ?? 'ярмарка',
        pos: fairPos,
        visualSalience: 1.45,
        acousticLoudness: 1.05,
        intrinsicSalience: clamp01(0.54 + (1 - subject.fatigue) * 0.2 + (subject.silhouette === 'courier' || subject.silhouette === 'traveler' ? 0.16 : 0)),
        valencePolarity: 0.72,
        actionReachRadius: 40,
        suggestedAction: 'trade-fair',
      },
      profile,
    );
    if (p.perceptualStrength >= 0.06) {
      candidates.push(p);
      fairAttraction = Math.max(fairAttraction, p.effectivePull);
    }
  }

  // 4. Field Beacons & Hub Beacons (high visual landmark salience, warmth/alert)
  let beaconPresence = 0;
  for (const fb of state.fieldBeacons ?? []) {
    if (!fb.lit) continue;
    const d = dist2(subject.pos, fb.pos);
    if (d > softHorizon * 1.5) continue;
    const lowFuel = fb.fuel < 0.34;
    const p = evaluateSpatialPercept(
      state,
      subject,
      {
        id: fb.id,
        kind: 'beacon',
        label: lowFuel ? 'угасающий маяк' : 'сигнальный маяк',
        pos: fb.pos,
        visualSalience: 1.7,
        acousticLoudness: 0.25,
        intrinsicSalience: clamp01(lowFuel ? 0.72 : 0.42 + cold * 0.32),
        valencePolarity: lowFuel ? -0.15 : 0.55,
        actionReachRadius: 34,
        suggestedAction: lowFuel ? 'tend-beacon' : 'observe',
      },
      profile,
    );
    if (p.perceptualStrength >= 0.06) {
      candidates.push(p);
      beaconPresence = Math.max(beaconPresence, p.perceptualStrength);
    }
  }

  // 5. Nearby Hubs / Resource Sites (competing attractive opportunities or rival strongholds)
  for (const hub of state.hubs) {
    const d = dist2(subject.pos, hub.pos);
    if (d > softHorizon * 1.5) continue;
    if (hub.beaconLit) {
      beaconPresence = Math.max(
        beaconPresence,
        smoothSpatialDecay(d, profile.visionRadius * 1.65, 1.7) * (0.4 + 0.6 * profile.lightingFactor),
      );
    }
    const sameFac = hub.factionId === subject.factionId;
    const atWarHub = Boolean(hub.factionId && !sameFac && myFac?.diplomacy?.[hub.factionId] === 'war');
    const grainRichness = clamp01(hub.stores.grain / 50);
    const matRichness = clamp01((hub.stores.timber + hub.stores.stone) / 80);
    const intrinsic = atWarHub
      ? clamp01(0.5 + agg * 0.3)
      : clamp01(0.32 + hunger * grainRichness * 0.45 + cold * hub.shelterLevel * 0.32 + matRichness * 0.16);
    const p = evaluateSpatialPercept(
      state,
      subject,
      {
        id: hub.id,
        kind: 'hub',
        label: hub.name,
        pos: hub.pos,
        visualSalience: 1.55,
        acousticLoudness: 0.55,
        intrinsicSalience: intrinsic,
        valencePolarity: atWarHub ? -0.65 : clamp01(0.35 + grainRichness * 0.4 + hub.shelterLevel * 0.25),
        actionReachRadius: 48,
        suggestedAction: atWarHub
          ? 'observe'
          : cold > 0.55
            ? 'seek-shelter'
            : hunger > 0.45
              ? 'forage'
              : 'build',
      },
      profile,
    );
    if (p.perceptualStrength >= 0.06) candidates.push(p);
  }

  // Sort ALL competing percepts by effectivePull (multi-object spatial competition!)
  candidates.sort((a, b) => b.effectivePull - a.effectivePull || a.distance - b.distance);
  const topPercepts = candidates.slice(0, 8);

  // Record directly perceived entities into PerceivedEntityMemory with 4 spatial components
  if (piCfg.perceptionStrictLocality) {
    for (const p of topPercepts.slice(0, 4)) {
      if (p.perceptualStrength >= 0.14) {
        const src =
          p.dominantChannel === 'vision'
            ? 'self:vision'
            : p.dominantChannel === 'hearing'
              ? 'self:hearing'
              : 'self:multimodal';
        recordPerceivedEntity(
          state,
          subject.id,
          p.id,
          p.pos,
          'direct_perception',
          src,
          p.perceptualConfidence,
          undefined,
          {
            perceptualStrength: p.perceptualStrength,
            perceptualConfidence: p.perceptualConfidence,
            motivationalRelevance: p.motivationalRelevance,
            actionAccessibility: p.actionAccessibility,
            dominantChannel: p.dominantChannel,
            visionOcclusion: p.visionOcclusion,
            distance: p.distance,
          },
        );
      }
    }
  }

  const dominantPercept = topPercepts[0];
  const dominantThreat = topPercepts.find((p) => p.kind === 'threat_npc' || p.kind === 'skirmish' || (p.kind === 'hub' && p.valencePolarity < -0.35));
  const retreatingAlly = topPercepts.find((p) => p.kind === 'retreating_ally');
  const dominantOpportunity = topPercepts.find(
    (p) => p.kind === 'fair' || p.kind === 'beacon' || p.kind === 'resource_site' || (p.kind === 'hub' && p.valencePolarity > 0.15),
  );
  const dominantSocial = topPercepts.find((p) => p.kind === 'social_npc' || p.kind === 'retreating_ally' || p.kind === 'threat_npc');

  // Perceptual ambiguity: strong presence combined with low identification confidence (e.g. loud sound behind wall, silhouette in fog/distance)
  let perceptualAmbiguity = 0;
  for (const p of topPercepts.slice(0, 4)) {
    const amb = p.perceptualStrength * (1 - p.perceptualConfidence);
    if (amb > perceptualAmbiguity) perceptualAmbiguity = amb;
  }

  return {
    profile,
    percepts: topPercepts,
    dominantPercept,
    dominantThreat,
    dominantOpportunity,
    dominantSocial,
    retreatingAlly,
    socialDensity: Number(clamp01(socialDensity).toFixed(3)),
    proximityResonance: Number(clamp01(proximityResonance).toFixed(3)),
    perceptualAmbiguity: Number(clamp01(perceptualAmbiguity).toFixed(3)),
    fairAttraction: Number(clamp01(fairAttraction).toFixed(3)),
    beaconPresence: Number(clamp01(beaconPresence).toFixed(3)),
  };
}

export function recordPerceivedEntity(
  state: WorldState,
  observerId: string,
  entityId: string,
  pos: Vec2,
  kind: PerceivedEntityMemory['kind'],
  sourceId: string,
  confidence: number,
  predictedPos?: Vec2,
  spatial?: Partial<
    Pick<
      PerceivedEntityMemory,
      | 'perceptualStrength'
      | 'perceptualConfidence'
      | 'motivationalRelevance'
      | 'actionAccessibility'
      | 'dominantChannel'
      | 'visionOcclusion'
      | 'distance'
    >
  >,
): PerceivedEntityMemory {
  const pi = ensurePredictiveIntegrationState(state);
  if (!pi.perceptionMemoryByNpc[observerId]) pi.perceptionMemoryByNpc[observerId] = {};
  const map = pi.perceptionMemoryByNpc[observerId];
  const prev = map[entityId];
  const rec: PerceivedEntityMemory = {
    entityId,
    kind,
    lastKnownPos: { ...pos },
    predictedPos: predictedPos ? { ...predictedPos } : prev?.predictedPos,
    sourceId,
    observedTick: state.tick,
    confidence: Number(clamp01(confidence).toFixed(3)),
    ageTicks: 0,
    revisionCount: (prev?.revisionCount ?? 0) + 1,
    perceptualStrength: spatial?.perceptualStrength ?? prev?.perceptualStrength,
    perceptualConfidence: spatial?.perceptualConfidence ?? prev?.perceptualConfidence,
    motivationalRelevance: spatial?.motivationalRelevance ?? prev?.motivationalRelevance,
    actionAccessibility: spatial?.actionAccessibility ?? prev?.actionAccessibility,
    dominantChannel: spatial?.dominantChannel ?? prev?.dominantChannel,
    visionOcclusion: spatial?.visionOcclusion ?? prev?.visionOcclusion,
    distance: spatial?.distance ?? prev?.distance,
  };
  map[entityId] = rec;
  return rec;
}

export function stepPerceptionDecay(state: WorldState, npc: Subject): void {
  const pi = ensurePredictiveIntegrationState(state);
  const map = pi.perceptionMemoryByNpc[npc.id];
  if (!map) return;
  for (const rec of Object.values(map)) {
    rec.ageTicks = Math.max(0, state.tick - rec.observedTick);
    if (rec.ageTicks > 0 && rec.kind === 'direct_perception') {
      rec.kind = 'memory';
    }
    if (rec.kind !== 'direct_perception') {
      rec.confidence = Number(Math.max(0.05, rec.confidence * 0.992).toFixed(3));
    }
  }
}

export function reportEntityLocationViaSpeech(
  state: WorldState,
  speaker: Subject,
  listener: Subject,
  aboutEntityId: string,
): boolean {
  const pi = ensurePredictiveIntegrationState(state);
  const speakerMem = pi.perceptionMemoryByNpc[speaker.id]?.[aboutEntityId];
  if (!speakerMem) return false;
  const trust = clamp01(listener.relations[speaker.id]?.trust ?? 0.35);
  const relayedConf = clamp01(speakerMem.confidence * (0.4 + trust * 0.45));
  recordPerceivedEntity(
    state,
    listener.id,
    aboutEntityId,
    speakerMem.lastKnownPos,
    'memory',
    `rumor:${speaker.id}`,
    relayedConf,
  );
  return true;
}

// ============================================================================
// 6. TASK CONTINUITY (SUSPEND, RE-EVALUATE & RESUME INTERRUPTED INTENTS)
// ============================================================================

export function ensureTaskContinuity(state: WorldState, npcId: string): NpcTaskContinuityState {
  const pi = ensurePredictiveIntegrationState(state);
  if (!pi.tasksByNpc[npcId]) {
    pi.tasksByNpc[npcId] = {
      activeTask: null,
      suspendedTasks: [],
      completedCount: 0,
      resumedCount: 0,
      abandonedCount: 0,
      lastInterruptTick: -999,
    };
  }
  return pi.tasksByNpc[npcId];
}

export function transitionNpcTask(
  state: WorldState,
  npc: Subject,
  nextAction: SharedIntent['actionKind'],
  opts: {
    origin?: IntentTaskRecord['origin'];
    targetId?: string;
    targetPos?: Vec2;
    motivationRu: string;
    priority: number;
    expectedOutcome?: number;
    interruptReasonRu?: string;
  },
): NpcTaskContinuityState {
  const cfg = getPredictiveIntegrationConfig(state);
  const pi = ensurePredictiveIntegrationState(state);
  const tc = ensureTaskContinuity(state, npc.id);
  if (!cfg.taskContinuityEnabled) {
    tc.activeTask = {
      id: `task-${npc.id}-${state.tick}`,
      actionKind: nextAction,
      origin: opts.origin ?? 'autonomous',
      targetId: opts.targetId,
      targetPos: opts.targetPos ? { ...opts.targetPos } : undefined,
      motivationRu: opts.motivationRu,
      expectedOutcome: opts.expectedOutcome ?? 0.6,
      status: 'active',
      progress: 0,
      remainingSteps: 1,
      continueConditionRu: 'условия выполнимы',
      dependencies: [],
      priority: opts.priority,
      createdTick: state.tick,
      lastEvalTick: state.tick,
      priorityHistory: [{ tick: state.tick, priority: opts.priority, reasonRu: opts.motivationRu }],
    };
    return tc;
  }

  // Hysteresis: avoid churning on identical action or trivial delta within 6 ticks
  if (tc.activeTask && tc.activeTask.actionKind === nextAction) {
    tc.activeTask.lastEvalTick = state.tick;
    if (Math.abs(tc.activeTask.priority - opts.priority) >= 0.08) {
      tc.activeTask.priority = opts.priority;
      tc.activeTask.priorityHistory.push({ tick: state.tick, priority: opts.priority, reasonRu: opts.motivationRu });
      if (tc.activeTask.priorityHistory.length > 8) tc.activeTask.priorityHistory.shift();
    }
    return tc;
  }

  // Suspend meaningful active task instead of silently destroying it!
  if (tc.activeTask && tc.activeTask.status === 'active') {
    const worthSaving =
      tc.activeTask.priority >= 0.35 &&
      tc.activeTask.actionKind !== 'observe' &&
      tc.activeTask.actionKind !== 'rest' &&
      tc.activeTask.progress < 1;
    if (worthSaving) {
      tc.activeTask.status = 'suspended';
      tc.activeTask.interruptReasonRu = opts.interruptReasonRu ?? `переключено на ${nextAction}`;
      tc.activeTask.lastEvalTick = state.tick;
      tc.suspendedTasks.push(tc.activeTask);
      if (tc.suspendedTasks.length > 4) tc.suspendedTasks.shift();
      tc.lastInterruptTick = state.tick;
      pi.telemetry.tasksSuspended += 1;
    }
  }

  tc.activeTask = {
    id: `task-${npc.id}-${state.tick}-${Math.round(opts.priority * 100)}`,
    actionKind: nextAction,
    origin: opts.origin ?? 'autonomous',
    targetId: opts.targetId,
    targetPos: opts.targetPos ? { ...opts.targetPos } : undefined,
    motivationRu: opts.motivationRu,
    expectedOutcome: opts.expectedOutcome ?? 0.6,
    status: 'active',
    progress: 0,
    remainingSteps: 1,
    continueConditionRu: 'цель доступна и не критична угроза',
    dependencies: [],
    priority: opts.priority,
    createdTick: state.tick,
    lastEvalTick: state.tick,
    priorityHistory: [{ tick: state.tick, priority: opts.priority, reasonRu: opts.motivationRu }],
  };
  return tc;
}

export function completeActiveTaskAndMaybeResume(
  state: WorldState,
  npc: Subject,
  outcome: 'completed' | 'cancelled' | 'impossible',
): IntentTaskRecord | null {
  const cfg = getPredictiveIntegrationConfig(state);
  const pi = ensurePredictiveIntegrationState(state);
  const tc = ensureTaskContinuity(state, npc.id);
  if (tc.activeTask) {
    tc.activeTask.status = outcome;
    tc.activeTask.lastEvalTick = state.tick;
    if (outcome === 'completed') {
      tc.activeTask.progress = 1;
      tc.completedCount += 1;
    } else {
      tc.abandonedCount += 1;
      pi.telemetry.tasksAbandoned += 1;
    }
    tc.activeTask = null;
  }

  if (!cfg.taskContinuityEnabled || tc.suspendedTasks.length === 0) return null;

  // Re-evaluate suspended tasks on completion (drop stale/impossible ones!)
  const surviving: IntentTaskRecord[] = [];
  let best: IntentTaskRecord | null = null;
  for (const t of tc.suspendedTasks) {
    const age = state.tick - t.lastEvalTick;
    if (age > 180 || (npc.rzx.limbic.threat > 0.72 && t.actionKind !== 'withdraw' && t.actionKind !== 'rest')) {
      t.status = 'cancelled';
      tc.abandonedCount += 1;
      pi.telemetry.tasksAbandoned += 1;
      continue;
    }
    t.status = 'reevaluated';
    t.lastEvalTick = state.tick;
    surviving.push(t);
    if (!best || t.priority > best.priority) best = t;
  }
  tc.suspendedTasks = surviving.filter((t) => t !== best);
  if (best) {
    best.status = 'resumed';
    best.priorityHistory.push({ tick: state.tick, priority: best.priority, reasonRu: 'восстановлено после прерывания' });
    tc.activeTask = best;
    tc.resumedCount += 1;
    pi.telemetry.tasksResumed += 1;
    requestNpcDirective(state, npc, {
      proposerModule: 'rzxPredictiveMotivation:resumeTask',
      actionKind: best.actionKind,
      intentCategory: inferIntentCategory(best.actionKind),
      targetId: best.targetId,
      targetPos: best.targetPos ? { ...best.targetPos } : undefined,
      priority: clamp01(best.priority),
      expectedOutcome: clamp01(best.expectedOutcome),
      risk: 0.16,
      reasonRu: 'возобновление прерванной задачи',
      forceOnCrisisReflex: true,
    });
  }
  return best;
}

// ============================================================================
// 7. PREDICTIVE MOVEMENT SPEED, LOAD WEIGHT & ENERGY DRAIN
// ============================================================================

export function computeNpcPackWeight(npc: Subject): number {
  const p = npc.pack;
  if (!p) return 0;
  return (
    (p.grain ?? 0) * 1.0 +
    (p.timber ?? 0) * 1.4 +
    (p.stone ?? 0) * 1.9 +
    (p.water ?? 0) * 0.8 +
    (p.tools ?? 0) * 1.2
  );
}

export function computePredictiveMovementProfile(
  state: WorldState,
  npc: Subject,
  opts: { onCart?: boolean; urgency?: number; threatNear?: boolean },
): PredictiveMovementTelemetry {
  const cfg = getPredictiveIntegrationConfig(state);
  const pi = ensurePredictiveIntegrationState(state);
  const weight = computeNpcPackWeight(npc);
  const onCart = Boolean(opts.onCart || npc.pilotingTransportId);
  const baseCap = onCart ? 95 : 26;
  const loadRatio = clamp01(weight / Math.max(1, baseCap));
  const threat = Math.max(npc.rzx?.limbic?.threat ?? 0, opts.threatNear ? 0.65 : 0);
  const urgency = clamp01(opts.urgency ?? Math.max(threat, npc.carriedMessageIds.length > 0 ? 0.65 : 0.25));
  const fatigue = npc.fatigue ?? 0;
  const energy = npc.energy ?? 0.8;
  const health = npc.integrity ?? 1;

  if (!cfg.predictiveMovementAndWeight) {
    const legacySpeed = npc.speed * (0.55 + 0.45 * energy) * (1 - fatigue * 0.35) * (npc.carriedMessageIds.length > 0 ? 1.38 : 1.0);
    return {
      npcId: npc.id,
      tick: state.tick,
      targetPos: npc.targetPos ? { ...npc.targetPos } : undefined,
      baseSpeed: npc.speed,
      effectiveSpeed: Number(legacySpeed.toFixed(2)),
      speedMin: Number((npc.speed * 0.4).toFixed(2)),
      speedMax: Number((npc.speed * 1.5).toFixed(2)),
      carriedWeight: Number(weight.toFixed(1)),
      effectiveCapacity: baseCap,
      onCart,
      energyDrainPerTick: 0.008,
      speedReasonRu: 'legacy (без влияния веса)',
      threatDetected: Boolean(opts.threatNear),
      rerouted: false,
      fleeing: false,
      cargoDropped: false,
    };
  }

  // Smooth continuous pace choice: slow to conserve energy, sprint under urgency/threat!
  const desirePace = 0.72 + urgency * 0.52 + threat * 0.32 - (energy < 0.3 ? 0.24 : 0) - fatigue * 0.22;
  const weightSlow = onCart ? 1 - loadRatio * 0.28 : 1 - loadRatio * 0.52;
  const healthSlow = 0.65 + 0.35 * health;
  const paceMult = Math.max(0.35, Math.min(1.55, desirePace * weightSlow * healthSlow));
  const effectiveSpeed = npc.speed * paceMult;
  // Energy drain scales superlinearly with sprint pace and carried weight
  const energyDrainPerTick = 0.003 + 0.006 * paceMult * paceMult + loadRatio * (onCart ? 0.002 : 0.007);
  const reasons: string[] = [];
  if (threat > 0.45) reasons.push(`угроза(${threat.toFixed(2)})`);
  if (urgency > 0.5) reasons.push(`срочность(${urgency.toFixed(2)})`);
  if (loadRatio > 0.25) reasons.push(`груз ${weight.toFixed(1)}/${baseCap}кг${onCart ? '(телега)' : ''}`);
  if (fatigue > 0.55) reasons.push(`усталость(${fatigue.toFixed(2)})`);
  if (reasons.length === 0) reasons.push('экономичный темп');

  const rec: PredictiveMovementTelemetry = {
    npcId: npc.id,
    tick: state.tick,
    targetPos: npc.targetPos ? { ...npc.targetPos } : undefined,
    baseSpeed: npc.speed,
    effectiveSpeed: Number(effectiveSpeed.toFixed(2)),
    speedMin: Number((npc.speed * 0.35).toFixed(2)),
    speedMax: Number((npc.speed * 1.55).toFixed(2)),
    carriedWeight: Number(weight.toFixed(1)),
    effectiveCapacity: baseCap,
    onCart,
    energyDrainPerTick: Number(energyDrainPerTick.toFixed(4)),
    speedReasonRu: reasons.join(', '),
    threatDetected: threat > 0.45,
    rerouted: false,
    fleeing: threat > 0.62 && (npc.rzx.sharedIntent.actionKind === 'withdraw' || health < 0.55),
    cargoDropped: false,
  };
  pi.movementByNpc[npc.id] = rec;
  return rec;
}

// ============================================================================
// 8. NEED ACQUISITION STRATEGY (FREE -> BUY -> CRAFT -> STEAL -> FORCE)
// ============================================================================

export function evaluateNeedAcquisitionStrategy(
  state: WorldState,
  npc: Subject,
  resource: NeedAcquisitionDecision['resource'],
  opts: {
    freeAvailable: boolean;
    sellerAvailable: boolean;
    goldAvailable: number;
    price: number;
    canCraft: boolean;
    craftTimeTicks: number;
    ownerPresent: boolean;
    targetStrengthRatio: number; // enemy / self
    trustInSeller?: number;
  },
): NeedAcquisitionDecision {
  const pi = ensurePredictiveIntegrationState(state);
  const prev = pi.acquisitionByNpc[npc.id];
  const agg = npc.aggression ?? 0.25;
  const inh = npc.rzx?.prefrontal?.inhibition ?? 0.5;
  const hunger = clamp01(1 - npc.energy);
  const trustSeller = opts.trustInSeller ?? 0.5;

  const options: NeedAcquisitionDecision['rankedOptions'] = [
    {
      method: 'free',
      feasible: opts.freeAvailable,
      score: opts.freeAvailable ? 0.92 + hunger * 0.08 : -1,
      reasonRu: opts.freeAvailable ? 'доступно бесплатно без риска' : 'бесплатного источника нет',
    },
    {
      method: 'buy',
      feasible: opts.sellerAvailable && opts.goldAvailable >= opts.price,
      score:
        opts.sellerAvailable && opts.goldAvailable >= opts.price
          ? 0.72 + trustSeller * 0.16 - (opts.price / Math.max(1, opts.goldAvailable)) * 0.15
          : -1,
      reasonRu: !opts.sellerAvailable
        ? 'нет продавца'
        : opts.goldAvailable < opts.price
          ? 'недостаточно золота'
          : `покупка за ${opts.price}`,
    },
    {
      method: 'craft',
      feasible: opts.canCraft,
      score: opts.canCraft ? 0.62 - Math.min(0.28, opts.craftTimeTicks / 120) + (1 - trustSeller) * 0.12 : -1,
      reasonRu: opts.canCraft ? `создание (~${opts.craftTimeTicks} тиков)` : 'нет рецепта/инструмента/сырья',
    },
    {
      method: 'steal',
      feasible: true,
      score: 0.18 + hunger * 0.35 + (1 - inh) * 0.25 - (opts.ownerPresent ? 0.32 : 0) - trustSeller * 0.18,
      reasonRu: opts.ownerPresent ? 'владелец рядом — высокий риск разоблачения' : 'без присмотра — умеренный риск',
    },
    {
      method: 'force',
      feasible: opts.ownerPresent,
      score: opts.ownerPresent
        ? -0.05 + agg * 0.55 + hunger * 0.28 - opts.targetStrengthRatio * 0.35 - inh * 0.2
        : -1,
      reasonRu: opts.ownerPresent ? `силовой отбор (соотн. сил=${opts.targetStrengthRatio.toFixed(2)})` : 'нет цели для отбора',
    },
  ];

  options.sort((a, b) => b.score - a.score);
  const chosen = options.find((o) => o.feasible) ?? options[0];
  const switchedFrom = prev && prev.resource === resource && prev.chosenMethod !== chosen.method ? prev.chosenMethod : undefined;
  if (switchedFrom) pi.telemetry.acquisitionSwitches += 1;
  pi.telemetry.acquisitionChoices[chosen.method] += 1;

  const rec: NeedAcquisitionDecision = {
    npcId: npc.id,
    tick: state.tick,
    resource,
    chosenMethod: chosen.method,
    rankedOptions: options,
    switchedFrom,
    reasonRu: chosen.reasonRu,
  };
  pi.acquisitionByNpc[npc.id] = rec;
  return rec;
}

// ============================================================================
// 9. TEMPORAL OCCUPANCY QUEUE EVALUATION
// ============================================================================

export function evaluateOccupancyQueueDecision(
  state: WorldState,
  npc: Subject,
  stationId: string,
  estimatedWaitTicks: number,
  hasAlternative: boolean,
): OccupancyQueueEntry {
  const pi = ensurePredictiveIntegrationState(state);
  const needUrgency = Math.max(npc.fatigue ?? 0, clamp01(1 - npc.energy));
  const threat = npc.rzx?.limbic?.threat ?? 0;
  const maxPatienceTicks = Math.round(16 + needUrgency * 28 - threat * 22);

  let decision: OccupancyQueueEntry['decision'] = 'wait';
  let reasonRu = `ожидание ~${estimatedWaitTicks}т приемлемо`;
  if (threat > 0.55) {
    decision = 'leave_return_later';
    reasonRu = 'угроза рядом — покидаю очередь';
  } else if (hasAlternative && estimatedWaitTicks > 10) {
    decision = 'seek_alternative';
    reasonRu = `есть свободная альтернатива (ожидание ${estimatedWaitTicks}т)`;
  } else if (estimatedWaitTicks > maxPatienceTicks) {
    decision = 'leave_return_later';
    reasonRu = `ожидание ${estimatedWaitTicks}т > терпения ${maxPatienceTicks}т`;
  }

  const entry: OccupancyQueueEntry = {
    npcId: npc.id,
    stationId,
    enqueuedTick: state.tick,
    estimatedWaitTicks,
    maxPatienceTicks: Math.max(4, maxPatienceTicks),
    decision,
    reasonRu,
  };

  if (!pi.occupancyQueues[stationId]) pi.occupancyQueues[stationId] = [];
  const q = pi.occupancyQueues[stationId].filter((e) => e.npcId !== npc.id);
  if (decision === 'wait') {
    q.push(entry);
    pi.telemetry.queueWaits += 1;
  } else {
    pi.telemetry.queueLeaves += 1;
  }
  pi.occupancyQueues[stationId] = q.slice(-12);
  return entry;
}

export function releaseOccupancyQueueEntry(state: WorldState, npcId: string): void {
  const pi = ensurePredictiveIntegrationState(state);
  for (const stationId of Object.keys(pi.occupancyQueues)) {
    pi.occupancyQueues[stationId] = pi.occupancyQueues[stationId].filter((e) => e.npcId !== npcId);
  }
}

// ============================================================================
// 10. EXPEDITION RANGE RECALIBRATION HELPER
// ============================================================================

export function getCalibratedExpeditionBaseRange(state: WorldState, species: SpeciesId): number {
  const cfg = getPredictiveIntegrationConfig(state);
  if (!cfg.expeditionRangeRecalibrated) {
    const legacy: Record<SpeciesId, number> = { undead: 4600, orc: 3400, human: 2100, elf: 1050 };
    return legacy[species] ?? 2100;
  }
  const calibrated: Record<SpeciesId, number> = { undead: 1150, orc: 850, human: 540, elf: 280 };
  return calibrated[species] ?? 540;
}

// ============================================================================
// 11. OBSERVATORY LIVE SNAPSHOT (6 INSPECTORS)
// ============================================================================

export interface PredictiveIntegrationSnapshot {
  profileId: PredictiveIntegrationProfileId;
  profileLabelRu: string;
  profiles: Array<{ id: PredictiveIntegrationProfileId; labelRu: string }>;
  telemetry: PredictiveIntegrationState['telemetry'];
  motivations: PredictiveMotivationEval[];
  recentSignals: SocialPredictiveSignal[];
  perceptionSamples: Array<{ npcId: string; knownCount: number; directCount: number; memoryCount: number; avgConfidence: number }>;
  taskSamples: Array<{ npcId: string; active: string | null; suspendedCount: number; resumed: number; abandoned: number; lastReasonRu?: string }>;
  movementSamples: PredictiveMovementTelemetry[];
  acquisitionSamples: NeedAcquisitionDecision[];
  queueCounts: Array<{ stationId: string; waiting: number }>;
}

export function buildPredictiveIntegrationSnapshot(state: WorldState): PredictiveIntegrationSnapshot {
  const pi = ensurePredictiveIntegrationState(state);
  const cfg = getPredictiveIntegrationConfig(state);
  const perceptionSamples = Object.entries(pi.perceptionMemoryByNpc)
    .slice(0, 14)
    .map(([npcId, map]) => {
      const vals = Object.values(map);
      const directCount = vals.filter((v) => v.kind === 'direct_perception').length;
      const memoryCount = vals.length - directCount;
      const avgConfidence = vals.length > 0 ? vals.reduce((a, b) => a + b.confidence, 0) / vals.length : 0;
      return { npcId, knownCount: vals.length, directCount, memoryCount, avgConfidence: Number(avgConfidence.toFixed(2)) };
    });

  const taskSamples = Object.entries(pi.tasksByNpc)
    .filter(([, tc]) => tc.activeTask || tc.suspendedTasks.length > 0)
    .slice(0, 16)
    .map(([npcId, tc]) => ({
      npcId,
      active: tc.activeTask?.actionKind ?? null,
      suspendedCount: tc.suspendedTasks.length,
      resumed: tc.resumedCount,
      abandoned: tc.abandonedCount,
      lastReasonRu: tc.suspendedTasks[tc.suspendedTasks.length - 1]?.interruptReasonRu ?? tc.activeTask?.motivationRu,
    }));

  return {
    profileId: cfg.id,
    profileLabelRu: cfg.labelRu,
    profiles: Object.values(PREDICTIVE_INTEGRATION_PROFILES).map((p) => ({ id: p.id, labelRu: p.labelRu })),
    telemetry: pi.telemetry,
    motivations: pi.recentMotivations.slice(-16).reverse(),
    recentSignals: pi.signals.slice(-12).reverse(),
    perceptionSamples,
    taskSamples,
    movementSamples: Object.values(pi.movementByNpc).slice(0, 16),
    acquisitionSamples: Object.values(pi.acquisitionByNpc).slice(0, 14),
    queueCounts: Object.entries(pi.occupancyQueues)
      .filter(([, q]) => q.length > 0)
      .map(([stationId, q]) => ({ stationId, waiting: q.length })),
  };
}
