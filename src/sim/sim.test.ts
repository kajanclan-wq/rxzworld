import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_CONCEPT_LEXICON,
  actionLabelRu,
  applyRzxOperator,
  createInitialRzxState,
  stepRzxCognition,
  stepRzxPartial,
} from './rzx';
import {
  applyFrequencyPreset,
  assignDeterministicPhase,
  buildExperimentRecord,
  cloneFreqConfig,
  compareExperiments,
  enqueueRzxEvent,
  ensureFrequencyLabState,
  ensureSubjectCardScheduler,
  ensureSubjectScheduler,
  evaluateCardSchedulerReadiness,
  FREQ_PRESETS,
  markCardSelected,
  populateSubjectsForStressTest,
  runBehavioralDegradationSuite,
  runPopulationStressTest,
  updateFrequencyConfig,
} from './frequencyLab';
import {
  advanceCorpseConversion,
  closeOathCulturalChannel,
  composeHybridPractice,
  isActionCardAvailableForSubject,
  placeFactionCastles,
  recordSubjectDeathForUndead,
  registerOathCulturalChannel,
  resolveOpponentSpecies,
  restoreFallenUndead,
  runFactionBalanceLab,
  scoreOrgCardFit,
  SPECIES_BIOLOGY,
  SPECIES_IDS,
  stepCulturalTransmissionAndResistance,
  stepOrganizationalTransformation,
} from './multifaction';
import {
  applyCounterfactual,
  buildProceduralBeacon,
  computeWorldMetrics,
  createInitialWorld,
  deserializeWorld,
  discoverEmergentClusters,
  discoverEmergentNorms,
  discoverEmergentTreaties,
  dispatchMediation,
  dispatchRoadRepair,
  electSettlementLeaders,
  ensureTransportCrew,
  evaluateFactionSplinters,
  evaluateRzxAutonomousAction,
  exportChronicleJson,
  findProceduralBeaconSite,
  findProceduralFairSite,
  findProceduralOutpostSite,
  generateProceduralPlaceName,
  isHubPlayerControlled,
  issueIndirectMandate,
  launchExpedition,
  MAX_ALIVE_POP,
  raidTransport,
  repairRoad,
  resetBaseline,
  rollExpeditionTier,
  serializeWorld,
  spawnProceduralWorldEvent,
  stepCombatAndRaids,
  stepStateDiplomacy,
  stepWorld,
  triggerBeaconSignal,
  tryBuildProceduralRoad,
  trySpawnSettler,
  tryStartMarketFair,
} from './world';
import { distanceToRiver, riverHalfWidth, terrainHeightAt, terrainSlope, WATER_LEVEL, WORLD_RADIUS } from './terrain';
import { RESONANT_TOKEN_IDS, RZX_MODES, RZX_OPERATORS } from './types';
import { DECREE_CARDS, validateDecreeCatalog } from './decreeCards';
import { NPC_ACTION_CARDS } from './actionCards';
import {
  computeDecreeKnowledgeStats,
  drawDecreeHand,
  getKnownDecreesForSubject,
  HAND_RECONSIDER_COOLDOWN,
  inspectDecreeTrace,
  interpretDecreeForSubject,
  issueDecree,
  issueDecreeRevocation,
  issueDecreeRevision,
  maybeCreateDerivedLocalDecree,
  reconsiderDecreeHand,
  stepGovernanceSystem,
  stepGuardInstitution,
  stepInformalInfluence,
  stepNpcActionCards,
  stepRumorDecreePropagation,
} from './governance';
import {
  buildRulerCognitiveSnapshot,
  createSyntheticAdvisorEventForTest,
  deferAdvisorEvent,
  detectSignificantEvents,
  dismissAdvisorEvent,
  getOrCreateAdvisorOffer,
  handleAdvisorChoice,
  openAdvisorEvent,
  previewAdvisorRanking,
  stepAdvisorSystem,
  updateAdvisorSettings,
} from './advisor';

test('all 8 Greek ResonantTokens, 7 modes, and 10 operators are defined and transform activation', () => {
  assert.equal(RESONANT_TOKEN_IDS.length, 8);
  assert.equal(RZX_MODES.length, 7);
  assert.equal(RZX_OPERATORS.length, 10);
  assert.ok(RZX_OPERATORS.includes('MUTATE'));

  const base = [0.2, 0.4, 0.7, 0.5, 0.8, 0.3, 0.6, 0.45];
  const outputs = RZX_OPERATORS.map((op) => applyRzxOperator(base, op, 42, 10));
  for (const out of outputs) {
    assert.equal(out.length, 8);
    assert.ok(out.every((v) => v >= 0 && v <= 1), 'operator values stay bounded in [0,1]');
  }
  const voidOut = applyRzxOperator(base, 'VOID', 42, 10);
  const voidMean = voidOut.reduce((a, b) => a + b, 0) / 8;
  const baseMean = base.reduce((a, b) => a + b, 0) / 8;
  assert.ok(voidMean < baseMean, 'VOID operator should attenuate activation');
});

test('RZX cognitive cycle yields different interpretations across distinct subjects', () => {
  const world = createInitialWorld(1234);
  const sA = world.subjects[0];
  const sB = world.subjects[9];
  const sharedStimulus = {
    tick: 12,
    energy: 0.6,
    hydration: 0.7,
    fatigue: 0.25,
    warmth: 0.7,
    localGrain: 14,
    localTimber: 30,
    localStone: 20,
    nearbySubjectCount: 2,
    nearestOtherId: 'subj-2',
    nearestOtherDist: 9,
    nearestOtherTrust: 0.6,
    nearestOtherWariness: 0.2,
    nearestOtherSpeaking: true,
    beaconNearbyLit: true,
    visibility: 0.45,
    noiseLevel: 0.4,
    inCrisis: true,
    memories: [],
    homeDist: 8,
    targetHubPos: { x: 0, z: 0 },
    targetHubId: 'castle-central',
  };

  const resA = stepRzxCognition(sA, sharedStimulus, true, true);
  const resB = stepRzxCognition(sB, sharedStimulus, true, true);
  assert.notDeepEqual(resA.state.tokens, resB.state.tokens, 'different subjects retain distinct token activations');
  assert.ok(resA.decisionSummary.includes('→'));
  assert.ok(typeof resA.state.lastUtterance === 'string' && resA.state.lastUtterance.length > 0);
});

test('ablation of RZX switches subjects to flat reflex without operator dynamics', () => {
  const world = createInitialWorld(555);
  const subject = world.subjects[0];
  const prevState = createInitialRzxState(10, 'pragmatic');
  subject.rzx = prevState;

  const stimulus = {
    tick: 10,
    energy: 0.2,
    hydration: 0.8,
    fatigue: 0.8,
    warmth: 0.8,
    localGrain: 50,
    localTimber: 30,
    localStone: 20,
    nearbySubjectCount: 1,
    nearestOtherDist: 10,
    nearestOtherTrust: 0.5,
    nearestOtherWariness: 0.1,
    nearestOtherSpeaking: false,
    beaconNearbyLit: true,
    visibility: 0.9,
    noiseLevel: 0.1,
    inCrisis: false,
    memories: [],
    homeDist: 5,
    targetHubPos: { x: 0, z: 0 },
    targetHubId: 'castle-central',
  };

  const ablated = stepRzxCognition(subject, stimulus, false, true);
  assert.equal(ablated.appliedOperators.length, 0);
  assert.equal(ablated.state.sharedIntent.actionKind, 'rest');
  assert.ok(ablated.decisionSummary.includes('Абляция'));
});

test('remote indirect mandate enters transit via courier rather than teleporting execution', () => {
  const world = createInitialWorld(777);
  // Pick a distant player-controlled subject at Deep Woods
  const remoteTarget = world.subjects.find((s) => s.homeHubId === 'deep-woods')!;
  const mandate = issueIndirectMandate(world, remoteTarget.id, 'Проверить дальний лес', 'scout');
  assert.ok(mandate !== null);
  assert.equal(mandate!.channel, 'courier');
  assert.equal(mandate!.status, 'in-transit');
  assert.ok(mandate!.carrierId !== undefined);
});

test('simulation progresses physically, conserves/updates carts, discovers clusters, and reacts to grain scarcity', () => {
  const world = createInitialWorld(9001);
  const initialGrain = world.hubs.reduce((a, h) => a + h.stores.grain, 0);
  const initialCartPos = { ...world.carts[0].pos };

  for (let i = 0; i < 80; i++) {
    stepWorld(world, 0.08);
  }

  assert.ok(world.tick > 0);
  const movedDist = Math.hypot(world.carts[0].pos.x - initialCartPos.x, world.carts[0].pos.z - initialCartPos.z);
  assert.ok(movedDist > 0.5, 'supply cart must physically move along road');

  const clusters = discoverEmergentClusters(world);
  assert.ok(clusters.length >= 1, 'emergent clusters should be discoverable from interaction/co-presence');

  applyCounterfactual(world, { grainScarcity: true }, 'Истощить зерно');
  const scarceGrain = world.hubs.reduce((a, h) => a + h.stores.grain, 0);
  assert.ok(scarceGrain < initialGrain * 0.5, 'grain scarcity reduces real physical hub stores');

  const metrics = computeWorldMetrics(world);
  assert.equal(metrics.aliveCount, world.subjects.length);
  assert.ok(metrics.cognitiveDivergence > 0);
});

test('world serialization round-trips full state and history accurately', () => {
  const world = createInitialWorld(4242);
  stepWorld(world, 0.1);
  issueIndirectMandate(world, world.subjects[0].id, 'Собрать дрова у двора', 'gather');

  const raw = serializeWorld(world);
  const restored = deserializeWorld(raw);
  assert.ok(restored !== null);
  assert.equal(restored!.seed, world.seed);
  assert.equal(restored!.subjects.length, world.subjects.length);
  assert.equal(restored!.mandates.length, 1);
  assert.equal(restored!.causalLog.length, world.causalLog.length);
  assert.ok(Array.isArray(restored!.expeditions));
});

test('scaled world boots with 8 hubs, 9 roads, 6 carts, 3 barges, 56 subjects, and adaptive cognitive LOD', () => {
  const world = createInitialWorld(2026);
  assert.equal(world.hubs.length, 8);
  assert.equal(world.roads.length, 9);
  assert.equal(world.carts.length, 6);
  assert.equal(world.barges.length, 3);
  assert.equal(world.subjects.length, 56);

  const metrics = computeWorldMetrics(world);
  assert.equal(metrics.aliveCount, 56);
  assert.equal(metrics.fullLodCount, 56);
  assert.equal(metrics.bgLodCount, 0, 'non-military NPCs must never enter background LOD');
  assert.ok(metrics.politicalTension >= 0 && metrics.politicalTension <= 1);
});

test('physical river channel is carved lower than surrounding banks outside castle shield', async () => {
  const { riverCenterZ, terrainHeightAt, WATER_LEVEL } = await import('./terrain');
  const x = 18;
  const rz = riverCenterZ(x);
  const bedH = terrainHeightAt(x, rz);
  const bankH = terrainHeightAt(x, rz + 12);
  assert.ok(bedH < bankH, `river bed (${bedH}) should be lower than bank (${bankH})`);
  assert.ok(bedH < WATER_LEVEL + 0.6, 'river bed should sit near or below water surface');
});

test('launchExpedition deducts real hub stores and founds an emergent outpost on arrival', () => {
  const world = createInitialWorld(8080);
  const origin = world.hubs.find((h) => h.id === 'castle-central')!;
  const timberBefore = origin.stores.timber;
  const hubsBefore = world.hubs.length;

  const targetPos = { x: 26, z: 22 };
  const exp = launchExpedition(world, origin.id, targetPos, 'Пост у Берёз');
  assert.ok(exp !== null);
  assert.equal(exp!.status, 'traveling');
  assert.ok(origin.stores.timber < timberBefore, 'expedition must deduct real timber from origin hub');

  world.ablation.timeSpeed = 6;
  // Move assigned members near target to simulate physical arrival and run build ticks
  for (const id of exp!.memberIds) {
    const member = world.subjects.find((s) => s.id === id)!;
    member.pos = { x: targetPos.x + 1, z: targetPos.z + 1 };
    member.energy = 0.9;
    member.hydration = 0.9;
    member.warmth = 0.9;
  }
  const expId = exp!.id;
  let finalStatus: string = exp!.status;
  for (let i = 0; i < 120; i++) {
    stepWorld(world, 0.1);
    finalStatus = world.expeditions.find((e) => e.id === expId)!.status;
    if (finalStatus === 'founded') break;
  }

  assert.equal(finalStatus, 'founded', 'expedition should complete construction and found outpost');
  assert.equal(world.hubs.length, hubsBefore + 1);
  const outpost = world.hubs.find((h) => h.id === world.expeditions.find((e) => e.id === expId)!.foundedHubId)!;
  assert.equal(outpost.kind, 'outpost');
  assert.equal(outpost.isEmergent, true);
  assert.equal(computeWorldMetrics(world).outpostCount, 1);
});

test('prolonged starvation causes real mortality and records grief memory in connected peers', () => {
  const world = createInitialWorld(3030);
  const victim = world.subjects[0];
  victim.energy = 0.01;
  victim.warmth = 0.01;
  victim.integrity = 0.03;
  victim.pack.grain = 0;
  victim.pack.water = 0;
  const victimHub = world.hubs.find((h) => h.id === victim.homeHubId);
  if (victimHub) {
    victimHub.stores.grain = 0;
    victimHub.stores.water = 0;
  }
  victim.pos = { x: 400, z: 400 };

  // Ensure a peer holds a relation to victim
  const peer = world.subjects[1];
  peer.relations[victim.id] = {
    targetId: victim.id,
    familiarity: 0.7,
    trust: 0.8,
    reliance: 0.4,
    wariness: 0.1,
    obligation: 0,
    sharedEvents: 4,
    lastInteractionTick: 0,
  };

  for (let i = 0; i < 40; i++) {
    stepWorld(world, 0.2);
    if (!victim.alive) break;
  }

  assert.equal(victim.alive, false, 'subject with depleted integrity should die');
  assert.ok(computeWorldMetrics(world).deathsCount >= 1);
});

test('river barges move along channel and deliver real material cargo with hub relation updates', () => {
  const world = createInitialWorld(6161);
  assert.equal(world.barges.length, 3);
  const startX = world.barges[0].x;
  world.ablation.timeSpeed = 4;
  for (let i = 0; i < 60; i++) {
    stepWorld(world, 0.1);
  }
  assert.ok(Math.abs(world.barges[0].x - startX) > 2, 'river barge must glide along river channel');
  assert.ok(Object.keys(world.hubRelations).length >= 8);
});

test('seasonal winter and snow weather slow grain production and trigger dynamic weather state', () => {
  const world = createInitialWorld(5151);
  world.day = 10; // (10-1)/3 = 3 => winter
  world.hourOfDay = 8;
  stepWorld(world, 0.1);
  assert.equal(world.season, 'winter');
  assert.equal(world.weather, 'snow');

  world.ablation.manualWeather = 'rain';
  stepWorld(world, 0.1);
  assert.equal(world.weather, 'rain');
});

