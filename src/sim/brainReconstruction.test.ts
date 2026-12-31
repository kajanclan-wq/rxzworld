/**
 * Comprehensive Causal, Integration, 10-Way Ablation & Multi-Scale Performance Test Suite
 * for the RZX Character Brain Fundamental Cognitive Architecture Reconstruction (Section 16).
 */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { createInitialWorld, stepWorld } from './world';
import {
  applyFeedbackLoop,
  createInitialRzxState,
  stepRzxCognition,
  type RzxStimulus,
} from './rzx';
import {
  MAX_SUBJECT_MEMORIES,
  commitExecutionFeedback,
  encodeMemory,
  ingestCognitiveSignal,
  recordMemeApplication,
  requestNpcDirective,
  retrieveMemoriesForChannels,
  stepMemoryLifecycle,
  submitIntentProposal,
  triggerEmergencyReflex,
} from './brainCore';
import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type AblationConfig,
  type RzxOperator,
  type Subject,
  type WorldState,
} from './types';
import {
  ensureRelationalCommState,
  stepJointPlans,
  type JointPlan,
} from './relationalCommunication';
import {
  emitSocialClaim,
  ensureSocialEpistemicsState,
  evaluateClaimThroughSocialBuffer,
  executeSocialBehaviorCard,
} from './socialEpistemicsJustice';
import { SOCIAL_CARD_BY_ID } from './socialFriendshipCards';
import {
  buildPredictiveAdjustmentsForRzx,
  getLatestPredictiveAdjustments,
  setPredictiveAblation,
} from './predictiveCognition';
import {
  completeActiveTaskAndMaybeResume,
  transitionNpcTask,
} from './rzxPredictiveMotivation';
import {
  ensureNpcAgeProfile,
  transmitCulturalMemeWithAge,
} from './civilizationReconstruction';
import { populateSubjectsForStressTest } from './frequencyLab';

function makeStimulus(overrides: Partial<RzxStimulus> = {}): RzxStimulus {
  return {
    tick: 10,
    energy: 0.72,
    hydration: 0.75,
    fatigue: 0.25,
    warmth: 0.78,
    integrity: 0.92,
    packLoadRatio: 0.2,
    localGrain: 42,
    localTimber: 36,
    localStone: 28,
    localWater: 48,
    localTools: 4,
    workshopLevel: 0.55,
    beaconFuelLow: false,
    wornRoadNearby: false,
    fairOpenNearby: true,
    pilotingTransport: false,
    migrating: false,
    isEnvoy: false,
    hasTimberRate: true,
    hasStoneRate: true,
    hasWaterRate: true,
    nearbySubjectCount: 3,
    nearestOtherId: 'subj-peer-1',
    nearestOtherDist: 14,
    nearestOtherTrust: 0.55,
    nearestOtherWariness: 0.25,
    nearestOtherResentment: 0.12,
    nearestOtherSpeaking: true,
    nearestOtherApproaching: false,
    nearestOtherArmed: false,
    beaconNearbyLit: true,
    visibility: 0.92,
    noiseLevel: 0.15,
    inCrisis: false,
    memories: [],
    homeDist: 18,
    targetHubPos: { x: 0, z: 0 },
    targetHubId: 'castle-central',
    activeMemes: ['cooperation', 'trade-fair'],
    perceivedEvents: ['на площади спокойно'],
    nearestOtherHostility: 0.18,
    nearestOtherStrengthRatio: 1.0,
    activeDecreeCount: 1,
    decreeCompliancePressure: 0.3,
    beliefContradiction: 0.1,
    ...overrides,
  };
}

function makeTestSubject(id = 'test-npc-1', seed = 42): Subject {
  const w = createInitialWorld(seed);
  const base = structuredClone(w.subjects[0]);
  base.id = id;
  base.name = `Тест-${id}`;
  base.rzx = createInitialRzxState(seed, 'observant');
  base.memories = [];
  return base;
}

