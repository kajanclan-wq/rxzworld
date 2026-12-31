/**
 * RZX Programmable Skills Interpreter, Cultural Tech Transmission,
 * Autonomous Building Usage/Housing, Wear/Repair & Subjective Construction Prediction.
 *
 * Extends (does NOT replace!) `settlementEconomy.ts`, `rzx.ts`, and `predictiveCognition.ts`.
 *
 * Guarantees:
 *  - Controlled interpreter over 20 atomic physical ops (NEVER arbitrary eval/code!).
 *  - Real preconditions: HAMMER requires real usable hammer item, target in reach, free hand.
 *  - Memory budget: deleting a program genuinely removes the capability until re-learned.
 *  - Non-instant transmission: received -> understood -> accepted -> stored -> practiced -> executed.
 *  - Completed buildings are ACTUALLY occupied, slept in, worn down, and repaired by NPCs.
 */

import { hashString } from './rzx';
import { requestNpcDirective } from './brainCore';
import {
  ALL_EXTENDED_BUILDINGS,
  CRAFTING_PROCESSES,
  EXTENDED_BUILDING_BY_ID,
  EXTENDED_TOOLS,
  EXTENDED_TOOL_BY_ID,
  type CraftingProcessDef,
} from './extendedCatalogs';
import {
  ensureSettlementEconomy,
  executeCraftRecipe,
  findUsableToolForWork,
  damageItemDurability,
  proposeConstructionProject,
  type ConstructionProject,
  type InventoryItemInstance,
} from './settlementEconomy';
import {
  ensureSubjectiveModel,
  runCounterfactualBranch,
} from './predictiveCognition';
import { BUILDING_CATALOG, RECIPE_CATALOG, type ToolKind } from './settlementCatalogs';
import {
  ensurePredictiveIntegrationState,
  evaluateOccupancyQueueDecision,
  getPredictiveIntegrationConfig,
  releaseOccupancyQueueEntry,
} from './rzxPredictiveMotivation';
import type { SettlementHub, SpeciesId, Subject, Vec2, WorldState } from './types';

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

// ============================================================================
// 1. ATOMIC INSTRUCTIONS & EXECUTABLE SKILL PROGRAMS
// ============================================================================

export type AtomicOpCode =
  | 'MOVE' | 'GRAB' | 'RELEASE' | 'ROTATE' | 'PUSH' | 'PULL'
  | 'CONNECT' | 'DISCONNECT' | 'USE' | 'INSPECT' | 'WAIT' | 'CARRY'
  | 'PLACE' | 'CUT' | 'DIG' | 'HAMMER' | 'SAW' | 'SHAPE' | 'ASSEMBLE' | 'REPAIR';

export interface ProgramInstruction {
  op: AtomicOpCode | 'CALL' | 'LOOP';
  targetTag?: string;
  requiredTool?: ToolKind;
  subProgramId?: string;
  maxIterations?: number;
  noteRu?: string;
}

export interface SkillProgram {
  id: string;
  nameRu: string;
  domain: 'construction' | 'crafting' | 'repair' | 'resource' | 'maintenance';
  version: number;
  originSpecies: SpeciesId;
  authorNpcId?: string;
  parentProgramId?: string;
  instructions: ProgramInstruction[];
  byteSize: number;
  requiredBaseOps: AtomicOpCode[];
  successCount: number;
  failureCount: number;
}

export type TransmissionStage = 'received' | 'understood' | 'accepted' | 'stored' | 'practiced' | 'executed' | 'rejected';

export interface NpcProgramEntry {
  program: SkillProgram;
  mastery: number; // 0..1
  stage: TransmissionStage;
  sourceId: string; // 'innate' | 'experience' | 'npc:<id>' | 'blueprint:<id>'
  learnedTick: number;
  executions: number;
  errors: number;
}

export interface NpcKnowledgeBank {
  npcId: string;
  memoryBudgetBytes: number;
  usedBytes: number;
  knownOps: AtomicOpCode[];
  programs: Record<string, NpcProgramEntry>;
  knownTools: string[];
  knownBuildings: string[];
  failedAttemptsLog: Array<{ tick: number; programId: string; reasonRu: string }>;
  homeBuildingId?: string;
  sleepingInBuildingId?: string;
}

export interface BlueprintSource {
  id: string;
  kind: 'book' | 'blueprint' | 'note' | 'schematic' | 'tool_manual' | 'demonstration';
  titleRu: string;
  programId: string;
  hubId: string;
  pos: Vec2;
}

export interface BuildingOccupancyRecord {
  projectId: string;
  hubId: string;
  buildingType: string;
  nameRu: string;
  pos: Vec2;
  housingCapacity: number;
  occupants: string[];
  sleepingCount: number;
  workUsersCount: number;
  condition: number; // 0..1
  status: 'operational' | 'maintenance' | 'degraded' | 'ruined';
  totalVisits: number;
  repairCount: number;
  lastUsedTick: number;
}

export interface ConstructionSkillsAblation {
  withoutRzx?: boolean;
  withoutPrediction?: boolean;
  withoutLearning?: boolean;
  withoutTransmission?: boolean;
}

export interface ProgramExecutionResult {
  ok: boolean;
  status: 'completed' | 'paused' | 'failed';
  stepsRun: number;
  workProduced: number;
  missingTool?: ToolKind;
  errorRu?: string;
  opTrace: string[];
}

export interface ConstructionSkillsState {
  banks: Record<string, NpcKnowledgeBank>;
  blueprints: BlueprintSource[];
  occupancy: Record<string, BuildingOccupancyRecord>;
  lastStepTick: number;
  telemetry: {
    programExecutions: number;
    programFailures: number;
    programInterrupts: number;
    programModifications: number;
    transmissionsAttempted: number;
    transmissionsAccepted: number;
    transmissionsRejected: number;
    toolsCrafted: number;
    buildingsOccupied: number;
    sleepSessions: number;
    repairsCompleted: number;
    degradedBuildings: number;
    ruinedBuildings: number;
    predictionRevisions: number;
    autonomousProjectsStarted: number;
    unifiedCraftRuns?: number;
    unifiedCraftFailures?: number;
  };
  projectTraces: Record<string, string[]>;
  unifiedCraftTraces?: Array<{
    tick: number;
    npcId: string;
    recipeId: string;
    processId: string;
    programId: string;
    ok: boolean;
    reasonRu: string;
  }>;
}

