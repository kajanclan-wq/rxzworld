/**
 * Autonomous NPC Action Card Catalog — 90 action cards across 9 categories (I–IX).
 *
 * Residents, artisans, guards, and leaders autonomously activate these cards
 * via RZX resonance, respecting physical preconditions (carts, partners, guard
 * presence), forming compatible 2-card combos, spreading memes, and producing
 * tangible changes in the simulation world.
 */

import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type CardAuthorityLevel,
  type CorpseActionKind,
  type ElvenEscalationStage,
  type ExpeditionMissionType,
  type IntentCategory,
  type NpcActionCardDefinition,
  type NpcActionCategory,
  type NpcActionWorldEffect,
  type ResonantTokenId,
  type RZXCardProfile,
  type RzxMode,
  type RzxOperator,
  type SharedIntent,
  type SpeciesId,
  type UndeadForm,
} from './types';
import { hashString } from './rzx';
import { BOOSTER_CARD_ROWS, enrichCardWithUnifiedMetadata } from './boosterCards';
import { SPECIES_HOSTILITY_NPC_CARDS } from './speciesHostilityCards';
import { PHYSICAL_ECONOMY_NPC_CARDS } from './physicalEconomyCards';
import { SETTLEMENT_ECONOMY_NPC_CARDS } from './settlementEconomyCards';
import { SURVIVAL_NPC_CARDS } from './survivalCards';
import { WORLD_AUTONOMY_NPC_CARDS } from './worldAutonomyCards';
import { POLITICS_AND_ARMIES_CARDS } from './politicsAndArmiesCards';
import { COMMUNICATION_NPC_CARDS } from './communicationCards';

export const NPC_ACTION_CATEGORY_LABELS_RU: Record<NpcActionCategory, string> = {
  craft: 'Ремесло и труд',
  leisure: 'Быт, отдых и развлечения',
  absurd: 'Абсурд и физический балаган',
  sabotage: 'Пакости и мелкий саботаж',
  social: 'Социальная активность и организация',
  competition: 'Конкуренция и борьба за статус',
  risk: 'Нарушения и риск',
  memes: 'Знания, слухи и мемы',
  initiatives: 'Долгосрочные личные инициативы',
};

const CATEGORY_TOKENS: Record<NpcActionCategory, Partial<Record<ResonantTokenId, number>>> = {
  craft: { 'προλεκτικη-κοινοτητα-υφης': 0.72, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.56 },
  leisure: { 'προλεκτικη-κοινοτητα-υφης': 0.64, 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.48 },
  absurd: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.84, 'πολυεστιακη-ημιφωτιση': 0.62 },
  sabotage: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.66, 'αορατη-πυκνωση-επικοινωνιας': 0.58 },
  social: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.8, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.66 },
  competition: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.74, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.68 },
  risk: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.78, 'ανασταλτικη-συνενοηση': 0.2 },
  memes: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.78, 'ελασματικη-συνυφανση-καθρεπτισμου': 0.7 },
  initiatives: { 'αορατη-πυκνωση-επικοινωνιας': 0.72, 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.64 },
};

const clamp01 = (v: number): number => Math.max(0.02, Math.min(0.98, Number(v.toFixed(3))));

function unitNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface ActionSeedRow {
  code: number;
  category: NpcActionCategory;
  name: string;
  description: string;
  absurdity: number;
  rarity: number;
  risk: number;
  disruption: number;
  worldEffect: NpcActionWorldEffect;
  energyCost: number;
  grainCost: number;
  memeTag: string;
  combinableTags: string[];
  cooldownTicks: number;
  requiresCart?: boolean;
  requiresPartner?: boolean;
  requiresGuardAttention?: boolean;
  speciesReq?: SpeciesId;
  cultureSource?: SpeciesId;
  transmissible?: boolean;
  hybridTags?: string[];
  undeadAction?: 'restore' | 'convert' | 'maintain';
  factionProfile?: SpeciesId;
  requiresCorpse?: boolean;
  requiresBattlefield?: boolean;
  requiresCemetery?: boolean;
  requiresFort?: boolean;
  requiresCustodial?: boolean;
  requiresHostileHub?: boolean;
  missionType?: ExpeditionMissionType;
  corpseAction?: CorpseActionKind;
  undeadFormTarget?: UndeadForm;
  warAction?: string;
  custodialAction?: ElvenEscalationStage | 'appoint_curator' | 'establish_custody';
}

function buildActionRzxProfile(row: ActionSeedRow): RZXCardProfile {
  const h = hashString(`npc:${row.code}:${row.category}:${row.name}`);
  const baseTokens = CATEGORY_TOKENS[row.category];

  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, idx) => {
    const base = baseTokens[tok] ?? 0.3;
    const jitter = (unitNoise(h + idx * 17.3 + row.code * 2.9) - 0.5) * 0.32;
    const absBoost = tok === 'εντροπικη-πληροφορικοτητα-καθρεπτισμου' ? row.absurdity * 0.22 : 0;
    tokenAffinity[tok] = clamp01(base + jitter + absBoost);
  });

  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((mode, idx) => {
    let base = 0.36 + (unitNoise(h * 1.4 + idx * 23.7 + row.code) - 0.5) * 0.32;
    if (mode === 'translogical') base += row.absurdity * 0.4;
    if (mode === 'polyphonic-state') base += row.category === 'social' || row.category === 'memes' ? 0.22 : 0;
    if (mode === 'quantum-resonance') base += row.category === 'initiatives' || row.category === 'competition' ? 0.2 : 0;
    modeAffinity[mode] = clamp01(base);
  });

  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, idx) => {
    let base = 0.34 + (unitNoise(h * 1.9 + idx * 31.1 + row.code * 1.7) - 0.5) * 0.32;
    if (op === 'GLITCH' || op === 'NOISE') base += row.absurdity * 0.32 + row.disruption * 0.16;
    if (op === 'MUTATE') base += row.absurdity * 0.24 + (row.category === 'memes' ? 0.22 : 0);
    if (op === 'SEED') base += row.category === 'craft' || row.category === 'initiatives' ? 0.22 : 0;
    if (op === 'RESONATE') base += row.category === 'social' ? 0.24 : 0;
    operatorAffinity[op] = clamp01(base);
  });

  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: clamp01(row.absurdity),
    rarity: clamp01(row.rarity),
    ambiguity: clamp01(0.2 + row.absurdity * 0.4 + (row.category === 'memes' ? 0.18 : 0)),
    enforcementComplexity: clamp01(0.18 + row.risk * 0.5),
    institutionalLoad: clamp01(0.15 + row.disruption * 0.45),
    socialDisruption: clamp01(row.disruption),
    reversibility: clamp01(1 - row.risk * 0.55),
  };
}

