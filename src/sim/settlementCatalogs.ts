/**
 * Extensible Declarative Catalogs for Autonomous Settlement Economy,
 * Construction, Production Chains, Inventory, Crafting, Tools & Equipment.
 *
 * Adding a new building, resource, item, tool, weapon, armor, or recipe
 * requires adding a single row here — zero hardcoded per-building FSM branches.
 */

export type EconomyResourceId =
  | 'grain'
  | 'flour'
  | 'cooked_food'
  | 'timber'
  | 'planks'
  | 'stone'
  | 'stone_blocks'
  | 'ore'
  | 'metal'
  | 'fuel'
  | 'water';

export interface ResourceCatalogEntry {
  id: EconomyResourceId;
  nameRu: string;
  unitRu: string;
  unitWeight: number;
  nutritionValue: number; // effective nutrition per unit (0 for non-food)
  perishable: boolean;
  category: 'food' | 'raw' | 'processed' | 'fuel' | 'liquid';
}

export type ToolKind =
  | 'wooden_mallet'
  | 'builder_hammer'
  | 'axe'
  | 'pickaxe'
  | 'shovel'
  | 'hand_saw'
  | 'chisel'
  | 'smith_tools'
  | 'farm_tool'
  | 'cart_harness';

export type EquipmentSlot = 'weapon' | 'offhand' | 'armor';

export type ItemCategory = 'tool' | 'weapon' | 'armor' | 'component' | 'supply';

export interface ItemCatalogEntry {
  id: string;
  nameRu: string;
  category: ItemCategory;
  weight: number;
  maxDurability: number;
  material: 'wood' | 'stone' | 'leather' | 'iron' | 'bone' | 'cloth';
  toolKind?: ToolKind;
  slot?: EquipmentSlot;
  damageBonus?: number;
  defenseBonus?: number; // 0..0.45 damage reduction
  skillReq?: string;
}

export type BuildingCategory = 'agri_food' | 'extraction_proc' | 'toolmaking' | 'housing_civic' | 'defense';

export interface BuildingCatalogEntry {
  id: string;
  nameRu: string;
  category: BuildingCategory;
  cost: Partial<Record<EconomyResourceId, number>>;
  requiredTools: ToolKind[];
  requiredWork: number; // labor seconds
  territoryRadius: number;
  requiredKnowledge?: string;
  conditionsRu: string;
  purposeRu: string;
  inputs?: Partial<Record<EconomyResourceId, number>>;
  outputs?: Partial<Record<EconomyResourceId, number>>;
  storageCapacityBonus?: number;
  housingBonus?: number;
  serviceCapacity?: number; // e.g. canteen diners served per cycle
  defenseBonus?: number;
  throughputPerCycle?: number;
  wearRate?: number;
  visualHeight?: number;
  visualColorHex?: string;
  upgradeTo?: string;
}

export interface CraftingRecipe {
  recipeId: string;
  nameRu: string;
  outputItemId?: string; // for tool/weapon/armor/component
  outputResourceId?: EconomyResourceId; // for bulk resources (flour, bread, planks, blocks, metal, fuel)
  outputQuantity: number;
  inputResources: Partial<Record<EconomyResourceId, number>>;
  inputItems?: Array<{ itemId: string; qty: number }>;
  requiredTools: ToolKind[];
  requiredBuildingId?: string;
  requiredSkill: string;
  requiredKnowledge?: string;
  workDuration: number;
  fuelRequirement: number;
  wearCost: number;
  lossRatio?: number; // realistic conversion loss 0..0.4
  byproducts?: Partial<Record<EconomyResourceId, number>>;
  failureConditionsRu: string[];
  defaultKnownByAll?: boolean;
}

export const RESOURCE_CATALOG: Record<EconomyResourceId, ResourceCatalogEntry> = {
  grain: { id: 'grain', nameRu: 'Зерно', unitRu: 'меш.', unitWeight: 1.0, nutritionValue: 0.5, perishable: false, category: 'food' },
  flour: { id: 'flour', nameRu: 'Мука', unitRu: 'меш.', unitWeight: 0.85, nutritionValue: 1.0, perishable: false, category: 'processed' },
  cooked_food: { id: 'cooked_food', nameRu: 'Готовая пища', unitRu: 'порц.', unitWeight: 0.5, nutritionValue: 2.0, perishable: true, category: 'food' },
  timber: { id: 'timber', nameRu: 'Дерево', unitRu: 'брев.', unitWeight: 2.2, nutritionValue: 0, perishable: false, category: 'raw' },
  planks: { id: 'planks', nameRu: 'Доски', unitRu: 'связ.', unitWeight: 1.4, nutritionValue: 0, perishable: false, category: 'processed' },
  stone: { id: 'stone', nameRu: 'Камень', unitRu: 'глыб.', unitWeight: 3.0, nutritionValue: 0, perishable: false, category: 'raw' },
  stone_blocks: { id: 'stone_blocks', nameRu: 'Каменные блоки', unitRu: 'блок.', unitWeight: 2.6, nutritionValue: 0, perishable: false, category: 'processed' },
  ore: { id: 'ore', nameRu: 'Руда', unitRu: 'корз.', unitWeight: 2.8, nutritionValue: 0, perishable: false, category: 'raw' },
  metal: { id: 'metal', nameRu: 'Металл', unitRu: 'слит.', unitWeight: 2.0, nutritionValue: 0, perishable: false, category: 'processed' },
  fuel: { id: 'fuel', nameRu: 'Топливо (уголь)', unitRu: 'вяз.', unitWeight: 1.1, nutritionValue: 0, perishable: false, category: 'fuel' },
  water: { id: 'water', nameRu: 'Вода', unitRu: 'вед.', unitWeight: 1.0, nutritionValue: 0, perishable: false, category: 'liquid' },
};

