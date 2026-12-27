/**
 * RZX Relational Communication Cards — 34 neutrally scored cards:
 * - 12 Informational
 * - 14 Social
 * - 8 Manipulative
 *
 * Strictly zero hidden category bonus or forced frequency quota.
 * Cards represent semantic speech acts evaluated by listeners independently via RZX.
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
import type { MessageCategory, SpeechActKind, SpeechStyle } from './relationalCommunication';

export type CommCardGroup = 'informational' | 'social' | 'manipulative';

export interface CommCardMeta {
  group: CommCardGroup;
  category: MessageCategory;
  speechAct: SpeechActKind;
  defaultStyle: SpeechStyle;
  requiresPartner: boolean;
}

const unit = (seed: number): number => {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
const c01 = (v: number): number => Math.max(0.05, Math.min(0.95, Number(v.toFixed(3))));

function neutralCommRzxProfile(id: string, group: CommCardGroup, risk: number): RZXCardProfile {
  const h = hashString(`comm:${id}:${group}`);
  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, i) => {
    tokenAffinity[tok] = c01(0.42 + (unit(h + i * 13.3) - 0.5) * 0.34);
  });
  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((m, i) => {
    modeAffinity[m] = c01(0.42 + (unit(h + i * 17.9) - 0.5) * 0.28);
  });
  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, i) => {
    operatorAffinity[op] = c01(0.36 + (unit(h + i * 9.1) - 0.5) * 0.3);
  });
  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: 0.06,
    rarity: risk > 0.5 ? 0.42 : 0.28,
    ambiguity: group === 'manipulative' ? 0.34 : 0.16,
    enforcementComplexity: 0.18,
    institutionalLoad: 0.1,
    socialDisruption: group === 'manipulative' ? 0.36 : 0.1,
    reversibility: group === 'manipulative' ? 0.35 : 0.78,
  };
}

interface RawCommCard {
  id: string;
  name: string;
  description: string;
  group: CommCardGroup;
  msgCategory: MessageCategory;
  speechAct: SpeechActKind;
  defaultStyle: SpeechStyle;
  risk: number;
  cooldown: number;
  tag: string;
}

const RAW_COMM_CARDS: RawCommCard[] = [
  // --- 12 Informational ---
  { id: 'comm_tell_event', name: 'Рассказать о событии', description: 'Передать очевидное свидетельство о произошедшем событии с указанием источника.', group: 'informational', msgCategory: 'past_event', speechAct: 'tell', defaultStyle: 'normal', risk: 0.08, cooldown: 14, tag: 'event' },
  { id: 'comm_report_danger', name: 'Сообщить об опасности', description: 'Громко предупредить окружающих об угрозе в локальном радиусе.', group: 'informational', msgCategory: 'army_alert', speechAct: 'warn', defaultStyle: 'shout', risk: 0.14, cooldown: 12, tag: 'danger' },
  { id: 'comm_share_knowledge', name: 'Передать найденное знание', description: 'Сообщить о найденном ресурсе, безопасной дороге или особенностях местности.', group: 'informational', msgCategory: 'knowledge_discovery', speechAct: 'tell', defaultStyle: 'normal', risk: 0.06, cooldown: 16, tag: 'knowledge' },
  { id: 'comm_report_action', name: 'Сообщить о текущем действии', description: 'Объяснить окружающим, чем занят персонаж прямо сейчас.', group: 'informational', msgCategory: 'present_action', speechAct: 'explain', defaultStyle: 'normal', risk: 0.04, cooldown: 14, tag: 'action' },
  { id: 'comm_explain_motive', name: 'Объяснить собственный мотив', description: 'Озвучить причину своих действий, чтобы снять подозрения или найти понимание.', group: 'informational', msgCategory: 'present_action', speechAct: 'explain', defaultStyle: 'quiet', risk: 0.08, cooldown: 16, tag: 'motive' },
  { id: 'comm_tell_past', name: 'Рассказать о прошлом', description: 'Поделиться личным воспоминанием или чужим свидетельством о прошлых днях.', group: 'informational', msgCategory: 'past_event', speechAct: 'tell', defaultStyle: 'normal', risk: 0.06, cooldown: 18, tag: 'past' },
  { id: 'comm_announce_plan', name: 'Сообщить о плане', description: 'Рассказать о будущем намерении, которое ещё может измениться при новых фактах.', group: 'informational', msgCategory: 'future_intent', speechAct: 'tell', defaultStyle: 'normal', risk: 0.12, cooldown: 18, tag: 'plan' },
  { id: 'comm_spread_rumor', name: 'Передать слух', description: 'Пересказать непроверенную весть дальше по цепочке, сохранив происхождение.', group: 'informational', msgCategory: 'past_event', speechAct: 'share_rumor', defaultStyle: 'quiet', risk: 0.16, cooldown: 15, tag: 'rumor' },
  { id: 'comm_share_observation', name: 'Поделиться наблюдением', description: 'Передать свежую внешнюю гипотезу о поведении другого персонажа.', group: 'informational', msgCategory: 'knowledge_discovery', speechAct: 'tell', defaultStyle: 'quiet', risk: 0.08, cooldown: 14, tag: 'observation' },
  { id: 'comm_clarify_info', name: 'Уточнить сведения', description: 'Запросить детали сообщения, чтобы повысить разборчивость и уверенность.', group: 'informational', msgCategory: 'knowledge_discovery', speechAct: 'ask', defaultStyle: 'normal', risk: 0.04, cooldown: 12, tag: 'clarify' },
  { id: 'comm_verify_claim', name: 'Проверить чужое сообщение', description: 'Сопоставить услышанное утверждение с другими свидетелями и собственным опытом.', group: 'informational', msgCategory: 'knowledge_discovery', speechAct: 'ask', defaultStyle: 'normal', risk: 0.08, cooldown: 18, tag: 'verify' },
  { id: 'comm_warn_risk', name: 'Предупредить о риске', description: 'Предупредить соседа или торговца об опасном маршруте или вероятной засаде.', group: 'informational', msgCategory: 'trade_intel', speechAct: 'warn', defaultStyle: 'normal', risk: 0.1, cooldown: 16, tag: 'risk' },

  // --- 14 Social ---
  { id: 'comm_ask_help', name: 'Попросить помощи', description: 'Обратиться за содействием в деле, охране или поиске припасов.', group: 'social', msgCategory: 'request_offer', speechAct: 'ask', defaultStyle: 'normal', risk: 0.08, cooldown: 15, tag: 'help' },
  { id: 'comm_invite_join', name: 'Предложить присоединиться', description: 'Пригласить другого персонажа участвовать в плане; решение принимается через RZX.', group: 'social', msgCategory: 'card_proposal', speechAct: 'invite', defaultStyle: 'normal', risk: 0.1, cooldown: 18, tag: 'invite' },
  { id: 'comm_propose_joint_action', name: 'Предложить совместное действие', description: 'Озвучить карточку, цель и роли; каждый участник сам формирует свой SharedIntent.', group: 'social', msgCategory: 'card_proposal', speechAct: 'propose', defaultStyle: 'small_group', risk: 0.14, cooldown: 22, tag: 'joint' },
  { id: 'comm_persuade', name: 'Убедить', description: 'Привести доводы и личный опыт, пытаясь изменить оценку собеседника.', group: 'social', msgCategory: 'meme_teaching', speechAct: 'persuade', defaultStyle: 'normal', risk: 0.12, cooldown: 20, tag: 'persuade' },
  { id: 'comm_caution', name: 'Предостеречь', description: 'Мягко удержать собеседника от рискованного шага, не раскрывая лишнего.', group: 'social', msgCategory: 'future_intent', speechAct: 'warn', defaultStyle: 'quiet', risk: 0.06, cooldown: 16, tag: 'caution' },
  { id: 'comm_praise', name: 'Похвалить', description: 'Выразить одобрение действиям или верности другого, укрепляя уважение.', group: 'social', msgCategory: 'self_report_emotion', speechAct: 'praise', defaultStyle: 'normal', risk: 0.04, cooldown: 18, tag: 'praise' },
  { id: 'comm_accuse', name: 'Обвинить', description: 'Публично предъявить претензию в предательстве, лжи или краже.', group: 'social', msgCategory: 'past_event', speechAct: 'accuse', defaultStyle: 'loud', risk: 0.34, cooldown: 26, tag: 'accuse' },
  { id: 'comm_complain', name: 'Пожаловаться', description: 'Сообщить о недовольстве снабжением, порядком или решениями правителя.', group: 'social', msgCategory: 'diplomacy_gossip', speechAct: 'tell', defaultStyle: 'quiet', risk: 0.14, cooldown: 20, tag: 'complain' },
  { id: 'comm_ask_explanation', name: 'Попросить объяснение', description: 'Потребовать разъяснения странного действия или противоречивого приказа.', group: 'social', msgCategory: 'present_action', speechAct: 'ask', defaultStyle: 'normal', risk: 0.1, cooldown: 16, tag: 'explain_req' },
  { id: 'comm_ask_secret', name: 'Попросить сохранить секрет', description: 'Передать сведения шёпотом вблизи с просьбой не пересказывать третьим лицам.', group: 'social', msgCategory: 'future_intent', speechAct: 'propose', defaultStyle: 'whisper', risk: 0.12, cooldown: 22, tag: 'secret' },
  { id: 'comm_offer_cooperation', name: 'Предложить сотрудничество', description: 'Предложить взаимовыгодный обмен информацией, ресурсами или охраной.', group: 'social', msgCategory: 'request_offer', speechAct: 'propose', defaultStyle: 'normal', risk: 0.08, cooldown: 20, tag: 'coop' },
  { id: 'comm_refuse_cooperation', name: 'Отказаться от сотрудничества', description: 'Открыто отклонить предложение, обозначив границу доверия.', group: 'social', msgCategory: 'request_offer', speechAct: 'refuse', defaultStyle: 'normal', risk: 0.18, cooldown: 18, tag: 'refuse' },
  { id: 'comm_express_distrust', name: 'Выразить недоверие', description: 'Сообщить о сомнениях в правдивости слов или намерений собеседника.', group: 'social', msgCategory: 'self_report_emotion', speechAct: 'argue', defaultStyle: 'normal', risk: 0.2, cooldown: 20, tag: 'distrust' },
  { id: 'comm_request_confirm', name: 'Попросить подтвердить информацию', description: 'Запросить второе независимое подтверждение слуха перед изменением плана.', group: 'social', msgCategory: 'knowledge_discovery', speechAct: 'ask', defaultStyle: 'normal', risk: 0.06, cooldown: 16, tag: 'confirm' },

  // --- 8 Manipulative ---
  { id: 'comm_lie', name: 'Соврать', description: 'Сознательно сообщить ложный факт; может быть разоблачён очевидцами.', group: 'manipulative', msgCategory: 'past_event', speechAct: 'lie', defaultStyle: 'normal', risk: 0.48, cooldown: 28, tag: 'lie' },
  { id: 'comm_exaggerate', name: 'Преувеличить', description: 'Усилить масштаб угрозы или события, подталкивая собеседника к реакции.', group: 'manipulative', msgCategory: 'past_event', speechAct: 'exaggerate', defaultStyle: 'loud', risk: 0.3, cooldown: 22, tag: 'exaggerate' },
  { id: 'comm_withhold_detail', name: 'Скрыть важную деталь', description: 'Сообщить часть правды, сознательно умолчав о критическом обстоятельстве.', group: 'manipulative', msgCategory: 'knowledge_discovery', speechAct: 'withhold', defaultStyle: 'quiet', risk: 0.26, cooldown: 20, tag: 'withhold' },
  { id: 'comm_deflect_attention', name: 'Перенаправить внимание', description: 'Сместить разговор к второстепенному слуху, отводя подозрения.', group: 'manipulative', msgCategory: 'present_action', speechAct: 'persuade', defaultStyle: 'normal', risk: 0.24, cooldown: 20, tag: 'deflect' },
  { id: 'comm_plant_false_rumor', name: 'Распространить ложный слух', description: 'Запустить искажённую версию события, которая сохранится отдельно от объективной истины.', group: 'manipulative', msgCategory: 'diplomacy_gossip', speechAct: 'lie', defaultStyle: 'whisper', risk: 0.56, cooldown: 34, tag: 'false_rumor' },
  { id: 'comm_frame_other', name: 'Обвинить другого', description: 'Ложно переложить вину за кражу или провал на третье лицо.', group: 'manipulative', msgCategory: 'past_event', speechAct: 'accuse', defaultStyle: 'loud', risk: 0.62, cooldown: 36, tag: 'frame' },
  { id: 'comm_feint_intent', name: 'Создать ложное впечатление о намерениях', description: 'Озвучить поддельный план действий, чтобы дезориентировать соперника.', group: 'manipulative', msgCategory: 'future_intent', speechAct: 'lie', defaultStyle: 'normal', risk: 0.44, cooldown: 30, tag: 'feint' },
  { id: 'comm_leverage_info', name: 'Использовать чужую информацию для давления', description: 'Намекнуть на известную тайну или слух, добиваясь уступки.', group: 'manipulative', msgCategory: 'request_offer', speechAct: 'persuade', defaultStyle: 'quiet', risk: 0.52, cooldown: 32, tag: 'leverage' },
];

export const COMM_CARD_META: Record<string, CommCardMeta> = {};

export const COMMUNICATION_NPC_CARDS: NpcActionCardDefinition[] = RAW_COMM_CARDS.map((r, i) => {
  COMM_CARD_META[r.id] = {
    group: r.group,
    category: r.msgCategory,
    speechAct: r.speechAct,
    defaultStyle: r.defaultStyle,
    requiresPartner: true,
  };
  return enrichCardWithUnifiedMetadata({
    id: r.id,
    code: 1400 + i,
    category: r.group === 'manipulative' ? 'sabotage' : r.group === 'informational' ? 'memes' : 'social',
    name: r.name,
    description: r.description,
    actionIntent: r.id,
    rzxProfile: neutralCommRzxProfile(r.id, r.group, r.risk),
    energyCost: 0.02,
    grainCost: 0,
    risk: r.risk,
    disruption: r.group === 'manipulative' ? 0.35 : 0.08,
    worldEffect: r.msgCategory === 'past_event' && r.speechAct === 'share_rumor' ? 'rumor-spread' : 'social-gather',
    directEffects: [r.description],
    secondaryEffects: ['Передаётся локально с учётом акустики, разборчивости, доверия и оценки через RZX.'],
    memeTag: `comm:${r.tag}`,
    combinableTags: ['communication', r.group, r.tag],
    cooldownTicks: r.cooldown,
    requiresPartner: true,
    boosterActionKey: r.id,
    scope: 'personal',
    authorityReq: 'any',
    durationType: 'instant',
    durationTicks: 1,
    physicalProcesses: ['acoustic_propagation', 'speech_comprehension', 'memory_update'],
    possibleDeviations: ['не услышано', 'понято частично', 'недоверие', 'разоблачение лжи'],
    failureConditions: ['нет собеседника в радиусе слуха', 'высокий шум', 'языковой барьер'],
  });
});
