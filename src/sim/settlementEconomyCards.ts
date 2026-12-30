/**
 * Settlement Economy, Construction, Crafting, Tools & Equipment RZX Action Cards (§10).
 *
 * All cards participate neutrally inside `evaluateUnifiedNpcCardScore` (zero category bias)
 * and mutate real inventories, crafting queues, construction projects, or access requests —
 * NEVER spawning buildings, tools, weapons, or resources out of thin air.
 */

import { hashString } from './rzx';
import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type NpcActionCardDefinition,
  type NpcActionCategory,
  type ResonantTokenId,
  type RZXCardProfile,
  type RzxMode,
  type RzxOperator,
  type SettlementHub,
  type Subject,
  type WorldState,
} from './types';
import {
  chooseAutonomousBuildingProposal,
  computeSettlementNeeds,
  equipItemFromInventory,
  getSettlementEconomy,
  proposeConstructionProject,
  repairItem,
  withdrawFromSettlementToNpc,
} from './settlementEconomy';
import { executeUnifiedCraftingProcess } from './programmableSkills';
import { BUILDING_CATALOG } from './settlementCatalogs';

function unitNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const clamp01 = (v: number): number => Math.max(0.02, Math.min(0.98, Number(v.toFixed(3))));

interface EcoCardSpec {
  id: string;
  code: number;
  actionKey: string;
  name: string;
  category: NpcActionCategory;
  description: string;
  buildingType?: string;
  recipeId?: string;
  risk: number;
  energyCost: number;
  cooldownTicks: number;
  memeTag: string;
}

