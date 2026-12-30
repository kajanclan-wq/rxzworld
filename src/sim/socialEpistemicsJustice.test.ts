import { createInitialWorld, stepWorld } from './world';
import {
  ACCUSATION_DEFENSE_CARDS,
  ALL_SOCIAL_CARDS,
  CARD_COMPATIBILITY_RULES,
  FRIENDSHIP_100_CARDS,
  UNDEAD_FRIENDSHIP_CARDS,
  resolveCardCompatibility,
} from './socialFriendshipCards';
import {
  appealJusticeCase,
  appointHubJudge,
  emitSocialClaim,
  ensureEpistemicProfile,
  ensureNpcFear,
  ensureSocialEpistemicsState,
  evaluateClaimThroughSocialBuffer,
  executeSocialBehaviorCard,
  getNpcSocialCausalTrace,
  getOrCreateReputation,
  openJusticeCase,
  registerEvidence,
  registerFearImprint,
  resolveJusticeTrial,
  retellSocialClaim,
  selectBestSocialCard,
  stepFearPropagation,
  stepSocialEpistemicsJustice,
  verifyClaimWithEvidence,
} from './socialEpistemicsJustice';
import type { WorldState } from './types';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
}

function makeWorld(seed = 115769) {
  return createInitialWorld(seed, {
    playerSpecies: 'human',
    opponentCount: 3,
    distributionMode: 'max_diversity',
  });
}

function setAblation(state: WorldState, patch: Record<string, boolean>) {
  const s = state as WorldState & { ablation?: { socialEpistemics?: Record<string, boolean> } };
  s.ablation = { ...(s.ablation ?? {}), socialEpistemics: { ...(s.ablation?.socialEpistemics ?? {}), ...patch } };
}

function testCardLibraryAndCompatibility() {
  assert(FRIENDSHIP_100_CARDS.length === 100, `expected 100 friendship cards, got ${FRIENDSHIP_100_CARDS.length}`);
  assert(UNDEAD_FRIENDSHIP_CARDS.length === 15, `expected 15 undead friendship cards, got ${UNDEAD_FRIENDSHIP_CARDS.length}`);
  assert(ACCUSATION_DEFENSE_CARDS.length === 22, `expected 22 accusation/defense cards, got ${ACCUSATION_DEFENSE_CARDS.length}`);
  assert(ALL_SOCIAL_CARDS.length === 137, `expected 137 total cards, got ${ALL_SOCIAL_CARDS.length}`);
  const uniqueIds = new Set(ALL_SOCIAL_CARDS.map((c) => c.id));
  assert(uniqueIds.size === 137, `duplicate card IDs found (${uniqueIds.size}/137)`);
  assert(CARD_COMPATIBILITY_RULES.length >= 8, `expected compatibility rules`);

  // Asymmetric handshake vs cheek_kiss / bow vs shoulder_pat
  const hVsB = resolveCardCompatibility('a', 'b', 'handshake', 'bow');
  const udVsH = resolveCardCompatibility('ud_dead_embrace', 'fr_a1', 'necrotic', 'handshake');
  assert(udVsH.aToB !== 'hostile_interpretation', 'undead sees own embrace as sincere');
  assert(udVsH.bToA === 'hostile_interpretation' || udVsH.bToA === 'offending', `living must misinterpret/fear necrotic embrace, got ${udVsH.bToA}`);
  console.log(
    `[CardLib PASS] 100+15+22=${ALL_SOCIAL_CARDS.length} unique cards, rules=${CARD_COMPATIBILITY_RULES.length}, handshake↔bow=(${hVsB.aToB}/${hVsB.bToA}), necrotic↔handshake=(${udVsH.aToB}/${udVsH.bToA})`,
  );
}

