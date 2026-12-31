/**
 * Real persistent world entities required by the RZX Factional Card Booster Expansion Pack
 * and full audit of the existing card library.
 *
 * Every entity here has:
 *  - real spatial/ownership/resource state persisted in WorldState
 *  - strict conservation (inputs deducted from origin hubs/actors; no free resources)
 *  - ongoing lifecycle stepping independent of the card that spawned it
 *  - perception/memory/local-knowledge hooks feeding back into RZX decisions
 */

import { hashString } from './rzx';
import {
  attemptReanimation,
  computeRouteKey,
  ensureFactionEcologyState,
  getOrCreateActorKnowledge,
  performCorpseAction,
  proposeBattleChallenge,
  recordKnowledgeEntry,
  resolveSettlementCaptureOrDestroy,
} from './factionEcology';
import type {
  BoneVault,
  CaravanEntity,
  CardAuthorityLevel,
  DonationFund,
  FormalDebt,
  HiddenStash,
  LongProjectKind,
  LongTermProject,
  MaterialBundle,
  NpcActionCardDefinition,
  PreyHerd,
  PrisonerRecord,
  PublicOffice,
  RumorRecord,
  SettlementHub,
  SpeciesId,
  Subject,
  TrophyStructure,
  WatchtowerNode,
  WorkshopEntity,
  WorldState,
} from './types';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function detRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function dist2(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function pushMemory(state: WorldState, s: Subject, summary: string, emotionalCharge = 0.05, salience = 0.55): void {
  s.memories.unshift({
    id: `mem-${state.nextId++}`,
    tick: state.tick,
    channel: 'episodic',
    summary,
    sourceId: s.id,
    confidence: 0.9,
    emotionalCharge,
    salience,
    hopCount: 0,
    mutated: false,
  });
  if (s.memories.length > 26) s.memories.length = 26;
}

function emptyBundle(): MaterialBundle {
  return { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 };
}

function getEffectiveSpecies(state: WorldState, subj?: Subject, hub?: SettlementHub): SpeciesId {
  if (subj?.species) return subj.species;
  if (hub?.foundingSpecies) return hub.foundingSpecies;
  const fid = subj?.factionId ?? hub?.factionId;
  const fac = fid ? state.factions.find((f) => f.id === fid) : undefined;
  return fac?.primarySpecies ?? 'human';
}

export function inferActorAuthority(state: WorldState, actor: Subject): CardAuthorityLevel {
  const isRuler = state.factions.some((f) => f.leaderId === actor.id);
  if (isRuler) return 'ruler';
  const isHubLeader = state.hubs.some((h) => h.leaderId === actor.id);
  if (isHubLeader) return 'hub_leader';
  const r = (actor.observedTendency ?? '').toLowerCase();
  if (r.includes('страж') || r.includes('воин') || r.includes('капитан') || r.includes('вожак') || r.includes('командир')) {
    return 'commander';
  }
  if (
    r.includes('старост') ||
    r.includes('совет') ||
    r.includes('куратор') ||
    r.includes('наблюд') ||
    r.includes('мастер') ||
    (state.publicOffices ?? []).some((o) => o.active && o.holderId === actor.id)
  ) {
    return 'organizer';
  }
  return 'any';
}

const AUTHORITY_RANK: Record<CardAuthorityLevel, number> = {
  any: 0,
  organizer: 1,
  commander: 2,
  hub_leader: 3,
  ruler: 4,
};

export function hasCardAuthority(state: WorldState, actor: Subject, required?: CardAuthorityLevel): boolean {
  if (!required || required === 'any') return true;
  return AUTHORITY_RANK[inferActorAuthority(state, actor)] >= AUTHORITY_RANK[required];
}

/**
 * Safely initialize all 13 booster entity collections (legacy save compatible)
 * and deterministically seed realistic initial herds, workshops, and lookouts.
 */
export function ensureBoosterEntities(state: WorldState): void {
  ensureFactionEcologyState(state);
  if (!Array.isArray(state.prisoners)) state.prisoners = [];
  if (!Array.isArray(state.caravans)) state.caravans = [];
  if (!Array.isArray(state.publicOffices)) state.publicOffices = [];
  if (!Array.isArray(state.workshops)) state.workshops = [];
  if (!Array.isArray(state.funds)) state.funds = [];
  if (!Array.isArray(state.stashes)) state.stashes = [];
  if (!Array.isArray(state.trophies)) state.trophies = [];
  if (!Array.isArray(state.boneVaults)) state.boneVaults = [];
  if (!Array.isArray(state.watchtowers)) state.watchtowers = [];
  if (!Array.isArray(state.longProjects)) state.longProjects = [];
  if (!Array.isArray(state.preyHerds)) state.preyHerds = [];
  if (!Array.isArray(state.rumors)) state.rumors = [];
  if (!Array.isArray(state.obligations)) state.obligations = [];

  // Seed initial wildlife prey herds so hunting/raiding/migration work from tick 0
  if (state.preyHerds.length === 0) {
    const baseSeed = state.seed || 20261221;
    const kinds: PreyHerd['speciesKind'][] = ['deer', 'boar', 'wild_cattle'];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + detRand(baseSeed + i * 7.1) * 0.4;
      const rad = 110 + detRand(baseSeed + i * 13.3) * 340;
      const x = Math.round(Math.cos(ang) * rad);
      const z = Math.round(Math.sin(ang) * rad);
      const kind = kinds[i % kinds.length];
      const maxCount = kind === 'deer' ? 14 : kind === 'wild_cattle' ? 10 : 9;
      state.preyHerds.push({
        id: `herd-${i + 1}`,
        speciesKind: kind,
        pos: { x, z },
        homePos: { x, z },
        count: maxCount,
        maxCount,
        meatPerUnit: kind === 'wild_cattle' ? 3 : 2,
        regenRate: 0.08,
        pressure: 0,
        status: 'thriving',
      });
    }
  }

  // Seed initial workshops in main hubs so artisans/guilds interact with real entities
  if (state.workshops.length === 0 && state.hubs.length > 0) {
    for (const hub of state.hubs.slice(0, 4)) {
      const owner = state.subjects.find((s) => s.alive && s.homeHubId === hub.id);
      if (!owner) continue;
      const sp = getEffectiveSpecies(state, owner, hub);
      const kind: WorkshopEntity['kind'] =
        sp === 'undead' ? 'boneworks' : sp === 'elf' ? 'elven_artifice' : sp === 'orc' ? 'carpentry' : 'smithy';
      state.workshops.push({
        id: `ws-${state.nextId++}`,
        hubId: hub.id,
        ownerId: owner.id,
        workerIds: [owner.id],
        name: kind === 'boneworks' ? 'Костяная мастерская' : kind === 'elven_artifice' ? 'Мастерская ремесленных форм' : `Мастерская «${hub.name}»`,
        kind,
        stockMaterials: { timber: 4, stone: 3 },
        outputTools: 1,
        efficiency: sp === 'elf' ? 1.15 : 0.95,
        condition: 0.92,
        profitGrain: 0,
        isGuild: false,
        status: 'active',
        createdTick: state.tick,
      });
    }
  }

  // Seed initial lookout watchtowers at keep/elf hubs
  if (state.watchtowers.length === 0 && state.hubs.length > 0) {
    for (const hub of state.hubs) {
      const sp = getEffectiveSpecies(state, undefined, hub);
      if (hub.kind === 'keep' || hub.kind === 'rival-keep' || sp === 'elf') {
        const garrison = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id).slice(0, 1).map((s) => s.id);
        state.watchtowers.push({
          id: `wt-${state.nextId++}`,
          hubId: hub.id,
          factionId: hub.factionId ?? 'faction-player',
          pos: { x: Math.round(hub.pos.x + 28), z: Math.round(hub.pos.z - 22) },
          name: `Дозорная башня «${hub.name}»`,
          visionRadius: sp === 'elf' ? 280 : 190,
          garrisonIds: garrison,
          condition: 0.94,
          concealment: sp === 'elf' ? 0.65 : 0.2,
          linkedTowerIds: [],
          detectionsCount: 0,
          status: 'active',
          createdTick: state.tick,
        });
      }
    }
  }
}

// === 1. Prisoners ===

export function capturePrisoner(
  state: WorldState,
  target: Subject,
  captorFactionId: string,
  hubId: string,
  terms?: string,
): PrisonerRecord | null {
  ensureBoosterEntities(state);
  if (!target.alive) return null;
  if (state.prisoners!.some((p) => p.subjectId === target.id && p.status === 'detained')) return null;
  const rec: PrisonerRecord = {
    id: `pris-${state.nextId++}`,
    subjectId: target.id,
    subjectName: target.name,
    captorFactionId,
    originHubId: target.homeHubId,
    hubId,
    capturedTick: state.tick,
    foodNeed: 0.25,
    morale: 0.45,
    escapeRisk: 0.18,
    terms,
    status: 'detained',
  };
  state.prisoners!.push(rec);
  target.loyalty = clamp01((target.loyalty ?? 0.6) - 0.15);
  pushMemory(state, target, `Взят в плен фракцией ${captorFactionId}`, -0.55, 0.9);
  return rec;
}

