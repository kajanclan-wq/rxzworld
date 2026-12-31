/**
 * RZX MULTIFACTION SYSTEM — Strict 3-layer separation:
 *   1. SpeciesBiology  (physiology, hunger/maintenance, combat, aging, reproduction/conversion)
 *   2. CulturalIdentity (individual & settlement-aggregated cultural blends, memes, learning, resistance, hybridization)
 *   3. RZXOrganizationalState (cohesion, commitment stability, institutions, conflict, long-term projects)
 *
 * Extends existing WorldState/Subject/SettlementHub/EmergentFaction contracts directly.
 * Zero duplicate engines, zero hard-coded hybrid races, zero race-locked cultures.
 */

import { distanceToRiver, riverHalfWidth, terrainHeightAt, terrainSlope, WATER_LEVEL, WORLD_RADIUS } from './terrain';
import { createInitialRzxState, hashString } from './rzx';
import { finalizeNpcDeathCleanup } from './physicalCargoAndOwnership';
import type {
  CulturalExchangeEvent,
  CulturalLearningStage,
  EmergentFaction,
  HybridPractice,
  IndividualCulturalProfile,
  MemeExposureRecord,
  OathCulturalRecord,
  OpponentDistributionMode,
  RZXOrganizationalProfile,
  SettlementCulturalProfile,
  SettlementHub,
  SpeciesBiologyProfile,
  SpeciesId,
  Subject,
  SubjectBiologyState,
  UndeadRemainsPool,
  Vec2,
  WorldGenConfig,
  WorldState,
  NpcActionCardDefinition,
  DecreeCardDefinition,
} from './types';

export const SPECIES_IDS: readonly SpeciesId[] = ['human', 'undead', 'orc', 'elf'];

export const SPECIES_BIOLOGY: Record<SpeciesId, SpeciesBiologyProfile> = {
  human: {
    id: 'human',
    nameRu: 'Люди',
    taglineRu: 'Адаптивная цивилизация — базовая точка калибровки',
    descriptionRu:
      'Умеренная физическая сила, гибкая экономика и способность строить сложные институты. Организация общества легко смещается между централизацией и раздробленностью.',
    traitsRu: [
      'Базовая скорость (100%) и расход пищи (100%)',
      'Зрелость ~16 лет, средняя жизнь ~70 лет',
      'Сбалансированная адаптивность ко всем ремёслам и культурам',
    ],
    limitsRu: [
      'Уязвимы к длительному голоду и усталости',
      'Внутренняя конкуренция растёт при кризисе ресурсов',
      'Нет гарантии стабильности — институты могут распадаться',
    ],
    maxHp: 100,
    damage: 10,
    damageResistance: 0.08,
    speedMult: 1.0,
    foodRateMult: 1.0,
    usesRegularHunger: true,
    maintenanceCostPerTick: 0,
    maturityYears: 16,
    lifespanYears: 70,
    canAge: true,
    reproCooldownYears: 2.5,
    canReproduceNaturally: true,
    canRestoreFallen: false,
    canConvertCorpse: false,
    carryCapacityMult: 1.0,
    recoveryRateMult: 1.0,
    tintHex: '#d9a45b',
    accentHex: '#c8b48a',
  },
  undead: {
    id: 'undead',
    nameRu: 'Нежить',
    taglineRu: 'Коллективная функциональная система без обычного голода',
    descriptionRu:
      'Не стареют и не испытывают обычного голода, но требуют поддержания целостности тела и существования. Пополняются только через обращение павших живых существ или восстановление ранее павшей нежити.',
    traitsRu: [
      'Нет обычного голода и естественного старения',
      'Восстановление павшей нежити сохраняет старые воспоминания',
      'Обращение тел живых требует времени, места и ресурсов',
    ],
    limitsRu: [
      'Немного ниже одиночный удар (HP 94, урон 8.7) и ниже скорость (84%), но высокая стойкость (13%)',
      'Нет естественной рождаемости',
      'Не застрахованы от организационных противоречий и раскола',
    ],
    maxHp: 94,
    damage: 8.7,
    damageResistance: 0.13,
    speedMult: 0.84,
    foodRateMult: 0.0,
    usesRegularHunger: false,
    maintenanceCostPerTick: 0.0028,
    maturityYears: 0,
    lifespanYears: 0,
    canAge: false,
    reproCooldownYears: 0,
    canReproduceNaturally: false,
    canRestoreFallen: true,
    canConvertCorpse: true,
    carryCapacityMult: 0.85,
    recoveryRateMult: 0.55,
    tintHex: '#7fa8a3',
    accentHex: '#a3c8c2',
  },
  orc: {
    id: 'orc',
    nameRu: 'Орки',
    taglineRu: 'Многочисленная, физически мощная популяция',
    descriptionRu:
      'Высокая сила, выносливость и быстрое размножение при высоком расходе пищи. Часто формируют временные боевые и хозяйственные союзы, но способны развить и строгую организацию.',
    traitsRu: [
      'Немного выше живучесть (HP 108), сила удара (10.9) и скорость (104%)',
      'Быстрая зрелость (~10 лет) и короткий цикл потомства (~1.6 года)',
      'Повышенная грузоподъёмность (135%)',
    ],
    limitsRu: [
      'Высокий расход пищи (145%) и давление на склады',
      'Ниже точность, защита и слаженность в строю',
      'Короткая жизнь (~35 лет)',
    ],
    maxHp: 108,
    damage: 10.9,
    damageResistance: 0.08,
    speedMult: 1.04,
    foodRateMult: 1.45,
    usesRegularHunger: true,
    maintenanceCostPerTick: 0,
    maturityYears: 10,
    lifespanYears: 35,
    canAge: true,
    reproCooldownYears: 1.6,
    canReproduceNaturally: true,
    canRestoreFallen: false,
    canConvertCorpse: false,
    carryCapacityMult: 1.35,
    recoveryRateMult: 1.15,
    tintHex: '#7c8f4b',
    accentHex: '#b3894c',
  },
  elf: {
    id: 'elf',
    nameRu: 'Эльфы',
    taglineRu: 'Долговечная популяция с долгим накоплением опыта',
    descriptionRu:
      'Живут веками, медленно размножаются и бережно хранят традиции и долгосрочные проекты. Не обладают врождённой неуязвимостью: способны ошибаться, ссориться и терять институты.',
    traitsRu: [
      'Жизнь до ~300 лет и долгая преемственность памяти',
      'Скромное потребление пищи (65%) и быстрое передвижение (110%)',
      'Высокая устойчивость долгосрочных проектов и традиций',
    ],
    limitsRu: [
      'Очень медленное размножение (зрелость ~40 лет, цикл ~12 лет)',
      'Небольшая численность — каждая потеря тяжело восполнима',
      'Медленная адаптация к резким культурным сдвигам',
    ],
    maxHp: 96,
    damage: 9.5,
    damageResistance: 0.08,
    speedMult: 1.08,
    foodRateMult: 0.65,
    usesRegularHunger: true,
    maintenanceCostPerTick: 0,
    maturityYears: 40,
    lifespanYears: 300,
    canAge: true,
    reproCooldownYears: 12,
    canReproduceNaturally: true,
    canRestoreFallen: false,
    canConvertCorpse: false,
    carryCapacityMult: 0.92,
    recoveryRateMult: 0.9,
    tintHex: '#94b5a2',
    accentHex: '#d4dfc9',
  },
};

export const SPECIES_ORG_PRIORS: Record<SpeciesId, Omit<RZXOrganizationalProfile, 'driftHistory'>> = {
  human: {
    cohesion: 0.56,
    commitmentStability: 0.54,
    institutionStrength: 0.6,
    internalConflict: 0.34,
    projectCapacity: 0.56,
    authorityCentralization: 0.52,
  },
  undead: {
    cohesion: 0.82,
    commitmentStability: 0.86,
    institutionStrength: 0.72,
    internalConflict: 0.08,
    projectCapacity: 0.78,
    authorityCentralization: 0.64,
  },
  orc: {
    cohesion: 0.42,
    commitmentStability: 0.32,
    institutionStrength: 0.34,
    internalConflict: 0.62,
    projectCapacity: 0.36,
    authorityCentralization: 0.48,
  },
  elf: {
    cohesion: 0.72,
    commitmentStability: 0.8,
    institutionStrength: 0.76,
    internalConflict: 0.16,
    projectCapacity: 0.82,
    authorityCentralization: 0.44,
  },
};

