/**
 * RZX Total World Coherence Diagnostic & Invariant Verifier.
 *
 * Audits physical conservation, causal integrity, dead-NPC cleanup,
 * zero-omniscience/zero-non-military-LOD invariants, and the authoritative
 * Simulation -> Visual -> Animation contract across the entire WorldState.
 */

import type { Subject, WorldState } from './types';
import { ensureSettlementEconomy } from './settlementEconomy';
import { resolveNpcLiveAnimState, type NpcLiveAnimState } from './materialCulture';

export interface CoherenceViolation {
  code:
    | 'DEAD_NPC_ACTIVE_TASK'
    | 'DEAD_NPC_PILOTING'
    | 'DEAD_NPC_CARRYING_CARGO'
    | 'DEAD_NPC_MISSING_CORPSE'
    | 'DEAD_NPC_IN_ARMY'
    | 'DEAD_NPC_HUB_LEADER'
    | 'DEAD_NPC_ACTIVE_ANIMATION'
    | 'DUPLICATE_DROPPED_LOT'
    | 'DUAL_LOCATION_LOT'
    | 'NON_NEGATIVE_STOCKS'
    | 'INVALID_NUMERIC_STATE'
    | 'NON_MILITARY_LOD_VIOLATION'
    | 'REMOTE_TASK_ANIMATION'
    | 'STALE_TREE_ROCK_RESERVATION';
  severity: 'P0' | 'P1' | 'P2';
  entityId?: string;
  message: string;
}

export interface CoherenceAuditReport {
  ok: boolean;
  tick: number;
  populationAlive: number;
  populationDead: number;
  nonMilLodCount: number;
  activeTransfersCount: number;
  droppedCargosCount: number;
  corpsesCount: number;
  violations: CoherenceViolation[];
  countsByCode: Record<string, number>;
}

export interface EntityCoherenceTrace {
  npcId: string;
  name: string;
  alive: boolean;
  pos: { x: number; z: number };
  rzxMode: string;
  intent: string;
  cognitionLod: string;
  activePhysicalTask: string | null;
  activeTransferId: string | null;
  packTotal: number;
  inventoryItemCount: number;
  liveAnim: NpcLiveAnimState;
  hasCorpseRecord: boolean;
}

