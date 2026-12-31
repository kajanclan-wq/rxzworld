/**
 * Physical Resource Economy Rebuild — Zero Air-Resources, Observable World Ecology.
 *
 * Replaces passive/magic resource generation with a strictly conserved physical loop:
 *   Agriculture: Field -> FieldPlot -> Crop growth -> FarmWorkTask / HarvestTask -> ResourceTransferTask -> AgriculturalStorage (synced to hub.stores.grain)
 *   Forestry:    ForestPatch -> TreeEntity -> TreeHarvestTask -> ResourceTransferTask -> TimberStorage (synced to hub.stores.timber)
 *   Quarrying:   StoneDeposit -> Quarry -> RockEntity -> StoneHarvestTask -> ResourceTransferTask -> StoneStorage (synced to hub.stores.stone)
 *
 * Single source of truth: storage mirrors stay synchronized with `hub.stores.*` on every transfer and spend.
 * Resource-poor regions remain genuinely poor — zero magic compensation.
 */

import { hashString } from './rzx';
import { isFleeingIntent, isHostileIntent, updateActiveExecutionTarget } from './brainCore';
import { distanceToRiver, PLAYABLE_WORLD_HALF, riverHalfWidth, terrainHeightAt, WATER_LEVEL } from './terrain';
import { BIOME_PROFILES, classifyBiomeAt } from './worldEcology';
import {
  dropCargoToWorld,
  ensureCargoOwnershipState,
  getCarrySpeedMultiplier,
  loadResourceIntoNpcInventory,
  registerResourceLot,
  transitionResourceLot,
  unloadResourceFromNpcInventory,
} from './physicalCargoAndOwnership';
import {
  type AgriculturalStorage,
  type BiomeDiversityPreset,
  type BiomeKind,
  type Crop,
  type CropKind,
  type FarmWorkTask,
  type FarmWorkTaskKind,
  type Field,
  type FieldPlot,
  type ForestPatch,
  type HarvestTask,
  type MapSizePreset,
  type PhysicalEconomyState,
  type PhysicalEconomyTelemetry,
  type Quarry,
  type ResourceDistributionMode,
  type ResourceRichnessPreset,
  type ResourceTransferTask,
  type RockEntity,
  type SettlementHub,
  type SoilType,
  type StoneDeposit,
  type StoneHarvestTask,
  type StoneStorage,
  type Subject,
  type TimberStorage,
  type TreeEntity,
  type TreeHarvestTask,
  type Vec2,
  type WorldGenConfig,
  type WorldState,
} from './types';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 1. MAP SIZING & WORLD GENERATION PARAMETERS (~5× smaller default active area)
// ============================================================================

export const MAP_SIZE_HALF_BY_PRESET: Record<Exclude<MapSizePreset, 'custom'>, number> = {
  tiny: 800,
  small: 1150,
  medium: 1520, // ~1/5 linear of PLAYABLE_WORLD_HALF (7600) — lively default session!
  large: 3200,
};

export const RICHNESS_MULT_BY_PRESET: Record<Exclude<ResourceRichnessPreset, 'custom'>, number> = {
  scarce: 0.45,
  low: 0.7,
  standard: 1.0,
  rich: 1.45,
  very_rich: 1.9,
};

export const DIVERSITY_MULT_BY_PRESET: Record<Exclude<BiomeDiversityPreset, 'custom'>, number> = {
  low: 0.45,
  standard: 1.0,
  high: 1.4,
  very_high: 1.85,
};

export const CROP_CATALOG: Record<CropKind, Crop> = {
  wheat: {
    kind: 'wheat',
    nameRu: 'Пшеница',
    growthTicksRequired: 220,
    baseYield: 6.5,
    waterDemand: 0.45,
    fertilityDemand: 0.55,
  },
  barley: {
    kind: 'barley',
    nameRu: 'Ячмень',
    growthTicksRequired: 185,
    baseYield: 5.4,
    waterDemand: 0.35,
    fertilityDemand: 0.42,
  },
  roots: {
    kind: 'roots',
    nameRu: 'Корнеплоды',
    growthTicksRequired: 155,
    baseYield: 5.0,
    waterDemand: 0.5,
    fertilityDemand: 0.36,
  },
  oats: {
    kind: 'oats',
    nameRu: 'Овёс',
    growthTicksRequired: 170,
    baseYield: 4.8,
    waterDemand: 0.4,
    fertilityDemand: 0.34,
  },
};

export interface ResolvedWorldGenParams {
  mapSizePreset: MapSizePreset;
  activeMapHalf: number;
  resourceRichnessPreset: ResourceRichnessPreset;
  resourceRichness: number;
  biomeDiversityPreset: BiomeDiversityPreset;
  biomeDiversity: number;
  resourceDistribution: ResourceDistributionMode;
}

export function resolveWorldGenParams(cfg?: WorldGenConfig): ResolvedWorldGenParams {
  const mapSizePreset: MapSizePreset = cfg?.mapSizePreset ?? 'medium';
  const rawHalf =
    mapSizePreset === 'custom'
      ? (cfg?.customMapHalf ?? 1520)
      : MAP_SIZE_HALF_BY_PRESET[mapSizePreset];
  const activeMapHalf = Math.max(600, Math.min(PLAYABLE_WORLD_HALF, Math.round(rawHalf)));

  const resourceRichnessPreset: ResourceRichnessPreset = cfg?.resourceRichness ?? 'standard';
  const rawRich =
    resourceRichnessPreset === 'custom'
      ? (cfg?.customResourceRichness ?? 1.0)
      : RICHNESS_MULT_BY_PRESET[resourceRichnessPreset];
  const resourceRichness = Math.max(0.3, Math.min(2.5, Number(rawRich.toFixed(2))));

  const biomeDiversityPreset: BiomeDiversityPreset = cfg?.biomeDiversity ?? 'standard';
  const rawDiv =
    biomeDiversityPreset === 'custom'
      ? (cfg?.customBiomeDiversity ?? 1.0)
      : DIVERSITY_MULT_BY_PRESET[biomeDiversityPreset];
  const biomeDiversity = Math.max(0.25, Math.min(2.0, Number(rawDiv.toFixed(2))));

  const resourceDistribution: ResourceDistributionMode = cfg?.resourceDistribution ?? 'heterogeneous';

  return {
    mapSizePreset,
    activeMapHalf,
    resourceRichnessPreset,
    resourceRichness,
    biomeDiversityPreset,
    biomeDiversity,
    resourceDistribution,
  };
}

export function isPhysicalEconomyEnabled(state: WorldState): boolean {
  return state.ablation?.physicalEconomyEnabled !== false;
}

export function isLegacyResourceEconomyEnabled(state: WorldState): boolean {
  return state.ablation?.legacyResourceEconomyEnabled === true;
}

function emptyTelemetry(): PhysicalEconomyTelemetry {
  return {
    nonPhysicalResourceGranted: 0,
    legacyFaucetBlockedCount: 0,
    grainProduced: 0,
    grainHarvested: 0,
    grainDelivered: 0,
    timberExtracted: 0,
    timberDelivered: 0,
    stoneExtracted: 0,
    stoneDelivered: 0,
    treesFelled: 0,
    treesRegrown: 0,
    rocksDepleted: 0,
    quarriesOpened: 0,
    quarriesAbandoned: 0,
    fieldsCreated: 0,
    fieldsCleared: 0,
    plotsSown: 0,
    plotsHarvested: 0,
    tasksCreated: 0,
    tasksCompleted: 0,
    tasksFailed: 0,
    totalDeliveryTicks: 0,
    deliveryCount: 0,
    busyNpcCount: 0,
    idleNpcCount: 0,
    idleReasons: {},
    avgNearestResourceDist: 0,
    lastStepMs: 0,
  };
}

function soilForBiome(biome: BiomeKind): SoilType {
  if (biome === 'fertile_plains' || biome === 'river_valley') return 'loam';
  if (biome === 'wetlands') return 'clay';
  if (biome === 'arid_steppe') return 'sandy';
  if (biome === 'rocky_hills' || biome === 'mountains') return 'rocky';
  if (biome === 'dense_forest') return 'peat';
  return 'loam';
}

function cropForBiome(biome: BiomeKind, seed: number): CropKind {
  if (biome === 'fertile_plains' || biome === 'river_valley') return detRand(seed) > 0.35 ? 'wheat' : 'barley';
  if (biome === 'arid_steppe') return detRand(seed) > 0.4 ? 'barley' : 'oats';
  if (biome === 'wetlands' || biome === 'dense_forest') return 'roots';
  return (['wheat', 'barley', 'roots', 'oats'] as CropKind[])[Math.floor(detRand(seed) * 4) % 4];
}

function treeSpeciesForBiome(biome: BiomeKind, seed: number): TreeEntity['species'] {
  const r = detRand(seed);
  if (biome === 'mountains' || biome === 'rocky_hills') return 'pine';
  if (biome === 'dense_forest') return r > 0.45 ? 'pine' : 'oak';
  if (biome === 'river_valley' || biome === 'wetlands') return r > 0.5 ? 'birch' : 'ash';
  return r > 0.65 ? 'oak' : r > 0.3 ? 'birch' : 'pine';
}

function clampToSafeLand(pos: Vec2, activeHalf: number, seed: number): Vec2 {
  const lim = Math.max(120, activeHalf - 40);
  let x = Math.max(-lim, Math.min(lim, pos.x));
  let z = Math.max(-lim, Math.min(lim, pos.z));
  for (let i = 0; i < 6; i++) {
    const rDist = distanceToRiver(x, z);
    const h = terrainHeightAt(x, z);
    if (rDist >= riverHalfWidth(x) + 6 && h >= WATER_LEVEL + 0.3) break;
    const ang = detRand(seed + i * 19.7) * Math.PI * 2;
    x = Math.max(-lim, Math.min(lim, x + Math.cos(ang) * 18));
    z = Math.max(-lim, Math.min(lim, z + Math.sin(ang) * 18));
  }
  return { x: Number(x.toFixed(1)), z: Number(z.toFixed(1)) };
}

function distributionFactors(
  mode: ResourceDistributionMode,
  biome: BiomeKind,
  pos: Vec2,
  seed: number,
  diversity: number,
): { forestMult: number; stoneMult: number; farmMult: number } {
  const prof = BIOME_PROFILES[biome];
  if (mode === 'uniform') {
    return {
      forestMult: 0.72 + prof.timberDensity * 0.35,
      stoneMult: 0.68 + prof.stoneDensity * 0.35,
      farmMult: 0.72 + prof.soilFertility * 0.32,
    };
  }
  if (mode === 'specialized') {
    const sector = Math.atan2(pos.z, pos.x);
    const fBias = sector > -Math.PI * 0.5 && sector <= Math.PI * 0.5 ? 1.45 : 0.42;
    const sBias = pos.x < 0 ? 1.5 : 0.38;
    const aBias = pos.z < 0 ? 1.4 : 0.48;
    return {
      forestMult: Math.max(0.2, prof.timberDensity * fBias * Math.max(0.6, diversity)),
      stoneMult: Math.max(0.2, prof.stoneDensity * sBias * Math.max(0.6, diversity)),
      farmMult: Math.max(0.2, prof.soilFertility * aBias),
    };
  }
  if (mode === 'procedural') {
    const n1 = Math.sin(pos.x * 0.004 * diversity + seed * 0.013) * 0.5 + 0.5;
    const n2 = Math.cos(pos.z * 0.0038 * diversity - seed * 0.017) * 0.5 + 0.5;
    return {
      forestMult: Math.max(0.2, prof.timberDensity * (0.45 + n1 * 1.15)),
      stoneMult: Math.max(0.2, prof.stoneDensity * (0.45 + n2 * 1.15)),
      farmMult: Math.max(0.2, prof.soilFertility * (0.45 + ((n1 + n2) * 0.5) * 1.05)),
    };
  }
  // heterogeneous (default): natural biome contrast
  return {
    forestMult: Math.max(0.18, prof.timberDensity * (0.85 + 0.3 * diversity)),
    stoneMult: Math.max(0.18, prof.stoneDensity * (0.85 + 0.3 * diversity)),
    farmMult: Math.max(0.22, prof.soilFertility),
  };
}

