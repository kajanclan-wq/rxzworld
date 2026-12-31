/**
 * Standalone, zero-overhead-when-detached diagnostic telemetry for the 672-card
 * NPC Action Card pipeline & RZX cognitive integration.
 *
 * Strictly separate from Observatory (never alters Observatory UI, tabs, schemas, or exports).
 */

import type { NpcActionCategory, RzxMode, RzxOperator, SharedIntent, SpeciesId, WorldState } from './types';

export interface PerCardFunnelMetrics {
  cardId: string;
  name: string;
  category: NpcActionCategory;
  worldEffect: string;
  inRepertoireCount: number;
  contextualSurfacedCount: number;
  eligibleCount: number;
  evaluatedCount: number;
  positiveRzxCount: number;
  rejectedCount: number;
  rejectedReasons: Record<string, number>;
  competedCount: number;
  selectedCount: number;
  intentAcceptedCount: number;
  intentDeferredCount: number;
  executedCount: number;
  completedCount: number;
  partialCount: number;
  blockedCount: number;
  backfiredCount: number;
  guardIntervenedCount: number;
  feedbackCommittedCount: number;
  scoreSum: number;
  rzxSignificanceSum: number;
}

export interface CardCausalTrace {
  tick: number;
  subjectId: string;
  subjectName: string;
  species: SpeciesId;
  role: string;
  situation: string;
  perceivedSummary: string;
  memorySnippets: string[];
  activeMemes: string[];
  limbicSummary: string;
  leftChannelSummary: string;
  rightChannelSummary: string;
  synthesisSummary: string;
  rzxMode: RzxMode;
  activeOperators: RzxOperator[];
  dominantToken: string;
  metaSyntaxBias: number;
  pfcSummary: string;
  competingCards: Array<{ cardId: string; name: string; weight: number; significance: number; necessity: number }>;
  chosenCardId: string;
  chosenCardName: string;
  chosenWeight: number;
  chosenReason: string;
  mappedActionKind: SharedIntent['actionKind'];
  intentAccepted: boolean;
  intentReason: string;
  executionOutcome: string;
  executionSummary: string;
  feedbackDelta: number;
  feedbackNote: string;
}

export interface CardPipelineDiagnosticTracker {
  perCard: Record<string, PerCardFunnelMetrics>;
  byCategorySelected: Record<string, number>;
  bySpeciesSelected: Record<string, number>;
  byModeSelected: Record<string, number>;
  bySituationSelected: Record<string, number>;
  totalEvaluations: number;
  totalSelections: number;
  totalRepeatSelections: number;
  totalExecuted: number;
  totalFeedbackCommitted: number;
  causalTraces: CardCausalTrace[];
  maxTraces: number;
}

const TRACKERS = new WeakMap<WorldState, CardPipelineDiagnosticTracker>();

export function attachCardDiagnostics(state: WorldState, maxTraces = 60): CardPipelineDiagnosticTracker {
  const tracker: CardPipelineDiagnosticTracker = {
    perCard: {},
    byCategorySelected: {},
    bySpeciesSelected: {},
    byModeSelected: {},
    bySituationSelected: {},
    totalEvaluations: 0,
    totalSelections: 0,
    totalRepeatSelections: 0,
    totalExecuted: 0,
    totalFeedbackCommitted: 0,
    causalTraces: [],
    maxTraces,
  };
  TRACKERS.set(state, tracker);
  return tracker;
}

export function getCardDiagnostics(state: WorldState): CardPipelineDiagnosticTracker | undefined {
  return TRACKERS.get(state);
}

export function detachCardDiagnostics(state: WorldState): void {
  TRACKERS.delete(state);
}

export function ensurePerCardMetric(
  tracker: CardPipelineDiagnosticTracker,
  cardId: string,
  name: string,
  category: NpcActionCategory,
  worldEffect: string,
): PerCardFunnelMetrics {
  let m = tracker.perCard[cardId];
  if (!m) {
    m = {
      cardId,
      name,
      category,
      worldEffect,
      inRepertoireCount: 0,
      contextualSurfacedCount: 0,
      eligibleCount: 0,
      evaluatedCount: 0,
      positiveRzxCount: 0,
      rejectedCount: 0,
      rejectedReasons: {},
      competedCount: 0,
      selectedCount: 0,
      intentAcceptedCount: 0,
      intentDeferredCount: 0,
      executedCount: 0,
      completedCount: 0,
      partialCount: 0,
      blockedCount: 0,
      backfiredCount: 0,
      guardIntervenedCount: 0,
      feedbackCommittedCount: 0,
      scoreSum: 0,
      rzxSignificanceSum: 0,
    };
    tracker.perCard[cardId] = m;
  }
  return m;
}

export function recordCausalTrace(tracker: CardPipelineDiagnosticTracker, trace: CardCausalTrace): void {
  if (tracker.causalTraces.length < tracker.maxTraces) {
    tracker.causalTraces.push(trace);
  }
}