export function auditWorldCoherence(state: WorldState): CoherenceAuditReport {
  const violations: CoherenceViolation[] = [];
  const aliveSet = new Set<string>();
  const deadMap = new Map<string, Subject>();
  let nonMilLodCount = 0;

  for (const s of state.subjects) {
    if (!Number.isFinite(s.pos.x) || !Number.isFinite(s.pos.z) || !Number.isFinite(s.integrity) || !Number.isFinite(s.energy)) {
      violations.push({
        code: 'INVALID_NUMERIC_STATE',
        severity: 'P0',
        entityId: s.id,
        message: `NPC ${s.id} has NaN/Infinity coordinates or physiology`,
      });
    }
    if (s.alive) {
      aliveSet.add(s.id);
      if (s.cognitionLod && s.cognitionLod !== 'full') {
        nonMilLodCount += 1;
        violations.push({
          code: 'NON_MILITARY_LOD_VIOLATION',
          severity: 'P0',
          entityId: s.id,
          message: `Living NPC ${s.id} has non-full cognitionLod=${s.cognitionLod}`,
        });
      }
      const bState = s.scheduler?.behaviorState;
      if (bState === 'background' || bState === 'abstract') {
        nonMilLodCount += 1;
        violations.push({
          code: 'NON_MILITARY_LOD_VIOLATION',
          severity: 'P0',
          entityId: s.id,
          message: `Living NPC ${s.id} scheduler is in degraded state ${bState}`,
        });
      }
    } else {
      deadMap.set(s.id, s);
      if (s.pilotingTransportId) {
        violations.push({
          code: 'DEAD_NPC_PILOTING',
          severity: 'P0',
          entityId: s.id,
          message: `Dead NPC ${s.id} still references pilotingTransportId=${s.pilotingTransportId}`,
        });
      }
      const packSum = (s.pack?.grain ?? 0) + (s.pack?.timber ?? 0) + (s.pack?.stone ?? 0) + (s.pack?.water ?? 0);
      if (packSum >= 0.25) {
        violations.push({
          code: 'DEAD_NPC_CARRYING_CARGO',
          severity: 'P0',
          entityId: s.id,
          message: `Dead NPC ${s.id} still holds pack resources (${packSum.toFixed(2)})`,
        });
      }
    }
  }

  // Check hub stores & leadership
  for (const h of state.hubs) {
    for (const k of ['grain', 'timber', 'stone', 'water', 'tools'] as const) {
      const val = h.stores[k];
      if (!Number.isFinite(val) || val < -0.01) {
        violations.push({
          code: 'NON_NEGATIVE_STOCKS',
          severity: 'P0',
          entityId: h.id,
          message: `Hub ${h.id} has invalid/negative ${k}=${val}`,
        });
      }
    }
    if (h.leaderId && deadMap.has(h.leaderId)) {
      violations.push({
        code: 'DEAD_NPC_HUB_LEADER',
        severity: 'P1',
        entityId: h.id,
        message: `Hub ${h.id} still has dead leaderId=${h.leaderId}`,
      });
    }
  }

  // Check dead NPC inventories
  const se = ensureSettlementEconomy(state);
  for (const [deadId] of deadMap) {
    const inv = se.inventories[deadId];
    if (inv) {
      if (inv.items.length > 0) {
        violations.push({
          code: 'DEAD_NPC_CARRYING_CARGO',
          severity: 'P0',
          entityId: deadId,
          message: `Dead NPC ${deadId} still has ${inv.items.length} items in inventory`,
        });
      }
      const resSum = Object.values(inv.resources ?? {}).reduce((acc, v) => acc + (v ?? 0), 0);
      if (resSum >= 0.25) {
        violations.push({
          code: 'DEAD_NPC_CARRYING_CARGO',
          severity: 'P0',
          entityId: deadId,
          message: `Dead NPC ${deadId} still holds inventory resources (${resSum.toFixed(2)})`,
        });
      }
    }
  }

  // Check dead NPCs have corpse records (if total corpses < 600 cap)
  const corpses = state.corpses ?? [];
  if (corpses.length < 600) {
    const corpseByChar = new Set(corpses.map((c) => c.characterId));
    for (const [deadId] of deadMap) {
      if (!corpseByChar.has(deadId)) {
        violations.push({
          code: 'DEAD_NPC_MISSING_CORPSE',
          severity: 'P1',
          entityId: deadId,
          message: `Dead NPC ${deadId} has no CorpseEntity record in state.corpses`,
        });
      }
    }
  }

  // Check carts & barges
  for (const c of state.carts ?? []) {
    if (c.driverId && deadMap.has(c.driverId)) {
      violations.push({
        code: 'DEAD_NPC_PILOTING',
        severity: 'P0',
        entityId: c.id,
        message: `Cart ${c.id} still piloted by dead NPC ${c.driverId}`,
      });
    }
  }
  for (const b of state.barges ?? []) {
    if (b.captainId && deadMap.has(b.captainId)) {
      violations.push({
        code: 'DEAD_NPC_PILOTING',
        severity: 'P0',
        entityId: b.id,
        message: `Barge ${b.id} still piloted by dead NPC ${b.captainId}`,
      });
    }
  }

  // Check physicalEconomy tasks, reservations, and lot conservation
  const pe = state.physicalEconomy;
  const activeTransferLotIds = new Set<string>();
  let activeTransfersCount = 0;
  if (pe) {
    for (const t of pe.farmTasks) {
      if ((t.status === 'pending' || t.status === 'in_progress') && t.assignedNpcId && deadMap.has(t.assignedNpcId)) {
        violations.push({ code: 'DEAD_NPC_ACTIVE_TASK', severity: 'P0', entityId: t.id, message: `Farm task ${t.id} assigned to dead NPC ${t.assignedNpcId}` });
      }
    }
    for (const t of pe.harvestTasks) {
      if (t.status === 'in_progress' && t.assignedNpcId && deadMap.has(t.assignedNpcId)) {
        violations.push({ code: 'DEAD_NPC_ACTIVE_TASK', severity: 'P0', entityId: t.id, message: `Harvest task ${t.id} assigned to dead NPC ${t.assignedNpcId}` });
      }
    }
    for (const t of pe.treeTasks) {
      if (t.status === 'in_progress' && t.assignedNpcId && deadMap.has(t.assignedNpcId)) {
        violations.push({ code: 'DEAD_NPC_ACTIVE_TASK', severity: 'P0', entityId: t.id, message: `Tree task ${t.id} assigned to dead NPC ${t.assignedNpcId}` });
      }
    }
    for (const t of pe.stoneTasks) {
      if (t.status === 'in_progress' && t.assignedNpcId && deadMap.has(t.assignedNpcId)) {
        violations.push({ code: 'DEAD_NPC_ACTIVE_TASK', severity: 'P0', entityId: t.id, message: `Stone task ${t.id} assigned to dead NPC ${t.assignedNpcId}` });
      }
    }
    for (const tr of pe.trees) {
      if (tr.reservedByNpcId && deadMap.has(tr.reservedByNpcId)) {
        violations.push({ code: 'STALE_TREE_ROCK_RESERVATION', severity: 'P1', entityId: tr.id, message: `Tree ${tr.id} reserved by dead NPC ${tr.reservedByNpcId}` });
      }
    }
    for (const rk of pe.rocks) {
      if (rk.reservedByNpcId && deadMap.has(rk.reservedByNpcId)) {
        violations.push({ code: 'STALE_TREE_ROCK_RESERVATION', severity: 'P1', entityId: rk.id, message: `Rock ${rk.id} reserved by dead NPC ${rk.reservedByNpcId}` });
      }
    }
    for (const tr of pe.transfers) {
      if (tr.status === 'in_transit') {
        activeTransfersCount += 1;
        if (tr.lotId) activeTransferLotIds.add(tr.lotId);
        if (tr.carrierNpcId && deadMap.has(tr.carrierNpcId)) {
          violations.push({ code: 'DEAD_NPC_ACTIVE_TASK', severity: 'P0', entityId: tr.id, message: `Transfer ${tr.id} carried by dead NPC ${tr.carrierNpcId}` });
        }
      }
    }
  }

  // Check droppedCargos uniqueness & zero dual-location with active transfers
  const co = state.cargoOwnership;
  const seenGroundLots = new Set<string>();
  let droppedCargosCount = 0;
  if (co?.droppedCargos) {
    for (const dc of co.droppedCargos) {
      if (dc.status === 'on_ground' || dc.status === 'hidden') {
        droppedCargosCount += 1;
        if (dc.lotId) {
          if (seenGroundLots.has(dc.lotId)) {
            violations.push({
              code: 'DUPLICATE_DROPPED_LOT',
              severity: 'P0',
              entityId: dc.id,
              message: `Duplicate on_ground DroppedCargo for lotId=${dc.lotId}`,
            });
          }
          seenGroundLots.add(dc.lotId);
          if (activeTransferLotIds.has(dc.lotId)) {
            violations.push({
              code: 'DUAL_LOCATION_LOT',
              severity: 'P0',
              entityId: dc.lotId,
              message: `Lot ${dc.lotId} is simultaneously in_transit AND on_ground`,
            });
          }
        }
      }
    }
  }

  // Check dead NPCs in armies
  const pa = state.politicsAndArmies as { armies?: Array<{ id: string; memberIds: string[] }> } | undefined;
  if (pa?.armies) {
    for (const arm of pa.armies) {
      for (const mid of arm.memberIds) {
        if (deadMap.has(mid)) {
          violations.push({
            code: 'DEAD_NPC_IN_ARMY',
            severity: 'P1',
            entityId: arm.id,
            message: `Army ${arm.id} still includes dead member ${mid}`,
          });
        }
      }
    }
  }

  // Check dead NPCs with active animations
  for (const a of state.activeNpcAnimations ?? []) {
    if ((a.outcome === 'active' || a.outcome === 'intent') && deadMap.has(a.actorId)) {
      violations.push({
        code: 'DEAD_NPC_ACTIVE_ANIMATION',
        severity: 'P2',
        entityId: a.actorId,
        message: `Dead NPC ${a.actorId} still has active animation ${a.tag}`,
      });
    }
  }

  // Check live animation proximity contract for living NPCs (sample up to 200 for speed)
  if (pe) {
    let checked = 0;
    for (const s of state.subjects) {
      if (!s.alive) continue;
      checked += 1;
      if (checked > 200) break;
      const live = resolveNpcLiveAnimState(state, s);
      if (live.activeTaskAnim === 'chop') {
        const t = pe.treeTasks.find((tk) => tk.assignedNpcId === s.id && tk.status === 'in_progress');
        const tree = t ? pe.trees.find((tr) => tr.id === t.treeId) : undefined;
        if (!tree || Math.hypot(tree.pos.x - s.pos.x, tree.pos.z - s.pos.z) > 28) {
          violations.push({ code: 'REMOTE_TASK_ANIMATION', severity: 'P2', entityId: s.id, message: `NPC ${s.id} plays chop animation without tree within 28m` });
        }
      } else if (live.activeTaskAnim === 'mine') {
        const t = pe.stoneTasks.find((tk) => tk.assignedNpcId === s.id && tk.status === 'in_progress');
        const rock = t ? pe.rocks.find((rk) => rk.id === t.rockId) : undefined;
        if (!rock || Math.hypot(rock.pos.x - s.pos.x, rock.pos.z - s.pos.z) > 28) {
          violations.push({ code: 'REMOTE_TASK_ANIMATION', severity: 'P2', entityId: s.id, message: `NPC ${s.id} plays mine animation without rock within 28m` });
        }
      }
    }
  }

  const countsByCode: Record<string, number> = {};
  for (const v of violations) {
    countsByCode[v.code] = (countsByCode[v.code] ?? 0) + 1;
  }

  return {
    ok: violations.length === 0,
    tick: state.tick,
    populationAlive: aliveSet.size,
    populationDead: deadMap.size,
    nonMilLodCount,
    activeTransfersCount,
    droppedCargosCount,
    corpsesCount: corpses.length,
    violations,
    countsByCode,
  };
}

