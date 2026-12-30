/**
 * RZX Universal Governance Engine — unified decree hand generation, ruler RZX
 * evolution, physical courier racing (directive vs revocation), reconstructive
 * distributed knowledge, legislative contagion, guard institution, and autonomous
 * NPC action cards.
 *
 * Uses WorldState directly as the single source of truth — zero parallel world.
 */

import {
  RESONANT_TOKEN_IDS,
  type CardSituationType,
  type CausalEvent,
  type DecreeCardDefinition,
  type DecreeCompatibility,
  type DecreeDeviationClass,
  type DecreeEffectParams,
  type DecreeKnowledge,
  type DecreeObligation,
  type DecreeRecord,
  type DecreeRevocationRecord,
  type DecreeTargetScope,
  type DecreeTransmission,
  type DelegatedActionKind,
  type GovernanceState,
  type GuardArrestRecord,
  type NpcActionCardDefinition,
  type NpcActionEvent,
  type PublicOffice,
  type ResonantTokenId,
  type RzxState,
  type SettlementHub,
  type Subject,
  type WorldState,
} from './types';
import { DECREE_CARDS, getDecreeCardById } from './decreeCards';
import { getNpcActionCardById, NPC_ACTION_CARDS, seedActionRepertoire } from './actionCards';
import { executePhysicalResourceCard } from './physicalEconomyCards';
import { executeSettlementEconomyCard } from './settlementEconomyCards';
import { executeSurvivalCard } from './survivalAndCombat';
import { executeWorldAutonomyCard } from './worldAutonomyRework';
import { boostNpcActivePhysicalTask, isPhysicalEconomyEnabled, spendPhysicalResource } from './physicalEconomy';
import { applyFeedbackLoop, createInitialRzxState, hashString, mutateRumorText } from './rzx';
import {
  applyCardPsychologicalBridge,
  computeBridgeCardNecessityDelta,
  computePeakAwareTokenScore,
  getActiveCoEvolutionProfile,
} from './rzxCoEvolution';
import { evaluateCardCandidatesPredictively } from './predictiveCognition';
import {
  advanceCorpseConversion,
  isActionCardAvailableForSubject,
  restoreFallenUndead,
} from './multifaction';
import {
  attemptReanimation,
  computeDynamicCardResonanceMultiplier,
  ensureFactionEcologyState,
  performCorpseAction,
  proposeBattleChallenge,
  recordCardSelectionAudit,
  respondToBattleChallenge,
  resolveSettlementCaptureOrDestroy,
} from './factionEcology';
import {
  checkBoosterCardRequirements,
  executeBoosterCardAction,
  huntPreyHerd,
} from './worldEntities';
import {
  applyLeaderPolicyDecreeEffect,
  canAttemptUndeadControl,
  computeFactionLeaderCardBoost,
  computeSpeciesHostilityCardBoost,
  executeSpeciesHostilityAction,
} from './speciesHostility';
import {
  enqueueRzxEvent,
  ensureFrequencyLabState,
  ensureSubjectCardScheduler,
  evaluateCardSchedulerReadiness,
  markCardSelected,
  nowMs,
} from './frequencyLab';
import {
  emitSocialClaim,
  evaluateClaimThroughSocialBuffer,
  registerFearImprint,
} from './socialEpistemicsJustice';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function dist2(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function formatTimeLabel(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function pushGovCausal(
  state: WorldState,
  kind: CausalEvent['kind'],
  summary: string,
  location: { x: number; z: number },
  actorIds: string[] = [],
  mechanism = 'RZX карточная система указов',
): void {
  state.causalLog.push({
    id: `cev-gov-${state.nextId++}`,
    tick: state.tick,
    day: state.day,
    timeLabel: formatTimeLabel(state.hourOfDay),
    kind,
    actorIds,
    location: { x: location.x, z: location.z },
    causeIds: [],
    objectiveSummary: summary,
    perceivedSummary: summary,
    mechanism,
  });
  if (state.causalLog.length > 260) {
    state.causalLog.splice(0, state.causalLog.length - 260);
  }
}

function isHubLeader(state: WorldState, subject: Subject): boolean {
  return state.hubs.some((h) => h.leaderId === subject.id);
}

function getCastleHub(state: WorldState): SettlementHub | undefined {
  return state.hubs.find((h) => h.kind === 'keep') ?? state.hubs[0];
}

function raiseHubFriction(state: WorldState, hubId: string, delta: number): void {
  for (const rel of Object.values(state.hubRelations ?? {})) {
    if (rel.hubA === hubId || rel.hubB === hubId) {
      rel.friction = clamp01(rel.friction + delta);
      rel.lastUpdatedTick = state.tick;
    }
  }
}

function getHubUnrestEstimate(state: WorldState, hubId: string): number {
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hubId);
  if (residents.length === 0) return 0.15;
  const avgThreat = residents.reduce((a, s) => a + s.rzx.limbic.threat, 0) / residents.length;
  const avgDisob = residents.reduce((a, s) => a + (s.disobedienceScore ?? 0), 0) / residents.length;
  return clamp01(avgThreat * 0.55 + avgDisob * 0.45);
}

export function createInitialGovernanceState(seed: number): GovernanceState {
  const playerRzx = createInitialRzxState(seed + 997, 'pragmatic');
  playerRzx.prefrontal.focus = 0.62;
  playerRzx.prefrontal.horizon = 0.58;
  playerRzx.limbic.valence = 0.12;
  return {
    playerRzx,
    playerDecreeHistory: [],
    playerRejectedCardIds: {},
    decrees: [],
    revocations: [],
    transmissions: [],
    obligations: [],
    arrests: [],
    npcActionLog: [],
    nextDecreeNumber: 1,
    totalViolations: 0,
    totalArrests: 0,
    totalNpcActions: 0,
    playerDecreesIssued: 0,
    npcDecreesIssued: 0,
    lastNpcDecreeTick: 0,
    lastGuardTick: 0,
    lastActionCardTick: 0,
    lastHandCardIds: [],
    rerollCooldownTick: 0,
    totalBribes: 0,
    couriersLostCount: 0,
    learnedActionCardsCount: 0,
    comboActionCount: 0,
    cascadeRevocationsCount: 0,
    informalChallengesCount: 0,
    lastRumorPropTick: 0,
    lastInfluenceCheckTick: 0,
  };
}

/**
 * Designate real guard NPCs in each settlement and initialize every resident's
 * subjective decreeKnowledge & autonomous action-card repertoire.
 */
export function seedInitialGuardsAndKnowledge(state: WorldState): void {
  for (const hub of state.hubs) {
    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    const guardQuota = hub.kind === 'keep' ? 3 : hub.kind === 'rival-keep' ? 2 : 1;
    let assigned = residents.filter((s) => s.isGuard).length;

    for (const s of residents) {
      if (!s.decreeKnowledge) s.decreeKnowledge = {};
      if (!s.actionCooldowns) s.actionCooldowns = {};
      if (typeof s.disobedienceScore !== 'number') s.disobedienceScore = 0;
      if (!s.actionCardRepertoire || s.actionCardRepertoire.length === 0) {
        s.actionCardRepertoire = seedActionRepertoire(
          s.id,
          s.observedTendency || s.silhouette,
          state.seed,
          s.species ?? 'human',
        );
      }

      if (assigned < guardQuota && !s.isGuard && !isHubLeader(state, s)) {
        if (s.silhouette === 'guard' || s.observedTendency.includes('охран')) {
          s.isGuard = true;
          assigned++;
        }
      }
    }

    if (assigned < guardQuota) {
      for (const s of residents) {
        if (assigned >= guardQuota) break;
        if (!s.isGuard && !isHubLeader(state, s)) {
          s.isGuard = true;
          assigned++;
        }
      }
    }
  }
}

export interface ActiveDecreeModifiers {
  grainMult: number;
  timberMult: number;
  stoneMult: number;
  laborDrag: number;
  roadLoadDelta: number;
  tradeFriction: number;
  courierSpeedMult: number;
  guardStrictness: number;
  taxGrainPerTick: number;
  rumorRateDelta: number;
  trustDriftDelta: number;
  bansRainShelter: boolean;
  requiresWitness: boolean;
  freezesHarvest: boolean;
  restrictsFoodAccess: boolean;
  activeDecreeIds: string[];
}

export function getActiveDecreeModifiersForHub(state: WorldState, hubId: string): ActiveDecreeModifiers {
  const mods: ActiveDecreeModifiers = {
    grainMult: 1,
    timberMult: 1,
    stoneMult: 1,
    laborDrag: 0,
    roadLoadDelta: 0,
    tradeFriction: 0,
    courierSpeedMult: 1,
    guardStrictness: 0,
    taxGrainPerTick: 0,
    rumorRateDelta: 0,
    trustDriftDelta: 0,
    bansRainShelter: false,
    requiresWitness: false,
    freezesHarvest: false,
    restrictsFoodAccess: false,
    activeDecreeIds: [],
  };

  if (state.ablation.decreeSystemEnabled === false) return mods;

  for (const dec of state.governance.decrees) {
    if (dec.revokedHubIds.includes(hubId)) continue;
    if (dec.status === 'revoked' || dec.status === 'expired' || dec.status === 'superseded') continue;
    if (!dec.enforcedHubIds.includes(hubId)) continue;

    mods.activeDecreeIds.push(dec.id);
    const p: DecreeEffectParams = dec.effectParams;
    if (p.grainRateDelta) mods.grainMult += p.grainRateDelta;
    if (p.timberRateDelta) mods.timberMult += p.timberRateDelta;
    if (p.stoneRateDelta) mods.stoneMult += p.stoneRateDelta;
    if (p.laborDrag) mods.laborDrag += p.laborDrag;
    if (p.roadLoadDelta) mods.roadLoadDelta += p.roadLoadDelta;
    if (p.tradeFrictionDelta) mods.tradeFriction += p.tradeFrictionDelta;
    if (p.courierSpeedMult) mods.courierSpeedMult *= p.courierSpeedMult;
    if (p.guardStrictnessDelta) mods.guardStrictness += p.guardStrictnessDelta;
    if (p.taxGrainPerTick) mods.taxGrainPerTick += p.taxGrainPerTick;
    if (p.rumorRateDelta) mods.rumorRateDelta += p.rumorRateDelta;
    if (p.trustDriftDelta) mods.trustDriftDelta += p.trustDriftDelta;
    if (p.bansRainShelter) mods.bansRainShelter = true;
    if (p.requiresWitness) mods.requiresWitness = true;
    if (p.freezesHarvest) mods.freezesHarvest = true;
    if (p.restrictsFoodAccess) mods.restrictsFoodAccess = true;
  }

  mods.grainMult = Math.max(0.25, Math.min(1.4, mods.grainMult));
  mods.timberMult = Math.max(0.3, Math.min(1.4, mods.timberMult));
  mods.stoneMult = Math.max(0.3, Math.min(1.4, mods.stoneMult));
  mods.laborDrag = Math.max(0, Math.min(0.65, mods.laborDrag));
  mods.courierSpeedMult = Math.max(0.35, Math.min(1.5, mods.courierSpeedMult));
  mods.guardStrictness = Math.max(-0.2, Math.min(0.95, mods.guardStrictness));
  return mods;
}

function getRulerRzx(state: WorldState, issuerId: string): RzxState {
  if (issuerId === 'player') return state.governance.playerRzx;
  const sub = state.subjects.find((s) => s.id === issuerId && s.alive);
  return sub ? sub.rzx : state.governance.playerRzx;
}

function getIssuerFactionId(state: WorldState, issuerId: string): string {
  if (issuerId === 'player') {
    return getCastleHub(state)?.factionId ?? 'faction-player';
  }
  const sub = state.subjects.find((s) => s.id === issuerId);
  return sub?.factionId ?? 'faction-player';
}

function getIssuerHomeHubId(state: WorldState, issuerId: string): string {
  if (issuerId === 'player') {
    return getCastleHub(state)?.id ?? 'keep';
  }
  const sub = state.subjects.find((s) => s.id === issuerId);
  return sub?.homeHubId ?? (getCastleHub(state)?.id ?? 'keep');
}

function resolveTargetHubs(
  state: WorldState,
  issuerId: string,
  scope: DecreeTargetScope,
  targetHubId?: string,
): SettlementHub[] {
  const factionId = getIssuerFactionId(state, issuerId);
  const homeId = getIssuerHomeHubId(state, issuerId);

  switch (scope) {
    case 'castle': {
      const keep = getCastleHub(state);
      return keep ? [keep] : state.hubs.slice(0, 1);
    }
    case 'own-hub': {
      if (targetHubId) {
        const h = state.hubs.find((x) => x.id === targetHubId);
        if (h) return [h];
      }
      const own = state.hubs.find((h) => h.id === homeId) ?? state.hubs.find((h) => h.factionId === factionId);
      return own ? [own] : [];
    }
    case 'foreign-hub': {
      if (targetHubId) {
        const h = state.hubs.find((x) => x.id === targetHubId);
        if (h) return [h];
      }
      const foreign = state.hubs.find((h) => h.factionId !== factionId);
      return foreign ? [foreign] : [];
    }
    case 'military': {
      const mil = state.hubs.filter(
        (h) => h.factionId === factionId && (h.kind === 'keep' || h.kind === 'rival-keep' || h.kind === 'outpost' || h.kind === 'crossing'),
      );
      return mil.length > 0 ? mil : state.hubs.filter((h) => h.factionId === factionId);
    }
    case 'vassals': {
      const vassals = state.hubs.filter((h) => h.factionId === factionId && h.id !== homeId);
      return vassals.length > 0 ? vassals : state.hubs.filter((h) => h.id !== homeId).slice(0, 2);
    }
    case 'realm':
    default: {
      const ownAll = state.hubs.filter((h) => h.factionId === factionId);
      return ownAll.length > 0 ? ownAll : state.hubs;
    }
  }
}

/**
 * Multidimensional compatibility between a decree card, a ruler's RZX profile,
 * target hub state, world context, and decree history.
 * Zero fixed absurd/rational quota: hand composition emerges naturally.
 */
export function scoreDecreeCompatibility(
  card: DecreeCardDefinition,
  rulerRzx: RzxState,
  targetScope: DecreeTargetScope,
  targetHubId: string | undefined,
  state: WorldState,
  issuerId: string,
): DecreeCompatibility {
  const reasons: string[] = [];

  if (state.ablation.decreeRzxEnabled === false) {
    const h = detRand(hashString(card.id) + state.tick * 0.13 + hashString(issuerId));
    return {
      cardId: card.id,
      rulerResonance: 0.5,
      targetResonance: 0.5,
      contextResonance: 0.5,
      historicalResonance: 0.5,
      capabilityFit: 0.5,
      contradictionPressure: 0,
      noveltyPressure: 0.5,
      effectiveRarity: card.rzxProfile.rarity,
      finalScore: Number((0.2 + h * 0.6).toFixed(4)),
      topTokenMatches: RESONANT_TOKEN_IDS.slice(0, 2),
      reasons: ['Абляция RZX указов: равномерный отбор'],
    };
  }

  let tokenDot = 0;
  let tokenMag = 0;
  const tokenContribs: Array<{ id: ResonantTokenId; score: number }> = [];
  for (const tok of RESONANT_TOKEN_IDS) {
    const rVal = clamp01(rulerRzx.tokens[tok].activation + Math.max(0, rulerRzx.tokens[tok].bias) * 0.5);
    const cVal = card.rzxProfile.tokenAffinity[tok];
    const prod = rVal * cVal;
    tokenDot += prod;
    tokenMag += cVal;
    tokenContribs.push({ id: tok, score: prod });
  }
  tokenContribs.sort((a, b) => b.score - a.score);
  const topTokenMatches = tokenContribs.slice(0, 2).map((x) => x.id);

  const modeScore = card.rzxProfile.modeAffinity[rulerRzx.mode] ?? 0.35;
  const opScore =
    rulerRzx.activeOperators.length > 0
      ? rulerRzx.activeOperators.reduce((acc, op) => acc + (card.rzxProfile.operatorAffinity[op] ?? 0.3), 0) /
        rulerRzx.activeOperators.length
      : 0.35;

  const absurdityAffinity =
    (rulerRzx.mode === 'translogical' || rulerRzx.limbic.threat > 0.55 || rulerRzx.prefrontal.conflictLoad > 0.45 ? 0.55 : 0.25) -
    Math.abs(card.rzxProfile.absurdity - (rulerRzx.mode === 'translogical' ? 0.78 : rulerRzx.prefrontal.focus * 0.35)) * 0.45;

  const rulerResonance = clamp01(
    (tokenDot / Math.max(0.5, tokenMag)) * 0.52 + modeScore * 0.24 + opScore * 0.14 + clamp01(absurdityAffinity) * 0.1,
  );
  if (rulerResonance > 0.58) reasons.push('сильный резонанс с RZX правителя');

  const targetHubs = resolveTargetHubs(state, issuerId, targetScope, targetHubId);
  const primaryHub = targetHubs[0];
  let targetResonance = 0.4;
  if (primaryHub) {
    const lowGrain = primaryHub.stores.grain < 40;
    const highUnrest = getHubUnrestEstimate(state, primaryHub.id) > 0.35;
    if (lowGrain && (card.category === 'agriculture' || card.category === 'food' || card.category === 'taxation')) {
      targetResonance += 0.32;
      reasons.push('острый голодный запрос узла');
    }
    if (highUnrest && (card.category === 'guard' || card.category === 'social' || card.category === 'military')) {
      targetResonance += 0.28;
      reasons.push('напряжённость и тревога жителей');
    }
    if (primaryHub.factionId !== getIssuerFactionId(state, issuerId) && (card.category === 'diplomacy' || card.category === 'military' || card.category === 'trade')) {
      targetResonance += 0.28;
      reasons.push('внешний узел — запрос дипломатии/торга');
    }
    if (primaryHub.kind === 'keep' && (card.category === 'roads' || card.category === 'household' || card.category === 'diplomacy')) {
      targetResonance += 0.14;
    }
  }
  targetResonance = clamp01(targetResonance);

  let contextResonance = card.targetTypes.includes(targetScope) ? 0.58 : 0.26;
  if (state.weather === 'rain' && (card.effectParams.bansRainShelter || card.category === 'roads' || card.category === 'household')) {
    contextResonance += 0.34;
    reasons.push('дождь обостряет тему указа');
  }
  if (state.skirmishes.length > 0 && (card.category === 'military' || card.category === 'food' || card.category === 'guard')) {
    contextResonance += 0.24;
    reasons.push('в долине идёт вооружённый конфликт');
  }
  const activeCouriers = state.governance.transmissions.filter((t) => t.status === 'in_transit' || t.status === 'delayed').length;
  if (activeCouriers > 2 && card.category === 'roads') {
    contextResonance += 0.2;
    reasons.push('плотный поток гонцов по трактам');
  }
  if (state.governance.totalViolations > 4 && card.category === 'guard') {
    contextResonance += 0.22;
    reasons.push('накоплены нарушения указов');
  }
  contextResonance = clamp01(contextResonance);

  let historicalResonance = 0.45;
  if (state.ablation.decreeHistoryFeedbackEnabled !== false && issuerId === 'player') {
    const recentSameCard = state.governance.playerDecreeHistory.filter((h) => h.cardId === card.id).length;
    const recentSameCat = state.governance.playerDecreeHistory.filter((h) => getDecreeCardById(h.cardId)?.category === card.category).length;
    const rejectedCount = state.governance.playerRejectedCardIds[card.id] ?? 0;
    historicalResonance += Math.min(0.28, recentSameCat * 0.08);
    historicalResonance -= Math.min(0.32, recentSameCard * 0.16);
    historicalResonance -= Math.min(0.28, rejectedCount * 0.09);
    if (rejectedCount > 0) reasons.push('ранее отвергнуто правителем');
  }
  historicalResonance = clamp01(historicalResonance);

  const guardsAlive = state.subjects.filter((s) => s.alive && s.isGuard).length;
  let capabilityFit = 0.62;
  if (card.category === 'guard' && guardsAlive === 0) capabilityFit -= 0.35;
  if (card.category === 'roads' && state.roads.length === 0) capabilityFit -= 0.25;
  if (card.rzxProfile.enforcementComplexity > 0.7 && guardsAlive < 3) capabilityFit -= 0.18;
  capabilityFit = clamp01(capabilityFit);

  let contradictionPressure = 0;
  for (const dec of state.governance.decrees) {
    if (dec.status === 'revoked' || dec.status === 'expired') continue;
    if (dec.category === card.category && dec.cardId !== card.id) {
      contradictionPressure += 0.24;
    }
    if (card.effectParams.bansRainShelter && dec.effectParams.bansRainShelter) {
      contradictionPressure -= 0.5;
    }
  }
  contradictionPressure = clamp01(contradictionPressure);
  if (contradictionPressure > 0.3) reasons.push('трение с действующими указами');

  const seenRecently = state.governance.lastHandCardIds.includes(card.id) ? 0.3 : 0;
  const noveltyPressure = clamp01(0.68 - seenRecently + (card.rzxProfile.rarity > 0.65 && rulerRzx.mode === 'quantum-resonance' ? 0.2 : 0));
  const rarityPenalty = card.rzxProfile.rarity * (rulerRzx.mode === 'translogical' || rulerRzx.mode === 'quantum-resonance' ? 0.14 : 0.28);

  // Shared faction-leader card rebalancing (identical algorithm for player & NPC leaders!)
  const facBoost = computeFactionLeaderCardBoost(card, state, issuerId, primaryHub);
  if (facBoost.reason && facBoost.boost > 0.05) {
    reasons.push(facBoost.reason);
  }

  const jitter = (detRand(hashString(card.id) + state.tick * 0.37 + hashString(issuerId) * 0.7 + state.seed * 0.19) - 0.5) * 0.18;
  const finalScore = clamp01(
    rulerResonance * 0.27 +
      targetResonance * 0.21 +
      contextResonance * 0.18 +
      historicalResonance * 0.11 +
      capabilityFit * 0.08 +
      contradictionPressure * 0.07 +
      noveltyPressure * 0.08 -
      rarityPenalty +
      facBoost.boost +
      jitter,
  );

  return {
    cardId: card.id,
    rulerResonance: Number(rulerResonance.toFixed(3)),
    targetResonance: Number(targetResonance.toFixed(3)),
    contextResonance: Number(contextResonance.toFixed(3)),
    historicalResonance: Number(historicalResonance.toFixed(3)),
    capabilityFit: Number(capabilityFit.toFixed(3)),
    contradictionPressure: Number(contradictionPressure.toFixed(3)),
    noveltyPressure: Number(noveltyPressure.toFixed(3)),
    effectiveRarity: Number(Math.max(0.05, card.rzxProfile.rarity - contextResonance * 0.18).toFixed(3)),
    finalScore: Number(finalScore.toFixed(4)),
    topTokenMatches,
    reasons: reasons.length > 0 ? reasons.slice(0, 3) : ['умеренный резонанс среды'],
  };
}

/**
 * Draw 5 dynamic decree cards via multidimensional RZX scoring.
 * Never enforces a fixed absurd/rational quota.
 */
export function drawDecreeHand(
  state: WorldState,
  issuerId: string,
  scope: DecreeTargetScope,
  targetHubId?: string,
  forceRefresh = false,
): DecreeCompatibility[] {
  if (
    issuerId === 'player' &&
    !forceRefresh &&
    state.governance.cachedHand &&
    state.governance.cachedHand.scope === scope &&
    state.governance.cachedHand.targetHubId === targetHubId &&
    state.tick - state.governance.cachedHand.tick < 40
  ) {
    return state.governance.cachedHand.items;
  }

  const rulerRzx = getRulerRzx(state, issuerId);
  const scored = DECREE_CARDS.map((card) =>
    scoreDecreeCompatibility(card, rulerRzx, scope, targetHubId, state, issuerId),
  ).sort((a, b) => b.finalScore - a.finalScore);

  const hand: DecreeCompatibility[] = [];
  const catCounts: Record<string, number> = {};
  const usedIds = new Set<string>();

  for (const item of scored) {
    if (hand.length >= 5) break;
    const def = getDecreeCardById(item.cardId);
    if (!def || usedIds.has(def.id)) continue;
    const count = catCounts[def.category] ?? 0;
    if (count >= 2 && scored.length > 10) continue;
    hand.push(item);
    usedIds.add(def.id);
    catCounts[def.category] = count + 1;
  }

  if (issuerId === 'player') {
    state.governance.lastHandCardIds = hand.map((h) => h.cardId);
    state.governance.cachedHand = {
      scope,
      targetHubId,
      tick: state.tick,
      items: hand,
    };
  }

  return hand;
}

export function recordDecreeCardRejection(state: WorldState, handCardIds: string[], chosenCardId: string): void {
  if (state.ablation.decreeHistoryFeedbackEnabled === false) return;
  for (const cid of handCardIds) {
    if (cid === chosenCardId) continue;
    state.governance.playerRejectedCardIds[cid] = (state.governance.playerRejectedCardIds[cid] ?? 0) + 1;
    const def = getDecreeCardById(cid);
    if (def) {
      for (const tok of RESONANT_TOKEN_IDS) {
        const cur = state.governance.playerRzx.tokens[tok];
        cur.bias = Math.max(-0.5, cur.bias - def.rzxProfile.tokenAffinity[tok] * 0.012);
      }
    }
  }
}

export const HAND_RECONSIDER_COOLDOWN = 18;

/**
 * Costly, cooldown-gated hand reconsideration replacing infinite free rerolls.
 * Logs skipped cards, adds cognitive conflict load to ruler RZX, and clears hand cache.
 */
export function reconsiderDecreeHand(
  state: WorldState,
  handCardIds: string[],
  scope: DecreeTargetScope,
  targetHubId?: string,
): { allowed: boolean; waitTicks: number; items: DecreeCompatibility[] } {
  const readyAt = state.governance.rerollCooldownTick ?? 0;
  if (state.tick < readyAt) {
    return {
      allowed: false,
      waitTicks: readyAt - state.tick,
      items: drawDecreeHand(state, 'player', scope, targetHubId, false),
    };
  }

  recordDecreeCardRejection(state, handCardIds, '__reconsider__');
  if (state.ablation.decreeHistoryFeedbackEnabled !== false) {
    state.governance.playerRzx.prefrontal.conflictLoad = clamp01(
      state.governance.playerRzx.prefrontal.conflictLoad + 0.08,
    );
    state.governance.playerRzx.limbic.arousal = clamp01(
      state.governance.playerRzx.limbic.arousal + 0.05,
    );
  }
  state.governance.rerollCooldownTick = state.tick + HAND_RECONSIDER_COOLDOWN;
  state.governance.cachedHand = undefined;

  const castle = getCastleHub(state);
  pushGovCausal(
    state,
    'mandate',
    `Правитель отложил выбор и велел пересмотреть совет (перерыв ${HAND_RECONSIDER_COOLDOWN} т., выросла когнитивная нагрузка).`,
    castle?.pos ?? { x: 0, z: 0 },
    [],
    'Пересмотр совета указов (не бесплатный reroll)',
  );

  const items = drawDecreeHand(state, 'player', scope, targetHubId, true);
  return { allowed: true, waitTicks: HAND_RECONSIDER_COOLDOWN, items };
}

function evolveRulerRzxFromCard(rzx: RzxState, card: DecreeCardDefinition, tick: number): void {
  for (const tok of RESONANT_TOKEN_IDS) {
    const t = rzx.tokens[tok];
    const affinity = card.rzxProfile.tokenAffinity[tok];
    t.activation = clamp01(t.activation * 0.8 + affinity * 0.2);
    t.bias = Math.max(-0.5, Math.min(0.5, t.bias + (affinity - 0.45) * 0.06));
  }
  if (card.rzxProfile.absurdity > 0.68) {
    rzx.mode = 'translogical';
  } else if (card.category === 'diplomacy' || card.category === 'social') {
    rzx.mode = 'polyphonic-state';
  } else if (card.category === 'guard' || card.category === 'food') {
    rzx.mode = 'entangled-silence';
  }
  const updated = applyFeedbackLoop(rzx, tick, 0.55, 0.62 - card.rzxProfile.socialDisruption * 0.16, `Издан указ «${card.title}»`, true);
  Object.assign(rzx, updated);
}

function estimateRoadWearBetween(state: WorldState, fromHubId: string, toHubId: string): number {
  const road = state.roads.find(
    (r) => (r.fromHubId === fromHubId && r.toHubId === toHubId) || (r.fromHubId === toHubId && r.toHubId === fromHubId),
  );
  return road ? road.wear : 0.45;
}

function computeCourierSpeed(state: WorldState, fromHubId: string, toHubId: string, urgency: number): number {
  const fromHub = state.hubs.find((h) => h.id === fromHubId);
  const toHub = state.hubs.find((h) => h.id === toHubId);
  const dist = fromHub && toHub ? dist2(fromHub.pos, toHub.pos) : 60;
  const relayBoost = dist > 250 ? Math.min(10, 1 + dist / 300) : 1.0;
  const wear = estimateRoadWearBetween(state, fromHubId, toHubId);
  const weatherFactor = state.weather === 'rain' ? 0.72 : state.weather === 'heavy-fog' ? 0.8 : state.weather === 'snow' ? 0.64 : 1.0;
  const floodFactor = 1 - Math.min(0.32, state.riverFloodLevel * 0.4);
  const modFactor = getActiveDecreeModifiersForHub(state, fromHubId).courierSpeedMult;
  const urgencyBoost = 1 + urgency * 0.9;
  return Math.max(2.2, 6.2 * relayBoost * (1 - wear * 0.45) * weatherFactor * floodFactor * modFactor * urgencyBoost);
}

function pickAvailableCourier(state: WorldState, fromHubId: string): Subject | undefined {
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === fromHubId && !s.detainedUntilTick);
  return (
    residents.find((s) => s.silhouette === 'courier' || s.silhouette === 'scout') ??
    residents.find((s) => !isHubLeader(state, s) && !s.isGuard && !s.pilotingTransportId) ??
    residents[0]
  );
}

