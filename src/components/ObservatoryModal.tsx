import React, { useMemo, useState } from 'react';
import { Activity, Camera, Copy, Download, RefreshCw, X } from 'lucide-react';
import type { SpeciesId, WorldState } from '../sim/types';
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
  | 'export';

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
                {filteredNpcs.slice(page * pageSize, (page + 1) * pageSize).map((s) => (
                  <div key={s.id} className="p-2 rounded bg-white/[0.03] border border-white/10 flex justify-between text-[10px]">
                    <span><b className="text-[#f4e8cd]">{s.name}</b> ({s.species}, {s.alive ? 'жив' : 'мёртв'}) · LOD={s.cognitionLod} · {s.rzx.sharedIntent.actionKind}</span>
                    <span>E:{Math.round(s.energy * 100)}% H:{Math.round(s.hydration * 100)}% F:{Math.round(s.fatigue * 100)}% I:{Math.round(s.integrity * 100)}%</span>
                  </div>
                ))}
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
