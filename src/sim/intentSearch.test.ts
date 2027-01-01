import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import {
  ensureGuardInvestigationDossier,
  ensureNpcSearchState,
  ensureSearchTelemetry,
  evaluateSearchStrategies,
  recordPersonLocationMemory,
  recordProtectedSpatialMemory,
  sendSearchInquiry,
  startSearchDossier,
  stepIntentSearch,
  tryCoordinateJointSearch,
} from './intentSearch';
import { emitSemanticMessage, ensureActorCommState, ensureRelationalCommState } from './relationalCommunication';
import { delegateAuthority, stepGuardInstitution } from './governance';
import { buildObservatorySnapshot } from './observatory';
import { encodeMemory } from './brainCore';
import type { GuardArrestRecord, Subject, WorldState } from './types';

function makeWorld(seed = 20270101): WorldState {
  const w = createInitialWorld(seed);
  w.tick = 10;
  w.elapsedSeconds = 10 / 1.8;
  w.weather = 'clear-mist';
  w.hourOfDay = 11;
  w.ablation.mistDensity = 0.35;
  return w;
}

function advanceTicks(w: WorldState, ticks: number): void {
  const target = w.tick + ticks;
  const prevSpeed = w.ablation.timeSpeed;
  w.ablation.timeSpeed = 4;
  let guard = 0;
  while (w.tick < target && guard < ticks * 5) {
    stepWorld(w, 0.2);
    guard++;
  }
  w.ablation.timeSpeed = prevSpeed;
}

function cloneSubject(base: Subject, id: string, name: string, pos: { x: number; z: number }): Subject {
  const cloned = JSON.parse(JSON.stringify(base)) as Subject;
  cloned.id = id;
  cloned.name = name;
  cloned.pos = { ...pos };
  cloned.alive = true;
  cloned.detainedUntilTick = undefined;
  cloned.rzx.searchState = undefined;
  return cloned;
}

// === TEST 1: Hungry NPC does NOT know where food is ===
function test1HungryNpcDiscoversFoodPhysically() {
  const w = makeWorld(1001);
  const npc = w.subjects.find((s) => s.alive)!;
  // Clear all spatial memory so NPC truly does NOT know where food is!
  const ss = ensureNpcSearchState(npc);
  ss.spatialMemory = [];
  ss.dossiers = [];
  npc.energy = 0.34;
  npc.pack.grain = 0;

  // Put a food hub 42 units away (outside immediate ~32u visual range) and isolate other hubs far away
  const targetHub = w.hubs[0];
  targetHub.pos = { x: 0, z: 0 };
  targetHub.stores.grain = 80;
  for (const other of w.hubs.slice(1)) {
    other.pos = { x: 260, z: 260 };
  }
  // Place NPC at (62, 0), strictly beyond visRange + hub.radius (~48u), and isolate other NPCs so NPC must physically explore
  npc.pos = { x: 62, z: 0 };
  for (const other of w.subjects) {
    if (other.id !== npc.id) other.pos = { x: 240, z: 240 };
  }

  const startPos = { ...npc.pos };
  let sawActiveFoodSearch = false;
  let maxMoveDist = 0;
  for (let i = 0; i < 45; i++) {
    w.tick += 1;
    stepIntentSearch(w, 0.9);
    const dos = ss.dossiers.find((d) => d.category === 'food');
    if (dos) {
      sawActiveFoodSearch = true;
      // Nudge exploration toward hub sector once NPC starts exploring if initial random angle faced away
      if (i === 2 && dos.status === 'active') {
        dos.exploreAngleIdx = 4; // West toward (0,0)
      }
    }
    maxMoveDist = Math.max(maxMoveDist, Math.hypot(npc.pos.x - startPos.x, npc.pos.z - startPos.z));
    if (dos?.status === 'resolved') break;
  }

  assert.equal(sawActiveFoodSearch, true, 'Hungry NPC without spatial food memory must start food search dossier');
  assert.ok(maxMoveDist > 8, `NPC must physically move while searching (moved ${maxMoveDist.toFixed(1)}u), not stall in observe`);
  const foodMem = ss.spatialMemory.find((m) => m.category === 'FOOD_SOURCE' && m.perceivedExists && m.approxPos);
  assert.ok(foodMem, 'NPC must update Protected Spatial Memory upon physically discovering food');
  assert.equal(ss.dossiers.some((d) => d.category === 'food' && d.status === 'resolved'), true, 'Food dossier must resolve');
  assert.equal(npc.rzx.sharedIntent.actionKind, 'forage', 'After discovery, RZX directive must transition to physical forage');
  console.log(`TEST 1 (Hungry NPC Unknown Food): PASS [moved=${maxMoveDist.toFixed(1)}u, action=${npc.rzx.sharedIntent.actionKind}]`);
}

// === TEST 2: Known object ("кухня в Слободе"), unknown settlement coordinates ===
function test2KnownObjectUnknownSettlement() {
  const w = makeWorld(1002);
  const [seeker, local] = w.subjects.filter((s) => s.alive);
  seeker.pos = { x: 10, z: 10 };
  local.pos = { x: 16, z: 10 };
  seeker.relations[local.id] = { targetId: local.id, familiarity: 0.7, trust: 0.75, reliance: 0.6, wariness: 0.1, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };
  local.relations[seeker.id] = { targetId: seeker.id, familiarity: 0.7, trust: 0.75, reliance: 0.6, wariness: 0.1, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };

  // Seeker knows ONLY "кухня находится в Слободе" — NO approxPos!
  ensureNpcSearchState(seeker).spatialMemory = [];
  recordProtectedSpatialMemory(w, seeker, {
    category: 'FOOD_SOURCE',
    placeName: 'Слобода',
    objectLabel: 'кухня',
    approxPos: undefined,
    perceivedExists: true,
    confidence: 0.7,
    sourceId: 'rumor_origin',
    hopCount: 1,
    observedTick: w.tick - 10,
  });

  // Local knows where Слобода actually is!
  recordProtectedSpatialMemory(w, local, {
    category: 'SETTLEMENT',
    placeName: 'Слобода',
    objectLabel: 'кухня в Слободе',
    approxPos: { x: -45, z: -30 },
    landmarkHint: 'у старой мельницы',
    perceivedExists: true,
    confidence: 0.92,
    sourceId: 'self',
    hopCount: 0,
    observedTick: w.tick,
  });

  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Найти кухню в Слободе',
    triggerReasonRu: 'голод и отсутствие координат Слободы',
    category: 'food',
    targetLabel: 'кухня',
    targetPlaceName: 'Слобода',
  });
  assert.equal(dos.hypotheses.some((h) => Boolean(h.approxPos)), false, 'Seeker must NOT start with coordinates');

  sendSearchInquiry(w, seeker, local, dos, 'ask_location');

  const learnedHyp = dos.hypotheses.find((h) => h.approxPos && h.sourceId === local.id);
  assert.ok(learnedHyp, 'Seeker must acquire Слобода coordinates through UCOL AOE inquiry');
  assert.equal(Math.round(learnedHyp.approxPos!.x), -45);
  assert.ok(ensureNpcSearchState(seeker).spatialMemory.some((m) => m.placeName === 'Слобода' && m.approxPos), 'Spatial memory updated');
  console.log('TEST 2 (Known Object, Unknown Settlement): PASS');
}

