import React, { useMemo, useState } from 'react';
import { Activity, Camera, Copy, Download, RefreshCw, X } from 'lucide-react';
import type { SpeciesId, WorldState } from '../sim/types';
import { buildCivilizationReconstructionSnapshot } from '../sim/civilizationReconstruction';
import {
  buildObservatorySnapshot,
  compareSnapshots,
  createObservatoryRun,
  exportObservatoryReport,
  type ObservatoryRun,
  type ReportFormat,
  type TelemetryProfile,
} from '../sim/observatory';
import {
  buildAuditCategoryBlocks,
  buildCompletenessManifest,
  buildReportChunks,
} from '../sim/observatoryExport';
import {
  buildForensicDossierReport,
  FORENSIC_JSON_FILENAMES,
  type ForensicJsonFilename,
} from '../sim/forensicAudit';
import { createInitialRzxState, hashString } from '../sim/rzx';
import { seedActionRepertoire } from '../sim/actionCards';
import { ensureEraState } from '../sim/eraIntegration';
import { mineEmergentLifeStories } from '../sim/emergentStories';
import {
  computeEconomyBalanceAudit,
  computeOccupationSnapshot,
  getOrInitFoodProcessing,
} from '../sim/physicalEconomy';
import {
  getNpcSocialCausalTrace,
  type SocialEpistemicsState,
} from '../sim/socialEpistemicsJustice';
import {
  ensurePredictiveState,
  getNpcPredictiveInspector,
} from '../sim/predictiveCognition';
import { getConstructionSkillsSnapshot } from '../sim/programmableSkills';
import { getMaterialCultureSnapshot } from '../sim/materialCulture';
import { runProjectReconciliation, type ReconciliationStatus } from '../sim/projectReconciliation';
import {
  buildLiveCoEvolutionSnapshot,
  setActiveCoEvolutionProfile,
  VERIFIED_COEVOLUTION_BENCHMARKS,
  VERIFIED_HELDOUT_COMPARISON,
  type CoEvolutionProfileId,
} from '../sim/rzxCoEvolution';
import {
  buildPredictiveIntegrationSnapshot,
  setPredictiveIntegrationProfile,
  type PredictiveIntegrationProfileId,
} from '../sim/rzxPredictiveMotivation';
import { ALL_SOCIAL_CARDS, FRIENDSHIP_100_CARDS, UNDEAD_FRIENDSHIP_CARDS, ACCUSATION_DEFENSE_CARDS } from '../sim/socialFriendshipCards';
import { computeSettlementAuthoritySnapshot } from '../sim/governance';
import { getMilitaryInterventions, type PoliticsAndArmiesState } from '../sim/politicsAndArmies';
import { evaluateLeaderPoliticalOptions } from '../sim/predictiveCognition';

interface ObservatoryModalProps {
  world: WorldState;
  onClose: () => void;
  onWorldMutated?: () => void;
  onNotify?: (msg: string) => void;
}

type ObsSection =
  | 'overview'
  | 'systems'
  | 'mechanics'
  | 'cards'
  | 'actions'
  | 'npcs'
  | 'survival'
  | 'economy'
  | 'social'
  | 'factions'
  | 'combat'
  | 'timeline'
  | 'causal'
  | 'diversity'
  | 'performance'
  | 'anomalies'
  | 'calibration'
  | 'export'
  | 'stories'
  | 'cargo_defense'
  | 'conflict_origin'
  | 'economy_ecology'
  | 'social_epistemics'
  | 'predictive_cognition'
  | 'construction_skills'
  | 'material_culture'
  | 'reconciliation'
  | 'coevolution'
  | 'predictive_integration'
  | 'civilization_recon'
  | 'authority_enforcement'
  | 'intent_search'
  | 'integrated_behavior';

const SECTIONS: Array<[ObsSection, string]> = [
  ['overview', '1. Обзор'],
  ['systems', '2. Системы'],
  ['mechanics', '3. Механики'],
  ['cards', '4. Карточки'],
  ['actions', '5. Действия'],
  ['npcs', '6. NPC'],
  ['survival', '7. Выживание'],
  ['economy', '8. Экономика'],
  ['social', '9. Социум / Речь'],
  ['factions', '10. Фракции'],
  ['combat', '11. Война / Армии'],
  ['timeline', '12. События'],
  ['causal', '13. Причин. граф'],
  ['diversity', '14. Разнообразие'],
  ['performance', '15. Нагрузка'],
  ['anomalies', '16. Аномалии'],
  ['calibration', '17. Калибровка'],
  ['export', '18. Экспорт'],
  ['stories', '19. Истории (Life Stories)'],
  ['cargo_defense', '20. Грузы и оборона'],
  ['conflict_origin', '21. Происхождение конфликтов'],
  ['economy_ecology', '22. Экономика, труд и трупы'],
  ['social_epistemics', '23. Эпистемика, дружба, страх и суд'],
  ['predictive_cognition', '24. Субъективная реальность и прогнозы'],
  ['construction_skills', '25. Строительство, крафт и навыки'],
  ['material_culture', '26. Материальная культура и торговля'],
  ['reconciliation', '27. Реконструкция и аудит проекта'],
  ['coevolution', '28. Психология RZX и репертуар карточек'],
  ['predictive_integration', '29. Предиктивная мотивация, задачи и физика'],
  ['civilization_recon', '30. Цивилизация: возраст, миграция, кузницы и лечение'],
  ['authority_enforcement', '31. Власть, делегирование, стража и прогнозы'],
  ['intent_search', '32. Поиск, знания и навигация (RZX)'],
  ['integrated_behavior', '33. Интегрированное поведение (RZX)'],
];

const REPORT_FORMATS: Array<[ReportFormat, string]> = [
  ['master', 'EXPORT FULL MASTER AUDIT (.TXT)'],
  ['quick', 'QUICK SUMMARY (.txt)'],
  ['cards', 'CARD CATALOG + RZX PROFILES (.txt)'],
  ['systems', 'SYSTEMS & MECHANICS (.txt)'],
  ['timeline', 'EVENT TIMELINE & CAUSAL (.txt)'],
  ['population', 'NPC & POPULATION (.txt)'],
  ['calibration', 'CALIBRATION REPORT (.txt)'],
  ['json', 'MACHINE-READABLE (.json)'],
];

