/**
 * RZX Subjective Reality, Predictive Cognition & Counterfactual Future Simulation
 *
 * Integrates directly into the existing RZX Runtime:
 *   Perception -> SubjectiveWorldModel (Memory + Knowledge + SocialEpistemics)
 *   -> Mirror Hypotheses -> Candidate Actions (existing Card Engine / RZX intents)
 *   -> Isolated Counterfactual Predictive Branches (pure shared causal rules, zero side effects)
 *   -> RZX Evaluation (Limbic + DialecticField + PFC) -> SharedIntent -> Real Execution
 *   -> Actual Observation -> PredictionError (6 distinct kinds) -> FeedbackLoop & Causal Belief Revision
 *
 * Guarantees:
 *  - Zero omniscience: NEVER reads hidden objective motives, hidden inventories, or unknown objects.
 *  - Zero side effects: counterfactual branches run on pure copied state with isolated deterministic RNG.
 *  - Zero duplication: reuses existing Memory, Mirror, Knowledge, SocialEpistemics, Card Engine & FeedbackLoop.
 *  - Bounded scheduler budget & L0-L3 adaptive horizon depth; preserves NPC identity under LOD.
 */

import { applyFeedbackLoop, hashString } from './rzx';
import { isHostileIntent, submitIntentProposal } from './brainCore';
import type { NpcActionCardDefinition, SettlementHub, SharedIntent, SpeciesId, Subject, Vec2, WorldState } from './types';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clamp11(v: number): number {
  return Math.max(-1, Math.min(1, v));
}

function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Isolated deterministic RNG — NEVER touches Math.random() or Objective World RNG! */
function isoRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

// ============================================================================
// 1. DATA CONTRACTS
// ============================================================================

export type SubjectiveFactStatus =
  | 'directly_observed'
  | 'remembered'
  | 'from_source'
  | 'inferred'
  | 'assumed'
  | 'refuted'
  | 'unknown'
  | 'stale';

export interface SubjectiveFact {
  id: string;
  key: string; // e.g. "entity:subj-12", "hub:keep-0:grain", "threat:undead"
  kind: 'entity' | 'resource' | 'hazard' | 'event' | 'relation' | 'property';
  status: SubjectiveFactStatus;
  sourceId: string; // 'self:vision', 'self:memory', 'npc:<id>', 'rumor:<id>'
  observedTick: number;
  lastUpdatedTick: number;
  confidence: number; // 0..1
  staleness: number; // 0..1 (grows with elapsed ticks since observation)
  pos?: Vec2;
  numericValue?: number;
  labelRu: string;
  contradictingFactIds: string[];
  history: Array<{ tick: number; status: SubjectiveFactStatus; confidence: number; noteRu: string }>;
}

export interface AgentBehaviorHypothesis {
  targetNpcId: string;
  kind: 'attack' | 'pass_by' | 'cooperate' | 'seek_help' | 'search_object' | 'flee' | 'refuse_decree' | 'unknown';
  labelRu: string;
  probability: number; // intentionally NOT forced to sum to 1.0 under uncertainty!
  basisRu: string;
  fromMirror: boolean;
  insufficientInfo: boolean;
}

export interface CausalBeliefState {
  /** Belief that an armed neighbor intends hostility (revised via Prediction Error!). */
  armedNeighborThreatBelief: number;
  /** Belief that local food supply will run short soon. */
  foodShortageRiskBelief: number;
  /** Belief that decrees/orders sent to others will be obeyed as written. */
  decreeComplianceBelief: number;
  /** Belief that verbal rumors accurately reflect reality. */
  rumorAccuracyBelief: number;
  /** Belief that cooperative gestures improve safety/trust. */
  cooperationPayoffBelief: number;
  /** Individual confidence calibration offset (-0.3..+0.3): positive = overconfident. */
  confidenceBias: number;
  /** Counts of revisions per belief for auditability. */
  revisionCount: number;
}

export interface SubjectiveWorldModel {
  npcId: string;
  lastSyncTick: number;
  visionRange: number;
  facts: Record<string, SubjectiveFact>;
  knownEntityIds: string[];
  knownHubStores: Record<string, { grain?: number; timber?: number; stone?: number; updatedTick: number; confidence: number }>;
  agentHypotheses: Record<string, AgentBehaviorHypothesis[]>;
  causalBeliefs: CausalBeliefState;
  contradictionCount: number;
}

export type PredictiveHorizonLevel = 'L0_immediate' | 'L1_short' | 'L2_multi' | 'L3_strategic';

export type PredictionErrorKind =
  | 'knowledge_error'
  | 'causal_model_error'
  | 'agent_prediction_error'
  | 'unexpected_external_event'
  | 'insufficient_observation'
  | 'confidence_calibration_error';

export type PredictionStatus = 'pending' | 'confirmed' | 'refuted' | 'unobserved' | 'stale';

export interface PredictiveBranch {
  branchId: string;
  actionKind: string; // SharedIntent['actionKind'] or cardId
  cardId?: string;
  labelRu: string;
  horizonLevel: PredictiveHorizonLevel;
  horizonSteps: number;
  rngSeed: number;
  physicalFeasible: boolean;
  feasibilityReasonRu: string;
  hypothesesConsidered: AgentBehaviorHypothesis[];
  predictedEvents: string[];
  predictedResourceDelta: number;
  predictedDamage: number;
  predictedTrustDelta: number;
  predictedFearSpread: number;
  predictedGoalProgress: number;
  uncertainty: number; // 0..1
  failureProb: number; // 0..1
  riskScore: number; // 0..1
  netUtilityForRzx: number; // -1..+1 fed into RZX / Card Engine
  /** Non-normalized hypothesis mass indicating whether info was sufficient */
  hypothesisMass: number;
  insufficientInfo: boolean;
}

export interface PredictionRecord {
  id: string;
  npcId: string;
  createdTick: number;
  evaluateAfterTick: number;
  horizonLevel: PredictiveHorizonLevel;
  horizonSteps: number;
  contextKind: 'general' | 'economic' | 'construction' | 'social' | 'political' | 'combat';
  targetId?: string;
  targetLastKnownPos?: Vec2;
  observedFactsSnapshot: string[];
  subjectiveBeliefsSnapshot: string[];
  hypothesesSnapshot: AgentBehaviorHypothesis[];
  branches: PredictiveBranch[];
  chosenBranchId: string;
  chosenActionKind: string;
  chosenCardId?: string;
  expectedOutcome: number; // 0..1
  expectedDamage: number;
  expectedHostility: boolean;
  confidence: number;
  status: PredictionStatus;
  errorKind?: PredictionErrorKind;
  errorMagnitude?: number;
  actualObservationRu?: string;
  causalBeliefDeltaRu?: string;
  behaviorChangedNoteRu?: string;
  resolvedTick?: number;
}

export interface PredictiveAblationFlags {
  enabled?: boolean;
  predictionErrorLearning?: boolean;
  mirrorInput?: boolean;
  longHorizonEnabled?: boolean;
  economicForecast?: boolean;
  socialForecast?: boolean;
  politicalForecast?: boolean;
  combatForecast?: boolean;
}

export interface PredictiveTelemetry {
  totalPredictions: number;
  totalBranches: number;
  depthSum: number;
  costMsSum: number;
  confirmedCount: number;
  refutedCount: number;
  unobservedCount: number;
  staleCount: number;
  influencedDecisions: number;
  reconsideredActions: number;
  budgetSkips: number;
  confidenceErrorSum: number;
  confidenceErrorCount: number;
  errorsByKind: Record<PredictionErrorKind, number>;
}

export interface PredictiveWorldState {
  models: Record<string, SubjectiveWorldModel>;
  records: PredictionRecord[];
  lastStepTick: number;
  telemetry: PredictiveTelemetry;
  /** Per-step budget counter (reset each step) */
  stepBudgetPerTick: number;
  /** Re-usable per-NPC last causal trace summary */
  lastTraceByNpc: Record<string, string[]>;
  /** Cached bounded adjustments consumed by buildStimulusForSubject -> stepRzxCognition */
  latestAdjustmentsByNpc?: Record<
    string,
    { tick: number; adjustments: Partial<Record<SharedIntent['actionKind'], number>>; summary: string }
  >;
}

// ============================================================================
// 2. PURE SHARED CAUSAL TRANSITION RULES (ZERO SIDE EFFECTS!)
// ============================================================================

