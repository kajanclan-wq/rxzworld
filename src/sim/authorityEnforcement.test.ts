import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import {
  computeSettlementAuthoritySnapshot,
  delegateAuthority,
  evaluatePowerSeekingDrive,
  hasAuthorityForAction,
  propagateGuardEventToObservers,
  revokeAuthority,
  stepGuardInstitution,
} from './governance';
import { ensureSubjectiveModel, evaluateLeaderPoliticalOptions } from './predictiveCognition';
import {
  ensurePoliticsAndArmiesState,
  establishVassalage,
  getMilitaryInterventions,
  launchMilitaryIntervention,
  secedeFromSuzerainWithComms,
  stepMilitaryInterventions,
} from './politicsAndArmies';
import { ensurePoliticalEscalationState } from './politicalEscalation';
import type { GuardArrestRecord, WorldState } from './types';

function makeBaseWorld(seed = 20261230): WorldState {
  const w = createInitialWorld(seed);
  // Ensure clean deterministic starting tick
  w.tick = 10;
  w.governance.lastGuardTick = 0;
  return w;
}

function testADelegationAndPersistence() {
  const w = makeBaseWorld(701);
  const hub = w.hubs[0];
  assert.ok(hub, 'Expected at least 1 hub');
  const residents = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  assert.ok(residents.length >= 3, 'Need at least 3 residents in hub');

  const leader = residents[0];
  const deputy = residents[1];
  const soldier = residents[2];
  hub.leaderId = leader.id;

  // Power-seeking drive varies meaningfully with traits/relations
  deputy.relations[leader.id] = {
    targetId: leader.id,
    familiarity: 0.7,
    trust: 0.75,
    reliance: 0.6,
    wariness: 0.1,
    obligation: 0.1,
    sharedEvents: 2,
    lastInteractionTick: w.tick,
    legitimacyBelief: 0.8,
    fearOfAuthority: 0.1,
    resentment: 0.05,
    powerIdentification: 0.35,
    compliance: 0.8,
  };
  soldier.disobedienceScore = 0.65;
  soldier.relations[leader.id] = {
    targetId: leader.id,
    familiarity: 0.6,
    trust: 0.25,
    reliance: 0.1,
    wariness: 0.65,
    obligation: 0,
    sharedEvents: 1,
    lastInteractionTick: w.tick,
    legitimacyBelief: 0.2,
    fearOfAuthority: 0.2,
    resentment: 0.85,
    powerIdentification: 0.2,
    compliance: 0.25,
  };
  const dDrive = evaluatePowerSeekingDrive(w, deputy, hub);
  const sDrive = evaluatePowerSeekingDrive(w, soldier, hub);
  assert.equal(dDrive.stance, 'loyal_duty');
  assert.equal(sDrive.stance, 'anti_authority');

  // Leader grants deputy patrol + detain with sub-delegation inside hub only
  const d1 = delegateAuthority(w, {
    grantorId: leader.id,
    granteeId: deputy.id,
    hubId: hub.id,
    title: 'Командир стражи',
    authorityScope: 'militia',
    allowedActions: ['patrol', 'detain'],
    scopeHubIds: [hub.id],
    canSubDelegate: true,
    termTicks: 500,
  });
  assert.equal(d1.ok, true);
  assert.ok(d1.office);

  // Deputy CANNOT sub-delegate unauthorized action ('tax_collect')
  const badAction = delegateAuthority(w, {
    grantorId: deputy.id,
    granteeId: soldier.id,
    hubId: hub.id,
    title: 'Сборщик',
    authorityScope: 'treasury',
    allowedActions: ['tax_collect'],
    scopeHubIds: [hub.id],
  });
  assert.equal(badAction.ok, false);

  // Deputy CANNOT sub-delegate out of scope
  if (w.hubs.length > 1) {
    const badScope = delegateAuthority(w, {
      grantorId: deputy.id,
      granteeId: soldier.id,
      hubId: hub.id,
      title: 'Патруль чужого хаба',
      authorityScope: 'militia',
      allowedActions: ['patrol'],
      scopeHubIds: [w.hubs[1].id],
    });
    assert.equal(badScope.ok, false);
  }

  // Valid sub-delegation subset
  const d2 = delegateAuthority(w, {
    grantorId: deputy.id,
    granteeId: soldier.id,
    hubId: hub.id,
    title: 'Патрульный',
    authorityScope: 'militia',
    allowedActions: ['patrol'],
    scopeHubIds: [hub.id],
    canSubDelegate: false,
    termTicks: 400,
  });
  assert.equal(d2.ok, true);
  assert.equal(d2.office?.sourceKind, 'sub_delegated');
  assert.equal(d2.office?.parentOfficeId, d1.office.id);

  assert.equal(hasAuthorityForAction(w, deputy.id, 'detain', hub.id).ok, true);
  assert.equal(hasAuthorityForAction(w, soldier.id, 'patrol', hub.id).ok, true);
  assert.equal(hasAuthorityForAction(w, soldier.id, 'detain', hub.id).ok, false);

  // Save/load preserves delegation
  const loaded = deserializeWorld(serializeWorld(w));
  assert.ok(loaded, 'Deserialized world should be non-null');
  assert.equal(hasAuthorityForAction(loaded, soldier.id, 'patrol', hub.id).ok, true);
  assert.equal(hasAuthorityForAction(loaded, deputy.id, 'detain', hub.id).ok, true);

  // Revoking parent cascades to child sub-delegation
  const rev = revokeAuthority(loaded, d1.office.id, leader.id, 'превышение полномочий');
  assert.equal(rev.ok, true);
  assert.equal(rev.cascadedCount, 1);
  assert.equal(hasAuthorityForAction(loaded, deputy.id, 'detain', hub.id).ok, false);
  assert.equal(hasAuthorityForAction(loaded, soldier.id, 'patrol', hub.id).ok, false);

  const reloaded = deserializeWorld(serializeWorld(loaded));
  assert.ok(reloaded);
  assert.equal(hasAuthorityForAction(reloaded, soldier.id, 'patrol', hub.id).ok, false);

  // Unauthorized revocation fails
  const unauthRev = revokeAuthority(reloaded, d2.office!.id, soldier.id, 'самовольно');
  assert.equal(unauthRev.ok, false);

  console.log('Test A (Delegation & Persistence): PASS');
}

