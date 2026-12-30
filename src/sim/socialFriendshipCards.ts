/**
 * RZX — 100 Positive Friendship Cards (A–J), 15 Undead Biological Friendship Cards,
 * 22 Accusation/Defense/Verification Cards & Universal Asymmetric Card Compatibility Matrix.
 */

import type { SpeciesId } from './types';

export type FriendshipGroup =
  | 'A_greeting'
  | 'B_reconciliation'
  | 'C_affection'
  | 'D_ritual'
  | 'E_food_gift'
  | 'F_care_support'
  | 'G_communication'
  | 'H_cooperation'
  | 'I_competition'
  | 'J_cultural'
  | 'U_undead_friendship'
  | 'J_accusation_defense';

export type CardRelationKind =
  | 'compatible'
  | 'complementary'
  | 'alternative'
  | 'asymmetric_acceptance'
  | 'tension'
  | 'offending'
  | 'contradictory'
  | 'hostile_interpretation'
  | 'contextual'
  | 'execution_conflict'
  | 'intent_conflict';

export type TraditionAcquisitionState =
  | 'absent'
  | 'detected'
  | 'partial'
  | 'acquired'
  | 'practiced'
  | 'mastered'
  | 'forgotten';

export interface SocialBehaviorCard {
  id: string;
  labelRu: string;
  labelEn: string;
  group: FriendshipGroup;
  family: 'friendship' | 'undead_friendship' | 'accusation' | 'defense' | 'verification' | 'mediation';
  preferredSpecies: SpeciesId[];
  ritualException?: boolean; // ritual repetition avoids harsh anti-spam penalty
  physicalContact: boolean;
  requiresResource?: 'grain' | 'water' | 'timber' | 'stone' | 'tools';
  requiresCorpseOrBones?: boolean;
  sincereFriendlyIntent: boolean;
  biologicalDamageToLiving: number; // e.g. > 0 for undead choking / bone crush!
  trustDelta: number;
  fearDelta: number;
  valenceDelta: number;
  baseCulturalNorm: 'handshake' | 'bow' | 'touch' | 'feast' | 'ritual' | 'strength' | 'necrotic' | 'legal' | 'verbal';
  descriptionRu: string;
}

export interface CardCompatibilityRule {
  cardA: string; // card id or family prefix e.g. 'family:combat' / 'norm:bow'
  cardB: string;
  aToB: CardRelationKind;
  bToA: CardRelationKind; // explicitly asymmetric!
  noteRu: string;
}

function mk(
  id: string,
  labelEn: string,
  labelRu: string,
  group: FriendshipGroup,
  preferredSpecies: SpeciesId[],
  norm: SocialBehaviorCard['baseCulturalNorm'],
  opts: Partial<SocialBehaviorCard> = {},
): SocialBehaviorCard {
  const family: SocialBehaviorCard['family'] =
    group === 'U_undead_friendship'
      ? 'undead_friendship'
      : group === 'J_accusation_defense'
        ? (opts.family ?? 'accusation')
        : 'friendship';
  return {
    id,
    labelEn,
    labelRu,
    group,
    family,
    preferredSpecies,
    ritualException: opts.ritualException ?? group === 'D_ritual',
    physicalContact: opts.physicalContact ?? (group === 'C_affection' || group === 'A_greeting' || group === 'I_competition'),
    requiresResource: opts.requiresResource,
    requiresCorpseOrBones: opts.requiresCorpseOrBones,
    sincereFriendlyIntent: opts.sincereFriendlyIntent ?? (family === 'friendship' || family === 'undead_friendship'),
    biologicalDamageToLiving: opts.biologicalDamageToLiving ?? 0,
    trustDelta: opts.trustDelta ?? (family === 'accusation' ? -0.1 : 0.08),
    fearDelta: opts.fearDelta ?? (family === 'accusation' ? 0.08 : -0.04),
    valenceDelta: opts.valenceDelta ?? (family === 'accusation' ? -0.08 : 0.07),
    baseCulturalNorm: norm,
    descriptionRu: opts.descriptionRu ?? labelRu,
  };
}

// ============================================================================
// 1. EXACT 100 POSITIVE FRIENDSHIP & CULTURAL BEHAVIOR CARDS (A–J)
// ============================================================================