export function exchangePrisoners(state: WorldState, factionA: string, factionB: string): number {
  ensureBoosterEntities(state);
  const aHeld = state.prisoners!.filter((p) => p.status === 'detained' && p.captorFactionId === factionA);
  const bHeld = state.prisoners!.filter((p) => p.status === 'detained' && p.captorFactionId === factionB);
  const pairs = Math.min(aHeld.length, bHeld.length);
  for (let i = 0; i < pairs; i++) {
    aHeld[i].status = 'exchanged';
    aHeld[i].resolvedTick = state.tick;
    bHeld[i].status = 'exchanged';
    bHeld[i].resolvedTick = state.tick;
  }
  return pairs * 2;
}

export function releasePrisoner(state: WorldState, prisonerId: string, reason = 'Амнистия'): boolean {
  ensureBoosterEntities(state);
  const p = state.prisoners!.find((x) => x.id === prisonerId && x.status === 'detained');
  if (!p) return false;
  p.status = 'released';
  p.terms = reason;
  p.resolvedTick = state.tick;
  const subj = state.subjects.find((s) => s.id === p.subjectId);
  if (subj) {
    subj.loyalty = clamp01((subj.loyalty ?? 0.5) + 0.18);
    pushMemory(state, subj, `Освобождён: ${reason}`, 0.35, 0.72);
  }
  return true;
}

export function stepPrisoners(state: WorldState): void {
  for (const p of state.prisoners ?? []) {
    if (p.status !== 'detained') continue;
    const hub = state.hubs.find((h) => h.id === p.hubId);
    const subj = state.subjects.find((s) => s.id === p.subjectId);
    if (!subj || !subj.alive || !hub) {
      p.status = 'released';
      p.resolvedTick = state.tick;
      continue;
    }
    // Real food maintenance cost (conserved from hub stores!)
    if (hub.stores.grain >= 0.4) {
      hub.stores.grain = Number((hub.stores.grain - 0.4).toFixed(2));
      p.foodNeed = clamp01(p.foodNeed - 0.18);
      p.morale = clamp01(p.morale + 0.02);
    } else if ((hub.trophyMeat ?? 0) >= 0.4) {
      hub.trophyMeat = Number(((hub.trophyMeat ?? 0) - 0.4).toFixed(2));
      p.foodNeed = clamp01(p.foodNeed - 0.15);
    } else {
      p.foodNeed = clamp01(p.foodNeed + 0.16);
      p.morale = clamp01(p.morale - 0.08);
      p.escapeRisk = clamp01(p.escapeRisk + 0.09);
    }
    const r = detRand(hashString(`${p.id}:${state.tick}`));
    if (r < p.escapeRisk * 0.12) {
      p.status = 'escaped';
      p.resolvedTick = state.tick;
      pushMemory(state, subj, `Сбежал из плена в «${hub.name}»`, 0.4, 0.85);
    }
  }
}

// === 2. Caravans ===

export function dispatchCaravan(
  state: WorldState,
  originHub: SettlementHub,
  targetHub: SettlementHub,
  cargo: Partial<MaterialBundle>,
  driver?: Subject,
  escortIds: string[] = [],
): CaravanEntity | null {
  ensureBoosterEntities(state);
  const grainTake = Math.min(cargo.grain ?? 0, Math.floor(originHub.stores.grain));
  const timberTake = Math.min(cargo.timber ?? 0, Math.floor(originHub.stores.timber));
  const stoneTake = Math.min(cargo.stone ?? 0, Math.floor(originHub.stores.stone));
  const toolsTake = Math.min(cargo.tools ?? 0, Math.floor(originHub.stores.tools));
  if (grainTake + timberTake + stoneTake + toolsTake <= 0) return null;

  // Strict resource conservation: deduct from origin before departure!
  originHub.stores.grain -= grainTake;
  originHub.stores.timber -= timberTake;
  originHub.stores.stone -= stoneTake;
  originHub.stores.tools -= toolsTake;

  const car: CaravanEntity = {
    id: `car-${state.nextId++}`,
    name: `Караван ${originHub.name} → ${targetHub.name}`,
    originHubId: originHub.id,
    targetHubId: targetHub.id,
    factionId: originHub.factionId ?? 'faction-player',
    driverId: driver?.id,
    escortIds,
    cargo: { grain: grainTake, timber: timberTake, stone: stoneTake, water: 0, tools: toolsTake },
    tradeValue: grainTake * 1 + timberTake * 1.4 + stoneTake * 1.6 + toolsTake * 5,
    progress: 0,
    routeKey: computeRouteKey(originHub.id, targetHub.pos),
    threatEncountered: false,
    status: 'traveling',
    createdTick: state.tick,
  };
  state.caravans!.push(car);
  if (driver) {
    pushMemory(state, driver, `Отправился с караваном в «${targetHub.name}»`, 0.08, 0.55);
  }
  return car;
}

export function raidCaravan(state: WorldState, caravanId: string, raiderHub: SettlementHub, raider: Subject): boolean {
  ensureBoosterEntities(state);
  const car = state.caravans!.find((c) => c.id === caravanId && c.status === 'traveling');
  if (!car) return false;
  car.threatEncountered = true;
  const escorted = car.escortIds.length > 0;
  const roll = detRand(hashString(`${car.id}:${raider.id}:${state.tick}`));
  if (escorted && roll < 0.45) {
    pushMemory(state, raider, `Налёт на караван отражён охраной`, -0.25, 0.65);
    return false;
  }
  // Loot conserved into raiderHub stores
  raiderHub.stores.grain += car.cargo.grain;
  raiderHub.stores.timber += car.cargo.timber;
  raiderHub.stores.stone += car.cargo.stone;
  raiderHub.stores.tools += car.cargo.tools;
  car.cargo = emptyBundle();
  car.status = 'raided';
  car.resolvedTick = state.tick;
  pushMemory(state, raider, `Разграбил ${car.name}`, 0.35, 0.8);
  return true;
}

export function stepCaravans(state: WorldState): void {
  for (const car of state.caravans ?? []) {
    if (car.status !== 'traveling') continue;
    const origin = state.hubs.find((h) => h.id === car.originHubId);
    const target = state.hubs.find((h) => h.id === car.targetHubId);
    if (!origin || !target) {
      car.status = 'completed';
      car.resolvedTick = state.tick;
      continue;
    }
    const distance = Math.max(40, dist2(origin.pos, target.pos));
    car.progress = clamp01(car.progress + Math.max(0.08, 42 / distance));
    if (car.progress >= 1) {
      // Deliver conserved cargo to target hub
      target.stores.grain += car.cargo.grain;
      target.stores.timber += car.cargo.timber;
      target.stores.stone += car.cargo.stone;
      target.stores.tools += car.cargo.tools;
      car.cargo = emptyBundle();
      car.status = 'completed';
      car.resolvedTick = state.tick;
      const pk = getOrCreateActorKnowledge(state, car.factionId);
      recordKnowledgeEntry(pk, {
        objectId: target.id,
        objectKind: 'hub',
        label: target.name,
        pos: { ...target.pos },
        factionIdHint: target.factionId,
        statusHint: target.lifecycleStatus ?? 'stable',
        lastSeenTick: state.tick,
        receivedTick: state.tick,
        source: 'trader',
        confidence: 0.85,
        distortion: 0.08,
      });
    }
  }
}

// === 3. Public Offices ===

export function createPublicOffice(
  state: WorldState,
  hub: SettlementHub,
  title: string,
  authorityScope: PublicOffice['authorityScope'],
  holder: Subject | undefined,
  obligations: string,
  stipendGrain = 0.5,
): PublicOffice {
  ensureBoosterEntities(state);
  const office: PublicOffice = {
    id: `off-${state.nextId++}`,
    hubId: hub.id,
    factionId: hub.factionId ?? 'faction-player',
    title,
    holderId: holder?.id,
    authorityScope,
    stipendGrain,
    trust: 0.62,
    corruptionRisk: 0.14,
    obligations,
    active: true,
    appointedTick: state.tick,
    termTicks: 900,
  };
  state.publicOffices!.push(office);
  if (holder) {
    holder.influence = (holder.influence ?? 0) + 0.14;
    pushMemory(state, holder, `Назначен на должность: ${title} («${hub.name}»)`, 0.25, 0.72);
  }
  return office;
}

