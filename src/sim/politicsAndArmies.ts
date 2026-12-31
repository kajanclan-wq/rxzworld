/**
 * RZX — Inter-Settlement Diplomacy, Political Networks, Trade Economy,
 * Road Infrastructure & Fractional Army Organization.
 *
 * Core invariants:
 * - Zero free resources, coin, roads, or soldiers (strict conservation & owner tracking).
 * - Zero instant diplomacy or trade: proposals, coin, goods & army orders physically travel via NPCs/caravans.
 * - Acyclic arbitrary-depth vassalage & military command hierarchies with local interpretation/refusal.
 * - Unified RZX decision traces explaining accept/reject, vassalage, secession, war, trade & orders.
 * - Reversible multi-level ArmyLOD preserving 100% of individual NPC identities, memories, fear & wounds.
 * - Idempotent message/deal/order processing & save/load migration safety.
 */

import { hashString } from './rzx';
import { ingestCognitiveSignal, requestNpcDirective, updateActiveExecutionTarget } from './brainCore';
import { distanceToRiver, riverHalfWidth, terrainHeightAt, WATER_LEVEL } from './terrain';
import type {
  Expedition,
  ExpeditionMissionType,
  MaterialBundle,
  NpcActionCardDefinition,
  RoadSegment,
  SettlementHub,
  SpeciesId,
  Subject,
  Vec2,
  WorldState,
} from './types';
import {
  bumpHubContextVersion,
  dispatchPoliticalMessage,
  ensurePoliticalEscalationState,
  evaluateLeaderPoliticalCrisis,
  getOrCreateLeaderRelation,
  interpretPoliticalActionCulturally,
  recordConflictOrigin,
  recordDivergentPoliticalEvent,
  type ConflictOriginCategory,
} from './politicalEscalation';
import { evaluateLeaderPoliticalOptions } from './predictiveCognition';
import { computeSettlementAuthoritySnapshot, revokeAuthority } from './governance';
import { dropCargoToWorld } from './physicalCargoAndOwnership';
import { resolveSettlementCaptureOrDestroy } from './factionEcology';

export type PoliticsExpeditionLauncher = (
  state: WorldState,
  originHubId: string,
  targetPos: Vec2,
  name: string,
  missionType: ExpeditionMissionType,
  options?: {
    preferredMemberIds?: string[];
    targetHubId?: string;
    reason?: string;
    outFailure?: { reason: string };
  },
) => Expedition | null;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const detRand = (seed: number): number => {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

// ============================================================================
// 1. SHARED CONTRACTS (Political, Diplomacy, Trade, Currency, Roads, Armies)
// ============================================================================

export type PoliticalRelationTag =
  | 'independence'
  | 'neutrality'
  | 'diplomatic_contact'
  | 'friendship'
  | 'trade_agreement'
  | 'mutual_defense'
  | 'military_alliance'
  | 'confederation'
  | 'vassalage'
  | 'suzerainty'
  | 'occupation'
  | 'disputed_dependency'
  | 'hostility'
  | 'war'
  | 'truce'
  | 'peace_agreement'
  | 'secession'
  | 'contested_affiliation';

export type WarReasonKind =
  | 'food_scarcity'
  | 'timber_stone_capture'
  | 'fertile_land'
  | 'water_competition'
  | 'trade_crossroads'
  | 'road_control'
  | 'caravan_raid'
  | 'messenger_murder'
  | 'ruler_insult'
  | 'refused_suzerainty'
  | 'secession_attempt'
  | 'oath_breach'
  | 'unpaid_tribute'
  | 'refused_military_aid'
  | 'territorial_claim'
  | 'disputed_fortress'
  | 'fort_capture'
  | 'cultural_conflict'
  | 'revenge_war'
  | 'preventive_war'
  | 'population_competition'
  | 'worker_poaching'
  | 'rebel_support'
  | 'trade_breach'
  | 'denied_army_passage'
  | 'road_destruction'
  | 'allied_leader_slain'
  | 'stolen_coin';

export interface DecisionTrace {
  id: string;
  tick: number;
  actorId: string;
  hubId: string;
  domain: 'diplomacy' | 'vassalage' | 'secession' | 'war' | 'trade' | 'road' | 'army' | 'order';
  decision: string;
  rzxMode: string;
  perceivedFactors: string[];
  alternatives: string[];
  reason: string;
}

export interface TariffPolicy {
  internalRate: number; // 0..0.4
  foreignRate: number; // 0..0.6
  transitFree: boolean;
  marketOpen: boolean;
  blockadedHubIds: string[];
}

export interface SettlementPoliticalState {
  hubId: string;
  biologySpecies: SpeciesId;
  cultureLabel: string;
  factionId: string;
  leaderId?: string;
  immediateSuzerainId?: string;
  vassalHubIds: string[];
  autonomyScore: number; // 0..1
  securityScore: number; // 0..1
  militaryPower: number;
  tradeHubScore: number; // emergent from route centrality & traffic
  treasuryCoin: number;
  tariffs: TariffPolicy;
  knownHubIds: string[];
  perceivedRivalPower: Record<string, number>;
  lastDiplomacyTick: number;
  lastTradeTick: number;
  lastRoadTick: number;
  lastReconTick?: number;
  lastExpansionTick?: number;
  secessionIntent: number; // 0..1
  warExhaustion: number; // 0..1
}

export interface PoliticalHistoryEntry {
  tick: number;
  actorId?: string;
  event: string;
  reason: string;
}

export interface PoliticalRelationEdge {
  key: string;
  hubA: string;
  hubB: string;
  initiatorHubId: string;
  tags: PoliticalRelationTag[];
  trustAtoB: number; // 0..1
  trustBtoA: number; // 0..1
  grievanceAtoB: number; // 0..1
  grievanceBtoA: number; // 0..1
  knownByA: boolean;
  knownByB: boolean;
  warReasons: WarReasonKind[];
  startedTick: number;
  expiresTick?: number;
  history: PoliticalHistoryEntry[];
}

export type DiplomaticProposalKind =
  | 'contact'
  | 'friendship'
  | 'neutrality'
  | 'non_aggression'
  | 'trade_agreement'
  | 'military_coop'
  | 'mutual_defense'
  | 'alliance'
  | 'confederation'
  | 'offer_vassalage'
  | 'request_protection'
  | 'demand_submission'
  | 'swear_loyalty'
  | 'renounce_loyalty'
  | 'demand_tribute'
  | 'demand_military_aid'
  | 'request_release'
  | 'declare_secession'
  | 'recognize_independence'
  | 'break_alliance'
  | 'break_trade'
  | 'ultimatum'
  | 'demand_compensation'
  | 'claim_territory'
  | 'declare_war'
  | 'offer_truce'
  | 'offer_peace'
  | 'exchange_prisoners'
  | 'demand_surrender'
  | 'joint_road'
  | 'joint_fort'
  | 'shared_route'
  | 'request_food'
  | 'offer_resources'
  | 'army_passage';

export type DiplomaticResponseKind =
  | 'accept'
  | 'reject'
  | 'ignore'
  | 'defer'
  | 'clarify'
  | 'counteroffer'
  | 'partial_accept'
  | 'temporary_accept'
  | 'conditional_accept'
  | 'counter_proposal';

export interface DiplomaticProposal {
  id: string;
  fromHubId: string;
  toHubId: string;
  senderLeaderId: string;
  kind: DiplomaticProposalKind;
  warReason?: WarReasonKind;
  terms: {
    coinOffered?: number;
    grainAmount?: number;
    soldiersCount?: number;
    tariffCap?: number;
    durationTicks?: number;
  };
  messengerNpcId?: string;
  coinInTransit: number;
  status: 'in_transit' | 'delivered' | 'answered' | 'intercepted' | 'lost' | 'expired' | 'distorted';
  distortionNote?: string;
  createdTick: number;
  deliveredTick?: number;
  expiresTick: number;
  response?: DiplomaticResponseKind;
  responseReason?: string;
  targetPos: Vec2;
  progress: number; // physical travel ratio when NPC walks
}

export type PoliticalObligationKind =
  | 'deliver_grain'
  | 'send_warriors'
  | 'maintain_road'
  | 'allow_passage'
  | 'escort_caravans'
  | 'provide_garrison'
  | 'pay_tribute'
  | 'defensive_aid'
  | 'non_aggression'
  | 'deliver_materials';

export interface PoliticalObligation {
  id: string;
  sourceContractKey: string;
  debtorHubId: string;
  creditorHubId: string;
  kind: PoliticalObligationKind;
  amountRequired: number;
  amountFulfilled: number;
  createdTick: number;
  dueTick: number;
  status: 'active' | 'fulfilled' | 'breached' | 'cancelled';
  note: string;
}

export type TradeCommodity = 'grain' | 'timber' | 'stone' | 'water' | 'tools';

export interface MarketPriceSnapshot {
  hubId: string;
  tick: number;
  prices: Record<TradeCommodity, number>;
  surplus: Record<TradeCommodity, number>;
  deficit: Record<TradeCommodity, number>;
}

export type TradeDealStatus =
  | 'draft'
  | 'requested'
  | 'request_in_transit'
  | 'request_delivered'
  | 'awaiting_response'
  | 'accepted'
  | 'rejected'
  | 'counteroffer'
  | 'payment_in_transit'
  | 'payment_delivered'
  | 'payment_failed'
  | 'goods_reserved'
  | 'shipment_prepared'
  | 'shipment_in_transit'
  | 'partially_delivered'
  | 'delivered'
  | 'intercepted'
  | 'robbed'
  | 'lost'
  | 'spoiled'
  | 'disputed'
  | 'cancelled'
  | 'expired';

export interface TradeDeal {
  id: string;
  buyerHubId: string;
  sellerHubId: string;
  commodity: TradeCommodity;
  quantity: number;
  unitPrice: number;
  tariffPaid: number;
  totalCoin: number;
  reservedAmount: number;
  deliveredAmount: number;
  coinInTransit: number;
  coinHeldBySeller: number;
  courierNpcId?: string;
  escortCount: number;
  status: TradeDealStatus;
  routeProgress: number; // 0..1 physical transit
  currentPos: Vec2;
  createdTick: number;
  updatedTick: number;
  history: { tick: number; status: TradeDealStatus; note: string }[];
}

export type InterRoadKind = 'dirt_track' | 'trade_road' | 'military_road' | 'fortified_road' | 'bridge_crossing';

export interface RoadProject {
  id: string;
  roadId?: string;
  fromHubId: string;
  toHubId: string;
  initiatorHubId: string;
  kind: InterRoadKind;
  lengthMeters: number;
  terrainDifficulty: number;
  timberRequired: number;
  stoneRequired: number;
  timberDelivered: number;
  stoneDelivered: number;
  laborRequired: number;
  laborDone: number;
  status: 'planned' | 'building' | 'completed' | 'damaged' | 'blocked';
  usageCount: number;
  createdTick: number;
  completedTick?: number;
}

export type FortificationKind =
  | 'temp_camp'
  | 'fortified_camp'
  | 'watch_post'
  | 'outpost'
  | 'tower'
  | 'palisade'
  | 'earthwork'
  | 'defensive_wall'
  | 'fortified_gate'
  | 'fortified_road'
  | 'bridge'
  | 'crossing'
  | 'siege_position'
  | 'supply_depot'
  | 'rest_station'
  | 'fortified_trade_post';

export interface MilitaryFortificationProject {
  id: string;
  armyId: string;
  hubId: string;
  kind: FortificationKind;
  pos: Vec2;
  timberCost: number;
  stoneCost: number;
  toolsNeeded: number;
  laborRequired: number;
  laborDone: number;
  condition: number; // 0..1
  status: 'planned' | 'building' | 'operational' | 'damaged' | 'ruined';
  createdTick: number;
}

export type ArmyLODLevel = 'individual' | 'squad' | 'detachment' | 'unit' | 'formation' | 'army';

export type ArmyTaskKind =
  | 'patrol_border'
  | 'guard_road'
  | 'guard_trade'
  | 'guard_settlement'
  | 'escort_caravan'
  | 'march'
  | 'recon'
  | 'intercept'
  | 'siege'
  | 'assault'
  | 'defend_fort'
  | 'liberate_hub'
  | 'pursue'
  | 'retreat'
  | 'regroup'
  | 'support_army'
  | 'build_fort'
  | 'build_camp'
  | 'deliver_food'
  | 'evacuate';

export interface ArmyContingent {
  hubId: string;
  species: SpeciesId;
  memberIds: string[];
  form: 'standing' | 'mobilized' | 'militia' | 'volunteer' | 'mercenary' | 'allied' | 'garrison';
  obligationId?: string;
}

export interface CommandNode {
  id: string;
  label: string;
  commanderId: string;
  parentNodeId?: string;
  childNodeIds: string[];
  memberIds: string[];
  lodLevel: ArmyLODLevel;
  maxSubordinates: number;
  cohesion: number; // 0..1
}

export interface ArmyDisciplineState {
  score: number; // 0..1
  commandQuality: number;
  supplyStability: number;
  morale: number;
  trustAvg: number;
  cohesionEvents: number;
  desertions: number;
}

export interface ArmyOrder {
  id: string;
  armyId: string;
  targetNodeId: string;
  senderId: string;
  task: ArmyTaskKind;
  targetPos: Vec2;
  targetHubId?: string;
  messengerNpcId?: string;
  status: 'in_transit' | 'delivered' | 'accepted' | 'modified' | 'delayed' | 'refused' | 'lost' | 'completed';
  createdTick: number;
  deliveredTick?: number;
  distortion?: string;
  reason: string;
}

export interface ArmyEntity {
  id: string;
  name: string;
  factionId: string;
  ownerHubId: string;
  speciesPrimary: SpeciesId;
  supremeRulerId?: string;
  generalId: string;
  pos: Vec2;
  targetPos: Vec2;
  contingents: ArmyContingent[];
  commandNodes: CommandNode[];
  rootNodeId: string;
  memberIds: string[];
  lodLevel: ArmyLODLevel;
  discipline: ArmyDisciplineState;
  task: ArmyTaskKind;
  supply: { grain: number; water: number; weapons: number; tools: number; coin: number };
  loyalty: number;
  history: { tick: number; note: string }[];
  alliedArmyIds: string[];
  activeOrderIds: string[];
  createdTick: number;
}

export interface NpcEconomicValue {
  npcId: string;
  laborValue: number;
  militaryValue: number;
  leadershipValue: number;
  serviceValue: number;
  contractHireCost: number;
  upkeepGrainPerDay: number;
}

export interface PoliticsAndArmiesTelemetry {
  proposalsSent: number;
  proposalsDelivered: number;
  proposalsAccepted: number;
  proposalsRejected: number;
  proposalsLostOrIntercepted: number;
  totalDeliveryTicks: number;
  alliancesFormed: number;
  vassalLinksFormed: number;
  secessionsCount: number;
  warsDeclared: number;
  warReasonsCount: Record<string, number>;
  tradeDealsCreated: number;
  tradeDealsDelivered: number;
  tradeDealsRobbedOrLost: number;
  resourcesMovedByTrade: number;
  coinMovedByTrade: number;
  roadsBuilt: number;
  roadUses: number;
  armiesFormed: number;
  ordersSent: number;
  ordersDelivered: number;
  ordersRefusedOrLost: number;
  desertionsCount: number;
  lodTransitionsCount: number;
  fortificationsBuilt: number;
  lastStepMs: number;
}

export interface PoliticsAndArmiesState {
  initialized: boolean;
  settlements: Record<string, SettlementPoliticalState>;
  relations: Record<string, PoliticalRelationEdge>;
  proposals: DiplomaticProposal[];
  obligations: PoliticalObligation[];
  markets: Record<string, MarketPriceSnapshot>;
  deals: TradeDeal[];
  roadProjects: RoadProject[];
  fortifications: MilitaryFortificationProject[];
  armies: ArmyEntity[];
  orders: ArmyOrder[];
  npcCoin: Record<string, number>;
  npcToArmyId: Record<string, string>;
  totalCoinMinted: number;
  processedMessageIds: string[];
  processedDealIds: string[];
  processedOrderIds: string[];
  decisionTraces: DecisionTrace[];
  telemetry: PoliticsAndArmiesTelemetry;
  lastUpdateTick: number;
}

// ============================================================================
// 2. INITIALIZATION & CONSERVED MONEY INVARIANT
// ============================================================================

function makeEmptyTelemetry(): PoliticsAndArmiesTelemetry {
  return {
    proposalsSent: 0,
    proposalsDelivered: 0,
    proposalsAccepted: 0,
    proposalsRejected: 0,
    proposalsLostOrIntercepted: 0,
    totalDeliveryTicks: 0,
    alliancesFormed: 0,
    vassalLinksFormed: 0,
    secessionsCount: 0,
    warsDeclared: 0,
    warReasonsCount: {},
    tradeDealsCreated: 0,
    tradeDealsDelivered: 0,
    tradeDealsRobbedOrLost: 0,
    resourcesMovedByTrade: 0,
    coinMovedByTrade: 0,
    roadsBuilt: 0,
    roadUses: 0,
    armiesFormed: 0,
    ordersSent: 0,
    ordersDelivered: 0,
    ordersRefusedOrLost: 0,
    desertionsCount: 0,
    lodTransitionsCount: 0,
    fortificationsBuilt: 0,
    lastStepMs: 0,
  };
}

function recordTrace(
  pa: PoliticsAndArmiesState,
  state: WorldState,
  actorId: string,
  hubId: string,
  domain: DecisionTrace['domain'],
  decision: string,
  perceivedFactors: string[],
  alternatives: string[],
  reason: string,
): void {
  const actor = state.subjects.find((s) => s.id === actorId);
  pa.decisionTraces.push({
    id: `ptr-${state.nextId++}`,
    tick: state.tick,
    actorId,
    hubId,
    domain,
    decision,
    rzxMode: actor?.rzx?.mode ?? 'pragmatic',
    perceivedFactors,
    alternatives,
    reason,
  });
  if (pa.decisionTraces.length > 100) pa.decisionTraces.shift();
}

export function ensurePoliticsAndArmiesState(state: WorldState): PoliticsAndArmiesState {
  const raw = state.politicsAndArmies as unknown as PoliticsAndArmiesState | undefined;
  if (raw && raw.initialized) {
    syncPoliticalHubs(state, raw);
    return raw;
  }
  const pa: PoliticsAndArmiesState = {
    initialized: true,
    settlements: {},
    relations: {},
    proposals: [],
    obligations: [],
    markets: {},
    deals: [],
    roadProjects: [],
    fortifications: [],
    armies: [],
    orders: [],
    npcCoin: {},
    npcToArmyId: {},
    totalCoinMinted: 0,
    processedMessageIds: [],
    processedDealIds: [],
    processedOrderIds: [],
    decisionTraces: [],
    telemetry: makeEmptyTelemetry(),
    lastUpdateTick: state.tick,
  };
  syncPoliticalHubs(state, pa);
  // Seed strictly bounded initial coin proportional to existing hubs & living subjects (zero infinite minting later!)
  for (const h of state.hubs) {
    const sp = pa.settlements[h.id].biologySpecies;
    const base = sp === 'undead' ? 12 : h.kind === 'keep' || h.kind === 'rival-keep' ? 120 : 65;
    pa.settlements[h.id].treasuryCoin = base;
    pa.totalCoinMinted += base;
  }
  for (const s of state.subjects) {
    if (!s.alive) continue;
    const pocket = (s.species ?? 'human') === 'undead' ? 0 : s.silhouette === 'advisor' ? 8 : s.silhouette === 'guard' ? 4 : 2;
    pa.npcCoin[s.id] = pocket;
    pa.totalCoinMinted += pocket;
  }
  state.politicsAndArmies = pa as unknown as Record<string, unknown>;
  updateAllLocalMarkets(state, pa);
  return pa;
}

export function syncPoliticalHubs(state: WorldState, pa: PoliticsAndArmiesState): void {
  for (const h of state.hubs) {
    if (!pa.settlements[h.id]) {
      const sp: SpeciesId = h.foundingSpecies ?? state.playerSpecies ?? 'human';
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === h.id);
      const leaderId = h.leaderId ?? residents[0]?.id;
      pa.settlements[h.id] = {
        hubId: h.id,
        biologySpecies: sp,
        cultureLabel: h.cultureProfile?.activeMemes?.[0]?.label ?? sp,
        factionId: h.factionId ?? 'faction-player',
        leaderId,
        vassalHubIds: [],
        autonomyScore: 0.72,
        securityScore: clamp01(h.shelterLevel ?? 0.6),
        militaryPower: Math.max(1, residents.length * 1.1),
        tradeHubScore: 0,
        treasuryCoin: 0,
        tariffs: {
          internalRate: 0.04,
          foreignRate: sp === 'orc' ? 0.22 : sp === 'elf' ? 0.14 : 0.1,
          transitFree: false,
          marketOpen: sp !== 'undead',
          blockadedHubIds: [],
        },
        knownHubIds: [h.id],
        perceivedRivalPower: {},
        lastDiplomacyTick: state.tick,
        lastTradeTick: state.tick,
        lastRoadTick: state.tick,
        secessionIntent: 0,
        warExhaustion: 0,
      };
    } else {
      const spState = pa.settlements[h.id];
      if (h.leaderId) spState.leaderId = h.leaderId;
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === h.id);
      const armed = residents.filter((s) => s.silhouette === 'guard').length;
      spState.militaryPower = Number((residents.length * 0.9 + armed * 2.2).toFixed(1));
      spState.securityScore = clamp01((h.shelterLevel ?? 0.5) * 0.6 + Math.min(0.4, armed * 0.12));
    }
  }
  // Discover nearby hubs locally (zero omniscient knowledge!)
  for (const h of state.hubs) {
    const ps = pa.settlements[h.id];
    for (const o of state.hubs) {
      if (o.id === h.id || ps.knownHubIds.includes(o.id)) continue;
      if (dist2(h.pos, o.pos) <= 460 || state.roads.some((r) => (r.fromHubId === h.id && r.toHubId === o.id) || (r.fromHubId === o.id && r.toHubId === h.id))) {
        ps.knownHubIds.push(o.id);
        ps.perceivedRivalPower[o.id] = Number((pa.settlements[o.id].militaryPower * (0.8 + detRand(hashString(h.id + o.id)) * 0.4)).toFixed(1));
      }
    }
  }
  // Emergent trade hub score strictly from connected roads + traffic
  const degreeByHub = new Map<string, number>();
  for (const r of state.roads) {
    if (r.blocked) continue;
    degreeByHub.set(r.fromHubId, (degreeByHub.get(r.fromHubId) ?? 0) + 1);
    degreeByHub.set(r.toHubId, (degreeByHub.get(r.toHubId) ?? 0) + 1);
  }
  for (const d of pa.deals) {
    if (d.status === 'delivered') {
      degreeByHub.set(d.buyerHubId, (degreeByHub.get(d.buyerHubId) ?? 0) + 0.35);
      degreeByHub.set(d.sellerHubId, (degreeByHub.get(d.sellerHubId) ?? 0) + 0.35);
    }
  }
  for (const h of state.hubs) {
    pa.settlements[h.id].tradeHubScore = Number((degreeByHub.get(h.id) ?? 0).toFixed(2));
  }
}

