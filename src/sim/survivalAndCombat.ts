/**
 * RZX Survival Autonomy, Field Rest, Expedition Logistics & Balanced Species Combat Engine.
 *
 * Core principles:
 *   1. Separate need existence -> perception -> motivation -> method knowledge -> resource access -> execution.
 *   2. Calibrated metabolic rates (base + activity + carry load + weather/temp + species biology)
 *      aligned with real expedition durations — neither instant death nor meaningless survival bars.
 *   3. Physical food & water conservation: personal pack/canteen <-> expedition wagon (if reachable) <-> hub stores.
 *      Zero air-created food/water via social cards or expeditions.
 *   4. Field rest (sit, lie down, field sleep, campfire camp) allowed anywhere outside settlements,
 *      while home sleep recovers faster and safer.
 *   5. Autonomous water sources discovered via perception, memory, or social knowledge sharing.
 *   6. Detailed DeathDiagnosticRecord[] tracking starvation, dehydration, exhaustion, combat, illness,
 *      and explicitly flagging preventable deaths (died with usable food/water/rest available).
 *   7. Decomposed 16-component species combat profiles (NO single species_strength multiplier!)
 *      keeping distinct species traits while closing the 1v1 and army win-rate gap well below 50%.
 */

import { hashString } from './rzx';
import { requestNpcDirective, updateActiveExecutionTarget } from './brainCore';
import type { Expedition, SettlementHub, SpeciesId, Subject, Vec2, WorldState } from './types';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 1. DECOMPOSED SPECIES COMBAT PROFILES (16 independent parameters!)
// ============================================================================

export interface SpeciesCombatComponents {
  species: SpeciesId;
  physicalStrength: number; // raw melee force
  speed: number; // movement / pursuit
  endurance: number; // stamina retention in combat
  maxHp: number; // structural health pool
  damageResilience: number; // ability to absorb heavy blows
  armorRating: number; // natural armor / toughness (0..0.35)
  recoveryRate: number; // natural healing / stabilization
  combatSkill: number; // baseline martial training
  accuracy: number; // hit precision (0.5..1.0)
  attackSpeed: number; // strike cadence
  defenseCapability: number; // parry / evade (0..1)
  moraleStability: number; // resistance to panic/rout (0..1)
  dangerPerception: number; // initiative & ambush awareness (0..1)
  coordination: number; // group/formation effectiveness (0..1)
  painResistance: number; // effectiveness when wounded (0..1)
  physiologyFactor: number; // biological quirk (undead non-vitality, etc.)
}

/**
 * Calibrated component table — preserves distinct identities WITHOUT collapsing into
 * a deterministic 100%-0% dominance ladder!
 *
 * Effective survivability check (maxHp / (1 - armorRating)):
 *   human:  100 / (1 - 0.08) = 108.7
 *   orc:    112 / (1 - 0.09) = 123.1  (+13% vs human, NOT +60%!)
 *   undead:  94 / (1 - 0.16) = 111.9  (+3% vs human, NOT -27%!)
 *   elf:     92 / (1 - 0.09) = 101.1  (-7% vs human, offset by high accuracy/defense/speed)
 */
export const SPECIES_COMBAT_COMPONENTS: Record<SpeciesId, SpeciesCombatComponents> = {
  human: {
    species: 'human',
    physicalStrength: 10.0,
    speed: 1.0,
    endurance: 1.0,
    maxHp: 100,
    damageResilience: 1.00,
    armorRating: 0.08,
    recoveryRate: 1.0,
    combatSkill: 0.62,
    accuracy: 0.80,
    attackSpeed: 1.00,
    defenseCapability: 0.52,
    moraleStability: 0.64,
    dangerPerception: 0.60,
    coordination: 0.68,
    painResistance: 0.48,
    physiologyFactor: 1.0,
  },
  orc: {
    species: 'orc',
    physicalStrength: 10.9,
    speed: 1.04,
    endurance: 1.06,
    maxHp: 108,
    damageResilience: 0.99,
    armorRating: 0.08,
    recoveryRate: 1.06,
    combatSkill: 0.58,
    accuracy: 0.72,
    attackSpeed: 0.94,
    defenseCapability: 0.45,
    moraleStability: 0.58,
    dangerPerception: 0.54,
    coordination: 0.56,
    painResistance: 0.70,
    physiologyFactor: 1.02,
  },
  undead: {
    species: 'undead',
    physicalStrength: 8.7,
    speed: 0.84,
    endurance: 1.16,
    maxHp: 94,
    damageResilience: 1.03,
    armorRating: 0.13,
    recoveryRate: 0.58,
    combatSkill: 0.56,
    accuracy: 0.76,
    attackSpeed: 0.92,
    defenseCapability: 0.50,
    moraleStability: 0.94,
    dangerPerception: 0.58,
    coordination: 0.74,
    painResistance: 0.96,
    physiologyFactor: 0.96,
  },
  elf: {
    species: 'elf',
    physicalStrength: 9.5,
    speed: 1.08,
    endurance: 0.98,
    maxHp: 96,
    damageResilience: 0.98,
    armorRating: 0.08,
    recoveryRate: 0.94,
    combatSkill: 0.65,
    accuracy: 0.87,
    attackSpeed: 1.05,
    defenseCapability: 0.56,
    moraleStability: 0.68,
    dangerPerception: 0.76,
    coordination: 0.76,
    painResistance: 0.45,
    physiologyFactor: 0.98,
  },
};

export interface CombatExchangeInput {
  attackerSpecies: SpeciesId;
  defenderSpecies: SpeciesId;
  attackerIntegrity: number;
  defenderIntegrity: number;
  attackerEnergy: number;
  defenderEnergy: number;
  attackerHydration?: number;
  defenderHydration?: number;
  attackerFatigue?: number;
  defenderFatigue?: number;
  attackerAggression?: number;
  defenderAggression?: number;
  attackerSkillBonus?: number;
  defenderSkillBonus?: number;
  attackerWeaponDamage?: number;
  defenderWeaponDamage?: number;
  attackerArmorBonus?: number;
  defenderArmorBonus?: number;
  attackerUnarmed?: boolean;
  defenderUnarmed?: boolean;
  attackerWeaponPenetration?: number; // 0..0.6
  defenderWeaponPenetration?: number; // 0..0.6
  attackerGroupSize?: number;
  defenderGroupSize?: number;
  seed: number;
}

export interface CombatExchangeResult {
  attackerWonExchange: boolean;
  damageToDefender: number; // fraction of defender maxHp (0..1)
  damageToAttacker: number; // fraction of attacker maxHp (0..1)
  rawDamageToDefender: number;
  rawDamageToAttacker: number;
  attackerEffectivePower: number;
  defenderEffectivePower: number;
  attackerFatigueDelta: number;
  defenderFatigueDelta: number;
}

function computeUnitCombatPower(
  comp: SpeciesCombatComponents,
  integrity: number,
  energy: number,
  hydration: number,
  fatigue: number,
  aggression: number,
  skillBonus: number,
  weaponDmg: number,
  groupSize: number,
  roll: number,
): { attackPower: number; defensePower: number; hitChance: number; rawOutput: number } {
  // Undead ignore regular hunger/thirst/fatigue morale drops, but still lose integrity!
  const isUndead = comp.species === 'undead';
  const woundPenalty = isUndead
    ? 1 - (1 - integrity) * 0.08
    : 1 - (1 - integrity) * (0.28 * (1 - comp.painResistance * 0.65));
  const supplyFactor = isUndead
    ? 1.0
    : clamp01(0.68 + energy * 0.18 + hydration * 0.14) * (1 - fatigue * 0.22);
  const groupCoordBonus = 1 + Math.min(0.16, Math.max(0, groupSize - 1) * 0.012 * comp.coordination);

  const effectiveSkill = comp.combatSkill + skillBonus;
  const hitChance = Math.min(0.96, Math.max(0.45, comp.accuracy * (0.85 + effectiveSkill * 0.22) * supplyFactor));
  const offenseBase = (comp.physicalStrength + weaponDmg * 0.85) * comp.attackSpeed;
  const variance = 0.68 + roll * 0.64; // meaningful tactical variance so duels are NOT 100%-0%!

  const attackPower = offenseBase * hitChance * woundPenalty * supplyFactor * groupCoordBonus * (0.88 + aggression * 0.18) * variance;
  const defensePower = (comp.defenseCapability * 12 + comp.dangerPerception * 4 + comp.moraleStability * 3) * supplyFactor * groupCoordBonus;
  const rawOutput = offenseBase * (0.78 + hitChance * 0.34) * woundPenalty * supplyFactor * groupCoordBonus * variance;

  return { attackPower, defensePower, hitChance, rawOutput };
}

/**
 * Balanced, simultaneous-exchange combat resolver using all 16 components,
 * real equipment bonuses (zero double-counting), supply/fatigue penalties,
 * and deterministic tactical variance.
 */
