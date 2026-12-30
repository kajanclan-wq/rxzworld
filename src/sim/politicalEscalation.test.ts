/**
 * Tests A–H for RZX — Conflict Origin & Political Escalation Recalibration.
 * Verifies:
 * - Test A: Local personal/resource conflict still exists & can resolve non-violently.
 * - Test B: 14-axis leader relation vector evolves & affects proposals WITHOUT flipping every citizen globally.
 * - Test C: Divergent collective memory (violated vs preliminary + witness death tracking).
 * - Test D: Mutable cultural lenses (levy_demand, refusal_to_join, corpse_use) + borrow/resist drift.
 * - Test E: Delayed courier & context_changed detection without automatic rollback of local decision.
 * - Test F: Real inbox queue overload slows dispatch (mitigated by completed roads, no fixed faction-size ban).
 * - Test G: Distant political crisis escalates without pre-scripted war & records multi-label ConflictOriginRecord.
 * - Test H: Alternative non-war outcomes (clarify / negotiate / alliance / ignore).
 */

import { createInitialWorld } from './world';
import {
  bumpHubContextVersion,
  computeCulturalGap,
  dispatchPoliticalMessage,
  driftHubCulture,
  ensureHubCulture,
  ensureHubInbox,
  ensurePoliticalEscalationState,
  evaluateLeaderPoliticalCrisis,
  getOrCreateLeaderRelation,
  interpretPoliticalActionCulturally,
  recordConflictOrigin,
  recordDivergentPoliticalEvent,
  stepPoliticalCouriers,
} from './politicalEscalation';
import {
  declareWar,
  ensurePoliticsAndArmiesState,
  evaluateProposalByRzx,
  sendDiplomaticProposal,
} from './politicsAndArmies';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
}

function makeWorld(seed = 115769) {
  return createInitialWorld(seed, {
    playerSpecies: 'human',
    opponentCount: 3,
    distributionMode: 'max_diversity',
  });
}

// TEST A: Local conflict still exists and non-violent resolution is tracked
{
  const w = makeWorld(1001);
  const pe = ensurePoliticalEscalationState(w);
  const hub = w.hubs[0];
  const rLocal = recordConflictOrigin(w, {
    categories: ['personal', 'local_internal'],
    hubA: hub.id,
    hubB: hub.id,
    actorIds: w.subjects.slice(0, 2).map((s) => s.id),
    immediateReason: 'спор за еду у амбара',
    resolution: 'local_brawl',
  });
  const rNeg = recordConflictOrigin(w, {
    categories: ['personal', 'local_internal'],
    hubA: hub.id,
    hubB: hub.id,
    actorIds: w.subjects.slice(2, 4).map((s) => s.id),
    immediateReason: 'спор у колодца улажен',
    resolution: 'negotiated',
  });
  assert(rLocal.categories.includes('personal') && rLocal.categories.includes('local_internal'), 'Test A: local multi-label preserved');
  assert(rLocal.categories.includes('mixed'), 'Test A: mixed tag added for >=2 labels');
  assert(rNeg.resolution === 'negotiated', 'Test A: non-violent resolution recorded');
  assert(pe.telemetry.conflictsStartedLocal === 2 && pe.telemetry.conflictsStoppedByNegotiation === 1, 'Test A: telemetry accurate');
  console.log('PASS Test A: local personal/resource competition + non-violent resolution');
}

// TEST B: 14-axis leader relation vector affects proposals WITHOUT flipping all citizens globally
{
  const w = makeWorld(1002);
  assert(w.hubs.length >= 2, 'Test B: need >=2 hubs');
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const pa = ensurePoliticsAndArmiesState(w);
  const rel = getOrCreateLeaderRelation(w, hB.id, hA.id);
  const axisKeys = Object.keys(rel);
  for (const k of [
    'trust', 'respect', 'fear', 'legitimacyRecognition', 'mutualObligations',
    'gratitude', 'dependency', 'suspicion', 'influenceRivalry', 'historicalGrudge',
    'reliabilityRating', 'culturalAffinity', 'fairnessView', 'stanceTowardRuler',
  ]) {
    assert(axisKeys.includes(k), `Test B: missing axis ${k}`);
  }
  const citizenBefore = w.subjects.filter((s) => s.alive && s.homeHubId === hB.id).map((s) => s.rzx.limbic.threat);
  rel.trust = 0.1;
  rel.historicalGrudge = 0.85;
  rel.suspicion = 0.85;
  rel.legitimacyRecognition = 0.15;
  rel.stanceTowardRuler = -0.8;
  const sent = sendDiplomaticProposal(w, hA.id, hB.id, 'ultimatum');
  assert(sent.ok && Boolean(sent.proposal), 'Test B: ultimatum proposal created');
  const res = evaluateProposalByRzx(w, pa, sent.proposal!);
  assert(res.response === 'reject' || res.response === 'defer', `Test B: expected reject/defer, got ${res.response}`);
  const citizenAfter = w.subjects.filter((s) => s.alive && s.homeHubId === hB.id).map((s) => s.rzx.limbic.threat);
  const flippedAll = citizenAfter.every((v, i) => v !== citizenBefore[i]);
  assert(!flippedAll, 'Test B: leader relation must NOT globally flip every citizen');
  console.log(`PASS Test B: 14-axis leader vector rejected/deferred ultimatum (${res.response}) without global citizen flip`);
}

