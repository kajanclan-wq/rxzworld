/**
 * Mandatory Verification Suite — Tests A through M + Catalog Dependency Validation
 * for Autonomous Settlement Economy, Construction, Inventory, Crafting & Equipment.
 */

import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import { BUILDING_CATALOG, ITEM_CATALOG, RECIPE_CATALOG, validateCatalogDependencies } from './settlementCatalogs';
import {
  chooseAutonomousBuildingProposal,
  computeSettlementNeeds,
  ensureSettlementEconomy,
  equipItemFromInventory,
  evaluateStorageAccess,
  executeCraftRecipe,
  getEquippedCombatBonuses,
  inspectSettlementEconomy,
  issueAbstractRulerOrder,
  proposeConstructionProject,
  repairItem,
  stepSettlementEconomy,
  transferItemBetweenNpcs,
  withdrawFromSettlementToNpc,
} from './settlementEconomy';
import { SETTLEMENT_ECONOMY_NPC_CARDS } from './settlementEconomyCards';
import { NPC_ACTION_CARDS } from './actionCards';

function pass(label: string, detail = ''): void {
  console.log(`PASS  ${label}${detail ? ` — ${detail}` : ''}`);
}

function testCatalogIntegrity(): void {
  const res = validateCatalogDependencies();
  assert.equal(res.ok, true, `Catalog dependency errors: ${res.errors.join('; ')}`);
  assert.ok(Object.keys(BUILDING_CATALOG).length >= 36, 'Must have full 36+ building catalog');
  assert.ok(Object.keys(ITEM_CATALOG).length >= 15, 'Must have tools, weapons & armor catalog');
  assert.ok(Object.keys(RECIPE_CATALOG).length >= 18, 'Must have full recipe catalog');
  assert.equal(SETTLEMENT_ECONOMY_NPC_CARDS.length, 31, 'Must have 31 settlement economy cards');
  pass('Catalog Integrity & Dependencies', `buildings=${Object.keys(BUILDING_CATALOG).length}, recipes=${Object.keys(RECIPE_CATALOG).length}, totalCards=${NPC_ACTION_CARDS.length}`);
}

function testA_AutonomousConstructionWithoutOrders(): void {
  const w = createInitialWorld(3001);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs.find((h) => h.id === 'hamlet-north') ?? w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  assert.equal(se.rulerOrders.length, 0, 'Zero ruler orders issued');
  hub.stores.grain = 14;
  se.settlementInventories[hub.id].stocks.flour = 0;
  se.settlementInventories[hub.id].stocks.cooked_food = 0;
  hub.stores.timber = 45;
  hub.stores.stone = 25;

  const proposal = chooseAutonomousBuildingProposal(w, npc, hub);
  assert.ok(proposal !== null, 'NPC must autonomously recognize food need and propose a building');
  const created = proposeConstructionProject(w, hub, npc, proposal!.buildingType, 'autonomous_npc', proposal!.reason, {
    need: proposal!.reason,
    perception: 'hunger detected',
    memoryOrKnowledge: 'basic',
    rzxState: npc.rzx.mode,
    intent: `build ${proposal!.buildingType}`,
    resourceRequest: 'wood/stone',
    projectNote: 'test A',
  });
  assert.equal(created.ok, true);
  pass('Test A (Autonomous construction without orders)', `proposed=${proposal!.buildingType} (${proposal!.reason})`);
}

function testB_AbstractRulerOrder(): void {
  const w = createInitialWorld(3002);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const projCountBefore = se.projects.length;
  const ord = issueAbstractRulerOrder(w, hub.id, 'more_grain', 0.85);
  assert.equal(se.projects.length, projCountBefore, 'Abstract ruler order MUST NOT directly spawn buildings!');
  const residents = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  const interpretations = new Set<string>();
  for (const r of residents.slice(0, 5)) {
    const p = chooseAutonomousBuildingProposal(w, r, hub);
    if (p) interpretations.add(p.buildingType);
  }
  assert.ok(interpretations.size >= 1, 'Residents must interpret abstract order into building options');
  assert.equal(ord.goal, 'more_grain');
  pass('Test B (Abstract ruler order)', `interpretations=${Array.from(interpretations).join(',')}`);
}