export const FRIENDSHIP_100_CARDS: SocialBehaviorCard[] = [
  // A. Greeting & Recognition (1-10)
  mk('fr_firm_handshake', 'Firm Handshake', 'Крепкое рукопожатие', 'A_greeting', ['human', 'orc'], 'handshake'),
  mk('fr_gentle_handshake', 'Gentle Handshake', 'Мягкое рукопожатие', 'A_greeting', ['human', 'elf'], 'handshake'),
  mk('fr_respectful_bow', 'Respectful Bow', 'Уважительный поклон', 'A_greeting', ['elf', 'human'], 'bow', { physicalContact: false }),
  mk('fr_palm_touch', 'Palm Touch', 'Касание ладоней', 'A_greeting', ['human', 'elf'], 'touch'),
  mk('fr_friendly_wave', 'Friendly Wave', 'Дружеское приветствие рукой', 'A_greeting', ['human', 'elf', 'orc'], 'verbal', { physicalContact: false }),
  mk('fr_forehead_greeting', 'Forehead Greeting', 'Приветствие касанием лбов', 'A_greeting', ['orc', 'elf'], 'touch'),
  mk('fr_shoulder_pat', 'Shoulder Pat', 'Дружеское похлопывание по плечу', 'A_greeting', ['orc', 'human'], 'strength'),
  mk('fr_exchange_names', 'Exchange Names', 'Обмен именами', 'A_greeting', ['human', 'elf', 'orc', 'undead'], 'verbal', { physicalContact: false }),
  mk('fr_introduce_someone', 'Introduce Someone', 'Представить знакомого', 'A_greeting', ['human', 'elf'], 'verbal', { physicalContact: false }),
  mk('fr_greet_by_name', 'Greet by Name', 'Поприветствовать по имени', 'A_greeting', ['human', 'elf', 'orc'], 'verbal', { physicalContact: false }),
  // B. Reconciliation (11-20)
  mk('fr_offer_open_hand', 'Offer Open Hand', 'Протянуть открытую ладонь', 'B_reconciliation', ['human', 'elf'], 'handshake', { trustDelta: 0.12 }),
  mk('fr_apologize', 'Apologize', 'Извиниться', 'B_reconciliation', ['human', 'elf', 'orc'], 'verbal', { trustDelta: 0.14 }),
  mk('fr_accept_apology', 'Accept Apology', 'Принять извинения', 'B_reconciliation', ['human', 'elf', 'orc'], 'verbal', { trustDelta: 0.14 }),
  mk('fr_reconciliation_hug', 'Reconciliation Hug', 'Объятие примирения', 'B_reconciliation', ['human', 'orc'], 'touch', { physicalContact: true, trustDelta: 0.15 }),
  mk('fr_shared_silence', 'Shared Silence', 'Совместное молчание', 'B_reconciliation', ['elf', 'undead'], 'bow', { physicalContact: false }),
  mk('fr_return_stolen_property', 'Return Stolen Property', 'Вернуть украденное', 'B_reconciliation', ['human', 'elf', 'orc'], 'legal', { trustDelta: 0.18 }),
  mk('fr_compensate_damage', 'Compensate Damage', 'Возместить ущерб', 'B_reconciliation', ['human', 'elf'], 'legal', { requiresResource: 'grain', trustDelta: 0.17 }),
  mk('fr_admit_someone_right', 'Admit Someone Was Right', 'Признать правоту другого', 'B_reconciliation', ['human', 'elf', 'orc'], 'verbal', { trustDelta: 0.11 }),
  mk('fr_start_over', 'Start Over', 'Начать с чистого листа', 'B_reconciliation', ['human', 'elf', 'orc'], 'verbal', { trustDelta: 0.13 }),
  mk('fr_destroy_hostility_symbol', 'Destroy Symbol of Hostility', 'Уничтожить символ вражды', 'B_reconciliation', ['orc', 'human'], 'ritual', { trustDelta: 0.16 }),
  // C. Physical Affection (21-30)
  mk('fr_friendly_hug', 'Friendly Hug', 'Дружеские объятия', 'C_affection', ['human', 'orc'], 'touch'),
  mk('fr_brief_hug', 'Brief Hug', 'Короткие объятия', 'C_affection', ['human', 'elf'], 'touch'),
  mk('fr_long_hug', 'Long Hug', 'Долгие объятия', 'C_affection', ['human'], 'touch'),
  mk('fr_cheek_kiss', 'Cheek Kiss', 'Поцелуй в щёку', 'C_affection', ['human'], 'touch'),
  mk('fr_hand_kiss', 'Hand Kiss', 'Поцелуй руки', 'C_affection', ['human', 'elf'], 'bow'),
  mk('fr_forehead_touch', 'Forehead Touch', 'Прикосновение лбом', 'C_affection', ['elf', 'orc'], 'touch'),
  mk('fr_friendly_back_pat', 'Friendly Back Pat', 'Дружеский хлопок по спине', 'C_affection', ['orc', 'human'], 'strength'),
  mk('fr_hold_hands', 'Hold Hands', 'Взяться за руки', 'C_affection', ['human', 'elf'], 'touch'),
  mk('fr_support_by_arm', 'Support by the Arm', 'Поддержать под руку', 'C_affection', ['human', 'elf'], 'touch'),
  mk('fr_sit_close_together', 'Sit Close Together', 'Сесть рядом', 'C_affection', ['human', 'elf', 'orc'], 'touch'),
  // D. Collective Rituals (31-40)
  mk('fr_circle_dance', 'Circle Dance', 'Хоровод (взявшись за руки)', 'D_ritual', ['elf', 'human'], 'ritual', { ritualException: true, physicalContact: true }),
  mk('fr_shared_dance', 'Shared Dance', 'Совместный танец', 'D_ritual', ['elf', 'human', 'orc'], 'ritual'),
  mk('fr_welcome_dance', 'Welcome Dance', 'Приветственный танец', 'D_ritual', ['elf', 'orc'], 'ritual'),
  mk('fr_celebration_jump', 'Collective Celebration Jump', 'Общий прыжок радости', 'D_ritual', ['orc', 'human'], 'ritual'),
  mk('fr_sing_together', 'Sing Together', 'Совместное пение', 'D_ritual', ['elf', 'human'], 'ritual'),
  mk('fr_exchange_wreaths', 'Exchange Festival Wreaths', 'Обмен праздничными венками', 'D_ritual', ['elf', 'human'], 'ritual'),
  mk('fr_light_shared_bonfire', 'Light a Shared Bonfire', 'Зажечь общий костёр', 'D_ritual', ['human', 'orc', 'elf'], 'ritual', { requiresResource: 'timber' }),
  mk('fr_exchange_ritual_objects', 'Exchange Ritual Objects', 'Обмен ритуальными предметами', 'D_ritual', ['elf', 'orc', 'undead'], 'ritual'),
  mk('fr_friendly_competition', 'Friendly Competition', 'Дружеское состязание', 'D_ritual', ['orc', 'human'], 'strength'),
  mk('fr_shared_gratitude_ritual', 'Shared Gratitude Ritual', 'Общий ритуал благодарности', 'D_ritual', ['elf', 'human'], 'ritual'),
  // E. Food & Gifts (41-50)
  mk('fr_share_food', 'Share Food', 'Поделиться едой', 'E_food_gift', ['human', 'elf', 'orc'], 'feast', { requiresResource: 'grain', trustDelta: 0.13 }),
  mk('fr_offer_best_portion', 'Offer the Best Portion', 'Отдать лучший кусок', 'E_food_gift', ['human', 'orc'], 'feast', { requiresResource: 'grain', trustDelta: 0.15 }),
  mk('fr_cook_together', 'Cook Together', 'Готовить вместе', 'E_food_gift', ['human', 'elf'], 'feast'),
  mk('fr_invite_to_table', 'Invite to the Table', 'Пригласить за стол', 'E_food_gift', ['human', 'elf'], 'feast'),
  mk('fr_give_useful_object', 'Give a Useful Object', 'Подарить полезную вещь', 'E_food_gift', ['human', 'orc'], 'feast'),
  mk('fr_give_ornament', 'Give an Ornament', 'Подарить украшение', 'E_food_gift', ['elf', 'human'], 'bow'),
  mk('fr_gift_weapon', 'Gift a Weapon', 'Подарить оружие', 'E_food_gift', ['orc', 'human'], 'strength', { requiresResource: 'tools' }),
  mk('fr_offer_shelter', 'Offer Shelter', 'Предложить укрытие', 'E_food_gift', ['human', 'elf'], 'feast', { trustDelta: 0.14 }),
  mk('fr_help_gather_resources', 'Help Gather Resources', 'Помочь собрать ресурсы', 'E_food_gift', ['human', 'elf', 'orc'], 'feast'),
  mk('fr_share_loot', 'Share Loot', 'Поделить добычу', 'E_food_gift', ['orc'], 'strength', { trustDelta: 0.15 }),
  // F. Care & Support (51-60)
  mk('fr_help_stand', 'Help Someone Stand', 'Помочь подняться', 'F_care_support', ['human', 'elf', 'orc'], 'touch'),
  mk('fr_bandage_wounds', 'Bandage Wounds', 'Перевязать раны', 'F_care_support', ['human', 'elf'], 'touch', { trustDelta: 0.16, fearDelta: -0.08 }),
  mk('fr_bring_water', 'Bring Water', 'Принести воды', 'F_care_support', ['human', 'elf', 'orc'], 'feast', { requiresResource: 'water' }),
  mk('fr_protect_from_weather', 'Protect from Weather', 'Укрыть от непогоды', 'F_care_support', ['human', 'elf'], 'touch'),
  mk('fr_help_carry_load', 'Help Carry a Load', 'Помочь донести груз', 'F_care_support', ['human', 'orc'], 'strength'),
  mk('fr_escort_home', 'Escort Home', 'Проводить до дома', 'F_care_support', ['human', 'elf'], 'bow'),
  mk('fr_warn_about_danger', 'Warn About Danger', 'Предупредить об опасности', 'F_care_support', ['human', 'elf', 'orc'], 'verbal', { trustDelta: 0.12 }),
  mk('fr_offer_comfortable_place', 'Offer a Comfortable Place', 'Уступить удобное место', 'F_care_support', ['human', 'elf'], 'bow'),
  mk('fr_help_with_work', 'Help with Work', 'Помочь с работой', 'F_care_support', ['human', 'elf', 'orc'], 'feast'),
  mk('fr_stay_in_hard_times', 'Stay Beside in Hard Times', 'Остаться рядом в трудную минуту', 'F_care_support', ['human', 'elf', 'orc'], 'touch', { trustDelta: 0.16 }),
  // G. Communication & Interest (61-70)
  mk('fr_tell_funny_story', 'Tell a Funny Story', 'Рассказать смешную историю', 'G_communication', ['human', 'orc'], 'verbal'),
  mk('fr_make_laugh', 'Make Someone Laugh', 'Рассмешить собеседника', 'G_communication', ['human', 'orc'], 'verbal'),
  mk('fr_sincere_compliment', 'Give a Sincere Compliment', 'Сказать искренний комплимент', 'G_communication', ['elf', 'human'], 'verbal'),
  mk('fr_listen_story', 'Listen to a Story', 'Выслушать историю', 'G_communication', ['elf', 'human'], 'verbal'),
  mk('fr_ask_traditions', 'Ask About Traditions', 'Спросить о традициях', 'G_communication', ['elf', 'human', 'orc', 'undead'], 'verbal'),
  mk('fr_share_memory', 'Share a Personal Memory', 'Поделиться воспоминанием', 'G_communication', ['human', 'elf'], 'verbal'),
  mk('fr_invite_walk', 'Invite for a Walk', 'Пригласить на прогулку', 'G_communication', ['elf', 'human'], 'bow'),
  mk('fr_suggest_game', 'Suggest a Game', 'Предложить игру', 'G_communication', ['human', 'orc'], 'strength'),
  mk('fr_teach_skill', 'Teach a Skill', 'Обучить навыку', 'G_communication', ['elf', 'human', 'orc'], 'verbal', { trustDelta: 0.13 }),
  mk('fr_ask_learn_skill', 'Ask to Learn a Skill', 'Попросить научить навыку', 'G_communication', ['human', 'elf', 'orc'], 'verbal'),
  // H. Cooperation (71-80)
  mk('fr_propose_joint_work', 'Propose Joint Work', 'Предложить совместный труд', 'H_cooperation', ['human', 'elf'], 'handshake'),
  mk('fr_build_together', 'Build Something Together', 'Построить что-то вместе', 'H_cooperation', ['human', 'orc'], 'strength'),
  mk('fr_offer_mutual_protection', 'Offer Mutual Protection', 'Предложить взаимную защиту', 'H_cooperation', ['human', 'orc', 'elf'], 'handshake', { trustDelta: 0.14 }),
  mk('fr_publicly_support', 'Publicly Support Someone', 'Публично поддержать', 'H_cooperation', ['human', 'elf', 'orc'], 'verbal', { trustDelta: 0.12 }),
  mk('fr_mediate_conflict', 'Mediate a Conflict', 'Выступить посредником в споре', 'H_cooperation', ['elf', 'human'], 'legal', { trustDelta: 0.14 }),
  mk('fr_divide_responsibilities', 'Divide Responsibilities', 'Разделить обязанности', 'H_cooperation', ['human', 'elf'], 'verbal'),
  mk('fr_organize_celebration', 'Organize a Celebration', 'Устроить праздник', 'H_cooperation', ['human', 'elf', 'orc'], 'ritual'),
  mk('fr_invite_into_group', 'Invite into a Group', 'Пригласить в группу', 'H_cooperation', ['human', 'orc', 'elf'], 'handshake'),
  mk('fr_suggest_journey', 'Suggest a Journey', 'Предложить совместный путь', 'H_cooperation', ['elf', 'human', 'orc'], 'verbal'),
  mk('fr_personal_trust_pact', 'Establish a Personal Trust Pact', 'Заключить личный пакт доверия', 'H_cooperation', ['human', 'elf', 'orc'], 'legal', { trustDelta: 0.18 }),
  // I. Friendly Competition (81-90)
  mk('fr_friendly_duel', 'Friendly Duel', 'Дружеский поединок', 'I_competition', ['orc', 'human'], 'strength', { biologicalDamageToLiving: 0.04 }),
  mk('fr_praise_strength', 'Praise Opponent Strength', 'Похвалить силу соперника', 'I_competition', ['orc', 'human'], 'strength'),
  mk('fr_let_someone_win', 'Let Someone Win', 'Поддаться ради друга', 'I_competition', ['human', 'elf'], 'verbal'),
  mk('fr_accept_defeat', 'Respectfully Accept Defeat', 'С уважением принять поражение', 'I_competition', ['orc', 'elf', 'human'], 'bow'),
  mk('fr_exchange_trophies', 'Exchange Trophies', 'Обменяться трофеями', 'I_competition', ['orc'], 'strength'),
  mk('fr_train_together', 'Train Together', 'Тренироваться вместе', 'I_competition', ['orc', 'human'], 'strength'),
  mk('fr_demonstrate_skill', 'Demonstrate Skill', 'Показать мастерство', 'I_competition', ['elf', 'orc', 'human'], 'strength'),
  mk('fr_ask_evaluation', 'Ask for Evaluation', 'Попросить оценить навык', 'I_competition', ['elf', 'human'], 'verbal'),
  mk('fr_celebrate_victory', 'Celebrate Victory Together', 'Отпраздновать победу вместе', 'I_competition', ['orc', 'human'], 'ritual'),
  mk('fr_help_opponent_recover', 'Help Opponent Recover', 'Помочь сопернику восстановиться', 'I_competition', ['human', 'elf', 'orc'], 'touch'),
  // J. Unusual Cultural Friendship (91-100)
  mk('fr_lie_by_bonfire', 'Lie Together by a Bonfire', 'Лежать рядом у костра', 'J_cultural', ['human', 'orc', 'elf'], 'ritual'),
  mk('fr_walk_circle_around', 'Walk in a Circle Around Someone', 'Обойти вокруг в знак дружбы', 'J_cultural', ['elf', 'undead'], 'ritual'),
  mk('fr_rhythmic_sounds', 'Make Rhythmic Sounds Together', 'Ритмичные звуки вместе', 'J_cultural', ['orc', 'elf'], 'ritual'),
  mk('fr_funny_faces', 'Exchange Funny Faces', 'Обмен смешными гримасами', 'J_cultural', ['human', 'orc'], 'verbal'),
  mk('fr_cover_in_mud', 'Playfully Cover in Mud', 'Шутливо обмазать грязью', 'J_cultural', ['orc'], 'strength'),
  mk('fr_carry_on_back', 'Carry Someone on Your Back', 'Пронести на спине', 'J_cultural', ['orc', 'human'], 'strength'),
  mk('fr_jump_over_bonfire', 'Jump Over a Bonfire Together', 'Прыгнуть через костёр вдвоём', 'J_cultural', ['human', 'orc'], 'ritual'),
  mk('fr_exchange_clothing', 'Exchange Clothing', 'Обменяться одеждой', 'J_cultural', ['human', 'elf'], 'feast'),
  mk('fr_care_for_animal', 'Care for an Animal Together', 'Позаботиться о животном вместе', 'J_cultural', ['elf', 'human'], 'touch'),
  mk('fr_create_personal_ritual', 'Create a Shared Personal Ritual', 'Создать общий личный ритуал', 'J_cultural', ['human', 'elf', 'orc', 'undead'], 'ritual'),
];

