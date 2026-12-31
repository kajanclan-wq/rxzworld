import React, { useMemo, useState } from 'react';
import { Compass, Flag, Flame, X } from 'lucide-react';
import { WORLD_RADIUS, riverCenterZ } from '../sim/terrain';
import { findProceduralOutpostSite, seasonLabelRu, weatherLabelRu } from '../sim/world';
import { SPECIES_BIOLOGY } from '../sim/multifaction';
import { getKnownWorldForPlayer } from '../sim/factionEcology';
import { BIOME_PROFILES, ECOLOGY_CELL_SIZE, ECOLOGY_GRID_SIZE } from '../sim/worldEcology';
import { ensurePoliticsAndArmiesState, getTotalCoinInCirculation } from '../sim/politicsAndArmies';
import type { ExpeditionTier, SettlementHub, WorldMetrics, WorldState } from '../sim/types';

interface WorldMapModalProps {
  world: WorldState;
  metrics: WorldMetrics;
  onClose: () => void;
  onFocusHub: (hub: SettlementHub) => void;
  onLaunchExpedition: (originHubId: string, targetPos: { x: number; z: number }, name: string, tier?: ExpeditionTier) => void;
  onTriggerBeacon: (hubId: string) => void;
  onMediate: (fromHubId: string, toHubId: string) => void;
  onStartFair: (hubId: string) => void;
  onRepairRoad: (roadId: string) => void;
  onRaidTransport: (transportId: string) => void;
}

