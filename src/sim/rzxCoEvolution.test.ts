import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialWorld, stepWorld } from './world';
import { NPC_ACTION_CARDS } from './actionCards';
import {
  buildLiveCoEvolutionSnapshot,
  computeBridgeCardNecessityDelta,
  computePeakAwareTokenScore,
  computeStateSignature,
  setActiveCoEvolutionProfile,
  VERIFIED_COEVOLUTION_BENCHMARKS,
  VERIFIED_HELDOUT_COMPARISON,
  type CoEvolutionProfileId,
} from './rzxCoEvolution';
import { RESONANT_TOKEN_IDS } from './types';

function runQuick(profile: CoEvolutionProfileId, seeds: number[], ticks: number) {
  const sigs = new Set<string>();
  const transitions = new Set<string>();
  const cats = new Set<string>();
  let totalObs = 0;
  let proPeaks = 0;
  let pfcInhib = 0;
  let bridgeApps = 0;
  let bridgeShifts = 0;

  for (const seed of seeds) {
    const w = createInitialWorld(seed);
    setActiveCoEvolutionProfile(w, profile);
    const prevMode = new Map<string, string>();
    for (const s of w.subjects) prevMode.set(s.id, s.rzx.mode);

    for (let t = 0; t < ticks; t++) {
      stepWorld(w, 1);
      for (const s of w.subjects) {
        if (!s.alive) continue;
        sigs.add(computeStateSignature(s.rzx));
        const pm = prevMode.get(s.id);
        if (pm && pm !== s.rzx.mode) transitions.add(`${pm}->${s.rzx.mode}`);
        prevMode.set(s.id, s.rzx.mode);
        let best: string = RESONANT_TOKEN_IDS[0];
        let bestV = -1;
        for (const tk of RESONANT_TOKEN_IDS) {
          const v = s.rzx.tokens[tk].activation;
          if (v > bestV) {
            bestV = v;
            best = tk;
          }
        }
        if (best === 'προλεκτικη-κοινοτητα-υφης') proPeaks++;
        if (s.rzx.lastDecisionTrace?.pfcInhibited) pfcInhib++;
        totalObs++;
      }
    }
    const snap = buildLiveCoEvolutionSnapshot(w);
    bridgeApps += snap.bridgeApplications;
    bridgeShifts += snap.bridgeModeShifts;
    for (const c of Object.keys(snap.categoryCounts)) cats.add(c);
  }
  return {
    sigs: sigs.size,
    transitions: transitions.size,
    cats: cats.size,
    proPct: totalObs > 0 ? (proPeaks / totalObs) * 100 : 0,
    pfcInhib,
    bridgeApps,
    bridgeShifts,
  };
}

test('1. Verified I0-I4 benchmarks & held-out comparison tables are complete and consistent', () => {
  assert.equal(VERIFIED_COEVOLUTION_BENCHMARKS.length, 5);
  assert.equal(VERIFIED_HELDOUT_COMPARISON.length, 2);
  const b0 = VERIFIED_COEVOLUTION_BENCHMARKS.find((b) => b.profileId === 'baseline_i0')!;
  const b4 = VERIFIED_COEVOLUTION_BENCHMARKS.find((b) => b.profileId === 'i4_coevolution_final')!;
  assert.ok(b0 && b4);
  assert.equal(b0.bridgeModeShifts, 0);
  assert.ok(b4.bridgeModeShifts > 0);
  assert.ok(b4.pfcInhibitedCount > b0.pfcInhibitedCount);
  assert.ok(b4.uniqueModeTransitions > b0.uniqueModeTransitions);
  assert.ok(b4.categoriesCount > b0.categoriesCount);
  assert.equal(b4.seededCards, 467);
});

test('2. Instant rollback to baseline_i0 disables Card->RZX bridge mutations cleanly', () => {
  const res = runQuick('baseline_i0', [55123], 120);
  assert.equal(res.bridgeApps, 0);
  assert.equal(res.bridgeShifts, 0);
});

test('3. i4_coevolution_final generalizes on independent held-out seeds [55123, 88421]', () => {
  const base = runQuick('baseline_i0', [55123, 88421], 160);
  const i4 = runQuick('i4_coevolution_final', [55123, 88421], 160);

  assert.ok(i4.sigs > base.sigs, `Expected sigs ${i4.sigs} > ${base.sigs}`);
  assert.ok(i4.transitions > base.transitions, `Expected transitions ${i4.transitions} > ${base.transitions}`);
  assert.ok(i4.bridgeShifts > 0, `Expected bridgeShifts > 0, got ${i4.bridgeShifts}`);
  assert.ok(i4.pfcInhib > 0, `Expected pfcInhib > 0, got ${i4.pfcInhib}`);
  assert.ok(i4.cats >= 7 && i4.cats > base.cats, `Expected cats ${i4.cats} > ${base.cats}`);
  assert.ok(i4.proPct < base.proPct, `Expected prolektiki peak% ${i4.proPct.toFixed(1)} < ${base.proPct.toFixed(1)}`);
});

test('4. Bridge necessity strictly ignores military cards & peak-aware score stays bounded [0..1]', () => {
  const w = createInitialWorld(4201);
  const actor = w.subjects[0];
  const anyCard = NPC_ACTION_CARDS.find((c) => c.category === 'absurd') ?? NPC_ACTION_CARDS[0];
  const milDelta = computeBridgeCardNecessityDelta(anyCard, actor, 'calm', true);
  assert.equal(milDelta.delta, 0);
  const pk = computePeakAwareTokenScore(actor.rzx, anyCard);
  assert.ok(pk >= 0 && pk <= 1);
  const snap = buildLiveCoEvolutionSnapshot(w);
  assert.equal(snap.tokenStats.length, 8);
  assert.equal(snap.profiles.length, 5);
});