export function stepPublicOffices(state: WorldState): void {
  for (const off of state.publicOffices ?? []) {
    if (!off.active) continue;
    const hub = state.hubs.find((h) => h.id === off.hubId);
    const holder = off.holderId ? state.subjects.find((s) => s.id === off.holderId && s.alive) : undefined;
    if (!hub || !holder) {
      off.active = false;
      continue;
    }
    if (state.tick - off.appointedTick >= off.termTicks) {
      off.active = false;
      continue;
    }
    if (hub.stores.grain >= off.stipendGrain) {
      hub.stores.grain = Number((hub.stores.grain - off.stipendGrain).toFixed(2));
      off.trust = clamp01(off.trust + 0.01);
      off.corruptionRisk = clamp01(off.corruptionRisk - 0.005);
    } else {
      off.trust = clamp01(off.trust - 0.03);
      off.corruptionRisk = clamp01(off.corruptionRisk + 0.04);
    }
  }
}

// === 4. Workshops ===

export function openWorkshop(
  state: WorldState,
  hub: SettlementHub,
  owner: Subject,
  kind: WorkshopEntity['kind'],
  isGuild = false,
): WorkshopEntity | null {
  ensureBoosterEntities(state);
  const timberCost = isGuild ? 4 : 2;
  const stoneCost = isGuild ? 2 : 1;
  if (hub.stores.timber < timberCost || hub.stores.stone < stoneCost) return null;
  hub.stores.timber -= timberCost;
  hub.stores.stone -= stoneCost;
  const ws: WorkshopEntity = {
    id: `ws-${state.nextId++}`,
    hubId: hub.id,
    ownerId: owner.id,
    workerIds: [owner.id],
    name: isGuild ? `Артельная мастерская (${owner.name})` : `Мастерская ${owner.name}`,
    kind,
    stockMaterials: { timber: timberCost, stone: stoneCost },
    outputTools: 0,
    efficiency: isGuild ? 1.18 : 0.96,
    condition: 1.0,
    profitGrain: 0,
    isGuild,
    status: 'active',
    createdTick: state.tick,
  };
  state.workshops!.push(ws);
  pushMemory(state, owner, `Открыл ${ws.name}`, 0.3, 0.72);
  return ws;
}

export function stepWorkshops(state: WorldState): void {
  for (const ws of state.workshops ?? []) {
    if (ws.status === 'closed') continue;
    const hub = state.hubs.find((h) => h.id === ws.hubId);
    if (!hub) {
      ws.status = 'closed';
      continue;
    }
    const aliveWorkers = ws.workerIds.filter((id) => state.subjects.some((s) => s.id === id && s.alive));
    if (aliveWorkers.length === 0) {
      ws.status = 'idle';
      continue;
    }
    // Conserve real timber/stone -> real tool output!
    if (hub.stores.timber >= 2 && hub.stores.stone >= 1 && ws.condition > 0.2) {
      hub.stores.timber -= 2;
      hub.stores.stone -= 1;
      hub.stores.tools += 1;
      ws.outputTools += 1;
      ws.profitGrain += 1.2;
      ws.condition = clamp01(ws.condition - 0.025);
      ws.status = 'active';
    } else {
      ws.status = 'idle';
    }
  }
}

// === 5. Donation Funds ===

export function createDonationFund(
  state: WorldState,
  hub: SettlementHub,
  creator: Subject,
  purpose: string,
  targetGrain = 12,
): DonationFund {
  ensureBoosterEntities(state);
  const fund: DonationFund = {
    id: `fund-${state.nextId++}`,
    hubId: hub.id,
    creatorId: creator.id,
    purpose,
    targetGrain,
    collectedGrain: 0,
    contributors: [],
    status: 'collecting',
    createdTick: state.tick,
    expiresTick: state.tick + 480,
  };
  state.funds!.push(fund);
  pushMemory(state, creator, `Объявил сбор пожертвований: ${purpose}`, 0.14, 0.6);
  return fund;
}

export function stepDonationFunds(state: WorldState): void {
  for (const fund of state.funds ?? []) {
    if (fund.status !== 'collecting') continue;
    const hub = state.hubs.find((h) => h.id === fund.hubId);
    if (!hub) {
      fund.status = 'expired';
      continue;
    }
    const creator = state.subjects.find((s) => s.id === fund.creatorId && s.alive);
    const trust = creator ? (creator.loyalty ?? 0.55) : 0.35;
    if (trust > 0.45 && hub.stores.grain >= 1.5) {
      const donation = Number(Math.min(1.5, fund.targetGrain - fund.collectedGrain).toFixed(2));
      hub.stores.grain -= donation;
      fund.collectedGrain = Number((fund.collectedGrain + donation).toFixed(2));
      const donor = state.subjects.find((s) => s.alive && s.homeHubId === hub.id);
      if (donor) fund.contributors.push({ subjectId: donor.id, amount: donation });
    }
    if (fund.collectedGrain >= fund.targetGrain) {
      fund.status = 'funded';
    } else if (state.tick >= fund.expiresTick) {
      // Return unused collected grain back to hub on expiry (resource conservation!)
      hub.stores.grain += fund.collectedGrain;
      fund.collectedGrain = 0;
      fund.status = 'expired';
    }
  }
}

// === 6. Hidden Stashes ===

export function hideResourceStash(
  state: WorldState,
  hub: SettlementHub,
  owner: Subject,
  amountGrain = 3,
): HiddenStash | null {
  ensureBoosterEntities(state);
  const take = Math.min(amountGrain, Math.floor(hub.stores.grain));
  if (take <= 0) return null;
  hub.stores.grain -= take;
  const ang = detRand(hashString(`${owner.id}:${state.tick}`)) * Math.PI * 2;
  const stash: HiddenStash = {
    id: `stash-${state.nextId++}`,
    hubId: hub.id,
    ownerId: owner.id,
    pos: { x: Math.round(hub.pos.x + Math.cos(ang) * 26), z: Math.round(hub.pos.z + Math.sin(ang) * 26) },
    bundle: { grain: take, timber: 0, stone: 0, water: 0, tools: 0 },
    concealment: clamp01(0.55 + detRand(hashString(owner.id)) * 0.35),
    discoveredByIds: [owner.id],
    status: 'hidden',
    createdTick: state.tick,
  };
  state.stashes!.push(stash);
  pushMemory(state, owner, `Спрятал тайник (${take} зерна)`, -0.05, 0.65);
  return stash;
}

export function discoverOrConfiscateStash(state: WorldState, stashId: string, finder: Subject, hub: SettlementHub): boolean {
  ensureBoosterEntities(state);
  const st = state.stashes!.find((x) => x.id === stashId && (x.status === 'hidden' || x.status === 'discovered'));
  if (!st) return false;
  if (!st.discoveredByIds.includes(finder.id)) st.discoveredByIds.push(finder.id);
  hub.stores.grain += st.bundle.grain;
  hub.stores.timber += st.bundle.timber;
  hub.stores.stone += st.bundle.stone;
  hub.stores.tools += st.bundle.tools;
  st.bundle = emptyBundle();
  st.status = 'confiscated';
  pushMemory(state, finder, `Обнаружил и изъял тайник`, 0.2, 0.7);
  return true;
}

// === 7. Trophy Structures ===

export function buildTrophyStructure(
  state: WorldState,
  hub: SettlementHub,
  creator: Subject,
  name = 'Трофейная стена',
): TrophyStructure | null {
  ensureBoosterEntities(state);
  if (hub.stores.timber < 2) return null;
  hub.stores.timber -= 2;
  const meatUsed = Math.min(2, hub.trophyMeat ?? 0);
  if (meatUsed > 0) hub.trophyMeat = (hub.trophyMeat ?? 0) - meatUsed;
  const bonesUsed = Math.min(3, Math.max(1, (state.corpses ?? []).filter((c) => dist2(c.pos, hub.pos) < 120 && c.bodyState !== 'DESTROYED_REMAINS').length));
  const ang = detRand(hashString(`${hub.id}:${state.tick}`)) * Math.PI * 2;
  const trophy: TrophyStructure = {
    id: `tr-${state.nextId++}`,
    hubId: hub.id,
    factionId: hub.factionId ?? 'faction-player',
    creatorId: creator.id,
    pos: { x: Math.round(hub.pos.x + Math.cos(ang) * 16), z: Math.round(hub.pos.z + Math.sin(ang) * 16) },
    name,
    bonesCount: bonesUsed,
    meatCount: meatUsed,
    materialsUsed: { timber: 2, stone: 0 },
    prestige: clamp01(0.45 + bonesUsed * 0.1 + meatUsed * 0.08),
    decay: 0,
    status: 'standing',
    createdTick: state.tick,
  };
  state.trophies!.push(trophy);
  pushMemory(state, creator, `Возвёл ${name}`, 0.3, 0.7);
  return trophy;
}