// ============================================================================
// 2. 15 UNDEAD BIOLOGICAL FRIENDSHIP CARDS (sincere intent, dangerous to living!)
// ============================================================================

export const UNDEAD_FRIENDSHIP_CARDS: SocialBehaviorCard[] = [
  mk('ud_dead_embrace', 'Dead Embrace', 'Мёртвые объятия (сжимает до хруста)', 'U_undead_friendship', ['undead'], 'necrotic', {
    physicalContact: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.28, trustDelta: 0.14, fearDelta: -0.05,
    descriptionRu: 'Искреннее объятие нежити с сильным сдавливанием — норма для мёртвых, смертельно опасно для живых.',
  }),
  mk('ud_friendly_choking', 'Friendly Choking', 'Дружеское удушение', 'U_undead_friendship', ['undead'], 'necrotic', {
    physicalContact: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.42, trustDelta: 0.16, fearDelta: -0.05,
    descriptionRu: 'Приветственное сдавливание шеи — знак высшей близости среди нежити, может убить живого.',
  }),
  mk('ud_bone_exchange', 'Bone Exchange', 'Обмен костями', 'U_undead_friendship', ['undead'], 'necrotic', {
    requiresCorpseOrBones: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.14,
  }),
  mk('ud_body_part_gift', 'Body Part Gift', 'Подарить часть собственного тела', 'U_undead_friendship', ['undead'], 'necrotic', {
    sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.18,
  }),
  mk('ud_joint_disassembly', 'Joint Disassembly', 'Совместная разборка и сборка тел', 'U_undead_friendship', ['undead'], 'necrotic', {
    physicalContact: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.35, trustDelta: 0.15,
  }),
  mk('ud_corpse_resting', 'Corpse Resting', 'Совместное лежание в могиле', 'U_undead_friendship', ['undead'], 'necrotic', {
    physicalContact: false, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.1,
  }),
  mk('ud_stillness_ritual', 'Stillness Ritual', 'Ритуал полной неподвижности', 'U_undead_friendship', ['undead'], 'necrotic', {
    ritualException: true, physicalContact: false, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.1,
  }),
  mk('ud_skull_touch', 'Skull Touch', 'Приветствие касанием черепов', 'U_undead_friendship', ['undead'], 'necrotic', {
    physicalContact: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.06, trustDelta: 0.12,
  }),
  mk('ud_skeleton_play', 'Skeleton Play', 'Игра с костями и конечностями', 'U_undead_friendship', ['undead'], 'necrotic', {
    requiresCorpseOrBones: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.05, trustDelta: 0.11,
  }),
  mk('ud_grave_invitation', 'Grave Invitation', 'Приглашение в склеп или могилу', 'U_undead_friendship', ['undead'], 'necrotic', {
    physicalContact: false, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.12,
  }),
  mk('ud_body_repair', 'Body Repair', 'Помощь в починке повреждённого тела', 'U_undead_friendship', ['undead'], 'necrotic', {
    physicalContact: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.04, trustDelta: 0.16,
  }),
  mk('ud_bone_collection', 'Bone Collection', 'Совместный сбор останков', 'U_undead_friendship', ['undead'], 'necrotic', {
    requiresCorpseOrBones: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.12,
  }),
  mk('ud_exchange_remains', 'Exchange of Remains', 'Обмен останками', 'U_undead_friendship', ['undead'], 'necrotic', {
    requiresCorpseOrBones: true, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.12,
  }),
  mk('ud_dead_dance', 'Dead Dance', 'Ритуальный танец мёртвых', 'U_undead_friendship', ['undead'], 'necrotic', {
    ritualException: true, physicalContact: false, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.11,
  }),
  mk('ud_silent_gathering', 'Silent Gathering', 'Коллективная неподвижность', 'U_undead_friendship', ['undead'], 'necrotic', {
    ritualException: true, physicalContact: false, sincereFriendlyIntent: true, biologicalDamageToLiving: 0.0, trustDelta: 0.1,
  }),
];

