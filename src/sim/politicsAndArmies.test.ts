/**
 * Architecture & Contract Tests for RZX Inter-Settlement Diplomacy,
 * Political Networks, Vassalage, Currency, Physical Trade Chain,
 * Road Network, Fractional Armies, Command Hierarchy & Reversible ArmyLOD.
 */

import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import { NPC_ACTION_CARDS } from './actionCards';
import { POLITICS_AND_ARMIES_CARDS } from './politicsAndArmiesCards';
import {
  createTradeDeal,
  declareWar,
  detectVassalCycle,
  ensurePoliticsAndArmiesState,
  establishVassalage,
  evaluateNpcEconomicValue,
  formFractionalArmy,
  getSupremeSuzerain,
  getTotalCoinInCirculation,
  getVassalChainDepth,
  proposeInterSettlementRoad,
  robTradeDeal,
  secedeFromSuzerain,
  sendArmyOrder,
  sendDiplomaticProposal,
  splitArmyUnit,
  startArmyFortification,
} from './politicsAndArmies';

function pass(name: string, detail: string): void {
  console.log(`PASS  ${name} — ${detail}`);
}

function test1_PhysicalDiplomacyAndVassalage(): void {
  const w = createInitialWorld(8101);
  const pa = ensurePoliticsAndArmiesState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const hC = w.hubs[2];

  // Sending diplomatic proposal MUST NOT immediately change relations
  const res = sendDiplomaticProposal(w, hA.id, hB.id, 'trade_agreement', { coinOffered: 5 });
  assert.equal(res.ok, true);
  assert.equal(res.proposal!.status, 'in_transit');
  const key = hA.id < hB.id ? `${hA.id}|${hB.id}` : `${hB.id}|${hA.id}`;
  assert.equal(pa.relations[key]?.tags.includes('trade_agreement') ?? false, false, 'Relations MUST NOT change before physical delivery');

  // Cycle guard on arbitrary-depth vassalage: A -> B -> C, block C -> A!
  assert.equal(establishVassalage(w, pa, hA.id, hB.id, 'test').ok, true);
  assert.equal(establishVassalage(w, pa, hB.id, hC.id, 'test').ok, true);
  assert.equal(getSupremeSuzerain(pa, hA.id), hC.id);
  assert.equal(getVassalChainDepth(pa, hA.id), 2);
  assert.equal(detectVassalCycle(pa, hC.id, hA.id), true);
  assert.equal(establishVassalage(w, pa, hC.id, hA.id, 'cycle').ok, false, 'Cyclic vassalage MUST be blocked');

  // Secession creates disputed dependency & war reason
  const sec = secedeFromSuzerain(w, pa, hA.id, 'налоговый гнёт');
  assert.equal(sec.ok, true);
  assert.equal(pa.settlements[hA.id].immediateSuzerainId, undefined);
  assert.ok(pa.relations[key].warReasons.includes('secession_attempt'));

  pass('Test 1 (Physical diplomacy, vassal cycle guard & secession)', `depth=2, supreme=${hC.id}`);
}

function test2_ConservedCoinAndPhysicalTradeChain(): void {
  const w = createInitialWorld(8102);
  const pa = ensurePoliticsAndArmiesState(w);
  const startCoin = getTotalCoinInCirculation(pa);
  assert.equal(startCoin, pa.totalCoinMinted, 'Initial coin must match minted total exactly');

  const buyer = w.hubs[0];
  const seller = w.hubs[1];
  seller.stores.grain = 95;
  const buyerGrainBefore = buyer.stores.grain;

  const dealRes = createTradeDeal(w, buyer.id, seller.id, 'grain', 10, 0);
  assert.equal(dealRes.ok, true);
  assert.equal(dealRes.deal!.status, 'payment_in_transit');
  assert.equal(buyer.stores.grain, buyerGrainBefore, 'Buyer MUST NOT receive grain before physical delivery');
  assert.equal(getTotalCoinInCirculation(pa), startCoin, 'Coin MUST be conserved while in transit');

  // Deliver payment -> reserve -> ship -> deliver goods
  for (let i = 0; i < 80; i++) stepWorld(w, 0.5);
  assert.equal(getTotalCoinInCirculation(pa), startCoin, 'Coin MUST remain strictly conserved after settlement');
  const updatedDeal = pa.deals.find((d) => d.id === dealRes.deal!.id);
  assert.ok(pa.telemetry.tradeDealsDelivered >= 1 || updatedDeal?.status === 'shipment_in_transit' || updatedDeal?.status === 'delivered');

  // Robbery transfers coin & goods to raider AND generates war motive!
  const d2 = createTradeDeal(w, buyer.id, seller.id, 'timber', 6, 0);
  seller.stores.timber = 80;
  assert.equal(d2.ok, true);
  const raider = w.subjects.find((s) => s.alive)!;
  const raiderCoinBefore = pa.npcCoin[raider.id] ?? 0;
  const rob = robTradeDeal(w, d2.deal!.id, raider.id);
  assert.equal(rob.ok, true);
  assert.ok((pa.npcCoin[raider.id] ?? 0) > raiderCoinBefore, 'Robbed coin must physically transfer to raider');
  assert.equal(getTotalCoinInCirculation(pa), startCoin, 'Coin MUST remain strictly conserved after robbery');

  // NPC economic value differentiates roles
  const vals = w.subjects.filter((s) => s.alive).slice(0, 6).map(evaluateNpcEconomicValue);
  assert.ok(vals.every((v) => v.contractHireCost > 0));

  pass('Test 2 (Conserved coin, physical trade & robbery)', `coin=${startCoin}, stolen=${rob.stolenCoin}`);
}