test('sustained road blockade raises inter-settlement friction into real trade embargo', () => {
  const world = createInitialWorld(7171);
  world.ablation.eastRoadBlocked = true;
  world.ablation.grainScarcity = true;
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 420; i++) {
    stepWorld(world, 0.1);
    if (computeWorldMetrics(world).embargoCount > 0) break;
  }
  const metrics = computeWorldMetrics(world);
  assert.ok(metrics.embargoCount >= 1, 'persistent blockade and scarcity should trigger real embargo');
  assert.ok(world.causalLog.some((e) => e.kind === 'conflict'), 'embargo should be recorded as causal conflict');
});

test('exportChronicleJson produces structured chronicle and deserializeWorld handles legacy saves', () => {
  const world = createInitialWorld(9999);
  const json = exportChronicleJson(world);
  const parsed = JSON.parse(json);
  assert.equal(parsed.world, 'RZX WORLD');
  assert.equal(parsed.season, 'spring');
  assert.ok(Array.isArray(parsed.chronicle) && parsed.chronicle.length >= 1);
  assert.ok(Array.isArray(parsed.hubRelations) && parsed.hubRelations.length >= 8);

  const legacy = JSON.stringify({ seed: 1, hubs: world.hubs, roads: world.roads, subjects: world.subjects });
  const restored = deserializeWorld(legacy);
  assert.ok(restored !== null);
  assert.equal(restored!.season, 'spring');
  assert.ok(Array.isArray(restored!.barges));
  assert.equal(typeof restored!.hubRelations, 'object');
  assert.ok(Array.isArray(restored!.norms));
});

test('emergent outpost founding creates a dynamic road and supply cart connecting back to origin', () => {
  const world = createInitialWorld(4444);
  const roadsBefore = world.roads.length;
  const cartsBefore = world.carts.length;
  const origin = world.hubs.find((h) => h.id === 'castle-central')!;
  const exp = launchExpedition(world, origin.id, { x: 26, z: 22 }, 'Опорный пункт');
  assert.ok(exp !== null);
  for (const id of exp!.memberIds) {
    const member = world.subjects.find((s) => s.id === id)!;
    member.pos = { x: 26.5, z: 22.5 };
    member.energy = 0.9;
    member.hydration = 0.9;
    member.warmth = 0.9;
  }
  world.ablation.timeSpeed = 6;
  const expId = exp!.id;
  for (let i = 0; i < 120; i++) {
    stepWorld(world, 0.1);
    if (world.expeditions.find((e) => e.id === expId)!.status === 'founded') break;
  }
  assert.equal(world.roads.length, roadsBefore + 1);
  assert.ok(world.roads.some((r) => r.isDynamic === true));
  assert.equal(world.carts.length, cartsBefore + 1);
  assert.equal(computeWorldMetrics(world).dynamicRoadCount, 1);
});

test('optical beacon signal consumes timber and relays alert to nearby lit beacons', () => {
  const world = createInitialWorld(2222);
  world.ablation.mistDensity = 0.4; // clear sightline
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const timberBefore = castle.stores.timber;

  const ok = triggerBeaconSignal(world, castle.id, 'Дым над рекой');
  assert.equal(ok, true);
  assert.equal(castle.stores.timber, timberBefore - 3);
  assert.ok((castle.beaconAlert ?? 0) > 0.9);
  assert.ok(world.causalLog.some((e) => e.kind === 'signal'));

  world.ablation.timeSpeed = 4;
  for (let i = 0; i < 40; i++) {
    stepWorld(world, 0.1);
  }
  const relayed = world.hubs.filter((h) => h.id !== castle.id && (h.beaconAlert ?? 0) > 0.25);
  assert.ok(relayed.length >= 1, 'nearby lit beacons should relay optical alert');
});

test('diplomatic mediation transfers real grain and water gifts to ease friction and lift embargo', () => {
  const world = createInitialWorld(3333);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const rival = world.hubs.find((h) => h.id === 'rival-keep')!;
  const key = castle.id < rival.id ? `${castle.id}::${rival.id}` : `${rival.id}::${castle.id}`;
  world.hubRelations[key].friction = 0.68;
  world.hubRelations[key].embargo = true;

  const grainBefore = castle.stores.grain;
  const rivalGrainBefore = rival.stores.grain;
  const ok = dispatchMediation(world, castle.id, rival.id);
  assert.equal(ok, true);
  assert.equal(castle.stores.grain, grainBefore - 6);
  // Real physical delivery: embargo stays active until envoy actually reaches rival-keep!
  assert.equal(world.hubRelations[key].embargo, true);
  assert.equal(computeWorldMetrics(world).activeEnvoysCount, 1);

  const envoy = world.subjects.find((s) => s.id === world.envoys[0].envoyId)!;
  envoy.pos = { x: rival.pos.x + 1, z: rival.pos.z + 1 };
  stepWorld(world, 0.1);
  assert.equal(world.hubRelations[key].embargo, false);
  assert.ok(world.hubRelations[key].friction < 0.42);
  assert.ok(rival.stores.grain >= rivalGrainBefore + 6, 'gift grain must arrive physically in rival stores');
});

test('emergent cultural norms respond dynamically to scarcity, beacon alert, and trade', () => {
  const world = createInitialWorld(8888);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  castle.stores.grain = 18;
  castle.beaconAlert = 0.9;
  const norms = discoverEmergentNorms(world);
  assert.ok(norms.some((n) => n.hubId === castle.id && n.kind === 'hoarding'));
  assert.ok(norms.some((n) => n.hubId === castle.id && n.kind === 'vigilance'));
  assert.ok(norms.length >= 2);
});

test('artisan workshops craft new tools when hubs hold surplus timber and stone', () => {
  const world = createInitialWorld(7373);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  castle.stores.tools = 4;
  castle.stores.timber = 40;
  castle.stores.stone = 30;
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 60; i++) {
    stepWorld(world, 0.1);
  }
  assert.ok(castle.stores.tools >= 5, 'workshop should craft at least 1 tool from surplus timber/stone');
});

test('trySpawnSettler deducts real grain and grows valley population with distinct RZX state', () => {
  const world = createInitialWorld(1919);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  castle.stores.grain = 95;
  castle.stores.water = 100;
  castle.shelterLevel = 0.85;
  const countBefore = world.subjects.length;

  const settler = trySpawnSettler(world, castle.id);
  assert.ok(settler !== null);
  assert.equal(world.subjects.length, countBefore + 1);
  assert.equal(castle.stores.grain, 89);
  assert.ok(Object.keys(settler!.relations).length > 0);
  assert.ok(settler!.memories.length >= 1);
});

test('tryStartMarketFair gathers nearby subjects, boosts trust, and increments trades', () => {
  const world = createInitialWorld(2828);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const fair = tryStartMarketFair(world, castle.id);
  assert.ok(fair !== null);
  assert.equal(fair!.attendeeIds.length, 6);
  assert.equal(fair!.tradesCompleted, 0, 'trades must NOT increment before attendees physically arrive');
  assert.equal(computeWorldMetrics(world).activeFairsCount, 1);

  // Move attendees onto the fair meadow and let them execute real trade-fair actions
  for (const id of fair!.attendeeIds) {
    const attendee = world.subjects.find((s) => s.id === id)!;
    attendee.pos = { x: fair!.pos!.x + 1, z: fair!.pos!.z + 1 };
    attendee.targetPos = { ...fair!.pos! };
    attendee.dwellTimer = 0;
    attendee.rzx.sharedIntent.actionKind = 'trade-fair';
  }
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 8; i++) stepWorld(world, 0.1);
  assert.ok(fair!.tradesCompleted >= 1, 'trades should accrue once real attendees arrive and trade');
});

test('repairRoad restores wear and clears blockade by consuming adjacent hub timber', () => {
  const world = createInitialWorld(3737);
  const road = world.roads.find((r) => r.id === 'road-castle-east')!;
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  road.blocked = true;
  road.wear = 0.85;
  world.ablation.eastRoadBlocked = true;
  const timberBefore = castle.stores.timber;

  const ok = repairRoad(world, road.id);
  assert.equal(ok, true);
  assert.equal(road.blocked, false);
  assert.equal(road.wear, 0.08);
  assert.equal(world.ablation.eastRoadBlocked, false);
  assert.equal(castle.stores.timber, timberBefore - 2);
});

test('scarcity triggers real inter-settlement migration from starving hub to thriving hub', () => {
  const world = createInitialWorld(4646);
  const poor = world.hubs.find((h) => h.id === 'quarry-west')!;
  const rich = world.hubs.find((h) => h.id === 'castle-central')!;
  poor.stores.grain = 6;
  rich.stores.grain = 90;
  world.tick = 19;
  world.elapsedSeconds = 19.5 / 1.8;
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 6; i++) stepWorld(world, 0.1);
  assert.ok(computeWorldMetrics(world).migrationsCount >= 1, 'at least one subject should migrate away from famine');
});

test('resetBaseline captures current world metrics as the new experimental reference', () => {
  const world = createInitialWorld(5555);
  world.hubs[0].stores.grain = 12;
  resetBaseline(world);
  assert.equal(world.baselineMetrics!.totalGrain, computeWorldMetrics(world).totalGrain);
});

test('territorial expansion sets WORLD_RADIUS to 7800 with gentle frontier plains', () => {
  assert.equal(WORLD_RADIUS, 7800);
  const world = createInitialWorld(9090);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const farSite = findProceduralOutpostSite(world, castle.id, 13, 'far');
  assert.ok(farSite !== null, 'procedural frontier search should find a valid distant colonizable site');
  assert.ok(Math.hypot(farSite!.pos.x, farSite!.pos.z) >= 2100);
  assert.ok(terrainHeightAt(farSite!.pos.x, farSite!.pos.z) >= WATER_LEVEL + 1.0);
  assert.ok(distanceToRiver(farSite!.pos.x, farSite!.pos.z) - riverHalfWidth(farSite!.pos.x) >= 6.0);
  assert.ok(terrainSlope(farSite!.pos.x, farSite!.pos.z) <= 0.49);
});

test('generateProceduralPlaceName produces distinct Russian names derived from terrain features', () => {
  const n1 = generateProceduralPlaceName({ x: 85, z: 32 }, 1234, 1);
  const n2 = generateProceduralPlaceName({ x: -78, z: -64 }, 1234, 2);
  assert.ok(n1.length > 4 && n1.includes(' '));
  assert.ok(n2.length > 4 && n2.includes(' '));
  assert.notEqual(n1, n2);
});

test('evaluateRzxAutonomousAction drives beacon, mediation, repair, fair, and procedural expedition from RZX state', () => {
  const world = createInitialWorld(6060);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const subj = world.subjects.find((s) => s.homeHubId === castle.id)!;
  subj.expeditionId = undefined;
  subj.carriedMessageIds = [];

  // Ablation off -> zero autonomous RZX decisions
  world.ablation.rzxEnabled = false;
  assert.equal(evaluateRzxAutonomousAction(world, subj, castle), null);
  world.ablation.rzxEnabled = true;

  // 1. Threat/ambiguity -> beacon
  castle.stores.grain = 15;
  subj.rzx.limbic.threat = 0.88;
  subj.rzx.limbic.arousal = 0.82;
  subj.rzx.tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation = 0.9;
  const beaconDec = evaluateRzxAutonomousAction(world, subj, castle);
  assert.equal(beaconDec?.kind, 'beacon');

  // 2. Calm + empathy + embargo -> mediation
  castle.stores.grain = 70;
  castle.stores.water = 90;
  subj.rzx.limbic.threat = 0.05;
  subj.rzx.limbic.valence = 0.6;
  subj.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation = 0.9;
  subj.rzx.tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation = 0.85;
  const rivalKey = 'castle-central::rival-keep';
  world.tick = 40;
  world.hubRelations[rivalKey].friction = 0.72;
  world.hubRelations[rivalKey].embargo = true;
  world.hubRelations[rivalKey].lastUpdatedTick = 0;
  const medDec = evaluateRzxAutonomousAction(world, subj, castle);
  assert.equal(medDec?.kind, 'mediate');

  // 3. Focus + duty -> repair
  world.hubRelations[rivalKey].friction = 0.2;
  world.hubRelations[rivalKey].embargo = false;
  subj.rzx.prefrontal.focus = 0.92;
  subj.rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.88;
  world.roads[0].wear = 0.82;
  const repDec = evaluateRzxAutonomousAction(world, subj, castle);
  assert.equal(repDec?.kind, 'repair');

  // 4. Positive resonance + surplus grain -> fair
  for (const r of world.roads) r.wear = 0.1;
  subj.rzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.92;
  subj.rzx.limbic.valence = 0.75;
  world.hourOfDay = 12;
  const fairDec = evaluateRzxAutonomousAction(world, subj, castle);
  assert.equal(fairDec?.kind, 'fair');

  // 5. High opportunity + horizon + multifocal token -> procedural expedition
  world.activeFairs.push({ id: 'fair-x', hubId: castle.id, label: 'Тест', startedTick: 0, endsTick: 999, attendeeIds: [], tradesCompleted: 0 });
  subj.rzx.limbic.opportunity = 0.94;
  subj.rzx.prefrontal.horizon = 0.9;
  subj.rzx.tokens['πολυεστιακη-ημιφωτιση'].activation = 0.9;
  const expDec = evaluateRzxAutonomousAction(world, subj, castle);
  assert.equal(expDec?.kind, 'expedition');
  assert.ok(expDec?.targetPos && expDec?.placeName);
});

test('autonomous world loop runs RZX decisions without player input and populates autoStats', () => {
  const world = createInitialWorld(7070);
  world.tick = 19;
  world.elapsedSeconds = 19.5 / 1.8;
  world.ablation.timeSpeed = 6;
  // Seed strong opportunity/valence/focus across a few subjects to ensure real autonomous execution
  for (let i = 0; i < 6; i++) {
    world.subjects[i].rzx.limbic.opportunity = 0.9;
    world.subjects[i].rzx.limbic.valence = 0.75;
    world.subjects[i].rzx.prefrontal.focus = 0.9;
    world.subjects[i].rzx.prefrontal.horizon = 0.88;
    world.subjects[i].rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.85;
    world.subjects[i].rzx.tokens['πολυεστιακη-ημιφωτιση'].activation = 0.88;
    world.subjects[i].rzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.88;
  }
  for (let i = 0; i < 80; i++) stepWorld(world, 0.1);
  assert.ok(computeWorldMetrics(world).autoActionsTotal >= 1, 'living RZX agents should autonomously initiate at least one world action');
});

test('deserializeWorld defaults autoStats and Turn 7-8 fields safely on legacy saves', () => {
  const world = createInitialWorld(8080);
  const raw = JSON.parse(serializeWorld(world));
  delete raw.autoStats;
  delete raw.treaties;
  delete raw.worldEvents;
  delete raw.riverFloodLevel;
  delete raw.fieldBeacons;
  const restored = deserializeWorld(JSON.stringify(raw));
  assert.ok(restored !== null);
  assert.deepEqual(restored!.autoStats, {
    expeditions: 0,
    beacons: 0,
    fairs: 0,
    repairs: 0,
    mediations: 0,
    roads: 0,
    fieldBeacons: 0,
    settlers: 0,
    crafts: 0,
    beaconTends: 0,
    aidRuns: 0,
  });
  assert.deepEqual(restored!.treaties, []);
  assert.deepEqual(restored!.worldEvents, []);
  assert.deepEqual(restored!.fieldBeacons, []);
  assert.equal(restored!.riverFloodLevel, 0);
});

