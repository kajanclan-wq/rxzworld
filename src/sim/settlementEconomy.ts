/**
 * Autonomous Settlement Economy, Construction, Inventory, Crafting & Equipment Engine.
 *
 * Core principle:
 *   NPCs autonomously decide WHAT to build, craft, reserve, request, or contest
 *   based on physical needs, local knowledge, tools, inventories, social access,
 *   species/cultural traits, and RZX states. Abstract ruler orders shift motivation
 *   and obligations — they NEVER spawn buildings directly.
 *
 * Strict conservation:
 *   - No resources or items out of thin air.
 *   - Construction physically consumes materials and requires usable tools.
 *   - Raw grain without a mill gives 50% efficiency; mill -> flour (2×), kitchen/bakery -> cooked_food (2×),
 *     canteen provides service throughput capacity (never creates free nutrition).
 *   - Weapons & armor only grant combat bonuses when physically equipped in EquipmentLoadout.
 */

import { hashString } from './rzx';
import { ingestCognitiveSignal, requestNpcDirective } from './brainCore';
import {
  BUILDING_CATALOG,
  ITEM_CATALOG,
  RECIPE_CATALOG,
  RESOURCE_CATALOG,
  type EconomyResourceId,
  type EquipmentSlot,
  type ToolKind,
} from './settlementCatalogs';
import { EXTENDED_BUILDING_BY_ID } from './extendedCatalogs';
import type { SettlementHub, SpeciesId, Subject, Vec2, WorldState } from './types';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function detRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// ============================================================================
// 1. DOMAIN TYPES (Inventory, Storage, Construction, Crafting, Equipment, Orders)
// ============================================================================

export type ItemLifecycleState =
  | 'created'
  | 'unowned'
  | 'owned'
  | 'stored'
  | 'equipped'
  | 'carried'
  | 'in_use'
  | 'reserved'
  | 'offered_for_trade'
  | 'in_transit'
  | 'damaged'
  | 'under_repair'
  | 'modified'
  | 'dismantled'
  | 'destroyed'
  | 'consumed'
  | 'lost';

export interface ItemFourValues {
  utility: number; // 0..100
  exchange: number; // gold units
  symbolic: number; // 0..100
  socialPrestige: number; // 0..100
}

export interface InventoryItemInstance {
  instanceId: string;
  itemId: string;
  ownerId: string;
  quality: number; // 0.5..1.4
  durability: number;
  maxDurability: number;
  craftedBy?: string;
  createdTick: number;
  // Canonical material-culture fields (optional for backward compatibility)
  locationKind?: 'npc_inventory' | 'container' | 'hub_storage' | 'world_ground' | 'in_transit';
  containerInstanceId?: string;
  lifecycleState?: ItemLifecycleState;
  materialQuality?: number; // 0.5..1.5
  craftingQuality?: number; // 0.5..1.5
  ergonomics?: number; // 0..1
  cleanliness?: number; // 0..1
  ornamentation?: number; // 0..1
  rarity?: number; // 0..1
  values?: ItemFourValues;
  previousOwnerIds?: string[];
  provenanceNote?: string;
  stolenFlag?: boolean;
}

export interface EquipmentLoadout {
  weaponInstanceId?: string;
  offhandInstanceId?: string;
  armorInstanceId?: string;
  headwearInstanceId?: string;
  bodyClothingInstanceId?: string;
  legClothingInstanceId?: string;
  footwearInstanceId?: string;
  glovesInstanceId?: string;
  beltInstanceId?: string;
  cloakInstanceId?: string;
  jewelryInstanceId?: string;
  backContainerInstanceId?: string;
}

export interface NpcInventory {
  npcId: string;
  maxWeight: number;
  baseWeightCap?: number;
  baseSlotsCap?: number;
  maxSlots?: number;
  gold?: number; // conserved physical currency
  items: InventoryItemInstance[];
  resources: Partial<Record<EconomyResourceId, number>>;
  equipment: EquipmentLoadout;
  knownRecipes: string[];
  knownTech: string[];
}

export interface ResourceStack {
  resourceId: EconomyResourceId;
  amount: number;
  ownerFactionId?: string;
}

export interface InventoryAccessPolicy {
  hubId: string;
  minTrustForRare: number; // e.g. 0.48
  allowOpenGrain: boolean;
  allowGuardEquipment: boolean;
  restrictedResources: EconomyResourceId[];
  rationingActive: boolean;
}

export interface ResourceReservation {
  id: string;
  hubId: string;
  projectId: string;
  npcId: string;
  resourceId: EconomyResourceId;
  amount: number;
  createdTick: number;
  status: 'active' | 'consumed' | 'released' | 'contested';
}

export interface StorageBuilding {
  id: string;
  hubId: string;
  buildingType: string;
  capacity: number;
  pos: Vec2;
  condition: number; // 0..1
}

export interface SettlementInventory {
  hubId: string;
  capacity: number;
  stocks: Record<EconomyResourceId, number>; // synced with hub.stores for grain/timber/stone/water!
  items: InventoryItemInstance[]; // communal tools, weapons, armor
  storageBuildings: StorageBuilding[];
  accessPolicy: InventoryAccessPolicy;
  reservations: ResourceReservation[];
}

export interface MaterialLogEntry {
  id: string;
  tick: number;
  hubId: string;
  actorId?: string;
  kind: 'deposit' | 'withdraw' | 'craft' | 'consume' | 'transfer' | 'reserve' | 'deny' | 'steal' | 'appropriate' | 'wear' | 'repair' | 'build' | 'eat';
  resourceOrItem: string;
  amount: number;
  note: string;
}

export type ConstructionStatus =
  | 'proposed'
  | 'evaluated'
  | 'accepted'
  | 'rejected'
  | 'planned'
  | 'resource_gathering'
  | 'resource_transport'
  | 'site_preparation'
  | 'construction'
  | 'paused'
  | 'contested'
  | 'abandoned'
  | 'damaged'
  | 'completed'
  | 'operational'
  | 'maintenance'
  | 'ruined';

export interface ProjectCausalChain {
  need: string;
  perception: string;
  memoryOrKnowledge: string;
  rzxState: string;
  cardId?: string;
  intent: string;
  resourceRequest: string;
  projectNote: string;
  consequence?: string;
}

export interface ConstructionProject {
  projectId: string;
  hubId: string;
  buildingType: string;
  nameRu: string;
  location: Vec2;
  initiatorId: string;
  organizerId: string;
  participants: string[];
  authoritySource: 'autonomous_npc' | 'group' | 'ruler_order' | 'hub_leader' | 'institution';
  motivationSource: string;
  requiredResources: Partial<Record<EconomyResourceId, number>>;
  requiredTools: ToolKind[];
  requiredWork: number;
  availableResources: Partial<Record<EconomyResourceId, number>>;
  status: ConstructionStatus;
  progress: number; // 0..1
  workDone: number;
  priority: number; // 0..1
  createdAt: number;
  lastActivity: number;
  completionConditions: string[];
  pauseReason?: string;
  contestedWithProjectId?: string;
  condition: number; // 0..1 (for operational/damaged/ruined)
  causalChain: ProjectCausalChain;
  orderId?: string;
}

export type AbstractRulerOrderGoal =
  | 'more_grain'
  | 'more_food'
  | 'fortify'
  | 'more_weapons'
  | 'better_tools'
  | 'expand_storage'
  | 'increase_production'
  | 'protect_residents'
  | 'prepare_siege'
  | 'improve_army_supply';

export interface AbstractRulerOrder {
  id: string;
  hubId: string;
  goal: AbstractRulerOrderGoal;
  labelRu: string;
  issuedTick: number;
  active: boolean;
  urgency: number; // 0..1
  interpretedProjectIds: string[];
  notes: string[];
}

export interface SettlementNeedsSnapshot {
  hubId: string;
  foodUrgency: number;
  rawGrainOnlyIssue: boolean;
  missingMill: boolean;
  missingKitchenOrBakery: boolean;
  missingCanteen: boolean;
  canteenUtilization: number; // dinners needed / capacity
  storageUrgency: number;
  toolUrgency: number;
  weaponUrgency: number;
  defenseUrgency: number;
  housingUrgency: number;
  fuelUrgency: number;
  effectiveNutritionPerResident: number;
}

export interface SettlementEconomyTelemetry {
  projectsProposed: number;
  projectsCompleted: number;
  projectsContested: number;
  projectsPausedMissingTool: number;
  craftsCompleted: number;
  craftsFailed: number;
  toolsBroken: number;
  toolsRepaired: number;
  weaponsCrafted: number;
  accessDeniedCount: number;
  accessTheftCount: number;
  mealsServedCanteen: number;
  mealsEatenRaw: number;
  mealsEatenCooked: number;
  nonPhysicalBuiltCount: number; // TARGET: 0!
  autoWeaponsGranted: number; // TARGET: 0!
  freeProductionCount: number; // TARGET: 0!
}

export interface SettlementEconomyState {
  initialized: boolean;
  inventories: Record<string, NpcInventory>;
  settlementInventories: Record<string, SettlementInventory>;
  projects: ConstructionProject[];
  rulerOrders: AbstractRulerOrder[];
  materialLog: MaterialLogEntry[];
  telemetry: SettlementEconomyTelemetry;
  lastStepTick: number;
  lastProductionTick?: number;
  lastProposalTick?: number;
}

const ORDER_GOAL_LABELS: Record<AbstractRulerOrderGoal, string> = {
  more_grain: 'Нужно больше зерна',
  more_food: 'Нужно больше готовой пищи',
  fortify: 'Укрепить поселение',
  more_weapons: 'Нужно больше оружия',
  better_tools: 'Улучшить производство инструментов',
  expand_storage: 'Расширить хранилища',
  increase_production: 'Увеличить производственные возможности',
  protect_residents: 'Обеспечить защиту жителей',
  prepare_siege: 'Подготовиться к длительной осаде',
  improve_army_supply: 'Улучшить снабжение армии',
};