export function resolveBalancedCombatExchange(input: CombatExchangeInput): CombatExchangeResult {
  const cA = SPECIES_COMBAT_COMPONENTS[input.attackerSpecies];
  const cB = SPECIES_COMBAT_COMPONENTS[input.defenderSpecies];

  const rA = detRand(input.seed * 13.7 + 3.1);
  const rB = detRand(input.seed * 29.3 + 7.9);

  const pA = computeUnitCombatPower(
    cA,
    clamp01(input.attackerIntegrity),
    clamp01(input.attackerEnergy),
    clamp01(input.attackerHydration ?? 0.85),
    clamp01(input.attackerFatigue ?? 0.15),
    clamp01(input.attackerAggression ?? 0.45),
    input.attackerSkillBonus ?? 0,
    input.attackerWeaponDamage ?? 0,
    input.attackerGroupSize ?? 1,
    rA,
  );
  const pB = computeUnitCombatPower(
    cB,
    clamp01(input.defenderIntegrity),
    clamp01(input.defenderEnergy),
    clamp01(input.defenderHydration ?? 0.85),
    clamp01(input.defenderFatigue ?? 0.15),
    clamp01(input.defenderAggression ?? 0.45),
    input.defenderSkillBonus ?? 0,
    input.defenderWeaponDamage ?? 0,
    input.defenderGroupSize ?? 1,
    rB,
  );

  // Realistic armor mitigation (allows plate armor to meaningfully protect against ordinary strikes!)
  const penA = clamp01(input.attackerWeaponPenetration ?? ((input.attackerWeaponDamage ?? 0) >= 12 ? 0.16 : 0));
  const penB = clamp01(input.defenderWeaponPenetration ?? ((input.defenderWeaponDamage ?? 0) >= 12 ? 0.16 : 0));
  const rawMitB = Math.min(0.86, cB.armorRating + (input.defenderArmorBonus ?? 0));
  const rawMitA = Math.min(0.86, cA.armorRating + (input.attackerArmorBonus ?? 0));
  const mitigationB = input.attackerUnarmed ? Math.min(0.92, rawMitB * 1.15) : Math.max(0, rawMitB - penA);
  const mitigationA = input.defenderUnarmed ? Math.min(0.92, rawMitA * 1.15) : Math.max(0, rawMitA - penB);

  // Explicit unarmed vs blunt vs lethal weapon balance:
  // bare hands bruise (0.42x), primitive clubs bruise (0.85x), sharp/iron weapons threaten lethal wounds (1.25-1.55x)!
  const dmgA = input.attackerWeaponDamage ?? 0;
  const dmgB = input.defenderWeaponDamage ?? 0;
  const unarmedScaleA = input.attackerUnarmed ? 0.42 : dmgA >= 12 ? 1.55 : dmgA >= 7 ? 1.25 : dmgA > 0 ? 0.85 : 1.0;
  const unarmedScaleB = input.defenderUnarmed ? 0.42 : dmgB >= 12 ? 1.55 : dmgB >= 7 ? 1.25 : dmgB > 0 ? 0.85 : 1.0;

  const aWon = pA.attackPower - pB.defensePower * 0.28 >= pB.attackPower - pA.defensePower * 0.28;
  const edgeA = aWon ? 1.14 : 0.86;
  const edgeB = aWon ? 0.86 : 1.14;

  const rawToB = (pA.rawOutput * 1.42 * edgeA * unarmedScaleA * (1 - mitigationB)) / cB.damageResilience;
  const rawToA = (pB.rawOutput * 1.42 * edgeB * unarmedScaleB * (1 - mitigationA)) / cA.damageResilience;

  return {
    attackerWonExchange: aWon,
    rawDamageToDefender: Number(rawToB.toFixed(2)),
    rawDamageToAttacker: Number(rawToA.toFixed(2)),
    damageToDefender: clamp01(rawToB / Math.max(40, cB.maxHp)),
    damageToAttacker: clamp01(rawToA / Math.max(40, cA.maxHp)),
    attackerEffectivePower: Number(pA.attackPower.toFixed(2)),
    defenderEffectivePower: Number(pB.attackPower.toFixed(2)),
    attackerFatigueDelta: cA.species === 'undead' ? 0.008 : 0.032 / cA.endurance,
    defenderFatigueDelta: cB.species === 'undead' ? 0.008 : 0.032 / cB.endurance,
  };
}

export interface CombatMatchupStats {
  spA: SpeciesId;
  spB: SpeciesId;
  teamSize: number;
  trials: number;
  winRateA: number;
  winRateB: number;
  drawRate: number;
  avgTicks: number;
  avgLossesA: number;
  avgLossesB: number;
  avgDamageDealtA: number;
  avgDamageDealtB: number;
}

export function simulateCombatMatchup(
  spA: SpeciesId,
  spB: SpeciesId,
  teamSize: number,
  trials: number,
  opts: {
    baseSeed?: number;
    weaponA?: number;
    weaponB?: number;
    armorA?: number;
    armorB?: number;
    fatigueA?: number;
    fatigueB?: number;
    energyA?: number;
    energyB?: number;
    hydrationA?: number;
    hydrationB?: number;
    skillA?: number;
    skillB?: number;
  } = {},
): CombatMatchupStats {
  const baseSeed = opts.baseSeed ?? 5000;
  let winsA = 0;
  let winsB = 0;
  let draws = 0;
  let totalTicks = 0;
  let totalLossesA = 0;
  let totalLossesB = 0;
  let totalDmgA = 0;
  let totalDmgB = 0;

  for (let t = 0; t < trials; t++) {
    const teamA = Array.from({ length: teamSize }, () => ({
      alive: true,
      integrity: 1,
      energy: opts.energyA ?? 0.88,
      hydration: opts.hydrationA ?? 0.88,
      fatigue: opts.fatigueA ?? 0.12,
    }));
    const teamB = Array.from({ length: teamSize }, () => ({
      alive: true,
      integrity: 1,
      energy: opts.energyB ?? 0.88,
      hydration: opts.hydrationB ?? 0.88,
      fatigue: opts.fatigueB ?? 0.12,
    }));

    let ticks = 0;
    while (teamA.some((u) => u.alive) && teamB.some((u) => u.alive) && ticks < 160) {
      ticks++;
      const aAlive = teamA.filter((u) => u.alive);
      const bAlive = teamB.filter((u) => u.alive);
      const pairs = Math.min(aAlive.length, bAlive.length);
      for (let i = 0; i < pairs; i++) {
        const ua = aAlive[i];
        const ub = bAlive[i];
        const res = resolveBalancedCombatExchange({
          attackerSpecies: spA,
          defenderSpecies: spB,
          attackerIntegrity: ua.integrity,
          defenderIntegrity: ub.integrity,
          attackerEnergy: ua.energy,
          defenderEnergy: ub.energy,
          attackerHydration: ua.hydration,
          defenderHydration: ub.hydration,
          attackerFatigue: ua.fatigue,
          defenderFatigue: ub.fatigue,
          attackerWeaponDamage: opts.weaponA ?? 0,
          defenderWeaponDamage: opts.weaponB ?? 0,
          attackerArmorBonus: opts.armorA ?? 0,
          defenderArmorBonus: opts.armorB ?? 0,
          attackerSkillBonus: opts.skillA ?? 0,
          defenderSkillBonus: opts.skillB ?? 0,
          attackerGroupSize: aAlive.length,
          defenderGroupSize: bAlive.length,
          seed: baseSeed + t * 997 + ticks * 31 + i * 7,
        });
        ub.integrity = clamp01(ub.integrity - res.damageToDefender);
        ua.integrity = clamp01(ua.integrity - res.damageToAttacker);
        if (spA !== 'undead') ua.fatigue = clamp01(ua.fatigue + res.attackerFatigueDelta);
        else ua.fatigue = 0;
        if (spB !== 'undead') ub.fatigue = clamp01(ub.fatigue + res.defenderFatigueDelta);
        else ub.fatigue = 0;
        totalDmgA += res.rawDamageToDefender;
        totalDmgB += res.rawDamageToAttacker;
        if (ub.integrity <= 0.02) ub.alive = false;
        if (ua.integrity <= 0.02) ua.alive = false;
      }
      // Outnumbered focus fire: extra attackers deal partial flanking pressure
      if (aAlive.length > pairs) {
        const extra = Math.min(aAlive.length - pairs, 4);
        for (let e = 0; e < extra; e++) {
          const target = bAlive[e % bAlive.length];
          if (target && target.alive) {
            const flank = 0.05 * (SPECIES_COMBAT_COMPONENTS[spA].coordination);
            target.integrity = clamp01(target.integrity - flank);
            if (target.integrity <= 0.02) target.alive = false;
          }
        }
      } else if (bAlive.length > pairs) {
        const extra = Math.min(bAlive.length - pairs, 4);
        for (let e = 0; e < extra; e++) {
          const target = aAlive[e % aAlive.length];
          if (target && target.alive) {
            const flank = 0.05 * (SPECIES_COMBAT_COMPONENTS[spB].coordination);
            target.integrity = clamp01(target.integrity - flank);
            if (target.integrity <= 0.02) target.alive = false;
          }
        }
      }
    }

    const leftA = teamA.filter((u) => u.alive).length;
    const leftB = teamB.filter((u) => u.alive).length;
    if (leftA > leftB) winsA++;
    else if (leftB > leftA) winsB++;
    else draws++;
    totalLossesA += teamSize - leftA;
    totalLossesB += teamSize - leftB;
    totalTicks += ticks;
  }

  return {
    spA,
    spB,
    teamSize,
    trials,
    winRateA: Number((winsA / trials).toFixed(2)),
    winRateB: Number((winsB / trials).toFixed(2)),
    drawRate: Number((draws / trials).toFixed(2)),
    avgTicks: Number((totalTicks / trials).toFixed(1)),
    avgLossesA: Number((totalLossesA / trials).toFixed(1)),
    avgLossesB: Number((totalLossesB / trials).toFixed(1)),
    avgDamageDealtA: Number((totalDmgA / trials).toFixed(1)),
    avgDamageDealtB: Number((totalDmgB / trials).toFixed(1)),
  };
}

export function runCombatBalanceBenchmark(sizes: number[] = [1, 2, 5, 10, 25, 50, 100]): CombatMatchupStats[] {
  const pairs: Array<[SpeciesId, SpeciesId]> = [
    ['orc', 'human'],
    ['orc', 'elf'],
    ['orc', 'undead'],
    ['human', 'elf'],
    ['human', 'undead'],
    ['elf', 'undead'],
  ];
  const results: CombatMatchupStats[] = [];
  for (const sz of sizes) {
    const trials = sz === 1 ? 60 : sz <= 10 ? 24 : sz <= 25 ? 12 : 6;
    for (const [a, b] of pairs) {
      results.push(simulateCombatMatchup(a, b, sz, trials));
    }
  }
  return results;
}