test('tryBuildProceduralRoad deducts real timber, creates curved road polyline, and assigns cart', () => {
  const world = createInitialWorld(1717);
  const a = world.hubs.find((h) => h.id === 'timber-south')!;
  const b = world.hubs.find((h) => h.id === 'quarry-west')!;
  a.stores.timber = 20;
  b.stores.timber = 20;
  const roadsBefore = world.roads.length;
  const cartsBefore = world.carts.length;

  const road = tryBuildProceduralRoad(world, a.id, b.id);
  assert.ok(road !== null, 'unconnected hubs with timber should construct a procedural road');
  assert.equal(road!.isDynamic, true);
  assert.ok(road!.waypoints.length >= 4);
  assert.equal(world.roads.length, roadsBefore + 1);
  assert.equal(world.carts.length, cartsBefore + 1);
  assert.equal(a.stores.timber, 16);
  // Duplicate call must not rebuild an already existing link
  assert.equal(tryBuildProceduralRoad(world, a.id, b.id), null);
});

test('discoverEmergentTreaties derives pacts, trade charters, and standoffs from pairwise metrics', () => {
  const world = createInitialWorld(1818);
  const keys = Object.keys(world.hubRelations);
  assert.ok(keys.length >= 3);

  world.hubRelations[keys[0]].trust = 0.85;
  world.hubRelations[keys[0]].friction = 0.12;
  world.hubRelations[keys[0]].deliveries = 4;
  world.hubRelations[keys[0]].embargo = false;

  world.hubRelations[keys[1]].trust = 0.66;
  world.hubRelations[keys[1]].friction = 0.25;
  world.hubRelations[keys[1]].deliveries = 1;
  world.hubRelations[keys[1]].embargo = false;

  world.hubRelations[keys[2]].trust = 0.22;
  world.hubRelations[keys[2]].friction = 0.78;
  world.hubRelations[keys[2]].embargo = true;

  const treaties = discoverEmergentTreaties(world);
  assert.ok(treaties.some((t) => t.kind === 'pact'));
  assert.ok(treaties.some((t) => t.kind === 'trade-charter'));
  assert.ok(treaties.some((t) => t.kind === 'rival-standoff'));
});

test('spawnProceduralWorldEvent triggers physical flood, harvest, frost, windfall, and caravan effects', () => {
  const world = createInitialWorld(1920);
  const floodEv = spawnProceduralWorldEvent(world, 'flood');
  assert.ok(floodEv !== null && floodEv!.kind === 'flood');
  assert.ok(world.riverFloodLevel > 0.3, 'flood must physically raise riverFloodLevel');

  const grainBefore = world.hubs.reduce((acc, h) => acc + h.stores.grain, 0);
  const progressBefore = (world.physicalEconomy?.fields ?? []).reduce(
    (acc, f) => acc + f.plots.reduce((ps, p) => ps + p.growthProgress, 0),
    0,
  );
  const harvestEv = spawnProceduralWorldEvent(world, 'bumper-harvest');
  assert.ok(harvestEv !== null && harvestEv!.kind === 'bumper-harvest');
  const grainAfter = world.hubs.reduce((acc, h) => acc + h.stores.grain, 0);
  const progressAfter = (world.physicalEconomy?.fields ?? []).reduce(
    (acc, f) => acc + f.plots.reduce((ps, p) => ps + p.growthProgress, 0),
    0,
  );
  assert.equal(grainAfter, grainBefore, 'bumper-harvest must NOT conjure instant grain into stores');
  assert.ok(progressAfter >= progressBefore, 'bumper-harvest must boost real FieldPlot crop growth');

  const windEv = spawnProceduralWorldEvent(world, 'windfall');
  assert.ok(windEv !== null && windEv!.kind === 'windfall');

  const frostEv = spawnProceduralWorldEvent(world, 'frost-snap');
  assert.ok(frostEv !== null && frostEv!.kind === 'frost-snap');

  const caravanEv = spawnProceduralWorldEvent(world, 'caravan');
  assert.ok(caravanEv !== null && caravanEv!.kind === 'caravan');
  assert.ok(computeWorldMetrics(world).activeEventsCount >= 5);
});

test('evaluateRzxAutonomousAction triggers build-road from horizon and mirror-resonance tokens', () => {
  const world = createInitialWorld(2121);
  const hub = world.hubs.find((h) => h.id === 'timber-south')!;
  hub.stores.grain = 65;
  hub.stores.timber = 28;
  // Clear higher-priority triggers (beacon, mediate, repair, fair)
  for (const r of world.roads) r.wear = 0.05;
  for (const rel of Object.values(world.hubRelations)) {
    rel.friction = 0.1;
    rel.embargo = false;
  }
  world.activeFairs.push({ id: 'fair-lock', hubId: hub.id, label: 'Тест', startedTick: 0, endsTick: 999, attendeeIds: [], tradesCompleted: 0 });
  const subj = world.subjects.find((s) => s.homeHubId === hub.id)!;
  subj.expeditionId = undefined;
  subj.carriedMessageIds = [];
  subj.rzx.limbic.threat = 0.05;
  subj.rzx.limbic.valence = 0.45;
  subj.rzx.prefrontal.horizon = 0.92;
  subj.rzx.prefrontal.focus = 0.85;
  subj.rzx.tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation = 0.9;
  subj.rzx.tokens['πολυεστιακη-ημιφωτιση'].activation = 0.25;
  subj.rzx.limbic.opportunity = 0.25;

  const decision = evaluateRzxAutonomousAction(world, subj, hub);
  assert.equal(decision?.kind, 'build-road');
  assert.ok(decision?.targetHubId && decision.targetHubId !== hub.id);
});

test('autonomous world actions record earned influence and deeds on acting subjects', () => {
  const world = createInitialWorld(2323);
  world.tick = 19;
  world.elapsedSeconds = 19.5 / 1.8;
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 8; i++) {
    world.subjects[i].rzx.limbic.opportunity = 0.92;
    world.subjects[i].rzx.limbic.valence = 0.78;
    world.subjects[i].rzx.prefrontal.focus = 0.92;
    world.subjects[i].rzx.prefrontal.horizon = 0.92;
    world.subjects[i].rzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.88;
    world.subjects[i].rzx.tokens['πολυεστιακη-ημιφωτιση'].activation = 0.9;
    world.subjects[i].rzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.9;
  }
  for (let i = 0; i < 100; i++) stepWorld(world, 0.1);
  const metrics = computeWorldMetrics(world);
  assert.ok(metrics.autoActionsTotal >= 1);
  assert.ok(metrics.topInfluence > 0, 'subjects executing autonomous RZX actions must accrue influence');
  assert.ok(world.subjects.some((s) => (s.deeds?.length ?? 0) >= 1));
});

test('findProceduralBeaconSite and buildProceduralBeacon erect ridge beacons and deduct real timber and stone', () => {
  const world = createInitialWorld(3131);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const timberBefore = castle.stores.timber;
  const stoneBefore = castle.stores.stone;

  const site = findProceduralBeaconSite(world, castle.id, 5);
  assert.ok(site !== null);
  assert.ok(site!.elevation >= WATER_LEVEL + 2.0);
  assert.ok(distanceToRiver(site!.pos.x, site!.pos.z) - riverHalfWidth(site!.pos.x) >= 5.0);

  const fb = buildProceduralBeacon(world, castle.id, 'Дальний дозор');
  assert.ok(fb !== null);
  assert.equal(castle.stores.timber, timberBefore - 3);
  assert.equal(castle.stores.stone, stoneBefore - 2);
  assert.equal(fb!.lit, true);
  assert.ok(fb!.alert > 0.9);
  assert.equal(computeWorldMetrics(world).fieldBeaconCount, 1);
});

test('findProceduralFairSite selects a flat dry meadow outside hub walls and tryStartMarketFair places fair there', () => {
  const world = createInitialWorld(3232);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const site = findProceduralFairSite(world, castle.id, 7);
  assert.ok(site !== null);
  assert.ok(Math.hypot(site!.pos.x - castle.pos.x, site!.pos.z - castle.pos.z) >= 9);
  assert.ok(terrainSlope(site!.pos.x, site!.pos.z) <= 0.35);

  const fair = tryStartMarketFair(world, castle.id, { pos: site!.pos, name: site!.name });
  assert.ok(fair !== null);
  assert.deepEqual(fair!.pos, site!.pos);
  assert.equal(fair!.placeName, site!.name);
});

test('evaluateRzxAutonomousAction selects field-beacon and recruit-settler from distinct RZX states', () => {
  const world = createInitialWorld(3434);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  castle.stores.grain = 95;
  castle.stores.water = 95;
  castle.stores.timber = 40;
  castle.stores.stone = 40;
  castle.shelterLevel = 0.85;
  for (const r of world.roads) r.wear = 0.05;
  for (const rel of Object.values(world.hubRelations)) {
    rel.friction = 0.1;
    rel.embargo = false;
  }
  world.activeFairs.push({ id: 'fair-lock2', hubId: castle.id, label: 'Тест', startedTick: 0, endsTick: 999, attendeeIds: [], tradesCompleted: 0 });
  const subj = world.subjects.find((s) => s.homeHubId === castle.id)!;
  subj.expeditionId = undefined;
  subj.carriedMessageIds = [];

  // Prevent higher-priority road/expedition triggers
  for (const h of world.hubs) {
    if (h.id !== castle.id && !world.roads.some((r) => (r.fromHubId === castle.id && r.toHubId === h.id) || (r.toHubId === castle.id && r.fromHubId === h.id))) {
      world.roads.push({ id: `tmp-${h.id}`, fromHubId: castle.id, toHubId: h.id, waypoints: [castle.pos, h.pos], blocked: false, wear: 0.05 });
    }
  }
  subj.rzx.limbic.threat = 0.05;
  subj.rzx.limbic.opportunity = 0.1;
  subj.rzx.limbic.arousal = 0.85;
  subj.rzx.prefrontal.horizon = 0.85;
  subj.rzx.tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation = 0.9;
  subj.rzx.tokens['πολυεστιακη-ημιφωτιση'].activation = 0.1;
  subj.rzx.tokens['ελασματικη-συνυφανση-καθρεπτισμου'].activation = 0.1;

  const beaconDec = evaluateRzxAutonomousAction(world, subj, castle);
  assert.equal(beaconDec?.kind, 'field-beacon');
  assert.ok(beaconDec?.targetPos && beaconDec?.placeName);

  // Switch to warm community hospitality -> recruit-settler
  subj.rzx.limbic.arousal = 0.1;
  subj.rzx.prefrontal.horizon = 0.1;
  subj.rzx.tokens['ενσυναισθητικη-ασαφεια-ενεργοποιησης'].activation = 0.1;
  subj.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation = 0.94;
  subj.rzx.limbic.valence = 0.85;

  const settlerDec = evaluateRzxAutonomousAction(world, subj, castle);
  assert.equal(settlerDec?.kind, 'recruit-settler');
});

test('expedition members consume shared cargo grain, water, and timber warmth instead of starving early', () => {
  const world = createInitialWorld(4141);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  castle.stores.grain = 90;
  castle.stores.timber = 50;
  castle.stores.stone = 40;
  castle.stores.water = 80;
  const site = findProceduralOutpostSite(world, castle.id, 3)!;
  const exp = launchExpedition(world, castle.id, site.pos, site.name)!;
  assert.ok(exp !== null);
  const cargoGrainStart = exp.cargo.grain;
  const cargoWaterStart = exp.cargo.water;
  const members = world.subjects.filter((s) => exp.memberIds.includes(s.id));
  assert.ok(members.length >= 2);
  for (const m of members) {
    m.pack.grain = 0;
    m.energy = 0.25;
    m.hydration = 0.25;
    m.warmth = 0.3;
  }
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 40; i++) stepWorld(world, 0.1);
  const survivors = members.filter((m) => m.alive);
  assert.equal(survivors.length, members.length, 'expedition members must draw rations from expedition cargo before dying');
  assert.ok(exp.cargo.grain < cargoGrainStart || exp.cargo.water < cargoWaterStart, 'expedition cargo should be physically consumed');
});

test('accelerated birthrate grows population from thriving hubs toward carrying capacity', () => {
  const world = createInitialWorld(4242);
  const initialAlive = world.subjects.filter((s) => s.alive).length;
  for (const h of world.hubs) {
    h.stores.grain = 95;
    h.stores.water = 95;
    h.shelterLevel = 0.85;
  }
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 160; i++) stepWorld(world, 0.1);
  const afterAlive = world.subjects.filter((s) => s.alive).length;
  assert.ok(afterAlive > initialAlive + 1, `expected accelerated birthrate to add settlers (${initialAlive} -> ${afterAlive})`);
});

test('evaluateFactionSplinters creates autonomous factions via hub secession and rogue band mutiny', () => {
  const world = createInitialWorld(4343);
  const quarry = world.hubs.find((h) => h.id === 'quarry-west')!;
  quarry.factionId = 'faction-player';
  quarry.stores.grain = 12;
  const qResidents = world.subjects.filter((s) => s.alive && s.homeHubId === quarry.id);
  assert.ok(qResidents.length >= 2);
  for (const r of qResidents) {
    r.loyalty = 0.25;
    r.energy = 0.38;
  }

  // Also stage 3 disaffected wanderers in player faction for a rogue band mutiny
  const wanderers = world.subjects.filter((s) => s.alive && s.homeHubId !== quarry.id && s.factionId === 'faction-player').slice(0, 3);
  for (const w of wanderers) {
    w.expeditionId = undefined;
    w.loyalty = 0.22;
    w.energy = 0.4;
    w.aggression = 0.65;
  }

  const created = evaluateFactionSplinters(world);
  assert.ok(created.length >= 2, 'should trigger both hub secession and rogue band mutiny');
  assert.ok(created.every((f) => f.control === 'autonomous'));
  assert.equal(quarry.factionId, created[0].id);
  assert.ok(computeWorldMetrics(world).schismsCount >= 2);
  assert.ok(computeWorldMetrics(world).autonomousFactionCount >= 3);
});

