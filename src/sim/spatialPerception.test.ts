/**
 * Comprehensive verification suite for Spatially-Weighted Continuous Perception
 * & its integration into the RZX cognitive pipeline.
 *
 * Covers ALL 10 controlled behavioral scenarios + anti-oscillation metrics,
 * 4-component separation, individual sensory diversity, gaze & occlusion physics,
 * internal contradiction preservation, and zero-decision-lock responsiveness.
 */

import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld } from './world';
import { stepRzxCognition } from './rzx';
import {
  buildSpatialPerceptionField,
  computeNpcSensoryProfile,
  emitSocialPredictiveSignal,
  evaluateLineOcclusion,
  evaluatePredictiveMotivation,
  evaluateSpatialPercept,
  perceiveSocialPredictiveSignals,
  smoothSpatialDecay,
} from './rzxPredictiveMotivation';
import { evaluateAcoustics } from './relationalCommunication';
import { evaluateLocalConflictIntent, propagateEmergentConflictIntent } from './worldAutonomyRework';
import type { Subject, Vec2, WorldState } from './types';

function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function getCleanLivingNpcs(w: WorldState, factionId: string, count: number): Subject[] {
  return w.subjects
    .filter((s) => s.alive && s.factionId === factionId && !s.pilotingTransportId && !s.expeditionId)
    .slice(0, count);
}

function resetNpc(s: Subject, pos: Vec2, heading: number, opts?: Partial<Pick<Subject, 'energy' | 'fatigue' | 'integrity' | 'aggression' | 'warmth' | 'hydration'>>): void {
  s.pos = { ...pos };
  s.vel = { x: 0, z: 0 };
  s.heading = heading;
  s.energy = opts?.energy ?? 0.85;
  s.hydration = opts?.hydration ?? 0.85;
  s.warmth = opts?.warmth ?? 0.85;
  s.fatigue = opts?.fatigue ?? 0.1;
  s.integrity = opts?.integrity ?? 0.96;
  if (opts?.aggression !== undefined) s.aggression = opts.aggression;
}

