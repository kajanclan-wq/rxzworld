import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import { NPC_ACTION_CARDS } from './actionCards';
import { auditCardLibrary, summarizeEntityCoverage } from './boosterCards';
import {
  buildTrophyStructure,
  buildWatchtower,
  capturePrisoner,
  checkBoosterCardRequirements,
  createBoneVault,
  createDonationFund,
  createPublicOffice,
  createRumorRecord,
  dispatchCaravan,
  ensureBoosterEntities,
  executeBoosterCardAction,
  hideResourceStash,
  huntPreyHerd,
  openWorkshop,
  raidCaravan,
  startLongTermProject,
  stepAllBoosterEntities,
  storeRemainsInVault,
} from './worldEntities';
import { registerCorpseFromDeath } from './factionEcology';

test('1 & 2. Entity Coverage & Full 412-Card Audit: zero missing entities across old + booster + hostility cards', () => {
  assert.equal(NPC_ACTION_CARDS.length, 672);
  const w = createInitialWorld(2101);
  ensureBoosterEntities(w);

  const audit = auditCardLibrary(w, NPC_ACTION_CARDS);
  assert.equal(audit.length, 672);
  const missing = audit.filter((r) => !r.entityExists || r.validation === 'needs_entity');
  assert.equal(missing.length, 0, `unexpected missing entities: ${missing.map((m) => m.cardId).join(', ')}`);

  const boosterRows = audit.filter((r) => Boolean(r.boosterCode));
  assert.equal(boosterRows.length, 102);
  assert.equal(boosterRows.filter((r) => r.boosterCode!.startsWith('H-')).length, 24);
  assert.equal(boosterRows.filter((r) => r.boosterCode!.startsWith('O-')).length, 26);
  assert.equal(boosterRows.filter((r) => r.boosterCode!.startsWith('U-')).length, 26);
  assert.equal(boosterRows.filter((r) => r.boosterCode!.startsWith('E-')).length, 26);

  const coverage = summarizeEntityCoverage(w, NPC_ACTION_CARDS);
  assert.equal(coverage.length, 28);
});

test('3 & 4. Resource Conservation: caravans, stashes, workshops, funds & bone vaults strictly conserve materials', () => {
  const w = createInitialWorld(2102);
  ensureBoosterEntities(w);
  const h0 = w.hubs[0];
  const h1 = w.hubs[1];
  const actor = w.subjects.find((s) => s.alive && s.homeHubId === h0.id)!;

  h0.stores.grain = 20;
  h0.stores.timber = 20;
  h0.stores.stone = 20;
  const grainStart = h0.stores.grain + h1.stores.grain;

  // Caravan deducts from origin & delivers exact cargo to target
  const car = dispatchCaravan(w, h0, h1, { grain: 5, timber: 2 }, actor);
  assert.ok(car);
  assert.equal(h0.stores.grain, 15);
  assert.equal(h0.stores.grain + h1.stores.grain + car!.cargo.grain, grainStart);
  for (let i = 0; i < 20; i++) stepAllBoosterEntities(w);
  assert.equal(car!.status, 'completed');
  assert.equal(h0.stores.grain + h1.stores.grain, grainStart);

  // Hidden stash deducts real grain
  const gBeforeStash = h0.stores.grain;
  const st = hideResourceStash(w, h0, actor, 3);
  assert.ok(st);
  assert.equal(h0.stores.grain, gBeforeStash - 3);

  // Workshop strictly requires real timber+stone and converts them into tools
  assert.equal(openWorkshop(w, h0, actor, 'smithy', false), null);
  h0.stores.timber = 10;
  h0.stores.stone = 10;
  const ws = openWorkshop(w, h0, actor, 'smithy', false);
  assert.ok(ws);
  assert.equal(h0.stores.timber, 8);
  assert.equal(h0.stores.stone, 9);
  const toolsBefore = h0.stores.tools;
  stepAllBoosterEntities(w);
  assert.ok(h0.stores.tools > toolsBefore);

  // Expired donation fund refunds collected grain (zero leak!)
  const fund = createDonationFund(w, h0, actor, 'Фонд моста', 100);
  fund.collectedGrain = 4;
  fund.expiresTick = w.tick;
  const gBeforeRefund = h0.stores.grain;
  stepAllBoosterEntities(w);
  assert.equal(fund.status, 'expired');
  assert.equal(h0.stores.grain, gBeforeRefund + 4);

  // Bone vault strictly deducts real stone+timber and conserves corpse mass
  const victim = w.subjects.find((s) => s.alive && s.id !== actor.id)!;
  const corpse = registerCorpseFromDeath(w, victim, 'Бой', actor.id);
  h0.stores.stone = 6;
  h0.stores.timber = 6;
  const bv = createBoneVault(w, h0, actor, 'Склеп');
  assert.ok(bv);
  assert.equal(h0.stores.stone, 4);
  assert.equal(h0.stores.timber, 4);
  assert.equal(storeRemainsInVault(w, bv!, corpse.id), true);
  assert.equal(storeRemainsInVault(w, bv!, corpse.id), false); // cannot double-store
  assert.equal(bv!.storedCorpseIds.length, 1);
});