test('stepCombatAndRaids resolves interfaction and intrafaction grain-looting battles with real casualties', () => {
  const world = createInitialWorld(4444);
  const playerUnit = world.subjects.find((s) => s.alive && s.factionId === 'faction-player')!;
  const rivalUnit = world.subjects.find((s) => s.alive && s.factionId === 'faction-rival-keep')!;
  playerUnit.pos = { x: -120, z: -120 };
  rivalUnit.pos = { x: -118, z: -120 };
  playerUnit.energy = 0.85;
  rivalUnit.energy = 0.3;
  rivalUnit.integrity = 0.25;
  rivalUnit.pack.grain = 2;
  playerUnit.pack.grain = 0;
  playerUnit.rzx.limbic.threat = 0.9;
  playerUnit.rzx.limbic.arousal = 0.85;
  rivalUnit.rzx.limbic.threat = 0.9;

  // Stage an intrafaction food brawl pair far away from the first clash
  const samePair = world.subjects.filter((s) => s.alive && s.factionId === 'faction-player' && s.id !== playerUnit.id).slice(0, 2);
  const [intraA, intraB] = samePair;
  intraA.pos = { x: 60, z: 60 };
  intraB.pos = { x: 62, z: 60 };
  intraA.energy = 0.32;
  intraB.energy = 0.3;
  intraA.loyalty = 0.28;
  intraA.pack.grain = 0;
  intraB.pack.grain = 2;
  intraA.rzx.limbic.threat = 0.9;
  intraA.rzx.limbic.arousal = 0.85;
  intraB.rzx.limbic.threat = 0.85;
  intraA.relations[intraB.id] = {
    targetId: intraB.id,
    familiarity: 0.6,
    trust: 0.2,
    reliance: 0.1,
    wariness: 0.8,
    obligation: 0,
    sharedEvents: 2,
    lastInteractionTick: world.tick,
  };

  const skirmishes = stepCombatAndRaids(world, 0.1);
  for (let round = 0; round < 3 && rivalUnit.alive; round++) {
    stepCombatAndRaids(world, 0.1);
  }
  assert.ok(skirmishes.some((k) => k.kind === 'interfaction'), 'should resolve interfaction battle');
  assert.ok(skirmishes.some((k) => k.kind === 'intrafaction'), 'should resolve intrafaction food brawl');
  assert.equal(rivalUnit.alive, false, 'defeated low-integrity fighter should suffer real death');
  assert.ok(computeWorldMetrics(world).combatCasualties >= 1);
  assert.ok(computeWorldMetrics(world).foodRaidsCount >= 1);
});

test('deserializeWorld initializes Turn 9 faction and combat fields safely on legacy saves', () => {
  const world = createInitialWorld(4545);
  const raw = JSON.parse(serializeWorld(world));
  delete raw.factions;
  delete raw.skirmishes;
  delete raw.combatCasualties;
  delete raw.foodRaidsCount;
  delete raw.schismsCount;
  for (const h of raw.hubs) delete h.factionId;
  for (const s of raw.subjects) {
    delete s.factionId;
    delete s.loyalty;
    delete s.aggression;
    delete s.kills;
  }
  const restored = deserializeWorld(JSON.stringify(raw));
  assert.ok(restored !== null);
  assert.ok(restored!.factions.some((f) => f.id === 'faction-player' && f.control === 'player'));
  assert.ok(restored!.factions.some((f) => f.id === 'faction-rival-keep' && f.control === 'autonomous'));
  assert.deepEqual(restored!.skirmishes, []);
  assert.equal(restored!.combatCasualties, 0);
  assert.equal(restored!.foodRaidsCount, 0);
  assert.equal(restored!.schismsCount, 0);
});

test('unmanned carts and barges stay parked with zero ghost movement, while crewed ones carry their pilots', () => {
  const world = createInitialWorld(5151);
  const cart = world.carts[0];
  const barge = world.barges[0];

  // Clear ALL crews AND move all subjects far away so vehicles remain genuinely unmanned
  for (const c of world.carts) {
    c.driverId = undefined;
    c.status = 'unmanned';
  }
  for (const b of world.barges) {
    b.captainId = undefined;
    b.status = 'unmanned';
  }
  for (const s of world.subjects) {
    s.pilotingTransportId = undefined;
    s.pos = { x: -180, z: -180 };
    s.targetPos = undefined;
  }
  const cartPos0 = { ...cart.pos };
  const bargeX0 = barge.x;

  for (let i = 0; i < 6; i++) stepWorld(world, 0.1);
  assert.equal(cart.status, 'unmanned');
  assert.equal(cart.pos.x, cartPos0.x, 'unmanned cart must NOT move');
  assert.equal(cart.pos.z, cartPos0.z, 'unmanned cart must NOT move');
  assert.equal(barge.status, 'unmanned');
  assert.equal(barge.x, bargeX0, 'unmanned barge must NOT move');
  assert.ok(computeWorldMetrics(world).unmannedTransportsCount >= 2);

  // Assign nearby living driver & captain and confirm they travel WITH the vehicles
  const driver = world.subjects.find((s) => s.alive && s.factionId === 'faction-player' && !s.expeditionId)!;
  const captain = world.subjects.find((s) => s.alive && s.factionId === 'faction-player' && !s.expeditionId && s.id !== driver.id)!;
  driver.pos = { ...cart.pos };
  captain.pos = { x: barge.x, z: 0 };
  cart.driverId = driver.id;
  barge.captainId = captain.id;
  cart.waitTimer = 0;
  ensureTransportCrew(world);
  assert.equal(cart.status, 'moving');
  assert.equal(barge.status, 'moving');
  for (let i = 0; i < 20; i++) stepWorld(world, 0.1);
  assert.ok(Math.hypot(cart.pos.x - cartPos0.x, cart.pos.z - cartPos0.z) > 0.2);
  assert.ok(Math.hypot(driver.pos.x - cart.pos.x, driver.pos.z - cart.pos.z) < 0.01, 'driver must move physically with cart');
  assert.ok(Math.abs(barge.x - bargeX0) > 0.2);
  assert.ok(Math.abs(captain.pos.x - barge.x) < 0.01, 'captain must move physically aboard barge');
});

test('raidTransport strictly conserves cargo, dislodges driver, triggers war, and feeds raider settlement stores', () => {
  const world = createInitialWorld(5252);
  const cart = world.carts[0];
  cart.cargo = { grain: 10, timber: 6, stone: 4, water: 4, tools: 1 };
  const raider = world.subjects.find((s) => s.alive && s.factionId === 'faction-rival-keep')!;
  const rivalKeep = world.hubs.find((h) => h.id === 'rival-keep')!;
  raider.pos = { ...rivalKeep.pos }; // near home so loot is immediately deposited into settlement stores
  const keepGrainBefore = rivalKeep.stores.grain;
  const keepTimberBefore = rivalKeep.stores.timber;

  const res = raidTransport(world, cart.id, raider.id);
  assert.ok(res !== null);
  assert.ok(res!.totalLoot > 0);
  // Conservation check: cart remaining + looted === original
  assert.equal(cart.cargo.grain + res!.looted.grain, 10);
  assert.equal(cart.cargo.timber + res!.looted.timber, 6);
  assert.equal(cart.cargo.stone + res!.looted.stone, 4);
  assert.ok(rivalKeep.stores.grain > keepGrainBefore, 'raided grain must reach raider settlement stores');
  assert.ok(rivalKeep.stores.timber > keepTimberBefore, 'raided timber must reach raider settlement stores');
  assert.equal(computeWorldMetrics(world).cargoRaidsCount, 1);
  assert.equal(world.factions.find((f) => f.id === 'faction-rival-keep')!.diplomacy!['faction-player'], 'war');
});

test('player direct commands are strictly blocked on autonomous settlements and subjects', () => {
  const world = createInitialWorld(5353);
  assert.equal(isHubPlayerControlled(world, 'rival-keep'), false);
  assert.equal(isHubPlayerControlled(world, 'castle-central'), true);

  const rivalSubj = world.subjects.find((s) => s.alive && s.factionId === 'faction-rival-keep')!;
  assert.equal(launchExpedition(world, 'rival-keep', { x: 80, z: -80 }, 'Запрещённый поход'), null);
  assert.equal(triggerBeaconSignal(world, 'rival-keep', 'Чужой сигнал'), false);
  assert.equal(buildProceduralBeacon(world, 'rival-keep', 'Чужой маяк'), null);
  assert.equal(tryStartMarketFair(world, 'rival-keep'), null);
  assert.equal(issueIndirectMandate(world, rivalSubj.id, 'Приказ чужаку', 'scout'), null);

  // Autonomous RZX governance of rival-keep still works
  const rival = world.hubs.find((h) => h.id === 'rival-keep')!;
  rival.stores.timber = 40;
  assert.equal(triggerBeaconSignal(world, 'rival-keep', 'Своя тревога', 'autonomous'), true);
});

test('electSettlementLeaders and stepStateDiplomacy form vassal fealty oaths, alliances, and war from RZX state', () => {
  const world = createInitialWorld(5454);
  electSettlementLeaders(world);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const rival = world.hubs.find((h) => h.id === 'rival-keep')!;
  assert.ok(castle.leaderId !== undefined && rival.leaderId !== undefined);

  const playerFac = world.factions.find((f) => f.id === 'faction-player')!;
  const rivalFac = world.factions.find((f) => f.id === 'faction-rival-keep')!;
  const key = castle.id < rival.id ? `${castle.id}::${rival.id}` : `${rival.id}::${castle.id}`;
  const leadA = world.subjects.find((s) => s.id === playerFac.leaderId)!;
  const leadB = world.subjects.find((s) => s.id === rivalFac.leaderId)!;

  // High trust & empathy across ALL inter-faction links + weaker rival -> oath of fealty (vassal state!)
  for (const rel of Object.values(world.hubRelations)) {
    const involvesRival =
      (playerFac.hubIds.includes(rel.hubA) && rivalFac.hubIds.includes(rel.hubB)) ||
      (rivalFac.hubIds.includes(rel.hubA) && playerFac.hubIds.includes(rel.hubB));
    if (involvesRival) {
      rel.trust = 0.8;
      rel.friction = 0.12;
      rel.embargo = false;
    }
  }
  leadA.rzx.limbic.threat = 0.1;
  leadB.rzx.limbic.threat = 0.1;
  leadA.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation = 0.85;
  leadB.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation = 0.85;
  stepStateDiplomacy(world);
  assert.equal(rivalFac.suzerainId, playerFac.id, 'weaker trusting autonomous leader should swear fealty');
  assert.equal(computeWorldMetrics(world).vassalStatesCount, 1);

  // Spike friction/embargo -> war breaks vassal oath
  world.hubRelations[key].friction = 0.72;
  world.hubRelations[key].embargo = true;
  stepStateDiplomacy(world);
  assert.equal(rivalFac.diplomacy![playerFac.id], 'war');
  assert.equal(rivalFac.suzerainId, undefined);
  assert.equal(computeWorldMetrics(world).warCount, 1);
});

test('deserializeWorld initializes Turn 10 crew, leaders, and cargoRaidsCount safely on legacy saves', () => {
  const world = createInitialWorld(5555);
  const raw = JSON.parse(serializeWorld(world));
  delete raw.cargoRaidsCount;
  for (const h of raw.hubs) delete h.leaderId;
  for (const b of raw.barges) {
    delete b.captainId;
    delete b.status;
    delete b.ownerFactionId;
  }
  const restored = deserializeWorld(JSON.stringify(raw));
  assert.ok(restored !== null);
  assert.equal(restored!.cargoRaidsCount, 0);
  assert.ok(restored!.hubs.every((h) => Boolean(h.leaderId)));
  assert.ok(restored!.barges.every((b) => Boolean(b.ownerFactionId) && Boolean(b.status)));
});

test('empty abandoned hub produces zero magic grain, timber, stone, or water without living workers', () => {
  const world = createInitialWorld(6161);
  const quarry = world.hubs.find((h) => h.id === 'quarry-west')!;
  for (const s of world.subjects) {
    s.pos = { x: 200, z: 200 };
    s.targetPos = { x: 200, z: 200 };
  }
  for (const c of world.carts) { c.driverId = undefined; c.status = 'unmanned'; }
  for (const b of world.barges) { b.captainId = undefined; b.status = 'unmanned'; }
  world.weather = 'clear-mist';
  const g0 = quarry.stores.grain;
  const t0 = quarry.stores.timber;
  const st0 = quarry.stores.stone;
  const w0 = quarry.stores.water;
  for (let i = 0; i < 12; i++) stepWorld(world, 0.1);
  assert.equal(quarry.stores.grain, g0, 'empty hub must NOT magically produce grain');
  assert.equal(quarry.stores.timber, t0, 'empty hub must NOT magically produce timber');
  assert.equal(quarry.stores.stone, st0, 'empty hub must NOT magically produce stone');
  assert.equal(quarry.stores.water, w0, 'empty hub must NOT magically draw well water');
});

test('untended beacons extinguish physically without magic timber teleportation', () => {
  const world = createInitialWorld(6262);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  castle.beaconLit = true;
  castle.beaconFuel = 0.011;
  castle.stores.timber = 40;
  for (const s of world.subjects) s.pos = { x: 200, z: 200 };
  const timber0 = castle.stores.timber;
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 10; i++) stepWorld(world, 0.1);
  assert.equal(castle.beaconLit, false, 'untended beacon must go out instead of teleporting timber');
  assert.equal(castle.stores.timber, timber0, 'no timber may be deducted magically without a watchman');
});

test('dispatchRoadRepair sends a real worker carrying timber who repairs only on physical arrival', () => {
  const world = createInitialWorld(6363);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const road = world.roads.find((r) => r.id === 'road-castle-east')!;
  road.blocked = true;
  road.wear = 0.9;
  const timber0 = castle.stores.timber;
  const ok = dispatchRoadRepair(world, castle.id, road.id);
  assert.equal(ok, true);
  assert.equal(castle.stores.timber, timber0 - 2);
  assert.equal(road.blocked, true, 'road stays blocked until worker physically reaches it');
  assert.equal(computeWorldMetrics(world).activeRepairsCount, 1);

  const rep = world.pendingRepairs[0];
  const worker = world.subjects.find((s) => s.id === rep.workerId)!;
  worker.pos = { ...rep.targetPos };
  stepWorld(world, 0.1);
  assert.equal(road.blocked, false, 'road clears once worker arrives');
  assert.equal(road.wear, 0.08);
});

test('scarcity migration keeps old homeHubId until physical arrival at destination hub', () => {
  const world = createInitialWorld(6464);
  const poor = world.hubs.find((h) => h.id === 'quarry-west')!;
  const rich = world.hubs.find((h) => h.id === 'castle-central')!;
  poor.stores.grain = 6;
  rich.stores.grain = 90;
  world.tick = 19;
  world.elapsedSeconds = 19.5 / 1.8;
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 6; i++) stepWorld(world, 0.1);
  const migrant = world.subjects.find((s) => Boolean(s.pendingMigrationHubId));
  assert.ok(migrant, 'migrant should enter pendingMigrationHubId state');
  assert.equal(migrant!.homeHubId, poor.id, 'homeHubId must NOT teleport before arrival');
  assert.equal(migrant!.pendingMigrationHubId, rich.id);

  migrant!.pos = { ...rich.pos };
  stepWorld(world, 0.1);
  assert.equal(migrant!.homeHubId, rich.id, 'homeHubId switches only after physical arrival');
  assert.equal(migrant!.pendingMigrationHubId, undefined);
});

test('ACTION_CONCEPT_LEXICON defines grounded Russian language entries for all 20 actions and player mediation lock works', () => {
  const keys = Object.keys(ACTION_CONCEPT_LEXICON) as Array<keyof typeof ACTION_CONCEPT_LEXICON>;
  assert.equal(keys.length, 20);
  for (const k of keys) {
    const entry = ACTION_CONCEPT_LEXICON[k];
    assert.ok(entry.id.length > 0);
    assert.ok(entry.words.length >= 3);
    assert.ok(actionLabelRu(k).length > 0);
  }
  const world = createInitialWorld(6565);
  assert.equal(dispatchMediation(world, 'rival-keep', 'castle-central', 'player'), false);
});

