import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  ScrollText,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DECREE_CATEGORY_LABELS_RU,
  getDecreeCardById,
} from '../sim/decreeCards';
import {
  computeDecreeKnowledgeStats,
  drawDecreeHand,
  getKnownDecreesForSubject,
  inspectDecreeTrace,
} from '../sim/governance';
import {
  RESONANT_TOKEN_GLOSS,
  type AdvisorSettings,
  type DecreeCardDefinition,
  type DecreeCompatibility,
  type DecreeLifecycleStatus,
  type DecreeTargetScope,
  type WorldState,
} from '../sim/types';

interface DecreeCardModalProps {
  world: WorldState;
  onClose: () => void;
  onIssueDecree: (
    cardId: string,
    scope: DecreeTargetScope,
    targetHubId?: string,
    handCardIds?: string[],
  ) => void;
  onRevokeDecree: (targetDecreeId: string, reason: string, claimedNumber?: number) => void;
  onReconsiderHand: (handCardIds: string[], scope: DecreeTargetScope, targetHubId?: string) => boolean;
  onIssueRevision: (targetDecreeId: string, kind: 'clarify' | 'suspend' | 'reaffirm') => void;
  onUpdateAdvisorSettings?: (patch: Partial<AdvisorSettings>) => void;
}

const SCOPE_OPTIONS: Array<{ id: DecreeTargetScope; label: string }> = [
  { id: 'realm', label: 'Государство' },
  { id: 'castle', label: 'Замок' },
  { id: 'own-hub', label: 'Своё пос.' },
  { id: 'foreign-hub', label: 'Чужое пос.' },
  { id: 'military', label: 'Стража / армия' },
  { id: 'vassals', label: 'Вассалы' },
];

const STATUS_LABELS_RU: Record<DecreeLifecycleStatus, string> = {
  draft: 'черновик',
  issued: 'издан',
  in_transit: 'гонец в пути',
  locally_known: 'известен дома',
  partially_enforced: 'частично действует',
  actively_enforced: 'действует',
  contested: 'спорный статус',
  revocation_issued: 'отмена издана',
  revocation_in_transit: 'отмена догоняет',
  partially_revoked: 'частично отменён',
  revoked: 'отменён',
  superseded: 'замещён',
  expired: 'истёк',
};

const MESSAGE_KIND_RU: Record<DecreeCardDefinition['messageKind'], string> = {
  directive: 'указ',
  request: 'предписание',
  proclamation: 'грамота',
};

const DURATION_RU: Record<DecreeCardDefinition['durationKind'], string> = {
  'one-off': 'разовый',
  temporary: 'временный',
  permanent: 'бессрочный',
  conditional: 'до условия',
};

const WEATHER_RU: Record<string, string> = {
  'clear-mist': 'лёгкая дымка',
  'heavy-fog': 'густой туман',
  overcast: 'пасмурно',
  'amber-dusk': 'янтарный закат',
  rain: 'дождь',
  snow: 'снег',
};

const SCOPE_LABELS_RU: Record<DecreeTargetScope, string> = {
  realm: 'государство',
  castle: 'замок',
  'own-hub': 'своё пос.',
  'foreign-hub': 'чужое пос.',
  military: 'армия / стража',
  vassals: 'вассалы',
};

const BELIEVED_STATUS_RU: Record<string, string> = {
  active: 'действует',
  revoked: 'отменён',
  contested: 'спорный',
  unknown: 'неясен',
};

const SOURCE_TYPE_RU: Record<string, string> = {
  document: 'документ',
  courier: 'гонец',
  witness: 'свидетель',
  rumor: 'слух',
  observation: 'наблюдение',
};

const TX_STATUS_RU: Record<string, string> = {
  in_transit: 'в пути',
  delayed: 'задержан',
  oral_fallback: 'устный пересказ',
  intercepted: 'перехвачен',
  lost: 'утрачен',
  delivered: 'доставлен',
};

function rarityStampRu(rarity: number): string {
  if (rarity >= 0.72) return 'особый';
  if (rarity >= 0.42) return 'редкий';
  return 'обычный';
}

function cardConsequenceCuesRu(def: DecreeCardDefinition): string[] {
  const cues: string[] = [];
  if (def.effectParams.bansRainShelter) cues.push('запрет укрытия');
  if (def.effectParams.freezesHarvest) cues.push('остановка жатвы');
  if (def.effectParams.restrictsFoodAccess) cues.push('ограничение еды');
  if (def.effectParams.requiresWitness) cues.push('нужен свидетель');
  if ((def.effectParams.guardStrictnessDelta ?? 0) >= 0.1) cues.push('усиление контроля');
  if ((def.effectParams.roadLoadDelta ?? 0) >= 0.05 || (def.effectParams.courierSpeedMult ?? 1) < 0.96) cues.push('нагрузка на гонцов');
  if ((def.effectParams.taxGrainPerTick ?? 0) > 0) cues.push('зерновой сбор');
  if ((def.effectParams.laborDrag ?? 0) >= 0.1) cues.push('потеря времени');
  if (def.rzxProfile.ambiguity >= 0.56) cues.push('разные толкования');
  if (def.rzxProfile.socialDisruption >= 0.56) cues.push('риск смуты');
  if (cues.length === 0) cues.push('сдвиг порядка');
  return cues.slice(0, 2);
}

