import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, serializeWorld } from './world';
import {
  attemptCreateAgriculturalField,
  BIOME_PROFILES,
  discoverNearbyDeposits,
  ECOLOGY_GRID_SIZE,
  ensureWorldEcologyState,
  extractHubResourcesFromEcology,
  findDepositsNear,
  getRegionAt,
  resolveConstructionMaterials,
  stepWorldEcology,
  summarizeBiomes,
} from './worldEcology';
import {
  createSyntheticAdvisorEventForTest,
  ensureAdvisorState,
  getOrCreateAdvisorOffer,
  runAutonomousAdvisorChoice,
  updateAdvisorSettings,
} from './advisor';
import { getOrCreateActorKnowledge } from './factionEcology';

test('World ecology builds a 20x20 full-map biome grid with finite deposits and diverse biomes', () => {
  const world = createInitialWorld(20261225);
  const eco = ensureWorldEcologyState(world);

  assert.equal(Object.keys(eco.regions).length, ECOLOGY_GRID_SIZE * ECOLOGY_GRID_SIZE);
  assert.ok(eco.deposits.length >= 20, 'Expected seeded resource deposits across the full map');
  assert.ok(eco.fields.length >= 1, 'Expected initial hub agricultural fields');

  const summary = summarizeBiomes(world);
  assert.ok(summary.length >= 4, `Expected at least 4 distinct biomes across full map, got ${summary.length}`);

  // Verify far corners map cleanly into O(1) regions
  const nw = getRegionAt(world, -7200, -7200);
  const se = getRegionAt(world, 7200, 7200);
  assert.ok(nw && BIOME_PROFILES[nw.biome]);
  assert.ok(se && BIOME_PROFILES[se.biome]);
  assert.ok(eco.spatialQueriesCount >= 2);
});

test('Extraction depletes finite stone/timber deposits and respects resourceGeographyEnabled ablation', () => {
  const world = createInitialWorld(20261226);
  const eco = ensureWorldEcologyState(world);
  const hub = world.hubs[0];
  const quarry = findDepositsNear(world, hub.pos, 650, 'stone_quarry')[0];
  assert.ok(quarry, 'Hub should have a seeded local stone quarry');

  const startStock = quarry.stock;
  world.ablation.resourceGeographyEnabled = true;
  const ex1 = extractHubResourcesFromEcology(world, hub, 0, 0, 5, 1);
  assert.ok(ex1.stone > 0);
  assert.ok(quarry.stock < startStock, 'Stone quarry stock must decrease on extraction');

  // Force quarry to near depletion and verify finite cap
  quarry.stock = 0.5;
  const ex2 = extractHubResourcesFromEcology(world, hub, 0, 0, 10, 1);
  assert.ok(ex2.stone <= 0.5, 'Extraction must never exceed remaining stock');
  assert.equal(quarry.status, 'depleted');
  assert.ok(eco.depletionEventsCount >= 1);

  // Ablation off: bypasses finite deposit constraint
  world.ablation.resourceGeographyEnabled = false;
  const exOff = extractHubResourcesFromEcology(world, hub, 0, 0, 10, 1);
  assert.equal(exOff.stone, 10);
  assert.equal(exOff.limited, false);
});

test('Renewable forest regenerates slowly during stepWorldEcology and respects perf budget', () => {
  const world = createInitialWorld(20261227);
  const eco = ensureWorldEcologyState(world);
  const forest = eco.deposits.find((d) => d.kind === 'forest' && d.regenRate > 0);
  assert.ok(forest, 'Expected at least one renewable forest deposit');

  forest.stock = Math.max(1, forest.maxStock * 0.4);
  const before = forest.stock;
  stepWorldEcology(world);
  assert.ok(forest.stock > before, 'Renewable forest should regenerate gradually');
  assert.ok(eco.lastEcologyMs < 50, `stepWorldEcology took ${eco.lastEcologyMs}ms (expected < 50ms)`);
});

test('Agricultural field creation enforces biome fertility and forest clearing constraints', () => {
  const world = createInitialWorld(20261228);
  const eco = ensureWorldEcologyState(world);
  const hub = world.hubs[0];

  const fertileCell = Object.values(eco.regions).find((r) => r.biome === 'fertile_plains' || r.biome === 'open_plains');
  if (fertileCell) {
    const pos = {
      x: (fertileCell.cx + 0.5) * (15200 / ECOLOGY_GRID_SIZE) - 7600,
      z: (fertileCell.cz + 0.5) * (15200 / ECOLOGY_GRID_SIZE) - 7600,
    };
    const res = attemptCreateAgriculturalField(world, hub, pos, 'wheat');
    assert.equal(res.ok, true);
    assert.equal(res.field?.status, 'active');
  }

  const mountainCell = Object.values(eco.regions).find((r) => r.biome === 'mountains');
  if (mountainCell) {
    const pos = {
      x: (mountainCell.cx + 0.5) * (15200 / ECOLOGY_GRID_SIZE) - 7600,
      z: (mountainCell.cz + 0.5) * (15200 / ECOLOGY_GRID_SIZE) - 7600,
    };
    const res = attemptCreateAgriculturalField(world, hub, pos, 'barley');
    assert.equal(res.ok, false);
  }
});