// ============================================================================
// 16.1 TWO COGNITIVE CHANNELS & INTERHEMISPHERIC SYNTHESIS
// ============================================================================
function testTwoChannelsAndSynthesis(): void {
  console.log('16.1) Left/Right Cognitive Channels & Interhemispheric Synthesis...');

  // A. Right Channel spatialClarity actively impacts confidence, Mirror uncertainty & decisions
  const clearSubj = makeTestSubject('rc-clear', 101);
  const fogSubj = makeTestSubject('rc-fog', 101);
  const clearRes = stepRzxCognition(
    clearSubj,
    makeStimulus({ visibility: 0.96, noiseLevel: 0.08, nearestOtherDist: 14, nearestOtherApproaching: true, nearestOtherArmed: true }),
    true,
    true,
  );
  const fogRes = stepRzxCognition(
    fogSubj,
    makeStimulus({ visibility: 0.14, noiseLevel: 0.82, nearestOtherDist: 14, nearestOtherApproaching: true, nearestOtherArmed: true }),
    true,
    true,
  );

  assert.ok(clearRes.state.rightPacket && fogRes.state.rightPacket, 'RightChannelPacket must be produced before decision');
  assert.ok(clearRes.state.leftPacket && fogRes.state.leftPacket, 'LeftChannelPacket must be produced before decision');
  assert.ok(clearRes.state.lastSynthesis && fogRes.state.lastSynthesis, 'HemisphericSynthesis must be produced');
  assert.ok(
    clearRes.state.rightChannel.spatialClarity > fogRes.state.rightChannel.spatialClarity + 0.3,
    `Clear visibility must yield much higher spatialClarity (${clearRes.state.rightChannel.spatialClarity} vs ${fogRes.state.rightChannel.spatialClarity})`,
  );
  const clearMirrorUnc = clearRes.state.mirror['subj-peer-1']?.uncertainty ?? 0;
  const fogMirrorUnc = fogRes.state.mirror['subj-peer-1']?.uncertainty ?? 0;
  assert.ok(
    fogMirrorUnc > clearMirrorUnc + 0.1,
    `Low spatialClarity in fog must raise Mirror uncertainty (${fogMirrorUnc} vs ${clearMirrorUnc})`,
  );

  // B. Left vs Right conflict produces measurable interhemisphericTension without hard override
  const conflictSubj = makeTestSubject('lr-conflict', 102);
  // Left strongly social/normative (trusting, decree, cooperative memes), Right physically threatened/exhausted/dark
  const conflictStim = makeStimulus({
    visibility: 0.25,
    fatigue: 0.82,
    energy: 0.28,
    integrity: 0.42,
    nearestOtherTrust: 0.85,
    nearestOtherWariness: 0.15,
    nearestOtherArmed: true,
    nearestOtherApproaching: true,
    nearestOtherHostility: 0.72,
    activeDecreeCount: 3,
    decreeCompliancePressure: 0.85,
    pendingMandateText: 'Приказ удерживать пост и вести переговоры',
    pendingMandateKind: 'report',
    pendingMandateTrust: 0.85,
    activeMemes: ['cooperation', 'law', 'duty'],
    beliefContradiction: 0.75,
  });
  const conflictRes = stepRzxCognition(conflictSubj, conflictStim, true, true);
  assert.ok(
    (conflictRes.state.lastSynthesis?.interhemisphericTension ?? 0) > 0.15,
    `Left-Right conflict must produce real interhemisphericTension (got ${conflictRes.state.lastSynthesis?.interhemisphericTension})`,
  );
  assert.ok(
    (conflictRes.state.leftPacket?.hypotheses.length ?? 0) >= 2,
    'Left channel must generate competing fallible hypotheses',
  );

  // C. Disabling Left vs Right channel measurably alters cognitive state & decision scores
  const baseSubj = makeTestSubject('chan-base', 103);
  const noLeftSubj = makeTestSubject('chan-base', 103);
  const noRightSubj = makeTestSubject('chan-base', 103);
  const rFull = stepRzxCognition(baseSubj, conflictStim, true, true, undefined, { leftChannelEnabled: true, rightChannelEnabled: true });
  const rNoLeft = stepRzxCognition(noLeftSubj, conflictStim, true, true, undefined, { leftChannelEnabled: false, rightChannelEnabled: true });
  const rNoRight = stepRzxCognition(noRightSubj, conflictStim, true, true, undefined, { leftChannelEnabled: true, rightChannelEnabled: false });

  const scoreMap = (r: ReturnType<typeof stepRzxCognition>) =>
    Object.fromEntries((r.state.lastDecisionTrace?.competingIntents ?? []).map((c) => [c.action, c.score]));
  const sFull = scoreMap(rFull);
  const sNoL = scoreMap(rNoLeft);
  const sNoR = scoreMap(rNoRight);
  const diffLeft = JSON.stringify(sFull) !== JSON.stringify(sNoL);
  const diffRight = JSON.stringify(sFull) !== JSON.stringify(sNoR);
  assert.ok(diffLeft, 'Disabling Left Channel must measurably alter decision scoring');
  assert.ok(diffRight, 'Disabling Right Channel must measurably alter decision scoring');
  console.log(
    `   PASS (clarClear=${clearRes.state.rightChannel.spatialClarity.toFixed(2)}, clarFog=${fogRes.state.rightChannel.spatialClarity.toFixed(2)}, mirrorUncFog=${fogMirrorUnc.toFixed(2)}, tension=${conflictRes.state.lastSynthesis?.interhemisphericTension.toFixed(2)})`,
  );
}

// ============================================================================
// 16.2 LIMBIC SYSTEM & PREFRONTAL CORTEX (PFC)
// ============================================================================
function testLimbicAndPfc(): void {
  console.log('16.2) Limbic Signals & PFC Modulation/Inhibition...');

  // A. Typed CognitiveSignal drains into Limbic & respects rzxLimbicEnabled ablation
  const sOn = makeTestSubject('limbic-on', 201);
  const sOff = makeTestSubject('limbic-on', 201);
  const threatBefore = sOn.rzx.limbic.threat;
  ingestCognitiveSignal(sOn, {
    kind: 'PhysicalInjuryReceived',
    sourceId: 'raider-1',
    sourceModule: 'combat',
    intensity: 0.85,
    confidence: 0.95,
    contextTag: 'wound-test',
    tick: 10,
  }, true);
  ingestCognitiveSignal(sOff, {
    kind: 'PhysicalInjuryReceived',
    sourceId: 'raider-1',
    sourceModule: 'combat',
    intensity: 0.85,
    confidence: 0.95,
    contextTag: 'wound-test',
    tick: 10,
  }, false);
  assert.ok(sOn.rzx.limbic.threat > threatBefore + 0.15, 'PhysicalInjuryReceived must raise limbic threat when Limbic is enabled');
  assert.equal(sOff.rzx.limbic.threat, threatBefore, 'Disabling rzxLimbicEnabled must block limbic threat mutation');

  // B. High threat does NOT blindly force withdraw when duty/mandate/courage/PFC context overrides panic
  const braveGuard = makeTestSubject('brave-guard', 202);
  braveGuard.silhouette = 'guard';
  braveGuard.loyalty = 0.95;
  braveGuard.aggression = 0.72;
  braveGuard.rzx.prefrontal.inhibition = 0.85;
  braveGuard.rzx.prefrontal.horizon = 0.88;
  braveGuard.rzx.limbic.threat = 0.74;
  // Submit a high-priority duty proposal to hold patrol line despite fear
  submitIntentProposal(braveGuard, {
    proposerModule: 'guardDuty',
    actionKind: 'patrol',
    intentCategory: 'defend',
    goal: 'Защита ворот под давлением',
    urgency: 0.92,
    priority: 0.95,
    risk: 0.45,
    confidence: 0.88,
    expectedOutcome: 0.76,
    interruptible: true,
    motivationBasis: 'долг стражи сильнее страха',
    origin: 'mandate',
    createdTick: 10,
    expiresTick: 30,
  });
  const braveRes = stepRzxCognition(
    braveGuard,
    makeStimulus({
      inCrisis: true,
      nearestOtherHostility: 0.72,
      nearestOtherArmed: true,
      nearestOtherStrengthRatio: 0.7,
      activeDecreeCount: 2,
      decreeCompliancePressure: 0.8,
      pendingMandateKind: 'scout',
      pendingMandateTrust: 0.92,
    }),
    true,
    true,
  );
  assert.notEqual(
    braveRes.state.sharedIntent.actionKind,
    'withdraw',
    `High threat with strong duty/mandate/PFC must NOT blindly force withdraw (got ${braveRes.state.sharedIntent.actionKind})`,
  );

  // C. PFC gates reckless proposals in requestNpcDirective when inhibition is high
  const w = createInitialWorld(203);
  const cautious = w.subjects[0];
  cautious.rzx.prefrontal.inhibition = 0.95;
  cautious.rzx.prefrontal.horizon = 0.92;
  cautious.rzx.limbic.threat = 0.85;
  const reckless = requestNpcDirective(w, cautious, {
    proposerModule: 'recklessTest',
    actionKind: 'patrol',
    intentCategory: 'combat',
    priority: 0.25,
    urgency: 0.2,
    risk: 0.96,
    confidence: 0.3,
    expectedOutcome: 0.15,
    reasonRu: 'безрассудная вылазка',
  });
  assert.equal(reckless.accepted, false, `High-inhibition PFC must reject reckless low-priority combat proposal (got accepted=${reckless.accepted})`);

  // D. Toggling PFC changes decision scoring / overrides
  const pfcOnSubj = makeTestSubject('pfc-cmp', 204);
  const pfcOffSubj = makeTestSubject('pfc-cmp', 204);
  pfcOnSubj.rzx.prefrontal.inhibition = 0.92;
  pfcOffSubj.rzx.prefrontal.inhibition = 0.92;
  const pfcStim = makeStimulus({
    inCrisis: true,
    localGrain: 65,
    localTimber: 48,
    localStone: 36,
    energy: 0.62,
    fatigue: 0.48,
    nearestOtherId: 'hostile-stranger',
    nearestOtherDist: 10,
    nearestOtherHostility: 0.86,
    nearestOtherArmed: true,
    nearestOtherStrengthRatio: 2.6,
  });
  const rPfcOn = stepRzxCognition(pfcOnSubj, pfcStim, true, true, undefined, { pfcEnabled: true });
  const rPfcOff = stepRzxCognition(pfcOffSubj, pfcStim, true, true, undefined, { pfcEnabled: false });
  assert.ok(
    rPfcOn.state.sharedIntent.actionKind !== rPfcOff.state.sharedIntent.actionKind ||
      rPfcOn.state.lastDecisionTrace?.pfcInhibited !== rPfcOff.state.lastDecisionTrace?.pfcInhibited ||
      JSON.stringify(rPfcOn.state.lastDecisionTrace?.competingIntents) !== JSON.stringify(rPfcOff.state.lastDecisionTrace?.competingIntents),
    'Toggling PFC must measurably alter cognitive decision output',
  );
  console.log(`   PASS (braveAction=${braveRes.state.sharedIntent.actionKind}, recklessRejected=${!reckless.accepted}, pfcOn=${rPfcOn.state.sharedIntent.actionKind} vs pfcOff=${rPfcOff.state.sharedIntent.actionKind})`);
}