function createFieldPlots(
  fieldId: string,
  hubId: string,
  center: Vec2,
  radius: number,
  plotCount: number,
  cropKind: CropKind,
  fertility: number,
  moisture: number,
  seed: number,
  initialReady: boolean,
  needsClearing: boolean,
): FieldPlot[] {
  const plots: FieldPlot[] = [];
  const cols = plotCount <= 4 ? 2 : 3;
  const rows = Math.ceil(plotCount / cols);
  const spacing = Math.max(4.5, (radius * 1.45) / Math.max(cols, rows));
  for (let i = 0; i < plotCount; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const ox = (c - (cols - 1) / 2) * spacing;
    const oz = (r - (rows - 1) / 2) * spacing;
    const pFert = clamp01(fertility + (detRand(seed + i * 7.3) - 0.5) * 0.14);
    const pMoist = clamp01(moisture + (detRand(seed + i * 11.1) - 0.5) * 0.12);
    const crop = CROP_CATALOG[cropKind];
    let state: FieldPlot['state'] = 'fallow';
    let growth = 0;
    let till = 0;
    let yieldReady = 0;
    if (!needsClearing) {
      if (initialReady && i === 0) {
        state = 'mature';
        growth = 1;
        till = 1;
        yieldReady = Number((crop.baseYield * Math.max(0.35, pFert) * Math.max(0.45, pMoist)).toFixed(2));
      } else if (i % 3 === 1) {
        state = 'growing';
        growth = Number((0.42 + detRand(seed + i * 5.9) * 0.45).toFixed(2));
        till = 1;
      } else if (i % 3 === 2) {
        state = 'sown';
        growth = 0.08;
        till = 1;
      } else {
        state = 'prepared';
        till = 0.9;
      }
    }
    plots.push({
      id: `${fieldId}-plot-${i}`,
      fieldId,
      hubId,
      index: i,
      pos: { x: Number((center.x + ox).toFixed(1)), z: Number((center.z + oz).toFixed(1)) },
      cropKind,
      state,
      growthProgress: growth,
      tillProgress: till,
      moisture: pMoist,
      fertility: pFert,
      weedLevel: Number((detRand(seed + i * 3.7) * 0.25).toFixed(2)),
      yieldReady,
      lastWorkedTick: 0,
      harvestedCount: 0,
    });
  }
  return plots;
}

function registerDiscovery(pe: PhysicalEconomyState, hubId: string, entityId: string): void {
  const list = pe.discoveredByHub[hubId] ?? (pe.discoveredByHub[hubId] = []);
  if (!list.includes(entityId)) list.push(entityId);
}

function seedStoragesForHub(pe: PhysicalEconomyState, hub: SettlementHub): void {
  if (!pe.agriStorages[hub.id]) {
    pe.agriStorages[hub.id] = {
      hubId: hub.id,
      grain: hub.stores.grain,
      food: hub.stores.grain,
      capacity: 180,
      totalDeposited: 0,
      totalConsumed: 0,
      lastDepositTick: 0,
    };
  }
  if (!pe.timberStorages[hub.id]) {
    pe.timberStorages[hub.id] = {
      hubId: hub.id,
      timber: hub.stores.timber,
      capacity: 180,
      totalDeposited: 0,
      totalConsumed: 0,
      lastDepositTick: 0,
    };
  }
  if (!pe.stoneStorages[hub.id]) {
    pe.stoneStorages[hub.id] = {
      hubId: hub.id,
      stone: hub.stores.stone,
      capacity: 180,
      totalDeposited: 0,
      totalConsumed: 0,
      lastDepositTick: 0,
    };
  }
}

export function syncStorageMirrors(state: WorldState): void {
  const pe = state.physicalEconomy;
  if (!pe) return;
  for (const hub of state.hubs) {
    seedStoragesForHub(pe, hub);
    pe.agriStorages[hub.id].grain = Number(hub.stores.grain.toFixed(2));
    pe.agriStorages[hub.id].food = Number(hub.stores.grain.toFixed(2));
    pe.timberStorages[hub.id].timber = Number(hub.stores.timber.toFixed(2));
    pe.stoneStorages[hub.id].stone = Number(hub.stores.stone.toFixed(2));
  }
}

function seedForestPatch(
  pe: PhysicalEconomyState,
  id: string,
  name: string,
  pos: Vec2,
  radius: number,
  biome: BiomeKind,
  treeCount: number,
  seed: number,
  ownerHubId?: string,
): ForestPatch {
  const count = Math.max(2, Math.min(20, Math.round(treeCount)));
  const treeIds: string[] = [];
  for (let i = 0; i < count; i++) {
    const ang = detRand(seed + i * 13.3) * Math.PI * 2;
    const rad = Math.sqrt(detRand(seed + i * 29.1)) * radius;
    const scale = Number((0.72 + detRand(seed + i * 17.7) * 0.68).toFixed(2));
    const maxWood = Number((5.0 * scale + detRand(seed + i * 3.1) * 2.5).toFixed(1));
    const treeId = `${id}-tree-${i}`;
    treeIds.push(treeId);
    pe.trees.push({
      id: treeId,
      patchId: id,
      pos: { x: Number((pos.x + Math.cos(ang) * rad).toFixed(1)), z: Number((pos.z + Math.sin(ang) * rad).toFixed(1)) },
      species: treeSpeciesForBiome(biome, seed + i * 5.7),
      scale,
      height: Number((5.6 * scale).toFixed(1)),
      rotation: Number((detRand(seed + i * 41.3) * Math.PI * 2).toFixed(2)),
      state: 'healthy',
      woodStock: maxWood,
      maxWoodStock: maxWood,
      chopProgress: 0,
      regrowthProgress: 0,
    });
  }
  const patch: ForestPatch = {
    id,
    name,
    pos,
    radius,
    biome,
    ownerHubId,
    density: clamp01(count / 14),
    treeIds,
    regrowRate: biome === 'dense_forest' || biome === 'river_valley' ? 0.0022 : 0.0012,
    initialTreeCount: count,
  };
  pe.forestPatches.push(patch);
  if (ownerHubId) registerDiscovery(pe, ownerHubId, id);
  return patch;
}

function seedStoneDeposit(
  pe: PhysicalEconomyState,
  id: string,
  name: string,
  pos: Vec2,
  radius: number,
  biome: BiomeKind,
  rockCount: number,
  seed: number,
  ownerHubId?: string,
  openQuarryForHub?: { hubId: string; tick: number },
): StoneDeposit {
  const count = Math.max(2, Math.min(16, Math.round(rockCount)));
  const rockIds: string[] = [];
  let initialTotal = 0;
  for (let i = 0; i < count; i++) {
    const ang = detRand(seed + i * 19.3) * Math.PI * 2;
    const rad = Math.sqrt(detRand(seed + i * 31.7)) * radius;
    const scale = Number((0.75 + detRand(seed + i * 11.9) * 0.85).toFixed(2));
    const maxStone = Number((7.0 * scale + detRand(seed + i * 4.3) * 4.0).toFixed(1));
    initialTotal += maxStone;
    const rockId = `${id}-rock-${i}`;
    rockIds.push(rockId);
    pe.rocks.push({
      id: rockId,
      depositId: id,
      pos: { x: Number((pos.x + Math.cos(ang) * rad).toFixed(1)), z: Number((pos.z + Math.sin(ang) * rad).toFixed(1)) },
      scale,
      rotation: Number((detRand(seed + i * 23.1) * Math.PI * 2).toFixed(2)),
      state: 'intact',
      stoneStock: maxStone,
      maxStoneStock: maxStone,
      mineProgress: 0,
    });
  }
  const deposit: StoneDeposit = {
    id,
    name,
    pos,
    radius,
    biome,
    ownerHubId,
    hardness: biome === 'mountains' ? 1.25 : biome === 'rocky_hills' ? 1.0 : 0.82,
    quality: biome === 'mountains' ? 1.2 : biome === 'rocky_hills' ? 1.05 : 0.86,
    rockIds,
    initialTotalStone: Number(initialTotal.toFixed(1)),
  };
  pe.stoneDeposits.push(deposit);
  if (ownerHubId) registerDiscovery(pe, ownerHubId, id);
  if (openQuarryForHub) {
    pe.quarries.push({
      id: `quarry-${id}`,
      depositId: id,
      hubId: openQuarryForHub.hubId,
      name: `Карьер: ${name}`,
      pos: { ...pos },
      status: 'active',
      extractionEfficiency: Number((0.85 * deposit.quality).toFixed(2)),
      totalExtracted: 0,
      openedTick: openQuarryForHub.tick,
    });
    pe.telemetry.quarriesOpened += 1;
  }
  return deposit;
}

/**
 * Create a complete physical economy anchored around EVERY settlement hub (including far settlements!)
 * AND scattered regional wild patches/deposits across `[-activeMapHalf, +activeMapHalf]`.
 */
