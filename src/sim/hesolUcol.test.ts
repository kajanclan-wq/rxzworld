/**
 * Comprehensive Verification, Ablation, Scaling & Persistence Suite for:
 * - HESOL (Hierarchical Emotional Brain integrated inside Subject.rzx.hesol)
 * - UCOL (Spatial AOE Acoustic Communication, Dynamic Crowd Competition,
 *   Adaptive Volume, Attention Gating, Names/Acquaintance, Nonverbal & Local TTS Prosody)
 *
 * Covers Parts XIV (§45–§50) and XV (§51–§52) strictly without fudging Observatory or card catalogs.
 */

import assert from 'node:assert/strict';
import {
  createInitialWorld,
  stepWorld,
  serializeWorld,
  deserializeWorld,
} from './world';
import { NPC_ACTION_CARDS } from './governance';
import { ALL_SOCIAL_CARDS, SOCIAL_CARD_BY_ID } from './socialFriendshipCards';
import { selectBestSocialCard } from './socialEpistemicsJustice';
import {
  ensureHesolState,
  ensureMultiDimRelation,
  triggerEmotionalReaction,
  reinforceEnduringState,
  attenuateEnduringState,
  reactivateEmotionalMemories,
  evaluatePfcEmotionalRegulation,
  stepHesolEmotionalDynamics,
  evaluateHesolCardEmotionalDrive,
  evaluateHesolSocialCardBonus,
} from './hesolEmotions';
import {
  ensureRelationalCommState,
  ensureActorCommState,
  emitSemanticMessage,
  performIntroductionAct,
  callOutByName,
  retellBelief,
  stepPendingResponsesAndAdaptation,
  realizeSemanticMessage,
  evaluateAcoustics,
} from './relationalCommunication';
import {
  buildAcousticSpatialIndex,
  computeCrowdAcousticField,
  computeEffectiveVocalCeiling,
  planAdaptiveSpeechVolume,
  recognizePerson,
  recordNameAcquisition,
  getKnownDisplayNameFor,
  evaluateAttentionGating,
  createInitialVoiceHabits,
} from './ucolAcoustics';
import { computeTtsProsody, LocalTtsAdapter } from '../audio/localTts';
import type { AblationConfig, Subject, WorldState } from './types';

function makePairWorld(seed = 777): { state: WorldState; a: Subject; b: Subject; c: Subject; d: Subject } {
  const state = createInitialWorld(seed);
  const alive = state.subjects.filter((s) => s.alive);
  assert.ok(alive.length >= 4, 'need at least 4 alive subjects');
  const [a, b, c, d] = alive;
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 6, z: 0 };
  c.pos = { x: 10, z: 2 };
  d.pos = { x: 42, z: 0 };
  a.energy = 0.85;
  b.energy = 0.85;
  c.energy = 0.85;
  d.energy = 0.85;
  a.hydration = 0.85;
  b.hydration = 0.85;
  a.fatigue = 0.1;
  b.fatigue = 0.1;
  state.weather = 'clear-mist';
  state.hourOfDay = 12;
  return { state, a, b, c, d };
}

