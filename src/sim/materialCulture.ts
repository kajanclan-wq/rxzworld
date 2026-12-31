/**
 * RZX — Unified Material Culture, Four-Value Model, Dropped Items,
 * Physical Trade/Barter/Gold Accounting, RZX Token-Driven Social Status Perception
 * & Authoritative Visual Equipment Bridge.
 *
 * Strictly EXTENDS existing systems (zero duplicate inventories/catalogs/RZX engines):
 *  - settlementCatalogs.ts (ITEM_CATALOG, RECIPE_CATALOG, RESOURCE_CATALOG)
 *  - settlementEconomy.ts (InventoryItemInstance, NpcInventory, EquipmentLoadout, transfer/equip/repair/craft)
 *  - programmableSkills.ts (NpcKnowledgeBank, executeSkillProgram, transmission)
 *  - rzx.ts / types.ts (native Greek ResonantTokens, AsymmetricRelation)
 */

import { requestNpcDirective } from './brainCore';
import {
  ITEM_CATALOG,
  RECIPE_CATALOG,
  type EconomyResourceId,
} from './settlementCatalogs';
import {
  computeNpcCarriedWeight,
  ensureSettlementEconomy,
  equipItemFromInventory,
  repairItem,
  syncNpcEffectiveCapacity,
  transferItemBetweenNpcs,
  unequipItemToInventory,
  type InventoryItemInstance,
  type ItemFourValues,
} from './settlementEconomy';
import { executeUnifiedCraftingProcess } from './programmableSkills';
import { ensurePredictiveIntegrationState, getPredictiveIntegrationConfig } from './rzxPredictiveMotivation';
import type { ResonantTokenId, SpeciesId, Subject, Vec2, WorldState } from './types';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

// ============================================================================
// 1. AUDITED RZX TOKEN SEMANTICS FOR MATERIAL-STATUS PERCEPTION
// ============================================================================

export interface AuditedTokenRole {
  tokenId: ResonantTokenId;
  semanticMeaningRu: string;
  polarity: number;
  materialStatusContributionRu: string;
  overloadRiskRu: string;
}

/** Exact mapping verified against src/sim/types.ts:20-29 and src/sim/rzx.ts:39-48 */
export const AUDITED_MATERIAL_TOKENS: AuditedTokenRole[] = [
  {
    tokenId: 'πολυεστιακη-ημιφωτιση',
    semanticMeaningRu: 'многофокусная полутень (многоточечное наблюдение)',
    polarity: 0.1,
    materialStatusContributionRu: 'повышает точность замечания деталей одежды, износа и рабочих инструментов',
    overloadRiskRu: 'низкий — только перцептивная фокусировка',
  },
  {
    tokenId: 'ελασματικη-συνυφανση-καθρεπτισμου',
    semanticMeaningRu: 'пластинчатое переплетение отражения (социальное зеркалирование)',
    polarity: 0.25,
    materialStatusContributionRu: 'усиливает восхищение престижем/роскошью и подражание внешним символам',
    overloadRiskRu: 'средний — не приравнивается к доверию',
  },
  {
    tokenId: 'ανασταλτικη-συνενοηση',
    semanticMeaningRu: 'тормозящая коммуникация (сдержанность/торможение)',
    polarity: -0.62,
    materialStatusContributionRu: 'гасит некритичное почтение к показной роскоши и усиливает осторожность в торге',
    overloadRiskRu: 'низкий — согласуется с PFC торможением',
  },
  {
    tokenId: 'ενσυναισθητικη-ασαφεια-ενεργοποιησης',
    semanticMeaningRu: 'эмпатическая неясность активации (настороженность)',
    polarity: -0.45,
    materialStatusContributionRu: 'усиливает подозрительность к происхождению богатства и чужой роскоши',
    overloadRiskRu: 'средний — зависит от известных фактов о краже',
  },
  {
    tokenId: 'εντροπικη-πληροφορικοτητα-καθρεπτισμου',
    semanticMeaningRu: 'энтропийная информативность отражения (шум/слухи)',
    polarity: -0.22,
    materialStatusContributionRu: 'повышает субъективную неопределённость оценки истинной цены и честности',
    overloadRiskRu: 'низкий — сохраняет невсезнание наблюдателя',
  },
  {
    tokenId: 'μεταδιαλεκτικος-συναισθητικος-συντονισμος',
    semanticMeaningRu: 'метадиалектический эмпатический резонанс (кооперация)',
    polarity: 0.78,
    materialStatusContributionRu: 'смещает оценку от внешней роскоши к ремесленному мастерству и надёжности',
    overloadRiskRu: 'низкий — усиливает уважение к труду',
  },
];

// ============================================================================
// 2. EXPLICIT TOOL & MATERIAL DEPENDENCY GRAPH (PRIMITIVE -> ADVANCED)
// ============================================================================

export interface ToolDependencyNode {
  id: string;
  tier: 0 | 1 | 2 | 3;
  inputs: string[];
  workplace?: string;
  requiresTools: string[];
}

export const TOOL_DEPENDENCY_GRAPH: ToolDependencyNode[] = [
  { id: 'simple_stick', tier: 0, inputs: ['timber'], requiresTools: [] },
  { id: 'rope', tier: 0, inputs: ['grain'], requiresTools: [] },
  { id: 'wooden_mallet', tier: 1, inputs: ['timber', 'stone'], workplace: 'primitive_workshop', requiresTools: [] },
  { id: 'stone_axe', tier: 1, inputs: ['timber', 'stone'], requiresTools: [] },
  { id: 'simple_knife', tier: 1, inputs: ['timber', 'stone'], requiresTools: [] },
  { id: 'primitive_tunic', tier: 1, inputs: ['grain'], requiresTools: [] },
  { id: 'simple_sack', tier: 1, inputs: ['grain'], requiresTools: [] },
  { id: 'woven_basket', tier: 1, inputs: ['timber'], requiresTools: [] },
  { id: 'belt_pouch', tier: 1, inputs: ['grain', 'timber'], requiresTools: [] },
  { id: 'backpack', tier: 2, inputs: ['grain', 'timber'], workplace: 'primitive_workshop', requiresTools: [] },
  { id: 'tool_belt', tier: 2, inputs: ['grain', 'timber'], workplace: 'primitive_workshop', requiresTools: [] },
  { id: 'metal_parts', tier: 2, inputs: ['metal'], workplace: 'smithy', requiresTools: ['smith_tools'] },
  { id: 'builder_hammer', tier: 3, inputs: ['metal_parts', 'timber'], workplace: 'smithy', requiresTools: ['smith_tools'] },
  { id: 'axe', tier: 3, inputs: ['metal', 'timber'], workplace: 'smithy', requiresTools: ['smith_tools'] },
  { id: 'pickaxe', tier: 3, inputs: ['metal', 'timber'], workplace: 'smithy', requiresTools: ['smith_tools'] },
  { id: 'hand_saw', tier: 3, inputs: ['metal', 'timber'], workplace: 'smithy', requiresTools: ['smith_tools'] },
  { id: 'merchant_robe', tier: 3, inputs: ['grain', 'metal'], workplace: 'primitive_workshop', requiresTools: [] },
  { id: 'silk_ornament', tier: 3, inputs: ['metal', 'stone'], workplace: 'primitive_workshop', requiresTools: ['chisel'] },
];

// ============================================================================
// 3. STATE, DROPPED WORLD ITEMS, TRADES, SUBJECTIVE PERCEPTION & ABLATIONS
// ============================================================================

export interface DroppedWorldItem {
  dropId: string;
  item: InventoryItemInstance;
  pos: Vec2;
  hubId?: string;
  droppedTick: number;
  droppedByNpcId: string;
  reasonRu: string;
  status: 'on_ground' | 'recovered' | 'stolen';
}

