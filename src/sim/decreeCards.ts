/**
 * RZX Universal Decree Card Catalog — 120 core decrees across 12 categories (A–L)
 * plus the classic proclamation «Запрет прятаться от дождя» (121).
 *
 * Every card carries a unique multidimensional RZXCardProfile across all 8 Greek
 * tokens, 7 cognitive modes, and 10 operators (including MUTATE), independent
 * absurdity & rarity axes, and functional effectParams that drive real simulation changes.
 */

import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type DecreeCardDefinition,
  type DecreeCategory,
  type DecreeEffectParams,
  type DecreeMessageKind,
  type DecreeTargetScope,
  type ResonantTokenId,
  type RZXCardProfile,
  type RzxMode,
  type RzxOperator,
  type SpeciesId,
  type RZXOrganizationalProfile,
} from './types';
import { hashString } from './rzx';
import { FACTION_LEADER_DECREE_CARDS } from './speciesHostilityCards';

export const REVOKE_CARD_ID = 'decree-revoke';

export const DECREE_CATEGORY_LABELS_RU: Record<DecreeCategory, string> = {
  agriculture: 'Земледелие и урожай',
  food: 'Продовольствие и склады',
  labor: 'Труд и производство',
  construction: 'Строительство и пространство',
  trade: 'Торговля и экономика',
  household: 'Быт и повседневная жизнь',
  guard: 'Охрана, право и наказания',
  taxation: 'Налоги и повинности',
  roads: 'Дороги и курьеры',
  diplomacy: 'Дипломатия и вассалы',
  military: 'Война и мобилизация',
  social: 'Отношения и информация',
};

const CATEGORY_SYSTEMS: Record<DecreeCategory, string[]> = {
  agriculture: ['экономика', 'производство', 'логистика', 'труд'],
  food: ['закрома', 'питание', 'довольство', 'порядок'],
  labor: ['ремесло', 'труд', 'выработка', 'доверие'],
  construction: ['застройка', 'поселение', 'труд', 'ресурсы'],
  trade: ['ярмарки', 'обмен', 'логистика', 'доверие'],
  household: ['быт', 'поведение', 'стража', 'настроение'],
  guard: ['стража', 'право', 'аресты', 'доверие'],
  taxation: ['казна', 'закрома', 'настроение', 'уклонение'],
  roads: ['дороги', 'курьеры', 'связь', 'искажение'],
  diplomacy: ['дипломатия', 'вассалы', 'иерархия', 'легитимность'],
  military: ['армия', 'мобилизация', 'война', 'снабжение'],
  social: ['молва', 'знания', 'когнитивная нагрузка', 'синхронизация'],
};

const CATEGORY_EMBLEMS: Record<DecreeCategory, string> = {
  agriculture: 'wheat',
  food: 'granary',
  labor: 'anvil',
  construction: 'tower',
  trade: 'scale',
  household: 'door',
  guard: 'halberd',
  taxation: 'coin',
  roads: 'scroll',
  diplomacy: 'crown',
  military: 'sword',
  social: 'eye',
};

const CATEGORY_DEFAULT_SCOPES: Record<DecreeCategory, DecreeTargetScope[]> = {
  agriculture: ['realm', 'own-hub', 'vassals'],
  food: ['realm', 'castle', 'own-hub'],
  labor: ['realm', 'castle', 'own-hub'],
  construction: ['realm', 'castle', 'own-hub'],
  trade: ['realm', 'own-hub', 'foreign-hub'],
  household: ['realm', 'castle', 'own-hub'],
  guard: ['realm', 'castle', 'own-hub'],
  taxation: ['realm', 'own-hub', 'vassals'],
  roads: ['realm', 'own-hub', 'vassals'],
  diplomacy: ['vassals', 'foreign-hub', 'realm'],
  military: ['military', 'castle', 'realm'],
  social: ['realm', 'castle', 'own-hub', 'vassals'],
};

const CATEGORY_BASE_TOKENS: Record<DecreeCategory, Partial<Record<ResonantTokenId, number>>> = {
  agriculture: { 'προλεκτικη-κοινοτητα-υφης': 0.72, 'ανασταλτικη-συνενοηση': 0.45, 'αορατη-πυκνωση-επικοινωνιας': 0.38 },
  food: { 'ανασταλτικη-συνενοηση': 0.7, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.56, 'προλεκτικη-κοινοτητα-υφης': 0.5 },
  labor: { 'προλεκτικη-κοινοτητα-υφης': 0.68, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.52, 'αορατη-πυκνωση-επικοινωνιας': 0.48 },
  construction: { 'πολυεστιακη-ημιφωτιση': 0.58, 'προλεκτικη-κοινοτητα-υφης': 0.64, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.54 },
  trade: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.68, 'αορατη-πυκνωση-επικοινωνιας': 0.58, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.5 },
  household: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.62, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.6, 'πολυεστιακη-ημιφωτιση': 0.48 },
  guard: { 'ανασταλτικη-συνενοηση': 0.78, 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.68, 'αορατη-πυκνωση-επικοινωνιας': 0.52 },
  taxation: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.66, 'ανασταλτικη-συνενοηση': 0.62, 'αορατη-πυκνωση-επικοινωνιας': 0.55 },
  roads: { 'αορατη-πυκνωση-επικοινωνιας': 0.78, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.64, 'πολυεστιακη-ημιφωτιση': 0.54 },
  diplomacy: { 'ελασματικη-συνυφανση-καθρεπτισμου': 0.74, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.7, 'αορατη-πυκνωση-επικοινωνιας': 0.6 },
  military: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.76, 'ανασταλτικη-συνενοηση': 0.58, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.5 },
  social: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.76, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.72, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.62 },
};

const clamp01 = (v: number): number => Math.max(0.02, Math.min(0.98, Number(v.toFixed(3))));

function unitNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface DecreeSeedRow {
  code: number;
  category: DecreeCategory;
  title: string;
  description: string;
  absurdity: number;
  rarity: number;
  messageKind: DecreeMessageKind;
  durationKind: DecreeCardDefinition['durationKind'];
  effectParams: DecreeEffectParams;
  emblem?: string;
  scopes?: DecreeTargetScope[];
  orgTradition?: SpeciesId;
  orgReq?: Partial<RZXOrganizationalProfile>;
  speciesBonus?: SpeciesId;
  hybridTags?: string[];
}

function buildDecreeRzxProfile(row: DecreeSeedRow): RZXCardProfile {
  const h = hashString(`${row.code}:${row.category}:${row.title}`);
  const baseTokens = CATEGORY_BASE_TOKENS[row.category];

  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, idx) => {
    const base = baseTokens[tok] ?? 0.28;
    const jitter = (unitNoise(h + idx * 19.7 + row.code * 3.1) - 0.5) * 0.34;
    const absShift =
      tok === 'εντροπικη-πληροφορικοτητα-καθρεπτισμου' || tok === 'πολυεστιακη-ημιφωτιση'
        ? row.absurdity * 0.26
        : tok === 'ανασταλτικη-συνενοηση'
          ? (row.effectParams.guardStrictnessDelta ?? 0) * 0.35 + (row.effectParams.freezesHarvest ? 0.2 : 0)
          : tok === 'μεταδιαλεκτικος-συναισθητικος-συντονισμος'
            ? (row.effectParams.seeksAlliance ? 0.28 : 0) - (row.effectParams.declaresHostility ? 0.2 : 0)
            : 0;
    tokenAffinity[tok] = clamp01(base + jitter + absShift);
  });

  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((mode, idx) => {
    let base = 0.34 + (unitNoise(h * 1.7 + idx * 29.3 + row.code) - 0.5) * 0.32;
    if (mode === 'translogical') base += row.absurdity * 0.42;
    if (mode === 'perceptive-dialectics') base += (row.effectParams.requiresWitness ? 0.22 : 0) + (row.category === 'social' ? 0.16 : 0);
    if (mode === 'entangled-silence') base += row.category === 'food' || row.category === 'guard' ? 0.18 : 0;
    if (mode === 'polyphonic-state') base += row.category === 'social' || row.category === 'diplomacy' ? 0.22 : 0;
    if (mode === 'meta-token-overlap') base += row.absurdity * 0.2 + (row.category === 'roads' ? 0.16 : 0);
    if (mode === 'quantum-resonance') base += row.rarity * 0.24;
    modeAffinity[mode] = clamp01(base);
  });

  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, idx) => {
    let base = 0.32 + (unitNoise(h * 2.3 + idx * 37.9 + row.code * 1.3) - 0.5) * 0.32;
    if (op === 'GLITCH' || op === 'NOISE') base += row.absurdity * 0.38;
    if (op === 'MUTATE') base += row.absurdity * 0.25 + row.rarity * 0.18;
    if (op === 'VOID') base += (row.effectParams.freezesHarvest || row.effectParams.bansRainShelter ? 0.28 : 0);
    if (op === 'DEPTH') base += (row.effectParams.requiresWitness || row.effectParams.guardStrictnessDelta ? 0.24 : 0);
    if (op === 'FLOW') base += (row.category === 'roads' || row.category === 'trade' ? 0.22 : 0);
    if (op === 'RESONATE') base += (row.category === 'social' || row.category === 'diplomacy' ? 0.2 : 0);
    if (op === 'FRACTALIZE') base += (row.category === 'construction' || row.category === 'taxation' ? 0.22 : 0);
    operatorAffinity[op] = clamp01(base);
  });

  const ambiguity = clamp01(0.18 + row.absurdity * 0.45 + (row.category === 'social' || row.category === 'diplomacy' ? 0.16 : 0) + (unitNoise(h + 9) - 0.5) * 0.16);
  const enforcementComplexity = clamp01(
    0.22 +
      (row.effectParams.requiresWitness ? 0.26 : 0) +
      Math.min(0.3, (row.effectParams.laborDrag ?? 0) * 0.8) +
      (row.category === 'household' || row.category === 'social' ? 0.18 : 0) +
      row.absurdity * 0.22,
  );
  const institutionalLoad = clamp01(
    0.2 +
      (row.effectParams.roadLoadDelta ?? 0) * 1.4 +
      (row.effectParams.courierSpeedMult && row.effectParams.courierSpeedMult < 1 ? 0.22 : 0) +
      (row.effectParams.taxGrainPerTick ?? 0) * 0.5 +
      enforcementComplexityBias(row),
  );
  const socialDisruption = clamp01(
    0.16 +
      row.absurdity * 0.44 +
      (row.effectParams.bansRainShelter ? 0.34 : 0) +
      (row.effectParams.freezesHarvest ? 0.28 : 0) +
      (row.effectParams.restrictsFoodAccess ? 0.26 : 0) +
      Math.max(0, -(row.effectParams.grainRateDelta ?? 0)) * 0.9,
  );
  const reversibility = clamp01(
    row.effectParams.declaresHostility
      ? 0.22
      : row.durationKind === 'one-off'
        ? 0.72
        : 0.42 + (1 - row.rarity) * 0.32 - (row.effectParams.bansRainShelter ? 0.1 : 0),
  );

  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: clamp01(row.absurdity),
    rarity: clamp01(row.rarity),
    ambiguity,
    enforcementComplexity,
    institutionalLoad,
    socialDisruption,
    reversibility,
  };
}

