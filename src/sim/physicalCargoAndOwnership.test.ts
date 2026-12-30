/**
 * Scenario Tests A–G for Physical Resource Lots, Cargo Carry/Drop/Memory,
 * Ownership Perception, Collective Defense Incidents, and Ally Rescue.
 */
import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld } from './world';
import {
  applyForeignCargoInteraction,
  dropCargoToWorld,
  ensureCargoOwnershipState,
  evaluateAllyRescue,
  evaluateCargoDangerResponse,
  loadResourceIntoNpcInventory,
  perceiveCargoOwnership,
  recordDefenseIncident,
  stepPhysicalCargoAndOwnership,
} from './physicalCargoAndOwnership';
import { computeNpcCarriedWeight, ensureSettlementEconomy } from './settlementEconomy';
import { ensurePhysicalEconomy, stepPhysicalEconomy } from './physicalEconomy';

function pass(name: string, detail: string) {
  console.log(`PASS  ${name} — ${detail}`);
}

// TEST A: Physical carrying capacity, overflow stays on field, carrier death drops cargo (NO teleport!)
{
  const w = createInitialWorld(9101);
  const pe = ensurePhysicalEconomy(w);
  const se = ensureSettlementEconomy(w);
  const hub = w.hubs[0];
  const carrier = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  const inv = se.inventories[carrier.id]!;
  inv.maxWeight = 6; // small pack to force real overflow

  // Load 10 grain -> maxWeight=6 should hold <=6 and report real overflow!
  const loaded = loadResourceIntoNpcInventory(w, carrier, 'grain', 10);
  assert.ok(loaded.loaded > 0 && loaded.loaded <= 6.1, `loaded must respect capacity: ${loaded.loaded}`);
  assert.ok(loaded.overflow >= 3.5, `overflow must remain physically: ${loaded.overflow}`);
  const carriedWeight = computeNpcCarriedWeight(inv);
  assert.ok(carriedWeight <= inv.maxWeight + 0.05, 'inventory weight cannot exceed maxWeight');

  // Active transfer whose carrier dies MUST drop to ground instead of magically reaching hub!
  const grainBefore = hub.stores.grain;
  pe.transfers.push({
    id: 'xfer-test-dead',
    hubId: hub.id,
    material: 'grain',
    amount: 4.5,
    fromPos: { x: hub.pos.x + 80, z: hub.pos.z },
    toPos: { ...hub.pos },
    carrierNpcId: carrier.id,
    sourceEntityId: 'plot-test',
    currentPos: { x: hub.pos.x + 50, z: hub.pos.z },
    speed: 4,
    progress: 0.9,
    status: 'in_transit',
    createdTick: w.tick,
    travelTicks: 10,
  });
  carrier.alive = false;
  stepPhysicalEconomy(w, 0.25);
  const tr = pe.transfers.find((t) => t.id === 'xfer-test-dead')!;
  assert.equal(tr.status, 'lost', 'transfer with dead carrier must become lost');
  assert.equal(hub.stores.grain, grainBefore, 'dead carrier must NEVER teleport grain into hub');
  const co = ensureCargoOwnershipState(w);
  assert.ok(
    co.droppedCargos.some((c) => c.amount >= 4.4 && c.status === 'on_ground'),
    'lost cargo from dead carrier must remain physically on ground',
  );
  pass('Test A (Capacity, overflow & dead-carrier drop)', `loaded=${loaded.loaded}, overflow=${loaded.overflow}, grainUnchanged=${hub.stores.grain}`);
}