const SETTLEMENT_CARD_SPECS: EcoCardSpec[] = [
  // 10.1 Needs & Organization (6)
  { id: 'settle-note-hunger', code: 931, actionKey: 'note_hunger', name: 'Обратить внимание на нехватку пищи', category: 'social', description: 'Оценить реальные запасы и предложить подходящее решение.', risk: 0.06, energyCost: 0.05, cooldownTicks: 36, memeTag: 'food_concern' },
  { id: 'settle-propose-build', code: 932, actionKey: 'propose_build', name: 'Предложить строительство здания', category: 'initiatives', description: 'Инициировать строительный проект по текущим потребностям или приказу правителя.', risk: 0.1, energyCost: 0.08, cooldownTicks: 48, memeTag: 'construction_init' },
  { id: 'settle-support-project', code: 933, actionKey: 'support_project', name: 'Поддержать чужой строительный проект', category: 'social', description: 'Присоединиться к активной стройке поселения как участник.', risk: 0.06, energyCost: 0.09, cooldownTicks: 34, memeTag: 'coop_building' },
  { id: 'settle-request-materials', code: 934, actionKey: 'request_materials', name: 'Запросить материалы со склада', category: 'social', description: 'Запросить дерево или камень с учётом прав доступа и доверия.', risk: 0.08, energyCost: 0.05, cooldownTicks: 30, memeTag: 'storage_request' },
  { id: 'settle-contest-project', code: 935, actionKey: 'contest_project', name: 'Оспорить распределение ресурсов', category: 'competition', description: 'Вступить в спор за приоритет строительства и запасов.', risk: 0.22, energyCost: 0.08, cooldownTicks: 54, memeTag: 'resource_dispute' },
  { id: 'settle-teach-recipe', code: 936, actionKey: 'teach_recipe', name: 'Обучить соседа ремеслу', category: 'memes', description: 'Передать известный рецепт другому жителю поселения.', risk: 0.04, energyCost: 0.07, cooldownTicks: 60, memeTag: 'recipe_teaching' },

  // 10.2 Agriculture & Food Chain (7)
  { id: 'settle-build-field', code: 937, actionKey: 'build_building', buildingType: 'field', name: 'Предложить новое поле', category: 'initiatives', description: 'Создать проект дополнительного поля (10 дерева).', risk: 0.08, energyCost: 0.08, cooldownTicks: 60, memeTag: 'build_field' },
  { id: 'settle-build-granary', code: 938, actionKey: 'build_building', buildingType: 'granary', name: 'Построить амбар для зерна', category: 'initiatives', description: 'Создать проект амбара для увеличения складской вместимости.', risk: 0.08, energyCost: 0.09, cooldownTicks: 70, memeTag: 'build_granary' },
  { id: 'settle-build-mill', code: 939, actionKey: 'build_building', buildingType: 'mill', name: 'Построить мельницу', category: 'initiatives', description: 'Переработка сырого зерна в муку с повышением питательности.', risk: 0.1, energyCost: 0.1, cooldownTicks: 80, memeTag: 'build_mill' },
  { id: 'settle-mill-flour', code: 940, actionKey: 'craft', recipeId: 'proc_flour', name: 'Смолоть зерно в муку', category: 'craft', description: 'Физически переработать зерно на мельнице.', risk: 0.05, energyCost: 0.09, cooldownTicks: 28, memeTag: 'milling' },
  { id: 'settle-build-bakery', code: 941, actionKey: 'build_building', buildingType: 'bakery', name: 'Построить пекарню', category: 'initiatives', description: 'Производство хлеба из муки и топлива.', risk: 0.1, energyCost: 0.1, cooldownTicks: 78, memeTag: 'build_bakery' },
  { id: 'settle-bake-bread', code: 942, actionKey: 'craft', recipeId: 'proc_bread', name: 'Испечь хлеб в пекарне', category: 'craft', description: 'Превратить муку и топливо в готовую пищу.', risk: 0.06, energyCost: 0.09, cooldownTicks: 28, memeTag: 'baking' },
  { id: 'settle-build-canteen', code: 943, actionKey: 'build_building', buildingType: 'canteen', name: 'Построить столовую', category: 'initiatives', description: 'Увеличить пропускную способность питания населения.', risk: 0.1, energyCost: 0.1, cooldownTicks: 82, memeTag: 'build_canteen' },

  // 10.3 Material Production (6)
  { id: 'settle-build-sawmill', code: 944, actionKey: 'build_building', buildingType: 'sawmill', name: 'Построить лесопилку', category: 'initiatives', description: 'Обработка древесины в строительные доски.', risk: 0.1, energyCost: 0.1, cooldownTicks: 76, memeTag: 'build_sawmill' },
  { id: 'settle-saw-planks', code: 945, actionKey: 'craft', recipeId: 'proc_planks', name: 'Распилить брёвна на доски', category: 'craft', description: 'Производство досок на лесопилке с износом пилы.', risk: 0.08, energyCost: 0.1, cooldownTicks: 30, memeTag: 'sawing' },
  { id: 'settle-build-kiln', code: 946, actionKey: 'build_building', buildingType: 'charcoal_kiln', name: 'Построить угольную печь', category: 'initiatives', description: 'Производство топлива из дерева.', risk: 0.1, energyCost: 0.1, cooldownTicks: 74, memeTag: 'build_kiln' },
  { id: 'settle-make-charcoal', code: 947, actionKey: 'craft', recipeId: 'proc_charcoal', name: 'Выжечь партию угля', category: 'craft', description: 'Получить топливо из дерева.', risk: 0.08, energyCost: 0.1, cooldownTicks: 32, memeTag: 'charcoal' },
  { id: 'settle-build-stone-shop', code: 948, actionKey: 'build_building', buildingType: 'stone_workshop', name: 'Построить мастерскую камня', category: 'initiatives', description: 'Обработка необработанного камня в блоки.', risk: 0.12, energyCost: 0.1, cooldownTicks: 82, memeTag: 'build_stone_shop' },
  { id: 'settle-build-warehouse', code: 949, actionKey: 'build_building', buildingType: 'warehouse', name: 'Расширить складские помещения', category: 'initiatives', description: 'Увеличить общую вместимость хранилищ поселения.', risk: 0.08, energyCost: 0.09, cooldownTicks: 74, memeTag: 'build_warehouse' },

  // 10.4 Tools, Crafting & Equipment (7)
  { id: 'settle-build-workshop', code: 950, actionKey: 'build_building', buildingType: 'primitive_workshop', name: 'Построить примитивную мастерскую', category: 'initiatives', description: 'Открыть изготовление базовых инструментов.', risk: 0.08, energyCost: 0.09, cooldownTicks: 70, memeTag: 'build_workshop' },
  { id: 'settle-craft-mallet', code: 951, actionKey: 'craft', recipeId: 'craft_wooden_mallet', name: 'Собрать деревянный молоток', category: 'craft', description: 'Изготовить реальный молоток из дерева и камня.', risk: 0.06, energyCost: 0.09, cooldownTicks: 36, memeTag: 'craft_mallet' },
  { id: 'settle-craft-axe', code: 952, actionKey: 'craft', recipeId: 'craft_axe', name: 'Выковать топор в кузнице', category: 'craft', description: 'Изготовить прочный топор из металла и дерева.', risk: 0.1, energyCost: 0.11, cooldownTicks: 44, memeTag: 'craft_axe' },
  { id: 'settle-craft-pickaxe', code: 953, actionKey: 'craft', recipeId: 'craft_pickaxe', name: 'Выковать кирку', category: 'craft', description: 'Изготовить кирку для добычи камня.', risk: 0.1, energyCost: 0.11, cooldownTicks: 44, memeTag: 'craft_pickaxe' },
  { id: 'settle-repair-tool', code: 954, actionKey: 'repair_tool', name: 'Отремонтировать инструмент', category: 'craft', description: 'Восстановить прочность изношенного предмета с расходом материалов.', risk: 0.05, energyCost: 0.08, cooldownTicks: 38, memeTag: 'repair_tool' },
  { id: 'settle-craft-spear', code: 955, actionKey: 'craft', recipeId: 'craft_wooden_spear', name: 'Изготовить копьё', category: 'craft', description: 'Сделать простое оружие из реальных материалов и экипировать.', risk: 0.12, energyCost: 0.1, cooldownTicks: 42, memeTag: 'craft_spear' },
  { id: 'settle-craft-sword', code: 956, actionKey: 'craft', recipeId: 'craft_iron_sword', name: 'Выковать железный меч', category: 'craft', description: 'Создать оружие в оружейной мастерской при наличии металла.', risk: 0.14, energyCost: 0.12, cooldownTicks: 58, memeTag: 'craft_sword' },

  // 10.5 Defense & Security (5)
  { id: 'settle-build-palisade', code: 957, actionKey: 'build_building', buildingType: 'palisade', name: 'Построить частокол', category: 'initiatives', description: 'Возвести простое деревянное укрепление вокруг поселения.', risk: 0.12, energyCost: 0.1, cooldownTicks: 70, memeTag: 'build_palisade' },
  { id: 'settle-build-watchtower', code: 958, actionKey: 'build_building', buildingType: 'watchtower', name: 'Построить сторожевую башню', category: 'initiatives', description: 'Усилить обзор и оборону поселения.', risk: 0.12, energyCost: 0.11, cooldownTicks: 78, memeTag: 'build_watchtower' },
  { id: 'settle-build-weapon-shop', code: 959, actionKey: 'build_building', buildingType: 'weapon_shop', name: 'Построить оружейную мастерскую', category: 'initiatives', description: 'Запустить производство реального оружия для жителей.', risk: 0.14, energyCost: 0.11, cooldownTicks: 84, memeTag: 'build_weapon_shop' },
  { id: 'settle-build-armor-shop', code: 960, actionKey: 'build_building', buildingType: 'armor_shop', name: 'Построить мастерскую брони', category: 'initiatives', description: 'Наладить производство защитной экипировки.', risk: 0.14, energyCost: 0.11, cooldownTicks: 84, memeTag: 'build_armor_shop' },
  { id: 'settle-equip-gear', code: 961, actionKey: 'equip_gear', name: 'Получить и надеть экипировку', category: 'social', description: 'Взять доступное оружие или доспех из инвентаря и экипировать.', risk: 0.08, energyCost: 0.04, cooldownTicks: 32, memeTag: 'equip_gear' },
];

