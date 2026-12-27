import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld as createWorld, deserializeWorld, launchExpedition, serializeWorld, stepWorld } from './world';
import { NPC_ACTION_CARDS } from './actionCards';
import {
  attemptReanimation,
  buildFactionEcologySnapshot,
  calculateDynamicExpeditionRange,
  compareObjectiveVsKnowledge,
  deliverNpcIntelToFaction,
  ensureFactionEcologyState,
  evaluateHumanCannibalismDecision,
  evaluateOrcPreyFeeding,
  FACTION_BASE_EXPEDITION_RANGE,
  performCorpseAction,
  proposeBattleChallenge,
  recordBattlefieldCasualty,
  recordNpcDirectObservation,
  registerCorpseFromDeath,
  resolveSettlementCaptureOrDestroy,
  respondToBattleChallenge,
  stepCorpseEcology,
  stepElvenCustodialControl,
  stepTerritorialDegradation,
} from './factionEcology';

test('Shared card catalog expanded with faction ecology, corpse & battlefield-challenge cards', () => {
  assert.ok(NPC_ACTION_CARDS.length >= 248, `expected >= 248 cards, got ${NPC_ACTION_CARDS.length}`);
  const hasBarrowCard = NPC_ACTION_CARDS.some((c) => c.name.includes('курган'));
  const hasCustodialCard = NPC_ACTION_CARDS.some((c) => c.worldEffect === 'custodial-action');
  const hasChallengeCard = NPC_ACTION_CARDS.some((c) => c.worldEffect === 'battlefield-challenge');
  assert.ok(hasBarrowCard && hasCustodialCard && hasChallengeCard);
});

test('Faction expedition range hierarchy: undead > orc > human > elf', () => {
  assert.ok(FACTION_BASE_EXPEDITION_RANGE.undead > FACTION_BASE_EXPEDITION_RANGE.orc);
  assert.ok(FACTION_BASE_EXPEDITION_RANGE.orc > FACTION_BASE_EXPEDITION_RANGE.human);
  assert.ok(FACTION_BASE_EXPEDITION_RANGE.human > FACTION_BASE_EXPEDITION_RANGE.elf);

  const w = createWorld(1001);
  ensureFactionEcologyState(w);
  const hub = w.hubs[0];
  hub.foundingSpecies = 'undead';
  const rUndead = calculateDynamicExpeditionRange(w, hub, 'corpse_recovery', w.subjects.slice(0, 2));
  hub.foundingSpecies = 'elf';
  const rElf = calculateDynamicExpeditionRange(w, hub, 'recon', w.subjects.slice(0, 2));
  assert.ok(rUndead > rElf * 2);
});

test('Human extreme cannibalism depends on starvation duration & norms (not food == 0 alone)', () => {
  const w = createWorld(1002);
  ensureFactionEcologyState(w);
  const hub = w.hubs[0];
  const s = w.subjects.find((x) => x.alive)!;
  hub.stores.grain = 0;
  hub.trophyMeat = 0;
  s.starvationTicks = 0;
  const early = evaluateHumanCannibalismDecision(w, s, hub);
  assert.equal(early.allow, false);

  s.starvationTicks = 220;
  s.energy = 0.05;
  s.rzx.limbic.threat = 0.95;
  s.rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.02;
  s.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation = 0.02;
  s.loyalty = 0.1;
  const extreme = evaluateHumanCannibalismDecision(w, s, hub);
  assert.equal(extreme.allow, true);
});

