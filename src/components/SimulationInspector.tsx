import React, { useState } from 'react';
import { Download, LocateFixed, Volume2, X } from 'lucide-react';
import { RESONANT_TOKEN_GLOSS, RESONANT_TOKEN_IDS, type AblationConfig, type Subject, type WeatherKind, type WorldMetrics, type WorldState } from '../sim/types';
import { exportChronicleJson } from '../sim/world';
import { SPECIES_BIOLOGY, SPECIES_IDS } from '../sim/multifaction';
import { MetaSyntaxGraph } from './MetaSyntaxGraph';
import { localTts } from '../audio/localTts';
import {
  ensureRelationalCommState,
  getNpcInformationTrace,
  traceMessageLineage,
} from '../sim/relationalCommunication';
import {
  ERA_SYSTEM_REGISTRY,
  ensureEraState,
  evaluateCollectiveLinkages,
  evaluatePossibilityIntersection,
  traceCausalChain,
} from '../sim/eraIntegration';

interface SimulationInspectorProps {
  world: WorldState;
  metrics: WorldMetrics;
  selectedSubjectId: string | null;
  onSelectSubject: (id: string) => void;
  onFocusSubject: (subject: Subject) => void;
  onOpenMandate: (subjectId: string) => void;
  onPerturb: (patch: Partial<AblationConfig>, label: string) => void;
  onResetBaseline: () => void;
  onClose: () => void;
  muted: boolean;
}

type InspectorTab = 'subject' | 'info' | 'causal' | 'clusters' | 'experiments';