export interface TradeOffer {
  id: string;
  createdTick: number;
  sellerId: string;
  buyerId: string;
  offeredItemInstanceId: string;
  requestedGold: number;
  barterItemInstanceId?: string;
  requestedResource?: { resourceId: EconomyResourceId; amount: number };
  baseValue: number;
  status: 'proposed' | 'accepted' | 'in_transit' | 'completed' | 'rejected' | 'failed';
  reasonRu: string;
  deliveryEtaTick?: number;
}

export interface MaterialStatusBelief {
  observerId: string;
  targetId: string;
  lastObservedTick: number;
  observedLuxury: number; // 0..1 (visible appearance only!)
  observedWear: number; // 0..1
  observedHasTools: boolean;
  observedHasBackpack: boolean;
  inferredWealth: number; // 0..1 (may diverge from actual gold!)
  inferredCompetence: number; // 0..1
  admiration: number; // 0..1
  respect: number; // 0..1
  suspicion: number; // 0..1
  trustDeltaApplied: number;
  knownTheftEvidence: boolean;
  summaryRu: string;
}

export interface MaterialCausalTrace {
  tick: number;
  actorId: string;
  rzxSummary: string;
  perceivedNeedRu: string;
  knowledgeRu: string;
  alternativesRu: string;
  selectedActionRu: string;
  validationRu: string;
  outcomeRu: string;
  socialFeedbackRu?: string;
}

export interface MaterialCultureAblation {
  withoutRzxMotivation?: boolean;
  withoutActionProgram?: boolean;
  withoutEquipmentCapacity?: boolean;
  withoutPhysicalCrafting?: boolean;
  withoutStatusPerception?: boolean;
  withoutReputationFeedback?: boolean;
  withoutTrade?: boolean;
  withoutTransmission?: boolean;
}

export interface MaterialCultureTelemetry {
  itemsCreatedByMotivation: number;
  itemsEquippedAuto: number;
  itemsRepairedAuto: number;
  itemsDropped: number;
  itemsRecovered: number;
  containerSpills: number;
  tradesProposed: number;
  tradesAccepted: number;
  tradesRejected: number;
  tradesDelayedDelivery: number;
  tradesCompleted: number;
  goldTransferredTotal: number;
  barterCompleted: number;
  statusObservations: number;
  statusDivergences: number;
  theftReputationDrops: number;
  capacityBlockedEvents: number;
}

export interface MaterialCultureState {
  initialized: boolean;
  lastStepTick: number;
  droppedItems: DroppedWorldItem[];
  trades: TradeOffer[];
  statusBeliefs: Record<string, MaterialStatusBelief>; // `${observerId}->${targetId}`
  knownCraftCompetence: Record<string, number>; // npcId -> demonstrated craft skill 0..1
  knownTheftActors: Record<string, string[]>; // observerId -> targetIds known to hold stolen items
  traces: MaterialCausalTrace[];
  telemetry: MaterialCultureTelemetry;
}

const STORE_KEY = '__materialCulture' as const;

export function getMaterialAblation(state: WorldState): MaterialCultureAblation {
  return (((state.ablation as unknown) as Record<string, unknown> | undefined)?.materialCulture as MaterialCultureAblation | undefined) ?? {};
}

export function setMaterialAblation(state: WorldState, patch: MaterialCultureAblation): void {
  const abl = ((state.ablation ?? {}) as unknown) as Record<string, unknown>;
  abl.materialCulture = { ...((abl.materialCulture as MaterialCultureAblation | undefined) ?? {}), ...patch };
  state.ablation = (abl as unknown) as WorldState['ablation'];
}

export function ensureMaterialCultureState(state: WorldState): MaterialCultureState {
  const holder = state as unknown as Record<string, MaterialCultureState>;
  if (!holder[STORE_KEY]) {
    holder[STORE_KEY] = {
      initialized: true,
      lastStepTick: -1,
      droppedItems: [],
      trades: [],
      statusBeliefs: {},
      knownCraftCompetence: {},
      knownTheftActors: {},
      traces: [],
      telemetry: {
        itemsCreatedByMotivation: 0,
        itemsEquippedAuto: 0,
        itemsRepairedAuto: 0,
        itemsDropped: 0,
        itemsRecovered: 0,
        containerSpills: 0,
        tradesProposed: 0,
        tradesAccepted: 0,
        tradesRejected: 0,
        tradesDelayedDelivery: 0,
        tradesCompleted: 0,
        goldTransferredTotal: 0,
        barterCompleted: 0,
        statusObservations: 0,
        statusDivergences: 0,
        theftReputationDrops: 0,
        capacityBlockedEvents: 0,
      },
    };
  }
  return holder[STORE_KEY];
}

function pushTrace(mc: MaterialCultureState, trace: MaterialCausalTrace): void {
  mc.traces.push(trace);
  if (mc.traces.length > 60) mc.traces.shift();
}

// ============================================================================
// 4. FOUR SEPARATED VALUES & SUBJECTIVE PRICE FORMATION
// ============================================================================

export function evaluateItemFourValues(item: InventoryItemInstance): ItemFourValues {
  const def = ITEM_CATALOG[item.itemId];
  const durFactor = item.maxDurability > 0 ? clamp01(item.durability / item.maxDurability) : 1;
  const q = item.craftingQuality ?? item.quality ?? 1.0;
  const lux = item.ornamentation ?? def?.luxuryLevel ?? 0.1;
  const utility = Math.round((def?.baseUtility ?? 45) * q * (0.35 + 0.65 * durFactor));
  const exchange = Number(((def?.baseExchangeValue ?? 6) * q * (0.3 + 0.7 * durFactor) * (1 + (item.rarity ?? lux * 0.4) * 0.4)).toFixed(1));
  const symbolic = Math.round((item.values?.symbolic ?? def?.baseSymbolic ?? 10) + ((item.previousOwnerIds?.length ?? 0) > 0 ? 12 : 0));
  const socialPrestige = Math.round((def?.basePrestige ?? Math.round(lux * 85)) * (0.65 + 0.35 * (item.cleanliness ?? 0.9)) * (0.5 + 0.5 * durFactor));
  const out = { utility, exchange, symbolic, socialPrestige };
  item.values = out;
  return out;
}

export function evaluatePriceForObserver(
  state: WorldState,
  observer: Subject,
  other: Subject,
  item: InventoryItemInstance,
): number {
  const base = evaluateItemFourValues(item).exchange;
  const rel = observer.relations[other.id];
  const trust = rel?.trust ?? 0.45;
  const restraint = observer.rzx.tokens['ανασταλτικη-συνενοηση']?.activation ?? 0.3;
  const entropy = observer.rzx.tokens['εντροπικη-πληροφορικοτητα-καθρεπτισμου']?.activation ?? 0.3;
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[observer.id];
  const urgencyMult = inv && computeNpcCarriedWeight(inv) > inv.maxWeight * 0.75 && ITEM_CATALOG[item.itemId]?.category === 'container' ? 1.35 : 1.0;
  // Different observers genuinely disagree on price!
  const priceMult = urgencyMult * (1.12 - trust * 0.18 - restraint * 0.12 + (entropy - 0.3) * 0.25);
  return Number(Math.max(1, base * Math.max(0.55, priceMult)).toFixed(1));
}

// ============================================================================
// 5. WORLD GROUND DROPS & SAFE CONTAINER LOSS/RECOVERY
// ============================================================================

export function putItemIntoContainer(
  state: WorldState,
  npcId: string,
  itemInstanceId: string,
  containerInstanceId: string,
): { ok: boolean; reasonRu: string } {
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npcId];
  if (!inv) return { ok: false, reasonRu: 'нет инвентаря' };
  const item = inv.items.find((i) => i.instanceId === itemInstanceId);
  const cont = inv.items.find((i) => i.instanceId === containerInstanceId && ITEM_CATALOG[i.itemId]?.category === 'container');
  if (!item || !cont) return { ok: false, reasonRu: 'предмет или контейнер не найден' };
  if (item.instanceId === cont.instanceId) return { ok: false, reasonRu: 'нельзя положить контейнер сам в себя' };
  const contDef = ITEM_CATALOG[cont.itemId];
  const currentChildren = inv.items.filter((i) => i.containerInstanceId === cont.instanceId);
  if (currentChildren.length >= (contDef?.capacitySlotsBonus ?? 4)) {
    return { ok: false, reasonRu: 'контейнер полон (лимит ячеек)' };
  }
  item.containerInstanceId = cont.instanceId;
  item.locationKind = 'container';
  return { ok: true, reasonRu: `помещено в ${contDef?.nameRu ?? cont.itemId}` };
}

