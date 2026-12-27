import {
  DECREE_CARDS,
  DECREE_CATEGORY_LABELS_RU,
  getDecreeCardById,
  REVOKE_CARD_ID,
} from './decreeCards';
import { issueDecree, computeDecreeKnowledgeStats } from './governance';
import { applyFeedbackLoop, hashString } from './rzx';
import { scoreOrgCardFit } from './multifaction';
import { computeFactionLeaderCardBoost } from './speciesHostility';
import {
  RESONANT_TOKEN_IDS,
  type AdvisorCardScore,
  type AdvisorEpistemicFact,
  type AdvisorEvent,
  type AdvisorEventCategory,
  type AdvisorHistoryEntry,
  type AdvisorOffer,
  type AdvisorSettings,
  type AdvisorState,
  type DecreeCardDefinition,
  type DecreeCategory,
  type DecreeTargetScope,
  type ResonantTokenId,
  type RulerCognitiveSnapshot,
  type RzxState,
  type SettlementHub,
  type WorldState,
} from './types';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const DEFAULT_SETTINGS: AdvisorSettings = {
  frequency: 'standard',
  timeMode: 'pause',
  showResonanceExplanation: false,
  autoCloseStale: true,
  enableJournal: true,
  selectionMode: 'manual',
};

export const ADVISOR_CATEGORY_LABELS_RU: Record<AdvisorEventCategory, string> = {
  political: 'Политическое',
  economic: 'Экономическое',
  military: 'Военное',
  social: 'Социальное',
  personal: 'Личное (RZX)',
  unexpected: 'Необычное',
};

const SCOPE_LABELS_RU: Record<DecreeTargetScope, string> = {
  realm: 'государство',
  castle: 'замок',
  'own-hub': 'своё поселение',
  'foreign-hub': 'чужое поселение',
  military: 'армия и стража',
  vassals: 'вассалы',
};

const EVENT_CATEGORY_THEMATIC_DECREES: Record<AdvisorEventCategory, DecreeCategory[]> = {
  political: ['diplomacy', 'guard', 'roads', 'taxation'],
  economic: ['food', 'agriculture', 'trade', 'labor', 'taxation'],
  military: ['military', 'guard', 'roads', 'food'],
  social: ['social', 'household', 'guard', 'diplomacy'],
  personal: ['social', 'household', 'diplomacy', 'roads'],
  unexpected: ['social', 'household', 'construction', 'roads'],
};

const TOKEN_SHORT_RU: Record<ResonantTokenId, string> = {
  'αορατη-πυκνωση-επικοινωνιας': 'плотность связи',
  'προλεκτικη-κοινοτητα-υφης': 'доязык. общность',
  'ελασματικη-συνυφανση-καθρεπτισμου': 'пластинч. отражение',
  'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 'эмпатич. неясность',
  'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 'энтропия смысла',
  'ανασταλτικη-συνενοηση': 'сдержив. согласование',
  'πολυεστιακη-ημιφωτιση': 'многофокус. полусвет',
  'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 'метадиалект. резонанс',
};

function computeHubUnrest(state: WorldState, hubId: string): number {
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hubId);
  if (residents.length === 0) return 0.12;
  const avgThreat = residents.reduce((a, s) => a + s.rzx.limbic.threat, 0) / residents.length;
  const avgDisob = residents.reduce((a, s) => a + (s.disobedienceScore ?? 0), 0) / residents.length;
  return clamp01(avgThreat * 0.55 + avgDisob * 0.45);
}

export function createInitialAdvisorState(_seed: number): AdvisorState {
  return {
    queue: [],
    activeEventId: null,
    history: [],
    settings: { ...DEFAULT_SETTINGS },
    lastScanTick: 0,
    lastOfferedTickByCard: {},
    recentOfferCountsByCard: {},
    eventCooldowns: {},
    totalEventsDetected: 0,
    totalOffersPresented: 0,
    totalChoicesMade: 0,
    totalDeferrals: 0,
    totalDismissals: 0,
    lastKnownGrainTotal: 0,
    lastKnownCasualties: 0,
    lastKnownSchisms: 0,
    lastKnownArrests: 0,
    lastKnownContested: 0,
    lastKnownNpcActions: 0,
    lastKnownInformalChallenges: 0,
    lastKnownRulerConflict: 0,
  };
}

export function ensureAdvisorState(state: WorldState): AdvisorState {
  if (!state.advisor) {
    state.advisor = createInitialAdvisorState(state.seed);
  }
  if (!state.advisor.settings) {
    state.advisor.settings = { ...DEFAULT_SETTINGS };
  }
  if (!state.advisor.settings.selectionMode) {
    state.advisor.settings.selectionMode = 'manual';
  }
  if (!Array.isArray(state.advisor.autoChoiceHistory)) {
    state.advisor.autoChoiceHistory = [];
  }
  return state.advisor;
}

function getCastleHub(state: WorldState): SettlementHub | undefined {
  return state.hubs.find((h) => h.kind === 'keep') ?? state.hubs[0];
}

function isHubKnownToRuler(state: WorldState, hub: SettlementHub): { known: boolean; reliability: number; source: AdvisorEpistemicFact['source']; stale: boolean } {
  const castle = getCastleHub(state);
  if (!castle || hub.id === castle.id) {
    return { known: true, reliability: 0.98, source: 'direct', stale: false };
  }
  if (state.ablation.infoLocalityEnabled === false) {
    return { known: true, reliability: 0.92, source: 'direct', stale: false };
  }
  const hasRecentCourier = state.governance.transmissions.some(
    (t) =>
      (t.toHubId === castle.id && t.fromHubId === hub.id) ||
      (t.fromHubId === castle.id && t.toHubId === hub.id && t.status === 'delivered' && state.tick - t.startedTick < 90),
  );
  const sameFaction = hub.factionId === castle.factionId;
  if (hasRecentCourier) {
    return { known: true, reliability: 0.84, source: 'courier', stale: false };
  }
  if (sameFaction) {
    return { known: true, reliability: 0.68, source: 'courier', stale: true };
  }
  return { known: true, reliability: 0.42, source: 'rumor', stale: true };
}

/**
 * Pure read-only cognitive snapshot of the ruler's live RZX state.
 * Never mutates playerRzx or freezes cognition.
 */