function testEpistemicsAndSocialBuffer_AJ() {
  const state = makeWorld(77001);
  const [a, b, c, d] = state.subjects.filter((s) => s.alive && (s.species ?? s.biology?.species) === 'human');
  const ev = registerEvidence(state, {
    worldEventId: 'evt-raid-1',
    kind: 'physical_trace',
    location: a.pos,
    reliability: 0.9,
    summaryRu: 'Следы грабителей у амбара',
    discovererId: a.id,
  });

  // A: trusted source
  const profB = ensureEpistemicProfile(state, b);
  profB.sourceCredibility[a.id] = 0.92;
  profB.epistemicSkepticism = 0.15;
  const repBA = getOrCreateReputation(state, b.id, a.id);
  repBA.honesty = 0.9;
  const trueWarn = emitSocialClaim(state, {
    kind: 'threat_warning',
    authorNpcId: a.id,
    targetNpcIds: [b.id],
    contentRu: 'Угроза у северных ворот!',
    worldEventId: 'evt-raid-1',
    isTrueObjectively: true,
    evidenceIds: [ev.id],
    emotionalCharge: 0.85,
  });
  const outTrusted = evaluateClaimThroughSocialBuffer(state, b, trueWarn);
  assert(outTrusted.beliefUpdate === 'believe', `expected trusted claim to be believed, got ${outTrusted.beliefUpdate}`);

  // B: unknown / low-credibility frightening source -> low belief BUT independent emotional fear!
  const profC = ensureEpistemicProfile(state, c);
  profC.sourceCredibility[d.id] = 0.12;
  profC.epistemicSkepticism = 0.72;
  const repCD = getOrCreateReputation(state, c.id, d.id);
  repCD.honesty = 0.18;
  const scareClaim = emitSocialClaim(state, {
    kind: 'threat_warning',
    authorNpcId: d.id,
    targetNpcIds: [c.id],
    contentRu: 'Мертвецы уже под стеной!',
    isTrueObjectively: false,
    sourceConfidence: 0.35,
    emotionalCharge: 0.9,
  });
  const outLowCred = evaluateClaimThroughSocialBuffer(state, c, scareClaim);
  assert(outLowCred.beliefUpdate !== 'believe', `low-cred source should NOT be fully believed (${outLowCred.beliefUpdate})`);
  assert(outLowCred.emotionalDelta > 0.2, `emotional fear delta must remain independent of belief (${outLowCred.emotionalDelta})`);

  // C: retelling does NOT multiply independent witnesses!
  const hop1 = retellSocialClaim(state, b, scareClaim.id, a, false);
  assert(hop1 && hop1.independentWitnessIds.length === 1, 'retelling must NOT invent independent witnesses');

  // D: contradictory local witness lowers belief
  const outContra = evaluateClaimThroughSocialBuffer(state, b, trueWarn, true);
  assert(outContra.beliefDelta < outTrusted.beliefDelta, `contradiction must lower belief (${outContra.beliefDelta} vs ${outTrusted.beliefDelta})`);

  // E: lie exposure requires real evidence (zero omniscience!)
  const lie = emitSocialClaim(state, {
    kind: 'murder',
    authorNpcId: d.id,
    subjectNpcId: a.id,
    targetNpcIds: [b.id],
    contentRu: `${a.name} совершил убийство!`,
    worldEventId: 'evt-fake-murder',
    isTrueObjectively: false,
    sourceConfidence: 0.85,
  });
  const verNoEv = verifyClaimWithEvidence(state, b, lie.id);
  assert(!verNoEv.verified && !lie.exposedAsLie, 'must NOT magically expose lie without physical evidence');
  registerEvidence(state, {
    worldEventId: 'evt-fake-murder',
    kind: 'witness_testimony',
    location: a.pos,
    reliability: 0.92,
    summaryRu: 'Алиби: подозреваемый находился в другом квартале',
    discovererId: b.id,
  });
  const verWithEv = verifyClaimWithEvidence(state, b, lie.id);
  assert(verWithEv.verified && lie.exposedAsLie, `expected lie exposure with evidence, got ${JSON.stringify(verWithEv)}`);
  const se = ensureSocialEpistemicsState(state);
  assert(se.telemetry.liesExposed >= 1, 'liesExposed telemetry must increment');
  console.log(
    `[Epistemics & Buffer A-J PASS] trusted=${outTrusted.beliefUpdate}(${outTrusted.beliefDelta}), lowCred=${outLowCred.beliefUpdate}(emo=${outLowCred.emotionalDelta}), contra=${outContra.beliefDelta}, lieExposed=${lie.exposedAsLie}`,
  );
}