function WoodcutEmblem({ emblem }: { emblem: string }) {
  const stroke = '#2c2214';
  const fill = 'rgba(138, 102, 52, 0.22)';
  return (
    <svg viewBox="0 0 64 64" className="w-12 h-12 shrink-0" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="rgba(44,34,20,0.06)" stroke="rgba(44,34,20,0.34)" strokeWidth="1.2" strokeDasharray="3 2" />
      {emblem === 'wheat' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinecap="round">
          <path d="M32 52V14" />
          <path d="M32 40c-8-2-10-9-10-9s7-1 10 9z" />
          <path d="M32 34c8-2 10-9 10-9s-7-1-10 9z" />
          <path d="M32 26c-7-2-9-8-9-8s6-1 9 8z" />
          <path d="M32 20c7-2 9-8 9-8s-6-1-9 8z" />
        </g>
      )}
      {emblem === 'granary' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinejoin="round">
          <path d="M14 28L32 14l18 14v22H14z" />
          <path d="M26 50V36h12v14" />
          <path d="M22 28h20" />
        </g>
      )}
      {emblem === 'anvil' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinejoin="round">
          <path d="M14 26h36l-8 10h-20z" />
          <path d="M22 36h20l3 10H19z" />
          <path d="M24 18l8 8 6-10" />
        </g>
      )}
      {emblem === 'tower' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinejoin="round">
          <path d="M20 50V22h-4v-6h6v4h6v-4h8v4h6v-4h6v6h-4v28z" />
          <path d="M28 50V38a4 4 0 0 1 8 0v12" />
        </g>
      )}
      {emblem === 'scale' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 14v36M22 50h20M16 22h32" />
          <path d="M16 22l-5 12h10zM48 22l-5 12h10z" />
        </g>
      )}
      {emblem === 'door' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinejoin="round">
          <path d="M20 50V20a12 12 0 0 1 24 0v30z" />
          <circle cx="38" cy="36" r="2.2" fill={stroke} />
          <path d="M16 50h32" />
        </g>
      )}
      {emblem === 'halberd' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinecap="round" strokeLinejoin="round">
          <path d="M30 52V12" />
          <path d="M30 16l14 6-14 10z" />
          <path d="M30 22h-9v6l9 3" />
        </g>
      )}
      {emblem === 'coin' && (
        <g stroke={stroke} strokeWidth="2" fill={fill}>
          <circle cx="32" cy="32" r="15" />
          <circle cx="32" cy="32" r="10" strokeDasharray="2 2" />
          <path d="M32 25v14M27 32h10" strokeLinecap="round" />
        </g>
      )}
      {emblem === 'scroll' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinejoin="round">
          <path d="M18 18h24a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z" />
          <path d="M24 26h16M24 33h16M24 40h10" strokeLinecap="round" />
        </g>
      )}
      {emblem === 'crown' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinejoin="round">
          <path d="M14 44l4-20 14 10 14-10 4 20z" />
          <path d="M16 48h32" strokeLinecap="round" />
          <circle cx="32" cy="18" r="2.2" fill={stroke} />
        </g>
      )}
      {emblem === 'sword' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinecap="round" strokeLinejoin="round">
          <path d="M32 12l4 26h-8z" />
          <path d="M22 38h20M32 38v12M28 50h8" />
        </g>
      )}
      {emblem === 'eye' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinecap="round">
          <path d="M12 32c6-10 14-14 20-14s14 4 20 14c-6 10-14 14-20 14s-14-4-20-14z" />
          <circle cx="32" cy="32" r="5" fill={stroke} />
        </g>
      )}
      {emblem === 'rain' && (
        <g stroke={stroke} strokeWidth="2" fill={fill} strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 28a8 8 0 0 1 15-3 7 7 0 0 1 13 3c0 4-3 6-7 6H23c-4 0-5-3-5-6z" />
          <path d="M22 40l-2 7M32 40l-2 7M42 40l-2 7" />
        </g>
      )}
    </svg>
  );
}