function testBGuardPhysicalChainAndResistance() {
  const w = makeBaseWorld(702);
  const hub = w.hubs[0];
  const residents = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  const leader = residents[0];
  const guard = residents[1];
  const suspect = residents[2];
  hub.leaderId = leader.id;
  leader.detainedUntilTick = undefined;

  guard.isGuard = true;
  guard.silhouette = 'guard';
  guard.loyalty = 0.95;
  guard.disobedienceScore = 0.02;
  guard.energy = 0.95;
  guard.integrity = 0.98;
  guard.detainedUntilTick = undefined;
  guard.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };

  suspect.isGuard = false;
  suspect.disobedienceScore = 0.85;
  suspect.aggression = 0.75;
  suspect.integrity = 0.95;
  suspect.detainedUntilTick = undefined;
  suspect.escortedByGuardId = undefined;
  suspect.pos = { x: hub.pos.x + 36, z: hub.pos.z };

  // Give guard a formal office to verify ordersExecuted tracking
  const offRes = delegateAuthority(w, {
    grantorId: leader.id,
    granteeId: guard.id,
    hubId: hub.id,
    title: 'Страж порядка',
    authorityScope: 'militia',
    allowedActions: ['patrol', 'detain', 'escort'],
  });
  assert.ok(offRes.ok && offRes.office);

  const arrest: GuardArrestRecord = {
    id: `arr-test-${w.nextId++}`,
    hubId: hub.id,
    decreeId: 'dec-test',
    suspectId: suspect.id,
    guardId: guard.id,
    reason: 'нарушение комендантского часа',
    status: 'reported',
    startedTick: w.tick,
    severity: 0.6,
  };
  w.governance.arrests.push(arrest);

  const statuses: string[] = [];
  let sawApproachingFar = false;
  let sawResisting = false;
  let sawEscorting = false;

  for (let i = 0; i < 45; i++) {
    w.tick += 6;
    stepGuardInstitution(w);
    if (statuses[statuses.length - 1] !== arrest.status) statuses.push(arrest.status);
    if (arrest.status === 'approaching') {
      const dist = Math.hypot(suspect.pos.x - guard.pos.x, suspect.pos.z - guard.pos.z);
      if (dist > 10) sawApproachingFar = true;
      assert.equal(suspect.detainedUntilTick, undefined, 'Must NOT detain while approaching!');
    }
    if (arrest.status === 'resisting') {
      sawResisting = true;
      assert.equal(arrest.forceUsed, true);
      assert.equal(suspect.detainedUntilTick, undefined, 'Must NOT detain while resisting!');
    }
    if (arrest.status === 'escorting') {
      sawEscorting = true;
      assert.equal(suspect.detainedUntilTick, undefined, 'Must NOT detain before arriving at hub!');
    }
    if (arrest.status === 'detained' || arrest.status === 'escaped') break;
  }

  assert.equal(sawApproachingFar, true, 'Guard must physically approach over ticks');
  assert.equal(sawResisting, true, 'Aggressive suspect must trigger observable resisting state');
  if (arrest.status === 'detained') {
    assert.equal(sawEscorting, true, 'Must physically escort before detaining');
    assert.ok(arrest.physicalArrivalTick && arrest.physicalArrivalTick > arrest.startedTick);
    assert.ok((offRes.office.ordersExecuted ?? 0) >= 1, 'ordersExecuted must increment');
    const finalDistToHub = Math.hypot(suspect.pos.x - hub.pos.x, suspect.pos.z - hub.pos.z);
    assert.ok(finalDistToHub <= 6, `Suspect must be physically at hub on detention, got ${finalDistToHub}`);
  } else {
    assert.equal(arrest.status, 'escaped');
    assert.ok(arrest.failureReason);
  }
  console.log(`Test B (Guard Physical Chain): PASS [${statuses.join(' -> ')}]`);
}