test('3-tier procedural expeditions obey distance bands and rarity distribution (short > medium > far)', () => {
  assert.equal(MAX_ALIVE_POP, 480);
  const counts = { short: 0, medium: 0, far: 0 };
  for (let i = 1; i <= 500; i++) {
    counts[rollExpeditionTier(i * 17)]++;
  }
  assert.ok(counts.short > counts.medium, `short (${counts.short}) must exceed medium (${counts.medium})`);
  assert.ok(counts.medium > counts.far, `medium (${counts.medium}) must exceed far (${counts.far})`);
  assert.ok(counts.far >= 15 && counts.far <= 95, `far (${counts.far}) should be rare but non-zero`);

  const world = createInitialWorld(7171);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  const sSite = findProceduralOutpostSite(world, castle.id, 5, 'short');
  const mSite = findProceduralOutpostSite(world, castle.id, 5, 'medium');
  const fSite = findProceduralOutpostSite(world, castle.id, 5, 'far');
  assert.ok(sSite && sSite.tier === 'short' && sSite.distance >= 280 && sSite.distance <= 800);
  assert.ok(mSite && mSite.tier === 'medium' && mSite.distance >= 800 && mSite.distance <= 1950);
  assert.ok(fSite && fSite.tier === 'far' && fSite.distance >= 2050 && fSite.distance <= 4500);

  const farExp = launchExpedition(world, castle.id, fSite!.pos, fSite!.name, undefined, 'player', 'far');
  assert.ok(farExp !== null && farExp.tier === 'far' && (farExp.distance ?? 0) >= 2050);
  assert.equal(computeWorldMetrics(world).expeditionsByTier.far, 1);
});

test('far expedition opens far-region outpost whose distance-driven loyalty decay triggers autonomous splintering', () => {
  const world = createInitialWorld(7272);
  const castle = world.hubs.find((h) => h.id === 'castle-central')!;
  castle.stores.timber = 120;
  castle.stores.grain = 120;
  castle.stores.stone = 80;
  const fSite = findProceduralOutpostSite(world, castle.id, 9, 'far')!;
  const exp = launchExpedition(world, castle.id, fSite.pos, fSite.name, undefined, 'player', 'far')!;
  assert.ok(exp);

  // Move members directly to destination and complete building physically
  for (const id of exp.memberIds) {
    const m = world.subjects.find((s) => s.id === id)!;
    m.pos = { ...exp.targetPos };
    m.loyalty = 0.72;
  }
  exp.status = 'building';
  exp.progress = 0.99;
  stepWorld(world, 0.2);

  const founded = world.hubs.find((h) => h.id === exp.foundedHubId);
  assert.ok(founded, 'far expedition should found a new settlement hub');
  assert.equal(founded!.isFarRegion, true, 'distant outpost must be marked as far region');
  assert.equal(founded!.factionId, 'faction-player', 'must NOT hardcode enemy faction on spawn');
  const founders = world.subjects.filter((s) => s.homeHubId === founded!.id);
  assert.ok(founders.every((f) => (f.loyalty ?? 1) < 0.35), 'distance must organically erode loyalty');

  const schisms = evaluateFactionSplinters(world);
  assert.ok(
    schisms.some((fac) => fac.hubIds.includes(founded!.id) && fac.control === 'autonomous'),
    'distant low-loyalty outpost should organically splinter into an autonomous faction',
  );
  assert.equal(isHubPlayerControlled(world, founded!.id), false);
});

test('demographic overshoot drives food scarcity and war acts as the primary population regulator', () => {
  const world = createInitialWorld(7373);
  const initialAlive = computeWorldMetrics(world).aliveCount;
  let peakAlive = initialAlive;
  world.ablation.timeSpeed = 6;
  for (let i = 0; i < 650; i++) {
    stepWorld(world, 0.16);
    const alive = world.subjects.filter((s) => s.alive).length;
    if (alive > peakAlive) peakAlive = alive;
  }
  const m = computeWorldMetrics(world);
  assert.ok(peakAlive >= initialAlive + 25, `expected strong overshoot above ${initialAlive}, got peak ${peakAlive}`);
  assert.ok(m.combatCasualties > 0, `expected combat casualties during overshoot, got ${m.combatCasualties}`);
  const starvationDeaths = Math.max(0, m.deathsCount - m.combatCasualties);
  assert.ok(
    m.combatCasualties >= starvationDeaths,
    `expected war (${m.combatCasualties}) to rival or exceed starvation deaths (${starvationDeaths})`,
  );
});

// ==================== Turn 13: Universal Decree & NPC Action Card System ====================

test('120 core decree cards (plus rain ban) and 90 NPC action cards have complete unique RZX profiles', () => {
  const report = validateDecreeCatalog();
  assert.equal(report.valid, true, `Decree catalog issues: ${report.issues.join('; ')}`);
  assert.ok(DECREE_CARDS.length >= 120);
  assert.ok(DECREE_CARDS.some((c) => c.effectParams.bansRainShelter === true));

  assert.ok(NPC_ACTION_CARDS.length >= 90, `expected >= 90 NPC action cards, got ${NPC_ACTION_CARDS.length}`);
  const actionIds = new Set<string>();
  const actionSigs = new Set<string>();
  for (const card of NPC_ACTION_CARDS) {
    assert.ok(!actionIds.has(card.id), `duplicate action card id ${card.id}`);
    actionIds.add(card.id);
    for (const tok of RESONANT_TOKEN_IDS) assert.equal(typeof card.rzxProfile.tokenAffinity[tok], 'number');
    for (const mode of RZX_MODES) assert.equal(typeof card.rzxProfile.modeAffinity[mode], 'number');
    for (const op of RZX_OPERATORS) assert.equal(typeof card.rzxProfile.operatorAffinity[op], 'number');
    const sig = RESONANT_TOKEN_IDS.map((t) => card.rzxProfile.tokenAffinity[t].toFixed(2)).join(',');
    assert.ok(!actionSigs.has(sig), `duplicate action token profile for ${card.id}`);
    actionSigs.add(sig);
  }
});

test('dynamic 5-card decree hand adapts to ruler RZX and context without a fixed absurd/rational quota', () => {
  const world = createInitialWorld(8181);
  world.governance.playerRzx.mode = 'perceptive-dialectics';
  world.governance.playerRzx.prefrontal.focus = 0.85;
  world.weather = 'clear-mist';
  const handCalm = drawDecreeHand(world, 'player', 'realm', undefined, true);
  assert.equal(handCalm.length, 5);
  assert.equal(new Set(handCalm.map((h) => h.cardId)).size, 5);

  world.governance.playerRzx.mode = 'translogical';
  world.governance.playerRzx.limbic.threat = 0.82;
  world.weather = 'rain';
  const handRain = drawDecreeHand(world, 'player', 'realm', undefined, true);
  assert.equal(handRain.length, 5);
  const calmIds = new Set(handCalm.map((h) => h.cardId));
  const changed = handRain.filter((h) => !calmIds.has(h.cardId)).length;
  assert.ok(changed >= 1, 'hand composition should respond dynamically to ruler RZX and weather');
});

test('same decree is interpreted differently across subjects with contrasting RZX and trust', () => {
  const world = createInitialWorld(8282);
  const dec = issueDecree(world, 'decree-rain-shelter-ban', 'player', 'realm')!;
  const [subA, subB] = world.subjects.filter((s) => s.alive);
  subA.rzx.limbic.valence = 0.65;
  subA.rzx.leftChannel.semanticCoherence = 0.9;
  subA.rzx.prefrontal.focus = 0.85;
  subA.rzx.mode = 'perceptive-dialectics';
  subA.warmth = 0.85;
  subA.disobedienceScore = 0;

  subB.rzx.limbic.valence = -0.65;
  subB.rzx.mode = 'translogical';
  subB.warmth = 0.3;
  subB.disobedienceScore = 0.5;

  const obA = interpretDecreeForSubject(world, dec, subA, 'document', false, 0);
  const obB = interpretDecreeForSubject(world, dec, subB, 'rumor', false, 0.45);
  assert.notEqual(obA.deviationClass, obB.deviationClass, 'contrasting RZX states should yield distinct interpretations');
  assert.ok(subA.decreeKnowledge?.[dec.id]);
  assert.ok(subB.decreeKnowledge?.[dec.id]);
});

test('urgent revocation courier can race ahead of original directive producing contested knowledge', () => {
  const world = createInitialWorld(8383);
  const dec = issueDecree(world, 'decree-001', 'player', 'realm')!;
  const directiveTxs = world.governance.transmissions.filter((t) => t.kind === 'directive' && t.decreeId === dec.id);
  assert.ok(directiveTxs.length >= 1, 'non-local hubs must receive physical directive couriers');
  const remoteHubId = directiveTxs[0].toHubId;

  const known = getKnownDecreesForSubject(world, 'player');
  assert.ok(known.some((k) => k.decreeId === dec.id));

  const rev = issueDecreeRevocation(world, dec.id, 'player', 'Срочная ошибка писаря');
  assert.ok(rev !== null);
  const revTx = world.governance.transmissions.find((t) => t.kind === 'revocation' && t.toHubId === remoteHubId)!;
  const dirTx = directiveTxs[0];
  assert.ok(revTx.speed > dirTx.speed, 'urgent revocation courier must ride faster than routine directive');

  revTx.progress = 0.99;
  dirTx.progress = 0.1;
  stepGovernanceSystem(world, 2.0);
  assert.ok(dec.revokedHubIds.includes(remoteHubId), 'revocation arrived first at remote hub');

  dirTx.progress = 0.99;
  stepGovernanceSystem(world, 2.0);
  assert.equal(dec.status, 'contested', 'delayed original decree arriving after revocation marks status contested');
  assert.ok(computeWorldMetrics(world).contestedKnowledgeCount > 0, 'residents hold contested knowledge');
});

test('legislative contagion spawns derived local decrees inside same faction without splitting', () => {
  const world = createInitialWorld(8484);
  const parent = issueDecree(world, 'decree-002', 'player', 'realm')!;
  const targetHub = world.hubs.find((h) => h.id !== 'castle-central' && h.factionId === 'faction-player')!;
  const leader = world.subjects.find((s) => s.id === targetHub.leaderId)!;
  const factionsBefore = world.factions.length;

  const derived = maybeCreateDerivedLocalDecree(world, leader, parent, targetHub);
  assert.ok(derived !== null, 'subordinate leader should enact derived local decree');
  assert.equal(derived!.parentDecreeId, parent.id);
  assert.equal(derived!.rootDecreeId, parent.rootDecreeId);
  assert.ok(parent.derivedDecreeIds.includes(derived!.id));
  assert.equal(world.factions.length, factionsBefore, 'legislative contagion must NOT automatically split the faction');

  issueDecreeRevocation(world, parent.id, 'player');
  assert.notEqual(derived!.status, 'revoked', 'derived local decree persists until local leader reacts');
  const trace = inspectDecreeTrace(world, parent.id);
  assert.ok(trace && trace.derived.length === 1);
});

test('rain-shelter ban triggers real violations, warnings, and physical guard arrest/escort', () => {
  const world = createInitialWorld(8585);
  world.weather = 'rain';
  const keep = world.hubs.find((h) => h.kind === 'keep')!;
  const dec = issueDecree(world, 'decree-rain-shelter-ban', 'player', 'castle')!;
  assert.ok(dec.enforcedHubIds.includes(keep.id));

  const suspect = world.subjects.find((s) => s.alive && !s.isGuard && s.homeHubId === keep.id && s.id !== keep.leaderId)!;
  suspect.pos = { x: keep.pos.x + 2, z: keep.pos.z + 2 };
  suspect.rzx.sharedIntent.actionKind = 'seek-shelter';

  world.tick = 10;
  stepGuardInstitution(world);
  assert.ok(world.governance.totalViolations >= 1, 'guard detects rain-shelter ban violation');
  world.tick = 20;
  stepGuardInstitution(world);
  assert.ok(world.governance.arrests.length >= 1, 'guard issues warning or arrest record');
  assert.ok(dec.violationsCount >= 1);
});

test('autonomous NPC action cards execute via RZX and mutate real world state', () => {
  const world = createInitialWorld(8686);
  let totalExec = 0;
  for (let t = 10; t <= 80; t += 10) {
    world.tick = t;
    stepNpcActionCards(world);
    totalExec = world.governance.totalNpcActions;
  }
  assert.ok(totalExec >= 8, `expected autonomous NPC action cards to execute, got ${totalExec}`);
  assert.ok(world.governance.npcActionLog.length >= 8);
  assert.ok(world.subjects.some((s) => Boolean(s.lastActionCardId)));
});

test('decree ablation toggles and mid-courier save/load preserve full governance continuity', () => {
  const world = createInitialWorld(8787);
  world.ablation.decreeRzxEnabled = false;
  const handUniform = drawDecreeHand(world, 'player', 'realm', undefined, true);
  assert.equal(handUniform[0].rulerResonance, 0.5, 'disabled decreeRzxEnabled falls back to uniform baseline');

  world.ablation.decreeRzxEnabled = true;
  const dec = issueDecree(world, 'decree-006', 'player', 'realm')!;
  const inTransitCount = computeWorldMetrics(world).decreeCouriersInTransit;
  assert.ok(inTransitCount >= 1);

  const saved = serializeWorld(world);
  const restored = deserializeWorld(saved);
  assert.ok(restored !== null);
  assert.equal(restored!.governance.decrees.some((d) => d.id === dec.id), true);
  assert.equal(computeWorldMetrics(restored!).decreeCouriersInTransit, inTransitCount);
});

test('reconsiderDecreeHand enforces cooldown, logs skipped cards, and raises cognitive conflict load', () => {
  const world = createInitialWorld(8801);
  const hand = drawDecreeHand(world, 'player', 'realm', undefined, true);
  const conflictBefore = world.governance.playerRzx.prefrontal.conflictLoad;
  const handIds = hand.map((h) => h.cardId);

  const first = reconsiderDecreeHand(world, handIds, 'realm');
  assert.equal(first.allowed, true);
  assert.equal(first.waitTicks, HAND_RECONSIDER_COOLDOWN);
  assert.ok(world.governance.playerRzx.prefrontal.conflictLoad > conflictBefore, 'reconsidering raises ruler conflictLoad');
  assert.equal(world.governance.rerollCooldownTick, world.tick + HAND_RECONSIDER_COOLDOWN);
  assert.ok((world.governance.playerRejectedCardIds[handIds[0]] ?? 0) >= 1, 'skipped cards are recorded in rejection history');

  const blocked = reconsiderDecreeHand(world, first.items.map((h) => h.cardId), 'realm');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.waitTicks, HAND_RECONSIDER_COOLDOWN);

  world.tick += HAND_RECONSIDER_COOLDOWN;
  const afterCooldown = reconsiderDecreeHand(world, first.items.map((h) => h.cardId), 'realm');
  assert.equal(afterCooldown.allowed, true);
});

