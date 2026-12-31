/**
 * RZX — Physical Resource Lots, Cargo Carrying, Loss/Recovery, Ownership Perception & Collective Defense
 *
 * Strictly complements existing modules without rewriting RZX Core or creating a parallel decision engine:
 * - Bridges physicalEconomy.ts (fields/plots/trees/rocks/transfers)
 * - Bridges settlementEconomy.ts (NpcInventory, maxWeight, StorageBuilding, MaterialLogEntry)
 * - Bridges worldAutonomyRework.ts (patrols, observations, messengers, crisisResponses, FieldInfection)
 * - Bridges rzx.ts (limbic.threat, prefrontal.inhibition/focus, memories, mirror, relations)
 *
 * Zero magic teleports: grain/timber/stone move strictly via physical ResourceLots, NpcInventory,
 * in-transit carriers, or DroppedCargo objects lying at concrete world coordinates.
 */

import type { SpeciesId, Subject, Vec2, WorldState } from './types';
import {
  encodeMemory,
  ingestCognitiveSignal,
  requestNpcDirective,
  triggerEmergencyReflex,
} from './brainCore';
import {
  computeNpcCarriedWeight,
  ensureSettlementEconomy,
} from './settlementEconomy';
import { ensureMaterialCultureState } from './materialCulture';
import {
  RESOURCE_CATALOG,
  type EconomyResourceId,
} from './settlementCatalogs';

export type LotMaterial = 'grain' | 'timber' | 'stone' | 'flour' | 'cooked_food' | 'water';

export type ResourceLotState =
  | 'growing'
  | 'mature'
  | 'harvested_on_field'
  | 'carried_by_npc'
  | 'in_cart'
  | 'dropped_on_ground'
  | 'hidden'
  | 'stored_in_hub'
  | 'processing'
  | 'consumed'
  | 'spoiled'
  | 'contaminated'
  | 'destroyed';

export type OwnershipRelationKind =
  | 'self'
  | 'family'
  | 'friend'
  | 'ally'
  | 'settlement'
  | 'ruler'
  | 'other_faction'
  | 'specific_npc'
  | 'unknown';

export type OwnershipClaimStatus =
  | 'personal'
  | 'public_settlement'
  | 'disputed'
  | 'abandoned'
  | 'stolen'
  | 'captured';

export interface ResourceLotEvent {
  tick: number;
  fromState: ResourceLotState | 'origin';
  toState: ResourceLotState;
  actorId?: string;
  location: Vec2;
  amount: number;
  ownerId?: string;
  ownerFactionId?: string;
  reason: string;
  causeIds: string[];
}

export interface ResourceLot {
  id: string;
  material: LotMaterial;
  initialAmount: number;
  amount: number;
  state: ResourceLotState;
  originKind: 'field' | 'forest' | 'quarry' | 'well' | 'mill' | 'kitchen' | 'hub_store';
  originEntityId: string;
  pos: Vec2;
  ownerId?: string;
  ownerHubId?: string;
  ownerFactionId?: string;
  currentCarrierId?: string;
  storageHubId?: string;
  claimStatus: OwnershipClaimStatus;
  contaminated: boolean;
  createdTick: number;
  lastChangedTick: number;
  history: ResourceLotEvent[];
}

export type DroppedCargoStatus =
  | 'on_ground'
  | 'hidden'
  | 'recovered'
  | 'stolen'
  | 'returned'
  | 'spoiled'
  | 'destroyed';

export interface DroppedCargo {
  id: string;
  lotId: string;
  material: LotMaterial;
  amount: number;
  pos: Vec2;
  originalOwnerId?: string;
  originalOwnerHubId?: string;
  originalOwnerFactionId?: string;
  originalCarrierId?: string;
  droppedTick: number;
  reason: string;
  status: DroppedCargoStatus;
  contaminated: boolean;
  discoverableRadius: number;
  claimIds: string[];
  handledByNpcId?: string;
  handledTick?: number;
  history: Array<{ tick: number; actorId?: string; action: string; note: string }>;
}

export interface CargoMemoryRecord {
  id: string;
  cargoId: string;
  lotId: string;
  material: LotMaterial;
  approxAmount: number;
  perceivedPos: Vec2; // Reconstructive — may drift from real DroppedCargo.pos!
  actualOwnerId?: string;
  perceivedOwnerKind: OwnershipRelationKind;
  reasonDropped: string;
  recordedTick: number;
  confidence: number;
  positionalError: number;
  verifiedAbsent: boolean;
  recovered: boolean;
  source: 'self_drop' | 'witnessed' | 'rumor' | 'report';
}

export type CargoDangerDecision =
  | 'drop_and_flee'
  | 'hide_cargo'
  | 'transfer_to_ally'
  | 'hold_and_run'
  | 'stand_and_fight';

export type ForeignCargoReaction =
  | 'leave_alone'
  | 'return_to_owner'
  | 'deliver_to_hub'
  | 'report_to_guard'
  | 'hide_safekeep'
  | 'steal'
  | 'appropriate'
  | 'emergency_use';

export type AllyRescueDecision =
  | 'cover_retreat'
  | 'help_wounded'
  | 'share_food_water'
  | 'warn_flank'
  | 'salvage_cargo'
  | 'refuse_too_risky';

export interface AllyRescueEvent {
  id: string;
  tick: number;
  rescuerId: string;
  allyId: string;
  decision: AllyRescueDecision;
  reason: string;
  outcome: 'completed' | 'partial' | 'failed' | 'refused';
  location: Vec2;
  causeIds: string[];
}

export interface DefenseIncident {
  id: string;
  hubId: string;
  factionId: string;
  threatPos: Vec2;
  threatActorIds: string[];
  threatSpecies: SpeciesId | 'mixed';
  threatLevel: number;
  discoveredTick: number;
  discoveredByNpcId: string;
  informedNpcIds: string[];
  messengerTaskId?: string;
  messengerOutcome?: 'delivered' | 'intercepted' | 'delayed' | 'traveling';
  councilId?: string;
  chosenOption?: string;
  mobilizedNpcIds: string[];
  joinedNpcIds: string[];
  refusedNpcIds: Array<{ npcId: string; reason: string }>;
  arrivedNpcIds: string[];
  foughtNpcIds: string[];
  savedNpcIds: string[];
  casualtyNpcIds: string[];
  status: 'active' | 'repelled' | 'overrun' | 'evaded' | 'missed_warning';
  outcomeNote: string;
  causeIds: string[];
}

export interface CargoOwnershipTelemetry {
  lotsCreated: number;
  lotTransitions: number;
  cargoPickedUp: number;
  cargoDropped: number;
  cargoHidden: number;
  cargoRecoveredByOwner: number;
  cargoMemoryMisses: number;
  cargoReturnedToOwner: number;
  cargoDeliveredToHub: number;
  cargoStolen: number;
  cargoAppropriated: number;
  cargoSpoiled: number;
  cargoOverflowOnField: number;
  cargoTransferredToAlly: number;
  overweightSlowdowns: number;
  defenseIncidentsTotal: number;
  defenseJoinedCount: number;
  defenseRefusedCount: number;
  rescueAttemptedCount: number;
  rescueRefusedCount: number;
  rescueCompletedCount: number;
  theftsDiscoveredCount: number;
}

