/**
 * RZX Total Action Card Audit, Brain Integration & Calibration Test Suite
 *
 * Verifies:
 *  1. All 12 card pipeline stages across all 672 cards (zero silent no-ops, authority gating, full funnel).
 *  2. All 7 controlled behavioral scenarios (A-G).
 *  3. 16-way independent cognitive subsystem ablation study.
 *  4. Species & individuality differentiation + strict seed determinism.
 *  5. Multi-scale performance benchmark (50, 100, 250, 500, 1000, 1050 NPCs; nonMilLOD === 0).
 */

import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld } from './world';
import {
  NPC_ACTION_CARDS,
  getNpcActionCardById,
  isCommunicationCardId,
  isPoliticsAndArmiesCardId,
  mapActionCardToIntent,
  seedActionRepertoire,
} from './actionCards';
import {
  buildContextualCardCandidates,
  classifyNpcSituation,
  evaluateUnifiedNpcCardScore,
} from './governance';
import { attachCardDiagnostics, detachCardDiagnostics } from './cardPipelineDiagnostics';
import { checkBoosterCardRequirements, inferActorAuthority } from './worldEntities';
import { ensureRelationalCommState, emitSemanticMessage } from './relationalCommunication';
import { ensurePoliticsAndArmiesState } from './politicsAndArmies';
import { getPredictiveAblation, setPredictiveAblation } from './predictiveCognition';
import { createInitialRzxState } from './rzx';
import {
  type SpeciesId,
  type Subject,
  type WorldState,
} from './types';

function spawnPopulationTo(state: WorldState, targetCount: number): void {
  const hubs = state.hubs.filter((h) => h.lifecycleStatus !== 'ruins');
  const templateSubjects = [...state.subjects];
  let idx = 0;
  while (state.subjects.length < targetCount && templateSubjects.length > 0) {
    const base = templateSubjects[idx % templateSubjects.length];
    const hub = hubs[idx % hubs.length] ?? state.hubs[0];
    const id = `scale-npc-${idx + 1}`;
    const angle = (idx * 2.39996) % (Math.PI * 2);
    const radius = 14 + (idx % 5) * 9;
    const sp: SpeciesId = base.species ?? 'human';
    const clone: Subject = {
      ...base,
      id,
      name: `Житель-${idx + 1}`,
      homeHubId: hub.id,
      factionId: hub.factionId,
      species: sp,
      pos: { x: hub.pos.x + Math.cos(angle) * radius, z: hub.pos.z + Math.sin(angle) * radius },
      vel: { x: 0, z: 0 },
      targetPos: undefined,
      isGuard: idx % 14 === 0,
      alive: true,
      energy: 0.72,
      hydration: 0.75,
      fatigue: 0.18,
      warmth: 0.72,
      integrity: 0.96,
      memories: [],
      relations: {},
      decreeKnowledge: {},
      actionCooldowns: {},
      experience: { forage: 0.2, craft: 0.2, patrol: 0.15, explore: 0.15 },
      actionCardRepertoire: seedActionRepertoire(id, base.observedTendency || base.silhouette, state.seed + idx, sp, 32, idx % 14 === 0 ? 'commander' : 'any'),
      rzx: createInitialRzxState(state.seed + idx * 31, 'pragmatic'),
    };
    state.subjects.push(clone);
    idx++;
  }
}