const RAW_ACTION_ROWS: ActionSeedRow[] = [
  // === Категория I. Профессиональная деятельность и ремесло (01–10) ===
  { code: 1, category: 'craft', name: 'Подработать у соседа', description: 'Помочь соседнему хозяйству за долю хлеба и доверия.', absurdity: 0.06, rarity: 0.1, risk: 0.05, disruption: 0.05, worldEffect: 'work-help', energyCost: 0.12, grainCost: 0, memeTag: 'взаимовыручка', combinableTags: ['ремесло', 'труд', 'общение'], cooldownTicks: 18, requiresPartner: true },
  { code: 2, category: 'craft', name: 'Смастерить что-нибудь на продажу', description: 'Изготовить простую утварь или инструмент сверх нормы.', absurdity: 0.08, rarity: 0.14, risk: 0.06, disruption: 0.04, worldEffect: 'craft-boost', energyCost: 0.14, grainCost: 0, memeTag: 'ремесло', combinableTags: ['торг', 'труд'], cooldownTicks: 22 },
  { code: 3, category: 'craft', name: 'Починить чужую вещь', description: 'Бесплатно или за молву выправить сломанное орудие.', absurdity: 0.08, rarity: 0.16, risk: 0.04, disruption: 0.04, worldEffect: 'work-help', energyCost: 0.1, grainCost: 0, memeTag: 'починка', combinableTags: ['взаимовыручка', 'ремесло'], cooldownTicks: 20, requiresPartner: true },
  { code: 4, category: 'craft', name: 'Научить ремеслу', description: 'Поделиться навыком с ближним, повышая его мастерство.', absurdity: 0.1, rarity: 0.24, risk: 0.05, disruption: 0.05, worldEffect: 'craft-boost', energyCost: 0.12, grainCost: 0, memeTag: 'школа', combinableTags: ['ремесло', 'сообщество'], cooldownTicks: 28, requiresPartner: true },
  { code: 5, category: 'craft', name: 'Поставить производство на поток', description: 'Ускорить выработку поселения слаженным ритмом.', absurdity: 0.12, rarity: 0.42, risk: 0.14, disruption: 0.1, worldEffect: 'craft-boost', energyCost: 0.18, grainCost: 0.5, memeTag: 'поток', combinableTags: ['труд', 'ремесло', 'инициатива'], cooldownTicks: 36 },
  { code: 6, category: 'craft', name: 'Собрать инструменты в одном месте', description: 'Упорядочить общие топоры и кирки на одной стойке.', absurdity: 0.14, rarity: 0.2, risk: 0.08, disruption: 0.08, worldEffect: 'craft-boost', energyCost: 0.09, grainCost: 0, memeTag: 'порядок', combinableTags: ['ремесло', 'розыгрыш'], cooldownTicks: 24 },
  { code: 7, category: 'craft', name: 'Изобрести собственный способ работы', description: 'Попробовать необычный приём труда — риск ошибки или прорыв.', absurdity: 0.34, rarity: 0.46, risk: 0.22, disruption: 0.18, worldEffect: 'craft-boost', energyCost: 0.14, grainCost: 0, memeTag: 'новшество', combinableTags: ['ремесло', 'балаган'], cooldownTicks: 30 },
  { code: 8, category: 'craft', name: 'Проверить чужое мастерство', description: 'Осмотреть работу соседа и дать громкую оценку.', absurdity: 0.18, rarity: 0.22, risk: 0.12, disruption: 0.14, worldEffect: 'social-gather', energyCost: 0.06, grainCost: 0, memeTag: 'оценка', combinableTags: ['соперничество', 'ремесло'], cooldownTicks: 22, requiresPartner: true },
  { code: 9, category: 'craft', name: 'Продавать услуги всем подряд', description: 'Предлагать помощь любому встречному за мелкую долю зерна.', absurdity: 0.2, rarity: 0.26, risk: 0.1, disruption: 0.12, worldEffect: 'work-help', energyCost: 0.12, grainCost: 0, memeTag: 'торг', combinableTags: ['ремесло', 'общение'], cooldownTicks: 20 },
  { code: 10, category: 'craft', name: 'Создать ремесленный кружок', description: 'Объединить нескольких работников вокруг общего горна.', absurdity: 0.16, rarity: 0.48, risk: 0.12, disruption: 0.1, worldEffect: 'faction-organize', energyCost: 0.14, grainCost: 0, memeTag: 'сообщество', combinableTags: ['ремесло', 'инициатива'], cooldownTicks: 40, requiresPartner: true },

  // === Категория II. Быт, отдых и развлечения (11–20) ===
  { code: 11, category: 'leisure', name: 'Посидеть и ничего не делать', description: 'Намеренная передышка на пороге вопреки спешке.', absurdity: 0.22, rarity: 0.1, risk: 0.04, disruption: 0.06, worldEffect: 'rest-recover', energyCost: -0.1, grainCost: 0, memeTag: 'покой', combinableTags: ['отдых', 'балаган'], cooldownTicks: 16 },
  { code: 12, category: 'leisure', name: 'Устроить застолье', description: 'Собрать ближних вокруг хлеба и шуток.', absurdity: 0.18, rarity: 0.34, risk: 0.1, disruption: 0.18, worldEffect: 'social-gather', energyCost: -0.06, grainCost: 1.5, memeTag: 'праздник', combinableTags: ['общение', 'отдых'], cooldownTicks: 34, requiresPartner: true },
  { code: 13, category: 'leisure', name: 'Спеть на улице', description: 'Затянуть песню во весь голос на площади.', absurdity: 0.32, rarity: 0.22, risk: 0.1, disruption: 0.22, worldEffect: 'noise-disrupt', energyCost: 0.04, grainCost: 0, memeTag: 'песня', combinableTags: ['балаган', 'праздник', 'шум'], cooldownTicks: 20 },
  { code: 14, category: 'leisure', name: 'Устроить соревнование по глупости', description: 'Подбить толпу на смешное состязание.', absurdity: 0.72, rarity: 0.5, risk: 0.18, disruption: 0.38, worldEffect: 'absurd-stunt', energyCost: 0.08, grainCost: 0, memeTag: 'балаган', combinableTags: ['шум', 'общение', 'праздник'], cooldownTicks: 30, requiresPartner: true },
  { code: 15, category: 'leisure', name: 'Пойти гулять без цели', description: 'Пройтись по окраине просто ради ветра и вида.', absurdity: 0.2, rarity: 0.14, risk: 0.08, disruption: 0.05, worldEffect: 'rest-recover', energyCost: 0.05, grainCost: 0, memeTag: 'прогулка', combinableTags: ['отдых', 'покой'], cooldownTicks: 18 },
  { code: 16, category: 'leisure', name: 'Показать необычный трюк', description: 'Привлечь внимание ловкостью или нелепой позой.', absurdity: 0.44, rarity: 0.28, risk: 0.16, disruption: 0.2, worldEffect: 'absurd-stunt', energyCost: 0.07, grainCost: 0, memeTag: 'трюк', combinableTags: ['балаган', 'песня'], cooldownTicks: 22 },
  { code: 17, category: 'leisure', name: 'Поспорить о полной ерунде', description: 'Затеять горячий спор из-за пустяка прямо у дороги.', absurdity: 0.52, rarity: 0.24, risk: 0.14, disruption: 0.24, worldEffect: 'social-gather', energyCost: 0.05, grainCost: 0, memeTag: 'спор', combinableTags: ['слух', 'шум'], cooldownTicks: 20, requiresPartner: true },
  { code: 18, category: 'leisure', name: 'Устроить самодельный праздник', description: 'Объявить повод для веселья без разрешения властей.', absurdity: 0.48, rarity: 0.46, risk: 0.2, disruption: 0.34, worldEffect: 'social-gather', energyCost: 0.1, grainCost: 1.0, memeTag: 'праздник', combinableTags: ['общение', 'балаган', 'мем'], cooldownTicks: 38, requiresPartner: true },
  { code: 19, category: 'leisure', name: 'Придумать новую игру', description: 'Сочинить дворовую забаву, которая может стать традицией.', absurdity: 0.38, rarity: 0.38, risk: 0.08, disruption: 0.2, worldEffect: 'meme-tradition', energyCost: 0.06, grainCost: 0, memeTag: 'игра', combinableTags: ['мем', 'отдых'], cooldownTicks: 32 },
  { code: 20, category: 'leisure', name: 'Спать где придётся', description: 'Улечься прямо на лавке или под навесом посреди дня.', absurdity: 0.5, rarity: 0.2, risk: 0.18, disruption: 0.16, worldEffect: 'rest-recover', energyCost: -0.14, grainCost: 0, memeTag: 'лень', combinableTags: ['покой', 'балаган'], cooldownTicks: 20 },

  // === Категория III. Абсурдные поступки и физический балаган (21–36) ===
  { code: 21, category: 'absurd', name: 'Ходить на руках', description: 'Пройтись по улице вверх ногами на глазах у соседей.', absurdity: 0.88, rarity: 0.48, risk: 0.2, disruption: 0.32, worldEffect: 'absurd-stunt', energyCost: 0.12, grainCost: 0, memeTag: 'балаган', combinableTags: ['трюк', 'шум', 'песня'], cooldownTicks: 28 },
  { code: 22, category: 'absurd', name: 'Пукнуть в чужую сторону', description: 'Дерзкая грубость, вызывающая смех или обиду у прохожего.', absurdity: 0.94, rarity: 0.36, risk: 0.28, disruption: 0.36, worldEffect: 'absurd-stunt', energyCost: 0.02, grainCost: 0, memeTag: 'дерзость', combinableTags: ['балаган', 'спор', 'розыгрыш'], cooldownTicks: 22, requiresPartner: true },
  { code: 23, category: 'absurd', name: 'Пукнуть в самый неподходящий момент', description: 'Испортить тишину собрания или проверки стражи.', absurdity: 0.98, rarity: 0.54, risk: 0.42, disruption: 0.52, worldEffect: 'noise-disrupt', energyCost: 0.02, grainCost: 0, memeTag: 'скандал', combinableTags: ['балаган', 'шум', 'риск'], cooldownTicks: 32, requiresGuardAttention: true },
  { code: 24, category: 'absurd', name: 'Ползать по земле', description: 'Демонстративно передвигаться ползком по площади.', absurdity: 0.86, rarity: 0.44, risk: 0.16, disruption: 0.28, worldEffect: 'absurd-stunt', energyCost: 0.09, grainCost: 0, memeTag: 'балаган', combinableTags: ['процессия', 'мем'], cooldownTicks: 26 },
  { code: 25, category: 'absurd', name: 'Стоять на голове', description: 'Замереть вниз головой рядом с воротами или амбаром.', absurdity: 0.84, rarity: 0.46, risk: 0.18, disruption: 0.26, worldEffect: 'absurd-stunt', energyCost: 0.08, grainCost: 0, memeTag: 'трюк', combinableTags: ['балаган', 'покой'], cooldownTicks: 26 },
  { code: 26, category: 'absurd', name: 'Носить предмет на голове', description: 'Водрузить ведро, камень или табурет на макушку.', absurdity: 0.78, rarity: 0.34, risk: 0.12, disruption: 0.22, worldEffect: 'absurd-stunt', energyCost: 0.05, grainCost: 0, memeTag: 'мем', combinableTags: ['балаган', 'традиция'], cooldownTicks: 22 },
  { code: 27, category: 'absurd', name: 'Разговаривать с животным как с начальником', description: 'Всерьёз докладывать псу или козе о делах двора.', absurdity: 0.9, rarity: 0.5, risk: 0.14, disruption: 0.24, worldEffect: 'meme-tradition', energyCost: 0.04, grainCost: 0, memeTag: 'балаган', combinableTags: ['слух', 'традиция'], cooldownTicks: 28 },
  { code: 28, category: 'absurd', name: 'Передвигаться задом наперёд', description: 'Идти спиной вперёд сквозь поток рабочих.', absurdity: 0.82, rarity: 0.42, risk: 0.2, disruption: 0.3, worldEffect: 'absurd-stunt', energyCost: 0.07, grainCost: 0, memeTag: 'балаган', combinableTags: ['процессия', 'шум'], cooldownTicks: 24 },
  { code: 29, category: 'absurd', name: 'Притвориться статуей', description: 'Неподвижно стоять на перекрёстке, пугая и смешивая людей.', absurdity: 0.74, rarity: 0.38, risk: 0.1, disruption: 0.18, worldEffect: 'absurd-stunt', energyCost: 0.03, grainCost: 0, memeTag: 'покой', combinableTags: ['балаган', 'розыгрыш'], cooldownTicks: 24 },
  { code: 30, category: 'absurd', name: 'Устроить нелепую процессию', description: 'Собрать цепочку зевак и важно обойти весь двор.', absurdity: 0.9, rarity: 0.62, risk: 0.24, disruption: 0.46, worldEffect: 'absurd-procession', energyCost: 0.09, grainCost: 0, memeTag: 'процессия', combinableTags: ['балаган', 'песня', 'праздник'], cooldownTicks: 38, requiresPartner: true },
  { code: 31, category: 'absurd', name: 'Носить чужой стул за собой', description: 'Таскать за собой соседскую скамью на все дела.', absurdity: 0.86, rarity: 0.48, risk: 0.22, disruption: 0.3, worldEffect: 'tool-hide', energyCost: 0.08, grainCost: 0, memeTag: 'розыгрыш', combinableTags: ['балаган', 'спор'], cooldownTicks: 28 },
  { code: 32, category: 'absurd', name: 'Объявить себя мастером бесполезного дела', description: 'Торжественно открыть лавку по ничему не нужному занятию.', absurdity: 0.88, rarity: 0.56, risk: 0.12, disruption: 0.26, worldEffect: 'meme-tradition', energyCost: 0.05, grainCost: 0, memeTag: 'мем', combinableTags: ['балаган', 'инициатива'], cooldownTicks: 34 },
  { code: 33, category: 'absurd', name: 'Сделать всё наоборот', description: 'Упрямо выполнять обычные просьбы шиворот-навыворот.', absurdity: 0.84, rarity: 0.5, risk: 0.28, disruption: 0.4, worldEffect: 'noise-disrupt', energyCost: 0.06, grainCost: 0, memeTag: 'вызов', combinableTags: ['балаган', 'риск'], cooldownTicks: 28 },
  { code: 34, category: 'absurd', name: 'Устроить соревнование по самому нелепому поведению', description: 'Созвать соседей и выяснить, кто выдумает большую дикость.', absurdity: 0.94, rarity: 0.66, risk: 0.26, disruption: 0.5, worldEffect: 'absurd-procession', energyCost: 0.1, grainCost: 0, memeTag: 'балаган', combinableTags: ['процессия', 'праздник', 'мем'], cooldownTicks: 40, requiresPartner: true },
  { code: 35, category: 'absurd', name: 'Переименовать все предметы вокруг', description: 'Настаивать на выдуманных именах для телег, стен и бадей.', absurdity: 0.86, rarity: 0.52, risk: 0.14, disruption: 0.28, worldEffect: 'rumor-spread', energyCost: 0.04, grainCost: 0, memeTag: 'мем', combinableTags: ['слух', 'балаган'], cooldownTicks: 30 },
  { code: 36, category: 'absurd', name: 'Выполнять обычную работу максимально странным способом', description: 'Работать наперекос ради смеха или протеста.', absurdity: 0.8, rarity: 0.44, risk: 0.2, disruption: 0.3, worldEffect: 'absurd-stunt', energyCost: 0.1, grainCost: 0, memeTag: 'балаган', combinableTags: ['ремесло', 'шум'], cooldownTicks: 26 },

  // === Категория IV. Пакости, розыгрыши и мелкий саботаж (37–48) ===
  { code: 37, category: 'sabotage', name: 'Переставить чужую телегу', description: 'Оттолкнуть незапертую повозку к другой стороне двора.', absurdity: 0.62, rarity: 0.4, risk: 0.36, disruption: 0.44, worldEffect: 'cart-prank', energyCost: 0.11, grainCost: 0, memeTag: 'розыгрыш', combinableTags: ['саботаж', 'балаган'], cooldownTicks: 34, requiresCart: true },
  { code: 38, category: 'sabotage', name: 'Спрятать инструмент', description: 'Унести топор или кирку за навес, сорвав чужую работу.', absurdity: 0.5, rarity: 0.34, risk: 0.34, disruption: 0.38, worldEffect: 'tool-hide', energyCost: 0.06, grainCost: 0, memeTag: 'розыгрыш', combinableTags: ['саботаж', 'спор'], cooldownTicks: 28 },
  { code: 39, category: 'sabotage', name: 'Поменять вещи местами', description: 'Переложить чужие узлы и мешки между полками.', absurdity: 0.54, rarity: 0.3, risk: 0.28, disruption: 0.32, worldEffect: 'tool-hide', energyCost: 0.06, grainCost: 0, memeTag: 'розыгрыш', combinableTags: ['саботаж', 'балаган'], cooldownTicks: 26 },
  { code: 40, category: 'sabotage', name: 'Занять чужое рабочее место', description: 'Усесться у соседней наковальни или колодца из принципа.', absurdity: 0.42, rarity: 0.26, risk: 0.26, disruption: 0.3, worldEffect: 'rival-poach', energyCost: 0.05, grainCost: 0, memeTag: 'спор', combinableTags: ['соперничество', 'саботаж'], cooldownTicks: 24, requiresPartner: true },
  { code: 41, category: 'sabotage', name: 'Создать ложную очередь', description: 'Собрать людей ждать несуществующую выдачу хлеба.', absurdity: 0.68, rarity: 0.44, risk: 0.3, disruption: 0.42, worldEffect: 'social-gather', energyCost: 0.06, grainCost: 0, memeTag: 'слух', combinableTags: ['розыгрыш', 'шум'], cooldownTicks: 32, requiresPartner: true },
  { code: 42, category: 'sabotage', name: 'Разнести нелепый слух', description: 'Пустить по двору выдумку, искажающую общую память.', absurdity: 0.72, rarity: 0.32, risk: 0.24, disruption: 0.38, worldEffect: 'rumor-spread', energyCost: 0.04, grainCost: 0, memeTag: 'слух', combinableTags: ['мем', 'саботаж', 'спор'], cooldownTicks: 24 },
  { code: 43, category: 'sabotage', name: 'Устроить шум там, где все работают', description: 'Брякать ведрами и кричать у кузни или склада.', absurdity: 0.64, rarity: 0.34, risk: 0.3, disruption: 0.46, worldEffect: 'noise-disrupt', energyCost: 0.07, grainCost: 0, memeTag: 'шум', combinableTags: ['балаган', 'саботаж'], cooldownTicks: 26 },
  { code: 44, category: 'sabotage', name: 'Испачкать чужое имущество', description: 'Вымазать грязью повозку или связку досок соседа.', absurdity: 0.56, rarity: 0.36, risk: 0.38, disruption: 0.34, worldEffect: 'cart-prank', energyCost: 0.05, grainCost: 0, memeTag: 'пакость', combinableTags: ['саботаж', 'спор'], cooldownTicks: 28 },
  { code: 45, category: 'sabotage', name: 'Поставить препятствие на проходе', description: 'Бросить бревно или пустую бочку поперёк тропы.', absurdity: 0.48, rarity: 0.38, risk: 0.4, disruption: 0.48, worldEffect: 'road-obstacle', energyCost: 0.09, grainCost: 0, memeTag: 'саботаж', combinableTags: ['риск', 'дорога'], cooldownTicks: 34 },
  { code: 46, category: 'sabotage', name: 'Перепутать чужие запасы', description: 'Смешать расчётные мешки в кладовой.', absurdity: 0.58, rarity: 0.4, risk: 0.38, disruption: 0.42, worldEffect: 'tool-hide', energyCost: 0.07, grainCost: 0, memeTag: 'пакость', combinableTags: ['саботаж', 'слух'], cooldownTicks: 30 },
  { code: 47, category: 'sabotage', name: 'Постоянно перебивать одного человека', description: 'Не давать соседу закончить ни одной фразы.', absurdity: 0.52, rarity: 0.28, risk: 0.2, disruption: 0.28, worldEffect: 'noise-disrupt', energyCost: 0.04, grainCost: 0, memeTag: 'спор', combinableTags: ['балаган', 'шум'], cooldownTicks: 20, requiresPartner: true },
  { code: 48, category: 'sabotage', name: 'Пугать прохожих', description: 'Выскакивать из тени и кричать, поднимая переполох.', absurdity: 0.66, rarity: 0.38, risk: 0.36, disruption: 0.4, worldEffect: 'noise-disrupt', energyCost: 0.06, grainCost: 0, memeTag: 'розыгрыш', combinableTags: ['риск', 'балаган'], cooldownTicks: 26 },

  // === Категория V. Социальная активность и организация людей (49–58) ===
  { code: 49, category: 'social', name: 'Позвать людей на общее дело', description: 'Кликнуть соседей вместе поднять настил или запасти дров.', absurdity: 0.06, rarity: 0.2, risk: 0.06, disruption: 0.1, worldEffect: 'social-gather', energyCost: 0.09, grainCost: 0, memeTag: 'общение', combinableTags: ['труд', 'сообщество'], cooldownTicks: 24, requiresPartner: true },
  { code: 50, category: 'social', name: 'Собрать компанию по интересам', description: 'Сформировать тесный круг общих разговоров.', absurdity: 0.12, rarity: 0.26, risk: 0.08, disruption: 0.1, worldEffect: 'faction-organize', energyCost: 0.07, grainCost: 0, memeTag: 'сообщество', combinableTags: ['общение', 'инициатива'], cooldownTicks: 30, requiresPartner: true },
  { code: 51, category: 'social', name: 'Стать посредником в чужом конфликте', description: 'Вмешаться в ссору, снижая недоверие между дворами.', absurdity: 0.08, rarity: 0.32, risk: 0.16, disruption: 0.1, worldEffect: 'social-gather', energyCost: 0.08, grainCost: 0, memeTag: 'перемирие', combinableTags: ['общение', 'порядок'], cooldownTicks: 28, requiresPartner: true },
  { code: 52, category: 'social', name: 'Создать кружок взаимопомощи', description: 'Сплотить соседей на случай голода и болезней.', absurdity: 0.08, rarity: 0.42, risk: 0.1, disruption: 0.08, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0.5, memeTag: 'взаимовыручка', combinableTags: ['сообщество', 'инициатива'], cooldownTicks: 38, requiresPartner: true },
  { code: 53, category: 'social', name: 'Организовать общую закупку', description: 'Скинуться зерном на общие орудия или обмен.', absurdity: 0.1, rarity: 0.36, risk: 0.1, disruption: 0.08, worldEffect: 'craft-boost', energyCost: 0.08, grainCost: 0.8, memeTag: 'торг', combinableTags: ['взаимовыручка', 'общение'], cooldownTicks: 36, requiresPartner: true },
  { code: 54, category: 'social', name: 'Собрать людей против общей проблемы', description: 'Указать на нехватку или тяжесть указа и поднять ропот.', absurdity: 0.14, rarity: 0.44, risk: 0.32, disruption: 0.42, worldEffect: 'challenge-leader', energyCost: 0.1, grainCost: 0, memeTag: 'вызов', combinableTags: ['сообщество', 'соперничество'], cooldownTicks: 38, requiresPartner: true },
  { code: 55, category: 'social', name: 'Организовать коллективный отказ', description: 'Подбить работников не выполнять тяжкий указ.', absurdity: 0.18, rarity: 0.58, risk: 0.52, disruption: 0.62, worldEffect: 'challenge-leader', energyCost: 0.12, grainCost: 0, memeTag: 'бунт', combinableTags: ['вызов', 'риск', 'сообщество'], cooldownTicks: 46, requiresPartner: true },
  { code: 56, category: 'social', name: 'Создать местную традицию', description: 'Закрепить повторяемый обычай поселения.', absurdity: 0.32, rarity: 0.52, risk: 0.08, disruption: 0.14, worldEffect: 'meme-tradition', energyCost: 0.08, grainCost: 0, memeTag: 'традиция', combinableTags: ['мем', 'праздник', 'сообщество'], cooldownTicks: 44 },
  { code: 57, category: 'social', name: 'Назначить себя ответственным за всех', description: 'Взять на себя голос и распределение без спроса.', absurdity: 0.44, rarity: 0.48, risk: 0.34, disruption: 0.36, worldEffect: 'challenge-leader', energyCost: 0.09, grainCost: 0, memeTag: 'власть', combinableTags: ['соперничество', 'инициатива'], cooldownTicks: 40 },
  { code: 58, category: 'social', name: 'Создать собственную сеть помощников', description: 'Окружить себя верными людьми, переносящими вести.', absurdity: 0.14, rarity: 0.54, risk: 0.2, disruption: 0.18, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0.4, memeTag: 'сеть', combinableTags: ['сообщество', 'инициатива'], cooldownTicks: 42, requiresPartner: true },

  // === Категория VI. Конкуренция, влияние и борьба за статус (59–68) ===
  { code: 59, category: 'competition', name: 'Переманить чужих работников', description: 'Пообещать соседям лучшую долю и увести их к себе.', absurdity: 0.14, rarity: 0.44, risk: 0.34, disruption: 0.36, worldEffect: 'rival-poach', energyCost: 0.08, grainCost: 0.6, memeTag: 'соперничество', combinableTags: ['торг', 'власть'], cooldownTicks: 36, requiresPartner: true },
  { code: 60, category: 'competition', name: 'Создать конкурирующую мастерскую', description: 'Открыть свой горн в обход старого мастера.', absurdity: 0.16, rarity: 0.56, risk: 0.28, disruption: 0.3, worldEffect: 'craft-boost', energyCost: 0.16, grainCost: 0.8, memeTag: 'ремесло', combinableTags: ['соперничество', 'инициатива'], cooldownTicks: 44 },
  { code: 61, category: 'competition', name: 'Подорвать чужую репутацию', description: 'Пустить обидный намёк о нечестности соперника.', absurdity: 0.22, rarity: 0.38, risk: 0.32, disruption: 0.38, worldEffect: 'rumor-spread', energyCost: 0.05, grainCost: 0, memeTag: 'слух', combinableTags: ['соперничество', 'саботаж'], cooldownTicks: 30, requiresPartner: true },
  { code: 62, category: 'competition', name: 'Стать незаменимым посредником', description: 'Встать между складом и работниками ради влияния.', absurdity: 0.18, rarity: 0.5, risk: 0.22, disruption: 0.24, worldEffect: 'faction-organize', energyCost: 0.08, grainCost: 0, memeTag: 'власть', combinableTags: ['сеть', 'торг'], cooldownTicks: 38 },
  { code: 63, category: 'competition', name: 'Создать собственную группу влияния', description: 'Сплотить сторонников вокруг своего имени.', absurdity: 0.16, rarity: 0.58, risk: 0.34, disruption: 0.38, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0.6, memeTag: 'власть', combinableTags: ['сообщество', 'вызов'], cooldownTicks: 46, requiresPartner: true },
  { code: 64, category: 'competition', name: 'Выдвинуть себя на руководящую роль', description: 'Открыто заявить притязания на место старосты.', absurdity: 0.22, rarity: 0.62, risk: 0.42, disruption: 0.44, worldEffect: 'challenge-leader', energyCost: 0.09, grainCost: 0, memeTag: 'власть', combinableTags: ['вызов', 'соперничество'], cooldownTicks: 48 },
  { code: 65, category: 'competition', name: 'Оспорить авторитет местного лидера', description: 'Прилюдно усомниться в указах и решениях вождя.', absurdity: 0.2, rarity: 0.54, risk: 0.48, disruption: 0.54, worldEffect: 'challenge-leader', energyCost: 0.08, grainCost: 0, memeTag: 'вызов', combinableTags: ['спор', 'риск', 'бунт'], cooldownTicks: 42 },
  { code: 66, category: 'competition', name: 'Организовать альтернативное собрание', description: 'Созвать людей отдельно от замкового совета.', absurdity: 0.18, rarity: 0.6, risk: 0.44, disruption: 0.5, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0, memeTag: 'бунт', combinableTags: ['сообщество', 'вызов'], cooldownTicks: 46, requiresPartner: true },
  { code: 67, category: 'competition', name: 'Создать собственную систему распределения', description: 'Раздавать хлеб своим людям вне общей очереди.', absurdity: 0.24, rarity: 0.64, risk: 0.46, disruption: 0.52, worldEffect: 'illegal-trade', energyCost: 0.1, grainCost: 1.2, memeTag: 'власть', combinableTags: ['торг', 'бунт'], cooldownTicks: 48 },
  { code: 68, category: 'competition', name: 'Собрать сторонников для захвата должности', description: 'Тайно или открыто готовить смену власти в узле.', absurdity: 0.2, rarity: 0.78, risk: 0.68, disruption: 0.72, worldEffect: 'challenge-leader', energyCost: 0.14, grainCost: 1.0, memeTag: 'бунт', combinableTags: ['вызов', 'власть', 'риск'], cooldownTicks: 60, requiresPartner: true },

  // === Категория VII. Нарушения, риск и опасные поступки (69–78) ===
  { code: 69, category: 'risk', name: 'Испытать опасный предмет', description: 'Попробовать ветхий механизм или горячий горн на свой страх.', absurdity: 0.56, rarity: 0.44, risk: 0.58, disruption: 0.28, worldEffect: 'risk-injury', energyCost: 0.1, grainCost: 0, memeTag: 'риск', combinableTags: ['трюк', 'новшество'], cooldownTicks: 34 },
  { code: 70, category: 'risk', name: 'Залезть туда, куда не следует', description: 'Пробраться на башню, крышу или закрытый амбар.', absurdity: 0.6, rarity: 0.42, risk: 0.52, disruption: 0.34, worldEffect: 'risk-injury', energyCost: 0.08, grainCost: 0, memeTag: 'риск', combinableTags: ['балаган', 'дерзость'], cooldownTicks: 32 },
  { code: 71, category: 'risk', name: 'Устроить рискованное соревнование', description: 'Прыжки с гати или гонка на телегах без тормозов.', absurdity: 0.68, rarity: 0.54, risk: 0.62, disruption: 0.48, worldEffect: 'risk-injury', energyCost: 0.14, grainCost: 0, memeTag: 'риск', combinableTags: ['балаган', 'праздник'], cooldownTicks: 40, requiresPartner: true },
  { code: 72, category: 'risk', name: 'Взять чужую вещь на время', description: 'Унести нужный инвентарь без спроса с мыслью вернуть потом.', absurdity: 0.34, rarity: 0.32, risk: 0.44, disruption: 0.34, worldEffect: 'tool-hide', energyCost: 0.04, grainCost: 0, memeTag: 'дерзость', combinableTags: ['риск', 'розыгрыш'], cooldownTicks: 28 },
  { code: 73, category: 'risk', name: 'Проверить, насколько далеко можно зайти', description: 'Демонстративно нарушить мелочь перед глазами стражи.', absurdity: 0.52, rarity: 0.46, risk: 0.56, disruption: 0.44, worldEffect: 'noise-disrupt', energyCost: 0.06, grainCost: 0, memeTag: 'дерзость', combinableTags: ['риск', 'вызов'], cooldownTicks: 34, requiresGuardAttention: true },
  { code: 74, category: 'risk', name: 'Проникнуть на чужую территорию', description: 'Заглянуть за межевой камень соседнего владения.', absurdity: 0.32, rarity: 0.48, risk: 0.54, disruption: 0.42, worldEffect: 'rival-poach', energyCost: 0.12, grainCost: 0, memeTag: 'риск', combinableTags: ['вызов', 'сеть'], cooldownTicks: 38 },
  { code: 75, category: 'risk', name: 'Устроить самовольную перестройку', description: 'Наскоро перекроить навес или дверь без разрешения.', absurdity: 0.48, rarity: 0.52, risk: 0.44, disruption: 0.38, worldEffect: 'personal-project', energyCost: 0.15, grainCost: 0, memeTag: 'новшество', combinableTags: ['риск', 'инициатива'], cooldownTicks: 42 },
  { code: 76, category: 'risk', name: 'Присвоить себе общественный ресурс', description: 'Укрыть горсть зерна или связку дров из общего склада.', absurdity: 0.16, rarity: 0.44, risk: 0.64, disruption: 0.52, worldEffect: 'illegal-trade', energyCost: 0.07, grainCost: -0.8, memeTag: 'кража', combinableTags: ['риск', 'бунт'], cooldownTicks: 44 },
  { code: 77, category: 'risk', name: 'Организовать незаконную торговлю', description: 'Тайный обмен в обход пошлины и указа.', absurdity: 0.2, rarity: 0.58, risk: 0.58, disruption: 0.48, worldEffect: 'illegal-trade', energyCost: 0.09, grainCost: 0.4, memeTag: 'торг', combinableTags: ['риск', 'сеть'], cooldownTicks: 42 },
  { code: 78, category: 'risk', name: 'Спрятать человека от последствий', description: 'Укрыть беглеца или нарушителя от патруля.', absurdity: 0.18, rarity: 0.62, risk: 0.66, disruption: 0.5, worldEffect: 'social-gather', energyCost: 0.09, grainCost: 0.3, memeTag: 'взаимовыручка', combinableTags: ['риск', 'бунт'], cooldownTicks: 46, requiresPartner: true },

  // === Категория VIII. Знания, слухи и культурные мемы (79–86) ===
  { code: 79, category: 'memes', name: 'Распространить новую историю', description: 'Пересказать свежий случай с прикрасами.', absurdity: 0.4, rarity: 0.22, risk: 0.1, disruption: 0.2, worldEffect: 'rumor-spread', energyCost: 0.04, grainCost: 0, memeTag: 'слух', combinableTags: ['мем', 'общение'], cooldownTicks: 22 },
  { code: 80, category: 'memes', name: 'Научить всех странному правилу', description: 'Убедить двор, что нужно стучать по порогу трижды.', absurdity: 0.84, rarity: 0.56, risk: 0.14, disruption: 0.3, worldEffect: 'meme-tradition', energyCost: 0.05, grainCost: 0, memeTag: 'традиция', combinableTags: ['мем', 'балаган', 'слух'], cooldownTicks: 34 },
  { code: 81, category: 'memes', name: 'Объявить предмет символом удачи', description: 'Провозгласить камень или старое ведро оберегом двора.', absurdity: 0.78, rarity: 0.52, risk: 0.08, disruption: 0.2, worldEffect: 'meme-tradition', energyCost: 0.04, grainCost: 0, memeTag: 'мем', combinableTags: ['традиция', 'праздник'], cooldownTicks: 34 },
  { code: 82, category: 'memes', name: 'Создать местное прозвище', description: 'Придумать липкое имя человеку, указу или башне.', absurdity: 0.62, rarity: 0.34, risk: 0.16, disruption: 0.24, worldEffect: 'rumor-spread', energyCost: 0.03, grainCost: 0, memeTag: 'прозвище', combinableTags: ['слух', 'балаган'], cooldownTicks: 24 },
  { code: 83, category: 'memes', name: 'Устроить публичное разоблачение', description: 'Громко объявить о просчёте или лжи на площади.', absurdity: 0.26, rarity: 0.5, risk: 0.42, disruption: 0.52, worldEffect: 'challenge-leader', energyCost: 0.08, grainCost: 0, memeTag: 'скандал', combinableTags: ['спор', 'вызов'], cooldownTicks: 38, requiresPartner: true },
  { code: 84, category: 'memes', name: 'Создать собственное объяснение происходящего', description: 'Толковать туман, голод или указ по-своему.', absurdity: 0.54, rarity: 0.38, risk: 0.12, disruption: 0.22, worldEffect: 'rumor-spread', energyCost: 0.05, grainCost: 0, memeTag: 'слух', combinableTags: ['мем', 'инициатива'], cooldownTicks: 28 },
  { code: 85, category: 'memes', name: 'Собрать коллекцию бесполезных предметов', description: 'Копить черепки, пустые кувшины и щепки с важным видом.', absurdity: 0.88, rarity: 0.5, risk: 0.08, disruption: 0.18, worldEffect: 'meme-tradition', energyCost: 0.05, grainCost: 0, memeTag: 'мем', combinableTags: ['балаган', 'покой'], cooldownTicks: 32 },
  { code: 86, category: 'memes', name: 'Устроить соревнование по знаниям', description: 'Сверить память о старых указах и дорогах у костра.', absurdity: 0.22, rarity: 0.36, risk: 0.06, disruption: 0.14, worldEffect: 'social-gather', energyCost: 0.06, grainCost: 0, memeTag: 'школа', combinableTags: ['общение', 'традиция'], cooldownTicks: 30, requiresPartner: true },

  // === Категория IX. Долгосрочные личные инициативы (87–90) ===
  { code: 87, category: 'initiatives', name: 'Накопить на собственное дело', description: 'Беречь малую долю зерна и инструментов для своей мастерской.', absurdity: 0.06, rarity: 0.44, risk: 0.1, disruption: 0.08, worldEffect: 'personal-project', energyCost: 0.08, grainCost: 0.4, memeTag: 'инициатива', combinableTags: ['ремесло', 'торг'], cooldownTicks: 44 },
  { code: 88, category: 'initiatives', name: 'Найти покровителя', description: 'Добиться доверия лидера или старшины для защиты и роста.', absurdity: 0.12, rarity: 0.48, risk: 0.16, disruption: 0.12, worldEffect: 'faction-organize', energyCost: 0.07, grainCost: 0, memeTag: 'сеть', combinableTags: ['власть', 'инициатива'], cooldownTicks: 44, requiresPartner: true },
  { code: 89, category: 'initiatives', name: 'Создать личную сеть знакомств', description: 'Завести связи между ремесленниками и гонцами в разных дворах.', absurdity: 0.1, rarity: 0.52, risk: 0.12, disruption: 0.12, worldEffect: 'faction-organize', energyCost: 0.08, grainCost: 0, memeTag: 'сеть', combinableTags: ['общение', 'инициатива'], cooldownTicks: 46, requiresPartner: true },
  { code: 90, category: 'initiatives', name: 'Начать собственное движение', description: 'Собрать единомышленников вокруг новой идеи, способной перекроить порядок.', absurdity: 0.24, rarity: 0.86, risk: 0.58, disruption: 0.68, worldEffect: 'challenge-leader', energyCost: 0.15, grainCost: 1.0, memeTag: 'движение', combinableTags: ['вызов', 'мем', 'сообщество', 'бунт'], cooldownTicks: 64, requiresPartner: true },

  // === Биологические карточки: Люди (91–98) ===
  { code: 91, category: 'craft', name: 'Освоить чужое ремесло на ходу', description: 'Быстрая человеческая адаптация к незнакомому орудию или задаче.', absurdity: 0.08, rarity: 0.24, risk: 0.08, disruption: 0.05, worldEffect: 'craft-boost', energyCost: 0.11, grainCost: 0, memeTag: 'гибкость', combinableTags: ['ремесло', 'адаптация'], cooldownTicks: 24, speciesReq: 'human' },
  { code: 92, category: 'social', name: 'Перестроить рабочий распорядок под нужду', description: 'Гибко перераспределить смены ради урожая или стройки.', absurdity: 0.06, rarity: 0.28, risk: 0.06, disruption: 0.08, worldEffect: 'work-help', energyCost: 0.09, grainCost: 0, memeTag: 'порядок', combinableTags: ['труд', 'сообщество'], cooldownTicks: 26, speciesReq: 'human', requiresPartner: true },
  { code: 93, category: 'leisure', name: 'Отдохнуть коротким сном и вернуться к делу', description: 'Восстановить силы передышкой без долгого ухода со службы.', absurdity: 0.1, rarity: 0.18, risk: 0.04, disruption: 0.04, worldEffect: 'rest-recover', energyCost: -0.14, grainCost: 0.2, memeTag: 'покой', combinableTags: ['отдых', 'труд'], cooldownTicks: 20, speciesReq: 'human' },
  { code: 94, category: 'initiatives', name: 'Позвать родню на подмогу', description: 'Расширить хозяйство руками близких ради новой семьи.', absurdity: 0.06, rarity: 0.34, risk: 0.06, disruption: 0.05, worldEffect: 'social-gather', energyCost: 0.1, grainCost: 0.6, memeTag: 'род', combinableTags: ['общение', 'инициатива'], cooldownTicks: 38, speciesReq: 'human', requiresPartner: true },
  { code: 95, category: 'craft', name: 'Провести быстрый торг на дороге', description: 'Выменять инструмент или хлеб прямо на ходу между поселениями.', absurdity: 0.14, rarity: 0.26, risk: 0.12, disruption: 0.1, worldEffect: 'work-help', energyCost: 0.08, grainCost: 0, memeTag: 'торг', combinableTags: ['дорога', 'общение'], cooldownTicks: 22, speciesReq: 'human', requiresPartner: true },
  { code: 96, category: 'social', name: 'Сложить артель на один сезон', description: 'Собрать временную бригаду без долгих родовых обязательств.', absurdity: 0.12, rarity: 0.32, risk: 0.1, disruption: 0.12, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0.3, memeTag: 'артель', combinableTags: ['ремесло', 'сообщество'], cooldownTicks: 34, speciesReq: 'human', requiresPartner: true },
  { code: 97, category: 'risk', name: 'Рвануть в обходной переход натощак', description: 'Пойти быстрым маршем, экономя зерно в ущерб силам.', absurdity: 0.2, rarity: 0.38, risk: 0.34, disruption: 0.16, worldEffect: 'risk-injury', energyCost: 0.18, grainCost: 0, memeTag: 'выносливость', combinableTags: ['риск', 'дорога'], cooldownTicks: 30, speciesReq: 'human' },
  { code: 98, category: 'memes', name: 'Пересказать опыт чужой земли', description: 'Смягчить недоверие к иному виду через личный пример.', absurdity: 0.12, rarity: 0.3, risk: 0.06, disruption: 0.08, worldEffect: 'rumor-spread', energyCost: 0.04, grainCost: 0, memeTag: 'обмен', combinableTags: ['мем', 'общение'], cooldownTicks: 24, speciesReq: 'human' },

  // === Биологические карточки: Орки (99–108) ===
  { code: 99, category: 'competition', name: 'Устроить схватку за место у котла', description: 'Физически проверить, кто первым возьмёт лучшую долю еды.', absurdity: 0.26, rarity: 0.24, risk: 0.48, disruption: 0.46, worldEffect: 'challenge-leader', energyCost: 0.12, grainCost: 0, memeTag: 'сила', combinableTags: ['соперничество', 'испытание'], cooldownTicks: 24, speciesReq: 'orc', requiresPartner: true },
  { code: 100, category: 'craft', name: 'Перенести двойную тяжесть без телеги', description: 'Орочья мускулатура позволяет тащить тяжёлый лес и камень вручную.', absurdity: 0.18, rarity: 0.28, risk: 0.16, disruption: 0.08, worldEffect: 'craft-boost', energyCost: 0.18, grainCost: 0.8, memeTag: 'сила', combinableTags: ['труд', 'ремесло'], cooldownTicks: 26, speciesReq: 'orc' },
  { code: 101, category: 'leisure', name: 'Съесть усиленный паёк после перехода', description: 'Быстрое восстановление выносливости за счёт повышенного расхода зерна.', absurdity: 0.14, rarity: 0.2, risk: 0.04, disruption: 0.06, worldEffect: 'rest-recover', energyCost: -0.22, grainCost: 1.8, memeTag: 'аппетит', combinableTags: ['пир', 'сила'], cooldownTicks: 20, speciesReq: 'orc' },
  { code: 102, category: 'competition', name: 'Бросить открытый вызов старшему', description: 'Заявить право вести отряд силой мышц и голоса.', absurdity: 0.24, rarity: 0.46, risk: 0.56, disruption: 0.58, worldEffect: 'challenge-leader', energyCost: 0.14, grainCost: 0, memeTag: 'вызов', combinableTags: ['бунт', 'испытание'], cooldownTicks: 38, speciesReq: 'orc', requiresPartner: true },
  { code: 103, category: 'social', name: 'Собрать временную дружину на набег', description: 'Объединить горячих бойцов под одним криком до первой добычи.', absurdity: 0.22, rarity: 0.42, risk: 0.44, disruption: 0.48, worldEffect: 'faction-organize', energyCost: 0.14, grainCost: 0.6, memeTag: 'поход', combinableTags: ['сообщество', 'сила'], cooldownTicks: 36, speciesReq: 'orc', requiresPartner: true },
  { code: 104, category: 'risk', name: 'Пробить дорогу напрямик через бурелом', description: 'Грубой силой расчистить завал, рискуя травмой.', absurdity: 0.3, rarity: 0.36, risk: 0.42, disruption: 0.26, worldEffect: 'road-obstacle', energyCost: 0.18, grainCost: 0.4, memeTag: 'прорыв', combinableTags: ['дорога', 'сила'], cooldownTicks: 30, speciesReq: 'orc' },
  { code: 105, category: 'absurd', name: 'Меряться ударом плечом о башню', description: 'Шумное состязание прочности плеч и терпения стражи.', absurdity: 0.78, rarity: 0.44, risk: 0.36, disruption: 0.42, worldEffect: 'absurd-stunt', energyCost: 0.14, grainCost: 0.3, memeTag: 'балаган', combinableTags: ['испытание', 'шум'], cooldownTicks: 28, speciesReq: 'orc' },
  { code: 106, category: 'craft', name: 'Разом вбить колья частокола', description: 'Рывковая коллективная работа без тонкой разметки.', absurdity: 0.14, rarity: 0.3, risk: 0.16, disruption: 0.14, worldEffect: 'craft-boost', energyCost: 0.16, grainCost: 0.5, memeTag: 'рывок', combinableTags: ['труд', 'поход'], cooldownTicks: 28, speciesReq: 'orc' },
  { code: 107, category: 'sabotage', name: 'Перевернуть чужую повозку ради смеха', description: 'Грубая шалость, срывающая вывоз зерна.', absurdity: 0.68, rarity: 0.42, risk: 0.46, disruption: 0.52, worldEffect: 'cart-prank', energyCost: 0.14, grainCost: 0, memeTag: 'розыгрыш', combinableTags: ['сила', 'саботаж'], cooldownTicks: 32, speciesReq: 'orc', requiresCart: true },
  { code: 108, category: 'risk', name: 'Ускорить залп роста рода в сытый год', description: 'Высокая плодовитость в достатке резко усиливает будущий спрос на хлеб.', absurdity: 0.1, rarity: 0.48, risk: 0.22, disruption: 0.2, worldEffect: 'social-gather', energyCost: 0.12, grainCost: 2.0, memeTag: 'род', combinableTags: ['пир', 'род'], cooldownTicks: 48, speciesReq: 'orc', requiresPartner: true },

  // === Биологические карточки: Нежить (109–118) ===
  { code: 109, category: 'craft', name: 'Подлатать собственный корпус', description: 'Поддержание целостности тела деревом и камнем вместо еды.', absurdity: 0.12, rarity: 0.18, risk: 0.05, disruption: 0.02, worldEffect: 'rest-recover', energyCost: 0.04, grainCost: 0, memeTag: 'ремонт', combinableTags: ['долг', 'починка'], cooldownTicks: 22, speciesReq: 'undead', undeadAction: 'maintain' },
  { code: 110, category: 'initiatives', name: 'Восстановить павшего собрата из останков', description: 'Собрать ранее существовавшую нежить, сохранив её память (без новой популяции).', absurdity: 0.16, rarity: 0.52, risk: 0.12, disruption: 0.08, worldEffect: 'personal-project', energyCost: 0.1, grainCost: 0, memeTag: 'архив', combinableTags: ['ремонт', 'память'], cooldownTicks: 44, speciesReq: 'undead', undeadAction: 'restore' },
  { code: 111, category: 'initiatives', name: 'Обратить павшее живое тело', description: 'Длительный затратный обряд создания новой единицы нежити из подходящих останков.', absurdity: 0.24, rarity: 0.68, risk: 0.28, disruption: 0.34, worldEffect: 'faction-organize', energyCost: 0.16, grainCost: 0, memeTag: 'обращение', combinableTags: ['долг', 'риск'], cooldownTicks: 60, speciesReq: 'undead', undeadAction: 'convert' },
  { code: 112, category: 'craft', name: 'Нести ночную вахту без сна', description: 'Непрерывный труд и дозор в часы отдыха живых.', absurdity: 0.08, rarity: 0.22, risk: 0.04, disruption: 0.04, worldEffect: 'work-help', energyCost: 0.02, grainCost: 0, memeTag: 'вахта', combinableTags: ['долг', 'порядок'], cooldownTicks: 24, speciesReq: 'undead' },
  { code: 113, category: 'memes', name: 'Сверить личную память с реестром', description: 'Проверить сохранность воспоминаний, чтобы избежать тихого раскола смыслов.', absurdity: 0.22, rarity: 0.34, risk: 0.06, disruption: 0.08, worldEffect: 'meme-tradition', energyCost: 0.03, grainCost: 0, memeTag: 'архив', combinableTags: ['память', 'порядок'], cooldownTicks: 28, speciesReq: 'undead' },
  { code: 114, category: 'social', name: 'Безмолвная передача инструмента по цепи', description: 'Слаженный коллективный труд с минимальным трением.', absurdity: 0.1, rarity: 0.26, risk: 0.04, disruption: 0.02, worldEffect: 'craft-boost', energyCost: 0.03, grainCost: 0, memeTag: 'цепь', combinableTags: ['труд', 'долг'], cooldownTicks: 26, speciesReq: 'undead', requiresPartner: true },
  { code: 115, category: 'leisure', name: 'Переждать бурю в неподвижности', description: 'Сберечь оболочку в суровую погоду без затрат продовольствия.', absurdity: 0.18, rarity: 0.2, risk: 0.04, disruption: 0.06, worldEffect: 'rest-recover', energyCost: 0, grainCost: 0, memeTag: 'покой', combinableTags: ['вахта', 'ремонт'], cooldownTicks: 22, speciesReq: 'undead' },
  { code: 116, category: 'absurd', name: 'Выровнять черепные узоры по линейке', description: 'Странная педантичность бессмертного, раздражающая живых соседей.', absurdity: 0.8, rarity: 0.44, risk: 0.08, disruption: 0.22, worldEffect: 'absurd-stunt', energyCost: 0.02, grainCost: 0, memeTag: 'педантизм', combinableTags: ['балаган', 'архив'], cooldownTicks: 30, speciesReq: 'undead' },
  { code: 117, category: 'competition', name: 'Тихое несогласие с приказом реестра', description: 'Нежить редко убивает своих, но способна спорить о смысле обязательства.', absurdity: 0.2, rarity: 0.42, risk: 0.18, disruption: 0.28, worldEffect: 'challenge-leader', energyCost: 0.04, grainCost: 0, memeTag: 'спор', combinableTags: ['архив', 'вызов'], cooldownTicks: 36, speciesReq: 'undead' },
  { code: 118, category: 'risk', name: 'Идти сквозь голодный пояс без пайка', description: 'Марш через пустоши без зерна за счёт постепенного износа корпуса.', absurdity: 0.14, rarity: 0.4, risk: 0.3, disruption: 0.12, worldEffect: 'work-help', energyCost: 0.02, grainCost: 0, memeTag: 'поход', combinableTags: ['вахта', 'дорога'], cooldownTicks: 34, speciesReq: 'undead', undeadAction: 'maintain' },

  // === Биологические карточки: Эльфы (119–128) ===
  { code: 119, category: 'craft', name: 'Долгая выверка инструмента на века', description: 'Медленная, но исключительно точная работа благодаря долгому опыту.', absurdity: 0.08, rarity: 0.32, risk: 0.04, disruption: 0.03, worldEffect: 'craft-boost', energyCost: 0.08, grainCost: 0.1, memeTag: 'мастерство', combinableTags: ['ремесло', 'цикл'], cooldownTicks: 32, speciesReq: 'elf' },
  { code: 120, category: 'memes', name: 'Передать память поколений юному', description: 'Сохранить опыт и навыки через живую беседу.', absurdity: 0.08, rarity: 0.28, risk: 0.02, disruption: 0.03, worldEffect: 'meme-tradition', energyCost: 0.05, grainCost: 0, memeTag: 'архив', combinableTags: ['школа', 'цикл'], cooldownTicks: 28, speciesReq: 'elf', requiresPartner: true },
  { code: 121, category: 'leisure', name: 'Экономный рацион и тихий сбор ягод', description: 'Низкий биологический расход пищи помогает пережить долгий неурожай.', absurdity: 0.1, rarity: 0.22, risk: 0.04, disruption: 0.02, worldEffect: 'rest-recover', energyCost: -0.1, grainCost: 0.1, memeTag: 'бережность', combinableTags: ['покой', 'цикл'], cooldownTicks: 24, speciesReq: 'elf' },
  { code: 122, category: 'risk', name: 'Лёгкий быстрый переход по кромке леса', description: 'Высокая подвижность без тяжёлого обоза.', absurdity: 0.1, rarity: 0.28, risk: 0.12, disruption: 0.04, worldEffect: 'work-help', energyCost: 0.07, grainCost: 0, memeTag: 'шаг', combinableTags: ['дорога', 'цикл'], cooldownTicks: 22, speciesReq: 'elf' },
  { code: 123, category: 'initiatives', name: 'Закладка многодесятилетнего проекта', description: 'Заложить фундамент с расчётом на долгий срок жизни общины.', absurdity: 0.12, rarity: 0.56, risk: 0.1, disruption: 0.08, worldEffect: 'personal-project', energyCost: 0.12, grainCost: 0.3, memeTag: 'цикл', combinableTags: ['инициатива', 'архив'], cooldownTicks: 48, speciesReq: 'elf' },
  { code: 124, category: 'social', name: 'Долгое совещание без спешки', description: 'Выслушать каждого ради устойчивого согласия — риск упустить момент.', absurdity: 0.22, rarity: 0.34, risk: 0.06, disruption: 0.14, worldEffect: 'social-gather', energyCost: 0.05, grainCost: 0.1, memeTag: 'совет', combinableTags: ['общение', 'архив'], cooldownTicks: 34, speciesReq: 'elf', requiresPartner: true },
  { code: 125, category: 'absurd', name: 'Затеять вековой спор о правильном слоге', description: 'Высокомерная мелочность, способная расколоть даже старый дом.', absurdity: 0.78, rarity: 0.46, risk: 0.14, disruption: 0.3, worldEffect: 'noise-disrupt', energyCost: 0.04, grainCost: 0, memeTag: 'снобизм', combinableTags: ['спор', 'архив'], cooldownTicks: 30, speciesReq: 'elf', requiresPartner: true },
  { code: 126, category: 'competition', name: 'Защитить старую традицию от новшества', description: 'Упорное сопротивление чужому обычаю ради чистоты корней.', absurdity: 0.18, rarity: 0.38, risk: 0.2, disruption: 0.26, worldEffect: 'challenge-leader', energyCost: 0.06, grainCost: 0, memeTag: 'традиция', combinableTags: ['архив', 'вызов'], cooldownTicks: 36, speciesReq: 'elf' },
  { code: 127, category: 'sabotage', name: 'Намеренно промолчать на важном докладе', description: 'Холодный отказ делиться знанием как рычаг влияния.', absurdity: 0.28, rarity: 0.42, risk: 0.22, disruption: 0.28, worldEffect: 'rumor-spread', energyCost: 0.03, grainCost: 0, memeTag: 'тайна', combinableTags: ['архив', 'саботаж'], cooldownTicks: 32, speciesReq: 'elf' },
  { code: 128, category: 'leisure', name: 'Петь долгую балладу у маяка', description: 'Укрепляет память узла, но отвлекает дозор.', absurdity: 0.26, rarity: 0.3, risk: 0.06, disruption: 0.14, worldEffect: 'meme-tradition', energyCost: 0.04, grainCost: 0, memeTag: 'песня', combinableTags: ['праздник', 'архив'], cooldownTicks: 26, speciesReq: 'elf' },

  // === Культурные карточки (ПЕРЕДАЮТСЯ ЛЮБОМУ ВИДУ! 129–160) ===
  // Человеческая культура (129–136)
  { code: 129, category: 'craft', name: 'Завести цеховой знак на работе', description: 'Метить изделия, чтобы поднять гордость и доверие к мастеру.', absurdity: 0.08, rarity: 0.28, risk: 0.04, disruption: 0.04, worldEffect: 'craft-boost', energyCost: 0.08, grainCost: 0, memeTag: 'цех', combinableTags: ['ремесло', 'порядок'], cooldownTicks: 28, cultureSource: 'human', transmissible: true },
  { code: 130, category: 'social', name: 'Прочитать дворовую хартию вслух', description: 'Напомнить всем об общих правах и обязанностях.', absurdity: 0.12, rarity: 0.32, risk: 0.08, disruption: 0.1, worldEffect: 'social-gather', energyCost: 0.05, grainCost: 0, memeTag: 'хартия', combinableTags: ['право', 'общение'], cooldownTicks: 30, cultureSource: 'human', transmissible: true },
  { code: 131, category: 'social', name: 'Открыть ярмарочный уголок', description: 'Запустить свободный обмен между соседями разных кровей.', absurdity: 0.1, rarity: 0.36, risk: 0.08, disruption: 0.12, worldEffect: 'social-gather', energyCost: 0.08, grainCost: 0.4, memeTag: 'ярмарка', combinableTags: ['торг', 'обмен'], cooldownTicks: 36, cultureSource: 'human', transmissible: true },
  { code: 132, category: 'craft', name: 'Вести книгу общинного амбара', description: 'Считать зерно и дрова для честной раздачи в голод.', absurdity: 0.1, rarity: 0.3, risk: 0.05, disruption: 0.04, worldEffect: 'work-help', energyCost: 0.06, grainCost: 0, memeTag: 'учёт', combinableTags: ['запас', 'порядок'], cooldownTicks: 28, cultureSource: 'human', transmissible: true },
  { code: 133, category: 'memes', name: 'Присвоить двору весёлый герб', description: 'Простой символ сплачивает даже пришлых жильцов.', absurdity: 0.3, rarity: 0.34, risk: 0.06, disruption: 0.08, worldEffect: 'meme-tradition', energyCost: 0.05, grainCost: 0, memeTag: 'герб', combinableTags: ['мем', 'сообщество'], cooldownTicks: 32, cultureSource: 'human', transmissible: true },
  { code: 134, category: 'social', name: 'Выбрать временного старосту', description: 'Передать голос собрания на один сезон без кровопролития.', absurdity: 0.1, rarity: 0.42, risk: 0.18, disruption: 0.16, worldEffect: 'faction-organize', energyCost: 0.08, grainCost: 0, memeTag: 'выбор', combinableTags: ['власть', 'право'], cooldownTicks: 40, cultureSource: 'human', transmissible: true, requiresPartner: true },
  { code: 135, category: 'leisure', name: 'Устроить праздник первого хлеба', description: 'Народное гулянье, которое охотно перенимают и иные виды.', absurdity: 0.2, rarity: 0.38, risk: 0.06, disruption: 0.16, worldEffect: 'social-gather', energyCost: 0.08, grainCost: 0.8, memeTag: 'праздник', combinableTags: ['общение', 'пир'], cooldownTicks: 38, cultureSource: 'human', transmissible: true },
  { code: 136, category: 'initiatives', name: 'Основать постоялый двор у дороги', description: 'Точка ночлега и слухов, ускоряющая культурный обмен.', absurdity: 0.12, rarity: 0.48, risk: 0.12, disruption: 0.1, worldEffect: 'personal-project', energyCost: 0.14, grainCost: 0.5, memeTag: 'приют', combinableTags: ['дорога', 'торг'], cooldownTicks: 46, cultureSource: 'human', transmissible: true },

  // Орочья культура (137–144)
  { code: 137, category: 'competition', name: 'Устроить состязание силы на площади', description: 'Культурная традиция открытой пробы сил — доступна любому виду.', absurdity: 0.28, rarity: 0.3, risk: 0.26, disruption: 0.28, worldEffect: 'social-gather', energyCost: 0.1, grainCost: 0, memeTag: 'испытание', combinableTags: ['сила', 'праздник'], cooldownTicks: 30, cultureSource: 'orc', transmissible: true, requiresPartner: true },
  { code: 138, category: 'social', name: 'Поднять временное знамя похода', description: 'Объединить добровольцев под одной целью до завершения дела.', absurdity: 0.16, rarity: 0.38, risk: 0.2, disruption: 0.22, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0.3, memeTag: 'знамя', combinableTags: ['поход', 'сообщество'], cooldownTicks: 36, cultureSource: 'orc', transmissible: true },
  { code: 139, category: 'leisure', name: 'Общий котёл после трудного дня', description: 'Сварить всё вместе и разделить на равные ложки у костра.', absurdity: 0.14, rarity: 0.28, risk: 0.06, disruption: 0.12, worldEffect: 'social-gather', energyCost: -0.08, grainCost: 1.0, memeTag: 'котёл', combinableTags: ['пир', 'взаимовыручка'], cooldownTicks: 30, cultureSource: 'orc', transmissible: true },
  { code: 140, category: 'competition', name: 'Сказание о громком подвиге', description: 'Поднять статус через громкий пересказ реального поступка.', absurdity: 0.34, rarity: 0.26, risk: 0.1, disruption: 0.18, worldEffect: 'rumor-spread', energyCost: 0.05, grainCost: 0, memeTag: 'слава', combinableTags: ['мем', 'испытание'], cooldownTicks: 24, cultureSource: 'orc', transmissible: true },
  { code: 141, category: 'social', name: 'Прямой разговор без обиняков', description: 'Разрешать ссоры сразу на площади, минуя тихие сплетни.', absurdity: 0.22, rarity: 0.28, risk: 0.22, disruption: 0.24, worldEffect: 'challenge-leader', energyCost: 0.06, grainCost: 0, memeTag: 'прямота', combinableTags: ['спор', 'вызов'], cooldownTicks: 26, cultureSource: 'orc', transmissible: true, requiresPartner: true },
  { code: 142, category: 'craft', name: 'Ритм барабана для общей работы', description: 'Громкий такт ускоряет коллективную стройку.', absurdity: 0.3, rarity: 0.32, risk: 0.08, disruption: 0.24, worldEffect: 'craft-boost', energyCost: 0.08, grainCost: 0, memeTag: 'ритм', combinableTags: ['труд', 'шум'], cooldownTicks: 28, cultureSource: 'orc', transmissible: true },
  { code: 143, category: 'memes', name: 'Боевая метка из золы и глины', description: 'Заимствуемый знак единства перед трудным переходом.', absurdity: 0.36, rarity: 0.3, risk: 0.06, disruption: 0.12, worldEffect: 'meme-tradition', energyCost: 0.04, grainCost: 0, memeTag: 'метка', combinableTags: ['мем', 'поход'], cooldownTicks: 26, cultureSource: 'orc', transmissible: true },
  { code: 144, category: 'initiatives', name: 'Учредить круг сильнейших советников', description: 'Давать право слова тем, кто доказал дело руками.', absurdity: 0.18, rarity: 0.46, risk: 0.2, disruption: 0.22, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0.2, memeTag: 'круг', combinableTags: ['совет', 'испытание'], cooldownTicks: 42, cultureSource: 'orc', transmissible: true },

  // Культура нежити (145–152)
  { code: 145, category: 'craft', name: 'Опись каждой мелочи в кладовой', description: 'Холодная скрупулёзность учёта — легко перенимается живыми.', absurdity: 0.14, rarity: 0.28, risk: 0.04, disruption: 0.06, worldEffect: 'craft-boost', energyCost: 0.07, grainCost: 0, memeTag: 'реестр', combinableTags: ['учёт', 'архив'], cooldownTicks: 28, cultureSource: 'undead', transmissible: true },
  { code: 146, category: 'social', name: 'Перекличка обязательств на рассвете', description: 'Подтверждение обещаний снижает уклонение и шум.', absurdity: 0.12, rarity: 0.32, risk: 0.06, disruption: 0.08, worldEffect: 'work-help', energyCost: 0.05, grainCost: 0, memeTag: 'долг', combinableTags: ['порядок', 'вахта'], cooldownTicks: 30, cultureSource: 'undead', transmissible: true },
  { code: 147, category: 'memes', name: 'Обычай бессрочного договора', description: 'Условие, которое община стремится хранить даже после смены лидера.', absurdity: 0.18, rarity: 0.42, risk: 0.08, disruption: 0.1, worldEffect: 'meme-tradition', energyCost: 0.05, grainCost: 0, memeTag: 'договор', combinableTags: ['право', 'архив'], cooldownTicks: 38, cultureSource: 'undead', transmissible: true },
  { code: 148, category: 'leisure', name: 'Час полного молчания на площади', description: 'Тишина успокаивает панику и снижает мелкие склоки.', absurdity: 0.38, rarity: 0.34, risk: 0.04, disruption: 0.14, worldEffect: 'rest-recover', energyCost: 0.02, grainCost: 0, memeTag: 'тишина', combinableTags: ['покой', 'вахта'], cooldownTicks: 28, cultureSource: 'undead', transmissible: true },
  { code: 149, category: 'initiatives', name: 'Сквозной архив имён и заслуг', description: 'Сохраняет память о прошлых жителях и делах для следующих смен.', absurdity: 0.16, rarity: 0.46, risk: 0.05, disruption: 0.06, worldEffect: 'personal-project', energyCost: 0.08, grainCost: 0, memeTag: 'летопись', combinableTags: ['архив', 'школа'], cooldownTicks: 44, cultureSource: 'undead', transmissible: true },
  { code: 150, category: 'craft', name: 'Смена дежурств без простоев', description: 'Передача инструмента из рук в руки прямо на месте работы.', absurdity: 0.1, rarity: 0.34, risk: 0.08, disruption: 0.05, worldEffect: 'work-help', energyCost: 0.08, grainCost: 0, memeTag: 'эстафета', combinableTags: ['цепь', 'труд'], cooldownTicks: 30, cultureSource: 'undead', transmissible: true },
  { code: 151, category: 'memes', name: 'Почтительное хранение старых вещей', description: 'Культурная привычка не выбрасывать сломанный инвентарь, а чинить.', absurdity: 0.24, rarity: 0.28, risk: 0.04, disruption: 0.06, worldEffect: 'craft-boost', energyCost: 0.06, grainCost: 0, memeTag: 'бережность', combinableTags: ['ремонт', 'починка'], cooldownTicks: 26, cultureSource: 'undead', transmissible: true },
  { code: 152, category: 'social', name: 'Обет не бить соседа внутри стен', description: 'Снижает внутреннее насилие в общине любого вида.', absurdity: 0.12, rarity: 0.44, risk: 0.1, disruption: 0.08, worldEffect: 'social-gather', energyCost: 0.06, grainCost: 0, memeTag: 'обет', combinableTags: ['перемирие', 'долг'], cooldownTicks: 40, cultureSource: 'undead', transmissible: true },

  // Эльфийская культура (153–160)
  { code: 153, category: 'memes', name: 'Вечерняя летопись у очага', description: 'Устная передача долгих наблюдений и уроков прошлого.', absurdity: 0.1, rarity: 0.3, risk: 0.02, disruption: 0.04, worldEffect: 'meme-tradition', energyCost: 0.04, grainCost: 0, memeTag: 'память', combinableTags: ['архив', 'школа'], cooldownTicks: 30, cultureSource: 'elf', transmissible: true },
  { code: 154, category: 'social', name: 'Круг долгих речей без перебивания', description: 'Каждый говорит до конца — укрепляет доверие, но замедляет споры.', absurdity: 0.18, rarity: 0.34, risk: 0.04, disruption: 0.12, worldEffect: 'social-gather', energyCost: 0.05, grainCost: 0, memeTag: 'совет', combinableTags: ['общение', 'порядок'], cooldownTicks: 34, cultureSource: 'elf', transmissible: true, requiresPartner: true },
  { code: 155, category: 'craft', name: 'Бережный уход за садом и рощей', description: 'Уважение к долгому циклу природы перенимают и иные поселения.', absurdity: 0.08, rarity: 0.28, risk: 0.03, disruption: 0.03, worldEffect: 'craft-boost', energyCost: 0.08, grainCost: 0, memeTag: 'роща', combinableTags: ['цикл', 'запас'], cooldownTicks: 30, cultureSource: 'elf', transmissible: true },
  { code: 156, category: 'craft', name: 'Скрупулёзная отделка утвари', description: 'Качество выше спешки — формирует ремесленную репутацию.', absurdity: 0.14, rarity: 0.36, risk: 0.04, disruption: 0.05, worldEffect: 'craft-boost', energyCost: 0.1, grainCost: 0, memeTag: 'изящество', combinableTags: ['мастерство', 'ремесло'], cooldownTicks: 32, cultureSource: 'elf', transmissible: true },
  { code: 157, category: 'leisure', name: 'Созерцание тумана и воды', description: 'Спокойная практика, снижающая тревогу и агрессию.', absurdity: 0.26, rarity: 0.24, risk: 0.02, disruption: 0.04, worldEffect: 'rest-recover', energyCost: -0.06, grainCost: 0, memeTag: 'тишина', combinableTags: ['покой', 'цикл'], cooldownTicks: 24, cultureSource: 'elf', transmissible: true },
  { code: 158, category: 'memes', name: 'Древесный календарь сезонов', description: 'Засечки на стволе помогают планировать посев и запасы.', absurdity: 0.16, rarity: 0.38, risk: 0.03, disruption: 0.05, worldEffect: 'meme-tradition', energyCost: 0.05, grainCost: 0, memeTag: 'календарь', combinableTags: ['цикл', 'учёт'], cooldownTicks: 34, cultureSource: 'elf', transmissible: true },
  { code: 159, category: 'initiatives', name: 'Обучение ученика на несколько сезонов', description: 'Длинная связка наставник–ученик, сохраняющая ремесло.', absurdity: 0.1, rarity: 0.44, risk: 0.06, disruption: 0.05, worldEffect: 'personal-project', energyCost: 0.09, grainCost: 0.2, memeTag: 'школа', combinableTags: ['мастерство', 'архив'], cooldownTicks: 44, cultureSource: 'elf', transmissible: true, requiresPartner: true },
  { code: 160, category: 'social', name: 'Элегантный отказ от грубого приказа', description: 'Вежливая затяжка исполнения вместо открытого бунта.', absurdity: 0.32, rarity: 0.4, risk: 0.18, disruption: 0.24, worldEffect: 'challenge-leader', energyCost: 0.04, grainCost: 0, memeTag: 'уклон', combinableTags: ['совет', 'вызов'], cooldownTicks: 34, cultureSource: 'elf', transmissible: true },

  // === Экология фракций: Люди (161–172) ===
  { code: 161, category: 'initiatives', name: 'Основать новое поселение людей', description: 'Снарядить колонистов на устойчивый участок земли.', absurdity: 0.04, rarity: 0.42, risk: 0.22, disruption: 0.12, worldEffect: 'expedition-mission', energyCost: 0.14, grainCost: 1.5, memeTag: 'колония', combinableTags: ['дорога', 'община'], cooldownTicks: 55, factionProfile: 'human', missionType: 'colonization' },
  { code: 162, category: 'social', name: 'Провести торговый караван', description: 'Доставить зерно и ремесленный товар в соседний пункт.', absurdity: 0.06, rarity: 0.28, risk: 0.14, disruption: 0.06, worldEffect: 'expedition-mission', energyCost: 0.1, grainCost: 0.6, memeTag: 'караван', combinableTags: ['торг', 'дорога'], cooldownTicks: 34, factionProfile: 'human', missionType: 'supply' },
  { code: 163, category: 'social', name: 'Мобилизовать ополчение стен', description: 'Созвать жителей на оборону или осаду.', absurdity: 0.08, rarity: 0.4, risk: 0.32, disruption: 0.24, worldEffect: 'war-operation', energyCost: 0.12, grainCost: 0.8, memeTag: 'ополчение', combinableTags: ['война', 'долг'], cooldownTicks: 42, factionProfile: 'human', warAction: 'mobilize' },
  { code: 164, category: 'risk', name: 'Интегрировать захваченный пункт', description: 'Назначить старост и ввести общинный учёт на новой земле.', absurdity: 0.08, rarity: 0.48, risk: 0.24, disruption: 0.22, worldEffect: 'territorial-action', energyCost: 0.12, grainCost: 1.0, memeTag: 'интеграция', combinableTags: ['право', 'власть'], cooldownTicks: 48, factionProfile: 'human', requiresHostileHub: true },
  { code: 165, category: 'risk', name: 'Каннибализм от крайнего голода', description: 'Крайнее решение при затяжном голоде и угрозе гибели; вызывает раскол и сопротивление.', absurdity: 0.14, rarity: 0.82, risk: 0.72, disruption: 0.86, worldEffect: 'cannibalism-action', energyCost: -0.25, grainCost: 0, memeTag: 'табу', combinableTags: ['голод', 'раскол'], cooldownTicks: 80, factionProfile: 'human', requiresCorpse: true, corpseAction: 'eat' },
  { code: 166, category: 'social', name: 'Отказ от каннибализма и защита павших', description: 'Публично осудить нарушение табу ради сохранения норм общины.', absurdity: 0.08, rarity: 0.45, risk: 0.28, disruption: 0.32, worldEffect: 'meme-tradition', energyCost: 0.06, grainCost: 0, memeTag: 'обет', combinableTags: ['право', 'память'], cooldownTicks: 42, factionProfile: 'human', requiresCorpse: true, corpseAction: 'guard' },
  { code: 167, category: 'craft', name: 'Восстановить разорённую деревню', description: 'Начать расчистку руин и постройку первых навесов.', absurdity: 0.06, rarity: 0.46, risk: 0.16, disruption: 0.1, worldEffect: 'territorial-action', energyCost: 0.16, grainCost: 1.2, memeTag: 'возрождение', combinableTags: ['ремонт', 'община'], cooldownTicks: 50, factionProfile: 'human' },
  { code: 168, category: 'social', name: 'Охрана местного кладбища', description: 'Выставить дозор против эксгумации и некромантов.', absurdity: 0.08, rarity: 0.34, risk: 0.24, disruption: 0.1, worldEffect: 'corpse-action', energyCost: 0.09, grainCost: 0.2, memeTag: 'стража', combinableTags: ['долг', 'память'], cooldownTicks: 32, factionProfile: 'human', requiresCemetery: true, corpseAction: 'guard' },
  { code: 169, category: 'social', name: 'Дипломатическая миссия перемирия', description: 'Направить переговорщика к враждебному двору.', absurdity: 0.08, rarity: 0.44, risk: 0.18, disruption: 0.14, worldEffect: 'expedition-mission', energyCost: 0.08, grainCost: 0.4, memeTag: 'перемирие', combinableTags: ['договор', 'дорога'], cooldownTicks: 46, factionProfile: 'human', missionType: 'diplomacy' },
  { code: 170, category: 'risk', name: 'Осадный манёвр и блокада обоза', description: 'Перекрыть снабжение вражеского замка.', absurdity: 0.12, rarity: 0.46, risk: 0.38, disruption: 0.34, worldEffect: 'war-operation', energyCost: 0.14, grainCost: 0.5, memeTag: 'осада', combinableTags: ['война', 'дорога'], cooldownTicks: 44, factionProfile: 'human', warAction: 'siege' },
  { code: 171, category: 'social', name: 'Кремация павших после боя', description: 'Сжечь тела на поле сражения, чтобы не допустить некромантию.', absurdity: 0.1, rarity: 0.36, risk: 0.18, disruption: 0.14, worldEffect: 'corpse-action', energyCost: 0.12, grainCost: 0, memeTag: 'пепел', combinableTags: ['огонь', 'память'], cooldownTicks: 30, factionProfile: 'human', requiresCorpse: true, corpseAction: 'burn_battlefield' },
  { code: 172, category: 'social', name: 'Захоронение на общинном кладбище', description: 'Погребсти тело по обычаю с записью имени.', absurdity: 0.06, rarity: 0.26, risk: 0.08, disruption: 0.05, worldEffect: 'corpse-action', energyCost: 0.1, grainCost: 0, memeTag: 'могила', combinableTags: ['память', 'долг'], cooldownTicks: 26, factionProfile: 'human', requiresCorpse: true, corpseAction: 'bury' },

  // === Экология фракций: Нежить (173–186) ===
  { code: 173, category: 'initiatives', name: 'Дальний поиск скопления трупов', description: 'Выслать группу на дальнюю дистанцию по известным слухам о павших.', absurdity: 0.08, rarity: 0.24, risk: 0.22, disruption: 0.18, worldEffect: 'expedition-mission', energyCost: 0.06, grainCost: 0, memeTag: 'останки', combinableTags: ['поход', 'архив'], cooldownTicks: 36, factionProfile: 'undead', speciesReq: 'undead', missionType: 'corpse_recovery' },
  { code: 174, category: 'risk', name: 'Разведка поля сражения', description: 'Оценить численность и сохранность тел на известном поле боя.', absurdity: 0.08, rarity: 0.28, risk: 0.26, disruption: 0.16, worldEffect: 'expedition-mission', energyCost: 0.05, grainCost: 0, memeTag: 'разведка', combinableTags: ['поход', 'вахта'], cooldownTicks: 32, factionProfile: 'undead', speciesReq: 'undead', missionType: 'recon', requiresBattlefield: true },
  { code: 175, category: 'initiatives', name: 'Поиск старого кладбища', description: 'Отыскать забытые захоронения по обрывкам реестров.', absurdity: 0.12, rarity: 0.34, risk: 0.24, disruption: 0.22, worldEffect: 'expedition-mission', energyCost: 0.06, grainCost: 0, memeTag: 'кладбище', combinableTags: ['архив', 'поход'], cooldownTicks: 40, factionProfile: 'undead', speciesReq: 'undead', missionType: 'corpse_recovery' },
  { code: 176, category: 'craft', name: 'Возвести новый курган', description: 'Насыпать курган как центр концентрации нежити и останков.', absurdity: 0.1, rarity: 0.42, risk: 0.18, disruption: 0.26, worldEffect: 'expedition-mission', energyCost: 0.14, grainCost: 0, memeTag: 'курган', combinableTags: ['архив', 'долг'], cooldownTicks: 58, factionProfile: 'undead', speciesReq: 'undead', missionType: 'colonization' },
  { code: 177, category: 'craft', name: 'Укрепить и расширить курган', description: 'Подлатать костяные своды и хранилища останков.', absurdity: 0.08, rarity: 0.3, risk: 0.08, disruption: 0.12, worldEffect: 'territorial-action', energyCost: 0.08, grainCost: 0, memeTag: 'курган', combinableTags: ['ремонт', 'вахта'], cooldownTicks: 32, factionProfile: 'undead', speciesReq: 'undead' },
  { code: 178, category: 'risk', name: 'Эксгумация захоронения', description: 'Извлечь кости и останки из могилы для дальнейших обрядов.', absurdity: 0.14, rarity: 0.34, risk: 0.32, disruption: 0.44, worldEffect: 'corpse-action', energyCost: 0.08, grainCost: 0, memeTag: 'останки', combinableTags: ['архив', 'риск'], cooldownTicks: 34, factionProfile: 'undead', speciesReq: 'undead', requiresCorpse: true, corpseAction: 'exhume' },
  { code: 179, category: 'initiatives', name: 'Поднять скелета из костей', description: 'Затратный обряд формирования костяной боевой единицы (с шансом неудачи).', absurdity: 0.12, rarity: 0.32, risk: 0.24, disruption: 0.36, worldEffect: 'necromancy-ritual', energyCost: 0.14, grainCost: 0, memeTag: 'скелет', combinableTags: ['останки', 'архив'], cooldownTicks: 42, factionProfile: 'undead', speciesReq: 'undead', requiresCorpse: true, undeadFormTarget: 'skeleton', undeadAction: 'convert' },
  { code: 180, category: 'initiatives', name: 'Поднять зомби из свежего тела', description: 'Сохраняет часть плоти и прочности исходного тела.', absurdity: 0.16, rarity: 0.36, risk: 0.28, disruption: 0.42, worldEffect: 'necromancy-ritual', energyCost: 0.16, grainCost: 0, memeTag: 'зомби', combinableTags: ['останки', 'риск'], cooldownTicks: 46, factionProfile: 'undead', speciesReq: 'undead', requiresCorpse: true, undeadFormTarget: 'zombie', undeadAction: 'convert' },
  { code: 181, category: 'initiatives', name: 'Призвать призрачную форму', description: 'Связать дух с пеплом или повреждёнными останками.', absurdity: 0.22, rarity: 0.52, risk: 0.34, disruption: 0.48, worldEffect: 'necromancy-ritual', energyCost: 0.18, grainCost: 0, memeTag: 'призрак', combinableTags: ['архив', 'риск'], cooldownTicks: 54, factionProfile: 'undead', speciesReq: 'undead', requiresCorpse: true, undeadFormTarget: 'wraith', undeadAction: 'convert' },
  { code: 182, category: 'social', name: 'Собрать и перевезти останки в курган', description: 'Физически транспортировать найденные тела к некромантическому центру.', absurdity: 0.08, rarity: 0.28, risk: 0.18, disruption: 0.2, worldEffect: 'corpse-action', energyCost: 0.09, grainCost: 0, memeTag: 'сбор', combinableTags: ['дорога', 'останки'], cooldownTicks: 30, factionProfile: 'undead', speciesReq: 'undead', requiresCorpse: true, corpseAction: 'transport' },
  { code: 183, category: 'risk', name: 'Захватить живое поселение', description: 'Занять селение; живая инфраструктура начнёт постепенно деградировать.', absurdity: 0.1, rarity: 0.46, risk: 0.44, disruption: 0.56, worldEffect: 'war-operation', energyCost: 0.12, grainCost: 0, memeTag: 'захват', combinableTags: ['война', 'долг'], cooldownTicks: 50, factionProfile: 'undead', speciesReq: 'undead', requiresHostileHub: true, warAction: 'capture_living' },
  { code: 184, category: 'social', name: 'Удерживать заброшенный пункт', description: 'Патрулировать увядающее поселение и собирать остатки.', absurdity: 0.08, rarity: 0.32, risk: 0.16, disruption: 0.18, worldEffect: 'territorial-action', energyCost: 0.04, grainCost: 0, memeTag: 'вахта', combinableTags: ['долг', 'покой'], cooldownTicks: 30, factionProfile: 'undead', speciesReq: 'undead' },
  { code: 185, category: 'social', name: 'Оборона кургана', description: 'Защитить хранилище останков от разграбления и огня.', absurdity: 0.06, rarity: 0.3, risk: 0.28, disruption: 0.2, worldEffect: 'war-operation', energyCost: 0.06, grainCost: 0, memeTag: 'курган', combinableTags: ['вахта', 'война'], cooldownTicks: 32, factionProfile: 'undead', speciesReq: 'undead', warAction: 'defend_barrow' },
  { code: 186, category: 'risk', name: 'Подавить сопротивление выживших', description: 'Зачистить очаг обороны внутри оккупированного поселения.', absurdity: 0.1, rarity: 0.38, risk: 0.4, disruption: 0.46, worldEffect: 'war-operation', energyCost: 0.09, grainCost: 0, memeTag: 'зачистка', combinableTags: ['война', 'риск'], cooldownTicks: 36, factionProfile: 'undead', speciesReq: 'undead', warAction: 'suppress' },

  // === Экология фракций: Орки (187–200) ===
  { code: 187, category: 'risk', name: 'Дальняя охота за добычей', description: 'Уйти далеко за зверем или живой добычей ради питания лагеря.', absurdity: 0.08, rarity: 0.22, risk: 0.28, disruption: 0.2, worldEffect: 'hunting-prey', energyCost: 0.12, grainCost: 0, memeTag: 'охота', combinableTags: ['поход', 'сила'], cooldownTicks: 28, factionProfile: 'orc', speciesReq: 'orc', missionType: 'hunting' },
  { code: 188, category: 'risk', name: 'Налёт на чужой обоз и поселение', description: 'Быстрый набег ради мяса, пленных и трофеев.', absurdity: 0.12, rarity: 0.26, risk: 0.46, disruption: 0.56, worldEffect: 'war-operation', energyCost: 0.14, grainCost: 0, memeTag: 'набег', combinableTags: ['война', 'сила'], cooldownTicks: 32, factionProfile: 'orc', speciesReq: 'orc', missionType: 'military', warAction: 'raid' },
  { code: 189, category: 'risk', name: 'Разорить обычное поселение', description: 'Уничтожить мирное селение до руин вместо интеграции.', absurdity: 0.14, rarity: 0.42, risk: 0.5, disruption: 0.72, worldEffect: 'territorial-action', energyCost: 0.16, grainCost: 0, memeTag: 'разорение', combinableTags: ['война', 'огонь'], cooldownTicks: 46, factionProfile: 'orc', speciesReq: 'orc', requiresHostileHub: true },
  { code: 190, category: 'risk', name: 'Захватить вражеский замок или форт', description: 'Занять укрепление как временную базу (без полноценного ремонта).', absurdity: 0.12, rarity: 0.44, risk: 0.56, disruption: 0.6, worldEffect: 'war-operation', energyCost: 0.16, grainCost: 0, memeTag: 'крепость', combinableTags: ['война', 'сила'], cooldownTicks: 50, factionProfile: 'orc', speciesReq: 'orc', requiresFort: true, warAction: 'capture_fort' },
  { code: 191, category: 'risk', name: 'Захват сторожевой башни', description: 'Занять башню на перекрёстке для контроля набегов.', absurdity: 0.12, rarity: 0.38, risk: 0.42, disruption: 0.44, worldEffect: 'war-operation', energyCost: 0.12, grainCost: 0, memeTag: 'башня', combinableTags: ['война', 'дорога'], cooldownTicks: 40, factionProfile: 'orc', speciesReq: 'orc', requiresFort: true, warAction: 'capture_tower' },
  { code: 192, category: 'craft', name: 'Разбить временный орочий лагерь', description: 'Сложить укрытия из шкур, костей, камней и кострищ.', absurdity: 0.1, rarity: 0.34, risk: 0.14, disruption: 0.18, worldEffect: 'camp-lifecycle', energyCost: 0.14, grainCost: 0, memeTag: 'лагерь', combinableTags: ['поход', 'костёр'], cooldownTicks: 48, factionProfile: 'orc', speciesReq: 'orc', missionType: 'colonization' },
  { code: 193, category: 'initiatives', name: 'Перенести лагерь на новые угодья', description: 'Свернуть стоянку и уйти туда, где есть добыча.', absurdity: 0.12, rarity: 0.38, risk: 0.22, disruption: 0.28, worldEffect: 'camp-lifecycle', energyCost: 0.14, grainCost: 0, memeTag: 'кочевье', combinableTags: ['дорога', 'лагерь'], cooldownTicks: 44, factionProfile: 'orc', speciesReq: 'orc' },
  { code: 194, category: 'craft', name: 'Разделка добычи у кострища', description: 'Заготовить мясо из павшей или пойманной добычи.', absurdity: 0.1, rarity: 0.24, risk: 0.1, disruption: 0.14, worldEffect: 'corpse-action', energyCost: 0.1, grainCost: 0, memeTag: 'добыча', combinableTags: ['костёр', 'пир'], cooldownTicks: 24, factionProfile: 'orc', speciesReq: 'orc', requiresCorpse: true, corpseAction: 'butcher' },
  { code: 195, category: 'risk', name: 'Поедание павших после боя', description: 'Употребить павших в пищу при нехватке мяса.', absurdity: 0.16, rarity: 0.32, risk: 0.26, disruption: 0.42, worldEffect: 'cannibalism-action', energyCost: -0.26, grainCost: 0, memeTag: 'голод', combinableTags: ['пир', 'война'], cooldownTicks: 28, factionProfile: 'orc', speciesReq: 'orc', requiresCorpse: true, corpseAction: 'eat' },
  { code: 196, category: 'competition', name: 'Драка за кусок добычи', description: 'Внутреннее столкновение за право есть первым.', absurdity: 0.2, rarity: 0.26, risk: 0.48, disruption: 0.52, worldEffect: 'challenge-leader', energyCost: 0.1, grainCost: 0, memeTag: 'сила', combinableTags: ['спор', 'голод'], cooldownTicks: 24, factionProfile: 'orc', speciesReq: 'orc', requiresPartner: true },
  { code: 197, category: 'competition', name: 'Изгнать слабого вождя', description: 'Потребовать смены лидера, если лагерь голодает или проигрывает.', absurdity: 0.18, rarity: 0.48, risk: 0.58, disruption: 0.68, worldEffect: 'challenge-leader', energyCost: 0.14, grainCost: 0, memeTag: 'раскол', combinableTags: ['вызов', 'сила'], cooldownTicks: 46, factionProfile: 'orc', speciesReq: 'orc', requiresPartner: true },
  { code: 198, category: 'social', name: 'Объединить кланы перед большой охотой', description: 'Временное перемирие ради крупного набега.', absurdity: 0.12, rarity: 0.38, risk: 0.22, disruption: 0.24, worldEffect: 'faction-organize', energyCost: 0.1, grainCost: 0, memeTag: 'знамя', combinableTags: ['поход', 'охота'], cooldownTicks: 42, factionProfile: 'orc', speciesReq: 'orc', requiresPartner: true },
  { code: 199, category: 'risk', name: 'Преследование бегущего врага', description: 'Гнаться за отступающим отрядом до полного разгрома.', absurdity: 0.14, rarity: 0.32, risk: 0.38, disruption: 0.32, worldEffect: 'war-operation', energyCost: 0.14, grainCost: 0, memeTag: 'погоня', combinableTags: ['война', 'поход'], cooldownTicks: 30, factionProfile: 'orc', speciesReq: 'orc', warAction: 'pursue' },
  { code: 200, category: 'risk', name: 'Разрушить повреждённое укрепление', description: 'Обрушить стены захваченной крепости перед уходом.', absurdity: 0.16, rarity: 0.4, risk: 0.32, disruption: 0.58, worldEffect: 'territorial-action', energyCost: 0.16, grainCost: 0, memeTag: 'обрушение', combinableTags: ['сила', 'разорение'], cooldownTicks: 44, factionProfile: 'orc', speciesReq: 'orc', requiresFort: true },

  // === Экология фракций: Эльфы (201–214) ===
  { code: 201, category: 'craft', name: 'Возвести эльфийский шпиль', description: 'Дорогое и крайне прочное локальное укрепление, слитое с лесом.', absurdity: 0.06, rarity: 0.5, risk: 0.08, disruption: 0.06, worldEffect: 'territorial-action', energyCost: 0.16, grainCost: 0.8, memeTag: 'шпиль', combinableTags: ['цикл', 'защита'], cooldownTicks: 60, factionProfile: 'elf', speciesReq: 'elf' },
  { code: 202, category: 'social', name: 'Укрепить лесные границы', description: 'Усилить ближайший пояс дозора и кристальных меток.', absurdity: 0.06, rarity: 0.28, risk: 0.1, disruption: 0.06, worldEffect: 'war-operation', energyCost: 0.09, grainCost: 0.1, memeTag: 'рубеж', combinableTags: ['защита', 'вахта'], cooldownTicks: 30, factionProfile: 'elf', speciesReq: 'elf', warAction: 'fortify_border' },
  { code: 203, category: 'social', name: 'Локальная разведка окрестностей', description: 'Короткий и точный обход ближайших дорог и рощ.', absurdity: 0.06, rarity: 0.22, risk: 0.12, disruption: 0.04, worldEffect: 'expedition-mission', energyCost: 0.06, grainCost: 0, memeTag: 'наблюдение', combinableTags: ['шаг', 'вахта'], cooldownTicks: 26, factionProfile: 'elf', speciesReq: 'elf', missionType: 'recon' },
  { code: 204, category: 'initiatives', name: 'Установить эльфийское кураторство', description: 'Сохранить местных жителей и культуру под дистанционным контролем.', absurdity: 0.08, rarity: 0.44, risk: 0.2, disruption: 0.18, worldEffect: 'custodial-action', energyCost: 0.1, grainCost: 0.2, memeTag: 'кураторство', combinableTags: ['совет', 'власть'], cooldownTicks: 46, factionProfile: 'elf', speciesReq: 'elf', custodialAction: 'establish_custody' },
  { code: 205, category: 'social', name: 'Назначить наблюдателя в поселение', description: 'Оставить доверенного представителя для связи без ассимиляции.', absurdity: 0.08, rarity: 0.34, risk: 0.12, disruption: 0.1, worldEffect: 'custodial-action', energyCost: 0.06, grainCost: 0, memeTag: 'куратор', combinableTags: ['наблюдение', 'совет'], cooldownTicks: 34, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'appoint_curator' },
  { code: 206, category: 'social', name: 'Переговоры с местным лидером', description: 'Уточнить условия повиновения и сохранить мир.', absurdity: 0.08, rarity: 0.28, risk: 0.1, disruption: 0.08, worldEffect: 'custodial-action', energyCost: 0.05, grainCost: 0, memeTag: 'совет', combinableTags: ['договор', 'архив'], cooldownTicks: 30, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'negotiation' },
  { code: 207, category: 'social', name: 'Отправить предупреждение поселению', description: 'Напомнить о последствиях нарушения договорённостей.', absurdity: 0.1, rarity: 0.32, risk: 0.16, disruption: 0.16, worldEffect: 'custodial-action', energyCost: 0.05, grainCost: 0, memeTag: 'предупреждение', combinableTags: ['право', 'кураторство'], cooldownTicks: 32, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'warning' },
  { code: 208, category: 'risk', name: 'Усилить скрытое наблюдение', description: 'Проверить подозрительные сходы и каналы связи.', absurdity: 0.12, rarity: 0.34, risk: 0.18, disruption: 0.14, worldEffect: 'custodial-action', energyCost: 0.07, grainCost: 0, memeTag: 'тайна', combinableTags: ['наблюдение', 'вахта'], cooldownTicks: 32, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'surveillance' },
  { code: 209, category: 'risk', name: 'Ограниченная интервенция', description: 'Точечный ввод отряда для восстановления внешнего контроля.', absurdity: 0.12, rarity: 0.44, risk: 0.36, disruption: 0.34, worldEffect: 'custodial-action', energyCost: 0.12, grainCost: 0.3, memeTag: 'вмешательство', combinableTags: ['война', 'кураторство'], cooldownTicks: 44, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'intervention' },
  { code: 210, category: 'risk', name: 'Блокада непокорного пункта', description: 'Перекрыть дороги к мятежному подконтрольному поселению.', absurdity: 0.1, rarity: 0.42, risk: 0.28, disruption: 0.38, worldEffect: 'custodial-action', energyCost: 0.1, grainCost: 0.2, memeTag: 'блокада', combinableTags: ['дорога', 'кураторство'], cooldownTicks: 42, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'blockade' },
  { code: 211, category: 'risk', name: 'Повторный захват мятежного узла', description: 'Вернуть власть после провала переговоров.', absurdity: 0.12, rarity: 0.5, risk: 0.46, disruption: 0.48, worldEffect: 'custodial-action', energyCost: 0.14, grainCost: 0.4, memeTag: 'возврат', combinableTags: ['война', 'власть'], cooldownTicks: 50, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'recapture' },
  { code: 212, category: 'risk', name: 'Карательное разрушение поселения', description: 'Уничтожить вышедшее из-под контроля поселение с высокой ценой для репутации.', absurdity: 0.14, rarity: 0.68, risk: 0.64, disruption: 0.84, worldEffect: 'custodial-action', energyCost: 0.18, grainCost: 0.5, memeTag: 'пепел', combinableTags: ['огонь', 'война'], cooldownTicks: 70, factionProfile: 'elf', speciesReq: 'elf', requiresCustodial: true, custodialAction: 'destruction' },
  { code: 213, category: 'social', name: 'Потребовать убрать павшие тела', description: 'Дипломатический ультиматум соседям ради санитарии и защиты от нежити.', absurdity: 0.1, rarity: 0.32, risk: 0.12, disruption: 0.12, worldEffect: 'war-operation', energyCost: 0.04, grainCost: 0, memeTag: 'чистота', combinableTags: ['совет', 'память'], cooldownTicks: 34, factionProfile: 'elf', speciesReq: 'elf', requiresBattlefield: true },
  { code: 214, category: 'social', name: 'Защита заповедной рощи', description: 'Локальный патруль на подступах к эльфийскому центру.', absurdity: 0.06, rarity: 0.26, risk: 0.16, disruption: 0.04, worldEffect: 'expedition-mission', energyCost: 0.07, grainCost: 0, memeTag: 'роща', combinableTags: ['защита', 'цикл'], cooldownTicks: 28, factionProfile: 'elf', speciesReq: 'elf', missionType: 'patrol' },

  // === Универсальные карточки экологии трупов (215–224) ===
  { code: 215, category: 'social', name: 'Похоронить павшего в отдельной могиле', description: 'Создать индивидуальное захоронение с именем погибшего.', absurdity: 0.04, rarity: 0.24, risk: 0.04, disruption: 0.03, worldEffect: 'corpse-action', energyCost: 0.08, grainCost: 0, memeTag: 'могила', combinableTags: ['память', 'долг'], cooldownTicks: 26, requiresCorpse: true, corpseAction: 'individual_grave' },
  { code: 216, category: 'social', name: 'Вырыть братскую могилу', description: 'Быстро захоронить несколько тел после боя.', absurdity: 0.06, rarity: 0.3, risk: 0.08, disruption: 0.06, worldEffect: 'corpse-action', energyCost: 0.12, grainCost: 0, memeTag: 'могила', combinableTags: ['память', 'труд'], cooldownTicks: 32, requiresCorpse: true, corpseAction: 'mass_grave' },
  { code: 217, category: 'initiatives', name: 'Основать кладбище', description: 'Выделить постоянную территорию для захоронений.', absurdity: 0.06, rarity: 0.42, risk: 0.06, disruption: 0.05, worldEffect: 'corpse-action', energyCost: 0.12, grainCost: 0.2, memeTag: 'кладбище', combinableTags: ['память', 'община'], cooldownTicks: 54, requiresCorpse: true, corpseAction: 'establish_cemetery' },
  { code: 218, category: 'craft', name: 'Кремировать отдельное тело', description: 'Сжечь останки, снизив риск некромантии.', absurdity: 0.08, rarity: 0.28, risk: 0.08, disruption: 0.06, worldEffect: 'corpse-action', energyCost: 0.09, grainCost: 0, memeTag: 'пепел', combinableTags: ['огонь', 'защита'], cooldownTicks: 28, requiresCorpse: true, corpseAction: 'cremate' },
  { code: 219, category: 'risk', name: 'Обыскать павшее тело', description: 'Снять остатки припасов и снаряжения.', absurdity: 0.1, rarity: 0.26, risk: 0.18, disruption: 0.22, worldEffect: 'corpse-action', energyCost: 0.05, grainCost: 0, memeTag: 'мародёр', combinableTags: ['риск', 'добыча'], cooldownTicks: 22, requiresCorpse: true, corpseAction: 'loot' },
  { code: 220, category: 'social', name: 'Собрать тела с дороги', description: 'Убрать павших с проезда в сторону безопасного пункта.', absurdity: 0.06, rarity: 0.26, risk: 0.08, disruption: 0.05, worldEffect: 'corpse-action', energyCost: 0.09, grainCost: 0, memeTag: 'сбор', combinableTags: ['дорога', 'долг'], cooldownTicks: 26, requiresCorpse: true, corpseAction: 'collect' },
  { code: 221, category: 'social', name: 'Оставить тело нетронутым', description: 'Пройти мимо из страха, спешки или равнодушия.', absurdity: 0.12, rarity: 0.22, risk: 0.06, disruption: 0.08, worldEffect: 'corpse-action', energyCost: 0.01, grainCost: 0, memeTag: 'страх', combinableTags: ['покой', 'слух'], cooldownTicks: 18, requiresCorpse: true, corpseAction: 'leave' },
  { code: 222, category: 'risk', name: 'Уничтожить останки полностью', description: 'Развеять и разбить кости ради предотвращения воскрешения.', absurdity: 0.1, rarity: 0.36, risk: 0.14, disruption: 0.2, worldEffect: 'corpse-action', energyCost: 0.11, grainCost: 0, memeTag: 'очищение', combinableTags: ['огонь', 'защита'], cooldownTicks: 34, requiresCorpse: true, corpseAction: 'destroy_remains' },
  { code: 223, category: 'social', name: 'Охранять тела до погребения', description: 'Дежурить у павших, мешая мародёрам и нежити.', absurdity: 0.06, rarity: 0.28, risk: 0.2, disruption: 0.08, worldEffect: 'corpse-action', energyCost: 0.08, grainCost: 0, memeTag: 'стража', combinableTags: ['вахта', 'память'], cooldownTicks: 28, requiresCorpse: true, corpseAction: 'guard' },
  { code: 224, category: 'social', name: 'Запросить экспедицию за павшими', description: 'Направить отряд к известному полю сражения.', absurdity: 0.08, rarity: 0.38, risk: 0.22, disruption: 0.14, worldEffect: 'expedition-mission', energyCost: 0.09, grainCost: 0.4, memeTag: 'поход', combinableTags: ['память', 'дорога'], cooldownTicks: 40, requiresBattlefield: true, missionType: 'corpse_recovery' },

  // === Вызов на поле боя и расширенная война (225–248) ===
  { code: 225, category: 'competition', name: 'Предложить место битвы', description: 'Направить гонца с предложением согласовать поле будущего сражения.', absurdity: 0.08, rarity: 0.4, risk: 0.28, disruption: 0.32, worldEffect: 'battlefield-challenge', energyCost: 0.08, grainCost: 0.2, memeTag: 'вызов', combinableTags: ['война', 'договор'], cooldownTicks: 48, warAction: 'propose_site' },
  { code: 226, category: 'competition', name: 'Принять вызов на поле боя', description: 'Согласиться вывести силы к предложенному полю.', absurdity: 0.06, rarity: 0.38, risk: 0.4, disruption: 0.34, worldEffect: 'battlefield-challenge', energyCost: 0.08, grainCost: 0.2, memeTag: 'честь', combinableTags: ['война', 'договор'], cooldownTicks: 42, warAction: 'accept_site' },
  { code: 227, category: 'social', name: 'Отклонить вызов на поле боя', description: 'Отказаться от открытого сражения по расчёту или страху.', absurdity: 0.1, rarity: 0.34, risk: 0.18, disruption: 0.24, worldEffect: 'battlefield-challenge', energyCost: 0.04, grainCost: 0, memeTag: 'уклон', combinableTags: ['совет', 'война'], cooldownTicks: 38, warAction: 'reject_site' },
  { code: 228, category: 'social', name: 'Предложить другое место битвы', description: 'Переторговать выгодный рельеф через встречного гонца.', absurdity: 0.1, rarity: 0.36, risk: 0.22, disruption: 0.22, worldEffect: 'battlefield-challenge', energyCost: 0.06, grainCost: 0.1, memeTag: 'манёвр', combinableTags: ['договор', 'война'], cooldownTicks: 38, warAction: 'counter_site' },
  { code: 229, category: 'social', name: 'Согласовать условия боя и пленных', description: 'Установить правила обращения с телами и пленниками.', absurdity: 0.08, rarity: 0.38, risk: 0.12, disruption: 0.12, worldEffect: 'battlefield-challenge', energyCost: 0.05, grainCost: 0, memeTag: 'условия', combinableTags: ['право', 'война'], cooldownTicks: 40, warAction: 'agree_terms' },
  { code: 230, category: 'risk', name: 'Выдвинуться к согласованному полю', description: 'Начать реальный марш армии с припасами.', absurdity: 0.06, rarity: 0.32, risk: 0.34, disruption: 0.24, worldEffect: 'battlefield-challenge', energyCost: 0.14, grainCost: 0.6, memeTag: 'марш', combinableTags: ['война', 'поход'], cooldownTicks: 36, missionType: 'battlefield_challenge', warAction: 'march' },
  { code: 231, category: 'craft', name: 'Разбить походный лагерь у поля', description: 'Подготовить стоянку и позиции перед столкновением.', absurdity: 0.06, rarity: 0.3, risk: 0.16, disruption: 0.14, worldEffect: 'battlefield-challenge', energyCost: 0.12, grainCost: 0.3, memeTag: 'позиция', combinableTags: ['лагерь', 'война'], cooldownTicks: 34, warAction: 'camp' },
  { code: 232, category: 'risk', name: 'Нарушить договорённость перед боем', description: 'Ударить внезапно или увести силы с поля.', absurdity: 0.14, rarity: 0.48, risk: 0.52, disruption: 0.62, worldEffect: 'battlefield-challenge', energyCost: 0.12, grainCost: 0, memeTag: 'измена', combinableTags: ['война', 'риск'], cooldownTicks: 52, warAction: 'betray' },
  { code: 233, category: 'risk', name: 'Устроить засаду на дороге', description: 'Подкараулить проходящий отряд или обоз в узком месте.', absurdity: 0.1, rarity: 0.36, risk: 0.42, disruption: 0.42, worldEffect: 'war-operation', energyCost: 0.11, grainCost: 0, memeTag: 'засада', combinableTags: ['война', 'дорога'], cooldownTicks: 34, warAction: 'ambush' },
  { code: 234, category: 'risk', name: 'Разведка боем', description: 'Короткая стычка для проверки численности врага.', absurdity: 0.08, rarity: 0.3, risk: 0.36, disruption: 0.28, worldEffect: 'war-operation', energyCost: 0.1, grainCost: 0, memeTag: 'разведка', combinableTags: ['война', 'поход'], cooldownTicks: 30, missionType: 'recon', warAction: 'recon_force' },
  { code: 235, category: 'risk', name: 'Перехват вражеского отряда', description: 'Преградить путь и вынудить к столкновению.', absurdity: 0.08, rarity: 0.34, risk: 0.42, disruption: 0.38, worldEffect: 'war-operation', energyCost: 0.12, grainCost: 0, memeTag: 'перехват', combinableTags: ['война', 'дорога'], cooldownTicks: 32, warAction: 'intercept' },
  { code: 236, category: 'risk', name: 'Нападение на обоз', description: 'Отбить зерно и материалы у вражеского транспорта.', absurdity: 0.1, rarity: 0.32, risk: 0.38, disruption: 0.44, worldEffect: 'war-operation', energyCost: 0.1, grainCost: 0, memeTag: 'добыча', combinableTags: ['война', 'торг'], cooldownTicks: 28, requiresCart: true, warAction: 'raid_convoy' },
  { code: 237, category: 'social', name: 'Сопровождение и защита обоза', description: 'Охранять повозку вдоль опасного тракта.', absurdity: 0.06, rarity: 0.28, risk: 0.24, disruption: 0.08, worldEffect: 'war-operation', energyCost: 0.09, grainCost: 0, memeTag: 'конвой', combinableTags: ['дорога', 'стража'], cooldownTicks: 28, requiresCart: true, warAction: 'escort_convoy' },
  { code: 238, category: 'risk', name: 'Захват пленных', description: 'Пленить раненых или окружённых врагов для выкупа или обмена.', absurdity: 0.1, rarity: 0.38, risk: 0.34, disruption: 0.32, worldEffect: 'war-operation', energyCost: 0.1, grainCost: 0.2, memeTag: 'плен', combinableTags: ['война', 'договор'], cooldownTicks: 36, warAction: 'take_prisoners' },
  { code: 239, category: 'social', name: 'Обмен пленными', description: 'Передать пленников в обмен на своих бойцов или мир.', absurdity: 0.08, rarity: 0.4, risk: 0.14, disruption: 0.12, worldEffect: 'war-operation', energyCost: 0.06, grainCost: 0.2, memeTag: 'обмен', combinableTags: ['договор', 'перемирие'], cooldownTicks: 42, warAction: 'exchange_prisoners' },
  { code: 240, category: 'risk', name: 'Демонстрация военной силы', description: 'Выстроить отряды на виду, пытаясь избежать боя.', absurdity: 0.12, rarity: 0.32, risk: 0.22, disruption: 0.28, worldEffect: 'war-operation', energyCost: 0.08, grainCost: 0.1, memeTag: 'устрашение', combinableTags: ['война', 'сила'], cooldownTicks: 32, warAction: 'show_of_force' },
  { code: 241, category: 'risk', name: 'Блокирование стратегической дороги', description: 'Перекрыть перевал или тракт заставой.', absurdity: 0.1, rarity: 0.36, risk: 0.32, disruption: 0.42, worldEffect: 'war-operation', energyCost: 0.12, grainCost: 0.2, memeTag: 'застава', combinableTags: ['дорога', 'война'], cooldownTicks: 38, warAction: 'block_road' },
  { code: 242, category: 'social', name: 'Оборона моста или переправы', description: 'Удержать ключевой речной переход.', absurdity: 0.08, rarity: 0.34, risk: 0.36, disruption: 0.24, worldEffect: 'war-operation', energyCost: 0.11, grainCost: 0.1, memeTag: 'переправа', combinableTags: ['защита', 'дорога'], cooldownTicks: 36, warAction: 'defend_bridge' },
  { code: 243, category: 'social', name: 'Выслать помощь союзнику', description: 'Отправить отряд или припасы к осаждённому другу.', absurdity: 0.08, rarity: 0.38, risk: 0.28, disruption: 0.16, worldEffect: 'expedition-mission', energyCost: 0.12, grainCost: 0.5, memeTag: 'союз', combinableTags: ['долг', 'поход'], cooldownTicks: 40, missionType: 'supply' },
  { code: 244, category: 'competition', name: 'Отказать союзнику в помощи', description: 'Поберечь собственные силы вопреки ожиданиям.', absurdity: 0.14, rarity: 0.36, risk: 0.22, disruption: 0.34, worldEffect: 'war-operation', energyCost: 0.02, grainCost: 0, memeTag: 'отказ', combinableTags: ['раскол', 'риск'], cooldownTicks: 36, warAction: 'refuse_ally' },
  { code: 245, category: 'risk', name: 'Уничтожение некромантического отряда', description: 'Перехватить сборщиков трупов на пути к полю сражения.', absurdity: 0.08, rarity: 0.38, risk: 0.44, disruption: 0.32, worldEffect: 'war-operation', energyCost: 0.12, grainCost: 0.2, memeTag: 'очищение', combinableTags: ['война', 'защита'], cooldownTicks: 36, requiresBattlefield: true, warAction: 'hunt_necromancers' },
  { code: 246, category: 'risk', name: 'Борьба за останки', description: 'Отбить поле боя или могильник ради контроля над телами.', absurdity: 0.1, rarity: 0.4, risk: 0.46, disruption: 0.48, worldEffect: 'war-operation', energyCost: 0.12, grainCost: 0, memeTag: 'останки', combinableTags: ['война', 'останки'], cooldownTicks: 38, requiresCorpse: true, warAction: 'contest_remains' },
  { code: 247, category: 'risk', name: 'Штурм и разрушение кургана', description: 'Курган нельзя захватить — его приходится разрушать и жечь.', absurdity: 0.12, rarity: 0.48, risk: 0.56, disruption: 0.64, worldEffect: 'war-operation', energyCost: 0.16, grainCost: 0.4, memeTag: 'курган', combinableTags: ['огонь', 'война'], cooldownTicks: 54, warAction: 'destroy_barrow' },
  { code: 248, category: 'social', name: 'Организованное отступление', description: 'Сохранить бойцов и припасы вместо бесполезной гибели.', absurdity: 0.08, rarity: 0.3, risk: 0.16, disruption: 0.22, worldEffect: 'war-operation', energyCost: 0.08, grainCost: 0, memeTag: 'отход', combinableTags: ['война', 'покой'], cooldownTicks: 26, warAction: 'retreat' },
];