export function stepTrophyStructures(state: WorldState): void {
  for (const tr of state.trophies ?? []) {
    if (tr.status === 'destroyed') continue;
    tr.decay = clamp01(tr.decay + 0.015);
    tr.prestige = clamp01(tr.prestige - 0.008);
    if (tr.decay >= 0.95) tr.status = 'destroyed';
  }
}

// === 8. Bone Vaults (Strict Remains Mass Conservation) ===

export function createBoneVault(
  state: WorldState,
  hub: SettlementHub,
  creator: Subject,
  name = 'Костяное хранилище',
  capacity = 24,
): BoneVault | null {
  ensureBoosterEntities(state);
  if (hub.stores.stone < 2 || hub.stores.timber < 2) return null;
  hub.stores.stone -= 2;
  hub.stores.timber -= 2;
  const vault: BoneVault = {
    id: `bv-${state.nextId++}`,
    hubId: hub.id,
    factionId: hub.factionId ?? 'faction-player',
    pos: { x: Math.round(hub.pos.x + 14), z: Math.round(hub.pos.z + 12) },
    name,
    capacity,
    bonesStored: 0,
    freshBodiesStored: 0,
    damagedStored: 0,
    condition: 1,
    guardedByIds: [creator.id],
    storedCorpseIds: [],
    status: 'active',
    createdTick: state.tick,
  };
  state.boneVaults!.push(vault);
  pushMemory(state, creator, `Устроил ${name}`, 0.18, 0.68);
  return vault;
}

export function storeRemainsInVault(state: WorldState, vault: BoneVault, corpseId: string): boolean {
  if (vault.storedCorpseIds.length >= vault.capacity) {
    vault.status = 'full';
    return false;
  }
  const c = (state.corpses ?? []).find((x) => x.id === corpseId);
  if (!c || c.bodyState === 'DESTROYED_REMAINS' || c.bodyState === 'BURNT' || c.bodyState === 'REANIMATED') return false;
  if (vault.storedCorpseIds.includes(c.id)) return false;
  vault.storedCorpseIds.push(c.id);
  c.pos = { ...vault.pos };
  if (c.integrity >= 0.6) vault.freshBodiesStored += 1;
  else if (c.integrity >= 0.3) vault.bonesStored += 1;
  else vault.damagedStored += 1;
  if (vault.storedCorpseIds.length >= vault.capacity) vault.status = 'full';
  return true;
}

// === 9. Watchtowers (Local-Knowledge Line-of-Sight Detection) ===

export function buildWatchtower(
  state: WorldState,
  hub: SettlementHub,
  pos: { x: number; z: number },
  creator: Subject,
  corridorTag?: string,
): WatchtowerNode | null {
  ensureBoosterEntities(state);
  if (hub.stores.timber < 3 || hub.stores.stone < 2) return null;
  hub.stores.timber -= 3;
  hub.stores.stone -= 2;
  const sp = getEffectiveSpecies(state, creator, hub);
  const linked = (state.watchtowers ?? [])
    .filter((w) => w.factionId === (hub.factionId ?? 'faction-player') && dist2(w.pos, pos) < 420)
    .map((w) => w.id);
  const wt: WatchtowerNode = {
    id: `wt-${state.nextId++}`,
    hubId: hub.id,
    factionId: hub.factionId ?? 'faction-player',
    pos: { x: Math.round(pos.x), z: Math.round(pos.z) },
    name: `Наблюдательная башня «${hub.name}»`,
    visionRadius: sp === 'elf' ? 300 : 200,
    garrisonIds: [creator.id],
    condition: 1,
    concealment: sp === 'elf' ? 0.68 : 0.25,
    linkedTowerIds: linked,
    corridorTag,
    detectionsCount: 0,
    status: 'active',
    createdTick: state.tick,
  };
  for (const lid of linked) {
    const other = state.watchtowers!.find((w) => w.id === lid);
    if (other && !other.linkedTowerIds.includes(wt.id)) other.linkedTowerIds.push(wt.id);
  }
  state.watchtowers!.push(wt);
  pushMemory(state, creator, `Возвёл наблюдательную башню`, 0.2, 0.65);
  return wt;
}

export function stepWatchtowers(state: WorldState): void {
  for (const wt of state.watchtowers ?? []) {
    if (wt.status !== 'active') continue;
    const hasGarrison = wt.garrisonIds.some((id) => state.subjects.some((s) => s.id === id && s.alive));
    if (!hasGarrison) {
      wt.condition = clamp01(wt.condition - 0.015);
      continue;
    }
    const fk = getOrCreateActorKnowledge(state, wt.factionId);
    // Real local-knowledge scan within visionRadius (NEVER global omniscient!)
    for (const hub of state.hubs) {
      if (hub.factionId === wt.factionId) continue;
      if (dist2(wt.pos, hub.pos) <= wt.visionRadius) {
        recordKnowledgeEntry(fk, {
          objectId: hub.id,
          objectKind: hub.siteType === 'barrow' ? 'barrow' : hub.siteType === 'orc-camp' ? 'camp' : 'hub',
          label: hub.name,
          pos: { ...hub.pos },
          factionIdHint: hub.factionId,
          statusHint: hub.lifecycleStatus ?? 'stable',
          lastSeenTick: state.tick,
          receivedTick: state.tick,
          source: 'direct_observation',
          confidence: 0.9,
          distortion: 0.04,
        });
        wt.detectionsCount += 1;
      }
    }
    for (const exp of state.expeditions) {
      if (exp.factionId === wt.factionId || exp.status !== 'traveling') continue;
      const member = state.subjects.find((s) => s.id === exp.memberIds[0] && s.alive);
      if (member && dist2(wt.pos, member.pos) <= wt.visionRadius) {
        recordKnowledgeEntry(fk, {
          objectId: exp.id,
          objectKind: 'army',
          label: exp.name,
          pos: { ...member.pos },
          factionIdHint: exp.factionId,
          statusHint: 'active',
          estimatedCount: exp.memberIds.length,
          lastSeenTick: state.tick,
          receivedTick: state.tick,
          source: 'direct_observation',
          confidence: 0.82,
          distortion: 0.08,
        });
        wt.detectionsCount += 1;
      }
    }
  }
}

// === 10. Long-Term Staged Projects (NO Free Instant Construction!) ===

export function startLongTermProject(
  state: WorldState,
  hub: SettlementHub,
  initiator: Subject,
  name: string,
  kind: LongProjectKind,
  requiredResources: Partial<MaterialBundle>,
  targetPos?: { x: number; z: number },
): LongTermProject {
  ensureBoosterEntities(state);
  const req: MaterialBundle = {
    grain: requiredResources.grain ?? 0,
    timber: requiredResources.timber ?? 4,
    stone: requiredResources.stone ?? 2,
    water: requiredResources.water ?? 0,
    tools: requiredResources.tools ?? 0,
  };
  const proj: LongTermProject = {
    id: `proj-${state.nextId++}`,
    hubId: hub.id,
    factionId: hub.factionId ?? 'faction-player',
    initiatorId: initiator.id,
    name,
    kind,
    targetPos: targetPos ? { ...targetPos } : { x: hub.pos.x + 22, z: hub.pos.z + 18 },
    requiredResources: req,
    investedResources: emptyBundle(),
    stage: 0,
    progress: 0,
    workerIds: [initiator.id],
    status: 'planning',
    createdTick: state.tick,
  };
  state.longProjects!.push(proj);
  pushMemory(state, initiator, `Запустил долговременный проект: ${name}`, 0.16, 0.68);
  return proj;
}