// Helper kept local to avoid polluting DecreeSeedRow
function enforcementComplexityBias(row: DecreeSeedRow): number {
  return (row.category === 'roads' || row.category === 'guard' || row.category === 'taxation' ? 0.14 : 0.04) + (row.messageKind === 'directive' ? 0.08 : 0);
}

// Attach internal helper cleanly via wrapper
const RAW_DECREE_ROWS: DecreeSeedRow[] = [
  // === КАТЕГОРИЯ A. ЗЕМЛЕДЕЛИЕ И УРОЖАЙ (001–010) ===
  { code: 1, category: 'agriculture', title: 'Личная доставка зерна', description: 'Каждый хозяин сам несёт свою долю зерна к замковому амбару без тележного найма.', absurdity: 0.42, rarity: 0.22, messageKind: 'directive', durationKind: 'temporary', effectParams: { grainRateDelta: -0.14, laborDrag: 0.18, roadLoadDelta: 0.08, trustDriftDelta: -0.02 } },
  { code: 2, category: 'agriculture', title: 'Запрет сбора урожая до королевского сигнала', description: 'Ни один серп не касается колосьев, пока не придёт печатный знак с башни.', absurdity: 0.56, rarity: 0.38, messageKind: 'directive', durationKind: 'temporary', effectParams: { freezesHarvest: true, grainRateDelta: -0.35, trustDriftDelta: -0.04, guardStrictnessDelta: 0.18 } },
  { code: 3, category: 'agriculture', title: 'Обязательный подсчёт каждого колоса', description: 'Собранный урожай записывают поштучно перед тем, как ссыпать в мешки.', absurdity: 0.84, rarity: 0.54, messageKind: 'directive', durationKind: 'permanent', effectParams: { grainRateDelta: -0.22, laborDrag: 0.24, requiresWitness: true } },
  { code: 4, category: 'agriculture', title: 'Единый день жатвы', description: 'Все поселения обязаны выйти в поле одновременно независимо от погоды и спелости.', absurdity: 0.48, rarity: 0.3, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { grainRateDelta: -0.08, laborDrag: 0.12, roadLoadDelta: 0.05 } },
  { code: 5, category: 'agriculture', title: 'Запрет работы в поле без свидетеля', description: 'Одиночный земледелец считается подозрительным; рядом обязан стоять понятой.', absurdity: 0.72, rarity: 0.42, messageKind: 'directive', durationKind: 'permanent', effectParams: { requiresWitness: true, grainRateDelta: -0.18, laborDrag: 0.16, guardStrictnessDelta: 0.14 } },
  { code: 6, category: 'agriculture', title: 'Обязательная королевская доля с каждого дерева', description: 'Каждая порубка отчисляет часть брёвен напрямую в казну замка.', absurdity: 0.28, rarity: 0.18, messageKind: 'directive', durationKind: 'permanent', effectParams: { timberRateDelta: -0.15, taxGrainPerTick: 0.06, trustDriftDelta: -0.02 } },
  { code: 7, category: 'agriculture', title: 'Запрет выращивания одинаковых культур рядом', description: 'Соседние наделы не смеют сеять один и тот же злак бок о бок.', absurdity: 0.62, rarity: 0.46, messageKind: 'directive', durationKind: 'permanent', effectParams: { grainRateDelta: -0.1, laborDrag: 0.09, rumorRateDelta: 0.04 } },
  { code: 8, category: 'agriculture', title: 'Обязательная регистрация первого снопа', description: 'Первый связанный сноп несут к писарю, прежде чем продолжать жатву.', absurdity: 0.34, rarity: 0.24, messageKind: 'request', durationKind: 'temporary', effectParams: { grainRateDelta: -0.05, laborDrag: 0.06, trustDriftDelta: 0.01 } },
  { code: 9, category: 'agriculture', title: 'Королевское право на последний мешок', description: 'При нехватке хлеба последний мешок любого закрома отходит короне.', absurdity: 0.44, rarity: 0.5, messageKind: 'proclamation', durationKind: 'conditional', effectParams: { restrictsFoodAccess: true, taxGrainPerTick: 0.18, trustDriftDelta: -0.06, guardStrictnessDelta: 0.16 } },
  { code: 10, category: 'agriculture', title: 'Поля должны отдыхать по очереди', description: 'Чередование пара ради долговременной земли ценой временного спада урожая.', absurdity: 0.14, rarity: 0.28, messageKind: 'request', durationKind: 'permanent', effectParams: { grainRateDelta: -0.04, timberRateDelta: 0.04, trustDriftDelta: 0.02 } },

  // === КАТЕГОРИЯ B. ПРОДОВОЛЬСТВИЕ И ХРАНИЛИЩА (011–020) ===
  { code: 11, category: 'food', title: 'Запрет открытия мешка без записи', description: 'Каждая горсть зерна, вынутая из амбара, вносится в книгу учёта.', absurdity: 0.36, rarity: 0.2, messageKind: 'directive', durationKind: 'permanent', effectParams: { laborDrag: 0.08, restrictsFoodAccess: true, guardStrictnessDelta: 0.08 } },
  { code: 12, category: 'food', title: 'Обязательная дегустация королевского запаса', description: 'Хранители пробуют зерно и воду по расписанию, доказывая чистоту припасов.', absurdity: 0.6, rarity: 0.44, messageKind: 'directive', durationKind: 'temporary', effectParams: { grainRateDelta: -0.06, trustDriftDelta: 0.02, rumorRateDelta: 0.05 } },
  { code: 13, category: 'food', title: 'Запрет есть до вечернего сигнала', description: 'Дневной приём пищи объявляется нарушением до удара колокола.', absurdity: 0.78, rarity: 0.58, messageKind: 'directive', durationKind: 'temporary', effectParams: { restrictsFoodAccess: true, laborDrag: 0.18, guardStrictnessDelta: 0.22, trustDriftDelta: -0.05 } },
  { code: 14, category: 'food', title: 'Обязательный обмен первой порцией', description: 'Соседи обязаны поделиться первой ложкой дня ради согласия двора.', absurdity: 0.4, rarity: 0.34, messageKind: 'request', durationKind: 'temporary', effectParams: { trustDriftDelta: 0.04, tradeFrictionDelta: -0.05, rumorRateDelta: 0.04 } },
  { code: 15, category: 'food', title: 'Запрет хранения одинаковой еды в одном помещении', description: 'Мешки разносят по разным навесам, путая расчёт и ускоряя порчу.', absurdity: 0.88, rarity: 0.66, messageKind: 'directive', durationKind: 'permanent', effectParams: { grainRateDelta: -0.16, roadLoadDelta: 0.09, laborDrag: 0.14 } },
  { code: 16, category: 'food', title: 'Каждый склад обязан иметь хранителя настроения', description: 'На амбар назначается человек, отвечающий за бодрость припасов и людей.', absurdity: 0.92, rarity: 0.76, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { laborDrag: 0.1, rumorRateDelta: 0.08, trustDriftDelta: 0.01 } },
  { code: 17, category: 'food', title: 'Запрет выдачи последней порции', description: 'Неприкосновенный остаток нельзя трогать даже при открытом голоде.', absurdity: 0.68, rarity: 0.48, messageKind: 'directive', durationKind: 'conditional', effectParams: { restrictsFoodAccess: true, trustDriftDelta: -0.05, guardStrictnessDelta: 0.15 } },
  { code: 18, category: 'food', title: 'Обязательная проверка запаха запасов', description: 'Каждый обоз и склад проходят осмотр на затхлость перед выдачей.', absurdity: 0.5, rarity: 0.26, messageKind: 'request', durationKind: 'temporary', effectParams: { laborDrag: 0.06, courierSpeedMult: 0.92, trustDriftDelta: 0.01 } },
  { code: 19, category: 'food', title: 'Один общий котёл на несколько хозяйств', description: 'Селения варят общую похлёбку ради экономии дров, но ссорятся за очередь.', absurdity: 0.3, rarity: 0.32, messageKind: 'request', durationKind: 'temporary', effectParams: { timberRateDelta: 0.06, trustDriftDelta: 0.02, rumorRateDelta: 0.06 } },
  { code: 20, category: 'food', title: 'Запрет есть продукты без королевского названия', description: 'Каждой мере хлеба и воды велено дать официальное придворное имя.', absurdity: 0.94, rarity: 0.82, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { restrictsFoodAccess: true, laborDrag: 0.12, rumorRateDelta: 0.14, trustDriftDelta: -0.04 } },

  // === КАТЕГОРИЯ C. ТРУД И ПРОИЗВОДСТВО (021–030) ===
  { code: 21, category: 'labor', title: 'Обязательное приветствие перед началом работы', description: 'Смена начинается с общего оклика, замедляя выход, но сближая людей.', absurdity: 0.34, rarity: 0.16, messageKind: 'request', durationKind: 'permanent', effectParams: { laborDrag: 0.04, trustDriftDelta: 0.02 } },
  { code: 22, category: 'labor', title: 'Запрет двух одинаковых рабочих дней подряд', description: 'Ремесленникам и пахарям велено менять занятие каждые сутки.', absurdity: 0.82, rarity: 0.62, messageKind: 'directive', durationKind: 'temporary', effectParams: { grainRateDelta: -0.1, timberRateDelta: -0.08, stoneRateDelta: -0.08, laborDrag: 0.16 } },
  { code: 23, category: 'labor', title: 'Каждый мастер обязан обучать двух свидетелей', description: 'Ни одна ковка или кладка не ведётся без двух наблюдающих учеников.', absurdity: 0.38, rarity: 0.34, messageKind: 'directive', durationKind: 'permanent', effectParams: { requiresWitness: true, laborDrag: 0.1, stoneRateDelta: 0.04, timberRateDelta: 0.03 } },
  { code: 24, category: 'labor', title: 'Запрет завершать работу без публичного отчёта', description: 'В конце дня каждый обязан громко объявить, сколько сделал.', absurdity: 0.52, rarity: 0.3, messageKind: 'directive', durationKind: 'permanent', effectParams: { laborDrag: 0.09, rumorRateDelta: 0.07, guardStrictnessDelta: 0.06 } },
  { code: 25, category: 'labor', title: 'Обязательная смена инструмента в середине работы', description: 'Работнику велено сменять орудие на полпути независимо от нужды.', absurdity: 0.86, rarity: 0.64, messageKind: 'directive', durationKind: 'temporary', effectParams: { laborDrag: 0.19, stoneRateDelta: -0.09, timberRateDelta: -0.09 } },
  { code: 26, category: 'labor', title: 'Запрет работать в одиночестве', description: 'Любой труд допускается только парами или звеньями.', absurdity: 0.54, rarity: 0.28, messageKind: 'directive', durationKind: 'temporary', effectParams: { requiresWitness: true, laborDrag: 0.12, trustDriftDelta: 0.02 } },
  { code: 27, category: 'labor', title: 'Обязательное подтверждение каждого инструмента', description: 'Перед работой каждый топор, кирку и серп осматривают и отмечают.', absurdity: 0.64, rarity: 0.36, messageKind: 'directive', durationKind: 'permanent', effectParams: { laborDrag: 0.11, stoneRateDelta: -0.04, guardStrictnessDelta: 0.08 } },
  { code: 28, category: 'labor', title: 'Запрет превышать личную норму труда', description: 'Сверхмерное старание карается как попытка нарушить равенство двора.', absurdity: 0.74, rarity: 0.56, messageKind: 'directive', durationKind: 'temporary', effectParams: { grainRateDelta: -0.11, timberRateDelta: -0.1, stoneRateDelta: -0.1, trustDriftDelta: -0.02 } },
  { code: 29, category: 'labor', title: 'Обязательный выходной для рабочего места', description: 'Кузня и навесы обязаны «отдыхать» от мастеров по установленным дням.', absurdity: 0.7, rarity: 0.5, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { stoneRateDelta: -0.07, timberRateDelta: -0.06, trustDriftDelta: 0.03 } },
  { code: 30, category: 'labor', title: 'Каждый работник обязан оставить след присутствия', description: 'Отметка углём или зарубка на столбе подтверждает явку на труд.', absurdity: 0.46, rarity: 0.24, messageKind: 'request', durationKind: 'permanent', effectParams: { laborDrag: 0.05, guardStrictnessDelta: 0.06 } },

  // === КАТЕГОРИЯ D. СТРОИТЕЛЬСТВО И ПРОСТРАНСТВО (031–040) ===
  { code: 31, category: 'construction', title: 'Запрет строить без предварительного измерения тени', description: 'Любая стена ждёт полуденного замера тени прежде укладки первого камня.', absurdity: 0.76, rarity: 0.52, messageKind: 'directive', durationKind: 'permanent', effectParams: { stoneRateDelta: -0.12, timberRateDelta: -0.08, laborDrag: 0.11 } },
  { code: 32, category: 'construction', title: 'Обязательная симметрия соседних домов', description: 'Каждая новая постройка должна зеркалить ближайший сруб.', absurdity: 0.66, rarity: 0.48, messageKind: 'directive', durationKind: 'permanent', effectParams: { stoneRateDelta: -0.09, timberRateDelta: -0.09, laborDrag: 0.1 } },
  { code: 33, category: 'construction', title: 'Каждый новый дом обязан иметь пустую комнату', description: 'Часть материалов отводится под ничем не занятую «комнату тишины».', absurdity: 0.8, rarity: 0.6, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { timberRateDelta: -0.12, stoneRateDelta: -0.1, rumorRateDelta: 0.05 } },
  { code: 34, category: 'construction', title: 'Запрет строительства выше королевского окна', description: 'Никакая кровля не смеет заслонить обзор с замковой башни.', absurdity: 0.32, rarity: 0.36, messageKind: 'directive', durationKind: 'permanent', effectParams: { stoneRateDelta: -0.05, guardStrictnessDelta: 0.07, trustDriftDelta: -0.02 } },
  { code: 35, category: 'construction', title: 'Обязательная регистрация каждого камня', description: 'Каменщики переписывают блоки поштучно до поднятия в кладку.', absurdity: 0.88, rarity: 0.68, messageKind: 'directive', durationKind: 'permanent', effectParams: { stoneRateDelta: -0.22, laborDrag: 0.18, requiresWitness: true } },
  { code: 36, category: 'construction', title: 'Запрет ремонта без свидетелей', description: 'Чинить стены и гати без двух понятых запрещено.', absurdity: 0.58, rarity: 0.32, messageKind: 'directive', durationKind: 'temporary', effectParams: { requiresWitness: true, roadLoadDelta: 0.05, laborDrag: 0.09 } },
  { code: 37, category: 'construction', title: 'Обязательная дверь для каждой стены', description: 'Всякая глухая стена обязана иметь проём, даже если за ним обрыв.', absurdity: 0.9, rarity: 0.78, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { timberRateDelta: -0.14, stoneRateDelta: -0.08, guardStrictnessDelta: -0.04, rumorRateDelta: 0.1 } },
  { code: 38, category: 'construction', title: 'Запрет закрывать старые следы', description: 'Ямы, колеи и зарубки прошлого оставляют нетронутыми как летопись.', absurdity: 0.72, rarity: 0.58, messageKind: 'request', durationKind: 'permanent', effectParams: { roadLoadDelta: 0.11, courierSpeedMult: 0.86, rumorRateDelta: 0.06 } },
  { code: 39, category: 'construction', title: 'Каждый мост обязан иметь наблюдателя', description: 'Переправы получают постоянного дозорного, записывающего каждый проход.', absurdity: 0.28, rarity: 0.26, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: 0.12, roadLoadDelta: -0.03, courierSpeedMult: 0.94 } },
  { code: 40, category: 'construction', title: 'Обязательное переименование улицы после ремонта', description: 'После каждой починки проезд и проход получают новое имя.', absurdity: 0.84, rarity: 0.7, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.82, rumorRateDelta: 0.12, laborDrag: 0.05 } },

  // === КАТЕГОРИЯ E. ТОРГОВЛЯ И ЭКОНОМИКА (041–050) ===
  { code: 41, category: 'trade', title: 'Запрет продажи без приветствия покупателя', description: 'Ярмарочный ряд требует учтивого поклона до показа товара.', absurdity: 0.24, rarity: 0.14, messageKind: 'request', durationKind: 'permanent', effectParams: { tradeFrictionDelta: 0.04, trustDriftDelta: 0.03 } },
  { code: 42, category: 'trade', title: 'Обязательная регистрация намерения купить', description: 'Покупатель заранее заявляет писцу, что именно намерен выменять.', absurdity: 0.62, rarity: 0.42, messageKind: 'directive', durationKind: 'temporary', effectParams: { tradeFrictionDelta: 0.24, laborDrag: 0.07, taxGrainPerTick: 0.05 } },
  { code: 43, category: 'trade', title: 'Запрет продавать последний товар каждого вида', description: 'Один образец обязан оставаться на прилавке для полноты вида.', absurdity: 0.52, rarity: 0.34, messageKind: 'directive', durationKind: 'temporary', effectParams: { tradeFrictionDelta: 0.14, grainRateDelta: -0.03 } },
  { code: 44, category: 'trade', title: 'Обязательная скидка родственнику правителя', description: 'Любой назвавшийся роднёй замка требует половину цены.', absurdity: 0.68, rarity: 0.52, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { tradeFrictionDelta: 0.18, trustDriftDelta: -0.05, rumorRateDelta: 0.08 } },
  { code: 45, category: 'trade', title: 'Запрет торговаться после первого согласия', description: 'Сказанное слово держится как печать; торг ускоряется, но ссоры растут.', absurdity: 0.22, rarity: 0.24, messageKind: 'directive', durationKind: 'permanent', effectParams: { tradeFrictionDelta: -0.08, trustDriftDelta: 0.01 } },
  { code: 46, category: 'trade', title: 'Каждый рынок обязан иметь молчаливый час', description: 'В разгар торга вводится час безмолвного обмена жестами.', absurdity: 0.74, rarity: 0.58, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { tradeFrictionDelta: 0.16, rumorRateDelta: -0.04, trustDriftDelta: 0.02 } },
  { code: 47, category: 'trade', title: 'Обязательный налог на мелкую сдачу', description: 'Дробные меры и остатки обмена отходят в пользу короны.', absurdity: 0.58, rarity: 0.4, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.14, tradeFrictionDelta: 0.15, trustDriftDelta: -0.03 } },
  { code: 48, category: 'trade', title: 'Запрет торговли до проверки товара соседом', description: 'Сторонний свидетель подтверждает качество каждого вьюка.', absurdity: 0.46, rarity: 0.3, messageKind: 'directive', durationKind: 'temporary', effectParams: { requiresWitness: true, tradeFrictionDelta: 0.16, trustDriftDelta: 0.02 } },
  { code: 49, category: 'trade', title: 'Каждый торговец обязан иметь запасной товар', description: 'На случай провала сделки купец возит лишний груз, утяжеляя дороги.', absurdity: 0.44, rarity: 0.36, messageKind: 'request', durationKind: 'permanent', effectParams: { roadLoadDelta: 0.08, tradeFrictionDelta: 0.08, courierSpeedMult: 0.92 } },
  { code: 50, category: 'trade', title: 'Обязательная публичная демонстрация каждой сделки', description: 'Каждый обмен поднимают над толпой для всеобщего обозрения.', absurdity: 0.6, rarity: 0.44, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { tradeFrictionDelta: 0.14, rumorRateDelta: 0.09, trustDriftDelta: -0.01 } },

  // === КАТЕГОРИЯ F. БЫТ И ПОВСЕДНЕВНАЯ ЖИЗНЬ (051–060) ===
  { code: 51, category: 'household', title: 'Обязательное разрешение на перестановку мебели', description: 'Даже сдвиг скамьи требует разрешения старосты.', absurdity: 0.82, rarity: 0.6, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: 0.12, trustDriftDelta: -0.03, rumorRateDelta: 0.08 } },
  { code: 52, category: 'household', title: 'Запрет спать лицом к стене', description: 'Стража заглядывает в окна, проверяя положение спящих жителей.', absurdity: 0.94, rarity: 0.8, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: 0.22, laborDrag: 0.1, trustDriftDelta: -0.06, rumorRateDelta: 0.12 } },
  { code: 53, category: 'household', title: 'Каждый дом обязан иметь гостевое место', description: 'У каждого очага оставляют свободную лавку для прохожего путника.', absurdity: 0.2, rarity: 0.22, messageKind: 'request', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.04, rumorRateDelta: 0.05 } },
  { code: 54, category: 'household', title: 'Обязательный отчёт о количестве стульев', description: 'Старшина двора еженедельно подаёт перепись сидений и табуретов.', absurdity: 0.88, rarity: 0.72, messageKind: 'directive', durationKind: 'temporary', effectParams: { laborDrag: 0.08, courierSpeedMult: 0.92, rumorRateDelta: 0.09 } },
  { code: 55, category: 'household', title: 'Запрет пользоваться одной дверью дважды подряд', description: 'Выйдя через порог, жилец обязан вернуться другим путём.', absurdity: 0.92, rarity: 0.84, messageKind: 'directive', durationKind: 'temporary', effectParams: { laborDrag: 0.14, guardStrictnessDelta: 0.16, trustDriftDelta: -0.05, rumorRateDelta: 0.11 } },
  { code: 56, category: 'household', title: 'Обязательное семейное собрание перед ужином', description: 'Семьи обязаны обсудить дневные дела до того, как сядут за стол.', absurdity: 0.34, rarity: 0.26, messageKind: 'request', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.05, trustDriftDelta: 0.03 } },
  { code: 57, category: 'household', title: 'Запрет хранить пустые сосуды', description: 'Любая пустая бадья или кувшин подлежат немедленному наполнению или сдаче.', absurdity: 0.66, rarity: 0.46, messageKind: 'directive', durationKind: 'temporary', effectParams: { laborDrag: 0.09, restrictsFoodAccess: true, trustDriftDelta: -0.02 } },
  { code: 58, category: 'household', title: 'Обязательная регистрация домашнего шума', description: 'Каждый спор, песня или стук записываются в книгу квартала.', absurdity: 0.78, rarity: 0.64, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: 0.18, rumorRateDelta: 0.09, trustDriftDelta: -0.04 } },
  { code: 59, category: 'household', title: 'Запрет оставлять незаконченные разговоры', description: 'Прерванную беседу надлежит довести до конца в присутствии свидетеля.', absurdity: 0.8, rarity: 0.68, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { requiresWitness: true, rumorRateDelta: 0.12, laborDrag: 0.06 } },
  { code: 60, category: 'household', title: 'Обязательное еженедельное подтверждение проживания', description: 'Каждый житель отмечает у ворот, что всё ещё живёт на прежнем месте.', absurdity: 0.48, rarity: 0.34, messageKind: 'directive', durationKind: 'permanent', effectParams: { laborDrag: 0.07, guardStrictnessDelta: 0.1 } },

  // === КАТЕГОРИЯ G. ОХРАНА, ПРАВО И НАКАЗАНИЯ (061–070) ===
  { code: 61, category: 'guard', title: 'Обязательное предупреждение перед подозрением', description: 'Стражник обязан заранее объявить человеку, что собирается его подозревать.', absurdity: 0.68, rarity: 0.46, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: -0.06, trustDriftDelta: 0.03, rumorRateDelta: 0.07 } },
  { code: 62, category: 'guard', title: 'Запрет задерживать человека без второго стражника', description: 'Одиночный арест признаётся недействительным, требуя парного дозора.', absurdity: 0.24, rarity: 0.28, messageKind: 'directive', durationKind: 'permanent', effectParams: { requiresWitness: true, guardStrictnessDelta: -0.04, trustDriftDelta: 0.04 } },
  { code: 63, category: 'guard', title: 'Каждый арестованный обязан объяснить своё присутствие', description: 'Допрос ведётся прямо на площади на глазах у соседей.', absurdity: 0.32, rarity: 0.22, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: 0.12, rumorRateDelta: 0.08 } },
  { code: 64, category: 'guard', title: 'Запрет патрулировать один маршрут дважды подряд', description: 'Стража петляет случайными тропами, сбивая контрабанду и себя самих.', absurdity: 0.56, rarity: 0.42, messageKind: 'directive', durationKind: 'temporary', effectParams: { guardStrictnessDelta: 0.08, roadLoadDelta: 0.04, courierSpeedMult: 0.96 } },
  { code: 65, category: 'guard', title: 'Обязательная регистрация каждого крика', description: 'Любой громкий возглас на улице вносится в дозорную тетрадь.', absurdity: 0.76, rarity: 0.58, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: 0.18, rumorRateDelta: 0.09, trustDriftDelta: -0.03 } },
  { code: 66, category: 'guard', title: 'Запрет арестовывать без объяснения будущего наказания', description: 'Стража обязана описать последствия ещё до надевания верёвки.', absurdity: 0.4, rarity: 0.34, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: -0.02, trustDriftDelta: 0.03 } },
  { code: 67, category: 'guard', title: 'Обязательное присутствие свидетеля при наказании', description: 'Любое взыскание вершится строго при понятых из того же поселения.', absurdity: 0.22, rarity: 0.26, messageKind: 'directive', durationKind: 'permanent', effectParams: { requiresWitness: true, trustDriftDelta: 0.02, guardStrictnessDelta: 0.06 } },
  { code: 68, category: 'guard', title: 'Запрет стражникам молчать при встрече с нарушителем', description: 'Дозорный обязан немедленно выкрикнуть статью указа при малейшей провинности.', absurdity: 0.62, rarity: 0.48, messageKind: 'directive', durationKind: 'temporary', effectParams: { guardStrictnessDelta: 0.2, rumorRateDelta: 0.1, trustDriftDelta: -0.03 } },
  { code: 69, category: 'guard', title: 'Каждый заключённый обязан иметь надзирателя с именем', description: 'Личная ответственность стражника за судьбу каждого арестованного.', absurdity: 0.36, rarity: 0.3, messageKind: 'directive', durationKind: 'permanent', effectParams: { laborDrag: 0.06, guardStrictnessDelta: 0.1 } },
  { code: 70, category: 'guard', title: 'Обязательное повторное подтверждение наказания', description: 'Любой приговор утверждается дважды отдельным гонцом из замка.', absurdity: 0.48, rarity: 0.44, messageKind: 'directive', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.88, guardStrictnessDelta: -0.04, trustDriftDelta: 0.02 } },

  // === КАТЕГОРИЯ H. НАЛОГИ И ОБЯЗАННОСТИ (071–080) ===
  { code: 71, category: 'taxation', title: 'Налог на незавершённые дела', description: 'Каждый брошенный ремонт или долгий спор облагается зерновой пеней.', absurdity: 0.72, rarity: 0.56, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.22, laborDrag: 0.09, trustDriftDelta: -0.04 } },
  { code: 72, category: 'taxation', title: 'Обязательный налог на использование собственной двери', description: 'Всякий дом вносит пошлину за сам факт выхода на общую улицу.', absurdity: 0.9, rarity: 0.78, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.28, trustDriftDelta: -0.08, guardStrictnessDelta: 0.14 } },
  { code: 73, category: 'taxation', title: 'Сбор за отсутствие жалоб', description: 'Кто молчит о проблемах, подозревается в сокрытии и платит пошлину.', absurdity: 0.94, rarity: 0.86, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { taxGrainPerTick: 0.2, rumorRateDelta: 0.18, trustDriftDelta: -0.06 } },
  { code: 74, category: 'taxation', title: 'Обязательная ежегодная декларация пустых запасов', description: 'Хозяева обязаны письменно доказать, чего именно у них нет.', absurdity: 0.84, rarity: 0.62, messageKind: 'directive', durationKind: 'temporary', effectParams: { laborDrag: 0.1, taxGrainPerTick: 0.08, rumorRateDelta: 0.07 } },
  { code: 75, category: 'taxation', title: 'Налог на неиспользуемую площадь', description: 'Любой пустующий участок облагается долей зерна в казну.', absurdity: 0.34, rarity: 0.3, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.18, grainRateDelta: 0.05, trustDriftDelta: -0.02 } },
  { code: 76, category: 'taxation', title: 'Обязательная передача части каждого подарка', description: 'Даже мирный дар между соседями делится с замком.', absurdity: 0.58, rarity: 0.44, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.15, tradeFrictionDelta: 0.12, trustDriftDelta: -0.05 } },
  { code: 77, category: 'taxation', title: 'Сбор за каждую смену владельца вещи', description: 'Пошлина с любого обмена или передачи инструмента из рук в руки.', absurdity: 0.44, rarity: 0.34, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.16, tradeFrictionDelta: 0.16 } },
  { code: 78, category: 'taxation', title: 'Обязательная доля за право не участвовать', description: 'Нежелание идти в общее дело выкупается повышенной данью.', absurdity: 0.52, rarity: 0.42, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { taxGrainPerTick: 0.24, trustDriftDelta: -0.03 } },
  { code: 79, category: 'taxation', title: 'Налог на хранение собственных инструментов', description: 'Личные топоры и серпы облагаются сбором за бережливость.', absurdity: 0.86, rarity: 0.7, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.2, stoneRateDelta: -0.07, timberRateDelta: -0.07, trustDriftDelta: -0.06 } },
  { code: 80, category: 'taxation', title: 'Обязательный отчёт о потраченных налогах', description: 'Замок сам обязуется публично оглашать, куда ушёл каждый мешок дани.', absurdity: 0.18, rarity: 0.48, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.06, laborDrag: 0.05, rumorRateDelta: -0.04 } },

  // === КАТЕГОРИЯ I. ДОРОГИ И КУРЬЕРЫ (081–090) ===
  { code: 81, category: 'roads', title: 'Обязательное приветствие курьера', description: 'Прохожие уступают дорогу и окликают гонца, ускоряя почту.', absurdity: 0.26, rarity: 0.16, messageKind: 'request', durationKind: 'permanent', effectParams: { courierSpeedMult: 1.12, trustDriftDelta: 0.02 } },
  { code: 82, category: 'roads', title: 'Запрет курьерам пользоваться одной дорогой дважды', description: 'Гонцы обязаны каждый раз искать обходной путь.', absurdity: 0.78, rarity: 0.62, messageKind: 'directive', durationKind: 'temporary', effectParams: { courierSpeedMult: 0.62, roadLoadDelta: 0.07, rumorRateDelta: 0.08 } },
  { code: 83, category: 'roads', title: 'Обязательная регистрация каждой остановки', description: 'На каждом привале курьер ставит отметку о часе и погоде.', absurdity: 0.5, rarity: 0.32, messageKind: 'directive', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.84, laborDrag: 0.05 } },
  { code: 84, category: 'roads', title: 'Запрет доставлять сообщение без свидетеля', description: 'Передача грамоты считается действительной только при третьем лице.', absurdity: 0.54, rarity: 0.38, messageKind: 'directive', durationKind: 'permanent', effectParams: { requiresWitness: true, courierSpeedMult: 0.82, trustDriftDelta: 0.02 } },
  { code: 85, category: 'roads', title: 'Каждый мост обязан получить письмо', description: 'Каждому переходу через реку отправляют символическое почтовое донесение.', absurdity: 0.96, rarity: 0.9, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { roadLoadDelta: 0.12, courierSpeedMult: 0.72, rumorRateDelta: 0.16 } },
  { code: 86, category: 'roads', title: 'Запрет передавать сообщение сразу после прибытия', description: 'Гонец обязан выдержать паузу тишины, прежде чем вскрыть печать.', absurdity: 0.7, rarity: 0.54, messageKind: 'directive', durationKind: 'temporary', effectParams: { courierSpeedMult: 0.68, rumorRateDelta: 0.1 } },
  { code: 87, category: 'roads', title: 'Обязательный отчёт о погоде для каждого получателя', description: 'Каждое письмо дополняется подробным описанием тумана и сырости.', absurdity: 0.56, rarity: 0.36, messageKind: 'request', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.92, rumorRateDelta: 0.03 } },
  { code: 88, category: 'roads', title: 'Запрет курьеру сообщать плохие новости первым', description: 'Неприятную весть гонец обязан прятать после двух добрых слов.', absurdity: 0.74, rarity: 0.6, messageKind: 'directive', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.14, courierSpeedMult: 0.88, trustDriftDelta: -0.02 } },
  { code: 89, category: 'roads', title: 'Обязательная проверка имени получателя тремя способами', description: 'Идентичность адресата сверяют по голосу, печати и поручительству.', absurdity: 0.44, rarity: 0.3, messageKind: 'directive', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.8, trustDriftDelta: 0.02 } },
  { code: 90, category: 'roads', title: 'Каждый курьер обязан возвращаться с ответом', description: 'Пустой обратный путь запрещён — гонец обязан принести хоть слух.', absurdity: 0.3, rarity: 0.24, messageKind: 'directive', durationKind: 'permanent', effectParams: { roadLoadDelta: 0.05, courierSpeedMult: 0.94, rumorRateDelta: 0.06 } },

  // === КАТЕГОРИЯ J. ДИПЛОМАТИЯ И ВАССАЛЬНАЯ ИЕРАРХИЯ (091–100) ===
  { code: 91, category: 'diplomacy', title: 'Обязательное подтверждение лояльности при каждой встрече', description: 'Местные лидеры повторяют формулу присяги при любом разговоре.', absurdity: 0.42, rarity: 0.28, messageKind: 'directive', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.02, rumorRateDelta: 0.05 }, scopes: ['vassals', 'realm'] },
  { code: 92, category: 'diplomacy', title: 'Запрет вассалу отвечать сразу', description: 'Наместник обязан выждать перед ответом на королевский запрос.', absurdity: 0.68, rarity: 0.52, messageKind: 'directive', durationKind: 'temporary', effectParams: { courierSpeedMult: 0.78, rumorRateDelta: 0.08 }, scopes: ['vassals'] },
  { code: 93, category: 'diplomacy', title: 'Обязательный свидетель при встрече двух лидеров', description: 'Любой разговор старост фиксируется нейтральным очевидцем.', absurdity: 0.26, rarity: 0.24, messageKind: 'directive', durationKind: 'permanent', effectParams: { requiresWitness: true, seeksAlliance: true, trustDriftDelta: 0.03 }, scopes: ['vassals', 'foreign-hub', 'realm'] },
  { code: 94, category: 'diplomacy', title: 'Запрет менять решение без повторного объявления', description: 'Любой разворот политики требует нового печатного указа.', absurdity: 0.32, rarity: 0.32, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.9, trustDriftDelta: 0.04 }, scopes: ['realm', 'vassals'] },
  { code: 95, category: 'diplomacy', title: 'Каждый вассал обязан иметь запасного вассала', description: 'Дублирование власти создаёт путаницу и внутреннюю конкуренцию.', absurdity: 0.84, rarity: 0.74, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.14, trustDriftDelta: -0.04 }, scopes: ['vassals', 'realm'] },
  { code: 96, category: 'diplomacy', title: 'Обязательная передача жалобы через три уровня власти', description: 'Любая просьба проходит лишние ступени, замедляя отклик.', absurdity: 0.58, rarity: 0.44, messageKind: 'directive', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.66, trustDriftDelta: -0.05 }, scopes: ['vassals', 'realm'] },
  { code: 97, category: 'diplomacy', title: 'Запрет вассалам использовать одинаковые титулы', description: 'Каждый лидер обязан изобрести неповторимое звание своего двора.', absurdity: 0.76, rarity: 0.62, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.1, trustDriftDelta: -0.01 }, scopes: ['vassals'] },
  { code: 98, category: 'diplomacy', title: 'Обязательный обмен символами подчинения', description: 'Встречи сопровождаются передачей жетона или ленты в знак союза.', absurdity: 0.38, rarity: 0.36, messageKind: 'request', durationKind: 'temporary', effectParams: { seeksAlliance: true, trustDriftDelta: 0.04 }, scopes: ['vassals', 'foreign-hub'] },
  { code: 99, category: 'diplomacy', title: 'Запрет объявлять решение без предварительного одобрения соседа', description: 'Смежные узлы связывают руки друг другу взаимным вето.', absurdity: 0.64, rarity: 0.58, messageKind: 'directive', durationKind: 'permanent', effectParams: { seeksAlliance: true, tradeFrictionDelta: 0.14, courierSpeedMult: 0.84 }, scopes: ['foreign-hub', 'vassals', 'realm'] },
  { code: 100, category: 'diplomacy', title: 'Обязательное повторение указа вышестоящего правителя своими словами', description: 'Каждый наместник переписывает королевский закон — искажая его смысл.', absurdity: 0.72, rarity: 0.66, messageKind: 'directive', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.18, courierSpeedMult: 0.88, trustDriftDelta: -0.02 }, scopes: ['vassals', 'realm'] },

  // === КАТЕГОРИЯ K. ВОЙНА И ВОЕННОЕ УПРАВЛЕНИЕ (101–110) ===
  { code: 101, category: 'military', title: 'Обязательный сбор армии поимённо', description: 'Каждый воин выкликается по имени до выхода за ворота.', absurdity: 0.24, rarity: 0.26, messageKind: 'directive', durationKind: 'one-off', effectParams: { militaryMobilize: true, laborDrag: 0.14, guardStrictnessDelta: 0.12 }, scopes: ['military', 'castle', 'realm'] },
  { code: 102, category: 'military', title: 'Запрет выступать в поход без прощания', description: 'Отряды обязаны попрощаться с каждым очагом своего поселения.', absurdity: 0.52, rarity: 0.4, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { militaryMobilize: true, courierSpeedMult: 0.82, trustDriftDelta: 0.03 }, scopes: ['military', 'own-hub'] },
  { code: 103, category: 'military', title: 'Обязательная регистрация каждого шага армии', description: 'Обозный писец фиксирует каждый переход, резко замедляя колонну.', absurdity: 0.86, rarity: 0.72, messageKind: 'directive', durationKind: 'temporary', effectParams: { courierSpeedMult: 0.65, roadLoadDelta: 0.1, laborDrag: 0.12 }, scopes: ['military'] },
  { code: 104, category: 'military', title: 'Запрет двум отрядам идти рядом', description: 'Раздельные колонны снижают стройность удара и путают приказы.', absurdity: 0.62, rarity: 0.48, messageKind: 'directive', durationKind: 'temporary', effectParams: { roadLoadDelta: 0.09, militaryMobilize: true, rumorRateDelta: 0.07 }, scopes: ['military'] },
  { code: 105, category: 'military', title: 'Каждый воин обязан иметь запасной приказ', description: 'При потере связи боец действует по второму запечатанному листку.', absurdity: 0.36, rarity: 0.38, messageKind: 'directive', durationKind: 'permanent', effectParams: { militaryMobilize: true, guardStrictnessDelta: 0.09 }, scopes: ['military', 'castle'] },
  { code: 106, category: 'military', title: 'Запрет атаковать без объявления намерения', description: 'Перед схваткой направляют глашатая — честь растёт, внезапность гибнет.', absurdity: 0.46, rarity: 0.44, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { declaresHostility: true, trustDriftDelta: 0.03, rumorRateDelta: 0.1 }, scopes: ['military', 'foreign-hub'] },
  { code: 107, category: 'military', title: 'Обязательная проверка настроения перед мобилизацией', description: 'Перед сбором полков старосты опрашивают людей о страхе и усталости.', absurdity: 0.4, rarity: 0.34, messageKind: 'request', durationKind: 'temporary', effectParams: { militaryMobilize: true, trustDriftDelta: 0.04, laborDrag: 0.08 }, scopes: ['military', 'realm'] },
  { code: 108, category: 'military', title: 'Запрет возвращаться по той же дороге', description: 'Отступив или победив, отряд обязан искать новую тропу домой.', absurdity: 0.72, rarity: 0.6, messageKind: 'directive', durationKind: 'temporary', effectParams: { roadLoadDelta: 0.12, courierSpeedMult: 0.76 }, scopes: ['military'] },
  { code: 109, category: 'military', title: 'Обязательная передача трофея местному лидеру', description: 'Добыча не делится сразу, а идёт на стол наместнику для распределения.', absurdity: 0.34, rarity: 0.32, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.14, trustDriftDelta: -0.02 }, scopes: ['military', 'vassals'] },
  { code: 110, category: 'military', title: 'Запрет начинать осаду без приглашения свидетеля', description: 'Штурм чужих стен требует нейтрального наблюдателя от соседей.', absurdity: 0.78, rarity: 0.76, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { requiresWitness: true, declaresHostility: true, rumorRateDelta: 0.12 }, scopes: ['military', 'foreign-hub'] },

  // === КАТЕГОРИЯ L. СОЦИАЛЬНЫЕ ОТНОШЕНИЯ И ИНФОРМАЦИЯ (111–120) ===
  { code: 111, category: 'social', title: 'Обязательное подтверждение знакомства', description: 'Прежде чем говорить о деле, жители обязаны назвать общих знакомых.', absurdity: 0.42, rarity: 0.28, messageKind: 'request', durationKind: 'permanent', effectParams: { rumorRateDelta: -0.04, trustDriftDelta: 0.03 } },
  { code: 112, category: 'social', title: 'Запрет распространять слух без указания источника', description: 'Всякая молва без имени свидетеля считается пустой выдумкой.', absurdity: 0.22, rarity: 0.32, messageKind: 'directive', durationKind: 'permanent', effectParams: { rumorRateDelta: -0.1, requiresWitness: true, guardStrictnessDelta: 0.08 } },
  { code: 113, category: 'social', title: 'Обязательное повторение чужого мнения перед возражением', description: 'Спорить разрешено лишь после того, как точно пересказал слова соседа.', absurdity: 0.34, rarity: 0.4, messageKind: 'request', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.05, laborDrag: 0.04 } },
  { code: 114, category: 'social', title: 'Запрет иметь одного и того же лучшего друга два месяца подряд', description: 'Привязанности велено чередовать, разрушая тесные кружки и сговоры.', absurdity: 0.94, rarity: 0.86, messageKind: 'directive', durationKind: 'temporary', effectParams: { trustDriftDelta: -0.07, rumorRateDelta: 0.16, guardStrictnessDelta: 0.12 } },
  { code: 115, category: 'social', title: 'Обязательная регистрация каждого обещания', description: 'Дать слово соседу можно лишь с отметкой в общинной книге.', absurdity: 0.56, rarity: 0.44, messageKind: 'directive', durationKind: 'permanent', effectParams: { laborDrag: 0.07, trustDriftDelta: 0.02, requiresWitness: true } },
  { code: 116, category: 'social', title: 'Запрет отвечать на вопрос вопросом', description: 'Уклончивая речь пресекается стражей как сокрытие намерений.', absurdity: 0.72, rarity: 0.58, messageKind: 'directive', durationKind: 'temporary', effectParams: { guardStrictnessDelta: 0.1, rumorRateDelta: 0.08, trustDriftDelta: -0.02 } },
  { code: 117, category: 'social', title: 'Обязательное уведомление о смене настроения', description: 'Человек обязан вовремя предупредить соседей о тревоге или гневе.', absurdity: 0.8, rarity: 0.68, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.12, trustDriftDelta: 0.01 } },
  { code: 118, category: 'social', title: 'Запрет молчаливого согласия', description: 'Отсутствие возражений больше не считается одобрением — нужен голос.', absurdity: 0.58, rarity: 0.46, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.1, laborDrag: 0.06, requiresWitness: true } },
  { code: 119, category: 'social', title: 'Обязательный отчёт о непонятом сообщении', description: 'Каждый неразобранный слух или указ отсылается назад для толкования.', absurdity: 0.46, rarity: 0.42, messageKind: 'directive', durationKind: 'permanent', effectParams: { courierSpeedMult: 0.88, rumorRateDelta: 0.06, roadLoadDelta: 0.04 } },
  { code: 120, category: 'social', title: 'Каждый житель обязан иметь мнение о королевском указе', description: 'Молчаливое равнодушие к короне запрещено — каждый обязан высказаться о законе.', absurdity: 0.9, rarity: 0.88, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.22, laborDrag: 0.08, guardStrictnessDelta: 0.14, trustDriftDelta: -0.04 } },

  // === ОСОБЫЙ КЛАССИЧЕСКИЙ УКАЗ (121) — сценарий запрета укрытия от дождя ===
  { code: 121, category: 'household', title: 'Запрет прятаться от дождя', description: 'Ни один житель не смеет искать кров и навес во время дождя — нарушителей берёт стража.', absurdity: 0.96, rarity: 0.62, messageKind: 'directive', durationKind: 'permanent', effectParams: { bansRainShelter: true, guardStrictnessDelta: 0.28, laborDrag: 0.12, trustDriftDelta: -0.09, rumorRateDelta: 0.18 }, emblem: 'rain', scopes: ['realm', 'castle', 'own-hub', 'vassals'] },

  // === ОРГАНИЗАЦИОННЫЕ КАРТОЧКИ ПРАВИТЕЛЯ: ТРАДИЦИЯ ЛЮДЕЙ (122–131) ===
  { code: 122, category: 'trade', title: 'Учреждение цеховых хартий', description: 'Закрепить права ремесленных объединений ради устойчивой торговли.', absurdity: 0.1, rarity: 0.34, messageKind: 'directive', durationKind: 'permanent', effectParams: { tradeFrictionDelta: -0.08, trustDriftDelta: 0.04, laborDrag: 0.04 }, orgTradition: 'human', orgReq: { institutionStrength: 0.55 } },
  { code: 123, category: 'taxation', title: 'Гибкий сезонный налог', description: 'Снижать сборы в неурожай и повышать в изобилии.', absurdity: 0.08, rarity: 0.32, messageKind: 'directive', durationKind: 'permanent', effectParams: { taxGrainPerTick: 0.08, trustDriftDelta: 0.03 }, orgTradition: 'human', orgReq: { institutionStrength: 0.5, cohesion: 0.45 } },
  { code: 124, category: 'diplomacy', title: 'Хартия свободного торга с вассалами', description: 'Гарантировать обмен без произвольных конфискаций.', absurdity: 0.1, rarity: 0.38, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { tradeFrictionDelta: -0.1, trustDriftDelta: 0.05, seeksAlliance: true }, orgTradition: 'human', orgReq: { institutionStrength: 0.52 } },
  { code: 125, category: 'food', title: 'Общинный резервный фонд зерна', description: 'Откладывать долю урожая на чёрный сезон.', absurdity: 0.08, rarity: 0.3, messageKind: 'directive', durationKind: 'permanent', effectParams: { grainRateDelta: 0.06, taxGrainPerTick: 0.06, trustDriftDelta: 0.03 }, orgTradition: 'human', orgReq: { cohesion: 0.5 } },
  { code: 126, category: 'construction', title: 'Открытие общей ремесленной слободы', description: 'Сосредоточить мастерские для ускорения производства инструментов.', absurdity: 0.12, rarity: 0.42, messageKind: 'directive', durationKind: 'permanent', effectParams: { timberRateDelta: 0.08, stoneRateDelta: 0.06, laborDrag: 0.05 }, orgTradition: 'human', orgReq: { projectCapacity: 0.52 } },
  { code: 127, category: 'roads', title: 'Регулярная почтовая эстафета', description: 'Ускорить доставку грамот между замком и окраинами.', absurdity: 0.12, rarity: 0.38, messageKind: 'directive', durationKind: 'permanent', effectParams: { courierSpeedMult: 1.22, roadLoadDelta: 0.04 }, orgTradition: 'human', orgReq: { institutionStrength: 0.56 } },
  { code: 128, category: 'guard', title: 'Выборные мировые судьи', description: 'Передать разбор мелких споров местным старейшинам.', absurdity: 0.12, rarity: 0.44, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.05, guardStrictnessDelta: -0.06, rumorRateDelta: -0.04 }, orgTradition: 'human', orgReq: { cohesion: 0.52 } },
  { code: 129, category: 'social', title: 'Указ о свободе обучения ремеслу', description: 'Позволить выходцам из иных земель учиться в местных цехах.', absurdity: 0.14, rarity: 0.4, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { rumorRateDelta: 0.06, trustDriftDelta: 0.04 }, orgTradition: 'human', orgReq: { cohesion: 0.5 } },
  { code: 130, category: 'labor', title: 'Временный трудовой подряд', description: 'Нанимать артели на конкретный объект вместо пожизненной повинности.', absurdity: 0.1, rarity: 0.34, messageKind: 'request', durationKind: 'temporary', effectParams: { laborDrag: -0.05, stoneRateDelta: 0.07 }, orgTradition: 'human', orgReq: { institutionStrength: 0.48 } },
  { code: 131, category: 'diplomacy', title: 'Право переселения при неурожае', description: 'Смягчает бунты, разрешая семьям переходить к более сытому узлу.', absurdity: 0.14, rarity: 0.42, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { trustDriftDelta: 0.05, rumorRateDelta: 0.08 }, orgTradition: 'human', orgReq: { cohesion: 0.46 } },

  // === ОРГАНИЗАЦИОННЫЕ КАРТОЧКИ ПРАВИТЕЛЯ: ТРАДИЦИЯ НЕЖИТИ (132–141) ===
  { code: 132, category: 'labor', title: 'Бессменный реестр повинностей', description: 'Обязательства фиксируются навечно и не зависят от смены смотрителя.', absurdity: 0.14, rarity: 0.36, messageKind: 'directive', durationKind: 'permanent', effectParams: { laborDrag: -0.06, guardStrictnessDelta: 0.12, trustDriftDelta: -0.02 }, orgTradition: 'undead', orgReq: { commitmentStability: 0.72 } },
  { code: 133, category: 'construction', title: 'Круглосуточный учёт материалов', description: 'Ни одно бревно и камень не исчезают без записи.', absurdity: 0.12, rarity: 0.34, messageKind: 'directive', durationKind: 'permanent', effectParams: { timberRateDelta: 0.08, stoneRateDelta: 0.08, laborDrag: 0.05 }, orgTradition: 'undead', orgReq: { institutionStrength: 0.68 } },
  { code: 134, category: 'guard', title: 'Обязательная перекличка обязательств', description: 'Снижает самоволие и противоречия при высоком уровне дисциплины.', absurdity: 0.18, rarity: 0.38, messageKind: 'directive', durationKind: 'permanent', effectParams: { guardStrictnessDelta: 0.14, rumorRateDelta: -0.08 }, orgTradition: 'undead', orgReq: { cohesion: 0.7 } },
  { code: 135, category: 'diplomacy', title: 'Бессрочный договор о вассалитете', description: 'Закрепить союз или присягу так, чтобы она пережила смену поколений.', absurdity: 0.16, rarity: 0.48, messageKind: 'directive', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.04, seeksAlliance: true }, orgTradition: 'undead', orgReq: { commitmentStability: 0.75 } },
  { code: 136, category: 'food', title: 'Приоритет ремонта корпусов и складов', description: 'Направить дерево и камень прежде всего на поддержание целостности.', absurdity: 0.2, rarity: 0.38, messageKind: 'directive', durationKind: 'temporary', effectParams: { timberRateDelta: 0.07, restrictsFoodAccess: true }, orgTradition: 'undead', orgReq: { cohesion: 0.68 }, speciesBonus: 'undead' },
  { code: 137, category: 'social', title: 'Ревизия противоречий в старых указах', description: 'Устранить сталкивающиеся распоряжения, тормозящие работу.', absurdity: 0.12, rarity: 0.4, messageKind: 'directive', durationKind: 'one-off', effectParams: { laborDrag: -0.08, rumorRateDelta: -0.06 }, orgTradition: 'undead', orgReq: { institutionStrength: 0.66 } },
  { code: 138, category: 'roads', title: 'Непрерывная ночная стража тракта', description: 'Дороги остаются открытыми и предсказуемыми в любое время суток.', absurdity: 0.14, rarity: 0.42, messageKind: 'directive', durationKind: 'permanent', effectParams: { courierSpeedMult: 1.18, roadLoadDelta: -0.05 }, orgTradition: 'undead', orgReq: { commitmentStability: 0.7 } },
  { code: 139, category: 'military', title: 'Безмолвный гарнизонный регламент', description: 'Свести панику и внутренние стычки в войсках к минимуму.', absurdity: 0.16, rarity: 0.44, messageKind: 'directive', durationKind: 'permanent', effectParams: { militaryMobilize: true, guardStrictnessDelta: 0.15 }, orgTradition: 'undead', orgReq: { cohesion: 0.74, internalConflict: 0.2 } },
  { code: 140, category: 'taxation', title: 'Архивная подать трудом вместо хлеба', description: 'Обязательная смена в мастерских и на дорогах для любых жителей.', absurdity: 0.18, rarity: 0.4, messageKind: 'directive', durationKind: 'permanent', effectParams: { stoneRateDelta: 0.09, timberRateDelta: 0.09, trustDriftDelta: -0.03 }, orgTradition: 'undead', orgReq: { institutionStrength: 0.65 } },
  { code: 141, category: 'social', title: 'Протокол сохранения памяти о павших', description: 'Обязует поселения хранить историю каждого ушедшего жителя.', absurdity: 0.22, rarity: 0.46, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.04, rumorRateDelta: -0.05 }, orgTradition: 'undead', orgReq: { commitmentStability: 0.68 } },

  // === ОРГАНИЗАЦИОННЫЕ КАРТОЧКИ ПРАВИТЕЛЯ: ТРАДИЦИЯ ОРКОВ (142–151) ===
  { code: 142, category: 'military', title: 'Общий клич временного похода', description: 'Быстро сплотить разобщённые силы под единой целью до раздела добычи.', absurdity: 0.18, rarity: 0.34, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { militaryMobilize: true, declaresHostility: true, laborDrag: 0.08 }, orgTradition: 'orc', orgReq: { internalConflict: 0.45 } },
  { code: 143, category: 'social', title: 'Право открытого вызова на площади', description: 'Дать выход соперничеству в открытом споре, а не в тайных заговорах.', absurdity: 0.24, rarity: 0.36, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { rumorRateDelta: -0.06, trustDriftDelta: 0.02, guardStrictnessDelta: -0.08 }, orgTradition: 'orc', orgReq: { internalConflict: 0.48 } },
  { code: 144, category: 'food', title: 'Котёл вождя для голодных бойцов', description: 'Перераспределить запасы сильным и верным ради предотвращения распада.', absurdity: 0.16, rarity: 0.32, messageKind: 'directive', durationKind: 'temporary', effectParams: { grainRateDelta: -0.04, trustDriftDelta: 0.04 }, orgTradition: 'orc', orgReq: { cohesion: 0.44 } },
  { code: 145, category: 'labor', title: 'Рывковая стройка всем двором', description: 'Короткий предел напряжения — много камня и леса ценой усталости.', absurdity: 0.18, rarity: 0.36, messageKind: 'directive', durationKind: 'temporary', effectParams: { stoneRateDelta: 0.16, timberRateDelta: 0.14, laborDrag: 0.1 }, orgTradition: 'orc', orgReq: { cohesion: 0.42 } },
  { code: 146, category: 'diplomacy', title: 'Дань силой вместо долгой торговли', description: 'Потребовать припасы от слабейшего соседа под угрозой набега.', absurdity: 0.2, rarity: 0.44, messageKind: 'directive', durationKind: 'one-off', effectParams: { taxGrainPerTick: 0.2, declaresHostility: true, trustDriftDelta: -0.08 }, orgTradition: 'orc', orgReq: { internalConflict: 0.4 } },
  { code: 147, category: 'guard', title: 'Испытание верности старшим', description: 'Потребовать личной проверки от сомневающихся командиров.', absurdity: 0.26, rarity: 0.42, messageKind: 'directive', durationKind: 'one-off', effectParams: { guardStrictnessDelta: 0.16, trustDriftDelta: -0.03 }, orgTradition: 'orc', orgReq: { internalConflict: 0.5 } },
  { code: 148, category: 'trade', title: 'Делёж добычи по заслугам', description: 'Открытая раздача трофеев снижает зависть внутри отряда.', absurdity: 0.16, rarity: 0.38, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { tradeFrictionDelta: -0.06, trustDriftDelta: 0.04 }, orgTradition: 'orc', orgReq: { cohesion: 0.4 } },
  { code: 149, category: 'roads', title: 'Вольные тропы без пошлин', description: 'Ускорить переброску сил и обозов ценой износа покрытия.', absurdity: 0.18, rarity: 0.36, messageKind: 'directive', durationKind: 'temporary', effectParams: { courierSpeedMult: 1.16, roadLoadDelta: 0.1 }, orgTradition: 'orc', orgReq: { institutionStrength: 0.4 } },
  { code: 150, category: 'social', title: 'Переход к строгому порядку клана', description: 'Шаг самоорганизации: закрепить постоянный совет вместо временных шаек.', absurdity: 0.14, rarity: 0.52, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.05, guardStrictnessDelta: 0.08, laborDrag: -0.04 }, orgTradition: 'orc', orgReq: { cohesion: 0.52 } },
  { code: 151, category: 'military', title: 'Ночная тревога и проверка границ', description: 'Держать дружину в тонусе против неожиданных набегов.', absurdity: 0.2, rarity: 0.38, messageKind: 'directive', durationKind: 'temporary', effectParams: { militaryMobilize: true, laborDrag: 0.08 }, orgTradition: 'orc', orgReq: { internalConflict: 0.42 } },

  // === ОРГАНИЗАЦИОННЫЕ КАРТОЧКИ ПРАВИТЕЛЯ: ТРАДИЦИЯ ЭЛЬФОВ (152–161) ===
  { code: 152, category: 'construction', title: 'Многолетний план развития поселения', description: 'Закладывать проекты, рассчитанные на долгие десятилетия преемственности.', absurdity: 0.1, rarity: 0.44, messageKind: 'directive', durationKind: 'permanent', effectParams: { stoneRateDelta: 0.08, timberRateDelta: 0.08, laborDrag: 0.04 }, orgTradition: 'elf', orgReq: { projectCapacity: 0.68 } },
  { code: 153, category: 'agriculture', title: 'Бережный севооборот рощи и полей', description: 'Небольшой, но чрезвычайно устойчивый урожай из года в год.', absurdity: 0.08, rarity: 0.38, messageKind: 'directive', durationKind: 'permanent', effectParams: { grainRateDelta: 0.1, laborDrag: 0.02 }, orgTradition: 'elf', orgReq: { commitmentStability: 0.68 } },
  { code: 154, category: 'social', title: 'Совет долгих речей', description: 'Любой спор решается медленным обсуждением без грубой силы.', absurdity: 0.16, rarity: 0.4, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { trustDriftDelta: 0.06, rumorRateDelta: -0.08, laborDrag: 0.05 }, orgTradition: 'elf', orgReq: { cohesion: 0.66 } },
  { code: 155, category: 'diplomacy', title: 'Осторожный нейтралитет и наблюдение', description: 'Удерживать мирную дистанцию, накапливая знание о соседях.', absurdity: 0.1, rarity: 0.36, messageKind: 'proclamation', durationKind: 'permanent', effectParams: { tradeFrictionDelta: -0.05, trustDriftDelta: 0.04 }, orgTradition: 'elf', orgReq: { institutionStrength: 0.65 } },
  { code: 156, category: 'labor', title: 'Обязательное наставничество мастеров', description: 'Старшие передают навыки младшим, защищая ремесло от утраты.', absurdity: 0.08, rarity: 0.42, messageKind: 'directive', durationKind: 'permanent', effectParams: { grainRateDelta: 0.04, timberRateDelta: 0.06, laborDrag: 0.04 }, orgTradition: 'elf', orgReq: { projectCapacity: 0.66 } },
  { code: 157, category: 'trade', title: 'Медленный качественный обмен', description: 'Меньше сделок, но выше доверие и сохранность товаров.', absurdity: 0.12, rarity: 0.38, messageKind: 'directive', durationKind: 'permanent', effectParams: { tradeFrictionDelta: -0.09, trustDriftDelta: 0.04 }, orgTradition: 'elf', orgReq: { commitmentStability: 0.66 } },
  { code: 158, category: 'guard', title: 'Мягкое вразумление вместо кар', description: 'Сохранять согласие общины, снижая риск раскола.', absurdity: 0.14, rarity: 0.4, messageKind: 'request', durationKind: 'permanent', effectParams: { guardStrictnessDelta: -0.1, trustDriftDelta: 0.05 }, orgTradition: 'elf', orgReq: { cohesion: 0.64 } },
  { code: 159, category: 'social', title: 'Хранение хроник культурного обмена', description: 'Закрепляет ценные заимствованные обычаи в постоянной памяти.', absurdity: 0.14, rarity: 0.44, messageKind: 'directive', durationKind: 'permanent', effectParams: { rumorRateDelta: -0.07, trustDriftDelta: 0.03 }, orgTradition: 'elf', orgReq: { institutionStrength: 0.68 } },
  { code: 160, category: 'diplomacy', title: 'Указ о чистоте прежних обычаев', description: 'Усиливает сопротивление чужому влиянию, но грозит изоляцией.', absurdity: 0.28, rarity: 0.48, messageKind: 'proclamation', durationKind: 'temporary', effectParams: { tradeFrictionDelta: 0.1, trustDriftDelta: -0.03 }, orgTradition: 'elf', orgReq: { commitmentStability: 0.7 } },
  { code: 161, category: 'food', title: 'Отказ от расточительных пиров', description: 'Умеренный рацион позволяет переживать затяжные кризисы.', absurdity: 0.18, rarity: 0.38, messageKind: 'directive', durationKind: 'temporary', effectParams: { grainRateDelta: 0.08, restrictsFoodAccess: true }, orgTradition: 'elf', orgReq: { cohesion: 0.62 } },
];