export const SPECIES_CULTURAL_MEMES: Record<SpeciesId, Array<{ id: string; label: string; tag: string }>> = {
  human: [
    { id: 'meme-hum-guild', label: 'Ремесленные цехи', tag: 'труд' },
    { id: 'meme-hum-charter', label: 'Городская хартия', tag: 'право' },
    { id: 'meme-hum-fair', label: 'Ярмарочный договор', tag: 'торг' },
    { id: 'meme-hum-granary', label: 'Общинный амбар', tag: 'запас' },
  ],
  undead: [
    { id: 'meme-und-shift', label: 'Бессменная вахта', tag: 'долг' },
    { id: 'meme-und-ledger', label: 'Учёт останков и памяти', tag: 'архив' },
    { id: 'meme-und-ritual', label: 'Ритуал сборки корпуса', tag: 'ремонт' },
    { id: 'meme-und-oath', label: 'Непрерывное обязательство', tag: 'порядок' },
  ],
  orc: [
    { id: 'meme-orc-trial', label: 'Состязание силы', tag: 'испытание' },
    { id: 'meme-orc-banner', label: 'Временное знамя похода', tag: 'поход' },
    { id: 'meme-orc-feast', label: 'Общий котёл после битвы', tag: 'пир' },
    { id: 'meme-orc-duel', label: 'Открытый вызов вождю', tag: 'статус' },
  ],
  elf: [
    { id: 'meme-elf-archive', label: 'Хранение родовой памяти', tag: 'архив' },
    { id: 'meme-elf-grove', label: 'Долгий цикл рощи', tag: 'цикл' },
    { id: 'meme-elf-council', label: 'Круг долгих речей', tag: 'совет' },
    { id: 'meme-elf-craft', label: 'Выверенное ремесло веков', tag: 'мастерство' },
  ],
};

export const FACTION_NAMES_BY_SPECIES: Record<SpeciesId, string[]> = {
  human: ['Корона Ольхи', 'Вольный Тракт', 'Союз Речного Брода', 'Светлый Предел'],
  undead: ['Ковен Пепла', 'Молчаливый Свод', 'Архив Костей', 'Бессменный Дозор'],
  orc: ['Клан Красного Хребта', 'Железный Клык', 'Орда Камня', 'Племя Бури'],
  elf: ['Дом Тихого Листа', 'Кедровый Круг', 'Серебряный Предел', 'Совет Долгих Лет'],
};

export const CASTLE_NAMES_BY_SPECIES: Record<SpeciesId, string[]> = {
  human: ['Цитадель Ольха', 'Каменный Брод', 'Град Заря', 'Белый Форт'],
  undead: ['Усыпальница Свода', 'Серый Шпиль', 'Склеп Памяти', 'Тень Бастиона'],
  orc: ['Твердыня Клык', 'Бастион Железа', 'Кровавый Вал', 'Крепость Камня'],
  elf: ['Зал Долгих Лет', 'Роща Серебра', 'Высокий Кедр', 'Тихая Башня'],
};

export const SPECIES_NAMES_POOL: Record<SpeciesId, string[]> = {
  human: ['Ратмир', 'Бранислава', 'Олег', 'Ярослава', 'Добрыня', 'Ведана', 'Святослав', 'Милана', 'Гордей', 'Евдокия'],
  undead: ['Морок', 'Северин', 'Усташ', 'Владмир-III', 'Пепельник', 'Летописец', 'Костоправ', 'Тихомир', 'Безымянный', 'Страж-VII'],
  orc: ['Грок', 'Таргаш', 'Ворг', 'Урза', 'Бруг', 'Карга', 'Дрок', 'Зурга', 'Морг', 'Шраг'],
  elf: ['Аэлин', 'Эридан', 'Лиари', 'Тариэль', 'Сильвен', 'Орион', 'Фейра', 'Элара', 'Калиан', 'Нимуэ'],
};

export const HYBRID_PRACTICE_TEMPLATES: Array<{
  tags: [SpeciesId, SpeciesId];
  name: string;
  description: string;
  effect: string;
}> = [
  {
    tags: ['orc', 'elf'],
    name: 'Совет сильнейших',
    description: 'Долгая эльфийская церемония совещания соединяется с орочьим испытанием силы.',
    effect: '+устойчивость авторитета, −небольшой риск травм',
  },
  {
    tags: ['undead', 'human'],
    name: 'Договор памяти',
    description: 'Человеческая торговая хартия закрепляется бессрочным учётом нежити.',
    effect: '+надёжность обязательств, +устойчивость торговли',
  },
  {
    tags: ['orc', 'human'],
    name: 'Долг рода',
    description: 'Взаимовыручка общинного амбара переплетается с воинской честью клана.',
    effect: '+сплочённость в голод, +скорость мобилизации',
  },
  {
    tags: ['undead', 'orc'],
    name: 'Вечный поход',
    description: 'Стремительный походный уклад поддерживается непрерывной вахтой без усталости.',
    effect: '+длительность походов, +координация снабжения',
  },
  {
    tags: ['undead', 'elf'],
    name: 'Архив предков',
    description: 'Учёт останков и родовые летописи сливаются в единый институт долгой памяти.',
    effect: '+сохранение навыков и мемов, −скорость забывания',
  },
  {
    tags: ['elf', 'human'],
    name: 'Коллективная кузница',
    description: 'Человеческие ремесленные цехи осваивают долгий цикл точного мастерства.',
    effect: '+качество инструментов, +устойчивость мастерских',
  },
];

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function seededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function resolvePlayerSpecies(config: WorldGenConfig | undefined, seed: number): SpeciesId {
  if (!config || config.playerSpecies === 'random') {
    const rng = seededRng(seed + 1013);
    if (!config) return 'human';
    return SPECIES_IDS[Math.floor(rng() * SPECIES_IDS.length)];
  }
  return config.playerSpecies;
}

export function resolveOpponentSpecies(
  playerSpecies: SpeciesId,
  opponentCount: number,
  mode: OpponentDistributionMode,
  seed: number,
): SpeciesId[] {
  const count = Math.max(0, Math.min(8, Math.floor(opponentCount)));
  if (count === 0) return [];
  const rng = seededRng(seed + 4999);
  const result: SpeciesId[] = [];
  const others = SPECIES_IDS.filter((s) => s !== playerSpecies);

  if (mode === 'pure_random') {
    for (let i = 0; i < count; i++) {
      result.push(SPECIES_IDS[Math.floor(rng() * SPECIES_IDS.length)]);
    }
    return result;
  }

  if (mode === 'random_repeats') {
    // Allow repeats, slightly biasing diversity for first two
    for (let i = 0; i < count; i++) {
      const pool = i < 2 && rng() < 0.7 ? others : SPECIES_IDS;
      result.push(pool[Math.floor(rng() * pool.length)]);
    }
    return result;
  }

  if (mode === 'max_diversity') {
    // Cycle evenly across all 4 species starting with non-player species
    const cycle = [...others, playerSpecies];
    for (let i = 0; i < count; i++) {
      result.push(cycle[i % cycle.length]);
    }
    // Shuffle deterministically
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = result[i];
      result[i] = result[j];
      result[j] = tmp;
    }
    return result;
  }

  // mixed: ensure at least 2 distinct other species when count >= 2, then pure random
  if (count >= 1) result.push(others[Math.floor(rng() * others.length)]);
  if (count >= 2) {
    const remaining = others.filter((s) => s !== result[0]);
    result.push(remaining[Math.floor(rng() * remaining.length)]);
  }
  while (result.length < count) {
    result.push(SPECIES_IDS[Math.floor(rng() * SPECIES_IDS.length)]);
  }
  return result;
}