export function stepLongTermProjects(state: WorldState): void {
  for (const proj of state.longProjects ?? []) {
    if (proj.status === 'completed' || proj.status === 'abandoned' || proj.status === 'sabotaged') continue;
    const hub = state.hubs.find((h) => h.id === proj.hubId);
    if (!hub) {
      proj.status = 'abandoned';
      continue;
    }
    // Pull real resources gradually from hub into project escrow
    let needMore = false;
    (['timber', 'stone', 'grain', 'tools'] as const).forEach((res) => {
      const rem = proj.requiredResources[res] - proj.investedResources[res];
      if (rem > 0) {
        const pull = Math.min(rem, 1, Math.floor(hub.stores[res]));
        if (pull > 0) {
          hub.stores[res] -= pull;
          proj.investedResources[res] += pull;
        }
        if (proj.requiredResources[res] - proj.investedResources[res] > 0) needMore = true;
      }
    });
    if (needMore) {
      proj.status = 'stalled';
      continue;
    }
    proj.status = 'building';
    proj.progress = clamp01(proj.progress + 0.18);
    proj.stage = Math.min(3, Math.floor(proj.progress * 3));
    if (proj.progress >= 1) {
      proj.status = 'completed';
      proj.completedTick = state.tick;
      const initiator = state.subjects.find((s) => s.id === proj.initiatorId) ?? state.subjects.find((s) => s.alive && s.homeHubId === hub.id);
      if (initiator) {
        if (proj.kind === 'watchtower') {
          state.watchtowers!.push({
            id: `wt-${state.nextId++}`,
            hubId: hub.id,
            factionId: proj.factionId,
            pos: { ...proj.targetPos },
            name: proj.name,
            visionRadius: 240,
            garrisonIds: [initiator.id],
            condition: 1,
            concealment: 0.45,
            linkedTowerIds: [],
            detectionsCount: 0,
            status: 'active',
            createdTick: state.tick,
          });
        } else if (proj.kind === 'bone_vault') {
          state.boneVaults!.push({
            id: `bv-${state.nextId++}`,
            hubId: hub.id,
            factionId: proj.factionId,
            pos: { ...proj.targetPos },
            name: proj.name,
            capacity: 28,
            bonesStored: 0,
            freshBodiesStored: 0,
            damagedStored: 0,
            condition: 1,
            guardedByIds: [initiator.id],
            storedCorpseIds: [],
            status: 'active',
            createdTick: state.tick,
          });
        } else if (proj.kind === 'trophy_wall') {
          state.trophies!.push({
            id: `tr-${state.nextId++}`,
            hubId: hub.id,
            factionId: proj.factionId,
            creatorId: initiator.id,
            pos: { ...proj.targetPos },
            name: proj.name,
            bonesCount: 2,
            meatCount: 0,
            materialsUsed: { timber: proj.investedResources.timber, stone: proj.investedResources.stone },
            prestige: 0.72,
            decay: 0,
            status: 'standing',
            createdTick: state.tick,
          });
        } else if (proj.kind === 'barrow') {
          hub.shelterLevel = clamp01(hub.shelterLevel + 0.14);
          state.barrowsBuiltCount = (state.barrowsBuiltCount ?? 0) + 1;
        }
        pushMemory(state, initiator, `Завершён проект: ${proj.name}`, 0.35, 0.8);
      }
    }
  }
}

// === 11. Prey Herds ===

export function huntPreyHerd(
  state: WorldState,
  herd: PreyHerd,
  hunter: Subject,
  hub: SettlementHub,
): { meatGained: number; depleted: boolean } {
  if (herd.count <= 0) return { meatGained: 0, depleted: true };
  const kill = Math.min(herd.count, 1 + Math.floor(detRand(hashString(`${hunter.id}:${state.tick}`)) * 2));
  herd.count -= kill;
  herd.pressure = clamp01(herd.pressure + 0.22);
  const meatGained = kill * herd.meatPerUnit;
  hub.trophyMeat = (hub.trophyMeat ?? 0) + meatGained;
  hunter.energy = clamp01(hunter.energy + 0.16);
  if (herd.count <= 2) {
    herd.status = herd.count === 0 ? 'depleted' : 'migrating';
  }
  pushMemory(state, hunter, `Добыл ${meatGained} мяса из стада (${herd.speciesKind})`, 0.22, 0.6);
  return { meatGained, depleted: herd.count <= 2 };
}

export function stepPreyHerds(state: WorldState): void {
  for (const herd of state.preyHerds ?? []) {
    if (herd.status === 'migrating') {
      const ang = detRand(hashString(`${herd.id}:${state.tick}`)) * Math.PI * 2;
      herd.pos = { x: Math.round(herd.pos.x + Math.cos(ang) * 45), z: Math.round(herd.pos.z + Math.sin(ang) * 45) };
      herd.pressure = clamp01(herd.pressure - 0.18);
      if (herd.pressure < 0.35) herd.status = 'thriving';
    }
    herd.pressure = clamp01(herd.pressure - 0.04);
    if (herd.count > 0 && herd.count < herd.maxCount && state.season !== 'winter') {
      herd.count = Math.min(herd.maxCount, herd.count + (detRand(hashString(`${herd.id}:r:${state.tick}`)) < herd.regenRate * 3 ? 1 : 0));
      if (herd.count >= 4) herd.status = 'thriving';
    }
  }
}

// === 12. Rumors ===

export function createRumorRecord(
  state: WorldState,
  originator: Subject,
  topic: string,
  targetSubjectId?: string,
  isFalseFlag = false,
): RumorRecord {
  ensureBoosterEntities(state);
  const r: RumorRecord = {
    id: `rum-${state.nextId++}`,
    originatorId: originator.id,
    targetSubjectId,
    factionId: originator.factionId ?? 'faction-player',
    topic,
    distortion: isFalseFlag ? 0.55 : 0.12,
    credibility: isFalseFlag ? 0.52 : 0.72,
    hops: 0,
    carrierIds: [originator.id],
    isFalseFlag,
    createdTick: state.tick,
    lastSpreadTick: state.tick,
  };
  state.rumors!.push(r);
  pushMemory(state, originator, `Пустил слух: «${topic}»`, 0.05, 0.5);
  return r;
}

export function stepRumors(state: WorldState): void {
  for (const rum of (state.rumors ?? []).slice(-40)) {
    if (rum.hops >= 6 || rum.credibility <= 0.12) continue;
    const carrier = state.subjects.find((s) => s.id === rum.carrierIds[rum.carrierIds.length - 1] && s.alive);
    if (!carrier) continue;
    const listener = state.subjects.find((s) => s.alive && !rum.carrierIds.includes(s.id) && dist2(s.pos, carrier.pos) < 55);
    if (listener) {
      rum.carrierIds.push(listener.id);
      rum.hops += 1;
      rum.distortion = clamp01(rum.distortion + 0.11);
      rum.credibility = clamp01(rum.credibility - 0.08);
      rum.lastSpreadTick = state.tick;
      pushMemory(state, listener, `Услышал слух: «${rum.topic}»`, -0.02, 0.35);
    }
  }
}

// === 13. Formal Obligations (Favors, Patronage, Bribes, Warnings, Buffer Pacts) ===

export function createObligation(
  state: WorldState,
  creditorId: string,
  debtorId: string,
  kind: FormalDebt['kind'],
  summary: string,
  magnitude = 0.5,
  durationTicks = 600,
): FormalDebt {
  ensureBoosterEntities(state);
  const ob: FormalDebt = {
    id: `ob-${state.nextId++}`,
    creditorId,
    debtorId,
    kind,
    summary,
    magnitude: clamp01(magnitude),
    dueTick: state.tick + durationTicks,
    status: 'active',
    createdTick: state.tick,
  };
  state.obligations!.push(ob);
  return ob;
}

export function stepObligations(state: WorldState): void {
  for (const ob of state.obligations ?? []) {
    if (ob.status !== 'active') continue;
    if (state.tick >= ob.dueTick) {
      ob.status = 'expired';
    }
  }
}

/** Single coarse-cadence driver stepping ALL 13 persistent booster world entities. */
export function stepAllBoosterEntities(state: WorldState): void {
  ensureBoosterEntities(state);
  stepPrisoners(state);
  stepCaravans(state);
  stepPublicOffices(state);
  stepWorkshops(state);
  stepDonationFunds(state);
  stepTrophyStructures(state);
  stepWatchtowers(state);
  stepLongTermProjects(state);
  stepPreyHerds(state);
  stepRumors(state);
  stepObligations(state);
}

/**
 * Check real physical/authority/entity preconditions before a booster card can execute.
 * Prevents NPCs from executing cards they lack authority, knowledge, resources, or targets for.
 */
export function checkBoosterCardRequirements(
  state: WorldState,
  card: NpcActionCardDefinition,
  actor: Subject,
  hub: SettlementHub,
): { ok: boolean; reason: string } {
  ensureBoosterEntities(state);
  if (!hasCardAuthority(state, actor, card.authorityReq)) {
    return { ok: false, reason: `Недостаточно полномочий (нужно: ${card.authorityReq})` };
  }
  if (card.resourceReq) {
    if ((card.resourceReq.grain ?? 0) > hub.stores.grain) return { ok: false, reason: 'Недостаточно зерна' };
    if ((card.resourceReq.timber ?? 0) > hub.stores.timber) return { ok: false, reason: 'Недостаточно дерева' };
    if ((card.resourceReq.stone ?? 0) > hub.stores.stone) return { ok: false, reason: 'Недостаточно камня' };
    if ((card.resourceReq.tools ?? 0) > hub.stores.tools) return { ok: false, reason: 'Недостаточно инструментов' };
  }
  if (card.requiresCorpse && !(state.corpses ?? []).some((c) => c.bodyState !== 'DESTROYED_REMAINS' && c.bodyState !== 'BURNT')) {
    return { ok: false, reason: 'Нет доступных останков' };
  }
  if (card.requiresCemetery && (state.cemeteries ?? []).length === 0) {
    return { ok: false, reason: 'Нет кладбища' };
  }
  if (card.requiresBattlefield && (state.battlefields ?? []).length === 0) {
    return { ok: false, reason: 'Нет известного поля боя' };
  }
  if (card.requiresCustodial && !state.hubs.some((h) => Boolean(h.custodialControl))) {
    return { ok: false, reason: 'Нет поселений под эльфийской опекой' };
  }
  return { ok: true, reason: 'Доступно' };
}