export function getTotalCoinInCirculation(pa: PoliticsAndArmiesState): number {
  let sum = 0;
  for (const ps of Object.values(pa.settlements)) sum += ps.treasuryCoin;
  for (const v of Object.values(pa.npcCoin)) sum += v;
  for (const p of pa.proposals) sum += p.coinInTransit;
  for (const d of pa.deals) sum += d.coinInTransit + d.coinHeldBySeller;
  for (const a of pa.armies) sum += a.supply.coin;
  return Number(sum.toFixed(2));
}

// ============================================================================
// 3. POLITICAL RELATIONS, VASSALAGE HIERARCHY & CYCLE GUARDS
// ============================================================================

export function getOrCreateRelationEdge(
  state: WorldState,
  pa: PoliticsAndArmiesState,
  hubA: string,
  hubB: string,
  initiatorHubId = hubA,
): PoliticalRelationEdge {
  const key = pairKey(hubA, hubB);
  if (!pa.relations[key]) {
    pa.relations[key] = {
      key,
      hubA: hubA < hubB ? hubA : hubB,
      hubB: hubA < hubB ? hubB : hubA,
      initiatorHubId,
      tags: ['neutrality'],
      trustAtoB: 0.48,
      trustBtoA: 0.48,
      grievanceAtoB: 0.08,
      grievanceBtoA: 0.08,
      knownByA: true,
      knownByB: false,
      warReasons: [],
      startedTick: state.tick,
      history: [{ tick: state.tick, event: 'initial_contact', reason: 'первичное соседство' }],
    };
  }
  return pa.relations[key];
}

function addRelationTag(edge: PoliticalRelationEdge, tag: PoliticalRelationTag, tick: number, reason: string, actorId?: string): void {
  if (!edge.tags.includes(tag)) edge.tags.push(tag);
  edge.history.push({ tick, actorId, event: `add:${tag}`, reason });
  if (edge.history.length > 40) edge.history.shift();
}

function removeRelationTag(edge: PoliticalRelationEdge, tag: PoliticalRelationTag, tick: number, reason: string): void {
  const idx = edge.tags.indexOf(tag);
  if (idx >= 0) {
    edge.tags.splice(idx, 1);
    edge.history.push({ tick, event: `remove:${tag}`, reason });
    if (edge.history.length > 40) edge.history.shift();
  }
}

export function detectVassalCycle(pa: PoliticsAndArmiesState, vassalId: string, candidateSuzerainId: string): boolean {
  if (vassalId === candidateSuzerainId) return true;
  const visited = new Set<string>([vassalId]);
  let cur: string | undefined = candidateSuzerainId;
  while (cur) {
    if (visited.has(cur)) return true;
    visited.add(cur);
    cur = pa.settlements[cur]?.immediateSuzerainId;
  }
  return false;
}

export function getSupremeSuzerain(pa: PoliticsAndArmiesState, hubId: string): string {
  const visited = new Set<string>();
  let cur = hubId;
  while (pa.settlements[cur]?.immediateSuzerainId && !visited.has(cur)) {
    visited.add(cur);
    cur = pa.settlements[cur].immediateSuzerainId!;
  }
  return cur;
}

export function getVassalChainDepth(pa: PoliticsAndArmiesState, hubId: string): number {
  const visited = new Set<string>();
  let depth = 0;
  let cur = hubId;
  while (pa.settlements[cur]?.immediateSuzerainId && !visited.has(cur)) {
    visited.add(cur);
    cur = pa.settlements[cur].immediateSuzerainId!;
    depth += 1;
  }
  return depth;
}

export function establishVassalage(
  state: WorldState,
  pa: PoliticsAndArmiesState,
  vassalHubId: string,
  suzerainHubId: string,
  reason: string,
): { ok: boolean; reason: string } {
  if (detectVassalCycle(pa, vassalHubId, suzerainHubId)) {
    return { ok: false, reason: 'циклическая вассальная связь заблокирована' };
  }
  const vas = pa.settlements[vassalHubId];
  const suz = pa.settlements[suzerainHubId];
  if (!vas || !suz) return { ok: false, reason: 'поселение не найдено' };

  // Detach from old suzerain if switching patrons
  if (vas.immediateSuzerainId && vas.immediateSuzerainId !== suzerainHubId) {
    const old = pa.settlements[vas.immediateSuzerainId];
    if (old) old.vassalHubIds = old.vassalHubIds.filter((id) => id !== vassalHubId);
  }
  vas.immediateSuzerainId = suzerainHubId;
  vas.autonomyScore = clamp01(Math.min(vas.autonomyScore, 0.52));
  if (!suz.vassalHubIds.includes(vassalHubId)) suz.vassalHubIds.push(vassalHubId);

  const edge = getOrCreateRelationEdge(state, pa, vassalHubId, suzerainHubId, suzerainHubId);
  removeRelationTag(edge, 'independence', state.tick, reason);
  removeRelationTag(edge, 'war', state.tick, reason);
  addRelationTag(edge, 'vassalage', state.tick, reason);
  addRelationTag(edge, 'suzerainty', state.tick, reason);
  edge.knownByA = true;
  edge.knownByB = true;

  pa.obligations.push({
    id: `pob-${state.nextId++}`,
    sourceContractKey: edge.key,
    debtorHubId: vassalHubId,
    creditorHubId: suzerainHubId,
    kind: 'pay_tribute',
    amountRequired: 10,
    amountFulfilled: 0,
    createdTick: state.tick,
    dueTick: state.tick + 180,
    status: 'active',
    note: `Вассальная дань «${vassalHubId}» → «${suzerainHubId}»`,
  });
  pa.telemetry.vassalLinksFormed += 1;
  return { ok: true, reason: 'вассальная зависимость установлена' };
}

export function secedeFromSuzerain(
  state: WorldState,
  pa: PoliticsAndArmiesState,
  vassalHubId: string,
  reason: string,
): { ok: boolean; previousSuzerainId?: string } {
  const vas = pa.settlements[vassalHubId];
  if (!vas || !vas.immediateSuzerainId) return { ok: false };
  const prevId = vas.immediateSuzerainId;
  const prev = pa.settlements[prevId];
  if (prev) prev.vassalHubIds = prev.vassalHubIds.filter((id) => id !== vassalHubId);
  vas.immediateSuzerainId = undefined;
  vas.autonomyScore = 0.85;
  vas.secessionIntent = 0;

  const edge = getOrCreateRelationEdge(state, pa, vassalHubId, prevId, vassalHubId);
  removeRelationTag(edge, 'vassalage', state.tick, reason);
  removeRelationTag(edge, 'suzerainty', state.tick, reason);
  addRelationTag(edge, 'secession', state.tick, reason);
  addRelationTag(edge, 'disputed_dependency', state.tick, reason);
  if (!edge.warReasons.includes('secession_attempt')) edge.warReasons.push('secession_attempt');
  edge.grievanceBtoA = clamp01(edge.grievanceBtoA + 0.45);
  pa.telemetry.secessionsCount += 1;
  bumpHubContextVersion(state, vassalHubId);
  bumpHubContextVersion(state, prevId);
  const rel = getOrCreateLeaderRelation(state, vassalHubId, prevId);
  rel.legitimacyRecognition = clamp01(rel.legitimacyRecognition - 0.35);
  rel.trust = clamp01(rel.trust - 0.25);
  rel.historicalGrudge = clamp01(rel.historicalGrudge + 0.22);
  rel.stanceTowardRuler = Math.max(-1, rel.stanceTowardRuler - 0.4);
  recordDivergentPoliticalEvent(state, {
    kind: 'succession',
    hubA: vassalHubId,
    hubB: prevId,
    summary: `Отделение «${vassalHubId}» от сюзерена «${prevId}»: ${reason}`,
    beliefA: 'expired',
    beliefB: 'violated',
    distortionB: 0.35,
  });
  recordConflictOrigin(state, {
    categories: ['political', 'broken_obligation', 'distant_settlement'],
    hubA: vassalHubId,
    hubB: prevId,
    actorIds: [vas.leaderId, prev?.leaderId].filter(Boolean) as string[],
    immediateReason: reason,
    brokenObligation: true,
    politicalMotives: ['secession', 'autonomy_claim'],
    resolution: 'split',
    outcomeNote: `Поселение «${vassalHubId}» вышло из вассалитета «${prevId}»`,
  });
  return { ok: true, previousSuzerainId: prevId };
}

export interface MilitaryInterventionRecord {
  id: string;
  suzerainHubId: string;
  targetHubId: string;
  armyId: string;
  orderId: string;
  status: 'in_transit' | 'yielded' | 'negotiated' | 'resisted' | 'deposed' | 'repelled' | 'aborted';
  startedTick: number;
  resolvedTick?: number;
  reason: string;
  coercionCostNote?: string;
}

/**
 * Trigger secession where the suzerain does NOT learn instantly —
 * a physical political courier carries notice via politicalEscalation.
 */
export function secedeFromSuzerainWithComms(
  state: WorldState,
  vassalHubId: string,
  reason: string,
): { ok: boolean; previousSuzerainId?: string; messageId?: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  const vas = pa.settlements[vassalHubId];
  if (!vas || !vas.immediateSuzerainId) return { ok: false };
  const prevId = vas.immediateSuzerainId;
  const res = secedeFromSuzerain(state, pa, vassalHubId, reason);
  if (!res.ok) return res;
  const edge = getOrCreateRelationEdge(state, pa, vassalHubId, prevId, vassalHubId);
  // Suzerain has NOT learned yet until physical courier delivers!
  if (edge.hubA === prevId) edge.knownByA = false;
  else edge.knownByB = false;
  const courier = state.subjects.find((s) => s.alive && s.homeHubId === vassalHubId && (s.silhouette === 'courier' || s.silhouette === 'traveler'))
    ?? state.subjects.find((s) => s.alive && s.homeHubId === vassalHubId);
  const msg = dispatchPoliticalMessage(state, {
    kind: 'succession_notice',
    fromHubId: vassalHubId,
    toHubId: prevId,
    courierNpcId: courier?.id,
    summary: `Поселение «${vassalHubId}» объявило о выходе из подчинения «${prevId}»: ${reason}`,
  });
  recordTrace(
    pa,
    state,
    vas.leaderId ?? vassalHubId,
    vassalHubId,
    'secession',
    'secede_with_courier',
    [`сюзерен=${prevId}`, `гонец=${courier?.id ?? 'нет'}`],
    ['stay_subordinate', 'negotiate'],
    `Отделение провозглашено локально; сюзерен получит весть только через физического гонца (${msg.id}).`,
  );
  return { ok: true, previousSuzerainId: prevId, messageId: msg.id };
}

function getInterventionStore(pa: PoliticsAndArmiesState): MilitaryInterventionRecord[] {
  const holder = pa as unknown as { interventions?: MilitaryInterventionRecord[] };
  if (!Array.isArray(holder.interventions)) holder.interventions = [];
  return holder.interventions;
}

export function getMilitaryInterventions(state: WorldState): MilitaryInterventionRecord[] {
  const pa = state.politicsAndArmies as PoliticsAndArmiesState | undefined;
  return pa ? getInterventionStore(pa) : [];
}

/**
 * Launch a real military intervention against a seceding/defiant hub
 * using ONLY existing ArmyEntity, ArmyOrder & physical movement (NO political armies!).
 */
export function launchMilitaryIntervention(
  state: WorldState,
  suzerainHubId: string,
  targetHubId: string,
  reason: string,
): { ok: boolean; intervention?: MilitaryInterventionRecord; reason: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  const targetHub = state.hubs.find((h) => h.id === targetHubId);
  if (!targetHub) return { ok: false, reason: 'целевое поселение не найдено' };

  let army = pa.armies.find((a) => a.ownerHubId === suzerainHubId && a.memberIds.length > 0);
  if (!army) {
    const formed = formFractionalArmy(state, suzerainHubId, `Экспедиция контроля «${suzerainHubId}»`, [suzerainHubId], 0.35);
    if (!formed.ok || !formed.army) {
      return { ok: false, reason: `невозможно направить силы: ${formed.reason}` };
    }
    army = formed.army;
  }
  const ordRes = sendArmyOrder(state, army.id, 'liberate_hub', targetHub.pos, targetHubId, reason);
  if (!ordRes.ok || !ordRes.order) {
    return { ok: false, reason: 'не удалось отдать приказ армии' };
  }
  const rec: MilitaryInterventionRecord = {
    id: `mint-${state.nextId++}`,
    suzerainHubId,
    targetHubId,
    armyId: army.id,
    orderId: ordRes.order.id,
    status: 'in_transit',
    startedTick: state.tick,
    reason,
  };
  getInterventionStore(pa).push(rec);
  return { ok: true, intervention: rec, reason: `армия ${army.name} получила приказ выдвинуться в «${targetHub.name}»` };
}

/**
 * Resolve arriving interventions physically: outcome depends on real local forces,
 * supply, support, loyalty & RZX; coercion ALWAYS leaves long-term social costs!
 */
