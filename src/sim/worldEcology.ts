/**
 * Global World Ecology, Biome Geography, Finite Resource Deposits,
 * Agricultural Fields, Alternative Building Materials & Spatial Indexing.
 *
 * Covers the ENTIRE expanded PLAYABLE_WORLD_HALF (±7600m) basin with a fast O(1)
 * 20x20 region grid (400 regions), real depletion & regeneration, soil/water/clearing
 * constraints for farming, cultural material substitution, local resource discovery
 * (never global cheats!), and causal pressure feedback into RZX & inter-biome trade.
 */

import { hashString } from './rzx';
import { ingestCognitiveSignal } from './brainCore';
import { distanceToRiver, PLAYABLE_WORLD_HALF, terrainHeightAt } from './terrain';
import { getOrCreateActorKnowledge, recordKnowledgeEntry } from './factionEcology';
import {
  type AgriculturalField,
  type AlternativeMaterialKind,
  type BiomeKind,
  type BiomeProfile,
  type DepositKind,
  type EcologyRegionCell,
  type EconomicFlowRecord,
  type ResourceDeposit,
  type SettlementHub,
  type SoilType,
  type SpeciesId,
  type Vec2,
  type WorldEcologyState,
  type WorldState,
} from './types';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

export const ECOLOGY_GRID_SIZE = 20;
export const ECOLOGY_CELL_SIZE = (PLAYABLE_WORLD_HALF * 2) / ECOLOGY_GRID_SIZE;

export const BIOME_PROFILES: Record<BiomeKind, BiomeProfile> = {
  dense_forest: {
    kind: 'dense_forest',
    labelRu: 'Густой лес',
    colorHex: '#2f5432',
    timberDensity: 0.95,
    stoneDensity: 0.22,
    ironDensity: 0.14,
    clayDensity: 0.28,
    soilFertility: 0.48,
    moisture: 0.72,
    arableSpace: 0.22,
    preyDensity: 0.85,
    clearingCost: 0.82,
    defenseBonus: 0.45,
  },
  woodland: {
    kind: 'woodland',
    labelRu: 'Редколесье',
    colorHex: '#4f7341',
    timberDensity: 0.68,
    stoneDensity: 0.34,
    ironDensity: 0.2,
    clayDensity: 0.35,
    soilFertility: 0.62,
    moisture: 0.58,
    arableSpace: 0.55,
    preyDensity: 0.68,
    clearingCost: 0.42,
    defenseBonus: 0.24,
  },
  open_plains: {
    kind: 'open_plains',
    labelRu: 'Открытая равнина',
    colorHex: '#92a357',
    timberDensity: 0.14,
    stoneDensity: 0.16,
    ironDensity: 0.12,
    clayDensity: 0.42,
    soilFertility: 0.74,
    moisture: 0.48,
    arableSpace: 0.92,
    preyDensity: 0.52,
    clearingCost: 0.08,
    defenseBonus: 0.04,
  },
  fertile_plains: {
    kind: 'fertile_plains',
    labelRu: 'Плодородная низина',
    colorHex: '#b0b858',
    timberDensity: 0.18,
    stoneDensity: 0.12,
    ironDensity: 0.08,
    clayDensity: 0.56,
    soilFertility: 0.94,
    moisture: 0.66,
    arableSpace: 0.96,
    preyDensity: 0.44,
    clearingCost: 0.1,
    defenseBonus: 0.02,
  },
  rocky_hills: {
    kind: 'rocky_hills',
    labelRu: 'Каменистые холмы',
    colorHex: '#7d7a6e',
    timberDensity: 0.24,
    stoneDensity: 0.86,
    ironDensity: 0.62,
    clayDensity: 0.24,
    soilFertility: 0.26,
    moisture: 0.34,
    arableSpace: 0.24,
    preyDensity: 0.36,
    clearingCost: 0.55,
    defenseBonus: 0.52,
  },
  mountains: {
    kind: 'mountains',
    labelRu: 'Горный хребет',
    colorHex: '#5c5b59',
    timberDensity: 0.1,
    stoneDensity: 0.96,
    ironDensity: 0.84,
    clayDensity: 0.12,
    soilFertility: 0.1,
    moisture: 0.28,
    arableSpace: 0.08,
    preyDensity: 0.26,
    clearingCost: 0.88,
    defenseBonus: 0.78,
  },
  river_valley: {
    kind: 'river_valley',
    labelRu: 'Речная долина',
    colorHex: '#5a8f7a',
    timberDensity: 0.46,
    stoneDensity: 0.24,
    ironDensity: 0.12,
    clayDensity: 0.78,
    soilFertility: 0.92,
    moisture: 0.9,
    arableSpace: 0.84,
    preyDensity: 0.64,
    clearingCost: 0.2,
    defenseBonus: 0.18,
  },
  wetlands: {
    kind: 'wetlands',
    labelRu: 'Болотистая земля',
    colorHex: '#435e4f',
    timberDensity: 0.38,
    stoneDensity: 0.08,
    ironDensity: 0.16,
    clayDensity: 0.84,
    soilFertility: 0.38,
    moisture: 0.96,
    arableSpace: 0.18,
    preyDensity: 0.46,
    clearingCost: 0.74,
    defenseBonus: 0.38,
  },
  arid_steppe: {
    kind: 'arid_steppe',
    labelRu: 'Засушливая степь',
    colorHex: '#b39562',
    timberDensity: 0.06,
    stoneDensity: 0.38,
    ironDensity: 0.3,
    clayDensity: 0.32,
    soilFertility: 0.28,
    moisture: 0.16,
    arableSpace: 0.42,
    preyDensity: 0.32,
    clearingCost: 0.12,
    defenseBonus: 0.08,
  },
  mixed_frontier: {
    kind: 'mixed_frontier',
    labelRu: 'Смешанное пограничье',
    colorHex: '#6c8056',
    timberDensity: 0.48,
    stoneDensity: 0.46,
    ironDensity: 0.32,
    clayDensity: 0.44,
    soilFertility: 0.56,
    moisture: 0.5,
    arableSpace: 0.52,
    preyDensity: 0.56,
    clearingCost: 0.35,
    defenseBonus: 0.26,
  },
};