function recordDirectKnowledge(
  target: Record<string, DecreeKnowledge>,
  decree: DecreeRecord,
  believedStatus: DecreeKnowledge['believedStatus'],
  sourceId: string,
  sourceType: DecreeKnowledge['sourceType'],
  tick: number,
  confidence: number,
  comprehension: number,
  distortionNote?: string,
  relatedRevocationId?: string,
): void {
  const prev = target[decree.id];
  const history = prev ? [...prev.distortionHistory.slice(-4)] : [];
  if (distortionNote) history.push(distortionNote);
  target[decree.id] = {
    decreeId: decree.id,
    rememberedNumber: decree.number,
    rememberedTitle: decree.title,
    rememberedContent: distortionNote ? `${decree.formalText} [${distortionNote}]` : decree.formalText,
    believedStatus,
    sourceId,
    sourceType,
    confidence: clamp01(confidence),
    comprehension: clamp01(comprehension),
    receivedTick: prev?.receivedTick ?? tick,
    lastReinforcedTick: tick,
    memoryIntegrity: clamp01(prev ? Math.max(prev.memoryIntegrity, confidence * 0.9) : confidence),
    distortionHistory: history,
    relatedRevocationId: relatedRevocationId ?? prev?.relatedRevocationId,
  };
}

/**
 * Issue a real decree (from player or autonomous NPC leader).
 * Spawns physical courier transmissions to every target hub.
 */
export function issueDecree(
  state: WorldState,
  cardId: string,
  issuerId: string,
  scope: DecreeTargetScope,
  targetHubId?: string,
  parentDecreeId?: string,
): DecreeRecord | null {
  if (state.ablation.decreeSystemEnabled === false) return null;
  const card = getDecreeCardById(cardId);
  if (!card) return null;

  const issuerFactionId = getIssuerFactionId(state, issuerId);
  const homeHubId = getIssuerHomeHubId(state, issuerId);
  const targets = resolveTargetHubs(state, issuerId, scope, targetHubId);
  const parent = parentDecreeId ? state.governance.decrees.find((d) => d.id === parentDecreeId) : undefined;
  const number = state.governance.nextDecreeNumber++;

  const decree: DecreeRecord = {
    id: `dec-${number}-${state.nextId++}`,
    number,
    cardId: card.id,
    title: parent ? `${card.title} (местн.)` : card.title,
    category: card.category,
    messageKind: card.messageKind,
    durationKind: card.durationKind,
    formalText: card.formalText,
    issuerId,
    issuerFactionId,
    targetScope: scope,
    targetHubId,
    parentDecreeId: parent?.id,
    rootDecreeId: parent ? parent.rootDecreeId : `root-${number}`,
    status: 'in_transit',
    createdTick: state.tick,
    expiresTick: card.durationKind === 'temporary' ? state.tick + 240 : card.durationKind === 'one-off' ? state.tick + 90 : undefined,
    effectParams: { ...card.effectParams },
    distortionSeverity: 0,
    enforcedHubIds: [],
    revokedHubIds: [],
    obligationsCount: 0,
    violationsCount: 0,
    evasionsCount: 0,
    enforcementsCount: 0,
    derivedDecreeIds: [],
  };

  if (parent) {
    parent.derivedDecreeIds.push(decree.id);
  }

  state.governance.decrees.push(decree);
  if (state.governance.decrees.length > 90) {
    state.governance.decrees.splice(0, state.governance.decrees.length - 90);
  }

  if (issuerId === 'player') {
    state.governance.playerDecreesIssued++;
    state.governance.playerDecreeHistory.push({
      cardId: card.id,
      tick: state.tick,
      targetScope: scope,
      outcome: 'issued',
    });
    if (state.ablation.decreeHistoryFeedbackEnabled !== false) {
      evolveRulerRzxFromCard(state.governance.playerRzx, card, state.tick);
    }
    state.governance.cachedHand = undefined;
  } else {
    state.governance.npcDecreesIssued++;
    const leader = state.subjects.find((s) => s.id === issuerId);
    if (leader) {
      if (!leader.decreeKnowledge) leader.decreeKnowledge = {};
      recordDirectKnowledge(leader.decreeKnowledge, decree, 'active', issuerId, 'document', state.tick, 0.98, 0.95);
      if (state.ablation.decreeHistoryFeedbackEnabled !== false) {
        evolveRulerRzxFromCard(leader.rzx, card, state.tick);
      }
    }
  }

  const homeHub = state.hubs.find((h) => h.id === homeHubId);
  if (card.leaderCode && targets[0]) {
    applyLeaderPolicyDecreeEffect(state, card, targets[0], issuerId);
  }
  for (const hub of targets) {
    if (hub.id === homeHubId) {
      decree.enforcedHubIds.push(hub.id);
      if (decree.status === 'in_transit') decree.status = 'locally_known';
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
      for (const s of residents) {
        interpretDecreeForSubject(state, decree, s, 'document', false, 0);
      }
      if (decree.enforcedHubIds.length > 0 && targets.length === 1) {
        decree.status = 'actively_enforced';
      }
      continue;
    }

    const fromPos = homeHub?.pos ?? { x: 0, z: 0 };
    const distance = Math.max(18, dist2(fromPos, hub.pos));
    const speed = computeCourierSpeed(state, homeHubId, hub.id, 0.2);
    const etaTicks = Math.max(3, Math.round(distance / speed));
    const courier = pickAvailableCourier(state, homeHubId);

    const tx: DecreeTransmission = {
      id: `dtx-${state.nextId++}`,
      kind: 'directive',
      decreeId: decree.id,
      claimedNumber: decree.number,
      title: decree.title,
      payloadText: decree.formalText,
      issuerId,
      courierId: courier?.id,
      fromHubId: homeHubId,
      toHubId: hub.id,
      pos: { x: fromPos.x, z: fromPos.z },
      speed,
      progress: 0,
      startedTick: state.tick,
      etaTicks,
      status: 'in_transit',
      distortionLevel: 0,
    };
    state.governance.transmissions.push(tx);
  }

  pushGovCausal(
    state,
    'mandate',
    `${issuerId === 'player' ? 'Правитель' : 'Местный лидер'} издал указ №${decree.number} «${decree.title}» (охват: ${scope}, гонцов: ${targets.filter((t) => t.id !== homeHubId).length}).`,
    homeHub?.pos ?? { x: 0, z: 0 },
    issuerId === 'player' ? [] : [issuerId],
  );

  return decree;
}

/**
 * Retrieve ONLY the decrees believed/remembered by the player or a given NPC.
 * Used by the universal «ОТМЕНИТЬ УКАЗ» card so hidden/unknown decrees cannot leak.
 */
export function getKnownDecreesForSubject(state: WorldState, subjectIdOrPlayer: string): DecreeKnowledge[] {
  if (subjectIdOrPlayer === 'player') {
    const out: DecreeKnowledge[] = [];
    for (const dec of state.governance.decrees) {
      if (dec.issuerId === 'player') {
        const revoked = dec.status === 'revoked' || Boolean(dec.revocationId);
        out.push({
          decreeId: dec.id,
          rememberedNumber: dec.number,
          rememberedTitle: dec.title,
          rememberedContent: dec.formalText,
          believedStatus: dec.status === 'contested' ? 'contested' : revoked ? 'revoked' : 'active',
          sourceId: 'player',
          sourceType: 'document',
          confidence: 0.96,
          comprehension: 0.94,
          receivedTick: dec.createdTick,
          lastReinforcedTick: dec.createdTick,
          memoryIntegrity: 0.96,
          distortionHistory: dec.distortionNote ? [dec.distortionNote] : [],
          relatedRevocationId: dec.revocationId,
        });
      }
    }
    const castle = getCastleHub(state);
    if (castle) {
      const seen = new Set(out.map((x) => x.decreeId));
      const castleResidents = state.subjects.filter((s) => s.alive && s.homeHubId === castle.id && s.decreeKnowledge);
      for (const s of castleResidents) {
        for (const k of Object.values(s.decreeKnowledge ?? {})) {
          if (!seen.has(k.decreeId)) {
            seen.add(k.decreeId);
            out.push({ ...k });
          }
        }
      }
    }
    return out.sort((a, b) => b.rememberedNumber - a.rememberedNumber);
  }

  const sub = state.subjects.find((s) => s.id === subjectIdOrPlayer);
  if (!sub || !sub.decreeKnowledge) return [];
  return Object.values(sub.decreeKnowledge).sort((a, b) => b.rememberedNumber - a.rememberedNumber);
}

/**
 * Always-available universal revocation action («ОТМЕНИТЬ УКАЗ»).
 * Dispatches fast urgent revocation couriers that can race & overtake the original
 * directive courier in transit! Never auto-deletes derived local decrees.
 */
export function issueDecreeRevocation(
  state: WorldState,
  targetDecreeId: string,
  issuerId: string,
  reason = 'Пересмотр королевской воли',
  claimedNumber?: number,
): DecreeRevocationRecord | null {
  const decree = state.governance.decrees.find((d) => d.id === targetDecreeId);
  if (!decree) return null;

  const homeHubId = getIssuerHomeHubId(state, issuerId);
  const homeHub = state.hubs.find((h) => h.id === homeHubId);
  const numberClaim = claimedNumber ?? decree.number;
  const misidentified = numberClaim !== decree.number;

  const rev: DecreeRevocationRecord = {
    id: `rev-${state.nextId++}`,
    targetDecreeId: decree.id,
    claimedNumber: numberClaim,
    issuerId,
    reason,
    createdTick: state.tick,
    targetScope: decree.targetScope,
    targetHubId: decree.targetHubId,
    urgency: 0.9,
    misidentified,
  };
  state.governance.revocations.push(rev);
  decree.revocationId = rev.id;
  decree.status = 'revocation_in_transit';

  const targets = resolveTargetHubs(state, issuerId, decree.targetScope, decree.targetHubId);
  let couriersSent = 0;

  for (const hub of targets) {
    if (hub.id === homeHubId) {
      if (!decree.revokedHubIds.includes(hub.id)) decree.revokedHubIds.push(hub.id);
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
      for (const s of residents) {
        interpretDecreeForSubject(state, decree, s, 'document', true, 0, rev.id);
      }
      continue;
    }

    const fromPos = homeHub?.pos ?? { x: 0, z: 0 };
    const distance = Math.max(18, dist2(fromPos, hub.pos));
    const speed = computeCourierSpeed(state, homeHubId, hub.id, 0.92);
    const etaTicks = Math.max(2, Math.round(distance / speed));
    const courier = pickAvailableCourier(state, homeHubId);

    const tx: DecreeTransmission = {
      id: `rtx-${state.nextId++}`,
      kind: 'revocation',
      decreeId: decree.id,
      revocationId: rev.id,
      claimedNumber: numberClaim,
      title: `Отмена указа №${numberClaim}`,
      payloadText: `Немедленная отмена указа №${numberClaim} «${decree.title}». Причина: ${reason}.`,
      issuerId,
      courierId: courier?.id,
      fromHubId: homeHubId,
      toHubId: hub.id,
      pos: { x: fromPos.x, z: fromPos.z },
      speed,
      progress: 0,
      startedTick: state.tick,
      etaTicks,
      status: 'in_transit',
      distortionLevel: 0,
    };
    state.governance.transmissions.push(tx);
    couriersSent++;
  }

  if (couriersSent === 0) {
    decree.status = 'revoked';
  }

  pushGovCausal(
    state,
    'mandate',
    `Отправлена отмена указа №${decree.number} «${decree.title}»${misidentified ? ' (расхождение номера!)' : ''} — срочных гонцов: ${couriersSent}. Дочерние местные указы сохраняются до реакции наместников.`,
    homeHub?.pos ?? { x: 0, z: 0 },
    issuerId === 'player' ? [] : [issuerId],
  );

  return rev;
}

