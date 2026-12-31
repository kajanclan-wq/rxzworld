/**
 * RZX Faction Ecology Engine
 * Implements the four distinct faction ecologies, event-driven corpse lifecycle,
 * cemeteries, battlefields, necromancy forms (skeleton/zombie/wraith),
 * ELVEN_CUSTODIAL_CONTROL, battlefield challenges, typed budgeted expeditions,
 * and 5-level local knowledge with zero global omniscience.
 */

import { hashString, createInitialRzxState } from './rzx';
import { requestNpcDirective } from './brainCore';
import { getCalibratedExpeditionBaseRange } from './rzxPredictiveMotivation';
import {
  type ActorKnowledgeStore,
  type BattlefieldSite,
  type BattleChallenge,
  type BattleChallengeStatus,
  type CardSelectionAuditRecord,
  type CardSelectionStats,
  type CemeterySite,
  type CorpseActionKind,
  type CorpseBodyState,
  type CorpseCluster,
  type CorpseEntity,
  type ElvenCustodialControl,
  type ElvenEscalationStage,
  type Expedition,
  type ExpeditionBudgetState,
  type ExpeditionMissionType,
  type FactionEcologyRow,
  type FactionEcologySnapshot,
  type IntelSourceKind,
  type KnowledgeEntry,
  type KnowledgeObjectKind,
  type NecromanticInterest,
  type NpcActionCardDefinition,
  type SettlementHub,
  type SiteLifecycleStatus,
  type SiteType,
  type SpeciesId,
  type Subject,
  type UndeadForm,
  type Vec2,
  type WorldState,
} from './types';
import { SPECIES_BIOLOGY, SPECIES_NAMES_POOL } from './multifaction';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function dist2(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function detRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const ALL_MISSION_TYPES: ExpeditionMissionType[] = [
  'colonization',
  'recon',
  'military',
  'corpse_recovery',
  'hunting',
  'courier',
  'patrol',
  'diplomacy',
  'supply',
  'battlefield_challenge',
];

export const DEFAULT_MISSION_BUDGETS: Record<ExpeditionMissionType, number> = {
  colonization: 8,
  recon: 10,
  military: 6,
  corpse_recovery: 6,
  hunting: 7,
  courier: 8,
  patrol: 6,
  diplomacy: 6,
  supply: 6,
  battlefield_challenge: 3,
};

/**
 * Baseline expedition range profiles (initial calibration directions — dynamically
 * scaled by logistics, food, endurance, transport, intel, org & RZX!).
 * Undead: very far; Orc: far; Human: medium; Elf: short.
 */
export const FACTION_BASE_EXPEDITION_RANGE: Record<SpeciesId, number> = {
  undead: 4600,
  orc: 3400,
  human: 2100,
  elf: 1050,
};

const MISSION_RANGE_MULT: Record<ExpeditionMissionType, number> = {
  colonization: 0.9,
  recon: 1.25,
  military: 0.95,
  corpse_recovery: 1.35,
  hunting: 1.05,
  courier: 1.4,
  patrol: 0.55,
  diplomacy: 1.0,
  supply: 0.85,
  battlefield_challenge: 1.0,
};

export function createDefaultExpeditionBudgets(): ExpeditionBudgetState {
  const activeCounts = {} as Record<ExpeditionMissionType, number>;
  const rejectedByBudget = {} as Record<ExpeditionMissionType, number>;
  for (const t of ALL_MISSION_TYPES) {
    activeCounts[t] = 0;
    rejectedByBudget[t] = 0;
  }
  return {
    limits: { ...DEFAULT_MISSION_BUDGETS },
    activeCounts,
    rejectedByBudget,
  };
}

export function createEmptyCardStats(): CardSelectionStats {
  return {
    totalSelections: 0,
    factionSpecificSelections: 0,
    universalSelections: 0,
    rejectedUnavailable: 0,
    availableFactionTotal: 0,
    availableUniversalTotal: 0,
    consideredFactionTotal: 0,
    consideredUniversalTotal: 0,
    repeatSelections: 0,
    universalScoreSum: 0,
    factionScoreSum: 0,
    universalPreferredCount: 0,
    factionPreferredCount: 0,
    excludedByReason: {},
    bySpecies: {
      human: { faction: 0, universal: 0 },
      undead: { faction: 0, universal: 0 },
      orc: { faction: 0, universal: 0 },
      elf: { faction: 0, universal: 0 },
    },
    byCategory: {},
    byRole: {},
    bySituation: {},
  };
}

export function createActorKnowledgeStore(actorId: string): ActorKnowledgeStore {
  return {
    actorId,
    entries: {},
    lastSyncTick: 0,
  };
}

export function inferSiteType(hub: SettlementHub): SiteType {
  if (hub.siteType) return hub.siteType;
  if (hub.lifecycleStatus === 'ruins' || hub.lifecycleStatus === 'destroyed') return 'ruins';
  if (hub.lifecycleStatus === 'abandoned') return 'abandoned';
  const sp = hub.foundingSpecies ?? 'human';
  if (hub.kind === 'keep' || hub.kind === 'rival-keep') return 'castle';
  if (sp === 'undead') return hub.isEmergent ? 'barrow' : 'barrow';
  if (sp === 'orc') return hub.isEmergent ? 'orc-camp' : 'orc-camp';
  if (sp === 'elf') return 'elf-settlement';
  return 'human-settlement';
}

export function isFortificationHub(hub: SettlementHub): boolean {
  if (hub.isFortification !== undefined) return hub.isFortification;
  const st = inferSiteType(hub);
  return (
    hub.kind === 'keep' ||
    hub.kind === 'rival-keep' ||
    st === 'castle' ||
    st === 'fort' ||
    st === 'tower' ||
    st === 'military-base'
  );
}

/** Ensure every new optional field exists cleanly (safe for legacy saves). */
export function ensureFactionEcologyState(state: WorldState): void {
  if (!Array.isArray(state.corpses)) state.corpses = [];
  if (!Array.isArray(state.cemeteries)) state.cemeteries = [];
  if (!Array.isArray(state.battlefields)) state.battlefields = [];
  if (!Array.isArray(state.corpseClusters)) state.corpseClusters = [];
  if (!Array.isArray(state.necromanticInterests)) state.necromanticInterests = [];
  if (!Array.isArray(state.corpseMissions)) state.corpseMissions = [];
  if (!Array.isArray(state.battleChallenges)) state.battleChallenges = [];
  if (!state.knowledgeByActor || typeof state.knowledgeByActor !== 'object') state.knowledgeByActor = {};
  if (!state.playerKnowledge || typeof state.playerKnowledge !== 'object') {
    state.playerKnowledge = createActorKnowledgeStore('player');
  }
  if (!state.expeditionBudgets || typeof state.expeditionBudgets !== 'object') {
    state.expeditionBudgets = createDefaultExpeditionBudgets();
  }
  if (!state.knownRoutes || typeof state.knownRoutes !== 'object') state.knownRoutes = {};
  if (!Array.isArray(state.cardAuditLog)) state.cardAuditLog = [];
  if (!state.cardStats || typeof state.cardStats !== 'object') state.cardStats = createEmptyCardStats();
  if (typeof state.suppressedDuplicateMissions !== 'number') state.suppressedDuplicateMissions = 0;
  if (typeof state.mergedTasksCount !== 'number') state.mergedTasksCount = 0;
  if (typeof state.reusedRoutesCount !== 'number') state.reusedRoutesCount = 0;
  if (typeof state.cannibalismEventsCount !== 'number') state.cannibalismEventsCount = 0;
  if (typeof state.graveyardBurialsCount !== 'number') state.graveyardBurialsCount = 0;
  if (typeof state.cremationsCount !== 'number') state.cremationsCount = 0;
  if (typeof state.reanimationsCount !== 'number') state.reanimationsCount = 0;
  if (typeof state.destroyedSettlementsCount !== 'number') state.destroyedSettlementsCount = 0;
  if (typeof state.barrowsBuiltCount !== 'number') state.barrowsBuiltCount = 0;
  if (typeof state.orcCampsBuiltCount !== 'number') state.orcCampsBuiltCount = 0;

  // Populate default siteType/lifecycleStatus/canCaptureNormally on hubs
  for (const hub of state.hubs) {
    if (!hub.siteType) {
      hub.siteType = inferSiteType(hub);
    }
    if (!hub.lifecycleStatus) {
      hub.lifecycleStatus = hub.isEmergent ? 'founded' : 'stable';
    }
    if (typeof hub.degradationLevel !== 'number') hub.degradationLevel = 0;
    if (hub.isFortification === undefined) hub.isFortification = isFortificationHub(hub);
    if (hub.canCaptureNormally === undefined) hub.canCaptureNormally = hub.siteType !== 'barrow';
  }

  // Assign undead initial visual forms deterministically if missing
  for (const s of state.subjects) {
    if ((s.species ?? 'human') === 'undead' && !s.undeadForm) {
      const r = detRand(hashString(s.id));
      s.undeadForm = r < 0.45 ? 'skeleton' : r < 0.8 ? 'zombie' : 'wraith';
    }
  }

  // Seed initial local knowledge only for hubs the player or each faction actually owns/sees
  seedInitialLocalKnowledge(state);
}

export function seedInitialLocalKnowledge(state: WorldState): void {
  const pk = state.playerKnowledge!;
  const playerFacId = 'faction-player';
  for (const hub of state.hubs) {
    const ownerId = hub.factionId ?? playerFacId;
    // Player starts knowing their own hubs (never enemy hidden camps/barrows far away!)
    if (ownerId === playerFacId && !pk.entries[hub.id]) {
      recordKnowledgeEntry(pk, {
        objectId: hub.id,
        objectKind: hub.siteType === 'barrow' ? 'barrow' : hub.siteType === 'orc-camp' ? 'camp' : 'hub',
        label: hub.name,
        pos: { ...hub.pos },
        factionIdHint: ownerId,
        statusHint: hub.lifecycleStatus ?? 'stable',
        lastSeenTick: state.tick,
        receivedTick: state.tick,
        source: 'direct_observation',
        confidence: 1,
        distortion: 0,
      });
    }
    // Each owning faction knows its own hubs
    const fk = getOrCreateActorKnowledge(state, ownerId);
    if (!fk.entries[hub.id]) {
      recordKnowledgeEntry(fk, {
        objectId: hub.id,
        objectKind: hub.siteType === 'barrow' ? 'barrow' : hub.siteType === 'orc-camp' ? 'camp' : 'hub',
        label: hub.name,
        pos: { ...hub.pos },
        factionIdHint: ownerId,
        statusHint: hub.lifecycleStatus ?? 'stable',
        lastSeenTick: state.tick,
        receivedTick: state.tick,
        source: 'direct_observation',
        confidence: 1,
        distortion: 0,
      });
    }
  }
  // If player has nearby hubs within sight radius of their home castle, allow basic local awareness
  const playerHome = state.hubs.find((h) => h.factionId === playerFacId || h.id === 'castle-central');
  if (playerHome) {
    for (const hub of state.hubs) {
      if (hub.id === playerHome.id || pk.entries[hub.id]) continue;
      const d = dist2(playerHome.pos, hub.pos);
      if (d <= 480) {
        recordKnowledgeEntry(pk, {
          objectId: hub.id,
          objectKind: hub.siteType === 'barrow' ? 'barrow' : hub.siteType === 'orc-camp' ? 'camp' : 'hub',
          label: hub.name,
          pos: { ...hub.pos },
          factionIdHint: hub.factionId,
          statusHint: hub.lifecycleStatus ?? 'stable',
          lastSeenTick: state.tick,
          receivedTick: state.tick,
          source: d <= 180 ? 'direct_observation' : 'trader',
          confidence: d <= 180 ? 0.92 : 0.65,
          distortion: d <= 180 ? 0.02 : 0.12,
        });
      }
    }
  }
}

export function getOrCreateActorKnowledge(state: WorldState, actorId: string): ActorKnowledgeStore {
  if (!state.knowledgeByActor) state.knowledgeByActor = {};
  if (!state.knowledgeByActor[actorId]) {
    state.knowledgeByActor[actorId] = createActorKnowledgeStore(actorId);
  }
  return state.knowledgeByActor[actorId];
}

export function recordKnowledgeEntry(
  store: ActorKnowledgeStore,
  incoming: KnowledgeEntry,
): void {
  const existing = store.entries[incoming.objectId];
  if (!existing) {
    store.entries[incoming.objectId] = { ...incoming, pos: { ...incoming.pos } };
    store.lastSyncTick = Math.max(store.lastSyncTick, incoming.receivedTick);
    return;
  }
  // Keep newer OR significantly higher-confidence intel; stale reports degrade naturally
  const isNewer = incoming.lastSeenTick > existing.lastSeenTick;
  const muchMoreReliable = incoming.confidence > existing.confidence + 0.18 && incoming.lastSeenTick >= existing.lastSeenTick - 40;
  if (isNewer || muchMoreReliable) {
    store.entries[incoming.objectId] = {
      ...existing,
      ...incoming,
      pos: { ...incoming.pos },
      isStale: false,
    };
    store.lastSyncTick = Math.max(store.lastSyncTick, incoming.receivedTick);
  }
}

/** Propagate an observation with optional physical distortion & confidence drop (scouts/couriers/rumors). */
export function transmitIntel(
  state: WorldState,
  targetStore: ActorKnowledgeStore,
  objectId: string,
  objectKind: KnowledgeObjectKind,
  label: string,
  objectivePos: Vec2,
  source: IntelSourceKind,
  seenTick: number,
  options: {
    factionIdHint?: string;
    statusHint?: SiteLifecycleStatus | 'active' | 'unknown';
    estimatedCount?: number;
    reporterId?: string;
    rumorNote?: string;
  } = {},
): KnowledgeEntry {
  const baseQuality: Record<IntelSourceKind, { conf: number; dist: number }> = {
    direct_observation: { conf: 0.96, dist: 0.01 },
    scout: { conf: 0.86, dist: 0.05 },
    courier: { conf: 0.82, dist: 0.06 },
    diplomat: { conf: 0.78, dist: 0.08 },
    trader: { conf: 0.65, dist: 0.14 },
    traveler: { conf: 0.56, dist: 0.2 },
    survivor: { conf: 0.62, dist: 0.18 },
    rumor: { conf: 0.36, dist: 0.34 },
  };
  const q = baseQuality[source];
  const age = Math.max(0, state.tick - seenTick);
  const agePenalty = Math.min(0.45, age / 1400);
  const conf = clamp01(q.conf - agePenalty);
  const distortion = clamp01(q.dist + agePenalty * 0.45);
  const h = hashString(`${objectId}:${source}:${seenTick}:${targetStore.actorId}`);
  const offsetMag = distortion * 240;
  const pos: Vec2 = {
    x: Math.round(objectivePos.x + (detRand(h) - 0.5) * offsetMag),
    z: Math.round(objectivePos.z + (detRand(h + 13.7) - 0.5) * offsetMag),
  };
  const entry: KnowledgeEntry = {
    objectId,
    objectKind,
    label,
    pos,
    factionIdHint: options.factionIdHint,
    statusHint: options.statusHint,
    estimatedCount: options.estimatedCount,
    lastSeenTick: seenTick,
    receivedTick: state.tick,
    source,
    confidence: Number(conf.toFixed(2)),
    distortion: Number(distortion.toFixed(2)),
    reporterId: options.reporterId,
    rumorNote: options.rumorNote,
    isStale: age > 240,
  };
  recordKnowledgeEntry(targetStore, entry);
  return entry;
}

/**
 * Record direct observation by an individual NPC ONLY (does NOT auto-sync to leader, faction, or player!).
 */
export function recordNpcDirectObservation(
  state: WorldState,
  npc: Subject,
  objectId: string,
  objectKind: KnowledgeObjectKind,
  label: string,
  pos: Vec2,
  options: {
    factionIdHint?: string;
    statusHint?: SiteLifecycleStatus | 'active' | 'unknown';
    estimatedCount?: number;
  } = {},
): KnowledgeEntry {
  if (!npc.knowledge) npc.knowledge = createActorKnowledgeStore(npc.id);
  return transmitIntel(state, npc.knowledge, objectId, objectKind, label, pos, 'direct_observation', state.tick, {
    ...options,
    reporterId: npc.id,
  });
}

/** Physically deliver an NPC's personal field intel to a faction/hub knowledge store. */
export function deliverNpcIntelToFaction(
  state: WorldState,
  npc: Subject,
  factionId: string,
  source: IntelSourceKind = 'scout',
): number {
  if (!npc.knowledge) return 0;
  const fk = getOrCreateActorKnowledge(state, factionId);
  let transferred = 0;
  for (const entry of Object.values(npc.knowledge.entries)) {
    transmitIntel(
      state,
      fk,
      entry.objectId,
      entry.objectKind,
      entry.label,
      entry.pos,
      source,
      entry.lastSeenTick,
      {
        factionIdHint: entry.factionIdHint,
        statusHint: entry.statusHint,
        estimatedCount: entry.estimatedCount,
        reporterId: npc.id,
        rumorNote: `Доставлено от ${npc.name} (${source})`,
      },
    );
    transferred++;
    // If player owns this faction, player receives report via courier/scout channel too!
    if (factionId === 'faction-player' && state.playerKnowledge) {
      transmitIntel(
        state,
        state.playerKnowledge,
        entry.objectId,
        entry.objectKind,
        entry.label,
        entry.pos,
        source,
        entry.lastSeenTick,
        {
          factionIdHint: entry.factionIdHint,
          statusHint: entry.statusHint,
          estimatedCount: entry.estimatedCount,
          reporterId: npc.id,
        },
      );
    }
  }
  return transferred;
}

/** Mark stale entries without erasing destroyed objects until news arrives. */
export function stepKnowledgePropagation(state: WorldState): void {
  ensureFactionEcologyState(state);
  const allStores: ActorKnowledgeStore[] = [
    state.playerKnowledge!,
    ...Object.values(state.knowledgeByActor!),
  ];
  for (const store of allStores) {
    for (const entry of Object.values(store.entries)) {
      const age = state.tick - entry.lastSeenTick;
      entry.isStale = age > 220;
      if (age > 220) {
        entry.confidence = clamp01(entry.confidence - 0.01);
      }
    }
  }

  // Living scouts/travelers physically passing near hubs, battlefields, cemeteries or corpses observe them locally
  const aliveSample = state.subjects.filter((s) => s.alive).slice(0, 60);
  for (const npc of aliveSample) {
    const viewR = state.hourOfDay >= 6 && state.hourOfDay <= 20 ? 180 : 85;
    for (const bf of state.battlefields ?? []) {
      if (dist2(npc.pos, bf.pos) <= viewR) {
        recordNpcDirectObservation(state, npc, bf.id, 'battlefield', bf.name, bf.pos, {
          statusHint: bf.burned ? 'destroyed' : 'active',
          estimatedCount: bf.corpseIds.length,
        });
        if (npc.factionId && !bf.knownByFactionIds.includes(npc.factionId)) {
          // If NPC is near a friendly hub, deliver report immediately; otherwise keep local until return
          const home = state.hubs.find((h) => h.id === npc.homeHubId);
          if (home && dist2(npc.pos, home.pos) <= home.radius + 45) {
            bf.knownByFactionIds.push(npc.factionId);
            deliverNpcIntelToFaction(state, npc, npc.factionId, 'scout');
            if ((npc.species ?? 'human') === 'undead') {
              registerNecromanticInterestFromKnowledge(state, npc.factionId, 'battlefield', bf.id, bf.pos, bf.corpseIds.length, 'scout');
            }
          }
        }
      }
    }
    for (const hub of state.hubs) {
      if (hub.factionId === npc.factionId) continue;
      if (dist2(npc.pos, hub.pos) <= viewR) {
        recordNpcDirectObservation(
          state,
          npc,
          hub.id,
          hub.siteType === 'barrow' ? 'barrow' : hub.siteType === 'orc-camp' ? 'camp' : 'hub',
          hub.name,
          hub.pos,
          {
            factionIdHint: hub.factionId,
            statusHint: hub.lifecycleStatus ?? 'stable',
          },
        );
        // Deliver report to faction only when NPC returns near a friendly hub
        const home = state.hubs.find((h) => h.id === npc.homeHubId);
        if (npc.factionId && home && dist2(npc.pos, home.pos) <= home.radius + 45) {
          deliverNpcIntelToFaction(state, npc, npc.factionId, 'scout');
        }
      }
    }
  }
}

export function getKnownWorldForPlayer(state: WorldState): KnowledgeEntry[] {
  ensureFactionEcologyState(state);
  return Object.values(state.playerKnowledge?.entries ?? {});
}

export function getKnownWorldForActor(state: WorldState, actorId: string): KnowledgeEntry[] {
  ensureFactionEcologyState(state);
  if (actorId === 'player') return getKnownWorldForPlayer(state);
  const subj = state.subjects.find((s) => s.id === actorId);
  if (subj?.knowledge) return Object.values(subj.knowledge.entries);
  return Object.values(state.knowledgeByActor?.[actorId]?.entries ?? {});
}

export function compareObjectiveVsKnowledge(state: WorldState, actorId: string): {
  actorId: string;
  known: KnowledgeEntry[];
  unknownHubs: SettlementHub[];
  unknownBattlefields: BattlefieldSite[];
  unknownCemeteries: CemeterySite[];
  staleOrOutdated: Array<{ entry: KnowledgeEntry; actualStatus: string }>;
} {
  const known = getKnownWorldForActor(state, actorId);
  const knownIds = new Set(known.map((k) => k.objectId));
  const unknownHubs = state.hubs.filter((h) => !knownIds.has(h.id));
  const unknownBattlefields = (state.battlefields ?? []).filter((b) => !knownIds.has(b.id));
  const unknownCemeteries = (state.cemeteries ?? []).filter((c) => !knownIds.has(c.id));
  const staleOrOutdated: Array<{ entry: KnowledgeEntry; actualStatus: string }> = [];
  for (const e of known) {
    if (e.objectKind === 'hub' || e.objectKind === 'camp' || e.objectKind === 'barrow') {
      const actual = state.hubs.find((h) => h.id === e.objectId);
      if (actual && actual.lifecycleStatus && actual.lifecycleStatus !== e.statusHint) {
        staleOrOutdated.push({ entry: e, actualStatus: actual.lifecycleStatus });
      }
    }
  }
  return { actorId, known, unknownHubs, unknownBattlefields, unknownCemeteries, staleOrOutdated };
}

// === Corpse Lifecycle, Battlefields, Cemeteries & Necromancy Forms ===

export function registerCorpseFromDeath(
  state: WorldState,
  subject: Subject,
  causeOfDeath: string,
  killerId?: string,
  killerFactionId?: string,
): CorpseEntity {
  ensureFactionEcologyState(state);
  const existing = state.corpses!.find((c) => c.characterId === subject.id);
  if (existing) return existing;

  const corpseId = `corpse-${state.nextId++}`;
  const isAlreadySkeletal = subject.undeadForm === 'skeleton';
  const corpse: CorpseEntity = {
    id: corpseId,
    characterId: subject.id,
    characterName: subject.name,
    formerFactionId: subject.factionId ?? 'faction-player',
    species: subject.species ?? 'human',
    pos: { ...subject.pos },
    deathTick: state.tick,
    causeOfDeath,
    bodyState: isAlreadySkeletal ? 'SKELETAL_REMAINS' : 'FRESH_CORPSE',
    integrity: 1,
    boneQuality: subject.species === 'orc' ? 0.95 : subject.species === 'elf' ? 0.85 : 0.8,
    fleshAmount: isAlreadySkeletal ? 0 : subject.species === 'orc' ? 1.0 : subject.species === 'elf' ? 0.65 : 0.8,
    lastStateChangeTick: state.tick,
    nextDecayCheckTick: state.tick + 120,
    inventorySnapshot: { ...subject.pack },
    history: [{ tick: state.tick, event: `Смерть: ${causeOfDeath}`, actorId: killerId }],
  };

  // Preserve dead character identity & death record (NEVER delete the Subject!)
  subject.alive = false;
  subject.bodyId = corpseId;
  subject.deathInfo = {
    cause: causeOfDeath,
    tick: state.tick,
    pos: { ...subject.pos },
    killerId,
    killerFactionId,
    formerFactionId: subject.factionId ?? 'faction-player',
    formerSpecies: subject.species ?? 'human',
    formerHomeHubId: subject.homeHubId,
    postDeathLog: [{ tick: state.tick, action: `Тело образовано (${corpse.bodyState})`, actorId: killerId }],
  };

  state.corpses!.push(corpse);
  if (state.corpses!.length > 600) {
    // Consolidate oldest destroyed/burnt records while keeping character deathInfo intact
    const removableIdx = state.corpses!.findIndex((c) => c.bodyState === 'DESTROYED_REMAINS');
    if (removableIdx >= 0) state.corpses!.splice(removableIdx, 1);
  }

  return corpse;
}

export function recordBattlefieldCasualty(
  state: WorldState,
  corpse: CorpseEntity,
  involvedFactionIds: string[],
): BattlefieldSite {
  ensureFactionEcologyState(state);
  let bf = state.battlefields!.find((b) => dist2(b.pos, corpse.pos) <= 90 && state.tick - b.lastSkirmishTick <= 400);
  if (!bf) {
    bf = {
      id: `bf-${state.nextId++}`,
      name: `Поле брани (${Math.round(corpse.pos.x)}, ${Math.round(corpse.pos.z)})`,
      pos: { ...corpse.pos },
      startedTick: state.tick,
      lastSkirmishTick: state.tick,
      factionIds: Array.from(new Set(involvedFactionIds)),
      corpseIds: [],
      totalCasualties: 0,
      active: true,
      necromanticThreat: 0,
      knownByFactionIds: Array.from(new Set(involvedFactionIds)),
      history: [{ tick: state.tick, note: 'Начало поля сражения' }],
    };
    state.battlefields!.push(bf);
  }
  if (!bf.corpseIds.includes(corpse.id)) {
    bf.corpseIds.push(corpse.id);
    bf.totalCasualties += 1;
  }
  for (const fId of involvedFactionIds) {
    if (!bf.factionIds.includes(fId)) bf.factionIds.push(fId);
    if (!bf.knownByFactionIds.includes(fId)) bf.knownByFactionIds.push(fId);
    // Only factions actually involved in the battle know immediately; others must discover it!
    const fk = getOrCreateActorKnowledge(state, fId);
    transmitIntel(state, fk, bf.id, 'battlefield', bf.name, bf.pos, 'direct_observation', state.tick, {
      statusHint: 'active',
      estimatedCount: bf.corpseIds.length,
    });
    if (fId === 'faction-player' && state.playerKnowledge) {
      transmitIntel(state, state.playerKnowledge, bf.id, 'battlefield', bf.name, bf.pos, 'direct_observation', state.tick, {
        statusHint: 'active',
        estimatedCount: bf.corpseIds.length,
      });
    }
  }
  bf.lastSkirmishTick = state.tick;
  bf.necromanticThreat = clamp01(bf.corpseIds.length / 10);
  corpse.battlefieldId = bf.id;
  updateCorpseClusterForPos(state, bf.pos, bf.id);
  return bf;
}

export function updateCorpseClusterForPos(
  state: WorldState,
  pos: Vec2,
  battlefieldId?: string,
  cemeteryId?: string,
): CorpseCluster {
  ensureFactionEcologyState(state);
  const nearby = state.corpses!.filter(
    (c) =>
      dist2(c.pos, pos) <= 110 &&
      c.bodyState !== 'DESTROYED_REMAINS' &&
      c.bodyState !== 'REANIMATED',
  );
  let cluster = state.corpseClusters!.find((cl) => dist2(cl.pos, pos) <= 110);
  if (!cluster) {
    cluster = {
      id: `cl-${state.nextId++}`,
      pos: { ...pos },
      corpseIds: [],
      availableForReanimation: 0,
      availableForMeat: 0,
      battlefieldId,
      cemeteryId,
      lastUpdatedTick: state.tick,
    };
    state.corpseClusters!.push(cluster);
  }
  cluster.corpseIds = nearby.map((c) => c.id);
  cluster.availableForReanimation = nearby.filter(
    (c) =>
      c.bodyState === 'FRESH_CORPSE' ||
      c.bodyState === 'DECOMPOSING' ||
      c.bodyState === 'SKELETAL_REMAINS' ||
      c.bodyState === 'PARTIALLY_CONSUMED' ||
      c.bodyState === 'DISMEMBERED',
  ).length;
  cluster.availableForMeat = nearby.filter(
    (c) =>
      (c.bodyState === 'FRESH_CORPSE' || c.bodyState === 'PARTIALLY_CONSUMED') &&
      c.fleshAmount > 0.15,
  ).length;
  if (battlefieldId) cluster.battlefieldId = battlefieldId;
  if (cemeteryId) cluster.cemeteryId = cemeteryId;
  cluster.lastUpdatedTick = state.tick;
  for (const c of nearby) c.clusterId = cluster.id;
  return cluster;
}

export function registerNecromanticInterestFromKnowledge(
  state: WorldState,
  factionId: string,
  targetKind: NecromanticInterest['targetKind'],
  targetId: string,
  pos: Vec2,
  estimatedRemains: number,
  source: IntelSourceKind,
): NecromanticInterest {
  ensureFactionEcologyState(state);
  const existing = state.necromanticInterests!.find(
    (n) => n.factionId === factionId && n.targetId === targetId,
  );
  if (existing) {
    existing.estimatedRemains = Math.max(existing.estimatedRemains, estimatedRemains);
    existing.priority = clamp01(estimatedRemains / 8);
    return existing;
  }
  const ni: NecromanticInterest = {
    id: `ni-${state.nextId++}`,
    factionId,
    targetKind,
    targetId,
    pos: { ...pos },
    estimatedRemains,
    discoveredTick: state.tick,
    confidence: source === 'direct_observation' ? 0.95 : source === 'scout' ? 0.8 : 0.45,
    source,
    priority: clamp01(estimatedRemains / 8 + (targetKind === 'battlefield' ? 0.25 : 0.1)),
  };
  state.necromanticInterests!.push(ni);
  return ni;
}

/**
 * Event-driven corpse decay: only checks corpses whose `nextDecayCheckTick <= state.tick`!
 * Season/weather adjust decomposition rate without simulating every corpse every tick.
 */
export function stepCorpseEcology(state: WorldState): number {
  ensureFactionEcologyState(state);
  const tempRate =
    state.season === 'summer'
      ? 1.45
      : state.season === 'winter'
        ? 0.42
        : state.weather === 'rain'
          ? 1.25
          : 1.0;

  let changed = 0;
  for (const corpse of state.corpses!) {
    if (state.tick < corpse.nextDecayCheckTick) continue;
    corpse.nextDecayCheckTick = state.tick + 120;

    if (corpse.bodyState === 'FRESH_CORPSE') {
      const age = state.tick - corpse.deathTick;
      if (age * tempRate >= 160) {
        corpse.bodyState = 'DECOMPOSING';
        corpse.fleshAmount = clamp01(corpse.fleshAmount - 0.25);
        corpse.integrity = clamp01(corpse.integrity - 0.15);
        corpse.lastStateChangeTick = state.tick;
        corpse.history.push({ tick: state.tick, event: 'Разложение началось' });
        changed++;
      }
    } else if (corpse.bodyState === 'DECOMPOSING' || corpse.bodyState === 'PARTIALLY_CONSUMED') {
      corpse.fleshAmount = clamp01(corpse.fleshAmount - 0.2 * tempRate);
      corpse.integrity = clamp01(corpse.integrity - 0.1 * tempRate);
      if (corpse.fleshAmount <= 0.08) {
        corpse.bodyState = 'SKELETAL_REMAINS';
        corpse.lastStateChangeTick = state.tick;
        corpse.history.push({ tick: state.tick, event: 'Тело истлело до скелетных останков' });
        changed++;
      }
    } else if (corpse.bodyState === 'BURIED') {
      // Buried bodies decompose slowly and retain bones longer
      corpse.fleshAmount = clamp01(corpse.fleshAmount - 0.08 * tempRate);
      corpse.nextDecayCheckTick = state.tick + 240;
    }
  }
  // Bounded autonomous undead corpse awareness & raising (real cost, proximity & unguarded checks; never free spawns!)
  if (state.tick > 0 && state.tick % 48 === 0) {
    const undeadActors = state.subjects.filter(
      (s) => s.alive && (s.species ?? s.biology?.species) === 'undead' && s.energy >= 0.24,
    );
    const raisedPerFaction = new Set<string>();
    for (const corpse of state.corpses!) {
      if (corpse.bodyState === 'DESTROYED_REMAINS' || corpse.bodyState === 'REANIMATED' || corpse.bodyState === 'BURIED') continue;
      if ((corpse.guardedByIds?.length ?? 0) > 0) continue;
      const actor = undeadActors.find(
        (u) => !raisedPerFaction.has(u.factionId ?? 'undead') && dist2(u.pos, corpse.pos) <= 280,
      );
      if (!actor) continue;
      const res = attemptReanimation(state, corpse.id, actor);
      if (res.ok) {
        raisedPerFaction.add(actor.factionId ?? 'undead');
        changed++;
      }
    }
  }
  return changed;
}

export function performCorpseAction(
  state: WorldState,
  corpseId: string,
  action: CorpseActionKind,
  actor: Subject,
  targetPos?: Vec2,
): { ok: boolean; note: string; cemeteryId?: string } {
  ensureFactionEcologyState(state);
  const corpse = state.corpses!.find((c) => c.id === corpseId);
  if (!corpse) return { ok: false, note: 'Тело не найдено' };
  const original = state.subjects.find((s) => s.id === corpse.characterId);
  const logPostDeath = (msg: string) => {
    corpse.history.push({ tick: state.tick, event: msg, actorId: actor.id });
    if (original?.deathInfo) {
      original.deathInfo.postDeathLog.push({ tick: state.tick, action: msg, actorId: actor.id });
    }
    corpse.lastStateChangeTick = state.tick;
  };

  if (action === 'bury' || action === 'individual_grave' || action === 'mass_grave' || action === 'establish_cemetery') {
    if (corpse.bodyState === 'DESTROYED_REMAINS' || corpse.bodyState === 'REANIMATED') {
      return { ok: false, note: 'Останки непригодны для захоронения' };
    }
    let cem = state.cemeteries!.find((c) => dist2(c.pos, corpse.pos) <= 130);
    if (!cem && (action === 'establish_cemetery' || action === 'mass_grave' || state.cemeteries!.length < 16)) {
      cem = {
        id: `cem-${state.nextId++}`,
        name: `Кладбище (${Math.round(corpse.pos.x)}, ${Math.round(corpse.pos.z)})`,
        pos: { ...corpse.pos },
        ownerFactionId: actor.factionId,
        hubId: actor.homeHubId,
        graves: [],
        massBurials: [],
        condition: 1,
        guarded: false,
        foundedTick: state.tick,
        knownByFactionIds: actor.factionId ? [actor.factionId] : [],
        history: [{ tick: state.tick, note: `Основано ${actor.name}` }],
      };
      state.cemeteries!.push(cem);
      if (actor.factionId) {
        const fk = getOrCreateActorKnowledge(state, actor.factionId);
        transmitIntel(state, fk, cem.id, 'cemetery', cem.name, cem.pos, 'direct_observation', state.tick, {
          factionIdHint: actor.factionId,
          statusHint: 'stable',
        });
      }
    }
    const graveId = `grv-${state.nextId++}`;
    corpse.bodyState = 'BURIED';
    corpse.buriedAtGraveId = graveId;
    if (cem) {
      corpse.cemeteryId = cem.id;
      if (action === 'mass_grave') {
        let mb = cem.massBurials[0];
        if (!mb) {
          mb = { id: `mb-${state.nextId++}`, corpseIds: [], pos: { ...corpse.pos }, createdTick: state.tick, createdById: actor.id, exhumedCount: 0 };
          cem.massBurials.push(mb);
        }
        mb.corpseIds.push(corpse.id);
      } else {
        cem.graves.push({ id: graveId, corpseId: corpse.id, characterName: corpse.characterName, pos: { ...corpse.pos }, createdTick: state.tick, createdById: actor.id });
      }
    }
    state.graveyardBurialsCount = (state.graveyardBurialsCount ?? 0) + 1;
    logPostDeath(action === 'mass_grave' ? `Похоронен в братской могиле (${actor.name})` : `Похоронен (${actor.name})`);
    return { ok: true, note: 'Захоронение выполнено', cemeteryId: cem?.id };
  }

  if (action === 'cremate' || action === 'burn_battlefield') {
    if (corpse.bodyState === 'DESTROYED_REMAINS' || corpse.bodyState === 'REANIMATED') {
      return { ok: false, note: 'Нечего сжигать' };
    }
    corpse.bodyState = 'BURNT';
    corpse.fleshAmount = 0;
    corpse.boneQuality = clamp01(corpse.boneQuality * 0.25);
    corpse.integrity = clamp01(corpse.integrity * 0.2);
    if (action === 'burn_battlefield' && corpse.battlefieldId) {
      const bf = state.battlefields!.find((b) => b.id === corpse.battlefieldId);
      if (bf) {
        bf.burned = true;
        bf.necromanticThreat = clamp01(bf.necromanticThreat * 0.2);
      }
    }
    state.cremationsCount = (state.cremationsCount ?? 0) + 1;
    logPostDeath(`Кремирован (${actor.name})`);
    return { ok: true, note: 'Тело кремировано' };
  }

  if (action === 'exhume') {
    if (corpse.bodyState !== 'BURIED') return { ok: false, note: 'Тело не захоронено' };
    corpse.bodyState = corpse.fleshAmount > 0.2 ? 'DECOMPOSING' : 'SKELETAL_REMAINS';
    if (corpse.cemeteryId) {
      const cem = state.cemeteries!.find((c) => c.id === corpse.cemeteryId);
      const grv = cem?.graves.find((g) => g.id === corpse.buriedAtGraveId);
      if (grv) grv.exhumed = true;
    }
    logPostDeath(`Эксгумирован (${actor.name})`);
    return { ok: true, note: 'Останки извлечены из могилы' };
  }

  if (action === 'destroy_remains') {
    corpse.bodyState = 'DESTROYED_REMAINS';
    corpse.boneQuality = 0;
    corpse.fleshAmount = 0;
    corpse.integrity = 0;
    logPostDeath(`Останки уничтожены (${actor.name})`);
    return { ok: true, note: 'Останки полностью уничтожены' };
  }

  if (action === 'butcher' || action === 'eat') {
    if (corpse.fleshAmount <= 0.12 || corpse.bodyState === 'BURNT' || corpse.bodyState === 'DESTROYED_REMAINS' || corpse.bodyState === 'SKELETAL_REMAINS') {
      return { ok: false, note: 'Нет съедобной плоти' };
    }
    const taken = Math.min(corpse.fleshAmount, action === 'butcher' ? 0.5 : 0.45);
    corpse.fleshAmount = clamp01(corpse.fleshAmount - taken);
    corpse.bodyState = action === 'butcher' ? 'DISMEMBERED' : corpse.fleshAmount <= 0.1 ? 'SKELETAL_REMAINS' : 'PARTIALLY_CONSUMED';
    if (action === 'eat') {
      actor.energy = clamp01(actor.energy + 0.34);
      actor.starvationTicks = 0;
      state.cannibalismEventsCount = (state.cannibalismEventsCount ?? 0) + 1;
      logPostDeath(`Употреблён в пищу (${actor.name})`);
      return { ok: true, note: 'Пища получена из павшего тела' };
    }
    const hub = state.hubs.find((h) => h.id === actor.homeHubId);
    if (hub) hub.trophyMeat = (hub.trophyMeat ?? 0) + 3;
    actor.pack.grain += 2;
    logPostDeath(`Разделан (${actor.name})`);
    return { ok: true, note: 'Тело разделано на добычу' };
  }

  if (action === 'transport' || action === 'collect') {
    if (targetPos) corpse.pos = { ...targetPos };
    logPostDeath(`Перемещён (${actor.name})`);
    return { ok: true, note: 'Останки собраны/перевезены' };
  }

  if (action === 'loot') {
    if (corpse.looted) return { ok: false, note: 'Уже разграблено' };
    corpse.looted = true;
    const g = Math.min(3, Math.floor(corpse.inventorySnapshot?.grain ?? 1));
    actor.pack.grain += g;
    logPostDeath(`Обыскан (${actor.name}, +${g} зерна)`);
    return { ok: true, note: `Собран трофей (+${g})` };
  }

  if (action === 'guard') {
    if (!corpse.guardedByIds) corpse.guardedByIds = [];
    if (!corpse.guardedByIds.includes(actor.id)) corpse.guardedByIds.push(actor.id);
    if (corpse.battlefieldId) {
      const bf = state.battlefields!.find((b) => b.id === corpse.battlefieldId);
      if (bf) bf.guardedByFactionId = actor.factionId;
    }
    logPostDeath(`Взят под охрану (${actor.name})`);
    return { ok: true, note: 'Останки под охраной' };
  }

  logPostDeath(`Оставлен (${actor.name})`);
  return { ok: true, note: 'Тело оставлено на месте' };
}

/**
 * Reanimate suitable remains into a distinct undead form (`skeleton`, `zombie`, `wraith`).
 * Enforces physical prerequisites, cost, failure chance, and NEVER deletes the original DEAD character!
 */
export function attemptReanimation(
  state: WorldState,
  corpseId: string,
  initiator: Subject,
  desiredForm?: UndeadForm,
): { ok: boolean; reason: string; newSubject?: Subject; form?: UndeadForm } {
  ensureFactionEcologyState(state);
  const corpse = state.corpses!.find((c) => c.id === corpseId);
  if (!corpse) return { ok: false, reason: 'Останки не найдены' };
  if (corpse.bodyState === 'DESTROYED_REMAINS' || corpse.bodyState === 'REANIMATED' || corpse.bodyState === 'BURIED') {
    return { ok: false, reason: `Нельзя оживить в состоянии ${corpse.bodyState}` };
  }
  if ((corpse.guardedByIds?.length ?? 0) > 0) {
    return { ok: false, reason: 'Тело охраняется противником' };
  }

  const nearBarrow = state.hubs.find(
    (h) => h.siteType === 'barrow' && h.factionId === initiator.factionId && dist2(h.pos, corpse.pos) <= 220,
  );
  // Real cost: timber (preferred), else stone, else higher personal ritual energy drain (NEVER free revival!)
  const hub = nearBarrow ?? state.hubs.find((h) => h.id === initiator.homeHubId);
  const timberCost = nearBarrow ? 2 : 3;
  const hasTimber = Boolean(hub && hub.stores.timber >= timberCost);
  const hasStone = Boolean(hub && hub.stores.stone >= 2);
  if (!hasTimber && !hasStone && initiator.energy < 0.28) {
    return { ok: false, reason: 'Недостаточно ресурсов/энергии для обряда (нет бесплатного возрождения)' };
  }

  // Choose form from physical body state if not specified
  let form: UndeadForm = desiredForm ?? (
    corpse.bodyState === 'FRESH_CORPSE' || corpse.bodyState === 'DECOMPOSING'
      ? 'zombie'
      : corpse.bodyState === 'BURNT'
        ? 'wraith'
        : 'skeleton'
  );
  if (form === 'zombie' && corpse.fleshAmount < 0.2) form = 'skeleton';
  if (form === 'skeleton' && corpse.boneQuality < 0.35) form = 'wraith';

  // Spend real resources (timber -> stone -> heavier energy cost)
  if (hasTimber && hub) {
    hub.stores.timber = Math.max(0, hub.stores.timber - timberCost);
    initiator.energy = clamp01(initiator.energy - 0.12);
  } else if (hasStone && hub) {
    hub.stores.stone = Math.max(0, hub.stores.stone - 2);
    initiator.energy = clamp01(initiator.energy - 0.16);
  } else {
    initiator.energy = clamp01(initiator.energy - 0.26);
  }

  // Success chance depends on body state, barrow proximity & initiator state
  const chance = clamp01(
    0.45 +
      (nearBarrow ? 0.25 : 0) +
      (form === 'skeleton' ? corpse.boneQuality * 0.2 : form === 'zombie' ? corpse.fleshAmount * 0.2 : 0.12) -
      (corpse.bodyState === 'BURNT' ? 0.2 : 0),
  );
  const roll = detRand(hashString(`${corpse.id}:${initiator.id}:${state.tick}`));
  if (roll > chance) {
    corpse.history.push({ tick: state.tick, event: `Неудачный обряд (${form}) от ${initiator.name}`, actorId: initiator.id });
    return { ok: false, reason: `Обряд не удался (шанс ${Math.round(chance * 100)}%)` };
  }

  const newId = `und-${state.nextId++}`;
  const formLabel = form === 'skeleton' ? 'Скелет' : form === 'zombie' ? 'Зомби' : 'Призрак';
  const pool = SPECIES_NAMES_POOL.undead;
  const revived: Subject = {
    id: newId,
    name: `${formLabel} ${corpse.characterName.split(' ')[0] || pool[state.nextId % pool.length]}`,
    silhouette: form === 'wraith' ? 'advisor' : form === 'skeleton' ? 'guard' : 'traveler',
    homeHubId: hub?.id ?? initiator.homeHubId,
    pos: { ...corpse.pos },
    vel: { x: 0, z: 0 },
    heading: 0,
    speed: form === 'wraith' ? 4.4 : form === 'zombie' ? 2.5 : 3.3,
    energy: 0.9,
    hydration: 1,
    fatigue: 0,
    warmth: 0.5,
    integrity: form === 'zombie' ? 0.95 : form === 'skeleton' ? 0.78 : 0.65,
    alive: true,
    experience: { duty: 0.3 },
    pack: { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 },
    carriedMessageIds: [],
    rzx: createInitialRzxState(hashString(newId), 'terse'),
    memories: [{
      id: `mem-${state.nextId++}`,
      tick: state.tick,
      channel: 'episodic',
      summary: `Поднят как ${formLabel} из останков ${corpse.characterName} (${corpse.characterId})`,
      sourceId: initiator.id,
      confidence: 0.9,
      emotionalCharge: -0.2,
      salience: 0.9,
      hopCount: 0,
      mutated: false,
    }],
    relations: {},
    recentActions: [`Поднят (${formLabel})`],
    gaitPhase: 0,
    dwellTimer: 0,
    lastConverseTick: 0,
    talkPulse: 0.3,
    observedTendency: `${formLabel} (нежить)`,
    cognitionLod: 'background',
    factionId: initiator.factionId,
    loyalty: 0.85,
    aggression: form === 'zombie' ? 0.55 : form === 'wraith' ? 0.48 : 0.42,
    species: 'undead',
    undeadForm: form,
    reanimatedFromId: corpse.characterId,
  };

  state.subjects.push(revived);
  corpse.bodyState = 'REANIMATED';
  corpse.reanimatedEntityId = newId;
  corpse.reanimatedForm = form;
  corpse.history.push({ tick: state.tick, event: `Оживлён как ${formLabel} (${newId})`, actorId: initiator.id });
  const original = state.subjects.find((s) => s.id === corpse.characterId);
  if (original?.deathInfo) {
    original.deathInfo.postDeathLog.push({ tick: state.tick, action: `Оживлён как ${formLabel} (runtime ID: ${newId})`, actorId: initiator.id });
  }
  state.reanimationsCount = (state.reanimationsCount ?? 0) + 1;
  return { ok: true, reason: `Создана форма ${formLabel}`, newSubject: revived, form };
}

// === Four Faction Territorial Ecologies & Cannibalism / Prey Feeding ===

export function resolveSettlementCaptureOrDestroy(
  state: WorldState,
  hub: SettlementHub,
  attackerFactionId: string,
  attackerSpecies: SpeciesId,
  actorId?: string,
): { outcome: 'captured_integrated' | 'occupied_degrading' | 'destroyed_ruins' | 'custodial' | 'blocked_barrow'; note: string } {
  ensureFactionEcologyState(state);

  // Barrows cannot be captured normally — only damaged, looted, or destroyed!
  if (hub.siteType === 'barrow' || hub.canCaptureNormally === false) {
    hub.degradationLevel = clamp01((hub.degradationLevel ?? 0) + 0.34);
    hub.shelterLevel = clamp01(hub.shelterLevel - 0.25);
    hub.stores.timber = Math.max(0, hub.stores.timber - 6);
    if (hub.degradationLevel >= 0.95) {
      hub.lifecycleStatus = 'destroyed';
      hub.siteType = 'ruins';
      state.destroyedSettlementsCount = (state.destroyedSettlementsCount ?? 0) + 1;
      return { outcome: 'destroyed_ruins', note: `Курган «${hub.name}» разрушен (захват невозможен)` };
    }
    hub.lifecycleStatus = 'degrading';
    return { outcome: 'blocked_barrow', note: `Курган «${hub.name}» повреждён и разграблен (обычный захват невозможен)` };
  }

  hub.originalFactionId = hub.originalFactionId ?? hub.factionId;
  hub.capturedTick = state.tick;

  if (attackerSpecies === 'undead') {
    hub.factionId = attackerFactionId;
    hub.lifecycleStatus = 'occupied';
    hub.custodialControl = undefined;
    hub.degradationLevel = Math.max(hub.degradationLevel ?? 0, 0.12);
    return { outcome: 'occupied_degrading', note: `Нежить заняла «${hub.name}» — началась постепенная деградация в заброшенное состояние` };
  }

  if (attackerSpecies === 'orc') {
    if (isFortificationHub(hub)) {
      hub.factionId = attackerFactionId;
      hub.lifecycleStatus = 'occupied';
      hub.custodialControl = undefined;
      hub.degradationLevel = Math.max(hub.degradationLevel ?? 0, 0.15);
      return { outcome: 'occupied_degrading', note: `Орки захватили укрепление «${hub.name}» — без обслуживания оно будет ветшать` };
    }
    // Ordinary settlements are destroyed into ruins by orcs (never annexed as cities!)
    hub.lifecycleStatus = 'ruins';
    hub.siteType = 'ruins';
    hub.degradationLevel = 1;
    hub.shelterLevel = 0.08;
    hub.stores.grain = Math.floor(hub.stores.grain * 0.2);
    hub.stores.timber = Math.floor(hub.stores.timber * 0.3);
    state.destroyedSettlementsCount = (state.destroyedSettlementsCount ?? 0) + 1;
    return { outcome: 'destroyed_ruins', note: `Орки разорили обычное поселение «${hub.name}» (в руины)` };
  }

  if (attackerSpecies === 'elf') {
    const custodial: ElvenCustodialControl = {
      mode: 'ELVEN_CUSTODIAL_CONTROL',
      curatorFactionId: attackerFactionId,
      curatorIds: actorId ? [actorId] : [],
      localLeaderRetained: true,
      localCulturePreserved: true,
      compliance: 0.78,
      communicationActive: true,
      warningCount: 0,
      lastContactTick: state.tick,
      escalationStage: 'stable',
      history: [{ tick: state.tick, stage: 'stable', note: 'Установлено дистанционное эльфийское кураторство' }],
    };
    hub.custodialControl = custodial;
    hub.lifecycleStatus = 'custodial';
    hub.factionId = attackerFactionId;
    return { outcome: 'custodial', note: `Эльфы установили ELVEN_CUSTODIAL_CONTROL над «${hub.name}», сохранив местных жителей` };
  }

  // Humans integrate or capture balanced civilization settlements
  hub.factionId = attackerFactionId;
  hub.lifecycleStatus = 'captured';
  hub.custodialControl = undefined;
  return { outcome: 'captured_integrated', note: `Люди захватили «${hub.name}» с переходом к интеграции` };
}

/** Gradual degradation of undead-occupied hubs & orc-occupied fortifications (never instant!). */
export function stepTerritorialDegradation(state: WorldState): void {
  ensureFactionEcologyState(state);
  const weatherMult = state.weather === 'snow' || state.weather === 'rain' ? 1.35 : 1.0;
  for (const hub of state.hubs) {
    if (hub.lifecycleStatus === 'ruins' || hub.lifecycleStatus === 'destroyed') continue;
    const owner = state.factions.find((f) => f.id === hub.factionId);
    const ownerSpecies = owner?.primarySpecies ?? hub.foundingSpecies ?? 'human';

    if (hub.lifecycleStatus === 'occupied' && ownerSpecies === 'undead' && hub.siteType !== 'barrow') {
      hub.degradationLevel = clamp01((hub.degradationLevel ?? 0) + 0.035 * weatherMult);
      hub.shelterLevel = clamp01(hub.shelterLevel - 0.025);
      hub.stores.grain = Math.max(0, hub.stores.grain - 1.4);
      if (hub.degradationLevel >= 0.65) {
        hub.lifecycleStatus = 'abandoned';
        hub.siteType = 'abandoned';
      } else if (hub.degradationLevel >= 0.25) {
        hub.lifecycleStatus = 'degrading';
      }
    } else if (hub.lifecycleStatus === 'degrading' && ownerSpecies === 'undead' && hub.siteType !== 'barrow') {
      hub.degradationLevel = clamp01((hub.degradationLevel ?? 0) + 0.03 * weatherMult);
      hub.shelterLevel = clamp01(hub.shelterLevel - 0.02);
      if (hub.degradationLevel >= 0.92) {
        hub.lifecycleStatus = 'ruins';
        hub.siteType = 'ruins';
      } else if (hub.degradationLevel >= 0.6) {
        hub.lifecycleStatus = 'abandoned';
        hub.siteType = 'abandoned';
      }
    } else if ((hub.lifecycleStatus === 'occupied' || hub.lifecycleStatus === 'degrading') && ownerSpecies === 'orc' && isFortificationHub(hub)) {
      hub.degradationLevel = clamp01((hub.degradationLevel ?? 0) + 0.028 * weatherMult);
      hub.shelterLevel = clamp01(hub.shelterLevel - 0.02);
      hub.lifecycleStatus = hub.degradationLevel >= 0.9 ? 'ruins' : 'degrading';
      if (hub.lifecycleStatus === 'ruins') {
        hub.siteType = 'ruins';
      }
    }

    // Orc camps shift lifecycle organically (stabilize if rich meat & strong leader, otherwise degrade/abandon)
    if (hub.siteType === 'orc-camp') {
      const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
      if (residents.length === 0 || ((hub.trophyMeat ?? 0) <= 0 && hub.stores.grain < 4)) {
        hub.campMobilityScore = clamp01((hub.campMobilityScore ?? 0) + 0.15);
      } else {
        hub.campMobilityScore = clamp01((hub.campMobilityScore ?? 0) - 0.05);
      }
    }

    // ELVEN_CUSTODIAL_CONTROL stability & gradual escalation
    if (hub.custodialControl) {
      stepElvenCustodialControl(state, hub);
    }
  }
}

export function stepElvenCustodialControl(state: WorldState, hub: SettlementHub): void {
  const cc = hub.custodialControl;
  if (!cc) return;
  const localSubjects = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
  const avgLoyalty = localSubjects.length
    ? localSubjects.reduce((acc, s) => acc + (s.loyalty ?? 0.6), 0) / localSubjects.length
    : 0.6;
  const hasCurator = cc.curatorIds.some((id) => state.subjects.some((s) => s.id === id && s.alive));
  cc.communicationActive = hasCurator || state.tick - cc.lastContactTick < 240;

  // Drift compliance based on loyalty, contact, and curator presence
  const delta = (avgLoyalty - 0.52) * 0.06 + (cc.communicationActive ? 0.01 : -0.05) + (hasCurator ? 0.02 : -0.025);
  cc.compliance = clamp01(cc.compliance + delta);

  const stages: ElvenEscalationStage[] = [
    'stable',
    'warning',
    'negotiation',
    'surveillance',
    'intervention',
    'blockade',
    'recapture',
    'destruction',
  ];
  let nextStage: ElvenEscalationStage = cc.escalationStage;
  if (cc.compliance >= 0.72) nextStage = 'stable';
  else if (cc.compliance >= 0.58) nextStage = 'warning';
  else if (cc.compliance >= 0.45) nextStage = 'negotiation';
  else if (cc.compliance >= 0.34) nextStage = 'surveillance';
  else if (cc.compliance >= 0.24) nextStage = 'intervention';
  else if (cc.compliance >= 0.14) nextStage = 'blockade';
  else if (cc.compliance >= 0.06) nextStage = 'recapture';
  else nextStage = 'destruction';

  if (nextStage !== cc.escalationStage) {
    cc.escalationStage = nextStage;
    if (nextStage === 'warning') cc.warningCount += 1;
    cc.history.push({ tick: state.tick, stage: nextStage, note: `Покорность ${Math.round(cc.compliance * 100)}%` });
    if (nextStage === 'destruction') {
      hub.lifecycleStatus = 'destroyed';
      hub.siteType = 'ruins';
      hub.degradationLevel = 1;
      hub.shelterLevel = 0.05;
      state.destroyedSettlementsCount = (state.destroyedSettlementsCount ?? 0) + 1;
    }
    void stages;
  }
}

/**
 * Human extreme cannibalism evaluation — NEVER triggered by `food == 0` alone!
 * Depends on starvation duration, survival threat, memes, norms, fear of death & RZX.
 */
export function evaluateHumanCannibalismDecision(
  state: WorldState,
  subject: Subject,
  hub: SettlementHub,
): { allow: boolean; refuse: boolean; reason: string; propensity: number } {
  const starvationTicks = subject.starvationTicks ?? 0;
  const altFood = hub.stores.grain + (hub.trophyMeat ?? 0);
  const memeAccept = hub.cultureProfile?.activeMemes.some((m) => m.memeId.includes('taboo-broken') || m.label.toLowerCase().includes('каннибал')) ? 0.28 : 0;
  const survivalThreat = clamp01(subject.rzx.limbic.threat * 0.6 + (1 - subject.energy) * 0.7);
  const moralInhibition = clamp01(
    subject.rzx.tokens['ανασταλτικη-συνενοηση'].activation * 0.45 +
      subject.rzx.tokens['προλεκτικη-κοινοτητα-υφης'].activation * 0.35 +
      (subject.loyalty ?? 0.6) * 0.2,
  );
  const durationFactor = clamp01(starvationTicks / 180);
  const propensity = clamp01(durationFactor * 0.55 + survivalThreat * 0.42 + memeAccept - (altFood > 2 ? 0.45 : 0) - moralInhibition * 0.55);

  if (starvationTicks < 60 || altFood > 4) {
    return { allow: false, refuse: true, reason: 'Недостаточно экстремальный голод', propensity };
  }
  if (propensity >= 0.52) {
    return { allow: true, refuse: false, reason: `Длительный голод (${starvationTicks}т), угроза выживанию`, propensity };
  }
  return { allow: false, refuse: true, reason: 'Отказ по RZX-нормам и культурным мемам', propensity };
}

/**
 * Orc prey/meat/cannibalism feeding drive — emerges from hunger & RZX rather than scripted triggers.
 */
export function evaluateOrcPreyFeeding(
  state: WorldState,
  subject: Subject,
  hub: SettlementHub,
): { action: 'eat_trophy' | 'eat_corpse' | 'hunt_raid' | 'internal_brawl' | 'none'; reason: string } {
  if ((hub.trophyMeat ?? 0) >= 1 && subject.energy < 0.72) {
    return { action: 'eat_trophy', reason: 'Запас добычи/мяса в лагере' };
  }
  const nearbyCorpse = (state.corpses ?? []).find(
    (c) =>
      dist2(c.pos, subject.pos) <= 95 &&
      (c.bodyState === 'FRESH_CORPSE' || c.bodyState === 'PARTIALLY_CONSUMED') &&
      c.fleshAmount > 0.2,
  );
  if (nearbyCorpse && subject.energy < 0.58) {
    return { action: 'eat_corpse', reason: 'Голод и доступные павшие тела' };
  }
  if (subject.energy < 0.42 && (subject.rzx.limbic.threat > 0.5 || (subject.aggression ?? 0) > 0.55)) {
    return { action: 'internal_brawl', reason: 'Острая нехватка добычи и RZX-агрессия' };
  }
  if (subject.energy < 0.65) {
    return { action: 'hunt_raid', reason: 'Потребность в живой добыче' };
  }
  return { action: 'none', reason: 'Сытость' };
}

export interface OrcCorpseEcologyStats {
  corpsesDiscoveredByOrcs: number;
  corpsesConsumedByOrcs: number;
  fleshEatenTotal: number;
  biomassDeniedToUndead: number;
  trophiesLooted: number;
}

/**
 * Live physical Orc corpse consumption & competition with Undead reanimation.
 * Corpses are consumed GRADUALLY — fleshAmount decreases step-by-step, transitioning
 * FRESH_CORPSE -> PARTIALLY_CONSUMED -> BONES_ONLY -> DESTROYED_REMAINS.
 * Consumed biomass is permanently unavailable to undead reanimation!
 */
export function stepOrcCorpseAndPreyEcology(state: WorldState): OrcCorpseEcologyStats {
  const holder = state as unknown as { __orcCorpseStats?: OrcCorpseEcologyStats };
  if (!holder.__orcCorpseStats) {
    holder.__orcCorpseStats = {
      corpsesDiscoveredByOrcs: 0,
      corpsesConsumedByOrcs: 0,
      fleshEatenTotal: 0,
      biomassDeniedToUndead: 0,
      trophiesLooted: 0,
    };
  }
  const stats = holder.__orcCorpseStats;
  const corpses = state.corpses ?? [];
  if (corpses.length === 0) return stats;

  for (const orc of state.subjects) {
    if (!orc.alive) continue;
    const sp = orc.species ?? orc.biology?.species ?? 'human';
    if (sp !== 'orc') continue;
    if (orc.energy >= 0.72) continue;

    const hub = state.hubs.find((h) => h.id === orc.homeHubId);
    if (!hub) continue;
    const decision = evaluateOrcPreyFeeding(state, orc, hub);
    if (decision.action === 'eat_trophy' && (hub.trophyMeat ?? 0) >= 1) {
      hub.trophyMeat = Number(((hub.trophyMeat ?? 0) - 1).toFixed(2));
      orc.energy = clamp01(orc.energy + 0.34);
      continue;
    }

    const edible = corpses.find(
      (c) =>
        dist2(c.pos, orc.pos) <= 130 &&
        (c.bodyState === 'FRESH_CORPSE' || c.bodyState === 'PARTIALLY_CONSUMED' || c.bodyState === 'DECOMPOSING') &&
        c.fleshAmount > 0.15,
    );
    if (!edible) continue;
    stats.corpsesDiscoveredByOrcs += 1;

    const d = dist2(orc.pos, edible.pos);
    if (d > 14) {
      requestNpcDirective(state, orc, {
        proposerModule: 'factionEcology:orcForageCorpse',
        actionKind: 'forage',
        intentCategory: 'economic',
        targetId: edible.id,
        targetPos: { ...edible.pos },
        priority: 0.8,
        expectedOutcome: 0.78,
        risk: 0.18,
        reasonRu: 'добыча пищи на поле боя',
        forceOnCrisisReflex: true,
      });
      continue;
    }

    // Gradual physical consumption (NEVER instant vanish on first bite!)
    const bite = Number(Math.min(edible.fleshAmount, 0.35).toFixed(2));
    edible.fleshAmount = Number((edible.fleshAmount - bite).toFixed(2));
    orc.energy = clamp01(orc.energy + bite * 0.68);
    stats.fleshEatenTotal = Number((stats.fleshEatenTotal + bite).toFixed(2));
    stats.biomassDeniedToUndead = Number((stats.biomassDeniedToUndead + bite).toFixed(2));

    if (edible.fleshAmount <= 0.15) {
      edible.fleshAmount = 0;
      edible.integrity = Number(Math.max(0.05, edible.integrity - 0.55).toFixed(2));
      edible.boneQuality = Number(Math.max(0, edible.boneQuality - 0.25).toFixed(2));
      edible.bodyState = edible.boneQuality > 0.2 ? 'SKELETAL_REMAINS' : 'DESTROYED_REMAINS';
      edible.lastStateChangeTick = state.tick;
      edible.history.push({ tick: state.tick, event: `Полностью объеден орком ${orc.name}`, actorId: orc.id });
      stats.corpsesConsumedByOrcs += 1;
      stats.trophiesLooted += 1;
    } else if (edible.fleshAmount < 0.7) {
      edible.bodyState = 'PARTIALLY_CONSUMED';
      edible.integrity = Number(Math.max(0.1, edible.integrity - 0.2).toFixed(2));
      edible.lastStateChangeTick = state.tick;
      edible.history.push({ tick: state.tick, event: `Частично объеден орком ${orc.name} (-${bite.toFixed(2)} плоти)`, actorId: orc.id });
    }
  }
  return stats;
}

// === Typed Expeditions, Faction Range Profiles & Anti-Spam Budgets ===

export function calculateDynamicExpeditionRange(
  state: WorldState,
  origin: SettlementHub,
  missionType: ExpeditionMissionType,
  members: Subject[],
): number {
  const sp = origin.foundingSpecies ?? 'human';
  const base = getCalibratedExpeditionBaseRange(state, sp) * MISSION_RANGE_MULT[missionType];
  const avgEnergy = members.length ? members.reduce((a, m) => a + m.energy, 0) / members.length : 0.7;
  const foodSupply = sp === 'undead' ? 1.15 : clamp01((origin.stores.grain + (origin.trophyMeat ?? 0) * 2) / 50) * 0.65 + 0.45;
  const orgBonus = 0.8 + (origin.orgProfile?.institutionStrength ?? 0.5) * 0.35;
  const hasCart = state.carts.some((c) => c.fromHubId === origin.id || c.toHubId === origin.id);
  const transportBonus = hasCart ? 1.18 : 1.0;
  return Math.round(base * (0.65 + avgEnergy * 0.4) * foodSupply * orgBonus * transportBonus);
}

export function computeRouteKey(fromHubId: string, targetPos: Vec2): string {
  const gx = Math.round(targetPos.x / 180);
  const gz = Math.round(targetPos.z / 180);
  return `${fromHubId}->${gx},${gz}`;
}

export function checkDuplicateOrMergeMission(
  state: WorldState,
  originHubId: string,
  missionType: ExpeditionMissionType,
  targetPos: Vec2,
): { duplicate?: Expedition; shouldMerge?: Expedition } {
  const active = state.expeditions.filter(
    (e) =>
      e.originHubId === originHubId &&
      (e.missionType ?? 'colonization') === missionType &&
      (e.status === 'traveling' || e.status === 'building'),
  );
  for (const exp of active) {
    const d = dist2(exp.targetPos, targetPos);
    if (d <= 140) {
      return { duplicate: exp };
    }
    if (d <= 280 && (missionType === 'recon' || missionType === 'corpse_recovery' || missionType === 'supply')) {
      return { shouldMerge: exp };
    }
  }
  return {};
}

export function syncExpeditionBudgets(state: WorldState): ExpeditionBudgetState {
  ensureFactionEcologyState(state);
  const budgets = state.expeditionBudgets!;
  for (const t of ALL_MISSION_TYPES) budgets.activeCounts[t] = 0;
  for (const exp of state.expeditions) {
    if (exp.status === 'traveling' || exp.status === 'building') {
      const mt = exp.missionType ?? 'colonization';
      budgets.activeCounts[mt] = (budgets.activeCounts[mt] ?? 0) + 1;
    }
  }
  return budgets;
}

export function canAcceptMissionWithinBudget(
  state: WorldState,
  missionType: ExpeditionMissionType,
): boolean {
  const budgets = syncExpeditionBudgets(state);
  const ok = (budgets.activeCounts[missionType] ?? 0) < (budgets.limits[missionType] ?? 4);
  if (!ok) {
    budgets.rejectedByBudget[missionType] = (budgets.rejectedByBudget[missionType] ?? 0) + 1;
  }
  return ok;
}

/** Natural carrying-capacity ecology check preventing uncontrolled settlement spam. */
export function evaluateSettlementEcologySupport(
  state: WorldState,
  origin: SettlementHub,
  targetPos: Vec2,
  species: SpeciesId,
  isAutonomous = true,
): { allowed: boolean; siteType: SiteType; reason: string } {
  const siteType: SiteType =
    species === 'undead'
      ? 'barrow'
      : species === 'orc'
        ? 'orc-camp'
        : species === 'elf'
          ? 'elf-settlement'
          : 'human-settlement';

  // Physical non-overlap spacing always enforced; calibrated ecological spacing for autonomous expansion
  const minSpacing = isAutonomous ? (species === 'elf' ? 120 : 82) : 28;
  const tooClose = state.hubs.find(
    (h) => h.lifecycleStatus !== 'ruins' && dist2(h.pos, targetPos) < minSpacing,
  );
  if (tooClose) {
    return { allowed: false, siteType, reason: `Слишком близко к «${tooClose.name}»` };
  }
  if (isAutonomous) {
    const sameFactionHubs = state.hubs.filter(
      (h) => h.factionId === origin.factionId && h.lifecycleStatus !== 'ruins' && h.lifecycleStatus !== 'destroyed',
    );
    const aliveFactionPop = state.subjects.filter((s) => s.alive && s.factionId === origin.factionId).length;
    const minPopPerHub = species === 'elf' ? 5 : species === 'undead' ? 4 : species === 'orc' ? 4 : 3;
    if (aliveFactionPop < sameFactionHubs.length * minPopPerHub) {
      return { allowed: false, siteType, reason: 'Недостаточно населения для поддержания нового объекта' };
    }
    if (species === 'elf' && sameFactionHubs.length >= 7) {
      return { allowed: false, siteType, reason: 'Эльфы поддерживают немногочисленные мощные центры' };
    }
  }
  return { allowed: true, siteType, reason: 'Экологически устойчивое место' };
}

// === Battlefield Challenge State Machine (Physical Envoy + Real Marching) ===

export function proposeBattleChallenge(
  state: WorldState,
  proposerHubId: string,
  targetHubId: string,
  proposedPos: Vec2,
  terms = 'Открытый бой в согласованном поле',
): BattleChallenge | null {
  ensureFactionEcologyState(state);
  const pHub = state.hubs.find((h) => h.id === proposerHubId);
  const tHub = state.hubs.find((h) => h.id === targetHubId);
  if (!pHub || !tHub || pHub.factionId === tHub.factionId) return null;

  const ch: BattleChallenge = {
    id: `bch-${state.nextId++}`,
    proposerFactionId: pHub.factionId ?? 'faction-player',
    targetFactionId: tHub.factionId ?? 'faction-rival',
    proposerHubId,
    targetHubId,
    proposedPos: { ...proposedPos },
    status: 'proposed',
    createdTick: state.tick,
    updatedTick: state.tick,
    terms,
    proposerForceIds: [],
    targetForceIds: [],
    history: [{ tick: state.tick, status: 'proposed', note: `Предложено место (${Math.round(proposedPos.x)}, ${Math.round(proposedPos.z)})` }],
  };
  state.battleChallenges!.push(ch);
  return ch;
}

export function respondToBattleChallenge(
  state: WorldState,
  challengeId: string,
  decision: 'accept' | 'reject' | 'counter',
  counterPos?: Vec2,
  note?: string,
): BattleChallenge | null {
  const ch = (state.battleChallenges ?? []).find((b) => b.id === challengeId);
  if (!ch) return null;
  ch.updatedTick = state.tick;
  if (decision === 'accept') {
    ch.status = 'accepted';
    ch.agreedPos = { ...(counterPos ?? ch.proposedPos) };
    ch.history.push({ tick: state.tick, status: 'accepted', note: note ?? 'Стороны согласовали поле сражения' });
  } else if (decision === 'reject') {
    ch.status = 'rejected';
    ch.history.push({ tick: state.tick, status: 'rejected', note: note ?? 'Вызов отклонён' });
  } else {
    ch.status = 'countered';
    if (counterPos) ch.proposedPos = { ...counterPos };
    ch.history.push({ tick: state.tick, status: 'countered', note: note ?? 'Предложено иное место битвы' });
  }
  return ch;
}

export function stepBattleChallenges(state: WorldState): void {
  ensureFactionEcologyState(state);
  for (const ch of state.battleChallenges!) {
    if (ch.status === 'resolved' || ch.status === 'rejected' || ch.status === 'ceasefire') continue;
    const elapsed = state.tick - ch.updatedTick;
    if (ch.status === 'accepted' && elapsed >= 6) {
      ch.status = 'marching';
      ch.updatedTick = state.tick;
      ch.history.push({ tick: state.tick, status: 'marching', note: 'Отряды выдвинулись к согласованному полю' });
    } else if (ch.status === 'marching' && ch.agreedPos) {
      const pReady = ch.proposerForceIds.some((id) => {
        const s = state.subjects.find((x) => x.id === id && x.alive);
        return s && dist2(s.pos, ch.agreedPos!) <= 40;
      });
      const tReady = ch.targetForceIds.some((id) => {
        const s = state.subjects.find((x) => x.id === id && x.alive);
        return s && dist2(s.pos, ch.agreedPos!) <= 40;
      });
      if (pReady && tReady) {
        ch.status = 'camped';
        ch.updatedTick = state.tick;
        ch.history.push({ tick: state.tick, status: 'camped', note: 'Обе армии разбили лагеря напротив друг друга' });
      }
    } else if (ch.status === 'camped' && elapsed >= 12) {
      const r = detRand(hashString(`${ch.id}:${state.tick}`));
      const next: BattleChallengeStatus = r < 0.2 ? 'negotiating' : r < 0.35 ? 'betrayed' : 'battle';
      ch.status = next;
      ch.updatedTick = state.tick;
      ch.history.push({ tick: state.tick, status: next, note: next === 'negotiating' ? 'Начаты переговоры перед боем' : next === 'betrayed' ? 'Договорённость нарушена' : 'Началось полевое сражение' });
    }
  }
}

// === Dynamic Card Resonance & Audit Recording ===

export function computeDynamicCardResonanceMultiplier(
  card: NpcActionCardDefinition,
  subject: Subject,
  state: WorldState,
): { mult: number; reason: string; available: boolean; unavailableReason?: string } {
  const sp = subject.species ?? 'human';

  // 1. Physical availability FIRST (no impossible cards!)
  if (card.speciesReq && card.speciesReq !== sp) {
    return { mult: 0, reason: 'чужая биология', available: false, unavailableReason: `Требуется биология ${card.speciesReq}` };
  }
  if (card.requiresCorpse) {
    const hasCorpse = (state.corpses ?? []).some(
      (c) => c.bodyState !== 'DESTROYED_REMAINS' && c.bodyState !== 'REANIMATED' && dist2(c.pos, subject.pos) <= 220,
    );
    if (!hasCorpse) {
      return { mult: 0, reason: 'нет трупов', available: false, unavailableReason: 'Поблизости нет доступных тел' };
    }
  }
  if (card.requiresBattlefield && !(state.battlefields ?? []).some((b) => dist2(b.pos, subject.pos) <= 500 || (b.knownByFactionIds.includes(subject.factionId ?? '')))) {
    return { mult: 0, reason: 'нет поля боя', available: false, unavailableReason: 'Нет известного поля сражения' };
  }
  if (card.requiresCustodial && !state.hubs.some((h) => h.custodialControl)) {
    return { mult: 0, reason: 'нет кураторства', available: false, unavailableReason: 'Нет поселений под кураторством' };
  }
  if (card.energyCost > 0 && subject.energy < 0.08) {
    return { mult: 0, reason: 'истощение', available: false, unavailableReason: 'Слишком низкая энергия для действия' };
  }

  // 2. Category-neutral situational modifier: NO unconditional boost for factionProfile/speciesReq/cultureSource!
  // Faction/species cards only gain relevance when the WORLD actually presents matching needs.
  let mult = 1.0;
  const reasons: string[] = [];

  const hub = state.hubs.find((h) => h.id === subject.homeHubId);
  const lowEnergy = subject.energy < 0.45;
  const hubLowFood = (hub?.stores.grain ?? 99) < 18;
  const hasNearbyCorpse = (state.corpses ?? []).some(
    (c) => c.bodyState !== 'DESTROYED_REMAINS' && c.bodyState !== 'REANIMATED' && dist2(c.pos, subject.pos) <= 220,
  );
  const hasKnownBattlefield = (state.battlefields ?? []).some(
    (b) => dist2(b.pos, subject.pos) <= 500 || b.knownByFactionIds.includes(subject.factionId ?? ''),
  );
  const hasActiveSkirmish = (state.skirmishes ?? []).some((sk) => sk.endsTick > state.tick);

  if ((card.corpseAction || card.undeadFormTarget || card.missionType === 'corpse_recovery') && (hasNearbyCorpse || hasKnownBattlefield)) {
    mult *= 1.38;
    reasons.push('обнаружены останки / поле боя');
  }
  if ((card.worldEffect === 'hunting-prey' || card.corpseAction === 'eat') && (lowEnergy || hubLowFood)) {
    mult *= 1.45;
    reasons.push('потребность в пище / энергии');
  }
  if (card.worldEffect === 'custodial-action' && state.hubs.some((h) => h.custodialControl)) {
    mult *= 1.22;
    reasons.push('активное кураторство');
  }
  if (sp === 'human' && card.worldEffect === 'cannibalism-action' && hub) {
    const check = evaluateHumanCannibalismDecision(state, subject, hub);
    if (!check.allow) return { mult: 0, reason: check.reason, available: false, unavailableReason: check.reason };
    mult *= 1.35;
    reasons.push('экстремальный голод');
  }
  if ((card.worldEffect === 'battlefield-challenge' || card.missionType === 'patrol') && hasActiveSkirmish) {
    mult *= 1.32;
    reasons.push('активная угроза');
  }
  // Situational expedition resonance driven purely by real overcrowding, low territorial intel, or external ties
  if (card.worldEffect === 'expedition-mission' && hub && !subject.expeditionId) {
    const hubPop = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id).length;
    const isLeader = hub.leaderId === subject.id || (subject.influence ?? 0) >= 0.45;
    if (card.missionType === 'colonization' && hubPop >= 7 && (sp === 'undead' || (hub.stores.timber >= 10 && hub.stores.grain >= 12))) {
      mult *= isLeader ? 1.55 : 1.38;
      reasons.push('давление населения / готовность к освоению земель');
    } else if (card.missionType === 'recon' && (isLeader || subject.silhouette === 'traveler' || subject.silhouette === 'courier')) {
      const paSett = (state.politicsAndArmies as { settlements?: Record<string, { knownHubIds?: string[] }> } | undefined)?.settlements;
      const paKnown = paSett?.[hub.id]?.knownHubIds?.length ?? 1;
      if (paKnown < Math.min(state.hubs.length, 5)) {
        mult *= 1.44;
        reasons.push('неразведанные окрестности');
      }
    } else if ((card.missionType === 'diplomacy' || card.missionType === 'supply') && hub.stores.grain >= 16) {
      mult *= 1.26;
      reasons.push('внешние связи поселения');
    }
  }

  return {
    mult,
    reason: reasons.length ? reasons.join(', ') : 'нейтральный контекст (без перекоса категории)',
    available: true,
  };
}

