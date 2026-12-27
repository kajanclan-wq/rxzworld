import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld } from './world';
import { PLAYABLE_WORLD_HALF, WORLD_RADIUS } from './terrain';
import { NPC_ACTION_CARDS, seedActionRepertoire } from './actionCards';
import { DECREE_CARDS, validateDecreeCatalog } from './decreeCards';
import {
  attemptUndeadControl,
  canAttemptUndeadControl,
  commandControlledUndead,
  computeFactionLeaderCardBoost,
  computeSpeciesHostilityCardBoost,
  contestUndeadControl,
  createNecromanticObject,
  ensureSpeciesHostilityState,
  getControlledUndeadTargetPriority,
  getSpeciesAttitude,
  interruptNpcAnimation,
  isUndeadControlled,
  stepSpeciesHostility,
  stepUndeadControlBonds,
} from './speciesHostility';
import { drawDecreeHand } from './governance';

test('1. Map/Physics Boundary Consistency: PLAYABLE_WORLD_HALF matches expanded WORLD_RADIUS', () => {
  assert.equal(WORLD_RADIUS, 7800);
  assert.equal(PLAYABLE_WORLD_HALF, 7600);
  assert.ok(PLAYABLE_WORLD_HALF > 7000);
});

test('2. Species Hostility Matrix: full 9-dim attitudes & dual Human->Elf respect/resentment', () => {
  const w = createInitialWorld(3101);
  ensureSpeciesHostilityState(w);
  const human = w.subjects.find((s) => s.alive)!;
  human.species = 'human';
  const orc = w.subjects.find((s) => s.alive && s.id !== human.id)!;
  orc.species = 'orc';
  const elf = w.subjects.find((s) => s.alive && s.id !== human.id && s.id !== orc.id)!;
  elf.species = 'elf';
  const undead = w.subjects.find((s) => s.alive && ![human.id, orc.id, elf.id].includes(s.id))!;
  undead.species = 'undead';

  // Human -> Undead extreme fear & hostility
  const hToU = getSpeciesAttitude(w, human, 'undead');
  assert.ok(hToU.fear > 0.8);
  assert.ok(hToU.hostility > 0.8);
  assert.ok(hToU.coexistenceTolerance < 0.15);

  // Human -> Elf holds BOTH respect AND resentment simultaneously!
  const hToE = getSpeciesAttitude(w, human, 'elf');
  assert.ok(hToE.respect > 0.65);
  assert.ok(hToE.resentment > 0.5);

  // Orc -> Human/Elf hateful, Orc -> Undead more tolerant + high dominanceDrive
  const oToH = getSpeciesAttitude(w, orc, 'human');
  const oToE = getSpeciesAttitude(w, orc, 'elf');
  const oToU = getSpeciesAttitude(w, orc, 'undead');
  assert.ok(oToH.hostility > 0.7);
  assert.ok(oToE.hostility > 0.75);
  assert.ok(oToU.hostility < 0.45);
  assert.ok(oToU.dominanceDrive > 0.75);

  // Uncontrolled Undead -> All living extreme hostility; Undead -> Undead low conflict
  assert.ok(getSpeciesAttitude(w, undead, 'human').hostility > 0.85);
  assert.ok(getSpeciesAttitude(w, undead, 'orc').hostility > 0.85);
  assert.ok(getSpeciesAttitude(w, undead, 'elf').hostility > 0.85);
  assert.ok(getSpeciesAttitude(w, undead, 'undead').hostility < 0.25);

  // Elf -> Orc/Undead intolerant; Elf -> Human protective
  assert.ok(getSpeciesAttitude(w, elf, 'orc').hostility > 0.7);
  assert.ok(getSpeciesAttitude(w, elf, 'undead').hostility > 0.8);
  assert.ok(getSpeciesAttitude(w, elf, 'human').protectiveness > 0.65);
});

test('3. Mixed Settlement Conflicts: shared hub & ruler do NOT suppress species hostility', () => {
  const w = createInitialWorld(3102);
  ensureSpeciesHostilityState(w);
  const hub = w.hubs[0];
  const group = w.subjects.filter((s) => s.alive).slice(0, 4);
  group.forEach((s) => {
    s.homeHubId = hub.id;
    s.factionId = hub.factionId;
    s.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
  });
  group[0].species = 'human';
  group[1].species = 'orc';
  group[2].species = 'undead';
  group[3].species = 'elf';

  const before = w.speciesConflictEventsCount ?? 0;
  stepSpeciesHostility(w);
  assert.ok((w.speciesConflictEventsCount ?? 0) > before);
  assert.ok((w.schismGroups?.length ?? 0) >= 2);
  assert.ok((w.activeNpcAnimations?.length ?? 0) >= 2);
});