const ALL_RESOURCE_IDS: EconomyResourceId[] = Object.keys(RESOURCE_CATALOG) as EconomyResourceId[];

export function isSettlementEconomyEnabled(state: WorldState): boolean {
  return state.ablation?.settlementEconomyEnabled !== false;
}

export function isLegacyWeaponBonusEnabled(state: WorldState): boolean {
  return state.ablation?.legacyWeaponBonusesEnabled === true;
}

function emptyStocks(): Record<EconomyResourceId, number> {
  return {
    grain: 0,
    flour: 0,
    cooked_food: 0,
    timber: 0,
    planks: 0,
    stone: 0,
    stone_blocks: 0,
    ore: 0,
    metal: 0,
    fuel: 0,
    water: 0,
  };
}

function emptyTelemetry(): SettlementEconomyTelemetry {
  return {
    projectsProposed: 0,
    projectsCompleted: 0,
    projectsContested: 0,
    projectsPausedMissingTool: 0,
    craftsCompleted: 0,
    craftsFailed: 0,
    toolsBroken: 0,
    toolsRepaired: 0,
    weaponsCrafted: 0,
    accessDeniedCount: 0,
    accessTheftCount: 0,
    mealsServedCanteen: 0,
    mealsEatenRaw: 0,
    mealsEatenCooked: 0,
    nonPhysicalBuiltCount: 0,
    autoWeaponsGranted: 0,
    freeProductionCount: 0,
  };
}

function pushMatLog(se: SettlementEconomyState, entry: Omit<MaterialLogEntry, 'id'>): void {
  se.materialLog.push({ id: `mlog-${se.materialLog.length + 1}`, ...entry });
  if (se.materialLog.length > 260) se.materialLog = se.materialLog.slice(-180);
}

function syncHubStoresIntoSettlement(hub: SettlementHub, si: SettlementInventory): void {
  si.stocks.grain = Number(Math.max(0, hub.stores.grain).toFixed(2));
  si.stocks.timber = Number(Math.max(0, hub.stores.timber).toFixed(2));
  si.stocks.stone = Number(Math.max(0, hub.stores.stone).toFixed(2));
  si.stocks.water = Number(Math.max(0, hub.stores.water).toFixed(2));
}

function syncSettlementIntoHubStores(hub: SettlementHub, si: SettlementInventory): void {
  hub.stores.grain = Number(Math.max(0, si.stocks.grain).toFixed(2));
  hub.stores.timber = Number(Math.max(0, si.stocks.timber).toFixed(2));
  hub.stores.stone = Number(Math.max(0, si.stocks.stone).toFixed(2));
  hub.stores.water = Number(Math.max(0, si.stocks.water).toFixed(2));
}

export function createItemInstance(
  state: WorldState,
  itemId: string,
  ownerId: string,
  quality = 1.0,
  craftedBy?: string,
): InventoryItemInstance {
  const def = ITEM_CATALOG[itemId];
  const q = Number(Math.max(0.5, Math.min(1.4, quality)).toFixed(2));
  const maxDur = Math.round((def?.maxDurability ?? 50) * Math.max(0.7, q));
  const lux = def?.luxuryLevel ?? 0.1;
  return {
    instanceId: `item-${state.nextId++}`,
    itemId,
    ownerId,
    quality: q,
    durability: maxDur,
    maxDurability: maxDur,
    craftedBy,
    createdTick: state.tick,
    locationKind: 'npc_inventory',
    lifecycleState: craftedBy ? 'created' : 'owned',
    materialQuality: q,
    craftingQuality: q,
    ergonomics: Number(clamp01(0.55 + (q - 0.8) * 0.4).toFixed(2)),
    cleanliness: 0.9,
    ornamentation: lux,
    rarity: Number(clamp01(lux * 0.7 + (def?.material === 'iron' ? 0.25 : 0.05)).toFixed(2)),
    values: {
      utility: Math.round((def?.baseUtility ?? 45) * q),
      exchange: Number(((def?.baseExchangeValue ?? 6) * q).toFixed(1)),
      symbolic: Math.round(def?.baseSymbolic ?? (craftedBy ? 18 : 6)),
      socialPrestige: Math.round((def?.basePrestige ?? Math.round(lux * 80)) * (0.75 + q * 0.25)),
    },
    previousOwnerIds: [],
    provenanceNote: craftedBy ? `создано ${craftedBy} (t=${state.tick})` : `инициализировано (t=${state.tick})`,
  };
}

function defaultRecipesForRole(role: string, species: SpeciesId): string[] {
  const base = Object.values(RECIPE_CATALOG).filter((r) => r.defaultKnownByAll).map((r) => r.recipeId);
  const r = role.toLowerCase();
  if (r.includes('кузн') || r.includes('мастер') || r.includes('оруж')) {
    base.push('craft_metal_parts', 'craft_builder_hammer', 'craft_axe', 'craft_pickaxe', 'craft_hand_saw', 'craft_iron_sword', 'craft_war_axe', 'craft_iron_mail', 'proc_metal');
  }
  if (species === 'elf' && !base.includes('craft_hand_saw')) base.push('craft_hand_saw');
  if (species === 'orc' && !base.includes('craft_wooden_club')) base.push('craft_wooden_club');
  return Array.from(new Set(base));
}

function defaultTechForHub(hub: SettlementHub): string[] {
  const tech = ['basic', 'carpentry', 'milling', 'baking', 'masonry'];
  if (hub.kind === 'keep' || hub.kind === 'rival-keep' || (hub.workshopLevel ?? 0) > 0.5) {
    tech.push('smithing', 'smelting', 'weaponry', 'armoring', 'medicine');
  }
  return tech;
}

export function getSettlementEconomy(state: WorldState): SettlementEconomyState {
  if (state.settlementEconomy && (state.settlementEconomy as unknown as SettlementEconomyState).initialized) {
    return state.settlementEconomy as unknown as SettlementEconomyState;
  }
  return ensureSettlementEconomy(state);
}

export function ensureSettlementEconomy(state: WorldState): SettlementEconomyState {
  const existing = state.settlementEconomy as unknown as SettlementEconomyState | undefined;
  if (existing && existing.initialized) {
    // Re-sync stocks with hub.stores and ensure any newly spawned hubs/NPCs are registered
    for (const hub of state.hubs) {
      if (!existing.settlementInventories[hub.id]) {
        initSettlementInventory(state, existing, hub);
      } else {
        syncHubStoresIntoSettlement(hub, existing.settlementInventories[hub.id]);
      }
    }
    for (const s of state.subjects) {
      if (s.alive && !existing.inventories[s.id]) {
        initNpcInventory(state, existing, s);
      }
    }
    return existing;
  }

  const se: SettlementEconomyState = {
    initialized: true,
    inventories: {},
    settlementInventories: {},
    projects: [],
    rulerOrders: [],
    materialLog: [],
    telemetry: emptyTelemetry(),
    lastStepTick: state.tick,
  };

  for (const hub of state.hubs) {
    initSettlementInventory(state, se, hub);
    seedStarterOperationalBuildings(state, se, hub);
  }
  for (const s of state.subjects) {
    if (s.alive) initNpcInventory(state, se, s);
  }

  state.settlementEconomy = se as unknown as Record<string, unknown>;
  return se;
}

function initSettlementInventory(state: WorldState, se: SettlementEconomyState, hub: SettlementHub): void {
  const stocks = emptyStocks();
  stocks.grain = Number(Math.max(0, hub.stores.grain).toFixed(2));
  stocks.timber = Number(Math.max(0, hub.stores.timber).toFixed(2));
  stocks.stone = Number(Math.max(0, hub.stores.stone).toFixed(2));
  stocks.water = Number(Math.max(0, hub.stores.water).toFixed(2));
  // Modest realistic secondary starter materials derived from hub role (zero infinite stock!)
  stocks.fuel = hub.kind === 'timber-camp' || hub.kind === 'keep' || hub.kind === 'rival-keep' ? 14 : 6;
  stocks.ore = hub.kind === 'quarry' ? 12 : hub.kind === 'keep' || hub.kind === 'rival-keep' ? 6 : 2;
  stocks.metal = hub.kind === 'keep' || hub.kind === 'rival-keep' ? 5 : 1;
  stocks.flour = hub.kind === 'hamlet' || hub.kind === 'keep' ? 6 : 2;
  stocks.cooked_food = hub.kind === 'keep' || hub.kind === 'hamlet' ? 8 : 3;

  const communalItems: InventoryItemInstance[] = [];
  const starterTools: string[] = ['wooden_mallet', 'farm_tool', 'axe', 'shovel'];
  if (hub.kind === 'keep' || hub.kind === 'rival-keep' || hub.kind === 'quarry') {
    starterTools.push('builder_hammer', 'pickaxe', 'hand_saw', 'chisel', 'smith_tools');
  }
  for (const tid of starterTools) {
    communalItems.push(createItemInstance(state, tid, hub.id, 0.95));
  }

  se.settlementInventories[hub.id] = {
    hubId: hub.id,
    capacity: hub.kind === 'keep' || hub.kind === 'rival-keep' ? 520 : 320,
    stocks,
    items: communalItems,
    storageBuildings: [
      {
        id: `stor-init-${hub.id}`,
        hubId: hub.id,
        buildingType: hub.kind === 'hamlet' ? 'granary' : 'warehouse',
        capacity: hub.kind === 'keep' || hub.kind === 'rival-keep' ? 280 : 160,
        pos: { x: hub.pos.x + 5, z: hub.pos.z - 4 },
        condition: 1,
      },
    ],
    accessPolicy: {
      hubId: hub.id,
      minTrustForRare: 0.42,
      allowOpenGrain: true,
      allowGuardEquipment: true,
      restrictedResources: ['metal', 'ore'],
      rationingActive: false,
    },
    reservations: [],
  };
}