/**
 * Spawn a new linked revision decree (clarify / suspend / reaffirm / amend)
 * without mutating or erasing the original decree record.
 */
export function issueDecreeRevision(
  state: WorldState,
  targetDecreeId: string,
  issuerId: string,
  revisionKind: 'clarify' | 'suspend' | 'reaffirm' | 'amend',
  note?: string,
): DecreeRecord | null {
  if (state.ablation.decreeSystemEnabled === false) return null;
  const orig = state.governance.decrees.find((d) => d.id === targetDecreeId);
  if (!orig) return null;

  const homeHubId = getIssuerHomeHubId(state, issuerId);
  const homeHub = state.hubs.find((h) => h.id === homeHubId);
  const number = state.governance.nextDecreeNumber++;

  const prefix =
    revisionKind === 'clarify'
      ? 'Разъяснение'
      : revisionKind === 'suspend'
        ? 'Приостановка'
        : revisionKind === 'reaffirm'
          ? 'Подтверждение'
          : 'Новая редакция';

  const effectParams: DecreeEffectParams =
    revisionKind === 'suspend'
      ? {
          grainRateDelta: -(orig.effectParams.grainRateDelta ?? 0) * 0.75,
          timberRateDelta: -(orig.effectParams.timberRateDelta ?? 0) * 0.75,
          laborDrag: -(orig.effectParams.laborDrag ?? 0) * 0.65,
          guardStrictnessDelta: -0.15,
          bansRainShelter: false,
          freezesHarvest: false,
          restrictsFoodAccess: false,
        }
      : revisionKind === 'reaffirm'
        ? {
            ...orig.effectParams,
            guardStrictnessDelta: Math.min(0.45, (orig.effectParams.guardStrictnessDelta ?? 0) + 0.12),
            trustDriftDelta: (orig.effectParams.trustDriftDelta ?? 0) - 0.02,
          }
        : {
            ...orig.effectParams,
            rumorRateDelta: (orig.effectParams.rumorRateDelta ?? 0) - 0.04,
            laborDrag: Math.max(0, (orig.effectParams.laborDrag ?? 0) * 0.85),
          };

  const revDecree: DecreeRecord = {
    id: `dec-${number}-${state.nextId++}`,
    number,
    cardId: orig.cardId,
    title: `${prefix}: ${orig.title}`,
    category: orig.category,
    messageKind: revisionKind === 'reaffirm' ? 'directive' : 'proclamation',
    durationKind: revisionKind === 'suspend' ? 'temporary' : orig.durationKind,
    formalText: note
      ? `${prefix} к указу №${orig.number} «${orig.title}»: ${note}`
      : `${prefix} к указу №${orig.number} «${orig.title}». Прежняя редакция остаётся в архиве.`,
    issuerId,
    issuerFactionId: getIssuerFactionId(state, issuerId),
    targetScope: orig.targetScope,
    targetHubId: orig.targetHubId,
    parentDecreeId: orig.id,
    rootDecreeId: orig.rootDecreeId,
    revisionOfId: orig.id,
    revisionKind,
    status: 'in_transit',
    createdTick: state.tick,
    expiresTick: revisionKind === 'suspend' ? state.tick + 120 : orig.expiresTick,
    effectParams,
    distortionSeverity: 0,
    enforcedHubIds: [],
    revokedHubIds: [],
    obligationsCount: 0,
    violationsCount: 0,
    evasionsCount: 0,
    enforcementsCount: 0,
    derivedDecreeIds: [],
  };

  orig.derivedDecreeIds.push(revDecree.id);
  if (revisionKind === 'amend') {
    orig.status = 'superseded';
  }

  state.governance.decrees.push(revDecree);
  if (state.governance.decrees.length > 90) {
    state.governance.decrees.splice(0, state.governance.decrees.length - 90);
  }
  if (issuerId === 'player') state.governance.playerDecreesIssued++;
  else state.governance.npcDecreesIssued++;

  const targets = resolveTargetHubs(state, issuerId, orig.targetScope, orig.targetHubId);
  for (const hub of targets) {
    if (hub.id === homeHubId) {
      revDecree.enforcedHubIds.push(hub.id);
      if (revisionKind === 'suspend' && !orig.revokedHubIds.includes(hub.id)) {
        orig.revokedHubIds.push(hub.id);
      }
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
      for (const s of residents) {
        interpretDecreeForSubject(state, revDecree, s, 'document', false, 0);
        if (revisionKind === 'clarify' && s.decreeKnowledge?.[orig.id]) {
          s.decreeKnowledge[orig.id].comprehension = clamp01(s.decreeKnowledge[orig.id].comprehension + 0.18);
          s.decreeKnowledge[orig.id].confidence = clamp01(s.decreeKnowledge[orig.id].confidence + 0.14);
        }
      }
      continue;
    }

    const fromPos = homeHub?.pos ?? { x: 0, z: 0 };
    const distance = Math.max(18, dist2(fromPos, hub.pos));
    const speed = computeCourierSpeed(state, homeHubId, hub.id, revisionKind === 'suspend' ? 0.72 : 0.4);
    const courier = pickAvailableCourier(state, homeHubId);

    state.governance.transmissions.push({
      id: `ctx-${state.nextId++}`,
      kind: 'clarification',
      decreeId: revDecree.id,
      claimedNumber: revDecree.number,
      title: revDecree.title,
      payloadText: revDecree.formalText,
      issuerId,
      courierId: courier?.id,
      fromHubId: homeHubId,
      toHubId: hub.id,
      pos: { x: fromPos.x, z: fromPos.z },
      speed,
      progress: 0,
      startedTick: state.tick,
      etaTicks: Math.max(2, Math.round(distance / speed)),
      status: 'in_transit',
      distortionLevel: 0,
    });
  }

  pushGovCausal(
    state,
    'mandate',
    `Издано ${prefix.toLowerCase()} №${revDecree.number} к указу №${orig.number} «${orig.title}» — разослано курьерам.`,
    homeHub?.pos ?? { x: 0, z: 0 },
    issuerId === 'player' ? [] : [issuerId],
    'Версионирование указов (связанная редакция)',
  );

  return revDecree;
}

export interface DecreeKnowledgeStats {
  activeCount: number;
  revokedCount: number;
  contestedCount: number;
  unknownCount: number;
  totalLiving: number;
  contradictionIndex: number; // 0..1
  byHub: Array<{ hubId: string; name: string; active: number; revoked: number; contested: number; unknown: number }>;
}

/**
 * Aggregate strictly from living residents' subjective DecreeKnowledge.
 * Zero global flag shortcuts.
 */
export function computeDecreeKnowledgeStats(state: WorldState, decreeId: string): DecreeKnowledgeStats {
  let activeCount = 0;
  let revokedCount = 0;
  let contestedCount = 0;
  let unknownCount = 0;
  const byHub: DecreeKnowledgeStats['byHub'] = [];

  for (const hub of state.hubs) {
    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    let hA = 0;
    let hR = 0;
    let hC = 0;
    let hU = 0;
    for (const s of residents) {
      const k = s.decreeKnowledge?.[decreeId];
      if (!k) hU++;
      else if (k.believedStatus === 'active') hA++;
      else if (k.believedStatus === 'revoked') hR++;
      else if (k.believedStatus === 'contested') hC++;
      else hU++;
    }
    activeCount += hA;
    revokedCount += hR;
    contestedCount += hC;
    unknownCount += hU;
    if (hA + hR + hC > 0) {
      byHub.push({ hubId: hub.id, name: hub.name, active: hA, revoked: hR, contested: hC, unknown: hU });
    }
  }

  const informed = activeCount + revokedCount + contestedCount;
  const overlap = informed > 0 ? Math.min(activeCount, revokedCount) * 2 / informed : 0;
  const contestedShare = informed > 0 ? contestedCount / informed : 0;
  const contradictionIndex = clamp01(overlap * 0.65 + contestedShare * 0.85);
  return {
    activeCount,
    revokedCount,
    contestedCount,
    unknownCount,
    totalLiving: activeCount + revokedCount + contestedCount + unknownCount,
    contradictionIndex: Number(contradictionIndex.toFixed(3)),
    byHub,
  };
}

function classifyDeviation(
  subject: Subject,
  decree: DecreeRecord,
  comprehension: number,
  trust: number,
  distortion: number,
): { deviationClass: DecreeDeviationClass; reactionLabel: string } {
  const disobedience = subject.disobedienceScore ?? 0;
  if (decree.effectParams.bansRainShelter && subject.warmth < 0.55) {
    return trust < 0.42
      ? { deviationClass: 'resist', reactionLabel: 'открытый отказ (холод и риск болезни)' }
      : { deviationClass: 'conflict', reactionLabel: 'конфликт норм и выживания' };
  }
  if (distortion > 0.42 || comprehension < 0.36) {
    return {
      deviationClass: 'unintentional',
      reactionLabel: distortion > 0.5 ? 'путаница номера и текста' : 'непонимание смысла грамоты',
    };
  }
  if (subject.rzx.limbic.threat > 0.58 && (decree.effectParams.freezesHarvest || decree.effectParams.restrictsFoodAccess)) {
    return disobedience > 0.3
      ? { deviationClass: 'collective', reactionLabel: 'коллективное уклонение из-за голода' }
      : { deviationClass: 'resist', reactionLabel: 'молчаливое неподчинение (нужда семьи)' };
  }
  if (subject.rzx.mode === 'translogical') {
    return {
      deviationClass: 'reinterpret',
      reactionLabel: subject.rzx.limbic.arousal > 0.55 ? 'ужесточение с новыми процедурами' : 'локальное переосмысление правила',
    };
  }
  if (subject.rzx.tokens['ανασταλτικη-συνενοηση'].activation > 0.62 && trust < 0.55) {
    return {
      deviationClass: 'formal',
      reactionLabel: subject.rzx.prefrontal.focus > 0.55 ? 'буквоедство через лазейки' : 'формальная отписка на бумаге',
    };
  }
  if (subject.rzx.prefrontal.focus < 0.42 && trust < 0.5) {
    return {
      deviationClass: 'selective',
      reactionLabel: 'избирательное исполнение для своих',
    };
  }
  if (subject.energy < 0.42 && (decree.effectParams.taxGrainPerTick ?? 0) > 0.1) {
    return {
      deviationClass: 'self-interest',
      reactionLabel: 'использование указа в личной выгоде',
    };
  }
  if (trust < 0.34) {
    return disobedience > 0.45
      ? { deviationClass: 'resist', reactionLabel: 'считает указ незаконным' }
      : { deviationClass: 'resist', reactionLabel: 'затягивание и тихий саботаж' };
  }
  if (subject.rzx.limbic.threat > 0.5) {
    return { deviationClass: 'direct', reactionLabel: 'исполнение из страха перед стражей' };
  }
  if (trust > 0.72) {
    return {
      deviationClass: 'direct',
      reactionLabel: subject.rzx.limbic.arousal > 0.6 ? 'чрезмерно ретивое исполнение' : 'добровольное исполнение',
    };
  }
  return { deviationClass: 'direct', reactionLabel: 'исполнение по привычке' };
}

/**
 * Multi-axis RZX interpretation of an incoming decree or revocation for one subject.
 * Explicitly supports revocation arriving BEFORE the original directive!
 */
export function interpretDecreeForSubject(
  state: WorldState,
  decree: DecreeRecord,
  subject: Subject,
  sourceType: DecreeKnowledge['sourceType'],
  isRevocation = false,
  transmissionDistortion = 0,
  revocationId?: string,
): DecreeObligation {
  if (!subject.decreeKnowledge) subject.decreeKnowledge = {};
  const existing = subject.decreeKnowledge[decree.id];
  const distortionEnabled = state.ablation.decreeDistortionEnabled !== false;
  const effectiveDistortion = distortionEnabled ? clamp01(transmissionDistortion) : 0;

  const comprehension = clamp01(
    subject.rzx.leftChannel.semanticCoherence * 0.5 +
      subject.rzx.prefrontal.focus * 0.35 -
      effectiveDistortion * 0.55,
  );
  const trust = clamp01(0.5 + subject.rzx.limbic.valence * 0.3 - (subject.disobedienceScore ?? 0) * 0.4);
  const baseConfidence = sourceType === 'document' ? 0.92 : sourceType === 'courier' ? 0.78 : sourceType === 'witness' ? 0.65 : 0.44;
  const confidence = clamp01(baseConfidence - effectiveDistortion * 0.42);

  if (isRevocation) {
    const note = !existing
      ? `Отмена пришла раньше самого указа №${decree.number}`
      : effectiveDistortion > 0.3
        ? 'Формулировка отмены дошла с искажением'
        : undefined;
    recordDirectKnowledge(
      subject.decreeKnowledge,
      decree,
      'revoked',
      decree.issuerId,
      sourceType,
      state.tick,
      confidence,
      comprehension,
      note,
      revocationId,
    );

    const ob: DecreeObligation = {
      id: `dob-${state.nextId++}`,
      decreeId: decree.id,
      subjectId: subject.id,
      hubId: subject.homeHubId,
      label: `Снятие нормы «${decree.title}»`,
      createdTick: state.tick,
      dueTick: state.tick + 12,
      status: 'revoked',
      deviationClass: 'direct',
      reactionLabel: 'принята отмена',
      reason: note ?? 'Отмена подтверждена',
    };
    state.governance.obligations.push(ob);
    return ob;
  }

  // Original directive arriving AFTER a prior revocation creates CONTESTED knowledge!
  if (existing && existing.believedStatus === 'revoked') {
    const contestedNote = `Спорный указ №${decree.number}: грамота получена после более ранней отмены`;
    recordDirectKnowledge(
      subject.decreeKnowledge,
      decree,
      'contested',
      decree.issuerId,
      sourceType,
      state.tick,
      confidence * 0.68,
      comprehension * 0.7,
      contestedNote,
      existing.relatedRevocationId,
    );
    decree.status = 'contested';
    const ob: DecreeObligation = {
      id: `dob-${state.nextId++}`,
      decreeId: decree.id,
      subjectId: subject.id,
      hubId: subject.homeHubId,
      label: `Спорная норма «${decree.title}»`,
      createdTick: state.tick,
      dueTick: state.tick + 30,
      status: 'evaded',
      deviationClass: 'conflict',
      reactionLabel: 'спорный статус (отмена опередила указ)',
      reason: contestedNote,
    };
    state.governance.obligations.push(ob);
    return ob;
  }

  const { deviationClass, reactionLabel } = classifyDeviation(subject, decree, comprehension, trust, effectiveDistortion);
  const note =
    effectiveDistortion > 0.25
      ? mutateRumorText(decree.title, Math.ceil(effectiveDistortion * 4), hashString(subject.id) + state.tick).text
      : undefined;

  recordDirectKnowledge(
    subject.decreeKnowledge,
    decree,
    'active',
    decree.issuerId,
    sourceType,
    state.tick,
    confidence,
    comprehension,
    note,
  );

  const obStatus: DecreeObligation['status'] =
    deviationClass === 'direct'
      ? 'fulfilled'
      : deviationClass === 'formal' || deviationClass === 'selective' || deviationClass === 'reinterpret'
        ? 'partial'
        : deviationClass === 'resist' || deviationClass === 'collective'
          ? 'refused'
          : 'pending';

  if (obStatus === 'fulfilled') decree.enforcementsCount++;
  else if (obStatus === 'refused') {
    decree.evasionsCount++;
    subject.disobedienceScore = clamp01((subject.disobedienceScore ?? 0) + 0.08);
  }

  decree.obligationsCount++;
  const ob: DecreeObligation = {
    id: `dob-${state.nextId++}`,
    decreeId: decree.id,
    subjectId: subject.id,
    hubId: subject.homeHubId,
    label: decree.title,
    createdTick: state.tick,
    dueTick: state.tick + 40,
    status: obStatus,
    deviationClass,
    reactionLabel,
    reason: note ?? `RZX-режим ${subject.rzx.mode}, доверие ${Math.round(trust * 100)}%`,
  };
  state.governance.obligations.push(ob);
  if (state.governance.obligations.length > 320) {
    state.governance.obligations.splice(0, state.governance.obligations.length - 320);
  }
  return ob;
}

/**
 * Legislative Contagion: a subordinate leader receiving a decree may enact a
 * derived local decree (stricter, witness-gated, or softened) inside the SAME
 * faction without automatically splitting the state!
 */
export function maybeCreateDerivedLocalDecree(
  state: WorldState,
  leader: Subject,
  parentDecree: DecreeRecord,
  hub: SettlementHub,
): DecreeRecord | null {
  if (parentDecree.parentDecreeId) return null;
  if (parentDecree.derivedDecreeIds.length >= 2) return null;
  if (leader.homeHubId !== hub.id) return null;

  const candidatePool = DECREE_CARDS.filter(
    (c) =>
      c.id !== parentDecree.cardId &&
      (c.category === parentDecree.category || c.category === 'guard' || c.category === 'social'),
  );
  if (candidatePool.length === 0) return null;
  const pickIdx = Math.floor(detRand(hashString(leader.id) + state.tick + hashString(parentDecree.id)) * candidatePool.length);
  const card = candidatePool[pickIdx];

  const derived = issueDecree(state, card.id, leader.id, 'own-hub', hub.id, parentDecree.id);
  if (derived) {
    pushGovCausal(
      state,
      'mandate',
      `Законодательное заражение: ${leader.name} в «${hub.name}» издал дочерний указ №${derived.number} на основе №${parentDecree.number} внутри той же фракции.`,
      hub.pos,
      [leader.id],
      'Локальное нормотворчество (производный указ)',
    );
  }
  return derived;
}

// ============================================================================
// AUTHORITY DELEGATION, DISTINCT LOYALTY AXES & LOCALIZED SOCIAL REACTION
// (Reuses existing state.publicOffices, Subject.relations & socialEpistemicsJustice)
// ============================================================================

export interface SettlementAuthoritySnapshot {
  hubId: string;
  formalLeaderId?: string;
  leaderAlive: boolean;
  leaderDetained: boolean;
  activeDelegationsCount: number;
  trustedDeputiesCount: number;
  totalGuardsCount: number;
  availableGuardsCount: number; // alive, free, healthy, within hub patrol radius
  busyOrDistantGuardsCount: number;
  armedGuardsCount: number;
  avgGuardLoyalty: number;
  communicationReach: number; // 0..1 based on roads & alive couriers
  localSupportAvg: number; // avg trust toward leader among residents
  localLegitimacyAvg: number;
  localFearAvg: number;
  localResentmentAvg: number;
  localComplianceAvg: number;
  recentRefusals: number;
  recentBribesOrAbuses: number;
  recentDetentions: number;
  enforcementReadiness: number; // derived diagnostic ONLY — never replaces sub-factors!
}