const SVG_SIZE = 560;

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  world,
  metrics,
  onClose,
  onFocusHub,
  onLaunchExpedition,
  onTriggerBeacon,
  onMediate,
  onStartFair,
  onRepairRoad,
  onRaidTransport,
}) => {
  const [selectedHubId, setSelectedHubId] = useState<string>(world.hubs[0]?.id ?? '');
  const [mapZoom, setMapZoom] = useState<'auto' | 'valley' | 'world'>('auto');
  const [showObjectiveDev, setShowObjectiveDev] = useState(false);
  const [showBiomes, setShowBiomes] = useState(true);
  const [mapLayer, setMapLayer] = useState<'default' | 'politics' | 'economy' | 'military'>('default');
  const pa = useMemo(() => ensurePoliticsAndArmiesState(world), [world, world.tick]);

  const playerIntel = useMemo(() => getKnownWorldForPlayer(world), [world, world.tick]);
  const playerIntelMap = useMemo(() => new Map(playerIntel.map((e) => [e.objectId, e])), [playerIntel]);
  const visibleHubs = useMemo(() => {
    if (showObjectiveDev) return world.hubs;
    return world.hubs.filter((h) => h.factionId === 'faction-player' || playerIntelMap.has(h.id));
  }, [world.hubs, showObjectiveDev, playerIntelMap]);
  const visibleHubIds = useMemo(() => new Set(visibleHubs.map((h) => h.id)), [visibleHubs]);
  const hiddenHubsCount = world.hubs.length - visibleHubs.length;

  // COH-15: Strict fog-of-war visibility check for world coordinates when Dev objective mode is off
  const playerActorsForFow = useMemo(
    () =>
      showObjectiveDev
        ? []
        : world.subjects.filter((s) => s.alive && (s.factionId ?? 'faction-player') === 'faction-player'),
    [showObjectiveDev, world.subjects],
  );
  const isPosVisibleToPlayer = (pos: { x: number; z: number }, range = 115): boolean => {
    if (showObjectiveDev) return true;
    if (Math.hypot(pos.x - world.player.pos.x, pos.z - world.player.pos.z) <= range) return true;
    for (const h of visibleHubs) {
      if (Math.hypot(pos.x - h.pos.x, pos.z - h.pos.z) <= Math.max(range, h.radius + 75)) return true;
    }
    for (const a of playerActorsForFow) {
      if (Math.hypot(pos.x - a.pos.x, pos.z - a.pos.z) <= 65) return true;
    }
    return false;
  };

  const selectedHub = visibleHubs.find((h) => h.id === selectedHubId) ?? visibleHubs[0] ?? world.hubs[0];

  // Auto-fit map span across visible frontier ONLY (never leaks distant hidden enemy coordinates!)
  let maxCoord = 185;
  for (const h of visibleHubs) {
    maxCoord = Math.max(maxCoord, Math.abs(h.pos.x) + 32, Math.abs(h.pos.z) + 32);
  }
  for (const e of world.expeditions) {
    if ((e.status === 'traveling' || e.status === 'building') && (showObjectiveDev || visibleHubIds.has(e.originHubId))) {
      maxCoord = Math.max(maxCoord, Math.abs(e.targetPos.x) + 38, Math.abs(e.targetPos.z) + 38);
    }
  }
  for (const fb of world.fieldBeacons ?? []) {
    if (isPosVisibleToPlayer(fb.pos)) {
      maxCoord = Math.max(maxCoord, Math.abs(fb.pos.x) + 28, Math.abs(fb.pos.z) + 28);
    }
  }
  for (const f of world.activeFairs ?? []) {
    if (f.pos && (showObjectiveDev || visibleHubIds.has(f.hubId) || isPosVisibleToPlayer(f.pos))) {
      maxCoord = Math.max(maxCoord, Math.abs(f.pos.x) + 28, Math.abs(f.pos.z) + 28);
    }
  }
  for (const ev of world.worldEvents ?? []) {
    if (isPosVisibleToPlayer(ev.location, 140)) {
      maxCoord = Math.max(maxCoord, Math.abs(ev.location.x) + 28, Math.abs(ev.location.z) + 28);
    }
  }
  for (const sk of world.skirmishes ?? []) {
    if (sk.endsTick > world.tick && isPosVisibleToPlayer(sk.location)) {
      maxCoord = Math.max(maxCoord, Math.abs(sk.location.x) + 28, Math.abs(sk.location.z) + 28);
    }
  }
  const paddedMax = maxCoord > 400 ? maxCoord * 1.16 : maxCoord;
  const snap = paddedMax > 1200 ? 400 : 40;
  const autoSpan = Math.min(WORLD_RADIUS * 2, Math.ceil(paddedMax / (snap / 2)) * snap);
  const worldSpan = mapZoom === 'valley' ? 360 : mapZoom === 'world' ? WORLD_RADIUS * 2 : autoSpan;

  const factionMap = useMemo(() => {
    const map = new Map<string, { name: string; color: string; control: 'player' | 'autonomous' }>();
    for (const f of world.factions ?? []) {
      map.set(f.id, { name: f.name, color: f.color, control: f.control });
    }
    return map;
  }, [world.factions]);

  const toSvgX = (wx: number): number => ((wx + worldSpan / 2) / worldSpan) * SVG_SIZE;
  const toSvgY = (wz: number): number => ((wz + worldSpan / 2) / worldSpan) * SVG_SIZE;

  const riverPath = useMemo(() => {
    const half = worldSpan / 2 + 8;
    const step = Math.max(8, Math.round(worldSpan / 120));
    const pts: string[] = [];
    for (let x = -half; x <= half; x += step) {
      const z = riverCenterZ(x);
      pts.push(`${x === -half ? 'M' : 'L'} ${toSvgX(x).toFixed(1)} ${toSvgY(z).toFixed(1)}`);
    }
    const zEnd = riverCenterZ(half);
    pts.push(`L ${toSvgX(half).toFixed(1)} ${toSvgY(zEnd).toFixed(1)}`);
    return pts.join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldSpan]);

  const handleDispatchExpedition = (tier: ExpeditionTier = 'short') => {
    if (!selectedHub) return;
    const site = findProceduralOutpostSite(world, selectedHub.id, world.tick, tier);
    if (!site) return;
    onLaunchExpedition(selectedHub.id, site.pos, site.name, site.tier);
  };

  const playerX = toSvgX(world.player.pos.x);
  const playerY = toSvgY(world.player.pos.z);
  const dirLen = 14;
  const arrowX = playerX - Math.sin(world.player.yaw) * dirLen;
  const arrowY = playerY - Math.cos(world.player.yaw) * dirLen;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 pointer-events-auto"
      style={{ backgroundColor: 'rgba(10, 12, 10, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Карта долины"
      data-testid="world-map"
    >
      <div
        className="w-full max-w-4xl rounded-md shadow-2xl flex flex-col max-h-[92vh]"
        style={{
          backgroundColor: 'rgba(20, 22, 18, 0.985)',
          border: '1px solid var(--border-strong)',
          color: 'var(--ink-primary)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-3"
          style={{ borderBottom: '1px solid var(--border-stone)' }}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <Compass className="w-4 h-4 text-[#d98a36]" />
            <h2 className="font-display text-lg tracking-wide">Карта долины</h2>
            <span className="text-xs font-mono-num" style={{ color: 'var(--ink-muted)' }}>
              {seasonLabelRu(world.season)} · {weatherLabelRu(world.weather)} · {visibleHubs.length}/{world.hubs.length} изв. об. · {metrics.aliveCount} жит. · ±{Math.round(worldSpan / 2)}м
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div
              className="flex items-center rounded p-0.5 text-[10px]"
              style={{ backgroundColor: 'rgba(10, 12, 10, 0.55)', border: '1px solid var(--border-stone)' }}
              role="group"
              aria-label="Слой карты"
            >
              {(
                [
                  ['default', 'Карта'],
                  ['politics', 'Политика'],
                  ['economy', 'Экономика'],
                  ['military', 'Армии'],
                ] as const
              ).map(([layer, label]) => (
                <button
                  key={layer}
                  type="button"
                  onClick={() => setMapLayer(layer)}
                  className="px-2 py-0.5 rounded cursor-pointer font-medium transition-colors"
                  style={
                    mapLayer === layer
                      ? { backgroundColor: '#c8b48a', color: '#171612' }
                      : { color: 'var(--ink-secondary)' }
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowBiomes((v) => !v)}
              className="px-2 py-1 rounded text-[10px] font-medium cursor-pointer"
              style={{
                backgroundColor: showBiomes ? 'rgba(130,150,106,0.32)' : 'rgba(10,12,10,0.55)',
                border: '1px solid var(--border-stone)',
                color: showBiomes ? '#d9e3c8' : 'var(--ink-muted)',
              }}
              title="Показать сетку биомов, месторождения ресурсов, сельхозполя и потоки торговли"
            >
              Биомы
            </button>
            <button
              type="button"
              onClick={() => setShowObjectiveDev((v) => !v)}
              className="px-2 py-1 rounded text-[10px] font-medium cursor-pointer"
              style={{
                backgroundColor: showObjectiveDev ? 'rgba(217,138,54,0.28)' : 'rgba(10,12,10,0.55)',
                border: '1px solid var(--border-stone)',
                color: showObjectiveDev ? '#f4b34d' : 'var(--ink-muted)',
              }}
              title="Переключить между картой знаний игрока (туман войны) и объективным миром разработчика"
            >
              {showObjectiveDev ? 'Dev: объективный мир' : `Туман (${hiddenHubsCount} скрыто)`}
            </button>
            <div
              className="flex items-center rounded p-0.5 text-[10px]"
              style={{ backgroundColor: 'rgba(10, 12, 10, 0.55)', border: '1px solid var(--border-stone)' }}
              role="group"
              aria-label="Масштаб карты"
            >
              {(
                [
                  ['auto', 'Авто'],
                  ['valley', 'Долина'],
                  ['world', 'Весь мир'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMapZoom(mode)}
                  className="px-2 py-0.5 rounded cursor-pointer font-medium transition-colors"
                  style={
                    mapZoom === mode
                      ? { backgroundColor: '#d98a36', color: '#171612' }
                      : { color: 'var(--ink-secondary)' }
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть карту"
              className="p-1.5 rounded cursor-pointer hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_270px] gap-4 p-4 overflow-y-auto rzx-scroll">
          {/* Live SVG Valley Map */}
          <div
            className="rounded overflow-hidden flex items-center justify-center self-start sticky top-0 w-full"
            style={{
              backgroundColor: '#1d241c',
              border: '1px solid rgba(200,180,138,0.22)',
            }}
          >
            <svg
              viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
              className="w-full aspect-square max-h-[calc(92vh-110px)]"
              role="img"
              aria-label="Схема поселений, дорог, реки и жителей долины"
            >
              {/* Full-map 20x20 Biome Ecology & Resource Overlay */}
              {showBiomes && world.worldEcology && (
                <g opacity="0.46">
                  {Object.values(world.worldEcology.regions).map((cell) => {
                    const halfSpan = worldSpan / 2;
                    const x0 = cell.cx * ECOLOGY_CELL_SIZE - (ECOLOGY_GRID_SIZE * ECOLOGY_CELL_SIZE) / 2;
                    const z0 = cell.cz * ECOLOGY_CELL_SIZE - (ECOLOGY_GRID_SIZE * ECOLOGY_CELL_SIZE) / 2;
                    if (x0 + ECOLOGY_CELL_SIZE < -halfSpan || x0 > halfSpan || z0 + ECOLOGY_CELL_SIZE < -halfSpan || z0 > halfSpan) {
                      return null;
                    }
                    const sx = toSvgX(x0);
                    const sy = toSvgY(z0);
                    const sw = (ECOLOGY_CELL_SIZE / worldSpan) * SVG_SIZE + 0.6;
                    return (
                      <rect
                        key={`${cell.cx}:${cell.cz}`}
                        x={sx}
                        y={sy}
                        width={sw}
                        height={sw}
                        fill={BIOME_PROFILES[cell.biome].colorHex}
                      />
                    );
                  })}
                </g>
              )}
              {showBiomes && world.worldEcology && (
                <g>
                  {world.worldEcology.deposits
                    .filter((d) => showObjectiveDev || d.discoveredByFactionIds.includes('faction-player'))
                    .map((dep) => {
                      const ratio = Math.max(0.25, dep.stock / Math.max(1, dep.maxStock));
                      const color =
                        dep.kind === 'forest'
                          ? '#4ca65a'
                          : dep.kind === 'stone_quarry'
                            ? '#b0aa9c'
                            : dep.kind === 'iron_vein'
                              ? '#d1884d'
                              : dep.kind === 'clay_pit'
                                ? '#c97e57'
                                : '#5fa6c4';
                      return (
                        <circle
                          key={dep.id}
                          cx={toSvgX(dep.pos.x)}
                          cy={toSvgY(dep.pos.z)}
                          r={1.8 + ratio * 2.8}
                          fill={dep.status === 'depleted' ? '#3d3a35' : color}
                          stroke="#141612"
                          strokeWidth="0.6"
                          opacity="0.88"
                        >
                          <title>{`${dep.name}: ${Math.round(dep.stock)}/${dep.maxStock} (${dep.status})`}</title>
                        </circle>
                      );
                    })}
                  {world.worldEcology.fields
                    .filter((f) => isPosVisibleToPlayer(f.pos))
                    .map((f) => (
                      <rect
                        key={f.id}
                        x={toSvgX(f.pos.x) - 2.6}
                        y={toSvgY(f.pos.z) - 2.6}
                        width="5.2"
                        height="5.2"
                        fill={f.status === 'clearing' ? '#a68b52' : f.status === 'fallow' ? '#7a684a' : '#d4c35d'}
                        stroke="#2a2414"
                        strokeWidth="0.6"
                        opacity="0.9"
                      >
                        <title>{`Поле (${f.cropKind}) · ${f.status} · плод. ${Math.round(f.fertility * 100)}%`}</title>
                      </rect>
                    ))}
                  {world.worldEcology.economicFlows
                    .filter((ef) => ef.kind === 'trade_caravan' && ef.tick >= world.tick - 120 && (showObjectiveDev || visibleHubIds.has(ef.fromId) || visibleHubIds.has(ef.toId)))
                    .map((ef) => {
                      const a = world.hubs.find((h) => h.id === ef.fromId);
                      const b = world.hubs.find((h) => h.id === ef.toId);
                      if (!a || !b) return null;
                      return (
                        <line
                          key={ef.id}
                          x1={toSvgX(a.pos.x)}
                          y1={toSvgY(a.pos.z)}
                          x2={toSvgX(b.pos.x)}
                          y2={toSvgY(b.pos.z)}
                          stroke="#e6c45c"
                          strokeWidth="1.6"
                          strokeDasharray="3 3"
                          opacity="0.72"
                        />
                      );
                    })}
                </g>
              )}

              {/* Active session map boundary & live physical economy entities */}
              {world.physicalEconomy && (
                <g>
                  <rect
                    x={toSvgX(-(world.activeMapHalf ?? world.physicalEconomy.activeMapHalf))}
                    y={toSvgY(-(world.activeMapHalf ?? world.physicalEconomy.activeMapHalf))}
                    width={(toSvgX(world.activeMapHalf ?? world.physicalEconomy.activeMapHalf) - toSvgX(-(world.activeMapHalf ?? world.physicalEconomy.activeMapHalf)))}
                    height={(toSvgY(world.activeMapHalf ?? world.physicalEconomy.activeMapHalf) - toSvgY(-(world.activeMapHalf ?? world.physicalEconomy.activeMapHalf)))}
                    fill="none"
                    stroke="rgba(217,138,54,0.45)"
                    strokeWidth="1.2"
                    strokeDasharray="6 4"
                  />
                  {showBiomes && world.physicalEconomy.forestPatches.filter((p) => isPosVisibleToPlayer(p.pos)).map((p) => (
                    <circle
                      key={p.id}
                      cx={toSvgX(p.pos.x)}
                      cy={toSvgY(p.pos.z)}
                      r={2.8}
                      fill="#3b7a44"
                      stroke="#141e15"
                      strokeWidth="0.6"
                      opacity="0.85"
                    >
                      <title>{`${p.name} (${p.treeIds.length} дер.)`}</title>
                    </circle>
                  ))}
                  {showBiomes && world.physicalEconomy.stoneDeposits.filter((d) => isPosVisibleToPlayer(d.pos)).map((d) => (
                    <circle
                      key={d.id}
                      cx={toSvgX(d.pos.x)}
                      cy={toSvgY(d.pos.z)}
                      r={2.6}
                      fill="#a39f95"
                      stroke="#1e1c18"
                      strokeWidth="0.6"
                      opacity="0.85"
                    >
                      <title>{`${d.name} (${d.rockIds.length} кам.)`}</title>
                    </circle>
                  ))}
                  {showBiomes && world.physicalEconomy.fields.filter((f) => isPosVisibleToPlayer(f.pos)).map((f) => (
                    <rect
                      key={f.id}
                      x={toSvgX(f.pos.x) - 2.4}
                      y={toSvgY(f.pos.z) - 2.4}
                      width="4.8"
                      height="4.8"
                      fill={f.status === 'clearing' ? '#a67b42' : f.status === 'poor_soil' ? '#7a684a' : '#e0c44c'}
                      stroke="#2b2312"
                      strokeWidth="0.6"
                    >
                      <title>{`${f.name} · ${f.plots.length} уч. · ${f.status}`}</title>
                    </rect>
                  ))}
                  {world.physicalEconomy.transfers
                    .filter((t) => t.status === 'in_transit' && (showObjectiveDev || visibleHubIds.has(t.hubId) || isPosVisibleToPlayer(t.currentPos)))
                    .map((t) => (
                      <line
                        key={t.id}
                        x1={toSvgX(t.fromPos.x)}
                        y1={toSvgY(t.fromPos.z)}
                        x2={toSvgX(t.toPos.x)}
                        y2={toSvgY(t.toPos.z)}
                        stroke={t.material === 'grain' ? '#e6c84a' : t.material === 'timber' ? '#b07845' : '#b8b4aa'}
                        strokeWidth="1.2"
                        strokeDasharray="2 2"
                        opacity="0.85"
                      />
                    ))}
                </g>
              )}

              {/* Proportional topo rings scaled to live worldSpan */}
              <circle cx={toSvgX(0)} cy={toSvgY(0)} r={SVG_SIZE * 0.22} fill="none" stroke="rgba(200,180,138,0.08)" strokeWidth="1" />
              <circle cx={toSvgX(0)} cy={toSvgY(0)} r={SVG_SIZE * 0.36} fill="none" stroke="rgba(200,180,138,0.07)" strokeWidth="1" />
              <circle cx={toSvgX(0)} cy={toSvgY(0)} r={SVG_SIZE * 0.47} fill="none" stroke="rgba(200,180,138,0.06)" strokeWidth="1" />

              {/* Winding River */}
              <path d={riverPath} fill="none" stroke="#3f6470" strokeWidth={worldSpan > 2000 ? 7 : worldSpan > 800 ? 11 : 16} strokeLinecap="round" opacity="0.88" />
              <path d={riverPath} fill="none" stroke="#6290a0" strokeWidth={worldSpan > 2000 ? 2 : worldSpan > 800 ? 3 : 4} strokeLinecap="round" opacity="0.4" />

              {/* Roads (filtered by fog-of-war unless Dev objective mode is enabled) */}
              {world.roads
                .filter((road) => showObjectiveDev || visibleHubIds.has(road.fromHubId) || visibleHubIds.has(road.toHubId))
                .map((road) => {
                  const pts = road.waypoints.map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.z).toFixed(1)}`).join(' ');
                  return (
                    <polyline
                      key={road.id}
                      points={pts}
                      fill="none"
                      stroke={road.blocked ? '#b85442' : road.isDynamic ? '#d4b475' : '#9c8a66'}
                      strokeWidth={road.blocked ? 3 : road.isDynamic ? 2.4 : 2.2}
                      strokeDasharray={road.blocked ? '6 4' : road.isDynamic ? '4 2' : undefined}
                      opacity={road.isDynamic ? 0.92 : 0.85}
                    />
                  );
                })}

              {/* Inter-state Diplomacy lines between known faction capitals */}
              {(() => {
                const lines: React.ReactNode[] = [];
                const seen = new Set<string>();
                for (const fa of world.factions ?? []) {
                  for (const [otherId, stance] of Object.entries(fa.diplomacy ?? {})) {
                    if (stance === 'neutral') continue;
                    const key = fa.id < otherId ? `${fa.id}::${otherId}` : `${otherId}::${fa.id}`;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    const fb = (world.factions ?? []).find((f) => f.id === otherId);
                    if (!fb) continue;
                    const ha = world.hubs.find((h) => h.id === (fa.capitalHubId ?? fa.hubIds[0]));
                    const hb = world.hubs.find((h) => h.id === (fb.capitalHubId ?? fb.hubIds[0]));
                    if (!ha || !hb) continue;
                    if (!showObjectiveDev && (!visibleHubIds.has(ha.id) || !visibleHubIds.has(hb.id))) continue;
                    const stroke =
                      stance === 'war' ? '#ef5b50' : stance === 'vassal' || stance === 'suzerain' ? '#c89cf0' : '#5ec287';
                    lines.push(
                      <line
                        key={`dip-${key}`}
                        x1={toSvgX(ha.pos.x)}
                        y1={toSvgY(ha.pos.z)}
                        x2={toSvgX(hb.pos.x)}
                        y2={toSvgY(hb.pos.z)}
                        stroke={stroke}
                        strokeWidth={stance === 'war' ? 2.6 : 2.1}
                        strokeDasharray={stance === 'war' ? '7 4' : stance === 'vassal' || stance === 'suzerain' ? '2 3' : undefined}
                        opacity={0.78}
                      />,
                    );
                  }
                }
                return lines;
              })()}

              {/* Emergent Treaties & Standoffs between known hubs */}
              {(world.treaties ?? [])
                .filter((tr) => showObjectiveDev || (visibleHubIds.has(tr.hubA) && visibleHubIds.has(tr.hubB)))
                .map((tr) => {
                  const a = world.hubs.find((h) => h.id === tr.hubA);
                  const b = world.hubs.find((h) => h.id === tr.hubB);
                  if (!a || !b) return null;
                  const isRival = tr.kind === 'rival-standoff';
                  const isPact = tr.kind === 'pact';
                  return (
                    <line
                      key={tr.id}
                      x1={toSvgX(a.pos.x)}
                      y1={toSvgY(a.pos.z)}
                      x2={toSvgX(b.pos.x)}
                      y2={toSvgY(b.pos.z)}
                      stroke={isRival ? '#e05f4d' : isPact ? '#5ec287' : '#8fd1a6'}
                      strokeWidth={isPact ? 2.4 : 1.7}
                      strokeDasharray={isPact ? undefined : isRival ? '5 4' : '3 3'}
                      opacity={isPact ? 0.65 : 0.55}
                    />
                  );
                })}

              {/* Emergent Cluster Halos (fog-of-war gated) */}
              {world.clusters
                .filter((cl) => isPosVisibleToPlayer(cl.center))
                .map((cl) => (
                  <circle
                    key={cl.id}
                    cx={toSvgX(cl.center.x)}
                    cy={toSvgY(cl.center.z)}
                    r={Math.min(34, 10 + cl.memberIds.length * 3)}
                    fill="rgba(130,150,106,0.14)"
                    stroke="rgba(130,150,106,0.45)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                ))}

              {/* Active Localized World Events (fog-of-war gated) */}
              {(world.worldEvents ?? [])
                .filter((ev) => ev.endsTick > world.tick && isPosVisibleToPlayer(ev.location, 140))
                .map((ev) => {
                  const ex = toSvgX(ev.location.x);
                  const ey = toSvgY(ev.location.z);
                  const color =
                    ev.kind === 'flood'
                      ? '#5da9c9'
                      : ev.kind === 'frost-snap'
                        ? '#a8d1e7'
                        : ev.kind === 'windfall'
                          ? '#d97a4a'
                          : ev.kind === 'bumper-harvest'
                            ? '#90c46c'
                            : '#f0b857';
                  const rSvg = Math.max(11, Math.min(38, (ev.radius / worldSpan) * SVG_SIZE));
                  return (
                    <g key={ev.id}>
                      <circle
                        cx={ex}
                        cy={ey}
                        r={rSvg}
                        fill={`${color}1a`}
                        stroke={color}
                        strokeWidth="1.4"
                        strokeDasharray="4 3"
                      />
                      <text
                        x={ex}
                        y={ey + rSvg + 10}
                        textAnchor="middle"
                        fill={color}
                        fontSize="8.8"
                        fontWeight="600"
                        stroke="rgba(16, 20, 14, 0.94)"
                        strokeWidth="2.8"
                        paintOrder="stroke"
                      >
                        {ev.label}
                      </text>
                    </g>
                  );
                })}

              {/* Standalone Procedural Field Beacons (fog-of-war gated) */}
              {(world.fieldBeacons ?? [])
                .filter((fb) => showObjectiveDev || visibleHubIds.has(fb.originHubId) || isPosVisibleToPlayer(fb.pos))
                .map((fb) => {
                const bx = toSvgX(fb.pos.x);
                const by = toSvgY(fb.pos.z);
                const nearHub = world.hubs.reduce((best, h) => {
                  const d = Math.hypot(h.pos.x - fb.pos.x, h.pos.z - fb.pos.z);
                  return !best || d < best.d ? { h, d } : best;
                }, null as { h: SettlementHub; d: number } | null);
                const labelBelow = nearHub ? fb.pos.z >= nearHub.h.pos.z : true;
                const labelDx = nearHub && Math.abs(fb.pos.x - nearHub.h.pos.x) < 16 ? 12 : 0;
                const shortName = fb.name.replace('Дальневост. ', 'Д.-Вост. ').replace('Огонь ', 'М. ');
                return (
                  <g key={fb.id}>
                    {fb.alert > 0.2 && (
                      <circle
                        cx={bx}
                        cy={by}
                        r={18 + fb.alert * 14}
                        fill="rgba(255,164,56,0.12)"
                        stroke="#ffa438"
                        strokeWidth="1.3"
                        strokeDasharray="3 3"
                      />
                    )}
                    <polygon
                      points={`${bx},${by - 7} ${bx + 6},${by + 5} ${bx - 6},${by + 5}`}
                      fill={fb.lit ? '#f4a43d' : '#5e5645'}
                      stroke="#1b1914"
                      strokeWidth="1"
                    />
                    <text
                      x={bx + labelDx}
                      y={labelBelow ? by + 16 : by - 11}
                      textAnchor={labelDx > 0 ? 'start' : 'middle'}
                      fill="#ffd28a"
                      fontSize="8.4"
                      fontWeight="600"
                      stroke="rgba(16, 20, 14, 0.94)"
                      strokeWidth="2.8"
                      paintOrder="stroke"
                    >
                      {shortName}
                    </text>
                  </g>
                );
              })}

              {/* Procedural Fair Meadows (fog-of-war gated) */}
              {(world.activeFairs ?? [])
                .filter((f) => f.endsTick > world.tick && f.pos && (showObjectiveDev || visibleHubIds.has(f.hubId) || isPosVisibleToPlayer(f.pos)))
                .map((f) => {
                  const fx = toSvgX(f.pos!.x);
                  const fy = toSvgY(f.pos!.z);
                  const nearHub = world.hubs.reduce((best, h) => {
                    const d = Math.hypot(h.pos.x - f.pos!.x, h.pos.z - f.pos!.z);
                    return !best || d < best.d ? { h, d } : best;
                  }, null as { h: SettlementHub; d: number } | null);
                  const dxWorld = nearHub ? f.pos!.x - nearHub.h.pos.x : 1;
                  const alignRight = dxWorld < -2;
                  return (
                    <g key={f.id}>
                      <polygon
                        points={`${fx},${fy - 6} ${fx + 6},${fy} ${fx},${fy + 6} ${fx - 6},${fy}`}
                        fill="#e6a84c"
                        stroke="#2c2416"
                        strokeWidth="1"
                      />
                      <text
                        x={alignRight ? fx - 9 : fx + 9}
                        y={fy + 3}
                        textAnchor={alignRight ? 'end' : 'start'}
                        fill="#f4d08c"
                        fontSize="8.2"
                        stroke="rgba(16, 20, 14, 0.94)"
                        strokeWidth="2.8"
                        paintOrder="stroke"
                      >
                        {f.placeName ?? 'Ярмарка'}
                      </text>
                    </g>
                  );
                })}

              {/* Active Expedition Dashed Routes (fog-of-war gated) */}
              {world.expeditions
                .filter((e) => (e.status === 'traveling' || e.status === 'building') && (showObjectiveDev || visibleHubIds.has(e.originHubId)))
                .map((exp) => {
                  const origin = world.hubs.find((h) => h.id === exp.originHubId);
                  if (!origin) return null;
                  return (
                    <g key={exp.id}>
                      <line
                        x1={toSvgX(origin.pos.x)}
                        y1={toSvgY(origin.pos.z)}
                        x2={toSvgX(exp.targetPos.x)}
                        y2={toSvgY(exp.targetPos.z)}
                        stroke="#d98a36"
                        strokeWidth="1.8"
                        strokeDasharray="5 4"
                      />
                      <circle
                        cx={toSvgX(exp.targetPos.x)}
                        cy={toSvgY(exp.targetPos.z)}
                        r="6"
                        fill="none"
                        stroke="#d98a36"
                        strokeWidth="1.6"
                      />
                      <text
                        x={toSvgX(exp.targetPos.x)}
                        y={toSvgY(exp.targetPos.z) < 28 ? toSvgY(exp.targetPos.z) + 18 : toSvgY(exp.targetPos.z) - 10}
                        textAnchor="middle"
                        fill="#f4b34d"
                        fontSize="9.5"
                        fontWeight="600"
                        stroke="rgba(16, 20, 14, 0.94)"
                        strokeWidth="3"
                        paintOrder="stroke"
                      >
                        {exp.name}
                      </text>
                    </g>
                  );
                })}

              {/* River Barges (fog-of-war gated) */}
              {(world.barges ?? [])
                .filter((barge) => isPosVisibleToPlayer({ x: barge.x, z: riverCenterZ(barge.x) }))
                .map((barge) => {
                  const bx = toSvgX(barge.x);
                  const by = toSvgY(riverCenterZ(barge.x));
                  const unmanned = barge.status === 'unmanned';
                  return (
                    <polygon
                      key={barge.id}
                      points={`${bx},${by - 5} ${bx + 6},${by} ${bx},${by + 5} ${bx - 6},${by}`}
                      fill={unmanned ? '#2c3438' : '#67a3b5'}
                      stroke={unmanned ? '#8b9aa0' : '#172024'}
                      strokeWidth={unmanned ? 1.4 : 1}
                      strokeDasharray={unmanned ? '2 1' : undefined}
                    />
                  );
                })}

              {/* Supply Carts (fog-of-war gated) */}
              {world.carts
                .filter((cart) => isPosVisibleToPlayer(cart.pos))
                .map((cart) => {
                  const unmanned = cart.status === 'unmanned';
                  return (
                    <rect
                      key={cart.id}
                      x={toSvgX(cart.pos.x) - 3}
                      y={toSvgY(cart.pos.z) - 3}
                      width="6"
                      height="6"
                      fill={unmanned ? '#2a2822' : '#c2a458'}
                      stroke={unmanned ? '#9a9280' : '#1c1d18'}
                      strokeWidth={unmanned ? 1.3 : 0.8}
                      strokeDasharray={unmanned ? '2 1' : undefined}
                    />
                  );
                })}

              {/* Subjects (fog-of-war gated: player faction or within player observation range) */}
              {world.subjects
                .filter((s) => s.alive && (showObjectiveDev || (s.factionId ?? 'faction-player') === 'faction-player' || isPosVisibleToPlayer(s.pos, 95)))
                .map((s) => {
                  const hasMsg = s.carriedMessageIds.length > 0;
                  const fac = s.factionId ? factionMap.get(s.factionId) : undefined;
                  const isAutoFac = fac?.control === 'autonomous';
                  const dotFill = hasMsg
                    ? '#f4b34d'
                    : isAutoFac
                      ? fac!.color
                      : s.cognitionLod === 'full'
                        ? '#ede4d0'
                        : '#96a18b';
                  return (
                    <circle
                      key={s.id}
                      cx={toSvgX(s.pos.x)}
                      cy={toSvgY(s.pos.z)}
                      r={hasMsg ? 4.2 : isAutoFac ? 3.1 : s.cognitionLod === 'full' ? 2.8 : 2.1}
                      fill={dotFill}
                      stroke={isAutoFac ? '#181412' : undefined}
                      strokeWidth={isAutoFac ? 0.65 : undefined}
                      opacity={hasMsg || isAutoFac ? 1 : 0.82}
                    />
                  );
                })}

              {/* Active Interfaction & Intrafaction Food Skirmishes (fog-of-war gated) */}
              {(world.skirmishes ?? [])
                .filter((sk) => sk.endsTick > world.tick && isPosVisibleToPlayer(sk.location))
                .map((sk) => {
                  const kx = toSvgX(sk.location.x);
                  const ky = toSvgY(sk.location.z);
                  const isIntra = sk.kind === 'intrafaction';
                  const col = isIntra ? '#f0a34a' : '#ef5b50';
                  return (
                    <g key={sk.id}>
                      <circle
                        cx={kx}
                        cy={ky}
                        r="11"
                        fill={`${col}28`}
                        stroke={col}
                        strokeWidth="1.8"
                        strokeDasharray={isIntra ? '3 2' : undefined}
                      />
                      <circle cx={kx} cy={ky} r="3.2" fill={col} stroke="#191210" strokeWidth="0.9" />
                      <text
                        x={kx}
                        y={ky - 13}
                        textAnchor="middle"
                        fill={col}
                        fontSize="8.8"
                        fontWeight="700"
                        stroke="rgba(16, 20, 14, 0.96)"
                        strokeWidth="2.8"
                        paintOrder="stroke"
                      >
                        {isIntra ? 'Бунт' : 'Бой'}{sk.grainLooted > 0 ? ` +${sk.grainLooted}з.` : ''}
                      </text>
                    </g>
                  );
                })}

              {/* Known Battlefields & Cemeteries */}
              {(world.battlefields ?? [])
                .filter((bf) => showObjectiveDev || playerIntelMap.has(bf.id))
                .map((bf) => (
                  <g key={bf.id}>
                    <circle
                      cx={toSvgX(bf.pos.x)}
                      cy={toSvgY(bf.pos.z)}
                      r={10}
                      fill="rgba(168,52,44,0.26)"
                      stroke="#d95b4c"
                      strokeWidth="1.2"
                      strokeDasharray="3 2"
                    />
                    <title>{`${bf.name} · тел: ${bf.corpseIds.length}${bf.burned ? ' (сожжено)' : ''}`}</title>
                  </g>
                ))}
              {(world.cemeteries ?? [])
                .filter((cm) => showObjectiveDev || playerIntelMap.has(cm.id))
                .map((cm) => (
                  <g key={cm.id}>
                    <rect
                      x={toSvgX(cm.pos.x) - 5}
                      y={toSvgY(cm.pos.z) - 5}
                      width="10"
                      height="10"
                      fill="rgba(120,130,124,0.32)"
                      stroke="#b6c2ba"
                      strokeWidth="1.1"
                    />
                    <title>{`${cm.name} · могил: ${cm.graves.length}`}</title>
                  </g>
                ))}

              {/* Settlement Hubs (filtered by player fog-of-war unless Dev objective mode is toggled) */}
              {visibleHubs.map((hub) => {
                const intel = playerIntelMap.get(hub.id);
                const hx = toSvgX(intel && !showObjectiveDev && intel.isStale ? intel.pos.x : hub.pos.x);
                const hy = toSvgY(intel && !showObjectiveDev && intel.isStale ? intel.pos.z : hub.pos.z);
                const isSel = hub.id === selectedHub?.id;
                const isOutpost = Boolean(hub.isEmergent || hub.kind === 'outpost');
                const alert = hub.beaconAlert ?? 0;
                const hasFair = (world.activeFairs ?? []).some((f) => f.hubId === hub.id && f.endsTick > world.tick);
                return (
                  <g
                    key={hub.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedHubId(hub.id)}
                  >
                    {hasFair && (
                      <rect
                        x={hx - 14}
                        y={hy - 14}
                        width="28"
                        height="28"
                        rx="4"
                        fill="rgba(217,138,54,0.16)"
                        stroke="#d98a36"
                        strokeWidth="1.4"
                      />
                    )}
                    {alert > 0.2 && (
                      <circle
                        cx={hx}
                        cy={hy}
                        r={19 + alert * 12}
                        fill="rgba(255,164,56,0.12)"
                        stroke="#ffa438"
                        strokeWidth="1.6"
                        strokeDasharray="4 3"
                      />
                    )}
                    {hub.isFarRegion && (
                      <circle
                        cx={hx}
                        cy={hy}
                        r={15}
                        fill="none"
                        stroke="#9b87f5"
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                        opacity="0.82"
                      />
                    )}
                    <circle
                      cx={hx}
                      cy={hy}
                      r={hub.kind === 'keep' || hub.kind === 'rival-keep' ? 12 : isOutpost ? 9 : 9.5}
                      fill={isOutpost ? '#4a351e' : hub.kind === 'rival-keep' ? '#3d2a25' : '#2f3229'}
                      stroke={
                        alert > 0.2
                          ? '#ffa438'
                          : isSel
                            ? '#f4b34d'
                            : (hub.factionId && factionMap.get(hub.factionId)?.control === 'autonomous')
                              ? factionMap.get(hub.factionId)!.color
                              : isOutpost
                                ? '#d98a36'
                                : '#c8b48a'
                      }
                      strokeWidth={isSel || alert > 0.2 ? 2.5 : (hub.factionId && factionMap.get(hub.factionId)?.control === 'autonomous') ? 2.2 : 1.5}
                    />
                    <title>
                      {hub.name}
                      {hub.foundingSpecies ? ` (${SPECIES_BIOLOGY[hub.foundingSpecies].nameRu})` : ''}
                    </title>
                    {hub.foundingSpecies && (
                      <circle
                        cx={hx + 8}
                        cy={hy - 8}
                        r={3.2}
                        fill={SPECIES_BIOLOGY[hub.foundingSpecies].tintHex}
                        stroke="#141613"
                        strokeWidth="1"
                      />
                    )}
                    {(worldSpan <= 1600 || hub.isFarRegion || Math.hypot(hub.pos.x, hub.pos.z) > 250) && (
                      <text
                        x={
                          hub.id === 'deep-woods'
                            ? hx - 12
                            : hub.id === 'waystation-east'
                              ? hx + 14
                              : hub.id === 'timber-south'
                                ? hx + 10
                                : hx
                        }
                        y={
                          hub.id === 'timber-south' || hub.id === 'waystation-east'
                            ? hy + 21
                            : hub.id === 'castle-central'
                              ? hy + 23
                              : hy - 14
                        }
                        textAnchor={
                          hub.id === 'deep-woods'
                            ? 'end'
                            : hub.id === 'waystation-east' || hub.id === 'timber-south'
                              ? 'start'
                              : 'middle'
                        }
                        fill="#ede4d0"
                        fontSize="10"
                        fontWeight={isSel ? '700' : '500'}
                        stroke="rgba(16, 20, 14, 0.94)"
                        strokeWidth="3"
                        paintOrder="stroke"
                      >
                        {hub.name}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Consolidated central valley caption when zoomed out to macro frontier */}
              {worldSpan > 1600 && (
                <text
                  x={toSvgX(0)}
                  y={toSvgY(0) + 27}
                  textAnchor="middle"
                  fill="#ede4d0"
                  fontSize="10"
                  fontWeight="600"
                  stroke="rgba(16, 20, 14, 0.96)"
                  strokeWidth="3"
                  paintOrder="stroke"
                  pointerEvents="none"
                >
                  Центральная долина ({world.hubs.filter((h) => Math.hypot(h.pos.x, h.pos.z) <= 250).length} пос.)
                </text>
              )}

              {/* Player Position & Facing */}
              <g>
                <line x1={playerX} y1={playerY} x2={arrowX} y2={arrowY} stroke="#ffcf70" strokeWidth="2.2" />
                <circle cx={playerX} cy={playerY} r="4.8" fill="#ffcf70" stroke="#181915" strokeWidth="1.4" />
              </g>
              {/* Politics, Economy & Military SVG Overlays (fog-of-war gated) */}
              {mapLayer === 'politics' && (
                <g>
                  {Object.values(pa.relations)
                    .filter((rel) => showObjectiveDev || (visibleHubIds.has(rel.hubA) && visibleHubIds.has(rel.hubB)))
                    .map((rel) => {
                      const a = world.hubs.find((h) => h.id === rel.hubA);
                      const b = world.hubs.find((h) => h.id === rel.hubB);
                      if (!a || !b) return null;
                      const color = rel.tags.includes('war')
                        ? '#e05a4f'
                        : rel.tags.includes('vassalage') || rel.tags.includes('suzerainty')
                          ? '#a78bfa'
                          : rel.tags.includes('military_alliance') || rel.tags.includes('confederation')
                            ? '#7fb069'
                            : rel.tags.includes('trade_agreement')
                              ? '#e0a94f'
                              : 'rgba(200,180,138,0.45)';
                      return (
                        <line
                          key={rel.key}
                          x1={toSvgX(a.pos.x)}
                          y1={toSvgY(a.pos.z)}
                          x2={toSvgX(b.pos.x)}
                          y2={toSvgY(b.pos.z)}
                          stroke={color}
                          strokeWidth={rel.tags.includes('war') || rel.tags.includes('vassalage') ? 2.4 : 1.5}
                          strokeDasharray={rel.tags.includes('war') ? '5 3' : rel.tags.includes('vassalage') ? '3 2' : undefined}
                        />
                      );
                    })}
                  {pa.proposals
                    .filter((p) => p.status === 'in_transit' && (showObjectiveDev || visibleHubIds.has(p.fromHubId) || visibleHubIds.has(p.toHubId)))
                    .map((prop) => {
                      const from = world.hubs.find((h) => h.id === prop.fromHubId);
                      const to = world.hubs.find((h) => h.id === prop.toHubId);
                      if (!from || !to) return null;
                      const mx = from.pos.x + (to.pos.x - from.pos.x) * prop.progress;
                      const mz = from.pos.z + (to.pos.z - from.pos.z) * prop.progress;
                      return <circle key={prop.id} cx={toSvgX(mx)} cy={toSvgY(mz)} r={3.5} fill="#f4d35e" stroke="#171612" strokeWidth={0.8} />;
                    })}
                </g>
              )}
              {mapLayer === 'economy' && (
                <g>
                  {pa.roadProjects
                    .filter((rp) => rp.status === 'building' && (showObjectiveDev || visibleHubIds.has(rp.fromHubId) || visibleHubIds.has(rp.toHubId)))
                    .map((rp) => {
                      const a = world.hubs.find((h) => h.id === rp.fromHubId);
                      const b = world.hubs.find((h) => h.id === rp.toHubId);
                      if (!a || !b) return null;
                      return (
                        <line key={rp.id} x1={toSvgX(a.pos.x)} y1={toSvgY(a.pos.z)} x2={toSvgX(b.pos.x)} y2={toSvgY(b.pos.z)} stroke="#d9b472" strokeWidth={1.8} strokeDasharray="4 4" />
                      );
                    })}
                  {pa.deals
                    .filter((d) => (d.status === 'payment_in_transit' || d.status === 'shipment_in_transit') && (showObjectiveDev || visibleHubIds.has(d.buyerHubId) || visibleHubIds.has(d.sellerHubId) || isPosVisibleToPlayer(d.currentPos)))
                    .map((d) => (
                      <circle
                        key={d.id}
                        cx={toSvgX(d.currentPos.x)}
                        cy={toSvgY(d.currentPos.z)}
                        r={4}
                        fill={d.status === 'payment_in_transit' ? '#f4d35e' : '#82b66a'}
                        stroke="#171612"
                        strokeWidth={0.9}
                      />
                    ))}
                  {visibleHubs.map((h) => {
                    const ps = pa.settlements[h.id];
                    if (!ps || ps.tradeHubScore < 1.5) return null;
                    return (
                      <circle key={`th-${h.id}`} cx={toSvgX(h.pos.x)} cy={toSvgY(h.pos.z)} r={14} fill="none" stroke="#f4b34d" strokeWidth={1.4} strokeDasharray="3 2" opacity={0.8} />
                    );
                  })}
                </g>
              )}
              {mapLayer === 'military' && (
                <g>
                  {pa.fortifications
                    .filter((fp) => isPosVisibleToPlayer(fp.pos))
                    .map((fp) => (
                      <rect key={fp.id} x={toSvgX(fp.pos.x) - 3} y={toSvgY(fp.pos.z) - 3} width={6} height={6} fill={fp.status === 'operational' ? '#c8b48a' : '#78716c'} stroke="#171612" strokeWidth={0.7} />
                    ))}
                  {pa.armies
                    .filter((arm) => showObjectiveDev || arm.factionId === 'faction-player' || isPosVisibleToPlayer(arm.pos, 110))
                    .map((arm) => (
                      <g key={arm.id}>
                        <line x1={toSvgX(arm.pos.x)} y1={toSvgY(arm.pos.z)} x2={toSvgX(arm.targetPos.x)} y2={toSvgY(arm.targetPos.z)} stroke="#e07a66" strokeWidth={1.2} strokeDasharray="3 3" opacity={0.75} />
                        <polygon
                          points={`${toSvgX(arm.pos.x)},${toSvgY(arm.pos.z) - 6} ${toSvgX(arm.pos.x) + 6},${toSvgY(arm.pos.z) + 5} ${toSvgX(arm.pos.x) - 6},${toSvgY(arm.pos.z) + 5}`}
                          fill={arm.speciesPrimary === 'undead' ? '#9333ea' : arm.speciesPrimary === 'orc' ? '#d9534f' : '#e0a94f'}
                          stroke="#171612"
                          strokeWidth={1}
                        />
                        <text x={toSvgX(arm.pos.x)} y={toSvgY(arm.pos.z) - 8} textAnchor="middle" fontSize="8" fill="#f4e8cd">
                          {arm.memberIds.length} · {arm.lodLevel}
                        </text>
                      </g>
                    ))}
                </g>
              )}
            </svg>
          </div>

          {/* Right Summary & Actions Panel */}
          <div className="flex flex-col justify-between gap-4 text-xs">
            <div className="space-y-3">
              {selectedHub && (() => {
                const selFac = selectedHub.factionId ? factionMap.get(selectedHub.factionId) : undefined;
                const isControlled = !selFac || selFac.control === 'player';
                const leaderName = selectedHub.leaderId
                  ? world.subjects.find((s) => s.id === selectedHub.leaderId)?.name
                  : undefined;
                return (
                  <div
                    className="p-3 rounded space-y-2"
                    style={{ backgroundColor: 'rgba(14,16,13,0.72)', border: `1px solid ${isControlled ? 'rgba(200,180,138,0.16)' : 'rgba(224,122,102,0.38)'}` }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-display text-sm text-[#ede4d0]">{selectedHub.name}</div>
                        <span
                          className="text-[10px] font-mono-num shrink-0"
                          style={{ color: isControlled ? '#82966a' : '#e07a66' }}
                        >
                          {isControlled ? 'свои' : 'автон.'}
                        </span>
                      </div>
                      {leaderName && (
                        <div className="text-[10px] mt-0.5" style={{ color: '#d9b56a' }}>
                          Лидер: {leaderName}{selFac ? ` · ${selFac.name}` : ''}
                        </div>
                      )}
                      <div className="text-[11px] leading-snug mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                        {selectedHub.description}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 pt-1 font-mono-num text-[11px]">
                      <span>Зерно: {Math.round(selectedHub.stores.grain)}</span>
                      <span>Лес: {Math.round(selectedHub.stores.timber)}</span>
                      <span>Камень: {Math.round(selectedHub.stores.stone)}</span>
                      <span>Вода: {Math.round(selectedHub.stores.water)}</span>
                      <span className="col-span-2">Инструменты: {Math.round(selectedHub.stores.tools)}</span>
                    </div>
                    {(world.norms ?? []).some((n) => n.hubId === selectedHub.id) && (
                      <div className="text-[10px] pt-0.5" style={{ color: '#c8b48a' }}>
                        Нормы:{' '}
                        {(world.norms ?? [])
                          .filter((n) => n.hubId === selectedHub.id)
                          .map((n) => n.label)
                          .join(' · ')}
                      </div>
                    )}
                    {isControlled ? (
                      <>
                        <div className="grid grid-cols-2 gap-1.5 pt-2">
                          <button
                            type="button"
                            onClick={() => onFocusHub(selectedHub)}
                            className="py-1.5 px-2 rounded text-[11px] font-medium cursor-pointer"
                            style={{ border: '1px solid var(--border-stone)', color: '#ede4d0' }}
                          >
                            Обзор
                          </button>
                          <button
                            type="button"
                            onClick={() => onTriggerBeacon(selectedHub.id)}
                            title="Поставить процедурный маяк на ближайшем гребне (или зажечь вышку)"
                            className="flex items-center justify-center gap-1 py-1.5 px-2 rounded text-[11px] font-medium cursor-pointer"
                            style={{ border: '1px solid rgba(217,138,54,0.45)', color: '#f4b34d' }}
                          >
                            <Flame className="w-3 h-3" />
                            <span>Маяк</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              ['short', 'Ближний', '280–750м'],
                              ['medium', 'Средний', '850–1850м'],
                              ['far', 'Дальний', '2100–4400м'],
                            ] as Array<[ExpeditionTier, string, string]>
                          ).map(([tier, label, rangeLabel]) => (
                            <button
                              key={tier}
                              type="button"
                              onClick={() => handleDispatchExpedition(tier)}
                              title={`Отправить процедурный поход (${label.toLowerCase()}, ${rangeLabel})`}
                              className="flex items-center justify-center gap-1 py-1 px-1.5 rounded text-[10px] font-semibold cursor-pointer"
                              style={
                                tier === 'far'
                                  ? { backgroundColor: '#7a5cc4', color: '#f6f1ff' }
                                  : tier === 'medium'
                                    ? { backgroundColor: '#b97b32', color: '#171612' }
                                    : { backgroundColor: '#d98a36', color: '#171612' }
                              }
                            >
                              <Flag className="w-2.5 h-2.5 shrink-0" />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartFair(selectedHub.id)}
                          className="w-full py-1 px-2 rounded text-[11px] font-medium cursor-pointer"
                          style={{ backgroundColor: 'rgba(130,150,106,0.2)', border: '1px solid rgba(130,150,106,0.45)', color: '#ede4d0' }}
                        >
                          Открыть ярмарку
                        </button>
                      </>
                    ) : (
                      <div className="pt-2 space-y-1.5">
                        <div className="text-[10px] leading-snug" style={{ color: '#e07a66' }}>
                          Прямое управление недоступно — поселением управляет его лидер по RZX.
                        </div>
                        <button
                          type="button"
                          onClick={() => onFocusHub(selectedHub)}
                          className="w-full py-1.5 px-2 rounded text-[11px] font-medium cursor-pointer"
                          style={{ border: '1px solid var(--border-stone)', color: '#ede4d0' }}
                        >
                          Обзор поселения
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Regional metrics */}
              <div className="space-y-1.5 font-mono-num text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                <div className="font-sans font-medium text-[#ede4d0]">Сводка региона</div>
                <div className="flex justify-between">
                  <span>Полный / фоновый RZX</span>
                  <span>{metrics.fullLodCount} / {metrics.bgLodCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Новых поселений / дальн.</span>
                  <span>{metrics.outpostCount} / {metrics.farRegionHubsCount}</span>
                </div>
                <div className="flex justify-between" title="Ближние / средние / дальние экспедиции">
                  <span>Походы Б/С/Д</span>
                  <span>{metrics.expeditionsByTier.short} / {metrics.expeditionsByTier.medium} / {metrics.expeditionsByTier.far}</span>
                </div>
                <div className="flex justify-between">
                  <span>Полит. напряжённость</span>
                  <span>{Math.round(metrics.politicalTension * 100)}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Утраты жителей</span>
                  <span>{metrics.deathsCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Гонцы в пути</span>
                  <span>{metrics.messagesInTransit}</span>
                </div>
                <div className="flex justify-between">
                  <span>Доставки / разрывы</span>
                  <span>
                    {metrics.tradeDeliveries} / {metrics.embargoCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Инструм. / нормы</span>
                  <span>
                    {metrics.totalTools} / {metrics.normCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Новых дорог / огней</span>
                  <span>
                    {metrics.dynamicRoadCount} / {metrics.activeBeaconAlerts}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Ярмарки / износ дорог</span>
                  <span>
                    {metrics.activeFairsCount} / {Math.round(metrics.avgRoadWear * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Договоры / события</span>
                  <span>
                    {metrics.treatyCount} / {metrics.activeEventsCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Полевые маяки</span>
                  <span>{metrics.fieldBeaconCount}</span>
                </div>
                <div className="flex justify-between">
                  <span>Фракции (всего / автон.)</span>
                  <span>
                    {metrics.factionCount} / {metrics.autonomousFactionCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Бои / потери в бою</span>
                  <span style={{ color: metrics.activeSkirmishCount > 0 ? '#ef7a6c' : undefined }}>
                    {metrics.activeSkirmishCount} / {metrics.combatCasualties}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Рейды / расколы</span>
                  <span>
                    {metrics.foodRaidsCount} / {metrics.schismsCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Без экипажа / грабежи</span>
                  <span>
                    {metrics.unmannedTransportsCount} / {metrics.cargoRaidsCount}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Альянсы / войны / вассалы</span>
                  <span>
                    {metrics.allianceCount} / {metrics.warCount} / {metrics.vassalStatesCount}
                  </span>
                </div>
                <div className="flex justify-between" title="Походы / Маяки / Ярмарки / Ремонты / Дары / Дороги / Полевые маяки / Поселенцы">
                  <span>Авто-воля RZX</span>
                  <span>
                    {metrics.autoActionsTotal} ({world.autoStats?.expeditions ?? 0}/{world.autoStats?.beacons ?? 0}/{world.autoStats?.fairs ?? 0}/{world.autoStats?.repairs ?? 0}/{world.autoStats?.mediations ?? 0}/{world.autoStats?.roads ?? 0}/{world.autoStats?.fieldBeacons ?? 0}/{world.autoStats?.settlers ?? 0})
                  </span>
                </div>
              </div>

              {/* Foreign cargo convoys eligible for interception/raiding */}
              {(() => {
                const raidables = [
                  ...world.carts.map((c) => ({
                    id: c.id,
                    name: c.name,
                    owner: c.ownerFactionId ?? 'faction-player',
                    total: c.cargo.grain + c.cargo.timber + c.cargo.stone + c.cargo.water,
                    unmanned: c.status === 'unmanned',
                  })),
                  ...(world.barges ?? []).map((b) => ({
                    id: b.id,
                    name: b.name,
                    owner: b.ownerFactionId ?? 'faction-player',
                    total: b.cargo.grain + b.cargo.timber + b.cargo.stone + b.cargo.water,
                    unmanned: b.status === 'unmanned',
                  })),
                ].filter((t) => factionMap.get(t.owner)?.control === 'autonomous' && t.total > 0);
                if (raidables.length === 0) return null;
                return (
                  <div className="space-y-1 pt-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
                    <div className="font-medium text-[#ede4d0]">Чужие обозы и суда</div>
                    <div className="space-y-1 max-h-24 overflow-y-auto rzx-scroll text-[10px]">
                      {raidables.map((tr) => (
                        <div key={tr.id} className="flex items-center justify-between gap-2">
                          <span className="truncate text-[#e0b88f]">
                            {tr.name} · {Math.round(tr.total)} ед.{tr.unmanned ? ' (пустой)' : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRaidTransport(tr.id)}
                            className="px-1.5 py-0.5 rounded cursor-pointer shrink-0"
                            style={{ backgroundColor: 'rgba(224,96,80,0.28)', color: '#ffd8d0' }}
                          >
                            Перехват
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Road maintenance for worn/blocked segments */}
              {world.roads.some((r) => r.blocked || r.wear >= 0.48) && (
                <div className="space-y-1 pt-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
                  <div className="font-medium text-[#ede4d0]">Дороги на ремонте</div>
                  <div className="space-y-1 max-h-28 overflow-y-auto rzx-scroll text-[10px]">
                    {world.roads
                      .filter((r) => r.blocked || r.wear >= 0.48)
                      .slice(0, 4)
                      .map((r) => {
                        const a = world.hubs.find((h) => h.id === r.fromHubId)?.name ?? r.fromHubId;
                        const b = world.hubs.find((h) => h.id === r.toHubId)?.name ?? r.toHubId;
                        const shortA = a.replace('Цитадель ', '').replace('Северный ', 'Сев. ').replace('Восточная ', 'Вост. ').replace('Западный ', 'Зап. ').replace('Речная ', 'Реч. ');
                        const shortB = b.replace('Цитадель ', '').replace('Северный ', 'Сев. ').replace('Восточная ', 'Вост. ').replace('Западный ', 'Зап. ').replace('Речная ', 'Реч. ');
                        return (
                          <div key={r.id} className="flex items-center justify-between gap-2">
                            <span className="truncate text-[#c8b48a]" title={`${a} → ${b}`}>
                              {shortA} → {shortB} · {r.blocked ? 'завал' : `${Math.round(r.wear * 100)}%`}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRepairRoad(r.id)}
                              className="px-1.5 py-0.5 rounded cursor-pointer shrink-0"
                              style={{ backgroundColor: 'rgba(217,138,54,0.28)', color: '#f4e8cd' }}
                            >
                              Ремонт
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Inter-settlement relations for selected hub */}
              {selectedHub && (
                <div className="space-y-1.5 pt-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
                  <div className="font-medium text-[#ede4d0]">Связи: {selectedHub.name}</div>
                  <div className="space-y-1 max-h-36 overflow-y-auto rzx-scroll text-[11px] font-mono-num">
                    {Object.values(world.hubRelations ?? {})
                      .filter((r) => r.hubA === selectedHub.id || r.hubB === selectedHub.id)
                      .map((r) => {
                        const otherId = r.hubA === selectedHub.id ? r.hubB : r.hubA;
                        const otherName = world.hubs.find((h) => h.id === otherId)?.name ?? otherId;
                        return (
                          <div key={r.key} className="flex items-center justify-between gap-2">
                            <span className="font-sans truncate text-[#ede4d0]">{otherName}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span style={{ color: r.embargo ? '#e07a66' : 'var(--ink-muted)' }}>
                                {r.embargo ? 'разрыв' : `дов. ${Math.round(r.trust * 100)}%`}
                              </span>
                              {r.embargo && (
                                <button
                                  type="button"
                                  onClick={() => onMediate(selectedHub.id, otherId)}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-sans cursor-pointer"
                                  style={{ backgroundColor: 'rgba(217,138,54,0.28)', color: '#f4e8cd' }}
                                >
                                  Дар
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Active expeditions */}
              {world.expeditions.length > 0 && (
                <div className="space-y-1.5 pt-2" style={{ borderTop: '1px solid var(--border-stone)' }}>
                  <div className="font-medium text-[#ede4d0]">Экспедиции ({world.expeditions.length})</div>
                  <div className="space-y-1 max-h-28 overflow-y-auto rzx-scroll">
                    {world.expeditions.map((exp) => (
                      <div key={exp.id} className="text-[11px] flex justify-between gap-2 font-mono-num">
                        <span className="font-sans truncate text-[#ede4d0]">{exp.name}</span>
                        <span style={{ color: exp.status === 'founded' ? '#82966a' : '#d98a36' }}>
                          {exp.status === 'founded'
                            ? 'основано'
                            : exp.status === 'building'
                              ? `стройка ${Math.round(exp.progress * 100)}%`
                              : 'в пути'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Political / Economy / Military Layer Inspector */}
            {mapLayer !== 'default' && (
              <div className="space-y-2 pt-2 text-[11px]" style={{ borderTop: '1px solid var(--border-stone)' }}>
                {mapLayer === 'politics' && selectedHub && pa.settlements[selectedHub.id] && (() => {
                  const ps = pa.settlements[selectedHub.id];
                  const suzName = ps.immediateSuzerainId ? (world.hubs.find((h) => h.id === ps.immediateSuzerainId)?.name ?? ps.immediateSuzerainId) : 'независимо';
                  return (
                    <div className="space-y-1.5">
                      <div className="font-medium text-[#ede4d0]">Политика: {selectedHub.name}</div>
                      <div className="font-mono-num text-[10px] space-y-0.5" style={{ color: 'var(--ink-secondary)' }}>
                        <div>Вид/культура: {ps.biologySpecies} / {ps.cultureLabel}</div>
                        <div>Сюзерен: {suzName} · Вассалы: {ps.vassalHubIds.length}</div>
                        <div>Автономия: {Math.round(ps.autonomyScore * 100)}% · Мощь: {ps.militaryPower}</div>
                        <div>Гонцы в пути: {pa.proposals.filter((p) => p.status === 'in_transit').length} · Войн: {pa.telemetry.warsDeclared}</div>
                      </div>
                      <div className="space-y-1 max-h-24 overflow-y-auto rzx-scroll text-[10px]">
                        {pa.decisionTraces.slice(-4).reverse().map((tr) => (
                          <div key={tr.id} className="p-1 rounded" style={{ backgroundColor: 'rgba(10,12,10,0.45)' }}>
                            <span className="text-[#f4b34d]">{tr.decision}</span>: {tr.reason}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
                {mapLayer === 'economy' && selectedHub && pa.markets[selectedHub.id] && (() => {
                  const ps = pa.settlements[selectedHub.id];
                  const mkt = pa.markets[selectedHub.id];
                  return (
                    <div className="space-y-1.5">
                      <div className="font-medium text-[#ede4d0]">Рынок: {selectedHub.name}</div>
                      <div className="font-mono-num text-[10px] space-y-0.5" style={{ color: 'var(--ink-secondary)' }}>
                        <div>Казна: {Math.round(ps.treasuryCoin)} мон. · Весь мир: {Math.round(getTotalCoinInCirculation(pa))}/{Math.round(pa.totalCoinMinted)}</div>
                        <div>Пошлины: внутр. {Math.round(ps.tariffs.internalRate * 100)}% · внеш. {Math.round(ps.tariffs.foreignRate * 100)}% · Центр: {ps.tradeHubScore}</div>
                        <div>Цены: зерно {mkt.prices.grain} · лес {mkt.prices.timber} · камень {mkt.prices.stone} · инстр. {mkt.prices.tools}</div>
                        <div>Сделок в пути: {pa.deals.filter((d) => d.status === 'payment_in_transit' || d.status === 'shipment_in_transit').length} · Дост.: {pa.telemetry.tradeDealsDelivered} · Ограбл.: {pa.telemetry.tradeDealsRobbedOrLost}</div>
                        <div>Строек дорог: {pa.roadProjects.filter((r) => r.status === 'building').length} · Построено: {pa.telemetry.roadsBuilt}</div>
                      </div>
                    </div>
                  );
                })()}
                {mapLayer === 'military' && (
                  <div className="space-y-1.5">
                    <div className="font-medium text-[#ede4d0]">Армии ({pa.armies.length}) · Укрепл.: {pa.fortifications.length}</div>
                    {pa.armies.length === 0 ? (
                      <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>Сформированных фракционных армий пока нет.</div>
                    ) : (
                      <div className="space-y-1 max-h-36 overflow-y-auto rzx-scroll text-[10px] font-mono-num">
                        {pa.armies.map((arm) => (
                          <div key={arm.id} className="p-1.5 rounded space-y-0.5" style={{ backgroundColor: 'rgba(10,12,10,0.45)' }}>
                            <div className="text-[#ede4d0] font-sans font-medium">{arm.name} ({arm.memberIds.length} чел.)</div>
                            <div>LOD: {arm.lodLevel} · Дисц.: {Math.round(arm.discipline.score * 100)}% · Отрядов: {arm.commandNodes.length}</div>
                            <div>Задача: {arm.task} · Еда: {Math.round(arm.supply.grain)} · Казна: {Math.round(arm.supply.coin)}</div>
                            <div>Континг.: {arm.contingents.length} · Дезерт.: {arm.discipline.desertions}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Compact Legend */}
            <div className="space-y-1 text-[10px] pt-2" style={{ borderTop: '1px solid var(--border-stone)', color: 'var(--ink-muted)' }}>
              <div>Жёлтая точка — гонец · Цветная — чужая фракция · Полый ☐/◇ — без экипажа</div>
              <div>Линии держав: зелёная — альянс · алая пунктир — война · лиловая — вассал</div>
              <div>Алый круг — межфракц. бой · Янтарный — бунт</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