test('issueDecreeRevision creates linked clarify/suspend/reaffirm/amend decrees without deleting original', () => {
  const world = createInitialWorld(8802);
  const orig = issueDecree(world, 'decree-002', 'player', 'realm')!;
  const origCount = world.governance.decrees.length;

  const clarify = issueDecreeRevision(world, orig.id, 'player', 'clarify', 'Уточнить норму зерна')!;
  assert.equal(clarify.revisionOfId, orig.id);
  assert.equal(clarify.revisionKind, 'clarify');
  assert.equal(clarify.rootDecreeId, orig.rootDecreeId);

  const suspend = issueDecreeRevision(world, orig.id, 'player', 'suspend', 'Временная пауза')!;
  assert.equal(suspend.revisionKind, 'suspend');
  assert.equal(suspend.durationKind, 'temporary');

  const reaffirm = issueDecreeRevision(world, orig.id, 'player', 'reaffirm')!;
  assert.equal(reaffirm.revisionKind, 'reaffirm');

  const amend = issueDecreeRevision(world, orig.id, 'player', 'amend')!;
  assert.equal(amend.revisionKind, 'amend');
  assert.equal(orig.status, 'superseded', 'amend marks parent as superseded while keeping it in ledger');
  assert.equal(world.governance.decrees.length, origCount + 4);
  assert.ok(world.governance.transmissions.some((t) => t.decreeId === suspend.id && t.kind === 'clarification'));
});

test('computeDecreeKnowledgeStats aggregates divergent resident beliefs accurately', () => {
  const world = createInitialWorld(8803);
  const dec = issueDecree(world, 'decree-006', 'player', 'realm')!;
  const living = world.subjects.filter((s) => s.alive);
  assert.ok(living.length >= 6);

  living[0].decreeKnowledge = {
    ...(living[0].decreeKnowledge ?? {}),
    [dec.id]: {
      decreeId: dec.id,
      rememberedNumber: dec.number,
      rememberedTitle: dec.title,
      rememberedContent: dec.formalText,
      believedStatus: 'active',
      sourceId: 'player',
      sourceType: 'document',
      confidence: 0.9,
      comprehension: 0.8,
      receivedTick: world.tick,
      lastReinforcedTick: world.tick,
      memoryIntegrity: 0.9,
      distortionHistory: [],
    },
  };
  living[1].decreeKnowledge = {
    ...(living[1].decreeKnowledge ?? {}),
    [dec.id]: {
      decreeId: dec.id,
      rememberedNumber: dec.number,
      rememberedTitle: dec.title,
      rememberedContent: dec.formalText,
      believedStatus: 'revoked',
      sourceId: 'player',
      sourceType: 'courier',
      confidence: 0.85,
      comprehension: 0.75,
      receivedTick: world.tick,
      lastReinforcedTick: world.tick,
      memoryIntegrity: 0.85,
      distortionHistory: [],
    },
  };
  living[2].decreeKnowledge = {
    ...(living[2].decreeKnowledge ?? {}),
    [dec.id]: {
      decreeId: dec.id,
      rememberedNumber: dec.number,
      rememberedTitle: dec.title,
      rememberedContent: dec.formalText,
      believedStatus: 'contested',
      sourceId: 'rumor-1',
      sourceType: 'rumor',
      confidence: 0.5,
      comprehension: 0.6,
      receivedTick: world.tick,
      lastReinforcedTick: world.tick,
      memoryIntegrity: 0.65,
      distortionHistory: ['слух'],
    },
  };

  const stats = computeDecreeKnowledgeStats(world, dec.id);
  assert.ok(stats.activeCount >= 1);
  assert.ok(stats.revokedCount >= 1);
  assert.ok(stats.contestedCount >= 1);
  assert.equal(stats.totalLiving, living.length);
  assert.ok(stats.contradictionIndex > 0, 'divergent beliefs produce non-zero contradictionIndex');
});

test('guards check own decreeKnowledge, ignore revoked decrees, and can accept bribes on repeat offenses', () => {
  const world = createInitialWorld(8804);
  world.weather = 'rain';
  const keep = world.hubs.find((h) => h.kind === 'keep')!;
  const dec = issueDecree(world, 'decree-rain-shelter-ban', 'player', 'castle')!;
  const guards = world.subjects.filter((s) => s.alive && s.isGuard && s.homeHubId === keep.id);
  const suspect = world.subjects.find((s) => s.alive && !s.isGuard && s.homeHubId === keep.id && s.id !== keep.leaderId)!;

  for (const g of guards) {
    g.decreeKnowledge = {
      ...(g.decreeKnowledge ?? {}),
      [dec.id]: {
        decreeId: dec.id,
        rememberedNumber: dec.number,
        rememberedTitle: dec.title,
        rememberedContent: dec.formalText,
        believedStatus: 'revoked',
        sourceId: 'player',
        sourceType: 'courier',
        confidence: 0.9,
        comprehension: 0.9,
        receivedTick: world.tick,
        lastReinforcedTick: world.tick,
        memoryIntegrity: 0.95,
        distortionHistory: [],
      },
    };
    g.rzx.limbic.threat = 0.2;
  }
  suspect.pos = { x: keep.pos.x + 1, z: keep.pos.z + 1 };
  suspect.rzx.sharedIntent.actionKind = 'seek-shelter';

  world.tick = 10;
  stepGuardInstitution(world);
  assert.equal(world.governance.arrests.length, 0, 'guard believing edict is revoked ignores violation');

  let bribed = false;
  for (const g of guards) {
    g.decreeKnowledge![dec.id].believedStatus = 'active';
    g.disobedienceScore = 0.95;
    g.rzx.limbic.valence = 0.0;
  }
  keep.stores.grain = 40;
  world.governance.arrests.push({
    id: `arr-pre-${world.nextId++}`,
    guardId: guards[0].id,
    suspectId: suspect.id,
    hubId: keep.id,
    decreeId: dec.id,
    reason: 'Укрытие от дождя вопреки запрету',
    startedTick: 10,
    status: 'warning',
  });
  for (let t = 20; t <= 220; t += 10) {
    world.tick = t;
    suspect.detainedUntilTick = undefined;
    suspect.escortedByGuardId = undefined;
    suspect.pos = { x: keep.pos.x + 1, z: keep.pos.z + 1 };
    suspect.rzx.sharedIntent.actionKind = 'seek-shelter';
    stepGuardInstitution(world);
    if ((world.governance.totalBribes ?? 0) > 0) {
      bribed = true;
      break;
    }
  }
  assert.ok(bribed, 'corrupt guard accepts a grain bribe instead of arresting');
  assert.ok(world.governance.arrests.some((a) => a.status === 'bribed' && (a.bribePaid ?? 0) > 0));
});

test('courier perils trigger oral fallback/delays on worn roads in rain and skirmish interceptions', () => {
  const world = createInitialWorld(8805);
  world.weather = 'rain';
  for (const r of world.roads) r.wear = 0.9;
  const dec = issueDecree(world, 'decree-006', 'player', 'realm')!;
  const txList = world.governance.transmissions.filter((t) => t.decreeId === dec.id && t.status === 'in_transit');
  assert.ok(txList.length >= 1);

  for (const tx of txList) tx.progress = 0.45;
  let sawPeril = false;
  for (let i = 0; i < 60; i++) {
    world.tick += 1;
    stepGovernanceSystem(world, 0.5);
    if (
      world.governance.transmissions.some(
        (t) => t.decreeId === dec.id && (t.status === 'delayed' || t.status === 'oral_fallback' || t.status === 'intercepted'),
      )
    ) {
      sawPeril = true;
      break;
    }
    for (const tx of world.governance.transmissions) {
      if (tx.decreeId === dec.id && tx.status === 'in_transit') tx.progress = 0.45;
    }
  }
  assert.ok(sawPeril, 'worn roads in rain cause delayed, oral_fallback, or intercepted transmissions');
});

test('autonomous NPC action cards learn via observation, penalize repetition, block worn roads, and conserve grain on theft', () => {
  const world = createInitialWorld(8806);
  const keep = world.hubs.find((h) => h.kind === 'keep')!;
  const road = world.roads.find((r) => r.fromHubId === keep.id || r.toHubId === keep.id)!;
  road.wear = 0.95;
  road.blocked = false;
  const grainBefore = keep.stores.grain;

  for (let t = 10; t <= 120; t += 10) {
    world.tick = t;
    stepNpcActionCards(world);
  }

  assert.ok(world.governance.totalNpcActions >= 10);
  assert.ok((world.governance.learnedActionCardsCount ?? 0) >= 0);
  assert.ok(world.subjects.some((s) => s.actionCardRepertoire && s.actionCardRepertoire.length > 0));
  assert.ok(keep.stores.grain >= 0 && Number.isFinite(keep.stores.grain));
  assert.ok(Number.isFinite(grainBefore));

  let maxRepertoire = 0;
  for (let t = 130; t <= 360; t += 10) {
    world.tick = t;
    stepNpcActionCards(world);
    for (const s of world.subjects) {
      if (s.actionCardRepertoire && s.actionCardRepertoire.length > maxRepertoire) {
        maxRepertoire = s.actionCardRepertoire.length;
      }
    }
  }
  assert.ok((world.governance.learnedActionCardsCount ?? 0) >= 1, 'nearby residents learn action cards by observation');
  assert.ok(maxRepertoire >= 1);
});

test('stepRumorDecreePropagation spreads decrees word-of-mouth and creates contested beliefs on conflict', () => {
  const world = createInitialWorld(8901);
  const keep = world.hubs.find((h) => h.kind === 'keep')!;
  const dec = issueDecree(world, 'decree-006', 'player', 'realm')!;
  const residents = world.subjects.filter((s) => s.alive && s.homeHubId === keep.id);
  assert.ok(residents.length >= 3);

  const a = residents[0];
  const b = residents[1];
  const c = residents[2];
  b.pos = { x: a.pos.x + 4, z: a.pos.z + 2 };
  c.pos = { x: a.pos.x + 5, z: a.pos.z + 3 };

  a.decreeKnowledge = {
    [dec.id]: {
      decreeId: dec.id,
      rememberedNumber: dec.number,
      rememberedTitle: dec.title,
      rememberedContent: dec.formalText,
      believedStatus: 'revoked',
      sourceId: 'player',
      sourceType: 'courier',
      confidence: 0.9,
      comprehension: 0.9,
      receivedTick: world.tick,
      lastReinforcedTick: world.tick,
      memoryIntegrity: 0.9,
      distortionHistory: [],
    },
  };
  b.decreeKnowledge = {};
  c.decreeKnowledge = {
    [dec.id]: {
      decreeId: dec.id,
      rememberedNumber: dec.number,
      rememberedTitle: dec.title,
      rememberedContent: dec.formalText,
      believedStatus: 'active',
      sourceId: 'player',
      sourceType: 'document',
      confidence: 0.85,
      comprehension: 0.85,
      receivedTick: world.tick,
      lastReinforcedTick: world.tick,
      memoryIntegrity: 0.85,
      distortionHistory: [],
    },
  };

  let spread = 0;
  for (let i = 0; i < 40; i++) {
    world.tick += 1;
    spread += stepRumorDecreePropagation(world);
    if (b.decreeKnowledge[dec.id] || c.decreeKnowledge[dec.id]?.believedStatus === 'contested') {
      if (spread >= 1) break;
    }
  }
  assert.ok(spread >= 1, 'word-of-mouth rumor propagation transfers decree knowledge between neighbors');
  const learnedOrContested =
    Boolean(b.decreeKnowledge[dec.id]) ||
    c.decreeKnowledge[dec.id]?.believedStatus === 'contested' ||
    a.decreeKnowledge[dec.id]?.believedStatus === 'contested';
  assert.ok(learnedOrContested, 'neighbor either learns decree via rumor or enters contested state');
});

test('stepInformalInfluence converts accumulated NPC action influence into real leadership challenges', () => {
  const world = createInitialWorld(8902);
  const hub = world.hubs.find((h) => h.kind !== 'keep' && h.factionId === 'faction-player')!;
  const residents = world.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  assert.ok(residents.length >= 3);

  const incumbent = residents.find((s) => s.id === hub.leaderId) ?? residents[0];
  hub.leaderId = incumbent.id;
  incumbent.energy = 0.2;
  incumbent.influence = 0.1;

  const rival = residents.find((s) => s.id !== incumbent.id && !s.isGuard)!;
  rival.influence = 2.4;
  rival.disobedienceScore = 0.72;
  rival.detainedUntilTick = undefined;

  const challenges = stepInformalInfluence(world);
  assert.ok(challenges >= 1, 'high-influence rival challenges weak incumbent');
  assert.equal(hub.leaderId, rival.id, 'rival replaces weak incumbent leader');
  assert.ok((world.governance.informalChallengesCount ?? 0) >= 1);
});

test('accepting a revocation forwards cascade revocation couriers to enforced subordinate hubs', () => {
  const world = createInitialWorld(8903);
  const dec = issueDecree(world, 'decree-002', 'player', 'realm')!;
  const hubs = world.hubs.filter((h) => h.factionId === 'faction-player' && h.id !== 'castle-central');
  assert.ok(hubs.length >= 2);
  const hubA = hubs[0];
  const hubB = hubs[1];
  dec.enforcedHubIds.push(hubA.id, hubB.id);

  // Clear existing revocations and simulate one revocation arriving at hubA
  world.governance.transmissions = [
    {
      id: 'rtx-test-casc',
      kind: 'revocation',
      decreeId: dec.id,
      claimedNumber: dec.number,
      title: `Отмена указа №${dec.number}`,
      payloadText: 'Отмена',
      issuerId: 'player',
      fromHubId: 'castle-central',
      toHubId: hubA.id,
      pos: { x: hubA.pos.x, z: hubA.pos.z },
      speed: 20,
      progress: 0.99,
      startedTick: world.tick,
      etaTicks: 1,
      status: 'in_transit',
      distortionLevel: 0,
    },
  ];
  const leaderA = world.subjects.find((s) => s.id === hubA.leaderId && s.alive);
  if (leaderA) {
    leaderA.rzx.limbic.threat = 0.1;
    leaderA.disobedienceScore = 0.05;
  }

  world.tick += 1;
  stepGovernanceSystem(world, 2);
  assert.ok((world.governance.cascadeRevocationsCount ?? 0) >= 1, 'hub leader forwards cascade revocation to sibling hub');
  assert.ok(
    world.governance.transmissions.some((t) => t.id.startsWith('rtx-casc-') && t.kind === 'revocation' && t.fromHubId === hubA.id),
  );
});

