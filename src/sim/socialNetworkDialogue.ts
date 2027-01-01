/**
 * RZX — Social Introductions, Brokerage, Informal Influence, Achievements/Pride & Dialogue Floor
 *
 * Parts VIII, IX, X & XI (§12–15):
 * - Social Introductions via physical UCOL AOE speech (motives, honest/flattering/hostile/fabricated framing,
 *   independent listener evaluation — ZERO automatic friendship!).
 * - Social Brokerage & Informal Influence (emergent bridgeScore across groups, gradual decay on lies/death,
 *   organic competitor replacement).
 * - Bounded 2nd-order social epistemics (`knownLinksByNpc`: "A believes B knows/supports C", fallible & local).
 * - Achievements, Emotional Pride/Envy Contagion & Status-by-Association strictly separated into 3 mechanisms,
 *   with subjective truth-vs-lie decoupling and per-observer multidimensional reputation.
 * - Non-locking Dialogue Floor Management (`request_floor`, `claim_floor`, `hold_floor`, `yield_floor`,
 *   `interrupt`, `request_listening`, `demand_silence`, `invite_response`, `invite_turn`, `refuse_to_listen`,
 *   `acknowledge_listening`, `address_group`, `address_person`) over physical UCOL AOE acoustics.
 *
 * Architectural Invariants:
 * - Strictly physical UCOL AOE speech (`emitSemanticMessage`) — zero direct mind-reading or telepathy.
 * - Zero `Math.random()`: 100% deterministic.
 */

import {
  type AchievementStoryRecord,
  type BrokerageProfile,
  type DialogueFloorChannel,
  type DialogueFloorEvent,
  type KnownSocialLink,
  type SocialIntroductionRecord,
  type Subject,
  type WorldState,
} from './types';
import { commitExecutionFeedback, encodeMemory } from './brainCore';
import { ensureMultiDimRelation, triggerEmotionalReaction } from './hesolEmotions';
import {
  emitSemanticMessage,
  ensureActorCommState,
  ensureRelationalCommState,
  registerSocialDialogueListener,
  type SearchSpeechListenerContext,
  type SpeechActKind,
  type SpeechStyle,
} from './relationalCommunication';
import { emitSocialClaim, getOrCreateReputation } from './socialEpistemicsJustice';
import {
  ensureIntegratedBehaviorState,
  recordSocialMemoryEntry,
  registerUnifiedCausalEvent,
} from './physiologyCombat';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

// === 1. Bounded 2nd-Order Social Epistemics (Local & Fallible) ===

export function recordKnownSocialLink(
  state: WorldState,
  observerId: string,
  link: KnownSocialLink,
): void {
  const ib = ensureIntegratedBehaviorState(state);
  if (!ib.knownLinksByNpc[observerId]) ib.knownLinksByNpc[observerId] = [];
  const arr = ib.knownLinksByNpc[observerId];
  const idx = arr.findIndex(
    (l) =>
      (l.subjectAId === link.subjectAId && l.subjectBId === link.subjectBId) ||
      (l.subjectAId === link.subjectBId && l.subjectBId === link.subjectAId),
  );
  if (idx >= 0) {
    arr[idx] = { ...arr[idx], ...link };
  } else {
    arr.push(link);
    if (arr.length > 32) arr.splice(0, arr.length - 32);
  }
}

export function getKnownSocialLink(
  state: WorldState,
  observerId: string,
  subjectAId: string,
  subjectBId: string,
): KnownSocialLink | undefined {
  const arr = state.integratedBehavior?.knownLinksByNpc?.[observerId];
  if (!arr) return undefined;
  return arr.find(
    (l) =>
      (l.subjectAId === subjectAId && l.subjectBId === subjectBId) ||
      (l.subjectAId === subjectBId && l.subjectBId === subjectAId),
  );
}

// === 2. Brokerage & Informal Influence ===

export function ensureBrokerageProfile(state: WorldState, npc: Subject): BrokerageProfile {
  const ib = ensureIntegratedBehaviorState(state);
  let prof = ib.brokerageByNpc[npc.id];
  if (!prof) {
    prof = {
      npcId: npc.id,
      npcName: npc.name,
      introductionsMade: 0,
      infoRelayed: 0,
      distinctGroupBridges: 0,
      bridgeScore: 0,
      informalInfluence: 0,
      credibilityPenalty: 0,
      active: npc.alive,
      lastActivityTick: state.tick,
    };
    ib.brokerageByNpc[npc.id] = prof;
  }
  prof.npcName = npc.name;
  prof.active = npc.alive;
  return prof;
}

export function recomputeBrokerageForNpc(state: WorldState, npc: Subject): BrokerageProfile {
  const prof = ensureBrokerageProfile(state, npc);
  if (!npc.alive) {
    prof.active = false;
    prof.bridgeScore = Number((prof.bridgeScore * 0.5).toFixed(3));
    prof.informalInfluence = Number((prof.informalInfluence * 0.5).toFixed(3));
    return prof;
  }

  // Count distinct groups (hubs/factions) connected by trusted acquaintances
  const connectedGroups = new Set<string>();
  let trustedContacts = 0;
  for (const [otherId, rel] of Object.entries(npc.relations)) {
    if (rel.trust < 0.42 || rel.familiarity < 0.25) continue;
    trustedContacts += 1;
    const other = state.subjects.find((s) => s.id === otherId && s.alive);
    if (other) {
      connectedGroups.add(other.homeHubId);
      if (other.factionId) connectedGroups.add(`fac:${other.factionId}`);
    }
  }
  prof.distinctGroupBridges = Math.max(0, connectedGroups.size - 1);

  // Bridge score comes from actual bridging & relaying — NOT raw friend count!
  const rawBridge =
    prof.introductionsMade * 0.18 +
    prof.infoRelayed * 0.08 +
    prof.distinctGroupBridges * 0.24 +
    Math.min(0.2, trustedContacts * 0.02);
  const credibilityFactor = clamp01(1 - prof.credibilityPenalty);
  prof.bridgeScore = Number((rawBridge * credibilityFactor).toFixed(3));
  prof.informalInfluence = Number(
    (prof.bridgeScore * 0.72 + Math.min(0.6, (npc.influence ?? 0) * 0.1)).toFixed(3),
  );
  return prof;
}

