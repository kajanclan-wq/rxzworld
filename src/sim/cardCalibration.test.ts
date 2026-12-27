import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld } from './world';
import { NPC_ACTION_CARDS, seedActionRepertoire } from './actionCards';
import { DECREE_CARDS } from './decreeCards';
import { classifyNpcSituation, evaluateUnifiedNpcCardScore } from './governance';
import { computeDynamicCardResonanceMultiplier, ensureFactionEcologyState } from './factionEcology';
import { computeFactionLeaderCardBoost } from './speciesHostility';

test('1. Repertoire equilibrium: universal cards are NOT starved out by forced faction slots', () => {
  for (const sp of ['human', 'orc', 'undead', 'elf'] as const) {
    const rep = seedActionRepertoire(`npc-${sp}-1`, 'рабочий', 4201, sp);
    const defs = rep.map((id) => NPC_ACTION_CARDS.find((c) => c.id === id)!).filter(Boolean);
    const univCount = defs.filter((c) => !c.factionProfile && !c.speciesReq && !c.hostilityCode).length;
    assert.ok(univCount >= 6, `Expected rich universal repertoire for ${sp}, got only ${univCount}/${defs.length}`);
  }
});

test('2. Category neutrality: faction leader policy gets 0.00 unconditional boost over universal policies', () => {
  const w = createInitialWorld(4202);
  w.playerSpecies = 'human';
  const ownPolicy = DECREE_CARDS.find((c) => c.factionProfile === 'human')!;
  const rivalPolicy = DECREE_CARDS.find((c) => c.factionProfile === 'orc')!;
  const univPolicy = DECREE_CARDS.find((c) => !c.factionProfile && !c.orgTradition && !c.speciesBonus && !c.speciesHostilityTags?.length)!;

  w.skirmishes = [];
  w.schismGroups = [];
  w.necromanticObjects = [];
  const ownBoost = computeFactionLeaderCardBoost(ownPolicy, w, 'player');
  const univBoost = computeFactionLeaderCardBoost(univPolicy, w, 'player');
  const rivalBoost = computeFactionLeaderCardBoost(rivalPolicy, w, 'player');

  assert.equal(ownBoost.boost, 0, 'Own-faction policy must NOT receive an unconditional bonus');
  assert.equal(univBoost.boost, 0, 'Universal policy starts on exact same 0.00 baseline');
  assert.ok(rivalBoost.boost < 0, 'Cross-doctrine rival policy remains appropriately less compatible');
});

test('3. Calm conditions: everyday universal cards beat unprovoked military/faction cards', () => {
  const w = createInitialWorld(4203);
  const hub = w.hubs[0];
  hub.stores.grain = 90;
  hub.stores.timber = 60;
  hub.stores.stone = 60;
  w.skirmishes = [];
  w.corpses = [];
  w.battlefields = [];

  for (const sp of ['human', 'elf', 'orc'] as const) {
    const npc = w.subjects.find((s) => s.alive)!;
    npc.species = sp;
    npc.energy = 0.85;
    // Ensure homogeneous calm context across nearby subjects
    for (const o of w.subjects) {
      o.species = sp;
    }
    const sit = classifyNpcSituation(w, npc, hub);
    assert.equal(sit, 'calm');

    const everyday = NPC_ACTION_CARDS.find((c) => !c.factionProfile && !c.speciesReq && c.category === 'craft')!;
    const milCard = NPC_ACTION_CARDS.find((c) => c.hostilityCode && c.factionProfile === sp && !c.isControlCard)!;

    const dynE = computeDynamicCardResonanceMultiplier(everyday, npc, w);
    const dynM = computeDynamicCardResonanceMultiplier(milCard, npc, w);
    const scoreE = evaluateUnifiedNpcCardScore(everyday, npc, hub, w, sit, dynE.mult, dynE.reason, 1, '');
    const scoreM = evaluateUnifiedNpcCardScore(milCard, npc, hub, w, sit, dynM.mult, dynM.reason, 0.25, '');

    assert.ok(
      scoreE.necessity > scoreM.necessity,
      `In calm ${sp} hub, everyday craft necessity (${scoreE.necessity}) must exceed unprovoked military (${scoreM.necessity})`,
    );
  }
});