/**
 * Physically drops an item (e.g. backpack) to the world ground.
 * Any items inside the container are NOT deleted — they spill cleanly to the ground right next to it!
 */
export function dropItemToWorld(
  state: WorldState,
  npc: Subject,
  instanceId: string,
  reasonRu = 'утеряно/сброшено',
): { ok: boolean; dropped?: DroppedWorldItem; spilledCount: number } {
  const se = ensureSettlementEconomy(state);
  const mc = ensureMaterialCultureState(state);
  const inv = se.inventories[npc.id];
  if (!inv) return { ok: false, spilledCount: 0 };
  const idx = inv.items.findIndex((i) => i.instanceId === instanceId);
  if (idx < 0) return { ok: false, spilledCount: 0 };

  const { spilledItemIds } = unequipItemToInventory(state, npc.id, instanceId);
  const [item] = inv.items.splice(idx, 1);
  item.lifecycleState = 'lost';
  item.locationKind = 'world_ground';
  item.containerInstanceId = undefined;

  const drop: DroppedWorldItem = {
    dropId: `drop-${state.nextId++}`,
    item,
    pos: { ...npc.pos },
    hubId: npc.homeHubId,
    droppedTick: state.tick,
    droppedByNpcId: npc.id,
    reasonRu,
    status: 'on_ground',
  };
  mc.droppedItems.push(drop);
  mc.telemetry.itemsDropped += 1;

  // Spill nested children to world ground alongside the dropped container (ZERO silent deletion!)
  let spilledCount = 0;
  for (const childId of spilledItemIds) {
    const cIdx = inv.items.findIndex((i) => i.instanceId === childId);
    if (cIdx >= 0) {
      const [child] = inv.items.splice(cIdx, 1);
      child.lifecycleState = 'lost';
      child.locationKind = 'world_ground';
      child.containerInstanceId = undefined;
      mc.droppedItems.push({
        dropId: `drop-${state.nextId++}`,
        item: child,
        pos: { x: npc.pos.x + 0.6 * (spilledCount + 1), z: npc.pos.z + 0.3 },
        hubId: npc.homeHubId,
        droppedTick: state.tick,
        droppedByNpcId: npc.id,
        reasonRu: `выпало из контейнера ${ITEM_CATALOG[item.itemId]?.nameRu ?? item.itemId}`,
        status: 'on_ground',
      });
      spilledCount += 1;
    }
  }
  if (spilledCount > 0) mc.telemetry.containerSpills += 1;
  syncNpcEffectiveCapacity(inv);
  return { ok: true, dropped: drop, spilledCount };
}

export function pickupWorldItem(state: WorldState, npc: Subject, dropId: string): { ok: boolean; reasonRu: string } {
  const se = ensureSettlementEconomy(state);
  const mc = ensureMaterialCultureState(state);
  const inv = se.inventories[npc.id];
  const drop = mc.droppedItems.find((d) => d.dropId === dropId && d.status === 'on_ground');
  if (!inv || !drop) return { ok: false, reasonRu: 'предмет не найден на земле' };
  if (dist2(npc.pos, drop.pos) > 12) return { ok: false, reasonRu: 'слишком далеко от предмета' };
  const weight = ITEM_CATALOG[drop.item.itemId]?.weight ?? 1;
  if (computeNpcCarriedWeight(inv) + weight > inv.maxWeight) {
    mc.telemetry.capacityBlockedEvents += 1;
    return { ok: false, reasonRu: 'недостаточно грузоподъёмности' };
  }
  const stolen = drop.droppedByNpcId !== npc.id;
  drop.item.previousOwnerIds = [...(drop.item.previousOwnerIds ?? []), drop.item.ownerId].slice(-8);
  drop.item.ownerId = npc.id;
  drop.item.locationKind = 'npc_inventory';
  drop.item.lifecycleState = 'carried';
  if (stolen) {
    drop.item.stolenFlag = true;
    drop.status = 'stolen';
  } else {
    drop.status = 'recovered';
  }
  inv.items.push(drop.item);
  mc.telemetry.itemsRecovered += 1;
  return { ok: true, reasonRu: stolen ? 'подобран чужой предмет' : 'предмет возвращён владельцу' };
}

// ============================================================================
// 6. REAL PHYSICAL TRADE, BARTER, GOLD CONSERVATION & DELIVERY OBLIGATIONS
// ============================================================================

export function proposeTradeOffer(
  state: WorldState,
  seller: Subject,
  buyer: Subject,
  offeredItemInstanceId: string,
  opts: { requestedGold?: number; barterItemInstanceId?: string; requestedResource?: { resourceId: EconomyResourceId; amount: number } } = {},
): { ok: boolean; offer?: TradeOffer; reasonRu: string } {
  const mc = ensureMaterialCultureState(state);
  if (getMaterialAblation(state).withoutTrade) {
    return { ok: false, reasonRu: 'торговля отключена (ablation)' };
  }
  const se = ensureSettlementEconomy(state);
  const sInv = se.inventories[seller.id];
  const bInv = se.inventories[buyer.id];
  if (!sInv || !bInv) return { ok: false, reasonRu: 'отсутствует инвентарь' };
  const item = sInv.items.find((i) => i.instanceId === offeredItemInstanceId);
  if (!item) return { ok: false, reasonRu: 'продавец не владеет этим предметом' };
  if (item.lifecycleState === 'offered_for_trade' || item.lifecycleState === 'in_transit') {
    return { ok: false, reasonRu: 'предмет уже зарезервирован другой сделкой' };
  }

  const baseValue = evaluateItemFourValues(item).exchange;
  const reqGold = opts.requestedGold ?? (opts.barterItemInstanceId || opts.requestedResource ? 0 : baseValue);
  item.lifecycleState = 'offered_for_trade';
  const offer: TradeOffer = {
    id: `trade-${state.nextId++}`,
    createdTick: state.tick,
    sellerId: seller.id,
    buyerId: buyer.id,
    offeredItemInstanceId,
    requestedGold: Number(Math.max(0, reqGold).toFixed(1)),
    barterItemInstanceId: opts.barterItemInstanceId,
    requestedResource: opts.requestedResource,
    baseValue,
    status: 'proposed',
    reasonRu: 'ожидает решения покупателя',
  };
  mc.trades.push(offer);
  mc.telemetry.tradesProposed += 1;
  return { ok: true, offer, reasonRu: 'предложение создано' };
}