export function buildRulerCognitiveSnapshot(
  state: WorldState,
  customRzx?: RzxState,
  rulerId = 'player',
): RulerCognitiveSnapshot {
  const rzx = customRzx ?? state.governance.playerRzx;
  const tokenActivations = {} as Record<ResonantTokenId, number>;
  const tokenBiases = {} as Record<ResonantTokenId, number>;
  let tokenSum = 0;
  for (const tok of RESONANT_TOKEN_IDS) {
    const t = rzx.tokens[tok];
    tokenActivations[tok] = t.activation;
    tokenBiases[tok] = t.bias;
    tokenSum += t.activation;
  }

  const tDensity = tokenActivations['αορατη-πυκνωση-επικοινωνιας'];
  const tPreverbal = tokenActivations['προλεκτικη-κοινοτητα-υφης'];
  const tEntropy = tokenActivations['εντροπικη-πληροφορικοτητα-καθρεπτισμου'];
  const tInhibit = tokenActivations['ανασταλτικη-συνενοηση'];
  const tPoly = tokenActivations['πολυεστιακη-ημιφωτιση'];
  const tMeta = tokenActivations['μεταδιαλεκτικος-συναισθητικος-συντονισμος'];

  // Dialectic tension emerges from opposing cognitive currents
  const tensionA = Math.abs(tEntropy - tInhibit);
  const tensionB = Math.abs(rzx.limbic.threat - rzx.limbic.opportunity);
  const tensionC = Math.abs(rzx.prefrontal.focus - rzx.prefrontal.conflictLoad);
  const dialecticTension = clamp01((tensionA + tensionB + (1 - tensionC)) / 2.2);

  // Mirror trust / uncertainty averaged over subjects visible to the ruler
  const mirrorEntries = Object.values(rzx.mirror ?? {});
  const living = state.subjects.filter((s) => s.alive);
  let avgMirrorTrust = 0.55;
  let avgMirrorWariness = 0.25;
  if (mirrorEntries.length > 0) {
    avgMirrorTrust = mirrorEntries.reduce((a, m) => a + m.perceivedTrustworthiness, 0) / mirrorEntries.length;
    avgMirrorWariness = mirrorEntries.reduce((a, m) => a + m.uncertainty, 0) / mirrorEntries.length;
  } else if (living.length > 0) {
    const ownHub = getCastleHub(state);
    const localMirrors = living
      .filter((s) => !ownHub || s.homeHubId === ownHub.id)
      .flatMap((s) => Object.values(s.rzx.mirror ?? {}));
    if (localMirrors.length > 0) {
      avgMirrorTrust = localMirrors.reduce((a, m) => a + m.perceivedTrustworthiness, 0) / localMirrors.length;
      avgMirrorWariness = localMirrors.reduce((a, m) => a + m.uncertainty, 0) / localMirrors.length;
    }
  }

  // Memory counts & active memes from ruler history & local sphere
  const castle = getCastleHub(state);
  const courtSubjects = castle ? living.filter((s) => s.homeHubId === castle.id) : living.slice(0, 8);
  const leftMemoryCount = state.governance.playerDecreeHistory.length;
  const rightMemoryCount = Object.values(state.governance.playerRejectedCardIds ?? {}).reduce((a, b) => a + b, 0);
  const integratedMemoryCount = rzx.lastFeedback.length + leftMemoryCount;

  const recentFeedbackValence =
    rzx.lastFeedback.length > 0
      ? rzx.lastFeedback
          .slice(-6)
          .reduce((acc, f) => acc + (f.actualOutcome - 0.5) * 2, 0) / Math.min(6, rzx.lastFeedback.length)
      : rzx.limbic.valence;

  const recentCategories: Record<string, number> = {};
  for (const h of state.governance.playerDecreeHistory.slice(-10)) {
    const def = getDecreeCardById(h.cardId);
    if (def) recentCategories[def.category] = (recentCategories[def.category] ?? 0) + 1;
  }

  const memeSet = new Set<string>(rzx.leftChannel.activeConcepts.slice(0, 5));
  for (const s of courtSubjects.slice(0, 6)) {
    for (const c of s.rzx.leftChannel.activeConcepts.slice(0, 2)) memeSet.add(c);
  }
  const activeMemes = [...memeSet].slice(0, 8);

  const avgToken = tokenSum / RESONANT_TOKEN_IDS.length;
  const contradictionLoad = clamp01(rzx.prefrontal.conflictLoad * 0.6 + dialecticTension * 0.4);

  return {
    tick: state.tick,
    rulerId,
    mode: rzx.mode,
    activeOperators: [...rzx.activeOperators],
    tokenActivations,
    tokenBiases,
    limbic: { ...rzx.limbic },
    prefrontal: { ...rzx.prefrontal },
    leftChannel: {
      semanticCoherence: rzx.leftChannel.semanticCoherence,
      activeConcepts: [...rzx.leftChannel.activeConcepts],
      vocabStyle: rzx.leftChannel.vocabStyle,
    },
    rightChannel: { ...rzx.rightChannel },
    dialecticTension,
    activeMemes,
    avgMirrorTrust: clamp01(avgMirrorTrust),
    avgMirrorWariness: clamp01(avgMirrorWariness),
    leftMemoryCount,
    rightMemoryCount,
    integratedMemoryCount,
    recentFeedbackValence: Math.max(-1, Math.min(1, recentFeedbackValence)),
    recentCategories,
    contradictionLoad,
    needsSummary: {
      controlNeed: clamp01(rzx.limbic.threat * 0.55 + tInhibit * 0.35 + (1 - avgMirrorTrust) * 0.2),
      recognitionNeed: clamp01(tDensity * 0.5 + tPoly * 0.35 + Math.max(0, rzx.limbic.valence) * 0.25),
      securityNeed: clamp01(rzx.limbic.threat * 0.7 + rzx.prefrontal.inhibition * 0.3),
      noveltyNeed: clamp01(rzx.limbic.opportunity * 0.45 + tEntropy * 0.4 + (rzx.mode === 'translogical' ? 0.25 : 0)),
      materialNeed: clamp01(rzx.rightChannel.affordanceScore * 0.45 + rzx.prefrontal.focus * 0.4 + (1 - avgToken) * 0.15),
      symbolicNeed: clamp01(tMeta * 0.45 + tPreverbal * 0.35 + (rzx.mode === 'translogical' ? 0.25 : 0)),
    },
  };
}

/**
 * Procedural Russian narration grounded strictly in facts known to the ruler.
 * Never reveals hidden secrets or unverified world state as fact.
 */
export function generateAdvisorNarration(
  event: Pick<AdvisorEvent, 'category' | 'title' | 'facts' | 'uncertainties' | 'changedWhileOpen'>,
  reliabilityAvg: number,
): string {
  const opener =
    event.category === 'economic'
      ? 'Ваше величество, из хозяйственных докладов поступают тревожные вести.'
      : event.category === 'military'
        ? 'Ваше величество, дозорные и гонцы передают военные известия.'
        : event.category === 'political'
          ? 'Ваше величество, в отношениях с наместниками и дворами произошёл сдвиг.'
          : event.category === 'social'
            ? 'Ваше величество, в настроениях жителей заметно усилилось движение.'
            : event.category === 'personal'
              ? 'Ваше величество, вы сами заметно сменили настрой после недавних решений.'
              : 'Ваше величество, произошло нечто необычное среди подданных.';

  const primaryFacts = event.facts
    .slice(0, 3)
    .map((f) => {
      if (f.source === 'rumor') return `По слухам, ${f.text.charAt(0).toLowerCase()}${f.text.slice(1)}`;
      if (f.stale) return `По прежним сведениям, ${f.text.charAt(0).toLowerCase()}${f.text.slice(1)}`;
      return f.text;
    })
    .join(' ');

  const unc =
    event.uncertainties.length > 0
      ? ` Пока неизвестно: ${event.uncertainties[0].charAt(0).toLowerCase()}${event.uncertainties[0].slice(1)}.`
      : reliabilityAvg < 0.65
        ? ' Однако сведения отрывочны и требуют проверки.'
        : '';

  const shift = event.changedWhileOpen
    ? ' Обратите внимание: с момента обнаружения обстановка уже изменилась.'
    : '';

  return `${opener} ${primaryFacts}${unc}${shift}`.trim();
}

function getSignificanceThreshold(freq: AdvisorSettings['frequency']): number {
  if (freq === 'critical') return 0.72;
  if (freq === 'reduced') return 0.52;
  return 0.36;
}

/**
 * Check whether a decree card can physically & legally be issued for the event's scope right now.
 * Returns real availabilityConfidence and Russian constraint strings.
 */