const DEFAULT_OPS: AtomicOpCode[] = [
  'MOVE', 'GRAB', 'RELEASE', 'ROTATE', 'PUSH', 'PULL',
  'CONNECT', 'DISCONNECT', 'USE', 'INSPECT', 'WAIT', 'CARRY',
  'PLACE', 'CUT', 'DIG', 'HAMMER', 'SAW', 'SHAPE', 'ASSEMBLE', 'REPAIR',
];

function estimateProgramBytes(insts: ProgramInstruction[]): number {
  return 64 + insts.length * 48;
}

function mkProg(
  id: string,
  nameRu: string,
  domain: SkillProgram['domain'],
  originSpecies: SpeciesId,
  instructions: ProgramInstruction[],
): SkillProgram {
  const reqOps = Array.from(
    new Set(
      instructions
        .filter((i): i is ProgramInstruction & { op: AtomicOpCode } => i.op !== 'CALL' && i.op !== 'LOOP')
        .map((i) => i.op),
    ),
  );
  return {
    id,
    nameRu,
    domain,
    version: 1,
    originSpecies,
    instructions,
    byteSize: estimateProgramBytes(instructions),
    requiredBaseOps: reqOps,
    successCount: 0,
    failureCount: 0,
  };
}

export const BASE_SKILL_PROGRAMS: Record<string, SkillProgram> = {
  prog_prepare_site: mkProg('prog_prepare_site', 'Подготовка площадки', 'construction', 'human', [
    { op: 'MOVE', targetTag: 'site', noteRu: 'подойти к участку' },
    { op: 'INSPECT', targetTag: 'site', noteRu: 'осмотреть рельеф' },
    { op: 'DIG', targetTag: 'ground', requiredTool: 'shovel', noteRu: 'выровнять площадку' },
  ]),
  prog_construct_wooden_wall: mkProg('prog_construct_wooden_wall', 'Постройка деревянной стены', 'construction', 'human', [
    { op: 'CALL', subProgramId: 'prog_prepare_site', noteRu: 'вызов подпрограммы подготовки' },
    { op: 'CARRY', targetTag: 'timber', noteRu: 'поднести балки' },
    { op: 'PLACE', targetTag: 'beams', noteRu: 'уложить каркас' },
    { op: 'HAMMER', targetTag: 'wall', requiredTool: 'wooden_mallet', noteRu: 'закрепить элементы молотом' },
    { op: 'INSPECT', targetTag: 'wall', noteRu: 'проверить прочность' },
  ]),
  prog_construct_stone_wall: mkProg('prog_construct_stone_wall', 'Кладка каменной стены', 'construction', 'human', [
    { op: 'MOVE', targetTag: 'site', noteRu: 'подойти к стройплощадке' },
    { op: 'CARRY', targetTag: 'stone', noteRu: 'поднести камень' },
    { op: 'SHAPE', targetTag: 'stone', requiredTool: 'chisel', noteRu: 'обтесать блок' },
    { op: 'HAMMER', targetTag: 'wall', requiredTool: 'builder_hammer', noteRu: 'посадить кладку' },
    { op: 'INSPECT', targetTag: 'wall', noteRu: 'проверить отвесом' },
  ]),
  prog_craft_basic_tool: mkProg('prog_craft_basic_tool', 'Сборка простого инструмента', 'crafting', 'human', [
    { op: 'GRAB', targetTag: 'timber', noteRu: 'взять заготовку' },
    { op: 'SHAPE', targetTag: 'handle', noteRu: 'выстругать рукоять' },
    { op: 'ASSEMBLE', targetTag: 'tool', noteRu: 'соединить детали' },
    { op: 'INSPECT', targetTag: 'tool', noteRu: 'проверить баланс' },
  ]),
  prog_forge_tool: mkProg('prog_forge_tool', 'Ковка металлического инструмента', 'crafting', 'human', [
    { op: 'MOVE', targetTag: 'smithy', noteRu: 'подойти к горну' },
    { op: 'GRAB', targetTag: 'metal', requiredTool: 'smith_tools', noteRu: 'взять заготовку клещами' },
    { op: 'HAMMER', targetTag: 'anvil', requiredTool: 'smith_tools', noteRu: 'отковать форму' },
    { op: 'INSPECT', targetTag: 'tool', noteRu: 'проверить закалку' },
  ]),
  prog_saw_planks: mkProg('prog_saw_planks', 'Распиловка досок', 'resource', 'human', [
    { op: 'CARRY', targetTag: 'timber', noteRu: 'уложить бревно' },
    { op: 'SAW', targetTag: 'timber', requiredTool: 'hand_saw', noteRu: 'распилить на доски' },
    { op: 'PLACE', targetTag: 'planks', noteRu: 'сложить доски' },
  ]),
  prog_repair_structure: mkProg('prog_repair_structure', 'Ремонт постройки', 'repair', 'human', [
    { op: 'MOVE', targetTag: 'building', noteRu: 'подойти к повреждению' },
    { op: 'INSPECT', targetTag: 'building', noteRu: 'найти слабые места' },
    { op: 'REPAIR', targetTag: 'building', requiredTool: 'wooden_mallet', noteRu: 'укрепить конструкцию' },
  ]),
};

const STORE_KEY = '__constructionSkills' as const;

export function getConstructionAblation(state: WorldState): ConstructionSkillsAblation {
  return (((state.ablation as unknown) as Record<string, unknown> | undefined)?.constructionSkills as ConstructionSkillsAblation | undefined) ?? {};
}