export function respondToTradeOffer(
  state: WorldState,
  offerId: string,
  accept: boolean,
): { ok: boolean; status: TradeOffer['status']; reasonRu: string } {
  const mc = ensureMaterialCultureState(state);
  const se = ensureSettlementEconomy(state);
  const offer = mc.trades.find((t) => t.id === offerId);
  if (!offer || offer.status !== 'proposed') return { ok: false, status: offer?.status ?? 'failed', reasonRu: 'сделка недоступна' };

  const seller = state.subjects.find((s) => s.id === offer.sellerId && s.alive);
  const buyer = state.subjects.find((s) => s.id === offer.buyerId && s.alive);
  const sInv = seller ? se.inventories[seller.id] : undefined;
  const bInv = buyer ? se.inventories[buyer.id] : undefined;
  const offeredItem = sInv?.items.find((i) => i.instanceId === offer.offeredItemInstanceId);
  if (!seller || !buyer || !sInv || !bInv || !offeredItem) {
    if (offeredItem) offeredItem.lifecycleState = 'carried';
    offer.status = 'failed';
    offer.reasonRu = 'участник или предмет недоступны';
    return { ok: false, status: 'failed', reasonRu: offer.reasonRu };
  }

  if (!accept) {
    offeredItem.lifecycleState = 'carried';
    offer.status = 'rejected';
    offer.reasonRu = 'отклонено покупателем';
    mc.telemetry.tradesRejected += 1;
    return { ok: true, status: 'rejected', reasonRu: offer.reasonRu };
  }

  // Validate gold / barter / resource payment strictly
  const buyerGold = bInv.gold ?? 0;
  if (offer.requestedGold > buyerGold) {
    offeredItem.lifecycleState = 'carried';
    offer.status = 'rejected';
    offer.reasonRu = `недостаточно золота (${buyerGold.toFixed(1)}/${offer.requestedGold.toFixed(1)})`;
    mc.telemetry.tradesRejected += 1;
    return { ok: false, status: 'rejected', reasonRu: offer.reasonRu };
  }
  if (offer.barterItemInstanceId && !bInv.items.some((i) => i.instanceId === offer.barterItemInstanceId)) {
    offeredItem.lifecycleState = 'carried';
    offer.status = 'rejected';
    offer.reasonRu = 'нет товара для бартера';
    mc.telemetry.tradesRejected += 1;
    return { ok: false, status: 'rejected', reasonRu: offer.reasonRu };
  }
  if (offer.requestedResource && (bInv.resources[offer.requestedResource.resourceId] ?? 0) < offer.requestedResource.amount) {
    offeredItem.lifecycleState = 'carried';
    offer.status = 'rejected';
    offer.reasonRu = 'недостаточно ресурса для обмена';
    mc.telemetry.tradesRejected += 1;
    return { ok: false, status: 'rejected', reasonRu: offer.reasonRu };
  }

  // Validate carrying capacity (unless ablation disables equipment-based capacity)
  const itemW = ITEM_CATALOG[offeredItem.itemId]?.weight ?? 1;
  if (!getMaterialAblation(state).withoutEquipmentCapacity && computeNpcCarriedWeight(bInv) + itemW > bInv.maxWeight) {
    offeredItem.lifecycleState = 'carried';
    offer.status = 'rejected';
    offer.reasonRu = 'недостаточно грузоподъёмности покупателя';
    mc.telemetry.capacityBlockedEvents += 1;
    mc.telemetry.tradesRejected += 1;
    return { ok: false, status: 'rejected', reasonRu: offer.reasonRu };
  }

  // Physical distance check: distant offers create real in_transit delivery obligation (ZERO teleport!)
  const d = dist2(seller.pos, buyer.pos);
  if (d > 28) {
    offeredItem.lifecycleState = 'in_transit';
    offeredItem.locationKind = 'in_transit';
    offer.status = 'in_transit';
    offer.deliveryEtaTick = state.tick + Math.max(12, Math.round(d / 4));
    offer.reasonRu = `ожидает физической доставки (${d.toFixed(0)} м)`;
    mc.telemetry.tradesAccepted += 1;
    mc.telemetry.tradesDelayedDelivery += 1;
    return { ok: true, status: 'in_transit', reasonRu: offer.reasonRu };
  }

  return completePhysicalTradeTransfer(state, offer, seller, buyer);
}

function completePhysicalTradeTransfer(
  state: WorldState,
  offer: TradeOffer,
  seller: Subject,
  buyer: Subject,
): { ok: boolean; status: TradeOffer['status']; reasonRu: string } {
  const mc = ensureMaterialCultureState(state);
  const se = ensureSettlementEconomy(state);
  const sInv = se.inventories[seller.id];
  const bInv = se.inventories[buyer.id];
  if (!sInv || !bInv) return { ok: false, status: 'failed', reasonRu: 'нет инвентаря' };

  // Transfer payment ONCE (strict conservation!)
  if (offer.requestedGold > 0) {
    if ((bInv.gold ?? 0) < offer.requestedGold) {
      offer.status = 'failed';
      offer.reasonRu = 'золото исчезло до завершения сделки';
      return { ok: false, status: 'failed', reasonRu: offer.reasonRu };
    }
    bInv.gold = Number(((bInv.gold ?? 0) - offer.requestedGold).toFixed(2));
    sInv.gold = Number(((sInv.gold ?? 0) + offer.requestedGold).toFixed(2));
    mc.telemetry.goldTransferredTotal = Number((mc.telemetry.goldTransferredTotal + offer.requestedGold).toFixed(2));
  }
  if (offer.barterItemInstanceId) {
    const okBarter = transferItemBetweenNpcs(state, buyer.id, seller.id, offer.barterItemInstanceId);
    if (!okBarter) {
      offer.status = 'failed';
      offer.reasonRu = 'бартерный предмет утрачен';
      return { ok: false, status: 'failed', reasonRu: offer.reasonRu };
    }
    mc.telemetry.barterCompleted += 1;
  }
  if (offer.requestedResource) {
    const r = offer.requestedResource.resourceId;
    const amt = offer.requestedResource.amount;
    bInv.resources[r] = Number(Math.max(0, (bInv.resources[r] ?? 0) - amt).toFixed(2));
    sInv.resources[r] = Number(((sInv.resources[r] ?? 0) + amt).toFixed(2));
    mc.telemetry.barterCompleted += 1;
  }

  // Transfer main physical item EXACTLY ONCE
  const transferred = transferItemBetweenNpcs(state, seller.id, buyer.id, offer.offeredItemInstanceId);
  if (!transferred) {
    offer.status = 'failed';
    offer.reasonRu = 'товар продавца утрачен';
    return { ok: false, status: 'failed', reasonRu: offer.reasonRu };
  }
  offer.status = 'completed';
  offer.reasonRu = 'физическая передача завершена';
  mc.telemetry.tradesAccepted += 1;
  mc.telemetry.tradesCompleted += 1;
  return { ok: true, status: 'completed', reasonRu: offer.reasonRu };
}

export function stepTradeDeliveries(state: WorldState): void {
  const mc = ensureMaterialCultureState(state);
  const piCfg = getPredictiveIntegrationConfig(state);
  const piState = ensurePredictiveIntegrationState(state);
  for (const offer of mc.trades) {
    if (offer.status !== 'in_transit') continue;
    const seller = state.subjects.find((s) => s.id === offer.sellerId && s.alive);
    const buyer = state.subjects.find((s) => s.id === offer.buyerId && s.alive);
    if (!seller || !buyer) {
      offer.status = 'failed';
      offer.reasonRu = 'участник доставки погиб';
      continue;
    }
    if (dist2(seller.pos, buyer.pos) <= 28) {
      completePhysicalTradeTransfer(state, offer, seller, buyer);
      continue;
    }
    if (piCfg.physicalLogisticsAndRuinRepair) {
      // Route seller (or assigned courier) physically toward buyer — ZERO magic teleport on ETA!
      if (!seller.expeditionId && seller.rzx.limbic.threat < 0.55) {
        requestNpcDirective(state, seller, {
          proposerModule: 'materialCulture:tradeDelivery',
          actionKind: 'deliver',
          intentCategory: 'trade',
          targetId: buyer.id,
          targetPos: { ...buyer.pos },
          priority: 0.74,
          expectedOutcome: 0.8,
          risk: 0.12,
          reasonRu: `доставка товара покупателю ${buyer.name}`,
          forceOnCrisisReflex: true,
        });
        piState.telemetry.tradeCarriersAssigned += 1;
      }
      offer.reasonRu = `перевозчик идёт к покупателю (${Math.round(dist2(seller.pos, buyer.pos))} м)`;
    }
  }
}

// ============================================================================
// 7. OBSERVER-DEPENDENT RZX MATERIAL-STATUS PERCEPTION (ZERO OMNISCIENCE!)
// ============================================================================

