/**
 * RZX FREQUENCY LAB — Adaptive Cognitive Scheduler, Event-Driven RZX,
 * Independent Card Decision Scheduler, Real Telemetry & Benchmarks.
 *
 * Strictly separates:
 *   1. Physics & movement (always runs at engine rate)
 *   2. Event-driven immediate reactions (priority 1..8, coalescing, TTL)
 *   3. Partial cognitive updates (only affected components)
 *   4. Full RZX cognitive updates (staggered deterministic phases + budgets)
 *   5. Independent card decision scheduling (mandatory timer never reset by RZX)
 *   6. Long-term cultural/strategy adaptation (rare schedule / event-driven)
 */

import { hashString } from './rzx';
import type { PoliticsAndArmiesState } from './politicsAndArmies';
import type {
  AdaptiveStatePolicy,
  CardDecisionStatus,
  NpcBehaviorState,
  RzxBehavioralBenchmarkResult,
  RzxCognitiveComponent,
  RzxCognitiveEvent,
  RzxDegradationScenarioResult,
  RzxEventKind,
  RzxExperimentRecord,
  RzxFreqPresetId,
  RzxFrequencyConfig,
  RzxFrequencyLabState,
  RzxIntervalSweepPoint,
  RzxStressLevelResult,
  RzxStressScenario,
  RzxSubsystemTiming,
  RzxTelemetrySample,
  RzxTelemetryState,
  Subject,
  SubjectCardSchedulerState,
  SubjectSchedulerState,
  WorldState,
} from './types';

export const EXPERIMENTS_STORAGE_KEY = 'rzx-freq-lab-experiments-v1';
const MAX_TELEMETRY_HISTORY = 120;
const MAX_SUBJECT_EVENTS = 18;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
}

export function readHeapMemoryMb(): number | null {
  try {
    const perf = performance as unknown as { memory?: { usedJSHeapSize: number } };
    if (perf && perf.memory && typeof perf.memory.usedJSHeapSize === 'number') {
      return Number((perf.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1));
    }
  } catch {
    // Not supported in all browsers / Node
  }
  return null;
}

export const FREQ_PRESET_LABELS: Record<RzxFreqPresetId, { title: string; desc: string }> = {
  high_fidelity: {
    title: 'High Fidelity',
    desc: 'Короткие интервалы тиков, максимальная точность реакций. Без невоенного LOD.',
  },
  balanced: {
    title: 'Balanced',
    desc: 'Адаптивное расписание тиков, событийная реакция и ровная нагрузка CPU. Без невоенного LOD.',
  },
  high_population: {
    title: 'High Population',
    desc: 'Растянутые интервалы между тиками и событийное пробуждение при 100% индивидуальной симуляции NPC.',
  },
  extreme_optimization: {
    title: 'Extreme Optimization',
    desc: 'Максимальная экономия CPU через расписание тиков и строгий приоритет критических событий. Без невоенного LOD.',
  },
  custom: {
    title: 'Custom',
    desc: 'Ручная настройка частот, интервалов, бюджетов и задержек (невоенный LOD отключён).',
  },
};

export const FREQ_PRESETS: Record<Exclude<RzxFreqPresetId, 'custom'>, RzxFrequencyConfig> = {
  high_fidelity: {
    presetId: 'high_fidelity',
    targetPopulation: 120,
    maxActiveNpc: 480,
    populationDensity: 1.0,
    adaptivePopThreshold: 200,
    fullLodThreshold: 120,
    backgroundLodThreshold: 360,
    fullLodRadius: 110,
    backgroundLodRadius: 340,
    fullCognitiveInterval: 3,
    partialCognitiveInterval: 2,
    perceptionUpdateInterval: 2,
    memoryIntegrationInterval: 6,
    socialUpdateInterval: 4,
    culturalAdaptationInterval: 10,
    longTermStrategyInterval: 16,
    minCardSelectionInterval: 12,
    maxCardSelectionDelay: 48,
    cardEvalFrequency: 4,
    cardCooldownMultiplier: 1.0,
    actionInterruptionSensitivity: 0.75,
    emergencyCardSelection: true,
    eventProcessingMode: 'event_first',
    eventPrioritySensitivity: 1.25,
    immediatePartialUpdate: true,
    immediateFullUpdate: true,
    eventQueueBudget: 80,
    maxEventQueueDelay: 3,
    eventCoalescing: true,
    adaptiveScheduling: true,
    staggeredScheduling: true,
    backgroundCognitiveBudget: 80,
    urgentCognitiveBudget: 64,
    partialCognitiveBudget: 120,
    cardDecisionBudget: 24,
    adaptationBudget: 16,
    maxBacklog: 200,
    maxCognitiveStateAge: 16,
    stateIntervals: { routine: 6, free: 4, social: 3, conflict: 2, combat: 1, background: 12, abstract: 28 },
  },
  balanced: {
    presetId: 'balanced',
    targetPopulation: 240,
    maxActiveNpc: 480,
    populationDensity: 1.0,
    adaptivePopThreshold: 80,
    fullLodThreshold: 64,
    backgroundLodThreshold: 260,
    fullLodRadius: 68,
    backgroundLodRadius: 240,
    fullCognitiveInterval: 16,
    partialCognitiveInterval: 6,
    perceptionUpdateInterval: 5,
    memoryIntegrationInterval: 18,
    socialUpdateInterval: 10,
    culturalAdaptationInterval: 24,
    longTermStrategyInterval: 40,
    minCardSelectionInterval: 28,
    maxCardSelectionDelay: 120,
    cardEvalFrequency: 8,
    cardCooldownMultiplier: 1.0,
    actionInterruptionSensitivity: 0.62,
    emergencyCardSelection: true,
    eventProcessingMode: 'hybrid',
    eventPrioritySensitivity: 1.0,
    immediatePartialUpdate: true,
    immediateFullUpdate: false,
    eventQueueBudget: 48,
    maxEventQueueDelay: 8,
    eventCoalescing: true,
    adaptiveScheduling: true,
    staggeredScheduling: true,
    backgroundCognitiveBudget: 24,
    urgentCognitiveBudget: 32,
    partialCognitiveBudget: 48,
    cardDecisionBudget: 10,
    adaptationBudget: 6,
    maxBacklog: 180,
    maxCognitiveStateAge: 60,
    stateIntervals: { routine: 32, free: 18, social: 10, conflict: 4, combat: 2, background: 64, abstract: 140 },
  },
  high_population: {
    presetId: 'high_population',
    targetPopulation: 1000,
    maxActiveNpc: 2500,
    populationDensity: 1.4,
    adaptivePopThreshold: 40,
    fullLodThreshold: 40,
    backgroundLodThreshold: 420,
    fullLodRadius: 48,
    backgroundLodRadius: 160,
    fullCognitiveInterval: 36,
    partialCognitiveInterval: 14,
    perceptionUpdateInterval: 12,
    memoryIntegrationInterval: 36,
    socialUpdateInterval: 24,
    culturalAdaptationInterval: 48,
    longTermStrategyInterval: 80,
    minCardSelectionInterval: 55,
    maxCardSelectionDelay: 190,
    cardEvalFrequency: 16,
    cardCooldownMultiplier: 1.15,
    actionInterruptionSensitivity: 0.55,
    emergencyCardSelection: true,
    eventProcessingMode: 'hybrid',
    eventPrioritySensitivity: 0.9,
    immediatePartialUpdate: true,
    immediateFullUpdate: false,
    eventQueueBudget: 40,
    maxEventQueueDelay: 12,
    eventCoalescing: true,
    adaptiveScheduling: true,
    staggeredScheduling: true,
    backgroundCognitiveBudget: 16,
    urgentCognitiveBudget: 28,
    partialCognitiveBudget: 36,
    cardDecisionBudget: 8,
    adaptationBudget: 4,
    maxBacklog: 240,
    maxCognitiveStateAge: 110,
    stateIntervals: { routine: 45, free: 24, social: 14, conflict: 5, combat: 2, background: 110, abstract: 220 },
  },
  extreme_optimization: {
    presetId: 'extreme_optimization',
    targetPopulation: 5000,
    maxActiveNpc: 10000,
    populationDensity: 2.0,
    adaptivePopThreshold: 20,
    fullLodThreshold: 24,
    backgroundLodThreshold: 250,
    fullLodRadius: 34,
    backgroundLodRadius: 110,
    fullCognitiveInterval: 72,
    partialCognitiveInterval: 28,
    perceptionUpdateInterval: 24,
    memoryIntegrationInterval: 64,
    socialUpdateInterval: 48,
    culturalAdaptationInterval: 96,
    longTermStrategyInterval: 160,
    minCardSelectionInterval: 90,
    maxCardSelectionDelay: 280,
    cardEvalFrequency: 28,
    cardCooldownMultiplier: 1.35,
    actionInterruptionSensitivity: 0.45,
    emergencyCardSelection: true,
    eventProcessingMode: 'hybrid',
    eventPrioritySensitivity: 0.85,
    immediatePartialUpdate: true,
    immediateFullUpdate: false,
    eventQueueBudget: 28,
    maxEventQueueDelay: 18,
    eventCoalescing: true,
    adaptiveScheduling: true,
    staggeredScheduling: true,
    backgroundCognitiveBudget: 8,
    urgentCognitiveBudget: 20,
    partialCognitiveBudget: 20,
    cardDecisionBudget: 4,
    adaptationBudget: 2,
    maxBacklog: 320,
    maxCognitiveStateAge: 180,
    stateIntervals: { routine: 60, free: 36, social: 20, conflict: 8, combat: 3, background: 160, abstract: 320 },
  },
};

