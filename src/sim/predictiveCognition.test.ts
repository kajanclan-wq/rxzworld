import { createInitialWorld, stepWorld } from './world';
import {
  buildPredictiveAdjustmentsForRzx,
  ensurePredictiveState,
  ensureSubjectiveModel,
  evaluatePureEconomyDelta,
  evaluatePurePoliticalDecreeOutcome,
  getNpcPredictiveInspector,
  resolvePredictionAgainstObservation,
  runCounterfactualBranch,
  setPredictiveAblation,
  syncSubjectiveWorldModel,
} from './predictiveCognition';
import { emitSocialClaim, ensureEpistemicProfile, evaluateClaimThroughSocialBuffer, getOrCreateReputation } from './socialEpistemicsJustice';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
}

function makeWorld(seed = 115769, opponentCount = 3) {
  return createInitialWorld(seed, {
    playerSpecies: 'human',
    opponentCount,
    distributionMode: 'max_diversity',
  });
}

function runAll() {
  // === Test A: Subjective Information Isolation ===
  {
    const w = makeWorld(88001);
    const [observer, hidden] = w.subjects.filter((s) => s.alive);
    hidden.pos = { x: observer.pos.x + 420, z: observer.pos.z + 420 };
    const model = syncSubjectiveWorldModel(w, observer);
    assert(!model.facts[`entity:${hidden.id}`], 'hidden far NPC must NOT leak into subjective model');
    assert(!model.agentHypotheses[hidden.id], 'hidden far NPC must NOT enter predictive hypotheses');
    console.log('[Test A PASS] Subjective isolation: hidden entity excluded');
  }

  // === Test B: Different Subjective Realities ===
  {
    const w = makeWorld(88002);
    const [a, b, target] = w.subjects.filter((s) => s.alive && (s.species ?? s.biology?.species) === 'human');
    target.pos = { x: 240, z: 240 };
    a.pos = { x: target.pos.x + 4, z: target.pos.z };
    b.pos = { x: target.pos.x + 4, z: target.pos.z };
    const mA = ensureSubjectiveModel(w, a);
    const mB = ensureSubjectiveModel(w, b);
    mA.causalBeliefs.armedNeighborThreatBelief = 0.92;
    mB.causalBeliefs.armedNeighborThreatBelief = 0.1;
    a.relations[target.id] = { targetId: target.id, familiarity: 0.5, trust: 0.1, reliance: 0.1, wariness: 0.85, obligation: 0, sharedEvents: 2, lastInteractionTick: 0 };
    b.relations[target.id] = { targetId: target.id, familiarity: 0.8, trust: 0.9, reliance: 0.8, wariness: 0.05, obligation: 0, sharedEvents: 5, lastInteractionTick: 0 };
    syncSubjectiveWorldModel(w, a);
    syncSubjectiveWorldModel(w, b);
    const pA = mA.agentHypotheses[target.id].find((h) => h.kind === 'attack')!.probability;
    const pB = mB.agentHypotheses[target.id].find((h) => h.kind === 'attack')!.probability;
    assert(pA > pB + 0.3, `different experience must diverge attack hypotheses: ${pA} vs ${pB}`);
    console.log(`[Test B PASS] Divergent realities: pAttack(A)=${pA} vs pAttack(B)=${pB}`);
  }

  // === Test C: Successful Prediction ===
  {
    const w = makeWorld(88003);
    const [a, b] = w.subjects.filter((s) => s.alive);
    b.pos = { x: a.pos.x + 10, z: a.pos.z };
    const res = buildPredictiveAdjustmentsForRzx(w, a, ['observe', 'converse'], b.id);
    assert(res.record, 'prediction record created');
    const resolved = resolvePredictionAgainstObservation(w, res.record!, {
      observed: true,
      actualHostility: res.record!.expectedHostility,
      actualOutcome: res.record!.expectedOutcome,
      summaryRu: 'прогноз совпал',
    });
    assert(resolved.status === 'confirmed', `expected confirmed, got ${resolved.status}`);
    console.log(`[Test C PASS] Successful prediction confirmed (err=${resolved.errorMagnitude})`);
  }

  // === Test D & E: Failed Prediction & Repeated Model Correction ===
  {
    const w = makeWorld(88004);
    const [a, b] = w.subjects.filter((s) => s.alive);
    b.pos = { x: a.pos.x + 10, z: a.pos.z };
    const model = ensureSubjectiveModel(w, a);
    model.causalBeliefs.armedNeighborThreatBelief = 0.88;
    const startBelief = model.causalBeliefs.armedNeighborThreatBelief;
    let sawAgentErr = false;
    for (let i = 0; i < 4; i++) {
      const res = buildPredictiveAdjustmentsForRzx(w, a, ['withdraw', 'observe'], b.id);
      const rec = res.record!;
      rec.expectedHostility = true;
      rec.expectedOutcome = 0.9;
      resolvePredictionAgainstObservation(w, rec, {
        observed: true,
        actualHostility: false,
        actualOutcome: 0.15,
        summaryRu: `${b.name} спокойно прошёл мимо`,
      });
      if (rec.errorKind === 'agent_prediction_error') sawAgentErr = true;
    }
    assert(sawAgentErr, 'expected agent_prediction_error classification');
    assert(model.causalBeliefs.armedNeighborThreatBelief < startBelief, `expected belief revision down: ${startBelief} -> ${model.causalBeliefs.armedNeighborThreatBelief}`);
    assert(a.rzx.lastFeedback.length > 0, 'Prediction Error must feed existing RZX FeedbackLoop');
    console.log(`[Test D/E PASS] Model correction: armedThreat ${startBelief} -> ${model.causalBeliefs.armedNeighborThreatBelief}, revisions=${model.causalBeliefs.revisionCount}`);
  }

  // === Test F: No Observation != Confirmation/Refutation ===
  {
    const w = makeWorld(88005);
    const [a, b] = w.subjects.filter((s) => s.alive);
    const res = buildPredictiveAdjustmentsForRzx(w, a, ['observe', 'haul'], b.id);
    const rec = resolvePredictionAgainstObservation(w, res.record!, { observed: false, summaryRu: 'вне видимости' });
    assert(rec.status === 'unobserved' && rec.errorKind === 'insufficient_observation', `expected unobserved, got ${rec.status}/${rec.errorKind}`);
    console.log('[Test F PASS] No observation stays unobserved (insufficient_observation)');
  }

  // === Test G: Reciprocal Prediction (zero infinite recursion) ===
  {
    const w = makeWorld(88006);
    const [a, b] = w.subjects.filter((s) => s.alive);
    b.pos = { x: a.pos.x + 12, z: a.pos.z };
    const rA = buildPredictiveAdjustmentsForRzx(w, a, ['observe', 'withdraw', 'converse'], b.id);
    const rB = buildPredictiveAdjustmentsForRzx(w, b, ['observe', 'withdraw', 'converse'], a.id);
    assert(rA.record && rB.record, 'both agents predicted mutually without recursion overflow');
    console.log(`[Test G PASS] Reciprocal bounded prediction: A=${rA.record!.chosenActionKind}, B=${rB.record!.chosenActionKind}`);
  }

  // === Test H: Social Information Buffer ===
  {
    const w = makeWorld(88007);
    const [unreliable, trusted, listener1, listener2] = w.subjects.filter((s) => s.alive);
    ensureEpistemicProfile(w, listener1).sourceCredibility[unreliable.id] = 0.12;
    getOrCreateReputation(w, listener1.id, unreliable.id).honesty = 0.15;
    ensureEpistemicProfile(w, listener2).sourceCredibility[trusted.id] = 0.92;
    getOrCreateReputation(w, listener2.id, trusted.id).honesty = 0.92;
    const c1 = emitSocialClaim(w, { kind: 'threat_warning', authorNpcId: unreliable.id, targetNpcIds: [listener1.id], contentRu: 'Угроза!', isTrueObjectively: false, emotionalCharge: 0.85 });
    const c2 = emitSocialClaim(w, { kind: 'threat_warning', authorNpcId: trusted.id, targetNpcIds: [listener2.id], contentRu: 'Угроза!', isTrueObjectively: true, emotionalCharge: 0.85 });
    const o1 = evaluateClaimThroughSocialBuffer(w, listener1, c1);
    const o2 = evaluateClaimThroughSocialBuffer(w, listener2, c2);
    assert(o2.beliefDelta > o1.beliefDelta, `trusted source must produce higher belief: ${o2.beliefDelta} vs ${o1.beliefDelta}`);
    console.log(`[Test H PASS] Social Buffer: unreliable=${o1.beliefUpdate}(${o1.beliefDelta}) vs trusted=${o2.beliefUpdate}(${o2.beliefDelta})`);
  }

  // === Test I & J: Economic & Construction Forecast ===
  {
    const econShort = evaluatePureEconomyDelta(6, 2, 'build', 12, false);
    const econForage = evaluatePureEconomyDelta(6, 2, 'forage', 12, true);
    assert(!econShort.feasible, 'construction forecast must flag insufficient timber as infeasible');
    assert(econForage.forecastShortage && econForage.resourceDelta > 0, 'forage forecast flags shortage & projects gain');
    console.log(`[Test I/J PASS] Econ & build forecast: buildFeasible=${econShort.feasible}, forageDelta=+${econForage.resourceDelta}`);
  }

  // === Test K: Political Forecast (never guaranteed!) ===
  {
    const pol = evaluatePurePoliticalDecreeOutcome(0.25, 0.75, 420, 0.4, 20);
    assert(pol.complianceProb < 0.7 && pol.refusalProb > 0.1, 'political decree must NOT be guaranteed');
    console.log(`[Test K PASS] Political forecast: comply=${pol.complianceProb}, distort=${pol.distortionRisk}, refuse=${pol.refusalProb}, ticks=${pol.deliveryTicks}`);
  }

  // === Test L: Combat Forecast ===
  {
    const w = makeWorld(88008);
    const [a, b] = w.subjects.filter((s) => s.alive);
    b.pos = { x: a.pos.x + 12, z: a.pos.z };
    const m = syncSubjectiveWorldModel(w, a);
    m.causalBeliefs.armedNeighborThreatBelief = 0.9;
    syncSubjectiveWorldModel(w, a);
    const brRetreat = runCounterfactualBranch(w, a, m, { actionKind: 'withdraw', labelRu: 'отступить', targetId: b.id, horizonLevel: 'L2_multi', horizonSteps: 14, branchIndex: 0 });
    const brAttack = runCounterfactualBranch(w, a, m, { actionKind: 'attack', labelRu: 'атаковать', targetId: b.id, horizonLevel: 'L2_multi', horizonSteps: 14, branchIndex: 1 });
    assert(brRetreat.predictedDamage < brAttack.predictedDamage, 'retreat must predict lower damage than attack');
    console.log(`[Test L PASS] Combat forecast: retreatDmg=${brRetreat.predictedDamage} vs attackDmg=${brAttack.predictedDamage}`);
  }

  // === Test M: ZERO Side Effects on Objective World ===
  {
    const w = makeWorld(88009);
    const [a, b] = w.subjects.filter((s) => s.alive);
    const before = JSON.stringify({
      pos: w.subjects.map((s) => s.pos),
      energy: w.subjects.map((s) => s.energy),
      stores: w.hubs.map((h) => h.stores),
      corpses: (w.corpses ?? []).length,
      causalLog: w.causalLog.length,
    });
    for (let i = 0; i < 20; i++) {
      buildPredictiveAdjustmentsForRzx(w, a, ['forage', 'haul', 'build', 'withdraw', 'converse'], b.id);
    }
    const after = JSON.stringify({
      pos: w.subjects.map((s) => s.pos),
      energy: w.subjects.map((s) => s.energy),
      stores: w.hubs.map((h) => h.stores),
      corpses: (w.corpses ?? []).length,
      causalLog: w.causalLog.length,
    });
    assert(before === after, 'counterfactual predictive branches MUST have ZERO side effects on Objective World!');
    console.log('[Test M PASS] Zero side effects verified across 20x5=100 counterfactual branches');
  }

  // === Test N: Deterministic Replay ===
  {
    const w1 = makeWorld(115769);
    const w2 = makeWorld(115769);
    const r1 = buildPredictiveAdjustmentsForRzx(w1, w1.subjects[0], ['forage', 'haul', 'observe', 'withdraw']);
    const r2 = buildPredictiveAdjustmentsForRzx(w2, w2.subjects[0], ['forage', 'haul', 'observe', 'withdraw']);
    assert(JSON.stringify(r1.adjustments) === JSON.stringify(r2.adjustments), 'deterministic replay failed');
    console.log('[Test N PASS] Deterministic replay identical');
  }

  // === Test O: 5-way Prediction Ablation ===
  {
    const runCfg = (label: string, patch: Parameters<typeof setPredictiveAblation>[1]) => {
      const w = makeWorld(115769);
      setPredictiveAblation(w, patch);
      for (let i = 0; i < 80; i++) stepWorld(w, 0.25);
      const t = ensurePredictiveState(w).telemetry;
      console.log(`  [Ablation ${label}] preds=${t.totalPredictions}, branches=${t.totalBranches}, avgDepth=${t.totalPredictions ? (t.depthSum / t.totalPredictions).toFixed(1) : 0}, influenced=${t.influencedDecisions}, confirmed=${t.confirmedCount}, refuted=${t.refutedCount}`);
      return t;
    };
    const full = runCfg('1_FULL', { enabled: true, predictionErrorLearning: true, mirrorInput: true, longHorizonEnabled: true });
    const off = runCfg('2_OFF', { enabled: false });
    runCfg('3_NO_ERROR_LEARNING', { enabled: true, predictionErrorLearning: false });
    runCfg('4_NO_MIRROR_INPUT', { enabled: true, mirrorInput: false });
    const shortOnly = runCfg('5_SHORT_HORIZON', { enabled: true, longHorizonEnabled: false });
    assert(full.totalPredictions > 0 && off.totalPredictions === 0, 'ablation toggle must genuinely disable predictions');
    assert(full.depthSum >= shortOnly.depthSum, 'full horizon depth must >= short-only horizon');
    console.log('[Test O PASS] 5-way prediction ablation verified');
  }

  // === Test P: Population Scaling & Perf ===
  {
    const wSmall = makeWorld(115769, 0);
    const wLarge = makeWorld(115769, 3);
    const t0 = Date.now();
    for (let i = 0; i < 80; i++) stepWorld(wSmall, 0.25);
    const msSmall = Date.now() - t0;
    const t1 = Date.now();
    for (let i = 0; i < 80; i++) stepWorld(wLarge, 0.25);
    const msLarge = Date.now() - t1;
    const psL = ensurePredictiveState(wLarge);
    const sample = wLarge.subjects.find((s) => s.alive && psL.models[s.id])!;
    const insp = getNpcPredictiveInspector(wLarge, sample.id);
    console.log(
      `[Test P PASS] Scaling: small(${wSmall.subjects.length} NPC)=${msSmall}ms vs large(${wLarge.subjects.length} NPC)=${msLarge}ms | branches=${psL.telemetry.totalBranches}, avgCost=${(psL.telemetry.costMsSum / Math.max(1, psL.telemetry.totalPredictions)).toFixed(3)}ms/pred, modelKeys=${Object.keys(psL.models).length}, sampleRecords=${insp.recentRecords.length}`,
    );
  }

  console.log('ALL PREDICTIVE COGNITION TESTS (A-P) PASSED!');
}

runAll();