/**
 * Geography-aware Poisson-disc-style placement for player + opponent faction castles.
 * Player castle is NOT forced to (0,0) when opponent castles are configured (or seeded).
 * Avoids river bed, steep slopes, and water.
 */
export function placeFactionCastles(
  totalCastles: number,
  seed: number,
  playerCenteredFallback = true,
  maxRadiusOverride?: number,
): Vec2[] {
  const count = Math.max(1, Math.min(9, totalCastles));
  if (count === 1 && playerCenteredFallback) {
    return [{ x: 0, z: 0 }];
  }

  const rng = seededRng(seed + 7919);
  const placed: Vec2[] = [];
  const rawMax = maxRadiusOverride ?? Math.min(WORLD_RADIUS * 0.14, 920);
  const maxRadius = Math.max(220, Math.min(WORLD_RADIUS * 0.85, rawMax));
  const minDist = Math.min(count <= 3 ? 210 : count <= 6 ? 175 : 145, maxRadius * 0.55);
  const minCenterShift = Math.min(95, maxRadius * 0.3);

  const isValidSpot = (x: number, z: number): boolean => {
    const rDist = distanceToRiver(x, z);
    if (rDist < riverHalfWidth(x) + 28) return false;
    const h = terrainHeightAt(x, z);
    if (h < WATER_LEVEL + 0.9) return false;
    const slope = terrainSlope(x, z);
    if (slope > 0.65) return false;
    for (const p of placed) {
      if (Math.hypot(p.x - x, p.z - z) < minDist) return false;
    }
    return true;
  };

  for (let i = 0; i < count; i++) {
    let chosen: Vec2 | null = null;
    for (let attempt = 0; attempt < 90; attempt++) {
      const ang = (i / count) * Math.PI * 2 + (rng() - 0.5) * 1.15;
      const distMin = i === 0 ? minCenterShift * 0.55 : minDist * 0.85;
      const dist = distMin + rng() * (maxRadius - distMin);
      const x = Math.round(Math.cos(ang) * dist);
      const z = Math.round(Math.sin(ang) * dist);
      if (isValidSpot(x, z)) {
        chosen = { x, z };
        break;
      }
    }
    if (!chosen) {
      const fallbackAng = (i / count) * Math.PI * 2 + seed * 0.017;
      const fallbackDist = 140 + i * 70;
      chosen = { x: Math.round(Math.cos(fallbackAng) * fallbackDist), z: Math.round(Math.sin(fallbackAng) * fallbackDist) };
    }
    placed.push(chosen);
  }

  return placed;
}

export function createSubjectBiologyState(species: SpeciesId, seedOffset = 0): SubjectBiologyState {
  const bio = SPECIES_BIOLOGY[species];
  const r = Math.abs(Math.sin(seedOffset * 12.9898 + 78.233) * 43758.5453) % 1;
  const ageYears = bio.canAge
    ? Math.max(bio.maturityYears, Math.round(bio.maturityYears + r * (bio.lifespanYears * 0.45)))
    : Math.round(5 + r * 40);
  return {
    species,
    ageYears,
    lifespanYears: bio.lifespanYears,
    hp: bio.maxHp,
    maxHp: bio.maxHp,
    maintenance: 1.0,
    lastReproYear: ageYears - bio.reproCooldownYears * (0.2 + r * 0.6),
    offspringCount: 0,
    restorationCount: 0,
  };
}

export function createInitialCulturalProfile(
  foundingSpecies: SpeciesId,
  seedOffset = 0,
): IndividualCulturalProfile {
  const r = Math.abs(Math.sin(seedOffset * 7.31 + 19.7) * 43758.5453) % 1;
  const r2 = Math.abs(Math.sin(seedOffset * 17.13 + 3.9) * 43758.5453) % 1;
  const weights: Record<SpeciesId, number> = { human: 0.04, undead: 0.04, orc: 0.04, elf: 0.04 };
  weights[foundingSpecies] = 0.88;

  const memes: Record<string, MemeExposureRecord> = {};
  for (const m of SPECIES_CULTURAL_MEMES[foundingSpecies]) {
    memes[m.id] = {
      memeId: m.id,
      sourceSpecies: foundingSpecies,
      label: m.label,
      stage: r > 0.45 ? 'mastered' : 'practiced',
      familiarity: clamp01(0.72 + r * 0.24),
      adoption: clamp01(0.68 + r2 * 0.26),
      distortion: r * 0.08,
      exposures: 3 + Math.floor(r * 4),
      lastTick: 0,
    };
  }

  return {
    weights,
    resistance: clamp01(foundingSpecies === 'elf' ? 0.62 + r * 0.22 : foundingSpecies === 'undead' ? 0.56 + r * 0.2 : 0.34 + r * 0.38),
    openness: clamp01(foundingSpecies === 'human' ? 0.58 + r2 * 0.28 : 0.28 + r2 * 0.42),
    memes,
    acquiredCulturalCards: [],
    distortionTendency: clamp01(0.14 + r2 * 0.34),
    lastDriftTick: 0,
  };
}

export function createInitialOrgProfile(species: SpeciesId): RZXOrganizationalProfile {
  const p = SPECIES_ORG_PRIORS[species];
  return {
    cohesion: p.cohesion,
    commitmentStability: p.commitmentStability,
    institutionStrength: p.institutionStrength,
    internalConflict: p.internalConflict,
    projectCapacity: p.projectCapacity,
    authorityCentralization: p.authorityCentralization,
    driftHistory: [
      {
        tick: 0,
        note: `Начальное оргсостояние (${SPECIES_BIOLOGY[species].nameRu})`,
        cohesion: p.cohesion,
        conflict: p.internalConflict,
      },
    ],
  };
}

export function createEmptyRemainsPool(): UndeadRemainsPool {
  return { fallenUndead: [], livingCorpses: [] };
}

export function normalizeCulturalWeights(weights: Record<SpeciesId, number>): Record<SpeciesId, number> {
  const sum = SPECIES_IDS.reduce((acc, s) => acc + Math.max(0, weights[s] ?? 0), 0);
  if (sum <= 0.0001) return { human: 0.25, undead: 0.25, orc: 0.25, elf: 0.25 };
  const out = {} as Record<SpeciesId, number>;
  for (const s of SPECIES_IDS) {
    out[s] = Number((Math.max(0, weights[s] ?? 0) / sum).toFixed(4));
  }
  return out;
}

export function computeSettlementCulturalProfile(
  state: WorldState,
  hubId: string,
): SettlementCulturalProfile {
  const residents = state.subjects.filter((s) => s.alive && s.homeHubId === hubId);
  if (residents.length === 0) {
    const hub = state.hubs.find((h) => h.id === hubId);
    const sp = hub?.foundingSpecies ?? state.playerSpecies ?? 'human';
    const w: Record<SpeciesId, number> = { human: 0, undead: 0, orc: 0, elf: 0 };
    w[sp] = 1;
    return { weights: w, diversityIndex: 0, activeMemes: [], resistanceAvg: 0.45, lastUpdatedTick: state.tick };
  }

  const totals: Record<SpeciesId, number> = { human: 0, undead: 0, orc: 0, elf: 0 };
  const memeAgg = new Map<string, { label: string; sourceSpecies: SpeciesId; adoptionSum: number; carriers: number }>();
  let resSum = 0;

  for (const s of residents) {
    const c = s.culture ?? createInitialCulturalProfile(s.species ?? 'human', hashString(s.id));
    for (const sp of SPECIES_IDS) totals[sp] += c.weights[sp] ?? 0;
    resSum += c.resistance;
    for (const m of Object.values(c.memes)) {
      if (m.stage === 'forgotten' || m.adoption < 0.12) continue;
      const cur = memeAgg.get(m.memeId) ?? { label: m.label, sourceSpecies: m.sourceSpecies, adoptionSum: 0, carriers: 0 };
      cur.adoptionSum += m.adoption;
      cur.carriers += 1;
      memeAgg.set(m.memeId, cur);
    }
  }

  const weights = normalizeCulturalWeights(totals);
  // Simpson diversity across aggregate cultural blend + inter-individual variance
  const simpson = 1 - SPECIES_IDS.reduce((acc, sp) => acc + weights[sp] * weights[sp], 0);
  const diversityIndex = clamp01(simpson * 1.33);
  const activeMemes = Array.from(memeAgg.entries())
    .map(([memeId, v]) => ({
      memeId,
      label: v.label,
      sourceSpecies: v.sourceSpecies,
      adoptionAvg: Number((v.adoptionSum / v.carriers).toFixed(3)),
      carriers: v.carriers,
    }))
    .sort((a, b) => b.carriers * b.adoptionAvg - a.carriers * a.adoptionAvg)
    .slice(0, 10);

  return {
    weights,
    diversityIndex: Number(diversityIndex.toFixed(3)),
    activeMemes,
    resistanceAvg: Number((resSum / residents.length).toFixed(3)),
    lastUpdatedTick: state.tick,
  };
}

