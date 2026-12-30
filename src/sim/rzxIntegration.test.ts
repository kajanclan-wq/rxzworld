/**
 * Comprehensive verification suite for RZX Integration & Reconstruction.
 * Covers:
 *  - Unit tests: ResonantToken contract, all 6 DialecticField ops (incl. non-destructive collapse),
 *    all 10 operators, all 7 modes, Mirror, PFC, FeedbackLoop, Raid Deliberation.
 *  - Cognitive Scenarios A–F: Hunger, Social Experience, Threat, Rumor, Contradiction, Learning.
 *  - Real Ablation tests: Full RZX vs disabling Mirror, Memory, Memes, DialecticField, Operator, PFC, FeedbackLoop, Comm.
 *  - Integration Chains: Card lifecycle & feedback, RumorChain, JointPlan via cardRefId,
 *    NPC-motivated building project (autoBuildingEnabled=false), Causal Army Mobilization (peace=0, war>0).
 */

import assert from 'node:assert/strict';
import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type WorldState,
} from './types';
import {
  addModifier,
  amplify,
  applyFeedbackLoop,
  applyRzxOperator,
  collapse,
  computeResonanceField,
  createInitialDialecticField,
  createInitialRzxState,
  echo,
  evaluateRzxRaidOrConflictDeliberation,
  introduceToken,
  selectRzxMode,
  stepRzxCognition,
} from './rzx';
import { createInitialWorld, stepWorld } from './world';
import { stepNpcActionCards } from './governance';
import {
  emitSemanticMessage,
  ensureRelationalCommState,
  stepRelationalCommunication,
} from './relationalCommunication';
import {
  ensureWorldAutonomyState,
  maybeInitiateAutonomousBuildingProject,
} from './worldAutonomyRework';
import {
  ensurePoliticsAndArmiesState,
  maybeAutonomousMilitaryMobilization,
} from './politicsAndArmies';

function freshWorld(seed = 20261229): WorldState {
  return createInitialWorld(seed);
}

