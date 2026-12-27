import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Eye,
  EyeOff,
  History,
  ScrollText,
  Settings,
  Shield,
  Sparkles,
  Scale,
  Users,
  Wheat,
  Hammer,
  Compass,
  Coins,
  X,
} from 'lucide-react';
import {
  ADVISOR_CATEGORY_LABELS_RU,
  ensureAdvisorState,
  getAdvisorCardCategoryRu,
  getAdvisorCardDef,
} from '../sim/advisor';
import {
  type AdvisorEvent,
  type AdvisorEventStatus,
  type AdvisorFrequency,
  type AdvisorSettings,
  type AdvisorTimeMode,
  type DecreeCategory,
  type DecreeTargetScope,
  type WorldState,
} from '../sim/types';

interface RzxAdvisorModalProps {
  world: WorldState;
  onChooseCard: (eventId: string, cardId: string) => void;
  onDeferEvent: (eventId: string) => void;
  onDismissEvent: (eventId: string) => void;
  onSelectEvent: (eventId: string) => void;
  onUpdateSettings: (patch: Partial<AdvisorSettings>) => void;
  onClose: () => void;
}

type AdvisorTab = 'offer' | 'journal' | 'settings';

const STATUS_RU: Record<AdvisorEventStatus, string> = {
  queued: 'ожидает',
  active: 'на столе',
  acted: 'принято',
  deferred: 'отложено',
  dismissed: 'отклонено',
  failed: 'не удалось',
  unavailable: 'недоступно',
  auto_resolved: 'разрешилось',
  stale: 'устарело',
};

const SCOPE_RU: Record<DecreeTargetScope, string> = {
  realm: 'государство',
  castle: 'замок',
  'own-hub': 'своё пос.',
  'foreign-hub': 'чужое пос.',
  military: 'армия / стража',
  vassals: 'вассалы',
};

const DURATION_RU = {
  'one-off': 'разовый',
  temporary: 'временный',
  permanent: 'бессрочный',
  conditional: 'до условия',
} as const;

const SOURCE_RU = {
  direct: 'прямое наблюдение',
  courier: 'гонец',
  rumor: 'слух',
  memory: 'память двора',
  unknown: 'неизвестно',
} as const;

function CategoryGlyph({ category }: { category: DecreeCategory }) {
  const cls = 'w-6 h-6';
  const color = '#4d3a20';
  switch (category) {
    case 'agriculture':
    case 'food':
      return <Wheat className={cls} style={{ color }} />;
    case 'labor':
    case 'construction':
      return <Hammer className={cls} style={{ color }} />;
    case 'trade':
    case 'taxation':
      return <Coins className={cls} style={{ color }} />;
    case 'guard':
    case 'military':
      return <Shield className={cls} style={{ color }} />;
    case 'diplomacy':
    case 'social':
      return <Users className={cls} style={{ color }} />;
    case 'roads':
      return <Compass className={cls} style={{ color }} />;
    default:
      return <Scale className={cls} style={{ color }} />;
  }
}