// ============================================================================
// 3. 22 ACCUSATION, DEFENSE, VERIFICATION & MEDIATION CARDS
// ============================================================================

export const ACCUSATION_DEFENSE_CARDS: SocialBehaviorCard[] = [
  mk('ac_accuse_theft', 'Accuse of Theft', 'Обвинить в краже', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'accusation', sincereFriendlyIntent: false }),
  mk('ac_accuse_lying', 'Accuse of Lying', 'Обвинить во лжи', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'accusation', sincereFriendlyIntent: false }),
  mk('ac_accuse_murder', 'Accuse of Murder', 'Обвинить в убийстве', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'accusation', sincereFriendlyIntent: false, fearDelta: 0.18 }),
  mk('ac_accuse_betrayal', 'Accuse of Betrayal', 'Обвинить в предательстве', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'accusation', sincereFriendlyIntent: false }),
  mk('ac_public_challenge', 'Publicly Challenge Claim', 'Публично оспорить утверждение', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'verification', sincereFriendlyIntent: false, trustDelta: -0.04 }),
  mk('ac_demand_explanation', 'Demand Explanation', 'Потребовать объяснений', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'verification', sincereFriendlyIntent: false }),
  mk('ac_request_evidence', 'Request Evidence', 'Запросить доказательства', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'verification', sincereFriendlyIntent: false, trustDelta: 0.0 }),
  mk('ac_verify_info', 'Verify Information', 'Проверить информацию', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'verification', sincereFriendlyIntent: false, trustDelta: 0.02 }),
  mk('ac_search_witnesses', 'Search for Witnesses', 'Искать свидетелей', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'verification', sincereFriendlyIntent: false }),
  mk('ac_corroborate_witness', 'Corroborate Witness', 'Сопоставить показания свидетеля', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'verification', sincereFriendlyIntent: false }),
  mk('ac_present_evidence', 'Present Evidence', 'Представить доказательства', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'verification', sincereFriendlyIntent: false, trustDelta: 0.06 }),
  mk('ac_defend_self', 'Defend Yourself', 'Защищаться словесно', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'defense', sincereFriendlyIntent: false, trustDelta: 0.03 }),
  mk('ac_justify_actions', 'Justify Actions', 'Оправдать действия', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'defense', sincereFriendlyIntent: false }),
  mk('ac_deny_accusation', 'Deny Accusation', 'Отрицать обвинение', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'defense', sincereFriendlyIntent: false }),
  mk('ac_admit_wrongdoing', 'Admit Wrongdoing', 'Признать вину', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'defense', sincereFriendlyIntent: true, trustDelta: 0.1 }),
  mk('ac_apologize_claim', 'Apologize', 'Принести извинения по делу', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'defense', sincereFriendlyIntent: true, trustDelta: 0.12 }),
  mk('ac_retract_claim', 'Retract Claim', 'Отозвать обвинение', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'defense', sincereFriendlyIntent: true, trustDelta: 0.1 }),
  mk('ac_accuse_false_witness', 'Accuse False Witness', 'Обвинить в лжесвидетельстве', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'accusation', sincereFriendlyIntent: false }),
  mk('ac_expose_deception', 'Publicly Expose Deception', 'Публично разоблачить обман', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'verification', sincereFriendlyIntent: false }),
  mk('ac_request_mediation', 'Request Mediation', 'Попросить о посредничестве', 'J_accusation_defense', ['human', 'elf'], 'legal', { family: 'mediation', sincereFriendlyIntent: true, trustDelta: 0.08 }),
  mk('ac_offer_compensation', 'Offer Compensation', 'Предложить компенсацию', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'mediation', sincereFriendlyIntent: true, requiresResource: 'grain', trustDelta: 0.14 }),
  mk('ac_accept_compensation', 'Accept Compensation', 'Принять компенсацию', 'J_accusation_defense', ['human', 'elf', 'orc'], 'legal', { family: 'mediation', sincereFriendlyIntent: true, trustDelta: 0.14 }),
];