export function stepMilitaryInterventions(state: WorldState, pa: PoliticsAndArmiesState): void {
  const list = getInterventionStore(pa);
  for (const iv of list) {
    if (iv.status !== 'in_transit') continue;
    const army = pa.armies.find((a) => a.id === iv.armyId);
    const targetHub = state.hubs.find((h) => h.id === iv.targetHubId);
    if (!army || army.memberIds.length === 0 || !targetHub) {
      iv.status = 'aborted';
      iv.resolvedTick = state.tick;
      iv.reason = 'экспедиционный отряд распущен или цель недоступна';
      continue;
    }
    // Check if the army order was refused
    const ord = pa.orders.find((o) => o.id === iv.orderId);
    if (ord?.status === 'refused' || ord?.status === 'lost') {
      iv.status = 'aborted';
      iv.resolvedTick = state.tick;
      iv.reason = ord.distortion || 'приказ о вмешательстве отклонён/потерян';
      continue;
    }
    const d = dist2(army.pos, targetHub.pos);
    if (d > 28) continue; // Army MUST physically arrive!

    const targetAuth = computeSettlementAuthoritySnapshot(state, iv.targetHubId);
    const attackerForce = army.memberIds.length * (0.65 + army.discipline.score * 0.55 + army.discipline.supplyStability * 0.25);
    const defenderForce =
      targetAuth.availableGuardsCount * 1.15 +
      targetAuth.localSupportAvg * 2.4 +
      targetAuth.localResentmentAvg * 1.5;

    const residents = state.subjects.filter((s) => s.alive && s.homeHubId === iv.targetHubId);
    const suzLeaderId = state.hubs.find((h) => h.id === iv.suzerainHubId)?.leaderId;

    if (attackerForce > defenderForce * 1.45) {
      // Forced resubmission — realistic coercion cost!
      establishVassalage(state, pa, iv.targetHubId, iv.suzerainHubId, 'восстановлено силой после интервенции');
      iv.status = targetAuth.localSupportAvg > 0.65 ? 'deposed' : 'yielded';
      iv.coercionCostNote = 'Страх и подчинение выросли, но доверие и легитимность упали, обида усилилась.';
      if (iv.status === 'deposed' && targetHub.leaderId) {
        const oldLeaderId = targetHub.leaderId;
        for (const off of state.publicOffices ?? []) {
          if (off.holderId === oldLeaderId && off.active) {
            revokeAuthority(state, off.id, suzLeaderId ?? 'player', 'смещение после военного вмешательства');
          }
        }
        const replacement = residents.find((s) => s.id !== oldLeaderId && (s.loyalty ?? 0.5) >= 0.45);
        if (replacement) targetHub.leaderId = replacement.id;
      }
      // Apply divergent long-term coercion cost to residents (NOT instant universal loyalty!)
      for (const r of residents) {
        if (!suzLeaderId) continue;
        if (!r.relations[suzLeaderId]) {
          r.relations[suzLeaderId] = {
            targetId: suzLeaderId,
            familiarity: 0.5,
            trust: 0.4,
            reliance: 0.3,
            wariness: 0.5,
            obligation: 0,
            sharedEvents: 1,
            lastInteractionTick: state.tick,
          };
        }
        const rel = r.relations[suzLeaderId];
        rel.fearOfAuthority = clamp01((rel.fearOfAuthority ?? 0.15) + 0.32);
        rel.compliance = clamp01((rel.compliance ?? 0.55) + 0.2);
        rel.trust = clamp01(rel.trust - 0.24);
        rel.legitimacyBelief = clamp01((rel.legitimacyBelief ?? 0.55) - 0.22);
        rel.resentment = clamp01((rel.resentment ?? 0.1) + 0.28);
        ingestCognitiveSignal(
          r,
          {
            kind: 'AuthorityPressure',
            tick: state.tick,
            intensity: 0.65,
            valence: -0.45,
            sourceId: suzLeaderId,
            summary: 'карательное вмешательство сюзерена',
          },
          state.ablation?.rzxLimbicEnabled !== false,
        );
      }
    } else if (attackerForce > defenderForce * 0.85) {
      iv.status = 'negotiated';
      iv.coercionCostNote = 'Стороны пошли на уступки без полного подавления.';
      const vas = pa.settlements[iv.targetHubId];
      if (vas) vas.autonomyScore = clamp01(Math.max(vas.autonomyScore, 0.65));
    } else {
      iv.status = 'repelled';
      iv.coercionCostNote = 'Вмешательство отбито; авторитет сюзерена ослаб, обида осталась.';
      army.discipline.morale = clamp01(army.discipline.morale - 0.22);
      const edge = getOrCreateRelationEdge(state, pa, iv.targetHubId, iv.suzerainHubId, iv.suzerainHubId);
      addRelationTag(edge, 'war', state.tick, 'неудачная карательная экспедиция');
    }
    iv.resolvedTick = state.tick;
    recordTrace(
      pa,
      state,
      army.generalId,
      iv.targetHubId,
      'army',
      `intervention:${iv.status}`,
      [`сила_атаки=${attackerForce.toFixed(1)}`, `сила_обороны=${defenderForce.toFixed(1)}`],
      ['negotiate', 'withdraw'],
      iv.coercionCostNote ?? iv.reason,
    );
  }
}

// ============================================================================
// 4. RZX DIPLOMACY, PHYSICAL MESSENGERS & NON-AUTOMATIC RESPONSES
// ============================================================================

export function sendDiplomaticProposal(
  state: WorldState,
  fromHubId: string,
  toHubId: string,
  kind: DiplomaticProposalKind,
  terms: DiplomaticProposal['terms'] = {},
  warReason?: WarReasonKind,
): { ok: boolean; proposal?: DiplomaticProposal; reason: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  if (fromHubId === toHubId) return { ok: false, reason: 'нельзя отправить гонца самому себе' };
  const from = pa.settlements[fromHubId];
  const to = pa.settlements[toHubId];
  const fromHub = state.hubs.find((h) => h.id === fromHubId);
  const toHub = state.hubs.find((h) => h.id === toHubId);
  if (!from || !to || !fromHub || !toHub) return { ok: false, reason: 'поселение не найдено' };

  // Anti-spam guard: max 1 active identical proposal between same pair
  if (pa.proposals.some((p) => p.status === 'in_transit' && p.fromHubId === fromHubId && p.toHubId === toHubId && p.kind === kind)) {
    return { ok: false, reason: 'аналогичное предложение уже в пути' };
  }

  const coinOffered = Math.max(0, terms.coinOffered ?? 0);
  if (from.treasuryCoin < coinOffered) {
    return { ok: false, reason: 'недостаточно монет в казне' };
  }
  const fromHubObj = state.hubs.find((h) => h.id === fromHubId);
  const isAvailableMessenger = (s: Subject) =>
    s.alive &&
    s.homeHubId === fromHubId &&
    !s.expeditionId &&
    !s.pilotingTransportId &&
    (!fromHubObj || dist2(s.pos, fromHubObj.pos) <= 120);
  const messenger =
    state.subjects.find((s) => isAvailableMessenger(s) && (s.silhouette === 'courier' || s.silhouette === 'traveler')) ??
    state.subjects.find((s) => isAvailableMessenger(s));
  if (!messenger) return { ok: false, reason: 'нет свободного гонца' };

  // Escrow coin physically onto courier!
  if (coinOffered > 0) from.treasuryCoin = Number((from.treasuryCoin - coinOffered).toFixed(2));
  const prop: DiplomaticProposal = {
    id: `dip-${state.nextId++}`,
    fromHubId,
    toHubId,
    senderLeaderId: from.leaderId ?? messenger.id,
    kind,
    warReason,
    terms: { ...terms },
    messengerNpcId: messenger.id,
    coinInTransit: coinOffered,
    status: 'in_transit',
    createdTick: state.tick,
    expiresTick: state.tick + 240,
    targetPos: { ...toHub.pos },
    progress: 0,
  };
  requestNpcDirective(state, messenger, {
    proposerModule: 'politicsAndArmies:diplomaticProposal',
    actionKind: 'deliver',
    intentCategory: 'diplomatic',
    targetId: toHub.id,
    targetPos: { ...toHub.pos },
    priority: 0.85,
    expectedOutcome: 0.78,
    risk: 0.16,
    reasonRu: `дипломатическое послание (${kind}) в «${toHub.name}»`,
    interruptible: false,
    forceOnCrisisReflex: true,
  });
  pa.proposals.push(prop);
  pa.telemetry.proposalsSent += 1;

  recordTrace(
    pa,
    state,
    prop.senderLeaderId,
    fromHubId,
    'diplomacy',
    `send:${kind}`,
    [`адресат=${toHub.name}`, `монеты=${coinOffered}`, ...(warReason ? [`повод=${warReason}`] : [])],
    ['wait', 'declare_war', 'trade_agreement'],
    'Дипломатическое предложение отправлено физическим гонцом; отношения НЕ изменены до доставки.',
  );
  return { ok: true, proposal: prop, reason: 'гонец отправлен' };
}

export function evaluateProposalByRzx(
  state: WorldState,
  pa: PoliticsAndArmiesState,
  prop: DiplomaticProposal,
): { response: DiplomaticResponseKind; reason: string } {
  const from = pa.settlements[prop.fromHubId];
  const to = pa.settlements[prop.toHubId];
  const edge = getOrCreateRelationEdge(state, pa, prop.fromHubId, prop.toHubId, prop.fromHubId);
  const leader = state.subjects.find((s) => s.id === to.leaderId && s.alive);
  const isA = edge.hubA === prop.toHubId;
  const trust = isA ? edge.trustAtoB : edge.trustBtoA;
  const grievance = isA ? edge.grievanceAtoB : edge.grievanceBtoA;
  const lRel = getOrCreateLeaderRelation(state, prop.toHubId, prop.fromHubId);
  const fear = Math.max(leader?.rzx?.limbic?.threat ?? 0.3, lRel.fear * 0.65);
  const pride = 1 - (leader?.rzx?.limbic?.valence ?? 0.5) * 0.3;
  const powerRatio = from.militaryPower / Math.max(1, to.militaryPower);
  const grainNeed = (state.hubs.find((h) => h.id === prop.toHubId)?.stores.grain ?? 30) < 25 ? 0.25 : 0;
  const cultGap = 1 - lRel.culturalAffinity;

  // Cultural interpretation modifies perceived fairness & offense on sensitive demands
  let culturalPenalty = 0;
  let culturalLabelNote = '';
  if (prop.kind === 'demand_submission' || prop.kind === 'ultimatum' || prop.kind === 'demand_surrender') {
    const ci = interpretPoliticalActionCulturally(state, prop.fromHubId, prop.toHubId, 'levy_demand');
    culturalPenalty = ci.perceivedOffense * 0.35;
    culturalLabelNote = ci.labelRu;
  } else if (prop.kind === 'trade_agreement' && cultGap >= 0.35) {
    culturalPenalty = cultGap * 0.14;
  }

  // Non-automatic RZX decision using 14-axis leader relation vector (NOT flipping citizens globally!)
  if (prop.kind === 'declare_war') {
    return { response: 'reject', reason: 'объявление войны получено' };
  }
  const blendedTrust = trust * 0.5 + lRel.trust * 0.25 + lRel.reliabilityRating * 0.25;
  const blendedGrievance = grievance * 0.45 + lRel.historicalGrudge * 0.3 + lRel.suspicion * 0.25;
  let score =
    blendedTrust * 0.52 -
    blendedGrievance * 0.42 +
    lRel.respect * 0.1 +
    lRel.fairnessView * 0.08 +
    lRel.stanceTowardRuler * 0.08 -
    culturalPenalty +
    grainNeed +
    (prop.coinInTransit > 0 ? Math.min(0.25, prop.coinInTransit * 0.02) : 0);
  if (prop.kind === 'demand_submission' || prop.kind === 'ultimatum' || prop.kind === 'demand_surrender') {
    score =
      fear * 0.42 +
      (powerRatio - 1) * 0.35 +
      lRel.legitimacyRecognition * 0.22 -
      pride * 0.42 -
      to.autonomyScore * 0.32 -
      culturalPenalty;
  } else if (prop.kind === 'trade_agreement' || prop.kind === 'joint_road' || prop.kind === 'shared_route') {
    score += 0.22;
  } else if (prop.kind === 'mutual_defense' || prop.kind === 'alliance' || prop.kind === 'military_coop' || prop.kind === 'confederation') {
    score += lRel.mutualObligations * 0.18 + lRel.legitimacyRecognition * 0.12 - lRel.influenceRivalry * 0.15 + (prop.kind === 'confederation' ? 0.08 : 0);
  } else if (prop.kind === 'offer_peace' || prop.kind === 'offer_truce') {
    score += to.warExhaustion * 0.55 + fear * 0.25 + lRel.fairnessView * 0.12;
  } else if (prop.kind === 'declare_secession') {
    score -= 0.45 - to.warExhaustion * 0.25;
  } else if (prop.kind === 'offer_vassalage' || prop.kind === 'request_protection') {
    score += 0.15 + (to.treasuryCoin > 40 ? 0.1 : -0.1);
  }
  if (to.biologySpecies === 'orc' && (prop.kind === 'offer_peace' || prop.kind === 'friendship')) {
    score -= 0.18;
  }

  let response: DiplomaticResponseKind;
  let reason: string;
  if (score >= 0.42) {
    response = 'accept';
    reason = `принято по RZX (score=${score.toFixed(2)}, доверие=${Math.round(blendedTrust * 100)}%, уваж=${Math.round(lRel.respect * 100)}%, страх=${Math.round(fear * 100)}%)`;
  } else if (score >= 0.25) {
    response = prop.kind === 'trade_agreement' ? 'counteroffer' : 'conditional_accept';
    reason = `принято с оговорками/встречными условиями (score=${score.toFixed(2)}${culturalLabelNote ? `, восприятие: ${culturalLabelNote}` : ''})`;
  } else if (score >= 0.08) {
    response = 'defer';
    reason = `решение отложено советом (score=${score.toFixed(2)})`;
  } else {
    response = 'reject';
    reason = `отклонено (score=${score.toFixed(2)}, обида=${Math.round(blendedGrievance * 100)}%, подозр=${Math.round(lRel.suspicion * 100)}%${culturalLabelNote ? `, ${culturalLabelNote}` : ''})`;
  }

  recordTrace(
    pa,
    state,
    leader?.id ?? prop.toHubId,
    prop.toHubId,
    'diplomacy',
    `${prop.kind}:${response}`,
    [
      `доверие=${blendedTrust.toFixed(2)}`,
      `уважение=${lRel.respect.toFixed(2)}`,
      `легитим=${lRel.legitimacyRecognition.toFixed(2)}`,
      `подозр=${lRel.suspicion.toFixed(2)}`,
      `культ_разрыв=${cultGap.toFixed(2)}`,
      `сила_соперника=${powerRatio.toFixed(2)}`,
    ],
    ['accept', 'reject', 'defer', 'counteroffer'],
    reason,
  );
  return { response, reason };
}

function applyAcceptedProposalEffects(state: WorldState, pa: PoliticsAndArmiesState, prop: DiplomaticProposal): void {
  const from = pa.settlements[prop.fromHubId];
  const to = pa.settlements[prop.toHubId];
  if (!from || !to) return;
  const edge = getOrCreateRelationEdge(state, pa, prop.fromHubId, prop.toHubId, prop.fromHubId);
  edge.knownByA = true;
  edge.knownByB = true;

  // Transfer escrowed coin strictly once
  if (prop.coinInTransit > 0) {
    to.treasuryCoin = Number((to.treasuryCoin + prop.coinInTransit).toFixed(2));
    prop.coinInTransit = 0;
  }

  switch (prop.kind) {
    case 'contact':
      addRelationTag(edge, 'diplomatic_contact', state.tick, 'дипломатический контакт установлен');
      break;
    case 'friendship':
      addRelationTag(edge, 'friendship', state.tick, 'дружеский договор');
      edge.trustAtoB = clamp01(edge.trustAtoB + 0.14);
      edge.trustBtoA = clamp01(edge.trustBtoA + 0.14);
      break;
    case 'neutrality':
    case 'non_aggression':
      addRelationTag(edge, 'neutrality', state.tick, 'пакт ненападения');
      break;
    case 'trade_agreement':
    case 'shared_route':
      addRelationTag(edge, 'trade_agreement', state.tick, 'торговое соглашение');
      break;
    case 'military_coop':
    case 'mutual_defense':
      addRelationTag(edge, 'mutual_defense', state.tick, 'договор взаимной защиты');
      break;
    case 'alliance':
      addRelationTag(edge, 'military_alliance', state.tick, 'военный союз заключён');
      pa.telemetry.alliancesFormed += 1;
      break;
    case 'confederation':
      addRelationTag(edge, 'confederation', state.tick, 'вход в конфедерацию');
      pa.telemetry.alliancesFormed += 1;
      break;
    case 'offer_vassalage':
    case 'request_protection':
      establishVassalage(state, pa, prop.fromHubId, prop.toHubId, 'добровольный вассалитет');
      break;
    case 'demand_submission':
    case 'demand_surrender':
      establishVassalage(state, pa, prop.toHubId, prop.fromHubId, 'подчинение после ультиматума');
      break;
    case 'recognize_independence':
    case 'request_release':
      secedeFromSuzerain(state, pa, prop.fromHubId, 'мирное признание независимости');
      break;
    case 'offer_truce':
      removeRelationTag(edge, 'war', state.tick, 'перемирие');
      addRelationTag(edge, 'truce', state.tick, 'перемирие');
      edge.expiresTick = state.tick + (prop.terms.durationTicks ?? 120);
      break;
    case 'offer_peace':
      removeRelationTag(edge, 'war', state.tick, 'мирное соглашение');
      addRelationTag(edge, 'peace_agreement', state.tick, 'мирный договор');
      from.warExhaustion = Math.max(0, from.warExhaustion - 0.5);
      to.warExhaustion = Math.max(0, to.warExhaustion - 0.5);
      break;
    case 'joint_road':
      proposeInterSettlementRoad(state, prop.fromHubId, prop.toHubId, 'trade_road');
      break;
    default:
      break;
  }

  // Update 14-axis leader relation vectors & divergent/shared memory
  const rAB = getOrCreateLeaderRelation(state, prop.fromHubId, prop.toHubId);
  const rBA = getOrCreateLeaderRelation(state, prop.toHubId, prop.fromHubId);
  rAB.trust = clamp01(rAB.trust + 0.08);
  rBA.trust = clamp01(rBA.trust + 0.08);
  rAB.reliabilityRating = clamp01(rAB.reliabilityRating + 0.06);
  rBA.reliabilityRating = clamp01(rBA.reliabilityRating + 0.06);
  if (prop.kind === 'alliance' || prop.kind === 'mutual_defense' || prop.kind === 'confederation') {
    rAB.mutualObligations = clamp01(rAB.mutualObligations + 0.28);
    rBA.mutualObligations = clamp01(rBA.mutualObligations + 0.28);
    rAB.respect = clamp01(rAB.respect + 0.12);
    rBA.respect = clamp01(rBA.respect + 0.12);
    recordDivergentPoliticalEvent(state, {
      kind: 'treaty',
      hubA: prop.fromHubId,
      hubB: prop.toHubId,
      summary: `Договор (${prop.kind}) между «${prop.fromHubId}» и «${prop.toHubId}»`,
      beliefA: 'active',
      beliefB: prop.response === 'conditional_accept' ? 'preliminary' : 'active',
    });
  } else if (prop.kind === 'offer_peace' || prop.kind === 'offer_truce') {
    bumpHubContextVersion(state, prop.fromHubId);
    bumpHubContextVersion(state, prop.toHubId);
    rAB.historicalGrudge = clamp01(rAB.historicalGrudge - 0.18);
    rBA.historicalGrudge = clamp01(rBA.historicalGrudge - 0.18);
    recordDivergentPoliticalEvent(state, {
      kind: 'treaty',
      hubA: prop.fromHubId,
      hubB: prop.toHubId,
      summary: `Перемирие/мир (${prop.kind})`,
      beliefA: 'active',
      beliefB: 'active',
    });
    recordConflictOrigin(state, {
      categories: ['political', 'distant_settlement'],
      hubA: prop.fromHubId,
      hubB: prop.toHubId,
      actorIds: [from.leaderId, to.leaderId].filter(Boolean) as string[],
      immediateReason: `заключено соглашение ${prop.kind}`,
      politicalMotives: ['diplomatic_settlement'],
      resolution: 'negotiated',
      outcomeNote: `Конфликт урегулирован соглашением (${prop.kind})`,
    });
  } else if (prop.kind === 'trade_agreement') {
    rAB.dependency = clamp01(rAB.dependency + 0.1);
    rBA.dependency = clamp01(rBA.dependency + 0.1);
    rAB.fairnessView = clamp01(rAB.fairnessView + 0.06);
    rBA.fairnessView = clamp01(rBA.fairnessView + 0.06);
  }
}