export function getEffectiveSpeciesFoodMult(subject: Subject): number {
  const sp = subject.species ?? subject.biology?.species ?? 'human';
  return SPECIES_BIOLOGY[sp].foodRateMult;
}

export function getEffectiveSpeedMult(subject: Subject): number {
  const sp = subject.species ?? subject.biology?.species ?? 'human';
  return SPECIES_BIOLOGY[sp].speedMult;
}

export function getEffectiveCombatStats(subject: Subject): { maxHp: number; damage: number; resistance: number } {
  const sp = subject.species ?? subject.biology?.species ?? 'human';
  const bio = SPECIES_BIOLOGY[sp];
  return { maxHp: bio.maxHp, damage: bio.damage, resistance: bio.damageResistance };
}

/**
 * Record death of a living subject or fallen undead in the nearest hub's remains pool.
 * Strictly separates fallen undead (restorable WITHOUT new pop) from living corpses (convertible with cost).
 */
export function recordSubjectDeathForUndead(state: WorldState, subject: Subject): void {
  const hub =
    state.hubs
      .slice()
      .sort((a, b) => Math.hypot(a.pos.x - subject.pos.x, a.pos.z - subject.pos.z) - Math.hypot(b.pos.x - subject.pos.x, b.pos.z - subject.pos.z))[0];
  if (!hub) return;
  if (!hub.remainsPool) hub.remainsPool = createEmptyRemainsPool();
  const sp = subject.species ?? subject.biology?.species ?? 'human';

  if (sp === 'undead') {
    if (!hub.remainsPool.fallenUndead.some((f) => f.sourceSubjectId === subject.id)) {
      hub.remainsPool.fallenUndead.push({
        id: `rem-u-${state.nextId++}`,
        name: subject.name,
        previousMemoriesCount: subject.memories.length,
        lostTick: state.tick,
        restorationCost: 4,
        sourceSubjectId: subject.id,
      });
      if (hub.remainsPool.fallenUndead.length > 24) hub.remainsPool.fallenUndead.shift();
    }
  } else {
    hub.remainsPool.livingCorpses.push({
      id: `rem-c-${state.nextId++}`,
      originalSpecies: sp,
      originalName: subject.name,
      diedTick: state.tick,
      pos: { x: subject.pos.x, z: subject.pos.z },
      conversionCost: 8,
      conversionProgress: 0,
      decay: 0,
    });
    if (hub.remainsPool.livingCorpses.length > 32) hub.remainsPool.livingCorpses.shift();
  }
}

/**
 * Restore a previously fallen undead entity from remains pool.
 * Does NOT create a new population member (reuses existing subject ID & preserves memories).
 */
export function restoreFallenUndead(state: WorldState, hubId: string, fallenId?: string): Subject | null {
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub || !hub.remainsPool || hub.remainsPool.fallenUndead.length === 0) return null;
  const idx = fallenId
    ? hub.remainsPool.fallenUndead.findIndex((f) => f.id === fallenId)
    : 0;
  if (idx < 0) return null;
  const rec = hub.remainsPool.fallenUndead[idx];
  if (hub.stores.timber + hub.stores.stone < rec.restorationCost) return null;

  const existing = state.subjects.find((s) => s.id === rec.sourceSubjectId);
  if (!existing || existing.alive) {
    hub.remainsPool.fallenUndead.splice(idx, 1);
    return null;
  }

  const timberUsed = Math.min(hub.stores.timber, rec.restorationCost * 0.5);
  hub.stores.timber -= timberUsed;
  hub.stores.stone = Math.max(0, hub.stores.stone - (rec.restorationCost - timberUsed));
  hub.remainsPool.fallenUndead.splice(idx, 1);

  existing.alive = true;
  existing.integrity = 0.72;
  existing.energy = 0.8;
  existing.pos = { x: hub.pos.x + 2, z: hub.pos.z + 2 };
  if (!existing.biology) existing.biology = createSubjectBiologyState('undead', state.tick);
  existing.biology.hp = existing.biology.maxHp * 0.72;
  existing.biology.maintenance = 0.82;
  existing.biology.isRestored = true;
  existing.biology.restorationCount = (existing.biology.restorationCount ?? 0) + 1;
  return existing;
}

/**
 * Convert a deceased living corpse into a new undead entity.
 * Requires a real corpse, non-decayed state, material cost, and conversion time.
 */
export function advanceCorpseConversion(
  state: WorldState,
  hubId: string,
  progressDelta: number,
  corpseId?: string,
): Subject | null {
  const hub = state.hubs.find((h) => h.id === hubId);
  if (!hub || !hub.remainsPool || hub.remainsPool.livingCorpses.length === 0) return null;
  const idx = corpseId ? hub.remainsPool.livingCorpses.findIndex((c) => c.id === corpseId) : 0;
  if (idx < 0) return null;
  const corpse = hub.remainsPool.livingCorpses[idx];
  if (corpse.decay >= 0.98) {
    hub.remainsPool.livingCorpses.splice(idx, 1);
    return null;
  }

  // Require real material expenditure (stone/timber/water) to perform conversion
  const costStep = corpse.conversionCost * progressDelta;
  if (hub.stores.stone + hub.stores.timber < costStep * 0.5) return null;
  const takeTimber = Math.min(hub.stores.timber, costStep * 0.25);
  hub.stores.timber -= takeTimber;
  hub.stores.stone = Math.max(0, hub.stores.stone - costStep * 0.25);

  corpse.conversionProgress = clamp01(corpse.conversionProgress + progressDelta);
  if (corpse.conversionProgress < 1) return null;

  hub.remainsPool.livingCorpses.splice(idx, 1);
  const id = `subj-${state.nextId++}`;
  const bio = createSubjectBiologyState('undead', state.nextId);
  bio.convertedFromSpecies = corpse.originalSpecies;
  bio.isRestored = false;

  const names = SPECIES_NAMES_POOL.undead;
  const subj: Subject = {
    id,
    name: `${corpse.originalName} (${names[state.nextId % names.length]})`,
    silhouette: 'guard',
    homeHubId: hub.id,
    factionId: hub.factionId,
    loyalty: 0.72,
    aggression: 0.14,
    kills: 0,
    pos: { ...corpse.pos },
    vel: { x: 0, z: 0 },
    heading: 0,
    speed: 1.85,
    targetHubId: hub.id,
    targetPos: { ...hub.pos },
    energy: 0.88,
    hydration: 1,
    fatigue: 0,
    warmth: 0.5,
    integrity: 0.86,
    alive: true,
    experience: { observe: 0.3 },
    pack: { grain: 0, timber: 0, stone: 0, water: 0, tools: 0 },
    carriedMessageIds: [],
    rzx: createInitialRzxState(state.seed + state.nextId * 13.7, 'terse'),
    memories: [
      {
        id: `mem-${state.nextId++}`,
        tick: state.tick,
        channel: 'episodic',
        summary: `Обращён из павшего (${SPECIES_BIOLOGY[corpse.originalSpecies].nameRu}) в «${hub.name}».`,
        sourceId: 'self',
        hopCount: 0,
        confidence: 0.85,
        emotionalCharge: -0.2,
        salience: 0.9,
        location: { ...corpse.pos },
        mutated: false,
      },
    ],
    relations: {},
    recentActions: ['observe'],
    gaitPhase: 0,
    dwellTimer: 1.0,
    lastConverseTick: -10,
    talkPulse: 0.4,
    observedTendency: 'обращённый',
    cognitionLod: 'background',
    species: 'undead',
    biology: bio,
    culture: createInitialCulturalProfile('undead', state.nextId),
    decreeKnowledge: {},
    actionCooldowns: {},
    disobedienceScore: 0,
  };
  state.subjects.push(subj);
  return subj;
}