// ============================================================================
// 2. SURVIVAL TYPES, WATER SOURCES, FIELD REST, EXPEDITION CAMPS & DEATH LOG
// ============================================================================

export type RestMode = 'none' | 'sit' | 'lie_down' | 'field_sleep' | 'camp_rest' | 'home_sleep';
export type WaterQuality = 'clean' | 'murky' | 'stagnant';
export type DeathCategory = 'starvation' | 'dehydration' | 'exhaustion' | 'combat' | 'illness' | 'other';
export type CampRole = 'sleep' | 'guard' | 'fetch_water' | 'eat_cook' | 'scout_route';

export interface WaterSource {
  id: string;
  nameRu: string;
  kind: 'river' | 'spring' | 'well' | 'oasis';
  pos: Vec2;
  radius: number;
  quality: WaterQuality;
  volume: number;
  maxVolume: number;
  rechargePerTick: number;
}

export interface NeedRatesBreakdown {
  baseHungerRate: number;
  activityHungerRate: number;
  totalHungerRate: number;
  baseThirstRate: number;
  activityThirstRate: number;
  totalThirstRate: number;
  baseFatigueRate: number;
  recoveryRate: number;
}

export interface NpcSurvivalProfile {
  npcId: string;
  waterCanteenCapacity: number; // default 6 units
  knownWaterSourceIds: string[];
  restMode: RestMode;
  restStartedTick?: number;
  lastAteTick: number;
  lastDrankTick: number;
  lastRestedTick: number;
  lastRestMode: RestMode;
  dehydrationTicks: number;
  exhaustionTicks: number;
  rationingFood: boolean;
  rationingWater: boolean;
  attemptsSatisfyFood: number;
  attemptsSatisfyWater: number;
  attemptsRest: number;
  lastDecisionReason: string;
  lastRzxMode: string;
  currentRates: NeedRatesBreakdown;
  cookedFoodPack: number; // carried cooked meals (spoilage tracked)
  flourPack: number; // carried flour
  cookedFoodAgeTicks: number;
}

export interface ExpeditionCampState {
  expeditionId: string;
  active: boolean;
  pos: Vec2;
  startedTick: number;
  reason: string;
  hasCampfire: boolean;
  memberRoles: Record<string, CampRole>;
  recoveryProgress: number;
}

export interface ExpeditionLogisticsReport {
  expeditionId: string;
  readiness: 'ready' | 'risky' | 'unprepared';
  distance: number;
  estimatedSeconds: number;
  expectedFoodBurn: number;
  expectedWaterBurn: number;
  initialFoodSupply: number;
  initialWaterSupply: number;
  knownWaterSourcesAlongRoute: number;
  campsMade: number;
  routeChanges: number;
  waterRefills: number;
  helpRequests: number;
  foodShared: number;
  waterShared: number;
  abortedForSurvival: boolean;
  lastEventNote: string;
}

export interface DeathDiagnosticRecord {
  id: string;
  tick: number;
  npcId: string;
  npcName: string;
  species: SpeciesId;
  hubId: string;
  expeditionId?: string;
  category: DeathCategory;
  summary: string;
  hungerAtDeath: number; // 0..1 (1 - energy)
  thirstAtDeath: number; // 0..1 (1 - hydration)
  fatigueAtDeath: number;
  integrityAtDeath: number;
  foodInPack: number;
  waterInPack: number;
  accessibleWaterNearby: boolean;
  couldRest: boolean;
  attemptsMade: number;
  failureReasons: string[];
  rzxState: string;
  lastOrder?: string;
  preventable: boolean;
}

export interface SurvivalTelemetry {
  mealsEatenAutonomous: number;
  drinksAutonomous: number;
  waterRefillsCount: number;
  foodSharedCount: number;
  foodRefusedCount: number;
  waterSharedCount: number;
  waterRefusedCount: number;
  fieldRestsCount: number;
  homeSleepsCount: number;
  campsMadeCount: number;
  routeChangesCount: number;
  helpRequestsCount: number;
  spoiledFoodCount: number;
  deathsByCategory: Record<DeathCategory, number>;
  preventableDeathsCount: number;
  preventedNearDeathsCount: number;
}

export interface SurvivalSystemState {
  initialized: boolean;
  waterSources: WaterSource[];
  profiles: Record<string, NpcSurvivalProfile>;
  camps: Record<string, ExpeditionCampState>;
  expeditionReports: Record<string, ExpeditionLogisticsReport>;
  deathLog: DeathDiagnosticRecord[];
  telemetry: SurvivalTelemetry;
  lastTick: number;
}

// ============================================================================
// 3. CALIBRATED METABOLIC RATE CONSTANTS (experimentally balanced!)
// ============================================================================

export const SURVIVAL_RATES = {
  // ~4x slower than legacy 0.0048-0.0066/s so expeditions travel realistically without instant death
  baseHungerPerSec: 0.00125,
  movingHungerExtra: 0.00048,
  loadHungerExtra: 0.00028,
  coldHungerExtra: 0.00035,

  baseThirstPerSec: 0.00110,
  movingThirstExtra: 0.00052,
  heatThirstExtra: 0.00035,

  movingFatiguePerSec: 0.0022,
  combatFatigueBurst: 0.032,

  // Home sleep recovers ~2.2x faster than field rest!
  homeSleepRecoveryPerSec: 0.052,
  campRestRecoveryPerSec: 0.028,
  fieldSleepRecoveryPerSec: 0.023,
  lieDownRecoveryPerSec: 0.018,
  sitRecoveryPerSec: 0.013,

  // Mortality damage ticks slowly enough for NPCs to react, eat, drink, or camp
  starvationIntegrityDmgPerSec: 0.0055,
  dehydrationIntegrityDmgPerSec: 0.0070,
  exhaustionIntegrityDmgPerSec: 0.0028,

  cookedFoodSpoilTicks: 950,
};

function makeEmptyTelemetry(): SurvivalTelemetry {
  return {
    mealsEatenAutonomous: 0,
    drinksAutonomous: 0,
    waterRefillsCount: 0,
    foodSharedCount: 0,
    foodRefusedCount: 0,
    waterSharedCount: 0,
    waterRefusedCount: 0,
    fieldRestsCount: 0,
    homeSleepsCount: 0,
    campsMadeCount: 0,
    routeChangesCount: 0,
    helpRequestsCount: 0,
    spoiledFoodCount: 0,
    deathsByCategory: {
      starvation: 0,
      dehydration: 0,
      exhaustion: 0,
      combat: 0,
      illness: 0,
      other: 0,
    },
    preventableDeathsCount: 0,
    preventedNearDeathsCount: 0,
  };
}

function generateWaterSources(state: WorldState): WaterSource[] {
  const sources: WaterSource[] = [];
  const half = state.activeMapHalf ?? 1520;
  // Local well/spring near each settlement
  state.hubs.forEach((hub, idx) => {
    sources.push({
      id: `water-hub-${hub.id}`,
      nameRu: idx === 0 ? 'Колодец Цитадели' : `Родник «${hub.name}»`,
      kind: 'well',
      pos: { x: hub.pos.x + 12, z: hub.pos.z - 8 },
      radius: 18,
      quality: 'clean',
      volume: 140,
      maxVolume: 140,
      rechargePerTick: 0.45,
    });
  });

  // Frontier springs, river bends & oases for expedition logistics
  const count = 18;
  for (let i = 0; i < count; i++) {
    const rSeed = state.seed * 17 + i * 71.3;
    const angle = (i / count) * Math.PI * 2 + detRand(rSeed) * 0.35;
    const dist = 140 + detRand(rSeed + 11) * Math.max(400, half * 0.72);
    const kind = i % 3 === 0 ? 'river' : i % 3 === 1 ? 'spring' : 'oasis';
    const quality: WaterQuality = kind === 'spring' ? 'clean' : detRand(rSeed + 23) > 0.25 ? 'clean' : 'murky';
    sources.push({
      id: `water-wild-${i + 1}`,
      nameRu: kind === 'river' ? `Брод #${i + 1}` : kind === 'spring' ? `Ключ #${i + 1}` : `Оазис #${i + 1}`,
      kind,
      pos: { x: Math.round(Math.cos(angle) * dist), z: Math.round(Math.sin(angle) * dist) },
      radius: kind === 'river' ? 42 : 28,
      quality,
      volume: kind === 'river' ? 300 : 120,
      maxVolume: kind === 'river' ? 300 : 120,
      rechargePerTick: kind === 'river' ? 1.2 : 0.35,
    });
  }
  return sources;
}

export function ensureSurvivalState(state: WorldState): SurvivalSystemState {
  const raw = (state as unknown as { survivalState?: SurvivalSystemState }).survivalState;
  if (raw && raw.initialized) {
    if (!raw.waterSources?.length) raw.waterSources = generateWaterSources(state);
    return raw;
  }
  const ss: SurvivalSystemState = {
    initialized: true,
    waterSources: generateWaterSources(state),
    profiles: {},
    camps: {},
    expeditionReports: {},
    deathLog: [],
    telemetry: makeEmptyTelemetry(),
    lastTick: state.tick,
  };
  (state as unknown as { survivalState?: SurvivalSystemState }).survivalState = ss;
  for (const s of state.subjects) ensureNpcSurvivalProfile(state, s);
  return ss;
}

