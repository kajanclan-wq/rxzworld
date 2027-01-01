/**
 * RZX SIMULATION OBSERVATORY
 * Strictly READ-ONLY global audit, telemetry aggregation, card coverage,
 * behavioral diversity, anomaly detection, calibration intelligence,
 * run snapshots/comparison, and multi-format report exporter.
 *
 * CRITICAL GUARANTEE:
 * - Zero mutations to WorldState, PRNG, RZX weights, card priorities, or NPC actions.
 * - Zero automatic calibration or auto-fixing.
 * - Safe with 1,000+ NPCs via aggregation and bounded snapshots.
 */

import { NPC_ACTION_CARDS } from './actionCards';
import { ERA_SYSTEM_REGISTRY, ensureEraState, type EraIntegrationState } from './eraIntegration';
import {
  type CardSelectionAuditRecord,
  type CardSelectionStats,
  type LodMigrationReport,
  type NonMilitaryLodViolation,
  type NpcActionCardDefinition,
  type SharedIntent,
  type SpeciesId,
  type WorldState,
} from './types';
import { ensurePhysicalEconomy } from './physicalEconomy';
import { ensureSettlementEconomy } from './settlementEconomy';
import { ensureSurvivalState } from './survivalAndCombat';
import { ensureWorldAutonomyState } from './worldAutonomyRework';
import {
  type ArmyLodDistributionSummary,
  ensurePoliticsAndArmiesState,
  getArmyLodDistribution,
  getTotalCoinInCirculation,
} from './politicsAndArmies';
import { ensureRelationalCommState } from './relationalCommunication';
import {
  buildCardRzxActivationProfile,
  buildWorldCardEvalContext,
  type CardAuditRollup,
  type CardRzxActivationProfile,
} from './observatoryCardProfile';
import { buildReportChunks, type ExportCompletenessEntry } from './observatoryExport';

// === 1. Types ===

export type TelemetryProfile = 'LIGHT' | 'STANDARD' | 'DEEP' | 'STRESS';
export type ObservabilityLevel = 'OBSERVED' | 'PARTIAL' | 'INFERRED' | 'NOT_INSTRUMENTED' | 'DATA_LOSS';

export type LifecycleStatus =
  | 'Active'
  | 'Dormant'
  | 'Partial'
  | 'Duplicated'
  | 'NotInstrumented'
  | 'Disabled';

export type NeverUsedClass =
  | 'Healthy Rare'
  | 'No Opportunity'
  | 'Unreachable Conditions'
  | 'Selection Suppressed'
  | 'Resource Blocked'
  | 'Knowledge Blocked'
  | 'Role Blocked'
  | 'Cooldown Blocked'
  | 'Execution Blocked'
  | 'Missing Dependency'
  | 'Broken Implementation'
  | 'Unknown';

export type CalibrationActionKind =
  | 'BOOST'
  | 'NERF'
  | 'FIX'
  | 'UNBLOCK'
  | 'REBALANCE'
  | 'REDUCE COST'
  | 'INCREASE COST'
  | 'CHANGE COOLDOWN'
  | 'CHANGE DURATION'
  | 'ADD DEPENDENCY'
  | 'REMOVE DUPLICATION'
  | 'PRESERVE'
  | 'INSUFFICIENT DATA';

export type ReportFormat =
  | 'master'
  | 'quick'
  | 'full'
  | 'cards'
  | 'systems'
  | 'timeline'
  | 'population'
  | 'calibration'
  | 'json';

export interface ObservatoryFilter {
  factionId?: string;
  species?: SpeciesId | 'all';
  hubId?: string;
  npcId?: string;
  search?: string;
  profile: TelemetryProfile;
}

export interface AuditedSystemRow {
  id: string;
  name: string;
  category: string;
  modulePath: string;
  status: LifecycleStatus;
  observability: ObservabilityLevel;
  enabled: boolean;
  updateCadence: string;
  callsCount: number;
  successCount: number;
  failedCount: number;
  eventCount: number;
  avgCpuMs: number;
  lastActiveTick: number;
  dependencies: string[];
  notes: string;
}

export interface AuditedMechanicRow {
  id: string;
  parentSystem: string;
  name: string;
  observability: ObservabilityLevel;
  status: 'Active' | 'Suppressed' | 'Dominant' | 'NotInstrumented';
  expectedInput: string;
  actualInput: string;
  outputCount: number;
  consequenceCount: number;
  notes: string;
}

export interface AuditedCardRow {
  id: string;
  name: string;
  category: string;
  factionProfile?: string;
  speciesReq?: string;
  authorityReq?: string;
  cooldownTicks: number;
  energyCost: number;
  grainCost: number;
  risk: number;
  exists: true;
  runtimeRegistered: true;
  evaluated: number;
  selected: number;
  repeatCount: number;
  rejectedAsCompetitor: number;
  uniqueNpcs: number;
  uniqueFactions: number;
  avgWeight: number;
  perNpc: number;
  per100Npc: number;
  per1000Npc: number;
  sharePct: number;
  lastTick: number;
  neverUsedClass?: NeverUsedClass;
  topRejectedReasons: string[];
  rzxActivationProfile?: CardRzxActivationProfile;
}

export interface AuditedActionRow {
  id: string;
  name: string;
  category: string;
  count: number;
  uniqueNpcs: number;
  sharePct: number;
  bySpecies: Record<string, number>;
  source: 'shared_intent' | 'non_card_domain';
}

export interface BehavioralLoopRow {
  id: string;
  npcId: string;
  npcName: string;
  pattern: string;
  repetitions: number;
  classification: 'normal' | 'pathological';
  possibleCause: string;
}

export interface DiversityMetrics {
  uniqueActions: number;
  uniqueCardsUsed: number;
  totalCatalogCards: number;
  cardCoverageRatio: number;
  unusedCardRatio: number;
  shannonEntropy: number; // higher = flatter distribution (NOT automatically better!)
  herfindahlIndex: number; // 0..1 concentration (1 = single dominant action)
  individualAvgUniqueActions: number;
  betweenFactionDifference: number;
  interpretationNote: string;
}

export interface AnomalyRecord {
  id: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  category: string;
  title: string;
  evidence: string;
  affectedSystems: string[];
  suspectedCause: string;
  confidence: number; // 0..1
}

export interface CalibrationCandidate {
  id: string;
  action: CalibrationActionKind;
  problem: string;
  evidence: string;
  affectedMechanics: string[];
  suspectedCause: string;
  proposedChange: string;
  expectedEffect: string;
  sideEffects: string;
  confidence: number;
}

export interface ObservatorySnapshot {
  id: string;
  runId: string;
  capturedAtIso: string;
  profile: TelemetryProfile;
  seed: number;
  tick: number;
  day: number;
  hourOfDay: number;
  season: string;
  weather: string;
  coverage: {
    cardsDiscoveredPct: number;
    systemsRegisteredPct: number;
    cardReasonsAvailablePct: number;
    causalTrackingPct: number;
    labels: Record<string, ObservabilityLevel>;
  };
  overview: {
    totalNpcs: number;
    aliveNpcs: number;
    deadNpcs: number;
    hubsCount: number;
    factionsCount: number;
    armiesCount: number;
    totalCardsInCatalog: number;
    totalCardSelections: number;
    totalCoinInCirculation: number;
    activeSkirmishes: number;
    activeRumors: number;
    eraTransitions: number;
    lodCounts: { full: number; background: number; abstract: number };
  };
  systems: AuditedSystemRow[];
  mechanics: AuditedMechanicRow[];
  suppressedMechanics: AuditedMechanicRow[];
  dominantMechanics: AuditedMechanicRow[];
  cards: AuditedCardRow[];
  neverUsedCards: AuditedCardRow[];
  dominantCards: AuditedCardRow[];
  actions: AuditedActionRow[];
  loops: BehavioralLoopRow[];
  survival: {
    avgEnergy: number;
    minEnergy: number;
    avgHydration: number;
    minHydration: number;
    avgFatigue: number;
    maxFatigue: number;
    avgIntegrity: number;
    hungerBins: { healthy: number; hungry: number; critical: number };
    thirstBins: { healthy: number; thirsty: number; critical: number };
    foodExistsWhileHungry: boolean;
    totalHubGrain: number;
    totalHubWater: number;
    deathsTotal: number;
    deathsByCause: Record<string, number>;
    undeadCount: number;
    undeadZeroNeedVerified: boolean;
  };
  population: Array<{
    factionId: string;
    factionName: string;
    species: SpeciesId;
    alive: number;
    dead: number;
    avgEnergy: number;
    avgHydration: number;
    avgThreat: number;
    cardSelections: number;
    topAction: string;
  }>;
  economy: {
    hubsGrain: number;
    hubsWater: number;
    hubsTimber: number;
    hubsStone: number;
    hubsTools: number;
    fieldsTotal: number;
    infectedFields: number;
    transfersActive: number;
    buildingsTotal: number;
    degradedBuildings: number;
    coinMinted: number;
    coinCirculation: number;
    dealsTotal: number;
    dealsDelivered: number;
    dealsRobbed: number;
    roadsTotal: number;
  };
  social: {
    messagesSpoken: number;
    messagesHeard: number;
    messagesDetailed: number;
    messagesPartial: number;
    messagesBelieved: number;
    messagesDoubted: number;
    rumorsCreated: number;
    rumorHops: number;
    rumorDistortions: number;
    liesTold: number;
    liesExposed: number;
    memeTransmissions: number;
    jointPlansFormed: number;
    crossFactionTransfers: number;
    ttsCalls: number;
    avgRelationTrust: number;
    overloadedNpcs: number;
  };
  combat: {
    activeSkirmishes: number;
    casualties: number;
    foodRaids: number;
    cargoRaids: number;
    armiesCount: number;
    totalArmyMembers: number;
    ordersSent: number;
    patrolsActive: number;
    crisisCouncils: number;
    localConflictIntents: number;
    warsActive: number;
  };
  diversity: DiversityMetrics;
  performance: {
    totalNpcs: number;
    lodCounts: { full: number; background: number; abstract: number };
    lastStepMs: number;
    avgStepMs: number;
    physicsCpuMs: number;
    rzxCpuMs: number;
    commCpuMs: number;
    eraCpuMs: number;
    backlogDeferred: number;
    overdueUpdates: number;
    memoryEstimateMb: number;
    // §8 LOD Restriction & Tick-Based Scheduling telemetry
    nonLodNpcCount: number;
    nonMilitaryLodCount: number; // Architectural invariant: MUST always be 0
    nonMilitaryLodViolations: NonMilitaryLodViolation[];
    militaryParticipantCount: number;
    armyGroupCount: number;
    armyLodDistribution: ArmyLodDistributionSummary;
    individualCognitiveUpdates: number;
    partialUpdates: number;
    fullRzxUpdates: number;
    urgentUpdates: number;
    avgUpdateIntervalTicks: number;
    maxCognitiveStateAgeTicks: number;
    subsystemCpuMs: Record<string, number>;
    migrationReport?: LodMigrationReport;
  };
  timeline: Array<{
    tick: number;
    source: 'causalLog' | 'era' | 'comm';
    kind: string;
    summary: string;
  }>;
  anomalies: AnomalyRecord[];
  calibration: CalibrationCandidate[];
  intentSearch: {
    activeDossiersCount: number;
    searchesStarted: number;
    searchesResolved: number;
    searchesAbandoned: number;
    inquiriesSent: number;
    inquiriesAnswered: number;
    inquiriesReaskedWithNewContext: number;
    intermediaryChains: number;
    guidanceRequests: number;
    guidanceAccepted: number;
    guidanceRefused: number;
    guidanceDivergedAlternative: number;
    deceptionsDetected: number;
    misidentificationsOccurred: number;
    misidentificationsCorrected: number;
    rumorSearchInfluences: number;
    guardInvestigationsStarted: number;
    guardIndependentVersions: number;
    staleMemoryChecks: number;
    protectedMemoriesPreserved: number;
    strategySwitches: number;
    totalSpatialMemories: number;
    totalProtectedSpatialSlots: number;
    totalPersonMemories: number;
    totalRoutes: number;
    activeDossiers: Array<{
      id: string;
      npcId: string;
      npcName: string;
      originalIntentRu: string;
      currentGoalRu: string;
      triggerReasonRu: string;
      category: string;
      strategy: string;
      stage: string;
      priority: number;
      motivationalSalience: number;
      contextVersion: number;
      openGaps: string[];
      hypothesesCount: number;
      contradictionsCount: number;
      askedCount: number;
      refusalsCount: number;
      deceptionsCount: number;
      evaluatedOptions: Array<{ strategy: string; score: number; reasonRu: string }>;
      causalTrace: Array<{ tick: number; phase: string; summaryRu: string; chosenReasonRu?: string }>;
    }>;
    guidancePairs: Array<{
      jointPlanId: string;
      npcId: string;
      npcName: string;
      role: 'guide' | 'follower';
      partnerId: string;
      destinationLabel: string;
      ownMotiveRu: string;
      status: string;
      statusReasonRu?: string;
    }>;
    recentEvents: Array<{
      tick: number;
      npcId: string;
      npcName: string;
      kind: string;
      summaryRu: string;
    }>;
  };
  integratedBehavior: {
    telemetry: {
      fallsTotal: number;
      unconsciousTotal: number;
      riseAttemptsTotal: number;
      riseSuccessTotal: number;
      bandagesCompleted: number;
      directionalStrikesTotal: number;
      directionalMissesTotal: number;
      incidentalHitsTotal: number;
      proneStrikesTotal: number;
      multiAttackerSuppressions: number;
      collisionSeparations: number;
      weaponSearchesStarted: number;
      intentRevisionsTotal: number;
      introductionsTotal: number;
      achievementsShared: number;
      boastBacklashes: number;
      truthWorsenedRelations: number;
      lieTemporarilyImproved: number;
      floorInterruptions: number;
      floorYields: number;
      groupAddresses: number;
      refusalsToListen: number;
      postCombatHealerSearches: number;
      postCombatRevengeIntents: number;
      witnessDivergences: number;
    };
    intents: Array<{
      npcId: string;
      npcName: string;
      actionKind: string;
      lifecycleStatus: string;
      originalMotive: string;
      originalTargetId?: string;
      goal: string;
      violenceLevel: string;
      attemptCount: number;
      competingCount: number;
      revisionsCount: number;
    }>;
    physiology: {
      avgBloodVolume: number;
      bleedingCount: number;
      weakenedCount: number;
      criticalCount: number;
      unconsciousCount: number;
      proneCount: number;
      bandagingCount: number;
      samples: Array<{
        npcId: string;
        npcName: string;
        bloodVolume: number;
        bleedRate: number;
        weaknessTier: string;
        consciousness: string;
        posture: string;
        balance: number;
        combatShock: number;
        bandageQuality: number;
      }>;
    };
    combatIncidents: Array<{
      id: string;
      tick: number;
      attackerName: string;
      defenderName: string;
      hit: boolean;
      missReason?: string;
      weaponUsed: string;
      damage: number;
      armorMitigated: number;
      bleedAdded: number;
      causedFall: boolean;
      defenderWasProne: boolean;
      attackerCountOnTarget: number;
      incidentalBystanderId?: string;
      hitZone: string;
    }>;
    socialNetwork: {
      totalKnownLinks: number;
      totalMemoryEntries: number;
      introductions: Array<{
        id: string;
        tick: number;
        introducerName: string;
        personAName: string;
        personBName: string;
        motive: string;
        framing: string;
        summaryRu: string;
      }>;
      topBrokers: Array<{
        npcId: string;
        npcName: string;
        bridgeScore: number;
        credibilityPenalty: number;
        informalInfluence: number;
        distinctGroupBridges: number;
        introductionsMade: number;
        active: boolean;
      }>;
    };
    reputationPride: {
      achievements: Array<{
        id: string;
        tick: number;
        heroName: string;
        tellerName: string;
        titleRu: string;
        isObjectiveTruth: boolean;
        boastLevel: number;
        prideCount: number;
        envyCount: number;
        boastBacklashCount: number;
      }>;
    };
    dialogueFloor: {
      activeChannels: Array<{
        id: string;
        activeSpeakerName: string;
        startedTick: number;
        waitingCount: number;
        listenerCount: number;
        interruptedCount: number;
        isGroupAddress: boolean;
      }>;
      recentEvents: Array<{
        tick: number;
        speakerName: string;
        kind: string;
        targetName?: string;
        heardCount: number;
        understoodCount: number;
        summaryRu: string;
      }>;
    };
  };
  auditLatencyMs: number;
}