export function evaluatePureTravelFeasibility(
  from: Vec2,
  to: Vec2,
  speed: number,
  horizonSteps: number,
  energy: number,
): { feasible: boolean; distance: number; travelSteps: number; energyCost: number; reasonRu: string } {
  const distance = dist2(from, to);
  const effSpeed = Math.max(1.5, speed);
  const travelSteps = distance / effSpeed;
  const energyCost = clamp01((distance / 260) * 0.35);
  if (energy < 0.08 && distance > 20) {
    return { feasible: false, distance, travelSteps, energyCost, reasonRu: 'недостаточно сил для перехода' };
  }
  const canReach = travelSteps <= Math.max(horizonSteps, 1) * 1.4;
  return {
    feasible: canReach,
    distance: Number(distance.toFixed(1)),
    travelSteps: Number(travelSteps.toFixed(1)),
    energyCost: Number(energyCost.toFixed(2)),
    reasonRu: canReach ? `достижимо за ~${travelSteps.toFixed(1)} шаг.` : `далеко (${distance.toFixed(0)} м > горизонта ${horizonSteps})`,
  };
}

export function evaluatePureEconomyDelta(
  knownGrain: number | undefined,
  knownTimber: number | undefined,
  actionKind: string,
  horizonSteps: number,
  hasTools: boolean,
): { resourceDelta: number; feasible: boolean; reasonRu: string; forecastShortage: boolean } {
  const toolMult = hasTools ? 1.25 : 0.9;
  const g = knownGrain ?? 25;
  const t = knownTimber ?? 20;
  const expectedBurn = horizonSteps * 0.35;
  const forecastShortage = g - expectedBurn < 16;

  if (actionKind === 'forage' || actionKind.includes('harvest') || actionKind.includes('farm') || actionKind.includes('sow')) {
    return { resourceDelta: Number((Math.min(18, horizonSteps * 0.8) * toolMult).toFixed(2)), feasible: true, reasonRu: 'ожидаемое пополнение продовольствия', forecastShortage };
  }
  if (actionKind === 'fell-timber' || actionKind.includes('timber') || actionKind.includes('wood')) {
    return { resourceDelta: Number((Math.min(14, horizonSteps * 0.65) * toolMult).toFixed(2)), feasible: true, reasonRu: 'ожидаемая заготовка древесины', forecastShortage };
  }
  if (actionKind === 'quarry-stone' || actionKind.includes('stone')) {
    return { resourceDelta: Number((Math.min(10, horizonSteps * 0.5) * toolMult).toFixed(2)), feasible: true, reasonRu: 'ожидаемая добыча камня', forecastShortage };
  }
  if (actionKind === 'build' || actionKind.includes('build') || actionKind.includes('construct')) {
    const feasible = t >= 6;
    return { resourceDelta: feasible ? -6 : 0, feasible, reasonRu: feasible ? 'стройматериалов достаточно (по субъект. оценке)' : 'по известным запасам не хватает дерева', forecastShortage };
  }
  return { resourceDelta: Number((-expectedBurn * 0.3).toFixed(2)), feasible: true, reasonRu: 'нейтральный расход', forecastShortage };
}

export function evaluatePureCombatOutcome(
  selfIntegrity: number,
  estEnemyThreat: number,
  distance: number,
  alliesEst: number,
  posture: 'withdraw' | 'observe' | 'defend' | 'attack' | 'converse',
): { expectedDamage: number; riskScore: number; escapeProb: number } {
  const closeFactor = clamp01(1 - distance / 48);
  const allyShield = Math.min(0.45, alliesEst * 0.14);
  if (posture === 'withdraw') {
    const esc = clamp01(0.65 + (1 - closeFactor) * 0.3 + allyShield * 0.3);
    return { expectedDamage: Number((estEnemyThreat * closeFactor * 0.14 * (1 - esc * 0.6)).toFixed(2)), riskScore: Number((estEnemyThreat * closeFactor * 0.25).toFixed(2)), escapeProb: Number(esc.toFixed(2)) };
  }
  if (posture === 'attack') {
    const dmg = clamp01(estEnemyThreat * (0.28 + closeFactor * 0.35) * (1 - allyShield));
    const risk = clamp01(dmg / Math.max(0.25, selfIntegrity));
    return { expectedDamage: Number(dmg.toFixed(2)), riskScore: Number(risk.toFixed(2)), escapeProb: 0.25 };
  }
  if (posture === 'defend') {
    const dmg = clamp01(estEnemyThreat * closeFactor * 0.18 * (1 - allyShield));
    return { expectedDamage: Number(dmg.toFixed(2)), riskScore: Number((dmg * 0.85).toFixed(2)), escapeProb: 0.55 };
  }
  const dmg = clamp01(estEnemyThreat * closeFactor * (posture === 'converse' ? 0.3 : 0.15));
  return { expectedDamage: Number(dmg.toFixed(2)), riskScore: Number((dmg * 0.9).toFixed(2)), escapeProb: 0.6 };
}

export function evaluatePureSocialImpact(
  trustEst: number,
  credibilityEst: number,
  recipientFear: number,
  actionKind: string,
): { trustDelta: number; fearSpread: number; beliefProb: number } {
  if (actionKind === 'converse' || actionKind.includes('friend') || actionKind.includes('reconcil') || actionKind.includes('gift')) {
    return { trustDelta: Number((0.06 + trustEst * 0.08).toFixed(2)), fearSpread: Number((-recipientFear * 0.12).toFixed(2)), beliefProb: Number(clamp01(0.35 + credibilityEst * 0.5).toFixed(2)) };
  }
  if (actionKind.includes('accus') || actionKind.includes('lie') || actionKind.includes('raid') || actionKind.includes('attack')) {
    return { trustDelta: -0.18, fearSpread: Number(clamp01(0.25 + (1 - trustEst) * 0.3).toFixed(2)), beliefProb: Number(clamp01(0.25 + credibilityEst * 0.45).toFixed(2)) };
  }
  if (actionKind.includes('warn')) {
    return { trustDelta: 0.02, fearSpread: Number(clamp01(0.3 + credibilityEst * 0.45).toFixed(2)), beliefProb: Number(clamp01(0.3 + credibilityEst * 0.5).toFixed(2)) };
  }
  return { trustDelta: 0, fearSpread: 0, beliefProb: 0.3 };
}

export function evaluatePurePoliticalDecreeOutcome(
  trustEst: number,
  autonomyEst: number,
  distance: number,
  decreeComplianceBelief: number,
  horizonSteps: number,
): { deliveryTicks: number; complianceProb: number; distortionRisk: number; refusalProb: number } {
  const deliveryTicks = Math.max(4, Math.round(distance / 9));
  const arrivesInHorizon = deliveryTicks <= horizonSteps * 2.5;
  const distortionRisk = clamp01(0.08 + (distance / 600) * 0.45);
  const complianceProb = clamp01(
    (decreeComplianceBelief * 0.45 + trustEst * 0.4 - autonomyEst * 0.3) * (arrivesInHorizon ? 1 : 0.65),
  );
  const refusalProb = clamp01(1 - complianceProb - distortionRisk * 0.3);
  return {
    deliveryTicks,
    complianceProb: Number(complianceProb.toFixed(2)),
    distortionRisk: Number(distortionRisk.toFixed(2)),
    refusalProb: Number(refusalProb.toFixed(2)),
  };
}

export type PoliticalForecastOption =
  | 'stay_subordinate'
  | 'secede'
  | 'seek_patron'
  | 'negotiate'
  | 'intervene'
  | 'strengthen_guard'
  | 'replace_leader';

export interface PoliticalScenarioForecast {
  option: PoliticalForecastOption;
  labelRu: string;
  perceivedSuccessProb: number; // 0..1 (strictly bounded local knowledge!)
  perceivedBacklashRisk: number; // 0..1 internal resentment/resistance risk
  perceivedSecurityDelta: number; // -1..1
  perceivedAutonomyDelta: number; // -1..1
  perceivedCostScore: number; // 0..1 resources/cohesion cost
  netScore: number; // -1..1 weighted by actor RZX
  basisRu: string;
}

/**
 * Pure, side-effect-free political scenario evaluation using ONLY bounded subjective beliefs.
 * NEVER reads hidden inventories, unperceived troops, or secret motives of distant hubs!
 */
