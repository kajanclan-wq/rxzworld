import React, { useMemo, useState } from 'react';
import { Activity, Gauge, Play, RotateCcw, Save, Sliders, Trash2, Users, X, Zap } from 'lucide-react';
import {
  applyFrequencyPreset,
  buildExperimentRecord,
  cloneFreqConfig,
  compareExperiments,
  deleteExperiment,
  ensureFrequencyLabState,
  FREQ_PRESET_LABELS,
  FREQ_PRESETS,
  FREQUENCY_PARAM_META,
  loadExperiments,
  populateSubjectsForStressTest,
  resetFrequencyDefaults,
  runBehavioralDegradationSuite,
  runPopulationStressTest,
  saveExperiment,
  STRESS_SCENARIO_LABELS,
  updateFrequencyConfig,
} from '../sim/frequencyLab';
import { createInitialWorld, stepWorld } from '../sim/world';
import type {
  RzxBehavioralBenchmarkResult,
  RzxEventProcessingMode,
  RzxExperimentRecord,
  RzxFreqPresetId,
  RzxFrequencyConfig,
  RzxStressLevelResult,
  RzxStressScenario,
  RzxSubsystemTiming,
  WorldState,
} from '../sim/types';

interface FrequencyLabModalProps {
  world: WorldState;
  onClose: () => void;
  onWorldMutated: () => void;
  onNotify: (msg: string) => void;
}

type LabTab = 'controls' | 'telemetry' | 'degradation' | 'stress' | 'experiments';

const SUBSYSTEM_LABELS: Array<[keyof RzxSubsystemTiming, string, string]> = [
  ['physics', 'Физика / движение', '#8ea077'],
  ['perception', 'Perception (восприятие)', '#6c9cb5'],
  ['memory', 'Memory (память)', '#7f89b8'],
  ['limbic', 'Limbic (эмоции/угроза)', '#c97a57'],
  ['pfc', 'PFC (фокус/конфликт)', '#d9a14a'],
  ['dialecticField', 'DialecticField (токены)', '#d98a36'],
  ['leftChannel', 'Left Cognitive Channel', '#b59a6c'],
  ['rightChannel', 'Right Action Channel', '#8ab08a'],
  ['mirror', 'Mirror System', '#a682b0'],
  ['eventProcessing', 'Event Processing', '#d46a6a'],
  ['socialRelations', 'Social Relations', '#77a8a3'],
  ['memeSystem', 'Meme / Cultural / Org', '#c49664'],
  ['cardEvaluation', 'Card Evaluation', '#c9b35b'],
  ['cardExecution', 'Card Execution', '#a3894b'],
  ['governance', 'Governance / Couriers', '#8f7e6b'],
  ['advisor', 'RZX Advisor', '#7d9370'],
  ['biology', 'Species Biology', '#6e8c78'],
];

const GROUP_LABELS: Record<string, string> = {
  population: 'Популяция и LOD',
  rzx: 'Частоты компонентов RZX',
  cards: 'Планировщик карточек',
  events: 'Событийный RZX',
  scheduler: 'Бюджет и планировщик',
};