export const ITEM_CATALOG: Record<string, ItemCatalogEntry> = {
  // Components
  simple_stick: { id: 'simple_stick', nameRu: 'Простая палка', category: 'component', weight: 0.6, maxDurability: 20, material: 'wood' },
  metal_parts: { id: 'metal_parts', nameRu: 'Металлические детали', category: 'component', weight: 1.2, maxDurability: 60, material: 'iron' },
  // 10 Tools
  wooden_mallet: { id: 'wooden_mallet', nameRu: 'Деревянный молоток', category: 'tool', weight: 1.5, maxDurability: 45, material: 'wood', toolKind: 'wooden_mallet' },
  builder_hammer: { id: 'builder_hammer', nameRu: 'Строительный молоток', category: 'tool', weight: 2.1, maxDurability: 90, material: 'iron', toolKind: 'builder_hammer' },
  axe: { id: 'axe', nameRu: 'Топор', category: 'tool', weight: 2.4, maxDurability: 80, material: 'iron', toolKind: 'axe', slot: 'weapon', damageBonus: 6 },
  pickaxe: { id: 'pickaxe', nameRu: 'Кирка', category: 'tool', weight: 2.8, maxDurability: 75, material: 'iron', toolKind: 'pickaxe' },
  shovel: { id: 'shovel', nameRu: 'Лопата', category: 'tool', weight: 2.0, maxDurability: 65, material: 'wood', toolKind: 'shovel' },
  hand_saw: { id: 'hand_saw', nameRu: 'Ручная пила', category: 'tool', weight: 1.8, maxDurability: 70, material: 'iron', toolKind: 'hand_saw' },
  chisel: { id: 'chisel', nameRu: 'Долото', category: 'tool', weight: 1.0, maxDurability: 60, material: 'iron', toolKind: 'chisel' },
  smith_tools: { id: 'smith_tools', nameRu: 'Кузнечные инструменты', category: 'tool', weight: 4.0, maxDurability: 110, material: 'iron', toolKind: 'smith_tools' },
  farm_tool: { id: 'farm_tool', nameRu: 'Сельхозинструмент', category: 'tool', weight: 2.2, maxDurability: 70, material: 'wood', toolKind: 'farm_tool' },
  cart_harness: { id: 'cart_harness', nameRu: 'Транспортная упряжь', category: 'tool', weight: 3.5, maxDurability: 100, material: 'leather', toolKind: 'cart_harness' },
  // Weapons (real physical items only!)
  wooden_club: { id: 'wooden_club', nameRu: 'Дубина', category: 'weapon', weight: 1.8, maxDurability: 40, material: 'wood', slot: 'weapon', damageBonus: 4 },
  wooden_spear: { id: 'wooden_spear', nameRu: 'Копьё', category: 'weapon', weight: 2.0, maxDurability: 55, material: 'wood', slot: 'weapon', damageBonus: 7 },
  iron_sword: { id: 'iron_sword', nameRu: 'Железный меч', category: 'weapon', weight: 2.4, maxDurability: 110, material: 'iron', slot: 'weapon', damageBonus: 13, skillReq: 'combat' },
  war_axe: { id: 'war_axe', nameRu: 'Боевой топор', category: 'weapon', weight: 3.2, maxDurability: 100, material: 'iron', slot: 'weapon', damageBonus: 15, skillReq: 'combat' },
  wooden_shield: { id: 'wooden_shield', nameRu: 'Деревянный щит', category: 'armor', weight: 3.0, maxDurability: 75, material: 'wood', slot: 'offhand', defenseBonus: 0.12 },
  // Armor
  leather_vest: { id: 'leather_vest', nameRu: 'Кожаный доспех', category: 'armor', weight: 3.5, maxDurability: 85, material: 'leather', slot: 'armor', defenseBonus: 0.15 },
  iron_mail: { id: 'iron_mail', nameRu: 'Кольчуга', category: 'armor', weight: 7.5, maxDurability: 130, material: 'iron', slot: 'armor', defenseBonus: 0.28, skillReq: 'combat' },
};