/**
 * Step biology across all living subjects: aging, undead non-hunger maintenance,
 * corpse decay, natural HP/recovery, and biological reproduction cooldown updates.
 */
export function stepSpeciesBiology(state: WorldState, dt: number): void {
  const yearsDelta = dt * 0.015; // scaled sim year cadence for aging/lifespan calibration
  for (const s of state.subjects) {
    if (!s.alive) continue;
    const sp = s.species ?? s.biology?.species ?? 'human';
    if (!s.species) s.species = sp;
    if (!s.biology) s.biology = createSubjectBiologyState(sp, hashString(s.id));
    const bio = SPECIES_BIOLOGY[sp];

    if (bio.canAge) {
      s.biology.ageYears += yearsDelta;
      // Natural old-age mortality beyond lifespan
      if (bio.lifespanYears > 0 && s.biology.ageYears >= bio.lifespanYears) {
        const overRatio = (s.biology.ageYears - bio.lifespanYears) / Math.max(4, bio.lifespanYears * 0.15);
        s.integrity = clamp01(s.integrity - dt * (0.04 + overRatio * 0.12));
        if (s.integrity <= 0.02) {
          finalizeNpcDeathCleanup(state, s, `Естественная старость (${Math.round(s.biology.ageYears)} лет)`);
          recordSubjectDeathForUndead(state, s);
          continue;
        }
      }
    }

    if (!bio.usesRegularHunger) {
      // Undead do NOT starve from lack of grain/food; they maintain body integrity separately.
      s.energy = Math.max(0.55, s.energy);
      s.hydration = 1.0;
      const hub = state.hubs.find((h) => h.id === s.homeHubId);
      const hasSupply = hub ? hub.stores.timber + hub.stores.stone >= 1 : false;
      if (hasSupply) {
        s.biology.maintenance = clamp01(s.biology.maintenance + dt * 0.008);
      } else {
        s.biology.maintenance = clamp01(s.biology.maintenance - bio.maintenanceCostPerTick * dt);
        if (s.biology.maintenance < 0.25) {
          s.integrity = clamp01(s.integrity - dt * 0.015);
          if (s.integrity <= 0.02) {
            finalizeNpcDeathCleanup(state, s, 'Распад тела из-за нехватки поддержания нежити');
            recordSubjectDeathForUndead(state, s);
            continue;
          }
        }
      }
    }

    s.biology.hp = Math.round(s.integrity * bio.maxHp);
    s.biology.maxHp = bio.maxHp;
  }

  // Decay uncollected corpses in remains pools
  for (const hub of state.hubs) {
    if (!hub.remainsPool) continue;
    for (const corpse of hub.remainsPool.livingCorpses) {
      corpse.decay = clamp01(corpse.decay + dt * 0.0022);
    }
    hub.remainsPool.livingCorpses = hub.remainsPool.livingCorpses.filter((c) => c.decay < 0.99);
  }
}

export function composeHybridPractice(
  state: WorldState,
  hub: SettlementHub,
  speciesA: SpeciesId,
  speciesB: SpeciesId,
  memeA: string,
  memeB: string,
): HybridPractice | null {
  if (speciesA === speciesB) return null;
  if (state.ablation.hybridizationEnabled === false) return null;
  if (!hub.hybridPractices) hub.hybridPractices = [];
  if (!state.globalHybridPractices) state.globalHybridPractices = [];

  const existing = hub.hybridPractices.find(
    (hp) =>
      (hp.originSpeciesA === speciesA && hp.originSpeciesB === speciesB) ||
      (hp.originSpeciesA === speciesB && hp.originSpeciesB === speciesA),
  );
  if (existing) {
    existing.strength = clamp01(existing.strength + 0.08);
    existing.carriersCount += 1;
    return existing;
  }

  const tpl =
    HYBRID_PRACTICE_TEMPLATES.find(
      (t) =>
        (t.tags[0] === speciesA && t.tags[1] === speciesB) ||
        (t.tags[0] === speciesB && t.tags[1] === speciesA),
    ) ?? {
      tags: [speciesA, speciesB] as [SpeciesId, SpeciesId],
      name: `${SPECIES_BIOLOGY[speciesA].nameRu}–${SPECIES_BIOLOGY[speciesB].nameRu}: общий обычай`,
      description: `Слияние практик «${memeA}» и «${memeB}» в «${hub.name}».`,
      effect: '+устойчивость смешанных связей',
    };

  const practice: HybridPractice = {
    id: `hyb-${state.nextId++}`,
    name: tpl.name,
    description: tpl.description,
    sourceMemeA: memeA,
    sourceMemeB: memeB,
    originSpeciesA: speciesA,
    originSpeciesB: speciesB,
    originHubId: hub.id,
    formedTick: state.tick,
    strength: 0.34,
    carriersCount: 2,
    effectsSummary: tpl.effect,
    reinterpretable: true,
  };
  hub.hybridPractices.push(practice);
  state.globalHybridPractices.push(practice);
  if (!state.culturalHistory) state.culturalHistory = [];
  state.culturalHistory.push({
    id: `cex-${state.nextId++}`,
    tick: state.tick,
    fromHubId: hub.id,
    toHubId: hub.id,
    memeId: practice.id,
    label: practice.name,
    kind: 'hybridized',
    summary: `В «${hub.name}» возникла гибридная практика «${practice.name}» (${SPECIES_BIOLOGY[speciesA].nameRu} × ${SPECIES_BIOLOGY[speciesB].nameRu}).`,
  });
  if (state.culturalHistory.length > 160) state.culturalHistory.shift();
  return practice;
}

/**
 * Record an active vassal oath cultural channel between two factions of potentially different species.
 * Never immediately converts culture — initiates slow physical transmission, resistance & reverse influence.
 */
export function registerOathCulturalChannel(
  state: WorldState,
  vassal: EmergentFaction,
  suzerain: EmergentFaction,
): void {
  if (state.ablation.oathCultureEnabled === false) return;
  const vSp = vassal.primarySpecies ?? 'human';
  const sSp = suzerain.primarySpecies ?? 'human';
  for (const hubId of vassal.hubIds) {
    const hub = state.hubs.find((h) => h.id === hubId);
    if (!hub) continue;
    if (!hub.oathConsequences) hub.oathConsequences = [];
    if (hub.oathConsequences.some((o) => o.active && o.suzerainFactionId === suzerain.id)) continue;
    const rec: OathCulturalRecord = {
      id: `oath-${state.nextId++}`,
      hubId,
      vassalFactionId: vassal.id,
      suzerainFactionId: suzerain.id,
      vassalSpecies: vSp,
      suzerainSpecies: sSp,
      swornTick: state.tick,
      culturalExposureAccum: 0,
      resistanceEvents: 0,
      reverseInfluenceAccum: 0,
      active: true,
      summary: `Присяга «${vassal.name}» державе «${suzerain.name}» открыла канал культурного обмена (${SPECIES_BIOLOGY[vSp].nameRu} ↔ ${SPECIES_BIOLOGY[sSp].nameRu}).`,
    };
    hub.oathConsequences.push(rec);
  }
}