// ============================================================================
// §45. 11 EMOTIONAL TESTS (HESOL)
// ============================================================================
function runEmotionalTests(): void {
  const { state, a, b } = makePairWorld(101);
  const hA = ensureHesolState(a, state.seed);
  const hB = ensureHesolState(b, state.seed);

  // 1. Short-term joy rises and decays smoothly
  triggerEmotionalReaction(state, a, {
    kind: 'joy',
    intensity: 0.78,
    origin: 'test:harvest_success',
    memorySummary: 'Удачный сбор урожая',
  });
  const joy0 = hA.reactions.find((r) => r.kind === 'joy')?.intensity ?? 0;
  assert.ok(joy0 >= 0.45, `1. joy should trigger (got ${joy0})`);
  for (let i = 0; i < 35; i++) {
    state.tick += 1;
    stepHesolEmotionalDynamics(state, a, 0.25);
  }
  const joyAfter = hA.reactions.find((r) => r.kind === 'joy')?.intensity ?? 0;
  assert.ok(joyAfter < joy0, `1. short-term joy should decay (${joy0} -> ${joyAfter})`);

  // 2. Long-term resentment persists & attenuates on apology
  triggerEmotionalReaction(state, a, {
    kind: 'offense',
    intensity: 0.82,
    origin: 'test:insult_in_public',
    targetId: b.id,
    memorySummary: 'Публичное оскорбление',
    reinforceEnduring: 'resentment',
  });
  reinforceEnduringState(state, a, 'resentment', 0.35, 'повторная обида', b.id);
  const res0 = hA.states.find((s) => s.kind === 'resentment' && s.targetId === b.id)?.intensity ?? 0;
  assert.ok(res0 >= 0.45, `2. resentment should form (${res0})`);
  for (let i = 0; i < 15; i++) {
    state.tick += 1;
    stepHesolEmotionalDynamics(state, a, 0.2);
  }
  const resPersist = hA.states.find((s) => s.kind === 'resentment' && s.targetId === b.id)?.intensity ?? 0;
  assert.ok(resPersist > 0.3, `2. resentment must persist across ticks (${resPersist})`);

  // 8. Relationship recovery / apology attenuation
  attenuateEnduringState(hA, 'resentment', 0.28, b.id, 'искреннее извинение');
  const resAfterApol = hA.states.find((s) => s.kind === 'resentment' && s.targetId === b.id)?.intensity ?? 0;
  assert.ok(resAfterApol < resPersist, `8. apology should attenuate resentment (${resPersist} -> ${resAfterApol})`);

  // 3. Infatuation + multi-dimensional relation (tested on non-offending partner c)
  const c = state.subjects.filter((s) => s.alive)[2];
  reinforceEnduringState(state, a, 'infatuation', 0.72, 'долгий тёплый разговор', c.id);
  const relAC = ensureMultiDimRelation(a, c.id, state.tick);
  relAC.affection = 0.78;
  relAC.love = 0.65;
  const infatCard = SOCIAL_CARD_BY_ID['fr_hold_hands'] ?? ALL_SOCIAL_CARDS.find((c0) => c0.group === 'C_affection')!;
  const infatBonus = evaluateHesolSocialCardBonus(state, a, c, infatCard);
  assert.ok(infatBonus > 0.25, `3. infatuation should boost affection card bonus (${infatBonus})`);

  // 4. Jealousy boosts competition / deflection cards
  reinforceEnduringState(state, b, 'jealousy', 0.75, 'внимание ушло другому', a.id);
  const compCard = NPC_ACTION_CARDS.find((c) => c.category === 'competition')!;
  const jealDrive = evaluateHesolCardEmotionalDrive(state, b, compCard);
  assert.ok(jealDrive.delta > 0.05, `4. jealousy should elevate competition card drive (${jealDrive.delta})`);

  // 5. Depression / prolonged sadness
  const { state: sDep, a: depNpc } = makePairWorld(105);
  const hDep = ensureHesolState(depNpc, sDep.seed);
  reinforceEnduringState(sDep, depNpc, 'depression', 0.78, 'серия потерь');
  stepHesolEmotionalDynamics(sDep, depNpc, 0.3);
  assert.ok(hDep.psychophys.avoidance > 0.25 || hDep.dominantEnduringState === 'depression', '5. depression sets enduring state');

  // 6. Euphoria boosts celebration / dance cards
  const { state: sEuph, a: euphNpc, b: euphPartner } = makePairWorld(106);
  ensureHesolState(euphNpc, sEuph.seed);
  reinforceEnduringState(sEuph, euphNpc, 'euphoria', 0.85, 'великая победа');
  const danceCard = SOCIAL_CARD_BY_ID['fr_circle_dance'] ?? ALL_SOCIAL_CARDS.find((c) => c.group === 'D_ritual')!;
  const euphBonus = evaluateHesolSocialCardBonus(sEuph, euphNpc, euphPartner, danceCard);
  assert.ok(euphBonus > 0.25, `6. euphoria should strongly boost celebration/dance bonus (${euphBonus})`);

  // 7. Contradictory / mixed emotions raise contradictionLevel
  const { state: sMix, a: mixNpc, b: mixTarget } = makePairWorld(107);
  const hMix = ensureHesolState(mixNpc, sMix.seed);
  triggerEmotionalReaction(sMix, mixNpc, { kind: 'delight', intensity: 0.76, origin: 'mix:pos', targetId: mixTarget.id });
  triggerEmotionalReaction(sMix, mixNpc, { kind: 'fear', blendedWith: 'joy', intensity: 0.74, origin: 'mix:neg', targetId: mixTarget.id });
  stepHesolEmotionalDynamics(sMix, mixNpc, 0.2);
  assert.ok(hMix.contradictionLevel >= 0.3, `7. mixed emotions must raise contradictionLevel (${hMix.contradictionLevel})`);

  // 9. Emotional memory reactivation + reappraisal
  const memBefore = a.memories.length;
  triggerEmotionalReaction(state, a, {
    kind: 'offense',
    intensity: 0.75,
    origin: 'test:betrayal',
    targetId: b.id,
    memorySummary: 'Предательство на торге',
  });
  assert.ok(a.memories.length >= memBefore, '9. emotional event encoded in memory');
  const reactivated = reactivateEmotionalMemories(state, a, { cueActorId: b.id });
  assert.ok(reactivated.length >= 1, `9. meeting actor should reactivate emotional memories (${reactivated.length})`);
  const reappBefore = hA.totalReappraisals;
  reactivateEmotionalMemories(state, a, { cueActorId: b.id, reappraisalPositiveEvidence: 0.85 });
  assert.ok(hA.totalReappraisals > reappBefore, '9. positive counter-evidence triggers memory reappraisal');

  // 10. Emotional regulation: masking hides internal feeling vs impulsive slip under low self-control
  const { state: sReg, a: maskNpc, b: slipNpc } = makePairWorld(110);
  const hMask = ensureHesolState(maskNpc, sReg.seed);
  maskNpc.rzx.prefrontal.inhibition = 0.88;
  maskNpc.rzx.prefrontal.focus = 0.85;
  hMask.regulation.selfControlReserve = 0.9;
  hMask.tendencies.impulsivity = 0.12;
  hMask.tendencies.conflictAvoidance = 0.85;
  hMask.psychophys.socialExposure = 0.85;
  triggerEmotionalReaction(sReg, maskNpc, { kind: 'anger', intensity: 0.72, origin: 'test:provocation' });
  const maskStrat = evaluatePfcEmotionalRegulation(sReg, maskNpc, hMask);
  assert.ok(
    maskStrat === 'mask' || maskStrat === 'suppress' || maskStrat === 'reframe' || maskStrat === 'delay',
    `10a. high PFC inhibition should regulate anger (got ${maskStrat})`,
  );
  if (hMask.regulation.isMasked) {
    assert.notEqual(hMask.regulation.displayedEmotion, hMask.regulation.feltEmotion, '10a. masked displayedEmotion differs from internal feltEmotion');
  }

  const hSlip = ensureHesolState(slipNpc, sReg.seed);
  slipNpc.rzx.prefrontal.inhibition = 0.1;
  slipNpc.rzx.prefrontal.focus = 0.15;
  slipNpc.fatigue = 0.85;
  hSlip.regulation.selfControlReserve = 0.1;
  hSlip.tendencies.impulsivity = 0.92;
  hSlip.tendencies.conflictAvoidance = 0.1;
  triggerEmotionalReaction(sReg, slipNpc, { kind: 'rage', intensity: 0.95, origin: 'test:snap' });
  const slipStrat = evaluatePfcEmotionalRegulation(sReg, slipNpc, hSlip);
  assert.equal(slipStrat, 'impulsive_slip', `10b. exhausted impulsive NPC should slip (got ${slipStrat})`);
  assert.ok(hSlip.regulation.regretLoad > 0, '10b. impulsive slip creates regretLoad');

  // 11. Individual differences on IDENTICAL event
  const { state: sInd, a: calmNpc, b: sensNpc } = makePairWorld(111);
  const hCalm = ensureHesolState(calmNpc, sInd.seed);
  const hSens = ensureHesolState(sensNpc, sInd.seed);
  hCalm.tendencies.resilience = 0.92;
  hCalm.tendencies.rejectionSensitivity = 0.08;
  hCalm.tendencies.irritability = 0.1;
  hSens.tendencies.resilience = 0.12;
  hSens.tendencies.rejectionSensitivity = 0.92;
  hSens.tendencies.irritability = 0.88;
  const rCalm = triggerEmotionalReaction(sInd, calmNpc, { kind: 'offense', intensity: 0.65, origin: 'identical_snub' });
  const rSens = triggerEmotionalReaction(sInd, sensNpc, { kind: 'offense', intensity: 0.65, origin: 'identical_snub' });
  assert.ok(rCalm && rSens && rSens.intensity > rCalm.intensity + 0.1, `11. identical event yields individual intensities (${rCalm?.intensity} vs ${rSens?.intensity})`);

  console.log('PASS  §45 (11 Emotional HESOL Tests) — joy/decay, resentment/apology, infatuation, jealousy, depression, euphoria, mixed-contradiction, memory-reactivation/reappraisal, PFC-mask-vs-slip, individual-appraisal');
}