export function seedPhysicalEconomy(state: WorldState, genConfig?: WorldGenConfig): PhysicalEconomyState {
  const params = resolveWorldGenParams(genConfig ?? state.genConfig);
  state.activeMapHalf = params.activeMapHalf;

  const pe: PhysicalEconomyState = {
    initialized: true,
    activeMapHalf: params.activeMapHalf,
    resourceRichness: params.resourceRichness,
    biomeDiversity: params.biomeDiversity,
    resourceDistribution: params.resourceDistribution,
    fields: [],
    farmTasks: [],
    harvestTasks: [],
    agriStorages: {},
    forestPatches: [],
    trees: [],
    treeTasks: [],
    timberStorages: {},
    stoneDeposits: [],
    rocks: [],
    quarries: [],
    stoneTasks: [],
    stoneStorages: {},
    transfers: [],
    discoveredByHub: {},
    telemetry: emptyTelemetry(),
    lastStepTick: state.tick,
  };

  // Seed per-hub physical ecology so far settlements have the EXACT same active ecosystem as center
  for (let hi = 0; hi < state.hubs.length; hi++) {
    const hub = state.hubs[hi];
    seedStoragesForHub(pe, hub);
    const hSeed = state.seed + hashString(hub.id) * 0.01 + hi * 97;
    const biomeInfo = classifyBiomeAt(hub.pos.x, hub.pos.z, state.seed);
    const dFactors = distributionFactors(
      params.resourceDistribution,
      biomeInfo.biome,
      hub.pos,
      state.seed,
      params.biomeDiversity,
    );
    const rich = params.resourceRichness;

    // 1. Agricultural fields near hub (respecting soil/biome — poor desert/mountain stays scarce!)
    const wantsFarming =
      hub.kind === 'hamlet' ||
      hub.kind === 'keep' ||
      hub.kind === 'rival-keep' ||
      (hub.productionRate.grain ?? 0) > 0.05;
    const arablePower = dFactors.farmMult * rich;
    if (wantsFarming && arablePower >= 0.16) {
      const fCount = hub.kind === 'hamlet' ? 2 : arablePower >= 0.62 ? 2 : 1;
      for (let fi = 0; fi < fCount; fi++) {
        const ang = detRand(hSeed + fi * 41.2) * Math.PI * 2;
        const dist = hub.radius + 14 + fi * 12;
        const fPos = clampToSafeLand(
          { x: hub.pos.x + Math.cos(ang) * dist, z: hub.pos.z + Math.sin(ang) * dist },
          params.activeMapHalf,
          hSeed + fi,
        );
        const fBiome = classifyBiomeAt(fPos.x, fPos.z, state.seed);
        const needsClearing = fBiome.biome === 'dense_forest' && fi > 0;
        const fieldId = `field-${hub.id}-${fi}`;
        const plotCount = arablePower >= 0.8 ? 6 : 4;
        const cropKind = cropForBiome(fBiome.biome, hSeed + fi * 19.3);
        const field: Field = {
          id: fieldId,
          hubId: hub.id,
          name: `${hub.name} — поле ${fi + 1}`,
          pos: fPos,
          radius: plotCount >= 6 ? 9.5 : 7.5,
          areaSqM: plotCount >= 6 ? 320 : 210,
          biome: fBiome.biome,
          soilType: soilForBiome(fBiome.biome),
          fertility: Number(clamp01(fBiome.fertility * Math.min(1.25, rich)).toFixed(2)),
          waterAccess: Number(fBiome.moisture.toFixed(2)),
          clearingProgress: needsClearing ? 0.15 : 1,
          requiresClearing: needsClearing,
          plots: createFieldPlots(
            fieldId,
            hub.id,
            fPos,
            plotCount >= 6 ? 9.5 : 7.5,
            plotCount,
            cropKind,
            fBiome.fertility,
            fBiome.moisture,
            hSeed + fi * 101,
            fi === 0,
            needsClearing,
          ),
          status: needsClearing ? 'clearing' : fBiome.fertility < 0.25 ? 'poor_soil' : 'active',
          createdTick: state.tick,
          totalHarvested: 0,
        };
        pe.fields.push(field);
        registerDiscovery(pe, hub.id, fieldId);
        pe.telemetry.fieldsCreated += 1;
      }
    }

    // 2. Forest patch near hub (sized by biome timber density × richness)
    const forestCount = Math.round(
      (hub.kind === 'timber-camp' ? 11 : 6) * Math.max(0.28, dFactors.forestMult) * Math.max(0.4, rich),
    );
    if (forestCount >= 2 || hub.kind === 'timber-camp') {
      const ang = detRand(hSeed + 123.4) * Math.PI * 2;
      const dist = hub.radius + 24 + detRand(hSeed + 55.1) * 20;
      const pPos = clampToSafeLand(
        { x: hub.pos.x + Math.cos(ang) * dist, z: hub.pos.z + Math.sin(ang) * dist },
        params.activeMapHalf,
        hSeed + 77,
      );
      seedForestPatch(
        pe,
        `forest-${hub.id}-0`,
        `Роща у «${hub.name}»`,
        pPos,
        14 + Math.min(10, forestCount),
        biomeInfo.biome,
        Math.max(hub.kind === 'timber-camp' ? 8 : 3, forestCount),
        hSeed + 311,
        hub.id,
      );
    }

    // 3. Stone deposit near hub (with an opened quarry for quarry/keep hubs)
    const rockCount = Math.round(
      (hub.kind === 'quarry' ? 10 : 4) * Math.max(0.25, dFactors.stoneMult) * Math.max(0.4, rich),
    );
    if (rockCount >= 2 || hub.kind === 'quarry') {
      const ang = detRand(hSeed + 233.7) * Math.PI * 2;
      const dist = hub.radius + 28 + detRand(hSeed + 88.2) * 22;
      const dPos = clampToSafeLand(
        { x: hub.pos.x + Math.cos(ang) * dist, z: hub.pos.z + Math.sin(ang) * dist },
        params.activeMapHalf,
        hSeed + 91,
      );
      const openNow = hub.kind === 'quarry' || hub.kind === 'keep' || hub.kind === 'rival-keep';
      seedStoneDeposit(
        pe,
        `deposit-${hub.id}-0`,
        `Залежь у «${hub.name}»`,
        dPos,
        10 + Math.min(8, rockCount),
        biomeInfo.biome,
        Math.max(hub.kind === 'quarry' ? 7 : 3, rockCount),
        hSeed + 503,
        hub.id,
        openNow ? { hubId: hub.id, tick: state.tick } : undefined,
      );
    }
  }

  // 4. Regional wild forest patches & stone deposits across the active map (so explorers & far expansion find real sites!)
  const areaScale = Math.max(0.6, Math.min(2.4, params.activeMapHalf / 1520));
  const wildForests = Math.round(16 * areaScale * Math.max(0.45, params.resourceRichness));
  const wildDeposits = Math.round(14 * areaScale * Math.max(0.45, params.resourceRichness));
  for (let i = 0; i < wildForests; i++) {
    const s = state.seed + 8111 + i * 71;
    const rawPos = {
      x: (detRand(s) - 0.5) * params.activeMapHalf * 1.72,
      z: (detRand(s + 17.3) - 0.5) * params.activeMapHalf * 1.72,
    };
    const pos = clampToSafeLand(rawPos, params.activeMapHalf, s);
    const bio = classifyBiomeAt(pos.x, pos.z, state.seed);
    const dFactors = distributionFactors(params.resourceDistribution, bio.biome, pos, state.seed, params.biomeDiversity);
    if (dFactors.forestMult < 0.25 && params.resourceRichness < 1.2) continue;
    const trees = Math.max(3, Math.round(7 * dFactors.forestMult * params.resourceRichness));
    seedForestPatch(pe, `forest-wild-${i}`, `Лесной массив ${i + 1}`, pos, 18 + trees, bio.biome, trees, s + 33);
  }
  for (let i = 0; i < wildDeposits; i++) {
    const s = state.seed + 9203 + i * 83;
    const rawPos = {
      x: (detRand(s) - 0.5) * params.activeMapHalf * 1.72,
      z: (detRand(s + 23.1) - 0.5) * params.activeMapHalf * 1.72,
    };
    const pos = clampToSafeLand(rawPos, params.activeMapHalf, s);
    const bio = classifyBiomeAt(pos.x, pos.z, state.seed);
    const dFactors = distributionFactors(params.resourceDistribution, bio.biome, pos, state.seed, params.biomeDiversity);
    if (dFactors.stoneMult < 0.24 && params.resourceRichness < 1.2) continue;
    const rocks = Math.max(2, Math.round(6 * dFactors.stoneMult * params.resourceRichness));
    seedStoneDeposit(pe, `deposit-wild-${i}`, `Каменный выход ${i + 1}`, pos, 12 + rocks, bio.biome, rocks, s + 41);
  }

  state.physicalEconomy = pe;
  return pe;
}

/**
 * Idempotent ensure + safe legacy save migration (zero double-counting of hub.stores!).
 */
export function ensurePhysicalEconomy(state: WorldState): PhysicalEconomyState {
  if (state.physicalEconomy && state.physicalEconomy.initialized) {
    // Keep mirrors synced in case hub.stores was modified externally (trade, raids, spending)
    for (const hub of state.hubs) {
      seedStoragesForHub(state.physicalEconomy, hub);
    }
    syncStorageMirrors(state);
    if (!state.activeMapHalf) state.activeMapHalf = state.physicalEconomy.activeMapHalf;
    return state.physicalEconomy;
  }
  return seedPhysicalEconomy(state, state.genConfig);
}

// ============================================================================
// 2. SPENDING & PHYSICAL ACTION OPERATIONS (single source of truth!)
// ============================================================================

export function spendPhysicalResource(
  state: WorldState,
  hub: SettlementHub,
  material: 'grain' | 'timber' | 'stone',
  amount: number,
): boolean {
  if (amount <= 0) return true;
  if (hub.stores[material] < amount) return false;
  hub.stores[material] = Math.max(0, Number((hub.stores[material] - amount).toFixed(2)));
  const pe = ensurePhysicalEconomy(state);
  seedStoragesForHub(pe, hub);
  if (material === 'grain') {
    pe.agriStorages[hub.id].totalConsumed += amount;
    pe.agriStorages[hub.id].grain = hub.stores.grain;
    pe.agriStorages[hub.id].food = hub.stores.grain;
  } else if (material === 'timber') {
    pe.timberStorages[hub.id].totalConsumed += amount;
    pe.timberStorages[hub.id].timber = hub.stores.timber;
  } else {
    pe.stoneStorages[hub.id].totalConsumed += amount;
    pe.stoneStorages[hub.id].stone = hub.stores.stone;
  }
  return true;
}

function createTransfer(
  state: WorldState,
  pe: PhysicalEconomyState,
  hub: SettlementHub,
  material: 'grain' | 'timber' | 'stone',
  amount: number,
  fromPos: Vec2,
  sourceEntityId: string,
  carrierNpcId?: string,
): ResourceTransferTask {
  const carrier = carrierNpcId ? state.subjects.find((s) => s.id === carrierNpcId && s.alive) : undefined;
  const waTyped = (state as unknown as { worldAutonomy?: { fieldInfections?: Record<string, { fieldId?: string; stage?: string }> } }).worldAutonomy;
  const contaminated =
    material === 'grain' &&
    Boolean(
      waTyped?.fieldInfections &&
        Object.values(waTyped.fieldInfections).some(
          (fi) => fi.fieldId && (sourceEntityId.includes(fi.fieldId) || fi.fieldId === sourceEntityId) && fi.stage && fi.stage !== 'cleansed',
        ),
    );

  // Respect real physical NpcInventory carrying capacity — overflow stays physically at the source!
  let carryAmount = Number(amount.toFixed(2));
  if (carrier) {
    const load = loadResourceIntoNpcInventory(state, carrier, material, carryAmount);
    carryAmount = load.loaded;
    if (load.overflow > 0.05) {
      ensureCargoOwnershipState(state).telemetry.cargoOverflowOnField += 1;
      dropCargoToWorld(state, {
        material,
        amount: load.overflow,
        pos: { ...fromPos },
        ownerId: carrier.id,
        ownerHubId: hub.id,
        ownerFactionId: hub.factionId,
        contaminated,
        reason: `превышена грузоподъёмность ${carrier.name} (оставлено на месте сбора)`,
      });
    }
  }

  const lot = registerResourceLot(state, {
    material,
    amount: carryAmount,
    state: carrier ? 'carried_by_npc' : 'in_cart',
    originKind: material === 'grain' ? 'field' : material === 'timber' ? 'forest' : 'quarry',
    originEntityId: sourceEntityId,
    pos: { ...fromPos },
    ownerId: carrier?.id,
    ownerHubId: hub.id,
    ownerFactionId: hub.factionId,
    currentCarrierId: carrier?.id,
    claimStatus: hub.id ? 'public_settlement' : 'personal',
    contaminated,
    reason: carrier
      ? `сбор и погрузка в инвентарь (${carrier.name})`
      : `погрузка в транспорт (${sourceEntityId})`,
  });

  const tr: ResourceTransferTask = {
    id: `xfer-${state.nextId++}`,
    hubId: hub.id,
    material,
    amount: carryAmount,
    fromPos: { ...fromPos },
    toPos: { ...hub.pos },
    carrierNpcId,
    lotId: lot.id,
    sourceEntityId,
    currentPos: { ...fromPos },
    speed: material === 'stone' ? 3.1 : material === 'timber' ? 3.6 : 4.2,
    progress: 0,
    status: carryAmount > 0 ? 'in_transit' : 'lost',
    createdTick: state.tick,
    travelTicks: 0,
  };
  pe.transfers.push(tr);
  return tr;
}

export function discoverNearestResourceForHub(
  state: WorldState,
  hub: SettlementHub,
  kind: 'forest' | 'stone' | 'field_site',
  searchRadius = 260,
): { found: boolean; entityId?: string; pos?: Vec2; note: string } {
  const pe = ensurePhysicalEconomy(state);
  const known = new Set(pe.discoveredByHub[hub.id] ?? []);

  if (kind === 'forest') {
    const candidate = pe.forestPatches
      .filter((p) => !known.has(p.id) && dist2(hub.pos, p.pos) <= searchRadius)
      .sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos))[0];
    if (candidate) {
      registerDiscovery(pe, hub.id, candidate.id);
      return { found: true, entityId: candidate.id, pos: candidate.pos, note: `Обнаружен лесной массив «${candidate.name}»` };
    }
    return { found: false, note: 'В радиусе разведки новых лесов не найдено' };
  }

  if (kind === 'stone') {
    const candidate = pe.stoneDeposits
      .filter((d) => !known.has(d.id) && dist2(hub.pos, d.pos) <= searchRadius)
      .sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos))[0];
    if (candidate) {
      registerDiscovery(pe, hub.id, candidate.id);
      return { found: true, entityId: candidate.id, pos: candidate.pos, note: `Обнаружена каменная залежь «${candidate.name}»` };
    }
    return { found: false, note: 'В радиусе разведки новых камней не найдено' };
  }

  const bio = classifyBiomeAt(hub.pos.x, hub.pos.z, state.seed);
  if (bio.fertility < 0.18) {
    return { found: false, note: 'Почва вокруг поселения слишком бедна для пашни' };
  }
  const ang = detRand(state.seed + state.tick + hashString(hub.id)) * Math.PI * 2;
  const site = clampToSafeLand(
    { x: hub.pos.x + Math.cos(ang) * (hub.radius + 20), z: hub.pos.z + Math.sin(ang) * (hub.radius + 20) },
    pe.activeMapHalf,
    state.tick,
  );
  return { found: true, pos: site, note: 'Найден пригодный участок для нового поля' };
}

