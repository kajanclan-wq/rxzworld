import assert from 'node:assert/strict';
import { createInitialWorld, deserializeWorld, launchExpedition, serializeWorld, stepWorld } from './world';
import { NPC_ACTION_CARDS } from './actionCards';
import {
  attemptAutonomousDrink,
  attemptAutonomousEat,
  beginRest,
  discoverNearbyWaterSources,
  ensureNpcSurvivalProfile,
  ensureSurvivalState,
  findNearestKnownWaterSource,
  getRestRecoveryRate,
  planExpeditionLogistics,
  recordDeathDiagnostic,
  refillCanteenAtSource,
  runCombatBalanceBenchmark,
  shareKnownWaterSources,
  simulateCombatMatchup,
  SPECIES_COMBAT_COMPONENTS,
  transferFoodOrWaterBetweenNpcs,
} from './survivalAndCombat';

function pass(name: string, extra = ''): void {
  console.log(`PASS  ${name}${extra ? ` — ${extra}` : ''}`);
}

function testCatalogAndRates(): void {
  assert.equal(NPC_ACTION_CARDS.length, 672, 'Catalog must include 41 survival + 64 autonomy + 69 politics/army + 34 comm cards (638+34=672)');
  const home = getRestRecoveryRate('home_sleep', 0.8);
  const camp = getRestRecoveryRate('camp_rest', 0, true);
  const field = getRestRecoveryRate('field_sleep');
  const lie = getRestRecoveryRate('lie_down');
  const sit = getRestRecoveryRate('sit');
  assert.ok(home > camp && camp > field && field > lie && lie > sit, 'Rest hierarchy must be home > camp > field > lie > sit');
  pass('Test 1 (Catalog 569 & rest hierarchy)', `home=${home.toFixed(3)}, camp=${camp.toFixed(3)}, field=${field.toFixed(3)}`);
}

function testAutonomousEatAndDrink(): void {
  const w = createInitialWorld(8101);
  const hub = w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && (s.species ?? 'human') !== 'undead')!;
  const prof = ensureNpcSurvivalProfile(w, npc);

  // Move far from hub so ONLY personal inventory works!
  npc.pos = { x: hub.pos.x + 400, z: hub.pos.z + 400 };
  npc.pack.grain = 2;
  npc.pack.water = 2;
  prof.cookedFoodPack = 1;
  npc.energy = 0.25;
  npc.hydration = 0.25;

  const eatRes = attemptAutonomousEat(w, npc, hub);
  assert.equal(eatRes.ate, true);
  assert.equal(eatRes.source, 'pack_cooked');
  assert.ok(npc.energy > 0.6);
  assert.equal(prof.cookedFoodPack, 0.5);

  const drinkRes = attemptAutonomousDrink(w, npc, hub);
  assert.equal(drinkRes.drank, true);
  assert.equal(drinkRes.source, 'pack_water');
  assert.ok(npc.hydration > 0.6);
  assert.equal(npc.pack.water, 1);

  pass('Test 2 (Autonomous eat & drink from personal pack)', `eatSrc=${eatRes.source}, drinkSrc=${drinkRes.source}, E=${npc.energy.toFixed(2)}, H=${npc.hydration.toFixed(2)}`);
}

function testWaterDiscoveryAndRefill(): void {
  const w = createInitialWorld(8102);
  const ss = ensureSurvivalState(w);
  const npcA = w.subjects.find((s) => s.alive)!;
  const npcB = w.subjects.find((s) => s.alive && s.id !== npcA.id)!;
  const wild = ss.waterSources.find((ws) => ws.id.startsWith('water-wild-'))!;

  npcA.pos = { x: wild.pos.x + 10, z: wild.pos.z };
  npcA.pack.water = 0;
  const found = discoverNearbyWaterSources(w, npcA, 95);
  assert.ok(found.some((f) => f.id === wild.id), 'NPC must discover nearby water source');
  const got = refillCanteenAtSource(w, npcA, wild);
  assert.ok(got >= 1 && npcA.pack.water === got, 'Canteen refill must draw physically from source');

  const profB = ensureNpcSurvivalProfile(w, npcB);
  assert.ok(!profB.knownWaterSourceIds.includes(wild.id), 'NPC B must NOT know source before told');
  const shared = shareKnownWaterSources(w, npcA, npcB);
  assert.ok(shared >= 1 && profB.knownWaterSourceIds.includes(wild.id));
  const nearestB = findNearestKnownWaterSource(w, npcB);
  assert.ok(nearestB !== null);
  pass('Test 3 (Local water discovery, refill & social sharing)', `refilled=${got}, shared=${shared}`);
}