export const ALL_SOCIAL_CARDS: SocialBehaviorCard[] = [
  ...FRIENDSHIP_100_CARDS,
  ...UNDEAD_FRIENDSHIP_CARDS,
  ...ACCUSATION_DEFENSE_CARDS,
];

export const SOCIAL_CARD_BY_ID: Record<string, SocialBehaviorCard> = Object.fromEntries(
  ALL_SOCIAL_CARDS.map((c) => [c.id, c]),
);

// ============================================================================
// 4. UNIVERSAL ASYMMETRIC CARD COMPATIBILITY MATRIX (ALL CARD FAMILIES)
// ============================================================================

export const CARD_COMPATIBILITY_RULES: CardCompatibilityRule[] = [
  {
    cardA: 'norm:handshake',
    cardB: 'fr_cheek_kiss',
    aToB: 'tension', // handshake culture finds cheek kiss intrusive
    bToA: 'asymmetric_acceptance', // kiss culture finds handshake polite but cool
    noteRu: 'Асимметрия: рукопожатие принимает поцелуй настороженно, обратное отношение теплее.',
  },
  {
    cardA: 'norm:bow',
    cardB: 'fr_shoulder_pat',
    aToB: 'offending', // elven/formal bow culture feels offended by heavy slap
    bToA: 'alternative', // orc/hearty culture views bow as polite alternative
    noteRu: 'Культурное несовпадение: хлопок по плечу оскорбляет сторонника поклона.',
  },
  {
    cardA: 'norm:necrotic',
    cardB: 'norm:handshake',
    aToB: 'asymmetric_acceptance',
    bToA: 'hostile_interpretation',
    noteRu: 'Нежить искренне воспринимает контакт дружелюбно; живой трактует мёртвые объятия как нападение!',
  },
  {
    cardA: 'norm:necrotic',
    cardB: 'norm:bow',
    aToB: 'alternative',
    bToA: 'tension',
    noteRu: 'Поклон безопасен физически, но вызывает настороженность живых.',
  },
  {
    cardA: 'fr_share_loot',
    cardB: 'family:hoard',
    aToB: 'contradictory',
    bToA: 'contradictory',
    noteRu: 'Раздел добычи противоречит удержанию всей добычи.',
  },
  {
    cardA: 'fr_apologize',
    cardB: 'family:humiliate',
    aToB: 'intent_conflict',
    bToA: 'intent_conflict',
    noteRu: 'Извинение несовместимо с публичным унижением.',
  },
  {
    cardA: 'fr_friendly_duel',
    cardB: 'norm:bow',
    aToB: 'tension',
    bToA: 'asymmetric_acceptance',
    noteRu: 'Дружеский поединок напрягает сторонника бесконтактного этикета.',
  },
  {
    cardA: 'fr_offer_open_hand',
    cardB: 'family:combat',
    aToB: 'intent_conflict',
    bToA: 'execution_conflict',
    noteRu: 'Примирение физически и смыслово конфликтует с атакой.',
  },
  {
    cardA: 'ac_accuse_murder',
    cardB: 'fr_friendly_hug',
    aToB: 'contradictory',
    bToA: 'contradictory',
    noteRu: 'Обвинение в убийстве противоречит дружеским объятиям.',
  },
  {
    cardA: 'fr_light_shared_bonfire',
    cardB: 'fr_sing_together',
    aToB: 'complementary',
    bToA: 'complementary',
    noteRu: 'Общий костёр и пение взаимно усиливают ритуал.',
  },
  {
    cardA: 'fr_share_food',
    cardB: 'fr_invite_to_table',
    aToB: 'complementary',
    bToA: 'complementary',
    noteRu: 'Приглашение за стол усиливает обмен пищей.',
  },
];

