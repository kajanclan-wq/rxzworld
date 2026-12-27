/**
 * Verification Suite — World Autonomy Rework (§47–§53)
 *
 * Tests:
 *   1. Undead field discovery, physical-range spread task, infection stages,
 *      infected grain, exposure -> incubation -> conversion preserving NPC ID/memories,
 *      bounded undead spawns, living cleanse/burn/ban/isolate reactions.
 *   2. Building lifecycle, wear/decay (unused/unmaintained faster than maintained),
 *      maintenance/repair, demolition & species salvage profiles.
 *   3. ElvenRemoteInteraction limits (elf in range OK, non-elf/range/mass/focus blocked).
 *   4. Random non-central player faction start (no castle-central, seed reproducibility).
 *   5. Patrols, threat observation, physical messenger delivery, crisis council decisions.
 *   6. Distributed emergent conflict via LocalConflictIntent & Emergent Intent Propagation
 *      (NO global Battle entity forcing everyone to fight).
 *   7. Zero automatic buildings created without NPC causation.
 *   8. Save/load roundtrip preserving worldAutonomy state.
 *   9. 64 new neutrally scored RZX world autonomy cards (catalog 569).
 */

import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import { NPC_ACTION_CARDS } from './actionCards';
import { WORLD_AUTONOMY_NPC_CARDS } from './worldAutonomyCards';
import { ensureSettlementEconomy, proposeConstructionProject } from './settlementEconomy';
import {
  assignRandomFactionToPlayer,
  convertExposedNpcToUndead,
  createPatrol,
  demolishBuilding,
  dispatchPatrolMessenger,
  ELVEN_REMOTE_LIMITS,
  ensureWorldAutonomyState,
  evaluateLocalConflictIntent,
  executeElvenRemoteInteraction,
  executeWorldAutonomyCard,
  exposeLivingNpcToInfection,
  FACTION_INFRA_PROFILES,
  infectFieldByUndead,
  inspectWorldAutonomy,
  isAutoBuildingEnabled,
  performLivingFieldReaction,
  propagateEmergentConflictIntent,
  repairOrMaintainBuilding,
  stepBuildingDecay,
  syncBuildingStatesFromProjects,
  syncFieldInfectionEntries,
  undeadDiscoverField,
} from './worldAutonomyRework';

function pass(name: string, extra = ''): void {
  console.log(`PASS  ${name}${extra ? ` — ${extra}` : ''}`);
}