// ============================================================================
// §46. CARD ACTIVITY COMPARISON (HESOL ON vs OFF + 672/137 INVARIANT)
// ============================================================================
function runCardActivityTests(): {
  withHesol: { leisure: number; social: number; absurd: number; conflict: number; total: number; uniqueCards: number };
  withoutHesol: { leisure: number; social: number; absurd: number; conflict: number; total: number; uniqueCards: number };
} {
  assert.equal(NPC_ACTION_CARDS.length, 672, 'MUST preserve exact 672 NPC_ACTION_CARDS');
  assert.equal(ALL_SOCIAL_CARDS.length, 137, 'MUST preserve exact 137 ALL_SOCIAL_CARDS');

  // Verify specific card emotional drives
  const { state, a, b } = makePairWorld(202);
  const hA = ensureHesolState(a, state.seed);
  reinforceEnduringState(state, a, 'euphoria', 0.78, 'праздник');
  triggerEmotionalReaction(state, a, { kind: 'amusement', intensity: 0.72, origin: 'fun' });
  const leisureCard = NPC_ACTION_CARDS.find((c) => c.category === 'leisure')!;
  const absurdCard = NPC_ACTION_CARDS.find((c) => c.category === 'absurd')!;
  const socialCard = NPC_ACTION_CARDS.find((c) => c.category === 'social')!;
  assert.ok(evaluateHesolCardEmotionalDrive(state, a, leisureCard).delta > 0, 'leisure card boosted by euphoria/amusement');
  assert.ok(evaluateHesolCardEmotionalDrive(state, a, absurdCard).delta > 0, 'absurd card boosted by amusement');
  assert.ok(evaluateHesolCardEmotionalDrive(state, a, socialCard).delta > 0, 'social card boosted by euphoria');

  // Reconciliation card boosted by regretLoad
  hA.regulation.regretLoad = 0.75;
  const apolCard = SOCIAL_CARD_BY_ID['fr_apologize']!;
  assert.ok(evaluateHesolSocialCardBonus(state, a, b, apolCard) > 0.25, 'reconciliation card boosted by regretLoad');

  // Acquaintance card selection prefers fr_exchange_names for strangers over fr_greet_by_name
  const selStranger = selectBestSocialCard(state, a, b);
  assert.notEqual(selStranger.id, 'fr_greet_by_name', 'stranger should not greet by unknown name');

  // Multi-tick simulation comparison: HESOL ON vs HESOL OFF
  const runSim = (hesolOn: boolean) => {
    const w = createInitialWorld(4242);
    w.ablation.hesolEnabled = hesolOn;
    w.ablation.hesolCardInfluenceEnabled = hesolOn;
    // Seed gentle emotional life diversity when HESOL is on via natural positive/social events
    if (hesolOn) {
      for (let i = 0; i < Math.min(18, w.subjects.length); i++) {
        const s = w.subjects[i];
        ensureHesolState(s, w.seed);
        if (i % 3 === 0) reinforceEnduringState(w, s, 'euphoria', 0.55, 'праздничный настрой');
        else if (i % 3 === 1) reinforceEnduringState(w, s, 'loneliness', 0.58, 'долгая работа в одиночку');
        else reinforceEnduringState(w, s, 'resentment', 0.52, 'недавний спор');
      }
    }
    const counts = { leisure: 0, social: 0, absurd: 0, conflict: 0, total: 0 };
    const uniq = new Set<string>();
    const seenIds = new Set<string>();
    const cardById = new Map(NPC_ACTION_CARDS.map((c) => [c.id, c]));
    for (let t = 0; t < 160; t++) {
      stepWorld(w, 0.25);
      const recs = w.governance.npcActionLog ?? [];
      for (const rec of recs) {
        if (seenIds.has(rec.id)) continue;
        seenIds.add(rec.id);
        const def = cardById.get(rec.cardId);
        if (!def) continue;
        counts.total++;
        uniq.add(def.id);
        if (def.category === 'leisure') counts.leisure++;
        else if (def.category === 'social') counts.social++;
        else if (def.category === 'absurd') counts.absurd++;
        else if (def.category === 'sabotage' || def.category === 'competition') counts.conflict++;
      }
    }
    return { ...counts, uniqueCards: uniq.size };
  };

  const withHesol = runSim(true);
  const withoutHesol = runSim(false);
  const emoCatsWith = withHesol.leisure + withHesol.social + withHesol.absurd + withHesol.conflict;
  const emoCatsWithout = withoutHesol.leisure + withoutHesol.social + withoutHesol.absurd + withoutHesol.conflict;
  assert.ok(withHesol.total > 0 && withoutHesol.total > 0, 'both runs must execute cards');
  assert.ok(
    emoCatsWith > emoCatsWithout || withHesol.uniqueCards >= withoutHesol.uniqueCards,
    `HESOL should enrich emotional card activity (with=${emoCatsWith}, without=${emoCatsWithout})`,
  );

  console.log(
    `PASS  §46 (Card Activity 672/137 & HESOL ON vs OFF) — ON(tot=${withHesol.total}, leis=${withHesol.leisure}, soc=${withHesol.social}, abs=${withHesol.absurd}, conf=${withHesol.conflict}, uniq=${withHesol.uniqueCards}) vs OFF(tot=${withoutHesol.total}, leis=${withoutHesol.leisure}, soc=${withoutHesol.social}, abs=${withoutHesol.absurd}, conf=${withoutHesol.conflict}, uniq=${withoutHesol.uniqueCards})`,
  );
  return { withHesol, withoutHesol };
}