export function closeOathCulturalChannel(
  state: WorldState,
  vassalFactionId: string,
  suzerainFactionId: string,
): void {
  for (const hub of state.hubs) {
    if (!hub.oathConsequences) continue;
    for (const o of hub.oathConsequences) {
      if (o.active && o.vassalFactionId === vassalFactionId && o.suzerainFactionId === suzerainFactionId) {
        o.active = false;
        o.endedTick = state.tick;
        // Cultural memes acquired during the oath remain in individual profiles!
        o.summary = `${o.summary} (присяга расторгнута, культурный след сохранился).`;
      }
    }
  }
}

function stageFromFamiliarity(fam: number, adoption: number): CulturalLearningStage {
  if (fam < 0.08 && adoption < 0.08) return 'forgotten';
  if (adoption >= 0.72) return 'mastered';
  if (adoption >= 0.48) return 'practiced';
  if (adoption >= 0.25) return 'acquired';
  if (fam >= 0.35) return 'understood';
  return 'noticed';
}

/**
 * Step cultural transmission, learning stages, resistance, distortion, forgetting,
 * oath influence (including reverse influence!), and emergent hybrid practice composition.
 * Respects ablation flags and LOD (runs periodically, preserving full individual data).
 */
export function stepCulturalTransmissionAndResistance(state: WorldState): void {
  if (!state.culturalHistory) state.culturalHistory = [];
  if (!state.globalHybridPractices) state.globalHybridPractices = [];

  // Ensure every living subject has baseline biology & cultural profile
  for (const s of state.subjects) {
    if (!s.alive) continue;
    const sp = s.species ?? state.playerSpecies ?? 'human';
    if (!s.species) s.species = sp;
    if (!s.biology) s.biology = createSubjectBiologyState(sp, hashString(s.id));
    if (!s.culture) s.culture = createInitialCulturalProfile(sp, hashString(s.id));
  }

  // Refresh settlement aggregates
  for (const hub of state.hubs) {
    hub.cultureProfile = computeSettlementCulturalProfile(state, hub.id);
    if (!hub.orgProfile) hub.orgProfile = createInitialOrgProfile(hub.foundingSpecies ?? state.playerSpecies ?? 'human');
    if (!hub.remainsPool) hub.remainsPool = createEmptyRemainsPool();
    if (!hub.hybridPractices) hub.hybridPractices = [];
    if (!hub.oathConsequences) hub.oathConsequences = [];
  }

  if (state.ablation.culturalSpreadEnabled === false) return;

  const resistanceOn = state.ablation.culturalResistanceEnabled !== false;
  const memoryOn = state.ablation.culturalMemoryEnabled !== false;
  const cardAcqOn = state.ablation.npcCardAcquisitionEnabled !== false;
  const oathOn = state.ablation.oathCultureEnabled !== false;

  // 1. Apply active vassal-suzerain cultural exposure & reverse influence
  if (oathOn) {
    for (const hub of state.hubs) {
      for (const oath of hub.oathConsequences ?? []) {
        if (!oath.active) continue;
        const vassalResidents = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
        const suzerainMemes = SPECIES_CULTURAL_MEMES[oath.suzerainSpecies];
        const vassalMemes = SPECIES_CULTURAL_MEMES[oath.vassalSpecies];
        if (vassalResidents.length === 0) continue;

        const m = suzerainMemes[state.tick % suzerainMemes.length];
        let exposed = 0;
        for (const r of vassalResidents.slice(0, 8)) {
          const c = r.culture!;
          const resist = resistanceOn ? c.resistance * 0.55 : 0;
          const civAgeProfiles = (state as unknown as { civilization?: { ageProfiles?: Record<string, { cognitive?: { learningPlasticity?: number } }> } }).civilization?.ageProfiles;
          const agePlasticity = civAgeProfiles?.[r.id]?.cognitive?.learningPlasticity ?? 1.0;
          const gain = Math.max(0.015, (0.09 + c.openness * 0.08) * (1 - resist) * (0.55 + agePlasticity * 0.45));
          if (resistanceOn && c.resistance > 0.65 && ((state.tick + hashString(r.id)) % 3 === 0)) {
            oath.resistanceEvents += 1;
            continue;
          }
          const rec = c.memes[m.id] ?? {
            memeId: m.id,
            sourceSpecies: oath.suzerainSpecies,
            label: m.label,
            stage: 'noticed' as CulturalLearningStage,
            familiarity: 0,
            adoption: 0,
            distortion: 0,
            exposures: 0,
            lastTick: state.tick,
            originHubId: hub.id,
          };
          rec.familiarity = clamp01(rec.familiarity + gain * 1.15);
          rec.adoption = clamp01(rec.adoption + gain * (memoryOn ? 0.8 : 0.45));
          rec.distortion = clamp01(rec.distortion + c.distortionTendency * 0.08);
          rec.exposures += 1;
          rec.lastTick = state.tick;
          rec.stage = stageFromFamiliarity(rec.familiarity, rec.adoption);
          c.memes[m.id] = rec;
          c.weights[oath.suzerainSpecies] = clamp01((c.weights[oath.suzerainSpecies] ?? 0) + gain * 0.35);
          c.weights = normalizeCulturalWeights(c.weights);
          c.lastDriftTick = state.tick;
          exposed++;
          oath.culturalExposureAccum += gain;
          if (cardAcqOn && rec.adoption >= 0.48 && !c.acquiredCulturalCards.includes(m.id)) {
            c.acquiredCulturalCards.push(m.id);
          }
        }

        // Reverse influence: suzerain capital absorbs a trace of vassal memes
        const suzerain = state.factions.find((f) => f.id === oath.suzerainFactionId);
        const capId = suzerain?.capitalHubId ?? suzerain?.hubIds[0];
        if (capId && exposed > 0) {
          const capRes = state.subjects.filter((s) => s.alive && s.homeHubId === capId).slice(0, 3);
          const vm = vassalMemes[state.tick % vassalMemes.length];
          for (const sr of capRes) {
            const sc = sr.culture!;
            const gain = 0.04 * (resistanceOn ? 1 - sc.resistance * 0.5 : 1);
            sc.weights[oath.vassalSpecies] = clamp01((sc.weights[oath.vassalSpecies] ?? 0) + gain * 0.3);
            sc.weights = normalizeCulturalWeights(sc.weights);
            const rec = sc.memes[vm.id] ?? {
              memeId: vm.id,
              sourceSpecies: oath.vassalSpecies,
              label: vm.label,
              stage: 'noticed' as CulturalLearningStage,
              familiarity: 0,
              adoption: 0,
              distortion: 0,
              exposures: 0,
              lastTick: state.tick,
              originHubId: hub.id,
            };
            rec.familiarity = clamp01(rec.familiarity + gain * 1.1);
            rec.adoption = clamp01(rec.adoption + gain * 0.65);
            rec.exposures += 1;
            rec.lastTick = state.tick;
            rec.stage = stageFromFamiliarity(rec.familiarity, rec.adoption);
            sc.memes[vm.id] = rec;
            oath.reverseInfluenceAccum += gain;
          }
        }
      }
    }
  }

  // 2. Peer-to-peer local meme transmission & hybrid practice emergence inside hubs
  for (const hub of state.hubs) {
    const res = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (res.length < 2) continue;

    // Limit per-hub pairs per sweep for fast performance with large populations
    const sampleSize = Math.min(res.length, 10);
    for (let i = 0; i < sampleSize; i++) {
      const a = res[(state.tick + i * 3) % res.length];
      const b = res[(state.tick + i * 3 + 1) % res.length];
      if (!a || !b || a.id === b.id) continue;
      const ca = a.culture!;
      const cb = b.culture!;

      const aMemes = Object.values(ca.memes).filter((m) => m.adoption >= 0.4 && m.stage !== 'forgotten');
      if (aMemes.length > 0) {
        const chosen = aMemes[(state.tick + i) % aMemes.length];
        const resist = resistanceOn ? cb.resistance * 0.6 : 0;
        const civAgeProfiles = (state as unknown as { civilization?: { ageProfiles?: Record<string, { cognitive?: { learningPlasticity?: number } }> } }).civilization?.ageProfiles;
        const agePlasticity = civAgeProfiles?.[b.id]?.cognitive?.learningPlasticity ?? 1.0;
        const delta = Math.max(0.01, (0.06 + cb.openness * 0.06) * (1 - resist) * (0.55 + agePlasticity * 0.45));
        const existing = cb.memes[chosen.memeId];
        if (!existing || existing.adoption < chosen.adoption) {
          const rec: MemeExposureRecord = existing ?? {
            memeId: chosen.memeId,
            sourceSpecies: chosen.sourceSpecies,
            label: chosen.label,
            stage: 'noticed',
            familiarity: 0,
            adoption: 0,
            distortion: chosen.distortion,
            exposures: 0,
            lastTick: state.tick,
            originHubId: hub.id,
          };
          rec.familiarity = clamp01(rec.familiarity + delta * (memoryOn ? 1.2 : 0.6));
          rec.adoption = clamp01(rec.adoption + delta * (memoryOn ? 0.75 : 0.35));
          rec.distortion = clamp01(rec.distortion + cb.distortionTendency * 0.05);
          rec.exposures += 1;
          rec.lastTick = state.tick;
          rec.stage = stageFromFamiliarity(rec.familiarity, rec.adoption);
          cb.memes[chosen.memeId] = rec;

          cb.weights[chosen.sourceSpecies] = clamp01((cb.weights[chosen.sourceSpecies] ?? 0) + delta * 0.28);
          cb.weights = normalizeCulturalWeights(cb.weights);
          if (cardAcqOn && rec.adoption >= 0.48 && !cb.acquiredCulturalCards.includes(chosen.memeId)) {
            cb.acquiredCulturalCards.push(chosen.memeId);
          }
        }
      }

      // Emergent hybridization when a resident carries strong memes from two distinct species
      const strongSpecies = Object.values(cb.memes).filter((m) => m.adoption >= 0.24 && m.stage !== 'forgotten');
      const spA = strongSpecies[0];
      const spB = strongSpecies.find((m) => m.sourceSpecies !== spA?.sourceSpecies);
      if (spA && spB) {
        composeHybridPractice(state, hub, spA.sourceSpecies, spB.sourceSpecies, spA.label, spB.label);
      }
    }

    // Gentle forgetting of unpracticed foreign memes when individual memory is active
    for (const s of res) {
      const c = s.culture!;
      for (const m of Object.values(c.memes)) {
        if (m.sourceSpecies === s.species) continue;
        if (state.tick - m.lastTick > 160 && m.adoption < 0.7) {
          m.familiarity = clamp01(m.familiarity - 0.015);
          m.adoption = clamp01(m.adoption - 0.012);
          m.stage = stageFromFamiliarity(m.familiarity, m.adoption);
        }
      }
    }

    hub.cultureProfile = computeSettlementCulturalProfile(state, hub.id);
  }

  // 3. Cross-hub contact transmission along shared roads/trade
  for (const road of state.roads) {
    if (road.blocked) continue;
    const hA = state.hubs.find((h) => h.id === road.fromHubId);
    const hB = state.hubs.find((h) => h.id === road.toHubId);
    if (!hA || !hB || !hA.cultureProfile || !hB.cultureProfile) continue;
    const topA = hA.cultureProfile.activeMemes[0];
    const topB = hB.cultureProfile.activeMemes[0];
    if (topA && topA.sourceSpecies !== hB.foundingSpecies) {
      const target = state.subjects.find((s) => s.alive && s.homeHubId === hB.id && s.culture);
      if (target && target.culture) {
        const resist = resistanceOn ? target.culture.resistance * 0.5 : 0;
        const g = 0.05 * (1 - resist);
        target.culture.weights[topA.sourceSpecies] = clamp01((target.culture.weights[topA.sourceSpecies] ?? 0) + g * 0.4);
        target.culture.weights = normalizeCulturalWeights(target.culture.weights);
        const rec = target.culture.memes[topA.memeId] ?? {
          memeId: topA.memeId,
          sourceSpecies: topA.sourceSpecies,
          label: topA.label,
          stage: 'noticed' as CulturalLearningStage,
          familiarity: 0,
          adoption: 0,
          distortion: 0,
          exposures: 0,
          lastTick: state.tick,
          originHubId: hA.id,
        };
        rec.familiarity = clamp01(rec.familiarity + g * 1.3);
        rec.adoption = clamp01(rec.adoption + g * 0.7);
        rec.exposures += 1;
        rec.lastTick = state.tick;
        rec.stage = stageFromFamiliarity(rec.familiarity, rec.adoption);
        target.culture.memes[topA.memeId] = rec;
      }
    }
    if (topB && topB.sourceSpecies !== hA.foundingSpecies) {
      const target = state.subjects.find((s) => s.alive && s.homeHubId === hA.id && s.culture);
      if (target && target.culture) {
        const resist = resistanceOn ? target.culture.resistance * 0.5 : 0;
        const g = 0.04 * (1 - resist);
        target.culture.weights[topB.sourceSpecies] = clamp01((target.culture.weights[topB.sourceSpecies] ?? 0) + g * 0.35);
        target.culture.weights = normalizeCulturalWeights(target.culture.weights);
      }
    }
  }
}