export function regionKeyForCoords(cx: number, cz: number): string {
  return `${cx}:${cz}`;
}

export function cellCoordsForPos(x: number, z: number): { cx: number; cz: number; key: string } {
  const cx = Math.max(0, Math.min(ECOLOGY_GRID_SIZE - 1, Math.floor((x + PLAYABLE_WORLD_HALF) / ECOLOGY_CELL_SIZE)));
  const cz = Math.max(0, Math.min(ECOLOGY_GRID_SIZE - 1, Math.floor((z + PLAYABLE_WORLD_HALF) / ECOLOGY_CELL_SIZE)));
  return { cx, cz, key: regionKeyForCoords(cx, cz) };
}

/**
 * Deterministic analytical biome classification driven by real terrain height,
 * distance to river, and multi-frequency geological noise across the full 15.6km map.
 */
export function classifyBiomeAt(x: number, z: number, seed: number): { biome: BiomeKind; elevation: number; moisture: number; fertility: number } {
  const elevation = terrainHeightAt(x, z);
  const riverDist = distanceToRiver(x, z);
  const s = (seed % 997) * 0.017;

  const moistNoise = (Math.sin(x * 0.00055 + s) * 0.5 + 0.5) * 0.6 + (Math.cos(z * 0.00062 - s * 1.4) * 0.5 + 0.5) * 0.4;
  const riverMoist = riverDist < 180 ? 0.45 * (1 - riverDist / 180) : 0;
  const moisture = clamp01(moistNoise * 0.78 + riverMoist + (elevation < 3 ? 0.12 : -0.1));

  const geoNoise = (Math.sin(x * 0.00083 - z * 0.00069 + s * 2.1) * 0.5 + 0.5);
  const fertility = clamp01(moisture * 0.58 + (1 - Math.min(1, elevation / 32)) * 0.35 + (geoNoise - 0.5) * 0.18);

  let biome: BiomeKind = 'mixed_frontier';
  if (elevation > 18 || (elevation > 13 && geoNoise > 0.62)) biome = 'mountains';
  else if (elevation > 10.5 || (elevation > 7.5 && geoNoise > 0.58)) biome = 'rocky_hills';
  else if (riverDist < 95 && elevation < 7.5) biome = 'river_valley';
  else if (moisture > 0.78 && elevation < 4.5) biome = 'wetlands';
  else if (moisture < 0.28) biome = 'arid_steppe';
  else if (moisture > 0.62 && geoNoise > 0.54) biome = 'dense_forest';
  else if (moisture > 0.5 && geoNoise > 0.44) biome = 'woodland';
  else if (fertility > 0.66 && elevation < 8.5) biome = 'fertile_plains';
  else if (elevation < 9 && geoNoise < 0.45) biome = 'open_plains';

  return { biome, elevation, moisture, fertility };
}

function defaultSoilForBiome(biome: BiomeKind): SoilType {
  if (biome === 'fertile_plains' || biome === 'river_valley') return 'loam';
  if (biome === 'wetlands') return 'peat';
  if (biome === 'rocky_hills' || biome === 'mountains') return 'rocky';
  if (biome === 'arid_steppe') return 'sandy';
  return 'clay';
}

function pushFlow(eco: WorldEcologyState, flow: Omit<EconomicFlowRecord, 'id'>): void {
  eco.economicFlows.push({ ...flow, id: `ef-${flow.tick}-${eco.economicFlows.length}` });
  if (eco.economicFlows.length > 160) {
    eco.economicFlows.splice(0, eco.economicFlows.length - 160);
  }
}