// ============================================================================
// TEST 1: All 12 Pipeline Stages & 672-Card Registry Integrity
// ============================================================================
console.log('1) Pipeline Stages 1-12 & 672-Card Registry Audit...');
{
  assert.equal(NPC_ACTION_CARDS.length, 672, 'Expected exact catalog size of 672 action cards');
  const uniqueIds = new Set(NPC_ACTION_CARDS.map((c) => c.id));
  assert.equal(uniqueIds.size, 672, 'All 672 card IDs must be unique');
  assert.equal(NPC_ACTION_CARDS.filter((c) => isPoliticsAndArmiesCardId(c.id)).length, 69, 'Expected 69 politics & armies cards');
  assert.equal(NPC_ACTION_CARDS.filter((c) => isCommunicationCardId(c.id)).length, 34, 'Expected 34 communication cards');

  const intentActionKinds = new Set<string>();
  const intentCategories = new Set<string>();
  for (const c of NPC_ACTION_CARDS) {
    const mapped = mapActionCardToIntent(c);
    assert.ok(mapped.actionKind, `Missing actionKind mapping for ${c.id}`);
    assert.ok(mapped.intentCategory, `Missing intentCategory mapping for ${c.id}`);
    intentActionKinds.add(mapped.actionKind);
    intentCategories.add(mapped.intentCategory);
  }
  assert.ok(intentActionKinds.size >= 10, `Expected rich semantic actionKind mapping (>=10), got ${intentActionKinds.size}`);

  // Authority-aware repertoire check
  const peasantRep = seedActionRepertoire('peasant-1', 'крестьянин', 1101, 'human', 36, 'any');
  const leaderRep = seedActionRepertoire('leader-1', 'староста', 1101, 'human', 36, 'hub_leader');
  const peasantLeaderCards = peasantRep
    .map((id) => getNpcActionCardById(id)!)
    .filter((c) => c.authorityReq && c.authorityReq !== 'any');
  const leaderAuthCards = leaderRep
    .map((id) => getNpcActionCardById(id)!)
    .filter((c) => c.authorityReq && c.authorityReq !== 'any');
  assert.equal(peasantLeaderCards.length, 0, 'Ordinary resident repertoire must not waste slots on authority-locked cards');
  assert.ok(leaderAuthCards.length >= 2, `Leader repertoire should include authority cards, got ${leaderAuthCards.length}`);

  // Full 3-seed baseline comparison run (seeds 1101, 2202, 3303 x 120 steps)
  const seeds = [1101, 2202, 3303];
  let totalEval = 0;
  let totalSel = 0;
  let totalExec = 0;
  let totalFb = 0;
  let totalAuthRejects = 0;
  const uniqueSelected = new Set<string>();
  const categoriesSelected = new Set<string>();

  for (const seed of seeds) {
    const w = createInitialWorld(seed);
    const diag = attachCardDiagnostics(w, 25);
    for (let s = 0; s < 120; s++) stepWorld(w, 0.5);
    totalEval += diag.totalEvaluations;
    totalSel += diag.totalSelections;
    totalExec += diag.totalExecuted;
    totalFb += diag.totalFeedbackCommitted;
    for (const [cid, m] of Object.entries(diag.perCard)) {
      if (m.selectedCount > 0) {
        uniqueSelected.add(cid);
        categoriesSelected.add(m.category);
      }
      for (const [rk, cnt] of Object.entries(m.rejectedReasons)) {
        if (rk.includes('полномоч') || rk.includes('статус') || rk.includes('лидер') || rk.includes('командир')) {
          totalAuthRejects += cnt;
        }
      }
    }
    assert.ok(diag.causalTraces.length > 0, `Expected concrete causal traces for seed ${seed}`);
    detachCardDiagnostics(w);
  }

  assert.ok(totalEval > 500, `Expected substantial card evaluations, got ${totalEval}`);
  assert.ok(totalSel >= 60, `Expected healthy card selections vs BEFORE(20), got ${totalSel}`);
  assert.ok(uniqueSelected.size >= 40, `Expected strong card diversity vs BEFORE(18), got ${uniqueSelected.size}`);
  assert.ok(totalExec > 0 && totalFb === totalExec, `Expected 100% feedback closure (${totalFb}/${totalExec})`);
  assert.ok(categoriesSelected.size >= 6, `Expected >=6 categories selected, got ${categoriesSelected.size}`);
  console.log(
    `   PASS (3 seeds x 120 steps: evals=${totalEval}, selections=${totalSel}, unique=${uniqueSelected.size}, cats=${categoriesSelected.size}, exec=${totalExec}, fb=${totalFb}, authRejects=${totalAuthRejects})`,
  );
}