export const ObservatoryModal: React.FC<ObservatoryModalProps> = ({
  world,
  onClose,
  onWorldMutated,
  onNotify,
}) => {
  const [section, setSection] = useState<ObsSection>('overview');
  const [profile, setProfile] = useState<TelemetryProfile>('STANDARD');
  const [factionFilter, setFactionFilter] = useState<string>('all');
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesId | 'all'>('all');
  const [hubFilter, setHubFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [cardMode, setCardMode] = useState<'all' | 'dominant' | 'never_used'>('dominant');
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [run, setRun] = useState<ObservatoryRun>(() => createObservatoryRun(world, 'STANDARD'));

  const snap = useMemo(() => {
    void refreshKey;
    return buildObservatorySnapshot(
      world,
      { profile, factionId: factionFilter, species: speciesFilter, hubId: hubFilter, search },
      run.runId,
    );
  }, [world, profile, factionFilter, speciesFilter, hubFilter, search, run.runId, refreshKey]);

  const compare = useMemo(() => {
    if (run.snapshots.length < 1) return null;
    return compareSnapshots(run.snapshots[0], snap);
  }, [run.snapshots, snap]);

  const pageSize = 30;
  const resetPage = () => setPage(0);

  const handleSnapshot = () => {
    setRun((prev) => ({ ...prev, snapshots: [...prev.snapshots.slice(-19), snap] }));
    onNotify?.(`Снимок прогона сохранён (t${snap.tick})`);
  };

  const handleNewRun = () => {
    setRun(createObservatoryRun(world, profile));
    onNotify?.('Начат новый диагностический прогон Observatory');
  };

  const handleExport = (format: ReportFormat) => {
    try {
      const out = buildReportChunks(snap, format, world, run);
      const blob = new Blob(out.chunks, { type: out.mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = out.filename;
      a.click();
      URL.revokeObjectURL(url);
      onNotify?.(`Экспортирован ${out.filename} (${Math.max(1, Math.round(blob.size / 1024))} КБ)`);
    } catch {
      onNotify?.('Ошибка: не удалось сформировать файл (превышен лимит памяти/браузера)');
    }
  };

  const handleCopyFull = async () => {
    const out = exportObservatoryReport(snap, 'master', world, run);
    try {
      await navigator.clipboard.writeText(out.content);
      onNotify?.(`Полный Master Audit скопирован (${Math.round(out.content.length / 1024)} КБ)`);
    } catch {
      onNotify?.('Буфер обмена недоступен (попробуйте скачивание .TXT)');
    }
  };

  const downloadBlob = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Экспортирован ${filename} (${Math.max(1, Math.round(blob.size / 1024))} КБ)`);
  };

  const handleExportForensicDossier = () => {
    const bundle = buildForensicDossierReport(world, snap);
    downloadBlob(
      bundle.dossierMarkdown,
      `RZX_AI_FORENSIC_DOSSIER-seed${world.seed}-t${world.tick}.md`,
      'text/markdown;charset=utf-8',
    );
  };

  const handleExportForensicJsonBundle = () => {
    const bundle = buildForensicDossierReport(world, snap);
    downloadBlob(
      JSON.stringify(
        {
          schemaVersion: bundle.schemaVersion,
          generatedAtIso: bundle.generatedAtIso,
          files: bundle.files,
        },
        null,
        2,
      ),
      `RZX_FORENSIC_16_JSON_BUNDLE-seed${world.seed}-t${world.tick}.json`,
      'application/json;charset=utf-8',
    );
  };

  const handleExportSingleForensicJson = (filename: ForensicJsonFilename) => {
    const bundle = buildForensicDossierReport(world, snap);
    downloadBlob(
      JSON.stringify(bundle.files[filename], null, 2),
      filename,
      'application/json;charset=utf-8',
    );
  };

  const exportManifest = useMemo(() => {
    if (section !== 'export') return [];
    return buildCompletenessManifest(buildAuditCategoryBlocks(snap, world, run));
  }, [section, snap, world, run]);

  // Manual user-triggered stress spawn (NEVER automatic!)
  const handleManualSpawn = (count: number) => {
    const speciesPool: SpeciesId[] = ['human', 'orc', 'elf', 'undead'];
    const hubs = world.hubs;
    if (hubs.length === 0) return;
    const baseIdx = world.subjects.length;
    for (let i = 0; i < count; i++) {
      const idx = baseIdx + i;
      const hub = hubs[idx % hubs.length];
      const sp = speciesPool[idx % speciesPool.length];
      const id = `obs-spawn-${world.tick}-${idx}`;
      const seed = hashString(id);
      const ang = (idx * 2.39996) % (Math.PI * 2);
      const rad = 6 + (idx % 18) * 1.4;
      const isUndead = sp === 'undead';
      world.subjects.push({
        id,
        name: `NPC-${idx}`,
        silhouette: 'traveler',
        homeHubId: hub.id,
        factionId: hub.factionId ?? `faction-${hub.id}`,
        species: sp,
        pos: { x: hub.pos.x + Math.cos(ang) * rad, z: hub.pos.z + Math.sin(ang) * rad },
        vel: { x: 0, z: 0 },
        heading: ang,
        speed: 1.4,
        energy: isUndead ? 1 : 0.82,
        hydration: isUndead ? 1 : 0.82,
        fatigue: isUndead ? 0 : 0.12,
        warmth: 0.85,
        integrity: 1,
        alive: true,
        experience: {},
        pack: { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 },
        carriedMessageIds: [],
        rzx: createInitialRzxState(seed, 'pragmatic'),
        memories: [],
        relations: {},
        recentActions: [],
        gaitPhase: 0,
        dwellTimer: 0,
        lastConverseTick: -100,
        talkPulse: 0,
        observedTendency: 'житель',
        cognitionLod: 'full',
        actionCardRepertoire: seedActionRepertoire(id, 'житель', world.seed, sp),
        actionCooldowns: {},
      });
    }
    setRun((prev) => ({
      ...prev,
      manualInterventions: [...prev.manualInterventions, { tick: world.tick, atIso: new Date().toISOString(), note: `Ручной спавн +${count} NPC` }],
    }));
    setRefreshKey((k) => k + 1);
    onWorldMutated?.();
    onNotify?.(`Добавлено +${count} NPC (всего ${world.subjects.length})`);
  };

  const filteredNpcs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return world.subjects.filter((s) => {
      if (factionFilter !== 'all' && s.factionId !== factionFilter) return false;
      if (speciesFilter !== 'all' && s.species !== speciesFilter) return false;
      if (hubFilter !== 'all' && s.homeHubId !== hubFilter) return false;
      if (q && !`${s.id} ${s.name} ${s.observedTendency}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [world.subjects, factionFilter, speciesFilter, hubFilter, search, refreshKey]);

  const cardList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = cardMode === 'never_used' ? snap.neverUsedCards : cardMode === 'dominant' ? snap.dominantCards : snap.cards;
    return q ? base.filter((c) => `${c.id} ${c.name} ${c.category}`.toLowerCase().includes(q)) : base;
  }, [snap.cards, snap.dominantCards, snap.neverUsedCards, cardMode, search]);

  const era = ensureEraState(world);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pointer-events-auto" style={{ backgroundColor: 'rgba(8,10,8,0.82)' }}>
      <div
        className="w-full max-w-[1260px] h-[92vh] rounded-lg flex flex-col overflow-hidden shadow-2xl"
        style={{ backgroundColor: '#141714', border: '1px solid rgba(200,180,138,0.3)', color: '#ede4d0' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10" style={{ backgroundColor: '#0f120f' }}>
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-[#d98a36] shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-wide truncate">RZX SIMULATION OBSERVATORY</div>
              <div className="text-[10px] opacity-65">
                Read-only аудит · {run.runId} · seed {snap.seed} · t{snap.tick} · День {snap.day} · {snap.overview.totalNpcs} NPC · {snap.auditLatencyMs} мс
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button type="button" onClick={() => setRefreshKey((k) => k + 1)} className="px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer bg-white/5 hover:bg-white/10 border border-white/15">
              <RefreshCw className="w-3 h-3" /> Обновить
            </button>
            <button type="button" onClick={handleSnapshot} className="px-2 py-1 rounded text-[11px] flex items-center gap-1 cursor-pointer bg-white/5 hover:bg-white/10 border border-white/15">
              <Camera className="w-3 h-3" /> Снимок ({run.snapshots.length})
            </button>
            <button type="button" onClick={handleNewRun} className="px-2 py-1 rounded text-[11px] cursor-pointer bg-amber-600/25 hover:bg-amber-600/35 border border-amber-500/40">
              Новый прогон
            </button>
            <button type="button" onClick={onClose} aria-label="Закрыть Observatory" className="p-1.5 rounded cursor-pointer hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-white/10 text-[11px]" style={{ backgroundColor: 'rgba(255,255,255,0.02)' }}>
          <select value={profile} onChange={(e) => setProfile(e.target.value as TelemetryProfile)} className="px-2 py-1 rounded bg-black/50 border border-white/15">
            {(['LIGHT', 'STANDARD', 'DEEP', 'STRESS'] as TelemetryProfile[]).map((p) => <option key={p} value={p}>Профиль: {p}</option>)}
          </select>
          <select value={factionFilter} onChange={(e) => { setFactionFilter(e.target.value); resetPage(); }} className="px-2 py-1 rounded bg-black/50 border border-white/15">
            <option value="all">Все фракции</option>
            {(world.factions ?? []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select value={speciesFilter} onChange={(e) => { setSpeciesFilter(e.target.value as SpeciesId | 'all'); resetPage(); }} className="px-2 py-1 rounded bg-black/50 border border-white/15">
            <option value="all">Все виды</option>
            <option value="human">human</option>
            <option value="orc">orc</option>
            <option value="elf">elf</option>
            <option value="undead">undead</option>
          </select>
          <select value={hubFilter} onChange={(e) => { setHubFilter(e.target.value); resetPage(); }} className="px-2 py-1 rounded bg-black/50 border border-white/15">
            <option value="all">Все поселения</option>
            {world.hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); resetPage(); }}
            placeholder="Поиск по ID / названию..."
            className="px-2 py-1 rounded bg-black/50 border border-white/15 min-w-[160px]"
          />
          <div className="ml-auto flex items-center gap-1">
            <span className="opacity-60">Спавн:</span>
            {[100, 500, 1000].map((n) => (
              <button key={n} type="button" onClick={() => handleManualSpawn(n)} className="px-1.5 py-0.5 rounded bg-emerald-700/25 hover:bg-emerald-700/40 border border-emerald-500/35 cursor-pointer text-[10px]">
                +{n}
              </button>
            ))}
          </div>
        </div>

        {/* Main Body */}
        <div className="flex flex-1 min-h-0">
          {/* Sidebar */}
          <nav className="w-[168px] shrink-0 overflow-y-auto rzx-scroll border-r border-white/10 p-1.5 space-y-0.5 text-[11px]">
            {SECTIONS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => { setSection(id); resetPage(); }}
                className="w-full text-left px-2 py-1.5 rounded cursor-pointer transition-colors"
                style={{
                  backgroundColor: section === id ? 'rgba(217,138,54,0.24)' : 'transparent',
                  color: section === id ? '#f4e8cd' : 'rgba(237,228,208,0.75)',
                }}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Content */}
          <main className="flex-1 overflow-y-auto rzx-scroll p-4 text-xs space-y-3">
            {section === 'overview' && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {[
                    ['Живые / Мёртвые', `${snap.overview.aliveNpcs} / ${snap.overview.deadNpcs}`],
                    ['Карточки (каталог / исп.)', `${snap.overview.totalCardsInCatalog} / ${snap.diversity.uniqueCardsUsed}`],
                    ['Выборы карточек', `${snap.overview.totalCardSelections}`],
                    ['Монеты в обороте', `${snap.economy.coinCirculation} / ${snap.economy.coinMinted}`],
                    ['Слухи / Разоблач. ложь', `${snap.social.rumorsCreated} / ${snap.social.liesExposed}`],
                    ['Стычки / Армии', `${snap.combat.activeSkirmishes} / ${snap.combat.armiesCount}`],
                    ['Энтропия / HHI', `${snap.diversity.shannonEntropy} / ${snap.diversity.herfindahlIndex}`],
                    ['Аномалии / Рекоменд.', `${snap.anomalies.length} / ${snap.calibration.length}`],
                  ].map(([k, v]) => (
                    <div key={k} className="p-2.5 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] opacity-65">{k}</div>
                      <div className="text-sm font-semibold text-[#f4e8cd] mt-0.5">{v}</div>
                    </div>
                  ))}
                </div>
                <div className="p-3 rounded bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="font-semibold text-[#f4e8cd]">Покрытие телеметрии (Audit Coverage)</div>
                  <div className="grid grid-cols-2 gap-1 text-[11px] opacity-85">
                    <span>Обнаружение карточек: {snap.coverage.cardsDiscoveredPct}% ({snap.coverage.labels.cards})</span>
                    <span>Регистрация систем: {snap.coverage.systemsRegisteredPct}% ({snap.coverage.labels.systems})</span>
                    <span>Причины выбора карт: {snap.coverage.cardReasonsAvailablePct}% ({snap.coverage.labels.cardReasons})</span>
                    <span>Причинный граф ERA: {snap.coverage.causalTrackingPct}% ({snap.coverage.labels.causalGraph})</span>
                    <span>Причины смертей: {snap.coverage.labels.deathCauses}</span>
                    <span>Локальный TTS: {snap.coverage.labels.localTts}</span>
                  </div>
                </div>
                {compare && (
                  <div className="p-3 rounded bg-emerald-950/25 border border-emerald-500/25 space-y-1 text-[11px]">
                    <div className="font-semibold text-emerald-200">Сравнение с первым снимком прогона (Δt={compare.tickDelta})</div>
                    <div>Живые Δ{compare.aliveDelta} · Смерти Δ{compare.deadDelta} · Выборы Δ{compare.cardSelectionsDelta} · Новых карт: {compare.newlyUsedCardsCount} · Энтропия Δ{compare.entropyDelta} · Слухи Δ{compare.rumorsDelta}</div>
                  </div>
                )}
              </>
            )}

            {section === 'systems' && (
              <div className="space-y-1.5">
                {snap.systems.map((s) => (
                  <div key={s.id} className="p-2.5 rounded bg-white/[0.03] border border-white/10">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold text-[#f4e8cd]">{s.id} ({s.category})</span>
                      <span className={s.status === 'Active' ? 'text-emerald-300' : s.status === 'Duplicated' ? 'text-amber-300' : 'opacity-65'}>
                        {s.status} · {s.observability}
                      </span>
                    </div>
                    <div className="text-[10px] opacity-70">{s.modulePath} · {s.updateCadence} · calls={s.callsCount} events={s.eventCount} failed={s.failedCount} cpu={s.avgCpuMs}ms</div>
                    <div className="text-[10px] opacity-80 mt-0.5">{s.notes}</div>
                  </div>
                ))}
              </div>
            )}

            {section === 'mechanics' && (
              <div className="space-y-2">
                <div className="text-[11px] opacity-75">Всего: {snap.mechanics.length} · Подавленных: {snap.suppressedMechanics.length} · Доминирующих: {snap.dominantMechanics.length}</div>
                {snap.mechanics.map((m) => (
                  <div key={m.id} className="p-2.5 rounded bg-white/[0.03] border border-white/10">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold text-[#f4e8cd]">{m.name} ({m.parentSystem})</span>
                      <span className={m.status === 'Suppressed' ? 'text-amber-300' : 'text-emerald-300'}>{m.status}</span>
                    </div>
                    <div className="text-[10px] opacity-80">Вход: {m.expectedInput} → Факт: {m.actualInput} → Выход: {m.outputCount} → Следствия: {m.consequenceCount}</div>
                    <div className="text-[10px] opacity-65">{m.notes}</div>
                  </div>
                ))}
              </div>
            )}

            {section === 'cards' && (
              <div className="space-y-2">
                <div className="flex gap-1.5 text-[11px]">
                  <button type="button" onClick={() => { setCardMode('dominant'); resetPage(); }} className={`px-2 py-1 rounded border cursor-pointer ${cardMode === 'dominant' ? 'bg-amber-600/30 border-amber-500/50' : 'border-white/15'}`}>Топ-50 ({snap.dominantCards.length})</button>
                  <button type="button" onClick={() => { setCardMode('never_used'); resetPage(); }} className={`px-2 py-1 rounded border cursor-pointer ${cardMode === 'never_used' ? 'bg-amber-600/30 border-amber-500/50' : 'border-white/15'}`}>Не использовались ({snap.neverUsedCards.length})</button>
                  <button type="button" onClick={() => { setCardMode('all'); resetPage(); }} className={`px-2 py-1 rounded border cursor-pointer ${cardMode === 'all' ? 'bg-amber-600/30 border-amber-500/50' : 'border-white/15'}`}>Весь каталог ({snap.cards.length})</button>
                </div>
                <div className="space-y-1">
                  {cardList.slice(page * pageSize, (page + 1) * pageSize).map((c) => {
                    const isOpen = expandedCardId === c.id;
                    const prof = c.rzxActivationProfile;
                    return (
                      <div key={c.id} className="rounded bg-white/[0.03] border border-white/10 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setExpandedCardId(isOpen ? null : c.id)}
                          className="w-full p-2 flex justify-between gap-2 text-left cursor-pointer hover:bg-white/[0.03]"
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">
                              {isOpen ? '▾ ' : '▸ '}
                              {c.name} <span className="opacity-50">({c.id})</span>
                            </div>
                            <div className="text-[10px] opacity-65">
                              {c.category} · eval={c.evaluated} · sel={c.selected} ({c.sharePct}%) · per100={c.per100Npc} · rej={c.rejectedAsCompetitor}
                              {c.neverUsedClass ? ` · [${c.neverUsedClass}]` : ''}
                            </div>
                          </div>
                          <div className="text-[10px] opacity-70 shrink-0 text-right">
                            cd {c.cooldownTicks}<br />risk {c.risk}
                          </div>
                        </button>
                        {isOpen && prof && (
                          <div className="px-3 pb-3 pt-1 border-t border-white/10 space-y-2 text-[10px] bg-black/25">
                            <div>
                              <div className="font-semibold text-[#e6d5b0]">RZX Activation Profile</div>
                              <div className="font-mono-num opacity-80 break-all">{prof.formula}</div>
                            </div>
                            <div>
                              <div className="font-semibold text-[#c8b48a] mb-0.5">Декомпозиция Score</div>
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                  <thead>
                                    <tr className="opacity-60 border-b border-white/10">
                                      <th className="py-0.5 pr-2">Параметр</th>
                                      <th className="py-0.5 pr-2">Значение</th>
                                      <th className="py-0.5 pr-2">Вес</th>
                                      <th className="py-0.5 pr-2">Вклад</th>
                                      <th className="py-0.5">Статус</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {prof.scoreBreakdown.map((sd, idx) => (
                                      <tr key={idx} className="border-b border-white/5">
                                        <td className="py-0.5 pr-2">{sd.parameter}</td>
                                        <td className="py-0.5 pr-2 font-mono-num">{sd.npcValue}</td>
                                        <td className="py-0.5 pr-2 font-mono-num">{sd.weight}</td>
                                        <td className="py-0.5 pr-2 font-mono-num">{sd.contribution >= 0 ? `+${sd.contribution}` : sd.contribution}</td>
                                        <td className="py-0.5 opacity-70">{sd.status}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              <div>
                                <div className="font-semibold text-[#c8b48a] mb-0.5">Обязательные условия</div>
                                {prof.mandatoryConditions.map((mc, i) => (
                                  <div key={i} className="opacity-85">
                                    <span className={mc.result === 'TRUE' ? 'text-emerald-300' : mc.result === 'FALSE' ? 'text-red-300' : 'text-amber-300'}>[{mc.result}]</span>{' '}
                                    {mc.parameter} {mc.operator} {mc.threshold} (факт: {mc.actualValue})
                                  </div>
                                ))}
                              </div>
                              <div>
                                <div className="font-semibold text-[#c8b48a] mb-0.5">RZX и пороговые условия</div>
                                {[...prof.rzxConditions, ...prof.thresholdConditions].map((rc, i) => (
                                  <div key={i} className="opacity-85">
                                    <span className={rc.result === 'TRUE' ? 'text-emerald-300' : rc.result === 'FALSE' ? 'text-red-300' : 'text-amber-300'}>[{rc.result}]</span>{' '}
                                    {rc.parameter} {rc.operator} {rc.threshold} (факт: {rc.actualValue})
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div>
                              <div className="font-semibold text-[#c8b48a] mb-0.5">Параметры (RZX-веса, пороги, стоимость, метаданные)</div>
                              <div className="max-h-40 overflow-y-auto space-y-0.5 pr-1">
                                {prof.parameters.map((p) => (
                                  <div key={p.id} className="opacity-80">
                                    <span className={p.inDirectFormula ? 'text-emerald-200' : 'opacity-55'}>
                                      {p.id}
                                    </span>{' '}
                                    [{p.kind}/{p.scope}] val={String(p.currentValue)}
                                    {p.npcAvgValue !== undefined ? ` npcAvg=${p.npcAvgValue}` : ''}
                                    {` w=${p.weight} dir=${p.direction}`}
                                    {!p.inDirectFormula ? ' (не в прямой формуле)' : ''}
                                    {p.editableWithoutCode ? ' · editable' : ''}
                                  </div>
                                ))}
                              </div>
                            </div>
                            <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                              <span className="font-semibold text-[#c8b48a]">Почему не активировалась: </span>
                              neverAvail={prof.nonActivation.neverAvailableReason ?? 'нет'} · не рассматривалась={prof.nonActivation.becameAvailableNotConsidered} · проиграла конкуренцию={prof.nonActivation.consideredLostCompetition} · выбрана={prof.nonActivation.wonSelection} · исполнена={prof.nonActivation.executedObserved} · заблокирована={prof.nonActivation.interruptedOrBlocked}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span>Стр. {page + 1} / {Math.max(1, Math.ceil(cardList.length / pageSize))} ({cardList.length} шт.)</span>
                  <div className="flex gap-1">
                    <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-2 py-0.5 rounded border border-white/15 cursor-pointer disabled:opacity-40">Назад</button>
                    <button type="button" disabled={(page + 1) * pageSize >= cardList.length} onClick={() => setPage((p) => p + 1)} className="px-2 py-0.5 rounded border border-white/15 cursor-pointer disabled:opacity-40">Далее</button>
                  </div>
                </div>
              </div>
            )}

            {section === 'actions' && (
              <div className="space-y-2">
                {snap.actions.map((a) => (
                  <div key={a.id} className="p-2 rounded bg-white/[0.03] border border-white/10 flex justify-between text-[11px]">
                    <span>{a.name} <span className="opacity-50">({a.category} · {a.source})</span></span>
                    <span>{a.count} ({a.sharePct}%)</span>
                  </div>
                ))}
                {snap.loops.length > 0 && (
                  <div className="p-2.5 rounded bg-amber-950/25 border border-amber-500/30 space-y-1">
                    <div className="font-semibold text-amber-200">Обнаруженные циклы ({snap.loops.length})</div>
                    {snap.loops.slice(0, 12).map((l) => (
                      <div key={l.id} className="text-[10px]">{l.npcName}: {l.pattern} [{l.classification}] — {l.possibleCause}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {section === 'npcs' && (
              <div className="space-y-1.5">
                <div className="text-[11px] opacity-70">Показано {page * pageSize + 1}–{Math.min(filteredNpcs.length, (page + 1) * pageSize)} из {filteredNpcs.length}</div>
                {filteredNpcs.slice(page * pageSize, (page + 1) * pageSize).map((s) => {
                  const df = s.rzx.dialecticField;
                  const tr = s.rzx.lastDecisionTrace;
                  return (
                    <div key={s.id} className="p-2 rounded bg-white/[0.03] border border-white/10 space-y-1 text-[10px]">
                      <div className="flex justify-between">
                        <span><b className="text-[#f4e8cd]">{s.name}</b> ({s.species}, {s.alive ? 'жив' : 'мёртв'}) · LOD={s.cognitionLod} · {s.rzx.sharedIntent.actionKind} · mode={s.rzx.mode}</span>
                        <span>E:{Math.round(s.energy * 100)}% H:{Math.round(s.hydration * 100)}% F:{Math.round(s.fatigue * 100)}% I:{Math.round(s.integrity * 100)}%</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[9.5px] opacity-80">
                        <span>Mirror: {Object.keys(s.rzx.mirror).length}</span>
                        <span>PFC: inhib={s.rzx.prefrontal.inhibition.toFixed(2)} hor={s.rzx.prefrontal.horizon.toFixed(2)}{tr?.pfcInhibited ? ' [OVERRIDE]' : ''}</span>
                        {df && (
                          <span>
                            Dialectic: conflict={df.conflictEnergy.toFixed(2)} coh={df.coherence.toFixed(2)} echo={df.echoIds.length} col={df.collapsedIds.length}
                          </span>
                        )}
                        {tr?.appliedOperators?.length ? <span>Op: {tr.appliedOperators.map((o) => o.op).join(', ')}</span> : null}
                      </div>
                      {tr?.causalChain?.length ? (
                        <div className="text-[9px] text-[#d9c398]/85 truncate">
                          Цепь: {tr.causalChain.join(' → ')}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                <div className="flex gap-1">
                  <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-2 py-0.5 rounded border border-white/15 cursor-pointer disabled:opacity-40">Назад</button>
                  <button type="button" disabled={(page + 1) * pageSize >= filteredNpcs.length} onClick={() => setPage((p) => p + 1)} className="px-2 py-0.5 rounded border border-white/15 cursor-pointer disabled:opacity-40">Далее</button>
                </div>
              </div>
            )}

            {section === 'survival' && (
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="font-semibold text-[#f4e8cd]">Метаболизм (живые)</div>
                  <div>Энергия ср/мин: {snap.survival.avgEnergy} / {snap.survival.minEnergy}</div>
                  <div>Гидратация ср/мин: {snap.survival.avgHydration} / {snap.survival.minHydration}</div>
                  <div>Усталость ср/макс: {snap.survival.avgFatigue} / {snap.survival.maxFatigue}</div>
                  <div>Целостность ср: {snap.survival.avgIntegrity}</div>
                  <div>Нежить ({snap.survival.undeadCount}): zero-need = {String(snap.survival.undeadZeroNeedVerified)}</div>
                </div>
                <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="font-semibold text-[#f4e8cd]">Голод, вода и смертность</div>
                  <div>Голод (норма / голод / крит): {snap.survival.hungerBins.healthy} / {snap.survival.hungerBins.hungry} / {snap.survival.hungerBins.critical}</div>
                  <div>Жажда (норма / жажда / крит): {snap.survival.thirstBins.healthy} / {snap.survival.thirstBins.thirsty} / {snap.survival.thirstBins.critical}</div>
                  <div>Зерно в хабах / Вода: {snap.survival.totalHubGrain} / {snap.survival.totalHubWater}</div>
                  <div className={snap.survival.foodExistsWhileHungry ? 'text-amber-300' : ''}>Еда есть, но NPC голодают: {snap.survival.foodExistsWhileHungry ? 'ДА' : 'нет'}</div>
                  <div>Смертей: {snap.survival.deathsTotal}</div>
                </div>
              </div>
            )}

            {section === 'economy' && (
              <div className="p-3 rounded bg-white/[0.03] border border-white/10 grid grid-cols-2 gap-1 text-[11px]">
                <span>Зерно / Вода в хабах:</span><span>{snap.economy.hubsGrain} / {snap.economy.hubsWater}</span>
                <span>Дерево / Камень / Инструменты:</span><span>{snap.economy.hubsTimber} / {snap.economy.hubsStone} / {snap.economy.hubsTools}</span>
                <span>Поля (всего / заражено):</span><span>{snap.economy.fieldsTotal} / {snap.economy.infectedFields}</span>
                <span>Физич. переносы в пути:</span><span>{snap.economy.transfersActive}</span>
                <span>Здания (всего / ветхие):</span><span>{snap.economy.buildingsTotal} / {snap.economy.degradedBuildings}</span>
                <span>Монеты (оборот / эмиссия):</span><span>{snap.economy.coinCirculation} / {snap.economy.coinMinted}</span>
                <span>Сделки (всего / дост. / ограбл.):</span><span>{snap.economy.dealsTotal} / {snap.economy.dealsDelivered} / {snap.economy.dealsRobbed}</span>
                <span>Дороги:</span><span>{snap.economy.roadsTotal}</span>
              </div>
            )}

            {section === 'social' && (
              <div className="p-3 rounded bg-white/[0.03] border border-white/10 grid grid-cols-2 gap-1 text-[11px]">
                <span>Сказано / Услышано:</span><span>{snap.social.messagesSpoken} / {snap.social.messagesHeard}</span>
                <span>Понято детально / частично:</span><span>{snap.social.messagesDetailed} / {snap.social.messagesPartial}</span>
                <span>Поверили / Усомнились:</span><span>{snap.social.messagesBelieved} / {snap.social.messagesDoubted}</span>
                <span>Слухи / Перескоки / Искажения:</span><span>{snap.social.rumorsCreated} / {snap.social.rumorHops} / {snap.social.rumorDistortions}</span>
                <span>Ложь / Разоблачения:</span><span>{snap.social.liesTold} / {snap.social.liesExposed}</span>
                <span>Мемы / Совместные планы:</span><span>{snap.social.memeTransmissions} / {snap.social.jointPlansFormed}</span>
                <span>Межфракц. передачи:</span><span>{snap.social.crossFactionTransfers}</span>
                <span>Среднее доверие / Перегруз внимания:</span><span>{snap.social.avgRelationTrust} / {snap.social.overloadedNpcs}</span>
              </div>
            )}

            {section === 'factions' && (
              <div className="space-y-1.5">
                {snap.population.map((p) => (
                  <div key={p.factionId} className="p-2.5 rounded bg-white/[0.03] border border-white/10 flex justify-between text-[11px]">
                    <span><b className="text-[#f4e8cd]">{p.factionName}</b> ({p.species}) · топ-действие: {p.topAction}</span>
                    <span>жив {p.alive} / мёртв {p.dead} · E {p.avgEnergy} · H {p.avgHydration} · карт {p.cardSelections}</span>
                  </div>
                ))}
              </div>
            )}

            {section === 'combat' && (
              <div className="p-3 rounded bg-white/[0.03] border border-white/10 grid grid-cols-2 gap-1 text-[11px]">
                <span>Активные стычки / Потери:</span><span>{snap.combat.activeSkirmishes} / {snap.combat.casualties}</span>
                <span>Войны (полит. связи):</span><span>{snap.combat.warsActive}</span>
                <span>Армии / Бойцов:</span><span>{snap.combat.armiesCount} / {snap.combat.totalArmyMembers}</span>
                <span>Военные приказы:</span><span>{snap.combat.ordersSent}</span>
                <span>Патрули / Советы кризиса:</span><span>{snap.combat.patrolsActive} / {snap.combat.crisisCouncils}</span>
                <span>Рейды еда / груз:</span><span>{snap.combat.foodRaids} / {snap.combat.cargoRaids}</span>
              </div>
            )}

            {section === 'timeline' && (
              <div className="space-y-1">
                {snap.timeline.map((ev, i) => (
                  <div key={`${ev.source}-${ev.tick}-${i}`} className="p-2 rounded bg-white/[0.03] border border-white/10 text-[11px]">
                    <span className="opacity-55">[t{ev.tick}] {ev.source}:{ev.kind} — </span>{ev.summary}
                  </div>
                ))}
              </div>
            )}

            {section === 'causal' && (
              <div className="space-y-1.5">
                <div className="text-[11px] opacity-75">Переходов ERA: {era.telemetry.transitionsRecorded} · Нехватка зависимостей: {era.telemetry.missingDependencyBlocks}</div>
                {era.transitions.slice(-40).reverse().map((tr) => (
                  <div key={tr.id} className="p-2 rounded bg-white/[0.03] border border-white/10 text-[11px]">
                    <div className="text-[10px] opacity-65">{tr.direction} · t{tr.tick} · {tr.sourceSystem} → {tr.targetSystem} · {tr.outcome}</div>
                    <div>{tr.summaryRu}</div>
                  </div>
                ))}
              </div>
            )}

            {section === 'diversity' && (
              <div className="p-3 rounded bg-white/[0.03] border border-white/10 space-y-1.5 text-[11px]">
                <div>Уникальных действий: {snap.diversity.uniqueActions}</div>
                <div>Карточек использовано / всего: {snap.diversity.uniqueCardsUsed} / {snap.diversity.totalCatalogCards} ({Math.round(snap.diversity.cardCoverageRatio * 1000) / 10}%)</div>
                <div>Shannon Entropy: <b>{snap.diversity.shannonEntropy}</b></div>
                <div>Herfindahl-Hirschman Index (HHI): <b>{snap.diversity.herfindahlIndex}</b></div>
                <div>Ср. уникальных действий на NPC: {snap.diversity.individualAvgUniqueActions}</div>
                <div>Межфракционное различие: {snap.diversity.betweenFactionDifference}</div>
                <div className="text-[10px] opacity-70 italic pt-1 border-t border-white/10">{snap.diversity.interpretationNote}</div>
              </div>
            )}

            {section === 'performance' && (
              <div className="space-y-2 text-[11px]">
                <div className="p-3 rounded bg-white/[0.03] border border-white/10 grid grid-cols-2 gap-1">
                  <span>Всего NPC / без LOD (full):</span><span>{snap.performance.totalNpcs} / <b className="text-emerald-300">{snap.performance.nonLodNpcCount}</b></span>
                  <span>Невоенный LOD (инвариант = 0):</span>
                  <span className={snap.performance.nonMilitaryLodCount === 0 ? 'text-emerald-300 font-semibold' : 'text-red-400 font-bold'}>
                    {snap.performance.nonMilitaryLodCount}
                  </span>
                  <span>Военных участников / армий:</span><span>{snap.performance.militaryParticipantCount} / {snap.performance.armyGroupCount}</span>
                  <span>Шаг last / avg:</span><span>{snap.performance.lastStepMs} / {snap.performance.avgStepMs} мс</span>
                  <span>Физика / RZX / Comm / ERA:</span><span>{snap.performance.physicsCpuMs} / {snap.performance.rzxCpuMs} / {snap.performance.commCpuMs} / {snap.performance.eraCpuMs} мс</span>
                  <span>Обновления (инд. / част. / полн. / внеоч.):</span>
                  <span>{snap.performance.individualCognitiveUpdates} / {snap.performance.partialUpdates} / {snap.performance.fullRzxUpdates} / {snap.performance.urgentUpdates}</span>
                  <span>Ср. интервал / макс. возраст RZX:</span><span>{snap.performance.avgUpdateIntervalTicks} / {snap.performance.maxCognitiveStateAgeTicks} тик</span>
                  <span>Очередь / просрочено:</span><span>{snap.performance.backlogDeferred} / {snap.performance.overdueUpdates}</span>
                  <span>Оценка памяти:</span><span>{snap.performance.memoryEstimateMb} МБ</span>
                  <span>Аудит снимка:</span><span>{snap.auditLatencyMs} мс</span>
                </div>
                <div className="p-3 rounded bg-white/[0.03] border border-white/10 space-y-1">
                  <div className="font-semibold text-[#e6d5b0]">Армейский LOD по дисциплине (подразделения: {snap.performance.armyLodDistribution.commandNodeCount})</div>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    {(['individual', 'squad', 'detachment', 'unit', 'formation', 'army'] as const).map((lv) => (
                      <div key={lv} className="px-2 py-1 rounded bg-white/[0.03] border border-white/10">
                        <span className="opacity-70">{lv}:</span>{' '}
                        <b>{snap.performance.armyLodDistribution.byNodeLevel[lv] ?? 0}</b>{' '}
                        <span className="opacity-55">(арм: {snap.performance.armyLodDistribution.byArmyLevel[lv] ?? 0}, дисц: {snap.performance.armyLodDistribution.avgDisciplineByLevel[lv] ?? 0})</span>
                      </div>
                    ))}
                  </div>
                </div>
                {snap.performance.nonMilitaryLodViolations.length > 0 && (
                  <div className="p-2.5 rounded bg-red-950/40 border border-red-500/40 space-y-1 text-[10px]">
                    <div className="font-semibold text-red-300">Зафиксированы нарушения невоенного LOD ({snap.performance.nonMilitaryLodViolations.length}):</div>
                    {snap.performance.nonMilitaryLodViolations.slice(-5).map((v, i) => (
                      <div key={`${v.npcId}-${v.tick}-${i}`}>[t{v.tick}] {v.npcId} ({v.system}): {v.previousLod} → full — {v.reason}</div>
                    ))}
                  </div>
                )}
                {snap.performance.migrationReport && (
                  <div className="p-2.5 rounded bg-amber-950/30 border border-amber-500/30 text-[10px]">
                    Миграция сохранения (t{snap.performance.migrationReport.migratedAtTick}): выведено из старого LOD: {snap.performance.migrationReport.migratedFromLodCount}, сброшено состояний расписания: {snap.performance.migrationReport.resetBehaviorStateCount}, предупреждений о неполной истории: {snap.performance.migrationReport.incompleteHistoryWarnings.length}.
                  </div>
                )}
              </div>
            )}

            {section === 'anomalies' && (
              <div className="space-y-1.5">
                {snap.anomalies.length === 0 ? (
                  <div className="opacity-70">Аномалий не обнаружено.</div>
                ) : (
                  snap.anomalies.map((a) => (
                    <div key={a.id} className="p-2.5 rounded bg-white/[0.03] border border-amber-500/30 space-y-0.5 text-[11px]">
                      <div className="font-semibold text-amber-200">[{a.severity.toUpperCase()}] {a.title}</div>
                      <div>Доказательства: {a.evidence}</div>
                      <div className="opacity-75">Системы: {a.affectedSystems.join(', ')} · Причина: {a.suspectedCause} (увер. {Math.round(a.confidence * 100)}%)</div>
                    </div>
                  ))
                )}
              </div>
            )}

            {section === 'calibration' && (
              <div className="space-y-1.5">
                <div className="text-[10px] opacity-70">Аналитические кандидаты (автоматическая балансировка НЕ выполняется):</div>
                {snap.calibration.map((c) => (
                  <div key={c.id} className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-0.5 text-[11px]">
                    <div className="font-semibold text-[#f4e8cd]">[{c.action}] {c.problem}</div>
                    <div className="opacity-85">Доказательства: {c.evidence}</div>
                    <div className="opacity-85">Предложение: {c.proposedChange}</div>
                    <div className="text-[10px] opacity-70">Ожидаемый эффект: {c.expectedEffect} · Побочные: {c.sideEffects} · Уверенность: {Math.round(c.confidence * 100)}%</div>
                  </div>
                ))}
              </div>
            )}

            {section === 'stories' && (
              <div className="space-y-2 text-[10.5px]">
                <div className="text-[11px] opacity-80">
                  Автопоиск необычных жизненных траекторий, привычек, ритуалов, стратегий, зацикливаний и ошибок исполнения по реальным логам.
                </div>
                {mineEmergentLifeStories(world, 24).map((st) => (
                  <div key={st.subjectId} className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="flex justify-between items-center gap-2">
                      <span>
                        <b className="text-[#f4e8cd]">{st.subjectName}</b> ({st.species}, {st.factionName}, {st.alive ? 'жив' : 'мёртв'}) ·{' '}
                        <span className="text-[#d9c398]">{st.patternLabelRu}</span>
                      </span>
                      <span className="opacity-70">score={st.score} · побед={st.kills}</span>
                    </div>
                    <div className="text-[#e8dfc8]">{st.headlineRu}</div>
                    <div className="opacity-75 text-[9.5px]">{st.relationsSummary}</div>
                    {st.cardSequence.length > 0 && (
                      <div className="text-[9.5px] opacity-80">
                        Карты: {st.cardSequence.join(' → ')}
                      </div>
                    )}
                    {st.deeds.length > 0 && (
                      <div className="text-[9.5px] text-[#c7d9b5]">
                        Деяния: {st.deeds.join(' · ')}
                      </div>
                    )}
                    {st.deathSummary && (
                      <div className="text-[9.5px] text-[#e8a598]">
                        Смерть: {st.deathSummary}
                      </div>
                    )}
                    {st.linkedEvents.length > 0 && (
                      <div className="text-[9px] opacity-70 space-y-0.5 pt-0.5 border-t border-white/10">
                        {st.linkedEvents.map((ev, idx) => (
                          <div key={idx}>[t{ev.tick}] {ev.kind}: {ev.summary}</div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {section === 'cargo_defense' && (() => {
              const co = world.cargoOwnership;
              const pe = world.physicalEconomy;
              const tel = co?.telemetry;
              const lots = (co?.lots ?? []).slice(-18).reverse();
              const cargos = (co?.droppedCargos ?? []).slice(-16).reverse();
              const incs = (co?.defenseIncidents ?? []).slice(-14).reverse();
              const rescues = (co?.rescueEvents ?? []).slice(-12).reverse();
              const fields = pe?.fields ?? [];
              const maturePlots = fields.reduce((acc, f) => acc + f.plots.filter((p) => p.state === 'mature').length, 0);
              const totalPlots = fields.reduce((acc, f) => acc + f.plots.length, 0);
              const inTransitTransfers = (pe?.transfers ?? []).filter((t) => t.status === 'in_transit').length;
              const infectedCount = ((world as unknown as { worldAutonomy?: { fieldInfections?: unknown[] } }).worldAutonomy?.fieldInfections ?? []).length;
              return (
                <div className="space-y-3 text-[10.5px]">
                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#f4e8cd]">Сводка физического цикла, собственности и коллективной обороны</div>
                    <div className="opacity-85">
                      Партий (Lots): {tel?.lotsCreated ?? 0} (переходов: {tel?.lotTransitions ?? 0}) · Подобрано: {tel?.cargoPickedUp ?? 0} ·
                      Брошено: {tel?.cargoDropped ?? 0} · Спрятано: {tel?.cargoHidden ?? 0} · Излишек на поле: {tel?.cargoOverflowOnField ?? 0}
                    </div>
                    <div className="opacity-85">
                      Возвращено по памяти: {tel?.cargoRecoveredByOwner ?? 0} (промахов памяти: {tel?.cargoMemoryMisses ?? 0}) ·
                      Возврат владельцу: {tel?.cargoReturnedToOwner ?? 0} · На склад: {tel?.cargoDeliveredToHub ?? 0} ·
                      Кражи: {tel?.cargoStolen ?? 0} · Присвоения: {tel?.cargoAppropriated ?? 0} · Испортилось: {tel?.cargoSpoiled ?? 0}
                    </div>
                    <div className="opacity-85">
                      Полей: {fields.length} (участков: {totalPlots}, созрело: {maturePlots}, заражено: {infectedCount}) ·
                      Грузов в пути: {inTransitTransfers} · Оборон. инцидентов: {tel?.defenseIncidentsTotal ?? 0} (вступили: {tel?.defenseJoinedCount ?? 0}, отказались: {tel?.defenseRefusedCount ?? 0}) ·
                      Спасений: {tel?.rescueCompletedCount ?? 0}/{tel?.rescueAttemptedCount ?? 0} (отказов: {tel?.rescueRefusedCount ?? 0})
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">Брошенные и найденные грузы (DroppedCargo, {cargos.length})</div>
                    {cargos.length === 0 ? (
                      <div className="opacity-60">Пока нет брошенных грузов на земле.</div>
                    ) : cargos.map((c) => (
                      <div key={c.id} className="p-2 rounded bg-white/[0.02] border border-white/10">
                        <div className="flex justify-between">
                          <span><b className="text-[#f4e8cd]">{c.material}</b> {c.amount} · статус: {c.status}{c.contaminated ? ' · ЗАРАЖЕНО' : ''}</span>
                          <span className="opacity-70">t={c.droppedTick} · ({Math.round(c.pos.x)}, {Math.round(c.pos.z)})</span>
                        </div>
                        <div className="opacity-75 text-[9.5px]">Владелец: {c.originalOwnerId ?? '—'} · Причина: {c.reason}</div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">История партий ресурсов (Resource Lifecycle, {lots.length})</div>
                    {lots.map((l) => (
                      <div key={l.id} className="p-2 rounded bg-white/[0.02] border border-white/10">
                        <div className="flex justify-between">
                          <span><b className="text-[#f4e8cd]">{l.id}</b> · {l.material} {l.amount}/{l.initialAmount} · {l.state} · {l.claimStatus}</span>
                          <span className="opacity-70">переходов: {l.history.length}</span>
                        </div>
                        <div className="opacity-75 text-[9px]">
                          {l.history.slice(-4).map((h) => `[t${h.tick}] ${h.fromState}→${h.toState} (${h.reason})`).join(' · ')}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">Инциденты коллективной обороны ({incs.length})</div>
                    {incs.length === 0 ? (
                      <div className="opacity-60">Оборонительных инцидентов пока нет.</div>
                    ) : incs.map((d) => (
                      <div key={d.id} className="p-2 rounded bg-white/[0.02] border border-white/10">
                        <div className="flex justify-between">
                          <span><b className="text-[#f4e8cd]">{d.hubId}</b> · угроза={d.threatLevel} ({d.threatSpecies}) · {d.status}</span>
                          <span className="opacity-70">t={d.discoveredTick} · гонец={d.messengerOutcome ?? '—'}</span>
                        </div>
                        <div className="opacity-80 text-[9.5px]">
                          Обнаружил: {d.discoveredByNpcId} · Оповещено: {d.informedNpcIds.length} · Решение: {d.chosenOption ?? '—'} ·
                          Присоединилось: {d.joinedNpcIds.length} · Отказалось: {d.refusedNpcIds.length}
                        </div>
                        <div className="opacity-70 text-[9px]">{d.outcomeNote}</div>
                      </div>
                    ))}
                  </div>

                  {rescues.length > 0 && (
                    <div className="space-y-1">
                      <div className="font-semibold text-[#d9c398]">События спасения и прикрытия ({rescues.length})</div>
                      {rescues.map((r) => (
                        <div key={r.id} className="text-[9.5px] opacity-80">
                          [t{r.tick}] {r.rescuerId} → {r.allyId}: {r.decision} ({r.outcome}) — {r.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {section === 'authority_enforcement' && (() => {
              const pa = world.politicsAndArmies as PoliticsAndArmiesState | undefined;
              const interventions = getMilitaryInterventions(world);
              const offices = world.publicOffices ?? [];
              const arrests = [...(world.governance.arrests ?? [])].slice(-18).reverse();
              const se = (world as unknown as { socialEpistemics?: SocialEpistemicsState }).socialEpistemics;
              const socialTraces = (se?.causalTraces ?? []).filter((t) => t.stage === 'justice' || t.stage === 'accusation' || t.stage === 'fear' || t.stage === 'claim').slice(-12).reverse();
              const hubSnapshots = world.hubs.map((h) => ({
                hub: h,
                snap: computeSettlementAuthoritySnapshot(world, h.id),
                suzerainId: pa?.settlements?.[h.id]?.immediateSuzerainId,
              }));
              const firstWithLeader = hubSnapshots.find((x) => x.snap.formalLeaderId && x.snap.leaderAlive);
              const leaderNpc = firstWithLeader ? world.subjects.find((s) => s.id === firstWithLeader.snap.formalLeaderId && s.alive) : undefined;
              const sampleForecast = firstWithLeader && leaderNpc
                ? evaluateLeaderPoliticalOptions(
                    world,
                    leaderNpc,
                    firstWithLeader.hub.id,
                    firstWithLeader.suzerainId && pa
                      ? (pa.settlements[firstWithLeader.hub.id]?.perceivedRivalPower[firstWithLeader.suzerainId] ?? 6) / Math.max(1, pa.settlements[firstWithLeader.hub.id]?.militaryPower ?? 4)
                      : 1.0,
                    ['stay_subordinate', 'secede', 'negotiate', 'strengthen_guard', 'intervene', 'replace_leader'],
                    {
                      localSupport: firstWithLeader.snap.localSupportAvg,
                      guardReadiness: firstWithLeader.snap.enforcementReadiness,
                      legitimacy: firstWithLeader.snap.localLegitimacyAvg,
                      resentment: firstWithLeader.snap.localResentmentAvg,
                      trustInSuzerain: firstWithLeader.snap.localSupportAvg,
                      fearOfSuzerain: firstWithLeader.snap.localFearAvg,
                    },
                  )
                : null;
              return (
                <div className="space-y-2.5 text-[11px]">
                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">1. Формальная и фактическая власть поселений (раздельные оси — без единого бонуса)</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] font-mono-num">
                        <thead>
                          <tr className="text-white/55 border-b border-white/10 text-left">
                            <th className="py-1 pr-2">Поселение</th>
                            <th className="pr-2">Лидер</th>
                            <th className="pr-2">Полномочия (довер.)</th>
                            <th className="pr-2">Стража (своб/всего)</th>
                            <th className="pr-2">Связь</th>
                            <th className="pr-2">Доверие</th>
                            <th className="pr-2">Легитим.</th>
                            <th className="pr-2">Страх</th>
                            <th className="pr-2">Обида</th>
                            <th className="pr-2">Послуш.</th>
                            <th>Отказы/Взятки</th>
                          </tr>
                        </thead>
                        <tbody>
                          {hubSnapshots.map(({ hub, snap, suzerainId }) => (
                            <tr key={hub.id} className="border-b border-white/5 text-white/80">
                              <td className="py-1 pr-2">{hub.name}{suzerainId ? <span className="text-amber-300/80"> → {suzerainId}</span> : null}</td>
                              <td className="pr-2">{snap.leaderAlive ? (snap.leaderDetained ? 'арестован' : 'жив') : 'нет'}</td>
                              <td className="pr-2">{snap.activeDelegationsCount} ({snap.trustedDeputiesCount})</td>
                              <td className="pr-2">{snap.availableGuardsCount}/{snap.totalGuardsCount} (лоял. {Math.round(snap.avgGuardLoyalty * 100)}%)</td>
                              <td className="pr-2">{Math.round(snap.communicationReach * 100)}%</td>
                              <td className="pr-2">{Math.round(snap.localSupportAvg * 100)}%</td>
                              <td className="pr-2">{Math.round(snap.localLegitimacyAvg * 100)}%</td>
                              <td className="pr-2 text-amber-200">{Math.round(snap.localFearAvg * 100)}%</td>
                              <td className="pr-2 text-rose-200">{Math.round(snap.localResentmentAvg * 100)}%</td>
                              <td className="pr-2 text-emerald-200">{Math.round(snap.localComplianceAvg * 100)}%</td>
                              <td>{snap.recentRefusals}/{snap.recentBribesOrAbuses}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">2. Делегирование полномочий ({offices.length})</div>
                      <div className="space-y-0.5 max-h-36 overflow-y-auto text-[10px] font-mono-num">
                        {offices.length === 0 ? (
                          <div className="text-white/50">Активных записей делегирования пока нет</div>
                        ) : (
                          offices.slice(-14).reverse().map((o) => (
                            <div key={o.id} className="border-b border-white/5 pb-0.5 text-white/80">
                              <span className={o.active ? 'text-emerald-300' : 'text-rose-300'}>[{o.delegationStatus ?? (o.active ? 'active' : 'inactive')}]</span>{' '}
                              {o.title} ({o.hubId}) · права: {(o.allowedActions ?? [o.authorityScope]).join(', ')} · вып/отк/зл: {o.ordersExecuted ?? 0}/{o.ordersRefused ?? 0}/{o.abusesCount ?? 0}
                              {o.revocationReason ? <span className="text-rose-200/80"> — {o.revocationReason}</span> : null}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">3. Физическая цепочка стражи ({arrests.length})</div>
                      <div className="space-y-0.5 max-h-36 overflow-y-auto text-[10px] font-mono-num">
                        {arrests.length === 0 ? (
                          <div className="text-white/50">Событий стражи пока нет</div>
                        ) : (
                          arrests.map((a) => (
                            <div key={a.id} className="border-b border-white/5 pb-0.5 text-white/80">
                              <span className="text-amber-300">t={a.startedTick} [{a.status}]</span> {a.reason}
                              {a.observerIds && a.observerIds.length > 0 ? <span className="text-sky-200/80"> · свид.: {a.observerIds.length}</span> : null}
                              {a.failureReason ? <span className="text-rose-300"> · причина срыва: {a.failureReason}</span> : null}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">4. Политические прогнозы лидера (ограниченные знания)</div>
                      {sampleForecast ? (
                        <div className="space-y-0.5 text-[10px] font-mono-num">
                          <div className="text-white/65">Лидер: {leaderNpc?.name} («{firstWithLeader?.hub.name}») → лучший вариант: <span className="text-emerald-200">{sampleForecast.best.labelRu}</span></div>
                          {sampleForecast.forecasts.map((f) => (
                            <div key={f.option} className="border-b border-white/5 pb-0.5 text-white/80">
                              {f.labelRu}: net={f.netScore.toFixed(2)} · успех={Math.round(f.perceivedSuccessProb * 100)}% · риск={Math.round(f.perceivedBacklashRisk * 100)}% · {f.basisRu}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-white/50 text-[10px]">Нет живого лидера для прогноза</div>
                      )}
                    </div>

                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">5. Военные вмешательства ({interventions.length}) &amp; соц. реакция</div>
                      <div className="space-y-0.5 max-h-36 overflow-y-auto text-[10px] font-mono-num">
                        {interventions.map((iv) => (
                          <div key={iv.id} className="border-b border-white/5 pb-0.5 text-amber-200/90">
                            [{iv.status}] {iv.suzerainHubId} → {iv.targetHubId}: {iv.coercionCostNote ?? iv.reason}
                          </div>
                        ))}
                        {socialTraces.map((tr, i) => (
                          <div key={i} className="border-b border-white/5 pb-0.5 text-white/75">
                            <span className="text-sky-300">t={tr.tick} [{tr.stage}]</span> {tr.summaryRu}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'integrated_behavior' && (() => {
              const ib = snap.integratedBehavior;
              const t = ib.telemetry;
              const hitsCount = Math.max(0, t.directionalStrikesTotal - t.directionalMissesTotal);
              return (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2 font-mono-num">
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Физиология &amp; Кровь</div>
                      <div className="text-base font-semibold text-rose-200">{Math.round(ib.physiology.avgBloodVolume * 100)}%</div>
                      <div className="text-[10px] text-white/50">кровот.: {ib.physiology.bleedingCount} · без созн.: {ib.physiology.unconsciousCount} · лёжа: {ib.physiology.proneCount}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Перевязки &amp; Подъём</div>
                      <div className="text-base font-semibold text-emerald-200">{t.bandagesCompleted} / {t.riseSuccessTotal}</div>
                      <div className="text-[10px] text-white/50">падений: {t.fallsTotal} · попыток встать: {t.riseAttemptsTotal} · обмороков: {t.unconsciousTotal}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Направл. Бой &amp; Коллизии</div>
                      <div className="text-base font-semibold text-amber-200">{hitsCount}/{t.directionalStrikesTotal}</div>
                      <div className="text-[10px] text-white/50">промахи: {t.directionalMissesTotal} · случ. цель: {t.incidentalHitsTotal} · окр.: {t.multiAttackerSuppressions}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Намерения &amp; Поиск Оружия</div>
                      <div className="text-base font-semibold text-sky-200">{t.intentRevisionsTotal} / {t.weaponSearchesStarted}</div>
                      <div className="text-[10px] text-white/50">лекарь: {t.postCombatHealerSearches} · месть: {t.postCombatRevengeIntents} · коллиз.: {t.collisionSeparations}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Знакомства &amp; Связи</div>
                      <div className="text-base font-semibold text-indigo-200">{t.introductionsTotal} ({ib.socialNetwork.totalKnownLinks})</div>
                      <div className="text-[10px] text-white/50">память соб.: {ib.socialNetwork.totalMemoryEntries} · расх. свид.: {t.witnessDivergences}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Гордость &amp; Очередь Речи</div>
                      <div className="text-base font-semibold text-amber-100">{t.achievementsShared} / {t.floorInterruptions + t.floorYields + t.groupAddresses}</div>
                      <div className="text-[10px] text-white/50">хваст.: {t.boastBacklashes} · перебив.: {t.floorInterruptions} · уступ.: {t.floorYields}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">1. Intent Inspector (Жизненный цикл намерений RZX)</div>
                      <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] font-mono-num">
                        {ib.intents.length === 0 ? (
                          <div className="text-white/50">Нет активных намерений</div>
                        ) : ib.intents.map((it) => (
                          <div key={it.npcId} className="p-1.5 rounded bg-black/25 border border-white/5">
                            <span className="text-amber-200 font-semibold">{it.npcName}</span> · [{it.lifecycleStatus}] · <span className="text-sky-200">{it.actionKind}</span> · насилие: {it.violenceLevel}
                            <div className="text-white/65">Мотив: {it.originalMotive} | Цель: {it.goal} (попыток: {it.attemptCount}, ревизий: {it.revisionsCount})</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">2. Physiology Inspector (Кровь, Сознание, Поза, Ослабление)</div>
                      <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] font-mono-num">
                        {ib.physiology.samples.length === 0 ? (
                          <div className="text-white/50">Физиология не инициализирована</div>
                        ) : ib.physiology.samples.map((p) => (
                          <div key={p.npcId} className="p-1.5 rounded bg-black/25 border border-white/5 flex flex-wrap justify-between gap-1">
                            <span className="text-amber-200 font-semibold">{p.npcName}</span>
                            <span>{p.bloodVolume < 0 ? 'кровь: н/д (нежить)' : `кровь: ${Math.round(p.bloodVolume * 100)}% (кровот.: ${p.bleedRate})`}</span>
                            <span>созн.: {p.consciousness} · поза: {p.posture}</span>
                            <span className="text-white/60">осл.: {p.weaknessTier} · баланс: {p.balance} · повязка: {p.bandageQuality}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">3. Combat Inspector (Направленные удары, Броня, Лежачие)</div>
                      <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] font-mono-num">
                        {ib.combatIncidents.length === 0 ? (
                          <div className="text-white/50">Боевых инцидентов пока нет</div>
                        ) : ib.combatIncidents.map((ci) => (
                          <div key={ci.id} className="p-1.5 rounded bg-black/25 border border-white/5">
                            <span className="text-amber-300">t={ci.tick}</span> {ci.attackerName} → {ci.defenderName} ({ci.weaponUsed}):{' '}
                            <span className={ci.hit ? 'text-rose-300' : 'text-white/55'}>
                              {ci.hit ? `урон ${ci.damage} (броня -${Math.round(ci.armorMitigated * 100)}%, кровь +${ci.bleedAdded})` : `ПРОМАХ (${ci.missReason})`}
                            </span>
                            <div className="text-white/60">
                              зона: {ci.hitZone} · {ci.causedFall ? 'ПАДЕНИЕ · ' : ''}{ci.defenderWasProne ? 'УДАР ПО ЛЕЖАЧЕМУ · ' : ''}окруж.: {ci.attackerCountOnTarget}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">4. Social Network &amp; Brokerage Inspector (Связи, Знакомства, Мосты)</div>
                      <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] font-mono-num">
                        {ib.socialNetwork.topBrokers.length > 0 && (
                          <div className="pb-1 border-b border-white/10 space-y-0.5">
                            <div className="text-indigo-200 font-semibold">Топ-посредники (Brokerage &amp; Informal Influence):</div>
                            {ib.socialNetwork.topBrokers.map((b) => (
                              <div key={b.npcId} className="text-white/80">
                                {b.npcName}: влияние={b.informalInfluence} · мост={b.bridgeScore} · групп={b.distinctGroupBridges} · штраф лжи={b.credibilityPenalty} · знакомств={b.introductionsMade}
                              </div>
                            ))}
                          </div>
                        )}
                        {ib.socialNetwork.introductions.length === 0 ? (
                          <div className="text-white/50">Социальных знакомств через UCOL пока не зафиксировано</div>
                        ) : ib.socialNetwork.introductions.map((intro) => (
                          <div key={intro.id} className="p-1 rounded bg-black/25 border border-white/5">
                            <span className="text-amber-300">t={intro.tick}</span> [{intro.framing}/{intro.motive}] {intro.summaryRu}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">5. Reputation, Achievements &amp; Pride Inspector</div>
                      <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] font-mono-num">
                        {ib.reputationPride.achievements.length === 0 ? (
                          <div className="text-white/50">Историй о достижениях пока нет</div>
                        ) : ib.reputationPride.achievements.map((a) => (
                          <div key={a.id} className="p-1.5 rounded bg-black/25 border border-white/5">
                            <span className="text-amber-300">t={a.tick}</span> {a.tellerName} о {a.heroName}: «{a.titleRu}»{' '}
                            <span className={a.isObjectiveTruth ? 'text-emerald-300' : 'text-amber-200'}>
                              [{a.isObjectiveTruth ? 'правда' : 'вымысел'}]
                            </span>
                            <div className="text-white/60">гордость: {a.prideCount} · зависть: {a.envyCount} · хваст. раздраж.: {a.boastBacklashCount} (boast={a.boastLevel})</div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">6. Dialogue Floor Inspector (Право слова, Перебивания, Группы)</div>
                      <div className="max-h-44 overflow-y-auto space-y-1 text-[10px] font-mono-num">
                        {ib.dialogueFloor.activeChannels.length > 0 && (
                          <div className="pb-1 border-b border-white/10 space-y-0.5">
                            <div className="text-sky-200 font-semibold">Локальные каналы разговора:</div>
                            {ib.dialogueFloor.activeChannels.map((ch) => (
                              <div key={ch.id} className="text-white/80">
                                {ch.id}: говорит={ch.activeSpeakerName} · ждут={ch.waitingCount} · слушают={ch.listenerCount} · перебив.={ch.interruptedCount} {ch.isGroupAddress ? '· ГРУППА' : ''}
                              </div>
                            ))}
                          </div>
                        )}
                        {ib.dialogueFloor.recentEvents.length === 0 ? (
                          <div className="text-white/50">Актов управления очередью речи пока не зафиксировано</div>
                        ) : ib.dialogueFloor.recentEvents.map((ev, idx) => (
                          <div key={`${ev.tick}-${idx}`} className="p-1 rounded bg-black/25 border border-white/5">
                            <span className="text-amber-300">t={ev.tick}</span> [{ev.kind}] {ev.speakerName}{ev.targetName ? ` → ${ev.targetName}` : ''} (услыш./поняли: {ev.heardCount}/{ev.understoodCount}): {ev.summaryRu}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'intent_search' && (() => {
              const is = snap.intentSearch;
              return (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2 font-mono-num">
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Активных досье</div>
                      <div className="text-base font-semibold text-amber-200">{is.activeDossiersCount}</div>
                      <div className="text-[10px] text-white/50">старт/реш/отм: {is.searchesStarted}/{is.searchesResolved}/{is.searchesAbandoned}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Вопросы UCOL AOE</div>
                      <div className="text-base font-semibold text-sky-200">{is.inquiriesSent} / {is.inquiriesAnswered}</div>
                      <div className="text-[10px] text-white/50">повтор с контекстом: {is.inquiriesReaskedWithNewContext} · поср.: {is.intermediaryChains}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Проводники</div>
                      <div className="text-base font-semibold text-emerald-200">{is.guidanceAccepted} / {is.guidanceRefused}</div>
                      <div className="text-[10px] text-white/50">альт. отход: {is.guidanceDivergedAlternative}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Память мест/людей</div>
                      <div className="text-base font-semibold text-white/90">{is.totalSpatialMemories} ({is.totalProtectedSpatialSlots} защ.)</div>
                      <div className="text-[10px] text-white/50">людей: {is.totalPersonMemories} · маршр.: {is.totalRoutes}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Обман / Ошибки</div>
                      <div className="text-base font-semibold text-rose-200">{is.deceptionsDetected} / {is.misidentificationsOccurred}</div>
                      <div className="text-[10px] text-white/50">исправлено: {is.misidentificationsCorrected} · слухи: {is.rumorSearchInfluences}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-[10px] text-white/55">Расследования стражи</div>
                      <div className="text-base font-semibold text-indigo-200">{is.guardInvestigationsStarted}</div>
                      <div className="text-[10px] text-white/50">незав. версий: {is.guardIndependentVersions} · устар. пров.: {is.staleMemoryChecks}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">1. Поисковые досье и причинная трассировка RZX ({is.activeDossiers.length})</div>
                      <div className="space-y-2 max-h-64 overflow-y-auto text-[10px] font-mono-num">
                        {is.activeDossiers.length === 0 ? (
                          <div className="text-white/50">Поисковых досье пока нет — все NPC используют текущую локальную память</div>
                        ) : (
                          is.activeDossiers.map((d) => (
                            <div key={d.id} className="p-2 rounded bg-black/25 border border-white/10 space-y-1">
                              <div className="flex flex-wrap justify-between gap-1">
                                <span className="text-amber-200 font-semibold">{d.npcName} [{d.category}] · {d.strategy}</span>
                                <span className="text-sky-200">stage={d.stage} · v{d.contextVersion} · prio={d.priority}</span>
                              </div>
                              <div className="text-white/80">Цель: {d.originalIntentRu} ({d.triggerReasonRu})</div>
                              <div className="text-white/60">
                                Гипотез: {d.hypothesesCount} · прот.: {d.contradictionsCount} · опрошено: {d.askedCount} · отказов: {d.refusalsCount} · обманов: {d.deceptionsCount}
                              </div>
                              {d.openGaps.length > 0 && (
                                <div className="text-rose-200/80">Пробелы: {d.openGaps.join(' | ')}</div>
                              )}
                              {d.evaluatedOptions.length > 0 && (
                                <div className="text-emerald-200/80">
                                  RZX-оценка: {d.evaluatedOptions.map((o) => `${o.strategy}=${o.score}`).join(', ')}
                                </div>
                              )}
                              {d.causalTrace.length > 0 && (
                                <div className="border-t border-white/10 pt-1 space-y-0.5 text-white/70">
                                  {d.causalTrace.map((st, idx) => (
                                    <div key={idx}>
                                      <span className="text-sky-300">t={st.tick} [{st.phase}]</span> {st.summaryRu}
                                      {st.chosenReasonRu ? <span className="text-amber-200/80"> — {st.chosenReasonRu}</span> : null}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                        <div className="font-semibold text-[#ffe8b3]">2. Независимое сопровождение и совместный поиск ({is.guidancePairs.length})</div>
                        <div className="space-y-0.5 max-h-28 overflow-y-auto text-[10px] font-mono-num">
                          {is.guidancePairs.length === 0 ? (
                            <div className="text-white/50">Активных пар проводник/следующий пока нет</div>
                          ) : (
                            is.guidancePairs.map((g, idx) => (
                              <div key={`${g.jointPlanId}-${idx}`} className="border-b border-white/5 pb-0.5 text-white/80">
                                <span className="text-emerald-300">[{g.role}/{g.status}]</span> {g.npcName} → «{g.destinationLabel}» · мотив: {g.ownMotiveRu}
                                {g.statusReasonRu ? <span className="text-amber-200/80"> ({g.statusReasonRu})</span> : null}
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                        <div className="font-semibold text-[#ffe8b3]">3. Журнал событий поиска и навигации ({is.recentEvents.length})</div>
                        <div className="space-y-0.5 max-h-36 overflow-y-auto text-[10px] font-mono-num">
                          {is.recentEvents.length === 0 ? (
                            <div className="text-white/50">Событий поиска пока не зафиксировано</div>
                          ) : (
                            is.recentEvents.map((ev, idx) => (
                              <div key={idx} className="border-b border-white/5 pb-0.5 text-white/80">
                                <span className="text-amber-300">t={ev.tick} [{ev.kind}]</span> {ev.summaryRu}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'conflict_origin' && (() => {
              const pe = world.politicalEscalation;
              if (!pe) {
                return (
                  <div className="p-3 rounded bg-white/[0.03] border border-white/10 text-[11px] opacity-75">
                    Данные модуля происхождения конфликтов и политической эскалации ещё не накоплены.
                  </div>
                );
              }
              const tel = pe.telemetry;
              const rels = Object.values(pe.leaderRelations ?? {}).slice(-18).reverse();
              const recs = (pe.conflictRecords ?? []).slice(-24).reverse();
              const msgs = (pe.messages ?? []).slice(-18).reverse();
              const beliefs = Object.entries(pe.hubBeliefs ?? {}).flatMap(([hubId, list]) =>
                list.slice(-3).map((b) => ({ hubId, ...b })),
              ).slice(-16).reverse();
              const cats = Object.entries(tel.conflictsByCategory ?? {});
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Конфликтов всего</div>
                      <div className="font-mono-num text-[#f4e8cd] text-sm">{tel.conflictsRecorded}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">С локального / с полит. слоем</div>
                      <div className="font-mono-num text-[#f4e8cd] text-sm">{tel.conflictsStartedLocal} / {tel.conflictsAcquiredPolitical}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Остановл. переговорами / Война</div>
                      <div className="font-mono-num text-emerald-300 text-sm">{tel.conflictsStoppedByNegotiation} / <span className="text-rose-300">{tel.conflictsEndedInWar}</span></div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Расхожд. памяти / Культ. сбои</div>
                      <div className="font-mono-num text-amber-300 text-sm">{tel.divergentBeliefPairs} / {tel.culturalMisunderstandings}</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#d9c398]">Multi-label категории происхождения конфликтов</div>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {cats.map(([k, v]) => (
                        <span key={k} className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/15 font-mono-num">
                          {k}: <b>{v}</b>
                        </span>
                      ))}
                    </div>
                    <div className="text-[10px] opacity-75">
                      Расколы: {tel.conflictsEndedInSplit} · Мобилизации: {tel.conflictsEndedInMobilization} · Без войны: {tel.conflictsResolvedWithoutWar} · Деэскалаций: {tel.deescalationsWithoutWar}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#d9c398]">Политические гонцы, очереди и рассинхронизация</div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10px] font-mono-num">
                      <span>Отправл.: {tel.messagesSent}</span>
                      <span>Вовремя: {tel.deliveredOnTime}</span>
                      <span>Опоздали: {tel.deliveredLate}</span>
                      <span>Потеряно: {tel.messagesLost}</span>
                      <span>Перехвач.: {tel.messagesIntercepted}</span>
                      <span>Искажено: {tel.messagesDistorted}</span>
                      <span>Частично: {tel.messagesPartial}</span>
                      <span>Не так понято: {tel.messagesMisinterpreted}</span>
                      <span>Без подтв.: {tel.messagesUnconfirmed}</span>
                      <span>Заменено: {tel.messagesSuperseded}</span>
                      <span className="text-amber-300">Смена контекста: {tel.messagesContextChanged}</span>
                      <span className="text-rose-300">Перегруз очередей: {tel.queueOverloadEvents}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">Отношения лидеров (14 осей, {Object.keys(pe.leaderRelations ?? {}).length})</div>
                    <div className="overflow-x-auto max-h-48 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-[10px]">
                        <thead>
                          <tr className="opacity-65 border-b border-white/10">
                            <th className="py-0.5 pr-2">Пара</th>
                            <th className="py-0.5 pr-1">Дов.</th>
                            <th className="py-0.5 pr-1">Уваж.</th>
                            <th className="py-0.5 pr-1">Страх</th>
                            <th className="py-0.5 pr-1">Легит.</th>
                            <th className="py-0.5 pr-1">Подозр.</th>
                            <th className="py-0.5 pr-1">Обида</th>
                            <th className="py-0.5 pr-1">Обяз.</th>
                            <th className="py-0.5">Культ.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rels.map((r) => (
                            <tr key={r.key} className="border-b border-white/5 font-mono-num">
                              <td className="py-0.5 pr-2">{r.fromHubId}→{r.toHubId}</td>
                              <td className="py-0.5 pr-1">{r.trust.toFixed(2)}</td>
                              <td className="py-0.5 pr-1">{r.respect.toFixed(2)}</td>
                              <td className="py-0.5 pr-1">{r.fear.toFixed(2)}</td>
                              <td className="py-0.5 pr-1">{r.legitimacyRecognition.toFixed(2)}</td>
                              <td className="py-0.5 pr-1">{r.suspicion.toFixed(2)}</td>
                              <td className="py-0.5 pr-1">{r.historicalGrudge.toFixed(2)}</td>
                              <td className="py-0.5 pr-1">{r.mutualObligations.toFixed(2)}</td>
                              <td className="py-0.5">{r.culturalAffinity.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">Расхождение коллективной памяти ({beliefs.length})</div>
                    {beliefs.length === 0 ? (
                      <div className="opacity-60 text-[10px]">Спорных убеждений пока нет.</div>
                    ) : beliefs.map((b) => (
                      <div key={b.id} className="p-1.5 rounded bg-white/[0.02] border border-white/10 text-[9.5px]">
                        <b className="text-[#f4e8cd]">{b.hubId}</b> о <b>{b.otherHubId}</b> · статус={b.perceivedStatus} · увер.={Math.round(b.certainty * 100)}% · очевидец={b.originalWitnessAlive ? 'жив' : 'мёртв'} · {b.sourceChannel}
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">Недавние записи происхождения конфликтов ({recs.length})</div>
                    {recs.map((c) => (
                      <div key={c.id} className="p-2 rounded bg-white/[0.02] border border-white/10 space-y-0.5">
                        <div className="flex flex-wrap justify-between gap-1 text-[10px]">
                          <span><b className="text-[#f4e8cd]">[t{c.tick}]</b> {c.hubA ?? '—'} ↔ {c.hubB ?? '—'} · <b>{c.resolution}</b></span>
                          <span className="opacity-75 font-mono-num">{c.categories.join(', ')}</span>
                        </div>
                        <div className="text-[9.5px] opacity-80">{c.immediateReason}</div>
                        <div className="text-[9px] opacity-60">
                          культ. разрыв={c.culturalGap} · задержка={c.infoDelayTicks}т · искаж.={Math.round(c.infoDistortion * 100)}% · мотивы={c.politicalMotives.join('/') || '—'}
                        </div>
                      </div>
                    ))}
                  </div>

                  {msgs.length > 0 && (
                    <div className="space-y-1">
                      <div className="font-semibold text-[#d9c398]">Последние политические послания ({msgs.length})</div>
                      {msgs.slice(0, 12).map((m) => (
                        <div key={m.id} className="text-[9.5px] opacity-80">
                          [t{m.sentTick}] {m.fromHubId}→{m.toHubId} · {m.kind} · <b>{m.status}</b> — {m.notes}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {section === 'economy_ecology' && (() => {
              const audit = computeEconomyBalanceAudit(world);
              const occ = computeOccupationSnapshot(world);
              const fp = getOrInitFoodProcessing(world);
              const orcStats = (world as unknown as { __orcCorpseStats?: { corpsesDiscoveredByOrcs: number; corpsesConsumedByOrcs: number; fleshEatenTotal: number; biomassDeniedToUndead: number; trophiesLooted: number } }).__orcCorpseStats;
              const corpses = world.corpses ?? [];
              const cByState: Record<string, number> = {};
              for (const c of corpses) cByState[c.bodyState] = (cByState[c.bodyState] ?? 0) + 1;
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Собрано / доставлено зерна</div>
                      <div className="font-mono-num text-[#f4e8cd] text-sm">{audit.grainHarvested} / {audit.grainDeliveredToStorage}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">В складах / поле / пути</div>
                      <div className="font-mono-num text-[#f4e8cd] text-sm">{audit.grainInStorage} / {audit.grainOnFieldReady} / {audit.grainInTransit}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Мука / Готовая еда / Съедено</div>
                      <div className="font-mono-num text-emerald-300 text-sm">{audit.flourInProcessing} / {audit.cookedMealsReady} / {fp.totalConsumedMeals}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Расхождение / Автокранов заблок.</div>
                      <div className="font-mono-num text-amber-300 text-sm">{audit.balanceDiscrepancy} / {audit.legacyFaucetsBlocked}</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#d9c398]">Занятость по видам (Labor & Occupation)</div>
                    <table className="w-full text-left border-collapse text-[10px]">
                      <thead>
                        <tr className="opacity-65 border-b border-white/10">
                          <th className="py-0.5 pr-2">Вид</th>
                          <th className="py-0.5 pr-1">Живые</th>
                          <th className="py-0.5 pr-1">Работа</th>
                          <th className="py-0.5 pr-1">Сбор</th>
                          <th className="py-0.5 pr-1">Возка</th>
                          <th className="py-0.5 pr-1">Перераб.</th>
                          <th className="py-0.5 pr-1">Отдых</th>
                          <th className="py-0.5 pr-1">Социум</th>
                          <th className="py-0.5 pr-1">Конфликт</th>
                          <th className="py-0.5">Прочее</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(occ.bySpecies).map(([sp, b]) => (
                          <tr key={sp} className="border-b border-white/5 font-mono-num">
                            <td className="py-0.5 pr-2">{sp}</td>
                            <td className="py-0.5 pr-1">{b.alive}</td>
                            <td className="py-0.5 pr-1">{b.working}</td>
                            <td className="py-0.5 pr-1">{b.gathering}</td>
                            <td className="py-0.5 pr-1">{b.hauling}</td>
                            <td className="py-0.5 pr-1">{b.processing}</td>
                            <td className="py-0.5 pr-1">{b.resting}</td>
                            <td className="py-0.5 pr-1">{b.social}</td>
                            <td className="py-0.5 pr-1">{b.conflicting}</td>
                            <td className="py-0.5">{b.aimlessMoving}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#d9c398]">Экология трупов (Орки vs Нежить, всего тел: {corpses.length})</div>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {Object.entries(cByState).map(([st, cnt]) => (
                        <span key={st} className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/15 font-mono-num">{st}: <b>{cnt}</b></span>
                      ))}
                    </div>
                    <div className="text-[10px] opacity-80">
                      Обнаружено орками: {orcStats?.corpsesDiscoveredByOrcs ?? 0} · Потреблено тел: {orcStats?.corpsesConsumedByOrcs ?? 0} · Съедено плоти: {orcStats?.fleshEatenTotal ?? 0} · Изъято у нежити: {orcStats?.biomassDeniedToUndead ?? 0}
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'social_epistemics' && (() => {
              const se = (world as unknown as { socialEpistemics?: SocialEpistemicsState }).socialEpistemics;
              if (!se) {
                return (
                  <div className="p-3 rounded bg-white/[0.03] border border-white/10 text-[11px] opacity-75">
                    Данные социальной эпистемики, дружбы, страха и правосудия ещё не накоплены.
                  </div>
                );
              }
              const tel = se.telemetry;
              const sampleNpc = world.subjects.find((s) => s.alive);
              const trace = sampleNpc ? getNpcSocialCausalTrace(world, sampleNpc.id) : null;
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Библиотека карточек</div>
                      <div className="font-mono-num text-[#f4e8cd] text-sm">{ALL_SOCIAL_CARDS.length} ({FRIENDSHIP_100_CARDS.length} др / {UNDEAD_FRIENDSHIP_CARDS.length} неж / {ACCUSATION_DEFENSE_CARDS.length} суд)</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Утверждения / пересказы / ложь</div>
                      <div className="font-mono-num text-[#f4e8cd] text-sm">{tel.claimsCreated} / {tel.claimsRetelled} / {tel.liesExposed}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Дела суда / виновн. / оправд. / корр.</div>
                      <div className="font-mono-num text-amber-300 text-sm">{tel.casesOpened} / {tel.verdictsGuilty} / {tel.verdictsAcquitted} / {tel.corruptDecisions}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="opacity-60 text-[10px]">Отпечатки страха / паника / травмы нежити</div>
                      <div className="font-mono-num text-rose-300 text-sm">{tel.fearImprintsCreated} / {tel.collectivePanicEpisodes} / {tel.undeadHazardInjuries}</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 text-[10px] space-y-1">
                    <div className="font-semibold text-[#d9c398]">Дружба, культурные традиции и конфликты совместимости</div>
                    <div>Дружеские действия: {tel.friendshipActions} · Усвоенных традиций: {tel.traditionsLearned} · Конфликтов совместимости: {tel.compatibilityConflicts} · Смертей от жестов нежити: {tel.undeadHazardDeaths}</div>
                    <div>Страх (речь/поведение/среда): {tel.fearPropagatedVerbal} / {tel.fearPropagatedBehavioral} / {tel.fearPropagatedEnvironmental}</div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">Последние судебные дела ({se.cases.length})</div>
                    {se.cases.length === 0 ? (
                      <div className="opacity-60 text-[10px]">Активных судебных дел пока нет.</div>
                    ) : se.cases.slice(-10).reverse().map((c) => (
                      <div key={c.id} className="p-1.5 rounded bg-white/[0.02] border border-white/10 text-[9.5px]">
                        <b>{c.id}</b> · {c.level} · sev={c.objectiveSeverity.toFixed(2)} sal={c.socialSalience.toFixed(2)} · {c.status} · вердикт={c.verdict ?? '—'} · наказание={c.punishment ?? '—'}
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-[#d9c398]">Недавние причинные трассы (Causal Traces, {se.causalTraces.length})</div>
                    {se.causalTraces.slice(-14).reverse().map((t, i) => (
                      <div key={i} className="text-[9.5px] opacity-80">
                        [t{t.tick}] <b>{t.stage}</b> ({t.npcId}): {t.summaryRu}
                      </div>
                    ))}
                  </div>

                  {trace && sampleNpc && (
                    <div className="p-2 rounded bg-white/[0.02] border border-white/10 text-[9.5px]">
                      <b>Инспектор NPC:</b> {sampleNpc.name} ({sampleNpc.id}) · убеждений={trace.beliefs.length} · традиций={trace.traditions.length} · дел={trace.casesInvolved.length} · страх(инд/соц/пан/ист)={trace.fear ? `${trace.fear.individualFear.toFixed(2)}/${trace.fear.socialFear.toFixed(2)}/${trace.fear.collectivePanic.toFixed(2)}/${trace.fear.historicalFear.toFixed(2)}` : '0/0/0/0'}
                    </div>
                  )}
                </div>
              );
            })()}

            {section === 'predictive_cognition' && (() => {
              const ps = ensurePredictiveState(world);
              const t = ps.telemetry;
              const avgDepth = t.totalPredictions > 0 ? (t.depthSum / t.totalPredictions).toFixed(1) : '0.0';
              const avgCost = t.totalPredictions > 0 ? (t.costMsSum / t.totalPredictions).toFixed(3) : '0.000';
              const accuracy = t.confirmedCount + t.refutedCount > 0
                ? Math.round((t.confirmedCount / (t.confirmedCount + t.refutedCount)) * 100)
                : 0;
              const calibErr = t.confidenceErrorCount > 0 ? (t.confidenceErrorSum / t.confidenceErrorCount).toFixed(2) : '—';
              const sampleNpc = world.subjects.find((s) => s.alive && ps.models[s.id]) ?? world.subjects.find((s) => s.alive);
              const insp = sampleNpc ? getNpcPredictiveInspector(world, sampleNpc.id) : null;
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="font-semibold text-[#f4e8cd]">Субъективная реальность, контрфактные ветки и Prediction Error</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-[10px] text-white/60">Прогнозов / Веток</div>
                      <div className="font-semibold text-[#ffe8b3]">{t.totalPredictions} / {t.totalBranches}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-[10px] text-white/60">Ср. глубина / Стоимость</div>
                      <div className="font-semibold text-[#ffe8b3]">{avgDepth} ш. / {avgCost} мс</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-[10px] text-white/60">Точность / Калибровка</div>
                      <div className="font-semibold text-emerald-300">{accuracy}% / err={calibErr}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-[10px] text-white/60">Влияние / Пересмотры</div>
                      <div className="font-semibold text-sky-300">{t.influencedDecisions} / {t.reconsideredActions}</div>
                    </div>
                  </div>
                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#f4e8cd]">Статусы и 6 видов ошибок прогнозирования</div>
                    <div className="text-white/80">
                      Подтвержд.: <b>{t.confirmedCount}</b> | Опровергн.: <b>{t.refutedCount}</b> | Не наблюд.: <b>{t.unobservedCount}</b> | Устарело: <b>{t.staleCount}</b> | Пропусков по бюджету: <b>{t.budgetSkips}</b>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 text-[10px] text-white/75">
                      {Object.entries(t.errorsByKind).map(([k, v]) => (
                        <div key={k} className="px-2 py-1 rounded bg-white/[0.03] border border-white/10">
                          {k}: <b>{v}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                  {insp && insp.model && (
                    <div className="p-2.5 rounded bg-white/[0.03] border border-amber-400/25 space-y-1.5">
                      <div className="font-semibold text-[#ffe8b3]">Пример NPC: {sampleNpc?.name} (фактов: {Object.keys(insp.model.facts).length}, ревизий убежд.: {insp.model.causalBeliefs.revisionCount})</div>
                      <div className="text-[10px] text-white/75">
                        Угроза вооруж. соседа: <b>{insp.model.causalBeliefs.armedNeighborThreatBelief}</b> | Риск голода: <b>{insp.model.causalBeliefs.foodShortageRiskBelief}</b> | Польза кооп.: <b>{insp.model.causalBeliefs.cooperationPayoffBelief}</b> | Сдвиг увер.: <b>{insp.model.causalBeliefs.confidenceBias}</b>
                      </div>
                      {insp.lastTrace.length > 0 && (
                        <div className="text-[10px] text-emerald-200/90 space-y-0.5 border-t border-white/10 pt-1">
                          {insp.lastTrace.map((line, i) => <div key={i}>• {line}</div>)}
                        </div>
                      )}
                      {insp.recentRecords.slice(-3).map((rec) => (
                        <div key={rec.id} className="p-1.5 rounded bg-black/25 border border-white/10 text-[10px]">
                          <div className="text-[#ffe8b3]">[{rec.horizonLevel}/{rec.horizonSteps}ш] {rec.contextKind} → <b>{rec.chosenActionKind}</b> ({rec.status}{rec.errorKind ? ` / ${rec.errorKind}` : ''})</div>
                          <div className="text-white/70">Ветки: {rec.branches.map((b) => `${b.actionKind}:${b.netUtilityForRzx}`).join(' | ')}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {section === 'construction_skills' && (() => {
              const cs = getConstructionSkillsSnapshot(world);
              const t = cs.telemetry;
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="font-semibold text-[#f4e8cd] text-[13px]">
                    25. Автономное строительство, крафт, программируемые навыки и жильё
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">Инструменты / Категории</div>
                      <div className="text-[15px] font-mono-num text-[#ffe8b3]">{cs.toolsCatalogCount} / {cs.toolCategories}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">Каталог зданий (вкл. фракц.)</div>
                      <div className="text-[15px] font-mono-num text-[#ffe8b3]">{cs.buildingsCatalogCount}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">Жильё: занято / всего (своб.)</div>
                      <div className="text-[15px] font-mono-num text-emerald-300">{cs.occupiedHousing} / {cs.totalHousingCap} ({cs.freeHousing})</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">Проектов всего / Пустых зданий</div>
                      <div className="text-[15px] font-mono-num text-sky-300">{cs.projectsTotal} / {cs.idleBuildings}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Выполнено программ / Ошибок</div>
                      <div className="font-mono-num text-[#ffe8b3]">{t.programExecutions} / {t.programFailures}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Передач / Модификаций программ</div>
                      <div className="font-mono-num text-emerald-300">{t.transmissionsAccepted} / {t.programModifications}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Сон / Ремонтов завершено</div>
                      <div className="font-mono-num text-sky-200">{t.sleepSessions} / {t.repairsCompleted}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Износ / Разрушено / Ревизий</div>
                      <div className="font-mono-num text-amber-300">{t.degradedBuildings} / {t.ruinedBuildings} / {t.predictionRevisions}</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#e6d5b0]">Проекты по статусам (банки знаний: {cs.knowledgeBanksCount}, чертежей: {cs.blueprintsCount})</div>
                    <div className="flex flex-wrap gap-2 text-[10px] text-white/80">
                      {Object.entries(cs.projectsByStatus).length === 0 ? (
                        <span className="text-white/45">Пока нет активных или завершённых строительных проектов.</span>
                      ) : (
                        Object.entries(cs.projectsByStatus).map(([st, cnt]) => (
                          <span key={st} className="px-2 py-0.5 rounded bg-black/30 border border-white/15 font-mono-num">
                            {st}: <b>{cnt}</b>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-amber-400/20 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Последние проекты и причинные цепочки</div>
                    {cs.recentProjects.length === 0 ? (
                      <div className="text-[10px] text-white/45">Строительные проекты ещё не запускались в этом прогоне.</div>
                    ) : (
                      cs.recentProjects.map((p) => (
                        <div key={p.id} className="p-2 rounded bg-black/25 border border-white/10 text-[10px] space-y-0.5">
                          <div className="flex flex-wrap justify-between gap-2 text-[#ffe8b3]">
                            <span><b>{p.nameRu}</b> ({p.id})</span>
                            <span className="font-mono-num">{p.status} · {p.progress}%</span>
                          </div>
                          {p.pauseReason && <div className="text-amber-300/90">Пауза: {p.pauseReason}</div>}
                          {p.trace.length > 0 && (
                            <div className="text-emerald-200/85 space-y-0.5 border-t border-white/10 pt-1">
                              {p.trace.slice(-4).map((line, i) => <div key={i}>• {line}</div>)}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            {section === 'material_culture' && (() => {
              const mc = getMaterialCultureSnapshot(world);
              const t = mc.telemetry;
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="font-semibold text-[#f4e8cd] text-[13px]">
                    26. Материальная культура, инвентарь, экипировка, торговля и социальный статус
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">Предметы / Экипировано</div>
                      <div className="text-[15px] font-mono-num text-[#ffe8b3]">{mc.totalItems} / {mc.equippedTotal}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">С сумкой/рюкзаком / Ср. лимит кг</div>
                      <div className="text-[15px] font-mono-num text-emerald-300">{mc.withBackpack} / {mc.avgMaxWeight} кг</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">Золото в обороте / На земле</div>
                      <div className="text-[15px] font-mono-num text-amber-300">{mc.totalGold} / {mc.droppedOnGround}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/55 text-[10px]">Токены RZX / Зависимости / Оценки</div>
                      <div className="text-[15px] font-mono-num text-sky-300">{mc.auditedTokensCount} / {mc.dependencyGraphNodes} / {mc.statusBeliefsCount}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Создано / Экип. / Ремонт (авто)</div>
                      <div className="font-mono-num text-[#ffe8b3]">{t.itemsCreatedByMotivation} / {t.itemsEquippedAuto} / {t.itemsRepairedAuto}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Утеряно / Подобрано / Рассыпано</div>
                      <div className="font-mono-num text-amber-200">{t.itemsDropped} / {t.itemsRecovered} / {t.containerSpills}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Сделки: предл. / зав. / откл.</div>
                      <div className="font-mono-num text-emerald-300">{t.tradesProposed} / {t.tradesCompleted} / {t.tradesRejected}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.03] border border-white/10">
                      <div className="text-white/55 text-[10px]">Оборот золота / Бартер / Расх. статуса</div>
                      <div className="font-mono-num text-sky-200">{t.goldTransferredTotal} / {t.barterCompleted} / {t.statusDivergences}</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#e6d5b0]">Жизненный цикл предметов</div>
                    <div className="flex flex-wrap gap-2 text-[10px] text-white/80">
                      {Object.entries(mc.byLifecycle).map(([st, cnt]) => (
                        <span key={st} className="px-2 py-0.5 rounded bg-black/30 border border-white/15 font-mono-num">
                          {st}: <b>{cnt}</b>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-amber-400/20 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Последние причинные цепочки (RZX → потребность → действие → итог)</div>
                    {mc.recentTraces.length === 0 ? (
                      <div className="text-[10px] text-white/45">Материальных действий пока не зафиксировано.</div>
                    ) : (
                      mc.recentTraces.map((tr, i) => (
                        <div key={i} className="p-2 rounded bg-black/25 border border-white/10 text-[10px] space-y-0.5">
                          <div className="text-[#ffe8b3]">[t{tr.tick}] {tr.actorId} · {tr.rzxSummary}</div>
                          <div className="text-white/75">Потребность: {tr.perceivedNeedRu} | Альтернативы: {tr.alternativesRu}</div>
                          <div className="text-emerald-200/85">→ {tr.selectedActionRu} ({tr.validationRu}) → {tr.outcomeRu}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            {section === 'reconciliation' && (() => {
              const rec = runProjectReconciliation(world);
              const badgeCls = (st: ReconciliationStatus) => {
                if (st === 'FUNCTIONAL_VERIFIED') return 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200';
                if (st === 'PARTIALLY_IMPLEMENTED') return 'bg-amber-500/20 border-amber-400/40 text-amber-200';
                if (st === 'DATA_DEFINED' || st === 'CONNECTED_UNVERIFIED') return 'bg-sky-500/20 border-sky-400/40 text-sky-200';
                return 'bg-rose-500/20 border-rose-400/40 text-rose-200';
              };
              const passedChecks = rec.integrityChecks.filter((c) => c.ok).length;
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#f4e8cd] text-[13px]">
                      27. Сводная реконструкция, целостность и визуальный аудит проекта
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-mono-num ${rec.allCriticalChecksPassed ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200' : 'bg-rose-500/20 border-rose-400/40 text-rose-200'}`}>
                      {rec.allCriticalChecksPassed ? 'CRITICAL OK' : 'CRITICAL FAIL'} · {passedChecks}/{rec.integrityChecks.length}
                    </span>
                  </div>

                  <div className="p-2 rounded bg-white/[0.04] border border-white/10 text-white/85">
                    {rec.summaryRu}
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-6 gap-1.5 text-[10px]">
                    {Object.entries(rec.statusCounts).map(([st, cnt]) => (
                      <div key={st} className={`p-1.5 rounded border font-mono-num ${badgeCls(st as ReconciliationStatus)}`}>
                        <div className="truncate opacity-80">{st}</div>
                        <div className="text-[14px] font-semibold">{cnt}</div>
                      </div>
                    ))}
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Автоматические живые проверки целостности</div>
                    <div className="space-y-1">
                      {rec.integrityChecks.map((chk) => (
                        <div key={chk.id} className="p-1.5 rounded bg-black/25 border border-white/10 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-mono-num ${chk.ok ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200' : 'bg-rose-500/20 border-rose-400/40 text-rose-200'}`}>
                              {chk.ok ? 'PASS' : 'FAIL'}
                            </span>
                            <span className="text-white/85">{chk.labelRu}</span>
                          </div>
                          <span className="font-mono-num text-[10px] text-amber-200">{chk.measured}</span>
                          {chk.details.length > 0 && (
                            <div className="w-full text-[9.5px] text-rose-300 font-mono-num pl-12">
                              {chk.details.join(' | ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Канонический реестр сущностей (live counts)</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] border-collapse">
                        <thead>
                          <tr className="text-white/55 border-b border-white/10 text-left">
                            <th className="py-1 pr-2">Сущность</th>
                            <th className="py-1 pr-2">Модуль</th>
                            <th className="py-1 pr-2">Live</th>
                            <th className="py-1 pr-2">Статус</th>
                            <th className="py-1">Примечание</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rec.entities.map((e) => (
                            <tr key={e.entity} className="border-b border-white/[0.05]">
                              <td className="py-1 pr-2 text-white/90 font-medium">{e.entity}</td>
                              <td className="py-1 pr-2 font-mono-num text-white/60">{e.sourceModule}</td>
                              <td className="py-1 pr-2 font-mono-num text-amber-200">
                                {e.liveCount}{e.catalogCount !== undefined ? ` / ${e.catalogCount}` : ''}
                              </td>
                              <td className="py-1 pr-2">
                                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono-num ${badgeCls(e.status)}`}>{e.status}</span>
                              </td>
                              <td className="py-1 text-white/70">{e.noteRu}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Реестр причинно-следственных цепочек</div>
                    <div className="space-y-1">
                      {rec.chains.map((ch) => (
                        <div key={ch.id} className="p-1.5 rounded bg-black/25 border border-white/10 space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-white/90 font-medium">{ch.chainRu}</span>
                            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono-num ${badgeCls(ch.status)}`}>{ch.status}</span>
                          </div>
                          <div className="text-[9.5px] text-white/55 font-mono-num">{ch.modules} · {ch.liveEvidence}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Визуальный реестр (Three.js engine.ts)</div>
                    <div className="space-y-1">
                      {rec.visuals.map((v) => (
                        <div key={v.entityRu} className="p-1.5 rounded bg-black/25 border border-white/10 space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-white/90 font-medium">{v.entityRu}</span>
                            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono-num ${badgeCls(v.status)}`}>{v.status} ({v.liveSyncedCount})</span>
                          </div>
                          <div className="text-[9.5px] text-white/60 font-mono-num">{v.rendererKey} ← {v.sourceState}</div>
                          <div className="text-[9.5px] text-amber-100/80">{v.gapRu}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Шкала зрелости подсистем (L0–L7 · итеративное углубление)</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] border-collapse">
                        <thead>
                          <tr className="text-white/55 border-b border-white/10 text-left">
                            <th className="py-1 pr-2">ID</th>
                            <th className="py-1 pr-2">Система</th>
                            <th className="py-1 pr-2">Переход</th>
                            <th className="py-1 pr-2">Доказательства</th>
                            <th className="py-1">Следующее углубление</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rec.maturityRegistry.map((m) => (
                            <tr key={m.id} className="border-b border-white/[0.05]">
                              <td className="py-1 pr-2 font-mono-num text-amber-200">{m.id}</td>
                              <td className="py-1 pr-2 text-white/90">{m.systemRu}</td>
                              <td className="py-1 pr-2 font-mono-num text-emerald-300">{m.prevLevel} → {m.level}</td>
                              <td className="py-1 pr-2 font-mono-num text-white/65">{m.evidenceRu}</td>
                              <td className="py-1 text-white/70">{m.openGapRu}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Реестр актуальности визуализации (Iteration 3 · анти-фейк аудит)</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] border-collapse">
                        <thead>
                          <tr className="text-white/55 border-b border-white/10 text-left">
                            <th className="py-1 pr-2">ID</th>
                            <th className="py-1 pr-2">Объект</th>
                            <th className="py-1 pr-2">Категория</th>
                            <th className="py-1 pr-2">Модуль</th>
                            <th className="py-1">Статус и действие</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rec.visualRelevanceRegistry.map((v) => (
                            <tr key={v.id} className="border-b border-white/[0.05]">
                              <td className="py-1 pr-2 font-mono-num text-amber-200">{v.id}</td>
                              <td className="py-1 pr-2 text-white/90">{v.objectRu}</td>
                              <td className="py-1 pr-2 font-mono-num text-sky-300">{v.category}</td>
                              <td className="py-1 pr-2 font-mono-num text-white/55">{v.modulePath}</td>
                              <td className="py-1 text-white/75">{v.actionTakenRu}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Трассировка требований (все 9 предыдущих отчётов + текущий аудит)</div>
                    <div className="space-y-1">
                      {rec.requirements.map((req) => (
                        <div key={req.reportFile} className="p-1.5 rounded bg-black/25 border border-white/10 space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-white/90 font-medium">{req.requirementRu}</span>
                            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono-num ${badgeCls(req.status)}`}>{req.status}</span>
                          </div>
                          <div className="text-[9.5px] text-white/55 font-mono-num">{req.reportFile} → {req.implementationPaths}</div>
                          <div className="text-[9.5px] text-white/75">{req.honestNoteRu}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'coevolution' && (() => {
              const snap = buildLiveCoEvolutionSnapshot(world);
              const totalPeaks = Math.max(1, snap.tokenStats.reduce((a, t) => a + t.peaks, 0));
              const totalModes = Math.max(1, Object.values(snap.modeOccupancy).reduce((a, b) => a + b, 0));
              const handleSwitchProfile = (pid: CoEvolutionProfileId) => {
                setActiveCoEvolutionProfile(world, pid);
                onWorldMutated?.();
                onNotify?.(`Профиль коэволюции RZX переключён на: ${pid}`);
              };
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#f4e8cd] text-[13px]">
                      28. Психологическое пространство RZX и коэволюция репертуара карточек
                    </div>
                    <span className="px-2 py-0.5 rounded border text-[10px] font-mono-num bg-emerald-500/20 border-emerald-400/40 text-emerald-200">
                      {snap.activeProfileLabelRu} · tick {snap.tick}
                    </span>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Переключатель профиля / мгновенный откат</div>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-1.5">
                      {snap.profiles.map((p) => {
                        const active = p.id === snap.activeProfileId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleSwitchProfile(p.id)}
                            className={`text-left p-1.5 rounded border cursor-pointer transition ${active ? 'bg-amber-500/25 border-amber-400/70 text-[#fff3d1]' : 'bg-black/25 border-white/10 text-white/75 hover:bg-white/[0.07]'}`}
                          >
                            <div className="font-semibold text-[10px]">{p.labelRu}</div>
                            <div className="text-[9px] text-white/55 mt-0.5">{p.descriptionRu}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 text-[10px] font-mono-num">
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Живые NPC / сигнатуры</div>
                      <div className="text-[14px] text-amber-200">{snap.livingCount} / {snap.uniqueStateSigs}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Переходы режимов (уник/всего)</div>
                      <div className="text-[14px] text-emerald-200">{snap.uniqueModeTransitions} / {snap.totalModeTransitions}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Мосты Card→RZX (прим/сдвиги)</div>
                      <div className="text-[14px] text-sky-200">{snap.bridgeApplications} / {snap.bridgeModeShifts}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">PFC ингибирование (live)</div>
                      <div className="text-[14px] text-rose-200">{snap.pfcInhibitedLive}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Уникальных карточек</div>
                      <div className="text-[14px] text-white/90">{snap.uniqueCardsExecuted}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Энтропия (bits)</div>
                      <div className="text-[14px] text-white/90">{snap.entropyBits.toFixed(2)}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Индекс HHI</div>
                      <div className="text-[14px] text-white/90">{snap.hhi.toFixed(4)}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Repeat rate</div>
                      <div className="text-[14px] text-white/90">{(snap.repeatRate * 100).toFixed(1)}%</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">Распределение 7 режимов RZX (live)</div>
                      {Object.entries(snap.modeOccupancy).sort((a, b) => b[1] - a[1]).map(([mode, cnt]) => (
                        <div key={mode} className="flex items-center justify-between text-[10px] font-mono-num">
                          <span className="text-white/80">{mode}</span>
                          <span className="text-amber-200">{cnt} ({((cnt / totalModes) * 100).toFixed(1)}%)</span>
                        </div>
                      ))}
                    </div>
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">Категории исполненных карточек (live)</div>
                      {Object.keys(snap.categoryCounts).length === 0 ? (
                        <div className="text-white/50 text-[10px]">Пока нет исполненных карточек.</div>
                      ) : (
                        Object.entries(snap.categoryCounts).sort((a, b) => b[1] - a[1]).map(([cat, cnt]) => (
                          <div key={cat} className="flex items-center justify-between text-[10px] font-mono-num">
                            <span className="text-white/80">{cat}</span>
                            <span className="text-emerald-200">{cnt}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">8 резонансных токенов (min / avg / max / пики)</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] border-collapse font-mono-num">
                        <thead>
                          <tr className="text-white/55 border-b border-white/10 text-left">
                            <th className="py-1 pr-2">Токен</th>
                            <th className="py-1 pr-2">Min</th>
                            <th className="py-1 pr-2">Avg</th>
                            <th className="py-1 pr-2">Max</th>
                            <th className="py-1">Пики</th>
                          </tr>
                        </thead>
                        <tbody>
                          {snap.tokenStats.map((t) => (
                            <tr key={t.id} className="border-b border-white/[0.05]">
                              <td className="py-1 pr-2 text-white/85">{t.id}</td>
                              <td className="py-1 pr-2 text-white/65">{t.min.toFixed(3)}</td>
                              <td className="py-1 pr-2 text-amber-200">{t.avg.toFixed(3)}</td>
                              <td className="py-1 pr-2 text-white/65">{t.max.toFixed(3)}</td>
                              <td className="py-1 text-emerald-200">{t.peaks} ({((t.peaks / totalPeaks) * 100).toFixed(1)}%)</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Скаляры Limbic / PFC / DialecticField (live)</div>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-1.5 text-[10px] font-mono-num">
                      {snap.scalarStats.map((s) => (
                        <div key={s.key} className="p-1.5 rounded bg-black/25 border border-white/10">
                          <div className="text-white/55">{s.key}</div>
                          <div className="text-amber-200">{s.avg.toFixed(3)}</div>
                          <div className="text-[9px] text-white/50">[{s.min.toFixed(2)}..{s.max.toFixed(2)}]</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">Топ переходов режимов</div>
                      {snap.topTransitions.length === 0 ? (
                        <div className="text-white/50 text-[10px]">Переходы ещё не зафиксированы.</div>
                      ) : (
                        snap.topTransitions.map((tr) => (
                          <div key={tr.pair} className="flex items-center justify-between text-[10px] font-mono-num">
                            <span className="text-white/80">{tr.pair}</span>
                            <span className="text-sky-200">{tr.count}</span>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">Топ карточек-мостов (сдвиги / новые сигнатуры)</div>
                      {snap.topBridgeCards.length === 0 ? (
                        <div className="text-white/50 text-[10px]">Мосты ещё не вызывались.</div>
                      ) : (
                        snap.topBridgeCards.map((bc) => (
                          <div key={bc.cardId} className="flex items-center justify-between text-[10px] font-mono-num">
                            <span className="text-white/80">{bc.cardId}</span>
                            <span className="text-emerald-200">{bc.transitions} / +{bc.newSigs}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Верифицированные абляции I0–I4 (5 сидов × 160 тиков)</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] border-collapse font-mono-num">
                        <thead>
                          <tr className="text-white/55 border-b border-white/10 text-left">
                            <th className="py-1 pr-2">Профиль</th>
                            <th className="py-1 pr-2">Сигнатуры (avg/seed)</th>
                            <th className="py-1 pr-2">Переходы (уник/всего)</th>
                            <th className="py-1 pr-2">Мосты</th>
                            <th className="py-1 pr-2">PFC inhib</th>
                            <th className="py-1 pr-2">προλεκτ%</th>
                            <th className="py-1 pr-2">Катег.</th>
                            <th className="py-1 pr-2">HHI</th>
                            <th className="py-1">Ent</th>
                          </tr>
                        </thead>
                        <tbody>
                          {VERIFIED_COEVOLUTION_BENCHMARKS.map((b) => {
                            const proPct = ((b.dominantTokenPeaks['προλεκτικη-κοινοτητα-υφης'] ?? 0) / Math.max(1, b.totalObs)) * 100;
                            return (
                              <tr key={b.profileId} className="border-b border-white/[0.05]">
                                <td className="py-1 pr-2 text-white/90 font-sans">{b.labelRu}</td>
                                <td className="py-1 pr-2 text-amber-200">{b.uniqueStateSigs} ({b.avgSigsPerSeed})</td>
                                <td className="py-1 pr-2 text-emerald-200">{b.uniqueModeTransitions}/{b.totalModeTransitions}</td>
                                <td className="py-1 pr-2 text-sky-200">{b.bridgeModeShifts}</td>
                                <td className="py-1 pr-2 text-rose-200">{b.pfcInhibitedCount}</td>
                                <td className="py-1 pr-2 text-white/75">{proPct.toFixed(1)}%</td>
                                <td className="py-1 pr-2 text-emerald-200">{b.categoriesCount}/9</td>
                                <td className="py-1 pr-2 text-white/70">{b.hhi.toFixed(4)}</td>
                                <td className="py-1 text-white/70">{b.entropyBits.toFixed(2)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">Независимые held-out сиды [55123, 88421] × 160 тиков</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[10px] border-collapse font-mono-num">
                        <thead>
                          <tr className="text-white/55 border-b border-white/10 text-left">
                            <th className="py-1 pr-2">Профиль</th>
                            <th className="py-1 pr-2">Сигнатуры</th>
                            <th className="py-1 pr-2">Переходы</th>
                            <th className="py-1 pr-2">Мосты</th>
                            <th className="py-1 pr-2">PFC inhib</th>
                            <th className="py-1 pr-2">προλεκτ%</th>
                            <th className="py-1">Катег.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {VERIFIED_HELDOUT_COMPARISON.map((h) => (
                            <tr key={h.profileId} className="border-b border-white/[0.05]">
                              <td className="py-1 pr-2 text-white/90">{h.profileId}</td>
                              <td className="py-1 pr-2 text-amber-200">{h.uniqueStateSigs} [{h.perSeedSigs.join(', ')}]</td>
                              <td className="py-1 pr-2 text-emerald-200">{h.uniqueModeTransitions}/{h.totalModeTransitions}</td>
                              <td className="py-1 pr-2 text-sky-200">{h.bridgeModeShifts}</td>
                              <td className="py-1 pr-2 text-rose-200">{h.pfcInhibitedCount}/{h.pfcChecks}</td>
                              <td className="py-1 pr-2 text-white/75">{h.prolektikiPeakPct.toFixed(1)}%</td>
                              <td className="py-1 text-emerald-200">{h.categoriesCount}/9</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'predictive_integration' && (() => {
              const ps = buildPredictiveIntegrationSnapshot(world);
              const t = ps.telemetry;
              const mc = (() => {
                try { return getMaterialCultureSnapshot(world); } catch { return null; }
              })();
              const handleSwitch = (pid: PredictiveIntegrationProfileId) => {
                setPredictiveIntegrationProfile(world, pid);
                onWorldMutated?.();
                onNotify?.(`Профиль интеграции RZX переключён на: ${pid}`);
              };
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[#f4e8cd] text-[13px]">
                      29. Предиктивная мотивация, восприятие, задачи, движение и физическая логистика
                    </div>
                    <span className="px-2 py-0.5 rounded border text-[10px] font-mono-num bg-emerald-500/20 border-emerald-400/40 text-emerald-200">
                      {ps.profileLabelRu}
                    </span>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1.5">
                    <div className="font-semibold text-[#ffe8b3]">6-позиционный переключатель абляции (мгновенный откат)</div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-1.5">
                      {ps.profiles.map((p) => {
                        const active = p.id === ps.profileId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleSwitch(p.id)}
                            className={`text-left p-1.5 rounded border cursor-pointer transition text-[10px] ${active ? 'bg-amber-500/25 border-amber-400/70 text-[#fff3d1]' : 'bg-black/25 border-white/10 text-white/75 hover:bg-white/[0.07]'}`}
                          >
                            {p.labelRu}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 text-[10px] font-mono-num">
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Оценки Desir×Conf</div>
                      <div className="text-[14px] text-amber-200">{t.evaluations}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Соц. сигналы (вып/интерпр/расх)</div>
                      <div className="text-[14px] text-sky-200">{t.socialSignalsEmitted}/{t.socialSignalsInterpreted}/{t.socialDivergentInterpretations}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Задачи (пауза/возвр/отказ)</div>
                      <div className="text-[14px] text-emerald-200">{t.tasksSuspended}/{t.tasksResumed}/{t.tasksAbandoned}</div>
                    </div>
                    <div className="p-2 rounded bg-black/25 border border-white/10">
                      <div className="text-white/55">Утечки заблокир. / Ремонт руин</div>
                      <div className="text-[14px] text-rose-200">{t.omniLeaksBlocked} / {t.ruinRepairsExecuted}</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#ffe8b3]">1. Predictive Motivation Inspector (Desirability × Confidence → 4 направления)</div>
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono-num text-white/80">
                      {Object.entries(t.directionCounts).map(([dir, cnt]) => (
                        <span key={dir} className="px-1.5 py-0.5 rounded bg-black/30 border border-white/10">{dir}: {cnt}</span>
                      ))}
                    </div>
                    <div className="overflow-x-auto max-h-40">
                      <table className="w-full text-[9.5px] border-collapse font-mono-num">
                        <thead><tr className="text-white/50 border-b border-white/10 text-left">
                          <th className="py-1 pr-2">NPC</th><th className="py-1 pr-2">Действие</th><th className="py-1 pr-2">Desir</th><th className="py-1 pr-2">Conf</th><th className="py-1 pr-2">Направление</th><th className="py-1">Реакция</th>
                        </tr></thead>
                        <tbody>
                          {ps.motivations.map((m, i) => (
                            <tr key={`${m.npcId}-${i}`} className="border-b border-white/[0.04]">
                              <td className="py-0.5 pr-2 text-white/80">{m.npcId}</td>
                              <td className="py-0.5 pr-2 text-white/70">{m.subjectAction}</td>
                              <td className="py-0.5 pr-2 text-amber-200">{m.desirability.toFixed(2)}</td>
                              <td className="py-0.5 pr-2 text-sky-200">{m.confidence.toFixed(2)}</td>
                              <td className="py-0.5 pr-2 text-emerald-200">{m.direction}</td>
                              <td className="py-0.5 text-white/70 font-sans">{m.selectedReaction}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">2. Perception Inspector (direct / memory)</div>
                      <div className="space-y-0.5 max-h-36 overflow-y-auto text-[10px] font-mono-num">
                        {ps.perceptionSamples.map((p) => (
                          <div key={p.npcId} className="flex justify-between">
                            <span className="text-white/80">{p.npcId}</span>
                            <span className="text-sky-200">dir:{p.directCount} mem:{p.memoryCount} conf:{p.avgConfidence.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">3. Task Continuity Inspector</div>
                      <div className="space-y-0.5 max-h-36 overflow-y-auto text-[10px] font-mono-num">
                        {ps.taskSamples.map((tk) => (
                          <div key={tk.npcId} className="flex justify-between gap-2">
                            <span className="text-white/80">{tk.npcId}: {tk.active ?? '—'}</span>
                            <span className="text-emerald-200">susp:{tk.suspendedCount} res:{tk.resumed} ab:{tk.abandoned}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#ffe8b3]">4. Movement Inspector (вес, скорость, расход энергии)</div>
                    <div className="overflow-x-auto max-h-36">
                      <table className="w-full text-[9.5px] border-collapse font-mono-num">
                        <thead><tr className="text-white/50 border-b border-white/10 text-left">
                          <th className="py-1 pr-2">NPC</th><th className="py-1 pr-2">Скорость</th><th className="py-1 pr-2">Груз/кап.</th><th className="py-1 pr-2">Расход</th><th className="py-1">Причина</th>
                        </tr></thead>
                        <tbody>
                          {ps.movementSamples.map((mv) => (
                            <tr key={mv.npcId} className="border-b border-white/[0.04]">
                              <td className="py-0.5 pr-2 text-white/80">{mv.npcId}</td>
                              <td className="py-0.5 pr-2 text-amber-200">{mv.effectiveSpeed.toFixed(2)}</td>
                              <td className="py-0.5 pr-2 text-sky-200">{mv.carriedWeight.toFixed(1)}/{mv.effectiveCapacity}</td>
                              <td className="py-0.5 pr-2 text-rose-200">{mv.energyDrainPerTick.toFixed(4)}</td>
                              <td className="py-0.5 text-white/65 font-sans">{mv.speedReasonRu}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">5. Physical Action & Occupancy Inspector</div>
                      <div className="text-[10px] font-mono-num text-white/80">
                        Очереди: ожидание={t.queueWaits}, уход={t.queueLeaves} · Ремонт руин={t.ruinRepairsExecuted}
                      </div>
                      <div className="text-[10px] font-mono-num text-white/70">
                        Стратегии добычи: free={t.acquisitionChoices.free} buy={t.acquisitionChoices.buy} craft={t.acquisitionChoices.craft} steal={t.acquisitionChoices.steal} force={t.acquisitionChoices.force} (смен={t.acquisitionSwitches})
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">6. Logistics & Trade Carrier Inspector</div>
                      <div className="text-[10px] font-mono-num text-white/80">
                        Назначено перевозчиков сделок: {t.tradeCarriersAssigned}
                      </div>
                      {mc && (
                        <div className="text-[10px] font-mono-num text-white/70">
                          Сделки: completed={mc.telemetry.tradesCompleted} delayed={mc.telemetry.tradesDelayedDelivery} rejected={mc.telemetry.tradesRejected}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'civilization_recon' && (() => {
              const cv = buildCivilizationReconstructionSnapshot(world);
              return (
                <div className="space-y-3 text-[11px]">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/50 text-[10px]">Население</div>
                      <div className="text-base font-bold text-[#ffe8b3] font-mono-num">{cv.population.totalAlive}</div>
                      <div className="text-[9.5px] text-white/60">присутств.: {cv.population.byCategory.present} · вне дома: {cv.population.byCategory.away}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/50 text-[10px]">Поселения</div>
                      <div className="text-base font-bold text-emerald-300 font-mono-num">{cv.settlements.active} акт.</div>
                      <div className="text-[9.5px] text-white/60">заброш.: {cv.settlements.abandoned} · архив: {cv.settlements.archivedCount}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/50 text-[10px]">Экспедиции</div>
                      <div className="text-base font-bold text-sky-300 font-mono-num">{cv.expeditions.launched} / {cv.expeditions.proposed}</div>
                      <div className="text-[9.5px] text-white/60">в пути: {cv.expeditions.traveling} · отказов: {cv.expeditions.refused}</div>
                    </div>
                    <div className="p-2 rounded bg-white/[0.04] border border-white/10">
                      <div className="text-white/50 text-[10px]">Оружие / Броня</div>
                      <div className="text-base font-bold text-amber-300 font-mono-num">{cv.materialCulture.weaponsEquipped}/{cv.materialCulture.weaponsOwned}</div>
                      <div className="text-[9.5px] text-white/60">кузниц: {cv.materialCulture.smithies} · броня: {cv.materialCulture.armorEquipped}/{cv.materialCulture.armorOwned}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">1. Population &amp; Age Stages</div>
                      <div className="text-[10px] font-mono-num text-white/75">
                        дети/подростки: {cv.population.byAgeStage.child + cv.population.byAgeStage.adolescent} · взросл.: {cv.population.byAgeStage.young_adult + cv.population.byAgeStage.adult} · стар.: {cv.population.byAgeStage.elder + cv.population.byAgeStage.old}
                      </div>
                      <div className="text-[10px] font-mono-num text-white/60">
                        переселенцы: {cv.population.byCategory.settler} · displaced: {cv.population.byCategory.displaced} · независ.: {cv.population.byCategory.independent} · в экспедиц.: {cv.population.byCategory.expedition_member}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">2. Settlements &amp; Infrastructure</div>
                      <div className="text-[10px] font-mono-num text-white/75">
                        основано: {cv.settlements.foundedTotal} · заселено заново: {cv.settlements.recolonizedTotal} · ремонт: {cv.settlements.infraRepairs} · разборка: {cv.settlements.infraDismantles}
                      </div>
                      <div className="text-[10px] font-mono-num text-white/60">
                        WA обслуж.: {cv.settlements.waMaintained} · демонтаж: {cv.settlements.waDemolished}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">3. Economy &amp; Communication Relays</div>
                      <div className="text-[10px] font-mono-num text-white/75">
                        зерно: {cv.economy.grainHarvested}/{cv.economy.grainDelivered} · крафтов: {cv.economy.craftsCompleted} · сделок: {cv.economy.trades}
                      </div>
                      <div className="text-[10px] font-mono-num text-white/60">
                        гонцы: {cv.communication.relayDelivered}/{cv.communication.relaySent} · искаж.: {cv.communication.relayDistorted} · отказы: {cv.communication.relayRefused} · потери: {cv.communication.relayLost}
                      </div>
                    </div>
                    <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                      <div className="font-semibold text-[#ffe8b3]">4. Health, Combat &amp; Treatment</div>
                      <div className="text-[10px] font-mono-num text-white/75">
                        травмы: {cv.healthAndCombat.localizedInjuries} · ушибы: {cv.healthAndCombat.unarmedBruises} · криты: {cv.healthAndCombat.weaponCriticalHits} · броня: {cv.healthAndCombat.armorMitigatedHits}
                      </div>
                      <div className="text-[10px] font-mono-num text-white/60">
                        реген.: {cv.healthAndCombat.naturalRecoveries} · нежить: {cv.healthAndCombat.undeadRepairs} · лечение: {cv.healthAndCombat.treatmentsCompleted}/{cv.healthAndCombat.treatmentsProposed}
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 space-y-1">
                    <div className="font-semibold text-[#ffe8b3]">5. Причины отказов экспедиций &amp; RZX Causal Trace</div>
                    <div className="text-[10px] font-mono-num text-rose-200/80">
                      {Object.entries(cv.expeditions.rejectionReasons).length === 0
                        ? 'нет отказов'
                        : Object.entries(cv.expeditions.rejectionReasons).map(([k, v]) => `${k}: ${v}`).join(' · ')}
                    </div>
                    <div className="space-y-0.5 max-h-40 overflow-y-auto text-[10px] font-mono-num mt-1">
                      {cv.recentTraces.map((tr, idx) => (
                        <div key={idx} className="text-white/75 border-b border-white/5 pb-0.5">
                          <span className="text-amber-300">t={tr.tick} [{tr.domain}]</span> {tr.stimulus} → {tr.decision} → <span className="text-emerald-200">{tr.outcome}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {section === 'export' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#f4e8cd]">Единый полный экспорт и отдельные категории</div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleExport('master')}
                      className="px-3 py-1.5 rounded bg-amber-600/35 hover:bg-amber-600/50 border border-amber-400/60 flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-[#fff1d0]"
                    >
                      <Download className="w-3.5 h-3.5" /> EXPORT FULL MASTER AUDIT (.TXT)
                    </button>
                    <button type="button" onClick={handleCopyFull} className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/15 border border-white/20 flex items-center gap-1 cursor-pointer text-[11px]">
                      <Copy className="w-3.5 h-3.5" /> Копировать
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {REPORT_FORMATS.filter(([fmt]) => fmt !== 'master').map(([fmt, label]) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => handleExport(fmt)}
                      className="p-2.5 rounded bg-white/[0.04] hover:bg-amber-600/20 border border-white/15 flex items-center justify-between cursor-pointer text-[11px]"
                    >
                      <span>{label}</span>
                      <Download className="w-3.5 h-3.5 text-[#d98a36]" />
                    </button>
                  ))}
                </div>
                <div className="p-2.5 rounded bg-sky-950/25 border border-sky-400/30 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-sky-200">AI-to-AI Forensic Audit (RZX_AI_FORENSIC_DOSSIER + 16 JSON)</div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={handleExportForensicDossier}
                        className="px-2.5 py-1 rounded bg-sky-600/35 hover:bg-sky-600/50 border border-sky-400/50 flex items-center gap-1 cursor-pointer text-[10px] font-semibold text-sky-50"
                      >
                        <Download className="w-3 h-3" /> RZX_AI_FORENSIC_DOSSIER (.MD)
                      </button>
                      <button
                        type="button"
                        onClick={handleExportForensicJsonBundle}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 border border-white/25 flex items-center gap-1 cursor-pointer text-[10px] font-semibold"
                      >
                        <Download className="w-3 h-3" /> Все 16 JSON (.JSON)
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {FORENSIC_JSON_FILENAMES.map((fname) => (
                      <button
                        key={fname}
                        type="button"
                        onClick={() => handleExportSingleForensicJson(fname)}
                        className="px-1.5 py-0.5 rounded bg-white/[0.05] hover:bg-sky-500/25 border border-white/15 text-[9.5px] font-mono-num cursor-pointer"
                      >
                        {fname}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 text-[10px] space-y-1">
                  <div className="font-semibold text-[#e6d5b0]">EXPORT COMPLETENESS MANIFEST (полный состав Master Export)</div>
                  <div className="overflow-x-auto max-h-56 overflow-y-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="opacity-65 border-b border-white/10">
                          <th className="py-0.5 pr-2">Категория</th>
                          <th className="py-0.5 pr-2">В источн.</th>
                          <th className="py-0.5 pr-2">Экспорт</th>
                          <th className="py-0.5 pr-2">Пропущ.</th>
                          <th className="py-0.5">Статус</th>
                        </tr>
                      </thead>
                      <tbody>
                        {exportManifest.map((m) => (
                          <tr key={m.category} className="border-b border-white/5">
                            <td className="py-0.5 pr-2">{m.category}</td>
                            <td className="py-0.5 pr-2 font-mono-num">{m.sourceCount}</td>
                            <td className="py-0.5 pr-2 font-mono-num">{m.exportedCount}</td>
                            <td className="py-0.5 pr-2 font-mono-num">{m.skippedCount}</td>
                            <td className={`py-0.5 ${m.status === 'COMPLETE' ? 'text-emerald-300' : 'text-amber-300'}`}>{m.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                {run.manualInterventions.length > 0 && (
                  <div className="p-2.5 rounded bg-white/[0.03] border border-white/10 text-[10px] space-y-0.5">
                    <div className="font-semibold">Журнал ручных вмешательств прогона:</div>
                    {run.manualInterventions.map((mi, i) => <div key={i}>• [t{mi.tick}] {mi.note}</div>)}
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
