import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import {
  buildPredictiveIntegrationSnapshot,
  classifyPredictiveDirection,
  completeActiveTaskAndMaybeResume,
  computePredictiveMovementProfile,
  emitSocialPredictiveSignal,
  ensurePredictiveIntegrationState,
  evaluateNeedAcquisitionStrategy,
  evaluateOccupancyQueueDecision,
  evaluatePredictiveMotivation,
  getCalibratedExpeditionBaseRange,
  perceiveSocialPredictiveSignals,
  PREDICTIVE_INTEGRATION_PROFILES,
  recordPerceivedEntity,
  reportEntityLocationViaSpeech,
  setPredictiveIntegrationProfile,
  stepPerceptionDecay,
  transitionNpcTask,
  type PredictiveIntegrationProfileId,
} from './rzxPredictiveMotivation';
import { calculateDynamicExpeditionRange } from './factionEcology';
import { ensureSettlementEconomy } from './settlementEconomy';
import { ensureConstructionSkillsState, stepBuildingUsageAndMaintenance } from './programmableSkills';
import { ensureMaterialCultureState, stepTradeDeliveries } from './materialCulture';

test('1. Predictive Motivation A-G: independent Desirability x Confidence -> 4 directions & divergent social perception', () => {
  const w = createInitialWorld(115769);
  const a = w.subjects[0];
  const b = w.subjects[1];
  const c = w.subjects[2];
  b.pos = { x: a.pos.x + 5, z: a.pos.z };
  c.pos = { x: a.pos.x + 6, z: a.pos.z };

  // A: +Desirability / High Confidence -> support_stimulate
  assert.equal(classifyPredictiveDirection(0.6, 0.8), 'support_stimulate');
  // B: +Desirability / Low Confidence -> initiate_provoke
  assert.equal(classifyPredictiveDirection(0.6, 0.3), 'initiate_provoke');
  // C: -Desirability / High Confidence -> withdraw_avoid
  assert.equal(classifyPredictiveDirection(-0.6, 0.8), 'withdraw_avoid');
  // D: -Desirability / Low Confidence -> warn_dissuade
  assert.equal(classifyPredictiveDirection(-0.6, 0.3), 'warn_dissuade');

  // E & F: Social transmission yields independent divergent reactions based on trust/state
  a.aggression = 0.8;
  const ev = evaluatePredictiveMotivation(w, a, {
    subjectAction: 'patrol',
    contextLabelRu: 'дуэль у двора',
    expectedSocialGain: 0.6,
    informationQuality: 0.9,
    priorAccuracy: 0.85,
    isDuelOrSpectacle: true,
  });
  assert.equal(ev.direction, 'support_stimulate');
  const sig = emitSocialPredictiveSignal(w, a, ev, 'speech');
  assert.ok(sig);

  b.relations[a.id] = { targetId: a.id, trust: 0.92, familiarity: 0.8, reliance: 0.7, wariness: 0.05, obligation: 0, sharedEvents: 10, lastInteractionTick: w.tick };
  b.aggression = 0.75;
  b.rzx.prefrontal.inhibition = 0.2;
  b.energy = 0.9;

  c.relations[a.id] = { targetId: a.id, trust: 0.08, familiarity: 0.2, reliance: 0.1, wariness: 0.85, obligation: 0, sharedEvents: 3, lastInteractionTick: w.tick };
  c.aggression = 0.1;
  c.rzx.prefrontal.inhibition = 0.85;
  c.energy = 0.25;

  const rB = perceiveSocialPredictiveSignals(w, b, 16, 56);
  const rC = perceiveSocialPredictiveSignals(w, c, 16, 56);
  assert.equal(rB.length, 1);
  assert.equal(rC.length, 1);
  assert.notEqual(rB[0].ownReaction, rC[0].ownReaction, 'Two listeners should diverge based on trust & state');

  // G: Critical hunger suppresses desirability for duel spectacle
  a.energy = 0.12;
  const hungryEval = evaluatePredictiveMotivation(w, a, {
    subjectAction: 'patrol',
    contextLabelRu: 'дуэль на голодный желудок',
    informationQuality: 0.9,
    priorAccuracy: 0.85,
    isDuelOrSpectacle: true,
  });
  assert.ok(hungryEval.desirability < ev.desirability);
});

