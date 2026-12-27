/**
 * RZX SIMULATION OBSERVATORY — Card RZX Activation Profile Builder
 *
 * Strictly READ-ONLY: exposes the REAL parameters, weights, thresholds,
 * mandatory preconditions, RZX conditions, score decomposition, non-activation
 * breakdown, and parameter provenance used by `evaluateUnifiedNpcCardScore` and
 * `stepNpcActionCards` in `src/sim/governance.ts`.
 *
 * Zero mutation to WorldState, PRNG, or card weights.
 * Zero invented parameters: operators not directly summed by the current
 * unified scorer are explicitly marked `inDirectFormula: false`.
 */

import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type CardSelectionAuditRecord,
  type NpcActionCardDefinition,
  type SettlementHub,
  type Subject,
  type WorldState,
} from './types';

export type CardParamKind =
  | 'npc_state'
  | 'card_threshold'
  | 'rzx_weight'
  | 'context_coef'
  | 'cooldown'
  | 'cost'
  | 'physical_cond'
  | 'metadata';

export interface CardRzxParameterRow {
  id: string;
  name: string;
  kind: CardParamKind;
  inDirectFormula: boolean;
  currentValue: number | string | boolean;
  npcAvgValue?: number;
  range: string;
  minThreshold?: number | string;
  maxThreshold?: number | string;
  target?: string;
  direction: 'positive' | 'negative' | 'gating' | 'metadata';
  weight: number;
  coeff: number;
  normalizedValue?: number;
  contribution?: number;
  activatesWhen: string;
  suppressesWhen: string;
  source: string;
  editableWithoutCode: boolean;
  scope: 'global' | 'card' | 'species';
  affectedSystems: string[];
}

export interface CardConditionCheck {
  group: 'mandatory' | 'rzx' | 'threshold' | 'selection';
  parameter: string;
  operator: string;
  threshold: string;
  actualValue: string;
  result: 'TRUE' | 'FALSE' | 'PARTIAL' | 'NOT_INSTRUMENTED';
  detail: string;
}

export interface CardScoreDecompositionRow {
  axis: 'necessity' | 'significance' | 'variety' | 'total';
  parameter: string;
  npcValue: string;
  conditionOrTarget: string;
  weight: number;
  contribution: number;
  status: 'OBSERVED' | 'ESTIMATED_LIVE' | 'NOT_INSTRUMENTED';
}

export interface CardNonActivationSummary {
  neverAvailableReason?: string;
  becameAvailableNotConsidered: number;
  consideredLostCompetition: number;
  wonSelection: number;
  executedObserved: number;
  interruptedOrBlocked: number;
  rejectReasons: Record<string, number>;
  observability: 'OBSERVED' | 'PARTIAL' | 'NOT_INSTRUMENTED';
  note: string;
}

export interface CardParameterHistoryEntry {
  version: string;
  atIso: string;
  source: string;
  note: string;
}

export interface CardRzxActivationProfile {
  cardId: string;
  formula: string;
  necessityFormula: string;
  significanceFormula: string;
  varietyFormula: string;
  parameters: CardRzxParameterRow[];
  mandatoryConditions: CardConditionCheck[];
  rzxConditions: CardConditionCheck[];
  thresholdConditions: CardConditionCheck[];
  selectionConditions: CardConditionCheck[];
  scoreBreakdown: CardScoreDecompositionRow[];
  observedScores?: {
    samples: number;
    avgNecessity: number;
    avgSignificance: number;
    avgVariety: number;
    avgFinalWeight: number;
    avgRzxResonance: number;
    repeatRate: number;
  };
  nonActivation: CardNonActivationSummary;
  recalibrationTargets: string[];
  parameterHistory: CardParameterHistoryEntry[];
}

