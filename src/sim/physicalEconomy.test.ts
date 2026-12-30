/**
 * Verification Suite — Scenarios A through I + Automated Multi-Config Calibration Sweep
 * for Physical Resource Economy Rebuild, Visible World Ecology & Settlement Activity.
 */

import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld, stepWorld } from './world';
import {
  createPhysicalTaskForNpc,
  ensurePhysicalEconomy,
  getPhysicalEconomySummary,
  inspectHubPhysicalEconomy,
  MAP_SIZE_HALF_BY_PRESET,
  resolveWorldGenParams,
  spendPhysicalResource,
  stepPhysicalEconomy,
} from './physicalEconomy';
import { PHYSICAL_ECONOMY_NPC_CARDS, executePhysicalResourceCard } from './physicalEconomyCards';
import { NPC_ACTION_CARDS } from './actionCards';
import type {
  BiomeDiversityPreset,
  MapSizePreset,
  ResourceDistributionMode,
  ResourceRichnessPreset,
  WorldGenConfig,
} from './types';

function pass(name: string, detail = ''): void {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function runScenarioA_Agriculture(): void {
  const w = createInitialWorld(20261225, { playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed' });
  const pe = ensurePhysicalEconomy(w);
  assert.ok(pe.fields.length >= 2, 'Should seed physical agricultural fields');
  const hub = w.hubs.find((h) => h.id === 'hamlet-north') ?? w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id) ?? w.subjects.find((s) => s.alive)!;

  // Ensure a mature plot exists on hub's first field
  const field = pe.fields.find((f) => f.hubId === hub.id && f.status === 'active')!;
  assert.ok(field && field.plots.length >= 4, 'Active field must have multiple FieldPlots');
  const plot = field.plots[0];
  plot.state = 'mature';
  plot.yieldReady = 6.0;
  const grainBefore = hub.stores.grain;

  // Create physical harvest task — grain must NOT jump immediately before delivery!
  const taskRes = createPhysicalTaskForNpc(w, npc, hub, 'forage');
  assert.equal(taskRes.created, true, 'Harvest task must be created');
  assert.equal(hub.stores.grain, grainBefore, 'Grain must NOT be granted before physical harvest & transfer');

  // Step simulation until harvest completes & transfer arrives
  for (let i = 0; i < 40; i++) stepPhysicalEconomy(w, 0.8);

  assert.equal(pe.telemetry.nonPhysicalResourceGranted, 0, 'nonPhysicalResourceGranted must be 0');
  assert.ok(pe.telemetry.plotsHarvested >= 1, 'At least one plot must be physically harvested');
  assert.ok(pe.telemetry.grainDelivered > 0, 'Harvested grain must be delivered physically');
  assert.ok(hub.stores.grain > grainBefore || pe.agriStorages[hub.id].totalDeposited > 0, 'Hub storage must receive delivered grain');
  pass('Scenario A (Agriculture physical loop)', `harvested=${pe.telemetry.grainHarvested.toFixed(1)}, delivered=${pe.telemetry.grainDelivered.toFixed(1)}`);
}

function runScenarioB_Forestry(): void {
  const w = createInitialWorld(20261226, { playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed' });
  const pe = ensurePhysicalEconomy(w);
  const hub = w.hubs.find((h) => h.id === 'timber-south') ?? w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id) ?? w.subjects.find((s) => s.alive)!;

  const totalWoodBefore = pe.trees.reduce((s, t) => s + t.woodStock, 0);
  const timberBefore = hub.stores.timber;
  const taskRes = createPhysicalTaskForNpc(w, npc, hub, 'fell-timber');
  assert.equal(taskRes.created, true, 'TreeHarvestTask must be created');
  assert.equal(hub.stores.timber, timberBefore, 'Timber must NOT appear instantly');

  for (let i = 0; i < 55; i++) stepPhysicalEconomy(w, 0.8);

  const totalWoodAfter = pe.trees.reduce((s, t) => s + t.woodStock, 0);
  assert.ok(totalWoodAfter < totalWoodBefore, 'Physical standing woodStock must strictly decrease');
  assert.ok(pe.telemetry.timberExtracted > 0, 'Timber must be physically extracted');
  assert.ok(pe.telemetry.timberDelivered > 0, 'Timber must be physically delivered');
  assert.equal(pe.telemetry.nonPhysicalResourceGranted, 0);
  pass('Scenario B (Forestry felling & stock conservation)', `woodDelta=${(totalWoodBefore - totalWoodAfter).toFixed(1)}, delivered=${pe.telemetry.timberDelivered.toFixed(1)}`);
}

function runScenarioC_Quarrying(): void {
  const w = createInitialWorld(20261227, { playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed' });
  const pe = ensurePhysicalEconomy(w);
  const hub = w.hubs.find((h) => h.id === 'quarry-west') ?? w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id) ?? w.subjects.find((s) => s.alive)!;

  const totalStoneBefore = pe.rocks.reduce((s, r) => s + r.stoneStock, 0);
  const taskRes = createPhysicalTaskForNpc(w, npc, hub, 'quarry-stone');
  assert.equal(taskRes.created, true, 'StoneHarvestTask must be created');

  for (let i = 0; i < 65; i++) stepPhysicalEconomy(w, 0.8);

  const totalStoneAfter = pe.rocks.reduce((s, r) => s + r.stoneStock, 0);
  assert.ok(totalStoneAfter < totalStoneBefore, 'Physical rock stoneStock must strictly decrease');
  assert.ok(pe.telemetry.stoneExtracted > 0, 'Stone must be extracted');
  assert.ok(pe.telemetry.stoneDelivered > 0, 'Stone must be delivered');

  const spent = spendPhysicalResource(w, hub, 'stone', 2);
  assert.equal(spent, true, 'Should be able to spend delivered stone');
  assert.equal(pe.stoneStorages[hub.id].stone, Number(hub.stores.stone.toFixed(2)), 'Mirror must match hub.stores.stone');
  pass('Scenario C (Quarrying & synchronized spend)', `stoneDelta=${(totalStoneBefore - totalStoneAfter).toFixed(1)}, delivered=${pe.telemetry.stoneDelivered.toFixed(1)}`);
}

function runScenarioD_ResourcePoorNoMagic(): void {
  const w = createInitialWorld(20261228, {
    playerSpecies: 'human',
    opponentCount: 0,
    distributionMode: 'mixed',
    resourceRichness: 'scarce',
  });
  const pe = ensurePhysicalEconomy(w);
  const hub = w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;

  // Physically remove all standing trees and rocks near hub
  for (const t of pe.trees) {
    t.state = 'felled';
    t.woodStock = 0;
  }
  for (const r of pe.rocks) {
    r.state = 'depleted';
    r.stoneStock = 0;
  }
  for (const h of w.hubs) {
    h.stores.timber = 0;
    h.stores.stone = 0;
  }
  for (const c of w.carts) {
    c.cargo.timber = 0;
    c.cargo.stone = 0;
  }
  for (const s of w.subjects) {
    s.pack.timber = 0;
    s.pack.stone = 0;
  }

  const tRes = createPhysicalTaskForNpc(w, npc, hub, 'fell-timber');
  const sRes = createPhysicalTaskForNpc(w, npc, hub, 'quarry-stone');
  assert.equal(tRes.created, false, 'Cannot fell trees when zero standing trees exist');
  assert.equal(sRes.created, false, 'Cannot quarry stone when zero intact rocks exist');

  for (let i = 0; i < 40; i++) stepWorld(w, 0.5);
  const totalTimberAfter = w.hubs.reduce((s, h) => s + h.stores.timber, 0);
  const totalStoneAfter = w.hubs.reduce((s, h) => s + h.stores.stone, 0);
  assert.equal(totalTimberAfter, 0, 'Zero timber must be conjured out of thin air anywhere');
  assert.equal(totalStoneAfter, 0, 'Zero stone must be conjured out of thin air anywhere');
  assert.ok(pe.telemetry.legacyFaucetBlockedCount > 0, 'Legacy passive faucet must be actively blocked');
  assert.equal(pe.telemetry.nonPhysicalResourceGranted, 0);
  pass('Scenario D (Resource-poor region, zero magic)', `blockedFaucetTicks=${pe.telemetry.legacyFaucetBlockedCount}`);
}

function runScenarioE_FarSettlementActivity(): void {
  const w = createInitialWorld(20261229, {
    playerSpecies: 'human',
    opponentCount: 3,
    distributionMode: 'max_diversity',
    mapSizePreset: 'medium',
  });
  const pe = ensurePhysicalEconomy(w);
  const farHub = w.hubs.find((h) => h.isFarRegion || Math.hypot(h.pos.x, h.pos.z) > 210);
  assert.ok(farHub, 'Should have at least one far settlement');
  assert.ok(Math.abs(farHub.pos.x) <= pe.activeMapHalf && Math.abs(farHub.pos.z) <= pe.activeMapHalf, 'Far hub must lie inside activeMapHalf');

  const snapBefore = inspectHubPhysicalEconomy(w, farHub.id)!;
  assert.ok(snapBefore.treesHealthy + snapBefore.rocksIntact + snapBefore.fieldsCount > 0, 'Far hub must have real nearby physical ecology');

  for (let i = 0; i < 60; i++) stepPhysicalEconomy(w, 0.8);
  const snapAfter = inspectHubPhysicalEconomy(w, farHub.id)!;
  assert.ok(snapAfter.busyResidentsCount > 0 || snapAfter.activeTasksCount > 0 || snapAfter.inTransitTransfersCount > 0, 'Far hub NPCs must actively engage in physical tasks');
  pass('Scenario E (Far settlement parity & activity)', `${farHub.name}: trees=${snapBefore.treesHealthy}, rocks=${snapBefore.rocksIntact}, busy=${snapAfter.busyResidentsCount}`);
}

function runScenarioF_DepletionAdaptation(): void {
  const w = createInitialWorld(20261230, { playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed' });
  const pe = ensurePhysicalEconomy(w);
  const hub = w.hubs.find((h) => h.id === 'quarry-west') ?? w.hubs[0];
  const quarry = pe.quarries.find((q) => q.hubId === hub.id);
  assert.ok(quarry, 'Quarry should exist');

  // Deplete all rocks in that quarry's deposit
  for (const r of pe.rocks.filter((rk) => rk.depositId === quarry.depositId)) {
    r.stoneStock = 0.5;
    r.state = 'quarried';
  }
  const npc = w.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  const quarryRocks = pe.rocks.filter((rk) => rk.depositId === quarry.depositId);
  for (const rock of quarryRocks) {
    npc.pos = { x: rock.pos.x + 6, z: rock.pos.z };
    pe.stoneTasks.push({
      id: `stask-test-${w.nextId++}`,
      hubId: hub.id,
      quarryId: quarry.id,
      depositId: quarry.depositId,
      rockId: rock.id,
      assignedNpcId: npc.id,
      kind: 'extract_stone',
      targetPos: { ...rock.pos },
      progress: 0,
      workRequired: 2,
      status: 'in_progress',
      extractedStone: 0,
      createdTick: w.tick,
    });
    for (let i = 0; i < 12; i++) stepPhysicalEconomy(w, 0.8);
  }
  assert.equal(quarry.status, 'depleted', 'Quarry must become depleted once all its rocks reach 0');

  const abandonCard = PHYSICAL_ECONOMY_NPC_CARDS.find((c) => c.id === 'phys-stone-abandon-quarry')!;
  const res = executePhysicalResourceCard(w, abandonCard, npc, hub);
  assert.equal(res.outcome, 'completed', 'Depleted quarry abandonment card must succeed');
  assert.equal(quarry.status, 'abandoned');
  pass('Scenario F (Depletion & quarry abandonment)', `quarriesAbandoned=${pe.telemetry.quarriesAbandoned}`);
}

function runScenarioG_LongStability(): void {
  const w = createInitialWorld(20261231, { playerSpecies: 'human', opponentCount: 2, distributionMode: 'mixed' });
  for (let i = 0; i < 180; i++) stepWorld(w, 0.6);
  const sum = getPhysicalEconomySummary(w);
  assert.equal(sum.telemetry.nonPhysicalResourceGranted, 0, 'Zero air-resources over long simulation');
  assert.ok(Number.isFinite(sum.telemetry.grainDelivered), 'No NaN in telemetry');
  assert.ok(w.physicalEconomy!.farmTasks.length <= 120, 'Task pruning must keep arrays bounded');
  pass('Scenario G (Long stability & bounded arrays)', `tasksDone=${sum.telemetry.tasksCompleted}, delivered=${Math.round(sum.telemetry.grainDelivered)}z/${Math.round(sum.telemetry.timberDelivered)}d/${Math.round(sum.telemetry.stoneDelivered)}k`);
}

function runScenarioH_MapSizePresets(): void {
  const tiny = resolveWorldGenParams({ playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed', mapSizePreset: 'tiny' });
  const med = resolveWorldGenParams({ playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed', mapSizePreset: 'medium' });
  const large = resolveWorldGenParams({ playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed', mapSizePreset: 'large' });
  const custom = resolveWorldGenParams({ playerSpecies: 'human', opponentCount: 0, distributionMode: 'mixed', mapSizePreset: 'custom', customMapHalf: 2200 });
  assert.equal(med.activeMapHalf, MAP_SIZE_HALF_BY_PRESET.medium);
  assert.ok(med.activeMapHalf <= 1600, 'Default medium map should be ~5x smaller linearly than 7600');
  assert.ok(tiny.activeMapHalf < med.activeMapHalf && med.activeMapHalf < large.activeMapHalf);
  assert.equal(custom.activeMapHalf, 2200);
  pass('Scenario H (Map size presets & custom bounds)', `tiny=±${tiny.activeMapHalf}, med=±${med.activeMapHalf}, large=±${large.activeMapHalf}`);
}

function runScenarioI_SaveLoadRoundtrip(): void {
  const w = createInitialWorld(20261232, { playerSpecies: 'human', opponentCount: 2, distributionMode: 'max_diversity' });
  for (let i = 0; i < 40; i++) stepPhysicalEconomy(w, 0.8);
  const raw = serializeWorld(w);
  const restored = deserializeWorld(raw);
  assert.ok(restored && restored.physicalEconomy, 'Deserialized world must retain physicalEconomy');
  assert.equal(restored.physicalEconomy.trees.length, w.physicalEconomy!.trees.length);
  assert.equal(restored.physicalEconomy.rocks.length, w.physicalEconomy!.rocks.length);
  assert.equal(restored.physicalEconomy.fields.length, w.physicalEconomy!.fields.length);
  assert.equal(restored.hubs[0].stores.grain, w.hubs[0].stores.grain, 'Zero duplication or loss on save/load');
  assert.equal(restored.activeMapHalf, w.activeMapHalf);
  pass('Scenario I (Save/load roundtrip)', `trees=${restored.physicalEconomy.trees.length}, fields=${restored.physicalEconomy.fields.length}`);
}

function runCardLibraryCheck(): void {
  assert.equal(PHYSICAL_ECONOMY_NPC_CARDS.length, 21, 'Must define exactly 21 physical resource cards (9+6+6)');
  const idsInMain = new Set(NPC_ACTION_CARDS.map((c) => c.id));
  for (const c of PHYSICAL_ECONOMY_NPC_CARDS) {
    assert.ok(idsInMain.has(c.id), `Card ${c.id} must be registered in NPC_ACTION_CARDS`);
  }
  pass('Card Library Check (21 physical resource cards registered)', `totalCatalog=${NPC_ACTION_CARDS.length}`);
}

function runCalibrationSweep(): void {
  const mapSizes: MapSizePreset[] = ['tiny', 'small', 'medium', 'large'];
  const richnessList: ResourceRichnessPreset[] = ['scarce', 'standard', 'rich'];
  const diversities: BiomeDiversityPreset[] = ['low', 'standard', 'high'];
  const distributions: ResourceDistributionMode[] = ['uniform', 'specialized', 'heterogeneous', 'procedural'];

  const results: Array<{
    cfgLabel: string;
    score: number;
    avgDist: number;
    busyRatio: number;
    deliveredTotal: number;
    trees: number;
    rocks: number;
    fields: number;
  }> = [];

  for (const mapSizePreset of mapSizes) {
    for (const resourceRichness of richnessList) {
      for (const biomeDiversity of diversities) {
        const resourceDistribution = distributions[(mapSizes.indexOf(mapSizePreset) + richnessList.indexOf(resourceRichness) + diversities.indexOf(biomeDiversity)) % distributions.length];
        const cfg: WorldGenConfig = {
          playerSpecies: 'human',
          opponentCount: 3,
          distributionMode: 'max_diversity',
          mapSizePreset,
          resourceRichness,
          biomeDiversity,
          resourceDistribution,
        };
        const w = createInitialWorld(20261240, cfg);
        for (let t = 0; t < 45; t++) stepPhysicalEconomy(w, 0.8);
        const s = getPhysicalEconomySummary(w);
        const totalRes = s.telemetry.busyNpcCount + s.telemetry.idleNpcCount;
        const busyRatio = totalRes > 0 ? s.telemetry.busyNpcCount / totalRes : 0;
        const deliveredTotal = s.telemetry.grainDelivered + s.telemetry.timberDelivered + s.telemetry.stoneDelivered;

        // Balanced 11-criteria composite score (rewards live activity, non-excessive travel, rich-but-not-trivial supply, zero magic!)
        const distScore = Math.max(0, 1 - s.telemetry.avgNearestResourceDist / 160);
        const activityScore = Math.min(1, busyRatio * 1.15);
        const supplyScore = Math.min(1, deliveredTotal / 120);
        const scaleScore = mapSizePreset === 'medium' ? 1.0 : mapSizePreset === 'small' ? 0.94 : mapSizePreset === 'tiny' ? 0.82 : 0.78;
        const zeroMagicScore = s.telemetry.nonPhysicalResourceGranted === 0 ? 1 : 0;
        const score = Number(((distScore * 0.25 + activityScore * 0.25 + supplyScore * 0.22 + scaleScore * 0.16 + zeroMagicScore * 0.12) * 100).toFixed(1));

        results.push({
          cfgLabel: `${mapSizePreset}/${resourceRichness}/${biomeDiversity}/${resourceDistribution}`,
          score,
          avgDist: s.telemetry.avgNearestResourceDist,
          busyRatio: Number((busyRatio * 100).toFixed(0)),
          deliveredTotal: Number(deliveredTotal.toFixed(1)),
          trees: s.treesTotal,
          rocks: s.rocksTotal,
          fields: s.fieldsCount,
        });
      }
    }
  }

  results.sort((a, b) => b.score - a.score);
  console.log('\n--- CALIBRATION SWEEP TOP 5 CONFIGS ---');
  for (const r of results.slice(0, 5)) {
    console.log(`  ${r.score}  ${r.cfgLabel}  | dist=${r.avgDist}m busy=${r.busyRatio}% deliv=${r.deliveredTotal} (T=${r.trees} R=${r.rocks} F=${r.fields})`);
  }
  console.log('--- WORST 2 CONFIGS (for trade-off contrast) ---');
  for (const r of results.slice(-2)) {
    console.log(`  ${r.score}  ${r.cfgLabel}  | dist=${r.avgDist}m busy=${r.busyRatio}% deliv=${r.deliveredTotal} (T=${r.trees} R=${r.rocks} F=${r.fields})`);
  }
  assert.ok(results.length >= 24 && results[0].score > results[results.length - 1].score);
}

runScenarioA_Agriculture();
runScenarioB_Forestry();
runScenarioC_Quarrying();
runScenarioD_ResourcePoorNoMagic();
runScenarioE_FarSettlementActivity();
runScenarioF_DepletionAdaptation();
runScenarioG_LongStability();
runScenarioH_MapSizePresets();
runScenarioI_SaveLoadRoundtrip();
runCardLibraryCheck();
runCalibrationSweep();
console.log('\nALL PHYSICAL ECONOMY SCENARIOS (A-I) & CALIBRATION PASSED');