function getOrInitAuthorityRel(actor: Subject, targetId: string, tick: number) {
  if (!actor.relations[targetId]) {
    actor.relations[targetId] = {
      targetId,
      familiarity: 0.3,
      trust: 0.5,
      reliance: 0.35,
      wariness: 0.2,
      obligation: 0,
      sharedEvents: 0,
      lastInteractionTick: tick,
      legitimacyBelief: 0.55,
      fearOfAuthority: 0.15,
      resentment: 0.1,
      powerIdentification: 0.3,
      compliance: 0.55,
    };
  }
  const rel = actor.relations[targetId];
  if (typeof rel.legitimacyBelief !== 'number') rel.legitimacyBelief = 0.55;
  if (typeof rel.fearOfAuthority !== 'number') rel.fearOfAuthority = 0.15;
  if (typeof rel.resentment !== 'number') rel.resentment = 0.1;
  if (typeof rel.powerIdentification !== 'number') rel.powerIdentification = 0.3;
  if (typeof rel.compliance !== 'number') rel.compliance = 0.55;
  return rel;
}

/**
 * Evaluate whether an NPC seeks or disdains authority roles via existing RZX & AsymmetricRelation.
 * Never forces all NPCs to crave power!
 */
export function evaluatePowerSeekingDrive(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
): { drive: number; stance: 'ambitious' | 'loyal_duty' | 'pragmatic' | 'reluctant' | 'anti_authority'; reason: string } {
  const leaderId = hub.leaderId;
  const rel = leaderId ? npc.relations[leaderId] : undefined;
  const trust = rel?.trust ?? 0.5;
  const legit = rel?.legitimacyBelief ?? 0.55;
  const resent = rel?.resentment ?? 0.1;
  const powerId = rel?.powerIdentification ?? 0.3;
  const pfcFocus = npc.rzx?.prefrontal?.focus ?? 0.5;
  const threat = npc.rzx?.limbic?.threat ?? 0.2;
  const agg = npc.aggression ?? 0.3;
  const inf = npc.influence ?? 0;

  const desire = clamp01(powerId * 0.4 + pfcFocus * 0.18 + Math.min(0.25, inf * 0.12) + agg * 0.18 + (trust * 0.15));
  const aversion = clamp01(resent * 0.45 + (1 - legit) * 0.32 + (npc.disobedienceScore ?? 0) * 0.25 + (threat > 0.65 ? 0.15 : 0));
  const net = clamp01(0.5 + (desire - aversion) * 0.7);

  if (aversion > 0.62) return { drive: net, stance: 'anti_authority', reason: 'недоверие и обида к власти' };
  if (powerId > 0.65 || (agg > 0.55 && inf > 0.4)) return { drive: net, stance: 'ambitious', reason: 'стремление к статусу и контролю' };
  if (trust > 0.6 && legit > 0.6) return { drive: net, stance: 'loyal_duty', reason: 'уважение к законности и защита поселения' };
  if (net < 0.38) return { drive: net, stance: 'reluctant', reason: 'предпочитает независимость' };
  return { drive: net, stance: 'pragmatic', reason: 'личная выгода и безопасность' };
}

/**
 * Delegate authority using existing state.publicOffices — NEVER grants powers the grantor lacks!
 */
export function delegateAuthority(
  state: WorldState,
  opts: {
    grantorId: string;
    granteeId: string;
    hubId: string;
    title: string;
    authorityScope: PublicOffice['authorityScope'];
    allowedActions: DelegatedActionKind[];
    scopeHubIds?: string[];
    canSubDelegate?: boolean;
    parentOfficeId?: string;
    sourceKind?: PublicOffice['sourceKind'];
    stipendGrain?: number;
    termTicks?: number;
  },
): { ok: boolean; office?: PublicOffice; reason: string } {
  if (state.ablation.authorityDelegationEnabled === false) {
    return { ok: false, reason: 'система делегирования отключена' };
  }
  const hub = state.hubs.find((h) => h.id === opts.hubId);
  const grantee = state.subjects.find((s) => s.id === opts.granteeId && s.alive);
  if (!hub || !grantee) return { ok: false, reason: 'поселение или получатель не найдены' };
  if (opts.grantorId === opts.granteeId) return { ok: false, reason: 'нельзя делегировать полномочия самому себе' };

  const scopeHubIds = opts.scopeHubIds && opts.scopeHubIds.length > 0 ? opts.scopeHubIds : [opts.hubId];
  let sourceKind: PublicOffice['sourceKind'] = opts.sourceKind ?? 'direct_ruler';
  let grantedActions = Array.from(new Set(opts.allowedActions));

  // Verify grantor actually holds authority!
  const grantorIsLeader = opts.grantorId === 'player' || hub.leaderId === opts.grantorId;
  if (!grantorIsLeader) {
    const parentOffice = (state.publicOffices ?? []).find(
      (o) =>
        o.active &&
        o.delegationStatus !== 'revoked' &&
        o.holderId === opts.grantorId &&
        (!opts.parentOfficeId || o.id === opts.parentOfficeId) &&
        o.canSubDelegate,
    );
    if (!parentOffice) {
      return { ok: false, reason: 'передающий не обладает правом субделегирования' };
    }
    const parentAllowed = new Set(parentOffice.allowedActions ?? []);
    const unauthorized = grantedActions.filter((a) => !parentAllowed.has(a));
    if (unauthorized.length > 0) {
      return { ok: false, reason: `попытка передать несуществующие полномочия: ${unauthorized.join(', ')}` };
    }
    const parentScopes = new Set(parentOffice.scopeHubIds ?? [parentOffice.hubId]);
    if (scopeHubIds.some((hid) => !parentScopes.has(hid))) {
      return { ok: false, reason: 'область действия выходит за рамки полномочий передающего' };
    }
    sourceKind = 'sub_delegated';
    opts.parentOfficeId = parentOffice.id;
  }

  if (!Array.isArray(state.publicOffices)) state.publicOffices = [];
  const grantor = state.subjects.find((s) => s.id === opts.grantorId);
  const relTrust = grantor ? (grantee.relations[grantor.id]?.trust ?? 0.55) : 0.6;
  const office: PublicOffice = {
    id: `off-${state.nextId++}`,
    hubId: hub.id,
    factionId: hub.factionId ?? 'faction-player',
    title: opts.title,
    holderId: grantee.id,
    authorityScope: opts.authorityScope,
    stipendGrain: opts.stipendGrain ?? 0.35,
    trust: clamp01(relTrust),
    corruptionRisk: clamp01((grantee.disobedienceScore ?? 0) * 0.5 + 0.12),
    obligations: `Действия: ${grantedActions.join(', ')}`,
    active: true,
    appointedTick: state.tick,
    termTicks: opts.termTicks ?? 900,
    grantedById: opts.grantorId,
    allowedActions: grantedActions,
    scopeHubIds,
    canSubDelegate: Boolean(opts.canSubDelegate),
    parentOfficeId: opts.parentOfficeId,
    sourceKind,
    delegationStatus: 'active',
    abusesCount: 0,
    ordersExecuted: 0,
    ordersRefused: 0,
  };
  state.publicOffices.push(office);
  grantee.influence = (grantee.influence ?? 0) + 0.18;
  if (opts.authorityScope === 'militia' || grantedActions.includes('patrol') || grantedActions.includes('detain')) {
    grantee.isGuard = true;
  }
  const relG = getOrInitAuthorityRel(grantee, opts.grantorId, state.tick);
  relG.powerIdentification = clamp01((relG.powerIdentification ?? 0.3) + 0.12);
  pushGovCausal(
    state,
    'mandate',
    `Делегированы полномочия «${opts.title}» (${grantedActions.join(', ')}) персонажу ${grantee.name} от ${opts.grantorId}.`,
    hub.pos,
    [grantee.id],
    sourceKind === 'sub_delegated' ? 'Субделегирование полномочий' : 'Назначение полномочий правителем',
  );
  return { ok: true, office, reason: 'полномочия переданы' };
}

export function revokeAuthority(
  state: WorldState,
  officeId: string,
  revokedById: string,
  reason: string,
): { ok: boolean; cascadedCount: number; reason: string } {
  const offices = state.publicOffices ?? [];
  const off = offices.find((o) => o.id === officeId);
  if (!off) return { ok: false, cascadedCount: 0, reason: 'назначение не найдено' };
  const hub = state.hubs.find((h) => h.id === off.hubId);
  const authorized =
    revokedById === 'player' ||
    revokedById === off.grantedById ||
    (hub && hub.leaderId === revokedById);
  if (!authorized) {
    return { ok: false, cascadedCount: 0, reason: 'недостаточно полномочий для отзыва' };
  }
  if (!off.active && off.delegationStatus === 'revoked') {
    return { ok: true, cascadedCount: 0, reason: 'уже отозвано' };
  }
  off.active = false;
  off.delegationStatus = 'revoked';
  off.revokedTick = state.tick;
  off.revocationReason = reason;

  // Resentment rises on holder without forcing automatic compliance!
  const holder = off.holderId ? state.subjects.find((s) => s.id === off.holderId) : undefined;
  if (holder) {
    const r = getOrInitAuthorityRel(holder, revokedById, state.tick);
    r.resentment = clamp01((r.resentment ?? 0.1) + 0.28);
    r.trust = clamp01(r.trust - 0.18);
    r.powerIdentification = clamp01((r.powerIdentification ?? 0.3) - 0.2);
  }

  // Cascade revoke any sub-delegations descending from this office
  let cascadedCount = 0;
  const queue = [off.id];
  while (queue.length > 0) {
    const pid = queue.shift()!;
    for (const child of offices) {
      if (child.parentOfficeId === pid && child.active) {
        child.active = false;
        child.delegationStatus = 'revoked';
        child.revokedTick = state.tick;
        child.revocationReason = `Отозвано вышестоящее полномочие ${off.id}`;
        cascadedCount += 1;
        queue.push(child.id);
      }
    }
  }
  return { ok: true, cascadedCount, reason: `отозвано (каскадно: ${cascadedCount})` };
}

export function hasAuthorityForAction(
  state: WorldState,
  actorId: string,
  action: DelegatedActionKind,
  hubId: string,
): { ok: boolean; officeId?: string; reason: string } {
  const hub = state.hubs.find((h) => h.id === hubId);
  if (actorId === 'player' || (hub && hub.leaderId === actorId)) {
    return { ok: true, reason: 'прямая власть правителя' };
  }
  const offices = state.publicOffices ?? [];
  const match = offices.find(
    (o) =>
      o.active &&
      o.delegationStatus !== 'revoked' &&
      o.delegationStatus !== 'expired' &&
      o.holderId === actorId &&
      state.tick - o.appointedTick < o.termTicks &&
      (o.scopeHubIds ? o.scopeHubIds.includes(hubId) : o.hubId === hubId) &&
      (o.allowedActions ? o.allowedActions.includes(action) : o.authorityScope === 'militia' && (action === 'patrol' || action === 'detain' || action === 'escort')),
  );
  if (!match) {
    return { ok: false, reason: `нет действующего полномочия на «${action}» в «${hubId}»` };
  }
  // Verify parent office still active if sub-delegated
  if (match.parentOfficeId) {
    const parent = offices.find((o) => o.id === match.parentOfficeId);
    if (!parent || !parent.active || parent.delegationStatus === 'revoked') {
      return { ok: false, reason: 'родительское полномочие отозвано или недействительно' };
    }
  }
  return { ok: true, officeId: match.id, reason: `полномочие «${match.title}» (${match.id})` };
}

/**
 * Compute distinct Formal vs Actual Authority components for a hub (NO fake single bonus scalar!).
 */
export function computeSettlementAuthoritySnapshot(
  state: WorldState,
  hubId: string,
): SettlementAuthoritySnapshot {
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) {
    return {
      hubId,
      leaderAlive: false,
      leaderDetained: false,
      activeDelegationsCount: 0,
      trustedDeputiesCount: 0,
      totalGuardsCount: 0,
      availableGuardsCount: 0,
      busyOrDistantGuardsCount: 0,
      armedGuardsCount: 0,
      avgGuardLoyalty: 0,
      communicationReach: 0,
      localSupportAvg: 0,
      localLegitimacyAvg: 0,
      localFearAvg: 0,
      localResentmentAvg: 0,
      localComplianceAvg: 0,
      recentRefusals: 0,
      recentBribesOrAbuses: 0,
      recentDetentions: 0,
      enforcementReadiness: 0,
    };
  }
  const leader = hub.leaderId ? state.subjects.find((s) => s.id === hub.leaderId) : undefined;
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  const guards = residents.filter((s) => s.isGuard);
  const busyGuardIds = new Set(
    state.governance.arrests
      .filter((a) => a.status === 'approaching' || a.status === 'escorting' || a.status === 'resisting')
      .map((a) => a.guardId),
  );
  const availableGuards = guards.filter(
    (g) => !g.detainedUntilTick && !busyGuardIds.has(g.id) && g.energy >= 0.25 && g.integrity >= 0.35 && dist2(g.pos, hub.pos) <= 95,
  );
  const armedGuards = guards.filter((g) => Boolean(g.silhouette === 'guard'));
  const avgGuardLoyalty = guards.length > 0
    ? guards.reduce((acc, g) => acc + (g.loyalty ?? 0.55) * (1 - (g.disobedienceScore ?? 0) * 0.6), 0) / guards.length
    : 0;
  const activeOffices = (state.publicOffices ?? []).filter(
    (o) => o.active && o.delegationStatus !== 'revoked' && (o.scopeHubIds ? o.scopeHubIds.includes(hubId) : o.hubId === hubId),
  );
  const trustedDeputies = activeOffices.filter((o) => o.trust >= 0.48 && o.corruptionRisk <= 0.55).length;

  const connectedRoads = state.roads.filter((r) => !r.blocked && (r.fromHubId === hubId || r.toHubId === hubId)).length;
  const aliveCouriers = residents.filter((s) => s.silhouette === 'courier' || s.silhouette === 'traveler').length;
  const communicationReach = clamp01(0.2 + connectedRoads * 0.18 + Math.min(0.35, aliveCouriers * 0.1));

  let trustSum = 0;
  let legitSum = 0;
  let fearSum = 0;
  let resentSum = 0;
  let compSum = 0;
  const lid = leader?.id;
  for (const r of residents) {
    const rel = lid ? r.relations[lid] : undefined;
    trustSum += rel?.trust ?? 0.5;
    legitSum += rel?.legitimacyBelief ?? 0.55;
    fearSum += rel?.fearOfAuthority ?? 0.15;
    resentSum += rel?.resentment ?? 0.1;
    compSum += rel?.compliance ?? Math.max(0.1, 1 - (r.disobedienceScore ?? 0));
  }
  const n = Math.max(1, residents.length);
  const recentArrests = state.governance.arrests.filter((a) => a.hubId === hubId && state.tick - a.startedTick <= 240);
  const recentRefusals = recentArrests.filter((a) => a.status === 'refused' || a.status === 'leaked').length;
  const recentBribesOrAbuses = recentArrests.filter((a) => a.status === 'bribed').length;
  const recentDetentions = recentArrests.filter((a) => a.status === 'detained' || a.status === 'escorting' || a.status === 'exiled').length;

  const enforcementReadiness = clamp01(
    (availableGuards.length > 0 ? Math.min(0.42, availableGuards.length * 0.14) : 0) +
      avgGuardLoyalty * 0.25 +
      Math.min(0.18, trustedDeputies * 0.09) +
      communicationReach * 0.15,
  );

  return {
    hubId,
    formalLeaderId: hub.leaderId,
    leaderAlive: Boolean(leader && leader.alive),
    leaderDetained: Boolean(leader?.detainedUntilTick && leader.detainedUntilTick > state.tick),
    activeDelegationsCount: activeOffices.length,
    trustedDeputiesCount: trustedDeputies,
    totalGuardsCount: guards.length,
    availableGuardsCount: availableGuards.length,
    busyOrDistantGuardsCount: guards.length - availableGuards.length,
    armedGuardsCount: armedGuards.length,
    avgGuardLoyalty: Number(avgGuardLoyalty.toFixed(2)),
    communicationReach: Number(communicationReach.toFixed(2)),
    localSupportAvg: Number((trustSum / n).toFixed(2)),
    localLegitimacyAvg: Number((legitSum / n).toFixed(2)),
    localFearAvg: Number((fearSum / n).toFixed(2)),
    localResentmentAvg: Number((resentSum / n).toFixed(2)),
    localComplianceAvg: Number((compSum / n).toFixed(2)),
    recentRefusals,
    recentBribesOrAbuses,
    recentDetentions,
    enforcementReadiness: Number(enforcementReadiness.toFixed(2)),
  };
}

/**
 * Propagate an enforcement event (detention, punishment, bribe, refusal) STRICTLY to
 * NPCs within physical observation distance — NEVER globally!
 * Produces divergent reactions depending on each observer's relations, RZX & beliefs.
 */
export function propagateGuardEventToObservers(
  state: WorldState,
  event: {
    hubId: string;
    pos: { x: number; z: number };
    guardId: string;
    suspectId: string;
    kind: 'detention' | 'punishment' | 'bribe' | 'resistance' | 'refusal';
    severity: number;
    summaryRu: string;
    corrupted?: boolean;
  },
): { observerIds: string[]; reactions: Array<{ npcId: string; stance: 'support' | 'resent' | 'cautious' | 'emboldened' | 'neutral' }> } {
  if (state.ablation.punishmentSocialReactionEnabled === false) {
    return { observerIds: [], reactions: [] };
  }
  const hub = state.hubs.find((h) => h.id === event.hubId);
  const leaderId = hub?.leaderId;
  const observers = state.subjects
    .filter(
      (s) =>
        s.alive &&
        s.id !== event.suspectId &&
        s.id !== event.guardId &&
        dist2(s.pos, event.pos) <= 46,
    )
    .sort((a, b) => dist2(a.pos, event.pos) - dist2(b.pos, event.pos));
  const observerIds: string[] = [];
  const reactions: Array<{ npcId: string; stance: 'support' | 'resent' | 'cautious' | 'emboldened' | 'neutral' }> = [];

  if (observers.length === 0) return { observerIds, reactions };

  const claimKind =
    event.kind === 'bribe'
      ? 'corruption'
      : event.kind === 'refusal'
        ? 'betrayal'
        : event.kind === 'punishment' && event.corrupted
          ? 'corruption'
          : 'threat_warning';
  const claim = emitSocialClaim(state, {
    kind: claimKind,
    authorNpcId: event.guardId,
    subjectNpcId: event.kind === 'bribe' || event.kind === 'refusal' ? event.guardId : event.suspectId,
    targetNpcIds: observers.map((o) => o.id),
    contentRu: event.summaryRu,
    worldEventId: `guard:${event.hubId}:${event.kind}:${state.tick}`,
    isTrueObjectively: true,
    sourceConfidence: 0.92,
    emotionalCharge: clamp01(0.3 + event.severity * 0.6),
  });

  for (const obs of observers.slice(0, 12)) {
    observerIds.push(obs.id);
    const friendOfSuspect = (obs.relations[event.suspectId]?.trust ?? 0.5) >= 0.62;
    const relToLeader = leaderId ? getOrInitAuthorityRel(obs, leaderId, state.tick) : null;
    const supporterOfRuler = Boolean(relToLeader && relToLeader.trust >= 0.62 && (relToLeader.legitimacyBelief ?? 0.5) >= 0.58);
    evaluateClaimThroughSocialBuffer(state, obs, claim);

    let stance: 'support' | 'resent' | 'cautious' | 'emboldened' | 'neutral' = 'neutral';
    if (event.kind === 'bribe' || event.kind === 'refusal') {
      if (relToLeader) {
        relToLeader.legitimacyBelief = clamp01((relToLeader.legitimacyBelief ?? 0.55) - 0.12);
        relToLeader.trust = clamp01(relToLeader.trust - 0.08);
        relToLeader.fearOfAuthority = clamp01((relToLeader.fearOfAuthority ?? 0.15) - 0.08);
      }
      stance = supporterOfRuler ? 'resent' : 'emboldened';
    } else if (friendOfSuspect) {
      // Friend of suspect resents authority even if fearful!
      if (relToLeader) {
        relToLeader.resentment = clamp01((relToLeader.resentment ?? 0.1) + 0.22 + event.severity * 0.15);
        relToLeader.trust = clamp01(relToLeader.trust - 0.16);
        relToLeader.legitimacyBelief = clamp01((relToLeader.legitimacyBelief ?? 0.55) - 0.14);
        relToLeader.fearOfAuthority = clamp01((relToLeader.fearOfAuthority ?? 0.15) + 0.14 * event.severity);
      }
      obs.rzx.limbic.valence = Math.max(-1, obs.rzx.limbic.valence - 0.12);
      stance = 'resent';
    } else if (supporterOfRuler && !event.corrupted) {
      // Supporter of ruler endorses lawful enforcement!
      if (relToLeader) {
        relToLeader.legitimacyBelief = clamp01((relToLeader.legitimacyBelief ?? 0.55) + 0.08);
        relToLeader.trust = clamp01(relToLeader.trust + 0.06);
        relToLeader.compliance = clamp01((relToLeader.compliance ?? 0.55) + 0.06);
      }
      stance = 'support';
    } else {
      // Neutral observer becomes cautious (fear & compliance rise WITHOUT loyalty rising!)
      if (relToLeader) {
        relToLeader.fearOfAuthority = clamp01((relToLeader.fearOfAuthority ?? 0.15) + 0.12 + event.severity * 0.1);
        relToLeader.compliance = clamp01((relToLeader.compliance ?? 0.55) + 0.08);
        if (event.corrupted) {
          relToLeader.trust = clamp01(relToLeader.trust - 0.1);
          relToLeader.legitimacyBelief = clamp01((relToLeader.legitimacyBelief ?? 0.55) - 0.12);
          relToLeader.resentment = clamp01((relToLeader.resentment ?? 0.1) + 0.1);
        }
      }
      registerFearImprint(state, obs.id, event.guardId, `guard:${state.tick}`, event.guardId, clamp01(0.22 + event.severity * 0.35), 'behavioral');
      stance = 'cautious';
    }
    obs.memories.push({
      id: `mem-enf-${state.nextId++}`,
      tick: state.tick,
      channel: 'episodic',
      summary: `${event.summaryRu} [реакция: ${stance}]`,
      sourceId: event.guardId,
      confidence: 0.9,
      emotionalCharge: stance === 'resent' ? -0.3 : stance === 'support' ? 0.18 : -0.1,
      salience: 0.65,
      hopCount: 0,
      mutated: false,
    });
    if (obs.memories.length > 24) obs.memories.shift();
    reactions.push({ npcId: obs.id, stance });
  }
  return { observerIds, reactions };
}