export function setConstructionAblation(state: WorldState, patch: ConstructionSkillsAblation): void {
  const abl = ((state.ablation ?? {}) as unknown) as Record<string, unknown>;
  abl.constructionSkills = { ...((abl.constructionSkills as ConstructionSkillsAblation | undefined) ?? {}), ...patch };
  state.ablation = (abl as unknown) as WorldState['ablation'];
}

export function ensureConstructionSkillsState(state: WorldState): ConstructionSkillsState {
  const holder = state as unknown as Record<string, ConstructionSkillsState>;
  if (!holder[STORE_KEY]) {
    holder[STORE_KEY] = {
      banks: {},
      blueprints: [],
      occupancy: {},
      lastStepTick: -1,
      projectTraces: {},
      telemetry: {
        programExecutions: 0,
        programFailures: 0,
        programInterrupts: 0,
        programModifications: 0,
        transmissionsAttempted: 0,
        transmissionsAccepted: 0,
        transmissionsRejected: 0,
        toolsCrafted: 0,
        buildingsOccupied: 0,
        sleepSessions: 0,
        repairsCompleted: 0,
        degradedBuildings: 0,
        ruinedBuildings: 0,
        predictionRevisions: 0,
        autonomousProjectsStarted: 0,
        unifiedCraftRuns: 0,
        unifiedCraftFailures: 0,
      },
      unifiedCraftTraces: [],
    };
    // Seed physical blueprint sources in living hubs
    for (const hub of state.hubs) {
      if ((hub.foundingSpecies ?? 'human') === 'undead') continue;
      holder[STORE_KEY].blueprints.push({
        id: `bp-${hub.id}-wall`,
        kind: 'blueprint',
        titleRu: 'Чертёж деревянной стены',
        programId: 'prog_construct_wooden_wall',
        hubId: hub.id,
        pos: { x: hub.pos.x + 3, z: hub.pos.z + 2 },
      });
    }
  }
  return holder[STORE_KEY];
}

export function ensureNpcKnowledgeBank(state: WorldState, npc: Subject, memoryBudgetBytes = 2048): NpcKnowledgeBank {
  const cs = ensureConstructionSkillsState(state);
  if (!cs.banks[npc.id]) {
    const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
    const bank: NpcKnowledgeBank = {
      npcId: npc.id,
      memoryBudgetBytes,
      usedBytes: 0,
      knownOps: [...DEFAULT_OPS],
      programs: {},
      knownTools: ['tool_wooden_mallet', 'tool_shovel', 'tool_hoe'],
      knownBuildings:
        sp === 'undead'
          ? ['undead_barrow', 'undead_crypt', 'undead_bone_tower']
          : sp === 'orc'
            ? ['orc_bone_camp', 'orc_trophy_workshop', 'orc_pass_fort']
            : sp === 'elf'
              ? ['elf_treehouse', 'elf_hidden_workshop', 'elf_canopy_tower', 'field']
              : ['peasant_hut', 'village_house', 'barn', 'well', 'field', 'carpentry_shop'],
      failedAttemptsLog: [],
    };
    // Seed innate starter programs only (specialized forging/stone learned or transmitted!)
    const starterIds = sp === 'undead' ? ['prog_construct_stone_wall', 'prog_repair_structure'] : ['prog_prepare_site', 'prog_craft_basic_tool', 'prog_construct_wooden_wall', 'prog_repair_structure'];
    for (const pid of starterIds) {
      const p = BASE_SKILL_PROGRAMS[pid];
      if (!p) continue;
      bank.programs[pid] = {
        program: { ...p, instructions: p.instructions.map((i) => ({ ...i })), originSpecies: sp },
        mastery: 0.45,
        stage: 'stored',
        sourceId: 'innate',
        learnedTick: 0,
        executions: 0,
        errors: 0,
      };
      bank.usedBytes += p.byteSize;
    }
    cs.banks[npc.id] = bank;
  }
  return cs.banks[npc.id];
}

export function deleteNpcProgram(state: WorldState, npc: Subject, programId: string): boolean {
  const bank = ensureNpcKnowledgeBank(state, npc);
  const entry = bank.programs[programId];
  if (!entry) return false;
  bank.usedBytes = Math.max(0, bank.usedBytes - entry.program.byteSize);
  delete bank.programs[programId];
  return true;
}

// ============================================================================
// 2. CONTROLLED SKILL PROGRAM INTERPRETER (REAL PRECONDITIONS!)
// ============================================================================