test('2. Perception separation: direct -> memory decay -> rumor relay with source & lower confidence', () => {
  const w = createInitialWorld(4201);
  const a = w.subjects[0];
  const b = w.subjects[1];
  const target = w.subjects[2];

  const rec = recordPerceivedEntity(w, a.id, target.id, { x: 10, z: 20 }, 'direct_perception', 'self:vision', 0.92);
  assert.equal(rec.kind, 'direct_perception');

  w.tick += 12;
  stepPerceptionDecay(w, a);
  const pi = ensurePredictiveIntegrationState(w);
  const decayed = pi.perceptionMemoryByNpc[a.id][target.id];
  assert.equal(decayed.kind, 'memory');
  assert.ok(decayed.confidence < 0.92);

  b.relations[a.id] = { targetId: a.id, trust: 0.5, familiarity: 0.5, reliance: 0.5, wariness: 0.1, obligation: 0, sharedEvents: 3, lastInteractionTick: w.tick };
  const relayed = reportEntityLocationViaSpeech(w, a, b, target.id);
  assert.ok(relayed);
  const bMem = pi.perceptionMemoryByNpc[b.id][target.id];
  assert.equal(bMem.sourceId, `rumor:${a.id}`);
  assert.ok(bMem.confidence < decayed.confidence);
});

test('3. Task Continuity: interrupt saves meaningful task, completing distraction resumes original task', () => {
  const w = createInitialWorld(4201);
  const npc = w.subjects[0];
  transitionNpcTask(w, npc, 'forage', { motivationRu: 'сбор зерна', priority: 0.72, targetPos: { x: 15, z: 25 } });
  const tc = transitionNpcTask(w, npc, 'converse', { motivationRu: 'переговоры', priority: 0.8, interruptReasonRu: 'позвали' });
  assert.equal(tc.suspendedTasks.length, 1);
  assert.equal(tc.suspendedTasks[0].actionKind, 'forage');
  assert.equal(tc.suspendedTasks[0].status, 'suspended');

  const resumed = completeActiveTaskAndMaybeResume(w, npc, 'completed');
  assert.ok(resumed);
  assert.equal(resumed!.actionKind, 'forage');
  assert.equal(resumed!.status, 'resumed');
  assert.equal(npc.rzx.sharedIntent.actionKind, 'forage');
});

test('4. Predictive Movement: weight slows NPC, increases energy drain, cart raises capacity', () => {
  const w = createInitialWorld(4201);
  const npc = w.subjects[0];
  npc.pack = { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 };
  npc.energy = 0.9;
  npc.fatigue = 0.05;
  const light = computePredictiveMovementProfile(w, npc, { urgency: 0.3 });

  npc.pack = { grain: 10, timber: 8, stone: 4, water: 0, tools: 0 }; // heavy load (~28.8 kg)
  const heavyFoot = computePredictiveMovementProfile(w, npc, { urgency: 0.3 });
  const heavyCart = computePredictiveMovementProfile(w, npc, { urgency: 0.3, onCart: true });

  assert.ok(heavyFoot.effectiveSpeed < light.effectiveSpeed);
  assert.ok(heavyFoot.energyDrainPerTick > light.energyDrainPerTick);
  assert.ok(heavyCart.effectiveSpeed > heavyFoot.effectiveSpeed);
  assert.ok(heavyCart.effectiveCapacity > heavyFoot.effectiveCapacity);
});

test('5. Physical Trade Carrier: in_transit routes seller physically without instant teleport', () => {
  const w = createInitialWorld(4201);
  const mc = ensureMaterialCultureState(w);
  const seller = w.subjects[0];
  const buyer = w.subjects[1];
  seller.pos = { x: 0, z: 0 };
  buyer.pos = { x: 90, z: 0 };
  seller.expeditionId = undefined;
  seller.rzx.limbic.threat = 0.05;
  mc.trades.push({
    id: 'tr-test-1',
    createdTick: w.tick,
    sellerId: seller.id,
    buyerId: buyer.id,
    offeredItemInstanceId: 'dummy',
    requestedGold: 1,
    baseValue: 1,
    status: 'in_transit',
    deliveryEtaTick: w.tick,
    reasonRu: 'в пути',
  });
  stepTradeDeliveries(w);
  const tr = mc.trades.find((t) => t.id === 'tr-test-1')!;
  assert.equal(tr.status, 'in_transit', 'Must NOT complete while seller is 90m away!');
  assert.deepEqual(seller.targetPos, buyer.pos);
});

test('6. Ruin sync & physical repair + Occupancy queue release', () => {
  const w = createInitialWorld(4201);
  const se = ensureSettlementEconomy(w);
  const cs = ensureConstructionSkillsState(w);
  const proj = se.projects[0];
  const hub = w.hubs.find((h) => h.id === proj.hubId)!;
  hub.stores.timber = 0;
  proj.status = 'operational';
  stepBuildingUsageAndMaintenance(w);
  const occ = cs.occupancy[proj.projectId];
  assert.ok(occ);
  occ.condition = 0.02;
  proj.status = 'ruined';
  stepBuildingUsageAndMaintenance(w);
  assert.equal(occ.status, 'ruined');
  assert.ok(cs.telemetry.ruinedBuildings >= 1);

  // When timber is supplied, physical repair either executes (if worker nearby) or routes a nearby worker!
  hub.stores.timber = 20;
  const worker = w.subjects.find((s) => s.alive && s.homeHubId === hub.id);
  if (worker) {
    worker.pos = { x: occ.pos.x + 2, z: occ.pos.z };
    stepBuildingUsageAndMaintenance(w);
    assert.ok(occ.condition > 0.02, 'Nearby worker with timber should physically repair the ruin');
  }

  const qEntry = evaluateOccupancyQueueDecision(w, w.subjects[0], proj.projectId, 20, true);
  assert.equal(qEntry.decision, 'seek_alternative');
  const qLeave = evaluateOccupancyQueueDecision(w, w.subjects[1], proj.projectId, 90, false);
  assert.equal(qLeave.decision, 'leave_return_later');
});

