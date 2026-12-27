import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld } from './world';
import {
  buildObservatorySnapshot,
  compareSnapshots,
  createObservatoryRun,
  exportObservatoryReport,
  type ReportFormat,
} from './observatory';

function pass(name: string, detail?: string): void {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function test1_ZeroInterferenceDeterminism(): void {
  const cleanWorld = createInitialWorld(8801);
  const observedWorld = createInitialWorld(8801);

  for (let i = 0; i < 20; i++) {
    stepWorld(cleanWorld, 0.25);
    stepWorld(observedWorld, 0.25);
    // Repeatedly audit & export on observedWorld — must have ZERO side effects!
    const snap = buildObservatorySnapshot(observedWorld, { profile: 'DEEP' }, 'run-det');
    exportObservatoryReport(snap, 'full');
  }

  assert.equal(observedWorld.tick, cleanWorld.tick, 'Tick must match');
  assert.equal(observedWorld.subjects.length, cleanWorld.subjects.length, 'Population must match');
  for (let i = 0; i < cleanWorld.subjects.length; i++) {
    const a = cleanWorld.subjects[i];
    const b = observedWorld.subjects[i];
    assert.equal(a.id, b.id);
    assert.equal(a.alive, b.alive);
    assert.equal(a.pos.x, b.pos.x, `Subject ${a.id} X position diverged after Observatory audit!`);
    assert.equal(a.pos.z, b.pos.z, `Subject ${a.id} Z position diverged after Observatory audit!`);
    assert.equal(a.energy, b.energy, `Subject ${a.id} energy diverged after Observatory audit!`);
    assert.equal(a.hydration, b.hydration, `Subject ${a.id} hydration diverged after Observatory audit!`);
    assert.equal(a.rzx.sharedIntent.actionKind, b.rzx.sharedIntent.actionKind, `Subject ${a.id} action diverged!`);
  }
  pass('Test 1 (Strict zero-interference & bit-exact determinism)', `subjects=${cleanWorld.subjects.length}`);
}

function test2_FullCardAndSystemDiscovery(): void {
  const w = createInitialWorld(8802);
  const snap = buildObservatorySnapshot(w, { profile: 'STANDARD' });

  assert.equal(snap.cards.length, 672, 'Must discover ALL 672 cards including never-used');
  assert.equal(snap.coverage.cardsDiscoveredPct, 100, 'Card catalog discovery must be 100%');
  assert.ok(snap.systems.length >= 14, 'Must audit all core + ERA + TTS systems');
  assert.ok(snap.mechanics.length >= 9, 'Must audit RZX & domain internal mechanics');
  assert.ok(snap.neverUsedCards.length > 0, 'Fresh tick-0 world must report never-used cards explicitly');
  assert.equal(snap.anomalies.some((a) => a.id === 'anom-dup-rumors'), true, 'Known rumor duplication anomaly must be flagged');
  pass('Test 2 (Full 672-card & system discovery)', `systems=${snap.systems.length}, neverUsed=${snap.neverUsedCards.length}`);
}

function test3_DiversityComparisonAnd8ReportFormats(): void {
  const w = createInitialWorld(8803);
  const run = createObservatoryRun(w, 'STANDARD', 'Test Run');
  const s1 = run.snapshots[0];
  for (let i = 0; i < 12; i++) stepWorld(w, 0.25);
  const s2 = buildObservatorySnapshot(w, { profile: 'STANDARD' }, run.runId);
  const diff = compareSnapshots(s1, s2);
  assert.equal(diff.tickDelta, w.tick - s1.tick);
  assert.ok(diff.tickDelta > 0, 'Simulation tick must advance');
  assert.ok(s2.diversity.shannonEntropy >= 0);
  assert.ok(s2.diversity.herfindahlIndex >= 0 && s2.diversity.herfindahlIndex <= 1);

  const formats: ReportFormat[] = ['quick', 'full', 'cards', 'systems', 'timeline', 'population', 'calibration', 'json'];
  for (const fmt of formats) {
    const out = exportObservatoryReport(s2, fmt);
    assert.ok(out.content.length > 100, `Export format ${fmt} must be non-empty`);
    if (fmt === 'json') {
      const parsed = JSON.parse(out.content);
      assert.equal(parsed.cards.length, 672);
    }
  }
  pass('Test 3 (Diversity indices, run comparison & all 8 export formats)', `entropy=${s2.diversity.shannonEntropy}, hhi=${s2.diversity.herfindahlIndex}`);
}

function test4_RzxActivationProfilesAndMasterExport(): void {
  const w = createInitialWorld(8804);
  for (let i = 0; i < 16; i++) stepWorld(w, 0.25);

  const run = createObservatoryRun(w, 'DEEP', 'Master Audit Test');
  const snap = buildObservatorySnapshot(w, { profile: 'DEEP' }, run.runId);

  // (a) Every single one of the 672 cards must expose a complete read-only RZX activation profile
  assert.equal(snap.cards.length, 672);
  const categoriesSeen = new Set<string>();
  let neverUsedChecked = 0;
  let separatedStateVsThresholdChecked = 0;
  let operatorAffinityHonestCount = 0;

  for (const card of snap.cards) {
    const p = card.rzxActivationProfile;
    assert.ok(p, `Card ${card.id} is missing rzxActivationProfile`);
    assert.ok(p.formula.includes('0.46') && p.formula.includes('0.36') && p.formula.includes('0.18'), `Card ${card.id} formula must expose real weights`);
    assert.ok(p.mandatoryConditions.length > 0, `Card ${card.id} must have mandatoryConditions`);
    assert.ok(p.rzxConditions.length > 0, `Card ${card.id} must have rzxConditions`);
    assert.ok(p.thresholdConditions.length > 0, `Card ${card.id} must have thresholdConditions`);
    assert.ok(p.selectionConditions.length > 0, `Card ${card.id} must have selectionConditions`);
    assert.ok(p.parameters.length > 0, `Card ${card.id} must list its parameters`);
    assert.ok(p.scoreBreakdown.length >= 3, `Card ${card.id} must decompose finalWeight into components`);

    // Check honest labeling: operatorAffinity must NOT pretend to be directly in finalWeight formula
    const opParam = p.parameters.find((param) => param.id.includes('operatorAffinity') || param.name.includes('operatorAffinity'));
    if (opParam) {
      assert.equal(opParam.inDirectFormula, false, `Card ${card.id} operatorAffinity must be flagged as not used directly in scoring formula`);
      operatorAffinityHonestCount += 1;
    }

    // Check strict separation between card thresholds and NPC state
    for (const tc of p.thresholdConditions) {
      assert.ok(tc.threshold !== undefined && tc.actualValue !== undefined, `Card ${card.id} threshold condition must expose both threshold and live actualValue`);
      separatedStateVsThresholdChecked += 1;
    }

    categoriesSeen.add(card.category);
    if (card.selected === 0) {
      assert.ok(p.nonActivation.neverAvailableReason || p.nonActivation.note, `Never-used card ${card.id} must report nonActivation diagnostics`);
      neverUsedChecked += 1;
    }
  }
  assert.ok(categoriesSeen.size >= 4, 'Must cover multiple card categories (universal/economic/social/military/faction)');
  assert.ok(neverUsedChecked > 0, 'Must verify at least one never-used card profile');
  assert.ok(separatedStateVsThresholdChecked > 0);
  assert.ok(operatorAffinityHonestCount > 0, 'At least some cards must honestly flag operatorAffinity as unused in current direct formula');

  // (b) Master export & full export must be physically unified, untruncated, and match individual exports
  const masterOut = exportObservatoryReport(snap, 'master', w, run);
  const fullOut = exportObservatoryReport(snap, 'full', w, run);
  const cardsOut = exportObservatoryReport(snap, 'cards', w, run);
  const systemsOut = exportObservatoryReport(snap, 'systems', w, run);
  const popOut = exportObservatoryReport(snap, 'population', w, run);
  const timelineOut = exportObservatoryReport(snap, 'timeline', w, run);
  const calOut = exportObservatoryReport(snap, 'calibration', w, run);

  assert.equal(masterOut.content, fullOut.content, 'master and full formats must produce the exact same complete dump');
  assert.ok(masterOut.chunks && masterOut.chunks.length >= 1, 'Master export must provide chunked output for safe download');
  assert.equal(masterOut.chunks.join(''), masterOut.content, 'Joined chunks must equal full content bit-for-bit');
  assert.ok(masterOut.content.includes('EXPORT COMPLETENESS MANIFEST'), 'Master export must include EXPORT COMPLETENESS MANIFEST');
  assert.ok(masterOut.manifest && masterOut.manifest.length >= 15, 'Manifest must cover all detailed audit categories');

  // Zero silent truncation check: ALL 672 card IDs, ALL NPC IDs, ALL causalLog entries, ALL cardAuditLog entries
  for (const card of snap.cards) {
    assert.ok(masterOut.content.includes(card.id), `Master export is missing card ${card.id}`);
    assert.ok(cardsOut.content.includes(card.id), `Cards export is missing card ${card.id}`);
  }
  for (const subj of w.subjects) {
    assert.ok(masterOut.content.includes(subj.id), `Master export is missing NPC ${subj.id}`);
    assert.ok(popOut.content.includes(subj.id), `Population export is missing NPC ${subj.id}`);
  }
  for (const ev of w.causalLog) {
    assert.ok(masterOut.content.includes(ev.objectiveSummary), `Master export is missing causalLog event ${ev.id}`);
    assert.ok(timelineOut.content.includes(ev.objectiveSummary), `Timeline export is missing causalLog event ${ev.id}`);
  }
  for (const rec of w.cardAuditLog ?? []) {
    assert.ok(masterOut.content.includes(rec.cardId), `Master export is missing cardAuditLog cardId ${rec.cardId}`);
  }
  for (const sys of snap.systems) {
    assert.ok(masterOut.content.includes(sys.name), `Master export is missing system ${sys.name}`);
    assert.ok(systemsOut.content.includes(sys.name), `Systems export is missing system ${sys.name}`);
  }
  assert.ok(masterOut.content.includes('CALIBRATION') && calOut.content.includes('CALIBRATION'));

  // Every manifest row with status COMPLETE must have truncatedCount === 0 and skippedCount === 0
  for (const row of masterOut.manifest) {
    if (row.status === 'COMPLETE') {
      assert.equal(row.truncatedCount, 0, `COMPLETE category ${row.category} must have 0 truncated items`);
      assert.equal(row.skippedCount, 0, `COMPLETE category ${row.category} must have 0 skipped items`);
    }
  }

  pass(
    'Test 4 (RZX Activation Profiles on all 672 cards & unified untruncated Master Export)',
    `categories=${categoriesSeen.size}, neverUsed=${neverUsedChecked}, opAffinityHonest=${operatorAffinityHonestCount}, chunks=${masterOut.chunks.length}, bytes=${masterOut.content.length}`,
  );
}

test1_ZeroInterferenceDeterminism();
test2_FullCardAndSystemDiscovery();
test3_DiversityComparisonAnd8ReportFormats();
test4_RzxActivationProfilesAndMasterExport();
console.log('ALL RZX SIMULATION OBSERVATORY TESTS PASSED.');