export function cloneFreqConfig(cfg: RzxFrequencyConfig): RzxFrequencyConfig {
  return { ...cfg, stateIntervals: { ...cfg.stateIntervals } };
}

export const DEFAULT_FREQ_CONFIG: RzxFrequencyConfig = cloneFreqConfig(FREQ_PRESETS.balanced);

export interface FreqParamMeta {
  key: Exclude<keyof RzxFrequencyConfig, 'presetId' | 'stateIntervals' | 'emergencyCardSelection' | 'eventProcessingMode' | 'immediatePartialUpdate' | 'immediateFullUpdate' | 'eventCoalescing' | 'adaptiveScheduling' | 'staggeredScheduling'>;
  group: 'population' | 'rzx' | 'cards' | 'events' | 'scheduler';
  label: string;
  desc: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  runtimeSafe: boolean;
}

export const FREQUENCY_PARAM_META: FreqParamMeta[] = [
  // Population
  { key: 'targetPopulation', group: 'population', label: 'Target Population', desc: 'Целевая численность NPC для тестов и стресс-генерации.', min: 20, max: 10000, step: 20, unit: 'NPC', runtimeSafe: true },
  { key: 'maxActiveNpc', group: 'population', label: 'Maximum Active NPC', desc: 'Максимум одновременно существующих NPC (не удаляет старых при превышении).', min: 40, max: 10000, step: 40, unit: 'NPC', runtimeSafe: true },
  { key: 'populationDensity', group: 'population', label: 'Population Density', desc: 'Множитель плотности распределения при спавне тестовой популяции.', min: 0.2, max: 3.0, step: 0.1, unit: '×', runtimeSafe: true },
  { key: 'adaptivePopThreshold', group: 'population', label: 'Adaptive Threshold', desc: 'Порог численности для усиления адаптивного замедления фона.', min: 10, max: 2000, step: 10, unit: 'NPC', runtimeSafe: true },
  { key: 'fullLodThreshold', group: 'population', label: '[Отключено] Full LOD Cap', desc: 'Невоенный LOD запрещён: все обычные NPC всегда симулируются индивидуально.', min: 8, max: 500, step: 4, unit: 'NPC', runtimeSafe: true },
  { key: 'backgroundLodThreshold', group: 'population', label: '[Отключено] Background LOD Cap', desc: 'Невоенный LOD запрещён: оптимизация выполняется только интервалами тиков.', min: 20, max: 2500, step: 20, unit: 'NPC', runtimeSafe: true },
  { key: 'fullLodRadius', group: 'population', label: '[Отключено] Full LOD Radius', desc: 'Дистанционный LOD отключён: расстояние до камеры не упрощает NPC.', min: 15, max: 260, step: 5, unit: 'м', runtimeSafe: true },
  { key: 'backgroundLodRadius', group: 'population', label: '[Отключено] Background LOD Radius', desc: 'Дистанционный LOD отключён: все невоенные NPC сохраняют полный RZX.', min: 60, max: 800, step: 20, unit: 'м', runtimeSafe: true },
  // RZX Component Intervals
  { key: 'fullCognitiveInterval', group: 'rzx', label: 'Full Cognitive Update', desc: 'Базовый интервал полного пересчёта RZX (DialecticField, мотивы, намерения).', min: 1, max: 200, step: 1, unit: 'тик', runtimeSafe: true },
  { key: 'partialCognitiveInterval', group: 'rzx', label: 'Partial Cognitive Update', desc: 'Интервал лёгкого обновления затронутых компонентов (мотивация/эмоции/угроза).', min: 1, max: 100, step: 1, unit: 'тик', runtimeSafe: true },
  { key: 'perceptionUpdateInterval', group: 'rzx', label: 'Perception Update', desc: 'Частота пересчёта локального восприятия и радиуса слуха/зрения.', min: 1, max: 80, step: 1, unit: 'тик', runtimeSafe: true },
  { key: 'memoryIntegrationInterval', group: 'rzx', label: 'Memory Integration', desc: 'Интервал затухания/интеграции эпизодической памяти и слухов.', min: 2, max: 160, step: 1, unit: 'тик', runtimeSafe: true },
  { key: 'socialUpdateInterval', group: 'rzx', label: 'Social Relationship Update', desc: 'Частота обновления зеркальных оценок и асимметричных отношений.', min: 2, max: 120, step: 1, unit: 'тик', runtimeSafe: true },
  { key: 'culturalAdaptationInterval', group: 'rzx', label: 'Meme / Cultural Adaptation', desc: 'Редкий интервал распространения мемов, сопротивления и гибридизации.', min: 4, max: 240, step: 2, unit: 'тик', runtimeSafe: true },
  { key: 'longTermStrategyInterval', group: 'rzx', label: 'Long-Term Strategy Update', desc: 'Интервал долгосрочных привычек, дипломатии и организационного дрейфа.', min: 6, max: 300, step: 2, unit: 'тик', runtimeSafe: true },
  // Card Controls
  { key: 'minCardSelectionInterval', group: 'cards', label: 'Min Card Selection Interval', desc: 'Минимальная пауза между выборами новой карточки действий NPC.', min: 2, max: 200, step: 1, unit: 'тик', runtimeSafe: true },
  { key: 'maxCardSelectionDelay', group: 'cards', label: 'Max Card Selection Delay', desc: 'Предельный срок до обязательной активации карточки (RZX не сбрасывает таймер).', min: 10, max: 400, step: 5, unit: 'тик', runtimeSafe: true },
  { key: 'cardEvalFrequency', group: 'cards', label: 'Card Eval Frequency', desc: 'Частота проверки готовности NPC к выбору карточки.', min: 1, max: 60, step: 1, unit: 'тик', runtimeSafe: true },
  { key: 'cardCooldownMultiplier', group: 'cards', label: 'Card Cooldown Multiplier', desc: 'Множитель индивидуальных кулдаунов (сохраняет семантику карточек).', min: 0.5, max: 3.0, step: 0.05, unit: '×', runtimeSafe: true },
  { key: 'actionInterruptionSensitivity', group: 'cards', label: 'Interruption Sensitivity', desc: 'Чувствительность прерывания текущей карточки при угрозе или событии.', min: 0.1, max: 1.0, step: 0.05, unit: '', runtimeSafe: true },
  // Event Controls
  { key: 'eventPrioritySensitivity', group: 'events', label: 'Priority Sensitivity', desc: 'Множитель чувствительности к значимости входящих событий.', min: 0.2, max: 2.0, step: 0.05, unit: '×', runtimeSafe: true },
  { key: 'eventQueueBudget', group: 'events', label: 'Event Queue Budget', desc: 'Максимум событий, обрабатываемых за один тик.', min: 4, max: 250, step: 4, unit: 'соб/тик', runtimeSafe: true },
  { key: 'maxEventQueueDelay', group: 'events', label: 'Max Event Queue Delay', desc: 'Максимально допустимая задержка события в очереди (до эскалации).', min: 1, max: 60, step: 1, unit: 'тик', runtimeSafe: true },
  // Scheduler Controls
  { key: 'backgroundCognitiveBudget', group: 'scheduler', label: 'Background RZX Budget', desc: 'Бюджет плановых полных пересчётов RZX за тик.', min: 1, max: 200, step: 1, unit: 'NPC/тик', runtimeSafe: true },
  { key: 'urgentCognitiveBudget', group: 'scheduler', label: 'Urgent RZX Budget', desc: 'Выделенный бюджет для срочных реакций (приоритеты 1–2).', min: 1, max: 160, step: 1, unit: 'NPC/тик', runtimeSafe: true },
  { key: 'partialCognitiveBudget', group: 'scheduler', label: 'Partial Update Budget', desc: 'Бюджет частичных когнитивных обновлений за тик.', min: 2, max: 300, step: 2, unit: 'NPC/тик', runtimeSafe: true },
  { key: 'cardDecisionBudget', group: 'scheduler', label: 'Card Decision Budget', desc: 'Максимум выборов карточек NPC за тик.', min: 1, max: 60, step: 1, unit: 'карточек', runtimeSafe: true },
  { key: 'adaptationBudget', group: 'scheduler', label: 'Adaptation Budget', desc: 'Бюджет долгосрочных культурных/стратегических операций за тик.', min: 1, max: 40, step: 1, unit: 'опер.', runtimeSafe: true },
  { key: 'maxBacklog', group: 'scheduler', label: 'Max Backlog', desc: 'Предел отложенных задач перед эскалацией и защитой от разрастания очереди.', min: 20, max: 1000, step: 10, unit: 'зад.', runtimeSafe: true },
  { key: 'maxCognitiveStateAge', group: 'scheduler', label: 'Max State Age', desc: 'Максимальный возраст когнитивного состояния NPC до принудительного приоритета.', min: 4, max: 300, step: 2, unit: 'тик', runtimeSafe: true },
];

