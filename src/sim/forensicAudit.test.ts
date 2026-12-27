import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld } from './world';
import { buildObservatorySnapshot } from './observatory';
import {
  buildForensicDossierReport,
  FORENSIC_JSON_FILENAMES,
  FORENSIC_SCHEMA_VERSION,
} from './forensicAudit';

function pass(name: string, detail?: string): void {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

function test1_ZeroInterferenceDeterminism(): void {
  const clean = createInitialWorld(9101);
  const audited = createInitialWorld(9101);

  for (let i = 0; i < 16; i++) {
    stepWorld(clean, 0.25);
    stepWorld(audited, 0.25);
    const snap = buildObservatorySnapshot(audited, { profile: 'STANDARD' });
    buildForensicDossierReport(audited, snap);
  }

  assert.equal(audited.tick, clean.tick);
  assert.equal(audited.subjects.length, clean.subjects.length);
  for (let i = 0; i < clean.subjects.length; i++) {
    assert.equal(audited.subjects[i].pos.x, clean.subjects[i].pos.x);
    assert.equal(audited.subjects[i].pos.z, clean.subjects[i].pos.z);
    assert.equal(audited.subjects[i].energy, clean.subjects[i].energy);
    assert.equal(audited.subjects[i].rzx.sharedIntent.actionKind, clean.subjects[i].rzx.sharedIntent.actionKind);
  }
  pass('Test 1 (Forensic Dossier zero-interference determinism)', `subjects=${clean.subjects.length}`);
}

function test2_DossierAndAll16MachineReadableJsons(): void {
  const w = createInitialWorld(9102);
  for (let i = 0; i < 10; i++) stepWorld(w, 0.25);
  const snap = buildObservatorySnapshot(w, { profile: 'DEEP' });
  const bundle = buildForensicDossierReport(w, snap);

  assert.equal(bundle.schemaVersion, FORENSIC_SCHEMA_VERSION);
  assert.ok(bundle.dossierMarkdown.includes('# RZX_AI_FORENSIC_DOSSIER'));
  assert.ok(bundle.dossierMarkdown.includes('formFractionalArmy'));
  assert.ok(bundle.dossierMarkdown.includes('cardRefId'));
  assert.ok(bundle.dossierMarkdown.includes('void deferredFullCandidates'));
  assert.ok(bundle.dossierMarkdown.includes('DialecticField'));
  assert.ok(bundle.dossierMarkdown.includes('operatorAffinity'));
  assert.ok(bundle.dossierMarkdown.includes('hungerDrive * 0.72'));
  assert.ok(bundle.dossierMarkdown.includes('18 cards'));
  assert.ok(bundle.dossierMarkdown.includes('.git'));

  assert.equal(Object.keys(bundle.files).length, 16);
  for (const fname of FORENSIC_JSON_FILENAMES) {
    const obj = bundle.files[fname];
    assert.ok(obj, `Missing forensic JSON file: ${fname}`);
    const roundtrip = JSON.parse(JSON.stringify(obj)) as Record<string, unknown>;
    assert.equal(roundtrip.schemaVersion, FORENSIC_SCHEMA_VERSION);
    assert.equal(roundtrip.readOnlyGuarantee, true);
    assert.equal(roundtrip.simulationModified, false);
  }

  const rzx = bundle.files['rzx_schema.json'] as { tokenCount: number; modeCount: number; operatorCount: number };
  assert.equal(rzx.tokenCount, 8);
  assert.equal(rzx.modeCount, 7);
  assert.equal(rzx.operatorCount, 10);

  const cardSys = bundle.files['card_system.json'] as { catalog: { totalCards: number } };
  assert.equal(cardSys.catalog.totalCards, 672);

  const actionSys = bundle.files['action_system.json'] as { actionCount: number };
  assert.equal(actionSys.actionCount, 20);

  const hist = bundle.files['historical_changes.json'] as { gitRepositoryAvailable: boolean };
  assert.equal(hist.gitRepositoryAvailable, false);

  pass(
    'Test 2 (RZX_AI_FORENSIC_DOSSIER & all 16 JSON files valid)',
    `mdBytes=${bundle.dossierMarkdown.length}, jsonFiles=16, cards=672, tokens=8, modes=7, ops=10, actions=20`,
  );
}

test1_ZeroInterferenceDeterminism();
test2_DossierAndAll16MachineReadableJsons();
console.log('ALL RZX FORENSIC AUDIT TESTS PASSED.');