const LEGACY_NPC_ACTION_CARDS: NpcActionCardDefinition[] = RAW_ACTION_ROWS.map((row) => ({
  id: `act-${String(row.code).padStart(2, '0')}`,
  code: row.code,
  name: row.name,
  category: row.category,
  description: row.description,
  actionIntent: row.name,
  rzxProfile: buildActionRzxProfile(row),
  energyCost: row.energyCost,
  grainCost: row.grainCost,
  risk: row.risk,
  disruption: row.disruption,
  worldEffect: row.worldEffect,
  directEffects: [row.description],
  secondaryEffects: [`Распространяет мем «${row.memeTag}» среди наблюдателей`],
  memeTag: row.memeTag,
  combinableTags: row.combinableTags,
  cooldownTicks: row.cooldownTicks,
  requiresCart: row.requiresCart,
  requiresPartner: row.requiresPartner,
  requiresGuardAttention: row.requiresGuardAttention,
  speciesReq: row.speciesReq,
  cultureSource: row.cultureSource,
  transmissible: row.transmissible,
  hybridTags: row.hybridTags,
  undeadAction: row.undeadAction,
  factionProfile: row.factionProfile,
  requiresCorpse: row.requiresCorpse,
  requiresBattlefield: row.requiresBattlefield,
  requiresCemetery: row.requiresCemetery,
  requiresFort: row.requiresFort,
  requiresCustodial: row.requiresCustodial,
  requiresHostileHub: row.requiresHostileHub,
  missionType: row.missionType,
  corpseAction: row.corpseAction,
  undeadFormTarget: row.undeadFormTarget,
  warAction: row.warAction,
  custodialAction: row.custodialAction,
}));