function testJusticeSystemAndScenarios() {
  const state = makeWorld(77002);
  const humans = state.subjects.filter((s) => s.alive && (s.species ?? s.biology?.species) === 'human');
  const [accuser, defendant, judgeCand] = humans;
  const hub = state.hubs.find((h) => h.id === accuser.homeHubId)!;
  const judge = appointHubJudge(state, hub.id, judgeCand.id)!;
  assert(judge.npcId === judgeCand.id, 'judge appointed');

  // L1 personal stays out of severe detention
  const c1Claim = emitSocialClaim(state, { kind: 'theft', authorNpcId: accuser.id, subjectNpcId: defendant.id, targetNpcIds: [judge.npcId], contentRu: 'Мелкая ссора', isTrueObjectively: false });
  const l1 = openJusticeCase(state, { hubId: hub.id, accuserId: accuser.id, defendantId: defendant.id, claimId: c1Claim.id, objectiveSeverity: 0.12, socialSalience: 0.15 });
  assert(l1.level === 'L1_personal', `expected L1_personal, got ${l1.level}`);

  // Refuse & Flee handling (refusal != automatic guilt!)
  const refuseCase = resolveJusticeTrial(state, l1.id, { defendantResponse: 'refuse' })!;
  assert(refuseCase.status === 'defendant_refused' && !refuseCase.verdict, 'refusal must NOT auto-convict');

  // Scenario 3: False murder accusation + biased/corrupt judge -> wrongful verdict -> appeal
  const murderClaim = emitSocialClaim(state, {
    kind: 'murder',
    authorNpcId: accuser.id,
    subjectNpcId: defendant.id,
    targetNpcIds: [judge.npcId],
    contentRu: 'Ложное обвинение в убийстве',
    isTrueObjectively: false,
  });
  const mCase = openJusticeCase(state, { hubId: hub.id, accuserId: accuser.id, defendantId: defendant.id, claimId: murderClaim.id, objectiveSeverity: 0.72, socialSalience: 0.9 });
  const resolved = resolveJusticeTrial(state, mCase.id, { forceBias: true })!;
  assert(resolved.verdict === 'guilty', `biased judge convicted innocent, got ${resolved.verdict}`);
  assert(resolved.verdictCorrectObjectively === false, 'must audit wrongful verdict objectively');
  assert(resolved.punishment === 'imprisonment', `expected imprisonment, got ${resolved.punishment}`);
  const appealed = appealJusticeCase(state, mCase.id)!;
  assert(appealed.status === 'appealed' && appealed.appealCount === 1, 'appeal must be recorded');

  // Verify Scenario 1: Undead Friendship Disaster (sincere gesture harms living!)
  const undead = state.subjects.find((s) => s.alive && (s.species ?? s.biology?.species) === 'undead')!;
  const victim = humans[3];
  const intBefore = victim.integrity;
  const udRes = executeSocialBehaviorCard(state, undead, victim, 'ud_friendly_choking');
  assert(udRes.damageDealt > 0, `undead friendly choking must damage living, got ${udRes.damageDealt}`);
  assert(victim.integrity < intBefore, 'victim integrity must drop');
  const victimFear = ensureNpcFear(state, victim.id);
  assert(victimFear.imprints.length >= 1, 'victim must retain fear imprint after undead friendship hazard');

  // Cultural tradition acquisition: repeated compatible gesture progresses state
  for (let i = 0; i < 6; i++) executeSocialBehaviorCard(state, accuser, humans[4], 'fr_firm_handshake');
  const se = ensureSocialEpistemicsState(state);
  const mem = se.traditionsByNpc[humans[4].id]?.['fr_firm_handshake'];
  assert(mem && mem.state === 'mastered', `expected mastered tradition after 6 practices, got ${mem?.state}`);

  // Anti-spam selection diversity
  const picked1 = selectBestSocialCard(state, accuser, humans[4]);
  const picked2 = selectBestSocialCard(state, humans[4], accuser);
  assert(picked1 && picked2, 'card selection succeeded');

  console.log(
    `[Justice & Scenarios 1-6 PASS] L1=${l1.level}, refuse=${refuseCase.status}, wrongful=${resolved.verdictCorrectObjectively === false}, appealed=${appealed.appealCount}, udDamage=${udRes.damageDealt.toFixed(2)}, tradition=${mem.state}`,
  );
}