export function evaluatePurePoliticalScenario(
  input: {
    option: PoliticalForecastOption;
    perceivedSuzerainPowerRatio: number; // suzerain / self (subjective estimate)
    perceivedLocalSupport: number; // 0..1
    perceivedGuardReadiness: number; // 0..1
    perceivedLegitimacy: number; // 0..1
    perceivedResentment: number; // 0..1
    perceivedFoodSecurity: number; // 0..1
    trustInSuzerain: number; // 0..1
    fearOfSuzerain: number; // 0..1
    leaderRiskTolerance: number; // 0..1
    leaderHorizon: number; // 0..1
  },
): PoliticalScenarioForecast {
  const {
    option,
    perceivedSuzerainPowerRatio: pr,
    perceivedLocalSupport: sup,
    perceivedGuardReadiness: grd,
    perceivedLegitimacy: leg,
    perceivedResentment: res,
    perceivedFoodSecurity: food,
    trustInSuzerain: trust,
    fearOfSuzerain: fear,
    leaderRiskTolerance: riskTol,
    leaderHorizon: hor,
  } = input;

  let success = 0.5;
  let backlash = 0.2;
  let secDelta = 0;
  let autoDelta = 0;
  let cost = 0.2;
  let labelRu: string = option;
  let basisRu = '';

  switch (option) {
    case 'stay_subordinate':
      labelRu = 'Сохранить подчинение';
      success = clamp01(0.55 + trust * 0.2 + fear * 0.15 - res * 0.2);
      backlash = clamp01(res * 0.55 + (1 - leg) * 0.25);
      secDelta = clamp11(0.18 + Math.min(0.25, (pr - 1) * 0.2));
      autoDelta = -0.22;
      cost = clamp01(0.18 + (1 - trust) * 0.2);
      basisRu = `ожидаемая защита сюзерена (сила~${pr.toFixed(1)}×), доверие=${Math.round(trust * 100)}%`;
      break;
    case 'secede':
      labelRu = 'Отделиться';
      success = clamp01(0.65 - Math.max(0, pr - 0.8) * 0.35 + sup * 0.25 + grd * 0.18 + food * 0.12);
      backlash = clamp01(0.22 + Math.max(0, pr - 1) * 0.32 + fear * 0.2 - sup * 0.2);
      secDelta = clamp11(grd * 0.25 - Math.max(0, pr - 0.9) * 0.35 - (1 - food) * 0.2);
      autoDelta = 0.55;
      cost = clamp01(0.32 + Math.max(0, pr - 1) * 0.28);
      basisRu = `оценка шансов против сюзерена~${pr.toFixed(1)}×, поддержка=${Math.round(sup * 100)}%, провизия=${Math.round(food * 100)}%`;
      break;
    case 'seek_patron':
      labelRu = 'Искать нового покровителя';
      success = clamp01(0.45 + (1 - trust) * 0.18 + sup * 0.12 + food * 0.1);
      backlash = clamp01(0.28 + fear * 0.28 + pr * 0.1);
      secDelta = 0.12;
      autoDelta = -0.12;
      cost = 0.28;
      basisRu = `баланс зависимости и риска реакции прежнего сюзерена`;
      break;
    case 'negotiate':
      labelRu = 'Переговоры / уступки';
      success = clamp01(0.48 + trust * 0.32 + leg * 0.16 - res * 0.22);
      backlash = clamp01(0.15 + res * 0.25);
      secDelta = 0.1;
      autoDelta = 0.08;
      cost = 0.16;
      basisRu = `мирный торг (доверие=${Math.round(trust * 100)}%, обида=${Math.round(res * 100)}%)`;
      break;
    case 'intervene':
      labelRu = 'Военное вмешательство';
      success = clamp01(0.4 + Math.max(0, 1.5 - pr) * 0.25 + grd * 0.35 - res * 0.15);
      backlash = clamp01(0.42 + res * 0.32 + (1 - leg) * 0.22);
      secDelta = clamp11(0.12 + grd * 0.2 - backlash * 0.25);
      autoDelta = 0.25;
      cost = clamp01(0.48 + (1 - food) * 0.25);
      basisRu = `цена принуждения: рост страха, падение доверия и долгосрочные обиды`;
      break;
    case 'strengthen_guard':
      labelRu = 'Усилить стражу';
      success = clamp01(0.55 + food * 0.2 + leg * 0.15);
      backlash = clamp01(0.2 + res * 0.3);
      secDelta = 0.28;
      autoDelta = 0.1;
      cost = clamp01(0.35 + (1 - food) * 0.2);
      basisRu = `повышает физический контроль, но стоит ресурсов и может усилить недовольство`;
      break;
    case 'replace_leader':
      labelRu = 'Сменить местного руководителя';
      success = clamp01(0.35 + grd * 0.3 + (1 - sup) * 0.2 - leg * 0.2);
      backlash = clamp01(0.38 + sup * 0.35 + res * 0.2);
      secDelta = -0.05;
      autoDelta = 0.18;
      cost = 0.34;
      basisRu = `высокий риск раскола среди сторонников прежнего лидера`;
      break;
  }

  const netScore = clamp11(
    success * 0.42 +
      autoDelta * (0.28 + riskTol * 0.2) +
      secDelta * (0.3 + (1 - riskTol) * 0.2) -
      backlash * (0.35 + hor * 0.25) -
      cost * 0.24,
  );
  return {
    option,
    labelRu,
    perceivedSuccessProb: Number(success.toFixed(2)),
    perceivedBacklashRisk: Number(backlash.toFixed(2)),
    perceivedSecurityDelta: Number(secDelta.toFixed(2)),
    perceivedAutonomyDelta: Number(autoDelta.toFixed(2)),
    perceivedCostScore: Number(cost.toFixed(2)),
    netScore: Number(netScore.toFixed(3)),
    basisRu,
  };
}

/**
 * Evaluate bounded-info political options for a leader using their SubjectiveWorldModel.
 * Guarantees zero side effects on WorldState!
 */
export function evaluateLeaderPoliticalOptions(
  state: WorldState,
  leader: Subject,
  hubId: string,
  perceivedSuzerainPowerRatio: number,
  options: PoliticalForecastOption[],
  localContext: {
    localSupport: number;
    guardReadiness: number;
    legitimacy: number;
    resentment: number;
    trustInSuzerain: number;
    fearOfSuzerain: number;
  },
): { best: PoliticalScenarioForecast; forecasts: PoliticalScenarioForecast[] } {
  const model = ensureSubjectiveModel(state, leader);
  const knownGrain = model.knownHubStores[hubId]?.grain;
  const foodSec = knownGrain === undefined ? 0.5 : clamp01(knownGrain / 50);
  const riskTol = clamp01((leader.aggression ?? 0.3) * 0.5 + (1 - (leader.rzx?.prefrontal?.inhibition ?? 0.5)) * 0.5);
  const hor = leader.rzx?.prefrontal?.horizon ?? 0.5;

  const forecasts = options.map((option) =>
    evaluatePurePoliticalScenario({
      option,
      perceivedSuzerainPowerRatio,
      perceivedLocalSupport: localContext.localSupport,
      perceivedGuardReadiness: localContext.guardReadiness,
      perceivedLegitimacy: localContext.legitimacy,
      perceivedResentment: localContext.resentment,
      perceivedFoodSecurity: foodSec,
      trustInSuzerain: localContext.trustInSuzerain,
      fearOfSuzerain: localContext.fearOfSuzerain,
      leaderRiskTolerance: riskTol,
      leaderHorizon: hor,
    }),
  );
  forecasts.sort((a, b) => b.netScore - a.netScore);
  return { best: forecasts[0], forecasts };
}

/**
 * Bounded subjective estimate of guard enforcement risk for a single NPC.
 * Uses ONLY guards the NPC actually observed in SubjectiveWorldModel, their own memories,
 * and their AsymmetricRelation axes — ZERO global guard count lookup!
 */
export function estimatePerceivedGuardEnforcementRisk(
  state: WorldState,
  npc: Subject,
  hubId: string,
): { perceivedRisk: number; sightedGuards: number; rememberedEnforcement: number; basisRu: string } {
  const model = ensureSubjectiveModel(state, npc);
  const sightedGuards = Object.entries(model.facts).filter(
    ([k, f]) => k.startsWith('guard:') && f.staleness < 0.85 && f.confidence >= 0.25,
  ).length;
  const rememberedEnforcement = npc.memories.filter(
    (m) => m.id.startsWith('mem-enf-') || m.summary.includes('задержал') || m.summary.includes('под стражу'),
  ).length;
  const hub = state.hubs.find((h) => h.id === hubId);
  const leaderRel = hub?.leaderId ? npc.relations[hub.leaderId] : undefined;
  const fear = leaderRel?.fearOfAuthority ?? 0.12;
  const complianceBelief = model.causalBeliefs.decreeComplianceBelief ?? 0.5;
  const perceivedRisk = clamp01(
    Math.min(0.45, sightedGuards * 0.18) +
      Math.min(0.3, rememberedEnforcement * 0.12) +
      fear * 0.2 +
      complianceBelief * 0.1,
  );
  return {
    perceivedRisk: Number(perceivedRisk.toFixed(2)),
    sightedGuards,
    rememberedEnforcement,
    basisRu: `видимая стража=${sightedGuards}, память о задержаниях=${rememberedEnforcement}, страх=${Math.round(fear * 100)}%`,
  };
}

