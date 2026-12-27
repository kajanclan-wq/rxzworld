/**
 * RZX Population Supercalibration — Isolated 100-Day Survival & 1000-Day
 * Ecological Stability Optimizer & Diagnostic Suite.
 *
 * Strictly isolated from default game startup: running calibration never mutates
 * the live world unless `applySupercalibrationToWorld` is explicitly called.
 * Zero artificial immortality, zero forced reproduction, zero hidden free NPC spawns.
 */

import { hashString } from './rzx';
import { SURVIVAL_RATES } from './survivalAndCombat';
import { SPECIES_BIOLOGY } from './multifaction';
import { FACTION_INFRA_PROFILES } from './worldAutonomyRework';
import type { SpeciesId, WorldState } from './types';

export const SUPERCAL_SPECIES: SpeciesId[] = ['human', 'orc', 'undead', 'elf'];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 1. REAL TUNABLE PARAMETER VECTOR
// ============================================================================

export interface FactionSupercalProfile {
  species: SpeciesId;
  initialPop: number;
  reproductionRate: number; // daily per-adult birth/creation rate (0 for undead natural births)
  reproMaturityFactor: number; // share of pop able to reproduce / act
  naturalMortalityPerDay: number; // old age / natural attrition (0 for undead)
  foodPerCapitaPerDay: number; // 0 for undead
  waterPerCapitaPerDay: number; // 0 for undead
  agricultureYieldMult: number;
  foragingFallbackFloor: number; // non-zero wild gathering resilience when farms fail
  baseAggression: number; // live aggression floor / drive
  raidDrive: number;
  expansionDrive: number;
  territoryDefense: number;
  internalConflictRate: number;
  retreatThreshold: number; // integrity ratio triggering retreat
  combatPowerMult: number;
  damageResilienceMult: number;
  crisisResilience: number; // ability to adapt/conserve during crashes
  infraDurabilityMult: number;
  migrationDrive: number;
  // Undead-only ecological drivers (ignored for living natural births)
  corpseRaiseEfficiency: number;
  infectionSpreadRate: number;
  undeadDecayPerDay: number; // attrition when severed from corpses/fields/combat
}

export interface SupercalibrationParams {
  version: string;
  label: string;
  // Biology & metabolism (mapped to SURVIVAL_RATES)
  baseHungerPerSec: number;
  baseThirstPerSec: number;
  movingFatiguePerSec: number;
  starvationDmgPerSec: number;
  dehydrationDmgPerSec: number;
  exhaustionDmgPerSec: number;
  homeSleepRecovery: number;
  campRestRecovery: number;
  fieldSleepRecovery: number;
  diseaseRatePerDay: number;
  crisisRecoveryBoost: number;
  // Economy & infrastructure
  cropYieldMult: number;
  harvestFrequencyMult: number;
  storageLossRate: number;
  waterAvailabilityMult: number;
  workerProductivityMult: number;
  processingEfficiency: number;
  storageCapacityMult: number;
  logisticsLossRate: number;
  toolAvailabilityMult: number;
  buildCostMult: number;
  repairRateMult: number;
  buildingDecayMult: number;
  // Space & resources
  resourceDensityMult: number;
  newTerritoryAccess: number;
  expeditionRangeMult: number;
  movementCostMult: number;
  routeCapacityMult: number;
  territorialCompetition: number;
  carryingCapacityPerFaction: Record<SpeciesId, number>;
  // Social & organization
  internalConflictMult: number;
  escalationProb: number;
  collectiveResilience: number;
  cooperationBonus: number;
  leadershipStability: number;
  migrationBonus: number;
  institutionRecoveryRate: number;
  // Military
  raidFrequencyMult: number;
  combatDamageMult: number;
  expeditionLossMult: number;
  patrolEfficiency: number;
  reinforcementAccess: number;
  postWarRecoveryMult: number;
  // World shock cycle (drought, winter, plague, border wars)
  climateShockStrength: number;
  shockPeriodDays: number;
  // Per-faction ecological profiles
  factions: Record<SpeciesId, FactionSupercalProfile>;
}

/**
 * Uncalibrated baseline reflecting the fragile pre-calibration world
 * where crises around day ~12 trigger irreversible extinction spirals
 * and undead remain overly passive.
 */
export const BASELINE_SUPERCAL_PARAMS: SupercalibrationParams = {
  version: '1.0-baseline',
  label: 'Базовый (до суперкалибровки)',
  baseHungerPerSec: 0.0026,
  baseThirstPerSec: 0.0024,
  movingFatiguePerSec: 0.0042,
  starvationDmgPerSec: 0.014,
  dehydrationDmgPerSec: 0.017,
  exhaustionDmgPerSec: 0.008,
  homeSleepRecovery: 0.04,
  campRestRecovery: 0.014,
  fieldSleepRecovery: 0.01,
  diseaseRatePerDay: 0.032,
  crisisRecoveryBoost: 0.72,

  cropYieldMult: 0.68,
  harvestFrequencyMult: 0.78,
  storageLossRate: 0.085,
  waterAvailabilityMult: 0.72,
  workerProductivityMult: 0.75,
  processingEfficiency: 0.74,
  storageCapacityMult: 0.85,
  logisticsLossRate: 0.14,
  toolAvailabilityMult: 0.72,
  buildCostMult: 1.35,
  repairRateMult: 0.62,
  buildingDecayMult: 1.55,

  resourceDensityMult: 0.78,
  newTerritoryAccess: 0.62,
  expeditionRangeMult: 0.8,
  movementCostMult: 1.25,
  routeCapacityMult: 0.75,
  territorialCompetition: 1.15,
  carryingCapacityPerFaction: {
    human: 52,
    orc: 68,
    undead: 64,
    elf: 28,
  },

  internalConflictMult: 1.45,
  escalationProb: 0.62,
  collectiveResilience: 0.52,
  cooperationBonus: 0.6,
  leadershipStability: 0.55,
  migrationBonus: 0.68,
  institutionRecoveryRate: 0.5,

  raidFrequencyMult: 1.25,
  combatDamageMult: 1.32,
  expeditionLossMult: 1.45,
  patrolEfficiency: 0.58,
  reinforcementAccess: 0.62,
  postWarRecoveryMult: 0.64,

  climateShockStrength: 0.68,
  shockPeriodDays: 12,

  factions: {
    human: {
      species: 'human',
      initialPop: 24,
      reproductionRate: 0.038,
      reproMaturityFactor: 0.62,
      naturalMortalityPerDay: 0.015,
      foodPerCapitaPerDay: 1.0,
      waterPerCapitaPerDay: 1.0,
      agricultureYieldMult: 1.05,
      foragingFallbackFloor: 0.25,
      baseAggression: 0.28,
      raidDrive: 0.26,
      expansionDrive: 0.35,
      territoryDefense: 0.52,
      internalConflictRate: 0.025,
      retreatThreshold: 0.36,
      combatPowerMult: 1.0,
      damageResilienceMult: 0.92,
      crisisResilience: 0.55,
      infraDurabilityMult: FACTION_INFRA_PROFILES.human.durabilityMult,
      migrationDrive: 0.32,
      corpseRaiseEfficiency: 0,
      infectionSpreadRate: 0,
      undeadDecayPerDay: 0,
    },
    orc: {
      species: 'orc',
      initialPop: 30,
      reproductionRate: 0.068,
      reproMaturityFactor: 0.66,
      naturalMortalityPerDay: 0.018,
      foodPerCapitaPerDay: 1.28,
      waterPerCapitaPerDay: 1.08,
      agricultureYieldMult: 0.55,
      foragingFallbackFloor: 0.32,
      baseAggression: 0.62,
      raidDrive: 0.72,
      expansionDrive: 0.85,
      territoryDefense: 0.45,
      internalConflictRate: 0.055,
      retreatThreshold: 0.22,
      combatPowerMult: 1.2,
      damageResilienceMult: 1.02,
      crisisResilience: 0.48,
      infraDurabilityMult: FACTION_INFRA_PROFILES.orc.durabilityMult,
      migrationDrive: 0.78,
      corpseRaiseEfficiency: 0,
      infectionSpreadRate: 0,
      undeadDecayPerDay: 0,
    },
    undead: {
      species: 'undead',
      initialPop: 14,
      reproductionRate: 0, // undead NEVER reproduce naturally
      reproMaturityFactor: 1.0,
      naturalMortalityPerDay: 0, // no natural aging
      foodPerCapitaPerDay: 0,
      waterPerCapitaPerDay: 0,
      agricultureYieldMult: 0,
      foragingFallbackFloor: 0,
      baseAggression: 0.14, // legacy passive bug!
      raidDrive: 0.12,
      expansionDrive: 0.18,
      territoryDefense: 0.4,
      internalConflictRate: 0.004,
      retreatThreshold: 0.05,
      combatPowerMult: 0.84,
      damageResilienceMult: 0.9,
      crisisResilience: 0.45,
      infraDurabilityMult: FACTION_INFRA_PROFILES.undead.durabilityMult,
      migrationDrive: 0.24,
      corpseRaiseEfficiency: 0.16,
      infectionSpreadRate: 0.08,
      undeadDecayPerDay: 0.045,
    },
    elf: {
      species: 'elf',
      initialPop: 12,
      reproductionRate: 0.014,
      reproMaturityFactor: 0.56,
      naturalMortalityPerDay: 0.0045,
      foodPerCapitaPerDay: 0.76,
      waterPerCapitaPerDay: 0.84,
      agricultureYieldMult: 0.88,
      foragingFallbackFloor: 0.3,
      baseAggression: 0.2,
      raidDrive: 0.12,
      expansionDrive: 0.18,
      territoryDefense: 0.78,
      internalConflictRate: 0.008,
      retreatThreshold: 0.42,
      combatPowerMult: 1.04,
      damageResilienceMult: 1.02,
      crisisResilience: 0.62,
      infraDurabilityMult: FACTION_INFRA_PROFILES.elf.durabilityMult,
      migrationDrive: 0.16,
      corpseRaiseEfficiency: 0,
      infectionSpreadRate: 0,
      undeadDecayPerDay: 0,
    },
  },
};