function initNpcInventory(state: WorldState, se: SettlementEconomyState, npc: Subject): void {
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const role = npc.observedTendency ?? npc.silhouette ?? '';
  const baseWeightCap = sp === 'orc' ? 18 : sp === 'elf' ? 13 : 15;
  const baseSlotsCap = 4;
  const inv: NpcInventory = {
    npcId: npc.id,
    maxWeight: baseWeightCap,
    baseWeightCap,
    baseSlotsCap,
    maxSlots: baseSlotsCap,
    // Small conservative baseline coin pouch (zero windfall riches!)
    gold: sp === 'undead' ? 0 : npc.silhouette === 'advisor' ? 14 : npc.silhouette === 'courier' ? 8 : 5,
    items: [],
    resources: {},
    equipment: {},
    knownRecipes: defaultRecipesForRole(role, sp),
    knownTech: npc.homeHubId ? defaultTechForHub(state.hubs.find((h) => h.id === npc.homeHubId) ?? state.hubs[0]) : ['basic'],
  };

  // Primitive species-appropriate baseline clothing (NO free backpacks, NO free advanced tools/weapons!)
  if (sp === 'undead') {
    const hood = createItemInstance(state, 'cloth_hood', npc.id, 0.72);
    hood.provenanceNote = 'стартовое облачение (нежить)';
    hood.lifecycleState = 'equipped';
    hood.locationKind = 'npc_inventory';
    inv.items.push(hood);
    inv.equipment.headwearInstanceId = hood.instanceId;
  } else {
    const tunic = createItemInstance(state, 'primitive_tunic', npc.id, sp === 'elf' ? 0.92 : 0.8);
    tunic.provenanceNote = `стартовая примитивная одежда (${sp})`;
    tunic.lifecycleState = 'equipped';
    tunic.locationKind = 'npc_inventory';
    inv.items.push(tunic);
    inv.equipment.bodyClothingInstanceId = tunic.instanceId;
    if (sp !== 'orc') {
      const sandals = createItemInstance(state, 'simple_sandals', npc.id, 0.8);
      sandals.provenanceNote = `стартовая обувь (${sp})`;
      sandals.lifecycleState = 'equipped';
      sandals.locationKind = 'npc_inventory';
      inv.items.push(sandals);
      inv.equipment.footwearInstanceId = sandals.instanceId;
    }
  }

  // No automatic weapons granted for military role! Only simple personal mallet for craft silhouettes.
  if (npc.silhouette === 'guard' || role.includes('охран')) {
    inv.knownRecipes.push('craft_wooden_spear');
  } else if (role.includes('плот') || role.includes('кузн') || role.includes('камн')) {
    const mallet = createItemInstance(state, 'wooden_mallet', npc.id, 0.9);
    mallet.provenanceNote = 'стартовый простой инструмент ремесла';
    mallet.lifecycleState = 'carried';
    mallet.locationKind = 'npc_inventory';
    inv.items.push(mallet);
  }
  syncNpcEffectiveCapacity(inv);
  se.inventories[npc.id] = inv;
}

function seedStarterOperationalBuildings(state: WorldState, se: SettlementEconomyState, hub: SettlementHub): void {
  const starterTypes: string[] = [];
  if (hub.kind === 'keep' || hub.kind === 'rival-keep') starterTypes.push('warehouse', 'primitive_workshop', 'kitchen');
  else if (hub.kind === 'hamlet') starterTypes.push('granary');
  else if (hub.kind === 'timber-camp') starterTypes.push('forest_camp');
  else if (hub.kind === 'quarry') starterTypes.push('quarry_site');

  starterTypes.forEach((bType, idx) => {
    const def = BUILDING_CATALOG[bType];
    if (!def) return;
    const ang = idx * 2.1 + hashString(hub.id) * 0.1;
    const loc = {
      x: Number((hub.pos.x + Math.cos(ang) * (hub.radius * 0.65 + 4)).toFixed(1)),
      z: Number((hub.pos.z + Math.sin(ang) * (hub.radius * 0.65 + 4)).toFixed(1)),
    };
    se.projects.push({
      projectId: `proj-init-${hub.id}-${bType}`,
      hubId: hub.id,
      buildingType: bType,
      nameRu: def.nameRu,
      location: loc,
      initiatorId: hub.id,
      organizerId: hub.id,
      participants: [],
      authoritySource: 'institution',
      motivationSource: 'историческая инфраструктура поселения',
      requiredResources: { ...def.cost },
      requiredTools: [...def.requiredTools],
      requiredWork: def.requiredWork,
      availableResources: { ...def.cost },
      status: 'operational',
      progress: 1,
      workDone: def.requiredWork,
      priority: 0.5,
      createdAt: 0,
      lastActivity: 0,
      completionConditions: ['построено'],
      condition: 0.95,
      causalChain: {
        need: 'базовая инфраструктура поселения',
        perception: 'существует с основания поселения',
        memoryOrKnowledge: def.requiredKnowledge ?? 'basic',
        rzxState: 'baseline',
        intent: `поддерживать ${def.nameRu}`,
        resourceRequest: 'закрыто при основании',
        projectNote: 'стартовый действующий объект',
      },
    });
  });
}

// ============================================================================
// 2. INVENTORY, WEIGHT, STORAGE ACCESS POLICY & TRANSFERS
// ============================================================================

export function computeNpcCarriedWeight(inv: NpcInventory): number {
  let total = 0;
  for (const item of inv.items) total += ITEM_CATALOG[item.itemId]?.weight ?? 1;
  for (const [r, amt] of Object.entries(inv.resources)) {
    total += (RESOURCE_CATALOG[r as EconomyResourceId]?.unitWeight ?? 1) * (amt ?? 0);
  }
  return Number(total.toFixed(2));
}

export function evaluateStorageAccess(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
  resourceId: EconomyResourceId,
  amount: number,
): { decision: 'allow' | 'request' | 'deny' | 'appropriate' | 'steal'; reason: string } {
  const se = getSettlementEconomy(state);
  const si = se.settlementInventories[hub.id];
  if (!si) return { decision: 'deny', reason: 'хранилище отсутствует' };
  const avail = si.stocks[resourceId] ?? 0;
  if (avail < amount) return { decision: 'deny', reason: `недостаточно ${RESOURCE_CATALOG[resourceId].nameRu}` };

  const policy = si.accessPolicy;
  const isRestricted = policy.restrictedResources.includes(resourceId);
  const trust = npc.loyalty ?? 0.65;
  const isLeader = hub.leaderId === npc.id || npc.silhouette === 'advisor';
  const hungry = npc.energy < 0.35;
  const highTension = (npc.disobedienceScore ?? 0) > 0.45 || npc.rzx.limbic.threat > 0.62;
  const species = npc.species ?? npc.biology?.species ?? 'human';

  if (isLeader) return { decision: 'allow', reason: 'полномочия руководителя' };

  if (isRestricted && trust < policy.minTrustForRare) {
    if (highTension && (species === 'orc' || (npc.disobedienceScore ?? 0) > 0.55)) {
      return { decision: 'appropriate', reason: 'низкое доверие, присвоение ресурса из-за конфликта' };
    }
    return { decision: 'deny', reason: `ограниченный ресурс (${RESOURCE_CATALOG[resourceId].nameRu}), недостаточно доверия` };
  }

  if (policy.rationingActive && (resourceId === 'grain' || resourceId === 'cooked_food') && !hungry) {
    if ((npc.disobedienceScore ?? 0) > 0.5) {
      return { decision: 'steal', reason: 'нарушение пайка при высоком недовольстве' };
    }
    return { decision: 'deny', reason: 'действует рационирование' };
  }

  if (!policy.allowOpenGrain && resourceId === 'grain' && trust < 0.45) {
    return hungry ? { decision: 'steal', reason: 'голод вынудил взять зерно без разрешения' } : { decision: 'request', reason: 'нужен запрос руководителю' };
  }

  return { decision: 'allow', reason: 'разрешено политикой поселения' };
}

export function withdrawFromSettlementToNpc(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
  resourceId: EconomyResourceId,
  amount: number,
  bypassPolicy = false,
): { ok: boolean; taken: number; decision: string; reason: string } {
  const se = getSettlementEconomy(state);
  const si = se.settlementInventories[hub.id];
  const inv = se.inventories[npc.id];
  if (!si || !inv || amount <= 0) return { ok: false, taken: 0, decision: 'deny', reason: 'недоступный инвентарь' };
  syncHubStoresIntoSettlement(hub, si);

  if (!bypassPolicy) {
    const access = evaluateStorageAccess(state, npc, hub, resourceId, amount);
    if (access.decision === 'deny' || access.decision === 'request') {
      se.telemetry.accessDeniedCount += 1;
      pushMatLog(se, { tick: state.tick, hubId: hub.id, actorId: npc.id, kind: 'deny', resourceOrItem: resourceId, amount, note: access.reason });
      return { ok: false, taken: 0, decision: access.decision, reason: access.reason };
    }
    if (access.decision === 'steal' || access.decision === 'appropriate') {
      se.telemetry.accessTheftCount += 1;
      pushMatLog(se, { tick: state.tick, hubId: hub.id, actorId: npc.id, kind: access.decision, resourceOrItem: resourceId, amount, note: access.reason });
    }
  }

  const unitW = RESOURCE_CATALOG[resourceId].unitWeight;
  const freeWeight = Math.max(0, inv.maxWeight - computeNpcCarriedWeight(inv));
  const maxByWeight = unitW > 0 ? Math.floor((freeWeight / unitW) * 100) / 100 : amount;
  const taken = Number(Math.min(si.stocks[resourceId] ?? 0, amount, maxByWeight).toFixed(2));
  if (taken <= 0) {
    return { ok: false, taken: 0, decision: 'deny', reason: 'перегруз личного инвентаря' };
  }

  si.stocks[resourceId] = Number(((si.stocks[resourceId] ?? 0) - taken).toFixed(2));
  inv.resources[resourceId] = Number(((inv.resources[resourceId] ?? 0) + taken).toFixed(2));
  syncSettlementIntoHubStores(hub, si);
  pushMatLog(se, { tick: state.tick, hubId: hub.id, actorId: npc.id, kind: 'withdraw', resourceOrItem: resourceId, amount: taken, note: `взято ${npc.name}` });
  return { ok: true, taken, decision: 'allow', reason: 'выдано' };
}