export function penalizeBrokerCredibility(state: WorldState, broker: Subject, amount = 0.28, reasonRu = 'обман/потеря доверия'): void {
  const prof = ensureBrokerageProfile(state, broker);
  prof.credibilityPenalty = clamp01(prof.credibilityPenalty + amount);
  recomputeBrokerageForNpc(state, broker);
  recordSocialMemoryEntry(state, broker.id, {
    tick: state.tick,
    kind: 'deceived',
    actorId: broker.id,
    valence: -0.6,
    confidence: 0.9,
    sourceId: 'self',
    summaryRu: `Потеря посреднического доверия: ${reasonRu}`,
  });
}

// === 3. Social Introductions (UCOL AOE, Independent Appraisal, Zero Auto-Friendship) ===

export interface IntroductionInput {
  introducer: Subject;
  personA: Subject;
  personB: Subject;
  motive: SocialIntroductionRecord['motive'];
  framing?: SocialIntroductionRecord['framing'];
}

export function performSocialIntroduction(
  state: WorldState,
  input: IntroductionInput,
): { ok: boolean; record?: SocialIntroductionRecord; reasonRu: string } {
  const { introducer, personA, personB, motive } = input;
  const framing = input.framing ?? 'honest';
  if (!introducer.alive || !personA.alive || !personB.alive) {
    return { ok: false, reasonRu: 'участник мёртв' };
  }
  if (dist2(introducer.pos, personA.pos) > 16 || dist2(introducer.pos, personB.pos) > 16) {
    return { ok: false, reasonRu: 'участники слишком далеко для физического знакомства' };
  }

  const ib = ensureIntegratedBehaviorState(state);
  const rc = ensureRelationalCommState(state);
  const actorA = ensureActorCommState(rc, personA);
  const actorB = ensureActorCommState(rc, personB);

  // Physical UCOL AOE speech introducing B to A (and A to B)
  const resToA = emitSemanticMessage(state, introducer, {
    category: 'social_acquaintance',
    speechAct: 'introduce_third_party',
    style: 'normal',
    emotionTone: framing === 'hostile' ? 'skeptical' : 'warm',
    urgency: 0.45,
    summaryRu: `${introducer.name} знакомит ${personA.name} с ${personB.name} (${framing})`,
    components: {
      intendedTargetIds: [personA.id, personB.id],
      introducedPersonId: personB.id,
      introducedName: personB.name,
      introducedFraming: framing,
      introducedMotive: motive,
    },
  });

  const heardA = resToA.reports.find((r) => r.toListenerId === personA.id && r.comprehension !== 'unheard' && r.comprehension !== 'sound_only');
  const heardB = resToA.reports.find((r) => r.toListenerId === personB.id && r.comprehension !== 'unheard' && r.comprehension !== 'sound_only');
  if (!heardA && !heardB) {
    return { ok: false, reasonRu: 'знакомство не было физически услышано' };
  }

  // Independent RZX appraisal by A and B (NEVER automatic friendship!)
  const trustIntroA = personA.relations[introducer.id]?.trust ?? 0.45;
  const trustIntroB = personB.relations[introducer.id]?.trust ?? 0.45;
  const framingBias =
    framing === 'flattering'
      ? 0.14
      : framing === 'honest'
        ? 0.08
        : framing === 'hostile'
          ? -0.18
          : 0.11; // fabricated starts slightly positive if introducer is trusted!

  const existingAB = personA.relations[personB.id];
  const existingBA = personB.relations[personA.id];
  const trustShiftA = Number(((trustIntroA - 0.35) * 0.25 + framingBias * clamp01(trustIntroA + 0.15)).toFixed(3));
  const trustShiftB = Number(((trustIntroB - 0.35) * 0.25 + framingBias * clamp01(trustIntroB + 0.15)).toFixed(3));

  if (heardA) {
    const baseTrustA = existingAB?.trust ?? 0.36;
    const relAB = ensureMultiDimRelation(personA, personB.id, state.tick);
    relAB.familiarity = clamp01((existingAB?.familiarity ?? 0.05) + 0.24);
    // Capped below automatic friendship (<= 0.62 on initial intro alone!)
    relAB.trust = Math.min(0.62, clamp01(baseTrustA + trustShiftA));
    relAB.wariness = clamp01((existingAB?.wariness ?? 0.3) - (trustShiftA > 0 ? trustShiftA * 0.4 : -0.16));
    relAB.lastInteractionTick = state.tick;
    relAB.sharedEvents = (existingAB?.sharedEvents ?? 0) + 1;
    if (!actorA.knownPersons[personB.id]) {
      actorA.knownPersons[personB.id] = {
        personId: personB.id,
        knownByFace: true,
        faceFamiliarity: 0.45,
        voiceFamiliarity: 0.25,
        knownName: personB.name,
        nameConfidence: 0.85,
        nameSource: 'third_party',
        assumedHearingAcuity: 1.0,
        hearingEstimateConfidence: 0.3,
        ignoredCount: 0,
        failedAudibilityCount: 0,
        lastSeenTick: state.tick,
        lastHeardTick: state.tick,
      };
    }
    recordSocialMemoryEntry(state, personA.id, {
      tick: state.tick,
      kind: 'introduced',
      actorId: introducer.id,
      targetId: personB.id,
      thirdPartyId: personB.id,
      valence: trustShiftA,
      confidence: clamp01(trustIntroA + 0.15),
      sourceId: introducer.id,
      summaryRu: `${introducer.name} познакомил с ${personB.name} (${framing})`,
    });
    // Bounded 2nd-order epistemic link: A now knows introducer & B know each other!
    recordKnownSocialLink(state, personA.id, {
      subjectAId: introducer.id,
      subjectBId: personB.id,
      believedRelation: framing === 'hostile' ? 'acquaintance' : 'friend',
      confidence: clamp01(0.55 + trustIntroA * 0.3),
      sourceId: introducer.id,
      tick: state.tick,
      isFalseBelief: framing === 'fabricated',
    });
    // Reputation update from framing
    const repAB = getOrCreateReputation(state, personA.id, personB.id);
    if (framing === 'flattering' || framing === 'honest') {
      repAB.reliability = clamp01(repAB.reliability + Math.max(0, trustShiftA) * 0.6);
      repAB.honesty = clamp01(repAB.honesty + Math.max(0, trustShiftA) * 0.4);
    } else if (framing === 'hostile') {
      repAB.aggression = clamp01(repAB.aggression + 0.16);
      repAB.reliability = clamp01(repAB.reliability - 0.14);
    }
  }

  if (heardB) {
    const baseTrustB = existingBA?.trust ?? 0.36;
    const relBA = ensureMultiDimRelation(personB, personA.id, state.tick);
    relBA.familiarity = clamp01((existingBA?.familiarity ?? 0.05) + 0.24);
    relBA.trust = Math.min(0.62, clamp01(baseTrustB + trustShiftB));
    relBA.wariness = clamp01((existingBA?.wariness ?? 0.3) - (trustShiftB > 0 ? trustShiftB * 0.4 : -0.16));
    relBA.lastInteractionTick = state.tick;
    relBA.sharedEvents = (existingBA?.sharedEvents ?? 0) + 1;
    if (!actorB.knownPersons[personA.id]) {
      actorB.knownPersons[personA.id] = {
        personId: personA.id,
        knownByFace: true,
        faceFamiliarity: 0.45,
        voiceFamiliarity: 0.25,
        knownName: personA.name,
        nameConfidence: 0.85,
        nameSource: 'third_party',
        assumedHearingAcuity: 1.0,
        hearingEstimateConfidence: 0.3,
        ignoredCount: 0,
        failedAudibilityCount: 0,
        lastSeenTick: state.tick,
        lastHeardTick: state.tick,
      };
    }
    recordSocialMemoryEntry(state, personB.id, {
      tick: state.tick,
      kind: 'introduced',
      actorId: introducer.id,
      targetId: personA.id,
      thirdPartyId: personA.id,
      valence: trustShiftB,
      confidence: clamp01(trustIntroB + 0.15),
      sourceId: introducer.id,
      summaryRu: `${introducer.name} познакомил с ${personA.name} (${framing})`,
    });
    recordKnownSocialLink(state, personB.id, {
      subjectAId: introducer.id,
      subjectBId: personA.id,
      believedRelation: framing === 'hostile' ? 'acquaintance' : 'friend',
      confidence: clamp01(0.55 + trustIntroB * 0.3),
      sourceId: introducer.id,
      tick: state.tick,
      isFalseBelief: framing === 'fabricated',
    });
  }

  // Update introducer's brokerage profile
  const prof = ensureBrokerageProfile(state, introducer);
  prof.introductionsMade += 1;
  prof.lastActivityTick = state.tick;
  if (framing === 'fabricated') {
    // Fabricated framing carries risk if later uncovered, not automatic penalty yet!
  }
  recomputeBrokerageForNpc(state, introducer);

  const record: SocialIntroductionRecord = {
    id: `intro-${state.nextId++}`,
    tick: state.tick,
    introducerId: introducer.id,
    introducerName: introducer.name,
    personAId: personA.id,
    personAName: personA.name,
    personBId: personB.id,
    personBName: personB.name,
    motive,
    framing,
    trustShiftA,
    trustShiftB,
    summaryRu: `${introducer.name} познакомил ${personA.name} и ${personB.name} (мотив: ${motive}, подача: ${framing})`,
  };
  ib.introductions.push(record);
  if (ib.introductions.length > 60) ib.introductions.splice(0, ib.introductions.length - 60);
  ib.telemetry.introductionsTotal += 1;

  recordSocialMemoryEntry(state, introducer.id, {
    tick: state.tick,
    kind: 'brokered',
    actorId: introducer.id,
    targetId: personA.id,
    thirdPartyId: personB.id,
    valence: 0.4,
    confidence: 0.96,
    sourceId: 'self',
    summaryRu: record.summaryRu,
  });

  commitExecutionFeedback(state, introducer, {
    expected: 0.65,
    actual: heardA && heardB ? 0.82 : 0.45,
    outcomeKind: heardA && heardB ? 'success' : 'partial_success',
    selfCaused: true,
    actionKind: 'converse',
    intentCategory: 'social',
    note: record.summaryRu,
  });

  return { ok: true, record, reasonRu: 'знакомство состоялось через UCOL AOE' };
}