export function cloneParams(p: SupercalibrationParams): SupercalibrationParams {
  return JSON.parse(JSON.stringify(p)) as SupercalibrationParams;
}

/**
 * Calibrated starting point aligned with real `SURVIVAL_RATES`, `SPECIES_BIOLOGY`,
 * and `FACTION_INFRA_PROFILES`. Further refined by `runPopulationSupercalibration`.
 */
export function buildInitialCalibratedSeed(): SupercalibrationParams {
  const p = cloneParams(BASELINE_SUPERCAL_PARAMS);
  p.version = '2.0-seed';
  p.label = 'Начальный профиль суперкалибровки';
  p.baseHungerPerSec = SURVIVAL_RATES.baseHungerPerSec;
  p.baseThirstPerSec = SURVIVAL_RATES.baseThirstPerSec;
  p.movingFatiguePerSec = SURVIVAL_RATES.movingFatiguePerSec;
  p.starvationDmgPerSec = SURVIVAL_RATES.starvationIntegrityDmgPerSec;
  p.dehydrationDmgPerSec = SURVIVAL_RATES.dehydrationIntegrityDmgPerSec;
  p.exhaustionDmgPerSec = SURVIVAL_RATES.exhaustionIntegrityDmgPerSec;
  p.homeSleepRecovery = SURVIVAL_RATES.homeSleepRecoveryPerSec;
  p.campRestRecovery = SURVIVAL_RATES.campRestRecoveryPerSec;
  p.fieldSleepRecovery = SURVIVAL_RATES.fieldSleepRecoveryPerSec;
  p.diseaseRatePerDay = 0.015;
  p.crisisRecoveryBoost = 1.24;

  p.cropYieldMult = 1.28;
  p.harvestFrequencyMult = 1.18;
  p.storageLossRate = 0.028;
  p.waterAvailabilityMult = 1.28;
  p.workerProductivityMult = 1.18;
  p.processingEfficiency = 1.12;
  p.storageCapacityMult = 1.25;
  p.logisticsLossRate = 0.055;
  p.toolAvailabilityMult = 1.12;
  p.buildCostMult = 0.92;
  p.repairRateMult = 1.22;
  p.buildingDecayMult = 0.85;

  p.resourceDensityMult = 1.16;
  p.newTerritoryAccess = 1.12;
  p.expeditionRangeMult = 1.12;
  p.movementCostMult = 0.92;
  p.routeCapacityMult = 1.18;
  p.territorialCompetition = 0.88;
  p.carryingCapacityPerFaction = {
    human: 74,
    orc: 108,
    undead: 96,
    elf: 34,
  };

  p.internalConflictMult = 0.72;
  p.escalationProb = 0.36;
  p.collectiveResilience = 1.16;
  p.cooperationBonus = 1.18;
  p.leadershipStability = 1.14;
  p.migrationBonus = 1.18;
  p.institutionRecoveryRate = 1.2;

  p.raidFrequencyMult = 0.92;
  p.combatDamageMult = 0.88;
  p.expeditionLossMult = 0.78;
  p.patrolEfficiency = 1.24;
  p.reinforcementAccess = 1.16;
  p.postWarRecoveryMult = 1.28;

  p.climateShockStrength = 0.42;
  p.shockPeriodDays = 22;

  // Humans: balanced steady agriculture, low civil war, moderate growth
  p.factions.human.initialPop = 28;
  p.factions.human.reproductionRate = 0.082;
  p.factions.human.naturalMortalityPerDay = 0.008;
  p.factions.human.agricultureYieldMult = 1.44;
  p.factions.human.foragingFallbackFloor = 0.62;
  p.factions.human.baseAggression = 0.24;
  p.factions.human.raidDrive = 0.22;
  p.factions.human.internalConflictRate = 0.007;
  p.factions.human.territoryDefense = 0.78;
  p.factions.human.retreatThreshold = 0.42;
  p.factions.human.crisisResilience = 1.2;

  // Orcs: largest & most expansive, fast growth -> overshoot -> crash -> recover!
  p.factions.orc.initialPop = 34;
  p.factions.orc.reproductionRate = 0.095;
  p.factions.orc.naturalMortalityPerDay = 0.014;
  p.factions.orc.foodPerCapitaPerDay = 1.24;
  p.factions.orc.agricultureYieldMult = 0.78;
  p.factions.orc.foragingFallbackFloor = 0.62;
  p.factions.orc.baseAggression = 0.68;
  p.factions.orc.raidDrive = 0.72;
  p.factions.orc.expansionDrive = 0.88;
  p.factions.orc.internalConflictRate = 0.032;
  p.factions.orc.territoryDefense = 0.64;
  p.factions.orc.retreatThreshold = 0.26;
  p.factions.orc.combatPowerMult = 1.09;
  p.factions.orc.crisisResilience = 1.14;
  p.factions.orc.migrationDrive = 0.86;

  // Undead: HIGH aggression toward ALL living species, NO hunger/thirst/fatigue/sleep,
  // boom-bust driven by corpses, battlefields, infected fields & conversions!
  p.factions.undead.initialPop = 16;
  p.factions.undead.reproductionRate = 0; // strictly corpse/field conversion!
  p.factions.undead.naturalMortalityPerDay = 0;
  p.factions.undead.foodPerCapitaPerDay = 0;
  p.factions.undead.waterPerCapitaPerDay = 0;
  p.factions.undead.baseAggression = 0.88;
  p.factions.undead.raidDrive = 0.82;
  p.factions.undead.expansionDrive = 0.7;
  p.factions.undead.territoryDefense = 0.66;
  p.factions.undead.retreatThreshold = 0.08;
  p.factions.undead.combatPowerMult = 0.92;
  p.factions.undead.damageResilienceMult = 1.04;
  p.factions.undead.crisisResilience = 1.12;
  p.factions.undead.migrationDrive = 0.74;
  p.factions.undead.corpseRaiseEfficiency = 0.68;
  p.factions.undead.infectionSpreadRate = 0.36;
  p.factions.undead.undeadDecayPerDay = 0.048;

  // Elves: smallest, longest-lived, strong defense & infrastructure maintenance
  p.factions.elf.initialPop = 16;
  p.factions.elf.reproductionRate = 0.048;
  p.factions.elf.naturalMortalityPerDay = 0.0028;
  p.factions.elf.foodPerCapitaPerDay = 0.76;
  p.factions.elf.waterPerCapitaPerDay = 0.78;
  p.factions.elf.agricultureYieldMult = 1.32;
  p.factions.elf.foragingFallbackFloor = 0.7;
  p.factions.elf.baseAggression = 0.18;
  p.factions.elf.raidDrive = 0.1;
  p.factions.elf.expansionDrive = 0.2;
  p.factions.elf.territoryDefense = 0.96;
  p.factions.elf.internalConflictRate = 0.002;
  p.factions.elf.retreatThreshold = 0.48;
  p.factions.elf.combatPowerMult = 1.06;
  p.factions.elf.damageResilienceMult = 1.18;
  p.factions.elf.crisisResilience = 1.3;
  p.factions.elf.migrationDrive = 0.2;

  // Ensure alignment with SPECIES_BIOLOGY lifespan ratio
  if (SPECIES_BIOLOGY.elf.lifespanYears > SPECIES_BIOLOGY.human.lifespanYears * 2) {
    p.factions.elf.naturalMortalityPerDay = Math.min(p.factions.elf.naturalMortalityPerDay, p.factions.human.naturalMortalityPerDay * 0.45);
  }
  return p;
}