export const SimulationInspector: React.FC<SimulationInspectorProps> = ({
  world,
  metrics,
  selectedSubjectId,
  onSelectSubject,
  onFocusSubject,
  onOpenMandate,
  onPerturb,
  onResetBaseline,
  onClose,
  muted,
}) => {
  const [tab, setTab] = useState<InspectorTab>('subject');
  const [causalFilter, setCausalFilter] = useState<string>('all');
  const [causalQuery, setCausalQuery] = useState<string>('');
  const [causalView, setCausalView] = useState<'chronicle' | 'fields' | 'chains' | 'links' | 'registry'>('chronicle');
  const [possibilityGoal, setPossibilityGoal] = useState<'build_mill' | 'trade_expedition' | 'cleanse_field' | 'military_march'>('trade_expedition');
  const [selectedEraNodeId, setSelectedEraNodeId] = useState<string | null>(null);
  const [selectedTraceMsgId, setSelectedTraceMsgId] = useState<string | null>(null);
  const activeSubject: Subject =
    world.subjects.find((s) => s.id === selectedSubjectId) ?? world.subjects[0];
  const activeHomeName = world.hubs.find((h) => h.id === activeSubject.homeHubId)?.name ?? activeSubject.homeHubId;
  const activeFaction = (world.factions ?? []).find((f) => f.id === activeSubject.factionId);
  const isSubjectControllable = !activeFaction || activeFaction.control === 'player';
  const ledHubName = world.hubs.find((h) => h.leaderId === activeSubject.id)?.name;
  const pilotedTransportName = activeSubject.pilotingTransportId
    ? (world.carts.find((c) => c.id === activeSubject.pilotingTransportId)?.name ??
        (world.barges ?? []).find((b) => b.id === activeSubject.pilotingTransportId)?.name)
    : undefined;

  const speakUtterance = () => {
    localTts.setMuted(muted);
    localTts.speak({
      speakerId: activeSubject.id,
      text: activeSubject.rzx.lastUtterance,
      lang: 'ru',
      pitch: activeSubject.rzx.voicePitch,
      rate: activeSubject.rzx.voiceRate,
      priority: 'urgent',
    });
  };

  const handleExportChronicle = () => {
    try {
      const json = exportChronicleJson(world);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rzx-world-chronicle-day${world.day}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore download failure in restricted iframe contexts
    }
  };

  const baseline = world.baselineMetrics;

  return (
    <aside
      className="fixed top-0 right-0 bottom-0 z-30 w-full sm:w-[410px] flex flex-col pointer-events-auto shadow-2xl"
      style={{
        backgroundColor: 'rgba(20, 22, 18, 0.985)',
        borderLeft: '1px solid var(--border-strong)',
        color: 'var(--ink-primary)',
      }}
      aria-label="Инспектор симуляции"
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ borderBottom: '1px solid var(--border-stone)' }}
      >
        <div>
          <h2 className="font-display text-base tracking-wide">Инспектор симуляции</h2>
          <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            Диагностика только для чтения · тик <span className="font-mono-num">{world.tick}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть инспектор"
          className="p-1.5 rounded cursor-pointer hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div
        className="grid grid-cols-5 gap-1 px-2.5 py-2 text-[11px]"
        style={{ borderBottom: '1px solid var(--border-stone)', backgroundColor: 'rgba(14,16,13,0.4)' }}
        role="tablist"
      >
        {(
          [
            ['subject', 'Субъект'],
            ['info', 'Речь'],
            ['causal', 'Причины'],
            ['clusters', 'Структуры'],
            ['experiments', 'Опыты'],
          ] as Array<[InspectorTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className="py-1.5 px-1.5 rounded font-medium cursor-pointer whitespace-nowrap transition-colors"
            style={{
              backgroundColor: tab === id ? 'rgba(217,138,54,0.22)' : 'transparent',
              color: tab === id ? '#f4e8cd' : 'var(--ink-secondary)',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 overflow-y-auto rzx-scroll p-4 space-y-4 text-xs">
        {tab === 'subject' && (
          <>
            <div className="flex items-center gap-2">
              <select
                aria-label="Выбрать субъекта"
                value={activeSubject.id}
                onChange={(e) => onSelectSubject(e.target.value)}
                className="flex-1 px-2.5 py-2 rounded text-xs"
                style={{
                  backgroundColor: 'rgba(14,16,13,0.9)',
                  border: '1px solid var(--border-stone)',
                  color: 'var(--ink-primary)',
                }}
              >
                {world.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.observedTendency})
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Найти субъекта в долине"
                title="Найти в долине"
                onClick={() => onFocusSubject(activeSubject)}
                className="p-2 rounded cursor-pointer shrink-0"
                style={{ border: '1px solid var(--border-stone)', color: '#ede4d0' }}
              >
                <LocateFixed className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenMandate(activeSubject.id)}
                disabled={!isSubjectControllable}
                title={isSubjectControllable ? 'Передать поручение' : 'Субъект принадлежит неподконтрольной фракции'}
                className="px-3 py-2 rounded font-medium cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ backgroundColor: 'var(--accent-amber)', color: '#171612' }}
              >
                Поручение
              </button>
            </div>

            {/* Subject summary */}
            <div className="space-y-1.5 pb-3" style={{ borderBottom: '1px solid var(--border-stone)' }}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-[#ede4d0]">{activeSubject.name}</span>
                <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  {activeSubject.observedTendency} · полный RZX (без LOD)
                </span>
              </div>
              {activeSubject.scheduler && (
                <div
                  className="rounded px-2 py-1 text-[10px] font-mono-num flex flex-wrap gap-x-2.5 gap-y-0.5"
                  style={{ backgroundColor: 'rgba(14,16,13,0.6)', border: '1px solid rgba(200,180,138,0.14)', color: '#a89f8b' }}
                >
                  <span>фаза: {activeSubject.scheduler.phaseOffset}</span>
                  <span>сост.: {activeSubject.scheduler.behaviorState}</span>
                  <span>след. RZX: т.{activeSubject.scheduler.nextFullUpdateTick}</span>
                  <span>событ.: {activeSubject.pendingEvents?.length ?? 0}</span>
                  {activeSubject.cardScheduler && (
                    <span>карта: {activeSubject.cardScheduler.status} (до т.{activeSubject.cardScheduler.mandatorySelectDueTick})</span>
                  )}
                </div>
              )}
              <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                Дом: <span className="text-[#ede4d0]">{activeHomeName}</span>
                {(activeSubject.migrations ?? 0) > 0 ? ` · переселений: ${activeSubject.migrations}` : ''}
                {(activeSubject.influence ?? 0) > 0 ? (
                  <span>
                    {' '}
                    · влияние: <span className="font-mono-num text-[#d98a36]">{(activeSubject.influence ?? 0).toFixed(1)}</span>
                  </span>
                ) : null}
              </div>
              {activeSubject.species && (
                <div
                  className="rounded p-2 text-[10.5px] space-y-1"
                  style={{ backgroundColor: 'rgba(14,16,13,0.68)', border: '1px solid rgba(200,180,138,0.16)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold" style={{ color: SPECIES_BIOLOGY[activeSubject.species].tintHex }}>
                      Вид: {SPECIES_BIOLOGY[activeSubject.species].nameRu}
                    </span>
                    <span className="font-mono-num text-[#c8b48a]">
                      {activeSubject.biology
                        ? `HP ${activeSubject.biology.hp}/${activeSubject.biology.maxHp} · ${
                            SPECIES_BIOLOGY[activeSubject.species].canAge
                              ? `${Math.floor(activeSubject.biology.ageYears)}/${activeSubject.biology.lifespanYears} л.`
                              : 'не стареет'
                          }`
                        : ''}
                    </span>
                  </div>
                  {!SPECIES_BIOLOGY[activeSubject.species].usesRegularHunger && activeSubject.biology && (
                    <div className="text-[#a3c8c2]">
                      Поддержание корпуса: {Math.round(activeSubject.biology.maintenance * 100)}% (без обычного голода)
                      {activeSubject.biology.isRestored ? ' · восстановлен' : ''}
                      {activeSubject.biology.convertedFromSpecies
                        ? ` · обращён (${SPECIES_BIOLOGY[activeSubject.biology.convertedFromSpecies].nameRu})`
                        : ''}
                    </div>
                  )}
                  {activeSubject.culture && (
                    <div className="text-[#ede4d0]/80">
                      Культура:{' '}
                      {SPECIES_IDS.filter((sp) => (activeSubject.culture!.weights[sp] ?? 0) >= 0.08)
                        .map((sp) => `${SPECIES_BIOLOGY[sp].nameRu} ${Math.round((activeSubject.culture!.weights[sp] ?? 0) * 100)}%`)
                        .join(' · ')}
                      {' · сопр. '}
                      {Math.round(activeSubject.culture.resistance * 100)}%
                    </div>
                  )}
                </div>
              )}
              {activeFaction && (
                <div className="text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num" style={{ color: 'var(--ink-secondary)' }}>
                  <span className="inline-flex items-center gap-1 font-sans">
                    <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: activeFaction.color }} />
                    <span className="text-[#ede4d0]">{activeFaction.name}</span>
                    <span style={{ color: activeFaction.control === 'autonomous' ? '#e07a66' : '#82966a' }}>
                      ({activeFaction.control === 'autonomous' ? 'автон.' : 'союз'})
                    </span>
                  </span>
                  <span>лояльн. {Math.round((activeSubject.loyalty ?? 0.75) * 100)}%</span>
                  <span>агр. {Math.round((activeSubject.aggression ?? 0.18) * 100)}%</span>
                  {(activeSubject.kills ?? 0) > 0 ? (
                    <span style={{ color: '#ef7a6c' }}>побед {activeSubject.kills}</span>
                  ) : null}
                </div>
              )}
              {(ledHubName || pilotedTransportName || activeSubject.activeConceptId || activeSubject.pendingMigrationHubId) && (
                <div className="text-[10px] pt-0.5 flex flex-wrap gap-x-2" style={{ color: '#d9b56a' }}>
                  {ledHubName && <span>Лидер «{ledHubName}»</span>}
                  {pilotedTransportName && <span style={{ color: '#9bc4d1' }}>Управляет: {pilotedTransportName}</span>}
                  {activeSubject.activeConceptId && (
                    <span style={{ color: '#b7c79a' }}>Язык: {activeSubject.activeConceptId}</span>
                  )}
                  {activeSubject.pendingMigrationHubId && (
                    <span style={{ color: '#e0b88f' }}>
                      Переход → {world.hubs.find((h) => h.id === activeSubject.pendingMigrationHubId)?.name ?? activeSubject.pendingMigrationHubId}
                    </span>
                  )}
                </div>
              )}
              {(activeSubject.deeds?.length ?? 0) > 0 && (
                <div className="text-[10px] pt-0.5 leading-snug" style={{ color: '#c8b48a' }}>
                  Деяния: {activeSubject.deeds!.slice(-3).reverse().join(' · ')}
                </div>
              )}
              {(activeSubject.isGuard || activeSubject.detainedUntilTick || activeSubject.lastActionCardId || (activeSubject.actionCardRepertoire?.length ?? 0) > 0 || Object.keys(activeSubject.decreeKnowledge ?? {}).length > 0) && (
                <div className="text-[10px] pt-1 space-y-1" style={{ color: '#c9b896' }}>
                  <div className="flex flex-wrap gap-x-2">
                    {activeSubject.isGuard && <span style={{ color: '#9bc4d1' }}>Стражник</span>}
                    {activeSubject.detainedUntilTick && activeSubject.detainedUntilTick > world.tick && (
                      <span style={{ color: '#ef7a6c' }}>Под стражей до т.{activeSubject.detainedUntilTick}</span>
                    )}
                    {(activeSubject.actionCardRepertoire?.length ?? 0) > 0 && (
                      <span className="font-mono-num">Репертуар: {activeSubject.actionCardRepertoire!.length} карт</span>
                    )}
                    {activeSubject.lastActionCardCombo ? (
                      <span style={{ color: '#d9b56a' }}>Комбо: {activeSubject.lastActionCardCombo}</span>
                    ) : activeSubject.lastActionCardId ? (
                      <span style={{ color: '#b7c79a' }}>Карта: {activeSubject.lastActionCardId}</span>
                    ) : null}
                  </div>
                  {Object.keys(activeSubject.decreeKnowledge ?? {}).length > 0 && (
                    <div className="rounded p-1.5 space-y-0.5 font-mono-num text-[9.5px]" style={{ backgroundColor: 'rgba(10,12,10,0.6)', border: '1px solid rgba(200,180,138,0.18)' }}>
                      <div style={{ color: 'var(--ink-muted)' }}>Субъективные знания указов ({Object.keys(activeSubject.decreeKnowledge!).length}):</div>
                      {Object.values(activeSubject.decreeKnowledge!).slice(-4).reverse().map((k) => {
                        const stRu = k.believedStatus === 'active' ? 'действ.' : k.believedStatus === 'revoked' ? 'отменён' : k.believedStatus === 'contested' ? 'спор' : 'неясен';
                        const srcRu = k.sourceType === 'document' ? 'грамота' : k.sourceType === 'courier' ? 'гонец' : k.sourceType === 'rumor' ? 'слух' : k.sourceType === 'witness' ? 'очевидец' : 'набл.';
                        return (
                          <div key={k.decreeId} className="flex items-center justify-between gap-2">
                            <span className="truncate">№{k.rememberedNumber} «{k.rememberedTitle}»</span>
                            <span className="shrink-0" style={{ color: k.believedStatus === 'contested' ? '#e59a87' : k.believedStatus === 'revoked' ? '#b7ad98' : '#b7c79a' }}>
                              {stRu} · {srcRu} · {Math.round(k.confidence * 100)}%
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {(() => {
                    const recentOb = (world.governance?.obligations ?? []).filter((o) => o.subjectId === activeSubject.id).slice(-1)[0];
                    if (!recentOb) return null;
                    return (
                      <div className="text-[9.5px] leading-snug" style={{ color: '#d9b56a' }}>
                        Реакция на №{world.governance?.decrees.find((d) => d.id === recentOb.decreeId)?.number ?? '?'}: {recentOb.reactionLabel ?? recentOb.deviationClass}
                      </div>
                    );
                  })()}
                </div>
              )}
              <div className="grid grid-cols-4 gap-2 pt-1 font-mono-num text-[11px]">
                <div>
                  <div style={{ color: 'var(--ink-muted)' }}>Энергия</div>
                  <div>{Math.round(activeSubject.energy * 100)}%</div>
                </div>
                <div>
                  <div style={{ color: 'var(--ink-muted)' }}>Вода</div>
                  <div>{Math.round(activeSubject.hydration * 100)}%</div>
                </div>
                <div>
                  <div style={{ color: 'var(--ink-muted)' }}>Усталость</div>
                  <div>{Math.round(activeSubject.fatigue * 100)}%</div>
                </div>
                <div>
                  <div style={{ color: 'var(--ink-muted)' }}>Тепло</div>
                  <div>{Math.round(activeSubject.warmth * 100)}%</div>
                </div>
              </div>
            </div>

            {/* Procedural speech & TTS */}
            <div className="space-y-1.5 pb-3" style={{ borderBottom: '1px solid var(--border-stone)' }}>
              <div className="flex items-center justify-between">
                <span className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  Процедурная речь (SharedIntent)
                </span>
                <button
                  type="button"
                  onClick={speakUtterance}
                  disabled={muted}
                  aria-label="Озвучить реплику"
                  className="flex items-center gap-1 px-2 py-1 rounded cursor-pointer disabled:opacity-40"
                  style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-primary)' }}
                >
                  <Volume2 className="w-3 h-3" />
                  <span>Озвучить</span>
                </button>
              </div>
              <p className="italic leading-relaxed text-[13px] text-[#f0e6d0]">
                «{activeSubject.rzx.lastUtterance}»
              </p>
              <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                Намерение: {activeSubject.rzx.sharedIntent.goal} · жест: {activeSubject.rzx.sharedIntent.gesture}
              </div>
            </div>

            {/* RZX Mode & Operators */}
            <div className="space-y-2 pb-3" style={{ borderBottom: '1px solid var(--border-stone)' }}>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--ink-secondary)' }}>Режим RZX</span>
                <span className="font-mono-num text-[#d98a36]">{activeSubject.rzx.mode}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span style={{ color: 'var(--ink-secondary)' }}>Операторы</span>
                <span className="font-mono-num text-[#ede4d0]">
                  {activeSubject.rzx.activeOperators.join(' · ') || '—'}
                </span>
              </div>
              <MetaSyntaxGraph nodes={activeSubject.rzx.metaSyntax} />
            </div>

            {/* 8 Greek ResonantToken Anchors */}
            <div className="space-y-2 pb-3" style={{ borderBottom: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                ResonantToken якоря (8)
              </div>
              {RESONANT_TOKEN_IDS.map((id) => {
                const t = activeSubject.rzx.tokens[id];
                return (
                  <div key={id} className="space-y-0.5">
                    <div className="flex justify-between gap-2 text-[11px]">
                      <span className="truncate" title={id} style={{ color: 'var(--ink-primary)' }}>
                        {RESONANT_TOKEN_GLOSS[id]}
                      </span>
                      <span className="font-mono-num shrink-0" style={{ color: 'var(--ink-muted)' }}>
                        {t.activation.toFixed(2)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-sm overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.round(t.activation * 100)}%`,
                          backgroundColor: t.activation > 0.65 ? '#d98a36' : '#82966a',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Reconstructive Memory Traces */}
            <div className="space-y-2 pb-3" style={{ borderBottom: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Память субъекта ({activeSubject.memories.length})
              </div>
              <div className="space-y-1.5">
                {[...activeSubject.memories].reverse().slice(0, 6).map((m) => (
                  <div
                    key={m.id}
                    className="p-2 rounded text-[11px] leading-snug"
                    style={{ backgroundColor: 'rgba(14,16,13,0.65)', border: '1px solid rgba(200,180,138,0.1)' }}
                  >
                    <div>{m.summary}</div>
                    <div className="mt-1 font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                      {m.channel} · перескок {m.hopCount} · увер. {Math.round(m.confidence * 100)}%
                      {m.mutated ? ' · искажено' : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Asymmetric Relations */}
            <div className="space-y-1.5">
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Асимметричные отношения
              </div>
              {Object.values(activeSubject.relations)
                .slice(0, 6)
                .map((rel) => {
                  const other = world.subjects.find((s) => s.id === rel.targetId);
                  if (!other) return null;
                  return (
                    <button
                      key={rel.targetId}
                      type="button"
                      onClick={() => onSelectSubject(other.id)}
                      className="w-full flex items-center justify-between text-[11px] font-mono-num py-0.5 px-1 -mx-1 rounded hover:bg-white/5 cursor-pointer text-left"
                    >
                      <span className="font-sans text-[#ede4d0] underline decoration-white/20">{other.name}</span>
                      <span style={{ color: 'var(--ink-muted)' }}>
                        дов. {Math.round(rel.trust * 100)}% · остор. {Math.round(rel.wariness * 100)}% · {rel.sharedEvents} соб.
                      </span>
                    </button>
                  );
                })}
            </div>
          </>
        )}

        {tab === 'causal' && (() => {
          const era = ensureEraState(world);
          const inter = evaluatePossibilityIntersection(world, {
            actionGoal: possibilityGoal,
            npcId: activeSubject.id,
            hubId: activeSubject.homeHubId,
          });
          const chain = selectedEraNodeId ? traceCausalChain(world, selectedEraNodeId) : null;
          const otherHubs = world.hubs.filter((h) => h.id !== activeSubject.homeHubId).slice(0, 4);
          return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-5 gap-1 text-[10px]">
              {(
                [
                  ['chronicle', 'Летопись'],
                  ['fields', 'Поля'],
                  ['chains', 'Цепи'],
                  ['links', 'Связи'],
                  ['registry', 'Реестр'],
                ] as Array<[typeof causalView, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCausalView(id)}
                  className="py-1 rounded cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: causalView === id ? 'rgba(92,158,122,0.28)' : 'rgba(14,16,13,0.75)',
                    border: '1px solid var(--border-stone)',
                    color: causalView === id ? '#d7f2e3' : 'var(--ink-muted)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {causalView === 'fields' && (
              <div className="space-y-2">
                <select
                  aria-label="Цель проверки полей возможностей"
                  value={possibilityGoal}
                  onChange={(e) => setPossibilityGoal(e.target.value as typeof possibilityGoal)}
                  className="w-full px-2 py-1.5 rounded text-[11px]"
                  style={{ backgroundColor: 'rgba(14,16,13,0.9)', border: '1px solid var(--border-stone)', color: 'var(--ink-primary)' }}
                >
                  <option value="trade_expedition">Торговая экспедиция</option>
                  <option value="build_mill">Строительство мельницы</option>
                  <option value="cleanse_field">Очистка заражённого поля</option>
                  <option value="military_march">Военный переход</option>
                </select>
                <div className="p-2.5 rounded space-y-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                  <div className="flex justify-between text-[11px] font-semibold">
                    <span>{activeSubject.name} · {activeHomeName}</span>
                    <span className={inter.objectivePossible ? 'text-emerald-300' : 'text-amber-300'}>
                      {inter.objectivePossible ? 'физ. открыто' : 'блок'}
                    </span>
                  </div>
                  <div className="text-[10px] opacity-85">Субъект. осознание: {inter.subjectivelyKnown ? 'да' : 'нет (не знает / не обучен)'}</div>
                  <div className="text-[10px] opacity-85">Физич.: поля {inter.physical.activeFieldsCount}, зараж. {inter.physical.infectedFieldsCount}, дороги {inter.physical.passableRoads}</div>
                  <div className="text-[10px] opacity-85">Биолог.: энергия {Math.round(inter.biological.energyLevel * 100)}%, устал. {Math.round(inter.biological.fatigueLevel * 100)}%, труд={inter.biological.canWork ? 'да' : 'нет'}</div>
                  <div className="text-[10px] opacity-85">Информ.: убежд. {inter.informational.knownBeliefsCount}, мемы {inter.informational.acquiredMemesCount}, вода {inter.informational.knownWaterSourcesCount}</div>
                  {inter.missingDependencies.length > 0 && (
                    <div className="text-[10px] text-amber-300 pt-1 border-t border-white/10">
                      Недостаёт: {inter.missingDependencies.join(' · ')}
                    </div>
                  )}
                  <div className="text-[10px] opacity-75 italic">{inter.rzxNote}</div>
                </div>
              </div>
            )}

            {causalView === 'chains' && (
              <div className="space-y-2">
                <div className="p-2 rounded text-[10px] grid grid-cols-2 gap-x-2 gap-y-0.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                  <span>Переходов ERA:</span><span className="text-right">{era.telemetry.transitionsRecorded}</span>
                  <span>Отказы / нехватка зав.:</span><span className="text-right">{era.telemetry.failedTransitions} / {era.telemetry.missingDependencyBlocks}</span>
                  <span>Проверки полей:</span><span className="text-right">{era.telemetry.possibilityChecks}</span>
                  <span>Артефакты после смерти:</span><span className="text-right">{era.telemetry.artifactsSurvivedCarrierDeath}</span>
                </div>
                {chain?.node && (
                  <div className="p-2 rounded space-y-1 text-[10px]" style={{ backgroundColor: 'rgba(92,158,122,0.1)', border: '1px solid rgba(92,158,122,0.35)' }}>
                    <div className="flex justify-between font-semibold">
                      <span>Цепочка {chain.node.id}</span>
                      <button type="button" onClick={() => setSelectedEraNodeId(null)} className="cursor-pointer opacity-70">скрыть</button>
                    </div>
                    <div>Предки: {chain.ancestors.map((a) => a.summaryRu).join(' → ') || 'исходное событие'}</div>
                    <div>Текущее: {chain.node.summaryRu}</div>
                    <div>Следствия: {chain.descendants.map((d) => d.summaryRu).join(' · ') || 'пока нет'}</div>
                  </div>
                )}
                <div className="space-y-1 max-h-64 overflow-y-auto rzx-scroll pr-1">
                  {era.transitions.slice(-14).reverse().map((tr) => (
                    <button
                      key={tr.id}
                      type="button"
                      onClick={() => setSelectedEraNodeId(tr.id)}
                      className="w-full text-left p-2 rounded cursor-pointer hover:bg-white/5"
                      style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                    >
                      <div className="flex justify-between text-[10px] opacity-75">
                        <span>{tr.direction}</span>
                        <span>t{tr.tick} · {tr.outcome}</span>
                      </div>
                      <div className="text-[11px] mt-0.5">{tr.summaryRu}</div>
                      <div className="text-[10px] opacity-65">{tr.sourceSystem} → {tr.targetSystem}</div>
                    </button>
                  ))}
                  {era.transitions.length === 0 && (
                    <div className="text-[11px] opacity-60">Межмирные переходы пока не зафиксированы.</div>
                  )}
                </div>
              </div>
            )}

            {causalView === 'links' && (
              <div className="space-y-1.5">
                <div className="text-[11px] opacity-80">6-мерная связанность для {activeHomeName}:</div>
                {otherHubs.map((oh) => {
                  const vec = evaluateCollectiveLinkages(world, activeSubject.homeHubId, oh.id);
                  return (
                    <div key={oh.id} className="p-2 rounded space-y-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                      <div className="text-[11px] font-semibold text-[#f4e8cd]">{oh.name}</div>
                      <div className="text-[10px] opacity-85">{vec.summaryRu}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {causalView === 'registry' && (
              <div className="space-y-1.5 max-h-96 overflow-y-auto rzx-scroll pr-1">
                {ERA_SYSTEM_REGISTRY.map((sys) => (
                  <div key={sys.id} className="p-2 rounded space-y-0.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                    <div className="flex justify-between text-[10px]">
                      <span className="font-semibold text-[#f4e8cd]">{sys.id} ({sys.worldDomain})</span>
                      <span className={sys.status === 'integrated' ? 'text-emerald-300' : 'text-amber-300'}>{sys.status}</span>
                    </div>
                    <div className="text-[10px] opacity-75">{sys.modulePath} · {sys.updateCadence}</div>
                    <div className="text-[10px] opacity-85">{sys.sourceOfTruth}</div>
                  </div>
                ))}
              </div>
            )}

            {causalView === 'chronicle' && (
            <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                Летопись объективной реальности и локального восприятия.
              </p>
              <button
                type="button"
                onClick={handleExportChronicle}
                className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] cursor-pointer shrink-0"
                style={{ border: '1px solid var(--border-stone)', color: '#ede4d0' }}
              >
                <Download className="w-3 h-3" />
                <span>JSON</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['all', 'Все'],
                  ['signal', 'Сигналы'],
                  ['conflict', 'Споры'],
                  ['rumor', 'Слухи'],
                  ['material', 'Грузы'],
                  ['cluster', 'Группы'],
                  ['communication', 'Связь'],
                ] as Array<[string, string]>
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setCausalFilter(kind)}
                  className="px-1.5 py-0.5 rounded text-[10px] cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: causalFilter === kind ? 'rgba(217,138,54,0.28)' : 'rgba(14,16,13,0.75)',
                    border: '1px solid var(--border-stone)',
                    color: causalFilter === kind ? '#f4e8cd' : 'var(--ink-muted)',
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={causalQuery}
              onChange={(e) => setCausalQuery(e.target.value)}
              placeholder="Поиск по летописи..."
              aria-label="Поиск по летописи событий"
              className="w-full px-2.5 py-1.5 rounded text-[11px]"
              style={{
                backgroundColor: 'rgba(14,16,13,0.85)',
                border: '1px solid var(--border-stone)',
                color: 'var(--ink-primary)',
              }}
            />
            {[...world.causalLog]
              .reverse()
              .filter((ev) => causalFilter === 'all' || ev.kind === causalFilter)
              .filter((ev) => !causalQuery.trim() || `${ev.objectiveSummary} ${ev.perceivedSummary} ${ev.mechanism}`.toLowerCase().includes(causalQuery.toLowerCase()))
              .slice(0, 28)
              .map((ev) => (
              <div
                key={ev.id}
                className="p-2.5 rounded space-y-1"
                style={{ backgroundColor: 'rgba(14,16,13,0.68)', border: '1px solid rgba(200,180,138,0.12)' }}
              >
                <div className="flex justify-between font-mono-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                  <span>{ev.kind}</span>
                  <span>{ev.timeLabel}</span>
                </div>
                <div className="text-[#ede4d0] leading-snug">{ev.objectiveSummary}</div>
                <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                  Восприятие: {ev.perceivedSummary}
                </div>
                <div className="text-[10px]" style={{ color: '#d98a36' }}>
                  {ev.mechanism}
                </div>
              </div>
            ))}
            </>
            )}
          </div>
          );
        })()}

        {tab === 'clusters' && (
          <div className="space-y-3">
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Группы выявляются автоматически по частоте контактов, совместным событиям и близости — без
              жёстко заданных фракций.
            </p>
            {world.clusters.length === 0 ? (
              <p style={{ color: 'var(--ink-secondary)' }}>Устойчивые группы пока не сформировались.</p>
            ) : (
              world.clusters.map((cl) => (
                <div
                  key={cl.id}
                  className="p-3 rounded space-y-1.5"
                  style={{ backgroundColor: 'rgba(14,16,13,0.7)', border: '1px solid rgba(200,180,138,0.16)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#ede4d0]">{cl.label}</span>
                    <span className="font-mono-num text-[11px]" style={{ color: '#82966a' }}>
                      сплоч. {Math.round(cl.cohesion * 100)}%
                    </span>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    Занятие: {cl.dominantActivity} · {cl.memberIds.length} уч.
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Участники:{' '}
                    {cl.memberIds
                      .map((id) => world.subjects.find((s) => s.id === id)?.name ?? id)
                      .join(', ')}
                  </div>
                  <div className="text-[10px]" style={{ color: '#d98a36' }}>
                    Концепты: {cl.sharedConcepts.join(' · ')}
                  </div>
                </div>
              ))
            )}

            <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Поселения, биология, культура и оргсостояние RZX
              </div>
              {world.hubs.map((h) => {
                const residents = world.subjects.filter((s) => s.alive && s.homeHubId === h.id);
                const bioCounts = new Map<string, number>();
                for (const r of residents) {
                  const key = SPECIES_BIOLOGY[r.species ?? 'human'].nameRu;
                  bioCounts.set(key, (bioCounts.get(key) ?? 0) + 1);
                }
                const bioText = Array.from(bioCounts.entries()).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'пусто';
                const cult = h.cultureProfile;
                const org = h.orgProfile;
                const hybrids = h.hybridPractices ?? [];
                const oaths = h.oathConsequences ?? [];
                return (
                  <div
                    key={h.id}
                    className="p-2.5 rounded space-y-1 text-[10.5px]"
                    style={{ backgroundColor: 'rgba(14,16,13,0.68)', border: '1px solid rgba(200,180,138,0.14)' }}
                  >
                    <div className="flex items-center justify-between gap-2 font-mono-num">
                      <span className="font-sans font-semibold text-[#ede4d0] text-[11px]">
                        {h.name}{h.isEmergent ? ' (новое)' : ''}
                      </span>
                      <span className="text-[#c8b48a]">
                        {Math.round(h.stores.grain)}з · {Math.round(h.stores.timber)}д · {Math.round(h.stores.stone)}к
                      </span>
                    </div>
                    <div className="text-[#c8b48a]">Биология: <span className="text-[#ede4d0]/90">{bioText}</span></div>
                    {cult && (
                      <div className="text-[#c8b48a]">
                        Культура:{' '}
                        <span className="text-[#ede4d0]/90">
                          {SPECIES_IDS.filter((sp) => (cult.weights[sp] ?? 0) >= 0.08)
                            .map((sp) => `${SPECIES_BIOLOGY[sp].nameRu} ${Math.round(cult.weights[sp] * 100)}%`)
                            .join(' · ')}
                        </span>
                        {` · разнообр. ${Math.round(cult.diversityIndex * 100)}%`}
                      </div>
                    )}
                    {org && (
                      <div className="font-mono-num text-[#a3c8c2]">
                        Орг RZX: сплоч. {Math.round(org.cohesion * 100)}% · обяз. {Math.round(org.commitmentStability * 100)}% · инст. {Math.round(org.institutionStrength * 100)}% · конфл. {Math.round(org.internalConflict * 100)}%
                      </div>
                    )}
                    {cult && cult.activeMemes.length > 0 && (
                      <div className="text-[#d9a45b]">
                        Мемы: {cult.activeMemes.slice(0, 3).map((m) => m.label).join(' · ')}
                      </div>
                    )}
                    {hybrids.length > 0 && (
                      <div className="text-[#9ec39e]">
                        Гибридные практики: {hybrids.map((hp) => hp.name).join(' · ')}
                      </div>
                    )}
                    {oaths.length > 0 && (
                      <div className="text-[#d99375]">
                        Присяги ({oaths.length}): {oaths[oaths.length - 1].summary}
                      </div>
                    )}
                    {(h.remainsPool?.fallenUndead.length || h.remainsPool?.livingCorpses.length) ? (
                      <div className="text-[#7fa8a3]">
                        Останки: павшей нежити {h.remainsPool?.fallenUndead.length ?? 0} · тел для обращения {h.remainsPool?.livingCorpses.length ?? 0}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {(world.globalHybridPractices?.length ?? 0) > 0 && (
              <div className="pt-2 space-y-1.5" style={{ borderTop: '1px solid var(--border-stone)' }}>
                <div className="font-medium text-[#9ec39e] text-[11px]">
                  Возникшие гибридные практики ({world.globalHybridPractices!.length})
                </div>
                {world.globalHybridPractices!.slice(-6).map((hp) => (
                  <div key={hp.id} className="text-[10.5px] text-[#ede4d0]/85">
                    • <span className="font-semibold">{hp.name}</span> — {hp.effectsSummary}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Фракции (свои и неподконтрольные) ({(world.factions ?? []).length})
              </div>
              {(world.factions ?? []).length === 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  Автономные группировки ещё не откололись.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto rzx-scroll">
                  {(world.factions ?? []).map((f) => {
                    const leaderName = f.leaderId ? world.subjects.find((s) => s.id === f.leaderId)?.name : undefined;
                    const suzerainName = f.suzerainId ? (world.factions ?? []).find((x) => x.id === f.suzerainId)?.name : undefined;
                    const dipEntries = Object.entries(f.diplomacy ?? {}).filter(([, st]) => st !== 'neutral');
                    const stanceRu: Record<string, string> = {
                      alliance: 'альянс',
                      war: 'война',
                      vassal: 'вассал',
                      suzerain: 'сюзерен',
                    };
                    return (
                      <div
                        key={f.id}
                        className="p-2 rounded text-[11px] space-y-0.5"
                        style={{ backgroundColor: 'rgba(14,16,13,0.68)', border: `1px solid ${f.control === 'autonomous' ? 'rgba(224,122,102,0.34)' : 'rgba(200,180,138,0.14)'}` }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: f.color }} />
                            <span className="text-[#ede4d0] font-medium truncate">{f.name}</span>
                          </span>
                          <span
                            className="text-[10px] shrink-0 font-mono-num"
                            style={{ color: f.control === 'autonomous' ? '#e07a66' : '#82966a' }}
                          >
                            {suzerainName ? `вассал` : f.control === 'autonomous' ? 'автон.' : 'свои'}
                          </span>
                        </div>
                        {leaderName && (
                          <div className="text-[10px]" style={{ color: '#d9b56a' }}>
                            Лидер: {leaderName}{suzerainName ? ` · сюзерен: ${suzerainName}` : ''}
                          </div>
                        )}
                        <div className="text-[10px] font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                          людей {f.memberIds.length} · пос. {f.hubIds.length} · зерно {f.grainHeld} · агр. {Math.round(f.aggression * 100)}% · потерь врагу {f.kills}
                        </div>
                        {dipEntries.length > 0 && (
                          <div className="text-[10px] flex flex-wrap gap-x-2" style={{ color: '#d9c8a0' }}>
                            {dipEntries.map(([oid, st]) => {
                              const oname = (world.factions ?? []).find((x) => x.id === oid)?.name ?? oid;
                              return (
                                <span
                                  key={oid}
                                  style={{ color: st === 'war' ? '#ef7a6c' : st === 'alliance' ? '#6cc790' : '#c89cf0' }}
                                >
                                  {stanceRu[st] ?? st}: {oname}
                                </span>
                              );
                            })}
                          </div>
                        )}
                        <div className="text-[10px] italic truncate" style={{ color: '#c8b48a' }}>
                          «{f.motto}»
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Обозы, суда и экипажи ({world.carts.length + (world.barges ?? []).length})
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto rzx-scroll text-[10px]">
                {world.carts.map((c) => {
                  const drv = c.driverId ? world.subjects.find((s) => s.id === c.driverId)?.name : undefined;
                  return (
                    <div key={c.id} className="flex items-center justify-between gap-2 font-mono-num">
                      <span className="font-sans truncate text-[#ede4d0]">{c.name}</span>
                      <span style={{ color: c.status === 'unmanned' ? '#e07a66' : 'var(--ink-muted)' }}>
                        {c.status === 'unmanned' ? 'без возницы' : `${drv ?? '—'}`} · з.{Math.round(c.cargo.grain)} л.{Math.round(c.cargo.timber)}
                      </span>
                    </div>
                  );
                })}
                {(world.barges ?? []).map((b) => {
                  const cap = b.captainId ? world.subjects.find((s) => s.id === b.captainId)?.name : undefined;
                  return (
                    <div key={b.id} className="flex items-center justify-between gap-2 font-mono-num">
                      <span className="font-sans truncate text-[#9bc4d1]">{b.name}</span>
                      <span style={{ color: b.status === 'unmanned' ? '#e07a66' : 'var(--ink-muted)' }}>
                        {b.status === 'unmanned' ? 'без капитана' : `${cap ?? '—'}`} · з.{Math.round(b.cargo.grain)} л.{Math.round(b.cargo.timber)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 space-y-1.5" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Живой труд, послы и язык ({(world.envoys ?? []).filter((e) => e.status === 'traveling').length} посл. / {(world.pendingRepairs ?? []).filter((p) => p.status === 'traveling').length} рем.)
              </div>
              <div className="space-y-1 text-[10px]">
                {(() => {
                  const counts = new Map<string, number>();
                  for (const s of world.subjects) {
                    if (s.alive && s.activeConceptId) {
                      counts.set(s.activeConceptId, (counts.get(s.activeConceptId) ?? 0) + 1);
                    }
                  }
                  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
                  return top.length > 0 ? (
                    <div className="flex flex-wrap gap-x-2 gap-y-0.5" style={{ color: '#b7c79a' }}>
                      {top.map(([cid, n]) => (
                        <span key={cid}>
                          {cid} ({n})
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: 'var(--ink-muted)' }}>Понятия труда появятся после первых циклов RZX.</div>
                  );
                })()}
                {(world.envoys ?? [])
                  .filter((e) => e.status === 'traveling')
                  .slice(0, 4)
                  .map((env) => {
                    const name = world.subjects.find((s) => s.id === env.envoyId)?.name ?? env.envoyId;
                    const toName = world.hubs.find((h) => h.id === env.toHubId)?.name ?? env.toHubId;
                    return (
                      <div key={env.id} className="flex justify-between gap-2 text-[#e0b88f]">
                        <span className="truncate">Посол {name} → {toName}</span>
                        <span className="font-mono-num shrink-0">з.{env.cargo.grain} в.{env.cargo.water}</span>
                      </div>
                    );
                  })}
                {(world.pendingRepairs ?? [])
                  .filter((p) => p.status === 'traveling')
                  .slice(0, 4)
                  .map((rep) => {
                    const name = world.subjects.find((s) => s.id === rep.workerId)?.name ?? rep.workerId;
                    return (
                      <div key={rep.id} className="flex justify-between gap-2 text-[#d9b56a]">
                        <span className="truncate">Мастер {name} (тракт)</span>
                        <span className="font-mono-num shrink-0">лес {rep.timberCarried}</span>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Схватки и бои за еду ({(world.skirmishes ?? []).filter((k) => k.endsTick > world.tick).length} акт. / {(world.skirmishes ?? []).length})
              </div>
              {(world.skirmishes ?? []).length === 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  Кровопролитных столкновений за зерно пока не зафиксировано.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto rzx-scroll">
                  {[...(world.skirmishes ?? [])]
                    .reverse()
                    .slice(0, 10)
                    .map((sk) => {
                      const isIntra = sk.kind === 'intrafaction';
                      const active = sk.endsTick > world.tick;
                      return (
                        <div
                          key={sk.id}
                          className="p-2 rounded text-[11px] space-y-0.5"
                          style={{ backgroundColor: 'rgba(14,16,13,0.65)', border: '1px solid rgba(200,180,138,0.12)' }}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span style={{ color: isIntra ? '#f0a34a' : '#ef7a6c' }}>
                              {isIntra ? 'внутрифракц.' : 'межфракц.'}{active ? ' · идёт' : ''}
                            </span>
                            <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                              {sk.grainLooted > 0 ? `+${sk.grainLooted} з.` : 'без добычи'}
                              {sk.casualties.length > 0 ? ` · потерь ${sk.casualties.length}` : ''}
                            </span>
                          </div>
                          <div className="text-[10px] leading-snug text-[#ede4d0]">{sk.summary}</div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {(world.norms ?? []).length > 0 && (
              <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
                <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  Нормы поселений ({world.norms.length})
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto rzx-scroll">
                  {world.norms.slice(0, 12).map((n) => {
                    const hubName = world.hubs.find((h) => h.id === n.hubId)?.name ?? n.hubId;
                    return (
                      <div
                        key={n.id}
                        className="p-2 rounded text-[11px] flex items-center justify-between gap-2"
                        style={{ backgroundColor: 'rgba(14,16,13,0.65)', border: '1px solid rgba(200,180,138,0.12)' }}
                      >
                        <div className="min-w-0">
                          <div className="text-[#ede4d0] truncate">{n.label}</div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--ink-muted)' }}>
                            {hubName} · {n.evidence}
                          </div>
                        </div>
                        <span className="font-mono-num shrink-0" style={{ color: '#d98a36' }}>
                          {Math.round(n.strength * 100)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Соглашения поселений ({(world.treaties ?? []).length})
              </div>
              {(world.treaties ?? []).length === 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  Пакты, торговые грамоты и споры пока не закрепились.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto rzx-scroll">
                  {(world.treaties ?? []).map((tr) => {
                    const nameA = world.hubs.find((h) => h.id === tr.hubA)?.name ?? tr.hubA;
                    const nameB = world.hubs.find((h) => h.id === tr.hubB)?.name ?? tr.hubB;
                    const isRival = tr.kind === 'rival-standoff';
                    return (
                      <div
                        key={tr.id}
                        className="p-2 rounded text-[11px] flex items-center justify-between gap-2"
                        style={{ backgroundColor: 'rgba(14,16,13,0.65)', border: '1px solid rgba(200,180,138,0.12)' }}
                      >
                        <div className="min-w-0">
                          <div className="text-[#ede4d0] truncate">{tr.label}</div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--ink-muted)' }}>
                            {nameA} — {nameB} · {tr.evidence}
                          </div>
                        </div>
                        <span className="font-mono-num shrink-0" style={{ color: isRival ? '#e07a66' : '#6cc790' }}>
                          {Math.round(tr.strength * 100)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                События среды ({(world.worldEvents ?? []).filter((e) => e.endsTick > world.tick).length})
              </div>
              {(world.worldEvents ?? []).filter((e) => e.endsTick > world.tick).length === 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  В долине сейчас спокойная погода без очагов событий.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto rzx-scroll">
                  {(world.worldEvents ?? [])
                    .filter((e) => e.endsTick > world.tick)
                    .map((ev) => (
                      <div
                        key={ev.id}
                        className="p-2 rounded text-[11px] space-y-0.5"
                        style={{ backgroundColor: 'rgba(14,16,13,0.65)', border: '1px solid rgba(200,180,138,0.12)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#ede4d0] font-medium truncate">{ev.label}</span>
                          <span className="font-mono-num text-[10px] shrink-0" style={{ color: '#d98a36' }}>
                            ост. {Math.max(1, ev.endsTick - world.tick)} т.
                          </span>
                        </div>
                        <div className="text-[10px] leading-snug" style={{ color: 'var(--ink-muted)' }}>
                          {ev.summary}
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Полевые маяки ({(world.fieldBeacons ?? []).length})
              </div>
              {(world.fieldBeacons ?? []).length === 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  Автономные маяки на дальних гребнях пока не возведены.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto rzx-scroll">
                  {(world.fieldBeacons ?? []).map((fb) => (
                    <div
                      key={fb.id}
                      className="p-2 rounded text-[11px] flex items-center justify-between gap-2"
                      style={{ backgroundColor: 'rgba(14,16,13,0.65)', border: '1px solid rgba(200,180,138,0.12)' }}
                    >
                      <div className="min-w-0">
                        <div className="text-[#ede4d0] truncate">{fb.name}</div>
                        <div className="text-[10px] font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                          ({fb.pos.x}, {fb.pos.z}) · топл. {Math.round(fb.fuel * 100)}%
                        </div>
                      </div>
                      <span className="font-mono-num shrink-0" style={{ color: fb.alert > 0.2 ? '#ffa438' : '#82966a' }}>
                        {fb.alert > 0.2 ? `огонь ${Math.round(fb.alert * 100)}%` : fb.lit ? 'горит' : 'погас'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {world.expeditions.length > 0 && (
              <div className="pt-2 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
                <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                  Экспедиции ({world.expeditions.length})
                </div>
                {world.expeditions.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between text-[11px] font-mono-num"
                  >
                    <span className="font-sans text-[#ede4d0]">{exp.name}</span>
                    <span style={{ color: exp.status === 'founded' ? '#82966a' : '#d98a36' }}>
                      {exp.status === 'founded'
                        ? 'основано'
                        : exp.status === 'building'
                          ? `стройка ${Math.round(exp.progress * 100)}%`
                          : 'в пути'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'experiments' && (
          <div className="space-y-4">
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Тестирование абляций и контрфактических вмешательств (ERE): отключайте процессы, чтобы
              проверить их реальное причинное влияние.
            </p>

            {/* Ablation Toggles */}
            <div className="space-y-2">
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Подсистемы (Ablation Testing)
              </div>
              {(
                [
                  ['rzxEnabled', 'Когнитивная архитектура RZX', 'Откл. переводит субъектов на плоский рефлекс'],
                  ['memoryEnabled', 'Реконструктивная память', 'Откл. стирает следы опыта и слухи'],
                  ['infoLocalityEnabled', 'Локальность информации', 'Откл. открывает мгновенную осведомлённость'],
                  ['feedbackEnabled', 'Цикл обратной связи FeedbackLoop', 'Откл. останавливает адаптацию весов токенов'],
                  ['decreeRzxEnabled', 'RZX-подбор карточек указов', 'Откл. переводит руку на равномерный случайный отбор'],
                  ['decreeHistoryFeedbackEnabled', 'Обратная связь от истории указов', 'Откл. замораживает дрейф RZX правителя и отсевы'],
                  ['decreeDistortionEnabled', 'Искажение указов в пути', 'Откл. доставляет грамоты без потерь смысла'],
                  ['advisorRzxEnabled', 'RZX-подбор карточек Советника', 'Откл. переводит Советника на тематический подбор по проблеме'],
                  ['culturalSpreadEnabled', 'Культурное распространение', 'Откл. останавливает передачу мемов и привычек между видами'],
                  ['hybridizationEnabled', 'Культурная гибридизация', 'Откл. запрещает образование новых гибридных практик'],
                  ['orgTransformEnabled', 'Оргтрансформация RZX', 'Откл. замораживает изменение сплочённости и институтов'],
                  ['oathCultureEnabled', 'Культурные последствия присяги', 'Откл. оставляет вассалитет только политическим'],
                  ['culturalResistanceEnabled', 'Культурное сопротивление', 'Откл. убирает сопротивление чужим мемам'],
                  ['npcCardAcquisitionEnabled', 'Приобретение карточек NPC', 'Откл. позволяет наблюдать практики, но не осваивать новые карты'],
                  ['culturalMemoryEnabled', 'Индивидуальная культурная память', 'Откл. ослабляет закрепление практик в личном профиле'],
                ] as Array<[keyof AblationConfig, string, string]>
              ).map(([key, title, desc]) => {
                const active = world.ablation[key] !== false;
                return (
                  <label
                    key={key}
                    className="flex items-start justify-between gap-3 p-2.5 rounded cursor-pointer"
                    style={{ backgroundColor: 'rgba(14,16,13,0.68)', border: '1px solid rgba(200,180,138,0.12)' }}
                  >
                    <div>
                      <div className="text-[#ede4d0] font-medium">{title}</div>
                      <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        {desc}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => onPerturb({ [key]: e.target.checked }, `${title}: ${e.target.checked ? 'вкл' : 'выкл'}`)}
                      className="mt-1 accent-[#d98a36]"
                    />
                  </label>
                );
              })}
            </div>

            {/* Counterfactual Perturbations */}
            <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Контрфактические вмешательства
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onPerturb(
                      { grainScarcity: !world.ablation.grainScarcity },
                      world.ablation.grainScarcity ? 'Восстановить урожай' : 'Истощить запасы зерна',
                    )
                  }
                  className="px-3 py-2 rounded text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: world.ablation.grainScarcity ? 'rgba(184,84,66,0.35)' : 'rgba(14,16,13,0.85)',
                    border: '1px solid var(--border-stone)',
                    color: '#ede4d0',
                  }}
                >
                  {world.ablation.grainScarcity ? 'Снять дефицит зерна' : 'Истощить зерно'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPerturb(
                      { eastRoadBlocked: !world.ablation.eastRoadBlocked },
                      world.ablation.eastRoadBlocked ? 'Открыть восточный тракт' : 'Перекрыть восточный тракт',
                    )
                  }
                  className="px-3 py-2 rounded text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: world.ablation.eastRoadBlocked ? 'rgba(184,84,66,0.35)' : 'rgba(14,16,13,0.85)',
                    border: '1px solid var(--border-stone)',
                    color: '#ede4d0',
                  }}
                >
                  {world.ablation.eastRoadBlocked ? 'Открыть тракт' : 'Перекрыть тракт'}
                </button>
              </div>
            </div>

            {/* Atmosphere sliders */}
            <div className="space-y-3 pt-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span style={{ color: 'var(--ink-secondary)' }}>Плотность тумана</span>
                  <span className="font-mono-num">{world.ablation.mistDensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1.5}
                  step={0.05}
                  value={world.ablation.mistDensity}
                  onChange={(e) => onPerturb({ mistDensity: Number(e.target.value) }, 'Плотность тумана')}
                  className="w-full rzx-range"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span style={{ color: 'var(--ink-secondary)' }}>Время суток (ручной сдвиг)</span>
                  <span className="font-mono-num">{world.hourOfDay.toFixed(1)} ч</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.9}
                  step={0.5}
                  value={world.hourOfDay}
                  onChange={(e) => onPerturb({ manualHour: Number(e.target.value) }, 'Сдвиг времени суток')}
                  className="w-full rzx-range"
                />
              </label>

              <div className="space-y-1.5">
                <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                  Погода (ручное вмешательство)
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      [null, 'Авто'],
                      ['clear-mist', 'Туман'],
                      ['rain', 'Дождь'],
                      ['snow', 'Снег'],
                    ] as Array<[WeatherKind | null, string]>
                  ).map(([val, label]) => {
                    const active = (world.ablation.manualWeather ?? null) === val;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => onPerturb({ manualWeather: val }, `Погода: ${label}`)}
                        className="py-1.5 text-[11px] rounded cursor-pointer"
                        style={{
                          backgroundColor: active ? 'rgba(217,138,54,0.28)' : 'rgba(14,16,13,0.85)',
                          border: '1px solid var(--border-stone)',
                          color: active ? '#f4e8cd' : 'var(--ink-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Baseline Comparison */}
            <div className="space-y-1.5 pt-2 font-mono-num text-[11px]" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="flex items-center justify-between font-sans font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                <span>Метрики (сейчас / исходно)</span>
                <button
                  type="button"
                  onClick={onResetBaseline}
                  className="px-2 py-0.5 rounded text-[10px] font-normal cursor-pointer"
                  style={{ border: '1px solid var(--border-stone)', color: '#ede4d0' }}
                >
                  Обновить базу
                </button>
              </div>
              <div className="flex justify-between">
                <span>Зерно в долине</span>
                <span>
                  {metrics.totalGrain} / {baseline?.totalGrain ?? metrics.totalGrain}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Среднее доверие</span>
                <span>
                  {Math.round(metrics.avgTrust * 100)}% / {Math.round((baseline?.avgTrust ?? metrics.avgTrust) * 100)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span>Когн. дивергенция</span>
                <span>
                  {metrics.cognitiveDivergence.toFixed(3)} / {(baseline?.cognitiveDivergence ?? metrics.cognitiveDivergence).toFixed(3)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Мутация слухов</span>
                <span>{Math.round(metrics.rumorMutationRate * 100)}%</span>
              </div>
              <div className="flex justify-between">
                <span>Устойчивых групп</span>
                <span>
                  {metrics.clusterCount} / {baseline?.clusterCount ?? metrics.clusterCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Индив. RZX / невоен. LOD</span>
                <span>
                  {metrics.fullLodCount} / {metrics.bgLodCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Население / лимит</span>
                <span>
                  {metrics.aliveCount} / 480
                </span>
              </div>
              <div className="flex justify-between">
                <span>Новых поселений / дальн.</span>
                <span>
                  {metrics.outpostCount} / {metrics.farRegionHubsCount}
                </span>
              </div>
              <div className="flex justify-between" title="Ближние / средние / дальние экспедиции">
                <span>Походы Б/С/Д (акт. {metrics.activeExpeditions})</span>
                <span>
                  {metrics.expeditionsByTier.short} / {metrics.expeditionsByTier.medium} / {metrics.expeditionsByTier.far}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Полит. напряжённость</span>
                <span>{Math.round(metrics.politicalTension * 100)}%</span>
              </div>
              <div className="flex justify-between">
                <span>Указы (акт. / дочерн. / отмены)</span>
                <span>
                  {metrics.activeDecreesCount} / {metrics.derivedDecreesCount} / {metrics.revocationsIssuedCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Гонцы / спорн. знания</span>
                <span>
                  {metrics.decreeCouriersInTransit} / {metrics.contestedKnowledgeCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Наруш. / аресты / взятки</span>
                <span>
                  {metrics.decreeViolationsCount} / {metrics.arrestsCount} / {world.governance?.totalBribes ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Поступки NPC / комбо / перенято</span>
                <span>
                  {metrics.npcActionCardsExecuted} / {world.governance?.comboActionCount ?? 0} / {world.governance?.learnedActionCardsCount ?? 0}
                </span>
              </div>
              {((world.governance?.cascadeRevocationsCount ?? 0) > 0 || (world.governance?.informalChallengesCount ?? 0) > 0) && (
                <div className="flex justify-between">
                  <span>Каск. отмены / вызовы власти</span>
                  <span style={{ color: '#d9b56a' }}>
                    {world.governance?.cascadeRevocationsCount ?? 0} / {world.governance?.informalChallengesCount ?? 0}
                  </span>
                </div>
              )}
              {(world.governance?.couriersLostCount ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span>Перехвачено гонцов</span>
                  <span style={{ color: '#e59a87' }}>{world.governance.couriersLostCount}</span>
                </div>
              )}
              {world.advisor && (
                <div className="flex justify-between">
                  <span>Советник (эпиз. / очер. / принт.)</span>
                  <span>
                    {world.advisor.totalEventsDetected} / {world.advisor.queue.filter((e) => e.status === 'queued' || e.status === 'active' || e.status === 'deferred').length} / {world.advisor.totalChoicesMade}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Утраты жителей</span>
                <span>{metrics.deathsCount}</span>
              </div>
              <div className="flex justify-between">
                <span>Доставки / разрывы</span>
                <span>
                  {metrics.tradeDeliveries} / {metrics.embargoCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Инструменты / нормы</span>
                <span>
                  {metrics.totalTools} / {metrics.normCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Новых дорог / огней</span>
                <span>
                  {metrics.dynamicRoadCount} / {metrics.activeBeaconAlerts}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Ярмарки / переезды</span>
                <span>
                  {metrics.activeFairsCount} / {metrics.migrationsCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Ср. износ дорог</span>
                <span>{Math.round(metrics.avgRoadWear * 100)}%</span>
              </div>
              <div className="flex justify-between">
                <span>Договоры / события</span>
                <span>
                  {metrics.treatyCount} / {metrics.activeEventsCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Полевые маяки</span>
                <span>{metrics.fieldBeaconCount}</span>
              </div>
              <div className="flex justify-between">
                <span>Фракции / автон.</span>
                <span>
                  {metrics.factionCount} / {metrics.autonomousFactionCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Бои / потери в бою</span>
                <span style={{ color: metrics.activeSkirmishCount > 0 ? '#ef7a6c' : undefined }}>
                  {metrics.activeSkirmishCount} / {metrics.combatCasualties}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Рейды за едой / расколы</span>
                <span>
                  {metrics.foodRaidsCount} / {metrics.schismsCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Без экипажа / грабежи</span>
                <span>
                  {metrics.unmannedTransportsCount} / {metrics.cargoRaidsCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Альянсы / войны / вассалы</span>
                <span>
                  {metrics.allianceCount} / {metrics.warCount} / {metrics.vassalStatesCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Послы / ремонты в пути</span>
                <span>
                  {metrics.activeEnvoysCount} / {metrics.activeRepairsCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Ковка орудий / уход за маяками</span>
                <span>
                  {metrics.toolsCraftedCount} / {metrics.beaconsTendedCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Макс. влияние</span>
                <span>{metrics.topInfluence.toFixed(1)}</span>
              </div>
              <div className="flex justify-between" title="Походы / Маяки / Ярмарки / Ремонты / Дары / Дороги / Полевые маяки / Поселенцы / Ковка / Уход / Помощь">
                <span>Авто-решения RZX</span>
                <span>
                  {metrics.autoActionsTotal} ({world.autoStats?.expeditions ?? 0}/{world.autoStats?.beacons ?? 0}/{world.autoStats?.fairs ?? 0}/{world.autoStats?.repairs ?? 0}/{world.autoStats?.mediations ?? 0}/{world.autoStats?.roads ?? 0}/{world.autoStats?.fieldBeacons ?? 0}/{world.autoStats?.settlers ?? 0}/{world.autoStats?.crafts ?? 0}/{world.autoStats?.beaconTends ?? 0}/{world.autoStats?.aidRuns ?? 0})
                </span>
              </div>
            </div>
          </div>
        )}

        {tab === 'info' && (() => {
          const rc = ensureRelationalCommState(world);
          const trace = getNpcInformationTrace(world, activeSubject.id);
          const tel = rc.telemetry;
          const lineage = selectedTraceMsgId ? traceMessageLineage(world, selectedTraceMsgId) : null;
          return (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Выбрать субъекта для инспектора речи"
                  value={activeSubject.id}
                  onChange={(e) => {
                    onSelectSubject(e.target.value);
                    setSelectedTraceMsgId(null);
                  }}
                  className="flex-1 px-2.5 py-1.5 rounded text-xs"
                  style={{
                    backgroundColor: 'rgba(14,16,13,0.9)',
                    border: '1px solid var(--border-stone)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  {world.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={speakUtterance}
                  title="Озвучить последнюю реплику локальным TTS"
                  className="px-2 py-1.5 rounded cursor-pointer hover:bg-white/10"
                  style={{ border: '1px solid var(--border-stone)' }}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Funnel summary */}
              <div className="p-2.5 rounded space-y-1" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                <div className="font-semibold text-[#f4e8cd]">Информационная экология мира</div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] opacity-85">
                  <span>Сказано / услышано:</span><span className="text-right">{tel.messagesSpoken} / {tel.messagesHeard}</span>
                  <span>Понято (деталь / часть):</span><span className="text-right">{tel.messagesDetailed} / {tel.messagesPartial}</span>
                  <span>Поверили / усомнились:</span><span className="text-right">{tel.messagesBelieved} / {tel.messagesDoubted}</span>
                  <span>Слухи / пересказы / искаж.:</span><span className="text-right">{tel.rumorsCreated} / {tel.rumorHops} / {tel.rumorDistortions}</span>
                  <span>Ложь / разоблачено:</span><span className="text-right">{tel.liesTold} / {tel.liesExposed}</span>
                  <span>Мемы / планы / правки RZX:</span><span className="text-right">{tel.memeTransmissions} / {tel.jointPlansFormed} / {tel.rzxChanges}</span>
                </div>
              </div>

              {trace && (
                <>
                  {/* Parallel SpeechIntent channel */}
                  <div className="p-2.5 rounded space-y-1" style={{ backgroundColor: 'rgba(217,138,54,0.08)', border: '1px solid rgba(217,138,54,0.28)' }}>
                    <div className="font-semibold text-[#f4e8cd]">Канал SharedIntent</div>
                    <div className="text-[11px] space-y-0.5">
                      <div>Речь: <span className="opacity-90">{trace.channel.speechIntent ?? 'нет'}</span> ({trace.channel.lastStyle}, {trace.channel.speechExecution})</div>
                      <div>Физич. действие: <span className="opacity-90">{trace.channel.physicalActionIntent}</span></div>
                      <div>Состояние: <span className="opacity-90">{trace.channel.conversationState}</span></div>
                    </div>
                  </div>

                  {/* Received reports */}
                  <div className="p-2.5 rounded space-y-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                    <div className="font-semibold text-[#f4e8cd]">Полученная информация ({trace.received.length})</div>
                    {trace.received.length === 0 ? (
                      <div className="text-[11px] opacity-60">Пока не слышал сообщений.</div>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto rzx-scroll pr-1">
                        {trace.received.slice(0, 8).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setSelectedTraceMsgId(r.messageId)}
                            className="w-full text-left p-1.5 rounded cursor-pointer hover:bg-white/5"
                            style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                          >
                            <div className="flex justify-between text-[10px] opacity-75">
                              <span>от {r.fromName} · t{r.tick}</span>
                              <span>{r.comprehension} · {r.believed ? 'поверил' : 'сомнение'}</span>
                            </div>
                            <div className="text-[11px] mt-0.5">{r.heardTextRu}</div>
                            <div className="text-[10px] opacity-65 mt-0.5">
                              {r.canSeeSpeaker ? 'видел' : 'не видел'} · слышимость {Math.round(r.audibility * 100)}%
                              {r.missedTags.length > 0 ? ` · упущено: ${r.missedTags.join(', ')}` : ''}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Sent messages */}
                  <div className="p-2.5 rounded space-y-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                    <div className="font-semibold text-[#f4e8cd]">Переданная информация ({trace.sent.length})</div>
                    {trace.sent.length === 0 ? (
                      <div className="text-[11px] opacity-60">Пока не передавал сообщений.</div>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto rzx-scroll pr-1">
                        {trace.sent.slice(0, 6).map(({ message, recipients }) => (
                          <button
                            key={message.id}
                            type="button"
                            onClick={() => setSelectedTraceMsgId(message.id)}
                            className="w-full text-left p-1.5 rounded cursor-pointer hover:bg-white/5"
                            style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                          >
                            <div className="flex justify-between text-[10px] opacity-75">
                              <span>{message.speechAct} · {message.style}</span>
                              <span>{message.isLie ? 'ЛОЖЬ' : message.hopCount > 0 ? `пересказ #${message.hopCount}` : 'источник'}</span>
                            </div>
                            <div className="text-[11px] mt-0.5">{message.summaryRu}</div>
                            <div className="text-[10px] opacity-65">Услышали: {recipients.length}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lineage Inspector */}
                  {lineage?.message && (
                    <div className="p-2.5 rounded space-y-1" style={{ backgroundColor: 'rgba(92,158,122,0.1)', border: '1px solid rgba(92,158,122,0.35)' }}>
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-[#d7f2e3]">Путь сообщения {lineage.message.id}</span>
                        <button type="button" onClick={() => setSelectedTraceMsgId(null)} className="text-[10px] opacity-70 cursor-pointer">скрыть</button>
                      </div>
                      <div className="text-[11px]">Цепочка: {lineage.message.transmissionChain.join(' → ')}</div>
                      {lineage.worldEvent && (
                        <div className="text-[10px] opacity-85">Объект. событие: {lineage.worldEvent.summaryRu} (t{lineage.worldEvent.tick})</div>
                      )}
                      {lineage.rumorChain && (
                        <div className="text-[10px] opacity-85">
                          Слух: перескоков {lineage.rumorChain.hops.length}, искажение {Math.round(lineage.rumorChain.maxDistortion * 100)}%
                          {lineage.rumorChain.exposedTick ? ' · РАЗОБЛАЧЁН' : ''}
                        </div>
                      )}
                      {lineage.lieRecord && (
                        <div className="text-[10px] text-amber-300">
                          Ложь: «{lineage.lieRecord.falseValue}» вместо «{lineage.lieRecord.trueValue}» {lineage.lieRecord.exposed ? '(раскрыта)' : '(не раскрыта)'}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Beliefs & Memes */}
                  <div className="p-2.5 rounded space-y-1.5" style={{ backgroundColor: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-stone)' }}>
                    <div className="font-semibold text-[#f4e8cd]">Убеждения ({trace.beliefs.length}) и мемы ({trace.memes.length})</div>
                    {trace.beliefs.slice(0, 4).map((b) => (
                      <div key={b.id} className="text-[10px] opacity-85">
                        • {b.summaryRu} <span className="opacity-60">({Math.round(b.confidence * 100)}%, {b.isRumor ? `слух #${b.hopCount}` : 'прямое'})</span>
                      </div>
                    ))}
                    <div className="pt-1 border-t border-white/10 space-y-0.5">
                      {trace.memes.slice(0, 4).map((m) => (
                        <div key={m.id} className="text-[10px] opacity-85">
                          Мем «{m.tag}»: <span className="text-[#f4e8cd]">{m.state}</span> ({Math.round(m.strength * 100)}%)
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}
      </div>
    </aside>
  );
};