export const BUILDING_CATALOG: Record<string, BuildingCatalogEntry> = {
  // 3.1 Agriculture & Food (10)
  field: { id: 'field', nameRu: 'Поле', category: 'agri_food', cost: { timber: 10 }, requiredTools: ['farm_tool'], requiredWork: 16, territoryRadius: 8, conditionsRu: 'Пригодная земля', purposeRu: 'Выращивание зерна', outputs: { grain: 6 }, throughputPerCycle: 1, visualHeight: 0.35, visualColorHex: '#bfa241', upgradeTo: 'large_field' },
  large_field: { id: 'large_field', nameRu: 'Большое поле', category: 'agri_food', cost: { timber: 20 }, requiredTools: ['farm_tool', 'shovel'], requiredWork: 28, territoryRadius: 12, conditionsRu: 'Большая свободная территория', purposeRu: 'Увеличенное производство зерна', outputs: { grain: 13 }, throughputPerCycle: 1, visualHeight: 0.4, visualColorHex: '#ccb04a' },
  mill: { id: 'mill', nameRu: 'Мельница', category: 'agri_food', cost: { timber: 30, stone: 10 }, requiredTools: ['builder_hammer', 'hand_saw'], requiredWork: 38, territoryRadius: 7, requiredKnowledge: 'milling', conditionsRu: 'Доступ к зерну', purposeRu: 'Переработка зерна в муку (2× питательности)', inputs: { grain: 2 }, outputs: { flour: 1.9 }, throughputPerCycle: 3, visualHeight: 7.5, visualColorHex: '#a38968' },
  bakery: { id: 'bakery', nameRu: 'Пекарня', category: 'agri_food', cost: { timber: 20, stone: 10 }, requiredTools: ['builder_hammer'], requiredWork: 30, territoryRadius: 6, requiredKnowledge: 'baking', conditionsRu: 'Мука, источник тепла', purposeRu: 'Производство хлеба', inputs: { flour: 1.5, fuel: 0.5 }, outputs: { cooked_food: 1.8 }, throughputPerCycle: 4, visualHeight: 4.2, visualColorHex: '#b8764b' },
  kitchen: { id: 'kitchen', nameRu: 'Кухня', category: 'agri_food', cost: { timber: 15, stone: 5 }, requiredTools: ['wooden_mallet'], requiredWork: 22, territoryRadius: 5, conditionsRu: 'Пища и топливо', purposeRu: 'Приготовление горячей пищи', inputs: { flour: 1, fuel: 0.4 }, outputs: { cooked_food: 1.2 }, throughputPerCycle: 3, visualHeight: 3.6, visualColorHex: '#9e6f4f' },
  canteen: { id: 'canteen', nameRu: 'Столовая', category: 'agri_food', cost: { timber: 30, stone: 15 }, requiredTools: ['builder_hammer', 'hand_saw'], requiredWork: 34, territoryRadius: 8, conditionsRu: 'Доступ к готовой пище', purposeRu: 'Массовое обслуживание населения (пропускная способность)', serviceCapacity: 12, throughputPerCycle: 1, visualHeight: 4.5, visualColorHex: '#8d7351' },
  granary: { id: 'granary', nameRu: 'Амбар', category: 'agri_food', cost: { timber: 20 }, requiredTools: ['wooden_mallet'], requiredWork: 24, territoryRadius: 6, conditionsRu: 'Свободная территория', purposeRu: 'Хранение зерна и муки', storageCapacityBonus: 120, visualHeight: 5.0, visualColorHex: '#a3804e' },
  cellar: { id: 'cellar', nameRu: 'Погреб', category: 'agri_food', cost: { timber: 10, stone: 10 }, requiredTools: ['shovel'], requiredWork: 22, territoryRadius: 4, conditionsRu: 'Подходящее место', purposeRu: 'Хранение продуктов', storageCapacityBonus: 80, visualHeight: 2.0, visualColorHex: '#6c6a61' },
  well: { id: 'well', nameRu: 'Колодец', category: 'agri_food', cost: { timber: 15, stone: 10 }, requiredTools: ['shovel', 'pickaxe'], requiredWork: 20, territoryRadius: 3, conditionsRu: 'Доступ к подземной воде', purposeRu: 'Водоснабжение', outputs: { water: 4 }, throughputPerCycle: 2, visualHeight: 2.6, visualColorHex: '#6d7c82' },
  farmstead: { id: 'farmstead', nameRu: 'Фермерский двор', category: 'agri_food', cost: { timber: 30, stone: 10 }, requiredTools: ['builder_hammer', 'farm_tool'], requiredWork: 36, territoryRadius: 9, conditionsRu: 'Земля и рабочая сила', purposeRu: 'Организация сельского хозяйства', storageCapacityBonus: 60, outputs: { grain: 3 }, throughputPerCycle: 1, visualHeight: 4.6, visualColorHex: '#8f7d4d' },

  // 3.2 Extraction & Processing (8)
  forest_camp: { id: 'forest_camp', nameRu: 'Лесная стоянка', category: 'extraction_proc', cost: { timber: 10 }, requiredTools: ['axe'], requiredWork: 16, territoryRadius: 6, conditionsRu: 'Лес поблизости', purposeRu: 'Организация заготовки древесины', storageCapacityBonus: 40, visualHeight: 3.0, visualColorHex: '#594b36' },
  sawmill: { id: 'sawmill', nameRu: 'Лесопилка', category: 'extraction_proc', cost: { timber: 25, stone: 10 }, requiredTools: ['hand_saw', 'builder_hammer'], requiredWork: 32, territoryRadius: 7, requiredKnowledge: 'carpentry', conditionsRu: 'Древесина', purposeRu: 'Обработка дерева в доски', inputs: { timber: 2 }, outputs: { planks: 2.4 }, throughputPerCycle: 2, visualHeight: 4.4, visualColorHex: '#7d5935' },
  quarry_site: { id: 'quarry_site', nameRu: 'Каменоломня', category: 'extraction_proc', cost: { timber: 20 }, requiredTools: ['pickaxe'], requiredWork: 26, territoryRadius: 8, conditionsRu: 'Месторождение камня', purposeRu: 'Организация добычи камня', storageCapacityBonus: 50, visualHeight: 2.4, visualColorHex: '#7f7d76' },
  stone_workshop: { id: 'stone_workshop', nameRu: 'Мастерская обработки камня', category: 'extraction_proc', cost: { timber: 20, stone: 20 }, requiredTools: ['chisel', 'builder_hammer'], requiredWork: 34, territoryRadius: 7, requiredKnowledge: 'masonry', conditionsRu: 'Камень', purposeRu: 'Обработка строительных блоков', inputs: { stone: 2 }, outputs: { stone_blocks: 2.2 }, throughputPerCycle: 2, visualHeight: 4.2, visualColorHex: '#8d8a80' },
  warehouse: { id: 'warehouse', nameRu: 'Склад', category: 'extraction_proc', cost: { timber: 25, stone: 5 }, requiredTools: ['wooden_mallet'], requiredWork: 26, territoryRadius: 7, conditionsRu: 'Свободная территория', purposeRu: 'Хранение материалов', storageCapacityBonus: 160, visualHeight: 4.5, visualColorHex: '#7a6850', upgradeTo: 'large_warehouse' },
  large_warehouse: { id: 'large_warehouse', nameRu: 'Большой склад', category: 'extraction_proc', cost: { timber: 40, stone: 20 }, requiredTools: ['builder_hammer', 'hand_saw'], requiredWork: 46, territoryRadius: 10, conditionsRu: 'Складская территория', purposeRu: 'Увеличенное хранение', storageCapacityBonus: 340, visualHeight: 5.8, visualColorHex: '#6e5c45' },
  charcoal_kiln: { id: 'charcoal_kiln', nameRu: 'Угольная печь', category: 'extraction_proc', cost: { timber: 15, stone: 10 }, requiredTools: ['shovel'], requiredWork: 24, territoryRadius: 5, conditionsRu: 'Древесина', purposeRu: 'Производство топлива (угля)', inputs: { timber: 1.5 }, outputs: { fuel: 2.4 }, throughputPerCycle: 2, visualHeight: 3.4, visualColorHex: '#4f463e' },
  smelter: { id: 'smelter', nameRu: 'Плавильная печь', category: 'extraction_proc', cost: { timber: 25, stone: 30 }, requiredTools: ['smith_tools', 'chisel'], requiredWork: 44, territoryRadius: 6, requiredKnowledge: 'smelting', conditionsRu: 'Руда, топливо', purposeRu: 'Производство металла', inputs: { ore: 2, fuel: 1.5 }, outputs: { metal: 1.4 }, throughputPerCycle: 2, visualHeight: 5.2, visualColorHex: '#5c4b44' },

  // 3.3 Toolmaking & Crafting (5)
  primitive_workshop: { id: 'primitive_workshop', nameRu: 'Примитивная мастерская', category: 'toolmaking', cost: { timber: 15 }, requiredTools: [], requiredWork: 18, territoryRadius: 5, conditionsRu: 'Базовые материалы', purposeRu: 'Простые инструменты', throughputPerCycle: 2, visualHeight: 3.4, visualColorHex: '#7a6345' },
  carpentry_shop: { id: 'carpentry_shop', nameRu: 'Столярная мастерская', category: 'toolmaking', cost: { timber: 25, stone: 5 }, requiredTools: ['wooden_mallet', 'hand_saw'], requiredWork: 30, territoryRadius: 6, requiredKnowledge: 'carpentry', conditionsRu: 'Дерево, инструменты', purposeRu: 'Обработка дерева и рукоятей', throughputPerCycle: 2, visualHeight: 4.0, visualColorHex: '#8a623c' },
  smithy: { id: 'smithy', nameRu: 'Кузница', category: 'toolmaking', cost: { timber: 30, stone: 30 }, requiredTools: ['builder_hammer', 'smith_tools'], requiredWork: 44, territoryRadius: 7, requiredKnowledge: 'smithing', conditionsRu: 'Топливо, металл', purposeRu: 'Металлические инструменты и детали', throughputPerCycle: 2, visualHeight: 4.8, visualColorHex: '#4d4642' },
  weapon_shop: { id: 'weapon_shop', nameRu: 'Оружейная мастерская', category: 'toolmaking', cost: { timber: 30, stone: 15 }, requiredTools: ['smith_tools', 'builder_hammer'], requiredWork: 40, territoryRadius: 6, requiredKnowledge: 'weaponry', conditionsRu: 'Металл, инструменты', purposeRu: 'Производство оружия', throughputPerCycle: 2, visualHeight: 4.4, visualColorHex: '#594842' },
  armor_shop: { id: 'armor_shop', nameRu: 'Мастерская брони', category: 'toolmaking', cost: { timber: 25, stone: 20 }, requiredTools: ['smith_tools', 'builder_hammer'], requiredWork: 40, territoryRadius: 6, requiredKnowledge: 'armoring', conditionsRu: 'Металл, инструменты', purposeRu: 'Производство брони', throughputPerCycle: 2, visualHeight: 4.4, visualColorHex: '#525259' },

  // 3.4 Housing & Civic (8)
  hut: { id: 'hut', nameRu: 'Простая хижина', category: 'housing_civic', cost: { timber: 15 }, requiredTools: ['wooden_mallet'], requiredWork: 18, territoryRadius: 5, conditionsRu: 'Свободное место', purposeRu: 'Жильё', housingBonus: 4, visualHeight: 3.3, visualColorHex: '#856b4c', upgradeTo: 'large_house' },
  large_house: { id: 'large_house', nameRu: 'Большой дом', category: 'housing_civic', cost: { timber: 30, stone: 10 }, requiredTools: ['builder_hammer', 'hand_saw'], requiredWork: 34, territoryRadius: 7, conditionsRu: 'Свободное место', purposeRu: 'Вместительное жильё', housingBonus: 10, visualHeight: 5.2, visualColorHex: '#8a7254' },
  barracks: { id: 'barracks', nameRu: 'Казарма', category: 'housing_civic', cost: { timber: 30, stone: 15 }, requiredTools: ['builder_hammer'], requiredWork: 36, territoryRadius: 8, conditionsRu: 'Потребность в размещении стражи', purposeRu: 'Жильё для военных', housingBonus: 12, defenseBonus: 0.12, visualHeight: 4.8, visualColorHex: '#635c52' },
  dormitory: { id: 'dormitory', nameRu: 'Общежитие', category: 'housing_civic', cost: { timber: 35, stone: 10 }, requiredTools: ['builder_hammer', 'hand_saw'], requiredWork: 38, territoryRadius: 8, conditionsRu: 'Высокая плотность населения', purposeRu: 'Коллективное жильё', housingBonus: 16, visualHeight: 5.4, visualColorHex: '#7d6e58' },
  tavern: { id: 'tavern', nameRu: 'Таверна', category: 'housing_civic', cost: { timber: 30, stone: 10 }, requiredTools: ['builder_hammer'], requiredWork: 34, territoryRadius: 7, conditionsRu: 'Доступ к пище', purposeRu: 'Общение и отдых', serviceCapacity: 8, visualHeight: 5.0, visualColorHex: '#946744' },
  market_square: { id: 'market_square', nameRu: 'Рыночная площадь', category: 'housing_civic', cost: { timber: 20 }, requiredTools: ['wooden_mallet'], requiredWork: 22, territoryRadius: 9, conditionsRu: 'Доступное пространство', purposeRu: 'Обмен и торговля', visualHeight: 1.4, visualColorHex: '#ab9468' },
  infirmary: { id: 'infirmary', nameRu: 'Лазарет', category: 'housing_civic', cost: { timber: 25, stone: 15 }, requiredTools: ['builder_hammer'], requiredWork: 32, territoryRadius: 6, requiredKnowledge: 'medicine', conditionsRu: 'Медицинские знания', purposeRu: 'Уход за больными', serviceCapacity: 6, visualHeight: 4.2, visualColorHex: '#b8b2a2' },
  civic_square: { id: 'civic_square', nameRu: 'Общественная площадь', category: 'housing_civic', cost: { timber: 15, stone: 5 }, requiredTools: ['shovel'], requiredWork: 18, territoryRadius: 8, conditionsRu: 'Свободное место', purposeRu: 'Социальная активность', visualHeight: 0.5, visualColorHex: '#9c927d' },

  // 3.5 Defense (7)
  palisade: { id: 'palisade', nameRu: 'Частокол', category: 'defense', cost: { timber: 20 }, requiredTools: ['axe', 'shovel'], requiredWork: 22, territoryRadius: 6, conditionsRu: 'Доступная территория', purposeRu: 'Простая защита', defenseBonus: 0.14, visualHeight: 3.4, visualColorHex: '#695035' },
  watchtower: { id: 'watchtower', nameRu: 'Сторожевая башня', category: 'defense', cost: { timber: 25, stone: 15 }, requiredTools: ['builder_hammer', 'hand_saw'], requiredWork: 34, territoryRadius: 5, conditionsRu: 'Обзор территории', purposeRu: 'Наблюдение и защита', defenseBonus: 0.22, visualHeight: 8.5, visualColorHex: '#736049' },
  stone_tower: { id: 'stone_tower', nameRu: 'Каменная башня', category: 'defense', cost: { timber: 20, stone: 40 }, requiredTools: ['builder_hammer', 'chisel'], requiredWork: 52, territoryRadius: 6, requiredKnowledge: 'masonry', conditionsRu: 'Камень, инструменты', purposeRu: 'Укреплённое наблюдение', defenseBonus: 0.36, visualHeight: 10.5, visualColorHex: '#7d7b74' },
  defensive_wall: { id: 'defensive_wall', nameRu: 'Оборонительная стена', category: 'defense', cost: { stone: 40 }, requiredTools: ['builder_hammer', 'chisel'], requiredWork: 48, territoryRadius: 8, requiredKnowledge: 'masonry', conditionsRu: 'Материалы, рабочая сила', purposeRu: 'Защита территории', defenseBonus: 0.38, visualHeight: 5.5, visualColorHex: '#82807a' },
  gatehouse: { id: 'gatehouse', nameRu: 'Ворота', category: 'defense', cost: { timber: 15, stone: 15 }, requiredTools: ['builder_hammer'], requiredWork: 28, territoryRadius: 5, conditionsRu: 'Наличие стены или ограждения', purposeRu: 'Контроль доступа', defenseBonus: 0.2, visualHeight: 5.8, visualColorHex: '#6b655c' },
  outpost: { id: 'outpost', nameRu: 'Малый форпост', category: 'defense', cost: { timber: 30, stone: 20 }, requiredTools: ['builder_hammer', 'axe'], requiredWork: 44, territoryRadius: 9, conditionsRu: 'Удалённая территория', purposeRu: 'Защита и наблюдение', defenseBonus: 0.32, housingBonus: 4, visualHeight: 6.5, visualColorHex: '#6e6456' },
  casemate: { id: 'casemate', nameRu: 'Каземат', category: 'defense', cost: { timber: 20, stone: 40 }, requiredTools: ['builder_hammer', 'chisel'], requiredWork: 54, territoryRadius: 7, requiredKnowledge: 'masonry', conditionsRu: 'Оборонительная инфраструктура', purposeRu: 'Защищённое размещение', defenseBonus: 0.42, housingBonus: 6, visualHeight: 4.5, visualColorHex: '#63625e' },
};