function createDeposit(
  id: string,
  kind: DepositKind,
  biome: BiomeKind,
  pos: Vec2,
  regionKey: string,
  richness: number,
): ResourceDeposit {
  const names: Record<DepositKind, string> = {
    forest: 'Лесной массив',
    stone_quarry: 'Каменная жила',
    iron_vein: 'Железорудная жила',
    clay_pit: 'Глиняный карьер',
    water_spring: 'Родник',
    prey_habitat: 'Охотничьи угодья',
  };
  const maxStock = Math.round(
    (kind === 'forest' ? 240 : kind === 'stone_quarry' ? 220 : kind === 'water_spring' ? 320 : kind === 'clay_pit' ? 180 : 160) *
      (0.6 + richness * 0.8),
  );
  return {
    id,
    kind,
    name: `${names[kind]} (${BIOME_PROFILES[biome].labelRu})`,
    biome,
    pos: { x: Math.round(pos.x), z: Math.round(pos.z) },
    regionKey,
    stock: maxStock,
    maxStock,
    regenRate: kind === 'forest' ? 0.45 : kind === 'water_spring' ? 2.4 : kind === 'prey_habitat' ? 0.65 : 0,
    extractionRate: kind === 'forest' ? 2.2 : kind === 'stone_quarry' ? 1.8 : 1.4,
    depletionLevel: 0,
    discoveredByFactionIds: [],
    status: richness > 0.7 ? 'abundant' : 'active',
  };
}

/**
 * Initialize or migrate the entire 20x20 biome grid, full-map finite resource deposits,
 * agricultural fields tied to actual soil/water/clearing state, and alternative materials.
 */