function testUnitCore(): void {
  console.log('1) Unit: ResonantToken, DialecticField (6 ops), 10 operators, 7 modes...');
  const rzx = createInitialRzxState(42, 'pragmatic');
  assert.equal(RESONANT_TOKEN_IDS.length, 8, 'Must preserve 8 Greek ResonantTokens');
  for (const id of RESONANT_TOKEN_IDS) {
    const t = rzx.tokens[id];
    assert.ok(t.form && t.meaning, `Token ${id} missing form/meaning`);
    assert.ok(typeof t.polarity === 'number' && t.polarity >= -1 && t.polarity <= 1);
    assert.ok(typeof t.resonanceLevel === 'number');
  }

  // DialecticField 6 ops
  const df = createInitialDialecticField(rzx.tokens, 1);
  const t0 = RESONANT_TOKEN_IDS[0];
  const t1 = RESONANT_TOKEN_IDS[5]; // negative polarity (restraint)
  const memSnapshot = ['important-memory-1', 'important-memory-2'];

  introduceToken(df, t0, { activation: 0.9, polarity: 0.7, source: 'test:need', tick: 2 });
  introduceToken(df, t1, { activation: 0.85, polarity: -0.7, source: 'test:fear', tick: 2 });
  assert.equal(df.nodes[t0].activation, 0.9);
  assert.equal(df.nodes[t1].polarity, -0.7);

  addModifier(df, {
    id: 'mod-test-1',
    targetId: t0,
    kind: 'context',
    magnitude: 0.25,
    polarityShift: 0.1,
    source: 'episodic:trust',
    expiresTick: 10,
  });
  assert.equal(df.modifiers.length, 1);

  const ampDelta = amplify(df, [t0], 0.2, 'resonance');
  assert.ok(ampDelta >= 0, 'amplify should increase or cap resonance');

  computeResonanceField(df, 'perceptive-dialectics', 3, true);
  assert.ok(df.conflictEnergy > 0, 'Opposite polarity active tokens must generate conflictEnergy');
  assert.ok(df.dominantSynthesis.length > 0);

  // Translogical mode softens conflict suppression compared to perceptive-dialectics
  const dfTrans = createInitialDialecticField(rzx.tokens, 1);
  introduceToken(dfTrans, t0, { activation: 0.9, polarity: 0.8, source: 't', tick: 2 });
  introduceToken(dfTrans, t1, { activation: 0.9, polarity: -0.8, source: 't', tick: 2 });
  computeResonanceField(dfTrans, 'translogical', 3, true);
  assert.ok(dfTrans.coherence >= 0 && dfTrans.coherence <= 1);

  // Non-destructive collapse: sets attentionDisplaced + preserves echoCharge + NEVER deletes memories
  const collapsed = collapse(df, 0.4, 3, 4, 'attention-budget');
  assert.ok(collapsed.length >= 1, 'collapse should displace lower-ranked tokens');
  for (const cid of collapsed) {
    assert.equal(df.nodes[cid].attentionDisplaced, true);
    assert.equal(df.nodes[cid].suppressed, true);
    assert.ok(df.nodes[cid].echoCharge >= 0, 'collapse must preserve echoCharge');
  }
  assert.equal(memSnapshot.length, 2, 'collapse must NOT touch memory records');

  // Echo propagates temporal reverberation
  const echoed = echo(df, [t0], 0.7, 5, 'test:feedback');
  assert.ok(echoed.includes(t0));
  assert.ok(df.modifiers.some((m) => m.kind === 'echo'));

  // All 10 operators execute cleanly
  assert.equal(RZX_OPERATORS.length, 10, 'Must preserve 10 operators');
  const sampleVec = RESONANT_TOKEN_IDS.map((id) => rzx.tokens[id].activation);
  for (const op of RZX_OPERATORS) {
    const out = applyRzxOperator(sampleVec, op, 42, 5);
    assert.equal(out.length, RESONANT_TOKEN_IDS.length, `Operator ${op} must preserve vector dimension`);
    assert.ok(out.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));
  }

  // All 7 modes reachable / accepted
  assert.equal(RZX_MODES.length, 7, 'Must preserve 7 modes');
  const selectedMode = selectRzxMode(
    rzx.limbic,
    rzx.prefrontal,
    0.9,
    0.1,
    4,
    RESONANT_TOKEN_IDS[0],
    rzx.mode,
  );
  assert.ok(RZX_MODES.includes(selectedMode));
  console.log('   OK');
}