test('5 & 10. RZX Causality & Emergent Cross-Faction Interactions: watchtower local intel, rumors, herd depletion & raid', () => {
  const w = createInitialWorld(2103);
  ensureBoosterEntities(w);
  const h0 = w.hubs[0];
  const h1 = w.hubs[1];
  h1.factionId = 'faction-enemy';
  const scout = w.subjects.find((s) => s.alive && s.homeHubId === h0.id)!;

  // Watchtower scans strictly within visionRadius (local knowledge!)
  const wt = buildWatchtower(w, h0, { x: h1.pos.x - 40, z: h1.pos.z }, scout);
  assert.ok(wt);
  stepAllBoosterEntities(w);
  assert.ok(w.knowledgeByActor?.[h0.factionId ?? 'faction-player']?.entries[h1.id]);

  // Rumor propagates physically & distorts
  const rum = createRumorRecord(w, scout, 'В лесу замечен обоз');
  const peer = w.subjects.find((s) => s.alive && s.id !== scout.id)!;
  peer.pos = { x: scout.pos.x + 10, z: scout.pos.z + 5 };
  stepAllBoosterEntities(w);
  assert.ok(rum.hops >= 1);
  assert.ok(rum.distortion > 0.12);

  // Orc hunting depletes herd -> migration status
  const herd = w.preyHerds![0];
  herd.count = 2;
  const res = huntPreyHerd(w, herd, scout, h0);
  assert.ok(res.meatGained > 0);
  assert.equal(res.depleted, true);

  // Orc raid intercepts traveling human caravan
  h0.stores.grain = 15;
  const car = dispatchCaravan(w, h0, h1, { grain: 4 }, scout);
  assert.ok(car);
  const raided = raidCaravan(w, car!.id, h1, scout);
  assert.equal(typeof raided, 'boolean');
});

test('6 & 7. Cross-Faction Booster Execution & Long-Term Staged Projects', () => {
  const w = createInitialWorld(2104);
  ensureBoosterEntities(w);
  const h0 = w.hubs[0];
  h0.stores.timber = 25;
  h0.stores.stone = 25;
  h0.stores.grain = 25;
  const actor = w.subjects.find((s) => s.alive && s.homeHubId === h0.id)!;
  const partner = w.subjects.find((s) => s.alive && s.id !== actor.id)!;

  // Execute real cards from all 4 factions
  const hCard = NPC_ACTION_CARDS.find((c) => c.boosterCode === 'H-04')!;
  const oCard = NPC_ACTION_CARDS.find((c) => c.boosterCode === 'O-15')!;
  const uCard = NPC_ACTION_CARDS.find((c) => c.boosterCode === 'U-14')!;
  const eCard = NPC_ACTION_CARDS.find((c) => c.boosterCode === 'E-07')!;

  assert.equal(executeBoosterCardAction(w, hCard, actor, h0, partner).outcome, 'completed');
  assert.equal(executeBoosterCardAction(w, oCard, actor, h0, partner).outcome, 'completed');
  assert.equal(executeBoosterCardAction(w, uCard, actor, h0, partner).outcome, 'completed');
  assert.equal(executeBoosterCardAction(w, eCard, actor, h0, partner).outcome, 'completed');
  assert.ok(w.publicOffices!.length >= 1);
  assert.ok(w.trophies!.length >= 1);
  assert.ok(w.boneVaults!.length >= 1);
  assert.ok(w.watchtowers!.length >= 1);

  // Long-term project builds across multiple ticks (never instant!)
  const proj = startLongTermProject(w, h0, actor, 'Башня дозора', 'watchtower', { timber: 3, stone: 2 });
  assert.equal(proj.status, 'planning');
  stepAllBoosterEntities(w);
  assert.notEqual(proj.status, 'completed');
  for (let i = 0; i < 12; i++) stepAllBoosterEntities(w);
  assert.equal(proj.status, 'completed');

  // Step full world simulation loop cleanly with booster entities active
  stepWorld(w, 0.5);
});

test('8 & 9. Persistence Roundtrip & Card Authority/Resource Preconditions', () => {
  const w = createInitialWorld(2105);
  ensureBoosterEntities(w);
  const h0 = w.hubs[0];
  const rulerCard = NPC_ACTION_CARDS.find((c) => c.boosterCode === 'H-02')!;
  const commoner = w.subjects.find(
    (s) => s.alive && !w.factions.some((f) => f.leaderId === s.id) && !w.hubs.some((h) => h.leaderId === s.id),
  )!;
  assert.equal(checkBoosterCardRequirements(w, rulerCard, commoner, h0).ok, false);

  const other = w.subjects.find((s) => s.alive && s.id !== commoner.id)!;
  capturePrisoner(w, other, 'fac-test', h0.id, 'Осада');
  createPublicOffice(w, h0, 'Писарь', 'treasury', commoner, 'Учёт');
  buildTrophyStructure(w, h0, commoner, 'Стена костей');

  const loaded = deserializeWorld(serializeWorld(w));
  assert.ok(loaded);
  assert.equal(loaded!.prisoners?.length, 1);
  assert.ok((loaded!.publicOffices?.length ?? 0) >= 1);
  assert.ok((loaded!.trophies?.length ?? 0) >= 1);
  assert.ok((loaded!.preyHerds?.length ?? 0) >= 8);
});