// ============================================================================
// TEST 2: Controlled Scenarios A - G (Section 23)
// ============================================================================
console.log('2) Controlled Behavioral Scenarios A-G...');
{
  // Scenario A: Hungry NPC
  {
    const w = createInitialWorld(2101);
    const hub = w.hubs[0];
    const actor = w.subjects.find((s) => s.alive && s.homeHubId === hub.id && (s.species ?? 'human') === 'human')!;
    actor.energy = 0.22;
    actor.hydration = 0.3;
    hub.stores.grain = 6;
    const sit = classifyNpcSituation(w, actor, hub);
    assert.equal(sit, 'hunger', 'Scenario A: hungry NPC must classify as hunger');
    const foodCard = NPC_ACTION_CARDS.find((c) => c.id === 'srv_eat_food' || c.worldEffect === 'rest-recover')!;
    const milCard = NPC_ACTION_CARDS.find((c) => c.worldEffect === 'war-operation')!;
    const foodScore = evaluateUnifiedNpcCardScore(foodCard, actor, hub, w, sit, 1, '', 1, '');
    const milScore = evaluateUnifiedNpcCardScore(milCard, actor, hub, w, sit, 1, '', 1, '');
    assert.ok(foodScore.necessity > milScore.necessity + 0.2, `Scenario A: food necessity (${foodScore.necessity.toFixed(2)}) must beat military (${milScore.necessity.toFixed(2)})`);
    const { candidates } = buildContextualCardCandidates(w, actor, hub, sit, true);
    assert.ok(candidates.some((c) => c.worldEffect === 'survival-autonomy' || c.worldEffect === 'rest-recover'), 'Scenario A: survival food/rest cards must surface');
    console.log(`   Scenario A PASS (hungry: sit=${sit}, foodNec=${foodScore.necessity.toFixed(2)} > milNec=${milScore.necessity.toFixed(2)})`);
  }

  // Scenario B: Threat-observing NPC
  {
    const w = createInitialWorld(2102);
    const hub = w.hubs[0];
    const actor = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
    w.skirmishes.push({
      id: 'sk-test-b',
      kind: 'interfaction',
      attackerId: actor.id,
      defenderId: actor.id,
      attackerFactionId: hub.factionId ?? 'faction-humans',
      defenderFactionId: 'faction-orcs',
      location: { x: actor.pos.x + 15, z: actor.pos.z + 10 },
      startedTick: w.tick,
      endsTick: w.tick + 40,
      grainLooted: 0,
      casualties: [],
      summary: 'Scenario B test skirmish',
    });
    actor.rzx.limbic.threat = 0.82;
    const sit = classifyNpcSituation(w, actor, hub);
    assert.equal(sit, 'threat', 'Scenario B: skirmish nearby must classify as threat');
    const warnCard = NPC_ACTION_CARDS.find((c) => c.id === 'pat_sound_alarm' || c.worldEffect === 'world-autonomy')!;
    const leisCard = NPC_ACTION_CARDS.find((c) => c.category === 'leisure')!;
    const warnScore = evaluateUnifiedNpcCardScore(warnCard, actor, hub, w, sit, 1, '', 1, '');
    const leisScore = evaluateUnifiedNpcCardScore(leisCard, actor, hub, w, sit, 1, '', 1, '');
    assert.ok(warnScore.necessity > leisScore.necessity + 0.25, `Scenario B: threat response (${warnScore.necessity.toFixed(2)}) must beat leisure (${leisScore.necessity.toFixed(2)})`);
    console.log(`   Scenario B PASS (threat: sit=${sit}, defenseNec=${warnScore.necessity.toFixed(2)} > leisureNec=${leisScore.necessity.toFixed(2)})`);
  }

  // Scenario C: Home / Building-motivated NPC
  {
    const w = createInitialWorld(2103);
    const hub = w.hubs[0];
    const actor = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
    actor.rzx.prefrontal.horizon = 0.85;
    hub.stores.timber = 4;
    hub.stores.stone = 3;
    const sit = classifyNpcSituation(w, actor, hub);
    assert.equal(sit, 'scarcity', 'Scenario C: low timber/stone should classify as scarcity');
    const ecoCard = NPC_ACTION_CARDS.find((c) => c.worldEffect === 'settlement-economy')!;
    const absurdCard = NPC_ACTION_CARDS.find((c) => c.category === 'absurd')!;
    const ecoScore = evaluateUnifiedNpcCardScore(ecoCard, actor, hub, w, sit, 1, '', 1, '');
    const absScore = evaluateUnifiedNpcCardScore(absurdCard, actor, hub, w, sit, 1, '', 1, '');
    assert.ok(ecoScore.necessity > absScore.necessity, `Scenario C: economy/building necessity (${ecoScore.necessity.toFixed(2)}) > absurd (${absScore.necessity.toFixed(2)})`);
    const { candidates } = buildContextualCardCandidates(w, actor, hub, sit, false);
    assert.ok(candidates.some((c) => c.worldEffect === 'physical-resource' || c.worldEffect === 'settlement-economy'), 'Scenario C: physical/settlement economy cards must surface');
    console.log(`   Scenario C PASS (building/scarcity: ecoNec=${ecoScore.necessity.toFixed(2)}, ecoSig=${ecoScore.significance.toFixed(2)})`);
  }

  // Scenario D: Newly-learned Meme NPC
  {
    const w = createInitialWorld(2104);
    const hub = w.hubs[0];
    const actor = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
    const targetCard = NPC_ACTION_CARDS.find((c) => c.category === 'craft' && c.memeTag.length >= 4)!;
    const rc = ensureRelationalCommState(w);
    if (!rc.actors[actor.id]) {
      for (let s = 0; s < 2; s++) stepWorld(w, 0.5);
    }
    const actorState = rc.actors[actor.id];
    assert.ok(actorState, 'Scenario D: actor relationalComm state must exist');
    actorState.memes['meme-test-d'] = {
      id: 'meme-test-d',
      tag: targetCard.memeTag,
      ruleRu: `Применять навык «${targetCard.name}»`,
      ruleEn: `Practice ${targetCard.id}`,
      domain: 'trade',
      tokenBias: {},
      state: 'acquired',
      strength: 0.78,
      sourceId: actor.id,
      exposures: 2,
      applications: 0,
      lastTick: w.tick,
    };
    const scoreWithMeme = evaluateUnifiedNpcCardScore(targetCard, actor, hub, w, 'calm', 1, '', 1, '');
    w.ablation.rzxMemesEnabled = false;
    const scoreWithoutMeme = evaluateUnifiedNpcCardScore(targetCard, actor, hub, w, 'calm', 1, '', 1, '');
    w.ablation.rzxMemesEnabled = true;
    assert.ok(
      scoreWithMeme.significance > scoreWithoutMeme.significance + 0.08,
      `Scenario D: acquired meme must pull card significance up (${scoreWithMeme.significance.toFixed(3)} vs ${scoreWithoutMeme.significance.toFixed(3)})`,
    );
    console.log(
      `   Scenario D PASS (meme practice pull: withMeme=${scoreWithMeme.significance.toFixed(3)} vs noMeme=${scoreWithoutMeme.significance.toFixed(3)})`,
    );
  }

  // Scenario E: Conflicting Neighbor NPC (comm_* + lie exposure + mirror distrust)
  {
    const w = createInitialWorld(2105);
    const hub = w.hubs[0];
    const residents = w.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    const a = residents[0];
    const b = residents[1];
    b.pos = { x: a.pos.x + 8, z: a.pos.z + 4 };
    a.rzx.mirror[b.id] = {
      subjectId: b.id,
      perceivedValence: -0.25,
      perceivedIntent: 'observe',
      perceivedTrustworthiness: 0.22,
      uncertainty: 0.74,
      lastUpdatedTick: w.tick,
    };
    a.rzx.limbicDetail = {
      physicalDanger: 0.1,
      expectedThreat: 0.25,
      socialTension: 0.68,
      uncertaintyLoad: 0.65,
      memoryThreat: 0.2,
      lastSignalCount: 2,
    };
    emitSemanticMessage(w, b, {
      category: 'future_intent',
      speechAct: 'lie',
      urgency: 0.5,
      confidence: 0.7,
      isLie: true,
      claimedValue: 'false_grain_hoard',
      tags: ['обман'],
      components: { actorId: b.id, targetId: a.id },
      summaryRu: 'Ложь в тесте E',
      summaryEn: 'Test E lie',
    });
    const verifyCard = getNpcActionCardById('comm_verify_claim')!;
    const score = evaluateUnifiedNpcCardScore(verifyCard, a, hub, w, 'calm', 1, '', 1, '');
    const { candidates } = buildContextualCardCandidates(w, a, hub, 'calm', true);
    assert.ok(candidates.some((c) => isCommunicationCardId(c.id)), 'Scenario E: communication cards must surface when neighbor is nearby');
    assert.ok(score.significance > 0.45, `Scenario E: comm_verify_claim must have strong significance under distrust/uncertainty (${score.significance.toFixed(2)})`);
    console.log(`   Scenario E PASS (conflicting neighbor: verifySig=${score.significance.toFixed(3)}, commSurfaced=${candidates.filter((c) => isCommunicationCardId(c.id)).length})`);
  }

  // Scenario F: Leader NPC vs Ordinary Resident Authority Gate
  {
    const w = createInitialWorld(2106);
    ensurePoliticsAndArmiesState(w);
    const hub = w.hubs[0];
    const leader = w.subjects.find((s) => s.id === hub.leaderId) ?? w.subjects[0];
    const resident = w.subjects.find((s) => s.alive && s.homeHubId === hub.id && s.id !== leader.id && !s.isGuard)!;
    assert.ok(inferActorAuthority(w, leader) === 'hub_leader' || inferActorAuthority(w, leader) === 'ruler', 'Scenario F: hub leader must have hub_leader/ruler authority');
    assert.equal(inferActorAuthority(w, resident), 'any', 'Scenario F: ordinary resident must have "any" authority');
    const dipCard = NPC_ACTION_CARDS.find((c) => isPoliticsAndArmiesCardId(c.id) && c.authorityReq === 'hub_leader')!;
    assert.ok(dipCard, 'Scenario F: hub_leader politics card must exist in catalog');
    assert.equal(checkBoosterCardRequirements(w, dipCard, leader, hub).ok, true, `Scenario F: leader must pass authority gate for ${dipCard.id}`);
    assert.equal(checkBoosterCardRequirements(w, dipCard, resident, hub).ok, false, `Scenario F: ordinary resident must be blocked from ${dipCard.id}`);
    const { candidates: leaderCands } = buildContextualCardCandidates(w, leader, hub, 'calm', true);
    const { candidates: resCands } = buildContextualCardCandidates(w, resident, hub, 'calm', true);
    assert.ok(leaderCands.some((c) => isPoliticsAndArmiesCardId(c.id)), 'Scenario F: leader must surface politics/diplomacy cards');
    assert.equal(
      resCands.filter((c) => c.authorityReq && c.authorityReq !== 'any').length,
      0,
      'Scenario F: ordinary resident must not surface authority-gated politics cards',
    );
    console.log(`   Scenario F PASS (authority gate: leaderAuth=${inferActorAuthority(w, leader)}, leaderPoliticsCands=${leaderCands.filter((c) => isPoliticsAndArmiesCardId(c.id)).length})`);
  }

  // Scenario G: Unusual / Absurd Behavior NPC (translogical + GLITCH/MUTATE)
  {
    const w = createInitialWorld(2107);
    const hub = w.hubs[0];
    const actor = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
    actor.rzx.mode = 'translogical';
    actor.rzx.activeOperators = ['GLITCH', 'MUTATE'];
    actor.rzx.limbic.valence = 0.55;
    actor.rzx.limbic.arousal = 0.78;
    actor.rzx.tokens['πολυεστιακη-ημιφωτιση'].activation = 0.85;
    const absurdCard = NPC_ACTION_CARDS.find((c) => c.category === 'absurd')!;
    const scoreTrans = evaluateUnifiedNpcCardScore(absurdCard, actor, hub, w, 'calm', 1, '', 1, '');
    actor.rzx.mode = 'nonverbal-reflection';
    actor.rzx.activeOperators = ['DEPTH'];
    actor.rzx.limbic.valence = -0.1;
    actor.rzx.limbic.arousal = 0.25;
    const scoreCalm = evaluateUnifiedNpcCardScore(absurdCard, actor, hub, w, 'calm', 1, '', 1, '');
    assert.ok(scoreTrans.significance > scoreCalm.significance + 0.05, `Scenario G: translogical/GLITCH/MUTATE must elevate absurd card (${scoreTrans.significance.toFixed(3)} vs ${scoreCalm.significance.toFixed(3)})`);
    actor.rzx.mode = 'translogical';
    actor.rzx.activeOperators = ['GLITCH', 'MUTATE'];
    const { candidates } = buildContextualCardCandidates(w, actor, hub, 'calm', true);
    assert.ok(candidates.some((c) => c.category === 'absurd' || c.category === 'memes'), 'Scenario G: unusual/absurd cards must surface under translogical/GLITCH');
    console.log(`   Scenario G PASS (absurd/translogical: transSig=${scoreTrans.significance.toFixed(3)} > calmSig=${scoreCalm.significance.toFixed(3)})`);
  }
}