function testCSocialReactionAndIsolation() {
  const w = makeBaseWorld(703);
  const hub = w.hubs[0];
  const pool = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  assert.ok(pool.length >= 6, 'Need at least 6 residents');
  const leader = pool[0];
  const guard = pool[1];
  const suspect = pool[2];
  const friendObs = pool[3];
  const supporterObs = pool[4];
  const neutralObs = pool[5];
  const distantNpc = w.subjects.find((s) => s.alive && !pool.slice(0, 6).includes(s)) ?? pool[pool.length - 1];

  hub.leaderId = leader.id;
  guard.pos = { x: hub.pos.x, z: hub.pos.z };
  suspect.pos = { x: hub.pos.x + 2, z: hub.pos.z };
  friendObs.pos = { x: hub.pos.x + 4, z: hub.pos.z };
  supporterObs.pos = { x: hub.pos.x + 5, z: hub.pos.z + 1 };
  neutralObs.pos = { x: hub.pos.x + 6, z: hub.pos.z - 1 };
  distantNpc.pos = { x: hub.pos.x + 160, z: hub.pos.z + 160 };
  for (const s of pool.slice(6)) {
    s.pos = { x: hub.pos.x + 65, z: hub.pos.z + 65 };
  }

  // Friend trusts suspect strongly
  friendObs.relations[suspect.id] = {
    targetId: suspect.id, familiarity: 0.9, trust: 0.85, reliance: 0.6, wariness: 0.05,
    obligation: 0.2, sharedEvents: 5, lastInteractionTick: w.tick,
  };
  friendObs.relations[leader.id] = {
    targetId: leader.id, familiarity: 0.6, trust: 0.5, reliance: 0.4, wariness: 0.2,
    obligation: 0, sharedEvents: 1, lastInteractionTick: w.tick,
    legitimacyBelief: 0.55, fearOfAuthority: 0.15, resentment: 0.1, compliance: 0.55,
  };
  // Supporter trusts & legitimizes ruler
  supporterObs.relations[suspect.id] = {
    targetId: suspect.id, familiarity: 0.4, trust: 0.35, reliance: 0.1, wariness: 0.4,
    obligation: 0, sharedEvents: 0, lastInteractionTick: w.tick,
  };
  supporterObs.relations[leader.id] = {
    targetId: leader.id, familiarity: 0.85, trust: 0.8, reliance: 0.7, wariness: 0.05,
    obligation: 0.2, sharedEvents: 4, lastInteractionTick: w.tick,
    legitimacyBelief: 0.75, fearOfAuthority: 0.1, resentment: 0.05, compliance: 0.75,
  };
  // Neutral observer
  neutralObs.relations[suspect.id] = {
    targetId: suspect.id, familiarity: 0.2, trust: 0.45, reliance: 0.1, wariness: 0.2,
    obligation: 0, sharedEvents: 0, lastInteractionTick: w.tick,
  };
  neutralObs.relations[leader.id] = {
    targetId: leader.id, familiarity: 0.4, trust: 0.5, reliance: 0.3, wariness: 0.2,
    obligation: 0, sharedEvents: 0, lastInteractionTick: w.tick,
    legitimacyBelief: 0.55, fearOfAuthority: 0.15, resentment: 0.1, compliance: 0.5,
  };

  const distantMemBefore = distantNpc.memories.length;
  const distantRelBefore = JSON.stringify(distantNpc.relations[leader.id] ?? null);
  const neutralTrustBefore = neutralObs.relations[leader.id].trust;

  const res = propagateGuardEventToObservers(w, {
    hubId: hub.id,
    pos: suspect.pos,
    guardId: guard.id,
    suspectId: suspect.id,
    kind: 'detention',
    severity: 0.7,
    summaryRu: 'Публичное задержание подозреваемого',
  });

  const byId = new Map(res.reactions.map((r) => [r.npcId, r.stance]));
  assert.equal(byId.get(friendObs.id), 'resent');
  assert.equal(byId.get(supporterObs.id), 'support');
  assert.equal(byId.get(neutralObs.id), 'cautious');
  assert.equal(byId.has(distantNpc.id), false, 'Distant uninformed NPC must NOT observe!');

  // Neutral: fear & compliance rose WITHOUT trust rising!
  assert.ok((neutralObs.relations[leader.id].fearOfAuthority ?? 0) > 0.15);
  assert.ok((neutralObs.relations[leader.id].compliance ?? 0) > 0.5);
  assert.equal(neutralObs.relations[leader.id].trust, neutralTrustBefore);

  // Friend: resentment rose & legitimacy dropped
  assert.ok((friendObs.relations[leader.id].resentment ?? 0) > 0.3);
  assert.ok((friendObs.relations[leader.id].legitimacyBelief ?? 1) < 0.5);

  // Distant uninformed NPC completely untouched
  assert.equal(distantNpc.memories.length, distantMemBefore);
  assert.equal(JSON.stringify(distantNpc.relations[leader.id] ?? null), distantRelBefore);

  console.log('Test C (Social Reaction & Isolation): PASS');
}

