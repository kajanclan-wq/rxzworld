import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld } from './world';
import {
  ERA_CAUSAL_MAP,
  ERA_SYSTEM_REGISTRY,
  auditArtifactContinuity,
  ensureEraState,
  evaluateCollectiveLinkages,
  evaluatePossibilityIntersection,
  recordCausalTransition,
  registerInformationalArtifact,
  stepEraIntegration,
  traceCausalChain,
} from './eraIntegration';

function pass(name: string, detail?: string): void {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function test1_RegistryAndCausalMapIntegrity(): void {
  assert.ok(ERA_SYSTEM_REGISTRY.length >= 10, 'Registry must catalog core world systems');
  assert.ok(ERA_CAUSAL_MAP.length >= 6, 'Causal map must cover all cross-world directions');
  const ids = new Set(ERA_SYSTEM_REGISTRY.map((s) => s.id));
  assert.equal(ids.size, ERA_SYSTEM_REGISTRY.length, 'Registry system IDs must be unique');
  const dup = ERA_SYSTEM_REGISTRY.find((s) => s.id === 'legacy_rumors');
  assert.equal(dup?.status, 'duplicated', 'Known legacy rumor duplication must be flagged honestly');
  pass('Test 1 (ERA system registry & causal map)', `systems=${ERA_SYSTEM_REGISTRY.length}, contracts=${ERA_CAUSAL_MAP.length}`);
}

function test2_PossibilityFieldsReadOnlySeparation(): void {
  const w = createInitialWorld(5051);
  const hub = w.hubs[0];
  const npc = w.subjects.find((s) => s.homeHubId === hub.id) ?? w.subjects[0];
  npc.alive = true;
  npc.energy = 0.85;
  npc.hydration = 0.85;
  npc.fatigue = 0.1;
  npc.integrity = 1;
  hub.stores.timber = 0;
  hub.stores.stone = 0;

  const grainBefore = hub.stores.grain;
  const blocked = evaluatePossibilityIntersection(w, {
    actionGoal: 'build_mill',
    npcId: npc.id,
    hubId: hub.id,
  });
  assert.equal(blocked.objectivePossible, false, 'Building mill without timber/stone must be objectively blocked');
  assert.ok(blocked.missingDependencies.length >= 1, 'Missing physical dependencies must be reported');
  assert.equal(hub.stores.grain, grainBefore, 'Possibility field check must be strictly read-only');

  // Undead species check: military march does NOT require food or water!
  const undead = w.subjects.find((s) => s.species === 'undead') ?? w.subjects[1];
  undead.species = 'undead';
  undead.alive = true;
  undead.integrity = 1;
  hub.stores.grain = 0;
  hub.stores.water = 0;
  const undeadMarch = evaluatePossibilityIntersection(w, {
    actionGoal: 'military_march',
    npcId: undead.id,
    hubId: hub.id,
  });
  assert.equal(undeadMarch.biological.needsFoodOrWater, false, 'Undead must not require food/water');
  assert.equal(undeadMarch.objectivePossible, true, 'Undead march must stay possible even with zero hub food/water');
  pass('Test 2 (Read-only Possibility Fields & undead exception)', `missing=${blocked.missingDependencies.length}`);
}

function test3_CollectiveLinkagesAndArtifactContinuity(): void {
  const w = createInitialWorld(5052);
  const hubA = w.hubs[0];
  const hubB = w.hubs[1];
  const vec = evaluateCollectiveLinkages(w, hubA.id, hubB.id);
  assert.equal(typeof vec.physical, 'number');
  assert.equal(typeof vec.informational, 'number');
  assert.equal(typeof vec.economic, 'number');
  assert.equal(typeof vec.political, 'number');
  assert.equal(typeof vec.military, 'number');
  assert.equal(typeof vec.cultural, 'number');

  // Technology artifact survives death of original carrier when a secondary holder lives
  const [orig, secondary] = w.subjects;
  orig.alive = true;
  secondary.alive = true;
  registerInformationalArtifact(w, {
    kind: 'technology',
    label: 'Технология мельницы',
    originatorId: orig.id,
    holderIds: [orig.id, secondary.id],
    persistenceScore: 0.85,
  });
  orig.alive = false;
  const audit = auditArtifactContinuity(w);
  assert.equal(audit.survivingAfterDeath >= 1, true, 'Knowledge artifact must survive originator death via secondary holder');
  pass('Test 3 (6D collective linkages & artifact continuity)', `survived=${audit.survivingAfterDeath}`);
}

function test4_CausalChainTraversalAndPersistence(): void {
  const w = createInitialWorld(5053);
  const t1 = recordCausalTransition(w, {
    direction: 'biological->physical',
    sourceSystem: 'world_autonomy',
    targetSystem: 'physical_economy',
    mechanism: 'Заражение поля',
    preconditionMet: true,
    delayTicks: 0,
    outcome: 'succeeded',
    summaryRu: 'Нежить заразила поле',
    parentIds: [],
  });
  const t2 = recordCausalTransition(w, {
    direction: 'physical->biological',
    sourceSystem: 'physical_economy',
    targetSystem: 'survival_biology',
    mechanism: 'Дефицит зерна',
    preconditionMet: true,
    delayTicks: 12,
    outcome: 'succeeded',
    summaryRu: 'Снизился запас зерна',
    parentIds: [t1.id],
  });
  const t3 = recordCausalTransition(w, {
    direction: 'informational->biological',
    sourceSystem: 'relational_comm',
    targetSystem: 'rzx_core',
    mechanism: 'Слух о дефиците',
    preconditionMet: true,
    delayTicks: 4,
    outcome: 'succeeded',
    summaryRu: 'Жители узнали о дефиците',
    parentIds: [t2.id],
  });

  const chain = traceCausalChain(w, t2.id);
  assert.equal(chain.ancestors.length, 1);
  assert.equal(chain.ancestors[0].id, t1.id);
  assert.equal(chain.descendants.length, 1);
  assert.equal(chain.descendants[0].id, t3.id);

  // Staggered observer step & ablation flag
  w.tick = 16;
  stepEraIntegration(w, 0.25);
  const era = ensureEraState(w);
  assert.ok(era.telemetry.lastStepTick === 16);

  const json = serializeWorld(w);
  const restored = deserializeWorld(json);
  assert.ok(restored);
  assert.equal(restored!.ablation.eraIntegrationEnabled, true);
  assert.equal(ensureEraState(restored!).transitions.length, era.transitions.length);
  pass('Test 4 (Causal chain traversal, staggered step & persistence)', `transitions=${era.transitions.length}`);
}

test1_RegistryAndCausalMapIntegrity();
test2_PossibilityFieldsReadOnlySeparation();
test3_CollectiveLinkagesAndArtifactContinuity();
test4_CausalChainTraversalAndPersistence();
console.log('ALL ERA INTEGRATION TESTS PASSED.');