export function recordCardSelectionAudit(
  state: WorldState,
  record: CardSelectionAuditRecord,
): void {
  ensureFactionEcologyState(state);
  const stats = state.cardStats!;
  stats.totalSelections += 1;
  if (record.isFactionSpecific) {
    stats.factionSpecificSelections += 1;
    stats.bySpecies[record.species].faction += 1;
    stats.factionScoreSum = (stats.factionScoreSum ?? 0) + record.finalWeight;
  } else {
    stats.universalSelections += 1;
    stats.bySpecies[record.species].universal += 1;
    stats.universalScoreSum = (stats.universalScoreSum ?? 0) + record.finalWeight;
  }
  if (record.isRepeat) {
    stats.repeatSelections = (stats.repeatSelections ?? 0) + 1;
  }
  stats.byCategory[record.category] = (stats.byCategory[record.category] ?? 0) + 1;
  if (record.role) {
    stats.byRole = stats.byRole ?? {};
    const entry = (stats.byRole[record.role] ??= { faction: 0, universal: 0 });
    if (record.isFactionSpecific) entry.faction += 1;
    else entry.universal += 1;
  }
  if (record.situationType) {
    stats.bySituation = stats.bySituation ?? {};
    const entry = (stats.bySituation[record.situationType] ??= { faction: 0, universal: 0 });
    if (record.isFactionSpecific) entry.faction += 1;
    else entry.universal += 1;
  }
  state.cardAuditLog!.unshift(record);
  if (state.cardAuditLog!.length > 60) state.cardAuditLog!.length = 60;
}