function testDFormalVsActualControl() {
  const w = makeBaseWorld(704);
  assert.ok(w.hubs.length >= 2, 'Need at least 2 hubs');
  const strongHub = w.hubs[0];
  const weakHub = w.hubs[1];

  const sRes = w.subjects.filter((s) => s.alive && s.homeHubId === strongHub.id);
  const wRes = w.subjects.filter((s) => s.alive && s.homeHubId === weakHub.id);

  strongHub.leaderId = sRes[0].id;
  for (let i = 1; i < Math.min(4, sRes.length); i++) {
    sRes[i].isGuard = true;
    sRes[i].silhouette = 'guard';
    sRes[i].loyalty = 0.9;
    sRes[i].disobedienceScore = 0.05;
    sRes[i].energy = 0.9;
    sRes[i].integrity = 0.95;
    sRes[i].detainedUntilTick = undefined;
    sRes[i].pos = { x: strongHub.pos.x + i * 3, z: strongHub.pos.z };
  }
  delegateAuthority(w, {
    grantorId: sRes[0].id,
    granteeId: sRes[1].id,
    hubId: strongHub.id,
    title: 'Наместник стражи',
    authorityScope: 'militia',
    allowedActions: ['patrol', 'detain'],
  });

  // Weak hub has formal leader, but ZERO available guards near hub
  weakHub.leaderId = wRes[0].id;
  for (const r of wRes) {
    if (r.isGuard) {
      r.pos = { x: weakHub.pos.x + 200, z: weakHub.pos.z + 200 };
    }
  }

  const snapStrong = computeSettlementAuthoritySnapshot(w, strongHub.id);
  const snapWeak = computeSettlementAuthoritySnapshot(w, weakHub.id);
  assert.ok(snapStrong.availableGuardsCount >= 2);
  assert.equal(snapWeak.availableGuardsCount, 0);
  assert.ok(snapStrong.enforcementReadiness > snapWeak.enforcementReadiness + 0.25,
    `Expected strong (${snapStrong.enforcementReadiness}) > weak (${snapWeak.enforcementReadiness}) + 0.25`);
  console.log(`Test D (Formal vs Actual Control): PASS [strong=${snapStrong.enforcementReadiness}, weak=${snapWeak.enforcementReadiness}]`);
}