export function traceEntityCoherence(state: WorldState, npcId: string): EntityCoherenceTrace | null {
  const npc = state.subjects.find((s) => s.id === npcId);
  if (!npc) return null;
  const pe = state.physicalEconomy;
  let activePhysicalTask: string | null = null;
  let activeTransferId: string | null = null;
  if (pe) {
    const tr = pe.transfers.find((t) => t.carrierNpcId === npc.id && t.status === 'in_transit');
    if (tr) activeTransferId = tr.id;
    const tt = pe.treeTasks.find((t) => t.assignedNpcId === npc.id && t.status === 'in_progress');
    const st = pe.stoneTasks.find((t) => t.assignedNpcId === npc.id && t.status === 'in_progress');
    const ft = pe.farmTasks.find((t) => t.assignedNpcId === npc.id && (t.status === 'pending' || t.status === 'in_progress'));
    const ht = pe.harvestTasks.find((t) => t.assignedNpcId === npc.id && t.status === 'in_progress');
    if (tt) activePhysicalTask = `tree:${tt.id}`;
    else if (st) activePhysicalTask = `stone:${st.id}`;
    else if (ft) activePhysicalTask = `farm:${ft.id}`;
    else if (ht) activePhysicalTask = `harvest:${ht.id}`;
  }
  const se = ensureSettlementEconomy(state);
  const inv = se.inventories[npc.id];
  const packTotal =
    (npc.pack?.grain ?? 0) + (npc.pack?.timber ?? 0) + (npc.pack?.stone ?? 0) + (npc.pack?.water ?? 0);
  return {
    npcId: npc.id,
    name: npc.name,
    alive: npc.alive,
    pos: { x: Number(npc.pos.x.toFixed(1)), z: Number(npc.pos.z.toFixed(1)) },
    rzxMode: npc.rzx?.mode ?? 'unknown',
    intent: npc.rzx?.sharedIntent?.actionKind ?? 'idle',
    cognitionLod: npc.cognitionLod ?? 'full',
    activePhysicalTask,
    activeTransferId,
    packTotal: Number(packTotal.toFixed(2)),
    inventoryItemCount: inv?.items.length ?? 0,
    liveAnim: resolveNpcLiveAnimState(state, npc),
    hasCorpseRecord: Boolean(state.corpses?.some((c) => c.characterId === npc.id)),
  };
}
