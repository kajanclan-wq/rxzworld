/**
 * Extended Physical Tools Catalog (7 categories, 42+ items),
 * Extended Buildings & Structures Catalog (70+ concrete types + faction ecology templates),
 * and Unified CraftingProcess Definitions.
 *
 * Extends (does NOT replace or duplicate) `src/sim/settlementCatalogs.ts`.
 */

import type { EconomyResourceId, ToolKind } from './settlementCatalogs';
import type { SpeciesId } from './types';

export type ExtendedToolCategory =
  | 'digging'
  | 'woodworking'
  | 'stonework'
  | 'construction'
  | 'metallurgy'
  | 'agriculture'
  | 'crafting_domestic';

export interface ExtendedToolDef {
  id: string;
  nameRu: string;
  category: ExtendedToolCategory;
  baseToolKind?: ToolKind; // bridges cleanly into settlementEconomy.findUsableToolForWork
  weight: number;
  maxDurability: number;
  material: 'wood' | 'stone' | 'iron' | 'leather' | 'bone' | 'cloth' | 'ceramic';
  craftInputs: Partial<Record<EconomyResourceId, number>>;
  requiresWorkplace?: string; // e.g. 'smithy' for metallic tools
  requiresProgramId: string;
  wearPerUse: number;
}

const mkTool = (
  id: string,
  nameRu: string,
  category: ExtendedToolCategory,
  material: ExtendedToolDef['material'],
  weight: number,
  maxDurability: number,
  craftInputs: Partial<Record<EconomyResourceId, number>>,
  opts: { baseToolKind?: ToolKind; requiresWorkplace?: string; requiresProgramId?: string; wearPerUse?: number } = {},
): ExtendedToolDef => ({
  id,
  nameRu,
  category,
  material,
  weight,
  maxDurability,
  craftInputs,
  baseToolKind: opts.baseToolKind,
  requiresWorkplace: opts.requiresWorkplace,
  requiresProgramId: opts.requiresProgramId ?? (opts.requiresWorkplace === 'smithy' ? 'prog_forge_tool' : 'prog_craft_basic_tool'),
  wearPerUse: opts.wearPerUse ?? 1.2,
});