function testEDisloyalAndLeaderlessGuard() {
  const w = makeBaseWorld(705);
  const hub = w.hubs[0];
  const res = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  const leader = res[0];
  const disloyalGuard = res[1];
  const suspect = res[2];
  const obs = res[3];
  hub.leaderId = leader.id;

  disloyalGuard.isGuard = true;
  disloyalGuard.loyalty = 0.05;
  disloyalGuard.disobedienceScore = 0.92;
  disloyalGuard.pos = { x: hub.pos.x, z: hub.pos.z };
  disloyalGuard.detainedUntilTick = undefined;
  disloyalGuard.relations[leader.id] = {
    targetId: leader.id, familiarity: 0.7, trust: 0.1, reliance: 0.1, wariness: 0.8,
    obligation: 0, sharedEvents: 1, lastInteractionTick: w.tick,
    legitimacyBelief: 0.15, resentment: 0.9,
  };
  disloyalGuard.relations[suspect.id] = {
    targetId: suspect.id, familiarity: 0.8, trust: 0.9, reliance: 0.6, wariness: 0.05,
    obligation: 0.2, sharedEvents: 3, lastInteractionTick: w.tick,
  };
  suspect.pos = { x: hub.pos.x + 8, z: hub.pos.z };
  obs.pos = { x: hub.pos.x + 6, z: hub.pos.z + 2 };
  obs.relations[leader.id] = {
    targetId: leader.id, familiarity: 0.6, trust: 0.7, reliance: 0.5, wariness: 0.1,
    obligation: 0, sharedEvents: 1, lastInteractionTick: w.tick, legitimacyBelief: 0.7,
  };

  let sawLeakOrRefusal = false;
  for (let attempt = 0; attempt < 10; attempt++) {
    const arr: GuardArrestRecord = {
      id: `arr-dis-${w.nextId++}`,
      hubId: hub.id,
      decreeId: 'dec-dis',
      suspectId: suspect.id,
      guardId: disloyalGuard.id,
      reason: 'проверка лояльности',
      status: 'ordered',
      startedTick: w.tick,
      orderedByLeaderId: leader.id,
      severity: 0.5,
    };
    w.governance.arrests.push(arr);
    w.tick += 7;
    stepGuardInstitution(w);
    if (arr.status === 'leaked' || arr.status === 'refused') {
      sawLeakOrRefusal = true;
      assert.ok(arr.failureReason);
      break;
    }
  }
  assert.equal(sawLeakOrRefusal, true, 'Disloyal guard must refuse or leak order');
  assert.ok((obs.relations[leader.id].legitimacyBelief ?? 1) < 0.7, 'Observer legitimacy belief must drop after leak/refusal');

  // Leaderless hub: guard WITHOUT delegation cannot authorize arrest
  hub.leaderId = undefined;
  const noAuthArr: GuardArrestRecord = {
    id: `arr-noleader-${w.nextId++}`,
    hubId: hub.id,
    decreeId: 'dec-nl',
    suspectId: suspect.id,
    guardId: disloyalGuard.id,
    reason: 'арест без лидера и полномочий',
    status: 'reported',
    startedTick: w.tick,
  };
  w.governance.arrests.push(noAuthArr);
  w.tick += 6;
  stepGuardInstitution(w);
  assert.equal(noAuthArr.status, 'refused');
  assert.ok(noAuthArr.failureReason?.includes('делегированных полномочий'));

  console.log('Test E (Disloyal & Leaderless Guard): PASS');
}

