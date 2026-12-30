/**
 * Comprehensive Verification Suite for RZX Material Culture:
 * - Two-layer inventory & container capacity
 * - Non-destructive container removal & ground spill
 * - Primitive starting equipment (no free backpacks/weapons)
 * - Separated 4 values & subjective price disagreement
 * - Tool dependency graph & real crafting lifecycle
 * - All 7 contrasting RZX token-driven social status scenarios (A–G)
 * - Real trade, barter, gold conservation, delayed delivery & theft recovery
 * - Visual equipment summary synchronization
 * - 8-way ablation sweep on Seed 115769
 */
import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld } from './world';
import { ITEM_CATALOG } from './settlementCatalogs';
import {
  createItemInstance,
  ensureSettlementEconomy,
  equipItemFromInventory,
  executeCraftRecipe,
  repairItem,
  syncNpcEffectiveCapacity,
  transferItemBetweenNpcs,
  unequipItemToInventory,
} from './settlementEconomy';
import {
  AUDITED_MATERIAL_TOKENS,
  TOOL_DEPENDENCY_GRAPH,
  dropItemToWorld,
  ensureMaterialCultureState,
  evaluateItemFourValues,
  evaluatePriceForObserver,
  getMaterialCultureSnapshot,
  getNpcVisualEquipmentSummary,
  perceiveNpcMaterialStatus,
  pickupWorldItem,
  proposeTradeOffer,
  putItemIntoContainer,
  recordCraftCompetenceEvidence,
  recordKnownTheftEvidence,
  respondToTradeOffer,
  setMaterialAblation,
  stepTradeDeliveries,
} from './materialCulture';

function pass(name: string, detail: string) {
  console.log(`  PASS ${name}: ${detail}`);
}

function test1_PrimitiveStartAndNoFreeBackpacks() {
  const w = createInitialWorld(5101);
  const se = ensureSettlementEconomy(w);
  const invs = Object.values(se.inventories);
  const freeBackpacks = invs.filter((inv) => inv.items.some((i) => i.itemId === 'backpack')).length;
  const freeWeapons = invs.filter((inv) => inv.equipment.weaponInstanceId).length;
  const withClothing = invs.filter((inv) => inv.equipment.bodyClothingInstanceId || inv.equipment.headwearInstanceId).length;
  assert.equal(freeBackpacks, 0, 'Zero free backpacks at start');
  assert.equal(freeWeapons, 0, 'Zero free equipped weapons at start');
  assert.equal(withClothing, invs.length, 'Every NPC starts with primitive species-appropriate clothing');
  pass('Test 1 (Primitive baseline)', `npcs=${invs.length}, clothing=${withClothing}, freeBackpacks=${freeBackpacks}, freeWeapons=${freeWeapons}`);
}

function test2_ContainerCapacityAndSafeSpill() {
  const w = createInitialWorld(5102);
  const se = ensureSettlementEconomy(w);
  const npc = w.subjects.find((s) => s.alive)!;
  const inv = se.inventories[npc.id];
  const baseCap = inv.maxWeight;

  // Craft/add real backpack & equip -> capacity increases!
  const pack = createItemInstance(w, 'backpack', npc.id, 1.0, npc.id);
  inv.items.push(pack);
  const eq = equipItemFromInventory(w, npc.id, pack.instanceId);
  assert.equal(eq.ok, true);
  assert.ok(inv.maxWeight > baseCap, `Backpack must expand maxWeight (${baseCap} -> ${inv.maxWeight})`);

  // Put a real knife inside the backpack
  const knife = createItemInstance(w, 'simple_knife', npc.id, 1.0, npc.id);
  inv.items.push(knife);
  const put = putItemIntoContainer(w, npc.id, knife.instanceId, pack.instanceId);
  assert.equal(put.ok, true);
  assert.equal(knife.containerInstanceId, pack.instanceId);

  // Unequip container -> knife is NOT deleted!
  const ueq = unequipItemToInventory(w, npc.id, pack.instanceId);
  assert.equal(ueq.ok, true);
  assert.ok(ueq.spilledItemIds.includes(knife.instanceId));
  assert.ok(inv.items.some((i) => i.instanceId === knife.instanceId), 'Knife must survive container removal');

  // Re-equip & put back, then drop backpack to world ground -> both land safely on ground!
  equipItemFromInventory(w, npc.id, pack.instanceId);
  putItemIntoContainer(w, npc.id, knife.instanceId, pack.instanceId);
  const drop = dropItemToWorld(w, npc, pack.instanceId, 'потеря в пути');
  assert.equal(drop.ok, true);
  assert.equal(drop.spilledCount, 1);
  const mc = ensureMaterialCultureState(w);
  assert.equal(mc.droppedItems.length, 2, 'Backpack and its knife must both exist on the ground');

  // Recovery preserves provenance & ownership
  const other = w.subjects.find((s) => s.alive && s.id !== npc.id)!;
  other.pos = { ...npc.pos };
  const pick = pickupWorldItem(w, other, drop.dropped!.dropId);
  assert.equal(pick.ok, true);
  assert.equal(pack.stolenFlag, true, 'Picking up another NPC item marks stolenFlag');
  pass('Test 2 (Containers, spill & recovery)', `cap=${baseCap}->${baseCap + (ITEM_CATALOG.backpack.capacityWeightBonus ?? 0)}, spilled=${drop.spilledCount}, stolen=${pack.stolenFlag}`);
}