export const DecreeCardModal: React.FC<DecreeCardModalProps> = ({
  world,
  onClose,
  onIssueDecree,
  onRevokeDecree,
  onReconsiderHand,
  onIssueRevision,
  onUpdateAdvisorSettings,
}) => {
  const [tab, setTab] = useState<'hand' | 'ledger'>('hand');
  const [scope, setScope] = useState<DecreeTargetScope>('realm');
  const [targetHubId, setTargetHubId] = useState<string | undefined>(undefined);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [refreshNonce, setRefreshNonce] = useState<number>(0);
  const [showDiagnostics, setShowDiagnostics] = useState<boolean>(false);
  const [revokeOpen, setRevokeOpen] = useState<boolean>(false);
  const [revokeTargetId, setRevokeTargetId] = useState<string>('');
  const [revokeClaimedNum, setRevokeClaimedNum] = useState<string>('');
  const [revokeReason, setRevokeReason] = useState<string>('Пересмотр королевской воли');
  const [selectedTraceId, setSelectedTraceId] = useState<string | null>(null);

  const castleHub = useMemo(() => world.hubs.find((h) => h.kind === 'keep') ?? world.hubs[0], [world.hubs]);
  const playerFactionId = castleHub?.factionId ?? 'faction-player';
  const ownHubs = useMemo(() => world.hubs.filter((h) => h.factionId === playerFactionId), [world.hubs, playerFactionId]);
  const foreignHubs = useMemo(() => world.hubs.filter((h) => h.factionId !== playerFactionId), [world.hubs, playerFactionId]);

  const effectiveHubId = useMemo(() => {
    if (scope === 'own-hub') return targetHubId && ownHubs.some((h) => h.id === targetHubId) ? targetHubId : ownHubs[0]?.id;
    if (scope === 'foreign-hub') return targetHubId && foreignHubs.some((h) => h.id === targetHubId) ? targetHubId : foreignHubs[0]?.id;
    return undefined;
  }, [scope, targetHubId, ownHubs, foreignHubs]);

  // Draw 5 contextually weighted cards without any fixed absurd/rational quota
  const hand: DecreeCompatibility[] = useMemo(() => {
    return drawDecreeHand(world, 'player', scope, effectiveHubId, refreshNonce > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world.tick, scope, effectiveHubId, refreshNonce, world.governance.playerDecreesIssued]);

  const handCards = useMemo(
    () =>
      hand
        .map((compat) => {
          const def = getDecreeCardById(compat.cardId);
          return def ? { compat, def } : null;
        })
        .filter((x): x is { compat: DecreeCompatibility; def: DecreeCardDefinition } => Boolean(x)),
    [hand],
  );

  const knownDecrees = getKnownDecreesForSubject(world, 'player');
  const activeCouriers = world.governance.transmissions.filter(
    (t) => t.status === 'in_transit' || t.status === 'delayed' || t.status === 'oral_fallback',
  );
  const reconsiderWait = Math.max(0, (world.governance.rerollCooldownTick ?? 0) - world.tick);
  const selectedPair = handCards[selectedIdx] ?? handCards[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') {
        if (revokeOpen) setRevokeOpen(false);
        else onClose();
      } else if (tab === 'hand' && !revokeOpen && handCards.length > 0) {
        if (e.key === 'ArrowRight') setSelectedIdx((i) => (i + 1) % handCards.length);
        else if (e.key === 'ArrowLeft') setSelectedIdx((i) => (i - 1 + handCards.length) % handCards.length);
        else if (e.key === 'Enter' && selectedPair) {
          onIssueDecree(
            selectedPair.def.id,
            scope,
            effectiveHubId,
            handCards.map((c) => c.def.id),
          );
          setRefreshNonce((n) => n + 1);
          setSelectedIdx(0);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, revokeOpen, handCards, selectedPair, scope, effectiveHubId, onClose, onIssueDecree]);

  const perceivedTargetSummary = useMemo(() => {
    if (scope === 'foreign-hub') {
      const fh = foreignHubs.find((h) => h.id === effectiveHubId);
      if (!fh) return 'Нет сведений о внешних поселениях.';
      return `«${fh.name}» — внешнее владение. Точные запасы и настроения неизвестны без посла или слухов.`;
    }
    if (scope === 'own-hub') {
      const oh = ownHubs.find((h) => h.id === effectiveHubId);
      if (!oh) return 'Выберите поселение.';
      return `«${oh.name}» — зерно ≈${Math.round(oh.stores.grain)}, дрова ≈${Math.round(oh.stores.timber)}, инструментов ≈${Math.round(oh.stores.tools)}.`;
    }
    if (scope === 'castle' && castleHub) {
      return `Столица «${castleHub.name}» — зерно ≈${Math.round(castleHub.stores.grain)}, дрова ≈${Math.round(castleHub.stores.timber)}.`;
    }
    if (scope === 'vassals') {
      return `Подвластных поселений: ${Math.max(0, ownHubs.length - 1)}. Указы доставляют физические гонцы.`;
    }
    if (scope === 'military') {
      const guards = world.subjects.filter((s) => s.alive && s.isGuard).length;
      return `Действующей стражи в долине: ${guards}. Исполнение зависит от дорог и дисциплины.`;
    }
    return `Всё государство (${ownHubs.length} пос.). Погода: ${WEATHER_RU[world.weather] ?? world.weather}. Гонцов в пути: ${activeCouriers.length}.`;
  }, [scope, effectiveHubId, foreignHubs, ownHubs, castleHub, world.subjects, world.weather, activeCouriers.length]);

  const trace = useMemo(
    () => (selectedTraceId ? inspectDecreeTrace(world, selectedTraceId) : null),
    [world, selectedTraceId],
  );

  const handleSeal = (pair: { compat: DecreeCompatibility; def: DecreeCardDefinition }) => {
    onIssueDecree(
      pair.def.id,
      scope,
      effectiveHubId,
      handCards.map((c) => c.def.id),
    );
    setRefreshNonce((n) => n + 1);
    setSelectedIdx(0);
  };

  const handleConfirmRevoke = () => {
    if (!revokeTargetId) return;
    const known = knownDecrees.find((k) => k.decreeId === revokeTargetId);
    const parsedNum = Number.parseInt(revokeClaimedNum.trim(), 10);
    const claimed = Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : known?.rememberedNumber;
    onRevokeDecree(revokeTargetId, revokeReason.trim() || 'Пересмотр королевской воли', claimed);
    setRevokeOpen(false);
    setRevokeClaimedNum('');
    setTab('ledger');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3"
      style={{ backgroundColor: 'rgba(10, 12, 10, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Стол указов правителя"
    >
      <div
        className="w-full max-w-[1180px] max-h-[94vh] flex flex-col rounded-md overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--surface-obsidian)',
          border: '1px solid var(--border-strong)',
          color: 'var(--ink-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
          style={{
            backgroundColor: 'var(--surface-panel)',
            borderBottom: '1px solid var(--border-stone)',
          }}
        >
          <div className="flex items-center gap-3">
            <ScrollText className="w-5 h-5" style={{ color: 'var(--accent-amber)' }} />
            <div>
              <h2 className="font-display text-lg tracking-wider leading-tight text-[#ede4d0]">
                Канцелярия указов
              </h2>
              <div className="text-[11px] font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                RZX-режим правителя: {world.governance.playerRzx.mode} · издано: {world.governance.playerDecreesIssued} · гонцов в пути: {activeCouriers.length}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onUpdateAdvisorSettings && (
              <div
                className="flex items-center rounded p-0.5 text-[10px] font-semibold"
                style={{ backgroundColor: 'rgba(10, 12, 10, 0.55)', border: '1px solid var(--border-stone)' }}
                role="group"
                aria-label="Режим выбора карточек"
              >
                {([
                  ['manual', 'MANUAL'],
                  ['rzx_auto', 'RZX AUTO'],
                ] as const).map(([m, label]) => {
                  const active = (world.advisor?.settings.selectionMode ?? 'manual') === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onUpdateAdvisorSettings({ selectionMode: m })}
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
            )}
            <button
              type="button"
              onClick={() => setTab('hand')}
              className="px-3 py-1 text-xs rounded cursor-pointer"
              style={{
                backgroundColor: tab === 'hand' ? 'rgba(217,138,54,0.22)' : 'transparent',
                border: '1px solid var(--border-stone)',
                color: tab === 'hand' ? '#ede4d0' : 'var(--ink-secondary)',
              }}
            >
              Стол карт (5)
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className="px-3 py-1 text-xs rounded cursor-pointer"
              style={{
                backgroundColor: tab === 'ledger' ? 'rgba(217,138,54,0.22)' : 'transparent',
                border: '1px solid var(--border-stone)',
                color: tab === 'ledger' ? '#ede4d0' : 'var(--ink-secondary)',
              }}
            >
              Реестр и гонцы ({world.governance.decrees.length})
            </button>
            <button
              type="button"
              onClick={() => setShowDiagnostics((d) => !d)}
              className="px-2.5 py-1 text-xs rounded cursor-pointer flex items-center gap-1"
              style={{
                backgroundColor: showDiagnostics ? 'rgba(130,150,106,0.25)' : 'transparent',
                border: '1px solid var(--border-stone)',
                color: showDiagnostics ? '#ede4d0' : 'var(--ink-muted)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>RZX</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть стол указов"
              className="p-1.5 rounded cursor-pointer"
              style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Context Selector Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs"
          style={{
            backgroundColor: 'rgba(18, 20, 17, 0.96)',
            borderBottom: '1px solid var(--border-stone)',
          }}
        >
          <div className="flex flex-wrap items-center gap-1">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setScope(opt.id);
                  setRefreshNonce(0);
                  setSelectedIdx(0);
                }}
                className="px-2.5 py-1 rounded cursor-pointer transition-colors"
                style={{
                  backgroundColor: scope === opt.id ? 'rgba(200,180,138,0.2)' : 'transparent',
                  border: `1px solid ${scope === opt.id ? 'var(--border-strong)' : 'rgba(200,180,138,0.16)'}`,
                  color: scope === opt.id ? '#ede4d0' : 'var(--ink-secondary)',
                }}
              >
                {opt.label}
              </button>
            ))}
            {(scope === 'own-hub' || scope === 'foreign-hub') && (
              <select
                value={effectiveHubId ?? ''}
                onChange={(e) => {
                  setTargetHubId(e.target.value);
                  setRefreshNonce(0);
                }}
                className="ml-1 px-2 py-1 rounded text-xs cursor-pointer"
                style={{
                  backgroundColor: '#171915',
                  border: '1px solid var(--border-stone)',
                  color: '#ede4d0',
                }}
              >
                {(scope === 'own-hub' ? ownHubs : foreignHubs).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
            {perceivedTargetSummary}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto rzx-scroll p-4 space-y-4">
          {tab === 'hand' && (
            <>
              {/* 5 Tactile Parchment Decree Cards — equal styling for all cards! */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {handCards.map(({ def, compat }, idx) => {
                  const isSelected = idx === selectedIdx;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => setSelectedIdx(idx)}
                      className="text-left rounded-md p-3 flex flex-col justify-between min-h-[278px] cursor-pointer transition-transform duration-150"
                      style={{
                        backgroundColor: isSelected ? '#dfd2b5' : '#cfc0a0',
                        color: '#221a10',
                        border: isSelected ? '2px solid #b57428' : '1px solid #8a7452',
                        boxShadow: isSelected
                          ? '0 10px 24px rgba(0,0,0,0.48), inset 0 0 0 1px rgba(255,248,230,0.5)'
                          : '0 4px 12px rgba(0,0,0,0.34), inset 0 0 0 1px rgba(255,248,230,0.28)',
                        transform: isSelected ? 'translateY(-6px)' : 'none',
                      }}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-1 border-b pb-1.5" style={{ borderColor: 'rgba(60,44,24,0.24)' }}>
                          <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: '#5b4628' }}>
                            {DECREE_CATEGORY_LABELS_RU[def.category]}
                          </span>
                          <span className="text-[10px] font-mono-num" style={{ color: '#6b5535' }}>
                            №{String(def.code).padStart(3, '0')}
                          </span>
                        </div>

                        <div className="flex justify-center py-1">
                          <WoodcutEmblem emblem={def.emblem} />
                        </div>

                        <h3 className="font-display text-[13px] font-semibold leading-snug text-center text-[#1d150c]">
                          {def.title}
                        </h3>

                        <p className="text-[11px] leading-snug text-[#392b1a]">
                          {def.description}
                        </p>
                      </div>

                      <div className="pt-2 mt-2 border-t space-y-1 text-[10px]" style={{ borderColor: 'rgba(60,44,24,0.22)', color: '#4d3a20' }}>
                        <div className="text-[9.5px] leading-snug italic" style={{ color: '#5b4628' }}>
                          {cardConsequenceCuesRu(def).join(' · ')}
                        </div>
                        <div className="flex items-center justify-between font-mono-num">
                          <span>{MESSAGE_KIND_RU[def.messageKind]} · {rarityStampRu(def.rzxProfile.rarity)}</span>
                          <span>{DURATION_RU[def.durationKind]}</span>
                        </div>
                        {showDiagnostics && (
                          <div className="pt-1 border-t font-mono-num text-[9.5px]" style={{ borderColor: 'rgba(60,44,24,0.16)' }}>
                            <div>рез.: {compat.finalScore.toFixed(2)} · прав.{compat.rulerResonance.toFixed(2)} · конт.{compat.contextResonance.toFixed(2)}</div>
                            <div className="truncate">{compat.reasons[0]}</div>
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected card seal action bar + always-available universal REVOKE card */}
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-md p-3"
                style={{
                  backgroundColor: 'var(--surface-panel)',
                  border: '1px solid var(--border-stone)',
                }}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Предыдущая карта"
                    onClick={() => setSelectedIdx((i) => (i - 1 + handCards.length) % handCards.length)}
                    className="p-1.5 rounded cursor-pointer"
                    style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Следующая карта"
                    onClick={() => setSelectedIdx((i) => (i + 1) % handCards.length)}
                    className="p-1.5 rounded cursor-pointer"
                    style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="text-xs max-w-[440px]">
                    {selectedPair && (
                      <>
                        <div className="font-semibold text-[#ede4d0]">
                          Выбрано: «{selectedPair.def.title}»
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          {selectedPair.def.immediateEffects[0]} · {selectedPair.def.evasionConsequences[0]}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={reconsiderWait > 0}
                    title="Отложить решение и пересобрать совет (добавляет когнитивную нагрузку и уходит на перерыв)"
                    onClick={() => {
                      const ok = onReconsiderHand(
                        handCards.map((c) => c.def.id),
                        scope,
                        effectiveHubId,
                      );
                      if (ok) {
                        setRefreshNonce((n) => n + 1);
                        setSelectedIdx(0);
                      }
                    }}
                    className="px-3 py-2 text-xs rounded cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
                  >
                    {reconsiderWait > 0 ? `Перерыв совета (${reconsiderWait} т.)` : 'Отложить совет'}
                  </button>

                  {/* Universal always-available «ОТМЕНИТЬ УКАЗ» card */}
                  <button
                    type="button"
                    onClick={() => {
                      const firstActive = knownDecrees.find((k) => k.believedStatus !== 'revoked') ?? knownDecrees[0];
                      setRevokeTargetId(firstActive?.decreeId ?? '');
                      setRevokeClaimedNum(firstActive ? String(firstActive.rememberedNumber) : '');
                      setRevokeOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded cursor-pointer"
                    style={{
                      backgroundColor: 'rgba(184, 84, 66, 0.2)',
                      border: '1px solid rgba(184, 84, 66, 0.65)',
                      color: '#f0cec7',
                    }}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Отменить указ</span>
                  </button>

                  <button
                    type="button"
                    disabled={!selectedPair}
                    onClick={() => selectedPair && handleSeal(selectedPair)}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded cursor-pointer disabled:opacity-40"
                    style={{ backgroundColor: '#d98a36', color: '#171612' }}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Скрепить печатью</span>
                  </button>
                </div>
              </div>

              {/* Optional RZX resonance diagnostics panel */}
              {showDiagnostics && selectedPair && (
                <div
                  className="rounded-md p-3 text-xs font-mono-num space-y-2"
                  style={{
                    backgroundColor: 'rgba(16, 18, 15, 0.92)',
                    border: '1px solid var(--border-stone)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <div className="flex flex-wrap gap-4">
                    <span>Правитель: {selectedPair.compat.rulerResonance.toFixed(2)}</span>
                    <span>Цель: {selectedPair.compat.targetResonance.toFixed(2)}</span>
                    <span>Контекст: {selectedPair.compat.contextResonance.toFixed(2)}</span>
                    <span>История: {selectedPair.compat.historicalResonance.toFixed(2)}</span>
                    <span>Исполнимость: {selectedPair.compat.capabilityFit.toFixed(2)}</span>
                    <span>Трение: {selectedPair.compat.contradictionPressure.toFixed(2)}</span>
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    Резонансные оси: {selectedPair.compat.topTokenMatches.map((t) => RESONANT_TOKEN_GLOSS[t]).join(' · ')}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'ledger' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              {/* Active & Historical Decrees Ledger */}
              <div
                className="rounded-md p-3 space-y-2"
                style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm text-[#ede4d0]">Реестр указов</h3>
                  <span className="font-mono-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    наруш.: {world.governance.totalViolations} · арестов: {world.governance.totalArrests}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-[300px] overflow-y-auto rzx-scroll pr-1">
                  {world.governance.decrees.length === 0 && (
                    <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      Указы ещё не издавались. Выберите карту на столе или дождитесь инициативы местных лидеров.
                    </div>
                  )}
                  {[...world.governance.decrees].reverse().map((dec) => (
                    <button
                      key={dec.id}
                      type="button"
                      onClick={() => setSelectedTraceId(dec.id === selectedTraceId ? null : dec.id)}
                      className="w-full text-left p-2 rounded cursor-pointer"
                      style={{
                        backgroundColor: selectedTraceId === dec.id ? 'rgba(217,138,54,0.16)' : 'rgba(12,14,11,0.65)',
                        border: '1px solid rgba(200,180,138,0.18)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#ede4d0]">
                          №{dec.number} «{dec.title}»
                        </span>
                        <span className="font-mono-num text-[10px]" style={{ color: dec.status === 'contested' ? '#e59a87' : 'var(--accent-amber)' }}>
                          {STATUS_LABELS_RU[dec.status]}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono-num mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                        охват: {SCOPE_LABELS_RU[dec.targetScope] ?? dec.targetScope} · действует в {dec.enforcedHubIds.length} пос. · отменён в {dec.revokedHubIds.length}
                        {dec.parentDecreeId ? ' · дочерний местн. указ' : ''}
                        {dec.derivedDecreeIds.length > 0 ? ` · породил: ${dec.derivedDecreeIds.length}` : ''}
                      </div>
                    </button>
                  ))}
                </div>
                {trace && (() => {
                  const kStats = computeDecreeKnowledgeStats(world, trace.decree.id);
                  const canRevise = trace.decree.status !== 'revoked' && trace.decree.status !== 'expired';
                  return (
                    <div className="p-2.5 rounded text-[11px] font-mono-num space-y-2" style={{ backgroundColor: 'rgba(10,12,10,0.85)', border: '1px solid var(--border-stone)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[#ede4d0] font-semibold">След указа №{trace.decree.number}</div>
                        <span style={{ color: kStats.contradictionIndex > 0.25 ? '#e59a87' : 'var(--ink-muted)' }}>
                          противоречие: {Math.round(kStats.contradictionIndex * 100)}%
                        </span>
                      </div>
                      <div>Передач: {trace.transmissions.length} · отмен: {trace.revocations.length} · дочерних: {trace.derived.length}</div>
                      <div>Реакций: {trace.obligations.length} · задержаний: {trace.arrests.length}</div>
                      <div style={{ color: 'var(--ink-secondary)' }}>
                        Знания жителей: действ. {kStats.activeCount} · отмена {kStats.revokedCount} · спор {kStats.contestedCount} · не знают {kStats.unknownCount}
                      </div>
                      {kStats.byHub.length > 0 && (
                        <div className="space-y-0.5 pt-0.5 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                          {kStats.byHub.slice(0, 5).map((h) => (
                            <div key={h.hubId} className="flex items-center justify-between gap-2">
                              <span className="truncate">{h.name}</span>
                              <span className="shrink-0">
                                д.{h.active} / о.{h.revoked} / с.{h.contested} / н.{h.unknown}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {trace.obligations.length > 0 && (
                        <div className="space-y-0.5 pt-1 border-t text-[10px] font-sans" style={{ borderColor: 'rgba(200,180,138,0.16)', color: '#c8b48a' }}>
                          {trace.obligations.slice(-3).reverse().map((ob) => {
                            const sub = world.subjects.find((s) => s.id === ob.subjectId);
                            return (
                              <div key={ob.id} className="truncate">
                                • {sub?.name ?? 'Житель'}: {ob.reactionLabel ?? ob.deviationClass}
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {trace.decree.distortionNote && (
                        <div style={{ color: '#e59a87' }}>{trace.decree.distortionNote}</div>
                      )}
                      {canRevise && (
                        <div className="flex flex-wrap gap-1.5 pt-1 font-sans">
                          <button
                            type="button"
                            onClick={() => onIssueRevision(trace.decree.id, 'clarify')}
                            className="px-2 py-0.5 text-[10px] rounded cursor-pointer"
                            style={{ border: '1px solid var(--border-stone)', color: '#ede4d0', backgroundColor: 'rgba(200,180,138,0.12)' }}
                          >
                            Уточнить
                          </button>
                          <button
                            type="button"
                            onClick={() => onIssueRevision(trace.decree.id, 'suspend')}
                            className="px-2 py-0.5 text-[10px] rounded cursor-pointer"
                            style={{ border: '1px solid var(--border-stone)', color: '#ede4d0', backgroundColor: 'rgba(130,150,106,0.16)' }}
                          >
                            Приостановить
                          </button>
                          <button
                            type="button"
                            onClick={() => onIssueRevision(trace.decree.id, 'reaffirm')}
                            className="px-2 py-0.5 text-[10px] rounded cursor-pointer"
                            style={{ border: '1px solid var(--border-stone)', color: '#f4d3a1', backgroundColor: 'rgba(217,138,54,0.16)' }}
                          >
                            Подтвердить
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Right Column: Couriers racing + Guard arrests + NPC action cards */}
              <div className="space-y-3">
                <div
                  className="rounded-md p-3 space-y-2"
                  style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
                >
                  <h3 className="font-display text-sm text-[#ede4d0]">Гонцы в пути ({activeCouriers.length})</h3>
                  <div className="space-y-1.5 max-h-[145px] overflow-y-auto rzx-scroll">
                    {activeCouriers.length === 0 && (
                      <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        Сейчас все дороги свободны от правительственных курьеров.
                      </div>
                    )}
                    {activeCouriers.map((tx) => {
                      const toHub = world.hubs.find((h) => h.id === tx.toHubId);
                      const isRev = tx.kind === 'revocation';
                      const isClar = tx.kind === 'clarification';
                      return (
                        <div key={tx.id} className="p-1.5 rounded" style={{ backgroundColor: 'rgba(12,14,11,0.65)', border: '1px solid rgba(200,180,138,0.16)' }}>
                          <div className="flex items-center justify-between text-[11px]">
                            <span style={{ color: isRev ? '#f0cec7' : isClar ? '#d9e3c8' : '#ede4d0' }}>
                              {isRev ? 'ОТМЕНА' : isClar ? 'УТОЧН.' : 'Указ'} №{tx.claimedNumber} → {toHub?.name ?? tx.toHubId}
                            </span>
                            <span className="font-mono-num text-[10px]" style={{ color: tx.isOralFallback ? '#e59a87' : 'var(--ink-muted)' }}>
                              {TX_STATUS_RU[tx.status] ?? tx.status} · {Math.round(tx.progress * 100)}% · искаж. {Math.round(tx.distortionLevel * 100)}%
                            </span>
                          </div>
                          <div className="h-1.5 mt-1 rounded overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}>
                            <div
                              className="h-full"
                              style={{
                                width: `${Math.round(tx.progress * 100)}%`,
                                backgroundColor: isRev ? '#b85442' : isClar ? '#82966a' : '#d98a36',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="rounded-md p-3 space-y-2"
                  style={{ backgroundColor: 'var(--surface-panel)', border: '1px solid var(--border-stone)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" style={{ color: 'var(--accent-amber)' }} />
                      <h3 className="font-display text-sm text-[#ede4d0]">Поступки жителей и стража</h3>
                    </div>
                    <span className="font-mono-num text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                      комбо: {world.governance.comboActionCount ?? 0} · взяток: {world.governance.totalBribes ?? 0} · перенято: {world.governance.learnedActionCardsCount ?? 0}
                    </span>
                  </div>
                  <div className="space-y-1 max-h-[140px] overflow-y-auto rzx-scroll text-[11px]">
                    {[...world.governance.npcActionLog].slice(-8).reverse().map((ev) => (
                      <div key={ev.id} className="truncate" style={{ color: ev.outcome === 'guard-intervened' ? '#f0cec7' : 'var(--ink-secondary)' }}>
                        • {ev.summary}{ev.outcome === 'guard-intervened' ? ' (окрик стражи)' : ev.outcome === 'backfired' ? ' (сорвалось)' : ''}
                      </div>
                    ))}
                    {world.governance.npcActionLog.length === 0 && (
                      <div style={{ color: 'var(--ink-muted)' }}>Пока жители не сыграли автономных карточек действий.</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Revocation Picker Overlay — reads STRICTLY from subjective DecreeKnowledge */}
      {revokeOpen && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(8, 10, 8, 0.8)' }}
        >
          <div
            className="w-full max-w-md rounded-md p-4 space-y-3 shadow-2xl"
            style={{
              backgroundColor: 'var(--surface-panel)',
              border: '1px solid var(--accent-rust)',
              color: 'var(--ink-primary)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base text-[#f0cec7]">Отменить известный указ</h3>
              <button type="button" onClick={() => setRevokeOpen(false)} className="cursor-pointer text-[#b7ad98]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              Показаны только указы, известные правителю. Срочный гонец с отменой способен обогнать прежнего курьера; дочерние местные указы сохраняются до реакции наместников.
            </p>
            {knownDecrees.length === 0 ? (
              <div className="text-xs py-3 text-center" style={{ color: 'var(--ink-muted)' }}>
                Пока нет известных указов для отмены.
              </div>
            ) : (
              <>
                <select
                  value={revokeTargetId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setRevokeTargetId(id);
                    const found = knownDecrees.find((k) => k.decreeId === id);
                    setRevokeClaimedNum(found ? String(found.rememberedNumber) : '');
                  }}
                  className="w-full p-2 text-xs rounded"
                  style={{ backgroundColor: '#151713', border: '1px solid var(--border-stone)', color: '#ede4d0' }}
                >
                  {knownDecrees.map((k) => (
                    <option key={k.decreeId} value={k.decreeId}>
                      №{k.rememberedNumber} «{k.rememberedTitle}» · {BELIEVED_STATUS_RU[k.believedStatus] ?? k.believedStatus} ({SOURCE_TYPE_RU[k.sourceType] ?? k.sourceType}, увер. {Math.round(k.confidence * 100)}%)
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2 text-[11px]">
                  <label htmlFor="revoke-claimed-num" style={{ color: 'var(--ink-muted)' }} className="shrink-0">
                    Номер в грамоте:
                  </label>
                  <input
                    id="revoke-claimed-num"
                    type="number"
                    min={1}
                    value={revokeClaimedNum}
                    onChange={(e) => setRevokeClaimedNum(e.target.value)}
                    className="w-24 p-1.5 text-xs font-mono-num rounded"
                    style={{ backgroundColor: '#151713', border: '1px solid var(--border-stone)', color: '#ede4d0' }}
                  />
                  <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    (расхождение создаёт путаницу)
                  </span>
                </div>
                <input
                  type="text"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Причина отмены"
                  className="w-full p-2 text-xs rounded"
                  style={{ backgroundColor: '#151713', border: '1px solid var(--border-stone)', color: '#ede4d0' }}
                />
              </>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRevokeOpen(false)}
                className="px-3 py-1.5 text-xs rounded cursor-pointer"
                style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
              >
                Назад
              </button>
              <button
                type="button"
                disabled={!revokeTargetId}
                onClick={handleConfirmRevoke}
                className="px-3 py-1.5 text-xs font-semibold rounded cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: '#b85442', color: '#fdf5f3' }}
              >
                Отправить отмену
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