export function depositFromNpcToSettlement(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
  resourceId: EconomyResourceId,
  amount: number,
): number {
  const se = getSettlementEconomy(state);
  const si = se.settlementInventories[hub.id];
  const inv = se.inventories[npc.id];
  if (!si || !inv) return 0;
  const have = inv.resources[resourceId] ?? 0;
  const put = Number(Math.min(have, amount).toFixed(2));
  if (put <= 0) return 0;
  inv.resources[resourceId] = Number((have - put).toFixed(2));
  si.stocks[resourceId] = Number(((si.stocks[resourceId] ?? 0) + put).toFixed(2));
  syncSettlementIntoHubStores(hub, si);
  pushMatLog(se, { tick: state.tick, hubId: hub.id, actorId: npc.id, kind: 'deposit', resourceOrItem: resourceId, amount: put, note: `сдано ${npc.name}` });
  return put;
}

export function syncNpcEffectiveCapacity(inv: NpcInventory): { maxWeight: number; maxSlots: number } {
  let maxWeight = inv.baseWeightCap ?? inv.maxWeight ?? 15;
  let maxSlots = inv.baseSlotsCap ?? 4;
  const equippedIds = Object.values(inv.equipment).filter((v): v is string => Boolean(v));
  for (const id of equippedIds) {
    const inst = inv.items.find((i) => i.instanceId === id && i.durability > 0);
    if (!inst) continue;
    const def = ITEM_CATALOG[inst.itemId];
    if (!def) continue;
    if (def.capacityWeightBonus) maxWeight += def.capacityWeightBonus;
    if (def.capacitySlotsBonus) maxSlots += def.capacitySlotsBonus;
  }
  inv.maxWeight = Number(maxWeight.toFixed(1));
  inv.maxSlots = maxSlots;
  return { maxWeight: inv.maxWeight, maxSlots: inv.maxSlots };
}

export function getEquipmentSlotKey(slot: EquipmentSlot): keyof EquipmentLoadout {
  switch (slot) {
    case 'weapon': return 'weaponInstanceId';
    case 'offhand': return 'offhandInstanceId';
    case 'armor': return 'armorInstanceId';
    case 'headwear': return 'headwearInstanceId';
    case 'bodyClothing': return 'bodyClothingInstanceId';
    case 'legClothing': return 'legClothingInstanceId';
    case 'footwear': return 'footwearInstanceId';
    case 'gloves': return 'glovesInstanceId';
    case 'belt': return 'beltInstanceId';
    case 'cloak': return 'cloakInstanceId';
    case 'jewelry': return 'jewelryInstanceId';
    case 'backContainer': return 'backContainerInstanceId';
  }
}

export function isItemEquipped(inv: NpcInventory, instanceId: string): boolean {
  return Object.values(inv.equipment).includes(instanceId);
}

/**
 * Removes an item from any worn equipment slot AND releases any nested container references
 * without ever deleting contained items (authoritative containment invariant).
 */
export function unequipItemToInventory(state: WorldState, npcId: string, instanceId: string): { ok: boolean; spilledItemIds: string[] } {
  const se = getSettlementEconomy(state);
  const inv = se.inventories[npcId];
  if (!inv) return { ok: false, spilledItemIds: [] };
  let removed = false;
  for (const key of Object.keys(inv.equipment) as Array<keyof EquipmentLoadout>) {
    if (inv.equipment[key] === instanceId) {
      inv.equipment[key] = undefined;
      removed = true;
    }
  }
  const inst = inv.items.find((i) => i.instanceId === instanceId);
  if (inst && removed) {
    inst.lifecycleState = inst.durability > 0 ? 'carried' : 'damaged';
    inst.locationKind = 'npc_inventory';
  }
  const spilledItemIds: string[] = [];
  // Any item physically inside the removed container keeps existing cleanly (re-linked to npc_inventory)
  for (const child of inv.items) {
    if (child.containerInstanceId === instanceId) {
      child.containerInstanceId = undefined;
      child.locationKind = 'npc_inventory';
      spilledItemIds.push(child.instanceId);
    }
  }
  syncNpcEffectiveCapacity(inv);
  return { ok: removed, spilledItemIds };
}

export function transferItemBetweenNpcs(
  state: WorldState,
  fromId: string,
  toId: string,
  instanceId: string,
): boolean {
  const se = getSettlementEconomy(state);
  const fromNpc = se.inventories[fromId];
  const fromHub = se.settlementInventories[fromId];
  const toNpc = se.inventories[toId];
  const toHub = se.settlementInventories[toId];
  const sourceList = fromNpc?.items ?? fromHub?.items;
  const destList = toNpc?.items ?? toHub?.items;
  if (!sourceList || !destList) return false;
  const idx = sourceList.findIndex((i) => i.instanceId === instanceId);
  if (idx < 0) return false;
  const [item] = sourceList.splice(idx, 1);
  // Unequip from giver if equipped in ANY slot & safely release any nested container children
  if (fromNpc) {
    for (const key of Object.keys(fromNpc.equipment) as Array<keyof EquipmentLoadout>) {
      if (fromNpc.equipment[key] === item.instanceId) fromNpc.equipment[key] = undefined;
    }
    for (const child of fromNpc.items) {
      if (child.containerInstanceId === item.instanceId) {
        child.containerInstanceId = undefined;
        child.locationKind = 'npc_inventory';
      }
    }
    syncNpcEffectiveCapacity(fromNpc);
  }
  item.previousOwnerIds = [...(item.previousOwnerIds ?? []), item.ownerId].slice(-8);
  item.ownerId = toId;
  item.containerInstanceId = undefined;
  item.locationKind = toNpc ? 'npc_inventory' : 'hub_storage';
  item.lifecycleState = toNpc ? 'carried' : 'stored';
  destList.push(item);
  if (toNpc) syncNpcEffectiveCapacity(toNpc);
  pushMatLog(se, { tick: state.tick, hubId: toHub?.hubId ?? fromHub?.hubId ?? 'world', actorId: toId, kind: 'transfer', resourceOrItem: item.itemId, amount: 1, note: `передача предмета ${fromId} -> ${toId}` });
  return true;
}

// ============================================================================
// 3. TOOLS, DURABILITY, REPAIR & REAL EQUIPMENT / WEAPONS
// ============================================================================

export function findUsableToolForWork(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
  toolKind: ToolKind,
): { item: InventoryItemInstance; source: 'npc' | 'hub' } | null {
  const se = getSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  if (inv) {
    const own = inv.items.find((i) => ITEM_CATALOG[i.itemId]?.toolKind === toolKind && i.durability > 0);
    if (own) return { item: own, source: 'npc' };
  }
  const si = se.settlementInventories[hub.id];
  if (si) {
    const hubTool = si.items.find((i) => ITEM_CATALOG[i.itemId]?.toolKind === toolKind && i.durability > 0);
    if (hubTool) return { item: hubTool, source: 'hub' };
  }
  return null;
}

export function damageItemDurability(
  se: SettlementEconomyState,
  tick: number,
  hubId: string,
  item: InventoryItemInstance,
  wear: number,
): boolean {
  if (wear <= 0) return false;
  item.durability = Math.max(0, Number((item.durability - wear).toFixed(1)));
  if (item.durability <= 0) {
    item.lifecycleState = 'damaged';
    const ownerInv = se.inventories[item.ownerId];
    if (ownerInv) {
      for (const child of ownerInv.items) {
        if (child.containerInstanceId === item.instanceId) {
          child.containerInstanceId = undefined;
          child.locationKind = 'npc_inventory';
        }
      }
      syncNpcEffectiveCapacity(ownerInv);
    }
    se.telemetry.toolsBroken += 1;
    pushMatLog(se, { tick, hubId, kind: 'wear', resourceOrItem: item.itemId, amount: wear, note: 'предмет сломан' });
    return true;
  }
  return false;
}

export function repairItem(
  state: WorldState,
  hub: SettlementHub,
  item: InventoryItemInstance,
): { ok: boolean; reason: string } {
  const se = getSettlementEconomy(state);
  const si = se.settlementInventories[hub.id];
  if (!si) return { ok: false, reason: 'нет склада' };
  const def = ITEM_CATALOG[item.itemId];
  const mat: EconomyResourceId = def?.material === 'iron' ? 'metal' : 'timber';
  if ((si.stocks[mat] ?? 0) < 0.5) return { ok: false, reason: `недостаточно ${RESOURCE_CATALOG[mat].nameRu} для ремонта` };
  si.stocks[mat] = Number(((si.stocks[mat] ?? 0) - 0.5).toFixed(2));
  syncSettlementIntoHubStores(hub, si);
  item.durability = item.maxDurability;
  se.telemetry.toolsRepaired += 1;
  pushMatLog(se, { tick: state.tick, hubId: hub.id, kind: 'repair', resourceOrItem: item.itemId, amount: 1, note: 'предмет отремонтирован' });
  return { ok: true, reason: 'отремонтировано' };
}

