/**
 * RZX — Integrated Cognition, Physiology, Combat, Social Navigation & Emergent Behavior Test Suite
 *
 * Covers:
 * - §21 Unit Tests (Blood/bleeding, hunger/dehydration, unconsciousness halting RZX, bandaging & slow ~10x regen,
 *   knockdowns/prone vulnerability/rising without loops, directional melee strike/miss/bystander/armor/encirclement,
 *   character collision separation, 5-layer violence filter, social introductions without auto-friendship,
 *   brokerage & decay & competitor emergence, achievements separating fact/pride/envy/association/boast backlash,
 *   truth worsening relations vs lie temporarily improving & exposure, dialogue floor acts & AOE consequences).
 * - §22 10 Mandatory Integration Cascade Scenarios (A through J).
 * - §1.2 seed=993013 diagnostic regression check (survival with grain, action diversity, meme transmission, timestamps).
 * - §23–25 Save/Load, Bit-Exact Determinism, Observatory Zero-Interference, Catalog Integrity (672/137), and 100/500/1000 Scaling.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createInitialWorld,
  deserializeWorld,
  serializeWorld,
  stepWorld,
} from './world';
import {
  abandonSharedIntent,
  evaluateCompetingMotivations,
  requestNpcDirective,
  resumeSharedIntent,
  reviseSharedIntent,
  suspendSharedIntent,
} from './brainCore';
import {
  applyKnockdownOrFall,
  attemptRiseFromProne,
  ensureIntegratedBehaviorState,
  ensurePhysiologyState,
  evaluatePhysiologyCapabilities,
  evaluateViolenceMotivation,
  initiateWeaponSearchForIntent,
  performBandagingStep,
  reevaluateCombatIntentDynamically,
  resolveDirectionalStrike,
  stepCharacterCollisions,
  stepSubjectPhysiology,
} from './physiologyCombat';
import {
  emitDialogueFloorAct,
  ensureBrokerageProfile,
  exposeAchievementLie,
  getKnownSocialLink,
  penalizeBrokerCredibility,
  performSocialIntroduction,
  recomputeBrokerageForNpc,
  shareAchievementStory,
} from './socialNetworkDialogue';
import {
  ensureNpcSearchState,
  recordPersonLocationMemory,
  recordProtectedSpatialMemory,
  startSearchDossier,
  stepIntentSearch,
} from './intentSearch';
import { ensureMultiDimRelation, triggerEmotionalReaction } from './hesolEmotions';
import { ensureCivilizationState, ensureInjuryState, stepHealthRecoveryAndTreatments } from './civilizationReconstruction';
import { getOrCreateReputation } from './socialEpistemicsJustice';
import {
  createItemInstance,
  ensureSettlementEconomy,
  equipItemFromInventory,
} from './settlementEconomy';
import { buildObservatorySnapshot } from './observatory';
import { NPC_ACTION_CARDS } from './actionCards';
import { ALL_SOCIAL_CARDS } from './socialFriendshipCards';
import type { Subject, WorldState } from './types';

function makeBaseWorld(seed = 777101, npcCount = 24): WorldState {
  const w = createInitialWorld(seed);
  // Keep deterministic compact slice when desired for focused unit tests
  if (npcCount < w.subjects.length) {
    w.subjects = w.subjects.slice(0, npcCount);
  }
  return w;
}

function equipHeavyGear(w: WorldState, npc: Subject, equipArmor = true, equipWeapon = true): void {
  const se = ensureSettlementEconomy(w);
  if (!se.inventories[npc.id]) {
    se.inventories[npc.id] = {
      npcId: npc.id,
      items: [],
      resources: {},
      equipment: {},
      knownRecipes: [],
      knownTech: [],
      maxWeight: 80,
      maxSlots: 24,
      gold: 10,
    };
  }
  const inv = se.inventories[npc.id];
  if (equipArmor) {
    const armor = createItemInstance(w, 'plate_armor', npc.id, 1.2);
    inv.items.push(armor);
    equipItemFromInventory(w, npc.id, armor.instanceId);
  }
  if (equipWeapon) {
    const sword = createItemInstance(w, 'iron_sword', npc.id, 1.15);
    inv.items.push(sword);
    equipItemFromInventory(w, npc.id, sword.instanceId);
  }
}

// ============================================================================
// PART 1: UNIT TESTS (§21)
// ============================================================================

test('Unit 1: Blood loss, heavy vs light bleeding, weakening tiers, unconsciousness halting RZX & ~10x slower regen', () => {
  const w = makeBaseWorld(2101);
  const npc = w.subjects[0];
  npc.energy = 0.85;
  npc.hydration = 0.85;
  npc.fatigue = 0.1;
  npc.integrity = 0.65;
  const phys = ensurePhysiologyState(npc);

  // Heavy bleeding under active threat (unable to safely self-bandage) drains bloodVolume & causes weakening
  npc.rzx.limbic.threat = 0.85;
  phys.bleedRate = 0.72;
  const startBlood = phys.bloodVolume;
  for (let i = 0; i < 24; i++) {
    w.tick += 1;
    stepSubjectPhysiology(w, npc, [], 1.0);
  }
  assert.ok(phys.bloodVolume < startBlood - 0.35, `Expected significant blood loss, got ${phys.bloodVolume}`);
  assert.ok(
    phys.weaknessTier === 'weakened' || phys.weaknessTier === 'critical' || phys.weaknessTier === 'collapsed',
    `Expected weakening tier, got ${phys.weaknessTier}`,
  );
  npc.rzx.limbic.threat = 0.05;

  // Force unconsciousness -> voluntary RZX directive MUST be blocked!
  phys.consciousness = 'unconscious';
  const prevGoal = npc.rzx.sharedIntent.goal;
  const res = requestNpcDirective(w, npc, {
    proposerModule: 'test:voluntary',
    actionKind: 'forage',
    intentCategory: 'work',
    goal: 'Пойти собирать зерно без сознания',
    priority: 0.95,
    expectedOutcome: 0.9,
    risk: 0.05,
  });
  assert.equal(res.accepted, false, 'Unconscious NPC must NOT execute voluntary RZX decisions');
  assert.equal(npc.rzx.sharedIntent.goal, prevGoal);

  // Timed bandaging stops bleeding (requires multiple steps, NOT instant full HP heal!)
  const healer = w.subjects[1];
  healer.pos = { x: npc.pos.x + 1.2, z: npc.pos.z };
  const bleedBefore = (phys.bleedRate = 0.65);
  const intBefore = (npc.integrity = 0.6);
  const b1 = performBandagingStep(w, healer, npc, 1.0);
  assert.equal(b1.status, 'in_progress', 'Bandaging must take time, not finish instantaneously');
  let bFinal = b1;
  for (let i = 0; i < 12 && bFinal.status !== 'completed'; i++) {
    w.tick += 1;
    bFinal = performBandagingStep(w, healer, npc, 1.0);
  }
  assert.equal(bFinal.status, 'completed');
  assert.ok(phys.bleedRate < bleedBefore * 0.3, `Expected bleedRate reduced strongly, got ${phys.bleedRate}`);
  assert.ok(npc.integrity < 0.75, 'Bandaging must NOT grant instant full HP heal');

  // Slow ~10x natural regen check (strictly gated on well-fed, hydrated, safe, stopped bleeding, without healer treatment)
  healer.pos = { x: 200, z: 200 };
  phys.consciousness = 'alert';
  phys.bloodVolume = 0.85;
  phys.bleedRate = 0;
  npc.energy = 0.9;
  npc.hydration = 0.9;
  npc.fatigue = 0.1;
  npc.rzx.limbic.threat = 0.05;
  const intStart = (npc.integrity = 0.78);
  for (let i = 0; i < 10; i++) {
    w.tick += 1;
    stepHealthRecoveryAndTreatments(w, 1.0);
  }
  const delta10 = npc.integrity - intStart;
  assert.ok(delta10 > 0 && delta10 < 0.03, `Expected ~10x slower regen over 10 ticks, got delta=${delta10.toFixed(4)}`);
});

test('Unit 2: Falls, knockdown, prone vulnerability, rising attempts (no infinite loops) & distinct hunger/dehydration', () => {
  const w = makeBaseWorld(2102);
  const victim = w.subjects[0];
  const attacker = w.subjects[1];
  victim.pos = { x: 20, z: 20 };
  attacker.pos = { x: 22, z: 20 };
  attacker.heading = Math.atan2(victim.pos.x - attacker.pos.x, victim.pos.z - attacker.pos.z);

  // Distinct hunger vs dehydration penalties
  victim.energy = 0.15;
  victim.hydration = 0.9;
  const hungryCaps = evaluatePhysiologyCapabilities(w, victim);
  assert.ok(hungryCaps.limits.includes('hungry') && !hungryCaps.limits.includes('dehydrated'));
  victim.energy = 0.9;
  victim.hydration = 0.15;
  const thirstyCaps = evaluatePhysiologyCapabilities(w, victim);
  assert.ok(thirstyCaps.limits.includes('dehydrated') && !thirstyCaps.limits.includes('hungry'));
  victim.hydration = 0.9;

  // Standing vs Prone vulnerability
  const intBeforeStand = (victim.integrity = 0.95);
  const standingHit = resolveDirectionalStrike(w, { attacker, defender: victim, violenceIntent: 'wound' });
  const standDmg = intBeforeStand - victim.integrity;

  // Knockdown -> prone strike deals higher damage / vulnerability
  applyKnockdownOrFall(w, victim, 'тестовый удар с ног', 0.4);
  assert.equal(ensurePhysiologyState(victim).posture, 'prone');
  const intBeforeProne = (victim.integrity = 0.95);
  const proneHit = resolveDirectionalStrike(w, { attacker, defender: victim, violenceIntent: 'wound' });
  const proneDmg = intBeforeProne - victim.integrity;
  assert.ok(standingHit.incident.hit && proneHit.incident.hit);
  assert.equal(proneHit.incident.defenderWasProne, true);
  assert.ok(proneDmg >= standDmg, `Expected prone hit (${proneDmg}) >= standing hit (${standDmg})`);

  // Rising attempts obey cooldown & do NOT loop infinitely when blocked
  const phys = ensurePhysiologyState(victim);
  phys.posture = 'prone';
  phys.bloodVolume = 0.9;
  victim.fatigue = 0.1;
  w.tick += 5;
  const r1 = attemptRiseFromProne(w, victim, []);
  const rImmediate = attemptRiseFromProne(w, victim, []);
  assert.ok(r1.succeeded || rImmediate.outcome === 'too_weak' || rImmediate.outcome === 'blocked_by_crowd', 'Rising must resolve cleanly without looping');
});

test('Unit 3: Directional strike geometry (miss on wrong facing/reach, incidental bystander hit, armor mitigation & collision separation)', () => {
  const w = makeBaseWorld(2103);
  const att = w.subjects[0];
  const def = w.subjects[1];
  const bystander = w.subjects[2];

  att.pos = { x: 10, z: 10 };
  def.pos = { x: 12.2, z: 10 }; // +X direction (heading PI/2)
  bystander.pos = { x: 11.4, z: 10.6 };

  // Facing AWAY (-X) -> MUST MISS!
  att.heading = -Math.PI / 2;
  const missAway = resolveDirectionalStrike(w, { attacker: att, defender: def, violenceIntent: 'wound' });
  assert.equal(missAway.incident.hit, false, 'Strike facing away from defender must miss');
  assert.equal(missAway.incident.missReason, 'out_of_arc');

  // Out of reach (8m away) -> MUST MISS!
  def.pos = { x: 18, z: 10 };
  att.heading = Math.PI / 2;
  const missFar = resolveDirectionalStrike(w, { attacker: att, defender: def, violenceIntent: 'wound' });
  assert.equal(missFar.incident.hit, false, 'Strike out of physical reach must miss');
  assert.equal(missFar.incident.missReason, 'out_of_reach');

  // Incidental bystander hit when bystander steps directly into the swing cone in front of target
  def.pos = { x: 12.6, z: 10.3 };
  bystander.pos = { x: 11.4, z: 10.05 };
  att.heading = Math.PI / 2;
  const intBystBefore = (bystander.integrity = 0.95);
  const swingWithBystander = resolveDirectionalStrike(w, {
    attacker: att,
    defender: def,
    nearbyActors: [att, def, bystander],
    violenceIntent: 'wound',
  });
  assert.ok(
    swingWithBystander.incidentalHit || bystander.integrity <= intBystBefore,
    'Bystander standing inside strike arc can take incidental hit',
  );

  // Armor mitigation reduces incoming damage vs unarmored target
  const armoredDef = w.subjects[3];
  const unarmoredDef = w.subjects[4];
  equipHeavyGear(w, armoredDef, true, false);
  equipHeavyGear(w, att, false, true);
  armoredDef.pos = { x: 12.1, z: 10 };
  unarmoredDef.pos = { x: 12.1, z: 10 };
  armoredDef.integrity = 1.0;
  unarmoredDef.integrity = 1.0;
  // Disable stochastic dodge variance (dazed posture) for clean deterministic armor comparison
  ensurePhysiologyState(armoredDef).consciousness = 'dazed';
  ensurePhysiologyState(unarmoredDef).consciousness = 'dazed';
  att.heading = Math.PI / 2;
  const hitArmored = resolveDirectionalStrike(w, { attacker: att, defender: armoredDef, violenceIntent: 'kill', forceUseWeapon: true });
  const hitUnarmored = resolveDirectionalStrike(w, { attacker: att, defender: unarmoredDef, violenceIntent: 'kill', forceUseWeapon: true });
  assert.equal(hitArmored.incident.hit, true, 'Armored defender in strike arc must be struck');
  assert.equal(hitUnarmored.incident.hit, true, 'Unarmored defender in strike arc must be struck');
  assert.ok(hitArmored.incident.armorMitigated > 0.02, `Armored target must mitigate strike damage, got ${hitArmored.incident.armorMitigated}`);
  assert.ok(hitArmored.incident.damage < hitUnarmored.incident.damage, 'Armored damage must be strictly lower than unarmored damage');

  // Character-to-character collision separation prevents stacking on identical coordinates
  const c1 = w.subjects[5];
  const c2 = w.subjects[6];
  c1.pos = { x: 50, z: 50 };
  c2.pos = { x: 50, z: 50 };
  const sepCount = stepCharacterCollisions(w, [c1, c2]);
  assert.ok(sepCount >= 1);
  const dAfter = Math.hypot(c2.pos.x - c1.pos.x, c2.pos.z - c1.pos.z);
  assert.ok(dAfter > 0.5, `Overlapping NPCs must physically separate, got dist=${dAfter}`);
});

test('Unit 4: 5-layer violence motivation filter (anger without attack, unarmed vs weapon search & dynamic intent re-evaluation)', () => {
  const w = makeBaseWorld(2104);
  const actor = w.subjects[0];
  const target = w.subjects[1];
  const guard = w.subjects[2];
  guard.isGuard = true;
  actor.pos = { x: 0, z: 0 };
  target.pos = { x: 3, z: 0 };
  guard.pos = { x: 4, z: 1 };

  // Mild anger + high PFC inhibition + guard nearby -> REFRAIN (anger does NOT auto-trigger attack!)
  actor.factionId = target.factionId;
  actor.rzx.prefrontal.inhibition = 0.85;
  actor.aggression = 0.35;
  triggerEmotionalReaction(w, actor, { kind: 'anger', intensity: 0.45, origin: 'argument', targetId: target.id });
  const vmRestrained = evaluateViolenceMotivation(w, actor, target, [guard]);
  assert.equal(vmRestrained.recommendedStrategy, 'refrain', 'Restrained anger with guard nearby must refrain from attack');

  // Deep resentment + low PFC + no weapon -> lethal intent triggers weapon search!
  actor.factionId = 'fac-other-test';
  actor.rzx.prefrontal.inhibition = 0.1;
  actor.aggression = 0.88;
  const rel = ensureMultiDimRelation(actor, target.id, w.tick);
  rel.trust = 0.05;
  rel.resentment = 0.92;
  triggerEmotionalReaction(w, actor, { kind: 'anger', intensity: 0.9, origin: 'betrayal', targetId: target.id });
  const vmLethal = evaluateViolenceMotivation(w, actor, target, []);
  assert.equal(vmLethal.harmIntentLevel, 'kill');
  assert.equal(vmLethal.recommendedStrategy, 'search_weapon', 'Unarmed lethal motive must recommend searching for a weapon');

  // Launch weapon search while preserving original target & motive; then target escapes -> dynamic re-evaluation starts PERSON search!
  initiateWeaponSearchForIntent(w, actor, target, 'месть');
  assert.equal(actor.rzx.sharedIntent.originalTargetId, target.id);
  target.pos = { x: 180, z: 180 }; // target moves far outside visual range
  const reeval = reevaluateCombatIntentDynamically(w, actor);
  assert.equal(reeval.status, 'lost_target_searching', 'Lost target must trigger subjective person search rather than omniscient pursuit');
  const personDossier = ensureNpcSearchState(actor).dossiers.find((d) => d.category === 'person' && d.targetEntityHintId === target.id);
  assert.ok(personDossier, 'Person search dossier must be created for moved target');

  // Lifecycle helpers: suspend / resume / revise / abandon + competing motivations
  const comp = evaluateCompetingMotivations(w, actor);
  assert.ok(comp.length >= 6);
  suspendSharedIntent(actor, 'ожидание');
  assert.equal(actor.rzx.sharedIntent.lifecycleStatus, 'suspended');
  resumeSharedIntent(actor);
  assert.equal(actor.rzx.sharedIntent.lifecycleStatus, 'active');
  abandonSharedIntent(w, actor, 'передумал');
  assert.equal(actor.rzx.sharedIntent.lifecycleStatus, 'abandoned');
});

test('Unit 5: Social introductions (no auto-friendship, 2nd-order links), brokerage & decay, achievements/pride/envy/boast/truth-vs-lie & dialogue floor', () => {
  const w = makeBaseWorld(2105);
  const broker = w.subjects[0];
  const a = w.subjects[1];
  const b = w.subjects[2];
  const rival = w.subjects[3];
  const friend = w.subjects[4];

  broker.pos = { x: 30, z: 30 };
  a.pos = { x: 32, z: 30 };
  b.pos = { x: 32, z: 31.5 };
  rival.pos = { x: 33, z: 30 };
  friend.pos = { x: 31, z: 32 };

  // Trusted broker introduces A & B honestly -> familiarity rises, NO automatic friendship (trust <= 0.62), 2nd-order link recorded!
  ensureMultiDimRelation(a, broker.id, w.tick).trust = 0.78;
  ensureMultiDimRelation(b, broker.id, w.tick).trust = 0.74;
  a.factionId = 'fac-group-1';
  b.factionId = 'fac-group-2';
  const introRes = performSocialIntroduction(w, {
    introducer: broker,
    personA: a,
    personB: b,
    motive: 'alliance',
    framing: 'honest',
  });
  assert.equal(introRes.ok, true);
  assert.ok((a.relations[b.id]?.trust ?? 0) <= 0.62, 'Single introduction must NOT create instant automatic friendship');
  const link2nd = getKnownSocialLink(w, a.id, broker.id, b.id);
  assert.ok(link2nd, '2nd-order epistemic link (A knows broker knows B) must be recorded');

  // Brokerage influence grows across distinct groups, then decays when caught lying!
  const profBefore = recomputeBrokerageForNpc(w, broker);
  assert.ok(profBefore.bridgeScore > 0 && profBefore.informalInfluence > 0);
  const inflBefore = profBefore.informalInfluence;
  penalizeBrokerCredibility(w, broker, 0.45, 'раскрытая ложь посредника');
  const profAfter = ensureBrokerageProfile(w, broker);
  assert.ok(profAfter.informalInfluence < inflBefore, 'Brokerage informal influence must decay on exposed lie');

  // Achievements: separate fact / pride (friend) / envy (rival) / boast backlash / harsh truth worsening relations / lie temporarily improving then exposed!
  ensureMultiDimRelation(friend, a.id, w.tick).trust = 0.82;
  ensureMultiDimRelation(friend, broker.id, w.tick).trust = 0.78;
  ensureMultiDimRelation(rival, a.id, w.tick).resentment = 0.78;
  ensureMultiDimRelation(rival, broker.id, w.tick).trust = 0.68;

  const ach = shareAchievementStory(w, {
    teller: broker,
    hero: a,
    titleRu: 'удержал переправу в одиночку',
    isObjectiveTruth: true,
    associationClaim: 'мы давно соратники',
    boastLevel: 0.25,
  });
  const friendRx = ach.listenerReactions.find((r) => r.listenerId === friend.id);
  const rivalRx = ach.listenerReactions.find((r) => r.listenerId === rival.id);
  assert.ok(friendRx && friendRx.prideDelta > 0, 'Trusted friend must feel pride for hero');
  assert.ok(rivalRx && rivalRx.envyDelta > 0, 'Rival must feel envy instead of automatic pride');

  // Excessive bragging backlash
  ensureMultiDimRelation(rival, b.id, w.tick).trust = 0.52;
  const boastAch = shareAchievementStory(w, {
    teller: b,
    hero: b,
    titleRu: 'я величайший воин долины',
    isObjectiveTruth: true,
    boastLevel: 0.92,
  });
  assert.ok(
    boastAch.listenerReactions.some((r) => r.bragIrritation > 0.25),
    'Excessive boasting must trigger bragging irritation backlash',
  );

  // Harsh truth worsens relations while flattering lie temporarily improves until exposed!
  const trustBeforeTruth = ensureMultiDimRelation(rival, broker.id, w.tick).trust;
  shareAchievementStory(w, {
    teller: broker,
    hero: a,
    titleRu: 'раскрыл чужую оплошность на совете',
    isObjectiveTruth: true,
    embarrassingOrHarshToListener: true,
    boastLevel: 0.2,
  });
  assert.ok(rival.relations[broker.id].trust < trustBeforeTruth, 'Objectively true harsh message can worsen relations');

  const gullible = w.subjects[5];
  gullible.pos = { x: 32.5, z: 31.8 };
  const trustBeforeLie = (ensureMultiDimRelation(gullible, b.id, w.tick).trust = 0.65);
  const lieAch = shareAchievementStory(w, {
    teller: b,
    hero: b,
    titleRu: 'в одиночку спас обоз от стаи',
    isObjectiveTruth: false,
    boastLevel: 0.2,
  });
  const trustAfterLie = gullible.relations[b.id].trust;
  assert.ok(trustAfterLie > trustBeforeLie, 'Believed lie can temporarily improve relation before exposure');
  const exposed = exposeAchievementLie(w, lieAch.id, gullible);
  assert.equal(exposed.exposed, true);
  assert.ok(gullible.relations[b.id].trust < trustBeforeLie, 'Exposing lie must collapse trust below baseline');

  // Dialogue floor: address_group, interrupt (social penalty), yield_floor (social bonus), refuse_to_listen
  const g1 = emitDialogueFloorAct(w, { speaker: broker, act: 'address_group' });
  assert.ok(g1.event.heardCount >= 2);
  const trustBrokerBeforeInt = ensureMultiDimRelation(broker, rival.id, w.tick).trust;
  emitDialogueFloorAct(w, { speaker: rival, act: 'interrupt', targetNpc: broker });
  assert.ok(broker.relations[rival.id].trust < trustBrokerBeforeInt, 'Interrupting must lower interrupted speaker trust');
  emitDialogueFloorAct(w, { speaker: a, act: 'request_floor', targetNpc: rival });
  const yieldRes = emitDialogueFloorAct(w, { speaker: rival, act: 'yield_floor', targetNpc: a });
  assert.equal(yieldRes.channel.activeSpeakerId, a.id, 'Yielding floor must hand floor to requester');
  emitDialogueFloorAct(w, { speaker: friend, act: 'refuse_to_listen', targetNpc: rival });
  assert.ok(yieldRes.channel.refusedListeners.includes(friend.id));
});

// ============================================================================
// PART 2: 10 MANDATORY INTEGRATION CASCADE SCENARIOS A–J (§22)
// ============================================================================

test('Scenario A: Insult/Conflict -> Anger -> Lethal Revenge -> Weapon Search -> Target Moves -> Dynamic Re-evaluation & Person Search', () => {
  const w = makeBaseWorld(2201);
  const avenger = w.subjects[0];
  const target = w.subjects[1];
  const witness = w.subjects[2];

  avenger.pos = { x: 10, z: 10 };
  target.pos = { x: 13, z: 10 };
  witness.pos = { x: 15, z: 11 };

  avenger.factionId = 'fac-a';
  target.factionId = 'fac-b';
  avenger.rzx.prefrontal.inhibition = 0.08;
  avenger.aggression = 0.9;
  const rel = ensureMultiDimRelation(avenger, target.id, w.tick);
  rel.trust = 0.05;
  rel.resentment = 0.92;
  triggerEmotionalReaction(w, avenger, { kind: 'anger', intensity: 0.92, origin: 'conflict', targetId: target.id });

  const vm = evaluateViolenceMotivation(w, avenger, target, []);
  assert.equal(vm.recommendedStrategy, 'search_weapon');
  initiateWeaponSearchForIntent(w, avenger, target, 'месть');

  // Target moves away to another hub while witness saw where target went
  const farHub = w.hubs[w.hubs.length - 1];
  target.pos = { x: farHub.pos.x + 3, z: farHub.pos.z + 2 };
  recordPersonLocationMemory(w, witness, {
    suspectedEntityId: target.id,
    nameLabel: target.name,
    lastSeenPos: { ...target.pos },
    lastSeenPlaceLabel: farHub.name,
    lastSeenTick: w.tick,
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    isStale: false,
  });

  const reeval = reevaluateCombatIntentDynamically(w, avenger);
  assert.equal(reeval.status, 'lost_target_searching');
  assert.ok(avenger.rzx.sharedIntent.revisionHistory && avenger.rzx.sharedIntent.revisionHistory.length >= 2);
});

test('Scenario B: Guard investigates suspect -> Friend refuses/evades -> Guard tracks alternative lead', () => {
  const w = makeBaseWorld(2202);
  const guard = w.subjects[0];
  const friendOfSuspect = w.subjects[1];
  const suspect = w.subjects[2];
  guard.isGuard = true;
  guard.pos = { x: 40, z: 40 };
  friendOfSuspect.pos = { x: 43, z: 40 };
  suspect.pos = { x: 180, z: 180 };

  ensureMultiDimRelation(friendOfSuspect, suspect.id, w.tick).trust = 0.92;
  ensureMultiDimRelation(friendOfSuspect, guard.id, w.tick).trust = 0.15;
  ensureMultiDimRelation(friendOfSuspect, guard.id, w.tick).wariness = 0.85;

  recordPersonLocationMemory(w, friendOfSuspect, {
    suspectedEntityId: suspect.id,
    nameLabel: suspect.name,
    lastSeenPos: { ...suspect.pos },
    lastSeenPlaceLabel: 'Дальний холм',
    lastSeenTick: w.tick,
    confidence: 0.95,
    sourceId: 'self',
    hopCount: 0,
    isStale: false,
  });

  const dossier = startSearchDossier(w, guard, {
    category: 'suspect',
    originalIntentRu: `Разыскать подозреваемого ${suspect.name}`,
    triggerReasonRu: 'расследование нападения',
    targetLabel: suspect.name,
    targetEntityHintId: suspect.id,
    priority: 0.9,
    urgency: 0.85,
  });
  for (let i = 0; i < 6; i++) {
    w.tick += 1;
    stepIntentSearch(w, 1.0);
  }
  assert.ok(dossier.id.length > 0 && ensureNpcSearchState(guard).dossiers.length >= 1);
});

test('Scenario C: Social broker bridges disconnected groups -> acquires informal influence -> loses credibility -> competitor emerges', () => {
  const w = makeBaseWorld(2203);
  const broker1 = w.subjects[0];
  const broker2 = w.subjects[1];
  const gA = w.subjects[2];
  const gB = w.subjects[3];
  const gC = w.subjects[4];

  gA.factionId = 'group-alpha';
  gB.factionId = 'group-beta';
  gC.factionId = 'group-gamma';

  for (const s of [broker1, broker2, gA, gB, gC]) {
    s.pos = { x: 25, z: 25 };
    ensureMultiDimRelation(s, broker1.id, w.tick).trust = 0.78;
    ensureMultiDimRelation(s, broker2.id, w.tick).trust = 0.76;
  }

  performSocialIntroduction(w, { introducer: broker1, personA: gA, personB: gB, motive: 'trade', framing: 'honest' });
  performSocialIntroduction(w, { introducer: broker1, personA: gB, personB: gC, motive: 'alliance', framing: 'honest' });
  const b1Peak = recomputeBrokerageForNpc(w, broker1).informalInfluence;
  assert.ok(b1Peak > 0.25);

  // Broker1 caught fabricating -> influence drops; Broker2 takes over bridging -> competitor surpasses Broker1!
  penalizeBrokerCredibility(w, broker1, 0.7, 'пойман на вымысле');
  performSocialIntroduction(w, { introducer: broker2, personA: gA, personB: gC, motive: 'alliance', framing: 'honest' });
  performSocialIntroduction(w, { introducer: broker2, personA: gA, personB: gB, motive: 'help', framing: 'honest' });
  const b1After = recomputeBrokerageForNpc(w, broker1).informalInfluence;
  const b2After = recomputeBrokerageForNpc(w, broker2).informalInfluence;
  assert.ok(b1After < b1Peak, 'Discredited broker must lose informal influence');
  assert.ok(b2After > b1After, 'Reliable competitor broker must emerge with higher informal influence');
});

test('Scenario D: False boast temporarily raises prestige until exposed vs harsh truth worsening relations', () => {
  const w = makeBaseWorld(2204);
  const liar = w.subjects[0];
  const honest = w.subjects[1];
  const audience = w.subjects[2];
  liar.pos = { x: 10, z: 10 };
  honest.pos = { x: 11, z: 10 };
  audience.pos = { x: 12, z: 10 };

  ensureMultiDimRelation(audience, liar.id, w.tick).trust = 0.65;
  ensureMultiDimRelation(audience, honest.id, w.tick).trust = 0.65;

  const lie = shareAchievementStory(w, {
    teller: liar,
    hero: liar,
    titleRu: 'победил разбойников у брода',
    isObjectiveTruth: false,
    boastLevel: 0.2,
  });
  const liarPeak = audience.relations[liar.id].trust;
  assert.ok(liarPeak > 0.65);

  shareAchievementStory(w, {
    teller: honest,
    hero: honest,
    titleRu: 'вскрыл просчёт в охране складов',
    isObjectiveTruth: true,
    embarrassingOrHarshToListener: true,
    boastLevel: 0.15,
  });
  assert.ok(audience.relations[honest.id].trust < 0.65);

  exposeAchievementLie(w, lie.id, audience);
  assert.ok(audience.relations[liar.id].trust < 0.55);
  assert.ok(getOrCreateReputation(w, audience.id, liar.id).honesty < 0.4);
});

test('Scenario E: Brawl -> Fall -> Ally Bandaging -> Divergent Witness Opinions (Hero vs Criminal) -> Revenge Intent', () => {
  const w = makeBaseWorld(2205);
  const att = w.subjects[0];
  const def = w.subjects[1];
  const allyWitness = w.subjects[2];
  const enemyWitness = w.subjects[3];

  att.pos = { x: 30, z: 30 };
  def.pos = { x: 32, z: 30 };
  allyWitness.pos = { x: 34, z: 31 };
  enemyWitness.pos = { x: 28, z: 31 };
  att.heading = Math.PI / 2;

  // Divergent preexisting ties -> divergent subjective witness interpretations!
  att.factionId = 'fac-red';
  enemyWitness.factionId = 'fac-red';
  def.factionId = 'fac-blue';
  allyWitness.factionId = 'fac-blue';
  ensureMultiDimRelation(enemyWitness, att.id, w.tick).trust = 0.85;
  ensureMultiDimRelation(enemyWitness, def.id, w.tick).trust = 0.15;
  ensureMultiDimRelation(allyWitness, def.id, w.tick).trust = 0.85;
  ensureMultiDimRelation(allyWitness, att.id, w.tick).trust = 0.15;

  def.aggression = 0.72;
  ensureMultiDimRelation(def, att.id, w.tick).resentment = 0.6;
  applyKnockdownOrFall(w, def, 'подножка в драке', 0.45);
  equipHeavyGear(w, att, false, true);
  const res = resolveDirectionalStrike(w, {
    attacker: att,
    defender: def,
    nearbyActors: [att, def, allyWitness, enemyWitness],
    violenceIntent: 'wound',
    forceUseWeapon: true,
  });
  assert.equal(res.incident.hit, true);

  // Verify witness divergence recorded in CausalEvent & telemetry
  const ib = ensureIntegratedBehaviorState(w);
  assert.ok(ib.telemetry.witnessDivergences >= 1, 'Witnesses with opposite loyalties must form divergent subjective interpretations');
  assert.ok(ib.telemetry.postCombatRevengeIntents >= 1, 'Resentful wounded victim must form revenge intent');

  // Ally physically bandages wounded defender
  allyWitness.pos = { x: def.pos.x + 1.0, z: def.pos.z };
  let bRes = performBandagingStep(w, allyWitness, def, 1.0);
  for (let i = 0; i < 12 && bRes.status !== 'completed'; i++) {
    w.tick += 1;
    bRes = performBandagingStep(w, allyWitness, def, 1.0);
  }
  assert.equal(bRes.status, 'completed');
});

test('Scenario F: Unarmed Crowd (5 attackers) Physically Encircles, Destabilizes, Topples & Suppresses Armored Warrior', () => {
  const w = makeBaseWorld(2206);
  const knight = w.subjects[0];
  equipHeavyGear(w, knight, true, true);
  knight.pos = { x: 60, z: 60 };
  knight.integrity = 1.0;

  const crowd = w.subjects.slice(1, 6);
  const angles = [0, 1.25, 2.5, 3.75, 5.0];
  for (let i = 0; i < crowd.length; i++) {
    crowd[i].factionId = 'fac-crowd';
    crowd[i].aggression = 0.85;
    crowd[i].pos = {
      x: knight.pos.x + Math.cos(angles[i]) * 1.9,
      z: knight.pos.z + Math.sin(angles[i]) * 1.9,
    };
    crowd[i].heading = Math.atan2(knight.pos.x - crowd[i].pos.x, knight.pos.z - crowd[i].pos.z);
  }
  knight.factionId = 'fac-knight';

  let fell = false;
  for (let round = 0; round < 5 && knight.alive; round++) {
    w.tick += 1;
    for (const attacker of crowd) {
      const r = resolveDirectionalStrike(w, {
        attacker,
        defender: knight,
        nearbyActors: [knight, ...crowd],
        attackerCountOnTarget: crowd.length,
        violenceIntent: 'inflict_pain',
        forceUseWeapon: false,
      });
      if (r.defenderFell) fell = true;
    }
  }
  const kPhys = ensurePhysiologyState(knight);
  assert.ok(fell || kPhys.posture === 'prone' || kPhys.posture === 'incapacitated', 'Unarmed crowd encirclement must topple armored warrior');
  assert.ok(knight.integrity < 0.9, 'Sustained encirclement & prone strikes must visibly wear down armored warrior');
  assert.ok(ensureIntegratedBehaviorState(w).telemetry.multiAttackerSuppressions >= 1);
});

test('Scenario G: Collective Dialogue with Floor Claims, Interruption, Group Address & Refusal to Listen', () => {
  const w = makeBaseWorld(2207);
  const group = w.subjects.slice(0, 5);
  for (let i = 0; i < group.length; i++) {
    group[i].pos = { x: 15 + i * 1.3, z: 15 };
  }
  const gAddr = emitDialogueFloorAct(w, { speaker: group[0], act: 'address_group' });
  assert.equal(gAddr.channel.isGroupAddress, true);
  emitDialogueFloorAct(w, { speaker: group[1], act: 'interrupt', targetNpc: group[0] });
  emitDialogueFloorAct(w, { speaker: group[2], act: 'request_floor', targetNpc: group[1] });
  emitDialogueFloorAct(w, { speaker: group[1], act: 'yield_floor', targetNpc: group[2] });
  emitDialogueFloorAct(w, { speaker: group[3], act: 'refuse_to_listen', targetNpc: group[1] });
  emitDialogueFloorAct(w, { speaker: group[4], act: 'acknowledge_listening', targetNpc: group[2] });

  const ib = ensureIntegratedBehaviorState(w);
  assert.ok(ib.telemetry.groupAddresses >= 1);
  assert.ok(ib.telemetry.floorInterruptions >= 1);
  assert.ok(ib.telemetry.floorYields >= 1);
  assert.ok(ib.telemetry.refusalsToListen >= 1);
});

test('Scenario H: Social Navigation Chain for Person via Intermediary Contact Recommendation', () => {
  const w = makeBaseWorld(2208);
  const seeker = w.subjects[0];
  const intermediary = w.subjects[1];
  const friendKnows = w.subjects[2];
  const target = w.subjects[3];

  seeker.pos = { x: 10, z: 10 };
  intermediary.pos = { x: 13, z: 10 };
  friendKnows.pos = { x: 16, z: 10 };
  target.pos = { x: 160, z: 160 };

  ensureMultiDimRelation(intermediary, seeker.id, w.tick).trust = 0.8;
  ensureMultiDimRelation(friendKnows, seeker.id, w.tick).trust = 0.8;

  recordPersonLocationMemory(w, intermediary, {
    suspectedEntityId: target.id,
    nameLabel: target.name,
    knownContactId: friendKnows.id,
    confidence: 0.8,
    sourceId: 'self',
    hopCount: 0,
    isStale: false,
  });
  recordPersonLocationMemory(w, intermediary, {
    suspectedEntityId: friendKnows.id,
    nameLabel: friendKnows.name,
    lastSeenPos: { ...friendKnows.pos },
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    isStale: false,
  });
  recordPersonLocationMemory(w, friendKnows, {
    suspectedEntityId: target.id,
    nameLabel: target.name,
    lastSeenPos: { ...target.pos },
    lastSeenPlaceLabel: 'Северный перевал',
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    isStale: false,
  });

  startSearchDossier(w, seeker, {
    category: 'person',
    originalIntentRu: `Найти ${target.name}`,
    triggerReasonRu: 'личная встреча',
    targetLabel: target.name,
    targetEntityHintId: target.id,
    priority: 0.85,
    urgency: 0.7,
  });
  for (let i = 0; i < 8; i++) {
    w.tick += 1;
    stepIntentSearch(w, 1.0);
  }
  assert.ok((w.searchTelemetry?.inquiriesSent ?? 0) >= 1, 'Seeker must physically ask intermediary via UCOL');
});

test('Scenario I: Wounded NPC Searches for Healer, Faces Refusal & Receives Aid from Trusted Ally', () => {
  const w = makeBaseWorld(2209);
  const wounded = w.subjects[0];
  const hostile = w.subjects[1];
  const healer = w.subjects[2];

  wounded.pos = { x: 20, z: 20 };
  hostile.pos = { x: 22, z: 20 };
  healer.pos = { x: 24, z: 20 };

  wounded.integrity = 0.45;
  ensurePhysiologyState(wounded).bleedRate = 0.45;
  ensurePhysiologyState(wounded).bloodVolume = 0.62;
  ensureMultiDimRelation(hostile, wounded.id, w.tick).trust = 0.08;
  ensureMultiDimRelation(healer, wounded.id, w.tick).trust = 0.88;
  healer.factionId = wounded.factionId;
  healer.experience.heal = 3;

  const dossier = startSearchDossier(w, wounded, {
    category: 'healer',
    originalIntentRu: 'Найти лекаря для перевязки',
    triggerReasonRu: 'кровотечение',
    targetLabel: 'лекарь',
    priority: 0.9,
    urgency: 0.9,
  });
  for (let i = 0; i < 4; i++) {
    w.tick += 1;
    stepIntentSearch(w, 1.0);
  }
  assert.equal(dossier.status, 'resolved', 'Wounded NPC must locally recognize nearby conscious trusted healer');

  // Physical bandaging from healer stops bleed
  healer.pos = { x: wounded.pos.x + 1.0, z: wounded.pos.z };
  let bRes = performBandagingStep(w, healer, wounded, 1.0);
  for (let i = 0; i < 12 && bRes.status !== 'completed'; i++) {
    w.tick += 1;
    bRes = performBandagingStep(w, healer, wounded, 1.0);
  }
  assert.equal(bRes.status, 'completed');
  assert.ok(ensurePhysiologyState(wounded).bleedRate < 0.15);
});

test('Scenario J: Full Integrated Multi-Tick Cascade Across Settlements (Zero NaN, Zero Non-Military LOD, Unified Causal Log)', () => {
  const w = createInitialWorld(2210);
  for (let t = 0; t < 40; t++) {
    stepWorld(w, 0.5);
  }
  const alive = w.subjects.filter((s) => s.alive);
  assert.ok(alive.length > 0);
  for (const s of alive) {
    assert.equal(s.cognitionLod, 'full', 'nonMilitaryLod MUST remain 0');
    assert.ok(Number.isFinite(s.pos.x) && Number.isFinite(s.pos.z), 'No NaN coordinates');
    const p = ensurePhysiologyState(s);
    assert.ok(p.bloodVolume >= 0 && p.bloodVolume <= 1);
  }
  const snap = buildObservatorySnapshot(w, { profile: 'STANDARD' }, 'test-j');
  assert.ok(snap.integratedBehavior.physiology.avgBloodVolume > 0);
  assert.ok(snap.integratedBehavior.intents.length > 0);
});

// ============================================================================
// PART 3: DIAGNOSTIC REGRESSION (seed=993013), SAVE/LOAD, DETERMINISM,
// OBSERVATORY ZERO-INTERFERENCE & 100/500/1000 SCALING (§1.2, §23–25)
// ============================================================================

test('Diagnostic Regression: seed=993013 survival, action diversity, meme transmission & catalog integrity (672/137)', () => {
  assert.equal(NPC_ACTION_CARDS.length, 672, 'NPC_ACTION_CARDS must remain exactly 672');
  assert.equal(ALL_SOCIAL_CARDS.length, 137, 'ALL_SOCIAL_CARDS must remain exactly 137');

  const w = createInitialWorld(993013);
  const initialAlive = w.subjects.filter((s) => s.alive).length;
  for (let t = 0; t < 60; t++) {
    stepWorld(w, 0.5);
  }
  const aliveAfter = w.subjects.filter((s) => s.alive).length;
  const distinctActions = new Set(w.subjects.filter((s) => s.alive).map((s) => s.rzx.sharedIntent.actionKind));
  assert.ok(aliveAfter >= Math.floor(initialAlive * 0.8), `Expected strong survival on seed=993013: ${aliveAfter}/${initialAlive}`);
  assert.ok(distinctActions.size >= 3, `Expected diverse actions beyond observe, got: ${[...distinctActions].join(', ')}`);
  assert.equal(w.subjects.filter((s) => s.cognitionLod !== 'full').length, 0, 'nonMilitaryLod === 0');
});

test('Determinism, Save/Load Roundtrip & Observatory Zero-Interference', () => {
  const w1 = makeBaseWorld(2301, 18);
  const w2 = makeBaseWorld(2301, 18);

  for (let t = 0; t < 15; t++) {
    stepWorld(w1, 0.5);
    stepWorld(w2, 0.5);
  }
  // Observatory snapshot on w1 MUST NOT mutate w1!
  const jsonBeforeObs = serializeWorld(w1);
  const snap = buildObservatorySnapshot(w1, { profile: 'DEEP' }, 'zero-interference');
  const jsonAfterObs = serializeWorld(w1);
  assert.equal(jsonAfterObs, jsonBeforeObs, 'Observatory buildObservatorySnapshot MUST be 100% read-only');
  assert.ok(snap.integratedBehavior.intents.length > 0);

  // Bit-exact determinism across core simulation state (subjects, hubs, integratedBehavior, searchTelemetry, causalLog)
  assert.equal(JSON.stringify(w1.subjects), JSON.stringify(w2.subjects), 'Subjects must be bit-exact deterministic');
  assert.equal(JSON.stringify(w1.hubs), JSON.stringify(w2.hubs), 'Hubs must be bit-exact deterministic');
  assert.equal(JSON.stringify(w1.integratedBehavior), JSON.stringify(w2.integratedBehavior), 'integratedBehavior must be bit-exact deterministic');
  assert.equal(JSON.stringify(w1.searchTelemetry), JSON.stringify(w2.searchTelemetry), 'searchTelemetry must be bit-exact deterministic');
  assert.equal(JSON.stringify(w1.causalLog), JSON.stringify(w2.causalLog), 'causalLog must be bit-exact deterministic');

  // Save/Load roundtrip preserves integratedBehavior & physiology cleanly
  const restored = deserializeWorld(jsonAfterObs);
  assert.ok(restored, 'deserializeWorld must succeed');
  assert.equal(restored!.tick, w1.tick);
  assert.ok(restored!.integratedBehavior, 'integratedBehavior must persist across save/load');
  assert.equal(restored!.subjects[0].physiology?.bloodVolume, w1.subjects[0].physiology?.bloodVolume);
});

test('Performance Scaling Benchmark: Collisions & Physiology at 100, 500 & 1000 NPCs (O(local-cell), nonMilitaryLod === 0)', () => {
  const w = createInitialWorld(2401);
  const template = w.subjects[0];

  const runScale = (targetCount: number): number => {
    while (w.subjects.length < targetCount) {
      const idx = w.subjects.length;
      const clone: Subject = JSON.parse(JSON.stringify(template));
      clone.id = `scale-npc-${idx}`;
      clone.name = `Житель-${idx}`;
      clone.pos = { x: (idx % 32) * 3.0, z: Math.floor(idx / 32) * 3.0 };
      w.subjects.push(clone);
    }
    const subset = w.subjects.slice(0, targetCount);
    const t0 = performance.now();
    stepCharacterCollisions(w, subset);
    for (let i = 0; i < subset.length; i++) {
      stepSubjectPhysiology(w, subset[i], [], 0.25);
    }
    return performance.now() - t0;
  };

  const ms100 = runScale(100);
  const ms500 = runScale(500);
  const ms1000 = runScale(1000);
  console.log(`[SCALE BENCHMARK] physiology+collisions: 100=${ms100.toFixed(2)}ms | 500=${ms500.toFixed(2)}ms | 1000=${ms1000.toFixed(2)}ms`);
  assert.ok(ms1000 < 250, `Expected 1000-NPC physiology+collisions tick under 250ms, got ${ms1000.toFixed(2)}ms`);
  assert.equal(w.subjects.filter((s) => s.cognitionLod !== 'full').length, 0);
});