function buildProfile(spec: EcoCardSpec): RZXCardProfile {
  const h = hashString(`settle:${spec.id}:${spec.code}`);
  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, idx) => {
    const base = tok === 'προλεκτικη-κοινοτητα-υφης' ? 0.56 : tok === 'μεταδιαλεκτικος-συναισθητικος-συντονισμος' ? 0.52 : 0.34;
    tokenAffinity[tok] = clamp01(base + (unitNoise(h + idx * 13.7) - 0.5) * 0.28);
  });
  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((m, idx) => {
    modeAffinity[m] = clamp01(0.4 + (unitNoise(h * 1.4 + idx * 19.3) - 0.5) * 0.3);
  });
  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, idx) => {
    operatorAffinity[op] = clamp01(0.38 + (op === 'SEED' ? 0.14 : 0) + (unitNoise(h * 1.8 + idx * 23.9) - 0.5) * 0.28);
  });
  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: 0.08,
    rarity: spec.buildingType ? 0.54 : 0.36,
    ambiguity: 0.14,
    enforcementComplexity: clamp01(0.2 + spec.risk * 0.4),
    institutionalLoad: spec.buildingType ? 0.3 : 0.16,
    socialDisruption: spec.actionKey === 'contest_project' ? 0.32 : 0.08,
    reversibility: 0.72,
  };
}