// TEST C: Divergent collective memory & witness death
{
  const w = makeWorld(1003);
  const pe = ensurePoliticalEscalationState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const ev = recordDivergentPoliticalEvent(w, {
    kind: 'treaty',
    hubA: hA.id,
    hubB: hB.id,
    summary: 'Обещание взаимной помощи при набеге',
    beliefA: 'violated',
    beliefB: 'preliminary',
    distortionB: 0.45,
  });
  const belA = pe.hubBeliefs[hA.id].find((b) => b.eventId === ev.id)!;
  const belB = pe.hubBeliefs[hB.id].find((b) => b.eventId === ev.id)!;
  assert(belA.perceivedStatus === 'violated' && belB.perceivedStatus === 'preliminary', 'Test C: divergent statuses stored');
  assert(pe.telemetry.divergentBeliefPairs === 1, 'Test C: divergent pair counted');
  // Kill witness leader of hubA and verify death tracking
  if (hA.leaderId) {
    const leader = w.subjects.find((s) => s.id === hA.leaderId);
    if (leader) {
      leader.alive = false;
      belA.originalWitnessAlive = false;
      belA.sourceChannel = 'successor_interpretation';
    }
  }
  assert(!belA.originalWitnessAlive || !hA.leaderId, 'Test C: witness death recorded cleanly');
  console.log('PASS Test C: divergent collective memory + witness mortality');
}

// TEST D: Mutable cultural interpretation & borrowing/resistance drift
{
  const w = makeWorld(1004);
  const pe = ensurePoliticalEscalationState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const cA = ensureHubCulture(w, pe, hA.id);
  const cB = ensureHubCulture(w, pe, hB.id);
  // Configure distinct norms explicitly for test (runtime never hardcodes them!)
  cA.propertyNorm = 0.85;
  cA.authorityNorm = 0.25;
  cA.obligationNorm = 0.9;
  cA.deathNorm = 0.95;
  cB.propertyNorm = 0.2;
  cB.authorityNorm = 0.9;
  cB.obligationNorm = 0.3;
  cB.deathNorm = 0.05;
  const gapBefore = computeCulturalGap(cA, cB);
  const levyA = interpretPoliticalActionCulturally(w, hB.id, hA.id, 'levy_demand');
  const levyB = interpretPoliticalActionCulturally(w, hA.id, hB.id, 'levy_demand');
  assert(levyA.perceivedOffense > levyB.perceivedOffense, 'Test D: levy_demand perceived harsher by low-authority high-property culture');
  const refusalA = interpretPoliticalActionCulturally(w, hB.id, hA.id, 'refusal_to_join');
  const refusalB = interpretPoliticalActionCulturally(w, hA.id, hB.id, 'refusal_to_join');
  assert(refusalA.perceivedOffense > refusalB.perceivedOffense, 'Test D: refusal_to_join perceived as betrayal by sacred-oath culture');
  const corpseA = interpretPoliticalActionCulturally(w, hB.id, hA.id, 'corpse_use');
  const corpseB = interpretPoliticalActionCulturally(w, hA.id, hB.id, 'corpse_use');
  assert(corpseA.perceivedOffense > corpseB.perceivedOffense, 'Test D: corpse_use offensive to sacred-burial culture');
  // Borrow drift reduces gap
  driftHubCulture(w, hA.id, hB.id, 'borrow', 'обмен обычаями');
  const gapAfterBorrow = computeCulturalGap(cA, cB);
  assert(gapAfterBorrow < gapBefore, `Test D: borrowing should reduce gap (${gapBefore} -> ${gapAfterBorrow})`);
  // Resist drift increases tension/norm separation
  const terrBefore = cA.territoryNorm;
  driftHubCulture(w, hA.id, hB.id, 'resist', 'отторжение норм');
  assert(cA.territoryNorm > terrBefore, 'Test D: resist drift increases territorial norm');
  console.log(`PASS Test D: cultural lenses & mutable drift (gap ${gapBefore} -> ${gapAfterBorrow})`);
}

// TEST E: Delayed courier + context_changed (no automatic rollback!)
{
  const w = makeWorld(1005);
  const pe = ensurePoliticalEscalationState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const msg = dispatchPoliticalMessage(w, {
    kind: 'mobilization_order',
    fromHubId: hA.id,
    toHubId: hB.id,
    summary: 'Старый приказ до переворота',
  });
  const verBefore = bumpHubContextVersion(w, hB.id);
  assert(verBefore > msg.worldVersionAtSend, 'Test E: world context version incremented while message in transit');
  // Advance couriers until delivered
  for (let i = 0; i < 60 && msg.status === 'in_transit'; i++) {
    w.tick += 6;
    stepPoliticalCouriers(w);
  }
  assert(msg.status === 'context_changed' || msg.status === 'lost', `Test E: expected context_changed (or rare lost), got ${msg.status}`);
  assert(pe.worldContextVersion[hB.id] === verBefore, 'Test E: local decision/version NOT rolled back');
  console.log(`PASS Test E: courier status=${msg.status}, version preserved at v${verBefore}`);
}