function testFSecessionAndMilitaryIntervention() {
  const w = makeBaseWorld(706);
  assert.ok(w.hubs.length >= 2, 'Need at least 2 hubs');
  const pa = ensurePoliticsAndArmiesState(w);
  const suz = w.hubs[0];
  const vas = w.hubs[1];
  const suzLeader = w.subjects.find((s) => s.alive && s.homeHubId === suz.id)!;
  suz.leaderId = suzLeader.id;

  const est = establishVassalage(w, pa, vas.id, suz.id, 'тестовый вассалитет');
  assert.equal(est.ok, true);

  const sec = secedeFromSuzerainWithComms(w, vas.id, 'отказ платить дань');
  assert.equal(sec.ok, true);
  assert.equal(sec.previousSuzerainId, suz.id);
  assert.ok(sec.messageId);

  // Suzerain has NOT learned yet via edge knowledge flag!
  const edge = Object.values(pa.relations).find(
    (e) => (e.hubA === suz.id && e.hubB === vas.id) || (e.hubA === vas.id && e.hubB === suz.id),
  );
  assert.ok(edge, 'Relation edge must exist');
  const suzKnows = edge.hubA === suz.id ? edge.knownByA : edge.knownByB;
  assert.equal(suzKnows, false, 'Suzerain must NOT know instantly before courier delivers');

  const esc = ensurePoliticalEscalationState(w);
  assert.ok(esc.messages.some((m) => m.id === sec.messageId && m.kind === 'succession_notice'));

  // Launch military intervention reusing ArmyEntity & ArmyOrder
  // Ensure suzerain has enough residents to form an army
  const suzResidents = w.subjects.filter((s) => s.alive && s.homeHubId === suz.id);
  for (const r of suzResidents) {
    r.detainedUntilTick = undefined;
    r.integrity = 0.95;
    r.energy = 0.9;
  }
  const vasResidents = w.subjects.filter((s) => s.alive && s.homeHubId === vas.id);
  for (const vr of vasResidents) vr.isGuard = false;

  const launch = launchMilitaryIntervention(w, suz.id, vas.id, 'подавление отделения');
  assert.equal(launch.ok, true, launch.reason);
  assert.ok(launch.intervention);
  const iv = launch.intervention;
  const army = pa.armies.find((a) => a.id === iv.armyId)!;
  assert.ok(army, 'Must reuse real ArmyEntity');

  // Keep army far away — MUST remain in_transit!
  army.pos = { x: vas.pos.x + 120, z: vas.pos.z + 120 };
  stepMilitaryInterventions(w, pa);
  assert.equal(iv.status, 'in_transit', 'Intervention must NOT resolve while army is far away');

  // Move army physically to target hub -> resolves with coercion cost!
  const sampleResident = vasResidents[0];
  const trustBefore = sampleResident.relations[suzLeader.id]?.trust ?? 0.5;
  const fearBefore = sampleResident.relations[suzLeader.id]?.fearOfAuthority ?? 0.15;
  army.pos = { x: vas.pos.x + 5, z: vas.pos.z + 5 };
  // Make attacker overwhelmingly strong so we verify forced coercion cost deterministically
  for (const next of suzResidents) {
    if (army.memberIds.length >= 10) break;
    if (!army.memberIds.includes(next.id)) army.memberIds.push(next.id);
  }
  stepMilitaryInterventions(w, pa);
  assert.notEqual(iv.status, 'in_transit', 'Intervention must resolve upon physical arrival');
  assert.ok(getMilitaryInterventions(w).some((r) => r.id === iv.id));
  const resolvedStatus: string = iv.status;
  if (resolvedStatus === 'yielded' || resolvedStatus === 'deposed') {
    const relAfter = sampleResident.relations[suzLeader.id];
    assert.ok((relAfter.fearOfAuthority ?? 0) > fearBefore, 'Coercion must raise fearOfAuthority');
    assert.ok(relAfter.trust < trustBefore, 'Coercion must lower trust');
    assert.ok((relAfter.resentment ?? 0) > 0.2, 'Coercion must raise resentment');
    assert.ok((relAfter.legitimacyBelief ?? 1) < 0.5, 'Coercion must lower legitimacyBelief');
  }
  console.log(`Test F (Secession & Physical Intervention): PASS [status=${iv.status}]`);
}