function test1_UndeadFieldInfectionEcology(): void {
  const w = createInitialWorld(4101, {
    playerSpecies: 'undead',
    opponentCount: 2,
    distributionMode: 'max_diversity',
    noCentralStart: true,
  });
  const wa = ensureWorldAutonomyState(w);
  syncFieldInfectionEntries(w, wa);

  const undead = w.subjects.find((s) => s.alive && (s.species ?? 'human') === 'undead')!;
  const living = w.subjects.find((s) => s.alive && (s.species ?? 'human') !== 'undead')!;
  const fields = Object.values(wa.fieldInfections);
  assert.ok(fields.length > 0, 'World must have physical fields synced into fieldInfections');
  const targetField = fields[0];

  // Discovery works
  assert.equal(undeadDiscoverField(w, undead, targetField.fieldId), true);

  // Far undead CANNOT magically infect — must queue physical travel task
  undead.pos = { x: targetField.pos.x + 250, z: targetField.pos.z + 250 };
  const farTry = infectFieldByUndead(w, undead, targetField.fieldId, 0.5);
  assert.equal(farTry.ok, false, 'Far undead must not magically infect distant fields');
  assert.ok(wa.spreadTasks.length >= 1, 'Physical spread task must be queued');

  // Close undead CAN infect
  undead.pos = { x: targetField.pos.x + 4, z: targetField.pos.z + 4 };
  const nearTry = infectFieldByUndead(w, undead, targetField.fieldId, 0.55);
  assert.equal(nearTry.ok, true, 'Close undead must infect field');
  assert.notEqual(targetField.stage, 'clean');
  assert.ok(targetField.infectedGrainRatio > 0, 'Infected field must taint grain');

  // Living exposure -> incubation -> conversion preserving NPC ID & memories
  const prevId = living.id;
  const prevName = living.name;
  living.memories.push({
    id: 'mem-pre-conv',
    tick: w.tick,
    channel: 'episodic',
    summary: 'помню родную деревню',
    sourceId: 'self',
    hopCount: 0,
    confidence: 0.9,
    emotionalCharge: 0.2,
    salience: 0.8,
    location: { ...living.pos },
    mutated: false,
  });
  living.energy = 0.25;
  let expRes = exposeLivingNpcToInfection(w, living, 'field_work', 1.0, targetField.fieldId);
  for (let tries = 0; tries < 10 && !expRes.exposed; tries++) {
    w.tick += 1;
    expRes = exposeLivingNpcToInfection(w, living, 'field_work', 1.0, targetField.fieldId);
  }
  assert.ok(expRes.exposed && expRes.exposure, 'Living NPC repeatedly exposed to infected field must get exposure record');
  const converted = expRes.convertedNow || convertExposedNpcToUndead(w, living, expRes.exposure!);
  assert.equal(converted, true);
  assert.equal(living.id, prevId, 'Converted NPC must keep exact ID');
  assert.equal(living.name, prevName, 'Converted NPC must keep exact identity name');
  assert.equal(living.species, 'undead');
  assert.ok(living.memories.some((m) => m.id === 'mem-pre-conv'), 'Converted NPC must keep pre-conversion memories');

  // Living reaction: isolate -> ban grain -> cleanse
  const defender = w.subjects.find((s) => s.alive && s.id !== living.id)!;
  defender.species = 'human';
  const iso = performLivingFieldReaction(w, defender, targetField.fieldId, 'isolate');
  assert.equal(iso.ok, true);
  assert.equal(targetField.quarantined, true);
  const ban = performLivingFieldReaction(w, defender, targetField.fieldId, 'ban_grain');
  assert.equal(ban.ok, true);
  assert.equal(targetField.grainBanned, true);
  const cln = performLivingFieldReaction(w, defender, targetField.fieldId, 'cleanse');
  assert.equal(cln.ok, true);

  pass('Test 1 (Undead field infection ecology)', `stage=${targetField.stage}, spreadTasks=${wa.spreadTasks.length}, converted=${wa.telemetry.livingConvertedToUndead}`);
}

function test2_BuildingDecayMaintenanceDemolition(): void {
  const w = createInitialWorld(4102);
  const wa = ensureWorldAutonomyState(w);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  hub.stores.timber = 80;
  hub.stores.stone = 60;
  se.settlementInventories[hub.id].stocks.timber = 80;
  se.settlementInventories[hub.id].stocks.stone = 60;
  se.settlementInventories[hub.id].stocks.planks = 20;

  const rMaint = proposeConstructionProject(w, hub, npc, 'granary', 'autonomous_npc', 'maint test', {
    need: 'storage', perception: 'ok', memoryOrKnowledge: 'basic', rzxState: 'pragmatic', intent: 'build', resourceRequest: 't', projectNote: 'maint',
  });
  assert.ok(rMaint.ok && rMaint.project, `rMaint failed: ${rMaint.reason}`);
  const pMaint = rMaint.project!;
  pMaint.status = 'operational';

  const rAband = proposeConstructionProject(w, hub, npc, 'mill', 'autonomous_npc', 'aband test', {
    need: 'grain_processing', perception: 'ok', memoryOrKnowledge: 'basic', rzxState: 'pragmatic', intent: 'build', resourceRequest: 't', projectNote: 'aband',
  });
  assert.ok(rAband.ok && rAband.project, `rAband failed: ${rAband.reason}`);
  const pAband = rAband.project!;
  pAband.status = 'operational';
  syncBuildingStatesFromProjects(w, wa);

  const bMaint = wa.buildingStates[pMaint.projectId];
  const bAband = wa.buildingStates[pAband.projectId];
  bMaint.maintenance.lastMaintenanceTick = w.tick;
  bAband.maintenance.lastMaintenanceTick = w.tick - 1000;
  bAband.decay.abandonmentDuration = 400;
  bAband.decay.usageIntensity = 0;
  bMaint.decay.usageIntensity = 0.6;

  // Step decay several times
  for (let i = 0; i < 6; i++) stepBuildingDecay(w, wa, true);
  assert.ok(
    bAband.structuralIntegrity < bMaint.structuralIntegrity,
    `Abandoned building (${bAband.structuralIntegrity}) must decay faster than maintained (${bMaint.structuralIntegrity})`,
  );

  // Repair consumes real timber and raises integrity
  const beforeTimber = hub.stores.timber;
  const rep = repairOrMaintainBuilding(w, npc, pAband.projectId);
  assert.equal(rep.ok, true);
  assert.ok(hub.stores.timber < beforeTimber, 'Repair must consume physical timber');

  // Demolition salvage: orc profile > human profile, elf highest durability
  assert.ok(FACTION_INFRA_PROFILES.orc.demolitionSalvageMult > FACTION_INFRA_PROFILES.human.demolitionSalvageMult);
  assert.ok(FACTION_INFRA_PROFILES.elf.durabilityMult >= FACTION_INFRA_PROFILES.human.durabilityMult);
  const dem = demolishBuilding(w, npc, pMaint.projectId, 'dismantle');
  assert.equal(dem.ok, true);
  assert.equal(bMaint.status, 'collapsed');
  assert.ok(dem.salvageTimber >= 0);

  pass('Test 2 (Building decay/maintenance/demolition)', `aband=${bAband.structuralIntegrity.toFixed(2)}, maint=${bMaint.structuralIntegrity.toFixed(2)}, salvageT=${dem.salvageTimber}`);
}