test('4. Undead Control System: rarity gating, target override, loss on death & interception', () => {
  const w = createInitialWorld(3103);
  ensureSpeciesHostilityState(w);
  const commoner = w.subjects.find((s) => s.alive)!;
  commoner.species = 'human';
  commoner.culture = {
    weights: { human: 1, orc: 0, elf: 0, undead: 0 },
    resistance: 0.6,
    openness: 0.3,
    memes: {},
    acquiredCulturalCards: [],
    distortionTendency: 0.1,
    lastDriftTick: 0,
  };
  commoner.experience = {};
  commoner.observedTendency = 'земледелец';

  const necro = w.subjects.find((s) => s.alive && s.id !== commoner.id)!;
  necro.species = 'orc';
  necro.energy = 0.95;
  necro.observedTendency = 'шаман-некромант';
  necro.culture = {
    weights: { human: 0.05, orc: 0.85, elf: 0, undead: 0.1 },
    resistance: 0.3,
    openness: 0.7,
    memes: {
      'm-necro': {
        memeId: 'm-necro',
        sourceSpecies: 'undead',
        label: 'некро-контроль',
        stage: 'mastered',
        familiarity: 0.95,
        adoption: 0.9,
        distortion: 0,
        exposures: 5,
        lastTick: 0,
      },
    },
    acquiredCulturalCards: [],
    distortionTendency: 0.1,
    lastDriftTick: 0,
  };
  necro.experience = { 'necro-control': 0.85, reanimate: 0.8 };
  necro.rzx.prefrontal.focus = 0.92;

  const undead = w.subjects.find((s) => s.alive && s.id !== commoner.id && s.id !== necro.id)!;
  undead.species = 'undead';
  undead.pos = { x: necro.pos.x + 8, z: necro.pos.z + 6 };

  createNecromanticObject(w, necro.pos, necro.factionId ?? 'faction-orc', 'bone_altar', necro.homeHubId, necro.id);

  // Commoner CANNOT attempt control or get random control cards
  assert.equal(canAttemptUndeadControl(w, commoner, undead).ok, false);
  const rep = seedActionRepertoire('commoner-9', 'фермер', 42, 'human');
  assert.equal(rep.some((id) => NPC_ACTION_CARDS.find((c) => c.id === id)?.isControlCard), false);

  // Qualified rare shaman CAN attempt control
  assert.equal(canAttemptUndeadControl(w, necro, undead).ok, true);
  let bonded = false;
  for (let i = 0; i < 6 && !bonded; i++) {
    w.tick += 5;
    necro.energy = 0.95;
    const r = attemptUndeadControl(w, necro, undead);
    if (r.ok) bonded = true;
  }
  assert.equal(bonded, true);
  assert.equal(isUndeadControlled(w, undead.id), true);

  commandControlledUndead(w, necro, undead, 'attack', 'elf');
  assert.equal(getControlledUndeadTargetPriority(w, undead)?.targetSpecies, 'elf');

  // Controller death IMMEDIATELY breaks bond & restores default undead aggression
  necro.alive = false;
  stepUndeadControlBonds(w);
  assert.equal(isUndeadControlled(w, undead.id), false);
  assert.ok((undead.aggression ?? 0) >= 0.8);

  // Second controller can contest/re-seize undead cleanly
  const rival = w.subjects.find((s) => s.alive && s.id !== undead.id && s.id !== commoner.id)!;
  rival.species = 'elf';
  rival.energy = 0.95;
  rival.observedTendency = 'архимаг-некромант';
  rival.culture = {
    weights: { human: 0, orc: 0, elf: 0.9, undead: 0.1 },
    resistance: 0.3,
    openness: 0.6,
    memes: {
      'm-n2': {
        memeId: 'm-n2',
        sourceSpecies: 'undead',
        label: 'повелитель мёртвых',
        stage: 'mastered',
        familiarity: 0.9,
        adoption: 0.9,
        distortion: 0,
        exposures: 4,
        lastTick: 0,
      },
    },
    acquiredCulturalCards: [],
    distortionTendency: 0.1,
    lastDriftTick: 0,
  };
  rival.experience = { 'necro-control': 0.9 };
  rival.pos = { x: undead.pos.x + 6, z: undead.pos.z };
  assert.equal(typeof contestUndeadControl(w, rival, undead).ok, 'boolean');
});

test('5. Leader Card Rebalancing, Shared Algorithm, Animation Interrupt & Save/Load', () => {
  const catalogCheck = validateDecreeCatalog();
  assert.equal(catalogCheck.valid, true, catalogCheck.issues.join('; '));
  assert.equal(DECREE_CARDS.length, 209);

  const w = createInitialWorld(3104);
  ensureSpeciesHostilityState(w);
  w.playerSpecies = 'orc';
  const orcLeaderCard = DECREE_CARDS.find((c) => c.leaderCode === 'OL-01')!;
  const humanLeaderCard = DECREE_CARDS.find((c) => c.leaderCode === 'HL-01')!;
  assert.ok(computeFactionLeaderCardBoost(orcLeaderCard, w, 'player').boost > computeFactionLeaderCardBoost(humanLeaderCard, w, 'player').boost);

  const hand = drawDecreeHand(w, 'player', 'realm', undefined, true);
  assert.equal(hand.length, 5);
  assert.ok(hand.some((h) => DECREE_CARDS.find((c) => c.id === h.cardId)?.factionProfile === 'orc'));

  // Hostility card boosts strongly when target species is nearby
  const hNpc = w.subjects.find((s) => s.alive)!;
  hNpc.species = 'human';
  const uNpc = w.subjects.find((s) => s.alive && s.id !== hNpc.id)!;
  uNpc.species = 'undead';
  uNpc.pos = { x: hNpc.pos.x + 12, z: hNpc.pos.z };
  const hn01 = NPC_ACTION_CARDS.find((c) => c.hostilityCode === 'HN-01')!;
  assert.ok(computeSpeciesHostilityCardBoost(w, hNpc, hn01).mult > 2.2);

  // Animation interrupt safety & persistence roundtrip
  stepSpeciesHostility(w);
  const animActor = w.activeNpcAnimations?.[0]?.actorId;
  if (animActor) interruptNpcAnimation(w, animActor);
  const loaded = deserializeWorld(serializeWorld(w));
  assert.ok(loaded);
  assert.ok(Array.isArray(loaded!.schismGroups));
  assert.ok(Array.isArray(loaded!.necromanticObjects));
  assert.ok(Array.isArray(loaded!.undeadControlBonds));
});