function evaluateCardAvailability(
  state: WorldState,
  card: DecreeCardDefinition,
  event: AdvisorEvent,
): { available: boolean; confidence: number; targetScope: DecreeTargetScope; targetHubId?: string; constraints: string[] } {
  const castle = getCastleHub(state);
  const constraints: string[] = [];

  if (card.id === REVOKE_CARD_ID) {
    return {
      available: false,
      confidence: 0,
      targetScope: 'realm',
      constraints: ['Используется только через отдельный выбор известного указа'],
    };
  }

  let targetScope: DecreeTargetScope = card.targetTypes[0] ?? 'realm';
  let targetHubId: string | undefined;

  if (event.affectedHubIds.length > 0) {
    const firstHub = state.hubs.find((h) => h.id === event.affectedHubIds[0]);
    if (firstHub) {
      const isPlayerOwned = !castle || firstHub.factionId === castle.factionId;
      if (isPlayerOwned && card.targetTypes.includes('own-hub')) {
        targetScope = 'own-hub';
        targetHubId = firstHub.id;
      } else if (!isPlayerOwned && card.targetTypes.includes('foreign-hub')) {
        targetScope = 'foreign-hub';
        targetHubId = firstHub.id;
      }
    }
  }

  if (targetScope === 'own-hub' && !targetHubId && castle) {
    targetHubId = castle.id;
  }

  // Real physical/institutional readiness checks
  let confidence = 0.86;
  const activeCouriers = state.hubs.filter((h) => h.id !== castle?.id).length;
  if (targetScope === 'realm' && activeCouriers > 0) {
    const badRoads = state.roads.filter((r) => r.wear > 0.7 || r.blocked).length;
    if (badRoads > 0) {
      confidence -= Math.min(0.28, badRoads * 0.08);
      constraints.push('часть дорог изношена или перекрыта — гонцы могут задержаться');
    }
  }

  if (castle && targetScope === 'own-hub' && targetHubId) {
    const hub = state.hubs.find((h) => h.id === targetHubId);
    if (!hub) {
      return { available: false, confidence: 0, targetScope, targetHubId, constraints: ['целевое поселение не существует'] };
    }
    if (hub.factionId !== castle.factionId) {
      return {
        available: false,
        confidence: 0.08,
        targetScope,
        targetHubId,
        constraints: ['неподконтрольное поселение — прямой указ невозможен'],
      };
    }
  }

  if (targetScope === 'military' || card.category === 'military' || card.category === 'guard') {
    const guards = state.subjects.filter((s) => s.alive && s.isGuard).length;
    if (guards === 0) {
      confidence -= 0.45;
      constraints.push('не хватает стражи для исполнения');
    }
  }

  if (card.category === 'trade' || card.effectParams.taxGrainPerTick) {
    if ((castle?.stores.grain ?? 0) < 12) {
      confidence -= 0.22;
      constraints.push('скудные запасы зерна в замке');
    }
  }

  if (state.weather === 'rain' || state.weather === 'snow') {
    confidence -= 0.06;
    constraints.push('непогода замедляет доставку грамот');
  }

  if (targetScope === 'vassals') {
    const vassals = state.hubs.filter((h) => h.id !== castle?.id && h.factionId === castle?.factionId);
    if (vassals.length === 0) {
      return {
        available: false,
        confidence: 0.12,
        targetScope,
        targetHubId,
        constraints: ['нет подчинённых поселений для рассылки'],
      };
    }
  }

  if (constraints.length === 0) {
    constraints.push('ограничений не выявлено');
  }

  return {
    available: true,
    confidence: clamp01(confidence),
    targetScope,
    targetHubId,
    constraints,
  };
}

/**
 * Core RZX Resonance Matcher (§6.1).
 * When advisorRzxEnabled is true (default), selection is dominated by RulerCognitiveSnapshot
 * (tokens, DialecticField, mode, operators, Limbic emotions, PFC, memes, memory, feedback).
 * Thematic link to the event is ONLY a tiny secondary modifier (<= 0.08).
 *
 * When advisorRzxEnabled is false (ablation mode), falls back to purely thematic matching
 * so ablation tests prove RZX genuinely drives the three-card selection.
 */