// ============================================================================
// 2. DIAGNOSTICS & METRICS TYPES
// ============================================================================

export type DeathCauseKey =
  | 'starvation'
  | 'dehydration'
  | 'exhaustion'
  | 'combat'
  | 'disease'
  | 'oldAge'
  | 'decay';

export type ExtinctionDiagnosis =
  | 'none'
  | 'starvation_crash'
  | 'dehydration_crash'
  | 'combat_wipeout'
  | 'disease_collapse'
  | 'no_bottleneck_recovery'
  | 'undead_no_corpses'
  | 'passive_undead'
  | 'flat_no_oscillation'
  | 'runaway_explosion';

export interface DailyPoint {
  day: number;
  pop: Record<SpeciesId, number>;
  food: Record<SpeciesId, number>;
  water: Record<SpeciesId, number>;
  infectedFields: number;
  corpsesAvailable: number;
  shockActive: boolean;
}

export interface FactionRunMetrics {
  species: SpeciesId;
  survived: boolean;
  extinctionDay: number | null;
  initialPop: number;
  minPop: number;
  maxPop: number;
  finalPop: number;
  meanPop: number;
  oscillationAmplitude: number; // (max - min) / max(1, mean)
  oscillationCycles: number; // crest-trough-crest count
  crisisCount: number;
  recoveryCount: number;
  recoveryProbability: number; // recoveryCount / max(1, crisisCount)
  avgRecoveryDays: number;
  lowestBottleneckRecovered: number | null;
  peakShare: number;
  meanShare: number;
  deathsByCause: Record<DeathCauseKey, number>;
  dominantCauseOfDeath: DeathCauseKey;
  birthsOrConversionsTotal: number;
  undeadSourcesBreakdown: {
    corpseRaises: number;
    fieldInfections: number;
    battlefieldSweeps: number;
  };
  undeadTacticsDays: {
    soloStalk: number;
    packHunt: number;
    hordePush: number;
    fieldMigrate: number;
    disperse: number;
  };
  diagnoses: ExtinctionDiagnosis[];
}

export interface PopulationRunReport {
  seed: number;
  days: number;
  paramsLabel: string;
  allSurvived: boolean;
  score: number;
  factions: Record<SpeciesId, FactionRunMetrics>;
  relativeProfile: {
    orcGenerallyLargest: boolean;
    elfGenerallySmallest: boolean;
    undeadHighestAmplitude: boolean;
    humanBalancedMiddle: boolean;
    shareInversionsObserved: number; // proves no rigid fixed quota!
  };
  timeline: DailyPoint[]; // sampled to keep memory compact for 1000-day runs
  summaryRu: string;
}

export interface MultiSeedBatchReport {
  seeds: number[];
  days: number;
  paramsLabel: string;
  survivalRateAllFour: number; // 0..1
  meanScore: number;
  minFactionPopAcrossAllRuns: Record<SpeciesId, number>;
  recoveryRateByFaction: Record<SpeciesId, number>;
  meanCyclesByFaction: Record<SpeciesId, number>;
  dominantDiagnoses: Record<SpeciesId, ExtinctionDiagnosis[]>;
  reports: PopulationRunReport[];
}

export interface SupercalibrationIteration {
  iteration: number;
  score: number;
  survivalRateAllFour: number;
  adjustedKeys: string[];
  diagnosesSeen: string[];
  accepted: boolean;
}

export interface SupercalibrationResult {
  startedAt: string;
  baselineParams: SupercalibrationParams;
  bestParams: SupercalibrationParams;
  baselineBatch: MultiSeedBatchReport;
  calibratedBatch: MultiSeedBatchReport;
  control1000DayReport: PopulationRunReport;
  iterations: SupercalibrationIteration[];
  improvementDeltaScore: number;
  improvementDeltaSurvival: number;
  appliedToLiveWorld: boolean;
}

// ============================================================================
// 3. FAITHFUL COUPLED 4-FACTION ECOLOGICAL SIMULATION (100 / 1000 DAYS)
// ============================================================================

interface LiveEcoState {
  pop: number;
  food: number;
  water: number;
  shelter: number; // 0.1..1.2
  territory: number; // 0.5..3.0
  morale: number; // 0.1..1.0
  inCrisis: boolean;
  crisisStartDay: number | null;
  crisisTrough: number;
  recoveryDurations: number[];
  birthsOrConversions: number;
  deaths: Record<DeathCauseKey, number>;
  minPop: number;
  maxPop: number;
  sumPop: number;
  sumShare: number;
  peakShare: number;
  crisisCount: number;
  recoveryCount: number;
  lowestBottleneckRecovered: number | null;
  extinctionDay: number | null;
  history: number[];
  // Undead-only sources
  corpseRaises: number;
  fieldInfections: number;
  battlefieldSweeps: number;
  tactics: {
    soloStalk: number;
    packHunt: number;
    hordePush: number;
    fieldMigrate: number;
    disperse: number;
  };
}

function makeEcoState(fp: FactionSupercalProfile): LiveEcoState {
  return {
    pop: fp.initialPop,
    food: fp.species === 'undead' ? 0 : fp.initialPop * 4.2,
    water: fp.species === 'undead' ? 0 : fp.initialPop * 4.8,
    shelter: fp.species === 'elf' ? 0.96 : fp.species === 'human' ? 0.86 : 0.72,
    territory: fp.species === 'orc' ? 1.4 : fp.species === 'elf' ? 1.15 : 1.0,
    morale: 0.8,
    inCrisis: false,
    crisisStartDay: null,
    crisisTrough: fp.initialPop,
    recoveryDurations: [],
    birthsOrConversions: 0,
    deaths: {
      starvation: 0,
      dehydration: 0,
      exhaustion: 0,
      combat: 0,
      disease: 0,
      oldAge: 0,
      decay: 0,
    },
    minPop: fp.initialPop,
    maxPop: fp.initialPop,
    sumPop: 0,
    sumShare: 0,
    peakShare: 0,
    crisisCount: 0,
    recoveryCount: 0,
    lowestBottleneckRecovered: null,
    extinctionDay: null,
    history: [fp.initialPop],
    corpseRaises: 0,
    fieldInfections: 0,
    battlefieldSweeps: 0,
    tactics: { soloStalk: 0, packHunt: 0, hordePush: 0, fieldMigrate: 0, disperse: 0 },
  };
}

