import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialWorld, deserializeWorld, launchExpedition, serializeWorld, stepWorld } from './world';
import {
  applyLocalizedCombatInjury,
  buildCivilizationReconstructionSnapshot,
  classifyLifeStage,
  classifyPopulationCategories,
  createNpcAgeProfile,
  dispatchPhysicalRelayChain,
  ensureCivilizationState,
  ensureInjuryState,
  evaluateIndividualMigration,
  getFunctionalBodyPenalties,
  handleSettlementCollapse,
  proposeTreatment,
  startOrganicSettlementFounding,
  stepAgeAndBiology,
  stepAutonomousExpeditionsCycle,
  stepFoundingEfforts,
  stepHealthRecoveryAndTreatments,
  stepPhysicalRelayChains,
  stepSettlementLifecycleAndInfra,
  transmitCulturalMemeWithAge,
} from './civilizationReconstruction';
import { ensureSettlementEconomy, executeCraftRecipe } from './settlementEconomy';
import { ITEM_CATALOG, validateCatalogDependencies } from './settlementCatalogs';
import { resolveBalancedCombatExchange } from './survivalAndCombat';
import { ensureWorldAutonomyState } from './worldAutonomyRework';

test('1. Age & species biology: smooth growth, cognitive receptivity, aging preserves skills', () => {
  const w = createInitialWorld(115769);
  const child = w.subjects[0];
  const elder = w.subjects[1];
  const civ = ensureCivilizationState(w);
  civ.ageProfiles[child.id] = createNpcAgeProfile('human', 8, w.tick);
  civ.ageProfiles[elder.id] = createNpcAgeProfile('human', 64, w.tick);
  const elfAdult = createNpcAgeProfile('elf', 64, w.tick);
  const orcElder = createNpcAgeProfile('orc', 45, w.tick);

  // Species-specific life stages
  assert.equal(civ.ageProfiles[child.id].stage, 'child');
  assert.equal(civ.ageProfiles[elder.id].stage, 'elder');
  assert.equal(elfAdult.stage, 'adolescent');
  assert.equal(orcElder.stage, 'elder');

  // Child biological limitations & higher cognitive plasticity/stimulus sensitivity
  assert.ok(civ.ageProfiles[child.id].body.strengthMult < civ.ageProfiles[elder.id].body.strengthMult);
  assert.ok(civ.ageProfiles[child.id].cognitive.stimulusSensitivity > civ.ageProfiles[elder.id].cognitive.stimulusSensitivity);
  assert.ok(civ.ageProfiles[child.id].cognitive.learningPlasticity > civ.ageProfiles[elder.id].cognitive.learningPlasticity);
  assert.ok(civ.ageProfiles[elder.id].cognitive.beliefStability > civ.ageProfiles[child.id].cognitive.beliefStability);

  // Cultural meme transmission requires proximity & doesn't auto-copy
  elder.experience.forage = 0.85;
  child.experience.forage = 0.1;
  child.pos = { x: elder.pos.x + 5, z: elder.pos.z };
  const learnRes = transmitCulturalMemeWithAge(w, elder, child, 'forage', 'teach');
  assert.equal(learnRes.learned, true);
  assert.ok(child.experience.forage > 0.1 && child.experience.forage < 0.85);

  // Aging preserves accumulated skills
  const prevSkill = elder.experience.forage;
  for (let i = 0; i < 40; i++) stepAgeAndBiology(w, 10);
  assert.equal(elder.experience.forage, prevSkill);
  assert.equal(classifyLifeStage('human', 10), 'child');
});

test('2. Distributed population, settlement collapse resilience, migration & organic founding', () => {
  const w = createInitialWorld(4201);
  const hub = w.hubs[0];
  const residents = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  assert.ok(residents.length >= 2);
  const beforeAlive = w.subjects.filter((s) => s.alive).length;

  // Collapse NEVER kills affiliated living NPCs!
  const displacedCount = handleSettlementCollapse(w, hub, 'пожар и разрушение');
  assert.equal(displacedCount, residents.length);
  assert.equal(w.subjects.filter((s) => s.alive).length, beforeAlive);

  const pop = classifyPopulationCategories(w);
  assert.ok(pop.byCategory.displaced >= residents.length);

  // Displaced NPC physically joins a surviving hub when reaching it (no free teleport)
  const survHub = w.hubs.find((h) => h.id !== hub.id && (h.factionId === residents[0].factionId)) ?? w.hubs[1];
  const npc = residents[0];
  npc.pos = { x: survHub.pos.x + 12, z: survHub.pos.z };
  const joinEv = evaluateIndividualMigration(w, npc);
  assert.ok(joinEv);
  assert.equal(joinEv!.kind, 'join');
  assert.equal(npc.homeHubId, survHub.id);

  // Organic settlement founding progresses physically without instant buildings
  const founders = w.subjects.filter((s) => s.alive).slice(0, 3);
  for (const f of founders) f.pos = { x: 400, z: 400 };
  const eff = startOrganicSettlementFounding(w, founders, { x: 405, z: 405 }, 'новые земли');
  assert.ok(eff);
  const hubsBefore = w.hubs.length;
  for (let i = 0; i < 12; i++) stepFoundingEfforts(w);
  assert.equal(eff!.stage, 'established');
  assert.equal(w.hubs.length, hubsBefore + 1);
});