/**
 * Pick the nearest genuinely available guard (alive, free, healthy, not detained/busy).
 */
function pickAvailableGuard(
  state: WorldState,
  hubId: string,
  nearPos: { x: number; z: number },
  excludeSuspectId: string,
): Subject | undefined {
  const busy = new Set(
    state.governance.arrests
      .filter((a) => a.status === 'approaching' || a.status === 'escorting' || a.status === 'resisting')
      .map((a) => a.guardId),
  );
  const candidates = state.subjects.filter(
    (s) =>
      s.alive &&
      s.isGuard &&
      s.homeHubId === hubId &&
      s.id !== excludeSuspectId &&
      !s.detainedUntilTick &&
      !busy.has(s.id) &&
      s.energy >= 0.18 &&
      s.integrity >= 0.25,
  );
  if (candidates.length === 0) return undefined;
  candidates.sort((a, b) => dist2(a.pos, nearPos) - dist2(b.pos, nearPos));
  // Too far away (> 140m) means guard cannot instantly detect/intervene!
  if (dist2(candidates[0].pos, nearPos) > 140) return undefined;
  return candidates[0];
}

/**
 * Real Guard Institution:
 * detection → report → leader RZX evaluation → order → physical guard approach →
 * resistance/force OR bribe/refusal/leak → physical escort → detention/exile → localized social reaction.
 */
export function stepGuardInstitution(state: WorldState): void {
  if (state.ablation.decreeSystemEnabled === false) return;
  if (state.tick - state.governance.lastGuardTick < 5) return;
  state.governance.lastGuardTick = state.tick;

  const physicalChain = state.ablation.guardPhysicalChainEnabled !== false;

  for (const arrest of state.governance.arrests) {
    const suspect = state.subjects.find((s) => s.id === arrest.suspectId && s.alive);
    const guard = state.subjects.find((s) => s.id === arrest.guardId && s.alive);
    const hub = state.hubs.find((h) => h.id === arrest.hubId);

    if (!suspect) {
      if (arrest.status !== 'released' && arrest.status !== 'executed' && arrest.status !== 'bribed' && arrest.status !== 'refused' && arrest.status !== 'leaked') {
        arrest.status = 'released';
        arrest.resolvedTick = state.tick;
        arrest.failureReason = 'подозреваемый погиб или отсутствует';
      }
      continue;
    }

    // Stage 1: report received → leader evaluates via RZX (only if leader exists & is reachable!)
    if (arrest.status === 'reported') {
      const leader = hub?.leaderId ? state.subjects.find((s) => s.id === hub.leaderId && s.alive && !s.detainedUntilTick) : undefined;
      if (!guard) {
        arrest.status = 'refused';
        arrest.failureReason = 'стражник недоступен или погиб до приказа';
        arrest.resolvedTick = state.tick;
        continue;
      }
      if (!leader) {
        // Without a leader, only a guard holding active delegation can act independently!
        const auth = hasAuthorityForAction(state, guard.id, 'detain', arrest.hubId);
        if (!auth.ok) {
          arrest.status = 'refused';
          arrest.failureReason = 'нет живого руководителя и нет делегированных полномочий';
          arrest.resolvedTick = state.tick;
          continue;
        }
        arrest.orderedByLeaderId = guard.id;
      } else {
        arrest.orderedByLeaderId = leader.id;
      }
      arrest.leaderDecisionTick = state.tick;
      arrest.status = 'ordered';
      continue;
    }

    // Stage 2: order delivered → guard decides loyalty/refusal/leakage OR begins physically approaching!
    if (arrest.status === 'ordered') {
      if (!guard || guard.detainedUntilTick) {
        arrest.status = 'refused';
        arrest.failureReason = 'стражник выбыл до начала движения';
        arrest.resolvedTick = state.tick;
        continue;
      }
      const gLoyalty = guard.loyalty ?? 0.65;
      const gDisob = guard.disobedienceScore ?? 0;
      const friendBonus = (guard.relations[suspect.id]?.trust ?? 0.4) > 0.72 ? 0.25 : 0;
      const relToLeader = arrest.orderedByLeaderId ? guard.relations[arrest.orderedByLeaderId] : undefined;
      const leaderTrust = relToLeader?.trust ?? 0.6;
      const leakRisk = clamp01(gDisob * 0.55 + (1 - gLoyalty) * 0.45 + friendBonus - leaderTrust * 0.35);

      if (physicalChain && leakRisk > 0.62 && detRand(hashString(guard.id) + state.tick * 0.71) > 0.35) {
        arrest.status = 'leaked';
        arrest.disclosedToId = suspect.id;
        arrest.failureReason = 'нелояльный стражник предупредил подозреваемого вместо задержания';
        arrest.resolvedTick = state.tick;
        suspect.disobedienceScore = clamp01((suspect.disobedienceScore ?? 0) + 0.05);
        suspect.memories.push({
          id: `mem-leak-${state.nextId++}`,
          tick: state.tick,
          channel: 'rumor',
          summary: `${guard.name} тайно предупредил о готовящемся задержании`,
          sourceId: guard.id,
          confidence: 0.85,
          emotionalCharge: -0.15,
          salience: 0.75,
          hopCount: 0,
          mutated: false,
        });
        propagateGuardEventToObservers(state, {
          hubId: arrest.hubId,
          pos: guard.pos,
          guardId: guard.id,
          suspectId: suspect.id,
          kind: 'refusal',
          severity: 0.45,
          summaryRu: `Утечка приказа: стражник ${guard.name} предупредил ${suspect.name}`,
          corrupted: true,
        });
        continue;
      }
      if (physicalChain && (gLoyalty < 0.28 || (relToLeader?.resentment ?? 0) > 0.72) && detRand(hashString(guard.id) + state.tick * 0.43) > 0.3) {
        arrest.status = 'refused';
        arrest.failureReason = `стражник отказался исполнять приказ (лояльность=${gLoyalty.toFixed(2)}, обида=${(relToLeader?.resentment ?? 0).toFixed(2)})`;
        arrest.resolvedTick = state.tick;
        const off = (state.publicOffices ?? []).find((o) => o.active && o.holderId === guard.id);
        if (off) off.ordersRefused = (off.ordersRefused ?? 0) + 1;
        propagateGuardEventToObservers(state, {
          hubId: arrest.hubId,
          pos: guard.pos,
          guardId: guard.id,
          suspectId: suspect.id,
          kind: 'refusal',
          severity: 0.4,
          summaryRu: `Стражник ${guard.name} отказался задерживать ${suspect.name}`,
        });
        continue;
      }
      arrest.status = 'approaching';
      guard.targetPos = { ...suspect.pos };
      continue;
    }

    // Stage 3: guard physically walks to suspect (NO instant remote arrest!)
    if (arrest.status === 'approaching') {
      if (!guard || guard.detainedUntilTick) {
        arrest.status = 'refused';
        arrest.failureReason = 'стражник не смог прибыть (ранен/задержан/погиб)';
        arrest.resolvedTick = state.tick;
        continue;
      }
      const dx = suspect.pos.x - guard.pos.x;
      const dz = suspect.pos.z - guard.pos.z;
      const d = Math.hypot(dx, dz);
      const speedScale = clamp01(0.55 + guard.energy * 0.35 + guard.integrity * 0.2);
      if (d > 10) {
        const step = Math.min(d, 5.5 * speedScale);
        guard.pos.x += (dx / d) * step;
        guard.pos.z += (dz / d) * step;
        guard.targetPos = { ...suspect.pos };
        if (state.tick - arrest.startedTick > 90) {
          arrest.status = 'escaped';
          arrest.failureReason = 'подозреваемый ушёл из зоны досягаемости стражи';
          arrest.resolvedTick = state.tick;
        }
        continue;
      }
      arrest.physicalArrivalTick = state.tick;
      const resistance = clamp01(
        (suspect.disobedienceScore ?? 0) * 0.55 +
          (suspect.aggression ?? 0.25) * 0.35 -
          (suspect.relations[guard.id]?.fearOfAuthority ?? 0.15) * 0.35,
      );
      arrest.resistanceLevel = Number(resistance.toFixed(2));

      if (physicalChain && resistance >= 0.55 && suspect.integrity > 0.3) {
        arrest.status = 'resisting';
        arrest.forceUsed = true;
        // Physical struggle between guard and suspect
        const guardPower = (guard.integrity * 0.6 + (guard.silhouette === 'guard' ? 0.35 : 0.15));
        const suspectPower = (suspect.integrity * 0.55 + (suspect.aggression ?? 0.3) * 0.25);
        suspect.integrity = Math.max(0.08, suspect.integrity - 0.12 * guardPower);
        guard.integrity = Math.max(0.12, guard.integrity - 0.09 * suspectPower);
        propagateGuardEventToObservers(state, {
          hubId: arrest.hubId,
          pos: suspect.pos,
          guardId: guard.id,
          suspectId: suspect.id,
          kind: 'resistance',
          severity: 0.65,
          summaryRu: `${suspect.name} оказал сопротивление при задержании стражнику ${guard.name}`,
        });
        if (suspectPower > guardPower + 0.18) {
          arrest.status = 'escaped';
          arrest.failureReason = 'подозреваемый отбился от стражника и скрылся';
          arrest.resolvedTick = state.tick;
          continue;
        }
        // Stay in 'resisting' for this step so physical struggle is observable before escorting
        continue;
      }
      arrest.status = 'escorting';
      suspect.escortedByGuardId = guard.id;
      const obsRes = propagateGuardEventToObservers(state, {
        hubId: arrest.hubId,
        pos: suspect.pos,
        guardId: guard.id,
        suspectId: suspect.id,
        kind: 'detention',
        severity: arrest.severity ?? 0.55,
        summaryRu: `Стражник ${guard.name} задержал ${suspect.name}: ${arrest.reason}`,
      });
      arrest.observerIds = obsRes.observerIds;
      const off = (state.publicOffices ?? []).find((o) => o.active && o.holderId === guard.id);
      if (off) off.ordersExecuted = (off.ordersExecuted ?? 0) + 1;
      continue;
    }

    if (arrest.status === 'resisting') {
      if (!guard || guard.detainedUntilTick) {
        arrest.status = 'escaped';
        arrest.failureReason = 'стражник выбыл в ходе сопротивления';
        arrest.resolvedTick = state.tick;
        continue;
      }
      arrest.status = 'escorting';
      suspect.escortedByGuardId = guard.id;
      const obsRes = propagateGuardEventToObservers(state, {
        hubId: arrest.hubId,
        pos: suspect.pos,
        guardId: guard.id,
        suspectId: suspect.id,
        kind: 'detention',
        severity: arrest.severity ?? 0.65,
        summaryRu: `Стражник ${guard.name} подавил сопротивление и задержал ${suspect.name}: ${arrest.reason}`,
      });
      arrest.observerIds = obsRes.observerIds;
      const off = (state.publicOffices ?? []).find((o) => o.active && o.holderId === guard.id);
      if (off) off.ordersExecuted = (off.ordersExecuted ?? 0) + 1;
      continue;
    }

    // Stage 4: guard physically escorts suspect to hub holding area OR exile destination!
    if (arrest.status === 'escorting' && hub) {
      const dest = arrest.punishmentKind === 'exile' && arrest.targetExitPos ? arrest.targetExitPos : hub.pos;
      const dx = dest.x - suspect.pos.x;
      const dz = dest.z - suspect.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 5) {
        const step = Math.min(d, 4.5);
        suspect.pos.x += (dx / d) * step;
        suspect.pos.z += (dz / d) * step;
        if (guard) {
          guard.pos.x = suspect.pos.x + 1.2;
          guard.pos.z = suspect.pos.z + 1.2;
        }
      } else if (arrest.punishmentKind === 'exile') {
        arrest.status = 'exiled';
        arrest.resolvedTick = state.tick;
        suspect.escortedByGuardId = undefined;
        suspect.detainedUntilTick = undefined;
        suspect.detainedAtHubId = undefined;
        suspect.disobedienceScore = clamp01((suspect.disobedienceScore ?? 0) + 0.12);
      } else {
        arrest.status = 'detained';
        suspect.detainedUntilTick = state.tick + 32;
        suspect.detainedAtHubId = hub.id;
        suspect.escortedByGuardId = undefined;
        if (arrest.severity && arrest.severity >= 0.4) {
          propagateGuardEventToObservers(state, {
            hubId: arrest.hubId,
            pos: hub.pos,
            guardId: arrest.guardId,
            suspectId: suspect.id,
            kind: 'punishment',
            severity: arrest.severity,
            summaryRu: `${suspect.name} помещён под стражу в «${hub.name}» (${arrest.reason})`,
          });
        }
      }
      continue;
    }

    if (arrest.status === 'detained') {
      if (state.tick >= (suspect.detainedUntilTick ?? 0)) {
        const escapeRoll = detRand(hashString(suspect.id) + state.tick * 0.7);
        arrest.status = escapeRoll > 0.86 ? 'escaped' : 'released';
        arrest.resolvedTick = state.tick;
        suspect.detainedUntilTick = undefined;
        suspect.detainedAtHubId = undefined;
        if (arrest.status === 'escaped') {
          suspect.disobedienceScore = clamp01((suspect.disobedienceScore ?? 0) + 0.14);
        }
      }
    }
  }

  for (const hub of state.hubs) {
    const mods = getActiveDecreeModifiersForHub(state, hub.id);
    if (mods.activeDecreeIds.length === 0) continue;

    const residents = state.subjects.filter(
      (s) => s.alive && !s.isGuard && !isHubLeader(state, s) && s.homeHubId === hub.id && !s.detainedUntilTick && !s.escortedByGuardId,
    );
    for (const sub of residents) {
      let violationDecreeId: string | undefined;
      let reason = '';
      const act = sub.rzx.sharedIntent.actionKind;

      if (mods.bansRainShelter && state.weather === 'rain' && (act === 'seek-shelter' || act === 'rest' || dist2(sub.pos, hub.pos) < 11)) {
        violationDecreeId = state.governance.decrees.find((d) => mods.activeDecreeIds.includes(d.id) && d.effectParams.bansRainShelter)?.id;
        reason = 'Укрытие от дождя вопреки запрету';
      } else if (mods.freezesHarvest && act === 'forage') {
        violationDecreeId = state.governance.decrees.find((d) => mods.activeDecreeIds.includes(d.id) && d.effectParams.freezesHarvest)?.id;
        reason = 'Самовольная жатва до королевского сигнала';
      } else if (mods.restrictsFoodAccess && sub.energy < 0.42 && detRand(hashString(sub.id) + state.tick) > 0.7) {
        violationDecreeId = state.governance.decrees.find((d) => mods.activeDecreeIds.includes(d.id) && d.effectParams.restrictsFoodAccess)?.id;
        reason = 'Доступ к запасам без учёта';
      } else if ((sub.disobedienceScore ?? 0) > 0.24 && detRand(hashString(sub.id) + state.tick * 0.3) > 0.9 - mods.guardStrictness * 0.22) {
        violationDecreeId = mods.activeDecreeIds[0];
        reason = 'Неповиновение действующему указу';
      }

      if (!violationDecreeId) continue;

      const guard = pickAvailableGuard(state, hub.id, sub.pos, sub.id);
      if (!guard) continue; // No physically available guard nearby — violation goes undetected!

      // Autonomous guard interpretation: guard checks OWN knowledge of the decree!
      const guardKnows = guard.decreeKnowledge?.[violationDecreeId];
      if (guardKnows && guardKnows.believedStatus === 'revoked' && guard.rzx.limbic.threat < 0.65) {
        continue; // Guard believes edict is revoked and ignores the violation
      }

      const dec = state.governance.decrees.find((d) => d.id === violationDecreeId);
      if (dec) dec.violationsCount++;
      state.governance.totalViolations++;
      sub.disobedienceScore = clamp01((sub.disobedienceScore ?? 0) + 0.08);
      sub.rzx.limbic.threat = clamp01(sub.rzx.limbic.threat + 0.06);
      raiseHubFriction(state, hub.id, 0.015);

      const guardCorruptBias = clamp01((guard.disobedienceScore ?? 0) * 0.65 - guard.rzx.limbic.valence * 0.25);
      const existingWarn = state.governance.arrests.find((a) => a.suspectId === sub.id && a.status === 'warning' && state.tick - a.startedTick < 40);
      if (!existingWarn) {
        state.governance.arrests.push({
          id: `arr-${state.nextId++}`,
          guardId: guard.id,
          suspectId: sub.id,
          hubId: hub.id,
          decreeId: violationDecreeId,
          reason: guardKnows?.believedStatus === 'contested' ? `${reason} (спорный статус)` : reason,
          startedTick: state.tick,
          status: 'warning',
        });
        break;
      }

      // Corrupt or weary guard may accept a grain bribe instead of arresting
      if (hub.stores.grain > 3 && guardCorruptBias > 0.2 && detRand(hashString(guard.id) + state.tick * 0.53) > 0.58) {
        const bribeAmt = 1.2;
        hub.stores.grain = Math.max(0, hub.stores.grain - bribeAmt * 0.35);
        const obsRes = propagateGuardEventToObservers(state, {
          hubId: hub.id,
          pos: sub.pos,
          guardId: guard.id,
          suspectId: sub.id,
          kind: 'bribe',
          severity: 0.45,
          summaryRu: `Стражник ${guard.name} взял откуп с ${sub.name} (${reason})`,
          corrupted: true,
        });
        state.governance.arrests.push({
          id: `arr-${state.nextId++}`,
          guardId: guard.id,
          suspectId: sub.id,
          hubId: hub.id,
          decreeId: violationDecreeId,
          reason: `${reason} — улажено взяткой`,
          startedTick: state.tick,
          resolvedTick: state.tick,
          bribePaid: bribeAmt,
          status: 'bribed',
          observerIds: obsRes.observerIds,
        });
        state.governance.totalBribes = (state.governance.totalBribes ?? 0) + 1;
        guard.disobedienceScore = clamp01((guard.disobedienceScore ?? 0) + 0.05);
        const off = (state.publicOffices ?? []).find((o) => o.active && o.holderId === guard.id);
        if (off) off.abusesCount = (off.abusesCount ?? 0) + 1;
        raiseHubFriction(state, hub.id, 0.025);
        pushGovCausal(state, 'conflict', `Стражник ${guard.name} взял откуп с ${sub.name} вместо задержания (${reason}).`, sub.pos, [guard.id, sub.id], 'Коррупция и личная интерпретация стражи');
        break;
      }

      if (state.governance.arrests.filter((a) => a.status === 'escorting' || a.status === 'detained' || a.status === 'approaching' || a.status === 'reported' || a.status === 'ordered').length < 18) {
        const dNow = dist2(guard.pos, sub.pos);
        // If physical chain enabled and guard is not already right beside suspect, start full report → order → approach chain!
        if (physicalChain && dNow > 10) {
          state.governance.arrests.push({
            id: `arr-${state.nextId++}`,
            guardId: guard.id,
            suspectId: sub.id,
            hubId: hub.id,
            decreeId: violationDecreeId,
            reason,
            startedTick: state.tick,
            status: 'reported',
            severity: 0.55,
          });
          guard.targetPos = { ...sub.pos };
          pushGovCausal(state, 'conflict', `Стражник ${guard.name} доложил о нарушении ${sub.name}: ${reason}.`, sub.pos, [guard.id, sub.id], 'Обнаружение → доклад → распоряжение');
        } else {
          const obsRes = propagateGuardEventToObservers(state, {
            hubId: hub.id,
            pos: sub.pos,
            guardId: guard.id,
            suspectId: sub.id,
            kind: 'detention',
            severity: 0.55,
            summaryRu: `Стражник ${guard.name} задержал ${sub.name}: ${reason}`,
          });
          state.governance.arrests.push({
            id: `arr-${state.nextId++}`,
            guardId: guard.id,
            suspectId: sub.id,
            hubId: hub.id,
            decreeId: violationDecreeId,
            reason,
            startedTick: state.tick,
            physicalArrivalTick: state.tick,
            status: 'escorting',
            observerIds: obsRes.observerIds,
          });
          sub.escortedByGuardId = guard.id;
          state.governance.totalArrests++;
          pushGovCausal(state, 'conflict', `Стражник ${guard.name} задержал ${sub.name}: ${reason}.`, sub.pos, [guard.id, sub.id], 'Институт стражи и исполнение указов');
        }
        break;
      }
    }
  }

  if (state.governance.arrests.length > 120) {
    state.governance.arrests.splice(0, state.governance.arrests.length - 120);
  }
}