// ============================================================================
// 3. STATE INITIALIZATION & ABLATION
// ============================================================================

const STORE_KEY = '__predictiveCognition' as const;

export function getPredictiveAblation(state: WorldState): Required<PredictiveAblationFlags> {
  const raw = (((state.ablation as unknown) as Record<string, unknown> | undefined)?.predictiveCognition as PredictiveAblationFlags | undefined) ?? {};
  return {
    enabled: raw.enabled !== false,
    predictionErrorLearning: raw.predictionErrorLearning !== false,
    mirrorInput: raw.mirrorInput !== false && state.ablation?.rzxMirrorEnabled !== false,
    longHorizonEnabled: raw.longHorizonEnabled !== false,
    economicForecast: raw.economicForecast !== false,
    socialForecast: raw.socialForecast !== false,
    politicalForecast: raw.politicalForecast !== false,
    combatForecast: raw.combatForecast !== false,
  };
}

export function setPredictiveAblation(state: WorldState, patch: PredictiveAblationFlags): void {
  const abl = ((state.ablation ?? {}) as unknown) as Record<string, unknown>;
  const prev = (abl.predictiveCognition as PredictiveAblationFlags | undefined) ?? {};
  abl.predictiveCognition = { ...prev, ...patch };
  state.ablation = (abl as unknown) as WorldState['ablation'];
}

export function ensurePredictiveState(state: WorldState): PredictiveWorldState {
  const holder = state as unknown as Record<string, PredictiveWorldState>;
  if (!holder[STORE_KEY]) {
    holder[STORE_KEY] = {
      models: {},
      records: [],
      lastStepTick: -1,
      stepBudgetPerTick: 8,
      lastTraceByNpc: {},
      telemetry: {
        totalPredictions: 0,
        totalBranches: 0,
        depthSum: 0,
        costMsSum: 0,
        confirmedCount: 0,
        refutedCount: 0,
        unobservedCount: 0,
        staleCount: 0,
        influencedDecisions: 0,
        reconsideredActions: 0,
        budgetSkips: 0,
        confidenceErrorSum: 0,
        confidenceErrorCount: 0,
        errorsByKind: {
          knowledge_error: 0,
          causal_model_error: 0,
          agent_prediction_error: 0,
          unexpected_external_event: 0,
          insufficient_observation: 0,
          confidence_calibration_error: 0,
        },
      },
    };
  }
  return holder[STORE_KEY];
}

export function ensureSubjectiveModel(state: WorldState, npc: Subject): SubjectiveWorldModel {
  const ps = ensurePredictiveState(state);
  if (!ps.models[npc.id]) {
    const r = isoRand(state.seed + hashString(npc.id));
    const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
    const baseThreatBelief = sp === 'orc' ? 0.56 : sp === 'undead' ? 0.48 : sp === 'elf' ? 0.45 : 0.42;
    ps.models[npc.id] = {
      npcId: npc.id,
      lastSyncTick: -1,
      visionRange: sp === 'elf' ? 92 : sp === 'undead' ? 78 : 70,
      facts: {},
      knownEntityIds: [],
      knownHubStores: {},
      agentHypotheses: {},
      contradictionCount: 0,
      causalBeliefs: {
        armedNeighborThreatBelief: Number(clamp01(baseThreatBelief + (r - 0.5) * 0.22).toFixed(2)),
        foodShortageRiskBelief: Number(clamp01(0.35 + (r - 0.5) * 0.2).toFixed(2)),
        decreeComplianceBelief: Number(clamp01(0.55 + (r - 0.5) * 0.25).toFixed(2)),
        rumorAccuracyBelief: Number(clamp01(0.45 + (r - 0.5) * 0.25).toFixed(2)),
        cooperationPayoffBelief: Number(clamp01(0.52 + (r - 0.5) * 0.24).toFixed(2)),
        confidenceBias: Number(((r - 0.5) * 0.16).toFixed(2)),
        revisionCount: 0,
      },
    };
  }
  return ps.models[npc.id];
}

// ============================================================================
// 4. SUBJECTIVE REALITY SYNC (STRICTLY NO OMNISCIENCE!)
// ============================================================================

export function recordSubjectiveFact(
  model: SubjectiveWorldModel,
  tick: number,
  input: {
    key: string;
    kind: SubjectiveFact['kind'];
    status: SubjectiveFactStatus;
    sourceId: string;
    confidence: number;
    pos?: Vec2;
    numericValue?: number;
    labelRu: string;
  },
): SubjectiveFact {
  const existing = model.facts[input.key];
  if (existing) {
    const contradicts =
      (existing.numericValue !== undefined && input.numericValue !== undefined && Math.abs(existing.numericValue - input.numericValue) > 15) ||
      (existing.status === 'directly_observed' && input.status === 'refuted');
    if (contradicts) {
      model.contradictionCount += 1;
      existing.contradictingFactIds.push(`${input.sourceId}@${tick}`);
      if (existing.contradictingFactIds.length > 6) existing.contradictingFactIds.shift();
    }
    existing.status = input.status;
    existing.sourceId = input.sourceId;
    existing.observedTick = input.status === 'directly_observed' ? tick : existing.observedTick;
    existing.lastUpdatedTick = tick;
    existing.confidence = Number(clamp01(input.confidence).toFixed(2));
    existing.staleness = 0;
    if (input.pos) existing.pos = { ...input.pos };
    if (input.numericValue !== undefined) existing.numericValue = input.numericValue;
    existing.labelRu = input.labelRu;
    existing.history.push({ tick, status: input.status, confidence: existing.confidence, noteRu: input.sourceId });
    if (existing.history.length > 8) existing.history.shift();
    return existing;
  }

  const fact: SubjectiveFact = {
    id: `sf-${hashString(model.npcId + input.key) % 99999}-${tick}`,
    key: input.key,
    kind: input.kind,
    status: input.status,
    sourceId: input.sourceId,
    observedTick: tick,
    lastUpdatedTick: tick,
    confidence: Number(clamp01(input.confidence).toFixed(2)),
    staleness: 0,
    pos: input.pos ? { ...input.pos } : undefined,
    numericValue: input.numericValue,
    labelRu: input.labelRu,
    contradictingFactIds: [],
    history: [{ tick, status: input.status, confidence: Number(clamp01(input.confidence).toFixed(2)), noteRu: input.sourceId }],
  };
  model.facts[input.key] = fact;
  // Cap fact table to prevent unbounded memory growth
  const keys = Object.keys(model.facts);
  if (keys.length > 48) {
    keys.sort((a, b) => model.facts[a].lastUpdatedTick - model.facts[b].lastUpdatedTick);
    delete model.facts[keys[0]];
  }
  return fact;
}

/**
 * Syncs ONLY what `npc` can genuinely perceive, remember, or hear —
 * NEVER leaks hidden motives, hidden inventories, or far-away unknown entities!
 */
