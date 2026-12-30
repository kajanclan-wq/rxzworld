/**
 * RZX — Predictive Motivation, Task Continuity, Predictive Movement,
 * Perception Separation, Temporal Occupancy & Need Acquisition Extension.
 *
 * Strictly EXTENDS the existing RZX brain (`rzx.ts`, `predictiveCognition.ts`,
 * `world.ts`, `governance.ts`, `materialCulture.ts`, `programmableSkills.ts`).
 * Zero parallel AI engines, zero direct RZX copying between NPCs, zero
 * global omniscience, zero magic teleports.
 */

import type { SharedIntent, SpeciesId, Subject, Vec2, WorldState } from './types';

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
  sourceId: string; // 'self:vision' | 'self:hearing' | 'rumor:<speakerId>'
  observedTick: number;
  confidence: number; // decays over age
  ageTicks: number;
  revisionCount: number;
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

  // Modulate existing RZX limbic/PFC lightly without replacing RZX core!
  let pfcModulated = false;
  let resultingRzxShiftRu: string | undefined;
  if (cfg.predictiveMotivationEnabled && rzx) {
    if (direction === 'withdraw_avoid' && (rzx.prefrontal.inhibition > 0.35 || wound > 0.3 || hunger > 0.65)) {
      rzx.limbic.threat = clamp01(rzx.limbic.threat + 0.08 * confidence);
      rzx.prefrontal.inhibition = clamp01(rzx.prefrontal.inhibition + 0.06);
      pfcModulated = true;
      resultingRzxShiftRu = 'усилена осторожность PFC → отказ/уход';
    } else if (direction === 'support_stimulate') {
      rzx.limbic.opportunity = clamp01(rzx.limbic.opportunity + 0.06 * Math.abs(desirability));
      rzx.limbic.valence = clamp11(rzx.limbic.valence + 0.05);
      resultingRzxShiftRu = 'усилена готовность поддерживать/стимулировать';
    } else if (direction === 'initiate_provoke') {
      rzx.limbic.arousal = clamp01(rzx.limbic.arousal + 0.07);
      rzx.limbic.opportunity = clamp01(rzx.limbic.opportunity + 0.04);
      resultingRzxShiftRu = 'активация собственной инициативы при низкой уверенности';
    } else if (direction === 'warn_dissuade') {
      rzx.prefrontal.conflictLoad = clamp01(rzx.prefrontal.conflictLoad + 0.06);
      rzx.limbic.threat = clamp01(rzx.limbic.threat + 0.04);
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
  if (evalRec.direction === 'withdraw_avoid') return null; // silent retreat does not broadcast speech

  const pi = ensurePredictiveIntegrationState(state);
  const sig: SocialPredictiveSignal = {
    id: `psig-${state.tick}-${speaker.id}-${pi.telemetry.socialSignalsEmitted + 1}`,
    tick: state.tick,
    expiresTick: state.tick + 12,
    speakerId: speaker.id,
    speakerPos: { ...speaker.pos },
    channel,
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
 * Listeners interpret perceived signals through their OWN trust, needs,
 * aggression, inhibition & RZX state — two listeners can react oppositely!
 */
export function perceiveSocialPredictiveSignals(
  state: WorldState,
  listener: Subject,
  hearingRadius: number,
  visionRadius: number,
): Array<{ signalId: string; ownReaction: PredictiveDirection; trust: number; shiftRu: string }> {
  const cfg = getPredictiveIntegrationConfig(state);
  if (!cfg.socialPredictiveTransmission) return [];
  const pi = ensurePredictiveIntegrationState(state);
  const out: Array<{ signalId: string; ownReaction: PredictiveDirection; trust: number; shiftRu: string }> = [];

  for (const sig of pi.signals) {
    if (sig.expiresTick < state.tick || sig.speakerId === listener.id) continue;
    if (sig.perceivedByIds.includes(listener.id)) continue;
    const range = sig.channel === 'speech' ? hearingRadius : visionRadius;
    if (dist2(listener.pos, sig.speakerPos) > range) continue;

    sig.perceivedByIds.push(listener.id);
    const rel = listener.relations[sig.speakerId];
    const trust = clamp01(rel?.trust ?? 0.35);
    const wariness = clamp01(rel?.wariness ?? 0.2);

    // Individual subjective interpretation (NEVER copies speaker's RZX!)
    const trustWeight = trust * 0.7 - wariness * 0.45;
    const ownBias =
      (listener.aggression ?? 0.25) * 0.35 -
      (listener.rzx.prefrontal.inhibition ?? 0.5) * 0.3 -
      (1 - listener.energy) * 0.4;
    const perceivedDesir = clamp11(sig.expressedDesirability * trustWeight + ownBias);
    const perceivedConf = clamp01(sig.expressedConfidence * (0.45 + trust * 0.5) * 0.85);
    const ownReaction = classifyPredictiveDirection(perceivedDesir, perceivedConf);

    if (ownReaction !== sig.direction) {
      pi.telemetry.socialDivergentInterpretations += 1;
    }
    pi.telemetry.socialSignalsInterpreted += 1;

    // Apply bounded shift strictly to listener's own RZX
    if (ownReaction === 'support_stimulate') {
      listener.rzx.limbic.opportunity = clamp01(listener.rzx.limbic.opportunity + 0.05 * trust);
      listener.rzx.limbic.valence = clamp11(listener.rzx.limbic.valence + 0.04 * trust);
    } else if (ownReaction === 'withdraw_avoid') {
      listener.rzx.limbic.threat = clamp01(listener.rzx.limbic.threat + 0.07);
      listener.rzx.prefrontal.inhibition = clamp01(listener.rzx.prefrontal.inhibition + 0.05);
    } else if (ownReaction === 'warn_dissuade') {
      listener.rzx.limbic.threat = clamp01(listener.rzx.limbic.threat + 0.04);
      listener.rzx.prefrontal.conflictLoad = clamp01(listener.rzx.prefrontal.conflictLoad + 0.05);
    } else {
      listener.rzx.limbic.arousal = clamp01(listener.rzx.limbic.arousal + 0.05);
    }

    // Store heard position as rumor (NOT direct omniscient observation!)
    recordPerceivedEntity(state, listener.id, sig.speakerId, sig.speakerPos, 'memory', `rumor:${sig.speakerId}`, 0.55 + trust * 0.3);

    out.push({
      signalId: sig.id,
      ownReaction,
      trust,
      shiftRu: `доверие=${trust.toFixed(2)} → ${ownReaction}`,
    });
  }
  return out;
}

// ============================================================================
// 5. PERCEPTION SEPARATION (DIRECT / MEMORY / PREDICTED — ZERO OMNISCIENCE!)
// ============================================================================

export function recordPerceivedEntity(
  state: WorldState,
  observerId: string,
  entityId: string,
  pos: Vec2,
  kind: PerceivedEntityMemory['kind'],
  sourceId: string,
  confidence: number,
  predictedPos?: Vec2,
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
    npc.rzx.sharedIntent.actionKind = best.actionKind;
    if (best.targetPos) npc.targetPos = { ...best.targetPos };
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