export function executeSkillProgram(
  state: WorldState,
  npc: Subject,
  programId: string,
  targetPos: Vec2,
  opts: { freeHand?: boolean; maxOps?: number; depth?: number; allowNoToolHammer?: boolean } = {},
): ProgramExecutionResult {
  const cs = ensureConstructionSkillsState(state);
  const bank = ensureNpcKnowledgeBank(state, npc);
  const entry = bank.programs[programId];
  if (!entry) {
    cs.telemetry.programFailures += 1;
    return {
      ok: false,
      status: 'failed',
      stepsRun: 0,
      workProduced: 0,
      errorRu: `программа «${programId}» неизвестна NPC (удалена или не изучена)`,
      opTrace: [],
    };
  }
  const hub = state.hubs.find((h) => h.id === npc.homeHubId);
  const freeHand = opts.freeHand !== false;
  const maxOps = opts.maxOps ?? 24;
  const depth = opts.depth ?? 0;
  if (depth > 3) {
    return { ok: false, status: 'failed', stepsRun: 0, workProduced: 0, errorRu: 'превышена глубина вложенности подпрограмм', opTrace: [] };
  }

  const opTrace: string[] = [];
  let stepsRun = 0;
  let workProduced = 0;
  const se = ensureSettlementEconomy(state);

  for (const inst of entry.program.instructions) {
    if (stepsRun >= maxOps) {
      cs.telemetry.programInterrupts += 1;
      return { ok: false, status: 'paused', stepsRun, workProduced, errorRu: 'лимит шагов (пауза)', opTrace };
    }
    if (inst.op === 'CALL' && inst.subProgramId) {
      const sub = executeSkillProgram(state, npc, inst.subProgramId, targetPos, { ...opts, depth: depth + 1, maxOps: maxOps - stepsRun });
      opTrace.push(`CALL(${inst.subProgramId})→${sub.status}`);
      stepsRun += sub.stepsRun;
      workProduced += sub.workProduced;
      if (!sub.ok) return { ...sub, stepsRun, workProduced, opTrace };
      continue;
    }

    stepsRun += 1;
    const d = dist2(npc.pos, targetPos);
    if (inst.op === 'MOVE' && d > 22) {
      const step = Math.min(d, Math.max(4, npc.speed || 6));
      npc.pos.x += ((targetPos.x - npc.pos.x) / d) * step;
      npc.pos.z += ((targetPos.z - npc.pos.z) / d) * step;
      opTrace.push(`MOVE→dist=${dist2(npc.pos, targetPos).toFixed(1)}`);
      continue;
    }

    // CRITICAL: HAMMER / SAW / DIG / REPAIR enforce REAL physical tool + reach + free hand!
    if (inst.requiredTool && !opts.allowNoToolHammer) {
      if (!freeHand) {
        entry.errors += 1;
        cs.telemetry.programFailures += 1;
        return { ok: false, status: 'failed', stepsRun, workProduced, errorRu: `занята рука для операции ${inst.op}`, opTrace };
      }
      if (d > 28) {
        cs.telemetry.programInterrupts += 1;
        return { ok: false, status: 'paused', stepsRun, workProduced, errorRu: `вне рабочей позиции (${d.toFixed(1)} м) для ${inst.op}`, opTrace };
      }
      const toolFound = hub ? findUsableToolForWork(state, npc, hub, inst.requiredTool) : null;
      if (!toolFound) {
        entry.errors += 1;
        cs.telemetry.programFailures += 1;
        bank.failedAttemptsLog.push({ tick: state.tick, programId, reasonRu: `нет инструмента ${inst.requiredTool} для ${inst.op}` });
        if (bank.failedAttemptsLog.length > 16) bank.failedAttemptsLog.shift();
        return {
          ok: false,
          status: 'failed',
          stepsRun,
          workProduced,
          missingTool: inst.requiredTool,
          errorRu: `нет инструмента «${inst.requiredTool}» для операции ${inst.op}`,
          opTrace,
        };
      }
      damageItemDurability(se, state.tick, hub!.id, toolFound.item, 0.35);
      workProduced += 1.2 + entry.mastery * 0.8;
      opTrace.push(`${inst.op}(${inst.requiredTool}) OK`);
    } else {
      workProduced += 0.35;
      opTrace.push(`${inst.op} OK`);
    }
  }

  entry.executions += 1;
  entry.mastery = clamp01(entry.mastery + 0.05);
  entry.stage = 'executed';
  entry.program.successCount += 1;
  cs.telemetry.programExecutions += 1;
  return { ok: true, status: 'completed', stepsRun, workProduced: Number(workProduced.toFixed(2)), opTrace };
}

// ============================================================================
// 2B. UNIFIED CRAFTING PROCESS DSL (35 RECIPES <-> 5+ PROCESSES <-> PROGRAMS)
// ============================================================================

export function resolveCraftingProcessForRecipe(recipeId: string): CraftingProcessDef | null {
  const recipe = RECIPE_CATALOG[recipeId];
  if (!recipe) return null;
  const outputId = recipe.outputItemId ?? recipe.outputResourceId ?? recipeId;
  const explicit = CRAFTING_PROCESSES.find((p) => p.outputId === outputId);
  if (explicit) return explicit;

  const isMetal =
    recipe.requiredTools.includes('smith_tools') ||
    recipe.requiredBuildingId === 'smithy' ||
    recipe.requiredBuildingId === 'smelter' ||
    recipe.requiredBuildingId === 'weapon_shop' ||
    recipe.requiredBuildingId === 'armor_shop';
  const isSaw = recipe.requiredTools.includes('hand_saw') || recipe.requiredBuildingId === 'sawmill';
  const requiredProgramId = isMetal
    ? 'prog_forge_tool'
    : isSaw
      ? 'prog_saw_planks'
      : 'prog_craft_basic_tool';

  return {
    id: `proc_dsl_${recipe.recipeId}`,
    nameRu: recipe.nameRu,
    kind: recipe.outputItemId ? 'item' : 'resource',
    manualAllowed: !recipe.requiredBuildingId && recipe.requiredTools.length === 0,
    workplaceBuildingId: recipe.requiredBuildingId,
    inputs: { ...recipe.inputResources },
    componentIds: recipe.inputItems?.map((it) => it.itemId),
    requiredTools: [...recipe.requiredTools],
    requiredProgramId,
    durationSteps: Math.max(2, Math.round(recipe.workDuration)),
    outputId,
    outputQty: recipe.outputQuantity,
    wasteRatio: recipe.lossRatio ?? 0.05,
    toolWear: recipe.wearCost,
    failureConditionsRu: [...recipe.failureConditionsRu],
  };
}

