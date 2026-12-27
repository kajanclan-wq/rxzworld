import React, { useState } from 'react';
import { Send, X } from 'lucide-react';
import type { EmergentFaction, Mandate, SettlementHub, Subject } from '../sim/types';

interface MandateDialogProps {
  subjects: Subject[];
  hubs: SettlementHub[];
  factions?: EmergentFaction[];
  mandates: Mandate[];
  initialSubjectId?: string | null;
  playerPos: { x: number; z: number };
  onClose: () => void;
  onDispatch: (
    targetSubjectId: string,
    text: string,
    intentKind: Mandate['intentKind'],
    targetHubId: string,
  ) => void;
}

const INTENT_OPTIONS: Array<{ value: Mandate['intentKind']; label: string }> = [
  { value: 'gather', label: 'Собрать припасы' },
  { value: 'deliver', label: 'Доставить груз' },
  { value: 'scout', label: 'Разведать обстановку' },
  { value: 'build', label: 'Укрепить постройки' },
  { value: 'beacon', label: 'Проверить маяк' },
  { value: 'report', label: 'Прислать донесение' },
  { value: 'expedition', label: 'Основать новый пункт (экспедиция)' },
];

const STATUS_RU: Record<Mandate['status'], string> = {
  drafted: 'черновик',
  'in-transit': 'гонец в пути',
  received: 'доставлено',
  accepted: 'принято',
  adapted: 'изменено адресатом',
  delegated: 'передано другому',
  delayed: 'отложено',
  refused: 'отказ',
  expired: 'устарело',
  completed: 'выполнено',
};

export const MandateDialog: React.FC<MandateDialogProps> = ({
  subjects,
  hubs,
  factions,
  mandates,
  initialSubjectId,
  playerPos,
  onClose,
  onDispatch,
}) => {
  const isPlayerOwned = (s: Subject) => {
    const fac = factions?.find((f) => f.id === s.factionId);
    return fac ? fac.control === 'player' : s.homeHubId !== 'rival-keep';
  };
  const aliveSubjects = subjects.filter((s) => s.alive && isPlayerOwned(s));
  const defaultTarget =
    aliveSubjects.find((s) => s.id === initialSubjectId)?.id ?? aliveSubjects[0]?.id ?? '';
  const [targetId, setTargetId] = useState(defaultTarget);
  const [intentKind, setIntentKind] = useState<Mandate['intentKind']>('gather');
  const [hubId, setHubId] = useState(hubs[1]?.id || hubs[0]?.id || '');
  const [text, setText] = useState('Собрать зерно у северного поля и свезти к замку');
  const [error, setError] = useState<string | null>(null);

  const selectedSubject = aliveSubjects.find((s) => s.id === targetId);
  const distance = selectedSubject
    ? Math.round(Math.hypot(selectedSubject.pos.x - playerPos.x, selectedSubject.pos.z - playerPos.z))
    : 0;
  const willBeDirect = distance <= 16;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId) {
      setError('Выберите адресата.');
      return;
    }
    if (text.trim().length < 3) {
      setError('Сформулируйте поручение (минимум 3 символа).');
      return;
    }
    setError(null);
    onDispatch(targetId, text.trim(), intentKind, hubId);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(10,12,10,0.62)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Передать непрямое поручение"
    >
      <div
        className="w-full max-w-lg rounded-md shadow-2xl flex flex-col max-h-[88vh]"
        style={{
          backgroundColor: 'var(--surface-panel)',
          border: '1px solid var(--border-strong)',
          color: 'var(--ink-primary)',
        }}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5"
          style={{ borderBottom: '1px solid var(--border-stone)' }}
        >
          <h2 className="font-display text-lg tracking-wide">Передать поручение</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно поручений"
            className="p-1.5 rounded cursor-pointer hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto rzx-scroll">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            Поручение не принуждает к исполнению. Если адресат далеко, сообщение физически понесёт гонец,
            а по прибытии RZX оценит его с учётом усталости, доверия и обстановки.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs space-y-1.5">
              <span style={{ color: 'var(--ink-secondary)' }}>Адресат</span>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded"
                style={{
                  backgroundColor: 'rgba(14,16,13,0.9)',
                  border: '1px solid var(--border-stone)',
                  color: 'var(--ink-primary)',
                }}
              >
                {aliveSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.observedTendency}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs space-y-1.5">
              <span style={{ color: 'var(--ink-secondary)' }}>Направление</span>
              <select
                value={intentKind}
                onChange={(e) => setIntentKind(e.target.value as Mandate['intentKind'])}
                className="w-full px-3 py-2 text-sm rounded"
                style={{
                  backgroundColor: 'rgba(14,16,13,0.9)',
                  border: '1px solid var(--border-stone)',
                  color: 'var(--ink-primary)',
                }}
              >
                {INTENT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs space-y-1.5">
            <span style={{ color: 'var(--ink-secondary)' }}>Место</span>
            <select
              value={hubId}
              onChange={(e) => setHubId(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded"
              style={{
                backgroundColor: 'rgba(14,16,13,0.9)',
                border: '1px solid var(--border-stone)',
                color: 'var(--ink-primary)',
              }}
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs space-y-1.5">
            <span style={{ color: 'var(--ink-secondary)' }}>Текст намерения</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-sm rounded resize-none"
              style={{
                backgroundColor: 'rgba(14,16,13,0.9)',
                border: '1px solid var(--border-stone)',
                color: 'var(--ink-primary)',
              }}
              placeholder="Опишите задачу своими словами..."
            />
          </label>

          <div className="flex items-center justify-between text-xs pt-1" style={{ color: 'var(--ink-muted)' }}>
            <span>
              Дистанция: <strong className="font-mono-num text-[#ede4d0]">{distance} м</strong> ·{' '}
              {willBeDirect ? 'Прямая речь (слышно сразу)' : 'Доставка гонцом по местности'}
            </span>
          </div>

          {error && <p className="text-xs text-[#e07a66]">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs rounded cursor-pointer"
              style={{ border: '1px solid var(--border-stone)', color: 'var(--ink-secondary)' }}
            >
              Отмена
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded cursor-pointer"
              style={{ backgroundColor: 'var(--accent-amber)', color: '#171612' }}
            >
              <Send className="w-3.5 h-3.5" />
              Отправить поручение
            </button>
          </div>

          {mandates.length > 0 && (
            <div className="pt-3 space-y-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
              <div className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Журнал поручений ({mandates.length})
              </div>
              <div className="space-y-2 max-h-40 overflow-y-auto rzx-scroll">
                {[...mandates].reverse().slice(0, 6).map((m) => {
                  const targetName = subjects.find((s) => s.id === m.targetSubjectId)?.name ?? m.targetSubjectId;
                  return (
                    <div
                      key={m.id}
                      className="text-xs p-2.5 rounded"
                      style={{ backgroundColor: 'rgba(14,16,13,0.68)', border: '1px solid rgba(200,180,138,0.12)' }}
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="font-medium text-[#ede4d0]">{targetName}</span>
                        <span className="font-mono-num" style={{ color: m.status === 'refused' ? '#d97a66' : m.status === 'in-transit' ? '#d98a36' : '#82966a' }}>
                          {STATUS_RU[m.status]}
                        </span>
                      </div>
                      <div style={{ color: 'var(--ink-secondary)' }}>{m.interpretationNote}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