export function scoreCardForAdvisor(
  card: DecreeCardDefinition,
  snapshot: RulerCognitiveSnapshot,
  event: AdvisorEvent,
  state: WorldState,
  useRzx: boolean,
): AdvisorCardScore {
  const advisor = ensureAdvisorState(state);
  const avail = evaluateCardAvailability(state, card, event);
  const matchedParams: string[] = [];
  const conflictingParams: string[] = [];

  // Thematic relevance computed for diagnostics AND ablation mode only
  const themeCats = EVENT_CATEGORY_THEMATIC_DECREES[event.category] ?? [];
  const thematicMatch = themeCats.includes(card.category);
  const thematicRelevance = thematicMatch
    ? clamp01(0.76 - card.rzxProfile.absurdity * 0.25)
    : clamp01(0.18 + (card.category === 'diplomacy' || card.category === 'social' ? 0.1 : 0));

  // Pure RZX resonance across all snapshot dimensions
  let tokenDot = 0;
  let tokenMag = 0;
  const tokPairs: Array<{ tok: ResonantTokenId; prod: number }> = [];
  for (const tok of RESONANT_TOKEN_IDS) {
    const rVal = clamp01(snapshot.tokenActivations[tok] + Math.max(0, snapshot.tokenBiases[tok]) * 0.65);
    const cVal = card.rzxProfile.tokenAffinity[tok];
    const prod = rVal * cVal;
    tokenDot += prod;
    tokenMag += cVal;
    tokPairs.push({ tok, prod });
  }
  tokPairs.sort((a, b) => b.prod - a.prod);
  const tokenScore = tokenDot / Math.max(0.5, tokenMag);
  if (tokPairs[0].prod > 0.36) {
    matchedParams.push(`токен ${tokPairs[0].tok} (${TOKEN_SHORT_RU[tokPairs[0].tok]})`);
  }

  const modeScore = card.rzxProfile.modeAffinity[snapshot.mode] ?? 0.35;
  if (modeScore >= 0.65) matchedParams.push(`режим ${snapshot.mode}`);
  else if (modeScore < 0.3) conflictingParams.push(`нехарактерный режим ${snapshot.mode}`);

  const opScore =
    snapshot.activeOperators.length > 0
      ? snapshot.activeOperators.reduce((acc, op) => acc + (card.rzxProfile.operatorAffinity[op] ?? 0.3), 0) /
        snapshot.activeOperators.length
      : 0.35;
  if (opScore >= 0.62) matchedParams.push(`операторы ${snapshot.activeOperators.slice(0, 2).join('/')}`);

  // Emotional / limbic & PFC compatibility
  let needsFit = 0.5;
  if (card.category === 'social' || card.category === 'household') {
    needsFit = clamp01(snapshot.needsSummary.recognitionNeed * 0.55 + snapshot.needsSummary.symbolicNeed * 0.45);
    if (needsFit > 0.6) matchedParams.push('потребность в признании и символе');
  } else if (card.category === 'guard' || card.category === 'military') {
    needsFit = clamp01(snapshot.needsSummary.controlNeed * 0.55 + snapshot.needsSummary.securityNeed * 0.45);
    if (needsFit > 0.6) matchedParams.push('тяга к контролю и безопасности');
  } else if (card.category === 'food' || card.category === 'agriculture' || card.category === 'trade' || card.category === 'labor') {
    needsFit = clamp01(snapshot.needsSummary.materialNeed * 0.75 + snapshot.prefrontal.focus * 0.25);
    if (needsFit > 0.6) matchedParams.push('фокус на материальных ресурсах');
  } else if (card.category === 'diplomacy') {
    needsFit = clamp01(snapshot.avgMirrorTrust * 0.45 + snapshot.needsSummary.recognitionNeed * 0.35 + snapshot.prefrontal.horizon * 0.2);
    if (needsFit > 0.6) matchedParams.push('ориентация на связи и статус');
  } else {
    needsFit = clamp01(snapshot.needsSummary.noveltyNeed * 0.55 + snapshot.needsSummary.symbolicNeed * 0.45);
  }

  // Dialectic tension & absurdity resonance (no hidden quota — emerges from ruler state!)
  const rulerAbsurdityPref = clamp01(
    (snapshot.mode === 'translogical' ? 0.78 : 0.24) +
      snapshot.needsSummary.symbolicNeed * 0.32 +
      snapshot.contradictionLoad * 0.22 -
      snapshot.prefrontal.focus * 0.28 -
      snapshot.prefrontal.inhibition * 0.16,
  );
  const absurdityFit = clamp01(1 - Math.abs(card.rzxProfile.absurdity - rulerAbsurdityPref) * 1.15);
  if (card.rzxProfile.absurdity >= 0.68 && rulerAbsurdityPref >= 0.55) {
    matchedParams.push('высокий резонанс с транслог./символич. склонностью');
  } else if (card.rzxProfile.absurdity >= 0.68 && rulerAbsurdityPref < 0.32) {
    conflictingParams.push('избыточный абсурд при прагматичном фокусе');
  }

  // Active meme / concept resonance
  const memeOverlap = snapshot.activeMemes.some(
    (m) => card.historicalFeedbackTags.some((t) => t.includes(m.slice(0, 4))) || card.description.toLowerCase().includes(m.toLowerCase().slice(0, 5)),
  );
  const memeBonus = memeOverlap ? 0.08 : 0;
  if (memeOverlap) matchedParams.push('совпадение с активными мемами');

  // Historical feedback & habit tendency (repeating chosen categories gently reinforces them, rejected ones fade)
  const catHabit = Math.min(1, (snapshot.recentCategories[card.category] ?? 0) / 4);
  const rejectionCount = state.governance.playerRejectedCardIds[card.id] ?? 0;
  const feedbackMod = clamp01(0.5 + snapshot.recentFeedbackValence * 0.2 + catHabit * 0.18 - rejectionCount * 0.08);
  if (rejectionCount > 0) conflictingParams.push(`ранее отклонялась (${rejectionCount}×)`);
  if (catHabit >= 0.5) matchedParams.push('устойчивая привычка к категории');

  // Contradiction affinity (high internal conflict pushes disruptive/ambiguous choices)
  const contradictionFit = clamp01(
    1 - Math.abs(card.rzxProfile.ambiguity - snapshot.contradictionLoad) * 0.85,
  );

  // Organizational state fit (never a hard race lock!)
  const playerCap = state.hubs.find((h) => h.factionId === 'faction-player' && h.kind === 'keep') ?? state.hubs[0];
  const orgFit = card.orgReq ? scoreOrgCardFit(card, playerCap?.orgProfile) : 0.5;
  if (card.orgReq && orgFit >= 0.72) matchedParams.push('соответствует оргсостоянию общества');

  // Pure RZX score — thematic link is NOT dominant!
  const rzxComponent = clamp01(
    tokenScore * 0.28 +
      modeScore * 0.15 +
      opScore * 0.08 +
      needsFit * 0.16 +
      absurdityFit * 0.11 +
      contradictionFit * 0.08 +
      feedbackMod * 0.07 +
      orgFit * 0.07 +
      memeBonus,
  );

  // Tiny contextual modifier so event never overrides RZX profile
  const contextModifier = useRzx ? (thematicMatch ? 0.045 : 0) : 0;

  // Natural recency penalty from AdvisorHistory (does not forbid repeats if resonance stays genuinely dominant)
  const lastOffTick = advisor.lastOfferedTickByCard[card.id];
  const sinceOffer = lastOffTick !== undefined ? state.tick - lastOffTick : 999;
  const repeatCount = advisor.recentOfferCountsByCard[card.id] ?? 0;
  const noveltyAdjust = sinceOffer < 45 ? -0.11 : repeatCount > 2 ? -Math.min(0.12, repeatCount * 0.025) : 0;

  // Shared faction-leader card rebalancing (identical algorithm for player & NPC leaders!)
  const facBoost = computeFactionLeaderCardBoost(card, state, 'player', playerCap);
  if (facBoost.reason && facBoost.boost > 0.05) {
    matchedParams.push(facBoost.reason);
  }

  const finalScore = useRzx
    ? clamp01(rzxComponent + contextModifier + noveltyAdjust + facBoost.boost)
    : clamp01(thematicRelevance * 0.84 + (avail.available ? 0.12 : 0) + noveltyAdjust * 0.5 + facBoost.boost * 0.35);

  // Honest costs / consequences from card definition (never invented forecasts)
  const knownCosts: string[] = [];
  if (card.effectParams.taxGrainPerTick) knownCosts.push(`подать зерном (~${card.effectParams.taxGrainPerTick.toFixed(1)}/т.)`);
  if ((card.effectParams.laborDrag ?? 0) > 0.05) knownCosts.push(`нагрузка на труд +${Math.round((card.effectParams.laborDrag ?? 0) * 100)}%`);
  if (card.effectParams.courierSpeedMult && card.effectParams.courierSpeedMult < 1) knownCosts.push('замедляет гонцов');
  if (knownCosts.length === 0) knownCosts.push('прямых материальных затрат не указано');

  const knownConsequences = card.immediateEffects.length > 0
    ? [card.immediateEffects[0], ...(card.evasionConsequences[0] ? [card.evasionConsequences[0]] : [])]
    : ['последствия проявятся через исполнителей и пока не определены'];

  const selectionReason = useRzx
    ? matchedParams.length > 0
      ? `Резонанс: ${matchedParams.slice(0, 2).join(', ')}`
      : `Резонанс с режимом ${snapshot.mode}`
    : thematicMatch
      ? 'Тематическое решение проблемы (режим абляции)'
      : 'Запасной вариант (режим абляции)';

  return {
    cardId: card.id,
    title: card.title,
    category: card.category,
    resonanceScore: Number(finalScore.toFixed(4)),
    rzxComponent: Number(rzxComponent.toFixed(4)),
    contextModifier: Number(contextModifier.toFixed(4)),
    noveltyAdjust: Number(noveltyAdjust.toFixed(4)),
    thematicRelevance: Number(thematicRelevance.toFixed(4)),
    availabilityConfidence: Number(avail.confidence.toFixed(2)),
    available: avail.available,
    targetScope: avail.targetScope,
    targetHubId: avail.targetHubId,
    constraints: avail.constraints,
    knownCosts,
    knownConsequences,
    matchedParams,
    conflictingParams,
    exclusionReason: avail.available ? undefined : avail.constraints[0],
    selectionReason,
  };
}

/**
 * Selects exactly up to 3 cards from the SHARED DECREE_CARDS library.
 * Strictly zero quotas for useful/absurd/on-topic cards!
 */
export function selectAdvisorTrio(
  state: WorldState,
  event: AdvisorEvent,
  snapshot: RulerCognitiveSnapshot,
  forceMode?: 'rzx' | 'thematic_ablation',
): AdvisorOffer {
  const useRzx = forceMode ? forceMode === 'rzx' : state.ablation.advisorRzxEnabled !== false;
  const pool = DECREE_CARDS.filter((c) => c.id !== REVOKE_CARD_ID);
  const allScored = pool
    .map((c) => scoreCardForAdvisor(c, snapshot, event, state, useRzx))
    .sort((a, b) => {
      if (b.resonanceScore !== a.resonanceScore) return b.resonanceScore - a.resonanceScore;
      return hashString(a.cardId + event.id) - hashString(b.cardId + event.id);
    });

  const excludedSamples: Array<{ cardId: string; title: string; reason: string }> = [];
  const chosen: AdvisorCardScore[] = [];

  for (const item of allScored) {
    if (chosen.length >= 3) break;
    if (!item.available) {
      if (excludedSamples.length < 6) {
        excludedSamples.push({ cardId: item.cardId, title: item.title, reason: item.exclusionReason ?? 'недоступно' });
      }
      continue;
    }
    chosen.push(item);
  }

  // Fallback if fewer than 3 strictly available cards exist (never invent fake cards!)
  if (chosen.length < 3) {
    for (const item of allScored) {
      if (chosen.length >= 3) break;
      if (chosen.some((c) => c.cardId === item.cardId)) continue;
      chosen.push(item);
    }
  }

  const advisor = ensureAdvisorState(state);
  const modeUsed: 'rzx' | 'thematic_ablation' = useRzx ? 'rzx' : 'thematic_ablation';

  const rationaleSummary = useRzx
    ? `Выбрано по когнитивному резонансу правителя (режим ${snapshot.mode}, напр. диалектики ${Math.round(snapshot.dialecticTension * 100)}%, конфликт ${Math.round(snapshot.contradictionLoad * 100)}%).`
    : 'Режим абляции: карточки подобраны по тематической релевантности событию без RZX-резонанса.';

  return {
    id: `advoff-${state.nextId++}`,
    eventId: event.id,
    eventVersion: event.version,
    createdTick: state.tick,
    snapshot,
    modeUsed,
    cards: chosen,
    consideredCount: allScored.length,
    topConsidered: allScored.slice(0, 12),
    excludedSamples,
    rationaleSummary,
  };
}