function testGBoundedPoliticalForecasting() {
  const w = makeBaseWorld(707);
  const hub = w.hubs[0];
  const leaderA = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  const leaderB = w.subjects.find((s) => s.alive && s.id !== leaderA.id)!;

  leaderA.aggression = 0.85;
  leaderA.rzx.prefrontal.inhibition = 0.2;
  leaderA.rzx.prefrontal.horizon = 0.3;
  leaderB.aggression = 0.15;
  leaderB.rzx.prefrontal.inhibition = 0.85;
  leaderB.rzx.prefrontal.horizon = 0.9;

  const modelA = ensureSubjectiveModel(w, leaderA);
  const modelB = ensureSubjectiveModel(w, leaderB);
  modelA.knownHubStores[hub.id] = { grain: 80, updatedTick: w.tick, confidence: 0.9 };
  modelB.knownHubStores[hub.id] = { grain: 5, updatedTick: w.tick, confidence: 0.9 };

  const snapshotBefore = JSON.stringify(w.hubs);
  const fA = evaluateLeaderPoliticalOptions(
    w, leaderA, hub.id, 0.5,
    ['stay_subordinate', 'secede', 'negotiate', 'strengthen_guard'],
    { localSupport: 0.85, guardReadiness: 0.8, legitimacy: 0.8, resentment: 0.15, trustInSuzerain: 0.2, fearOfSuzerain: 0.1 },
  );
  const fB = evaluateLeaderPoliticalOptions(
    w, leaderB, hub.id, 2.4,
    ['stay_subordinate', 'secede', 'negotiate', 'strengthen_guard'],
    { localSupport: 0.35, guardReadiness: 0.25, legitimacy: 0.4, resentment: 0.5, trustInSuzerain: 0.7, fearOfSuzerain: 0.75 },
  );
  assert.equal(JSON.stringify(w.hubs), snapshotBefore, 'Forecasting must have zero side effects');
  assert.equal(fA.best.option, 'secede', `Expected bold well-supplied leader to prefer secede, got ${fA.best.option}`);
  assert.notEqual(fB.best.option, 'secede', `Expected cautious outnumbered leader NOT to prefer secede`);
  console.log(`Test G (Bounded Political Forecasting): PASS [A=${fA.best.option}, B=${fB.best.option}]`);
}

function runAblation(name: string, flags: { authorityDelegationEnabled: boolean; guardPhysicalChainEnabled: boolean; punishmentSocialReactionEnabled: boolean }, seed = 8808) {
  const w = makeBaseWorld(seed);
  w.ablation.authorityDelegationEnabled = flags.authorityDelegationEnabled;
  w.ablation.guardPhysicalChainEnabled = flags.guardPhysicalChainEnabled;
  w.ablation.punishmentSocialReactionEnabled = flags.punishmentSocialReactionEnabled;

  // Seed repeatable enforcement pressure across hubs
  for (const hub of w.hubs.slice(0, 2)) {
    const res = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (res.length < 4) continue;
    hub.leaderId = res[0].id;
    res[1].isGuard = true;
    res[1].loyalty = 0.85;
    res[1].pos = { x: hub.pos.x + 2, z: hub.pos.z };
    res[2].isGuard = true;
    res[2].loyalty = 0.2;
    res[2].disobedienceScore = 0.85;
    res[2].pos = { x: hub.pos.x + 4, z: hub.pos.z };
    delegateAuthority(w, {
      grantorId: res[0].id,
      granteeId: res[1].id,
      hubId: hub.id,
      title: 'Страж',
      authorityScope: 'militia',
      allowedActions: ['patrol', 'detain', 'escort'],
    });
    w.governance.arrests.push({
      id: `abl-arr-${w.nextId++}`,
      hubId: hub.id,
      decreeId: 'dec-abl',
      suspectId: res[3].id,
      guardId: res[1].id,
      reason: 'тест абляции',
      status: 'reported',
      startedTick: w.tick,
      severity: 0.65,
    });
    res[3].pos = { x: hub.pos.x + 22, z: hub.pos.z };
    res[3].aggression = 0.65;
    res[3].disobedienceScore = 0.7;
    if (res[4]) {
      w.governance.arrests.push({
        id: `abl-dis-${w.nextId++}`,
        hubId: hub.id,
        decreeId: 'dec-abl-2',
        suspectId: res[4].id,
        guardId: res[2].id,
        reason: 'тест нелояльного стражника',
        status: 'reported',
        startedTick: w.tick,
        severity: 0.5,
      });
      res[4].pos = { x: hub.pos.x + 12, z: hub.pos.z + 4 };
    }
  }

  for (let i = 0; i < 80; i++) {
    stepWorld(w, 0.25);
  }

  const arrests = w.governance.arrests;
  const activeOffices = (w.publicOffices ?? []).filter((o) => o.active).length;
  const refusalsOrLeaks = arrests.filter((a) => a.status === 'refused' || a.status === 'leaked').length;
  const forceEvents = arrests.filter((a) => a.forceUsed).length;
  const observersTotal = arrests.reduce((acc, a) => acc + (a.observerIds?.length ?? 0), 0);
  const detentions = arrests.filter((a) => a.status === 'detained' || a.status === 'released' || a.status === 'escorting').length;
  const snap = computeSettlementAuthoritySnapshot(w, w.hubs[0].id);
  return {
    name,
    activeOffices,
    detentions,
    refusalsOrLeaks,
    forceEvents,
    observersTotal,
    avgTrust: snap.localSupportAvg,
    avgLegit: snap.localLegitimacyAvg,
    avgFear: snap.localFearAvg,
    avgResent: snap.localResentmentAvg,
    avgComp: snap.localComplianceAvg,
  };
}