export const SETTLEMENT_ECONOMY_NPC_CARDS: NpcActionCardDefinition[] = SETTLEMENT_CARD_SPECS.map((spec) => ({
  id: spec.id,
  code: spec.code,
  name: spec.name,
  category: spec.category,
  description: spec.description,
  actionIntent: spec.actionKey,
  rzxProfile: buildProfile(spec),
  energyCost: spec.energyCost,
  grainCost: 0,
  risk: spec.risk,
  disruption: spec.actionKey === 'contest_project' ? 0.24 : 0.06,
  worldEffect: 'settlement-economy',
  directEffects: [spec.description],
  secondaryEffects: ['Взаимодействует с инвентарями, складами, инструментами и строительными проектами.'],
  memeTag: spec.memeTag,
  combinableTags: ['settlement', 'economy', spec.buildingType ?? spec.recipeId ?? 'org'],
  cooldownTicks: spec.cooldownTicks,
  boosterActionKey: spec.id,
  scope: 'settlement',
  authorityReq: 'any',
  durationType: 'timed',
  durationTicks: 18,
  physicalProcesses: ['inventory', 'access_policy', 'construction', 'crafting'],
  possibleDeviations: ['нехватка материалов', 'отсутствие инструмента', 'отказ в доступе'],
  failureConditions: ['ресурсы исчерпаны', 'нет нужного здания', 'нет рецепта'],
  feedbackEffects: ['обновляет проекты, инвентари и материальный журнал'],
  relatedEntities: ['hub'],
  causalDependencies: ['локальная экономика поселения'],
}));

const SPEC_BY_ID = new Map(SETTLEMENT_CARD_SPECS.map((s) => [s.id, s]));