function upsertOrMergeEvent(
  state: WorldState,
  candidate: {
    signature: string;
    category: AdvisorEventCategory;
    title: string;
    significance: number;
    urgency: number;
    threatLevel: number;
    affectedHubIds: string[];
    affectedSubjectIds: string[];
    facts: AdvisorEpistemicFact[];
    uncertainties: string[];
    cooldownTicks: number;
  },
): AdvisorEvent | null {
  const advisor = ensureAdvisorState(state);
  const threshold = getSignificanceThreshold(advisor.settings.frequency);
  if (candidate.significance < threshold) return null;

  // Respect cooldown so the same event does not nag every tick
  const coolUntil = advisor.eventCooldowns[candidate.signature] ?? 0;
  const existing = advisor.queue.find(
    (e) =>
      e.signature === candidate.signature &&
      (e.status === 'queued' || e.status === 'active' || e.status === 'deferred'),
  );

  const reliabilityAvg =
    candidate.facts.length > 0
      ? candidate.facts.reduce((a, f) => a + f.reliability, 0) / candidate.facts.length
      : 0.5;

  if (existing) {
    const materialShift =
      Math.abs(candidate.significance - existing.significance) >= 0.14 ||
      candidate.facts.length > existing.facts.length ||
      candidate.affectedHubIds.some((id) => !existing.affectedHubIds.includes(id));

    if (materialShift) {
      existing.version += 1;
      existing.updatedTick = state.tick;
      existing.significance = Math.max(existing.significance, candidate.significance);
      existing.urgency = Math.max(existing.urgency, candidate.urgency);
      existing.threatLevel = Math.max(existing.threatLevel, candidate.threatLevel);
      existing.facts = candidate.facts;
      existing.uncertainties = candidate.uncertainties;
      existing.episodeCount += 1;
      existing.affectedHubIds = [...new Set([...existing.affectedHubIds, ...candidate.affectedHubIds])];
      if (existing.status === 'active' || existing.lastOffer) {
        existing.changedWhileOpen = true;
        existing.staleNote = 'С момента первого доклада ситуация уже изменилась.';
      }
      existing.narration = generateAdvisorNarration(existing, reliabilityAvg);
      return existing;
    }
    return null;
  }

  if (state.tick < coolUntil) return null;

  const ev: AdvisorEvent = {
    id: `advev-${state.nextId++}`,
    signature: candidate.signature,
    category: candidate.category,
    title: candidate.title,
    narration: '',
    detectedTick: state.tick,
    updatedTick: state.tick,
    significance: Number(clamp01(candidate.significance).toFixed(3)),
    urgency: Number(clamp01(candidate.urgency).toFixed(3)),
    threatLevel: Number(clamp01(candidate.threatLevel).toFixed(3)),
    affectedHubIds: candidate.affectedHubIds,
    affectedSubjectIds: candidate.affectedSubjectIds,
    relatedEventIds: [],
    facts: candidate.facts,
    uncertainties: candidate.uncertainties,
    status: 'queued',
    version: 1,
    episodeCount: 1,
  };
  ev.narration = generateAdvisorNarration(ev, reliabilityAvg);

  advisor.queue.push(ev);
  advisor.eventCooldowns[candidate.signature] = state.tick + candidate.cooldownTicks;
  advisor.totalEventsDetected += 1;
  return ev;
}

/**
 * Real SignificantEventDetector reading ONLY genuine simulation state
 * and filtering details through the ruler's epistemic limits.
 */
