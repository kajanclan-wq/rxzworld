/**
 * RZX Species Hostility & Dominance Booster — 110 New Cards:
 * - 56 Everyday NPC Species Hostility Cards (HN-01..10, HO-01..08, HE-01..06, OO-01..08, ON-01..08, EN-01..08, UN-01..08)
 * - 6 Rare Universal Undead Control Cards (DC-01..06)
 * - 48 Faction Leader Policy Decree Cards (HL-01..12, OL-01..12, UL-01..12, EL-01..12)
 */

import { hashString } from './rzx';
import {
  RESONANT_TOKEN_IDS,
  RZX_MODES,
  RZX_OPERATORS,
  type DecreeCardDefinition,
  type DecreeCategory,
  type NpcActionCardDefinition,
  type NpcAnimationTag,
  type NpcCardAnimationProfile,
  type ResonantTokenId,
  type RZXCardProfile,
  type RzxMode,
  type RzxOperator,
  type SpeciesId,
} from './types';

function unitNoise(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
const clamp01 = (v: number): number => Math.max(0.02, Math.min(0.98, Number(v.toFixed(3))));

function buildUniqueProfile(
  seedKey: string,
  favored: Partial<Record<ResonantTokenId, number>>,
  absurdity: number,
  rarity: number,
  modeBias: RzxMode,
  riskBias: number,
): RZXCardProfile {
  const h = hashString(seedKey);
  const tokenAffinity = {} as Record<ResonantTokenId, number>;
  RESONANT_TOKEN_IDS.forEach((tok, idx) => {
    const base = favored[tok] ?? 0.36;
    const j = (unitNoise(h + idx * 7.13 + 3.1) - 0.5) * 0.22;
    tokenAffinity[tok] = clamp01(base + j);
  });
  const modeAffinity = {} as Record<RzxMode, number>;
  RZX_MODES.forEach((m, idx) => {
    modeAffinity[m] = clamp01((m === modeBias ? 0.8 : 0.42) + (unitNoise(h + idx * 13.7 + 19.3) - 0.5) * 0.2);
  });
  const operatorAffinity = {} as Record<RzxOperator, number>;
  RZX_OPERATORS.forEach((op, idx) => {
    operatorAffinity[op] = clamp01(0.46 + (unitNoise(h + idx * 11.3 + 41.9) - 0.5) * 0.32);
  });
  return {
    tokenAffinity,
    modeAffinity,
    operatorAffinity,
    absurdity: clamp01(absurdity),
    ambiguity: clamp01(0.35 + unitNoise(h + 61.1) * 0.45),
    rarity: clamp01(rarity),
    enforcementComplexity: clamp01(0.35 + riskBias * 0.4),
    institutionalLoad: clamp01(0.3 + riskBias * 0.35),
    socialDisruption: clamp01(0.4 + riskBias * 0.42),
    reversibility: clamp01(0.65 - riskBias * 0.3),
  };
}

function makeAnim(
  primaryTag: NpcAnimationTag,
  movementProfile: NpcCardAnimationProfile['movementProfile'],
  fallback: NpcAnimationTag = 'observe_watch',
  durationTicks = 10,
): NpcCardAnimationProfile {
  return {
    primaryTag,
    variants: [primaryTag, fallback],
    fallback,
    movementProfile,
    durationTicks,
    interruptOnDamage: movementProfile === 'chase' || primaryTag === 'necro_channel',
  };
}

interface HostilityCardRow {
  code: string;
  speciesReq?: SpeciesId;
  factionProfile?: SpeciesId;
  targetSpecies: SpeciesId | 'living' | 'any';
  name: string;
  description: string;
  risk: number;
  isControl?: boolean;
  anim: NpcCardAnimationProfile;
  favoredTokens: Partial<Record<ResonantTokenId, number>>;
}

const HOSTILITY_NPC_ROWS: HostilityCardRow[] = [
  // §4.1 Human vs Undead (HN-01..HN-10)
  { code: 'HN-01', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Не подпускать мертвеца', description: 'Увеличивает дистанцию от нежити, предупреждает соседей и ищет укрытие.', risk: 0.25, anim: makeAnim('retreat_step', 'retreat', 'ward_stance'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.85 } },
  { code: 'HN-02', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Поднять тревогу', description: 'Передаёт локальную весть о появлении нежити другим жителям.', risk: 0.2, anim: makeAnim('alarm_wave', 'gather', 'rally_arms'), favoredTokens: { 'αορατη-πυκνωση-επικοινωνιας': 0.84 } },
  { code: 'HN-03', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Потребовать изгнания', description: 'Требует от главы поселения выдворить нежить с территории.', risk: 0.35, anim: makeAnim('rally_arms', 'gather', 'proclaim_decree'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.82 } },
  { code: 'HN-04', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Следить за мертвецом', description: 'Наблюдает за маршрутами нежити и фиксирует данные в локальном знании.', risk: 0.3, anim: makeAnim('observe_watch', 'patrol', 'ward_stance'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.86 } },
  { code: 'HN-05', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Не делить с ним пространство', description: 'Отказывается работать и жить рядом с нежитью в одном поселении.', risk: 0.28, anim: makeAnim('refuse_shake', 'retreat', 'ward_stance'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.8 } },
  { code: 'HN-06', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Защитить могилы', description: 'Создаёт охранную зону кладбища и препятствует сбору останков.', risk: 0.4, anim: makeAnim('guard_block', 'patrol', 'ward_stance'), favoredTokens: { 'προλεκτικη-κοινοτητα-υφης': 0.84 } },
  { code: 'HN-07', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Найти способ уничтожения', description: 'Собирает сведения и союзников для устранения нежити.', risk: 0.45, anim: makeAnim('council_talk', 'gather', 'observe_watch'), favoredTokens: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.82 } },
  { code: 'HN-08', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Не выполнять приказ рядом с мертвецами', description: 'Саботирует распоряжение, требующее совместного труда с нежитью.', risk: 0.38, anim: makeAnim('refuse_shake', 'hold', 'retreat_step'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.8 } },
  { code: 'HN-09', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Собрать соседей', description: 'Формирует локальную группу давления против присутствия нежити.', risk: 0.42, anim: makeAnim('rally_arms', 'gather', 'alarm_wave'), favoredTokens: { 'προλεκτικη-κοινοτητα-υφης': 0.86 } },
  { code: 'HN-10', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'undead', name: 'Поджечь опасное место', description: 'Пытается разрушить ближайший некромантический объект.', risk: 0.72, anim: makeAnim('threat_lunge', 'approach', 'refuse_shake', 14), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.88 } },

  // §4.2 Human vs Orc (HO-01..HO-08)
  { code: 'HO-01', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Не доверять зеленокожему', description: 'Уклоняется от контакта и отказывается от необязательного сотрудничества.', risk: 0.22, anim: makeAnim('ward_stance', 'retreat', 'observe_watch'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.8 } },
  { code: 'HO-02', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Проверить оружие орка', description: 'Настороженно осматривает орка и оценивает угрозу.', risk: 0.34, anim: makeAnim('observe_watch', 'patrol', 'guard_block'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.78 } },
  { code: 'HO-03', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Не оставлять детей рядом', description: 'Ограничивает доступ орков к жилой части и уязвимым жителям.', risk: 0.2, anim: makeAnim('guard_block', 'hold', 'ward_stance'), favoredTokens: { 'προλεκτικη-κοινοτητα-υφης': 0.84 } },
  { code: 'HO-04', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Потребовать раздельного проживания', description: 'Выделяет отдельную зону для орков внутри поселения.', risk: 0.35, anim: makeAnim('proclaim_decree', 'gather', 'refuse_shake'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.84 } },
  { code: 'HO-05', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Спрятать припасы', description: 'Переносит реальное зерно со склада в скрытый тайник от орков.', risk: 0.32, anim: makeAnim('steal_swipe', 'hold', 'observe_watch'), favoredTokens: { 'αορατη-πυκνωση-επικοινωνιας': 0.8 } },
  { code: 'HO-06', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Найти защитников', description: 'Собирает стражу и соседей для противодействия орочьему давлению.', risk: 0.38, anim: makeAnim('rally_arms', 'gather', 'alarm_wave'), favoredTokens: { 'προλεκτικη-κοινοτητα-υφης': 0.82 } },
  { code: 'HO-07', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Отказаться от общей трапезы', description: 'Публично избегает совместного питания с орками.', risk: 0.18, anim: makeAnim('refuse_shake', 'retreat', 'ward_stance'), favoredTokens: { 'ελασματικη-συνυφανση-καθρεπτισμου': 0.78 } },
  { code: 'HO-08', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'orc', name: 'Обвинить орка заранее', description: 'Раздувает конфликт на основе подозрения без твёрдых доказательств.', risk: 0.52, anim: makeAnim('alarm_wave', 'approach', 'threat_lunge'), favoredTokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.82 } },

  // §4.3 Human dual attitude toward Elves (HE-01..HE-06)
  { code: 'HE-01', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'elf', name: 'Заслужить признание эльфа', description: 'Демонстрирует компетентность, желая уважения со стороны эльфов.', risk: 0.18, anim: makeAnim('council_talk', 'approach', 'observe_watch'), favoredTokens: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.82 } },
  { code: 'HE-02', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'elf', name: 'Обвинить эльфов в высокомерии', description: 'Публично критикует эльфийское чувство превосходства.', risk: 0.4, anim: makeAnim('rally_arms', 'hold', 'refuse_shake'), favoredTokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.8 } },
  { code: 'HE-03', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'elf', name: 'Потребовать равного обращения', description: 'Создаёт давление за равноправие людей рядом с эльфами.', risk: 0.34, anim: makeAnim('proclaim_decree', 'gather', 'council_talk'), favoredTokens: { 'ελασματικη-συνυφανση-καθρεπτισμου': 0.84 } },
  { code: 'HE-04', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'elf', name: 'Перенять эльфийский метод', description: 'Изучает эльфийские приёмы ремесла, сохраняя независимость.', risk: 0.15, anim: makeAnim('observe_watch', 'hold', 'council_talk'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.84 } },
  { code: 'HE-05', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'elf', name: 'Не становиться подопечным', description: 'Сопротивляется эльфийской опеке и внешнему вмешательству.', risk: 0.36, anim: makeAnim('refuse_shake', 'hold', 'ward_stance'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.82 } },
  { code: 'HE-06', speciesReq: 'human', factionProfile: 'human', targetSpecies: 'elf', name: 'Доказать превосходство людей', description: 'Обостряет конкуренцию за статус и признание.', risk: 0.44, anim: makeAnim('threat_lunge', 'approach', 'rally_arms'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.8 } },

  // §4.4 Orc vs Humans & Elves (OO-01..OO-08)
  { code: 'OO-01', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'human', name: 'Вызвать человека на силу', description: 'Провоцирует человека, проверяя физическую стойкость и смелость.', risk: 0.56, anim: makeAnim('threat_lunge', 'approach', 'rally_arms'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.86 } },
  { code: 'OO-02', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'human', name: 'Отнять добычу у слабого', description: 'Силой забирает зерно или имущество человека.', risk: 0.62, anim: makeAnim('steal_swipe', 'approach', 'threat_lunge'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.84 } },
  { code: 'OO-03', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'human', name: 'Разрушить человеческий порядок', description: 'Нарушает привычные правила и организацию людей.', risk: 0.58, anim: makeAnim('rally_arms', 'approach', 'threat_lunge'), favoredTokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.84 } },
  { code: 'OO-04', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'human', name: 'Занять чужое место', description: 'Вытесняет человека с рабочего или жилого участка.', risk: 0.48, anim: makeAnim('guard_block', 'approach', 'threat_lunge'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.78 } },
  { code: 'OO-05', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'elf', name: 'Оскорбить эльфийское превосходство', description: 'Публично провоцирует эльфа и насмехается над его культурой.', risk: 0.54, anim: makeAnim('threat_lunge', 'hold', 'rally_arms'), favoredTokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.82 } },
  { code: 'OO-06', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'elf', name: 'Испытать эльфийскую защиту', description: 'Проверяет плотность охраны и наблюдательных рубежей эльфов.', risk: 0.66, anim: makeAnim('chase_lean', 'approach', 'observe_watch'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.82 } },
  { code: 'OO-07', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'elf', name: 'Присвоить эльфийский трофей', description: 'Стремится завладеть символом эльфийского статуса.', risk: 0.64, anim: makeAnim('steal_swipe', 'approach', 'threat_lunge'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.82 } },
  { code: 'OO-08', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'human', name: 'Разогреть толпу против чужаков', description: 'Подстрекает других орков к агрессии против людей и эльфов.', risk: 0.6, anim: makeAnim('rally_arms', 'gather', 'alarm_wave'), favoredTokens: { 'προλεκτικη-κοινοτητα-υφης': 0.86 } },

  // §4.5 Orc vs Undead Subjugation (ON-01..ON-08)
  { code: 'ON-01', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Найти повелителя мёртвых', description: 'Ищет персонажа, владеющего знаниями подчинения нежити.', risk: 0.25, anim: makeAnim('observe_watch', 'patrol', 'council_talk'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.82 } },
  { code: 'ON-02', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Захватить мертвеца', description: 'Пытается физически связать и подчинить нежить рядом.', risk: 0.68, anim: makeAnim('necro_channel', 'approach', 'refuse_shake', 14), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.84 } },
  { code: 'ON-03', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Заставить мёртвого служить', description: 'Использует ритуал или силу для установления связи контроля.', risk: 0.72, anim: makeAnim('necro_channel', 'hold', 'refuse_shake', 16), favoredTokens: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.84 } },
  { code: 'ON-04', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Похитить некромантические знания', description: 'Перенимает мем некромантического контроля.', risk: 0.45, anim: makeAnim('steal_swipe', 'hold', 'observe_watch'), favoredTokens: { 'αορατη-πυκνωση-επικοινωνιας': 0.84 } },
  { code: 'ON-05', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Создать мёртвую свиту', description: 'Стремится собрать вокруг себя группу подчинённых мертвецов.', risk: 0.62, anim: makeAnim('rally_arms', 'gather', 'necro_channel'), favoredTokens: { 'προλεκτικη-κοινοτητα-υφης': 0.82 } },
  { code: 'ON-06', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Подчинить вражескую нежить', description: 'Пытается перехватить контроль у другого повелителя мёртвых.', risk: 0.76, anim: makeAnim('necro_channel', 'approach', 'refuse_shake', 16), favoredTokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.84 } },
  { code: 'ON-07', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Проверить границы повиновения', description: 'Испытывает устойчивость связи с подконтрольной нежитью.', risk: 0.48, anim: makeAnim('observe_watch', 'hold', 'proclaim_decree'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.8 } },
  { code: 'ON-08', speciesReq: 'orc', factionProfile: 'orc', targetSpecies: 'undead', name: 'Использовать мертвеца как оружие', description: 'Нацеливает подконтрольную нежить на живого противника.', risk: 0.68, anim: makeAnim('proclaim_decree', 'hold', 'threat_lunge'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.84 } },

  // §4.6 Elf vs Orcs & Undead (EN-01..EN-08)
  { code: 'EN-01', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'undead', name: 'Устранить неживую угрозу', description: 'Наносит удар по обнаруженной неподчинённой нежити.', risk: 0.5, anim: makeAnim('threat_lunge', 'approach', 'ward_stance'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.82 } },
  { code: 'EN-02', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'undead', name: 'Закрыть доступ к останкам', description: 'Устанавливает охрану могил и мест гибели.', risk: 0.28, anim: makeAnim('guard_block', 'patrol', 'ward_stance'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.86 } },
  { code: 'EN-03', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'undead', name: 'Очистить опасную территорию', description: 'Вытесняет нежить с контролируемого рубежа.', risk: 0.48, anim: makeAnim('chase_lean', 'approach', 'guard_block'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.84 } },
  { code: 'EN-04', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'orc', name: 'Не допустить орочьего лагеря', description: 'Ограничивает территорию от орочьей экспансии.', risk: 0.44, anim: makeAnim('guard_block', 'patrol', 'proclaim_decree'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.84 } },
  { code: 'EN-05', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'orc', name: 'Ограничить орочье влияние', description: 'Вытесняет орков из социальных и управленческих процессов.', risk: 0.34, anim: makeAnim('refuse_shake', 'hold', 'guard_block'), favoredTokens: { 'ελασματικη-συνυφανση-καθρεπτισμου': 0.82 } },
  { code: 'EN-06', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'orc', name: 'Укрепить границу', description: 'Создаёт пограничную зону против орков и нежити.', risk: 0.3, anim: makeAnim('ward_stance', 'patrol', 'guard_block'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.86 } },
  { code: 'EN-07', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'human', name: 'Предупредить подопечных', description: 'Предупреждает людей об опасности орков и нежити.', risk: 0.16, anim: makeAnim('council_talk', 'gather', 'alarm_wave'), favoredTokens: { 'προλεκτικη-κοινοτητα-υφης': 0.84 } },
  { code: 'EN-08', speciesReq: 'elf', factionProfile: 'elf', targetSpecies: 'undead', name: 'Ликвидировать очаг проникновения', description: 'Очищает прорыв нежити и ослабляет её присутствие.', risk: 0.56, anim: makeAnim('threat_lunge', 'approach', 'guard_block'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.84 } },

  // §4.7 Uncontrolled Undead vs All Living (UN-01..UN-08)
  { code: 'UN-01', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Почувствовать живого', description: 'Обнаружение живого запускает приоритет нападения.', risk: 0.45, anim: makeAnim('observe_watch', 'approach', 'chase_lean'), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.84 } },
  { code: 'UN-02', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Приблизиться к живому', description: 'Сокращает дистанцию до обнаруженной живой цели.', risk: 0.52, anim: makeAnim('chase_lean', 'approach', 'threat_lunge'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.86 } },
  { code: 'UN-03', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Преследовать живого', description: 'Продолжает погоню за отступающей живой целью.', risk: 0.6, anim: makeAnim('chase_lean', 'chase', 'threat_lunge', 14), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.9 } },
  { code: 'UN-04', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Напасть на нарушителя покоя', description: 'Атакует живое существо, оказавшееся поблизости.', risk: 0.72, anim: makeAnim('threat_lunge', 'chase', 'chase_lean', 14), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.92 } },
  { code: 'UN-05', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Не допустить живого к кургану', description: 'Обороняет некромантический объект от живых существ.', risk: 0.64, anim: makeAnim('guard_block', 'approach', 'threat_lunge'), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.84 } },
  { code: 'UN-06', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Восстановить преследование', description: 'Возвращается к погоне за живым после отвлечения.', risk: 0.58, anim: makeAnim('chase_lean', 'chase', 'observe_watch'), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.84 } },
  { code: 'UN-07', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Позвать других мёртвых', description: 'Привлекает соседнюю нежить к обнаруженной живой цели.', risk: 0.46, anim: makeAnim('alarm_wave', 'gather', 'rally_arms'), favoredTokens: { 'αορατη-πυκνωση-επικοινωνιας': 0.86 } },
  { code: 'UN-08', speciesReq: 'undead', factionProfile: 'undead', targetSpecies: 'living', name: 'Пресечь живое поселение', description: 'Вторгается в поселение живых и атакует жителей.', risk: 0.82, anim: makeAnim('threat_lunge', 'chase', 'chase_lean', 16), favoredTokens: { 'ενσυναισθητικη-ασαφεια-ενεργοποιησης': 0.9 } },

  // §5.1 Rare Universal Undead Control Cards (DC-01..DC-06)
  { code: 'DC-01', targetSpecies: 'undead', isControl: true, name: 'Принудительное подчинение', description: 'Редкая попытка установить контроль над неживым существом.', risk: 0.78, anim: makeAnim('necro_channel', 'hold', 'refuse_shake', 16), favoredTokens: { 'μεταδιαλεκτικος-συναισθητικος-συντονισμος': 0.88 } },
  { code: 'DC-02', targetSpecies: 'undead', isControl: true, name: 'Некромантическая связь', description: 'Укрепляет устойчивую связь с подконтрольной нежитью.', risk: 0.64, anim: makeAnim('necro_channel', 'hold', 'ward_stance', 16), favoredTokens: { 'αορατη-πυκνωση-επικοινωνιας': 0.86 } },
  { code: 'DC-03', targetSpecies: 'undead', isControl: true, name: 'Повелитель мёртвых', description: 'Редкий ритуал расширения контроля на несколько неживых.', risk: 0.85, anim: makeAnim('rally_arms', 'gather', 'necro_channel', 18), favoredTokens: { 'πολυεστιακη-ημιφωτιση': 0.88 } },
  { code: 'DC-04', targetSpecies: 'undead', isControl: true, name: 'Перехват чужого контроля', description: 'Пытается отнять подконтрольную нежить у другого повелителя.', risk: 0.86, anim: makeAnim('necro_channel', 'approach', 'refuse_shake', 16), favoredTokens: { 'εντροπικη-πληροφορικοτητα-καθρεπτισμου': 0.88 } },
  { code: 'DC-05', targetSpecies: 'undead', isControl: true, name: 'Восстановить нарушенную связь', description: 'Возвращает контроль над нестабильной нежитью.', risk: 0.66, anim: makeAnim('necro_channel', 'hold', 'refuse_shake', 14), favoredTokens: { 'ελασματικη-συνυφανση-καθρεπτισμου': 0.86 } },
  { code: 'DC-06', targetSpecies: 'undead', isControl: true, name: 'Приказать мёртвым отступить', description: 'Меняет агрессивный приоритет подконтрольной нежити.', risk: 0.42, anim: makeAnim('proclaim_decree', 'hold', 'ward_stance', 10), favoredTokens: { 'ανασταλτικη-συνενοηση': 0.86 } },
];

export const SPECIES_HOSTILITY_NPC_CARDS: NpcActionCardDefinition[] = HOSTILITY_NPC_ROWS.map((row, i) => ({
  id: `host-${row.code.toLowerCase()}`,
  code: 351 + i,
  name: row.name,
  category: row.isControl ? 'initiatives' : row.code.startsWith('UN-') || row.code.startsWith('OO-') ? 'risk' : 'social',
  description: row.description,
  actionIntent: row.description,
  rzxProfile: buildUniqueProfile(
    `host:${row.code}:${row.name}`,
    row.favoredTokens,
    0.16,
    row.isControl ? 0.92 : 0.34,
    row.isControl ? 'quantum-resonance' : row.code.startsWith('UN-') ? 'translogical' : 'perceptive-dialectics',
    row.risk,
  ),
  energyCost: row.isControl ? 0.16 : 0.08,
  grainCost: 0,
  risk: row.risk,
  disruption: row.code.startsWith('UN-') ? 0.72 : 0.44,
  worldEffect: row.isControl ? 'undead-control' : 'species-hostility',
  directEffects: [row.description],
  secondaryEffects: ['обновляет видовую память и локальные расколы'],
  memeTag: row.isControl ? 'некро-контроль' : `host-${row.code.slice(0, 2).toLowerCase()}`,
  combinableTags: ['species', row.code.slice(0, 2).toLowerCase()],
  cooldownTicks: row.isControl ? 42 : 16,
  speciesReq: row.speciesReq,
  factionProfile: row.factionProfile,
  hostilityCode: row.code,
  targetSpecies: row.targetSpecies,
  isControlCard: row.isControl,
  animationProfile: row.anim,
  scope: row.isControl ? 'personal' : 'group',
  authorityReq: 'any',
  durationType: 'instant',
  relatedEntities: row.isControl ? ['subject', 'undead_control', 'necromantic_object'] : ['subject', 'schism_group', 'hub'],
}));

// === §7 48 Faction Leader Policy Decree Cards (HL/OL/UL/EL) ===

interface LeaderRow {
  code: string;
  species: SpeciesId;
  category: DecreeCategory;
  title: string;
  description: string;
  tags: string[];
  anim: NpcAnimationTag;
}

const LEADER_POLICY_ROWS: LeaderRow[] = [
  // Humans (HL-01..HL-12)
  { code: 'HL-01', species: 'human', category: 'guard', title: 'Изгнать нежить', description: 'Официальный указ о выдворении нежити с территории.', tags: ['undead', 'expel'], anim: 'proclaim_decree' },
  { code: 'HL-02', species: 'human', category: 'military', title: 'Объявить очищение', description: 'Масштабная кампания против нежити и некромантических объектов.', tags: ['undead', 'purge'], anim: 'rally_arms' },
  { code: 'HL-03', species: 'human', category: 'guard', title: 'Защитить кладбища', description: 'Учреждает постоянную охрану мест захоронения.', tags: ['undead', 'burial'], anim: 'guard_block' },
  { code: 'HL-04', species: 'human', category: 'household', title: 'Запретить совместное проживание с нежитью', description: 'Вводит жёсткое территориальное разделение от мертвецов.', tags: ['undead', 'segregate'], anim: 'proclaim_decree' },
  { code: 'HL-05', species: 'human', category: 'diplomacy', title: 'Разрешить ограниченный союз с орками', description: 'Прагматичный союз с орочьим лидером вопреки неприязни части жителей.', tags: ['orc', 'diplomacy'], anim: 'council_talk' },
  { code: 'HL-06', species: 'human', category: 'military', title: 'Принять орков на службу', description: 'Привлекает орков в охрану или труд, усиливая внутреннее трение.', tags: ['orc', 'service'], anim: 'proclaim_decree' },
  { code: 'HL-07', species: 'human', category: 'diplomacy', title: 'Установить равные права с эльфами', description: 'Требует равенства статуса людей в отношениях с эльфами.', tags: ['elf', 'parity'], anim: 'proclaim_decree' },
  { code: 'HL-08', species: 'human', category: 'diplomacy', title: 'Потребовать признания человеческого авторитета', description: 'Добивается официального признания со стороны эльфийской администрации.', tags: ['elf', 'pride'], anim: 'rally_arms' },
  { code: 'HL-09', species: 'human', category: 'military', title: 'Организовать совместную оборону', description: 'Заключает межвидовое оборонительное соглашение против внешней угрозы.', tags: ['alliance', 'defense'], anim: 'council_talk' },
  { code: 'HL-10', species: 'human', category: 'social', title: 'Поддержать сопротивление чужакам', description: 'Политически одобряет местные группы против чужих видов.', tags: ['orc', 'undead', 'schism'], anim: 'rally_arms' },
  { code: 'HL-11', species: 'human', category: 'construction', title: 'Разделить поселение на районы', description: 'Создаёт отдельные жилые и рабочие зоны для разных видов.', tags: ['orc', 'undead', 'segregate'], anim: 'proclaim_decree' },
  { code: 'HL-12', species: 'human', category: 'social', title: 'Назначить межвидового посредника', description: 'Учреждает должность для сдерживания вспышек конфликтов.', tags: ['human', 'mediator'], anim: 'council_talk' },

  // Orcs (OL-01..OL-12)
  { code: 'OL-01', species: 'orc', category: 'military', title: 'Подчинить нежить', description: 'Приказ установить контроль над известной группой нежити.', tags: ['undead', 'control'], anim: 'necro_channel' },
  { code: 'OL-02', species: 'orc', category: 'social', title: 'Учредить орочье некромантическое братство', description: 'Создаёт круг изучения и управления мёртвой силой.', tags: ['undead', 'necro'], anim: 'rally_arms' },
  { code: 'OL-03', species: 'orc', category: 'military', title: 'Собрать мёртвую армию', description: 'Сосредотачивает подконтрольную нежить для походов.', tags: ['undead', 'army'], anim: 'necro_channel' },
  { code: 'OL-04', species: 'orc', category: 'military', title: 'Захватить чужую нежить', description: 'Перехватывает контроль над мертвецами другого повелителя.', tags: ['undead', 'intercept'], anim: 'necro_channel' },
  { code: 'OL-05', species: 'orc', category: 'military', title: 'Разрушить человеческое поселение', description: 'Организует набег и разграбление человеческого узла.', tags: ['human', 'raid'], anim: 'threat_lunge' },
  { code: 'OL-06', species: 'orc', category: 'military', title: 'Сломить эльфийскую оборону', description: 'Подготавливает прорыв укреплённых эльфийских рубежей.', tags: ['elf', 'siege'], anim: 'threat_lunge' },
  { code: 'OL-07', species: 'orc', category: 'food', title: 'Объявить охоту на слабых', description: 'Набеги на доступные цели ради пищи и добычи.', tags: ['human', 'raid'], anim: 'rally_arms' },
  { code: 'OL-08', species: 'orc', category: 'construction', title: 'Перенести орочий лагерь', description: 'Перемещает стоянку к более богатым ресурсным районам.', tags: ['orc', 'camp'], anim: 'proclaim_decree' },
  { code: 'OL-09', species: 'orc', category: 'social', title: 'Объявить вождя сильнейшим', description: 'Публичная демонстрация превосходства над соперниками.', tags: ['orc', 'dominance'], anim: 'rally_arms' },
  { code: 'OL-10', species: 'orc', category: 'military', title: 'Разрешить захват укреплений', description: 'Захват замков и башен для временной эксплуатации.', tags: ['human', 'elf', 'fort'], anim: 'threat_lunge' },
  { code: 'OL-11', species: 'orc', category: 'diplomacy', title: 'Принять временный союз с нежитью', description: 'Опасное сотрудничество с неподконтрольной нежитью.', tags: ['undead', 'pact'], anim: 'council_talk' },
  { code: 'OL-12', species: 'orc', category: 'food', title: 'Разделить добычу между кланами', description: 'Распределяет ресурсы для удержания лояльности кланов.', tags: ['orc', 'loot'], anim: 'proclaim_decree' },

  // Undead (UL-01..UL-12)
  { code: 'UL-01', species: 'undead', category: 'military', title: 'Объявить охоту на живых', description: 'Организует нападения на известные группы живых.', tags: ['living', 'undead', 'hunt'], anim: 'rally_arms' },
  { code: 'UL-02', species: 'undead', category: 'labor', title: 'Начать массовый сбор останков', description: 'Направляет отряды к известным местам гибели.', tags: ['undead', 'corpses'], anim: 'necro_channel' },
  { code: 'UL-03', species: 'undead', category: 'construction', title: 'Создать новый курган', description: 'Возводит новый некромантический центр и тотем.', tags: ['undead', 'barrow'], anim: 'necro_channel' },
  { code: 'UL-04', species: 'undead', category: 'labor', title: 'Вернуть павших', description: 'Масштабное восстановление погибших слуг нежити.', tags: ['undead', 'reanimate'], anim: 'necro_channel' },
  { code: 'UL-05', species: 'undead', category: 'military', title: 'Превратить поле битвы в источник пополнения', description: 'Сбор тел после известного сражения.', tags: ['undead', 'battlefield'], anim: 'necro_channel' },
  { code: 'UL-06', species: 'undead', category: 'military', title: 'Напасть на живое поселение', description: 'Атака на известное поселение людей, орков или эльфов.', tags: ['living', 'undead', 'assault'], anim: 'threat_lunge' },
  { code: 'UL-07', species: 'undead', category: 'military', title: 'Не оставить живых свидетелей', description: 'Преследование обнаруженных свидетелей на месте стычки.', tags: ['living', 'undead', 'purge'], anim: 'chase_lean' },
  { code: 'UL-08', species: 'undead', category: 'roads', title: 'Переместить центр активности', description: 'Перенос основной базы к новым останкам.', tags: ['undead', 'migrate'], anim: 'proclaim_decree' },
  { code: 'UL-09', species: 'undead', category: 'construction', title: 'Превратить захваченный город в мёртвую базу', description: 'Использует инфраструктуру живого узла с её упадком.', tags: ['undead', 'capture'], anim: 'necro_channel' },
  { code: 'UL-10', species: 'undead', category: 'diplomacy', title: 'Подчинить другую нежить', description: 'Объединяет или перехватывает контроль над другими мертвецами.', tags: ['undead', 'control'], anim: 'necro_channel' },
  { code: 'UL-11', species: 'undead', category: 'guard', title: 'Прервать чужое захоронение', description: 'Мешает живым хоронить и кремировать павших.', tags: ['undead', 'burial'], anim: 'threat_lunge' },
  { code: 'UL-12', species: 'undead', category: 'military', title: 'Направить подконтрольных мёртвых', description: 'Смена целей и приоритетов подчинённых отрядов.', tags: ['undead', 'command'], anim: 'proclaim_decree' },

  // Elves (EL-01..EL-12)
  { code: 'EL-01', species: 'elf', category: 'military', title: 'Объявить очищение территории', description: 'Устранение нежити и некромантических объектов в округе.', tags: ['undead', 'cleanse'], anim: 'guard_block' },
  { code: 'EL-02', species: 'elf', category: 'guard', title: 'Запретить оркам приближаться', description: 'Закрывает пограничную зону для орочьих групп.', tags: ['orc', 'border'], anim: 'proclaim_decree' },
  { code: 'EL-03', species: 'elf', category: 'construction', title: 'Создать сеть пограничной защиты', description: 'Строит взаимосвязанные дозорные и защитные рубежи.', tags: ['orc', 'undead', 'fort'], anim: 'guard_block' },
  { code: 'EL-04', species: 'elf', category: 'diplomacy', title: 'Учредить опеку над человеческим поселением', description: 'Вводит отдельную эльфийскую администрацию над людьми.', tags: ['human', 'custodial'], anim: 'council_talk' },
  { code: 'EL-05', species: 'elf', category: 'diplomacy', title: 'Укрепить эльфийскую автономию', description: 'Снижает зависимость от чужих политических структур.', tags: ['elf', 'autonomy'], anim: 'proclaim_decree' },
  { code: 'EL-06', species: 'elf', category: 'social', title: 'Ограничить влияние людей', description: 'Сохраняет дистанцию и авторитет эльфийской администрации.', tags: ['human', 'distance'], anim: 'refuse_shake' },
  { code: 'EL-07', species: 'elf', category: 'military', title: 'Предоставить людям защиту', description: 'Охраняет опекаемое человеческое поселение от угроз.', tags: ['human', 'protect'], anim: 'ward_stance' },
  { code: 'EL-08', species: 'elf', category: 'guard', title: 'Организовать локальную оборону', description: 'Собирает обученных стражей для защиты своей территории.', tags: ['orc', 'undead', 'defense'], anim: 'guard_block' },
  { code: 'EL-09', species: 'elf', category: 'trade', title: 'Лишить орков доступа к ресурсам', description: 'Перекрывает ключевые торговые и ресурсные маршруты для орков.', tags: ['orc', 'embargo'], anim: 'proclaim_decree' },
  { code: 'EL-10', species: 'elf', category: 'social', title: 'Эвакуировать опекаемое население', description: 'Выводит людей из опасной зоны при угрозе прорыва.', tags: ['human', 'evac'], anim: 'rally_arms' },
  { code: 'EL-11', species: 'elf', category: 'military', title: 'Уничтожить потерянное владение', description: 'Ликвидирует объект, чтобы он не достался оркам или нежити.', tags: ['orc', 'undead', 'scorch'], anim: 'threat_lunge' },
  { code: 'EL-12', species: 'elf', category: 'diplomacy', title: 'Сохранить баланс между соседями', description: 'Сдерживает чрезмерное усиление любой соседней силы.', tags: ['human', 'orc', 'balance'], anim: 'council_talk' },
];

export const FACTION_LEADER_DECREE_CARDS: DecreeCardDefinition[] = LEADER_POLICY_ROWS.map((row, idx) => ({
  id: `leader-${row.code.toLowerCase()}`,
  code: 201 + idx,
  title: row.title,
  category: row.category,
  description: row.description,
  formalText: `Указ [${row.code}]: ${row.title}. ${row.description}`,
  messageKind: row.category === 'military' ? 'directive' : row.category === 'diplomacy' ? 'request' : 'proclamation',
  durationKind: row.category === 'guard' || row.category === 'household' ? 'permanent' : 'temporary',
  rzxProfile: buildUniqueProfile(
    `leader:${row.code}:${row.title}`,
    {
      'ανασταλτικη-συνενοηση': row.species === 'elf' ? 0.78 : 0.56,
      'ενσυναισθητικη-ασαφεια-ενεργοποιησης': row.species === 'orc' || row.species === 'undead' ? 0.8 : 0.54,
      'ελασματικη-συνυφανση-καθρεπτισμου': row.species === 'human' ? 0.74 : 0.52,
    },
    0.12,
    0.26,
    row.species === 'orc' || row.species === 'undead' ? 'translogical' : 'perceptive-dialectics',
    row.category === 'military' ? 0.65 : 0.35,
  ),
  targetTypes: ['realm', 'own-hub', 'foreign-hub', 'military'],
  prerequisites: [`Фракционная политика (${row.species})`],
  immediateEffects: [row.description],
  newObligations: ['Исполнение с учётом видовой неприязни и локального знания'],
  enforcementConsequences: ['Влияет на зоны разделения, расколы и контроль нежити'],
  evasionConsequences: ['Местные жители могут саботировать указ при видовом конфликте'],
  affectedSystems: ['видовая вражда', 'расколы', 'стража', 'дипломатия'],
  implementationContract: `applyLeaderPolicyDecreeEffect:${row.code}`,
  reversalConditions: ['Отмена или пересмотр указа'],
  historicalFeedbackTags: [...row.tags, row.species],
  effectParams: {
    guardAggressionDelta: row.tags.includes('purge') || row.tags.includes('cleanse') ? 0.14 : undefined,
    loyaltyDelta: row.tags.includes('parity') || row.tags.includes('protect') ? 0.06 : row.tags.includes('segregate') ? -0.04 : undefined,
    laborDrag: row.tags.includes('segregate') ? 0.05 : undefined,
  },
  emblem: row.category === 'military' ? 'sword' : row.category === 'diplomacy' ? 'crown' : row.category === 'guard' ? 'halberd' : 'scroll',
  orgTradition: row.species,
  speciesBonus: row.species,
  leaderCode: row.code,
  factionProfile: row.species,
  speciesHostilityTags: row.tags,
  animationProfile: makeAnim(row.anim, 'hold', 'proclaim_decree', 14),
}));
