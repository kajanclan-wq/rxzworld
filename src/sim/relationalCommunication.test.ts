import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld } from './world';
import { NPC_ACTION_CARDS } from './actionCards';
import { COMMUNICATION_NPC_CARDS } from './communicationCards';
import { LocalTtsAdapter, type LocalTtsProvider, type TtsSpeakRequest, type TtsSpeakResult } from '../audio/localTts';
import {
  emitSemanticMessage,
  ensureActorCommState,
  ensureRelationalCommState,
  evaluateAcoustics,
  getNpcInformationTrace,
  observeActor,
  recordWorldEvent,
  retellBelief,
  stepRelationalCommunication,
  traceMessageLineage,
} from './relationalCommunication';

function pass(name: string, detail?: string): void {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function test1_AcousticsVisibilityVsAudibility(): void {
  const w = createInitialWorld(4041);
  const a = w.subjects[0];
  const b = w.subjects[1];
  const hub = w.hubs[0];

  // Place A and B on opposite sides of a hub building (occluded!), 12m apart:
  // Whisper should NOT be heard; shout SHOULD be heard without seeing!
  a.pos = { x: hub.pos.x - 6, z: hub.pos.z };
  b.pos = { x: hub.pos.x + 6, z: hub.pos.z };
  a.alive = true;
  b.alive = true;
  w.hourOfDay = 12;
  w.weather = 'clear-mist';

  const whisperAc = evaluateAcoustics(w, a, b, 'whisper');
  const shoutAc = evaluateAcoustics(w, a, b, 'shout');
  assert.equal(whisperAc.occluded, true, 'Hub between A and B must occlude sight/sound');
  assert.equal(whisperAc.canSee, false, 'Wall must block visual sight');
  assert.equal(whisperAc.canHear, false, 'Whisper must not penetrate occluded distance');
  assert.equal(shoutAc.canSee, false, 'Wall still blocks visual sight during shout');
  assert.equal(shoutAc.canHear, true, 'Shout must be audible even when speaker is unseen');

  // Heavy fog / far side: visible nearby but noisy storm lowers comprehension
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 14, z: 0 };
  const stormAc = evaluateAcoustics(w, a, b, 'quiet', 0.92);
  assert.equal(stormAc.canSee, true, 'Clear line of sight at 14m');
  assert.equal(stormAc.audibility < 0.25, true, 'High ambient noise must degrade speech audibility');

  // Observation NEVER reads private memory
  a.memories.push({
    id: 'secret-mem-1',
    tick: 1,
    channel: 'episodic',
    summary: 'СЕКРЕТНОЕ ВОСПОМИНАНИЕ О КЛАДЕ',
    sourceId: 'self',
    hopCount: 0,
    confidence: 1,
    emotionalCharge: 0.9,
    salience: 1,
    mutated: false,
  });
  const obs = observeActor(w, b, a);
  assert.ok(obs, 'Observation must return an external MirrorEstimate');
  assert.equal(obs!.perceivedIntent.includes('СЕКРЕТНОЕ'), false, 'Observation must never leak private memory');
  pass('Test 1 (Acoustics, hear-without-seeing & RP-03 observation)', `whisperHear=${whisperAc.canHear}, shoutHear=${shoutAc.canHear}`);
}