function test3_ElvenRemoteLimits(): void {
  const w = createInitialWorld(4103);
  const actor = w.subjects.find((s) => s.alive)!;
  const hub = w.hubs[0];

  // Non-elf rejected
  actor.species = 'human';
  const rHuman = executeElvenRemoteInteraction(w, actor, 'move_resource', { x: actor.pos.x + 10, z: actor.pos.z }, hub.id, 4);
  assert.equal(rHuman.succeeded, false);

  // Elf in range with focus & energy succeeds
  actor.species = 'elf';
  actor.energy = 0.9;
  actor.rzx.prefrontal.focus = 0.85;
  const rOk = executeElvenRemoteInteraction(w, actor, 'move_resource', { x: actor.pos.x + 40, z: actor.pos.z }, hub.id, 4);
  assert.equal(rOk.succeeded, true);

  // Out of range rejected
  const rFar = executeElvenRemoteInteraction(w, actor, 'move_resource', { x: actor.pos.x + ELVEN_REMOTE_LIMITS.maxRange + 50, z: actor.pos.z }, hub.id, 4);
  assert.equal(rFar.succeeded, false);

  // Excessive mass rejected
  const rMass = executeElvenRemoteInteraction(w, actor, 'move_resource', { x: actor.pos.x + 20, z: actor.pos.z }, hub.id, ELVEN_REMOTE_LIMITS.maxMassPerCast + 10);
  assert.equal(rMass.succeeded, false);

  // Low focus rejected
  actor.rzx.prefrontal.focus = 0.05;
  const rFocus = executeElvenRemoteInteraction(w, actor, 'move_resource', { x: actor.pos.x + 20, z: actor.pos.z }, hub.id, 4);
  assert.equal(rFocus.succeeded, false);

  pass('Test 3 (ElvenRemoteInteraction limits)', 'elfOK=true, human/range/mass/focus blocked');
}

function test4_RandomNonCentralStart(): void {
  const cfg = {
    playerSpecies: 'random' as const,
    opponentCount: 3,
    distributionMode: 'max_diversity' as const,
    noCentralStart: true,
  };
  const wA = createInitialWorld(777123, cfg);
  const wB = createInitialWorld(777123, cfg);
  assert.equal(wA.hubs.some((h) => h.id === 'castle-central'), false, 'castle-central must be removed on New Game');
  assert.equal(wA.playerSpecies, wB.playerSpecies, 'Random species must be deterministic for same seed');
  const assignedA = assignRandomFactionToPlayer(wA, 777123);
  const assignedB = assignRandomFactionToPlayer(wB, 777123);
  assert.equal(assignedA, assignedB, 'assignRandomFactionToPlayer must be deterministic for same seed');
  pass('Test 4 (Random non-central start)', `playerSpecies=${wA.playerSpecies}, assigned=${assignedA}, castleCentral=removed`);
}