const BOOSTER_NPC_CARDS: NpcActionCardDefinition[] = BOOSTER_CARD_ROWS.map((row) => ({
  id: `boost-${row.boosterCode.toLowerCase()}`,
  code: row.code,
  name: row.name,
  category: row.category,
  description: row.description,
  actionIntent: row.name,
  rzxProfile: buildActionRzxProfile(row),
  energyCost: row.energyCost,
  grainCost: row.grainCost,
  risk: row.risk,
  disruption: row.disruption,
  worldEffect: row.worldEffect,
  directEffects: [row.description],
  secondaryEffects: row.feedbackEffects,
  memeTag: row.memeTag,
  combinableTags: row.combinableTags,
  cooldownTicks: row.cooldownTicks,
  requiresPartner: row.requiresPartner,
  speciesReq: row.speciesReq,
  factionProfile: row.factionProfile,
  requiresCorpse: row.requiresCorpse,
  requiresBattlefield: row.requiresBattlefield,
  requiresCemetery: row.requiresCemetery,
  requiresCustodial: row.requiresCustodial,
  requiresHostileHub: row.requiresHostileHub,
  boosterCode: row.boosterCode,
  boosterActionKey: row.boosterActionKey,
  scope: row.scope,
  authorityReq: row.authorityReq,
  knowledgeReq: row.knowledgeReq,
  skillReq: row.skillReq,
  targetReq: row.targetReq,
  resourceReq: row.resourceReq,
  durationType: row.durationType,
  durationTicks: row.durationTicks,
  physicalProcesses: row.physicalProcesses,
  possibleDeviations: row.possibleDeviations,
  failureConditions: row.failureConditions,
  feedbackEffects: row.feedbackEffects,
  relatedEntities: row.relatedEntities,
  causalDependencies: row.causalDependencies,
}));