function test2_RumorsLiesAndObjectiveTruth(): void {
  const w = createInitialWorld(4042);
  const [a, b, c, d] = w.subjects;
  // Place in a local cluster
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 4, z: 0 };
  c.pos = { x: 8, z: 0 };
  d.pos = { x: 12, z: 0 };
  [a, b, c, d].forEach((s) => {
    s.alive = true;
    s.species = 'human';
    s.fatigue = 0.05;
    s.integrity = 1;
    s.rzx.prefrontal.focus = 0.85;
  });

  const rc = ensureRelationalCommState(w);
  const ev = recordWorldEvent(w, {
    kind: 'caravan_raid',
    actorIds: [a.id],
    location: { x: 25, z: 10 },
    factKey: 'raid_east_caravan',
    factValue: 'orcs_attacked',
    summaryRu: 'На восточном тракте орки напали на караван.',
    witnessIds: [a.id],
  });

  // A retells truthfully to B
  const aActor = ensureActorCommState(rc, a);
  const aBelief = aActor.beliefs.find((bl) => bl.factKey === 'raid_east_caravan')!;
  assert.ok(aBelief, 'Witness A must hold direct belief');

  const res1 = retellBelief(w, a, aBelief, { style: 'normal' });
  assert.ok(res1.reports.some((r) => r.toListenerId === b.id && r.believed), 'B should hear and believe A');

  // C consciously LIES to D about the same event (blaming elves!)
  const dActor = ensureActorCommState(rc, d);
  dActor.relations[c.id] = { ...ensureActorCommState(rc, d).relations[c.id], targetId: c.id, trust: 0.72, respect: 0.6, affection: 0.5, fear: 0, irritation: 0, resentment: 0, gratitude: 0, obligation: 0, perceivedReliability: 0.7, perceivedCompetence: 0.6, sharedInterest: 0.5, sharedHistory: 0.5, liesCaught: 0, warningsHelped: 0, lastTalkTick: 0 };
  const lieRes = emitSemanticMessage(w, c, {
    category: 'past_event',
    speechAct: 'lie',
    style: 'normal',
    originEventId: ev.id,
    isLie: true,
    claimedFactKey: 'raid_east_caravan',
    claimedValue: 'elves_attacked',
    trueValue: 'orcs_attacked',
    confidence: 0.9,
    tags: ['караван', 'нападение', 'эльфы'],
    summaryRu: 'На восточном тракте на караван напали эльфы!',
    forceListeners: [d.id],
  });
  assert.ok(lieRes.lieRecord, 'Lie must be recorded for truth tracking');

  // Objective WorldEventRecord MUST stay untouched!
  const storedEv = rc.worldEvents.find((e) => e.id === ev.id)!;
  assert.equal(storedEv.factValue, 'orcs_attacked', 'Rumors/lies must NEVER mutate objective WorldEventRecord');

  // Now A (eyewitness) confronts D/C: C lies directly to eyewitness A -> lie MUST be exposed & trust slashed!
  const aTrustBefore = ensureActorCommState(rc, a).relations[c.id]?.trust ?? 0.48;
  emitSemanticMessage(w, c, {
    category: 'past_event',
    speechAct: 'lie',
    style: 'normal',
    originEventId: ev.id,
    isLie: true,
    claimedFactKey: 'raid_east_caravan',
    claimedValue: 'elves_attacked',
    trueValue: 'orcs_attacked',
    confidence: 0.85,
    tags: ['караван', 'ложь'],
    summaryRu: 'Это точно были эльфы!',
    forceListeners: [a.id],
  });
  const aTrustAfter = ensureActorCommState(rc, a).relations[c.id]?.trust ?? 0.48;
  assert.equal(rc.telemetry.liesExposed >= 1, true, 'Eyewitness contradiction must expose lie');
  assert.equal(aTrustAfter < aTrustBefore, true, 'Exposing a lie must slash trust toward liar');

  const lineage = traceMessageLineage(w, res1.message.id);
  assert.equal(lineage.worldEvent?.id, ev.id, 'Lineage trace must resolve back to objective world event');
  pass('Test 2 (Rumors, lies, exposure & immutable truth)', `exposed=${rc.telemetry.liesExposed}, hops=${rc.telemetry.rumorHops}`);
}

function test3_CardProposalJointPlanAndParallelChannel(): void {
  const w = createInitialWorld(4043);
  const [a, b] = w.subjects;
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 3, z: 0 };
  a.species = 'human';
  b.species = 'human';
  a.alive = true;
  b.alive = true;
  b.energy = 0.9;
  b.fatigue = 0.05;
  b.rzx.prefrontal.focus = 0.9;
  a.rzx.sharedIntent.actionKind = 'forage';

  const rc = ensureRelationalCommState(w);
  const res = emitSemanticMessage(w, a, {
    category: 'card_proposal',
    speechAct: 'invite',
    style: 'normal',
    confidence: 0.9,
    urgency: 0.7,
    cardRefId: 'comm_invite_join',
    tags: ['зерно', 'приглашение', 'поход'],
    components: { cardId: 'comm_invite_join', cardName: 'Поиск продовольствия на севере', motive: 'дефицит зерна' },
    summaryRu: 'Я собираюсь идти на север за зерном. Пойдёшь со мной?',
    summaryEn: 'I plan to head north for grain. Will you join me?',
    forceListeners: [b.id],
  });

  // Realization works in both RU & EN without LLM
  assert.ok(res.realizedEn.includes('grain'), 'English realization must work locally');
  // Speech channel runs concurrently with physical forage action
  const aActor = ensureActorCommState(rc, a);
  assert.equal(aActor.channel.physicalActionIntent, 'forage', 'Physical action intent preserved during speech');
  assert.equal(aActor.channel.speechExecution, 'concurrent', 'Moving/foraging speech must be concurrent, not blocking');
  // Listener evaluated card proposal independently via RZX
  const rpt = res.reports.find((r) => r.toListenerId === b.id);
  assert.ok(rpt?.cardProposalEvaluated, 'Listener must evaluate card proposal via RZX');
  assert.equal(rpt!.cardProposalEvaluated!.accepted, true, 'High-focus trusted listener should accept low-risk invite');
  assert.ok(rc.jointPlans.length >= 1, 'Accepted proposal should form a JointPlan');
  pass('Test 3 (Card proposal, JointPlan & parallel SpeechIntent)', `jointPlans=${rc.jointPlans.length}, mode=${aActor.channel.speechExecution}`);
}