test('4. Hunger: orc chooses food/hunting card over unrelated faction military card', () => {
  const w = createInitialWorld(4204);
  const hub = w.hubs[0];
  hub.stores.grain = 5;
  const orc = w.subjects.find((s) => s.alive)!;
  orc.species = 'orc';
  orc.energy = 0.22;
  const sit = classifyNpcSituation(w, orc, hub);
  assert.equal(sit, 'hunger');

  const foodCard = NPC_ACTION_CARDS.find((c) => c.worldEffect === 'rest-recover' || c.worldEffect === 'hunting-prey')!;
  const milCard = NPC_ACTION_CARDS.find((c) => c.hostilityCode && c.factionProfile === 'orc' && !c.isControlCard)!;

  const dynF = computeDynamicCardResonanceMultiplier(foodCard, orc, w);
  const dynM = computeDynamicCardResonanceMultiplier(milCard, orc, w);
  const sF = evaluateUnifiedNpcCardScore(foodCard, orc, hub, w, sit, dynF.mult, dynF.reason, 1, '');
  const sM = evaluateUnifiedNpcCardScore(milCard, orc, hub, w, sit, dynM.mult, dynM.reason, 0.25, '');

  assert.ok(sF.necessity > sM.necessity, 'Hungry orc necessity must strongly favor food/rest over military');
});

test('5. Undead at battlefield: specialized corpse/recovery card rises via necessity, not static bias', () => {
  const w = createInitialWorld(4205);
  ensureFactionEcologyState(w);
  const hub = w.hubs[0];
  const undead = w.subjects.find((s) => s.alive)!;
  undead.species = 'undead';
  undead.energy = 0.8;
  undead.homeHubId = hub.id;
  w.corpses = [
    {
      id: 'c-test-1',
      characterId: 'x1',
      characterName: 'Павший',
      formerFactionId: 'faction-player',
      species: 'human',
      pos: { x: undead.pos.x + 12, z: undead.pos.z },
      deathTick: w.tick,
      causeOfDeath: 'combat',
      bodyState: 'FRESH_CORPSE',
      integrity: 1,
      boneQuality: 1,
      fleshAmount: 1,
      lastStateChangeTick: w.tick,
      nextDecayCheckTick: w.tick + 100,
      history: [],
    },
  ];
  const sit = classifyNpcSituation(w, undead, hub);
  assert.equal(sit, 'battlefield');

  const corpseCard = NPC_ACTION_CARDS.find((c) => c.speciesReq === 'undead' && c.corpseAction)!;
  const calmCard = NPC_ACTION_CARDS.find((c) => !c.factionProfile && !c.speciesReq && c.category === 'leisure')!;
  const dynC = computeDynamicCardResonanceMultiplier(corpseCard, undead, w);
  const dynL = computeDynamicCardResonanceMultiplier(calmCard, undead, w);
  const sC = evaluateUnifiedNpcCardScore(corpseCard, undead, hub, w, sit, dynC.mult, dynC.reason, 1, '');
  const sL = evaluateUnifiedNpcCardScore(calmCard, undead, hub, w, sit, dynL.mult, dynL.reason, 1, '');

  assert.ok(sC.necessity > sL.necessity, 'Undead near fresh corpse must prioritize specialized corpse action');
});

test('6. Multi-seed simulation preserves both universal and faction selections with full 4-layer funnel stats', () => {
  let totalUniv = 0;
  let totalFac = 0;
  let totalAvail = 0;
  let totalConsidered = 0;

  for (const seed of [1001, 2002]) {
    const w = createInitialWorld(seed);
    ensureFactionEcologyState(w);
    for (let i = 0; i < 60; i++) stepWorld(w, 0.25);

    const st = w.cardStats!;
    totalUniv += st.universalSelections;
    totalFac += st.factionSpecificSelections;
    totalAvail += (st.availableUniversalTotal ?? 0) + (st.availableFactionTotal ?? 0);
    totalConsidered += (st.consideredUniversalTotal ?? 0) + (st.consideredFactionTotal ?? 0);
  }

  const totalSel = totalUniv + totalFac;
  assert.ok(totalSel > 0, 'Expected autonomous card selections across multi-seed run');
  assert.ok(totalUniv > 0, 'Universal cards must actively participate across multi-seed simulation');
  assert.ok(totalAvail >= totalSel, 'Available count funnel must exceed or equal selected count');
  assert.ok(totalConsidered >= totalSel, 'Considered count funnel must exceed or equal selected count');
  // Ensure faction cards do NOT monopolize 95%+ of all life
  assert.ok(totalFac / totalSel < 0.85, `Faction cards still monopolizing simulation: ${Math.round((totalFac / totalSel) * 100)}%`);
});

test('7. Variety decay discourages constant single-card repetition', () => {
  const w = createInitialWorld(4207);
  const hub = w.hubs[0];
  const npc = w.subjects.find((s) => s.alive)!;
  const card = NPC_ACTION_CARDS.find((c) => !c.factionProfile && !c.speciesReq && c.category === 'social')!;
  const sit = classifyNpcSituation(w, npc, hub);

  npc.lastActionCardId = undefined;
  const fresh = evaluateUnifiedNpcCardScore(card, npc, hub, w, sit, 1, '', 1, '');
  npc.lastActionCardId = card.id;
  const repeat = evaluateUnifiedNpcCardScore(card, npc, hub, w, sit, 1, '', 1, '');

  assert.ok(fresh.variety > repeat.variety, 'Recently executed card must have lower variety score than fresh card');
});