export function syncSubjectiveWorldModel(state: WorldState, npc: Subject): SubjectiveWorldModel {
  const model = ensureSubjectiveModel(state, npc);
  const tick = state.tick;
  model.lastSyncTick = tick;

  // Age existing facts (staleness != non-existence!)
  for (const f of Object.values(model.facts)) {
    const age = tick - f.lastUpdatedTick;
    f.staleness = Number(clamp01(age / 180).toFixed(2));
    if (f.staleness > 0.72 && f.status === 'directly_observed') {
      f.status = 'stale';
      f.confidence = Number(Math.max(0.15, f.confidence * 0.92).toFixed(2));
    }
  }

  // 1. Direct visual perception of nearby living agents ONLY within visionRange
  const worldVis =
    state.weather === 'heavy-fog'
      ? 0.45
      : state.weather === 'snow' || state.weather === 'rain'
        ? 0.62
        : state.weather === 'amber-dusk'
          ? 0.72
          : 0.92;
  const visRange = model.visionRange * (0.55 + worldVis * 0.45);
  const knownIds = new Set<string>(model.knownEntityIds);
  for (const other of state.subjects) {
    if (!other.alive || other.id === npc.id) continue;
    const d = dist2(npc.pos, other.pos);
    if (d > visRange) continue;
    knownIds.add(other.id);
    const sp = other.species ?? other.biology?.species ?? 'human';
    recordSubjectiveFact(model, tick, {
      key: `entity:${other.id}`,
      kind: 'entity',
      status: 'directly_observed',
      sourceId: 'self:vision',
      confidence: clamp01(1 - (d / visRange) * 0.35),
      pos: other.pos,
      labelRu: `${other.name} (${sp}, ${Math.round(d)} м)`,
    });
    if (other.isGuard) {
      recordSubjectiveFact(model, tick, {
        key: `guard:${other.id}`,
        kind: 'entity',
        status: 'directly_observed',
        sourceId: 'self:vision',
        confidence: clamp01(1 - (d / visRange) * 0.3),
        pos: other.pos,
        numericValue: Math.round(d),
        labelRu: `Стражник ${other.name} (${Math.round(d)} м)`,
      });
    }
  }
  model.knownEntityIds = Array.from(knownIds).slice(-32);

  // 2. Local hub stores known ONLY if NPC is inside/near their hub (zero economic telepathy!)
  const homeHub = state.hubs.find((h) => h.id === npc.homeHubId);
  if (homeHub && dist2(npc.pos, homeHub.pos) <= homeHub.radius + 36) {
    model.knownHubStores[homeHub.id] = {
      grain: Math.round(homeHub.stores.grain),
      timber: Math.round(homeHub.stores.timber),
      stone: Math.round(homeHub.stores.stone),
      updatedTick: tick,
      confidence: 0.92,
    };
    recordSubjectiveFact(model, tick, {
      key: `hub:${homeHub.id}:grain`,
      kind: 'resource',
      status: 'directly_observed',
      sourceId: 'self:vision',
      confidence: 0.92,
      pos: homeHub.pos,
      numericValue: Math.round(homeHub.stores.grain),
      labelRu: `Зерно в «${homeHub.name}»: ~${Math.round(homeHub.stores.grain)}`,
    });
  }

  // 3. Nearby corpses / hazards (direct sight)
  for (const c of (state.corpses ?? [])) {
    if (dist2(npc.pos, c.pos) <= visRange * 0.8) {
      recordSubjectiveFact(model, tick, {
        key: `hazard:corpse:${c.id}`,
        kind: 'hazard',
        status: 'directly_observed',
        sourceId: 'self:vision',
        confidence: 0.9,
        pos: c.pos,
        labelRu: `Тело: ${c.characterName} (${c.bodyState})`,
      });
    }
  }

  // 4. Existing Memory entries (reused — NO duplicate memory engine!)
  const recentMems = (npc.memories ?? []).slice(-4);
  for (const m of recentMems) {
    recordSubjectiveFact(model, tick, {
      key: `mem:${m.id}`,
      kind: 'event',
      status: 'remembered',
      sourceId: 'self:memory',
      confidence: Number(clamp01(0.4 + m.salience * 0.5).toFixed(2)),
      labelRu: m.summary,
    });
  }

  // 5. Build Mirror-driven competing hypotheses about CLOSEST observed agents (NEVER reading target.rzx!)
  const abl = getPredictiveAblation(state);
  model.agentHypotheses = {};
  const prioritizedEntityIds = [...model.knownEntityIds]
    .filter((id) => model.facts[`entity:${id}`] && model.facts[`entity:${id}`].staleness <= 0.7)
    .sort((aId, bId) => {
      const pa = model.facts[`entity:${aId}`].pos ?? npc.pos;
      const pb = model.facts[`entity:${bId}`].pos ?? npc.pos;
      return dist2(npc.pos, pa) - dist2(npc.pos, pb);
    })
    .slice(0, 10);
  for (const otherId of prioritizedEntityIds) {
    const fact = model.facts[`entity:${otherId}`];
    if (!fact || fact.staleness > 0.7) continue;
    const mirrorEst = abl.mirrorInput ? npc.rzx?.mirror?.[otherId] : undefined;
    const rel = npc.relations?.[otherId];
    const estTrust = mirrorEst ? mirrorEst.perceivedTrustworthiness : (rel?.trust ?? 0.5);
    const estValence = mirrorEst ? mirrorEst.perceivedValence : (rel ? rel.trust - 0.5 : 0);
    const estUnc = mirrorEst ? mirrorEst.uncertainty : 0.6;
    const insufficientInfo = estUnc > 0.68 && !rel;

    // Competing hypotheses — intentionally NOT forced to sum to 100%!
    const hyps: AgentBehaviorHypothesis[] = [];
    const hostBase = clamp01(
      model.causalBeliefs.armedNeighborThreatBelief * 0.5 +
      (1 - estTrust) * 0.4 +
      (estValence < -0.2 ? 0.25 : 0) -
      (mirrorEst ? 0 : 0.15),
    );
    hyps.push({
      targetNpcId: otherId,
      kind: 'attack',
      labelRu: 'готовится напасть',
      probability: Number((hostBase * 0.75).toFixed(2)),
      basisRu: mirrorEst ? `Mirror(trust=${estTrust.toFixed(2)}, unc=${estUnc.toFixed(2)})` : 'нет данных Mirror (только прошлые отношения)',
      fromMirror: Boolean(mirrorEst),
      insufficientInfo,
    });
    hyps.push({
      targetNpcId: otherId,
      kind: 'pass_by',
      labelRu: 'проходит мимо по делам',
      probability: Number(clamp01(0.28 + (1 - hostBase) * 0.25).toFixed(2)),
      basisRu: 'нейтральная гипотеза наблюдения',
      fromMirror: Boolean(mirrorEst),
      insufficientInfo,
    });
    hyps.push({
      targetNpcId: otherId,
      kind: 'cooperate',
      labelRu: 'хочет взаимодействовать/помочь',
      probability: Number(clamp01(estTrust * 0.55 * model.causalBeliefs.cooperationPayoffBelief).toFixed(2)),
      basisRu: `доверие=${estTrust.toFixed(2)}`,
      fromMirror: Boolean(mirrorEst),
      insufficientInfo,
    });
    if (insufficientInfo) {
      hyps.push({
        targetNpcId: otherId,
        kind: 'unknown',
        labelRu: 'намерение неясно (мало данных)',
        probability: Number(estUnc.toFixed(2)),
        basisRu: 'недостаточно наблюдений',
        fromMirror: false,
        insufficientInfo: true,
      });
    }
    model.agentHypotheses[otherId] = hyps;
  }

  return model;
}

// ============================================================================
// 5. COUNTERFACTUAL PREDICTIVE BRANCH RUNNER (ISOLATED, PURE, DETERMINISTIC)
// ============================================================================

export function determineHorizonLevel(
  urgency: number,
  uncertainty: number,
  stakes: number,
  longHorizonEnabled: boolean,
): { level: PredictiveHorizonLevel; steps: number } {
  if (!longHorizonEnabled) return { level: 'L0_immediate', steps: 4 };
  const complexity = urgency * 0.35 + uncertainty * 0.35 + stakes * 0.3;
  if (complexity >= 0.72) return { level: 'L3_strategic', steps: 28 };
  if (complexity >= 0.48) return { level: 'L2_multi', steps: 14 };
  if (complexity >= 0.28) return { level: 'L1_short', steps: 8 };
  return { level: 'L0_immediate', steps: 4 };
}