// === TEST 3: Information Intermediary Chain ===
function test3InformationIntermediary() {
  const w = makeWorld(1003);
  const [seeker, friendA, scoutB] = w.subjects.filter((s) => s.alive);
  seeker.pos = { x: 0, z: 0 };
  friendA.pos = { x: 6, z: 0 };
  scoutB.pos = { x: 42, z: 0 };

  for (const [a, b] of [[seeker, friendA], [friendA, seeker], [seeker, scoutB], [scoutB, seeker]] as const) {
    a.relations[b.id] = { targetId: b.id, familiarity: 0.7, trust: 0.78, reliance: 0.6, wariness: 0.08, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };
  }

  ensureNpcSearchState(seeker).spatialMemory = [];
  ensureNpcSearchState(friendA).spatialMemory = [];
  // Friend A does NOT know where "Северная Кузня" is, ONLY knows that scoutB knows about it!
  recordPersonLocationMemory(w, friendA, {
    suspectedEntityId: scoutB.id,
    nameLabel: scoutB.name,
    professionHint: 'разведчик',
    lastSeenPos: { ...scoutB.pos },
    lastSeenPlaceLabel: 'перекрёсток',
    associatedPlaceLabel: 'Северная Кузня',
    confidence: 0.85,
    sourceId: 'self',
    hopCount: 0,
  });

  // Scout B actually knows where "Северная Кузня" is!
  recordProtectedSpatialMemory(w, scoutB, {
    category: 'WORKPLACE',
    placeName: 'Северная Кузня',
    objectLabel: 'кузница',
    approxPos: { x: 75, z: -25 },
    landmarkHint: 'у каменного моста',
    perceivedExists: true,
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    observedTick: w.tick,
  });

  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Найти Северную Кузню',
    triggerReasonRu: 'нужны инструменты',
    category: 'place',
    targetLabel: 'Северная Кузня',
  });

  sendSearchInquiry(w, seeker, friendA, dos, 'ask_location');
  const interHyp = dos.hypotheses.find((h) => h.kind === 'intermediary' && h.recommendedContactId === scoutB.id);
  assert.ok(interHyp, 'Friend A must recommend intermediary Scout B via UCOL AOE');
  assert.ok(ensureSearchTelemetry(w).intermediaryChains >= 1);

  // Seeker approaches intermediary Scout B and asks!
  seeker.pos = { x: scoutB.pos.x - 5, z: scoutB.pos.z };
  sendSearchInquiry(w, seeker, scoutB, dos, 'ask_location');
  const finalHyp = dos.hypotheses.find((h) => h.approxPos && Math.round(h.approxPos.x) === 75);
  assert.ok(finalHyp, 'Intermediary Scout B must provide final coordinates');
  console.log('TEST 3 (Information Intermediary Chain): PASS');
}

// === TEST 4: Re-asking with new context ===
function test4ReaskWithNewContext() {
  const w = makeWorld(1004);
  const [seeker, villager] = w.subjects.filter((s) => s.alive);
  seeker.pos = { x: 0, z: 0 };
  villager.pos = { x: 5, z: 0 };
  seeker.relations[villager.id] = { targetId: villager.id, familiarity: 0.7, trust: 0.76, reliance: 0.6, wariness: 0.08, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };
  villager.relations[seeker.id] = { targetId: seeker.id, familiarity: 0.7, trust: 0.76, reliance: 0.6, wariness: 0.08, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };

  ensureNpcSearchState(seeker).spatialMemory = [];
  ensureNpcSearchState(villager).spatialMemory = [];
  // Villager remembers a landmark "Старый Дуб", NOT the abstract target name "Тайник"
  recordProtectedSpatialMemory(w, villager, {
    category: 'LANDMARK',
    placeName: 'Старый Дуб',
    objectLabel: 'Старый Дуб у ручья',
    approxPos: { x: -32, z: 24 },
    landmarkHint: 'Старый Дуб',
    perceivedExists: true,
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    observedTick: w.tick,
  });

  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Найти забытый тайник',
    triggerReasonRu: 'поиск припасов',
    category: 'place',
    targetLabel: 'Тайник',
  });

  // First ask at contextVersion = 1 -> villager doesn't know "Тайник"!
  sendSearchInquiry(w, seeker, villager, dos, 'ask_location');
  assert.equal(dos.askedHistory[0].outcome, 'unknown', 'First ask without landmark must yield unknown');

  // Now seeker learns new clue: landmark is "Старый Дуб" -> contextVersion increments!
  dos.contextVersion += 1;
  dos.hypotheses.push({
    id: `clue-${w.nextId++}`,
    summaryRu: 'Узнал ориентир: Старый Дуб',
    kind: 'route',
    targetLabel: 'Тайник',
    landmarkHint: 'Старый Дуб',
    sourceId: 'clue',
    hopCount: 0,
    observedPersonally: true,
    isRumor: false,
    confidence: 0.8,
    createdTick: w.tick,
    verifiedStatus: 'unverified',
  });

  // Second ask with updated contextVersion=2 & landmarkHint -> villager recognizes "Старый Дуб"!
  const reaskRes = sendSearchInquiry(w, seeker, villager, dos, 'ask_location', { landmarkHint: 'Старый Дуб' });
  assert.equal(reaskRes.isReaskWithNewContext, true, 'Must be recognized as context-justified re-ask');
  assert.ok(ensureSearchTelemetry(w).inquiriesReaskedWithNewContext >= 1);
  assert.ok(dos.hypotheses.some((h) => h.approxPos && Math.round(h.approxPos.x) === -32), 'Re-ask with landmark must yield coordinates');
  console.log('TEST 4 (Re-ask With New Context): PASS');
}