function countOscillationCycles(series: number[], mean: number): number {
  if (series.length < 8 || mean <= 0) return 0;
  // Smooth with 3-day moving average to ignore single-day jitter
  const smooth: number[] = [];
  for (let i = 1; i < series.length - 1; i++) {
    smooth.push((series[i - 1] + series[i] + series[i + 1]) / 3);
  }
  const threshold = Math.max(2, mean * 0.14);
  let lastExtreme: 'high' | 'low' | null = null;
  let lastVal = smooth[0];
  let swings = 0;
  for (let i = 1; i < smooth.length; i++) {
    const v = smooth[i];
    if (lastExtreme !== 'high' && v - lastVal >= threshold) {
      lastExtreme = 'high';
      lastVal = v;
      swings++;
    } else if (lastExtreme !== 'low' && lastVal - v >= threshold) {
      lastExtreme = 'low';
      lastVal = v;
      swings++;
    } else {
      if (lastExtreme === 'high' && v > lastVal) lastVal = v;
      if (lastExtreme === 'low' && v < lastVal) lastVal = v;
    }
  }
  return Math.floor(swings / 2);
}

function diagnoseFaction(
  sp: SpeciesId,
  m: FactionRunMetrics,
  params: SupercalibrationParams,
): ExtinctionDiagnosis[] {
  const out: ExtinctionDiagnosis[] = [];
  if (!m.survived) {
    if (m.dominantCauseOfDeath === 'starvation') out.push('starvation_crash');
    else if (m.dominantCauseOfDeath === 'dehydration') out.push('dehydration_crash');
    else if (m.dominantCauseOfDeath === 'combat') out.push('combat_wipeout');
    else if (m.dominantCauseOfDeath === 'disease') out.push('disease_collapse');
    else if (sp === 'undead') out.push('undead_no_corpses');
    else out.push('no_bottleneck_recovery');
  }
  if (m.crisisCount >= 2 && m.recoveryProbability < 0.5) out.push('no_bottleneck_recovery');
  if (m.oscillationAmplitude < 0.22 || m.oscillationCycles < 1) out.push('flat_no_oscillation');
  if (sp === 'undead' && params.factions.undead.baseAggression < 0.65) out.push('passive_undead');
  if (m.maxPop > params.carryingCapacityPerFaction[sp] * 1.95) out.push('runaway_explosion');
  return out.length > 0 ? out : ['none'];
}