export function createFieldForHub(
  state: WorldState,
  hub: SettlementHub,
  customPos?: Vec2,
): { ok: boolean; field?: Field; reason: string } {
  const pe = ensurePhysicalEconomy(state);
  const pos = customPos
    ? clampToSafeLand(customPos, pe.activeMapHalf, state.tick + 17)
    : clampToSafeLand(
        {
          x: hub.pos.x + Math.cos(detRand(state.seed + pe.fields.length * 19.7) * Math.PI * 2) * (hub.radius + 22),
          z: hub.pos.z + Math.sin(detRand(state.seed + pe.fields.length * 23.1) * Math.PI * 2) * (hub.radius + 22),
        },
        pe.activeMapHalf,
        state.tick,
      );
  const bio = classifyBiomeAt(pos.x, pos.z, state.seed);
  if (bio.fertility < 0.16) {
    return { ok: false, reason: 'Почва непригодна для земледелия (низкое плодородие)' };
  }
  const needsClearing = bio.biome === 'dense_forest' || bio.biome === 'wetlands';
  const fieldId = `field-${hub.id}-${state.nextId++}`;
  const cropKind = cropForBiome(bio.biome, state.seed + pe.fields.length * 13);
  const field: Field = {
    id: fieldId,
    hubId: hub.id,
    name: `${hub.name} — поле ${pe.fields.filter((f) => f.hubId === hub.id).length + 1}`,
    pos,
    radius: 8,
    areaSqM: 220,
    biome: bio.biome,
    soilType: soilForBiome(bio.biome),
    fertility: Number(bio.fertility.toFixed(2)),
    waterAccess: Number(bio.moisture.toFixed(2)),
    clearingProgress: needsClearing ? 0 : 1,
    requiresClearing: needsClearing,
    plots: createFieldPlots(fieldId, hub.id, pos, 8, 4, cropKind, bio.fertility, bio.moisture, state.seed + state.nextId, false, needsClearing),
    status: needsClearing ? 'clearing' : 'active',
    createdTick: state.tick,
    totalHarvested: 0,
  };
  pe.fields.push(field);
  registerDiscovery(pe, hub.id, fieldId);
  pe.telemetry.fieldsCreated += 1;
  return { ok: true, field, reason: needsClearing ? 'Поле размечено, требуется расчистка' : 'Новое поле заложено' };
}

export function clearLandForField(state: WorldState, field: Field, amount = 0.35): { cleared: boolean; timberYield: number } {
  if (!field.requiresClearing || field.clearingProgress >= 1) return { cleared: true, timberYield: 0 };
  const pe = ensurePhysicalEconomy(state);
  field.clearingProgress = clamp01(field.clearingProgress + amount);
  let timberYield = 0;
  // Clearing only yields timber if a real standing tree exists nearby!
  const nearbyTree = pe.trees.find(
    (t) => t.state !== 'felled' && t.woodStock > 0.5 && dist2(t.pos, field.pos) <= 95,
  );
  if (nearbyTree) {
    timberYield = Math.min(nearbyTree.woodStock, 1.8);
    nearbyTree.woodStock = Number((nearbyTree.woodStock - timberYield).toFixed(2));
    nearbyTree.chopProgress = clamp01(1 - nearbyTree.woodStock / Math.max(1, nearbyTree.maxWoodStock));
    nearbyTree.state = nearbyTree.woodStock <= 0.1 ? 'felled' : 'partially_felled';
    if (nearbyTree.state === 'felled') {
      nearbyTree.felledTick = state.tick;
      pe.telemetry.treesFelled += 1;
    }
    pe.telemetry.timberExtracted += timberYield;
    const hub = state.hubs.find((h) => h.id === field.hubId);
    if (hub && timberYield > 0) {
      const worker = state.subjects.find((s) => s.alive && s.homeHubId === hub.id && dist2(s.pos, nearbyTree.pos) <= 95);
      if (worker) {
        createTransfer(state, pe, hub, 'timber', timberYield, nearbyTree.pos, nearbyTree.id, worker.id);
      } else {
        dropCargoToWorld(state, {
          material: 'timber',
          amount: timberYield,
          pos: { ...nearbyTree.pos },
          ownerHubId: hub.id,
          ownerFactionId: hub.factionId,
          reason: 'бревно после расчистки поля — ожидает носильщика',
        });
      }
    }
  }
  if (field.clearingProgress >= 1) {
    field.requiresClearing = false;
    field.status = 'active';
    pe.telemetry.fieldsCleared += 1;
  }
  return { cleared: field.clearingProgress >= 1, timberYield };
}

function getKnownTrees(pe: PhysicalEconomyState, hub: SettlementHub): TreeEntity[] {
  const known = new Set(pe.discoveredByHub[hub.id] ?? []);
  const ownedOrKnown = pe.trees.filter(
    (t) =>
      t.state !== 'felled' &&
      t.state !== 'regrowing' &&
      t.woodStock > 0.2 &&
      (known.has(t.patchId) || dist2(hub.pos, t.pos) <= 130),
  );
  return ownedOrKnown.sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos));
}

function getKnownRocks(pe: PhysicalEconomyState, hub: SettlementHub): RockEntity[] {
  const known = new Set(pe.discoveredByHub[hub.id] ?? []);
  return pe.rocks
    .filter(
      (r) =>
        r.state !== 'depleted' &&
        r.stoneStock > 0.2 &&
        (known.has(r.depositId) || dist2(hub.pos, r.pos) <= 140),
    )
    .sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos));
}

/**
 * Create a concrete physical task for an NPC (replacing magic waypoint resource additions!).
 * Returns `true` if a real physical task was created/assigned, `false` if no valid physical source exists.
 */
export function createPhysicalTaskForNpc(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
  intent: 'forage' | 'fell-timber' | 'quarry-stone' | 'clear-land' | 'till' | 'sow' | 'tend' | 'expand' | 'open-quarry' | 'reforest' | 'dress-stone',
): { created: boolean; taskId?: string; reason: string } {
  const pe = ensurePhysicalEconomy(state);
  const npcBusy =
    pe.farmTasks.some((t) => t.assignedNpcId === npc.id && (t.status === 'pending' || t.status === 'in_progress')) ||
    pe.harvestTasks.some((t) => t.assignedNpcId === npc.id && (t.status === 'pending' || t.status === 'in_progress')) ||
    pe.treeTasks.some((t) => t.assignedNpcId === npc.id && (t.status === 'pending' || t.status === 'in_progress')) ||
    pe.stoneTasks.some((t) => t.assignedNpcId === npc.id && (t.status === 'pending' || t.status === 'in_progress'));

  if (npcBusy) return { created: false, reason: 'NPC уже занят физической задачей' };

  const hubFields = pe.fields.filter((f) => f.hubId === hub.id);

  if (intent === 'forage' || intent === 'till' || intent === 'sow' || intent === 'tend' || intent === 'clear-land' || intent === 'expand') {
    // 1. Check mature plots ready to harvest
    if (intent === 'forage') {
      for (const field of hubFields) {
        if (field.status !== 'active') continue;
        const mature = field.plots.find((p) => p.state === 'mature' && p.yieldReady > 0.1 && !pe.harvestTasks.some((ht) => ht.plotId === p.id && ht.status !== 'completed' && ht.status !== 'failed'));
        if (mature) {
          const ht: HarvestTask = {
            id: `htask-${state.nextId++}`,
            hubId: hub.id,
            fieldId: field.id,
            plotId: mature.id,
            targetPos: { ...mature.pos },
            assignedNpcId: npc.id,
            progress: 0,
            workRequired: 4.5,
            expectedYield: mature.yieldReady,
            harvestedAmount: 0,
            status: 'in_progress',
            createdTick: state.tick,
            startedTick: state.tick,
          };
          pe.harvestTasks.push(ht);
          pe.telemetry.tasksCreated += 1;
          return { created: true, taskId: ht.id, reason: `Сбор урожая на поле «${field.name}»` };
        }
      }
    }

    // 2. Clear land if field requires clearing
    const clearingField = hubFields.find((f) => f.requiresClearing && f.clearingProgress < 1);
    if (clearingField && (intent === 'clear-land' || intent === 'forage')) {
      const ft: FarmWorkTask = {
        id: `ftask-${state.nextId++}`,
        kind: 'clear_land',
        hubId: hub.id,
        fieldId: clearingField.id,
        targetPos: { ...clearingField.pos },
        assignedNpcId: npc.id,
        progress: 0,
        workRequired: 7.5,
        status: 'in_progress',
        createdTick: state.tick,
        startedTick: state.tick,
      };
      pe.farmTasks.push(ft);
      pe.telemetry.tasksCreated += 1;
      return { created: true, taskId: ft.id, reason: `Расчистка земли под «${clearingField.name}»` };
    }

    // 3. Work plots in physical sequence: harvested/fallow -> prepared -> sown -> tended
    if (intent === 'expand') {
      const res = createFieldForHub(state, hub);
      if (res.ok && res.field) {
        return { created: true, taskId: res.field.id, reason: res.reason };
      }
      return { created: false, reason: res.reason };
    }

    for (const field of hubFields) {
      if (field.status !== 'active' && field.status !== 'poor_soil') continue;
      let targetPlot: FieldPlot | undefined;
      let kind: FarmWorkTaskKind = 'tend_crop';
      if (intent === 'till') {
        targetPlot = field.plots.find((p) => p.state === 'fallow' || p.state === 'harvested');
        kind = 'till_soil';
      } else if (intent === 'sow') {
        targetPlot = field.plots.find((p) => p.state === 'prepared');
        kind = 'sow_crop';
      } else if (intent === 'tend') {
        targetPlot = field.plots.find((p) => p.state === 'sown' || p.state === 'growing');
        kind = 'tend_crop';
      } else {
        targetPlot = field.plots.find((p) => p.state === 'fallow' || p.state === 'harvested');
        if (targetPlot) kind = 'till_soil';
        else {
          targetPlot = field.plots.find((p) => p.state === 'prepared');
          if (targetPlot) kind = 'sow_crop';
          else {
            targetPlot = field.plots.find((p) => p.state === 'sown' || p.state === 'growing');
            kind = 'tend_crop';
          }
        }
      }
      if (targetPlot) {
        const ft: FarmWorkTask = {
          id: `ftask-${state.nextId++}`,
          kind,
          hubId: hub.id,
          fieldId: field.id,
          plotId: targetPlot.id,
          targetPos: { ...targetPlot.pos },
          assignedNpcId: npc.id,
          progress: 0,
          workRequired: kind === 'till_soil' ? 5.5 : kind === 'sow_crop' ? 4.0 : 3.5,
          status: 'in_progress',
          createdTick: state.tick,
          startedTick: state.tick,
        };
        pe.farmTasks.push(ft);
        pe.telemetry.tasksCreated += 1;
        return { created: true, taskId: ft.id, reason: `Полевая работа (${kind}) в «${field.name}»` };
      }
    }
    return { created: false, reason: 'Нет доступных участков поля для работы' };
  }

  if (intent === 'fell-timber' || intent === 'reforest') {
    if (intent === 'reforest') {
      const felledTree = pe.trees.find((t) => t.state === 'felled' && dist2(hub.pos, t.pos) <= 180);
      if (felledTree) {
        const tt: TreeHarvestTask = {
          id: `ttask-${state.nextId++}`,
          kind: 'reforest',
          hubId: hub.id,
          patchId: felledTree.patchId,
          treeId: felledTree.id,
          targetPos: { ...felledTree.pos },
          assignedNpcId: npc.id,
          progress: 0,
          workRequired: 5.0,
          extractedWood: 0,
          status: 'in_progress',
          createdTick: state.tick,
          startedTick: state.tick,
        };
        pe.treeTasks.push(tt);
        pe.telemetry.tasksCreated += 1;
        return { created: true, taskId: tt.id, reason: 'Высадка саженца на вырубке' };
      }
      return { created: false, reason: 'Нет вырубленных участков для лесовосстановления' };
    }
    const tree = getKnownTrees(pe, hub).find((t) => !t.reservedByNpcId || t.reservedByNpcId === npc.id);
    if (!tree) {
      // Attempt local scouting instead of conjuring wood out of thin air
      discoverNearestResourceForHub(state, hub, 'forest', 300);
      return { created: false, reason: 'Поблизости нет доступных деревьев' };
    }
    tree.reservedByNpcId = npc.id;
    const tt: TreeHarvestTask = {
      id: `ttask-${state.nextId++}`,
      kind: 'fell_tree',
      hubId: hub.id,
      patchId: tree.patchId,
      treeId: tree.id,
      targetPos: { ...tree.pos },
      assignedNpcId: npc.id,
      progress: 0,
      workRequired: 6.0,
      extractedWood: 0,
      status: 'in_progress',
      createdTick: state.tick,
      startedTick: state.tick,
    };
    pe.treeTasks.push(tt);
    pe.telemetry.tasksCreated += 1;
    return { created: true, taskId: tt.id, reason: `Валка дерева (${tree.species})` };
  }

  // Stone intents
  if (intent === 'open-quarry') {
    const known = new Set(pe.discoveredByHub[hub.id] ?? []);
    const dep = pe.stoneDeposits.find(
      (d) =>
        (known.has(d.id) || dist2(hub.pos, d.pos) <= 220) &&
        !pe.quarries.some((q) => q.depositId === d.id && q.status !== 'abandoned'),
    );
    if (!dep) return { created: false, reason: 'Нет открытой залежи для нового карьера' };
    const q: Quarry = {
      id: `quarry-${dep.id}-${state.nextId++}`,
      depositId: dep.id,
      hubId: hub.id,
      name: `Карьер: ${dep.name}`,
      pos: { ...dep.pos },
      status: 'opening',
      extractionEfficiency: Number((0.8 * dep.quality).toFixed(2)),
      totalExtracted: 0,
      openedTick: state.tick,
    };
    pe.quarries.push(q);
    const st: StoneHarvestTask = {
      id: `stask-${state.nextId++}`,
      kind: 'open_quarry',
      hubId: hub.id,
      depositId: dep.id,
      quarryId: q.id,
      targetPos: { ...dep.pos },
      assignedNpcId: npc.id,
      progress: 0,
      workRequired: 8.0,
      extractedStone: 0,
      status: 'in_progress',
      createdTick: state.tick,
      startedTick: state.tick,
    };
    pe.stoneTasks.push(st);
    pe.telemetry.tasksCreated += 1;
    return { created: true, taskId: st.id, reason: `Закладка карьера на «${dep.name}»` };
  }

  const rock = getKnownRocks(pe, hub).find((r) => !r.reservedByNpcId || r.reservedByNpcId === npc.id);
  if (!rock) {
    discoverNearestResourceForHub(state, hub, 'stone', 320);
    return { created: false, reason: 'Поблизости нет неистощённых камней' };
  }
  const quarry = pe.quarries.find((q) => q.depositId === rock.depositId && q.status === 'active');
  rock.reservedByNpcId = npc.id;
  const st: StoneHarvestTask = {
    id: `stask-${state.nextId++}`,
    kind: intent === 'dress-stone' ? 'dress_stone' : 'extract_stone',
    hubId: hub.id,
    depositId: rock.depositId,
    quarryId: quarry?.id,
    rockId: rock.id,
    targetPos: { ...rock.pos },
    assignedNpcId: npc.id,
    progress: 0,
    workRequired: 6.5,
    extractedStone: 0,
    status: 'in_progress',
    createdTick: state.tick,
    startedTick: state.tick,
  };
  pe.stoneTasks.push(st);
  pe.telemetry.tasksCreated += 1;
  return { created: true, taskId: st.id, reason: `Добыча камня на «${rock.id}»` };
}