// ============================================================================
// 16.3 RZX META-LANGUAGE (8 TOKENS, 10 OPERATORS, 7 MODES, ACTIVE METASYNTAX)
// ============================================================================
function testRzxMetaLanguageAndMetaSyntax(): void {
  console.log('16.3) RZX 8 Tokens, 10 Operators, 7 Modes, Active MetaSyntax, Collapse & Echo...');

  // A. Active MetaSyntax runs BEFORE DialecticField & scoring -> disabling it changes DialecticField & scores
  const msOnSubj = makeTestSubject('ms-test', 301);
  const msOffSubj = makeTestSubject('ms-test', 301);
  msOnSubj.rzx.metaSyntaxLinkWeights = { 'act:converse': 0.85, 'act:patrol': -0.75 };
  msOffSubj.rzx.metaSyntaxLinkWeights = { 'act:converse': 0.85, 'act:patrol': -0.75 };
  const msStim = makeStimulus({
    nearestOtherDist: 9,
    nearestOtherSpeaking: true,
    nearestOtherTrust: 0.72,
    activeMemes: ['cooperation', 'trade-fair', 'craft'],
    beliefContradiction: 0.45,
  });
  const rMsOn = stepRzxCognition(msOnSubj, msStim, true, true, undefined, { metaSyntaxEnabled: true });
  const rMsOff = stepRzxCognition(msOffSubj, msStim, true, true, undefined, { metaSyntaxEnabled: false });

  const dfChanged =
    rMsOn.state.dialecticField?.coherence !== rMsOff.state.dialecticField?.coherence ||
    rMsOn.state.dialecticField?.conflictEnergy !== rMsOff.state.dialecticField?.conflictEnergy ||
    rMsOn.state.lastSynthesis?.metaSyntaxCoherence !== rMsOff.state.lastSynthesis?.metaSyntaxCoherence;
  const scoresChanged =
    JSON.stringify(rMsOn.state.lastDecisionTrace?.competingIntents) !==
    JSON.stringify(rMsOff.state.lastDecisionTrace?.competingIntents);
  assert.ok(dfChanged || scoresChanged, 'Disabling active MetaSyntax must measurably alter DialecticField and/or intent scoring');

  // B. Verify all 8 ResonantTokens exist & activate, and sweep stimuli to verify modes & operators
  assert.equal(Object.keys(rMsOn.state.tokens).length, RESONANT_TOKEN_IDS.length, 'All 8 ResonantTokens must be present');
  const seenModes = new Set<string>();
  const seenOps = new Set<RzxOperator>();
  const scenarios: Array<Partial<RzxStimulus>> = [
    { visibility: 0.95, inCrisis: false, nearbySubjectCount: 5, nearestOtherSpeaking: true, fairOpenNearby: true },
    { visibility: 0.15, noiseLevel: 0.9, inCrisis: true, energy: 0.18, localGrain: 4, nearestOtherHostility: 0.9 },
    { visibility: 0.85, nearbySubjectCount: 0, nearestOtherId: undefined, nearestOtherDist: 999, fatigue: 0.88 },
    { visibility: 0.5, beliefContradiction: 0.95, activeDecreeCount: 4, decreeCompliancePressure: 0.9, activeMemes: ['m1', 'm2', 'm3'] },
    { visibility: 0.35, noiseLevel: 0.65, nearestOtherDist: 8, nearestOtherWariness: 0.85, nearestOtherApproaching: true },
    { visibility: 0.9, fairOpenNearby: true, localGrain: 90, nearbySubjectCount: 8, nearestOtherTrust: 0.95, activeMemes: ['coop', 'ritual', 'art'] },
    { visibility: 0.2, noiseLevel: 0.85, inCrisis: true, integrity: 0.25, nearestOtherHostility: 0.95, beliefContradiction: 0.85 },
  ];
  const sweepSubj = makeTestSubject('sweep-rzx', 302);
  for (let i = 0; i < 28; i++) {
    const sc = scenarios[i % scenarios.length];
    const res = stepRzxCognition(sweepSubj, makeStimulus({ ...sc, tick: 20 + i * 3 }), true, true);
    sweepSubj.rzx = res.state;
    seenModes.add(res.state.mode);
    for (const op of res.state.activeOperators) seenOps.add(op);
  }
  assert.ok(seenModes.size >= 3, `Multiple RZX modes must be reachable across stimuli (got ${seenModes.size}: ${Array.from(seenModes).join(', ')})`);
  assert.ok(seenOps.size >= 5, `Multiple RZX operators must fire across stimuli (got ${seenOps.size}: ${Array.from(seenOps).join(', ')})`);
  assert.equal(RZX_MODES.length, 7);
  assert.equal(RZX_OPERATORS.length, 10);

  // C. Collapse does NOT destroy Subject.memories, and Echo preserves bounded temporal influence
  const memSubj = makeTestSubject('collapse-mem', 303);
  encodeMemory(memSubj, {
    tick: 5,
    channel: 'episodic',
    summary: 'Важное прямое наблюдение у моста',
    sourceId: 'self',
    hopCount: 0,
    confidence: 0.95,
    emotionalCharge: -0.75,
    salience: 0.9,
    mutated: false,
  }, true);
  const memCountBefore = memSubj.memories.length;
  const collapseRes = stepRzxCognition(
    memSubj,
    makeStimulus({ tick: 15, inCrisis: true, noiseLevel: 0.92, beliefContradiction: 0.95, memories: memSubj.memories }),
    true,
    true,
  );
  assert.equal(memSubj.memories.length, memCountBefore, 'DialecticField collapse must NEVER delete Subject.memories');
  const anyFinite = Object.values(collapseRes.state.dialecticField!.nodes).every(
    (n) => Number.isFinite(n.resonanceLevel) && Number.isFinite(n.echoCharge) && n.echoCharge >= 0 && n.echoCharge <= 1,
  );
  assert.ok(anyFinite, 'All DialecticField node resonance & echoCharge values must remain finite and bounded [0,1]');
  console.log(`   PASS (modesSeen=${seenModes.size}/7, opsSeen=${seenOps.size}/10, msChanged=${dfChanged || scoresChanged}, memoriesPreserved=${memSubj.memories.length})`);
}

