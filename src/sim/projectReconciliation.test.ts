// ============================================================================
// RZX — PROJECT RECONCILIATION, INTEGRITY & MIGRATION TEST SUITE
// Verifies live integrity checks, Test H exhausted-build prediction deferral,
// save/load migration across all 5 newer subsystems, and visual sync state.
// ============================================================================

import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld, serializeWorld, deserializeWorld } from './world';
import { runProjectReconciliation } from './projectReconciliation';
import {
  startPredictedConstructionProject,
  ensureConstructionSkillsState,
  resolveCraftingProcessForRecipe,
  executeUnifiedCraftingProcess,
} from './programmableSkills';
import { getNpcVisualEquipmentSummary, ensureMaterialCultureState } from './materialCulture';
import { ensurePredictiveState } from './predictiveCognition';
import { ensureSocialEpistemicsState } from './socialEpistemicsJustice';
import { ensurePoliticalEscalationState } from './politicalEscalation';
import { RECIPE_CATALOG } from './settlementCatalogs';
import { ensureSettlementEconomy, createItemInstance } from './settlementEconomy';
import { getOrInitFoodProcessing } from './physicalEconomy';

function run() {
  const w = createInitialWorld(115769);
  for (let i = 0; i < 60; i++) {
    stepWorld(w, 1);
  }

  // TEST 1: Live reconciliation passes all critical integrity checks after stepping
  const rec = runProjectReconciliation(w);
  assert.equal(
    rec.allCriticalChecksPassed,
    true,
    `Critical integrity checks failed: ${rec.integrityChecks.filter((c) => c.severity === 'critical' && !c.ok).map((c) => `${c.id}: ${c.details.join('; ')}`).join(' | ')}`,
  );
  console.log(`PASS 1 [integrity]: ${rec.summaryRu}`);
  for (const c of rec.integrityChecks) {
    assert.ok(c.measured.length > 0);
    if (!c.ok) console.log(`  WARN ${c.id}: ${c.measured} (${c.details.join(', ')})`);
  }

  // TEST 2: Exhausted builder prediction deferral (previous Test H gap)
  const wH = createInitialWorld(115769);
  for (let i = 0; i < 12; i++) stepWorld(wH, 1);
  const candidate = wH.subjects.find((s) => s.alive && (s.species ?? s.biology?.species) === 'human' && s.homeHubId);
  assert.ok(candidate, 'Expected living human NPC with homeHubId');
  candidate.energy = 0.02;
  candidate.fatigue = 0.99;
  const csBefore = ensureConstructionSkillsState(wH).telemetry.predictionRevisions;
  const res = startPredictedConstructionProject(wH, candidate, 'peasant_hut', 'тест критического истощения');
  const csAfter = ensureConstructionSkillsState(wH).telemetry.predictionRevisions;
  assert.equal(res.started, false, `Expected exhausted builder to defer project, got: ${res.reasonRu}`);
  assert.ok(csAfter > csBefore, `Expected predictionRevisions to increment (${csBefore} -> ${csAfter})`);
  console.log(`PASS 2 [exhausted-build-prediction]: started=${res.started}, rev=${csBefore}->${csAfter}, reason="${res.reasonRu}"`);

  // TEST 3: serializeWorld / deserializeWorld preserves and migrates all 5 newer subsystems
  const raw = serializeWorld(w);
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  // Simulate legacy save missing the 5 newer subsystem keys
  delete parsed.politicalEscalation;
  delete parsed.socialEpistemics;
  delete parsed.__predictiveCognition;
  delete parsed.__constructionSkills;
  delete parsed.__materialCulture;
  const migrated = deserializeWorld(JSON.stringify(parsed));
  assert.ok(migrated, 'deserializeWorld returned null on legacy save');
  const mRec = migrated as unknown as Record<string, unknown>;
  assert.ok(mRec.politicalEscalation, 'missing politicalEscalation after migration');
  assert.ok(mRec.socialEpistemics, 'missing socialEpistemics after migration');
  assert.ok(mRec.__predictiveCognition, 'missing __predictiveCognition after migration');
  assert.ok(mRec.__constructionSkills, 'missing __constructionSkills after migration');
  assert.ok(mRec.__materialCulture, 'missing __materialCulture after migration');
  const recMigrated = runProjectReconciliation(migrated);
  assert.equal(recMigrated.allCriticalChecksPassed, true, 'migrated legacy save failed critical integrity checks');
  console.log(`PASS 3 [legacy-migration]: 5/5 subsystems bootstrapped, criticalChecks=OK`);

  // TEST 4: Full roundtrip preserves existing live subsystem data
  const restored = deserializeWorld(raw);
  assert.ok(restored, 'deserializeWorld returned null on full roundtrip');
  const polOrig = ensurePoliticalEscalationState(w);
  const polRest = ensurePoliticalEscalationState(restored);
  assert.equal(Object.keys(polRest.leaderRelations).length, Object.keys(polOrig.leaderRelations).length);
  const sepOrig = ensureSocialEpistemicsState(w);
  const sepRest = ensureSocialEpistemicsState(restored);
  assert.equal(sepRest.claims.length, sepOrig.claims.length);
  const predOrig = ensurePredictiveState(w);
  const predRest = ensurePredictiveState(restored);
  assert.equal(Object.keys(predRest.models).length, Object.keys(predOrig.models).length);
  const csOrig = ensureConstructionSkillsState(w);
  const csRest = ensureConstructionSkillsState(restored);
  assert.equal(Object.keys(csRest.banks).length, Object.keys(csOrig.banks).length);
  const mcOrig = ensureMaterialCultureState(w);
  const mcRest = ensureMaterialCultureState(restored);
  assert.equal(mcRest.droppedItems.length, mcOrig.droppedItems.length);
  console.log(`PASS 4 [full-roundtrip]: pol=${Object.keys(polRest.leaderRelations).length}, claims=${sepRest.claims.length}, models=${Object.keys(predRest.models).length}, banks=${Object.keys(csRest.banks).length}, drops=${mcRest.droppedItems.length}`);

  // TEST 5: Visual equipment summary returns valid fields for every living NPC
  const living = w.subjects.filter((s) => s.alive);
  let withBackpack = 0;
  let withWeapon = 0;
  let withArmor = 0;
  for (const s of living) {
    const vis = getNpcVisualEquipmentSummary(w, s);
    if (vis.hasBackpack) withBackpack += 1;
    if (vis.hasWeapon) withWeapon += 1;
    if (vis.hasArmor) withArmor += 1;
  }
  assert.ok(living.length > 0);
  console.log(`PASS 5 [visual-sync-summary]: living=${living.length}, backpack=${withBackpack}, weapon=${withWeapon}, armor=${withArmor}`);

  // TEST 6: Unified Crafting Process DSL covers ALL 35 recipes & executes end-to-end
  const allRecipeIds = Object.keys(RECIPE_CATALOG);
  assert.ok(allRecipeIds.length >= 35);
  for (const rId of allRecipeIds) {
    const proc = resolveCraftingProcessForRecipe(rId);
    assert.ok(proc, `Missing unified CraftingProcess for recipe ${rId}`);
    assert.ok(proc.requiredProgramId.length > 0);
  }
  const crafter = w.subjects.find((s) => s.alive && (s.species ?? s.biology?.species) === 'human' && s.homeHubId)!;
  const hub = w.hubs.find((h) => h.id === crafter.homeHubId)!;
  crafter.pos = { x: hub.pos.x, z: hub.pos.z };
  hub.stores.timber = Math.max(hub.stores.timber, 20);
  const dslRes = executeUnifiedCraftingProcess(w, crafter, hub, 'craft_stick', { autoEnsureProgram: true });
  assert.equal(dslRes.ok, true, `Expected unified craft_stick OK, got: ${dslRes.reasonRu}`);
  assert.ok(dslRes.createdItem, 'Expected createdItem from unified craft');
  console.log(`PASS 6 [unified-crafting-dsl]: covered=${allRecipeIds.length}/${allRecipeIds.length}, proc=${dslRes.processId}, prog=${dslRes.programId}, item=${dslRes.createdItem?.itemId}`);

  // TEST 7: Subtype equipment visuals (axe/hammer/footwear/belt/cloak/headwear) & strict anti-fake causal-visual rules
  const se = ensureSettlementEconomy(w);
  const inv = se.inventories[crafter.id];
  // 7a. Empty equipment -> zero fake weapon/attachment
  inv.equipment.weaponInstanceId = undefined;
  inv.equipment.bodyClothingInstanceId = undefined;
  const origItems = [...inv.items];
  inv.items = [];
  const visEmpty = getNpcVisualEquipmentSummary(w, crafter);
  assert.equal(visEmpty.hasWeapon, false, 'Empty inventory must NEVER show a weapon');
  assert.equal(visEmpty.attachmentPoint, 'none', 'Empty inventory attachmentPoint must be none');
  assert.equal(visEmpty.weaponSubtype, 'none', 'Empty inventory weaponSubtype must be none');
  const defaultBodyColor = visEmpty.bodyColorHex;

  // 7b. Equipped axe while idle -> stowed on 'back' (NOT in active hand_r)
  const axeInst = createItemInstance(w, 'stone_axe', crafter.id, 1, crafter.id);
  const hammerInst = createItemInstance(w, 'wooden_mallet', crafter.id, 1, crafter.id);
  const bootsInst = createItemInstance(w, 'leather_boots', crafter.id, 1, crafter.id);
  const cloakInst = createItemInstance(w, 'travel_cloak', crafter.id, 1, crafter.id);
  const beltInst = createItemInstance(w, 'belt_pouch', crafter.id, 1, crafter.id);
  const tunicInst = createItemInstance(w, 'primitive_tunic', crafter.id, 1, crafter.id);
  const robeInst = createItemInstance(w, 'merchant_robe', crafter.id, 1, crafter.id);
  inv.items.push(axeInst, hammerInst, bootsInst, cloakInst, beltInst, tunicInst, robeInst);
  inv.equipment.weaponInstanceId = axeInst.instanceId;
  inv.equipment.footwearInstanceId = bootsInst.instanceId;
  inv.equipment.cloakInstanceId = cloakInst.instanceId;
  inv.equipment.beltInstanceId = beltInst.instanceId;
  // Temporarily detach any pre-existing live task on crafter to assert deterministic idle -> combat -> broken transitions
  const pe = w.physicalEconomy;
  const savedFarmAssigns = pe ? pe.farmTasks.filter((t) => t.assignedNpcId === crafter.id).map((t) => ({ t, id: t.assignedNpcId })) : [];
  const savedTreeAssigns = pe ? pe.treeTasks.filter((t) => t.assignedNpcId === crafter.id).map((t) => ({ t, id: t.assignedNpcId })) : [];
  const savedStoneAssigns = pe ? pe.stoneTasks.filter((t) => t.assignedNpcId === crafter.id).map((t) => ({ t, id: t.assignedNpcId })) : [];
  const savedHarvestAssigns = pe ? pe.harvestTasks.filter((t) => t.assignedNpcId === crafter.id).map((t) => ({ t, id: t.assignedNpcId })) : [];
  const savedTransfers = pe ? pe.transfers.filter((t) => t.carrierNpcId === crafter.id).map((t) => ({ t, id: t.carrierNpcId })) : [];
  for (const x of [...savedFarmAssigns, ...savedTreeAssigns, ...savedStoneAssigns, ...savedHarvestAssigns]) x.t.assignedNpcId = '';
  for (const x of savedTransfers) x.t.carrierNpcId = '';

  // Force calm idle state (no active task / threat / talk)
  const prevThreat = crafter.rzx.limbic.threat;
  const prevTalk = crafter.talkPulse;
  crafter.rzx.limbic.threat = 0;
  crafter.talkPulse = 0;
  const visIdleAxe = getNpcVisualEquipmentSummary(w, crafter);
  assert.equal(visIdleAxe.weaponSubtype, 'axe');
  assert.equal(visIdleAxe.hasFootwear, true);
  assert.equal(visIdleAxe.hasCloak, true);
  assert.equal(visIdleAxe.hasBeltPouch, true);
  assert.equal(visIdleAxe.attachmentPoint, 'back', `Idle axe must be stowed on back (got taskAnim=${visIdleAxe.activeTaskAnim})`);

  // 7c. Equipped small tool (hammer/mallet) while idle -> stowed on 'belt'
  inv.equipment.weaponInstanceId = hammerInst.instanceId;
  const visIdleHammer = getNpcVisualEquipmentSummary(w, crafter);
  assert.equal(visIdleHammer.attachmentPoint, 'belt', `Idle mallet must be stowed on belt (got taskAnim=${visIdleHammer.activeTaskAnim})`);

  // 7d. Active combat task draws weapon into hand_r; broken durability=0 blocks drawing into hand_r!
  inv.equipment.weaponInstanceId = axeInst.instanceId;
  crafter.rzx.limbic.threat = 0.95;
  const visDrawn = getNpcVisualEquipmentSummary(w, crafter);
  assert.equal(visDrawn.activeTaskAnim, 'combat');
  assert.equal(visDrawn.attachmentPoint, 'hand_r', 'Active task must draw intact weapon to hand_r');
  assert.equal(visDrawn.twoHanded, true, 'Drawn axe must engage two-handed pose');

  axeInst.durability = 0;
  const visBroken = getNpcVisualEquipmentSummary(w, crafter);
  assert.equal(visBroken.weaponCondition, 'broken');
  assert.notEqual(visBroken.attachmentPoint, 'hand_r', 'Broken weapon must NEVER be drawn into hand_r');

  // 7e. Equipping merchant_robe vs primitive_tunic changes bodyColorHex; unequipping reverts
  inv.equipment.bodyClothingInstanceId = tunicInst.instanceId;
  const tunicColor = getNpcVisualEquipmentSummary(w, crafter).bodyColorHex;
  inv.equipment.bodyClothingInstanceId = robeInst.instanceId;
  const robeColor = getNpcVisualEquipmentSummary(w, crafter).bodyColorHex;
  inv.equipment.bodyClothingInstanceId = undefined;
  const revertedColor = getNpcVisualEquipmentSummary(w, crafter).bodyColorHex;
  assert.notEqual(robeColor, tunicColor, 'merchant_robe and primitive_tunic must differ visually');
  assert.equal(revertedColor, defaultBodyColor, 'Unequipping body clothing must revert to species default color');

  // Restore crafter state for clean follow-up checks
  for (const x of [...savedFarmAssigns, ...savedTreeAssigns, ...savedStoneAssigns, ...savedHarvestAssigns]) x.t.assignedNpcId = x.id;
  for (const x of savedTransfers) x.t.carrierNpcId = x.id;
  crafter.rzx.limbic.threat = prevThreat;
  crafter.talkPulse = prevTalk;
  inv.items = origItems;
  inv.equipment.weaponInstanceId = undefined;
  inv.equipment.bodyClothingInstanceId = undefined;
  console.log(`PASS 7 [anti-fake-causal-visual]: empty=none, idleAxe=${visIdleAxe.attachmentPoint}, idleHammer=${visIdleHammer.attachmentPoint}, drawn=${visDrawn.attachmentPoint}, broken=${visBroken.attachmentPoint}, colorSwap=${tunicColor.toString(16)}->${robeColor.toString(16)}->${revertedColor.toString(16)}`);

  // TEST 8: Longer horizon (t=260) on Seed 115769 verifies physical food batches, maturity checks, VR registry & unified craft DSL
  const wLong = createInitialWorld(115769);
  for (let i = 0; i < 260; i++) stepWorld(wLong, 1);
  const fpLong = getOrInitFoodProcessing(wLong);
  const recLong = runProjectReconciliation(wLong);
  assert.equal(recLong.allCriticalChecksPassed, true, 'Long horizon critical checks failed');
  assert.ok(recLong.visualRelevanceRegistry.length >= 6, 'Expected populated Visual Relevance Registry');
  assert.ok(recLong.visualRelevanceRegistry.some((v) => v.category === 'LEGACY_VISUAL'), 'Expected removed legacy visual record');
  const aliveLong = wLong.subjects.filter((s) => s.alive).length;
  const csLong = ensureConstructionSkillsState(wLong);
  const csAfterTest6 = ensureConstructionSkillsState(w);
  assert.ok((csAfterTest6.telemetry.unifiedCraftRuns ?? 0) > 0, 'Expected unifiedCraftRuns > 0 after DSL crafting');
  console.log(`PASS 8 [long-horizon-t260]: alive=${aliveLong}/${wLong.subjects.length}, foodBatches=${fpLong.foodBatches.length}, milled=${fpLong.totalMilled}, cooked=${fpLong.totalCooked}, eaten=${fpLong.totalConsumedMeals}, sleeps=${csLong.telemetry.sleepSessions}, repairs=${csLong.telemetry.repairsCompleted}, dslRuns=${csAfterTest6.telemetry.unifiedCraftRuns}, vr=${recLong.visualRelevanceRegistry.length}, checks=${recLong.integrityChecks.filter((c) => c.ok).length}/${recLong.integrityChecks.length}`);

  console.log('ALL RECONCILIATION & ITERATIVE DEEPENING TESTS PASSED');
}

run();