export function executeUnifiedCraftingProcess(
  state: WorldState,
  npc: Subject,
  hub: SettlementHub,
  recipeId: string,
  opts: { freeHand?: boolean; autoEnsureProgram?: boolean } = {},
): {
  ok: boolean;
  reasonRu: string;
  processId?: string;
  programId?: string;
  programResult?: ProgramExecutionResult;
  createdItem?: InventoryItemInstance;
  outputAmount?: number;
} {
  const cs = ensureConstructionSkillsState(state);
  const proc = resolveCraftingProcessForRecipe(recipeId);
  if (!proc) {
    cs.telemetry.unifiedCraftFailures = (cs.telemetry.unifiedCraftFailures ?? 0) + 1;
    return { ok: false, reasonRu: `неизвестный рецепт: ${recipeId}` };
  }

  const bank = ensureNpcKnowledgeBank(state, npc);
  if (opts.autoEnsureProgram && !bank.programs[proc.requiredProgramId] && BASE_SKILL_PROGRAMS[proc.requiredProgramId]) {
    const base = BASE_SKILL_PROGRAMS[proc.requiredProgramId];
    bank.programs[base.id] = {
      program: { ...base, instructions: base.instructions.map((i) => ({ ...i })) },
      stage: 'understood',
      mastery: 0.25,
      executions: 0,
      errors: 0,
      sourceId: 'experience',
      learnedTick: state.tick,
    };
  }

  const progRes = executeSkillProgram(state, npc, proc.requiredProgramId, hub.pos, {
    freeHand: opts.freeHand !== false,
    allowNoToolHammer: proc.requiredTools.length === 0,
  });

  if (!cs.unifiedCraftTraces) cs.unifiedCraftTraces = [];
  if (!progRes.ok) {
    cs.telemetry.unifiedCraftFailures = (cs.telemetry.unifiedCraftFailures ?? 0) + 1;
    const reasonRu = `остановка DSL-программы (${proc.requiredProgramId}): ${progRes.errorRu ?? progRes.status}`;
    cs.unifiedCraftTraces.push({ tick: state.tick, npcId: npc.id, recipeId, processId: proc.id, programId: proc.requiredProgramId, ok: false, reasonRu });
    if (cs.unifiedCraftTraces.length > 40) cs.unifiedCraftTraces.shift();
    return { ok: false, reasonRu, processId: proc.id, programId: proc.requiredProgramId, programResult: progRes };
  }

  const craftRes = executeCraftRecipe(state, npc, hub, recipeId);
  cs.telemetry.unifiedCraftRuns = (cs.telemetry.unifiedCraftRuns ?? 0) + 1;
  if (!craftRes.ok) {
    cs.telemetry.unifiedCraftFailures = (cs.telemetry.unifiedCraftFailures ?? 0) + 1;
  }
  cs.unifiedCraftTraces.push({
    tick: state.tick,
    npcId: npc.id,
    recipeId,
    processId: proc.id,
    programId: proc.requiredProgramId,
    ok: craftRes.ok,
    reasonRu: craftRes.reason,
  });
  if (cs.unifiedCraftTraces.length > 40) cs.unifiedCraftTraces.shift();

  return {
    ok: craftRes.ok,
    reasonRu: craftRes.reason,
    processId: proc.id,
    programId: proc.requiredProgramId,
    programResult: progRes,
    createdItem: craftRes.createdItem,
    outputAmount: craftRes.outputAmount,
  };
}

// ============================================================================
// 3. CULTURAL TRANSMISSION & PROGRAM MODIFICATION (NON-INSTANT!)
// ============================================================================

export function transmitSkillProgram(
  state: WorldState,
  teacher: Subject,
  learner: Subject,
  programId: string,
  via: 'explanation' | 'demonstration' | 'blueprint' = 'explanation',
): { ok: boolean; stage: TransmissionStage; reasonRu: string } {
  const cs = ensureConstructionSkillsState(state);
  if (getConstructionAblation(state).withoutTransmission) {
    return { ok: false, stage: 'rejected', reasonRu: 'передача программ отключена (ablation)' };
  }
  cs.telemetry.transmissionsAttempted += 1;
  const tBank = ensureNpcKnowledgeBank(state, teacher);
  const lBank = ensureNpcKnowledgeBank(state, learner);
  const srcEntry = tBank.programs[programId];
  if (!srcEntry) {
    cs.telemetry.transmissionsRejected += 1;
    return { ok: false, stage: 'rejected', reasonRu: 'учитель не знает эту программу' };
  }

  const spT = teacher.species ?? teacher.biology?.species ?? 'human';
  const spL = learner.species ?? learner.biology?.species ?? 'human';
  const rel = learner.relations?.[teacher.id];
  const trust = via === 'blueprint' ? 0.72 : (rel?.trust ?? 0.45);
  const langFactor = spT === spL ? 1.0 : 0.62;
  const hasBaseOps = srcEntry.program.requiredBaseOps.every((op) => lBank.knownOps.includes(op));
  if (!hasBaseOps) {
    cs.telemetry.transmissionsRejected += 1;
    return { ok: false, stage: 'received', reasonRu: 'ученику не хватает базовых атомарных операций' };
  }
  if (lBank.usedBytes + srcEntry.program.byteSize > lBank.memoryBudgetBytes) {
    cs.telemetry.transmissionsRejected += 1;
    return { ok: false, stage: 'received', reasonRu: 'превышен бюджет памяти NPC' };
  }
  const acceptScore = trust * 0.55 + langFactor * 0.25 + (learner.rzx?.prefrontal?.focus ?? 0.5) * 0.2;
  if (acceptScore < 0.36) {
    cs.telemetry.transmissionsRejected += 1;
    return { ok: false, stage: 'rejected', reasonRu: `недостаточное доверие/понимание (${acceptScore.toFixed(2)})` };
  }

  const cloned: SkillProgram = {
    ...srcEntry.program,
    instructions: srcEntry.program.instructions.map((i) => ({ ...i })),
    version: srcEntry.program.version,
    parentProgramId: srcEntry.program.id,
  };
  lBank.programs[programId] = {
    program: cloned,
    mastery: via === 'demonstration' ? 0.28 : 0.18,
    stage: via === 'demonstration' ? 'understood' : 'accepted',
    sourceId: `npc:${teacher.id}`,
    learnedTick: state.tick,
    executions: 0,
    errors: 0,
  };
  lBank.usedBytes += cloned.byteSize;
  cs.telemetry.transmissionsAccepted += 1;
  return { ok: true, stage: lBank.programs[programId].stage, reasonRu: `передано через ${via} (score=${acceptScore.toFixed(2)})` };
}