function buildCard(row: DecreeSeedRow): DecreeCardDefinition {
  const rzxProfile = buildDecreeRzxProfile(row);
  const id = row.code === 121 ? 'decree-rain-shelter-ban' : `decree-${String(row.code).padStart(3, '0')}`;
  const systems = CATEGORY_SYSTEMS[row.category];
  const immediateEffects: string[] = [];
  const newObligations: string[] = [];
  const enforcementConsequences: string[] = [];
  const evasionConsequences: string[] = [];

  if (row.effectParams.bansRainShelter) {
    immediateEffects.push('Укрытие от дождя под крышей объявлено нарушением');
    newObligations.push('Оставаться на открытом воздухе во время непогоды');
    enforcementConsequences.push('Стража предупреждает, задерживает и отводит под караул');
    evasionConsequences.push('Рост неповиновения, слухов и вражды к замку');
  }
  if (row.effectParams.freezesHarvest) {
    immediateEffects.push('Сбор зерна приостановлен до отдельного сигнала');
    newObligations.push('Ждать официального разрешения перед жатвой');
    enforcementConsequences.push('Изъятие самовольно собранных мешков');
    evasionConsequences.push('Ночная тайная жатва и падение доверия');
  }
  if (row.effectParams.restrictsFoodAccess) {
    immediateEffects.push('Ограничен прямой доступ к общим запасам');
    newObligations.push('Соблюдать порядок выдачи и учёта порций');
    enforcementConsequences.push('Отказ в выдаче и вызов дозорного');
    evasionConsequences.push('Незаконный обмен и кражи из амбаров');
  }
  if (row.effectParams.requiresWitness) {
    newObligations.push('Присутствие свидетеля при выполнении нормы');
    enforcementConsequences.push('Непризнание действия без подтверждения понятого');
  }
  if (row.effectParams.taxGrainPerTick && row.effectParams.taxGrainPerTick > 0) {
    immediateEffects.push('Взимается регулярная зерновая доля в пользу казны');
    evasionConsequences.push('Укрытие запасов и рост недовольства вассалов');
  }
  if (row.effectParams.courierSpeedMult && row.effectParams.courierSpeedMult < 0.95) {
    immediateEffects.push('Движение гонцов и вестей замедляется');
  }
  if (row.effectParams.declaresHostility) {
    immediateEffects.push('Нагнетает открытую вражду с соседними узлами');
  }
  if (row.effectParams.seeksAlliance) {
    immediateEffects.push('Подталкивает лидеров к переговорам и союзам');
  }
  if (row.effectParams.militaryMobilize) {
    immediateEffects.push('Повышает боевую готовность и нагрузку на снабжение');
  }

  if (immediateEffects.length === 0) immediateEffects.push('Меняет повседневный порядок и нагрузку на общину');
  if (newObligations.length === 0) newObligations.push(`Исполнение нормы «${row.title}»`);
  if (enforcementConsequences.length === 0) enforcementConsequences.push('Надзор стражи и учёт нарушений в поселении');
  if (evasionConsequences.length === 0) evasionConsequences.push('Тихий саботаж, искажение и рост недоверия');

  return {
    id,
    code: row.code,
    title: row.title,
    category: row.category,
    description: row.description,
    formalText: `Указ по ведомству «${DECREE_CATEGORY_LABELS_RU[row.category]}»: ${row.title}. ${row.description}`,
    messageKind: row.messageKind,
    durationKind: row.durationKind,
    rzxProfile,
    targetTypes: row.scopes ?? CATEGORY_DEFAULT_SCOPES[row.category],
    prerequisites: row.category === 'military' ? ['наличие стражи или бойцов'] : ['живой путь или гонец до узла'],
    immediateEffects,
    newObligations,
    enforcementConsequences,
    evasionConsequences,
    affectedSystems: systems,
    implementationContract: `active-modifiers:${row.category}:${id}`,
    reversalConditions: ['Издана универсальная карта «ОТМЕНИТЬ УКАЗ»', 'Указ устарел или замещён новым'],
    historicalFeedbackTags: [row.category, row.absurdity > 0.65 ? 'absurd' : 'practical', row.rarity > 0.6 ? 'rare' : 'common'],
    effectParams: row.effectParams,
    emblem: row.emblem ?? CATEGORY_EMBLEMS[row.category],
    orgTradition: row.orgTradition,
    orgReq: row.orgReq,
    speciesBonus: row.speciesBonus,
    hybridTags: row.hybridTags,
  };
}