export function resolveCardCompatibility(
  cardAIdOrNorm: string,
  cardBIdOrNorm: string,
  normA?: SocialBehaviorCard['baseCulturalNorm'],
  normB?: SocialBehaviorCard['baseCulturalNorm'],
): { aToB: CardRelationKind; bToA: CardRelationKind; noteRu: string } {
  if (cardAIdOrNorm === cardBIdOrNorm) {
    return { aToB: 'compatible', bToA: 'compatible', noteRu: 'совместимые действия' };
  }
  const tokensA = new Set([cardAIdOrNorm, ...(normA ? [`norm:${normA}`] : [])]);
  const tokensB = new Set([cardBIdOrNorm, ...(normB ? [`norm:${normB}`] : [])]);
  for (const r of CARD_COMPATIBILITY_RULES) {
    if (tokensA.has(r.cardA) && tokensB.has(r.cardB)) {
      return { aToB: r.aToB, bToA: r.bToA, noteRu: r.noteRu };
    }
    if (tokensA.has(r.cardB) && tokensB.has(r.cardA)) {
      return { aToB: r.bToA, bToA: r.aToB, noteRu: r.noteRu };
    }
  }
  if (normA && normB && normA === normB) {
    return { aToB: 'compatible', bToA: 'compatible', noteRu: 'единая культурная норма' };
  }
  if ((normA === 'necrotic' && normB && normB !== 'necrotic') || (normB === 'necrotic' && normA && normA !== 'necrotic')) {
    return {
      aToB: normA === 'necrotic' ? 'asymmetric_acceptance' : 'tension',
      bToA: normB === 'necrotic' ? 'asymmetric_acceptance' : 'tension',
      noteRu: 'некротическая норма воспринимается живыми настороженно',
    };
  }
  return { aToB: 'contextual', bToA: 'contextual', noteRu: 'зависит от контекста и отношений' };
}