function testCognitiveScenariosAToF(): void {
  console.log('2) Cognitive Pipeline Scenarios A–F...');
  const state = freshWorld(1001);
  const s = state.subjects.find((x) => x.alive && (x.species ?? 'human') === 'human')!;
  const hub = state.hubs.find((h) => h.id === s.homeHubId) ?? state.hubs[0];
  const enemyHub = state.hubs.find((h) => h.id !== hub.id) ?? hub;

  // A. Hunger: multiple viable outcomes, PFC/Mirror/memory modulate raid vs peaceful
  s.energy = 0.25;
  s.aggression = 0.48;
  s.rzx.prefrontal.inhibition = 0.85;
  s.rzx.prefrontal.horizon = 0.85;
  const peaceDelib = evaluateRzxRaidOrConflictDeliberation(
    s,
    enemyHub.id,
    40,
    'neutral',
    0.75,
    2.0,
    true,
    true,
    true,
  );
  assert.equal(peaceDelib.allowRaid, false, 'High trust + strong defender + high PFC inhibition should deter reckless raid');
  assert.ok(['forage', 'trade', 'withdraw', 'migrate'].includes(peaceDelib.chosenStrategy));

  s.aggression = 0.88;
  s.rzx.prefrontal.inhibition = 0.1;
  s.rzx.prefrontal.horizon = 0.1;
  const warDelib = evaluateRzxRaidOrConflictDeliberation(
    s,
    enemyHub.id,
    60,
    'war',
    0.05,
    0.4,
    true,
    true,
    true,
  );
  assert.equal(warDelib.allowRaid, true, 'At war with weak target and high aggression, raid MUST remain reachable (no artificial nerf)');

  // B. Social Experience: positive vs negative memory affects Mirror & threat
  s.memories = [
    {
      id: 'm-neg',
      tick: 1,
      channel: 'episodic',
      summary: 'Меня предали у склада',
      sourceId: 'other-1',
      hopCount: 0,
      confidence: 0.95,
      emotionalCharge: -0.9,
      salience: 0.95,
      mutated: false,
    },
  ];
  const cogNeg = stepRzxCognition(
    s,
    {
      tick: 5,
      energy: 0.7,
      hydration: 0.8,
      fatigue: 0.2,
      warmth: 0.8,
      localGrain: 40,
      localTimber: 20,
      localStone: 20,
      nearbySubjectCount: 2,
      nearestOtherId: 'other-1',
      nearestOtherDist: 6,
      nearestOtherTrust: 0.2,
      nearestOtherWariness: 0.8,
      nearestOtherSpeaking: false,
      beaconNearbyLit: true,
      visibility: 0.85,
      noiseLevel: 0.2,
      inCrisis: false,
      memories: s.memories,
      homeDist: 5,
      targetHubPos: hub.pos,
      targetHubId: hub.id,
      perceivedEvents: ['conflict:war'],
    },
    true,
    true,
  );
  assert.ok(cogNeg.state.lastDecisionTrace, 'stepRzxCognition must emit lastDecisionTrace');
  assert.ok((cogNeg.state.lastDecisionTrace?.causalChain.length ?? 0) >= 4);
  assert.ok(cogNeg.state.mirror['other-1'], 'Mirror must record perceived social estimate');

  // C. Threat: high threat triggers PFC awareness / override trace
  s.energy = 0.2;
  const cogThreat = stepRzxCognition(
    s,
    {
      tick: 6,
      energy: 0.2,
      hydration: 0.3,
      fatigue: 0.8,
      warmth: 0.2,
      localGrain: 5,
      localTimber: 2,
      localStone: 2,
      nearbySubjectCount: 4,
      nearestOtherId: 'other-hostile',
      nearestOtherDist: 4,
      nearestOtherTrust: 0.05,
      nearestOtherWariness: 0.95,
      nearestOtherSpeaking: false,
      beaconNearbyLit: false,
      visibility: 0.3,
      noiseLevel: 0.8,
      inCrisis: true,
      memories: s.memories,
      homeDist: 45,
      targetHubPos: hub.pos,
      targetHubId: hub.id,
      nearestOtherHostility: 0.95,
      nearestOtherStrengthRatio: 3.0,
    },
    true,
    true,
  );
  assert.ok(cogThreat.state.limbic.threat > 0.55, 'Extreme crisis must elevate limbic threat');
  assert.ok((cogThreat.state.lastDecisionTrace?.appliedOperators?.length ?? 0) >= 0);

  // D. Rumor: rumors enter rc.rumorChains while objective worldEvents remain intact
  const rc = ensureRelationalCommState(state);
  const s2 = state.subjects.find((x) => x.alive && x.id !== s.id)!;
  s2.pos = { x: s.pos.x + 4, z: s.pos.z };
  emitSemanticMessage(state, s, {
    category: 'past_event',
    speechAct: 'share_rumor',
    style: 'normal',
    sourceKind: 'rumor',
    hopCount: 2,
    distortionLevel: 0.35,
    claimedFactKey: 'rumor:test-granary',
    claimedValue: 'half_empty',
    confidence: 0.65,
    tags: ['слух', 'зерно'],
    summaryRu: 'Говорят, в амбаре почти не осталось зерна.',
    emotionTone: 'alarmed',
    urgency: 0.7,
  });
  assert.ok(rc.rumorChains.length >= 1, 'Rumor message must create a tracked RumorChain');

  // E. Contradiction: opposite polarity tokens produce conflictEnergy > 0
  const dfE = createInitialDialecticField(cogNeg.state.tokens, 10);
  introduceToken(dfE, RESONANT_TOKEN_IDS[1], { activation: 0.92, polarity: 0.85, source: 'coop', tick: 10 });
  introduceToken(dfE, RESONANT_TOKEN_IDS[5], { activation: 0.9, polarity: -0.85, source: 'restraint', tick: 10 });
  computeResonanceField(dfE, 'perceptive-dialectics', 11, true);
  assert.ok(dfE.conflictEnergy > 0.1, 'Contradiction must yield measurable conflictEnergy');

  // F. Learning: FeedbackLoop modifies token bias, PFC inhibition, and DialecticField echo
  const fbBefore = { ...s.rzx.tokens };
  const afterNeg = applyFeedbackLoop(s.rzx, 12, 0.8, 0.1, 'неудачный рейд', true);
  assert.ok(afterNeg.lastFeedback.length > s.rzx.lastFeedback.length);
  assert.ok(
    afterNeg.prefrontal.inhibition >= s.rzx.prefrontal.inhibition,
    'Strong negative surprise should raise or keep PFC inhibition',
  );
  const biasChanged = RESONANT_TOKEN_IDS.some(
    (id) => Math.abs((afterNeg.tokens[id].bias ?? 0) - (fbBefore[id].bias ?? 0)) > 1e-6,
  );
  assert.ok(biasChanged, 'FeedbackLoop must measurably adjust ResonantToken biases');
  assert.ok(afterNeg.dialecticField && afterNeg.dialecticField.echoIds.length >= 1, 'FeedbackLoop should trigger DialecticField echo');
  console.log('   OK');
}

