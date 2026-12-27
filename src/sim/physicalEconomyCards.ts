/**
 * 21 Physical Resource Action Cards (9 Agriculture, 6 Timber, 6 Stone).
 *
 * CRITICAL INVARIANT:
 * None of these cards grant resources directly out of thin air.
 * Every card discovers a real site, creates a real field/quarry, or assigns a real
 * physical task (FarmWorkTask / HarvestTask / TreeHarvestTask / StoneHarvestTask).
 * Cards carry NO unconditional category bonus — they compete neutrally alongside
 * all universal everyday cards inside `evaluateUnifiedNpcCardScore`.
 */

import { hashString } from './rzx';
import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type NpcActionCardDefinition,
  type ResonantTokenId,
  type RZXCardProfile,
  type RzxMode,
  type RzxOperator,
  type SettlementHub,
  type Subject,
  type WorldState,
} from './types';
import {
  boostNpcActivePhysicalTask,
  createFieldForHub,
  createPhysicalTaskForNpc,
  discoverNearestResourceForHub,
  ensurePhysicalEconomy,
} from './physicalEconomy';

function unitNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const clamp01 = (v: number): number => Math.max(0.02, Math.min(0.98, Number(v.toFixed(3))));

interface PhysicalCardSpec {
  id: string;
  code: number;
  actionKey: string;
  name: string;
  description: string;
  intent: string;
  domain: 'agri' | 'timber' | 'stone';
  risk: number;
  energyCost: number;
  cooldownTicks: number;
  memeTag: string;
}