export function ensureWorldEcologyState(state: WorldState): WorldEcologyState {
  if (state.worldEcology && Object.keys(state.worldEcology.regions).length === ECOLOGY_GRID_SIZE * ECOLOGY_GRID_SIZE) {
    return state.worldEcology;
  }

  const regions: Record<string, EcologyRegionCell> = {};
  const deposits: ResourceDeposit[] = [];
  let depSeq = 1;

  for (let cz = 0; cz < ECOLOGY_GRID_SIZE; cz++) {
    for (let cx = 0; cx < ECOLOGY_GRID_SIZE; cx++) {
      const centerX = -PLAYABLE_WORLD_HALF + (cx + 0.5) * ECOLOGY_CELL_SIZE;
      const centerZ = -PLAYABLE_WORLD_HALF + (cz + 0.5) * ECOLOGY_CELL_SIZE;
      const info = classifyBiomeAt(centerX, centerZ, state.seed);
      const prof = BIOME_PROFILES[info.biome];
      const key = regionKeyForCoords(cx, cz);
      const depIds: string[] = [];

      // Seed geographically authentic deposits across EVERY region of the 15.6km map!
      const n = detRand(hashString(`${state.seed}:eco:${cx}:${cz}`));
      const jitterX = (n - 0.5) * ECOLOGY_CELL_SIZE * 0.55;
      const jitterZ = (detRand(hashString(`${state.seed}:ecoz:${cx}:${cz}`)) - 0.5) * ECOLOGY_CELL_SIZE * 0.55;

      if (prof.timberDensity >= 0.35 || (prof.timberDensity >= 0.16 && n > 0.65)) {
        const id = `dep-${depSeq++}`;
        deposits.push(createDeposit(id, 'forest', info.biome, { x: centerX + jitterX, z: centerZ + jitterZ }, key, prof.timberDensity));
        depIds.push(id);
      }
      if (prof.stoneDensity >= 0.38 || (prof.stoneDensity >= 0.18 && n < 0.3)) {
        const id = `dep-${depSeq++}`;
        deposits.push(createDeposit(id, 'stone_quarry', info.biome, { x: centerX - jitterX * 0.7, z: centerZ + jitterZ * 0.6 }, key, prof.stoneDensity));
        depIds.push(id);
      }
      if (prof.ironDensity >= 0.52) {
        const id = `dep-${depSeq++}`;
        deposits.push(createDeposit(id, 'iron_vein', info.biome, { x: centerX + jitterZ * 0.5, z: centerZ - jitterX * 0.5 }, key, prof.ironDensity));
        depIds.push(id);
      }
      if (prof.clayDensity >= 0.6 && n > 0.35) {
        const id = `dep-${depSeq++}`;
        deposits.push(createDeposit(id, 'clay_pit', info.biome, { x: centerX - jitterZ * 0.4, z: centerZ - jitterX * 0.4 }, key, prof.clayDensity));
        depIds.push(id);
      }
      if (prof.moisture >= 0.72) {
        const id = `dep-${depSeq++}`;
        deposits.push(createDeposit(id, 'water_spring', info.biome, { x: centerX, z: centerZ }, key, prof.moisture));
        depIds.push(id);
      }

      regions[key] = {
        cx,
        cz,
        center: { x: Math.round(centerX), z: Math.round(centerZ) },
        biome: info.biome,
        elevationAvg: Number(info.elevation.toFixed(1)),
        moisture: Number(info.moisture.toFixed(2)),
        fertility: Number(info.fertility.toFixed(2)),
        timberIndex: prof.timberDensity,
        stoneIndex: prof.stoneDensity,
        arableIndex: prof.arableSpace,
        depositIds: depIds,
      };
    }
  }

  // Ensure every starting hub sits near at least its locally matched deposits (and discovers them locally!)
  const fields: AgriculturalField[] = [];
  const altMaterialsByHub: Record<string, Record<AlternativeMaterialKind, number>> = {};

  for (const hub of state.hubs) {
    const cellCoord = cellCoordsForPos(hub.pos.x, hub.pos.z);
    const cell = regions[cellCoord.key];
    const prof = BIOME_PROFILES[cell.biome];

    // Seed local timber/stone deposit near starting camps where hub kind explicitly expects extraction
    if (hub.kind === 'timber-camp' || (hub.productionRate.timber ?? 0) > 0) {
      const nearForest = deposits.find((d) => d.kind === 'forest' && dist2(d.pos, hub.pos) <= 450);
      if (!nearForest) {
        const id = `dep-${depSeq++}`;
        const dep = createDeposit(id, 'forest', cell.biome, { x: hub.pos.x + 28, z: hub.pos.z - 22 }, cellCoord.key, Math.max(0.45, prof.timberDensity));
        dep.ownerFactionId = hub.factionId;
        dep.discoveredByFactionIds = hub.factionId ? [hub.factionId] : [];
        deposits.push(dep);
        cell.depositIds.push(id);
      }
    }
    if (hub.kind === 'quarry' || (hub.productionRate.stone ?? 0) > 0) {
      const nearQuarry = deposits.find((d) => d.kind === 'stone_quarry' && dist2(d.pos, hub.pos) <= 450);
      if (!nearQuarry) {
        const id = `dep-${depSeq++}`;
        const dep = createDeposit(id, 'stone_quarry', cell.biome, { x: hub.pos.x - 32, z: hub.pos.z + 18 }, cellCoord.key, Math.max(0.5, prof.stoneDensity));
        dep.ownerFactionId = hub.factionId;
        dep.discoveredByFactionIds = hub.factionId ? [hub.factionId] : [];
        deposits.push(dep);
        cell.depositIds.push(id);
      }
    }

    // Seed real agricultural fields for grain-producing hubs
    const sp: SpeciesId = hub.foundingSpecies ?? 'human';
    if (sp !== 'undead' && (hub.productionRate.grain ?? 0) > 0) {
      const soil = defaultSoilForBiome(cell.biome);
      const clearingNeeded = prof.clearingCost > 0.6;
      const field: AgriculturalField = {
        id: `field-${hub.id}-1`,
        hubId: hub.id,
        pos: { x: Math.round(hub.pos.x + 22), z: Math.round(hub.pos.z + 18) },
        area: Math.max(1.5, Number((prof.arableSpace * 6.5).toFixed(1))),
        soilType: soil,
        fertility: cell.fertility,
        waterAccess: cell.moisture,
        clearingProgress: clearingNeeded ? 0.45 : 1,
        cropKind: soil === 'loam' ? 'wheat' : soil === 'clay' ? 'barley' : 'roots',
        workedByIds: [],
        condition: 0.9,
        yieldPerCycle: Number((2.5 * cell.fertility * Math.max(0.3, cell.moisture) * Math.max(0.35, prof.arableSpace)).toFixed(2)),
        totalHarvested: 0,
        fallowTicks: 0,
        status: clearingNeeded ? 'clearing' : cell.fertility < 0.25 ? 'poor_soil' : 'active',
      };
      fields.push(field);
    }

    // Initial alternative construction materials shaped by biome & culture
    altMaterialsByHub[hub.id] = {
      wood: Math.round(hub.stores.timber),
      stone: Math.round(hub.stores.stone),
      clay: Math.round(4 + prof.clayDensity * 14),
      straw: Math.round(3 + prof.arableSpace * 12),
      bone: sp === 'undead' || sp === 'orc' ? 14 : 2,
      metal: Math.round(1 + prof.ironDensity * 6),
      debris: sp === 'orc' ? 12 : 4,
    };
  }

  const eco: WorldEcologyState = {
    gridSize: ECOLOGY_GRID_SIZE,
    cellSize: ECOLOGY_CELL_SIZE,
    regions,
    deposits,
    fields,
    altMaterialsByHub,
    economicFlows: [],
    spatialQueriesCount: 0,
    depletionEventsCount: 0,
    substitutionsCount: 0,
    tradeCaravansTriggered: 0,
    lastEcologyTick: state.tick,
    lastEcologyMs: 0,
  };
  state.worldEcology = eco;
  return eco;
}

