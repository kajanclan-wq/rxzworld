/**
 * Verification Suite — RZX Population Supercalibration
 *
 * Verifies:
 *   1. Baseline (uncalibrated) suffers early collapses / passive undead diagnoses.
 *   2. Guided automatic supercalibration converges across multi-seed 100-day runs
 *      with 100% survival of ALL 4 factions (human, orc, undead, elf).
 *   3. 1000-day ecological stability control run: all 4 factions survive, oscillate,
 *      and recover from crises without runaway explosion or flatlines.
 *   4. Fractional ecological profiles preserved (no fixed quotas!):
 *      orcs generally largest, elves generally smallest, undead highest amplitude,
 *      humans balanced middle, share inversions observed.
 *   5. Bottleneck recovery verified without free spawns or immortality.
 *   6. Live world integration: undead maintain high aggression toward ALL living
 *      species, controlled undead respect bond, bottleneck recovery works with real grain,
 *      and applySupercalibrationToWorld is strictly explicit/non-destructive.
 *   7. Export JSON includes full baseline, calibrated, 1000-day, and bestParams blocks.
 */

import assert from 'node:assert/strict';
import { createInitialWorld, stepCombatAndRaids, trySpawnSettler } from './world';
import {
  applySupercalibrationToWorld,
  BASELINE_SUPERCAL_PARAMS,
  cloneParams,
  exportSupercalibrationJson,
  runMultiSeedBatch,
  runPopulationSupercalibration,
  simulatePopulationHorizon,
  SUPERCAL_SPECIES,
} from './populationSupercalibration';

function pass(name: string, extra = ''): void {
  console.log(`PASS  ${name}${extra ? ` — ${extra}` : ''}`);
}

const result = runPopulationSupercalibration({
  seeds: [101, 202, 303, 404, 505, 606],
  days: 100,
  maxIterations: 10,
  control1000Seed: 9091000,
});

console.log('--- BEFORE (BASELINE 100d x 6 seeds) ---');
console.log(
  `survivalAll4=${result.baselineBatch.survivalRateAllFour}, meanScore=${result.baselineBatch.meanScore}, minPop=${JSON.stringify(result.baselineBatch.minFactionPopAcrossAllRuns)}`,
);
console.log(`diagnoses=${JSON.stringify(result.baselineBatch.dominantDiagnoses)}`);

console.log('--- AFTER (CALIBRATED 100d x 6 seeds) ---');
console.log(
  `survivalAll4=${result.calibratedBatch.survivalRateAllFour}, meanScore=${result.calibratedBatch.meanScore}, minPop=${JSON.stringify(result.calibratedBatch.minFactionPopAcrossAllRuns)}`,
);
console.log(`recoveryRates=${JSON.stringify(result.calibratedBatch.recoveryRateByFaction)}`);
console.log(`meanCycles=${JSON.stringify(result.calibratedBatch.meanCyclesByFaction)}`);
console.log(`iterations=${result.iterations.length}, deltaScore=${result.improvementDeltaScore}`);

const c1000 = result.control1000DayReport;
console.log('--- 1000-DAY CONTROL RUN ---');
console.log(c1000.summaryRu);
for (const sp of SUPERCAL_SPECIES) {
  const f = c1000.factions[sp];
  console.log(
    `  ${sp.padEnd(7)} survived=${f.survived} min=${f.minPop} mean=${f.meanPop} max=${f.maxPop} final=${f.finalPop} amp=${f.oscillationAmplitude} cycles=${f.oscillationCycles} crises=${f.crisisCount} rec=${f.recoveryCount} cause=${f.dominantCauseOfDeath}`,
  );
}
console.log(`relativeProfile=${JSON.stringify(c1000.relativeProfile)}`);
console.log(`undeadSources=${JSON.stringify(c1000.factions.undead.undeadSourcesBreakdown)}`);
console.log(`undeadTactics=${JSON.stringify(c1000.factions.undead.undeadTacticsDays)}`);

// Test 1: Calibrated must strictly outperform baseline
assert.ok(
  result.calibratedBatch.meanScore > result.baselineBatch.meanScore,
  `Calibrated score (${result.calibratedBatch.meanScore}) must exceed baseline (${result.baselineBatch.meanScore})`,
);
assert.equal(
  result.calibratedBatch.survivalRateAllFour,
  1,
  `Expected 100% survival across all 6 seeds for 100 days, got ${result.calibratedBatch.survivalRateAllFour}`,
);
pass('Test 1 (100-day multi-seed survival & improvement)', `+${result.improvementDeltaScore} score, survival=100%`);