// === 4. Achievements, Pride Contagion, Status-by-Association & Subjective Truth/Lie (§13) ===

export interface ShareAchievementInput {
  teller: Subject;
  hero: Subject;
  titleRu: string;
  isObjectiveTruth: boolean;
  associationClaim?: string;
  boastLevel?: number; // 0..1
  targetListenerId?: string;
  embarrassingOrHarshToListener?: boolean; // e.g. true statement that hurts listener's pride/ally!
}

export function shareAchievementStory(
  state: WorldState,
  input: ShareAchievementInput,
): AchievementStoryRecord {
  const { teller, hero, titleRu, isObjectiveTruth } = input;
  const ib = ensureIntegratedBehaviorState(state);
  const isSelf = teller.id === hero.id;
  const boastLevel = clamp01(input.boastLevel ?? (isSelf ? 0.62 : 0.25));

  // Mechanism 1: Physical Fact / Claim Transmission via UCOL AOE
  const res = emitSemanticMessage(state, teller, {
    category: 'reputation_pride',
    speechAct: boastLevel >= 0.65 ? 'boast' : 'share_achievement',
    style: boastLevel >= 0.7 ? 'loud' : 'normal',
    emotionTone: 'triumphant',
    urgency: 0.48,
    summaryRu: `${teller.name} рассказывает о достижении ${hero.name}: «${titleRu}»`,
    components: {
      intendedTargetIds: input.targetListenerId ? [input.targetListenerId] : undefined,
      achievementTitle: titleRu,
      achievementHeroId: hero.id,
      achievementHeroName: hero.name,
      achievementIsSelf: isSelf,
      achievementIsObjectiveTruth: isObjectiveTruth,
      associationClaim: input.associationClaim,
      boastLevel,
    },
  });

  // Also register claim in existing socialEpistemicsJustice (subjective claim, never mutating WorldState!)
  const heardIds = res.reports
    .filter((r) => r.comprehension !== 'unheard' && r.comprehension !== 'sound_only')
    .map((r) => r.toListenerId);
  emitSocialClaim(state, {
    kind: 'friendly_intent',
    authorNpcId: teller.id,
    sourceNpcId: teller.id,
    subjectNpcId: hero.id,
    targetNpcIds: heardIds,
    contentRu: `${hero.name}: ${titleRu}`,
    isTrueObjectively: isObjectiveTruth,
    sourceConfidence: clamp01(0.65 + (1 - boastLevel) * 0.2),
    distortionLevel: isObjectiveTruth ? 0 : 0.65,
  });

  const reactions: AchievementStoryRecord['listenerReactions'] = [];

  for (const rep of res.reports) {
    if (rep.comprehension === 'unheard' || rep.comprehension === 'sound_only' || rep.comprehension === 'speech_detected') {
      continue;
    }
    const listener = state.subjects.find((s) => s.id === rep.toListenerId && s.alive);
    if (!listener || listener.id === teller.id) continue;

    const relTeller = ensureMultiDimRelation(listener, teller.id, state.tick);
    const relHero = listener.relations[hero.id];
    const trustTeller = relTeller.trust;
    const trustHero = relHero?.trust ?? 0.45;
    const resentmentHero = relHero?.resentment ?? 0;

    // Listener evaluates SUBJECTIVELY (NEVER reads `isObjectiveTruth`!)
    const believeScore = clamp01(
      trustTeller * 0.62 +
        (rep.comprehension === 'detailed' ? 0.2 : 0.1) -
        boastLevel * 0.28 -
        (relTeller.wariness ?? 0.2) * 0.25,
    );
    const believed = believeScore >= 0.36;

    // Mechanism 2: Emotional Contagion (Pride for friend vs Envy for rival vs Indifference)
    let prideDelta = 0;
    let envyDelta = 0;
    let bragIrritation = 0;
    let respectHeroDelta = 0;
    let respectTellerDelta = 0;
    let relationDelta = 0;
    let reasonRu = '';

    if (believed) {
      // Hero's subjective reputation in THIS listener's eyes
      const heroRep = getOrCreateReputation(state, listener.id, hero.id);
      const tellerRep = getOrCreateReputation(state, listener.id, teller.id);

      if (input.embarrassingOrHarshToListener) {
        // An objectively TRUE message can WORSEN relations if it wounds listener's pride/interests!
        relationDelta = -0.18;
        bragIrritation = 0.38;
        reasonRu = 'правдивое сообщение задело слушателя и ухудшило отношение к рассказчику';
        if (isObjectiveTruth) ib.telemetry.truthWorsenedRelations += 1;
        if (state.ablation?.hesolEnabled !== false) {
          triggerEmotionalReaction(state, listener, {
            kind: 'resentment',
            blendedWith: 'anger',
            intensity: 0.5,
            origin: `harsh_truth:${teller.id}`,
            targetId: teller.id,
          });
        }
      } else {
        respectHeroDelta = Number((0.14 * believeScore).toFixed(3));
        heroRep.courage = clamp01(heroRep.courage + respectHeroDelta);
        heroRep.competence = clamp01(heroRep.competence + respectHeroDelta * 0.7);

        // Pride ONLY spreads if listener cares positively for hero (not automatic!)
        if (!isSelf && trustHero >= 0.58 && resentmentHero < 0.25) {
          prideDelta = Number((0.28 * trustHero).toFixed(3));
          if (state.ablation?.hesolEnabled !== false) {
            triggerEmotionalReaction(state, listener, {
              kind: 'pride',
              blendedWith: 'joy',
              intensity: clamp01(prideDelta + 0.2),
              origin: `proud_of:${hero.id}`,
              targetId: hero.id,
            });
          }
        } else if (resentmentHero >= 0.35 || (isSelf && relTeller.resentment && relTeller.resentment >= 0.3)) {
          // Rival feels ENVY instead of pride!
          envyDelta = Number((0.32 * Math.max(resentmentHero, 0.4)).toFixed(3));
          relationDelta -= 0.08;
          if (state.ablation?.hesolEnabled !== false) {
            triggerEmotionalReaction(state, listener, {
              kind: 'envy',
              blendedWith: 'resentment',
              intensity: clamp01(envyDelta + 0.15),
              origin: `envy_achievement:${hero.id}`,
              targetId: hero.id,
            });
          }
        }

        // Mechanism 3: Status-by-association vs Excessive Bragging Backlash!
        if (boastLevel >= 0.72 && trustTeller < 0.72) {
          bragIrritation = Number(((boastLevel - 0.5) * 0.85).toFixed(3));
          respectTellerDelta = -0.1;
          relationDelta -= 0.12;
          ib.telemetry.boastBacklashes += 1;
          reasonRu = 'чрезмерное хвастовство вызвало раздражение слушателя';
          if (state.ablation?.hesolEnabled !== false) {
            triggerEmotionalReaction(state, listener, {
              kind: 'annoyance',
              intensity: clamp01(bragIrritation),
              origin: `boast_backlash:${teller.id}`,
              targetId: teller.id,
            });
          }
        } else if (!isSelf && input.associationClaim && trustHero >= 0.48) {
          // Status by association: "I know the hero closely!"
          respectTellerDelta = Number((0.11 * believeScore * trustHero).toFixed(3));
          tellerRep.competence = clamp01(tellerRep.competence + respectTellerDelta);
          tellerRep.reliability = clamp01(tellerRep.reliability + respectTellerDelta * 0.5);
          relationDelta += 0.09;
          reasonRu = 'престиж рассказчика вырос через ассоциацию с уважаемым героем';
        } else {
          respectTellerDelta = isSelf ? Number((0.1 * believeScore).toFixed(3)) : 0.04;
          tellerRep.competence = clamp01(tellerRep.competence + respectTellerDelta * 0.6);
          relationDelta += 0.08;
          reasonRu = prideDelta > 0
            ? 'слушатель разделил гордость за достижение'
            : envyDelta > 0
              ? 'слушатель признал факт, но испытал зависть'
              : 'слушатель поверил рассказу о достижении';
        }

        if (!isObjectiveTruth && relationDelta > 0) {
          ib.telemetry.lieTemporarilyImproved += 1;
        }
      }
    } else {
      bragIrritation = boastLevel >= 0.6 ? 0.28 : 0.08;
      relationDelta = -0.05;
      reasonRu = 'слушатель усомнился в рассказе';
    }

    relTeller.trust = clamp01(relTeller.trust + relationDelta);
    relTeller.resentment = clamp01((relTeller.resentment ?? 0) + (bragIrritation > 0.25 ? 0.1 : 0));
    relTeller.lastInteractionTick = state.tick;

    encodeMemory(listener, {
      tick: state.tick,
      channel: 'episodic',
      summary: `${teller.name} рассказал о «${titleRu}» (${hero.name}) — ${reasonRu}`,
      sourceId: teller.id,
      hopCount: 1,
      mutated: false,
      confidence: believeScore,
      emotionalCharge: prideDelta > 0 ? 0.45 : bragIrritation > 0.25 || envyDelta > 0.2 ? -0.35 : 0.15,
      salience: 0.62,
      location: { ...listener.pos },
      tags: ['achievement_story', hero.id, teller.id, believed ? 'believed' : 'doubted'],
    });

    reactions.push({
      listenerId: listener.id,
      listenerName: listener.name,
      believed,
      prideDelta,
      envyDelta,
      respectHeroDelta,
      respectTellerDelta,
      bragIrritation,
      relationDelta: Number(relationDelta.toFixed(3)),
      reasonRu,
    });
  }

  const rec: AchievementStoryRecord = {
    id: `ach-${state.nextId++}`,
    tick: state.tick,
    tellerId: teller.id,
    tellerName: teller.name,
    heroId: hero.id,
    heroName: hero.name,
    titleRu,
    isSelf,
    isObjectiveTruth,
    associationClaim: input.associationClaim,
    boastLevel,
    listenerReactions: reactions,
  };
  ib.achievementStories.push(rec);
  if (ib.achievementStories.length > 60) ib.achievementStories.splice(0, ib.achievementStories.length - 60);
  ib.telemetry.achievementsShared += 1;

  // Brokerage info credit when teller relays another's deed
  if (!isSelf && reactions.some((r) => r.believed)) {
    const prof = ensureBrokerageProfile(state, teller);
    prof.infoRelayed += 1;
    prof.lastActivityTick = state.tick;
    recomputeBrokerageForNpc(state, teller);
  }

  return rec;
}