const PHYSICAL_CARD_SPECS: PhysicalCardSpec[] = [
  // --- Agriculture (9) ---
  { id: 'phys-agri-find-site', code: 901, actionKey: 'agri_find_site', name: 'Осмотреть земли под пашню', description: 'Разведать влажность, почву и пригодность ближайшего участка для нового поля.', intent: 'scout-field-site', domain: 'agri', risk: 0.08, energyCost: 0.06, cooldownTicks: 38, memeTag: 'field_scouting' },
  { id: 'phys-agri-create-field', code: 902, actionKey: 'agri_create_field', name: 'Разметить новое поле', description: 'Закрепить границы нового поля с отдельными участками посева.', intent: 'create-field', domain: 'agri', risk: 0.12, energyCost: 0.1, cooldownTicks: 64, memeTag: 'field_layout' },
  { id: 'phys-agri-clear-land', code: 903, actionKey: 'agri_clear_land', name: 'Расчистить делянку под пашню', description: 'Вырубить поросль и расчистить участок перед вспашкой.', intent: 'clear-land', domain: 'agri', risk: 0.16, energyCost: 0.12, cooldownTicks: 42, memeTag: 'land_clearing' },
  { id: 'phys-agri-till-soil', code: 904, actionKey: 'agri_till_soil', name: 'Вспахать участок поля', description: 'Подготовить почву на участке для будущего сева.', intent: 'till', domain: 'agri', risk: 0.08, energyCost: 0.1, cooldownTicks: 34, memeTag: 'soil_tilling' },
  { id: 'phys-agri-sow-crop', code: 905, actionKey: 'agri_sow_crop', name: 'Засеять подготовленную полосу', description: 'Посеять подходящую к биому культуру на вспаханный участок.', intent: 'sow', domain: 'agri', risk: 0.06, energyCost: 0.08, cooldownTicks: 34, memeTag: 'sowing' },
  { id: 'phys-agri-tend-crop', code: 906, actionKey: 'agri_tend_crop', name: 'Прополоть и полить посевы', description: 'Снизить сорняки и удержать влагу на растущих участках.', intent: 'tend', domain: 'agri', risk: 0.05, energyCost: 0.08, cooldownTicks: 28, memeTag: 'crop_tending' },
  { id: 'phys-agri-harvest-crop', code: 907, actionKey: 'agri_harvest_crop', name: 'Снять созревший урожай', description: 'Создать физическую задачу жатвы с конкретного созревшего участка.', intent: 'harvest', domain: 'agri', risk: 0.08, energyCost: 0.11, cooldownTicks: 26, memeTag: 'harvesting' },
  { id: 'phys-agri-transport-harvest', code: 908, actionKey: 'agri_transport_harvest', name: 'Ускорить вывоз зерна в амбар', description: 'Помочь физическому переносу собранного урожая на склад.', intent: 'transport-grain', domain: 'agri', risk: 0.07, energyCost: 0.09, cooldownTicks: 30, memeTag: 'grain_haul' },
  { id: 'phys-agri-expand-farmland', code: 909, actionKey: 'agri_expand_farmland', name: 'Расширить пахотный клин', description: 'Добавить новое поле рядом с поселением при пригодной почве.', intent: 'expand', domain: 'agri', risk: 0.14, energyCost: 0.12, cooldownTicks: 76, memeTag: 'farm_expansion' },

  // --- Timber (6) ---
  { id: 'phys-timber-discover', code: 910, actionKey: 'timber_discover', name: 'Разведать лесной массив', description: 'Найти неразведанную рощу с живыми деревьями.', intent: 'discover-forest', domain: 'timber', risk: 0.12, energyCost: 0.08, cooldownTicks: 44, memeTag: 'forest_scout' },
  { id: 'phys-timber-select-tree', code: 911, actionKey: 'timber_select_tree', name: 'Отметить дерево для валки', description: 'Выбрать конкретное зрелое дерево в известной роще.', intent: 'select-tree', domain: 'timber', risk: 0.08, energyCost: 0.06, cooldownTicks: 30, memeTag: 'tree_marking' },
  { id: 'phys-timber-fell-tree', code: 912, actionKey: 'timber_fell_tree', name: 'Срубить отмеченное дерево', description: 'Выполнить физическую валку дерева с уменьшением запаса леса.', intent: 'fell-timber', domain: 'timber', risk: 0.2, energyCost: 0.12, cooldownTicks: 32, memeTag: 'logging' },
  { id: 'phys-timber-process', code: 913, actionKey: 'timber_process', name: 'Раскряжевать брёвна', description: 'Продвинуть заготовку древесины из срубленных стволов.', intent: 'process-timber', domain: 'timber', risk: 0.1, energyCost: 0.09, cooldownTicks: 34, memeTag: 'timber_mill' },
  { id: 'phys-timber-transport', code: 914, actionKey: 'timber_transport', name: 'Доставить лес на склад', description: 'Ускорить физическую перевозку древесины в поселение.', intent: 'transport-timber', domain: 'timber', risk: 0.1, energyCost: 0.1, cooldownTicks: 30, memeTag: 'timber_haul' },
  { id: 'phys-timber-reforest', code: 915, actionKey: 'timber_reforest', name: 'Высадить саженцы на вырубке', description: 'Запустить долгосрочное восстановление вырубленных деревьев.', intent: 'reforest', domain: 'timber', risk: 0.05, energyCost: 0.08, cooldownTicks: 60, memeTag: 'reforestation' },

  // --- Stone (6) ---
  { id: 'phys-stone-discover', code: 916, actionKey: 'stone_discover', name: 'Разведать каменный выход', description: 'Отыскать новую залежь камня в окрестностях поселения.', intent: 'discover-stone', domain: 'stone', risk: 0.12, energyCost: 0.08, cooldownTicks: 46, memeTag: 'stone_scout' },
  { id: 'phys-stone-open-quarry', code: 917, actionKey: 'stone_open_quarry', name: 'Закложить каменный карьер', description: 'Открыть физический карьер на известной залежи камня.', intent: 'open-quarry', domain: 'stone', risk: 0.18, energyCost: 0.14, cooldownTicks: 80, memeTag: 'quarry_opening' },
  { id: 'phys-stone-extract', code: 918, actionKey: 'stone_extract', name: 'Выломать породу в карьере', description: 'Начать добычу камня с конкретного неистощённого блока.', intent: 'quarry-stone', domain: 'stone', risk: 0.22, energyCost: 0.13, cooldownTicks: 34, memeTag: 'stone_mining' },
  { id: 'phys-stone-dress', code: 919, actionKey: 'stone_dress', name: 'Обтесать добытый камень', description: 'Обработать породу в карьере для строительного применения.', intent: 'dress-stone', domain: 'stone', risk: 0.12, energyCost: 0.1, cooldownTicks: 36, memeTag: 'stone_dressing' },
  { id: 'phys-stone-transport', code: 920, actionKey: 'stone_transport', name: 'Перевезти камень на склад', description: 'Продвинуть физический обоз с камнем к поселению.', intent: 'transport-stone', domain: 'stone', risk: 0.12, energyCost: 0.11, cooldownTicks: 32, memeTag: 'stone_haul' },
  { id: 'phys-stone-abandon-quarry', code: 921, actionKey: 'stone_abandon_quarry', name: 'Закрыть истощённый карьер', description: 'Пометить исчерпанный карьер как заброшенный и переключиться на поиск.', intent: 'abandon-quarry', domain: 'stone', risk: 0.05, energyCost: 0.05, cooldownTicks: 64, memeTag: 'quarry_closure' },
];