test('Undead barrows resist normal capture; captured living hubs degrade gradually into abandoned/ruins', () => {
  const w = createWorld(1003);
  ensureFactionEcologyState(w);
  const barrow = w.hubs[0];
  barrow.siteType = 'barrow';
  barrow.canCaptureNormally = false;
  barrow.factionId = 'faction-undead-test';

  const res = resolveSettlementCaptureOrDestroy(w, barrow, 'faction-player', 'human');
  assert.equal(res.outcome, 'blocked_barrow');
  assert.equal(barrow.factionId, 'faction-undead-test');

  const living = w.hubs[1];
  living.siteType = 'human-settlement';
  living.foundingSpecies = 'human';
  living.factionId = 'faction-player';
  w.factions.push({
    id: 'faction-undead-test',
    name: 'Хранители Кости',
    color: '#6e7e85',
    motto: 'test',
    hubIds: [],
    memberIds: [],
    control: 'autonomous',
    aggression: 0.4,
    cohesion: 0.8,
    loyaltyToPlayer: 0.1,
    grainHeld: 0,
    formedTick: 0,
    kills: 0,
    diplomacy: {},
    primarySpecies: 'undead',
  });
  const occ = resolveSettlementCaptureOrDestroy(w, living, 'faction-undead-test', 'undead');
  assert.equal(occ.outcome, 'occupied_degrading');
  assert.equal(living.lifecycleStatus, 'occupied');
  for (let i = 0; i < 20; i++) stepTerritorialDegradation(w);
  const afterStatus: string = living.lifecycleStatus ?? '';
  assert.ok(afterStatus === 'abandoned' || afterStatus === 'ruins');
});

test('Orcs destroy ordinary settlements into ruins and only occupy fortifications', () => {
  const w = createWorld(1004);
  ensureFactionEcologyState(w);
  const village = w.hubs.find((h) => h.kind !== 'keep' && h.kind !== 'rival-keep')!;
  village.siteType = 'human-settlement';
  village.isFortification = false;
  const r1 = resolveSettlementCaptureOrDestroy(w, village, 'orc-fac', 'orc');
  assert.equal(r1.outcome, 'destroyed_ruins');
  assert.equal(village.lifecycleStatus, 'ruins');

  const keep = w.hubs.find((h) => h.kind === 'keep' || h.kind === 'rival-keep')!;
  keep.siteType = 'castle';
  keep.isFortification = true;
  const r2 = resolveSettlementCaptureOrDestroy(w, keep, 'orc-fac', 'orc');
  assert.equal(r2.outcome, 'occupied_degrading');
  assert.equal(keep.lifecycleStatus, 'occupied');

  const orc = w.subjects.find((s) => s.alive)!;
  orc.energy = 0.35;
  orc.aggression = 0.8;
  orc.rzx.limbic.threat = 0.7;
  const feed = evaluateOrcPreyFeeding(w, orc, village);
  assert.ok(feed.action !== 'none');
});

test('Elves apply ELVEN_CUSTODIAL_CONTROL and escalate drift when compliance drops', () => {
  const w = createWorld(1005);
  ensureFactionEcologyState(w);
  const hub = w.hubs[1];
  const r = resolveSettlementCaptureOrDestroy(w, hub, 'elf-fac', 'elf', w.subjects[0].id);
  assert.equal(r.outcome, 'custodial');
  assert.equal(hub.custodialControl?.mode, 'ELVEN_CUSTODIAL_CONTROL');
  assert.equal(hub.custodialControl?.localCulturePreserved, true);

  // Drop loyalty & sever communication -> escalates toward destruction
  for (const s of w.subjects.filter((x) => x.homeHubId === hub.id)) s.loyalty = 0.05;
  hub.custodialControl!.curatorIds = [];
  hub.custodialControl!.lastContactTick = -999;
  for (let i = 0; i < 30; i++) stepElvenCustodialControl(w, hub);
  assert.ok(hub.custodialControl!.escalationStage !== 'stable');
});

test('Corpse lifecycle, cemeteries, battlefields, and necromancy preserve dead character ID & cost resources', () => {
  const w = createWorld(1006);
  ensureFactionEcologyState(w);
  const victim = w.subjects.find((s) => s.alive)!;
  const necromancer = w.subjects.find((s) => s.alive && s.id !== victim.id)!;
  necromancer.energy = 0.9;
  const necroHub = w.hubs.find((h) => h.id === necromancer.homeHubId)!;
  necroHub.stores.timber = 20;

  const corpse = registerCorpseFromDeath(w, victim, 'Схватка', necromancer.id, necromancer.factionId);
  assert.equal(victim.alive, false);
  assert.equal(victim.bodyId, corpse.id);
  assert.ok(victim.deathInfo);

  const bf = recordBattlefieldCasualty(w, corpse, ['fac-a', 'fac-b']);
  assert.ok(bf.corpseIds.includes(corpse.id));

  // Event-driven decomposition
  w.tick = 400;
  corpse.nextDecayCheckTick = 0;
  stepCorpseEcology(w);
  assert.equal(corpse.bodyState, 'DECOMPOSING');

  // Bury -> cemetery -> exhume
  const buried = performCorpseAction(w, corpse.id, 'establish_cemetery', necromancer);
  assert.equal(buried.ok, true);
  assert.ok((w.cemeteries?.length ?? 0) >= 1);
  assert.equal(corpse.bodyState, 'BURIED');
  const blocked = attemptReanimation(w, corpse.id, necromancer, 'skeleton');
  assert.equal(blocked.ok, false);

  performCorpseAction(w, corpse.id, 'exhume', necromancer);
  assert.notEqual(corpse.bodyState, 'BURIED');

  // Cost check: zero timber blocks necromancy (no free infinite revival!)
  necroHub.stores.timber = 0;
  const noCost = attemptReanimation(w, corpse.id, necromancer, 'skeleton');
  assert.equal(noCost.ok, false);
});