export function recordKnownTheftEvidence(state: WorldState, observerId: string, culpritId: string): void {
  const mc = ensureMaterialCultureState(state);
  const list = mc.knownTheftActors[observerId] ?? [];
  if (!list.includes(culpritId)) list.push(culpritId);
  mc.knownTheftActors[observerId] = list;
  mc.telemetry.theftReputationDrops += 1;
}

export function recordCraftCompetenceEvidence(state: WorldState, npcId: string, delta = 0.12): void {
  const mc = ensureMaterialCultureState(state);
  mc.knownCraftCompetence[npcId] = Number(clamp01((mc.knownCraftCompetence[npcId] ?? 0.2) + delta).toFixed(2));
}

export function perceiveNpcMaterialStatus(
  state: WorldState,
  observer: Subject,
  target: Subject,
): MaterialStatusBelief | null {
  const mc = ensureMaterialCultureState(state);
  if (getMaterialAblation(state).withoutStatusPerception) return null;
  if (observer.id === target.id) return null;
  const se = ensureSettlementEconomy(state);
  const tInv = se.inventories[target.id];
  if (!tInv) return null;

  // Observer sees ONLY equipped outer appearance (NEVER private gold balance or unequipped bag contents!)
  const wornIds = Object.values(tInv.equipment).filter((v): v is string => Boolean(v));
  let maxLux = 0;
  let wearSum = 0;
  let wornCount = 0;
  let hasBackpack = false;
  let hasTools = false;
  for (const id of wornIds) {
    const inst = tInv.items.find((i) => i.instanceId === id);
    if (!inst) continue;
    const def = ITEM_CATALOG[inst.itemId];
    if (!def) continue;
    maxLux = Math.max(maxLux, inst.ornamentation ?? def.luxuryLevel ?? 0);
    wearSum += inst.maxDurability > 0 ? 1 - clamp01(inst.durability / inst.maxDurability) : 0;
    wornCount += 1;
    if (def.slot === 'backContainer') hasBackpack = true;
    if (def.toolKind) hasTools = true;
  }
  const avgWear = wornCount > 0 ? wearSum / wornCount : 0.3;

  // Native audited RZX Greek token activations (observer-specific!)
  const acuity = observer.rzx.tokens['πολυεστιακη-ημιφωτιση']?.activation ?? 0.4;
  const mirrorPrestige = observer.rzx.tokens['ελασματικη-συνυφανση-καθρεπτισμου']?.activation ?? 0.4;
  const restraint = observer.rzx.tokens['ανασταλτικη-συνενοηση']?.activation ?? 0.35;
  const ambiguity = observer.rzx.tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης']?.activation ?? 0.35;
  const entropy = observer.rzx.tokens['εντροπικη-πληροφορικοτητα-καθρεπτισμου']?.activation ?? 0.3;
  const resonance = observer.rzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος']?.activation ?? 0.45;

  const knownTheft = (mc.knownTheftActors[observer.id] ?? []).includes(target.id);
  const knownSkill = mc.knownCraftCompetence[target.id] ?? 0;
  const rel = observer.relations[target.id];
  const prevTrust = rel?.trust ?? 0.45;

  // Non-omniscient inferred wealth (distorted by entropy & acuity)
  const inferredWealth = clamp01(maxLux * (0.7 + acuity * 0.3) + (entropy - 0.5) * 0.16);
  const inferredCompetence = clamp01(knownSkill * 0.72 + (hasTools ? 0.18 : 0) + (1 - avgWear) * 0.1);

  // Admiration vs Skepticism/Suspicion diverge naturally by observer RZX tokens!
  const admiration = clamp01(
    maxLux * (mirrorPrestige * 0.85 - restraint * 0.55) +
    knownSkill * resonance * 0.35 -
    (knownTheft ? 0.6 : 0),
  );
  const respect = clamp01(
    inferredCompetence * (0.55 + resonance * 0.45) +
    (maxLux < 0.25 ? restraint * 0.28 : 0) +
    (1 - avgWear) * 0.12 -
    (knownTheft ? 0.5 : 0),
  );
  const suspicion = clamp01(
    maxLux * (ambiguity * 0.65 + restraint * 0.45) +
    (knownTheft ? 0.72 : 0) +
    Math.max(0, 0.5 - prevTrust) * 0.4,
  );

  // Bounded trust delta (luxury ALONE never buys trust if unreliable or thief!)
  let trustDelta = 0;
  if (!getMaterialAblation(state).withoutReputationFeedback && observer.relations[target.id]) {
    if (knownTheft) trustDelta = -0.18;
    else if (prevTrust < 0.35 && maxLux > 0.6) trustDelta = -0.04; // unreliable richly dressed NPC
    else if (knownSkill > 0.5 && resonance > 0.55) trustDelta = 0.05; // skilled poor craftsperson earns respect!
    else if (admiration > 0.55 && suspicion < 0.35) trustDelta = 0.03;
    else if (suspicion > 0.6) trustDelta = -0.04;
    if (trustDelta !== 0) {
      observer.relations[target.id].trust = clamp01(observer.relations[target.id].trust + trustDelta);
      observer.relations[target.id].wariness = clamp01(observer.relations[target.id].wariness - trustDelta * 0.6);
    }
  }

  const key = `${observer.id}->${target.id}`;
  const prev = mc.statusBeliefs[key];
  if (prev && Math.abs(prev.admiration - admiration) + Math.abs(prev.suspicion - suspicion) > 0.15) {
    mc.telemetry.statusDivergences += 1;
  }

  const belief: MaterialStatusBelief = {
    observerId: observer.id,
    targetId: target.id,
    lastObservedTick: state.tick,
    observedLuxury: Number(maxLux.toFixed(2)),
    observedWear: Number(avgWear.toFixed(2)),
    observedHasTools: hasTools,
    observedHasBackpack: hasBackpack,
    inferredWealth: Number(inferredWealth.toFixed(2)),
    inferredCompetence: Number(inferredCompetence.toFixed(2)),
    admiration: Number(admiration.toFixed(2)),
    respect: Number(respect.toFixed(2)),
    suspicion: Number(suspicion.toFixed(2)),
    trustDeltaApplied: Number(trustDelta.toFixed(2)),
    knownTheftEvidence: knownTheft,
    summaryRu: knownTheft
      ? 'недоверие: известно о краже'
      : suspicion > 0.55
        ? 'скепсис/подозрение к показной роскоши'
        : admiration > 0.55
          ? 'восхищение статусом/одеянием'
          : respect > 0.55
            ? 'уважение к ремеслу и скромности'
            : 'нейтральная оценка',
  };
  mc.statusBeliefs[key] = belief;
  mc.telemetry.statusObservations += 1;
  return belief;
}

// ============================================================================
// 8. VISUAL EQUIPMENT SYNC BRIDGE (AUTHORITATIVE SIMULATION -> 3D RIG)
// ============================================================================

export type WeaponVisualSubtype =
  | 'axe'
  | 'pickaxe'
  | 'hammer'
  | 'saw'
  | 'shovel'
  | 'knife'
  | 'spear'
  | 'sword'
  | 'stick'
  | 'none';

export type ActiveTaskAnimKind =
  | 'chop'
  | 'mine'
  | 'build'
  | 'farm'
  | 'carry'
  | 'sleep'
  | 'rest'
  | 'eat'
  | 'drink'
  | 'craft'
  | 'flee'
  | 'patrol'
  | 'social'
  | 'combat'
  | 'idle';

export interface NpcLiveAnimState {
  activeTaskAnim: ActiveTaskAnimKind;
  carriedMaterial: 'grain' | 'flour' | 'cooked_meal' | 'timber' | 'stone' | 'water' | null;
  carriedAmount: number;
  fearLevel: number;
  aggressionLevel: number;
  isWounded: boolean;
  fatigueRatio: number;
  isDetained: boolean;
}

export type ItemAttachmentPoint = 'hand_r' | 'belt' | 'back' | 'none';
export type ItemConditionVisual = 'new' | 'worn' | 'damaged' | 'broken' | 'none';