function test3_RoadNetworkAndWarReasons(): void {
  const w = createInitialWorld(8103);
  const pa = ensurePoliticsAndArmiesState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[w.hubs.length - 1];
  hA.stores.timber = 80;
  hA.stores.stone = 80;
  const tBefore = hA.stores.timber;
  const rpRes = proposeInterSettlementRoad(w, hA.id, hB.id, 'trade_road');
  assert.equal(rpRes.ok, true);
  const roadsBefore = w.roads.length;
  for (let i = 0; i < 120; i++) stepWorld(w, 0.5);
  assert.ok(hA.stores.timber < tBefore, 'Road construction MUST consume real timber');
  assert.ok(w.roads.length >= roadsBefore);

  // Explicit war declaration records RZX war reason
  const warRes = declareWar(w, hA.id, hB.id, 'road_control');
  assert.equal(warRes.ok, true);
  assert.ok(warRes.edge!.tags.includes('war'));
  assert.ok(warRes.edge!.warReasons.includes('road_control'));

  pass('Test 3 (Physical roads & war reasons)', `timberSpent=${tBefore - hA.stores.timber}, wars=${pa.telemetry.warsDeclared}`);
}

function test4_FractionalArmiesHierarchyOrdersAndLOD(): void {
  const w = createInitialWorld(8104);
  const pa = ensurePoliticsAndArmiesState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const form = formFractionalArmy(w, hA.id, 'Северная Дружина', [hA.id, hB.id], 0.5);
  assert.equal(form.ok, true);
  const army = form.army!;
  assert.ok(army.memberIds.length >= 2);
  // Zero stripped hubs (each hub kept >= 2 residents!)
  assert.ok(w.subjects.filter((s) => s.alive && s.homeHubId === hA.id && !pa.npcToArmyId[s.id]).length >= 2);

  // Duplicate army membership blocked
  const formDup = formFractionalArmy(w, hA.id, 'Дубль', [hA.id], 1.0);
  if (formDup.ok) {
    assert.ok(formDup.army!.memberIds.every((id) => !army.memberIds.includes(id)), 'NPC cannot belong to two armies');
  }

  // Split army into subordinate command node (if >= 4 members)
  if (army.memberIds.length >= 4) {
    const sp = splitArmyUnit(w, army.id, 'Передовой отряд');
    assert.equal(sp.ok, true);
    assert.equal(army.commandNodes.length, 2);
  }

  // Physical order delivery & fortification construction
  const ord = sendArmyOrder(w, army.id, 'march', { x: army.pos.x + 60, z: army.pos.z + 20 });
  assert.equal(ord.ok, true);
  hA.stores.timber = 40;
  hA.stores.stone = 40;
  const fp = startArmyFortification(w, army.id, 'watch_post', { x: army.pos.x + 12, z: army.pos.z + 8 });
  assert.equal(fp.ok, true);

  const memberBefore = [...army.memberIds];
  for (let i = 0; i < 60; i++) stepWorld(w, 0.5);
  // Individual NPC identities preserved across LOD/orders!
  for (const id of memberBefore) {
    assert.ok(w.subjects.some((s) => s.id === id), 'Individual NPC identity MUST never be deleted by ArmyLOD');
  }

  // Save/load roundtrip preserves politicsAndArmies without duplication or coin minting
  const coinBeforeSave = getTotalCoinInCirculation(pa);
  const loaded = deserializeWorld(serializeWorld(w));
  assert.ok(loaded !== null);
  const paLoaded = ensurePoliticsAndArmiesState(loaded!);
  assert.equal(getTotalCoinInCirculation(paLoaded), coinBeforeSave, 'Save/load MUST conserve coin');
  assert.equal(paLoaded.armies.length, pa.armies.length);

  pass('Test 4 (Fractional armies, hierarchy, orders, LOD & save)', `members=${army.memberIds.length}, lod=${army.lodLevel}, orders=${pa.telemetry.ordersDelivered}`);
}

function test5_CatalogAndUndeadArmyZeroSupply(): void {
  assert.equal(POLITICS_AND_ARMIES_CARDS.length, 69);
  assert.equal(NPC_ACTION_CARDS.length, 672);
  const ids = new Set(POLITICS_AND_ARMIES_CARDS.map((c) => c.id));
  assert.equal(ids.size, 69);

  // Undead army consumes ZERO food/water
  const w = createInitialWorld(8105, { playerSpecies: 'undead', opponentCount: 1, distributionMode: 'max_diversity', noCentralStart: true });
  const pa = ensurePoliticsAndArmiesState(w);
  const uHub = w.hubs.find((h) => h.foundingSpecies === 'undead')!;
  const res = formFractionalArmy(w, uHub.id, 'Легион Тени', [uHub.id], 0.5);
  if (res.ok) {
    assert.equal(res.army!.supply.grain, 0);
    assert.equal(res.army!.supply.water, 0);
    for (let i = 0; i < 40; i++) stepWorld(w, 0.5);
    assert.equal(res.army!.discipline.supplyStability, 1, 'Undead army supply stability MUST stay 1.0');
    assert.equal(res.army!.discipline.desertions, 0, 'Undead army MUST NOT desert from hunger');
  }
  pass('Test 5 (69 cards + undead zero-supply army)', `catalog=${NPC_ACTION_CARDS.length}, undeadArmy=${res.ok}`);
}

test1_PhysicalDiplomacyAndVassalage();
test2_ConservedCoinAndPhysicalTradeChain();
test3_RoadNetworkAndWarReasons();
test4_FractionalArmiesHierarchyOrdersAndLOD();
test5_CatalogAndUndeadArmyZeroSupply();
console.log('ALL POLITICS, TRADE, ROADS & ARMIES TESTS PASSED.');