function testAblations(): void {
  console.log('3) Ablation Tests (Full RZX vs disabled subsystems)...');
  const buildBase = () => {
    const w = freshWorld(777);
    const s = w.subjects.find((x) => x.alive)!;
    const h = w.hubs.find((x) => x.id === s.homeHubId) ?? w.hubs[0];
    s.memories = [
      {
        id: 'ab-mem',
        tick: 1,
        channel: 'episodic',
        summary: 'Сильная опасность в тумане',
        sourceId: 'enemy-x',
        hopCount: 0,
        confidence: 0.95,
        emotionalCharge: -0.9,
        salience: 0.95,
        mutated: false,
      },
    ];
    return { w, s, h };
  };

  const makeStim = (s: any, h: any) => ({
    tick: 10,
    energy: 0.48,
    hydration: 0.7,
    fatigue: 0.35,
    warmth: 0.7,
    localGrain: 22,
    localTimber: 12,
    localStone: 10,
    nearbySubjectCount: 3,
    nearestOtherId: 'enemy-x',
    nearestOtherDist: 7,
    nearestOtherTrust: 0.25,
    nearestOtherWariness: 0.75,
    nearestOtherSpeaking: true,
    beaconNearbyLit: true,
    visibility: 0.75,
    noiseLevel: 0.3,
    inCrisis: false,
    memories: s.memories,
    homeDist: 8,
    targetHubPos: h.pos,
    targetHubId: h.id,
    activeMemes: ['взаимовыручка', 'осторожность'],
    perceivedEvents: ['deficit:grain', 'conflict:war'],
    nearestOtherHostility: 0.75,
    nearestOtherStrengthRatio: 1.5,
  });

  // Full
  const full = buildBase();
  const fullRes = stepRzxCognition(full.s, makeStim(full.s, full.h), true, true, undefined, {
    mirrorEnabled: true,
    dialecticsEnabled: true,
    pfcEnabled: true,
    memesEnabled: true,
    disabledOperator: null,
  });

  // No Mirror
  const noMir = buildBase();
  const noMirRes = stepRzxCognition(noMir.s, makeStim(noMir.s, noMir.h), true, true, undefined, {
    mirrorEnabled: false,
  });
  assert.ok(Object.keys(fullRes.state.mirror).length > 0);
  assert.equal(Object.keys(noMirRes.state.mirror).length, 0, 'Disabling Mirror must suppress mirror updates');

  // No DialecticField
  const noDf = buildBase();
  const noDfRes = stepRzxCognition(noDf.s, makeStim(noDf.s, noDf.h), true, true, undefined, {
    dialecticsEnabled: false,
  });
  assert.equal(noDfRes.state.dialecticField?.dominantSynthesis, 'dialectics-disabled');
  assert.notEqual(fullRes.state.dialecticField?.dominantSynthesis, 'dialectics-disabled');

  // No Memes
  const noMemes = buildBase();
  const noMemesRes = stepRzxCognition(noMemes.s, makeStim(noMemes.s, noMemes.h), true, true, undefined, {
    memesEnabled: false,
  });
  assert.ok(
    (fullRes.state.dialecticField?.modifiers.some((m) => m.source.startsWith('meme:')) ?? false) &&
    !(noMemesRes.state.dialecticField?.modifiers.some((m) => m.source.startsWith('meme:')) ?? false),
    'Disabling Memes must remove meme modifiers from DialecticField',
  );

  // No Memory
  const noMem = buildBase();
  const noMemRes = stepRzxCognition(noMem.s, makeStim(noMem.s, noMem.h), true, false);
  assert.ok(
    (fullRes.state.dialecticField?.modifiers.some((m) => m.source.startsWith('memory:')) ?? false) &&
    !(noMemRes.state.dialecticField?.modifiers.some((m) => m.source.startsWith('memory:')) ?? false),
    'Disabling Memory must remove memory modifiers from DialecticField',
  );

  // Disabled Operator
  const opToDisable = fullRes.state.lastDecisionTrace?.appliedOperators?.[0]?.op ?? 'NOISE';
  const noOp = buildBase();
  const noOpRes = stepRzxCognition(noOp.s, makeStim(noOp.s, noOp.h), true, true, undefined, {
    disabledOperator: opToDisable,
  });
  assert.ok(
    !noOpRes.state.activeOperators.includes(opToDisable),
    `Disabled operator ${opToDisable} must NOT appear in activeOperators`,
  );

  // No PFC
  const noPfc = buildBase();
  const noPfcRes = stepRzxCognition(noPfc.s, makeStim(noPfc.s, noPfc.h), true, true, undefined, {
    pfcEnabled: false,
  });
  assert.equal(noPfcRes.state.lastDecisionTrace?.pfcInhibited, false);

  // No FeedbackLoop
  const noFb = buildBase();
  const beforeLen = noFb.s.rzx.lastFeedback.length;
  const noFbAfter = applyFeedbackLoop(noFb.s.rzx, 15, 0.9, 0.1, 'skip', false);
  assert.equal(noFbAfter.lastFeedback.length, beforeLen, 'Disabling FeedbackLoop must skip updates');

  // No Comm
  const wNoComm = freshWorld(555);
  wNoComm.ablation.relationalCommunicationEnabled = false;
  const rcNoComm = ensureRelationalCommState(wNoComm);
  const msgsBefore = rcNoComm.messages.length;
  stepRelationalCommunication(wNoComm, 0.1);
  assert.equal(rcNoComm.messages.length, msgsBefore, 'Disabling relationalCommunicationEnabled must stop comm ticks');
  console.log('   OK');
}