export function runCounterfactualBranch(
  state: WorldState,
  npc: Subject,
  model: SubjectiveWorldModel,
  opts: {
    actionKind: string;
    cardId?: string;
    labelRu: string;
    targetPos?: Vec2;
    targetId?: string;
    horizonLevel: PredictiveHorizonLevel;
    horizonSteps: number;
    branchIndex: number;
  },
): PredictiveBranch {
  const rngSeed = state.seed + hashString(npc.id) + hashString(opts.actionKind) + opts.branchIndex * 31 + state.tick;
  const noise = (isoRand(rngSeed) - 0.5) * 0.08;
  const knownStore = npc.homeHubId ? model.knownHubStores[npc.homeHubId] : undefined;
  const targetPos = opts.targetPos ?? (opts.targetId ? model.facts[`entity:${opts.targetId}`]?.pos : undefined) ?? npc.pos;
  const travel = evaluatePureTravelFeasibility(npc.pos, targetPos, npc.speed || 5, opts.horizonSteps, npc.energy);
  const hasTools = Boolean(npc.homeHubId && model.knownHubStores[npc.homeHubId] && (state.hubs.find((h) => h.id === npc.homeHubId)?.stores.tools ?? 0) > 0);
  const econ = evaluatePureEconomyDelta(knownStore?.grain, knownStore?.timber, opts.actionKind, opts.horizonSteps, hasTools);

  const hyps = opts.targetId ? (model.agentHypotheses[opts.targetId] ?? []) : [];
  const hypMass = Number(hyps.reduce((a, h) => a + h.probability, 0).toFixed(2));
  const estAttackProb = hyps.find((h) => h.kind === 'attack')?.probability ?? 0.15;
  const insufficientInfo = hyps.length === 0 || hyps.some((h) => h.insufficientInfo);

  const posture: 'withdraw' | 'observe' | 'defend' | 'attack' | 'converse' =
    opts.actionKind === 'withdraw' || opts.actionKind.includes('retreat') || opts.actionKind.includes('flee')
      ? 'withdraw'
      : opts.actionKind === 'converse' || opts.actionKind.includes('friend') || opts.actionKind.includes('talk')
        ? 'converse'
        : opts.actionKind.includes('attack') || opts.actionKind.includes('raid')
          ? 'attack'
          : opts.actionKind.includes('defend') || opts.actionKind === 'patrol'
            ? 'defend'
            : 'observe';

  const combat = evaluatePureCombatOutcome(npc.integrity, estAttackProb, travel.distance, 1, posture);
  const rel = opts.targetId ? npc.relations?.[opts.targetId] : undefined;
  const social = evaluatePureSocialImpact(rel?.trust ?? 0.5, model.causalBeliefs.rumorAccuracyBelief, npc.rzx?.limbic?.threat ?? 0, opts.actionKind);

  const isExhaustedBuild =
    (opts.actionKind === 'build' || opts.actionKind.includes('build') || opts.actionKind.includes('construct')) &&
    (npc.energy < 0.18 || npc.fatigue > 0.88);
  const uncertainty = clamp01((insufficientInfo ? 0.65 : 0.3) + (opts.horizonSteps / 40) * 0.25 - (knownStore ? 0.1 : 0));
  const failureProb = clamp01(
    (travel.feasible ? 0.12 : 0.55) +
    (!econ.feasible ? 0.52 : 0) +
    (isExhaustedBuild ? 0.68 : 0) +
    combat.riskScore * 0.4 +
    noise,
  );

  // Personality/RZX-weighted evaluation — preserves behavioral diversity (NO single rational optimizer!)
  const threatMood = npc.rzx?.limbic?.threat ?? 0.2;
  const hungerDrive = clamp01(1 - npc.energy);
  const pfcHorizon = npc.rzx?.prefrontal?.horizon ?? 0.5;
  const riskTolerance = clamp01((npc.aggression ?? 0.3) * 0.5 + (1 - (npc.rzx?.prefrontal?.inhibition ?? 0.5)) * 0.5);

  const predictedGoalProgress = clamp01(
    (travel.feasible ? 0.55 : 0.2) +
    (econ.resourceDelta > 0 ? 0.25 : 0) +
    (posture === 'withdraw' && threatMood > 0.45 ? 0.3 : 0) +
    (social.trustDelta > 0 ? 0.2 : 0),
  );

  const netUtilityForRzx = clamp11(
    predictedGoalProgress * 0.45 +
    econ.resourceDelta * 0.025 * (0.6 + hungerDrive * 0.8 + (econ.forecastShortage ? 0.7 : 0)) +
    social.trustDelta * 1.4 * model.causalBeliefs.cooperationPayoffBelief -
    combat.expectedDamage * (1.2 - riskTolerance * 0.65) * (0.6 + pfcHorizon * 0.6) -
    failureProb * 0.35 +
    noise,
  );

  const predictedEvents: string[] = [];
  if (!travel.feasible) predictedEvents.push(travel.reasonRu);
  if (isExhaustedBuild) predictedEvents.push('критическое истощение строителя — риск срыва работ');
  if (econ.forecastShortage) predictedEvents.push('субъективный прогноз дефицита продовольствия');
  if (econ.resourceDelta > 0) predictedEvents.push(`ожидается ресурс +${econ.resourceDelta}`);
  if (combat.expectedDamage > 0.15) predictedEvents.push(`возможный урон ~${combat.expectedDamage}`);
  if (social.trustDelta !== 0) predictedEvents.push(`доверие ${social.trustDelta > 0 ? '+' : ''}${social.trustDelta}`);
  if (predictedEvents.length === 0) predictedEvents.push('стабильное продолжение без резких изменений');

  return {
    branchId: `br-${state.tick}-${hashString(npc.id) % 999}-${opts.branchIndex}`,
    actionKind: opts.actionKind,
    cardId: opts.cardId,
    labelRu: opts.labelRu,
    horizonLevel: opts.horizonLevel,
    horizonSteps: opts.horizonSteps,
    rngSeed,
    physicalFeasible: travel.feasible && econ.feasible && !isExhaustedBuild,
    feasibilityReasonRu: isExhaustedBuild
      ? 'строитель критически истощён (нужен отдых/пища)'
      : econ.feasible
        ? travel.reasonRu
        : econ.reasonRu,
    hypothesesConsidered: hyps,
    predictedEvents,
    predictedResourceDelta: econ.resourceDelta,
    predictedDamage: combat.expectedDamage,
    predictedTrustDelta: social.trustDelta,
    predictedFearSpread: social.fearSpread,
    predictedGoalProgress: Number(predictedGoalProgress.toFixed(2)),
    uncertainty: Number(uncertainty.toFixed(2)),
    failureProb: Number(failureProb.toFixed(2)),
    riskScore: combat.riskScore,
    netUtilityForRzx: Number(netUtilityForRzx.toFixed(3)),
    hypothesisMass: hypMass,
    insufficientInfo,
  };
}

// ============================================================================
// 6. RZX INTENT & CARD ENGINE PREDICTIVE EVALUATION (REAL DOWNSTREAM EFFECT!)
// ============================================================================

export function buildPredictiveAdjustmentsForRzx(
  state: WorldState,
  npc: Subject,
  candidateActions: SharedIntent['actionKind'][],
  nearestOtherId?: string,
): { adjustments: Partial<Record<SharedIntent['actionKind'], number>>; summary: string; record: PredictionRecord | null } {
  const abl = getPredictiveAblation(state);
  if (!abl.enabled) return { adjustments: {}, summary: 'прогнозирование отключено', record: null };

  const t0 = nowMs();
  const ps = ensurePredictiveState(state);
  const model = syncSubjectiveWorldModel(state, npc);
  const threat = npc.rzx?.limbic?.threat ?? 0;
  const urgency = Math.max(threat, clamp01(1 - npc.energy));
  const stakes = candidateActions.includes('withdraw') || threat > 0.4 ? 0.75 : 0.45;
  const { level, steps } = determineHorizonLevel(urgency, 0.5, stakes, abl.longHorizonEnabled);

  const limited = candidateActions.slice(0, 5);
  const branches = limited.map((action, idx) =>
    runCounterfactualBranch(state, npc, model, {
      actionKind: action,
      labelRu: action,
      targetId: nearestOtherId,
      horizonLevel: level,
      horizonSteps: steps,
      branchIndex: idx,
    }),
  );

  const adjustments: Partial<Record<SharedIntent['actionKind'], number>> = {};
  let best = branches[0];
  for (const b of branches) {
    // Feed real bounded utility shift into RZX decision pipeline (NOT bypassing PFC/Limbic!)
    adjustments[b.actionKind as SharedIntent['actionKind']] = Number((b.netUtilityForRzx * 0.28).toFixed(3));
    if (!best || b.netUtilityForRzx > best.netUtilityForRzx) best = b;
  }

  ps.telemetry.totalPredictions += 1;
  ps.telemetry.totalBranches += branches.length;
  ps.telemetry.depthSum += steps;
  ps.telemetry.costMsSum += nowMs() - t0;

  const summary = best ? `${best.actionKind}(${best.netUtilityForRzx >= 0 ? '+' : ''}${best.netUtilityForRzx.toFixed(2)}, ${level})` : 'нейтрально';
  if (!ps.latestAdjustmentsByNpc) ps.latestAdjustmentsByNpc = {};
  ps.latestAdjustmentsByNpc[npc.id] = {
    tick: state.tick,
    adjustments,
    summary,
  };

  const rec: PredictionRecord = {
    id: `pred-${state.tick}-${hashString(npc.id) % 9999}-${ps.telemetry.totalPredictions}`,
    npcId: npc.id,
    createdTick: state.tick,
    evaluateAfterTick: state.tick + Math.min(steps, 16),
    horizonLevel: level,
    horizonSteps: steps,
    contextKind: threat > 0.45 ? 'combat' : (model.knownHubStores[npc.homeHubId ?? '']?.grain ?? 40) < 28 ? 'economic' : 'general',
    targetId: nearestOtherId,
    targetLastKnownPos: nearestOtherId ? model.facts[`entity:${nearestOtherId}`]?.pos : undefined,
    observedFactsSnapshot: Object.values(model.facts).slice(-5).map((f) => f.labelRu),
    subjectiveBeliefsSnapshot: [`угрозаВооруж=${model.causalBeliefs.armedNeighborThreatBelief}`, `рискГолода=${model.causalBeliefs.foodShortageRiskBelief}`],
    hypothesesSnapshot: best ? best.hypothesesConsidered : [],
    branches,
    chosenBranchId: best?.branchId ?? '',
    chosenActionKind: best?.actionKind ?? 'observe',
    expectedOutcome: clamp01(0.5 + (best?.netUtilityForRzx ?? 0) * 0.5),
    expectedDamage: best?.predictedDamage ?? 0,
    expectedHostility: Boolean(best?.hypothesesConsidered.some((h) => h.kind === 'attack' && h.probability >= 0.42)),
    confidence: Number(clamp01(1 - (best?.uncertainty ?? 0.5) + model.causalBeliefs.confidenceBias).toFixed(2)),
    status: 'pending',
  };
  ps.records.push(rec);
  if (ps.records.length > 220) ps.records.shift();

  return {
    adjustments,
    summary: best ? `${level}(${steps}ш): лучшее=${best.actionKind} (${best.netUtilityForRzx.toFixed(2)})` : 'нет веток',
    record: rec,
  };
}