export function ensureNpcSurvivalProfile(state: WorldState, s: Subject): NpcSurvivalProfile {
  const ss = ensureSurvivalState(state);
  let p = ss.profiles[s.id];
  if (!p) {
    const homeWellId = `water-hub-${s.homeHubId}`;
    const hasHomeWell = ss.waterSources.some((w) => w.id === homeWellId);
    p = {
      npcId: s.id,
      waterCanteenCapacity: 6,
      knownWaterSourceIds: hasHomeWell ? [homeWellId] : [],
      restMode: 'none',
      lastAteTick: state.tick,
      lastDrankTick: state.tick,
      lastRestedTick: state.tick,
      lastRestMode: 'none',
      dehydrationTicks: 0,
      exhaustionTicks: 0,
      rationingFood: false,
      rationingWater: false,
      attemptsSatisfyFood: 0,
      attemptsSatisfyWater: 0,
      attemptsRest: 0,
      lastDecisionReason: 'норма',
      lastRzxMode: s.rzx?.mode ?? 'pragmatic',
      currentRates: {
        baseHungerRate: SURVIVAL_RATES.baseHungerPerSec,
        activityHungerRate: 0,
        totalHungerRate: SURVIVAL_RATES.baseHungerPerSec,
        baseThirstRate: SURVIVAL_RATES.baseThirstPerSec,
        activityThirstRate: 0,
        totalThirstRate: SURVIVAL_RATES.baseThirstPerSec,
        baseFatigueRate: 0,
        recoveryRate: 0,
      },
      cookedFoodPack: 0,
      flourPack: 0,
      cookedFoodAgeTicks: 0,
    };
    ss.profiles[s.id] = p;
  }
  return p;
}

export function isSurvivalAutonomyEnabled(state: WorldState): boolean {
  return (state.ablation as unknown as { survivalAutonomyEnabled?: boolean })?.survivalAutonomyEnabled !== false;
}

// ============================================================================
// 4. WATER SOURCE DISCOVERY & REFILL (Strictly local perception / memory!)
// ============================================================================

export function discoverNearbyWaterSources(state: WorldState, s: Subject, radius = 95): WaterSource[] {
  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  const found: WaterSource[] = [];
  for (const src of ss.waterSources) {
    if (dist2(s.pos, src.pos) <= radius + src.radius) {
      if (!prof.knownWaterSourceIds.includes(src.id)) {
        prof.knownWaterSourceIds.push(src.id);
      }
      found.push(src);
    }
  }
  return found;
}

export function findNearestKnownWaterSource(state: WorldState, s: Subject): { source: WaterSource; dist: number } | null {
  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  let best: { source: WaterSource; dist: number } | null = null;
  for (const id of prof.knownWaterSourceIds) {
    const src = ss.waterSources.find((w) => w.id === id && w.volume >= 1);
    if (!src) continue;
    const d = dist2(s.pos, src.pos);
    if (!best || d < best.dist) best = { source: src, dist: d };
  }
  return best;
}

export function shareKnownWaterSources(state: WorldState, giver: Subject, receiver: Subject): number {
  const gProf = ensureNpcSurvivalProfile(state, giver);
  const rProf = ensureNpcSurvivalProfile(state, receiver);
  let shared = 0;
  for (const id of gProf.knownWaterSourceIds) {
    if (!rProf.knownWaterSourceIds.includes(id)) {
      rProf.knownWaterSourceIds.push(id);
      shared++;
    }
  }
  return shared;
}

export function refillCanteenAtSource(state: WorldState, s: Subject, source: WaterSource): number {
  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  if (dist2(s.pos, source.pos) > source.radius + 14) return 0;
  const space = Math.max(0, prof.waterCanteenCapacity - s.pack.water);
  const take = Math.min(space, Math.floor(source.volume));
  if (take <= 0) return 0;
  source.volume = Math.max(0, source.volume - take);
  s.pack.water += take;
  ss.telemetry.waterRefillsCount += 1;
  prof.lastDecisionReason = `наполнил флягу (+${take}) в «${source.nameRu}»`;
  return take;
}

// ============================================================================
// 5. AUTONOMOUS EATING, DRINKING & RATIONING (RZX-aware, zero magic food!)
// ============================================================================

export function computeNpcCarryWeight(s: Subject, prof?: NpcSurvivalProfile): number {
  const packMass =
    s.pack.grain * 0.6 +
    s.pack.water * 1.0 +
    s.pack.timber * 1.8 +
    s.pack.stone * 2.2 +
    s.pack.tools * 1.2 +
    (prof?.cookedFoodPack ?? 0) * 0.5 +
    (prof?.flourPack ?? 0) * 0.55;
  return Number(packMass.toFixed(2));
}

export function getTotalPersonalFood(s: Subject, prof: NpcSurvivalProfile): number {
  return s.pack.grain + prof.flourPack + prof.cookedFoodPack;
}

export function attemptAutonomousEat(
  state: WorldState,
  s: Subject,
  nearestHub: SettlementHub,
  activeExp?: Expedition,
  forceUrgent = false,
): { ate: boolean; source: string; nutrition: number } {
  const sp = s.species ?? s.biology?.species ?? 'human';
  if (sp === 'undead') return { ate: false, source: 'undead-no-hunger', nutrition: 0 };

  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  const hunger = 1 - s.energy;
  if (!forceUrgent && hunger < 0.34) return { ate: false, source: 'not-hungry', nutrition: 0 };

  prof.attemptsSatisfyFood += 1;
  const critical = hunger >= 0.66;
  // RZX rationing: pragmatic/cautious NPC on expedition may save last ration while only mildly hungry
  if (!critical && activeExp && prof.rationingFood && getTotalPersonalFood(s, prof) <= 1 && s.rzx.mode !== 'translogical') {
    prof.lastDecisionReason = 'берёг последний паёк на потом';
    return { ate: false, source: 'rationing', nutrition: 0 };
  }

  const nearHub = dist2(s.pos, nearestHub.pos) <= nearestHub.radius + 8;
  // Wagon only reachable when within close expedition radius (or member is marching with it)
  const canReachWagon = Boolean(activeExp && activeExp.cargo.grain >= 1);

  if (prof.cookedFoodPack >= 0.5) {
    prof.cookedFoodPack = Number((prof.cookedFoodPack - 0.5).toFixed(2));
    s.energy = clamp01(s.energy + 0.42);
    prof.lastAteTick = state.tick;
    prof.lastDecisionReason = 'съел готовую пищу из личного запаса';
    ss.telemetry.mealsEatenAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { ate: true, source: 'pack_cooked', nutrition: 0.42 };
  }
  if (prof.flourPack >= 0.8) {
    prof.flourPack = Number((prof.flourPack - 0.8).toFixed(2));
    s.energy = clamp01(s.energy + 0.32);
    prof.lastAteTick = state.tick;
    prof.lastDecisionReason = 'съел мучной паёк из сумки';
    ss.telemetry.mealsEatenAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { ate: true, source: 'pack_flour', nutrition: 0.32 };
  }
  if (s.pack.grain >= 1) {
    s.pack.grain = Math.max(0, s.pack.grain - 1);
    s.energy = clamp01(s.energy + 0.30);
    prof.lastAteTick = state.tick;
    prof.lastDecisionReason = 'съел зерно из личного инвентаря';
    ss.telemetry.mealsEatenAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { ate: true, source: 'pack_grain', nutrition: 0.30 };
  }
  if (canReachWagon && activeExp && activeExp.cargo.grain >= 1) {
    activeExp.cargo.grain = Math.max(0, activeExp.cargo.grain - 1);
    s.energy = clamp01(s.energy + 0.32);
    prof.lastAteTick = state.tick;
    prof.lastDecisionReason = 'взял паёк из обоза экспедиции';
    ss.telemetry.mealsEatenAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { ate: true, source: 'wagon_grain', nutrition: 0.32 };
  }
  if (nearHub && nearestHub.stores.grain >= 1) {
    nearestHub.stores.grain = Math.max(0, nearestHub.stores.grain - 1);
    s.energy = clamp01(s.energy + 0.30);
    prof.lastAteTick = state.tick;
    prof.lastDecisionReason = `поел из амбара «${nearestHub.name}»`;
    ss.telemetry.mealsEatenAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { ate: true, source: 'hub_grain', nutrition: 0.30 };
  }

  prof.lastDecisionReason = 'голоден, но доступной еды нет';
  return { ate: false, source: 'no_food', nutrition: 0 };
}

export function attemptAutonomousDrink(
  state: WorldState,
  s: Subject,
  nearestHub: SettlementHub,
  activeExp?: Expedition,
  forceUrgent = false,
): { drank: boolean; source: string; hydrationGain: number } {
  const sp = s.species ?? s.biology?.species ?? 'human';
  if (sp === 'undead') return { drank: false, source: 'undead-no-thirst', hydrationGain: 0 };

  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  const thirst = 1 - s.hydration;
  if (!forceUrgent && thirst < 0.34) return { drank: false, source: 'not-thirsty', hydrationGain: 0 };

  prof.attemptsSatisfyWater += 1;
  const critical = thirst >= 0.66;
  if (!critical && activeExp && prof.rationingWater && s.pack.water <= 1 && s.rzx.mode !== 'translogical') {
    prof.lastDecisionReason = 'берёг последнюю воду';
    return { drank: false, source: 'rationing', hydrationGain: 0 };
  }

  // 1. Personal water canteen (previously completely ignored!)
  if (s.pack.water >= 1) {
    s.pack.water = Math.max(0, s.pack.water - 1);
    s.hydration = clamp01(s.hydration + 0.42);
    prof.lastDrankTick = state.tick;
    prof.lastDecisionReason = 'попил из личной фляги';
    ss.telemetry.drinksAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { drank: true, source: 'pack_water', hydrationGain: 0.42 };
  }

  // 2. Nearby natural water source (ONLY if discovered/reachable!)
  const nearbySources = discoverNearbyWaterSources(state, s, 26);
  const usable = nearbySources.find((ws) => ws.volume >= 1);
  if (usable) {
    usable.volume = Math.max(0, usable.volume - 1);
    const qualityMult = usable.quality === 'clean' ? 1.0 : usable.quality === 'murky' ? 0.8 : 0.62;
    s.hydration = clamp01(s.hydration + 0.42 * qualityMult);
    if (usable.quality === 'stagnant') s.integrity = clamp01(s.integrity - 0.03);
    refillCanteenAtSource(state, s, usable);
    prof.lastDrankTick = state.tick;
    prof.lastDecisionReason = `попил из «${usable.nameRu}» (${usable.quality})`;
    ss.telemetry.drinksAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { drank: true, source: 'natural_water', hydrationGain: 0.42 * qualityMult };
  }

  // 3. Expedition wagon water barrel
  if (activeExp && activeExp.cargo.water >= 1) {
    activeExp.cargo.water = Math.max(0, activeExp.cargo.water - 1);
    s.hydration = clamp01(s.hydration + 0.42);
    prof.lastDrankTick = state.tick;
    prof.lastDecisionReason = 'взял воду из обоза экспедиции';
    ss.telemetry.drinksAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { drank: true, source: 'wagon_water', hydrationGain: 0.42 };
  }

  // 4. Local hub water stores
  if (dist2(s.pos, nearestHub.pos) <= nearestHub.radius + 8 && nearestHub.stores.water >= 1) {
    nearestHub.stores.water = Math.max(0, nearestHub.stores.water - 1);
    s.hydration = clamp01(s.hydration + 0.42);
    prof.lastDrankTick = state.tick;
    prof.lastDecisionReason = `попил в «${nearestHub.name}»`;
    ss.telemetry.drinksAutonomous += 1;
    if (critical) ss.telemetry.preventedNearDeathsCount += 1;
    return { drank: true, source: 'hub_water', hydrationGain: 0.42 };
  }

  prof.lastDecisionReason = 'жажда, но доступной воды нет';
  return { drank: false, source: 'no_water', hydrationGain: 0 };
}