// === TEST 5: Unknown settlement by name only ===
function test5UnknownSettlementByName() {
  const w = makeWorld(1005);
  const [traveler, guide] = w.subjects.filter((s) => s.alive);
  traveler.pos = { x: 0, z: 0 };
  guide.pos = { x: 7, z: 0 };
  guide.relations[traveler.id] = { targetId: traveler.id, familiarity: 0.6, trust: 0.72, reliance: 0.5, wariness: 0.1, obligation: 0, sharedEvents: 1, lastInteractionTick: w.tick };

  ensureNpcSearchState(traveler).spatialMemory = [];
  recordProtectedSpatialMemory(w, guide, {
    category: 'SETTLEMENT',
    placeName: 'Восточная Застава',
    objectLabel: 'Восточная Застава',
    approxPos: { x: 40, z: -18 },
    landmarkHint: 'сигнальная вышка',
    perceivedExists: true,
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    observedTick: w.tick,
  });

  const dos = startSearchDossier(w, traveler, {
    originalIntentRu: 'Добраться до Восточной Заставы',
    triggerReasonRu: 'слышал название, но не знает дороги',
    category: 'place',
    targetLabel: 'Восточная Застава',
  });
  sendSearchInquiry(w, traveler, guide, dos, 'ask_route');
  assert.ok(ensureNpcSearchState(traveler).routes.some((r) => r.toLabel.includes('Восточная Застава')), 'Must record route memory from explanation');
  assert.ok(dos.hypotheses.some((h) => h.approxPos && Math.round(h.approxPos.x) === 40));
  console.log('TEST 5 (Unknown Settlement & Route Acquisition): PASS');
}

// === TEST 6 & TEST 7: Independent Guide & Follower + Alternative Goal Divergence ===
function test6And7IndependentGuideAndAlternativeDivergence() {
  const w = makeWorld(1006);
  const [follower, guide] = w.subjects.filter((s) => s.alive);
  follower.pos = { x: 0, z: 0 };
  guide.pos = { x: 4, z: 0 };
  follower.energy = 0.35;
  guide.energy = 0.9; // Independent physiological states!
  guide.fatigue = 0.1;

  follower.relations[guide.id] = { targetId: guide.id, familiarity: 0.8, trust: 0.82, reliance: 0.7, wariness: 0.05, obligation: 0, sharedEvents: 4, lastInteractionTick: w.tick, affection: 0.75 };
  guide.relations[follower.id] = { targetId: follower.id, familiarity: 0.8, trust: 0.82, reliance: 0.7, wariness: 0.05, obligation: 0, sharedEvents: 4, lastInteractionTick: w.tick, affection: 0.75 };

  // Distant destination hub ("Дальняя Кухня") at x=120; place all other hubs far away initially
  for (const h of w.hubs) h.pos = { x: 260, z: 260 };
  w.hubs[0].name = 'Дальняя Кухня';
  w.hubs[0].pos = { x: 120, z: 0 };
  w.hubs[0].stores.grain = 60;

  ensureNpcSearchState(follower).spatialMemory = [];
  recordProtectedSpatialMemory(w, guide, {
    category: 'FOOD_SOURCE',
    placeName: 'Дальняя Кухня',
    objectLabel: 'кухня',
    approxPos: { x: 120, z: 0 },
    perceivedExists: true,
    confidence: 0.92,
    sourceId: 'self',
    hopCount: 0,
    observedTick: w.tick,
  });

  const dos = startSearchDossier(w, follower, {
    originalIntentRu: 'Найти еду',
    triggerReasonRu: 'голод',
    category: 'food',
    targetLabel: 'кухня',
    targetPlaceName: 'Дальняя Кухня',
  });

  sendSearchInquiry(w, follower, guide, dos, 'request_guidance');

  const gState = ensureNpcSearchState(guide).guidance;
  const fState = ensureNpcSearchState(follower).guidance;
  assert.ok(gState && gState.role === 'guide' && gState.status === 'active', 'Guide must accept voluntarily');
  assert.ok(fState && fState.role === 'follower' && fState.status === 'active', 'Follower must start independent following');
  assert.equal(fState.destinationPos, undefined, 'Follower must NOT magically receive destination coordinates');
  assert.notEqual(follower.energy, guide.energy, 'Physiological needs must stay strictly separate');

  // Step 4 ticks -> both physically advance independently!
  const guideX0 = guide.pos.x;
  const follX0 = follower.pos.x;
  for (let i = 0; i < 4; i++) {
    w.tick += 1;
    stepIntentSearch(w, 1.0);
  }
  assert.ok(guide.pos.x > guideX0 + 5, 'Guide must physically walk toward destination');
  assert.ok(follower.pos.x > follX0 + 3, 'Follower must independently follow guide');
  console.log(`TEST 6 (Independent Guide & Follower): PASS [guideX=${guide.pos.x.toFixed(1)}, followerX=${follower.pos.x.toFixed(1)}]`);

  // TEST 7: An alternative closer food hub ("Ближний Амбар") appears right next to follower!
  w.hubs[1].name = 'Ближний Амбар';
  w.hubs[1].pos = { x: follower.pos.x + 8, z: follower.pos.z + 4 };
  w.hubs[1].stores.grain = 55;

  w.tick += 1;
  stepIntentSearch(w, 1.0);

  assert.equal(ensureNpcSearchState(follower).guidance?.status, 'diverged_alternative', 'Follower must independently diverge to closer alternative food');
  assert.equal(ensureNpcSearchState(guide).guidance?.status, 'active', 'Guide must continue own route uninterrupted!');
  assert.ok(ensureSearchTelemetry(w).guidanceDivergedAlternative >= 1);
  console.log('TEST 7 (Alternative Goal Divergence While Guide Continues): PASS');
}

// === TEST 8: Refusal of Guidance + Emotional & Social Consequences ===
function test8RefusalOfHelp() {
  const w = makeWorld(1008);
  const [seeker, reluctant] = w.subjects.filter((s) => s.alive);
  seeker.pos = { x: 0, z: 0 };
  reluctant.pos = { x: 5, z: 0 };
  reluctant.energy = 0.2; // Exhausted/busy
  reluctant.fatigue = 0.88;
  seeker.relations[reluctant.id] = { targetId: reluctant.id, familiarity: 0.7, trust: 0.7, reliance: 0.5, wariness: 0.1, obligation: 0, sharedEvents: 3, lastInteractionTick: w.tick };
  reluctant.relations[seeker.id] = { targetId: seeker.id, familiarity: 0.4, trust: 0.2, reliance: 0.1, wariness: 0.6, obligation: 0, sharedEvents: 1, lastInteractionTick: w.tick, resentment: 0.65 };

  const trustBefore = seeker.relations[reluctant.id].trust;
  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Добраться до рынка',
    triggerReasonRu: 'не знает пути',
    category: 'place',
    targetLabel: 'Рынок',
  });

  sendSearchInquiry(w, seeker, reluctant, dos, 'request_guidance');

  assert.equal(dos.refusalIds.includes(reluctant.id), true, 'Refusal must be recorded in dossier');
  assert.ok(seeker.relations[reluctant.id].trust < trustBefore, 'Trust must decrease after friend/acquaintance refuses');
  assert.ok(
    seeker.rzx.hesol?.reactions.some((r) => r.kind === 'disappointment' || r.kind === 'irritation'),
    'HESOL emotional reaction must fire on refusal',
  );
  assert.ok(ensureSearchTelemetry(w).guidanceRefused >= 1);
  console.log('TEST 8 (Refusal & Emotional/Relational Consequences): PASS');
}