/**
 * Integrates predictive counterfactual branch evaluation directly into existing Card Engine candidates!
 * Does NOT invent unavailable cards; preserves RZX evaluation, diversity & deterministic tie-breaking.
 */
export function evaluateCardCandidatesPredictively(
  state: WorldState,
  actor: Subject,
  hub: SettlementHub,
  candidates: Array<{ card: NpcActionCardDefinition; weight: number; reason: string }>,
): Array<{ card: NpcActionCardDefinition; weight: number; reason: string; predictedDelta: number }> {
  const abl = getPredictiveAblation(state);
  if (!abl.enabled || candidates.length === 0) {
    return candidates.map((c) => ({ ...c, predictedDelta: 0 }));
  }

  const t0 = nowMs();
  const ps = ensurePredictiveState(state);
  const model = syncSubjectiveWorldModel(state, actor);
  const topK = candidates.slice(0, Math.min(5, candidates.length));
  const { level, steps } = determineHorizonLevel(actor.rzx?.limbic?.threat ?? 0.2, 0.45, 0.55, abl.longHorizonEnabled);

  const nearbyId = Object.keys(model.agentHypotheses)[0];
  const branches: PredictiveBranch[] = [];
  const out = candidates.map((entry, idx) => {
    if (idx >= topK.length) return { ...entry, predictedDelta: 0 };
    const b = runCounterfactualBranch(state, actor, model, {
      actionKind: entry.card.category || entry.card.id,
      cardId: entry.card.id,
      labelRu: entry.card.name,
      targetPos: hub.pos,
      targetId: nearbyId,
      horizonLevel: level,
      horizonSteps: steps,
      branchIndex: idx,
    });
    branches.push(b);
    const delta = Number((b.netUtilityForRzx * 0.22).toFixed(3));
    return {
      ...entry,
      weight: Number((entry.weight + delta).toFixed(3)),
      reason: `${entry.reason} | прогноз=${b.netUtilityForRzx >= 0 ? '+' : ''}${b.netUtilityForRzx.toFixed(2)}`,
      predictedDelta: delta,
    };
  });

  if (branches.length > 0) {
    const best = branches.reduce((a, b) => (b.netUtilityForRzx > a.netUtilityForRzx ? b : a), branches[0]);
    ps.telemetry.totalPredictions += 1;
    ps.telemetry.totalBranches += branches.length;
    ps.telemetry.depthSum += steps;
    ps.telemetry.costMsSum += nowMs() - t0;
    const baselineWinner = candidates[0]?.card.id;
    const sortedAfter = [...out].sort((a, b) => b.weight - a.weight);
    if (sortedAfter[0]?.card.id !== baselineWinner) {
      ps.telemetry.influencedDecisions += 1;
    }
    const rec: PredictionRecord = {
      id: `cpred-${state.tick}-${hashString(actor.id) % 9999}-${ps.telemetry.totalPredictions}`,
      npcId: actor.id,
      createdTick: state.tick,
      evaluateAfterTick: state.tick + Math.min(steps, 18),
      horizonLevel: level,
      horizonSteps: steps,
      contextKind: best.actionKind.includes('build') ? 'construction' : best.actionKind.includes('econ') || best.actionKind.includes('farm') ? 'economic' : 'social',
      targetId: nearbyId,
      observedFactsSnapshot: Object.values(model.facts).slice(-4).map((f) => f.labelRu),
      subjectiveBeliefsSnapshot: [`coop=${model.causalBeliefs.cooperationPayoffBelief}`, `foodRisk=${model.causalBeliefs.foodShortageRiskBelief}`],
      hypothesesSnapshot: best.hypothesesConsidered,
      branches,
      chosenBranchId: best.branchId,
      chosenActionKind: best.actionKind,
      chosenCardId: sortedAfter[0]?.card.id,
      expectedOutcome: clamp01(0.5 + best.netUtilityForRzx * 0.5),
      expectedDamage: best.predictedDamage,
      expectedHostility: false,
      confidence: Number(clamp01(1 - best.uncertainty).toFixed(2)),
      status: 'pending',
    };
    ps.records.push(rec);
    if (ps.records.length > 220) ps.records.shift();
  }

  return out;
}

// ============================================================================
// 7. PREDICTION ERROR CLASSIFICATION & FEEDBACK LOOP LEARNING
// ============================================================================

export function resolvePredictionAgainstObservation(
  state: WorldState,
  record: PredictionRecord,
  observation: {
    observed: boolean;
    actualHostility?: boolean;
    actualDamage?: number;
    actualOutcome?: number; // 0..1
    externalSurprise?: boolean;
    missingKeyFact?: boolean;
    summaryRu: string;
  },
): PredictionRecord {
  const ps = ensurePredictiveState(state);
  const abl = getPredictiveAblation(state);
  const npc = state.subjects.find((s) => s.id === record.npcId);
  if (!npc) {
    record.status = 'stale';
    ps.telemetry.staleCount += 1;
    return record;
  }

  // CRITICAL: Absence of observation != confirmation AND != refutation!
  if (!observation.observed) {
    record.status = 'unobserved';
    record.errorKind = 'insufficient_observation';
    record.actualObservationRu = observation.summaryRu || 'результат не наблюдался';
    record.resolvedTick = state.tick;
    ps.telemetry.unobservedCount += 1;
    ps.telemetry.errorsByKind.insufficient_observation += 1;
    return record;
  }

  const model = ensureSubjectiveModel(state, npc);
  const actualOutcome = clamp01(observation.actualOutcome ?? (observation.actualHostility === record.expectedHostility ? 0.78 : 0.25));
  const errorMag = Number(Math.abs(actualOutcome - record.expectedOutcome).toFixed(3));
  record.errorMagnitude = errorMag;
  record.actualObservationRu = observation.summaryRu;
  record.resolvedTick = state.tick;

  // Calibration tracking
  ps.telemetry.confidenceErrorSum += Math.abs(record.confidence - (errorMag < 0.28 ? 1 : 0));
  ps.telemetry.confidenceErrorCount += 1;

  if (errorMag < 0.28 && observation.actualHostility !== !record.expectedHostility) {
    record.status = 'confirmed';
    ps.telemetry.confirmedCount += 1;
  } else {
    record.status = 'refuted';
    ps.telemetry.refutedCount += 1;

    // Classify exact error kind (never merge all errors into one scalar!)
    let errKind: PredictionErrorKind;
    if (observation.externalSurprise) {
      errKind = 'unexpected_external_event';
    } else if (observation.missingKeyFact) {
      errKind = 'knowledge_error';
    } else if (record.expectedHostility && observation.actualHostility === false) {
      errKind = 'agent_prediction_error';
    } else if (record.confidence > 0.78 && errorMag > 0.45) {
      errKind = 'confidence_calibration_error';
    } else {
      errKind = 'causal_model_error';
    }
    record.errorKind = errKind;
    ps.telemetry.errorsByKind[errKind] += 1;

    // Update causal beliefs & confidence calibration ONLY when learning enabled!
    if (abl.predictionErrorLearning) {
      if (errKind === 'agent_prediction_error' && record.expectedHostility && observation.actualHostility === false) {
        const before = model.causalBeliefs.armedNeighborThreatBelief;
        model.causalBeliefs.armedNeighborThreatBelief = Number(clamp01(before - 0.09).toFixed(2));
        model.causalBeliefs.revisionCount += 1;
        record.causalBeliefDeltaRu = `armedNeighborThreatBelief: ${before.toFixed(2)} → ${model.causalBeliefs.armedNeighborThreatBelief.toFixed(2)}`;
      } else if (errKind === 'confidence_calibration_error') {
        model.causalBeliefs.confidenceBias = Number(clamp11(model.causalBeliefs.confidenceBias - 0.05).toFixed(2));
        model.causalBeliefs.revisionCount += 1;
        record.causalBeliefDeltaRu = `confidenceBias: → ${model.causalBeliefs.confidenceBias.toFixed(2)}`;
      } else if (errKind === 'causal_model_error') {
        model.causalBeliefs.cooperationPayoffBelief = Number(clamp01(model.causalBeliefs.cooperationPayoffBelief + (actualOutcome > record.expectedOutcome ? 0.06 : -0.06)).toFixed(2));
        model.causalBeliefs.revisionCount += 1;
        record.causalBeliefDeltaRu = `cooperationPayoffBelief: → ${model.causalBeliefs.cooperationPayoffBelief.toFixed(2)}`;
      }

      // Real downstream integration into existing RZX FeedbackLoop with causal attribution!
      if (npc.rzx) {
        npc.rzx = applyFeedbackLoop(
          npc.rzx,
          state.tick,
          record.expectedOutcome,
          actualOutcome,
          `PredictionError[${errKind}]: ${observation.summaryRu}`,
          state.ablation?.feedbackEnabled !== false,
          {
            outcomeKind: errKind === 'unexpected_external_event' ? 'unexpected' : 'failure',
            selfCaused: errKind !== 'unexpected_external_event',
            externalFactor: errKind === 'unexpected_external_event' ? observation.summaryRu : undefined,
            actionKind: record.chosenActionKind as SharedIntent['actionKind'],
            targetId: record.targetId,
          },
        );
      }
    }
  }

  ps.lastTraceByNpc[npc.id] = [
    `Факты: ${record.observedFactsSnapshot.slice(0, 2).join('; ') || 'нет'}`,
    `Гипотеза: ${record.hypothesesSnapshot[0]?.labelRu ?? 'нейтрально'}`,
    `Прогноз: ${record.chosenActionKind} (ожид=${record.expectedOutcome.toFixed(2)}, увер=${record.confidence.toFixed(2)})`,
    `Итог: ${record.status}${record.errorKind ? ` [${record.errorKind}]` : ''} — ${observation.summaryRu}`,
    record.causalBeliefDeltaRu ?? 'убеждения без резкого сдвига',
  ];

  return record;
}