/**
 * Advance one active physical task assigned to an NPC (used by work-help / combo cards — NO magic grain!).
 */
export function boostNpcActivePhysicalTask(state: WorldState, npc: Subject, hub: SettlementHub, boostProgress = 0.25): boolean {
  const pe = ensurePhysicalEconomy(state);
  const ht = pe.harvestTasks.find((t) => t.hubId === hub.id && t.status === 'in_progress');
  if (ht) {
    ht.progress = Math.min(1, ht.progress + boostProgress);
    return true;
  }
  const ft = pe.farmTasks.find((t) => t.hubId === hub.id && t.status === 'in_progress');
  if (ft) {
    ft.progress = Math.min(1, ft.progress + boostProgress);
    return true;
  }
  const tt = pe.treeTasks.find((t) => t.hubId === hub.id && t.status === 'in_progress');
  if (tt) {
    tt.progress = Math.min(1, tt.progress + boostProgress);
    return true;
  }
  const st = pe.stoneTasks.find((t) => t.hubId === hub.id && t.status === 'in_progress');
  if (st) {
    st.progress = Math.min(1, st.progress + boostProgress);
    return true;
  }
  return createPhysicalTaskForNpc(state, npc, hub, 'forage').created;
}

/**
 * Boost real physical crop growth during bumper-harvest weather events (instead of conjuring +18 free grain!).
 */
export function boostFieldsFromBumperWeather(state: WorldState, hubId: string): number {
  const pe = ensurePhysicalEconomy(state);
  let boostedPlots = 0;
  for (const field of pe.fields) {
    if (field.hubId !== hubId || field.status !== 'active') continue;
    for (const plot of field.plots) {
      if (plot.state === 'sown' || plot.state === 'growing') {
        plot.moisture = clamp01(plot.moisture + 0.18);
        plot.growthProgress = clamp01(plot.growthProgress + 0.28);
        boostedPlots++;
        if (plot.growthProgress >= 1) {
          const crop = CROP_CATALOG[plot.cropKind];
          plot.state = 'mature';
          plot.yieldReady = Number((crop.baseYield * Math.max(0.35, plot.fertility) * Math.max(0.55, plot.moisture)).toFixed(2));
          pe.telemetry.grainProduced += plot.yieldReady;
        } else {
          plot.state = 'growing';
        }
      }
    }
  }
  return boostedPlots;
}

// ============================================================================
// 3. MAIN PHYSICAL ECONOMY TICK (conserved growth, labor, depletion & delivery)
// ============================================================================