// === TEST 9: Intentional Deception & Lie Exposure ===
function test9DeceptionAndExposure() {
  const w = makeWorld(1009);
  const [seeker, deceiver] = w.subjects.filter((s) => s.alive);
  for (const h of w.hubs) h.pos = { x: 280, z: 280 };
  seeker.pos = { x: 0, z: 0 };
  deceiver.pos = { x: 5, z: 0 };

  // Make deceiver resentful & deceptive
  const rc = ensureRelationalCommState(w);
  ensureActorCommState(rc, deceiver).deceptiveness = 0.85;
  deceiver.relations[seeker.id] = { targetId: seeker.id, familiarity: 0.6, trust: 0.15, reliance: 0.1, wariness: 0.7, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick, resentment: 0.85 };
  seeker.relations[deceiver.id] = { targetId: deceiver.id, familiarity: 0.6, trust: 0.65, reliance: 0.5, wariness: 0.1, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };

  const trustBefore = seeker.relations[deceiver.id].trust;
  ensureNpcSearchState(seeker).spatialMemory = [];
  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Найти склад зерна',
    triggerReasonRu: 'голод',
    category: 'food',
    targetLabel: 'склад зерна',
  });

  sendSearchInquiry(w, seeker, deceiver, dos, 'ask_location');

  const falseHyp = dos.hypotheses.find((h) => h.sourceId === deceiver.id && h.approxPos);
  assert.ok(falseHyp, 'Seeker should receive deceiver false location lead');

  // Seeker physically walks to the false position and checks it!
  seeker.pos = { ...falseHyp.approxPos! };
  w.tick += 2;
  stepIntentSearch(w, 1.0);

  assert.equal(falseHyp.verifiedStatus, 'refuted', 'False hypothesis must be refuted upon physical check');
  assert.ok(dos.deceptionsDetected.some((d) => d.liarId === deceiver.id), 'Deception must be logged');
  assert.ok(seeker.relations[deceiver.id].trust < trustBefore - 0.15, 'Trust in deceiver must drop significantly');
  assert.ok(ensureSearchTelemetry(w).deceptionsDetected >= 1);
  console.log('TEST 9 (Intentional Deception & Exposure): PASS');
}

// === TEST 10: Two identically named settlements ("Слобода") ===
function test10TwoSlobodasAmbiguousMisidentification() {
  const w = makeWorld(1010);
  const [listener, speaker] = w.subjects.filter((s) => s.alive);
  listener.pos = { x: 0, z: 0 };
  speaker.pos = { x: 5, z: 0 };
  listener.relations[speaker.id] = { targetId: speaker.id, familiarity: 0.8, trust: 0.85, reliance: 0.7, wariness: 0.05, obligation: 0, sharedEvents: 3, lastInteractionTick: w.tick };

  // Two distinct hubs with identical name "Слобода"!
  w.hubs[0].name = 'Слобода';
  w.hubs[0].pos = { x: 100, z: 0 };
  w.hubs[0].stores.grain = 90; // Working kitchen!
  w.hubs[1].name = 'Слобода';
  w.hubs[1].pos = { x: -120, z: 80 };
  w.hubs[1].stores.grain = 0; // Destroyed kitchen!

  ensureNpcSearchState(listener).spatialMemory = [];
  // Listener knows ONLY hub[0] ("Слобода" with working kitchen)
  const mem = recordProtectedSpatialMemory(w, listener, {
    category: 'FOOD_SOURCE',
    placeName: 'Слобода',
    objectLabel: 'кухня',
    entityRefId: w.hubs[0].id,
    approxPos: { ...w.hubs[0].pos },
    perceivedExists: true,
    confidence: 0.88,
    sourceId: 'self',
    hopCount: 0,
    observedTick: w.tick - 20,
  });

  // Speaker broadcasts ambiguous message about hub[1]: "В Слободе кухня разрушена" (no coordinates!)
  emitSemanticMessage(w, speaker, {
    category: 'search_navigation',
    speechAct: 'inform_location',
    summaryRu: 'В Слободе кухня разрушена.',
    targetId: listener.id,
    intendedTargetIds: [listener.id],
    components: {
      hubId: w.hubs[1].id,
      searchCategory: 'food',
      searchTargetLabel: 'кухня',
      searchPlaceLabel: 'Слобода',
      searchObjectDestroyed: true,
    },
    confidence: 0.9,
    urgency: 0.7,
  });

  // Listener erroneously links the news to hub[0] (the Слобода they know) — and WorldState does NOT auto-fix it!
  assert.equal(mem.believedDestroyed, true, 'Listener must subjectively misidentify and mark their own Слобода kitchen destroyed');
  assert.equal(mem.perceivedExists, false);
  assert.ok(w.hubs[0].stores.grain >= 80, 'Objective WorldState hub[0] remains untouched and working!');
  assert.ok(ensureSearchTelemetry(w).misidentificationsOccurred >= 1);

  // Advance ticks away from hub[0] -> error MUST persist!
  w.tick += 5;
  stepIntentSearch(w, 0.5);
  assert.equal(mem.believedDestroyed, true, 'Subjective misidentification must persist without new observation');
  console.log('TEST 10 (Two Identically Named Slobodas Misidentification): PASS');
}

// === TEST 11: Person Search & Stale Last-Seen Location ===
function test11PersonSearchAndStaleLocation() {
  const w = makeWorld(1011);
  const [seeker, witness, targetPerson] = w.subjects.filter((s) => s.alive);
  seeker.pos = { x: 0, z: 0 };
  witness.pos = { x: 5, z: 0 };
  targetPerson.name = 'Богдан';
  // Target has ALREADY MOVED far away from where witness last saw them!
  targetPerson.pos = { x: -110, z: -90 };

  witness.relations[seeker.id] = { targetId: seeker.id, familiarity: 0.7, trust: 0.78, reliance: 0.6, wariness: 0.08, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };
  seeker.relations[witness.id] = { targetId: witness.id, familiarity: 0.7, trust: 0.78, reliance: 0.6, wariness: 0.08, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };

  // Witness has outdated lastSeen memory of Богдан at (50, 0)
  recordPersonLocationMemory(w, witness, {
    suspectedEntityId: targetPerson.id,
    nameLabel: 'Богдан',
    lastSeenPos: { x: 50, z: 0 },
    lastSeenPlaceLabel: 'Восточный тракт',
    lastSeenTick: w.tick - 40,
    confidence: 0.85,
    sourceId: 'self',
    hopCount: 0,
  });

  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Найти Богдана',
    triggerReasonRu: 'личное дело',
    category: 'person',
    targetLabel: 'Богдан',
  });

  sendSearchInquiry(w, seeker, witness, dos, 'ask_location');
  const lead = dos.hypotheses.find((h) => h.approxPos && Math.round(h.approxPos.x) === 50);
  assert.ok(lead, 'Seeker must receive outdated last-seen location from witness');

  // Seeker arrives at (50, 0) — Богдан is gone! Lead is refuted (stale), NOT resolved magically!
  seeker.pos = { x: 50, z: 0 };
  w.tick += 2;
  stepIntentSearch(w, 1.0);
  assert.equal(lead.verifiedStatus, 'refuted', 'Outdated last-seen lead must be refuted when target has moved');
  assert.equal(dos.status, 'active', 'Dossier stays active to continue searching');
  console.log('TEST 11 (Person Search & Stale Last-Seen Location): PASS');
}