// === Inspector Snapshot Builders ===

export function buildFactionEcologySnapshot(state: WorldState): FactionEcologySnapshot {
  ensureFactionEcologyState(state);
  const speciesList: SpeciesId[] = ['human', 'undead', 'orc', 'elf'];
  const corpsesByState: Record<CorpseBodyState, number> = {
    FRESH_CORPSE: 0,
    DECOMPOSING: 0,
    PARTIALLY_CONSUMED: 0,
    BURNT: 0,
    BURIED: 0,
    DISMEMBERED: 0,
    SKELETAL_REMAINS: 0,
    DESTROYED_REMAINS: 0,
    REANIMATED: 0,
  };
  let revivable = 0;
  for (const c of state.corpses!) {
    corpsesByState[c.bodyState] = (corpsesByState[c.bodyState] ?? 0) + 1;
    if (
      c.bodyState === 'FRESH_CORPSE' ||
      c.bodyState === 'DECOMPOSING' ||
      c.bodyState === 'SKELETAL_REMAINS' ||
      c.bodyState === 'PARTIALLY_CONSUMED' ||
      c.bodyState === 'DISMEMBERED'
    ) {
      revivable++;
    }
  }

  const factions: FactionEcologyRow[] = speciesList.map((sp) => {
    const alive = state.subjects.filter((s) => s.alive && (s.species ?? 'human') === sp);
    const dead = state.subjects.filter((s) => !s.alive && (s.species ?? 'human') === sp);
    const undeadForms: Record<UndeadForm, number> = { skeleton: 0, zombie: 0, wraith: 0 };
    if (sp === 'undead') {
      for (const s of alive) {
        const f = s.undeadForm ?? 'skeleton';
        undeadForms[f] += 1;
      }
    }
    const hubs = state.hubs.filter((h) => {
      const f = state.factions.find((fc) => fc.id === h.factionId);
      return (f?.primarySpecies ?? h.foundingSpecies ?? 'human') === sp;
    });
    const totalFood = hubs.reduce((acc, h) => acc + h.stores.grain + (h.trophyMeat ?? 0) * 2, 0);
    return {
      species: sp,
      aliveCount: alive.length,
      deadCount: dead.length,
      undeadForms,
      humanSettlements: hubs.filter((h) => h.siteType === 'human-settlement' || h.siteType === 'castle').length,
      orcCamps: hubs.filter((h) => h.siteType === 'orc-camp').length,
      elfSettlements: hubs.filter((h) => h.siteType === 'elf-settlement').length,
      barrows: hubs.filter((h) => h.siteType === 'barrow').length,
      capturedCount: hubs.filter((h) => h.lifecycleStatus === 'captured' || h.lifecycleStatus === 'occupied').length,
      abandonedCount: hubs.filter((h) => h.lifecycleStatus === 'abandoned' || h.lifecycleStatus === 'degrading').length,
      ruinedCount: hubs.filter((h) => h.lifecycleStatus === 'ruins' || h.lifecycleStatus === 'destroyed').length,
      custodialCount: hubs.filter((h) => Boolean(h.custodialControl)).length,
      custodialEscalations: hubs.filter((h) => h.custodialControl && h.custodialControl.escalationStage !== 'stable').length,
      totalFood: Number(totalFood.toFixed(1)),
      foodPerCapita: Number((totalFood / Math.max(1, alive.length)).toFixed(2)),
      internalConflicts: hubs.reduce((acc, h) => acc + ((h.orgProfile?.internalConflict ?? 0) > 0.45 ? 1 : 0), 0),
      knownCorpseClusters: (state.necromanticInterests ?? []).filter((n) => {
        const f = state.factions.find((fc) => fc.id === n.factionId);
        return (f?.primarySpecies ?? 'human') === sp;
      }).length,
    };
  });

  void SPECIES_BIOLOGY;
  return {
    tick: state.tick,
    factions,
    corpsesTotal: state.corpses!.length,
    corpsesByState,
    cemeteriesCount: state.cemeteries!.length,
    battlefieldsCount: state.battlefields!.length,
    revivableRemainsCount: revivable,
    activeChallengesCount: (state.battleChallenges ?? []).filter((b) => b.status !== 'resolved' && b.status !== 'rejected').length,
    suppressedDuplicates: state.suppressedDuplicateMissions ?? 0,
    mergedTasks: state.mergedTasksCount ?? 0,
    reusedRoutes: state.reusedRoutesCount ?? 0,
    cannibalismEvents: state.cannibalismEventsCount ?? 0,
    graveyardBurials: state.graveyardBurialsCount ?? 0,
    cremations: state.cremationsCount ?? 0,
    reanimations: state.reanimationsCount ?? 0,
  };
}