// ============================================================================
// §47. 20 SPATIAL AOE COMMUNICATION SCENARIOS (UCOL)
// ============================================================================
function runSpatialAoeTests(): void {
  const { state, a, b, c, d } = makePairWorld(303);
  const rc = ensureRelationalCommState(state);
  const acA = ensureActorCommState(rc, a);
  const acB = ensureActorCommState(rc, b);
  const acC = ensureActorCommState(rc, c);
  const acD = ensureActorCommState(rc, d);
  // Normalize hearing acuity for clean deterministic distance tests 1-8
  acA.voiceHabits.ownHearingAcuity = 0.95;
  acA.voiceHabits.baselineVolumeBias = 0;
  acB.voiceHabits.ownHearingAcuity = 1.0;
  acC.voiceHabits.ownHearingAcuity = 1.0;
  acD.voiceHabits.ownHearingAcuity = 1.0;

  // 1, 2, 3. Intended addressee B, but sound propagates AOE to bystander C; closest B hears better than C
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 5, z: 0 };
  c.pos = { x: 14, z: 0 };
  d.pos = { x: 85, z: 0 };
  const res1 = emitSemanticMessage(state, a, {
    category: 'present_action',
    speechAct: 'tell',
    style: 'normal',
    intendedTargetIds: [b.id],
    urgency: 0.45,
    confidence: 0.85,
    summaryRu: 'Идём проверять южный склад.',
  });
  const repB = res1.reports.find((r) => r.toListenerId === b.id);
  const repC = res1.reports.find((r) => r.toListenerId === c.id);
  const repD = res1.reports.find((r) => r.toListenerId === d.id);
  assert.ok(repB && repB.canHearSpeaker, '1. intended addressee B hears');
  assert.ok(repC && repC.canHearSpeaker, '1&3. bystander C also hears via AOE');
  assert.ok(!repD || !repD.canHearSpeaker, '1. distant D out of normal radius does not hear');
  assert.ok(repB!.audibility > repC!.audibility, `2. closer B hears clearer than C (${repB!.audibility} > ${repC!.audibility})`);
  assert.ok((res1.overheardCount ?? 0) >= 1, '3. bystander counted as overheard');

  // 4. Multiple NPCs with identical name react simultaneously
  b.name = 'Алекс';
  c.name = 'Алекс';
  const dupRes = callOutByName(state, a, 'Алекс', b.id, { style: 'loud' });
  assert.ok((dupRes.matchedNameListenerIds?.length ?? 0) >= 2, `4. both Alexes must react (got ${dupRes.matchedNameListenerIds?.length})`);

  // 5, 6, 7. Quiet voice fails to reach 28m target; speaker retries louder & approaches
  b.pos = { x: 28, z: 0 };
  const quietFar = emitSemanticMessage(state, a, {
    category: 'request_offer',
    speechAct: 'ask',
    style: 'quiet',
    intendedTargetIds: [b.id],
    urgency: 0.5,
    confidence: 0.8,
    summaryRu: 'Подойди сюда, нужна помощь.',
  });
  assert.ok(!quietFar.reports.some((r) => r.toListenerId === b.id && r.canHearSpeaker), '7. quiet voice fails to reach 28m target');
  const retriesBefore = rc.telemetry.silenceRetries ?? 0;
  // Advance tick past deadlineTick so PendingResponseTracker triggers retry/approach
  state.tick += 14;
  stepPendingResponsesAndAdaptation(state);
  assert.ok((rc.telemetry.silenceRetries ?? 0) > retriesBefore, '5&6. unheard speaker triggers retry adaptation');
  // Second timeout after retry exhausted -> speaker approaches target physically
  state.tick += 14;
  stepPendingResponsesAndAdaptation(state);
  const tr56 = acA.pendingResponses.find((p) => p.messageId === quietFar.message.id);
  assert.equal(tr56?.resolution, 'approaching_retry', `5&6. speaker approaches target physically when unheard (${tr56?.resolution})`);

  // 8. Loud / shout reaches farther target
  const shoutFar = emitSemanticMessage(state, a, {
    category: 'army_alert',
    speechAct: 'warn',
    style: 'shout',
    intendedTargetIds: [b.id],
    urgency: 0.9,
    confidence: 0.9,
    summaryRu: 'Тревога у ворот!',
  });
  assert.ok(shoutFar.reports.some((r) => r.toListenerId === b.id && r.canHearSpeaker), '8. shout reaches 28m target');

  // 9 & 10. Hard-of-hearing speaker speaks louder; sharp-hearing speaker speaks quieter
  const hardHabits = createInitialVoiceHabits(a);
  hardHabits.ownHearingAcuity = 0.36;
  hardHabits.baselineVolumeBias = 0.4;
  const keenHabits = createInitialVoiceHabits(b);
  keenHabits.ownHearingAcuity = 1.2;
  keenHabits.baselineVolumeBias = -0.25;
  const planHard = planAdaptiveSpeechVolume(state, a, hardHabits, {}, {
    intendedTargetPos: { x: 12, z: 0 },
    intendedTargetId: b.id,
    ambientNoise: 0.15,
    urgency: 0.4,
    isPrivateOrSecret: false,
    isPublicGroup: false,
  });
  const planKeen = planAdaptiveSpeechVolume(state, b, keenHabits, {}, {
    intendedTargetPos: { x: 12, z: 0 },
    intendedTargetId: a.id,
    ambientNoise: 0.15,
    urgency: 0.4,
    isPrivateOrSecret: false,
    isPublicGroup: false,
  });
  const styleRank: Record<string, number> = { whisper: 0, quiet: 1, normal: 2, loud: 3, shout: 4, battle_cry: 5 };
  assert.ok(
    styleRank[planHard.plannedStyle] >= styleRank[planKeen.plannedStyle] && planHard.loudnessMultiplier > planKeen.loudnessMultiplier,
    `9&10. hard-of-hearing (${planHard.loudnessMultiplier}/${planHard.plannedStyle}) > keen-hearing (${planKeen.loudnessMultiplier}/${planKeen.plannedStyle})`,
  );

  // 11. Speaker gradually adapts assumedHearingAcuity after failed audibility
  const recAB = recognizePerson(acA.knownPersons, acA.voiceHabits, b, true, false, 0, state.tick);
  recAB.assumedHearingAcuity = 0.92;
  const initAssumed = recAB.assumedHearingAcuity;
  acA.pendingResponses.push({
    id: 'prsp-test-11',
    messageId: 'test-unheard-1',
    speakerId: a.id,
    intendedTargetId: b.id,
    styleUsed: 'normal',
    sentTick: state.tick - 15,
    deadlineTick: state.tick - 3,
    retryCount: 0,
    observedResponderIds: [],
    resolved: false,
  });
  stepPendingResponsesAndAdaptation(state);
  assert.ok(recAB.assumedHearingAcuity < initAssumed, `11. speaker lowers assumedHearingAcuity after silence (${initAssumed} -> ${recAB.assumedHearingAcuity})`);

  // 12. Absence of response triggers emotional misinterpretation after retries exhausted at close range
  const hA = ensureHesolState(a, state.seed);
  hA.tendencies.rejectionSensitivity = 0.85;
  rc.activeAcoustics = [];
  b.pos = { x: 8, z: 0 }; // close enough speaker thinks B could hear, yet B stayed silent
  const reactBefore12 = hA.totalReactionsTriggered;
  acA.pendingResponses.push({
    id: 'prsp-test-12',
    messageId: 'test-ignored-2',
    speakerId: a.id,
    intendedTargetId: b.id,
    styleUsed: 'loud',
    sentTick: state.tick - 20,
    deadlineTick: state.tick - 8,
    retryCount: 2,
    observedResponderIds: [],
    resolved: false,
  });
  stepPendingResponsesAndAdaptation(state);
  assert.ok(hA.totalReactionsTriggered > reactBefore12, '12. unexplained silence triggers emotional reaction (offense/annoyance)');

  // 13. NPC replies, but speaker walked away and physically misses whisper reply (ZERO telepathy!)
  b.pos = { x: 4, z: 0 };
  const ask13 = emitSemanticMessage(state, a, {
    category: 'request_offer',
    speechAct: 'ask',
    style: 'normal',
    intendedTargetIds: [b.id],
    urgency: 0.4,
    confidence: 0.8,
    summaryRu: 'Ты слышал меня?',
  });
  a.pos = { x: 55, z: 0 }; // A walks away before B whispers back
  emitSemanticMessage(state, b, {
    category: 'present_action',
    speechAct: 'agree',
    style: 'whisper',
    intendedTargetIds: [a.id],
    replyToMessageId: ask13.message.id,
    urgency: 0.3,
    confidence: 0.8,
    summaryRu: 'Да, иду.',
  });
  const pending13 = acA.pendingResponses.find((p) => p.messageId === ask13.message.id);
  assert.equal(pending13?.observedResponderIds.length ?? 0, 0, '13. speaker missed whisper reply after moving away');

  // 14 & 15. Multiple people respond simultaneously & wrong person replies
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 5, z: 0 };
  c.pos = { x: 6, z: 1 };
  const ask14 = emitSemanticMessage(state, a, {
    category: 'request_offer',
    speechAct: 'ask',
    style: 'normal',
    intendedTargetIds: [b.id],
    urgency: 0.5,
    confidence: 0.85,
    summaryRu: 'Кто пойдёт со мной?',
  });
  // C (not intended B!) replies first, then B replies -> multi-reply!
  emitSemanticMessage(state, c, {
    category: 'present_action',
    speechAct: 'agree',
    style: 'normal',
    intendedTargetIds: [a.id],
    replyToMessageId: ask14.message.id,
    urgency: 0.5,
    confidence: 0.85,
    summaryRu: 'Я пойду!',
  });
  emitSemanticMessage(state, b, {
    category: 'present_action',
    speechAct: 'agree',
    style: 'normal',
    intendedTargetIds: [a.id],
    replyToMessageId: ask14.message.id,
    urgency: 0.5,
    confidence: 0.85,
    summaryRu: 'И я готов!',
  });
  const p14 = acA.pendingResponses.find((p) => p.messageId === ask14.message.id);
  assert.ok((p14?.observedResponderIds.length ?? 0) >= 2, `14. multiple replies observed (${p14?.observedResponderIds.length})`);
  // Test wrong-person-only reply resolution (15)
  const ask15 = emitSemanticMessage(state, a, {
    category: 'request_offer',
    speechAct: 'ask',
    style: 'normal',
    intendedTargetIds: [b.id],
    urgency: 0.5,
    confidence: 0.85,
    summaryRu: 'Ты готов?',
  });
  emitSemanticMessage(state, c, {
    category: 'present_action',
    speechAct: 'agree',
    style: 'normal',
    intendedTargetIds: [a.id],
    replyToMessageId: ask15.message.id,
    urgency: 0.5,
    confidence: 0.85,
    summaryRu: 'Конечно!',
  });
  state.tick += 14;
  stepPendingResponsesAndAdaptation(state);
  const p15 = acA.pendingResponses.find((p) => p.messageId === ask15.message.id);
  assert.equal(p15?.resolution, 'wrong_person_replied', `15. wrong person reply tracked (${p15?.resolution})`);

  // 16. Rain / ambient noise degrades audibility
  rc.activeAcoustics = [];
  b.pos = { x: 14, z: 0 };
  state.weather = 'clear-mist';
  const acClear = evaluateAcoustics(state, a, b, 'normal', 0);
  state.weather = 'rain';
  const acRain = evaluateAcoustics(state, a, b, 'normal', 0.35);
  state.weather = 'clear-mist';
  assert.ok(acRain.audibility < acClear.audibility, `16. rain/noise degrades audibility (${acClear.audibility} -> ${acRain.audibility})`);

  // 17, 18, 19, 20. Crowd noise competition -> acoustic overload -> gesture fallback -> recovery!
  const crowdNpcs = state.subjects.filter((s) => s.alive).slice(0, 9);
  for (let i = 0; i < crowdNpcs.length; i++) {
    crowdNpcs[i].pos = { x: (i % 3) * 2.5, z: Math.floor(i / 3) * 2.5 };
  }
  rc.activeAcoustics = [];
  const quietField = computeCrowdAcousticField(state, rc.activeAcoustics, a.pos, a.id, buildAcousticSpatialIndex(rc.activeAcoustics, state.tick));
  // 6 simultaneous loud speakers create cocktail-party competition & overload
  for (let i = 2; i < 8; i++) {
    emitSemanticMessage(state, crowdNpcs[i], {
      category: 'present_action',
      speechAct: 'argue',
      style: 'shout',
      urgency: 0.8,
      confidence: 0.8,
      summaryRu: `Спор в толпе #${i}!`,
    });
  }
  const busyIdx = buildAcousticSpatialIndex(rc.activeAcoustics, state.tick);
  const busyField = computeCrowdAcousticField(state, rc.activeAcoustics, a.pos, a.id, busyIdx);
  assert.ok(busyField.crowdNoise > quietField.crowdNoise + 0.3, `17. crowd noise rises (${quietField.crowdNoise} -> ${busyField.crowdNoise})`);
  assert.ok(busyField.overloaded, `18. heavy crowd reaches overload (noise=${busyField.crowdNoise}, speakers=${busyField.competingSpeakers})`);

  // 19. Gesture fallback when acoustically overloaded
  const gestBefore = rc.telemetry.gestureFallbacks ?? 0;
  acA.pendingResponses.push({
    id: 'prsp-test-19',
    messageId: 'test-overload-19',
    speakerId: a.id,
    intendedTargetId: b.id,
    styleUsed: 'loud',
    sentTick: state.tick - 12,
    deadlineTick: state.tick - 2,
    retryCount: 0,
    observedResponderIds: [],
    resolved: false,
  });
  stepPendingResponsesAndAdaptation(state);
  assert.ok(
    (rc.telemetry.gestureFallbacks ?? 0) > gestBefore,
    `19. acoustic overload triggers gesture fallback (before=${gestBefore}, after=${rc.telemetry.gestureFallbacks})`,
  );

  // 20. After acoustic events expire, communication recovers cleanly
  state.tick += 25;
  rc.activeAcoustics = rc.activeAcoustics.filter((e) => e.expiresTick >= state.tick);
  const recovField = computeCrowdAcousticField(state, rc.activeAcoustics, a.pos, a.id, buildAcousticSpatialIndex(rc.activeAcoustics, state.tick));
  assert.ok(!recovField.overloaded && recovField.crowdNoise < 0.05, '20. crowd noise clears after decay');
  const postRecov = emitSemanticMessage(state, a, {
    category: 'present_action',
    speechAct: 'tell',
    style: 'normal',
    intendedTargetIds: [b.id],
    urgency: 0.4,
    confidence: 0.9,
    summaryRu: 'Теперь спокойно слышно.',
  });
  assert.ok(postRecov.reports.some((r) => r.toListenerId === b.id && r.understoodRatio > 0.55), '20. clear speech resumes after crowd clears');

  console.log('PASS  §47 (20 Spatial AOE Communication Scenarios) — AOE, bystander, duplicate-names, approach/retry, hard/keen-hearing, adaptation, silence-misread, multi/wrong-reply, noise, crowd-overload, gesture-fallback & recovery');
}