// === TEST 12: Two NPCs with Identical Names (Misidentification & Correction) ===
function test12TwoSameNamedNpcs() {
  const w = makeWorld(1012);
  const [seeker, witness, realTarget, wrongNamesake] = w.subjects.filter((s) => s.alive);
  realTarget.name = 'Мирослав';
  wrongNamesake.name = 'Мирослав';
  seeker.pos = { x: 0, z: 0 };
  witness.pos = { x: 5, z: 0 };
  wrongNamesake.pos = { x: 45, z: 0 };
  realTarget.pos = { x: -90, z: 0 };

  witness.relations[seeker.id] = { targetId: seeker.id, familiarity: 0.7, trust: 0.8, reliance: 0.6, wariness: 0.05, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };
  seeker.relations[witness.id] = { targetId: witness.id, familiarity: 0.7, trust: 0.8, reliance: 0.6, wariness: 0.05, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };

  // Witness saw wrongNamesake (without profession detail!)
  recordPersonLocationMemory(w, witness, {
    suspectedEntityId: wrongNamesake.id,
    nameLabel: 'Мирослав',
    lastSeenPos: { ...wrongNamesake.pos },
    lastSeenPlaceLabel: 'площадь',
    confidence: 0.85,
    sourceId: 'self',
    hopCount: 0,
  });

  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Разыскать Мирослава',
    triggerReasonRu: 'передать письмо',
    category: 'person',
    targetLabel: 'Мирослав',
    targetEntityHintId: realTarget.id,
  });

  sendSearchInquiry(w, seeker, witness, dos, 'ask_location');
  assert.ok(ensureSearchTelemetry(w).misidentificationsOccurred >= 1, 'Seeker must confuse two same-named NPCs on incomplete description');

  // Seeker physically visits wrongNamesake -> sees it is the wrong person and corrects error!
  seeker.pos = { x: wrongNamesake.pos.x - 4, z: wrongNamesake.pos.z };
  w.tick += 2;
  stepIntentSearch(w, 1.0);

  assert.ok(ensureSearchTelemetry(w).misidentificationsCorrected >= 1, 'Seeker must discover & correct misidentification upon visual meeting');
  assert.equal(dos.status, 'active', 'Search must continue after discovering wrong namesake');
  console.log('TEST 12 (Two Same-Named NPCs Misidentification & Correction): PASS');
}

// === TEST 13, 14, 15: Guard Investigation, Social Refusal/Lie by Suspect's Friend & Two Independent Guards ===
function test13To15GuardInvestigationsAndIndependence() {
  const w = makeWorld(1013);
  const hub = w.hubs[0];
  const alive = w.subjects.filter((s) => s.alive);
  const leader = alive[0];
  const guardA = alive[1];
  const guardB = alive[2];
  const suspect = alive[3];
  const friendWitness = alive[4];
  const witness2 = alive[5];
  hub.leaderId = leader.id;

  guardA.isGuard = true; guardA.loyalty = 0.95; guardA.pos = { x: 0, z: 0 };
  guardB.isGuard = true; guardB.loyalty = 0.95; guardB.pos = { x: 100, z: 100 };
  suspect.name = 'Лютобор';
  suspect.pos = { x: -160, z: 140 }; // Far away — NO visual sight!

  // Friend of suspect near Guard A -> high affection for suspect, low fear of authority, high deceptiveness
  friendWitness.pos = { x: 6, z: 0 };
  const rc = ensureRelationalCommState(w);
  ensureActorCommState(rc, friendWitness).deceptiveness = 0.72;
  friendWitness.relations[suspect.id] = { targetId: suspect.id, familiarity: 0.95, trust: 0.92, reliance: 0.7, wariness: 0.02, obligation: 0.3, sharedEvents: 6, lastInteractionTick: w.tick, affection: 0.9 };
  friendWitness.relations[guardA.id] = { targetId: guardA.id, familiarity: 0.3, trust: 0.25, reliance: 0.1, wariness: 0.65, obligation: 0, sharedEvents: 1, lastInteractionTick: w.tick, fearOfAuthority: 0.15, resentment: 0.55 };
  recordPersonLocationMemory(w, friendWitness, {
    suspectedEntityId: suspect.id,
    nameLabel: suspect.name,
    lastSeenPos: { ...suspect.pos },
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
  });

  // Neutral witness near Guard B gives a DIFFERENT lead!
  witness2.pos = { x: 106, z: 100 };
  witness2.relations[guardB.id] = { targetId: guardB.id, familiarity: 0.6, trust: 0.75, reliance: 0.6, wariness: 0.1, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick, fearOfAuthority: 0.65, legitimacyBelief: 0.8 };
  recordPersonLocationMemory(w, witness2, {
    suspectedEntityId: suspect.id,
    nameLabel: suspect.name,
    lastSeenPos: { x: 150, z: 130 },
    lastSeenPlaceLabel: 'северный брод',
    confidence: 0.8,
    sourceId: 'self',
    hopCount: 0,
  });

  delegateAuthority(w, { grantorId: leader.id, granteeId: guardA.id, hubId: hub.id, title: 'Страж A', authorityScope: 'militia', allowedActions: ['patrol', 'detain', 'escort'] });
  delegateAuthority(w, { grantorId: leader.id, granteeId: guardB.id, hubId: hub.id, title: 'Страж B', authorityScope: 'militia', allowedActions: ['patrol', 'detain', 'escort'] });

  const arrestA: GuardArrestRecord = {
    id: `arr-a-${w.nextId++}`,
    hubId: hub.id,
    decreeId: 'dec-inv',
    suspectId: suspect.id,
    guardId: guardA.id,
    reason: 'кража зерна',
    status: 'ordered',
    startedTick: w.tick,
    severity: 0.7,
  };
  const arrestB: GuardArrestRecord = {
    id: `arr-b-${w.nextId++}`,
    hubId: hub.id,
    decreeId: 'dec-inv',
    suspectId: suspect.id,
    guardId: guardB.id,
    reason: 'кража зерна',
    status: 'ordered',
    startedTick: w.tick,
    severity: 0.7,
  };
  w.governance.arrests.push(arrestA, arrestB);

  w.tick += 6;
  stepGuardInstitution(w);

  // Both guards must create SEPARATE investigation dossiers instead of teleporting/walking directly to hidden suspect.pos!
  const dosA = ensureNpcSearchState(guardA).dossiers.find((d) => d.arrestId === arrestA.id);
  const dosB = ensureNpcSearchState(guardB).dossiers.find((d) => d.arrestId === arrestB.id);
  assert.ok(dosA && dosB && dosA.id !== dosB.id, 'Two guards must have completely independent investigation dossiers');
  assert.ok(ensureSearchTelemetry(w).guardIndependentVersions >= 1, 'Independent guard investigations must be tracked');

  // Guard A questions friendWitness -> friend lies/refuses/evades to protect suspect!
  sendSearchInquiry(w, guardA, friendWitness, dosA, 'ask_location');
  // Guard A ALSO gets a second contradictory testimony from witness2 (if brought near)
  const friendHyp = dosA.hypotheses.find((h) => h.sourceId === friendWitness.id);
  const friendRefused = dosA.refusalIds.includes(friendWitness.id);
  assert.ok(friendHyp || friendRefused, 'Suspect friend must react socially (lie/refuse/evade) via RZX/HESOL/relations');
  if (friendHyp) {
    assert.ok(
      Math.hypot(friendHyp.approxPos!.x - suspect.pos.x, friendHyp.approxPos!.z - suspect.pos.z) > 40,
      'Protective friend lying must NOT give away true suspect position!',
    );
  }

  // Guard B questions witness2 independently -> gets DIFFERENT lead (150, 130) NOT synced to Guard A!
  sendSearchInquiry(w, guardB, witness2, dosB, 'ask_location');
  assert.ok(dosB.hypotheses.some((h) => h.approxPos && Math.round(h.approxPos.x) === 150), 'Guard B receives own witness lead');
  assert.equal(dosA.hypotheses.some((h) => h.approxPos && Math.round(h.approxPos.x) === 150), false, 'Guard A must NOT auto-sync Guard B knowledge!');

  // Add second conflicting testimony to Guard A to prove contradiction handling (TEST 13)
  witness2.pos = { x: 8, z: 2 };
  sendSearchInquiry(w, guardA, witness2, dosA, 'ask_location');
  if (friendHyp) {
    assert.ok(dosA.hypotheses.some((h) => h.verifiedStatus === 'contradicted'), 'Guard A must detect contradictory testimonies');
  }
  console.log('TEST 13, 14, 15 (Guard Detective Investigation, Friend Refusal/Lie & Two Independent Guards): PASS');
}