export const EXTENDED_TOOLS: ExtendedToolDef[] = [
  // Земляные (5)
  mkTool('tool_shovel', 'Лопата', 'digging', 'wood', 2.0, 65, { timber: 2, stone: 1 }, { baseToolKind: 'shovel' }),
  mkTool('tool_pickaxe', 'Кирка', 'digging', 'iron', 2.8, 75, { timber: 1, metal: 1 }, { baseToolKind: 'pickaxe', requiresWorkplace: 'smithy' }),
  mkTool('tool_hoe', 'Мотыга', 'digging', 'wood', 1.8, 60, { timber: 2 }, { baseToolKind: 'farm_tool' }),
  mkTool('tool_crowbar', 'Лом', 'digging', 'iron', 3.2, 110, { metal: 1 }, { requiresWorkplace: 'smithy' }),
  mkTool('tool_hand_auger', 'Ручной бур', 'digging', 'iron', 2.6, 80, { timber: 1, metal: 1 }, { requiresWorkplace: 'smithy' }),
  // Деревообработка (6)
  mkTool('tool_axe', 'Топор', 'woodworking', 'iron', 2.4, 80, { timber: 1, metal: 1 }, { baseToolKind: 'axe', requiresWorkplace: 'smithy' }),
  mkTool('tool_saw', 'Пила', 'woodworking', 'iron', 1.8, 70, { timber: 1, metal: 1 }, { baseToolKind: 'hand_saw', requiresWorkplace: 'smithy' }),
  mkTool('tool_plane', 'Рубанок', 'woodworking', 'wood', 1.5, 65, { timber: 2, metal: 1 }, { baseToolKind: 'hand_saw', requiresWorkplace: 'carpentry_shop' }),
  mkTool('tool_chisel_wood', 'Долото', 'woodworking', 'iron', 1.0, 60, { timber: 1, metal: 1 }, { baseToolKind: 'chisel', requiresWorkplace: 'smithy' }),
  mkTool('tool_gouge', 'Стамеска', 'woodworking', 'iron', 0.9, 55, { timber: 1, metal: 1 }, { baseToolKind: 'chisel', requiresWorkplace: 'smithy' }),
  mkTool('tool_brace_drill', 'Ручной сверлильный инструмент', 'woodworking', 'iron', 1.6, 70, { timber: 1, metal: 1 }, { requiresWorkplace: 'smithy' }),
  // Каменная обработка (5)
  mkTool('tool_mason_hammer', 'Молоток каменщика', 'stonework', 'iron', 2.4, 90, { timber: 1, metal: 1 }, { baseToolKind: 'builder_hammer', requiresWorkplace: 'smithy' }),
  mkTool('tool_stone_chisel', 'Зубило', 'stonework', 'iron', 1.2, 80, { metal: 1 }, { baseToolKind: 'chisel', requiresWorkplace: 'smithy' }),
  mkTool('tool_sledgehammer', 'Кувалда', 'stonework', 'iron', 4.5, 110, { timber: 2, metal: 2 }, { baseToolKind: 'builder_hammer', requiresWorkplace: 'smithy' }),
  mkTool('tool_wedges', 'Клинья', 'stonework', 'iron', 1.5, 95, { metal: 1 }, { requiresWorkplace: 'smithy' }),
  mkTool('tool_grinder', 'Шлифовальный инструмент', 'stonework', 'stone', 2.2, 70, { stone: 2 }, { baseToolKind: 'chisel' }),
  // Строительство (8)
  mkTool('tool_hammer', 'Молот', 'construction', 'iron', 2.1, 90, { timber: 1, metal: 1 }, { baseToolKind: 'builder_hammer', requiresWorkplace: 'smithy' }),
  mkTool('tool_wooden_mallet', 'Деревянный молот', 'construction', 'wood', 1.5, 45, { timber: 2, stone: 1 }, { baseToolKind: 'wooden_mallet' }),
  mkTool('tool_plumb_bob', 'Отвес', 'construction', 'stone', 0.4, 90, { stone: 1, timber: 1 }),
  mkTool('tool_level', 'Уровень', 'construction', 'wood', 0.8, 70, { timber: 1 }),
  mkTool('tool_measuring_rod', 'Измерительный инструмент', 'construction', 'wood', 0.7, 80, { timber: 1 }),
  mkTool('tool_scaffolding', 'Строительные леса', 'construction', 'wood', 8.0, 120, { timber: 4, planks: 2 }),
  mkTool('tool_fasteners', 'Крепёж', 'construction', 'iron', 0.8, 40, { metal: 1 }, { requiresWorkplace: 'smithy', wearPerUse: 4 }),
  mkTool('tool_ropes_hoist', 'Верёвки и подъёмник', 'construction', 'cloth', 3.0, 75, { timber: 2, grain: 1 }, { baseToolKind: 'cart_harness' }),
  // Металлургия (6)
  mkTool('tool_tongs', 'Щипцы', 'metallurgy', 'iron', 1.8, 100, { metal: 1 }, { baseToolKind: 'smith_tools', requiresWorkplace: 'smithy' }),
  mkTool('tool_pincers', 'Клещи', 'metallurgy', 'iron', 1.7, 100, { metal: 1 }, { baseToolKind: 'smith_tools', requiresWorkplace: 'smithy' }),
  mkTool('tool_anvil', 'Наковальня', 'metallurgy', 'iron', 22.0, 260, { metal: 6 }, { baseToolKind: 'smith_tools', requiresWorkplace: 'smithy' }),
  mkTool('tool_molds', 'Литейные формы', 'metallurgy', 'stone', 4.0, 80, { stone: 3 }),
  mkTool('tool_crucible', 'Тигель', 'metallurgy', 'ceramic', 2.2, 65, { stone: 2, fuel: 1 }),
  mkTool('tool_smith_hammer', 'Кузнечный молот', 'metallurgy', 'iron', 3.0, 120, { timber: 1, metal: 2 }, { baseToolKind: 'smith_tools', requiresWorkplace: 'smithy' }),
  // Сельское хозяйство (6)
  mkTool('tool_sickle', 'Серп', 'agriculture', 'iron', 0.8, 65, { timber: 1, metal: 1 }, { baseToolKind: 'farm_tool', requiresWorkplace: 'smithy' }),
  mkTool('tool_scythe', 'Коса', 'agriculture', 'iron', 1.9, 75, { timber: 2, metal: 1 }, { baseToolKind: 'farm_tool', requiresWorkplace: 'smithy' }),
  mkTool('tool_rake', 'Грабли', 'agriculture', 'wood', 1.2, 55, { timber: 2 }, { baseToolKind: 'farm_tool' }),
  mkTool('tool_plough', 'Плуг', 'agriculture', 'wood', 7.5, 95, { timber: 4, metal: 1 }, { baseToolKind: 'farm_tool', requiresWorkplace: 'carpentry_shop' }),
  mkTool('tool_agri_shovel', 'Совковая лопата', 'agriculture', 'wood', 2.0, 65, { timber: 2, stone: 1 }, { baseToolKind: 'shovel' }),
  mkTool('tool_seed_drill', 'Ручная сеялка', 'agriculture', 'wood', 2.4, 70, { timber: 3 }, { baseToolKind: 'farm_tool' }),
  // Производство и быт (7)
  mkTool('tool_knife', 'Нож', 'crafting_domestic', 'iron', 0.5, 65, { timber: 1, metal: 1 }, { requiresWorkplace: 'smithy' }),
  mkTool('tool_cauldron', 'Котёл', 'crafting_domestic', 'iron', 5.0, 120, { metal: 2 }, { requiresWorkplace: 'smithy' }),
  mkTool('tool_mortar', 'Ступка', 'crafting_domestic', 'stone', 2.0, 110, { stone: 2 }),
  mkTool('tool_spindle', 'Веретено', 'crafting_domestic', 'wood', 0.3, 50, { timber: 1 }),
  mkTool('tool_needles', 'Иглы', 'crafting_domestic', 'bone', 0.1, 40, { stone: 1 }),
  mkTool('tool_loom', 'Ткацкий станок', 'crafting_domestic', 'wood', 12.0, 150, { timber: 6, planks: 2 }),
  mkTool('tool_tanning_scraper', 'Кожевенный скребок', 'crafting_domestic', 'stone', 0.8, 60, { stone: 1, timber: 1 }),
];