export function declareWar(
  state: WorldState,
  attackerHubId: string,
  defenderHubId: string,
  reason: WarReasonKind,
): { ok: boolean; edge?: PoliticalRelationEdge } {
  const pa = ensurePoliticsAndArmiesState(state);
  if (attackerHubId === defenderHubId) return { ok: false };
  const edge = getOrCreateRelationEdge(state, pa, attackerHubId, defenderHubId, attackerHubId);
  const newlyDeclared = !edge.tags.includes('war');
  if (newlyDeclared) {
    removeRelationTag(edge, 'truce', state.tick, 'начало войны');
    removeRelationTag(edge, 'military_alliance', state.tick, 'разрыв союза войной');
    addRelationTag(edge, 'war', state.tick, `объявлена война: ${reason}`);
    addRelationTag(edge, 'hostility', state.tick, reason);
    pa.telemetry.warsDeclared += 1;
    pa.telemetry.warReasonsCount[reason] = (pa.telemetry.warReasonsCount[reason] ?? 0) + 1;
  }
  if (!edge.warReasons.includes(reason)) edge.warReasons.push(reason);
  edge.grievanceAtoB = clamp01(edge.grievanceAtoB + 0.35);
  edge.grievanceBtoA = clamp01(edge.grievanceBtoA + 0.4);
  edge.knownByA = true;
  edge.knownByB = true;

  if (newlyDeclared) {
    const hubA = state.hubs.find((h) => h.id === attackerHubId);
    const hubB = state.hubs.find((h) => h.id === defenderHubId);
    // Sync faction diplomacy map when distinct factions exist
    if (hubA?.factionId && hubB?.factionId && hubA.factionId !== hubB.factionId) {
      const fA = state.factions.find((f) => f.id === hubA.factionId);
      const fB = state.factions.find((f) => f.id === hubB.factionId);
      if (fA) {
        fA.diplomacy ??= {};
        fA.diplomacy[hubB.factionId] = 'war';
      }
      if (fB) {
        fB.diplomacy ??= {};
        fB.diplomacy[hubA.factionId] = 'war';
      }
    }
    bumpHubContextVersion(state, attackerHubId);
    bumpHubContextVersion(state, defenderHubId);
    const rAB = getOrCreateLeaderRelation(state, attackerHubId, defenderHubId);
    const rBA = getOrCreateLeaderRelation(state, defenderHubId, attackerHubId);
    rAB.historicalGrudge = clamp01(rAB.historicalGrudge + 0.25);
    rBA.historicalGrudge = clamp01(rBA.historicalGrudge + 0.3);
    rAB.stanceTowardRuler = Math.max(-1, rAB.stanceTowardRuler - 0.45);
    rBA.stanceTowardRuler = Math.max(-1, rBA.stanceTowardRuler - 0.5);

    const pe = ensurePoliticalEscalationState(state);
    const dist = hubA && hubB ? dist2(hubA.pos, hubB.pos) : 120;
    const cats: ConflictOriginCategory[] = [
      dist < 85 ? 'neighbor_settlement' : 'distant_settlement',
      'political',
    ];
    if (1 - rAB.culturalAffinity >= 0.3 || reason === 'cultural_conflict') cats.push('cultural_gap');
    if (reason === 'oath_breach' || reason === 'secession_attempt' || reason === 'refused_military_aid' || reason === 'trade_breach') {
      cats.push('broken_obligation');
    }
    const desyncMsg = pe.messages.find(
      (m) =>
        ((m.fromHubId === attackerHubId && m.toHubId === defenderHubId) ||
          (m.fromHubId === defenderHubId && m.toHubId === attackerHubId)) &&
        (m.status === 'delivered_late' || m.status === 'distorted' || m.status === 'misinterpreted' || m.status === 'context_changed'),
    );
    if (desyncMsg) cats.push('info_desync');

    recordDivergentPoliticalEvent(state, {
      kind: 'aid_request',
      hubA: attackerHubId,
      hubB: defenderHubId,
      summary: `Объявление войны (${reason})`,
      beliefA: 'violated',
      beliefB: 'disputed',
      distortionB: 0.35,
    });
    recordConflictOrigin(state, {
      categories: cats,
      hubA: attackerHubId,
      hubB: defenderHubId,
      actorIds: [hubA?.leaderId, hubB?.leaderId].filter(Boolean) as string[],
      immediateReason: `объявлена война: ${reason}`,
      brokenObligation: cats.includes('broken_obligation'),
      infoDelayTicks: desyncMsg?.deliveredTick ? Math.max(0, desyncMsg.deliveredTick - desyncMsg.expectedTick) : 0,
      infoDistortion: desyncMsg?.distortionAmount ?? 0,
      politicalMotives: [reason],
      resolution: 'war',
      outcomeNote: `Официальная война между «${hubA?.name ?? attackerHubId}» и «${hubB?.name ?? defenderHubId}» (${reason})`,
    });
  }
  return { ok: true, edge };
}

// ============================================================================
// 5. MARKET ECONOMY, LOCAL PRICES & NPC ECONOMIC VALUE
// ============================================================================

const BASE_PRICES: Record<TradeCommodity, number> = {
  grain: 2.0,
  timber: 2.4,
  stone: 3.1,
  water: 0.8,
  tools: 8.5,
};

const RESERVE_FLOORS: Record<TradeCommodity, number> = {
  grain: 24,
  timber: 16,
  stone: 14,
  water: 28,
  tools: 4,
};

export function updateAllLocalMarkets(state: WorldState, pa: PoliticsAndArmiesState): void {
  const seasonMult = state.season === 'winter' ? 1.38 : state.season === 'autumn' ? 0.92 : state.season === 'spring' ? 1.06 : 0.96;
  for (const hub of state.hubs) {
    const prices = {} as Record<TradeCommodity, number>;
    const surplus = {} as Record<TradeCommodity, number>;
    const deficit = {} as Record<TradeCommodity, number>;
    const pop = Math.max(1, state.subjects.filter((s) => s.alive && s.homeHubId === hub.id).length);

    (['grain', 'timber', 'stone', 'water', 'tools'] as TradeCommodity[]).forEach((c) => {
      const stock = hub.stores[c] ?? 0;
      const target = RESERVE_FLOORS[c] + (c === 'grain' || c === 'water' ? pop * 2.5 : 0);
      const ratio = stock / Math.max(1, target);
      const sMult = c === 'grain' ? seasonMult : 1;
      const price = Math.max(0.4, Number((BASE_PRICES[c] * sMult * Math.min(2.8, Math.max(0.45, 1.35 / Math.max(0.35, ratio)))).toFixed(2)));
      prices[c] = price;
      surplus[c] = Number(Math.max(0, stock - target * 1.15).toFixed(1));
      deficit[c] = Number(Math.max(0, target * 0.85 - stock).toFixed(1));
    });

    pa.markets[hub.id] = { hubId: hub.id, tick: state.tick, prices, surplus, deficit };
  }
}

export function evaluateNpcEconomicValue(npc: Subject): NpcEconomicValue {
  const expAvg = Object.values(npc.experience ?? {}).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(npc.experience ?? {}).length);
  const health = clamp01(npc.integrity);
  const loyalty = clamp01(npc.loyalty ?? 0.65);
  const focus = clamp01(npc.rzx?.prefrontal?.focus ?? 0.5);
  const isWarrior = npc.silhouette === 'guard' || (npc.aggression ?? 0) > 0.5;
  const isLeader = npc.silhouette === 'advisor';
  const laborValue = Number(((4 + expAvg * 8) * health).toFixed(1));
  const militaryValue = Number(((isWarrior ? 11 : 4) * health * (0.6 + loyalty * 0.4)).toFixed(1));
  const leadershipValue = Number(((isLeader ? 14 : 3) * (0.5 + focus * 0.5)).toFixed(1));
  const serviceValue = Number((3 + expAvg * 5).toFixed(1));
  return {
    npcId: npc.id,
    laborValue,
    militaryValue,
    leadershipValue,
    serviceValue,
    contractHireCost: Number(((laborValue + militaryValue * 0.6 + leadershipValue * 0.5) * 0.55).toFixed(1)),
    upkeepGrainPerDay: (npc.species ?? 'human') === 'undead' ? 0 : (npc.species ?? 'human') === 'orc' ? 1.35 : (npc.species ?? 'human') === 'elf' ? 0.8 : 1.0,
  };
}

// ============================================================================
// 6. PHYSICAL TRADE CHAIN (REQUEST -> COIN -> RESERVE -> CARAVAN -> DELIVERY)
// ============================================================================

export function createTradeDeal(
  state: WorldState,
  buyerHubId: string,
  sellerHubId: string,
  commodity: TradeCommodity,
  quantity: number,
  escortCount = 0,
): { ok: boolean; deal?: TradeDeal; reason: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  if (buyerHubId === sellerHubId || quantity <= 0) return { ok: false, reason: 'некорректные параметры сделки' };
  const buyer = pa.settlements[buyerHubId];
  const seller = pa.settlements[sellerHubId];
  const buyerHub = state.hubs.find((h) => h.id === buyerHubId);
  const sellerHub = state.hubs.find((h) => h.id === sellerHubId);
  if (!buyer || !seller || !buyerHub || !sellerHub) return { ok: false, reason: 'поселение не найдено' };
  if (!seller.tariffs.marketOpen || seller.tariffs.blockadedHubIds.includes(buyerHubId)) {
    return { ok: false, reason: 'рынок продавца закрыт или действует блокада' };
  }
  const edge = getOrCreateRelationEdge(state, pa, buyerHubId, sellerHubId, buyerHubId);
  if (edge.tags.includes('war')) return { ok: false, reason: 'торговля невозможна в состоянии войны' };

  const market = pa.markets[sellerHubId];
  const unitPrice = market?.prices[commodity] ?? BASE_PRICES[commodity];
  const sameUnion = getSupremeSuzerain(pa, buyerHubId) === getSupremeSuzerain(pa, sellerHubId);
  const tariffRate = seller.tariffs.transitFree
    ? 0
    : edge.tags.includes('trade_agreement')
      ? Math.min(seller.tariffs.internalRate, 0.03)
      : sameUnion
        ? seller.tariffs.internalRate
        : seller.tariffs.foreignRate;
  const subTotal = Number((unitPrice * quantity).toFixed(2));
  const tariffPaid = Number((subTotal * tariffRate).toFixed(2));
  const totalCoin = Number((subTotal + tariffPaid + escortCount * 2).toFixed(2));
  if (buyer.treasuryCoin < totalCoin) {
    return { ok: false, reason: `недостаточно монет (нужно ${totalCoin}, в казне ${buyer.treasuryCoin})` };
  }
  // Reserve coin physically from buyer treasury immediately on courier dispatch
  buyer.treasuryCoin = Number((buyer.treasuryCoin - totalCoin).toFixed(2));
  const courier = state.subjects.find((s) => s.alive && s.homeHubId === buyerHubId);
  const deal: TradeDeal = {
    id: `trd-${state.nextId++}`,
    buyerHubId,
    sellerHubId,
    commodity,
    quantity: Number(quantity.toFixed(1)),
    unitPrice,
    tariffPaid,
    totalCoin,
    reservedAmount: 0,
    deliveredAmount: 0,
    coinInTransit: totalCoin,
    coinHeldBySeller: 0,
    courierNpcId: courier?.id,
    escortCount,
    status: 'payment_in_transit',
    routeProgress: 0,
    currentPos: { ...buyerHub.pos },
    createdTick: state.tick,
    updatedTick: state.tick,
    history: [{ tick: state.tick, status: 'payment_in_transit', note: `гонец везёт ${totalCoin} монет за ${quantity} ${commodity}` }],
  };
  pa.deals.push(deal);
  pa.telemetry.tradeDealsCreated += 1;
  return { ok: true, deal, reason: 'сделка создана, оплата отправлена физически' };
}

export function robTradeDeal(
  state: WorldState,
  dealId: string,
  raiderId: string,
): { ok: boolean; stolenCoin: number; stolenGoods: number } {
  const pa = ensurePoliticsAndArmiesState(state);
  const deal = pa.deals.find((d) => d.id === dealId);
  if (!deal || (deal.status !== 'payment_in_transit' && deal.status !== 'shipment_in_transit')) {
    return { ok: false, stolenCoin: 0, stolenGoods: 0 };
  }
  const stolenCoin = deal.coinInTransit;
  const stolenGoods = deal.reservedAmount;
  if (stolenCoin > 0) {
    pa.npcCoin[raiderId] = Number(((pa.npcCoin[raiderId] ?? 0) + stolenCoin).toFixed(2));
    deal.coinInTransit = 0;
  }
  if (stolenGoods > 0) {
    const raider = state.subjects.find((s) => s.id === raiderId);
    if (raider && deal.commodity in raider.pack) {
      raider.pack[deal.commodity] = Number((raider.pack[deal.commodity] + stolenGoods).toFixed(2));
    }
    deal.reservedAmount = 0;
  }
  deal.status = 'robbed';
  deal.updatedTick = state.tick;
  deal.history.push({ tick: state.tick, status: 'robbed', note: `разграблен ${raiderId} (монет: ${stolenCoin}, груза: ${stolenGoods})` });
  pa.telemetry.tradeDealsRobbedOrLost += 1;

  // Diplomatic fallout & real war motive!
  const edge = getOrCreateRelationEdge(state, pa, deal.buyerHubId, deal.sellerHubId, deal.buyerHubId);
  if (!edge.warReasons.includes('caravan_raid')) edge.warReasons.push('caravan_raid');
  edge.grievanceAtoB = clamp01(edge.grievanceAtoB + 0.18);
  return { ok: true, stolenCoin, stolenGoods };
}