export interface VisualEquipmentSummary {
  hasBackpack: boolean;
  hasCloak: boolean;
  hasHeadwear: boolean;
  hasWeapon: boolean;
  hasArmor: boolean;
  hasLuxuryGarment: boolean;
  hasFootwear: boolean;
  hasBeltPouch: boolean;
  hasGloves: boolean;
  hasBodyClothing: boolean;
  weaponSubtype: WeaponVisualSubtype;
  activeToolId?: string;
  attachmentPoint: ItemAttachmentPoint;
  twoHanded: boolean;
  freeHands: 0 | 1 | 2;
  weaponCondition: ItemConditionVisual;
  armorCondition: ItemConditionVisual;
  bodyColorHex: number;
  cloakColorHex: number;
  headwearColorHex: number;
  footwearColorHex: number;
  isWounded: boolean;
  fatigueRatio: number;
  activeTaskAnim: ActiveTaskAnimKind;
  equippedSlotCount: number;
}

function classifyCondition(item?: InventoryItemInstance): ItemConditionVisual {
  if (!item) return 'none';
  if (item.durability <= 0) return 'broken';
  const r = item.durability / Math.max(1, item.maxDurability);
  if (r >= 0.72) return 'new';
  if (r >= 0.4) return 'worn';
  return 'damaged';
}

function resolveClothingColor(itemId?: string, species: SpeciesId = 'human'): number {
  if (!itemId) {
    if (species === 'orc') return 0x5b402f;
    if (species === 'elf') return 0x4e7a6d;
    if (species === 'undead') return 0x484d52;
    return 0x7d6b56;
  }
  if (itemId === 'merchant_robe') return 0x7c2d36;
  if (itemId === 'silk_ornament') return 0xc59a38;
  if (itemId === 'travel_cloak') return 0x3b4e3a;
  if (itemId === 'work_apron') return 0x6b4b32;
  if (itemId === 'leather_vest' || itemId === 'leather_boots') return 0x5a3e28;
  if (itemId === 'iron_mail') return 0x6e757d;
  if (itemId === 'primitive_tunic') return 0x9c8b6d;
  return 0x6c604e;
}

function resolveWeaponSubtype(itemId?: string): WeaponVisualSubtype {
  if (!itemId) return 'none';
  if (itemId.includes('pickaxe')) return 'pickaxe';
  if (itemId.includes('axe')) return 'axe';
  if (itemId.includes('hammer') || itemId.includes('mallet')) return 'hammer';
  if (itemId.includes('saw')) return 'saw';
  if (itemId.includes('shovel')) return 'shovel';
  if (itemId.includes('knife') || itemId.includes('dagger')) return 'knife';
  if (itemId.includes('spear')) return 'spear';
  if (itemId.includes('sword') || itemId.includes('blade')) return 'sword';
  if (itemId.includes('stick') || itemId.includes('club')) return 'stick';
  return 'stick';
}

function isTwoHandedSubtype(st: WeaponVisualSubtype): boolean {
  return st === 'spear' || st === 'pickaxe' || st === 'axe' || st === 'shovel' || st === 'saw';
}

function resolveActiveTaskAnim(state: WorldState, npc: Subject): ActiveTaskAnimKind {
  if (!npc.alive) return 'idle';
  const threat = npc.rzx?.limbic?.threat ?? 0;
  const intent = npc.rzx?.sharedIntent?.actionKind;
  const agg = npc.aggression ?? 0;

  // Immediate high-priority physical survival & combat states first
  if (intent === 'withdraw') return 'flee';
  if (threat > 0.72 || (agg > 0.72 && threat > 0.55)) return 'combat';

  // Recent physiological consumption/rest from survivalState (COH-10)
  const surv = state.survivalState as
    | { profiles?: Record<string, { lastAteTick: number; lastDrankTick: number; restMode?: string }> }
    | undefined;
  const survProf = surv?.profiles?.[npc.id];
  if (survProf) {
    if (survProf.lastAteTick > 0 && state.tick - survProf.lastAteTick <= 3) return 'eat';
    if (survProf.lastDrankTick > 0 && state.tick - survProf.lastDrankTick <= 3) return 'drink';
    if (survProf.restMode === 'sleeping') return 'sleep';
    if (survProf.restMode === 'resting') return 'rest';
  }

  // Physical economy tasks ONLY play working animations when physically near the work target! (COH-09)
  const pe = state.physicalEconomy;
  if (pe) {
    const activeTr = pe.transfers.find((t) => t.carrierNpcId === npc.id && t.status === 'in_transit');
    if (activeTr) return 'carry';

    const treeTask = pe.treeTasks.find((t) => t.assignedNpcId === npc.id && t.status === 'in_progress');
    if (treeTask) {
      const tree = pe.trees.find((tr) => tr.id === treeTask.treeId);
      if (tree && Math.hypot(tree.pos.x - npc.pos.x, tree.pos.z - npc.pos.z) <= 26) return 'chop';
    }
    const stoneTask = pe.stoneTasks.find((t) => t.assignedNpcId === npc.id && t.status === 'in_progress');
    if (stoneTask) {
      const rock = pe.rocks.find((rk) => rk.id === stoneTask.rockId);
      if (rock && Math.hypot(rock.pos.x - npc.pos.x, rock.pos.z - npc.pos.z) <= 26) return 'mine';
    }
    const findPlotPos = (plotId: string) => {
      for (const f of pe.fields) {
        const pl = f.plots.find((p) => p.id === plotId);
        if (pl) return pl.pos;
      }
      return undefined;
    };
    const farmTask = pe.farmTasks.find((t) => t.assignedNpcId === npc.id && (t.status === 'in_progress' || t.status === 'pending'));
    if (farmTask?.plotId) {
      const pPos = findPlotPos(farmTask.plotId);
      if (pPos && Math.hypot(pPos.x - npc.pos.x, pPos.z - npc.pos.z) <= 26) return 'farm';
    }
    const harvTask = pe.harvestTasks.find((t) => t.assignedNpcId === npc.id && t.status === 'in_progress');
    if (harvTask?.plotId) {
      const pPos = findPlotPos(harvTask.plotId);
      if (pPos && Math.hypot(pPos.x - npc.pos.x, pPos.z - npc.pos.z) <= 26) return 'farm';
    }
  }

  // Settlement construction (already proximity-gated <= 24m)
  const se = ensureSettlementEconomy(state);
  if (
    se.projects.some(
      (p) =>
        (p.status === 'construction' || p.status === 'site_preparation' || p.status === 'maintenance') &&
        (p.initiatorId === npc.id || p.participants.includes(npc.id)) &&
        Math.hypot(p.location.x - npc.pos.x, p.location.z - npc.pos.z) <= 24,
    )
  ) {
    return 'build';
  }

  // Crafting / forging / workshop intent when physically near home hub
  if (intent === 'craft-tools' || intent === 'build') {
    const hub = state.hubs.find((h) => h.id === npc.homeHubId);
    if (hub && Math.hypot(hub.pos.x - npc.pos.x, hub.pos.z - npc.pos.z) <= hub.radius + 22) {
      return intent === 'build' ? 'build' : 'craft';
    }
  }

  // Carrying physical pack/inventory cargo visibly
  const packSum = (npc.pack?.grain ?? 0) + (npc.pack?.timber ?? 0) + (npc.pack?.stone ?? 0) + (npc.pack?.water ?? 0);
  if (packSum >= 1.5) return 'carry';

  const cs = (state as unknown as { __constructionSkills?: { occupancy?: Record<string, { occupants: string[]; sleepingCount: number }> } }).__constructionSkills;
  if (
    (state.hourOfDay < 6 || state.hourOfDay >= 21) &&
    npc.fatigue > 0.45 &&
    cs?.occupancy &&
    Object.values(cs.occupancy).some((o) => o.sleepingCount > 0 && o.occupants.includes(npc.id))
  ) {
    return 'sleep';
  }
  if (intent === 'rest') return 'rest';
  if (intent === 'patrol' || npc.silhouette === 'guard' || npc.silhouette === 'scout') {
    const speed = Math.hypot(npc.vel?.x ?? 0, npc.vel?.z ?? 0);
    if (speed > 0.25) return 'patrol';
  }
  if (npc.talkPulse > 0.2) return 'social';
  return 'idle';
}