export function equipItemFromInventory(
  state: WorldState,
  npcId: string,
  instanceId: string,
): { ok: boolean; slot?: EquipmentSlot; reason: string } {
  const se = getSettlementEconomy(state);
  const inv = se.inventories[npcId];
  if (!inv) return { ok: false, reason: 'нет инвентаря' };
  const item = inv.items.find((i) => i.instanceId === instanceId && i.durability > 0);
  if (!item) return { ok: false, reason: 'предмет отсутствует или сломан' };
  const def = ITEM_CATALOG[item.itemId];
  if (!def?.slot) return { ok: false, reason: 'предмет нельзя экипировать' };
  const slotKey = getEquipmentSlotKey(def.slot);
  const prevId = inv.equipment[slotKey];
  if (prevId && prevId !== item.instanceId) {
    const prev = inv.items.find((i) => i.instanceId === prevId);
    if (prev) prev.lifecycleState = 'carried';
  }
  inv.equipment[slotKey] = item.instanceId;
  item.lifecycleState = 'equipped';
  item.locationKind = 'npc_inventory';
  item.containerInstanceId = undefined;
  syncNpcEffectiveCapacity(inv);
  return { ok: true, slot: def.slot, reason: `экипировано: ${def.nameRu}` };
}

/**
 * Returns real physical combat bonuses from ACTUAL equipped items ONLY.
 * Zero hidden bonuses from military roles or abstract hub.stores.tools!
 */
export function getEquippedCombatBonuses(
  state: WorldState,
  npc: Subject,
): { damageBonus: number; defenseBonus: number; weaponItem: InventoryItemInstance | null; armorItem: InventoryItemInstance | null; armed: boolean } {
  const se = state.settlementEconomy as unknown as SettlementEconomyState | undefined;
  const inv = se?.inventories[npc.id];
  if (!inv) return { damageBonus: 0, defenseBonus: 0, weaponItem: null, armorItem: null, armed: false };

  let damageBonus = 0;
  let defenseBonus = 0;
  let weaponItem: InventoryItemInstance | null = null;
  let armorItem: InventoryItemInstance | null = null;

  if (inv.equipment.weaponInstanceId) {
    const w = inv.items.find((i) => i.instanceId === inv.equipment.weaponInstanceId && i.durability > 0);
    if (w) {
      const def = ITEM_CATALOG[w.itemId];
      damageBonus = (def?.damageBonus ?? 0) * w.quality;
      weaponItem = w;
    }
  }
  if (inv.equipment.offhandInstanceId) {
    const oh = inv.items.find((i) => i.instanceId === inv.equipment.offhandInstanceId && i.durability > 0);
    if (oh) defenseBonus += (ITEM_CATALOG[oh.itemId]?.defenseBonus ?? 0) * oh.quality;
  }
  if (inv.equipment.armorInstanceId) {
    const ar = inv.items.find((i) => i.instanceId === inv.equipment.armorInstanceId && i.durability > 0);
    if (ar) {
      defenseBonus += (ITEM_CATALOG[ar.itemId]?.defenseBonus ?? 0) * ar.quality;
      armorItem = ar;
    }
  }
  return {
    damageBonus: Number(damageBonus.toFixed(2)),
    defenseBonus: Math.min(0.48, Number(defenseBonus.toFixed(3))),
    weaponItem,
    armorItem,
    armed: weaponItem !== null,
  };
}

export function wearEquippedGear(state: WorldState, npc: Subject, wear = 2.0): void {
  const se = state.settlementEconomy as unknown as SettlementEconomyState | undefined;
  if (!se) return;
  const bon = getEquippedCombatBonuses(state, npc);
  if (bon.weaponItem) damageItemDurability(se, state.tick, npc.homeHubId, bon.weaponItem, wear);
  if (bon.armorItem) damageItemDurability(se, state.tick, npc.homeHubId, bon.armorItem, wear * 0.8);
}

// ============================================================================
// 4. UNIVERSAL CRAFTING SYSTEM (§8)
// ============================================================================

export function hasOperationalBuilding(se: SettlementEconomyState, hubId: string, buildingType: string): boolean {
  return se.projects.some(
    (p) => p.hubId === hubId && p.buildingType === buildingType && (p.status === 'operational' || p.status === 'completed'),
  );
}

export function executeCraftRecipe(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
  recipeId: string,
): { ok: boolean; reason: string; createdItem?: InventoryItemInstance; outputAmount?: number } {
  const se = getSettlementEconomy(state);
  const si = se.settlementInventories[hub.id];
  const inv = se.inventories[npc.id];
  const recipe = RECIPE_CATALOG[recipeId];
  if (!recipe || !si || !inv) {
    se.telemetry.craftsFailed += 1;
    return { ok: false, reason: 'рецепт или склад недоступен' };
  }
  syncHubStoresIntoSettlement(hub, si);

  if (!recipe.defaultKnownByAll && !inv.knownRecipes.includes(recipeId)) {
    se.telemetry.craftsFailed += 1;
    return { ok: false, reason: `персонаж не знает рецепт «${recipe.nameRu}»` };
  }
  if (recipe.requiredBuildingId && !hasOperationalBuilding(se, hub.id, recipe.requiredBuildingId)) {
    se.telemetry.craftsFailed += 1;
    return { ok: false, reason: `требуется здание «${BUILDING_CATALOG[recipe.requiredBuildingId]?.nameRu ?? recipe.requiredBuildingId}»` };
  }
  const usedTools: InventoryItemInstance[] = [];
  for (const t of recipe.requiredTools) {
    const found = findUsableToolForWork(state, npc, hub, t);
    if (!found) {
      se.telemetry.craftsFailed += 1;
      return { ok: false, reason: `нет инструмента: ${t}` };
    }
    usedTools.push(found.item);
  }
  if (recipe.fuelRequirement > 0 && (si.stocks.fuel ?? 0) < recipe.fuelRequirement) {
    se.telemetry.craftsFailed += 1;
    return { ok: false, reason: 'недостаточно топлива' };
  }
  for (const [resId, qty] of Object.entries(recipe.inputResources)) {
    if ((si.stocks[resId as EconomyResourceId] ?? 0) < (qty ?? 0)) {
      se.telemetry.craftsFailed += 1;
      return { ok: false, reason: `недостаточно ${RESOURCE_CATALOG[resId as EconomyResourceId].nameRu}` };
    }
  }
  if (recipe.inputItems) {
    for (const req of recipe.inputItems) {
      const cnt = inv.items.filter((i) => i.itemId === req.itemId).length + si.items.filter((i) => i.itemId === req.itemId).length;
      if (cnt < req.qty) {
        se.telemetry.craftsFailed += 1;
        return { ok: false, reason: `недостаточно компонента ${ITEM_CATALOG[req.itemId]?.nameRu ?? req.itemId}` };
      }
    }
  }

  // Consume real inputs & fuel
  for (const [resId, qty] of Object.entries(recipe.inputResources)) {
    si.stocks[resId as EconomyResourceId] = Number(((si.stocks[resId as EconomyResourceId] ?? 0) - (qty ?? 0)).toFixed(2));
  }
  if (recipe.fuelRequirement > 0) {
    si.stocks.fuel = Number(((si.stocks.fuel ?? 0) - recipe.fuelRequirement).toFixed(2));
  }
  if (recipe.inputItems) {
    for (const req of recipe.inputItems) {
      let rem = req.qty;
      while (rem > 0) {
        const idxNpc = inv.items.findIndex((i) => i.itemId === req.itemId);
        if (idxNpc >= 0) { inv.items.splice(idxNpc, 1); rem--; continue; }
        const idxHub = si.items.findIndex((i) => i.itemId === req.itemId);
        if (idxHub >= 0) { si.items.splice(idxHub, 1); rem--; continue; }
        break;
      }
    }
  }
  for (const tool of usedTools) damageItemDurability(se, state.tick, hub.id, tool, recipe.wearCost);
  syncSettlementIntoHubStores(hub, si);

  se.telemetry.craftsCompleted += 1;
  if (recipe.outputItemId) {
    const quality = Number((0.88 + detRand(state.seed + state.tick + hashString(npc.id)) * 0.28).toFixed(2));
    let lastItem: InventoryItemInstance | undefined;
    for (let k = 0; k < recipe.outputQuantity; k++) {
      const created = createItemInstance(state, recipe.outputItemId, npc.id, quality, npc.id);
      inv.items.push(created);
      lastItem = created;
      if (ITEM_CATALOG[recipe.outputItemId]?.category === 'weapon') {
        se.telemetry.weaponsCrafted += 1;
      }
    }
    pushMatLog(se, { tick: state.tick, hubId: hub.id, actorId: npc.id, kind: 'craft', resourceOrItem: recipe.outputItemId, amount: recipe.outputQuantity, note: recipe.nameRu });
    return { ok: true, reason: `изготовлено: ${recipe.nameRu}`, createdItem: lastItem };
  }
  if (recipe.outputResourceId) {
    const outAmt = Number((recipe.outputQuantity * (1 - (recipe.lossRatio ?? 0))).toFixed(2));
    si.stocks[recipe.outputResourceId] = Number(((si.stocks[recipe.outputResourceId] ?? 0) + outAmt).toFixed(2));
    syncSettlementIntoHubStores(hub, si);
    pushMatLog(se, { tick: state.tick, hubId: hub.id, actorId: npc.id, kind: 'craft', resourceOrItem: recipe.outputResourceId, amount: outAmt, note: recipe.nameRu });
    return { ok: true, reason: `переработано: ${outAmt} ${RESOURCE_CATALOG[recipe.outputResourceId].nameRu}`, outputAmount: outAmt };
  }
  return { ok: true, reason: recipe.nameRu };
}

// ============================================================================
// 5. ABSTRACT RULER ORDERS & AUTONOMOUS CONSTRUCTION PROJECTS (§1, §2, §12)
// ============================================================================