function testC_FullFoodChain(): void {
  const w = createInitialWorld(3003);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const si = se.settlementInventories[hub.id];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;

  // Give hub operational mill, bakery, canteen + grain + fuel
  for (const bType of ['mill', 'bakery', 'canteen']) {
    se.projects.push({
      projectId: `op-${bType}`,
      hubId: hub.id,
      buildingType: bType,
      nameRu: BUILDING_CATALOG[bType].nameRu,
      location: { x: hub.pos.x + 5, z: hub.pos.z + 5 },
      initiatorId: hub.id,
      organizerId: hub.id,
      participants: [npc.id],
      authoritySource: 'institution',
      motivationSource: 'test C',
      requiredResources: {},
      requiredTools: [],
      requiredWork: 10,
      availableResources: {},
      status: 'operational',
      progress: 1,
      workDone: 10,
      priority: 0.5,
      createdAt: 0,
      lastActivity: 0,
      completionConditions: [],
      condition: 1,
      causalChain: { need: 'food', perception: 'test', memoryOrKnowledge: 'basic', rzxState: 'baseline', intent: 'run', resourceRequest: 'none', projectNote: 'test' },
    });
  }
  hub.stores.grain = 40;
  si.stocks.flour = 0;
  si.stocks.cooked_food = 0;
  si.stocks.fuel = 20;
  npc.energy = 0.4;

  for (let i = 0; i < 60; i++) {
    w.tick += 1;
    stepSettlementEconomy(w, 0.5);
  }
  assert.ok(si.stocks.flour > 0 || si.stocks.cooked_food > 0 || se.telemetry.mealsServedCanteen > 0, 'Food chain must transform grain -> flour -> cooked_food -> canteen');
  assert.ok(se.telemetry.mealsServedCanteen >= 1 || se.telemetry.mealsEatenCooked >= 1, 'Canteen/cooked meal must feed hungry NPC');
  pass('Test C (Full food chain)', `flour=${si.stocks.flour.toFixed(1)}, cooked=${si.stocks.cooked_food.toFixed(1)}, canteenMeals=${se.telemetry.mealsServedCanteen}`);
}

function testD_MissingMillEfficiency(): void {
  const w = createInitialWorld(3004);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const si = se.settlementInventories[hub.id];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  hub.stores.grain = 30;
  si.stocks.grain = 30;
  si.stocks.flour = 0;
  si.stocks.cooked_food = 0;
  const needs = computeSettlementNeeds(w, hub);
  assert.equal(needs.missingMill, true);
  assert.equal(needs.rawGrainOnlyIssue, true);
  npc.energy = 0.3;
  w.tick = 18;
  stepSettlementEconomy(w, 0.5);
  assert.ok(se.telemetry.mealsEatenRaw >= 1, 'Without mill NPC must consume raw grain at 50% efficiency');
  pass('Test D (Missing mill efficiency penalty)', `rawMeals=${se.telemetry.mealsEatenRaw}`);
}

function testE_MissingCanteenBottleneck(): void {
  const w = createInitialWorld(3005);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const si = se.settlementInventories[hub.id];
  si.stocks.cooked_food = 20;
  const residents = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  for (const r of residents) r.energy = 0.4;
  const needs = computeSettlementNeeds(w, hub);
  assert.equal(needs.missingCanteen, true, 'Hub with no canteen must report missingCanteen bottleneck');
  w.tick = 18;
  stepSettlementEconomy(w, 0.5);
  assert.equal(se.telemetry.mealsServedCanteen, 0, 'Zero canteen meals served without a canteen');
  assert.ok(se.telemetry.mealsEatenCooked >= 1, 'Cooked food eaten directly with lower efficiency');
  pass('Test E (Missing canteen bottleneck)', `canteenMeals=${se.telemetry.mealsServedCanteen}, directCooked=${se.telemetry.mealsEatenCooked}`);
}

function testF_MissingToolBlocksConstruction(): void {
  const w = createInitialWorld(3006);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const si = se.settlementInventories[hub.id];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  // Remove all builder_hammers and hand_saws from hub and NPC
  si.items = si.items.filter((i) => i.itemId !== 'builder_hammer' && i.itemId !== 'hand_saw');
  se.inventories[npc.id].items = se.inventories[npc.id].items.filter((i) => i.itemId !== 'builder_hammer' && i.itemId !== 'hand_saw');
  hub.stores.timber = 60;
  hub.stores.stone = 30;
  const res = proposeConstructionProject(w, hub, npc, 'mill', 'autonomous_npc', 'need mill', {
    need: 'mill', perception: 'test', memoryOrKnowledge: 'milling', rzxState: 'pragmatic', intent: 'build mill', resourceRequest: '30w/10s', projectNote: 'test F',
  });
  for (let i = 0; i < 10; i++) stepSettlementEconomy(w, 1.0);
  assert.equal(res.project!.status, 'paused', 'Construction MUST pause when required tool is missing');
  assert.equal(res.project!.progress, 0, 'Zero free progress without required tool');
  pass('Test F (Missing tool blocks construction)', `pauseReason=${res.project!.pauseReason}`);
}