// === TEST 16: Multi-Hop Spatial Rumor & Non-Independent Dedup ===
function test16SpatialRumorsAndNonIndependentDedup() {
  const w = makeWorld(1016);
  const [npcA, npcB, npcC, npcD] = w.subjects.filter((s) => s.alive);
  npcA.pos = { x: 0, z: 0 };
  npcB.pos = { x: 5, z: 0 };
  npcC.pos = { x: 10, z: 0 };
  npcD.pos = { x: 12, z: 2 };
  for (const s of [npcA, npcB, npcC, npcD]) {
    for (const o of [npcA, npcB, npcC, npcD]) {
      if (s.id !== o.id) {
        s.relations[o.id] = { targetId: o.id, familiarity: 0.7, trust: 0.78, reliance: 0.6, wariness: 0.08, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };
      }
    }
  }

  const dosC = startSearchDossier(w, npcC, {
    originalIntentRu: 'Найти убежище на севере',
    triggerReasonRu: 'холод',
    category: 'shelter',
    targetLabel: 'убежище',
  });

  // Hop 1: A -> B & D (originator = npcA)
  emitSemanticMessage(w, npcA, {
    category: 'search_navigation',
    speechAct: 'share_rumor',
    summaryRu: 'Говорят, у Северного ручья есть сухое убежище.',
    components: {
      searchCategory: 'shelter',
      searchTargetLabel: 'убежище',
      searchPlaceLabel: 'Северный ручей',
      searchApproxPos: { x: 20, z: -65 },
    },
    originatorId: npcA.id,
    hopCount: 1,
    sourceKind: 'rumor',
    confidence: 0.78,
  });

  // Hop 2: B -> C (same originator = npcA, hopCount = 2)
  emitSemanticMessage(w, npcB, {
    category: 'search_navigation',
    speechAct: 'share_rumor',
    summaryRu: 'По слухам, у Северного ручья есть убежище.',
    targetId: npcC.id,
    intendedTargetIds: [npcC.id],
    components: {
      searchDossierId: dosC.id,
      searchCategory: 'shelter',
      searchTargetLabel: 'убежище',
      searchPlaceLabel: 'Северный ручей',
      searchApproxPos: { x: 20, z: -65 },
    },
    originatorId: npcA.id,
    hopCount: 2,
    sourceKind: 'rumor',
    confidence: 0.72,
  });

  const hypCountAfterFirst = dosC.hypotheses.length;
  const confAfterFirst = dosC.hypotheses[0]?.confidence ?? 0;
  assert.ok(hypCountAfterFirst >= 1, 'Rumor must enter search dossier');
  assert.equal(dosC.hypotheses[0].originatorId, npcA.id, 'Originator provenance must be preserved');
  assert.ok(dosC.hypotheses[0].hopCount >= 2, 'Hop count must accumulate');

  // Non-independent repeat from D with SAME originatorId = npcA -> must NOT stack as independent corroboration!
  emitSemanticMessage(w, npcD, {
    category: 'search_navigation',
    speechAct: 'share_rumor',
    summaryRu: 'Слыхал, у Северного ручья есть убежище.',
    targetId: npcC.id,
    intendedTargetIds: [npcC.id],
    components: {
      searchDossierId: dosC.id,
      searchCategory: 'shelter',
      searchTargetLabel: 'убежище',
      searchPlaceLabel: 'Северный ручей',
      searchApproxPos: { x: 20, z: -65 },
    },
    originatorId: npcA.id,
    hopCount: 2,
    sourceKind: 'rumor',
    confidence: 0.72,
  });

  assert.equal(dosC.hypotheses.length, hypCountAfterFirst, 'Same-origin rumor repetition must NOT create independent confirmation');
  assert.equal(dosC.hypotheses[0].confidence, confAfterFirst, 'Confidence must NOT inflate on same-origin echo');
  assert.ok(ensureSearchTelemetry(w).rumorSearchInfluences >= 1);
  console.log('TEST 16 (Multi-Hop Rumors & Non-Independent Dedup): PASS');
}

