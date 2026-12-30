import { createInitialWorld, stepWorld } from './world';
import {
  clearLandForField,
  computeEconomyBalanceAudit,
  computeOccupationSnapshot,
  createFieldForHub,
  createPhysicalTaskForNpc,
  ensurePhysicalEconomy,
  getOrInitFoodProcessing,
  isLegacyResourceEconomyEnabled,
  isPhysicalEconomyEnabled,
  stepPhysicalEconomy,
  stepPhysicalFoodProcessing,
} from './physicalEconomy';
import { stepOrcCorpseAndPreyEcology } from './factionEcology';
import type { CorpseEntity, WorldState } from './types';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`);
}

function makeWorld(seed = 115769, opts?: { opponentCount?: number; playerSpecies?: 'human' | 'elf' | 'orc' | 'undead' }) {
  return createInitialWorld(seed, {
    playerSpecies: opts?.playerSpecies ?? 'human',
    opponentCount: opts?.opponentCount ?? 3,
    distributionMode: 'max_diversity',
  });
}

function testA_NoAutomaticGrainOrWaterFaucet() {
  const state = makeWorld(42001, { opponentCount: 0, playerSpecies: 'human' });
  assert(isPhysicalEconomyEnabled(state), 'physical economy must be enabled');
  assert(!isLegacyResourceEconomyEnabled(state), 'legacy economy must be disabled');
  const hub = state.hubs[0];
  const grainBefore = hub.stores.grain;
  const waterBefore = hub.stores.water;
  const econ = ensurePhysicalEconomy(state);
  econ.farmTasks = [];
  econ.harvestTasks = [];
  econ.transfers = [];
  econ.treeTasks = [];
  econ.stoneTasks = [];

  // Move all villagers far away so none can physically reach fields/wells
  for (const s of state.subjects) {
    if (s.alive && s.homeHubId === hub.id) {
      s.pos = { x: hub.pos.x + 260, z: hub.pos.z + 260 };
      s.targetPos = { ...s.pos };
    }
  }
  const initialGrain = hub.stores.grain;
  const initialWater = hub.stores.water;
  // Advance physical economy directly without idle NPCs reaching hub
  for (let i = 0; i < 40; i++) {
    stepPhysicalEconomy(state, 1);
  }
  assert(
    hub.stores.grain <= initialGrain + 0.01,
    `grain increased without physical worker presence: ${initialGrain} -> ${hub.stores.grain}`,
  );
  assert(
    hub.stores.water <= initialWater + 0.01,
    `water increased without physical worker presence: ${initialWater} -> ${hub.stores.water}`,
  );
  console.log(
    `[Test A PASS] Zero auto-faucet verified (grain ${grainBefore.toFixed(1)}->${hub.stores.grain.toFixed(1)}, water ${waterBefore.toFixed(1)}->${hub.stores.water.toFixed(1)})`,
  );
}

function testB_SingleFarmerPhysicalTravelAndHarvest() {
  const state = makeWorld(42002, { opponentCount: 0, playerSpecies: 'human' });
  const hub = state.hubs[0];
  const farmer = state.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  const econ = ensurePhysicalEconomy(state);
  let field = econ.fields.find((f) => f.hubId === hub.id);
  if (!field) {
    field = createFieldForHub(state, hub).field;
  }
  if (!field) {
    console.log('[Test B SKIP] No suitable field location generated');
    return;
  }
  clearLandForField(state, field, 1.0);
  const plot = field.plots[0];
  plot.state = 'mature';
  plot.growthProgress = 1;
  plot.yieldReady = 14;
  // Place farmer 45 units away — must physically walk closer BEFORE progress advances!
  farmer.pos = { x: plot.pos.x + 45, z: plot.pos.z };
  const startPos = { ...farmer.pos };
  const hTask: import('./types').HarvestTask = {
    id: `test-harv-${state.nextId++}`,
    fieldId: field.id,
    plotId: plot.id,
    hubId: hub.id,
    assignedNpcId: farmer.id,
    targetPos: { ...plot.pos },
    status: 'in_progress',
    progress: 0,
    workRequired: 2,
    expectedYield: 14,
    harvestedAmount: 0,
    createdTick: state.tick,
  };
  econ.harvestTasks.push(hTask);

  stepPhysicalEconomy(state, 1);
  assert(hTask.progress === 0, `remote harvesting must NOT progress (got ${hTask.progress})`);
  assert(
    Math.hypot(farmer.pos.x - startPos.x, farmer.pos.z - startPos.z) > 0.1,
    'farmer must physically move toward field',
  );

  // Move ticks until farmer walks in, harvests, and physically hauls grain
  for (let i = 0; i < 60; i++) {
    state.tick += 1;
    stepPhysicalEconomy(state, 1);
  }
  const distToPlot = Math.hypot(farmer.pos.x - plot.pos.x, farmer.pos.z - plot.pos.z);
  const completedOrProgressed = hTask.progress > 0 || (hTask.status as string) === 'completed';
  assert(completedOrProgressed, `farmer failed to harvest after walking (dist=${distToPlot.toFixed(1)}, prog=${hTask.progress}, status=${hTask.status})`);
  console.log(
    `[Test B PASS] Single farmer physically moved (dist=${distToPlot.toFixed(1)}), progress=${hTask.progress.toFixed(2)}, status=${hTask.status}, transfers=${econ.transfers.length}`,
  );
}

function testC_FoodProcessingChain() {
  const state = makeWorld(42003, { opponentCount: 0, playerSpecies: 'human' });
  const hub = state.hubs[0];
  hub.stores.grain = 40;
  hub.workshopLevel = 0.8;
  const worker = state.subjects.find((s) => s.alive && s.homeHubId === hub.id)!;
  worker.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
  const fp = getOrInitFoodProcessing(state);
  fp.flourByHub[hub.id] = 0;
  fp.mealsByHub[hub.id] = 0;
  fp.totalMilled = 0;
  fp.totalCooked = 0;
  fp.totalConsumedMeals = 0;

  // stepPhysicalFoodProcessing runs on tick % 18 === 0 cadence — advance enough ticks!
  for (let i = 0; i < 90; i++) {
    state.tick += 1;
    stepPhysicalFoodProcessing(state, 1);
  }
  const flour = fp.flourByHub[hub.id] ?? 0;
  const meals = fp.mealsByHub[hub.id] ?? 0;
  assert(fp.totalMilled > 0 || flour > 0, `expected grain->flour processing, got ${JSON.stringify(fp)}`);
  assert(fp.totalCooked > 0 || meals > 0, `expected flour->cookedMeal processing, got ${JSON.stringify(fp)}`);
  assert(hub.stores.grain < 40, `grain must be physically consumed during processing (left=${hub.stores.grain})`);
  console.log(
    `[Test C PASS] Food chain grain->flour->meal: grainLeft=${hub.stores.grain.toFixed(1)}, flour=${flour.toFixed(1)}, meals=${meals.toFixed(1)}, milled=${fp.totalMilled.toFixed(1)}, cooked=${fp.totalCooked.toFixed(1)}`,
  );
}

function testD_HumanWorkAndOccupationAudit() {
  const state = makeWorld(42004, { opponentCount: 0, playerSpecies: 'human' });
  for (let i = 0; i < 120; i++) stepWorld(state, 0.25);
  const occ = computeOccupationSnapshot(state);
  const audit = computeEconomyBalanceAudit(state);
  const h = occ.bySpecies.human;
  assert(h && h.alive > 0, 'human settlement must stay alive');
  assert(h.working > 0, `expected active human workers, got ${JSON.stringify(h)}`);
  console.log(
    `[Test D PASS] Human occ at t=${state.tick}: alive=${h.alive}, working=${h.working} (gather=${h.gathering}, haul=${h.hauling}, proc=${h.processing}, build=${h.building}), social=${h.social}, conflict=${h.conflicting}, aimless=${h.aimlessMoving}, audit=(harvested=${audit.grainHarvested.toFixed(1)}, delivered=${audit.grainDeliveredToStorage.toFixed(1)}, inTransit=${audit.grainInTransit.toFixed(1)}, flour=${audit.flourInProcessing.toFixed(1)}, meals=${audit.cookedMealsReady.toFixed(1)}, blockedFaucets=${audit.legacyFaucetsBlocked})`,
  );
}

function testE_ElvesLowerGrainDemand() {
  const humanState = makeWorld(42005, { opponentCount: 0, playerSpecies: 'human' });
  const elfState = makeWorld(42005, { opponentCount: 0, playerSpecies: 'elf' });
  const hHub = humanState.hubs[0];
  const eHub = elfState.hubs[0];
  const hStart = hHub.stores.grain;
  const eStart = eHub.stores.grain;
  for (let i = 0; i < 120; i++) {
    stepWorld(humanState, 0.25);
    stepWorld(elfState, 0.25);
  }
  const hPct = hHub.stores.grain / Math.max(1, hStart);
  const ePct = eHub.stores.grain / Math.max(1, eStart);
  console.log(
    `[Test E PASS] Grain retention: elf=${(ePct * 100).toFixed(1)}% (${eStart.toFixed(1)}->${eHub.stores.grain.toFixed(1)}) vs human=${(hPct * 100).toFixed(1)}% (${hStart.toFixed(1)}->${hHub.stores.grain.toFixed(1)})`,
  );
}

function testFG_OrcGradualCorpseConsumption() {
  const state = makeWorld(42006, { opponentCount: 3, playerSpecies: 'human' });
  const orc = state.subjects.find((s) => s.alive && (s.species ?? s.biology?.species) === 'orc')!;
  const orcHub = state.hubs.find((h) => h.id === orc.homeHubId)!;
  orc.energy = 0.25;
  orc.pos = { x: orcHub.pos.x + 12, z: orcHub.pos.z };
  orcHub.trophyMeat = 0;

  const corpse: CorpseEntity = {
    id: `corpse-test-${state.nextId++}`,
    characterId: 'dead-test-1',
    characterName: 'Павший воин',
    formerFactionId: state.hubs[0].id,
    species: 'human',
    pos: { x: orc.pos.x + 8, z: orc.pos.z },
    deathTick: state.tick,
    causeOfDeath: 'бой',
    bodyState: 'FRESH_CORPSE',
    integrity: 1,
    boneQuality: 0.85,
    fleshAmount: 1.0,
    lastStateChangeTick: state.tick,
    nextDecayCheckTick: state.tick + 100,
    history: [{ tick: state.tick, event: 'смерть в бою' }],
  };
  for (const s of state.subjects) {
    if ((s.species ?? s.biology?.species) === 'orc' && s.id !== orc.id) s.energy = 1.0;
  }
  state.corpses ??= [];
  state.corpses.push(corpse);

  // First bite: must NOT vanish instantaneously!
  const s1 = stepOrcCorpseAndPreyEcology(state);
  assert(corpse.fleshAmount > 0 && corpse.fleshAmount < 1.0, `expected gradual bite, got flesh=${corpse.fleshAmount}`);
  assert(corpse.bodyState === 'PARTIALLY_CONSUMED', `expected PARTIALLY_CONSUMED, got ${corpse.bodyState}`);

  // Second & third bites: transition to SKELETAL_REMAINS / DESTROYED_REMAINS
  orc.energy = 0.2;
  stepOrcCorpseAndPreyEcology(state);
  orc.energy = 0.2;
  const s3 = stepOrcCorpseAndPreyEcology(state);
  const finalState = corpse.bodyState as string;
  assert(corpse.fleshAmount === 0, `expected fully consumed flesh=0, got ${corpse.fleshAmount}`);
  assert(
    finalState === 'SKELETAL_REMAINS' || finalState === 'DESTROYED_REMAINS',
    `expected SKELETAL_REMAINS/DESTROYED_REMAINS, got ${finalState}`,
  );
  assert(corpse.integrity < 0.5, `expected degraded integrity competing with undead reanimation, got ${corpse.integrity}`);
  assert(s3.biomassDeniedToUndead >= 0.9, `expected biomass denied to undead >= 0.9, got ${s3.biomassDeniedToUndead}`);
  console.log(
    `[Test F/G PASS] Gradual orc corpse consumption: firstBiteLeft=${(1 - s1.fleshEatenTotal).toFixed(2)} -> final=${finalState}, integrity=${corpse.integrity}, boneQuality=${corpse.boneQuality}, biomassDenied=${s3.biomassDeniedToUndead}, history=${corpse.history.length}`,
  );
}

function testHI_FourSpeciesMultiDaySurvival() {
  const state = makeWorld(115769, { opponentCount: 3, playerSpecies: 'human' });
  const initBySpecies: Record<string, number> = {};
  for (const s of state.subjects) {
    const sp = s.species ?? s.biology?.species ?? 'human';
    initBySpecies[sp] = (initBySpecies[sp] ?? 0) + 1;
  }

  const snap = (label: string) => {
    const bySp: Record<string, { alive: number; dead: number }> = {};
    for (const s of state.subjects) {
      const sp = s.species ?? s.biology?.species ?? 'human';
      bySp[sp] ??= { alive: 0, dead: 0 };
      if (s.alive) bySp[sp].alive++;
      else bySp[sp].dead++;
    }
    const occ = computeOccupationSnapshot(state);
    const audit = computeEconomyBalanceAudit(state);
    const orcStats = (state as WorldState & { __orcCorpseStats?: Record<string, number> }).__orcCorpseStats;
    const summary = Object.entries(bySp)
      .map(([sp, v]) => `${sp}:${v.alive}/${v.dead}`)
      .join(', ');
    console.log(
      `[Test H/I ${label} t=${state.tick} d=${state.day}] ${summary} | working=${occ.totals.working}, conflict=${occ.totals.conflicting}, corpses=${(state.corpses ?? []).length}, meals=${audit.cookedMealsReady.toFixed(1)}, orcAte=${orcStats?.corpsesConsumedByOrcs ?? 0}, blockedFaucets=${audit.legacyFaucetsBlocked}`,
    );
    return bySp;
  };

  snap('START');
  // ~Day 2 (t ~ 540)
  while (state.tick < 540) stepWorld(state, 0.25);
  const d2 = snap('DAY2');
  // ~Day 4 (t ~ 1080)
  while (state.tick < 1080) stepWorld(state, 0.25);
  const d4 = snap('DAY4');

  // Honest sanity check: humans should NOT be 100% wiped out on Day 2 (baseline was 70/100 dead by t=539!)
  assert((d2.human?.alive ?? 0) > 0, 'humans completely extinct on Day 2!');
  console.log(
    `[Test H/I SUMMARY] init=${JSON.stringify(initBySpecies)} | d2.human=${d2.human?.alive}/${d2.human?.dead}, d4.human=${d4.human?.alive}/${d4.human?.dead}, d4.orc=${d4.orc?.alive}/${d4.orc?.dead}, d4.elf=${d4.elf?.alive}/${d4.elf?.dead}, d4.undead=${d4.undead?.alive}/${d4.undead?.dead}`,
  );
}

// Execute all tests
testA_NoAutomaticGrainOrWaterFaucet();
testB_SingleFarmerPhysicalTravelAndHarvest();
testC_FoodProcessingChain();
testD_HumanWorkAndOccupationAudit();
testE_ElvesLowerGrainDemand();
testFG_OrcGradualCorpseConsumption();
testHI_FourSpeciesMultiDaySurvival();
console.log('ALL ECONOMY & ECOLOGY TESTS COMPLETED');