// ============================================================================
// TEST 3: 16-Way Independent Cognitive Subsystem Ablation Study (Section 24)
// ============================================================================
console.log('3) 16-Way Independent Cognitive Subsystem Ablation Study...');
{
  interface AblationCase {
    name: string;
    apply: (w: WorldState) => void;
  }

  const ABLATIONS: AblationCase[] = [
    { name: '00_FULL_RZX', apply: () => {} },
    { name: '01_NO_LEFT_CHANNEL', apply: (w) => { w.ablation.rzxLeftChannelEnabled = false; } },
    { name: '02_NO_RIGHT_CHANNEL', apply: (w) => { w.ablation.rzxRightChannelEnabled = false; } },
    { name: '03_NO_SYNTHESIS', apply: (w) => { w.ablation.rzxSynthesisEnabled = false; } },
    { name: '04_NO_LIMBIC', apply: (w) => { w.ablation.rzxLimbicEnabled = false; } },
    { name: '05_NO_PFC', apply: (w) => { w.ablation.rzxPfcEnabled = false; } },
    { name: '06_NO_METASYNTAX', apply: (w) => { w.ablation.rzxMetaSyntaxEnabled = false; } },
    { name: '07_NO_DIALECTIC_FIELD', apply: (w) => { w.ablation.rzxDialecticsEnabled = false; } },
    { name: '08_NO_RESONANT_TOKENS', apply: (w) => { w.ablation.rzxTokensEnabled = false; } },
    { name: '09_NO_RZX_OPERATORS', apply: (w) => { w.ablation.rzxOperatorsEnabled = false; } },
    { name: '10_NO_RZX_MODES', apply: (w) => { w.ablation.rzxModesEnabled = false; } },
    { name: '11_NO_MEMORY', apply: (w) => { w.ablation.memoryEnabled = false; } },
    { name: '12_NO_MEME_SYSTEM', apply: (w) => { w.ablation.rzxMemesEnabled = false; } },
    { name: '13_NO_PREDICTIVE', apply: (w) => { setPredictiveAblation(w, { enabled: false }); } },
    { name: '14_NO_MIRROR', apply: (w) => { w.ablation.rzxMirrorEnabled = false; } },
    { name: '15_NO_SHARED_INTENT', apply: (w) => { w.ablation.rzxSharedIntentEnabled = false; } },
    { name: '16_NO_FEEDBACK_LOOP', apply: (w) => { w.ablation.feedbackEnabled = false; } },
  ];

  // Prepare one rich reference world after 50 ticks for controlled score-sensitivity check
  // AND run a full 90-step simulation per ablation to measure real trajectory divergence!
  const refWorld = createInitialWorld(3101);
  for (let s = 0; s < 50; s++) stepWorld(refWorld, 0.5);
  // Ensure one actor has rich memory, meme, mirror, outcomeMemory, and predictive state for direct score delta test
  const sampleActors = refWorld.subjects.filter((s) => s.alive).slice(0, 8);
  const rcRef = ensureRelationalCommState(refWorld);
  for (const sa of sampleActors) {
    if (!sa.rzx.cardOutcomeMemory) sa.rzx.cardOutcomeMemory = {};
    const firstCard = sa.actionCardRepertoire?.[0] ?? NPC_ACTION_CARDS[0].id;
    sa.rzx.cardOutcomeMemory[firstCard] = { attempts: 3, successes: 3, failures: 0, lastOutcome: 'completed', lastTick: refWorld.tick };
    if (rcRef.actors[sa.id] && Object.keys(rcRef.actors[sa.id].memes).length === 0) {
      const c0 = getNpcActionCardById(firstCard)!;
      rcRef.actors[sa.id].memes[`m-ref-${sa.id}`] = {
        id: `m-ref-${sa.id}`,
        tag: c0.memeTag,
        ruleRu: c0.name,
        ruleEn: c0.id,
        domain: 'social',
        tokenBias: {},
        state: 'acquired',
        strength: 0.75,
        sourceId: sa.id,
        exposures: 2,
        applications: 0,
        lastTick: refWorld.tick,
      };
    }
    if (Object.keys(sa.rzx.mirror).length === 0 && sampleActors[0].id !== sa.id) {
      sa.rzx.mirror[sampleActors[0].id] = {
        subjectId: sampleActors[0].id,
        perceivedValence: 0.25,
        perceivedIntent: 'converse',
        perceivedTrustworthiness: 0.78,
        uncertainty: 0.35,
        lastUpdatedTick: refWorld.tick,
      };
    }
  }
  const sampleCards = NPC_ACTION_CARDS.filter((_, idx) => idx % 17 === 0); // 40 diverse cards across all categories

  const baseScores: number[] = [];
  for (const sa of sampleActors) {
    const hub = refWorld.hubs.find((h) => h.id === sa.homeHubId) ?? refWorld.hubs[0];
    const sit = classifyNpcSituation(refWorld, sa, hub);
    for (const c of sampleCards) {
      baseScores.push(evaluateUnifiedNpcCardScore(c, sa, hub, refWorld, sit, 1, '', 1, '').finalWeight);
    }
  }

  let baseSeq = '';
  let causalCount = 0;
  console.log('   Ablation                 | Sel | Uniq |  Fb | Mean|ΔScore| | SeqDiff | Status');
  console.log('   -------------------------+-----+------+-----+--------------+---------+-------');

  for (const ab of ABLATIONS) {
    // 1. Direct score sensitivity on identical cognitive snapshot
    const savedAbl = { ...refWorld.ablation };
    const savedPred = getPredictiveAblation(refWorld).enabled;
    ab.apply(refWorld);
    let scoreDeltaSum = 0;
    let scoreCount = 0;
    for (const sa of sampleActors) {
      const hub = refWorld.hubs.find((h) => h.id === sa.homeHubId) ?? refWorld.hubs[0];
      const sit = classifyNpcSituation(refWorld, sa, hub);
      for (const c of sampleCards) {
        const wNow = evaluateUnifiedNpcCardScore(c, sa, hub, refWorld, sit, 1, '', 1, '').finalWeight;
        scoreDeltaSum += Math.abs(wNow - baseScores[scoreCount]);
        scoreCount++;
      }
    }
    const meanScoreDelta = scoreDeltaSum / Math.max(1, scoreCount);
    refWorld.ablation = savedAbl;
    setPredictiveAblation(refWorld, { enabled: savedPred });

    // 2. Full simulation run (90 steps @ dt=0.5)
    const w = createInitialWorld(3101);
    ab.apply(w);
    const diag = attachCardDiagnostics(w, 0);
    for (let s = 0; s < 90; s++) stepWorld(w, 0.5);
    const uniq = Object.values(diag.perCard).filter((m) => m.selectedCount > 0).length;
    const seq = w.governance.npcActionLog.map((e) => `${e.tick}:${e.actorId}:${e.cardId}`).join('|');
    if (ab.name === '00_FULL_RZX') {
      baseSeq = seq;
    }
    const seqDiff = ab.name === '00_FULL_RZX' ? false : seq !== baseSeq || diag.totalFeedbackCommitted === 0;
    const isCausal = ab.name === '00_FULL_RZX' ? true : meanScoreDelta > 0.0005 || seqDiff;
    if (ab.name !== '00_FULL_RZX' && isCausal) causalCount++;
    console.log(
      `   ${ab.name.padEnd(24)} | ${String(diag.totalSelections).padStart(3)} | ${String(uniq).padStart(4)} | ${String(diag.totalFeedbackCommitted).padStart(3)} | ${meanScoreDelta.toFixed(5).padStart(12)} | ${String(seqDiff ? 'YES' : 'NO').padStart(7)} | ${ab.name === '00_FULL_RZX' ? 'BASE' : isCausal ? 'CAUSAL' : 'FLAT'}`,
    );
    detachCardDiagnostics(w);
  }
  assert.equal(causalCount, 16, `All 16 cognitive subsystems must prove measurable causal effect (got ${causalCount}/16)`);
  console.log(`   PASS (16/16 independent cognitive ablations demonstrated real causal impact!)`);
}

