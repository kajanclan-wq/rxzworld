/**
 * Emergent Life Stories miner for RZX Simulation Observatory.
 * Pure, read-only analyzer that inspects real NPC logs, deeds, memories,
 * relations, learned cards, leadership/schisms, and death diagnostics to
 * surface unusual trajectories and classify patterns without inventing stories.
 */

import type { WorldState } from './types';

export type EmergentPatternKind =
  | 'habit'
  | 'ritual'
  | 'strategy'
  | 'loop'
  | 'execution_error'
  | 'leadership'
  | 'tragic_arc';

export interface EmergentLifeStory {
  subjectId: string;
  subjectName: string;
  species: string;
  factionName: string;
  alive: boolean;
  score: number;
  patternKind: EmergentPatternKind;
  patternLabelRu: string;
  headlineRu: string;
  cardSequence: string[];
  topCards: Array<{ cardId: string; label: string; count: number }>;
  deeds: string[];
  keyMemories: string[];
  kills: number;
  relationsSummary: string;
  deathSummary?: string;
  linkedEvents: Array<{ tick: number; kind: string; summary: string }>;
}

const PATTERN_LABELS: Record<EmergentPatternKind, string> = {
  habit: 'Полезная привычка',
  ritual: 'Ритуал / стиль',
  strategy: 'Личная стратегия',
  loop: 'Зацикливание',
  execution_error: 'Ошибка исполнения',
  leadership: 'Лидерство / раскол',
  tragic_arc: 'Трагическая дуга',
};

export function mineEmergentLifeStories(state: WorldState, maxStories = 24): EmergentLifeStory[] {
  const factionName = (fid?: string) =>
    state.factions.find((f) => f.id === fid)?.name ?? fid ?? 'без фракции';
  const deathLog =
    (
      state.survivalState as unknown as
        | { deathLog?: Array<{ npcId?: string; category?: string; summary?: string }> }
        | undefined
    )?.deathLog ?? [];
  const deathByNpc = new Map(deathLog.map((d) => [d.npcId ?? '', d]));

  const actionLog = state.governance?.npcActionLog ?? [];
  const auditLog = state.cardAuditLog ?? [];

  const stories: EmergentLifeStory[] = [];
  for (const s of state.subjects) {
    const myActions = actionLog.filter((a) => a.actorId === s.id);
    const myAudits = auditLog.filter((a) => a.subjectId === s.id);
    const blockedCount =
      myActions.filter((a) => a.outcome === 'blocked').length +
      myAudits.filter((a) => a.outcome === 'blocked').length;

    const cardFreq = new Map<string, { label: string; count: number }>();
    for (const a of myActions) {
      const prev = cardFreq.get(a.cardId) ?? { label: a.label, count: 0 };
      prev.count += 1;
      cardFreq.set(a.cardId, prev);
    }
    const topCards = Array.from(cardFreq.entries())
      .map(([cardId, v]) => ({ cardId, label: v.label, count: v.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    const cardSequence = myActions.slice(-8).map((a) => a.label);
    const deeds = (s.deeds ?? []).slice(-5);
    const keyMemories = s.memories
      .slice()
      .sort((a, b) => b.salience - a.salience)
      .slice(0, 4)
      .map((m) => `[t${m.tick}] ${m.summary}`);

    const linkedEvents = state.causalLog
      .filter((ev) => ev.actorIds.includes(s.id))
      .slice(-5)
      .map((ev) => ({ tick: ev.tick, kind: ev.kind, summary: ev.objectiveSummary }));

    const isLeader = state.factions.some((f) => f.leaderId === s.id);
    const death = deathByNpc.get(s.id);
    const rels = Object.values(s.relations);
    const friends = rels.filter((r) => r.trust >= 0.65).length;
    const rivals = rels.filter((r) => r.wariness >= 0.55 || r.trust <= 0.3).length;
    const kills = s.kills ?? 0;

    // Classify pattern honestly from real observations
    const maxSingleShare =
      myActions.length >= 3 && topCards[0] ? topCards[0].count / myActions.length : 0;
    let patternKind: EmergentPatternKind = 'habit';
    if (blockedCount >= 2 && blockedCount >= myActions.length * 0.5) {
      patternKind = 'execution_error';
    } else if (maxSingleShare >= 0.72 && myActions.length >= 3) {
      patternKind = 'loop';
    } else if (isLeader || deeds.some((d) => /откол|возглав|лидер|старост/i.test(d))) {
      patternKind = 'leadership';
    } else if (!s.alive && (kills > 0 || deeds.length > 0 || linkedEvents.length > 0)) {
      patternKind = 'tragic_arc';
    } else if (cardFreq.size >= 3 && myActions.length >= 4) {
      patternKind = 'strategy';
    } else if (myActions.length >= 2 && topCards[0] && /ритуал|песн|традиц|кост|памят|обыча/i.test(topCards[0].label)) {
      patternKind = 'ritual';
    }

    const score =
      deeds.length * 3.0 +
      kills * 2.5 +
      (isLeader ? 5.0 : 0) +
      myActions.length * 1.1 +
      cardFreq.size * 1.3 +
      blockedCount * 1.5 +
      linkedEvents.length * 1.0 +
      Object.keys(s.rzx?.cardOutcomeMemory ?? {}).length * 0.8 +
      (death ? 1.2 : 0) +
      (s.memories.length > 5 ? 1.0 : 0);

    if (score < 1.5) continue;

    const headlineRu = isLeader
      ? `Предводитель фракции «${factionName(s.factionId)}» (${deeds[0] ?? `${kills} побед`})`
      : patternKind === 'execution_error'
        ? `Частые сбои исполнения (${blockedCount} blocked) — «${topCards[0]?.label ?? 'действия'}»`
        : patternKind === 'loop'
          ? `Повторяющийся цикл: «${topCards[0]?.label ?? '—'}» (${topCards[0]?.count ?? 0}/${myActions.length})`
          : deeds.length > 0
            ? deeds[deeds.length - 1]
            : topCards[0]
              ? `Сформировал манеру: «${topCards[0].label}» (${cardFreq.size} разных карт)`
              : !s.alive && death
                ? `Погиб (${death.category ?? 'unknown'}): ${death.summary ?? ''}`
                : `Наблюдаемый путь (${s.rzx.sharedIntent.actionKind})`;

    stories.push({
      subjectId: s.id,
      subjectName: s.name,
      species: s.species ?? s.biology?.species ?? 'human',
      factionName: factionName(s.factionId),
      alive: s.alive,
      score: Number(score.toFixed(2)),
      patternKind,
      patternLabelRu: PATTERN_LABELS[patternKind],
      headlineRu,
      cardSequence,
      topCards,
      deeds,
      keyMemories,
      kills,
      relationsSummary: `друзей: ${friends}, соперников: ${rivals}, контактов: ${rels.length}`,
      deathSummary: death ? `${death.category ?? 'unknown'} — ${death.summary ?? ''}` : undefined,
      linkedEvents,
    });
  }

  return stories.sort((a, b) => b.score - a.score).slice(0, maxStories);
}