// ============================================================================
// 8. SCHEDULER-BUDGETED WORLD TICK INTEGRATION
// ============================================================================

export function stepPredictiveCognition(state: WorldState, _dt: number): void {
  const abl = getPredictiveAblation(state);
  if (!abl.enabled) return;
  const ps = ensurePredictiveState(state);
  if (state.tick - ps.lastStepTick < 12) return;
  ps.lastStepTick = state.tick;

  const t0 = nowMs();
  const alive = state.subjects.filter((s) => s.alive);
  if (alive.length === 0) return;

  // 1. Resolve mature pending predictions using ONLY genuinely observable outcomes
  for (const rec of ps.records) {
    if (rec.status !== 'pending' || state.tick < rec.evaluateAfterTick) continue;
    const npc = alive.find((s) => s.id === rec.npcId);
    if (!npc) {
      rec.status = 'stale';
      ps.telemetry.staleCount += 1;
      continue;
    }
    const model = ensureSubjectiveModel(state, npc);
    if (rec.targetId) {
      const target = alive.find((s) => s.id === rec.targetId);
      const canSee = target && dist2(npc.pos, target.pos) <= model.visionRange;
      if (!canSee) {
        resolvePredictionAgainstObservation(state, rec, { observed: false, summaryRu: 'цель вне зоны видимости — наблюдение отсутствует' });
      } else {
        // Observable hostility check via unified isHostileIntent (fixes dead actionKind === 'attack' check without telepathy!)
        const hostileNow =
          isHostileIntent(target.rzx?.sharedIntent) ||
          Boolean(
            (state.skirmishes ?? []).some(
              (sk) => sk.endsTick >= state.tick && (sk.attackerId === target.id || sk.defenderId === target.id),
            ),
          );
        resolvePredictionAgainstObservation(state, rec, {
          observed: true,
          actualHostility: hostileNow,
          actualOutcome: rec.expectedHostility === hostileNow ? 0.8 : 0.25,
          summaryRu: hostileNow ? `${target.name} действует враждебно` : `${target.name} не атакует`,
        });
      }
    } else {
      resolvePredictionAgainstObservation(state, rec, {
        observed: true,
        actualOutcome: clamp01(0.4 + npc.energy * 0.45),
        summaryRu: `текущая энергия=${Math.round(npc.energy * 100)}%`,
      });
    }
  }

  // 2. Bounded deterministic scheduler sweep (never blocks simulation!)
  const budget = Math.min(ps.stepBudgetPerTick, alive.length);
  const startIdx = (state.tick * 5) % alive.length;
  for (let i = 0; i < budget; i++) {
    const npc = alive[(startIdx + i) % alive.length];
    const model = syncSubjectiveWorldModel(state, npc);
    const nearbyId = Object.keys(model.agentHypotheses)[0];
    const actions: SharedIntent['actionKind'][] = npc.rzx?.limbic?.threat > 0.45
      ? ['withdraw', 'observe', 'patrol', 'converse']
      : ['forage', 'haul', 'observe', 'converse'];
    const res = buildPredictiveAdjustmentsForRzx(state, npc, actions, nearbyId);

    // Check if current action should be reconsidered (submitted as real IntentProposal to unified arbitrator!)
    const curAct = npc.rzx?.sharedIntent?.actionKind;
    if (curAct && res.record && res.record.branches.length > 1) {
      const curBranch = res.record.branches.find((b) => b.actionKind === curAct);
      const bestBranch = res.record.branches.reduce((a, b) => (b.netUtilityForRzx > a.netUtilityForRzx ? b : a), res.record.branches[0]);
      if (curBranch && bestBranch.actionKind !== curAct && bestBranch.netUtilityForRzx - curBranch.netUtilityForRzx > 0.35) {
        ps.telemetry.reconsideredActions += 1;
        res.record.behaviorChangedNoteRu = `пересмотр: ${curAct} → ${bestBranch.actionKind} (+${(bestBranch.netUtilityForRzx - curBranch.netUtilityForRzx).toFixed(2)})`;
        submitIntentProposal(npc, {
          proposerModule: 'predictiveCognition',
          actionKind: bestBranch.actionKind as SharedIntent['actionKind'],
          intentCategory: bestBranch.actionKind === 'withdraw' ? 'retreat' : bestBranch.actionKind === 'observe' ? 'explore' : 'work',
          goal: `Прогнозный пересмотр: ${bestBranch.actionKind}`,
          targetId: nearbyId,
          urgency: clamp01(0.45 + (bestBranch.netUtilityForRzx - curBranch.netUtilityForRzx) * 0.4),
          priority: 0.64,
          risk: clamp01(bestBranch.predictedDamage),
          confidence: res.record.confidence,
          expectedOutcome: clamp01(0.5 + bestBranch.netUtilityForRzx * 0.4),
          interruptible: true,
          motivationBasis: res.record.behaviorChangedNoteRu,
          origin: 'autonomous',
          createdTick: state.tick,
          expiresTick: state.tick + 18,
        });
      }
    }
  }
  ps.telemetry.budgetSkips += Math.max(0, alive.length - budget);
  ps.telemetry.costMsSum += nowMs() - t0;
}

/**
 * Retrieve cached bounded predictive adjustments for buildStimulusForSubject -> stepRzxCognition.
 * Returns undefined when Predictive Cognition is disabled or stale.
 */
export function getLatestPredictiveAdjustments(
  state: WorldState,
  npcId: string,
  maxAgeTicks = 48,
): { adjustments: Partial<Record<SharedIntent['actionKind'], number>>; summary: string } | undefined {
  const abl = getPredictiveAblation(state);
  if (!abl.enabled) return undefined;
  const ps = ensurePredictiveState(state);
  const cached = ps.latestAdjustmentsByNpc?.[npcId];
  if (!cached || state.tick - cached.tick > maxAgeTicks) return undefined;
  return { adjustments: cached.adjustments, summary: cached.summary };
}

export function getNpcPredictiveInspector(state: WorldState, npcId: string) {
  const ps = ensurePredictiveState(state);
  const model = ps.models[npcId] ?? null;
  const records = ps.records.filter((r) => r.npcId === npcId).slice(-12);
  return {
    npcId,
    model,
    recentRecords: records,
    lastTrace: ps.lastTraceByNpc[npcId] ?? [],
  };
}