// TEST B: Drop under threat, reconstructive memory, later return & recovery (+ memory miss)
{
  const w = createInitialWorld(9102);
  const npc = w.subjects.find((s) => s.alive && s.species === 'human')!;
  loadResourceIntoNpcInventory(w, npc, 'grain', 4);
  npc.rzx.limbic.threat = 0.72;
  const cargo = dropCargoToWorld(w, {
    carrier: npc,
    material: 'grain',
    amount: 4,
    pos: { x: npc.pos.x, z: npc.pos.z },
    ownerId: npc.id,
    ownerHubId: npc.homeHubId,
    ownerFactionId: npc.factionId,
    reason: 'замечена нежить рядом',
  });
  const co = ensureCargoOwnershipState(w);
  const mem = co.cargoMemories[npc.id]?.find((m) => m.cargoId === cargo.id);
  assert.ok(mem, 'surviving NPC must remember dropped cargo');
  assert.ok(mem!.positionalError >= 0, 'memory records real positional error');

  // Calm down and return to perceived location -> recover bag!
  npc.rzx.limbic.threat = 0.1;
  npc.pos = { ...mem!.perceivedPos };
  w.tick = cargo.droppedTick + 24;
  stepPhysicalCargoAndOwnership(w, 0.25);
  assert.ok(mem!.recovered || mem!.verifiedAbsent, 'returning NPC checks cargo location and resolves memory');

  // Memory miss test when cargo was already stolen!
  const cargo2 = dropCargoToWorld(w, {
    carrier: npc,
    material: 'grain',
    amount: 3,
    pos: { x: 100, z: 100 },
    ownerId: npc.id,
    ownerHubId: npc.homeHubId,
    ownerFactionId: npc.factionId,
    reason: 'угроза на дороге',
  });
  cargo2.status = 'stolen';
  cargo2.amount = 0;
  const mem2 = co.cargoMemories[npc.id]?.find((m) => m.cargoId === cargo2.id)!;
  npc.pos = { ...mem2.perceivedPos };
  w.tick = cargo2.droppedTick + 24;
  stepPhysicalCargoAndOwnership(w, 0.25);
  assert.equal(mem2.verifiedAbsent, true, 'NPC returning to stolen bag discovers it is absent');
  pass('Test B (Drop, reconstructive memory & return/miss)', `posErr=${mem!.positionalError}, recovered=${mem!.recovered}, missVerified=${mem2.verifiedAbsent}`);
}

// TEST C: Non-omniscient ownership perception & diverse foreign reactions + theft social consequence
{
  const w = createInitialWorld(9103);
  const owner = w.subjects.find((s) => s.alive && s.factionId === 'faction-player')!;
  const witness = w.subjects.find((s) => s.alive && s.factionId === 'faction-player' && s.id !== owner.id)!;
  const stranger = w.subjects.find((s) => s.alive && s.factionId !== 'faction-player')!;
  stranger.relations = {}; // zero prior knowledge!
  const cargo = dropCargoToWorld(w, {
    carrier: owner,
    material: 'grain',
    amount: 5,
    pos: { x: 50, z: 50 },
    ownerId: owner.id,
    ownerHubId: owner.homeHubId,
    ownerFactionId: owner.factionId,
    reason: 'побег от опасности',
  });
  assert.equal(perceiveCargoOwnership(w, owner, cargo), 'self');
  assert.equal(perceiveCargoOwnership(w, stranger, cargo), 'unknown', 'stranger without memory/relations must NOT magically know owner');
  assert.equal(perceiveCargoOwnership(w, witness, cargo), 'settlement', 'same-hub neighbor recognizes settlement cargo');

  // Force witness near theft site & hungry aggressive stranger appropriating cargo
  witness.pos = { x: 55, z: 50 };
  witness.relations[stranger.id] = {
    targetId: stranger.id, familiarity: 0.5, trust: 0.65, reliance: 0.1, wariness: 0.1, obligation: 0, sharedEvents: 1, lastInteractionTick: 0,
  };
  stranger.pos = { x: 52, z: 50 };
  stranger.energy = 0.35;
  stranger.aggression = 0.72;
  const trustBefore = witness.relations[stranger.id].trust;
  const res = applyForeignCargoInteraction(w, stranger, cargo);
  assert.ok(res.decision === 'appropriate' || res.decision === 'steal' || res.decision === 'emergency_use', `unexpected reaction: ${res.decision}`);
  if (res.decision === 'appropriate' || res.decision === 'steal') {
    assert.ok(witness.relations[stranger.id].trust < trustBefore, 'witnessed theft must lower trust');
  }
  pass('Test C (Ownership perception & theft consequences)', `strangerSaw=${res.perceivedOwner}, decision=${res.decision}, trust=${trustBefore.toFixed(2)}->${witness.relations[stranger.id].trust.toFixed(2)}`);
}