export const STRESS_SCENARIO_LABELS: Record<RzxStressScenario, string> = {
  calm_settlement: 'Спокойное поселение',
  social_activity: 'Интенсивная социальная активность',
  mass_construction: 'Массовое строительство',
  major_conflict: 'Крупный конфликт',
  mass_battle: 'Массовое сражение',
  decree_spread: 'Массовое распространение указов',
  cultural_shift: 'Культурные изменения',
  mixed_factions: 'Смешанные фракции',
  mass_death: 'Массовая гибель NPC',
};

export function createEmptySubsystemTiming(): RzxSubsystemTiming {
  return {
    physics: 0,
    perception: 0,
    memory: 0,
    limbic: 0,
    pfc: 0,
    leftChannel: 0,
    rightChannel: 0,
    mirror: 0,
    dialecticField: 0,
    feedbackLoop: 0,
    memeSystem: 0,
    socialRelations: 0,
    cardEvaluation: 0,
    cardExecution: 0,
    eventProcessing: 0,
    governance: 0,
    advisor: 0,
    biology: 0,
    totalStepMs: 0,
  };
}

function createInitialTelemetrySample(): RzxTelemetrySample {
  return {
    tick: 0,
    timestamp: Date.now(),
    totalNpc: 0,
    aliveNpc: 0,
    fullLodNpc: 0,
    backgroundLodNpc: 0,
    abstractLodNpc: 0,
    rzxUpdatesPerSec: 0,
    partialUpdatesPerSec: 0,
    fullUpdatesPerSec: 0,
    cardSelectionsPerSec: 0,
    eventsProcessedPerSec: 0,
    avgCpuMsPerNpc: 0,
    stepMs: 0,
    fps: 60,
    frameTimeMs: 16.7,
    memoryMb: readHeapMemoryMb(),
    backlog: 0,
    deferredTasks: 0,
    processedTasks: 0,
    maxEventDelayTicks: 0,
    avgEventDelayTicks: 0,
    avgDecisionLatencyTicks: 0,
    missedDeadlines: 0,
    interruptedActions: 0,
    nonLodNpcCount: 0,
    nonMilitaryLodCount: 0,
    militaryParticipantCount: 0,
    armyGroupCount: 0,
    urgentUpdates: 0,
    avgUpdateIntervalTicks: 0,
    maxCognitiveStateAgeTicks: 0,
    subsystems: createEmptySubsystemTiming(),
  };
}

export function createInitialTelemetryState(): RzxTelemetryState {
  const latest = createInitialTelemetrySample();
  return {
    history: [],
    latest,
    windowStartTick: 0,
    windowStartMs: nowMs(),
    windowFullUpdates: 0,
    windowPartialUpdates: 0,
    windowUrgentUpdates: 0,
    windowCardSelections: 0,
    windowEventsProcessed: 0,
    windowDeferredTasks: 0,
    windowProcessedTasks: 0,
    windowMissedDeadlines: 0,
    windowInterruptedActions: 0,
    windowEventDelaysSum: 0,
    windowEventDelayCount: 0,
    windowMaxEventDelay: 0,
    windowDecisionLatencySum: 0,
    windowDecisionLatencyCount: 0,
    windowIntervalSum: 0,
    windowIntervalCount: 0,
    windowMaxCognitiveStateAge: 0,
    lastSubsystems: createEmptySubsystemTiming(),
    lastFps: 60,
    lastFrameTimeMs: 16.7,
    totalEventsDropped: 0,
    totalEventsExpired: 0,
    totalEventsCoalesced: 0,
    nonMilitaryLodViolations: [],
  };
}

export function createInitialFrequencyLabState(): RzxFrequencyLabState {
  return {
    devModeEnabled: false,
    config: cloneFreqConfig(FREQ_PRESETS.balanced),
    telemetry: createInitialTelemetryState(),
    lastFullLodCount: 0,
    lastBgLodCount: 0,
    lastAbstractLodCount: 0,
    lastNonMilitaryLodCount: 0,
    backlogCount: 0,
    lastTickTasksProcessed: 0,
    lastTickTasksDeferred: 0,
    lastTickEventsProcessed: 0,
    lastTickCardSelections: 0,
  };
}

export function ensureFrequencyLabState(state: WorldState): RzxFrequencyLabState {
  if (!state.freqLab) {
    state.freqLab = createInitialFrequencyLabState();
  } else {
    if (!state.freqLab.config) state.freqLab.config = cloneFreqConfig(FREQ_PRESETS.balanced);
    if (!state.freqLab.config.stateIntervals) {
      state.freqLab.config.stateIntervals = { ...FREQ_PRESETS.balanced.stateIntervals };
    }
    if (!state.freqLab.telemetry) state.freqLab.telemetry = createInitialTelemetryState();
    const t = state.freqLab.telemetry;
    if (!Array.isArray(t.history)) t.history = [];
    if (!t.latest) t.latest = createInitialTelemetrySample();
    if (typeof t.windowUrgentUpdates !== 'number') t.windowUrgentUpdates = 0;
    if (typeof t.windowIntervalSum !== 'number') t.windowIntervalSum = 0;
    if (typeof t.windowIntervalCount !== 'number') t.windowIntervalCount = 0;
    if (typeof t.windowMaxCognitiveStateAge !== 'number') t.windowMaxCognitiveStateAge = 0;
    if (!Array.isArray(t.nonMilitaryLodViolations)) t.nonMilitaryLodViolations = [];
    if (typeof state.freqLab.lastNonMilitaryLodCount !== 'number') state.freqLab.lastNonMilitaryLodCount = 0;
    if (!state.freqLab.telemetry.lastSubsystems) state.freqLab.telemetry.lastSubsystems = createEmptySubsystemTiming();
  }
  return state.freqLab;
}

/**
 * Stable deterministic phase offset derived purely from subject ID and world seed.
 * Adding/removing NPCs or reloading a save never reshuffles existing schedules.
 */
export function assignDeterministicPhase(subjectId: string, seed: number): number {
  return hashString(`${subjectId}#${seed}`) % 10000;
}

export function ensureSubjectScheduler(subject: Subject, seed: number, tick: number, cfg: RzxFrequencyConfig): SubjectSchedulerState {
  if (!subject.scheduler) {
    const phase = assignDeterministicPhase(subject.id, seed);
    const interval = Math.max(1, cfg.fullCognitiveInterval);
    subject.scheduler = {
      phaseOffset: phase,
      lastFullUpdateTick: Math.max(0, tick - (phase % interval)),
      lastPartialUpdateTick: Math.max(0, tick - (phase % Math.max(1, cfg.partialCognitiveInterval))),
      lastPerceptionTick: Math.max(0, tick - (phase % Math.max(1, cfg.perceptionUpdateInterval))),
      lastMemoryTick: Math.max(0, tick - (phase % Math.max(1, cfg.memoryIntegrationInterval))),
      lastSocialTick: Math.max(0, tick - (phase % Math.max(1, cfg.socialUpdateInterval))),
      lastCulturalTick: Math.max(0, tick - (phase % Math.max(1, cfg.culturalAdaptationInterval))),
      lastStrategyTick: Math.max(0, tick - (phase % Math.max(1, cfg.longTermStrategyInterval))),
      nextFullUpdateTick: tick + (phase % interval),
      overdueTicks: 0,
      behaviorState: 'routine',
      deferredCount: 0,
      lastDecisionLatencyTicks: 0,
      processedFullCount: 0,
      processedPartialCount: 0,
      processedEventsCount: 0,
    };
  }
  return subject.scheduler;
}

export function ensureSubjectCardScheduler(subject: Subject, seed: number, tick: number, cfg: RzxFrequencyConfig): SubjectCardSchedulerState {
  if (!subject.cardScheduler) {
    const phase = assignDeterministicPhase(subject.id, seed);
    const minI = Math.max(1, cfg.minCardSelectionInterval);
    const maxD = Math.max(minI, cfg.maxCardSelectionDelay);
    subject.cardScheduler = {
      status: 'ready',
      lastEvalTick: tick - Math.max(1, cfg.cardEvalFrequency) + (phase % Math.max(1, cfg.cardEvalFrequency)),
      // Never lock fresh NPCs behind a full minCardSelectionInterval before their first card selection!
      lastSelectionTick:
        subject.lastActionCardTick !== undefined
          ? subject.lastActionCardTick
          : tick - minI + (phase % Math.max(1, Math.min(minI, 12))),
      // Mandatory selection timer starts staggered by phase and is NEVER reset by RZX updates
      mandatorySelectDueTick: tick + (phase % maxD),
      currentCardId: subject.lastActionCardId,
      currentCardEndTick: subject.lastActionCardId ? tick + (phase % Math.max(4, minI)) : tick,
      interruptible: true,
      interruptedCount: 0,
      impossibleCount: 0,
      selectionDelayTicks: 0,
    };
  }
  return subject.cardScheduler;
}

/**
 * Safely migrate live NPC schedules when config changes without losing timers,
 * resetting memory, canceling active cards, or dropping queued events.
 */