export function classifyNpcSituation(
  state: WorldState,
  actor: Subject,
  hub: SettlementHub,
): CardSituationType {
  const actorSpecies = actor.species ?? 'human';
  const hasCorpse = (state.corpses ?? []).some(
    (c) => c.bodyState !== 'DESTROYED_REMAINS' && c.bodyState !== 'REANIMATED' && dist2(c.pos, actor.pos) <= 220,
  );
  const hasKnownBf = (state.battlefields ?? []).some(
    (b) => dist2(b.pos, actor.pos) <= 500 || b.knownByFactionIds.includes(actor.factionId ?? ''),
  );
  const activeSkirmish = (state.skirmishes ?? []).some((sk) => sk.endsTick > state.tick && dist2(sk.location, actor.pos) <= 450);
  if (activeSkirmish) return 'threat';
  if ((actorSpecies === 'undead' || actor.isGuard) && (hasCorpse || hasKnownBf)) return 'battlefield';
  if (actor.energy < 0.36 || (actorSpecies !== 'undead' && hub.stores.grain < 14)) return 'hunger';
  if (hub.stores.timber < 8 || hub.stores.stone < 6 || hub.stores.grain < 24) return 'scarcity';
  const hasMixed = state.subjects.some(
    (o) =>
      o.id !== actor.id &&
      o.alive &&
      (o.species ?? 'human') !== actorSpecies &&
      (o.homeHubId === hub.id || dist2(o.pos, actor.pos) <= 68),
  );
  if (hasMixed) return 'mixed_tension';
  return 'calm';
}

export interface UnifiedCardScoreBreakdown {
  necessity: number;
  significance: number;
  variety: number;
  finalWeight: number;
  reason: string;
}

/**
 * Unified, category-neutral 3-axis card evaluator shared by universal and faction-specific cards.
 * - necessity (0..1): real physical/situational urgency in the current world
 * - significance (0..1): RZX token resonance, mode, active memes, role & compatibility (NO bonus for category!)
 * - variety (0..1): cooldown freshness, recent repetition decay & bounded order-independent deterministic jitter
 */
export function evaluateUnifiedNpcCardScore(
  card: NpcActionCardDefinition,
  actor: Subject,
  hub: SettlementHub,
  state: WorldState,
  situation: CardSituationType,
  dynMult: number,
  dynReason: string,
  hostMult: number,
  hostReason: string,
): UnifiedCardScoreBreakdown {
  const reasons: string[] = [];

  // 1. NECESSITY (0..1): driven strictly by actual current needs & world state
  let necessity = 0.38;
  const lowEnergy = actor.energy < 0.42;
  const foodLow = hub.stores.grain < 22;
  const matLow = hub.stores.timber < 10 || hub.stores.stone < 8;
  const isFoodCard =
    card.worldEffect === 'hunting-prey' ||
    card.corpseAction === 'eat' ||
    card.worldEffect === 'rest-recover' ||
    card.energyCost < 0;
  const isEverydayCard =
    card.category === 'craft' ||
    card.category === 'social' ||
    card.category === 'leisure' ||
    card.category === 'initiatives' ||
    card.category === 'memes' ||
    card.worldEffect === 'work-help' ||
    card.worldEffect === 'craft-boost';
  const isCorpseCard = Boolean(card.corpseAction || card.undeadFormTarget || card.missionType === 'corpse_recovery');
  const isMilitaryCard = Boolean(card.hostilityCode || card.worldEffect === 'battlefield-challenge' || card.missionType === 'patrol');

  if (lowEnergy || foodLow) {
    if (isFoodCard) {
      necessity += 0.44;
      reasons.push('актуальная потребность в пище/отдыхе');
    } else if (card.energyCost > 0.1) {
      necessity -= 0.18;
    }
  }
  if (matLow && (card.category === 'craft' || card.worldEffect === 'work-help' || card.worldEffect === 'craft-boost')) {
    necessity += 0.28;
    reasons.push('дефицит материалов в поселении');
  }
  if (situation === 'battlefield' && isCorpseCard) {
    necessity += 0.46;
    reasons.push('известные останки / поле боя');
  }
  if (situation === 'threat' && isMilitaryCard) {
    necessity += 0.42;
    reasons.push('активная угроза поблизости');
  } else if (situation === 'calm' && isMilitaryCard) {
    // In calm conditions military/hostility cards lose urgency instead of displacing everyday life
    necessity -= 0.22;
  }
  const coEvo = getActiveCoEvolutionProfile(state);
  if (situation === 'calm' && isEverydayCard) {
    necessity += 0.26;
    reasons.push('спокойная повседневная потребность');
  } else if (coEvo.psychDrivenBridgeNecessity && situation === 'calm') {
    const bDelta = computeBridgeCardNecessityDelta(card, actor, situation, isMilitaryCard);
    if (bDelta.delta > 0) {
      necessity += bDelta.delta;
      if (bDelta.reason) reasons.push(bDelta.reason);
    }
  }
  if (situation === 'mixed_tension' && card.hostilityCode && hostMult > 1.2) {
    // Only perceived local inter-species friction raises necessity moderately (never wiping out all everyday life!)
    necessity += Math.min(0.28, (hostMult - 1.0) * 0.16);
    if (hostReason) reasons.push(hostReason);
  }
  if (dynMult > 1.0) {
    necessity += Math.min(0.22, (dynMult - 1.0) * 0.45);
    if (dynReason && !reasons.includes(dynReason)) reasons.push(dynReason);
  } else if (dynMult < 1.0) {
    necessity -= Math.min(0.2, (1.0 - dynMult) * 0.25);
  }
  if (actor.rzx.limbic.threat > 0.6 && (card.category === 'risk' || card.category === 'competition' || isMilitaryCard)) {
    necessity += 0.16;
  }
  necessity = clamp01(necessity);

  // 2. SIGNIFICANCE (0..1): RZX token resonance, operator affinity, DialecticField, Mirror, mode, active memes & role fit (ZERO category bonus!)
  let tokScore = 0;
  if (coEvo.peakAwareTokenScoring) {
    tokScore = computePeakAwareTokenScore(actor.rzx, card);
  } else {
    for (const tok of RESONANT_TOKEN_IDS) {
      tokScore += actor.rzx.tokens[tok].activation * card.rzxProfile.tokenAffinity[tok];
    }
    tokScore /= RESONANT_TOKEN_IDS.length;
  }
  const modeScore = card.rzxProfile.modeAffinity[actor.rzx.mode] ?? 0.35;

  // Active RZX operator affinity
  let opScore = 0.45;
  if (actor.rzx.activeOperators.length > 0) {
    let opSum = 0;
    for (const op of actor.rzx.activeOperators) {
      opSum += card.rzxProfile.operatorAffinity[op] ?? 0.3;
    }
    opScore = clamp01(opSum / actor.rzx.activeOperators.length);
  }

  // DialecticField tension & coherence modulate risky vs stabilizing cards
  const df = state.ablation.rzxDialecticsEnabled !== false ? actor.rzx.dialecticField : undefined;
  let dialecticShift = 0;
  if (df) {
    if (df.conflictEnergy > 0.45 && card.disruption > 0.35) dialecticShift -= 0.06;
    if (df.coherence > 0.55 && (card.category === 'social' || card.category === 'initiatives' || card.category === 'craft')) dialecticShift += 0.06;
  }

  // Mirror reads nearest known social estimate when assessing cooperative/hostile cards
  let mirrorShift = 0;
  if (state.ablation.rzxMirrorEnabled !== false) {
    const mirrorVals = Object.values(actor.rzx.mirror);
    if (mirrorVals.length > 0) {
      const avgMirrorTrust = mirrorVals.reduce((acc, m) => acc + m.perceivedTrustworthiness, 0) / mirrorVals.length;
      if (card.requiresPartner) mirrorShift += (avgMirrorTrust - 0.5) * 0.16;
      if (isMilitaryCard && avgMirrorTrust < 0.36) mirrorShift += 0.08;
      if (isMilitaryCard && avgMirrorTrust > 0.68) mirrorShift -= 0.06;
    }
  }

  // PFC risk inhibition vs horizon
  const pfcEnabled = state.ablation.rzxPfcEnabled !== false;
  const pfcRiskPenalty = pfcEnabled
    ? Math.max(0, card.risk - 0.25) * actor.rzx.prefrontal.inhibition * 0.35
    : 0;
  const horizonBoost = pfcEnabled && card.worldEffect === 'settlement-economy'
    ? actor.rzx.prefrontal.horizon * 0.12
    : 0;

  // Learned outcome memory from prior FeedbackLoop results on this exact card
  const learnedMem = state.ablation.memoryEnabled && actor.rzx.cardOutcomeMemory
    ? actor.rzx.cardOutcomeMemory[card.id]
    : undefined;
  const outcomeShift = learnedMem && learnedMem.attempts > 0
    ? ((learnedMem.successes - learnedMem.failures) / learnedMem.attempts) * 0.14
    : 0;

  const roleText = (actor.observedTendency || actor.silhouette || '').toLowerCase();
  let roleFit = 0.48;
  if ((roleText.includes('кузн') || roleText.includes('плот') || roleText.includes('камн') || roleText.includes('мастер')) && card.category === 'craft') roleFit = 0.8;
  else if ((roleText.includes('страж') || roleText.includes('воин')) && (card.category === 'competition' || card.category === 'risk' || card.missionType === 'patrol')) roleFit = 0.78;
  else if ((roleText.includes('старост') || roleText.includes('лидер')) && (card.category === 'social' || card.category === 'initiatives')) roleFit = 0.78;
  else if ((roleText.includes('гонц') || roleText.includes('развед')) && (card.category === 'memes' || card.category === 'risk')) roleFit = 0.75;

  const memeHit = state.ablation.rzxMemesEnabled !== false && actor.rzx.leftChannel.activeConcepts.some((c) => card.memeTag.includes(c.slice(0, 4)) || card.combinableTags.includes(c.toLowerCase()));
  const significance = clamp01(
    tokScore * 0.34 +
      modeScore * 0.2 +
      opScore * 0.18 +
      roleFit * 0.16 +
      (memeHit ? 0.08 : 0) +
      dialecticShift +
      mirrorShift +
      horizonBoost +
      outcomeShift -
      pfcRiskPenalty,
  );
  if (pfcRiskPenalty > 0.08) reasons.push('торможение риска PFC');
  if (outcomeShift > 0.06) reasons.push('удачный прошлый опыт');
  else if (outcomeShift < -0.06) reasons.push('неудачный прошлый опыт');

  // 3. VARIETY (0..1): anti-repetition decay + deterministic order-independent jitter
  const isRepeat = actor.lastActionCardId === card.id;
  const cdFactor = clamp01(1 - card.cooldownTicks / 120);
  const jitter = detRand(hashString(`${actor.id}:${card.id}:${state.seed}:${state.tick}`));
  const variety = clamp01((isRepeat ? 0.14 : 0.66) + cdFactor * 0.12 + (jitter - 0.5) * 0.42);

  // Additive neutral combination — zero category multiplier, zero sign-flip bugs!
  const finalWeight = clamp01(
    necessity * coEvo.weightNecessity +
      significance * coEvo.weightSignificance +
      variety * coEvo.weightVariety,
  );
  return {
    necessity,
    significance,
    variety,
    finalWeight,
    reason: reasons.length > 0 ? reasons.slice(0, 2).join('; ') : `RZX ${significance.toFixed(2)} · необх. ${necessity.toFixed(2)}`,
  };
}

/**
 * Autonomous NPC Action Card engine — residents execute cards from their
 * repertoire based on RZX resonance, check physical preconditions, form
 * compatible 2-card combos, spread memes, and physically affect the world.
 */