export const NPC_ACTION_CARDS: NpcActionCardDefinition[] = [
  ...LEGACY_NPC_ACTION_CARDS.map(enrichCardWithUnifiedMetadata),
  ...BOOSTER_NPC_CARDS,
  ...SPECIES_HOSTILITY_NPC_CARDS.map(enrichCardWithUnifiedMetadata),
  ...PHYSICAL_ECONOMY_NPC_CARDS,
  ...SETTLEMENT_ECONOMY_NPC_CARDS,
  ...SURVIVAL_NPC_CARDS,
  ...WORLD_AUTONOMY_NPC_CARDS,
  ...POLITICS_AND_ARMIES_CARDS,
  ...COMMUNICATION_NPC_CARDS,
];

const ACTION_BY_ID = new Map<string, NpcActionCardDefinition>(NPC_ACTION_CARDS.map((c) => [c.id, c]));

export function getNpcActionCardById(id: string): NpcActionCardDefinition | undefined {
  return ACTION_BY_ID.get(id);
}

const POLITICS_CARD_IDS = new Set<string>(POLITICS_AND_ARMIES_CARDS.map((c) => c.id));
const COMMUNICATION_CARD_IDS = new Set<string>(COMMUNICATION_NPC_CARDS.map((c) => c.id));

export function isPoliticsAndArmiesCardId(cardId: string): boolean {
  return POLITICS_CARD_IDS.has(cardId);
}