function testG_ToolCraftingCycle(): void {
  const w = createInitialWorld(3007);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const si = se.settlementInventories[hub.id];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  hub.stores.timber = 20;
  hub.stores.stone = 20;
  si.stocks.timber = 20;
  si.stocks.stone = 20;
  const before = se.inventories[npc.id].items.length;
  const res = executeCraftRecipe(w, npc, hub, 'craft_wooden_mallet');
  assert.equal(res.ok, true, `Mallet craft must succeed: ${res.reason}`);
  assert.equal(se.inventories[npc.id].items.length, before + 1);
  assert.ok(hub.stores.timber < 20 && hub.stores.stone < 20, 'Crafting must consume real timber and stone');
  pass('Test G (Tool crafting cycle)', `item=${res.createdItem?.itemId}, dur=${res.createdItem?.durability}`);
}

function testH_StorageAccessPolicy(): void {
  const w = createInitialWorld(3008);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const si = se.settlementInventories[hub.id];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id && s.silhouette !== 'advisor')!;
  si.stocks.metal = 10;
  npc.loyalty = 0.2;
  npc.disobedienceScore = 0.1;
  const accessDenied = evaluateStorageAccess(w, npc, hub, 'metal', 2);
  assert.equal(accessDenied.decision, 'deny', 'Low-trust NPC must be denied restricted metal');
  const wRes = withdrawFromSettlementToNpc(w, npc, hub, 'metal', 2);
  assert.equal(wRes.ok, false);
  assert.ok(se.telemetry.accessDeniedCount >= 1);

  npc.loyalty = 0.9;
  const wOk = withdrawFromSettlementToNpc(w, npc, hub, 'metal', 2);
  assert.equal(wOk.ok, true, 'High-trust NPC must be permitted metal withdrawal');
  pass('Test H (Storage social access policy)', `denied=${se.telemetry.accessDeniedCount}, highTrustTaken=${wOk.taken}`);
}

function testI_AutonomousEconomyNoRuler(): void {
  const w = createInitialWorld(3009);
  w.ablation.autoBuildingEnabled = true; // Test I explicitly verifies legacy opt-in autonomous proposal timer
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  hub.stores.grain = 12;
  se.settlementInventories[hub.id].stocks.flour = 0;
  se.settlementInventories[hub.id].stocks.cooked_food = 0;
  let guard = 0;
  while (w.tick < 48 && guard++ < 600) stepWorld(w, 0.5);
  assert.ok(se.telemetry.projectsProposed >= 1, `NPCs must autonomously propose projects with zero ruler orders (tick=${w.tick})`);
  assert.equal(se.telemetry.nonPhysicalBuiltCount, 0);
  pass('Test I (Autonomous economy without ruler)', `projectsProposed=${se.telemetry.projectsProposed}, tick=${w.tick}`);
}

function testJ_WeaponsAndEquipmentRealItems(): void {
  const w = createInitialWorld(3010);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const guard = w.subjects.find((s) => s.alive && s.silhouette === 'guard') ?? w.subjects.find((s) => s.alive)!;
  const mate = w.subjects.find((s) => s.alive && s.id !== guard.id && s.homeHubId === hub.id)!;

  // Initially unarmed even if guard role!
  const before = getEquippedCombatBonuses(w, guard);
  assert.equal(before.armed, false, 'Guard MUST NOT spawn with automatic hidden weapon');
  assert.equal(before.damageBonus, 0);

  // Craft real wooden spear, equip it, check bonus, transfer it, repair it
  hub.stores.timber = 20;
  hub.stores.stone = 20;
  const craftRes = executeCraftRecipe(w, guard, hub, 'craft_wooden_spear');
  assert.equal(craftRes.ok, true, `Spear craft failed: ${craftRes.reason}`);
  const eq = equipItemFromInventory(w, guard.id, craftRes.createdItem!.instanceId);
  assert.equal(eq.ok, true);
  const after = getEquippedCombatBonuses(w, guard);
  assert.equal(after.armed, true);
  assert.ok(after.damageBonus > 0, 'Equipped real weapon must grant positive damage bonus');

  craftRes.createdItem!.durability = 10;
  const rep = repairItem(w, hub, craftRes.createdItem!);
  assert.equal(rep.ok, true);
  assert.equal(craftRes.createdItem!.durability, craftRes.createdItem!.maxDurability);

  const moved = transferItemBetweenNpcs(w, guard.id, mate.id, craftRes.createdItem!.instanceId);
  assert.equal(moved, true);
  assert.equal(getEquippedCombatBonuses(w, guard).armed, false, 'Giving weapon away must unequip it');
  pass('Test J (Weapons & equipment real items)', `spearBonus=${after.damageBonus}, autoWeapons=${se.telemetry.autoWeaponsGranted}`);
}