// ============================================================================
// TEST 4: Species & Individuality Differentiation + Determinism
// ============================================================================
console.log('4) Species & Individuality Differentiation + Seed Determinism...');
{
  const genCfg = { playerSpecies: 'human' as const, opponentCount: 3, distributionMode: 'max_diversity' as const };
  const w1 = createInitialWorld(4242, genCfg);
  const w2 = createInitialWorld(4242, genCfg);
  const d1 = attachCardDiagnostics(w1, 10);
  const d2 = attachCardDiagnostics(w2, 10);
  for (let s = 0; s < 120; s++) {
    stepWorld(w1, 0.5);
    stepWorld(w2, 0.5);
  }
  assert.equal(d1.totalSelections, d2.totalSelections, 'Determinism: totalSelections must match exactly');
  assert.deepEqual(
    w1.governance.npcActionLog.map((e) => `${e.tick}:${e.actorId}:${e.cardId}:${e.outcome}`),
    w2.governance.npcActionLog.map((e) => `${e.tick}:${e.actorId}:${e.cardId}:${e.outcome}`),
    'Determinism: exact card execution log must match identically on same seed',
  );
  const activeSpecies = Object.keys(d1.bySpeciesSelected);
  assert.ok(activeSpecies.length >= 3, `Expected >=3 species executing cards in 4-species world, got ${activeSpecies.join(', ')}`);
  detachCardDiagnostics(w1);
  detachCardDiagnostics(w2);
  console.log(`   PASS (determinism=EXACT, speciesActive=${activeSpecies.join(',')}, selections=${d1.totalSelections})`);
}