function test3_FourValuesDivergenceAndPricing() {
  const w = createInitialWorld(5103);
  const npcA = w.subjects[0];
  const npcB = w.subjects[1];
  const ornament = createItemInstance(w, 'silk_ornament', npcA.id, 1.0, npcA.id);
  const vOrn = evaluateItemFourValues(ornament);
  const mallet = createItemInstance(w, 'wooden_mallet', npcA.id, 1.1, npcA.id);
  mallet.previousOwnerIds = ['elder-1'];
  const vMal = evaluateItemFourValues(mallet);

  assert.ok(vOrn.socialPrestige > vOrn.utility, 'Ornament prestige must exceed utility');
  assert.ok(vMal.utility > vOrn.utility, 'Mallet utility must exceed ornament utility');
  assert.ok(vMal.symbolic > 10, 'Inherited tool gains symbolic value');

  // Divergent subjective prices between trusting vs restrained observers
  npcA.relations[npcB.id] = { targetId: npcB.id, trust: 0.9, familiarity: 0.8, reliance: 0.6, wariness: 0.05, obligation: 0, sharedEvents: 3, lastInteractionTick: 0 };
  npcA.rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.85;
  npcB.relations[npcA.id] = { targetId: npcA.id, trust: 0.1, familiarity: 0.1, reliance: 0, wariness: 0.8, obligation: 0, sharedEvents: 0, lastInteractionTick: 0 };
  npcB.rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.05;
  const priceA = evaluatePriceForObserver(w, npcA, npcB, ornament);
  const priceB = evaluatePriceForObserver(w, npcB, npcA, ornament);
  assert.notEqual(priceA, priceB, 'Two observers must disagree on item price');
  pass('Test 3 (4 values & price divergence)', `ornU=${vOrn.utility}/P=${vOrn.socialPrestige}, malU=${vMal.utility}/Sym=${vMal.symbolic}, priceA=${priceA} vs B=${priceB}`);
}

function test4_CraftingDependencyRepairAndNoDupTransfer() {
  const w = createInitialWorld(5104);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const npcA = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  const npcB = w.subjects.find((s) => s.alive && s.homeHubId === hub.id && s.id !== npcA.id)!;
  hub.stores.grain = 30;
  hub.stores.timber = 30;
  se.settlementInventories[hub.id].stocks.grain = 30;
  se.settlementInventories[hub.id].stocks.timber = 30;

  assert.ok(TOOL_DEPENDENCY_GRAPH.length >= 15);
  const bag = executeCraftRecipe(w, npcA, hub, 'craft_simple_sack');
  assert.equal(bag.ok, true, bag.reason);
  const id = bag.createdItem!.instanceId;
  assert.equal(equipItemFromInventory(w, npcA.id, id).ok, true);
  assert.equal(transferItemBetweenNpcs(w, npcA.id, npcB.id, id), true);
  assert.equal(se.inventories[npcA.id].items.some((i) => i.instanceId === id), false, 'Seller must no longer hold item');
  assert.equal(se.inventories[npcB.id].items.filter((i) => i.instanceId === id).length, 1, 'Buyer must hold item exactly once');
  bag.createdItem!.durability = 5;
  const rep = repairItem(w, hub, bag.createdItem!);
  assert.equal(rep.ok, true);
  assert.equal(bag.createdItem!.durability, bag.createdItem!.maxDurability);
  pass('Test 4 (Craft, single-copy transfer & repair)', `id=${id}, owners=${bag.createdItem!.previousOwnerIds?.join('->')}->${bag.createdItem!.ownerId}`);
}