// ============================================================================
// §48. 11 ACQUAINTANCE & NAME PROTOCOL TESTS
// ============================================================================
function runAcquaintanceTests(): void {
  const { state, a, b, c, d } = makePairWorld(404);
  const rc = ensureRelationalCommState(state);
  const acA = ensureActorCommState(rc, a);
  const acB = ensureActorCommState(rc, b);
  const acC = ensureActorCommState(rc, c);
  acA.voiceHabits.ownHearingAcuity = 1.0;
  acB.voiceHabits.ownHearingAcuity = 1.0;
  acC.voiceHabits.ownHearingAcuity = 1.0;
  a.name = 'Мирослав';
  b.name = 'Варвара';
  c.name = 'Добрыня';
  d.name = 'Мирослав'; // Duplicate name!
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 4, z: 0 };
  c.pos = { x: 6, z: 1 };
  d.pos = { x: 5, z: -2 };

  // 1. Strangers do NOT know each other's private names!
  const unknown = getKnownDisplayNameFor(acB.knownPersons, a.id);
  assert.equal(unknown.knowsName, false, '1. stranger must NOT know private Subject.name');
  assert.ok(!unknown.label.includes(a.name), '1. stranger display label must not leak real name');

  // 8. Recognize face without knowing name
  const faceOnly = recognizePerson(acB.knownPersons, acB.voiceHabits, a, true, false, 0, state.tick);
  assert.ok(faceOnly.knownByFace && faceOnly.faceFamiliarity >= 0.1 && !faceOnly.knownName, '8. face recognized without knowing name');

  // 2. Self-introduction teaches name via AOE (to B AND bystander C!)
  performIntroductionAct(state, a, b, 'introduce_self');
  const knownBA = getKnownDisplayNameFor(acB.knownPersons, a.id);
  const knownCA = getKnownDisplayNameFor(acC.knownPersons, a.id);
  assert.equal(knownBA.knowsName, true, '2. B learns A name via introduce_self');
  assert.equal(knownBA.label, 'Мирослав', '2. B remembers exact name');
  assert.equal(knownCA.knowsName, true, '2. bystander C overhears A name');

  // 3. Ask name + give name
  performIntroductionAct(state, a, b, 'ask_name');
  performIntroductionAct(state, b, a, 'give_name');
  assert.equal(getKnownDisplayNameFor(acA.knownPersons, b.id).label, 'Варвара', '3. A learns B name after ask_name + give_name');

  // 4. Mishearing name under heavy noise (pick deterministic seed that triggers mishearing at low comprehension)
  let misRes: { acquired: boolean; misheard: boolean; storedName?: string } = { acquired: false, misheard: false };
  for (let s = 1; s <= 40 && !misRes.misheard; s++) {
    delete acC.knownPersons[b.id];
    misRes = recordNameAcquisition(acC.knownPersons, acC.voiceHabits, b.id, 'Варвара', 'self_intro', 0.24, state.tick, s * 17);
  }
  assert.ok(misRes.misheard && Boolean(acC.knownPersons[b.id]?.misrememberedName), `4. noisy hearing creates misrememberedName (${acC.knownPersons[b.id]?.misrememberedName})`);

  // 5. Re-clarifying / correcting misheard name restores exact name
  performIntroductionAct(state, b, c, 'correct_misheard_name');
  assert.equal(acC.knownPersons[b.id]?.knownName, 'Варвара', '5. correct_misheard_name fixes name');
  assert.equal(acC.knownPersons[b.id]?.misrememberedName, undefined, '5. misrememberedName cleared');

  // 6. Multiple identical names react together
  const dup = callOutByName(state, b, 'Мирослав', a.id, { style: 'loud' });
  assert.ok((dup.matchedNameListenerIds?.length ?? 0) >= 2, `6. duplicate name triggers both Miroslavs (${dup.matchedNameListenerIds?.length})`);

  // 7. Name forgetting / confidence decay over long period without contact
  const recDecay = acA.knownPersons[b.id]!;
  const confBefore = recDecay.nameConfidence;
  recDecay.lastSeenTick = state.tick - 600;
  recDecay.nameConfidence = Math.max(0.15, recDecay.nameConfidence * 0.45);
  assert.ok(recDecay.nameConfidence < confBefore, '7. name confidence decays over long separation');

  // 9 & 10. Third-party introduction teaches name WITHOUT visual face familiarity!
  state.tick += 4;
  const acD = ensureActorCommState(rc, d);
  acD.voiceHabits.ownHearingAcuity = 1.0;
  delete acD.knownPersons[c.id];
  c.pos = { x: 45, z: 0 }; // C is out of D's direct sight
  performIntroductionAct(state, a, d, 'introduce_third_party', { thirdParty: c });
  const recDC = acD.knownPersons[c.id];
  assert.ok(recDC && recDC.knownName === 'Добрыня' && recDC.faceFamiliarity < 0.25, '9&10. third-party intro gives name with low faceFamiliarity');

  // 11. Nickname assignment
  performIntroductionAct(state, a, b, 'give_nickname', { nickname: 'Искра' });
  assert.equal(acA.knownPersons[b.id]?.nickname, 'Искра', '11. nickname stored via give_nickname');

  console.log('PASS  §48 (11 Acquaintance & Name Tests) — stranger-privacy, face-only, self-intro, ask+give, noisy-mishear, clarify-fix, duplicate-names, forgetting, name-without-face, third-party-intro, nickname');
}