export function updateFrequencyConfig(state: WorldState, patch: Partial<RzxFrequencyConfig>, markCustom = true): RzxFrequencyConfig {
  const lab = ensureFrequencyLabState(state);
  const next: RzxFrequencyConfig = {
    ...lab.config,
    ...patch,
    stateIntervals: {
      ...lab.config.stateIntervals,
      ...(patch.stateIntervals ?? {}),
    },
  };
  if (markCustom && !patch.presetId) {
    next.presetId = 'custom';
  }
  next.fullCognitiveInterval = clamp(Math.round(next.fullCognitiveInterval), 1, 200);
  next.partialCognitiveInterval = clamp(Math.round(next.partialCognitiveInterval), 1, 100);
  next.perceptionUpdateInterval = clamp(Math.round(next.perceptionUpdateInterval), 1, 80);
  next.memoryIntegrationInterval = clamp(Math.round(next.memoryIntegrationInterval), 2, 160);
  next.socialUpdateInterval = clamp(Math.round(next.socialUpdateInterval), 2, 120);
  next.culturalAdaptationInterval = clamp(Math.round(next.culturalAdaptationInterval), 4, 240);
  next.longTermStrategyInterval = clamp(Math.round(next.longTermStrategyInterval), 6, 300);
  next.minCardSelectionInterval = clamp(Math.round(next.minCardSelectionInterval), 2, 200);
  next.maxCardSelectionDelay = clamp(Math.round(next.maxCardSelectionDelay), next.minCardSelectionInterval, 400);
  next.cardEvalFrequency = clamp(Math.round(next.cardEvalFrequency), 1, 60);
  next.cardCooldownMultiplier = clamp(Number(next.cardCooldownMultiplier), 0.5, 3.0);
  next.maxCognitiveStateAge = clamp(Math.round(next.maxCognitiveStateAge), 4, 300);
  next.maxBacklog = clamp(Math.round(next.maxBacklog), 20, 1000);
  next.backgroundCognitiveBudget = clamp(Math.round(next.backgroundCognitiveBudget), 1, 200);
  next.urgentCognitiveBudget = clamp(Math.round(next.urgentCognitiveBudget), 1, 160);
  next.partialCognitiveBudget = clamp(Math.round(next.partialCognitiveBudget), 2, 300);
  next.cardDecisionBudget = clamp(Math.round(next.cardDecisionBudget), 1, 60);
  next.adaptationBudget = clamp(Math.round(next.adaptationBudget), 1, 40);
  lab.config = next;

  // Smoothly migrate active schedules while keeping staggered phases intact
  for (const s of state.subjects) {
    if (!s.alive) continue;
    const sched = ensureSubjectScheduler(s, state.seed, state.tick, next);
    const interval = computeAdaptiveFullInterval(next, s, 0, sched.behaviorState);
    const phaseMod = next.staggeredScheduling ? sched.phaseOffset % interval : 0;
    const naturalNext = sched.lastFullUpdateTick + interval;
    // Clamp next update inside [tick, tick + interval + phaseMod] without synchronizing everyone onto `tick`
    if (naturalNext > state.tick + interval * 2) {
      sched.nextFullUpdateTick = state.tick + (next.staggeredScheduling ? (phaseMod || 1) : interval);
    } else if (naturalNext <= state.tick) {
      sched.nextFullUpdateTick = state.tick + (next.staggeredScheduling ? phaseMod % Math.max(1, Math.min(interval, 6)) : 0);
    } else {
      sched.nextFullUpdateTick = naturalNext;
    }

    const cs = ensureSubjectCardScheduler(s, state.seed, state.tick, next);
    // NEVER extend an already overdue mandatory deadline — only pull in if maxCardSelectionDelay shrank
    const capDue = cs.lastSelectionTick + next.maxCardSelectionDelay;
    if (cs.mandatorySelectDueTick > capDue) {
      cs.mandatorySelectDueTick = Math.max(state.tick, capDue);
    }
  }
  return next;
}

export function applyFrequencyPreset(state: WorldState, presetId: Exclude<RzxFreqPresetId, 'custom'>): RzxFrequencyConfig {
  const preset = cloneFreqConfig(FREQ_PRESETS[presetId]);
  return updateFrequencyConfig(state, preset, false);
}

export function resetFrequencyDefaults(state: WorldState): RzxFrequencyConfig {
  return applyFrequencyPreset(state, 'balanced');
}

// ============================================================================
// EVENT-DRIVEN RZX DISPATCHER (Priority 1..8, Coalescing, TTL, Non-Dropping Critical)
// ============================================================================

const EVENT_PRIORITY_DEFAULTS: Record<
  RzxEventKind,
  { priority: RzxCognitiveEvent['priority']; sig: number; urg: number; ttl: number; comps: RzxCognitiveComponent[] }
> = {
  critical_threat: { priority: 1, sig: 1.0, urg: 1.0, ttl: 24, comps: ['threat', 'emotion', 'intent', 'availability'] },
  immediate_danger: { priority: 1, sig: 0.96, urg: 0.95, ttl: 20, comps: ['threat', 'emotion', 'intent'] },
  damage_taken: { priority: 2, sig: 0.92, urg: 0.95, ttl: 18, comps: ['threat', 'emotion', 'availability', 'intent'] },
  attack: { priority: 2, sig: 0.9, urg: 0.9, ttl: 18, comps: ['threat', 'emotion', 'social', 'intent'] },
  ally_death: { priority: 3, sig: 0.88, urg: 0.72, ttl: 48, comps: ['emotion', 'social', 'memory', 'motivation'] },
  obligation_breached: { priority: 3, sig: 0.72, urg: 0.65, ttl: 40, comps: ['motivation', 'social', 'memory'] },
  decree_received: { priority: 4, sig: 0.76, urg: 0.7, ttl: 60, comps: ['motivation', 'intent', 'memory'] },
  message_received: { priority: 4, sig: 0.65, urg: 0.55, ttl: 50, comps: ['memory', 'social', 'intent'] },
  resource_changed: { priority: 5, sig: 0.58, urg: 0.5, ttl: 36, comps: ['availability', 'motivation'] },
  action_condition_changed: { priority: 5, sig: 0.6, urg: 0.58, ttl: 28, comps: ['availability', 'intent'] },
  object_spotted: { priority: 5, sig: 0.52, urg: 0.42, ttl: 30, comps: ['perception', 'motivation'] },
  mass_incident: { priority: 2, sig: 0.86, urg: 0.82, ttl: 36, comps: ['threat', 'perception', 'emotion'] },
  social_interaction: { priority: 6, sig: 0.42, urg: 0.3, ttl: 32, comps: ['social', 'memory'] },
  minor_observation: { priority: 7, sig: 0.25, urg: 0.15, ttl: 24, comps: ['perception'] },
};

export function enqueueRzxEvent(
  state: WorldState,
  recipient: Subject,
  kind: RzxEventKind,
  sourceId: string,
  payload?: string,
  overrides?: Partial<Pick<RzxCognitiveEvent, 'priority' | 'significance' | 'urgency' | 'radius' | 'expiresTick' | 'affectedComponents'>>,
): RzxCognitiveEvent {
  const lab = ensureFrequencyLabState(state);
  const meta = EVENT_PRIORITY_DEFAULTS[kind];
  const sens = lab.config.eventPrioritySensitivity;
  const sig = clamp((overrides?.significance ?? meta.sig) * sens, 0.05, 1.0);
  const urg = clamp((overrides?.urgency ?? meta.urg) * sens, 0.05, 1.0);
  const priority = overrides?.priority ?? meta.priority;
  const coalesceKey = `${recipient.id}|${kind}|${sourceId}`;

  if (!recipient.pendingEvents) recipient.pendingEvents = [];

  if (lab.config.eventCoalescing) {
    const existing = recipient.pendingEvents.find((e) => e.coalesceKey === coalesceKey);
    if (existing) {
      existing.coalescedCount += 1;
      existing.significance = Math.max(existing.significance, sig);
      existing.urgency = Math.max(existing.urgency, urg);
      existing.priority = Math.min(existing.priority, priority) as RzxCognitiveEvent['priority'];
      existing.expiresTick = Math.max(existing.expiresTick, overrides?.expiresTick ?? state.tick + meta.ttl);
      if (payload) existing.payload = payload;
      lab.telemetry.totalEventsCoalesced += 1;
      return existing;
    }
  }

  const evt: RzxCognitiveEvent = {
    id: `re-${state.nextId++}`,
    kind,
    sourceId,
    recipientId: recipient.id,
    createdTick: state.tick,
    expiresTick: overrides?.expiresTick ?? state.tick + meta.ttl,
    significance: sig,
    urgency: urg,
    priority,
    radius: overrides?.radius ?? 24,
    affectedComponents: overrides?.affectedComponents ?? [...meta.comps],
    coalesceKey,
    coalescedCount: 1,
    payload,
  };

  recipient.pendingEvents.push(evt);
  // Bounded per-subject queue: drop ONLY the lowest-priority oldest event, never critical (1-2)!
  if (recipient.pendingEvents.length > MAX_SUBJECT_EVENTS) {
    let dropIdx = -1;
    let worstPri = 0;
    for (let i = 0; i < recipient.pendingEvents.length; i++) {
      const e = recipient.pendingEvents[i];
      if (e.priority >= 3 && e.priority >= worstPri) {
        worstPri = e.priority;
        dropIdx = i;
      }
    }
    if (dropIdx >= 0) {
      recipient.pendingEvents.splice(dropIdx, 1);
      lab.telemetry.totalEventsDropped += 1;
    }
  }

  // Flag scheduler urgency hint if priority is high
  if (priority <= 2 && recipient.scheduler) {
    recipient.scheduler.pendingUrgentReason = kind;
  }
  if (priority <= 2 && lab.config.emergencyCardSelection && recipient.cardScheduler) {
    recipient.cardScheduler.status = 'urgent_reaction';
    recipient.cardScheduler.lastInterruptReason = kind;
  }
  return evt;
}