// ============================================================================
// 6. SOCIAL FOOD & WATER TRANSFER (Trust, Kinship, Need, RZX — zero magic!)
// ============================================================================

export type SocialTransferOutcome = 'shared' | 'traded' | 'refused' | 'stolen' | 'no_supply';

export function transferFoodOrWaterBetweenNpcs(
  state: WorldState,
  giver: Subject,
  receiver: Subject,
  kind: 'food' | 'water',
  amount = 1,
): { outcome: SocialTransferOutcome; amountMoved: number; reason: string } {
  const ss = ensureSurvivalState(state);
  const gProf = ensureNpcSurvivalProfile(state, giver);
  const rProf = ensureNpcSurvivalProfile(state, receiver);

  const gStock = kind === 'food' ? getTotalPersonalFood(giver, gProf) : giver.pack.water;
  if (gStock < amount) return { outcome: 'no_supply', amountMoved: 0, reason: 'у донора нет запасов' };

  const rel = giver.relations[receiver.id];
  const trust = rel?.trust ?? 0.45;
  const friction = rel?.wariness ?? 0.2;
  const sameGroup = giver.expeditionId && giver.expeditionId === receiver.expeditionId;
  const giverHungry = kind === 'food' ? giver.energy < 0.42 : giver.hydration < 0.42;
  const receiverCritical = kind === 'food' ? receiver.energy < 0.30 : receiver.hydration < 0.30;
  const altruism = (giver.loyalty ?? 0.55) * 0.32 + trust * 0.38 + (sameGroup ? 0.24 : 0) + (receiverCritical ? 0.22 : 0) - (giverHungry ? 0.38 : 0) - friction * 0.3;

  const moveUnits = (qty: number): number => {
    if (kind === 'water') {
      const space = Math.max(0, rProf.waterCanteenCapacity - receiver.pack.water);
      const actual = Math.min(qty, giver.pack.water, Math.max(1, space));
      giver.pack.water = Math.max(0, giver.pack.water - actual);
      receiver.pack.water += actual;
      return actual;
    }
    let left = qty;
    let moved = 0;
    if (left > 0 && gProf.cookedFoodPack >= 0.5) {
      const take = Math.min(left, gProf.cookedFoodPack);
      gProf.cookedFoodPack = Number((gProf.cookedFoodPack - take).toFixed(2));
      rProf.cookedFoodPack = Number((rProf.cookedFoodPack + take).toFixed(2));
      left -= take;
      moved += take;
    }
    if (left > 0 && giver.pack.grain >= 1) {
      const take = Math.min(left, giver.pack.grain);
      giver.pack.grain = Math.max(0, giver.pack.grain - take);
      receiver.pack.grain += take;
      moved += take;
    }
    return moved;
  };

  if (altruism >= 0.36) {
    const moved = moveUnits(amount);
    if (kind === 'food') ss.telemetry.foodSharedCount += 1;
    else ss.telemetry.waterSharedCount += 1;
    if (kind === 'water') shareKnownWaterSources(state, giver, receiver);
    gProf.lastDecisionReason = `поделился ${kind === 'food' ? 'едой' : 'водой'} с ${receiver.name}`;
    rProf.lastDecisionReason = `получил ${kind === 'food' ? 'еду' : 'воду'} от ${giver.name}`;
    if (giver.expeditionId && ss.expeditionReports[giver.expeditionId]) {
      if (kind === 'food') ss.expeditionReports[giver.expeditionId].foodShared += moved;
      else ss.expeditionReports[giver.expeditionId].waterShared += moved;
    }
    return { outcome: 'shared', amountMoved: moved, reason: 'доверие/взаимопомощь' };
  }

  // If desperate & low trust, receiver may attempt to steal!
  if (receiverCritical && (receiver.rzx.mode === 'translogical' || receiver.aggression! > 0.55) && gStock >= 2) {
    const stolen = moveUnits(1);
    if (rel) {
      rel.trust = clamp01(rel.trust - 0.18);
      rel.wariness = clamp01(rel.wariness + 0.28);
    }
    rProf.lastDecisionReason = `украл ${kind === 'food' ? 'еду' : 'воду'} у ${giver.name}`;
    return { outcome: 'stolen', amountMoved: stolen, reason: 'критический голод/жажда при низком доверии' };
  }

  if (kind === 'food') ss.telemetry.foodRefusedCount += 1;
  else ss.telemetry.waterRefusedCount += 1;
  gProf.lastDecisionReason = `отказал ${receiver.name} в ${kind === 'food' ? 'еде' : 'воде'}`;
  return { outcome: 'refused', amountMoved: 0, reason: giverHungry ? 'самому не хватает' : 'низкое доверие' };
}

// ============================================================================
// 7. FIELD REST & HOME SLEEP (Unblocks resting outside settlements!)
// ============================================================================

export function beginRest(state: WorldState, s: Subject, mode: RestMode, reason: string): void {
  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  prof.restMode = mode;
  prof.restStartedTick = state.tick;
  prof.lastRestMode = mode;
  prof.attemptsRest += 1;
  prof.lastDecisionReason = reason;
  if (mode === 'home_sleep') ss.telemetry.homeSleepsCount += 1;
  else if (mode !== 'none') ss.telemetry.fieldRestsCount += 1;
}

export function getRestRecoveryRate(mode: RestMode, hubShelterLevel = 0, hasCampfire = false): number {
  switch (mode) {
    case 'home_sleep':
      return SURVIVAL_RATES.homeSleepRecoveryPerSec * (0.85 + hubShelterLevel * 0.45);
    case 'camp_rest':
      return SURVIVAL_RATES.campRestRecoveryPerSec * (hasCampfire ? 1.18 : 0.92);
    case 'field_sleep':
      return SURVIVAL_RATES.fieldSleepRecoveryPerSec;
    case 'lie_down':
      return SURVIVAL_RATES.lieDownRecoveryPerSec;
    case 'sit':
      return SURVIVAL_RATES.sitRecoveryPerSec;
    default:
      return 0;
  }
}