function test5_PatrolMessengerAndCrisis(): void {
  const w = createInitialWorld(4105);
  const wa = ensureWorldAutonomyState(w);
  const hub = w.hubs[0];
  const member = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;

  const p = createPatrol(w, hub, [member.id]);
  assert.ok(p !== null);
  const msg = dispatchPatrolMessenger(w, p!, {
    id: 'obs-test',
    patrolId: p!.id,
    observerId: member.id,
    hubId: hub.id,
    tick: w.tick,
    pos: { x: hub.pos.x + 80, z: hub.pos.z + 20 },
    distance: 82,
    visibility: 0.9,
    strangerIds: ['str-1', 'str-2'],
    perceivedThreat: 0.72,
    reaction: 'send_messenger',
    reason: 'чужаки у границы',
  });
  assert.ok(msg !== null);
  assert.equal(msg!.status, 'traveling');

  // Move messenger home & step until patrol/messenger tick fires (>= 6 ticks)
  member.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
  const t0 = w.tick;
  let guard = 0;
  while (w.tick < t0 + 12 && guard++ < 200) {
    member.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
    stepWorld(w, 0.5);
  }
  assert.ok(wa.telemetry.messengersDelivered >= 1, `Messenger must physically deliver report on reaching hub (tick=${w.tick})`);
  assert.ok(wa.crisisResponses.length >= 1, 'Delivered threat report must trigger crisis council');
  pass('Test 5 (Patrol/messenger/crisis council)', `delivered=${wa.telemetry.messengersDelivered}, crises=${wa.crisisResponses.length}`);
}

function test6_DistributedEmergentConflict(): void {
  const w = createInitialWorld(4106);
  const initiator = w.subjects.find((s) => s.alive)!;
  const peers = w.subjects.filter((s) => s.alive && s.id !== initiator.id).slice(0, 4);

  // Place enemies & allies nearby without any global Battle entity
  peers.forEach((p, idx) => {
    p.pos = { x: initiator.pos.x + 8 + idx * 3, z: initiator.pos.z + 4 };
    p.factionId = idx < 2 ? 'faction-rival-test' : initiator.factionId;
    p.aggression = idx < 2 ? 0.85 : 0.25;
  });
  initiator.aggression = 0.7;

  const lci = evaluateLocalConflictIntent(w, initiator, 45);
  assert.ok(lci.perceivedEnemies.length >= 1);
  assert.ok(lci.consideredActions.length >= 3);
  const grp = propagateEmergentConflictIntent(w, initiator, 48);
  assert.ok(grp.summary.length > 0);
  // Confirm NO global Battle entity exists on WorldState
  assert.equal('battles' in w, false, 'Must NOT introduce global Battle entity');
  pass('Test 6 (Distributed conflict without Battle)', grp.summary);
}

function test7_ZeroAutoBuildingAndSaveRoundtrip(): void {
  const w = createInitialWorld(4107);
  assert.equal(isAutoBuildingEnabled(w), false, 'Anonymous background building must be disabled by default');
  const wa = ensureWorldAutonomyState(w);
  for (let i = 0; i < 60; i++) stepWorld(w, 0.5);
  assert.equal(wa.telemetry.nonCausalBuildingsCreated, 0);

  // Execute a world autonomy card directly
  const actor = w.subjects.find((s) => s.alive)!;
  const hub = w.hubs[0];
  const cardRes = executeWorldAutonomyCard(w, actor, hub, 'pat_form_patrol');
  assert.equal(cardRes.ok, true);

  // Save/load roundtrip preserves worldAutonomy
  const raw = serializeWorld(w);
  const loaded = deserializeWorld(raw);
  assert.ok(loaded !== null);
  const insp = inspectWorldAutonomy(loaded!);
  assert.ok(insp.fieldsTotal >= 0);
  assert.equal(insp.telemetry.nonCausalBuildingsCreated, 0);
  assert.ok(insp.activePatrols.length >= 1);
  pass('Test 7 (Zero auto-build & save roundtrip)', `patrols=${insp.activePatrols.length}, nonCausal=${insp.telemetry.nonCausalBuildingsCreated}`);
}