export const RECIPE_CATALOG: Record<string, CraftingRecipe> = {
  craft_stick: { recipeId: 'craft_stick', nameRu: 'Выстругать палку', outputItemId: 'simple_stick', outputQuantity: 2, inputResources: { timber: 1 }, requiredTools: [], workDuration: 3, fuelRequirement: 0, wearCost: 0, requiredSkill: 'basic', failureConditionsRu: ['нет дерева'], defaultKnownByAll: true },
  craft_wooden_mallet: { recipeId: 'craft_wooden_mallet', nameRu: 'Собрать деревянный молоток', outputItemId: 'wooden_mallet', outputQuantity: 1, inputResources: { timber: 2, stone: 1 }, requiredTools: [], requiredBuildingId: 'primitive_workshop', workDuration: 6, fuelRequirement: 0, wearCost: 0, requiredSkill: 'basic', failureConditionsRu: ['нет дерева или камня'], defaultKnownByAll: true },
  craft_farm_tool: { recipeId: 'craft_farm_tool', nameRu: 'Сделать сельхозинструмент', outputItemId: 'farm_tool', outputQuantity: 1, inputResources: { timber: 2 }, requiredTools: [], requiredBuildingId: 'primitive_workshop', workDuration: 6, fuelRequirement: 0, wearCost: 0, requiredSkill: 'basic', failureConditionsRu: ['нет дерева'], defaultKnownByAll: true },
  craft_shovel: { recipeId: 'craft_shovel', nameRu: 'Сделать лопату', outputItemId: 'shovel', outputQuantity: 1, inputResources: { timber: 2, stone: 1 }, requiredTools: [], requiredBuildingId: 'primitive_workshop', workDuration: 6, fuelRequirement: 0, wearCost: 0, requiredSkill: 'basic', failureConditionsRu: ['нет материалов'], defaultKnownByAll: true },
  craft_wooden_club: { recipeId: 'craft_wooden_club', nameRu: 'Вырезать дубину', outputItemId: 'wooden_club', outputQuantity: 1, inputResources: { timber: 2 }, requiredTools: [], workDuration: 5, fuelRequirement: 0, wearCost: 0, requiredSkill: 'basic', failureConditionsRu: ['нет дерева'], defaultKnownByAll: true },
  craft_wooden_spear: { recipeId: 'craft_wooden_spear', nameRu: 'Изготовить копьё', outputItemId: 'wooden_spear', outputQuantity: 1, inputResources: { timber: 2, stone: 1 }, requiredTools: ['axe'], workDuration: 7, fuelRequirement: 0, wearCost: 2, requiredSkill: 'basic', failureConditionsRu: ['нет топора или материалов'], defaultKnownByAll: true },
  craft_metal_parts: { recipeId: 'craft_metal_parts', nameRu: 'Отковать детали', outputItemId: 'metal_parts', outputQuantity: 2, inputResources: { metal: 1 }, requiredTools: ['smith_tools'], requiredBuildingId: 'smithy', requiredKnowledge: 'smithing', workDuration: 8, fuelRequirement: 1, wearCost: 3, requiredSkill: 'smithing', failureConditionsRu: ['нет кузницы, металла или топлива'] },
  craft_builder_hammer: { recipeId: 'craft_builder_hammer', nameRu: 'Изготовить строительный молоток', outputItemId: 'builder_hammer', outputQuantity: 1, inputResources: { timber: 1 }, inputItems: [{ itemId: 'metal_parts', qty: 1 }], requiredTools: ['smith_tools'], requiredBuildingId: 'smithy', workDuration: 9, fuelRequirement: 0.5, wearCost: 3, requiredSkill: 'smithing', failureConditionsRu: ['нет деталей, дерева или кузницы'] },
  craft_axe: { recipeId: 'craft_axe', nameRu: 'Выковать топор', outputItemId: 'axe', outputQuantity: 1, inputResources: { timber: 1, metal: 1 }, requiredTools: ['smith_tools'], requiredBuildingId: 'smithy', workDuration: 9, fuelRequirement: 0.8, wearCost: 3, requiredSkill: 'smithing', failureConditionsRu: ['нет кузницы, металла или топлива'] },
  craft_pickaxe: { recipeId: 'craft_pickaxe', nameRu: 'Выковать кирку', outputItemId: 'pickaxe', outputQuantity: 1, inputResources: { timber: 1, metal: 1 }, requiredTools: ['smith_tools'], requiredBuildingId: 'smithy', workDuration: 9, fuelRequirement: 0.8, wearCost: 3, requiredSkill: 'smithing', failureConditionsRu: ['нет кузницы, металла или топлива'] },
  craft_hand_saw: { recipeId: 'craft_hand_saw', nameRu: 'Изготовить пилу', outputItemId: 'hand_saw', outputQuantity: 1, inputResources: { timber: 1, metal: 1 }, requiredTools: ['smith_tools'], requiredBuildingId: 'smithy', workDuration: 8, fuelRequirement: 0.6, wearCost: 2, requiredSkill: 'smithing', failureConditionsRu: ['нет кузницы или металла'] },
  craft_iron_sword: { recipeId: 'craft_iron_sword', nameRu: 'Выковать меч', outputItemId: 'iron_sword', outputQuantity: 1, inputResources: { metal: 2, timber: 1 }, requiredTools: ['smith_tools'], requiredBuildingId: 'weapon_shop', requiredKnowledge: 'weaponry', workDuration: 14, fuelRequirement: 1.5, wearCost: 5, requiredSkill: 'smithing', failureConditionsRu: ['нет оружейной мастерской, металла или топлива'] },
  craft_war_axe: { recipeId: 'craft_war_axe', nameRu: 'Выковать боевой топор', outputItemId: 'war_axe', outputQuantity: 1, inputResources: { metal: 2, timber: 1 }, requiredTools: ['smith_tools'], requiredBuildingId: 'weapon_shop', requiredKnowledge: 'weaponry', workDuration: 14, fuelRequirement: 1.5, wearCost: 5, requiredSkill: 'smithing', failureConditionsRu: ['нет оружейной мастерской или металла'] },
  craft_iron_mail: { recipeId: 'craft_iron_mail', nameRu: 'Сплести кольчугу', outputItemId: 'iron_mail', outputQuantity: 1, inputResources: { metal: 3 }, requiredTools: ['smith_tools'], requiredBuildingId: 'armor_shop', requiredKnowledge: 'armoring', workDuration: 18, fuelRequirement: 1.5, wearCost: 6, requiredSkill: 'smithing', failureConditionsRu: ['нет мастерской брони или металла'] },
  craft_leather_vest: { recipeId: 'craft_leather_vest', nameRu: 'Сшить кожаный доспех', outputItemId: 'leather_vest', outputQuantity: 1, inputResources: { timber: 1, grain: 1 }, requiredTools: [], workDuration: 10, fuelRequirement: 0, wearCost: 1, requiredSkill: 'basic', failureConditionsRu: ['нет материалов'], defaultKnownByAll: true },
  proc_flour: { recipeId: 'proc_flour', nameRu: 'Смолоть зерно в муку', outputResourceId: 'flour', outputQuantity: 1.9, inputResources: { grain: 2 }, requiredTools: [], requiredBuildingId: 'mill', workDuration: 6, fuelRequirement: 0, wearCost: 1, lossRatio: 0.05, requiredSkill: 'basic', failureConditionsRu: ['нет мельницы или зерна'], defaultKnownByAll: true },
  proc_bread: { recipeId: 'proc_bread', nameRu: 'Испечь хлеб', outputResourceId: 'cooked_food', outputQuantity: 1.8, inputResources: { flour: 1.5 }, requiredTools: [], requiredBuildingId: 'bakery', workDuration: 6, fuelRequirement: 0.5, wearCost: 1, requiredSkill: 'basic', failureConditionsRu: ['нет пекарни, муки или топлива'], defaultKnownByAll: true },
  proc_planks: { recipeId: 'proc_planks', nameRu: 'Распилить дерево на доски', outputResourceId: 'planks', outputQuantity: 2.4, inputResources: { timber: 2 }, requiredTools: ['hand_saw'], requiredBuildingId: 'sawmill', workDuration: 7, fuelRequirement: 0, wearCost: 2, requiredSkill: 'carpentry', failureConditionsRu: ['нет лесопилки, пилы или дерева'], defaultKnownByAll: true },
  proc_blocks: { recipeId: 'proc_blocks', nameRu: 'Обтесать каменные блоки', outputResourceId: 'stone_blocks', outputQuantity: 2.2, inputResources: { stone: 2 }, requiredTools: ['chisel'], requiredBuildingId: 'stone_workshop', workDuration: 8, fuelRequirement: 0, wearCost: 2, requiredSkill: 'masonry', failureConditionsRu: ['нет мастерской камня, долота или камня'], defaultKnownByAll: true },
  proc_charcoal: { recipeId: 'proc_charcoal', nameRu: 'Выжечь уголь', outputResourceId: 'fuel', outputQuantity: 2.4, inputResources: { timber: 1.5 }, requiredTools: [], requiredBuildingId: 'charcoal_kiln', workDuration: 7, fuelRequirement: 0, wearCost: 1, requiredSkill: 'basic', failureConditionsRu: ['нет угольной печи или дерева'], defaultKnownByAll: true },
  proc_metal: { recipeId: 'proc_metal', nameRu: 'Выплавить металл', outputResourceId: 'metal', outputQuantity: 1.4, inputResources: { ore: 2 }, requiredTools: ['smith_tools'], requiredBuildingId: 'smelter', workDuration: 10, fuelRequirement: 1.5, wearCost: 3, requiredSkill: 'smelting', failureConditionsRu: ['нет плавильной печи, руды или топлива'] },
};