test('3. Autonomous expeditions: proposal, launch & rejection telemetry + loss-of-contact', () => {
  const w = createInitialWorld(115769);
  const civ = ensureCivilizationState(w);
  w.hubs[0].stores.grain = 80;
  stepAutonomousExpeditionsCycle(w, (st, hId, tPos, nm, mType, opts) =>
    launchExpedition(st, hId, tPos, nm, undefined, 'autonomous', undefined, mType, { reason: opts?.reason }),
  );
  assert.ok(civ.telemetry.autonomousExpeditionsProposed >= 1);
  assert.ok(civ.telemetry.autonomousExpeditionsLaunched >= 1 || civ.telemetry.autonomousExpeditionsRefused >= 1);

  // Loss of contact detaches far expedition autonomously instead of killing members
  const exp = w.expeditions[0];
  if (exp) {
    exp.distance = 260;
    exp.status = 'traveling';
    const origin = w.hubs.find((h) => h.id === exp.originHubId)!;
    civ.hubLifecycle[origin.id] = { status: 'abandoned', emptyTicks: 100, peakPop: 5 };
    stepAutonomousExpeditionsCycle(w, (st, hId, tPos, nm, mType, opts) =>
      launchExpedition(st, hId, tPos, nm, undefined, 'autonomous', undefined, mType, { reason: opts?.reason }),
    );
    assert.ok(civ.telemetry.expeditionsAutonomousDetach >= 1);
  }
});

test('4. Settlement lifecycle (abandoned -> archived) & physical repair/dismantle', () => {
  const w = createInitialWorld(4201);
  const civ = ensureCivilizationState(w);
  const wa = ensureWorldAutonomyState(w);
  const se = ensureSettlementEconomy(w);
  const proj = se.projects[0];
  const hub = w.hubs.find((h) => h.id === proj.hubId)!;
  hub.stores.timber = 10;

  wa.buildingStates[proj.projectId] = {
    projectId: proj.projectId,
    hubId: hub.id,
    buildingType: proj.buildingType,
    speciesStyle: 'human',
    constructionQuality: 0.9,
    structuralIntegrity: 0.35,
    materialDurability: 1,
    status: 'damaged',
    maintenance: { lastMaintenanceTick: 0, maintenanceCount: 0, toolsUsed: 0, materialsSpent: {} },
    decay: { weatherExposure: 0.3, usageIntensity: 0.5, abandonmentDuration: 0, decayRate: 0.01, remainingLifetime: 30 },
    infected: false,
  };
  const worker = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  worker.pos = { x: proj.location.x + 2, z: proj.location.z };
  stepSettlementLifecycleAndInfra(w);
  stepSettlementLifecycleAndInfra(w);
  stepSettlementLifecycleAndInfra(w);
  assert.ok(civ.telemetry.infraRepairsDone >= 1);
  assert.ok(wa.buildingStates[proj.projectId].structuralIntegrity > 0.35);

  // Empty hub transitions cleanly through lifecycle -> archive preserving history
  const ghostHub = w.hubs[w.hubs.length - 1];
  for (const s of w.subjects) {
    if (s.homeHubId === ghostHub.id) s.homeHubId = w.hubs[0].id;
  }
  ghostHub.stores.timber = 0;
  ghostHub.stores.stone = 0;
  ghostHub.stores.grain = 0;
  for (let i = 0; i < 270; i++) stepSettlementLifecycleAndInfra(w);
  assert.ok(civ.archivedHubs.some((a) => a.hubId === ghostHub.id));
});

test('5. Physical messenger relay chain: existing NPC only, no teleport, distortion & delivery', () => {
  const w = createInitialWorld(4201);
  const startCount = w.subjects.length;
  const leader = w.subjects[0];
  const recipient = w.subjects[2];
  recipient.pos = { x: leader.pos.x + 80, z: leader.pos.z };
  const msg = dispatchPhysicalRelayChain(w, leader, recipient.id, 'срочное подкрепление');
  assert.ok(msg);
  assert.equal(w.subjects.length, startCount, 'Must NEVER spawn a fake courier NPC!');
  const carrier = w.subjects.find((s) => s.id === msg!.currentCarrierId)!;
  carrier.rzx.limbic.arousal = 0.8;
  carrier.pos = { x: recipient.pos.x + 6, z: recipient.pos.z };
  stepPhysicalRelayChains(w);
  assert.equal(msg!.status, 'delivered');
  assert.equal(msg!.distorted, true);
});