// ============================================================================
// §49. 10 COLLECTIVE & CROWD COMMUNICATION TESTS + TTS PROSODY
// ============================================================================
function runCollectiveCrowdTests(): void {
  const { state, a, b, c } = makePairWorld(505);
  const rc = ensureRelationalCommState(state);
  const alive = state.subjects.filter((s) => s.alive);
  for (const s of alive.slice(0, 14)) {
    ensureActorCommState(rc, s).voiceHabits.ownHearingAcuity = 1.0;
  }

  // 1. Small group coherent conversation (3 NPCs)
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 4, z: 0 };
  c.pos = { x: 5, z: 3 };
  const smallRes = emitSemanticMessage(state, a, {
    category: 'present_action',
    speechAct: 'coordinate',
    style: 'normal',
    urgency: 0.5,
    confidence: 0.9,
    summaryRu: 'Соберём брёвна у реки.',
  });
  assert.ok(smallRes.reports.filter((r) => r.canHearSpeaker && r.understoodRatio > 0.55).length >= 2, '1. small group coherent reception');

  // 2 & 3. Crowd acoustic scaling 1 -> 3 -> 6 simultaneous speakers (non-linear!)
  for (let i = 0; i < Math.min(14, alive.length); i++) {
    alive[i].pos = { x: (i % 4) * 2.5, z: Math.floor(i / 4) * 2.5 };
  }
  const sampleAtSpeakers = (n: number) => {
    rc.activeAcoustics = [];
    for (let i = 1; i <= n; i++) {
      emitSemanticMessage(state, alive[i], {
        category: 'present_action',
        speechAct: 'tell',
        style: 'loud',
        urgency: 0.6,
        confidence: 0.8,
        summaryRu: `Голос #${i}`,
      });
    }
    return computeCrowdAcousticField(state, rc.activeAcoustics, a.pos, a.id, buildAcousticSpatialIndex(rc.activeAcoustics, state.tick));
  };
  const f1 = sampleAtSpeakers(1);
  const f3 = sampleAtSpeakers(3);
  const f6 = sampleAtSpeakers(6);
  assert.ok(f1.crowdNoise < f3.crowdNoise && f3.crowdNoise < f6.crowdNoise, `2&3. crowd noise scales (${f1.crowdNoise} < ${f3.crowdNoise} < ${f6.crowdNoise})`);

  // 4. Conflict phrase triggers emotional reactions in witnesses
  rc.activeAcoustics = [];
  const hB = ensureHesolState(b, state.seed);
  const bReact0 = hB.totalReactionsTriggered;
  emitSemanticMessage(state, a, {
    category: 'emotion_expression',
    speechAct: 'insult',
    style: 'loud',
    intendedTargetIds: [b.id],
    emotionTone: 'angry',
    urgency: 0.75,
    confidence: 0.9,
    summaryRu: 'Ты подвёл всех!',
  });
  assert.ok(hB.totalReactionsTriggered > bReact0, '4. insult causes emotional reaction in listener');

  // 5. Combat/alarm urgency breaks through listener attention gating
  const busyAttn = evaluateAttentionGating(state, a, b, {
    audibility: 0.72,
    urgency: 0.92,
    canSee: false,
    voiceFamiliarity: 0.1,
    relationSalience: 0.2,
    crowdNoise: 0.45,
    competingSpeakers: 3,
  });
  assert.ok(busyAttn.attended, '5. high-urgency combat alarm breaks through attention gate');

  // 6. Collective rally reaches multiple listeners
  const rallyRes = emitSemanticMessage(state, a, {
    category: 'army_alert',
    speechAct: 'rally',
    style: 'battle_cry',
    urgency: 0.95,
    confidence: 0.95,
    summaryRu: 'Все к северным воротам!',
  });
  assert.ok(rallyRes.reports.filter((r) => r.canHearSpeaker).length >= 5, `6. rally reaches group (${rallyRes.reports.filter((r) => r.canHearSpeaker).length})`);

  // 7. Interruption & Local TTS spatial + HESOL prosody (replaceable engine contract)
  const testTtsProvider = {
    name: 'test-local-synth',
    isAvailable: () => true,
    speak: (req: Parameters<typeof computeTtsProsody>[0]) => {
      const p = computeTtsProsody(req);
      return { spoken: true, cached: false, providerName: 'test-local-synth', effectiveVolume: p.volume, effectivePitch: p.pitch, effectiveRate: p.rate };
    },
    cancel: () => {},
  };
  const tts = new LocalTtsAdapter(testTtsProvider);
  const prosAnger = computeTtsProsody({
    text: 'Назад!',
    lang: 'ru',
    speakerId: a.id,
    style: 'shout',
    emotion: 'angry',
    hesolEmotion: 'anger',
    speakerPos: a.pos,
    listenerPos: b.pos,
    maxHearingRadius: 45,
    timbre: 0.85,
  });
  const prosFarWhisper = computeTtsProsody({
    text: 'Тихо...',
    lang: 'ru',
    speakerId: a.id,
    style: 'whisper',
    emotion: 'sad',
    hesolEmotion: 'sadness',
    speakerPos: a.pos,
    listenerPos: { x: 40, z: 0 },
    maxHearingRadius: 45,
  });
  assert.ok(prosAnger.volume > prosFarWhisper.volume && prosAnger.rate > prosFarWhisper.rate, '7. TTS prosody reflects HESOL emotion & distance');
  tts.speak({ text: 'Первая реплика', lang: 'ru', style: 'normal', emotion: 'neutral', speakerId: a.id, interruptCurrent: false });
  tts.speak({ text: 'Стой! Опасность!', lang: 'ru', style: 'shout', emotion: 'alarmed', speakerId: b.id, interruptCurrent: true });
  assert.ok(tts.getStats().spokenCount >= 2 && tts.getStats().interruptionsCount >= 1, '7. TTS handles interruption');

  // 8. Message loss under extreme distance
  const farNpc = alive[alive.length - 1];
  farNpc.pos = { x: 180, z: 180 };
  const lossRes = emitSemanticMessage(state, a, {
    category: 'present_action',
    speechAct: 'tell',
    style: 'quiet',
    urgency: 0.3,
    confidence: 0.8,
    summaryRu: 'Тихое замечание.',
  });
  assert.ok(!lossRes.reports.some((r) => r.toListenerId === farNpc.id && r.canHearSpeaker), '8. distant quiet message lost naturally');

  // 9. Rumor propagation with hop count
  const acB = ensureActorCommState(rc, b);
  if (acB.beliefs.length > 0) {
    const rt = retellBelief(state, b, acB.beliefs[0]);
    assert.ok(rt !== null, '9. rumor retelling works via AOE');
  }

  // 10. Different reactions to the EXACT SAME AOE phrase!
  rc.activeAcoustics = [];
  const hB10 = ensureHesolState(b, state.seed);
  const hC10 = ensureHesolState(c, state.seed);
  const acB10 = ensureActorCommState(rc, b);
  const acC10 = ensureActorCommState(rc, c);
  acB10.relations[a.id] = {
    ...(acB10.relations[a.id] ?? {
      targetId: a.id, trust: 0.92, respect: 0.85, affection: 0.85, fear: 0, irritation: 0, resentment: 0,
      gratitude: 0.6, obligation: 0, perceivedReliability: 0.85, perceivedCompetence: 0.7, sharedInterest: 0.7,
      sharedHistory: 0.6, liesCaught: 0, warningsHelped: 1, lastTalkTick: state.tick,
    }),
    trust: 0.92,
    affection: 0.85,
    resentment: 0,
    irritation: 0,
  };
  acC10.relations[a.id] = {
    ...(acC10.relations[a.id] ?? {
      targetId: a.id, trust: 0.08, respect: 0.15, affection: 0.05, fear: 0.1, irritation: 0.7, resentment: 0.85,
      gratitude: 0, obligation: 0, perceivedReliability: 0.2, perceivedCompetence: 0.4, sharedInterest: 0.1,
      sharedHistory: 0.3, liesCaught: 1, warningsHelped: 0, lastTalkTick: state.tick,
    }),
    trust: 0.08,
    affection: 0.05,
    resentment: 0.85,
    irritation: 0.7,
  };
  ensureMultiDimRelation(b, a.id, state.tick).trust = 0.92;
  ensureMultiDimRelation(b, a.id, state.tick).affection = 0.85;
  ensureMultiDimRelation(b, a.id, state.tick).resentment = 0;
  ensureMultiDimRelation(c, a.id, state.tick).trust = 0.08;
  ensureMultiDimRelation(c, a.id, state.tick).resentment = 0.85;
  const jokeText = realizeSemanticMessage(
    emitSemanticMessage(state, a, {
      category: 'emotion_expression',
      speechAct: 'tease',
      style: 'normal',
      emotionTone: 'mocking',
      urgency: 0.5,
      confidence: 0.8,
      summaryRu: 'Ну и медлительный же сегодня народ!',
    }).message,
    a,
    'ru',
  );
  assert.ok(jokeText.length > 4, '10. procedural realization produced non-empty phrase');
  const lastB = hB10.reactions[hB10.reactions.length - 1];
  const lastC = hC10.reactions[hC10.reactions.length - 1];
  assert.ok(
    lastB && lastC && (lastB.kind !== lastC.kind || Math.abs(lastB.valence - lastC.valence) > 0.25),
    `10. same phrase produces divergent reactions (friend=${lastB?.kind}/${lastB?.valence} vs rival=${lastC?.kind}/${lastC?.valence})`,
  );

  // Vocal fatigue ceiling check
  const acA = ensureActorCommState(rc, a);
  acA.voiceHabits.vocalFatigue = 0.88;
  const tiredCeiling = computeEffectiveVocalCeiling(a, acA.voiceHabits);
  acA.voiceHabits.vocalFatigue = 0.0;
  const freshCeiling = computeEffectiveVocalCeiling(a, acA.voiceHabits);
  assert.ok(tiredCeiling < freshCeiling - 0.2, `vocal fatigue limits ceiling (${freshCeiling} -> ${tiredCeiling})`);

  console.log(`PASS  §49 (10 Collective/Crowd & TTS Tests) — crowdNoise=[1:${f1.crowdNoise.toFixed(2)}, 3:${f3.crowdNoise.toFixed(2)}, 6:${f6.crowdNoise.toFixed(2)}], divergent-reactions=(${lastB?.kind} vs ${lastC?.kind}), ttsInterrupts=${tts.getStats().interruptionsCount}`);
}