export const EXTENDED_TOOL_BY_ID: Record<string, ExtendedToolDef> = Object.fromEntries(
  EXTENDED_TOOLS.map((t) => [t.id, t]),
);

// ============================================================================
// 70 CONCRETE BUILDINGS & STRUCTURES + FACTION ECOLOGY TEMPLATES
// ============================================================================

export type ExtendedBuildingGroup = 'residential' | 'production' | 'agri_resource' | 'public_military' | 'faction_ecology';

export interface ExtendedBuildingTemplate {
  id: string;
  nameRu: string;
  group: ExtendedBuildingGroup;
  allowedSpecies: SpeciesId[];
  cost: Partial<Record<EconomyResourceId, number>>;
  requiredTools: ToolKind[];
  requiredProgramId: string;
  requiredKnowledge?: string;
  requiredWork: number;
  sizeM: number;
  housingCapacity: number;
  workstationCapacity: number;
  storageBonus: number;
  defenseBonus: number;
  wearRatePerDay: number;
  purposeRu: string;
  biologicalConstraintRu?: string;
}

const mkBld = (
  id: string,
  nameRu: string,
  group: ExtendedBuildingGroup,
  cost: Partial<Record<EconomyResourceId, number>>,
  requiredTools: ToolKind[],
  requiredWork: number,
  purposeRu: string,
  opts: Partial<ExtendedBuildingTemplate> = {},
): ExtendedBuildingTemplate => ({
  id,
  nameRu,
  group,
  allowedSpecies: opts.allowedSpecies ?? ['human', 'elf', 'orc'],
  cost,
  requiredTools,
  requiredProgramId: opts.requiredProgramId ?? (cost.stone ? 'prog_construct_stone_wall' : 'prog_construct_wooden_wall'),
  requiredKnowledge: opts.requiredKnowledge,
  requiredWork,
  sizeM: opts.sizeM ?? 8,
  housingCapacity: opts.housingCapacity ?? 0,
  workstationCapacity: opts.workstationCapacity ?? 0,
  storageBonus: opts.storageBonus ?? 0,
  defenseBonus: opts.defenseBonus ?? 0,
  wearRatePerDay: opts.wearRatePerDay ?? 0.02,
  purposeRu,
  biologicalConstraintRu: opts.biologicalConstraintRu,
});