function buildProfile(spec: PhysicalCardSpec): RZXCardProfile {
  const h = hashString(`phys:${spec.id}:${spec.code}`);
  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, idx) => {
    const base = tok === 'προλεκτικη-κοινοτητα-υφης' ? 0.62 : tok === 'μεταδιαλεκτικος-συναισθητικος-συντονισμος' ? 0.48 : 0.3;
    tokenAffinity[tok] = clamp01(base + (unitNoise(h + idx * 17.3) - 0.5) * 0.28);
  });
  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((mode, idx) => {
    modeAffinity[mode] = clamp01(0.4 + (unitNoise(h * 1.3 + idx * 23.1) - 0.5) * 0.3);
  });
  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, idx) => {
    const bonus = op === 'SEED' ? 0.18 : 0;
    operatorAffinity[op] = clamp01(0.36 + bonus + (unitNoise(h * 1.7 + idx * 29.7) - 0.5) * 0.28);
  });
  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: 0.08,
    rarity: spec.intent === 'open-quarry' || spec.intent === 'create-field' ? 0.58 : 0.32,
    ambiguity: 0.12,
    enforcementComplexity: clamp01(0.18 + spec.risk * 0.45),
    institutionalLoad: 0.18,
    socialDisruption: 0.08,
    reversibility: clamp01(1 - spec.risk * 0.5),
  };
}

export const PHYSICAL_ECONOMY_NPC_CARDS: NpcActionCardDefinition[] = PHYSICAL_CARD_SPECS.map((spec) => ({
  id: spec.id,
  code: spec.code,
  name: spec.name,
  category: 'craft',
  description: spec.description,
  actionIntent: spec.intent,
  rzxProfile: buildProfile(spec),
  energyCost: spec.energyCost,
  grainCost: 0,
  risk: spec.risk,
  disruption: 0.06,
  worldEffect: 'physical-resource',
  directEffects: [spec.description],
  secondaryEffects: ['Физически изменяет объекты и задачи в экономике мира без начисления из воздуха.'],
  memeTag: spec.memeTag,
  combinableTags: [spec.domain, 'labor', 'resource'],
  cooldownTicks: spec.cooldownTicks,
  boosterActionKey: spec.actionKey,
  scope: 'settlement',
  authorityReq: 'any',
  durationType: 'timed',
  durationTicks: 18,
  physicalProcesses: ['discovery', 'labor', 'depletion', 'transfer'],
  possibleDeviations: ['истощение источника', 'неподходящая почва', 'усталость работника'],
  failureConditions: ['источник отсутствует', 'нет доступного участка'],
  feedbackEffects: ['обновляет состояние полей/деревьев/камней и статистику задач'],
  relatedEntities: ['hub'],
  causalDependencies: ['локальные физические ресурсы'],
}));