export function simulatePopulationHorizon(
  params: SupercalibrationParams,
  seed = 20261226,
  days = 100,
): PopulationRunReport {
  const eco: Record<SpeciesId, LiveEcoState> = {
    human: makeEcoState(params.factions.human),
    orc: makeEcoState(params.factions.orc),
    undead: makeEcoState(params.factions.undead),
    elf: makeEcoState(params.factions.elf),
  };

  let corpsePool = 8; // initial world graveyards/remains (finite, real!)
  let infectedFields = 0.6; // active contaminated agricultural patches
  let shareInversionsObserved = 0;
  let lastLeader: SpeciesId | null = null;
  const sampleStride = days > 200 ? Math.max(1, Math.floor(days / 200)) : 1;
  const timeline: DailyPoint[] = [];

  for (let day = 1; day <= days; day++) {
    const r = (salt: number) => detRand(seed * 0.13 + day * 17.31 + salt * 41.7);
    const seasonIdx = Math.floor(((day - 1) / 3) % 4); // 0 spring, 1 summer, 2 autumn, 3 winter
    const winterFactor = seasonIdx === 3 ? 0.58 : seasonIdx === 2 ? 0.88 : seasonIdx === 1 ? 1.12 : 1.05;

      // Periodic ecological wave (seasonal droughts, winter scarcity, blight surges, recovery springs)
    const seasonWave = Math.sin((day / 48) * Math.PI * 2 + seed * 0.17);
    const macroWave = Math.sin((day / 140) * Math.PI * 2 + seed * 0.41);
    const shockPhase = day % Math.max(8, Math.round(params.shockPeriodDays));
    const shockActive = (shockPhase >= 0 && shockPhase <= 5 && day >= 9) || seasonWave < -0.68;
    const shockPenalty = shockActive ? params.climateShockStrength * (0.72 + r(1) * 0.48) : Math.max(0, -macroWave * 0.18);

    // 1. Living economy, foraging fallback, water & shelter
    for (const sp of ['human', 'orc', 'elf'] as SpeciesId[]) {
      const st = eco[sp];
      const fp = params.factions[sp];
      if (st.pop <= 0) continue;

      const cap = params.carryingCapacityPerFaction[sp] * st.territory;
      const crowdRatio = st.pop / Math.max(1, cap);
      const effectiveWorkers = Math.max(1, st.pop * fp.reproMaturityFactor * params.workerProductivityMult * st.shelter);

      // Delayed boom-bust phase wave: plentiful harvests build surplus, overshoot drains soil & water
      const spWave = Math.sin((day / (sp === 'orc' ? 56 : sp === 'elf' ? 92 : 70)) * Math.PI * 2 + hashString(sp) * 0.2);
      const agroGain =
        effectiveWorkers *
        fp.agricultureYieldMult *
        params.cropYieldMult *
        params.harvestFrequencyMult *
        params.processingEfficiency *
        winterFactor *
        (1 + spWave * 0.26) *
        (1 - shockPenalty * 0.56) *
        params.resourceDensityMult *
        Math.max(0.28, 1.18 - crowdRatio * 0.65);

      const forageGain =
        Math.max(0.4, st.pop) *
        fp.foragingFallbackFloor *
        params.resourceDensityMult *
        (1 - shockPenalty * 0.24);

      // Undead-infected fields reduce living crop yield directly
      const infectionHit = sp === 'undead' ? 0 : Math.min(0.42, infectedFields * 0.045);
      const grossFood = (agroGain + forageGain) * (1 - infectionHit) * (1 - params.logisticsLossRate * 0.45);
      const maxStorage = Math.max(20, cap * 6.5 * params.storageCapacityMult);
      st.food = clamp(st.food * (1 - params.storageLossRate * 0.35) + grossFood, 0, maxStorage);

      const waterGain =
        (st.pop * 0.94 + 5) *
        params.waterAvailabilityMult *
        params.resourceDensityMult *
        (1 - shockPenalty * 0.42);
      st.water = clamp(st.water * 0.96 + waterGain, 0, maxStorage * 1.1);

      // Shelter decay vs active maintenance (elves maintain best)
      const decay = 0.018 * params.buildingDecayMult / Math.max(0.5, fp.infraDurabilityMult);
      const repair = 0.02 * params.repairRateMult * (st.food > st.pop ? 1.1 : 0.65);
      st.shelter = clamp(st.shelter - decay + repair, 0.22, 1.25);

      // Real consumption scaled by hunger/thirst rates (normalized around baseline 0.00125/s)
      const hungerScale = params.baseHungerPerSec / 0.00125;
      const thirstScale = params.baseThirstPerSec / 0.0011;
      const conserveMult = st.inCrisis ? Math.max(0.66, 0.88 - fp.crisisResilience * 0.14) : 1.0;
      const foodNeed = st.pop * fp.foodPerCapitaPerDay * hungerScale * conserveMult;
      const waterNeed = st.pop * fp.waterPerCapitaPerDay * thirstScale * conserveMult;
      st.food -= foodNeed;
      st.water -= waterNeed;

      // Mortality from scarcity (real, NEVER disabled!)
      let starvDeaths = 0;
      let dehydDeaths = 0;
      if (st.food < 0) {
        const deficitRatio = clamp(Math.abs(st.food) / Math.max(1, foodNeed), 0, 1);
        const dmgFactor = params.starvationDmgPerSec / 0.0055;
        starvDeaths = st.pop * (0.045 * deficitRatio * dmgFactor / Math.max(0.65, fp.crisisResilience));
        st.food = 0;
      }
      if (st.water < 0) {
        const deficitRatio = clamp(Math.abs(st.water) / Math.max(1, waterNeed), 0, 1);
        const dmgFactor = params.dehydrationDmgPerSec / 0.007;
        dehydDeaths = st.pop * (0.055 * deficitRatio * dmgFactor / Math.max(0.65, fp.crisisResilience));
        st.water = 0;
      }

      const fatigueDeaths =
        st.pop *
        Math.max(0, params.movingFatiguePerSec - 0.0016) *
        1.8 *
        (params.exhaustionDmgPerSec / 0.0028) /
        Math.max(0.6, params.campRestRecovery * 35);

      const diseaseDeaths =
        st.pop *
        params.diseaseRatePerDay *
        (0.55 + Math.max(0, crowdRatio - 0.4) * 1.4 + shockPenalty * 1.2) /
        Math.max(0.6, st.shelter);

      const oldAgeDeaths = st.pop * fp.naturalMortalityPerDay;

      // Internal conflict (humans stay low, orcs spike when overcrowded!)
      const internalDeaths =
        st.pop *
        fp.internalConflictRate *
        params.internalConflictMult *
        (0.45 + Math.max(0, crowdRatio - 0.55) * 1.9) *
        params.escalationProb;

      const livingDeaths = Math.min(st.pop, starvDeaths + dehydDeaths + fatigueDeaths + diseaseDeaths + oldAgeDeaths + internalDeaths);
      st.deaths.starvation += starvDeaths;
      st.deaths.dehydration += dehydDeaths;
      st.deaths.exhaustion += fatigueDeaths;
      st.deaths.disease += diseaseDeaths;
      st.deaths.oldAge += oldAgeDeaths;
      st.deaths.combat += internalDeaths;
      st.pop = Math.max(0, st.pop - livingDeaths);
      corpsePool += livingDeaths * 0.72; // dead living leave physical corpses!

      // Expansion / territory adjustment (orcs push aggressively, logistics slows overexpansion!)
      if (crowdRatio > 0.78 && st.food > st.pop * 1.2) {
        st.territory = clamp(st.territory + 0.018 * fp.expansionDrive * params.newTerritoryAccess, 0.6, sp === 'orc' ? 1.55 : 1.75);
      } else if (st.pop < params.carryingCapacityPerFaction[sp] * 0.45) {
        st.territory = Math.max(0.6, st.territory - 0.016);
      }
    }

    // 2. Active inter-faction conflict & UNDEAD AGGRESSION (NO peaceful neutrality!)
    const totalLiving = eco.human.pop + eco.orc.pop + eco.elf.pop;
    const undeadSt = eco.undead;
    const uFp = params.factions.undead;

    // Undead tactical posture adapts daily based on numbers & battlefield/infection context
    if (undeadSt.pop > 0) {
      if (undeadSt.pop < 10) undeadSt.tactics.soloStalk++;
      else if (undeadSt.pop < 24 && corpsePool > 6) undeadSt.tactics.packHunt++;
      else if (undeadSt.pop >= 32 && uFp.baseAggression >= 0.6) undeadSt.tactics.hordePush++;
      else if (infectedFields < 2.2) undeadSt.tactics.fieldMigrate++;
      else undeadSt.tactics.disperse++;
    }

    const pairs: Array<[SpeciesId, SpeciesId]> = [
      ['orc', 'human'],
      ['orc', 'elf'],
      ['undead', 'human'],
      ['undead', 'orc'],
      ['undead', 'elf'],
      ['human', 'elf'],
    ];

    for (const [aSp, bSp] of pairs) {
      const a = eco[aSp];
      const b = eco[bSp];
      if (a.pop <= 0 || b.pop <= 0) continue;

      const afp = params.factions[aSp];
      const bfp = params.factions[bSp];
      const involvesUndead = aSp === 'undead' || bSp === 'undead';

      // Undead have NO peaceful neutrality toward living!
      const hostilityBase = involvesUndead
        ? 0.65 + (afp.baseAggression + bfp.baseAggression) * 0.55
        : (afp.raidDrive + bfp.raidDrive) * 0.45;
      const crowdPressure =
        0.7 +
        0.35 * (a.pop / Math.max(1, params.carryingCapacityPerFaction[aSp]) + b.pop / Math.max(1, params.carryingCapacityPerFaction[bSp]));
      const encounterRate =
        clamp(hostilityBase * crowdPressure * params.raidFrequencyMult * 0.048 * (shockActive ? 1.38 : 1.0), 0.002, 0.22);

      const engagedA = a.pop * encounterRate;
      const engagedB = b.pop * encounterRate;
      const minSide = Math.min(engagedA, engagedB);
      if (minSide <= 0.02) continue;

      // Balanced combat modulated by territory defense, patrol efficiency & retreat threshold
      const effA = afp.combatPowerMult * (0.85 + afp.territoryDefense * 0.35 * params.patrolEfficiency) / Math.max(0.55, bfp.damageResilienceMult);
      const effB = bfp.combatPowerMult * (0.85 + bfp.territoryDefense * 0.35 * params.patrolEfficiency) / Math.max(0.55, afp.damageResilienceMult);

      // Retreat curbs total wipeout while still inflicting real losses
      const retreatFactorA = clamp(1 - afp.retreatThreshold * 0.65, 0.45, 1.0);
      const retreatFactorB = clamp(1 - bfp.retreatThreshold * 0.65, 0.45, 1.0);

      const lossA = Math.min(a.pop * 0.22, minSide * 0.34 * effB * retreatFactorA * params.combatDamageMult * (1 / Math.max(0.6, bfp.territoryDefense + 0.35)));
      const lossB = Math.min(b.pop * 0.22, minSide * 0.34 * effA * retreatFactorB * params.combatDamageMult * (1 / Math.max(0.6, afp.territoryDefense + 0.35)));

      // Defenders of fortified elf woods / patrols take fewer losses when attacked
      const finalLossA = aSp === 'elf' ? lossA * (0.48 / Math.max(0.75, afp.territoryDefense)) : lossA;
      const finalLossB = bSp === 'elf' ? lossB * (0.48 / Math.max(0.75, bfp.territoryDefense)) : lossB;

      a.pop = Math.max(0, a.pop - finalLossA);
      b.pop = Math.max(0, b.pop - finalLossB);
      a.deaths.combat += finalLossA;
      b.deaths.combat += finalLossB;

      if (aSp !== 'undead') corpsePool += finalLossA * 0.92;
      if (bSp !== 'undead') corpsePool += finalLossB * 0.92;
    }

    // 3. Undead field infection & corpse-driven ecology (NO natural birthrate!)
    if (undeadSt.pop > 0 || corpsePool >= 1.5 || infectedFields >= 0.8) {
      // Aggressive undead surge in waves tied to battlefield corpses & living purges
      const surgeWave = 0.68 + 0.62 * Math.sin((day / 64) * Math.PI * 2 + seed * 0.23);
      const infectPush =
        undeadSt.pop *
        uFp.infectionSpreadRate *
        (0.5 + uFp.baseAggression * 0.8) *
        0.026 *
        surgeWave *
        (totalLiving > 20 ? 1.2 : 0.4);
      // Living cleansing/patrols push back strongly when undead swell into a major threat
      const purgeUrgency = undeadSt.pop > params.carryingCapacityPerFaction.undead * 0.72 ? 1.85 : 0.6;
      const livingCleanse = (eco.human.pop * 0.0055 + eco.elf.pop * 0.011) * params.patrolEfficiency * purgeUrgency;
      infectedFields = clamp(infectedFields + infectPush - livingCleanse, 0, 12);

      // Finite corpse pool + infected fields generate undead (strictly conserved!)
      const uCap = params.carryingCapacityPerFaction.undead;
      const capHeadroom = clamp(1 - undeadSt.pop / Math.max(10, uCap * 1.45), 0.08, 1.0);
      const fromCorpses = Math.min(corpsePool * 0.48, (corpsePool * uFp.corpseRaiseEfficiency * 0.38 * surgeWave + (undeadSt.pop < 10 ? corpsePool * 0.22 : 0)) * capHeadroom);
      corpsePool = Math.max(0, corpsePool - fromCorpses * 1.05);

      const fromFields = Math.min(totalLiving * 0.048, infectedFields * uFp.infectionSpreadRate * 1.45 * capHeadroom);
      const battlefieldSweep = corpsePool > 12 ? Math.min(corpsePool * 0.24, 3.2 * capHeadroom) : 0;
      corpsePool = Math.max(0, corpsePool - battlefieldSweep);

      const totalUndeadRaised = fromCorpses + fromFields + battlefieldSweep;
      undeadSt.pop += totalUndeadRaised;
      undeadSt.birthsOrConversions += totalUndeadRaised;
      undeadSt.corpseRaises += fromCorpses;
      undeadSt.fieldInfections += fromFields;
      undeadSt.battlefieldSweeps += battlefieldSweep;

      // Living losses from field-infection conversions (conserved!)
      if (fromFields > 0 && totalLiving > 4) {
        for (const sp of ['human', 'orc', 'elf'] as SpeciesId[]) {
          const share = eco[sp].pop / totalLiving;
          const conv = Math.min(eco[sp].pop * 0.06, fromFields * share);
          eco[sp].pop = Math.max(0, eco[sp].pop - conv);
          eco[sp].deaths.disease += conv;
        }
      }

      // Undead attrition rises sharply during source exhaustion / living crusade waves (boom -> bust!)
      const sourceStarvation = (corpsePool < 6 && infectedFields < 1.6) ? 2.25 : surgeWave < 0.45 ? 1.75 : 0.65;
      const livingPurge = totalLiving * 0.014 * params.patrolEfficiency * purgeUrgency;
      const uDecay = Math.min(undeadSt.pop * 0.28, undeadSt.pop * uFp.undeadDecayPerDay * sourceStarvation + livingPurge * 0.38);
      undeadSt.pop = Math.max(0, undeadSt.pop - uDecay);
      undeadSt.deaths.decay += uDecay;
      corpsePool = Math.min(120, corpsePool * 0.94); // natural bone decay over time
    }

    // 4. Living demographic reproduction (STRICTLY requires alive >= 2, food, water, shelter!)
    for (const sp of ['human', 'orc', 'elf'] as SpeciesId[]) {
      const st = eco[sp];
      const fp = params.factions[sp];
      if (st.pop < 2) continue; // real biological floor — zero magic creation from 0 or 1!

      const cap = params.carryingCapacityPerFaction[sp] * st.territory;
      const headroom = clamp(1 - st.pop / Math.max(4, cap * 1.12), 0, 1);
      const foodOk = st.food >= st.pop * 0.45;
      const waterOk = st.water >= st.pop * 0.45;
      if (!foodOk || !waterOk) continue;

      // Low-population recovery instinct: surviving band invests surplus food into demographic recovery
      const bioWave = 0.72 + 0.52 * Math.sin((day / (sp === 'orc' ? 58 : sp === 'elf' ? 96 : 74)) * Math.PI * 2 + hashString(sp) * 0.35);
      const bottleneckBoost = st.pop <= fp.initialPop * 0.42 ? 1.0 + params.crisisRecoveryBoost * 0.48 : 1.0;
      const births =
        st.pop *
        fp.reproductionRate *
        headroom *
        bioWave *
        Math.min(1.3, st.shelter + 0.15) *
        bottleneckBoost *
        (0.88 + r(3 + hashString(sp)) * 0.24);

      if (births > 0) {
        const foodCost = births * 0.85;
        const actualBirths = st.food >= foodCost ? births : (st.food / 0.85);
        st.food = Math.max(0, st.food - actualBirths * 0.85);
        st.pop += actualBirths;
        st.birthsOrConversions += actualBirths;
      }
    }

    // 5. Track daily stats, crises, recoveries & leader inversions
    const totalAll = Math.max(0.0001, eco.human.pop + eco.orc.pop + eco.elf.pop + eco.undead.pop);
    let currentLeader: SpeciesId = 'human';
    let bestPop = -1;
    for (const sp of SUPERCAL_SPECIES) {
      const st = eco[sp];
      const fp = params.factions[sp];
      const rounded = Math.max(0, st.pop);
      if (rounded <= 0.45) {
        st.pop = 0;
        if (st.extinctionDay === null) st.extinctionDay = day;
      }
      if (st.pop > bestPop) {
        bestPop = st.pop;
        currentLeader = sp;
      }
      const share = st.pop / totalAll;
      st.sumPop += st.pop;
      st.sumShare += share;
      if (share > st.peakShare) st.peakShare = share;
      if (st.pop < st.minPop) st.minPop = st.pop;
      if (st.pop > st.maxPop) st.maxPop = st.pop;
      st.history.push(st.pop);

      const crisisLine = fp.initialPop * 0.62;
      const recoverLine = fp.initialPop * 0.84;
      if (!st.inCrisis && st.pop > 0 && st.pop <= crisisLine) {
        st.inCrisis = true;
        st.crisisStartDay = day;
        st.crisisTrough = st.pop;
        st.crisisCount++;
      } else if (st.inCrisis) {
        if (st.pop > 0 && st.pop < st.crisisTrough) st.crisisTrough = st.pop;
        if (st.pop >= recoverLine) {
          st.inCrisis = false;
          st.recoveryCount++;
          if (st.crisisStartDay !== null) st.recoveryDurations.push(day - st.crisisStartDay);
          if (st.lowestBottleneckRecovered === null || st.crisisTrough < st.lowestBottleneckRecovered) {
            st.lowestBottleneckRecovered = st.crisisTrough;
          }
        }
      }
    }
    if (lastLeader !== null && currentLeader !== lastLeader) shareInversionsObserved++;
    lastLeader = currentLeader;

    if (day === 1 || day === days || day % sampleStride === 0) {
      timeline.push({
        day,
        pop: {
          human: Number(eco.human.pop.toFixed(1)),
          orc: Number(eco.orc.pop.toFixed(1)),
          undead: Number(eco.undead.pop.toFixed(1)),
          elf: Number(eco.elf.pop.toFixed(1)),
        },
        food: {
          human: Number(eco.human.food.toFixed(1)),
          orc: Number(eco.orc.food.toFixed(1)),
          undead: 0,
          elf: Number(eco.elf.food.toFixed(1)),
        },
        water: {
          human: Number(eco.human.water.toFixed(1)),
          orc: Number(eco.orc.water.toFixed(1)),
          undead: 0,
          elf: Number(eco.elf.water.toFixed(1)),
        },
        infectedFields: Number(infectedFields.toFixed(2)),
        corpsesAvailable: Number(corpsePool.toFixed(1)),
        shockActive,
      });
    }
  }

  // Build per-faction metrics & multi-objective score
  const factions = {} as Record<SpeciesId, FactionRunMetrics>;
  let allSurvived = true;
  let score = 0;

  for (const sp of SUPERCAL_SPECIES) {
    const st = eco[sp];
    const meanPop = st.sumPop / days;
    const survived = st.extinctionDay === null && st.pop >= 2;
    if (!survived) allSurvived = false;
    const amp = (st.maxPop - st.minPop) / Math.max(1, meanPop);
    const cycles = countOscillationCycles(st.history, meanPop);
    const recProb = st.crisisCount > 0 ? st.recoveryCount / st.crisisCount : 1.0;
    const avgRec =
      st.recoveryDurations.length > 0
        ? st.recoveryDurations.reduce((a, b) => a + b, 0) / st.recoveryDurations.length
        : 0;

    let dominantCause: DeathCauseKey = 'combat';
    let bestCause = -1;
    for (const [k, v] of Object.entries(st.deaths) as Array<[DeathCauseKey, number]>) {
      if (v > bestCause) {
        bestCause = v;
        dominantCause = k;
      }
    }

    const metrics: FactionRunMetrics = {
      species: sp,
      survived,
      extinctionDay: st.extinctionDay,
      initialPop: params.factions[sp].initialPop,
      minPop: Number(st.minPop.toFixed(1)),
      maxPop: Number(st.maxPop.toFixed(1)),
      finalPop: Number(st.pop.toFixed(1)),
      meanPop: Number(meanPop.toFixed(1)),
      oscillationAmplitude: Number(amp.toFixed(2)),
      oscillationCycles: cycles,
      crisisCount: st.crisisCount,
      recoveryCount: st.recoveryCount,
      recoveryProbability: Number(recProb.toFixed(2)),
      avgRecoveryDays: Number(avgRec.toFixed(1)),
      lowestBottleneckRecovered: st.lowestBottleneckRecovered !== null ? Number(st.lowestBottleneckRecovered.toFixed(1)) : null,
      peakShare: Number(st.peakShare.toFixed(2)),
      meanShare: Number((st.sumShare / days).toFixed(2)),
      deathsByCause: {
        starvation: Number(st.deaths.starvation.toFixed(1)),
        dehydration: Number(st.deaths.dehydration.toFixed(1)),
        exhaustion: Number(st.deaths.exhaustion.toFixed(1)),
        combat: Number(st.deaths.combat.toFixed(1)),
        disease: Number(st.deaths.disease.toFixed(1)),
        oldAge: Number(st.deaths.oldAge.toFixed(1)),
        decay: Number(st.deaths.decay.toFixed(1)),
      },
      dominantCauseOfDeath: dominantCause,
      birthsOrConversionsTotal: Number(st.birthsOrConversions.toFixed(1)),
      undeadSourcesBreakdown: {
        corpseRaises: Number(st.corpseRaises.toFixed(1)),
        fieldInfections: Number(st.fieldInfections.toFixed(1)),
        battlefieldSweeps: Number(st.battlefieldSweeps.toFixed(1)),
      },
      undeadTacticsDays: st.tactics,
      diagnoses: [],
    };
    metrics.diagnoses = diagnoseFaction(sp, metrics, params);
    factions[sp] = metrics;

    // Transparent scoring (max ~100 per faction + profile bonuses)
    if (survived) score += 28;
    else score -= 35;
    if (st.minPop >= 3) score += 6;
    score += Math.min(12, amp * 12);
    score += Math.min(10, cycles * 2.5);
    score += recProb * 8;
    if (sp === 'undead' && params.factions.undead.baseAggression >= 0.72) score += 8;
    if (metrics.maxPop > params.carryingCapacityPerFaction[sp] * 1.95) score -= 12;
  }

  const orcLargest = factions.orc.meanPop >= factions.human.meanPop && factions.orc.meanPop >= factions.elf.meanPop;
  const elfSmallest = factions.elf.meanPop <= factions.human.meanPop && factions.elf.meanPop <= factions.orc.meanPop;
  const undeadAmpHighest =
    factions.undead.oscillationAmplitude >= factions.human.oscillationAmplitude &&
    factions.undead.oscillationAmplitude >= factions.elf.oscillationAmplitude;
  const humanMiddle = factions.human.meanPop > factions.elf.meanPop && factions.human.survived;

  if (orcLargest) score += 8;
  if (elfSmallest) score += 8;
  if (undeadAmpHighest) score += 10;
  if (humanMiddle) score += 6;

  return {
    seed,
    days,
    paramsLabel: params.label,
    allSurvived,
    score: Number(score.toFixed(1)),
    factions,
    relativeProfile: {
      orcGenerallyLargest: orcLargest,
      elfGenerallySmallest: elfSmallest,
      undeadHighestAmplitude: undeadAmpHighest,
      humanBalancedMiddle: humanMiddle,
      shareInversionsObserved,
    },
    timeline,
    summaryRu: allSurvived
      ? `Все 4 фракции пережили ${days} дн. (счёт ${score.toFixed(1)}, смен лидера: ${shareInversionsObserved})`
      : `Вымирание до ${days}-го дня: ${SUPERCAL_SPECIES.filter((s) => !factions[s].survived).map((s) => `${s}@d${factions[s].extinctionDay}`).join(', ')}`,
  };
}