// ============================================================================
// 16.4 UNIFIED MEMORY LIFECYCLE, NON-TELEPATHY & UNIFIED MEME STAGES
// ============================================================================
function testMemoryLifecycleAndMemes(): void {
  console.log('16.4) Unified Memory Lifecycle, Rumor Dedup, Locality & Meme Mastery...');

  const w = createInitialWorld(401);
  const npc = w.subjects[0];
  npc.memories = [];

  // A. Non-independent retelling guard (same source repeating rumor does NOT inflate confidence!)
  const r1 = encodeMemory(npc, {
    tick: 10,
    channel: 'rumor',
    summary: 'Слух: у реки видели разбойников',
    sourceId: 'gossip-1',
    hopCount: 2,
    confidence: 0.45,
    emotionalCharge: -0.4,
    salience: 0.5,
    objectiveEventId: 'ev-rumor-1',
    mutated: true,
  }, true)!;
  const confAfterFirst = r1.confidence;
  const rRepeat = encodeMemory(npc, {
    tick: 14,
    channel: 'rumor',
    summary: 'Слух: у реки видели разбойников',
    sourceId: 'gossip-1', // SAME source!
    hopCount: 2,
    confidence: 0.45,
    emotionalCharge: -0.4,
    salience: 0.5,
    objectiveEventId: 'ev-rumor-1',
    mutated: true,
  }, true)!;
  assert.equal(npc.memories.length, 1, 'Repeating same rumor from same source must NOT duplicate trace');
  assert.equal(rRepeat.confidence, confAfterFirst, 'Same-source retelling must NOT artificially inflate confidence');

  // Independent corroborating source DOES increase confidence
  encodeMemory(npc, {
    tick: 16,
    channel: 'rumor',
    summary: 'Слух: у реки видели разбойников',
    sourceId: 'witness-2', // INDEPENDENT source!
    hopCount: 1,
    confidence: 0.75,
    emotionalCharge: -0.4,
    salience: 0.6,
    objectiveEventId: 'ev-rumor-1',
    mutated: false,
  }, true);
  assert.ok(npc.memories[0].confidence > confAfterFirst + 0.05, 'Independent corroborating witness must raise confidence');

  // B. Cap enforcement (MAX_SUBJECT_MEMORIES = 36)
  for (let i = 0; i < 48; i++) {
    encodeMemory(npc, {
      tick: 20 + i,
      channel: i % 2 === 0 ? 'spatial' : 'semantic',
      summary: `Уникальный след памяти #${i}`,
      sourceId: `src-${i}`,
      hopCount: 0,
      confidence: 0.6,
      emotionalCharge: i % 3 === 0 ? 0.4 : -0.3,
      salience: 0.4 + (i % 5) * 0.1,
      location: i % 2 === 0 ? { x: i * 2, z: 0 } : undefined,
      mutated: false,
    }, true);
  }
  assert.ok(npc.memories.length <= MAX_SUBJECT_MEMORIES, `Memory list must be capped at ${MAX_SUBJECT_MEMORIES} (got ${npc.memories.length})`);

  // C. Channel-partitioned retrieval (Left=semantic/social/rumor, Right=spatial/procedural)
  const ret = retrieveMemoriesForChannels(npc, 70, true, { x: 10, z: 0 });
  assert.ok(ret.leftMemories.length > 0, 'Left channel must retrieve semantic/social/rumor/episodic memories');
  assert.ok(ret.rightMemories.length > 0, 'Right channel must retrieve spatial/procedural memories');
  assert.ok(
    ret.rightMemories.every((m) => m.channel === 'spatial' || m.channel === 'procedural' || Boolean(m.location)),
    'Right channel memories must be spatial/procedural/located',
  );

  // D. Time-based decay, consolidation & forgetting without altering world causalLog
  const decaySubj = w.subjects[1];
  decaySubj.memories = [];
  const causalLenBefore = w.causalLog.length;
  encodeMemory(decaySubj, {
    tick: 1,
    channel: 'rumor',
    summary: 'Слабый старый слух о погоде',
    sourceId: 'passerby',
    hopCount: 3,
    confidence: 0.22,
    emotionalCharge: -0.05,
    salience: 0.18,
    mutated: true,
  }, true);
  encodeMemory(decaySubj, {
    tick: 1,
    channel: 'episodic',
    summary: 'Сильное прямое воспоминание о спасении',
    sourceId: 'self',
    hopCount: 0,
    confidence: 0.95,
    emotionalCharge: 0.85,
    salience: 0.92,
    mutated: false,
  }, true);
  decaySubj.rzx.lastMemoryLifecycleTick = 0;
  for (let t = 30; t <= 420; t += 30) {
    stepMemoryLifecycle(decaySubj, t, true);
  }
  assert.equal(decaySubj.memories.some((m) => m.summary.includes('Слабый старый слух')), false, 'Decayed low-salience rumor must eventually be forgotten');
  const strongMem = decaySubj.memories.find((m) => m.summary.includes('Сильное прямое'));
  assert.ok(strongMem && strongMem.consolidated, 'Strong direct emotional memory must consolidate and survive');
  assert.equal(w.causalLog.length, causalLenBefore, 'Forgetting personal memories must NEVER alter world causalLog history');

  // E. Unified Meme Progression (acquired -> practiced -> mastered) + CulturalCard bridge + Age plasticity
  const rc = ensureRelationalCommState(w);
  const actorState = rc.actors[npc.id] ?? {
    subjectId: npc.id,
    memes: {},
    speechCooldown: 0,
    lastSpokenTick: 0,
  };
  rc.actors[npc.id] = actorState;
  actorState.memes['meme-coop'] = {
    id: 'meme-coop',
    tag: 'cooperation',
    ruleRu: 'Делись ресурсами с союзниками в нужде',
    ruleEn: 'Share resources with allies in need',
    domain: 'social',
    tokenBias: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.28 },
    sourceId: 'hub-0',
    state: 'acquired',
    exposures: 4,
    applications: 0,
    strength: 0.68,
    lastTick: 10,
  };
  if (npc.culture) {
    npc.culture.acquiredCulturalCards = ['cult-card-ritual-1'];
  }
  recordMemeApplication(w, npc, ['cooperation'], true);
  assert.equal(actorState.memes['meme-coop'].state, 'practiced', 'First meme application must transition acquired -> practiced');
  assert.equal(actorState.memes['meme-coop'].applications, 1);
  recordMemeApplication(w, npc, ['cooperation'], true);
  recordMemeApplication(w, npc, ['cooperation'], true);
  assert.equal(actorState.memes['meme-coop'].state, 'mastered', 'Repeated successful applications must transition practiced -> mastered');
  assert.ok(
    (npc.actionCardRepertoire ?? []).includes('cult-card-ritual-1'),
    'acquiredCulturalCards must bridge into subject.actionCardRepertoire',
  );

  // Age learningPlasticity differentiates young vs elder cultural meme transmission
  const young = w.subjects[2];
  const elder = w.subjects[3];
  const teacher = w.subjects[4];
  const profYoung = ensureNpcAgeProfile(w, young);
  const profElder = ensureNpcAgeProfile(w, elder);
  profYoung.cognitive.learningPlasticity = 0.92;
  profElder.cognitive.learningPlasticity = 0.34;
  young.pos = { x: teacher.pos.x + 3, z: teacher.pos.z + 2 };
  elder.pos = { x: teacher.pos.x + 4, z: teacher.pos.z + 1 };
  teacher.experience['craft-tools'] = 0.85;
  young.experience['craft-tools'] = 0.1;
  elder.experience['craft-tools'] = 0.1;
  const txY = transmitCulturalMemeWithAge(w, teacher, young, 'craft-tools', 'teach');
  const txE = transmitCulturalMemeWithAge(w, teacher, elder, 'craft-tools', 'teach');
  assert.ok(
    txY.learned && txE.learned && txY.gain > txE.gain,
    `Young NPC (higher learningPlasticity) must adopt meme faster than elder (${txY.gain.toFixed(3)} vs ${txE.gain.toFixed(3)})`,
  );

  console.log(`   PASS (cap=${npc.memories.length}/${MAX_SUBJECT_MEMORIES}, memeFinal=${actorState.memes['meme-coop'].state}, youngGain=${txY.gain.toFixed(3)} > elderGain=${txE.gain.toFixed(3)})`);
}