export const EXTENDED_BUILDINGS_70: ExtendedBuildingTemplate[] = [
  // === Жилые здания (15) ===
  mkBld('peasant_hut', 'Крестьянская хижина', 'residential', { timber: 14 }, ['wooden_mallet'], 16, 'базовое жильё', { housingCapacity: 3 }),
  mkBld('village_house', 'Обычный деревенский дом', 'residential', { timber: 22, stone: 6 }, ['wooden_mallet', 'hand_saw'], 26, 'семейное жильё', { housingCapacity: 5 }),
  mkBld('improved_wood_house', 'Улучшенный деревянный дом', 'residential', { timber: 26, planks: 8 }, ['builder_hammer', 'hand_saw'], 30, 'тёплое жильё', { housingCapacity: 6 }),
  mkBld('two_story_house', 'Двухэтажный дом', 'residential', { timber: 34, stone: 14 }, ['builder_hammer', 'hand_saw'], 40, 'плотное городское жильё', { housingCapacity: 10 }),
  mkBld('stone_house', 'Каменный дом', 'residential', { stone: 28, timber: 12 }, ['builder_hammer', 'chisel'], 42, 'долговечный дом', { housingCapacity: 6, wearRatePerDay: 0.01 }),
  mkBld('apartment_house', 'Многоквартирный дом', 'residential', { stone: 36, timber: 30 }, ['builder_hammer', 'hand_saw', 'chisel'], 52, 'многосемейное жильё', { housingCapacity: 18 }),
  mkBld('merchant_house', 'Дом богатого торговца', 'residential', { stone: 22, timber: 28 }, ['builder_hammer', 'hand_saw'], 38, 'жильё + малый склад', { housingCapacity: 6, storageBonus: 45 }),
  mkBld('noble_manor', 'Дворянская усадьба', 'residential', { stone: 42, timber: 36 }, ['builder_hammer', 'chisel'], 58, 'статусная резиденция', { housingCapacity: 10, defenseBonus: 0.1 }),
  mkBld('elder_house', 'Дом старейшины', 'residential', { timber: 26, stone: 14 }, ['builder_hammer'], 34, 'жильё общинного лидера', { housingCapacity: 5 }),
  mkBld('ruler_house', 'Дом правителя', 'residential', { stone: 40, timber: 32 }, ['builder_hammer', 'chisel'], 56, 'резиденция власти', { housingCapacity: 8, defenseBonus: 0.18 }),
  mkBld('guest_house', 'Гостевой дом', 'residential', { timber: 22, stone: 8 }, ['wooden_mallet', 'hand_saw'], 26, 'размещение путников и послов', { housingCapacity: 8 }),
  mkBld('worker_dormitory', 'Общежитие рабочих', 'residential', { timber: 30, stone: 10 }, ['builder_hammer'], 34, 'жильё трудовой артели', { housingCapacity: 14 }),
  mkBld('barracks', 'Казарма', 'residential', { timber: 28, stone: 18 }, ['builder_hammer'], 38, 'жильё гарнизона', { housingCapacity: 14, defenseBonus: 0.15 }),
  mkBld('shelter', 'Приют', 'residential', { timber: 18 }, ['wooden_mallet'], 20, 'временное жильё беженцев', { housingCapacity: 10 }),
  mkBld('bathhouse', 'Бани', 'residential', { timber: 20, stone: 16, water: 12 }, ['builder_hammer'], 30, 'гигиена и отдых жителей', { workstationCapacity: 2 }),

  // === Производственные здания (22) ===
  mkBld('smithy', 'Кузница', 'production', { stone: 24, timber: 22 }, ['builder_hammer', 'smith_tools'], 40, 'ковка инструментов и деталей', { workstationCapacity: 2, requiredKnowledge: 'smithing', requiredProgramId: 'prog_construct_stone_wall' }),
  mkBld('great_smithy', 'Большая кузница', 'production', { stone: 42, timber: 32 }, ['builder_hammer', 'smith_tools', 'chisel'], 56, 'массовая металлургия', { workstationCapacity: 5, requiredKnowledge: 'smithing' }),
  mkBld('carpentry_shop', 'Столярная мастерская', 'production', { timber: 24, stone: 6 }, ['wooden_mallet', 'hand_saw'], 30, 'обработка дерева и рукоятей', { workstationCapacity: 3, requiredKnowledge: 'carpentry' }),
  mkBld('stone_workshop', 'Каменотёсная мастерская', 'production', { stone: 22, timber: 18 }, ['chisel', 'builder_hammer'], 34, 'изготовление блоков', { workstationCapacity: 3, requiredKnowledge: 'masonry' }),
  mkBld('sawmill', 'Лесопилка', 'production', { timber: 26, stone: 10 }, ['hand_saw', 'builder_hammer'], 34, 'распиловка брёвен в доски', { workstationCapacity: 3 }),
  mkBld('mill', 'Мельница', 'production', { timber: 28, stone: 12 }, ['builder_hammer', 'hand_saw'], 38, 'помол зерна в муку', { workstationCapacity: 2, requiredKnowledge: 'milling' }),
  mkBld('bakery', 'Пекарня', 'production', { stone: 18, timber: 18 }, ['builder_hammer'], 30, 'выпечка хлеба', { workstationCapacity: 2, requiredKnowledge: 'baking' }),
  mkBld('pottery_shop', 'Гончарная мастерская', 'production', { stone: 14, timber: 16 }, ['wooden_mallet'], 26, 'керамика, тигли и сосуды', { workstationCapacity: 2 }),
  mkBld('tannery', 'Кожевенная мастерская', 'production', { timber: 20, water: 8 }, ['wooden_mallet'], 28, 'выделка кож', { workstationCapacity: 2 }),
  mkBld('weaving_shop', 'Ткацкая мастерская', 'production', { timber: 22 }, ['wooden_mallet', 'hand_saw'], 26, 'ткань и одежда', { workstationCapacity: 3 }),
  mkBld('tailor_shop', 'Портняжная мастерская', 'production', { timber: 18 }, ['wooden_mallet'], 22, 'пошив одежды и доспехов из ткани', { workstationCapacity: 2 }),
  mkBld('weapon_shop', 'Мастерская оружия', 'production', { stone: 20, timber: 26 }, ['smith_tools', 'builder_hammer'], 40, 'изготовление оружия', { workstationCapacity: 3, requiredKnowledge: 'weaponry' }),
  mkBld('armor_shop', 'Мастерская доспехов', 'production', { stone: 22, timber: 24 }, ['smith_tools', 'builder_hammer'], 42, 'изготовление брони', { workstationCapacity: 2, requiredKnowledge: 'armoring' }),
  mkBld('bowyer_shop', 'Мастерская луков', 'production', { timber: 20 }, ['hand_saw'], 24, 'изготовление луков', { workstationCapacity: 2 }),
  mkBld('fletcher_shop', 'Мастерская стрел', 'production', { timber: 16 }, ['wooden_mallet'], 20, 'изготовление стрел', { workstationCapacity: 2 }),
  mkBld('cart_workshop', 'Мастерская телег', 'production', { timber: 30, stone: 8 }, ['builder_hammer', 'hand_saw'], 36, 'постройка повозок', { workstationCapacity: 3 }),
  mkBld('brickworks', 'Кирпичный завод', 'production', { stone: 24, timber: 20 }, ['shovel', 'builder_hammer'], 38, 'обжиг кирпича', { workstationCapacity: 4 }),
  mkBld('brewery', 'Пивоварня', 'production', { timber: 22, stone: 10 }, ['wooden_mallet'], 28, 'переработка зерна и напитки', { workstationCapacity: 2 }),
  mkBld('kitchen', 'Кухня', 'production', { timber: 16, stone: 8 }, ['wooden_mallet'], 22, 'приготовление горячей пищи', { workstationCapacity: 2 }),
  mkBld('butchery', 'Мясницкая', 'production', { timber: 18, stone: 6 }, ['wooden_mallet'], 22, 'разделка мяса и трофеев', { allowedSpecies: ['human', 'orc'], workstationCapacity: 2 }),
  mkBld('cheese_dairy', 'Сыроварня', 'production', { timber: 18, stone: 8 }, ['wooden_mallet'], 24, 'молочная переработка', { workstationCapacity: 2 }),
  mkBld('tool_workshop', 'Мастерская инструментов', 'production', { timber: 22, stone: 12 }, ['builder_hammer', 'hand_saw'], 32, 'производство и ремонт инструментов', { workstationCapacity: 3 }),

  // === Сельскохозяйственные и ресурсные объекты (15) ===
  mkBld('field', 'Поле', 'agri_resource', { timber: 8 }, ['farm_tool'], 14, 'выращивание зерна', { allowedSpecies: ['human', 'elf'], workstationCapacity: 4 }),
  mkBld('kitchen_garden', 'Огород', 'agri_resource', { timber: 6 }, ['shovel'], 10, 'овощи у дома', { allowedSpecies: ['human', 'elf'], workstationCapacity: 2 }),
  mkBld('barn', 'Амбар', 'agri_resource', { timber: 20 }, ['wooden_mallet'], 22, 'хранение зерна и сена', { storageBonus: 120 }),
  mkBld('granary', 'Зернохранилище', 'agri_resource', { timber: 24, stone: 10 }, ['builder_hammer'], 28, 'защищённое хранение зерна', { storageBonus: 200 }),
  mkBld('raw_warehouse', 'Склад сырья', 'agri_resource', { timber: 22, stone: 6 }, ['wooden_mallet'], 24, 'хранение брёвен и камня', { storageBonus: 160 }),
  mkBld('large_warehouse', 'Большой склад', 'agri_resource', { timber: 38, stone: 20 }, ['builder_hammer', 'hand_saw'], 44, 'центральное хранилище', { storageBonus: 340 }),
  mkBld('stable', 'Конюшня', 'agri_resource', { timber: 24 }, ['wooden_mallet', 'hand_saw'], 28, 'содержание лошадей', { workstationCapacity: 2 }),
  mkBld('livestock_yard', 'Скотный двор', 'agri_resource', { timber: 18 }, ['wooden_mallet'], 20, 'загон для скота', { workstationCapacity: 2 }),
  mkBld('pasture', 'Пастбище', 'agri_resource', { timber: 8 }, ['shovel'], 12, 'выпас', { sizeM: 18 }),
  mkBld('well', 'Колодец', 'agri_resource', { stone: 12, timber: 12 }, ['shovel', 'pickaxe'], 22, 'водоснабжение', { workstationCapacity: 2 }),
  mkBld('quarry', 'Каменоломня', 'agri_resource', { timber: 18 }, ['pickaxe'], 24, 'добыча камня', { workstationCapacity: 5 }),
  mkBld('mine', 'Шахта', 'agri_resource', { timber: 28, stone: 14 }, ['pickaxe', 'shovel'], 40, 'добыча руды', { workstationCapacity: 5 }),
  mkBld('forest_camp', 'Лесной лагерь', 'agri_resource', { timber: 12 }, ['axe'], 16, 'заготовка леса', { workstationCapacity: 4, storageBonus: 40 }),
  mkBld('fishing_pier', 'Рыбацкая пристань', 'agri_resource', { timber: 18 }, ['axe', 'wooden_mallet'], 22, 'рыболовство', { workstationCapacity: 3 }),
  mkBld('wood_shed', 'Хранилище дров', 'agri_resource', { timber: 12 }, ['wooden_mallet'], 14, 'сушка и хранение топлива', { storageBonus: 80 }),

  // === Общественные и военные сооружения (18) ===
  mkBld('small_tavern', 'Маленькая таверна', 'public_military', { timber: 24, stone: 6 }, ['wooden_mallet', 'hand_saw'], 28, 'социальный сбор и отдых', { housingCapacity: 4, workstationCapacity: 2 }),
  mkBld('large_tavern', 'Большая таверна', 'public_military', { timber: 36, stone: 16 }, ['builder_hammer', 'hand_saw'], 40, 'трактир и обмен слухами', { housingCapacity: 10, workstationCapacity: 4 }),
  mkBld('market', 'Рынок', 'public_military', { timber: 22 }, ['wooden_mallet'], 24, 'торговля и распределение', { workstationCapacity: 6 }),
  mkBld('town_hall', 'Ратуша', 'public_military', { stone: 34, timber: 30 }, ['builder_hammer', 'chisel'], 50, 'самоуправление и указы', { workstationCapacity: 4 }),
  mkBld('courthouse', 'Суд', 'public_military', { stone: 28, timber: 22 }, ['builder_hammer', 'chisel'], 42, 'разбор дел и правосудие', { workstationCapacity: 3 }),
  mkBld('watchtower', 'Сторожевая башня', 'public_military', { timber: 24, stone: 12 }, ['builder_hammer', 'hand_saw'], 32, 'обзор и ранняя тревога', { defenseBonus: 0.22, workstationCapacity: 2 }),
  mkBld('military_outpost', 'Военный форпост', 'public_military', { timber: 28, stone: 22 }, ['builder_hammer', 'axe'], 42, 'передовая оборона', { housingCapacity: 6, defenseBonus: 0.3 }),
  mkBld('fortified_gate', 'Укреплённые ворота', 'public_military', { stone: 22, timber: 18 }, ['builder_hammer', 'chisel'], 32, 'контроль входа', { defenseBonus: 0.25 }),
  mkBld('palisade', 'Частокол', 'public_military', { timber: 20 }, ['axe', 'shovel'], 22, 'деревянная ограда', { defenseBonus: 0.14 }),
  mkBld('stone_wall', 'Каменная стена', 'public_military', { stone: 38 }, ['builder_hammer', 'chisel'], 46, 'каменная защита', { defenseBonus: 0.38, wearRatePerDay: 0.008 }),
  mkBld('small_castle', 'Малый замок', 'public_military', { stone: 60, timber: 34 }, ['builder_hammer', 'chisel', 'hand_saw'], 72, 'укреплённое ядро', { housingCapacity: 14, defenseBonus: 0.55 }),
  mkBld('large_castle', 'Большой замок', 'public_military', { stone: 95, timber: 50 }, ['builder_hammer', 'chisel', 'hand_saw'], 110, 'цитадель фракции', { housingCapacity: 28, defenseBonus: 0.72 }),
  mkBld('fortress', 'Крепость', 'public_military', { stone: 84, timber: 40 }, ['builder_hammer', 'chisel'], 96, 'военная опора', { housingCapacity: 24, defenseBonus: 0.68 }),
  mkBld('pass_outpost', 'Перевальная застава', 'public_military', { stone: 26, timber: 22 }, ['builder_hammer'], 38, 'контроль горного перевала', { housingCapacity: 6, defenseBonus: 0.36 }),
  mkBld('bridge', 'Мост', 'public_military', { timber: 26, stone: 20 }, ['builder_hammer', 'hand_saw'], 36, 'переправа и торговый путь', { wearRatePerDay: 0.015 }),
  mkBld('guard_post', 'Сторожевой пост', 'public_military', { timber: 14, stone: 8 }, ['wooden_mallet'], 18, 'контроль дорог и кварталов', { defenseBonus: 0.12 }),
  mkBld('civic_plaza', 'Общественная площадь', 'public_military', { stone: 14, timber: 10 }, ['shovel'], 20, 'сборы и ярмарки', { sizeM: 16 }),
  mkBld('military_depot', 'Склад военных припасов', 'public_military', { stone: 22, timber: 22 }, ['builder_hammer'], 32, 'оружие, броня и стрелы', { storageBonus: 180, defenseBonus: 0.12 }),
];