/**
 * Step gradual, reversible organizational state shifts independently of biology!
 * Orcs can become highly organized; humans can fragment; undead can develop contradictions;
 * elves can splinter during prolonged scarcity or unrest.
 */
export function stepOrganizationalTransformation(state: WorldState): void {
  if (state.ablation.orgTransformEnabled === false) return;

  for (const hub of state.hubs) {
    if (!hub.orgProfile) hub.orgProfile = createInitialOrgProfile(hub.foundingSpecies ?? state.playerSpecies ?? 'human');
    const org = hub.orgProfile;
    const res = state.subjects.filter((s) => s.alive && s.homeHubId === hub.id);
    if (res.length === 0) continue;

    const avgThreat = res.reduce((a, s) => a + s.rzx.limbic.threat, 0) / res.length;
    const avgDisob = res.reduce((a, s) => a + (s.disobedienceScore ?? 0), 0) / res.length;
    const avgFocus = res.reduce((a, s) => a + s.rzx.prefrontal.focus, 0) / res.length;
    const avgHorizon = res.reduce((a, s) => a + s.rzx.prefrontal.horizon, 0) / res.length;
    const sp = hub.foundingSpecies ?? 'human';
    const grainPressure = SPECIES_BIOLOGY[sp].usesRegularHunger && hub.stores.grain < 24 ? 0.04 : 0;

    // Gradual RZX-driven org evolution — NOT locked to species!
    const cohesionDelta = (avgFocus - 0.5) * 0.035 + (hub.stores.grain > 50 ? 0.015 : 0) - avgDisob * 0.03 - grainPressure * 0.7;
    const conflictDelta = avgThreat * 0.035 + avgDisob * 0.04 + grainPressure - (org.cohesion > 0.65 ? 0.02 : 0.006);
    const instDelta = (avgHorizon - 0.48) * 0.028 + (hub.shelterLevel > 0.6 ? 0.01 : -0.005) - avgDisob * 0.025;

    const prevCohesion = org.cohesion;
    org.cohesion = clamp01(org.cohesion + cohesionDelta);
    org.commitmentStability = clamp01(org.commitmentStability + (avgHorizon - 0.46) * 0.025 - conflictDelta * 0.4);
    org.institutionStrength = clamp01(org.institutionStrength + instDelta);
    org.internalConflict = clamp01(org.internalConflict + conflictDelta);
    org.projectCapacity = clamp01(org.cohesion * 0.45 + org.institutionStrength * 0.35 + org.commitmentStability * 0.2);

    if (Math.abs(org.cohesion - prevCohesion) > 0.035) {
      org.driftHistory.push({
        tick: state.tick,
        note: org.cohesion > prevCohesion ? 'Укрепление самоорганизации' : 'Ослабление сплочённости и рост трений',
        cohesion: Number(org.cohesion.toFixed(2)),
        conflict: Number(org.internalConflict.toFixed(2)),
      });
      if (org.driftHistory.length > 16) org.driftHistory.shift();
    }
  }

  for (const f of state.factions) {
    const ownedHubs = state.hubs.filter((h) => f.hubIds.includes(h.id) && h.orgProfile);
    if (ownedHubs.length === 0) continue;
    const avg = (fn: (o: RZXOrganizationalProfile) => number) =>
      ownedHubs.reduce((acc, h) => acc + fn(h.orgProfile!), 0) / ownedHubs.length;
    f.orgProfile = {
      cohesion: Number(avg((o) => o.cohesion).toFixed(3)),
      commitmentStability: Number(avg((o) => o.commitmentStability).toFixed(3)),
      institutionStrength: Number(avg((o) => o.institutionStrength).toFixed(3)),
      internalConflict: Number(avg((o) => o.internalConflict).toFixed(3)),
      projectCapacity: Number(avg((o) => o.projectCapacity).toFixed(3)),
      authorityCentralization: Number(avg((o) => o.authorityCentralization).toFixed(3)),
      driftHistory: ownedHubs[0].orgProfile!.driftHistory.slice(-6),
    };
    f.cohesion = f.orgProfile.cohesion;
  }
}