function stepTradeDeals(state: WorldState, pa: PoliticsAndArmiesState): void {
  for (const deal of pa.deals) {
    if (pa.processedDealIds.includes(deal.id)) continue;
    if (deal.status !== 'payment_in_transit' && deal.status !== 'shipment_in_transit') continue;
    const buyerHub = state.hubs.find((h) => h.id === deal.buyerHubId);
    const sellerHub = state.hubs.find((h) => h.id === deal.sellerHubId);
    const buyerPol = pa.settlements[deal.buyerHubId];
    const sellerPol = pa.settlements[deal.sellerHubId];
    if (!buyerHub || !sellerHub || !buyerPol || !sellerPol) {
      deal.status = 'cancelled';
      continue;
    }

    // COH-17: If a specific courier NPC is assigned, verify survival (dead courier drops cargo / cancels ghost delivery!)
    const courier = deal.courierNpcId
      ? state.subjects.find((s) => s.id === deal.courierNpcId)
      : undefined;
    if (deal.courierNpcId && (!courier || !courier.alive)) {
      if (deal.status === 'shipment_in_transit' && deal.reservedAmount > 0 && deal.commodity !== 'tools') {
        const dropPos = courier ? { ...courier.pos } : { ...deal.currentPos };
        dropCargoToWorld(state, {
          material: deal.commodity,
          amount: deal.reservedAmount,
          pos: dropPos,
          ownerHubId: sellerHub.id,
          ownerFactionId: sellerHub.factionId,
          reason: `гибель курьера торговой сделки ${deal.id}`,
        });
        deal.reservedAmount = 0;
      }
      deal.coinInTransit = 0;
      deal.status = 'robbed';
      deal.updatedTick = state.tick;
      deal.history.push({ tick: state.tick, status: 'robbed', note: 'курьер погиб в пути — поставка сорвана' });
      pa.processedDealIds.push(deal.id);
      continue;
    }

    const dist = Math.max(25, dist2(buyerHub.pos, sellerHub.pos));
    const hasRoad = state.roads.some(
      (r) => !r.blocked && ((r.fromHubId === buyerHub.id && r.toHubId === sellerHub.id) || (r.fromHubId === sellerHub.id && r.toHubId === buyerHub.id)),
    );
    const speedMult = hasRoad ? 1.55 : 0.85;
    deal.routeProgress = Math.min(1, deal.routeProgress + (18 * speedMult) / dist);
    if (hasRoad && deal.routeProgress > 0 && deal.routeProgress < 1) pa.telemetry.roadUses += 1;

    const fromP = deal.status === 'payment_in_transit' ? buyerHub.pos : sellerHub.pos;
    const toP = deal.status === 'payment_in_transit' ? sellerHub.pos : buyerHub.pos;
    deal.currentPos = {
      x: Number((fromP.x + (toP.x - fromP.x) * deal.routeProgress).toFixed(1)),
      z: Number((fromP.z + (toP.z - fromP.z) * deal.routeProgress).toFixed(1)),
    };
    // Couple living courier movement smoothly toward current route point
    if (courier && courier.alive) {
      const dxC = deal.currentPos.x - courier.pos.x;
      const dzC = deal.currentPos.z - courier.pos.z;
      const dC = Math.hypot(dxC, dzC);
      if (dC > 1.5 && dC <= 45) {
        const stepC = Math.min(dC, 12 * speedMult);
        courier.pos.x += (dxC / dC) * stepC;
        courier.pos.z += (dzC / dC) * stepC;
        courier.heading = Math.atan2(dxC, dzC);
        courier.vel = { x: (dxC / dC) * 1.4, z: (dzC / dC) * 1.4 };
        courier.gaitPhase = ((courier.gaitPhase ?? 0) + 0.35) % (Math.PI * 2);
      } else if (dC > 45) {
        updateActiveExecutionTarget(courier, { ...deal.currentPos }, deal.id);
      }
    }

    if (deal.routeProgress >= 1) {
      if (deal.status === 'payment_in_transit') {
        // Seller verifies real stock & reserve floor before accepting!
        const available = Math.max(0, (sellerHub.stores[deal.commodity] ?? 0) - RESERVE_FLOORS[deal.commodity] * 0.5);
        if (available < deal.quantity * 0.5) {
          // Refund coin strictly back into buyer treasury (physical return flow)
          buyerPol.treasuryCoin = Number((buyerPol.treasuryCoin + deal.coinInTransit).toFixed(2));
          deal.coinInTransit = 0;
          deal.status = 'rejected';
          deal.history.push({ tick: state.tick, status: 'rejected', note: 'продавец отклонил: недостаточно резерва' });
          pa.processedDealIds.push(deal.id);
          continue;
        }
        const shipQty = Number(Math.min(deal.quantity, available).toFixed(2));
        sellerHub.stores[deal.commodity] = Number((sellerHub.stores[deal.commodity] - shipQty).toFixed(2));
        sellerPol.treasuryCoin = Number((sellerPol.treasuryCoin + deal.coinInTransit).toFixed(2));
        pa.telemetry.coinMovedByTrade = Number((pa.telemetry.coinMovedByTrade + deal.coinInTransit).toFixed(2));
        deal.coinHeldBySeller = 0;
        deal.coinInTransit = 0;
        deal.reservedAmount = shipQty;
        deal.routeProgress = 0;
        deal.status = 'shipment_in_transit';
        deal.updatedTick = state.tick;
        deal.history.push({ tick: state.tick, status: 'shipment_in_transit', note: `оплата получена; отгружено ${shipQty} ${deal.commodity}` });
      } else {
        // Physical delivery at buyer hub — ONLY point where buyer receives goods!
        buyerHub.stores[deal.commodity] = Number((buyerHub.stores[deal.commodity] + deal.reservedAmount).toFixed(2));
        deal.deliveredAmount = deal.reservedAmount;
        pa.telemetry.resourcesMovedByTrade = Number((pa.telemetry.resourcesMovedByTrade + deal.deliveredAmount).toFixed(2));
        pa.telemetry.tradeDealsDelivered += 1;
        deal.reservedAmount = 0;
        deal.status = deal.deliveredAmount < deal.quantity ? 'partially_delivered' : 'delivered';
        deal.updatedTick = state.tick;
        deal.history.push({ tick: state.tick, status: deal.status, note: `груз доставлен: ${deal.deliveredAmount} ${deal.commodity}` });
        pa.processedDealIds.push(deal.id);
      }
    }
  }
  if (pa.deals.length > 80) {
    pa.deals = pa.deals.filter((d) => d.status === 'payment_in_transit' || d.status === 'shipment_in_transit').concat(pa.deals.slice(-24));
  }
}

// ============================================================================
// 7. INTER-SETTLEMENT ROAD NETWORK (PHYSICAL MATERIALS & LABOR)
// ============================================================================

export function proposeInterSettlementRoad(
  state: WorldState,
  fromHubId: string,
  toHubId: string,
  kind: InterRoadKind = 'trade_road',
): { ok: boolean; project?: RoadProject; reason: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  if (fromHubId === toHubId) return { ok: false, reason: 'одно и то же поселение' };
  const a = state.hubs.find((h) => h.id === fromHubId);
  const b = state.hubs.find((h) => h.id === toHubId);
  if (!a || !b) return { ok: false, reason: 'поселение не найдено' };
  if (state.roads.some((r) => (r.fromHubId === fromHubId && r.toHubId === toHubId) || (r.fromHubId === toHubId && r.toHubId === fromHubId))) {
    return { ok: false, reason: 'дорога уже существует' };
  }
  if (pa.roadProjects.some((p) => (p.fromHubId === fromHubId && p.toHubId === toHubId) || (p.fromHubId === toHubId && p.toHubId === fromHubId))) {
    return { ok: false, reason: 'проект дороги уже в работе' };
  }
  const len = Math.round(dist2(a.pos, b.pos));
  const midX = (a.pos.x + b.pos.x) * 0.5;
  const midZ = (a.pos.z + b.pos.z) * 0.5;
  const crossesRiver = distanceToRiver(midX, midZ) < 18;
  const diff = Number((1 + Math.abs(terrainHeightAt(a.pos.x, a.pos.z) - terrainHeightAt(b.pos.x, b.pos.z)) * 0.04 + (crossesRiver ? 0.6 : 0)).toFixed(2));
  const scale = kind === 'fortified_road' ? 1.6 : kind === 'military_road' ? 1.25 : 1.0;
  const timberCost = Math.max(4, Math.round((len / 45) * diff * scale * 2));
  const stoneCost = Math.max(2, Math.round((len / 65) * diff * scale * 2));

  const rp: RoadProject = {
    id: `rproj-${state.nextId++}`,
    fromHubId,
    toHubId,
    initiatorHubId: fromHubId,
    kind: crossesRiver ? 'bridge_crossing' : kind,
    lengthMeters: len,
    terrainDifficulty: diff,
    timberRequired: timberCost,
    stoneRequired: stoneCost,
    timberDelivered: 0,
    stoneDelivered: 0,
    laborRequired: Math.max(6, Math.round(len / 30)),
    laborDone: 0,
    status: 'building',
    usageCount: 0,
    createdTick: state.tick,
  };
  pa.roadProjects.push(rp);
  return { ok: true, project: rp, reason: `проект дороги (${rp.lengthMeters}м, лес=${timberCost}, камень=${stoneCost})` };
}

function stepRoadProjects(state: WorldState, pa: PoliticsAndArmiesState): void {
  for (const rp of pa.roadProjects) {
    if (rp.status !== 'building') continue;
    const hub = state.hubs.find((h) => h.id === rp.initiatorHubId);
    if (!hub) continue;
    const workers = state.subjects.filter(
      (s) => s.alive && s.homeHubId === rp.initiatorHubId && dist2(s.pos, hub.pos) <= hub.radius + 45 && !s.expeditionId,
    ).length;
    if (workers === 0) continue;

    // Physically consume real hub materials into the project (never free roads!)
    if (rp.timberDelivered < rp.timberRequired && hub.stores.timber >= 1) {
      const take = Math.min(2, rp.timberRequired - rp.timberDelivered, hub.stores.timber);
      hub.stores.timber -= take;
      rp.timberDelivered += take;
    }
    if (rp.stoneDelivered < rp.stoneRequired && hub.stores.stone >= 1) {
      const take = Math.min(2, rp.stoneRequired - rp.stoneDelivered, hub.stores.stone);
      hub.stores.stone -= take;
      rp.stoneDelivered += take;
    }
    if (rp.timberDelivered >= rp.timberRequired * 0.5 && rp.stoneDelivered >= rp.stoneRequired * 0.5) {
      rp.laborDone += Math.min(workers, 3) * 0.6;
    }
    if (rp.timberDelivered >= rp.timberRequired && rp.stoneDelivered >= rp.stoneRequired && rp.laborDone >= rp.laborRequired) {
      const a = state.hubs.find((h) => h.id === rp.fromHubId);
      const b = state.hubs.find((h) => h.id === rp.toHubId);
      if (a && b) {
        const roadId = `road-net-${state.nextId++}`;
        const seg: RoadSegment = {
          id: roadId,
          fromHubId: a.id,
          toHubId: b.id,
          waypoints: [
            { ...a.pos },
            { x: (a.pos.x + b.pos.x) * 0.5, z: (a.pos.z + b.pos.z) * 0.5 },
            { ...b.pos },
          ],
          blocked: false,
          wear: 0.08,
          isDynamic: true,
        };
        state.roads.push(seg);
        rp.roadId = roadId;
        rp.status = 'completed';
        rp.completedTick = state.tick;
        pa.telemetry.roadsBuilt += 1;
      }
    }
  }
}

// ============================================================================
// 8. FRACTIONAL ARMIES, HIERARCHY, PHYSICAL ORDERS, DISCIPLINE & ARMY LOD
// ============================================================================

export function computeArmyLOD(memberCount: number, disciplineScore: number): ArmyLODLevel {
  if (disciplineScore < 0.25 || memberCount <= 2) return 'individual';
  if (memberCount <= 6 || disciplineScore < 0.42) return 'squad';
  if (memberCount <= 14 || disciplineScore < 0.58) return 'detachment';
  if (memberCount <= 28 || disciplineScore < 0.72) return 'unit';
  if (memberCount <= 55 || disciplineScore < 0.85) return 'formation';
  return 'army';
}

/**
 * Coordination update interval (in ticks) for collective army command processing.
 * Higher discipline allows larger stable formations to coordinate collectively at lower per-tick overhead,
 * while EVERY soldier always keeps their full individual NPC ID, RZX state, memories, and physical execution.
 */
export function armyLodUpdateInterval(lod: ArmyLODLevel): number {
  switch (lod) {
    case 'individual':
      return 1;
    case 'squad':
      return 2;
    case 'detachment':
      return 4;
    case 'unit':
      return 6;
    case 'formation':
      return 8;
    case 'army':
      return 12;
  }
}

export interface ArmyLodDistributionSummary {
  armyCount: number;
  militaryParticipantCount: number;
  commandNodeCount: number;
  byArmyLevel: Record<ArmyLODLevel, number>;
  byNodeLevel: Record<ArmyLODLevel, number>;
  avgDisciplineByLevel: Record<ArmyLODLevel, number>;
}

export function getArmyLodDistribution(state: WorldState): ArmyLodDistributionSummary {
  const levels: ArmyLODLevel[] = ['individual', 'squad', 'detachment', 'unit', 'formation', 'army'];
  const byArmyLevel: Record<ArmyLODLevel, number> = {
    individual: 0,
    squad: 0,
    detachment: 0,
    unit: 0,
    formation: 0,
    army: 0,
  };
  const byNodeLevel: Record<ArmyLODLevel, number> = {
    individual: 0,
    squad: 0,
    detachment: 0,
    unit: 0,
    formation: 0,
    army: 0,
  };
  const discSum: Record<ArmyLODLevel, number> = {
    individual: 0,
    squad: 0,
    detachment: 0,
    unit: 0,
    formation: 0,
    army: 0,
  };
  const pa = state.politicsAndArmies as PoliticsAndArmiesState | undefined;
  if (!pa) {
    return { armyCount: 0, militaryParticipantCount: 0, commandNodeCount: 0, byArmyLevel, byNodeLevel, avgDisciplineByLevel: discSum };
  }
  let participants = 0;
  let nodes = 0;
  for (const army of pa.armies) {
    byArmyLevel[army.lodLevel] = (byArmyLevel[army.lodLevel] ?? 0) + 1;
    discSum[army.lodLevel] = (discSum[army.lodLevel] ?? 0) + army.discipline.score;
    participants += army.memberIds.length;
    for (const cn of army.commandNodes) {
      byNodeLevel[cn.lodLevel] = (byNodeLevel[cn.lodLevel] ?? 0) + 1;
      nodes += 1;
    }
  }
  const avgDisciplineByLevel = { ...discSum };
  for (const lv of levels) {
    avgDisciplineByLevel[lv] = byArmyLevel[lv] > 0 ? Number((discSum[lv] / byArmyLevel[lv]).toFixed(2)) : 0;
  }
  return {
    armyCount: pa.armies.length,
    militaryParticipantCount: participants,
    commandNodeCount: nodes,
    byArmyLevel,
    byNodeLevel,
    avgDisciplineByLevel,
  };
}

export function formFractionalArmy(
  state: WorldState,
  ownerHubId: string,
  name: string,
  contingentHubIds: string[],
  maxFractionPerHub = 0.45,
): { ok: boolean; army?: ArmyEntity; reason: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  const ownerHub = state.hubs.find((h) => h.id === ownerHubId);
  if (!ownerHub) return { ok: false, reason: 'владеющее поселение не найдено' };

  const contingents: ArmyContingent[] = [];
  const allMemberIds: string[] = [];
  for (const hId of contingentHubIds) {
    const hub = state.hubs.find((h) => h.id === hId);
    if (!hub) continue;
    const available = state.subjects.filter((s) => s.alive && s.homeHubId === hId && !pa.npcToArmyId[s.id]);
    // NEVER strip a settlement of all workers/defenders! Leave >= 2 residents.
    const cap = Math.max(0, Math.min(available.length - 2, Math.floor(available.length * maxFractionPerHub)));
    if (cap <= 0) continue;
    const picked = available.sort((a, b) => (b.silhouette === 'guard' ? 1 : 0) - (a.silhouette === 'guard' ? 1 : 0)).slice(0, cap);
    contingents.push({
      hubId: hId,
      species: hub.foundingSpecies ?? state.playerSpecies ?? 'human',
      memberIds: picked.map((s) => s.id),
      form: hId === ownerHubId ? 'standing' : 'allied',
    });
    for (const m of picked) allMemberIds.push(m.id);
  }
  if (allMemberIds.length === 0) return { ok: false, reason: 'нет свободных бойцов без оголения поселений' };

  const generalId = allMemberIds[0];
  const armyId = `army-${state.nextId++}`;
  for (const id of allMemberIds) pa.npcToArmyId[id] = armyId;

  const isUndead = (ownerHub.foundingSpecies ?? 'human') === 'undead';
  const grainTake = isUndead ? 0 : Math.min(ownerHub.stores.grain * 0.25, allMemberIds.length * 3);
  const waterTake = isUndead ? 0 : Math.min(ownerHub.stores.water * 0.25, allMemberIds.length * 3);
  if (grainTake > 0) ownerHub.stores.grain = Number((ownerHub.stores.grain - grainTake).toFixed(2));
  if (waterTake > 0) ownerHub.stores.water = Number((ownerHub.stores.water - waterTake).toFixed(2));

  const coinAlloc = Math.min(pa.settlements[ownerHubId].treasuryCoin * 0.25, allMemberIds.length * 2);
  pa.settlements[ownerHubId].treasuryCoin = Number((pa.settlements[ownerHubId].treasuryCoin - coinAlloc).toFixed(2));

  const rootNodeId = `node-${state.nextId++}`;
  const lod = computeArmyLOD(allMemberIds.length, 0.62);
  const army: ArmyEntity = {
    id: armyId,
    name,
    factionId: ownerHub.factionId ?? 'faction-player',
    ownerHubId,
    speciesPrimary: ownerHub.foundingSpecies ?? state.playerSpecies ?? 'human',
    supremeRulerId: pa.settlements[ownerHubId].leaderId,
    generalId,
    pos: { ...ownerHub.pos },
    targetPos: { ...ownerHub.pos },
    contingents,
    commandNodes: [
      {
        id: rootNodeId,
        label: `Штаб «${name}»`,
        commanderId: generalId,
        childNodeIds: [],
        memberIds: [...allMemberIds],
        lodLevel: lod,
        maxSubordinates: 6,
        cohesion: 0.65,
      },
    ],
    rootNodeId,
    memberIds: [...allMemberIds],
    lodLevel: lod,
    discipline: {
      score: 0.62,
      commandQuality: 0.65,
      supplyStability: 0.9,
      morale: 0.72,
      trustAvg: 0.6,
      cohesionEvents: 0,
      desertions: 0,
    },
    task: 'patrol_border',
    supply: {
      grain: Number(grainTake.toFixed(2)),
      water: Number(waterTake.toFixed(2)),
      weapons: Math.min(ownerHub.stores.tools, Math.ceil(allMemberIds.length * 0.5)),
      tools: 0,
      coin: Number(coinAlloc.toFixed(2)),
    },
    loyalty: 0.76,
    history: [{ tick: state.tick, note: `Сформирована (${allMemberIds.length} чел., ${contingents.length} континг.)` }],
    alliedArmyIds: [],
    activeOrderIds: [],
    createdTick: state.tick,
  };
  pa.armies.push(army);
  pa.telemetry.armiesFormed += 1;
  return { ok: true, army, reason: `армия сформирована (${allMemberIds.length} бойцов, LOD=${lod})` };
}

export function splitArmyUnit(state: WorldState, armyId: string, label: string): { ok: boolean; node?: CommandNode } {
  const pa = ensurePoliticsAndArmiesState(state);
  const army = pa.armies.find((a) => a.id === armyId);
  if (!army || army.memberIds.length < 4) return { ok: false };
  const root = army.commandNodes.find((n) => n.id === army.rootNodeId);
  if (!root || root.childNodeIds.length >= root.maxSubordinates || root.memberIds.length < 4) return { ok: false };

  const half = Math.floor(root.memberIds.length / 2);
  const moved = root.memberIds.splice(half);
  const nodeId = `node-${state.nextId++}`;
  const node: CommandNode = {
    id: nodeId,
    label,
    commanderId: moved[0],
    parentNodeId: root.id,
    childNodeIds: [],
    memberIds: moved,
    lodLevel: computeArmyLOD(moved.length, army.discipline.score),
    maxSubordinates: 6,
    cohesion: army.discipline.score,
  };
  root.childNodeIds.push(nodeId);
  army.commandNodes.push(node);
  pa.telemetry.lodTransitionsCount += 1;
  army.history.push({ tick: state.tick, note: `Выделено подразделение «${label}» (${moved.length} чел.)` });
  return { ok: true, node };
}