export function getRegionAt(state: WorldState, x: number, z: number): EcologyRegionCell {
  const eco = ensureWorldEcologyState(state);
  eco.spatialQueriesCount += 1;
  const { key } = cellCoordsForPos(x, z);
  return eco.regions[key];
}

export function getBiomeProfileAt(state: WorldState, x: number, z: number): BiomeProfile {
  return BIOME_PROFILES[getRegionAt(state, x, z).biome];
}

/**
 * Find nearby deposits of a specific kind strictly within radius (O(1) region window).
 */
export function findDepositsNear(
  state: WorldState,
  pos: Vec2,
  radius: number,
  kind?: DepositKind,
): ResourceDeposit[] {
  const eco = ensureWorldEcologyState(state);
  eco.spatialQueriesCount += 1;
  const cellSpan = Math.max(1, Math.ceil(radius / ECOLOGY_CELL_SIZE));
  const { cx, cz } = cellCoordsForPos(pos.x, pos.z);
  const idSet = new Set<string>();
  for (let dz = -cellSpan; dz <= cellSpan; dz++) {
    for (let dx = -cellSpan; dx <= cellSpan; dx++) {
      const rx = cx + dx;
      const rz = cz + dz;
      if (rx < 0 || rz < 0 || rx >= ECOLOGY_GRID_SIZE || rz >= ECOLOGY_GRID_SIZE) continue;
      const cell = eco.regions[regionKeyForCoords(rx, rz)];
      for (const did of cell.depositIds) idSet.add(did);
    }
  }
  return eco.deposits.filter(
    (d) =>
      idSet.has(d.id) &&
      (!kind || d.kind === kind) &&
      dist2(d.pos, pos) <= radius,
  );
}

/**
 * Real ecology-backed resource extraction replacing infinite free hub production.
 * Respects ablation flag resourceGeographyEnabled so ablation tests prove causal impact!
 */
export function extractHubResourcesFromEcology(
  state: WorldState,
  hub: SettlementHub,
  rawGrain: number,
  rawTimber: number,
  rawStone: number,
  dt: number,
): { grain: number; timber: number; stone: number; biome: BiomeKind; limited: boolean } {
  const eco = ensureWorldEcologyState(state);
  const region = getRegionAt(state, hub.pos.x, hub.pos.z);

  if (state.ablation.resourceGeographyEnabled === false) {
    return { grain: rawGrain * dt, timber: rawTimber * dt, stone: rawStone * dt, biome: region.biome, limited: false };
  }

  let grainOut = 0;
  let timberOut = 0;
  let stoneOut = 0;
  let limited = false;

  // Grain MUST come from real active agricultural fields (soil fertility, moisture, clearing!)
  if (rawGrain > 0) {
    const field = eco.fields.find((f) => f.hubId === hub.id);
    if (field && field.status === 'active') {
      const eff = field.fertility * Math.max(0.25, field.waterAccess) * field.condition;
      grainOut = rawGrain * dt * (0.45 + eff * 0.95);
      field.totalHarvested += grainOut;
      field.condition = clamp01(field.condition - dt * 0.0004);
      if (field.condition < 0.25) field.status = 'fallow';
    } else if (field && field.status === 'clearing') {
      field.clearingProgress = clamp01(field.clearingProgress + dt * 0.008);
      if (field.clearingProgress >= 1) field.status = 'active';
      grainOut = rawGrain * dt * 0.18;
      limited = true;
    } else {
      grainOut = rawGrain * dt * Math.max(0.08, region.fertility * 0.3);
      limited = true;
    }
  }

  // Timber MUST come from a real nearby non-depleted forest deposit!
  if (rawTimber > 0) {
    const forest = findDepositsNear(state, hub.pos, 600, 'forest').find((d) => d.stock > 0.2);
    if (forest) {
      const want = rawTimber * dt * (0.65 + region.timberIndex * 0.65);
      const take = Math.min(forest.stock, want);
      forest.stock -= take;
      forest.depletionLevel = clamp01(1 - forest.stock / Math.max(1, forest.maxStock));
      if (forest.stock <= 0.2) {
        forest.status = 'depleted';
        eco.depletionEventsCount += 1;
        pushFlow(eco, { tick: state.tick, kind: 'depletion', material: 'timber', amount: 0, fromId: forest.id, toId: hub.id, note: `Лес истощён: ${forest.name}` });
      } else if (forest.depletionLevel > 0.7) {
        forest.status = 'scarce';
      }
      region.timberIndex = clamp01(BIOME_PROFILES[region.biome].timberDensity * (1 - forest.depletionLevel * 0.75));
      timberOut = take;
    } else {
      limited = true;
    }
  }

  // Stone MUST come from a real nearby non-depleted stone quarry!
  if (rawStone > 0) {
    const quarry = findDepositsNear(state, hub.pos, 650, 'stone_quarry').find((d) => d.stock > 0.2);
    if (quarry) {
      const want = rawStone * dt * (0.6 + region.stoneIndex * 0.7);
      const take = Math.min(quarry.stock, want);
      quarry.stock -= take;
      quarry.depletionLevel = clamp01(1 - quarry.stock / Math.max(1, quarry.maxStock));
      if (quarry.stock <= 0.2) {
        quarry.status = 'depleted';
        eco.depletionEventsCount += 1;
        pushFlow(eco, { tick: state.tick, kind: 'depletion', material: 'stone', amount: 0, fromId: quarry.id, toId: hub.id, note: `Каменоломня истощена: ${quarry.name}` });
      } else if (quarry.depletionLevel > 0.7) {
        quarry.status = 'scarce';
      }
      region.stoneIndex = clamp01(BIOME_PROFILES[region.biome].stoneDensity * (1 - quarry.depletionLevel * 0.8));
      stoneOut = take;
    } else {
      limited = true;
    }
  }

  return { grain: grainOut, timber: timberOut, stone: stoneOut, biome: region.biome, limited };
}