export const DECREE_CARDS: DecreeCardDefinition[] = [
  ...RAW_DECREE_ROWS.map(buildCard),
  ...FACTION_LEADER_DECREE_CARDS,
];

const DECREE_BY_ID = new Map<string, DecreeCardDefinition>(DECREE_CARDS.map((c) => [c.id, c]));

export function getDecreeCardById(id: string): DecreeCardDefinition | undefined {
  return DECREE_BY_ID.get(id);
}

/**
 * Integrity check ensuring all 120 core decrees (plus bonus 121) have unique IDs,
 * complete 8-token / 7-mode / 10-operator RZX vectors, and distinct profiles.
 */
export function validateDecreeCatalog(): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  const ids = new Set<string>();
  const signatures = new Set<string>();

  if (DECREE_CARDS.length < 120) {
    issues.push(`Expected at least 120 decree cards, got ${DECREE_CARDS.length}`);
  }

  for (let code = 1; code <= 120; code++) {
    if (!DECREE_CARDS.some((c) => c.code === code)) {
      issues.push(`Missing core decree code ${code}`);
    }
  }

  for (const card of DECREE_CARDS) {
    if (ids.has(card.id)) issues.push(`Duplicate decree id ${card.id}`);
    ids.add(card.id);

    for (const tok of RESONANT_TOKEN_IDS) {
      if (typeof card.rzxProfile.tokenAffinity[tok] !== 'number') {
        issues.push(`${card.id} missing token ${tok}`);
      }
    }
    for (const mode of RZX_MODES) {
      if (typeof card.rzxProfile.modeAffinity[mode] !== 'number') {
        issues.push(`${card.id} missing mode ${mode}`);
      }
    }
    for (const op of RZX_OPERATORS) {
      if (typeof card.rzxProfile.operatorAffinity[op] !== 'number') {
        issues.push(`${card.id} missing operator ${op}`);
      }
    }

    const sig = RESONANT_TOKEN_IDS.map((t) => card.rzxProfile.tokenAffinity[t].toFixed(2)).join(',');
    if (signatures.has(sig)) issues.push(`${card.id} shares identical token vector with another card`);
    signatures.add(sig);
  }

  return { valid: issues.length === 0, issues };
}