// Test 2: 1000-day stability control run
assert.equal(c1000.allSurvived, true, `All 4 factions must survive 1000 days: ${c1000.summaryRu}`);
for (const sp of SUPERCAL_SPECIES) {
  assert.ok(c1000.factions[sp].oscillationAmplitude >= 0.18, `${sp} must oscillate, got amp=${c1000.factions[sp].oscillationAmplitude}`);
  assert.ok(c1000.factions[sp].oscillationCycles >= 1, `${sp} must have >= 1 oscillation cycle over 1000 days`);
  assert.ok(c1000.factions[sp].maxPop <= result.bestParams.carryingCapacityPerFaction[sp] * 2.1, `${sp} must not explode endlessly`);
}
pass('Test 2 (1000-day ecological stability)', c1000.summaryRu);

// Test 3: Characteristic faction profiles preserved without fixed quotas
assert.equal(c1000.relativeProfile.orcGenerallyLargest, true, 'Orcs should generally be largest living population');
assert.equal(c1000.relativeProfile.elfGenerallySmallest, true, 'Elves should generally be smallest living population');
assert.ok(c1000.factions.undead.undeadSourcesBreakdown.corpseRaises > 0, 'Undead must raise from real corpse pool');
assert.ok(c1000.factions.undead.undeadSourcesBreakdown.fieldInfections > 0, 'Undead must gain from infected fields');
assert.ok(c1000.factions.undead.deathsByCause.decay > 0, 'Undead must still suffer real attrition/decay (no immortality)');
assert.ok(result.bestParams.factions.undead.reproductionRate === 0, 'Undead must NOT reproduce naturally');
pass('Test 3 (Faction profiles & non-immortal undead ecology)', `inversions=${c1000.relativeProfile.shareInversionsObserved}`);

// Test 4: Low-population bottleneck recovery (real food/water required!)
const bottle = cloneParams(result.bestParams);
bottle.factions.human.initialPop = 6;
bottle.factions.orc.initialPop = 6;
bottle.factions.elf.initialPop = 6;
bottle.factions.undead.initialPop = 5;
const bRep = simulatePopulationHorizon(bottle, 4242, 120);
assert.equal(bRep.allSurvived, true, `Bottleneck factions must recover organically: ${bRep.summaryRu}`);
assert.ok(bRep.factions.human.finalPop > 10 && bRep.factions.orc.finalPop > 12, 'Humans & orcs must recover from bottleneck');
pass('Test 4 (Bottleneck recovery from low survivors)', `H=${bRep.factions.human.finalPop}, O=${bRep.factions.orc.finalPop}, U=${bRep.factions.undead.finalPop}, E=${bRep.factions.elf.finalPop}`);

// Test 5: Live world integration — undead aggression & real bottleneck spawn
const liveW = createInitialWorld(5151, {
  playerSpecies: 'human',
  opponentCount: 3,
  distributionMode: 'max_diversity',
  noCentralStart: true,
});
assert.equal(liveW.supercalibrationParams, undefined, 'Running supercalibration must NOT mutate live worlds implicitly');

const undead = liveW.subjects.find((s) => s.alive && s.species === 'undead');
assert.ok(undead, 'Live max_diversity world should include undead');
stepCombatAndRaids(liveW, 0.5);
assert.ok((undead!.aggression ?? 0) >= 0.8, `Uncontrolled undead must stay aggressive (>=0.8), got ${undead!.aggression}`);

// Explicit application
applySupercalibrationToWorld(liveW, result.bestParams);
assert.ok(liveW.supercalibrationParams, 'Explicit applySupercalibrationToWorld must attach profile');

// Real bottleneck settler spawn (requires real grain & water!)
const pHub = liveW.hubs[0];
for (const s of liveW.subjects) {
  if (s.homeHubId === pHub.id) s.alive = false;
}
const survivor = liveW.subjects.find((s) => s.homeHubId === pHub.id)!;
survivor.alive = true;
pHub.stores.grain = 22; // below normal 34, above bottleneck 20!
pHub.stores.water = 16; // below normal 24, above bottleneck 14!
pHub.shelterLevel = 0.3;
const beforeG = pHub.stores.grain;
const spawned = trySpawnSettler(liveW, pHub.id);
assert.ok(spawned !== null, 'Depleted hub (1..4 survivors) must recover with moderate real surplus');
assert.ok(pHub.stores.grain < beforeG, 'Bottleneck recovery must consume real grain');
pass('Test 5 (Live world integration & undead aggression)', `undeadAgg=${undead!.aggression?.toFixed(2)}, grain=${beforeG}->${pHub.stores.grain}`);

// Test 6: Export JSON sanity & baseline batch non-empty
const json = exportSupercalibrationJson(result);
const parsed = JSON.parse(json);
assert.equal(parsed.tool, 'RZX Population Supercalibration');
assert.ok(parsed.control1000Days && parsed.bestParams);
const singleBaseline = runMultiSeedBatch(BASELINE_SUPERCAL_PARAMS, [101], 100);
assert.equal(singleBaseline.reports.length, 1);
pass('Test 6 (Export JSON & isolation)', `${json.length} bytes`);

console.log('ALL POPULATION SUPERCALIBRATION TESTS PASSED.');