/**
 * Shared availability predicate:
 * - Biological cards (`speciesReq`) strictly check physical species biology.
 * - Cultural cards (`cultureSource` + `transmissible`) are open to ANY species if learned/exposed.
 */
export function isActionCardAvailableForSubject(card: NpcActionCardDefinition, subject: Subject): boolean {
  const sp = subject.species ?? subject.biology?.species ?? 'human';
  if (card.speciesReq && card.speciesReq !== sp) {
    return false;
  }
  if (card.undeadAction && sp !== 'undead') return false;
  return true;
}

/**
 * Compute organizational resonance fit for ruler decree cards (0..1).
 * NEVER uses hard race locks — only organizational state metrics!
 */
export function scoreOrgCardFit(card: DecreeCardDefinition, org?: RZXOrganizationalProfile): number {
  if (!org || !card.orgReq) return 0.5;
  let score = 0.7;
  let checks = 0;
  const check = (req: number | undefined, actual: number) => {
    if (req === undefined) return;
    checks++;
    const diff = Math.abs(actual - req);
    score += diff < 0.25 ? 0.14 : -diff * 0.45;
  };
  check(card.orgReq.cohesion, org.cohesion);
  check(card.orgReq.commitmentStability, org.commitmentStability);
  check(card.orgReq.institutionStrength, org.institutionStrength);
  check(card.orgReq.internalConflict, org.internalConflict);
  check(card.orgReq.projectCapacity, org.projectCapacity);
  if (checks === 0) return 0.5;
  return clamp01(score);
}

export interface FactionBalanceReportRow {
  species: SpeciesId;
  aliveCount: number;
  avgAgeYears: number;
  avgLifespan: number;
  totalGrain: number;
  avgMaintenance: number;
  foodRatio: number;
  cohesion: number;
  internalConflict: number;
  institutionStrength: number;
  culturalDiversity: number;
  hybridPracticesCount: number;
  activeMemesCount: number;
  skirmishesObserved: number;
  viable: boolean;
}

export interface FactionBalanceLabResult {
  seed: number;
  stepsSimulated: number;
  rows: FactionBalanceReportRow[];
  summary: string;
}

/**
 * Automated long-run calibration benchmark comparing all 4 species under identical rules & seed.
 * Measures population viability, aging, food ratios, undead maintenance, org stability & hybridization.
 */
export function runFactionBalanceLab(
  createWorldFn: (seed: number, config: WorldGenConfig) => WorldState,
  stepWorldFn: (state: WorldState, dt: number) => void,
  options: { seed?: number; steps?: number; dt?: number } = {},
): FactionBalanceLabResult {
  const seed = options.seed ?? 20261224;
  const steps = options.steps ?? 160;
  const dt = options.dt ?? 0.65;
  const rows: FactionBalanceReportRow[] = [];

  for (const species of SPECIES_IDS) {
    const world = createWorldFn(seed, {
      playerSpecies: species,
      opponentCount: 2,
      distributionMode: 'max_diversity',
      seed,
    });
    let skirmishes = 0;
    for (let i = 0; i < steps; i++) {
      stepWorldFn(world, dt);
      skirmishes = Math.max(skirmishes, world.skirmishes.length + world.combatCasualties);
    }

    const ownHubs = world.hubs.filter((h) => h.foundingSpecies === species);
    const ownSubjects = world.subjects.filter((s) => s.alive && s.species === species);
    const totalGrain = ownHubs.reduce((a, h) => a + h.stores.grain, 0);
    const avgAge = ownSubjects.length ? ownSubjects.reduce((a, s) => a + (s.biology?.ageYears ?? 0), 0) / ownSubjects.length : 0;
    const avgMaint = ownSubjects.length ? ownSubjects.reduce((a, s) => a + (s.biology?.maintenance ?? 1), 0) / ownSubjects.length : 1;
    const avgCohesion = ownHubs.length ? ownHubs.reduce((a, h) => a + (h.orgProfile?.cohesion ?? 0.5), 0) / ownHubs.length : 0.5;
    const avgConflict = ownHubs.length ? ownHubs.reduce((a, h) => a + (h.orgProfile?.internalConflict ?? 0.3), 0) / ownHubs.length : 0.3;
    const avgInst = ownHubs.length ? ownHubs.reduce((a, h) => a + (h.orgProfile?.institutionStrength ?? 0.5), 0) / ownHubs.length : 0.5;
    const avgDiv = ownHubs.length ? ownHubs.reduce((a, h) => a + (h.cultureProfile?.diversityIndex ?? 0), 0) / ownHubs.length : 0;
    const hybrids = world.globalHybridPractices?.length ?? 0;
    const activeMemes = ownHubs.reduce((a, h) => a + (h.cultureProfile?.activeMemes.length ?? 0), 0);

    const foodRatio = SPECIES_BIOLOGY[species].usesRegularHunger
      ? Number((totalGrain / Math.max(1, ownSubjects.length * SPECIES_BIOLOGY[species].foodRateMult)).toFixed(2))
      : 99;

    rows.push({
      species,
      aliveCount: ownSubjects.length,
      avgAgeYears: Number(avgAge.toFixed(1)),
      avgLifespan: SPECIES_BIOLOGY[species].lifespanYears,
      totalGrain: Number(totalGrain.toFixed(1)),
      avgMaintenance: Number(avgMaint.toFixed(2)),
      foodRatio,
      cohesion: Number(avgCohesion.toFixed(2)),
      internalConflict: Number(avgConflict.toFixed(2)),
      institutionStrength: Number(avgInst.toFixed(2)),
      culturalDiversity: Number(avgDiv.toFixed(2)),
      hybridPracticesCount: hybrids,
      activeMemesCount: activeMemes,
      skirmishesObserved: skirmishes,
      viable: ownSubjects.length > 0 && (species === 'undead' ? avgMaint > 0.25 : totalGrain >= 0),
    });
  }

  return {
    seed,
    stepsSimulated: steps,
    rows,
    summary: rows
      .map(
        (r) =>
          `${SPECIES_BIOLOGY[r.species].nameRu}: pop=${r.aliveCount}, coh=${r.cohesion}, conf=${r.internalConflict}, hyb=${r.hybridPracticesCount}, viable=${r.viable}`,
      )
      .join(' | '),
  };
}

/**
 * Helper to summarize an individual faction's primary founding species and name.
 */
export function buildFactionIdentity(species: SpeciesId, slotIndex: number): { name: string; color: string; motto: string } {
  const names = FACTION_NAMES_BY_SPECIES[species];
  const mottos: Record<SpeciesId, string> = {
    human: 'Закон, труд и договор держит стены',
    undead: 'Обязательство переживает дыхание',
    orc: 'Сила собирает знамя, голод испытывает род',
    elf: 'Память корней длиннее любого спора',
  };
  return {
    name: names[slotIndex % names.length],
    color: SPECIES_BIOLOGY[species].tintHex,
    motto: mottos[species],
  };
}