export function runMultiSeedBatch(
  params: SupercalibrationParams,
  seeds: number[] = [101, 202, 303, 404, 505],
  days = 100,
): MultiSeedBatchReport {
  const reports = seeds.map((s) => simulatePopulationHorizon(params, s, days));
  const survivalRateAllFour = reports.filter((r) => r.allSurvived).length / Math.max(1, reports.length);
  const meanScore = reports.reduce((acc, r) => acc + r.score, 0) / Math.max(1, reports.length);

  const minFactionPopAcrossAllRuns = {} as Record<SpeciesId, number>;
  const recoveryRateByFaction = {} as Record<SpeciesId, number>;
  const meanCyclesByFaction = {} as Record<SpeciesId, number>;
  const dominantDiagnoses = {} as Record<SpeciesId, ExtinctionDiagnosis[]>;

  for (const sp of SUPERCAL_SPECIES) {
    minFactionPopAcrossAllRuns[sp] = Math.min(...reports.map((r) => r.factions[sp].minPop));
    recoveryRateByFaction[sp] = Number(
      (reports.reduce((a, r) => a + r.factions[sp].recoveryProbability, 0) / Math.max(1, reports.length)).toFixed(2),
    );
    meanCyclesByFaction[sp] = Number(
      (reports.reduce((a, r) => a + r.factions[sp].oscillationCycles, 0) / Math.max(1, reports.length)).toFixed(1),
    );
    const seen = new Set<ExtinctionDiagnosis>();
    for (const r of reports) for (const d of r.factions[sp].diagnoses) if (d !== 'none') seen.add(d);
    dominantDiagnoses[sp] = seen.size > 0 ? Array.from(seen) : ['none'];
  }

  return {
    seeds,
    days,
    paramsLabel: params.label,
    survivalRateAllFour: Number(survivalRateAllFour.toFixed(2)),
    meanScore: Number(meanScore.toFixed(1)),
    minFactionPopAcrossAllRuns,
    recoveryRateByFaction,
    meanCyclesByFaction,
    dominantDiagnoses,
    reports,
  };
}

