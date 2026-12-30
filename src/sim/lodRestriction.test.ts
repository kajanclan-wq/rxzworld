import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import {
  applyFrequencyPreset,
  enqueueRzxEvent,
  ensureFrequencyLabState,
  ensureSubjectScheduler,
  populateSubjectsForStressTest,
  updateFrequencyConfig,
} from './frequencyLab';
import {
  armyLodUpdateInterval,
  computeArmyLOD,
  ensurePoliticsAndArmiesState,
  formFractionalArmy,
  getArmyLodDistribution,
} from './politicsAndArmies';
import { buildObservatorySnapshot } from './observatory';

function pass(name: string, detail?: string): void {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function test1_OrdinaryNpcsNeverEnterLod(): void {
  const w = createInitialWorld(9101);
  applyFrequencyPreset(w, 'extreme_optimization');
  populateSubjectsForStressTest(w, 220, 0.8);
  // Move some NPCs extremely far from player camera
  for (let i = 0; i < 40; i++) {
    w.subjects[i].pos = { x: 900 + i * 10, z: -900 - i * 10 };
  }
  for (let i = 0; i < 16; i++) stepWorld(w, 0.25);

  const lab = ensureFrequencyLabState(w);
  const nonFull = w.subjects.filter((s) => s.alive && s.cognitionLod !== 'full');
  assert.equal(nonFull.length, 0, 'Ordinary NPCs must NEVER enter background/abstract LOD');
  assert.equal(lab.lastBgLodCount, 0);
  assert.equal(lab.lastAbstractLodCount, 0);
  assert.equal(lab.lastNonMilitaryLodCount, 0);

  const snap = buildObservatorySnapshot(w, { profile: 'STANDARD' });
  assert.equal(snap.performance.nonMilitaryLodCount, 0, 'Observatory invariant nonMilitaryLodCount must be 0');
  assert.equal(snap.performance.nonLodNpcCount, w.subjects.filter((s) => s.alive).length);
  pass('Test 1 (Ordinary NPCs NEVER enter LOD even far from player & at 220+ pop)', `alive=${snap.performance.nonLodNpcCount}, nonMilLod=0`);
}

function test2_ViolationDetectorCatchesCorruptedNonMilitaryLod(): void {
  const w = createInitialWorld(9102);
  const victim = w.subjects.find((s) => s.alive)!;
  victim.cognitionLod = 'abstract'; // simulate unauthorized bypass / corruption
  stepWorld(w, 0.6);

  const lab = ensureFrequencyLabState(w);
  assert.equal(victim.cognitionLod, 'full', 'Unauthorized non-military LOD must be restored to full');
  assert.ok(lab.telemetry.nonMilitaryLodViolations.length >= 1, 'Violation must be logged in telemetry');
  const snap = buildObservatorySnapshot(w, { profile: 'STANDARD' });
  assert.ok(snap.anomalies.some((a) => a.id === 'anom-non-military-lod'), 'Observatory must flag LOD policy violation anomaly');
  pass('Test 2 (Violation detector catches & restores unauthorized non-military LOD)', `violations=${lab.telemetry.nonMilitaryLodViolations.length}`);
}

function test3_MilitaryArmyDisciplineLodPreservesSoldierIdentities(): void {
  const w = createInitialWorld(9103);
  const hub = w.hubs[0];
  populateSubjectsForStressTest(w, 80, 0.6);
  // Assign extra alive residents to hub[0] so we can form a substantial fractional army
  let assigned = 0;
  for (const s of w.subjects) {
    if (s.alive && s.homeHubId !== hub.id && assigned < 24) {
      s.homeHubId = hub.id;
      s.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
      assigned++;
    }
  }
  const pa = ensurePoliticsAndArmiesState(w);
  const formed = formFractionalArmy(w, hub.id, 'Гвардия Проверки', [hub.id], 0.75);
  assert.equal(formed.ok, true, formed.reason);
  const army = formed.army!;
  const memberIdsSnapshot = [...army.memberIds];
  assert.ok(memberIdsSnapshot.length >= 8, `Expected >= 8 soldiers, got ${memberIdsSnapshot.length}`);

  // Discipline scales LOD tier & coordination interval
  const lowTier = computeArmyLOD(army.memberIds.length, 0.18);
  const midTier = computeArmyLOD(army.memberIds.length, 0.5);
  const highTier = computeArmyLOD(Math.max(30, army.memberIds.length), 0.9);
  assert.equal(lowTier, 'individual');
  assert.notEqual(highTier, 'individual');
  assert.ok(armyLodUpdateInterval(highTier) > armyLodUpdateInterval(lowTier), 'Higher army LOD tier should coordinate less frequently per tick');

  // Step simulation and verify soldier IDs, individual RZX, and centroid consistency
  army.discipline.morale = 0.85;
  army.discipline.supplyStability = 0.95;
  const distBefore = { x: army.pos.x, z: army.pos.z };
  for (let i = 0; i < 12; i++) stepWorld(w, 0.6);

  for (const sid of memberIdsSnapshot) {
    const soldier = w.subjects.find((s) => s.id === sid);
    assert.ok(soldier, `Soldier ${sid} must NEVER disappear under Army LOD`);
    assert.equal(soldier!.cognitionLod, 'full', `Soldier ${sid} keeps individual full RZX`);
  }
  const distInfo = getArmyLodDistribution(w);
  assert.equal(distInfo.armyCount, pa.armies.length);
  assert.ok(distInfo.militaryParticipantCount > 0);
  // Centroid stays grounded near real soldiers (no arbitrary teleport jump)
  const firstAlive = w.subjects.find((s) => s.id === army.memberIds[0] && s.alive);
  if (firstAlive) {
    assert.ok(Math.hypot(army.pos.x - distBefore.x, army.pos.z - distBefore.z) < 60, 'Army centroid must not teleport');
  }
  pass(
    'Test 3 (Discipline-driven Army LOD preserves soldier IDs & full RZX)',
    `members=${memberIdsSnapshot.length}, low=${lowTier}, mid=${midTier}, high=${highTier}, armyLod=${army.lodLevel}`,
  );
}

function test4_DelayedCognitionNeverStopsPhysicsAndEventsWake(): void {
  const w = createInitialWorld(9104);
  updateFrequencyConfig(w, {
    fullCognitiveInterval: 80,
    maxCognitiveStateAge: 90,
    immediateFullUpdate: true,
    urgentCognitiveBudget: 16,
    staggeredScheduling: true,
    stateIntervals: { routine: 80, free: 80, social: 60, conflict: 6, combat: 2, background: 80, abstract: 80 },
  }, true);

  const walker = w.subjects.find((s) => s.alive)!;
  walker.energy = 0.92;
  walker.hydration = 0.92;
  walker.fatigue = 0.0;
  walker.warmth = 0.92;
  walker.rzx.sharedIntent.actionKind = 'haul';
  walker.targetPos = { x: walker.pos.x + 80, z: walker.pos.z };
  const startX = walker.pos.x;
  const startZ = walker.pos.z;
  const sched = ensureSubjectScheduler(walker, w.seed, w.tick, w.freqLab!.config);
  sched.nextFullUpdateTick = w.tick + 80;

  for (let i = 0; i < 10; i++) stepWorld(w, 0.35);
  const movedDist = Math.hypot(walker.pos.x - startX, walker.pos.z - startZ);
  assert.ok(movedDist > 0.5, `Walker must keep moving physically even while cognitive update is delayed (action=${walker.rzx.sharedIntent.actionKind}, moved=${movedDist.toFixed(2)}, target=${walker.targetPos.x.toFixed(1)},${walker.targetPos.z.toFixed(1)})`);

  // Inject urgent threat event -> must wake up before tick + 80!
  const beforeFull = sched.processedFullCount;
  enqueueRzxEvent(w, walker, 'critical_threat', 'attacker-test', 'Внезапная угроза');
  for (let i = 0; i < 4; i++) stepWorld(w, 0.6);
  assert.ok(sched.processedFullCount > beforeFull, 'Urgent threat event must trigger out-of-turn RZX update');
  pass('Test 4 (Delayed cognition keeps physics moving & urgent events wake immediately)', `moved=${movedDist.toFixed(1)}m`);
}

function test5_LegacySaveMigrationFromOldLod(): void {
  const w = createInitialWorld(9105);
  // Simulate legacy saved world where NPCs were persisted inside old background/abstract LOD
  w.subjects[0].cognitionLod = 'abstract';
  w.subjects[0].memories = [];
  w.subjects[1].cognitionLod = 'background';
  const lab = ensureFrequencyLabState(w);
  const s0Sched = ensureSubjectScheduler(w.subjects[0], w.seed, w.tick, lab.config);
  s0Sched.behaviorState = 'abstract';

  const raw = serializeWorld(w);
  const loaded = deserializeWorld(raw);
  assert.ok(loaded, 'Legacy save must deserialize cleanly');
  assert.equal(loaded!.subjects[0].cognitionLod, 'full', 'Migrated abstract NPC must be restored to full');
  assert.equal(loaded!.subjects[1].cognitionLod, 'full', 'Migrated background NPC must be restored to full');
  assert.equal(loaded!.subjects[0].scheduler!.behaviorState, 'routine', 'Migrated behaviorState must reset from abstract');
  assert.ok(loaded!.freqLab?.migrationReport, 'Migration report must be recorded');
  assert.equal(loaded!.freqLab!.migrationReport!.migratedFromLodCount, 2);
  assert.equal(loaded!.subjects[0].memories.length, 0, 'Missing memories must NOT be fabricated');
  assert.ok(loaded!.freqLab!.migrationReport!.incompleteHistoryWarnings.length >= 1, 'Incomplete history warning must be logged honestly');
  pass('Test 5 (Legacy save migration restores NPCs to full without fabricating history)', `migrated=${loaded!.freqLab!.migrationReport!.migratedFromLodCount}`);
}

function test6_QuickPerfMeasure(): void {
  const w = createInitialWorld(9106);
  applyFrequencyPreset(w, 'balanced');
  populateSubjectsForStressTest(w, 120, 0.7);
  const t0 = performance.now();
  for (let i = 0; i < 10; i++) stepWorld(w, 0.6);
  const elapsed = performance.now() - t0;
  const snap = buildObservatorySnapshot(w, { profile: 'STANDARD' });
  pass(
    'Test 6 (Same-config perf snapshot)',
    `npcs=${snap.performance.nonLodNpcCount}, 10_steps=${elapsed.toFixed(1)}ms, avgStep=${(elapsed / 10).toFixed(2)}ms, nonMilLod=${snap.performance.nonMilitaryLodCount}`,
  );
}

test1_OrdinaryNpcsNeverEnterLod();
test2_ViolationDetectorCatchesCorruptedNonMilitaryLod();
test3_MilitaryArmyDisciplineLodPreservesSoldierIdentities();
test4_DelayedCognitionNeverStopsPhysicsAndEventsWake();
test5_LegacySaveMigrationFromOldLod();
test6_QuickPerfMeasure();
console.log('ALL LOD RESTRICTION & TICK SCHEDULING TESTS PASSED.');
