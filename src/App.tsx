/**
 * RZX WORLD — Main Game Shell.
 * Isolates the Three.js WebGL canvas inside a dedicated ref container outside
 * React HUD overlays. Uses zero backdrop-filter over WebGL for smooth rendering.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Eye,
  Gauge,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Save,
  ScrollText,
  Send,
  Skull,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DecreeCardModal } from './components/DecreeCardModal';
import { EcologyInspectorModal } from './components/EcologyInspectorModal';
import { FrequencyLabModal } from './components/FrequencyLabModal';
import { ObservatoryModal } from './components/ObservatoryModal';
import { MandateDialog } from './components/MandateDialog';
import { RzxAdvisorModal } from './components/RzxAdvisorModal';
import { SimulationInspector } from './components/SimulationInspector';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import {
  applyCounterfactual,
  buildProceduralBeacon,
  computeWorldMetrics,
  createInitialWorld,
  dispatchMediation,
  formatSimTime,
  isHubPlayerControlled,
  issueIndirectMandate,
  launchExpedition,
  loadWorldFromStorage,
  raidTransport,
  repairRoad,
  resetBaseline,
  saveWorldToStorage,
  seasonLabelRu,
  triggerBeaconSignal,
  tryStartMarketFair,
} from './sim/world';
import {
  issueDecree,
  issueDecreeRevocation,
  issueDecreeRevision,
  reconsiderDecreeHand,
  recordDecreeCardRejection,
} from './sim/governance';
import {
  deferAdvisorEvent,
  dismissAdvisorEvent,
  getAdvisorPendingCount,
  handleAdvisorChoice,
  openAdvisorEvent,
  updateAdvisorSettings,
} from './sim/advisor';
import type { AblationConfig, AdvisorSettings, DecreeTargetScope, Mandate, PlayerState, SettlementHub, Subject, WorldState } from './sim/types';
import { mountWorldEngine, type WorldEngineHandle } from './world/engine';

type AppMode = 'title' | 'playing' | 'paused';

const DEFAULT_NEW_WORLD_CONFIG: import('./sim/types').WorldGenConfig = {
  playerSpecies: 'random',
  opponentCount: 3,
  distributionMode: 'max_diversity',
  noCentralStart: true,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorldEngineHandle | null>(null);
  const worldRef = useRef<WorldState>(createInitialWorld(Math.floor(Date.now() % 1000000), DEFAULT_NEW_WORLD_CONFIG));

  const [mode, setMode] = useState<AppMode>('title');
  const [, setHudVersion] = useState(0);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [nearestInfo, setNearestInfo] = useState<{ id: string | null; dist: number }>({
    id: null,
    dist: 999,
  });
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [mandateOpen, setMandateOpen] = useState(false);
  const [decreesOpen, setDecreesOpen] = useState(false);
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [freqLabOpen, setFreqLabOpen] = useState(false);
  const [ecologyOpen, setEcologyOpen] = useState(false);
  const [observatoryOpen, setObservatoryOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const prevSpeedBeforeAdvisorRef = useRef<number | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [hasSavedWorld, setHasSavedWorld] = useState<boolean>(() => Boolean(loadWorldFromStorage()));

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const syncBodyState = useCallback((nextMode: AppMode) => {
    document.body.dataset.state = nextMode;
    setMode(nextMode);
    engineRef.current?.setMode(nextMode);
  }, []);

  // Mount Three.js scene exactly once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const handle = mountWorldEngine(el, () => worldRef.current, {
      onSelectSubject: (id) => {
        setSelectedSubjectId(id);
        setInspectorOpen(true);
      },
      onSelectHub: (hubId) => {
        const hub = worldRef.current.hubs.find((h) => h.id === hubId);
        if (hub) {
          showToast(`${hub.name} · зерно ${Math.round(hub.stores.grain)}, лес ${Math.round(hub.stores.timber)}`);
        }
      },
      onHudTick: () => {
        setHudVersion((v) => v + 1);
      },
      onNearestChange: (id, dist) => {
        setNearestInfo((prev) => (prev.id === id && Math.abs(prev.dist - dist) < 1.5 ? prev : { id, dist }));
      },
    });
    engineRef.current = handle;

    // Support ?autostart=1 to skip directly into the active 3D valley
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      document.body.dataset.state = 'playing';
      setMode('playing');
      handle.setMode('playing');
    } else {
      document.body.dataset.state = 'title';
      handle.setMode('title');
    }

    return () => {
      handle.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  // Keep 3D selection ring synchronized
  useEffect(() => {
    engineRef.current?.setSelectedSubject(selectedSubjectId);
  }, [selectedSubjectId]);

  const startFreshWorld = useCallback((genConfig?: import('./sim/types').WorldGenConfig) => {
    const cfg = genConfig ?? DEFAULT_NEW_WORLD_CONFIG;
    const seed = cfg.seed ?? Math.floor(Date.now() % 1000000);
    worldRef.current = createInitialWorld(seed, { ...cfg, noCentralStart: cfg.noCentralStart !== false, seed });
    setSelectedSubjectId(null);
    setHudVersion((v) => v + 1);
    engineRef.current?.setCameraPreset('tower');
    syncBodyState('playing');
    setInspectorOpen(false);
    setMandateOpen(false);
  }, [syncBodyState]);

  const continueSavedWorld = useCallback(() => {
    const saved = loadWorldFromStorage();
    if (saved) {
      worldRef.current = saved;
      setHudVersion((v) => v + 1);
      showToast('Сохранение восстановлено');
    }
    syncBodyState('playing');
  }, [showToast, syncBodyState]);

  const resetWorld = useCallback(() => {
    const prevCfg = worldRef.current.genConfig;
    const seed = Math.floor(Date.now() % 1000000);
    worldRef.current = createInitialWorld(seed, prevCfg ? { ...prevCfg, noCentralStart: prevCfg.noCentralStart !== false, seed } : { ...DEFAULT_NEW_WORLD_CONFIG, seed });
    setSelectedSubjectId(null);
    setHudVersion((v) => v + 1);
    engineRef.current?.setCameraPreset('tower');
    syncBodyState('playing');
    showToast('Мир пересоздан');
  }, [showToast, syncBodyState]);

  const handleSave = useCallback(() => {
    const ok = saveWorldToStorage(worldRef.current);
    setHasSavedWorld(ok);
    showToast(ok ? 'Состояние мира сохранено' : 'Не удалось сохранить');
  }, [showToast]);

  const handlePerturb = useCallback((patch: Partial<AblationConfig>, label: string) => {
    applyCounterfactual(worldRef.current, patch, label);
    setHudVersion((v) => v + 1);
  }, []);

  const handleCameraPreset = useCallback((preset: PlayerState['cameraPreset']) => {
    engineRef.current?.setCameraPreset(preset);
    setHudVersion((v) => v + 1);
  }, []);

  const handleDispatchMandate = useCallback(
    (targetSubjectId: string, text: string, intentKind: Mandate['intentKind'], targetHubId: string) => {
      const m = issueIndirectMandate(worldRef.current, targetSubjectId, text, intentKind, targetHubId);
      if (m) {
        showToast(
          m.channel === 'direct'
            ? `Поручение услышано напрямую (${m.status})`
            : 'Гонец отправился с поручением',
        );
        setHudVersion((v) => v + 1);
      } else {
        showToast('Нельзя отдавать прямые поручения неподконтрольной фракции');
      }
      setMandateOpen(false);
    },
    [showToast],
  );

  const handleLaunchExpedition = useCallback(
    (originHubId: string, targetPos: { x: number; z: number }, name: string, tier?: 'short' | 'medium' | 'far') => {
      if (!isHubPlayerControlled(worldRef.current, originHubId)) {
        showToast('Поселение неподконтрольно: нельзя отправлять экспедицию напрямую');
        return;
      }
      const exp = launchExpedition(worldRef.current, originHubId, targetPos, name, undefined, 'player', tier);
      if (exp) {
        const tierLabel = exp.tier === 'far' ? 'дальняя' : exp.tier === 'medium' ? 'средняя' : 'ближняя';
        showToast(`Экспедиция (${tierLabel}) «${exp.name}» вышла в путь (${exp.memberIds.length} чел.)`);
        setHudVersion((v) => v + 1);
      } else {
        showToast('Недостаточно леса или свободных жителей для экспедиции');
      }
    },
    [showToast],
  );

  const handleFocusHub = useCallback((hub: SettlementHub) => {
    const presetMap: Record<string, PlayerState['cameraPreset']> = {
      'castle-central': 'tower',
      'waystation-east': 'beacon',
      'river-crossing': 'crossing',
      'rival-keep': 'bastion',
    };
    const p = presetMap[hub.id];
    if (p) {
      engineRef.current?.setCameraPreset(p);
    } else {
      engineRef.current?.focusPosition(hub.pos.x, hub.pos.z, 10, 18);
    }
    setMapOpen(false);
    setHudVersion((v) => v + 1);
  }, []);

  const handleFocusSubject = useCallback(
    (subject: Subject) => {
      engineRef.current?.focusPosition(subject.pos.x, subject.pos.z, 4.5, 9.5);
      showToast(`Фокус: ${subject.name}`);
      setHudVersion((v) => v + 1);
    },
    [showToast],
  );

  const handleTriggerBeacon = useCallback(
    (hubId: string) => {
      if (!isHubPlayerControlled(worldRef.current, hubId)) {
        showToast('Поселение неподконтрольно: нельзя управлять его маяками');
        return;
      }
      const fb = buildProceduralBeacon(worldRef.current, hubId, 'Сигнал наблюдателя');
      if (fb) {
        showToast(`Полевой маяк «${fb.name}» возведён (${fb.pos.x}, ${fb.pos.z})`);
        setHudVersion((v) => v + 1);
        return;
      }
      const ok = triggerBeaconSignal(worldRef.current, hubId, 'Сигнал наблюдателя');
      if (ok) {
        const hubName = worldRef.current.hubs.find((h) => h.id === hubId)?.name ?? 'маяк';
        showToast(`Сигнал маяка «${hubName}» поднят`);
        setHudVersion((v) => v + 1);
      } else {
        showToast('Недостаточно леса или камня для розжига маяка');
      }
    },
    [showToast],
  );

  const handleMediate = useCallback(
    (fromHubId: string, toHubId: string) => {
      const ok = dispatchMediation(worldRef.current, fromHubId, toHubId);
      if (ok) {
        showToast('Дар отправлен — трения между поселениями ослаблены');
        setHudVersion((v) => v + 1);
      } else {
        showToast('Недостаточно зерна или воды для дара (нужно 6 / 4)');
      }
    },
    [showToast],
  );

  const handleStartFair = useCallback(
    (hubId: string) => {
      if (!isHubPlayerControlled(worldRef.current, hubId)) {
        showToast('Поселение неподконтрольно: нельзя открывать там ярмарку');
        return;
      }
      const fair = tryStartMarketFair(worldRef.current, hubId);
      if (fair) {
        showToast(`Открыта ${fair.label}`);
        setHudVersion((v) => v + 1);
      } else {
        showToast('Нужно минимум 48 зерна или ярмарка уже идёт');
      }
    },
    [showToast],
  );

  const handleRaidTransport = useCallback(
    (transportId: string) => {
      const res = raidTransport(worldRef.current, transportId);
      if (res) {
        showToast(`Обоз перехвачен: добыто ${res.totalLoot} ед. ресурсов`);
        setHudVersion((v) => v + 1);
      } else {
        showToast('Нельзя перехватить пустой или свой транспорт');
      }
    },
    [showToast],
  );

  const handleRepairRoad = useCallback(
    (roadId: string) => {
      const ok = repairRoad(worldRef.current, roadId);
      if (ok) {
        showToast('Дорога выровнена и открыта для обозов (−2 лес)');
        setHudVersion((v) => v + 1);
      } else {
        showToast('Недостаточно леса у соседнего поселения (нужно 2)');
      }
    },
    [showToast],
  );

  const handleResetBaseline = useCallback(() => {
    resetBaseline(worldRef.current);
    showToast('Базовая линия метрик обновлена');
    setHudVersion((v) => v + 1);
  }, [showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (mode === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startFreshWorld();
        return;
      }
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (decreesOpen) {
          setDecreesOpen(false);
        } else if (mandateOpen) {
          setMandateOpen(false);
        } else if (mapOpen) {
          setMapOpen(false);
        } else if (advisorOpen && e.key === 'Escape') {
          setAdvisorOpen(false);
          if (prevSpeedBeforeAdvisorRef.current !== null) {
            worldRef.current.ablation.timeSpeed = prevSpeedBeforeAdvisorRef.current;
            prevSpeedBeforeAdvisorRef.current = null;
          }
        } else if (inspectorOpen && e.key === 'Escape') {
          setInspectorOpen(false);
        } else if (mode === 'playing') {
          syncBodyState('paused');
        } else if (mode === 'paused') {
          syncBodyState('playing');
        }
      } else if (mode === 'playing' && (e.key.toLowerCase() === 'q' || e.key.toLowerCase() === 'r')) {
        setDecreesOpen((o) => !o);
      } else if (mode === 'playing' && e.key.toLowerCase() === 'g') {
        if (!advisorOpen) {
          openAdvisorEvent(worldRef.current);
          const tm = worldRef.current.advisor?.settings.timeMode ?? 'pause';
          if (tm !== 'unchanged') {
            prevSpeedBeforeAdvisorRef.current = worldRef.current.ablation.timeSpeed;
            worldRef.current.ablation.timeSpeed = tm === 'pause' ? 0 : Math.min(worldRef.current.ablation.timeSpeed, 0.35);
          }
        } else if (prevSpeedBeforeAdvisorRef.current !== null) {
          worldRef.current.ablation.timeSpeed = prevSpeedBeforeAdvisorRef.current;
          prevSpeedBeforeAdvisorRef.current = null;
        }
        setAdvisorOpen((o) => !o);
      } else if (mode === 'playing' && e.key.toLowerCase() === 'i') {
        setInspectorOpen((o) => !o);
      } else if (mode === 'playing' && e.shiftKey && e.key.toLowerCase() === 'l') {
        setFreqLabOpen((o) => !o);
      } else if (mode === 'playing' && e.key.toLowerCase() === 'k') {
        setMapOpen((o) => !o);
      } else if (mode === 'playing' && e.key.toLowerCase() === 'h') {
        setDockCollapsed((c) => !c);
      } else if (mode === 'playing' && e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advisorOpen, decreesOpen, freqLabOpen, inspectorOpen, mandateOpen, mapOpen, mode, startFreshWorld, syncBodyState]);

  const handleIssueDecree = useCallback(
    (cardId: string, scope: DecreeTargetScope, targetHubId?: string, handCardIds?: string[]) => {
      const dec = issueDecree(worldRef.current, cardId, 'player', scope, targetHubId);
      if (handCardIds && handCardIds.length > 0) {
        recordDecreeCardRejection(worldRef.current, handCardIds, cardId);
      }
      if (dec) {
        showToast(`Указ №${dec.number} «${dec.title}» скреплён печатью`);
      }
      setHudVersion((v) => v + 1);
    },
    [showToast],
  );

  const handleRevokeDecree = useCallback(
    (targetDecreeId: string, reason: string, claimedNumber?: number) => {
      const rev = issueDecreeRevocation(worldRef.current, targetDecreeId, 'player', reason, claimedNumber);
      if (rev) {
        showToast(`Срочный гонец с отменой указа №${rev.claimedNumber} отправлен`);
      }
      setHudVersion((v) => v + 1);
    },
    [showToast],
  );

  const handleReconsiderHand = useCallback(
    (handCardIds: string[], scope: DecreeTargetScope, targetHubId?: string) => {
      const res = reconsiderDecreeHand(worldRef.current, handCardIds, scope, targetHubId);
      if (!res.allowed) {
        showToast(`Совет пересматривает бумаги — ждать ещё ${res.waitTicks} т.`);
      } else {
        showToast('Выбор отложен: совет пересобран (выросла нагрузка)');
      }
      setHudVersion((v) => v + 1);
      return res.allowed;
    },
    [showToast],
  );

  const handleIssueRevision = useCallback(
    (targetDecreeId: string, kind: 'clarify' | 'suspend' | 'reaffirm') => {
      const dec = issueDecreeRevision(worldRef.current, targetDecreeId, 'player', kind);
      if (dec) {
        const verb = kind === 'clarify' ? 'Разъяснение' : kind === 'suspend' ? 'Приостановка' : 'Подтверждение';
        showToast(`${verb} №${dec.number} отправлено гонцам`);
      }
      setHudVersion((v) => v + 1);
    },
    [showToast],
  );

  const restoreTimeAfterAdvisor = useCallback(() => {
    if (prevSpeedBeforeAdvisorRef.current !== null) {
      worldRef.current.ablation.timeSpeed = prevSpeedBeforeAdvisorRef.current;
      prevSpeedBeforeAdvisorRef.current = null;
    }
  }, []);

  const handleOpenAdvisor = useCallback(() => {
    setDecreesOpen(false);
    setMandateOpen(false);
    setMapOpen(false);
    openAdvisorEvent(worldRef.current);
    const tm = worldRef.current.advisor?.settings.timeMode ?? 'pause';
    if (!advisorOpen && tm !== 'unchanged') {
      prevSpeedBeforeAdvisorRef.current = worldRef.current.ablation.timeSpeed;
      worldRef.current.ablation.timeSpeed = tm === 'pause' ? 0 : Math.min(worldRef.current.ablation.timeSpeed, 0.35);
    }
    setAdvisorOpen(true);
    setHudVersion((v) => v + 1);
  }, [advisorOpen]);

  const handleCloseAdvisor = useCallback(() => {
    setAdvisorOpen(false);
    restoreTimeAfterAdvisor();
    setHudVersion((v) => v + 1);
  }, [restoreTimeAfterAdvisor]);

  const handleAdvisorChooseCard = useCallback(
    (eventId: string, cardId: string) => {
      const res = handleAdvisorChoice(worldRef.current, eventId, cardId);
      if (res.ok) {
        showToast(`Советник передал в канцелярию указ №${res.decreeNumber} «${res.title}»`);
        setAdvisorOpen(false);
        restoreTimeAfterAdvisor();
      } else {
        showToast(res.reason ?? 'Не удалось исполнить решение');
      }
      setHudVersion((v) => v + 1);
    },
    [restoreTimeAfterAdvisor, showToast],
  );

  const handleAdvisorDefer = useCallback(
    (eventId: string) => {
      deferAdvisorEvent(worldRef.current, eventId);
      showToast('Доклад отложен в очередь советника');
      setAdvisorOpen(false);
      restoreTimeAfterAdvisor();
      setHudVersion((v) => v + 1);
    },
    [restoreTimeAfterAdvisor, showToast],
  );

  const handleAdvisorDismiss = useCallback(
    (eventId: string) => {
      dismissAdvisorEvent(worldRef.current, eventId);
      showToast('Предложение отклонено без действий');
      setAdvisorOpen(false);
      restoreTimeAfterAdvisor();
      setHudVersion((v) => v + 1);
    },
    [restoreTimeAfterAdvisor, showToast],
  );

  const handleAdvisorSelectEvent = useCallback((eventId: string) => {
    openAdvisorEvent(worldRef.current, eventId);
    setHudVersion((v) => v + 1);
  }, []);

  const handleAdvisorUpdateSettings = useCallback((patch: Partial<AdvisorSettings>) => {
    updateAdvisorSettings(worldRef.current, patch);
    setHudVersion((v) => v + 1);
  }, []);

  const world = worldRef.current;
  const metrics = computeWorldMetrics(world);
  const nearestSubject = nearestInfo.id ? world.subjects.find((s) => s.id === nearestInfo.id) : null;

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* Isolated WebGL canvas mount */}
      <div
        ref={mountRef}
        data-testid="world-canvas"
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Title Screen over live castle flyover */}
      {mode === 'title' && (
        <TitleScreen
          onStart={startFreshWorld}
          hasSavedWorld={hasSavedWorld}
          onContinue={continueSavedWorld}
        />
      )}

      {/* Playing Minimal Perimeter HUD (>=85% clear center viewport) */}
      {mode === 'playing' && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {/* Top-left compact unboxed world readout */}
          <div
            className="absolute top-4 left-5 pointer-events-auto px-3.5 py-2 rounded"
            style={{
              backgroundColor: 'rgba(20,22,19,0.78)',
              border: '1px solid rgba(200,180,138,0.22)',
            }}
          >
            <div className="font-display text-sm tracking-wider text-[#ede4d0]">
              RZX WORLD
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono-num" style={{ color: '#c8b48a' }}>
              <span>{seasonLabelRu(world.season)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatSimTime(world.day, world.hourOfDay)}</span>
              <span aria-hidden="true">·</span>
              <span>{metrics.aliveCount} жит.</span>
              <span aria-hidden="true">·</span>
              <span>{world.hubs.length} пос.</span>
              <span aria-hidden="true">·</span>
              <span>{metrics.clusterCount} гр.</span>
              <span aria-hidden="true">·</span>
              <span>зерно {metrics.totalGrain}</span>
            </div>
          </div>

          {/* Top-right compact utility buttons (hidden when Inspector drawer occupies right edge) */}
          {!inspectorOpen && (
          <div className="absolute top-4 right-5 flex items-center gap-1.5 pointer-events-auto">
            {([1, 3, 6] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                aria-label={`Скорость симуляции ${spd}x`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handlePerturb({ timeSpeed: spd }, `Скорость ${spd}x`);
                }}
                className="h-8 px-2.5 text-xs font-mono-num rounded cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    world.ablation.timeSpeed === spd ? '#d98a36' : 'rgba(20,22,19,0.78)',
                  color: world.ablation.timeSpeed === spd ? '#171612' : '#ede4d0',
                  border: '1px solid rgba(200,180,138,0.24)',
                }}
              >
                {spd}x
              </button>
            ))}
            <button
              type="button"
              aria-label={muted ? 'Включить озвучку' : 'Выключить озвучку'}
              onClick={(e) => {
                e.currentTarget.blur();
                setMuted((m) => !m);
              }}
              className="w-8 h-8 flex items-center justify-center rounded cursor-pointer"
              style={{
                backgroundColor: 'rgba(20,22,19,0.78)',
                border: '1px solid rgba(200,180,138,0.24)',
                color: '#ede4d0',
              }}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              aria-label="Сохранить мир"
              onClick={(e) => {
                e.currentTarget.blur();
                handleSave();
              }}
              className="w-8 h-8 flex items-center justify-center rounded cursor-pointer"
              style={{
                backgroundColor: 'rgba(20,22,19,0.78)',
                border: '1px solid rgba(200,180,138,0.24)',
                color: '#ede4d0',
              }}
            >
              <Save className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Пауза"
              onClick={(e) => {
                e.currentTarget.blur();
                syncBodyState('paused');
              }}
              className="w-8 h-8 flex items-center justify-center rounded cursor-pointer"
              style={{
                backgroundColor: 'rgba(20,22,19,0.78)',
                border: '1px solid rgba(200,180,138,0.24)',
                color: '#ede4d0',
              }}
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
          )}

          {/* Subtle toast notification */}
          {toast && (
            <div
              className="absolute top-16 left-1/2 -translate-x-1/2 px-4 py-2 rounded text-xs font-medium pointer-events-none"
              style={{
                backgroundColor: 'rgba(24,26,21,0.92)',
                border: '1px solid rgba(217,138,54,0.45)',
                color: '#f4e8cd',
              }}
            >
              {toast}
            </div>
          )}

          {/* Collapsible Bottom Control Dock (single clean row, zero viewport occlusion) */}
          <div
            className={`absolute bottom-4 -translate-x-1/2 flex flex-col items-center pointer-events-auto max-w-[96vw] transition-all ${
              inspectorOpen ? 'left-1/2 sm:left-[calc(50%-205px)] sm:max-w-[calc(100vw-430px)]' : 'left-1/2'
            }`}
          >
            {nearestSubject && nearestInfo.dist < 18 && !dockCollapsed && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSelectedSubjectId(nearestSubject.id);
                  setInspectorOpen(true);
                }}
                className="mb-1.5 px-3 py-1 text-[11px] rounded cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'rgba(20,22,19,0.86)',
                  border: '1px solid rgba(217,138,54,0.35)',
                  color: '#d98a36',
                }}
              >
                Рядом: {nearestSubject.name}
              </button>
            )}
            <button
              type="button"
              aria-label={dockCollapsed ? 'Показать панель управления' : 'Скрыть панель управления'}
              onClick={(e) => {
                e.currentTarget.blur();
                setDockCollapsed((c) => !c);
              }}
              className="px-3 py-0.5 text-[11px] flex items-center gap-1 rounded-t cursor-pointer"
              style={{
                backgroundColor: 'rgba(20,22,19,0.86)',
                border: '1px solid rgba(200,180,138,0.24)',
                borderBottom: 'none',
                color: '#c8b48a',
              }}
            >
              {dockCollapsed ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              <span>{dockCollapsed ? 'Панель' : 'Скрыть'}</span>
            </button>

            {!dockCollapsed && (
              <div
                className="flex flex-nowrap items-center justify-center gap-1 px-2.5 py-1.5 rounded overflow-x-auto max-w-[96vw]"
                style={{
                  backgroundColor: 'rgba(20,22,19,0.88)',
                  border: '1px solid rgba(200,180,138,0.26)',
                }}
              >
                {/* Camera presets */}
                {(
                  [
                    ['tower', 'Башня'],
                    ['courtyard', 'Двор'],
                    ['crossing', 'Переправа'],
                    ['valley', 'Долина'],
                    ['beacon', 'Маяк'],
                    ['bastion', 'Бастион'],
                  ] as Array<[PlayerState['cameraPreset'], string]>
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleCameraPreset(preset);
                    }}
                    className="px-2.5 py-1.5 text-xs rounded cursor-pointer whitespace-nowrap transition-colors"
                    style={{
                      backgroundColor:
                        world.player.cameraPreset === preset
                          ? 'rgba(200,180,138,0.22)'
                          : 'transparent',
                      color:
                        world.player.cameraPreset === preset ? '#ede4d0' : '#b7ad98',
                    }}
                  >
                    {label}
                  </button>
                ))}

                <div className="w-px h-5 mx-1 shrink-0" style={{ backgroundColor: 'rgba(200,180,138,0.22)' }} />

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setMapOpen((o) => !o);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: mapOpen
                      ? 'rgba(130,150,106,0.32)'
                      : 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(200,180,138,0.22)',
                    color: '#ede4d0',
                  }}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Карта</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setDecreesOpen((o) => !o);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: decreesOpen ? 'rgba(217,138,54,0.34)' : 'rgba(217,138,54,0.18)',
                    border: '1px solid rgba(217,138,54,0.55)',
                    color: '#f2e0be',
                  }}
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>Указы</span>
                  {metrics.decreeCouriersInTransit > 0 && (
                    <span className="font-mono-num text-[10px] px-1 rounded" style={{ backgroundColor: '#d98a36', color: '#171612' }}>
                      {metrics.decreeCouriersInTransit}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (advisorOpen) handleCloseAdvisor();
                    else handleOpenAdvisor();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: advisorOpen ? 'rgba(130,150,106,0.34)' : 'rgba(130,150,106,0.16)',
                    border: '1px solid rgba(130,150,106,0.55)',
                    color: '#e5ecd8',
                  }}
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>Советник</span>
                  {getAdvisorPendingCount(world) > 0 && (
                    <span className="font-mono-num text-[10px] px-1 rounded" style={{ backgroundColor: '#d98a36', color: '#171612' }}>
                      {getAdvisorPendingCount(world)}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setMandateOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{ backgroundColor: '#d98a36', color: '#171612' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Поручение</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (!selectedSubjectId && nearestSubject) {
                      setSelectedSubjectId(nearestSubject.id);
                    }
                    setInspectorOpen((o) => !o);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: inspectorOpen
                      ? 'rgba(130,150,106,0.32)'
                      : 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(200,180,138,0.22)',
                    color: '#ede4d0',
                  }}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Инспектор</span>
                </button>

                <button
                  type="button"
                  title="RZX Frequency Lab (Shift+L)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setFreqLabOpen((o) => !o);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: freqLabOpen
                      ? 'rgba(217,138,54,0.34)'
                      : 'rgba(255,255,255,0.06)',
                    border: freqLabOpen
                      ? '1px solid rgba(217,138,54,0.6)'
                      : '1px solid rgba(200,180,138,0.22)',
                    color: '#ede4d0',
                  }}
                >
                  <Gauge className="w-3.5 h-3.5" />
                  <span>Лаб. частот</span>
                </button>

                <button
                  type="button"
                  title="Инспекторы экологии, экспедиций, знаний и карточек"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setEcologyOpen((o) => !o);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: ecologyOpen
                      ? 'rgba(217,138,54,0.34)'
                      : 'rgba(255,255,255,0.06)',
                    border: ecologyOpen
                      ? '1px solid rgba(217,138,54,0.6)'
                      : '1px solid rgba(200,180,138,0.22)',
                    color: '#ede4d0',
                  }}
                >
                  <Skull className="w-3.5 h-3.5" />
                  <span>Экология</span>
                </button>

                <button
                  type="button"
                  title="RZX Simulation Observatory — полный read-only аудит, карточки, аномалии и экспорт отчётов"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setObservatoryOpen((o) => !o);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: observatoryOpen
                      ? 'rgba(92,158,122,0.34)'
                      : 'rgba(255,255,255,0.06)',
                    border: observatoryOpen
                      ? '1px solid rgba(92,158,122,0.65)'
                      : '1px solid rgba(200,180,138,0.22)',
                    color: '#ede4d0',
                  }}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Аудит</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Developer Faction Ecology, Expeditions, Knowledge & Card Inspectors */}
      {mode === 'playing' && ecologyOpen && (
        <EcologyInspectorModal
          world={world}
          onClose={() => setEcologyOpen(false)}
          onWorldMutated={() => setHudVersion((v) => v + 1)}
        />
      )}

      {/* Developer RZX Frequency Lab Panel */}
      {mode === 'playing' && freqLabOpen && (
        <FrequencyLabModal
          world={world}
          onClose={() => setFreqLabOpen(false)}
          onWorldMutated={() => setHudVersion((v) => v + 1)}
          onNotify={showToast}
        />
      )}

      {/* Read-only RZX Simulation Observatory Panel */}
      {mode === 'playing' && observatoryOpen && (
        <ObservatoryModal
          world={world}
          onClose={() => setObservatoryOpen(false)}
          onWorldMutated={() => setHudVersion((v) => v + 1)}
          onNotify={showToast}
        />
      )}

      {/* Read-only Simulation Inspector Drawer */}
      {mode === 'playing' && inspectorOpen && (
        <SimulationInspector
          world={world}
          metrics={metrics}
          selectedSubjectId={selectedSubjectId}
          onSelectSubject={(id) => setSelectedSubjectId(id)}
          onFocusSubject={handleFocusSubject}
          onOpenMandate={(id) => {
            setSelectedSubjectId(id);
            setMandateOpen(true);
          }}
          onPerturb={handlePerturb}
          onResetBaseline={handleResetBaseline}
          onClose={() => setInspectorOpen(false)}
          muted={muted}
        />
      )}

      {/* Indirect Mandate Composer Modal */}
      {mode === 'playing' && mandateOpen && (
        <MandateDialog
          subjects={world.subjects}
          hubs={world.hubs}
          factions={world.factions}
          mandates={world.mandates}
          initialSubjectId={selectedSubjectId ?? nearestSubject?.id}
          playerPos={world.player.pos}
          onClose={() => setMandateOpen(false)}
          onDispatch={handleDispatchMandate}
        />
      )}

      {/* Tactile Medieval Decree Card HUD */}
      {mode === 'playing' && decreesOpen && (
        <DecreeCardModal
          world={world}
          onClose={() => setDecreesOpen(false)}
          onIssueDecree={handleIssueDecree}
          onRevokeDecree={handleRevokeDecree}
          onReconsiderHand={handleReconsiderHand}
          onIssueRevision={handleIssueRevision}
          onUpdateAdvisorSettings={handleAdvisorUpdateSettings}
        />
      )}

      {/* RZX Advisor Three-Card Ruler Interface */}
      {mode === 'playing' && advisorOpen && (
        <RzxAdvisorModal
          world={world}
          onChooseCard={handleAdvisorChooseCard}
          onDeferEvent={handleAdvisorDefer}
          onDismissEvent={handleAdvisorDismiss}
          onSelectEvent={handleAdvisorSelectEvent}
          onUpdateSettings={handleAdvisorUpdateSettings}
          onClose={handleCloseAdvisor}
        />
      )}

      {/* Live Regional World Map Modal */}
      {mode === 'playing' && mapOpen && (
        <WorldMapModal
          world={world}
          metrics={metrics}
          onClose={() => setMapOpen(false)}
          onFocusHub={handleFocusHub}
          onLaunchExpedition={handleLaunchExpedition}
          onTriggerBeacon={handleTriggerBeacon}
          onMediate={handleMediate}
          onStartFair={handleStartFair}
          onRepairRoad={handleRepairRoad}
          onRaidTransport={handleRaidTransport}
        />
      )}

      {/* Pause Modal */}
      {mode === 'paused' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(12,14,12,0.72)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Пауза"
        >
          <div
            className="w-full max-w-sm rounded-md p-6 space-y-5 text-center shadow-2xl"
            style={{
              backgroundColor: 'var(--surface-panel)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <h2 className="font-display text-2xl tracking-wider text-[#ede4d0]">Пауза</h2>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono-num">
              <div className="p-2 rounded" style={{ backgroundColor: 'rgba(14,16,13,0.7)' }}>
                <div style={{ color: 'var(--ink-muted)' }}>День</div>
                <div className="text-base text-[#ede4d0]">{world.day}</div>
              </div>
              <div className="p-2 rounded" style={{ backgroundColor: 'rgba(14,16,13,0.7)' }}>
                <div style={{ color: 'var(--ink-muted)' }}>Жители</div>
                <div className="text-base text-[#ede4d0]">{metrics.aliveCount}</div>
              </div>
              <div className="p-2 rounded" style={{ backgroundColor: 'rgba(14,16,13,0.7)' }}>
                <div style={{ color: 'var(--ink-muted)' }}>Группы</div>
                <div className="text-base text-[#ede4d0]">{metrics.clusterCount}</div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => syncBodyState('playing')}
                className="flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded cursor-pointer"
                style={{ backgroundColor: '#d98a36', color: '#171612' }}
              >
                <Play className="w-4 h-4" />
                Продолжить
              </button>
              <button
                type="button"
                onClick={resetWorld}
                className="flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium rounded cursor-pointer"
                style={{ border: '1px solid var(--border-stone)', color: '#ede4d0' }}
              >
                <RotateCcw className="w-4 h-4" />
                Новый мир
              </button>
              <button
                type="button"
                onClick={() => syncBodyState('title')}
                className="py-2 text-xs cursor-pointer"
                style={{ color: 'var(--ink-secondary)' }}
              >
                На титульный экран
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