function runAllScenarios(): void {
  console.log('=== SPATIAL PERCEPTION & ANTI-OSCILLATION VERIFICATION (10 SCENARIOS) ===');

  // -------------------------------------------------------------------------
  // PRE-CHECK: Individual sensory profiles & continuous decay monotonicity
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const alive = w.subjects.filter((s) => s.alive).slice(0, 6);
    const profiles = alive.map((s) => computeNpcSensoryProfile(w, s));
    const uniqueRadii = new Set(profiles.map((p) => p.visionRadius));
    assert.ok(uniqueRadii.size >= 4, `Expected individualized sensory profiles, got ${uniqueRadii.size} unique radii`);

    // Fatigue & injury reduce visual acuity; night reduces vision far more than hearing
    const s0 = alive[0];
    s0.fatigue = 0.05;
    s0.integrity = 1.0;
    const freshProf = computeNpcSensoryProfile(w, s0);
    s0.fatigue = 0.85;
    s0.integrity = 0.45;
    const tiredProf = computeNpcSensoryProfile(w, s0);
    assert.ok(tiredProf.visionRadius < freshProf.visionRadius * 0.72, 'Fatigue & injury must reduce vision radius');
    assert.ok(tiredProf.hearingRadius < freshProf.hearingRadius, 'Fatigue & injury must reduce hearing radius');

    s0.fatigue = 0.05;
    s0.integrity = 1.0;
    w.hourOfDay = 13;
    const dayProf = computeNpcSensoryProfile(w, s0);
    w.hourOfDay = 2;
    const nightProf = computeNpcSensoryProfile(w, s0);
    assert.ok(nightProf.visionRadius < dayProf.visionRadius * 0.78, 'Night must reduce vision radius strongly');
    assert.ok(Math.abs(nightProf.hearingRadius - dayProf.hearingRadius) < 0.01, 'Night must not blind hearing');

    // Continuous rational decay has no step cliffs
    const d17 = smoothSpatialDecay(17.9, 18, 2);
    const d18 = smoothSpatialDecay(18.1, 18, 2);
    assert.ok(Math.abs(d17 - d18) < 0.02, `Expected smooth decay across 18m boundary, delta=${Math.abs(d17 - d18)}`);
    console.log('  [PASS] Pre-check: Individual sensory profiles, fatigue/night physics & smooth decay');
  }

  // -------------------------------------------------------------------------
  // SCENARIO 1: Group before potential threat (anti-oscillation & no lockstep)
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const hub0 = w.hubs[0];
    const group = getCleanLivingNpcs(w, hub0.factionId!, 8);
    const foe = w.subjects.find((s) => s.alive && s.factionId !== hub0.factionId && !s.pilotingTransportId)!;
    foe.factionId = 'faction-foe-s1';
    resetNpc(foe, { x: hub0.pos.x + 64, z: hub0.pos.z }, -Math.PI / 2, { aggression: 0.88 });
    foe.vel = { x: -0.4, z: 0 };

    // Place group clustered right around the old 40-44m cliff boundary!
    group.forEach((s, i) => {
      resetNpc(s, { x: foe.pos.x - (36 + i * 1.6), z: foe.pos.z + (i - 3.5) * 2.0 }, Math.PI / 2, {
        aggression: 0.25 + (i % 4) * 0.16,
      });
      s.relations[foe.id] = {
        targetId: foe.id,
        trust: 0.12,
        reliance: 0.05,
        wariness: 0.78,
        familiarity: 0.5,
        obligation: 0,
        sharedEvents: 1,
        lastInteractionTick: 0,
      };
    });

    let intentSwitches = 0;
    let velReversals = 0;
    let syncTicks = 0;
    let prevIntents = group.map((s) => s.rzx.sharedIntent.actionKind);
    let prevVels = group.map((s) => ({ ...s.vel }));

    for (let t = 0; t < 60; t++) {
      stepWorld(w, 0.25);
      let sw = 0;
      let rev = 0;
      group.forEach((s, i) => {
        const cur = s.rzx.sharedIntent.actionKind;
        if (cur !== prevIntents[i]) {
          intentSwitches++;
          sw++;
          prevIntents[i] = cur;
        }
        const pv = prevVels[i];
        const pm = Math.hypot(pv.x, pv.z);
        const cm = Math.hypot(s.vel.x, s.vel.z);
        if (pm > 0.12 && cm > 0.12 && (pv.x * s.vel.x + pv.z * s.vel.z) / (pm * cm) < -0.5) {
          velReversals++;
          rev++;
        }
        prevVels[i] = { ...s.vel };
      });
      if (sw >= 4 || rev >= 3) syncTicks++;
    }

    const finalActs = new Set(group.map((s) => s.rzx.sharedIntent.actionKind));
    assert.ok(velReversals <= 2, `Scenario 1: too many 180-deg velocity reversals (${velReversals})`);
    assert.ok(syncTicks === 0, `Scenario 1: synchronous group flip ticks detected (${syncTicks})`);
    assert.ok(finalActs.size >= 2, `Scenario 1: expected heterogeneous group reactions, got ${[...finalActs].join(',')}`);
    console.log(
      `  [PASS] Scenario 1 (Group before threat): switches=${intentSwitches}, 180degReversals=${velReversals}, syncTicks=${syncTicks}, uniqueActs=${finalActs.size}`,
    );
  }

  // -------------------------------------------------------------------------
  // SCENARIO 2: Group before attractive object (active trade fair)
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 13;
    w.weather = 'clear-mist';
    const hub0 = w.hubs[0];
    const fairPos: Vec2 = { x: hub0.pos.x + 85, z: hub0.pos.z + 25 };
    w.activeFairs = [
      {
        id: 'fair-s2',
        label: 'Ярмарка на тракте',
        hubId: hub0.id,
        pos: fairPos,
        startedTick: 0,
        endsTick: 400,
        attendeeIds: [],
        tradesCompleted: 0,
      },
    ];
    const group = getCleanLivingNpcs(w, hub0.factionId!, 5);
    const dists = [10, 24, 42, 68, 105];
    const fairPulls: number[] = [];
    const fairAccess: number[] = [];

    group.forEach((s, i) => {
      resetNpc(s, { x: fairPos.x - dists[i], z: fairPos.z }, Math.PI / 2, { aggression: 0.2 });
      const field = buildSpatialPerceptionField(w, s, hub0);
      const fp = field.percepts.find((p) => p.id === 'fair-s2');
      fairPulls.push(fp?.effectivePull ?? 0);
      fairAccess.push(fp?.actionAccessibility ?? 0);
    });

    assert.ok(fairPulls[0] > fairPulls[2] && fairPulls[2] > fairPulls[4], `Scenario 2: fair pull must decay smoothly with distance: ${fairPulls}`);
    assert.ok(fairAccess[0] > fairAccess[2] && fairAccess[2] > fairAccess[4], `Scenario 2: fair accessibility must decay with distance: ${fairAccess}`);
    console.log(`  [PASS] Scenario 2 (Group before attractive fair): pulls=[${fairPulls.map((v) => v.toFixed(2)).join(', ')}]`);
  }

  // -------------------------------------------------------------------------
  // SCENARIO 3 & 4: Two competing objects (different salience) & single NPC moving from A toward B
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const npc = getCleanLivingNpcs(w, w.hubs[0].factionId!, 1)[0];
    resetNpc(npc, { x: 200, z: 200 }, Math.PI / 2);

    const objAPos: Vec2 = { x: 222, z: 200 }; // High salience (0.92), initially 22m ahead
    const objBPos: Vec2 = { x: 248, z: 200 }; // Lower salience (0.62), initially 48m ahead

    const evalPair = (pos: Vec2) => {
      npc.pos = { ...pos };
      const prof = computeNpcSensoryProfile(w, npc);
      const pA = evaluateSpatialPercept(
        w,
        npc,
        {
          id: 'obj-A',
          kind: 'fair',
          label: 'Большая ярмарка',
          pos: objAPos,
          visualSalience: 1.45,
          acousticLoudness: 1.0,
          intrinsicSalience: 0.92,
          valencePolarity: 0.8,
          actionReachRadius: 36,
          suggestedAction: 'trade-fair',
        },
        prof,
      );
      const pB = evaluateSpatialPercept(
        w,
        npc,
        {
          id: 'obj-B',
          kind: 'beacon',
          label: 'Придорожный маяк',
          pos: objBPos,
          visualSalience: 1.1,
          acousticLoudness: 0.35,
          intrinsicSalience: 0.62,
          valencePolarity: 0.65,
          actionReachRadius: 32,
          suggestedAction: 'tend-beacon',
        },
        prof,
      );
      return { pA, pB };
    };

    // Scenario 3: At start (x=200), closer & more salient A beats farther B
    const start = evalPair({ x: 200, z: 200 });
    assert.ok(start.pA.effectivePull > start.pB.effectivePull, 'Scenario 3: A should dominate initially');

    // Also test B closer (8m ahead) vs A farther (18m behind) AND B closer (10m ahead) vs A farther (48m ahead) -> closer B overtakes A!
    const nearB = evalPair({ x: 240, z: 200 });
    assert.ok(nearB.pB.effectivePull > nearB.pA.effectivePull, 'Scenario 3: closer medium-salience B ahead must overtake farther high-salience A');
    npc.pos = { x: 200, z: 200 };
    const prof3 = computeNpcSensoryProfile(w, npc);
    const farHighA = evaluateSpatialPercept(
      w,
      npc,
      {
        id: 'obj-A-far',
        kind: 'fair',
        label: 'Дальняя ярмарка',
        pos: { x: 248, z: 200 },
        visualSalience: 1.45,
        acousticLoudness: 1.0,
        intrinsicSalience: 0.92,
        valencePolarity: 0.8,
        actionReachRadius: 36,
      },
      prof3,
    );
    const closeMedB = evaluateSpatialPercept(
      w,
      npc,
      {
        id: 'obj-B-close',
        kind: 'beacon',
        label: 'Близкий маяк',
        pos: { x: 210, z: 200 },
        visualSalience: 1.1,
        acousticLoudness: 0.35,
        intrinsicSalience: 0.62,
        valencePolarity: 0.65,
        actionReachRadius: 32,
      },
      prof3,
    );
    assert.ok(closeMedB.effectivePull > farHighA.effectivePull, 'Scenario 3: closer medium-salience B (10m) must overtake farther high-salience A (48m) both in front');

    // Scenario 4: Move smoothly along trajectory from x=215 -> x=246 and verify monotonic smooth crossover with ZERO oscillation!
    let crossovers = 0;
    let prevWinner = 'A';
    const trace: string[] = [];
    for (let x = 215; x <= 246; x += 3) {
      const { pA, pB } = evalPair({ x, z: 200 });
      const winner = pA.effectivePull >= pB.effectivePull ? 'A' : 'B';
      if (winner !== prevWinner) {
        crossovers++;
        prevWinner = winner;
      }
      trace.push(`x=${x}:${winner}(${pA.effectivePull.toFixed(2)}/${pB.effectivePull.toFixed(2)})`);
    }
    assert.equal(crossovers, 1, `Scenario 4: expected exactly ONE smooth priority crossover A->B, got ${crossovers}: ${trace.join(' ')}`);
    assert.equal(prevWinner, 'B', 'Scenario 4: B must win once NPC approaches B and leaves A');
    console.log(`  [PASS] Scenarios 3 & 4 (Competing objects & moving crossover): crossovers=${crossovers} (${trace[0]} ... ${trace[trace.length - 1]})`);
  }

  // -------------------------------------------------------------------------
  // SCENARIO 5: Group split by distance from one source (4-component gradient)
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const hub0 = w.hubs[0];
    const group = getCleanLivingNpcs(w, hub0.factionId!, 6);
    const threatNpc = w.subjects.find((s) => s.alive && s.factionId !== hub0.factionId && !s.pilotingTransportId)!;
    threatNpc.factionId = 'faction-foe-s5';
    resetNpc(threatNpc, { x: hub0.pos.x + 120, z: hub0.pos.z }, -Math.PI / 2, { aggression: 0.9 });
    threatNpc.vel = { x: -0.6, z: 0 };

    const strata = [9, 20, 34, 50, 70, 95];
    const metrics: Array<{ d: number; str: number; conf: number; rel: number; acc: number; limbicThreat: number }> = [];
    group.forEach((s, i) => {
      resetNpc(s, { x: threatNpc.pos.x - strata[i], z: threatNpc.pos.z }, Math.PI / 2, { aggression: 0.35 });
      s.relations[threatNpc.id] = { targetId: threatNpc.id, trust: 0.1, reliance: 0.05, wariness: 0.8, familiarity: 0.5, obligation: 0, sharedEvents: 1, lastInteractionTick: 0 };
      const field = buildSpatialPerceptionField(w, s, hub0);
      const tp = field.dominantThreat;
      const cog = stepRzxCognition(
        s,
        {
          tick: w.tick,
          energy: s.energy,
          hydration: s.hydration,
          fatigue: s.fatigue,
          warmth: s.warmth,
          integrity: s.integrity,
          localGrain: 45,
          localTimber: 30,
          localStone: 25,
          nearbySubjectCount: 1,
          nearestOtherId: threatNpc.id,
          nearestOtherDist: strata[i],
          nearestOtherTrust: 0.1,
          nearestOtherWariness: 0.8,
          nearestOtherSpeaking: false,
          beaconNearbyLit: false,
          visibility: 0.9,
          noiseLevel: 0.15,
          inCrisis: false,
          memories: [],
          homeDist: 40,
          targetHubPos: hub0.pos,
          targetHubId: hub0.id,
          dominantPercept: field.dominantPercept,
          dominantThreatPercept: tp,
          spatialPercepts: field.percepts,
          spatialPerceptualAmbiguity: field.perceptualAmbiguity,
        },
        true,
        true,
      );
      metrics.push({
        d: strata[i],
        str: tp?.perceptualStrength ?? 0,
        conf: tp?.perceptualConfidence ?? 0,
        rel: tp?.motivationalRelevance ?? 0,
        acc: tp?.actionAccessibility ?? 0,
        limbicThreat: cog.state.limbic.threat,
      });
    });

    assert.ok(metrics[0].str > metrics[2].str && metrics[2].str > metrics[4].str, 'Scenario 5: perceptualStrength must decrease across strata');
    assert.ok(metrics[0].conf > metrics[2].conf && metrics[2].conf > metrics[4].conf, 'Scenario 5: perceptualConfidence must decrease across strata');
    assert.ok(metrics[0].rel > metrics[2].rel && metrics[2].rel > metrics[4].rel, 'Scenario 5: motivationalRelevance must decrease across strata');
    assert.ok(metrics[0].acc > metrics[2].acc && metrics[2].acc > metrics[4].acc, 'Scenario 5: actionAccessibility must decrease across strata');
    assert.ok(metrics[0].limbicThreat > metrics[2].limbicThreat && metrics[2].limbicThreat > metrics[5].limbicThreat, 'Scenario 5: RZX limbic threat must follow smooth spatial gradient');
    console.log(
      `  [PASS] Scenario 5 (Group split by distance): threat=[${metrics.map((m) => `${m.d}m:${m.limbicThreat.toFixed(2)}`).join(', ')}]`,
    );
  }

  // -------------------------------------------------------------------------
  // SCENARIO 6: Mixed-motivation group (aggressive vs fearful; preserves contradiction!)
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const hub0 = w.hubs[0];
    const group = getCleanLivingNpcs(w, hub0.factionId!, 6);
    const foe = w.subjects.find((s) => s.alive && s.factionId !== hub0.factionId && !s.pilotingTransportId)!;
    foe.factionId = 'faction-foe-s6';
    resetNpc(foe, { x: hub0.pos.x + 110, z: hub0.pos.z }, -Math.PI / 2, { aggression: 0.85 });
    foe.vel = { x: -0.5, z: 0 };

    const aggressiveGroup = group.slice(0, 3);
    const fearfulGroup = group.slice(3, 6);
    aggressiveGroup.forEach((s, i) => {
      resetNpc(s, { x: foe.pos.x - (14 + i * 3), z: foe.pos.z + (i - 1) * 3 }, Math.PI / 2, { aggression: 0.85, integrity: 0.98 });
      s.experience.patrol = 0.7;
      s.relations[foe.id] = { targetId: foe.id, trust: 0.08, reliance: 0.04, wariness: 0.75, familiarity: 0.5, obligation: 0, sharedEvents: 1, lastInteractionTick: 0 };
      s.rzx.limbic.threat = 0.45;
    });
    fearfulGroup.forEach((s, i) => {
      resetNpc(s, { x: foe.pos.x - (14 + i * 3), z: foe.pos.z + (i + 2) * 3 }, Math.PI / 2, { aggression: 0.1, integrity: 0.34 });
      s.relations[foe.id] = { targetId: foe.id, trust: 0.08, reliance: 0.04, wariness: 0.9, familiarity: 0.5, obligation: 0, sharedEvents: 1, lastInteractionTick: 0 };
      s.rzx.limbic.threat = 0.78;
    });

    const aggIntents = aggressiveGroup.map((s) => evaluateLocalConflictIntent(w, s, 42).intent);
    const fearIntents = fearfulGroup.map((s) => evaluateLocalConflictIntent(w, s, 42).intent);
    assert.ok(
      aggIntents.some((x) => x === 'attack' || x === 'threaten'),
      `Scenario 6: aggressive NPCs should tend toward confront/attack, got ${aggIntents}`,
    );
    assert.ok(
      fearIntents.some((x) => x === 'flee' || x === 'retreat' || x === 'hold_distance'),
      `Scenario 6: fearful/wounded NPCs should tend toward retreat/flee, got ${fearIntents}`,
    );

    // Verify internal contradiction is preserved in DialecticField (conflictEnergy > 0 when both threat & opportunity/aggression active!)
    const conflicted = aggressiveGroup[0];
    const field = buildSpatialPerceptionField(w, conflicted, hub0);
    const cog = stepRzxCognition(
      conflicted,
      {
        tick: w.tick,
        energy: 0.8,
        hydration: 0.8,
        fatigue: 0.15,
        warmth: 0.85,
        integrity: 0.9,
        localGrain: 45,
        localTimber: 35,
        localStone: 25,
        nearbySubjectCount: 3,
        nearestOtherId: foe.id,
        nearestOtherDist: 14,
        nearestOtherTrust: 0.1,
        nearestOtherWariness: 0.8,
        nearestOtherSpeaking: false,
        beaconNearbyLit: true,
        visibility: 0.9,
        noiseLevel: 0.2,
        inCrisis: false,
        memories: [],
        homeDist: 50,
        targetHubPos: hub0.pos,
        targetHubId: hub0.id,
        dominantPercept: field.dominantPercept,
        dominantThreatPercept: field.dominantThreat,
        dominantOpportunityPercept: field.dominantOpportunity,
        spatialPercepts: field.percepts,
      },
      true,
      true,
    );
    assert.ok((cog.state.dialecticField?.conflictEnergy ?? 0) > 0.08, 'Scenario 6: internal contradiction must remain visible in DialecticField');
    console.log(
      `  [PASS] Scenario 6 (Mixed-motivation group): agg=[${aggIntents.join(',')}] vs fear=[${fearIntents.join(',')}], conflictEnergy=${cog.state.dialecticField?.conflictEnergy.toFixed(2)}`,
    );
  }

  // -------------------------------------------------------------------------
  // SCENARIO 7: One NPC retreats and others perceive & react individually
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const hub0 = w.hubs[0];
    const [retreater, closeFearful, closeBrave, farPeer] = getCleanLivingNpcs(w, hub0.factionId!, 4);
    resetNpc(retreater, { x: 180, z: 180 }, -Math.PI / 2, { integrity: 0.35, aggression: 0.2 });
    retreater.rzx.sharedIntent.actionKind = 'withdraw';
    retreater.rzx.sharedIntent.gesture = 'shrug';
    retreater.rzx.limbic.threat = 0.85;
    retreater.rzx.limbic.arousal = 0.78;
    retreater.vel = { x: -1.4, z: 0 };

    resetNpc(closeFearful, { x: 170, z: 180 }, Math.PI / 2, { aggression: 0.12, integrity: 0.7 });
    resetNpc(closeBrave, { x: 170, z: 183 }, Math.PI / 2, { aggression: 0.78, integrity: 0.95 });
    resetNpc(farPeer, { x: 112, z: 180 }, Math.PI / 2, { aggression: 0.25, integrity: 0.85 });

    closeFearful.relations[retreater.id] = { targetId: retreater.id, trust: 0.85, reliance: 0.7, wariness: 0.05, familiarity: 0.8, obligation: 0, sharedEvents: 3, lastInteractionTick: 0 };
    closeBrave.relations[retreater.id] = { targetId: retreater.id, trust: 0.75, reliance: 0.65, wariness: 0.05, familiarity: 0.8, obligation: 0, sharedEvents: 3, lastInteractionTick: 0 };
    farPeer.relations[retreater.id] = { targetId: retreater.id, trust: 0.85, reliance: 0.7, wariness: 0.05, familiarity: 0.8, obligation: 0, sharedEvents: 3, lastInteractionTick: 0 };

    const closeField = buildSpatialPerceptionField(w, closeFearful, hub0);
    const farField = buildSpatialPerceptionField(w, farPeer, hub0);
    assert.ok(closeField.retreatingAlly?.id === retreater.id, 'Scenario 7: close peer must perceive retreating_ally');
    assert.ok(
      (closeField.retreatingAlly?.perceptualStrength ?? 0) > (farField.retreatingAlly?.perceptualStrength ?? 0) + 0.35,
      'Scenario 7: close peer must perceive retreat much more strongly than distant peer',
    );

    // Emit social retreat signal & verify individual RZX-mediated reception (NOT blind cloning!)
    const evalRet = evaluatePredictiveMotivation(w, retreater, {
      subjectAction: 'withdraw',
      contextLabelRu: 'отход от угрозы',
      expectedResourceGain: 0,
      expectedDamage: 0.85,
      expectedSocialGain: 0,
      informationQuality: 0.85,
    });
    const sig = emitSocialPredictiveSignal(w, retreater, evalRet, 'gesture');
    assert.ok(sig !== null, 'Scenario 7: retreating NPC must emit observable flight/warning signal');

    const closeFearRx = perceiveSocialPredictiveSignals(w, closeFearful, 24, 48);
    const closeBraveRx = perceiveSocialPredictiveSignals(w, closeBrave, 24, 48);
    const farRx = perceiveSocialPredictiveSignals(w, farPeer, 24, 48);
    assert.ok(closeFearRx.length >= 1, 'Scenario 7: close fearful peer must receive retreat signal');
    assert.ok(closeBraveRx.length >= 1, 'Scenario 7: close brave peer must receive retreat signal');
    const farStrength = farRx[0]?.perceptualStrength ?? 0;
    assert.ok(
      (closeFearRx[0].perceptualStrength ?? 0) > farStrength + 0.25,
      'Scenario 7: distant peer receives much weaker signal than close peer',
    );
    console.log(
      `  [PASS] Scenario 7 (Retreating NPC & peer reactions): closeFear=${closeFearRx[0].ownReaction}(str=${closeFearRx[0].perceptualStrength?.toFixed(2)}), closeBrave=${closeBraveRx[0].ownReaction}, farStr=${farStrength.toFixed(2)}`,
    );
  }

  // -------------------------------------------------------------------------
  // SCENARIO 8 & 9: Event becomes MORE important on approach & LESS significant moving away
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const npc = getCleanLivingNpcs(w, w.hubs[0].factionId!, 1)[0];
    const eventPos: Vec2 = { x: 260, z: 260 };
    w.skirmishes.push({
      id: 'sk-s89',
      kind: 'interfaction',
      attackerId: 'a',
      defenderId: 'b',
      attackerFactionId: 'fac-a',
      defenderFactionId: 'fac-b',
      startedTick: w.tick,
      endsTick: w.tick + 25,
      location: eventPos,
      grainLooted: 0,
      casualties: [],
      summary: 'Локальная стычка',
    });

    // Approach: 80m -> 50m -> 25m -> 10m
    const approachDists = [80, 50, 25, 10];
    const approachRel: number[] = [];
    for (const d of approachDists) {
      resetNpc(npc, { x: eventPos.x - d, z: eventPos.z }, Math.PI / 2);
      const f = buildSpatialPerceptionField(w, npc, w.hubs[0]);
      const p = f.percepts.find((x) => x.id === 'sk-s89');
      approachRel.push(p?.effectivePull ?? 0);
    }
    assert.ok(
      approachRel[0] < approachRel[1] && approachRel[1] < approachRel[2] && approachRel[2] < approachRel[3],
      `Scenario 8: event pull must rise monotonically on approach: ${approachRel}`,
    );

    // Move away (facing away!): 10m -> 28m -> 55m -> 85m
    const recedeDists = [10, 28, 55, 85];
    const recedeRel: number[] = [];
    for (const d of recedeDists) {
      resetNpc(npc, { x: eventPos.x - d, z: eventPos.z }, -Math.PI / 2);
      const f = buildSpatialPerceptionField(w, npc, w.hubs[0]);
      const p = f.percepts.find((x) => x.id === 'sk-s89');
      recedeRel.push(p?.effectivePull ?? 0);
    }
    assert.ok(
      recedeRel[0] > recedeRel[1] && recedeRel[1] > recedeRel[2] && recedeRel[2] >= recedeRel[3],
      `Scenario 9: event pull must fall monotonically when moving away: ${recedeRel}`,
    );

    // Verify NO decision locking: sudden close threat immediately updates SharedIntent on next RZX step!
    resetNpc(npc, { x: eventPos.x - 8, z: eventPos.z }, Math.PI / 2, { aggression: 0.15, integrity: 0.4 });
    npc.rzx.sharedIntent.actionKind = 'forage';
    const closeF = buildSpatialPerceptionField(w, npc, w.hubs[0]);
    const immediateRes = stepRzxCognition(
      npc,
      {
        tick: w.tick + 1,
        energy: 0.85,
        hydration: 0.85,
        fatigue: 0.2,
        warmth: 0.85,
        integrity: 0.4,
        localGrain: 50,
        localTimber: 30,
        localStone: 25,
        nearbySubjectCount: 1,
        nearestOtherDist: 8,
        nearestOtherTrust: 0.2,
        nearestOtherWariness: 0.75,
        nearestOtherSpeaking: false,
        beaconNearbyLit: false,
        visibility: 0.9,
        noiseLevel: 0.25,
        inCrisis: false,
        memories: [],
        homeDist: 30,
        targetHubPos: w.hubs[0].pos,
        targetHubId: w.hubs[0].id,
        dominantPercept: closeF.dominantPercept,
        dominantThreatPercept: closeF.dominantThreat,
        spatialPercepts: closeF.percepts,
        spatialPerceptualAmbiguity: closeF.perceptualAmbiguity,
      },
      true,
      true,
    );
    assert.notEqual(
      immediateRes.state.sharedIntent.actionKind,
      'forage',
      'No decision locking: immediate close threat must allow instant intent re-evaluation',
    );
    console.log(
      `  [PASS] Scenarios 8 & 9 (Approach / Recede + instant re-evaluation): approach=[${approachRel.map((v) => v.toFixed(2)).join('→')}], recede=[${recedeRel.map((v) => v.toFixed(2)).join('→')}], newAct=${immediateRes.state.sharedIntent.actionKind}`,
    );
  }

  // -------------------------------------------------------------------------
  // SCENARIO 10: Obstacle restricts vision strongly but does NOT fully block hearing!
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    w.hourOfDay = 12;
    w.weather = 'clear-mist';
    const [observer, speaker] = getCleanLivingNpcs(w, w.hubs[0].factionId!, 2);
    const obsPos: Vec2 = { x: 300, z: 300 };
    const spkPos: Vec2 = { x: 316, z: 300 };
    resetNpc(observer, obsPos, Math.PI / 2); // looking straight toward speaker
    resetNpc(speaker, spkPos, -Math.PI / 2);
    speaker.talkPulse = 1.0;

    // Open line of sight first
    const openOcc = evaluateLineOcclusion(w, obsPos, spkPos);
    const openPercept = evaluateSpatialPercept(w, observer, {
      id: speaker.id,
      kind: 'social_npc',
      label: speaker.name,
      pos: spkPos,
      visualSalience: 1.0,
      acousticLoudness: 1.1,
      intrinsicSalience: 0.7,
      valencePolarity: 0.5,
      actionReachRadius: 20,
      speaking: true,
    });

    // Place a solid building directly between observer (300,300) and speaker (316,300)
    const wa = (w.worldAutonomy ?? {}) as { buildings?: Array<{ pos: Vec2; integrity: number; radius?: number }> };
    wa.buildings = [...(wa.buildings ?? []), { pos: { x: 308, z: 300 }, integrity: 1.0, radius: 3.0 }];
    w.worldAutonomy = wa as unknown as WorldState['worldAutonomy'];

    const wallOcc = evaluateLineOcclusion(w, obsPos, spkPos);
    const wallPercept = evaluateSpatialPercept(w, observer, {
      id: speaker.id,
      kind: 'social_npc',
      label: speaker.name,
      pos: spkPos,
      visualSalience: 1.0,
      acousticLoudness: 1.1,
      intrinsicSalience: 0.7,
      valencePolarity: 0.5,
      actionReachRadius: 20,
      speaking: true,
    });
    const acoust = evaluateAcoustics(w, speaker, observer, 'shout');

    assert.ok(openOcc.visionOcclusion < 0.2, 'Scenario 10: open sightline must be clear');
    assert.ok(wallOcc.visionOcclusion > 0.75, `Scenario 10: wall must strongly occlude vision (${wallOcc.visionOcclusion})`);
    assert.ok(wallOcc.audioTransmission >= 0.45, `Scenario 10: sound must partially pass wall (${wallOcc.audioTransmission})`);
    assert.ok(wallPercept.visualStrength < openPercept.visualStrength * 0.25, 'Scenario 10: visualStrength must drop sharply behind wall');
    assert.ok(wallPercept.audioStrength > 0.25, `Scenario 10: audioStrength must remain perceptible behind wall (${wallPercept.audioStrength})`);
    assert.equal(wallPercept.dominantChannel, 'hearing', 'Scenario 10: dominant channel behind wall must switch to hearing');
    assert.ok(wallPercept.perceptualConfidence < openPercept.perceptualConfidence, 'Scenario 10: occluded sound-only percept must have lower confidence than clear sight');
    assert.equal(acoust.canSee, false, 'Scenario 10: evaluateAcoustics must mark canSee=false behind wall');
    assert.equal(acoust.canHear, true, 'Scenario 10: evaluateAcoustics must still allow hearing shout behind wall');
    console.log(
      `  [PASS] Scenario 10 (Wall blocks vision, passes hearing): open(vis=${openPercept.visualStrength.toFixed(2)},conf=${openPercept.perceptualConfidence.toFixed(2)}) vs wall(vis=${wallPercept.visualStrength.toFixed(2)},aud=${wallPercept.audioStrength.toFixed(2)},conf=${wallPercept.perceptualConfidence.toFixed(2)},chan=${wallPercept.dominantChannel})`,
    );
  }

  // -------------------------------------------------------------------------
  // ARCHITECTURE INVARIANT: Non-military LOD === 0 & Gaze directionality
  // -------------------------------------------------------------------------
  {
    const w = createInitialWorld(4242);
    const npc = getCleanLivingNpcs(w, w.hubs[0].factionId!, 1)[0];
    resetNpc(npc, { x: 250, z: 250 }, Math.PI / 2); // facing +X
    const front = evaluateSpatialPercept(w, npc, {
      id: 'front-obj',
      kind: 'social_npc',
      label: 'Впереди',
      pos: { x: 270, z: 250 },
      visualSalience: 1.0,
      acousticLoudness: 0.2,
      intrinsicSalience: 0.6,
      valencePolarity: 0.3,
      actionReachRadius: 20,
    });
    const behind = evaluateSpatialPercept(w, npc, {
      id: 'behind-obj',
      kind: 'social_npc',
      label: 'Сзади',
      pos: { x: 230, z: 250 },
      visualSalience: 1.0,
      acousticLoudness: 0.2,
      intrinsicSalience: 0.6,
      valencePolarity: 0.3,
      actionReachRadius: 20,
    });
    assert.ok(front.visualStrength > behind.visualStrength * 1.8, 'Gaze cone: frontal visualStrength must exceed rear');
    assert.ok(Math.abs(front.audioStrength - behind.audioStrength) < 0.01, 'Hearing must remain omnidirectional');

    for (let t = 0; t < 20; t++) stepWorld(w, 0.25);
    const nonMilLodViolations = w.freqLab?.telemetry.nonMilitaryLodViolations.length ?? 0;
    assert.equal(nonMilLodViolations, 0, 'Non-military LOD must remain strictly 0');
    console.log('  [PASS] Invariants: Gaze directionality, omnidirectional hearing, nonMilLOD === 0');
  }

  console.log('ALL 10 SPATIAL PERCEPTION SCENARIOS PASSED!');
}

runAllScenarios();