export function stepPhysicalEconomy(state: WorldState, dt: number): void {
  if (!isPhysicalEconomyEnabled(state)) return;
  const pe = ensurePhysicalEconomy(state);
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const seasonMult =
    state.season === 'summer' ? 1.25 : state.season === 'spring' ? 1.08 : state.season === 'autumn' ? 0.92 : 0.28;
  const rainBoost = state.weather === 'rain' ? 0.015 : state.weather === 'heavy-fog' ? 0.006 : -0.002;
  const hubById = new Map(state.hubs.map((h) => [h.id, h]));
  const subjById = new Map(state.subjects.filter((s) => s.alive).map((s) => [s.id, s]));

  // 1. Real crop growth across ALL fields (including far settlements!)
  for (const field of pe.fields) {
    if (field.status !== 'active' && field.status !== 'poor_soil') continue;
    for (const plot of field.plots) {
      plot.moisture = clamp01(plot.moisture + (rainBoost + (field.waterAccess - 0.4) * 0.004) * dt);
      if (plot.state === 'sown' || plot.state === 'growing') {
        const crop = CROP_CATALOG[plot.cropKind];
        const envFactor =
          seasonMult *
          Math.max(0.2, plot.fertility / crop.fertilityDemand) *
          Math.max(0.25, plot.moisture / crop.waterDemand) *
          Math.max(0.45, 1 - plot.weedLevel * 0.45);
        const delta = (dt * 1.15 * envFactor) / Math.max(40, crop.growthTicksRequired * 0.35);
        plot.growthProgress = Math.min(1, plot.growthProgress + delta);
        plot.weedLevel = clamp01(plot.weedLevel + 0.0012 * dt);
        if (plot.growthProgress >= 0.16 && plot.state === 'sown') {
          plot.state = 'growing';
        }
        if (plot.growthProgress >= 1) {
          plot.state = 'mature';
          const rawYield = crop.baseYield * Math.max(0.3, plot.fertility) * Math.max(0.35, plot.moisture) * (1 - plot.weedLevel * 0.25);
          plot.yieldReady = Number(Math.max(0.8, rawYield).toFixed(2));
          pe.telemetry.grainProduced += plot.yieldReady;
        }
      }
    }
  }

  const isNpcInterruptedFromLabor = (npc: Subject): boolean => {
    if (!npc.alive) return true;
    if (npc.detainedUntilTick && npc.detainedUntilTick > state.tick) return true;
    if (npc.escortedByGuardId) return true;
    if (isFleeingIntent(npc.rzx?.sharedIntent) || isHostileIntent(npc.rzx?.sharedIntent)) return true;
    if ((npc.rzx?.limbic?.threat ?? 0) > 0.78) return true;
    return false;
  };

  const stepNpcToward = (npc: Subject, target: Vec2, distNow: number, speedMult = 1.1): void => {
    const spd = Math.max(4, npc.speed || 6) * dt * speedMult;
    const step = Math.min(distNow, spd);
    const nx = (target.x - npc.pos.x) / Math.max(0.001, distNow);
    const nz = (target.z - npc.pos.z) / Math.max(0.001, distNow);
    npc.pos.x += nx * step;
    npc.pos.z += nz * step;
    npc.vel.x = nx * (spd / Math.max(0.05, dt));
    npc.vel.z = nz * (spd / Math.max(0.05, dt));
    npc.heading = Math.atan2(nx, nz);
    npc.gaitPhase += step * 2.8;
  };

  // 2. Progress FarmWorkTasks (requires living assigned NPC!)
  for (const task of pe.farmTasks) {
    if (task.status !== 'in_progress' && task.status !== 'pending') continue;
    const npc = task.assignedNpcId ? subjById.get(task.assignedNpcId) : undefined;
    if (!npc) {
      task.status = 'failed';
      pe.telemetry.tasksFailed += 1;
      continue;
    }
    const field = pe.fields.find((f) => f.id === task.fieldId);
    if (!field) {
      task.status = 'failed';
      pe.telemetry.tasksFailed += 1;
      continue;
    }
    if (isNpcInterruptedFromLabor(npc)) continue;
    // Enforce real physical presence at the field (walk there if not yet arrived — NO remote farming!)
    const workPos = task.plotId ? field.plots.find((p) => p.id === task.plotId)?.pos ?? field.pos : field.pos;
    const dWork = dist2(npc.pos, workPos);
    if (dWork > 24) {
      stepNpcToward(npc, workPos, dWork, 1.1);
      updateActiveExecutionTarget(npc, { ...workPos }, field.id);
      continue;
    }
    task.progress = Math.min(1, task.progress + dt / Math.max(1, task.workRequired));
    if (task.progress >= 1) {
      task.status = 'completed';
      task.completedTick = state.tick;
      pe.telemetry.tasksCompleted += 1;
      if (task.kind === 'clear_land') {
        clearLandForField(state, field, 0.55);
      } else if (task.plotId) {
        const plot = field.plots.find((p) => p.id === task.plotId);
        if (plot) {
          plot.lastWorkedTick = state.tick;
          if (task.kind === 'till_soil') {
            plot.tillProgress = 1;
            plot.state = 'prepared';
            plot.weedLevel = Math.max(0, plot.weedLevel - 0.5);
          } else if (task.kind === 'sow_crop') {
            plot.state = 'sown';
            plot.growthProgress = 0.05;
            pe.telemetry.plotsSown += 1;
          } else if (task.kind === 'tend_crop') {
            plot.weedLevel = Math.max(0, plot.weedLevel - 0.6);
            plot.moisture = clamp01(plot.moisture + 0.16);
            if (plot.state === 'growing') plot.growthProgress = Math.min(0.98, plot.growthProgress + 0.12);
          }
        }
      }
    }
  }

  // 3. Progress HarvestTasks -> spawn physical grain transfer (ZERO direct store addition!)
  for (const task of pe.harvestTasks) {
    if (task.status !== 'in_progress') continue;
    const npc = task.assignedNpcId ? subjById.get(task.assignedNpcId) : undefined;
    const hub = hubById.get(task.hubId);
    const field = pe.fields.find((f) => f.id === task.fieldId);
    const plot = field?.plots.find((p) => p.id === task.plotId);
    if (!npc || !hub || !field || !plot) {
      task.status = 'failed';
      pe.telemetry.tasksFailed += 1;
      continue;
    }
    if (isNpcInterruptedFromLabor(npc)) continue;
    // Enforce real physical presence at the plot (NO remote harvesting!)
    const dHarvest = dist2(npc.pos, plot.pos);
    if (dHarvest > 24) {
      stepNpcToward(npc, plot.pos, dHarvest, 1.1);
      updateActiveExecutionTarget(npc, { ...plot.pos }, plot.id);
      continue;
    }
    task.progress = Math.min(1, task.progress + dt / Math.max(1, task.workRequired));
    if (task.progress >= 1) {
      const amount = Number(plot.yieldReady.toFixed(2));
      plot.yieldReady = 0;
      plot.growthProgress = 0;
      plot.tillProgress = 0.15;
      plot.fertility = clamp01(plot.fertility - 0.03);
      plot.state = 'harvested';
      plot.harvestedCount += 1;
      plot.lastWorkedTick = state.tick;
      field.totalHarvested = Number((field.totalHarvested + amount).toFixed(2));
      task.harvestedAmount = amount;
      task.status = 'completed';
      task.completedTick = state.tick;
      pe.telemetry.plotsHarvested += 1;
      pe.telemetry.grainHarvested += amount;
      pe.telemetry.tasksCompleted += 1;
      if (amount > 0) {
        createTransfer(state, pe, hub, 'grain', amount, plot.pos, plot.id, npc.id);
      }
    }
  }

  // 4. Progress TreeHarvestTasks (fell / reforest) -> real TreeEntity depletion & transfer
  for (const task of pe.treeTasks) {
    if (task.status !== 'in_progress') continue;
    const npc = task.assignedNpcId ? subjById.get(task.assignedNpcId) : undefined;
    const hub = hubById.get(task.hubId);
    const tree = pe.trees.find((t) => t.id === task.treeId);
    if (!npc || !hub || !tree) {
      if (tree) tree.reservedByNpcId = undefined;
      task.status = 'failed';
      pe.telemetry.tasksFailed += 1;
      continue;
    }
    if (isNpcInterruptedFromLabor(npc)) continue;
    const dTree = dist2(npc.pos, tree.pos);
    if (dTree > 24) {
      stepNpcToward(npc, tree.pos, dTree, 1.1);
      updateActiveExecutionTarget(npc, { ...tree.pos }, tree.id);
      continue;
    }
    task.progress = Math.min(1, task.progress + dt / Math.max(1, task.workRequired));
    if (task.kind === 'fell_tree') {
      tree.chopProgress = clamp01(task.progress);
      if (tree.chopProgress > 0.25 && tree.state === 'healthy') tree.state = 'damaged';
      if (tree.chopProgress > 0.6 && tree.state === 'damaged') tree.state = 'partially_felled';
    }
    if (task.progress >= 1) {
      tree.reservedByNpcId = undefined;
      task.status = 'completed';
      task.completedTick = state.tick;
      pe.telemetry.tasksCompleted += 1;
      if (task.kind === 'reforest') {
        tree.state = 'regrowing';
        tree.regrowthProgress = 0.08;
      } else {
        const toolBonus = hub.stores.tools >= 2 ? 1.0 : 0.72;
        const cutAmount = Number(Math.min(tree.woodStock, Math.max(1.8, 3.2 * toolBonus)).toFixed(2));
        tree.woodStock = Number((tree.woodStock - cutAmount).toFixed(2));
        task.extractedWood = cutAmount;
        if (tree.woodStock <= 0.15) {
          tree.woodStock = 0;
          tree.state = 'felled';
          tree.felledTick = state.tick;
          pe.telemetry.treesFelled += 1;
        } else {
          tree.state = 'partially_felled';
        }
        pe.telemetry.timberExtracted += cutAmount;
        if (cutAmount > 0) {
          createTransfer(state, pe, hub, 'timber', cutAmount, tree.pos, tree.id, npc.id);
        }
      }
    }
  }

  // Slow natural regrowth of sapling trees
  for (const tree of pe.trees) {
    if (tree.state === 'regrowing') {
      const patch = pe.forestPatches.find((p) => p.id === tree.patchId);
      tree.regrowthProgress = clamp01(tree.regrowthProgress + (patch?.regrowRate ?? 0.0016) * dt * seasonMult * 8);
      if (tree.regrowthProgress >= 1) {
        tree.state = 'healthy';
        tree.woodStock = tree.maxWoodStock;
        tree.chopProgress = 0;
        pe.telemetry.treesRegrown += 1;
      }
    }
  }

  // 5. Progress StoneHarvestTasks -> real RockEntity & Quarry depletion + transfer
  for (const task of pe.stoneTasks) {
    if (task.status !== 'in_progress') continue;
    const npc = task.assignedNpcId ? subjById.get(task.assignedNpcId) : undefined;
    const hub = hubById.get(task.hubId);
    if (!npc || !hub) {
      task.status = 'failed';
      pe.telemetry.tasksFailed += 1;
      continue;
    }
    if (isNpcInterruptedFromLabor(npc)) continue;
    const targetRock = task.rockId ? pe.rocks.find((r) => r.id === task.rockId) : undefined;
    const stoneTarget = targetRock?.pos ?? task.targetPos;
    if (stoneTarget) {
      const dStone = dist2(npc.pos, stoneTarget);
      if (dStone > 24) {
        stepNpcToward(npc, stoneTarget, dStone, 1.1);
        updateActiveExecutionTarget(npc, { ...stoneTarget }, task.rockId ?? task.quarryId);
        continue;
      }
    }
    task.progress = Math.min(1, task.progress + dt / Math.max(1, task.workRequired));
    if (task.kind === 'open_quarry') {
      if (task.progress >= 1) {
        const quarry = pe.quarries.find((q) => q.id === task.quarryId);
        if (quarry) {
          quarry.status = 'active';
          pe.telemetry.quarriesOpened += 1;
        }
        task.status = 'completed';
        task.completedTick = state.tick;
        pe.telemetry.tasksCompleted += 1;
      }
      continue;
    }
    const rock = pe.rocks.find((r) => r.id === task.rockId);
    if (!rock) {
      task.status = 'failed';
      pe.telemetry.tasksFailed += 1;
      continue;
    }
    const dRock = dist2(npc.pos, rock.pos);
    if (dRock > 24) {
      stepNpcToward(npc, rock.pos, dRock, 1.1);
      updateActiveExecutionTarget(npc, { ...rock.pos }, rock.id);
      continue;
    }
    rock.mineProgress = clamp01(task.progress);
    if (rock.mineProgress > 0.25 && rock.state === 'intact') rock.state = 'chipped';
    if (rock.mineProgress > 0.65 && rock.state === 'chipped') rock.state = 'quarried';
    if (task.progress >= 1) {
      rock.reservedByNpcId = undefined;
      const quarry = pe.quarries.find((q) => q.id === task.quarryId);
      const eff = quarry?.status === 'active' ? quarry.extractionEfficiency : 0.68;
      const toolBonus = hub.stores.tools >= 2 ? 1.0 : 0.68;
      const mined = Number(Math.min(rock.stoneStock, Math.max(1.2, 2.8 * eff * toolBonus)).toFixed(2));
      rock.stoneStock = Number((rock.stoneStock - mined).toFixed(2));
      task.extractedStone = mined;
      if (rock.stoneStock <= 0.15) {
        rock.stoneStock = 0;
        rock.state = 'depleted';
        rock.depletedTick = state.tick;
        pe.telemetry.rocksDepleted += 1;
        // Check if entire deposit is depleted -> mark quarry depleted!
        const depositRocks = pe.rocks.filter((r) => r.depositId === rock.depositId);
        if (quarry && depositRocks.every((r) => r.state === 'depleted')) {
          quarry.status = 'depleted';
        }
      } else {
        rock.state = 'quarried';
      }
      if (quarry) quarry.totalExtracted = Number((quarry.totalExtracted + mined).toFixed(2));
      pe.telemetry.stoneExtracted += mined;
      task.status = 'completed';
      task.completedTick = state.tick;
      pe.telemetry.tasksCompleted += 1;
      if (mined > 0) {
        createTransfer(state, pe, hub, 'stone', mined, rock.pos, rock.id, npc.id);
      }
    }
  }

  // 6. Progress physical ResourceTransferTasks -> SINGLE POINT where extracted resources enter hub.stores!
  const coState = ensureCargoOwnershipState(state);
  for (const tr of pe.transfers) {
    if (tr.status !== 'in_transit') continue;
    const carrier = tr.carrierNpcId ? subjById.get(tr.carrierNpcId) : undefined;
    // If assigned carrier died, NEVER teleport resource to hub — leave real DroppedCargo ONCE at last spot!
    if (tr.carrierNpcId && !carrier) {
      const alreadyDropped = tr.lotId ? coState.droppedCargos.some((d) => d.lotId === tr.lotId) : false;
      if (!alreadyDropped && tr.amount >= 0.05) {
        const deadSubj = state.subjects.find((s) => s.id === tr.carrierNpcId);
        const dropPos = deadSubj ? deadSubj.pos : tr.currentPos;
        dropCargoToWorld(state, {
          lotId: tr.lotId,
          material: tr.material,
          amount: tr.amount,
          pos: { ...dropPos },
          ownerId: tr.carrierNpcId,
          ownerHubId: tr.hubId,
          ownerFactionId: deadSubj?.factionId,
          reason: 'перевозчик погиб или исчез по пути на склад',
        });
      }
      tr.status = 'lost';
      continue;
    }
    // If living carrier is interrupted (fleeing, detained, fighting), NEVER drag their coordinates — drop cargo cleanly!
    if (carrier && isNpcInterruptedFromLabor(carrier)) {
      dropCargoToWorld(state, {
        lotId: tr.lotId,
        carrier,
        material: tr.material,
        amount: tr.amount,
        pos: { ...carrier.pos },
        ownerId: carrier.id,
        ownerHubId: tr.hubId,
        ownerFactionId: carrier.factionId,
        reason: 'перевозка прервана угрозой или задержанием',
      });
      tr.status = 'lost';
      continue;
    }
    const prevX = tr.currentPos.x;
    const prevZ = tr.currentPos.z;
    const carryMult = carrier ? getCarrySpeedMultiplier(state, carrier) : 1.0;
    const totalDist = Math.max(1, dist2(tr.fromPos, tr.toPos));
    tr.travelTicks += 1;
    tr.progress = Math.min(1, tr.progress + (tr.speed * carryMult * dt) / totalDist);
    tr.currentPos = {
      x: Number((tr.fromPos.x + (tr.toPos.x - tr.fromPos.x) * tr.progress).toFixed(1)),
      z: Number((tr.fromPos.z + (tr.toPos.z - tr.fromPos.z) * tr.progress).toFixed(1)),
    };
    // Physically couple carrier position, facing, velocity & gaitPhase to carried cargo (NO ghost slide!)
    if (carrier) {
      const dx = tr.currentPos.x - prevX;
      const dz = tr.currentPos.z - prevZ;
      const moved = Math.hypot(dx, dz);
      carrier.pos.x = tr.currentPos.x;
      carrier.pos.z = tr.currentPos.z;
      if (moved > 0.01) {
        carrier.heading = Math.atan2(dx, dz);
        carrier.vel.x = dx / Math.max(0.05, dt);
        carrier.vel.z = dz / Math.max(0.05, dt);
        carrier.gaitPhase += moved * 2.6;
      }
      updateActiveExecutionTarget(carrier, { ...tr.toPos }, tr.hubId);
    }
    if (tr.progress >= 1) {
      const hub = hubById.get(tr.hubId);
      if (!hub) {
        tr.status = 'lost';
        continue;
      }
      if (carrier) {
        unloadResourceFromNpcInventory(state, carrier, tr.material, tr.amount);
      }
      seedStoragesForHub(pe, hub);
      const cap = 180;
      const room = Math.max(0, cap - hub.stores[tr.material]);
      const delivered = Number(Math.min(room, tr.amount).toFixed(2));
      const overflow = Number(Math.max(0, tr.amount - delivered).toFixed(2));
      hub.stores[tr.material] = Number((hub.stores[tr.material] + delivered).toFixed(2));
      // Strict mass conservation: any overflow beyond warehouse cap stays physically outside as DroppedCargo!
      if (overflow > 0.05) {
        dropCargoToWorld(state, {
          material: tr.material,
          amount: overflow,
          pos: { x: hub.pos.x + 2.4, z: hub.pos.z + 1.8 },
          ownerId: carrier?.id,
          ownerHubId: hub.id,
          ownerFactionId: hub.factionId,
          reason: `склад «${hub.name}» заполнен (излишек оставлен у порога)`,
        });
      }
      if (tr.lotId) {
        transitionResourceLot(state, tr.lotId, 'stored_in_hub', {
          actorId: carrier?.id,
          location: hub.pos,
          amount: delivered,
          storageHubId: hub.id,
          ownerHubId: undefined,
          claimStatus: 'public_settlement',
          reason: `разгрузка в хранилище «${hub.name}»`,
        });
      }
      if (tr.material === 'grain') {
        pe.agriStorages[hub.id].totalDeposited += delivered;
        pe.agriStorages[hub.id].lastDepositTick = state.tick;
        pe.telemetry.grainDelivered += delivered;
      } else if (tr.material === 'timber') {
        pe.timberStorages[hub.id].totalDeposited += delivered;
        pe.timberStorages[hub.id].lastDepositTick = state.tick;
        pe.telemetry.timberDelivered += delivered;
      } else {
        pe.stoneStorages[hub.id].totalDeposited += delivered;
        pe.stoneStorages[hub.id].lastDepositTick = state.tick;
        pe.telemetry.stoneDelivered += delivered;
      }
      tr.status = 'delivered';
      tr.deliveredTick = state.tick;
      pe.telemetry.deliveryCount += 1;
      pe.telemetry.totalDeliveryTicks += tr.travelTicks;
    }
  }

  // 7. Prune old completed/delivered records cleanly so saves stay compact
  if (pe.farmTasks.length > 90) pe.farmTasks = pe.farmTasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').concat(pe.farmTasks.filter((t) => t.status === 'completed').slice(-20));
  if (pe.harvestTasks.length > 90) pe.harvestTasks = pe.harvestTasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').concat(pe.harvestTasks.filter((t) => t.status === 'completed').slice(-20));
  if (pe.treeTasks.length > 90) pe.treeTasks = pe.treeTasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').concat(pe.treeTasks.filter((t) => t.status === 'completed').slice(-20));
  if (pe.stoneTasks.length > 90) pe.stoneTasks = pe.stoneTasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').concat(pe.stoneTasks.filter((t) => t.status === 'completed').slice(-20));
  if (pe.transfers.length > 100) pe.transfers = pe.transfers.filter((t) => t.status === 'in_transit').concat(pe.transfers.filter((t) => t.status === 'delivered').slice(-24));

  // 8. Autonomous settlement work dispatch (ALL hubs including far settlements!)
  if (state.tick % 10 === 0) {
    const idleReasons: Record<string, number> = {};
    let busyCount = 0;
    let idleCount = 0;
    const activeNpcIds = new Set<string>();
    for (const t of pe.farmTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeNpcIds.add(t.assignedNpcId);
    for (const t of pe.harvestTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeNpcIds.add(t.assignedNpcId);
    for (const t of pe.treeTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeNpcIds.add(t.assignedNpcId);
    for (const t of pe.stoneTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeNpcIds.add(t.assignedNpcId);

    for (const hub of state.hubs) {
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
      const hubBusy = residents.filter((s) => activeNpcIds.has(s.id)).length;
      busyCount += hubBusy;
      const idleRes = residents.filter((s) => !activeNpcIds.has(s.id));

      for (const npc of idleRes) {
        const sp = npc.species ?? npc.biology?.species ?? 'human';
        // Undead do not farm grain for food; skip routine agricultural dispatch
        if (sp === 'undead') {
          idleCount++;
          idleReasons['нежить (нет потребности в зерне)'] = (idleReasons['нежить (нет потребности в зерне)'] ?? 0) + 1;
          continue;
        }
        if (npc.fatigue > 0.85 || npc.energy < 0.2) {
          idleCount++;
          idleReasons['усталость/отдых'] = (idleReasons['усталость/отдых'] ?? 0) + 1;
          continue;
        }
        // Respect active expedition, combat, flee, diplomacy, or non-interruptible plan — do NOT yank busy NPCs!
        const curIntent = npc.rzx?.sharedIntent?.actionKind;
        const lockedPlan =
          npc.rzx?.activeExecutionPlan?.status === 'active' &&
          npc.rzx.activeExecutionPlan.interruptible === false;
        if (
          npc.expeditionId ||
          lockedPlan ||
          npc.carriedMessageIds.length > 0 ||
          isFleeingIntent(npc.rzx?.sharedIntent) ||
          isHostileIntent(npc.rzx?.sharedIntent) ||
          curIntent === 'escort-envoy' ||
          curIntent === 'pilot-transport'
        ) {
          busyCount++;
          continue;
        }
        // Species-specific genuine economic needs (zero global forced orders!)
        let pickedIntent: Parameters<typeof createPhysicalTaskForNpc>[3] | null = null;
        if (sp === 'orc') {
          if (hub.stores.grain < 24 && npc.energy < 0.55) pickedIntent = 'forage';
          else if (hub.stores.timber < 28) pickedIntent = 'fell-timber';
        } else if (sp === 'elf') {
          if (hub.stores.grain < 68) pickedIntent = 'forage';
          else if (hub.stores.timber < 80) pickedIntent = 'fell-timber';
          else if (hub.stores.stone < 80) pickedIntent = 'quarry-stone';
        } else {
          // Humans: proactive agrarian civilization building healthy reserves before famine hits
          if (hub.stores.grain < 130) pickedIntent = 'forage';
          else if (hub.stores.timber < 120) pickedIntent = 'fell-timber';
          else if (hub.stores.stone < 115) pickedIntent = 'quarry-stone';
        }

        if (!pickedIntent) {
          idleCount++;
          idleReasons['склады достаточны'] = (idleReasons['склады достаточны'] ?? 0) + 1;
          continue;
        }
        const res = createPhysicalTaskForNpc(state, npc, hub, pickedIntent);
        if (res.created) {
          activeNpcIds.add(npc.id);
          busyCount++;
        } else {
          idleCount++;
          idleReasons[res.reason] = (idleReasons[res.reason] ?? 0) + 1;
        }
      }
    }

    // Compute average distance from each hub to nearest active physical resource
    let distSum = 0;
    let distCnt = 0;
    for (const hub of state.hubs) {
      const nearestTree = pe.trees.filter((t) => t.state !== 'felled').sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos))[0];
      const nearestRock = pe.rocks.filter((r) => r.state !== 'depleted').sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos))[0];
      if (nearestTree) {
        distSum += dist2(hub.pos, nearestTree.pos);
        distCnt++;
      }
      if (nearestRock) {
        distSum += dist2(hub.pos, nearestRock.pos);
        distCnt++;
      }
    }
    pe.telemetry.busyNpcCount = busyCount;
    pe.telemetry.idleNpcCount = idleCount;
    pe.telemetry.idleReasons = idleReasons;
    pe.telemetry.avgNearestResourceDist = distCnt > 0 ? Number((distSum / distCnt).toFixed(1)) : 0;
  }

  syncStorageMirrors(state);
  pe.lastStepTick = state.tick;
  pe.telemetry.lastStepMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(3));
}