// ============================================================================
// 16.5 UNIFIED INTENT ARBITRATION, CARDS, SOCIAL BUFFER, JOINTPLAN & PREDICTION
// ============================================================================
function testUnifiedIntentArbitrationAndIntegration(): void {
  console.log('16.5) Unified Intent Arbitration, SocialBuffer, Cards, Reflex, JointPlan & Predictive Input...');

  const w = createInitialWorld(501);
  const npc = w.subjects[0];
  const peer = w.subjects[1];
  peer.homeHubId = npc.homeHubId;
  peer.pos = { x: npc.pos.x + 5, z: npc.pos.z + 3 };

  // A. Competing IntentProposals arbitrated into one coherent intent
  submitIntentProposal(npc, {
    proposerModule: 'economy',
    actionKind: 'forage',
    intentCategory: 'work',
    goal: 'Собрать зерно',
    urgency: 0.4,
    priority: 0.42,
    risk: 0.1,
    confidence: 0.75,
    expectedOutcome: 0.7,
    interruptible: true,
    motivationBasis: 'плановая работа',
    origin: 'autonomous',
    createdTick: w.tick,
    expiresTick: w.tick + 20,
  });
  submitIntentProposal(npc, {
    proposerModule: 'diplomacy',
    actionKind: 'trade-fair',
    intentCategory: 'trade',
    goal: 'Срочный обмен на ярмарке',
    urgency: 0.9,
    priority: 0.92,
    risk: 0.12,
    confidence: 0.9,
    expectedOutcome: 0.88,
    interruptible: true,
    motivationBasis: 'высокий приоритет ярмарки',
    origin: 'autonomous',
    createdTick: w.tick,
    expiresTick: w.tick + 20,
  });
  const arbRes = stepRzxCognition(npc, makeStimulus({ tick: w.tick, fairOpenNearby: true }), true, true);
  assert.ok(arbRes.state.activeExecutionPlan, 'Arbitration must produce an activeExecutionPlan');
  assert.equal(arbRes.state.sharedIntent.actionKind, 'trade-fair', 'Higher-value competing IntentProposal must win arbitration');

  // B. Right-channel physical exhaustion gate blocks non-reflex strenuous directive
  npc.fatigue = 0.96;
  npc.energy = 0.09;
  if (npc.rzx.rightPacket) npc.rzx.rightPacket.motorReadiness = 0.2;
  npc.rzx.rightChannel.motorReadiness = 0.2;
  const exhaustRes = requestNpcDirective(w, npc, {
    proposerModule: 'workOrder',
    actionKind: 'build',
    intentCategory: 'build',
    priority: 0.65,
    urgency: 0.5,
    risk: 0.2,
    reasonRu: 'тяжёлая стройка при истощении',
  });
  assert.equal(exhaustRes.accepted, false, 'Right-channel exhaustion gate must refuse strenuous non-reflex work');
  // Restore energy for remaining checks
  npc.fatigue = 0.2;
  npc.energy = 0.85;
  if (npc.rzx.rightPacket) npc.rzx.rightPacket.motorReadiness = 0.85;
  npc.rzx.rightChannel.motorReadiness = 0.85;

  // C. SocialBuffer behavioralResponse submits a real IntentProposal
  const se = ensureSocialEpistemicsState(w);
  const claim = emitSocialClaim(w, {
    kind: 'threat_warning',
    authorNpcId: peer.id,
    sourceNpcId: peer.id,
    subjectNpcId: w.subjects[2].id,
    targetNpcIds: [npc.id],
    contentRu: 'На границе замечен вооружённый отряд',
    isTrueObjectively: true,
    sourceConfidence: 0.92,
    emotionalCharge: 0.88,
    independentWitnessIds: [peer.id, w.subjects[3].id],
  });
  npc.relations[peer.id] = {
    targetId: peer.id,
    trust: 0.88,
    wariness: 0.08,
    familiarity: 0.8,
    resentment: 0,
    reliance: 0.6,
    obligation: 0.2,
    sharedEvents: 4,
    lastInteractionTick: w.tick,
  };
  const proposalsBefore = npc.rzx.pendingProposals?.length ?? 0;
  const bufEval = evaluateClaimThroughSocialBuffer(w, npc, claim);
  assert.ok(bufEval.behavioralResponse !== 'ignore', `Trusted threat warning should trigger behavioralResponse (got ${bufEval.behavioralResponse})`);
  assert.ok(
    (npc.rzx.pendingProposals?.length ?? 0) > proposalsBefore ||
      npc.rzx.pendingProposals?.some((p) => p.proposerModule === 'socialBuffer'),
    'SocialBuffer behavioralResponse must enqueue a real IntentProposal into npc.rzx.pendingProposals',
  );
  void se;

  // D. Social Card routes through requestNpcDirective & emits causal feedback
  const fbBefore = npc.rzx.lastFeedback.length;
  const firstSocialCardId = Object.keys(SOCIAL_CARD_BY_ID)[0];
  const scRes = executeSocialBehaviorCard(w, npc, peer, firstSocialCardId);
  assert.ok(scRes.ok, `Social behavior card (${firstSocialCardId}) should execute when approved by brain`);
  assert.ok(npc.rzx.lastFeedback.length > fbBefore, 'Social behavior card must commit causal FeedbackLoop record');

  // E. Emergency Reflex sets isReflex=true & Interrupted task resumes cleanly
  transitionNpcTask(w, npc, 'craft-tools', {
    origin: 'autonomous',
    motivationRu: 'ковка инструмента',
    priority: 0.65,
    expectedOutcome: 0.75,
  });
  const reflexIntent = triggerEmergencyReflex(w, npc, 'combatTest', 'withdraw', 'retreat', { x: 0, z: 0 }, 'внезапный удар');
  assert.equal(reflexIntent.isReflex, true, 'Emergency reflex must be explicitly marked isReflex: true');
  assert.equal(npc.rzx.activeExecutionPlan?.isReflex, true);
  transitionNpcTask(w, npc, 'withdraw', {
    origin: 'crisis',
    motivationRu: 'уклонение от удара',
    priority: 0.95,
    expectedOutcome: 0.7,
    interruptReasonRu: 'аварийный рефлекс',
  });
  const resumed = completeActiveTaskAndMaybeResume(w, npc, 'completed');
  assert.ok(resumed?.actionKind === 'craft-tools' || npc.rzx.sharedIntent.actionKind === 'craft-tools', 'Task continuity must resume interrupted craft-tools task after reflex completes');

  // F. Executable JointPlan lifecycle advances & completes with causal feedback
  const rc = ensureRelationalCommState(w);
  const jp: JointPlan = {
    id: 'jp-test-1',
    goalRu: 'Совместная починка ворот',
    initiatorId: npc.id,
    participantIds: [npc.id, peer.id],
    roles: { [npc.id]: 'initiator', [peer.id]: 'partner' },
    location: { x: npc.pos.x + 2, z: npc.pos.z + 2 },
    createdTick: w.tick,
    status: 'forming',
    progress: 0,
  };
  rc.jointPlans.push(jp);
  const fbNpcPreJp = npc.rzx.lastFeedback.length;
  for (let i = 0; i < 6; i++) {
    w.tick += 2;
    stepJointPlans(w);
  }
  assert.equal(jp.status, 'completed', `JointPlan with co-located participants must complete (got ${jp.status}, progress=${jp.progress})`);
  assert.ok(jp.completedTick !== undefined, 'Completed JointPlan must record completedTick');
  assert.ok(npc.rzx.lastFeedback.length > fbNpcPreJp, 'JointPlan completion must emit causal feedback into participants');

  // G. SubjectiveWorldModel / PredictiveCognition adjustments flow into stepRzxCognition
  buildPredictiveAdjustmentsForRzx(w, npc, ['forage', 'withdraw', 'converse', 'patrol'], peer.id);
  const cachedPred = getLatestPredictiveAdjustments(w, npc.id, 60);
  assert.ok(cachedPred && Object.keys(cachedPred.adjustments).length > 0, 'PredictiveCognition must cache bounded adjustments for RZX');
  const predNo = stepRzxCognition(makeTestSubject('pred-cmp', 502), makeStimulus(), true, true);
  const topNo = predNo.state.sharedIntent.actionKind;
  const predYes = stepRzxCognition(
    makeTestSubject('pred-cmp', 502),
    makeStimulus({
      predictionAdjustments: { [topNo]: -0.45, observe: 0.45, patrol: 0.45 },
      predictionSummary: 'прогноз: риск набега',
    }),
    true,
    true,
  );
  assert.ok(
    predNo.state.sharedIntent.actionKind !== predYes.state.sharedIntent.actionKind ||
      JSON.stringify(predNo.state.lastDecisionTrace?.competingIntents) !==
        JSON.stringify(predYes.state.lastDecisionTrace?.competingIntents),
    'predictionAdjustments from SubjectiveWorldModel must measurably alter RZX intent scoring',
  );

  console.log(`   PASS (arbWinner=${arbRes.state.sharedIntent.actionKind}, exhaustBlocked=${!exhaustRes.accepted}, jpStatus=${jp.status}, predKeys=${Object.keys(cachedPred.adjustments).length})`);
}