export function isCommunicationCardId(cardId: string): boolean {
  return COMMUNICATION_CARD_IDS.has(cardId);
}

const CARD_AUTH_ORDER: Record<CardAuthorityLevel, number> = {
  any: 0,
  organizer: 1,
  commander: 2,
  hub_leader: 3,
  ruler: 4,
};

/**
 * Semantic mapping from ANY of the 672 NPC Action Cards to its canonical
 * SharedIntent actionKind, IntentCategory, and parallel-execution compatibility.
 */
export function mapActionCardToIntent(card: NpcActionCardDefinition): {
  actionKind: SharedIntent['actionKind'];
  intentCategory: IntentCategory;
  parallelCompatible: boolean;
} {
  const id = card.id;
  // Communication cards (can execute in parallel with walking/routine work!)
  if (COMMUNICATION_CARD_IDS.has(id)) {
    const isWarn = id.includes('danger') || id.includes('warn') || id.includes('accuse');
    return {
      actionKind: isWarn ? 'deliver' : 'converse',
      intentCategory: 'social',
      parallelCompatible: true,
    };
  }
  // Politics, Diplomacy, Trade & Armies cards
  if (POLITICS_CARD_IDS.has(id)) {
    if (id.startsWith('arm_') || id.startsWith('cnf_')) {
      return {
        actionKind: id.includes('truce') || id.includes('peace') || id.includes('exchange') ? 'converse' : 'patrol',
        intentCategory: id.includes('truce') || id.includes('peace') ? 'diplomatic' : 'combat',
        parallelCompatible: false,
      };
    }
    if (id.startsWith('trd_') || id.startsWith('tar_')) {
      return { actionKind: 'trade-fair', intentCategory: 'trade', parallelCompatible: false };
    }
    if (id.startsWith('inf_')) {
      return {
        actionKind: id.includes('repair') ? 'repair-road' : 'build',
        intentCategory: 'build',
        parallelCompatible: false,
      };
    }
    if (id.startsWith('crd_')) {
      return { actionKind: 'haul', intentCategory: 'logistics', parallelCompatible: false };
    }
    return { actionKind: 'converse', intentCategory: 'diplomatic', parallelCompatible: true };
  }
  // Survival cards
  if (card.worldEffect === 'survival-autonomy') {
    if (id.includes('drink') || id.includes('water') || id.includes('canteen')) {
      return { actionKind: 'draw-water', intentCategory: 'work', parallelCompatible: id.includes('check') };
    }
    if (id.includes('rest') || id.includes('sleep') || id.includes('camp') || id.includes('halt') || id.includes('sit') || id.includes('lie')) {
      return { actionKind: 'rest', intentCategory: 'rest', parallelCompatible: false };
    }
    if (id.includes('ask_') || id.includes('offer_') || id.includes('share_') || id.includes('refuse_') || id.includes('give_') || id.includes('wake_')) {
      return { actionKind: 'converse', intentCategory: 'social', parallelCompatible: true };
    }
    if (id.includes('guard_camp')) {
      return { actionKind: 'patrol', intentCategory: 'defend', parallelCompatible: false };
    }
    return { actionKind: 'forage', intentCategory: 'work', parallelCompatible: id.includes('check') || id.includes('save_') };
  }
  // Physical economy cards
  if (card.worldEffect === 'physical-resource') {
    if (id.includes('timber')) return { actionKind: 'fell-timber', intentCategory: 'work', parallelCompatible: false };
    if (id.includes('stone')) return { actionKind: 'quarry-stone', intentCategory: 'work', parallelCompatible: false };
    if (id.includes('transport')) return { actionKind: 'haul', intentCategory: 'logistics', parallelCompatible: false };
    return { actionKind: 'forage', intentCategory: 'work', parallelCompatible: false };
  }
  // Settlement economy & construction cards
  if (card.worldEffect === 'settlement-economy') {
    if (id.includes('build') || id.includes('propose') || id.includes('support')) {
      return { actionKind: 'build', intentCategory: 'build', parallelCompatible: false };
    }
    if (id.includes('craft') || id.includes('repair')) {
      return { actionKind: 'craft-tools', intentCategory: 'work', parallelCompatible: false };
    }
    if (id.includes('teach') || id.includes('contest') || id.includes('note_')) {
      return { actionKind: 'converse', intentCategory: 'social', parallelCompatible: true };
    }
    return { actionKind: 'haul', intentCategory: 'economic', parallelCompatible: false };
  }
  // World autonomy cards
  if (card.worldEffect === 'world-autonomy') {
    if (id.startsWith('cfl_flee') || id.startsWith('cfl_retreat') || id.startsWith('pat_evacuate') || id.startsWith('pat_shelter')) {
      return { actionKind: 'withdraw', intentCategory: 'retreat', parallelCompatible: false };
    }
    if (id.startsWith('cfl_negotiate') || id.startsWith('cfl_stop') || id.startsWith('pat_negotiators') || id.startsWith('pat_hail')) {
      return { actionKind: 'converse', intentCategory: 'social', parallelCompatible: true };
    }
    if (id.startsWith('pat_') || id.startsWith('cfl_')) {
      return { actionKind: 'patrol', intentCategory: 'defend', parallelCompatible: false };
    }
    if (id.startsWith('bld_')) {
      return { actionKind: 'build', intentCategory: 'build', parallelCompatible: false };
    }
    return { actionKind: 'observe', intentCategory: 'explore', parallelCompatible: id.includes('discover') || id.includes('detect') || id.includes('inspect') };
  }
  // Specific worldEffects
  switch (card.worldEffect) {
    case 'rest-recover':
      return { actionKind: 'rest', intentCategory: 'rest', parallelCompatible: false };
    case 'hunting-prey':
      return { actionKind: 'forage', intentCategory: 'work', parallelCompatible: false };
    case 'craft-boost':
    case 'workshop-action':
    case 'personal-project':
    case 'project-action':
      return { actionKind: 'craft-tools', intentCategory: 'work', parallelCompatible: false };
    case 'work-help':
    case 'caravan-action':
    case 'herd-action':
    case 'stash-action':
      return { actionKind: 'haul', intentCategory: 'economic', parallelCompatible: false };
    case 'illegal-trade':
    case 'fund-action':
      return { actionKind: 'trade-fair', intentCategory: 'trade', parallelCompatible: false };
    case 'social-gather':
    case 'rumor-spread':
    case 'rumor-action':
    case 'meme-tradition':
    case 'obligation-action':
    case 'absurd-stunt':
    case 'absurd-procession':
      return { actionKind: 'converse', intentCategory: 'social', parallelCompatible: true };
    case 'faction-organize':
    case 'office-action':
    case 'custodial-action':
      return { actionKind: 'converse', intentCategory: 'diplomatic', parallelCompatible: true };
    case 'war-operation':
    case 'raid-action':
    case 'battlefield-challenge':
    case 'challenge-action':
    case 'challenge-leader':
    case 'species-hostility':
    case 'undead-control':
    case 'prisoner-action':
    case 'territorial-action':
      return { actionKind: 'patrol', intentCategory: 'combat', parallelCompatible: false };
    case 'watchtower-action':
    case 'expedition-mission':
      return { actionKind: 'observe', intentCategory: 'explore', parallelCompatible: false };
    case 'camp-lifecycle':
      return { actionKind: 'seek-shelter', intentCategory: 'shelter', parallelCompatible: false };
    default:
      if (card.category === 'social' || card.category === 'memes' || card.category === 'absurd') {
        return { actionKind: 'converse', intentCategory: 'social', parallelCompatible: true };
      }
      if (card.category === 'craft') return { actionKind: 'craft-tools', intentCategory: 'work', parallelCompatible: false };
      if (card.category === 'leisure') return { actionKind: 'rest', intentCategory: 'rest', parallelCompatible: false };
      if (card.category === 'competition' || card.category === 'risk' || card.category === 'sabotage') {
        return { actionKind: 'patrol', intentCategory: 'combat', parallelCompatible: false };
      }
      return { actionKind: 'observe', intentCategory: 'explore', parallelCompatible: true };
  }
}