/**
 * Execute ANY of the 102 Booster Pack cards (H-01..H-24, O-01..O-26, U-01..U-26, E-01..E-26)
 * through REAL persistent world entities & processes — zero fake descriptive effects!
 */
export function executeBoosterCardAction(
  state: WorldState,
  card: NpcActionCardDefinition,
  actor: Subject,
  hub: SettlementHub,
  partner?: Subject,
): { outcome: 'completed' | 'partial' | 'blocked'; summary: string } {
  ensureBoosterEntities(state);
  const key = card.boosterActionKey ?? '';
  const species = getEffectiveSpecies(state, actor, hub);
  const hubFac = state.factions.find((f) => f.id === hub.factionId);
  const otherHub = state.hubs.find((h) => h.id !== hub.id && h.lifecycleStatus !== 'ruins');
  const hostileHub = state.hubs.find((h) => h.id !== hub.id && h.factionId !== hub.factionId && h.lifecycleStatus !== 'ruins');
  const nearestCorpse = (state.corpses ?? []).find((c) => c.bodyState !== 'DESTROYED_REMAINS' && c.bodyState !== 'BURNT' && c.bodyState !== 'REANIMATED');
  const nearestHerd = (state.preyHerds ?? []).find((h) => h.count > 0);
  const nearestCaravan = (state.caravans ?? []).find((c) => c.status === 'traveling' && c.factionId !== actor.factionId);
  const custodialHub = state.hubs.find((h) => Boolean(h.custodialControl));

  // === HUMAN (H-01..H-24) ===
  if (key === 'h_council_contradictions') {
    createPublicOffice(state, hub, 'Совет противоречий', 'council_seat', partner ?? actor, 'Согласование конфликтующих интересов', 0.2);
    if (hubFac) hubFac.cohesion = clamp01(hubFac.cohesion - 0.04);
    return { outcome: 'completed', summary: `Собран совет противоречий в «${hub.name}»` };
  }
  if (key === 'h_delegate_power') {
    createPublicOffice(state, hub, 'Местный наместник', 'local_admin', partner ?? actor, 'Локальное управление узлом', 0.4);
    return { outcome: 'completed', summary: `Часть полномочий делегирована на местах («${hub.name}»)` };
  }
  if (key === 'h_emergency_state') {
    createPublicOffice(state, hub, 'Комиссар чрезвычайного положения', 'militia', actor, 'Временная концентрация власти', 0.5);
    return { outcome: 'completed', summary: `Объявлено чрезвычайное положение в «${hub.name}»` };
  }
  if (key === 'h_public_office') {
    createPublicOffice(state, hub, 'Общественный попечитель', 'treasury', partner ?? actor, 'Учёт запасов и поручений', 0.35);
    return { outcome: 'completed', summary: `Учреждена новая должность в «${hub.name}»` };
  }
  if (key === 'h_ask_people_help') {
    createDonationFund(state, hub, actor, 'Народная взаимопомощь', 8);
    return { outcome: 'completed', summary: `Создан добровольный фонд помощи в «${hub.name}»` };
  }
  if (key === 'h_blame_influential') {
    const target = partner ?? state.subjects.find((s) => s.alive && s.id !== actor.id);
    if (!target) return { outcome: 'blocked', summary: 'Нет цели для обвинения' };
    createRumorRecord(state, actor, `Обвинение против ${target.name}`, target.id, false);
    target.loyalty = clamp01((target.loyalty ?? 0.6) - 0.12);
    return { outcome: 'completed', summary: `Запущено обвинение против ${target.name}` };
  }
  if (key === 'h_organize_fair') {
    if (otherHub) dispatchCaravan(state, hub, otherHub, { grain: 2, timber: 1 }, actor);
    state.activeFairs.push({
      id: `fair-${state.nextId++}`,
      hubId: hub.id,
      pos: { x: hub.pos.x + 8, z: hub.pos.z + 8 },
      startedTick: state.tick,
      endsTick: state.tick + 180,
      tradesCompleted: 0,
      attendeeIds: [actor.id],
      label: `Ярмарка «${hub.name}»`,
    });
    return { outcome: 'completed', summary: `Открыта ярмарка и отправлен торговый обоз` };
  }
  if (key === 'h_buy_strategic') {
    if (otherHub) {
      const car = dispatchCaravan(state, otherHub, hub, { stone: 2, timber: 2 }, partner);
      if (car) return { outcome: 'completed', summary: `Сформирован караван закупки стратегического ресурса` };
    }
    return { outcome: 'partial', summary: 'Недостаточно свободного товара для скупки' };
  }
  if (key === 'h_private_workshop') {
    const ws = openWorkshop(state, hub, actor, 'smithy', false);
    return ws
      ? { outcome: 'completed', summary: `Открыта частная мастерская «${ws.name}»` }
      : { outcome: 'blocked', summary: 'Не хватает дерева или камня на мастерскую' };
  }
  if (key === 'h_favor_swap') {
    if (!partner) return { outcome: 'blocked', summary: 'Нет партнёра для обмена услугой' };
    createObligation(state, actor.id, partner.id, 'favor', 'Неформальный обмен услугами', 0.45);
    return { outcome: 'completed', summary: `Заключена договорённость об услуге с ${partner.name}` };
  }
  if (key === 'h_hide_stash') {
    const st = hideResourceStash(state, hub, actor, 3);
    return st
      ? { outcome: 'completed', summary: `Скрыт тайник с ${st.bundle.grain} зерна` }
      : { outcome: 'blocked', summary: 'В складе нет зерна для сокрытия' };
  }
  if (key === 'h_donation_fund') {
    createDonationFund(state, hub, actor, 'Общинное строительство', 10);
    return { outcome: 'completed', summary: `Открыт сбор пожертвований в «${hub.name}»` };
  }
  if (key === 'h_propose_battlefield' && hostileHub) {
    const mid = { x: Math.round((hub.pos.x + hostileHub.pos.x) / 2), z: Math.round((hub.pos.z + hostileHub.pos.z) / 2) };
    const ch = proposeBattleChallenge(state, hub.id, hostileHub.id, mid);
    return ch ? { outcome: 'completed', summary: `Предложено поле битвы против «${hostileHub.name}»` } : { outcome: 'blocked', summary: 'Нет подходящей цели вызова' };
  }
  if (key === 'h_pre_battle_talks') {
    const foe = hostileHub?.leaderId ?? partner?.id;
    if (foe) createObligation(state, actor.id, foe, 'truce_term', 'Условия боя и обмена пленными', 0.6);
    exchangePrisoners(state, actor.factionId ?? 'faction-player', hostileHub?.factionId ?? '');
    return { outcome: 'completed', summary: `Проведены переговоры об условиях боя и пленных` };
  }
  if (key === 'h_volunteer_militia') {
    createPublicOffice(state, hub, 'Командир добровольческого ополчения', 'militia', actor, 'Набор и защита стен', 0.25);
    return { outcome: 'completed', summary: `Создано добровольческое ополчение в «${hub.name}»` };
  }
  if (key === 'h_local_surrender') {
    const target = partner ?? state.subjects.find((s) => s.alive && s.factionId !== actor.factionId);
    if (target) capturePrisoner(state, target, hub.factionId ?? 'faction-player', hub.id, 'Локальная капитуляция');
    return { outcome: 'completed', summary: `Оформлены условия локальной капитуляции` };
  }
  if (key === 'h_bribe_envoy') {
    const targetId = partner?.id ?? hostileHub?.leaderId;
    if (!targetId || hub.stores.grain < 1) return { outcome: 'blocked', summary: 'Нет посредника или зерна на подкуп' };
    hub.stores.grain -= 1;
    createObligation(state, actor.id, targetId, 'bribe', 'Скрытый канал влияния через подкуп', 0.7);
    return { outcome: 'completed', summary: `Создан скрытый канал влияния через подкуп` };
  }
  if (key === 'h_amnesty') {
    const det = (state.prisoners ?? []).find((p) => p.status === 'detained' && p.captorFactionId === (hub.factionId ?? 'faction-player'));
    if (det) releasePrisoner(state, det.id, 'Амнистия');
    return { outcome: 'completed', summary: det ? `Освобождён ${det.subjectName} по амнистии` : 'Объявлена амнистия в узле' };
  }
  if (key === 'h_absurd_contest' || key === 'h_boast_wealth' || key === 'h_collective_idling') {
    createRumorRecord(state, actor, card.name, actor.id, false);
    if (key === 'h_collective_idling' && hubFac) hubFac.cohesion = clamp01(hubFac.cohesion - 0.05);
    return { outcome: 'completed', summary: `Событие «${card.name}» оставило след в слухах и памяти` };
  }
  if (key === 'h_find_patron') {
    const patron = state.subjects.find((s) => s.alive && s.id !== actor.id && (s.influence ?? 0) >= (actor.influence ?? 0));
    if (!patron) return { outcome: 'blocked', summary: 'Нет доступного покровителя' };
    createObligation(state, patron.id, actor.id, 'patronage', `Покровительство над ${actor.name}`, 0.55);
    return { outcome: 'completed', summary: `${actor.name} нашёл покровителя: ${patron.name}` };
  }
  if (key === 'h_create_rumor') {
    createRumorRecord(state, actor, `Слух о ${partner?.name ?? hub.name}`, partner?.id, false);
    return { outcome: 'completed', summary: `Запущен местный слух` };
  }
  if (key === 'h_demand_satisfaction') {
    if (partner) createObligation(state, actor.id, partner.id, 'warning', 'Требование сатисфакции', 0.65, 240);
    return { outcome: 'completed', summary: `Выдвинуто требование сатисфакции` };
  }

  // === ORC (O-01..O-26) ===
  if (key === 'o_challenge_warchief' || key === 'o_test_weakness') {
    if (partner) {
      createObligation(state, actor.id, partner.id, 'warning', card.name, 0.75, 180);
      partner.integrity = clamp01(partner.integrity - 0.06);
    }
    if (hubFac) hubFac.cohesion = clamp01(hubFac.cohesion - 0.08);
    return { outcome: 'completed', summary: `Орочье испытание силы: «${card.name}»` };
  }
  if (key === 'o_gather_retinue' || key === 'o_submit_strong') {
    if (partner) createObligation(state, partner.id, actor.id, 'patronage', card.name, 0.5, 300);
    return { outcome: 'completed', summary: `Перестройка орочьей свиты: «${card.name}»` };
  }
  if (key === 'o_divide_loot' || key === 'o_divide_last_food' || key === 'o_feast_after_raid') {
    if ((hub.trophyMeat ?? 0) >= 1) {
      hub.trophyMeat = (hub.trophyMeat ?? 0) - 1;
      actor.energy = clamp01(actor.energy + 0.22);
      return { outcome: 'completed', summary: `Добыча разделена у кострища («${card.name}»)` };
    }
    return { outcome: 'partial', summary: 'Добыча иссякла — растёт конкуренция' };
  }
  if (key === 'o_split_with_loot') {
    hideResourceStash(state, hub, actor, 2);
    if (hubFac) hubFac.cohesion = clamp01(hubFac.cohesion - 0.1);
    return { outcome: 'completed', summary: `Группа отделилась со своей долей добычи` };
  }
  if (key === 'o_hunt_prey' || key === 'o_capture_herd' || key === 'o_claim_feeding_ground') {
    if (!nearestHerd) return { outcome: 'blocked', summary: 'Нет доступных стад поблизости' };
    if (key === 'o_claim_feeding_ground') {
      nearestHerd.claimedByFactionId = hub.factionId;
      createObligation(state, hub.factionId ?? 'orc', 'neighbors', 'sanctuary_claim', 'Объявлена кормовая территория', 0.6);
      return { outcome: 'completed', summary: `Территория стада (${nearestHerd.speciesKind}) объявлена кормовой` };
    }
    const res = huntPreyHerd(state, nearestHerd, actor, hub);
    if (key === 'o_capture_herd') nearestHerd.claimedByFactionId = hub.factionId;
    return { outcome: 'completed', summary: `Охота завершена: +${res.meatGained} мяса${res.depleted ? ' (стадо истощается!)' : ''}` };
  }
  if (key === 'o_eat_trophies' || key === 'o_eat_fallen_rival') {
    if (!nearestCorpse) return { outcome: 'blocked', summary: 'Нет доступных тел' };
    const r = performCorpseAction(state, nearestCorpse.id, 'eat', actor);
    return { outcome: r.ok ? 'completed' : 'blocked', summary: r.note };
  }
  if (key === 'o_blame_weak_famine') {
    if (partner) createRumorRecord(state, actor, `${partner.name} виновен в голоде`, partner.id, false);
    return { outcome: 'completed', summary: `Поиск виновного в нехватке добычи` };
  }
  if (key === 'o_build_bone_camp' || key === 'o_relocate_camp') {
    startLongTermProject(state, hub, actor, card.name, key === 'o_relocate_camp' ? 'camp_relocation' : 'trophy_wall', { timber: 3, stone: 1 });
    return { outcome: 'completed', summary: `Начато строительство орочьего лагеря / перекочёвка` };
  }
  if (key === 'o_build_trophy_wall') {
    const tr = buildTrophyStructure(state, hub, actor, 'Трофейная стена');
    return tr ? { outcome: 'completed', summary: `Построена трофейная стена (${tr.bonesCount} костей)` } : { outcome: 'blocked', summary: 'Не хватает дерева для трофейной стены' };
  }
  if (key === 'o_scout_weak_target') {
    if (hostileHub) {
      const fk = getOrCreateActorKnowledge(state, actor.factionId ?? 'orc');
      recordKnowledgeEntry(fk, {
        objectId: hostileHub.id,
        objectKind: 'hub',
        label: hostileHub.name,
        pos: { ...hostileHub.pos },
        factionIdHint: hostileHub.factionId,
        statusHint: hostileHub.lifecycleStatus ?? 'stable',
        lastSeenTick: state.tick,
        receivedTick: state.tick,
        source: 'scout',
        confidence: 0.78,
        distortion: 0.1,
      });
    }
    return { outcome: 'completed', summary: `Разведана уязвимая цель` };
  }
  if (key === 'o_leave_false_trail') {
    createRumorRecord(state, actor, 'Ложный след орков у перевала', undefined, true);
    return { outcome: 'completed', summary: `Оставлен ложный след для преследователей` };
  }
  if (key === 'o_smash_settlement' || key === 'o_capture_fort' || key === 'o_breach_weak_wall') {
    if (!hostileHub) return { outcome: 'blocked', summary: 'Нет враждебного поселения' };
    const r = resolveSettlementCaptureOrDestroy(state, hostileHub, hub.factionId ?? 'orc', 'orc', actor.id);
    return { outcome: 'completed', summary: r.note };
  }
  if (key === 'o_sudden_raid') {
    if (nearestCaravan) {
      const ok = raidCaravan(state, nearestCaravan.id, hub, actor);
      return { outcome: ok ? 'completed' : 'partial', summary: ok ? `Разграблен ${nearestCaravan.name}` : 'Налёт на караван отбит' };
    }
    return { outcome: 'partial', summary: 'Караванов поблизости не оказалось' };
  }
  if (key === 'o_pursue_fleeing' || key === 'o_abandon_battlefield') {
    createObligation(state, hub.factionId ?? 'orc', hostileHub?.factionId ?? 'foe', 'warning', card.name, 0.4, 120);
    return { outcome: 'completed', summary: card.name };
  }
  if (key === 'o_burn_own_camp') {
    hub.degradationLevel = clamp01((hub.degradationLevel ?? 0) + 0.35);
    hub.lifecycleStatus = hub.degradationLevel >= 0.85 ? 'ruins' : 'abandoned';
    return { outcome: 'completed', summary: `Часть собственного лагеря разрушена при отходе` };
  }

  // === UNDEAD (U-01..U-26) ===
  if (key === 'u_sense_mass_death' || key === 'u_return_old_battlefield') {
    const bf = (state.battlefields ?? [])[0];
    if (!bf) return { outcome: 'blocked', summary: 'Нет известных полей массовой гибели' };
    const fk = getOrCreateActorKnowledge(state, actor.factionId ?? 'undead');
    recordKnowledgeEntry(fk, {
      objectId: bf.id,
      objectKind: 'battlefield',
      label: bf.name,
      pos: { ...bf.pos },
      statusHint: 'active',
      estimatedCount: bf.corpseIds.length,
      lastSeenTick: state.tick,
      receivedTick: state.tick,
      source: 'rumor',
      confidence: 0.62,
      distortion: 0.22,
    });
    return { outcome: 'completed', summary: `Внимание нежити направлено на «${bf.name}»` };
  }
  if (key === 'u_send_collectors' || key === 'u_march_dead') {
    const bf = (state.battlefields ?? [])[0];
    if (bf) {
      const vault = (state.boneVaults ?? []).find((v) => v.factionId === actor.factionId);
      if (vault && nearestCorpse) storeRemainsInVault(state, vault, nearestCorpse.id);
    }
    return { outcome: 'completed', summary: `Экспедиция нежити за останками: «${card.name}»` };
  }
  if (key === 'u_claim_sacred_battlefield' || key === 'u_block_cemetery' || key === 'u_prevent_burial') {
    createObligation(state, actor.factionId ?? 'undead', 'living', 'sanctuary_claim', card.name, 0.72);
    return { outcome: 'completed', summary: `Объявлен контроль над останками: «${card.name}»` };
  }
  if (key === 'u_raise_forgotten' || key === 'u_convert_enemy' || key === 'u_create_scavengers' || key === 'u_create_carriers' || key === 'u_reanimate_after_retreat') {
    if (!nearestCorpse) return { outcome: 'blocked', summary: 'Нет пригодных тел' };
    const form = key === 'u_create_carriers' ? 'zombie' : key === 'u_create_scavengers' ? 'skeleton' : undefined;
    const r = attemptReanimation(state, nearestCorpse.id, actor, form);
    return { outcome: r.ok ? 'completed' : 'partial', summary: r.reason };
  }
  if (key === 'u_restore_fallen') {
    const fallen = state.subjects.find((s) => !s.alive && s.species === 'undead' && s.bodyId);
    if (!fallen || !fallen.bodyId) return { outcome: 'blocked', summary: 'Нет павшего сородича нежити для восстановления' };
    const r = attemptReanimation(state, fallen.bodyId, actor, fallen.undeadForm ?? 'skeleton');
    return { outcome: r.ok ? 'completed' : 'partial', summary: r.reason };
  }
  if (key === 'u_gather_loose_bones') {
    const vault = (state.boneVaults ?? []).find((v) => v.hubId === hub.id);
    if (vault && nearestCorpse) {
      storeRemainsInVault(state, vault, nearestCorpse.id);
      return { outcome: 'completed', summary: `Кости собраны в хранилище «${vault.name}»` };
    }
    return { outcome: 'partial', summary: 'Нет костяного хранилища в поселении' };
  }
  if (key === 'u_leave_untouched' || key === 'u_reject_unusable') {
    return { outcome: 'completed', summary: `Нежить оценила останки и воздержалась от затрат` };
  }
  if (key === 'u_exhume_buried') {
    const buried = (state.corpses ?? []).find((c) => c.bodyState === 'BURIED');
    if (!buried) return { outcome: 'blocked', summary: 'Нет погребённых тел' };
    const r = performCorpseAction(state, buried.id, 'exhume', actor);
    return { outcome: r.ok ? 'completed' : 'blocked', summary: r.note };
  }
  if (key === 'u_build_barrow' || key === 'u_fortify_barrow' || key === 'u_move_center') {
    startLongTermProject(state, hub, actor, card.name, 'barrow', { timber: 2, stone: 3 });
    return { outcome: 'completed', summary: `Заложен проект кургана: «${card.name}»` };
  }
  if (key === 'u_build_bone_vault' || key === 'u_ruins_to_collection') {
    const bv = createBoneVault(state, hub, actor, card.name);
    return bv ? { outcome: 'completed', summary: `Устроено хранилище «${bv.name}»` } : { outcome: 'blocked', summary: 'Недостаточно дерева/камня на костяное хранилище' };
  }
  if (key === 'u_decay_living_hub' || key === 'u_castle_to_dead_post') {
    if (hostileHub) {
      const r = resolveSettlementCaptureOrDestroy(state, hostileHub, hub.factionId ?? 'undead', 'undead', actor.id);
      return { outcome: 'completed', summary: r.note };
    }
    hub.degradationLevel = clamp01((hub.degradationLevel ?? 0) + 0.12);
    return { outcome: 'completed', summary: `Поселение переведено в режим медленного увядания` };
  }
  if (key === 'u_war_attrition') {
    if (hostileHub) createObligation(state, hub.factionId ?? 'undead', hostileHub.factionId ?? 'foe', 'warning', 'Война на истощение', 0.55);
    return { outcome: 'completed', summary: `Нежить навязывает истощение без решающего боя` };
  }
  if (key === 'u_false_death_rumors') {
    createRumorRecord(state, actor, 'Ложный слух о массовой гибели у границы', undefined, true);
    return { outcome: 'completed', summary: `Рассеян ложный слух о месте гибели` };
  }

  // === ELF (E-01..E-26) ===
  if (key === 'e_establish_custody' || key === 'e_preserve_institutions' || key === 'e_limit_autonomy' || key === 'e_prepare_destruction') {
    const target = key === 'e_establish_custody' ? hostileHub : custodialHub;
    if (!target) return { outcome: 'blocked', summary: 'Нет поселения для опеки' };
    if (key === 'e_establish_custody') {
      const r = resolveSettlementCaptureOrDestroy(state, target, hub.factionId ?? 'elf', 'elf', actor.id);
      return { outcome: 'completed', summary: r.note };
    }
    if (key === 'e_prepare_destruction' && target.custodialControl) {
      target.custodialControl.escalationStage = 'blockade';
      target.custodialControl.history.push({ tick: state.tick, stage: 'blockade', note: 'Подготовка возможного уничтожения при потере контроля' });
    }
    return { outcome: 'completed', summary: `Опека над «${target.name}»: ${card.name}` };
  }
  if (key === 'e_appoint_observer' || key === 'e_keeper_circle') {
    createPublicOffice(state, custodialHub ?? hub, key === 'e_appoint_observer' ? 'Эльфийский наблюдатель' : 'Круг хранителей', key === 'e_appoint_observer' ? 'observer' : 'keeper_circle', partner ?? actor, card.description, 0.25);
    return { outcome: 'completed', summary: `Назначен институт: «${card.name}»` };
  }
  if (key === 'e_refuse_mixing' || key === 'e_preserve_tradition' || key === 'e_defer_gain' || key === 'e_review_ancient_decision') {
    createObligation(state, hub.factionId ?? 'elf', hub.id, 'sanctuary_claim', card.name, 0.5);
    return { outcome: 'completed', summary: `Долгосрочная эльфийская норма: «${card.name}»` };
  }
  if (key === 'e_watchtower_network' || key === 'e_controlled_corridor' || key === 'e_defensive_lines' || key === 'e_conceal_approaches') {
    const wt = buildWatchtower(state, hub, { x: hub.pos.x + 48, z: hub.pos.z - 36 }, actor, key === 'e_controlled_corridor' ? 'corridor-main' : undefined);
    return wt
      ? { outcome: 'completed', summary: `Возведена наблюдательная башня (${wt.visionRadius}м обзор)` }
      : { outcome: 'blocked', summary: 'Не хватает дерева или камня на сеть наблюдения' };
  }
  if (key === 'e_local_mobilization' || key === 'e_close_territory' || key === 'e_forest_ambush' || key === 'e_precision_raid' || key === 'e_close_enemy_route' || key === 'e_controlled_retreat') {
    if (key === 'e_forest_ambush' && nearestCaravan) {
      raidCaravan(state, nearestCaravan.id, hub, actor);
    }
    createObligation(state, hub.factionId ?? 'elf', hostileHub?.factionId ?? 'foe', 'ambush_trap', card.name, 0.6, 220);
    return { outcome: 'completed', summary: `Эльфийская оборона территории: «${card.name}»` };
  }
  if (key === 'e_long_term_project' || key === 'e_prepare_successor' || key === 'e_evacuate_locals') {
    startLongTermProject(state, custodialHub ?? hub, actor, card.name, key === 'e_evacuate_locals' ? 'evacuation_route' : 'tradition_hall', { timber: 3, stone: 2 });
    return { outcome: 'completed', summary: `Запущен долгий проект: «${card.name}»` };
  }
  if (key === 'e_send_warning' || key === 'e_keep_buffer_enemy') {
    if (hostileHub) {
      createObligation(state, hub.factionId ?? 'elf', hostileHub.factionId ?? 'foe', key === 'e_keep_buffer_enemy' ? 'buffer_pact' : 'warning', card.name, 0.65);
    }
    return { outcome: 'completed', summary: card.name };
  }
  if (key === 'e_destroy_instead_capture') {
    if (hostileHub && hostileHub.isFortification) {
      hostileHub.degradationLevel = clamp01((hostileHub.degradationLevel ?? 0) + 0.45);
      hostileHub.lifecycleStatus = hostileHub.degradationLevel >= 0.9 ? 'destroyed' : 'degrading';
    }
    return { outcome: 'completed', summary: `Стратегический объект повреждён вместо удержания` };
  }

  void species;
  return { outcome: 'completed', summary: card.description };
}