// Additional faction ecology constructions (elf / orc / undead authentic biology & culture)
export const FACTION_ECOLOGY_BUILDINGS: ExtendedBuildingTemplate[] = [
  mkBld('elf_treehouse', 'Лесное жилище эльфов', 'faction_ecology', { timber: 18 }, ['hand_saw'], 26, 'долговечный дом в кронах', { allowedSpecies: ['elf'], housingCapacity: 5, wearRatePerDay: 0.006 }),
  mkBld('elf_hidden_workshop', 'Скрытая мастерская эльфов', 'faction_ecology', { timber: 20 }, ['hand_saw'], 28, 'тихое ремесло в лесу', { allowedSpecies: ['elf'], workstationCapacity: 3, wearRatePerDay: 0.006 }),
  mkBld('elf_canopy_tower', 'Наблюдательная вышка в кронах', 'faction_ecology', { timber: 22 }, ['hand_saw'], 30, 'незаметный обзор леса', { allowedSpecies: ['elf'], defenseBonus: 0.28 }),
  mkBld('orc_bone_camp', 'Орочий лагерь из дерева и костей', 'faction_ecology', { timber: 14, stone: 6 }, ['axe'], 16, 'временное укреплённое стойбище', { allowedSpecies: ['orc'], housingCapacity: 8, defenseBonus: 0.12 }),
  mkBld('orc_trophy_workshop', 'Грубая мастерская орков', 'faction_ecology', { timber: 16, stone: 8 }, ['axe'], 20, 'переделка трофеев и оружия', { allowedSpecies: ['orc'], workstationCapacity: 3 }),
  mkBld('orc_pass_fort', 'Укреплённый перевал орков', 'faction_ecology', { stone: 24, timber: 20 }, ['axe', 'builder_hammer'], 34, 'застава набегов', { allowedSpecies: ['orc'], housingCapacity: 10, defenseBonus: 0.34 }),
  mkBld('undead_barrow', 'Курган нежити', 'faction_ecology', { stone: 18 }, ['shovel'], 22, 'обиталище и центр контроля останков', { allowedSpecies: ['undead'], housingCapacity: 12, defenseBonus: 0.25, biologicalConstraintRu: 'не требует пищи, строится из камня/земли/останков' }),
  mkBld('undead_crypt', 'Склеп', 'faction_ecology', { stone: 26 }, ['chisel'], 32, 'хранилище останков и некромантии', { allowedSpecies: ['undead'], storageBonus: 140, defenseBonus: 0.3 }),
  mkBld('undead_bone_tower', 'Костяная башня', 'faction_ecology', { stone: 22 }, ['chisel'], 30, 'обзор и распространение влияния нежити', { allowedSpecies: ['undead'], defenseBonus: 0.38 }),
  mkBld('undead_necropolis', 'Некрополь', 'faction_ecology', { stone: 65 }, ['chisel'], 78, 'центр курганов и орд нежити', { allowedSpecies: ['undead'], housingCapacity: 30, defenseBonus: 0.6 }),
];