function testK_CompetingProjects(): void {
  const w = createInitialWorld(3011);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const npcA = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id)[0];
  const npcB = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id)[1];
  const p1 = proposeConstructionProject(w, hub, npcA, 'granary', 'autonomous_npc', 'A wants granary', { need: 'storage', perception: 'pA', memoryOrKnowledge: 'basic', rzxState: 'pragmatic', intent: 'build', resourceRequest: '20w', projectNote: 'A' });
  const p2 = proposeConstructionProject(w, hub, npcB, 'granary', 'autonomous_npc', 'B wants granary', { need: 'storage', perception: 'pB', memoryOrKnowledge: 'basic', rzxState: 'translogical', intent: 'build', resourceRequest: '20w', projectNote: 'B' });
  assert.equal(p1.project!.status, 'contested');
  assert.equal(p2.project!.status, 'contested');
  assert.ok(se.telemetry.projectsContested >= 1);
  pass('Test K (Competing projects)', `contestedCount=${se.telemetry.projectsContested}`);
}

function testL_LongRunConservation(): void {
  const w = createInitialWorld(3012, { playerSpecies: 'human', opponentCount: 2, distributionMode: 'max_diversity' });
  const se = ensureSettlementEconomy(w);
  for (let i = 0; i < 160; i++) stepWorld(w, 0.5);
  assert.equal(se.telemetry.nonPhysicalBuiltCount, 0);
  assert.equal(se.telemetry.autoWeaponsGranted, 0);
  assert.equal(se.telemetry.freeProductionCount, 0);
  const farHub = w.hubs.find((h) => h.isFarRegion || Math.hypot(h.pos.x, h.pos.z) > 210) ?? w.hubs[w.hubs.length - 1];
  const snap = inspectSettlementEconomy(w, farHub.id);
  assert.ok(snap && snap.storageCapacity > 0, 'Far settlement must maintain full economy state');
  pass('Test L (Long-run conservation & far autonomy)', `projectsDone=${se.telemetry.projectsCompleted}, crafts=${se.telemetry.craftsCompleted}, farHub=${farHub.name}`);
}

function testM_SaveLoadRoundtrip(): void {
  const w = createInitialWorld(3013);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  issueAbstractRulerOrder(w, hub.id, 'fortify', 0.8);
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  proposeConstructionProject(w, hub, npc, 'palisade', 'ruler_order', 'fortify', { need: 'defense', perception: 'order', memoryOrKnowledge: 'basic', rzxState: 'pragmatic', intent: 'build palisade', resourceRequest: '20w', projectNote: 'test M' });
  const raw = serializeWorld(w);
  const restored = deserializeWorld(raw)!;
  const rSe = ensureSettlementEconomy(restored);
  assert.equal(rSe.projects.length, se.projects.length);
  assert.equal(rSe.rulerOrders.length, se.rulerOrders.length);
  assert.equal(Object.keys(rSe.inventories).length, Object.keys(se.inventories).length);
  pass('Test M (Save/load roundtrip)', `projects=${rSe.projects.length}, orders=${rSe.rulerOrders.length}`);
}

testCatalogIntegrity();
testA_AutonomousConstructionWithoutOrders();
testB_AbstractRulerOrder();
testC_FullFoodChain();
testD_MissingMillEfficiency();
testE_MissingCanteenBottleneck();
testF_MissingToolBlocksConstruction();
testG_ToolCraftingCycle();
testH_StorageAccessPolicy();
testI_AutonomousEconomyNoRuler();
testJ_WeaponsAndEquipmentRealItems();
testK_CompetingProjects();
testL_LongRunConservation();
testM_SaveLoadRoundtrip();
console.log('\nALL SETTLEMENT ECONOMY TESTS (A-M) PASSED');