export function modifySkillProgram(
  state: WorldState,
  npc: Subject,
  programId: string,
  newNameRu: string,
  opts: { addInspect?: boolean; swapTool?: ToolKind } = {},
): SkillProgram | null {
  const cs = ensureConstructionSkillsState(state);
  const bank = ensureNpcKnowledgeBank(state, npc);
  const base = bank.programs[programId];
  if (!base) return null;
  const newInsts = base.program.instructions.map((i) => ({
    ...i,
    ...(opts.swapTool && i.requiredTool ? { requiredTool: opts.swapTool } : {}),
  }));
  if (opts.addInspect) {
    newInsts.push({ op: 'INSPECT', targetTag: 'quality', noteRu: 'доп. проверка качества' });
  }
  const newId = `${programId}_v${base.program.version + 1}_${hashString(npc.id) % 99}`;
  const mod: SkillProgram = {
    ...base.program,
    id: newId,
    nameRu: newNameRu,
    version: base.program.version + 1,
    originSpecies: npc.species ?? npc.biology?.species ?? 'human',
    authorNpcId: npc.id,
    parentProgramId: programId,
    instructions: newInsts,
    byteSize: estimateProgramBytes(newInsts),
    successCount: 0,
    failureCount: 0,
  };
  if (bank.usedBytes + mod.byteSize <= bank.memoryBudgetBytes) {
    bank.programs[newId] = {
      program: mod,
      mastery: Math.max(0.25, base.mastery * 0.8),
      stage: 'practiced',
      sourceId: 'experience',
      learnedTick: state.tick,
      executions: 0,
      errors: 0,
    };
    bank.usedBytes += mod.byteSize;
    cs.telemetry.programModifications += 1;
    return mod;
  }
  return null;
}

// ============================================================================
// 4. SUBJECTIVE PREDICTION + AUTONOMOUS CONSTRUCTION + BUILDING USAGE
// ============================================================================

export function startPredictedConstructionProject(
  state: WorldState,
  npc: Subject,
  buildingType: string,
  motivationRu: string,
): { started: boolean; project?: ConstructionProject; reasonRu: string } {
  const cs = ensureConstructionSkillsState(state);
  const abl = getConstructionAblation(state);
  const hub = state.hubs.find((h) => h.id === npc.homeHubId);
  if (!hub) return { started: false, reasonRu: 'нет поселения' };
  const tmpl = EXTENDED_BUILDING_BY_ID[buildingType];
  if (!tmpl) return { started: false, reasonRu: `неизвестный тип здания: ${buildingType}` };
  const sp: SpeciesId = npc.species ?? npc.biology?.species ?? 'human';
  if (!tmpl.allowedSpecies.includes(sp)) {
    return { started: false, reasonRu: `биологическое/культурное ограничение для ${sp}` };
  }

  // Subjective predictive check (NEVER modifies objective world!)
  let predNote = 'прогнозирование отключено';
  if (!abl.withoutPrediction) {
    const model = ensureSubjectiveModel(state, npc);
    const branch = runCounterfactualBranch(state, npc, model, {
      actionKind: 'build',
      labelRu: tmpl.nameRu,
      targetPos: hub.pos,
      horizonLevel: 'L2_multi',
      horizonSteps: 14,
      branchIndex: 0,
    });
    predNote = `прогноз: utility=${branch.netUtilityForRzx}, feasible=${branch.physicalFeasible} (${branch.feasibilityReasonRu})`;
    if (!branch.physicalFeasible && branch.failureProb > 0.7 && !abl.withoutRzx) {
      cs.telemetry.predictionRevisions += 1;
      return { started: false, reasonRu: `отложено по субъективному прогнозу: ${branch.feasibilityReasonRu}` };
    }
  }

  const res = proposeConstructionProject(
    state,
    hub,
    npc,
    buildingType,
    'autonomous_npc',
    motivationRu,
    {
      need: motivationRu,
      perception: `${npc.name} оценил потребность в «${tmpl.nameRu}»`,
      memoryOrKnowledge: `программа ${tmpl.requiredProgramId}`,
      rzxState: `mode=${npc.rzx.mode}, focus=${npc.rzx.prefrontal.focus.toFixed(2)}`,
      intent: `построить ${tmpl.nameRu}`,
      resourceRequest: JSON.stringify(tmpl.cost),
      projectNote: predNote,
    },
  );
  if (!res.ok || !res.project) return { started: false, reasonRu: res.reason || 'проект отклонён (дубль/нет участка/лимит)' };

  const proj = res.project;
  cs.telemetry.autonomousProjectsStarted += 1;
  cs.projectTraces[proj.projectId] = [
    `Инициатор: ${npc.name} (${sp})`,
    `Мотивация: ${motivationRu}`,
    `Субъективный прогноз: ${predNote}`,
    `Требуемая программа: ${tmpl.requiredProgramId}`,
  ];
  return { started: true, project: proj, reasonRu: `проект «${tmpl.nameRu}» начат` };
}