export function issueAbstractRulerOrder(
  state: WorldState,
  hubId: string,
  goal: AbstractRulerOrderGoal,
  urgency = 0.72,
): AbstractRulerOrder {
  const se = getSettlementEconomy(state);
  const order: AbstractRulerOrder = {
    id: `order-${state.nextId++}`,
    hubId,
    goal,
    labelRu: ORDER_GOAL_LABELS[goal],
    issuedTick: state.tick,
    active: true,
    urgency: clamp01(urgency),
    interpretedProjectIds: [],
    notes: [],
  };
  se.rulerOrders.push(order);

  // Shift RZX motivation of hub residents through typed signals (does NOT directly spawn buildings!)
  for (const s of state.subjects) {
    if (s.alive && s.homeHubId === hubId) {
      ingestCognitiveSignal(
        s,
        {
          kind: 'AuthorityPressure',
          tick: state.tick,
          intensity: clamp01(0.32 * urgency),
          valence: 0.08,
          sourceId: hubId,
          summary: `приказ правителя: ${ORDER_GOAL_LABELS[goal]}`,
        },
        state.ablation?.rzxLimbicEnabled !== false,
      );
      s.rzx.prefrontal.focus = clamp01(s.rzx.prefrontal.focus + 0.06 * urgency);
    }
  }
  return order;
}

export function computeSettlementNeeds(state: WorldState, hub: SettlementHub): SettlementNeedsSnapshot {
  const se = getSettlementEconomy(state);
  const si = se.settlementInventories[hub.id];
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  const pop = Math.max(1, residents.length);
  const hasMill = hasOperationalBuilding(se, hub.id, 'mill');
  const hasKitchen = hasOperationalBuilding(se, hub.id, 'kitchen') || hasOperationalBuilding(se, hub.id, 'bakery');
  const canteenCount = se.projects.filter((p) => p.hubId === hub.id && p.buildingType === 'canteen' && p.status === 'operational').length;
  const canteenCap = canteenCount * (BUILDING_CATALOG.canteen.serviceCapacity ?? 12);

  const grain = si?.stocks.grain ?? hub.stores.grain;
  const flour = si?.stocks.flour ?? 0;
  const cooked = si?.stocks.cooked_food ?? 0;
  const effectiveFood = grain * 0.5 + flour * 1.0 + cooked * 2.0; // §4.1 test nutrition model
  const foodPerPop = effectiveFood / pop;

  const totalUsed = ALL_RESOURCE_IDS.reduce((s, r) => s + (si?.stocks[r] ?? 0), 0);
  const storageCap = Math.max(1, si?.capacity ?? 320);

  const usableTools = (si?.items ?? []).filter((i) => ITEM_CATALOG[i.itemId]?.category === 'tool' && i.durability > 0).length;
  const armedCount = residents.filter((r) => getEquippedCombatBonuses(state, r).armed).length;
  const housingCap =
    8 +
    se.projects
      .filter((p) => p.hubId === hub.id && p.status === 'operational')
      .reduce((acc, p) => acc + (BUILDING_CATALOG[p.buildingType]?.housingBonus ?? 0), 0);

  return {
    hubId: hub.id,
    foodUrgency: clamp01(1 - foodPerPop / 16),
    rawGrainOnlyIssue: grain > 12 && flour < 2 && cooked < 2,
    missingMill: !hasMill,
    missingKitchenOrBakery: !hasKitchen,
    missingCanteen: canteenCap < pop,
    canteenUtilization: canteenCap > 0 ? Number((pop / canteenCap).toFixed(2)) : pop > 0 ? 99 : 0,
    storageUrgency: clamp01(totalUsed / storageCap),
    toolUrgency: clamp01(1 - usableTools / Math.max(3, pop * 0.8)),
    weaponUrgency: clamp01(1 - armedCount / Math.max(1, Math.ceil(pop * 0.35))),
    defenseUrgency: clamp01((state.skirmishes ?? []).some((sk) => dist2(sk.location, hub.pos) < 160) ? 0.85 : 0.25),
    housingUrgency: clamp01(pop / Math.max(1, housingCap) - 0.3),
    fuelUrgency: clamp01(1 - (si?.stocks.fuel ?? 0) / 14),
    effectiveNutritionPerResident: Number(foodPerPop.toFixed(2)),
  };
}

export function proposeConstructionProject(
  state: WorldState,
  hub: SettlementHub,
  npc: Subject,
  buildingType: string,
  authoritySource: ConstructionProject['authoritySource'],
  motivationSource: string,
  causalChain: ProjectCausalChain,
  orderId?: string,
): { ok: boolean; project?: ConstructionProject; reason: string } {
  const se = getSettlementEconomy(state);
  const baseDef = BUILDING_CATALOG[buildingType];
  const extDef = EXTENDED_BUILDING_BY_ID[buildingType];
  const def = baseDef
    ? baseDef
    : extDef
      ? {
          id: extDef.id,
          nameRu: extDef.nameRu,
          cost: extDef.cost,
          requiredTools: extDef.requiredTools,
          requiredWork: extDef.requiredWork,
          storageCapacityBonus: extDef.storageBonus,
          housingBonus: extDef.housingCapacity,
        }
      : undefined;
  if (!def) return { ok: false, reason: 'неизвестный тип здания' };

  const existingSame = se.projects.filter(
    (p) =>
      p.hubId === hub.id &&
      p.buildingType === buildingType &&
      p.status !== 'completed' &&
      p.status !== 'operational' &&
      p.status !== 'abandoned' &&
      p.status !== 'rejected' &&
      p.status !== 'ruined',
  );
  const ang = detRand(state.seed + se.projects.length * 17.3 + hashString(npc.id)) * Math.PI * 2;
  const dist = hub.radius * 0.72 + 6 + (se.projects.filter((p) => p.hubId === hub.id).length % 5) * 4.5;
  const location = {
    x: Number((hub.pos.x + Math.cos(ang) * dist).toFixed(1)),
    z: Number((hub.pos.z + Math.sin(ang) * dist).toFixed(1)),
  };

  const proj: ConstructionProject = {
    projectId: `proj-${state.nextId++}`,
    hubId: hub.id,
    buildingType,
    nameRu: def.nameRu,
    location,
    initiatorId: npc.id,
    organizerId: npc.id,
    participants: [npc.id],
    authoritySource,
    motivationSource,
    requiredResources: { ...def.cost },
    requiredTools: [...def.requiredTools],
    requiredWork: def.requiredWork,
    availableResources: {},
    status: existingSame.length > 0 ? 'contested' : 'planned',
    progress: 0,
    workDone: 0,
    priority: clamp01(0.45 + (authoritySource === 'ruler_order' ? 0.2 : 0) + npc.rzx.prefrontal.focus * 0.2),
    createdAt: state.tick,
    lastActivity: state.tick,
    completionConditions: ['материалы доставлены', 'инструменты доступны', 'работа завершена'],
    condition: 1,
    contestedWithProjectId: existingSame[0]?.projectId,
    causalChain,
    orderId,
  };

  if (existingSame.length > 0) {
    existingSame[0].status = 'contested';
    existingSame[0].contestedWithProjectId = proj.projectId;
    se.telemetry.projectsContested += 1;
  }

  se.projects.push(proj);
  se.telemetry.projectsProposed += 1;
  if (orderId) {
    const ord = se.rulerOrders.find((o) => o.id === orderId);
    if (ord) ord.interpretedProjectIds.push(proj.projectId);
  }
  return { ok: true, project: proj, reason: existingSame.length > 0 ? `проект оспорен конкурентом (${def.nameRu})` : `запланировано: ${def.nameRu}` };
}

/**
 * NPC autonomously interprets needs OR abstract ruler orders into candidate building types
 * based on species/biology/culture + RZX focus/mode (zero single hardcoded answer!).
 */