/**
 * Evaluate clearing / establishing a new agricultural field at a specific world coordinate.
 * Enforces real soil, water & forest clearing constraints (never free instant farms anywhere!).
 */
export function attemptCreateAgriculturalField(
  state: WorldState,
  hub: SettlementHub,
  pos: Vec2,
  cropKind: AgriculturalField['cropKind'] = 'wheat',
): { ok: boolean; field?: AgriculturalField; reason: string } {
  const eco = ensureWorldEcologyState(state);
  const region = getRegionAt(state, pos.x, pos.z);
  const prof = BIOME_PROFILES[region.biome];

  if (region.biome === 'mountains' || region.fertility < 0.16) {
    return { ok: false, reason: `Неподходящая почва/рельеф (${prof.labelRu})` };
  }

  const needsClearing = prof.clearingCost >= 0.55;
  const field: AgriculturalField = {
    id: `field-${state.nextId++}`,
    hubId: hub.id,
    pos: { x: Math.round(pos.x), z: Math.round(pos.z) },
    area: Math.max(1, Number((prof.arableSpace * 5).toFixed(1))),
    soilType: defaultSoilForBiome(region.biome),
    fertility: region.fertility,
    waterAccess: region.moisture,
    clearingProgress: needsClearing ? 0.1 : 1,
    cropKind,
    workedByIds: [],
    condition: 0.92,
    yieldPerCycle: Number((2.2 * region.fertility * Math.max(0.25, region.moisture)).toFixed(2)),
    totalHarvested: 0,
    fallowTicks: 0,
    status: needsClearing ? 'clearing' : 'active',
  };
  eco.fields.push(field);

  // Clearing dense forest physically yields timber and shrinks arable restriction!
  if (needsClearing) {
    const forest = findDepositsNear(state, pos, 600, 'forest')[0];
    if (forest && forest.stock > 2) {
      const felled = Math.min(4, forest.stock);
      forest.stock -= felled;
      if (state.physicalEconomy && state.ablation?.physicalEconomyEnabled !== false) {
        const dist = Math.hypot(hub.pos.x - forest.pos.x, hub.pos.z - forest.pos.z);
        state.physicalEconomy.transfers.push({
          id: `tr-clr-${state.nextId++}`,
          hubId: hub.id,
          material: 'timber',
          amount: Number(felled.toFixed(2)),
          fromPos: { ...forest.pos },
          toPos: { ...hub.pos },
          currentPos: { ...forest.pos },
          sourceEntityId: forest.id,
          progress: 0,
          speed: dist > 1 ? 6.5 : 4.5,
          travelTicks: 0,
          status: 'in_transit',
          createdTick: state.tick,
        });
      } else {
        hub.stores.timber += felled;
      }
      pushFlow(eco, { tick: state.tick, kind: 'clearing', material: 'timber', amount: felled, fromId: forest.id, toId: hub.id, note: `Расчистка леса под поле (${prof.labelRu})` });
    }
  }
  return {
    ok: true,
    field,
    reason: needsClearing ? 'Требуется расчистка леса перед полной урожайностью' : 'Поле заложено на пригодной земле',
  };
}

/**
 * Alternative construction materials: timber-poor plains or stone-poor forests
 * can substitute clay, straw, bone, or debris with authentic labor/time overhead.
 */