// === TEST 17: Protected Spatial Memory Survival & Destroyed Source Verification ===
function test17ProtectedSpatialMemoryAndDestroyedSource() {
  const w = makeWorld(1017);
  const npc = w.subjects.find((s) => s.alive)!;
  const hub = w.hubs[0];
  hub.pos = { x: 0, z: 0 };
  hub.stores.grain = 50;
  for (const h of w.hubs.slice(1)) h.pos = { x: 250, z: 250 };
  npc.pos = { x: 120, z: 120 }; // Far away from hub!

  const ss = ensureNpcSearchState(npc);
  ss.spatialMemory = [];
  const foodMem = recordProtectedSpatialMemory(w, npc, {
    category: 'FOOD_SOURCE',
    placeName: hub.name,
    objectLabel: 'главный амбар',
    entityRefId: hub.id,
    approxPos: { ...hub.pos },
    perceivedExists: true,
    confidence: 0.9,
    sourceId: 'self',
    hopCount: 0,
    observedTick: w.tick,
  });

  // Flood both Subject.memories (45 casual traces) and non-protected spatialMemory (35 landmarks)
  for (let i = 0; i < 45; i++) {
    encodeMemory(npc, {
      tick: w.tick + i,
      channel: 'episodic',
      summary: `Случайное наблюдение #${i}`,
      sourceId: 'self',
      hopCount: 0,
      confidence: 0.55,
      emotionalCharge: 0,
      salience: 0.35,
      mutated: false,
    });
    recordProtectedSpatialMemory(w, npc, {
      category: 'LANDMARK',
      placeName: `Камень-${i}`,
      objectLabel: `камень-${i}`,
      approxPos: { x: i * 3, z: -i * 2 },
      perceivedExists: true,
      confidence: 0.5,
      sourceId: 'self',
      hopCount: 0,
      observedTick: w.tick + i,
    });
  }

  assert.equal(ss.spatialMemory.some((m) => m.id === foodMem.id), true, 'Protected FOOD_SOURCE slot must survive casual memory flood!');
  assert.equal(npc.memories.some((m) => m.tags?.includes('protected_spatial')), true, 'Unified Subject.memories must also preserve protected_spatial trace');

  // Destroy/empty the food source while NPC is far away -> NPC MUST still believe it exists!
  hub.stores.grain = 0;
  w.tick += 5;
  stepIntentSearch(w, 0.5);
  assert.equal(foodMem.perceivedExists, true, 'Distant NPC must NOT magically know source was destroyed');

  // NPC physically visits hub -> observes destruction & updates belief!
  npc.pos = { x: hub.pos.x + 5, z: hub.pos.z };
  npc.energy = 0.38;
  for (let k = 0; k < 3; k++) {
    w.tick += 1;
    stepIntentSearch(w, 0.5);
  }
  assert.equal(foodMem.perceivedExists, false, 'Upon physical observation, NPC must update belief that source is gone');
  assert.equal(foodMem.believedDestroyed, true);
  assert.ok(ensureSearchTelemetry(w).staleMemoryChecks >= 1);
  assert.ok(ss.dossiers.some((d) => d.status === 'active' && d.category === 'food'), 'Hungry NPC must now search for alternative food!');
  console.log('TEST 17 (Protected Spatial Memory & Destroyed Source Verification): PASS');
}

// === TEST 18: No Pointless Infinite Loops ===
function test18NoPointlessLoops() {
  const w = makeWorld(1018);
  const [seeker, refuser1, refuser2] = w.subjects.filter((s) => s.alive);
  seeker.pos = { x: 0, z: 0 };
  refuser1.pos = { x: 5, z: 0 };
  refuser2.pos = { x: 0, z: 5 };
  for (const r of [refuser1, refuser2]) {
    r.relations[seeker.id] = { targetId: seeker.id, familiarity: 0.4, trust: 0.1, reliance: 0.1, wariness: 0.8, obligation: 0, sharedEvents: 1, lastInteractionTick: w.tick, resentment: 0.8 };
    r.fatigue = 0.9;
  }

  ensureNpcSearchState(seeker).spatialMemory = [];
  const dos = startSearchDossier(w, seeker, {
    originalIntentRu: 'Найти еду',
    triggerReasonRu: 'голод',
    category: 'food',
    targetLabel: 'кухня',
  });

  sendSearchInquiry(w, seeker, refuser1, dos, 'request_guidance');
  sendSearchInquiry(w, seeker, refuser2, dos, 'request_guidance');

  // After two refusals at same contextVersion, evaluateSearchStrategies must switch away from repeatedly asking refuser1/refuser2!
  const evalAfter = evaluateSearchStrategies(w, seeker, dos, [refuser1, refuser2]);
  assert.notEqual(evalAfter.chosen, 'guidance_search', 'Must NOT loop asking same refusers without new context');
  assert.ok(
    evalAfter.chosen === 'alternative_strategy' || evalAfter.chosen === 'exploratory_search',
    `Expected strategic expansion or exploration after refusals, got ${evalAfter.chosen}`,
  );
  assert.ok(ensureSearchTelemetry(w).strategySwitches >= 1);
  console.log(`TEST 18 (No Pointless Loops): PASS [switched to ${evalAfter.chosen}]`);
}

// === TEST 19: Joint Search Cooperation With Independent Motives ===
function test19JointSearchIndependentMotives() {
  const w = makeWorld(1019);
  const [npcA, npcB] = w.subjects.filter((s) => s.alive);
  npcA.pos = { x: 0, z: 0 };
  npcB.pos = { x: 6, z: 0 };
  npcA.energy = 0.35;
  npcB.energy = 0.85;
  npcB.relations[npcA.id] = { targetId: npcA.id, familiarity: 0.7, trust: 0.8, reliance: 0.6, wariness: 0.05, obligation: 0, sharedEvents: 2, lastInteractionTick: w.tick };

  const dosA = startSearchDossier(w, npcA, {
    originalIntentRu: 'Найти еду у реки',
    triggerReasonRu: 'голод',
    category: 'food',
    targetLabel: 'склад у реки',
  });
  dosA.hypotheses.push({
    id: `h-a-${w.nextId++}`,
    summaryRu: 'Наводка на речной склад',
    kind: 'location',
    targetLabel: 'склад у реки',
    placeLabel: 'Речная пристань',
    approxPos: { x: 60, z: -20 },
    sourceId: 'self',
    hopCount: 0,
    observedPersonally: true,
    isRumor: false,
    confidence: 0.82,
    createdTick: w.tick,
    verifiedStatus: 'unverified',
  });
  const dosB = startSearchDossier(w, npcB, {
    originalIntentRu: 'Найти торговца у реки',
    triggerReasonRu: 'торговый интерес',
    category: 'place',
    targetLabel: 'Речная пристань',
  });

  const jp = tryCoordinateJointSearch(w, npcA, npcB);
  assert.ok(jp && jp.kind === 'joint_search', 'Must form JointPlan with kind=joint_search');
  assert.notEqual(jp.participantGoals?.[npcA.id], jp.participantGoals?.[npcB.id], 'Participants keep distinct personal goals');
  assert.ok(dosB.hypotheses.some((h) => h.approxPos && Math.round(h.approxPos.x) === 60), 'NPC B received shared clue via UCOL AOE');
  assert.notEqual(npcA.energy, npcB.energy, 'Needs remain strictly separate');
  console.log('TEST 19 (Joint Search Cooperation): PASS');
}