/**
 * Execute a physical resource card — NEVER grants resources directly!
 */
export function executePhysicalResourceCard(
  state: WorldState,
  card: NpcActionCardDefinition,
  actor: Subject,
  hub: SettlementHub,
): { outcome: 'completed' | 'blocked'; note: string } {
  const pe = ensurePhysicalEconomy(state);
  const key = card.boosterActionKey ?? '';

  if (key === 'agri_find_site') {
    const r = discoverNearestResourceForHub(state, hub, 'field_site');
    return { outcome: r.found ? 'completed' : 'blocked', note: r.note };
  }
  if (key === 'agri_create_field' || key === 'agri_expand_farmland') {
    const r = createFieldForHub(state, hub);
    return { outcome: r.ok ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'agri_clear_land') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'clear-land');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'agri_till_soil') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'till');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'agri_sow_crop') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'sow');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'agri_tend_crop') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'tend');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'agri_harvest_crop') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'forage');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'agri_transport_harvest') {
    const tr = pe.transfers.find((t) => t.hubId === hub.id && t.material === 'grain' && t.status === 'in_transit');
    if (tr) {
      tr.progress = Math.min(0.99, tr.progress + 0.35);
      return { outcome: 'completed', note: 'Ускорена доставка зерна в амбар' };
    }
    const ok = boostNpcActivePhysicalTask(state, actor, hub, 0.2);
    return { outcome: ok ? 'completed' : 'blocked', note: ok ? 'Помощь в полевых работах' : 'Нет активного вывоза зерна' };
  }
  if (key === 'timber_discover') {
    const r = discoverNearestResourceForHub(state, hub, 'forest', 340);
    return { outcome: r.found ? 'completed' : 'blocked', note: r.note };
  }
  if (key === 'timber_select_tree' || key === 'timber_fell_tree' || key === 'timber_process') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'fell-timber');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'timber_transport') {
    const tr = pe.transfers.find((t) => t.hubId === hub.id && t.material === 'timber' && t.status === 'in_transit');
    if (tr) {
      tr.progress = Math.min(0.99, tr.progress + 0.35);
      return { outcome: 'completed', note: 'Ускорена перевозка леса на склад' };
    }
    return { outcome: 'blocked', note: 'Нет активного обоза с древесиной' };
  }
  if (key === 'timber_reforest') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'reforest');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'stone_discover') {
    const r = discoverNearestResourceForHub(state, hub, 'stone', 360);
    return { outcome: r.found ? 'completed' : 'blocked', note: r.note };
  }
  if (key === 'stone_open_quarry') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'open-quarry');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'stone_extract') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'quarry-stone');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'stone_dress') {
    const r = createPhysicalTaskForNpc(state, actor, hub, 'dress-stone');
    return { outcome: r.created ? 'completed' : 'blocked', note: r.reason };
  }
  if (key === 'stone_transport') {
    const tr = pe.transfers.find((t) => t.hubId === hub.id && t.material === 'stone' && t.status === 'in_transit');
    if (tr) {
      tr.progress = Math.min(0.99, tr.progress + 0.35);
      return { outcome: 'completed', note: 'Ускорена перевозка камня на склад' };
    }
    return { outcome: 'blocked', note: 'Нет активного обоза с камнем' };
  }
  if (key === 'stone_abandon_quarry') {
    const dep = pe.quarries.find((q) => q.hubId === hub.id && q.status === 'depleted');
    if (dep) {
      dep.status = 'abandoned';
      dep.abandonedTick = state.tick;
      pe.telemetry.quarriesAbandoned += 1;
      return { outcome: 'completed', note: `Истощённый карьер «${dep.name}» закрыт` };
    }
    return { outcome: 'blocked', note: 'Нет истощённых карьеров для закрытия' };
  }

  return { outcome: 'blocked', note: 'Неизвестная ресурсная карточка' };
}