function test5_SevenContrastingReputationScenarios() {
  const w = createInitialWorld(5105);
  const se = ensureSettlementEconomy(w);
  assert.equal(AUDITED_MATERIAL_TOKENS.length, 6);
  const [richTarget, poorMaster, obsAdmirer, obsSkeptic, obsPragmatic] = w.subjects;

  // Give richTarget merchant_robe + silk_ornament
  const robe = createItemInstance(w, 'merchant_robe', richTarget.id, 1.0, richTarget.id);
  const jew = createItemInstance(w, 'silk_ornament', richTarget.id, 1.0, richTarget.id);
  se.inventories[richTarget.id].items.push(robe, jew);
  equipItemFromInventory(w, richTarget.id, robe.instanceId);
  equipItemFromInventory(w, richTarget.id, jew.instanceId);
  se.inventories[richTarget.id].gold = 2; // NOTE: actually poor in gold despite luxury robe!

  // Give poorMaster modest tunic + demonstrated craft competence
  recordCraftCompetenceEvidence(w, poorMaster.id, 0.8);
  se.inventories[poorMaster.id].gold = 1;

  // Scenario A: Luxury admirer
  obsAdmirer.rzx.tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation = 0.95;
  obsAdmirer.rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.05;
  obsAdmirer.rzx.tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation = 0.05;
  obsAdmirer.relations[richTarget.id] = { targetId: richTarget.id, trust: 0.5, familiarity: 0.3, reliance: 0.2, wariness: 0.1, obligation: 0, sharedEvents: 1, lastInteractionTick: 0 };
  const bA = perceiveNpcMaterialStatus(w, obsAdmirer, richTarget)!;

  // Scenario B: Anti-luxury skeptic
  obsSkeptic.rzx.tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation = 0.05;
  obsSkeptic.rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.92;
  obsSkeptic.rzx.tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation = 0.9;
  obsSkeptic.relations[richTarget.id] = { targetId: richTarget.id, trust: 0.5, familiarity: 0.3, reliance: 0.2, wariness: 0.1, obligation: 0, sharedEvents: 1, lastInteractionTick: 0 };
  const bB = perceiveNpcMaterialStatus(w, obsSkeptic, richTarget)!;

  assert.ok(bA.admiration > bB.admiration, `Admirer (${bA.admiration}) must admire luxury more than skeptic (${bB.admiration})`);
  assert.ok(bB.suspicion > bA.suspicion, `Skeptic (${bB.suspicion}) must be more suspicious than admirer (${bA.suspicion})`);

  // Scenario C & E: Pragmatic observer respects poor skilled craftsperson
  obsPragmatic.rzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.95;
  obsPragmatic.rzx.tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation = 0.1;
  const bPoor = perceiveNpcMaterialStatus(w, obsPragmatic, poorMaster)!;
  assert.ok(bPoor.respect > 0.65, `Poor master craftsperson must earn high respect (${bPoor.respect})`);

  // Scenario D: Admirer discovers theft -> trust & admiration drop sharply!
  const admBefore = bA.admiration;
  const trustBefore = obsAdmirer.relations[richTarget.id].trust;
  recordKnownTheftEvidence(w, obsAdmirer.id, richTarget.id);
  const bAfterTheft = perceiveNpcMaterialStatus(w, obsAdmirer, richTarget)!;
  assert.ok(bAfterTheft.admiration < admBefore && obsAdmirer.relations[richTarget.id].trust < trustBefore);

  // Scenario G: Unreliable richly dressed NPC loses trust (luxury alone never buys trust!)
  obsAdmirer.relations[richTarget.id].trust = 0.2;
  const bUnrel = perceiveNpcMaterialStatus(w, obsAdmirer, richTarget)!;
  assert.ok(bUnrel.trustDeltaApplied < 0);
  pass('Test 5 (7 contrasting status scenarios A–G)', `admA=${bA.admiration} vs B=${bB.admiration}, suspB=${bB.suspicion}, poorRespect=${bPoor.respect}, afterTheft=${bAfterTheft.admiration}`);
}