// ============================================================================
// 4. DIAGNOSTICS & FAR-SETTLEMENT INSPECTOR (§12)
// ============================================================================

export interface HubPhysicalEconomySnapshot {
  hubId: string;
  hubName: string;
  isFarRegion: boolean;
  pos: Vec2;
  stores: { grain: number; timber: number; stone: number };
  fieldsCount: number;
  plotsByState: Record<string, number>;
  treesHealthy: number;
  treesDamagedOrPartial: number;
  treesFelled: number;
  treesRegrowing: number;
  rocksIntact: number;
  rocksChippedOrQuarried: number;
  rocksDepleted: number;
  quarriesActive: number;
  quarriesDepleted: number;
  activeTasksCount: number;
  inTransitTransfersCount: number;
  nearestTreeDist: number | null;
  nearestRockDist: number | null;
  nearestFieldDist: number | null;
  discoveredCount: number;
  residentCount: number;
  busyResidentsCount: number;
}

export function inspectHubPhysicalEconomy(state: WorldState, hubId: string): HubPhysicalEconomySnapshot | null {
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) return null;
  const pe = ensurePhysicalEconomy(state);
  const fields = pe.fields.filter((f) => f.hubId === hubId);
  const plotsByState: Record<string, number> = {};
  for (const f of fields) {
    for (const p of f.plots) {
      plotsByState[p.state] = (plotsByState[p.state] ?? 0) + 1;
    }
  }
  const nearTrees = pe.trees.filter((t) => dist2(hub.pos, t.pos) <= 180);
  const nearRocks = pe.rocks.filter((r) => dist2(hub.pos, r.pos) <= 180);
  const nearQuarry = pe.quarries.filter((q) => q.hubId === hubId || dist2(hub.pos, q.pos) <= 180);
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hubId);
  const busySet = new Set<string>();
  for (const t of pe.farmTasks) if (t.hubId === hubId && t.status === 'in_progress' && t.assignedNpcId) busySet.add(t.assignedNpcId);
  for (const t of pe.harvestTasks) if (t.hubId === hubId && t.status === 'in_progress' && t.assignedNpcId) busySet.add(t.assignedNpcId);
  for (const t of pe.treeTasks) if (t.hubId === hubId && t.status === 'in_progress' && t.assignedNpcId) busySet.add(t.assignedNpcId);
  for (const t of pe.stoneTasks) if (t.hubId === hubId && t.status === 'in_progress' && t.assignedNpcId) busySet.add(t.assignedNpcId);

  const sortedTrees = pe.trees.filter((t) => t.state !== 'felled').sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos));
  const sortedRocks = pe.rocks.filter((r) => r.state !== 'depleted').sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos));
  const sortedFields = fields.sort((a, b) => dist2(hub.pos, a.pos) - dist2(hub.pos, b.pos));

  return {
    hubId: hub.id,
    hubName: hub.name,
    isFarRegion: Boolean(hub.isFarRegion || Math.hypot(hub.pos.x, hub.pos.z) > 210),
    pos: { ...hub.pos },
    stores: {
      grain: Number(hub.stores.grain.toFixed(1)),
      timber: Number(hub.stores.timber.toFixed(1)),
      stone: Number(hub.stores.stone.toFixed(1)),
    },
    fieldsCount: fields.length,
    plotsByState,
    treesHealthy: nearTrees.filter((t) => t.state === 'healthy').length,
    treesDamagedOrPartial: nearTrees.filter((t) => t.state === 'damaged' || t.state === 'partially_felled').length,
    treesFelled: nearTrees.filter((t) => t.state === 'felled').length,
    treesRegrowing: nearTrees.filter((t) => t.state === 'regrowing').length,
    rocksIntact: nearRocks.filter((r) => r.state === 'intact').length,
    rocksChippedOrQuarried: nearRocks.filter((r) => r.state === 'chipped' || r.state === 'quarried').length,
    rocksDepleted: nearRocks.filter((r) => r.state === 'depleted').length,
    quarriesActive: nearQuarry.filter((q) => q.status === 'active' || q.status === 'opening').length,
    quarriesDepleted: nearQuarry.filter((q) => q.status === 'depleted' || q.status === 'abandoned').length,
    activeTasksCount:
      pe.farmTasks.filter((t) => t.hubId === hubId && t.status === 'in_progress').length +
      pe.harvestTasks.filter((t) => t.hubId === hubId && t.status === 'in_progress').length +
      pe.treeTasks.filter((t) => t.hubId === hubId && t.status === 'in_progress').length +
      pe.stoneTasks.filter((t) => t.hubId === hubId && t.status === 'in_progress').length,
    inTransitTransfersCount: pe.transfers.filter((t) => t.hubId === hubId && t.status === 'in_transit').length,
    nearestTreeDist: sortedTrees[0] ? Number(dist2(hub.pos, sortedTrees[0].pos).toFixed(1)) : null,
    nearestRockDist: sortedRocks[0] ? Number(dist2(hub.pos, sortedRocks[0].pos).toFixed(1)) : null,
    nearestFieldDist: sortedFields[0] ? Number(dist2(hub.pos, sortedFields[0].pos).toFixed(1)) : null,
    discoveredCount: (pe.discoveredByHub[hubId] ?? []).length,
    residentCount: residents.length,
    busyResidentsCount: busySet.size,
  };
}

export function getPhysicalEconomySummary(state: WorldState) {
  const pe = ensurePhysicalEconomy(state);
  const plotsTotal = pe.fields.reduce((acc, f) => acc + f.plots.length, 0);
  const areaTotal = pe.fields.reduce((acc, f) => acc + f.areaSqM, 0);
  const plotStates: Record<string, number> = {};
  for (const f of pe.fields) {
    for (const p of f.plots) plotStates[p.state] = (plotStates[p.state] ?? 0) + 1;
  }
  return {
    activeMapHalf: pe.activeMapHalf,
    resourceRichness: pe.resourceRichness,
    biomeDiversity: pe.biomeDiversity,
    resourceDistribution: pe.resourceDistribution,
    telemetry: pe.telemetry,
    fieldsCount: pe.fields.length,
    plotsTotal,
    areaTotalSqM: areaTotal,
    plotStates,
    forestPatchesCount: pe.forestPatches.length,
    treesTotal: pe.trees.length,
    treesStanding: pe.trees.filter((t) => t.state === 'healthy' || t.state === 'damaged' || t.state === 'partially_felled').length,
    treesFelled: pe.trees.filter((t) => t.state === 'felled').length,
    treesRegrowing: pe.trees.filter((t) => t.state === 'regrowing').length,
    stoneDepositsCount: pe.stoneDeposits.length,
    rocksTotal: pe.rocks.length,
    rocksRemaining: pe.rocks.filter((r) => r.state !== 'depleted').length,
    rocksDepleted: pe.rocks.filter((r) => r.state === 'depleted').length,
    quarriesActive: pe.quarries.filter((q) => q.status === 'active' || q.status === 'opening').length,
    quarriesDepleted: pe.quarries.filter((q) => q.status === 'depleted' || q.status === 'abandoned').length,
    activeTasksTotal:
      pe.farmTasks.filter((t) => t.status === 'in_progress' || t.status === 'pending').length +
      pe.harvestTasks.filter((t) => t.status === 'in_progress' || t.status === 'pending').length +
      pe.treeTasks.filter((t) => t.status === 'in_progress' || t.status === 'pending').length +
      pe.stoneTasks.filter((t) => t.status === 'in_progress' || t.status === 'pending').length,
    inTransitTransfers: pe.transfers.filter((t) => t.status === 'in_transit').length,
    avgDeliveryTicks:
      pe.telemetry.deliveryCount > 0
        ? Number((pe.telemetry.totalDeliveryTicks / pe.telemetry.deliveryCount).toFixed(1))
        : 0,
  };
}