export function executeSettlementEconomyCard(
  state: WorldState,
  card: NpcActionCardDefinition,
  actor: Subject,
  hub: SettlementHub,
): { outcome: 'completed' | 'blocked'; note: string } {
  const se = getSettlementEconomy(state);
  const spec = SPEC_BY_ID.get(card.id);
  if (!spec) return { outcome: 'blocked', note: 'неизвестная карточка экономики' };

  if (spec.actionKey === 'note_hunger') {
    const needs = computeSettlementNeeds(state, hub);
    return {
      outcome: 'completed',
      note: `потребность в пище: ${Math.round(needs.foodUrgency * 100)}%, мельница: ${needs.missingMill ? 'нет' : 'есть'}`,
    };
  }

  if (spec.actionKey === 'propose_build') {
    const prop = chooseAutonomousBuildingProposal(state, actor, hub);
    if (!prop) return { outcome: 'blocked', note: 'нет актуальной потребности в новом здании' };
    const r = proposeConstructionProject(
      state,
      hub,
      actor,
      prop.buildingType,
      prop.orderId ? 'ruler_order' : 'autonomous_npc',
      prop.reason,
      {
        need: prop.reason,
        perception: `${actor.name} оценил состояние «${hub.name}»`,
        memoryOrKnowledge: 'каталог построек',
        rzxState: `mode=${actor.rzx.mode}`,
        cardId: card.id,
        intent: `построить ${BUILDING_CATALOG[prop.buildingType]?.nameRu}`,
        resourceRequest: JSON.stringify(BUILDING_CATALOG[prop.buildingType]?.cost ?? {}),
        projectNote: 'инициировано карточкой RZX',
      },
      prop.orderId,
    );
    return { outcome: r.ok ? 'completed' : 'blocked', note: r.reason };
  }

  if (spec.actionKey === 'build_building' && spec.buildingType) {
    const r = proposeConstructionProject(
      state,
      hub,
      actor,
      spec.buildingType,
      'autonomous_npc',
      spec.description,
      {
        need: spec.name,
        perception: `${actor.name} выбрал карточку «${spec.name}»`,
        memoryOrKnowledge: BUILDING_CATALOG[spec.buildingType]?.requiredKnowledge ?? 'basic',
        rzxState: `mode=${actor.rzx.mode}`,
        cardId: card.id,
        intent: `построить ${BUILDING_CATALOG[spec.buildingType]?.nameRu}`,
        resourceRequest: JSON.stringify(BUILDING_CATALOG[spec.buildingType]?.cost ?? {}),
        projectNote: 'создано через карточку',
      },
    );
    return { outcome: r.ok ? 'completed' : 'blocked', note: r.reason };
  }

  if (spec.actionKey === 'support_project') {
    const proj = se.projects.find((p) => p.hubId === hub.id && (p.status === 'planned' || p.status === 'construction' || p.status === 'resource_gathering'));
    if (!proj) return { outcome: 'blocked', note: 'нет активного проекта для поддержки' };
    if (!proj.participants.includes(actor.id)) proj.participants.push(actor.id);
    return { outcome: 'completed', note: `присоединился к проекту «${proj.nameRu}»` };
  }

  if (spec.actionKey === 'request_materials') {
    const r = withdrawFromSettlementToNpc(state, actor, hub, 'timber', 2);
    return { outcome: r.ok ? 'completed' : 'blocked', note: r.reason };
  }

  if (spec.actionKey === 'contest_project') {
    const proj = se.projects.find((p) => p.hubId === hub.id && (p.status === 'planned' || p.status === 'construction'));
    if (!proj) return { outcome: 'blocked', note: 'нет проектов для оспаривания' };
    proj.status = 'contested';
    se.telemetry.projectsContested += 1;
    return { outcome: 'completed', note: `оспорил приоритет «${proj.nameRu}»` };
  }

  if (spec.actionKey === 'teach_recipe') {
    const learner = state.subjects.find((s) => s.alive && s.homeHubId === hub.id && s.id !== actor.id);
    const teacherInv = se.inventories[actor.id];
    const learnerInv = learner ? se.inventories[learner.id] : undefined;
    if (!teacherInv || !learnerInv) return { outcome: 'blocked', note: 'нет ученика' };
    const newRec = teacherInv.knownRecipes.find((r) => !learnerInv.knownRecipes.includes(r));
    if (!newRec) return { outcome: 'blocked', note: 'все рецепты уже известны' };
    learnerInv.knownRecipes.push(newRec);
    return { outcome: 'completed', note: `обучил ${learner!.name} рецепту ${newRec}` };
  }

  if (spec.actionKey === 'craft' && spec.recipeId) {
    const r = executeUnifiedCraftingProcess(state, actor, hub, spec.recipeId, { autoEnsureProgram: true });
    if (r.ok && r.createdItem && (spec.recipeId === 'craft_wooden_spear' || spec.recipeId === 'craft_iron_sword')) {
      equipItemFromInventory(state, actor.id, r.createdItem.instanceId);
    }
    return { outcome: r.ok ? 'completed' : 'blocked', note: r.reasonRu };
  }

  if (spec.actionKey === 'repair_tool') {
    const inv = se.inventories[actor.id];
    const si = se.settlementInventories[hub.id];
    const worn =
      inv?.items.find((i) => i.durability < i.maxDurability * 0.7) ??
      si?.items.find((i) => i.durability < i.maxDurability * 0.7);
    if (!worn) return { outcome: 'blocked', note: 'нет изношенных инструментов' };
    const r = repairItem(state, hub, worn);
    return { outcome: r.ok ? 'completed' : 'blocked', note: r.reason };
  }

  if (spec.actionKey === 'equip_gear') {
    const inv = se.inventories[actor.id];
    const weapon = inv?.items.find((i) => i.durability > 0 && (i.itemId === 'wooden_spear' || i.itemId === 'iron_sword' || i.itemId === 'war_axe' || i.itemId === 'wooden_club' || i.itemId === 'axe'));
    if (!weapon) return { outcome: 'blocked', note: 'в личном инвентаре нет оружия' };
    const r = equipItemFromInventory(state, actor.id, weapon.instanceId);
    return { outcome: r.ok ? 'completed' : 'blocked', note: r.reason };
  }

  return { outcome: 'blocked', note: 'неподдерживаемое действие' };
}