export function chooseAutonomousBuildingProposal(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
): { buildingType: string; reason: string; orderId?: string } | null {
  const se = getSettlementEconomy(state);
  const needs = computeSettlementNeeds(state, hub);
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const activeOrders = se.rulerOrders.filter((o) => o.hubId === hub.id && o.active);
  const seed = hashString(npc.id) + state.tick * 7 + (npc.rzx.mode === 'translogical' ? 19 : 0);

  // Undead do NOT prioritize regular living food buildings
  const candidates: Array<{ type: string; score: number; reason: string; orderId?: string }> = [];

  for (const ord of activeOrders) {
    if (ord.goal === 'more_grain' || ord.goal === 'more_food') {
      if (sp !== 'undead') {
        candidates.push({ type: 'field', score: 0.72 + detRand(seed) * 0.2, reason: ord.labelRu, orderId: ord.id });
        if (needs.missingMill) candidates.push({ type: 'mill', score: 0.7 + detRand(seed + 3) * 0.22, reason: `${ord.labelRu} → переработка`, orderId: ord.id });
        if (needs.missingKitchenOrBakery) candidates.push({ type: 'bakery', score: 0.65 + detRand(seed + 7) * 0.22, reason: `${ord.labelRu} → готовка`, orderId: ord.id });
        candidates.push({ type: 'granary', score: 0.58 + detRand(seed + 11) * 0.2, reason: `${ord.labelRu} → хранение`, orderId: ord.id });
      }
    } else if (ord.goal === 'fortify' || ord.goal === 'protect_residents' || ord.goal === 'prepare_siege') {
      candidates.push({ type: sp === 'orc' ? 'palisade' : 'watchtower', score: 0.76 + detRand(seed + 5) * 0.2, reason: ord.labelRu, orderId: ord.id });
      candidates.push({ type: 'defensive_wall', score: 0.62 + detRand(seed + 13) * 0.2, reason: ord.labelRu, orderId: ord.id });
      if (ord.goal === 'prepare_siege') candidates.push({ type: 'warehouse', score: 0.66, reason: `${ord.labelRu} → запас`, orderId: ord.id });
    } else if (ord.goal === 'more_weapons' || ord.goal === 'improve_army_supply') {
      candidates.push({ type: 'weapon_shop', score: 0.74 + detRand(seed + 9) * 0.18, reason: ord.labelRu, orderId: ord.id });
      candidates.push({ type: 'smithy', score: 0.68, reason: `${ord.labelRu} → металл`, orderId: ord.id });
    } else if (ord.goal === 'better_tools' || ord.goal === 'increase_production') {
      candidates.push({ type: 'primitive_workshop', score: 0.72, reason: ord.labelRu, orderId: ord.id });
      candidates.push({ type: 'sawmill', score: 0.66 + detRand(seed + 17) * 0.18, reason: ord.labelRu, orderId: ord.id });
    } else if (ord.goal === 'expand_storage') {
      candidates.push({ type: 'warehouse', score: 0.78, reason: ord.labelRu, orderId: ord.id });
      candidates.push({ type: 'granary', score: 0.68, reason: ord.labelRu, orderId: ord.id });
    }
  }

  // Pure autonomous needs (even with ZERO ruler orders!)
  if (sp !== 'undead' && needs.foodUrgency > 0.35) {
    if (needs.rawGrainOnlyIssue && needs.missingMill) {
      candidates.push({ type: 'mill', score: 0.76 + needs.foodUrgency * 0.2, reason: 'сырое зерно теряет питательность без мельницы' });
    }
    if (needs.missingKitchenOrBakery && (se.settlementInventories[hub.id]?.stocks.flour ?? 0) > 1) {
      candidates.push({ type: 'kitchen', score: 0.72 + needs.foodUrgency * 0.18, reason: 'есть мука, нужна кухня для готовой пищи' });
    }
    if (needs.missingCanteen && hasOperationalBuilding(se, hub.id, 'kitchen')) {
      candidates.push({ type: 'canteen', score: 0.68, reason: 'недостаточно мест обслуживания в столовой' });
    }
    candidates.push({ type: 'field', score: 0.64 + needs.foodUrgency * 0.25, reason: 'нехватка пищи → новое поле' });
  }
  if (needs.storageUrgency > 0.72) candidates.push({ type: 'warehouse', score: 0.72, reason: 'склады близки к заполнению' });
  if (needs.toolUrgency > 0.55 && !hasOperationalBuilding(se, hub.id, 'primitive_workshop')) {
    candidates.push({ type: 'primitive_workshop', score: 0.7, reason: 'нехватка инструментов' });
  }
  if (needs.fuelUrgency > 0.6 && !hasOperationalBuilding(se, hub.id, 'charcoal_kiln')) {
    candidates.push({ type: 'charcoal_kiln', score: 0.62, reason: 'нехватка топлива' });
  }
  if (needs.defenseUrgency > 0.6) {
    candidates.push({ type: sp === 'orc' ? 'palisade' : 'watchtower', score: 0.75, reason: 'опасность столкновений поблизости' });
  }
  if (needs.housingUrgency > 0.5) {
    candidates.push({ type: sp === 'orc' ? 'hut' : 'large_house', score: 0.6, reason: 'нехватка жилья' });
  }

  // Filter out buildings already actively in progress
  const activeTypes = new Set(
    se.projects
      .filter((p) => p.hubId === hub.id && !['completed', 'operational', 'abandoned', 'rejected', 'ruined'].includes(p.status))
      .map((p) => p.buildingType),
  );
  const viable = candidates.filter((c) => !activeTypes.has(c.type)).sort((a, b) => b.score - a.score);
  return viable[0] ? { buildingType: viable[0].type, reason: viable[0].reason, orderId: viable[0].orderId } : null;
}

// ============================================================================
// 6. MAIN STEP — PRODUCTION CHAINS, CONSTRUCTION, CANTEEN & NUTRITION
// ============================================================================

export function refundProjectReservedResources(state: WorldState, proj: ConstructionProject): number {
  const se = ensureSettlementEconomy(state);
  const hub = state.hubs.find((h) => h.id === proj.hubId);
  const si = se.settlementInventories[proj.hubId];
  let totalRefunded = 0;
  for (const [resId, amt] of Object.entries(proj.availableResources)) {
    const qty = Number((amt ?? 0).toFixed(2));
    if (qty <= 0.001) continue;
    const key = resId as EconomyResourceId;
    if (si && hub) {
      si.stocks[key] = Number(((si.stocks[key] ?? 0) + qty).toFixed(2));
      totalRefunded += qty;
    }
    proj.availableResources[key] = 0;
  }
  if (hub && si && totalRefunded > 0) {
    syncSettlementIntoHubStores(hub, si);
    pushMatLog(se, {
      tick: state.tick,
      hubId: hub.id,
      actorId: proj.organizerId,
      kind: 'build',
      resourceOrItem: 'timber',
      amount: Number(totalRefunded.toFixed(2)),
      note: `возврат неиспользованного резерва от «${proj.nameRu}»`,
    });
  }
  return Number(totalRefunded.toFixed(2));
}