// TEST D, E, F: Diverse RZX decisions under threat + DefenseIncident + Ally Rescue
{
  const w = createInitialWorld(9104);
  const brave = w.subjects[0];
  const fearful = w.subjects[1];
  const loyal = w.subjects[2];
  brave.aggression = 0.85; brave.rzx.limbic.threat = 0.15; brave.integrity = 0.95;
  fearful.aggression = 0.1; fearful.rzx.limbic.threat = 0.92; fearful.integrity = 0.4; fearful.fatigue = 0.7;
  loyal.loyalty = 0.95; loyal.rzx.limbic.threat = 0.55; loyal.rzx.prefrontal.inhibition = 0.85; loyal.relations[brave.id] = {
    targetId: brave.id, familiarity: 0.9, trust: 0.95, reliance: 0.5, wariness: 0.05, obligation: 0.3, sharedEvents: 4, lastInteractionTick: 0,
  };
  const dBrave = evaluateCargoDangerResponse(w, brave, 0.2, undefined, 0.5);
  const dFear = evaluateCargoDangerResponse(w, fearful, 0.9, undefined, 0.3);
  const dLoyal = evaluateCargoDangerResponse(w, loyal, 0.55, brave, 0.6);
  assert.equal(dBrave, 'stand_and_fight');
  assert.equal(dFear, 'drop_and_flee');
  assert.equal(dLoyal, 'transfer_to_ally');

  const inc = recordDefenseIncident(w, {
    hubId: w.hubs[0].id,
    factionId: w.hubs[0].factionId ?? 'faction-player',
    threatPos: { x: 120, z: 40 },
    threatActorIds: [brave.id],
    threatLevel: 0.82,
    discoveredByNpcId: fearful.id,
  });
  assert.ok(inc.id.startsWith('def-'));
  const rescueBrave = evaluateAllyRescue(w, loyal, brave, 1);
  fearful.integrity = 0.25; fearful.rzx.limbic.threat = 0.95;
  const rescueFear = evaluateAllyRescue(w, fearful, brave, 4);
  assert.notEqual(rescueBrave, 'refuse_too_risky');
  assert.equal(rescueFear, 'refuse_too_risky');
  pass('Test D/E/F (Diverse RZX cargo/defense/rescue choices)', `brave=${dBrave}, fearful=${dFear}, loyal=${dLoyal}, rescueBrave=${rescueBrave}, rescueFear=${rescueFear}`);
}

// TEST G: Full 4-species live world run (Seed 115769)
{
  const t0 = Date.now();
  const w = createInitialWorld(115769, { playerSpecies: 'human', opponentCount: 3, distributionMode: 'max_diversity', seed: 115769 });
  for (let i = 0; i < 600; i++) stepWorld(w, 0.25);
  const co = ensureCargoOwnershipState(w);
  assert.ok(co.telemetry.lotsCreated > 0, 'real world run must create ResourceLots');
  assert.ok(co.telemetry.cargoPickedUp > 0, 'real world run must load NpcInventory');
  assert.ok(co.telemetry.defenseIncidentsTotal > 0, 'real world run must record real DefenseIncidents');
  pass(
    'Test G (Live 4-species Seed 115769, t=108)',
    `${Date.now() - t0}ms | lots=${co.telemetry.lotsCreated}, picked=${co.telemetry.cargoPickedUp}, dropped=${co.telemetry.cargoDropped}, hidden=${co.telemetry.cargoHidden}, thefts=${co.telemetry.cargoStolen}, defInc=${co.telemetry.defenseIncidentsTotal}, joined=${co.telemetry.defenseJoinedCount}, refused=${co.telemetry.defenseRefusedCount}`,
  );
}

console.log('\nALL PHYSICAL CARGO, OWNERSHIP & COLLECTIVE DEFENSE TESTS PASSED.');