// ============================================================================
// 16.6 CAUSAL FEEDBACKLOOP, BACKFIRED TRACKING & STRICT DETERMINISM
// ============================================================================
function testCausalFeedbackAndDeterminism(): void {
  console.log('16.6) Causal FeedbackLoop Attribution & Seed Determinism...');

  const w = createInitialWorld(601);
  const sSelf = w.subjects[0];
  const sExt = w.subjects[1];
  sSelf.rzx = createInitialRzxState(601, 'pragmatic');
  sExt.rzx = createInitialRzxState(601, 'pragmatic');
  sSelf.memories = [];
  sExt.memories = [];

  // Self-caused failure vs external world_surprise must yield distinct causal updates!
  commitExecutionFeedback(w, sSelf, 0.85, 0.15, 'сам не справился со стройкой', {
    outcomeKind: 'failure',
    selfCaused: true,
    actionKind: 'build',
  });
  commitExecutionFeedback(w, sExt, 0.85, 0.15, 'внезапная буря сорвала стройку', {
    outcomeKind: 'unexpected',
    selfCaused: false,
    externalFactor: 'storm_surprise',
    actionKind: 'build',
  });

  const wSelf = sSelf.rzx.metaSyntaxLinkWeights?.['act:build'] ?? 0;
  const wExt = sExt.rzx.metaSyntaxLinkWeights?.['act:build'] ?? 0;
  assert.ok(
    Math.abs(wSelf) > Math.abs(wExt) + 0.04,
    `External surprise must dampen self-blame weight penalty vs self-caused failure (self=${wSelf}, ext=${wExt})`,
  );
  assert.ok(
    sExt.memories.some((m) => m.tags?.includes('external-surprise')),
    'External surprise must encode a spatial external-surprise memory trace',
  );
  assert.ok(
    sExt.rzx.pendingSignals?.some((sig) => sig.kind === 'PredictionFailed'),
    'External surprise must emit a typed PredictionFailed CognitiveSignal',
  );

  // Verify applyFeedbackLoop attribution directly preserves lastFeedback fields
  const fbRec = sExt.rzx.lastFeedback[sExt.rzx.lastFeedback.length - 1];
  assert.equal(fbRec.selfCaused, false);
  assert.equal(fbRec.outcomeKind, 'unexpected');

  // Strict Seed Determinism across full world simulation
  const wA = createInitialWorld(7777);
  const wB = createInitialWorld(7777);
  for (let i = 0; i < 60; i++) {
    stepWorld(wA, 0.5);
    stepWorld(wB, 0.5);
  }
  const snap = (wState: WorldState) => ({
    tick: wState.tick,
    intents: wState.subjects.slice(0, 12).map((s) => ({
      id: s.id,
      act: s.rzx.sharedIntent.actionKind,
      mode: s.rzx.mode,
      threat: Number(s.rzx.limbic.threat.toFixed(4)),
      clar: Number(s.rzx.rightChannel.spatialClarity.toFixed(4)),
      coh: Number((s.rzx.dialecticField?.coherence ?? 0).toFixed(4)),
      pos: [Number(s.pos.x.toFixed(3)), Number(s.pos.z.toFixed(3))],
    })),
  });
  assert.deepEqual(snap(wA), snap(wB), 'Two worlds with identical seed must produce bit-identical cognitive & spatial trajectories');

  // Verify applyFeedbackLoop honors feedbackEnabled = false
  const noFbState = createInitialRzxState(602, 'pragmatic');
  const afterDisabled = applyFeedbackLoop(noFbState, 10, 0.9, 0.1, 'disabled', false, { outcomeKind: 'failure', selfCaused: true });
  assert.equal(afterDisabled.lastFeedback.length, 0, 'Disabling feedbackEnabled must skip FeedbackLoop updates');

  console.log(`   PASS (selfW=${wSelf.toFixed(3)}, extW=${wExt.toFixed(3)}, deterministic=100%)`);
}