function testSocialFoodWaterTransfer(): void {
  const w = createInitialWorld(8103);
  const [a, b] = w.subjects.filter((s) => s.alive);
  a.pack.grain = 3;
  a.pack.water = 3;
  a.energy = 0.9;
  a.hydration = 0.9;
  b.pack.grain = 0;
  b.pack.water = 0;
  b.energy = 0.2;
  b.hydration = 0.2;

  a.relations[b.id] = { targetId: b.id, familiarity: 0.9, trust: 0.85, reliance: 0.8, wariness: 0.05, obligation: 0.1, sharedEvents: 5, lastInteractionTick: 0 };
  const sFood = transferFoodOrWaterBetweenNpcs(w, a, b, 'food', 1);
  assert.equal(sFood.outcome, 'shared');
  assert.equal(a.pack.grain, 2);
  assert.equal(b.pack.grain, 1);

  const sWater = transferFoodOrWaterBetweenNpcs(w, a, b, 'water', 1);
  assert.equal(sWater.outcome, 'shared');
  assert.equal(a.pack.water, 2);
  assert.equal(b.pack.water, 1);

  // Refusal under low trust & giver hunger
  a.energy = 0.25;
  a.relations[b.id] = { targetId: b.id, familiarity: 0.4, trust: 0.05, reliance: 0.05, wariness: 0.9, obligation: -0.2, sharedEvents: 1, lastInteractionTick: 0 };
  b.energy = 0.6;
  const refused = transferFoodOrWaterBetweenNpcs(w, a, b, 'food', 1);
  assert.equal(refused.outcome, 'refused');
  assert.equal(a.pack.grain, 2, 'Refused transfer must NOT move or spawn food');

  pass('Test 4 (Social food/water transfer conservation)', `shared=yes, refused=yes`);
}

function testFieldRestWorksOutsideHome(): void {
  const w = createInitialWorld(8104);
  const hub = w.hubs[0];
  const npc = w.subjects.find((s) => s.alive && (s.species ?? 'human') !== 'undead')!;
  npc.pos = { x: hub.pos.x + 500, z: hub.pos.z + 500 };
  npc.targetPos = { x: hub.pos.x + 900, z: hub.pos.z + 500 };
  npc.fatigue = 0.88;
  npc.energy = 0.9;
  npc.hydration = 0.9;

  beginRest(w, npc, 'field_sleep', 'усталость в поле');
  const startFatigue = npc.fatigue;
  const startX = npc.pos.x;
  for (let i = 0; i < 80; i++) stepWorld(w, 0.25);
  assert.ok(npc.fatigue < startFatigue - 0.12, `Field sleep must recover fatigue (${startFatigue.toFixed(2)} -> ${npc.fatigue.toFixed(2)})`);
  assert.ok(Math.abs(npc.pos.x - startX) < 12, 'NPC must hold position while resting in the field');
  pass('Test 5 (Unblocked field rest)', `fatigue ${startFatigue.toFixed(2)} -> ${npc.fatigue.toFixed(2)}`);
}

function testExpeditionSurvivalAndAfterComparison(): void {
  console.log('\n=== AFTER EXPEDITIONS ===');
  for (const dist of [220, 600, 1100, 2200]) {
    const w = createInitialWorld(7001);
    const h = w.hubs[0];
    h.stores.grain = 60;
    h.stores.timber = 60;
    h.stores.stone = 40;
    h.stores.water = 60;
    const exp = launchExpedition(w, h.id, { x: h.pos.x + dist, z: h.pos.z }, `after-${dist}`, undefined, 'player', undefined, 'recon', { bypassBudget: true });
    assert.ok(exp, `Expedition ${dist}m must launch`);
    let steps = 0;
    while ((exp.status === 'traveling' || exp.status === 'building') && steps < 4000) {
      stepWorld(w, 0.25);
      steps++;
    }
    const members = exp.memberIds.map((id) => w.subjects.find((s) => s.id === id)!);
    const alive = members.filter((m) => m.alive).length;
    const ss = ensureSurvivalState(w);
    const rep = ss.expeditionReports[exp.id];
    console.log({
      dist,
      status: exp.status,
      alive,
      deaths: members.length - alive,
      camps: rep?.campsMade ?? 0,
      routeChanges: rep?.routeChanges ?? 0,
      minE: Math.min(...members.map((m) => +m.energy.toFixed(2))),
      minH: Math.min(...members.map((m) => +m.hydration.toFixed(2))),
      maxF: Math.max(...members.map((m) => +m.fatigue.toFixed(2))),
    });
    assert.equal(alive, members.length, `Prepared expedition (${dist}m) must NOT suffer mass starvation/dehydration/exhaustion deaths!`);
  }

  // Unprepared readiness detection
  const wDry = createInitialWorld(7009);
  const hDry = wDry.hubs[0];
  hDry.stores.grain = 1;
  hDry.stores.water = 1;
  const plan = planExpeditionLogistics(wDry, hDry, { x: hDry.pos.x + 2200, z: hDry.pos.z }, wDry.subjects.slice(0, 3), 'far');
  assert.equal(plan.readiness, 'unprepared', 'Under-supplied long expedition must be flagged unprepared');
  pass('Test 6 (Prepared expeditions 220..2200m survive 100%, unprepared flagged)', `dryReadiness=${plan.readiness}`);
}