/**
 * Expose a previously believed false achievement story -> destroys trust & penalizes broker credibility!
 */
export function exposeAchievementLie(
  state: WorldState,
  storyId: string,
  discoverer: Subject,
): { exposed: boolean; trustPenalty: number } {
  const ib = ensureIntegratedBehaviorState(state);
  const story = ib.achievementStories.find((s) => s.id === storyId);
  if (!story || story.isObjectiveTruth) return { exposed: false, trustPenalty: 0 };

  const teller = state.subjects.find((s) => s.id === story.tellerId);
  const rel = ensureMultiDimRelation(discoverer, story.tellerId, state.tick);
  const penalty = 0.3;
  rel.trust = clamp01(rel.trust - penalty);
  rel.wariness = clamp01(rel.wariness + 0.32);
  rel.resentment = clamp01((rel.resentment ?? 0) + 0.26);

  const tellerRep = getOrCreateReputation(state, discoverer.id, story.tellerId);
  tellerRep.honesty = clamp01(tellerRep.honesty - 0.32);
  tellerRep.reliability = clamp01(tellerRep.reliability - 0.26);
  tellerRep.competence = clamp01(tellerRep.competence - 0.16);

  if (teller) {
    penalizeBrokerCredibility(state, teller, 0.3, `разоблачена ложь о «${story.titleRu}»`);
  }
  if (state.ablation?.hesolEnabled !== false) {
    triggerEmotionalReaction(state, discoverer, {
      kind: 'anger',
      blendedWith: 'disappointment',
      intensity: 0.62,
      origin: `achievement_lie_exposed:${story.tellerId}`,
      targetId: story.tellerId,
    });
  }
  recordSocialMemoryEntry(state, discoverer.id, {
    tick: state.tick,
    kind: 'deceived',
    actorId: story.tellerId,
    targetId: discoverer.id,
    valence: -0.78,
    confidence: 0.95,
    sourceId: 'self',
    summaryRu: `Разоблачил ложь ${story.tellerName} о «${story.titleRu}»`,
  });
  return { exposed: true, trustPenalty: penalty };
}