/**
 * Lightweight every-frame visual/animation state resolver (COH-09 / COH-10):
 * avoids the 12-tick equipment summary cache lag and returns exact carried cargo
 * plus RZX emotional posture modulation directly from authoritative WorldState.
 */
export function resolveNpcLiveAnimState(state: WorldState, npc: Subject): NpcLiveAnimState {
  const activeTaskAnim = resolveActiveTaskAnim(state, npc);
  let carriedMaterial: NpcLiveAnimState['carriedMaterial'] = null;
  let carriedAmount = 0;

  const activeTr = state.physicalEconomy?.transfers.find(
    (t) => t.carrierNpcId === npc.id && t.status === 'in_transit',
  );
  if (activeTr) {
    carriedMaterial = activeTr.material as NpcLiveAnimState['carriedMaterial'];
    carriedAmount = activeTr.amount;
  } else if (npc.pack) {
    const entries: Array<['grain' | 'timber' | 'stone' | 'water', number]> = [
      ['timber', npc.pack.timber ?? 0],
      ['stone', npc.pack.stone ?? 0],
      ['grain', npc.pack.grain ?? 0],
      ['water', npc.pack.water ?? 0],
    ];
    entries.sort((a, b) => b[1] - a[1]);
    if (entries[0][1] >= 1.0) {
      carriedMaterial = entries[0][0];
      carriedAmount = entries[0][1];
    }
  }

  return {
    activeTaskAnim,
    carriedMaterial,
    carriedAmount,
    fearLevel: clamp01(npc.rzx?.limbic?.threat ?? 0),
    aggressionLevel: clamp01(npc.aggression ?? 0),
    isWounded: (npc.integrity ?? 1) < 0.65,
    fatigueRatio: clamp01(npc.fatigue ?? 0),
    isDetained: Boolean(npc.detainedUntilTick && npc.detainedUntilTick > state.tick),
  };
}

export function getNpcVisualEquipmentSummary(state: WorldState, npc: Subject): VisualEquipmentSummary {
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  const activeTaskAnim = resolveActiveTaskAnim(state, npc);
  const isWounded = (npc.integrity ?? 1) < 0.65;
  const fatigueRatio = Math.max(0, Math.min(1, npc.fatigue ?? 0));
  if (!inv) {
    return {
      hasBackpack: false,
      hasCloak: false,
      hasHeadwear: false,
      hasWeapon: false,
      hasArmor: false,
      hasLuxuryGarment: false,
      hasFootwear: false,
      hasBeltPouch: false,
      hasGloves: false,
      hasBodyClothing: false,
      weaponSubtype: 'none',
      attachmentPoint: 'none',
      twoHanded: false,
      freeHands: activeTaskAnim === 'carry' ? 0 : 2,
      weaponCondition: 'none',
      armorCondition: 'none',
      bodyColorHex: resolveClothingColor(undefined, sp),
      cloakColorHex: 0x3b4e3a,
      headwearColorHex: 0x5c4632,
      footwearColorHex: 0x4b3828,
      isWounded,
      fatigueRatio,
      activeTaskAnim,
      equippedSlotCount: 0,
    };
  }
  const eq = inv.equipment;
  const wornIds = Object.values(eq).filter((v): v is string => Boolean(v));
  const body = eq.bodyClothingInstanceId ? inv.items.find((i) => i.instanceId === eq.bodyClothingInstanceId) : undefined;
  const armor = eq.armorInstanceId ? inv.items.find((i) => i.instanceId === eq.armorInstanceId) : undefined;
  const cloak = eq.cloakInstanceId ? inv.items.find((i) => i.instanceId === eq.cloakInstanceId) : undefined;
  const headwear = eq.headwearInstanceId ? inv.items.find((i) => i.instanceId === eq.headwearInstanceId) : undefined;
  const footwear = eq.footwearInstanceId ? inv.items.find((i) => i.instanceId === eq.footwearInstanceId) : undefined;
  const jew = eq.jewelryInstanceId ? inv.items.find((i) => i.instanceId === eq.jewelryInstanceId) : undefined;
  const weaponItem = eq.weaponInstanceId ? inv.items.find((i) => i.instanceId === eq.weaponInstanceId) : undefined;
  const fallbackTool = !weaponItem
    ? inv.items.find((i) => {
        const cat = ITEM_CATALOG[i.itemId]?.category;
        return cat === 'tool' && i.durability > 0 && (activeTaskAnim === 'chop' || activeTaskAnim === 'mine' || activeTaskAnim === 'build' || activeTaskAnim === 'farm');
      })
    : undefined;
  const shownWeapon = weaponItem ?? fallbackTool;
  const weaponSubtype = resolveWeaponSubtype(shownWeapon?.itemId);
  const weaponCondition = classifyCondition(shownWeapon);
  const armorCondition = classifyCondition(armor);

  // Authoritative draw/stow attachment rule (broken items are NEVER drawn into active hand!)
  const activelyUsingTool =
    activeTaskAnim === 'chop' ||
    activeTaskAnim === 'mine' ||
    activeTaskAnim === 'build' ||
    activeTaskAnim === 'farm' ||
    activeTaskAnim === 'combat';
  let attachmentPoint: ItemAttachmentPoint = 'none';
  if (shownWeapon) {
    if (activelyUsingTool && weaponCondition !== 'broken') {
      attachmentPoint = 'hand_r';
    } else if (weaponSubtype === 'hammer' || weaponSubtype === 'knife' || weaponSubtype === 'saw' || weaponSubtype === 'stick') {
      attachmentPoint = 'belt';
    } else {
      attachmentPoint = 'back';
    }
  }
  const twoHanded = attachmentPoint === 'hand_r' ? isTwoHandedSubtype(weaponSubtype) : activeTaskAnim === 'carry';
  const freeHands: 0 | 1 | 2 =
    activeTaskAnim === 'carry' || (attachmentPoint === 'hand_r' && twoHanded)
      ? 0
      : attachmentPoint === 'hand_r'
        ? 1
        : 2;

  const hasLuxuryGarment = (body && (ITEM_CATALOG[body.itemId]?.luxuryLevel ?? 0) >= 0.65) || Boolean(jew);
  const hasBeltPouch = Boolean(eq.beltInstanceId) || inv.items.some((i) => i.itemId === 'belt_pouch' || i.itemId === 'tool_belt');
  return {
    hasBackpack: Boolean(eq.backContainerInstanceId),
    hasCloak: Boolean(cloak),
    hasHeadwear: Boolean(headwear),
    hasWeapon: Boolean(shownWeapon),
    hasArmor: Boolean(armor),
    hasLuxuryGarment: Boolean(hasLuxuryGarment),
    hasFootwear: Boolean(footwear),
    hasBeltPouch,
    hasGloves: Boolean(eq.glovesInstanceId),
    hasBodyClothing: Boolean(body),
    weaponSubtype,
    activeToolId: shownWeapon?.itemId,
    attachmentPoint,
    twoHanded,
    freeHands,
    weaponCondition,
    armorCondition,
    bodyColorHex: resolveClothingColor(body?.itemId, sp),
    cloakColorHex: resolveClothingColor(cloak?.itemId, sp),
    headwearColorHex: resolveClothingColor(headwear?.itemId, sp),
    footwearColorHex: resolveClothingColor(footwear?.itemId, sp),
    isWounded,
    fatigueRatio,
    activeTaskAnim,
    equippedSlotCount: wornIds.length,
  };
}