// ============================================================================
// 5. FOOD PROCESSING CHAIN (grain -> flour -> cookedMeal), BALANCE AUDIT & OCCUPATION
// ============================================================================

export interface EconomyBalanceAudit {
  initialGrainEstimate: number;
  grainHarvested: number;
  grainDeliveredToStorage: number;
  grainOnFieldReady: number;
  grainInTransit: number;
  grainCarriedInPacks: number;
  grainInDroppedCargo: number;
  grainInStorage: number;
  flourInProcessing: number;
  cookedMealsReady: number;
  nonPhysicalGranted: number;
  legacyFaucetsBlocked: number;
  balanceDiscrepancy: number;
}

export interface OccupationSnapshot {
  bySpecies: Record<string, {
    alive: number;
    working: number;
    gathering: number;
    hauling: number;
    processing: number;
    building: number;
    resting: number;
    social: number;
    conflicting: number;
    aimlessMoving: number;
  }>;
  totals: {
    working: number;
    hauling: number;
    resting: number;
    social: number;
    conflicting: number;
    aimlessMoving: number;
  };
}

const PROCESSING_KEY = '__foodProcessing' as const;

export interface FoodBatch {
  batchId: string;
  hubId: string;
  kind: 'flour' | 'cooked_meal';
  amount: number;
  createdTick: number;
  producerNpcId: string;
  pos: Vec2;
}

export interface FoodProcessingState {
  flourByHub: Record<string, number>;
  mealsByHub: Record<string, number>;
  foodBatches: FoodBatch[];
  totalMilled: number;
  totalCooked: number;
  totalConsumedMeals: number;
}

function syncFoodTotalsFromBatches(fp: FoodProcessingState): void {
  const fTotals: Record<string, number> = {};
  const mTotals: Record<string, number> = {};
  for (const b of fp.foodBatches) {
    if (b.amount <= 0.001) continue;
    if (b.kind === 'flour') fTotals[b.hubId] = Number(((fTotals[b.hubId] ?? 0) + b.amount).toFixed(2));
    else mTotals[b.hubId] = Number(((mTotals[b.hubId] ?? 0) + b.amount).toFixed(2));
  }
  fp.flourByHub = fTotals;
  fp.mealsByHub = mTotals;
}

export function getOrInitFoodProcessing(state: WorldState): FoodProcessingState {
  const holder = ensurePhysicalEconomy(state) as unknown as Record<string, FoodProcessingState>;
  if (!holder[PROCESSING_KEY]) {
    holder[PROCESSING_KEY] = {
      flourByHub: {},
      mealsByHub: {},
      foodBatches: [],
      totalMilled: 0,
      totalCooked: 0,
      totalConsumedMeals: 0,
    };
  }
  if (!holder[PROCESSING_KEY].foodBatches) {
    holder[PROCESSING_KEY].foodBatches = [];
  }
  return holder[PROCESSING_KEY];
}

/**
 * Physical food processing: grain -> flour batch -> cooked_meal batch.
 * Requires a living worker standing near a hub with a workshop/mill level >= 0.3.
 * Batches are physical FIFO records with producerNpcId and world coordinates.
 */
export function stepPhysicalFoodProcessing(state: WorldState, _dt: number): void {
  if (!isPhysicalEconomyEnabled(state) || state.tick % 18 !== 0) return;
  const fp = getOrInitFoodProcessing(state);
  syncFoodTotalsFromBatches(fp);

  const pushOrMergeBatch = (hubId: string, kind: 'flour' | 'cooked_meal', amount: number, producerNpcId: string, basePos: Vec2) => {
    const existing = fp.foodBatches.find((b) => b.hubId === hubId && b.kind === kind && b.amount < 8.0);
    if (existing) {
      existing.amount = Number((existing.amount + amount).toFixed(2));
      existing.producerNpcId = producerNpcId;
      existing.createdTick = state.tick;
      return;
    }
    const idx = fp.foodBatches.filter((b) => b.hubId === hubId).length;
    const angle = (idx * 1.15) + (kind === 'flour' ? 0.35 : 2.1);
    const rad = kind === 'flour' ? 4.8 : 6.2;
    fp.foodBatches.push({
      batchId: `fb-${state.nextId++}`,
      hubId,
      kind,
      amount: Number(amount.toFixed(2)),
      createdTick: state.tick,
      producerNpcId,
      pos: { x: Number((basePos.x + Math.cos(angle) * rad).toFixed(2)), z: Number((basePos.z + Math.sin(angle) * rad).toFixed(2)) },
    });
    if (fp.foodBatches.length > 64) {
      fp.foodBatches.sort((a, b) => a.createdTick - b.createdTick);
      fp.foodBatches.splice(0, fp.foodBatches.length - 64);
    }
  };

  const consumeFromBatches = (hubId: string, kind: 'flour' | 'cooked_meal', needed: number): boolean => {
    const total = fp.foodBatches.filter((b) => b.hubId === hubId && b.kind === kind).reduce((a, b) => a + b.amount, 0);
    if (total < needed - 0.001) return false;
    let rem = needed;
    for (const b of fp.foodBatches) {
      if (b.hubId !== hubId || b.kind !== kind || rem <= 0.001) continue;
      const take = Math.min(b.amount, rem);
      b.amount = Number((b.amount - take).toFixed(2));
      rem -= take;
    }
    fp.foodBatches = fp.foodBatches.filter((b) => b.amount > 0.001);
    return true;
  };

  for (const hub of state.hubs) {
    if ((hub.foundingSpecies ?? 'human') === 'undead') continue;
    if ((hub.workshopLevel ?? 0.4) < 0.3) continue;
    const workersAtHub = state.subjects.filter(
      (s) => s.alive && s.homeHubId === hub.id && dist2(s.pos, hub.pos) <= hub.radius + 16 && s.energy > 0.25 && s.fatigue < 0.85,
    );
    if (workersAtHub.length === 0) continue;
    const activeWorker = workersAtHub[0];
    // Mill 1 unit grain -> 1.1 flour batch when grain stock healthy & worker present
    const curFlour = fp.flourByHub[hub.id] ?? 0;
    const curMeals = fp.mealsByHub[hub.id] ?? 0;
    if (hub.stores.grain >= 10 && curFlour < 25) {
      hub.stores.grain = Number((hub.stores.grain - 1.0).toFixed(2));
      pushOrMergeBatch(hub.id, 'flour', 1.1, activeWorker.id, hub.pos);
      fp.totalMilled = Number((fp.totalMilled + 1.1).toFixed(2));
      syncFoodTotalsFromBatches(fp);
    }
    // Cook 1 flour -> 1.25 cooked_meal batch when worker present & flour batch available
    if (curMeals < 25 && consumeFromBatches(hub.id, 'flour', 1.0)) {
      pushOrMergeBatch(hub.id, 'cooked_meal', 1.25, activeWorker.id, hub.pos);
      fp.totalCooked = Number((fp.totalCooked + 1.25).toFixed(2));
      syncFoodTotalsFromBatches(fp);
    }
    // Hungry residents physically consume oldest cooked_meal batch first (FIFO)
    const hungry = workersAtHub.find((s) => s.energy < 0.65 && (s.species ?? s.biology?.species ?? 'human') !== 'undead');
    if (hungry && consumeFromBatches(hub.id, 'cooked_meal', 1.0)) {
      fp.totalConsumedMeals += 1;
      hungry.energy = clamp01(hungry.energy + 0.36);
      syncFoodTotalsFromBatches(fp);
    }
  }
}

export function computeEconomyBalanceAudit(state: WorldState): EconomyBalanceAudit {
  const pe = ensurePhysicalEconomy(state);
  const fp = getOrInitFoodProcessing(state);
  const grainOnFieldReady = Number(
    pe.fields.reduce((acc, f) => acc + f.plots.reduce((a, p) => a + p.yieldReady, 0), 0).toFixed(2),
  );
  const grainInTransit = Number(
    pe.transfers.filter((t) => t.status === 'in_transit' && t.material === 'grain').reduce((a, t) => a + t.amount, 0).toFixed(2),
  );
  const grainCarriedInPacks = Number(
    state.subjects.filter((s) => s.alive).reduce((a, s) => a + (s.pack?.grain ?? 0), 0).toFixed(2),
  );
  const dropped = ((state as unknown as { cargoOwnership?: { droppedCargos?: Array<{ material: string; amount: number; status: string }> } }).cargoOwnership?.droppedCargos ?? [])
    .filter((d) => d.material === 'grain' && d.status === 'on_ground')
    .reduce((a, d) => a + d.amount, 0);
  const grainInStorage = Number(state.hubs.reduce((a, h) => a + h.stores.grain, 0).toFixed(2));
  const flourInProcessing = Number(Object.values(fp.flourByHub).reduce((a, b) => a + b, 0).toFixed(2));
  const cookedMealsReady = Number(Object.values(fp.mealsByHub).reduce((a, b) => a + b, 0).toFixed(2));
  const initialGrainEstimate = Number((grainInStorage + grainInTransit + dropped).toFixed(2));
  const discrepancy = Number(Math.max(0, pe.telemetry.grainDelivered - pe.telemetry.grainHarvested - 0.5).toFixed(2));
  return {
    initialGrainEstimate,
    grainHarvested: Number(pe.telemetry.grainHarvested.toFixed(2)),
    grainDeliveredToStorage: Number(pe.telemetry.grainDelivered.toFixed(2)),
    grainOnFieldReady,
    grainInTransit,
    grainCarriedInPacks,
    grainInDroppedCargo: Number(dropped.toFixed(2)),
    grainInStorage,
    flourInProcessing,
    cookedMealsReady,
    nonPhysicalGranted: pe.telemetry.nonPhysicalResourceGranted,
    legacyFaucetsBlocked: pe.telemetry.legacyFaucetBlockedCount,
    balanceDiscrepancy: discrepancy,
  };
}

export function computeOccupationSnapshot(state: WorldState): OccupationSnapshot {
  const pe = ensurePhysicalEconomy(state);
  const activeTaskNpc = new Set<string>();
  const activeHaulNpc = new Set<string>();
  for (const t of pe.farmTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeTaskNpc.add(t.assignedNpcId);
  for (const t of pe.harvestTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeTaskNpc.add(t.assignedNpcId);
  for (const t of pe.treeTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeTaskNpc.add(t.assignedNpcId);
  for (const t of pe.stoneTasks) if (t.status === 'in_progress' && t.assignedNpcId) activeTaskNpc.add(t.assignedNpcId);
  for (const tr of pe.transfers) if (tr.status === 'in_transit' && tr.carrierNpcId) activeHaulNpc.add(tr.carrierNpcId);

  const bySpecies: OccupationSnapshot['bySpecies'] = {};
  const totals = { working: 0, hauling: 0, resting: 0, social: 0, conflicting: 0, aimlessMoving: 0 };

  for (const s of state.subjects) {
    if (!s.alive) continue;
    const sp = s.species ?? s.biology?.species ?? 'human';
    bySpecies[sp] ??= {
      alive: 0, working: 0, gathering: 0, hauling: 0, processing: 0,
      building: 0, resting: 0, social: 0, conflicting: 0, aimlessMoving: 0,
    };
    const b = bySpecies[sp];
    b.alive++;
    const act: string | undefined = s.rzx?.sharedIntent?.actionKind;
    if (activeHaulNpc.has(s.id) || act === 'haul' || act === 'pilot-transport') {
      b.hauling++;
      b.working++;
      totals.hauling++;
      totals.working++;
    } else if (activeTaskNpc.has(s.id) || act === 'forage' || act === 'fell-timber' || act === 'quarry-stone' || act === 'draw-water') {
      b.gathering++;
      b.working++;
      totals.working++;
    } else if (act === 'craft-tools' || act === 'cook' || act === 'process') {
      b.processing++;
      b.working++;
      totals.working++;
    } else if (act === 'build' || act === 'repair-road') {
      b.building++;
      b.working++;
      totals.working++;
    } else if (act === 'rest' || act === 'seek-shelter') {
      b.resting++;
      totals.resting++;
    } else if (act === 'converse' || act === 'trade-fair' || act === 'escort-envoy' || act === 'observe') {
      b.social++;
      totals.social++;
    } else if (isHostileIntent(s.rzx?.sharedIntent) || isFleeingIntent(s.rzx?.sharedIntent) || act === 'patrol') {
      b.conflicting++;
      totals.conflicting++;
    } else {
      b.aimlessMoving++;
      totals.aimlessMoving++;
    }
  }
  return { bySpecies, totals };
}