export function broadcastRzxEvent(
  state: WorldState,
  center: { x: number; z: number },
  radius: number,
  kind: RzxEventKind,
  sourceId: string,
  payload?: string,
  maxRecipients = 40,
): number {
  let count = 0;
  const r2 = radius * radius;
  for (const s of state.subjects) {
    if (!s.alive || s.id === sourceId) continue;
    const dx = s.pos.x - center.x;
    const dz = s.pos.z - center.z;
    if (dx * dx + dz * dz <= r2) {
      enqueueRzxEvent(state, s, kind, sourceId, payload, { radius });
      count++;
      if (count >= maxRecipients) break;
    }
  }
  return count;
}

/**
 * Determine NPC's current behavioral state for the Tick-Based RZX Scheduler.
 * NEVER depends on distance to player or non-military LOD — driven strictly by individual state.
 */
export function computeNpcBehaviorState(
  subject: Subject,
  hasActiveSkirmish: boolean,
  _distToPlayer: number,
  _cfg: RzxFrequencyConfig,
): NpcBehaviorState {
  const isUndead = (subject.species ?? 'human') === 'undead';
  const criticalNeed =
    (!isUndead && (subject.energy < 0.24 || subject.hydration < 0.24 || subject.fatigue > 0.9)) ||
    subject.warmth < 0.22;
  if (hasActiveSkirmish || criticalNeed || (subject.pendingEvents?.some((e) => e.priority <= 2) ?? false)) {
    return 'combat';
  }
  if (
    subject.rzx.limbic.threat > 0.56 ||
    subject.rzx.prefrontal.conflictLoad > 0.54 ||
    (subject.pendingEvents?.some((e) => e.priority === 3) ?? false)
  ) {
    return 'conflict';
  }
  const act = subject.rzx.sharedIntent.actionKind;
  if (act === 'converse' || act === 'trade-fair' || act === 'escort-envoy' || act === 'deliver') return 'social';
  if (act === 'rest' || act === 'observe' || act === 'seek-shelter') return 'free';
  return 'routine';
}

/**
 * Compute adaptive full-RZX update interval for an NPC, factoring state,
 * uncertainty/contradiction load, pending events, CPU load factor, and max state age.
 */
export function computeAdaptiveFullInterval(
  cfg: RzxFrequencyConfig,
  subject: Subject,
  cpuLoadFactor: number, // 0..1+ (1 = near or over frame budget)
  behaviorState?: NpcBehaviorState,
): number {
  const bState = behaviorState ?? subject.scheduler?.behaviorState ?? 'routine';
  if (!cfg.adaptiveScheduling) {
    return Math.max(1, cfg.fullCognitiveInterval);
  }
  let interval = cfg.stateIntervals[bState] ?? cfg.fullCognitiveInterval;

  // Blend slightly with user's baseline fullCognitiveInterval slider so moving it ALWAYS has a real effect!
  const ratio = cfg.fullCognitiveInterval / Math.max(1, FREQ_PRESETS.balanced.fullCognitiveInterval);
  interval = Math.max(1, Math.round(interval * clamp(ratio, 0.25, 4.0)));

  // Higher contradiction or uncertainty -> tighten interval
  const conflict = subject.rzx.prefrontal.conflictLoad;
  if (conflict > 0.55) interval = Math.max(1, Math.round(interval * 0.65));

  // Pending medium/high events tighten interval
  const evtCount = subject.pendingEvents?.length ?? 0;
  if (evtCount >= 3) interval = Math.max(1, Math.round(interval * 0.7));

  // High CPU load gently stretches non-combat intervals
  if (cpuLoadFactor > 0.7 && bState !== 'combat') {
    interval = Math.round(interval * (1 + (cpuLoadFactor - 0.7) * 0.9));
  }

  return clamp(interval, 1, Math.max(1, cfg.maxCognitiveStateAge));
}

/**
 * Architectural Policy: NON-MILITARY LOD IS COMPLETELY DISABLED.
 * Every ordinary NPC (and every non-military group/expedition/caravan/settlement)
 * ALWAYS remains in full individual RZX simulation ('full').
 * Performance optimization for regular NPCs is handled strictly via tick scheduling intervals.
 * Collective LOD exists EXCLUSIVELY on military ArmyEntity / CommandNode driven by discipline.
 */
export function assignAdaptiveLod(
  _subject: Subject,
  _distToPlayer: number,
  _cfg: RzxFrequencyConfig,
  _fullCount: number,
  _bgCount: number,
): 'full' | 'background' | 'abstract' {
  return 'full';
}

/**
 * Independent Card Decision Scheduler status check.
 * Strictly guarantees RZX updates never reset mandatorySelectDueTick.
 */
export function evaluateCardSchedulerReadiness(
  subject: Subject,
  tick: number,
  cfg: RzxFrequencyConfig,
): { shouldSelect: boolean; urgent: boolean; status: CardDecisionStatus; reason: string } {
  const cs = subject.cardScheduler;
  if (!cs) return { shouldSelect: true, urgent: false, status: 'ready', reason: 'init' };

  // Incapacitated / detained
  if ((subject.detainedUntilTick && subject.detainedUntilTick > tick) || subject.escortedByGuardId) {
    cs.status = 'incapacitated';
    return { shouldSelect: false, urgent: false, status: 'incapacitated', reason: 'detained' };
  }

  const hasCriticalEvt = Boolean(subject.pendingEvents?.some((e) => e.priority <= 2));
  const interruptThreshold = clamp(1.05 - cfg.actionInterruptionSensitivity * 0.65, 0.35, 0.95);
  const highThreat = subject.rzx.limbic.threat >= interruptThreshold;

  // Emergency interruption if allowed & urgent
  if (cfg.emergencyCardSelection && (hasCriticalEvt || highThreat) && cs.interruptible && tick - cs.lastSelectionTick >= 2) {
    cs.status = 'urgent_reaction';
    cs.interruptedCount += 1;
    cs.lastInterruptReason = hasCriticalEvt ? 'critical_event' : 'high_threat';
    return { shouldSelect: true, urgent: true, status: 'urgent_reaction', reason: cs.lastInterruptReason };
  }

  // Mandatory activation deadline reached (anti-infinite-reset guarantee!)
  if (tick >= cs.mandatorySelectDueTick) {
    cs.status = 'ready';
    return { shouldSelect: true, urgent: false, status: 'ready', reason: 'mandatory_due' };
  }

  // Respect current card execution duration
  if (cs.currentCardId && tick < cs.currentCardEndTick) {
    cs.status = 'executing';
    return { shouldSelect: false, urgent: false, status: 'executing', reason: 'active_card' };
  }

  // Enforce minimum selection interval
  if (tick - cs.lastSelectionTick < cfg.minCardSelectionInterval) {
    cs.status = 'waiting';
    return { shouldSelect: false, urgent: false, status: 'waiting', reason: 'min_interval' };
  }

  // Check evaluation frequency gate
  if (tick - cs.lastEvalTick < cfg.cardEvalFrequency) {
    return { shouldSelect: false, urgent: false, status: cs.status, reason: 'eval_gate' };
  }

  cs.lastEvalTick = tick;
  cs.status = 'ready';
  return { shouldSelect: true, urgent: false, status: 'ready', reason: 'scheduled_eval' };
}

export function markCardSelected(
  subject: Subject,
  cardId: string,
  durationTicks: number,
  tick: number,
  cfg: RzxFrequencyConfig,
): void {
  const cs = subject.cardScheduler;
  if (!cs) return;
  const delay = Math.max(0, tick - Math.max(cs.lastSelectionTick + cfg.minCardSelectionInterval, tick));
  cs.selectionDelayTicks = Math.max(0, tick - cs.mandatorySelectDueTick);
  if (tick > cs.mandatorySelectDueTick + 1 && delay === 0) {
    cs.selectionDelayTicks = tick - cs.mandatorySelectDueTick;
  }
  cs.currentCardId = cardId;
  cs.lastSelectionTick = tick;
  cs.lastEvalTick = tick;
  cs.currentCardEndTick = tick + Math.max(4, Math.round(durationTicks));
  cs.mandatorySelectDueTick = tick + Math.max(cfg.minCardSelectionInterval, cfg.maxCardSelectionDelay);
  cs.status = 'executing';
}

/**
 * Flush rolling telemetry window into a history sample roughly every ~0.5s or 1+ tick.
 */