// === TEST 20: Save/Load Persistence, Determinism, Observatory Zero-Interference & 100/500/1000+ NPC Scaling ===
function test20SaveLoadDeterminismObservatoryAndScaling() {
  // 20A. Save/Load persistence (§29)
  const wSave = makeWorld(2020);
  const npc = wSave.subjects.find((s) => s.alive)!;
  const dos = startSearchDossier(wSave, npc, {
    originalIntentRu: 'Найти утерянный маршрут',
    triggerReasonRu: 'торговля',
    category: 'place',
    targetLabel: 'Северный перевал',
  });
  dos.contextVersion = 3;
  dos.askedHistory.push({
    targetNpcId: 'sub-99',
    targetName: 'Свидетель',
    questionKind: 'ask_location',
    topicSummaryRu: 'Где перевал?',
    contextVersion: 2,
    askedTick: wSave.tick,
    heard: true,
    understood: true,
    outcome: 'partial_info',
    answerSummaryRu: 'На север за соснами',
  });

  const raw = serializeWorld(wSave);
  const loaded = deserializeWorld(raw);
  assert.ok(loaded, 'Deserialized world must not be null');
  const loadedNpc = loaded.subjects.find((s) => s.id === npc.id)!;
  const loadedDos = loadedNpc.rzx.searchState?.dossiers.find((d) => d.id === dos.id);
  assert.ok(loadedDos, 'SearchDossier must survive Save/Load');
  assert.equal(loadedDos.contextVersion, 3, 'contextVersion must survive Save/Load');
  assert.equal(loadedDos.askedHistory.length, 1, 'askedHistory must survive Save/Load');
  assert.equal(loadedDos.originalIntentRu, 'Найти утерянный маршрут');

  // 20B. Observatory read-only zero-interference & real telemetry
  const beforeObs = serializeWorld(loaded);
  const snap = buildObservatorySnapshot(loaded, { profile: 'DEEP' }, 'search-test');
  const afterObs = serializeWorld(loaded);
  assert.equal(beforeObs, afterObs, 'Observatory snapshot MUST be 100% read-only with zero WorldState mutation');
  assert.ok(snap.intentSearch.activeDossiersCount >= 1, 'Observatory must report active search dossier');
  assert.ok(snap.intentSearch.activeDossiers[0].causalTrace.length >= 2, 'Observatory must expose causal trace');

  // 20C. Bit-exact determinism on identical seed
  const wDet1 = makeWorld(424242);
  const wDet2 = makeWorld(424242);
  advanceTicks(wDet1, 15);
  advanceTicks(wDet2, 15);
  assert.deepEqual(wDet1.searchTelemetry, wDet2.searchTelemetry, 'Search telemetry must be bit-exact deterministic');

  // 20D. Population Scaling Benchmarks (100, 500, 1000+ NPCs, nonMilitaryLod === 0!)
  const scales = [100, 500, 1000];
  const benchRows: Array<{ pop: number; msPerTick: number; nonMilLod: number; dossiers: number; inquiries: number; memKb: number }> = [];
  for (const targetPop of scales) {
    const ws = makeWorld(3000 + targetPop);
    const template = ws.subjects[0];
    while (ws.subjects.length < targetPop) {
      const idx = ws.subjects.length;
      const angle = (idx * 2.39996) % (Math.PI * 2);
      const rad = 18 + (idx % 40) * 3.5;
      ws.subjects.push(cloneSubject(template, `scale-npc-${idx}`, `Житель-${idx}`, { x: Math.cos(angle) * rad, z: Math.sin(angle) * rad }));
    }
    // Give ~12% of NPCs an active food/place gap to stress real search loops at scale!
    for (let i = 0; i < ws.subjects.length; i += 8) {
      const s = ws.subjects[i];
      ensureNpcSearchState(s).spatialMemory = [];
      s.energy = 0.36;
    }

    const t0 = performance.now();
    const ticksToRun = 10;
    for (let t = 0; t < ticksToRun; t++) {
      ws.tick += 1;
      stepIntentSearch(ws, 0.5);
    }
    const elapsedMs = performance.now() - t0;
    const nonMilLod = ws.subjects.filter((s) => s.alive && s.cognitionLod !== 'full').length;
    assert.equal(nonMilLod, 0, `nonMilitaryLod MUST be 0 at pop=${targetPop}`);
    const searchMemBytes = JSON.stringify(ws.subjects.map((s) => s.rzx.searchState ?? null)).length;
    benchRows.push({
      pop: ws.subjects.length,
      msPerTick: Number((elapsedMs / ticksToRun).toFixed(2)),
      nonMilLod,
      dossiers: ws.searchTelemetry?.searchesStarted ?? 0,
      inquiries: ws.searchTelemetry?.inquiriesSent ?? 0,
      memKb: Math.round(searchMemBytes / 1024),
    });
  }

  console.log('\nTEST 20 (Save/Load, Determinism, Observatory & Scaling 100/500/1000+): PASS');
  console.log('Pop  | ms/tick | nonMilLod | Dossiers | Inquiries | SearchMemKB');
  for (const r of benchRows) {
    console.log(
      `${String(r.pop).padStart(4)} | ${r.msPerTick.toFixed(2).padStart(7)} | ${String(r.nonMilLod).padStart(9)} | ${String(r.dossiers).padStart(8)} | ${String(r.inquiries).padStart(9)} | ${String(r.memKb).padStart(11)}`,
    );
  }
}

test1HungryNpcDiscoversFoodPhysically();
test2KnownObjectUnknownSettlement();
test3InformationIntermediary();
test4ReaskWithNewContext();
test5UnknownSettlementByName();
test6And7IndependentGuideAndAlternativeDivergence();
test8RefusalOfHelp();
test9DeceptionAndExposure();
test10TwoSlobodasAmbiguousMisidentification();
test11PersonSearchAndStaleLocation();
test12TwoSameNamedNpcs();
test13To15GuardInvestigationsAndIndependence();
test16SpatialRumorsAndNonIndependentDedup();
test17ProtectedSpatialMemoryAndDestroyedSource();
test18NoPointlessLoops();
test19JointSearchIndependentMotives();
test20SaveLoadDeterminismObservatoryAndScaling();
console.log('\nALL 20 RZX INTENT-ORIENTED SEARCH & SOCIAL NAVIGATION TESTS PASSED!');