export const RzxAdvisorModal: React.FC<RzxAdvisorModalProps> = ({
  world,
  onChooseCard,
  onDeferEvent,
  onDismissEvent,
  onSelectEvent,
  onUpdateSettings,
  onClose,
}) => {
  const advisor = useMemo(() => ensureAdvisorState({ ...world } as WorldState), [world]);
  const [tab, setTab] = useState<AdvisorTab>('offer');
  const [showDiag, setShowDiag] = useState<boolean>(advisor.settings.showResonanceExplanation);

  const pendingQueue = advisor.queue.filter(
    (e) => e.status === 'queued' || e.status === 'active' || e.status === 'deferred',
  );

  const activeEvent: AdvisorEvent | undefined =
    advisor.queue.find((e) => e.id === advisor.activeEventId && (e.status === 'active' || e.status === 'queued' || e.status === 'deferred')) ??
    pendingQueue[0];

  const offer = activeEvent?.lastOffer;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 10, 8, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Советник правителя RZX"
    >
      <div
        className="w-full max-w-[1060px] max-h-[90vh] flex flex-col rounded-md overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--surface-obsidian)',
          border: '1px solid var(--border-stone)',
          color: 'var(--ink-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b"
          style={{ backgroundColor: 'var(--surface-panel)', borderColor: 'var(--border-stone)' }}
        >
          <div className="flex items-center gap-2.5">
            <ScrollText className="w-5 h-5" style={{ color: 'var(--accent-amber)' }} />
            <div>
              <h2 className="font-display text-base leading-tight text-[#ede4d0]">Советник правителя (RZX)</h2>
              <div className="text-[11px] font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                очередь: {pendingQueue.length} · принято: {advisor.totalChoicesMade} · режим: {world.governance.playerRzx.mode}
                {world.ablation.advisorRzxEnabled === false ? ' · [абляция: тематич.]' : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="flex items-center rounded p-0.5 text-[10px] font-semibold"
              style={{ backgroundColor: 'rgba(10, 12, 10, 0.55)', border: '1px solid var(--border-stone)' }}
              role="group"
              aria-label="Режим выбора карточек советника"
            >
              {([
                ['manual', 'MANUAL'],
                ['rzx_auto', 'RZX AUTO'],
              ] as const).map(([m, label]) => {
                const active = (advisor.settings.selectionMode ?? 'manual') === m;
                return (
                  <button
                    key={m}
                    type="button"
                    data-testid={`advisor-mode-${m}`}
                    onClick={() => onUpdateSettings({ selectionMode: m })}
                    className="px-2 py-0.5 rounded cursor-pointer transition-colors"
                    style={
                      active
                        ? { backgroundColor: m === 'rzx_auto' ? '#9ab07e' : '#d98a36', color: '#141612' }
                        : { color: 'var(--ink-muted)' }
                    }
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setTab('offer')}
              className="px-2.5 py-1 text-xs rounded cursor-pointer"
              style={{
                backgroundColor: tab === 'offer' ? 'rgba(217,138,54,0.22)' : 'transparent',
                border: '1px solid var(--border-stone)',
                color: tab === 'offer' ? '#f4d3a1' : 'var(--ink-secondary)',
              }}
            >
              Доклад ({pendingQueue.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('journal')}
              className="px-2.5 py-1 text-xs rounded flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: tab === 'journal' ? 'rgba(217,138,54,0.22)' : 'transparent',
                border: '1px solid var(--border-stone)',
                color: tab === 'journal' ? '#f4d3a1' : 'var(--ink-secondary)',
              }}
            >
              <History className="w-3.5 h-3.5" />
              <span>Журнал ({advisor.history.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className="px-2.5 py-1 text-xs rounded flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: tab === 'settings' ? 'rgba(217,138,54,0.22)' : 'transparent',
                border: '1px solid var(--border-stone)',
                color: tab === 'settings' ? '#f4d3a1' : 'var(--ink-secondary)',
              }}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Настройки</span>
            </button>
            <button
              type="button"
              onClick={() => setShowDiag((v) => !v)}
              className="px-2.5 py-1 text-xs rounded flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: showDiag ? 'rgba(130,150,106,0.22)' : 'transparent',
                border: '1px solid var(--border-stone)',
                color: showDiag ? '#d9e3c8' : 'var(--ink-muted)',
              }}
              title="Диагностика RZX-резонанса"
            >
              {showDiag ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>RZX</span>
            </button>
            <button
              type="button"
              aria-label="Закрыть советника"
              onClick={onClose}
              className="p-1.5 rounded cursor-pointer"
              style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto rzx-scroll p-4 space-y-4">
          {(advisor.settings.selectionMode === 'rzx_auto' || advisor.lastAutoDecision) && (
            <div
              className="rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              style={{
                backgroundColor: advisor.settings.selectionMode === 'rzx_auto' ? 'rgba(130,150,106,0.14)' : 'rgba(200,180,138,0.06)',
                border: `1px solid ${advisor.settings.selectionMode === 'rzx_auto' ? 'rgba(154,176,126,0.45)' : 'var(--border-stone)'}`,
                color: '#d9e3c8',
              }}
            >
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {advisor.settings.selectionMode === 'rzx_auto'
                    ? 'Режим RZX AUTO активен — карточки выбираются по резонансу RZX правителя'
                    : 'Последний автовыбор RZX'}
                </div>
                {advisor.lastAutoDecision && (
                  <div className="font-mono-num text-[10px]" style={{ color: 'var(--ink-secondary)' }}>
                    т.{advisor.lastAutoDecision.tick} · {advisor.lastAutoDecision.unavailable ? 'недоступно' : `«${advisor.lastAutoDecision.cardTitle}» (${advisor.lastAutoDecision.resonanceScore.toFixed(2)})`} · {advisor.lastAutoDecision.reason}
                  </div>
                )}
              </div>
              {activeEvent && offer && offer.cards.some((c) => c.available) && (
                <button
                  type="button"
                  onClick={() => {
                    const avail = offer.cards.filter((c) => c.available);
                    const best = [...avail].sort((a, b) => b.resonanceScore - a.resonanceScore)[0];
                    if (best) onChooseCard(activeEvent.id, best.cardId);
                  }}
                  className="px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
                  style={{ backgroundColor: '#9ab07e', color: '#141612' }}
                >
                  Исполнить по RZX сейчас
                </button>
              )}
            </div>
          )}
          {tab === 'offer' && (
            <>
              {!activeEvent ? (
                <div
                  className="rounded-md p-6 text-center space-y-2"
                  style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
                >
                  <Sparkles className="w-6 h-6 mx-auto" style={{ color: 'var(--accent-amber)' }} />
                  <div className="font-display text-base text-[#ede4d0]">Сейчас нет срочных докладов</div>
                  <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--ink-muted)' }}>
                    Советник появится автоматически, когда в симуляции возникнет значимое событие — политический спор, нехватка зерна, столкновение, волна слухов или внутренний сдвиг RZX правителя.
                  </p>
                </div>
              ) : (
                <>
                  {/* Narration Panel — strictly epistemic facts */}
                  <div
                    className="rounded-md p-3.5 space-y-2"
                    style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded font-semibold"
                          style={{ backgroundColor: 'rgba(217,138,54,0.16)', color: '#f4d3a1', border: '1px solid rgba(217,138,54,0.35)' }}
                        >
                          {ADVISOR_CATEGORY_LABELS_RU[activeEvent.category]}
                        </span>
                        <h3 className="font-display text-base text-[#ede4d0]">{activeEvent.title}</h3>
                      </div>
                      <span className="font-mono-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        знач. {Math.round(activeEvent.significance * 100)}% · срочн. {Math.round(activeEvent.urgency * 100)}% · т.{activeEvent.updatedTick}
                      </span>
                    </div>

                    <p className="text-[13px] leading-relaxed text-[#e8dfcb]">
                      «{activeEvent.narration}»
                    </p>

                    {(activeEvent.changedWhileOpen || activeEvent.staleNote) && (
                      <div className="flex items-center gap-1.5 text-[11px]" style={{ color: '#e59a87' }}>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{activeEvent.staleNote ?? 'Обстановка успела измениться после первого доклада.'}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                      {activeEvent.facts.map((f, i) => (
                        <span key={i}>
                          • {SOURCE_RU[f.source]} ({Math.round(f.reliability * 100)}%{f.stale ? ', устар.' : ''})
                        </span>
                      ))}
                      {activeEvent.uncertainties.length > 0 && (
                        <span style={{ color: '#c8b48a' }}>
                          неизвестно: {activeEvent.uncertainties[0]}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Three Parchment Decision Cards — UNIFORM visual styling (no giveaway borders!) */}
                  {!offer || offer.cards.length === 0 ? (
                    <div
                      className="rounded-md p-4 text-center text-xs"
                      style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)', color: 'var(--ink-muted)' }}
                    >
                      Библиотека указов временно не содержит доступных вариантов для текущего события.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      {offer.cards.map((cardScore) => {
                        const def = getAdvisorCardDef(cardScore.cardId);
                        if (!def) return null;
                        return (
                          <div
                            key={cardScore.cardId}
                            data-testid="advisor-card"
                            className="rounded-md p-3.5 flex flex-col justify-between min-h-[290px]"
                            style={{
                              backgroundColor: '#d7c9ab',
                              color: '#221a10',
                              border: '1px solid #8a7452',
                              boxShadow: '0 6px 18px rgba(0,0,0,0.38), inset 0 0 0 1px rgba(255,248,230,0.34)',
                            }}
                          >
                            <div className="space-y-2">
                              <div className="flex items-start justify-between gap-2 border-b pb-1.5" style={{ borderColor: 'rgba(60,44,24,0.24)' }}>
                                <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#5b4628' }}>
                                  {getAdvisorCardCategoryRu(def.category)}
                                </span>
                                <span className="text-[10px] font-mono-num" style={{ color: '#6b5535' }}>
                                  {SCOPE_RU[cardScore.targetScope] ?? cardScore.targetScope}
                                </span>
                              </div>

                              <div className="flex justify-center py-1">
                                <div
                                  className="w-11 h-11 rounded-full flex items-center justify-center"
                                  style={{ backgroundColor: 'rgba(91,70,40,0.1)', border: '1px dashed rgba(91,70,40,0.35)' }}
                                >
                                  <CategoryGlyph category={def.category} />
                                </div>
                              </div>

                              <h4 className="font-display text-[14px] font-semibold leading-snug text-center text-[#1d150c]">
                                {def.title}
                              </h4>

                              <p className="text-[11.5px] leading-snug text-[#392b1a]">
                                {def.description}
                              </p>

                              <div className="text-[10px] space-y-0.5 pt-1 border-t" style={{ borderColor: 'rgba(60,44,24,0.18)', color: '#4d3a20' }}>
                                <div>
                                  <span className="font-semibold">Затраты:</span> {cardScore.knownCosts[0]}
                                </div>
                                <div>
                                  <span className="font-semibold">Последствия:</span> {cardScore.knownConsequences[0] ?? 'неизвестны'}
                                </div>
                                <div>
                                  <span className="font-semibold">Ограничение:</span> {cardScore.constraints[0]}
                                </div>
                                <div className="flex items-center justify-between font-mono-num pt-0.5">
                                  <span>{DURATION_RU[def.durationKind]}</span>
                                  <span>исполн. {Math.round(cardScore.availabilityConfidence * 100)}%</span>
                                </div>
                              </div>

                              {showDiag && (
                                <div
                                  className="rounded p-1.5 font-mono-num text-[9.5px] space-y-0.5"
                                  style={{ backgroundColor: 'rgba(34,26,16,0.09)', border: '1px solid rgba(60,44,24,0.2)' }}
                                >
                                  <div>
                                    Resonance: <strong>{cardScore.resonanceScore.toFixed(2)}</strong> · RZX {cardScore.rzxComponent.toFixed(2)} · конт. +{cardScore.contextModifier.toFixed(2)} · тем. {cardScore.thematicRelevance.toFixed(2)}
                                  </div>
                                  <div>{cardScore.selectionReason}</div>
                                  {cardScore.conflictingParams.length > 0 && (
                                    <div style={{ color: '#7c2f23' }}>конфликт: {cardScore.conflictingParams[0]}</div>
                                  )}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => onChooseCard(activeEvent.id, cardScore.cardId)}
                              className="mt-3 w-full py-1.5 rounded text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
                              style={{
                                backgroundColor: cardScore.available ? '#3d2d18' : '#73644c',
                                color: '#f4e9d3',
                                border: '1px solid #221a10',
                              }}
                            >
                              {cardScore.available ? 'Принять решение' : 'Попробовать (риск отказа)'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Footer action bar: Defer / Dismiss */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md px-3.5 py-2.5"
                    style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
                  >
                    <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {offer ? offer.rationaleSummary : 'Советник ждёт вашего решения.'}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDeferEvent(activeEvent.id)}
                        className="px-3 py-1.5 text-xs rounded flex items-center gap-1 cursor-pointer"
                        style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Отложить</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDismissEvent(activeEvent.id)}
                        className="px-3 py-1.5 text-xs rounded cursor-pointer"
                        style={{ border: '1px solid var(--accent-rust)', color: '#f0cec7' }}
                      >
                        Отказаться
                      </button>
                    </div>
                  </div>

                  {/* Optional RZX Diagnostics Panel */}
                  {showDiag && offer && (
                    <div
                      className="rounded-md p-3 font-mono-num text-[10px] space-y-2"
                      style={{ backgroundColor: 'rgba(10,12,10,0.9)', border: '1px solid var(--border-stone)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[#ede4d0]">
                        <span>Диагностика RZX Advisor · ID: {activeEvent.id} · вер. {activeEvent.version}</span>
                        <span>режим подбора: {offer.modeUsed} · рассмотрено: {offer.consideredCount}</span>
                      </div>
                      <div style={{ color: 'var(--ink-secondary)' }}>
                        Снимок: режим={offer.snapshot.mode} · опер.=[{offer.snapshot.activeOperators.join(', ')}] · угроза={offer.snapshot.limbic.threat.toFixed(2)} · фокус={offer.snapshot.prefrontal.focus.toFixed(2)} · конфликт={offer.snapshot.prefrontal.conflictLoad.toFixed(2)} · диалект.={offer.snapshot.dialecticTension.toFixed(2)} · мемы=[{offer.snapshot.activeMemes.slice(0, 4).join(', ')}]
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {offer.topConsidered.slice(0, 6).map((c) => {
                          const picked = offer.cards.some((p) => p.cardId === c.cardId);
                          return (
                            <div
                              key={c.cardId}
                              className="px-2 py-1 rounded flex items-center justify-between gap-2"
                              style={{
                                backgroundColor: picked ? 'rgba(217,138,54,0.16)' : 'rgba(255,255,255,0.03)',
                                border: '1px solid rgba(200,180,138,0.15)',
                              }}
                            >
                              <span className="truncate">{picked ? '★ ' : ''}{c.title}</span>
                              <span className="shrink-0">
                                {c.resonanceScore.toFixed(2)} (rzx {c.rzxComponent.toFixed(2)} / тем {c.thematicRelevance.toFixed(2)})
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {offer.excludedSamples.length > 0 && (
                        <div style={{ color: '#e59a87' }}>
                          Исключены: {offer.excludedSamples.slice(0, 3).map((ex) => `«${ex.title}» (${ex.reason})`).join(' · ')}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {tab === 'journal' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              <div
                className="rounded-md p-3 space-y-2"
                style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
              >
                <h3 className="font-display text-sm text-[#ede4d0]">Очередь событий ({pendingQueue.length})</h3>
                <div className="space-y-1.5 max-h-[340px] overflow-y-auto rzx-scroll pr-1">
                  {pendingQueue.length === 0 && (
                    <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>Очередь пуста.</div>
                  )}
                  {pendingQueue.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        onSelectEvent(ev.id);
                        setTab('offer');
                      }}
                      className="w-full text-left p-2 rounded cursor-pointer"
                      style={{
                        backgroundColor: activeEvent?.id === ev.id ? 'rgba(217,138,54,0.16)' : 'rgba(12,14,11,0.65)',
                        border: '1px solid rgba(200,180,138,0.18)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#ede4d0]">{ev.title}</span>
                        <span className="font-mono-num text-[10px]" style={{ color: 'var(--accent-amber)' }}>
                          {STATUS_RU[ev.status]}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono-num mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                        {ADVISOR_CATEGORY_LABELS_RU[ev.category]} · знач. {Math.round(ev.significance * 100)}% · эпизодов {ev.episodeCount}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div
                className="rounded-md p-3 space-y-2"
                style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
              >
                <h3 className="font-display text-sm text-[#ede4d0]">История решений ({advisor.history.length})</h3>
                <div className="space-y-1.5 max-h-[340px] overflow-y-auto rzx-scroll pr-1">
                  {advisor.history.length === 0 && (
                    <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>История решений пока пуста.</div>
                  )}
                  {[...advisor.history].reverse().map((entry) => (
                    <div
                      key={entry.id}
                      className="p-2 rounded text-[11px] space-y-0.5"
                      style={{ backgroundColor: 'rgba(12,14,11,0.65)', border: '1px solid rgba(200,180,138,0.16)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#ede4d0] font-medium truncate">{entry.eventTitle}</span>
                        <span className="font-mono-num text-[10px]" style={{ color: entry.status === 'acted' ? '#b7c79a' : 'var(--ink-muted)' }}>
                          {STATUS_RU[entry.status]} · т.{entry.tick}
                        </span>
                      </div>
                      <div style={{ color: 'var(--ink-secondary)' }}>{entry.outcomeNote}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div
              className="rounded-md p-4 space-y-4 text-xs max-w-xl"
              style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
            >
              <div className="space-y-1.5">
                <div className="font-semibold text-[#ede4d0]">Частота появления советника</div>
                <div className="flex flex-wrap gap-2">
                  {([
                    ['standard', 'Стандартная'],
                    ['reduced', 'Сниженная'],
                    ['critical', 'Только критические'],
                  ] as Array<[AdvisorFrequency, string]>).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateSettings({ frequency: val })}
                      className="px-3 py-1.5 rounded cursor-pointer"
                      style={{
                        backgroundColor: advisor.settings.frequency === val ? 'rgba(217,138,54,0.22)' : 'transparent',
                        border: '1px solid var(--border-stone)',
                        color: advisor.settings.frequency === val ? '#f4d3a1' : 'var(--ink-secondary)',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-[#ede4d0]">Поведение времени при появлении</div>
                <div className="flex flex-wrap gap-2">
                  {([
                    ['pause', 'Пауза'],
                    ['slow', 'Замедление'],
                    ['unchanged', 'Без изменений'],
                  ] as Array<[AdvisorTimeMode, string]>).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateSettings({ timeMode: val })}
                      className="px-3 py-1.5 rounded cursor-pointer"
                      style={{
                        backgroundColor: advisor.settings.timeMode === val ? 'rgba(217,138,54,0.22)' : 'transparent',
                        border: '1px solid var(--border-stone)',
                        color: advisor.settings.timeMode === val ? '#f4d3a1' : 'var(--ink-secondary)',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={advisor.settings.showResonanceExplanation}
                  onChange={(e) => {
                    onUpdateSettings({ showResonanceExplanation: e.target.checked });
                    setShowDiag(e.target.checked);
                  }}
                />
                <span>Показывать объяснение RZX-резонанса на карточках</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={advisor.settings.autoCloseStale}
                  onChange={(e) => onUpdateSettings({ autoCloseStale: e.target.checked })}
                />
                <span>Автоматически закрывать устаревшие предложения</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={advisor.settings.enableJournal}
                  onChange={(e) => onUpdateSettings({ enableJournal: e.target.checked })}
                />
                <span>Вести журнал предыдущих предложений</span>
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