// === 5. Non-Locking Dialogue Floor Management (Part X §14) ===

export type DialogueFloorActKind = DialogueFloorEvent['kind'];

export interface DialogueFloorActInput {
  speaker: Subject;
  act: DialogueFloorActKind;
  targetNpc?: Subject;
  style?: SpeechStyle;
}

export function emitDialogueFloorAct(
  state: WorldState,
  input: DialogueFloorActInput,
): {
  channel: DialogueFloorChannel;
  event: DialogueFloorEvent;
  heardCount: number;
  understoodCount: number;
  interruptedSpeakerId?: string;
} {
  const { speaker, act, targetNpc } = input;
  const ib = ensureIntegratedBehaviorState(state);

  // Locate or open a LOCAL conversation floor channel (strictly spatial <= 16u, NO global lock!)
  let channel = ib.dialogueChannels.find(
    (ch) => dist2(ch.location, speaker.pos) <= 16 && state.tick - ch.lastActivityTick <= 25,
  );
  if (!channel) {
    channel = {
      id: `dfl-${state.nextId++}`,
      location: { ...speaker.pos },
      activeSpeakerId: speaker.id,
      activeSpeakerName: speaker.name,
      startedTick: state.tick,
      lastActivityTick: state.tick,
      requesters: [],
      listeners: [],
      refusedListeners: [],
      interruptedByIds: [],
      isGroupAddress: act === 'address_group',
    };
    ib.dialogueChannels.push(channel);
    if (ib.dialogueChannels.length > 40) ib.dialogueChannels.splice(0, ib.dialogueChannels.length - 40);
  }

  const prevSpeakerId = channel.activeSpeakerId;
  const isGroup = act === 'address_group' || act === 'demand_silence';
  const style: SpeechStyle =
    input.style ??
    (act === 'address_group' || act === 'demand_silence'
      ? 'public_address'
      : act === 'interrupt'
        ? 'loud'
        : 'normal');

  // Strictly physical UCOL AOE emission!
  const res = emitSemanticMessage(state, speaker, {
    category: 'dialogue_floor',
    speechAct: act as SpeechActKind,
    style,
    emotionTone: act === 'interrupt' || act === 'demand_silence' ? 'angry' : act === 'yield_floor' ? 'warm' : 'neutral',
    urgency: act === 'interrupt' || act === 'demand_silence' ? 0.78 : act === 'address_group' ? 0.65 : 0.45,
    summaryRu: `${speaker.name}: ${act}${targetNpc ? ` → ${targetNpc.name}` : ''}`,
    components: {
      intendedTargetIds: targetNpc ? [targetNpc.id] : undefined,
      calledName: targetNpc?.name,
      floorTargetSpeakerId: prevSpeakerId !== speaker.id ? prevSpeakerId : targetNpc?.id,
      isGroupAddress: isGroup,
    },
  });

  const heardReports = res.reports.filter((r) => r.comprehension !== 'unheard' && r.comprehension !== 'sound_only');
  const understoodReports = heardReports.filter(
    (r) => r.comprehension === 'detailed' || r.comprehension === 'general_meaning' || r.comprehension === 'partial',
  );

  let interruptedSpeakerId: string | undefined;
  let summaryRu = `${speaker.name} (${act})`;

  // Update non-locking floor state & apply real social/HESOL consequences!
  channel.lastActivityTick = state.tick;
  channel.location = { ...speaker.pos };

  if (act === 'request_floor') {
    if (!channel.requesters.some((r) => r.npcId === speaker.id)) {
      channel.requesters.push({ npcId: speaker.id, npcName: speaker.name, tick: state.tick });
    }
    summaryRu = `${speaker.name} попросил слово`;
  } else if (act === 'claim_floor' || act === 'hold_floor' || act === 'address_group' || act === 'address_person') {
    if (prevSpeakerId && prevSpeakerId !== speaker.id && act === 'claim_floor') {
      interruptedSpeakerId = prevSpeakerId;
      if (!channel.interruptedByIds.includes(speaker.id)) channel.interruptedByIds.push(speaker.id);
    }
    channel.activeSpeakerId = speaker.id;
    channel.activeSpeakerName = speaker.name;
    channel.isGroupAddress = isGroup;
    if (act === 'address_group') ib.telemetry.groupAddresses += 1;
    summaryRu = act === 'address_group'
      ? `${speaker.name} обратился ко всем рядом (услышали ${heardReports.length}, поняли ${understoodReports.length})`
      : `${speaker.name} взял/удерживает слово`;
  } else if (act === 'yield_floor' || act === 'invite_turn' || act === 'invite_response') {
    const nextSpeaker = targetNpc ?? (channel.requesters[0] ? state.subjects.find((s) => s.id === channel.requesters[0].npcId) : undefined);
    if (nextSpeaker) {
      channel.activeSpeakerId = nextSpeaker.id;
      channel.activeSpeakerName = nextSpeaker.name;
      channel.requesters = channel.requesters.filter((r) => r.npcId !== nextSpeaker.id);
      // Social gratitude & respect for yielding the floor!
      const rel = nextSpeaker.relations[speaker.id] ?? {
        targetId: speaker.id,
        familiarity: 0.2,
        trust: 0.45,
        wariness: 0.2,
        resentment: 0,
        lastInteractionTick: state.tick,
        sharedEvents: 0,
      };
      rel.trust = clamp01(rel.trust + 0.06);
      nextSpeaker.relations[speaker.id] = rel;
      if (state.ablation?.hesolEnabled !== false) {
        triggerEmotionalReaction(state, nextSpeaker, {
          kind: 'gratitude',
          intensity: 0.32,
          origin: `yielded_floor:${speaker.id}`,
          targetId: speaker.id,
        });
      }
      recordSocialMemoryEntry(state, nextSpeaker.id, {
        tick: state.tick,
        kind: 'yielded_floor',
        actorId: speaker.id,
        targetId: nextSpeaker.id,
        valence: 0.35,
        confidence: 0.9,
        sourceId: 'self',
        summaryRu: `${speaker.name} вежливо уступил слово`,
      });
    }
    ib.telemetry.floorYields += 1;
    summaryRu = `${speaker.name} уступил слово${nextSpeaker ? ` → ${nextSpeaker.name}` : ''}`;
  } else if (act === 'interrupt' || act === 'demand_silence') {
    if (prevSpeakerId && prevSpeakerId !== speaker.id) {
      interruptedSpeakerId = prevSpeakerId;
      if (!channel.interruptedByIds.includes(speaker.id)) channel.interruptedByIds.push(speaker.id);
      const prevSpeaker = state.subjects.find((s) => s.id === prevSpeakerId && s.alive);
      if (prevSpeaker && heardReports.some((r) => r.toListenerId === prevSpeaker.id)) {
        const rel = ensureMultiDimRelation(prevSpeaker, speaker.id, state.tick);
        rel.trust = clamp01(rel.trust - 0.08);
        rel.resentment = clamp01((rel.resentment ?? 0) + 0.12);
        if (state.ablation?.hesolEnabled !== false) {
          triggerEmotionalReaction(state, prevSpeaker, {
            kind: 'annoyance',
            blendedWith: 'resentment',
            intensity: 0.45,
            origin: `interrupted_by:${speaker.id}`,
            targetId: speaker.id,
          });
        }
        recordSocialMemoryEntry(state, prevSpeaker.id, {
          tick: state.tick,
          kind: 'interrupted_speech',
          actorId: speaker.id,
          targetId: prevSpeaker.id,
          valence: -0.4,
          confidence: 0.92,
          sourceId: 'self',
          summaryRu: `${speaker.name} перебил речь`,
        });
      }
    }
    channel.activeSpeakerId = speaker.id;
    channel.activeSpeakerName = speaker.name;
    ib.telemetry.floorInterruptions += 1;
    summaryRu = `${speaker.name} перебил${interruptedSpeakerId ? ` (${interruptedSpeakerId})` : ''}`;
  } else if (act === 'refuse_to_listen') {
    if (!channel.refusedListeners.includes(speaker.id)) channel.refusedListeners.push(speaker.id);
    channel.listeners = channel.listeners.filter((id) => id !== speaker.id);
    ib.telemetry.refusalsToListen += 1;
    const prevSpeaker = state.subjects.find((s) => s.id === (targetNpc?.id ?? prevSpeakerId) && s.alive);
    if (prevSpeaker && prevSpeaker.id !== speaker.id) {
      const rel = ensureMultiDimRelation(prevSpeaker, speaker.id, state.tick);
      rel.trust = clamp01(rel.trust - 0.06);
    }
    summaryRu = `${speaker.name} отказался слушать`;
  } else if (act === 'acknowledge_listening') {
    if (!channel.listeners.includes(speaker.id)) channel.listeners.push(speaker.id);
    channel.refusedListeners = channel.refusedListeners.filter((id) => id !== speaker.id);
    summaryRu = `${speaker.name} подтвердил, что слушает`;
  } else if (act === 'request_listening') {
    summaryRu = `${speaker.name} попросил выслушать (услышали ${heardReports.length})`;
  }

  // Track listeners who actually heard & attended (excluding refused)
  for (const r of understoodReports) {
    if (!channel.refusedListeners.includes(r.toListenerId) && !channel.listeners.includes(r.toListenerId)) {
      channel.listeners.push(r.toListenerId);
    }
  }

  const event: DialogueFloorEvent = {
    tick: state.tick,
    kind: act,
    speakerId: speaker.id,
    speakerName: speaker.name,
    targetId: targetNpc?.id,
    heardCount: heardReports.length,
    understoodCount: understoodReports.length,
    interruptedSpeakerId,
    summaryRu,
  };
  ib.dialogueEvents.push(event);
  if (ib.dialogueEvents.length > 90) ib.dialogueEvents.splice(0, ib.dialogueEvents.length - 90);

  return {
    channel,
    event,
    heardCount: heardReports.length,
    understoodCount: understoodReports.length,
    interruptedSpeakerId,
  };
}