export function recordTelemetrySample(
  state: WorldState,
  subsystems: RzxSubsystemTiming,
  stepMs: number,
): void {
  const lab = ensureFrequencyLabState(state);
  const tel = lab.telemetry;
  tel.lastSubsystems = { ...subsystems };

  const now = nowMs();
  const elapsedSec = Math.max(0.05, (now - tel.windowStartMs) / 1000);
  const shouldFlush = now - tel.windowStartMs >= 450 || state.tick - tel.windowStartTick >= 4;
  if (!shouldFlush) return;

  let aliveNpc = 0;
  for (const s of state.subjects) {
    if (s.alive) aliveNpc++;
  }

  const fullPerSec = Number((tel.windowFullUpdates / elapsedSec).toFixed(1));
  const partialPerSec = Number((tel.windowPartialUpdates / elapsedSec).toFixed(1));
  const cardPerSec = Number((tel.windowCardSelections / elapsedSec).toFixed(1));
  const evtPerSec = Number((tel.windowEventsProcessed / elapsedSec).toFixed(1));
  const avgEvtDelay = tel.windowEventDelayCount > 0 ? Number((tel.windowEventDelaysSum / tel.windowEventDelayCount).toFixed(2)) : 0;
  const avgDecisionLat = tel.windowDecisionLatencyCount > 0 ? Number((tel.windowDecisionLatencySum / tel.windowDecisionLatencyCount).toFixed(2)) : 0;

  const pa = state.politicsAndArmies as PoliticsAndArmiesState | undefined;
  const armyGroupCount = pa?.armies.length ?? 0;
  const militaryParticipantCount = pa?.armies.reduce((acc, a) => acc + a.memberIds.length, 0) ?? 0;
  const avgInterval = tel.windowIntervalCount > 0 ? Number((tel.windowIntervalSum / tel.windowIntervalCount).toFixed(2)) : 0;

  const sample: RzxTelemetrySample = {
    tick: state.tick,
    timestamp: Date.now(),
    totalNpc: state.subjects.length,
    aliveNpc,
    fullLodNpc: lab.lastFullLodCount,
    backgroundLodNpc: 0,
    abstractLodNpc: 0,
    rzxUpdatesPerSec: Number((fullPerSec + partialPerSec).toFixed(1)),
    partialUpdatesPerSec: partialPerSec,
    fullUpdatesPerSec: fullPerSec,
    cardSelectionsPerSec: cardPerSec,
    eventsProcessedPerSec: evtPerSec,
    avgCpuMsPerNpc: aliveNpc > 0 ? Number((stepMs / aliveNpc).toFixed(4)) : 0,
    stepMs: Number(stepMs.toFixed(3)),
    fps: Number(tel.lastFps.toFixed(1)),
    frameTimeMs: Number(tel.lastFrameTimeMs.toFixed(2)),
    memoryMb: readHeapMemoryMb(),
    backlog: lab.backlogCount,
    deferredTasks: tel.windowDeferredTasks,
    processedTasks: tel.windowProcessedTasks,
    maxEventDelayTicks: tel.windowMaxEventDelay,
    avgEventDelayTicks: avgEvtDelay,
    avgDecisionLatencyTicks: avgDecisionLat,
    missedDeadlines: tel.windowMissedDeadlines,
    interruptedActions: tel.windowInterruptedActions,
    nonLodNpcCount: aliveNpc,
    nonMilitaryLodCount: lab.lastNonMilitaryLodCount,
    militaryParticipantCount,
    armyGroupCount,
    urgentUpdates: tel.windowUrgentUpdates,
    avgUpdateIntervalTicks: avgInterval,
    maxCognitiveStateAgeTicks: tel.windowMaxCognitiveStateAge,
    subsystems: { ...subsystems },
  };

  tel.latest = sample;
  tel.history.push(sample);
  if (tel.history.length > MAX_TELEMETRY_HISTORY) {
    tel.history.shift();
  }

  tel.windowStartTick = state.tick;
  tel.windowStartMs = now;
  tel.windowFullUpdates = 0;
  tel.windowPartialUpdates = 0;
  tel.windowUrgentUpdates = 0;
  tel.windowCardSelections = 0;
  tel.windowEventsProcessed = 0;
  tel.windowDeferredTasks = 0;
  tel.windowProcessedTasks = 0;
  tel.windowMissedDeadlines = 0;
  tel.windowInterruptedActions = 0;
  tel.windowEventDelaysSum = 0;
  tel.windowEventDelayCount = 0;
  tel.windowMaxEventDelay = 0;
  tel.windowDecisionLatencySum = 0;
  tel.windowDecisionLatencyCount = 0;
  tel.windowIntervalSum = 0;
  tel.windowIntervalCount = 0;
  tel.windowMaxCognitiveStateAge = 0;
}

export function updateEngineFrameMetrics(state: WorldState, frameTimeMs: number): void {
  const lab = ensureFrequencyLabState(state);
  const smoothed = lab.telemetry.lastFrameTimeMs * 0.85 + frameTimeMs * 0.15;
  lab.telemetry.lastFrameTimeMs = smoothed;
  lab.telemetry.lastFps = smoothed > 0.1 ? Math.min(240, 1000 / smoothed) : 60;
}

// ============================================================================
// POPULATION STRESS HELPER (Strictly for Dev Lab / Stress Tests)
// ============================================================================

export function populateSubjectsForStressTest(
  state: WorldState,
  targetAliveCount: number,
  density = 1.0,
): number {
  const lab = ensureFrequencyLabState(state);
  const clampedTarget = clamp(Math.round(targetAliveCount), 10, 10000);
  let aliveCount = 0;
  for (const s of state.subjects) {
    if (s.alive) aliveCount++;
  }
  if (aliveCount >= clampedTarget) return aliveCount;

  const template = state.subjects.find((s) => s.alive) ?? state.subjects[0];
  if (!template || state.hubs.length === 0) return aliveCount;

  const spread = 16 / Math.max(0.2, Math.sqrt(density));
  const needed = clampedTarget - aliveCount;
  for (let i = 0; i < needed; i++) {
    const idx = state.nextId++;
    const hub = state.hubs[idx % state.hubs.length];
    const angle = (idx * 2.3999) % (Math.PI * 2);
    const radius = 3 + ((idx * 7) % 100) * 0.01 * spread;
    const id = `stress-${idx}`;
    const clonedRzx = {
      ...template.rzx,
      tokens: Object.fromEntries(
        Object.entries(template.rzx.tokens).map(([k, v]) => [k, { ...v }]),
      ) as Subject['rzx']['tokens'],
      limbic: { ...template.rzx.limbic },
      prefrontal: { ...template.rzx.prefrontal },
      leftChannel: { ...template.rzx.leftChannel, activeConcepts: [...template.rzx.leftChannel.activeConcepts] },
      rightChannel: { ...template.rzx.rightChannel },
      mirror: {},
      sharedIntent: { ...template.rzx.sharedIntent, id: `int-init-${idx}` },
      lastFeedback: [],
    };
    const npc: Subject = {
      id,
      name: `Испытуемый #${idx}`,
      silhouette: template.silhouette,
      homeHubId: hub.id,
      factionId: hub.factionId ?? 'faction-player',
      loyalty: 0.65,
      aggression: 0.18 + ((idx % 7) * 0.03),
      kills: 0,
      pos: { x: hub.pos.x + Math.cos(angle) * radius, z: hub.pos.z + Math.sin(angle) * radius },
      vel: { x: 0, z: 0 },
      heading: angle,
      speed: 2.35,
      energy: 0.82,
      hydration: 0.85,
      fatigue: 0.12,
      warmth: 0.82,
      integrity: 1.0,
      alive: true,
      experience: { forage: 0.3, observe: 0.25 },
      pack: { grain: 2, timber: 0, stone: 0, water: 2, tools: 0 },
      carriedMessageIds: [],
      rzx: clonedRzx,
      memories: [],
      relations: {},
      recentActions: ['observe'],
      gaitPhase: (idx % 6) * 0.9,
      dwellTimer: 1 + (idx % 5),
      lastConverseTick: -10,
      talkPulse: 0,
      observedTendency: 'стресс-субъект',
      cognitionLod: 'full',
      species: hub.foundingSpecies ?? state.playerSpecies ?? 'human',
      actionCardRepertoire: template.actionCardRepertoire ? [...template.actionCardRepertoire] : undefined,
      actionCooldowns: {},
      decreeKnowledge: {},
      pendingEvents: [],
    };
    npc.scheduler = ensureSubjectScheduler(npc, state.seed, state.tick, lab.config);
    npc.cardScheduler = ensureSubjectCardScheduler(npc, state.seed, state.tick, lab.config);
    state.subjects.push(npc);
    aliveCount++;
  }
  return aliveCount;
}

// ============================================================================
// BEHAVIORAL DEGRADATION MONITOR (10 Reproducible Reaction Scenarios + Sweep)
// ============================================================================