export function resolveConstructionMaterials(
  state: WorldState,
  hub: SettlementHub,
  needTimber: number,
  needStone: number,
): { ok: boolean; substituted: boolean; laborMult: number; used: Partial<Record<AlternativeMaterialKind, number>>; reason: string } {
  const eco = ensureWorldEcologyState(state);
  const alt = (eco.altMaterialsByHub[hub.id] ??= {
    wood: 0,
    stone: 0,
    clay: 4,
    straw: 4,
    bone: 2,
    metal: 1,
    debris: 2,
  });
  const sp: SpeciesId = hub.foundingSpecies ?? 'human';
  const used: Partial<Record<AlternativeMaterialKind, number>> = {};
  let missingTimber = Math.max(0, needTimber - hub.stores.timber);
  let missingStone = Math.max(0, needStone - hub.stores.stone);
  let substituted = false;
  let laborMult = 1;

  if (missingTimber > 0) {
    const subs: AlternativeMaterialKind[] =
      sp === 'orc' ? ['bone', 'debris', 'clay'] : sp === 'undead' ? ['bone', 'debris'] : ['clay', 'straw'];
    for (const mat of subs) {
      if (missingTimber <= 0) break;
      const take = Math.min(missingTimber, alt[mat]);
      if (take > 0) {
        used[mat] = (used[mat] ?? 0) + take;
        missingTimber -= take;
        substituted = true;
        laborMult += 0.18;
      }
    }
  }

  if (missingStone > 0) {
    const subs: AlternativeMaterialKind[] =
      sp === 'orc' ? ['debris', 'bone', 'clay'] : sp === 'undead' ? ['bone', 'clay'] : ['clay', 'wood'];
    for (const mat of subs) {
      if (missingStone <= 0) break;
      const avail = mat === 'wood' ? Math.max(0, hub.stores.timber - needTimber) : alt[mat];
      const take = Math.min(missingStone, avail);
      if (take > 0) {
        used[mat] = (used[mat] ?? 0) + take;
        missingStone -= take;
        substituted = true;
        laborMult += 0.22;
      }
    }
  }

  if (missingTimber > 0 || missingStone > 0) {
    return {
      ok: false,
      substituted: false,
      laborMult: 1,
      used: {},
      reason: `Нехватка стройматериалов (дерево -${missingTimber.toFixed(0)}, камень -${missingStone.toFixed(0)})`,
    };
  }

  // Commit real deductions (strict material conservation!)
  const realTimberSpend = Math.min(hub.stores.timber, needTimber) + (used.wood ?? 0);
  const realStoneSpend = Math.min(hub.stores.stone, needStone);
  hub.stores.timber = Math.max(0, hub.stores.timber - realTimberSpend);
  hub.stores.stone = Math.max(0, hub.stores.stone - realStoneSpend);
  for (const [mat, amt] of Object.entries(used) as Array<[AlternativeMaterialKind, number]>) {
    if (mat === 'wood') continue;
    alt[mat] = Math.max(0, alt[mat] - amt);
  }
  if (substituted) {
    eco.substitutionsCount += 1;
    pushFlow(eco, {
      tick: state.tick,
      kind: 'substitution',
      material: Object.keys(used).join('+'),
      amount: Object.values(used).reduce((a, b) => a + b, 0),
      fromId: hub.id,
      toId: hub.id,
      note: `Замена дефицитных материалов (${sp})`,
    });
  }

  return {
    ok: true,
    substituted,
    laborMult: Number(laborMult.toFixed(2)),
    used,
    reason: substituted ? `Использованы заменители: ${Object.keys(used).join(', ')}` : 'Построено из основных материалов',
  };
}

/**
 * Local resource discovery (no global omniscience!) writing into actor/faction knowledge stores.
 */
export function discoverNearbyDeposits(state: WorldState, actorId: string, factionId: string, pos: Vec2, radius = 260): number {
  const eco = ensureWorldEcologyState(state);
  const found = findDepositsNear(state, pos, radius);
  const store = getOrCreateActorKnowledge(state, factionId);
  let newCount = 0;

  for (const dep of found) {
    if (!dep.discoveredByFactionIds.includes(factionId)) {
      dep.discoveredByFactionIds.push(factionId);
      newCount += 1;
    }
    recordKnowledgeEntry(store, {
      objectId: dep.id,
      objectKind: 'deposit',
      label: `${dep.name} (~${Math.round(dep.stock)} ед.)`,
      pos: { ...dep.pos },
      factionIdHint: dep.ownerFactionId,
      statusHint: dep.status === 'depleted' ? 'abandoned' : 'active',
      estimatedCount: Math.round(dep.stock),
      lastSeenTick: state.tick,
      receivedTick: state.tick,
      source: 'direct_observation',
      confidence: state.ablation.localResourceKnowledgeEnabled === false ? 1 : 0.85,
      distortion: state.ablation.localResourceKnowledgeEnabled === false ? 0 : 0.08,
      reporterId: actorId,
    });
  }
  return newCount;
}

/**
 * Periodic ecology tick: forest/water regeneration, fallow recovery,
 * local deposit discovery by living NPCs, and real RZX scarcity pressure.
 */