export const TOOL_LIST: ToolKind[] = [
  'wooden_mallet',
  'builder_hammer',
  'axe',
  'pickaxe',
  'shovel',
  'hand_saw',
  'chisel',
  'smith_tools',
  'farm_tool',
  'cart_harness',
];

/**
 * Validate cross-catalog dependency integrity (every building/recipe references real resources & items).
 */
export function validateCatalogDependencies(): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const b of Object.values(BUILDING_CATALOG)) {
    for (const r of Object.keys(b.cost)) {
      if (!RESOURCE_CATALOG[r as EconomyResourceId]) errors.push(`Building ${b.id} unknown cost resource ${r}`);
    }
    for (const t of b.requiredTools) {
      if (!TOOL_LIST.includes(t)) errors.push(`Building ${b.id} unknown tool ${t}`);
    }
    if (b.upgradeTo && !BUILDING_CATALOG[b.upgradeTo]) errors.push(`Building ${b.id} unknown upgrade ${b.upgradeTo}`);
  }
  for (const rec of Object.values(RECIPE_CATALOG)) {
    if (rec.outputItemId && !ITEM_CATALOG[rec.outputItemId]) errors.push(`Recipe ${rec.recipeId} unknown outputItem ${rec.outputItemId}`);
    if (rec.outputResourceId && !RESOURCE_CATALOG[rec.outputResourceId]) errors.push(`Recipe ${rec.recipeId} unknown outputResource ${rec.outputResourceId}`);
    if (rec.requiredBuildingId && !BUILDING_CATALOG[rec.requiredBuildingId]) errors.push(`Recipe ${rec.recipeId} unknown building ${rec.requiredBuildingId}`);
    for (const r of Object.keys(rec.inputResources)) {
      if (!RESOURCE_CATALOG[r as EconomyResourceId]) errors.push(`Recipe ${rec.recipeId} unknown input ${r}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