export interface PhysicalCargoOwnershipState {
  version: number;
  lots: ResourceLot[];
  droppedCargos: DroppedCargo[];
  cargoMemories: Record<string, CargoMemoryRecord[]>; // npcId -> memories
  rescueEvents: AllyRescueEvent[];
  defenseIncidents: DefenseIncident[];
  lastDropCheckTick: number;
  telemetry: CargoOwnershipTelemetry;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createEmptyCargoOwnershipState(): PhysicalCargoOwnershipState {
  return {
    version: 1,
    lots: [],
    droppedCargos: [],
    cargoMemories: {},
    rescueEvents: [],
    defenseIncidents: [],
    lastDropCheckTick: 0,
    telemetry: {
      lotsCreated: 0,
      lotTransitions: 0,
      cargoPickedUp: 0,
      cargoDropped: 0,
      cargoHidden: 0,
      cargoRecoveredByOwner: 0,
      cargoMemoryMisses: 0,
      cargoReturnedToOwner: 0,
      cargoDeliveredToHub: 0,
      cargoStolen: 0,
      cargoAppropriated: 0,
      cargoSpoiled: 0,
      cargoOverflowOnField: 0,
      cargoTransferredToAlly: 0,
      overweightSlowdowns: 0,
      defenseIncidentsTotal: 0,
      defenseJoinedCount: 0,
      defenseRefusedCount: 0,
      rescueAttemptedCount: 0,
      rescueRefusedCount: 0,
      rescueCompletedCount: 0,
      theftsDiscoveredCount: 0,
    },
  };
}

export function ensureCargoOwnershipState(state: WorldState): PhysicalCargoOwnershipState {
  if (!state.cargoOwnership) {
    state.cargoOwnership = createEmptyCargoOwnershipState();
  }
  const co = state.cargoOwnership;
  if (!co.lots) co.lots = [];
  if (!co.droppedCargos) co.droppedCargos = [];
  if (!co.cargoMemories) co.cargoMemories = {};
  if (!co.rescueEvents) co.rescueEvents = [];
  if (!co.defenseIncidents) co.defenseIncidents = [];
  if (!co.telemetry) co.telemetry = createEmptyCargoOwnershipState().telemetry;
  return co;
}

// ============================================================================
// 1. RESOURCE LOT LIFECYCLE
// ============================================================================

export function registerResourceLot(
  state: WorldState,
  opts: {
    material: LotMaterial;
    amount: number;
    state: ResourceLotState;
    originKind: ResourceLot['originKind'];
    originEntityId: string;
    pos: Vec2;
    ownerId?: string;
    ownerHubId?: string;
    ownerFactionId?: string;
    currentCarrierId?: string;
    storageHubId?: string;
    claimStatus?: OwnershipClaimStatus;
    contaminated?: boolean;
    reason: string;
    causeIds?: string[];
  },
): ResourceLot {
  const co = ensureCargoOwnershipState(state);
  const amt = Number(Math.max(0, opts.amount).toFixed(2));
  const lot: ResourceLot = {
    id: `lot-${state.nextId++}`,
    material: opts.material,
    initialAmount: amt,
    amount: amt,
    state: opts.state,
    originKind: opts.originKind,
    originEntityId: opts.originEntityId,
    pos: { x: Number(opts.pos.x.toFixed(1)), z: Number(opts.pos.z.toFixed(1)) },
    ownerId: opts.ownerId,
    ownerHubId: opts.ownerHubId,
    ownerFactionId: opts.ownerFactionId,
    currentCarrierId: opts.currentCarrierId,
    storageHubId: opts.storageHubId,
    claimStatus: opts.claimStatus ?? (opts.ownerId ? 'personal' : 'public_settlement'),
    contaminated: Boolean(opts.contaminated),
    createdTick: state.tick,
    lastChangedTick: state.tick,
    history: [
      {
        tick: state.tick,
        fromState: 'origin',
        toState: opts.state,
        actorId: opts.currentCarrierId ?? opts.ownerId,
        location: { x: Number(opts.pos.x.toFixed(1)), z: Number(opts.pos.z.toFixed(1)) },
        amount: amt,
        ownerId: opts.ownerId,
        ownerFactionId: opts.ownerFactionId,
        reason: opts.reason,
        causeIds: opts.causeIds ?? [],
      },
    ],
  };
  co.lots.push(lot);
  co.telemetry.lotsCreated += 1;
  // Compact pruning of old terminal lots while preserving active/recent audit history
  if (co.lots.length > 260) {
    const active = co.lots.filter(
      (l) => l.state !== 'consumed' && l.state !== 'destroyed' && l.state !== 'spoiled' && l.state !== 'stored_in_hub',
    );
    const terminal = co.lots
      .filter((l) => l.state === 'consumed' || l.state === 'destroyed' || l.state === 'spoiled' || l.state === 'stored_in_hub')
      .slice(-80);
    co.lots = active.concat(terminal);
  }
  return lot;
}

export function transitionResourceLot(
  state: WorldState,
  lotId: string,
  toState: ResourceLotState,
  opts: {
    actorId?: string;
    location: Vec2;
    amount?: number;
    ownerId?: string;
    ownerHubId?: string;
    ownerFactionId?: string;
    currentCarrierId?: string;
    storageHubId?: string;
    claimStatus?: OwnershipClaimStatus;
    contaminated?: boolean;
    reason: string;
    causeIds?: string[];
  },
): ResourceLot | null {
  const co = ensureCargoOwnershipState(state);
  const lot = co.lots.find((l) => l.id === lotId);
  if (!lot) return null;
  const fromState = lot.state;
  lot.state = toState;
  lot.pos = { x: Number(opts.location.x.toFixed(1)), z: Number(opts.location.z.toFixed(1)) };
  if (opts.amount !== undefined) lot.amount = Number(Math.max(0, opts.amount).toFixed(2));
  if (opts.ownerId !== undefined) lot.ownerId = opts.ownerId;
  if (opts.ownerHubId !== undefined) lot.ownerHubId = opts.ownerHubId;
  if (opts.ownerFactionId !== undefined) lot.ownerFactionId = opts.ownerFactionId;
  if (opts.currentCarrierId !== undefined) lot.currentCarrierId = opts.currentCarrierId;
  else if (toState === 'dropped_on_ground' || toState === 'hidden' || toState === 'stored_in_hub' || toState === 'consumed' || toState === 'destroyed') {
    lot.currentCarrierId = undefined;
  }
  if (opts.storageHubId !== undefined) lot.storageHubId = opts.storageHubId;
  if (opts.claimStatus !== undefined) lot.claimStatus = opts.claimStatus;
  if (opts.contaminated !== undefined) lot.contaminated = opts.contaminated;
  lot.lastChangedTick = state.tick;
  lot.history.push({
    tick: state.tick,
    fromState,
    toState,
    actorId: opts.actorId,
    location: { ...lot.pos },
    amount: lot.amount,
    ownerId: lot.ownerId,
    ownerFactionId: lot.ownerFactionId,
    reason: opts.reason,
    causeIds: opts.causeIds ?? [],
  });
  if (lot.history.length > 24) lot.history.shift();
  co.telemetry.lotTransitions += 1;
  return lot;
}

// ============================================================================
// 2. PHYSICAL CARRY CAPACITY & INVENTORY COUPLING
// ============================================================================

export function getNpcFreeCarryAmount(
  state: WorldState,
  npc: Subject,
  material: LotMaterial,
): { freeWeight: number; unitWeight: number; maxAmount: number; currentWeight: number; maxWeight: number } {
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  const ecoId = (material === 'timber' ? 'timber' : material) as EconomyResourceId;
  const unitWeight = RESOURCE_CATALOG[ecoId]?.unitWeight ?? 1.0;
  if (!inv) {
    const baseCap = (npc.species ?? 'human') === 'orc' ? 30 : (npc.species ?? 'human') === 'undead' ? 24 : 22;
    const fatigueFactor = Math.max(0.45, 1 - (npc.fatigue ?? 0) * 0.45);
    const maxW = Number((baseCap * fatigueFactor).toFixed(2));
    return { freeWeight: maxW, unitWeight, maxAmount: Math.floor((maxW / unitWeight) * 100) / 100, currentWeight: 0, maxWeight: maxW };
  }
  const currentWeight = computeNpcCarriedWeight(inv);
  const healthMod = Math.max(0.45, 0.55 + (npc.integrity ?? 1) * 0.45);
  const fatigueMod = (npc.species ?? 'human') === 'undead' ? 1 : Math.max(0.45, 1 - (npc.fatigue ?? 0) * 0.45);
  const maxWeight = Number((inv.maxWeight * healthMod * fatigueMod).toFixed(2));
  const freeWeight = Math.max(0, Number((maxWeight - currentWeight).toFixed(2)));
  const maxAmount = unitWeight > 0 ? Math.floor((freeWeight / unitWeight) * 100) / 100 : 99;
  return { freeWeight, unitWeight, maxAmount, currentWeight, maxWeight };
}

export function getCarrySpeedMultiplier(state: WorldState, npc: Subject): number {
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  if (!inv) return 1.0;
  const w = computeNpcCarriedWeight(inv);
  const ratio = w / Math.max(1, inv.maxWeight);
  if (ratio <= 0.35) return 1.0;
  if (ratio <= 0.75) return Number((1 - (ratio - 0.35) * 0.38).toFixed(2));
  if (ratio <= 1.0) return Number((0.85 - (ratio - 0.75) * 0.9).toFixed(2));
  const co = ensureCargoOwnershipState(state);
  co.telemetry.overweightSlowdowns += 1;
  return 0.48;
}

export function loadResourceIntoNpcInventory(
  state: WorldState,
  npc: Subject,
  material: LotMaterial,
  amount: number,
): { loaded: number; overflow: number } {
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  const cap = getNpcFreeCarryAmount(state, npc, material);
  const loaded = Number(Math.max(0, Math.min(amount, cap.maxAmount)).toFixed(2));
  const overflow = Number(Math.max(0, amount - loaded).toFixed(2));
  if (loaded > 0 && inv) {
    const ecoId = material as EconomyResourceId;
    inv.resources[ecoId] = Number(((inv.resources[ecoId] ?? 0) + loaded).toFixed(2));
    if (material === 'grain') npc.pack.grain = Number((npc.pack.grain + loaded).toFixed(2));
    else if (material === 'water') npc.pack.water = Number((npc.pack.water + loaded).toFixed(2));
    ensureCargoOwnershipState(state).telemetry.cargoPickedUp += 1;
  }
  return { loaded, overflow };
}

export function unloadResourceFromNpcInventory(
  state: WorldState,
  npc: Subject,
  material: LotMaterial,
  amount: number,
): number {
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  if (!inv) return 0;
  const ecoId = material as EconomyResourceId;
  const have = inv.resources[ecoId] ?? 0;
  const taken = Number(Math.min(have, amount).toFixed(2));
  if (taken <= 0) return 0;
  inv.resources[ecoId] = Number((have - taken).toFixed(2));
  if (material === 'grain') npc.pack.grain = Number(Math.max(0, npc.pack.grain - taken).toFixed(2));
  else if (material === 'water') npc.pack.water = Number(Math.max(0, npc.pack.water - taken).toFixed(2));
  return taken;
}

// ============================================================================
// 3. DROPPED CARGO & RECONSTRUCTIVE CARGO MEMORY
// ============================================================================

export function recordCargoMemory(
  state: WorldState,
  npc: Subject,
  cargo: DroppedCargo,
  source: CargoMemoryRecord['source'],
  perceivedOwnerKind?: OwnershipRelationKind,
  causeIds?: string[],
): CargoMemoryRecord {
  const co = ensureCargoOwnershipState(state);
  const stress = clamp01((npc.rzx?.limbic?.threat ?? 0.3) * 0.65 + (npc.fatigue ?? 0) * 0.35);
  // Real reconstructive error: stressed/fleeing NPCs remember an approximate spot, calm NPCs remember accurately
  const errMag = source === 'self_drop' ? stress * 14 : source === 'rumor' ? 18 + stress * 22 : stress * 9;
  const ang = detRand(state.seed + state.tick * 31 + cargo.pos.x + npc.pos.z) * Math.PI * 2;
  const perceivedPos: Vec2 = {
    x: Number((cargo.pos.x + Math.cos(ang) * errMag).toFixed(1)),
    z: Number((cargo.pos.z + Math.sin(ang) * errMag).toFixed(1)),
  };
  const ownerKind = perceivedOwnerKind ?? perceiveCargoOwnership(state, npc, cargo);
  const rec: CargoMemoryRecord = {
    id: `cmem-${state.nextId++}`,
    cargoId: cargo.id,
    lotId: cargo.lotId,
    material: cargo.material,
    approxAmount: Number(Math.max(0.5, cargo.amount * (1 + (detRand(state.tick + 7) - 0.5) * stress * 0.25)).toFixed(1)),
    perceivedPos,
    actualOwnerId: ownerKind === 'self' ? npc.id : cargo.originalOwnerId,
    perceivedOwnerKind: ownerKind,
    reasonDropped: cargo.reason,
    recordedTick: state.tick,
    confidence: Number(clamp01(0.92 - stress * 0.35 - (source === 'rumor' ? 0.32 : 0)).toFixed(2)),
    positionalError: Number(errMag.toFixed(1)),
    verifiedAbsent: false,
    recovered: false,
    source,
  };
  co.cargoMemories[npc.id] ??= [];
  // Replace stale memory for the same cargo if re-observed
  const prevIdx = co.cargoMemories[npc.id].findIndex((m) => m.cargoId === cargo.id);
  if (prevIdx >= 0) co.cargoMemories[npc.id][prevIdx] = rec;
  else co.cargoMemories[npc.id].push(rec);
  if (co.cargoMemories[npc.id].length > 16) co.cargoMemories[npc.id].shift();

  // Mirror into genuine RZX episodic memory so PFC/Mirror/FeedbackLoop see it!
  encodeMemory(
    npc,
    {
      tick: state.tick,
      channel: source === 'rumor' ? 'rumor' : 'episodic',
      summary:
        source === 'self_drop'
          ? `Оставил ${cargo.amount} ${cargo.material} возле (${Math.round(perceivedPos.x)}, ${Math.round(perceivedPos.z)}): ${cargo.reason}.`
          : `Заметил груз (${cargo.material} ~${rec.approxAmount}, владелец: ${ownerKind}) возле (${Math.round(perceivedPos.x)}, ${Math.round(perceivedPos.z)}).`,
      sourceId: source === 'self_drop' ? npc.id : cargo.originalCarrierId ?? cargo.id,
      hopCount: source === 'rumor' ? 1 : 0,
      confidence: rec.confidence,
      emotionalCharge: source === 'self_drop' ? -0.35 : 0.15,
      salience: source === 'self_drop' ? 0.86 : 0.58,
      location: { ...perceivedPos },
      mutated: errMag > 10,
      objectiveEventId: causeIds?.[0],
    },
    state.ablation?.memoryEnabled !== false,
    () => `mem-cargo-${state.nextId++}`,
  );
  return rec;
}

export function dropCargoToWorld(
  state: WorldState,
  opts: {
    carrier?: Subject;
    lotId?: string;
    material: LotMaterial;
    amount: number;
    pos: Vec2;
    ownerId?: string;
    ownerHubId?: string;
    ownerFactionId?: string;
    reason: string;
    hidden?: boolean;
    contaminated?: boolean;
    causeIds?: string[];
  },
): DroppedCargo {
  const co = ensureCargoOwnershipState(state);
  const amt = Number(Math.max(0, opts.amount).toFixed(2));
  const loc = { x: Number(opts.pos.x.toFixed(1)), z: Number(opts.pos.z.toFixed(1)) };

  let lotId = opts.lotId;
  if (lotId && co.lots.some((l) => l.id === lotId)) {
    transitionResourceLot(state, lotId, opts.hidden ? 'hidden' : 'dropped_on_ground', {
      actorId: opts.carrier?.id,
      location: loc,
      amount: amt,
      ownerId: opts.ownerId ?? opts.carrier?.id,
      ownerFactionId: opts.ownerFactionId ?? opts.carrier?.factionId,
      claimStatus: opts.hidden ? 'personal' : 'abandoned',
      contaminated: opts.contaminated,
      reason: opts.reason,
      causeIds: opts.causeIds,
    });
  } else {
    const lot = registerResourceLot(state, {
      material: opts.material,
      amount: amt,
      state: opts.hidden ? 'hidden' : 'dropped_on_ground',
      originKind: 'hub_store',
      originEntityId: opts.ownerHubId ?? opts.carrier?.homeHubId ?? 'field',
      pos: loc,
      ownerId: opts.ownerId ?? opts.carrier?.id,
      ownerHubId: opts.ownerHubId ?? opts.carrier?.homeHubId,
      ownerFactionId: opts.ownerFactionId ?? opts.carrier?.factionId,
      claimStatus: opts.hidden ? 'personal' : 'abandoned',
      contaminated: opts.contaminated,
      reason: opts.reason,
      causeIds: opts.causeIds,
    });
    lotId = lot.id;
  }

  // Physically deduct from carrier inventory if dropped by a living/dying NPC
  if (opts.carrier && amt > 0) {
    unloadResourceFromNpcInventory(state, opts.carrier, opts.material, amt);
  }

  const cargo: DroppedCargo = {
    id: `cargo-${state.nextId++}`,
    lotId,
    material: opts.material,
    amount: amt,
    pos: loc,
    originalOwnerId: opts.ownerId ?? opts.carrier?.id,
    originalOwnerHubId: opts.ownerHubId ?? opts.carrier?.homeHubId,
    originalOwnerFactionId: opts.ownerFactionId ?? opts.carrier?.factionId,
    originalCarrierId: opts.carrier?.id,
    droppedTick: state.tick,
    reason: opts.reason,
    status: opts.hidden ? 'hidden' : 'on_ground',
    contaminated: Boolean(opts.contaminated),
    discoverableRadius: opts.hidden ? 14 : 34,
    claimIds: opts.ownerId || opts.carrier?.id ? [opts.ownerId ?? opts.carrier!.id] : [],
    history: [
      {
        tick: state.tick,
        actorId: opts.carrier?.id,
        action: opts.hidden ? 'hide' : 'drop',
        note: `${amt} ${opts.material}: ${opts.reason}`,
      },
    ],
  };
  co.droppedCargos.push(cargo);
  if (opts.hidden) co.telemetry.cargoHidden += 1;
  else co.telemetry.cargoDropped += 1;

  if (opts.carrier && opts.carrier.alive) {
    recordCargoMemory(state, opts.carrier, cargo, 'self_drop', 'self', opts.causeIds);
  }

  // Prune old resolved cargos cleanly
  if (co.droppedCargos.length > 140) {
    const active = co.droppedCargos.filter((c) => c.status === 'on_ground' || c.status === 'hidden');
    const resolved = co.droppedCargos.filter((c) => c.status !== 'on_ground' && c.status !== 'hidden').slice(-50);
    co.droppedCargos = active.concat(resolved);
  }
  return cargo;
}

/**
 * When an NPC dies, drop all physically carried grain/timber/stone/water/flour/cooked_food,
 * active transfer lots, pack cargo, and physical inventory items onto the exact death coordinates
 * (ZERO silent deletion, ZERO teleport to hub, ZERO duplicate drops!).
 */
export function dropAllNpcCargoOnDeath(state: WorldState, npc: Subject, causeSummary: string): DroppedCargo[] {
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  const created: DroppedCargo[] = [];

  // 1. Resolve any active in-transit ResourceTransferTasks owned by this carrier FIRST
  //    so physicalEconomy.ts NEVER drops a duplicate copy on the next tick.
  const pe = state.physicalEconomy;
  if (pe?.transfers) {
    for (const tr of pe.transfers) {
      if (tr.status !== 'in_transit' || tr.carrierNpcId !== npc.id) continue;
      const dropAmt = Number(tr.amount.toFixed(2));
      tr.status = 'lost';
      if (dropAmt >= 0.05) {
        created.push(
          dropCargoToWorld(state, {
            lotId: tr.lotId,
            carrier: npc,
            material: tr.material,
            amount: dropAmt,
            pos: { ...npc.pos },
            ownerId: npc.id,
            ownerHubId: tr.hubId ?? npc.homeHubId,
            ownerFactionId: npc.factionId,
            reason: `погиб перевозчик (${causeSummary})`,
          }),
        );
      }
    }
  }

  // 2. Drop any remaining inventory resources (excluding anything already unloaded above)
  const materials: LotMaterial[] = ['grain', 'timber', 'stone', 'flour', 'cooked_food', 'water'];
  if (inv) {
    for (const mat of materials) {
      const amt = inv.resources[mat as EconomyResourceId] ?? 0;
      if (amt >= 0.25) {
        created.push(
          dropCargoToWorld(state, {
            carrier: npc,
            material: mat,
            amount: amt,
            pos: { ...npc.pos },
            ownerId: npc.id,
            ownerHubId: npc.homeHubId,
            ownerFactionId: npc.factionId,
            reason: `погиб носитель (${causeSummary})`,
          }),
        );
      }
    }

    // 3. Drop physical items (tools, weapons, backpacks, garments) to ground registry so they persist!
    if (inv.items.length > 0) {
      const mc = ensureMaterialCultureState(state);
      for (const item of inv.items) {
        item.lifecycleState = 'lost';
        mc.droppedItems.push({
          dropId: `drop-death-${state.nextId++}`,
          item,
          pos: { ...npc.pos },
          droppedByNpcId: npc.id,
          droppedTick: state.tick,
          hubId: npc.homeHubId,
          reasonRu: `утрачено при гибели (${causeSummary})`,
          status: 'on_ground',
        });
      }
      inv.items = [];
      inv.equipment = {};
    }
  }

  // 4. Drop any legacy/expedition pack goods carried on npc.pack & zero pack
  if (npc.pack) {
    for (const pk of ['grain', 'timber', 'stone', 'water'] as const) {
      const pAmt = npc.pack[pk] ?? 0;
      if (pAmt >= 0.25) {
        created.push(
          dropCargoToWorld(state, {
            material: pk,
            amount: Number(pAmt.toFixed(2)),
            pos: { ...npc.pos },
            ownerId: npc.id,
            ownerHubId: npc.homeHubId,
            ownerFactionId: npc.factionId,
            reason: `поклажа погибшего (${causeSummary})`,
          }),
        );
      }
      npc.pack[pk] = 0;
    }
    npc.pack.tools = 0;
  }

  return created;
}

/**
 * Unified death state finalizer called by EVERY death pathway (metabolism, combat, raids,
 * executions, old age, hostility, undead hazards). Guarantees zero ghost tasks, zero stuck
 * transports, zero active animations on dead actors, zero dual-location cargo, and clean
 * leadership/army pruning.
 */
export function finalizeNpcDeathCleanup(state: WorldState, npc: Subject, causeSummary: string): DroppedCargo[] {
  npc.alive = false;
  npc.integrity = 0;
  npc.vel = { x: 0, z: 0 };
  npc.targetPos = undefined;
  npc.detainedUntilTick = undefined;
  npc.detainedAtHubId = undefined;
  npc.escortedByGuardId = undefined;
  npc.expeditionId = undefined;
  npc.talkPulse = 0;

  const dropped = dropAllNpcCargoOnDeath(state, npc, causeSummary);

  // Release any physical economy tasks & tree/rock reservations immediately
  const pe = state.physicalEconomy;
  if (pe) {
    for (const t of pe.farmTasks) {
      if (t.assignedNpcId === npc.id && (t.status === 'pending' || t.status === 'in_progress')) {
        t.status = 'failed';
      }
    }
    for (const t of pe.harvestTasks) {
      if (t.assignedNpcId === npc.id && t.status === 'in_progress') {
        t.status = 'failed';
      }
    }
    for (const t of pe.treeTasks) {
      if (t.assignedNpcId === npc.id && t.status === 'in_progress') {
        t.status = 'failed';
        const tree = pe.trees.find((tr) => tr.id === t.treeId);
        if (tree && tree.reservedByNpcId === npc.id) tree.reservedByNpcId = undefined;
      }
    }
    for (const t of pe.stoneTasks) {
      if (t.assignedNpcId === npc.id && t.status === 'in_progress') {
        t.status = 'failed';
        const rock = pe.rocks.find((rk) => rk.id === t.rockId);
        if (rock && rock.reservedByNpcId === npc.id) rock.reservedByNpcId = undefined;
      }
    }
  }

  // Unbind piloted carts & barges so transports never keep driving under a dead pilot
  if (npc.pilotingTransportId) {
    for (const c of state.carts ?? []) {
      if (c.driverId === npc.id) {
        c.driverId = undefined;
        c.status = 'unmanned';
      }
    }
    for (const b of state.barges ?? []) {
      if (b.captainId === npc.id) {
        b.captainId = undefined;
        b.status = 'unmanned';
      }
    }
    npc.pilotingTransportId = undefined;
  }

  // Interrupt any active card animations belonging to the deceased NPC
  if (Array.isArray(state.activeNpcAnimations)) {
    for (const a of state.activeNpcAnimations) {
      if (a.actorId === npc.id) a.outcome = 'interrupted';
    }
  }

  // Prune deceased NPC from fractional armies immediately
  const pa = state.politicsAndArmies as
    | {
        npcToArmyId?: Record<string, string>;
        armies?: Array<{ memberIds: string[]; commandNodes?: Array<{ memberIds: string[] }> }>;
      }
    | undefined;
  if (pa?.npcToArmyId?.[npc.id]) {
    delete pa.npcToArmyId[npc.id];
    for (const arm of pa.armies ?? []) {
      arm.memberIds = arm.memberIds.filter((id) => id !== npc.id);
      for (const cn of arm.commandNodes ?? []) {
        cn.memberIds = cn.memberIds.filter((id) => id !== npc.id);
      }
    }
  }

  // Clear hub leadership pointer if deceased was the hub leader
  for (const h of state.hubs ?? []) {
    if (h.leaderId === npc.id) {
      h.leaderId = undefined;
    }
  }

  // Prune deceased NPC from active expeditions so dead members never keep marching
  for (const exp of state.expeditions ?? []) {
    if (Array.isArray(exp.memberIds) && exp.memberIds.includes(npc.id)) {
      exp.memberIds = exp.memberIds.filter((id) => id !== npc.id);
    }
  }

  // Idempotently ensure a physical CorpseEntity exists for every dead NPC (matches registerCorpseFromDeath schema)
  if (!Array.isArray(state.corpses)) state.corpses = [];
  if (!state.corpses.some((c) => c.characterId === npc.id)) {
    const corpseId = `corpse-${state.nextId++}`;
    const isAlreadySkeletal = npc.undeadForm === 'skeleton';
    state.corpses.push({
      id: corpseId,
      characterId: npc.id,
      characterName: npc.name,
      formerFactionId: npc.factionId ?? 'faction-player',
      species: npc.species ?? 'human',
      pos: { ...npc.pos },
      deathTick: state.tick,
      causeOfDeath: causeSummary,
      bodyState: isAlreadySkeletal ? 'SKELETAL_REMAINS' : 'FRESH_CORPSE',
      integrity: 1,
      boneQuality: npc.species === 'orc' ? 0.95 : npc.species === 'elf' ? 0.85 : 0.8,
      fleshAmount: isAlreadySkeletal ? 0 : npc.species === 'orc' ? 1.0 : npc.species === 'elf' ? 0.65 : 0.8,
      lastStateChangeTick: state.tick,
      nextDecayCheckTick: state.tick + 120,
      inventorySnapshot: { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 },
      history: [{ tick: state.tick, event: `Смерть: ${causeSummary}` }],
    });
    npc.bodyId = corpseId;
    if (!npc.deathInfo) {
      npc.deathInfo = {
        cause: causeSummary,
        tick: state.tick,
        pos: { ...npc.pos },
        formerFactionId: npc.factionId ?? 'faction-player',
        formerSpecies: npc.species ?? 'human',
        formerHomeHubId: npc.homeHubId,
        postDeathLog: [{ tick: state.tick, action: `Тело образовано (${isAlreadySkeletal ? 'SKELETAL_REMAINS' : 'FRESH_CORPSE'})` }],
      };
    }
  }

  return dropped;
}

// ============================================================================
// 4. LOCAL NON-OMNISCIENT OWNERSHIP PERCEPTION
// ============================================================================

export function perceiveCargoOwnership(
  state: WorldState,
  observer: Subject,
  cargo: DroppedCargo,
): OwnershipRelationKind {
  // 1. Personal ownership remembered or matched directly
  if (cargo.originalOwnerId === observer.id || cargo.originalCarrierId === observer.id) return 'self';

  // 2. Observer only knows the owner if they witnessed them, share a hub/relation, or carry a memory!
  const relOwner = cargo.originalOwnerId ? observer.relations[cargo.originalOwnerId] : undefined;
  const relCarrier = cargo.originalCarrierId ? observer.relations[cargo.originalCarrierId] : undefined;
  const ownerSubj = cargo.originalOwnerId ? state.subjects.find((s) => s.id === cargo.originalOwnerId) : undefined;
  const sameHub = Boolean(cargo.originalOwnerHubId && cargo.originalOwnerHubId === observer.homeHubId);
  const sameFaction = Boolean(cargo.originalOwnerFactionId && cargo.originalOwnerFactionId === observer.factionId);
  const knowsOwner = Boolean(
    relOwner && (relOwner.familiarity >= 0.22 || relOwner.sharedEvents > 0) ||
    relCarrier && (relCarrier.familiarity >= 0.22 || relCarrier.sharedEvents > 0) ||
    sameHub ||
    sameFaction,
  );

  if (!knowsOwner) return 'unknown';
  if (ownerSubj) {
    const obsHub = state.hubs.find((h) => h.id === observer.homeHubId);
    if (obsHub && obsHub.leaderId === ownerSubj.id) return 'ruler';
  }
  if (relOwner && relOwner.trust >= 0.72 && relOwner.sharedEvents >= 2) return 'friend';
  if (sameFaction && !sameHub) return 'ally';
  if (sameHub) return 'settlement';
  const obsFac = state.factions.find((f) => f.id === observer.factionId);
  if (cargo.originalOwnerFactionId && obsFac?.diplomacy?.[cargo.originalOwnerFactionId] === 'alliance') return 'ally';
  if (cargo.originalOwnerFactionId && cargo.originalOwnerFactionId !== observer.factionId) return 'other_faction';
  if (relOwner && relOwner.familiarity >= 0.2) return 'specific_npc';
  return 'unknown';
}

// ============================================================================
// 5. RZX-DRIVEN DECISIONS: DANGER WITH CARGO, FOREIGN CARGO & ALLY RESCUE
// ============================================================================

export function evaluateCargoDangerResponse(
  state: WorldState,
  npc: Subject,
  threatLevel: number,
  nearbyAlly: Subject | undefined,
  cargoValue = 0.6,
): CargoDangerDecision {
  const sp = npc.species ?? 'human';
  const fear = clamp01(npc.rzx?.limbic?.threat ?? threatLevel);
  const inhibition = clamp01(npc.rzx?.prefrontal?.inhibition ?? 0.5);
  const focus = clamp01(npc.rzx?.prefrontal?.focus ?? 0.5);
  const agg = clamp01(npc.aggression ?? 0.3);
  const loyalty = clamp01(npc.loyalty ?? 0.6);

  // Undead never flee in fear
  if (sp === 'undead') return 'stand_and_fight';

  const fightScore = agg * 0.75 + (1 - fear) * 0.45 + (sp === 'orc' ? 0.22 : 0) - (npc.integrity < 0.4 ? 0.45 : 0);
  const hideScore = inhibition * 0.5 + focus * 0.35 + cargoValue * 0.35 + (sp === 'elf' ? 0.18 : 0) - Math.max(0, fear - 0.75) * 0.6;
  const dropFleeScore = fear * 0.85 + (1 - cargoValue) * 0.25 + (npc.fatigue ?? 0) * 0.25 + (npc.integrity < 0.5 ? 0.3 : 0);
  const transferScore = nearbyAlly ? (loyalty * 0.45 + (npc.relations[nearbyAlly.id]?.trust ?? 0.4) * 0.45 + 0.15) : -1;
  const holdRunScore = cargoValue * 0.55 + focus * 0.3 + (1 - npc.fatigue) * 0.25 - fear * 0.45;

  const scores: Array<[CargoDangerDecision, number]> = [
    ['stand_and_fight', fightScore],
    ['hide_cargo', hideScore],
    ['drop_and_flee', dropFleeScore],
    ['transfer_to_ally', transferScore],
    ['hold_and_run', holdRunScore],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][0];
}

export function evaluateForeignCargoReaction(
  state: WorldState,
  npc: Subject,
  cargo: DroppedCargo,
  perceivedOwner: OwnershipRelationKind,
): ForeignCargoReaction {
  const sp = npc.species ?? 'human';
  if (sp === 'undead') return 'leave_alone'; // Undead ignore ordinary grain unless contaminating

  const hungry = npc.energy < 0.42;
  const loyalty = clamp01(npc.loyalty ?? 0.6);
  const inhibition = clamp01(npc.rzx?.prefrontal?.inhibition ?? 0.55);
  const agg = clamp01(npc.aggression ?? 0.3);
  const trustOwner = cargo.originalOwnerId ? (npc.relations[cargo.originalOwnerId]?.trust ?? 0.45) : 0.45;
  const speciesStealBias = sp === 'orc' ? 0.26 : sp === 'elf' ? -0.14 : 0.0;
  const isFriendlyOwner =
    perceivedOwner === 'friend' || perceivedOwner === 'family' || perceivedOwner === 'ruler' || perceivedOwner === 'settlement' || perceivedOwner === 'ally';

  if (hungry && cargo.material === 'grain' && !cargo.contaminated && npc.energy < 0.25) {
    return 'emergency_use';
  }
  if (perceivedOwner === 'self') return 'return_to_owner';
  if (perceivedOwner === 'other_faction') {
    return agg + speciesStealBias >= 0.42 ? 'appropriate' : 'deliver_to_hub';
  }
  if (isFriendlyOwner) {
    if (loyalty + inhibition * 0.4 + trustOwner * 0.35 - speciesStealBias >= 0.85) {
      return perceivedOwner === 'settlement' || perceivedOwner === 'ruler' ? 'deliver_to_hub' : 'return_to_owner';
    }
    if (hungry || (npc.disobedienceScore ?? 0) > 0.5 || (agg + speciesStealBias >= 0.72 && trustOwner < 0.55)) {
      return 'steal';
    }
    return npc.rzx?.limbic?.threat > 0.55 ? 'report_to_guard' : 'deliver_to_hub';
  }
  // Unknown owner
  if (agg + speciesStealBias >= 0.52 || hungry) return 'appropriate';
  if (loyalty >= 0.58) return 'deliver_to_hub';
  return 'leave_alone';
}

export function applyForeignCargoInteraction(
  state: WorldState,
  npc: Subject,
  cargo: DroppedCargo,
): { decision: ForeignCargoReaction; perceivedOwner: OwnershipRelationKind; note: string } {
  const co = ensureCargoOwnershipState(state);
  const perceivedOwner = perceiveCargoOwnership(state, npc, cargo);
  const decision = evaluateForeignCargoReaction(state, npc, cargo, perceivedOwner);
  cargo.handledByNpcId = npc.id;
  cargo.handledTick = state.tick;

  if (decision === 'leave_alone') {
    cargo.history.push({ tick: state.tick, actorId: npc.id, action: 'leave_alone', note: `${npc.name} прошёл мимо (владелец: ${perceivedOwner})` });
    return { decision, perceivedOwner, note: 'оставлен без внимания' };
  }

  if (decision === 'report_to_guard') {
    recordCargoMemory(state, npc, cargo, 'witnessed', perceivedOwner);
    cargo.history.push({ tick: state.tick, actorId: npc.id, action: 'report_to_guard', note: `${npc.name} решил сообщить охране` });
    return { decision, perceivedOwner, note: 'сообщение охране' };
  }

  if (decision === 'emergency_use') {
    const eatAmt = Math.min(cargo.amount, 1.5);
    cargo.amount = Number((cargo.amount - eatAmt).toFixed(2));
    if (cargo.material === 'grain' || cargo.material === 'cooked_food') {
      npc.energy = clamp01(npc.energy + eatAmt * 0.25);
    }
    if (cargo.amount <= 0.1) cargo.status = 'recovered';
    transitionResourceLot(state, cargo.lotId, cargo.amount <= 0.1 ? 'consumed' : 'dropped_on_ground', {
      actorId: npc.id,
      location: cargo.pos,
      amount: cargo.amount,
      reason: `экстренное использование (${npc.name})`,
    });
    cargo.history.push({ tick: state.tick, actorId: npc.id, action: 'emergency_use', note: `${npc.name} взял ${eatAmt} ${cargo.material} от голода` });
    return { decision, perceivedOwner, note: `экстренно использовано ${eatAmt}` };
  }

  if (decision === 'steal' || decision === 'appropriate') {
    const { loaded } = loadResourceIntoNpcInventory(state, npc, cargo.material, cargo.amount);
    const taken = loaded;
    if (taken <= 0.1) {
      cargo.history.push({ tick: state.tick, actorId: npc.id, action: 'leave_alone', note: `${npc.name} не смог унести (нет свободной вместимости)` });
      return { decision: 'leave_alone', perceivedOwner, note: 'нет вместимости для переноски' };
    }
    cargo.amount = Number(Math.max(0, cargo.amount - taken).toFixed(2));
    cargo.status = cargo.amount <= 0.1 ? 'stolen' : 'on_ground';
    if (decision === 'steal') co.telemetry.cargoStolen += 1;
    else co.telemetry.cargoAppropriated += 1;
    transitionResourceLot(state, cargo.lotId, 'carried_by_npc', {
      actorId: npc.id,
      location: npc.pos,
      amount: taken,
      ownerId: npc.id,
      ownerFactionId: npc.factionId,
      currentCarrierId: npc.id,
      claimStatus: decision === 'steal' ? 'stolen' : 'disputed',
      reason: decision === 'steal' ? `украдено ${npc.name}` : `присвоено ${npc.name}`,
    });
    cargo.history.push({ tick: state.tick, actorId: npc.id, action: decision, note: `${npc.name} забрал ${taken} ${cargo.material} (${perceivedOwner})` });

    // Real social consequence if owner or witnesses are nearby!
    const witnesses = state.subjects.filter(
      (s) => s.alive && s.id !== npc.id && dist2(s.pos, cargo.pos) <= 45 && s.factionId === cargo.originalOwnerFactionId,
    );
    for (const w of witnesses.slice(0, 3)) {
      const rel = w.relations[npc.id];
      if (rel) {
        rel.trust = clamp01(rel.trust - 0.28);
        rel.wariness = clamp01(rel.wariness + 0.34);
      }
      encodeMemory(
        w,
        {
          tick: state.tick,
          channel: 'episodic',
          summary: `Видел, как ${npc.name} забрал чужой груз (${cargo.material}: ${taken}).`,
          sourceId: npc.id,
          hopCount: 0,
          confidence: 0.9,
          emotionalCharge: -0.5,
          salience: 0.85,
          location: { ...cargo.pos },
          mutated: false,
        },
        state.ablation?.memoryEnabled !== false,
        () => `mem-theft-${state.nextId++}`,
      );
      co.telemetry.theftsDiscoveredCount += 1;
    }
    return { decision, perceivedOwner, note: `${decision === 'steal' ? 'украдено' : 'присвоено'} ${taken}` };
  }

  // return_to_owner or deliver_to_hub
  const { loaded } = loadResourceIntoNpcInventory(state, npc, cargo.material, cargo.amount);
  const taken = loaded > 0 ? loaded : 0;
  if (taken <= 0) {
    recordCargoMemory(state, npc, cargo, 'witnessed', perceivedOwner);
    return { decision: 'report_to_guard', perceivedOwner, note: 'нет свободного места, запомнил груз' };
  }
  cargo.amount = Number(Math.max(0, cargo.amount - taken).toFixed(2));
  cargo.status = decision === 'return_to_owner' ? 'returned' : 'recovered';
  if (decision === 'return_to_owner') co.telemetry.cargoReturnedToOwner += 1;
  else co.telemetry.cargoDeliveredToHub += 1;

  transitionResourceLot(state, cargo.lotId, 'carried_by_npc', {
    actorId: npc.id,
    location: npc.pos,
    amount: taken,
    currentCarrierId: npc.id,
    claimStatus: cargo.originalOwnerId ? 'personal' : 'public_settlement',
    reason: decision === 'return_to_owner' ? `подобрано для возврата (${npc.name})` : `несёт на склад (${npc.name})`,
  });
  const home = state.hubs.find((h) => h.id === (cargo.originalOwnerHubId ?? npc.homeHubId));
  if (home) {
    requestNpcDirective(state, npc, {
      proposerModule: 'physicalCargo:returnCargo',
      actionKind: 'haul',
      intentCategory: 'logistics',
      targetId: home.id,
      targetPos: { ...home.pos },
      priority: 0.78,
      expectedOutcome: 0.8,
      risk: 0.14,
      reasonRu: decision === 'return_to_owner' ? 'возврат найденного груза' : 'доставка груза на склад',
      forceOnCrisisReflex: true,
    });
  }
  cargo.history.push({ tick: state.tick, actorId: npc.id, action: decision, note: `${npc.name} забрал ${taken} ${cargo.material} для передачи` });
  return { decision, perceivedOwner, note: `${decision} (${taken})` };
}

// ============================================================================
// 6. DEFENSE INCIDENT LIFECYCLE & ALLY RESCUE
// ============================================================================

export function recordDefenseIncident(
  state: WorldState,
  opts: {
    hubId: string;
    factionId: string;
    threatPos: Vec2;
    threatActorIds: string[];
    threatLevel: number;
    discoveredByNpcId: string;
    messengerTaskId?: string;
    causeIds?: string[];
  },
): DefenseIncident {
  const co = ensureCargoOwnershipState(state);
  const existing = co.defenseIncidents.find(
    (d) =>
      d.hubId === opts.hubId &&
      d.status === 'active' &&
      state.tick - d.discoveredTick < 80 &&
      dist2(d.threatPos, opts.threatPos) < 95,
  );
  if (existing) {
    for (const tid of opts.threatActorIds) {
      if (!existing.threatActorIds.includes(tid)) existing.threatActorIds.push(tid);
    }
    existing.threatLevel = Math.max(existing.threatLevel, opts.threatLevel);
    return existing;
  }
  const speciesSet = new Set<SpeciesId>();
  for (const id of opts.threatActorIds) {
    const s = state.subjects.find((x) => x.id === id);
    if (s) speciesSet.add(s.species ?? 'human');
  }
  const threatSpecies: SpeciesId | 'mixed' = speciesSet.size === 1 ? Array.from(speciesSet)[0] : 'mixed';
  const inc: DefenseIncident = {
    id: `def-${state.nextId++}`,
    hubId: opts.hubId,
    factionId: opts.factionId,
    threatPos: { ...opts.threatPos },
    threatActorIds: opts.threatActorIds.slice(0, 12),
    threatSpecies,
    threatLevel: Number(opts.threatLevel.toFixed(2)),
    discoveredTick: state.tick,
    discoveredByNpcId: opts.discoveredByNpcId,
    informedNpcIds: [opts.discoveredByNpcId],
    messengerTaskId: opts.messengerTaskId,
    messengerOutcome: opts.messengerTaskId ? 'traveling' : undefined,
    mobilizedNpcIds: [],
    joinedNpcIds: [],
    refusedNpcIds: [],
    arrivedNpcIds: [],
    foughtNpcIds: [],
    savedNpcIds: [],
    casualtyNpcIds: [],
    status: 'active',
    outcomeNote: 'Обнаружена угроза, ожидание реакции поселения',
    causeIds: opts.causeIds ?? [],
  };
  co.defenseIncidents.push(inc);
  co.telemetry.defenseIncidentsTotal += 1;
  if (co.defenseIncidents.length > 40) co.defenseIncidents.shift();
  return inc;
}

export function evaluateAllyRescue(
  state: WorldState,
  rescuer: Subject,
  woundedAlly: Subject,
  threatCountNearby: number,
): AllyRescueDecision {
  const co = ensureCargoOwnershipState(state);
  const fear = clamp01(rescuer.rzx?.limbic?.threat ?? 0.35);
  const trust = clamp01(rescuer.relations[woundedAlly.id]?.trust ?? 0.45);
  const loyalty = clamp01(rescuer.loyalty ?? 0.55);
  const risk = clamp01(threatCountNearby * 0.25 + fear * 0.55 + (1 - rescuer.integrity) * 0.35);
  const altruism = clamp01(trust * 0.5 + loyalty * 0.35 + (rescuer.rzx?.prefrontal?.inhibition ?? 0.5) * 0.2);

  if (risk > altruism + 0.28) {
    co.telemetry.rescueRefusedCount += 1;
    return 'refuse_too_risky';
  }
  co.telemetry.rescueAttemptedCount += 1;
  if (woundedAlly.energy < 0.35 && rescuer.pack.grain >= 1) return 'share_food_water';
  if (threatCountNearby >= 1 && rescuer.integrity >= 0.55) return 'cover_retreat';
  if (woundedAlly.integrity < 0.45) return 'help_wounded';
  return 'warn_flank';
}

// ============================================================================
// 7. MAIN PER-TICK ORCHESTRATOR (LOCAL, BOUNDED, ZERO OMNISCIENCE)
// ============================================================================

export function stepPhysicalCargoAndOwnership(state: WorldState, dt: number): void {
  const co = ensureCargoOwnershipState(state);
  const alive = state.subjects.filter((s) => s.alive);
  if (alive.length === 0) return;

  // 1. Slow natural spoilage of exposed ground cargo (grain/cooked_food)
  if (state.tick % 24 === 0) {
    for (const c of co.droppedCargos) {
      if (c.status !== 'on_ground' && c.status !== 'hidden') continue;
      if (c.material === 'grain' || c.material === 'cooked_food' || c.material === 'flour') {
        const age = state.tick - c.droppedTick;
        const rainMult = state.weather === 'rain' ? 1.8 : state.weather === 'snow' ? 0.5 : 1.0;
        if (age > 240 * (c.status === 'hidden' ? 1.6 : 1.0) / rainMult) {
          c.status = 'spoiled';
          co.telemetry.cargoSpoiled += 1;
          transitionResourceLot(state, c.lotId, 'spoiled', {
            location: c.pos,
            amount: 0,
            reason: 'испорчено на земле под открытым небом',
          });
          c.history.push({ tick: state.tick, action: 'spoil', note: `испорчено через ${age} тиков` });
        }
      }
    }
  }

  // 2. Danger check for living NPCs currently carrying physical grain/timber/stone!
  if (state.tick - co.lastDropCheckTick >= 6) {
    co.lastDropCheckTick = state.tick;
    const se = ensureSettlementEconomy(state);
    for (const npc of alive) {
      if ((npc.species ?? 'human') === 'undead') continue;
      const inv = se.inventories[npc.id];
      if (!inv) continue;
      const carriedGrain = inv.resources.grain ?? 0;
      const carriedTimber = inv.resources.timber ?? 0;
      const carriedStone = inv.resources.stone ?? 0;
      const carriedAny = carriedGrain + carriedTimber + carriedStone;
      if (carriedAny < 1.0) continue;

      const enemyNear = alive.find(
        (o) =>
          o.factionId !== npc.factionId &&
          dist2(o.pos, npc.pos) <= 40 &&
          ((o.species ?? 'human') === 'undead' || (o.aggression ?? 0) >= 0.48),
      );
      if (!enemyNear) continue;

      const threatVal = clamp01((enemyNear.species === 'undead' ? 0.78 : 0.55) + (1 - npc.integrity) * 0.25);
      ingestCognitiveSignal(
        npc,
        {
          kind: 'ThreatCue',
          tick: state.tick,
          intensity: threatVal,
          valence: -0.5,
          sourceId: enemyNear.id,
          location: { ...enemyNear.pos },
          summary: `Опасность при переноске груза (${enemyNear.name})`,
        },
        state.ablation?.rzxLimbicEnabled !== false,
      );
      const allyNear = alive.find((o) => o.id !== npc.id && o.factionId === npc.factionId && dist2(o.pos, npc.pos) <= 22);
      const decision = evaluateCargoDangerResponse(state, npc, threatVal, allyNear, Math.min(1, carriedAny / 6));

      const mainMat: LotMaterial = carriedGrain >= carriedTimber && carriedGrain >= carriedStone ? 'grain' : carriedTimber >= carriedStone ? 'timber' : 'stone';
      const mainAmt = mainMat === 'grain' ? carriedGrain : mainMat === 'timber' ? carriedTimber : carriedStone;

      if (decision === 'drop_and_flee' || decision === 'hide_cargo') {
        dropCargoToWorld(state, {
          carrier: npc,
          material: mainMat,
          amount: mainAmt,
          pos: { ...npc.pos },
          ownerId: npc.id,
          ownerHubId: npc.homeHubId,
          ownerFactionId: npc.factionId,
          hidden: decision === 'hide_cargo',
          reason: `замечена угроза (${enemyNear.name}, ${enemyNear.species ?? 'human'})`,
        });
        const home = state.hubs.find((h) => h.id === npc.homeHubId);
        if (home) {
          triggerEmergencyReflex(state, npc, 'physicalCargo:dropAndFlee', 'withdraw', 'retreat', { ...home.pos }, 'сбросил груз и отступает от угрозы');
        }
      } else if (decision === 'transfer_to_ally' && allyNear) {
        const cap = getNpcFreeCarryAmount(state, allyNear, mainMat);
        const moveAmt = Math.min(mainAmt, cap.maxAmount);
        if (moveAmt >= 0.5) {
          unloadResourceFromNpcInventory(state, npc, mainMat, moveAmt);
          loadResourceIntoNpcInventory(state, allyNear, mainMat, moveAmt);
          co.telemetry.cargoTransferredToAlly += 1;
        }
      } else if (decision === 'hold_and_run') {
        const home = state.hubs.find((h) => h.id === npc.homeHubId);
        if (home) {
          triggerEmergencyReflex(state, npc, 'physicalCargo:holdAndRun', 'withdraw', 'retreat', { ...home.pos }, 'отход домой с грузом');
        }
      }
      // stand_and_fight keeps cargo & lets normal combat resolve!
    }
  }

  // 3. Reconstructive cargo memory return & foreign cargo discovery (every 12 ticks)
  if (state.tick % 12 === 0) {
    const activeCargos = co.droppedCargos.filter((c) => c.status === 'on_ground' || c.status === 'hidden');
    for (const npc of alive) {
      if ((npc.species ?? 'human') === 'undead') continue;
      // Check own memories first when calm enough to verify/recover dropped bag — EVEN if activeCargos is empty (bag was stolen!)
      const mems = co.cargoMemories[npc.id] ?? [];
      const pendingMem = mems.find((m) => !m.recovered && !m.verifiedAbsent && state.tick - m.recordedTick >= 18);
      if (pendingMem && (npc.rzx?.limbic?.threat ?? 0) < 0.55) {
        const dMem = dist2(npc.pos, pendingMem.perceivedPos);
        if (dMem <= 18) {
          const real = co.droppedCargos.find((c) => c.id === pendingMem.cargoId && (c.status === 'on_ground' || c.status === 'hidden'));
          if (real && dist2(npc.pos, real.pos) <= 22) {
            const { loaded } = loadResourceIntoNpcInventory(state, npc, real.material, real.amount);
            if (loaded > 0) {
              real.amount = Number(Math.max(0, real.amount - loaded).toFixed(2));
              if (real.amount <= 0.1) real.status = 'recovered';
              pendingMem.recovered = true;
              co.telemetry.cargoRecoveredByOwner += 1;
              transitionResourceLot(state, real.lotId, 'carried_by_npc', {
                actorId: npc.id,
                location: npc.pos,
                amount: loaded,
                currentCarrierId: npc.id,
                claimStatus: 'personal',
                reason: `${npc.name} вернулся по памяти и подобрал груз`,
              });
              real.history.push({ tick: state.tick, actorId: npc.id, action: 'recover_by_memory', note: `${npc.name} вернул ${loaded} ${real.material}` });
            }
          } else {
            pendingMem.verifiedAbsent = true;
            co.telemetry.cargoMemoryMisses += 1;
            encodeMemory(
              npc,
              {
                tick: state.tick,
                channel: 'episodic',
                summary: `Проверил место памяти для ${pendingMem.material}, но груза там не оказалось.`,
                sourceId: npc.id,
                hopCount: 0,
                confidence: 0.9,
                emotionalCharge: -0.3,
                salience: 0.72,
                location: { ...pendingMem.perceivedPos },
                mutated: false,
              },
              state.ablation?.memoryEnabled !== false,
              () => `mem-miss-${state.nextId++}`,
            );
          }
        } else if (dMem <= 160 && !npc.expeditionId) {
          requestNpcDirective(state, npc, {
            proposerModule: 'physicalCargo:recoverMemory',
            actionKind: 'haul',
            intentCategory: 'logistics',
            targetId: pendingMem.cargoId,
            targetPos: { ...pendingMem.perceivedPos },
            priority: 0.72,
            expectedOutcome: 0.68,
            risk: 0.18,
            reasonRu: `возврат по памяти за грузом (${pendingMem.material})`,
            forceOnCrisisReflex: true,
          });
        }
      }

      // Local visual discovery of ANY active dropped cargo (no omniscience!)
      if (activeCargos.length > 0) {
        const seen = activeCargos.find(
          (c) => c.handledByNpcId !== npc.id && c.originalCarrierId !== npc.id && dist2(npc.pos, c.pos) <= c.discoverableRadius,
        );
        if (seen) {
          applyForeignCargoInteraction(state, npc, seen);
        }
      }
    }

    // 4. Local ally rescue & cover check (bounded per cycle)
    let rescues = 0;
    for (const wounded of alive) {
      if (rescues >= 4 || (wounded.species ?? 'human') === 'undead' || wounded.integrity >= 0.45) continue;
      const helper = alive.find(
        (h) => h.id !== wounded.id && h.factionId === wounded.factionId && h.integrity >= 0.55 && dist2(h.pos, wounded.pos) <= 32,
      );
      if (!helper) continue;
      const threatNear = alive.filter(
        (e) => e.factionId !== wounded.factionId && dist2(e.pos, wounded.pos) <= 36 && ((e.species ?? 'human') === 'undead' || (e.aggression ?? 0) >= 0.48),
      );
      if (threatNear.length === 0) continue;
      const decision = evaluateAllyRescue(state, helper, wounded, threatNear.length);
      let outcome: AllyRescueEvent['outcome'] = 'completed';
      let reason = `риск=${threatNear.length}`;
      if (decision === 'refuse_too_risky') {
        outcome = 'refused';
        reason = 'чрезмерный риск для спасателя';
      } else if (decision === 'share_food_water') {
        const give = Math.min(1, helper.pack.grain);
        helper.pack.grain -= give;
        wounded.pack.grain += give;
        wounded.energy = clamp01(wounded.energy + 0.25);
        co.telemetry.rescueCompletedCount += 1;
        reason = `передано ${give} зерна`;
      } else if (decision === 'help_wounded' || decision === 'cover_retreat') {
        requestNpcDirective(state, helper, {
          proposerModule: 'physicalCargo:allyRescue',
          actionKind: decision === 'cover_retreat' ? 'patrol' : 'converse',
          intentCategory: decision === 'cover_retreat' ? 'defend' : 'rescue',
          targetId: wounded.id,
          targetPos: decision === 'cover_retreat' ? { ...threatNear[0].pos } : { ...wounded.pos },
          priority: 0.88,
          expectedOutcome: 0.7,
          risk: 0.38,
          reasonRu: decision === 'cover_retreat' ? 'прикрытие отхода союзника' : 'помощь раненому союзнику',
          forceOnCrisisReflex: true,
        });
        const home = state.hubs.find((h) => h.id === wounded.homeHubId);
        if (home) {
          triggerEmergencyReflex(state, wounded, 'physicalCargo:woundedRetreat', 'withdraw', 'retreat', { ...home.pos }, 'эвакуация раненого домой');
        }
        wounded.integrity = clamp01(wounded.integrity + 0.04);
        co.telemetry.rescueCompletedCount += 1;
        reason = decision === 'cover_retreat' ? 'прикрытие отхода' : 'помощь раненому союзнику';
      }
      co.rescueEvents.push({
        id: `res-${state.nextId++}`,
        tick: state.tick,
        rescuerId: helper.id,
        allyId: wounded.id,
        decision,
        reason,
        outcome,
        location: { ...wounded.pos },
        causeIds: [],
      });
      if (co.rescueEvents.length > 40) co.rescueEvents.shift();
      rescues += 1;
    }
  }
  void dt;
}