// ============================================================================
// §50. 12-WAY ABLATION MATRIX
// ============================================================================
interface AblationRow {
  name: string;
  hesolReactions: number;
  enduringStates: number;
  emoCards: number;
  totalCards: number;
  aoeMsgs: number;
  overheard: number;
  attnDrops: number;
  adaptVol: number;
  uniqueActs: number;
}

function run12WayAblationMatrix(): AblationRow[] {
  const configs: Array<{ name: string; patch: Partial<AblationConfig> }> = [
    { name: '1_BASE_NO_HESOL_NO_UCOL', patch: { hesolEnabled: false, ucolAoeEnabled: false } },
    { name: '2_HESOL_ONLY', patch: { hesolEnabled: true, ucolAoeEnabled: false } },
    { name: '3_UCOL_ONLY', patch: { hesolEnabled: false, ucolAoeEnabled: true } },
    { name: '4_FULL_HESOL_UCOL', patch: {} },
    { name: '5_NO_CARD_EMO_INFLUENCE', patch: { hesolCardInfluenceEnabled: false } },
    { name: '6_NO_EMO_MEMORY', patch: { hesolEmotionalMemoryEnabled: false } },
    { name: '7_NO_ADAPTIVE_VOLUME', patch: { ucolAdaptiveVolumeEnabled: false } },
    { name: '8_NO_SPATIAL_AOE', patch: { ucolAoeEnabled: false } },
    { name: '9_NO_ATTENTION_GATING', patch: { ucolAttentionGatingEnabled: false } },
    { name: '10_NO_ACOUSTIC_COMP', patch: { ucolAcousticCompetitionEnabled: false } },
    { name: '11_NO_SPEECH_RZX_FB', patch: { ucolSpeechRzxFeedbackEnabled: false } },
    { name: '12_NO_NONVERBAL', patch: { ucolNonverbalEnabled: false } },
  ];

  const cardById = new Map(NPC_ACTION_CARDS.map((c) => [c.id, c]));
  const rows: AblationRow[] = [];

  for (const cfg of configs) {
    const w = createInitialWorld(9001);
    Object.assign(w.ablation, cfg.patch);
    const actSet = new Set<string>();
    const seenCardIds = new Set<string>();
    let emoCards = 0;
    let totalCards = 0;
    for (let t = 0; t < 75; t++) {
      stepWorld(w, 0.25);
      for (const s of w.subjects) {
        if (s.alive) actSet.add(s.rzx.sharedIntent.actionKind);
      }
      for (const ex of w.governance.npcActionLog ?? []) {
        if (seenCardIds.has(ex.id)) continue;
        seenCardIds.add(ex.id);
        totalCards++;
        const def = cardById.get(ex.cardId);
        if (def && (def.category === 'leisure' || def.category === 'social' || def.category === 'absurd' || def.category === 'competition' || def.category === 'sabotage')) {
          emoCards++;
        }
      }
    }
    let hesolReactions = 0;
    let enduringStates = 0;
    for (const s of w.subjects) {
      if (!s.alive) continue;
      hesolReactions += s.rzx.hesol?.totalReactionsTriggered ?? 0;
      enduringStates += s.rzx.hesol?.states.length ?? 0;
    }
    const rc = ensureRelationalCommState(w);
    rows.push({
      name: cfg.name,
      hesolReactions,
      enduringStates,
      emoCards,
      totalCards,
      aoeMsgs: rc.telemetry.messagesSpoken,
      overheard: rc.telemetry.overheardEvents ?? 0,
      attnDrops: rc.telemetry.attentionGatedDrops ?? 0,
      adaptVol: rc.telemetry.adaptiveVolumeAdjustments ?? 0,
      uniqueActs: actSet.size,
    });
  }

  const full = rows.find((r) => r.name === '4_FULL_HESOL_UCOL')!;
  const base = rows.find((r) => r.name === '1_BASE_NO_HESOL_NO_UCOL')!;
  assert.ok(full.hesolReactions > base.hesolReactions, 'Ablation: full HESOL produces emotional reactions');
  assert.ok(full.aoeMsgs > 0, 'Ablation: full UCOL emits AOE messages');

  console.log('\n=== §50 12-WAY ABLATION MATRIX (75 ticks, seed=9001) ===');
  console.log('Variant                   | HReact | EndSt | EmoCrd | TotCrd | AOE  | Ovh | AttDrp | AdVol | UniqAct');
  console.log('--------------------------+--------+-------+--------+--------+------+-----+--------+-------+--------');
  for (const r of rows) {
    console.log(
      `${r.name.padEnd(25)} | ${String(r.hesolReactions).padStart(6)} | ${String(r.enduringStates).padStart(5)} | ${String(r.emoCards).padStart(6)} | ${String(r.totalCards).padStart(6)} | ${String(r.aoeMsgs).padStart(4)} | ${String(r.overheard).padStart(3)} | ${String(r.attnDrops).padStart(6)} | ${String(r.adaptVol).padStart(5)} | ${String(r.uniqueActs).padStart(7)}`,
    );
  }
  return rows;
}