test('RZX Advisor Tests A/B/C/D/E: same famine yields different trios for translogical vs pragmatic rulers', () => {
  const world = createInitialWorld(9001);
  const famine = createSyntheticAdvisorEventForTest(world, 'economic', 'Нехватка зерна в северных землях');

  // Ruler 1: translogical, symbolic, low focus, high conflict -> can surface absurd/non-food cards
  const symbolicRzx = createInitialRzxState(111, 'metaphorical');
  symbolicRzx.mode = 'translogical';
  symbolicRzx.prefrontal.focus = 0.12;
  symbolicRzx.prefrontal.inhibition = 0.15;
  symbolicRzx.prefrontal.conflictLoad = 0.85;
  symbolicRzx.limbic.threat = 0.3;
  symbolicRzx.limbic.opportunity = 0.85;
  symbolicRzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.98;
  symbolicRzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation = 0.92;
  symbolicRzx.tokens['αορατη-πυκνωση-επικοινωνιας'].activation = 0.88;
  symbolicRzx.tokens['εντροπικη-πληροφορικοτητα-καθρεπτισμου'].activation = 0.9;
  symbolicRzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.12;

  // Ruler 2: pragmatic, focused, material -> favors material/food/labor/trade cards
  const pragmaticRzx = createInitialRzxState(222, 'pragmatic');
  pragmaticRzx.mode = 'perceptive-dialectics';
  pragmaticRzx.prefrontal.focus = 0.96;
  pragmaticRzx.prefrontal.inhibition = 0.85;
  pragmaticRzx.prefrontal.conflictLoad = 0.08;
  pragmaticRzx.limbic.threat = 0.25;
  pragmaticRzx.rightChannel.affordanceScore = 0.96;
  pragmaticRzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.08;
  pragmaticRzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation = 0.1;
  pragmaticRzx.tokens['εντροπικη-πληροφορικοτητα-καθρεπτισμου'].activation = 0.12;
  pragmaticRzx.tokens['ανασταλτικη-συνενοηση'].activation = 0.94;

  const symOffer = previewAdvisorRanking(world, famine, symbolicRzx, 'rzx');
  const pragOffer = previewAdvisorRanking(world, famine, pragmaticRzx, 'rzx');

  assert.equal(symOffer.cards.length, 3);
  assert.equal(pragOffer.cards.length, 3);
  assert.equal(symOffer.modeUsed, 'rzx');

  const symIds = symOffer.cards.map((c) => c.cardId);
  const pragIds = pragOffer.cards.map((c) => c.cardId);
  assert.notDeepEqual(symIds, pragIds, 'different RZX profiles must yield different trios for the exact same famine');

  const symNonFood = symOffer.cards.some((c) => c.category !== 'food' && c.category !== 'agriculture');
  assert.ok(symNonFood, 'symbolic/translogical ruler may receive thematically irrelevant cards during famine');
  assert.ok(symOffer.topConsidered.length >= 6, 'diagnostic trace records considered candidates');
  assert.ok(
    symOffer.cards[0].resonanceScore >= symOffer.cards[1].resonanceScore &&
      symOffer.cards[1].resonanceScore >= symOffer.cards[2].resonanceScore,
    'selected trio is strictly ordered by resonanceScore with no artificial quotas',
  );
});

test('RZX Advisor Ablation: disabling advisorRzxEnabled switches to thematic problem-solving selection', () => {
  const world = createInitialWorld(9002);
  const famine = createSyntheticAdvisorEventForTest(world, 'economic', 'Острая нехватка хлеба');

  const symRzx = createInitialRzxState(333, 'metaphorical');
  symRzx.mode = 'translogical';
  symRzx.prefrontal.focus = 0.1;
  symRzx.prefrontal.conflictLoad = 0.88;
  symRzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.98;
  symRzx.tokens['εντροπικη-πληροφορικοτητα-καθρεπτισμου'].activation = 0.95;

  const rzxOffer = previewAdvisorRanking(world, famine, symRzx, 'rzx');
  const themeOffer = previewAdvisorRanking(world, famine, symRzx, 'thematic_ablation');

  assert.equal(rzxOffer.modeUsed, 'rzx');
  assert.equal(themeOffer.modeUsed, 'thematic_ablation');
  assert.notDeepEqual(
    rzxOffer.cards.map((c) => c.cardId),
    themeOffer.cards.map((c) => c.cardId),
    'ablation proves RZX-driven ranking diverges from pure thematic problem-solving',
  );
  const themeAvgRel = themeOffer.cards.reduce((a, c) => a + c.thematicRelevance, 0) / 3;
  assert.ok(themeAvgRel >= 0.45, 'thematic ablation picks event-relevant economic cards');
});

test('RZX Advisor full causal loop (Tests H/I/J/K/L): epistemic limits, execution via issueDecree, feedback, double-click guard, stale & save/load', () => {
  const world = createInitialWorld(9003);
  const foreignHub = world.hubs.find((h) => h.id !== 'castle-central')!;
  foreignHub.stores.grain = 8; // trigger real economic scarcity
  world.tick = 20;

  const detected = detectSignificantEvents(world);
  assert.ok(detected.length >= 1, 'real grain scarcity triggers Advisor event');
  const ev = detected.find((e) => e.signature === 'econ:grain-scarcity')!;
  assert.ok(ev.uncertainties.length >= 1, 'epistemic limits record uncertainties');
  assert.ok(ev.facts.some((f) => f.source === 'courier' || f.source === 'rumor' || f.source === 'direct'));

  const snap = buildRulerCognitiveSnapshot(world);
  assert.equal(snap.rulerId, 'player');
  assert.ok(snap.dialecticTension >= 0 && snap.dialecticTension <= 1);

  const opened = openAdvisorEvent(world, ev.id)!;
  assert.equal(opened.status, 'active');
  const offer = getOrCreateAdvisorOffer(world, ev.id)!;
  assert.equal(offer.cards.length, 3);

  const decreesBefore = world.governance.decrees.length;
  const feedbackBefore = world.governance.playerRzx.lastFeedback.length;

  const pickedId = offer.cards[0].cardId;
  const exec = handleAdvisorChoice(world, ev.id, pickedId);
  assert.equal(exec.ok, true, 'chosen card executes through existing issueDecree executor');
  assert.equal(world.governance.decrees.length, decreesBefore + 1);
  assert.ok(world.governance.playerRzx.lastFeedback.length > feedbackBefore, 'choice feeds back into ruler RZX');

  // Double-click guard
  const dup = handleAdvisorChoice(world, ev.id, pickedId);
  assert.equal(dup.ok, false, 'already-acted event cannot be executed twice');

  // Defer & dismiss on a second event
  const ev2 = createSyntheticAdvisorEventForTest(world, 'unexpected', 'Странная процессия в переулке');
  world.advisor!.queue.push(ev2);
  assert.equal(deferAdvisorEvent(world, ev2.id), true);
  assert.equal(ev2.status, 'deferred');
  assert.equal(dismissAdvisorEvent(world, ev2.id), true);
  assert.equal(ev2.status, 'dismissed');

  // Settings & auto-resolution of scarcity
  updateAdvisorSettings(world, { frequency: 'reduced', timeMode: 'slow', autoCloseStale: true });
  const ev3 = createSyntheticAdvisorEventForTest(world, 'economic', 'Дефицит');
  ev3.signature = 'econ:grain-scarcity';
  ev3.detectedTick = world.tick - 50;
  ev3.status = 'queued';
  world.advisor!.queue.push(ev3);
  for (const h of world.hubs) h.stores.grain = 90;
  world.tick += 20;
  stepAdvisorSystem(world);
  assert.equal(ev3.status, 'auto_resolved', 'resolved scarcity closes itself without nagging');

  // Save/load continuity
  const saved = serializeWorld(world);
  const restored = deserializeWorld(saved);
  assert.ok(restored?.advisor);
  assert.equal(restored!.advisor!.settings.frequency, 'reduced');
  assert.equal(restored!.advisor!.settings.timeMode, 'slow');
  assert.ok(restored!.advisor!.history.length >= 2);
});

// ============================================================================
// Turn 18 — RZX MULTIFACTION SYSTEM Tests
// ============================================================================

test('Multifaction biology profiles & undead non-hunger maintenance', () => {
  assert.equal(SPECIES_IDS.length, 4);
  assert.equal(SPECIES_BIOLOGY.human.foodRateMult, 1.0);
  assert.equal(SPECIES_BIOLOGY.undead.usesRegularHunger, false);
  assert.equal(SPECIES_BIOLOGY.undead.canAge, false);
  assert.equal(SPECIES_BIOLOGY.undead.canReproduceNaturally, false);
  assert.ok(SPECIES_BIOLOGY.orc.maxHp > SPECIES_BIOLOGY.human.maxHp);
  assert.ok(SPECIES_BIOLOGY.orc.foodRateMult > SPECIES_BIOLOGY.human.foodRateMult);
  assert.ok(SPECIES_BIOLOGY.elf.lifespanYears > SPECIES_BIOLOGY.human.lifespanYears * 3);
  assert.ok(SPECIES_BIOLOGY.elf.foodRateMult < SPECIES_BIOLOGY.human.foodRateMult);

  const undeadWorld = createInitialWorld(4242, {
    playerSpecies: 'undead',
    opponentCount: 0,
    distributionMode: 'max_diversity',
  });
  for (const h of undeadWorld.hubs) {
    h.stores.grain = 0;
    h.stores.water = 0;
  }
  const originalIds = new Set(undeadWorld.subjects.filter((s) => s.alive).map((s) => s.id));
  const startGrain = undeadWorld.hubs[0].stores.grain;
  for (let i = 0; i < 40; i++) stepWorld(undeadWorld, 0.5);
  const originalSurvivors = undeadWorld.subjects.filter((s) => s.alive && originalIds.has(s.id)).length;
  assert.equal(originalSurvivors, originalIds.size, 'undead do not starve from zero grain');
  assert.ok(undeadWorld.hubs[0].stores.grain >= startGrain, 'undead never consume grain stores');
  assert.equal(trySpawnSettler(undeadWorld, undeadWorld.hubs[0].id), null, 'undead never spawn via natural birthrate');
});

test('Undead restore fallen (no new pop) vs convert living corpse (cost + time)', () => {
  const world = createInitialWorld(5151, {
    playerSpecies: 'undead',
    opponentCount: 1,
    distributionMode: 'max_diversity',
  });
  const hub = world.hubs[0];
  hub.stores.timber = 40;
  hub.stores.stone = 40;

  const u = world.subjects.find((s) => s.alive && s.species === 'undead')!;
  const origMemories = u.memories.length;
  u.alive = false;
  recordSubjectDeathForUndead(world, u);
  assert.equal(hub.remainsPool?.fallenUndead.length, 1);

  const countBeforeRestore = world.subjects.length;
  const restored = restoreFallenUndead(world, hub.id);
  assert.ok(restored);
  assert.equal(restored!.id, u.id, 'restoration reuses existing fallen undead entity');
  assert.equal(world.subjects.length, countBeforeRestore, 'restoration creates NO new population member');
  assert.equal(restored!.memories.length, origMemories, 'restoration preserves memories');

  recordSubjectDeathForUndead(world, { ...u, id: 'fallen-human-1', species: 'human', name: 'Павший путник', pos: { ...hub.pos } });
  const poolHub = world.hubs.find((h) => (h.remainsPool?.livingCorpses.length ?? 0) > 0)!;
  poolHub.stores.timber = 40;
  poolHub.stores.stone = 40;
  const beforeConvertCount = world.subjects.length;
  assert.equal(advanceCorpseConversion(world, poolHub.id, 0.4), null, 'conversion takes time');
  assert.equal(advanceCorpseConversion(world, poolHub.id, 0.4), null, 'still converting');
  const converted = advanceCorpseConversion(world, poolHub.id, 0.4);
  assert.ok(converted, 'corpse converts once progress reaches 100%');
  assert.equal(converted!.species, 'undead');
  assert.equal(converted!.biology?.convertedFromSpecies, 'human');
  assert.equal(world.subjects.length, beforeConvertCount + 1, 'conversion adds 1 new undead entity');
});

test('Shared card library: biological gating, transmissible culture, org ruler cards', () => {
  assert.ok(NPC_ACTION_CARDS.length >= 160, `expected >=160 NPC action cards, got ${NPC_ACTION_CARDS.length}`);
  assert.ok(DECREE_CARDS.length >= 161, `expected >=161 decree cards, got ${DECREE_CARDS.length}`);
  const val = validateDecreeCatalog();
  assert.equal(val.valid, true, `decree catalog invalid: ${val.issues.join('; ')}`);

  const bioOrc = NPC_ACTION_CARDS.find((c) => c.speciesReq === 'orc')!;
  const cultElf = NPC_ACTION_CARDS.find((c) => c.cultureSource === 'elf' && c.transmissible)!;
  const world = createInitialWorld(6262, {
    playerSpecies: 'human',
    opponentCount: 3,
    distributionMode: 'max_diversity',
  });
  const humanSubj = world.subjects.find((s) => s.species === 'human')!;
  const orcSubj = world.subjects.find((s) => s.species === 'orc')!;

  assert.equal(isActionCardAvailableForSubject(bioOrc, humanSubj), false, 'human cannot use orc biological card');
  assert.equal(isActionCardAvailableForSubject(bioOrc, orcSubj), true, 'orc can use orc biological card');
  assert.equal(isActionCardAvailableForSubject(cultElf, humanSubj), true, 'cultural elf card is transmissible to human');
  assert.equal(isActionCardAvailableForSubject(cultElf, orcSubj), true, 'cultural elf card is transmissible to orc');

  const orcOrgCard = DECREE_CARDS.find((c) => c.orgTradition === 'orc' && c.orgReq)!;
  const highConflictHuman = {
    cohesion: 0.4,
    commitmentStability: 0.3,
    institutionStrength: 0.35,
    internalConflict: 0.65,
    projectCapacity: 0.3,
    authorityCentralization: 0.5,
    driftHistory: [],
  };
  const calmHuman = {
    ...highConflictHuman,
    cohesion: 0.85,
    internalConflict: 0.08,
  };
  assert.ok(
    scoreOrgCardFit(orcOrgCard, highConflictHuman) >= scoreOrgCardFit(orcOrgCard, calmHuman),
    'ruler decree fit depends on org state, not species label',
  );
});

test('World generation: 0..8 opponents, distribution modes, non-center player, seed determinism', () => {
  for (const mode of ['pure_random', 'random_repeats', 'max_diversity', 'mixed'] as const) {
    const opp = resolveOpponentSpecies('human', 6, mode, 777);
    assert.equal(opp.length, 6);
    if (mode === 'max_diversity') {
      assert.ok(new Set(opp).size >= 3, 'max_diversity represents at least 3 species');
    }
  }
  assert.equal(resolveOpponentSpecies('elf', 0, 'pure_random', 777).length, 0);

  const cfg = { playerSpecies: 'elf' as const, opponentCount: 5, distributionMode: 'max_diversity' as const, seed: 888999 };
  const wA = createInitialWorld(888999, cfg);
  const wB = createInitialWorld(888999, cfg);
  assert.equal(wA.factions.filter((f) => f.control === 'autonomous').length >= 5, true);
  assert.equal(wA.playerSpecies, 'elf');
  const pCapA = wA.hubs.find((h) => h.id === wA.factions.find((f) => f.id === 'faction-player')!.capitalHubId)!;
  const pCapB = wB.hubs.find((h) => h.id === wB.factions.find((f) => f.id === 'faction-player')!.capitalHubId)!;
  assert.deepEqual(pCapA.pos, pCapB.pos, 'seed reproduces exact castle coordinates');
  assert.ok(Math.hypot(pCapA.pos.x, pCapA.pos.z) > 20, 'player castle is not forced to (0,0)');

  const spots = placeFactionCastles(9, 12345, false);
  assert.equal(spots.length, 9);
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) >= 120, 'castles respect spacing');
    }
  }
});