export function stepNpcActionCards(state: WorldState): void {
  if (state.ablation.decreeSystemEnabled === false) return;
  const lab = ensureFrequencyLabState(state);
  const cfg = lab.config;
  const tel = lab.telemetry;
  const subTiming = tel.lastSubsystems;

  // Allow independent card scheduler cadence; keep legacy fallback pace when idle
  const minGlobalGate = Math.max(1, Math.min(6, cfg.cardEvalFrequency));
  if (state.tick - state.governance.lastActionCardTick < minGlobalGate) return;
  state.governance.lastActionCardTick = state.tick;

  const candidates = state.subjects.filter((s) => s.alive && !s.detainedUntilTick && !s.escortedByGuardId);
  if (candidates.length === 0) return;

  const budget = Math.max(1, Math.min(cfg.cardDecisionBudget, candidates.length));
  const scanLimit = Math.min(candidates.length, Math.max(budget * 4, 16));
  const offset = (state.tick * 7) % candidates.length;
  let executedThisTick = 0;

  for (let i = 0; i < scanLimit && executedThisTick < budget; i++) {
    const actor = candidates[(offset + i) % candidates.length];
    const cs = ensureSubjectCardScheduler(actor, state.seed, state.tick, cfg);
    const tEval0 = nowMs();
    const readiness = evaluateCardSchedulerReadiness(actor, state.tick, cfg);
    if (!readiness.shouldSelect) {
      subTiming.cardEvaluation += nowMs() - tEval0;
      continue;
    }
    if (readiness.urgent) {
      tel.windowInterruptedActions += 1;
    }
    if (!actor.actionCardRepertoire || actor.actionCardRepertoire.length === 0) {
      actor.actionCardRepertoire = seedActionRepertoire(
        actor.id,
        actor.observedTendency || actor.silhouette,
        state.seed,
        actor.species ?? 'human',
        getActiveCoEvolutionProfile(state).repertoireTargetCount,
      );
    }
    if (!actor.actionCooldowns) actor.actionCooldowns = {};

    const hub = state.hubs.find((h) => h.id === actor.homeHubId);
    if (!hub) {
      subTiming.cardEvaluation += nowMs() - tEval0;
      continue;
    }

    const rawCandidates = actor.actionCardRepertoire
      .map((id) => getNpcActionCardById(id))
      .filter((c): c is NpcActionCardDefinition => Boolean(c))
      .filter((c) => isActionCardAvailableForSubject(c, actor))
      .filter((c) => (actor.actionCooldowns?.[c.id] ?? 0) <= state.tick)
      .filter((c) => !c.requiresCart || state.carts.some((cart) => dist2(cart.pos, actor.pos) < 160))
      .filter((c) => !c.requiresPartner || state.subjects.some((other) => other.id !== actor.id && other.alive && other.homeHubId === hub.id))
      .filter((c) => !c.requiresGuardAttention || state.subjects.some((g) => g.alive && g.isGuard && g.homeHubId === hub.id));

    const situation = classifyNpcSituation(state, actor, hub);
    const scoredCandidates: Array<{
      card: NpcActionCardDefinition;
      rzxScore: number;
      necessity: number;
      significance: number;
      variety: number;
      weight: number;
      reason: string;
    }> = [];
    let rejectedUnavailableCount = 0;
    let availFaction = 0;
    let availUniversal = 0;
    const excludedReasonsLocal: Record<string, number> = {};

    for (const c of rawCandidates) {
      const isFac = Boolean(c.factionProfile || c.speciesReq);
      const req = checkBoosterCardRequirements(state, c, actor, hub);
      if (!req.ok) {
        rejectedUnavailableCount++;
        const rKey = req.reason || 'нет сущности/условия';
        excludedReasonsLocal[rKey] = (excludedReasonsLocal[rKey] ?? 0) + 1;
        continue;
      }
      if (c.isControlCard && !canAttemptUndeadControl(state, actor).ok) {
        rejectedUnavailableCount++;
        excludedReasonsLocal['ограничение контроля нежити'] = (excludedReasonsLocal['ограничение контроля нежити'] ?? 0) + 1;
        continue;
      }
      const res = computeDynamicCardResonanceMultiplier(c, actor, state);
      if (!res.available) {
        rejectedUnavailableCount++;
        const rKey = res.unavailableReason || res.reason || 'недоступно';
        excludedReasonsLocal[rKey] = (excludedReasonsLocal[rKey] ?? 0) + 1;
        continue;
      }
      if (isFac) availFaction++;
      else availUniversal++;

      const hostBoost = computeSpeciesHostilityCardBoost(state, actor, c);
      const evalScore = evaluateUnifiedNpcCardScore(
        c,
        actor,
        hub,
        state,
        situation,
        res.mult,
        res.reason,
        hostBoost.mult,
        hostBoost.reason,
      );
      scoredCandidates.push({
        card: c,
        rzxScore: evalScore.significance,
        necessity: evalScore.necessity,
        significance: evalScore.significance,
        variety: evalScore.variety,
        weight: evalScore.finalWeight,
        reason: evalScore.reason,
      });
    }

    if (scoredCandidates.length === 0) {
      cs.status = 'impossible';
      cs.impossibleCount += 1;
      subTiming.cardEvaluation += nowMs() - tEval0;
      continue;
    }

    // Predictive counterfactual evaluation on REAL available Card Engine candidates!
    if (scoredCandidates.length > 1) {
      const predOut = evaluateCardCandidatesPredictively(state, actor, hub, scoredCandidates);
      for (let idx = 0; idx < scoredCandidates.length; idx++) {
        scoredCandidates[idx].weight = predOut[idx].weight;
        scoredCandidates[idx].reason = predOut[idx].reason;
      }
    }

    // Order-independent deterministic tie-breaking by card hash
    scoredCandidates.sort((a, b) => {
      if (Math.abs(b.weight - a.weight) > 1e-6) return b.weight - a.weight;
      return hashString(`${a.card.id}:${state.tick}`) - hashString(`${b.card.id}:${state.tick}`);
    });
    const chosen = scoredCandidates[0];
    const card = chosen.card;
    const eligible = scoredCandidates.map((sc) => sc.card);

    ensureFactionEcologyState(state);
    if (state.cardStats) {
      state.cardStats.rejectedUnavailable += rejectedUnavailableCount;
      state.cardStats.availableFactionTotal = (state.cardStats.availableFactionTotal ?? 0) + availFaction;
      state.cardStats.availableUniversalTotal = (state.cardStats.availableUniversalTotal ?? 0) + availUniversal;
      state.cardStats.consideredFactionTotal = (state.cardStats.consideredFactionTotal ?? 0) + scoredCandidates.filter((s) => Boolean(s.card.factionProfile || s.card.speciesReq)).length;
      state.cardStats.consideredUniversalTotal = (state.cardStats.consideredUniversalTotal ?? 0) + scoredCandidates.filter((s) => !s.card.factionProfile && !s.card.speciesReq).length;
      const isChosenFac = Boolean(card.factionProfile || card.speciesReq);
      if (isChosenFac) state.cardStats.factionPreferredCount = (state.cardStats.factionPreferredCount ?? 0) + 1;
      else state.cardStats.universalPreferredCount = (state.cardStats.universalPreferredCount ?? 0) + 1;
      state.cardStats.excludedByReason = state.cardStats.excludedByReason ?? {};
      for (const [k, v] of Object.entries(excludedReasonsLocal)) {
        state.cardStats.excludedByReason[k] = (state.cardStats.excludedByReason[k] ?? 0) + v;
      }
    }
    recordCardSelectionAudit(state, {
      tick: state.tick,
      subjectId: actor.id,
      subjectName: actor.name,
      species: actor.species ?? 'human',
      factionId: actor.factionId ?? 'faction-player',
      role: actor.observedTendency || actor.silhouette || 'житель',
      situationType: situation,
      cardId: card.id,
      cardName: card.name,
      category: card.category,
      isFactionSpecific: Boolean(card.factionProfile || card.speciesReq),
      availabilityReason: chosen.reason,
      rzxResonance: Number(chosen.rzxScore.toFixed(3)),
      necessityScore: Number(chosen.necessity.toFixed(3)),
      significanceScore: Number(chosen.significance.toFixed(3)),
      varietyScore: Number(chosen.variety.toFixed(3)),
      finalWeight: Number(chosen.weight.toFixed(3)),
      isRepeat: actor.lastActionCardId === card.id,
      competitors: scoredCandidates.slice(1, 4).map((sc) => ({
        cardId: sc.card.id,
        cardName: sc.card.name,
        weight: Number(sc.weight.toFixed(3)),
        rejectedReason: `ниже итоговая оценка (${sc.weight.toFixed(2)} < ${chosen.weight.toFixed(2)} · необх. ${sc.necessity.toFixed(2)}, знач. ${sc.significance.toFixed(2)})`,
      })),
    });

    let comboCard: NpcActionCardDefinition | undefined;
    if (eligible.length > 1) {
      const second = eligible[1];
      const compatible =
        second.combinableTags.includes(card.memeTag) ||
        card.combinableTags.includes(second.memeTag) ||
        second.category === card.category;
      if (compatible && detRand(hashString(actor.id) + state.tick) > 0.52) {
        comboCard = second;
      }
    }
    subTiming.cardEvaluation += nowMs() - tEval0;

    const tExec0 = nowMs();
    const cdMult = Math.max(0.5, cfg.cardCooldownMultiplier);
    actor.actionCooldowns[card.id] = state.tick + Math.max(1, Math.round(card.cooldownTicks * cdMult));
    if (comboCard) actor.actionCooldowns[comboCard.id] = state.tick + Math.max(1, Math.round(comboCard.cooldownTicks * cdMult));
    markCardSelected(actor, card.id, Math.max(cfg.minCardSelectionInterval, Math.min(cfg.maxCardSelectionDelay, Math.round(card.cooldownTicks * 0.6))), state.tick, cfg);
    tel.windowCardSelections += 1;
    executedThisTick++;
    lab.lastTickCardSelections += 1;

    const energyBefore = actor.energy;
    const grainBefore = hub.stores.grain;
    actor.energy = clamp01(actor.energy - card.energyCost);
    if (card.undeadAction === 'maintain' && actor.biology) {
      actor.biology.maintenance = clamp01(actor.biology.maintenance + 0.16);
    } else if (card.undeadAction === 'restore') {
      restoreFallenUndead(state, hub.id);
    } else if (card.undeadAction === 'convert') {
      advanceCorpseConversion(state, hub.id, 0.35);
    }
    let grainPreDeducted = 0;
    if (card.grainCost > 0) {
      grainPreDeducted = Math.min(hub.stores.grain, card.grainCost);
      hub.stores.grain = Math.max(0, hub.stores.grain - grainPreDeducted);
    } else if (card.grainCost < 0) {
      // Physical theft / appropriation moves real grain from public stores into hub friction & contraband
      const stolen = Math.min(hub.stores.grain, Math.abs(card.grainCost));
      hub.stores.grain = Math.max(0, hub.stores.grain - stolen);
      actor.disobedienceScore = clamp01((actor.disobedienceScore ?? 0) + 0.09);
      actor.influence = (actor.influence ?? 0) + stolen * 0.15;
    }

    let outcome: NpcActionEvent['outcome'] = 'completed';
    let targetId: string | undefined;
    const neighbors = state.subjects.filter((o) => o.id !== actor.id && o.alive && o.homeHubId === hub.id && dist2(o.pos, actor.pos) < 55);
    const partner = neighbors[0];
    if (partner) targetId = partner.id;

    switch (card.worldEffect) {
      case 'physical-resource': {
        const res = executePhysicalResourceCard(state, card, actor, hub);
        outcome = res.outcome;
        break;
      }
      case 'settlement-economy': {
        const res = executeSettlementEconomyCard(state, card, actor, hub);
        outcome = res.outcome;
        break;
      }
      case 'survival-autonomy': {
        const res = executeSurvivalCard(state, actor, hub, card.id);
        outcome = res.ok ? 'completed' : 'blocked';
        break;
      }
      case 'world-autonomy': {
        const res = executeWorldAutonomyCard(state, actor, hub, card.id);
        outcome = res.ok ? 'completed' : 'blocked';
        break;
      }
      case 'craft-boost':
        if (isPhysicalEconomyEnabled(state)) {
          if (spendPhysicalResource(state, hub, 'timber', 1.5) && spendPhysicalResource(state, hub, 'stone', 0.8)) {
            hub.stores.tools = (hub.stores.tools ?? 0) + 1;
            state.toolsCraftedCount++;
          } else {
            outcome = 'blocked';
          }
        } else {
          hub.stores.tools = (hub.stores.tools ?? 0) + (comboCard ? 2 : 1);
          state.toolsCraftedCount++;
        }
        break;
      case 'work-help':
        if (isPhysicalEconomyEnabled(state)) {
          const ok = boostNpcActivePhysicalTask(state, actor, hub, comboCard ? 0.42 : 0.25);
          if (!ok) outcome = 'blocked';
        } else {
          hub.stores.grain += comboCard ? 1.8 : 1.0;
        }
        if (partner) partner.energy = clamp01(partner.energy + 0.06);
        break;
      case 'rest-recover':
        actor.energy = clamp01(actor.energy + 0.12);
        actor.fatigue = clamp01(actor.fatigue - 0.12);
        break;
      case 'social-gather':
        actor.rzx.limbic.valence = Math.min(1, actor.rzx.limbic.valence + 0.06);
        raiseHubFriction(state, hub.id, -0.02);
        break;
      case 'absurd-stunt':
      case 'absurd-procession':
        actor.rzx.limbic.valence = Math.min(1, actor.rzx.limbic.valence + 0.08);
        if (partner) partner.rzx.limbic.arousal = clamp01(partner.rzx.limbic.arousal + 0.08);
        break;
      case 'cart-prank': {
        const cart = state.carts.find((c) => dist2(c.pos, actor.pos) <= 24);
        if (cart) {
          cart.pos.x += (detRand(state.tick + hashString(actor.id)) - 0.5) * 14;
          cart.pos.z += (detRand(state.tick * 1.7 + hashString(actor.id)) - 0.5) * 14;
          targetId = cart.id;
        } else {
          outcome = 'blocked';
        }
        break;
      }
      case 'tool-hide':
        hub.stores.tools = Math.max(0, (hub.stores.tools ?? 0) - 0.5);
        raiseHubFriction(state, hub.id, 0.02);
        break;
      case 'road-obstacle': {
        const road = state.roads.find((r) => r.fromHubId === hub.id || r.toHubId === hub.id);
        if (road) {
          road.wear = clamp01(road.wear + 0.07);
          if (road.wear >= 0.96) road.blocked = true;
          targetId = road.id;
        }
        break;
      }
      case 'noise-disrupt':
        raiseHubFriction(state, hub.id, 0.02);
        actor.disobedienceScore = clamp01((actor.disobedienceScore ?? 0) + 0.04);
        break;
      case 'rumor-spread':
      case 'meme-tradition':
        if (partner) {
          partner.memories.push({
            id: `mem-card-${state.nextId++}`,
            tick: state.tick,
            channel: 'rumor',
            summary: `${actor.name}: «${card.name}» (${card.memeTag})`,
            sourceId: actor.id,
            confidence: 0.62,
            emotionalCharge: card.category === 'sabotage' ? -0.2 : 0.12,
            salience: 0.55,
            hopCount: 1,
            mutated: true,
          });
          if (partner.memories.length > 24) partner.memories.shift();
        }
        break;
      case 'faction-organize':
        actor.influence = (actor.influence ?? 0) + 0.25;
        break;
      case 'challenge-leader':
      case 'rival-poach':
        raiseHubFriction(state, hub.id, 0.04);
        actor.disobedienceScore = clamp01((actor.disobedienceScore ?? 0) + 0.09);
        actor.influence = (actor.influence ?? 0) + 0.18;
        actor.rzx.limbic.threat = clamp01(actor.rzx.limbic.threat + 0.06);
        break;
      case 'risk-injury':
        actor.energy = clamp01(actor.energy - 0.08);
        if (detRand(state.tick + hashString(actor.id)) < card.risk) outcome = 'backfired';
        break;
      case 'illegal-trade':
        if (hub.stores.grain > 2) {
          hub.stores.grain -= 0.4;
          actor.influence = (actor.influence ?? 0) + 0.2;
        }
        actor.disobedienceScore = clamp01((actor.disobedienceScore ?? 0) + 0.07);
        break;
      case 'personal-project':
        if (hub.stores.timber > 1.5) {
          hub.stores.timber -= 0.4;
          actor.influence = (actor.influence ?? 0) + 0.16;
        }
        break;
      case 'corpse-action':
      case 'cannibalism-action': {
        const corpse = (state.corpses ?? []).find(
          (c) =>
            c.bodyState !== 'DESTROYED_REMAINS' &&
            c.bodyState !== 'REANIMATED' &&
            dist2(c.pos, actor.pos) <= 240,
        );
        if (corpse && card.corpseAction) {
          performCorpseAction(state, corpse.id, card.corpseAction, actor, hub.pos);
        }
        break;
      }
      case 'necromancy-ritual': {
        const corpse = (state.corpses ?? []).find(
          (c) =>
            c.bodyState !== 'DESTROYED_REMAINS' &&
            c.bodyState !== 'REANIMATED' &&
            c.bodyState !== 'BURIED' &&
            dist2(c.pos, actor.pos) <= 260,
        );
        if (corpse) {
          const rRes = attemptReanimation(state, corpse.id, actor, card.undeadFormTarget);
          outcome = rRes.ok ? 'completed' : 'blocked';
        } else {
          outcome = 'blocked';
        }
        break;
      }
      case 'hunting-prey': {
        const herd = (state.preyHerds ?? []).find((h) => h.count > 0);
        if (herd) {
          huntPreyHerd(state, herd, actor, hub);
        }
        break;
      }
      case 'camp-lifecycle': {
        hub.campMobilityScore = clamp01((hub.campMobilityScore ?? 0) + 0.12);
        hub.shelterLevel = clamp01(hub.shelterLevel + 0.04);
        break;
      }
      case 'custodial-action': {
        const custHub = state.hubs.find((h) => h.custodialControl);
        if (custHub?.custodialControl) {
          custHub.custodialControl.lastContactTick = state.tick;
          if (card.custodialAction === 'negotiation' || card.custodialAction === 'appoint_curator') {
            custHub.custodialControl.compliance = clamp01(custHub.custodialControl.compliance + 0.09);
            if (!custHub.custodialControl.curatorIds.includes(actor.id)) {
              custHub.custodialControl.curatorIds.push(actor.id);
            }
          } else if (card.custodialAction === 'intervention' || card.custodialAction === 'recapture') {
            custHub.custodialControl.compliance = clamp01(custHub.custodialControl.compliance + 0.14);
          } else if (card.custodialAction === 'destruction') {
            custHub.lifecycleStatus = 'destroyed';
            custHub.siteType = 'ruins';
            custHub.degradationLevel = 1;
          }
        }
        break;
      }
      case 'battlefield-challenge': {
        const open = (state.battleChallenges ?? []).find((b) => b.status === 'proposed' || b.status === 'countered');
        if (card.warAction === 'propose_site') {
          const enemyHub = state.hubs.find((h) => h.factionId !== actor.factionId);
          if (enemyHub) {
            proposeBattleChallenge(state, hub.id, enemyHub.id, {
              x: Math.round((hub.pos.x + enemyHub.pos.x) * 0.5),
              z: Math.round((hub.pos.z + enemyHub.pos.z) * 0.5),
            });
          }
        } else if (open && card.warAction === 'accept_site') {
          respondToBattleChallenge(state, open.id, 'accept');
        } else if (open && card.warAction === 'reject_site') {
          respondToBattleChallenge(state, open.id, 'reject');
        } else if (open && card.warAction === 'counter_site') {
          respondToBattleChallenge(state, open.id, 'counter', {
            x: open.proposedPos.x + 80,
            z: open.proposedPos.z - 60,
          });
        }
        break;
      }
      case 'territorial-action': {
        if (card.requiresHostileHub) {
          const target = state.hubs.find((h) => h.factionId !== actor.factionId && dist2(h.pos, actor.pos) <= 180);
          if (target) {
            resolveSettlementCaptureOrDestroy(state, target, actor.factionId ?? 'faction-player', actor.species ?? 'human', actor.id);
          }
        } else {
          hub.shelterLevel = clamp01(hub.shelterLevel + 0.03);
        }
        break;
      }
      case 'war-operation': {
        actor.aggression = clamp01((actor.aggression ?? 0.3) + 0.08);
        actor.influence = (actor.influence ?? 0) + 0.08;
        break;
      }
      case 'expedition-mission': {
        actor.experience.explore = (actor.experience.explore ?? 0) + 0.08;
        break;
      }
      case 'prisoner-action':
      case 'caravan-action':
      case 'office-action':
      case 'workshop-action':
      case 'fund-action':
      case 'stash-action':
      case 'trophy-action':
      case 'bone-vault-action':
      case 'watchtower-action':
      case 'project-action':
      case 'herd-action':
      case 'rumor-action':
      case 'obligation-action':
      case 'challenge-action':
      case 'raid-action': {
        executeBoosterCardAction(state, card, actor, hub, partner);
        break;
      }
      case 'species-hostility':
      case 'undead-control': {
        const res = executeSpeciesHostilityAction(state, card, actor, hub, partner);
        outcome = res.outcome;
        break;
      }
    }

    // High-risk/scandalous actions draw real attention from local guards
    if (card.requiresGuardAttention || card.risk >= 0.52) {
      const guard = state.subjects.find((g) => g.alive && g.isGuard && g.homeHubId === hub.id && !g.detainedUntilTick);
      if (guard && detRand(hashString(actor.id) + state.tick * 0.41) > 0.62) {
        outcome = 'guard-intervened';
        state.governance.arrests.push({
          id: `arr-${state.nextId++}`,
          guardId: guard.id,
          suspectId: actor.id,
          hubId: hub.id,
          reason: `Выходка «${card.name}»`,
          startedTick: state.tick,
          status: 'warning',
        });
        enqueueRzxEvent(state, actor, 'obligation_breached', guard.id, card.name);
        enqueueRzxEvent(state, guard, 'action_condition_changed', actor.id, card.name);
      }
    }

    // Card acquisition by observation / meme contagion (§5.2)
    if (partner) {
      if (!partner.actionCardRepertoire) partner.actionCardRepertoire = [];
      if (
        !partner.actionCardRepertoire.includes(card.id) &&
        partner.actionCardRepertoire.length < 48 &&
        detRand(hashString(partner.id) + hashString(card.id) + state.tick * 0.17) > 0.64
      ) {
        partner.actionCardRepertoire.push(card.id);
        state.governance.learnedActionCardsCount = (state.governance.learnedActionCardsCount ?? 0) + 1;
        partner.memories.push({
          id: `mem-learn-${state.nextId++}`,
          tick: state.tick,
          channel: 'episodic',
          summary: `Перенял повадку «${card.name}» от ${actor.name}`,
          sourceId: actor.id,
          confidence: 0.72,
          emotionalCharge: 0.08,
          salience: 0.5,
          hopCount: 1,
          mutated: false,
        });
        if (partner.memories.length > 24) partner.memories.shift();
      }
    }

    if (!actor.rzx.leftChannel.activeConcepts.includes(card.memeTag)) {
      actor.rzx.leftChannel.activeConcepts = [card.memeTag, ...actor.rzx.leftChannel.activeConcepts.slice(0, 2)];
    }

    actor.lastActionCardId = card.id;
    actor.lastActionCardTick = state.tick;
    actor.lastActionCardCombo = comboCard ? `${card.name} + ${comboCard.name}` : undefined;
    if (comboCard) {
      state.governance.comboActionCount = (state.governance.comboActionCount ?? 0) + 1;
    }

    // Refund pre-deducted costs when the physical execution was blocked (never burn resources on failed attempts!)
    if (outcome === 'blocked') {
      actor.energy = Math.max(actor.energy, energyBefore);
      if (grainPreDeducted > 0) hub.stores.grain = Math.max(hub.stores.grain, grainBefore);
    }

    // Wire real FeedbackLoop + per-card learned outcome memory back into RZX!
    const expectedOutcome = clamp01(0.55 + (1 - card.risk) * 0.25);
    const actualOutcome =
      outcome === 'completed' ? 0.78 : outcome === 'guard-intervened' ? 0.18 : outcome === 'blocked' ? 0.22 : 0.5;
    const rewardSignal = actualOutcome - expectedOutcome;
    const prevCardMem = actor.rzx.cardOutcomeMemory?.[card.id] ?? {
      attempts: 0,
      successes: 0,
      failures: 0,
      lastOutcome: 'none',
      lastTick: 0,
    };
    if (!actor.rzx.cardOutcomeMemory) actor.rzx.cardOutcomeMemory = {};
    actor.rzx.cardOutcomeMemory[card.id] = {
      attempts: prevCardMem.attempts + 1,
      successes: prevCardMem.successes + (outcome === 'completed' ? 1 : 0),
      failures: prevCardMem.failures + (outcome === 'blocked' || outcome === 'guard-intervened' ? 1 : 0),
      lastOutcome: outcome,
      lastTick: state.tick,
    };
    const feedbackNote = `карта «${card.name}» → ${outcome}`;
    actor.rzx = applyFeedbackLoop(
      actor.rzx,
      state.tick,
      expectedOutcome,
      actualOutcome,
      feedbackNote,
      state.ablation.feedbackEnabled,
    );
    // Semantic Card -> RZX Psychological Bridge Effect (expands reachable state space & records real transitions)
    actor.rzx = applyCardPsychologicalBridge(state, actor.id, actor.rzx, card, outcome);

    // Stamp real execution outcome & feedback onto the matching audit record (newest is at index 0 via unshift!)
    const auditLog = state.cardAuditLog;
    if (auditLog && auditLog.length > 0) {
      for (let ai = 0; ai < Math.min(16, auditLog.length); ai++) {
        if (auditLog[ai].tick === state.tick && auditLog[ai].subjectId === actor.id && auditLog[ai].cardId === card.id) {
          auditLog[ai].outcome = outcome;
          auditLog[ai].feedback = `${rewardSignal >= 0 ? '+' : ''}${rewardSignal.toFixed(2)} (${feedbackNote})`;
          break;
        }
      }
    }

    state.governance.npcActionLog.push({
      id: `nact-${state.nextId++}`,
      cardId: card.id,
      comboCardId: comboCard?.id,
      actorId: actor.id,
      targetId,
      hubId: hub.id,
      tick: state.tick,
      label: comboCard ? `${card.name} + ${comboCard.name}` : card.name,
      outcome,
      summary: `${actor.name} выполнил «${comboCard ? `${card.name} + ${comboCard.name}` : card.name}»`,
    });
    if (state.governance.npcActionLog.length > 90) state.governance.npcActionLog.shift();
    state.governance.totalNpcActions++;
    subTiming.cardExecution += nowMs() - tExec0;
  }
}