test('Alternative construction materials substitute deficits strictly with labor overhead', () => {
  const world = createInitialWorld(20261229);
  const eco = ensureWorldEcologyState(world);
  const hub = world.hubs[0];
  hub.stores.timber = 0;
  hub.stores.stone = 0;
  eco.altMaterialsByHub[hub.id] = {
    wood: 0,
    stone: 0,
    clay: 8,
    straw: 6,
    bone: 4,
    metal: 2,
    debris: 4,
  };

  const okRes = resolveConstructionMaterials(world, hub, 4, 3);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.substituted, true);
  assert.ok(okRes.laborMult > 1, 'Substitution must carry real labor overhead');
  assert.ok(eco.substitutionsCount >= 1);

  // Strict conservation: impossible request fails without going negative
  const failRes = resolveConstructionMaterials(world, hub, 999, 999);
  assert.equal(failRes.ok, false);
  assert.ok(hub.stores.timber >= 0 && hub.stores.stone >= 0);
});

test('Local resource discovery writes deposit entries into faction knowledge without global leaks', () => {
  const world = createInitialWorld(20261230);
  const eco = ensureWorldEcologyState(world);
  const hub = world.hubs[0];
  const factionId = hub.factionId ?? 'faction-player';

  const discovered = discoverNearbyDeposits(world, 'scout-1', factionId, hub.pos, 700);
  assert.ok(discovered >= 0);

  const store = getOrCreateActorKnowledge(world, factionId);
  const depEntries = Object.values(store.entries).filter((e) => e.objectKind === 'deposit');
  assert.ok(depEntries.length >= 1, 'Expected at least one deposit knowledge record');

  // Distant deposit should not be magically discovered by local scan
  const farDep = eco.deposits.find((d) => Math.hypot(d.pos.x - hub.pos.x, d.pos.z - hub.pos.z) > 2500);
  if (farDep) {
    assert.ok(!store.entries[farDep.id], 'Distant deposit must remain hidden from local discovery');
  }
});

test('Inter-biome scarcity triggers real conserved trade_caravan flows', () => {
  const world = createInitialWorld(20261231);
  const eco = ensureWorldEcologyState(world);
  assert.ok(world.hubs.length >= 2);

  const needy = world.hubs[0];
  const rich = world.hubs[1];
  needy.stores.timber = 1;
  rich.stores.timber = 30;

  const beforeTotal = needy.stores.timber + rich.stores.timber;
  stepWorldEcology(world);
  assert.ok(eco.tradeCaravansTriggered >= 1, 'Scarcity should trigger an inter-biome trade caravan flow');
  const inTransit = (world.physicalEconomy?.transfers ?? [])
    .filter((t) => t.status === 'in_transit' && t.hubId === needy.id && t.material === 'timber')
    .reduce((sum, t) => sum + t.amount, 0);
  assert.ok(inTransit > 0, 'Timber must enter physical transit instead of teleporting instantaneously');
  assert.equal(needy.stores.timber, 1, 'Needy hub must NOT receive timber before physical delivery');
  assert.equal(needy.stores.timber + rich.stores.timber + inTransit, beforeTotal, 'Trade must strictly conserve resources');
});

test('RZX AUTO advisor mode selects via ruler RZX resonance, handles 0 available cards, and persists across save/load', () => {
  const world = createInitialWorld(20261301);
  const advisor = ensureAdvisorState(world);
  assert.equal(advisor.settings.selectionMode, 'manual');

  updateAdvisorSettings(world, { selectionMode: 'rzx_auto' });
  assert.equal(advisor.settings.selectionMode, 'rzx_auto');

  // Push a synthetic event and run autonomous RZX choice for translogical ruler
  const evA = createSyntheticAdvisorEventForTest(world, 'economic', 'Нехватка зерна на востоке', [world.hubs[0].id]);
  advisor.queue.push(evA);
  world.governance.playerRzx.mode = 'translogical';
  world.governance.playerRzx.prefrontal.focus = 0.15;
  world.governance.playerRzx.tokens['μεταδιαλεκτικος-συναισθητικος-συντονισμος'].activation = 0.95;

  const autoRes = runAutonomousAdvisorChoice(world, evA.id);
  assert.equal(autoRes.ok, true);
  assert.ok(autoRes.decreeId, 'RZX AUTO must execute through issueDecree executor');
  assert.equal(advisor.lastAutoDecision?.cardId, autoRes.cardId);

  // Zero-available-cards safety handling
  const evEmpty = createSyntheticAdvisorEventForTest(world, 'political', 'Пустое событие', []);
  advisor.queue.push(evEmpty);
  const offerEmpty = getOrCreateAdvisorOffer(world, evEmpty.id, true)!;
  offerEmpty.cards = [];
  const emptyRes = runAutonomousAdvisorChoice(world, evEmpty.id);
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.unavailable, true);
  assert.equal(evEmpty.status, 'unavailable');

  // Save/load roundtrip preserves selectionMode & worldEcology
  const raw = serializeWorld(world);
  const loaded = deserializeWorld(raw);
  assert.ok(loaded);
  assert.equal(loaded.advisor?.settings.selectionMode, 'rzx_auto');
  assert.equal(Object.keys(loaded.worldEcology?.regions ?? {}).length, ECOLOGY_GRID_SIZE * ECOLOGY_GRID_SIZE);
});