export function detectSignificantEvents(state: WorldState): AdvisorEvent[] {
  const advisor = ensureAdvisorState(state);
  const castle = getCastleHub(state);
  const created: AdvisorEvent[] = [];

  // 1. ECONOMIC: Real grain scarcity in hubs known to the ruler
  const lowGrainHubs = state.hubs.filter((h) => h.stores.grain < 28);
  if (lowGrainHubs.length > 0) {
    const facts: AdvisorEpistemicFact[] = [];
    const uncertainties: string[] = [];
    for (const h of lowGrainHubs.slice(0, 3)) {
      const ep = isHubKnownToRuler(state, h);
      facts.push({
        text: ep.stale
          ? `В «${h.name}» запасы зерна опасно снижались.`
          : `В «${h.name}» осталось примерно ${Math.round(h.stores.grain)} зерна.`,
        source: ep.source,
        reliability: ep.reliability,
        stale: ep.stale,
      });
      if (ep.stale || ep.source === 'rumor') {
        uncertainties.push(`точный остаток зерна в «${h.name}» не подтверждён`);
      }
    }
    const wornRoads = state.roads.filter((r) => r.wear > 0.72 || r.blocked).length;
    if (wornRoads > 0) {
      facts.push({
        text: `${wornRoads} дорог затрудняют подвоз припасов.`,
        source: 'courier',
        reliability: 0.74,
      });
    }
    const sig = clamp01(0.45 + lowGrainHubs.length * 0.14 + (wornRoads > 0 ? 0.12 : 0));
    const ev = upsertOrMergeEvent(state, {
      signature: 'econ:grain-scarcity',
      category: 'economic',
      title: lowGrainHubs.length > 1 ? 'Нехватка зерна в поселениях' : `Скудные запасы в «${lowGrainHubs[0].name}»`,
      significance: sig,
      urgency: clamp01(sig + 0.12),
      threatLevel: clamp01(0.35 + lowGrainHubs.length * 0.15),
      affectedHubIds: lowGrainHubs.map((h) => h.id),
      affectedSubjectIds: [],
      facts,
      uncertainties: uncertainties.length > 0 ? uncertainties : ['объём следующего урожая'],
      cooldownTicks: 95,
    });
    if (ev) created.push(ev);
  }

  // 2. MILITARY: Active skirmishes or fresh combat casualties
  const activeSkirmishes = (state.skirmishes ?? []).filter((sk) => sk.endsTick > state.tick);
  const newCasualties = state.combatCasualties - advisor.lastKnownCasualties;
  if (activeSkirmishes.length > 0 || newCasualties >= 2) {
    const facts: AdvisorEpistemicFact[] = [];
    if (activeSkirmishes.length > 0) {
      facts.push({
        text: `В долине отмечены вооружённые столкновения (${activeSkirmishes.length}).`,
        source: 'courier',
        reliability: 0.76,
      });
    }
    if (newCasualties > 0) {
      facts.push({
        text: `По последним вестям, число потерь возросло на ${newCasualties}.`,
        source: 'rumor',
        reliability: 0.58,
      });
    }
    const ev = upsertOrMergeEvent(state, {
      signature: 'mil:skirmish',
      category: 'military',
      title: 'Вооружённое столкновение в землях',
      significance: clamp01(0.62 + activeSkirmishes.length * 0.12),
      urgency: 0.85,
      threatLevel: 0.82,
      affectedHubIds: castle ? [castle.id] : [],
      affectedSubjectIds: [],
      facts,
      uncertainties: ['точные силы и замыслы противоборствующих отрядов'],
      cooldownTicks: 80,
    });
    if (ev) created.push(ev);
  }

  // 3. POLITICAL: Schisms, contested decrees, lost couriers, informal leadership challenges
  const contestedDecrees = state.governance.decrees.filter((d) => d.status === 'contested');
  const newSchisms = state.schismsCount - advisor.lastKnownSchisms;
  const newChallenges = (state.governance.informalChallengesCount ?? 0) - advisor.lastKnownInformalChallenges;
  if (newSchisms > 0 || contestedDecrees.length > 0 || newChallenges > 0) {
    const facts: AdvisorEpistemicFact[] = [];
    const affectedHubIds: string[] = [];
    if (contestedDecrees.length > 0) {
      const d = contestedDecrees[contestedDecrees.length - 1];
      facts.push({
        text: `Указ №${d.number} «${d.title}» имеет спорный статус в поселениях.`,
        source: 'courier',
        reliability: 0.72,
      });
      affectedHubIds.push(...d.enforcedHubIds.slice(0, 2));
    }
    if (newSchisms > 0) {
      facts.push({
        text: 'Часть жителей или поселение начали отдаляться от власти замка.',
        source: 'rumor',
        reliability: 0.55,
      });
    }
    if (newChallenges > 0) {
      facts.push({
        text: 'Неформальный лидер бросил вызов местному старосте.',
        source: 'rumor',
        reliability: 0.52,
      });
    }
    const ev = upsertOrMergeEvent(state, {
      signature: 'pol:unrest-authority',
      category: 'political',
      title: newSchisms > 0 ? 'Риск раскола подчинённых земель' : 'Споры вокруг указов и власти',
      significance: clamp01(0.5 + (newSchisms > 0 ? 0.25 : 0) + (contestedDecrees.length > 0 ? 0.14 : 0) + (newChallenges > 0 ? 0.14 : 0)),
      urgency: 0.68,
      threatLevel: clamp01(0.45 + (newSchisms > 0 ? 0.3 : 0)),
      affectedHubIds: [...new Set(affectedHubIds)],
      affectedSubjectIds: [],
      facts,
      uncertainties: ['сколько именно наместников разделяет недовольство'],
      cooldownTicks: 90,
    });
    if (ev) created.push(ev);
  }

  // 4. SOCIAL: Arrest waves, bribes, unrest from decree violations
  const newArrests = state.governance.totalArrests - advisor.lastKnownArrests;
  const highFrictionHub = state.hubs.find((h) => computeHubUnrest(state, h.id) > 0.42);
  if (newArrests >= 2 || highFrictionHub) {
    const facts: AdvisorEpistemicFact[] = [];
    if (newArrests > 0) {
      facts.push({
        text: `Стража провела новые задержания (${newArrests}) за нарушение указов.`,
        source: 'direct',
        reliability: 0.88,
      });
    }
    if (highFrictionHub) {
      const ep = isHubKnownToRuler(state, highFrictionHub);
      facts.push({
        text: `В «${highFrictionHub.name}» нарастает ропот среди жителей.`,
        source: ep.source,
        reliability: ep.reliability,
        stale: ep.stale,
      });
    }
    const ev = upsertOrMergeEvent(state, {
      signature: 'soc:unrest-guards',
      category: 'social',
      title: 'Рост недовольства и действия стражи',
      significance: clamp01(0.44 + newArrests * 0.08 + (highFrictionHub ? 0.18 : 0)),
      urgency: 0.56,
      threatLevel: 0.48,
      affectedHubIds: highFrictionHub ? [highFrictionHub.id] : [],
      affectedSubjectIds: [],
      facts,
      uncertainties: ['перерастёт ли ропот в открытое неповиновение'],
      cooldownTicks: 85,
    });
    if (ev) created.push(ev);
  }

  // 5. UNEXPECTED: Absurd stunts, meme waves, combo actions from autonomous NPC cards
  const recentNpc = state.governance.npcActionLog.slice(-6);
  const newNpc = state.governance.totalNpcActions - advisor.lastKnownNpcActions;
  const comboOrScandal = recentNpc.find((n) => n.comboCardId || n.outcome === 'guard-intervened' || n.outcome === 'backfired');
  if (newNpc >= 3 && comboOrScandal) {
    const hub = state.hubs.find((h) => h.id === comboOrScandal.hubId);
    const ev = upsertOrMergeEvent(state, {
      signature: 'unexp:npc-meme-wave',
      category: 'unexpected',
      title: 'Необычное поведение среди подданных',
      significance: 0.44,
      urgency: 0.34,
      threatLevel: 0.16,
      affectedHubIds: hub ? [hub.id] : [],
      affectedSubjectIds: [comboOrScandal.actorId],
      facts: [
        {
          text: `${comboOrScandal.summary}${hub ? ` в «${hub.name}»` : ''}.`,
          source: 'rumor',
          reliability: 0.62,
        },
        {
          text: `Всего за последнее время отмечено ${newNpc} самостоятельных поступков.`,
          source: 'rumor',
          reliability: 0.55,
        },
      ],
      uncertainties: ['станет ли эта выходка местной традицией'],
      cooldownTicks: 110,
    });
    if (ev) created.push(ev);
  }

  // 6. PERSONAL (RZX): Strong internal cognitive shift / contradiction inside the ruler
  const curConflict = state.governance.playerRzx.prefrontal.conflictLoad;
  const conflictDelta = curConflict - advisor.lastKnownRulerConflict;
  if (conflictDelta >= 0.12 || (curConflict >= 0.65 && state.tick >= (advisor.eventCooldowns['pers:inner-conflict'] ?? 0))) {
    const ev = upsertOrMergeEvent(state, {
      signature: 'pers:inner-conflict',
      category: 'personal',
      title: 'Внутреннее противоречие двора',
      significance: clamp01(0.46 + curConflict * 0.25),
      urgency: 0.4,
      threatLevel: 0.28,
      affectedHubIds: castle ? [castle.id] : [],
      affectedSubjectIds: [],
      facts: [
        {
          text: `После череды решений в мыслях правителя усилилось напряжение между разными побуждениями (режим ${state.governance.playerRzx.mode}).`,
          source: 'memory',
          reliability: 0.9,
        },
      ],
      uncertainties: ['к чему приведёт дальнейшее смешение противоречивых распоряжений'],
      cooldownTicks: 115,
    });
    if (ev) created.push(ev);
  }

  // Update deltas tracker
  advisor.lastKnownGrainTotal = state.hubs.reduce((a, h) => a + h.stores.grain, 0);
  advisor.lastKnownCasualties = state.combatCasualties;
  advisor.lastKnownSchisms = state.schismsCount;
  advisor.lastKnownArrests = state.governance.totalArrests;
  advisor.lastKnownContested = contestedDecrees.length;
  advisor.lastKnownNpcActions = state.governance.totalNpcActions;
  advisor.lastKnownInformalChallenges = state.governance.informalChallengesCount ?? 0;
  advisor.lastKnownRulerConflict = curConflict;

  // Sort queue by priority (threat + urgency + significance)
  advisor.queue.sort((a, b) => {
    const pa = a.significance * 0.45 + a.urgency * 0.35 + a.threatLevel * 0.2;
    const pb = b.significance * 0.45 + b.urgency * 0.35 + b.threatLevel * 0.2;
    return pb - pa;
  });

  // Cap queue cleanly
  if (advisor.queue.length > 24) {
    advisor.queue = advisor.queue.filter((e, i) => i < 18 || e.status === 'active');
  }

  return created;
}