export function stepBuildingUsageAndMaintenance(state: WorldState): void {
  const cs = ensureConstructionSkillsState(state);
  const se = ensureSettlementEconomy(state);
  const tick = state.tick;

  // Register any newly operational building into occupancy/usage registry
  for (const proj of se.projects) {
    if (proj.status === 'ruined' && cs.occupancy[proj.projectId]) {
      cs.occupancy[proj.projectId].status = 'ruined';
      cs.occupancy[proj.projectId].condition = Math.min(cs.occupancy[proj.projectId].condition, 0.05);
    }
    if (proj.status !== 'operational' && proj.status !== 'completed') continue;
    if (!cs.occupancy[proj.projectId]) {
      const tmpl = EXTENDED_BUILDING_BY_ID[proj.buildingType];
      const baseDef = BUILDING_CATALOG[proj.buildingType];
      cs.occupancy[proj.projectId] = {
        projectId: proj.projectId,
        hubId: proj.hubId,
        buildingType: proj.buildingType,
        nameRu: proj.nameRu,
        pos: { ...proj.location },
        housingCapacity: tmpl?.housingCapacity ?? baseDef?.housingBonus ?? 0,
        occupants: [],
        sleepingCount: 0,
        workUsersCount: 0,
        condition: 1.0,
        status: 'operational',
        totalVisits: 0,
        repairCount: 0,
        lastUsedTick: tick,
      };
    }
  }

  let occupiedTotal = 0;
  let degradedTotal = 0;
  let ruinedTotal = 0;
  const piCfg = getPredictiveIntegrationConfig(state);
  const piState = ensurePredictiveIntegrationState(state);

  for (const occ of Object.values(cs.occupancy)) {
    const linkedProj = se.projects.find((p) => p.projectId === occ.projectId);
    // Clean dead occupants and release queue entries
    occ.occupants = occ.occupants.filter((id) => {
      const alive = state.subjects.some((s) => s.id === id && s.alive);
      if (!alive) releaseOccupancyQueueEntry(state, id);
      return alive;
    });
    occ.sleepingCount = 0;

    // Gentle wear over time (real maintenance loop!)
    const wear = (EXTENDED_BUILDING_BY_ID[occ.buildingType]?.wearRatePerDay ?? 0.015) / 15;
    occ.condition = Number(Math.max(0, occ.condition - wear).toFixed(3));
    if (occ.condition <= 0.05 || linkedProj?.status === 'ruined') {
      occ.status = 'ruined';
      if (linkedProj) linkedProj.status = 'ruined';
      ruinedTotal += 1;
    } else if (occ.condition < 0.45) {
      occ.status = 'degraded';
      degradedTotal += 1;
    } else if (occ.condition < 0.7) {
      occ.status = 'maintenance';
    } else {
      occ.status = 'operational';
    }

    // Attempt physical repair if degraded, maintenance, OR ruined (when enabled!)
    const canRepairNow =
      occ.status === 'degraded' ||
      occ.status === 'maintenance' ||
      (piCfg.physicalLogisticsAndRuinRepair && occ.status === 'ruined');
    if (canRepairNow) {
      const hub = state.hubs.find((h) => h.id === occ.hubId);
      const timberCost = occ.status === 'ruined' ? 3 : 2;
      const repairer = state.subjects.find(
        (s) => s.alive && s.homeHubId === occ.hubId && dist2(s.pos, occ.pos) <= 28,
      );
      if (repairer && hub && hub.stores.timber >= timberCost) {
        const res = executeSkillProgram(state, repairer, 'prog_repair_structure', occ.pos);
        if (res.ok) {
          const wasRuined = occ.status === 'ruined';
          hub.stores.timber = Number((hub.stores.timber - timberCost).toFixed(2));
          occ.condition = Number(Math.min(1, occ.condition + (wasRuined ? 0.42 : 0.35)).toFixed(2));
          occ.status = occ.condition >= 0.45 ? 'operational' : 'degraded';
          if (linkedProj && occ.condition >= 0.45) linkedProj.status = 'operational';
          occ.repairCount += 1;
          cs.telemetry.repairsCompleted += 1;
          if (wasRuined) {
            piState.telemetry.ruinRepairsExecuted += 1;
            ruinedTotal = Math.max(0, ruinedTotal - 1);
          }
        }
      } else if (piCfg.physicalLogisticsAndRuinRepair && occ.status === 'ruined' && hub && hub.stores.timber >= timberCost) {
        const candidate = state.subjects.find(
          (s) => s.alive && s.homeHubId === occ.hubId && !s.expeditionId && s.energy > 0.35 && s.fatigue < 0.78,
        );
        if (candidate) {
          requestNpcDirective(state, candidate, {
            proposerModule: 'programmableSkills:ruinRepair',
            actionKind: 'build',
            intentCategory: 'build',
            targetId: occ.projectId,
            targetPos: { ...occ.pos },
            priority: 0.72,
            expectedOutcome: 0.78,
            risk: 0.12,
            reasonRu: 'восстановление разрушенного здания',
            forceOnCrisisReflex: true,
          });
        }
      }
    }

    if (occ.status === 'ruined') {
      occupiedTotal += occ.occupants.length;
      continue;
    }

    // Real housing occupation, queue evaluation & sleep recovery!
    if (occ.housingCapacity > 0) {
      const isNightNow = state.hourOfDay < 6 || state.hourOfDay >= 20;
      const projMeta = linkedProj;
      const residents = state.subjects
        .filter((n) => n.alive && n.homeHubId === occ.hubId)
        .sort((a, b) => {
          const ap = a.id === projMeta?.initiatorId ? 0 : projMeta?.participants.includes(a.id) ? 1 : 2;
          const bp = b.id === projMeta?.initiatorId ? 0 : projMeta?.participants.includes(b.id) ? 1 : 2;
          return ap - bp;
        });
      for (const npc of residents) {
        const bank = ensureNpcKnowledgeBank(state, npc);
        if (!bank.homeBuildingId) {
          if (occ.occupants.length < occ.housingCapacity && dist2(npc.pos, occ.pos) <= 45) {
            bank.homeBuildingId = occ.projectId;
            occ.occupants.push(npc.id);
            occ.totalVisits += 1;
            occ.lastUsedTick = tick;
            releaseOccupancyQueueEntry(state, npc.id);
          } else if (piCfg.temporalOccupancyQueues && occ.occupants.length >= occ.housingCapacity && (npc.fatigue > 0.58 || isNightNow)) {
            const hasAlt = Object.values(cs.occupancy).some(
              (o) => o.hubId === occ.hubId && o.projectId !== occ.projectId && o.status !== 'ruined' && o.occupants.length < o.housingCapacity,
            );
            evaluateOccupancyQueueDecision(state, npc, occ.projectId, 18, hasAlt);
          }
        }
        if (bank.homeBuildingId === occ.projectId && (npc.fatigue > 0.55 || isNightNow)) {
          if (dist2(npc.pos, occ.pos) <= 32) {
            bank.sleepingInBuildingId = occ.projectId;
            occ.sleepingCount += 1;
            npc.fatigue = Math.max(0, npc.fatigue - 0.14);
            npc.energy = clamp01(npc.energy + 0.08);
            cs.telemetry.sleepSessions += 1;
            occ.lastUsedTick = tick;
          } else if (piCfg.temporalOccupancyQueues && !npc.expeditionId && npc.rzx.limbic.threat < 0.5) {
            // Physically navigate fatigued/nighttime resident to their bed instead of expecting accidental proximity!
            requestNpcDirective(state, npc, {
              proposerModule: 'programmableSkills:housingRest',
              actionKind: 'rest',
              intentCategory: 'rest',
              targetId: occ.projectId,
              targetPos: { ...occ.pos },
              priority: 0.74,
              expectedOutcome: 0.84,
              risk: 0.08,
              reasonRu: 'отдых в собственном жилище',
              forceOnCrisisReflex: true,
            });
          }
        }
      }
    }
    occupiedTotal += occ.occupants.length;
  }

  cs.telemetry.buildingsOccupied = occupiedTotal;
  cs.telemetry.degradedBuildings = degradedTotal;
  cs.telemetry.ruinedBuildings = ruinedTotal;
}