export function sendArmyOrder(
  state: WorldState,
  armyId: string,
  task: ArmyTaskKind,
  targetPos: Vec2,
  targetHubId?: string,
  reason = 'приказ командования',
): { ok: boolean; order?: ArmyOrder } {
  const pa = ensurePoliticsAndArmiesState(state);
  const army = pa.armies.find((a) => a.id === armyId);
  if (!army) return { ok: false };
  const messenger = state.subjects.find((s) => s.alive && s.homeHubId === army.ownerHubId);
  const order: ArmyOrder = {
    id: `aord-${state.nextId++}`,
    armyId: army.id,
    targetNodeId: army.rootNodeId,
    senderId: army.supremeRulerId ?? army.generalId,
    task,
    targetPos: { ...targetPos },
    targetHubId,
    messengerNpcId: messenger?.id,
    status: 'in_transit',
    createdTick: state.tick,
    reason,
  };
  army.activeOrderIds.push(order.id);
  pa.orders.push(order);
  pa.telemetry.ordersSent += 1;
  return { ok: true, order };
}

export function startArmyFortification(
  state: WorldState,
  armyId: string,
  kind: FortificationKind,
  pos: Vec2,
): { ok: boolean; project?: MilitaryFortificationProject; reason: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  const army = pa.armies.find((a) => a.id === armyId);
  if (!army) return { ok: false, reason: 'армия не найдена' };
  const hub = state.hubs.find((h) => h.id === army.ownerHubId);
  if (!hub) return { ok: false, reason: 'база снабжения не найдена' };
  const timberCost = kind === 'temp_camp' ? 3 : kind === 'defensive_wall' || kind === 'fortified_gate' ? 14 : 8;
  const stoneCost = kind === 'temp_camp' ? 0 : kind === 'defensive_wall' || kind === 'bridge' ? 12 : 5;
  if (hub.stores.timber < timberCost || hub.stores.stone < stoneCost) {
    return { ok: false, reason: `не хватает материалов (нужно лес=${timberCost}, камень=${stoneCost})` };
  }
  hub.stores.timber -= timberCost;
  hub.stores.stone -= stoneCost;
  const fp: MilitaryFortificationProject = {
    id: `fort-${state.nextId++}`,
    armyId,
    hubId: hub.id,
    kind,
    pos: { ...pos },
    timberCost,
    stoneCost,
    toolsNeeded: 1,
    laborRequired: timberCost + stoneCost,
    laborDone: 0,
    condition: 1,
    status: 'building',
    createdTick: state.tick,
  };
  pa.fortifications.push(fp);
  return { ok: true, project: fp, reason: `стройка укрепления ${kind} начата` };
}

function stepArmiesAndOrders(state: WorldState, pa: PoliticsAndArmiesState): void {
  // 1. Advance physical order delivery & RZX interpretation
  for (const ord of pa.orders) {
    if (ord.status !== 'in_transit' || pa.processedOrderIds.includes(ord.id)) continue;
    const army = pa.armies.find((a) => a.id === ord.armyId);
    if (!army) {
      ord.status = 'lost';
      pa.telemetry.ordersRefusedOrLost += 1;
      continue;
    }
    const elapsed = state.tick - ord.createdTick;
    if (elapsed >= 6) {
      ord.deliveredTick = state.tick;
      pa.processedOrderIds.push(ord.id);
      const roll = detRand(state.seed + state.tick * 7 + hashString(ord.id));
      // Low discipline can refuse, delay, or distort orders!
      if (roll > army.discipline.score + 0.35) {
        ord.status = 'refused';
        ord.distortion = 'командир отказался из-за низкой дисциплины/снабжения';
        pa.telemetry.ordersRefusedOrLost += 1;
      } else {
        ord.status = 'accepted';
        army.task = ord.task;
        army.targetPos = { ...ord.targetPos };
        pa.telemetry.ordersDelivered += 1;
        // Guide every living individual member (preserving individual NPC identity!)
        for (const mid of army.memberIds) {
          const npc = state.subjects.find((s) => s.id === mid && s.alive);
          if (npc) {
            requestNpcDirective(state, npc, {
              proposerModule: 'politicsAndArmies:armyOrder',
              actionKind: 'patrol',
              intentCategory:
                ord.task === 'assault' || ord.task === 'siege' || ord.task === 'intercept' || ord.task === 'pursue'
                  ? 'combat'
                  : 'defend',
              targetId: army.id,
              targetPos: { ...ord.targetPos },
              priority: 0.84,
              expectedOutcome: 0.7,
              risk: 0.35,
              reasonRu: `приказ армии (${ord.task})`,
              forceOnCrisisReflex: true,
            });
          }
        }
      }
    }
  }

  // 2. Step army supply, discipline, dynamic LOD & physical movement
  for (const army of pa.armies) {
    // Prune fallen members without touching survivors' identities
    const aliveIds = army.memberIds.filter((id) => state.subjects.some((s) => s.id === id && s.alive));
    army.memberIds = aliveIds;
    if (aliveIds.length === 0) continue;

    // Undead armies consume ZERO food/water!
    if (army.speciesPrimary !== 'undead') {
      const foodNeed = aliveIds.length * 0.14;
      army.supply.grain = Math.max(0, Number((army.supply.grain - foodNeed).toFixed(2)));
      army.supply.water = Math.max(0, Number((army.supply.water - foodNeed).toFixed(2)));
      army.discipline.supplyStability = clamp01(Math.min(1, (army.supply.grain + army.supply.water) / Math.max(2, aliveIds.length * 2.5)));
    } else {
      army.discipline.supplyStability = 1.0;
    }

    // Recompute discipline & dynamic reversible Army LOD (collective command ONLY — never erases soldier IDs/RZX!)
    const gen = state.subjects.find((s) => s.id === army.generalId && s.alive);
    const cmdQ = gen ? clamp01(0.45 + (gen.rzx?.prefrontal?.focus ?? 0.5) * 0.45) : 0.25;
    army.discipline.commandQuality = Number(cmdQ.toFixed(2));
    army.discipline.score = Number(
      clamp01(cmdQ * 0.35 + army.discipline.supplyStability * 0.35 + army.discipline.morale * 0.3).toFixed(2),
    );
    const prevLod = army.lodLevel;
    const newLod = computeArmyLOD(aliveIds.length, army.discipline.score);
    if (newLod !== prevLod) {
      army.lodLevel = newLod;
      pa.telemetry.lodTransitionsCount += 1;
      army.history.push({
        tick: state.tick,
        note: `Армейский LOD: ${prevLod} → ${newLod} (дисциплина ${army.discipline.score}, состав ${aliveIds.length})`,
      });
    }

    // Keep every CommandNode synchronized with alive member IDs and real army discipline
    const aliveSet = new Set(aliveIds);
    for (const cn of army.commandNodes) {
      cn.memberIds = cn.memberIds.filter((id) => aliveSet.has(id));
      cn.cohesion = Number(clamp01(army.discipline.score * 0.9 + (cn.commanderId && aliveSet.has(cn.commanderId) ? 0.1 : -0.15)).toFixed(2));
      cn.lodLevel = computeArmyLOD(cn.memberIds.length, cn.cohesion);
    }

    // Low discipline triggers cohesion breakdown events (no free kills or teleportation!)
    if (army.discipline.score < 0.35 && aliveIds.length > 2 && state.tick % 24 === 0) {
      army.discipline.cohesionEvents += 1;
      army.history.push({
        tick: state.tick,
        note: `Падение сплочённости (дисциплина ${army.discipline.score}) — риск раскола/неповиновения`,
      });
    }

    // Desertion on severe supply collapse for living armies
    if (army.speciesPrimary !== 'undead' && army.discipline.supplyStability < 0.12 && aliveIds.length > 2 && state.tick % 48 === 0) {
      const deserterId = army.memberIds.pop()!;
      delete pa.npcToArmyId[deserterId];
      for (const cn of army.commandNodes) {
        cn.memberIds = cn.memberIds.filter((id) => id !== deserterId);
      }
      army.discipline.desertions += 1;
      pa.telemetry.desertionsCount += 1;
      const dNpc = state.subjects.find((s) => s.id === deserterId);
      if (dNpc) {
        dNpc.cognitionLod = 'full';
        const home = state.hubs.find((h) => h.id === dNpc.homeHubId);
        if (home) {
          requestNpcDirective(state, dNpc, {
            proposerModule: 'politicsAndArmies:desertion',
            actionKind: 'withdraw',
            intentCategory: 'retreat',
            targetId: home.id,
            targetPos: { ...home.pos },
            priority: 0.86,
            expectedOutcome: 0.72,
            risk: 0.2,
            reasonRu: 'дезертирство из-за истощения снабжения',
            forceOnCrisisReflex: true,
          });
        }
      }
    }

    // Collective army center follows the REAL centroid of living soldiers (NO independent teleportation!)
    const coordInterval = armyLodUpdateInterval(army.lodLevel);
    if (state.tick % coordInterval === 0 || coordInterval === 1) {
      let sx = 0;
      let sz = 0;
      let nAlive = 0;
      for (const mid of army.memberIds) {
        const npc = state.subjects.find((s) => s.id === mid && s.alive);
        if (!npc) continue;
        sx += npc.pos.x;
        sz += npc.pos.z;
        nAlive += 1;
        // Soldier always keeps individual full cognition — collective LOD is strictly on ArmyEntity/CommandNode
        npc.cognitionLod = 'full';
      }
      if (nAlive > 0) {
        army.pos = { x: Number((sx / nAlive).toFixed(1)), z: Number((sz / nAlive).toFixed(1)) };
      }
    }

    // Resolve physical arrival of an assault/siege army at an enemy settlement (zero teleportation!)
    if ((army.task === 'assault' || army.task === 'siege') && army.targetPos && army.memberIds.length >= 2) {
      const ownerHub = state.hubs.find((h) => h.id === army.ownerHubId);
      const enemyHub = state.hubs.find(
        (h) =>
          h.id !== army.ownerHubId &&
          h.factionId !== ownerHub?.factionId &&
          dist2(h.pos, army.targetPos!) <= 42 &&
          dist2(army.pos, h.pos) <= 38,
      );
      if (enemyHub && ownerHub) {
        const edge = getOrCreateRelationEdge(state, pa, ownerHub.id, enemyHub.id, ownerHub.id);
        if (edge.tags.includes('war')) {
          const nearbySoldiers = army.memberIds.filter((mid) => {
            const npc = state.subjects.find((s) => s.id === mid && s.alive);
            return Boolean(npc && dist2(npc.pos, enemyHub.pos) <= 44);
          });
          const defenders = state.subjects.filter(
            (s) => s.alive && s.homeHubId === enemyHub.id && dist2(s.pos, enemyHub.pos) <= 44,
          );
          if (nearbySoldiers.length >= Math.max(2, Math.ceil(defenders.length * 0.65))) {
            resolveSettlementCaptureOrDestroy(
              state,
              enemyHub,
              ownerHub.factionId ?? 'faction-player',
              army.speciesPrimary,
              army.generalId,
            );
            army.task = 'guard_settlement';
            army.history.push({
              tick: state.tick,
              note: `Завершён штурм «${enemyHub.name}» силами ${nearbySoldiers.length} бойцов`,
            });
          }
        }
      }
    }
  }

  // 3. Advance military fortifications built by real army labor (COH-17: army must be physically at site!)
  for (const fp of pa.fortifications) {
    if (fp.status !== 'building') continue;
    const army = pa.armies.find((a) => a.id === fp.armyId);
    if (!army || army.memberIds.length === 0) continue;
    const nearbySoldiers = army.memberIds.filter((mid) => {
      const s = state.subjects.find((sub) => sub.id === mid && sub.alive);
      return Boolean(s && dist2(s.pos, fp.pos) <= 55);
    });
    if (nearbySoldiers.length === 0) {
      // Guide soldiers physically toward fortification site instead of remote building
      for (const mid of army.memberIds.slice(0, 6)) {
        const s = state.subjects.find((sub) => sub.id === mid && sub.alive);
        if (s && !s.targetPos) updateActiveExecutionTarget(s, { ...fp.pos }, fp.id);
      }
      continue;
    }
    fp.laborDone += Math.min(4, nearbySoldiers.length) * 0.8;
    if (fp.laborDone >= fp.laborRequired) {
      fp.status = 'operational';
      pa.telemetry.fortificationsBuilt += 1;
    }
  }
}

// ============================================================================
// 9. MAIN STEP & AUTONOMOUS INTER-SETTLEMENT LOOP
// ============================================================================

function stepDiplomaticProposals(state: WorldState, pa: PoliticsAndArmiesState): void {
  for (const prop of pa.proposals) {
    if (prop.status !== 'in_transit' || pa.processedMessageIds.includes(prop.id)) continue;
    if (state.tick >= prop.expiresTick) {
      prop.status = 'expired';
      // Return escrowed coin if messenger never reached target
      const from = pa.settlements[prop.fromHubId];
      if (from && prop.coinInTransit > 0) {
        from.treasuryCoin = Number((from.treasuryCoin + prop.coinInTransit).toFixed(2));
        prop.coinInTransit = 0;
      }
      pa.processedMessageIds.push(prop.id);
      continue;
    }
    const messenger = prop.messengerNpcId ? state.subjects.find((s) => s.id === prop.messengerNpcId && s.alive) : undefined;
    const toHub = state.hubs.find((h) => h.id === prop.toHubId);
    if (!messenger || !toHub) {
      prop.status = 'lost';
      pa.telemetry.proposalsLostOrIntercepted += 1;
      pa.processedMessageIds.push(prop.id);
      continue;
    }
    updateActiveExecutionTarget(messenger, { ...toHub.pos }, toHub.id);
    const dist = Math.max(20, dist2(state.hubs.find((h) => h.id === prop.fromHubId)?.pos ?? messenger.pos, toHub.pos));
    prop.progress = Math.min(1, prop.progress + 20 / dist);
    if (dist2(messenger.pos, toHub.pos) <= toHub.radius + 14 || prop.progress >= 1) {
      prop.status = 'delivered';
      prop.deliveredTick = state.tick;
      pa.telemetry.proposalsDelivered += 1;
      pa.telemetry.totalDeliveryTicks += state.tick - prop.createdTick;
      const evalRes = evaluateProposalByRzx(state, pa, prop);
      prop.response = evalRes.response;
      prop.responseReason = evalRes.reason;
      prop.status = 'answered';
      pa.processedMessageIds.push(prop.id);
      if (evalRes.response === 'accept' || evalRes.response === 'conditional_accept') {
        pa.telemetry.proposalsAccepted += 1;
        applyAcceptedProposalEffects(state, pa, prop);
      } else {
        pa.telemetry.proposalsRejected += 1;
        const from = pa.settlements[prop.fromHubId];
        if (from && prop.coinInTransit > 0) {
          from.treasuryCoin = Number((from.treasuryCoin + prop.coinInTransit).toFixed(2));
          prop.coinInTransit = 0;
        }
        const rAB = getOrCreateLeaderRelation(state, prop.fromHubId, prop.toHubId);
        rAB.suspicion = clamp01(rAB.suspicion + 0.1);
        rAB.historicalGrudge = clamp01(
          rAB.historicalGrudge +
            (prop.kind === 'mutual_defense' || prop.kind === 'alliance' || prop.kind === 'ultimatum' || prop.kind === 'demand_submission'
              ? 0.14
              : 0.06),
        );
        rAB.reliabilityRating = clamp01(rAB.reliabilityRating - 0.06);
        rAB.stanceTowardRuler = Math.max(-1, rAB.stanceTowardRuler - 0.12);
        if (
          prop.kind === 'mutual_defense' ||
          prop.kind === 'alliance' ||
          prop.kind === 'ultimatum' ||
          prop.kind === 'demand_submission' ||
          prop.kind === 'offer_peace'
        ) {
          recordDivergentPoliticalEvent(state, {
            kind: prop.kind === 'mutual_defense' || prop.kind === 'alliance' ? 'aid_request' : 'refusal',
            hubA: prop.fromHubId,
            hubB: prop.toHubId,
            summary: `Отказ по предложению ${prop.kind}`,
            beliefA: 'violated',
            beliefB: 'preliminary',
            distortionB: 0.35,
          });
        }
        // If an ultimatum or submission demand is rejected by a weaker rival, an aggressive/ambitious ruler may escalate to real war
        if (
          (prop.kind === 'ultimatum' || prop.kind === 'demand_submission') &&
          evalRes.response === 'reject'
        ) {
          const senderPs = pa.settlements[prop.fromHubId];
          const targetPs = pa.settlements[prop.toHubId];
          const edge = getOrCreateRelationEdge(state, pa, prop.fromHubId, prop.toHubId, prop.fromHubId);
          if (senderPs && targetPs && !edge.tags.includes('war')) {
            const senderLeader = senderPs.leaderId
              ? state.subjects.find((s) => s.id === senderPs.leaderId && s.alive)
              : undefined;
            const ratio = senderPs.militaryPower / Math.max(1, targetPs.militaryPower);
            const senderAggro =
              (senderLeader?.rzx?.limbic?.threat ?? 0.3) * 0.35 +
              Math.max(0, -(senderLeader?.rzx?.limbic?.valence ?? 0)) * 0.25 +
              (senderPs.biologySpecies === 'orc' || senderPs.biologySpecies === 'undead' ? 0.25 : 0) +
              ((senderLeader?.aggression ?? 0.3) >= 0.45 ? 0.15 : 0);
            if (ratio >= 1.3 && senderAggro >= 0.36) {
              declareWar(state, prop.fromHubId, prop.toHubId, 'refused_suzerainty');
            }
          }
        }
      }
    }
  }
  if (pa.proposals.length > 80) {
    pa.proposals = pa.proposals.filter((p) => p.status === 'in_transit').concat(pa.proposals.slice(-24));
  }
}

/**
 * Registers physical discovery of a settlement (e.g. via recon expedition or founding)
 * into a settlement's local political memory (`knownHubIds`), enabling diplomacy & trade
 * without any global omniscience.
 */
export function registerDiscoveredHubForSettlement(
  state: WorldState,
  observerHubId: string,
  discoveredHubId: string,
  mutual = false,
): boolean {
  if (observerHubId === discoveredHubId) return false;
  const pa = ensurePoliticsAndArmiesState(state);
  const obs = pa.settlements[observerHubId];
  const disc = pa.settlements[discoveredHubId];
  if (!obs || !disc) return false;
  let changed = false;
  if (!obs.knownHubIds.includes(discoveredHubId)) {
    obs.knownHubIds.push(discoveredHubId);
    obs.perceivedRivalPower[discoveredHubId] = Number(
      (disc.militaryPower * (0.85 + detRand(hashString(observerHubId + discoveredHubId) + state.tick) * 0.3)).toFixed(1),
    );
    changed = true;
  }
  if (mutual && !disc.knownHubIds.includes(observerHubId)) {
    disc.knownHubIds.push(observerHubId);
    disc.perceivedRivalPower[observerHubId] = Number(
      (obs.militaryPower * (0.85 + detRand(hashString(discoveredHubId + observerHubId) + state.tick) * 0.3)).toFixed(1),
    );
    changed = true;
  }
  return changed;
}