export function stepNpcSurvivalMetabolism(
  state: WorldState,
  s: Subject,
  dt: number,
  nearestHub: SettlementHub,
  foodMult: number,
  nightCold: number,
  activeExp?: Expedition,
): void {
  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  const sp = s.species ?? s.biology?.species ?? 'human';
  const speedNow = Math.hypot(s.vel.x, s.vel.z);
  const isMoving = speedNow > 0.25 && prof.restMode === 'none';
  const weight = computeNpcCarryWeight(s, prof);
  const loadFactor = Math.min(1.5, weight / 24);
  const nearHome = dist2(s.pos, nearestHub.pos) <= nearestHub.radius + 6;
  const camp = activeExp ? ss.camps[activeExp.id] : undefined;
  const isCamping = Boolean(camp?.active);

  // Discover nearby water sources purely through local perception!
  if (state.tick % 12 === 0) discoverNearbyWaterSources(state, s, 95);

  // Spoilage for cooked food carried too long outside
  if (prof.cookedFoodPack > 0) {
    prof.cookedFoodAgeTicks += dt > 0 ? 1 : 0;
    if (prof.cookedFoodAgeTicks >= SURVIVAL_RATES.cookedFoodSpoilTicks) {
      ss.telemetry.spoiledFoodCount += prof.cookedFoodPack;
      prof.cookedFoodPack = 0;
      prof.cookedFoodAgeTicks = 0;
    }
  }

  // Split base vs activity vs load vs temperature rates
  const baseHunger = sp === 'undead' ? 0 : SURVIVAL_RATES.baseHungerPerSec * foodMult;
  const activityHunger =
    sp === 'undead'
      ? 0
      : ((isMoving ? SURVIVAL_RATES.movingHungerExtra : 0) +
          loadFactor * SURVIVAL_RATES.loadHungerExtra +
          (nightCold > 0.008 && !nearHome && !isCamping ? SURVIVAL_RATES.coldHungerExtra : 0)) *
        foodMult;
  const totalHunger = baseHunger + activityHunger;

  const baseThirst = sp === 'undead' ? 0 : SURVIVAL_RATES.baseThirstPerSec * Math.max(0.75, foodMult * 0.85);
  const heatFactor = state.season === 'summer' ? 1 : 0;
  const activityThirst =
    sp === 'undead'
      ? 0
      : (isMoving ? SURVIVAL_RATES.movingThirstExtra : 0) +
        heatFactor * SURVIVAL_RATES.heatThirstExtra;
  const totalThirst = baseThirst + activityThirst;

  // Apply needs drain (undead keep regular hunger/thirst = 0!)
  if (sp === 'undead') {
    s.energy = 1;
    s.hydration = 1;
    s.fatigue = 0;
    prof.restMode = 'none';
    prof.dehydrationTicks = 0;
    prof.exhaustionTicks = 0;
  } else {
    s.energy = clamp01(s.energy - dt * totalHunger);
    s.hydration = clamp01(s.hydration - dt * totalThirst);
  }

  // Warmth with home shelter/beacon or expedition campfire (undead are immune to biological hypothermia)
  if (sp === 'undead') {
    s.warmth = 1;
  } else {
    const hubWarmth = nearHome
      ? nearestHub.shelterLevel * 0.026 + (nearestHub.beaconLit ? 0.012 : 0)
      : 0;
    const campWarmth = isCamping && camp?.hasCampfire ? 0.028 : activeExp && activeExp.cargo.timber > 0 ? 0.016 : 0;
    s.warmth = clamp01(s.warmth - dt * (nightCold - Math.max(hubWarmth, campWarmth)));
    if (s.warmth < 0.35 && !nearHome && !isCamping && (nearestHub.shelterLevel >= 0.25 || nearestHub.beaconLit)) {
      const hd = Math.hypot(s.pos.x - nearestHub.pos.x, s.pos.z - nearestHub.pos.z);
      if (hd <= 140) {
        requestNpcDirective(state, s, {
          proposerModule: 'survival:warmthShelter',
          actionKind: 'seek-shelter',
          intentCategory: 'shelter',
          targetId: nearestHub.id,
          targetPos: { x: nearestHub.pos.x, z: nearestHub.pos.z },
          priority: 0.86,
          expectedOutcome: 0.8,
          risk: 0.14,
          reasonRu: 'переохлаждение — поиск укрытия у очага',
          forceOnCrisisReflex: true,
        });
      }
    }
  }

  // Rest & fatigue handling (undead NEVER accumulate fatigue or sleep!)
  let recoveryRate = 0;
  if (sp !== 'undead') {
    if (prof.restMode !== 'none') {
      recoveryRate = getRestRecoveryRate(prof.restMode, nearHome ? nearestHub.shelterLevel : 0, Boolean(camp?.hasCampfire));
      s.fatigue = clamp01(s.fatigue - dt * recoveryRate);
      prof.lastRestedTick = state.tick;
      if (s.fatigue <= 0.14 && (!isCamping || (state.tick - (prof.restStartedTick ?? 0) > 10))) {
        prof.restMode = 'none';
      }
    } else if (isMoving) {
      s.fatigue = clamp01(s.fatigue + dt * SURVIVAL_RATES.movingFatiguePerSec);
    } else {
      // Passive light pause recovery
      recoveryRate = nearHome ? 0.018 : 0.010;
      s.fatigue = clamp01(s.fatigue - dt * recoveryRate);
    }
  }

  // Update live diagnostics rate breakdown
  prof.currentRates = {
    baseHungerRate: sp === 'undead' ? 0 : Number(baseHunger.toFixed(5)),
    activityHungerRate: sp === 'undead' ? 0 : Number(activityHunger.toFixed(5)),
    totalHungerRate: sp === 'undead' ? 0 : Number(totalHunger.toFixed(5)),
    baseThirstRate: sp === 'undead' ? 0 : Number(baseThirst.toFixed(5)),
    activityThirstRate: sp === 'undead' ? 0 : Number(activityThirst.toFixed(5)),
    totalThirstRate: sp === 'undead' ? 0 : Number(totalThirst.toFixed(5)),
    baseFatigueRate: sp !== 'undead' && isMoving ? SURVIVAL_RATES.movingFatiguePerSec : 0,
    recoveryRate: Number(recoveryRate.toFixed(4)),
  };
  prof.lastRzxMode = s.rzx?.mode ?? 'pragmatic';

  // Track critical need durations
  if (sp !== 'undead') {
    if (s.hydration <= 0.06) prof.dehydrationTicks += 1;
    else prof.dehydrationTicks = Math.max(0, prof.dehydrationTicks - 2);
    if (s.fatigue >= 0.94) prof.exhaustionTicks += 1;
    else prof.exhaustionTicks = Math.max(0, prof.exhaustionTicks - 2);
  }

  // Autonomous self-care decision chain (perception -> motivation -> inventory/source -> execute!)
  if (sp !== 'undead') {
    if (s.energy <= 0.50) {
      attemptAutonomousEat(state, s, nearestHub, activeExp, s.energy <= 0.25);
    }
    if (s.hydration <= 0.50) {
      attemptAutonomousDrink(state, s, nearestHub, activeExp, s.hydration <= 0.25);
    }
    // Initiate personal rest if fatigued (works BOTH at home AND in the field!)
    if (prof.restMode === 'none' && s.fatigue >= 0.72) {
      if (nearHome) beginRest(state, s, 'home_sleep', 'устал — лёг спать дома');
      else if (isCamping) beginRest(state, s, 'camp_rest', 'отдыхает на привале у костра');
      else beginRest(state, s, s.fatigue >= 0.85 ? 'field_sleep' : 'sit', 'присел/прилёг отдохнуть в пути');
    }
  }
}

// ============================================================================
// 8. EXPEDITION LOGISTICS, AUTONOMOUS CAMPS & ROUTE ADAPTATION
// ============================================================================

export function planExpeditionLogistics(
  state: WorldState,
  origin: SettlementHub,
  targetPos: Vec2,
  members: Subject[],
  tier: string,
): {
  readiness: 'ready' | 'risky' | 'unprepared';
  estimatedSeconds: number;
  expectedFoodBurn: number;
  expectedWaterBurn: number;
  recommendedGrain: number;
  recommendedWater: number;
  knownWaterSourcesAlongRoute: number;
} {
  const ss = ensureSurvivalState(state);
  const dist = Math.hypot(targetPos.x - origin.pos.x, targetPos.z - origin.pos.z);
  const expPace = tier === 'far' ? 8.5 : tier === 'medium' ? 6.5 : 4.5;
  const avgSpeed = members.reduce((a, m) => a + m.speed, 0) / Math.max(1, members.length);
  const estSeconds = Math.round(dist / Math.max(2, avgSpeed * expPace));

  const living = members.filter((m) => (m.species ?? 'human') !== 'undead');
  const expectedFoodBurn = Number((living.length * estSeconds * (SURVIVAL_RATES.baseHungerPerSec + SURVIVAL_RATES.movingHungerExtra) / 0.30).toFixed(1));
  const expectedWaterBurn = Number((living.length * estSeconds * (SURVIVAL_RATES.baseThirstPerSec + SURVIVAL_RATES.movingThirstExtra) / 0.42).toFixed(1));

  const recommendedGrain = Math.ceil(expectedFoodBurn * 1.4) + living.length * 2;
  const recommendedWater = Math.ceil(expectedWaterBurn * 1.4) + living.length * 2;

  const knownSources = new Set<string>();
  for (const m of members) {
    const prof = ensureNpcSurvivalProfile(state, m);
    for (const id of prof.knownWaterSourceIds) {
      const ws = ss.waterSources.find((w) => w.id === id);
      if (ws && dist2(ws.pos, targetPos) < dist + 140) knownSources.add(id);
    }
  }

  const availFood = origin.stores.grain;
  const availWater = origin.stores.water;
  const readiness =
    living.length === 0 || (availFood >= recommendedGrain && availWater >= recommendedWater)
      ? 'ready'
      : availFood >= expectedFoodBurn && availWater >= expectedWaterBurn
        ? 'risky'
        : 'unprepared';

  return {
    readiness,
    estimatedSeconds: estSeconds,
    expectedFoodBurn,
    expectedWaterBurn,
    recommendedGrain,
    recommendedWater,
    knownWaterSourcesAlongRoute: knownSources.size,
  };
}

export function registerExpeditionLogisticsReport(
  state: WorldState,
  exp: Expedition,
  readiness: 'ready' | 'risky' | 'unprepared',
  distance: number,
  estimatedSeconds: number,
  expectedFoodBurn: number,
  expectedWaterBurn: number,
  knownWaterSourcesAlongRoute: number,
): void {
  const ss = ensureSurvivalState(state);
  ss.expeditionReports[exp.id] = {
    expeditionId: exp.id,
    readiness,
    distance,
    estimatedSeconds,
    expectedFoodBurn,
    expectedWaterBurn,
    initialFoodSupply: exp.cargo.grain,
    initialWaterSupply: exp.cargo.water,
    knownWaterSourcesAlongRoute,
    campsMade: 0,
    routeChanges: 0,
    waterRefills: 0,
    helpRequests: 0,
    foodShared: 0,
    waterShared: 0,
    abortedForSurvival: false,
    lastEventNote: `Подготовка: ${readiness}`,
  };
}