/**
 * Seed a personal repertoire of autonomous action cards weighted by role, species,
 * authority tier & subject seed so different residents exhibit genuinely diverse,
 * physically & institutionally plausible habits (never wasting ordinary residents'
 * slots on ruler/commander cards they lack authority to execute).
 */
export function seedActionRepertoire(
  subjectId: string,
  role: string,
  worldSeed: number,
  species: SpeciesId = 'human',
  targetCount = 36,
  authorityLevel: CardAuthorityLevel = 'any',
): string[] {
  const h = hashString(`${subjectId}:${role}:${species}:${authorityLevel}:${worldSeed}`);
  const roleLower = role.toLowerCase();
  const inferredAuth: CardAuthorityLevel =
    authorityLevel !== 'any'
      ? authorityLevel
      : roleLower.includes('правител') || roleLower.includes('корол')
        ? 'ruler'
        : roleLower.includes('старост') || roleLower.includes('лидер') || roleLower.includes('вожд') || roleLower.includes('глав')
          ? 'hub_leader'
          : roleLower.includes('командир') || roleLower.includes('страж') || roleLower.includes('воин') || roleLower.includes('капитан')
            ? 'commander'
            : roleLower.includes('совет') || roleLower.includes('мастер') || roleLower.includes('орган')
              ? 'organizer'
              : 'any';
  const authRank = CARD_AUTH_ORDER[inferredAuth] ?? 0;

  const preferred: NpcActionCategory[] = (() => {
    if (roleLower.includes('страж') || roleLower.includes('охран') || roleLower.includes('воин') || roleLower.includes('командир')) {
      return ['social', 'risk', 'competition', 'leisure'];
    }
    if (roleLower.includes('старост') || roleLower.includes('лидер') || roleLower.includes('совет') || roleLower.includes('правител')) {
      return ['social', 'initiatives', 'competition', 'memes'];
    }
    if (roleLower.includes('кузн') || roleLower.includes('плот') || roleLower.includes('камн') || roleLower.includes('мастер')) {
      return ['craft', 'initiatives', 'leisure', 'social'];
    }
    if (roleLower.includes('гонц') || roleLower.includes('возниц') || roleLower.includes('развед')) {
      return ['memes', 'risk', 'social', 'absurd'];
    }
    return ['craft', 'social', 'leisure', 'initiatives', 'memes'];
  })();

  // Strictly filter biological cards by species & institutional authority (never grant rare control cards at spawn!)
  const eligible = NPC_ACTION_CARDS.filter((c) => {
    if (c.speciesReq && c.speciesReq !== species) return false;
    if (c.undeadAction && species !== 'undead') return false;
    if (c.isControlCard) return false;
    const reqRank = CARD_AUTH_ORDER[c.authorityReq ?? 'any'] ?? 0;
    if (reqRank > authRank) return false;
    return true;
  });
  const universalPool = eligible.filter((c) => !c.factionProfile && !c.speciesReq && !c.hostilityCode);
  const speciesPool = eligible.filter((c) => c.speciesReq === species || c.factionProfile === species);
  const picked = new Set<string>();

  const pickOne = (pool: NpcActionCardDefinition[], salt: number) => {
    if (pool.length === 0 || picked.size >= targetCount) return;
    const idx = Math.floor(unitNoise(h + salt) * pool.length);
    picked.add(pool[idx].id);
  };

  // 1. Everyday universal life domains (no category lockout!)
  const everydayCats: NpcActionCategory[] = ['craft', 'social', 'leisure', 'initiatives', 'memes'];
  for (let i = 0; i < everydayCats.length && picked.size < targetCount; i++) {
    pickOne(universalPool.filter((c) => c.category === everydayCats[i]), 7.1 + i * 11.3);
  }

  // 2. Core survival, physical economy, settlement & communication habits (1-2 each)
  pickOne(universalPool.filter((c) => c.worldEffect === 'survival-autonomy'), 31.4);
  pickOne(universalPool.filter((c) => c.worldEffect === 'survival-autonomy' && (c.id.includes('rest') || c.id.includes('sleep') || c.id.includes('eat') || c.id.includes('drink'))), 37.9);
  pickOne(universalPool.filter((c) => c.worldEffect === 'physical-resource'), 41.2);
  pickOne(universalPool.filter((c) => c.worldEffect === 'settlement-economy'), 47.6);
  pickOne(universalPool.filter((c) => COMMUNICATION_CARD_IDS.has(c.id)), 53.1);
  pickOne(universalPool.filter((c) => COMMUNICATION_CARD_IDS.has(c.id) && !picked.has(c.id)), 59.3);

  // 3. Bridge domains (absurd, sabotage, competition, risk) for psychological range
  if (targetCount > 24) {
    const bridgeCats: NpcActionCategory[] = ['absurd', 'sabotage', 'competition', 'risk'];
    for (let i = 0; i < bridgeCats.length && picked.size < targetCount; i++) {
      pickOne(
        universalPool.filter((c) => c.category === bridgeCats[i] && !c.hostilityCode && c.missionType !== 'patrol'),
        23.7 + i * 17.9,
      );
    }
  }

  // 4. Authority-matched cards for organizers / commanders / hub leaders / rulers
  if (authRank >= 1) {
    const authPool = eligible.filter((c) => (CARD_AUTH_ORDER[c.authorityReq ?? 'any'] ?? 0) >= 1);
    for (let k = 0; k < Math.min(4, authPool.length) && picked.size < targetCount; k++) {
      pickOne(authPool, 71.3 + k * 13.1);
    }
  }

  // 5. Role-matched cards from the eligible pool
  for (const cat of preferred) {
    const pool = eligible.filter((c) => c.category === cat);
    if (pool.length === 0) continue;
    for (let k = 0; k < 2 && picked.size < targetCount; k++) {
      pickOne(pool, picked.size * 13.7 + k * 7.1);
    }
  }

  // 6. Modest species-capable situational cards (compete neutrally with universal cards!)
  if (speciesPool.length > 0) {
    const nonHostilitySpecies = speciesPool.filter((c) => !c.hostilityCode);
    const pickFrom = nonHostilitySpecies.length > 0 ? nonHostilitySpecies : speciesPool;
    for (let k = 0; k < Math.min(3, pickFrom.length) && picked.size < targetCount; k++) {
      pickOne(pickFrom, 17.3 + k * 9.3);
    }
  }

  // 7. Fill remaining slots deterministically from the ENTIRE authority-eligible pool
  let attempt = 0;
  while (picked.size < targetCount && attempt < 110 && eligible.length > 0) {
    const idx = Math.floor(unitNoise(h * 1.3 + attempt * 19.3) * eligible.length);
    picked.add(eligible[idx].id);
    attempt++;
  }

  return Array.from(picked);
}