test('6. Smithy catalog integrity, weapon/armor combat balance, localized injuries & healing', () => {
  const catCheck = validateCatalogDependencies();
  assert.equal(catCheck.ok, true, catCheck.errors.join('; '));
  assert.ok(ITEM_CATALOG.plate_armor && ITEM_CATALOG.iron_dagger && ITEM_CATALOG.iron_helmet);

  // Combat balance: unarmed < weapon; plate armor substantially protects
  const unarmed = resolveBalancedCombatExchange({
    attackerSpecies: 'human',
    defenderSpecies: 'human',
    attackerIntegrity: 1,
    defenderIntegrity: 1,
    attackerEnergy: 1,
    defenderEnergy: 1,
    attackerUnarmed: true,
    defenderUnarmed: true,
    seed: 123,
  });
  const armedVsNaked = resolveBalancedCombatExchange({
    attackerSpecies: 'human',
    defenderSpecies: 'human',
    attackerIntegrity: 1,
    defenderIntegrity: 1,
    attackerEnergy: 1,
    defenderEnergy: 1,
    attackerWeaponDamage: 14,
    attackerUnarmed: false,
    defenderUnarmed: true,
    defenderArmorBonus: 0,
    seed: 123,
  });
  const armedVsPlate = resolveBalancedCombatExchange({
    attackerSpecies: 'human',
    defenderSpecies: 'human',
    attackerIntegrity: 1,
    defenderIntegrity: 1,
    attackerEnergy: 1,
    defenderEnergy: 1,
    attackerWeaponDamage: 14,
    attackerUnarmed: false,
    defenderUnarmed: true,
    defenderArmorBonus: 0.52,
    seed: 123,
  });
  assert.ok(unarmed.rawDamageToDefender < armedVsNaked.rawDamageToDefender * 0.35);
  assert.ok(armedVsPlate.rawDamageToDefender < armedVsNaked.rawDamageToDefender * 0.65);

  // Localized injury reduces arm/leg functionality
  const w = createInitialWorld(4201);
  const victim = w.subjects[0];
  const healer = w.subjects[1];
  const healthyPen = getFunctionalBodyPenalties(w, victim.id);
  applyLocalizedCombatInjury(w, victim, 0.55, { hitLocation: 'right_arm', isWeapon: true });
  const hurtPen = getFunctionalBodyPenalties(w, victim.id);
  assert.ok(hurtPen.workMult < healthyPen.workMult);

  // Universal treatment lifecycle (NPC-to-NPC)
  healer.pos = { x: victim.pos.x + 3, z: victim.pos.z };
  victim.integrity = 0.5;
  const tc = proposeTreatment(w, victim, healer, 'bandage', 'right_arm');
  assert.ok(tc);
  for (let i = 0; i < 10; i++) stepHealthRecoveryAndTreatments(w, 1);
  assert.equal(tc!.status, 'completed');
  assert.ok(victim.integrity > 0.5);

  // Undead does NOT biologically regenerate — uses separate repair model
  const undead = w.subjects[2];
  undead.species = 'undead';
  undead.integrity = 0.5;
  const uCiv = ensureCivilizationState(w);
  uCiv.ageProfiles[undead.id] = createNpcAgeProfile('undead', 20, w.tick);
  ensureInjuryState(uCiv, undead.id).parts.torso = 0.3;
  stepHealthRecoveryAndTreatments(w, 1);
  assert.equal(undead.integrity, 0.5, 'Undead must NOT biologically regenerate without repair!');

  // Crafting sanity check (shield recipe exists and runs physically)
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs.find((h) => h.id === victim.homeHubId)!;
  hub.stores.timber = 20;
  const axeItem = se.inventories[victim.id]?.items;
  void axeItem;
  const res = executeCraftRecipe(w, victim, hub, 'craft_wooden_club');
  assert.equal(res.ok, true);
});

test('7. Long-horizon live smoke, Observatory snapshot & save/load migration roundtrip', () => {
  const w = createInitialWorld(115769);
  for (let i = 0; i < 140; i++) stepWorld(w, 1);
  const snap = buildCivilizationReconstructionSnapshot(w);
  assert.ok(snap.population.totalAlive > 0);
  assert.ok(snap.settlements.active > 0);
  assert.ok(snap.population.byAgeStage.adult + snap.population.byAgeStage.young_adult > 0);

  const raw = serializeWorld(w);
  const loaded = deserializeWorld(raw);
  assert.ok(loaded);
  const loadedSnap = buildCivilizationReconstructionSnapshot(loaded!);
  assert.equal(loadedSnap.population.totalAlive, snap.population.totalAlive);
});