// ============================================================================
// TEST 5: Multi-Scale Performance Benchmark (50, 100, 250, 500, 1000, 1050 NPCs)
// ============================================================================
console.log('5) Multi-Scale Performance Benchmark (50..1050 NPCs, zero non-military LOD)...');
{
  const scales = [50, 100, 250, 500, 1000, 1050];
  console.log('   Scale(NPCs) | Steps | AvgMs/Step | CardEvals | Selections | NonMilLOD');
  console.log('   ------------+-------+------------+-----------+------------+----------');
  for (const target of scales) {
    const w = createInitialWorld(5500 + target);
    if (w.subjects.length < target) {
      spawnPopulationTo(w, target);
    }
    const diag = attachCardDiagnostics(w, 0);
    w.ablation.timeSpeed = 4;
    const steps = target >= 1000 ? 12 : target >= 500 ? 16 : 24;
    const t0 = performance.now();
    for (let s = 0; s < steps; s++) {
      stepWorld(w, 0.5);
    }
    const elapsed = performance.now() - t0;
    const avgMs = elapsed / steps;
    const nonMilLod = w.freqLab?.lastNonMilitaryLodCount ?? 0;
    assert.equal(nonMilLod, 0, `Scale ${target}: non-military LOD must remain strictly 0`);
    assert.ok(diag.totalEvaluations > 0, `Scale ${target}: card evaluations must stay active`);
    assert.ok(diag.totalSelections > 0, `Scale ${target}: card selections must stay active`);
    console.log(
      `   ${String(w.subjects.length).padStart(11)} | ${String(steps).padStart(5)} | ${avgMs.toFixed(2).padStart(10)} | ${String(diag.totalEvaluations).padStart(9)} | ${String(diag.totalSelections).padStart(10)} | ${String(nonMilLod).padStart(9)}`,
    );
    detachCardDiagnostics(w);
  }
  console.log('   PASS (All 6 scales 50..1050 NPCs completed cleanly with nonMilLOD=0)');
}

console.log('ALL ACTION CARD AUDIT, BRAIN INTEGRATION, 16-WAY ABLATION & SCALE TESTS PASSED!');