const Sparkline: React.FC<{
  values: number[];
  color: string;
  height?: number;
  label: string;
  unit?: string;
}> = ({ values, color, height = 42, label, unit = '' }) => {
  const max = Math.max(1, ...values);
  const last = values.length > 0 ? values[values.length - 1] : 0;
  const pts = values
    .map((v, i) => {
      const x = values.length > 1 ? (i / (values.length - 1)) * 220 : 220;
      const y = height - 4 - (v / max) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <div
      className="p-2.5 rounded"
      style={{ backgroundColor: 'rgba(12,14,11,0.85)', border: '1px solid rgba(200,180,138,0.18)' }}
    >
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span style={{ color: '#b7ad98' }}>{label}</span>
        <span className="font-mono-num font-semibold" style={{ color }}>
          {last.toFixed(last >= 100 ? 0 : 1)}
          {unit}
        </span>
      </div>
      <svg viewBox={`0 0 220 ${height}`} className="w-full" style={{ height }}>
        <line x1="0" y1={height - 4} x2="220" y2={height - 4} stroke="rgba(200,180,138,0.12)" strokeWidth="1" />
        {values.length > 1 && (
          <polyline fill="none" stroke={color} strokeWidth="1.8" points={pts} />
        )}
      </svg>
    </div>
  );
};

export const FrequencyLabModal: React.FC<FrequencyLabModalProps> = ({
  world,
  onClose,
  onWorldMutated,
  onNotify,
}) => {
  const lab = ensureFrequencyLabState(world);
  const cfg = lab.config;
  const tel = lab.telemetry;
  const latest = tel.latest;

  const [tab, setTab] = useState<LabTab>('controls');
  const [groupFilter, setGroupFilter] = useState<string>('all');

  // Degradation monitor state
  const [basePreset, setBasePreset] = useState<Exclude<RzxFreqPresetId, 'custom'>>('high_fidelity');
  const [testPreset, setTestPreset] = useState<RzxFreqPresetId>(cfg.presetId);
  const [benchResult, setBenchResult] = useState<RzxBehavioralBenchmarkResult | null>(null);

  // Stress test state
  const [stressScenario, setStressScenario] = useState<RzxStressScenario>('calm_settlement');
  const [stressMaxLevel, setStressMaxLevel] = useState<number>(1000);
  const [stressResults, setStressResults] = useState<RzxStressLevelResult[]>([]);
  const [stressRunning, setStressRunning] = useState(false);

  // Experiments state
  const [experiments, setExperiments] = useState<RzxExperimentRecord[]>(() => loadExperiments());
  const [expName, setExpName] = useState('');
  const [compareAId, setCompareAId] = useState<string>('');
  const [compareBId, setCompareBId] = useState<string>('');

  const updateParam = <K extends keyof RzxFrequencyConfig>(key: K, value: RzxFrequencyConfig[K]) => {
    updateFrequencyConfig(world, { [key]: value } as Partial<RzxFrequencyConfig>, true);
    onWorldMutated();
  };

  const handlePreset = (presetId: Exclude<RzxFreqPresetId, 'custom'>) => {
    applyFrequencyPreset(world, presetId);
    onWorldMutated();
    onNotify(`Пресет применён: ${FREQ_PRESET_LABELS[presetId].title}`);
  };

  const handleReset = () => {
    resetFrequencyDefaults(world);
    onWorldMutated();
    onNotify('Параметры планировщика сброшены к Balanced');
  };

  const handlePopulateTest = (count: number) => {
    const actual = populateSubjectsForStressTest(world, count, cfg.populationDensity);
    onWorldMutated();
    onNotify(`Популяция теста увеличена до ${actual} NPC (старые не удалялись)`);
  };

  const handleRunDegradation = () => {
    const baseCfg = cloneFreqConfig(FREQ_PRESETS[basePreset]);
    const cmpCfg = testPreset === 'custom' ? cloneFreqConfig(cfg) : cloneFreqConfig(FREQ_PRESETS[testPreset]);
    const res = runBehavioralDegradationSuite(baseCfg, cmpCfg, world.seed);
    setBenchResult(res);
    onNotify(res.summary.verdictRu);
  };

  const handleRunStress = () => {
    setStressRunning(true);
    window.setTimeout(() => {
      try {
        const allLevels = [100, 250, 500, 1000, 2000, 5000, 10000].filter((l) => l <= stressMaxLevel);
        const res = runPopulationStressTest(
          (seed) => createInitialWorld(seed),
          stepWorld,
          cfg,
          stressScenario,
          allLevels,
          world.seed,
          5,
          700,
        );
        setStressResults(res);
        onNotify(`Стресс-тест завершён: ${res.length} уровней (${STRESS_SCENARIO_LABELS[stressScenario]})`);
      } finally {
        setStressRunning(false);
      }
    }, 30);
  };

  const handleSaveExperiment = () => {
    const rec = buildExperimentRecord(world, expName, stressScenario, benchResult?.summary.degradedScenariosCount);
    const next = saveExperiment(rec);
    setExperiments(next);
    setExpName('');
    onNotify(`Эксперимент сохранён: ${rec.name}`);
  };

  const handleLoadExperiment = (rec: RzxExperimentRecord) => {
    updateFrequencyConfig(world, cloneFreqConfig(rec.config), false);
    onWorldMutated();
    onNotify(`Загружен профиль опыта «${rec.name}»`);
  };

  const handleDeleteExperiment = (id: string) => {
    setExperiments(deleteExperiment(id));
  };

  const comparison = useMemo(() => {
    const a = experiments.find((e) => e.id === compareAId);
    const b = experiments.find((e) => e.id === compareBId);
    if (!a || !b || a.id === b.id) return null;
    return { a, b, diff: compareExperiments(a, b) };
  }, [experiments, compareAId, compareBId]);

  const maxSubMs = Math.max(
    0.05,
    ...SUBSYSTEM_LABELS.map(([k]) => tel.lastSubsystems[k] ?? 0),
  );

  const visibleParams = useMemo(
    () => (groupFilter === 'all' ? FREQUENCY_PARAM_META : FREQUENCY_PARAM_META.filter((p) => p.group === groupFilter)),
    [groupFilter],
  );

  const totalLod = Math.max(1, latest.fullLodNpc + latest.backgroundLodNpc + latest.abstractLodNpc);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 pointer-events-auto"
      style={{ backgroundColor: 'rgba(8, 10, 8, 0.78)' }}
      role="dialog"
      aria-label="RZX Frequency Lab — Панель разработчика"
    >
      <div
        className="w-full max-w-[1060px] h-[88vh] flex flex-col rounded-lg shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'rgba(18, 20, 16, 0.99)',
          border: '1px solid rgba(217, 138, 54, 0.45)',
          color: '#ede4d0',
        }}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5"
          style={{ borderBottom: '1px solid rgba(200,180,138,0.22)', backgroundColor: 'rgba(12,14,11,0.9)' }}
        >
          <div className="flex items-center gap-3">
            <Gauge className="w-5 h-5" style={{ color: '#d98a36' }} />
            <div>
              <h2 className="font-display text-base sm:text-lg tracking-wide">
                RZX Frequency Lab · Панель разработчика
              </h2>
              <p className="text-[11px]" style={{ color: '#b7ad98' }}>
                Тик <span className="font-mono-num">{world.tick}</span> ·{' '}
                <span className="font-mono-num">{latest.aliveNpc}</span> NPC · пресет{' '}
                <span className="font-semibold" style={{ color: '#d98a36' }}>
                  {FREQ_PRESET_LABELS[cfg.presetId].title}
                </span>{' '}
                · шаг <span className="font-mono-num">{latest.stepMs.toFixed(2)} ms</span> ·{' '}
                <span className="font-mono-num">{latest.fps.toFixed(0)} FPS</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded cursor-pointer hover:bg-white/10"
              style={{ border: '1px solid rgba(200,180,138,0.25)', color: '#c8b48a' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сброс</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть RZX Frequency Lab"
              className="p-1.5 rounded cursor-pointer hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className="flex items-center gap-1 px-4 py-2 overflow-x-auto text-xs"
          style={{ borderBottom: '1px solid rgba(200,180,138,0.18)', backgroundColor: 'rgba(14,16,12,0.65)' }}
          role="tablist"
        >
          {(
            [
              ['controls', 'Конфиг', Sliders],
              ['telemetry', 'Телеметрия', Activity],
              ['degradation', 'Деградация', Zap],
              ['stress', 'Стресс-тест', Users],
              ['experiments', 'Опыты', Save],
            ] as Array<[LabTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded font-medium cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: tab === id ? 'rgba(217,138,54,0.24)' : 'transparent',
                border: tab === id ? '1px solid rgba(217,138,54,0.5)' : '1px solid transparent',
                color: tab === id ? '#f4e8cd' : '#b7ad98',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto rzx-scroll p-4 sm:p-5 space-y-5 text-xs">
          {/* ============ CONTROLS TAB ============ */}
          {tab === 'controls' && (
            <>
              {/* Presets */}
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-wider" style={{ color: '#c8b48a' }}>
                  Пресеты планировщика (применяются на лету без потери памяти и таймеров)
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
                  {(['high_fidelity', 'balanced', 'high_population', 'extreme_optimization', 'custom'] as RzxFreqPresetId[]).map((pid) => {
                    const active = cfg.presetId === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        disabled={pid === 'custom'}
                        onClick={() => pid !== 'custom' && handlePreset(pid)}
                        className="text-left p-2.5 rounded cursor-pointer disabled:cursor-default transition-colors"
                        style={{
                          backgroundColor: active ? 'rgba(217,138,54,0.22)' : 'rgba(12,14,11,0.75)',
                          border: active ? '1px solid rgba(217,138,54,0.7)' : '1px solid rgba(200,180,138,0.18)',
                        }}
                      >
                        <div className="font-semibold text-xs" style={{ color: active ? '#f6dfb2' : '#ede4d0' }}>
                          {FREQ_PRESET_LABELS[pid].title}
                        </div>
                        <div className="text-[10px] mt-1 leading-snug" style={{ color: '#a89f8b' }}>
                          {FREQ_PRESET_LABELS[pid].desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick toggles & Event processing mode */}
              <div
                className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded"
                style={{ backgroundColor: 'rgba(12,14,11,0.7)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{ color: '#c8b48a' }}>Режим событий (Event RZX)</div>
                  <select
                    aria-label="Event Processing Mode"
                    value={cfg.eventProcessingMode}
                    onChange={(e) => updateParam('eventProcessingMode', e.target.value as RzxEventProcessingMode)}
                    className="w-full px-2.5 py-1.5 rounded text-xs"
                    style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.25)', color: '#ede4d0' }}
                  >
                    <option value="hybrid">Hybrid (плановый + событийный)</option>
                    <option value="event_first">Event First (макс. скорость реакции)</option>
                    <option value="scheduled_only">Scheduled Only (сравнение без событий)</option>
                  </select>
                </div>

                <div className="flex flex-wrap gap-2 items-center md:col-span-2">
                  {(
                    [
                      ['adaptiveScheduling', 'Adaptive Scheduling'],
                      ['staggeredScheduling', 'Staggered Phases'],
                      ['immediatePartialUpdate', 'Immediate Partial'],
                      ['immediateFullUpdate', 'Immediate Full'],
                      ['eventCoalescing', 'Event Coalescing'],
                      ['emergencyCardSelection', 'Emergency Card'],
                    ] as Array<[keyof RzxFrequencyConfig, string]>
                  ).map(([k, label]) => {
                    const on = Boolean(cfg[k]);
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => updateParam(k, !on)}
                        className="px-2.5 py-1.5 rounded text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: on ? 'rgba(130,150,106,0.28)' : 'rgba(26,24,20,0.9)',
                          border: on ? '1px solid rgba(130,150,106,0.65)' : '1px solid rgba(200,180,138,0.2)',
                          color: on ? '#dce8ca' : '#9c9380',
                        }}
                      >
                        {label}: {on ? 'ON' : 'OFF'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick dev population spawner (strictly explicit) */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded"
                style={{ backgroundColor: 'rgba(12,14,11,0.7)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <span className="text-[11px]" style={{ color: '#c8b48a' }}>
                  Тестовый спавн NPC в живой мир (только для Developer Mode; существующие NPC сохраняются):
                </span>
                <div className="flex items-center gap-1.5">
                  {[100, 250, 500, 1000].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => handlePopulateTest(cnt)}
                      className="px-2.5 py-1 rounded text-[11px] font-mono-num cursor-pointer hover:bg-white/10"
                      style={{ border: '1px solid rgba(217,138,54,0.4)', color: '#f2e0be' }}
                    >
                      +{cnt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Group Filter */}
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'population', 'rzx', 'cards', 'events', 'scheduler'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupFilter(g)}
                    className="px-2.5 py-1 rounded text-[11px] cursor-pointer"
                    style={{
                      backgroundColor: groupFilter === g ? 'rgba(200,180,138,0.2)' : 'transparent',
                      border: '1px solid rgba(200,180,138,0.2)',
                      color: groupFilter === g ? '#ede4d0' : '#a89f8b',
                    }}
                  >
                    {g === 'all' ? 'Все параметры' : GROUP_LABELS[g]}
                  </button>
                ))}
              </div>

              {/* Sliders Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {visibleParams.map((meta) => {
                  const val = Number(cfg[meta.key]);
                  return (
                    <div
                      key={meta.key}
                      className="p-3 rounded space-y-1.5"
                      style={{ backgroundColor: 'rgba(12,14,11,0.75)', border: '1px solid rgba(200,180,138,0.16)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-xs" style={{ color: '#f4e8cd' }}>{meta.label}</span>
                        <span className="font-mono-num text-xs font-semibold" style={{ color: '#d98a36' }}>
                          {meta.step < 1 ? val.toFixed(2) : val} {meta.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label={meta.label}
                        min={meta.min}
                        max={meta.max}
                        step={meta.step}
                        value={val}
                        onChange={(e) => updateParam(meta.key, Number(e.target.value))}
                        className="w-full accent-[#d98a36] cursor-pointer"
                      />
                      <div className="flex items-center justify-between text-[10px]" style={{ color: '#9c9380' }}>
                        <span>{meta.desc}</span>
                        <span className="font-mono-num shrink-0 ml-2">
                          {meta.min}–{meta.max}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Adaptive State Policy Table */}
              <div
                className="p-3.5 rounded space-y-2"
                style={{ backgroundColor: 'rgba(12,14,11,0.75)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <div className="font-semibold text-xs" style={{ color: '#c8b48a' }}>
                  Политика адаптивной частоты по состояниям NPC (интервалы в тиках)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {(Object.keys(cfg.stateIntervals) as Array<keyof typeof cfg.stateIntervals>).map((stKey) => (
                    <label key={stKey} className="space-y-1">
                      <span className="text-[10px] uppercase" style={{ color: '#a89f8b' }}>{stKey}</span>
                      <input
                        type="number"
                        min={1}
                        max={400}
                        value={cfg.stateIntervals[stKey]}
                        onChange={(e) => {
                          updateFrequencyConfig(
                            world,
                            { stateIntervals: { ...cfg.stateIntervals, [stKey]: Math.max(1, Number(e.target.value) || 1) } },
                            true,
                          );
                          onWorldMutated();
                        }}
                        className="w-full px-2 py-1 rounded font-mono-num text-xs"
                        style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.22)', color: '#ede4d0' }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ============ TELEMETRY TAB ============ */}
          {tab === 'telemetry' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {[
                  ['Total / Alive', `${latest.totalNpc} / ${latest.aliveNpc}`, '#ede4d0'],
                  ['RZX / sec', `${latest.rzxUpdatesPerSec.toFixed(1)}`, '#d98a36'],
                  ['Full / Partial', `${latest.fullUpdatesPerSec.toFixed(0)} / ${latest.partialUpdatesPerSec.toFixed(0)}`, '#c9b35b'],
                  ['Cards / sec', `${latest.cardSelectionsPerSec.toFixed(1)}`, '#8ea077'],
                  ['Events / sec', `${latest.eventsProcessedPerSec.toFixed(1)}`, '#6c9cb5'],
                  ['CPU / NPC', `${(latest.avgCpuMsPerNpc * 1000).toFixed(1)} µs`, '#c97a57'],
                  ['Frame / FPS', `${latest.frameTimeMs.toFixed(1)}ms · ${latest.fps.toFixed(0)}`, '#8ab08a'],
                  ['Memory', latest.memoryMb !== null ? `${latest.memoryMb} MB` : 'n/a', '#a682b0'],
                  ['Backlog', `${latest.backlog}`, latest.backlog > cfg.maxBacklog * 0.7 ? '#d46a6a' : '#ede4d0'],
                  ['Evt Delay (avg/max)', `${latest.avgEventDelayTicks} / ${latest.maxEventDelayTicks}`, '#6c9cb5'],
                  ['Decision Lat', `${latest.avgDecisionLatencyTicks} т`, '#d9a14a'],
                  ['Missed / Interr.', `${latest.missedDeadlines} / ${latest.interruptedActions}`, '#d46a6a'],
                ].map(([label, val, color]) => (
                  <div
                    key={label}
                    className="p-2.5 rounded"
                    style={{ backgroundColor: 'rgba(12,14,11,0.85)', border: '1px solid rgba(200,180,138,0.16)' }}
                  >
                    <div className="text-[10px]" style={{ color: '#9c9380' }}>{label}</div>
                    <div className="font-mono-num text-sm font-semibold mt-0.5" style={{ color }}>{val}</div>
                  </div>
                ))}
              </div>

              {/* Tick-Based Policy & Military-Only LOD Bar */}
              <div
                className="p-3 rounded space-y-2"
                style={{ backgroundColor: 'rgba(12,14,11,0.85)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: '#c8b48a' }}>Политика LOD: невоенный LOD отключён (оптимизация тиками)</span>
                  <span className="font-mono-num">
                    Полный RZX: {latest.nonLodNpcCount || latest.fullLodNpc} · Невоенный LOD: {latest.nonMilitaryLodCount} · В армиях: {latest.militaryParticipantCount} ({latest.armyGroupCount} арм.)
                  </span>
                </div>
                <div className="w-full h-3 rounded overflow-hidden flex" style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
                  <div style={{ width: `${(latest.fullLodNpc / totalLod) * 100}%`, backgroundColor: '#d98a36' }} />
                </div>
                <div className="flex flex-wrap gap-4 text-[10px] font-mono-num" style={{ color: '#a89f8b' }}>
                  <span>Обработано: {latest.processedTasks}</span>
                  <span>Отложено: {latest.deferredTasks}</span>
                  <span>Внеочередн.: {latest.urgentUpdates}</span>
                  <span>Ср. интервал: {latest.avgUpdateIntervalTicks} т.</span>
                  <span>Макс. возраст RZX: {latest.maxCognitiveStateAgeTicks} т.</span>
                  <span>Склеено событий: {tel.totalEventsCoalesced}</span>
                  <span>Истекло: {tel.totalEventsExpired}</span>
                </div>
              </div>

              {/* Rolling Sparkline Graphs */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <Sparkline label="Шаг симуляции (Step CPU)" unit=" ms" color="#d98a36" values={tel.history.map((h) => h.stepMs)} />
                <Sparkline label="FPS" unit="" color="#8ea077" values={tel.history.map((h) => h.fps)} />
                <Sparkline label="Обновления RZX/сек" unit="" color="#c9b35b" values={tel.history.map((h) => h.rzxUpdatesPerSec)} />
                <Sparkline label="Backlog планировщика" unit="" color="#d46a6a" values={tel.history.map((h) => h.backlog)} />
              </div>

              {/* Subsystem CPU Breakdown */}
              <div
                className="p-3.5 rounded space-y-2"
                style={{ backgroundColor: 'rgba(12,14,11,0.85)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold" style={{ color: '#c8b48a' }}>
                    Фактическое время CPU по подсистемам (performance.now)
                  </span>
                  <span className="font-mono-num" style={{ color: '#d98a36' }}>
                    Итого шаг: {tel.lastSubsystems.totalStepMs.toFixed(3)} ms
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5">
                  {SUBSYSTEM_LABELS.map(([key, label, color]) => {
                    const ms = tel.lastSubsystems[key] ?? 0;
                    const pct = Math.min(100, (ms / maxSubMs) * 100);
                    return (
                      <div key={key} className="space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span style={{ color: '#d7cebb' }}>{label}</span>
                          <span className="font-mono-num" style={{ color }}>{ms.toFixed(3)} ms</span>
                        </div>
                        <div className="h-1.5 rounded overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
                          <div className="h-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ============ DEGRADATION MONITOR TAB ============ */}
          {tab === 'degradation' && (
            <>
              <div
                className="flex flex-wrap items-end gap-3 p-3.5 rounded"
                style={{ backgroundColor: 'rgba(12,14,11,0.8)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <label className="space-y-1">
                  <span className="text-[10px] uppercase" style={{ color: '#a89f8b' }}>Эталон (Baseline)</span>
                  <select
                    value={basePreset}
                    onChange={(e) => setBasePreset(e.target.value as Exclude<RzxFreqPresetId, 'custom'>)}
                    className="block px-2.5 py-1.5 rounded text-xs"
                    style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.25)', color: '#ede4d0' }}
                  >
                    {(['high_fidelity', 'balanced', 'high_population', 'extreme_optimization'] as const).map((p) => (
                      <option key={p} value={p}>{FREQ_PRESET_LABELS[p].title}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase" style={{ color: '#a89f8b' }}>Сравниваемая конфигурация</span>
                  <select
                    value={testPreset}
                    onChange={(e) => setTestPreset(e.target.value as RzxFreqPresetId)}
                    className="block px-2.5 py-1.5 rounded text-xs"
                    style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.25)', color: '#ede4d0' }}
                  >
                    {(['high_fidelity', 'balanced', 'high_population', 'extreme_optimization', 'custom'] as const).map((p) => (
                      <option key={p} value={p}>{FREQ_PRESET_LABELS[p].title}</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={handleRunDegradation}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded font-semibold cursor-pointer"
                  style={{ backgroundColor: '#d98a36', color: '#171612' }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Запустить 10 сценариев</span>
                </button>
              </div>

              {benchResult && (
                <>
                  <div
                    className="p-3 rounded flex flex-wrap items-center justify-between gap-2"
                    style={{
                      backgroundColor: benchResult.summary.degradedScenariosCount > 0 ? 'rgba(184,84,66,0.2)' : 'rgba(130,150,106,0.18)',
                      border: `1px solid ${benchResult.summary.degradedScenariosCount > 0 ? 'rgba(212,106,106,0.5)' : 'rgba(130,150,106,0.5)'}`,
                    }}
                  >
                    <span className="font-medium">{benchResult.summary.verdictRu}</span>
                    <span className="font-mono-num text-[11px]">
                      Δ реакции: {benchResult.summary.avgReactionDeltaTicks}т (макс {benchResult.summary.maxReactionDeltaTicks}т) · деградация: {benchResult.summary.degradedScenariosCount}/{benchResult.summary.totalScenarios} · потеряно: {benchResult.summary.totalLostEvents}
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded" style={{ border: '1px solid rgba(200,180,138,0.18)' }}>
                    <table className="w-full text-left text-[11px] font-mono-num">
                      <thead style={{ backgroundColor: 'rgba(12,14,11,0.9)', color: '#c8b48a' }}>
                        <tr>
                          <th className="p-2 font-sans">Сценарий</th>
                          <th className="p-2">Эталон</th>
                          <th className="p-2">Тест</th>
                          <th className="p-2">Δ</th>
                          <th className="p-2">Защита</th>
                          <th className="p-2">Бесполезн.</th>
                          <th className="p-2">Конфл.</th>
                          <th className="p-2">Устойч.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {benchResult.scenarios.map((sc) => (
                          <tr
                            key={sc.scenarioId}
                            style={{
                              borderTop: '1px solid rgba(200,180,138,0.12)',
                              backgroundColor: sc.degraded ? 'rgba(184,84,66,0.12)' : 'transparent',
                            }}
                          >
                            <td className="p-2 font-sans">{sc.labelRu}</td>
                            <td className="p-2">{sc.baselineReactionTicks}т</td>
                            <td className="p-2">{sc.testReactionTicks}т</td>
                            <td className="p-2" style={{ color: sc.deltaTicks > 4 ? '#d46a6a' : '#8ea077' }}>
                              {sc.deltaTicks >= 0 ? `+${sc.deltaTicks}` : sc.deltaTicks}т
                            </td>
                            <td className="p-2">{Math.round(sc.testProtectedRate * 100)}%</td>
                            <td className="p-2">{Math.round(sc.uselessContinuationRate * 100)}%</td>
                            <td className="p-2">{sc.intentConflicts}</td>
                            <td className="p-2">{Math.round(sc.collectiveStability * 100)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Interval Sweep */}
                  <div
                    className="p-3.5 rounded space-y-2"
                    style={{ backgroundColor: 'rgba(12,14,11,0.8)', border: '1px solid rgba(200,180,138,0.18)' }}
                  >
                    <div className="font-semibold text-xs" style={{ color: '#c8b48a' }}>
                      Сравнение интервалов (1, 2, 5, 10, 25, 50, 100, 200 тиков): Event-Driven vs Scheduled-Only
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center font-mono-num text-[11px]">
                      {benchResult.intervalSweep.map((pt) => (
                        <div
                          key={pt.interval}
                          className="p-2 rounded"
                          style={{ backgroundColor: 'rgba(20,22,18,0.9)', border: '1px solid rgba(200,180,138,0.16)' }}
                        >
                          <div style={{ color: '#d98a36' }}>{pt.interval}т</div>
                          <div className="text-[10px] mt-1" style={{ color: '#8ea077' }}>EV: {pt.eventDrivenReactionTicks}т</div>
                          <div className="text-[10px]" style={{ color: '#d46a6a' }}>SC: {pt.scheduledOnlyReactionTicks}т</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* ============ STRESS TEST TAB ============ */}
          {tab === 'stress' && (
            <>
              <div
                className="flex flex-wrap items-end gap-3 p-3.5 rounded"
                style={{ backgroundColor: 'rgba(12,14,11,0.8)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <label className="space-y-1">
                  <span className="text-[10px] uppercase" style={{ color: '#a89f8b' }}>Сценарий нагрузки</span>
                  <select
                    value={stressScenario}
                    onChange={(e) => setStressScenario(e.target.value as RzxStressScenario)}
                    className="block px-2.5 py-1.5 rounded text-xs"
                    style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.25)', color: '#ede4d0' }}
                  >
                    {(Object.keys(STRESS_SCENARIO_LABELS) as RzxStressScenario[]).map((sc) => (
                      <option key={sc} value={sc}>{STRESS_SCENARIO_LABELS[sc]}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] uppercase" style={{ color: '#a89f8b' }}>Потолок уровней NPC</span>
                  <select
                    value={stressMaxLevel}
                    onChange={(e) => setStressMaxLevel(Number(e.target.value))}
                    className="block px-2.5 py-1.5 rounded text-xs font-mono-num"
                    style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.25)', color: '#ede4d0' }}
                  >
                    {[250, 500, 1000, 2000, 5000, 10000].map((lvl) => (
                      <option key={lvl} value={lvl}>до {lvl} NPC</option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={stressRunning}
                  onClick={handleRunStress}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded font-semibold cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: '#d98a36', color: '#171612' }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{stressRunning ? 'Выполняется…' : 'Запустить Stress Test'}</span>
                </button>
              </div>

              {stressResults.length > 0 && (
                <div className="overflow-x-auto rounded" style={{ border: '1px solid rgba(200,180,138,0.18)' }}>
                  <table className="w-full text-left text-[11px] font-mono-num">
                    <thead style={{ backgroundColor: 'rgba(12,14,11,0.9)', color: '#c8b48a' }}>
                      <tr>
                        <th className="p-2">NPC</th>
                        <th className="p-2">Avg ms</th>
                        <th className="p-2">Peak ms</th>
                        <th className="p-2">Est FPS</th>
                        <th className="p-2">µs/NPC</th>
                        <th className="p-2">LOD (F/B/A)</th>
                        <th className="p-2">Backlog</th>
                        <th className="p-2">RAM</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stressResults.map((r) => (
                        <tr key={r.targetNpc} style={{ borderTop: '1px solid rgba(200,180,138,0.12)' }}>
                          <td className="p-2 font-semibold">{r.actualNpc}{r.abortedSlow ? ' *' : ''}</td>
                          <td className="p-2">{r.avgStepMs.toFixed(2)}</td>
                          <td className="p-2">{r.peakStepMs.toFixed(2)}</td>
                          <td className="p-2" style={{ color: r.estimatedFps >= 30 ? '#8ea077' : '#d46a6a' }}>
                            {r.estimatedFps}
                          </td>
                          <td className="p-2">{r.avgCpuPerNpcUs.toFixed(1)}</td>
                          <td className="p-2">{r.fullLod}/{r.bgLod}/{r.abstractLod}</td>
                          <td className="p-2">{r.avgBacklog}</td>
                          <td className="p-2">{r.memoryMb !== null ? `${r.memoryMb} MB` : 'n/a'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ============ EXPERIMENTS TAB ============ */}
          {tab === 'experiments' && (
            <>
              <div
                className="flex flex-wrap items-center gap-2 p-3.5 rounded"
                style={{ backgroundColor: 'rgba(12,14,11,0.8)', border: '1px solid rgba(200,180,138,0.18)' }}
              >
                <input
                  type="text"
                  placeholder="Название опыта (например: Balanced 500 NPC)"
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  className="flex-1 min-w-[220px] px-2.5 py-1.5 rounded text-xs"
                  style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.25)', color: '#ede4d0' }}
                />
                <button
                  type="button"
                  onClick={handleSaveExperiment}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded font-semibold cursor-pointer"
                  style={{ backgroundColor: '#d98a36', color: '#171612' }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Сохранить профиль</span>
                </button>
              </div>

              {/* Side-by-side comparison */}
              {experiments.length >= 2 && (
                <div
                  className="p-3.5 rounded space-y-2.5"
                  style={{ backgroundColor: 'rgba(12,14,11,0.8)', border: '1px solid rgba(200,180,138,0.18)' }}
                >
                  <div className="font-semibold text-xs" style={{ color: '#c8b48a' }}>
                    Сравнить два эксперимента
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={compareAId}
                      onChange={(e) => setCompareAId(e.target.value)}
                      className="px-2.5 py-1.5 rounded text-xs"
                      style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.22)', color: '#ede4d0' }}
                    >
                      <option value="">Выберите опыт A…</option>
                      {experiments.map((e) => (
                        <option key={e.id} value={e.id}>{e.name} ({e.scenario})</option>
                      ))}
                    </select>
                    <select
                      value={compareBId}
                      onChange={(e) => setCompareBId(e.target.value)}
                      className="px-2.5 py-1.5 rounded text-xs"
                      style={{ backgroundColor: '#141712', border: '1px solid rgba(200,180,138,0.22)', color: '#ede4d0' }}
                    >
                      <option value="">Выберите опыт B…</option>
                      {experiments.map((e) => (
                        <option key={e.id} value={e.id}>{e.name} ({e.scenario})</option>
                      ))}
                    </select>
                  </div>
                  {comparison && (
                    <div className="space-y-2 font-mono-num text-[11px]">
                      {comparison.diff.warning && (
                        <div className="p-2 rounded" style={{ backgroundColor: 'rgba(184,84,66,0.22)', color: '#f2c8c0' }}>
                          {comparison.diff.warning}
                        </div>
                      )}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <div>Δ Step: {comparison.diff.stepMsDelta >= 0 ? '+' : ''}{comparison.diff.stepMsDelta}ms ({comparison.diff.stepMsPct}%)</div>
                        <div>Δ FPS: {comparison.diff.fpsDelta >= 0 ? '+' : ''}{comparison.diff.fpsDelta}</div>
                        <div>Δ Задержка: {comparison.diff.delayDelta >= 0 ? '+' : ''}{comparison.diff.delayDelta}т</div>
                        <div>Δ Backlog: {comparison.diff.backlogDelta >= 0 ? '+' : ''}{comparison.diff.backlogDelta}</div>
                        <div>Δ Устойч.: {Math.round(comparison.diff.stabilityDelta * 100)}%</div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Saved List */}
              <div className="space-y-2">
                {experiments.length === 0 ? (
                  <p className="text-center py-6" style={{ color: '#9c9380' }}>
                    Пока нет сохранённых экспериментов. Сохраните текущую конфигурацию выше.
                  </p>
                ) : (
                  experiments.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded"
                      style={{ backgroundColor: 'rgba(12,14,11,0.75)', border: '1px solid rgba(200,180,138,0.16)' }}
                    >
                      <div>
                        <div className="font-semibold text-xs">{rec.name}</div>
                        <div className="text-[10px] font-mono-num mt-0.5" style={{ color: '#a89f8b' }}>
                          seed {rec.seed} · {rec.initialPopulation} NPC · {rec.config.presetId} · {rec.scenario} ·{' '}
                          {rec.performance.avgStepMs.toFixed(2)}ms · {rec.performance.fps.toFixed(0)} FPS ·{' '}
                          {rec.hardwareHint}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleLoadExperiment(rec)}
                          className="px-2.5 py-1 rounded text-[11px] cursor-pointer hover:bg-white/10"
                          style={{ border: '1px solid rgba(130,150,106,0.45)', color: '#dce8ca' }}
                        >
                          Применить
                        </button>
                        <button
                          type="button"
                          aria-label="Удалить опыт"
                          onClick={() => handleDeleteExperiment(rec.id)}
                          className="p-1.5 rounded cursor-pointer hover:bg-white/10"
                          style={{ color: '#d46a6a' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