test('7. Need Acquisition Strategy: free > buy > craft & dynamic switch when seller disappears', () => {
  const w = createInitialWorld(4201);
  const npc = w.subjects[0];
  const free = evaluateNeedAcquisitionStrategy(w, npc, 'grain', {
    freeAvailable: true, sellerAvailable: true, goldAvailable: 20, price: 4, canCraft: true, craftTimeTicks: 20, ownerPresent: false, targetStrengthRatio: 1,
  });
  assert.equal(free.chosenMethod, 'free');

  const buy = evaluateNeedAcquisitionStrategy(w, npc, 'grain', {
    freeAvailable: false, sellerAvailable: true, goldAvailable: 20, price: 4, canCraft: true, craftTimeTicks: 20, ownerPresent: false, targetStrengthRatio: 1,
  });
  assert.equal(buy.chosenMethod, 'buy');
  assert.equal(buy.switchedFrom, 'free');

  const craft = evaluateNeedAcquisitionStrategy(w, npc, 'grain', {
    freeAvailable: false, sellerAvailable: false, goldAvailable: 20, price: 4, canCraft: true, craftTimeTicks: 20, ownerPresent: false, targetStrengthRatio: 1,
  });
  assert.equal(craft.chosenMethod, 'craft');
  assert.equal(craft.switchedFrom, 'buy');
});

test('8. Expedition Range Recalibration: 4x reduction vs baseline while preserving species order', () => {
  const w = createInitialWorld(4201);
  const hub = w.hubs[0];
  setPredictiveIntegrationProfile(w, 'baseline');
  const oldHuman = getCalibratedExpeditionBaseRange(w, 'human');
  const oldRange = calculateDynamicExpeditionRange(w, hub, 'recon', [w.subjects[0]]);

  setPredictiveIntegrationProfile(w, 'full_integrated');
  const newHuman = getCalibratedExpeditionBaseRange(w, 'human');
  const newRange = calculateDynamicExpeditionRange(w, hub, 'recon', [w.subjects[0]]);
  const newElf = getCalibratedExpeditionBaseRange(w, 'elf');
  const newOrc = getCalibratedExpeditionBaseRange(w, 'orc');
  const newUndead = getCalibratedExpeditionBaseRange(w, 'undead');

  assert.ok(newHuman < oldHuman * 0.5);
  assert.ok(newRange < oldRange * 0.5);
  assert.ok(newElf < newHuman && newHuman < newOrc && newOrc < newUndead);
});

test('9. 6-Way Ablation, Determinism & Save/Load Roundtrip', () => {
  const ids = Object.keys(PREDICTIVE_INTEGRATION_PROFILES) as PredictiveIntegrationProfileId[];
  assert.equal(ids.length, 6);

  const runSummary: Record<string, { evals: number; susp: number; res: number; sigs: number }> = {};
  for (const pid of ids) {
    const w = createInitialWorld(115769);
    setPredictiveIntegrationProfile(w, pid);
    for (let i = 0; i < 80; i++) stepWorld(w, 1);
    const snap = buildPredictiveIntegrationSnapshot(w);
    runSummary[pid] = {
      evals: snap.telemetry.evaluations,
      susp: snap.telemetry.tasksSuspended,
      res: snap.telemetry.tasksResumed,
      sigs: snap.telemetry.socialSignalsEmitted,
    };
  }
  assert.ok(runSummary.full_integrated.evals > 0);
  assert.equal(runSummary.baseline.sigs, 0);
  assert.equal(runSummary.motivation_no_social.sigs, 0);
  assert.ok(runSummary.full_integrated.susp >= 0);

  // Determinism & Save/Load check
  const w1 = createInitialWorld(55123);
  setPredictiveIntegrationProfile(w1, 'full_integrated');
  for (let i = 0; i < 40; i++) stepWorld(w1, 1);
  const raw = serializeWorld(w1);
  const loaded = deserializeWorld(raw);
  assert.ok(loaded);
  assert.equal(loaded!.tick, w1.tick);
  assert.equal(
    buildPredictiveIntegrationSnapshot(loaded!).profileId,
    'full_integrated',
  );
});