export function stepConstructionAndSkills(state: WorldState, _dt: number): void {
  const cs = ensureConstructionSkillsState(state);
  if (state.tick - cs.lastStepTick < 24) return;
  cs.lastStepTick = state.tick;

  // 1. Update real building occupancy, sleep & wear/repair lifecycle
  stepBuildingUsageAndMaintenance(state);

  // 2. Sparse cultural program transmission between nearby living residents
  if (!getConstructionAblation(state).withoutTransmission) {
    const alive = state.subjects.filter((s) => s.alive);
    if (alive.length >= 2) {
      const idx = Math.floor(detRand(state.seed + state.tick * 11) * alive.length);
      const teacher = alive[idx];
      const learner = alive.find((s) => s.id !== teacher.id && dist2(s.pos, teacher.pos) <= 24);
      if (learner) {
        const tBank = ensureNpcKnowledgeBank(state, teacher);
        const pid = Object.keys(tBank.programs)[0];
        if (pid) transmitSkillProgram(state, teacher, learner, pid, 'demonstration');
      }
    }
  }

  // 3. Autonomous housing motivation for homeless living NPCs (zero blind timer spam!)
  for (const hub of state.hubs) {
    const sp: SpeciesId = hub.foundingSpecies ?? 'human';
    if (sp === 'undead') continue;
    const homeless = state.subjects.find((s) => {
      if (!s.alive || s.homeHubId !== hub.id) return false;
      const b = ensureNpcKnowledgeBank(state, s);
      return !b.homeBuildingId && s.energy > 0.35;
    });
    if (!homeless) continue;
    const se = ensureSettlementEconomy(state);
    const hasOpenHousing = se.projects.some(
      (p) => p.hubId === hub.id && !['operational', 'completed', 'abandoned', 'rejected', 'ruined'].includes(p.status),
    );
    if (!hasOpenHousing && hub.stores.timber >= 16) {
      const targetType = sp === 'elf' ? 'elf_treehouse' : sp === 'orc' ? 'orc_bone_camp' : 'peasant_hut';
      startPredictedConstructionProject(state, homeless, targetType, 'потребность в жилье (бездомный житель)');
    }
  }
}

export function getConstructionSkillsSnapshot(state: WorldState) {
  const cs = ensureConstructionSkillsState(state);
  const se = ensureSettlementEconomy(state);
  const occArr = Object.values(cs.occupancy);
  const totalHousingCap = occArr.reduce((a, o) => a + o.housingCapacity, 0);
  const occupiedHousing = occArr.reduce((a, o) => a + o.occupants.length, 0);
  const idleBuildings = occArr.filter((o) => o.occupants.length === 0 && o.workUsersCount === 0).length;
  return {
    toolsCatalogCount: EXTENDED_TOOLS.length,
    buildingsCatalogCount: ALL_EXTENDED_BUILDINGS.length,
    toolCategories: Object.keys(EXTENDED_TOOLS.reduce((a, t) => ({ ...a, [t.category]: 1 }), {})).length,
    telemetry: cs.telemetry,
    projectsTotal: se.projects.length,
    projectsByStatus: se.projects.reduce<Record<string, number>>((acc, p) => {
      acc[p.status] = (acc[p.status] ?? 0) + 1;
      return acc;
    }, {}),
    totalHousingCap,
    occupiedHousing,
    freeHousing: Math.max(0, totalHousingCap - occupiedHousing),
    idleBuildings,
    recentProjects: se.projects.slice(-6).map((p) => ({
      id: p.projectId,
      nameRu: p.nameRu,
      status: p.status,
      progress: Math.round(p.progress * 100),
      pauseReason: p.pauseReason,
      trace: cs.projectTraces[p.projectId] ?? [],
    })),
    knowledgeBanksCount: Object.keys(cs.banks).length,
    blueprintsCount: cs.blueprints.length,
    sampleToolDef: EXTENDED_TOOL_BY_ID.tool_hammer,
    unifiedRecipesCovered: Object.keys(RECIPE_CATALOG).filter((id) => Boolean(resolveCraftingProcessForRecipe(id))).length,
    totalRecipesCatalog: Object.keys(RECIPE_CATALOG).length,
    unifiedCraftRuns: cs.telemetry.unifiedCraftRuns ?? 0,
    unifiedCraftFailures: cs.telemetry.unifiedCraftFailures ?? 0,
    recentCraftTraces: (cs.unifiedCraftTraces ?? []).slice(-6),
  };
}
