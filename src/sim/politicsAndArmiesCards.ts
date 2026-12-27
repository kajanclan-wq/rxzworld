/**
 * Diplomatic, Trade, Tariff, Political, Infrastructure & Army RZX Cards.
 *
 * Uses the EXACT shared NpcActionCardDefinition contract and neutral RZX scoring
 * (zero hidden category bias or forced quotas). Specialized diplomacy/army cards
 * require appropriate authority & are executed physically via couriers/caravans/armies.
 */

import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type NpcActionCardDefinition,
  type ResonantTokenId,
  type RZXCardProfile,
  type RzxMode,
  type RzxOperator,
} from './types';
import { hashString } from './rzx';
import { enrichCardWithUnifiedMetadata } from './boosterCards';

export type PoliticsCardDomain =
  | 'diplomacy_establish'
  | 'diplomacy_vassal'
  | 'diplomacy_conflict'
  | 'diplomacy_coord'
  | 'trade'
  | 'tariff'
  | 'political'
  | 'infrastructure'
  | 'army_task'
  | 'army_fort';

export interface PoliticsCardMeta {
  domain: PoliticsCardDomain;
  requiresAuthority: 'ruler' | 'commander' | 'merchant' | 'any';
  coinCost: number;
  summaryTag: string;
}

const unit = (seed: number): number => {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
const c01 = (v: number): number => Math.max(0.05, Math.min(0.95, Number(v.toFixed(3))));

function neutralRzxProfile(id: string, domain: PoliticsCardDomain, risk: number): RZXCardProfile {
  const h = hashString(`pa:${id}:${domain}`);
  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, i) => {
    tokenAffinity[tok] = c01(0.42 + (unit(h + i * 11.7) - 0.5) * 0.34);
  });
  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((m, i) => {
    modeAffinity[m] = c01(0.42 + (unit(h + i * 19.3) - 0.5) * 0.28);
  });
  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, i) => {
    operatorAffinity[op] = c01(0.36 + (unit(h + i * 7.9) - 0.5) * 0.3);
  });
  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: 0.08,
    rarity: risk > 0.7 ? 0.62 : 0.34,
    ambiguity: 0.16,
    enforcementComplexity: 0.28,
    institutionalLoad: domain.startsWith('army') || domain === 'diplomacy_vassal' ? 0.38 : 0.2,
    socialDisruption: domain === 'diplomacy_conflict' ? 0.48 : 0.12,
    reversibility: domain === 'diplomacy_conflict' ? 0.35 : 0.7,
  };
}

interface RawPoliticsCard {
  id: string;
  name: string;
  description: string;
  domain: PoliticsCardDomain;
  authority: PoliticsCardMeta['requiresAuthority'];
  risk: number;
  coinCost: number;
  summaryTag: string;
  cooldown: number;
}