function findLeaderFrontierTarget(
  state: WorldState,
  originHub: SettlementHub,
  minRad: number,
  maxRad: number,
  minHubSpacing: number,
  seedOffset: number,
): Vec2 | null {
  const startPhase = hashString(`${originHub.id}:${state.seed}:${seedOffset}`) * 0.023;
  for (let i = 0; i < 36; i++) {
    const angle = startPhase + i * 2.3999632;
    const frac = ((i * 11 + seedOffset) % 36) / 36;
    const r = minRad + frac * (maxRad - minRad);
    const x = originHub.pos.x + Math.cos(angle) * r;
    const z = originHub.pos.z + Math.sin(angle) * r;
    if (Math.hypot(x, z) > 4800) continue;
    const h = terrainHeightAt(x, z);
    if (h < WATER_LEVEL + 1.1 || h > 18) continue;
    if (distanceToRiver(x, z) - riverHalfWidth(x) < 5) continue;
    if (minHubSpacing > 0 && state.hubs.some((hub) => dist2(hub.pos, { x, z }) < minHubSpacing)) continue;
    if (
      state.expeditions.some(
        (e) => (e.status === 'traveling' || e.status === 'building') && dist2(e.targetPos, { x, z }) < 35,
      )
    ) {
      continue;
    }
    return { x: Math.round(x), z: Math.round(z) };
  }
  return null;
}

function stepAutonomousInterSettlementDecisions(
  state: WorldState,
  pa: PoliticsAndArmiesState,
  launchExpCb?: PoliticsExpeditionLauncher,
): void {
  const hubCycle = Math.floor(state.tick / 12);
  let leaderExpLaunchedThisCycle = 0;

  for (const ps of Object.values(pa.settlements)) {
    const hub = state.hubs.find((h) => h.id === ps.hubId);
    if (!hub) continue;
    const residents = state.subjects.filter(
      (s) => s.alive && s.homeHubId === hub.id && !s.expeditionId && !pa.npcToArmyId[s.id],
    );
    const leaderNpc = ps.leaderId
      ? state.subjects.find((s) => s.id === ps.leaderId && s.alive)
      : residents[0];
    const isUndead = ps.biologySpecies === 'undead';

    // 0. Proactive Leader Exploration (Recon) & Territorial Colonization — runs EVEN if knownHubIds < 2!
    if (launchExpCb && leaderNpc && leaderExpLaunchedThisCycle < 2 && residents.length >= 4) {
      const limbic = leaderNpc.rzx?.limbic;
      const pfc = leaderNpc.rzx?.prefrontal;
      const curiosityDrive =
        (limbic?.opportunity ?? 0.45) * 0.42 +
        (pfc?.horizon ?? 0.45) * 0.35 +
        (limbic?.arousal ?? 0.4) * 0.15 +
        (ps.knownHubIds.length < Math.min(state.hubs.length, 4) ? 0.28 : 0);
      const needsRecon =
        ps.knownHubIds.length < Math.min(state.hubs.length, 5) ||
        state.tick - (ps.lastReconTick ?? -999) >= 54;

      if (
        needsRecon &&
        state.tick - (ps.lastReconTick ?? -999) >= 24 &&
        curiosityDrive >= 0.48 &&
        residents.length >= 5 &&
        (isUndead || hub.stores.grain >= 10)
      ) {
        // Aim recon toward unknown map quadrants (bias toward undiscovered hubs direction ONLY if hinted by rumors, otherwise pure radial sweep!)
        const minRecon = ps.biologySpecies === 'elf' ? 140 : 170;
        const maxRecon = ps.biologySpecies === 'elf' ? 320 : ps.biologySpecies === 'undead' ? 520 : 420;
        const reconPos = findLeaderFrontierTarget(state, hub, minRecon, maxRecon, 0, state.tick + hashString(hub.id));
        if (reconPos) {
          const scouts = residents
            .filter((s) => s.id !== leaderNpc.id && s.energy > 0.32 && s.fatigue < 0.72)
            .sort((a, b) => (b.rzx?.limbic?.opportunity ?? 0.4) - (a.rzx?.limbic?.opportunity ?? 0.4))
            .slice(0, 2);
          if (scouts.length >= 1) {
            const launched = launchExpCb(
              state,
              hub.id,
              reconPos,
              `Разведка «${hub.name}»`,
              'recon',
              {
                preferredMemberIds: scouts.map((s) => s.id),
                reason: `Инициатива лидера ${leaderNpc.name}: разведка окрестностей (известно ${ps.knownHubIds.length} посел.)`,
              },
            );
            if (launched) {
              ps.lastReconTick = state.tick;
              leaderExpLaunchedThisCycle += 1;
              recordTrace(
                pa,
                state,
                leaderNpc.id,
                hub.id,
                'diplomacy',
                'leader_dispatch_recon',
                [`известно_хабов=${ps.knownHubIds.length}`, `драйв=${curiosityDrive.toFixed(2)}`],
                ['recon', 'wait'],
                `Лидер «${hub.name}» направил разведку на (${reconPos.x}, ${reconPos.z})`,
              );
            }
          }
        }
      }

      // Leader-led territorial colonization when overcrowded OR high visionary/expansionist RZX drive
      const crowded = residents.length >= 8;
      const expansionDrive =
        (limbic?.opportunity ?? 0.45) * 0.45 +
        (pfc?.horizon ?? 0.45) * 0.4 +
        (crowded ? 0.28 : 0) +
        (ps.biologySpecies === 'orc' || ps.biologySpecies === 'human' ? 0.08 : 0);
      if (
        leaderExpLaunchedThisCycle < 2 &&
        state.tick - (ps.lastExpansionTick ?? -999) >= 36 &&
        residents.length >= 6 &&
        expansionDrive >= 0.62 &&
        (isUndead || (hub.stores.timber >= 12 && hub.stores.grain >= 14))
      ) {
        const minSpacing = ps.biologySpecies === 'elf' ? 120 : 84;
        const maxColonyRad = ps.biologySpecies === 'elf' ? 280 : 380;
        const sitePos = findLeaderFrontierTarget(state, hub, minSpacing + 28, maxColonyRad, minSpacing, state.tick * 3 + hashString(hub.id));
        if (sitePos) {
          // Pick willing volunteers excluding the leader & keeping sedentary core >= 4
          const volunteers = residents
            .filter((s) => s.id !== leaderNpc.id && s.energy > 0.35 && s.fatigue < 0.72)
            .sort(
              (a, b) =>
                (b.rzx?.limbic?.opportunity ?? 0.4) - (b.rzx?.limbic?.threat ?? 0.3) -
                ((a.rzx?.limbic?.opportunity ?? 0.4) - (a.rzx?.limbic?.threat ?? 0.3)),
            )
            .slice(0, Math.min(3, Math.max(2, residents.length - 4)));
          if (volunteers.length >= 2) {
            const launched = launchExpCb(
              state,
              hub.id,
              sitePos,
              `Выселок «${hub.name}» #${state.hubs.length + 1}`,
              'colonization',
              {
                preferredMemberIds: volunteers.map((s) => s.id),
                reason: crowded
                  ? `Лидер ${leaderNpc.name} расширяет территорию из-за тесноты (${residents.length} жит.)`
                  : `Лидер ${leaderNpc.name} инициирует экспансию по RZX-горизонту (${expansionDrive.toFixed(2)})`,
              },
            );
            if (launched) {
              ps.lastExpansionTick = state.tick;
              leaderExpLaunchedThisCycle += 1;
              recordTrace(
                pa,
                state,
                leaderNpc.id,
                hub.id,
                'diplomacy',
                'leader_dispatch_colonization',
                [`жителей=${residents.length}`, `экспансия=${expansionDrive.toFixed(2)}`, `лес=${Math.round(hub.stores.timber)}`],
                ['colonization', 'hold'],
                `Лидер «${hub.name}» направил поселенческую экспедицию на (${sitePos.x}, ${sitePos.z})`,
              );
            }
          }
        }
      }
    }

    if (ps.knownHubIds.length < 2) continue;

    // 1. Autonomous Trade when facing deficit and another known hub has surplus!
    if (state.tick - ps.lastTradeTick >= 36 && ps.treasuryCoin >= 8 && pa.deals.length < 24) {
      const mkt = pa.markets[hub.id];
      if (mkt) {
        const needed = (['grain', 'timber', 'stone'] as TradeCommodity[]).find((c) => mkt.deficit[c] >= 4);
        if (needed) {
          const sellerId = ps.knownHubIds.find((oid) => oid !== hub.id && (pa.markets[oid]?.surplus[needed] ?? 0) >= 6);
          if (sellerId) {
            ps.lastTradeTick = state.tick;
            createTradeDeal(state, hub.id, sellerId, needed, 5, 0);
          }
        }
      }
    }

    // 2. Autonomous Multi-Strategy Leader Diplomacy & Expansion (staggered 20-tick cooldown, driven by RZX + relations + power!)
    const staggerPhase = hashString(hub.id) % 10;
    const dipCooldown = ps.lastDiplomacyTick === 0 ? staggerPhase : 20;
    if (state.tick - ps.lastDiplomacyTick >= dipCooldown && pa.proposals.filter((p) => p.status === 'in_transit').length < 18) {
      const candidates = ps.knownHubIds.filter((oid) => oid !== hub.id && state.hubs.some((h) => h.id === oid));
      if (candidates.length === 0) continue;
      // Alternate between deepening existing diplomatic contacts (so ties actually progress to alliances/ultimatums/wars!) and contacting new neighbors
      const contacted = candidates.filter((oid) => {
        const e = pa.relations[pairKey(hub.id, oid)];
        return Boolean(e && (e.tags.includes('diplomatic_contact') || e.tags.includes('war')));
      });
      const uncontacted = candidates.filter((oid) => !contacted.includes(oid));
      const pool =
        contacted.length > 0 && ((hubCycle + hashString(hub.id)) % 3 !== 0 || uncontacted.length === 0)
          ? contacted
          : uncontacted.length > 0
            ? uncontacted
            : candidates;
      const targetId = pool[(hubCycle + hashString(hub.id)) % pool.length];
      const targetPs = pa.settlements[targetId];
      const targetHub = state.hubs.find((h) => h.id === targetId);
      if (!targetPs || !targetHub) continue;
      ps.lastDiplomacyTick = state.tick;

      const edge = getOrCreateRelationEdge(state, pa, hub.id, targetId, hub.id);
      const lRel = getOrCreateLeaderRelation(state, hub.id, targetId);
      const powerRatio = ps.militaryPower / Math.max(1, targetPs.militaryPower);
      const atWar = edge.tags.includes('war');

      // Leader RZX disposition axes (distinct personalities — NEVER uniform aggression!)
      const lLimbic = leaderNpc?.rzx?.limbic;
      const lPfc = leaderNpc?.rzx?.prefrontal;
      const lTokens = leaderNpc?.rzx?.tokens;
      const leaderEmpathy =
        (lTokens?.['προλεκτικη-κοινοτητα-υφης']?.activation ?? 0.4) * 0.45 +
        Math.max(0, (lLimbic?.valence ?? 0.1) + 0.3) * 0.35 +
        (ps.biologySpecies === 'elf' || ps.biologySpecies === 'human' ? 0.12 : 0);
      const leaderAggression =
        (lLimbic?.threat ?? 0.3) * 0.32 +
        Math.max(0, -(lLimbic?.valence ?? 0)) * 0.25 +
        (1 - lRel.culturalAffinity) * 0.22 +
        (ps.biologySpecies === 'orc' ? 0.24 : ps.biologySpecies === 'undead' ? 0.2 : 0);
      const leaderAmbition =
        (lLimbic?.opportunity ?? 0.45) * 0.45 +
        (lPfc?.horizon ?? 0.45) * 0.4 +
        (powerRatio >= 1.2 ? 0.15 : 0);

      // Check genuine leader political crisis first (emergent, zero forced timers!)
      if (!atWar && (lRel.historicalGrudge >= 0.42 || lRel.suspicion >= 0.52 || (1 - lRel.culturalAffinity) >= 0.32)) {
        const crisis = evaluateLeaderPoliticalCrisis(state, hub.id, targetId);
        if (crisis.outcome === 'declare_war') {
          const warReason: WarReasonKind =
            (1 - lRel.culturalAffinity) >= 0.38
              ? 'cultural_conflict'
              : lRel.historicalGrudge >= 0.58
                ? 'revenge_war'
                : 'oath_breach';
          declareWar(state, hub.id, targetId, warReason);
          continue;
        }
        if (crisis.outcome === 'clarify') {
          dispatchPoliticalMessage(state, {
            kind: 'clarification_request',
            fromHubId: hub.id,
            toHubId: targetId,
            summary: `Дипломатический запрос разъяснения от «${hub.name}»`,
          });
          recordConflictOrigin(state, {
            categories: ['political', 'info_desync', dist2(hub.pos, targetHub.pos) < 85 ? 'neighbor_settlement' : 'distant_settlement'],
            hubA: hub.id,
            hubB: targetId,
            actorIds: [ps.leaderId, targetPs.leaderId].filter(Boolean) as string[],
            immediateReason: crisis.reason,
            politicalMotives: ['clarify_dispute'],
            resolution: 'deescalated',
          });
          continue;
        }
      }

      if (ps.immediateSuzerainId && ps.autonomyScore < 0.45 && ps.warExhaustion < 0.35) {
        const auth = computeSettlementAuthoritySnapshot(state, hub.id);
        const perceivedRatio = (ps.perceivedRivalPower[ps.immediateSuzerainId] ?? (pa.settlements[ps.immediateSuzerainId]?.militaryPower ?? 6)) / Math.max(1, ps.militaryPower);
        if (leaderNpc) {
          const fc = evaluateLeaderPoliticalOptions(
            state,
            leaderNpc,
            hub.id,
            perceivedRatio,
            ['stay_subordinate', 'secede', 'negotiate', 'seek_patron'],
            {
              localSupport: auth.localSupportAvg,
              guardReadiness: auth.enforcementReadiness,
              legitimacy: auth.localLegitimacyAvg,
              resentment: auth.localResentmentAvg,
              trustInSuzerain: lRel.trust,
              fearOfSuzerain: lRel.fear,
            },
          );
          if (fc.best.option === 'secede') {
            ps.secessionIntent = clamp01(ps.secessionIntent + 0.35);
            if (ps.secessionIntent >= 0.75) {
              secedeFromSuzerainWithComms(state, hub.id, `RZX-прогноз: ${fc.best.basisRu}`);
              continue;
            }
          } else if (fc.best.option === 'negotiate') {
            sendDiplomaticProposal(state, hub.id, ps.immediateSuzerainId, 'request_release');
            continue;
          }
        } else {
          ps.secessionIntent = clamp01(ps.secessionIntent + 0.25);
          if (ps.secessionIntent >= 0.75) {
            sendDiplomaticProposal(state, hub.id, ps.immediateSuzerainId, 'declare_secession');
            continue;
          }
        }
      }

      if (atWar) {
        if (ps.warExhaustion >= 0.42 || lRel.trust >= 0.48) {
          sendDiplomaticProposal(state, hub.id, targetId, ps.warExhaustion >= 0.6 ? 'offer_peace' : 'offer_truce');
        } else {
          // Active military operations by warring leaders: direct army assault or dispatch military expedition!
          const ownArmy = pa.armies.find((a) => a.ownerHubId === hub.id && a.memberIds.length >= 2);
          if (ownArmy && ownArmy.task !== 'assault' && ownArmy.task !== 'siege') {
            sendArmyOrder(
              state,
              ownArmy.id,
              'assault',
              targetHub.pos,
              targetId,
              `Штурм враждебного поселения «${targetHub.name}» по приказу лидера «${hub.name}»`,
            );
          } else if (launchExpCb && leaderExpLaunchedThisCycle < 2 && residents.length >= 5) {
            const fighters = residents
              .filter((s) => s.id !== leaderNpc?.id && s.energy > 0.3)
              .sort((a, b) => (b.silhouette === 'guard' ? 1 : 0) - (a.silhouette === 'guard' ? 1 : 0))
              .slice(0, 3);
            if (fighters.length >= 2) {
              const milExp = launchExpCb(
                state,
                hub.id,
                targetHub.pos,
                `Поход на «${targetHub.name}»`,
                'military',
                {
                  preferredMemberIds: fighters.map((s) => s.id),
                  targetHubId: targetId,
                  reason: `Военная кампания «${hub.name}» против «${targetHub.name}»`,
                },
              );
              if (milExp) leaderExpLaunchedThisCycle += 1;
            }
          }
        }
      } else if (!edge.tags.includes('diplomatic_contact')) {
        sendDiplomaticProposal(state, hub.id, targetId, 'contact');
      } else if (
        // Strong ambitious or aggressive leader exerts political pressure (ultimatum / submission demand) on weaker non-allied hub
        !edge.tags.includes('military_alliance') &&
        !edge.tags.includes('confederation') &&
        !edge.tags.includes('vassalage') &&
        !edge.tags.includes('suzerainty') &&
        targetPs.immediateSuzerainId !== hub.id &&
        powerRatio >= 1.2 &&
        (lRel.trust < 0.6 || ps.biologySpecies === 'orc' || ps.biologySpecies === 'undead') &&
        (leaderAggression >= 0.34 || (leaderAmbition >= 0.56 && (lRel.influenceRivalry >= 0.28 || targetPs.factionId !== ps.factionId)))
      ) {
        const pressureKind: DiplomaticProposalKind =
          powerRatio >= 1.4 || lRel.historicalGrudge >= 0.25 ? 'demand_submission' : 'ultimatum';
        sendDiplomaticProposal(state, hub.id, targetId, pressureKind);
      } else if (
        // Vulnerable / threatened weaker hub may voluntarily seek protection or vassalage from a stronger trusted neighbor
        !ps.immediateSuzerainId &&
        powerRatio <= 0.72 &&
        lRel.trust >= 0.48 &&
        (leaderAggression < 0.42 && ((lLimbic?.threat ?? 0.3) >= 0.42 || ps.securityScore < 0.48))
      ) {
        sendDiplomaticProposal(state, hub.id, targetId, 'request_protection');
      } else if (!edge.tags.includes('trade_agreement') && lRel.suspicion < 0.58 && ps.biologySpecies !== 'undead') {
        sendDiplomaticProposal(state, hub.id, targetId, 'trade_agreement');
      } else if (
        edge.tags.includes('trade_agreement') &&
        !edge.tags.includes('mutual_defense') &&
        !edge.tags.includes('military_alliance') &&
        lRel.trust >= 0.46 &&
        (lRel.respect >= 0.44 || leaderEmpathy >= 0.46)
      ) {
        sendDiplomaticProposal(state, hub.id, targetId, 'mutual_defense');
      } else if (
        edge.tags.includes('mutual_defense') &&
        !edge.tags.includes('military_alliance') &&
        lRel.trust >= 0.52
      ) {
        sendDiplomaticProposal(state, hub.id, targetId, 'alliance');
      } else if (
        edge.tags.includes('military_alliance') &&
        !edge.tags.includes('confederation') &&
        lRel.trust >= 0.62 &&
        leaderEmpathy >= 0.48
      ) {
        sendDiplomaticProposal(state, hub.id, targetId, 'confederation');
      } else if (
        lRel.influenceRivalry >= 0.42 &&
        lRel.legitimacyRecognition < 0.48 &&
        powerRatio >= 1.15
      ) {
        sendDiplomaticProposal(state, hub.id, targetId, 'ultimatum');
      } else if (
        lRel.historicalGrudge >= 0.3 &&
        lRel.trust < 0.42 &&
        powerRatio >= 1.2
      ) {
        sendDiplomaticProposal(state, hub.id, targetId, 'demand_submission');
      }
    }
  }
}