/**
 * Generates (or reuses cached) 3-card AdvisorOffer for an event.
 * Avoids recomputing on every frame; invalidates only when event version changes
 * or when caller explicitly requests fresh evaluation.
 */
export function getOrCreateAdvisorOffer(
  state: WorldState,
  eventId: string,
  forceRefresh = false,
): AdvisorOffer | null {
  const advisor = ensureAdvisorState(state);
  const ev = advisor.queue.find((e) => e.id === eventId);
  if (!ev) return null;

  if (!forceRefresh && ev.lastOffer && ev.lastOffer.eventVersion === ev.version) {
    return ev.lastOffer;
  }

  const snapshot = buildRulerCognitiveSnapshot(state);
  const offer = selectAdvisorTrio(state, ev, snapshot);
  ev.lastOffer = offer;
  advisor.totalOffersPresented += 1;

  for (const c of offer.cards) {
    advisor.lastOfferedTickByCard[c.cardId] = state.tick;
    advisor.recentOfferCountsByCard[c.cardId] = (advisor.recentOfferCountsByCard[c.cardId] ?? 0) + 1;
  }

  return offer;
}

export function openAdvisorEvent(state: WorldState, eventId?: string): AdvisorEvent | null {
  const advisor = ensureAdvisorState(state);
  if (!eventId && advisor.queue.filter((e) => e.status === 'queued' || e.status === 'active' || e.status === 'deferred').length === 0) {
    detectSignificantEvents(state);
  }
  let ev = eventId ? advisor.queue.find((e) => e.id === eventId) : undefined;
  if (!ev) {
    ev = advisor.queue.find((e) => e.status === 'active') ??
         advisor.queue.find((e) => e.status === 'queued') ??
         advisor.queue.find((e) => e.status === 'deferred');
  }
  if (!ev) return null;

  // Demote previous active if switching
  if (advisor.activeEventId && advisor.activeEventId !== ev.id) {
    const prev = advisor.queue.find((e) => e.id === advisor.activeEventId);
    if (prev && prev.status === 'active') prev.status = 'deferred';
  }
  ev.status = 'active';
  advisor.activeEventId = ev.id;
  getOrCreateAdvisorOffer(state, ev.id, false);
  return ev;
}

function recordAdvisorHistory(
  state: WorldState,
  ev: AdvisorEvent,
  status: AdvisorEvent['status'],
  outcomeNote: string,
  chosenCard?: AdvisorCardScore,
  decreeId?: string,
): void {
  const advisor = ensureAdvisorState(state);
  if (!advisor.settings.enableJournal) return;
  const entry: AdvisorHistoryEntry = {
    id: `advh-${state.nextId++}`,
    eventId: ev.id,
    eventTitle: ev.title,
    category: ev.category,
    tick: state.tick,
    status,
    offeredCardIds: ev.lastOffer?.cards.map((c) => c.cardId) ?? [],
    chosenCardId: chosenCard?.cardId,
    chosenTitle: chosenCard?.title,
    decreeId,
    outcomeNote,
    modeUsed: ev.lastOffer?.modeUsed ?? (state.ablation.advisorRzxEnabled === false ? 'thematic_ablation' : 'rzx'),
    resonanceScore: chosenCard?.resonanceScore,
  };
  advisor.history.push(entry);
  if (advisor.history.length > 80) advisor.history.shift();
}

/**
 * Executes the player's chosen card strictly through the EXISTING governance executor (issueDecree).
 * Never mutates the world directly and prevents double execution.
 */
export function handleAdvisorChoice(
  state: WorldState,
  eventId: string,
  cardId: string,
): { ok: boolean; reason?: string; decreeId?: string; decreeNumber?: number; title?: string } {
  const advisor = ensureAdvisorState(state);
  const ev = advisor.queue.find((e) => e.id === eventId);
  if (!ev) return { ok: false, reason: 'Событие не найдено' };
  if (ev.status === 'acted') return { ok: false, reason: 'Решение по этому событию уже принято' };

  const offer = ev.lastOffer ?? getOrCreateAdvisorOffer(state, ev.id);
  const cardScore = offer?.cards.find((c) => c.cardId === cardId);
  const def = getDecreeCardById(cardId);
  if (!def || !cardScore) {
    return { ok: false, reason: 'Карточка недоступна в текущем предложении' };
  }

  // Re-check live availability right before execution (physical/authority gate)
  const liveAvail = evaluateCardAvailability(state, def, ev);
  if (!liveAvail.available) {
    ev.status = 'unavailable';
    ev.outcomeNote = `Недоступно: ${liveAvail.constraints[0]}`;
    if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
    recordAdvisorHistory(state, ev, 'unavailable', ev.outcomeNote, cardScore);
    return { ok: false, reason: liveAvail.constraints[0] };
  }

  const decree = issueDecree(state, def.id, 'player', liveAvail.targetScope, liveAvail.targetHubId);
  if (!decree) {
    ev.status = 'failed';
    ev.outcomeNote = 'Канцелярия не смогла оформить указ (система недоступна или нет полномочий).';
    if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
    recordAdvisorHistory(state, ev, 'failed', ev.outcomeNote, cardScore);
    return { ok: false, reason: ev.outcomeNote };
  }

  ev.status = 'acted';
  ev.outcomeNote = `Издан указ №${decree.number} «${decree.title}» (${SCOPE_LABELS_RU[liveAvail.targetScope] ?? liveAvail.targetScope}).`;
  if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
  advisor.totalChoicesMade += 1;

  // Player choice feeds back into ruler RZX as lived experience (no artificial good/bad scoring!)
  if (state.ablation.decreeHistoryFeedbackEnabled !== false) {
    const reward = clamp01(0.5 + (cardScore.rzxComponent - 0.5) * 0.35 - def.rzxProfile.socialDisruption * 0.12);
    const updated = applyFeedbackLoop(
      state.governance.playerRzx,
      state.tick,
      0.55,
      reward,
      `Выбор у советника: «${def.title}»`,
      true,
    );
    Object.assign(state.governance.playerRzx, updated);
  }

  recordAdvisorHistory(state, ev, 'acted', ev.outcomeNote, cardScore, decree.id);
  return { ok: true, decreeId: decree.id, decreeNumber: decree.number, title: decree.title };
}

export function deferAdvisorEvent(state: WorldState, eventId: string): boolean {
  const advisor = ensureAdvisorState(state);
  const ev = advisor.queue.find((e) => e.id === eventId);
  if (!ev || ev.status === 'acted') return false;
  ev.status = 'deferred';
  ev.updatedTick = state.tick;
  ev.outcomeNote = 'Решение отложено правителем.';
  if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
  advisor.totalDeferrals += 1;
  recordAdvisorHistory(state, ev, 'deferred', ev.outcomeNote);
  return true;
}

export function dismissAdvisorEvent(state: WorldState, eventId: string): boolean {
  const advisor = ensureAdvisorState(state);
  const ev = advisor.queue.find((e) => e.id === eventId);
  if (!ev || ev.status === 'acted') return false;
  ev.status = 'dismissed';
  ev.updatedTick = state.tick;
  ev.outcomeNote = 'Правитель отказался от предложенных вариантов (действие не совершено).';
  if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
  advisor.totalDismissals += 1;
  recordAdvisorHistory(state, ev, 'dismissed', ev.outcomeNote);
  return true;
}

export function updateAdvisorSettings(state: WorldState, patch: Partial<AdvisorSettings>): AdvisorSettings {
  const advisor = ensureAdvisorState(state);
  advisor.settings = { ...advisor.settings, ...patch };
  return advisor.settings;
}

/**
 * Autonomous RZX Advisor selection mode (`rzx_auto`).
 * Evaluates strictly available cards via the SAME RulerCognitiveSnapshot resonance matcher
 * (never picking the thematically "best" solution or leaking hidden world facts),
 * then executes the top resonating card through the exact same handleAdvisorChoice executor.
 */