// ============================================================================
// 9. AUTONOMOUS RZX MATERIAL CULTURE STEP (EVENT-DRIVEN, BOUNDED)
// ============================================================================

export function stepMaterialCulture(state: WorldState, _dt: number): void {
  const mc = ensureMaterialCultureState(state);
  if (state.tick - mc.lastStepTick < 24) return;
  mc.lastStepTick = state.tick;

  const se = ensureSettlementEconomy(state);
  const abl = getMaterialAblation(state);

  // 1. Advance delayed physical trade deliveries
  if (!abl.withoutTrade) {
    stepTradeDeliveries(state);
  }

  // 2. Bounded autonomous material motivation (up to 6 living NPCs per cadence window)
  const alive = state.subjects.filter((s) => s.alive);
  if (alive.length === 0) return;

  const startIdx = (state.tick * 7) % alive.length;
  const batchSize = Math.min(6, alive.length);
  for (let i = 0; i < batchSize; i++) {
    const npc = alive[(startIdx + i) % alive.length];
    const inv = se.inventories[npc.id];
    const hub = state.hubs.find((h) => h.id === npc.homeHubId);
    if (!inv || !hub) continue;
    const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
    syncNpcEffectiveCapacity(inv);

    // 2a. Auto-equip better owned wearable/container/tool if slot is empty (never grants free items!)
    for (const item of inv.items) {
      if (item.durability <= 0 || item.lifecycleState === 'offered_for_trade' || item.lifecycleState === 'in_transit') continue;
      const def = ITEM_CATALOG[item.itemId];
      if (!def?.slot) continue;
      const currentWorn = Object.values(inv.equipment).includes(item.instanceId);
      if (currentWorn) continue;
      const slotEmpty =
        (def.slot === 'backContainer' && !inv.equipment.backContainerInstanceId) ||
        (def.slot === 'belt' && !inv.equipment.beltInstanceId) ||
        (def.slot === 'cloak' && !inv.equipment.cloakInstanceId) ||
        (def.slot === 'weapon' && !inv.equipment.weaponInstanceId) ||
        (def.slot === 'offhand' && !inv.equipment.offhandInstanceId) ||
        (def.slot === 'armor' && !inv.equipment.armorInstanceId) ||
        (def.slot === 'headwear' && !inv.equipment.headwearInstanceId) ||
        (def.slot === 'gloves' && !inv.equipment.glovesInstanceId) ||
        (def.slot === 'legClothing' && !inv.equipment.legClothingInstanceId) ||
        (def.slot === 'footwear' && !inv.equipment.footwearInstanceId);
      if (slotEmpty) {
        const eq = equipItemFromInventory(state, npc.id, item.instanceId);
        if (eq.ok) mc.telemetry.itemsEquippedAuto += 1;
      }
    }

    // 2b. Repair damaged tool/clothing instead of replacing — ONLY when physically at hub! (COH-13)
    const atHubForCraft = dist2(npc.pos, hub.pos) <= hub.radius + 24 && !npc.expeditionId;
    const damaged = inv.items.find((it) => it.durability < it.maxDurability * 0.45 && it.durability >= 0);
    if (atHubForCraft && damaged && !abl.withoutRzxMotivation && !abl.withoutPhysicalCrafting) {
      const rep = repairItem(state, hub, damaged);
      if (rep.ok) {
        damaged.lifecycleState = 'under_repair';
        mc.telemetry.itemsRepairedAuto += 1;
        pushTrace(mc, {
          tick: state.tick,
          actorId: npc.id,
          rzxSummary: `mode=${npc.rzx.mode}, focus=${npc.rzx.prefrontal.focus.toFixed(2)}`,
          perceivedNeedRu: `износ предмета ${ITEM_CATALOG[damaged.itemId]?.nameRu ?? damaged.itemId}`,
          knowledgeRu: 'базовый ремонт',
          alternativesRu: 'ремонт / замена / обмен',
          selectedActionRu: 'ремонт',
          validationRu: 'материалы на складе проверены',
          outcomeRu: `отремонтировано до ${damaged.durability}/${damaged.maxDurability}`,
        });
        continue;
      }
    }

    // 2c. RZX-motivated primitive bag/container crafting when lacking back container & physically at hub (COH-13)
    if (
      atHubForCraft &&
      !abl.withoutRzxMotivation &&
      !abl.withoutPhysicalCrafting &&
      sp !== 'undead' &&
      !inv.equipment.backContainerInstanceId &&
      hub.stores.grain >= 4
    ) {
      const recipeId = sp === 'orc' ? 'craft_woven_basket' : 'craft_simple_sack';
      const rec = RECIPE_CATALOG[recipeId];
      if (rec && inv.knownRecipes.includes(recipeId)) {
        const crafted = executeUnifiedCraftingProcess(state, npc, hub, recipeId, { autoEnsureProgram: true });
        if (crafted.ok && crafted.createdItem) {
          mc.telemetry.itemsCreatedByMotivation += 1;
          equipItemFromInventory(state, npc.id, crafted.createdItem.instanceId);
          mc.telemetry.itemsEquippedAuto += 1;
          recordCraftCompetenceEvidence(state, npc.id, 0.14);
          pushTrace(mc, {
            tick: state.tick,
            actorId: npc.id,
            rzxSummary: `mode=${npc.rzx.mode}, focus=${npc.rzx.prefrontal.focus.toFixed(2)}`,
            perceivedNeedRu: 'нехватка вместимости для переноски грузов',
            knowledgeRu: `рецепт ${recipeId}`,
            alternativesRu: 'сшить мешок / сплести корзину / купить',
            selectedActionRu: `создать ${rec.nameRu}`,
            validationRu: 'ресурсы списаны со склада',
            outcomeRu: `создан ${crafted.createdItem.instanceId}, новая грузоподъёмность=${inv.maxWeight} кг`,
          });
        }
      }
    }

    // 2d. Observer perceives material status of nearest neighbor
    const other = alive.find((o) => o.id !== npc.id && dist2(o.pos, npc.pos) <= 28);
    if (other) {
      perceiveNpcMaterialStatus(state, npc, other);
    }
  }
}

export function getMaterialCultureSnapshot(state: WorldState) {
  const mc = ensureMaterialCultureState(state);
  const se = ensureSettlementEconomy(state);
  const invs = Object.values(se.inventories);
  const totalItems = invs.reduce((a, inv) => a + inv.items.length, 0) + Object.values(se.settlementInventories).reduce((a, s) => a + s.items.length, 0);
  const equippedTotal = invs.reduce((a, inv) => a + Object.values(inv.equipment).filter(Boolean).length, 0);
  const totalGold = Number(invs.reduce((a, inv) => a + (inv.gold ?? 0), 0).toFixed(1));
  const avgMaxWeight = invs.length ? Number((invs.reduce((a, inv) => a + inv.maxWeight, 0) / invs.length).toFixed(1)) : 0;
  const withBackpack = invs.filter((inv) => Boolean(inv.equipment.backContainerInstanceId)).length;
  const byLifecycle: Record<string, number> = {};
  for (const inv of invs) {
    for (const it of inv.items) {
      const k = it.lifecycleState ?? 'owned';
      byLifecycle[k] = (byLifecycle[k] ?? 0) + 1;
    }
  }
  return {
    npcs: invs.length,
    totalItems,
    equippedTotal,
    withBackpack,
    avgMaxWeight,
    totalGold,
    droppedOnGround: mc.droppedItems.filter((d) => d.status === 'on_ground').length,
    activeTrades: mc.trades.filter((t) => t.status === 'proposed' || t.status === 'in_transit').length,
    statusBeliefsCount: Object.keys(mc.statusBeliefs).length,
    dependencyGraphNodes: TOOL_DEPENDENCY_GRAPH.length,
    auditedTokensCount: AUDITED_MATERIAL_TOKENS.length,
    byLifecycle,
    telemetry: mc.telemetry,
    recentTrades: mc.trades.slice(-6),
    recentTraces: mc.traces.slice(-6),
  };
}