const MANDATORY_SCENARIOS: Array<{
  id: string;
  labelRu: string;
  eventKind: RzxEventKind;
  priority: RzxCognitiveEvent['priority'];
  severity: number;
  groupSize: number;
}> = [
  { id: 'threat_work', labelRu: '1. Угроза во время работы', eventKind: 'critical_threat', priority: 1, severity: 0.95, groupSize: 1 },
  { id: 'hit_walk', labelRu: '2. Удар во время ходьбы', eventKind: 'damage_taken', priority: 2, severity: 0.92, groupSize: 1 },
  { id: 'ally_death', labelRu: '3. Гибель близкого союзника', eventKind: 'ally_death', priority: 3, severity: 0.88, groupSize: 1 },
  { id: 'enemy_approach', labelRu: '4. Приближение противника', eventKind: 'attack', priority: 2, severity: 0.82, groupSize: 1 },
  { id: 'urgent_decree', labelRu: '5. Получение срочного указа', eventKind: 'decree_received', priority: 4, severity: 0.78, groupSize: 1 },
  { id: 'lost_resource', labelRu: '6. Потеря доступа к ресурсу', eventKind: 'resource_changed', priority: 5, severity: 0.68, groupSize: 1 },
  { id: 'obligation_breach', labelRu: '7. Нарушение обязательства', eventKind: 'obligation_breached', priority: 3, severity: 0.74, groupSize: 1 },
  { id: 'dual_interaction', labelRu: '8. Одновременное взаимодействие двух NPC', eventKind: 'social_interaction', priority: 6, severity: 0.52, groupSize: 2 },
  { id: 'social_under_shift', labelRu: '9. Соц. контакт при смене обстановки', eventKind: 'action_condition_changed', priority: 5, severity: 0.65, groupSize: 2 },
  { id: 'mass_incident', labelRu: '10. Реакция группы на общий инцидент', eventKind: 'mass_incident', priority: 2, severity: 0.88, groupSize: 12 },
];

function simulateScenarioReaction(
  cfg: RzxFrequencyConfig,
  scenario: (typeof MANDATORY_SCENARIOS)[number],
  seed: number,
  overrideInterval?: number,
  forceScheduledOnly?: boolean,
): {
  reactionTicks: number;
  protectedRate: number;
  uselessRate: number;
  conflicts: number;
  interrupted: number;
  cardDelay: number;
  lostEvents: number;
  collectiveStability: number;
  socialQuality: number;
  updatesPerNpc: number;
  cpuMs: number;
} {
  const t0 = nowMs();
  const baseInterval = overrideInterval ?? cfg.fullCognitiveInterval;
  const maxSimTicks = Math.max(40, Math.min(260, baseInterval + 30));
  const useEventDriven = !forceScheduledOnly && cfg.eventProcessingMode !== 'scheduled_only';
  const ttl = EVENT_PRIORITY_DEFAULTS[scenario.eventKind].ttl;

  let reactionSum = 0;
  let protectedCount = 0;
  let uselessTicks = 0;
  let lostEvents = 0;
  let conflicts = 0;
  let interrupted = 0;
  let cardDelaySum = 0;
  let updatesTotal = 0;

  for (let i = 0; i < scenario.groupSize; i++) {
    const phase = hashString(`sc-${scenario.id}-${seed}-${i}`) % Math.max(1, baseInterval);
    const eventTick = 5;
    let reactedTick = -1;

    for (let t = 0; t < maxSimTicks; t++) {
      const scheduledDue = (t + phase) % Math.max(1, baseInterval) === 0;
      const partialDue = (t + phase) % Math.max(1, cfg.partialCognitiveInterval) === 0;
      if (scheduledDue) updatesTotal++;

      if (t >= eventTick && reactedTick < 0) {
        const age = t - eventTick;
        if (age > ttl && !scheduledDue) {
          lostEvents++;
          reactedTick = t;
          break;
        }
        // Immediate event-driven reaction
        const canImmediate =
          useEventDriven &&
          ((cfg.immediateFullUpdate && scenario.priority <= 3) ||
            (cfg.immediatePartialUpdate && scenario.priority <= 5) ||
            (cfg.eventProcessingMode === 'event_first' && scenario.priority <= 6));

        if (canImmediate) {
          const delayFromBudget = scenario.groupSize > cfg.urgentCognitiveBudget ? Math.ceil(i / Math.max(1, cfg.urgentCognitiveBudget)) : 0;
          if (age >= delayFromBudget) {
            reactedTick = t;
            updatesTotal++;
            if (scenario.priority <= 2 && cfg.emergencyCardSelection) interrupted++;
            break;
          }
        }
        if (scheduledDue || (partialDue && scenario.priority <= 4 && useEventDriven)) {
          reactedTick = t;
          if (scenario.priority <= 2) interrupted++;
          break;
        }
        uselessTicks++;
      }
    }

    if (reactedTick < 0) {
      reactedTick = maxSimTicks;
      lostEvents++;
    }
    const latency = Math.max(0, reactedTick - eventTick);
    reactionSum += latency;
    if (latency <= Math.max(4, cfg.maxEventQueueDelay)) protectedCount++;
    if (latency > 10 && scenario.priority <= 3) conflicts++;
    cardDelaySum += Math.min(cfg.maxCardSelectionDelay, Math.max(0, latency + Math.round(cfg.minCardSelectionInterval * 0.12)));
  }

  const g = scenario.groupSize;
  const avgLat = reactionSum / g;
  const protectedRate = protectedCount / g;
  const uselessRate = clamp(uselessTicks / Math.max(1, g * Math.max(1, baseInterval)), 0, 1);
  const collectiveStability = clamp(1 - avgLat / 45 - lostEvents * 0.15, 0.1, 1);
  const socialQuality = clamp(1 - avgLat / 60 - conflicts * 0.08, 0.1, 1);

  return {
    reactionTicks: Number(avgLat.toFixed(2)),
    protectedRate: Number(protectedRate.toFixed(2)),
    uselessRate: Number(uselessRate.toFixed(2)),
    conflicts,
    interrupted,
    cardDelay: Number((cardDelaySum / g).toFixed(1)),
    lostEvents,
    collectiveStability: Number(collectiveStability.toFixed(2)),
    socialQuality: Number(socialQuality.toFixed(2)),
    updatesPerNpc: Number((updatesTotal / g).toFixed(2)),
    cpuMs: Number((nowMs() - t0).toFixed(3)),
  };
}

export function runBehavioralDegradationSuite(
  baselineCfg: RzxFrequencyConfig,
  testCfg: RzxFrequencyConfig,
  seed: number,
): RzxBehavioralBenchmarkResult {
  const scenarios: RzxDegradationScenarioResult[] = MANDATORY_SCENARIOS.map((sc) => {
    const base = simulateScenarioReaction(baselineCfg, sc, seed);
    const test = simulateScenarioReaction(testCfg, sc, seed);
    const delta = Number((test.reactionTicks - base.reactionTicks).toFixed(2));
    const degraded =
      delta > 4 ||
      test.lostEvents > base.lostEvents ||
      test.protectedRate < base.protectedRate - 0.2;
    return {
      scenarioId: sc.id,
      labelRu: sc.labelRu,
      baselineReactionTicks: base.reactionTicks,
      testReactionTicks: test.reactionTicks,
      deltaTicks: delta,
      baselineProtectedRate: base.protectedRate,
      testProtectedRate: test.protectedRate,
      uselessContinuationRate: test.uselessRate,
      intentConflicts: test.conflicts,
      interruptedActions: test.interrupted,
      cardDelayTicks: test.cardDelay,
      lostOrExpiredEvents: test.lostEvents,
      collectiveStability: test.collectiveStability,
      socialQuality: test.socialQuality,
      degraded,
    };
  });

  // Compare intervals 1, 2, 5, 10, 25, 50, 100, 200 with & without immediate event-driven reaction
  const sweepIntervals = [1, 2, 5, 10, 25, 50, 100, 200];
  const threatScenario = MANDATORY_SCENARIOS[0];
  const intervalSweep: RzxIntervalSweepPoint[] = sweepIntervals.map((iv) => {
    const ev = simulateScenarioReaction(testCfg, threatScenario, seed, iv, false);
    const sch = simulateScenarioReaction(testCfg, threatScenario, seed, iv, true);
    return {
      interval: iv,
      eventDrivenReactionTicks: ev.reactionTicks,
      scheduledOnlyReactionTicks: sch.reactionTicks,
      updatesPerNpc: ev.updatesPerNpc,
      cpuMs: Number((ev.cpuMs + sch.cpuMs).toFixed(3)),
    };
  });

  const avgDelta = scenarios.reduce((a, b) => a + b.deltaTicks, 0) / scenarios.length;
  const maxDelta = Math.max(...scenarios.map((s) => s.deltaTicks));
  const degradedCount = scenarios.filter((s) => s.degraded).length;
  const avgStability = scenarios.reduce((a, b) => a + b.collectiveStability, 0) / scenarios.length;
  const totalLost = scenarios.reduce((a, b) => a + b.lostOrExpiredEvents, 0);

  let verdictRu = 'Оптимизация сохраняет причинность и своевременные реакции.';
  if (degradedCount >= 4 || totalLost >= 2) {
    verdictRu = 'Заметная деградация: рекомендуется включить immediatePartialUpdate или сократить интервалы.';
  } else if (degradedCount >= 1) {
    verdictRu = `Небольшое ухудшение в ${degradedCount} сценариях — проверьте задержки и бюджеты событий.`;
  }

  return {
    seed,
    baselinePreset: baselineCfg.presetId,
    testPreset: testCfg.presetId,
    scenarios,
    intervalSweep,
    summary: {
      avgReactionDeltaTicks: Number(avgDelta.toFixed(2)),
      maxReactionDeltaTicks: Number(maxDelta.toFixed(2)),
      degradedScenariosCount: degradedCount,
      totalScenarios: scenarios.length,
      avgCollectiveStability: Number(avgStability.toFixed(2)),
      totalLostEvents: totalLost,
      verdictRu,
    },
  };
}