function testDeathDiagnosticsAndPreventable(): void {
  const w = createInitialWorld(8105);
  const npc = w.subjects.find((s) => s.alive)!;
  npc.pack.grain = 2;
  npc.energy = 0.01;
  const rec = recordDeathDiagnostic(w, npc, 'starvation', 'Тест предотвратимой смерти', ['не поел']);
  assert.equal(rec.category, 'starvation');
  assert.equal(rec.preventable, true, 'Death with grain in pack must be flagged preventable');
  pass('Test 7 (Death diagnostics & preventable flag)', `cat=${rec.category}, preventable=${rec.preventable}`);
}

function testCombatRebalanceAllScales(): void {
  console.log('\n=== AFTER COMBAT BENCHMARK ===');
  const results = runCombatBalanceBenchmark([1, 2, 5, 10, 25, 50, 100]);
  for (const r of results) {
    if (r.teamSize === 1 || r.teamSize === 10 || r.teamSize === 50 || r.teamSize === 100) {
      console.log(`  ${r.teamSize}v${r.teamSize} ${r.spA.padEnd(6)} vs ${r.spB.padEnd(6)} -> ${Math.round(r.winRateA * 100)}% / ${Math.round(r.winRateB * 100)}% (draw ${Math.round(r.drawRate * 100)}%, ticks ${r.avgTicks})`);
    }
  }

  // Verify 1v1 duels: NO species has a crushing 100%-0% hierarchy over another!
  const duels = results.filter((r) => r.teamSize === 1);
  for (const d of duels) {
    assert.ok(d.winRateA < 0.85 && d.winRateB < 0.85, `1v1 duel ${d.spA} vs ${d.spB} too lopsided: ${d.winRateA}/${d.winRateB}`);
    assert.ok(d.avgTicks >= 3, `Duels should take real exchanges, not 1-shot (${d.spA}/${d.spB}: ${d.avgTicks}t)`);
  }

  // Equipment must make a clear difference!
  const nakedVsArmed = simulateCombatMatchup('human', 'orc', 5, 30, { weaponA: 8, armorA: 0.22, weaponB: 0, armorB: 0 });
  assert.ok(nakedVsArmed.winRateA >= 0.65, `Armed humans must beat unarmed orcs (got ${nakedVsArmed.winRateA})`);

  // Verify all 16 components exist per species
  assert.equal(Object.keys(SPECIES_COMBAT_COMPONENTS.human).length, 17); // species + 16 components
  pass('Test 8 (Combat balance 1v1..100v100 & gear impact)', `armedHumanVsOrc5v5=${Math.round(nakedVsArmed.winRateA * 100)}%`);
}

function testSaveLoadRoundtrip(): void {
  const w = createInitialWorld(8106);
  const ss = ensureSurvivalState(w);
  const npc = w.subjects.find((s) => s.alive)!;
  beginRest(w, npc, 'camp_rest', 'test save');
  recordDeathDiagnostic(w, npc, 'other', 'test log');
  const raw = serializeWorld(w);
  const restored = deserializeWorld(raw)!;
  const rSs = ensureSurvivalState(restored);
  assert.equal(rSs.waterSources.length, ss.waterSources.length);
  assert.equal(rSs.deathLog.length, ss.deathLog.length);
  assert.equal(rSs.profiles[npc.id].lastRestMode, 'camp_rest');
  pass('Test 9 (Save/load roundtrip)', `waterSources=${rSs.waterSources.length}, deathLog=${rSs.deathLog.length}`);
}

testCatalogAndRates();
testAutonomousEatAndDrink();
testWaterDiscoveryAndRefill();
testSocialFoodWaterTransfer();
testFieldRestWorksOutsideHome();
testExpeditionSurvivalAndAfterComparison();
testDeathDiagnosticsAndPreventable();
testCombatRebalanceAllScales();
testSaveLoadRoundtrip();
console.log('\nALL SURVIVAL, EXPEDITION & COMBAT REBALANCE TESTS PASSED');