// ============================================================================
// 16.7 10-WAY MULTI-SEED ABLATION STUDY
// ============================================================================
interface AblationMetrics {
  name: string;
  uniqueActions: number;
  withdrawShare: number;
  avgTension: number;
  avgClarity: number;
  avgConfidence: number;
  pfcOverrides: number;
  feedbackCount: number;
  memoryAvg: number;
  actionSignature: string;
}

function runAblationConfig(
  name: string,
  patch: Partial<AblationConfig>,
  seeds: number[],
  steps = 72,
  disablePredictive = false,
): AblationMetrics {
  let uniqueSet = new Set<string>();
  let totalActs = 0;
  let withdrawActs = 0;
  let tensionSum = 0;
  let claritySum = 0;
  let confSum = 0;
  let subjSamples = 0;
  let pfcOverrides = 0;
  let feedbackCount = 0;
  let memSum = 0;
  const sigParts: string[] = [];

  for (const seed of seeds) {
    const w = createInitialWorld(seed);
    Object.assign(w.ablation, patch);
    if (disablePredictive) setPredictiveAblation(w, { enabled: false });
    for (let i = 0; i < steps; i++) {
      stepWorld(w, 0.5);
    }
    const alive = w.subjects.filter((s) => s.alive);
    for (const s of alive) {
      const act = s.rzx.sharedIntent.actionKind;
      uniqueSet.add(act);
      totalActs++;
      if (act === 'withdraw' || act === 'seek-shelter') withdrawActs++;
      tensionSum += s.rzx.lastSynthesis?.interhemisphericTension ?? 0;
      claritySum += s.rzx.rightChannel.spatialClarity;
      confSum += s.rzx.sharedIntent.confidence;
      if (s.rzx.lastDecisionTrace?.pfcInhibited) pfcOverrides++;
      feedbackCount += s.rzx.lastFeedback.length;
      memSum += s.memories.length;
      subjSamples++;
    }
    sigParts.push(alive.slice(0, 10).map((s) => `${s.rzx.sharedIntent.actionKind}:${s.rzx.mode}`).join('|'));
  }

  return {
    name,
    uniqueActions: uniqueSet.size,
    withdrawShare: totalActs > 0 ? Number((withdrawActs / totalActs).toFixed(3)) : 0,
    avgTension: subjSamples > 0 ? Number((tensionSum / subjSamples).toFixed(3)) : 0,
    avgClarity: subjSamples > 0 ? Number((claritySum / subjSamples).toFixed(3)) : 0,
    avgConfidence: subjSamples > 0 ? Number((confSum / subjSamples).toFixed(3)) : 0,
    pfcOverrides,
    feedbackCount,
    memoryAvg: subjSamples > 0 ? Number((memSum / subjSamples).toFixed(2)) : 0,
    actionSignature: sigParts.join(' || '),
  };
}