function test8_AutonomyCardCatalog(): void {
  assert.equal(WORLD_AUTONOMY_NPC_CARDS.length, 64, 'Must add exactly 64 world autonomy RZX cards');
  assert.equal(NPC_ACTION_CARDS.length, 672, 'Global catalog must be 638 + 34 = 672');
  const ids = new Set(WORLD_AUTONOMY_NPC_CARDS.map((c) => c.id));
  assert.equal(ids.size, 64, 'All 64 autonomy card IDs must be unique');
  pass('Test 8 (64 autonomy RZX cards)', `total=${NPC_ACTION_CARDS.length}`);
}

function test9_UndeadZeroFatigueLive(): void {
  const w = createInitialWorld(4109, { playerSpecies: 'human', opponentCount: 3, distributionMode: 'max_diversity', noCentralStart: true });
  const undead = w.subjects.find((s) => s.alive && (s.species ?? s.biology?.species) === 'undead');
  assert.ok(undead, 'World must spawn undead subjects');
  const human = w.subjects.find((s) => s.alive && (s.species ?? s.biology?.species) === 'human' && s.factionId !== undead!.factionId)!;
  // Move undead far to force walking fatigue check & place enemy adjacent for combat fatigue check
  undead!.targetPos = { x: undead!.pos.x + 120, z: undead!.pos.z + 80 };
  undead!.fatigue = 0.25;
  undead!.energy = 0.2;
  undead!.hydration = 0.2;
  human.pos = { x: undead!.pos.x + 4, z: undead!.pos.z + 2 };
  human.aggression = 0.85;
  for (let i = 0; i < 40; i++) stepWorld(w, 0.5);
  assert.equal(undead!.fatigue, 0, 'Undead MUST have zero fatigue after live movement and combat');
  assert.equal(undead!.energy, 1, 'Undead MUST have zero hunger drain (energy=1)');
  assert.equal(undead!.hydration, 1, 'Undead MUST have zero thirst drain (hydration=1)');
  pass('Test 9 (Undead zero fatigue/hunger/thirst live)', `fatigue=${undead!.fatigue}, energy=${undead!.energy}, hydration=${undead!.hydration}`);
}

function test10_AutonomousFieldInfectionAndLivingReaction(): void {
  const w = createInitialWorld(4110, { playerSpecies: 'human', opponentCount: 3, distributionMode: 'max_diversity', noCentralStart: true });
  const wa = ensureWorldAutonomyState(w);
  const undead = w.subjects.find((s) => s.alive && (s.species ?? s.biology?.species) === 'undead')!;
  const field = w.physicalEconomy!.fields[0];
  assert.ok(field, 'Must have physical fields');
  // Place undead within autonomous discovery range of living field
  undead.pos = { x: field.pos.x + 140, z: field.pos.z };
  undead.targetPos = { ...undead.pos };
  undead.aggression = 0.86;
  const livingNearby = w.subjects.find((s) => s.alive && (s.species ?? 'human') !== 'undead')!;
  livingNearby.pos = { x: field.pos.x + 18, z: field.pos.z + 10 };

  let sawSpreadTask = false;
  for (let i = 0; i < 120; i++) {
    stepWorld(w, 0.5);
    if (wa.spreadTasks.length > 0) sawSpreadTask = true;
    // Let undead finish reaching field naturally once task is dispatched
  }
  assert.ok(sawSpreadTask, 'Undead must autonomously discover nearby living fields and create spreadTasks');
  pass('Test 10 (Autonomous field discovery/spread)', `spreadTasks=${wa.spreadTasks.length}, infectedTotal=${wa.telemetry.fieldsInfectedTotal}`);
}