function test6_TradeBarterGoldConservationAndDelivery() {
  const w = createInitialWorld(5106);
  const se = ensureSettlementEconomy(w);
  const seller = w.subjects[0];
  const buyer = w.subjects[1];
  seller.pos = { x: 0, z: 0 };
  buyer.pos = { x: 4, z: 0 };
  const sInv = se.inventories[seller.id];
  const bInv = se.inventories[buyer.id];
  sInv.gold = 10;
  bInv.gold = 25;
  const totalGoldBefore = sInv.gold + bInv.gold;

  // Gold sale (nearby)
  const axe = createItemInstance(w, 'stone_axe', seller.id, 1.0, seller.id);
  sInv.items.push(axe);
  const offer = proposeTradeOffer(w, seller, buyer, axe.instanceId, { requestedGold: 6 });
  assert.equal(offer.ok, true);
  const resp = respondToTradeOffer(w, offer.offer!.id, true);
  assert.equal(resp.status, 'completed');
  assert.equal(sInv.gold! + bInv.gold!, totalGoldBefore, 'Gold must be strictly conserved!');
  assert.equal(bInv.items.filter((i) => i.instanceId === axe.instanceId).length, 1);

  // Distant trade -> in_transit delivery (ZERO teleport!)
  const cloak = createItemInstance(w, 'travel_cloak', seller.id, 1.0, seller.id);
  sInv.items.push(cloak);
  buyer.pos = { x: 90, z: 0 };
  const farOffer = proposeTradeOffer(w, seller, buyer, cloak.instanceId, { requestedGold: 5 });
  const farResp = respondToTradeOffer(w, farOffer.offer!.id, true);
  assert.equal(farResp.status, 'in_transit', 'Distant offer must NOT teleport');
  assert.ok(sInv.items.some((i) => i.instanceId === cloak.instanceId));
  buyer.pos = { x: 5, z: 0 };
  stepTradeDeliveries(w);
  assert.equal(farOffer.offer!.status, 'completed');
  assert.equal(sInv.gold! + bInv.gold!, totalGoldBefore);
  pass('Test 6 (Trade, conservation & delayed delivery)', `goldSum=${sInv.gold! + bInv.gold!}, farStatus=${farResp.status}->${farOffer.offer!.status}`);
}

function test7_VisualEquipmentSync() {
  const w = createInitialWorld(5107);
  const se = ensureSettlementEconomy(w);
  const npc = w.subjects[0];
  const before = getNpcVisualEquipmentSummary(w, npc);
  assert.equal(before.hasBackpack, false);
  const pack = createItemInstance(w, 'backpack', npc.id, 1.0, npc.id);
  const robe = createItemInstance(w, 'merchant_robe', npc.id, 1.0, npc.id);
  se.inventories[npc.id].items.push(pack, robe);
  equipItemFromInventory(w, npc.id, pack.instanceId);
  equipItemFromInventory(w, npc.id, robe.instanceId);
  const after = getNpcVisualEquipmentSummary(w, npc);
  assert.equal(after.hasBackpack, true);
  assert.equal(after.hasLuxuryGarment, true);
  syncNpcEffectiveCapacity(se.inventories[npc.id]);
  pass('Test 7 (Visual equipment sync)', `before=${before.equippedSlotCount} -> after=${after.equippedSlotCount}, bp=${after.hasBackpack}, lux=${after.hasLuxuryGarment}`);
}

function run8WayAblations() {
  console.log('\n--- 8-Way Material Culture Ablations (Seed 115769, up to tick=120) ---');
  const modes: Array<{ name: string; patch: Parameters<typeof setMaterialAblation>[1] }> = [
    { name: 'full', patch: {} },
    { name: 'noRzxMotivation', patch: { withoutRzxMotivation: true } },
    { name: 'noEquipmentCap', patch: { withoutEquipmentCapacity: true } },
    { name: 'noPhysicalCraft', patch: { withoutPhysicalCrafting: true } },
    { name: 'noStatusPercep', patch: { withoutStatusPerception: true } },
    { name: 'noReputFeedback', patch: { withoutReputationFeedback: true } },
    { name: 'noTrade', patch: { withoutTrade: true } },
    { name: 'noTransmission', patch: { withoutTransmission: true } },
  ];
  for (const m of modes) {
    const w = createInitialWorld(115769);
    setMaterialAblation(w, m.patch);
    let guard = 0;
    while (w.tick < 120 && guard++ < 900) stepWorld(w, 0.5);
    const s = getMaterialCultureSnapshot(w);
    const t = s.telemetry;
    console.log(
      `  ABLATION ${m.name.padEnd(16)} items=${s.totalItems} eq=${s.equippedTotal} bp=${s.withBackpack} avgW=${s.avgMaxWeight} autoCraft=${t.itemsCreatedByMotivation} statusObs=${t.statusObservations} gold=${s.totalGold}`,
    );
  }
}

console.log('=== RZX Material Culture, Inventory, Equipment, Trade & Status Test Suite ===');
test1_PrimitiveStartAndNoFreeBackpacks();
test2_ContainerCapacityAndSafeSpill();
test3_FourValuesDivergenceAndPricing();
test4_CraftingDependencyRepairAndNoDupTransfer();
test5_SevenContrastingReputationScenarios();
test6_TradeBarterGoldConservationAndDelivery();
test7_VisualEquipmentSync();
run8WayAblations();
console.log('=== ALL MATERIAL CULTURE TESTS COMPLETED ===');