test('5-level local knowledge does NOT auto-sync scout discoveries to player or faction until delivered', () => {
  const w = createWorld(1007);
  ensureFactionEcologyState(w);
  const scout = w.subjects.find((s) => s.alive)!;
  const secretId = 'secret-barrow-99';
  recordNpcDirectObservation(w, scout, secretId, 'barrow', 'Тайный курган', { x: 2500, z: -2200 });

  assert.ok(scout.knowledge?.entries[secretId]);
  assert.equal(w.playerKnowledge?.entries[secretId], undefined);

  deliverNpcIntelToFaction(w, scout, 'faction-player', 'scout');
  assert.ok(w.playerKnowledge?.entries[secretId]);

  const cmp = compareObjectiveVsKnowledge(w, 'player');
  assert.ok(cmp.known.some((k) => k.objectId === secretId));
});

test('Battlefield challenge state machine supports propose -> counter -> accept', () => {
  const w = createWorld(1008);
  ensureFactionEcologyState(w);
  w.hubs[0].factionId = 'fac-a';
  w.hubs[1].factionId = 'fac-b';
  const ch = proposeBattleChallenge(w, w.hubs[0].id, w.hubs[1].id, { x: 400, z: 300 });
  assert.ok(ch);
  respondToBattleChallenge(w, ch!.id, 'counter', { x: 520, z: 240 });
  assert.equal(ch!.status, 'countered');
  respondToBattleChallenge(w, ch!.id, 'accept');
  assert.equal(ch!.status, 'accepted');
  assert.deepEqual(ch!.agreedPos, { x: 520, z: 240 });
});

test('Typed expeditions enforce duplicate suppression and non-colonizing missions never create settlements', () => {
  const w = createWorld(1009);
  ensureFactionEcologyState(w);
  const origin = w.hubs[0];
  const initialHubs = w.hubs.length;
  const e1 = launchExpedition(w, origin.id, { x: origin.pos.x + 200, z: origin.pos.z + 200 }, 'Разведка 1', undefined, 'autonomous', 'short', 'recon');
  const e2 = launchExpedition(w, origin.id, { x: origin.pos.x + 210, z: origin.pos.z + 210 }, 'Дубль разведки', undefined, 'autonomous', 'short', 'recon');
  assert.ok(e1);
  assert.equal(e2, null);
  assert.ok((w.suppressedDuplicateMissions ?? 0) >= 1);

  // Move members straight onto target and finish recon -> must NOT spawn a settlement!
  for (const id of e1!.memberIds) {
    const m = w.subjects.find((s) => s.id === id);
    if (m) m.pos = { ...e1!.targetPos };
  }
  e1!.status = 'building';
  e1!.progress = 0.99;
  stepWorld(w, 1.0);
  assert.equal(w.hubs.length, initialHubs);
});

test('Save/load roundtrip preserves ecology state and snapshot builder reports clean stats', () => {
  const w = createWorld(1010);
  ensureFactionEcologyState(w);
  const snap = buildFactionEcologySnapshot(w);
  assert.equal(snap.factions.length, 4);
  const loaded = deserializeWorld(serializeWorld(w));
  assert.ok(loaded);
  assert.ok(Array.isArray(loaded!.corpses));
  assert.ok(Array.isArray(loaded!.cemeteries));
  assert.ok(loaded!.playerKnowledge);
});