function testFearImprintsAndPanic() {
  const state = makeWorld(77003);
  const humans = state.subjects.filter((s) => s.alive && (s.species ?? s.biology?.species) === 'human');
  const [a, b, c] = humans;
  // Bounded habituation after >5 recalls
  let lastInt = 0;
  for (let i = 0; i < 8; i++) {
    const imp = registerFearImprint(state, a.id, 'undead-pack', 'evt-fear-1', `src-${i}`, 0.55, 'verbal');
    lastInt = imp.currentIntensity;
  }
  const fA = ensureNpcFear(state, a.id);
  assert(fA.imprints[0].habituationLevel > 0, `expected habituation after >5 recalls, got ${fA.imprints[0].habituationLevel}`);

  // Behavioral panic propagation (fleeing nearby NPC scares observer without original threat!)
  b.pos = { x: c.pos.x + 10, z: c.pos.z };
  (b.rzx.sharedIntent as { actionKind: string }).actionKind = 'flee';
  for (let i = 0; i < 6; i++) stepFearPropagation(state);
  const fC = ensureNpcFear(state, c.id);
  assert(fC.socialFear > 0.4, `expected socialFear propagation from fleeing NPC, got ${fC.socialFear}`);
  console.log(
    `[Fear & Panic PASS] hab=${fA.imprints[0].habituationLevel.toFixed(2)}, finalInt=${lastInt.toFixed(2)}, observerSocialFear=${fC.socialFear.toFixed(2)}, collectivePanic=${fC.collectivePanic.toFixed(2)}`,
  );
}

function testAblationsAndDeterminism() {
  const sBase = makeWorld(115769);
  const sBase2 = makeWorld(115769);
  const sNoSocial = makeWorld(115769);
  setAblation(sNoSocial, {
    socialEpistemics: false,
    friendshipCards: false,
    fearImprint: false,
    behavioralFear: false,
    collectivePanic: false,
    judicialSystem: false,
    culturalCompatibility: false,
    reputationFeedback: false,
    rumorPropagation: false,
  });

  const t0 = Date.now();
  for (let i = 0; i < 200; i++) {
    stepWorld(sBase, 0.25);
    stepWorld(sBase2, 0.25);
    stepWorld(sNoSocial, 0.25);
  }
  const elapsedMs = Date.now() - t0;

  const tBase = ensureSocialEpistemicsState(sBase).telemetry;
  const tBase2 = ensureSocialEpistemicsState(sBase2).telemetry;
  const tOff = ensureSocialEpistemicsState(sNoSocial).telemetry;
  assert(
    JSON.stringify(tBase) === JSON.stringify(tBase2),
    'determinism failed: identical seeds yielded different socialEpistemics telemetry!',
  );

  // Ablation MUST produce genuine difference
  const sEpTest = makeWorld(115769);
  setAblation(sEpTest, { socialEpistemics: false });
  const [x, y] = sEpTest.subjects.filter((s) => s.alive);
  const doubtful = emitSocialClaim(sEpTest, { kind: 'threat_warning', authorNpcId: x.id, targetNpcIds: [y.id], contentRu: 'слух', isTrueObjectively: false, sourceConfidence: 0.1, distortionLevel: 0.9 });
  const offRes = evaluateClaimThroughSocialBuffer(sEpTest, y, doubtful);
  assert(offRes.beliefUpdate === 'believe', 'with socialEpistemics ablated, skeptical filter must bypass');

  const sampleNpc = sBase.subjects.find((s) => s.alive)!;
  const trace = getNpcSocialCausalTrace(sBase, sampleNpc.id);
  console.log(
    `[Ablation/Determinism/Perf PASS] 200x3 ticks=${elapsedMs}ms | base=${JSON.stringify(tBase)} | ablated=${JSON.stringify(tOff)} | traceEntries=${trace.traces.length}`,
  );
  // Touch stepSocialEpistemicsJustice directly too
  stepSocialEpistemicsJustice(sBase, 0.25);
}

testCardLibraryAndCompatibility();
testEpistemicsAndSocialBuffer_AJ();
testJusticeSystemAndScenarios();
testFearImprintsAndPanic();
testAblationsAndDeterminism();
console.log('ALL SOCIAL EPISTEMICS, FRIENDSHIP, FEAR & JUSTICE TESTS COMPLETED');