export function runAutonomousAdvisorChoice(
  state: WorldState,
  eventId?: string,
): {
  ok: boolean;
  unavailable?: boolean;
  eventId?: string;
  cardId?: string;
  title?: string;
  decreeId?: string;
  decreeNumber?: number;
  resonanceScore?: number;
  reason: string;
} {
  const advisor = ensureAdvisorState(state);
  let ev = eventId ? advisor.queue.find((e) => e.id === eventId) : undefined;
  if (!ev) {
    ev =
      advisor.queue.find((e) => e.status === 'active') ??
      advisor.queue.find((e) => e.status === 'queued') ??
      advisor.queue.find((e) => e.status === 'deferred');
  }
  if (!ev) {
    return { ok: false, reason: 'Нет событий, ожидающих решения советника' };
  }

  const offer = getOrCreateAdvisorOffer(state, ev.id, false);
  const availableCards = (offer?.cards ?? []).filter((c) => c.available);

  if (!offer || availableCards.length === 0) {
    ev.status = 'unavailable';
    const note = 'Нет доступных карточек для автоматического выбора RZX';
    ev.outcomeNote = note;
    if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
    const record = {
      eventId: ev.id,
      cardId: '',
      cardTitle: 'Нет доступных карточек',
      tick: state.tick,
      rzxMode: offer?.snapshot.mode ?? state.governance.playerRzx.mode,
      resonanceScore: 0,
      reason: note,
      unavailable: true,
    };
    advisor.lastAutoDecision = record;
    advisor.autoChoiceHistory = [...(advisor.autoChoiceHistory ?? []), record].slice(-40);
    recordAdvisorHistory(state, ev, 'unavailable', note);
    return { ok: false, unavailable: true, eventId: ev.id, reason: note };
  }

  const best = [...availableCards].sort((a, b) => b.resonanceScore - a.resonanceScore)[0];
  const res = handleAdvisorChoice(state, ev.id, best.cardId);
  const record = {
    eventId: ev.id,
    cardId: best.cardId,
    cardTitle: best.title,
    tick: state.tick,
    rzxMode: offer.snapshot.mode,
    resonanceScore: best.resonanceScore,
    reason: best.selectionReason,
    unavailable: !res.ok,
  };
  advisor.lastAutoDecision = record;
  advisor.autoChoiceHistory = [...(advisor.autoChoiceHistory ?? []), record].slice(-40);

  return {
    ok: res.ok,
    unavailable: !res.ok,
    eventId: ev.id,
    cardId: best.cardId,
    title: best.title,
    decreeId: res.decreeId,
    decreeNumber: res.decreeNumber,
    resonanceScore: best.resonanceScore,
    reason: res.ok ? best.selectionReason : (res.reason ?? 'Автоматическое исполнение не удалось'),
  };
}

/**
 * Throttled tick hook called from stepWorld(). Never recalculates cards every tick!
 */
export function stepAdvisorSystem(state: WorldState): void {
  const advisor = ensureAdvisorState(state);
  if (state.ablation.decreeSystemEnabled === false) return;
  if (advisor.lastScanTick > 0 && state.tick - advisor.lastScanTick < 8) return;
  advisor.lastScanTick = state.tick;

  // Detect new significant events or material updates to existing episodes
  detectSignificantEvents(state);

  // Check staleness / self-resolution of queued & open events
  for (const ev of advisor.queue) {
    if (ev.status !== 'queued' && ev.status !== 'active' && ev.status !== 'deferred') continue;

    if (ev.signature === 'econ:grain-scarcity') {
      const stillLow = state.hubs.some((h) => h.stores.grain < 34);
      if (!stillLow && state.tick - ev.detectedTick > 24) {
        ev.status = 'auto_resolved';
        ev.outcomeNote = 'Запасы зерна восстановились без вмешательства.';
        if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
        recordAdvisorHistory(state, ev, 'auto_resolved', ev.outcomeNote);
        continue;
      }
    } else if (ev.signature === 'mil:skirmish') {
      const stillActive = (state.skirmishes ?? []).some((sk) => sk.endsTick > state.tick);
      if (!stillActive && state.tick - ev.updatedTick > 36) {
        ev.status = 'auto_resolved';
        ev.outcomeNote = 'Столкновения в долине стихли сами собой.';
        if (advisor.activeEventId === ev.id) advisor.activeEventId = null;
        recordAdvisorHistory(state, ev, 'auto_resolved', ev.outcomeNote);
        continue;
      }
    }

    // Aging / stale detection
    const age = state.tick - ev.updatedTick;
    if (age > 180) {
      ev.staleNote = 'Донесение заметно устарело — реальная обстановка могла измениться.';
      if (advisor.settings.autoCloseStale && ev.status !== 'active') {
        ev.status = 'stale';
        ev.outcomeNote = 'Предложение закрыто как устаревшее.';
        recordAdvisorHistory(state, ev, 'stale', ev.outcomeNote);
      }
    }
  }

  // Autonomous RZX selection mode: execute pending event strictly via RZX resonance
  if (advisor.settings.selectionMode === 'rzx_auto') {
    const pending =
      advisor.queue.find((e) => e.status === 'active') ??
      advisor.queue.find((e) => e.status === 'queued');
    if (pending) {
      runAutonomousAdvisorChoice(state, pending.id);
    }
  }

  // Keep queue trimmed of old resolved items
  if (advisor.queue.length > 30) {
    advisor.queue = advisor.queue.filter(
      (e) => e.status === 'queued' || e.status === 'active' || e.status === 'deferred' || state.tick - e.updatedTick < 120,
    );
  }
}

export function getAdvisorPendingCount(state: WorldState): number {
  const advisor = state.advisor;
  if (!advisor) return 0;
  return advisor.queue.filter((e) => e.status === 'queued' || e.status === 'active' || e.status === 'deferred').length;
}

/**
 * Convenience helper exposing live decree knowledge stats for Advisor UI diagnostics.
 */
export function getAdvisorDecreeContextStats(state: WorldState, decreeId: string) {
  return computeDecreeKnowledgeStats(state, decreeId);
}

/**
 * Used in tests and diagnostics to prove causality & deterministic ranking.
 */
export function previewAdvisorRanking(
  state: WorldState,
  event: AdvisorEvent,
  customRzx?: RzxState,
  mode?: 'rzx' | 'thematic_ablation',
): AdvisorOffer {
  const snapshot = buildRulerCognitiveSnapshot(state, customRzx);
  return selectAdvisorTrio(state, event, snapshot, mode);
}

export function getAdvisorCardDef(cardId: string): DecreeCardDefinition | undefined {
  return getDecreeCardById(cardId);
}

export function getAdvisorCardCategoryRu(cat: DecreeCategory): string {
  return DECREE_CATEGORY_LABELS_RU[cat] ?? cat;
}

export function createSyntheticAdvisorEventForTest(
  state: WorldState,
  category: AdvisorEventCategory,
  title: string,
  affectedHubIds: string[] = [],
): AdvisorEvent {
  const ev: AdvisorEvent = {
    id: `advev-test-${state.nextId++}`,
    signature: `test:${category}:${title}`,
    category,
    title,
    narration: '',
    detectedTick: state.tick,
    updatedTick: state.tick,
    significance: 0.8,
    urgency: 0.75,
    threatLevel: 0.65,
    affectedHubIds,
    affectedSubjectIds: [],
    relatedEventIds: [],
    facts: [{ text: title, source: 'courier', reliability: 0.72 }],
    uncertainties: ['точные масштабы последствий не подтверждены'],
    status: 'queued',
    version: 1,
    episodeCount: 1,
  };
  ev.narration = generateAdvisorNarration(ev, 0.72);
  return ev;
}

export { detRand };