export function stepWorldEcology(state: WorldState): void {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const eco = ensureWorldEcologyState(state);

  // 1. Slow natural regeneration of renewable deposits (forests, springs, prey)
  for (const dep of eco.deposits) {
    if (dep.regenRate > 0 && dep.stock < dep.maxStock) {
      dep.stock = Math.min(dep.maxStock, dep.stock + dep.regenRate);
      dep.depletionLevel = clamp01(1 - dep.stock / Math.max(1, dep.maxStock));
      dep.status = dep.stock < dep.maxStock * 0.25 ? 'regenerating' : dep.stock > dep.maxStock * 0.72 ? 'abundant' : 'active';
    }
  }

  // 2. Agricultural field fallow recovery & soil maintenance
  for (const field of eco.fields) {
    if (field.status === 'fallow') {
      field.fallowTicks += 1;
      field.condition = clamp01(field.condition + 0.14);
      if (field.condition >= 0.78) {
        field.status = 'active';
        field.fallowTicks = 0;
      }
    }
  }

  // 3. Living NPCs locally perceive deposits around them (no omniscient scans!)
  const sampleActors = state.subjects.filter((s) => s.alive).slice(0, 18);
  for (const s of sampleActors) {
    discoverNearbyDeposits(state, s.id, s.factionId ?? 'faction-player', s.pos, 260);
  }

  // 4. Scarcity pressure feeds back into RZX limbic/material needs & inter-biome caravan triggers
  for (const hub of state.hubs) {
    const lowTimber = hub.stores.timber < 6;
    const lowStone = hub.stores.stone < 5;
    if (lowTimber || lowStone) {
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
      for (const r of residents.slice(0, 4)) {
        ingestCognitiveSignal(
          r,
          {
            kind: 'ResourceDeficit',
            tick: state.tick,
            intensity: 0.2,
            valence: -0.18,
            sourceId: hub.id,
            location: { ...hub.pos },
            summary: `Дефицит материалов в «${hub.name}»`,
          },
          state.ablation?.rzxLimbicEnabled !== false,
        );
      }
      // If another hub with surplus exists, record an authentic trade intent flow
      const partnerHub = state.hubs.find(
        (h) =>
          h.id !== hub.id &&
          ((lowTimber && h.stores.timber >= 14) || (lowStone && h.stores.stone >= 12)),
      );
      if (partnerHub && eco.economicFlows.filter((f) => f.kind === 'trade_caravan' && f.tick >= state.tick - 72).length < 4) {
        const mat = lowTimber && partnerHub.stores.timber >= 14 ? 'timber' : 'stone';
        const transfer = Math.min(2, mat === 'timber' ? partnerHub.stores.timber - 10 : partnerHub.stores.stone - 8);
        if (transfer > 0) {
          if (mat === 'timber') {
            partnerHub.stores.timber -= transfer;
          } else {
            partnerHub.stores.stone -= transfer;
          }
          if (state.physicalEconomy && state.ablation?.physicalEconomyEnabled !== false) {
            state.physicalEconomy.transfers.push({
              id: `tr-eco-${state.nextId++}`,
              hubId: hub.id,
              material: mat,
              amount: Number(transfer.toFixed(2)),
              fromPos: { ...partnerHub.pos },
              toPos: { ...hub.pos },
              currentPos: { ...partnerHub.pos },
              sourceEntityId: partnerHub.id,
              progress: 0,
              speed: 5.5,
              travelTicks: 0,
              status: 'in_transit',
              createdTick: state.tick,
            });
          } else if (mat === 'timber') {
            hub.stores.timber += transfer;
          } else {
            hub.stores.stone += transfer;
          }
          eco.tradeCaravansTriggered += 1;
          pushFlow(eco, {
            tick: state.tick,
            kind: 'trade_caravan',
            material: mat,
            amount: transfer,
            fromId: partnerHub.id,
            toId: hub.id,
            note: `Межбиомный обмен: ${mat} из «${partnerHub.name}» в «${hub.name}»`,
          });
        }
      }
    }
  }

  eco.lastEcologyTick = state.tick;
  eco.lastEcologyMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(3));
}

export function summarizeBiomes(state: WorldState): Array<{ biome: BiomeKind; labelRu: string; count: number; colorHex: string; avgTimber: number; avgStone: number; avgFertility: number }> {
  const eco = ensureWorldEcologyState(state);
  const acc: Partial<Record<BiomeKind, { count: number; timber: number; stone: number; fert: number }>> = {};
  for (const r of Object.values(eco.regions)) {
    const b = (acc[r.biome] ??= { count: 0, timber: 0, stone: 0, fert: 0 });
    b.count += 1;
    b.timber += r.timberIndex;
    b.stone += r.stoneIndex;
    b.fert += r.fertility;
  }
  return (Object.keys(acc) as BiomeKind[])
    .map((k) => {
      const a = acc[k]!;
      return {
        biome: k,
        labelRu: BIOME_PROFILES[k].labelRu,
        colorHex: BIOME_PROFILES[k].colorHex,
        count: a.count,
        avgTimber: Number((a.timber / a.count).toFixed(2)),
        avgStone: Number((a.stone / a.count).toFixed(2)),
        avgFertility: Number((a.fert / a.count).toFixed(2)),
      };
    })
    .sort((a, b) => b.count - a.count);
}