// ============================================================================
// 4. GUIDED AUTOMATIC SUPERCALIBRATION OPTIMIZER (NOT RANDOM GUESSING!)
// ============================================================================

export function runPopulationSupercalibration(options?: {
  baseline?: SupercalibrationParams;
  seeds?: number[];
  days?: number;
  maxIterations?: number;
  control1000Seed?: number;
}): SupercalibrationResult {
  const baselineParams = cloneParams(options?.baseline ?? BASELINE_SUPERCAL_PARAMS);
  const seeds = options?.seeds ?? [101, 202, 303, 404, 505, 606];
  const days = options?.days ?? 100;
  const maxIterations = options?.maxIterations ?? 10;

  const baselineBatch = runMultiSeedBatch(baselineParams, seeds, days);
  let bestParams = buildInitialCalibratedSeed();
  bestParams.label = 'Откалиброванный (авто-поиск)';
  let bestBatch = runMultiSeedBatch(bestParams, seeds, days);
  const iterations: SupercalibrationIteration[] = [];

  for (let iter = 1; iter <= maxIterations; iter++) {
    const cand = cloneParams(bestParams);
    const adjustedKeys: string[] = [];
    const seen = new Set<string>();

    for (const sp of SUPERCAL_SPECIES) {
      const diag = bestBatch.dominantDiagnoses[sp];
      for (const d of diag) seen.add(`${sp}:${d}`);

      const fp = cand.factions[sp];
      if (diag.includes('starvation_crash')) {
        cand.cropYieldMult = clamp(cand.cropYieldMult * 1.09, 0.5, 2.2);
        fp.foragingFallbackFloor = clamp(fp.foragingFallbackFloor * 1.14, 0.15, 0.95);
        cand.storageLossRate = clamp(cand.storageLossRate * 0.85, 0.01, 0.12);
        adjustedKeys.push(`${sp}:cropYield/forage/storageLoss`);
      }
      if (diag.includes('dehydration_crash')) {
        cand.waterAvailabilityMult = clamp(cand.waterAvailabilityMult * 1.1, 0.6, 2.2);
        cand.baseThirstPerSec = clamp(cand.baseThirstPerSec * 0.92, 0.0007, 0.003);
        adjustedKeys.push(`${sp}:waterAvail/thirst`);
      }
      if (diag.includes('combat_wipeout')) {
        fp.territoryDefense = clamp(fp.territoryDefense + 0.06, 0.3, 0.98);
        fp.retreatThreshold = clamp(fp.retreatThreshold + 0.04, 0.08, 0.52);
        cand.combatDamageMult = clamp(cand.combatDamageMult * 0.92, 0.55, 1.4);
        adjustedKeys.push(`${sp}:defense/retreat/combatDmg`);
      }
      if (diag.includes('no_bottleneck_recovery')) {
        cand.crisisRecoveryBoost = clamp(cand.crisisRecoveryBoost * 1.08, 0.8, 1.8);
        if (sp !== 'undead') {
          fp.reproductionRate = clamp(fp.reproductionRate * 1.08, 0.012, 0.15);
          fp.foragingFallbackFloor = clamp(fp.foragingFallbackFloor * 1.1, 0.2, 0.98);
        } else {
          fp.corpseRaiseEfficiency = clamp(fp.corpseRaiseEfficiency * 1.1, 0.15, 0.9);
          fp.undeadDecayPerDay = clamp(fp.undeadDecayPerDay * 0.92, 0.015, 0.07);
        }
        adjustedKeys.push(`${sp}:bottleneckRecovery`);
      }
      if (diag.includes('undead_no_corpses') && sp === 'undead') {
        fp.corpseRaiseEfficiency = clamp(fp.corpseRaiseEfficiency * 1.14, 0.2, 0.9);
        fp.infectionSpreadRate = clamp(fp.infectionSpreadRate * 1.12, 0.1, 0.6);
        fp.undeadDecayPerDay = clamp(fp.undeadDecayPerDay * 0.88, 0.015, 0.06);
        adjustedKeys.push('undead:corpse/infection');
      }
      if (diag.includes('passive_undead') && sp === 'undead') {
        fp.baseAggression = clamp(Math.max(fp.baseAggression + 0.12, 0.82), 0.72, 0.96);
        fp.raidDrive = clamp(Math.max(fp.raidDrive + 0.1, 0.72), 0.55, 0.94);
        adjustedKeys.push('undead:aggression/raid');
      }
      if (diag.includes('flat_no_oscillation')) {
        cand.climateShockStrength = clamp(cand.climateShockStrength + 0.05, 0.22, 0.75);
        cand.raidFrequencyMult = clamp(cand.raidFrequencyMult * 1.06, 0.6, 1.5);
        if (sp === 'undead') fp.undeadDecayPerDay = clamp(fp.undeadDecayPerDay * 1.06, 0.018, 0.07);
        adjustedKeys.push(`${sp}:shock/oscillation`);
      }
      if (diag.includes('runaway_explosion')) {
        if (sp !== 'undead') fp.reproductionRate = clamp(fp.reproductionRate * 0.92, 0.01, 0.14);
        else fp.undeadDecayPerDay = clamp(fp.undeadDecayPerDay * 1.08, 0.02, 0.08);
        adjustedKeys.push(`${sp}:capControl`);
      }
    }

    if (adjustedKeys.length === 0) break;
    cand.version = `2.${iter}-auto`;
    const candBatch = runMultiSeedBatch(cand, seeds, days);
    const accepted =
      candBatch.survivalRateAllFour > bestBatch.survivalRateAllFour ||
      (candBatch.survivalRateAllFour === bestBatch.survivalRateAllFour && candBatch.meanScore > bestBatch.meanScore);

    iterations.push({
      iteration: iter,
      score: candBatch.meanScore,
      survivalRateAllFour: candBatch.survivalRateAllFour,
      adjustedKeys,
      diagnosesSeen: Array.from(seen),
      accepted,
    });

    if (accepted) {
      bestParams = cand;
      bestBatch = candBatch;
    } else if (bestBatch.survivalRateAllFour >= 1 && bestBatch.meanScore >= 250) {
      break;
    }
  }

  const control1000DayReport = simulatePopulationHorizon(bestParams, options?.control1000Seed ?? 9091000, 1000);
  return {
    startedAt: new Date().toISOString(),
    baselineParams,
    bestParams,
    baselineBatch,
    calibratedBatch: bestBatch,
    control1000DayReport,
    iterations,
    improvementDeltaScore: Number((bestBatch.meanScore - baselineBatch.meanScore).toFixed(1)),
    improvementDeltaSurvival: Number((bestBatch.survivalRateAllFour - baselineBatch.survivalRateAllFour).toFixed(2)),
    appliedToLiveWorld: false,
  };
}