// === 6. Post-AOE Social/Dialogue Listener Hook ===

function onSocialDialogueSpeechReceived(ctx: SearchSpeechListenerContext): void {
  const { state, speaker, listener, msg, understood } = ctx;
  if (!understood || !listener.alive) return;

  // If a wounded NPC calls for bandage (`ask_for_bandage`), a nearby trusted/empathetic listener evaluates helping!
  if (msg.speechAct === 'ask_for_bandage') {
    const trust = listener.relations[speaker.id]?.trust ?? 0.45;
    const resent = listener.relations[speaker.id]?.resentment ?? 0;
    const willingness = trust - resent * 0.8 + (listener.factionId === speaker.factionId ? 0.2 : 0);
    if (willingness >= 0.45 && dist2(listener.pos, speaker.pos) <= 22) {
      recordSocialMemoryEntry(state, listener.id, {
        tick: state.tick,
        kind: 'helped',
        actorId: listener.id,
        targetId: speaker.id,
        valence: 0.4,
        confidence: 0.9,
        sourceId: 'self',
        summaryRu: `Услышал крик ${speaker.name} о перевязке и решил помочь`,
      });
    }
  }

  // If someone accuses assault (`accuse_assault`), listeners record subjective testimony (NOT truth!)
  if (msg.speechAct === 'accuse_assault') {
    recordSocialMemoryEntry(state, listener.id, {
      tick: state.tick,
      kind: 'spread_info',
      actorId: speaker.id,
      valence: -0.25,
      confidence: ctx.believeScore,
      sourceId: speaker.id,
      summaryRu: `${speaker.name} обвинил обидчика в нападении`,
    });
  }
}

