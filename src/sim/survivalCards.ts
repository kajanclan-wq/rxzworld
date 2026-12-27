/**
 * Survival Autonomy, Food/Water Social Transfer, Field Rest & Expedition Logistics Cards.
 * 41 new RZX-integrated cards neutrally scored via the shared unified card evaluator.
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
} from './types';
import { enrichCardWithUnifiedMetadata } from './boosterCards';

const clamp01 = (v: number): number => Math.max(0.05, Math.min(0.95, Number(v.toFixed(3))));

function unitNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function buildSurvivalProfile(id: string, code: number, name: string, category: NpcActionCategory): RZXCardProfile {
  const h = hashString(`srv:${id}:${code}:${name}:${category}`);
  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, idx) => {
    const base = 0.28 + unitNoise(h + idx * 17.3 + code * 3.17) * 0.56;
    tokenAffinity[tok] = clamp01(base);
  });
  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((mode, idx) => {
    modeAffinity[mode] = clamp01(0.30 + unitNoise(h * 1.13 + idx * 29.1 + code * 1.7) * 0.52);
  });
  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, idx) => {
    operatorAffinity[op] = clamp01(0.28 + unitNoise(h * 1.41 + idx * 31.3 + code * 2.3) * 0.54);
  });
  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: 0.04,
    rarity: 0.25,
    ambiguity: 0.12,
    enforcementComplexity: 0.18,
    institutionalLoad: 0.14,
    socialDisruption: category === 'competition' ? 0.28 : 0.06,
    reversibility: 0.8,
  };
}

interface SurvivalCardSeed {
  id: string;
  code: number;
  category: NpcActionCategory;
  name: string;
  description: string;
  risk: number;
  tags: string[];
  requiresPartner?: boolean;
}

const SURVIVAL_CARD_SEEDS: SurvivalCardSeed[] = [
  // Eating & food conservation (9)
  { id: 'srv_eat_meal', code: 901, category: 'leisure', name: 'Поесть', description: 'Утолить голод доступной едой из личного инвентаря или обоза.', risk: 0.05, tags: ['food', 'survival'] },
  { id: 'srv_eat_carried', code: 902, category: 'leisure', name: 'Съесть имеющуюся пищу', description: 'Немедленно употребить паёк из сумки при росте голода.', risk: 0.05, tags: ['food', 'inventory'] },
  { id: 'srv_food_check', code: 903, category: 'craft', name: 'Проверить запасы еды', description: 'Оценить остаток продовольствия и риск голодания.', risk: 0.05, tags: ['food', 'planning'] },
  { id: 'srv_save_food', code: 904, category: 'initiatives', name: 'Сохранить еду на потом', description: 'Отложить последний паёк ради будущего перехода.', risk: 0.25, tags: ['food', 'rationing'] },
  { id: 'srv_divide_food', code: 905, category: 'social', name: 'Разделить пищу', description: 'Честно разделить имеющийся паёк между спутниками.', risk: 0.08, tags: ['food', 'social'], requiresPartner: true },
  { id: 'srv_ask_food', code: 906, category: 'social', name: 'Попросить еду', description: 'Попросить еду у союзника или спутника.', risk: 0.14, tags: ['food', 'social'], requiresPartner: true },
  { id: 'srv_offer_food', code: 907, category: 'social', name: 'Предложить еду', description: 'Предложить часть личного запаса голодному товарищу.', risk: 0.08, tags: ['food', 'social'], requiresPartner: true },
  { id: 'srv_share_food', code: 908, category: 'social', name: 'Поделиться едой', description: 'Физически передать часть провизии другому персонажу.', risk: 0.08, tags: ['food', 'social'], requiresPartner: true },
  { id: 'srv_refuse_food', code: 909, category: 'competition', name: 'Отказаться делиться едой', description: 'Удержать собственные запасы в условиях нехватки.', risk: 0.26, tags: ['food', 'conflict'], requiresPartner: true },

  // Drinking & water sources (8)
  { id: 'srv_drink_water', code: 910, category: 'leisure', name: 'Попить', description: 'Утолить жажду из фляги, обоза или найденного источника.', risk: 0.04, tags: ['water', 'survival'] },
  { id: 'srv_water_check', code: 911, category: 'craft', name: 'Проверить запас воды', description: 'Оценить остаток воды во фляге и расстояние до источника.', risk: 0.04, tags: ['water', 'planning'] },
  { id: 'srv_refill_water', code: 912, category: 'craft', name: 'Наполнить ёмкость', description: 'Пополнить флягу в обнаруженном источнике воды.', risk: 0.06, tags: ['water', 'logistics'] },
  { id: 'srv_find_water', code: 913, category: 'initiatives', name: 'Найти воду', description: 'Осмотреть окрестности в поисках реки, ключа или колодца.', risk: 0.12, tags: ['water', 'exploration'] },
  { id: 'srv_ask_water', code: 914, category: 'social', name: 'Попросить воду', description: 'Попросить воды у спутника в пути.', risk: 0.12, tags: ['water', 'social'], requiresPartner: true },
  { id: 'srv_offer_water', code: 915, category: 'social', name: 'Предложить воду', description: 'Предложить глоток воды страдающему от жажды.', risk: 0.06, tags: ['water', 'social'], requiresPartner: true },
  { id: 'srv_share_water', code: 916, category: 'social', name: 'Поделиться водой', description: 'Передать воду и знания об источнике союзнику.', risk: 0.06, tags: ['water', 'social'], requiresPartner: true },
  { id: 'srv_save_water', code: 917, category: 'initiatives', name: 'Сохранить воду', description: 'Ввести личную экономию фляги до следующего источника.', risk: 0.24, tags: ['water', 'rationing'] },

  // Social supply management (4)
  { id: 'srv_refuse_water', code: 918, category: 'competition', name: 'Отказать в воде', description: 'Сохранить воду для себя при дефиците.', risk: 0.28, tags: ['water', 'conflict'], requiresPartner: true },
  { id: 'srv_give_supplies', code: 919, category: 'social', name: 'Передать припасы', description: 'Передать набор провизии и воды другому NPC.', risk: 0.08, tags: ['logistics', 'social'], requiresPartner: true },
  { id: 'srv_gather_group_supplies', code: 920, category: 'social', name: 'Собрать коллективные припасы', description: 'Свести личные вклады в общий запас экспедиции.', risk: 0.10, tags: ['logistics', 'group'] },
  { id: 'srv_reserve_for_ally', code: 921, category: 'social', name: 'Сохранить припасы для другого', description: 'Поберечь паёк для ослабевшего или близкого спутника.', risk: 0.16, tags: ['food', 'social'] },

  // Field rest & home sleep (10)
  { id: 'srv_short_rest', code: 922, category: 'leisure', name: 'Сделать короткий отдых', description: 'Краткая передышка для снижения усталости.', risk: 0.04, tags: ['rest', 'survival'] },
  { id: 'srv_sit_rest', code: 923, category: 'leisure', name: 'Присесть', description: 'Сесть у дороги и немного восстановить силы.', risk: 0.05, tags: ['rest', 'field'] },
  { id: 'srv_lie_down_rest', code: 924, category: 'leisure', name: 'Прилечь', description: 'Прилечь на землю для более заметного восстановления.', risk: 0.09, tags: ['rest', 'field'] },
  { id: 'srv_sleep_now', code: 925, category: 'leisure', name: 'Поспать', description: 'Сон дома (быстрее) или в поле (медленнее, но спасает в походе).', risk: 0.14, tags: ['rest', 'sleep'] },
  { id: 'srv_make_halt', code: 926, category: 'social', name: 'Устроить привал', description: 'Остановить группу для еды, воды и отдыха.', risk: 0.08, tags: ['camp', 'expedition'] },
  { id: 'srv_pitch_camp', code: 927, category: 'craft', name: 'Разбить лагерь', description: 'Разжечь костёр и организовать полноценный полевой лагерь.', risk: 0.10, tags: ['camp', 'expedition'] },
  { id: 'srv_push_on_tired', code: 928, category: 'risk', name: 'Продолжить путь несмотря на усталость', description: 'Идти вперёд вопреки истощению ради срочности цели.', risk: 0.42, tags: ['risk', 'expedition'] },
  { id: 'srv_organize_night_camp', code: 929, category: 'social', name: 'Организовать ночлег', description: 'Распределить места сна и дежурств на ночь.', risk: 0.08, tags: ['camp', 'group'] },
  { id: 'srv_wake_sleeper', code: 930, category: 'social', name: 'Разбудить отдыхающего', description: 'Поднять спутника при опасности или смене задачи.', risk: 0.12, tags: ['rest', 'social'], requiresPartner: true },
  { id: 'srv_guard_camp', code: 931, category: 'social', name: 'Охранять отдыхающих', description: 'Дежурить на страже, пока спутники восстанавливают силы.', risk: 0.16, tags: ['camp', 'defense'] },

  // Expedition logistics & route adaptation (10)
  { id: 'srv_prepare_supplies', code: 932, category: 'craft', name: 'Подготовить припасы', description: 'Сформировать походные пайки и воду перед выходом.', risk: 0.06, tags: ['logistics', 'expedition'] },
  { id: 'srv_distribute_food', code: 933, category: 'social', name: 'Распределить пищу', description: 'Раздать провизию участникам экспедиции.', risk: 0.08, tags: ['food', 'expedition'] },
  { id: 'srv_distribute_water', code: 934, category: 'social', name: 'Распределить воду', description: 'Раздать воду по флягам отряда.', risk: 0.08, tags: ['water', 'expedition'] },
  { id: 'srv_take_canteens', code: 935, category: 'craft', name: 'Взять дополнительные ёмкости', description: 'Увеличить запас воды, доступный в походе.', risk: 0.06, tags: ['water', 'logistics'] },
  { id: 'srv_organize_wagon', code: 936, category: 'initiatives', name: 'Организовать обоз', description: 'Собрать общий обоз для дальнего перехода.', risk: 0.12, tags: ['logistics', 'expedition'] },
  { id: 'srv_request_supplies', code: 937, category: 'social', name: 'Запросить припасы', description: 'Запросить дополнительную еду или воду из поселения.', risk: 0.10, tags: ['logistics', 'social'] },
  { id: 'srv_prepare_kit', code: 938, category: 'craft', name: 'Подготовить походный инвентарь', description: 'Проверить вес груза, воду и инструменты перед выходом.', risk: 0.06, tags: ['logistics', 'inventory'] },
  { id: 'srv_change_route', code: 939, category: 'initiatives', name: 'Изменить маршрут', description: 'Свернуть к известному источнику воды или безопасному месту.', risk: 0.18, tags: ['route', 'expedition'] },
  { id: 'srv_choose_camp_spot', code: 940, category: 'craft', name: 'Выбрать место привала', description: 'Оценить безопасность и укрытие для остановки группы.', risk: 0.08, tags: ['camp', 'route'] },
  { id: 'srv_reduce_load', code: 941, category: 'craft', name: 'Сократить нагрузку', description: 'Сбросить лишний вес, чтобы замедлить рост усталости.', risk: 0.12, tags: ['logistics', 'inventory'] },
];

export const SURVIVAL_NPC_CARDS: NpcActionCardDefinition[] = SURVIVAL_CARD_SEEDS.map((s, idx) =>
  enrichCardWithUnifiedMetadata({
    id: s.id,
    code: 971 + idx,
    category: s.category,
    name: s.name,
    description: s.description,
    actionIntent: s.id,
    rzxProfile: buildSurvivalProfile(s.id, 971 + idx, s.name, s.category),
    energyCost: 0,
    grainCost: 0,
    risk: s.risk,
    disruption: s.category === 'competition' ? 0.2 : 0.04,
    worldEffect: 'survival-autonomy',
    directEffects: [s.description],
    secondaryEffects: ['Влияет на личные запасы еды/воды, отдых и выживаемость экспедиций.'],
    memeTag: `srv_${s.id}`,
    combinableTags: s.tags,
    cooldownTicks: 10,
    requiresPartner: s.requiresPartner,
    boosterActionKey: s.id,
    scope: 'settlement',
    authorityReq: 'any',
    durationType: 'timed',
    durationTicks: 12,
    physicalProcesses: ['metabolism', 'inventory', 'rest', 'expedition'],
    possibleDeviations: ['экономия пайка', 'отказ поделиться', 'нет источника воды'],
    failureConditions: ['нет припасов', 'нет доступа к воде'],
  }),
);