export interface ObservatoryRun {
  runId: string;
  label: string;
  seed: number;
  startedAtIso: string;
  endedAtIso?: string;
  status: 'active' | 'paused' | 'ended';
  profile: TelemetryProfile;
  initialNpcCount: number;
  manualInterventions: Array<{ tick: number; atIso: string; note: string }>;
  snapshots: ObservatorySnapshot[];
}

export interface RunComparisonResult {
  runAId: string;
  runBId: string;
  tickDelta: number;
  aliveDelta: number;
  deadDelta: number;
  cardSelectionsDelta: number;
  cardCoverageDelta: number;
  entropyDelta: number;
  hhiDelta: number;
  rumorsDelta: number;
  liesExposedDelta: number;
  coinDelta: number;
  anomaliesDelta: number;
  newlyUsedCardsCount: number;
  stoppedCardsCount: number;
}

// === 2. Pure Read-Only Safe Accessors (never mutate WorldState!) ===

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function readOptional<T>(val: unknown): T | undefined {
  return val && typeof val === 'object' ? (val as T) : undefined;
}

function safeDiv(a: number, b: number): number {
  return b > 0 ? a / b : 0;
}

function round(v: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

// === 3. Core Read-Only Audit Builder ===

export function buildObservatorySnapshot(
  state: WorldState,
  filter: ObservatoryFilter = { profile: 'STANDARD' },
  runId = 'adhoc',
): ObservatorySnapshot {
  const t0 = nowMs();

  // Strictly READ-ONLY accesses (avoid ensure* mutating state inside snapshot!)
  const era = readOptional<EraIntegrationState>(state.eraState);
  const rc = readOptional<ReturnType<typeof ensureRelationalCommState>>(state.relationalComm);
  const pa = readOptional<ReturnType<typeof ensurePoliticsAndArmiesState>>(state.politicsAndArmies);
  const wa = readOptional<ReturnType<typeof ensureWorldAutonomyState>>(state.worldAutonomy);
  const pe = readOptional<ReturnType<typeof ensurePhysicalEconomy>>(state.physicalEconomy);
  const se = readOptional<ReturnType<typeof ensureSettlementEconomy> & { buildings?: Array<{ operational?: boolean }> }>(state.settlementEconomy);
  const ss = readOptional<ReturnType<typeof ensureSurvivalState>>(state.survivalState);

  const allSubjects = state.subjects;
  const filteredSubjects = allSubjects.filter((s) => {
    if (filter.factionId && filter.factionId !== 'all' && s.factionId !== filter.factionId) return false;
    if (filter.species && filter.species !== 'all' && s.species !== filter.species) return false;
    if (filter.hubId && filter.hubId !== 'all' && s.homeHubId !== filter.hubId) return false;
    if (filter.npcId && s.id !== filter.npcId) return false;
    return true;
  });

  const alive = filteredSubjects.filter((s) => s.alive);
  const dead = filteredSubjects.filter((s) => !s.alive);
  const subjectCount = Math.max(1, filteredSubjects.length);

  // LOD counts across filtered set
  const lodCounts = { full: 0, background: 0, abstract: 0 };
  for (const s of allSubjects) {
    if (s.cognitionLod === 'full') lodCounts.full += 1;
    else if (s.cognitionLod === 'background') lodCounts.background += 1;
    else lodCounts.abstract += 1;
  }

  // === Card Lifecycle Audit (ALL 672 cards!) ===
  const auditLog: CardSelectionAuditRecord[] = state.cardAuditLog ?? [];
  const cardStats: CardSelectionStats | undefined = state.cardStats;
  const allowedIds = new Set(filteredSubjects.map((s) => s.id));
  const relevantLog = filter.factionId || (filter.species && filter.species !== 'all') || filter.hubId || filter.npcId
    ? auditLog.filter((r) => allowedIds.has(r.subjectId))
    : auditLog;

  const cardAgg = new Map<string, CardAuditRollup & { npcs: Set<string>; factions: Set<string>; lastTick: number }>();

  const ensureAgg = (cid: string) => {
    let e = cardAgg.get(cid);
    if (!e) {
      e = {
        evaluated: 0,
        selected: 0,
        repeat: 0,
        rejected: 0,
        npcs: new Set(),
        factions: new Set(),
        weightSum: 0,
        lastTick: -1,
        rejectReasons: {},
        necessitySum: 0,
        necessityCount: 0,
        significanceSum: 0,
        significanceCount: 0,
        varietySum: 0,
        varietyCount: 0,
        rzxResonanceSum: 0,
        executedCount: 0,
        blockedOrFailedCount: 0,
        records: [],
      };
      cardAgg.set(cid, e);
    }
    return e;
  };

  for (const rec of relevantLog) {
    const e = ensureAgg(rec.cardId);
    e.evaluated += 1;
    e.selected += 1;
    if (rec.isRepeat) e.repeat += 1;
    e.npcs.add(rec.subjectId);
    e.factions.add(rec.factionId);
    e.weightSum += rec.finalWeight ?? 0;
    e.rzxResonanceSum += rec.rzxResonance ?? 0;
    if (typeof rec.necessityScore === 'number') {
      e.necessitySum += rec.necessityScore;
      e.necessityCount += 1;
    }
    if (typeof rec.significanceScore === 'number') {
      e.significanceSum += rec.significanceScore;
      e.significanceCount += 1;
    }
    if (typeof rec.varietyScore === 'number') {
      e.varietySum += rec.varietyScore;
      e.varietyCount += 1;
    }
    if (rec.outcome === 'completed' || rec.outcome === 'partial') e.executedCount += 1;
    else if (rec.outcome === 'blocked' || rec.outcome === 'backfired' || rec.outcome === 'guard-intervened') e.blockedOrFailedCount += 1;
    e.records.push(rec);
    if (rec.tick > e.lastTick) e.lastTick = rec.tick;
    for (const comp of rec.competitors ?? []) {
      const ce = ensureAgg(comp.cardId);
      ce.evaluated += 1;
      ce.rejected += 1;
      const reason = comp.rejectedReason || 'lower_score';
      ce.rejectReasons[reason] = (ce.rejectReasons[reason] ?? 0) + 1;
    }
  }

  const capturedAtIso = new Date().toISOString();
  const cardEvalCtx = buildWorldCardEvalContext(state, alive);
  const totalSelections = relevantLog.length || cardStats?.totalSelections || 0;
  const cards: AuditedCardRow[] = NPC_ACTION_CARDS.map((c: NpcActionCardDefinition) => {
    const a = cardAgg.get(c.id);
    const selected = a?.selected ?? 0;
    const evaluated = a?.evaluated ?? 0;
    const rejected = a?.rejected ?? 0;
    const topRejectedReasons = a
      ? Object.entries(a.rejectReasons).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k}(${v})`)
      : [];

    let neverUsedClass: NeverUsedClass | undefined;
    if (selected === 0) {
      if (evaluated > 0 && rejected > 0) neverUsedClass = 'Selection Suppressed';
      else if (c.speciesReq && !alive.some((s) => s.species === c.speciesReq)) neverUsedClass = 'No Opportunity';
      else if (c.authorityReq && c.authorityReq !== 'any') neverUsedClass = 'Role Blocked';
      else if (c.grainCost > 0 && state.hubs.every((h) => (h.stores.grain ?? 0) < c.grainCost)) neverUsedClass = 'Resource Blocked';
      else if (c.requiresHostileHub && (pa ? Object.values(pa.relations).filter((r) => r.tags.includes('war') || r.tags.includes('hostility')).length === 0 : true)) neverUsedClass = 'No Opportunity';
      else if (c.cooldownTicks >= 45) neverUsedClass = 'Cooldown Blocked';
      else if (totalSelections < 12) neverUsedClass = 'Unknown';
      else neverUsedClass = 'Healthy Rare';
    }

    return {
      id: c.id,
      name: c.name,
      category: c.category,
      factionProfile: c.factionProfile,
      speciesReq: c.speciesReq,
      authorityReq: c.authorityReq,
      cooldownTicks: c.cooldownTicks,
      energyCost: c.energyCost,
      grainCost: c.grainCost,
      risk: c.risk,
      exists: true,
      runtimeRegistered: true,
      evaluated,
      selected,
      repeatCount: a?.repeat ?? 0,
      rejectedAsCompetitor: rejected,
      uniqueNpcs: a?.npcs.size ?? 0,
      uniqueFactions: a?.factions.size ?? 0,
      avgWeight: selected > 0 ? round(a!.weightSum / selected) : 0,
      perNpc: round(safeDiv(selected, subjectCount), 4),
      per100Npc: round(safeDiv(selected * 100, subjectCount), 2),
      per1000Npc: round(safeDiv(selected * 1000, subjectCount), 1),
      sharePct: round(safeDiv(selected * 100, Math.max(1, totalSelections)), 2),
      lastTick: a?.lastTick ?? -1,
      neverUsedClass,
      topRejectedReasons,
      rzxActivationProfile: buildCardRzxActivationProfile(c, cardEvalCtx, a, capturedAtIso),
    };
  });

  const neverUsedCards = cards.filter((c) => c.selected === 0);
  const dominantCards = cards.filter((c) => c.selected > 0).sort((a, b) => b.selected - a.selected).slice(0, 50);

  // === Actions Audit ===
  const actionMap = new Map<string, { count: number; npcs: Set<string>; bySpecies: Record<string, number> }>();
  for (const s of alive) {
    const ak = s.rzx.sharedIntent.actionKind;
    let row = actionMap.get(ak);
    if (!row) {
      row = { count: 0, npcs: new Set(), bySpecies: {} };
      actionMap.set(ak, row);
    }
    row.count += 1;
    row.npcs.add(s.id);
    const sp = s.species ?? 'human';
    row.bySpecies[sp] = (row.bySpecies[sp] ?? 0) + 1;
  }
  const actions: AuditedActionRow[] = [...actionMap.entries()]
    .map(([id, v]) => ({
      id,
      name: id,
      category: id.includes('patrol') ? 'military' : id.includes('forage') || id.includes('draw') || id.includes('rest') ? 'survival' : id.includes('converse') || id.includes('deliver') ? 'social' : 'economy',
      count: v.count,
      uniqueNpcs: v.npcs.size,
      sharePct: round(safeDiv(v.count * 100, Math.max(1, alive.length)), 2),
      bySpecies: v.bySpecies,
      source: 'shared_intent' as const,
    }))
    .sort((a, b) => b.count - a.count);

  // Non-card domain actions (real counts from world subsystems)
  const addDomainAction = (id: string, name: string, category: string, count: number) => {
    if (count > 0) {
      actions.push({ id, name, category, count, uniqueNpcs: 0, sharePct: 0, bySpecies: {}, source: 'non_card_domain' });
    }
  };
  addDomainAction('dom_speech_emit', 'Локальная речь (emit)', 'social', rc?.telemetry.messagesSpoken ?? 0);
  addDomainAction('dom_rumor_hop', 'Пересказ слуха', 'social', rc?.telemetry.rumorHops ?? 0);
  addDomainAction('dom_field_infect', 'Заражение поля нежитью', 'world_autonomy', Object.keys(wa?.fieldInfections ?? {}).filter((k) => {
    const fi = wa!.fieldInfections[k];
    return fi.stage !== 'clean';
  }).length);
  addDomainAction('dom_road_build', 'Проекты дорог', 'infrastructure', pa?.roadProjects.length ?? 0);
  addDomainAction('dom_trade_deal', 'Торговые сделки', 'economy', pa?.deals.length ?? 0);
  addDomainAction('dom_army_order', 'Военные приказы', 'military', pa?.orders.length ?? 0);
  addDomainAction('dom_patrol', 'Активные патрули', 'military', Object.keys(wa?.patrols ?? {}).length);

  // === Behavioral Loops Detection ===
  const loops: BehavioralLoopRow[] = [];
  for (const s of alive.slice(0, 250)) {
    const rec = s.recentActions ?? [];
    if (rec.length >= 4) {
      const last = rec[rec.length - 1];
      let streak = 0;
      for (let i = rec.length - 1; i >= 0 && rec[i] === last; i--) streak++;
      if (streak >= 4) {
        const isRestStarving = last === 'rest' && s.energy < 0.25 && state.hubs.some((h) => h.id === s.homeHubId && (h.stores.grain ?? 0) > 10);
        loops.push({
          id: `loop-${s.id}`,
          npcId: s.id,
          npcName: s.name,
          pattern: `${last} ×${streak}`,
          repetitions: streak,
          classification: isRestStarving || streak >= 7 ? 'pathological' : 'normal',
          possibleCause: isRestStarving ? 'Отдыхает при критической потребности и доступной еде в хабе' : 'Повторяющийся цикл задачи/приоритета',
        });
      }
    }
  }

  // === Systems Registry Audit ===
  const lastStepTel = state.freqLab?.telemetry;
  const systems: AuditedSystemRow[] = ERA_SYSTEM_REGISTRY.map((sys) => {
    let calls = 0;
    let events = 0;
    let failed = 0;
    let avgCpu = 0;
    let enabled = true;
    let status: LifecycleStatus = sys.status === 'duplicated' ? 'Duplicated' : sys.status === 'partial' ? 'Partial' : 'Active';
    let obs: ObservabilityLevel = 'OBSERVED';

    if (sys.id === 'world_core') {
      calls = state.tick;
      events = state.causalLog.length;
      avgCpu = lastStepTel?.latest?.stepMs ?? lastStepTel?.lastFrameTimeMs ?? 0;
    } else if (sys.id === 'physical_economy') {
      enabled = state.ablation?.physicalEconomyEnabled !== false;
      events =
        (pe?.transfers?.length ?? 0) +
        (pe?.farmTasks?.length ?? 0) +
        (pe?.harvestTasks?.length ?? 0) +
        (pe?.treeTasks?.length ?? 0) +
        (pe?.stoneTasks?.length ?? 0);
      calls = pe ? state.tick : 0;
    } else if (sys.id === 'settlement_economy') {
      enabled = state.ablation?.settlementEconomyEnabled !== false;
      const seAny = se as unknown as { projects?: unknown[]; materialLog?: unknown[]; rulerOrders?: unknown[] } | undefined;
      events = (seAny?.projects?.length ?? 0) + (seAny?.materialLog?.length ?? 0) + (seAny?.rulerOrders?.length ?? 0);
      calls = se ? state.tick : 0;
    } else if (sys.id === 'world_autonomy') {
      enabled = state.ablation?.worldAutonomyEnabled !== false;
      events = Object.keys(wa?.fieldInfections ?? {}).length + Object.keys(wa?.patrols ?? {}).length + Object.keys(wa?.buildingStates ?? {}).length;
      calls = wa ? state.tick : 0;
    } else if (sys.id === 'survival_biology') {
      enabled = state.ablation?.survivalAutonomyEnabled !== false;
      events = (ss?.waterSources?.length ?? 0) + Object.keys(ss?.expeditionReports ?? {}).length;
      obs = ss ? 'OBSERVED' : 'PARTIAL';
    } else if (sys.id === 'rzx_core') {
      enabled = state.ablation?.rzxEnabled !== false;
      calls = lastStepTel?.windowFullUpdates ?? state.tick;
      events = totalSelections;
      const sub = lastStepTel?.lastSubsystems;
      avgCpu = sub
        ? (sub.mirror ?? 0) +
          (sub.dialecticField ?? 0) +
          (sub.feedbackLoop ?? 0) +
          (sub.cardEvaluation ?? 0) +
          (sub.cardExecution ?? 0)
        : 0;
    } else if (sys.id === 'action_cards') {
      calls = totalSelections;
      events = auditLog.length;
      failed = cardStats?.rejectedUnavailable ?? 0;
    } else if (sys.id === 'relational_comm') {
      enabled = state.ablation?.relationalCommunicationEnabled !== false;
      calls = rc?.telemetry.communicationAttempts ?? 0;
      events = rc?.telemetry.messagesSpoken ?? 0;
      failed = rc?.telemetry.messagesUnheard ?? 0;
      avgCpu = rc?.telemetry.lastTickCpuMs ?? 0;
    } else if (sys.id === 'politics_armies') {
      enabled = state.ablation?.politicsAndArmiesEnabled !== false;
      events = (pa?.proposals.length ?? 0) + (pa?.deals.length ?? 0) + (pa?.armies.length ?? 0) + (pa?.orders.length ?? 0);
      calls = pa ? state.tick : 0;
    } else if (sys.id === 'legacy_rumors') {
      events = state.rumors?.length ?? 0;
      status = 'Duplicated';
    } else if (sys.id === 'faction_ecology') {
      events = (state.corpses?.length ?? 0) + (state.battlefields?.length ?? 0) + (state.cemeteries?.length ?? 0);
    } else if (sys.id === 'world_ecology') {
      events = (state.worldEcology?.deposits?.length ?? 0) + (state.worldEcology?.fields?.length ?? 0);
    }

    if (!enabled) status = 'Disabled';
    else if (calls === 0 && events === 0 && status === 'Active') status = 'Dormant';

    return {
      id: sys.id,
      name: sys.id,
      category: sys.worldDomain,
      modulePath: sys.modulePath,
      status,
      observability: obs,
      enabled,
      updateCadence: sys.updateCadence,
      callsCount: calls,
      successCount: Math.max(0, calls - failed),
      failedCount: failed,
      eventCount: events,
      avgCpuMs: round(avgCpu, 3),
      lastActiveTick: events > 0 || calls > 0 ? state.tick : -1,
      dependencies: sys.linksTo,
      notes: sys.notes,
    };
  });

  // Add explicit check for ERA Integration & Local TTS adapter
  systems.push({
    id: 'era_integration',
    name: 'ERA × RZX Integration',
    category: 'observability',
    modulePath: 'src/sim/eraIntegration.ts',
    status: state.ablation?.eraIntegrationEnabled !== false ? 'Active' : 'Disabled',
    observability: era ? 'OBSERVED' : 'NOT_INSTRUMENTED',
    enabled: state.ablation?.eraIntegrationEnabled !== false,
    updateCadence: 'every 16 ticks',
    callsCount: era?.telemetry.possibilityChecks ?? 0,
    successCount: era?.telemetry.transitionsRecorded ?? 0,
    failedCount: era?.telemetry.failedTransitions ?? 0,
    eventCount: era?.transitions.length ?? 0,
    avgCpuMs: round(era?.telemetry.lastTickCpuMs ?? 0, 3),
    lastActiveTick: era?.telemetry.lastStepTick ?? -1,
    dependencies: ['physical_economy', 'world_autonomy', 'relational_comm', 'politics_armies'],
    notes: 'Read-only поля возможностей и причинный граф.',
  });
  systems.push({
    id: 'local_tts',
    name: 'Local TTS Adapter',
    category: 'social',
    modulePath: 'src/audio/localTts.ts',
    status: (rc?.telemetry.ttsCalls ?? 0) > 0 ? 'Active' : 'Dormant',
    observability: 'PARTIAL',
    enabled: true,
    updateCadence: 'on-demand (Inspector)',
    callsCount: rc?.telemetry.ttsCalls ?? 0,
    successCount: rc?.telemetry.ttsCalls ?? 0,
    failedCount: 0,
    eventCount: rc?.telemetry.ttsCacheHits ?? 0,
    avgCpuMs: 0,
    lastActiveTick: -1,
    dependencies: ['relational_comm'],
    notes: 'Вызывается вручную из инспектора; фоновое авто-озвучивание 3D-сцены не включено.',
  });

  // === Internal Mechanics Audit (RZX + Domain) ===
  const mechanics: AuditedMechanicRow[] = [
    {
      id: 'rzx_perception',
      parentSystem: 'rzx_core',
      name: 'Perception / Mirror Inference',
      observability: 'OBSERVED',
      status: alive.some((s) => Object.keys(s.rzx.mirror).length > 0) ? 'Active' : 'Suppressed',
      expectedInput: 'Видимые соседи и внешние сигналы',
      actualInput: `${alive.reduce((a, s) => a + Object.keys(s.rzx.mirror).length, 0)} записей mirror`,
      outputCount: alive.reduce((a, s) => a + Object.keys(s.rzx.mirror).length, 0),
      consequenceCount: rc?.telemetry.rzxChanges ?? 0,
      notes: 'Активный потребитель: RZX action scoring, PFC danger override, CardScorer, stepCombatAndRaids, JointPlan.',
    },
    {
      id: 'rzx_dialectic_field',
      parentSystem: 'rzx_core',
      name: 'DialecticField (Synthesis / Collapse / Echo)',
      observability: 'OBSERVED',
      status: alive.some((s) => Boolean(s.rzx.dialecticField && s.rzx.dialecticField.dominantSynthesis)) ? 'Active' : 'Suppressed',
      expectedInput: '8 ResonantToken + модификаторы памяти/мемов/Mirror',
      actualInput: `${alive.filter((s) => s.rzx.dialecticField).length} полей`,
      outputCount: alive.reduce((a, s) => a + (s.rzx.dialecticField?.echoIds.length ?? 0), 0),
      consequenceCount: alive.reduce((a, s) => a + (s.rzx.dialecticField?.collapsedIds.length ?? 0), 0),
      notes: (() => {
        const withDf = alive.filter((s) => s.rzx.dialecticField);
        if (withDf.length === 0) return 'DialecticField не инициализировано.';
        const avgConflict = withDf.reduce((a, s) => a + (s.rzx.dialecticField?.conflictEnergy ?? 0), 0) / withDf.length;
        const avgCoherence = withDf.reduce((a, s) => a + (s.rzx.dialecticField?.coherence ?? 0), 0) / withDf.length;
        const suppressed = withDf.reduce((a, s) => a + (s.rzx.dialecticField?.suppressedIds.length ?? 0), 0);
        const echoed = withDf.reduce((a, s) => a + (s.rzx.dialecticField?.echoIds.length ?? 0), 0);
        return `conflict=${avgConflict.toFixed(2)}, coherence=${avgCoherence.toFixed(2)}, suppressed=${suppressed}, echoed=${echoed} (collapse недеструктивен).`;
      })(),
    },
    {
      id: 'rzx_pfc_inhibition',
      parentSystem: 'rzx_core',
      name: 'PFC Inhibition & Override',
      observability: 'OBSERVED',
      status: alive.some((s) => s.rzx.lastDecisionTrace?.pfcInhibited) ? 'Active' : 'Suppressed',
      expectedInput: 'Риск, threat, horizon, Mirror, conflictEnergy',
      actualInput: `${alive.filter((s) => s.rzx.lastDecisionTrace).length} трасс`,
      outputCount: alive.filter((s) => s.rzx.lastDecisionTrace?.pfcInhibited).length,
      consequenceCount: alive.filter((s) => Boolean(s.rzx.lastDecisionTrace?.pfcReason)).length,
      notes: (() => {
        const sample = alive.find((s) => s.rzx.lastDecisionTrace?.pfcInhibited)?.rzx.lastDecisionTrace;
        return sample ? `Пример: ${sample.pfcReason}` : 'Ожидание ингибирующего вмешательства PFC.';
      })(),
    },
    {
      id: 'rzx_decision_trace',
      parentSystem: 'rzx_core',
      name: 'RZX Decision Trace (Causal Chain)',
      observability: 'OBSERVED',
      status: alive.some((s) => (s.rzx.lastDecisionTrace?.causalChain?.length ?? 0) > 0) ? 'Active' : 'Suppressed',
      expectedInput: 'Полный цикл Perception→Memory→DialecticField→Limbic→PFC→Mirror→Action',
      actualInput: `${alive.filter((s) => (s.rzx.lastDecisionTrace?.appliedOperators?.length ?? 0) > 0).length} трасс с операторами`,
      outputCount: alive.filter((s) => s.rzx.lastDecisionTrace).length,
      consequenceCount: alive.reduce((a, s) => a + (s.rzx.lastDecisionTrace?.causalChain?.length ?? 0), 0),
      notes: (() => {
        const s = alive.find((x) => (x.rzx.lastDecisionTrace?.causalChain?.length ?? 0) > 0);
        return s?.rzx.lastDecisionTrace?.causalChain?.slice(-3).join(' → ') ?? 'Трасса ещё не собрана.';
      })(),
    },
    {
      id: 'rzx_memory',
      parentSystem: 'rzx_core',
      name: 'Memory Encoding & Retrieval',
      observability: 'OBSERVED',
      status: alive.reduce((a, s) => a + s.memories.length, 0) > 0 ? 'Active' : 'Suppressed',
      expectedInput: 'События, наблюдения, речь',
      actualInput: `${alive.reduce((a, s) => a + s.memories.length, 0)} следов памяти`,
      outputCount: rc?.telemetry.memoryUpdates ?? 0,
      consequenceCount: rc?.telemetry.rzxChanges ?? 0,
      notes: 'Разделяет episodic, social и rumor.',
    },
    {
      id: 'rzx_feedback',
      parentSystem: 'rzx_core',
      name: 'FeedbackLoop (Cards + World + Raids)',
      observability: 'OBSERVED',
      status: alive.some((s) => s.rzx.lastFeedback.length > 0) ? 'Active' : 'Suppressed',
      expectedInput: 'Ожидаемый vs фактический исход (действия, карты, рейды)',
      actualInput: `${alive.reduce((a, s) => a + s.rzx.lastFeedback.length, 0)} записей`,
      outputCount: alive.reduce((a, s) => a + s.rzx.lastFeedback.length, 0),
      consequenceCount: alive.reduce((a, s) => a + Object.keys(s.rzx.cardOutcomeMemory ?? {}).length, 0),
      notes: 'Сдвигает bias ResonantToken, DialecticField echo, PFC inhibition и cardOutcomeMemory.',
    },
    {
      id: 'rzx_card_selection',
      parentSystem: 'action_cards',
      name: 'Card Selection (4-Layer Neutral + RZX Full)',
      observability: 'OBSERVED',
      status: totalSelections > 0 ? (dominantCards[0]?.sharePct > 30 ? 'Dominant' : 'Active') : 'Suppressed',
      expectedInput: 'Репертуар + tokens + operators + DialecticField + Mirror + PFC + cardOutcomeMemory',
      actualInput: `${totalSelections} выборов`,
      outputCount: totalSelections,
      consequenceCount: auditLog.filter((a) => Boolean(a.outcome)).length,
      notes: `Покрытие каталога: ${cards.length - neverUsedCards.length}/${cards.length}. С исходом/обратной связью: ${auditLog.filter((a) => Boolean(a.feedback)).length}/${auditLog.length}.`,
    },
    {
      id: 'comm_rumor_drift',
      parentSystem: 'relational_comm',
      name: 'Rumor Chains & Drift',
      observability: 'OBSERVED',
      status: (rc?.telemetry.rumorsCreated ?? 0) > 0 ? 'Active' : 'Suppressed',
      expectedInput: 'Пересказы убеждений (hop >= 1)',
      actualInput: `${rc?.telemetry.rumorHops ?? 0} перескоков`,
      outputCount: rc?.telemetry.rumorsCreated ?? 0,
      consequenceCount: rc?.telemetry.rumorDistortions ?? 0,
      notes: 'Не изменяет объективные WorldEventRecord.',
    },
    {
      id: 'comm_lie_exposure',
      parentSystem: 'relational_comm',
      name: 'Deception & Lie Exposure',
      observability: 'OBSERVED',
      status: (rc?.telemetry.liesTold ?? 0) > 0 ? 'Active' : 'Suppressed',
      expectedInput: 'Ложные заявления + свидетели',
      actualInput: `${rc?.telemetry.liesTold ?? 0} лжи`,
      outputCount: rc?.telemetry.liesExposed ?? 0,
      consequenceCount: rc?.telemetry.liesExposed ?? 0,
      notes: 'Разоблачение снижает доверие и репутацию.',
    },
    {
      id: 'comm_memes',
      parentSystem: 'relational_comm',
      name: 'Meme Transmission',
      observability: 'OBSERVED',
      status: (rc?.telemetry.memeTransmissions ?? 0) > 0 ? 'Active' : 'Suppressed',
      expectedInput: 'Речевое обучение мемам',
      actualInput: `${rc?.telemetry.memeTransmissions ?? 0} передач`,
      outputCount: rc?.telemetry.memAdoptedCount ?? 0,
      consequenceCount: rc?.telemetry.memAdoptedCount ?? 0,
      notes: 'Синхронизируется в IndividualCulturalProfile.memes.',
    },
    {
      id: 'autonomy_infection',
      parentSystem: 'world_autonomy',
      name: 'Undead Field Infection',
      observability: 'OBSERVED',
      status: Object.values(wa?.fieldInfections ?? {}).some((f) => f.stage !== 'clean') ? 'Active' : 'Suppressed',
      expectedInput: 'Контакт нежити с полями',
      actualInput: `${Object.keys(wa?.fieldInfections ?? {}).length} полей отслеживается`,
      outputCount: Object.values(wa?.fieldInfections ?? {}).filter((f) => f.stage !== 'clean').length,
      consequenceCount: era?.telemetry.transitionsByDirection['biological->physical'] ?? 0,
      notes: 'Снижает продуктивность полей и даёт реакцию живых.',
    },
    {
      id: 'pol_trade_chain',
      parentSystem: 'politics_armies',
      name: 'Physical Trade Deals & Robbery',
      observability: 'OBSERVED',
      status: (pa?.deals.length ?? 0) > 0 ? 'Active' : 'Suppressed',
      expectedInput: 'Спрос + монеты + караван',
      actualInput: `${pa?.deals.length ?? 0} сделок`,
      outputCount: pa?.deals.filter((d) => d.status === 'delivered').length ?? 0,
      consequenceCount: pa?.deals.filter((d) => d.status === 'robbed').length ?? 0,
      notes: 'Сохраняемая монетная масса.',
    },
    {
      id: 'pol_army_lod',
      parentSystem: 'politics_armies',
      name: 'Fractional Army & Reversible LOD',
      observability: 'OBSERVED',
      status: (pa?.armies.length ?? 0) > 0 ? 'Active' : 'Suppressed',
      expectedInput: 'Контингенты + командиры + приказы',
      actualInput: `${pa?.armies.length ?? 0} армий`,
      outputCount: pa?.orders.length ?? 0,
      consequenceCount: pa?.armies.reduce((a, ar) => a + ar.memberIds.length, 0) ?? 0,
      notes: 'Сохраняет 100% ID бойцов.',
    },
  ];
  const suppressedMechanics = mechanics.filter((m) => m.status === 'Suppressed');
  const dominantMechanics = mechanics.filter((m) => m.status === 'Dominant' || m.outputCount > 100);

  // === Survival & Population Audit ===
  const livingNonUndead = alive.filter((s) => s.species !== 'undead');
  const undeadList = alive.filter((s) => s.species === 'undead');
  const undeadZeroNeedVerified = undeadList.every((u) => u.fatigue === 0 && u.energy >= 0.99 && u.hydration >= 0.99);

  const avgEnergy = livingNonUndead.length ? round(livingNonUndead.reduce((a, s) => a + s.energy, 0) / livingNonUndead.length) : 1;
  const minEnergy = livingNonUndead.length ? round(Math.min(...livingNonUndead.map((s) => s.energy))) : 1;
  const avgHydration = livingNonUndead.length ? round(livingNonUndead.reduce((a, s) => a + s.hydration, 0) / livingNonUndead.length) : 1;
  const minHydration = livingNonUndead.length ? round(Math.min(...livingNonUndead.map((s) => s.hydration))) : 1;
  const avgFatigue = livingNonUndead.length ? round(livingNonUndead.reduce((a, s) => a + s.fatigue, 0) / livingNonUndead.length) : 0;
  const maxFatigue = livingNonUndead.length ? round(Math.max(...livingNonUndead.map((s) => s.fatigue))) : 0;
  const avgIntegrity = alive.length ? round(alive.reduce((a, s) => a + s.integrity, 0) / alive.length) : 0;

  const hungerBins = {
    healthy: livingNonUndead.filter((s) => s.energy >= 0.5).length,
    hungry: livingNonUndead.filter((s) => s.energy >= 0.25 && s.energy < 0.5).length,
    critical: livingNonUndead.filter((s) => s.energy < 0.25).length,
  };
  const thirstBins = {
    healthy: livingNonUndead.filter((s) => s.hydration >= 0.5).length,
    thirsty: livingNonUndead.filter((s) => s.hydration >= 0.25 && s.hydration < 0.5).length,
    critical: livingNonUndead.filter((s) => s.hydration < 0.25).length,
  };
  const totalHubGrain = round(state.hubs.reduce((a, h) => a + (h.stores.grain ?? 0), 0), 1);
  const totalHubWater = round(state.hubs.reduce((a, h) => a + (h.stores.water ?? 0), 0), 1);
  const foodExistsWhileHungry = totalHubGrain > 15 && hungerBins.critical > 0;

  const deathsByCause: Record<string, number> = {};
  const deathLog = (ss as unknown as { deathLog?: Array<{ category?: string; cause?: string }> })?.deathLog ?? [];
  for (const d of deathLog) {
    const c = d.category ?? d.cause ?? 'unknown';
    deathsByCause[c] = (deathsByCause[c] ?? 0) + 1;
  }
  if (deathLog.length === 0 && dead.length > 0) {
    deathsByCause['unknown_or_combat'] = dead.length;
  }

  // Population per faction
  const population = (state.factions ?? []).map((f) => {
    const fSubs = allSubjects.filter((s) => s.factionId === f.id);
    const fAlive = fSubs.filter((s) => s.alive);
    const fDead = fSubs.length - fAlive.length;
    const actCount: Record<string, number> = {};
    for (const s of fAlive) {
      const ak = s.rzx.sharedIntent.actionKind;
      actCount[ak] = (actCount[ak] ?? 0) + 1;
    }
    const topAction = Object.entries(actCount).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'none';
    const sp = (fAlive[0]?.species ?? fSubs[0]?.species ?? 'human') as SpeciesId;
    return {
      factionId: f.id,
      factionName: f.name,
      species: sp,
      alive: fAlive.length,
      dead: fDead,
      avgEnergy: fAlive.length ? round(fAlive.reduce((a, s) => a + s.energy, 0) / fAlive.length) : 0,
      avgHydration: fAlive.length ? round(fAlive.reduce((a, s) => a + s.hydration, 0) / fAlive.length) : 0,
      avgThreat: fAlive.length ? round(fAlive.reduce((a, s) => a + s.rzx.limbic.threat, 0) / fAlive.length) : 0,
      cardSelections: auditLog.filter((r) => r.factionId === f.id).length,
      topAction,
    };
  });

  // === Behavioral Diversity Index ===
  const actionFreqs = actions.filter((a) => a.source === 'shared_intent').map((a) => a.count);
  const totalAct = actionFreqs.reduce((a, b) => a + b, 0);
  let shannonEntropy = 0;
  let herfindahlIndex = 0;
  for (const c of actionFreqs) {
    const p = safeDiv(c, totalAct);
    if (p > 0) {
      shannonEntropy -= p * Math.log2(p);
      herfindahlIndex += p * p;
    }
  }
  const uniqueCardsUsed = cards.length - neverUsedCards.length;
  const individualAvgUniqueActions = alive.length
    ? round(alive.reduce((a, s) => a + new Set(s.recentActions ?? []).size, 0) / alive.length, 2)
    : 0;
  const factionTops = new Set(population.map((p) => p.topAction));
  const betweenFactionDifference = population.length > 1 ? round(safeDiv(factionTops.size, population.length), 2) : 0;

  const diversity: DiversityMetrics = {
    uniqueActions: actionFreqs.length,
    uniqueCardsUsed,
    totalCatalogCards: cards.length,
    cardCoverageRatio: round(safeDiv(uniqueCardsUsed, cards.length), 4),
    unusedCardRatio: round(safeDiv(neverUsedCards.length, cards.length), 4),
    shannonEntropy: round(shannonEntropy, 3),
    herfindahlIndex: round(herfindahlIndex, 3),
    individualAvgUniqueActions,
    betweenFactionDifference,
    interpretationNote: 'Высокая энтропия сама по себе не доказывает качественную эмерджентность — сопоставляйте с доминированием и аномалиями.',
  };

  // === Economy, Social, Combat ===
  const economy = {
    hubsGrain: totalHubGrain,
    hubsWater: totalHubWater,
    hubsTimber: round(state.hubs.reduce((a, h) => a + (h.stores.timber ?? 0), 0), 1),
    hubsStone: round(state.hubs.reduce((a, h) => a + (h.stores.stone ?? 0), 0), 1),
    hubsTools: round(state.hubs.reduce((a, h) => a + (h.stores.tools ?? 0), 0), 1),
    fieldsTotal: pe?.fields?.length ?? 0,
    infectedFields: Object.values(wa?.fieldInfections ?? {}).filter((f) => f.stage === 'contaminated' || f.stage === 'actively_spreading' || f.stage === 'heavily_infected' || f.stage === 'overrun').length,
    transfersActive: pe?.transfers?.length ?? 0,
    buildingsTotal: se?.buildings?.length ?? 0,
    degradedBuildings: Object.values(wa?.buildingStates ?? {}).filter((b) => (b.structuralIntegrity ?? 1) < 0.45).length,
    coinMinted: pa?.totalCoinMinted ?? 0,
    coinCirculation: pa ? getTotalCoinInCirculation(pa) : 0,
    dealsTotal: pa?.deals.length ?? 0,
    dealsDelivered: pa?.deals.filter((d) => d.status === 'delivered').length ?? 0,
    dealsRobbed: pa?.deals.filter((d) => d.status === 'robbed').length ?? 0,
    roadsTotal: state.roads.length + (pa?.roadProjects.filter((rp) => rp.status === 'completed').length ?? 0),
  };

  const relTrustSamples: number[] = [];
  let overloadedNpcs = 0;
  for (const s of alive.slice(0, 200)) {
    const rels = Object.values(s.relations);
    if (rels.length) relTrustSamples.push(rels.reduce((a, r) => a + r.trust, 0) / rels.length);
    if (s.rzx.attentionLoad > 0.85) overloadedNpcs += 1;
  }

  const social = {
    messagesSpoken: rc?.telemetry.messagesSpoken ?? 0,
    messagesHeard: rc?.telemetry.messagesHeard ?? 0,
    messagesDetailed: rc?.telemetry.messagesDetailed ?? 0,
    messagesPartial: rc?.telemetry.messagesPartial ?? 0,
    messagesBelieved: rc?.telemetry.messagesBelieved ?? 0,
    messagesDoubted: rc?.telemetry.messagesDoubted ?? 0,
    rumorsCreated: rc?.telemetry.rumorsCreated ?? 0,
    rumorHops: rc?.telemetry.rumorHops ?? 0,
    rumorDistortions: rc?.telemetry.rumorDistortions ?? 0,
    liesTold: rc?.telemetry.liesTold ?? 0,
    liesExposed: rc?.telemetry.liesExposed ?? 0,
    memeTransmissions: rc?.telemetry.memeTransmissions ?? 0,
    jointPlansFormed: rc?.telemetry.jointPlansFormed ?? 0,
    crossFactionTransfers: rc?.telemetry.crossFactionTransfers ?? 0,
    ttsCalls: rc?.telemetry.ttsCalls ?? 0,
    avgRelationTrust: relTrustSamples.length ? round(relTrustSamples.reduce((a, b) => a + b, 0) / relTrustSamples.length) : 0.5,
    overloadedNpcs,
  };

  const combat = {
    activeSkirmishes: state.skirmishes?.length ?? 0,
    casualties: state.combatCasualties ?? 0,
    foodRaids: state.foodRaidsCount ?? 0,
    cargoRaids: state.cargoRaidsCount ?? 0,
    armiesCount: pa?.armies.length ?? 0,
    totalArmyMembers: pa?.armies.reduce((a, ar) => a + ar.memberIds.length, 0) ?? 0,
    ordersSent: pa?.orders.length ?? 0,
    patrolsActive: wa?.patrols?.length ?? 0,
    crisisCouncils: wa?.crisisResponses?.length ?? 0,
    localConflictIntents: Object.keys(wa?.conflictIntents ?? {}).length,
    warsActive: pa ? Object.values(pa.relations).filter((r) => r.tags.includes('war')).length : 0,
  };

  // === Anomaly Detection (evidence-backed, ZERO auto-fixes!) ===
  const anomalies: AnomalyRecord[] = [];
  const lodViolations = lastStepTel?.nonMilitaryLodViolations ?? [];
  const nonMilitaryLodLive = allSubjects.filter(
    (s) => s.alive && s.cognitionLod !== 'full' && !pa?.npcToArmyId?.[s.id],
  );
  if (nonMilitaryLodLive.length > 0 || lodViolations.length > 0) {
    const sample = nonMilitaryLodLive[0];
    const lastV = lodViolations[lodViolations.length - 1];
    anomalies.push({
      id: 'anom-non-military-lod',
      severity: 'high',
      category: 'lod_policy',
      title: 'Нарушение политики LOD: невоенный NPC в упрощённом LOD',
      evidence: sample
        ? `Живой NPC ${sample.id} в cognitionLod=${sample.cognitionLod} (всего нарушений: ${nonMilitaryLodLive.length}, история: ${lodViolations.length})`
        : `Зафиксировано ${lodViolations.length} восстановлений (последнее: ${lastV?.npcId} из ${lastV?.previousLod} в ${lastV?.system})`,
      affectedSystems: [lastV?.system ?? 'world_step', 'frequency_lab'],
      suspectedCause: sample ? 'Постороннее изменение cognitionLod вне армейского модуля.' : lastV?.reason ?? 'Миграция старого сохранения.',
      confidence: 1.0,
    });
  }
  if (dominantCards[0] && dominantCards[0].sharePct >= 25) {
    anomalies.push({
      id: 'anom-card-dom',
      severity: 'medium',
      category: 'cards',
      title: `Доминирование карточки «${dominantCards[0].name}»`,
      evidence: `${dominantCards[0].sharePct}% всех активаций (${dominantCards[0].selected}/${totalSelections})`,
      affectedSystems: ['action_cards', 'rzx_core'],
      suspectedCause: 'Универсально высокий вес или слабая конкуренция альтернатив.',
      confidence: 0.76,
    });
  }
  if (foodExistsWhileHungry) {
    anomalies.push({
      id: 'anom-food-paradox',
      severity: 'high',
      category: 'survival',
      title: 'Голодающие NPC при наличии зерна в хабах',
      evidence: `Критически голодных: ${hungerBins.critical}, зерно в хабах: ${totalHubGrain}`,
      affectedSystems: ['survival_biology', 'physical_economy'],
      suspectedCause: 'Разрыв в цепочке Need → Search → Transport → Consumption.',
      confidence: 0.82,
    });
  }
  if (state.tick >= 60 && social.messagesSpoken === 0) {
    anomalies.push({
      id: 'anom-silent-world',
      severity: 'medium',
      category: 'communication',
      title: 'Отсутствие речевой активности',
      evidence: `tick=${state.tick}, messagesSpoken=0`,
      affectedSystems: ['relational_comm'],
      suspectedCause: 'Высокий порог talkativeness или отключён флаг relationalCommunicationEnabled.',
      confidence: 0.7,
    });
  }
  if (economy.coinMinted > 0 && Math.abs(economy.coinCirculation - economy.coinMinted) > 0.01) {
    anomalies.push({
      id: 'anom-coin-leak',
      severity: 'critical',
      category: 'economy',
      title: 'Нарушен инвариант сохранения монетной массы',
      evidence: `minted=${economy.coinMinted}, circulation=${economy.coinCirculation}`,
      affectedSystems: ['politics_armies'],
      suspectedCause: 'Утечка или двойное начисление при сделке/грабеже.',
      confidence: 0.96,
    });
  }
  if (loops.some((l) => l.classification === 'pathological')) {
    const pCount = loops.filter((l) => l.classification === 'pathological').length;
    anomalies.push({
      id: 'anom-loops',
      severity: 'medium',
      category: 'behavior',
      title: `Патологические поведенческие циклы (${pCount})`,
      evidence: loops.filter((l) => l.classification === 'pathological').slice(0, 3).map((l) => `${l.npcName}: ${l.pattern}`).join(', '),
      affectedSystems: ['rzx_core', 'world_core'],
      suspectedCause: 'Нехватка выхода из повторяющейся задачи/недоступная цель.',
      confidence: 0.72,
    });
  }
  if (systems.some((s) => s.status === 'Duplicated')) {
    anomalies.push({
      id: 'anom-dup-rumors',
      severity: 'low',
      category: 'architecture',
      title: 'Обнаружено дублирование системы слухов',
      evidence: 'worldEntities.rumors сосуществует с каноническим relationalComm.rumorChains',
      affectedSystems: ['legacy_rumors', 'relational_comm'],
      suspectedCause: 'Обратная совместимость со старыми booster-карточками.',
      confidence: 0.99,
    });
  }
  if (totalSelections > 0 && safeDiv(neverUsedCards.length, cards.length) > 0.9) {
    anomalies.push({
      id: 'anom-low-card-coverage',
      severity: 'medium',
      category: 'cards',
      title: 'Низкое покрытие каталога карточек',
      evidence: `Использовано ${uniqueCardsUsed}/${cards.length} (${round(diversity.cardCoverageRatio * 100, 1)}%)`,
      affectedSystems: ['action_cards'],
      suspectedCause: 'Короткий прогон или редкие условия активации.',
      confidence: 0.65,
    });
  }

  // === Calibration Recommendations (ANALYTICAL ONLY — never auto-applied!) ===
  const calibration: CalibrationCandidate[] = anomalies.map((an, idx) => {
    if (an.id === 'anom-card-dom') {
      return {
        id: `cal-${idx + 1}`,
        action: 'REBALANCE',
        problem: an.title,
        evidence: an.evidence,
        affectedMechanics: an.affectedSystems,
        suspectedCause: an.suspectedCause,
        proposedChange: 'Увеличить затухание повторяемости или проверить порог необходимости.',
        expectedEffect: 'Снижение концентрации действий и рост разнообразия.',
        sideEffects: 'Риск снижения частоты базовых полезных действий при сильном штрафе.',
        confidence: an.confidence,
      };
    }
    if (an.id === 'anom-food-paradox') {
      return {
        id: `cal-${idx + 1}`,
        action: 'UNBLOCK',
        problem: an.title,
        evidence: an.evidence,
        affectedMechanics: an.affectedSystems,
        suspectedCause: an.suspectedCause,
        proposedChange: 'Проверить доступность взятия еды из склада хаба и пополнение рюкзака.',
        expectedEffect: 'Снижение смертности от голода при полных закромах.',
        sideEffects: 'Ускорение расхода зерна в хабах.',
        confidence: an.confidence,
      };
    }
    if (an.id === 'anom-coin-leak') {
      return {
        id: `cal-${idx + 1}`,
        action: 'FIX',
        problem: an.title,
        evidence: an.evidence,
        affectedMechanics: an.affectedSystems,
        suspectedCause: an.suspectedCause,
        proposedChange: 'Найти операцию, теряющую или дублирующую монету в tradeDeal/robbery.',
        expectedEffect: 'Восстановление строгого инварианта coinCirculation === totalCoinMinted.',
        sideEffects: 'Нет.',
        confidence: an.confidence,
      };
    }
    if (an.id === 'anom-dup-rumors') {
      return {
        id: `cal-${idx + 1}`,
        action: 'REMOVE DUPLICATION',
        problem: an.title,
        evidence: an.evidence,
        affectedMechanics: an.affectedSystems,
        suspectedCause: an.suspectedCause,
        proposedChange: 'Постепенно перенести booster-карточки слухов на relationalComm.rumorChains.',
        expectedEffect: 'Единый граф слухов и снижение шума в сохранениях.',
        sideEffects: 'Требуется обновление тестов boosterCards.',
        confidence: 0.92,
      };
    }
    return {
      id: `cal-${idx + 1}`,
      action: totalSelections < 20 ? 'INSUFFICIENT DATA' : 'BOOST',
      problem: an.title,
      evidence: an.evidence,
      affectedMechanics: an.affectedSystems,
      suspectedCause: an.suspectedCause,
      proposedChange: 'Собрать более длинный прогон перед изменением параметров.',
      expectedEffect: 'Уточнение причины редкой или нулевой активности.',
      sideEffects: 'Нет.',
      confidence: 0.55,
    };
  });

  if (calibration.length === 0) {
    calibration.push({
      id: 'cal-preserve',
      action: 'PRESERVE',
      problem: 'Критических аномалий не выявлено',
      evidence: `tick=${state.tick}, alive=${alive.length}/${filteredSubjects.length}`,
      affectedMechanics: ['world_core'],
      suspectedCause: 'Текущие инварианты соблюдены.',
      proposedChange: 'Сохранить текущие параметры до более длительного прогона.',
      expectedEffect: 'Стабильность поведения.',
      sideEffects: 'Нет.',
      confidence: 0.7,
    });
  }

  // === Timeline ===
  const timeline: ObservatorySnapshot['timeline'] = [];
  for (const ev of state.causalLog.slice(-40)) {
    timeline.push({ tick: ev.tick, source: 'causalLog', kind: ev.kind, summary: ev.objectiveSummary });
  }
  for (const tr of (era?.transitions ?? []).slice(-20)) {
    timeline.push({ tick: tr.tick, source: 'era', kind: tr.direction, summary: tr.summaryRu });
  }
  for (const m of (rc?.messages ?? []).slice(-16)) {
    timeline.push({ tick: m.createdTick, source: 'comm', kind: `${m.speechAct}:${m.category}`, summary: m.summaryRu });
  }
  timeline.sort((a, b) => b.tick - a.tick);

  // === Performance ===
  const rzxSub = lastStepTel?.lastSubsystems;
  const rzxCoreMs = rzxSub
    ? (rzxSub.mirror ?? 0) +
      (rzxSub.dialecticField ?? 0) +
      (rzxSub.feedbackLoop ?? 0) +
      (rzxSub.cardEvaluation ?? 0) +
      (rzxSub.cardExecution ?? 0)
    : 0;
  const perfHistory = lastStepTel?.history ?? [];
  const avgHistoryStepMs = perfHistory.length
    ? perfHistory.reduce((acc, s) => acc + s.stepMs, 0) / perfHistory.length
    : (lastStepTel?.latest?.stepMs ?? 0);
  const armyLodDistribution = getArmyLodDistribution(state);
  const nonMilitaryLodCount = allSubjects.filter(
    (s) => s.alive && s.cognitionLod !== 'full' && !pa?.npcToArmyId?.[s.id],
  ).length;
  const latestSample = lastStepTel?.latest;
  const maxStateAgeLive = allSubjects.reduce((mx, s) => {
    if (!s.alive || !s.scheduler) return mx;
    return Math.max(mx, state.tick - s.scheduler.lastFullUpdateTick);
  }, 0);
  const subsystemCpuMs: Record<string, number> = rzxSub
    ? {
        physics: round(rzxSub.physics ?? 0, 2),
        perception: round(rzxSub.perception ?? 0, 2),
        memory: round(rzxSub.memory ?? 0, 2),
        limbic: round(rzxSub.limbic ?? 0, 2),
        pfc: round(rzxSub.pfc ?? 0, 2),
        leftChannel: round(rzxSub.leftChannel ?? 0, 2),
        rightChannel: round(rzxSub.rightChannel ?? 0, 2),
        mirror: round(rzxSub.mirror ?? 0, 2),
        dialecticField: round(rzxSub.dialecticField ?? 0, 2),
        feedbackLoop: round(rzxSub.feedbackLoop ?? 0, 2),
        memeSystem: round(rzxSub.memeSystem ?? 0, 2),
        socialRelations: round(rzxSub.socialRelations ?? 0, 2),
        cardEvaluation: round(rzxSub.cardEvaluation ?? 0, 2),
        cardExecution: round(rzxSub.cardExecution ?? 0, 2),
        eventProcessing: round(rzxSub.eventProcessing ?? 0, 2),
        governance: round(rzxSub.governance ?? 0, 2),
        biology: round(rzxSub.biology ?? 0, 2),
      }
    : {};
  const performance = {
    totalNpcs: allSubjects.length,
    lodCounts,
    lastStepMs: round(latestSample?.stepMs ?? lastStepTel?.lastFrameTimeMs ?? 0, 2),
    avgStepMs: round(avgHistoryStepMs, 2),
    physicsCpuMs: round(rzxSub?.physics ?? 0, 2),
    rzxCpuMs: round(rzxCoreMs, 2),
    commCpuMs: round(rc?.telemetry.lastTickCpuMs ?? 0, 2),
    eraCpuMs: round(era?.telemetry.lastTickCpuMs ?? 0, 2),
    backlogDeferred: lastStepTel?.windowDeferredTasks ?? latestSample?.deferredTasks ?? 0,
    overdueUpdates: lastStepTel?.windowMissedDeadlines ?? latestSample?.missedDeadlines ?? 0,
    memoryEstimateMb: round(((allSubjects.length * 14 + (rc?.messages.length ?? 0) * 1.2 + auditLog.length * 0.9) / 1024), 2),
    nonLodNpcCount: allSubjects.filter((s) => s.alive && s.cognitionLod === 'full').length,
    nonMilitaryLodCount,
    nonMilitaryLodViolations: (lastStepTel?.nonMilitaryLodViolations ?? []).slice(-25),
    militaryParticipantCount: armyLodDistribution.militaryParticipantCount,
    armyGroupCount: armyLodDistribution.armyCount,
    armyLodDistribution,
    individualCognitiveUpdates: (lastStepTel?.windowPartialUpdates ?? 0) + (lastStepTel?.windowFullUpdates ?? 0),
    partialUpdates: lastStepTel?.windowPartialUpdates ?? 0,
    fullRzxUpdates: lastStepTel?.windowFullUpdates ?? 0,
    urgentUpdates: lastStepTel?.windowUrgentUpdates ?? latestSample?.urgentUpdates ?? 0,
    avgUpdateIntervalTicks: latestSample?.avgUpdateIntervalTicks ?? 0,
    maxCognitiveStateAgeTicks: Math.max(latestSample?.maxCognitiveStateAgeTicks ?? 0, maxStateAgeLive),
    subsystemCpuMs,
    migrationReport: state.freqLab?.migrationReport,
  };

  // === Real Computed Coverage ===
  const instrumentedSys = systems.filter((s) => s.observability === 'OBSERVED').length;
  const reasonsAvail = relevantLog.length > 0 ? round(safeDiv(relevantLog.filter((r) => Boolean(r.availabilityReason)).length * 100, relevantLog.length), 1) : 0;
  const causalPct = era ? round(safeDiv(era.transitions.length, Math.max(1, state.causalLog.length)) * 100, 1) : 0;

  // === Intent-Oriented Search, Memory, Guidance & Causal Trace (strictly READ-ONLY!) ===
  const sTel = state.searchTelemetry;
  const activeDossiers: ObservatorySnapshot['intentSearch']['activeDossiers'] = [];
  const guidancePairs: ObservatorySnapshot['intentSearch']['guidancePairs'] = [];
  let totalSpatialMemories = 0;
  let totalProtectedSpatialSlots = 0;
  let totalPersonMemories = 0;
  let totalRoutes = 0;

  for (const s of filteredSubjects) {
    const ssNpc = s.rzx?.searchState;
    if (!ssNpc) continue;
    totalSpatialMemories += ssNpc.spatialMemory?.length ?? 0;
    totalProtectedSpatialSlots += (ssNpc.spatialMemory ?? []).filter((m) => m.protectedSlot).length;
    totalPersonMemories += Object.keys(ssNpc.personMemory ?? {}).length;
    totalRoutes += ssNpc.routes?.length ?? 0;

    for (const d of ssNpc.dossiers ?? []) {
      if (d.status !== 'active' && activeDossiers.length >= 24) continue;
      if (activeDossiers.length < 32) {
        activeDossiers.push({
          id: d.id,
          npcId: s.id,
          npcName: s.name,
          originalIntentRu: d.originalIntentRu,
          currentGoalRu: d.currentGoalRu,
          triggerReasonRu: d.triggerReasonRu,
          category: d.category,
          strategy: d.strategy,
          stage: d.stage,
          priority: round(d.priority, 2),
          motivationalSalience: round(d.motivationalSalience, 2),
          contextVersion: d.contextVersion,
          openGaps: (d.gaps ?? []).filter((g) => !g.resolved).map((g) => g.descriptionRu).slice(0, 4),
          hypothesesCount: d.hypotheses?.length ?? 0,
          contradictionsCount: (d.hypotheses ?? []).filter((h) => h.verifiedStatus === 'contradicted').length,
          askedCount: d.askedHistory?.length ?? 0,
          refusalsCount: d.refusalIds?.length ?? 0,
          deceptionsCount: d.deceptionsDetected?.length ?? 0,
          evaluatedOptions: (d.lastEvaluatedOptions ?? []).slice(0, 4),
          causalTrace: (d.causalTrace ?? []).slice(-6).map((st) => ({
            tick: st.tick,
            phase: st.phase,
            summaryRu: st.summaryRu,
            chosenReasonRu: st.chosenReasonRu,
          })),
        });
      }
    }

    if (ssNpc.guidance && guidancePairs.length < 24) {
      guidancePairs.push({
        jointPlanId: ssNpc.guidance.jointPlanId,
        npcId: s.id,
        npcName: s.name,
        role: ssNpc.guidance.role,
        partnerId: ssNpc.guidance.partnerId,
        destinationLabel: ssNpc.guidance.destinationLabel,
        ownMotiveRu: ssNpc.guidance.ownMotiveRu,
        status: ssNpc.guidance.status,
        statusReasonRu: ssNpc.guidance.statusReasonRu,
      });
    }
  }

  const intentSearch: ObservatorySnapshot['intentSearch'] = {
    activeDossiersCount: filteredSubjects.reduce(
      (acc, s) => acc + (s.rzx?.searchState?.dossiers ?? []).filter((d) => d.status === 'active').length,
      0,
    ),
    searchesStarted: sTel?.searchesStarted ?? 0,
    searchesResolved: sTel?.searchesResolved ?? 0,
    searchesAbandoned: sTel?.searchesAbandoned ?? 0,
    inquiriesSent: sTel?.inquiriesSent ?? 0,
    inquiriesAnswered: sTel?.inquiriesAnswered ?? 0,
    inquiriesReaskedWithNewContext: sTel?.inquiriesReaskedWithNewContext ?? 0,
    intermediaryChains: sTel?.intermediaryChains ?? 0,
    guidanceRequests: sTel?.guidanceRequests ?? 0,
    guidanceAccepted: sTel?.guidanceAccepted ?? 0,
    guidanceRefused: sTel?.guidanceRefused ?? 0,
    guidanceDivergedAlternative: sTel?.guidanceDivergedAlternative ?? 0,
    deceptionsDetected: sTel?.deceptionsDetected ?? 0,
    misidentificationsOccurred: sTel?.misidentificationsOccurred ?? 0,
    misidentificationsCorrected: sTel?.misidentificationsCorrected ?? 0,
    rumorSearchInfluences: sTel?.rumorSearchInfluences ?? 0,
    guardInvestigationsStarted: sTel?.guardInvestigationsStarted ?? 0,
    guardIndependentVersions: sTel?.guardIndependentVersions ?? 0,
    staleMemoryChecks: sTel?.staleMemoryChecks ?? 0,
    protectedMemoriesPreserved: sTel?.protectedMemoriesPreserved ?? 0,
    strategySwitches: sTel?.strategySwitches ?? 0,
    totalSpatialMemories,
    totalProtectedSpatialSlots,
    totalPersonMemories,
    totalRoutes,
    activeDossiers,
    guidancePairs,
    recentEvents: (sTel?.recentEvents ?? []).slice(-24).reverse().map((ev) => ({
      tick: ev.tick,
      npcId: ev.npcId,
      npcName: ev.npcName,
      kind: ev.kind,
      summaryRu: ev.summaryRu,
    })),
  };

  // Strictly read-only snapshot of Integrated Cognition, Physiology, Combat, Social Network, Pride & Dialogue
  const ib = state.integratedBehavior;
  const ibTel = ib?.telemetry;
  const subjNameMap = new Map<string, string>();
  for (const s of state.subjects) subjNameMap.set(s.id, s.name);

  let bloodSum = 0;
  let bloodCnt = 0;
  let bleedingCount = 0;
  let weakenedCount = 0;
  let criticalCount = 0;
  let unconsciousCount = 0;
  let proneCount = 0;
  let bandagingCount = 0;
  const physSamples: ObservatorySnapshot['integratedBehavior']['physiology']['samples'] = [];
  const intentSamples: ObservatorySnapshot['integratedBehavior']['intents'] = [];

  for (const s of alive) {
    const p = s.physiology;
    const sp = s.species ?? s.biology?.species ?? 'human';
    const isUndead = sp === 'undead';
    if (p) {
      if (!isUndead) {
        bloodSum += p.bloodVolume;
        bloodCnt += 1;
      }
      if (p.bleedRate > 0.02) bleedingCount += 1;
      if (p.weaknessTier === 'weakened') weakenedCount += 1;
      if (p.weaknessTier === 'critical' || p.weaknessTier === 'collapsed') criticalCount += 1;
      if (p.consciousness === 'unconscious') unconsciousCount += 1;
      if (p.posture === 'prone' || p.posture === 'trying_to_rise' || p.posture === 'incapacitated') proneCount += 1;
      if (p.bandagingProgress > 0 && p.bandagingProgress < 1) bandagingCount += 1;
      if (
        physSamples.length < 24 &&
        (p.bleedRate > 0.01 ||
          (!isUndead && p.bloodVolume < 0.95) ||
          p.posture !== 'standing' ||
          p.consciousness !== 'alert' ||
          p.weaknessTier !== 'normal' ||
          (!isUndead && physSamples.length < 8))
      ) {
        physSamples.push({
          npcId: s.id,
          npcName: isUndead ? `${s.name} (нежить)` : s.name,
          bloodVolume: isUndead ? -1 : round(p.bloodVolume, 3),
          bleedRate: round(p.bleedRate, 3),
          weaknessTier: p.weaknessTier,
          consciousness: p.consciousness,
          posture: p.posture,
          balance: round(p.balance, 2),
          combatShock: round(p.combatShock, 2),
          bandageQuality: round(p.bandageQuality, 2),
        });
      }
    }
    const si = s.rzx?.sharedIntent;
    if (si && intentSamples.length < 28) {
      intentSamples.push({
        npcId: s.id,
        npcName: s.name,
        actionKind: si.actionKind,
        lifecycleStatus: si.lifecycleStatus ?? 'active',
        originalMotive: si.originalMotive ?? si.goal ?? '—',
        originalTargetId: si.originalTargetId,
        goal: si.goal,
        violenceLevel: si.violenceLevel ?? 'none',
        attemptCount: si.attemptCount ?? 0,
        competingCount: si.competingMotivations?.length ?? 0,
        revisionsCount: si.revisionHistory?.length ?? 0,
      });
    }
  }

  let totalKnownLinks = 0;
  let totalMemoryEntries = 0;
  if (ib) {
    for (const k of Object.keys(ib.knownLinksByNpc)) {
      totalKnownLinks += ib.knownLinksByNpc[k]?.length ?? 0;
    }
    for (const k of Object.keys(ib.socialMemoryByNpc)) {
      totalMemoryEntries += ib.socialMemoryByNpc[k]?.length ?? 0;
    }
  }

  const topBrokers = ib
    ? Object.values(ib.brokerageByNpc)
        .filter((b) => b.bridgeScore > 0 || b.introductionsMade > 0 || b.informalInfluence > 0.05)
        .sort((a, b) => b.informalInfluence - a.informalInfluence)
        .slice(0, 16)
        .map((b) => ({
          npcId: b.npcId,
          npcName: subjNameMap.get(b.npcId) ?? b.npcName,
          bridgeScore: round(b.bridgeScore, 3),
          credibilityPenalty: round(b.credibilityPenalty, 3),
          informalInfluence: round(b.informalInfluence, 3),
          distinctGroupBridges: b.distinctGroupBridges,
          introductionsMade: b.introductionsMade,
          active: b.active,
        }))
    : [];

  const integratedBehavior: ObservatorySnapshot['integratedBehavior'] = {
    telemetry: {
      fallsTotal: ibTel?.fallsTotal ?? 0,
      unconsciousTotal: ibTel?.unconsciousTotal ?? 0,
      riseAttemptsTotal: ibTel?.riseAttemptsTotal ?? 0,
      riseSuccessTotal: ibTel?.riseSuccessTotal ?? 0,
      bandagesCompleted: ibTel?.bandagesCompleted ?? 0,
      directionalStrikesTotal: ibTel?.directionalStrikesTotal ?? 0,
      directionalMissesTotal: ibTel?.directionalMissesTotal ?? 0,
      incidentalHitsTotal: ibTel?.incidentalHitsTotal ?? 0,
      proneStrikesTotal: ibTel?.proneStrikesTotal ?? 0,
      multiAttackerSuppressions: ibTel?.multiAttackerSuppressions ?? 0,
      collisionSeparations: ibTel?.collisionSeparations ?? 0,
      weaponSearchesStarted: ibTel?.weaponSearchesStarted ?? 0,
      intentRevisionsTotal: ibTel?.intentRevisionsTotal ?? 0,
      introductionsTotal: ibTel?.introductionsTotal ?? 0,
      achievementsShared: ibTel?.achievementsShared ?? 0,
      boastBacklashes: ibTel?.boastBacklashes ?? 0,
      truthWorsenedRelations: ibTel?.truthWorsenedRelations ?? 0,
      lieTemporarilyImproved: ibTel?.lieTemporarilyImproved ?? 0,
      floorInterruptions: ibTel?.floorInterruptions ?? 0,
      floorYields: ibTel?.floorYields ?? 0,
      groupAddresses: ibTel?.groupAddresses ?? 0,
      refusalsToListen: ibTel?.refusalsToListen ?? 0,
      postCombatHealerSearches: ibTel?.postCombatHealerSearches ?? 0,
      postCombatRevengeIntents: ibTel?.postCombatRevengeIntents ?? 0,
      witnessDivergences: ibTel?.witnessDivergences ?? 0,
    },
    intents: intentSamples,
    physiology: {
      avgBloodVolume: bloodCnt > 0 ? round(bloodSum / bloodCnt, 3) : 1,
      bleedingCount,
      weakenedCount,
      criticalCount,
      unconsciousCount,
      proneCount,
      bandagingCount,
      samples: physSamples,
    },
    combatIncidents: (ib?.combatIncidents ?? []).slice(-20).reverse().map((ci) => ({
      id: ci.id,
      tick: ci.tick,
      attackerName: subjNameMap.get(ci.attackerId) ?? ci.attackerName,
      defenderName: subjNameMap.get(ci.defenderId) ?? ci.defenderName,
      hit: ci.hit,
      missReason: ci.missReason,
      weaponUsed: ci.weaponUsed,
      damage: round(ci.damage, 3),
      armorMitigated: round(ci.armorMitigated, 2),
      bleedAdded: round(ci.bleedAdded, 3),
      causedFall: ci.causedFall,
      defenderWasProne: ci.defenderWasProne,
      attackerCountOnTarget: ci.attackerCountOnTarget,
      incidentalBystanderId: ci.incidentalBystanderId,
      hitZone: ci.hitZone,
    })),
    socialNetwork: {
      totalKnownLinks,
      totalMemoryEntries,
      introductions: (ib?.introductions ?? []).slice(-18).reverse().map((intro) => ({
        id: intro.id,
        tick: intro.tick,
        introducerName: subjNameMap.get(intro.introducerId) ?? intro.introducerName,
        personAName: subjNameMap.get(intro.personAId) ?? intro.personAName,
        personBName: subjNameMap.get(intro.personBId) ?? intro.personBName,
        motive: intro.motive,
        framing: intro.framing,
        summaryRu: intro.summaryRu,
      })),
      topBrokers,
    },
    reputationPride: {
      achievements: (ib?.achievementStories ?? []).slice(-18).reverse().map((a) => ({
        id: a.id,
        tick: a.tick,
        heroName: subjNameMap.get(a.heroId) ?? a.heroName,
        tellerName: subjNameMap.get(a.tellerId) ?? a.tellerName,
        titleRu: a.titleRu,
        isObjectiveTruth: a.isObjectiveTruth,
        boastLevel: round(a.boastLevel, 2),
        prideCount: a.listenerReactions.filter((r) => r.prideDelta > 0).length,
        envyCount: a.listenerReactions.filter((r) => r.envyDelta > 0).length,
        boastBacklashCount: a.listenerReactions.filter((r) => r.bragIrritation > 0.25).length,
      })),
    },
    dialogueFloor: {
      activeChannels: (ib?.dialogueChannels ?? []).slice(-12).map((ch) => ({
        id: ch.id,
        activeSpeakerName: subjNameMap.get(ch.activeSpeakerId) ?? ch.activeSpeakerName,
        startedTick: ch.startedTick,
        waitingCount: ch.requesters.length,
        listenerCount: ch.listeners.length,
        interruptedCount: ch.interruptedByIds.length,
        isGroupAddress: ch.isGroupAddress,
      })),
      recentEvents: (ib?.dialogueEvents ?? []).slice(-20).reverse().map((ev) => ({
        tick: ev.tick,
        speakerName: subjNameMap.get(ev.speakerId) ?? ev.speakerName,
        kind: ev.kind,
        targetName: ev.targetId ? subjNameMap.get(ev.targetId) ?? ev.targetId : undefined,
        heardCount: ev.heardCount,
        understoodCount: ev.understoodCount,
        summaryRu: ev.summaryRu,
      })),
    },
  };

  return {
    id: `snap-${Date.now()}-${state.tick}`,
    runId,
    capturedAtIso: new Date().toISOString(),
    profile: filter.profile,
    seed: state.seed,
    tick: state.tick,
    day: state.day,
    hourOfDay: state.hourOfDay,
    season: state.season,
    weather: state.weather,
    coverage: {
      cardsDiscoveredPct: 100,
      systemsRegisteredPct: round(safeDiv(instrumentedSys * 100, systems.length), 1),
      cardReasonsAvailablePct: reasonsAvail,
      causalTrackingPct: Math.min(100, causalPct),
      labels: {
        cards: 'OBSERVED',
        systems: 'OBSERVED',
        cardReasons: relevantLog.length > 0 ? 'OBSERVED' : 'PARTIAL',
        causalGraph: era ? 'OBSERVED' : 'PARTIAL',
        localTts: 'PARTIAL',
        deathCauses: deathLog.length > 0 ? 'OBSERVED' : 'INFERRED',
      },
    },
    overview: {
      totalNpcs: filteredSubjects.length,
      aliveNpcs: alive.length,
      deadNpcs: dead.length,
      hubsCount: state.hubs.length,
      factionsCount: state.factions?.length ?? 0,
      armiesCount: pa?.armies.length ?? 0,
      totalCardsInCatalog: cards.length,
      totalCardSelections: totalSelections,
      totalCoinInCirculation: economy.coinCirculation,
      activeSkirmishes: combat.activeSkirmishes,
      activeRumors: social.rumorsCreated,
      eraTransitions: era?.transitions.length ?? 0,
      lodCounts,
    },
    systems,
    mechanics,
    suppressedMechanics,
    dominantMechanics,
    cards,
    neverUsedCards,
    dominantCards,
    actions,
    loops,
    survival: {
      avgEnergy,
      minEnergy,
      avgHydration,
      minHydration,
      avgFatigue,
      maxFatigue,
      avgIntegrity,
      hungerBins,
      thirstBins,
      foodExistsWhileHungry,
      totalHubGrain,
      totalHubWater,
      deathsTotal: dead.length,
      deathsByCause,
      undeadCount: undeadList.length,
      undeadZeroNeedVerified,
    },
    population,
    economy,
    social,
    combat,
    diversity,
    performance,
    timeline: timeline.slice(0, filter.profile === 'DEEP' ? 120 : 60),
    anomalies,
    calibration,
    intentSearch,
    integratedBehavior,
    auditLatencyMs: round(nowMs() - t0, 2),
  };
}

// === 4. Run Management & Comparison (stored outside WorldState!) ===

export function createObservatoryRun(
  state: WorldState,
  profile: TelemetryProfile = 'STANDARD',
  label?: string,
): ObservatoryRun {
  return {
    runId: `run-${Date.now().toString(36)}-${state.seed}`,
    label: label ?? `Прогон seed=${state.seed} (t${state.tick})`,
    seed: state.seed,
    startedAtIso: new Date().toISOString(),
    status: 'active',
    profile,
    initialNpcCount: state.subjects.length,
    manualInterventions: [],
    snapshots: [buildObservatorySnapshot(state, { profile }, `run-${Date.now().toString(36)}`)],
  };
}

export function compareSnapshots(a: ObservatorySnapshot, b: ObservatorySnapshot): RunComparisonResult {
  const usedA = new Set(a.cards.filter((c) => c.selected > 0).map((c) => c.id));
  const usedB = new Set(b.cards.filter((c) => c.selected > 0).map((c) => c.id));
  let newlyUsedCardsCount = 0;
  let stoppedCardsCount = 0;
  for (const id of usedB) if (!usedA.has(id)) newlyUsedCardsCount += 1;
  for (const id of usedA) if (!usedB.has(id)) stoppedCardsCount += 1;

  return {
    runAId: a.runId,
    runBId: b.runId,
    tickDelta: b.tick - a.tick,
    aliveDelta: b.overview.aliveNpcs - a.overview.aliveNpcs,
    deadDelta: b.overview.deadNpcs - a.overview.deadNpcs,
    cardSelectionsDelta: b.overview.totalCardSelections - a.overview.totalCardSelections,
    cardCoverageDelta: round(b.diversity.cardCoverageRatio - a.diversity.cardCoverageRatio, 4),
    entropyDelta: round(b.diversity.shannonEntropy - a.diversity.shannonEntropy, 3),
    hhiDelta: round(b.diversity.herfindahlIndex - a.diversity.herfindahlIndex, 3),
    rumorsDelta: b.social.rumorsCreated - a.social.rumorsCreated,
    liesExposedDelta: b.social.liesExposed - a.social.liesExposed,
    coinDelta: round(b.overview.totalCoinInCirculation - a.overview.totalCoinInCirculation, 2),
    anomaliesDelta: b.anomalies.length - a.anomalies.length,
    newlyUsedCardsCount,
    stoppedCardsCount,
  };
}

// === 5. Unified Report Exporter (Single Source of Truth + Complete Master Export) ===

export function exportObservatoryReport(
  snap: ObservatorySnapshot,
  format: ReportFormat,
  state?: WorldState,
  run?: ObservatoryRun,
): { filename: string; mime: string; content: string; chunks: string[]; manifest: ExportCompletenessEntry[] } {
  const res = buildReportChunks(snap, format, state, run);
  return {
    filename: res.filename,
    mime: res.mime,
    content: res.chunks.join(''),
    chunks: res.chunks,
    manifest: res.manifest,
  };
}