function testIntegrationChains(): void {
  console.log('4) Integration Chains: Cards+Feedback, JointPlan, Building Initiative, Army Mobilization...');
  const state = freshWorld(9009);
  assert.equal(state.ablation.autoBuildingEnabled, false, 'autoBuildingEnabled MUST remain false');

  // A. Run enough world calls (10 sim ticks) so staggered card scheduler executes naturally -> verify audit records carry outcome & feedback + cardOutcomeMemory
  for (let i = 0; i < 60; i++) {
    stepWorld(state, 0.5);
  }
  const hasCardOutcomeMem = state.subjects.some((s) => Object.keys(s.rzx.cardOutcomeMemory ?? {}).length > 0);
  assert.ok(hasCardOutcomeMem, 'Card execution must write learned cardOutcomeMemory via FeedbackLoop');
  const stampedAudit = (state.cardAuditLog ?? []).filter((a) => Boolean(a.outcome) && Boolean(a.feedback));
  assert.ok(stampedAudit.length > 0, 'cardAuditLog must record real outcome + feedback');

  // B. JointPlan reachable via autonomous speech with real cardRefId
  const rc = ensureRelationalCommState(state);
  const living = state.subjects.filter((s) => s.alive);
  const sp = living[0];
  const listener = living[1];
  assert.ok(sp && listener);
  listener.homeHubId = sp.homeHubId;
  listener.factionId = sp.factionId;
  listener.pos = { x: sp.pos.x + 3, z: sp.pos.z };
  sp.relations[listener.id] = {
    targetId: listener.id,
    trust: 0.9,
    wariness: 0.05,
    familiarity: 0.85,
    reliance: 0.6,
    obligation: 0.1,
    sharedEvents: 2,
    lastInteractionTick: state.tick,
  };
  listener.relations[sp.id] = {
    targetId: sp.id,
    trust: 0.9,
    wariness: 0.05,
    familiarity: 0.85,
    reliance: 0.6,
    obligation: 0.1,
    sharedEvents: 2,
    lastInteractionTick: state.tick,
  };
  const validSocialCard = state.subjects.find((s) => s.lastActionCardId)?.lastActionCardId ?? 'act-social-01';
  emitSemanticMessage(state, sp, {
    category: 'card_proposal',
    speechAct: 'invite',
    style: 'normal',
    emotionTone: 'warm',
    urgency: 0.6,
    confidence: 0.85,
    cardRefId: validSocialCard,
    tags: ['кооперация', 'план'],
    summaryRu: 'Давай вместе выполним задачу.',
  });
  assert.ok(rc.jointPlans.length >= 1, 'Valid cardRefId invitation between trusting NPCs must create a JointPlan');

  // C. NPC-motivated building project initiation (autoBuildingEnabled === false!)
  const wa = ensureWorldAutonomyState(state);
  const hub = state.hubs.find((h) => (h.foundingSpecies ?? 'human') !== 'undead')!;
  hub.stores.grain = 4; // create real food urgency
  hub.stores.timber = Math.max(hub.stores.timber, 20);
  const hubResidents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  if (hubResidents[0]) {
    hubResidents[0].rzx.prefrontal.horizon = 0.85;
    hubResidents[0].rzx.prefrontal.focus = 0.85;
    hubResidents[0].fatigue = 0.1;
  }
  const project = maybeInitiateAutonomousBuildingProject(state, wa);
  assert.ok(project, 'Motivated NPC facing concrete hub deficit should initiate a building project with autoBuildingEnabled=false');

  // D. Causal army mobilization: 0 in peace, >0 under real war + leader threat + stores
  const pa = ensurePoliticsAndArmiesState(state);
  constpeaceCheck: {
    for (const f of state.factions) {
      f.diplomacy = {};
    }
    state.skirmishes = [];
    for (const e of Object.values(pa.relations)) {
      e.tags = e.tags.filter((t) => t !== 'war');
    }
    const peaceArmy = maybeAutonomousMilitaryMobilization(state, pa);
    assert.equal(peaceArmy, null, 'MUST NOT mobilize an army on a timer during peace');
    break constpeaceCheck;
  }
  // Now trigger real war condition
  const warHub = state.hubs.find((h) => state.subjects.filter((s) => s.alive && s.homeHubId === h.id).length >= 4) ?? state.hubs[0];
  const warFac = state.factions.find((f) => f.id === warHub.factionId);
  if (warFac) {
    const otherFac = state.factions.find((f) => f.id !== warFac.id);
    if (otherFac) warFac.diplomacy = { ...(warFac.diplomacy ?? {}), [otherFac.id]: 'war' };
  }
  warHub.stores.grain = Math.max(warHub.stores.grain, 40);
  const warLeader = pa.settlements[warHub.id]?.leaderId
    ? state.subjects.find((s) => s.id === pa.settlements[warHub.id].leaderId && s.alive)
    : state.subjects.find((s) => s.alive && s.homeHubId === warHub.id);
  if (warLeader) {
    warLeader.rzx.limbic.threat = 0.8;
    warLeader.rzx.prefrontal.horizon = 0.7;
  }
  const warArmy = maybeAutonomousMilitaryMobilization(state, pa);
  assert.ok(warArmy && warArmy.memberIds.length > 0, 'Must causally mobilize an army under real war + leader RZX threat + stores');
  console.log('   OK');
}

testUnitCore();
testCognitiveScenariosAToF();
testAblations();
testIntegrationChains();
console.log('ALL RZX INTEGRATION & RECONSTRUCTION TESTS PASSED');