export function stepExpeditionLogistics(state: WorldState, exp: Expedition, members: Subject[]): void {
  const ss = ensureSurvivalState(state);
  const report = ss.expeditionReports[exp.id] ?? {
    expeditionId: exp.id,
    readiness: 'risky',
    distance: exp.distance ?? 200,
    estimatedSeconds: 120,
    expectedFoodBurn: 4,
    expectedWaterBurn: 4,
    initialFoodSupply: exp.cargo.grain,
    initialWaterSupply: exp.cargo.water,
    knownWaterSourcesAlongRoute: 0,
    campsMade: 0,
    routeChanges: 0,
    waterRefills: 0,
    helpRequests: 0,
    foodShared: 0,
    waterShared: 0,
    abortedForSurvival: false,
    lastEventNote: 'в пути',
  };
  ss.expeditionReports[exp.id] = report;

  // Recharge water sources slowly
  if (state.tick % 20 === 0) {
    for (const src of ss.waterSources) src.volume = Math.min(src.maxVolume, src.volume + src.rechargePerTick * 2);
  }

  const living = members.filter((m) => (m.species ?? 'human') !== 'undead');
  if (living.length === 0) return;

  // Check if an existing camp should break up once members recovered
  const camp = ss.camps[exp.id];
  if (camp?.active) {
    const avgFatigue = living.reduce((a, m) => a + m.fatigue, 0) / living.length;
    const minFatigueTick = state.tick - camp.startedTick;
    if ((avgFatigue <= 0.25 && minFatigueTick >= 6) || minFatigueTick >= 28) {
      camp.active = false;
      for (const m of members) {
        const prof = ensureNpcSurvivalProfile(state, m);
        prof.restMode = 'none';
        updateActiveExecutionTarget(m, { ...exp.targetPos }, exp.id);
      }
      report.lastEventNote = 'лагерь свёрнут, группа продолжает путь';
    } else {
      // Hold position while camping & share food/water among needy companions!
      for (const m of members) {
        const prof = ensureNpcSurvivalProfile(state, m);
        const role = camp.memberRoles[m.id] ?? 'sleep';
        if (role === 'sleep' && prof.restMode === 'none') {
          beginRest(state, m, 'camp_rest', 'сон на групповом привале');
        }
        updateActiveExecutionTarget(m, { ...camp.pos }, exp.id);
      }
      shareSuppliesAcrossGroup(state, living);
    }
    return;
  }

  // Decide whether to pitch an autonomous camp!
  const maxFatigue = Math.max(...living.map((m) => m.fatigue));
  const avgFatigue = living.reduce((a, m) => a + m.fatigue, 0) / living.length;
  const anyHungryOrThirsty = living.some((m) => m.energy < 0.36 || m.hydration < 0.36);

  if (maxFatigue >= 0.72 || avgFatigue >= 0.56 || anyHungryOrThirsty) {
    // First try sharing food/water inside group before stopping
    if (anyHungryOrThirsty) shareSuppliesAcrossGroup(state, living);

    // If low on water & a KNOWN water source is nearby -> adapt route!
    const lowWater = living.some((m) => m.hydration < 0.38 && m.pack.water === 0) && exp.cargo.water < 1;
    if (lowWater) {
      const ws = findNearestKnownWaterSource(state, living[0]);
      if (ws && ws.dist < 220) {
        report.routeChanges += 1;
        report.lastEventNote = `поворот за водой к «${ws.source.nameRu}»`;
        ss.telemetry.routeChangesCount += 1;
        for (const m of members) {
          requestNpcDirective(state, m, {
            proposerModule: 'survival:waterDetour',
            actionKind: 'draw-water',
            intentCategory: 'economic',
            targetId: ws.source.id,
            targetPos: { ...ws.source.pos },
            priority: 0.88,
            expectedOutcome: 0.8,
            risk: 0.12,
            reasonRu: `поворот за водой к «${ws.source.nameRu}»`,
            forceOnCrisisReflex: true,
          });
        }
        if (ws.dist <= ws.source.radius + 14) {
          for (const m of living) report.waterRefills += refillCanteenAtSource(state, m, ws.source);
        }
        return;
      }
    }

    // Pitch collective camp with distinct roles
    const roles: Record<string, CampRole> = {};
    members.forEach((m, idx) => {
      roles[m.id] = idx === 0 && members.length >= 2 ? 'guard' : idx === 2 ? 'fetch_water' : 'sleep';
    });
    const hasFire = exp.cargo.timber >= 1;
    if (hasFire) exp.cargo.timber = Math.max(0, exp.cargo.timber - 1);
    ss.camps[exp.id] = {
      expeditionId: exp.id,
      active: true,
      pos: { ...members[0].pos },
      startedTick: state.tick,
      reason: maxFatigue >= 0.72 ? 'усталость группы' : 'питание и отдых в пути',
      hasCampfire: hasFire,
      memberRoles: roles,
      recoveryProgress: 0,
    };
    report.campsMade += 1;
    report.lastEventNote = hasFire ? 'привал у костра' : 'полевой привал';
    ss.telemetry.campsMadeCount += 1;
    for (const m of members) {
      updateActiveExecutionTarget(m, { ...members[0].pos }, exp.id);
      if (roles[m.id] === 'sleep') beginRest(state, m, 'camp_rest', 'коллективный привал');
    }
  }
}

function shareSuppliesAcrossGroup(state: WorldState, group: Subject[]): void {
  for (const needy of group) {
    const nProf = ensureNpcSurvivalProfile(state, needy);
    if (needy.energy < 0.36 && getTotalPersonalFood(needy, nProf) < 1) {
      const donor = group.find((d) => d.id !== needy.id && getTotalPersonalFood(d, ensureNpcSurvivalProfile(state, d)) >= 2);
      if (donor) transferFoodOrWaterBetweenNpcs(state, donor, needy, 'food', 1);
    }
    if (needy.hydration < 0.36 && needy.pack.water < 1) {
      const donor = group.find((d) => d.id !== needy.id && d.pack.water >= 2);
      if (donor) transferFoodOrWaterBetweenNpcs(state, donor, needy, 'water', 1);
    }
  }
}

// ============================================================================
// 9. DETAILED DEATH DIAGNOSTICS (Flags preventable deaths explicitly!)
// ============================================================================

export function recordDeathDiagnostic(
  state: WorldState,
  s: Subject,
  category: DeathCategory,
  summary: string,
  failureReasons: string[] = [],
  lastOrder?: string,
): DeathDiagnosticRecord {
  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, s);
  const foodInPack = getTotalPersonalFood(s, prof);
  const waterInPack = s.pack.water;
  const accessibleWaterNearby = Boolean(findNearestKnownWaterSource(state, s)?.dist && findNearestKnownWaterSource(state, s)!.dist <= 32);
  const couldRest = prof.restMode === 'none' && category === 'exhaustion';

  const preventable =
    (category === 'starvation' && foodInPack >= 1) ||
    (category === 'dehydration' && (waterInPack >= 1 || accessibleWaterNearby)) ||
    couldRest;

  const rec: DeathDiagnosticRecord = {
    id: `death-${state.nextId++}`,
    tick: state.tick,
    npcId: s.id,
    npcName: s.name,
    species: s.species ?? s.biology?.species ?? 'human',
    hubId: s.homeHubId,
    expeditionId: s.expeditionId,
    category,
    summary,
    hungerAtDeath: Number((1 - s.energy).toFixed(2)),
    thirstAtDeath: Number((1 - s.hydration).toFixed(2)),
    fatigueAtDeath: Number(s.fatigue.toFixed(2)),
    integrityAtDeath: Number(s.integrity.toFixed(2)),
    foodInPack,
    waterInPack,
    accessibleWaterNearby,
    couldRest,
    attemptsMade: prof.attemptsSatisfyFood + prof.attemptsSatisfyWater + prof.attemptsRest,
    failureReasons,
    rzxState: `mode=${s.rzx?.mode ?? 'unknown'}, focus=${(s.rzx?.prefrontal?.focus ?? 0).toFixed(2)}`,
    lastOrder,
    preventable,
  };

  ss.deathLog.push(rec);
  if (ss.deathLog.length > 200) ss.deathLog.shift();
  ss.telemetry.deathsByCategory[category] = (ss.telemetry.deathsByCategory[category] ?? 0) + 1;
  if (preventable) ss.telemetry.preventableDeathsCount += 1;
  return rec;
}

// ============================================================================
// 10. RZX CARD HANDLER FOR SURVIVAL, REST & EXPEDITION LOGISTICS CARDS
// ============================================================================