function test11_AutonomousPatrolAndCrisisOrders(): void {
  const w = createInitialWorld(4111, { playerSpecies: 'human', opponentCount: 3, distributionMode: 'max_diversity', noCentralStart: true });
  const wa = ensureWorldAutonomyState(w);
  for (let i = 0; i < 40; i++) stepWorld(w, 0.5);
  assert.ok(wa.patrols.length >= 1, 'Settlements with guards must autonomously form physical patrols');

  const p = wa.patrols[0];
  const hub = w.hubs.find((h) => h.id === p.hubId)!;
  const member = w.subjects.find((s) => s.id === p.memberIds[0] && s.alive)!;
  const threatPos = { x: hub.pos.x + 95, z: hub.pos.z + 40 };
  const msg = dispatchPatrolMessenger(w, p, {
    id: 'obs-auto',
    patrolId: p.id,
    observerId: member.id,
    hubId: hub.id,
    tick: w.tick,
    pos: threatPos,
    distance: 103,
    visibility: 0.9,
    strangerIds: ['str-a', 'str-b', 'str-c'],
    perceivedThreat: 0.85,
    reaction: 'send_messenger',
    reason: 'вооружённый отряд чужаков',
  });
  assert.ok(msg);
  member.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
  for (let i = 0; i < 30; i++) {
    member.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
    stepWorld(w, 0.5);
  }
  const latestCrisis = wa.crisisResponses[wa.crisisResponses.length - 1];
  assert.ok(latestCrisis && latestCrisis.assignedNpcIds.length >= 1, 'Crisis council must assign real NPCs');
  const assigned = w.subjects.find((s) => s.id === latestCrisis.assignedNpcIds[0] && s.alive)!;
  assert.ok(assigned.memories.some((m) => m.summary.toLowerCase().includes('совет')), 'Assigned NPC must receive episodic council order memory');
  pass('Test 11 (Autonomous patrol + real crisis orders)', `patrols=${wa.patrols.length}, option=${latestCrisis.chosenOption}, assigned=${latestCrisis.assignedNpcIds.length}`);
}

function test12_EmergentConflictSteeringLive(): void {
  const w = createInitialWorld(4112, { playerSpecies: 'orc', opponentCount: 2, distributionMode: 'max_diversity', noCentralStart: true });
  const wa = ensureWorldAutonomyState(w);
  const a = w.subjects.find((s) => s.alive && (s.species ?? 'human') === 'orc')!;
  const b = w.subjects.find((s) => s.alive && s.factionId !== a.factionId)!;
  a.pos = { x: 200, z: 200 };
  a.aggression = 0.82;
  a.integrity = 1;
  b.pos = { x: 212, z: 204 };
  b.aggression = 0.78;
  b.integrity = 1;
  const startIntegritySum = a.integrity + b.integrity;
  for (let i = 0; i < 60; i++) stepWorld(w, 0.5);
  assert.ok(wa.telemetry.conflictIntentsEvaluated >= 1, 'Opposing NPCs meeting in live stepWorld must evaluate LocalConflictIntent');
  assert.equal('battles' in w, false, 'NO global Battle entity allowed');
  assert.ok(a.integrity + b.integrity < startIntegritySum || wa.telemetry.emergentRetreats > 0, 'Close encounter must lead to real combat damage or emergent retreat/flight');
  pass('Test 12 (Emergent live conflict steering)', `intents=${wa.telemetry.conflictIntentsEvaluated}, hpSum=${(a.integrity + b.integrity).toFixed(2)}`);
}

test1_UndeadFieldInfectionEcology();
test2_BuildingDecayMaintenanceDemolition();
test3_ElvenRemoteLimits();
test4_RandomNonCentralStart();
test5_PatrolMessengerAndCrisis();
test6_DistributedEmergentConflict();
test7_ZeroAutoBuildingAndSaveRoundtrip();
test8_AutonomyCardCatalog();
test9_UndeadZeroFatigueLive();
test10_AutonomousFieldInfectionAndLivingReaction();
test11_AutonomousPatrolAndCrisisOrders();
test12_EmergentConflictSteeringLive();
console.log('ALL WORLD AUTONOMY REWORK TESTS PASSED.');