export interface WorldCardEvalContext {
  aliveCount: number;
  avgEnergy: number;
  avgThreat: number;
  avgTokenActivation: Record<string, number>;
  modeDistribution: Record<string, number>;
  dominantMode: string;
  lowEnergyNpcCount: number;
  lowGrainHubCount: number;
  lowMatHubCount: number;
  avgHubGrain: number;
  avgHubTimber: number;
  avgHubStone: number;
  speciesCounts: Record<string, number>;
  guardAliveCount: number;
  cartCount: number;
  corpseCount: number;
  battlefieldCount: number;
  cemeteryCount: number;
  fortCount: number;
  warRelationsCount: number;
  custodialCount: number;
  activeConceptHits: Map<string, number>;
  configVersion: string;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export function buildWorldCardEvalContext(state: WorldState, alive: Subject[]): WorldCardEvalContext {
  const n = Math.max(1, alive.length);
  let energySum = 0;
  let threatSum = 0;
  let lowEnergyNpcCount = 0;
  let guardAliveCount = 0;
  const avgTokenActivation: Record<string, number> = {};
  for (const tok of RESONANT_TOKEN_IDS) avgTokenActivation[tok] = 0;
  const modeDistribution: Record<string, number> = {};
  for (const m of RZX_MODES) modeDistribution[m] = 0;
  const speciesCounts: Record<string, number> = {};
  const activeConceptHits = new Map<string, number>();

  for (const s of alive) {
    energySum += s.energy;
    threatSum += s.rzx.limbic.threat;
    if (s.energy < 0.42) lowEnergyNpcCount += 1;
    if (s.isGuard) guardAliveCount += 1;
    const sp = s.species ?? 'human';
    speciesCounts[sp] = (speciesCounts[sp] ?? 0) + 1;
    modeDistribution[s.rzx.mode] = (modeDistribution[s.rzx.mode] ?? 0) + 1;
    for (const tok of RESONANT_TOKEN_IDS) {
      avgTokenActivation[tok] += s.rzx.tokens[tok]?.activation ?? 0;
    }
    for (const concept of s.rzx.leftChannel.activeConcepts) {
      const k = concept.toLowerCase();
      activeConceptHits.set(k, (activeConceptHits.get(k) ?? 0) + 1);
    }
  }
  for (const tok of RESONANT_TOKEN_IDS) {
    avgTokenActivation[tok] = r3(avgTokenActivation[tok] / n);
  }
  let dominantMode: string = RZX_MODES[0];
  let dominantModeCount = -1;
  for (const m of RZX_MODES) {
    if ((modeDistribution[m] ?? 0) > dominantModeCount) {
      dominantMode = m;
      dominantModeCount = modeDistribution[m] ?? 0;
    }
  }

  const hubs: SettlementHub[] = state.hubs;
  const hn = Math.max(1, hubs.length);
  let lowGrainHubCount = 0;
  let lowMatHubCount = 0;
  let grainSum = 0;
  let timberSum = 0;
  let stoneSum = 0;
  for (const h of hubs) {
    grainSum += h.stores.grain;
    timberSum += h.stores.timber;
    stoneSum += h.stores.stone;
    if (h.stores.grain < 22) lowGrainHubCount += 1;
    if (h.stores.timber < 10 || h.stores.stone < 8) lowMatHubCount += 1;
  }

  const pa = state.politicsAndArmies as
    | { relations?: Record<string, { tags: string[] }>; fortifications?: Array<unknown> }
    | undefined;
  const warRelationsCount = pa?.relations
    ? Object.values(pa.relations).filter((r) => r.tags.includes('war') || r.tags.includes('hostility')).length
    : 0;

  return {
    aliveCount: alive.length,
    avgEnergy: r3(energySum / n),
    avgThreat: r3(threatSum / n),
    avgTokenActivation,
    modeDistribution,
    dominantMode,
    lowEnergyNpcCount,
    lowGrainHubCount,
    lowMatHubCount,
    avgHubGrain: r3(grainSum / hn),
    avgHubTimber: r3(timberSum / hn),
    avgHubStone: r3(stoneSum / hn),
    speciesCounts,
    guardAliveCount,
    cartCount: state.carts.length,
    corpseCount: state.corpses?.length ?? 0,
    battlefieldCount: state.battlefields?.length ?? 0,
    cemeteryCount: state.cemeteries?.length ?? 0,
    fortCount: pa?.fortifications?.length ?? 0,
    warRelationsCount,
    custodialCount: state.hubs.filter((h) => Boolean(h.custodialControl)).length,
    activeConceptHits,
    configVersion: `freq:${state.freqLab?.config.presetId ?? 'balanced'}`,
  };
}

export interface CardAuditRollup {
  evaluated: number;
  selected: number;
  repeat: number;
  rejected: number;
  rejectReasons: Record<string, number>;
  necessitySum: number;
  necessityCount: number;
  significanceSum: number;
  significanceCount: number;
  varietySum: number;
  varietyCount: number;
  weightSum: number;
  rzxResonanceSum: number;
  executedCount: number;
  blockedOrFailedCount: number;
  records: CardSelectionAuditRecord[];
}

export function buildCardRzxActivationProfile(
  card: NpcActionCardDefinition,
  ctx: WorldCardEvalContext,
  rollup: CardAuditRollup | undefined,
  capturedAtIso: string,
): CardRzxActivationProfile {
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

  const parameters: CardRzxParameterRow[] = [];

  // 1. Resonant Token affinities (real formula weight: 0.48 / 6 = 0.08 each)
  const tokWeight = 0.48 / RESONANT_TOKEN_IDS.length;
  let estTokDot = 0;
  for (const tok of RESONANT_TOKEN_IDS) {
    const aff = card.rzxProfile.tokenAffinity[tok] ?? 0;
    const npcAct = ctx.avgTokenActivation[tok] ?? 0;
    const contrib = npcAct * aff * tokWeight * 0.36; // contribution to finalWeight via significance(0.36)
    estTokDot += npcAct * aff;
    parameters.push({
      id: `token:${tok}`,
      name: `Токен ${tok}`,
      kind: 'rzx_weight',
      inDirectFormula: true,
      currentValue: aff,
      npcAvgValue: npcAct,
      range: '0.02..0.98',
      direction: 'positive',
      weight: r3(tokWeight),
      coeff: r3(aff),
      normalizedValue: r3(npcAct * aff),
      contribution: r3(contrib),
      activatesWhen: `Повышает significance при высокой активации токена NPC`,
      suppressesWhen: `Низкая активация токена (< 0.25) ослабляет вклад в score`,
      source: 'src/sim/actionCards.ts (card.rzxProfile.tokenAffinity)',
      editableWithoutCode: false,
      scope: card.factionProfile ? 'species' : 'card',
      affectedSystems: ['action_cards', 'rzx_core'],
    });
  }
  const estTokAvg = estTokDot / RESONANT_TOKEN_IDS.length;

  // 2. RZX Mode affinities (real formula weight: 0.28 in significance)
  const domModeAff = card.rzxProfile.modeAffinity[ctx.dominantMode as keyof typeof card.rzxProfile.modeAffinity] ?? 0.35;
  for (const mode of RZX_MODES) {
    const aff = card.rzxProfile.modeAffinity[mode] ?? 0.35;
    const share = ctx.aliveCount > 0 ? (ctx.modeDistribution[mode] ?? 0) / ctx.aliveCount : 0;
    parameters.push({
      id: `mode:${mode}`,
      name: `Режим RZX ${mode}`,
      kind: 'rzx_weight',
      inDirectFormula: true,
      currentValue: aff,
      npcAvgValue: r3(share),
      range: '0.02..0.98',
      direction: 'positive',
      weight: 0.28,
      coeff: r3(aff),
      normalizedValue: r3(aff * share),
      contribution: r3(aff * 0.28 * 0.36 * share),
      activatesWhen: `actor.rzx.mode === '${mode}' (активно у ${Math.round(share * 100)}% живых NPC)`,
      suppressesWhen: `Иной активный режим NPC использует другой коэффициент modeAffinity`,
      source: 'src/sim/actionCards.ts (card.rzxProfile.modeAffinity)',
      editableWithoutCode: false,
      scope: card.factionProfile ? 'species' : 'card',
      affectedSystems: ['action_cards', 'rzx_core'],
    });
  }

  // 3. Global dynamic scoring thresholds (verified from src/sim/governance.ts:1712-1800)
  parameters.push(
    {
      id: 'threshold:low_energy',
      name: 'Порог низкой энергии NPC (lowEnergy)',
      kind: 'card_threshold',
      inDirectFormula: true,
      currentValue: 0.42,
      npcAvgValue: ctx.avgEnergy,
      range: '0..1',
      maxThreshold: 0.42,
      direction: isFoodCard ? 'positive' : card.energyCost > 0.1 ? 'negative' : 'metadata',
      weight: isFoodCard ? 0.44 : card.energyCost > 0.1 ? -0.18 : 0,
      coeff: 0.46,
      activatesWhen: isFoodCard
        ? 'actor.energy < 0.42 или hub.grain < 22 → necessity +0.44'
        : card.energyCost > 0.1
          ? 'НЕ усиливает; при energy < 0.42 штрафует necessity -0.18'
          : 'Не влияет напрямую на эту карточку',
      suppressesWhen: !isFoodCard && card.energyCost > 0.1 ? 'actor.energy < 0.42 и card.energyCost > 0.1' : '—',
      source: 'src/sim/governance.ts:1714 (hardcoded)',
      editableWithoutCode: false,
      scope: 'global',
      affectedSystems: ['action_cards', 'survival_biology'],
    },
    {
      id: 'threshold:food_low',
      name: 'Порог дефицита зерна в хабе (foodLow)',
      kind: 'card_threshold',
      inDirectFormula: true,
      currentValue: 22,
      npcAvgValue: ctx.avgHubGrain,
      range: '0..200+',
      maxThreshold: 22,
      direction: isFoodCard ? 'positive' : 'negative',
      weight: isFoodCard ? 0.44 : card.energyCost > 0.1 ? -0.18 : 0,
      coeff: 0.46,
      activatesWhen: 'hub.stores.grain < 22 → necessity +0.44 (пищевые/отдых)',
      suppressesWhen: 'hub.stores.grain < 22 и card.energyCost > 0.1 → necessity -0.18',
      source: 'src/sim/governance.ts:1715 (hardcoded)',
      editableWithoutCode: false,
      scope: 'global',
      affectedSystems: ['action_cards', 'physical_economy'],
    },
    {
      id: 'threshold:mat_low',
      name: 'Порог дефицита стройматериалов (matLow)',
      kind: 'card_threshold',
      inDirectFormula: true,
      currentValue: 'timber<10 || stone<8',
      npcAvgValue: r3(Math.min(ctx.avgHubTimber, ctx.avgHubStone)),
      range: '0..200+',
      maxThreshold: 'timber<10 || stone<8',
      direction: card.category === 'craft' || card.worldEffect === 'work-help' || card.worldEffect === 'craft-boost' ? 'positive' : 'metadata',
      weight: card.category === 'craft' || card.worldEffect === 'work-help' || card.worldEffect === 'craft-boost' ? 0.28 : 0,
      coeff: 0.46,
      activatesWhen: 'hub.timber < 10 или hub.stone < 8 → necessity +0.28 (ремесло/помощь)',
      suppressesWhen: '—',
      source: 'src/sim/governance.ts:1716 (hardcoded)',
      editableWithoutCode: false,
      scope: 'global',
      affectedSystems: ['action_cards', 'physical_economy'],
    },
    {
      id: 'threshold:limbic_threat',
      name: 'Порог угрозы limbic.threat',
      kind: 'card_threshold',
      inDirectFormula: true,
      currentValue: 0.6,
      npcAvgValue: ctx.avgThreat,
      range: '0..1',
      minThreshold: 0.6,
      direction: card.category === 'risk' || card.category === 'competition' || isMilitaryCard ? 'positive' : 'metadata',
      weight: card.category === 'risk' || card.category === 'competition' || isMilitaryCard ? 0.16 : 0,
      coeff: 0.46,
      activatesWhen: 'actor.rzx.limbic.threat > 0.6 → necessity +0.16 (risk/competition/military)',
      suppressesWhen: 'threat <= 0.6 — бонус не начисляется',
      source: 'src/sim/governance.ts:1771 (hardcoded)',
      editableWithoutCode: false,
      scope: 'global',
      affectedSystems: ['action_cards', 'rzx_core'],
    },
    {
      id: 'card:cooldownTicks',
      name: 'Кулдаун карточки (cooldownTicks)',
      kind: 'cooldown',
      inDirectFormula: true,
      currentValue: card.cooldownTicks,
      range: '1..200+ тик',
      maxThreshold: 120,
      direction: 'negative',
      weight: 0.12,
      coeff: r3(clamp01(1 - card.cooldownTicks / 120)),
      normalizedValue: r3(clamp01(1 - card.cooldownTicks / 120)),
      contribution: r3(clamp01(1 - card.cooldownTicks / 120) * 0.12 * 0.18),
      activatesWhen: 'actor.actionCooldowns[card.id] <= state.tick',
      suppressesWhen: 'Пока cooldown не истёк, карточка полностью отфильтрована',
      source: 'src/sim/actionCards.ts + governance.ts:1795',
      editableWithoutCode: true, // multiplied globally by freqLab.config.cardCooldownMultiplier
      scope: 'card',
      affectedSystems: ['action_cards', 'frequency_lab'],
    },
    {
      id: 'card:energyCost',
      name: 'Стоимость энергии (energyCost)',
      kind: 'cost',
      inDirectFormula: true,
      currentValue: card.energyCost,
      range: '-0.2..0.5',
      maxThreshold: 0.1,
      direction: card.energyCost < 0 ? 'positive' : 'negative',
      weight: card.energyCost > 0.1 ? -0.18 : card.energyCost < 0 ? 0.44 : 0,
      coeff: 0.46,
      activatesWhen: card.energyCost < 0 ? 'Считается восстанавливающей (isFoodCard) при голоде' : 'Обычная стоимость при исполнении',
      suppressesWhen: card.energyCost > 0.1 ? 'Штраф necessity -0.18 при lowEnergy || foodLow' : '—',
      source: 'src/sim/actionCards.ts',
      editableWithoutCode: false,
      scope: 'card',
      affectedSystems: ['action_cards', 'survival_biology'],
    },
    {
      id: 'card:grainCost',
      name: 'Стоимость зерна (grainCost)',
      kind: 'cost',
      inDirectFormula: false,
      currentValue: card.grainCost,
      npcAvgValue: ctx.avgHubGrain,
      range: '-2..10',
      direction: 'gating',
      weight: 0,
      coeff: 0,
      activatesWhen: 'Достаточно зерна при физическом исполнении карточки',
      suppressesWhen: 'Дефицит зерна блокирует эффект при исполнении',
      source: 'src/sim/actionCards.ts',
      editableWithoutCode: false,
      scope: 'card',
      affectedSystems: ['action_cards', 'physical_economy'],
    },
  );

  // 4. Card metadata fields NOT directly summed in evaluateUnifiedNpcCardScore (marked honestly!)
  const metaPairs: Array<[string, string, number]> = [
    ['risk', 'Риск карточки (risk)', card.risk],
    ['disruption', 'Нарушение порядка (disruption)', card.disruption],
    ['absurdity', 'Абсурдность (absurdity)', card.rzxProfile.absurdity],
    ['rarity', 'Редкость (rarity)', card.rzxProfile.rarity],
    ['ambiguity', 'Двусмысленность (ambiguity)', card.rzxProfile.ambiguity],
    ['enforcementComplexity', 'Сложность исполнения', card.rzxProfile.enforcementComplexity],
    ['institutionalLoad', 'Институциональная нагрузка', card.rzxProfile.institutionalLoad],
    ['socialDisruption', 'Социальное возмущение', card.rzxProfile.socialDisruption],
    ['reversibility', 'Обратимость (reversibility)', card.rzxProfile.reversibility],
  ];
  for (const [id, name, val] of metaPairs) {
    parameters.push({
      id: `meta:${id}`,
      name,
      kind: 'metadata',
      inDirectFormula: false,
      currentValue: val,
      range: '0..1',
      direction: 'metadata',
      weight: 0,
      coeff: 0,
      activatesWhen: 'Используется при генерации token/mode affinity и последствиях, но НЕ напрямую в finalWeight',
      suppressesWhen: 'Не блокирует выбор в evaluateUnifiedNpcCardScore',
      source: 'src/sim/actionCards.ts (card.rzxProfile)',
      editableWithoutCode: false,
      scope: 'card',
      affectedSystems: ['action_cards'],
    });
  }

  for (const op of RZX_OPERATORS) {
    parameters.push({
      id: `operator:${op}`,
      name: `Оператор RZX ${op} (operatorAffinity)`,
      kind: 'metadata',
      inDirectFormula: false,
      currentValue: card.rzxProfile.operatorAffinity[op] ?? 0,
      range: '0.02..0.98',
      direction: 'metadata',
      weight: 0,
      coeff: 0,
      activatesWhen: 'Хранится в профиле карточки (в текущей формуле evaluateUnifiedNpcCardScore НЕ суммируется)',
      suppressesWhen: '—',
      source: 'src/sim/actionCards.ts (NOT_USED_IN_CURRENT_FORMULA)',
      editableWithoutCode: false,
      scope: 'card',
      affectedSystems: ['action_cards'],
    });
  }

  // 5. Mandatory preconditions (from stepNpcActionCards)
  const mandatoryConditions: CardConditionCheck[] = [];
  if (card.speciesReq) {
    const cnt = ctx.speciesCounts[card.speciesReq] ?? 0;
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'speciesReq',
      operator: '===',
      threshold: card.speciesReq,
      actualValue: `${cnt} живых NPC`,
      result: cnt > 0 ? 'TRUE' : 'FALSE',
      detail: 'Биологическое требование вида',
    });
  }
  if (card.factionProfile) {
    const cnt = ctx.speciesCounts[card.factionProfile] ?? 0;
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'factionProfile',
      operator: 'matches',
      threshold: card.factionProfile,
      actualValue: `${cnt} NPC профиля`,
      result: cnt > 0 ? 'TRUE' : 'FALSE',
      detail: 'Фракционно-культурная привязка карточки',
    });
  }
  if (card.authorityReq && card.authorityReq !== 'any') {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'authorityReq',
      operator: 'hasRole',
      threshold: card.authorityReq,
      actualValue: 'зависит от конкретного NPC',
      result: 'PARTIAL',
      detail: 'Проверяется индивидуально по статусу NPC',
    });
  }
  if (card.requiresCart) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresCart',
      operator: 'dist <',
      threshold: '160m',
      actualValue: `${ctx.cartCount} телег в мире`,
      result: ctx.cartCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужна повозка в радиусе 160м от NPC',
    });
  }
  if (card.requiresPartner) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresPartner',
      operator: 'alivePeers >=',
      threshold: '1',
      actualValue: `${Math.max(0, ctx.aliveCount - 1)} живых NPC`,
      result: ctx.aliveCount >= 2 ? 'TRUE' : 'FALSE',
      detail: 'Нужен другой живой NPC в том же хабе',
    });
  }
  if (card.requiresGuardAttention) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresGuardAttention',
      operator: 'guardsInHub >=',
      threshold: '1',
      actualValue: `${ctx.guardAliveCount} стражников`,
      result: ctx.guardAliveCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужен живой стражник в поселении',
    });
  }
  if (card.requiresCorpse) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresCorpse',
      operator: 'corpses >=',
      threshold: '1',
      actualValue: `${ctx.corpseCount} тел`,
      result: ctx.corpseCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужны реальные останки',
    });
  }
  if (card.requiresBattlefield) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresBattlefield',
      operator: 'battlefields >=',
      threshold: '1',
      actualValue: `${ctx.battlefieldCount} полей боя`,
      result: ctx.battlefieldCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужно поле боя',
    });
  }
  if (card.requiresCemetery) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresCemetery',
      operator: 'cemeteries >=',
      threshold: '1',
      actualValue: `${ctx.cemeteryCount} кладбищ`,
      result: ctx.cemeteryCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужно кладбище',
    });
  }
  if (card.requiresFort) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresFort',
      operator: 'forts >=',
      threshold: '1',
      actualValue: `${ctx.fortCount} укреплений`,
      result: ctx.fortCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужно укрепление',
    });
  }
  if (card.requiresHostileHub) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresHostileHub',
      operator: 'warOrHostility >=',
      threshold: '1',
      actualValue: `${ctx.warRelationsCount} вражд. связей`,
      result: ctx.warRelationsCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужно враждебное отношение / война',
    });
  }
  if (card.requiresCustodial) {
    mandatoryConditions.push({
      group: 'mandatory',
      parameter: 'requiresCustodial',
      operator: 'custodialRegimes >=',
      threshold: '1',
      actualValue: `${ctx.custodialCount} режимов`,
      result: ctx.custodialCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Нужен эльфийский custodial-режим',
    });
  }
  mandatoryConditions.push({
    group: 'mandatory',
    parameter: 'cooldown',
    operator: '<=',
    threshold: `state.tick (cd=${card.cooldownTicks})`,
    actualValue: 'проверяется по actor.actionCooldowns',
    result: 'PARTIAL',
    detail: 'Карточка недоступна до истечения индивидуального кулдауна',
  });

  // 6. RZX & Threshold Conditions
  const memeTagKey = card.memeTag.slice(0, 4).toLowerCase();
  const conceptHitCount = ctx.activeConceptHits.get(memeTagKey) ?? 0;
  const rzxConditions: CardConditionCheck[] = [
    {
      group: 'rzx',
      parameter: 'tokenDotProduct',
      operator: 'avg(act*aff)*0.48',
      threshold: 'непрерывный вес',
      actualValue: `${r3(estTokAvg)}`,
      result: estTokAvg > 0.2 ? 'TRUE' : 'PARTIAL',
      detail: 'Средняя активация 6 Resonant Tokens × tokenAffinity карточки',
    },
    {
      group: 'rzx',
      parameter: `modeAffinity[${ctx.dominantMode}]`,
      operator: '*0.28',
      threshold: 'непрерывный вес',
      actualValue: `${r3(domModeAff)}`,
      result: 'TRUE',
      detail: `Доминирующий режим живых NPC: ${ctx.dominantMode}`,
    },
    {
      group: 'rzx',
      parameter: `memeHit(${card.memeTag})`,
      operator: 'in activeConcepts',
      threshold: 'boolean (+0.08)',
      actualValue: `${conceptHitCount} совп.`,
      result: conceptHitCount > 0 ? 'TRUE' : 'FALSE',
      detail: `Совпадение memeTag/combinableTags с activeConcepts NPC`,
    },
  ];

  const thresholdConditions: CardConditionCheck[] = [
    {
      group: 'threshold',
      parameter: 'actor.energy',
      operator: '<',
      threshold: '0.42',
      actualValue: `avg=${ctx.avgEnergy} (${ctx.lowEnergyNpcCount} NPC < 0.42)`,
      result: ctx.lowEnergyNpcCount > 0 ? 'TRUE' : 'FALSE',
      detail: isFoodCard ? 'Даёт necessity +0.44' : card.energyCost > 0.1 ? 'Штрафует necessity -0.18' : 'Прямого сдвига нет',
    },
    {
      group: 'threshold',
      parameter: 'hub.stores.grain',
      operator: '<',
      threshold: '22',
      actualValue: `avg=${ctx.avgHubGrain} (${ctx.lowGrainHubCount} хабов < 22)`,
      result: ctx.lowGrainHubCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Включает ветку foodLow',
    },
    {
      group: 'threshold',
      parameter: 'hub.timber || hub.stone',
      operator: '<',
      threshold: '10 || 8',
      actualValue: `timber=${ctx.avgHubTimber}, stone=${ctx.avgHubStone} (${ctx.lowMatHubCount} хабов)`,
      result: ctx.lowMatHubCount > 0 ? 'TRUE' : 'FALSE',
      detail: 'Включает ветку matLow (+0.28 для craft/work-help/craft-boost)',
    },
    {
      group: 'threshold',
      parameter: 'actor.rzx.limbic.threat',
      operator: '>',
      threshold: '0.6',
      actualValue: `avg=${ctx.avgThreat}`,
      result: ctx.avgThreat > 0.6 ? 'TRUE' : 'FALSE',
      detail: 'Даёт +0.16 к necessity для risk/competition/military',
    },
  ];

  const selCount = rollup?.selected ?? 0;
  const evalCount = rollup?.evaluated ?? 0;
  const rejCount = rollup?.rejected ?? 0;
  const obsAvgW = selCount > 0 ? r3(rollup!.weightSum / selCount) : 0;

  const selectionConditions: CardConditionCheck[] = [
    {
      group: 'selection',
      parameter: 'finalWeight',
      operator: 'argmax',
      threshold: 'максимум среди кандидатов NPC',
      actualValue: selCount > 0 ? `avg=${obsAvgW} (sel=${selCount})` : 'не выбиралась',
      result: selCount > 0 ? 'TRUE' : evalCount > 0 ? 'FALSE' : 'NOT_INSTRUMENTED',
      detail: 'Победитель определяется сортировкой по finalWeight, при равенстве — детерминированным hash',
    },
    {
      group: 'selection',
      parameter: 'isRepeat',
      operator: 'lastActionCardId === card.id',
      threshold: 'base 0.14 vs 0.66',
      actualValue: selCount > 0 ? `${rollup!.repeat}/${selCount} повторов` : '0',
      result: selCount > 0 ? 'TRUE' : 'PARTIAL',
      detail: 'Штраф против повторения той же карточки в variety',
    },
  ];

  // 7. Score decomposition (OBSERVED when auditLog has entries, ESTIMATED_LIVE otherwise)
  const cdFactor = clamp01(1 - card.cooldownTicks / 120);
  const estNec = clamp01(
    0.38 +
      (ctx.lowEnergyNpcCount > 0 || ctx.lowGrainHubCount > 0 ? (isFoodCard ? 0.44 : card.energyCost > 0.1 ? -0.18 : 0) : 0) +
      (ctx.lowMatHubCount > 0 && (card.category === 'craft' || card.worldEffect === 'work-help' || card.worldEffect === 'craft-boost') ? 0.28 : 0) +
      (isEverydayCard ? 0.26 : isMilitaryCard ? -0.22 : 0) +
      (isCorpseCard && ctx.battlefieldCount > 0 ? 0.46 : 0) +
      (ctx.avgThreat > 0.6 && (card.category === 'risk' || card.category === 'competition' || isMilitaryCard) ? 0.16 : 0),
  );
  const estSig = clamp01(estTokAvg * 0.48 + domModeAff * 0.28 + 0.48 * 0.18 + (conceptHitCount > 0 ? 0.08 : 0));
  const estVar = clamp01(0.66 + cdFactor * 0.12); // zero-mean jitter expected value = 0
  const estTotal = clamp01(estNec * 0.46 + estSig * 0.36 + estVar * 0.18);

  const hasObsScores = Boolean(rollup && rollup.necessityCount > 0);
  const obsNec = hasObsScores ? r3(rollup!.necessitySum / rollup!.necessityCount) : r3(estNec);
  const obsSig = hasObsScores && rollup!.significanceCount > 0 ? r3(rollup!.significanceSum / rollup!.significanceCount) : r3(estSig);
  const obsVar = hasObsScores && rollup!.varietyCount > 0 ? r3(rollup!.varietySum / rollup!.varietyCount) : r3(estVar);
  const obsTot = selCount > 0 ? r3(rollup!.weightSum / selCount) : r3(estTotal);
  const modeStatus: 'OBSERVED' | 'ESTIMATED_LIVE' = hasObsScores ? 'OBSERVED' : 'ESTIMATED_LIVE';

  const scoreBreakdown: CardScoreDecompositionRow[] = [
    {
      axis: 'necessity',
      parameter: 'Ситуационная необходимость (necessity)',
      npcValue: `${obsNec}`,
      conditionOrTarget: 'base 0.38 + пороги еды/материалов/угрозы/спокойствия',
      weight: 0.46,
      contribution: r3(obsNec * 0.46),
      status: modeStatus,
    },
    {
      axis: 'significance',
      parameter: 'Токены RZX (avg token × tokenAffinity)',
      npcValue: `${r3(estTokAvg)}`,
      conditionOrTarget: '6 Resonant Tokens',
      weight: r3(0.48 * 0.36),
      contribution: r3(estTokAvg * 0.48 * 0.36),
      status: 'ESTIMATED_LIVE',
    },
    {
      axis: 'significance',
      parameter: `Режим RZX (${ctx.dominantMode})`,
      npcValue: `${r3(domModeAff)}`,
      conditionOrTarget: 'modeAffinity[actor.rzx.mode]',
      weight: r3(0.28 * 0.36),
      contribution: r3(domModeAff * 0.28 * 0.36),
      status: 'ESTIMATED_LIVE',
    },
    {
      axis: 'significance',
      parameter: 'Соответствие роли (roleFit) + мем-совпадение',
      npcValue: conceptHitCount > 0 ? 'role~0.48, meme=TRUE' : 'role~0.48, meme=FALSE',
      conditionOrTarget: '0.48..0.80 (+0.08 при memeHit)',
      weight: r3(0.18 * 0.36),
      contribution: r3((0.48 * 0.18 + (conceptHitCount > 0 ? 0.08 : 0)) * 0.36),
      status: 'ESTIMATED_LIVE',
    },
    {
      axis: 'variety',
      parameter: 'Свежесть/кулдаун (variety)',
      npcValue: `${obsVar}`,
      conditionOrTarget: `base 0.66(fresh)/0.14(repeat) + cdFactor(${r3(cdFactor)})*0.12 + jitter(±0.21)`,
      weight: 0.18,
      contribution: r3(obsVar * 0.18),
      status: modeStatus,
    },
    {
      axis: 'total',
      parameter: 'Итоговый вес (finalWeight)',
      npcValue: `${obsTot}`,
      conditionOrTarget: 'clamp01(necessity*0.46 + significance*0.36 + variety*0.18)',
      weight: 1.0,
      contribution: obsTot,
      status: selCount > 0 ? 'OBSERVED' : 'ESTIMATED_LIVE',
    },
  ];

  // 8. Non-activation diagnosis
  const failedMandatory = mandatoryConditions.find((mc) => mc.result === 'FALSE');
  const nonActivation: CardNonActivationSummary = {
    neverAvailableReason: failedMandatory ? `${failedMandatory.parameter} ${failedMandatory.operator} ${failedMandatory.threshold} (факт: ${failedMandatory.actualValue})` : undefined,
    becameAvailableNotConsidered: selCount === 0 && evalCount === 0 && !failedMandatory ? 1 : 0,
    consideredLostCompetition: rejCount,
    wonSelection: selCount,
    executedObserved: rollup?.executedCount ?? 0,
    interruptedOrBlocked: rollup?.blockedOrFailedCount ?? 0,
    rejectReasons: rollup?.rejectReasons ?? {},
    observability: evalCount > 0 ? 'OBSERVED' : 'PARTIAL',
    note:
      evalCount > 0
        ? 'Оценки победителя и конкурентов зафиксированы в cardAuditLog; предфильтровые отсевы каждого тика агрегированы в cardStats.excludedByReason.'
        : 'Карточка ещё не попадала в cardAuditLog в этом снимке (не выбрана и не зафиксирована как конкурент).',
  };

  return {
    cardId: card.id,
    formula: 'finalWeight = clamp01(necessity * 0.46 + significance * 0.36 + variety * 0.18)',
    necessityFormula: 'clamp01(0.38 + food/energy + matLow + battlefield/threat/calm + dynMult + hostMult + limbic.threat>0.6)',
    significanceFormula: 'clamp01(avg(tok.act*tokenAffinity)*0.48 + modeAffinity[mode]*0.28 + roleFit*0.18 + (memeHit?0.08:0))',
    varietyFormula: 'clamp01((isRepeat?0.14:0.66) + clamp01(1 - cooldownTicks/120)*0.12 + (detJitter-0.5)*0.42)',
    parameters,
    mandatoryConditions,
    rzxConditions,
    thresholdConditions,
    selectionConditions,
    scoreBreakdown,
    observedScores: hasObsScores
      ? {
          samples: selCount,
          avgNecessity: obsNec,
          avgSignificance: obsSig,
          avgVariety: obsVar,
          avgFinalWeight: obsTot,
          avgRzxResonance: r3(rollup!.rzxResonanceSum / Math.max(1, selCount)),
          repeatRate: r3(rollup!.repeat / Math.max(1, selCount)),
        }
      : undefined,
    nonActivation,
    recalibrationTargets: [
      `card.rzxProfile.tokenAffinity (actionCards.ts)`,
      `card.rzxProfile.modeAffinity (actionCards.ts)`,
      `card.cooldownTicks=${card.cooldownTicks} (actionCards.ts + freqLab.config.cardCooldownMultiplier)`,
      `card.energyCost=${card.energyCost}, card.grainCost=${card.grainCost}`,
      `global axis weights 0.46/0.36/0.18 & thresholds 0.42/22/10/8/0.6 (governance.ts)`,
    ],
    parameterHistory: [
      {
        version: ctx.configVersion,
        atIso: capturedAtIso,
        source: 'baseline_read_only',
        note: 'Observatory не изменяет веса карточек; зафиксирован исходный профиль конфигурации запуска.',
      },
    ],
  };
}