/**
 * Causal, non-timer autonomous army mobilization.
 * Calls formFractionalArmy ONLY when real war or sustained threat exists,
 * a living leader perceives high threat/mobilization readiness in RZX,
 * loyal citizens remain available without emptying the settlement, and stores allow provisioning.
 */
export function maybeAutonomousMilitaryMobilization(
  state: WorldState,
  pa: PoliticsAndArmiesState,
): ArmyEntity | null {
  if (pa.armies.length >= 12) return null;
  for (const ps of Object.values(pa.settlements)) {
    const hub = state.hubs.find((h) => h.id === ps.hubId);
    if (!hub) continue;
    const alreadyHasArmy = pa.armies.some((a) => a.ownerHubId === hub.id && a.memberIds.length > 0);
    if (alreadyHasArmy) continue;

    // 1. Check real war or high threat — NEVER spawn on a timer in peace!
    const fac = state.factions.find((f) => f.id === hub.factionId);
    const hasWarEdge = Object.values(pa.relations).some(
      (e) => (e.hubA === hub.id || e.hubB === hub.id) && e.tags.includes('war'),
    );
    const facAtWar = fac ? Object.values(fac.diplomacy ?? {}).some((st) => st === 'war') : false;
    const recentHostileSkirmish = state.skirmishes.some(
      (k) => k.endsTick > state.tick && dist2(k.location, hub.pos) <= 90,
    );
    if (!hasWarEdge && !facAtWar && !recentHostileSkirmish) continue;

    // 2. Check leader RZX intent/threat readiness
    const leader = ps.leaderId
      ? state.subjects.find((s) => s.id === ps.leaderId && s.alive)
      : state.subjects.find((s) => s.alive && s.homeHubId === hub.id);
    if (!leader) continue;
    const pfcEnabled = state.ablation?.rzxPfcEnabled !== false;
    const mobilizationDrive =
      leader.rzx.limbic.threat * 0.55 +
      (hasWarEdge || facAtWar ? 0.45 : 0.2) +
      (pfcEnabled ? leader.rzx.prefrontal.horizon * 0.2 : 0);
    if (mobilizationDrive < 0.44) continue;

    // 3. Check loyal living population & minimum stores (undead exempt from grain)
    const isUndead = (hub.foundingSpecies ?? 'human') === 'undead';
    if (!isUndead && hub.stores.grain < 14) continue;
    const avail = state.subjects.filter(
      (s) => s.alive && s.homeHubId === hub.id && !pa.npcToArmyId[s.id] && (s.loyalty ?? 0.65) >= 0.35,
    );
    if (avail.length < 4) continue;

    const res = formFractionalArmy(
      state,
      hub.id,
      `Ополчение «${hub.name}»`,
      [hub.id],
      0.35,
    );
    if (res.ok && res.army) return res.army;
  }
  return null;
}

export function stepPoliticsAndArmies(
  state: WorldState,
  _dt: number,
  launchExpCb?: PoliticsExpeditionLauncher,
): void {
  if (state.ablation?.politicsAndArmiesEnabled === false) return;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const pa = ensurePoliticsAndArmiesState(state);
  if (state.tick - pa.lastUpdateTick < 6) return;
  pa.lastUpdateTick = state.tick;

  updateAllLocalMarkets(state, pa);
  stepDiplomaticProposals(state, pa);
  stepTradeDeals(state, pa);
  stepRoadProjects(state, pa);
  stepArmiesAndOrders(state, pa);
  stepMilitaryInterventions(state, pa);
  if (state.tick % 12 === 0) {
    stepAutonomousInterSettlementDecisions(state, pa, launchExpCb);
    maybeAutonomousMilitaryMobilization(state, pa);
  }
  pa.telemetry.lastStepMs = Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0).toFixed(3));
}

const POLITICS_PROPOSAL_MAP: Record<string, DiplomaticProposalKind> = {
  dip_contact: 'contact',
  dip_friendship: 'friendship',
  dip_neutrality: 'neutrality',
  dip_non_aggression: 'non_aggression',
  dip_trade_pact: 'trade_agreement',
  dip_mil_coop: 'military_coop',
  dip_mutual_defense: 'mutual_defense',
  dip_alliance: 'alliance',
  dip_confederation: 'confederation',
  vas_offer_submit: 'offer_vassalage',
  vas_request_protect: 'request_protection',
  vas_demand_submit: 'demand_submission',
  vas_demand_suzerain: 'demand_submission',
  vas_swear_loyalty: 'swear_loyalty',
  vas_confirm_loyalty: 'swear_loyalty',
  vas_renounce_loyalty: 'renounce_loyalty',
  vas_demand_tribute: 'demand_tribute',
  vas_demand_aid: 'demand_military_aid',
  vas_request_release: 'request_release',
  vas_declare_secession: 'declare_secession',
  vas_recognize_indep: 'recognize_independence',
  cnf_break_alliance: 'break_alliance',
  cnf_break_trade: 'break_trade',
  cnf_ultimatum: 'ultimatum',
  cnf_demand_comp: 'demand_compensation',
  cnf_claim_territory: 'claim_territory',
  cnf_declare_war: 'declare_war',
  cnf_offer_truce: 'offer_truce',
  cnf_offer_peace: 'offer_peace',
  cnf_exchange_prisoners: 'exchange_prisoners',
  cnf_demand_surrender: 'ultimatum',
};

/**
 * Execute ANY of the 69 Politics, Diplomacy, Vassalage, Trade, Tariff,
 * Infrastructure & Army NPC Action Cards through REAL politicsAndArmies mechanics!
 */
export function executePoliticsAndArmiesCard(
  state: WorldState,
  card: NpcActionCardDefinition,
  actor: Subject,
  hub: SettlementHub,
  partner?: Subject,
): { outcome: 'completed' | 'partial' | 'blocked'; summary: string; targetId?: string } {
  const pa = ensurePoliticsAndArmiesState(state);
  const id = card.id;
  const ps = pa.settlements[hub.id];
  if (!ps) return { outcome: 'blocked', summary: `Узел «${hub.name}» не имеет политического статуса` };

  const knownOthers = ps.knownHubIds.filter((oid) => oid !== hub.id && Boolean(pa.settlements[oid]));
  const otherHub =
    (knownOthers.length > 0
      ? state.hubs.find((h) => h.id === knownOthers[hashString(`${actor.id}:${id}:${state.tick}`) % knownOthers.length])
      : state.hubs.find((h) => h.id !== hub.id && h.lifecycleStatus !== 'ruins')) ?? undefined;

  // 1. Direct diplomatic / vassal / conflict proposals
  const propKind = POLITICS_PROPOSAL_MAP[id];
  if (propKind) {
    const targetHubId =
      (id === 'vas_declare_secession' || id === 'vas_request_release' || id === 'vas_swear_loyalty' || id === 'vas_confirm_loyalty' || id === 'vas_renounce_loyalty')
        ? ps.immediateSuzerainId ?? otherHub?.id
        : otherHub?.id;
    if (!targetHubId) return { outcome: 'blocked', summary: `Нет известного целевого поселения для «${card.name}»` };
    if (id === 'vas_declare_secession' && ps.immediateSuzerainId) {
      const sRes = secedeFromSuzerainWithComms(state, hub.id, `Карточка «${card.name}» (${actor.name})`);
      return {
        outcome: sRes.ok ? 'completed' : 'blocked',
        summary: sRes.ok ? `Объявлен выход из-под сюзерена ${sRes.previousSuzerainId ?? targetHubId}` : 'Не удалось объявить отделение',
        targetId: targetHubId,
      };
    }
    const res = sendDiplomaticProposal(state, hub.id, targetHubId, propKind, {
      coinOffered: id === 'vas_demand_tribute' ? 12 : undefined,
      durationTicks: 180,
    });
    return {
      outcome: res.ok ? 'completed' : 'blocked',
      summary: res.ok ? `Отправлен дипломатический гонец: «${card.name}» → ${targetHubId}` : res.reason,
      targetId: targetHubId,
    };
  }

  // 2. Oath accept/reject/reject_indep
  if (id === 'vas_accept_oath' || id === 'vas_reject_oath' || id === 'vas_reject_indep') {
    const pending = pa.proposals.find((p) => p.toHubId === hub.id && p.status === 'delivered');
    if (pending) {
      pending.status = 'answered';
      return { outcome: 'completed', summary: `Решение по дипломатическому предложению: «${card.name}»`, targetId: pending.fromHubId };
    }
    if (id === 'vas_reject_indep' && ps.vassalHubIds.length > 0) {
      const vId = ps.vassalHubIds[0];
      const res = sendDiplomaticProposal(state, hub.id, vId, 'ultimatum', { durationTicks: 120 });
      return { outcome: res.ok ? 'completed' : 'partial', summary: res.reason, targetId: vId };
    }
    return { outcome: 'blocked', summary: 'Нет активного обращения для ответа на клятву' };
  }

  // 3. Inter-settlement coordination (crd_*)
  if (id.startsWith('crd_')) {
    if (!otherHub) return { outcome: 'blocked', summary: 'Нет союзного/соседнего поселения для координации' };
    if (id === 'crd_joint_road' || id === 'crd_shared_route') {
      const r = proposeInterSettlementRoad(state, hub.id, otherHub.id, 'trade_road');
      return { outcome: r.ok ? 'completed' : 'partial', summary: r.reason, targetId: otherHub.id };
    }
    if (id === 'crd_request_food' || id === 'crd_offer_resources') {
      const buyer = id === 'crd_request_food' ? hub.id : otherHub.id;
      const seller = id === 'crd_request_food' ? otherHub.id : hub.id;
      const d = createTradeDeal(state, buyer, seller, 'grain', 4, 0);
      return { outcome: d.ok ? 'completed' : 'blocked', summary: d.reason, targetId: otherHub.id };
    }
    const prop = sendDiplomaticProposal(
      state,
      hub.id,
      otherHub.id,
      id === 'crd_army_passage' || id === 'crd_joint_fort' ? 'military_coop' : 'trade_agreement',
      { durationTicks: 180 },
    );
    return { outcome: prop.ok ? 'completed' : 'partial', summary: prop.reason, targetId: otherHub.id };
  }

  // 4. Trade deals & caravans (trd_*)
  if (id.startsWith('trd_')) {
    if (!otherHub) return { outcome: 'blocked', summary: 'Нет торгового партнёра среди известных поселений' };
    const commodity: TradeCommodity =
      hub.stores.grain < 24 ? 'grain' : hub.stores.timber < 18 ? 'timber' : hub.stores.stone < 14 ? 'stone' : 'tools';
    const escort = id === 'trd_hire_escort' ? 2 : 0;
    const d = createTradeDeal(state, hub.id, otherHub.id, commodity, id === 'trd_long_contract' ? 6 : 3, escort);
    if (d.ok) return { outcome: 'completed', summary: `Торговая сделка «${card.name}» (${commodity}) с «${otherHub.name}»`, targetId: otherHub.id };
    // Fallback: offer surplus if we couldn't buy
    const sell = createTradeDeal(state, otherHub.id, hub.id, 'grain', 3, escort);
    return { outcome: sell.ok ? 'completed' : 'blocked', summary: sell.ok ? `Отправлен экспортный караван в «${otherHub.name}»` : d.reason, targetId: otherHub.id };
  }

  // 5. Tariffs & market policy (tar_*)
  if (id.startsWith('tar_')) {
    const pol = ps.tariffs;
    if (id === 'tar_lower_internal') pol.internalRate = Math.max(0, Number((pol.internalRate - 0.04).toFixed(2)));
    else if (id === 'tar_abolish_internal') pol.internalRate = 0;
    else if (id === 'tar_raise_internal') pol.internalRate = Math.min(0.4, Number((pol.internalRate + 0.05).toFixed(2)));
    else if (id === 'tar_lower_foreign') pol.foreignRate = Math.max(0, Number((pol.foreignRate - 0.05).toFixed(2)));
    else if (id === 'tar_raise_foreign') pol.foreignRate = Math.min(0.6, Number((pol.foreignRate + 0.06).toFixed(2)));
    else if (id === 'tar_blockade' && otherHub) {
      if (!pol.blockadedHubIds.includes(otherHub.id)) pol.blockadedHubIds.push(otherHub.id);
    } else if (id === 'tar_free_transit' && otherHub) {
      pol.blockadedHubIds = pol.blockadedHubIds.filter((eid: string) => eid !== otherHub.id);
      pol.transitFree = true;
    } else if (id === 'tar_toggle_market') {
      pol.marketOpen = !pol.marketOpen;
    }
    updateAllLocalMarkets(state, pa);
    return { outcome: 'completed', summary: `Обновлена торговая политика «${hub.name}»: ${card.name}`, targetId: hub.id };
  }

  // 6. Road & border infrastructure (inf_*)
  if (id.startsWith('inf_')) {
    if (id === 'inf_repair_road' || id === 'inf_fort_road' || id === 'inf_block_road') {
      const road = state.roads.find((r) => r.fromHubId === hub.id || r.toHubId === hub.id);
      if (!road) return { outcome: 'blocked', summary: 'У поселения нет подключённых дорог' };
      if (id === 'inf_block_road') {
        road.blocked = true;
        return { outcome: 'completed', summary: `Дорога ${road.id} перекрыта по распоряжению ${actor.name}`, targetId: road.id };
      }
      if (hub.stores.timber < 2) return { outcome: 'blocked', summary: 'Недостаточно дерева для ремонта/укрепления дороги' };
      hub.stores.timber -= 2;
      road.wear = Math.max(0, road.wear - 0.25);
      road.blocked = false;
      return { outcome: 'completed', summary: `Дорога ${road.id} обслужена (${card.name})`, targetId: road.id };
    }
    if (!otherHub) return { outcome: 'blocked', summary: 'Нет целевого узла для прокладки дороги' };
    const r = proposeInterSettlementRoad(state, hub.id, otherHub.id, id === 'inf_build_outpost' ? 'military_road' : 'trade_road');
    return { outcome: r.ok ? 'completed' : 'blocked', summary: r.reason, targetId: otherHub.id };
  }

  // 7. Fractional armies (arm_*)
  if (id.startsWith('arm_')) {
    const ownArmy = pa.armies.find((a) => a.ownerHubId === hub.id && a.memberIds.length > 0);
    if (id === 'arm_form') {
      const f = formFractionalArmy(state, hub.id, `Отряд «${hub.name}»`, [hub.id], 0.35);
      return { outcome: f.ok ? 'completed' : 'blocked', summary: f.reason, targetId: f.army?.id };
    }
    if (!ownArmy) return { outcome: 'blocked', summary: 'Нет сформированной армии для отдачи приказа' };
    if (id === 'arm_split') {
      const sp = splitArmyUnit(state, ownArmy.id, `Авангард ${actor.name}`);
      return { outcome: sp.ok ? 'completed' : 'blocked', summary: sp.ok ? 'Армия разделена на подразделения' : 'Слишком мало бойцов для разделения', targetId: ownArmy.id };
    }
    if (id === 'arm_build_fort') {
      const ft = startArmyFortification(state, ownArmy.id, 'outpost', { x: ownArmy.pos.x + 12, z: ownArmy.pos.z - 10 });
      return { outcome: ft.ok ? 'completed' : 'blocked', summary: ft.reason, targetId: ownArmy.id };
    }
    if (id === 'arm_merge') {
      const second = pa.armies.find((a) => a.ownerHubId === hub.id && a.id !== ownArmy.id && a.memberIds.length > 0);
      if (!second) return { outcome: 'blocked', summary: 'Нет второго отряда для объединения' };
      ownArmy.memberIds = Array.from(new Set([...ownArmy.memberIds, ...second.memberIds]));
      second.memberIds = [];
      return { outcome: 'completed', summary: `Отряды объединены под командованием «${ownArmy.name}»`, targetId: ownArmy.id };
    }
    const task: ArmyTaskKind =
      id === 'arm_escort'
        ? 'escort_caravan'
        : id === 'arm_intercept'
          ? 'intercept'
          : id === 'arm_march'
            ? 'march'
            : 'patrol_border';
    const targetPos = otherHub ? { x: (hub.pos.x + otherHub.pos.x) * 0.5, z: (hub.pos.z + otherHub.pos.z) * 0.5 } : { x: hub.pos.x + 42, z: hub.pos.z - 30 };
    const ord = sendArmyOrder(state, ownArmy.id, task, targetPos, otherHub?.id, `${actor.name}: ${card.name}`);
    return { outcome: ord.ok ? 'completed' : 'blocked', summary: ord.ok ? `Отдан приказ армии (${task})` : 'Не удалось передать приказ', targetId: ownArmy.id };
  }

  void partner;
  return { outcome: 'blocked', summary: `Неизвестная политическая карточка: ${id}` };
}