const RAW_POLITICS_CARDS: RawPoliticsCard[] = [
  // --- Diplomacy: Establish Relations ---
  { id: 'dip_contact', name: 'Предложить дипломатический контакт', description: 'Отправляет физического гонца для установления связи с соседним поселением.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.15, coinCost: 2, summaryTag: 'contact', cooldown: 20 },
  { id: 'dip_friendship', name: 'Предложить дружбу', description: 'Предложение долгосрочных дружеских отношений через гонца.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.18, coinCost: 3, summaryTag: 'friendship', cooldown: 28 },
  { id: 'dip_neutrality', name: 'Предложить нейтралитет', description: 'Официальный пакт невмешательства и нейтральной границы.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.12, coinCost: 1, summaryTag: 'neutrality', cooldown: 24 },
  { id: 'dip_non_aggression', name: 'Предложить ненападение', description: 'Обязательство не нападать на поселение в течение срока договора.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.2, coinCost: 2, summaryTag: 'non_aggression', cooldown: 32 },
  { id: 'dip_trade_pact', name: 'Предложить торговое соглашение', description: 'Снижает взаимные пошлины и открывает регулярные караваны.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.22, coinCost: 4, summaryTag: 'trade_pact', cooldown: 30 },
  { id: 'dip_mil_coop', name: 'Предложить военное сотрудничество', description: 'Совместное патрулирование и обмен донесениями об угрозах.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.34, coinCost: 3, summaryTag: 'mil_coop', cooldown: 36 },
  { id: 'dip_mutual_defense', name: 'Предложить взаимную защиту', description: 'Обязывает стороны приходить на помощь при нападении.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.38, coinCost: 5, summaryTag: 'mutual_defense', cooldown: 40 },
  { id: 'dip_alliance', name: 'Предложить военный союз', description: 'Заключает полномасштабный союз и право совместной армии.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.44, coinCost: 6, summaryTag: 'alliance', cooldown: 48 },
  { id: 'dip_confederation', name: 'Предложить конфедерацию', description: 'Создаёт общее политическое объединение с сохранением локальной власти.', domain: 'diplomacy_establish', authority: 'ruler', risk: 0.5, coinCost: 10, summaryTag: 'confederation', cooldown: 72 },

  // --- Diplomacy: Vassalage & Authority ---
  { id: 'vas_offer_submit', name: 'Предложить добровольное подчинение', description: 'Просит более сильного соседа принять поселение в вассалы.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.36, coinCost: 2, summaryTag: 'offer_vassal', cooldown: 48 },
  { id: 'vas_request_protect', name: 'Попросить принять под защиту', description: 'Запрашивает покровительство и гарнизон в обмен на обязательства.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.3, coinCost: 3, summaryTag: 'request_protection', cooldown: 40 },
  { id: 'vas_demand_submit', name: 'Потребовать подчинения', description: 'Ультимативное требование признать вассальную зависимость.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.72, coinCost: 4, summaryTag: 'demand_vassal', cooldown: 48 },
  { id: 'vas_demand_suzerain', name: 'Потребовать признания сюзеренитета', description: 'Требует официальной присяги и политического главенства.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.68, coinCost: 4, summaryTag: 'demand_suzerain', cooldown: 48 },
  { id: 'vas_accept_oath', name: 'Принять вассальную присягу', description: 'Закрепляет вассальное обязательство и защиту сюзерена.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.25, coinCost: 2, summaryTag: 'accept_oath', cooldown: 32 },
  { id: 'vas_reject_oath', name: 'Отвергнуть вассальную присягу', description: 'Отказывает в принятии зависимости и сохраняет свободу.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.58, coinCost: 0, summaryTag: 'reject_oath', cooldown: 28 },
  { id: 'vas_swear_loyalty', name: 'Принести присягу лояльности', description: 'Подтверждает личную верность непосредственному сюзерену.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.2, coinCost: 1, summaryTag: 'swear_loyalty', cooldown: 36 },
  { id: 'vas_confirm_loyalty', name: 'Подтвердить верность', description: 'Укрепляет доверие и снижает риск карательного похода.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.14, coinCost: 1, summaryTag: 'confirm_loyalty', cooldown: 30 },
  { id: 'vas_renounce_loyalty', name: 'Отказаться от верности', description: 'Открытый отказ выполнять распоряжения сюзерена.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.78, coinCost: 0, summaryTag: 'renounce_loyalty', cooldown: 48 },
  { id: 'vas_demand_tribute', name: 'Потребовать дань', description: 'Направляет требование периодической выплаты зерном или монетами.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.56, coinCost: 2, summaryTag: 'demand_tribute', cooldown: 44 },
  { id: 'vas_demand_aid', name: 'Потребовать военную помощь', description: 'Обязывает вассала или союзника выделить контингент в армию.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.45, coinCost: 2, summaryTag: 'demand_mil_aid', cooldown: 36 },
  { id: 'vas_request_release', name: 'Попросить освобождения от обязательств', description: 'Мирная просьба пересмотреть вассалитет или налоги.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.36, coinCost: 2, summaryTag: 'request_release', cooldown: 48 },
  { id: 'vas_declare_secession', name: 'Объявить намерение отделиться', description: 'Инициирует процесс выхода из политического объединения.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.82, coinCost: 0, summaryTag: 'declare_secession', cooldown: 60 },
  { id: 'vas_recognize_indep', name: 'Признать независимость', description: 'Мирно отпускает вассала без войны.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.28, coinCost: 0, summaryTag: 'recognize_indep', cooldown: 48 },
  { id: 'vas_reject_indep', name: 'Отвергнуть независимость', description: 'Сохраняет претензию на подчинение мятежного поселения.', domain: 'diplomacy_vassal', authority: 'ruler', risk: 0.74, coinCost: 0, summaryTag: 'reject_indep', cooldown: 40 },

  // --- Diplomacy: Break & Conflict ---
  { id: 'cnf_break_alliance', name: 'Разорвать союз', description: 'Прекращает военный союз и фиксирует потерю доверия.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.64, coinCost: 0, summaryTag: 'break_alliance', cooldown: 36 },
  { id: 'cnf_break_trade', name: 'Разорвать торговое соглашение', description: 'Закрывает торговые льготы и поднимает пошлины.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.48, coinCost: 0, summaryTag: 'break_trade', cooldown: 32 },
  { id: 'cnf_ultimatum', name: 'Выдвинуть ультиматум', description: 'Жёсткое требование под угрозой объявления войны.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.76, coinCost: 2, summaryTag: 'ultimatum', cooldown: 36 },
  { id: 'cnf_demand_comp', name: 'Потребовать компенсацию', description: 'Требует возмещения убытков за грабёж или нарушение договора.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.52, coinCost: 1, summaryTag: 'demand_comp', cooldown: 30 },
  { id: 'cnf_claim_territory', name: 'Объявить территориальную претензию', description: 'Оспаривает принадлежность пограничного объекта или земли.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.66, coinCost: 2, summaryTag: 'claim_territory', cooldown: 48 },
  { id: 'cnf_declare_war', name: 'Объявить войну', description: 'Формальное начало войны по накопленной RZX-причине.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.92, coinCost: 4, summaryTag: 'declare_war', cooldown: 60 },
  { id: 'cnf_offer_truce', name: 'Предложить перемирие', description: 'Временная остановка боевых действий для переговоров.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.25, coinCost: 2, summaryTag: 'offer_truce', cooldown: 32 },
  { id: 'cnf_offer_peace', name: 'Предложить мир', description: 'Официальное мирное соглашение с фиксацией условий.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.22, coinCost: 5, summaryTag: 'offer_peace', cooldown: 44 },
  { id: 'cnf_exchange_prisoners', name: 'Предложить обмен пленными', description: 'Договорённость о возврате пленников обеих сторон.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.24, coinCost: 2, summaryTag: 'prisoners', cooldown: 28 },
  { id: 'cnf_demand_surrender', name: 'Потребовать капитуляции', description: 'Предлагает противнику сложить оружие и подчиниться.', domain: 'diplomacy_conflict', authority: 'ruler', risk: 0.7, coinCost: 1, summaryTag: 'surrender', cooldown: 40 },

  // --- Diplomacy: Coordination ---
  { id: 'crd_joint_exp', name: 'Предложить совместную экспедицию', description: 'Совместная разведка или основание пограничного пункта.', domain: 'diplomacy_coord', authority: 'ruler', risk: 0.34, coinCost: 4, summaryTag: 'joint_exp', cooldown: 44 },
  { id: 'crd_joint_road', name: 'Предложить строительство дороги', description: 'Согласует физическую прокладку межпоселенческого тракта.', domain: 'diplomacy_coord', authority: 'ruler', risk: 0.2, coinCost: 5, summaryTag: 'joint_road', cooldown: 48 },
  { id: 'crd_joint_fort', name: 'Предложить постройку укреплений', description: 'Совместная застава или укрепление на спорном направлении.', domain: 'diplomacy_coord', authority: 'ruler', risk: 0.28, coinCost: 6, summaryTag: 'joint_fort', cooldown: 48 },
  { id: 'crd_shared_route', name: 'Предложить общий торговый маршрут', description: 'Совместная охрана и беспошлинный транзит караванов.', domain: 'diplomacy_coord', authority: 'ruler', risk: 0.18, coinCost: 3, summaryTag: 'shared_route', cooldown: 36 },
  { id: 'crd_request_food', name: 'Запросить продовольствие', description: 'Обращается к соседу за срочной поставкой зерна.', domain: 'diplomacy_coord', authority: 'ruler', risk: 0.24, coinCost: 1, summaryTag: 'request_food', cooldown: 24 },
  { id: 'crd_offer_resources', name: 'Предложить поставку ресурсов', description: 'Инициативная продажа или передача избытка ресурсов.', domain: 'diplomacy_coord', authority: 'merchant', risk: 0.16, coinCost: 1, summaryTag: 'offer_res', cooldown: 24 },
  { id: 'crd_army_passage', name: 'Запросить проход армии', description: 'Дипломатический запрос на мирный марш через чужую землю.', domain: 'diplomacy_coord', authority: 'commander', risk: 0.36, coinCost: 2, summaryTag: 'army_passage', cooldown: 28 },
  { id: 'crd_escort_traders', name: 'Совместная защита торговцев', description: 'Выделение стражи для сопровождения общих караванов.', domain: 'diplomacy_coord', authority: 'commander', risk: 0.26, coinCost: 3, summaryTag: 'escort_traders', cooldown: 30 },

  // --- Trade & Currency ---
  { id: 'trd_find_partner', name: 'Найти торгового партнёра', description: 'Ищет известное поселение с нужным избытком ресурсов.', domain: 'trade', authority: 'merchant', risk: 0.1, coinCost: 0, summaryTag: 'find_partner', cooldown: 16 },
  { id: 'trd_propose_deal', name: 'Предложить торговую сделку', description: 'Формирует заявку и отправляет гонца с оплатой.', domain: 'trade', authority: 'merchant', risk: 0.22, coinCost: 2, summaryTag: 'propose_deal', cooldown: 20 },
  { id: 'trd_counteroffer', name: 'Сделать встречное предложение', description: 'Корректирует цену или объём сделки исходя из локального рынка.', domain: 'trade', authority: 'merchant', risk: 0.18, coinCost: 0, summaryTag: 'counteroffer', cooldown: 16 },
  { id: 'trd_dispatch_caravan', name: 'Подготовить и отправить караван', description: 'Физическая отправка зарезервированного груза покупателю.', domain: 'trade', authority: 'merchant', risk: 0.34, coinCost: 3, summaryTag: 'dispatch_caravan', cooldown: 24 },
  { id: 'trd_hire_escort', name: 'Нанять охрану каравана', description: 'Снижает риск грабежа ценой монет из казны.', domain: 'trade', authority: 'merchant', risk: 0.14, coinCost: 4, summaryTag: 'hire_escort', cooldown: 20 },
  { id: 'trd_long_contract', name: 'Заключить долгосрочный контракт', description: 'Фиксирует регулярный обмен с взаимными обязательствами.', domain: 'trade', authority: 'ruler', risk: 0.28, coinCost: 5, summaryTag: 'long_contract', cooldown: 48 },

  // --- Tariffs & Market Policy ---
  { id: 'tar_lower_internal', name: 'Снизить внутренние пошлины', description: 'Облегчает торговлю внутри политического объединения.', domain: 'tariff', authority: 'ruler', risk: 0.12, coinCost: 0, summaryTag: 'lower_internal', cooldown: 28 },
  { id: 'tar_abolish_internal', name: 'Отменить внутренние пошлины', description: 'Свободный рынок между союзниками и вассалами.', domain: 'tariff', authority: 'ruler', risk: 0.2, coinCost: 0, summaryTag: 'abolish_internal', cooldown: 36 },
  { id: 'tar_raise_internal', name: 'Ввести внутренние пошлины', description: 'Пополняет казну за счёт транзита, но снижает лояльность вассалов.', domain: 'tariff', authority: 'ruler', risk: 0.42, coinCost: 0, summaryTag: 'raise_internal', cooldown: 32 },
  { id: 'tar_lower_foreign', name: 'Снизить межфракционные пошлины', description: 'Привлекает внешние караваны и повышает транзитную выгоду.', domain: 'tariff', authority: 'ruler', risk: 0.22, coinCost: 0, summaryTag: 'lower_foreign', cooldown: 30 },
  { id: 'tar_raise_foreign', name: 'Повысить межфракционные пошлины', description: 'Ограничивает внешний ввоз и усиливает доход с чужих обозов.', domain: 'tariff', authority: 'ruler', risk: 0.44, coinCost: 0, summaryTag: 'raise_foreign', cooldown: 30 },
  { id: 'tar_blockade', name: 'Ввести торговую блокаду', description: 'Перекрывает провоз товаров к враждебному поселению.', domain: 'tariff', authority: 'ruler', risk: 0.68, coinCost: 2, summaryTag: 'blockade', cooldown: 40 },
  { id: 'tar_free_transit', name: 'Разрешить беспошлинный транзит', description: 'Превращает поселение в привлекательный торговый перекрёсток.', domain: 'tariff', authority: 'ruler', risk: 0.18, coinCost: 0, summaryTag: 'free_transit', cooldown: 36 },
  { id: 'tar_toggle_market', name: 'Открыть или закрыть рынок', description: 'Управляет допуском чужих торговцев в поселение.', domain: 'tariff', authority: 'ruler', risk: 0.25, coinCost: 0, summaryTag: 'toggle_market', cooldown: 24 },

  // --- Infrastructure ---
  { id: 'inf_build_road', name: 'Начать строительство дороги', description: 'Запускает физическую прокладку дороги с реальными материалами.', domain: 'infrastructure', authority: 'ruler', risk: 0.2, coinCost: 6, summaryTag: 'build_road', cooldown: 48 },
  { id: 'inf_repair_road', name: 'Ремонтировать дорогу', description: 'Восстанавливает изношенный или заваленный участок пути.', domain: 'infrastructure', authority: 'any', risk: 0.12, coinCost: 2, summaryTag: 'repair_road', cooldown: 24 },
  { id: 'inf_fort_road', name: 'Укрепить торговый маршрут', description: 'Повышает безопасность и скорость движения караванов.', domain: 'infrastructure', authority: 'commander', risk: 0.24, coinCost: 8, summaryTag: 'fort_road', cooldown: 48 },
  { id: 'inf_build_outpost', name: 'Построить укреплённый пункт', description: 'Закладывает заставу или форпост на стратегическом участке.', domain: 'infrastructure', authority: 'commander', risk: 0.34, coinCost: 10, summaryTag: 'build_outpost', cooldown: 56 },
  { id: 'inf_block_road', name: 'Заблокировать дорогу', description: 'Перекрывает проход противнику или караванам.', domain: 'infrastructure', authority: 'commander', risk: 0.56, coinCost: 1, summaryTag: 'block_road', cooldown: 30 },

  // --- Army Organization & Tasks ---
  { id: 'arm_form', name: 'Сформировать общую армию', description: 'Объединяет добровольцев и контингенты под командованием генерала.', domain: 'army_task', authority: 'ruler', risk: 0.32, coinCost: 8, summaryTag: 'form_army', cooldown: 56 },
  { id: 'arm_march', name: 'Приказ армии: марш', description: 'Физически передаёт приказ через гонца на выдвижение армии.', domain: 'army_task', authority: 'commander', risk: 0.36, coinCost: 2, summaryTag: 'march', cooldown: 24 },
  { id: 'arm_patrol', name: 'Приказ армии: патруль границ', description: 'Организует дозор вдоль дорог и рубежей поселений.', domain: 'army_task', authority: 'commander', risk: 0.2, coinCost: 1, summaryTag: 'patrol', cooldown: 20 },
  { id: 'arm_split', name: 'Разделить армию на отряды', description: 'Выделяет отдельное подразделение со своим командиром.', domain: 'army_task', authority: 'commander', risk: 0.26, coinCost: 0, summaryTag: 'split', cooldown: 24 },
  { id: 'arm_merge', name: 'Объединить отряды', description: 'Повышает уровень LOD и связность при достаточной дисциплине.', domain: 'army_task', authority: 'commander', risk: 0.16, coinCost: 0, summaryTag: 'merge', cooldown: 24 },
  { id: 'arm_escort', name: 'Сопровождение каравана или гонца', description: 'Назначает вооружённый эскорт для защиты логистики.', domain: 'army_task', authority: 'commander', risk: 0.22, coinCost: 2, summaryTag: 'escort', cooldown: 24 },
  { id: 'arm_intercept', name: 'Перехват противника', description: 'Выдвигает подразделение навстречу замеченной угрозе.', domain: 'army_task', authority: 'commander', risk: 0.68, coinCost: 2, summaryTag: 'intercept', cooldown: 28 },
  { id: 'arm_build_fort', name: 'Армейская стройка укреплений', description: 'Выделяет строительный отряд из армии при наличии материалов.', domain: 'army_fort', authority: 'commander', risk: 0.24, coinCost: 6, summaryTag: 'build_fort', cooldown: 40 },
];

export const POLITICS_CARD_META: Record<string, PoliticsCardMeta> = {};

export const POLITICS_AND_ARMIES_CARDS: NpcActionCardDefinition[] = RAW_POLITICS_CARDS.map((r, i) => {
  POLITICS_CARD_META[r.id] = {
    domain: r.domain,
    requiresAuthority: r.authority,
    coinCost: r.coinCost,
    summaryTag: r.summaryTag,
  };
  return enrichCardWithUnifiedMetadata({
    id: r.id,
    code: 1200 + i,
    category: r.domain.startsWith('trade') || r.domain === 'tariff' ? 'craft' : r.domain.startsWith('army') ? 'competition' : 'social',
    name: r.name,
    description: r.description,
    actionIntent: r.id,
    rzxProfile: neutralRzxProfile(r.id, r.domain, r.risk),
    energyCost: 0.03,
    grainCost: 0,
    risk: r.risk,
    disruption: r.domain === 'diplomacy_conflict' ? 0.6 : 0.2,
    worldEffect: r.domain === 'infrastructure' ? 'work-help' : 'social-gather',
    directEffects: [r.description],
    secondaryEffects: ['Проходит через физическую доставку гонцами, караванами или приказами армии.'],
    memeTag: `pol:${r.domain}`,
    combinableTags: [r.domain, r.summaryTag],
    cooldownTicks: r.cooldown,
    boosterActionKey: r.id,
    scope: 'settlement',
    authorityReq: r.authority === 'ruler' ? 'hub_leader' : r.authority === 'commander' ? 'commander' : r.authority === 'merchant' ? 'organizer' : 'any',
    durationType: 'timed',
    durationTicks: 18,
    physicalProcesses: ['courier', 'caravan', 'road', 'army'],
    possibleDeviations: ['перехват гонца', 'отказ по RZX', 'грабёж каравана'],
    failureConditions: ['недостаточно монет', 'нет свободного гонца', 'война/блокада'],
  });
});