export const ALL_EXTENDED_BUILDINGS: ExtendedBuildingTemplate[] = [
  ...EXTENDED_BUILDINGS_70,
  ...FACTION_ECOLOGY_BUILDINGS,
];

export const EXTENDED_BUILDING_BY_ID: Record<string, ExtendedBuildingTemplate> = Object.fromEntries(
  ALL_EXTENDED_BUILDINGS.map((b) => [b.id, b]),
);

// ============================================================================
// UNIFIED CRAFTING PROCESS MODEL (crafting, tools, construction, repair)
// ============================================================================

export interface CraftingProcessDef {
  id: string;
  nameRu: string;
  kind: 'tool' | 'item' | 'resource' | 'construction' | 'repair';
  manualAllowed: boolean;
  workplaceBuildingId?: string;
  inputs: Partial<Record<EconomyResourceId, number>>;
  componentIds?: string[];
  requiredTools: ToolKind[];
  requiredProgramId: string;
  durationSteps: number;
  outputId: string;
  outputQty: number;
  wasteRatio: number;
  toolWear: number;
  failureConditionsRu: string[];
}

export const CRAFTING_PROCESSES: CraftingProcessDef[] = [
  { id: 'proc_simple_stick', nameRu: 'Изготовить рукоять', kind: 'item', manualAllowed: true, inputs: { timber: 1 }, requiredTools: [], requiredProgramId: 'prog_craft_basic_tool', durationSteps: 2, outputId: 'simple_stick', outputQty: 2, wasteRatio: 0.1, toolWear: 0, failureConditionsRu: ['нет дерева'] },
  { id: 'proc_wooden_mallet', nameRu: 'Собрать деревянный молот', kind: 'tool', manualAllowed: true, inputs: { timber: 2, stone: 1 }, componentIds: ['simple_stick'], requiredTools: [], requiredProgramId: 'prog_craft_basic_tool', durationSteps: 4, outputId: 'wooden_mallet', outputQty: 1, wasteRatio: 0.08, toolWear: 0, failureConditionsRu: ['нет дерева/камня/рукояти'] },
  { id: 'proc_builder_hammer', nameRu: 'Выковать строительный молот', kind: 'tool', manualAllowed: false, workplaceBuildingId: 'smithy', inputs: { metal: 1, timber: 1, fuel: 0.5 }, componentIds: ['simple_stick'], requiredTools: ['smith_tools'], requiredProgramId: 'prog_forge_tool', durationSteps: 6, outputId: 'builder_hammer', outputQty: 1, wasteRatio: 0.1, toolWear: 3, failureConditionsRu: ['нет кузницы', 'нет кузнечных клещей/молота', 'нет металла/топлива'] },
  { id: 'proc_planks_sawmill', nameRu: 'Распилить брёвна на доски', kind: 'resource', manualAllowed: false, workplaceBuildingId: 'sawmill', inputs: { timber: 2 }, requiredTools: ['hand_saw'], requiredProgramId: 'prog_saw_planks', durationSteps: 4, outputId: 'planks', outputQty: 2.4, wasteRatio: 0.12, toolWear: 1.8, failureConditionsRu: ['нет лесопилки', 'нет пилы', 'нет брёвен'] },
  { id: 'proc_repair_structure', nameRu: 'Ремонт постройки', kind: 'repair', manualAllowed: true, inputs: { timber: 2 }, requiredTools: ['wooden_mallet'], requiredProgramId: 'prog_repair_structure', durationSteps: 4, outputId: 'repair_delta', outputQty: 0.35, wasteRatio: 0.05, toolWear: 1.5, failureConditionsRu: ['нет молота', 'нет древесины', 'не на месте работ'] },
];