function test4_MemeTransmissionAndTtsAdapter(): void {
  const w = createInitialWorld(4044);
  const [a, b] = w.subjects;
  a.pos = { x: 0, z: 0 };
  b.pos = { x: 3, z: 0 };
  a.species = 'human';
  b.species = 'human';
  a.alive = true;
  b.alive = true;
  b.rzx.prefrontal.focus = 0.85;
  b.fatigue = 0.05;
  const rc = ensureRelationalCommState(w);
  const bActor = ensureActorCommState(rc, b);
  delete bActor.memes['meme_grain_allies'];

  // Expose meme 3 times -> transitions absent -> detected -> partial -> acquired
  for (let i = 0; i < 3; i++) {
    emitSemanticMessage(w, a, {
      category: 'meme_teaching',
      speechAct: 'explain',
      style: 'normal',
      confidence: 0.9,
      memeRefId: 'meme_grain_allies',
      tags: ['союз', 'зерно'],
      components: { memeTag: 'союз_голод', memeRuleRu: 'Если нет зерна — ищи союзников.' },
      summaryRu: 'Запомни: если у поселения нет зерна, нужно искать союзников.',
      forceListeners: [b.id],
    });
  }
  const m = bActor.memes['meme_grain_allies'];
  assert.ok(m, 'Meme must be created after speech exposure');
  assert.ok(m.state === 'acquired' || m.state === 'partial' || m.state === 'practiced', `Unexpected meme state: ${m.state}`);

  // Local TTS adapter test with mock provider + cache hit
  const calls: TtsSpeakRequest[] = [];
  const mockProvider: LocalTtsProvider = {
    name: 'mock-local',
    isAvailable: () => true,
    speak: (req): TtsSpeakResult => {
      calls.push(req);
      return { spoken: true, cached: false, providerName: 'mock-local' };
    },
    cancel: () => undefined,
  };
  const tts = new LocalTtsAdapter(mockProvider);
  const r1 = tts.speak({ speakerId: a.id, text: 'Тревога у моста!', lang: 'ru', priority: 'urgent', style: 'shout' });
  const r2 = tts.speak({ speakerId: a.id, text: 'Тревога у моста!', lang: 'ru', priority: 'urgent', style: 'shout' });
  assert.equal(r1.spoken, true);
  assert.equal(r1.cached, false);
  assert.equal(r2.cached, true, 'Repeated utterance must record cache hit');
  assert.equal(calls.length, 2);
  pass('Test 4 (Meme adoption stages & local TTS adapter)', `memeState=${m.state}, cacheHits=${tts.getStats().cacheHits}`);
}

function test5_CatalogPersistenceAndInspectorTrace(): void {
  assert.equal(COMMUNICATION_NPC_CARDS.length, 34, 'Must add exactly 34 communication RZX cards');
  assert.equal(NPC_ACTION_CARDS.length, 672, 'Global catalog must be 638 + 34 = 672');
  const commIds = new Set(COMMUNICATION_NPC_CARDS.map((c) => c.id));
  assert.equal(commIds.size, 34, 'All communication card IDs must be unique');

  const w = createInitialWorld(4045);
  for (let i = 0; i < 40; i++) {
    w.tick += 1;
    stepRelationalCommunication(w, 0.1);
  }
  const json = serializeWorld(w);
  const restored = deserializeWorld(json);
  assert.ok(restored, 'World must deserialize cleanly');
  const rcBefore = ensureRelationalCommState(w);
  const rcAfter = ensureRelationalCommState(restored!);
  assert.equal(rcAfter.telemetry.messagesSpoken, rcBefore.telemetry.messagesSpoken, 'Communication telemetry must persist');
  assert.equal(rcAfter.messages.length, rcBefore.messages.length, 'Semantic messages must persist');

  const trace = getNpcInformationTrace(restored!, restored!.subjects[0].id);
  assert.ok(trace, 'Inspector trace must be returned for live NPC');
  pass('Test 5 (34 comm cards, 672 catalog, persistence & inspector trace)', `spoken=${rcAfter.telemetry.messagesSpoken}, msgs=${rcAfter.messages.length}`);
}

test1_AcousticsVisibilityVsAudibility();
test2_RumorsLiesAndObjectiveTruth();
test3_CardProposalJointPlanAndParallelChannel();
test4_MemeTransmissionAndTtsAdapter();
test5_CatalogPersistenceAndInspectorTrace();
console.log('ALL RELATIONAL COMMUNICATION & INFORMATION ECOLOGY TESTS PASSED.');