function testHDeterminismAndAblation() {
  const configs = [
    { name: 'baseline', flags: { authorityDelegationEnabled: false, guardPhysicalChainEnabled: false, punishmentSocialReactionEnabled: false } },
    { name: 'delegation_only', flags: { authorityDelegationEnabled: true, guardPhysicalChainEnabled: false, punishmentSocialReactionEnabled: false } },
    { name: 'guard_chain_only', flags: { authorityDelegationEnabled: false, guardPhysicalChainEnabled: true, punishmentSocialReactionEnabled: false } },
    { name: 'punishment_social_only', flags: { authorityDelegationEnabled: false, guardPhysicalChainEnabled: false, punishmentSocialReactionEnabled: true } },
    { name: 'full', flags: { authorityDelegationEnabled: true, guardPhysicalChainEnabled: true, punishmentSocialReactionEnabled: true } },
  ];

  const results = configs.map((c) => runAblation(c.name, c.flags, 8808));
  const fullRepeat = runAblation('full_repeat', configs[4].flags, 8808);
  assert.deepEqual(
    { ...results[4], name: 'check' },
    { ...fullRepeat, name: 'check' },
    'Full simulation must be deterministic on identical seed',
  );
  assert.equal(results[0].activeOffices, 0, 'Baseline must disable delegation');
  assert.ok(results[4].activeOffices >= 1, 'Full must enable delegation');
  assert.equal(results[0].observersTotal, 0, 'Baseline must disable social punishment reaction');

  console.log('\nTest H (5-Way Ablation Table, seed=8808, 80 ticks):');
  console.log('Variant                 | Offices | Det | Ref/Leak | Force | Obs | Trust | Legit | Fear | Resent | Comp');
  for (const r of results) {
    console.log(
      `${r.name.padEnd(23)} | ${String(r.activeOffices).padStart(7)} | ${String(r.detentions).padStart(3)} | ${String(r.refusalsOrLeaks).padStart(8)} | ${String(r.forceEvents).padStart(5)} | ${String(r.observersTotal).padStart(3)} | ${r.avgTrust.toFixed(2).padStart(5)} | ${r.avgLegit.toFixed(2).padStart(5)} | ${r.avgFear.toFixed(2).padStart(4)} | ${r.avgResent.toFixed(2).padStart(6)} | ${r.avgComp.toFixed(2).padStart(4)}`,
    );
  }
  console.log('Test H (Determinism & 5-Way Ablation): PASS');
}

testADelegationAndPersistence();
testBGuardPhysicalChainAndResistance();
testCSocialReactionAndIsolation();
testDFormalVsActualControl();
testEDisloyalAndLeaderlessGuard();
testFSecessionAndMilitaryIntervention();
testGBoundedPoliticalForecasting();
testHDeterminismAndAblation();
console.log('\nALL AUTHORITY & ENFORCEMENT TESTS (A-H) PASSED!');