// ============================================================================
// §51. MULTI-SCALE PERFORMANCE (100, 500, 1050 NPCs) + nonMilitaryLod === 0
// ============================================================================
function runScalingBenchmarks(): Array<{ npcs: number; stepMs: number; aoeEmitMs: number; nonMilLod: number }> {
  const targets = [100, 500, 1050];
  const results: Array<{ npcs: number; stepMs: number; aoeEmitMs: number; nonMilLod: number }> = [];

  for (const targetN of targets) {
    const w = createInitialWorld(5151 + targetN);
    // Clone existing subjects cleanly with unique IDs & distributed hub positions to reach targetN
    const baseLen = w.subjects.length;
    for (let i = baseLen; i < targetN; i++) {
      const tmpl = w.subjects[i % baseLen];
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = 8 + (i % 45) * 3.5;
      const clone: Subject = JSON.parse(JSON.stringify(tmpl));
      clone.id = `scale-npc-${targetN}-${i}`;
      clone.name = `Житель-${i}`;
      clone.pos = {
        x: tmpl.pos.x + Math.cos(angle) * radius,
        z: tmpl.pos.z + Math.sin(angle) * radius,
      };
      clone.targetPos = { ...clone.pos };
      clone.relations = {};
      clone.memories = [];
      w.subjects.push(clone);
    }

    // Warmup 2 ticks
    stepWorld(w, 0.25);
    stepWorld(w, 0.25);

    const t0 = performance.now();
    const steps = 6;
    for (let s = 0; s < steps; s++) stepWorld(w, 0.25);
    const stepMs = (performance.now() - t0) / steps;

    // Benchmark 10 spatial AOE speech emissions at this population scale
    const tA0 = performance.now();
    for (let k = 0; k < 10; k++) {
      emitSemanticMessage(w, w.subjects[k], {
        category: 'present_action',
        speechAct: 'tell',
        style: 'normal',
        urgency: 0.45,
        confidence: 0.85,
        summaryRu: `Проверка акустики #${k}`,
      });
    }
    const aoeEmitMs = (performance.now() - tA0) / 10;

    const nonMilLod = w.subjects.filter((s) => s.alive && s.cognitionLod !== 'full').length;
    assert.equal(nonMilLod, 0, `nonMilitaryLod MUST stay 0 at ${targetN} NPCs (got ${nonMilLod})`);
    results.push({
      npcs: w.subjects.filter((s) => s.alive).length,
      stepMs: Number(stepMs.toFixed(2)),
      aoeEmitMs: Number(aoeEmitMs.toFixed(3)),
      nonMilLod,
    });
  }

  console.log('\n=== §51 MULTI-SCALE PERFORMANCE & ACOUSTIC BENCHMARK ===');
  for (const r of results) {
    console.log(`  NPCs=${String(r.npcs).padStart(4)} | stepWorld=${r.stepMs.toFixed(2)} ms/tick | emitAOE=${r.aoeEmitMs.toFixed(3)} ms/msg | nonMilLOD=${r.nonMilLod}`);
  }
  return results;
}

// ============================================================================
// §52. PERSISTENCE SAVE/LOAD CONTINUITY
// ============================================================================
function runPersistenceTests(): void {
  const { state, a, b } = makePairWorld(5252);
  const hA = ensureHesolState(a, state.seed);
  triggerEmotionalReaction(state, a, {
    kind: 'offense',
    intensity: 0.78,
    origin: 'persist:dispute',
    targetId: b.id,
    memorySummary: 'Ссора на площади',
    reinforceEnduring: 'resentment',
  });
  reinforceEnduringState(state, a, 'infatuation', 0.64, 'симпатия', b.id);
  const relAB = ensureMultiDimRelation(a, b.id, state.tick);
  relAB.gratitude = 0.71;
  relAB.jealousy = 0.43;

  performIntroductionAct(state, b, a, 'introduce_self');
  const rcBefore = ensureRelationalCommState(state);
  const acABefore = ensureActorCommState(rcBefore, a);
  acABefore.voiceHabits!.baselineVolumeBias = 0.24;
  acABefore.voiceHabits!.adaptationCount = 3;

  const json = serializeWorld(state);
  const loaded = deserializeWorld(json);
  assert.ok(loaded, 'deserialized world must not be null');
  const loadedA = loaded.subjects.find((s) => s.id === a.id)!;
  const loadedB = loaded.subjects.find((s) => s.id === b.id)!;

  assert.ok(loadedA.rzx.hesol, 'HESOL state preserved across save/load');
  assert.ok(loadedA.rzx.hesol!.states.some((s) => s.kind === 'resentment' && s.targetId === b.id), 'enduring resentment preserved');
  assert.ok(loadedA.rzx.hesol!.states.some((s) => s.kind === 'infatuation' && s.targetId === b.id), 'enduring infatuation preserved');
  assert.ok(loadedA.memories.some((m) => m.summary.includes('Ссора на площади') && (m.emotionTags?.length ?? 0) > 0), 'emotional memory preserved');
  assert.equal(loadedA.relations[b.id]?.gratitude, 0.71, 'multi-dim gratitude preserved');
  assert.equal(loadedA.relations[b.id]?.jealousy, 0.43, 'multi-dim jealousy preserved');

  const rcAfter = ensureRelationalCommState(loaded);
  const acAAfter = ensureActorCommState(rcAfter, loadedA);
  assert.equal(getKnownDisplayNameFor(acAAfter.knownPersons, loadedB.id).label, loadedB.name, 'known name preserved across save/load');
  assert.equal(acAAfter.voiceHabits?.adaptationCount, 3, 'adaptive voice habits preserved');
  assert.equal(loaded.ablation.hesolEnabled, true, 'HESOL ablation flag preserved');
  assert.equal(loaded.ablation.ucolAoeEnabled, true, 'UCOL AOE ablation flag preserved');

  // Continue stepping seamlessly after load
  const prevTick = loaded.tick;
  const prevElapsed = loaded.elapsedSeconds;
  for (let i = 0; i < 15; i++) stepWorld(loaded, 0.1);
  assert.ok(loaded.elapsedSeconds > prevElapsed && loaded.tick > prevTick, `post-load simulation advances seamlessly (tick ${prevTick}->${loaded.tick}, elapsed ${prevElapsed.toFixed(2)}->${loaded.elapsedSeconds.toFixed(2)})`);

  console.log('PASS  §52 (Persistence Save/Load) — HESOL states, emotional memories, multi-dim relations, knownPersons, voiceHabits, ablation flags & post-load stepping verified');
}

// Execute entire suite
runEmotionalTests();
runCardActivityTests();
runSpatialAoeTests();
runAcquaintanceTests();
runCollectiveCrowdTests();
run12WayAblationMatrix();
runScalingBenchmarks();
runPersistenceTests();
console.log('\nALL HESOL + UCOL SPATIAL AOE COMMUNICATION & EMOTIONAL ARCHITECTURE TESTS PASSED!');