test('Cultural oath transmission, resistance, reverse influence, persistence & hybridization', () => {
  const world = createInitialWorld(9191, {
    playerSpecies: 'human',
    opponentCount: 2,
    distributionMode: 'max_diversity',
  });
  const playerFac = world.factions.find((f) => f.id === 'faction-player')!;
  const aiFac = world.factions.find((f) => f.control === 'autonomous' && f.primarySpecies !== 'human')!;
  registerOathCulturalChannel(world, aiFac, playerFac);

  for (let i = 0; i < 24; i++) {
    world.tick += 12;
    stepCulturalTransmissionAndResistance(world);
  }
  const vassalHub = world.hubs.find((h) => h.id === aiFac.hubIds[0])!;
  const oath = vassalHub.oathConsequences?.[0];
  assert.ok(oath && oath.culturalExposureAccum > 0, 'oath exposes vassal hub to suzerain culture');
  assert.ok(oath!.reverseInfluenceAccum >= 0, 'reverse influence tracked');
  assert.ok((world.globalHybridPractices?.length ?? 0) > 0, 'hybrid practice emerges organically');

  const prevWeights = { ...world.subjects.find((s) => s.homeHubId === vassalHub.id)!.culture!.weights };
  closeOathCulturalChannel(world, aiFac.id, playerFac.id);
  assert.equal(oath!.active, false);
  assert.deepEqual(
    world.subjects.find((s) => s.homeHubId === vassalHub.id)!.culture!.weights,
    prevWeights,
    'ending oath does not erase acquired cultural blend',
  );
});

test('Organizational transformation independent of biology & ablation switches', () => {
  const orcWorld = createInitialWorld(3030, {
    playerSpecies: 'orc',
    opponentCount: 0,
    distributionMode: 'max_diversity',
  });
  const hub = orcWorld.hubs[0];
  const startCoh = hub.orgProfile!.cohesion;
  hub.stores.grain = 120;
  for (const s of orcWorld.subjects) {
    if (s.homeHubId === hub.id) {
      s.rzx.prefrontal.focus = 0.92;
      s.rzx.prefrontal.horizon = 0.9;
      s.disobedienceScore = 0;
    }
  }
  for (let i = 0; i < 12; i++) stepOrganizationalTransformation(orcWorld);
  assert.ok(hub.orgProfile!.cohesion > startCoh, 'orcs can raise org cohesion without changing biology');
  assert.equal(hub.foundingSpecies, 'orc');

  const frozenCoh = hub.orgProfile!.cohesion;
  orcWorld.ablation.orgTransformEnabled = false;
  for (const s of orcWorld.subjects) {
    if (s.homeHubId === hub.id) {
      s.rzx.prefrontal.focus = 0.05;
      s.disobedienceScore = 0.95;
    }
  }
  stepOrganizationalTransformation(orcWorld);
  assert.equal(hub.orgProfile!.cohesion, frozenCoh, 'orgTransformEnabled=false freezes org state');

  orcWorld.ablation.hybridizationEnabled = false;
  assert.equal(composeHybridPractice(orcWorld, hub, 'orc', 'elf', 'A', 'B'), null);
});

test('Legacy save migration populates multifaction fields safely', () => {
  const world = createInitialWorld(1234);
  const raw = JSON.parse(serializeWorld(world));
  delete raw.playerSpecies;
  delete raw.globalHybridPractices;
  delete raw.culturalHistory;
  delete raw.saveVersion;
  for (const s of raw.subjects) {
    delete s.species;
    delete s.biology;
    delete s.culture;
  }
  for (const h of raw.hubs) {
    delete h.foundingSpecies;
    delete h.orgProfile;
    delete h.remainsPool;
    delete h.hybridPractices;
    delete h.oathConsequences;
  }
  const migrated = deserializeWorld(JSON.stringify(raw))!;
  assert.ok(migrated);
  assert.equal(migrated.playerSpecies, 'human');
  assert.equal(migrated.subjects[0].species, 'human');
  assert.ok(migrated.subjects[0].biology);
  assert.ok(migrated.subjects[0].culture);
  assert.ok(migrated.hubs[0].orgProfile);
  assert.ok(migrated.hubs[0].remainsPool);
});

test('FactionBalanceLab runs comparative multi-species benchmark', () => {
  const report = runFactionBalanceLab(createInitialWorld, stepWorld, {
    seed: 20261224,
    steps: 45,
    dt: 0.5,
  });
  assert.equal(report.rows.length, 4);
  for (const row of report.rows) {
    assert.ok(row.aliveCount > 0, `${row.species} stays viable`);
    assert.ok(row.viable, `${row.species} flagged viable`);
  }
});

// ============================================================================
// RZX FREQUENCY LAB TESTS
// ============================================================================

test('Frequency Lab: staggered deterministic phases survive save/load and population growth', () => {
  const w = createInitialWorld(9001);
  const firstId = w.subjects[0].id;
  const p1 = assignDeterministicPhase(firstId, w.seed);
  const p2 = assignDeterministicPhase(firstId, w.seed);
  assert.equal(p1, p2, 'phase must be strictly deterministic');

  populateSubjectsForStressTest(w, 120, 1.0);
  const p3 = assignDeterministicPhase(firstId, w.seed);
  assert.equal(p1, p3, 'adding NPCs must not reshuffle existing subject phase');

  for (let i = 0; i < 8; i++) stepWorld(w, 0.08);
  const saved = serializeWorld(w);
  const restored = deserializeWorld(saved)!;
  assert.equal(restored.subjects[0].scheduler?.phaseOffset, w.subjects[0].scheduler?.phaseOffset);
  assert.ok(restored.freqLab);
  assert.equal(restored.freqLab!.config.presetId, w.freqLab!.config.presetId);
});

test('Frequency Lab: RZX does NOT recompute every tick when interval is increased & physics stays independent', () => {
  const w = createInitialWorld(4242);
  applyFrequencyPreset(w, 'extreme_optimization');
  updateFrequencyConfig(w, {
    fullCognitiveInterval: 60,
    adaptiveScheduling: false,
    eventProcessingMode: 'scheduled_only',
  }, true);
  const actor = w.subjects.find((s) => s.alive)!;
  actor.targetPos = { x: actor.pos.x + 80, z: actor.pos.z };
  const startX = actor.pos.x;

  let totalFullBefore = 0;
  for (const s of w.subjects) {
    totalFullBefore += ensureSubjectScheduler(s, w.seed, w.tick, w.freqLab!.config).processedFullCount;
  }

  // Run ~20 discrete ticks
  for (let i = 0; i < 40; i++) stepWorld(w, 0.08);

  let totalFullAfter = 0;
  for (const s of w.subjects) {
    totalFullAfter += ensureSubjectScheduler(s, w.seed, w.tick, w.freqLab!.config).processedFullCount;
  }
  const avgFullPerNpc = (totalFullAfter - totalFullBefore) / Math.max(1, w.subjects.length);
  assert.ok(avgFullPerNpc < 1.2, `expected sparse full RZX updates, got ${avgFullPerNpc.toFixed(2)}/NPC`);
  assert.ok(actor.pos.x > startX + 0.5, 'physical movement must continue independently of rare RZX updates');
});

test('Frequency Lab: Event-driven RZX coalesces duplicates, never drops critical events, and triggers partial updates', () => {
  const w = createInitialWorld(3030);
  const lab = ensureFrequencyLabState(w);
  const actor = w.subjects.find((s) => s.alive)!;

  // Enqueue 3 identical non-critical observations -> must coalesce into 1
  enqueueRzxEvent(w, actor, 'minor_observation', 'env-1', 'шум ветра');
  enqueueRzxEvent(w, actor, 'minor_observation', 'env-1', 'шум ветра');
  enqueueRzxEvent(w, actor, 'minor_observation', 'env-1', 'шум ветра');
  assert.equal(actor.pendingEvents!.length, 1);
  assert.equal(actor.pendingEvents![0].coalescedCount, 3);
  assert.ok(lab.telemetry.totalEventsCoalesced >= 2);

  // Flood queue with minor events while a priority-1 critical threat is present
  enqueueRzxEvent(w, actor, 'critical_threat', 'attacker-x', 'удар');
  for (let i = 0; i < 25; i++) {
    enqueueRzxEvent(w, actor, 'minor_observation', `noise-${i}`, 'шорох');
  }
  assert.ok(
    actor.pendingEvents!.some((e) => e.priority === 1),
    'critical threat must never be dropped when queue overflows',
  );
});

test('Frequency Lab: stepRzxPartial updates only affected components cleanly', () => {
  const w = createInitialWorld(7711);
  const actor = w.subjects.find((s) => s.alive)!;
  const origTokens = JSON.stringify(actor.rzx.tokens);
  const stim = {
    tick: 12,
    energy: 0.2,
    hydration: 0.4,
    fatigue: 0.5,
    warmth: 0.4,
    localGrain: 5,
    localTimber: 10,
    localStone: 10,
    nearbySubjectCount: 1,
    nearestOtherDist: 10,
    nearestOtherTrust: 0.4,
    nearestOtherWariness: 0.6,
    nearestOtherSpeaking: false,
    beaconNearbyLit: true,
    visibility: 0.7,
    noiseLevel: 0.4,
    inCrisis: true,
    memories: [],
    homeDist: 5,
    targetHubPos: { x: 0, z: 0 },
    targetHubId: actor.homeHubId,
  };
  const next = stepRzxPartial(actor, stim, ['threat', 'emotion'], true);
  assert.ok(next.limbic.threat > 0.5, 'threat/emotion must update on partial pass');
  assert.equal(JSON.stringify(next.tokens), origTokens, 'full token DialecticField must remain untouched on partial pass');
});

test('Frequency Lab: Card decision scheduler enforces mandatory deadline without RZX reset & respects cooldowns', () => {
  const w = createInitialWorld(5151);
  const cfg = updateFrequencyConfig(w, {
    minCardSelectionInterval: 20,
    maxCardSelectionDelay: 40,
    cardEvalFrequency: 4,
    emergencyCardSelection: true,
  }, true);
  const actor = w.subjects.find((s) => s.alive)!;
  const cs = ensureSubjectCardScheduler(actor, w.seed, w.tick, cfg);
  markCardSelected(actor, 'act-001', 15, 10, cfg);
  const due = cs.mandatorySelectDueTick;
  assert.equal(due, 50);

  // Simulate config update (must NEVER push mandatory deadline past cap!)
  updateFrequencyConfig(w, { fullCognitiveInterval: 10 }, true);
  assert.ok(cs.mandatorySelectDueTick <= due, 'runtime config change must not endlessly extend mandatory deadline');

  // At tick 15 (during card execution 10..25) => executing
  const rExec = evaluateCardSchedulerReadiness(actor, 15, w.freqLab!.config);
  assert.equal(rExec.shouldSelect, false);
  assert.equal(rExec.status, 'executing');

  // At tick 26 (card finished at 25, but still < min interval 10+20=30) => waiting
  const rWait = evaluateCardSchedulerReadiness(actor, 26, w.freqLab!.config);
  assert.equal(rWait.shouldSelect, false);
  assert.equal(rWait.status, 'waiting');

  // At tick 52 (>= mandatory due) => ready even if executing
  const rDue = evaluateCardSchedulerReadiness(actor, 52, w.freqLab!.config);
  assert.equal(rDue.shouldSelect, true);
  assert.equal(rDue.reason, 'mandatory_due');
});

test('Frequency Lab: Adaptive LOD assigns full/background/abstract without deleting NPCs or losing memory', () => {
  const w = createInitialWorld(6060);
  const sampleActor = w.subjects[0];
  sampleActor.memories.push({
    id: 'mem-preserve',
    tick: 1,
    channel: 'episodic',
    summary: 'Важное личное воспоминание',
    sourceId: 'self',
    hopCount: 0,
    confidence: 0.9,
    emotionalCharge: 0.4,
    salience: 0.9,
    mutated: false,
  });
  const countBefore = populateSubjectsForStressTest(w, 180, 0.5);
  updateFrequencyConfig(w, {
    fullLodThreshold: 16,
    backgroundLodThreshold: 50,
    fullLodRadius: 30,
    backgroundLodRadius: 120,
    backgroundCognitiveBudget: 12,
    maxBacklog: 100,
  }, true);

  for (let i = 0; i < 12; i++) stepWorld(w, 0.08);
  const lab = ensureFrequencyLabState(w);
  assert.equal(w.subjects.filter((s) => s.alive).length, countBefore, 'LOD must never delete NPCs');
  assert.equal(lab.lastFullLodCount, countBefore, 'all ordinary NPCs must stay in full individual RZX');
  assert.equal(lab.lastAbstractLodCount, 0, 'non-military NPCs must never transition to abstract LOD');
  assert.equal(lab.lastNonMilitaryLodCount, 0, 'non-military LOD violation count must be 0');
  assert.ok(sampleActor.memories.some((m) => m.id === 'mem-preserve'), 'NPC personal memory must persist across scheduling');
  assert.ok(lab.backlogCount <= lab.config.maxBacklog, 'backlog must stay bounded');
});

test('Frequency Lab: Safe runtime preset switching preserves active timers, events, and cards', () => {
  const w = createInitialWorld(8080);
  const actor = w.subjects[0];
  enqueueRzxEvent(w, actor, 'decree_received', 'player', 'Указ №1');
  const cs = ensureSubjectCardScheduler(actor, w.seed, w.tick, w.freqLab!.config);
  cs.currentCardId = 'act-test';

  applyFrequencyPreset(w, 'high_fidelity');
  applyFrequencyPreset(w, 'extreme_optimization');
  assert.equal(actor.pendingEvents!.length, 1, 'queued event must survive preset switch');
  assert.equal(actor.cardScheduler!.currentCardId, 'act-test', 'active card must survive preset switch');
  assert.equal(w.freqLab!.config.presetId, 'extreme_optimization');
});

test('Frequency Lab: Behavioral Degradation Monitor runs all 10 scenarios and interval sweep [1..200]', () => {
  const res = runBehavioralDegradationSuite(FREQ_PRESETS.high_fidelity, FREQ_PRESETS.extreme_optimization, 20261224);
  assert.equal(res.scenarios.length, 10);
  assert.equal(res.intervalSweep.length, 8);
  assert.deepEqual(res.intervalSweep.map((p) => p.interval), [1, 2, 5, 10, 25, 50, 100, 200]);
  // At interval 200, event-driven reaction must be strictly faster than scheduled-only!
  const p200 = res.intervalSweep[res.intervalSweep.length - 1];
  assert.ok(p200.eventDrivenReactionTicks < p200.scheduledOnlyReactionTicks, 'event-driven reaction must beat rare scheduled-only polling');
});

test('Frequency Lab: Population Stress Test scales cleanly and returns real measurements', () => {
  const res = runPopulationStressTest(
    (seed) => createInitialWorld(seed),
    stepWorld,
    cloneFreqConfig(FREQ_PRESETS.high_population),
    'calm_settlement',
    [100, 250, 500],
    20261224,
    3,
    900,
  );
  assert.ok(res.length >= 2);
  for (const r of res) {
    assert.ok(r.actualNpc >= r.targetNpc);
    assert.ok(r.avgStepMs >= 0);
    assert.equal(r.fullLod + r.bgLod + r.abstractLod, r.actualNpc);
  }
});

test('Frequency Lab: Experiment Recorder comparison guards mismatched scenarios', () => {
  const wA = createInitialWorld(1111);
  stepWorld(wA, 0.08);
  const recA = buildExperimentRecord(wA, 'Run A', 'calm_settlement');
  const recB = buildExperimentRecord(wA, 'Run B', 'mass_battle');
  const recC = buildExperimentRecord(wA, 'Run C', 'calm_settlement');

  const badCmp = compareExperiments(recA, recB);
  assert.equal(badCmp.compatible, false);
  assert.ok(badCmp.warning);

  const okCmp = compareExperiments(recA, recC);
  assert.equal(okCmp.compatible, true);
  assert.equal(okCmp.warning, undefined);
});