registerSocialDialogueListener(onSocialDialogueSpeechReceived);

// === 7. Periodic Autonomous Step (Social Network, Brokerage & Dialogue Maintenance) ===

export function stepSocialNetworkAndDialogue(state: WorldState, _dt: number): void {
  if (state.ablation?.integratedBehaviorEnabled === false) return;
  const ib = ensureIntegratedBehaviorState(state);

  // Clean up stale dialogue channels
  if (state.tick % 10 === 0 && ib.dialogueChannels.length > 0) {
    ib.dialogueChannels = ib.dialogueChannels.filter((ch) => state.tick - ch.lastActivityTick <= 45);
  }

  // Periodic brokerage recomputation & organic social introductions (low-cost staggered cadence)
  if (state.tick % 18 !== 0) return;
  const alive = state.subjects.filter((s) => s.alive);
  if (alive.length < 3) return;

  // Update brokerage profiles for active brokers & detect death decay
  for (const prof of Object.values(ib.brokerageByNpc)) {
    const npc = state.subjects.find((s) => s.id === prof.npcId);
    if (npc) recomputeBrokerageForNpc(state, npc);
  }

  // Sample up to 2 potential organic introductions per cadence cycle (strictly local proximity!)
  let introsDone = 0;
  const offset = (state.tick * 7) % alive.length;
  for (let k = 0; k < Math.min(alive.length, 18) && introsDone < 2; k++) {
    const broker = alive[(offset + k) % alive.length];
    const nearby = alive.filter((o) => o.id !== broker.id && dist2(o.pos, broker.pos) <= 12);
    if (nearby.length < 2) continue;

    // Find two nearby contacts who trust broker enough, but don't yet know each other well
    const knownContacts = nearby.filter((o) => (broker.relations[o.id]?.trust ?? 0) >= 0.48);
    if (knownContacts.length < 2) continue;
    const pA = knownContacts[0];
    const pB = knownContacts.find((o) => o.id !== pA.id && (pA.relations[o.id]?.familiarity ?? 0) < 0.25);
    if (!pB) continue;

    const introRes = performSocialIntroduction(state, {
      introducer: broker,
      personA: pA,
      personB: pB,
      motive: pA.factionId === pB.factionId ? 'friendship' : 'trade',
      framing: 'honest',
    });
    if (introRes.ok) introsDone += 1;
  }

  // Register unified causal note on emerging informal brokers when bridgeScore crosses threshold
  if (state.tick % 54 === 0) {
    const topBroker = Object.values(ib.brokerageByNpc)
      .filter((p) => p.active && p.bridgeScore >= 0.5)
      .sort((a, b) => b.informalInfluence - a.informalInfluence)[0];
    if (topBroker) {
      const bNpc = state.subjects.find((s) => s.id === topBroker.npcId && s.alive);
      if (bNpc) {
        registerUnifiedCausalEvent(state, {
          kind: 'communication',
          actorIds: [bNpc.id],
          initiatorId: bNpc.id,
          location: { ...bNpc.pos },
          causeIds: [],
          action: 'informal_brokerage',
          physicalResult: `bridge=${topBroker.bridgeScore}, influence=${topBroker.informalInfluence}`,
          objectiveSummary: `${bNpc.name} закрепил роль неформального посредника (знакомств: ${topBroker.introductionsMade}, мостов: ${topBroker.distinctGroupBridges}).`,
          perceivedSummary: 'Неформальное влияние выросло из реальных знакомств и обмена сведениями.',
          mechanism: 'Посредничество в социальной сети',
        });
      }
    }
  }
}