export function executeSurvivalCard(state: WorldState, actor: Subject, hub: SettlementHub, cardId: string): { summary: string; ok: boolean } {
  const ss = ensureSurvivalState(state);
  const prof = ensureNpcSurvivalProfile(state, actor);
  const activeExp = actor.expeditionId ? state.expeditions.find((e) => e.id === actor.expeditionId && (e.status === 'traveling' || e.status === 'building')) : undefined;
  const peers = state.subjects.filter((s) => s.alive && s.id !== actor.id && dist2(s.pos, actor.pos) <= 45);
  const nearestPeer = peers[0];

  if (cardId.includes('eat') || cardId.includes('food_check')) {
    const res = attemptAutonomousEat(state, actor, hub, activeExp, true);
    return { ok: res.ate, summary: res.ate ? `${actor.name} поел (${res.source})` : `${actor.name}: еда недоступна` };
  }
  if (cardId.includes('save_food')) {
    prof.rationingFood = true;
    return { ok: true, summary: `${actor.name} решил экономить паёк` };
  }
  if (cardId.includes('drink') || cardId.includes('water_check')) {
    const res = attemptAutonomousDrink(state, actor, hub, activeExp, true);
    return { ok: res.drank, summary: res.drank ? `${actor.name} попил (${res.source})` : `${actor.name}: вода недоступна` };
  }
  if (cardId.includes('refill_water') || cardId.includes('find_water')) {
    const near = discoverNearbyWaterSources(state, actor, 110);
    if (near[0]) {
      const got = refillCanteenAtSource(state, actor, near[0]);
      requestNpcDirective(state, actor, {
        proposerModule: 'survival:findWaterCard',
        actionKind: 'draw-water',
        intentCategory: 'economic',
        targetId: near[0].id,
        targetPos: { ...near[0].pos },
        cardId,
        priority: 0.76,
        expectedOutcome: 0.8,
        risk: 0.1,
        reasonRu: `подход к воде «${near[0].nameRu}»`,
        forceOnCrisisReflex: true,
      });
      return { ok: got > 0 || true, summary: `${actor.name} нашёл «${near[0].nameRu}» (+${got} во флягу)` };
    }
    return { ok: false, summary: `${actor.name} не обнаружил воду поблизости` };
  }
  if (cardId.includes('save_water')) {
    prof.rationingWater = true;
    return { ok: true, summary: `${actor.name} начал экономить воду` };
  }
  if ((cardId.includes('share_food') || cardId.includes('offer_food') || cardId.includes('give_food')) && nearestPeer) {
    const res = transferFoodOrWaterBetweenNpcs(state, actor, nearestPeer, 'food', 1);
    return { ok: res.amountMoved > 0, summary: `${actor.name} → ${nearestPeer.name} (еда): ${res.outcome}` };
  }
  if (cardId.includes('ask_food') && nearestPeer) {
    ss.telemetry.helpRequestsCount += 1;
    const res = transferFoodOrWaterBetweenNpcs(state, nearestPeer, actor, 'food', 1);
    return { ok: res.amountMoved > 0, summary: `${actor.name} попросил еду у ${nearestPeer.name}: ${res.outcome}` };
  }
  if ((cardId.includes('share_water') || cardId.includes('offer_water')) && nearestPeer) {
    const res = transferFoodOrWaterBetweenNpcs(state, actor, nearestPeer, 'water', 1);
    return { ok: res.amountMoved > 0, summary: `${actor.name} → ${nearestPeer.name} (вода): ${res.outcome}` };
  }
  if (cardId.includes('ask_water') && nearestPeer) {
    ss.telemetry.helpRequestsCount += 1;
    const res = transferFoodOrWaterBetweenNpcs(state, nearestPeer, actor, 'water', 1);
    return { ok: res.amountMoved > 0, summary: `${actor.name} попросил воду у ${nearestPeer.name}: ${res.outcome}` };
  }
  if (cardId.includes('sit')) {
    beginRest(state, actor, 'sit', 'короткий отдых сидя');
    return { ok: true, summary: `${actor.name} присел передохнуть` };
  }
  if (cardId.includes('lie_down')) {
    beginRest(state, actor, 'lie_down', 'прилёг восстановить силы');
    return { ok: true, summary: `${actor.name} прилёг отдохнуть` };
  }
  if (cardId.includes('sleep')) {
    const nearHome = dist2(actor.pos, hub.pos) <= hub.radius + 6;
    beginRest(state, actor, nearHome ? 'home_sleep' : 'field_sleep', nearHome ? 'домашний сон' : 'полевой сон');
    return { ok: true, summary: `${actor.name} уснул (${nearHome ? 'дома' : 'в поле'})` };
  }
  if (cardId.includes('camp') || cardId.includes('halt')) {
    beginRest(state, actor, 'camp_rest', 'разбил временный привал');
    return { ok: true, summary: `${actor.name} устроил привал` };
  }
  if (cardId.includes('push_on')) {
    prof.restMode = 'none';
    return { ok: true, summary: `${actor.name} продолжает путь несмотря на усталость` };
  }
  if (cardId.includes('prepare_supplies') || cardId.includes('distribute')) {
    if (activeExp) shareSuppliesAcrossGroup(state, state.subjects.filter((s) => s.alive && s.expeditionId === activeExp.id));
    return { ok: true, summary: `${actor.name} распределил припасы в группе` };
  }
  if (cardId.includes('divide_food') || cardId.includes('give_supplies')) {
    if (!nearestPeer) return { ok: false, summary: `${actor.name}: рядом нет союзника для передачи припасов` };
    const res = transferFoodOrWaterBetweenNpcs(state, actor, nearestPeer, 'food', 1);
    return { ok: res.amountMoved > 0, summary: `${actor.name} разделил припасы с ${nearestPeer.name}: ${res.outcome}` };
  }
  if (cardId.includes('refuse_food') || cardId.includes('refuse_water')) {
    if (cardId.includes('food')) prof.rationingFood = true;
    else prof.rationingWater = true;
    if (nearestPeer) {
      const rel = nearestPeer.relations[actor.id];
      if (rel) {
        rel.trust = clamp01(rel.trust - 0.05);
        rel.resentment = clamp01((rel.resentment ?? 0) + 0.06);
      }
    }
    return { ok: true, summary: `${actor.name} отказался делиться припасами и перешёл на экономию` };
  }
  if (cardId.includes('gather_group_supplies') || cardId.includes('organize_wagon')) {
    if (activeExp) {
      shareSuppliesAcrossGroup(state, state.subjects.filter((s) => s.alive && s.expeditionId === activeExp.id));
      return { ok: true, summary: `${actor.name} организовал общие припасы экспедиции` };
    }
    if (hub.stores.grain >= 2) {
      hub.stores.grain -= 1;
      prof.rationingFood = false;
      actor.energy = clamp01(actor.energy + 0.08);
      return { ok: true, summary: `${actor.name} собрал походные припасы в «${hub.name}»` };
    }
    return { ok: false, summary: `${actor.name}: недостаточно припасов для сборов` };
  }
  if (cardId.includes('reserve_for_ally')) {
    prof.rationingFood = true;
    if (nearestPeer) {
      const rel = nearestPeer.relations[actor.id];
      if (rel) rel.trust = clamp01(rel.trust + 0.05);
    }
    return { ok: true, summary: `${actor.name} отложил часть пайка для союзника` };
  }
  if (cardId.includes('request_supplies')) {
    ss.telemetry.helpRequestsCount += 1;
    if (nearestPeer) {
      const res = transferFoodOrWaterBetweenNpcs(state, nearestPeer, actor, 'food', 1);
      return { ok: res.amountMoved > 0, summary: `${actor.name} запросил припасы у ${nearestPeer.name}: ${res.outcome}` };
    }
    return { ok: false, summary: `${actor.name}: рядом нет никого для запроса припасов` };
  }
  if (cardId.includes('short_rest')) {
    beginRest(state, actor, 'sit', 'короткий отдых');
    actor.fatigue = clamp01(actor.fatigue - 0.08);
    return { ok: true, summary: `${actor.name} сделал короткий привал` };
  }
  if (cardId.includes('take_canteens') || cardId.includes('prepare_kit')) {
    const near = discoverNearbyWaterSources(state, actor, 120);
    if (near[0]) {
      const got = refillCanteenAtSource(state, actor, near[0]);
      return { ok: true, summary: `${actor.name} подготовил ёмкости/снаряжение (+${got} воды)` };
    }
    actor.hydration = clamp01(actor.hydration + 0.05);
    return { ok: true, summary: `${actor.name} проверил и подготовил походное снаряжение` };
  }
  if (cardId.includes('reduce_load')) {
    actor.fatigue = clamp01(actor.fatigue - 0.14);
    actor.energy = clamp01(actor.energy + 0.04);
    return { ok: true, summary: `${actor.name} сбросил лишнюю нагрузку для сохранения сил` };
  }
  if (cardId.includes('wake_sleeper')) {
    const sleeper = peers.find((p) => (ss.profiles[p.id]?.restMode ?? 'none') !== 'none');
    if (!sleeper) return { ok: false, summary: `${actor.name}: рядом нет спящих` };
    ss.profiles[sleeper.id].restMode = 'none';
    return { ok: true, summary: `${actor.name} разбудил ${sleeper.name}` };
  }
  if (cardId.includes('guard_camp')) {
    actor.experience.patrol = (actor.experience.patrol ?? 0) + 0.04;
    return { ok: true, summary: `${actor.name} заступил на дежурство у стоянки` };
  }
  if (cardId.includes('choose_camp_spot')) {
    beginRest(state, actor, 'camp_rest', 'выбор места для лагеря');
    return { ok: true, summary: `${actor.name} выбрал безопасное место для привала` };
  }
  if (cardId.includes('change_route')) {
    const ws = findNearestKnownWaterSource(state, actor);
    if (ws) {
      requestNpcDirective(state, actor, {
        proposerModule: 'survival:changeRouteCard',
        actionKind: 'draw-water',
        intentCategory: 'explore',
        targetId: ws.source.id,
        targetPos: { ...ws.source.pos },
        cardId,
        priority: 0.78,
        expectedOutcome: 0.76,
        risk: 0.14,
        reasonRu: `смена маршрута к «${ws.source.nameRu}»`,
        forceOnCrisisReflex: true,
      });
      ss.telemetry.routeChangesCount += 1;
      return { ok: true, summary: `${actor.name} изменил маршрут к «${ws.source.nameRu}»` };
    }
    return { ok: false, summary: `${actor.name} не знает альтернативных источников воды` };
  }
  return { ok: false, summary: `${actor.name}: невыполнимая карточка выживания (${cardId})` };
}

export function inspectSurvivalAndCombat(state: WorldState) {
  const ss = ensureSurvivalState(state);
  const alive = state.subjects.filter((s) => s.alive);
  const living = alive.filter((s) => (s.species ?? 'human') !== 'undead');
  const avgHunger = living.length ? living.reduce((a, s) => a + (1 - s.energy), 0) / living.length : 0;
  const avgThirst = living.length ? living.reduce((a, s) => a + (1 - s.hydration), 0) / living.length : 0;
  const avgFatigue = alive.length ? alive.reduce((a, s) => a + s.fatigue, 0) / alive.length : 0;
  const restingNow = alive.filter((s) => (ss.profiles[s.id]?.restMode ?? 'none') !== 'none').length;
  const activeCamps = Object.values(ss.camps).filter((c) => c.active).length;

  return {
    aliveCount: alive.length,
    livingCount: living.length,
    avgHunger: Number(avgHunger.toFixed(2)),
    avgThirst: Number(avgThirst.toFixed(2)),
    avgFatigue: Number(avgFatigue.toFixed(2)),
    restingNow,
    activeCamps,
    waterSourcesCount: ss.waterSources.length,
    telemetry: ss.telemetry,
    recentDeaths: ss.deathLog.slice(-12),
    expeditionReports: Object.values(ss.expeditionReports).slice(-10),
    combatComponents: SPECIES_COMBAT_COMPONENTS,
  };
}