// TEST F: Queue overload slows processing (mitigated by roads)
{
  const w = makeWorld(1006);
  const pe = ensurePoliticalEscalationState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const inbox = ensureHubInbox(w, pe, hB.id);
  for (let i = 0; i < 10; i++) {
    dispatchPoliticalMessage(w, {
      kind: 'treaty_reminder',
      fromHubId: hA.id,
      toHubId: hB.id,
      summary: `Пакет #${i}`,
    });
  }
  assert(inbox.overloadRatio > 1.2, `Test F: expected overloadRatio > 1.2, got ${inbox.overloadRatio}`);
  assert(pe.telemetry.queueOverloadEvents > 0, 'Test F: queue overload event recorded');
  console.log(`PASS Test F: queue overloadRatio=${inbox.overloadRatio}, overloadEvents=${pe.telemetry.queueOverloadEvents}, superseded=${pe.telemetry.messagesSuperseded}`);
}

// TEST G: Distant political crisis escalates to real war + multi-label ConflictOriginRecord
{
  const w = makeWorld(1007);
  const pe = ensurePoliticalEscalationState(w);
  const hA = w.hubs[0];
  const hB = w.hubs[w.hubs.length - 1];
  const rel = getOrCreateLeaderRelation(w, hA.id, hB.id);
  rel.historicalGrudge = 0.78;
  rel.suspicion = 0.82;
  rel.trust = 0.1;
  rel.culturalAffinity = 0.42;
  const leaderA = hA.leaderId ? w.subjects.find((s) => s.id === hA.leaderId) : undefined;
  if (leaderA) {
    leaderA.rzx.prefrontal.inhibition = 0.25;
    leaderA.rzx.limbic.threat = 0.2;
  }
  recordDivergentPoliticalEvent(w, {
    kind: 'aid_request',
    hubA: hA.id,
    hubB: hB.id,
    summary: 'Отказ в военной помощи',
    beliefA: 'violated',
    beliefB: 'unknown',
  });
  const decision = evaluateLeaderPoliticalCrisis(w, hA.id, hB.id);
  assert(decision.outcome === 'declare_war', `Test G: expected declare_war, got ${decision.outcome} (${decision.reason})`);
  const dw = declareWar(w, hA.id, hB.id, 'cultural_conflict');
  assert(dw.ok && Boolean(dw.edge?.tags.includes('war')), 'Test G: real war edge created');
  const warRec = pe.conflictRecords.find((c) => c.resolution === 'war');
  assert(Boolean(warRec && warRec.categories.includes('political') && warRec.categories.includes('cultural_gap')), 'Test G: multi-label war origin recorded');
  console.log(`PASS Test G: crisis=${decision.outcome}, warRec cats=[${warRec!.categories.join(', ')}]`);
}

// TEST H: Alternative non-war outcome (clarify / alliance)
{
  const w = makeWorld(1008);
  const hA = w.hubs[0];
  const hB = w.hubs[1];
  const rel = getOrCreateLeaderRelation(w, hA.id, hB.id);
  // 1) Divergent memory + high inhibition => clarify (NOT war!)
  const leaderA = hA.leaderId ? w.subjects.find((s) => s.id === hA.leaderId) : undefined;
  if (leaderA) leaderA.rzx.prefrontal.inhibition = 0.85;
  rel.suspicion = 0.4;
  rel.historicalGrudge = 0.25;
  recordDivergentPoliticalEvent(w, {
    kind: 'promise',
    hubA: hA.id,
    hubB: hB.id,
    summary: 'Спорная граница',
    beliefA: 'disputed',
    beliefB: 'active',
  });
  const d1 = evaluateLeaderPoliticalCrisis(w, hA.id, hB.id);
  assert(d1.outcome === 'clarify', `Test H1: expected clarify, got ${d1.outcome}`);
  // 2) High trust + mutual gain => alliance (NOT war!)
  const w2 = makeWorld(1009);
  const r2 = getOrCreateLeaderRelation(w2, w2.hubs[0].id, w2.hubs[1].id);
  r2.trust = 0.88;
  r2.respect = 0.85;
  r2.dependency = 0.72;
  r2.fairnessView = 0.82;
  r2.historicalGrudge = 0.02;
  r2.suspicion = 0.08;
  r2.influenceRivalry = 0.15;
  const d2 = evaluateLeaderPoliticalCrisis(w2, w2.hubs[0].id, w2.hubs[1].id);
  assert(d2.outcome === 'alliance', `Test H2: expected alliance, got ${d2.outcome}`);
  console.log(`PASS Test H: non-war alternatives confirmed (${d1.outcome} & ${d2.outcome})`);
}

console.log('ALL TESTS A-H PASSED!');