// ============================================================================
// POPULATION STRESS TEST (100 .. 10000 NPC, Wall-Clock Safe)
// ============================================================================

export function runPopulationStressTest(
  createWorldFn: (seed: number) => WorldState,
  stepWorldFn: (state: WorldState, dt: number) => void,
  config: RzxFrequencyConfig,
  scenario: RzxStressScenario,
  levels: number[] = [100, 250, 500, 1000, 2000, 5000, 10000],
  seed = 20261224,
  ticksPerLevel = 6,
  maxWallMsPerLevel = 900,
): RzxStressLevelResult[] {
  const results: RzxStressLevelResult[] = [];
  for (const level of levels) {
    const w = createWorldFn(seed);
    updateFrequencyConfig(w, { ...cloneFreqConfig(config), maxActiveNpc: Math.max(config.maxActiveNpc, level) }, false);
    const actualNpc = populateSubjectsForStressTest(w, level, config.populationDensity);

    // Apply scenario perturbation so measurements reflect real workload!
    if (scenario === 'mass_battle' || scenario === 'major_conflict') {
      broadcastRzxEvent(w, w.player.pos, 600, scenario === 'mass_battle' ? 'attack' : 'critical_threat', 'stress-source', scenario, Math.min(actualNpc, 600));
    } else if (scenario === 'social_activity') {
      broadcastRzxEvent(w, w.player.pos, 600, 'social_interaction', 'stress-social', scenario, Math.min(actualNpc, 600));
    } else if (scenario === 'decree_spread') {
      broadcastRzxEvent(w, w.player.pos, 600, 'decree_received', 'stress-decree', scenario, Math.min(actualNpc, 600));
    } else if (scenario === 'mass_death') {
      broadcastRzxEvent(w, w.player.pos, 600, 'ally_death', 'stress-loss', scenario, Math.min(actualNpc, 400));
    } else if (scenario === 'mass_construction') {
      for (const h of w.hubs) {
        h.stores.timber = 180;
        h.stores.stone = 180;
      }
    }

    let totalMs = 0;
    let peakMs = 0;
    let ticksRun = 0;
    let fullSum = 0;
    let partialSum = 0;
    let evtSum = 0;
    let backlogSum = 0;
    let abortedSlow = false;
    const tLevelStart = nowMs();

    for (let k = 0; k < ticksPerLevel; k++) {
      // Advance 0.6s so a discrete cognitive tick fires each iteration
      const t0 = nowMs();
      stepWorldFn(w, 0.08);
      const stepDt = nowMs() - t0;
      totalMs += stepDt;
      if (stepDt > peakMs) peakMs = stepDt;
      const lab = ensureFrequencyLabState(w);
      fullSum += lab.telemetry.latest.fullUpdatesPerSec > 0 ? lab.lastTickTasksProcessed : 0;
      partialSum += lab.telemetry.windowPartialUpdates;
      evtSum += lab.lastTickEventsProcessed;
      backlogSum += lab.backlogCount;
      ticksRun++;
      if (nowMs() - tLevelStart > maxWallMsPerLevel) {
        abortedSlow = true;
        break;
      }
    }

    const lab = ensureFrequencyLabState(w);
    const avgStepMs = ticksRun > 0 ? totalMs / ticksRun : 0;
    const estFps = avgStepMs > 0.1 ? Math.min(120, Math.round(1000 / Math.max(8.3, avgStepMs))) : 120;
    results.push({
      targetNpc: level,
      actualNpc,
      ticksRun,
      avgStepMs: Number(avgStepMs.toFixed(2)),
      peakStepMs: Number(peakMs.toFixed(2)),
      estimatedFps: estFps,
      avgCpuPerNpcUs: actualNpc > 0 ? Number(((avgStepMs * 1000) / actualNpc).toFixed(2)) : 0,
      memoryMb: readHeapMemoryMb(),
      fullLod: lab.lastFullLodCount,
      bgLod: lab.lastBgLodCount,
      abstractLod: lab.lastAbstractLodCount,
      fullUpdatesPerTick: Number((fullSum / Math.max(1, ticksRun)).toFixed(1)),
      partialUpdatesPerTick: Number((partialSum / Math.max(1, ticksRun)).toFixed(1)),
      eventsProcessedPerTick: Number((evtSum / Math.max(1, ticksRun)).toFixed(1)),
      avgEventDelayTicks: lab.telemetry.latest.avgEventDelayTicks,
      avgBacklog: Number((backlogSum / Math.max(1, ticksRun)).toFixed(1)),
      abortedSlow,
    });

    // If a level was already severely slow (>800ms per step), stop scaling further to avoid freezing UI
    if (abortedSlow && avgStepMs > 280) {
      break;
    }
  }
  return results;
}

// ============================================================================
// EXPERIMENT RECORDER & COMPARISON (localStorage persisted)
// ============================================================================

export function buildExperimentRecord(
  state: WorldState,
  name: string,
  scenario: string,
  degradedCount?: number,
): RzxExperimentRecord {
  const lab = ensureFrequencyLabState(state);
  const tel = lab.telemetry.latest;
  const hw =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? `${navigator.hardwareConcurrency} cores`
      : 'unknown';
  return {
    id: `exp-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: name.trim() || `Опыт ${lab.config.presetId} (${tel.aliveNpc} NPC)`,
    createdAt: new Date().toISOString(),
    scenario,
    seed: state.seed,
    initialPopulation: tel.aliveNpc || state.subjects.filter((s) => s.alive).length,
    durationTicks: state.tick,
    config: cloneFreqConfig(lab.config),
    hardwareHint: hw,
    performance: {
      avgStepMs: tel.stepMs,
      fps: tel.fps,
      memoryMb: tel.memoryMb,
      avgCpuMsPerNpc: tel.avgCpuMsPerNpc,
      rzxUpdatesPerSec: tel.rzxUpdatesPerSec,
      avgBacklog: tel.backlog,
      avgEventDelayTicks: tel.avgEventDelayTicks,
      fullLod: tel.fullLodNpc,
      bgLod: tel.backgroundLodNpc,
      abstractLod: tel.abstractLodNpc,
    },
    behavior: {
      avgDecisionLatencyTicks: tel.avgDecisionLatencyTicks,
      missedDeadlines: tel.missedDeadlines,
      interruptedActions: tel.interruptedActions,
      collectiveStability: clamp(1 - tel.avgEventDelayTicks * 0.03 - tel.missedDeadlines * 0.02, 0.1, 1),
      socialQuality: clamp(1 - tel.avgDecisionLatencyTicks * 0.025, 0.1, 1),
      degradedScenariosCount: degradedCount,
    },
  };
}

export function loadExperiments(): RzxExperimentRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(EXPERIMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RzxExperimentRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveExperiment(record: RzxExperimentRecord): RzxExperimentRecord[] {
  const list = [record, ...loadExperiments()].slice(0, 40);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(EXPERIMENTS_STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore quota errors
  }
  return list;
}

export function deleteExperiment(id: string): RzxExperimentRecord[] {
  const list = loadExperiments().filter((e) => e.id !== id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(EXPERIMENTS_STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore
  }
  return list;
}

export interface ExperimentComparison {
  compatible: boolean;
  warning?: string;
  stepMsDelta: number;
  stepMsPct: number;
  fpsDelta: number;
  delayDelta: number;
  backlogDelta: number;
  memoryDeltaMb: number | null;
  stabilityDelta: number;
}

export function compareExperiments(a: RzxExperimentRecord, b: RzxExperimentRecord): ExperimentComparison {
  const compatible = a.scenario === b.scenario;
  const warning = compatible
    ? undefined
    : `Разные сценарии («${a.scenario}» vs «${b.scenario}») — прямое сравнение некорректно.`;
  const stepMsDelta = Number((b.performance.avgStepMs - a.performance.avgStepMs).toFixed(2));
  const stepMsPct =
    a.performance.avgStepMs > 0.01
      ? Number(((stepMsDelta / a.performance.avgStepMs) * 100).toFixed(1))
      : 0;
  const memoryDeltaMb =
    a.performance.memoryMb !== null && b.performance.memoryMb !== null
      ? Number((b.performance.memoryMb - a.performance.memoryMb).toFixed(1))
      : null;

  return {
    compatible,
    warning,
    stepMsDelta,
    stepMsPct,
    fpsDelta: Number((b.performance.fps - a.performance.fps).toFixed(1)),
    delayDelta: Number((b.performance.avgEventDelayTicks - a.performance.avgEventDelayTicks).toFixed(2)),
    backlogDelta: Number((b.performance.avgBacklog - a.performance.avgBacklog).toFixed(1)),
    memoryDeltaMb,
    stabilityDelta: Number((b.behavior.collectiveStability - a.behavior.collectiveStability).toFixed(2)),
  };
}
