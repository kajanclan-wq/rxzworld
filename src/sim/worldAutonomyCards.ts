/**
 * World Autonomy Rework RZX Action Cards — 64 new cards neutrally scored via
 * the unified evaluator (zero category bias!):
 *   - Undead field infection (13)
 *   - Living anti-infection reaction (12)
 *   - Building maintenance, repair & demolition (14)
 *   - Elven remote interaction (4)
 *   - Patrol, messenger & crisis council (11)
 *   - Distributed local conflict & de-escalation (10)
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
  type SpeciesId,
} from './types';
import { enrichCardWithUnifiedMetadata } from './boosterCards';

const clamp01 = (v: number): number => Math.max(0.05, Math.min(0.95, Number(v.toFixed(3))));
function unitNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function buildProfile(id: string, code: number, category: NpcActionCategory): RZXCardProfile {
  const h = hashString(`war:${id}:${code}:${category}`);
  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, idx) => {
    tokenAffinity[tok] = clamp01(0.24 + unitNoise(h + idx * 19.7 + code * 3.1) * 0.62);
  });
  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((m, idx) => {
    modeAffinity[m] = clamp01(0.28 + unitNoise(h * 1.17 + idx * 23.3 + code * 1.9) * 0.56);
  });
  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, idx) => {
    operatorAffinity[op] = clamp01(0.26 + unitNoise(h * 1.43 + idx * 29.7 + code * 2.1) * 0.58);
  });
  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: 0.05,
    rarity: 0.32,
    ambiguity: 0.14,
    enforcementComplexity: 0.22,
    institutionalLoad: 0.18,
    socialDisruption: category === 'competition' || category === 'risk' ? 0.32 : 0.08,
    reversibility: 0.65,
  };
}

interface AutonomyCardSeed {
  id: string;
  category: NpcActionCategory;
  name: string;
  description: string;
  speciesReq?: SpeciesId;
  risk: number;
}

const SEEDS: AutonomyCardSeed[] = [
  // Undead field infection (13)
  { id: 'inf_u_discover_field', category: 'initiatives', name: 'Обнаружить чужое поле', description: 'Выявить сельскохозяйственную территорию живых.', speciesReq: 'undead', risk: 0.1 },
  { id: 'inf_u_scout_agri', category: 'initiatives', name: 'Разведать сельхозтерриторию', description: 'Собрать сведения об охране и урожае полей.', speciesReq: 'undead', risk: 0.14 },
  { id: 'inf_u_send_exp', category: 'initiatives', name: 'Отправить экспедицию к полю', description: 'Снарядить отряд нежити к известному полю.', speciesReq: 'undead', risk: 0.2 },
  { id: 'inf_u_infiltrate', category: 'risk', name: 'Проникнуть на поле', description: 'Тайно приблизиться к посевам живых.', speciesReq: 'undead', risk: 0.26 },
  { id: 'inf_u_contaminate_soil', category: 'risk', name: 'Заразить почву', description: 'Внести источник заражения в почву поля.', speciesReq: 'undead', risk: 0.3 },
  { id: 'inf_u_contaminate_crops', category: 'risk', name: 'Заразить посевы', description: 'Поразить растущие культуры для заражения урожая.', speciesReq: 'undead', risk: 0.3 },
  { id: 'inf_u_contaminate_grain', category: 'sabotage', name: 'Заразить собранное зерно', description: 'Испортить партию зерна в амбаре или на поле.', speciesReq: 'undead', risk: 0.32 },
  { id: 'inf_u_leave_source', category: 'initiatives', name: 'Оставить источник заражения', description: 'Закрепить активный очаг распространения на участке.', speciesReq: 'undead', risk: 0.28 },
  { id: 'inf_u_spread', category: 'risk', name: 'Распространить заражение', description: 'Усилить заражение на смежных участках поля.', speciesReq: 'undead', risk: 0.28 },
  { id: 'inf_u_guard_field', category: 'social', name: 'Защищать заражённое поле', description: 'Не подпускать живых чистильщиков к очагу.', speciesReq: 'undead', risk: 0.32 },
  { id: 'inf_u_find_next', category: 'initiatives', name: 'Обнаружить новое поле', description: 'Искать следующую незаражённую территорию.', speciesReq: 'undead', risk: 0.14 },
  { id: 'inf_u_return_source', category: 'social', name: 'Вернуться к источнику заражения', description: 'Поддерживать стабильность активного очага.', speciesReq: 'undead', risk: 0.12 },
  { id: 'inf_u_use_field', category: 'initiatives', name: 'Использовать заражённое поле', description: 'Подготовить почву к появлению новой нежити.', speciesReq: 'undead', risk: 0.24 },

  // Living anti-infection reaction (12)
  { id: 'inf_l_detect', category: 'social', name: 'Обнаружить заражение', description: 'Осмотреть поле и сообщить о признаках порчи.', risk: 0.08 },
  { id: 'inf_l_check_harvest', category: 'craft', name: 'Проверить урожай', description: 'Оценить чистоту собранного зерна.', risk: 0.06 },
  { id: 'inf_l_ban_grain', category: 'social', name: 'Запретить заражённое зерно', description: 'Исключить подозрительные партии из питания.', risk: 0.12 },
  { id: 'inf_l_isolate', category: 'social', name: 'Изолировать поле', description: 'Огородить участок и ввести карантин.', risk: 0.16 },
  { id: 'inf_l_warn_workers', category: 'social', name: 'Предупредить работников', description: 'Оповестить крестьян об опасности контакта.', risk: 0.06 },
  { id: 'inf_l_evacuate', category: 'social', name: 'Вывести крестьян', description: 'Увести жителей с заражённой территории.', risk: 0.1 },
  { id: 'inf_l_guard_clean', category: 'social', name: 'Организовать охрану поля', description: 'Выставить стражу против проникновения нежити.', risk: 0.18 },
  { id: 'inf_l_cleanse', category: 'craft', name: 'Очистить поле', description: 'Снизить интенсивность заражения физическим трудом.', risk: 0.2 },
  { id: 'inf_l_destroy_crops', category: 'risk', name: 'Уничтожить заражённые посевы', description: 'Вырезать и утилизировать поражённый урожай.', risk: 0.24 },
  { id: 'inf_l_burn_field', category: 'risk', name: 'Сжечь заражённое поле', description: 'Радикально остановить очаг огнём.', risk: 0.34 },
  { id: 'inf_l_attack_source', category: 'competition', name: 'Атаковать источник заражения', description: 'Направить группу к очагу нежити.', risk: 0.38 },
  { id: 'inf_l_restore_field', category: 'craft', name: 'Восстановить поле после очистки', description: 'Вернуть участок в чистый оборот.', risk: 0.08 },

  // Building maintenance, repair & demolition (14)
  { id: 'bld_inspect', category: 'craft', name: 'Осмотреть здание', description: 'Оценить износ и необходимость ремонта.', risk: 0.04 },
  { id: 'bld_spot_damage', category: 'craft', name: 'Обнаружить повреждение', description: 'Зафиксировать дефект конструкции.', risk: 0.05 },
  { id: 'bld_repair', category: 'craft', name: 'Отремонтировать здание', description: 'Восстановить целостность за счёт материалов.', risk: 0.08 },
  { id: 'bld_replace_parts', category: 'craft', name: 'Заменить повреждённые части', description: 'Обновить изношенные элементы постройки.', risk: 0.1 },
  { id: 'bld_reinforce', category: 'craft', name: 'Укрепить конструкцию', description: 'Повысить устойчивость к погоде и ударам.', risk: 0.08 },
  { id: 'bld_clear_site', category: 'craft', name: 'Очистить территорию постройки', description: 'Убрать обломки и мусор вокруг здания.', risk: 0.05 },
  { id: 'bld_service_gear', category: 'craft', name: 'Обслужить оборудование', description: 'Поддержать рабочее состояние станков и печей.', risk: 0.06 },
  { id: 'bld_restore_roof', category: 'craft', name: 'Восстановить крышу', description: 'Снизить износ от дождя и снега.', risk: 0.08 },
  { id: 'bld_restore_walls', category: 'craft', name: 'Восстановить стены', description: 'Залатать трещины и проломы.', risk: 0.1 },
  { id: 'bld_maintain_outpost', category: 'initiatives', name: 'Поддерживать форпост', description: 'Ухаживать даже за редко используемым укреплением.', risk: 0.08 },
  { id: 'bld_dismantle', category: 'craft', name: 'Разобрать здание на материалы', description: 'Аккуратно демонтировать постройку с возвратом части сырья.', risk: 0.12 },
  { id: 'bld_demolish', category: 'sabotage', name: 'Разрушить здание', description: 'Снести старое или вражеское сооружение.', risk: 0.24 },
  { id: 'bld_burn', category: 'risk', name: 'Сжечь постройку', description: 'Уничтожить здание огнём без возврата материалов.', risk: 0.36 },
  { id: 'bld_abandon', category: 'leisure', name: 'Оставить здание без обслуживания', description: 'Прекратить ремонт и ускорить естественный износ.', risk: 0.14 },

  // Elven remote interaction (4)
  { id: 'elvr_move_res', category: 'craft', name: 'Дистанционно переместить ресурс', description: 'Эльфийский телекинез малого груза в зоне видимости.', speciesReq: 'elf', risk: 0.08 },
  { id: 'elvr_operate_bld', category: 'craft', name: 'Удалённо управлять процессом', description: 'Поддержать работу мастерской на расстоянии.', speciesReq: 'elf', risk: 0.08 },
  { id: 'elvr_harvest', category: 'craft', name: 'Собрать ресурс дистанционно', description: 'Аккуратно изъять доступный урожай без подхода.', speciesReq: 'elf', risk: 0.1 },
  { id: 'elvr_cleanse', category: 'initiatives', name: 'Удалённо очистить участок', description: 'Воздействовать на опасную или заражённую почву издалека.', speciesReq: 'elf', risk: 0.16 },

  // Patrols, messengers & crisis council (11)
  { id: 'pat_organize', category: 'social', name: 'Организовать патруль', description: 'Назначить стражников на физический маршрут.', risk: 0.08 },
  { id: 'pat_observe', category: 'social', name: 'Наблюдать за чужаками', description: 'Оценить число, оружие и намерения незнакомцев.', risk: 0.06 },
  { id: 'pat_hail', category: 'social', name: 'Окликнуть и запросить цель', description: 'Вступить в контакт без немедленной атаки.', risk: 0.1 },
  { id: 'pat_send_messenger', category: 'social', name: 'Отправить гонца в крепость', description: 'Физически доставить весть об угрозе.', risk: 0.12 },
  { id: 'pat_send_warriors', category: 'competition', name: 'Отправить воинов навстречу', description: 'Выслать отряд на перехват чужаков.', risk: 0.28 },
  { id: 'pat_reinforce', category: 'social', name: 'Усилить патрули', description: 'Добавить людей на опасные маршруты.', risk: 0.14 },
  { id: 'pat_shelter_peasants', category: 'social', name: 'Укрыть крестьян', description: 'Физически перевести жителей в крепость.', risk: 0.1 },
  { id: 'pat_close_gates', category: 'social', name: 'Закрыть ворота', description: 'Ограничить доступ в поселение.', risk: 0.12 },
  { id: 'pat_evacuate', category: 'social', name: 'Организовать эвакуацию', description: 'Вывести мирных жителей из зоны риска.', risk: 0.16 },
  { id: 'pat_negotiators', category: 'social', name: 'Отправить переговорщиков', description: 'Попытаться урегулировать угрозу дипломатией.', risk: 0.14 },
  { id: 'pat_ambush', category: 'risk', name: 'Устроить засаду', description: 'Подготовить скрытую встречу противнику.', risk: 0.34 },

  // Distributed local conflict & de-escalation (10)
  { id: 'cfl_threaten', category: 'competition', name: 'Угрожать противнику', description: 'Попытаться подавить намерения врага без немедленной драки.', risk: 0.22 },
  { id: 'cfl_hold_distance', category: 'social', name: 'Удерживать дистанцию', description: 'Следить за чужаком на безопасном расстоянии.', risk: 0.08 },
  { id: 'cfl_defend', category: 'social', name: 'Защищать позицию', description: 'Принять оборонительную стойку перед столкновением.', risk: 0.18 },
  { id: 'cfl_retreat', category: 'social', name: 'Организовать отступление', description: 'Предложить союзникам отойти от превосходящих сил.', risk: 0.16 },
  { id: 'cfl_flee', category: 'risk', name: 'Бежать от опасности', description: 'Спасаться самостоятельно при высоком риске гибели.', risk: 0.2 },
  { id: 'cfl_negotiate', category: 'social', name: 'Попытаться договориться', description: 'Снизить эскалацию локального конфликта.', risk: 0.1 },
  { id: 'cfl_call_backup', category: 'social', name: 'Позвать подкрепление', description: 'Оповестить союзников о нападении.', risk: 0.14 },
  { id: 'cfl_protect_ally', category: 'social', name: 'Защитить раненого союзника', description: 'Прикрыть ослабевшего товарища.', risk: 0.24 },
  { id: 'cfl_stop_fight', category: 'social', name: 'Остановить драку', description: 'Вмешаться ради предотвращения кровопролития.', risk: 0.18 },
  { id: 'cfl_duel_challenge', category: 'competition', name: 'Вызвать на поединок', description: 'Предложить дуэль вместо массовой стычки.', risk: 0.26 },
];

export const WORLD_AUTONOMY_NPC_CARDS: NpcActionCardDefinition[] = SEEDS.map((s, idx) =>
  enrichCardWithUnifiedMetadata({
    id: s.id,
    code: 1021 + idx,
    category: s.category,
    name: s.name,
    description: s.description,
    actionIntent: s.id,
    rzxProfile: buildProfile(s.id, 1021 + idx, s.category),
    energyCost: 0.04,
    grainCost: 0,
    risk: s.risk,
    disruption: s.category === 'risk' || s.category === 'sabotage' ? 0.22 : 0.06,
    worldEffect: 'world-autonomy',
    directEffects: [s.description],
    secondaryEffects: ['Влияет на заражение полей, долговечность построек, патрули и распределённый конфликт.'],
    memeTag: `war_${s.id}`,
    combinableTags: ['autonomy', s.speciesReq ?? 'universal'],
    cooldownTicks: 14,
    speciesReq: s.speciesReq,
    boosterActionKey: s.id,
    scope: 'settlement',
    authorityReq: 'any',
    durationType: 'timed',
    durationTicks: 16,
    physicalProcesses: ['infection', 'decay', 'patrol', 'conflict'],
    possibleDeviations: ['отказ союзника', 'перехват гонца', 'бегство'],
    failureConditions: ['вне дистанции', 'нехватка ресурсов', 'нет концентрации'],
  }),
);