function testTenWayAblation(): void {
  console.log('16.7) 10-Way Multi-Seed Ablation Study (Full RZX vs 9 Subsystem Ablations)...');
  const seeds = [1101, 2202, 3303];
  const configs: Array<{ name: string; patch: Partial<AblationConfig>; disablePredictive?: boolean }> = [
    { name: '1_FULL_RZX', patch: {} },
    { name: '2_NO_METASYNTAX', patch: { rzxMetaSyntaxEnabled: false } },
    { name: '3_NO_LEFT_CHANNEL', patch: { rzxLeftChannelEnabled: false } },
    { name: '4_NO_RIGHT_CHANNEL', patch: { rzxRightChannelEnabled: false } },
    { name: '5_NO_LIMBIC', patch: { rzxLimbicEnabled: false } },
    { name: '6_NO_PFC', patch: { rzxPfcEnabled: false } },
    { name: '7_NO_DIALECTIC_FIELD', patch: { rzxDialecticsEnabled: false } },
    { name: '8_NO_FEEDBACK_LOOP', patch: { feedbackEnabled: false } },
    { name: '9_NO_MEMORY', patch: { memoryEnabled: false } },
    { name: '10_NO_PREDICTIVE', patch: {}, disablePredictive: true },
  ];

  const results = configs.map((c) => runAblationConfig(c.name, c.patch, seeds, 66, Boolean(c.disablePredictive)));
  const full = results[0];

  console.log('\n   Variant                 | UniqAct | Withdraw | Tension | Clarity | Conf  | PfcInh | FbCnt | AvgMem | DiffVsFull');
  console.log('   ------------------------+---------+----------+---------+---------+-------+--------+-------+--------+-----------');
  let distinctAblations = 0;
  for (const r of results) {
    const differs =
      r.actionSignature !== full.actionSignature ||
      r.avgTension !== full.avgTension ||
      r.avgClarity !== full.avgClarity ||
      r.avgConfidence !== full.avgConfidence ||
      r.feedbackCount !== full.feedbackCount ||
      r.memoryAvg !== full.memoryAvg ||
      r.pfcOverrides !== full.pfcOverrides;
    if (r.name !== full.name && differs) distinctAblations++;
    console.log(
      `   ${r.name.padEnd(23)} | ${String(r.uniqueActions).padStart(7)} | ${r.withdrawShare.toFixed(3).padStart(8)} | ${r.avgTension.toFixed(3).padStart(7)} | ${r.avgClarity.toFixed(3).padStart(7)} | ${r.avgConfidence.toFixed(3).padStart(5)} | ${String(r.pfcOverrides).padStart(6)} | ${String(r.feedbackCount).padStart(5)} | ${r.memoryAvg.toFixed(2).padStart(6)} | ${r.name === full.name ? 'BASELINE' : differs ? 'CAUSAL' : 'SAME'}`,
    );
  }
  console.log('');

  assert.equal(results.find((r) => r.name === '8_NO_FEEDBACK_LOOP')!.feedbackCount, 0, 'No-FeedbackLoop ablation must record 0 feedback entries');
  assert.ok(
    results.find((r) => r.name === '9_NO_MEMORY')!.memoryAvg <= full.memoryAvg,
    'No-Memory ablation must not grow subject memories',
  );
  assert.ok(
    distinctAblations >= 7,
    `At least 7 of 9 ablations must show measurable causal difference vs Full RZX (got ${distinctAblations}/9)`,
  );
  console.log(`   PASS (${distinctAblations}/9 ablations demonstrated distinct measurable causal contributions)`);
}

// ============================================================================
// MULTI-SCALE PERFORMANCE BENCHMARK (DEFAULT & 1000+ NPCs)
// ============================================================================
function testMultiScalePerformance(): void {
  console.log('Perf) Multi-Scale Performance Benchmark (Default & 1000+ NPCs, Zero Non-Military LOD)...');

  // Scale 1: Default world (~60-80 NPCs), 30 steps
  const wSmall = createInitialWorld(8801);
  const smallNpcs = wSmall.subjects.filter((s) => s.alive).length;
  const tS0 = performance.now();
  for (let i = 0; i < 30; i++) stepWorld(wSmall, 0.5);
  const smallTotalMs = performance.now() - tS0;
  const smallAvgMs = smallTotalMs / 30;

  // Scale 2: 1050 NPCs via official FrequencyLab stress helper, 12 steps
  const wLarge = createInitialWorld(8802);
  populateSubjectsForStressTest(wLarge, 1050);
  const largeNpcs = wLarge.subjects.filter((s) => s.alive).length;
  assert.ok(largeNpcs >= 1000, `Stress world must contain 1000+ alive NPCs (got ${largeNpcs})`);
  const tL0 = performance.now();
  for (let i = 0; i < 12; i++) stepWorld(wLarge, 0.5);
  const largeTotalMs = performance.now() - tL0;
  const largeAvgMs = largeTotalMs / 12;
  const nonMilLod = wLarge.freqLab?.lastNonMilitaryLodCount ?? 0;

  assert.equal(nonMilLod, 0, 'Architectural invariant: non-military LOD count MUST remain 0 even at 1000+ NPCs');
  assert.ok(smallAvgMs < 80, `Default scale avg step must stay fast (<80ms, got ${smallAvgMs.toFixed(2)}ms)`);
  assert.ok(largeAvgMs < 950, `1000+ NPC avg step must remain sustainable (<950ms, got ${largeAvgMs.toFixed(2)}ms)`);
  console.log(
    `   PASS (small: ${smallNpcs} NPCs -> ${smallAvgMs.toFixed(2)}ms/step; large: ${largeNpcs} NPCs -> ${largeAvgMs.toFixed(2)}ms/step; nonMilLOD=${nonMilLod})`,
  );
}

// Execute all tests sequentially
testTwoChannelsAndSynthesis();
testLimbicAndPfc();
testRzxMetaLanguageAndMetaSyntax();
testMemoryLifecycleAndMemes();
testUnifiedIntentArbitrationAndIntegration();
testCausalFeedbackAndDeterminism();
testTenWayAblation();
testMultiScalePerformance();
console.log('\nALL RZX CHARACTER BRAIN RECONSTRUCTION TESTS (16.1-16.7 + MULTI-SCALE PERF) PASSED!');