/**
 * Word-of-mouth rumor & local knowledge propagation between neighboring residents.
 * Spreads decrees to uninformed newcomers/migrants and turns conflicting statuses
 * ('active' vs 'revoked') into genuine 'contested' knowledge.
 */
export function stepRumorDecreePropagation(state: WorldState): number {
  if (state.ablation.decreeSystemEnabled === false) return 0;
  let spreadCount = 0;

  for (const hub of state.hubs) {
    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (residents.length < 2) continue;

    for (let i = 0; i < residents.length; i++) {
      const speaker = residents[i];
      const speakerKeys = Object.keys(speaker.decreeKnowledge ?? {});
      if (speakerKeys.length === 0) continue;
      if (detRand(hashString(speaker.id) + state.tick * 0.23) < 0.72) continue;

      const listener = residents.find(
        (other) => other.id !== speaker.id && dist2(other.pos, speaker.pos) < 42,
      );
      if (!listener) continue;
      if (!listener.decreeKnowledge) listener.decreeKnowledge = {};

      const decreeId = speakerKeys[Math.floor(detRand(state.tick + hashString(speaker.id)) * speakerKeys.length)];
      const sk = speaker.decreeKnowledge![decreeId];
      if (!sk || sk.believedStatus === 'unknown') continue;

      const lk = listener.decreeKnowledge[decreeId];
      const distortionGain = state.ablation.decreeDistortionEnabled !== false ? 0.14 : 0;

      if (!lk) {
        listener.decreeKnowledge[decreeId] = {
          decreeId,
          rememberedNumber: sk.rememberedNumber,
          rememberedTitle: sk.rememberedTitle,
          rememberedContent: sk.rememberedContent,
          believedStatus: sk.believedStatus,
          sourceId: speaker.id,
          sourceType: 'rumor',
          confidence: clamp01(sk.confidence * 0.78),
          comprehension: clamp01(sk.comprehension * (1 - distortionGain)),
          receivedTick: state.tick,
          lastReinforcedTick: state.tick,
          memoryIntegrity: clamp01(sk.memoryIntegrity - distortionGain),
          distortionHistory: [...sk.distortionHistory.slice(-3), `слух от ${speaker.name}`],
          relatedRevocationId: sk.relatedRevocationId,
        };
        spreadCount++;
      } else if (
        (lk.believedStatus === 'active' && sk.believedStatus === 'revoked') ||
        (lk.believedStatus === 'revoked' && sk.believedStatus === 'active')
      ) {
        lk.believedStatus = 'contested';
        lk.confidence = clamp01(Math.min(lk.confidence, 0.52));
        lk.lastReinforcedTick = state.tick;
        lk.distortionHistory = [...lk.distortionHistory.slice(-3), `противоречие с ${speaker.name}`];
        spreadCount++;
      } else if (lk.believedStatus === sk.believedStatus) {
        lk.confidence = clamp01(lk.confidence + 0.04);
        lk.lastReinforcedTick = state.tick;
      }
      if (spreadCount >= 18) return spreadCount;
    }
  }
  return spreadCount;
}

/**
 * Alternative informal leadership emergence from autonomous NPC action cards (§9).
 * High informal influence + disobedience lets a resident publicly challenge the hub leader,
 * shifting leadership or spawning a rival local decree if the incumbent is weak/weary.
 */
export function stepInformalInfluence(state: WorldState): number {
  if (state.ablation.decreeSystemEnabled === false) return 0;
  let challenges = 0;

  for (const hub of state.hubs) {
    const residents = state.subjects.filter(
      (s) => s.alive && s.homeHubId === hub.id && !s.detainedUntilTick,
    );
    if (residents.length < 3) continue;

    const incumbent = hub.leaderId ? residents.find((s) => s.id === hub.leaderId) : undefined;
    const incumbentInfluence = incumbent?.influence ?? 0;

    const challenger = residents
      .filter((s) => s.id !== hub.leaderId && !s.isGuard)
      .sort((a, b) => (b.influence ?? 0) - (a.influence ?? 0))[0];
    if (!challenger) continue;

    const cInf = challenger.influence ?? 0;
    const cDis = challenger.disobedienceScore ?? 0;
    if (cInf < 1.25 || cDis < 0.4 || cInf < incumbentInfluence + 0.35) continue;

    challenges++;
    state.governance.informalChallengesCount = (state.governance.informalChallengesCount ?? 0) + 1;
    raiseHubFriction(state, hub.id, 0.09);

    const incumbentWeak = !incumbent || incumbent.energy < 0.38 || incumbent.rzx.limbic.threat > 0.65;
    if (incumbentWeak) {
      hub.leaderId = challenger.id;
      challenger.influence = Math.max(0.4, cInf * 0.55);
      challenger.disobedienceScore = Math.max(0.1, cDis * 0.5);
      pushGovCausal(
        state,
        'conflict',
        `Неформальный лидер ${challenger.name} сместил прежнего старосту в «${hub.name}» (влияние ${cInf.toFixed(2)}).`,
        hub.pos,
        incumbent ? [challenger.id, incumbent.id] : [challenger.id],
        'Смена власти через накопленное влияние NPC-карточек',
      );
      const hand = drawDecreeHand(state, challenger.id, 'own-hub', hub.id, true);
      if (hand.length > 0 && state.governance.decrees.filter((d) => d.status !== 'revoked' && d.status !== 'expired').length < 22) {
        issueDecree(state, hand[0].cardId, challenger.id, 'own-hub', hub.id);
      }
    } else {
      challenger.influence = Math.max(0.3, cInf * 0.72);
      incumbent.rzx.limbic.threat = clamp01(incumbent.rzx.limbic.threat + 0.08);
      pushGovCausal(
        state,
        'conflict',
        `Соперник ${challenger.name} бросил вызов старосте ${incumbent.name} в «${hub.name}» (влияние ${cInf.toFixed(2)}).`,
        hub.pos,
        [challenger.id, incumbent.id],
        'Конкуренция неформальных лидеров',
      );
    }
  }
  return challenges;
}

/**
 * Main governance tick integrated into WorldState stepWorld().
 */
export function stepGovernanceSystem(state: WorldState, dt: number): void {
  if (state.ablation.decreeSystemEnabled === false) return;

  for (const tx of state.governance.transmissions) {
    if (tx.status !== 'in_transit' && tx.status !== 'delayed' && tx.status !== 'oral_fallback') continue;

    const fromHub = state.hubs.find((h) => h.id === tx.fromHubId);
    const toHub = state.hubs.find((h) => h.id === tx.toHubId);
    if (!fromHub || !toHub) {
      tx.status = 'lost';
      continue;
    }

    const totalDist = Math.max(12, dist2(fromHub.pos, toHub.pos));
    const wear = estimateRoadWearBetween(state, tx.fromHubId, tx.toHubId);
    let speed = computeCourierSpeed(state, tx.fromHubId, tx.toHubId, tx.kind === 'revocation' ? 0.92 : 0.2);

    // Physical courier perils: ambush near active skirmish, storm delays, lost document → oral fallback
    if (tx.progress > 0.2 && tx.progress < 0.85) {
      const nearSkirmish = (state.skirmishes ?? []).some(
        (sk) => sk.endsTick > state.tick && dist2(sk.location, tx.pos) < 85,
      );
      if (nearSkirmish && detRand(hashString(tx.id) + state.tick * 0.61) > 0.93) {
        tx.status = 'intercepted';
        state.governance.couriersLostCount = (state.governance.couriersLostCount ?? 0) + 1;
        pushGovCausal(state, 'conflict', `Гонец с ${tx.kind === 'revocation' ? 'отменой' : 'указом'} №${tx.claimedNumber} перехвачен у очага боя.`, tx.pos, tx.courierId ? [tx.courierId] : [], 'Перехват гонца в пути');
        continue;
      }
      if (state.ablation.decreeDistortionEnabled !== false && wear >= 0.72 && (state.weather === 'rain' || state.weather === 'snow')) {
        if (!tx.isOralFallback && detRand(hashString(tx.id) + state.tick * 0.31) > 0.96) {
          tx.status = 'oral_fallback';
          tx.isOralFallback = true;
          tx.distortionLevel = clamp01(tx.distortionLevel + 0.28);
          if (detRand(hashString(tx.id) + 19) > 0.65 && tx.claimedNumber > 1) {
            tx.claimedNumber += detRand(hashString(tx.id) + 41) > 0.5 ? 1 : -1;
            tx.claimedNumberConfusion = true;
          }
          pushGovCausal(state, 'communication', `Грамота №${tx.claimedNumber} подмокла в непогоду — гонец несёт лишь устный пересказ.`, tx.pos, tx.courierId ? [tx.courierId] : [], 'Потеря носителя и устная передача');
        } else if (tx.status === 'in_transit' && detRand(hashString(tx.id) + state.tick * 0.29) > 0.94) {
          tx.status = 'delayed';
        }
      }
    }

    if (tx.status === 'delayed') speed *= 0.55;
    tx.speed = speed;
    tx.progress = Math.min(1, tx.progress + (speed * Math.max(0.25, dt)) / totalDist);
    tx.pos.x = fromHub.pos.x + (toHub.pos.x - fromHub.pos.x) * tx.progress;
    tx.pos.z = fromHub.pos.z + (toHub.pos.z - fromHub.pos.z) * tx.progress;

    if (state.ablation.decreeDistortionEnabled !== false) {
      tx.distortionLevel = clamp01(tx.distortionLevel + (wear * 0.015 + (state.weather === 'rain' ? 0.018 : 0.004)));
    }

    if (tx.progress < 1) continue;

    tx.status = 'delivered';
    const decree = state.governance.decrees.find((d) => d.id === tx.decreeId);
    if (!decree) continue;

    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === toHub.id);
    const leader = state.subjects.find((s) => s.id === toHub.leaderId && s.alive) ?? residents[0];

    if (tx.kind === 'revocation') {
      // Autonomous / distrustful local leader may REFUSE to recognize revocation!
      const leaderRefuses =
        leader &&
        leader.id !== tx.issuerId &&
        leader.rzx.limbic.threat > 0.6 &&
        (leader.disobedienceScore ?? 0) > 0.35 &&
        detRand(hashString(leader.id) + hashString(tx.id)) > 0.45;

      if (leaderRefuses) {
        decree.status = 'contested';
        decree.distortionNote = `${leader.name} в «${toHub.name}» отказался признать отмену №${decree.number}`;
        for (const s of residents) {
          const halfAccept = detRand(hashString(s.id) + state.tick) > 0.5;
          interpretDecreeForSubject(
            state,
            decree,
            s,
            halfAccept ? 'rumor' : 'courier',
            halfAccept,
            clamp01(tx.distortionLevel + 0.25),
            tx.revocationId,
          );
        }
        pushGovCausal(state, 'conflict', `Наместник ${leader.name} в «${toHub.name}» отверг отмену указа №${decree.number} — жители разделились.`, toHub.pos, [leader.id], 'Отказ наместника признавать отмену');
      } else {
        if (!decree.revokedHubIds.includes(toHub.id)) decree.revokedHubIds.push(toHub.id);
        for (const s of residents) {
          interpretDecreeForSubject(state, decree, s, tx.isOralFallback ? 'rumor' : 'courier', true, tx.distortionLevel, tx.revocationId);
        }
        const stillActive = decree.enforcedHubIds.some((hid) => !decree.revokedHubIds.includes(hid));
        decree.status = stillActive ? 'partially_revoked' : 'revoked';
        pushGovCausal(state, 'mandate', `Отмена указа №${decree.number} достигла «${toHub.name}»${tx.isOralFallback ? ' (устно)' : ''}.`, toHub.pos, tx.courierId ? [tx.courierId] : []);

        // Cascade revocation forwarding to subordinate same-faction / vassal hubs (ADDENDUM §10)
        if (leader && !tx.isOralFallback) {
          const subordinateHubs = state.hubs.filter(
            (h) =>
              h.id !== toHub.id &&
              h.id !== tx.fromHubId &&
              h.factionId === toHub.factionId &&
              decree.enforcedHubIds.includes(h.id) &&
              !decree.revokedHubIds.includes(h.id) &&
              !state.governance.transmissions.some(
                (other) =>
                  other.kind === 'revocation' &&
                  other.decreeId === decree.id &&
                  other.toHubId === h.id &&
                  (other.status === 'in_transit' || other.status === 'delayed' || other.status === 'oral_fallback'),
              ),
          );
          for (const subHub of subordinateHubs.slice(0, 2)) {
            const dSub = Math.max(18, dist2(toHub.pos, subHub.pos));
            const spd = computeCourierSpeed(state, toHub.id, subHub.id, 0.85);
            const fwdCourier = pickAvailableCourier(state, toHub.id);
            state.governance.transmissions.push({
              id: `rtx-casc-${state.nextId++}`,
              kind: 'revocation',
              decreeId: decree.id,
              revocationId: tx.revocationId,
              claimedNumber: tx.claimedNumber,
              title: `Каскадная отмена указа №${tx.claimedNumber}`,
              payloadText: `Наместник ${leader.name} пересылает отмену указа №${tx.claimedNumber} в «${subHub.name}».`,
              issuerId: leader.id,
              courierId: fwdCourier?.id,
              fromHubId: toHub.id,
              toHubId: subHub.id,
              pos: { x: toHub.pos.x, z: toHub.pos.z },
              speed: spd,
              progress: 0,
              startedTick: state.tick,
              etaTicks: Math.max(2, Math.round(dSub / spd)),
              status: 'in_transit',
              distortionLevel: clamp01(tx.distortionLevel + 0.06),
            });
            state.governance.cascadeRevocationsCount = (state.governance.cascadeRevocationsCount ?? 0) + 1;
          }

          // Revocation as source of a compensating local order (ADDENDUM §11)
          if (
            decree.violationsCount >= 1 &&
            leader.id !== decree.issuerId &&
            toHub.id !== getCastleHub(state)?.id &&
            detRand(hashString(leader.id) + hashString(decree.id) + state.tick * 0.13) > 0.72 &&
            state.governance.decrees.filter((d) => d.status !== 'revoked' && d.status !== 'expired').length < 22
          ) {
            const compHand = drawDecreeHand(state, leader.id, 'own-hub', toHub.id, true);
            if (compHand.length > 0) {
              const comp = issueDecree(state, compHand[0].cardId, leader.id, 'own-hub', toHub.id);
              if (comp) {
                pushGovCausal(
                  state,
                  'mandate',
                  `После отмены №${decree.number} наместник ${leader.name} в «${toHub.name}» издал замещающий местный указ №${comp.number}.`,
                  toHub.pos,
                  [leader.id],
                  'Отмена как источник новых локальных указов',
                );
              }
            }
          }
        }
      }
    } else {
      if (tx.kind === 'clarification' && decree.revisionKind === 'suspend' && decree.revisionOfId) {
        const parent = state.governance.decrees.find((d) => d.id === decree.revisionOfId);
        if (parent && !parent.revokedHubIds.includes(toHub.id)) {
          parent.revokedHubIds.push(toHub.id);
        }
      }
      if (decree.revokedHubIds.includes(toHub.id)) {
        decree.status = 'contested';
        decree.distortionNote = `В «${toHub.name}» отмена опередила сам указ`;
      } else {
        if (!decree.enforcedHubIds.includes(toHub.id)) decree.enforcedHubIds.push(toHub.id);
        decree.status = decree.enforcedHubIds.length > 1 ? 'actively_enforced' : 'partially_enforced';
      }

      if (tx.distortionLevel > decree.distortionSeverity) {
        decree.distortionSeverity = tx.distortionLevel;
      }

      for (const s of residents) {
        interpretDecreeForSubject(state, decree, s, tx.isOralFallback ? 'rumor' : 'courier', false, tx.distortionLevel);
        enqueueRzxEvent(state, s, 'decree_received', tx.issuerId, `Указ №${decree.number}`);
      }

      if (
        leader &&
        leader.id !== decree.issuerId &&
        !decree.revokedHubIds.includes(toHub.id) &&
        toHub.factionId === decree.issuerFactionId &&
        detRand(hashString(leader.id) + state.tick + hashString(decree.id)) > 0.68
      ) {
        maybeCreateDerivedLocalDecree(state, leader, decree, toHub);
      }
    }
  }

  if (state.governance.transmissions.length > 120) {
    state.governance.transmissions = state.governance.transmissions.filter(
      (t) => t.status !== 'delivered' || state.tick - t.startedTick < 120,
    );
  }

  if (state.tick % 10 === 0) {
    for (const dec of state.governance.decrees) {
      if (dec.expiresTick && state.tick >= dec.expiresTick && dec.status !== 'revoked' && dec.status !== 'expired') {
        dec.status = 'expired';
      }
    }
    const keep = getCastleHub(state);
    for (const hub of state.hubs) {
      const mods = getActiveDecreeModifiersForHub(state, hub.id);
      if (mods.taxGrainPerTick > 0 && hub.stores.grain > 4 && keep && hub.id !== keep.id) {
        const take = Math.min(hub.stores.grain * 0.04, mods.taxGrainPerTick);
        hub.stores.grain -= take;
        keep.stores.grain += take * 0.85;
      }
      if (mods.trustDriftDelta < 0) {
        raiseHubFriction(state, hub.id, Math.abs(mods.trustDriftDelta) * 0.08);
      }
    }
  }

  if (state.tick - state.governance.lastNpcDecreeTick >= 48) {
    state.governance.lastNpcDecreeTick = state.tick;
    const leaders = state.hubs
      .map((h) => (h.leaderId ? state.subjects.find((s) => s.id === h.leaderId && s.alive && !s.detainedUntilTick) : undefined))
      .filter((s): s is Subject => Boolean(s));
    if (leaders.length > 0 && state.governance.decrees.filter((d) => d.status !== 'revoked' && d.status !== 'expired').length < 18) {
      const leader = leaders[Math.floor(detRand(state.tick * 0.37 + state.seed) * leaders.length)];
      const hand = drawDecreeHand(state, leader.id, 'own-hub', leader.homeHubId, true);
      if (hand.length > 0) {
        issueDecree(state, hand[0].cardId, leader.id, 'own-hub', leader.homeHubId);
      }
    }
  }

  if (state.tick - (state.governance.lastRumorPropTick ?? 0) >= 12) {
    state.governance.lastRumorPropTick = state.tick;
    stepRumorDecreePropagation(state);
  }

  if (state.tick - (state.governance.lastInfluenceCheckTick ?? 0) >= 56) {
    state.governance.lastInfluenceCheckTick = state.tick;
    stepInformalInfluence(state);
  }

  stepGuardInstitution(state);
  stepNpcActionCards(state);
}

/**
 * Full diagnostic trace for a decree — used in UI inspector & causal tests.
 */
export function inspectDecreeTrace(state: WorldState, decreeId: string) {
  const decree = state.governance.decrees.find((d) => d.id === decreeId);
  if (!decree) return null;
  const transmissions = state.governance.transmissions.filter((t) => t.decreeId === decreeId);
  const revocations = state.governance.revocations.filter((r) => r.targetDecreeId === decreeId);
  const derived = state.governance.decrees.filter((d) => d.parentDecreeId === decreeId);
  const obligations = state.governance.obligations.filter((o) => o.decreeId === decreeId);
  const arrests = state.governance.arrests.filter((a) => a.decreeId === decreeId);
  return { decree, transmissions, revocations, derived, obligations, arrests };
}

export { NPC_ACTION_CARDS };