export function stepSettlementEconomy(state: WorldState, dt: number): void {
  if (!isSettlementEconomyEnabled(state)) return;
  const se = ensureSettlementEconomy(state);
  const hubById = new Map(state.hubs.map((h) => [h.id, h]));

  // 1. Progress active ConstructionProjects (strictly requires real materials + real tools!)
  for (const proj of se.projects) {
    if (proj.status === 'abandoned' || proj.status === 'rejected') {
      // Never delete reserved resources into the void when a project is cancelled/rejected!
      if (proj.progress < 0.05 && Object.values(proj.availableResources).some((v) => (v ?? 0) > 0.05)) {
        refundProjectReservedResources(state, proj);
      }
      continue;
    }
    if (['operational', 'completed', 'ruined'].includes(proj.status)) continue;
    const hub = hubById.get(proj.hubId);
    const si = se.settlementInventories[proj.hubId];
    if (!hub || !si) continue;
    syncHubStoresIntoSettlement(hub, si);

    // Check contested conflict resolution (winner chosen by organizer loyalty + priority)
    if (proj.status === 'contested') {
      const other = se.projects.find((o) => o.projectId === proj.contestedWithProjectId && o.status === 'contested');
      if (other && state.tick - proj.createdAt > 12) {
        if (proj.priority >= other.priority) {
          proj.status = 'planned';
          other.status = 'paused';
          other.pauseReason = `уступил ресурсы проекту «${proj.nameRu}»`;
        }
      }
      continue;
    }

    const actor =
      state.subjects.find((s) => s.alive && !s.expeditionId && !s.pilotingTransportId && s.id === proj.organizerId) ??
      state.subjects.find((s) => s.alive && !s.expeditionId && !s.pilotingTransportId && s.homeHubId === proj.hubId);
    if (!actor) {
      proj.status = 'paused';
      proj.pauseReason = 'нет свободного живого организатора';
      continue;
    }

    // Reserve & consume required physical resources before construction can progress!
    const wasPaused = proj.status === 'paused';
    if (proj.status === 'planned' || proj.status === 'resource_gathering' || proj.status === 'resource_transport' || proj.status === 'paused') {
      let allMet = true;
      let missingNote = '';
      for (const [resId, reqAmt] of Object.entries(proj.requiredResources)) {
        const key = resId as EconomyResourceId;
        const already = proj.availableResources[key] ?? 0;
        const need = Math.max(0, (reqAmt ?? 0) - already);
        if (need > 0) {
          const have = si.stocks[key] ?? 0;
          if (have >= need) {
            si.stocks[key] = Number((have - need).toFixed(2));
            proj.availableResources[key] = Number((already + need).toFixed(2));
            pushMatLog(se, { tick: state.tick, hubId: hub.id, actorId: actor.id, kind: 'build', resourceOrItem: key, amount: need, note: `резерв на ${proj.nameRu}` });
          } else {
            allMet = false;
            missingNote = `не хватает ${RESOURCE_CATALOG[key].nameRu} (${have.toFixed(1)}/${need.toFixed(1)})`;
          }
        }
      }
      syncSettlementIntoHubStores(hub, si);
      if (!allMet) {
        proj.status = 'resource_gathering';
        proj.pauseReason = missingNote;
        continue;
      }
      proj.status = 'site_preparation';
    }

    // Enforce physical tools! ZERO free building without required tool!
    const usedTools: InventoryItemInstance[] = [];
    let missingTool: ToolKind | null = null;
    for (const tk of proj.requiredTools) {
      const found = findUsableToolForWork(state, actor, hub, tk);
      if (!found) {
        missingTool = tk;
        break;
      }
      usedTools.push(found.item);
    }
    if (missingTool) {
      if (!wasPaused) se.telemetry.projectsPausedMissingTool += 1;
      proj.status = 'paused';
      proj.pauseReason = `нет инструмента: ${missingTool}`;
      // Attempt autonomous fallback: craft simple wooden mallet if possible
      if (missingTool === 'wooden_mallet' || missingTool === 'farm_tool') {
        executeCraftRecipe(state, actor, hub, missingTool === 'wooden_mallet' ? 'craft_wooden_mallet' : 'craft_farm_tool');
      }
      continue;
    }

    // Enforce real physical worker presence near the construction site (NEVER hijack active expedition members!)
    const presentWorkers = proj.participants
      .map((id) => state.subjects.find((s) => s.id === id && s.alive && !s.expeditionId && !s.pilotingTransportId))
      .filter((s): s is Subject => Boolean(s && dist2(s.pos, proj.location) <= 32));
    if (presentWorkers.length === 0 && dist2(actor.pos, proj.location) > 32) {
      if (!actor.expeditionId && !actor.pilotingTransportId) {
        requestNpcDirective(state, actor, {
          proposerModule: 'settlementEconomy:constructionApproach',
          actionKind: 'build',
          intentCategory: 'build',
          targetId: proj.projectId,
          targetPos: { ...proj.location },
          priority: 0.72,
          expectedOutcome: 0.8,
          risk: 0.12,
          reasonRu: `подход к стройплощадке «${proj.buildingType}»`,
        });
      }
      proj.status = 'site_preparation';
      proj.pauseReason = 'строитель направляется к площадке';
      continue;
    }

    proj.status = 'construction';
    proj.pauseReason = undefined;
    const maxWorkers = Math.max(1, Math.min(4, Math.ceil((proj.requiredWork ?? 10) / 14)));
    const effectiveWorkers = Math.max(1, Math.min(maxWorkers, presentWorkers.length || 1));
    const workDelta = dt * (0.9 + effectiveWorkers * 0.55);
    proj.workDone += workDelta;
    proj.progress = Math.min(1, proj.workDone / Math.max(1, proj.requiredWork));
    proj.lastActivity = state.tick;
    for (const t of usedTools) damageItemDurability(se, state.tick, hub.id, t, dt * 0.12);

    if (proj.progress >= 1) {
      proj.status = 'operational';
      proj.progress = 1;
      se.telemetry.projectsCompleted += 1;
      const bDef = BUILDING_CATALOG[proj.buildingType];
      const extDef = EXTENDED_BUILDING_BY_ID[proj.buildingType];
      const capBonus = bDef?.storageCapacityBonus ?? extDef?.storageBonus ?? 0;
      if (capBonus > 0) {
        si.capacity += capBonus;
        si.storageBuildings.push({
          id: `stor-${proj.projectId}`,
          hubId: hub.id,
          buildingType: proj.buildingType,
          capacity: capBonus,
          pos: { ...proj.location },
          condition: 1,
        });
      }
      proj.causalChain.consequence = `${proj.nameRu} введено в эксплуатацию`;
    }
  }

  // 2. Run operational production chains every 18 discrete ticks (strictly conserving inputs!)
  if (state.tick - (se.lastProductionTick ?? 0) >= 18) {
    se.lastProductionTick = state.tick;
    for (const hub of state.hubs) {
      const si = se.settlementInventories[hub.id];
      if (!si) continue;
      syncHubStoresIntoSettlement(hub, si);
      const ops = se.projects.filter((p) => p.hubId === hub.id && p.status === 'operational');

      for (const op of ops) {
        const def = BUILDING_CATALOG[op.buildingType];
        if (!def?.inputs || !def?.outputs) continue;
        // Require at least 1 resident physically nearby (<= 32m) OR an elf capable of bounded remote work
        const hasNearbyOrElvenWorker = state.subjects.some((s) => {
          if (!s.alive || s.homeHubId !== hub.id) return false;
          const d = Math.hypot(s.pos.x - op.location.x, s.pos.z - op.location.z);
          if (d <= 32) return true;
          return (s.species ?? 'human') === 'elf' && d <= 42 && s.rzx.prefrontal.focus >= 0.45;
        });
        if (!hasNearbyOrElvenWorker) continue;

        let canRun = true;
        for (const [inKey, amt] of Object.entries(def.inputs)) {
          if ((si.stocks[inKey as EconomyResourceId] ?? 0) < (amt ?? 0)) {
            canRun = false;
            break;
          }
        }
        if (!canRun) continue;

        for (const [inKey, amt] of Object.entries(def.inputs)) {
          si.stocks[inKey as EconomyResourceId] = Number(((si.stocks[inKey as EconomyResourceId] ?? 0) - (amt ?? 0)).toFixed(2));
        }
        for (const [outKey, amt] of Object.entries(def.outputs)) {
          si.stocks[outKey as EconomyResourceId] = Number(((si.stocks[outKey as EconomyResourceId] ?? 0) + (amt ?? 0)).toFixed(2));
        }
      }

      // Canteen & food consumption check (§4.1: cooked_food > flour > raw grain, strictly LOCAL proximity — ZERO remote telepathic eating!)
      const living = state.subjects.filter(
        (s) =>
          s.alive &&
          s.homeHubId === hub.id &&
          (s.species ?? 'human') !== 'undead' &&
          !s.expeditionId &&
          !(s.detainedUntilTick && s.detainedUntilTick > state.tick) &&
          dist2(s.pos, hub.pos) <= hub.radius + 16,
      );
      const canteenCount = ops.filter((p) => p.buildingType === 'canteen').length;
      const canteenCapacity = canteenCount * (BUILDING_CATALOG.canteen.serviceCapacity ?? 12);
      let servedInCanteen = 0;
      const survProfiles = (
        state as unknown as { survivalState?: { profiles?: Record<string, { lastAteTick?: number }> } }
      ).survivalState?.profiles;

      for (const npc of living) {
        if (npc.energy >= 0.72) continue;
        let ateNow = false;
        if (si.stocks.cooked_food >= 0.5 && servedInCanteen < canteenCapacity) {
          si.stocks.cooked_food = Number((si.stocks.cooked_food - 0.5).toFixed(2));
          npc.energy = clamp01(npc.energy + 0.36); // highest efficiency (cooked + canteen)
          servedInCanteen++;
          se.telemetry.mealsServedCanteen += 1;
          se.telemetry.mealsEatenCooked += 1;
          ateNow = true;
        } else if (si.stocks.cooked_food >= 0.5) {
          si.stocks.cooked_food = Number((si.stocks.cooked_food - 0.5).toFixed(2));
          npc.energy = clamp01(npc.energy + 0.24); // bottlenecked without canteen!
          se.telemetry.mealsEatenCooked += 1;
          ateNow = true;
        } else if (si.stocks.flour >= 1.0) {
          si.stocks.flour = Number((si.stocks.flour - 1.0).toFixed(2));
          npc.energy = clamp01(npc.energy + 0.2); // milled flour (2× raw grain)
          ateNow = true;
        } else if (si.stocks.grain >= 1.0) {
          si.stocks.grain = Number((si.stocks.grain - 1.0).toFixed(2));
          npc.energy = clamp01(npc.energy + 0.1); // raw grain without mill (50% efficiency!)
          se.telemetry.mealsEatenRaw += 1;
          ateNow = true;
        }
        if (ateNow && survProfiles?.[npc.id]) {
          survProfiles[npc.id].lastAteTick = state.tick;
        }
      }

      syncSettlementIntoHubStores(hub, si);
    }
  }

  // 3. Anonymous background proposal timer is DISABLED by default (every building must have NPC causation).
  //    It only runs if ablation.autoBuildingEnabled === true (legacy test/debug toggle).
  if (state.ablation?.autoBuildingEnabled === true && state.tick - (se.lastProposalTick ?? 0) >= 42) {
    se.lastProposalTick = state.tick;
    for (const hub of state.hubs) {
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
      if (residents.length === 0) continue;
      const openCount = se.projects.filter(
        (p) => p.hubId === hub.id && !['operational', 'completed', 'abandoned', 'rejected', 'ruined'].includes(p.status),
      ).length;
      if (openCount >= 2) continue;
      const proposer = residents[Math.floor(detRand(state.seed + state.tick + hashString(hub.id)) * residents.length)];
      const choice = chooseAutonomousBuildingProposal(state, proposer, hub);
      if (choice) {
        proposeConstructionProject(
          state,
          hub,
          proposer,
          choice.buildingType,
          choice.orderId ? 'ruler_order' : 'autonomous_npc',
          choice.reason,
          {
            need: choice.reason,
            perception: `${proposer.name} оценил состояние «${hub.name}»`,
            memoryOrKnowledge: 'каталог построек',
            rzxState: `mode=${proposer.rzx.mode}, focus=${proposer.rzx.prefrontal.focus.toFixed(2)}`,
            intent: `построить ${BUILDING_CATALOG[choice.buildingType]?.nameRu}`,
            resourceRequest: JSON.stringify(BUILDING_CATALOG[choice.buildingType]?.cost ?? {}),
            projectNote: 'автономная инициатива жителя',
          },
          choice.orderId,
        );
      }
    }
  }

  se.lastStepTick = state.tick;
}

export function inspectSettlementEconomy(state: WorldState, hubId: string) {
  const se = getSettlementEconomy(state);
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub) return null;
  const si = se.settlementInventories[hubId];
  const needs = computeSettlementNeeds(state, hub);
  const projects = se.projects.filter((p) => p.hubId === hubId);
  const orders = se.rulerOrders.filter((o) => o.hubId === hubId);
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hubId);
  const armed = residents.filter((r) => getEquippedCombatBonuses(state, r).armed).length;
  const missingToolsSet = new Set<ToolKind>();
  for (const p of projects) {
    if (p.status === 'paused' && p.pauseReason?.startsWith('нет инструмента:')) {
      missingToolsSet.add(p.pauseReason.replace('нет инструмента:', '').trim() as ToolKind);
    }
  }

  return {
    hubId,
    hubName: hub.name,
    needs,
    stocks: si ? { ...si.stocks } : emptyStocks(),
    storageCapacity: si?.capacity ?? 0,
    communalItemsCount: si?.items.length ?? 0,
    accessPolicy: si?.accessPolicy ?? null,
    projectsActive: projects.filter((p) => !['operational', 'completed', 'abandoned', 'rejected', 'ruined'].includes(p.status)),
    projectsOperational: projects.filter((p) => p.status === 'operational' || p.status === 'completed'),
    orders,
    armedResidents: armed,
    totalResidents: residents.length,
    missingTools: Array.from(missingToolsSet),
    recentLog: se.materialLog.filter((m) => m.hubId === hubId).slice(-12),
    telemetry: se.telemetry,
  };
}