// ============================================================================
// 5. EXPLICIT LIVE WORLD APPLICATION & EXPORT (NON-DESTRUCTIVE BY DEFAULT!)
// ============================================================================

export function applySupercalibrationToWorld(state: WorldState, params: SupercalibrationParams): void {
  // Store active profile cleanly on WorldState without breaking legacy saves
  (state as unknown as { supercalibrationParams?: SupercalibrationParams }).supercalibrationParams = cloneParams(params);

  for (const s of state.subjects) {
    if (!s.alive) continue;
    const sp = s.species ?? s.biology?.species ?? 'human';
    const fp = params.factions[sp];
    if (!fp) continue;
    // Apply calibrated aggression (especially lifting passive undead!)
    if (sp === 'undead') {
      s.aggression = Math.max(s.aggression ?? 0, fp.baseAggression);
    } else if (sp === 'orc') {
      s.aggression = Math.max(s.aggression ?? 0, Math.min(0.68, fp.baseAggression));
    }
  }
  for (const f of state.factions) {
    const sp = f.primarySpecies ?? 'human';
    const fp = params.factions[sp];
    if (fp && (sp === 'undead' || sp === 'orc')) {
      f.aggression = Math.max(f.aggression ?? 0, fp.baseAggression);
    }
  }
}

export function exportSupercalibrationJson(result: SupercalibrationResult): string {
  return JSON.stringify(
    {
      tool: 'RZX Population Supercalibration',
      exportedAt: new Date().toISOString(),
      baselineSummary: {
        survivalRateAllFour: result.baselineBatch.survivalRateAllFour,
        meanScore: result.baselineBatch.meanScore,
        dominantDiagnoses: result.baselineBatch.dominantDiagnoses,
      },
      calibratedSummary: {
        survivalRateAllFour: result.calibratedBatch.survivalRateAllFour,
        meanScore: result.calibratedBatch.meanScore,
        minPop: result.calibratedBatch.minFactionPopAcrossAllRuns,
        recoveryRates: result.calibratedBatch.recoveryRateByFaction,
        cycles: result.calibratedBatch.meanCyclesByFaction,
      },
      control1000Days: {
        allSurvived: result.control1000DayReport.allSurvived,
        score: result.control1000DayReport.score,
        summaryRu: result.control1000DayReport.summaryRu,
        relativeProfile: result.control1000DayReport.relativeProfile,
      },
      bestParams: result.bestParams,
    },
    null,
    2,
  );
}
